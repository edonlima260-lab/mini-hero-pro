export type FootstepSurface = 'grass' | 'road' | 'wood' | 'water' | 'sand';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicGain: GainNode | null = null;
  private ambSrc: AudioBufferSourceNode | null = null;
  private ambLfo: OscillatorNode | null = null;
  private ambTimer: number | null = null;
  private engState: {
    o1: OscillatorNode;
    o2: OscillatorNode;
    o3: OscillatorNode;
    n: AudioBufferSourceNode | null;
    lfo: OscillatorNode | null;
    g: GainNode;
    f: BiquadFilterNode;
    ng: GainNode | null;
    turboOsc: OscillatorNode | null;
    turboGain: GainNode | null;
    kind: number;
    lastGear: number;
    lastPopAt: number;
  } | null = null;

  public enabled = true;
  public musicEnabled = true;

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.ctx) {
        this.ctx = new Ctx();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.002;
        comp.release.value = 0.14;
        const mg = this.ctx.createGain();
        mg.gain.value = 0.92;
        comp.connect(mg);
        mg.connect(this.ctx.destination);
        this.masterComp = comp;
        this.masterGain = mg;
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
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

  private getNoiseBuffer(): AudioBuffer | null {
    const c = this.getCtx();
    if (!c) return null;
    if (!this.noiseBuf) {
      this.noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.8), c.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.82 * b0 + 0.18 * w;
        data[i] = w * 0.72 + b0 * 0.28;
      }
    }
    return this.noiseBuf;
  }

  public tone(freq: number, dur: number, type: OscillatorType, vol: number): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      if (!c || !dest) return;
      const o = c.createOscillator();
      const g = c.createGain();
      const now = c.currentTime;
      o.type = type;
      o.frequency.setValueAtTime(freq, now);
      o.frequency.exponentialRampToValueAtTime(Math.max(22, freq * 0.35), now + dur);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      o.connect(g);
      g.connect(dest);
      o.start(now);
      o.stop(now + dur + 0.02);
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
        curve[i] = ((Math.PI + 4.4) * x) / (Math.PI + 4.4 * Math.abs(x));
      }
      this.shaperCurve = curve;
    }
    return this.shaperCurve;
  }

  public gunshot(
    weaponIndex: number,
    silenced: boolean,
    volumeScale = 1,
    pan = 0,
    distMeters = 0,
  ): void {
    if (!this.enabled) return;
    // [crackHz, crackDur, punchHz, blastHz, blastDur, subStartHz, subDur, vol, tailDur, mechDelayMs, mechHz]
    const profiles: [number, number, number, number, number, number, number, number, number, number, number][] = [
      [5800, 0.042, 480, 1980, 0.14, 175, 0.055, 0.76, 0.28, 40, 2450],  // 0 M4A1
      [6100, 0.038, 510, 2120, 0.13, 168, 0.050, 0.74, 0.25, 36, 2580],  // 1 XM8
      [4550, 0.056, 360, 1480, 0.18, 145, 0.075, 0.88, 0.34, 50, 1920],  // 2 AK-47
      [6600, 0.028, 580, 2650, 0.085, 205, 0.042, 0.62, 0.15, 26, 2950], // 3 MP5
      [4900, 0.060, 410, 1680, 0.20, 158, 0.082, 0.92, 0.36, 84, 1620],  // 4 Desert Eagle
      [2950, 0.082, 230, 920, 0.30, 108, 0.125, 1.06, 0.50, 375, 720],   // 5 M1887
      [3900, 0.092, 260, 1220, 0.40, 92, 0.155, 1.14, 0.72, 610, 1040],  // 6 AWM
      [5400, 0.046, 440, 1780, 0.14, 162, 0.058, 0.78, 0.27, 44, 2260],  // 7 SCAR-L
      [4250, 0.058, 340, 1380, 0.17, 136, 0.072, 0.90, 0.34, 48, 2010],  // 8 Groza
      [7100, 0.022, 620, 2980, 0.062, 220, 0.036, 0.54, 0.12, 22, 3150], // 9 Vector
      [3250, 0.070, 255, 1040, 0.25, 114, 0.110, 1.00, 0.42, 185, 820],  // 10 SPAS-12
      [3550, 0.098, 210, 1010, 0.45, 82, 0.175, 1.18, 0.80, 690, 910],   // 11 M82B
      [4750, 0.064, 395, 1620, 0.21, 152, 0.086, 0.94, 0.38, 110, 1780], // 12 Revólver .357
      [6350, 0.032, 540, 2420, 0.10, 192, 0.048, 0.68, 0.18, 30, 2740],  // 13 UMP-45
      [2780, 0.090, 215, 860, 0.34, 98, 0.140, 1.10, 0.56, 260, 680],    // 14 Cano Duplo
      [4050, 0.086, 280, 1280, 0.38, 96, 0.145, 1.10, 0.66, 560, 1090],  // 15 M24 Madeira
      [6050, 0.036, 495, 2180, 0.12, 174, 0.052, 0.75, 0.24, 34, 2620],  // 16 FAMAS
      [4680, 0.054, 380, 1540, 0.17, 150, 0.070, 0.86, 0.31, 46, 2020],  // 17 AKS-74U
    ];

    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      const q = profiles[weaponIndex] || profiles[0];
      const v = Math.min(1.24, volumeScale * q[7] * (silenced ? 0.36 : 1));
      const pitchJitter = 0.955 + Math.random() * 0.09;

      const shaper = c.createWaveShaper();
      shaper.curve = this.getSaturationCurve();
      shaper.oversample = '2x';
      const masterOut = c.createGain();
      masterOut.gain.value = v;

      // 3D Spatial Stereo Panning + Atmospheric Air-Absorption Low-Pass Filter
      let spatialTail: AudioNode = masterOut;
      if (distMeters > 8) {
        const airLpf = c.createBiquadFilter();
        airLpf.type = 'lowpass';
        const distNorm = Math.min(1, (distMeters - 8) / 132);
        airLpf.frequency.value = Math.max(1350, 16500 * Math.pow(0.085, distNorm));
        airLpf.Q.value = 0.65;
        spatialTail.connect(airLpf);
        spatialTail = airLpf;
      }
      if (Math.abs(pan) > 0.02 && typeof c.createStereoPanner === 'function') {
        const panner = c.createStereoPanner();
        panner.pan.value = Math.max(-0.95, Math.min(0.95, pan));
        spatialTail.connect(panner);
        panner.connect(dest);
      } else {
        spatialTail.connect(dest);
      }
      shaper.connect(masterOut);

      // 1. Firing-pin transient + supersonic air-split crack
      const crackSrc = c.createBufferSource();
      crackSrc.buffer = buf;
      crackSrc.playbackRate.value = pitchJitter * (silenced ? 0.88 : 1.08);
      const crackFilter = c.createBiquadFilter();
      crackFilter.type = silenced ? 'bandpass' : 'highpass';
      crackFilter.Q.value = silenced ? 2.4 : 0.8;
      crackFilter.frequency.setValueAtTime(q[0] * (silenced ? 0.34 : 0.72) * pitchJitter, t);
      crackFilter.frequency.exponentialRampToValueAtTime(silenced ? 540 : 1120, t + q[1]);
      const crackGain = c.createGain();
      crackGain.gain.setValueAtTime(silenced ? 0.48 : 1.0, t);
      crackGain.gain.exponentialRampToValueAtTime(0.001, t + q[1] * (silenced ? 0.55 : 0.95));
      crackSrc.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(shaper);
      crackSrc.start(t);
      crackSrc.stop(t + q[1] + 0.03);

      // 2. High-pressure chamber punch (throaty mid-band bark)
      const punchSrc = c.createBufferSource();
      punchSrc.buffer = buf;
      punchSrc.playbackRate.value = pitchJitter * 0.91;
      const punchFlt = c.createBiquadFilter();
      punchFlt.type = 'bandpass';
      punchFlt.Q.value = 1.15;
      punchFlt.frequency.setValueAtTime(q[2] * (silenced ? 0.65 : 1.2) * pitchJitter, t);
      punchFlt.frequency.exponentialRampToValueAtTime(115, t + q[4] * 0.65);
      const punchGain = c.createGain();
      punchGain.gain.setValueAtTime(silenced ? 0.34 : 0.94, t);
      punchGain.gain.exponentialRampToValueAtTime(0.001, t + q[4] * 0.68);
      punchSrc.connect(punchFlt);
      punchFlt.connect(punchGain);
      punchGain.connect(shaper);
      punchSrc.start(t);
      punchSrc.stop(t + q[4] + 0.03);

      // 3. Expanding propellant wave (warm low-pass roar)
      const blastSrc = c.createBufferSource();
      blastSrc.buffer = buf;
      blastSrc.playbackRate.value = pitchJitter * 0.86;
      const blastFilter = c.createBiquadFilter();
      blastFilter.type = 'lowpass';
      blastFilter.Q.value = 1.05;
      blastFilter.frequency.setValueAtTime(q[3] * (silenced ? 0.24 : 1.42), t);
      blastFilter.frequency.exponentialRampToValueAtTime(silenced ? 150 : 128, t + q[8]);
      const blastGain = c.createGain();
      blastGain.gain.setValueAtTime(silenced ? 0.18 : 0.86, t);
      blastGain.gain.exponentialRampToValueAtTime(0.001, t + (silenced ? q[4] * 0.5 : q[8]));
      blastSrc.connect(blastFilter);
      blastFilter.connect(blastGain);
      blastGain.connect(shaper);
      blastSrc.start(t);
      blastSrc.stop(t + q[8] + 0.06);

      // 4. Short sub-bass chest recoil kick (rapid decay, non-tonal)
      const subOsc = c.createOscillator();
      const subGain = c.createGain();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(q[5] * (silenced ? 0.62 : 1.0) * pitchJitter, t);
      subOsc.frequency.exponentialRampToValueAtTime(36, t + q[6]);
      subGain.gain.setValueAtTime(silenced ? 0.18 : 0.72, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + q[6]);
      subOsc.connect(subGain);
      subGain.connect(shaper);
      subOsc.start(t);
      subOsc.stop(t + q[6] + 0.02);

      // 5. Dual-tap terrain & structure acoustic reflection tail
      if (!silenced && volumeScale > 0.22 && q[8] >= 0.14) {
        const echoDelay = 0.048;
        const tailSrc = c.createBufferSource();
        tailSrc.buffer = buf;
        tailSrc.playbackRate.value = 0.78;
        const tailFilter = c.createBiquadFilter();
        tailFilter.type = 'bandpass';
        tailFilter.Q.value = 0.75;
        tailFilter.frequency.setValueAtTime(Math.min(1250, q[3] * 0.62), t + echoDelay);
        tailFilter.frequency.exponentialRampToValueAtTime(175, t + echoDelay + q[8] * 1.4);
        const tailGain = c.createGain();
        tailGain.gain.setValueAtTime(0.001, t);
        tailGain.gain.linearRampToValueAtTime(0.26 * v, t + echoDelay + 0.015);
        tailGain.gain.exponentialRampToValueAtTime(0.001, t + echoDelay + q[8] * 1.45);
        tailSrc.connect(tailFilter);
        tailFilter.connect(tailGain);
        tailGain.connect(dest);
        tailSrc.start(t + echoDelay);
        tailSrc.stop(t + echoDelay + q[8] * 1.5);
      }

      // 6. Metallic bolt cycle clack & brass shell ring (filtered noise burst)
      if (q[9] > 0 && volumeScale > 0.34) {
        const mTime = t + q[9] / 1000;
        const boltSrc = c.createBufferSource();
        boltSrc.buffer = buf;
        boltSrc.playbackRate.value = 1.35 * pitchJitter;
        const boltFlt = c.createBiquadFilter();
        boltFlt.type = 'bandpass';
        boltFlt.Q.value = 4.2;
        boltFlt.frequency.setValueAtTime(q[10] * pitchJitter, mTime);
        boltFlt.frequency.exponentialRampToValueAtTime(q[10] * 0.58, mTime + 0.036);
        const boltGain = c.createGain();
        boltGain.gain.setValueAtTime(0.11 * volumeScale, mTime);
        boltGain.gain.exponentialRampToValueAtTime(0.001, mTime + 0.042);
        boltSrc.connect(boltFlt);
        boltFlt.connect(boltGain);
        boltGain.connect(dest);
        boltSrc.start(mTime);
        boltSrc.stop(mTime + 0.05);
      }
    } catch {
      // ignore audio lock
    }
  }

  public playVehicleExit(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      // Latch release + heavy door thud
      this.tone(360, 0.045, 'triangle', 0.11);
      const src = c.createBufferSource();
      src.buffer = buf;
      const flt = c.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 340;
      const g = c.createGain();
      g.gain.setValueAtTime(0.24, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      src.connect(flt);
      flt.connect(g);
      g.connect(dest);
      src.start(t + 0.05);
      src.stop(t + 0.2);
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

  public playFootstep(
    sprintOrOpts:
      | boolean
      | { sprint?: boolean; crouch?: boolean; surface?: FootstepSurface; volume?: number } = false,
  ): void {
    if (!this.enabled) return;
    const opts = typeof sprintOrOpts === 'boolean' ? { sprint: sprintOrOpts } : sprintOrOpts;
    const sprint = Boolean(opts.sprint);
    const crouch = Boolean(opts.crouch);
    const surface: FootstepSurface = opts.surface || 'grass';
    const volScale = Math.max(0.08, Math.min(1.25, opts.volume ?? 1));

    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      const jitter = 0.88 + Math.random() * 0.24;
      const speedMult = crouch ? 0.44 : sprint ? 1.38 : 0.90;
      const masterVol = speedMult * volScale;
      const offset = (Math.random() * 0.35);

      // 1. Physical heel-weight impact (filtered low-end noise thud — zero sine beep)
      const heelSrc = c.createBufferSource();
      heelSrc.buffer = buf;
      heelSrc.playbackRate.value = 0.74 * jitter;
      const heelFlt = c.createBiquadFilter();
      heelFlt.type = surface === 'wood' ? 'bandpass' : 'lowpass';
      heelFlt.Q.value = surface === 'wood' ? 2.4 : 1.1;
      const heelHz =
        surface === 'road'
          ? 210
          : surface === 'wood'
            ? 240
            : surface === 'water'
              ? 165
              : surface === 'sand'
                ? 140
                : 155;
      heelFlt.frequency.setValueAtTime(heelHz * jitter * (sprint ? 1.15 : 0.96), t);
      heelFlt.frequency.exponentialRampToValueAtTime(52, t + 0.052);
      const heelGain = c.createGain();
      heelGain.gain.setValueAtTime(
        (surface === 'road' || surface === 'wood' ? 0.34 : 0.24) * masterVol,
        t,
      );
      heelGain.gain.exponentialRampToValueAtTime(0.001, t + 0.058);
      heelSrc.connect(heelFlt);
      heelFlt.connect(heelGain);
      heelGain.connect(dest);
      heelSrc.start(t, offset, 0.075);

      // 2. Heel-to-toe surface contact texture (offset +16ms for natural stride weight roll)
      const toeTime = t + (sprint ? 0.014 : 0.022);
      const gritSrc = c.createBufferSource();
      gritSrc.buffer = buf;
      gritSrc.playbackRate.value = jitter * (sprint ? 1.12 : 0.96);
      const gritFlt = c.createBiquadFilter();
      const gritGain = c.createGain();

      if (surface === 'water') {
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 1.4;
        gritFlt.frequency.setValueAtTime(1650 * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(360, toeTime + 0.17);
        gritGain.gain.setValueAtTime(0.02 * masterVol, toeTime);
        gritGain.gain.linearRampToValueAtTime(0.22 * masterVol, toeTime + 0.022);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.19);
      } else if (surface === 'road') {
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 1.2;
        gritFlt.frequency.setValueAtTime(1750 * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(680, toeTime + 0.048);
        gritGain.gain.setValueAtTime(0.18 * masterVol, toeTime);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.056);
      } else if (surface === 'wood') {
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 3.1;
        gritFlt.frequency.setValueAtTime(420 * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(220, toeTime + 0.075);
        gritGain.gain.setValueAtTime(0.24 * masterVol, toeTime);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.085);
      } else if (surface === 'sand') {
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 0.8;
        gritFlt.frequency.setValueAtTime(2550 * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(980, toeTime + 0.115);
        gritGain.gain.setValueAtTime(0.19 * masterVol, toeTime);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.125);
      } else {
        // Real grass & dry leaf/twig brush
        gritFlt.type = 'bandpass';
        gritFlt.Q.value = 0.9;
        gritFlt.frequency.setValueAtTime((sprint ? 1950 : 1420) * jitter, toeTime);
        gritFlt.frequency.exponentialRampToValueAtTime(540, toeTime + 0.105);
        gritGain.gain.setValueAtTime(0.16 * masterVol, toeTime);
        gritGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.115);

        // Crisp high-frequency dry-blade crinkle
        const twigSrc = c.createBufferSource();
        twigSrc.buffer = buf;
        twigSrc.playbackRate.value = 1.45 * jitter;
        const twigFlt = c.createBiquadFilter();
        twigFlt.type = 'highpass';
        twigFlt.frequency.value = 3100;
        const twigGain = c.createGain();
        twigGain.gain.setValueAtTime(0.055 * masterVol, toeTime);
        twigGain.gain.exponentialRampToValueAtTime(0.001, toeTime + 0.048);
        twigSrc.connect(twigFlt);
        twigFlt.connect(twigGain);
        twigGain.connect(dest);
        twigSrc.start(toeTime, (offset + 0.17) % 0.4, 0.06);
      }

      gritSrc.connect(gritFlt);
      gritFlt.connect(gritGain);
      gritGain.connect(dest);
      gritSrc.start(toeTime, (offset + 0.09) % 0.4, 0.21);

      // 3. Tactical fabric / equipment swing rustle during sprint
      if (sprint && !crouch && volScale > 0.45) {
        const gearSrc = c.createBufferSource();
        gearSrc.buffer = buf;
        gearSrc.playbackRate.value = 1.2 * jitter;
        const gearFlt = c.createBiquadFilter();
        gearFlt.type = 'bandpass';
        gearFlt.Q.value = 1.1;
        gearFlt.frequency.value = 2750;
        const gearGain = c.createGain();
        gearGain.gain.setValueAtTime(0.042 * volScale, t + 0.02);
        gearGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        gearSrc.connect(gearFlt);
        gearFlt.connect(gearGain);
        gearGain.connect(dest);
        gearSrc.start(t + 0.02, (offset + 0.25) % 0.4, 0.11);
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

  public playReload(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) {
        this.tone(520, 0.045, 'triangle', 0.09);
        return;
      }
      const now = c.currentTime;
      const clickAt = (offset: number, freq: number, q: number, dur: number, gain: number, rate = 1.2) => {
        const src = c.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;
        const flt = c.createBiquadFilter();
        flt.type = 'bandpass';
        flt.Q.value = q;
        flt.frequency.setValueAtTime(freq, now + offset);
        const g = c.createGain();
        g.gain.setValueAtTime(gain, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
        src.connect(flt);
        flt.connect(g);
        g.connect(dest);
        src.start(now + offset, (offset * 0.7) % 0.35, dur + 0.02);
      };
      // Stage 1: Mag release latch & slide-out
      clickAt(0.0, 2600, 4.2, 0.045, 0.24, 1.45);
      clickAt(0.055, 1150, 2.0, 0.085, 0.16, 1.0);
      // Stage 2: Fresh magazine seated firmly
      clickAt(0.28, 720, 1.6, 0.09, 0.26, 0.88);
      clickAt(0.32, 2250, 3.8, 0.05, 0.22, 1.38);
      // Stage 3: Metallic bolt pull & release clack
      clickAt(0.52, 1950, 3.2, 0.075, 0.23, 1.28);
      clickAt(0.61, 3200, 4.6, 0.06, 0.28, 1.55);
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
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      const v = Math.min(1.25, Math.max(0.15, vol));

      let outNode: AudioNode = dest;
      if (Math.abs(pan) > 0.02 && typeof c.createStereoPanner === 'function') {
        const panner = c.createStereoPanner();
        panner.pan.value = Math.max(-0.95, Math.min(0.95, pan));
        panner.connect(dest);
        outNode = panner;
      }
      if (distMeters > 14) {
        const air = c.createBiquadFilter();
        air.type = 'lowpass';
        air.frequency.value = Math.max(950, 9000 * Math.pow(0.12, Math.min(1, (distMeters - 14) / 140)));
        air.connect(outNode);
        outNode = air;
      }

      // Layer 1: Sub-bass detonation shockwave
      const sub = c.createOscillator();
      const subG = c.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(125, t);
      sub.frequency.exponentialRampToValueAtTime(24, t + 0.55);
      subG.gain.setValueAtTime(0.85 * v, t);
      subG.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
      sub.connect(subG);
      subG.connect(outNode);
      sub.start(t);
      sub.stop(t + 0.65);

      // Layer 2: Ballistic pressure blast
      const n = c.createBufferSource();
      const f = c.createBiquadFilter();
      const g = c.createGain();
      n.buffer = buf;
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1750, t);
      f.frequency.exponentialRampToValueAtTime(95, t + 0.78);
      g.gain.setValueAtTime(0.92 * v, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
      n.connect(f);
      f.connect(g);
      g.connect(outNode);
      n.start(t);
      n.stop(t + 0.79);

      // Layer 3: Shrapnel / debris crackle
      const deb = c.createBufferSource();
      const df = c.createBiquadFilter();
      const dg = c.createGain();
      deb.buffer = buf;
      df.type = 'bandpass';
      df.Q.value = 1.6;
      df.frequency.setValueAtTime(2800, t + 0.04);
      df.frequency.exponentialRampToValueAtTime(420, t + 0.52);
      dg.gain.setValueAtTime(0.32 * v, t + 0.04);
      dg.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      deb.connect(df);
      df.connect(dg);
      dg.connect(outNode);
      deb.start(t + 0.04);
      deb.stop(t + 0.58);
    } catch {
      // ignore
    }
  }

  public playBulletWhiz(pan = 0, intensity = 0.75): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      const vol = Math.min(0.42, Math.max(0.08, intensity * 0.34));

      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 1.45 + Math.random() * 0.25;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.6;
      // Supersonic Doppler pitch drop across the ear
      bp.frequency.setValueAtTime(4800, t);
      bp.frequency.exponentialRampToValueAtTime(820, t + 0.14);
      const g = c.createGain();
      g.gain.setValueAtTime(0.01, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.022);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

      src.connect(bp);
      bp.connect(g);
      if (typeof c.createStereoPanner === 'function') {
        const p = c.createStereoPanner();
        p.pan.value = Math.max(-0.95, Math.min(0.95, pan));
        g.connect(p);
        p.connect(dest);
      } else {
        g.connect(dest);
      }
      src.start(t, Math.random() * 0.3, 0.17);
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

  public hitMarker(headshot: boolean): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (c && dest && buf) {
        const t = c.currentTime;
        const src = c.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = headshot ? 1.75 : 1.18;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = headshot ? 3.2 : 1.8;
        bp.frequency.setValueAtTime(headshot ? 3100 : 1450, t);
        const g = c.createGain();
        g.gain.setValueAtTime(headshot ? 0.3 : 0.16, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + (headshot ? 0.085 : 0.055));
        src.connect(bp);
        bp.connect(g);
        g.connect(dest);
        src.start(t, 0, 0.095);
      }
    } catch {
      // ignore
    }
    this.tone(headshot ? 1640 : 940, 0.052, 'triangle', headshot ? 0.14 : 0.08);
    if (headshot) {
      setTimeout(() => this.tone(2420, 0.048, 'sine', 0.11), 22);
    }
  }

  public playPassPurchaseChime(): void {
    if (!this.enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((hz, idx) => {
      setTimeout(() => this.tone(hz, 0.22, idx === 3 ? 'sine' : 'triangle', 0.13), idx * 75);
    });
  }

  public playVehicleStart(kind: number): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      if (!c || !dest) return;
      const t = c.currentTime;
      const osc = c.createOscillator();
      const flt = c.createBiquadFilter();
      const g = c.createGain();
      osc.type = kind === 0 ? 'sawtooth' : 'sawtooth';
      flt.type = 'lowpass';
      if (kind === 0) {
        // Sport motorcycle starter crank + crisp throttle blip
        osc.frequency.setValueAtTime(75, t);
        osc.frequency.exponentialRampToValueAtTime(220, t + 0.18);
        osc.frequency.exponentialRampToValueAtTime(92, t + 0.42);
        flt.frequency.setValueAtTime(980, t);
      } else if (kind === 1) {
        // Armored V8 ignition bark
        osc.frequency.setValueAtTime(34, t);
        osc.frequency.exponentialRampToValueAtTime(118, t + 0.22);
        osc.frequency.exponentialRampToValueAtTime(48, t + 0.55);
        flt.frequency.setValueAtTime(520, t);
      } else {
        // Helicopter turbine spool
        osc.frequency.setValueAtTime(120, t);
        osc.frequency.exponentialRampToValueAtTime(420, t + 0.65);
        flt.frequency.setValueAtTime(1200, t);
      }
      g.gain.setValueAtTime(0.01, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      osc.connect(flt);
      flt.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.64);
    } catch {
      // ignore
    }
  }

  public playVehicleGearShift(isMoto: boolean): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
      // Exhaust pop / blow-off valve chirp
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
      g.connect(dest);
      src.start(t, Math.random() * 0.25, 0.13);

      // Sub exhaust thump
      this.tone(isMoto ? 130 : 78, 0.075, 'triangle', isMoto ? 0.12 : 0.15);
    } catch {
      // ignore
    }
  }

  public playVehicleHorn(kind: number): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      if (!c || !dest) return;
      const t = c.currentTime;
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
        g.gain.linearRampToValueAtTime(0.11, t + 0.02);
        g.gain.setValueAtTime(0.11, t + 0.24);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.31);
        o.connect(flt);
        flt.connect(g);
        g.connect(dest);
        o.start(t);
        o.stop(t + 0.33);
      });
    } catch {
      // ignore
    }
  }

  public playNitroBoost(): void {
    if (!this.enabled) return;
    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const t = c.currentTime;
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
      g.connect(dest);
      src.start(t, 0, 0.56);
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

  public uiClick(): void {
    this.tone(860, 0.032, 'triangle', 0.045);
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

  public setLobbyMusic(on: boolean): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicGain) {
      try {
        this.musicGain.disconnect();
      } catch {
        // ignore
      }
      this.musicGain = null;
    }
    if (!on || !this.musicEnabled || !this.enabled) return;

    try {
      const c = this.getCtx();
      const dest = this.getDest();
      if (!c || !dest) return;
      const master = c.createGain();
      master.gain.value = 0.045;
      master.connect(dest);
      this.musicGain = master;

      const chords = [
        [57, 60, 64],
        [53, 57, 60],
        [48, 52, 55],
        [55, 59, 62],
      ];
      let step = 0;

      const playBar = () => {
        if (!this.musicGain || !this.enabled || !this.musicEnabled) return;
        const t = c.currentTime;
        const ch = chords[step++ % chords.length];
        ch.forEach((m, i) => {
          const o = c.createOscillator();
          const e = c.createGain();
          o.type = 'triangle';
          o.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
          e.gain.setValueAtTime(0, t);
          e.gain.linearRampToValueAtTime(0.45, t + 0.4);
          e.gain.linearRampToValueAtTime(0, t + 3.5);
          o.connect(e);
          e.connect(master);
          o.start(t);
          o.stop(t + 3.6);

          const o2 = c.createOscillator();
          const e2 = c.createGain();
          o2.type = 'sine';
          o2.frequency.value = 440 * Math.pow(2, (m + 12 - 69) / 12);
          for (let j = 0; j < 4; j++) {
            e2.gain.setValueAtTime(0, t + j * 0.9);
            e2.gain.linearRampToValueAtTime(0.3, t + j * 0.9 + 0.05);
            e2.gain.linearRampToValueAtTime(0, t + j * 0.9 + 0.8);
          }
          o2.connect(e2);
          e2.connect(master);
          o2.start(t + i * 0.3);
          o2.stop(t + 3.6);
        });
      };

      playBar();
      this.musicTimer = window.setInterval(playBar, 3600);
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

      // Occasional natural two-note distant tropical island bird calls
      this.ambTimer = window.setInterval(() => {
        if (!this.enabled || Math.random() >= 0.42) return;
        const base = 1850 + Math.random() * 1150;
        this.tone(base, 0.055, 'sine', 0.013);
        setTimeout(() => {
          if (this.enabled) this.tone(base * (1.14 + Math.random() * 0.18), 0.075, 'sine', 0.011);
        }, 75 + Math.floor(Math.random() * 45));
      }, 3800);
    } catch {
      // ignore
    }
  }

  public updateVehicleEngine(
    vehicle: { car: number; sp: number; m: number; y: number; boost?: boolean; gear?: number; rpmPct?: number } | null
  ): void {
    if (!this.enabled || !vehicle || (this.engState && this.engState.kind !== vehicle.car)) {
      if (this.engState) {
        [
          this.engState.o1,
          this.engState.o2,
          this.engState.o3,
          this.engState.n,
          this.engState.lfo,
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
      const dest = this.getDest();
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
        // Moto: aggressive 4-stroke inline-4 / sport exhaust harmonics
        // Car: deep armored V8 dual-bank rumble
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

        let n: AudioBufferSourceNode | null = null;
        let ng: GainNode | null = null;
        let lfo: OscillatorNode | null = null;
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
          }
        }

        // Turbocharger spool whine oscillator (Car & Moto boost)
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
          g,
          f,
          turboOsc,
          turboGain,
          kind: vehicle.car,
          lastGear: 1,
          lastPopAt: 0,
        };
      }

      const ratio = Math.min(1.25, Math.abs(vehicle.sp || 0) / Math.max(10, vehicle.m || 30));
      const now = c.currentTime;
      const boosting = Boolean(vehicle.boost);

      if (this.engState.kind === 2) {
        const altRatio = Math.min(1, Math.max(0, (vehicle.y || 0) / 36));
        this.engState.o1.frequency.setTargetAtTime(48 + altRatio * 14, now, 0.05);
        this.engState.o2.frequency.setTargetAtTime(96 + altRatio * 28, now, 0.05);
        this.engState.o3.frequency.setTargetAtTime(32 + altRatio * 9, now, 0.05);
        this.engState.f.frequency.setTargetAtTime(420 + ratio * 460, now, 0.06);
        this.engState.g.gain.setTargetAtTime(0.08 + 0.07 * altRatio + ratio * 0.04, now, 0.05);
      } else if (this.engState.kind === 0) {
        // Real 4-stroke 1000cc Sportbike engine (6-speed gear curve + screaming top-end + exhaust pop)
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
        // Real Armored V8 Car / SUV engine (5-speed shift + throaty dual-bank rumble + turbo whistle + tire hum)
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
        this.engState.o2.frequency.setTargetAtTime(baseHz * 1.5, now, 0.04); // V8 firing-order fifth
        this.engState.o3.frequency.setTargetAtTime(baseHz * 0.5, now, 0.04); // Deep exhaust sub
        this.engState.f.frequency.setTargetAtTime(240 + rpmNorm * 960 + (boosting ? 420 : 0), now, 0.05);
        this.engState.g.gain.setTargetAtTime(0.062 + rpmNorm * 0.085 + (boosting ? 0.025 : 0), now, 0.05);
        if (this.engState.ng) {
          // Tire-on-asphalt & engine intake air rush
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

  public dispose(): void {
    this.setLobbyMusic(false);
    this.setAmbience(false);
    this.updateVehicleEngine(null);
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
