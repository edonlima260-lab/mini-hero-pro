import * as THREE from 'three';

export type AtmosphericParticleMood = 'sun_dust' | 'sunset_embers' | 'rain_mist' | 'snow_drift';

/**
 * Single-draw-call cinematic airborne particle field that wraps seamlessly around the camera.
 * Renders sunlit dust motes in clear daylight, rising glowing embers at sunset/final circle,
 * diagonal wind-swept rain mist during storms, and crisp sparkling snow in winter biomes.
 * Zero per-frame heap allocations; ultra-lightweight across mobile, iOS, and desktop GPUs.
 */
export class Ue5AtmosphericParticles {
  private readonly points: THREE.Points;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.PointsMaterial;
  private readonly spriteTex: THREE.CanvasTexture;
  private readonly count: number;
  private readonly positions: Float32Array;
  private readonly seeds: Float32Array; // [phase, speedMul, swayMul, sizeWeight]
  private readonly colorTarget = new THREE.Color(0xfff2cc);
  private readonly halfSpanXZ = 28;
  private readonly spanXZ = 56;
  private readonly halfSpanY = 12;
  private readonly spanY = 24;
  private elapsed = 0;

  constructor(scene: THREE.Scene, isMobile: boolean) {
    this.count = isMobile ? 160 : 340;
    this.positions = new Float32Array(this.count * 3);
    this.seeds = new Float32Array(this.count * 4);

    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      this.positions[i3] = (Math.random() - 0.5) * this.spanXZ;
      this.positions[i3 + 1] = (Math.random() - 0.5) * this.spanY;
      this.positions[i3 + 2] = (Math.random() - 0.5) * this.spanXZ;
      this.seeds[i4] = Math.random() * Math.PI * 2;
      this.seeds[i4 + 1] = 0.65 + Math.random() * 0.9;
      this.seeds[i4 + 2] = 0.5 + Math.random() * 1.1;
      this.seeds[i4 + 3] = Math.random();
    }

    this.geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', posAttr);

    this.spriteTex = this.createBokehParticleTexture();
    this.material = new THREE.PointsMaterial({
      map: this.spriteTex,
      color: 0xfff3d4,
      size: isMobile ? 0.24 : 0.28,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.name = 'Ue5AtmosphericParticles';
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
  }

  private createBokehParticleTexture(): THREE.CanvasTexture {
    const sz = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = sz;
    const ctx = canvas.getContext('2d')!;
    const half = sz * 0.5;
    const grad = ctx.createRadialGradient(half, half, 1, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.28, 'rgba(255, 248, 232, 0.82)');
    grad.addColorStop(0.62, 'rgba(255, 235, 200, 0.24)');
    grad.addColorStop(1, 'rgba(255, 235, 200, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, sz, sz);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  public setVisible(visible: boolean): void {
    this.points.visible = visible;
  }

  public update(
    dt: number,
    camX: number,
    camY: number,
    camZ: number,
    mood: AtmosphericParticleMood,
    intensity = 1.0,
  ): void {
    if (!this.points.visible) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += clampedDt;

    // Configure drift kinematics & color palette per atmospheric mood
    let windX = 0.65;
    let windZ = 0.35;
    let driftY = 0.28;
    let swayAmp = 0.55;
    let targetOpacity = 0.38;
    let targetSize = 0.24;

    if (mood === 'sunset_embers') {
      this.colorTarget.setHex(0xffb454);
      windX = 1.15;
      windZ = 0.45;
      driftY = 1.15; // warm rising embers
      swayAmp = 0.95;
      targetOpacity = 0.62;
      targetSize = 0.26;
    } else if (mood === 'rain_mist') {
      this.colorTarget.setHex(0xcbe4ff);
      windX = 3.2;
      windZ = 1.4;
      driftY = -6.8; // wind-swept rain droplets/mist
      swayAmp = 0.2;
      targetOpacity = 0.36;
      targetSize = 0.22;
    } else if (mood === 'snow_drift') {
      this.colorTarget.setHex(0xe8f4ff);
      windX = 0.95;
      windZ = 0.5;
      driftY = -1.45; // soft alpine snowfall
      swayAmp = 1.1;
      targetOpacity = 0.56;
      targetSize = 0.28;
    } else {
      // sun_dust: golden atmospheric dust motes floating in sunbeams
      this.colorTarget.setHex(0xfff1c9);
      windX = 0.58;
      windZ = 0.32;
      driftY = 0.18;
      swayAmp = 0.68;
      targetOpacity = 0.38;
      targetSize = 0.23;
    }

    const blend = Math.min(1, clampedDt * 3.5);
    this.material.color.lerp(this.colorTarget, blend);
    this.material.opacity = THREE.MathUtils.lerp(this.material.opacity, targetOpacity * intensity, blend);
    this.material.size = THREE.MathUtils.lerp(this.material.size, targetSize, blend);

    const pos = this.positions;
    const seeds = this.seeds;
    const t = this.elapsed;
    const hx = this.halfSpanXZ;
    const sx = this.spanXZ;
    const hy = this.halfSpanY;
    const sy = this.spanY;

    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      const phase = seeds[i4];
      const spd = seeds[i4 + 1];
      const sway = seeds[i4 + 2];

      let px = pos[i3] + (windX * spd + Math.sin(t * 0.9 + phase) * swayAmp * sway) * clampedDt;
      let py = pos[i3 + 1] + (driftY * spd + Math.cos(t * 0.7 + phase) * 0.22) * clampedDt;
      let pz = pos[i3 + 2] + (windZ * spd + Math.cos(t * 0.85 + phase * 1.3) * swayAmp * sway) * clampedDt;

      // Toroidal camera-centered wrap (keeps particle density constant anywhere on the map)
      const dx = px - camX;
      if (dx > hx) px -= sx * Math.ceil((dx - hx) / sx);
      else if (dx < -hx) px += sx * Math.ceil((-hx - dx) / sx);

      const dy = py - camY;
      if (dy > hy) py -= sy * Math.ceil((dy - hy) / sy);
      else if (dy < -hy) py += sy * Math.ceil((-hy - dy) / sy);

      const dz = pz - camZ;
      if (dz > hx) pz -= sx * Math.ceil((dz - hx) / sx);
      else if (dz < -hx) pz += sx * Math.ceil((-hx - dz) / sx);

      pos[i3] = px;
      pos[i3 + 1] = py;
      pos[i3 + 2] = pz;
    }

    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
    this.spriteTex.dispose();
  }
}
