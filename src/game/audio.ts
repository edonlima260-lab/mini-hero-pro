export type FootstepSurface = 'grass' | 'road' | 'wood' | 'water' | 'sand' | 'snow' | 'metal';

export type CodmUiSfxVariant = 'click' | 'confirm' | 'back' | 'tab' | 'equip' | 'start';

export interface LobbyMusicTrackInfo {
  title: string;
  artist: string;
  isCustom: boolean;
}

export interface SpatialVec3 {
  x: number;
  y: number;
  z: number;
}

export interface FootstepPlayOptions {
  sprint?: boolean;
  crouch?: boolean;
  surface?: FootstepSurface;
  volume?: number;
  position?: SpatialVec3;
  isLocal?: boolean;
  maxDistance?: number;
  occlusion?: number; // 0 = clear LOS, 1 = occluded behind wall/building
}

export interface ReloadPlayOptions {
  weaponIndex?: number;
  reloadDuration?: number;
  position?: SpatialVec3;
  isLocal?: boolean;
  maxDistance?: number;
  occlusion?: number;
}

export interface NearbyVehicleAudioSnapshot {
  id: string;
  car: number; // 0 = moto, 1 = car, 2 = heli
  x: number;
  y: number;
  z: number;
  vx?: number;
  vz?: number;
  sp: number;
  m: number;
  active?: boolean;
}

interface SpatialVehicleEmitter {
  id: string;
  kind: number;
  panner: PannerNode;
  airLpf: BiquadFilterNode;
  outGain: GainNode;
  engFilter: BiquadFilterNode;
  o1: OscillatorNode;
  o2: OscillatorNode;
  o3: OscillatorNode;
  noiseSrc: AudioBufferSourceNode | null;
  noiseGain: GainNode | null;
  lfo: OscillatorNode | null;
  tireSrc: AudioBufferSourceNode | null;
  tireFilter: BiquadFilterNode | null;
  tireGain: GainNode | null;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private concussionFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private footstepsBus: GainNode | null = null;
  private vehiclesBus: GainNode | null = null;
  private weaponsBus: GainNode | null = null;
  private weaponsShaper: WaveShaperNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private echoInput: GainNode | null = null;
  private echoConvolver: ConvolverNode | null = null;
  private indoorReverbInput: GainNode | null = null;
  private indoorReverbWet: GainNode | null = null;
  private indoorFactor = 0;
  private isMobileAudio = false;
  private lastDistantEchoAt = 0;
  private lastRemoteGunshotMs = 0;
  private lastRemoteFootstepMs = 0;
  private lastWhizMs = 0;
  private lastListenerSyncMs = 0;
  private lastNearbyVehicleSyncMs = 0;
  private lastEngineParamSyncMs = 0;
  private lastSkydiveWindSyncMs = 0;
  private unlockBound = false;
  private syncedListenerX = 0;
  private syncedListenerY = 0;
  private syncedListenerZ = 0;
  private syncedListenerFx = 0;
  private syncedListenerFz = -1;
  private stepParity = 0;
  private listenerPos: SpatialVec3 = { x: 0, y: 2, z: 0 };
  private listenerFwd: SpatialVec3 = { x: 0, y: 0, z: -1 };
  private listenerVel: SpatialVec3 = { x: 0, y: 0, z: 0 };
  private hasListenerPos = false;
  private musicTimer: number | null = null;
  private musicGain: GainNode | null = null;
  private lobbyMusicDesired = false;
  private customMusicEl: HTMLAudioElement | null = null;
  private customMusicUrl: string | null = null;
  private customMusicTitle: string | null = null;
  private lastUiClickMs = 0;
  private ambSrc: AudioBufferSourceNode | null = null;
  private ambLfo: OscillatorNode | null = null;
  private ambTimer: number | null = null;
  private engState: {
    o1: OscillatorNode;
    o2: OscillatorNode;
    o3: OscillatorNode;
    n: AudioBufferSourceNode | null;
    lfo: OscillatorNode | null;
    tireSrc: AudioBufferSourceNode | null;
    tireFilter: BiquadFilterNode | null;
    tireGain: GainNode | null;
    g: GainNode;
    f: BiquadFilterNode;
    ng: GainNode | null;
    turboOsc: OscillatorNode | null;
    turboGain: GainNode | null;
    kind: number;
    lastGear: number;
    lastPopAt: number;
  } | null = null;
  private nearbyVehicleEmitters = new Map<string, SpatialVehicleEmitter>();
  private lastImpactSfxMs = 0;
  private skydiveWind: {
    src: AudioBufferSourceNode;
    flt: BiquadFilterNode;
    gain: GainNode;
  } | null = null;

  public enabled = true;
  public musicEnabled = true;

  private buildOutdoorEchoIR(c: AudioContext, mono = false): AudioBuffer {
    // Compact outdoor island/hills/buildings impulse response (0.68s mono on mobile, 0.98s stereo on desktop)
    const dur = mono ? 0.68 : 0.98;
    const sr = c.sampleRate;
    const len = Math.floor(sr * dur);
    const channels = mono ? 1 : 2;
    const ir = c.createBuffer(channels, len, sr);
    const chL = ir.getChannelData(0);
    const chR = channels > 1 ? ir.getChannelData(1) : chL;

    const taps: [number, number, number][] = [
      [0.048, 0.54, 0.42],
      [0.086, 0.36, 0.50],
      [0.142, 0.44, 0.34],
      [0.212, 0.28, 0.38],
      [0.310, 0.30, 0.24],
      [0.440, 0.18, 0.22],
      [0.590, 0.12, 0.11],
    ];
    for (let ti = 0; ti < taps.length; ti++) {
      const [sec, gainL, gainR] = taps[ti];
      const baseIdx = Math.floor(sec * sr);
      if (baseIdx >= len) continue;
      const spread = Math.floor(0.014 * sr);
      for (let k = 0; k < spread && baseIdx + k < len; k++) {
        const env = Math.sin((k / spread) * Math.PI) * Math.exp(-k / (spread * 0.45));
        const nL = (Math.random() * 2 - 1) * env;
        chL[baseIdx + k] += nL * gainL;
        if (channels > 1) {
          const nR = (Math.random() * 2 - 1) * env;
          chR[baseIdx + k] += nR * gainR;
        }
      }
    }

    let lpL = 0;
    let lpR = 0;
    const tailStart = Math.floor(0.036 * sr);
    for (let i = tailStart; i < len; i++) {
      const tSec = i / sr;
      const decay = Math.exp(-tSec * 3.1) * 0.42;
      const coeff = Math.max(0.04, 0.38 * Math.exp(-tSec * 2.0));
      const wL = Math.random() * 2 - 1;
      lpL += (wL - lpL) * coeff;
      chL[i] += lpL * decay;
      if (channels > 1) {
        const wR = Math.random() * 2 - 1;
        lpR += (wR - lpR) * coeff;
        chR[i] += lpR * decay;
      }
    }
    return ir;
  }

