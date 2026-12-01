export type FootstepSurface = 'grass' | 'road' | 'wood' | 'water' | 'sand';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private echoInput: GainNode | null = null;
  private echoConvolver: ConvolverNode | null = null;
  private lastDistantEchoAt = 0;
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

  private buildOutdoorEchoIR(c: AudioContext): AudioBuffer {
    // 2.35s stereo outdoor island/hills/buildings impulse response with discrete slapback reflections + air-absorbed valley tail
    const dur = 2.35;
    const sr = c.sampleRate;
    const len = Math.floor(sr * dur);
    const ir = c.createBuffer(2, len, sr);
    const chL = ir.getChannelData(0);
    const chR = ir.getChannelData(1);

    // Discrete early acoustic reflections off nearby houses, hills, and giant towers (stereo decorrelated)
    const taps: [number, number, number][] = [
      [0.052, 0.54, 0.42],
      [0.089, 0.36, 0.50],
      [0.148, 0.44, 0.34],
      [0.218, 0.28, 0.38],
      [0.315, 0.31, 0.24],
      [0.445, 0.20, 0.26],
      [0.610, 0.16, 0.14],
      [0.820, 0.10, 0.12],
    ];
    for (let ti = 0; ti < taps.length; ti++) {
      const [sec, gainL, gainR] = taps[ti];
      const baseIdx = Math.floor(sec * sr);
      const spread = Math.floor(0.016 * sr);
      for (let k = 0; k < spread && baseIdx + k < len; k++) {
        const env = Math.sin((k / spread) * Math.PI) * Math.exp(-k / (spread * 0.45));
        const nL = (Math.random() * 2 - 1) * env;
        const nR = (Math.random() * 2 - 1) * env;
        chL[baseIdx + k] += nL * gainL;
        chR[baseIdx + k] += nR * gainR;
      }
    }

    // Progressive low-pass damped outdoor diffuse reverb tail (air absorbs highs over distance)
    let lpL = 0;
    let lpR = 0;
    const tailStart = Math.floor(0.038 * sr);
    for (let i = tailStart; i < len; i++) {
      const tSec = i / sr;
      const decay = Math.exp(-tSec * 2.15) * 0.42;
      // Progressive lowpass coefficient: bright early, warm distant rolling boom late
      const coeff = Math.max(0.035, 0.38 * Math.exp(-tSec * 1.6));
      const wL = Math.random() * 2 - 1;
      const wR = Math.random() * 2 - 1;
      lpL += (wL - lpL) * coeff;
      lpR += (wR - lpR) * coeff;
      chL[i] += lpL * decay;
      chR[i] += lpR * decay;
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
        this.ctx = new Ctx();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -13;
        comp.knee.value = 16;
        comp.ratio.value = 6.5;
        comp.attack.value = 0.0015;
        comp.release.value = 0.14;
        const mg = this.ctx.createGain();
        mg.gain.value = 0.94;
        comp.connect(mg);
        mg.connect(this.ctx.destination);
        this.masterComp = comp;
        this.masterGain = mg;

        // Shared outdoor valley/urban echo convolver bus (zero per-shot convolver overhead)
        const echoIn = this.ctx.createGain();
        echoIn.gain.value = 1.0;
        const echoHpf = this.ctx.createBiquadFilter();
        echoHpf.type = 'highpass';
        echoHpf.frequency.value = 95;
        const echoLpf = this.ctx.createBiquadFilter();
        echoLpf.type = 'lowpass';
        echoLpf.frequency.value = 3400;
        const conv = this.ctx.createConvolver();
        conv.buffer = this.buildOutdoorEchoIR(this.ctx);
        const echoOut = this.ctx.createGain();
        echoOut.gain.value = 0.78;
        echoIn.connect(echoHpf);
        echoHpf.connect(echoLpf);
        echoLpf.connect(conv);
        conv.connect(echoOut);
        echoOut.connect(comp);
        this.echoInput = echoIn;
        this.echoConvolver = conv;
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

    // Far shots lose stereo pinpoint accuracy due to terrain/foliage scattering
    const blurredPan =
      pan * (1 - distBlur * 0.66) + (distBlur > 0.08 ? (Math.random() - 0.5) * distBlur * 0.22 : 0);

    let outNode: AudioNode = dest;
    if (Math.abs(blurredPan) > 0.015 && typeof c.createStereoPanner === 'function') {
      const panner = c.createStereoPanner();
      panner.pan.value = Math.max(-0.95, Math.min(0.95, blurredPan));
      panner.connect(dest);
      outNode = panner;
    }

    let head: AudioNode = outNode;
    if (distNorm > 0.01) {
      // Stage 2 Low-Pass (steep 24dB/oct air absorption combined with Stage 1 — makes distant fire truly muffled)
      const airLpf2 = c.createBiquadFilter();
      airLpf2.type = 'lowpass';
      airLpf2.Q.value = 0.58;
      // 17.5 kHz close -> ~520 Hz at 250m
      const cutoffHz = Math.max(460, 17500 * Math.pow(0.028, Math.pow(distNorm, 0.88)));
      airLpf2.frequency.value = cutoffHz * 1.18;
      airLpf2.connect(head);
      head = airLpf2;

      // Stage 1 Low-Pass (primary atmospheric high-frequency roll-off)
      const airLpf1 = c.createBiquadFilter();
      airLpf1.type = 'lowpass';
      airLpf1.Q.value = 0.72;
      airLpf1.frequency.value = cutoffHz;
      airLpf1.connect(head);
      head = airLpf1;

      // Subtle low-end proximity thinning for far shots (>60m) so distant fights sit naturally in the background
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
  ): void {
    if (!this.enabled || volumeScale <= 0.012) return;
    // Per-weapon ballistic acoustic table for ALL 18 firearms:
    // [crackHz, crackDur, punchHz, blastHz, blastDur, subStartHz, subDur, vol, tailDur, mechDelayMs, mechHz, echoSend, slapMs, slapGain, chamberQ]
    const profiles: [
      number, number, number, number, number, number, number, number, number, number, number, number, number, number, number
    ][] = [
      [6200, 0.044, 520, 2100, 0.14, 178, 0.056, 0.82, 0.32, 38, 2520, 0.44, 118, 0.24, 1.3],  // 0 M4A1 (5.56mm NATO crisp snap)
      [6550, 0.038, 560, 2280, 0.13, 172, 0.050, 0.80, 0.29, 34, 2680, 0.40, 112, 0.22, 1.4],  // 1 XM8 (5.56mm tight polymer bark)
      [4450, 0.062, 345, 1460, 0.20, 138, 0.082, 0.94, 0.42, 48, 1840, 0.56, 138, 0.31, 1.1],  // 2 AK-47 (7.62mm raw heavy punch + iron clank)
      [6900, 0.028, 620, 2750, 0.088, 212, 0.040, 0.68, 0.18, 24, 3050, 0.30, 96, 0.18, 1.55], // 3 MP5 (9mm rapid crisp roller-delayed pop)
      [4850, 0.068, 395, 1650, 0.24, 146, 0.095, 1.02, 0.48, 86, 1580, 0.68, 162, 0.38, 1.15], // 4 Desert Eagle (.50 AE hand cannon)
      [2850, 0.092, 220, 890, 0.34, 102, 0.138, 1.14, 0.62, 370, 740, 0.74, 178, 0.42, 0.92],  // 5 M1887 (12ga lever-action thunder boom)
      [3850, 0.102, 245, 1180, 0.46, 86, 0.175, 1.22, 0.88, 610, 1060, 0.92, 245, 0.52, 0.95], // 6 AWM (.338 Lapua supersonic whip + canyon thunder)
      [5600, 0.048, 455, 1860, 0.15, 164, 0.062, 0.85, 0.34, 42, 2240, 0.48, 126, 0.26, 1.25], // 7 SCAR-L (5.56mm heavy bolt carrier bark)
      [4200, 0.060, 330, 1360, 0.19, 132, 0.078, 0.95, 0.40, 44, 1980, 0.54, 134, 0.30, 1.15], // 8 Groza (7.62mm aggressive bullpup growl)
      [7400, 0.022, 660, 3080, 0.065, 228, 0.034, 0.60, 0.14, 20, 3260, 0.24, 88, 0.15, 1.65], // 9 Vector (9mm ultra-fast crisp zip)
      [3180, 0.078, 248, 1020, 0.29, 110, 0.122, 1.08, 0.52, 180, 840, 0.68, 168, 0.38, 0.96], // 10 SPAS-12 (12ga tactical shotgun roar)
      [3450, 0.112, 195, 960, 0.52, 74, 0.205, 1.26, 0.98, 690, 920, 1.00, 285, 0.58, 0.88],   // 11 M82B (.50 BMG anti-materiel shockwave + huge echo)
      [4700, 0.072, 385, 1590, 0.24, 148, 0.094, 1.00, 0.46, 112, 1820, 0.66, 158, 0.36, 1.2], // 12 Revólver .357 (piercing revolver crack + ring)
      [6150, 0.036, 515, 2320, 0.115, 186, 0.052, 0.74, 0.23, 30, 2680, 0.36, 106, 0.21, 1.4], // 13 UMP-45 (.45 punchy SMG thump)
      [2680, 0.098, 205, 830, 0.38, 92, 0.152, 1.18, 0.68, 260, 690, 0.78, 188, 0.45, 0.90],   // 14 Cano Duplo (12ga double-barrel chest rattle)
      [4050, 0.095, 268, 1250, 0.42, 92, 0.162, 1.18, 0.80, 560, 1120, 0.88, 230, 0.48, 1.0],  // 15 M24 Madeira (.338 bolt-action whip + wood thump)
      [6250, 0.038, 510, 2240, 0.13, 176, 0.054, 0.81, 0.28, 32, 2640, 0.42, 115, 0.23, 1.35], // 16 FAMAS (5.56mm high-ROF French bullpup)
      [4650, 0.058, 375, 1540, 0.19, 146, 0.076, 0.92, 0.39, 44, 2040, 0.54, 136, 0.30, 1.15], // 17 AKS-74U (short-barrel fiery carbine bark)
    ];

    try {
      const c = this.getCtx();
      const dest = this.getDest();
      const buf = this.getNoiseBuffer();
      if (!c || !dest || !buf) return;
      const q = profiles[weaponIndex] || profiles[0];
      const v = Math.min(1.28, volumeScale * q[7] * (silenced ? 0.38 : 1));
      const pitchJitter = 0.95 + Math.random() * 0.10;
      const bufOffset = Math.random() * 0.55;

      // Distant Combat Acoustic Chain (24dB/oct low-pass air absorption + stereo precision blur + speed-of-sound delay)
      const chain = this.createDistantCombatChain(c, dest, pan, distMeters, 250);
      const distNorm = chain.distNorm;
      const t = c.currentTime + chain.delaySec;

      const shaper = c.createWaveShaper();
      shaper.curve = this.getSaturationCurve();
      shaper.oversample = '2x';
      const masterOut = c.createGain();
      // Slightly soften direct dry energy at far distance so reverb/muffled body dominates naturally
      masterOut.gain.value = v * (1 - distNorm * 0.22);
      shaper.connect(masterOut);
      masterOut.connect(chain.input);

      // Route into Shared Stereo Outdoor Valley/Urban Echo Convolver Bus (wet ratio increases strongly with distance!)
      if (this.echoInput) {
        const allowEcho = distMeters < 18 || c.currentTime - this.lastDistantEchoAt > 0.028;
        if (allowEcho) {
          if (distMeters >= 18) this.lastDistantEchoAt = c.currentTime;
          const distWetBoost = 1.0 + distNorm * 1.65;
          const echoAmount = (silenced ? 0.08 : q[11]) * distWetBoost;
          const echoSend = c.createGain();
          echoSend.gain.value = Math.min(1.35, echoAmount);
          // Distant shots feed a low-passed echo bus so valley reflections sound deep & muffled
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

      // 1. High-SPL Ballistic Muzzle Transient & Supersonic Air-Split Crack (softened strongly at far distance)
      const crackAtten = Math.max(0.14, 1 - distNorm * 0.82);
      const crackSrc = c.createBufferSource();
      crackSrc.buffer = buf;
      crackSrc.playbackRate.value = pitchJitter * (silenced ? 0.9 : 1.14 - distNorm * 0.24);
      const crackFilter = c.createBiquadFilter();
      crackFilter.type = silenced || distNorm > 0.45 ? 'bandpass' : 'highpass';
      crackFilter.Q.value = silenced ? 2.6 : distNorm > 0.45 ? 1.1 : 0.72;
      crackFilter.frequency.setValueAtTime(
        q[0] * (silenced ? 0.34 : 0.68) * (1 - distNorm * 0.65) * pitchJitter,
        t,
      );
      crackFilter.frequency.exponentialRampToValueAtTime(
        Math.max(240, (silenced ? 520 : 980) * (1 - distNorm * 0.6)),
        t + q[1] * (1 + distNorm * 0.45),
      );
      const crackGain = c.createGain();
      crackGain.gain.setValueAtTime((silenced ? 0.52 : 1.15) * crackAtten, t);
      crackGain.gain.exponentialRampToValueAtTime(0.001, t + q[1] * (silenced ? 0.5 : 0.96 + distNorm * 0.4));
      crackSrc.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(shaper);
      crackSrc.start(t, bufOffset, q[1] * 1.5 + 0.04);

      // 2. Chamber Pressure Bark (signature weapon timbre — stretches slightly & softens at far range)
      const punchSrc = c.createBufferSource();
      punchSrc.buffer = buf;
      punchSrc.playbackRate.value = pitchJitter * (0.90 - distNorm * 0.16);
      const punchFlt = c.createBiquadFilter();
      punchFlt.type = 'bandpass';
      punchFlt.Q.value = Math.max(0.75, q[14] * (1 - distNorm * 0.32));
      punchFlt.frequency.setValueAtTime(q[2] * (silenced ? 0.62 : 1.28 - distNorm * 0.42) * pitchJitter, t);
      punchFlt.frequency.exponentialRampToValueAtTime(98, t + q[4] * (0.68 + distNorm * 0.38));
      const punchGain = c.createGain();
      punchGain.gain.setValueAtTime(silenced ? 0.32 : 1.04, t);
      punchGain.gain.exponentialRampToValueAtTime(0.001, t + q[4] * (0.72 + distNorm * 0.42));
      punchSrc.connect(punchFlt);
      punchFlt.connect(punchGain);
      punchGain.connect(shaper);
      punchSrc.start(t, (bufOffset + 0.17) % 0.65, q[4] * 1.45 + 0.05);

      // 3. Expanding Propellant Gas Blast Wave (warm muffled thump that carries farthest across hills)
      const blastDur = (silenced ? q[4] * 0.45 : q[8]) * (1 + distNorm * 0.48);
      const blastSrc = c.createBufferSource();
      blastSrc.buffer = buf;
      blastSrc.playbackRate.value = pitchJitter * (0.82 - distNorm * 0.18);
      const blastFilter = c.createBiquadFilter();
      blastFilter.type = 'lowpass';
      blastFilter.Q.value = 1.05;
      blastFilter.frequency.setValueAtTime(
        Math.max(380, q[3] * (silenced ? 0.22 : 1.48 * (1 - distNorm * 0.62))),
        t,
      );
      blastFilter.frequency.exponentialRampToValueAtTime(silenced ? 140 : 105, t + blastDur);
      const blastGain = c.createGain();
      blastGain.gain.setValueAtTime(silenced ? 0.16 : 0.92 * (1 + distNorm * 0.25), t);
      blastGain.gain.exponentialRampToValueAtTime(0.001, t + blastDur);
      blastSrc.connect(blastFilter);
      blastFilter.connect(blastGain);
      blastGain.connect(shaper);
      blastSrc.start(t, (bufOffset + 0.31) % 0.65, blastDur + 0.06);

      // 4. Deep Sub-Bass Chest Recoil Kick (drops off smoothly with distance so far shots feel distant)
      const subOsc = c.createOscillator();
      const subGain = c.createGain();
      subOsc.type = weaponIndex === 6 || weaponIndex === 11 || weaponIndex === 5 || weaponIndex === 14 ? 'sine' : 'triangle';
      subOsc.frequency.setValueAtTime(q[5] * (silenced ? 0.58 : 1.04) * pitchJitter, t);
      subOsc.frequency.exponentialRampToValueAtTime(32, t + q[6]);
      subGain.gain.setValueAtTime((silenced ? 0.16 : 0.82) * Math.max(0.28, 1 - distNorm * 0.65), t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + q[6]);
      subOsc.connect(subGain);
      subGain.connect(shaper);
      subOsc.start(t);
      subOsc.stop(t + q[6] + 0.02);

      // 5. Distinct Multi-Tap Hills & Building Slapback Echoes (muffled & smeared when distant)
      if (!silenced && volumeScale > 0.08) {
        const slap1Delay = (q[12] / 1000) * (1 + distNorm * 0.45);
        const slap1Dur = Math.min(1.35, q[8] * (1.45 + distNorm * 0.5));
        const s1Src = c.createBufferSource();
        s1Src.buffer = buf;
        s1Src.playbackRate.value = (0.76 - distNorm * 0.16) * pitchJitter;
        const s1Flt = c.createBiquadFilter();
        s1Flt.type = distNorm > 0.3 ? 'lowpass' : 'bandpass';
        s1Flt.Q.value = 0.72;
        s1Flt.frequency.setValueAtTime(
          Math.max(420, Math.min(1380, q[3] * 0.62) * (1 - distNorm * 0.58)),
          t + slap1Delay,
        );
        s1Flt.frequency.exponentialRampToValueAtTime(145, t + slap1Delay + slap1Dur);
        const s1Gain = c.createGain();
        s1Gain.gain.setValueAtTime(0.001, t);
        s1Gain.gain.linearRampToValueAtTime(q[13] * v * (0.62 + distNorm * 0.35), t + slap1Delay + 0.022);
        s1Gain.gain.exponentialRampToValueAtTime(0.001, t + slap1Delay + slap1Dur);
        s1Src.connect(s1Flt);
        s1Flt.connect(s1Gain);
        s1Gain.connect(dest);
        s1Src.start(t + slap1Delay, (bufOffset + 0.43) % 0.6, slap1Dur + 0.05);

        // Secondary far-hill rolling echo for high-caliber rifles, shotguns, hand cannons & snipers
        if (q[11] >= 0.48 && volumeScale > 0.12) {
          const slap2Delay = slap1Delay * 2.15;
          const slap2Dur = Math.min(1.65, q[8] * (1.85 + distNorm * 0.45));
          const s2Src = c.createBufferSource();
          s2Src.buffer = buf;
          s2Src.playbackRate.value = (0.64 - distNorm * 0.14) * pitchJitter;
          const s2Flt = c.createBiquadFilter();
          s2Flt.type = 'lowpass';
          s2Flt.Q.value = 0.65;
          s2Flt.frequency.setValueAtTime(
            Math.max(320, Math.min(720, q[3] * 0.36) * (1 - distNorm * 0.42)),
            t + slap2Delay,
          );
          s2Flt.frequency.exponentialRampToValueAtTime(105, t + slap2Delay + slap2Dur);
          const s2Gain = c.createGain();
          s2Gain.gain.setValueAtTime(0.001, t);
          s2Gain.gain.linearRampToValueAtTime(q[13] * v * (0.38 + distNorm * 0.32), t + slap2Delay + 0.04);
          s2Gain.gain.exponentialRampToValueAtTime(0.001, t + slap2Delay + slap2Dur);
          s2Src.connect(s2Flt);
          s2Flt.connect(s2Gain);
          s2Gain.connect(dest);
          s2Src.start(t + slap2Delay, (bufOffset + 0.11) % 0.55, slap2Dur + 0.06);
        }
      }

      // 6. Authentic Metallic Action Cycle (bolt/lever/slide clack — only audible up close <22m)
      if (q[9] > 0 && volumeScale > 0.32 && distMeters < 22) {
        const mTime = t + q[9] / 1000;
        const boltSrc = c.createBufferSource();
        boltSrc.buffer = buf;
        boltSrc.playbackRate.value = 1.38 * pitchJitter;
        const boltFlt = c.createBiquadFilter();
        boltFlt.type = 'bandpass';
        boltFlt.Q.value = 4.6;
        boltFlt.frequency.setValueAtTime(q[10] * pitchJitter, mTime);
        boltFlt.frequency.exponentialRampToValueAtTime(q[10] * 0.56, mTime + 0.04);
        const boltGain = c.createGain();
        boltGain.gain.setValueAtTime((silenced ? 0.16 : 0.13) * volumeScale, mTime);
        boltGain.gain.exponentialRampToValueAtTime(0.001, mTime + 0.048);
        boltSrc.connect(boltFlt);
        boltFlt.connect(boltGain);
        boltGain.connect(dest);
        boltSrc.start(mTime, (bufOffset + 0.22) % 0.6, 0.055);

        // Sniper/Lever secondary lock clack (e.g. AWM, M82B, M24 bolt pull + push; M1887 lever rack)
        if (weaponIndex === 5 || weaponIndex === 6 || weaponIndex === 11 || weaponIndex === 15) {
          const lockTime = mTime + 0.115;
          const lockSrc = c.createBufferSource();
          lockSrc.buffer = buf;
          lockSrc.playbackRate.value = 1.55 * pitchJitter;
          const lockFlt = c.createBiquadFilter();
          lockFlt.type = 'bandpass';
          lockFlt.Q.value = 5.4;
          lockFlt.frequency.setValueAtTime(q[10] * 1.24 * pitchJitter, lockTime);
          const lockGain = c.createGain();
          lockGain.gain.setValueAtTime(0.11 * volumeScale, lockTime);
          lockGain.gain.exponentialRampToValueAtTime(0.001, lockTime + 0.042);
          lockSrc.connect(lockFlt);
          lockFlt.connect(lockGain);
          lockGain.connect(dest);
          lockSrc.start(lockTime, (bufOffset + 0.37) % 0.6, 0.048);
        }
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