  private buildIndoorRoomIR(c: AudioContext, mono = false): AudioBuffer {
    // Tight concrete/hangar room impulse response (0.30s mono on mobile, 0.44s stereo on desktop)
    const dur = mono ? 0.30 : 0.44;
    const sr = c.sampleRate;
    const len = Math.floor(sr * dur);
    const channels = mono ? 1 : 2;
    const ir = c.createBuffer(channels, len, sr);
    const chL = ir.getChannelData(0);
    const chR = channels > 1 ? ir.getChannelData(1) : chL;

    const earlyTaps: [number, number, number][] = [
      [0.011, 0.78, 0.56],
      [0.019, 0.54, 0.74],
      [0.029, 0.62, 0.48],
      [0.041, 0.46, 0.60],
      [0.058, 0.50, 0.42],
      [0.079, 0.36, 0.44],
      [0.106, 0.32, 0.28],
    ];
    for (let ti = 0; ti < earlyTaps.length; ti++) {
      const [sec, gL, gR] = earlyTaps[ti];
      const baseIdx = Math.floor(sec * sr);
      if (baseIdx >= len) continue;
      const spread = Math.floor(0.006 * sr);
      for (let k = 0; k < spread && baseIdx + k < len; k++) {
        const env = Math.sin((k / spread) * Math.PI);
        chL[baseIdx + k] += (Math.random() * 2 - 1) * env * gL;
        if (channels > 1) {
          chR[baseIdx + k] += (Math.random() * 2 - 1) * env * gR;
        }
      }
    }

    let lpL = 0;
    let lpR = 0;
    const tailStart = Math.floor(0.018 * sr);
    for (let i = tailStart; i < len; i++) {
      const tSec = i / sr;
      const decay = Math.exp(-tSec * 6.8) * 0.44;
      const coeff = Math.max(0.08, 0.58 * Math.exp(-tSec * 2.8));
      lpL += (Math.random() * 2 - 1 - lpL) * coeff;
      chL[i] += lpL * decay;
      if (channels > 1) {
        lpR += (Math.random() * 2 - 1 - lpR) * coeff;
        chR[i] += lpR * decay;
      }
    }
    return ir;
  }

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.ctx) {
        this.isMobileAudio = Boolean(window.matchMedia?.('(pointer:coarse)').matches);
        try {
          this.ctx = new Ctx({ latencyHint: 'interactive' });
        } catch {
          this.ctx = new Ctx();
        }
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -13;
        comp.knee.value = 16;
        comp.ratio.value = 6.5;
        comp.attack.value = 0.0015;
        comp.release.value = 0.14;
        const concFilter = this.ctx.createBiquadFilter();
        concFilter.type = 'lowpass';
        concFilter.Q.value = 0.7;
        concFilter.frequency.value = 20000;
        const mg = this.ctx.createGain();
        mg.gain.value = 0.94;
        comp.connect(concFilter);
        concFilter.connect(mg);
        mg.connect(this.ctx.destination);
        this.masterComp = comp;
        this.concussionFilter = concFilter;
        this.masterGain = mg;

        // Dedicated multi-layer category mix buses feeding the master dynamics bus
        const fsBus = this.ctx.createGain();
        fsBus.gain.value = 1.0;
        fsBus.connect(comp);
        this.footstepsBus = fsBus;

        const vehBus = this.ctx.createGain();
        vehBus.gain.value = 0.96;
        vehBus.connect(comp);
        this.vehiclesBus = vehBus;

        const wpnBus = this.ctx.createGain();
        wpnBus.gain.value = 1.0;
        wpnBus.connect(comp);
        this.weaponsBus = wpnBus;

        // Single shared ballistic transient shaper for all gunshots (eliminates per-shot WaveShaper 2x allocation)
        const wpnShaper = this.ctx.createWaveShaper();
        wpnShaper.curve = this.getSaturationCurve();
        wpnShaper.oversample = 'none';
        wpnShaper.connect(wpnBus);
        this.weaponsShaper = wpnShaper;

        // Outdoor echo bus: lightweight DelayNode on mobile (eliminates dual FFT ConvolverNode crackles/underruns!), full Convolver on desktop
        const echoIn = this.ctx.createGain();
        echoIn.gain.value = 1.0;
        if (this.isMobileAudio) {
          const echoDelay = this.ctx.createDelay(0.25);
          echoDelay.delayTime.value = 0.095;
          const echoLpf = this.ctx.createBiquadFilter();
          echoLpf.type = 'lowpass';
          echoLpf.frequency.value = 1900;
          const echoOut = this.ctx.createGain();
          echoOut.gain.value = 0.34;
          echoIn.connect(echoDelay);
          echoDelay.connect(echoLpf);
          echoLpf.connect(echoOut);
          echoOut.connect(comp);
          this.echoInput = echoIn;
          this.echoConvolver = null;
          this.indoorReverbInput = null;
          this.indoorReverbWet = null;
        } else {
          const echoHpf = this.ctx.createBiquadFilter();
          echoHpf.type = 'highpass';
          echoHpf.frequency.value = 95;
          const echoLpf = this.ctx.createBiquadFilter();
          echoLpf.type = 'lowpass';
          echoLpf.frequency.value = 3400;
          const conv = this.ctx.createConvolver();
          conv.buffer = this.buildOutdoorEchoIR(this.ctx, false);
          const echoOut = this.ctx.createGain();
          echoOut.gain.value = 0.78;
          echoIn.connect(echoHpf);
          echoHpf.connect(echoLpf);
          echoLpf.connect(conv);
          conv.connect(echoOut);
          echoOut.connect(comp);
          this.echoInput = echoIn;
          this.echoConvolver = conv;

          // Shared indoor/hangar room convolution reverb bus (desktop only for clean mobile audio headroom)
          const roomIn = this.ctx.createGain();
          roomIn.gain.value = 1.0;
          const roomHpf = this.ctx.createBiquadFilter();
          roomHpf.type = 'highpass';
          roomHpf.frequency.value = 130;
          const roomConv = this.ctx.createConvolver();
          roomConv.buffer = this.buildIndoorRoomIR(this.ctx, false);
          const roomWet = this.ctx.createGain();
          roomWet.gain.value = 0.0;
          roomIn.connect(roomHpf);
          roomHpf.connect(roomConv);
          roomConv.connect(roomWet);
          roomWet.connect(comp);
          this.indoorReverbInput = roomIn;
          this.indoorReverbWet = roomWet;
        }

        // Automatically resume AudioContext cleanly if mobile OS suspends it on background/rotation
        if (!this.unlockBound) {
          this.unlockBound = true;
          const resumeIfSuspended = () => {
            if (this.enabled && this.ctx && this.ctx.state === 'suspended') {
              void this.ctx.resume().catch(() => {});
            }
            if (
              this.lobbyMusicDesired &&
              this.enabled &&
              this.musicEnabled &&
              this.customMusicEl &&
              this.customMusicEl.paused
            ) {
              void this.customMusicEl.play().catch(() => {});
            }
          };
          window.addEventListener('pointerdown', resumeIfSuspended, { passive: true });
          window.addEventListener('keydown', resumeIfSuspended, { passive: true });
        }
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getDest(): AudioNode | null {
    const c = this.getCtx();
    if (!c) return null;
    return this.masterComp || c.destination;
  }

  private getCategoryBus(category: 'footsteps' | 'vehicles' | 'weapons'): AudioNode | null {
    const c = this.getCtx();
    if (!c) return null;
    if (category === 'footsteps') return this.footstepsBus || this.masterComp || c.destination;
    if (category === 'vehicles') return this.vehiclesBus || this.masterComp || c.destination;
    return this.weaponsBus || this.masterComp || c.destination;
  }

  /**
   * Smoothly adapts acoustic room reverb when the player enters or leaves buildings/hangars.
   */
  public setEnvironmentAcoustics(indoorFactor: number): void {
    const clamped = Math.max(0, Math.min(1, indoorFactor));
    if (Math.abs(clamped - this.indoorFactor) < 0.02) return;
    this.indoorFactor = clamped;
    if (!this.ctx || !this.indoorReverbWet) return;
    try {
      this.indoorReverbWet.gain.setTargetAtTime(clamped * 0.42, this.ctx.currentTime, 0.12);
    } catch {
      // ignore
    }
  }

  /**
   * Synchronizes the Web Audio API 3D AudioListener position and orientation
   * with the active Three.js player camera every frame.
   */
  public updateListener(
    px: number,
    py: number,
    pz: number,
    fx: number,
    fy: number,
    fz: number,
    ux = 0,
    uy = 1,
    uz = 0,
    dt = 0.016,
  ): void {
    const prevX = this.listenerPos.x;
    const prevY = this.listenerPos.y;
    const prevZ = this.listenerPos.z;
    if (this.hasListenerPos && dt > 0.001) {
      const invDt = 1 / Math.max(0.008, dt);
      this.listenerVel.x = Math.max(-80, Math.min(80, (px - prevX) * invDt));
      this.listenerVel.y = Math.max(-80, Math.min(80, (py - prevY) * invDt));
      this.listenerVel.z = Math.max(-80, Math.min(80, (pz - prevZ) * invDt));
    }
    this.listenerPos.x = px;
    this.listenerPos.y = py;
    this.listenerPos.z = pz;
    this.listenerFwd.x = fx;
    this.listenerFwd.y = fy;
    this.listenerFwd.z = fz;
    this.hasListenerPos = true;

    const c = this.ctx;
    if (!c || !this.enabled || c.state !== 'running') return;
    // Throttle AudioListener AudioParam automation to ~20Hz & skip negligible motion (prevents 600+ param events/sec)
    const nowMs = performance.now();
    if (nowMs - this.lastListenerSyncMs < 48) return;
    const moved =
      Math.abs(px - this.syncedListenerX) +
      Math.abs(py - this.syncedListenerY) +
      Math.abs(pz - this.syncedListenerZ);
    const turned = Math.abs(fx - this.syncedListenerFx) + Math.abs(fz - this.syncedListenerFz);
    if (moved < 0.025 && turned < 0.015 && this.lastListenerSyncMs > 0) return;
    this.lastListenerSyncMs = nowMs;
    this.syncedListenerX = px;
    this.syncedListenerY = py;
    this.syncedListenerZ = pz;
    this.syncedListenerFx = fx;
    this.syncedListenerFz = fz;
    try {
      const l = c.listener;
      const now = c.currentTime;
      if (l.positionX && l.forwardX && l.upX) {
        l.positionX.setTargetAtTime(px, now, 0.032);
        l.positionY.setTargetAtTime(py, now, 0.032);
        l.positionZ.setTargetAtTime(pz, now, 0.032);
        l.forwardX.setTargetAtTime(fx, now, 0.032);
        l.forwardY.setTargetAtTime(fy, now, 0.032);
        l.forwardZ.setTargetAtTime(fz, now, 0.032);
        l.upX.setTargetAtTime(ux, now, 0.032);
        l.upY.setTargetAtTime(uy, now, 0.032);
        l.upZ.setTargetAtTime(uz, now, 0.032);
      } else {
        const legacy = l as AudioListener & {
          setPosition?: (x: number, y: number, z: number) => void;
          setOrientation?: (fx: number, fy: number, fz: number, ux: number, uy: number, uz: number) => void;
        };
        legacy.setPosition?.(px, py, pz);
        legacy.setOrientation?.(fx, fy, fz, ux, uy, uz);
      }
    } catch {
      // ignore unsupported AudioParam scheduling
    }
  }

  /**
   * Builds a 3D Web Audio spatial node graph (equalpower PannerNode + inverse-distance
   * rolloff + atmospheric high-frequency air-absorption LPF + outdoor echo send).
   */
  private createSpatialSourceChain(
    c: AudioContext,
    dest: AudioNode,
    pos: SpatialVec3,
    refDistance: number,
    maxDistance: number,
    rolloffFactor: number,
    echoSendScale = 0.14,
    occlusion = 0,
  ): {
    input: AudioNode;
    distMeters: number;
    distNorm: number;
    audible: boolean;
    delaySec: number;
  } {
    const dx = pos.x - this.listenerPos.x;
    const dy = pos.y - this.listenerPos.y;
    const dz = pos.z - this.listenerPos.z;
    const distMeters = Math.hypot(dx, dy, dz);
    if (distMeters >= maxDistance) {
      return { input: dest, distMeters, distNorm: 1, audible: false, delaySec: 0 };
    }
    const distNorm = Math.max(0, Math.min(1, (distMeters - refDistance) / Math.max(1, maxDistance - refDistance)));
    const delaySec = distMeters > 10 ? Math.min(0.28, (distMeters - 10) / 343) : 0;
    const occ = Math.max(0, Math.min(1, occlusion));

    // True binaural 3D HRTF on desktop/headphones; fast equalpower on mobile for zero audio-thread stutter
    const panner = c.createPanner();
    panner.panningModel = this.isMobileAudio ? 'equalpower' : 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = refDistance;
    panner.maxDistance = maxDistance;
    panner.rolloffFactor = rolloffFactor;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;
    panner.coneOuterGain = 0;

    const now = c.currentTime;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(pos.x, now);
      panner.positionY.setValueAtTime(pos.y, now);
      panner.positionZ.setValueAtTime(pos.z, now);
    } else {
      const legacyPanner = panner as PannerNode & { setPosition?: (x: number, y: number, z: number) => void };
      legacyPanner.setPosition?.(pos.x, pos.y, pos.z);
    }

    // Smooth distance taper + acoustic wall occlusion gain loss
    const edgeGain = c.createGain();
    const edgeFade = distNorm > 0.72 ? Math.max(0.001, 1 - (distNorm - 0.72) / 0.28) : 1.0;
    edgeGain.gain.value = edgeFade * (1 - occ * 0.44);

    // Atmospheric high-frequency air absorption + concrete/wall occlusion muffling LPF
    const airLpf = c.createBiquadFilter();
    airLpf.type = 'lowpass';
    airLpf.Q.value = occ > 0.2 ? 0.85 : 0.65;
    const airCutoff = Math.max(680, 16500 * Math.pow(0.045, Math.pow(distNorm, 0.9)));
    const occCutoff = 640 + (1 - occ) * 14500;
    airLpf.frequency.value = Math.min(airCutoff, occCutoff);

    airLpf.connect(panner);
    panner.connect(edgeGain);
    edgeGain.connect(dest);

    if (this.echoInput && echoSendScale > 0.01 && distNorm > 0.08) {
      const echoSend = c.createGain();
      echoSend.gain.value = Math.min(0.45, echoSendScale * (0.35 + distNorm * 0.9) * edgeFade * (1 - occ * 0.35));
      airLpf.connect(echoSend);
      echoSend.connect(this.echoInput);
    }
    if (this.indoorReverbInput && this.indoorFactor > 0.08 && distNorm < 0.75) {
      const roomSend = c.createGain();
      roomSend.gain.value = Math.min(0.55, (0.28 + echoSendScale) * (1 - distNorm * 0.6) * edgeFade);
      airLpf.connect(roomSend);
      roomSend.connect(this.indoorReverbInput);
    }

    return { input: airLpf, distMeters, distNorm, audible: true, delaySec };
  }

  private getNoiseBuffer(): AudioBuffer | null {
    const c = this.getCtx();
    if (!c) return null;
    if (!this.noiseBuf) {
      this.noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 1.6), c.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.84 * b0 + 0.16 * w;
        b1 = 0.96 * b1 + 0.04 * w;
        data[i] = w * 0.68 + b0 * 0.22 + b1 * 0.1;
      }
    }
    return this.noiseBuf;
  }

  public tone(freq: number, dur: number, type: OscillatorType, vol: number): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      if (!c || !dest || c.state !== 'running') return;
      const safeFreq = Math.max(28, Math.min(14000, freq));
      const safeDur = Math.max(0.015, Math.min(2.5, dur));
      const safeVol = Math.max(0.002, Math.min(0.85, vol));
      const o = c.createOscillator();
      const g = c.createGain();
      const now = c.currentTime;
      o.type = type;
      o.frequency.setValueAtTime(safeFreq, now);
      o.frequency.exponentialRampToValueAtTime(Math.max(22, safeFreq * 0.35), now + safeDur);
      g.gain.setValueAtTime(safeVol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + safeDur);
      o.connect(g);
      g.connect(dest);
      o.start(now);
      o.stop(now + safeDur + 0.02);
    } catch {
      // ignore audio lock before gesture
    }
  }

  private shaperCurve: Float32Array<ArrayBuffer> | null = null;

  private getSaturationCurve(): Float32Array<ArrayBuffer> {
    if (!this.shaperCurve) {
      const n = 256;
      const curve = new Float32Array(new ArrayBuffer(n * 4));
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        // Asymmetric warm ballistic transient clipper (gives crisp muzzle snap without harsh digital clipping)
        const drive = x >= 0 ? 5.6 : 4.6;
        curve[i] = ((Math.PI + drive) * x) / (Math.PI + drive * Math.abs(x));
      }
      this.shaperCurve = curve;
    }
    return this.shaperCurve;
  }

  /**
   * Builds a physically inspired distant-combat acoustic chain:
   * - Cascaded dual 12dB/oct (24dB/oct total) low-pass air-absorption filters rolling down to ~460Hz at far range
   * - Subtle high-pass proximity thinning so far gunfire sounds distant rather than in-your-face boomy
   * - Distance-based stereo pan narrowing + slight scattering jitter (less directional precision when far)
   * - Speed-of-sound propagation delay (~343 m/s, capped at 0.42s)
   */
  private createDistantCombatChain(
    c: AudioContext,
    dest: AudioNode,
    pan: number,
    distMeters: number,
    maxDist = 250,
    occlusion = 0,
  ): {
    input: AudioNode;
    tail: AudioNode;
    distNorm: number;
    distBlur: number;
    delaySec: number;
  } {
    const clampedDist = Math.max(0, distMeters);
    const distNorm = clampedDist > 14 ? Math.min(1, (clampedDist - 14) / Math.max(60, maxDist - 14)) : 0;
    const distBlur = clampedDist > 26 ? Math.min(1, (clampedDist - 26) / Math.max(60, maxDist - 26)) : 0;
    const delaySec = clampedDist > 16 ? Math.min(0.42, (clampedDist - 16) / 343) : 0;
    const occ = Math.max(0, Math.min(1, occlusion));

    // Far or wall-occluded shots lose stereo pinpoint accuracy due to diffraction & terrain scattering
    const blurredPan =
      pan * (1 - distBlur * 0.66) * (1 - occ * 0.25) +
      (distBlur > 0.08 ? (Math.random() - 0.5) * distBlur * 0.22 : 0);

    let outNode: AudioNode = dest;
    if (Math.abs(blurredPan) > 0.015 && typeof c.createStereoPanner === 'function') {
      const panner = c.createStereoPanner();
      panner.pan.value = Math.max(-0.95, Math.min(0.95, blurredPan));
      panner.connect(dest);
      outNode = panner;
    }

    let head: AudioNode = outNode;
    if (distNorm > 0.01 || occ > 0.05) {
      // Stage 2 Low-Pass (steep 24dB/oct air absorption + wall occlusion muffling)
      const airLpf2 = c.createBiquadFilter();
      airLpf2.type = 'lowpass';
      airLpf2.Q.value = occ > 0.2 ? 0.8 : 0.58;
      const distCutoffHz = Math.max(460, 17500 * Math.pow(0.028, Math.pow(distNorm, 0.88)));
      const occCutoffHz = 760 + (1 - occ) * 15500;
      const cutoffHz = Math.min(distCutoffHz, occCutoffHz);
      airLpf2.frequency.value = cutoffHz * 1.18;
      airLpf2.connect(head);
      head = airLpf2;

      // Stage 1 Low-Pass (primary atmospheric / concrete wall roll-off)
      const airLpf1 = c.createBiquadFilter();
      airLpf1.type = 'lowpass';
      airLpf1.Q.value = 0.72;
      airLpf1.frequency.value = cutoffHz;
      airLpf1.connect(head);
      head = airLpf1;

      if (distNorm > 0.22) {
        const distHpf = c.createBiquadFilter();
        distHpf.type = 'highpass';
        distHpf.Q.value = 0.6;
        distHpf.frequency.value = 65 + distNorm * 115;
        distHpf.connect(head);
        head = distHpf;
      }
    }

    return { input: head, tail: outNode, distNorm, distBlur, delaySec };
  }

  public gunshot(
    weaponIndex: number,
    silenced: boolean,
    volumeScale = 1,
    pan = 0,
    distMeters = 0,
    occlusion = 0,
  ): void {
    if (!this.enabled || volumeScale <= 0.012) return;
    // Per-weapon hyper-realistic CODM / MW ballistic acoustic profile table for ALL 18 firearms:
    // [0:crackHz, 1:crackDur, 2:punchHz, 3:blastHz, 4:blastDur, 5:subStartHz, 6:subDur, 7:vol, 8:tailDur,
    //  9:mechDelayMs, 10:mechHz, 11:echoSend, 12:slapMs, 13:slapGain, 14:chamberQ,
    //  15:bodyStartHz, 16:bodyEndHz, 17:bodyGain, 18:actionType(0=piston,1=slide,2=bolt,3=pump,4=belt,5=drum,6=val,7=dmr)]
    const profiles: [
      number, number, number, number, number, number, number, number, number,
      number, number, number, number, number, number,
      number, number, number, number
    ][] = [
      [6650, 0.038, 560, 2320, 0.130, 186, 0.052, 0.86, 0.31, 32, 2860, 0.45, 114, 0.24, 1.42, 1180, 310, 0.28, 0], // 0 HK416A5 (5.56mm crisp short-stroke piston)
      [7120, 0.033, 615, 2560, 0.118, 198, 0.045, 0.83, 0.27, 27, 3040, 0.41, 106, 0.22, 1.52, 1420, 380, 0.26, 0], // 1 SIG MCX (M13 tight rapid carbine bark)
      [4050, 0.072, 315, 1340, 0.225, 124, 0.094, 1.02, 0.49, 44, 1720, 0.65, 148, 0.36, 1.06, 680, 135, 0.38, 7],  // 2 ParaFAL 7.62 (heavy NATO battle-rifle thunder)
      [7680, 0.022, 710, 3120, 0.070, 232, 0.032, 0.67, 0.14, 18, 3520, 0.24, 88, 0.15, 1.68, 2150, 620, 0.22, 1],  // 3 MP7A1 (4.6mm high-velocity tight PDW zip)
      [6580, 0.025, 625, 2680, 0.078, 212, 0.036, 0.70, 0.16, 20, 3240, 0.27, 92, 0.17, 1.56, 1680, 440, 0.25, 1],  // 4 Glock 18C (snappy polymer slide full-auto pop)
      [2920, 0.090, 218, 920, 0.330, 98, 0.138, 1.15, 0.60, 250, 820, 0.74, 176, 0.42, 0.92, 460, 72, 0.46, 0],    // 5 Benelli M4 (12ga gas-operated cannon boom)
      [3780, 0.112, 224, 1140, 0.500, 78, 0.192, 1.26, 0.96, 560, 1080, 0.96, 255, 0.56, 0.90, 920, 115, 0.48, 2],  // 6 CheyTac M200 (.408 supersonic canyon whip + bolt)
      [3250, 0.028, 370, 1220, 0.088, 146, 0.042, 0.65, 0.15, 24, 3080, 0.11, 80, 0.07, 1.92, 860, 260, 0.20, 6],   // 7 AS VAL (9x39mm subsonic baffle thuck + steel bolt)
      [5840, 0.044, 472, 1980, 0.146, 164, 0.060, 0.92, 0.36, 26, 2480, 0.54, 128, 0.30, 1.26, 1040, 250, 0.32, 4], // 8 M249 SAW (5.56mm open-bolt + belt-link rattle)
      [8120, 0.019, 745, 3380, 0.060, 246, 0.028, 0.63, 0.12, 16, 3680, 0.21, 82, 0.13, 1.78, 2480, 740, 0.21, 1],  // 9 FN P90 (5.7mm ultra-crisp bullpup supersonic zip)
      [3180, 0.074, 248, 1020, 0.265, 110, 0.116, 1.06, 0.48, 105, 920, 0.66, 158, 0.37, 0.96, 520, 88, 0.42, 5],   // 10 AA-12 (12ga rhythmic full-auto drum thump)
      [3380, 0.124, 182, 900, 0.560, 64, 0.224, 1.30, 1.08, 630, 920, 1.00, 296, 0.62, 0.84, 380, 48, 0.56, 2],    // 11 Barrett MRAD (.50/.338 anti-materiel shockwave)
      [5240, 0.056, 428, 1820, 0.205, 152, 0.082, 0.98, 0.42, 66, 1820, 0.60, 146, 0.33, 1.24, 1050, 240, 0.34, 1], // 12 MK23 SOCOM (.45 heavy tactical hand-cannon)
      [7220, 0.025, 655, 2860, 0.080, 218, 0.036, 0.70, 0.16, 20, 3320, 0.29, 92, 0.18, 1.60, 1920, 510, 0.24, 1],  // 13 Scorpion EVO 3 (9mm crisp Czech blowback SMG)
      [2680, 0.098, 204, 840, 0.370, 90, 0.150, 1.18, 0.66, 245, 760, 0.78, 184, 0.45, 0.88, 420, 64, 0.50, 3],    // 14 KSG-12 (12ga bullpup cannon + CHK-CHK pump)
      [4520, 0.084, 308, 1360, 0.350, 108, 0.136, 1.12, 0.70, 86, 1480, 0.80, 200, 0.45, 1.08, 1040, 220, 0.38, 7], // 15 SVD Dragunov (7.62x54R sharp Russian DMR whip)
      [4760, 0.076, 344, 1480, 0.295, 118, 0.118, 1.06, 0.60, 64, 1740, 0.74, 180, 0.40, 1.14, 1140, 255, 0.36, 7], // 16 Mk14 EBR (7.62 NATO metallic chassis DMR)
      [3920, 0.068, 296, 1280, 0.230, 118, 0.096, 1.02, 0.50, 34, 1620, 0.68, 156, 0.36, 1.02, 610, 118, 0.40, 4],  // 17 PKM Pecheneg (7.62x54R hammering steel LMG)
    ];

    try {
      const c = this.getCtx();
      const dest = this.weaponsShaper || this.weaponsBus || this.getDest();
      const rawDest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !rawDest || !buf) return;

      if (c.state !== 'running') return;

      if (distMeters > 10) {
        const nowMs = performance.now();
        const minGap = this.isMobileAudio ? 95 : 48;
        if (nowMs - this.lastRemoteGunshotMs < minGap) return;
        this.lastRemoteGunshotMs = nowMs;
      }

      const isSuppressed = silenced || weaponIndex === 7;
      const q = profiles[weaponIndex] || profiles[0];
      const actionType = q[18];
      const v = Math.min(1.30, volumeScale * q[7] * (isSuppressed ? 0.46 : 1));
      const pitchJitter = 0.96 + Math.random() * 0.08;
      const bufOffset = Math.random() * 0.55;

      const occ = Math.max(0, Math.min(1, occlusion));
      const chain = this.createDistantCombatChain(c, dest, pan, distMeters, 220, occ);
      const distNorm = chain.distNorm;
      const t = c.currentTime + chain.delaySec;
      const isFarShot = distMeters > 45;

      const masterOut = c.createGain();
      masterOut.gain.value = v * (1 - distNorm * 0.22) * (1 - occ * 0.34);
      masterOut.connect(chain.input);

      // Shared Outdoor Valley/Urban Echo Convolver Bus
      if (this.echoInput) {
        const allowEcho = distMeters < 18 || c.currentTime - this.lastDistantEchoAt > (this.isMobileAudio ? 0.08 : 0.045);
        if (allowEcho) {
          if (distMeters >= 18) this.lastDistantEchoAt = c.currentTime;
          const distWetBoost = 1.0 + distNorm * 1.5;
          const echoAmount = (isSuppressed ? 0.07 : q[11]) * distWetBoost * (1 - occ * 0.28);
          const echoSend = c.createGain();
          echoSend.gain.value = Math.min(1.25, echoAmount);
          if (distNorm > 0.12) {
            const echoDamp = c.createBiquadFilter();
            echoDamp.type = 'lowpass';
            echoDamp.frequency.value = Math.max(520, 2600 * (1 - distNorm * 0.72));
            masterOut.connect(echoDamp);
            echoDamp.connect(echoSend);
          } else {
            masterOut.connect(echoSend);
          }
          echoSend.connect(this.echoInput);
        }
      }
      if (this.indoorReverbInput && this.indoorFactor > 0.06 && distMeters < 38) {
        const roomSend = c.createGain();
        roomSend.gain.value = Math.min(0.95, (isSuppressed ? 0.20 : 0.74) * (1 - distMeters / 42));
        masterOut.connect(roomSend);
        roomSend.connect(this.indoorReverbInput);
      }

      // 1. High-SPL Supersonic Muzzle Transient / SOCOM QDC Suppressed Gas-Baffle Puff
      if (!isFarShot || distNorm < 0.68) {
        const crackAtten = Math.max(0.14, 1 - distNorm * 0.82);
        const crackSrc = c.createBufferSource();
        crackSrc.buffer = buf;
        crackSrc.playbackRate.value = pitchJitter * (isSuppressed ? 1.26 : 1.16 - distNorm * 0.24);
        const crackFilter = c.createBiquadFilter();
        crackFilter.type = isSuppressed || distNorm > 0.45 ? 'bandpass' : 'highpass';
        crackFilter.Q.value = isSuppressed ? 3.4 : distNorm > 0.45 ? 1.1 : 0.74;
        crackFilter.frequency.setValueAtTime(
          (isSuppressed ? 3550 : q[0] * 0.70) * (1 - distNorm * 0.65) * pitchJitter,
          t,
        );
        crackFilter.frequency.exponentialRampToValueAtTime(
          Math.max(240, (isSuppressed ? 900 : 980) * (1 - distNorm * 0.6)),
          t + (isSuppressed ? 0.034 : q[1] * (1 + distNorm * 0.45)),
        );
        const crackGain = c.createGain();
        crackGain.gain.setValueAtTime((isSuppressed ? 0.80 : 1.18) * crackAtten, t);
        crackGain.gain.exponentialRampToValueAtTime(0.001, t + (isSuppressed ? 0.036 : q[1] * (0.96 + distNorm * 0.4)));
        crackSrc.connect(crackFilter);
        crackFilter.connect(crackGain);
        crackGain.connect(masterOut);
        crackSrc.start(t, bufOffset, (isSuppressed ? 0.05 : q[1] * 1.5) + 0.04);
      }

      // 2. Chamber Pressure Bark / Suppressed Subsonic Pneumatic Thuck
      const punchSrc = c.createBufferSource();
      punchSrc.buffer = buf;
      punchSrc.playbackRate.value = pitchJitter * (isSuppressed ? 0.78 : 0.90 - distNorm * 0.16);
      const punchFlt = c.createBiquadFilter();
      punchFlt.type = 'bandpass';
      punchFlt.Q.value = isSuppressed ? 2.5 : Math.max(0.75, q[14] * (1 - distNorm * 0.32));
      punchFlt.frequency.setValueAtTime((isSuppressed ? 430 : q[2] * (1.30 - distNorm * 0.42)) * pitchJitter, t);
      punchFlt.frequency.exponentialRampToValueAtTime(isSuppressed ? 112 : 96, t + (isSuppressed ? 0.052 : q[4] * (0.68 + distNorm * 0.38)));
      const punchGain = c.createGain();
      punchGain.gain.setValueAtTime(isSuppressed ? 0.64 : 1.06, t);
      punchGain.gain.exponentialRampToValueAtTime(0.001, t + (isSuppressed ? 0.058 : q[4] * (0.72 + distNorm * 0.42)));
      punchSrc.connect(punchFlt);
      punchFlt.connect(punchGain);
      punchGain.connect(masterOut);
      punchSrc.start(t, (bufOffset + 0.17) % 0.65, (isSuppressed ? 0.08 : q[4] * 1.45) + 0.05);

      // 3. Per-Weapon Unique Barrel & Receiver Acoustic Voice (gives every single gun its unmistakable signature!)
      if (!isFarShot) {
        const bodyOsc = c.createOscillator();
        const bodyFlt = c.createBiquadFilter();
        const bodyGain = c.createGain();
        bodyOsc.type = actionType === 2 || actionType === 3 || actionType === 5 ? 'sawtooth' : actionType === 7 || actionType === 4 ? 'square' : 'triangle';
        bodyOsc.frequency.setValueAtTime((isSuppressed ? q[15] * 0.55 : q[15]) * pitchJitter, t);
        bodyOsc.frequency.exponentialRampToValueAtTime(Math.max(40, q[16] * (isSuppressed ? 0.65 : 1)), t + Math.min(0.095, q[4] * 0.42));
        bodyFlt.type = 'bandpass';
        bodyFlt.frequency.value = (isSuppressed ? q[15] * 0.6 : q[15] * 0.85) * pitchJitter;
        bodyFlt.Q.value = actionType === 7 ? 2.6 : actionType === 1 ? 2.2 : 1.6;
        const bGainVal = q[17] * (isSuppressed ? 0.42 : 1.0) * Math.max(0.25, 1 - distNorm * 0.72);
        bodyGain.gain.setValueAtTime(bGainVal, t);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.11, q[4] * 0.48));
        bodyOsc.connect(bodyFlt);
        bodyFlt.connect(bodyGain);
        bodyGain.connect(masterOut);
        bodyOsc.start(t);
        bodyOsc.stop(t + Math.min(0.13, q[4] * 0.55));
      }

      // 4. Expanding Propellant Gas Blast Wave
      const blastDur = (isSuppressed ? 0.066 : q[8]) * (1 + distNorm * 0.48);
      const blastSrc = c.createBufferSource();
      blastSrc.buffer = buf;
      blastSrc.playbackRate.value = pitchJitter * (0.82 - distNorm * 0.18);
      const blastFilter = c.createBiquadFilter();
      blastFilter.type = 'lowpass';
      blastFilter.Q.value = 1.08;
      blastFilter.frequency.setValueAtTime(
        Math.max(380, q[3] * (isSuppressed ? 0.18 : 1.50 * (1 - distNorm * 0.62))),
        t,
      );
      blastFilter.frequency.exponentialRampToValueAtTime(isSuppressed ? 118 : 102, t + blastDur);
      const blastGain = c.createGain();
      blastGain.gain.setValueAtTime(isSuppressed ? 0.13 : 0.94 * (1 + distNorm * 0.25), t);
      blastGain.gain.exponentialRampToValueAtTime(0.001, t + blastDur);
      blastSrc.connect(blastFilter);
      blastFilter.connect(blastGain);
      blastGain.connect(masterOut);
      blastSrc.start(t, (bufOffset + 0.31) % 0.65, blastDur + 0.06);

      // 5. Deep Sub-Bass Chest Recoil Kick
      if (!isFarShot) {
        const subOsc = c.createOscillator();
        const subGain = c.createGain();
        subOsc.type = actionType === 2 || actionType === 3 || actionType === 5 || weaponIndex === 5 ? 'sine' : 'triangle';
        subOsc.frequency.setValueAtTime((isSuppressed ? 144 : q[5] * 1.06) * pitchJitter, t);
        subOsc.frequency.exponentialRampToValueAtTime(isSuppressed ? 46 : 30, t + (isSuppressed ? 0.042 : q[6]));
        subGain.gain.setValueAtTime((isSuppressed ? 0.36 : 0.86) * Math.max(0.28, 1 - distNorm * 0.65), t);
        subGain.gain.exponentialRampToValueAtTime(0.001, t + (isSuppressed ? 0.046 : q[6]));
        subOsc.connect(subGain);
        subGain.connect(masterOut);
        subOsc.start(t);
        subOsc.stop(t + (isSuppressed ? 0.056 : q[6] + 0.02));
      }

      // 6. Distinct Multi-Tap Valley & Urban Slapback Echoes
      if (!isSuppressed && !isFarShot && volumeScale > 0.14) {
        const slap1Delay = (q[12] / 1000) * (1 + distNorm * 0.45);
        const slap1Dur = Math.min(1.15, q[8] * (1.35 + distNorm * 0.4));
        const s1Src = c.createBufferSource();
        s1Src.buffer = buf;
        s1Src.playbackRate.value = (0.76 - distNorm * 0.16) * pitchJitter;
        const s1Flt = c.createBiquadFilter();
        s1Flt.type = distNorm > 0.3 ? 'lowpass' : 'bandpass';
        s1Flt.Q.value = 0.72;
        s1Flt.frequency.setValueAtTime(
          Math.max(420, Math.min(1420, q[3] * 0.64) * (1 - distNorm * 0.58)),
          t + slap1Delay,
        );
        s1Flt.frequency.exponentialRampToValueAtTime(140, t + slap1Delay + slap1Dur);
        const s1Gain = c.createGain();
        s1Gain.gain.setValueAtTime(0.001, t);
        s1Gain.gain.linearRampToValueAtTime(q[13] * v * (0.64 + distNorm * 0.35), t + slap1Delay + 0.022);
        s1Gain.gain.exponentialRampToValueAtTime(0.001, t + slap1Delay + slap1Dur);
        s1Src.connect(s1Flt);
        s1Flt.connect(s1Gain);
        s1Gain.connect(rawDest);
        s1Src.start(t + slap1Delay, (bufOffset + 0.43) % 0.6, slap1Dur + 0.05);

        if (!this.isMobileAudio && distMeters < 8 && q[11] >= 0.48 && volumeScale > 0.25) {
          const slap2Delay = slap1Delay * 2.15;
          const slap2Dur = Math.min(1.38, q[8] * (1.65 + distNorm * 0.35));
          const s2Src = c.createBufferSource();
          s2Src.buffer = buf;
          s2Src.playbackRate.value = (0.64 - distNorm * 0.14) * pitchJitter;
          const s2Flt = c.createBiquadFilter();
          s2Flt.type = 'lowpass';
          s2Flt.Q.value = 0.65;
          s2Flt.frequency.setValueAtTime(
            Math.max(320, Math.min(740, q[3] * 0.38) * (1 - distNorm * 0.42)),
            t + slap2Delay,
          );
          s2Flt.frequency.exponentialRampToValueAtTime(102, t + slap2Delay + slap2Dur);
          const s2Gain = c.createGain();
          s2Gain.gain.setValueAtTime(0.001, t);
          s2Gain.gain.linearRampToValueAtTime(q[13] * v * (0.40 + distNorm * 0.32), t + slap2Delay + 0.04);
          s2Gain.gain.exponentialRampToValueAtTime(0.001, t + slap2Delay + slap2Dur);
          s2Src.connect(s2Flt);
          s2Flt.connect(s2Gain);
          s2Gain.connect(rawDest);
          s2Src.start(t + slap2Delay, (bufOffset + 0.11) % 0.55, slap2Dur + 0.06);
        }
      }

      // 7. Authentic Per-Action Mechanical Cycle + Realistic Brass Shell-Casing Clink (close-range < 22m)
      if (q[9] > 0 && volumeScale > 0.30 && distMeters < 22) {
        const mTime = t + q[9] / 1000;
        const boltSrc = c.createBufferSource();
        boltSrc.buffer = buf;
        boltSrc.playbackRate.value = (actionType === 6 ? 1.62 : 1.40) * pitchJitter;
        const boltFlt = c.createBiquadFilter();
        boltFlt.type = 'bandpass';
        boltFlt.Q.value = actionType === 6 ? 6.2 : 4.8;
        boltFlt.frequency.setValueAtTime(q[10] * pitchJitter, mTime);
        boltFlt.frequency.exponentialRampToValueAtTime(q[10] * 0.54, mTime + 0.042);
        const boltGain = c.createGain();
        boltGain.gain.setValueAtTime((actionType === 6 ? 0.32 : isSuppressed ? 0.26 : 0.16) * volumeScale, mTime);
        boltGain.gain.exponentialRampToValueAtTime(0.001, mTime + 0.050);
        boltSrc.connect(boltFlt);
        boltFlt.connect(boltGain);
        boltGain.connect(dest);
        boltSrc.start(mTime, (bufOffset + 0.22) % 0.6, 0.058);

        // Unique 2nd-stage mechanical action:
        // - actionType 2 (CheyTac / Barrett): 2-stage heavy bolt lift + push-lock clank
        // - actionType 3 (KSG-12): crisp dual-stroke CHK-CHK pump rack
        // - actionType 4 (M249 / PKM): metallic brass belt-link rattle
        // - actionType 5 (AA-12) or Benelli M4 (id 5): gas-bolt/drum spring slam
        if (actionType === 2 || actionType === 3 || actionType === 4 || actionType === 5 || weaponIndex === 5) {
          const isBelt = actionType === 4;
          const isPump = actionType === 3;
          const isBolt = actionType === 2;
          const lockTime = mTime + (isBelt ? 0.032 : isPump ? 0.125 : isBolt ? 0.145 : 0.095);
          const lockSrc = c.createBufferSource();
          lockSrc.buffer = buf;
          lockSrc.playbackRate.value = (isBelt ? 1.95 : isPump ? 1.65 : 1.52) * pitchJitter;
          const lockFlt = c.createBiquadFilter();
          lockFlt.type = 'bandpass';
          lockFlt.Q.value = isBelt ? 7.2 : isPump ? 4.2 : 5.6;
          lockFlt.frequency.setValueAtTime(q[10] * (isBelt ? 1.58 : isPump ? 1.32 : 1.24) * pitchJitter, lockTime);
          const lockGain = c.createGain();
          lockGain.gain.setValueAtTime((isBelt ? 0.10 : isPump ? 0.18 : 0.14) * volumeScale, lockTime);
          lockGain.gain.exponentialRampToValueAtTime(0.001, lockTime + (isBelt ? 0.028 : 0.048));
          lockSrc.connect(lockFlt);
          lockFlt.connect(lockGain);
          lockGain.connect(dest);
          lockSrc.start(lockTime, (bufOffset + 0.37) % 0.6, 0.054);
        }

        // Local player realistic brass casing / 12ga hull bounce clink (adds unmistakable CODM physicality!)
        if (distMeters < 4 && volumeScale > 0.55) {
          const isShotgunHull = weaponIndex === 5 || weaponIndex === 10 || weaponIndex === 14;
          const casingDelay = actionType === 2 ? 0.84 : isShotgunHull ? 0.44 : 0.30 + Math.random() * 0.14;
          const cTime = t + casingDelay;
          const caseOsc = c.createOscillator();
          const caseGain = c.createGain();
          caseOsc.type = isShotgunHull ? 'triangle' : 'sine';
          const baseClinkHz = isShotgunHull
            ? 920 + Math.random() * 180
            : (weaponIndex === 2 || weaponIndex === 6 || weaponIndex === 11 || weaponIndex === 15 || weaponIndex === 16 || weaponIndex === 17 ? 3850 : 4950) +
              Math.random() * 680;
          caseOsc.frequency.setValueAtTime(baseClinkHz, cTime);
          caseOsc.frequency.exponentialRampToValueAtTime(baseClinkHz * 0.82, cTime + 0.028);
          caseGain.gain.setValueAtTime(0.0001, cTime);
          caseGain.gain.linearRampToValueAtTime((isShotgunHull ? 0.042 : 0.032) * volumeScale, cTime + 0.003);
          caseGain.gain.exponentialRampToValueAtTime(0.0001, cTime + (isShotgunHull ? 0.042 : 0.030));
          caseOsc.connect(caseGain);
          caseGain.connect(rawDest);
          caseOsc.start(cTime);
          caseOsc.stop(cTime + 0.05);
        }
      }
    } catch {
      // ignore audio lock
    }
  }

  public playVehicleExit(position?: SpatialVec3): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const bus = this.getCategoryBus('vehicles');
      const buf = this.getNoiseBuffer();
      if (!c || !bus || !buf) return;

      let outNode: AudioNode = bus;
      let t = c.currentTime;
      if (position) {
        const sp = this.createSpatialSourceChain(c, bus, position, 3.0, 52, 1.55, 0.12);
        if (!sp.audible) return;
        outNode = sp.input;
        t += sp.delaySec;
      }

      // Layer 1: Metallic door latch release click
      const latch = c.createOscillator();
      const lg = c.createGain();
      latch.type = 'triangle';
      latch.frequency.setValueAtTime(520, t);
      latch.frequency.exponentialRampToValueAtTime(190, t + 0.045);
      lg.gain.setValueAtTime(0.14, t);
      lg.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      latch.connect(lg);
      lg.connect(outNode);
      latch.start(t);
      latch.stop(t + 0.055);

      // Layer 2: Heavy damped car door slam thud
      const src = c.createBufferSource();
      src.buffer = buf;
      const flt = c.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 340;
      const g = c.createGain();
      g.gain.setValueAtTime(0.28, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.21);
      src.connect(flt);
      flt.connect(g);
      g.connect(outNode);
      src.start(t + 0.05, 0, 0.18);

      // Layer 3: Chassis low-end door seal thump
      const thump = c.createOscillator();
      const tg = c.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(94, t + 0.05);
      thump.frequency.exponentialRampToValueAtTime(36, t + 0.18);
      tg.gain.setValueAtTime(0.22, t + 0.05);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      thump.connect(tg);
      tg.connect(outNode);
      thump.start(t + 0.05);
      thump.stop(t + 0.2);
    } catch {
      // ignore
    }
  }

  public playLowFuelBeep(): void {
    this.tone(920, 0.07, 'triangle', 0.065);
  }

  public playGrenadeBounce(): void {
    if (!this.enabled) return;
    this.tone(1680, 0.032, 'triangle', 0.08);
    setTimeout(() => this.tone(1120, 0.028, 'sine', 0.045), 22);
  }

  public playSmokeDeploy(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      this.tone(1450, 0.04, 'triangle', 0.08);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const flt = c.createBiquadFilter();
      flt.type = 'bandpass';
      flt.Q.value = 1.4;
      flt.frequency.setValueAtTime(2800, t);
      flt.frequency.exponentialRampToValueAtTime(920, t + 0.72);
      const g = c.createGain();
      g.gain.setValueAtTime(0.02, t);
      g.gain.linearRampToValueAtTime(0.26, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
      src.connect(flt);
      flt.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + 0.76);
    } catch {
      // ignore
    }
  }

  public playSlide(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;

      // Layer 1: High-texture boot/gravel fabric slide friction sweep
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const flt = c.createBiquadFilter();
      flt.type = 'bandpass';
      flt.Q.value = 1.15;
      flt.frequency.setValueAtTime(1950, t);
      flt.frequency.exponentialRampToValueAtTime(380, t + 0.46);
      const g = c.createGain();
      g.gain.setValueAtTime(0.01, t);
      g.gain.linearRampToValueAtTime(0.26, t + 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      src.connect(flt);
      flt.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + 0.52);

      // Layer 2: Kinetic knee-pad drop impact thump + wind rush
      const sub = c.createOscillator();
      const subG = c.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(132, t);
      sub.frequency.exponentialRampToValueAtTime(48, t + 0.14);
      subG.gain.setValueAtTime(0.22, t);
      subG.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      sub.connect(subG);
      subG.connect(dest);
      sub.start(t);
      sub.stop(t + 0.17);
    } catch {
      // ignore
    }
  }

  public playVault(): void {
    if (!this.enabled) return;
    this.tone(180, 0.09, 'triangle', 0.14);
    setTimeout(() => this.tone(310, 0.08, 'sine', 0.11), 65);
  }

  public playFlashbang(blindIntensity = 0.8): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      // Sharp concussive pop
      const src = c.createBufferSource();
      src.buffer = buf;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 650;
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.38, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      src.connect(hp);
      hp.connect(ng);
      ng.connect(dest);
      src.start(t);
      src.stop(t + 0.2);

      // High-pitched ear-ringing tinnitus fade proportional to flash intensity
      if (blindIntensity > 0.18) {
        const ring = c.createOscillator();
        const rg = c.createGain();
        ring.type = 'sine';
        ring.frequency.setValueAtTime(5180, t);
        ring.frequency.exponentialRampToValueAtTime(4620, t + 2.4 * blindIntensity);
        rg.gain.setValueAtTime(0.001, t);
        rg.gain.linearRampToValueAtTime(0.11 * Math.min(1, blindIntensity), t + 0.05);
        rg.gain.exponentialRampToValueAtTime(0.0008, t + 2.6 * blindIntensity);
        ring.connect(rg);
        rg.connect(dest);
        ring.start(t);
        ring.stop(t + 2.7 * blindIntensity);
      }
    } catch {
      // ignore
    }
  }

  public playMolotovShatter(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      // Glass shatter metallic pings
      [2650, 3480, 4190, 2940].forEach((freq, idx) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + idx * 0.015);
        g.gain.setValueAtTime(0.09, t + idx * 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.015 + 0.09);
        osc.connect(g);
        g.connect(dest);
        osc.start(t + idx * 0.015);
        osc.stop(t + idx * 0.015 + 0.1);
      });
      // Fire whoosh ignition
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(540, t);
      lp.frequency.exponentialRampToValueAtTime(1650, t + 0.25);
      lp.frequency.exponentialRampToValueAtTime(420, t + 0.85);
      const fg = c.createGain();
      fg.gain.setValueAtTime(0.02, t);
      fg.gain.linearRampToValueAtTime(0.28, t + 0.08);
      fg.gain.exponentialRampToValueAtTime(0.001, t + 0.88);
      src.connect(lp);
      lp.connect(fg);
      fg.connect(dest);
      src.start(t);
      src.stop(t + 0.9);
    } catch {
      // ignore
    }
  }

  public playReviveComplete(): void {
    if (!this.enabled) return;
    this.tone(523.25, 0.11, 'triangle', 0.13);
    setTimeout(() => this.tone(659.25, 0.11, 'triangle', 0.13), 85);
    setTimeout(() => this.tone(783.99, 0.18, 'triangle', 0.16), 170);
  }

  public playTargetSteelPing(headshot: boolean): void {
    if (!this.enabled) return;
    this.tone(headshot ? 1980 : 1220, headshot ? 0.14 : 0.09, 'triangle', headshot ? 0.18 : 0.12);
    if (headshot) {
      setTimeout(() => this.tone(2640, 0.11, 'sine', 0.12), 30);
    }
  }

  /**
   * Multi-Layer 3D Spatial Footstep Synthesizer (Web Audio API):
   * - Layer 1: Low-frequency heel impact & surface body resonance
   * - Layer 2: Delayed heel-to-toe weight transfer grit/foliage/splash/snow roll
   * - Layer 3: High-frequency surface micro-detail (twig snap, snow crystal crunch, metal ring, water spray)
   * - Layer 4: Tactical clothing/gear foley rustle
   * Supports true 3D PannerNode HRTF + inverse-distance attenuation + air absorption when `position` is supplied.
   */
  public playFootstep(sprintOrOpts: boolean | FootstepPlayOptions = false): void {
    if (!this.enabled) return;
    const opts: FootstepPlayOptions = typeof sprintOrOpts === 'boolean' ? { sprint: sprintOrOpts } : sprintOrOpts;
    const sprint = Boolean(opts.sprint);
    const crouch = Boolean(opts.crouch);
    const surface: FootstepSurface = opts.surface || 'grass';
    const isLocal = opts.isLocal ?? !opts.position;
    const volScale = Math.max(0.05, Math.min(1.25, opts.volume ?? 1));

    try {
      const c = this.getCtx();
      const bus = this.getCategoryBus('footsteps');
      const buf = this.getNoiseBuffer();
      if (!c || !bus || !buf) return;

      // Never queue footsteps while AudioContext is suspended (avoids backlog burst & audio glitches)
      if (c.state !== 'running') return;

      // Throttle overlapping remote bot footsteps
      if (!isLocal) {
        const nowMs = performance.now();
        const minGap = this.isMobileAudio ? 115 : 55;
        if (nowMs - this.lastRemoteFootstepMs < minGap) return;
        this.lastRemoteFootstepMs = nowMs;
      }

      let outNode: AudioNode = bus;
      let t = c.currentTime;
      let distNorm = 0;

      // Alternate left/right foot micro-character so consecutive strides feel organic
      this.stepParity = (this.stepParity + 1) & 1;
      const footBias = this.stepParity === 0 ? 0.96 : 1.04;

      if (!isLocal && opts.position) {
        const hearingRange = opts.maxDistance ?? (crouch ? 15 : sprint ? 34 : 24);
        const sp = this.createSpatialSourceChain(
          c,
          bus,
          opts.position,
          crouch ? 1.8 : 2.6,
          hearingRange,
          crouch ? 2.1 : 1.55,
          surface === 'road' || surface === 'metal' || surface === 'wood' ? 0.20 : 0.11,
          opts.occlusion ?? 0,
        );
        if (!sp.audible) return;
        outNode = sp.input;
        t += sp.delaySec;
        distNorm = sp.distNorm;
      } else if (!this.isMobileAudio && typeof c.createStereoPanner === 'function') {
        const microPan = c.createStereoPanner();
        microPan.pan.value = this.stepParity === 0 ? -0.075 : 0.075;
        microPan.connect(bus);
        if (this.indoorReverbInput && this.indoorFactor > 0.08) {
          const roomSend = c.createGain();
          roomSend.gain.value = 0.24 * this.indoorFactor;
          microPan.connect(roomSend);
          roomSend.connect(this.indoorReverbInput);
        }
        outNode = microPan;
      }

      const jitter = (0.90 + Math.random() * 0.20) * footBias;
      const speedMult = crouch ? 0.42 : sprint ? 1.32 : 0.88;
      const masterVol = speedMult * volScale * (isLocal ? 1.0 : 1.15);
      const offset = Math.random() * 0.42;

      // Mobile fast-path: crisp 3-node surface-tuned footstep (zero main-thread/GC stutter while walking with analog stick)
      if (this.isMobileAudio) {
        const src = c.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = (surface === 'metal' ? 1.16 : surface === 'water' ? 0.95 : 0.84) * jitter;
        const flt = c.createBiquadFilter();
        flt.type = surface === 'grass' || surface === 'sand' ? 'lowpass' : 'bandpass';
        flt.Q.value = surface === 'metal' ? 3.2 : surface === 'wood' ? 2.2 : 1.05;
        const startHz =
          surface === 'metal'
            ? 1450
            : surface === 'water'
              ? 1250
              : surface === 'snow'
                ? 980
                : surface === 'road'
                  ? 760
                  : surface === 'wood'
                    ? 360
                    : surface === 'sand'
                      ? 1100
                      : 620;
        const dur = surface === 'water' ? 0.14 : surface === 'snow' || surface === 'sand' ? 0.095 : 0.068;
        flt.frequency.setValueAtTime(startHz * jitter * (sprint ? 1.12 : 0.95), t);
        flt.frequency.exponentialRampToValueAtTime(Math.max(90, startHz * 0.34), t + dur);
        const gain = c.createGain();
        gain.gain.setValueAtTime((surface === 'road' || surface === 'metal' ? 0.34 : 0.28) * masterVol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(outNode);
        src.start(t, offset, dur + 0.015);
        return;
      }

      // LAYER 1: Physical heel-weight impact & surface body resonance
      const heelSrc = c.createBufferSource();
      heelSrc.buffer = buf;
      heelSrc.playbackRate.value = (surface === 'metal' ? 1.08 : 0.72) * jitter;
      const heelFlt = c.createBiquadFilter();
      heelFlt.type = surface === 'wood' || surface === 'metal' ? 'bandpass' : 'lowpass';
      heelFlt.Q.value = surface === 'metal' ? 4.2 : surface === 'wood' ? 2.6 : 1.15;
      const heelHz =
        surface === 'metal'
          ? 340
          : surface === 'wood'
            ? 235
            : surface === 'road'
              ? 215
              : surface === 'water'
                ? 170
                : surface === 'snow'
                  ? 135
                  : surface === 'sand'
                    ? 145
                    : 158;
      heelFlt.frequency.setValueAtTime(heelHz * jitter * (sprint ? 1.16 : 0.95), t);
      heelFlt.frequency.exponentialRampToValueAtTime(surface === 'metal' ? 120 : 48, t + 0.056);
      const heelGain = c.createGain();
      heelGain.gain.setValueAtTime(
        (surface === 'road' || surface === 'wood' || surface === 'metal' ? 0.36 : 0.26) * masterVol,
        t,
      );
      heelGain.gain.exponentialRampToValueAtTime(0.001, t + 0.064);
      heelSrc.connect(heelFlt);
      heelFlt.connect(heelGain);
      heelGain.connect(outNode);
      heelSrc.start(t, offset, 0.08);

      // Sub-surface resonant body thump (wood deck / asphalt impact / metal catwalk ring)
      if (surface === 'wood' || surface === 'road' || surface === 'metal') {
        const bodyOsc = c.createOscillator();
        const bodyGain = c.createGain();
        bodyOsc.type = surface === 'metal' ? 'triangle' : 'sine';
        const bodyStart = surface === 'metal' ? 285 * jitter : surface === 'wood' ? 132 * jitter : 92 * jitter;
        const bodyDur = surface === 'metal' ? 0.09 : 0.058;
        bodyOsc.frequency.setValueAtTime(bodyStart, t);
        bodyOsc.frequency.exponentialRampToValueAtTime(surface === 'metal' ? 165 : 44, t + bodyDur);
        bodyGain.gain.setValueAtTime((surface === 'metal' ? 0.14 : 0.16) * masterVol, t);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, t + bodyDur);
        bodyOsc.connect(bodyGain);
        bodyGain.connect(outNode);
        bodyOsc.start(t);
        bodyOsc.stop(t + bodyDur + 0.01);
      }

      // LAYER 2: Heel-to-toe surface contact texture (offset +14..22ms for natural stride weight roll)
      const toeTime = t + (sprint ? 0.014 : 0.022);
      const gritSrc = c.createBufferSource();
      gritSrc.buffer = buf;
      gritSrc.playbackRate.value = jitter * (sprint ? 1.14 : 0.96);
      const gritFlt = c.createBiquadFilter();
      const gritGain = c.createGain();

      if (surface === 'water') {
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 1.35;
        gritFlt.frequency.setValueAtTime(1750 * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(340, toeTime + 0.18);
        gritGain.gain.setValueAtTime(0.02 * masterVol, toeTime);
        gritGain.gain.linearRampToValueAtTime(0.25 * masterVol, toeTime + 0.022);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.20);
      } else if (surface === 'snow') {
        // Dense powdery snow compression crunch
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 1.65;
        gritFlt.frequency.setValueAtTime(1280 * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(420, toeTime + 0.125);
        gritGain.gain.setValueAtTime(0.015 * masterVol, toeTime);
        gritGain.gain.linearRampToValueAtTime(0.24 * masterVol, toeTime + 0.018);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.135);
      } else if (surface === 'road') {
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 1.25;
        gritFlt.frequency.setValueAtTime(1820 * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(660, toeTime + 0.05);
        gritGain.gain.setValueAtTime(0.20 * masterVol, toeTime);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.058);
      } else if (surface === 'wood') {
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 3.1;
        gritFlt.frequency.setValueAtTime(435 * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(215, toeTime + 0.078);
        gritGain.gain.setValueAtTime(0.25 * masterVol, toeTime);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.088);
      } else if (surface === 'metal') {
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 5.2;
        gritFlt.frequency.setValueAtTime(2450 * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(1180, toeTime + 0.068);
        gritGain.gain.setValueAtTime(0.22 * masterVol, toeTime);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.078);
      } else if (surface === 'sand') {
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 0.85;
        gritFlt.frequency.setValueAtTime(2600 * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(960, toeTime + 0.115);
        gritGain.gain.setValueAtTime(0.20 * masterVol, toeTime);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.128);
      } else {
        // Grass & dry foliage brush
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 0.92;
        gritFlt.frequency.setValueAtTime((sprint ? 1980 : 1440) * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(520, toeTime + 0.108);
        gritGain.gain.setValueAtTime(0.18 * masterVol, toeTime);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.118);
      }

      gritSrc.connect(gritFlt);
      gritFlt.connect(gritGain);
      gritGain.connect(outNode);
      gritSrc.start(toeTime, (offset + 0.09) % 0.45, 0.22);

      // LAYER 3: High-frequency surface micro-detail (local player & very close sprints only to avoid node churn)
      if (isLocal && distNorm < 0.72) {
        const detailSrc = c.createBufferSource();
        detailSrc.buffer = buf;
        detailSrc.playbackRate.value = (surface === 'snow' ? 1.62 : 1.48) * jitter;
        const detailFlt = c.createBiquadFilter();
        detailFlt.type = 'highpass';
        detailFlt.frequency.value =
          surface === 'snow'
            ? 3600
            : surface === 'water'
              ? 2800
              : surface === 'road' || surface === 'sand'
                ? 3400
                : 3100;
        const detailGain = c.createGain();
        const detailDur = surface === 'water' ? 0.11 : surface === 'snow' ? 0.075 : 0.048;
        const detailAmp =
          (surface === 'snow' ? 0.095 : surface === 'water' ? 0.09 : 0.058) * masterVol * (1 - distNorm * 0.85);
        detailGain.gain.setValueAtTime(detailAmp, toeTime + 0.006);
        detailGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.006 + detailDur);
        detailSrc.connect(detailFlt);
        detailFlt.connect(detailGain);
        detailGain.connect(outNode);
        detailSrc.start(toeTime + 0.006, (offset + 0.19) % 0.45, detailDur + 0.02);
      }

      // LAYER 4: Tactical gear, sling & cloth rustle foley (local player only)
      if (isLocal && !crouch) {
        const gearSrc = c.createBufferSource();
        gearSrc.buffer = buf;
        gearSrc.playbackRate.value = 1.18 * jitter;
        const gearFlt = c.createBiquadFilter();
        gearFlt.type = 'bandpass';
        gearFlt.Q.value = 1.2;
        gearFlt.frequency.value = 2680;
        const gearGain = c.createGain();
        const gearAmp = (sprint ? 0.048 : 0.022) * volScale * (1 - distNorm * 1.4);
        if (gearAmp > 0.004) {
          gearGain.gain.setValueAtTime(gearAmp, t + 0.02);
          gearGain.gain.exponentialRampToValueAtTime(0.001, t + 0.115);
          gearSrc.connect(gearFlt);
          gearFlt.connect(gearGain);
          gearGain.connect(outNode);
          gearSrc.start(t + 0.02, (offset + 0.27) % 0.45, 0.12);
        }
      }
    } catch {
      // ignore
    }
  }

  public playLanding(hard = false, surface: FootstepSurface = 'grass'): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      const power = hard ? 1.35 : 0.85;

      const thudSrc = c.createBufferSource();
      thudSrc.buffer = buf;
      thudSrc.playbackRate.value = 0.65;
      const thudFlt = c.createBiquadFilter();
      thudFlt.type = 'lowpass';
      thudFlt.Q.value = 1.2;
      thudFlt.frequency.setValueAtTime(hard ? 185 : 150, t);
      thudFlt.frequency.exponentialRampToValueAtTime(42, t + (hard ? 0.20 : 0.12));
      const g = c.createGain();
      g.gain.setValueAtTime(0.55 * power, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (hard ? 0.22 : 0.13));
      thudSrc.connect(thudFlt);
      thudFlt.connect(g);
      g.connect(dest);
      thudSrc.start(t);
      thudSrc.stop(t + 0.24);

      this.playFootstep({ sprint: true, surface, volume: hard ? 1.2 : 0.85 });
    } catch {
      // ignore
    }
  }

  public playJump(sprint = false): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      // Cloth & boot push-off impulse
      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = sprint ? 1.25 : 1.05;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(sprint ? 680 : 520, t);
      bp.frequency.exponentialRampToValueAtTime(1650, t + 0.11);
      const g = c.createGain();
      g.gain.setValueAtTime(sprint ? 0.18 : 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(t, Math.random() * 0.25, 0.14);

      const sub = c.createOscillator();
      const sg = c.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(sprint ? 105 : 88, t);
      sub.frequency.exponentialRampToValueAtTime(48, t + 0.09);
      sg.gain.setValueAtTime(sprint ? 0.14 : 0.09, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      sub.connect(sg);
      sg.connect(dest);
      sub.start(t);
      sub.stop(t + 0.11);
    } catch {
      // ignore
    }
  }

  /**
   * Multi-Layer Weapon-Class Spatial Reload Engine (Web Audio API):
   * - Synchronizes foley timing to actual weapon reloadDuration (respecting Fast Mag upgrades)
   * - Distinct multi-layer mechanical synthesis per firearm family (Rifle/SMG, Shotgun, Bolt Sniper, Pistol/Revolver)
   * - Routes enemy/ally reloads through a real 3D PannerNode with inverse-distance attenuation + air absorption
   */
  public playReload(opts: ReloadPlayOptions = {}): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const bus = this.getCategoryBus('weapons');
      const buf = this.getNoiseBuffer();
      if (!c || !bus || !buf) {
        this.tone(520, 0.045, 'triangle', 0.09);
        return;
      }

      const weaponIndex = opts.weaponIndex ?? 0;
      const isLocal = opts.isLocal ?? !opts.position;
      let outNode: AudioNode = bus;
      let now = c.currentTime;
      let distScale = 1.0;

      if (!isLocal && opts.position) {
        const sp = this.createSpatialSourceChain(
          c,
          bus,
          opts.position,
          2.0,
          opts.maxDistance ?? 28,
          1.85,
          0.16,
          opts.occlusion ?? 0,
        );
        if (!sp.audible) return;
        outNode = sp.input;
        now += sp.delaySec;
        distScale = 0.92;
      } else if (this.indoorReverbInput && this.indoorFactor > 0.08) {
        const localTap = c.createGain();
        localTap.gain.value = 1.0;
        localTap.connect(bus);
        const roomSend = c.createGain();
        roomSend.gain.value = 0.22 * this.indoorFactor;
        localTap.connect(roomSend);
        roomSend.connect(this.indoorReverbInput);
        outNode = localTap;
      }

      const durScale = Math.max(0.55, Math.min(1.65, (opts.reloadDuration ?? 1.65) / 1.65));

      const noiseHit = (
        offset: number,
        freq: number,
        q: number,
        dur: number,
        gain: number,
        rate = 1.2,
        endFreq?: number,
      ) => {
        const at = now + offset * durScale;
        const src = c.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;
        const flt = c.createBiquadFilter();
        flt.type = 'bandpass';
        flt.Q.value = q;
        flt.frequency.setValueAtTime(freq, at);
        if (endFreq) flt.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), at + dur);
        const g = c.createGain();
        g.gain.setValueAtTime(gain * distScale, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + dur);
        src.connect(flt);
        flt.connect(g);
        g.connect(outNode);
        src.start(at, (offset * 0.73) % 0.45, dur + 0.025);
      };

      const metalPing = (offset: number, startHz: number, endHz: number, dur: number, gain: number, type: OscillatorType = 'triangle') => {
        const at = now + offset * durScale;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(startHz, at);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), at + dur);
        g.gain.setValueAtTime(gain * distScale, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + dur);
        osc.connect(g);
        g.connect(outNode);
        osc.start(at);
        osc.stop(at + dur + 0.015);
      };

      const isShotgun = weaponIndex === 5 || weaponIndex === 10 || weaponIndex === 14;
      const isSniper = weaponIndex === 6 || weaponIndex === 11 || weaponIndex === 15;
      const isPistol = weaponIndex === 4 || weaponIndex === 12;

      // Layer 1: Weapon handling cloth / grip tilt foley
      noiseHit(0.0, 920, 0.9, 0.14, 0.085, 0.95, 1650);

      if (isShotgun) {
        // Shotgun multi-shell feed + heavy pump/lever rack
        // Open loading gate
        noiseHit(0.06, 2350, 4.0, 0.04, 0.21, 1.35);
        metalPing(0.065, 1180, 620, 0.038, 0.075);
        // Three staggered shell insertions into tube magazine
        [0.22, 0.44, 0.66].forEach((at) => {
          noiseHit(at, 1480, 2.8, 0.065, 0.19, 1.15, 780);
          metalPing(at + 0.028, 1740, 1020, 0.032, 0.072);
        });
        // Heavy pump/lever cycle back & forward (chk-chk)
        noiseHit(0.92, 1180, 2.2, 0.085, 0.28, 0.98, 620);
        metalPing(0.93, 480, 240, 0.065, 0.11, 'sawtooth');
        noiseHit(1.06, 2150, 3.4, 0.075, 0.30, 1.32, 1280);
        metalPing(1.065, 920, 410, 0.055, 0.10);
      } else if (isSniper) {
        // Bolt-action sniper: heavy steel box-mag drop, firm insertion, 2-stage bolt cycle
        noiseHit(0.04, 1980, 4.4, 0.05, 0.25, 1.25);
        noiseHit(0.11, 780, 1.8, 0.11, 0.22, 0.85, 420);
        metalPing(0.12, 540, 260, 0.08, 0.085);
        // Heavy steel magazine seated into well
        noiseHit(0.46, 520, 1.4, 0.10, 0.30, 0.78, 260);
        metalPing(0.50, 1340, 680, 0.05, 0.11);
        noiseHit(0.51, 2450, 4.2, 0.055, 0.25, 1.4);
        // Heavy bolt lift -> pull -> push -> lock
        noiseHit(0.78, 1650, 3.6, 0.065, 0.23, 1.18, 920);
        metalPing(0.80, 1420, 880, 0.045, 0.085);
        noiseHit(0.94, 2100, 3.8, 0.075, 0.27, 1.32, 1180);
        noiseHit(1.06, 2950, 5.0, 0.055, 0.30, 1.52);
        metalPing(1.065, 1120, 520, 0.05, 0.10);
      } else if (isPistol) {
        // Pistol / Revolver: crisp mag/cylinder eject, swift lock, sharp metallic slide rack
        noiseHit(0.03, 3100, 4.8, 0.035, 0.22, 1.55);
        noiseHit(0.09, 1650, 2.4, 0.07, 0.16, 1.22, 920);
        noiseHit(0.32, 1150, 2.2, 0.065, 0.25, 1.1, 640);
        metalPing(0.35, 1980, 1120, 0.04, 0.095);
        noiseHit(0.54, 2750, 4.2, 0.055, 0.26, 1.48);
        noiseHit(0.62, 3650, 5.2, 0.048, 0.29, 1.65);
        metalPing(0.62, 1680, 920, 0.042, 0.095);
      } else {
        // Assault Rifle / SMG: 4-layer tactical reload (latch -> mag slide-out -> mag seat + slap -> bolt pull & slam)
        noiseHit(0.02, 2650, 4.4, 0.045, 0.24, 1.45);
        metalPing(0.025, 1620, 980, 0.032, 0.065);
        noiseHit(0.08, 1120, 1.9, 0.095, 0.17, 0.98, 640);
        // Fresh mag inserted & locked
        noiseHit(0.36, 680, 1.5, 0.095, 0.28, 0.86, 340);
        metalPing(0.39, 320, 140, 0.06, 0.11, 'sine');
        noiseHit(0.41, 2320, 4.0, 0.052, 0.24, 1.38);
        metalPing(0.415, 1840, 1150, 0.038, 0.082);
        // Charging handle / bolt carrier pull & heavy release slam
        noiseHit(0.68, 1920, 3.2, 0.075, 0.24, 1.26, 1120);
        noiseHit(0.79, 3250, 4.8, 0.062, 0.30, 1.56);
        metalPing(0.795, 1280, 540, 0.048, 0.095);
      }
    } catch {
      this.tone(520, 0.045, 'triangle', 0.09);
      setTimeout(() => this.tone(860, 0.055, 'triangle', 0.095), 240);
      setTimeout(() => this.tone(1180, 0.045, 'square', 0.06), 440);
    }
  }

  public playDryFire(): void {
    if (!this.enabled) return;
    this.tone(1620, 0.018, 'triangle', 0.095);
    setTimeout(() => this.tone(740, 0.024, 'square', 0.055), 14);
  }

  public playMedkit(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) {
        this.tone(660, 0.09, 'sine', 0.08);
        return;
      }
      const t = c.currentTime;
      // 1. Tactical pouch velcro rip & cloth wrap rustle
      const rip = c.createBufferSource();
      rip.buffer = buf;
      rip.playbackRate.value = 1.25;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(1850, t);
      bp.frequency.exponentialRampToValueAtTime(3400, t + 0.14);
      bp.frequency.exponentialRampToValueAtTime(1100, t + 0.34);
      const rg = c.createGain();
      rg.gain.setValueAtTime(0.01, t);
      rg.gain.linearRampToValueAtTime(0.16, t + 0.05);
      rg.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      rip.connect(bp);
      bp.connect(rg);
      rg.connect(dest);
      rip.start(t);
      rip.stop(t + 0.38);

      // 2. Clean two-note restorative pulse
      this.tone(620, 0.11, 'sine', 0.075);
      setTimeout(() => this.tone(930, 0.16, 'sine', 0.085), 140);
    } catch {
      // ignore
    }
  }

  public playLootPickup(kind: 'weapon' | 'ammo' | 'gear' = 'gear'): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) {
        this.tone(880, 0.07, 'triangle', 0.1);
        return;
      }
      const t = c.currentTime;
      // Crisp fabric/metal grab transient
      const n = c.createBufferSource();
      n.buffer = buf;
      n.playbackRate.value = kind === 'weapon' ? 1.05 : 1.32;
      const flt = c.createBiquadFilter();
      flt.type = 'bandpass';
      flt.Q.value = kind === 'weapon' ? 2.4 : 1.5;
      flt.frequency.setValueAtTime(kind === 'weapon' ? 1650 : kind === 'ammo' ? 2250 : 1950, t);
      flt.frequency.exponentialRampToValueAtTime(760, t + 0.09);
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.14, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      n.connect(flt);
      flt.connect(ng);
      ng.connect(dest);
      n.start(t, Math.random() * 0.25, 0.11);

      // Distinctive confirmation click/chime
      if (kind === 'weapon') {
        this.tone(540, 0.045, 'triangle', 0.11);
        setTimeout(() => this.tone(920, 0.06, 'triangle', 0.095), 42);
      } else if (kind === 'ammo') {
        this.tone(860, 0.055, 'triangle', 0.095);
        setTimeout(() => this.tone(1140, 0.05, 'sine', 0.07), 34);
      } else {
        this.tone(780, 0.06, 'triangle', 0.095);
        setTimeout(() => this.tone(1040, 0.075, 'sine', 0.085), 46);
      }
    } catch {
      // ignore
    }
  }

  public playIceWallDeploy(): void {
    if (!this.enabled) return;
    this.tone(160, 0.14, 'triangle', 0.18);
    this.tone(1820, 0.08, 'sine', 0.09);
    setTimeout(() => this.tone(2420, 0.09, 'triangle', 0.07), 45);
  }

  public playDoorToggle(open: boolean): void {
    if (!this.enabled) return;
    this.tone(open ? 320 : 210, 0.08, 'triangle', 0.11);
    setTimeout(() => this.tone(open ? 490 : 140, 0.09, 'sine', 0.08), 55);
  }

  public playParachuteWhoosh(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const flt = c.createBiquadFilter();
      flt.type = 'bandpass';
      flt.Q.value = 0.9;
      flt.frequency.setValueAtTime(360, t);
      flt.frequency.exponentialRampToValueAtTime(1180, t + 0.35);
      flt.frequency.exponentialRampToValueAtTime(320, t + 0.95);
      const g = c.createGain();
      g.gain.setValueAtTime(0.02, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
      src.connect(flt);
      flt.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + 0.98);
      this.tone(145, 0.18, 'sine', 0.12);
    } catch {
      // ignore
    }
  }

  public explosion(vol = 1, pan = 0, distMeters = 0): void {
    if (!this.enabled || vol <= 0.015) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const v = Math.min(1.25, Math.max(0.06, vol));
      const chain = this.createDistantCombatChain(c, dest, pan, distMeters, 260);
      const distNorm = chain.distNorm;
      const t = c.currentTime + chain.delaySec;
      const outNode = chain.input;

      if (this.echoInput) {
        const expEcho = c.createGain();
        expEcho.gain.value = 0.72 + distNorm * 0.65;
        if (distNorm > 0.15) {
          const echoLpf = c.createBiquadFilter();
          echoLpf.type = 'lowpass';
          echoLpf.frequency.value = Math.max(420, 2200 * (1 - distNorm * 0.75));
          outNode.connect(echoLpf);
          echoLpf.connect(expEcho);
        } else {
          outNode.connect(expEcho);
        }
        expEcho.connect(this.echoInput);
      }

      // Layer 1: Sub-bass detonation shockwave (stretches into distant rolling thunder when far)
      const sub = c.createOscillator();
      const subG = c.createGain();
      const subDur = 0.62 + distNorm * 0.42;
      sub.type = 'sine';
      sub.frequency.setValueAtTime(125 - distNorm * 28, t);
      sub.frequency.exponentialRampToValueAtTime(22, t + subDur * 0.9);
      subG.gain.setValueAtTime(0.85 * v, t);
      subG.gain.exponentialRampToValueAtTime(0.001, t + subDur);
      sub.connect(subG);
      subG.connect(outNode);
      sub.start(t);
      sub.stop(t + subDur + 0.04);

      // Layer 2: Ballistic pressure blast (heavily low-passed at distance)
      const n = c.createBufferSource();
      const f = c.createBiquadFilter();
      const g = c.createGain();
      const blastDur = 0.78 + distNorm * 0.55;
      n.buffer = buf;
      n.playbackRate.value = 1 - distNorm * 0.28;
      f.type = 'lowpass';
      f.frequency.setValueAtTime(Math.max(360, 1750 * (1 - distNorm * 0.72)), t);
      f.frequency.exponentialRampToValueAtTime(85, t + blastDur);
      g.gain.setValueAtTime(0.92 * v, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + blastDur);
      n.connect(f);
      f.connect(g);
      g.connect(outNode);
      n.start(t);
      n.stop(t + blastDur + 0.03);

      // Layer 3: Shrapnel / debris crackle (strongly attenuated at far distances — only close blasts crackle sharply)
      if (distNorm < 0.78) {
        const deb = c.createBufferSource();
        const df = c.createBiquadFilter();
        const dg = c.createGain();
        deb.buffer = buf;
        df.type = 'bandpass';
        df.Q.value = 1.6;
        df.frequency.setValueAtTime(2800 * (1 - distNorm * 0.58), t + 0.04);
        df.frequency.exponentialRampToValueAtTime(360, t + 0.52);
        dg.gain.setValueAtTime(0.32 * v * Math.max(0.08, 1 - distNorm * 1.15), t + 0.04);
        dg.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        deb.connect(df);
        df.connect(dg);
        dg.connect(outNode);
        deb.start(t + 0.04);
        deb.stop(t + 0.58);
      }
    } catch {
      // ignore
    }
  }

  /**
   * 2-stage Supersonic Ballistic Crack (N-wave whip) + Directional Doppler Air-Wake Whiz
   */
  public playBulletWhiz(pan = 0, intensity = 0.75): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf || c.state !== 'running') return;
      const nowMs = performance.now();
      if (nowMs - this.lastWhizMs < 65) return;
      this.lastWhizMs = nowMs;
      const t = c.currentTime;
      const clampedInt = Math.min(1.0, Math.max(0.2, intensity));
      const vol = Math.min(0.46, Math.max(0.1, clampedInt * 0.36));

      let outNode: AudioNode = dest;
      if (typeof c.createStereoPanner === 'function') {
        const p = c.createStereoPanner();
        p.pan.value = Math.max(-0.96, Math.min(0.96, pan));
        p.connect(dest);
        outNode = p;
      }

      // Stage 1: Supersonic Mach shockwave N-wave CRACK (sharp whip right as projectile passes ear)
      if (clampedInt > 0.38) {
        const crackSrc = c.createBufferSource();
        crackSrc.buffer = buf;
        crackSrc.playbackRate.value = 1.85 + Math.random() * 0.3;
        const crackHp = c.createBiquadFilter();
        crackHp.type = 'bandpass';
        crackHp.Q.value = 1.35;
        crackHp.frequency.setValueAtTime(5600, t);
        crackHp.frequency.exponentialRampToValueAtTime(1650, t + 0.024);
        const crackG = c.createGain();
        crackG.gain.setValueAtTime(vol * 1.15, t);
        crackG.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
        crackSrc.connect(crackHp);
        crackHp.connect(crackG);
        crackG.connect(outNode);
        crackSrc.start(t, Math.random() * 0.3, 0.036);
      }

      // Stage 2: Supersonic Doppler pitch-drop air wake whistle
      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 1.45 + Math.random() * 0.25;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.8;
      bp.frequency.setValueAtTime(4900, t + 0.01);
      bp.frequency.exponentialRampToValueAtTime(740, t + 0.16);
      const g = c.createGain();
      g.gain.setValueAtTime(0.008, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.022);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.165);

      src.connect(bp);
      bp.connect(g);
      g.connect(outNode);
      src.start(t, Math.random() * 0.3, 0.18);
    } catch {
      // ignore
    }
  }

  /**
   * Realistic speed-of-sound delayed thunderstorm (crack + multi-band rolling sub-bass thunder)
   */
  public playThunder(distanceMeters = 380, pan = 0): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const dist = Math.max(90, Math.min(1400, distanceMeters));
      const delaySec = Math.min(3.2, dist / 343);
      const closeFactor = Math.max(0.18, 1 - (dist - 90) / 1310);
      const t = c.currentTime + delaySec;

      let outNode: AudioNode = dest;
      if (typeof c.createStereoPanner === 'function') {
        const p = c.createStereoPanner();
        p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
        p.connect(dest);
        outNode = p;
      }

      // Initial lightning plasma crack (prominent for close strikes)
      if (closeFactor > 0.42) {
        const snapSrc = c.createBufferSource();
        snapSrc.buffer = buf;
        snapSrc.playbackRate.value = 0.72;
        const snapBp = c.createBiquadFilter();
        snapBp.type = 'bandpass';
        snapBp.Q.value = 0.85;
        snapBp.frequency.setValueAtTime(920 * closeFactor + 260, t);
        snapBp.frequency.exponentialRampToValueAtTime(110, t + 0.34);
        const snapG = c.createGain();
        snapG.gain.setValueAtTime(0.32 * closeFactor, t);
        snapG.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        snapSrc.connect(snapBp);
        snapBp.connect(snapG);
        snapG.connect(outNode);
        snapSrc.start(t, 0.1, 0.42);
      }

      // Deep rolling sub-bass cloud reverberation (2 staggered low-pass noise waves)
      for (let w = 0; w < 2; w++) {
        const wt = t + w * 0.46;
        const dur = (w === 0 ? 1.55 : 2.15) * (0.85 + closeFactor * 0.35);
        const rumble = c.createBufferSource();
        rumble.buffer = buf;
        rumble.loop = true;
        rumble.playbackRate.value = w === 0 ? 0.24 : 0.18;
        const lpf = c.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.Q.value = 1.1;
        lpf.frequency.setValueAtTime(w === 0 ? 155 : 98, wt);
        lpf.frequency.exponentialRampToValueAtTime(38, wt + dur);
        const rg = c.createGain();
        rg.gain.setValueAtTime(0.001, wt);
        rg.gain.linearRampToValueAtTime((w === 0 ? 0.34 : 0.26) * closeFactor, wt + 0.14);
        rg.gain.exponentialRampToValueAtTime(0.001, wt + dur);
        rumble.connect(lpf);
        lpf.connect(rg);
        rg.connect(outNode);
        if (this.echoInput) {
          const send = c.createGain();
          send.gain.value = 0.32;
          rg.connect(send);
          send.connect(this.echoInput);
        }
        rumble.start(wt, Math.random() * 0.5, dur + 0.08);
      }
    } catch {
      // ignore
    }
  }

  /**
   * Crisp metallic brass shell casing ground bounce clink tailored to surface material
   */
  public playShellBounce(surface: FootstepSurface = 'road', volume = 0.12, pan = 0.18): void {
    if (!this.enabled || volume <= 0.01) return;
    try {
      const c = this.getCtx();
      const dest = this.getCategoryBus('weapons');
      if (!c || !dest) return;
      const t = c.currentTime;
      const hard = surface === 'road' || surface === 'metal' || surface === 'wood';
      const baseHz = surface === 'metal' ? 4600 : surface === 'road' ? 3950 : surface === 'wood' ? 2850 : 1950;
      const v = Math.min(0.14, volume * (hard ? 1.0 : 0.36));

      const osc = c.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseHz * (0.94 + Math.random() * 0.14), t);
      osc.frequency.exponentialRampToValueAtTime(baseHz * 0.78, t + 0.042);

      const g = c.createGain();
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (hard ? 0.048 : 0.022));

      osc.connect(g);
      if (typeof c.createStereoPanner === 'function') {
        const p = c.createStereoPanner();
        p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
        g.connect(p);
        p.connect(dest);
      } else {
        g.connect(dest);
      }
      osc.start(t);
      osc.stop(t + 0.055);
    } catch {
      // ignore
    }
  }

  /**
   * Destructible wooden crate/cover shattering sound
   */
  public playWoodCrateBreak(volume = 0.72, pan = 0): void {
    if (!this.enabled || volume <= 0.02) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      const vol = Math.min(0.85, volume);

      let outNode: AudioNode = dest;
      if (typeof c.createStereoPanner === 'function') {
        const p = c.createStereoPanner();
        p.pan.value = Math.max(-0.92, Math.min(0.92, pan));
        p.connect(dest);
        outNode = p;
      }

      // Plank snap crack + hollow wood resonance + falling splinters
      for (let i = 0; i < 3; i++) {
        const at = t + i * 0.032;
        const src = c.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = 0.85 + i * 0.25;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 2.4;
        bp.frequency.setValueAtTime(680 + i * 420, at);
        bp.frequency.exponentialRampToValueAtTime(190, at + 0.14);
        const g = c.createGain();
        g.gain.setValueAtTime(vol * (0.48 - i * 0.11), at);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
        src.connect(bp);
        bp.connect(g);
        g.connect(outNode);
        src.start(at, Math.random() * 0.4, 0.18);
      }
    } catch {
      // ignore
    }
  }

  /**
   * Metallic vehicle chassis bullet impact & ricochet ping
   */
  public playVehicleImpact(volume = 0.42, pan = 0): void {
    if (!this.enabled || volume <= 0.02) return;
    try {
      const c = this.getCtx();
      const dest = this.getCategoryBus('weapons');
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;

      let outNode: AudioNode = dest;
      if (typeof c.createStereoPanner === 'function') {
        const p = c.createStereoPanner();
        p.pan.value = Math.max(-0.92, Math.min(0.92, pan));
        p.connect(dest);
        outNode = p;
      }

      const clang = c.createOscillator();
      clang.type = 'triangle';
      clang.frequency.setValueAtTime(1180 + Math.random() * 440, t);
      clang.frequency.exponentialRampToValueAtTime(340, t + 0.12);
      const cg = c.createGain();
      cg.gain.setValueAtTime(volume * 0.32, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      clang.connect(cg);
      cg.connect(outNode);
      clang.start(t);
      clang.stop(t + 0.14);

      const impactSrc = c.createBufferSource();
      impactSrc.buffer = buf;
      impactSrc.playbackRate.value = 1.3;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.8;
      bp.frequency.setValueAtTime(1650, t);
      const ig = c.createGain();
      ig.gain.setValueAtTime(volume * 0.42, t);
      ig.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      impactSrc.connect(bp);
      bp.connect(ig);
      ig.connect(outNode);
      impactSrc.start(t, Math.random() * 0.3, 0.1);
    } catch {
      // ignore
    }
  }

  /**
   * Subtle sniper tactical breath hold (inhale) / release (exhale) cue
   */
  public playBreathHold(inhale: boolean): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      const dur = inhale ? 0.28 : 0.38;
      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = inhale ? 0.82 : 0.66;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.6;
      bp.frequency.setValueAtTime(inhale ? 620 : 920, t);
      bp.frequency.exponentialRampToValueAtTime(inhale ? 1050 : 420, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(inhale ? 0.075 : 0.095, t + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(t, Math.random() * 0.3, dur + 0.04);
    } catch {
      // ignore
    }
  }

  public playArmorBreak(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      // Ceramic/Kevlar ballistic plate shatter burst
      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 1.5;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2200, t);
      const g = c.createGain();
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      src.connect(hp);
      hp.connect(g);
      g.connect(dest);
      src.start(t, 0, 0.24);
      this.tone(1850, 0.06, 'sawtooth', 0.11);
      setTimeout(() => this.tone(920, 0.09, 'triangle', 0.12), 45);
    } catch {
      // ignore
    }
  }

  public playGlassBreak(volumeScale = 1, pan = 0): void {
    if (!this.enabled || volumeScale <= 0.03) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      const vol = Math.min(1, Math.max(0.05, volumeScale));

      let outNode: AudioNode = dest;
      if (typeof c.createStereoPanner === 'function') {
        const panner = c.createStereoPanner();
        panner.pan.value = Math.max(-0.95, Math.min(0.95, pan));
        panner.connect(dest);
        outNode = panner;
      }

      // 1. Sharp glass-pane fracture crack (high-pass noise burst)
      const crack = c.createBufferSource();
      crack.buffer = buf;
      crack.playbackRate.value = 1.65 + Math.random() * 0.25;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3400, t);
      const cg = c.createGain();
      cg.gain.setValueAtTime(0.34 * vol, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      crack.connect(hp);
      hp.connect(cg);
      cg.connect(outNode);
      crack.start(t, 0, 0.18);

      // 2. Cascading crystal glass shards tinkling (5 staggered high-Q sine/triangle pings)
      const shardFreqs = [3680, 4920, 2940, 5640, 4180];
      for (let i = 0; i < shardFreqs.length; i++) {
        const st = t + i * 0.024 + Math.random() * 0.018;
        const osc = c.createOscillator();
        const sg = c.createGain();
        osc.type = i % 2 === 0 ? 'triangle' : 'sine';
        const f0 = shardFreqs[i] * (0.92 + Math.random() * 0.18);
        osc.frequency.setValueAtTime(f0, st);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.78, st + 0.09);
        sg.gain.setValueAtTime(0.085 * vol * (1 - i * 0.12), st);
        sg.gain.exponentialRampToValueAtTime(0.001, st + 0.11);
        osc.connect(sg);
        sg.connect(outNode);
        osc.start(st);
        osc.stop(st + 0.12);
      }
    } catch {
      // ignore audio lock
    }
  }

  public playHeartbeat(intensity = 0.6): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      if (!c || !dest) return;
      const now = c.currentTime;
      const v = Math.min(0.28, Math.max(0.06, intensity * 0.24));
      const pulse = (offset: number, startHz: number, gain: number) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(startHz, now + offset);
        o.frequency.exponentialRampToValueAtTime(34, now + offset + 0.12);
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.linearRampToValueAtTime(gain, now + offset + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
        o.connect(g);
        g.connect(dest);
        o.start(now + offset);
        o.stop(now + offset + 0.16);
      };
      pulse(0, 74, v);
      pulse(0.17, 62, v * 0.72);
    } catch {
      // ignore
    }
  }

  public killStinger(): void {
    this.tone(740, 0.095, 'triangle', 0.14);
    setTimeout(() => this.tone(1108, 0.125, 'triangle', 0.14), 80);
    setTimeout(() => this.tone(1480, 0.22, 'sine', 0.16), 165);
    this.tone(86, 0.28, 'sine', 0.28);
  }

  public hitMarker(headshot: boolean, armored = false, killed = false, armorBroke = false): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (c && dest && buf) {
        const t = c.currentTime;

        // Signature CODM crisp short transient click ("tck-crack")
        const src = c.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = headshot ? 2.05 : killed ? 1.72 : armored ? 1.48 : 1.24;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = headshot ? 4.2 : killed ? 3.4 : armored ? 3.1 : 2.2;
        bp.frequency.setValueAtTime(headshot ? 3650 : killed ? 2850 : armored ? 2250 : 1780, t);
        const g = c.createGain();
        g.gain.setValueAtTime(headshot ? 0.36 : killed ? 0.32 : armored ? 0.24 : 0.2, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + (headshot || killed ? 0.088 : 0.048));
        src.connect(bp);
        bp.connect(g);
        g.connect(dest);
        src.start(t, 0, 0.095);

        // Distinct metallic helmet dink (headshot)
        if (headshot) {
          const ping = c.createOscillator();
          const pg = c.createGain();
          ping.type = 'triangle';
          ping.frequency.setValueAtTime(2860, t);
          ping.frequency.exponentialRampToValueAtTime(1920, t + 0.082);
          pg.gain.setValueAtTime(0.18, t);
          pg.gain.exponentialRampToValueAtTime(0.001, t + 0.092);
          ping.connect(pg);
          pg.connect(dest);
          ping.start(t);
          ping.stop(t + 0.098);
        } else if (armored || armorBroke) {
          // Ceramic/kevlar ballistic plate hit or shatter crackle
          const plate = c.createOscillator();
          const pg = c.createGain();
          plate.type = 'square';
          plate.frequency.setValueAtTime(armorBroke ? 980 : 680, t);
          plate.frequency.exponentialRampToValueAtTime(armorBroke ? 210 : 280, t + (armorBroke ? 0.095 : 0.048));
          const lp = c.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = armorBroke ? 2600 : 1480;
          pg.gain.setValueAtTime(armorBroke ? 0.19 : 0.12, t);
          pg.gain.exponentialRampToValueAtTime(0.001, t + (armorBroke ? 0.105 : 0.052));
          plate.connect(lp);
          lp.connect(pg);
          pg.connect(dest);
          plate.start(t);
          plate.stop(t + (armorBroke ? 0.11 : 0.06));
        }

        // Visceral CODM kill-confirm low-end punch + crisp high double-tick
        if (killed) {
          const thump = c.createOscillator();
          const tg = c.createGain();
          thump.type = 'sine';
          thump.frequency.setValueAtTime(145, t);
          thump.frequency.exponentialRampToValueAtTime(52, t + 0.14);
          tg.gain.setValueAtTime(0.28, t);
          tg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
          thump.connect(tg);
          tg.connect(dest);
          thump.start(t);
          thump.stop(t + 0.17);
        }
      }
    } catch {
      // ignore
    }
    this.tone(headshot ? 1740 : killed ? 1420 : armored ? 1160 : 960, 0.046, 'triangle', headshot || killed ? 0.15 : 0.085);
    if (headshot || killed) {
      setTimeout(() => this.tone(headshot ? 2620 : 2120, 0.056, 'sine', 0.12), 20);
    }
  }

  /**
   * Surface-aware ballistic impact sound (metal ricochet ping, concrete crack, dirt thud, wood snap, water splash).
   */
  public playBulletImpact(
    surface: 'metal' | 'concrete' | 'dirt' | 'wood' | 'water' | 'snow',
    pan = 0,
    distMeters = 8,
  ): void {
    if (!this.enabled || distMeters > 85) return;
    const nowMs = performance.now();
    if (nowMs - this.lastImpactSfxMs < 55) return;
    this.lastImpactSfxMs = nowMs;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf || c.state !== 'running') return;

      const atten = Math.max(0.06, Math.min(1, 1 - distMeters / 85));
      const t = c.currentTime;
      let outNode: AudioNode = dest;
      if (Math.abs(pan) > 0.02 && typeof c.createStereoPanner === 'function') {
        const p = c.createStereoPanner();
        p.pan.value = Math.max(-0.9, Math.min(0.9, pan));
        p.connect(dest);
        outNode = p;
      }

      if (surface === 'metal') {
        const osc = c.createOscillator();
        const g = c.createGain();
        const base = 2400 + Math.random() * 1400;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.exponentialRampToValueAtTime(base * 0.42, t + 0.14);
        g.gain.setValueAtTime(0.14 * atten, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        osc.connect(g);
        g.connect(outNode);
        osc.start(t);
        osc.stop(t + 0.16);
      } else if (surface === 'water') {
        const src = c.createBufferSource();
        src.buffer = buf;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 1.6;
        bp.frequency.setValueAtTime(980, t);
        bp.frequency.exponentialRampToValueAtTime(2400, t + 0.11);
        const g = c.createGain();
        g.gain.setValueAtTime(0.18 * atten, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        src.connect(bp);
        bp.connect(g);
        g.connect(outNode);
        src.start(t, Math.random() * 0.4, 0.18);
      } else {
        const src = c.createBufferSource();
        src.buffer = buf;
        const flt = c.createBiquadFilter();
        flt.type = surface === 'concrete' ? 'bandpass' : 'lowpass';
        flt.Q.value = surface === 'concrete' ? 1.8 : 0.9;
        const startHz =
          surface === 'concrete' ? 2250 : surface === 'wood' ? 1280 : surface === 'snow' ? 920 : 620;
        flt.frequency.setValueAtTime(startHz * (0.9 + Math.random() * 0.2), t);
        flt.frequency.exponentialRampToValueAtTime(160, t + 0.085);
        const g = c.createGain();
        g.gain.setValueAtTime((surface === 'concrete' ? 0.15 : 0.13) * atten, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        src.connect(flt);
        flt.connect(g);
        g.connect(outNode);
        src.start(t, Math.random() * 0.5, 0.1);
      }
    } catch {
      // ignore
    }
  }

  /**
   * Authentic mechanical weapon swap foley (tactical sling rustle + metallic bolt/safety click).
   */
  public playWeaponSwap(weaponIndex: number): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getCategoryBus('weapons') || this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      const isHeavy = weaponIndex === 5 || weaponIndex === 6 || weaponIndex === 10 || weaponIndex === 11 || weaponIndex === 14 || weaponIndex === 15;
      const isLight = weaponIndex === 3 || weaponIndex === 4 || weaponIndex === 9 || weaponIndex === 12 || weaponIndex === 13;

      // Cloth/sling draw brush
      const cloth = c.createBufferSource();
      cloth.buffer = buf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(isHeavy ? 680 : 1080, t);
      bp.frequency.exponentialRampToValueAtTime(420, t + 0.11);
      const cg = c.createGain();
      cg.gain.setValueAtTime(0.085, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      cloth.connect(bp);
      bp.connect(cg);
      cg.connect(dest);
      cloth.start(t, 0.12, 0.13);

      // Metallic receiver / safety click
      const clickT = t + (isHeavy ? 0.095 : 0.055);
      const clk = c.createOscillator();
      const kg = c.createGain();
      clk.type = 'triangle';
      const baseHz = isHeavy ? 960 : isLight ? 1920 : 1420;
      clk.frequency.setValueAtTime(baseHz, clickT);
      clk.frequency.exponentialRampToValueAtTime(baseHz * 0.45, clickT + 0.036);
      kg.gain.setValueAtTime(isHeavy ? 0.12 : 0.09, clickT);
      kg.gain.exponentialRampToValueAtTime(0.001, clickT + 0.042);
      clk.connect(kg);
      kg.connect(dest);
      clk.start(clickT);
      clk.stop(clickT + 0.048);
    } catch {
      // ignore
    }
  }

  /**
   * Metallic grenade safety pin pull + lever click.
   */
  public playGrenadePin(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getCategoryBus('weapons') || this.getDest();
      if (!c || !dest) return;
      const t = c.currentTime;
      const pin = c.createOscillator();
      const pg = c.createGain();
      pin.type = 'triangle';
      pin.frequency.setValueAtTime(3400, t);
      pin.frequency.exponentialRampToValueAtTime(2200, t + 0.045);
      pg.gain.setValueAtTime(0.12, t);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.052);
      pin.connect(pg);
      pg.connect(dest);
      pin.start(t);
      pin.stop(t + 0.056);

      const spoon = c.createOscillator();
      const sg = c.createGain();
      spoon.type = 'sine';
      spoon.frequency.setValueAtTime(1950, t + 0.06);
      spoon.frequency.exponentialRampToValueAtTime(1150, t + 0.11);
      sg.gain.setValueAtTime(0.08, t + 0.06);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.115);
      spoon.connect(sg);
      sg.connect(dest);
      spoon.start(t + 0.06);
      spoon.stop(t + 0.12);
    } catch {
      // ignore
    }
  }

  /**
   * Continuous rushing airflow during skydive (swells with vertical dive speed) and soft canopy wind under parachute.
   */
  public updateSkydiveWind(active: boolean, speedNorm: number, isParachute: boolean): void {
    if (!active || !this.enabled) {
      if (this.skydiveWind) {
        try {
          const c = this.ctx;
          if (c) {
            this.skydiveWind.gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.06);
          }
          const ref = this.skydiveWind;
          this.skydiveWind = null;
          setTimeout(() => {
            try {
              ref.src.stop();
              ref.src.disconnect();
              ref.flt.disconnect();
              ref.gain.disconnect();
            } catch {
              // ignore
            }
          }, 180);
        } catch {
          this.skydiveWind = null;
        }
      }
      return;
    }

    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf || c.state !== 'running') return;

      if (!this.skydiveWind) {
        const src = c.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const flt = c.createBiquadFilter();
        flt.type = 'bandpass';
        flt.Q.value = 0.72;
        flt.frequency.value = 360;
        const gain = c.createGain();
        gain.gain.value = 0.001;
        src.connect(flt);
        flt.connect(gain);
        gain.connect(dest);
        src.start();
        this.skydiveWind = { src, flt, gain };
      }

      const nowMs = performance.now();
      if (nowMs - this.lastSkydiveWindSyncMs < 48) return;
      this.lastSkydiveWindSyncMs = nowMs;

      const now = c.currentTime;
      const spd = Math.max(0, Math.min(1.2, speedNorm));
      const targetFreq = isParachute ? 290 + spd * 190 : 340 + spd * 640;
      const targetVol = isParachute ? 0.055 + spd * 0.045 : 0.11 + spd * 0.16;
      this.skydiveWind.flt.frequency.setTargetAtTime(targetFreq, now, 0.09);
      this.skydiveWind.gain.gain.setTargetAtTime(targetVol, now, 0.09);
    } catch {
      // ignore
    }
  }

  public playPassPurchaseChime(): void {
    if (!this.enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((hz, idx) => {
      setTimeout(() => this.tone(hz, 0.22, idx === 3 ? 'sine' : 'triangle', 0.13), idx * 75);
    });
  }

  public playVehicleStart(kind: number, position?: SpatialVec3): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const bus = this.getCategoryBus('vehicles');
      const buf = this.getNoiseBuffer();
      if (!c || !bus) return;

      let outNode: AudioNode = bus;
      let t = c.currentTime;
      if (position) {
        const sp = this.createSpatialSourceChain(c, bus, position, 4.5, 95, 1.45, 0.22);
        if (!sp.audible) return;
        outNode = sp.input;
        t += sp.delaySec;
      }

      // Layer 1: Starter motor crank & ignition combustion bark
      const osc = c.createOscillator();
      const flt = c.createBiquadFilter();
      const g = c.createGain();
      osc.type = 'sawtooth';
      flt.type = 'lowpass';
      if (kind === 0) {
        osc.frequency.setValueAtTime(75, t);
        osc.frequency.exponentialRampToValueAtTime(225, t + 0.18);
        osc.frequency.exponentialRampToValueAtTime(92, t + 0.44);
        flt.frequency.setValueAtTime(1040, t);
      } else if (kind === 1) {
        osc.frequency.setValueAtTime(34, t);
        osc.frequency.exponentialRampToValueAtTime(124, t + 0.22);
        osc.frequency.exponentialRampToValueAtTime(48, t + 0.56);
        flt.frequency.setValueAtTime(560, t);
      } else {
        osc.frequency.setValueAtTime(120, t);
        osc.frequency.exponentialRampToValueAtTime(440, t + 0.68);
        flt.frequency.setValueAtTime(1320, t);
      }
      g.gain.setValueAtTime(0.01, t);
      g.gain.linearRampToValueAtTime(0.25, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
      osc.connect(flt);
      flt.connect(g);
      g.connect(outNode);
      osc.start(t);
      osc.stop(t + 0.66);

      // Layer 2: Exhaust ignition cough / turbine intake rush
      if (buf) {
        const n = c.createBufferSource();
        n.buffer = buf;
        n.playbackRate.value = kind === 2 ? 1.35 : 0.85;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 1.6;
        bp.frequency.setValueAtTime(kind === 2 ? 1400 : kind === 0 ? 640 : 320, t + 0.06);
        bp.frequency.exponentialRampToValueAtTime(kind === 2 ? 2600 : 180, t + 0.48);
        const ng = c.createGain();
        ng.gain.setValueAtTime(0.01, t + 0.06);
        ng.gain.linearRampToValueAtTime(0.18, t + 0.14);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(outNode);
        n.start(t + 0.06, 0, 0.50);
      }
    } catch {
      // ignore
    }
  }

  public playVehicleGearShift(isMoto: boolean, position?: SpatialVec3): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const bus = this.getCategoryBus('vehicles');
      const buf = this.getNoiseBuffer();
      if (!c || !bus || !buf) return;

      let outNode: AudioNode = bus;
      let t = c.currentTime;
      if (position) {
        const sp = this.createSpatialSourceChain(c, bus, position, 4.0, 85, 1.5, 0.18);
        if (!sp.audible) return;
        outNode = sp.input;
        t += sp.delaySec;
      }

      // Layer 1: Exhaust backfire pop / turbo blow-off chirp
      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = isMoto ? 1.15 : 0.78;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = isMoto ? 2.4 : 1.5;
      bp.frequency.setValueAtTime(isMoto ? 920 : 420, t);
      bp.frequency.exponentialRampToValueAtTime(isMoto ? 260 : 140, t + 0.11);
      const g = c.createGain();
      g.gain.setValueAtTime(isMoto ? 0.21 : 0.17, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      src.connect(bp);
      bp.connect(g);
      g.connect(outNode);
      src.start(t, Math.random() * 0.25, 0.13);

      // Layer 2: Gearbox clutch thump
      const thump = c.createOscillator();
      const tg = c.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(isMoto ? 132 : 80, t);
      thump.frequency.exponentialRampToValueAtTime(38, t + 0.08);
      tg.gain.setValueAtTime(isMoto ? 0.12 : 0.15, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      thump.connect(tg);
      tg.connect(outNode);
      thump.start(t);
      thump.stop(t + 0.09);
    } catch {
      // ignore
    }
  }

  public playVehicleHorn(kind: number, position?: SpatialVec3): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const bus = this.getCategoryBus('vehicles');
      if (!c || !bus) return;

      let outNode: AudioNode = bus;
      let t = c.currentTime;
      if (position) {
        const sp = this.createSpatialSourceChain(c, bus, position, 6.0, 120, 1.35, 0.26);
        if (!sp.audible) return;
        outNode = sp.input;
        t += sp.delaySec;
      }

      const freqs = kind === 0 ? [580, 740] : [340, 425];
      freqs.forEach((hz) => {
        const o = c.createOscillator();
        const flt = c.createBiquadFilter();
        const g = c.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(hz, t);
        flt.type = 'bandpass';
        flt.Q.value = 2.0;
        flt.frequency.value = hz * 1.8;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.12, t + 0.02);
        g.gain.setValueAtTime(0.12, t + 0.24);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.31);
        o.connect(flt);
        flt.connect(g);
        g.connect(outNode);
        o.start(t);
        o.stop(t + 0.33);
      });
    } catch {
      // ignore
    }
  }

  public playNitroBoost(position?: SpatialVec3): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const bus = this.getCategoryBus('vehicles');
      const buf = this.getNoiseBuffer();
      if (!c || !bus || !buf) return;

      let outNode: AudioNode = bus;
      let t = c.currentTime;
      if (position) {
        const sp = this.createSpatialSourceChain(c, bus, position, 5.0, 110, 1.4, 0.24);
        if (!sp.audible) return;
        outNode = sp.input;
        t += sp.delaySec;
      }

      // Layer 1: Pressurized nitrous jet whoosh
      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 1.4;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.3;
      bp.frequency.setValueAtTime(420, t);
      bp.frequency.exponentialRampToValueAtTime(2400, t + 0.28);
      bp.frequency.exponentialRampToValueAtTime(680, t + 0.52);
      const g = c.createGain();
      g.gain.setValueAtTime(0.02, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.54);
      src.connect(bp);
      bp.connect(g);
      g.connect(outNode);
      src.start(t, 0, 0.56);

      // Layer 2: Afterburner sub-ignition surge
      const sub = c.createOscillator();
      const sg = c.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(112, t);
      sub.frequency.exponentialRampToValueAtTime(54, t + 0.44);
      sg.gain.setValueAtTime(0.18, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
      sub.connect(sg);
      sg.connect(outNode);
      sub.start(t);
      sub.stop(t + 0.48);
    } catch {
      // ignore
    }
  }

  public tacticalPing(kind: 'enemy' | 'squadAlert' = 'enemy'): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      if (!c || !dest) return;
      const now = c.currentTime;

      const schedulePulse = (freq: number, offsetSec: number, durSec: number, gainPeak: number, oscType: OscillatorType) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = oscType;
        o.frequency.setValueAtTime(freq, now + offsetSec);
        o.frequency.exponentialRampToValueAtTime(freq * 1.03, now + offsetSec + durSec);
        g.gain.setValueAtTime(0.0001, now + offsetSec);
        g.gain.linearRampToValueAtTime(gainPeak, now + offsetSec + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0005, now + offsetSec + durSec);
        o.connect(g);
        g.connect(dest);
        o.start(now + offsetSec);
        o.stop(now + offsetSec + durSec + 0.02);
      };

      if (kind === 'enemy') {
        schedulePulse(1320, 0, 0.085, 0.14, 'triangle');
        schedulePulse(1760, 0.075, 0.16, 0.16, 'sine');
      } else {
        schedulePulse(988, 0, 0.07, 0.09, 'triangle');
        schedulePulse(1318, 0.065, 0.075, 0.1, 'sine');
        schedulePulse(1568, 0.135, 0.14, 0.11, 'sine');
      }
    } catch {
      // ignore audio lock
    }
  }

  /**
   * Authentic Call of Duty Mobile / Modern Warfare tactile UI sound system.
   * Deduplicated within 48ms so explicit handlers and global delegated clicks never double-fire.
   */
  public uiClick(variant: CodmUiSfxVariant = 'click'): void {
    if (!this.enabled) return;
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowPerf - this.lastUiClickMs < 48) return;
    this.lastUiClickMs = nowPerf;

    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest) return;
      const t = c.currentTime;
      const jitter = 0.975 + Math.random() * 0.05;

      const fireNoiseTick = (
        offset: number,
        freq: number,
        q: number,
        dur: number,
        vol: number,
      ) => {
        if (!buf) return;
        const src = c.createBufferSource();
        src.buffer = buf;
        const flt = c.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(freq * jitter, t + offset);
        flt.Q.value = q;
        const g = c.createGain();
        g.gain.setValueAtTime(vol, t + offset);
        g.gain.exponentialRampToValueAtTime(0.0008, t + offset + dur);
        src.connect(flt);
        flt.connect(g);
        g.connect(dest);
        src.start(t + offset);
        src.stop(t + offset + dur + 0.01);
      };

      const fireTone = (
        offset: number,
        fStart: number,
        fEnd: number,
        dur: number,
        vol: number,
        type: OscillatorType = 'triangle',
      ) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = type;
        o.frequency.setValueAtTime(fStart * jitter, t + offset);
        o.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd * jitter), t + offset + dur);
        g.gain.setValueAtTime(0.0008, t + offset);
        g.gain.linearRampToValueAtTime(vol, t + offset + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0008, t + offset + dur);
        o.connect(g);
        g.connect(dest);
        o.start(t + offset);
        o.stop(t + offset + dur + 0.01);
      };

      switch (variant) {
        case 'tab':
          // Snappy metallic tactical ratchet + high micro-switch tick
          fireNoiseTick(0, 3900, 3.2, 0.018, 0.09);
          fireTone(0, 1460, 960, 0.028, 0.055, 'triangle');
          fireTone(0.016, 2180, 1740, 0.024, 0.035, 'sine');
          break;
        case 'confirm':
          // CODM golden tactile confirm: punchy low latch + ascending dual harmonic chime
          fireNoiseTick(0, 3200, 2.4, 0.022, 0.11);
          fireTone(0, 165, 68, 0.055, 0.11, 'sine');
          fireTone(0.006, 1180, 1220, 0.045, 0.065, 'triangle');
          fireTone(0.044, 1760, 1820, 0.075, 0.075, 'sine');
          break;
        case 'back':
          // Crisp downward CODM close / cancel detent
          fireNoiseTick(0, 2100, 2.0, 0.024, 0.075);
          fireTone(0, 920, 460, 0.045, 0.055, 'triangle');
          fireTone(0.018, 540, 310, 0.04, 0.04, 'sine');
          break;
        case 'equip':
          // Heavy military weapon-rack / gear lock-in clack
          fireNoiseTick(0, 2600, 2.2, 0.028, 0.12);
          fireTone(0, 220, 74, 0.06, 0.13, 'sine');
          fireTone(0.008, 1980, 1420, 0.035, 0.05, 'triangle');
          fireNoiseTick(0.058, 4100, 3.4, 0.022, 0.1);
          fireTone(0.058, 1520, 1180, 0.04, 0.06, 'sine');
          break;
        case 'start':
          // Iconic CODM Match Deploy / Start button pulse
          fireNoiseTick(0, 3400, 1.8, 0.032, 0.13);
          fireTone(0, 128, 42, 0.19, 0.18, 'sine');
          fireTone(0.012, 440, 440, 0.16, 0.07, 'sawtooth');
          fireTone(0.012, 659.25, 659.25, 0.18, 0.065, 'triangle');
          fireTone(0.065, 880, 920, 0.16, 0.07, 'sine');
          break;
        default:
          // Signature CODM crisp tactical mechanical micro-switch click
          fireNoiseTick(0, 3100, 2.6, 0.016, 0.085);
          fireTone(0, 980, 540, 0.026, 0.05, 'triangle');
          fireTone(0.004, 185, 92, 0.025, 0.045, 'sine');
          break;
      }
    } catch {
      // ignore audio lock
    }
  }

  /**
   * Call of Duty Mobile Kill Confirmation stinger (sub drop + crisp metallic double chime).
   */
  public playCodmKillStinger(isHeadshot = false, streak = 1): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest) return;
      const t = c.currentTime;
      const pitchBoost = 1 + Math.min(4, Math.max(0, streak - 1)) * 0.06;

      // Punchy sub confirmation drop
      const sub = c.createOscillator();
      const subG = c.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(160, t);
      sub.frequency.exponentialRampToValueAtTime(46, t + 0.14);
      subG.gain.setValueAtTime(0.2, t);
      subG.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      sub.connect(subG);
      subG.connect(dest);
      sub.start(t);
      sub.stop(t + 0.17);

      // Crisp tactical metallic hit snap
      if (buf) {
        const nSrc = c.createBufferSource();
        nSrc.buffer = buf;
        const flt = c.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.value = isHeadshot ? 4200 : 3100;
        flt.Q.value = 2.4;
        const ng = c.createGain();
        ng.gain.setValueAtTime(0.14, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        nSrc.connect(flt);
        flt.connect(ng);
        ng.connect(dest);
        nSrc.start(t);
        nSrc.stop(t + 0.055);
      }

      // Signature ascending two-note CODM elimination chime
      const notes = isHeadshot ? [1318.5, 1975.5, 2637] : [1046.5, 1568];
      notes.forEach((hz, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.setValueAtTime(hz * pitchBoost, t + i * 0.045);
        g.gain.setValueAtTime(0.001, t + i * 0.045);
        g.gain.linearRampToValueAtTime(i === notes.length - 1 ? 0.11 : 0.085, t + i * 0.045 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.15);
        o.connect(g);
        g.connect(dest);
        o.start(t + i * 0.045);
        o.stop(t + i * 0.045 + 0.16);
      });
    } catch {
      // ignore
    }
  }

  /**
   * Call of Duty deployment radio lock + cinematic brass start stinger.
   */
  public playCodmMatchStart(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest) return;
      const t = c.currentTime;

      // Low cinematic brass/sub swell
      const sub = c.createOscillator();
      const subG = c.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(92, t);
      sub.frequency.exponentialRampToValueAtTime(46, t + 0.48);
      subG.gain.setValueAtTime(0.22, t);
      subG.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
      sub.connect(subG);
      subG.connect(dest);
      sub.start(t);
      sub.stop(t + 0.55);

      // Tactical fifth chord brass hit (D3 + A3 + D4)
      [146.83, 220.0, 293.66].forEach((hz, idx) => {
        const o = c.createOscillator();
        const lpf = c.createBiquadFilter();
        const g = c.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(hz, t + 0.02);
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(1600, t + 0.02);
        lpf.frequency.exponentialRampToValueAtTime(420, t + 0.58);
        g.gain.setValueAtTime(0.001, t + 0.02);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.07 : 0.052, t + 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
        o.connect(lpf);
        lpf.connect(g);
        g.connect(dest);
        o.start(t + 0.02);
        o.stop(t + 0.65);
      });

      // Crisp radio mic squelch beep
      if (buf) {
        const rSrc = c.createBufferSource();
        rSrc.buffer = buf;
        const flt = c.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.value = 2600;
        flt.Q.value = 3.0;
        const rg = c.createGain();
        rg.gain.setValueAtTime(0.06, t);
        rg.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        rSrc.connect(flt);
        flt.connect(rg);
        rg.connect(dest);
        rSrc.start(t);
        rSrc.stop(t + 0.07);
      }
    } catch {
      // ignore
    }
  }

  /**
   * Call of Duty Victory / Defeat post-match brass stinger.
   */
  public playCodmVictoryStinger(victory: boolean): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      if (!c || !dest) return;
      const t = c.currentTime;

      const seq = victory
        ? [
            { at: 0, hz: 293.66, dur: 0.22 },
            { at: 0.14, hz: 369.99, dur: 0.24 },
            { at: 0.28, hz: 440.0, dur: 0.34 },
            { at: 0.44, hz: 587.33, dur: 0.62 },
          ]
        : [
            { at: 0, hz: 293.66, dur: 0.28 },
            { at: 0.22, hz: 261.63, dur: 0.32 },
            { at: 0.44, hz: 220.0, dur: 0.58 },
          ];

      seq.forEach((n) => {
        const o = c.createOscillator();
        const lpf = c.createBiquadFilter();
        const g = c.createGain();
        o.type = victory ? 'sawtooth' : 'triangle';
        o.frequency.setValueAtTime(n.hz, t + n.at);
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(victory ? 2200 : 980, t + n.at);
        lpf.frequency.exponentialRampToValueAtTime(520, t + n.at + n.dur);
        g.gain.setValueAtTime(0.001, t + n.at);
        g.gain.linearRampToValueAtTime(victory ? 0.085 : 0.095, t + n.at + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, t + n.at + n.dur);
        o.connect(lpf);
        lpf.connect(g);
        g.connect(dest);
        o.start(t + n.at);
        o.stop(t + n.at + n.dur + 0.03);
      });
    } catch {
      // ignore
    }
  }

  /**
   * Call of Duty tactical slide-cancel fabric/gravel whoosh + knee impact.
   */
  public playCodmSlideWhoosh(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;

      const src = c.createBufferSource();
      src.buffer = buf;
      const flt = c.createBiquadFilter();
      flt.type = 'bandpass';
      flt.Q.value = 1.4;
      flt.frequency.setValueAtTime(1450, t);
      flt.frequency.exponentialRampToValueAtTime(420, t + 0.34);
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      src.connect(flt);
      flt.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + 0.38);

      const thump = c.createOscillator();
      const tg = c.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(120, t);
      thump.frequency.exponentialRampToValueAtTime(48, t + 0.08);
      tg.gain.setValueAtTime(0.13, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      thump.connect(tg);
      tg.connect(dest);
      thump.start(t);
      thump.stop(t + 0.1);
    } catch {
      // ignore
    }
  }

  /**
   * Call of Duty Warzone / CODM ceramic armor plate slide & lock-in snap.
   */
  public playCodmArmorSnap(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest) return;
      const t = c.currentTime;

      if (buf) {
        const src = c.createBufferSource();
        src.buffer = buf;
        const flt = c.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(2200, t);
        flt.frequency.exponentialRampToValueAtTime(3400, t + 0.11);
        flt.Q.value = 2.6;
        const g = c.createGain();
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        src.connect(flt);
        flt.connect(g);
        g.connect(dest);
        src.start(t);
        src.stop(t + 0.13);
      }

      const lock = c.createOscillator();
      const lg = c.createGain();
      lock.type = 'triangle';
      lock.frequency.setValueAtTime(1480, t + 0.09);
      lock.frequency.exponentialRampToValueAtTime(860, t + 0.16);
      lg.gain.setValueAtTime(0.11, t + 0.09);
      lg.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      lock.connect(lg);
      lg.connect(dest);
      lock.start(t + 0.09);
      lock.stop(t + 0.18);
    } catch {
      // ignore
    }
  }

  public getLobbyTrackInfo(): LobbyMusicTrackInfo {
    if (this.customMusicUrl && this.customMusicTitle) {
      return {
        title: this.customMusicTitle,
        artist: 'Áudio Local',
        isCustom: true,
      };
    }
    return {
      title: 'Set do Natalzão (130 BPM)',
      artist: 'MC Fejuca · Funk Natalino',
      isCustom: false,
    };
  }

  /**
   * Allows the player to optionally load their own local MP3/WAV track for the Lobby,
   * or pass null to return to the built-in Set do Natalzão Funk Natalino beat.
   */
  public setCustomLobbyTrack(url: string | null, title?: string): void {
    const wasDesired = this.lobbyMusicDesired;
    if (this.customMusicEl) {
      try {
        this.customMusicEl.pause();
        this.customMusicEl.src = '';
      } catch {
        // ignore
      }
      this.customMusicEl = null;
    }
    if (this.customMusicUrl && this.customMusicUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(this.customMusicUrl);
      } catch {
        // ignore
      }
    }
    this.customMusicUrl = url;
    this.customMusicTitle = url ? (title || 'Set do Natalzão (MP3)').replace(/\.[^.]+$/, '') : null;
    if (wasDesired) {
      this.setLobbyMusic(true);
    }
  }

  public playDropTransition(durationSec = 3.7): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const now = c.currentTime;
      const dur = Math.max(0.8, durationSec);

      const jetOsc = c.createOscillator();
      const jetFilter = c.createBiquadFilter();
      const jetGain = c.createGain();
      jetOsc.type = 'triangle';
      jetOsc.frequency.setValueAtTime(86, now);
      jetOsc.frequency.exponentialRampToValueAtTime(132, now + dur * 0.32);
      jetOsc.frequency.exponentialRampToValueAtTime(52, now + dur * 0.85);

      jetFilter.type = 'lowpass';
      jetFilter.frequency.setValueAtTime(280, now);
      jetFilter.frequency.exponentialRampToValueAtTime(640, now + dur * 0.34);
      jetFilter.frequency.exponentialRampToValueAtTime(180, now + dur);

      jetGain.gain.setValueAtTime(0.001, now);
      jetGain.gain.linearRampToValueAtTime(0.08, now + 0.35);
      jetGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.88);

      jetOsc.connect(jetFilter);
      jetFilter.connect(jetGain);
      jetGain.connect(dest);
      jetOsc.start(now);
      jetOsc.stop(now + dur);

      const windSrc = c.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;
      const windFilter = c.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.Q.value = 1.0;
      windFilter.frequency.setValueAtTime(260, now);
      windFilter.frequency.exponentialRampToValueAtTime(1250, now + dur * 0.56);
      windFilter.frequency.exponentialRampToValueAtTime(380, now + dur);

      const windGain = c.createGain();
      windGain.gain.setValueAtTime(0.015, now);
      windGain.gain.linearRampToValueAtTime(0.11, now + dur * 0.45);
      windGain.gain.linearRampToValueAtTime(0.14, now + dur * 0.65);
      windGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(dest);
      windSrc.start(now);
      windSrc.stop(now + dur + 0.05);
    } catch {
      // ignore audio lock
    }
  }

  /**
   * Lobby Music Engine: "Set do Natalzão · Estilo MC Fejuca" (130 BPM Brazilian Funk Paulista / Mandelão Natalino).
   * Features syncopated Tamborzão kick, gliding 808 sub-bass, snappy funk snare/rim, trap hi-hat rolls,
   * sparkling Christmas sleigh bells, festive Natalino bell-chime hook, and funk brass stabs —
   * or plays a user-selected local MP3 track cleanly on loop.
   */
  public setLobbyMusic(on: boolean): void {
    this.lobbyMusicDesired = on;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.customMusicEl) {
      try {
        this.customMusicEl.pause();
      } catch {
        // ignore
      }
    }
    if (this.musicGain) {
      const oldGain = this.musicGain;
      this.musicGain = null;
      try {
        const now = this.ctx?.currentTime ?? 0;
        if (this.ctx) oldGain.gain.setTargetAtTime(0.0001, now, 0.025);
        window.setTimeout(() => {
          try {
            oldGain.disconnect();
          } catch {
            // ignore
          }
        }, 90);
      } catch {
        // ignore
      }
    }
    if (!on || !this.musicEnabled || !this.enabled) return;

    // Play user-loaded local audio file if configured
    if (this.customMusicUrl && typeof Audio !== 'undefined') {
      try {
        if (!this.customMusicEl || this.customMusicEl.src !== this.customMusicUrl) {
          this.customMusicEl = new Audio(this.customMusicUrl);
          this.customMusicEl.loop = true;
          this.customMusicEl.volume = 0.42;
        }
        void this.customMusicEl.play().catch(() => {});
        return;
      } catch {
        // fall through to synthesized beat
      }
    }

    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest) return;

      const master = c.createGain();
      master.gain.value = 0.16;
      master.connect(dest);
      this.musicGain = master;

      const bpm = 130;
      const stepDur = 60 / bpm / 4; // 16th-note = ~0.11538s
      const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

      // 8-bar Funk Natalino chord roots in F# minor (F#1 -> D1 -> B0 -> C#1)
      const bassRoots = [30, 30, 26, 26, 23, 23, 25, 25]; // MIDI notes
      // Festive Natalino bell hook (16th-note pattern across 2 bars, 0 = rest)
      const bellPatternA = [78, 0, 81, 0, 85, 0, 81, 0, 83, 0, 81, 78, 0, 76, 78, 0];
      const bellPatternB = [78, 0, 85, 0, 88, 0, 86, 0, 85, 83, 81, 0, 78, 0, 76, 0];

      // Tamborzão / Mandelão syncopation (16 steps per bar)
      const kickSteps = new Set([0, 3, 6, 10, 12]);
      const kickStepsDrop = new Set([0, 3, 6, 8, 11, 14]);
      const snareSteps = new Set([4, 12]);
      const rimSteps = new Set([2, 7, 10, 15]);
      const sleighSteps = new Set([2, 6, 10, 14]);

      let stepIdx = 0;
      let nextTime = c.currentTime + 0.05;

      const scheduleStep = (idx: number, t: number) => {
        const bar = Math.floor(idx / 16) % 8;
        const s = idx % 16;
        const isDropBar = bar >= 4;
        const rootMidi = bassRoots[bar];
        const isFill = bar === 7 && s >= 12;

        // 1. Tamborzão / Mandelão Punchy Kick
        const activeKick = isDropBar ? kickStepsDrop : kickSteps;
        if (activeKick.has(s) || isFill) {
          const ko = c.createOscillator();
          const kg = c.createGain();
          ko.type = 'sine';
          ko.frequency.setValueAtTime(152, t);
          ko.frequency.exponentialRampToValueAtTime(44, t + 0.095);
          kg.gain.setValueAtTime(0.68, t);
          kg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          ko.connect(kg);
          kg.connect(master);
          ko.start(t);
          ko.stop(t + 0.15);
        }

        // 2. Heavy 808 Mandelão Sub-Bass Glide (hits on bar start + syncopated bounce)
        if (s === 0 || s === 6 || s === 10) {
          const bo = c.createOscillator();
          const blpf = c.createBiquadFilter();
          const bg = c.createGain();
          bo.type = 'triangle';
          const baseHz = midiToHz(rootMidi + (s === 10 && bar % 2 === 1 ? 12 : 0));
          bo.frequency.setValueAtTime(baseHz * (s === 0 ? 1.0 : 1.04), t);
          bo.frequency.exponentialRampToValueAtTime(baseHz, t + 0.08);
          blpf.type = 'lowpass';
          blpf.frequency.value = 240;
          const dur = s === 0 ? stepDur * 5.2 : stepDur * 3.4;
          bg.gain.setValueAtTime(0.001, t);
          bg.gain.linearRampToValueAtTime(0.56, t + 0.015);
          bg.gain.exponentialRampToValueAtTime(0.001, t + dur);
          bo.connect(blpf);
          blpf.connect(bg);
          bg.connect(master);
          bo.start(t);
          bo.stop(t + dur + 0.02);
        }

        // 3. Funk Snare / Clap + Tamborzão Woody Rimshot
        if (buf && (snareSteps.has(s) || isFill)) {
          const nSrc = c.createBufferSource();
          nSrc.buffer = buf;
          const flt = c.createBiquadFilter();
          flt.type = 'bandpass';
          flt.frequency.value = 1850;
          flt.Q.value = 1.1;
          const sg = c.createGain();
          sg.gain.setValueAtTime(isFill ? 0.24 : 0.34, t);
          sg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
          nSrc.connect(flt);
          flt.connect(sg);
          sg.connect(master);
          nSrc.start(t);
          nSrc.stop(t + 0.1);
        }

        if (rimSteps.has(s)) {
          const ro = c.createOscillator();
          const rg = c.createGain();
          ro.type = 'triangle';
          ro.frequency.setValueAtTime(s % 2 === 0 ? 480 : 390, t);
          ro.frequency.exponentialRampToValueAtTime(175, t + 0.036);
          rg.gain.setValueAtTime(0.24, t);
          rg.gain.exponentialRampToValueAtTime(0.001, t + 0.042);
          ro.connect(rg);
          rg.connect(master);
          ro.start(t);
          ro.stop(t + 0.05);
        }

        // 4. Trap 16th Hi-Hat & Festive Christmas Sleigh-Bell Sparkle
        if (buf) {
          const isHat = s % 2 === 0 || (isDropBar && (s === 7 || s === 15));
          if (isHat) {
            const hSrc = c.createBufferSource();
            hSrc.buffer = buf;
            const hFlt = c.createBiquadFilter();
            hFlt.type = 'highpass';
            hFlt.frequency.value = 7800;
            const hg = c.createGain();
            hg.gain.setValueAtTime(s % 4 === 2 ? 0.14 : 0.08, t);
            hg.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
            hSrc.connect(hFlt);
            hFlt.connect(hg);
            hg.connect(master);
            hSrc.start(t);
            hSrc.stop(t + 0.04);
          }

          if (sleighSteps.has(s)) {
            const jSrc = c.createBufferSource();
            jSrc.buffer = buf;
            const jFlt = c.createBiquadFilter();
            jFlt.type = 'bandpass';
            jFlt.frequency.value = 6400;
            jFlt.Q.value = 3.2;
            const jg = c.createGain();
            jg.gain.setValueAtTime(0.11, t);
            jg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
            jSrc.connect(jFlt);
            jFlt.connect(jg);
            jg.connect(master);
            jSrc.start(t);
            jSrc.stop(t + 0.095);
          }
        }

        // 5. Natalino Glockenspiel / Bell Hook (enters on bar 2+ for Set do Natalzão groove)
        if (bar >= 2) {
          const melody = bar % 2 === 0 ? bellPatternA : bellPatternB;
          const noteMidi = melody[s];
          if (noteMidi > 0) {
            const bell = c.createOscillator();
            const overtone = c.createOscillator();
            const bg = c.createGain();
            const hz = midiToHz(noteMidi);
            bell.type = 'sine';
            bell.frequency.setValueAtTime(hz, t);
            overtone.type = 'triangle';
            overtone.frequency.setValueAtTime(hz * 2, t);
            bg.gain.setValueAtTime(0.001, t);
            bg.gain.linearRampToValueAtTime(isDropBar ? 0.19 : 0.14, t + 0.006);
            bg.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
            bell.connect(bg);
            overtone.connect(bg);
            bg.connect(master);
            bell.start(t);
            overtone.start(t);
            bell.stop(t + 0.26);
            overtone.stop(t + 0.26);
          }
        }

        // 6. Baile Funk Brass Horn Stab on Drop Downbeats
        if (isDropBar && (s === 0 || s === 10)) {
          const chord = [rootMidi + 24, rootMidi + 27, rootMidi + 31];
          chord.forEach((cm) => {
            const ho = c.createOscillator();
            const hlpf = c.createBiquadFilter();
            const hg = c.createGain();
            ho.type = 'sawtooth';
            ho.frequency.setValueAtTime(midiToHz(cm), t);
            hlpf.type = 'lowpass';
            hlpf.frequency.setValueAtTime(2200, t);
            hlpf.frequency.exponentialRampToValueAtTime(680, t + 0.18);
            hg.gain.setValueAtTime(0.001, t);
            hg.gain.linearRampToValueAtTime(0.06, t + 0.014);
            hg.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
            ho.connect(hlpf);
            hlpf.connect(hg);
            hg.connect(master);
            ho.start(t);
            ho.stop(t + 0.22);
          });
        }
      };

      const schedulerTick = () => {
        if (!this.musicGain || !this.enabled || !this.musicEnabled) return;
        if (c.state !== 'running') {
          nextTime = c.currentTime + 0.05;
          return;
        }
        // Catch up cleanly if tab was backgrounded
        if (nextTime < c.currentTime - 0.25) {
          nextTime = c.currentTime + 0.04;
        }
        while (nextTime < c.currentTime + 0.18) {
          scheduleStep(stepIdx++, nextTime);
          nextTime += stepDur;
        }
      };

      schedulerTick();
      this.musicTimer = window.setInterval(schedulerTick, 65);
    } catch {
      // ignore
    }
  }

  public setAmbience(on: boolean): void {
    if (this.ambSrc) {
      try {
        this.ambSrc.stop();
      } catch {
        // ignore
      }
      this.ambSrc = null;
    }
    if (this.ambLfo) {
      try {
        this.ambLfo.stop();
      } catch {
        // ignore
      }
      this.ambLfo = null;
    }
    if (this.ambTimer !== null) {
      window.clearInterval(this.ambTimer);
      this.ambTimer = null;
    }
    if (!on || !this.enabled) return;

    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      // Soft ocean surf & tropical island canopy breeze with slow wave LFO modulation
      const src = c.createBufferSource();
      const f = c.createBiquadFilter();
      const g = c.createGain();
      src.buffer = buf;
      src.loop = true;
      f.type = 'lowpass';
      f.Q.value = 0.8;
      f.frequency.value = 390;
      g.gain.value = 0.022;

      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.14; // gentle ~7s coastal surf swell
      lfoGain.gain.value = 155;
      lfo.connect(lfoGain);
      lfoGain.connect(f.frequency);
      lfo.start();

      src.connect(f);
      f.connect(g);
      g.connect(dest);
      src.start();
      this.ambSrc = src;
      this.ambLfo = lfo;

      // Occasional natural two-note distant tropical island bird calls (skipped if context suspended)
      this.ambTimer = window.setInterval(() => {
        if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || Math.random() >= 0.42) return;
        const base = 1850 + Math.random() * 1150;
        this.tone(base, 0.055, 'sine', 0.013);
        setTimeout(() => {
          if (this.enabled && this.ctx?.state === 'running') {
            this.tone(base * (1.14 + Math.random() * 0.18), 0.075, 'sine', 0.011);
          }
        }, 75 + Math.floor(Math.random() * 45));
      }, 4200);
    } catch {
      // ignore
    }
  }

  public updateVehicleEngine(
    vehicle: {
      car: number;
      sp: number;
      m: number;
      y: number;
      boost?: boolean;
      gear?: number;
      rpmPct?: number;
      surface?: FootstepSurface;
    } | null
  ): void {
    if (!this.enabled || !vehicle || (this.engState && this.engState.kind !== vehicle.car)) {
      if (this.engState) {
        [
          this.engState.o1,
          this.engState.o2,
          this.engState.o3,
          this.engState.n,
          this.engState.lfo,
          this.engState.tireSrc,
          this.engState.turboOsc,
        ].forEach((x) => {
          try {
            x?.stop();
          } catch {
            // ignore
          }
        });
        this.engState = null;
      }
      if (!this.enabled || !vehicle) return;
    }

    try {
      const c = this.getCtx();
      const dest = this.getCategoryBus('vehicles');
      if (!c || !dest) return;
      if (!this.engState) {
        const g = c.createGain();
        g.gain.value = 0;
        g.connect(dest);
        const f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.Q.value = vehicle.car === 0 ? 2.4 : 1.9;
        f.frequency.value = vehicle.car === 0 ? 520 : 340;
        f.connect(g);

        const o1 = c.createOscillator();
        const o2 = c.createOscillator();
        const o3 = c.createOscillator();
        // Layer 1: Primary combustion harmonics (Moto inline-4 / Car V8 / Heli turbine)
        o1.type = vehicle.car === 2 ? 'triangle' : 'sawtooth';
        o2.type = vehicle.car === 0 ? 'sawtooth' : 'triangle';
        o3.type = 'sine';
        const g1 = c.createGain();
        const g2 = c.createGain();
        const g3 = c.createGain();
        g1.gain.value = vehicle.car === 0 ? 0.46 : 0.48;
        g2.gain.value = vehicle.car === 0 ? 0.34 : 0.32;
        g3.gain.value = vehicle.car === 0 ? 0.28 : 0.45;
        o1.connect(g1);
        o2.connect(g2);
        o3.connect(g3);
        g1.connect(f);
        g2.connect(f);
        g3.connect(f);
        o1.start();
        o2.start();
        o3.start();

        // Layer 2: Exhaust intake rumble / helicopter main rotor blade-slap LFO
        let n: AudioBufferSourceNode | null = null;
        let ng: GainNode | null = null;
        let lfo: OscillatorNode | null = null;
        // Layer 3: Dedicated surface-reactive tire/road/gravel/water rolling friction layer
        let tireSrc: AudioBufferSourceNode | null = null;
        let tireFilter: BiquadFilterNode | null = null;
        let tireGain: GainNode | null = null;

        const buf = this.getNoiseBuffer();
        if (buf) {
          n = c.createBufferSource();
          n.buffer = buf;
          n.loop = true;
          ng = c.createGain();
          ng.gain.value = vehicle.car === 2 ? 0.52 : vehicle.car === 0 ? 0.24 : 0.28;
          n.connect(ng);
          ng.connect(f);
          n.start();

          if (vehicle.car === 2) {
            lfo = c.createOscillator();
            lfo.type = 'sine';
            lfo.frequency.value = 13.5;
            const lg = c.createGain();
            lg.gain.value = 0.45;
            lfo.connect(lg);
            lg.connect(ng.gain);
            lfo.start();
          } else {
            tireSrc = c.createBufferSource();
            tireSrc.buffer = buf;
            tireSrc.loop = true;
            tireFilter = c.createBiquadFilter();
            tireFilter.type = 'bandpass';
            tireFilter.Q.value = 1.05;
            tireFilter.frequency.value = 520;
            tireGain = c.createGain();
            tireGain.gain.value = 0;
            tireSrc.connect(tireFilter);
            tireFilter.connect(tireGain);
            tireGain.connect(dest);
            tireSrc.start(0, 0.35);
          }
        }

        // Layer 4: Turbocharger spool whine oscillator (Car & Moto boost)
        let turboOsc: OscillatorNode | null = null;
        let turboGain: GainNode | null = null;
        if (vehicle.car !== 2) {
          turboOsc = c.createOscillator();
          turboOsc.type = 'sine';
          turboOsc.frequency.value = 900;
          turboGain = c.createGain();
          turboGain.gain.value = 0;
          turboOsc.connect(turboGain);
          turboGain.connect(g);
          turboOsc.start();
        }

        this.engState = {
          o1,
          o2,
          o3,
          n,
          ng,
          lfo,
          tireSrc,
          tireFilter,
          tireGain,
          g,
          f,
          turboOsc,
          turboGain,
          kind: vehicle.car,
          lastGear: 1,
          lastPopAt: 0,
        };
      }

      const nowMs = performance.now();
      if (nowMs - this.lastEngineParamSyncMs < 46) return;
      this.lastEngineParamSyncMs = nowMs;

      const ratio = Math.min(1.25, Math.abs(vehicle.sp || 0) / Math.max(10, vehicle.m || 30));
      const now = c.currentTime;
      const boosting = Boolean(vehicle.boost);
      const surface: FootstepSurface = vehicle.surface || 'road';

      // Update surface-reactive tire rolling noise layer
      if (this.engState.tireFilter && this.engState.tireGain) {
        const speedActivity = Math.min(1, Math.abs(vehicle.sp || 0) / Math.max(8, vehicle.m || 26));
        const tireHz =
          surface === 'water'
            ? 1450 + speedActivity * 950
            : surface === 'grass' || surface === 'sand' || surface === 'snow'
              ? 680 + speedActivity * 640
              : 380 + speedActivity * 520;
        const tireVol =
          speedActivity > 0.04
            ? (surface === 'water' ? 0.085 : surface === 'road' ? 0.052 : 0.068) * speedActivity
            : 0;
        this.engState.tireFilter.frequency.setTargetAtTime(tireHz, now, 0.07);
        this.engState.tireGain.gain.setTargetAtTime(tireVol, now, 0.06);
      }

      if (this.engState.kind === 2) {
        const altRatio = Math.min(1, Math.max(0, (vehicle.y || 0) / 36));
        this.engState.o1.frequency.setTargetAtTime(48 + altRatio * 14, now, 0.05);
        this.engState.o2.frequency.setTargetAtTime(96 + altRatio * 28, now, 0.05);
        this.engState.o3.frequency.setTargetAtTime(32 + altRatio * 9, now, 0.05);
        this.engState.f.frequency.setTargetAtTime(420 + ratio * 460, now, 0.06);
        this.engState.g.gain.setTargetAtTime(0.08 + 0.07 * altRatio + ratio * 0.04, now, 0.05);
      } else if (this.engState.kind === 0) {
        const gear = Math.max(1, Math.min(6, vehicle.gear ?? Math.min(6, Math.floor(ratio * 5.4) + 1)));
        const rpmNorm =
          typeof vehicle.rpmPct === 'number'
            ? Math.max(0.14, Math.min(1, vehicle.rpmPct / 100))
            : Math.max(0.15, Math.min(1, ((ratio * 5.2) % 1) * 0.72 + 0.25 + (boosting ? 0.14 : 0)));

        if (gear !== this.engState.lastGear && Math.abs(vehicle.sp || 0) > 6) {
          if (now - this.engState.lastPopAt > 0.28) {
            this.playVehicleGearShift(true);
            this.engState.lastPopAt = now;
          }
          this.engState.lastGear = gear;
        }

        const baseHz = 56 + rpmNorm * 165 + (gear - 1) * 14 + (boosting ? 24 : 0);
        this.engState.o1.frequency.setTargetAtTime(baseHz, now, 0.032);
        this.engState.o2.frequency.setTargetAtTime(baseHz * 2.01, now, 0.032);
        this.engState.o3.frequency.setTargetAtTime(baseHz * 0.5, now, 0.032);
        this.engState.f.frequency.setTargetAtTime(420 + rpmNorm * 1850 + (boosting ? 650 : 0), now, 0.04);
        this.engState.g.gain.setTargetAtTime(0.058 + rpmNorm * 0.078 + (boosting ? 0.025 : 0), now, 0.04);
        if (this.engState.ng) {
          this.engState.ng.gain.setTargetAtTime(0.18 + ratio * 0.26 + (boosting ? 0.18 : 0), now, 0.05);
        }
        if (this.engState.turboOsc && this.engState.turboGain) {
          this.engState.turboOsc.frequency.setTargetAtTime(1100 + rpmNorm * 2200 + (boosting ? 900 : 0), now, 0.06);
          this.engState.turboGain.gain.setTargetAtTime(boosting ? 0.11 : ratio > 0.55 ? (ratio - 0.55) * 0.06 : 0, now, 0.08);
        }
      } else {
        const gear = Math.max(1, Math.min(5, vehicle.gear ?? Math.min(5, Math.floor(ratio * 4.5) + 1)));
        const rpmNorm =
          typeof vehicle.rpmPct === 'number'
            ? Math.max(0.14, Math.min(1, vehicle.rpmPct / 100))
            : Math.max(0.14, Math.min(1, ((ratio * 4.4) % 1) * 0.68 + 0.22 + (boosting ? 0.16 : 0)));

        if (gear !== this.engState.lastGear && Math.abs(vehicle.sp || 0) > 6) {
          if (now - this.engState.lastPopAt > 0.35) {
            this.playVehicleGearShift(false);
            this.engState.lastPopAt = now;
          }
          this.engState.lastGear = gear;
        }

        const baseHz = 36 + rpmNorm * 92 + (gear - 1) * 7 + (boosting ? 16 : 0);
        this.engState.o1.frequency.setTargetAtTime(baseHz, now, 0.04);
        this.engState.o2.frequency.setTargetAtTime(baseHz * 1.5, now, 0.04);
        this.engState.o3.frequency.setTargetAtTime(baseHz * 0.5, now, 0.04);
        this.engState.f.frequency.setTargetAtTime(240 + rpmNorm * 960 + (boosting ? 420 : 0), now, 0.05);
        this.engState.g.gain.setTargetAtTime(0.062 + rpmNorm * 0.085 + (boosting ? 0.025 : 0), now, 0.05);
        if (this.engState.ng) {
          this.engState.ng.gain.setTargetAtTime(0.16 + ratio * 0.36 + (boosting ? 0.16 : 0), now, 0.06);
        }
        if (this.engState.turboOsc && this.engState.turboGain) {
          this.engState.turboOsc.frequency.setTargetAtTime(860 + rpmNorm * 1950 + (boosting ? 750 : 0), now, 0.07);
          this.engState.turboGain.gain.setTargetAtTime(boosting ? 0.14 : ratio > 0.45 ? (ratio - 0.45) * 0.08 : 0, now, 0.08);
        }
      }
    } catch {
      // ignore
    }
  }

  private stopSpatialVehicleEmitter(em: SpatialVehicleEmitter): void {
    [em.o1, em.o2, em.o3, em.noiseSrc, em.lfo, em.tireSrc].forEach((node) => {
      try {
        node?.stop();
      } catch {
        // ignore
      }
    });
    try {
      em.outGain.disconnect();
      em.panner.disconnect();
    } catch {
      // ignore
    }
  }

  public clearNearbyVehicles(): void {
    for (const em of this.nearbyVehicleEmitters.values()) {
      this.stopSpatialVehicleEmitter(em);
    }
    this.nearbyVehicleEmitters.clear();
  }

  /**
   * Maintains up to 3 real 3D spatial Web Audio PannerNode emitters for nearby active/moving/idling
   * world vehicles, with real inverse-distance rolloff, atmospheric air absorption, tire noise,
   * and radial-velocity Doppler pitch shifting relative to the player.
   */
  public updateNearbyVehicles(vehicles: NearbyVehicleAudioSnapshot[]): void {
    if (!this.enabled || vehicles.length === 0) {
      if (this.nearbyVehicleEmitters.size > 0) this.clearNearbyVehicles();
      return;
    }
    const c = this.ctx;
    const bus = this.vehiclesBus || this.masterComp;
    if (!c || !bus || c.state !== 'running') return;
    // Throttle spatial vehicle param updates to ~15Hz (AudioParams already smooth over 40–60ms)
    const nowMs = performance.now();
    if (nowMs - this.lastNearbyVehicleSyncMs < 64) return;
    this.lastNearbyVehicleSyncMs = nowMs;

    const MAX_DIST = 95;
    // Select up to 2 closest audible vehicles within MAX_DIST
    const ranked: { v: NearbyVehicleAudioSnapshot; dist: number }[] = [];
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const absSp = Math.abs(v.sp || 0);
      if (!v.active && absSp < 0.35) continue;
      const dist = Math.hypot(v.x - this.listenerPos.x, v.y - this.listenerPos.y, v.z - this.listenerPos.z);
      if (dist < MAX_DIST) {
        ranked.push({ v, dist });
      }
    }
    ranked.sort((a, b) => a.dist - b.dist);
    const activeSlice = ranked.slice(0, 2);
    const keepIds = new Set(activeSlice.map((item) => item.v.id));

    for (const [id, em] of this.nearbyVehicleEmitters.entries()) {
      if (!keepIds.has(id)) {
        this.stopSpatialVehicleEmitter(em);
        this.nearbyVehicleEmitters.delete(id);
      }
    }

    const now = c.currentTime;
    const buf = this.getNoiseBuffer();

    for (const { v, dist } of activeSlice) {
      let em = this.nearbyVehicleEmitters.get(v.id);
      if (em && em.kind !== v.car) {
        this.stopSpatialVehicleEmitter(em);
        this.nearbyVehicleEmitters.delete(v.id);
        em = undefined;
      }

      if (!em) {
        try {
          const panner = c.createPanner();
          panner.panningModel = 'equalpower';
          panner.distanceModel = 'inverse';
          panner.refDistance = v.car === 2 ? 9.0 : 5.5;
          panner.maxDistance = MAX_DIST;
          panner.rolloffFactor = v.car === 2 ? 1.25 : 1.48;

          const airLpf = c.createBiquadFilter();
          airLpf.type = 'lowpass';
          airLpf.Q.value = 0.65;
          airLpf.frequency.value = 6000;

          const outGain = c.createGain();
          outGain.gain.value = 0;

          const engFilter = c.createBiquadFilter();
          engFilter.type = 'lowpass';
          engFilter.Q.value = v.car === 0 ? 2.1 : 1.7;
          engFilter.frequency.value = v.car === 0 ? 480 : 320;

          const o1 = c.createOscillator();
          const o2 = c.createOscillator();
          const o3 = c.createOscillator();
          o1.type = v.car === 2 ? 'triangle' : 'sawtooth';
          o2.type = v.car === 0 ? 'sawtooth' : 'triangle';
          o3.type = 'sine';
          const g1 = c.createGain();
          const g2 = c.createGain();
          const g3 = c.createGain();
          g1.gain.value = 0.45;
          g2.gain.value = 0.30;
          g3.gain.value = 0.38;
          o1.connect(g1);
          o2.connect(g2);
          o3.connect(g3);
          g1.connect(engFilter);
          g2.connect(engFilter);
          g3.connect(engFilter);
          o1.start();
          o2.start();
          o3.start();

          let noiseSrc: AudioBufferSourceNode | null = null;
          let noiseGain: GainNode | null = null;
          let lfo: OscillatorNode | null = null;
          let tireSrc: AudioBufferSourceNode | null = null;
          let tireFilter: BiquadFilterNode | null = null;
          let tireGain: GainNode | null = null;

          if (buf) {
            noiseSrc = c.createBufferSource();
            noiseSrc.buffer = buf;
            noiseSrc.loop = true;
            noiseGain = c.createGain();
            noiseGain.gain.value = v.car === 2 ? 0.55 : 0.24;
            noiseSrc.connect(noiseGain);
            noiseGain.connect(engFilter);
            noiseSrc.start();

            if (v.car === 2) {
              lfo = c.createOscillator();
              lfo.type = 'sine';
              lfo.frequency.value = 13.0;
              const lg = c.createGain();
              lg.gain.value = 0.44;
              lfo.connect(lg);
              lg.connect(noiseGain.gain);
              lfo.start();
            } else {
              tireSrc = c.createBufferSource();
              tireSrc.buffer = buf;
              tireSrc.loop = true;
              tireFilter = c.createBiquadFilter();
              tireFilter.type = 'bandpass';
              tireFilter.Q.value = 1.0;
              tireFilter.frequency.value = 520;
              tireGain = c.createGain();
              tireGain.gain.value = 0;
              tireSrc.connect(tireFilter);
              tireFilter.connect(tireGain);
              tireGain.connect(airLpf);
              tireSrc.start(0, 0.25);
            }
          }

          engFilter.connect(outGain);
          outGain.connect(airLpf);
          airLpf.connect(panner);
          panner.connect(bus);

          em = {
            id: v.id,
            kind: v.car,
            panner,
            airLpf,
            outGain,
            engFilter,
            o1,
            o2,
            o3,
            noiseSrc,
            noiseGain,
            lfo,
            tireSrc,
            tireFilter,
            tireGain,
          };
          this.nearbyVehicleEmitters.set(v.id, em);
        } catch {
          continue;
        }
      }

      // Update 3D position on PannerNode
      if (em.panner.positionX) {
        em.panner.positionX.setTargetAtTime(v.x, now, 0.04);
        em.panner.positionY.setTargetAtTime(v.y + 0.9, now, 0.04);
        em.panner.positionZ.setTargetAtTime(v.z, now, 0.04);
      } else {
        const legacyP = em.panner as PannerNode & { setPosition?: (x: number, y: number, z: number) => void };
        legacyP.setPosition?.(v.x, v.y + 0.9, v.z);
      }

      // Compute physical Doppler shift factor based on relative radial velocity
      const invDist = dist > 0.5 ? 1 / dist : 0;
      const dirX = (v.x - this.listenerPos.x) * invDist;
      const dirZ = (v.z - this.listenerPos.z) * invDist;
      const relVx = (v.vx ?? 0) - this.listenerVel.x;
      const relVz = (v.vz ?? 0) - this.listenerVel.z;
      const radialSpeed = relVx * dirX + relVz * dirZ; // positive = moving away, negative = approaching
      const doppler = Math.max(0.84, Math.min(1.18, 343 / Math.max(260, 343 + radialSpeed)));

      const distNorm = Math.max(0, Math.min(1, (dist - 5) / (MAX_DIST - 5)));
      const edgeFade = distNorm > 0.72 ? Math.max(0, 1 - (distNorm - 0.72) / 0.28) : 1;
      const airCutoff = Math.max(520, 14000 * Math.pow(0.038, Math.pow(distNorm, 0.9)));
      em.airLpf.frequency.setTargetAtTime(airCutoff, now, 0.05);

      const ratio = Math.min(1.2, Math.abs(v.sp || 0) / Math.max(10, v.m || 28));
      const baseHz =
        v.car === 2
          ? (48 + Math.min(1, Math.max(0, v.y / 36)) * 14) * doppler
          : v.car === 0
            ? (62 + ratio * 155) * doppler
            : (38 + ratio * 84) * doppler;

      em.o1.frequency.setTargetAtTime(baseHz, now, 0.045);
      em.o2.frequency.setTargetAtTime(baseHz * (v.car === 0 ? 2.0 : 1.5), now, 0.045);
      em.o3.frequency.setTargetAtTime(baseHz * 0.5, now, 0.045);
      em.engFilter.frequency.setTargetAtTime(
        (v.car === 0 ? 420 + ratio * 1350 : 240 + ratio * 760),
        now,
        0.05,
      );

      const level = (v.car === 2 ? 0.14 : 0.075 + ratio * 0.09) * edgeFade;
      em.outGain.gain.setTargetAtTime(level, now, 0.05);

      if (em.tireGain && em.tireFilter) {
        em.tireFilter.frequency.setTargetAtTime(420 + ratio * 560, now, 0.06);
        em.tireGain.gain.setTargetAtTime(ratio > 0.05 ? 0.06 * ratio * edgeFade : 0, now, 0.06);
      }
    }
  }

  /**
   * Triggers a realistic concussive ear-ducking low-pass sweep on the master bus
   * when an explosion detonates close to the player (smooth recovery back to 20kHz).
   */
  public triggerExplosionConcussion(intensity: number): void {
    if (!this.enabled || !this.ctx || !this.concussionFilter) return;
    const k = Math.max(0.15, Math.min(1, intensity));
    try {
      const now = this.ctx.currentTime;
      const f = this.concussionFilter.frequency;
      const dipHz = Math.max(680, 3200 - k * 2350);
      const recoverSec = 0.65 + k * 1.15;
      f.cancelScheduledValues(now);
      f.setValueAtTime(Math.min(f.value, 18000), now);
      f.exponentialRampToValueAtTime(dipHz, now + 0.045);
      f.exponentialRampToValueAtTime(20000, now + recoverSec);
    } catch {
      // ignore audio lock
    }
  }

  /**
   * High-definition tactical headshot acoustic confirmation:
   * metallic ballistic helmet dink + crisp upper harmonic + tight low chest punch.
   */
  public playHeadshotConfirm(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      if (!c || !dest) return;
      const t = c.currentTime;

      const dink1 = c.createOscillator();
      const g1 = c.createGain();
      dink1.type = 'triangle';
      dink1.frequency.setValueAtTime(2420, t);
      dink1.frequency.exponentialRampToValueAtTime(1680, t + 0.075);
      g1.gain.setValueAtTime(0.16, t);
      g1.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      dink1.connect(g1);
      g1.connect(dest);
      dink1.start(t);
      dink1.stop(t + 0.09);

      const dink2 = c.createOscillator();
      const g2 = c.createGain();
      dink2.type = 'sine';
      dink2.frequency.setValueAtTime(3620, t + 0.014);
      dink2.frequency.exponentialRampToValueAtTime(2890, t + 0.095);
      g2.gain.setValueAtTime(0.11, t + 0.014);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      dink2.connect(g2);
      g2.connect(dest);
      dink2.start(t + 0.014);
      dink2.stop(t + 0.115);

      const punch = c.createOscillator();
      const gp = c.createGain();
      punch.type = 'sine';
      punch.frequency.setValueAtTime(175, t);
      punch.frequency.exponentialRampToValueAtTime(52, t + 0.065);
      gp.gain.setValueAtTime(0.18, t);
      gp.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      punch.connect(gp);
      gp.connect(dest);
      punch.start(t);
      punch.stop(t + 0.075);
    } catch {
      // ignore
    }
  }

  public dispose(): void {
    this.setLobbyMusic(false);
    if (this.customMusicEl) {
      try {
        this.customMusicEl.pause();
        this.customMusicEl.src = '';
      } catch {
        // ignore
      }
      this.customMusicEl = null;
    }
    if (this.customMusicUrl && this.customMusicUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(this.customMusicUrl);
      } catch {
        // ignore
      }
      this.customMusicUrl = null;
    }
    this.setAmbience(false);
    this.updateSkydiveWind(false, 0, false);
    this.updateVehicleEngine(null);
    this.clearNearbyVehicles();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.concussionFilter = null;
    }
  }
}
