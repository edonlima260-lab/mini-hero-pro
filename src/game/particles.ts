import * as THREE from 'three';
import { ParticleDensityLevel, WeaponSkinEffectType } from './types';

type ParticleKind = 'cube' | 'spark' | 'smoke' | 'shockwave' | 'casing' | 'crystal';

interface ActiveParticle {
  m: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  pooledType: 'opaque' | 'additive' | 'smoke';
  kind: ParticleKind;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
  spinX?: number;
  spinZ?: number;
}

const _lookTarget = new THREE.Vector3();

const QUALITY_MULTIPLIER: Record<ParticleDensityLevel, number> = {
  0: 0.45,
  1: 0.72,
  2: 1.0,
  3: 1.28,
};

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class ParticleSystem {
  private scene: THREE.Scene;
  private rootGroup: THREE.Group;
  private active: ActiveParticle[] = [];
  private readonly maxActive: number;

  // Shared geometries
  private cubeGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  private sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.34);
  private crystalGeo = new THREE.OctahedronGeometry(0.065, 0);
  private casingGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.056, 7);
  private smokeGeo = new THREE.IcosahedronGeometry(0.36, 1);
  private ringGeo = new THREE.RingGeometry(0.68, 1.0, 28);

  // Zero-GC mesh pools per geometry kind (never scene.add/remove on hot frames!)
  private meshPools: Record<ParticleKind, THREE.Mesh[]> = {
    cube: [],
    spark: [],
    smoke: [],
    shockwave: [],
    casing: [],
    crystal: [],
  };

  // Material caches & pools
  private opaqueCache = new Map<number, THREE.MeshBasicMaterial>();
  private additivePool: THREE.MeshBasicMaterial[] = [];
  private smokePool: THREE.MeshBasicMaterial[] = [];

  // Transient impact light (for Medium+ quality)
  private impactLight: THREE.PointLight;
  private impactLightTimer = 0;
  private impactLightDuration = 0.25;
  private impactLightBaseIntensity = 0;

  // Rising 3D Golden Skull Death Animation sprites (zero-GC cached CanvasTexture)
  private goldenSkullTex: THREE.CanvasTexture | null = null;
  private activeSkulls: {
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    life: number;
    maxLife: number;
    startY: number;
    riseH: number;
    baseScale: number;
  }[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'ParticleSystemRoot';
    this.scene.add(this.rootGroup);

    const isMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
    this.maxActive = isMobile ? 96 : 192;

    this.ringGeo.rotateX(-Math.PI / 2);
    this.impactLight = new THREE.PointLight(0xffd54f, 0, 18, 1.6);
    this.scene.add(this.impactLight);
  }

  private getGoldenSkullTexture(): THREE.CanvasTexture {
    if (this.goldenSkullTex) return this.goldenSkullTex;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Radiant golden fire halo
      const aura = ctx.createRadialGradient(128, 128, 18, 128, 128, 122);
      aura.addColorStop(0, 'rgba(255, 245, 180, 0.98)');
      aura.addColorStop(0.38, 'rgba(251, 191, 36, 0.72)');
      aura.addColorStop(0.68, 'rgba(249, 115, 22, 0.34)');
      aura.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, 256, 256);

      // Flame crown spikes behind skull
      ctx.save();
      ctx.fillStyle = '#ff6a00';
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 - Math.PI / 2;
        ctx.save();
        ctx.translate(128, 124);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(-14, -46);
        ctx.quadraticCurveTo(0, -104, 14, -46);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Sculpted 24K Gold Skull cranium
      const skullGrad = ctx.createLinearGradient(76, 56, 180, 198);
      skullGrad.addColorStop(0, '#fffbeb');
      skullGrad.addColorStop(0.32, '#fde047');
      skullGrad.addColorStop(0.68, '#f59e0b');
      skullGrad.addColorStop(1, '#92400e');

      ctx.save();
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 18;
      ctx.fillStyle = skullGrad;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 4;

      // Cranium + cheekbones
      ctx.beginPath();
      ctx.arc(128, 110, 56, Math.PI * 0.88, Math.PI * 2.12);
      ctx.lineTo(176, 148);
      ctx.quadraticCurveTo(168, 166, 152, 166);
      ctx.lineTo(150, 196);
      ctx.quadraticCurveTo(128, 206, 106, 196);
      ctx.lineTo(104, 166);
      ctx.quadraticCurveTo(88, 166, 80, 148);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Fiery glowing eyes
      ctx.fillStyle = '#1c0a00';
      ctx.beginPath();
      ctx.ellipse(104, 124, 16, 13, -0.18, 0, Math.PI * 2);
      ctx.ellipse(152, 124, 16, 13, 0.18, 0, Math.PI * 2);
      ctx.fill();

      const eyeGlowL = ctx.createRadialGradient(104, 124, 2, 104, 124, 13);
      eyeGlowL.addColorStop(0, '#ffffff');
      eyeGlowL.addColorStop(0.45, '#fde047');
      eyeGlowL.addColorStop(1, '#ff4500');
      ctx.fillStyle = eyeGlowL;
      ctx.beginPath();
      ctx.arc(104, 124, 9.5, 0, Math.PI * 2);
      ctx.fill();

      const eyeGlowR = ctx.createRadialGradient(152, 124, 2, 152, 124, 13);
      eyeGlowR.addColorStop(0, '#ffffff');
      eyeGlowR.addColorStop(0.45, '#fde047');
      eyeGlowR.addColorStop(1, '#ff4500');
      ctx.fillStyle = eyeGlowR;
      ctx.beginPath();
      ctx.arc(152, 124, 9.5, 0, Math.PI * 2);
      ctx.fill();

      // Nose cavity
      ctx.fillStyle = '#291002';
      ctx.beginPath();
      ctx.moveTo(128, 138);
      ctx.lineTo(137, 157);
      ctx.lineTo(119, 157);
      ctx.closePath();
      ctx.fill();

      // Teeth bars
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 4;
      for (const tx of [114, 123, 133, 142]) {
        ctx.beginPath();
        ctx.moveTo(tx, 174);
        ctx.lineTo(tx, 196);
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.goldenSkullTex = tex;
    return tex;
  }

  private getGeometry(kind: ParticleKind): THREE.BufferGeometry {
    switch (kind) {
      case 'spark':
        return this.sparkGeo;
      case 'smoke':
        return this.smokeGeo;
      case 'shockwave':
        return this.ringGeo;
      case 'casing':
        return this.casingGeo;
      case 'crystal':
        return this.crystalGeo;
      default:
        return this.cubeGeo;
    }
  }

  private acquireMesh(kind: ParticleKind, mat: THREE.MeshBasicMaterial): THREE.Mesh {
    const pool = this.meshPools[kind];
    let m = pool.pop();
    if (!m) {
      m = new THREE.Mesh(this.getGeometry(kind), mat);
      m.frustumCulled = false;
      this.rootGroup.add(m);
    } else {
      m.material = mat;
      m.visible = true;
    }
    m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
    return m;
  }

  private enforceBudget(): void {
    const len = this.active.length;
    if (len < this.maxActive) return;
    // O(1) swap-and-pop recycling so heavy firefights on mobile stay rock solid at 60-120 FPS
    const recycled = this.active[0];
    this.active[0] = this.active[len - 1];
    this.active.pop();
    if (recycled) this.releaseParticle(recycled);
  }

  private getOpaqueMaterial(color: number): THREE.MeshBasicMaterial {
    let mat = this.opaqueCache.get(color);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color });
      this.opaqueCache.set(color, mat);
    }
    return mat;
  }

  private acquireAdditiveMaterial(color: number, opacity: number): THREE.MeshBasicMaterial {
    const mat =
      this.additivePool.pop() ||
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
    mat.color.setHex(color);
    mat.opacity = opacity;
    return mat;
  }

  private acquireSmokeMaterial(color: number, opacity: number): THREE.MeshBasicMaterial {
    const mat =
      this.smokePool.pop() ||
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      });
    mat.color.setHex(color);
    mat.opacity = opacity;
    return mat;
  }

  private releaseParticle(pt: ActiveParticle): void {
    pt.m.visible = false;
    const pool = this.meshPools[pt.kind];
    if (pool.length < 160) {
      pool.push(pt.m);
    } else {
      this.rootGroup.remove(pt.m);
    }
    if (pt.pooledType === 'additive') {
      if (this.additivePool.length < 160) this.additivePool.push(pt.mat);
      else pt.mat.dispose();
    } else if (pt.pooledType === 'smoke') {
      if (this.smokePool.length < 90) this.smokePool.push(pt.mat);
      else pt.mat.dispose();
    }
  }

  private pushParticle(pt: ActiveParticle): void {
    this.enforceBudget();
    this.active.push(pt);
  }

  private triggerLightFlash(
    pos: THREE.Vector3,
    color: number,
    intensity: number,
    duration: number,
    density: ParticleDensityLevel,
  ): void {
    if (density === 0) return;
    this.impactLight.position.copy(pos);
    this.impactLight.color.setHex(color);
    this.impactLight.intensity = intensity * (density === 3 ? 1.2 : 1.0);
    this.impactLightBaseIntensity = this.impactLight.intensity;
    this.impactLightDuration = duration;
    this.impactLightTimer = duration;
  }

  public spawnBurst(
    pos: THREE.Vector3,
    color: number,
    count: number,
    speed: number,
    density: ParticleDensityLevel = 2,
  ): void {
    const scaledCount = Math.max(2, Math.round(count * QUALITY_MULTIPLIER[density]));
    const mat = this.getOpaqueMaterial(color);
    for (let i = 0; i < scaledCount; i++) {
      const m = this.acquireMesh('cube', mat);
      m.position.copy(pos);
      const dx = rnd(-1, 1);
      const dy = rnd(0.2, 1.4);
      const dz = rnd(-1, 1);
      const len = Math.hypot(dx, dy, dz) || 1;
      const sp = rnd(speed * 0.4, speed);
      this.pushParticle({
        m,
        mat,
        pooledType: 'opaque',
        kind: 'cube',
        vx: (dx / len) * sp,
        vy: (dy / len) * sp,
        vz: (dz / len) * sp,
        gravity: 14,
        drag: 0,
        life: 0.45,
        maxLife: 0.45,
        startScale: 1,
        endScale: 0.05,
        startOpacity: 1,
      });
    }
  }

  public spawnGlassShatter(pos: THREE.Vector3, density: ParticleDensityLevel = 2): void {
    const count = Math.max(6, Math.round(14 * QUALITY_MULTIPLIER[density]));
    const shardPalette = [0xe0f2fe, 0xbae6fd, 0x7dd3fc, 0xffffff, 0x93c5fd];
    for (let i = 0; i < count; i++) {
      const col = shardPalette[i % shardPalette.length];
      const useAdd = i % 3 === 0;
      const mat = useAdd ? this.acquireAdditiveMaterial(col, 0.92) : this.getOpaqueMaterial(col);
      const m = this.acquireMesh('crystal', mat);
      m.position.set(pos.x + rnd(-0.48, 0.48), pos.y + rnd(-0.38, 0.38), pos.z + rnd(-0.24, 0.24));
      this.pushParticle({
        m,
        mat,
        pooledType: useAdd ? 'additive' : 'opaque',
        kind: 'crystal',
        vx: rnd(-3.6, 3.6),
        vy: rnd(0.8, 4.2),
        vz: rnd(-3.6, 3.6),
        gravity: 13.5,
        drag: 0.45,
        life: rnd(0.42, 0.78),
        maxLife: 0.78,
        startScale: rnd(0.45, 0.95),
        endScale: 0.08,
        startOpacity: useAdd ? 0.92 : 1,
        spinX: rnd(-14, 14),
        spinZ: rnd(-14, 14),
      });
    }
  }

  public spawnSkinEmber(pos: THREE.Vector3, color: number, density: ParticleDensityLevel = 2): void {
    if (density === 0) return;
    const mat = this.acquireAdditiveMaterial(color, 0.85);
    const m = this.acquireMesh('spark', mat);
    m.position.set(pos.x + rnd(-0.18, 0.18), pos.y + rnd(-0.08, 0.14), pos.z + rnd(-0.18, 0.18));
    m.scale.set(0.45, 0.45, 0.32);
    this.pushParticle({
      m,
      mat,
      pooledType: 'additive',
      kind: 'spark',
      vx: rnd(-0.45, 0.45),
      vy: rnd(0.55, 1.25),
      vz: rnd(-0.45, 0.45),
      gravity: -0.4,
      drag: 1.2,
      life: 0.34,
      maxLife: 0.34,
      startScale: 0.42,
      endScale: 0.06,
      startOpacity: 0.85,
    });
  }

  /**
   * Dedicated elemental weapon skin VFX spawner:
   * - fire_flame / dragon_fire: rising flame tongues + hot orange/gold embers
   * - frost_crystals: drifting ice crystals + frosty mist
   * - diamond_sparkle: intense twinkling prismatic white/cyan/gold star glints
   * - dragon_lights: luminous neon/gold draconic orbs + energy sparks
   */
  public spawnSkinFx(
    pos: THREE.Vector3,
    effectType: WeaponSkinEffectType | undefined,
    color: number,
    density: ParticleDensityLevel = 2,
  ): void {
    if (density === 0) return;
    const burst = density >= 2 ? 2 : 1;

    if (effectType === 'royale_inferno' || effectType === 'fire_flame' || effectType === 'dragon_fire') {
      const isRoyale = effectType === 'royale_inferno';
      const palette = isRoyale
        ? [0xff3d00, 0xff7b00, 0xfbbf24, 0xfff3b0, color]
        : [0xff4500, 0xff8c00, 0xfde047, color];
      const count = isRoyale ? Math.min(3, burst + 1) : burst;
      for (let i = 0; i < count; i++) {
        const col = palette[(Math.random() * palette.length) | 0];
        const mat = this.acquireAdditiveMaterial(col, isRoyale ? 0.98 : 0.92);
        const m = this.acquireMesh(i === 0 ? 'crystal' : 'spark', mat);
        m.position.set(pos.x + rnd(-0.24, 0.24), pos.y + rnd(-0.06, 0.14), pos.z + rnd(-0.24, 0.24));
        this.pushParticle({
          m,
          mat,
          pooledType: 'additive',
          kind: i === 0 ? 'crystal' : 'spark',
          vx: rnd(-0.36, 0.36),
          vy: rnd(isRoyale ? 1.1 : 0.85, isRoyale ? 2.15 : 1.75),
          vz: rnd(-0.36, 0.36),
          gravity: -0.78,
          drag: 1.0,
          life: rnd(0.32, 0.54),
          maxLife: 0.54,
          startScale: i === 0 ? (isRoyale ? 0.82 : 0.65) : isRoyale ? 0.58 : 0.45,
          endScale: 0.04,
          startOpacity: isRoyale ? 0.98 : 0.92,
          spinX: rnd(4, 11),
          spinZ: rnd(4, 11),
        });
      }
      return;
    }

    if (effectType === 'frost_crystals') {
      const palette = [0xe0f2fe, 0x38bdf8, 0x7dd3fc, 0xffffff];
      for (let i = 0; i < burst; i++) {
        const col = palette[(Math.random() * palette.length) | 0];
        const mat = this.acquireAdditiveMaterial(col, 0.88);
        const m = this.acquireMesh('crystal', mat);
        m.position.set(pos.x + rnd(-0.24, 0.24), pos.y + rnd(-0.04, 0.18), pos.z + rnd(-0.24, 0.24));
        this.pushParticle({
          m,
          mat,
          pooledType: 'additive',
          kind: 'crystal',
          vx: rnd(-0.42, 0.42),
          vy: rnd(-0.35, 0.22),
          vz: rnd(-0.42, 0.42),
          gravity: 0.35,
          drag: 1.4,
          life: rnd(0.45, 0.65),
          maxLife: 0.65,
          startScale: 0.58,
          endScale: 0.08,
          startOpacity: 0.88,
          spinX: rnd(3, 8),
          spinZ: rnd(3, 8),
        });
      }
      return;
    }

    if (effectType === 'diamond_sparkle') {
      const palette = [0xffffff, 0xe0f2fe, 0x67e8f9, 0xfef08a, 0xf5d0fe];
      for (let i = 0; i < burst; i++) {
        const col = palette[(Math.random() * palette.length) | 0];
        const mat = this.acquireAdditiveMaterial(col, 1.0);
        const m = this.acquireMesh('crystal', mat);
        m.position.set(pos.x + rnd(-0.28, 0.28), pos.y + rnd(-0.1, 0.16), pos.z + rnd(-0.28, 0.28));
        this.pushParticle({
          m,
          mat,
          pooledType: 'additive',
          kind: 'crystal',
          vx: rnd(-0.22, 0.22),
          vy: rnd(0.28, 0.72),
          vz: rnd(-0.22, 0.22),
          gravity: -0.1,
          drag: 1.8,
          life: rnd(0.28, 0.46),
          maxLife: 0.46,
          startScale: 0.78,
          endScale: 0.02,
          startOpacity: 1.0,
          spinX: rnd(8, 16),
          spinZ: rnd(8, 16),
        });
      }
      return;
    }

    if (effectType === 'dragon_lights') {
      const palette = [color, 0xfbbf24, 0xffffff, 0x38bdf8];
      for (let i = 0; i < burst; i++) {
        const col = palette[i === 0 ? 0 : (Math.random() * palette.length) | 0];
        const mat = this.acquireAdditiveMaterial(col, 0.96);
        const m = this.acquireMesh(i === 0 ? 'spark' : 'crystal', mat);
        m.position.set(pos.x + rnd(-0.25, 0.25), pos.y + rnd(-0.08, 0.16), pos.z + rnd(-0.25, 0.25));
        this.pushParticle({
          m,
          mat,
          pooledType: 'additive',
          kind: i === 0 ? 'spark' : 'crystal',
          vx: rnd(-0.55, 0.55),
          vy: rnd(0.45, 1.3),
          vz: rnd(-0.55, 0.55),
          gravity: -0.35,
          drag: 1.2,
          life: rnd(0.32, 0.52),
          maxLife: 0.52,
          startScale: 0.62,
          endScale: 0.05,
          startOpacity: 0.96,
          spinX: rnd(5, 12),
          spinZ: rnd(5, 12),
        });
      }
      return;
    }

    this.spawnSkinEmber(pos, color, density);
  }

  public spawnGunshotVfx(
    muzzlePos: THREE.Vector3,
    ejectPos: THREE.Vector3,
    forwardDir: THREE.Vector3,
    rightDir: THREE.Vector3,
    muzzleColor: number,
    silOn: boolean,
    density: ParticleDensityLevel = 2,
  ): void {
    // 1. Ejecting spinning brass shell casing
    if (density >= 1) {
      const brassMat = this.getOpaqueMaterial(0xfbbf24);
      const casing = this.acquireMesh('casing', brassMat);
      casing.position.copy(ejectPos);
      casing.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
      this.pushParticle({
        m: casing,
        mat: brassMat,
        pooledType: 'opaque',
        kind: 'casing',
        vx: rightDir.x * rnd(2.2, 3.6) + rnd(-0.4, 0.4),
        vy: rnd(1.9, 3.1),
        vz: rightDir.z * rnd(2.2, 3.6) + rnd(-0.4, 0.4),
        gravity: 16,
        drag: 0.6,
        life: 0.55,
        maxLife: 0.55,
        startScale: 1.0,
        endScale: 0.85,
        startOpacity: 1,
        spinX: rnd(16, 26),
        spinZ: rnd(14, 24),
      });
    }

    // 2. Incandescent muzzle sparks spraying forward
    const sparkCount = silOn ? 2 : Math.max(2, Math.round(4 * QUALITY_MULTIPLIER[density]));
    for (let i = 0; i < sparkCount; i++) {
      const mat = this.acquireAdditiveMaterial(i === 0 ? 0xfff8dc : muzzleColor, 0.96);
      const m = this.acquireMesh('spark', mat);
      m.position.copy(muzzlePos);
      const spd = rnd(8.5, 16.5);
      m.scale.set(0.72, 0.72, 1.15);
      this.pushParticle({
        m,
        mat,
        pooledType: 'additive',
        kind: 'spark',
        vx: forwardDir.x * spd + rnd(-2.2, 2.2),
        vy: forwardDir.y * spd + rnd(-1.4, 1.8),
        vz: forwardDir.z * spd + rnd(-2.2, 2.2),
        gravity: 6,
        drag: 2.5,
        life: 0.14,
        maxLife: 0.14,
        startScale: 0.68,
        endScale: 0.12,
        startOpacity: 0.92,
      });
    }

    // 3. Soft gunpowder smoke wisp
    const smokeMat = this.acquireSmokeMaterial(silOn ? 0x94a3b8 : 0xcbd5e1, silOn ? 0.28 : 0.36);
    const smoke = this.acquireMesh('smoke', smokeMat);
    smoke.position.copy(muzzlePos);
    smoke.scale.setScalar(0.28);
    this.pushParticle({
      m: smoke,
      mat: smokeMat,
      pooledType: 'smoke',
      kind: 'smoke',
      vx: forwardDir.x * 1.4 + rnd(-0.35, 0.35),
      vy: rnd(0.8, 1.6),
      vz: forwardDir.z * 1.4 + rnd(-0.35, 0.35),
      gravity: -0.4,
      drag: 2.2,
      life: 0.38,
      maxLife: 0.38,
      startScale: 0.28,
      endScale: 1.05,
      startOpacity: silOn ? 0.28 : 0.36,
    });
  }

  public spawnImpactBurst(
    pos: THREE.Vector3,
    isActorHit: boolean,
    isHeadshot: boolean,
    density: ParticleDensityLevel = 2,
    surface?: 'metal' | 'concrete' | 'dirt' | 'wood' | 'water' | 'snow',
  ): void {
    const mult = QUALITY_MULTIPLIER[density];
    const isMetal = !isActorHit && surface === 'metal';
    const isDirt = !isActorHit && surface === 'dirt';
    const isWood = !isActorHit && surface === 'wood';
    const isSnow = !isActorHit && surface === 'snow';
    const isWater = !isActorHit && surface === 'water';

    const baseCount = isActorHit
      ? isHeadshot
        ? 7
        : 4
      : isMetal
        ? 7
        : isWater
          ? 5
          : 4;
    const sparkCount = Math.max(2, Math.round(baseCount * mult));
    for (let i = 0; i < sparkCount; i++) {
      const col = isActorHit
        ? isHeadshot
          ? i % 2 === 0
            ? 0xfde047
            : 0xf97316
          : i % 2 === 0
            ? 0xf87171
            : 0xdc2626
        : isMetal
          ? i % 3 === 0
            ? 0xffffff
            : i % 2 === 0
              ? 0xfde047
              : 0xf97316
          : isWater
            ? i % 2 === 0
              ? 0xe0f7ff
              : 0xbae6fd
            : isSnow
              ? 0xf8fafc
              : isDirt
                ? i % 2 === 0
                  ? 0x8b7355
                  : 0xb89f78
                : isWood
                  ? i % 2 === 0
                    ? 0xb68652
                    : 0x8a5a2b
                  : i % 2 === 0
                    ? 0xe2e8f0
                    : 0xf59e0b;

      const useOpaqueChip = !isActorHit && (isDirt || isWood || (surface === 'concrete' && i % 2 === 1));
      const mat = useOpaqueChip ? this.getOpaqueMaterial(col) : this.acquireAdditiveMaterial(col, 0.94);
      const kind: ParticleKind = useOpaqueChip ? 'cube' : 'spark';
      const m = this.acquireMesh(kind, mat);
      m.position.copy(pos);
      const ang = rnd(0, Math.PI * 2);
      const horiz = rnd(isMetal ? 3.4 : 2.0, isHeadshot || isMetal ? 8.2 : 5.2);
      const vy = rnd(isWater ? 2.8 : 1.5, isMetal || isWater ? 6.4 : 5.2);
      this.pushParticle({
        m,
        mat,
        pooledType: useOpaqueChip ? 'opaque' : 'additive',
        kind,
        vx: Math.cos(ang) * horiz,
        vy,
        vz: Math.sin(ang) * horiz,
        gravity: isWater ? 14 : 17,
        drag: isMetal ? 1.4 : 2.3,
        life: isMetal ? 0.28 : 0.24,
        maxLife: isMetal ? 0.28 : 0.24,
        startScale: isHeadshot ? 0.85 : isMetal ? 0.78 : useOpaqueChip ? 0.56 : 0.62,
        endScale: 0.08,
        startOpacity: useOpaqueChip ? 1 : 0.94,
      });
    }
    if (!isActorHit && !isWater && density >= 1) {
      const dustCol = isDirt ? 0x9c8664 : isSnow ? 0xe2f1ff : isWood ? 0xb48a5a : isMetal ? 0xcbd5e1 : 0xa1a8b3;
      const dustMat = this.acquireSmokeMaterial(dustCol, isMetal ? 0.26 : 0.38);
      const dust = this.acquireMesh('smoke', dustMat);
      dust.position.copy(pos);
      dust.scale.setScalar(0.24);
      this.pushParticle({
        m: dust,
        mat: dustMat,
        pooledType: 'smoke',
        kind: 'smoke',
        vx: rnd(-0.6, 0.6),
        vy: rnd(0.8, 1.8),
        vz: rnd(-0.6, 0.6),
        gravity: isDirt ? 1.8 : 0.4,
        drag: 2.0,
        life: 0.36,
        maxLife: 0.36,
        startScale: 0.24,
        endScale: isMetal ? 0.65 : 0.92,
        startOpacity: isMetal ? 0.26 : 0.38,
      });
    }
  }

  public spawnEliminationBurst(
    pos: THREE.Vector3,
    isPlayerHeadshot: boolean,
    density: ParticleDensityLevel = 2,
  ): void {
    const mult = QUALITY_MULTIPLIER[density];
    const sparkCount = Math.max(6, Math.round((isPlayerHeadshot ? 20 : 15) * mult));
    const smokeCount = Math.max(2, Math.round(6 * mult));

    const sparkPalette = isPlayerHeadshot
      ? [0xffd54f, 0xffab00, 0xfff8e1, 0xff6d00]
      : [0xff6d00, 0xffab00, 0xffe082, 0xff3d00];

    for (let i = 0; i < sparkCount; i++) {
      const col = sparkPalette[i % sparkPalette.length];
      const mat = this.acquireAdditiveMaterial(col, 0.95);
      const m = this.acquireMesh('spark', mat);
      m.position.set(pos.x + rnd(-0.25, 0.25), pos.y + rnd(-0.2, 0.35), pos.z + rnd(-0.25, 0.25));

      const ang = rnd(0, Math.PI * 2);
      const horiz = rnd(3.5, isPlayerHeadshot ? 13.5 : 11.5);
      const vy = rnd(3.2, isPlayerHeadshot ? 10.5 : 8.5);
      const maxLife = rnd(0.38, 0.72);
      const scale = rnd(0.75, 1.35);
      m.scale.setScalar(scale);

      this.pushParticle({
        m,
        mat,
        pooledType: 'additive',
        kind: 'spark',
        vx: Math.cos(ang) * horiz,
        vy,
        vz: Math.sin(ang) * horiz,
        gravity: 18,
        drag: 1.8,
        life: maxLife,
        maxLife,
        startScale: scale,
        endScale: 0.15,
        startOpacity: 0.95,
      });
    }

    const smokeColors = [0x334155, 0x475569, 0x1e293b];
    for (let i = 0; i < smokeCount; i++) {
      const mat = this.acquireSmokeMaterial(smokeColors[i % smokeColors.length], 0.56);
      const m = this.acquireMesh('smoke', mat);
      m.position.set(pos.x + rnd(-0.45, 0.45), pos.y + rnd(-0.2, 0.4), pos.z + rnd(-0.45, 0.45));
      m.rotation.set(rnd(0, 3.14), rnd(0, 3.14), 0);

      const maxLife = rnd(0.7, 1.05);
      const startScale = rnd(0.65, 1.0);
      m.scale.setScalar(startScale);

      this.pushParticle({
        m,
        mat,
        pooledType: 'smoke',
        kind: 'smoke',
        vx: rnd(-1.4, 1.4),
        vy: rnd(1.8, 3.8),
        vz: rnd(-1.4, 1.4),
        gravity: -0.6,
        drag: 1.4,
        life: maxLife,
        maxLife,
        startScale,
        endScale: startScale * rnd(2.2, 3.0),
        startOpacity: 0.56,
      });
    }

    this.triggerLightFlash(pos, isPlayerHeadshot ? 0xffd54f : 0xff6d00, isPlayerHeadshot ? 4.2 : 3.2, 0.24, density);
  }

  /**
   * Legendary Dimas Royale Real-Fire Shooting VFX:
   * Roaring fire-tongue muzzle blast + glowing golden embers at the bullet impact point!
   */
  public spawnLegendaryShotVfx(
    muzzlePos: THREE.Vector3,
    forwardDir: THREE.Vector3,
    impactPos: THREE.Vector3 | null,
    themeHex: number,
    density: ParticleDensityLevel = 2,
  ): void {
    const mult = QUALITY_MULTIPLIER[density];
    const muzzleFlames = Math.max(3, Math.round(6 * mult));
    const firePalette = [0xfff3b0, 0xfbbf24, 0xff6a00, themeHex];

    for (let i = 0; i < muzzleFlames; i++) {
      const col = firePalette[i % firePalette.length];
      const mat = this.acquireAdditiveMaterial(col, 0.98);
      const isCore = i % 2 === 0;
      const m = this.acquireMesh(isCore ? 'crystal' : 'spark', mat);
      m.position.copy(muzzlePos);
      const spd = rnd(10.5, 22.0);
      m.scale.setScalar(isCore ? 0.72 : 0.92);
      this.pushParticle({
        m,
        mat,
        pooledType: 'additive',
        kind: isCore ? 'crystal' : 'spark',
        vx: forwardDir.x * spd + rnd(-2.6, 2.6),
        vy: forwardDir.y * spd + rnd(-1.4, 2.4),
        vz: forwardDir.z * spd + rnd(-2.6, 2.6),
        gravity: 3.5,
        drag: 3.2,
        life: 0.2,
        maxLife: 0.2,
        startScale: isCore ? 0.78 : 0.95,
        endScale: 0.08,
        startOpacity: 0.98,
        spinX: rnd(8, 16),
        spinZ: rnd(8, 16),
      });
    }

    if (impactPos) {
      const impactCount = Math.max(4, Math.round(8 * mult));
      for (let i = 0; i < impactCount; i++) {
        const col = firePalette[i % firePalette.length];
        const mat = this.acquireAdditiveMaterial(col, 0.96);
        const m = this.acquireMesh(i < 2 ? 'crystal' : 'spark', mat);
        m.position.copy(impactPos);
        const ang = rnd(0, Math.PI * 2);
        const horiz = rnd(2.8, 8.2);
        this.pushParticle({
          m,
          mat,
          pooledType: 'additive',
          kind: i < 2 ? 'crystal' : 'spark',
          vx: Math.cos(ang) * horiz,
          vy: rnd(2.0, 6.4),
          vz: Math.sin(ang) * horiz,
          gravity: 14,
          drag: 2.0,
          life: 0.34,
          maxLife: 0.34,
          startScale: i < 2 ? 0.95 : 0.76,
          endScale: 0.08,
          startOpacity: 0.96,
          spinX: rnd(6, 14),
          spinZ: rnd(6, 14),
        });
      }
      this.triggerLightFlash(impactPos, themeHex, 4.0, 0.16, density);
    }
  }

  /**
   * Legendary Dimas Royale Enemy Death Animation (3D):
   * - Twin expanding molten-gold & fire shockwave rings on the ground
   * - Spiraling inferno flame pillar & golden embers shooting skyward
   * - Rising 3D luminous Golden Skull emblem ascending above the defeated enemy
   */
  public spawnLegendaryDeathAnimation(
    pos: THREE.Vector3,
    groundY: number,
    themeHex: number = 0xff6a00,
    density: ParticleDensityLevel = 2,
  ): void {
    const mult = QUALITY_MULTIPLIER[density];

    // 1. Twin expanding molten fire & golden shockwave rings
    const outerMat = this.acquireAdditiveMaterial(themeHex, 0.96);
    const outerRing = this.acquireMesh('shockwave', outerMat);
    outerRing.position.set(pos.x, groundY + 0.14, pos.z);
    outerRing.scale.setScalar(0.5);
    this.pushParticle({
      m: outerRing,
      mat: outerMat,
      pooledType: 'additive',
      kind: 'shockwave',
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      drag: 0,
      life: 0.75,
      maxLife: 0.75,
      startScale: 0.5,
      endScale: 6.4,
      startOpacity: 0.96,
    });

    const innerMat = this.acquireAdditiveMaterial(0xfde047, 0.94);
    const innerRing = this.acquireMesh('shockwave', innerMat);
    innerRing.position.set(pos.x, groundY + 0.22, pos.z);
    innerRing.scale.setScalar(0.3);
    this.pushParticle({
      m: innerRing,
      mat: innerMat,
      pooledType: 'additive',
      kind: 'shockwave',
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      drag: 0,
      life: 0.52,
      maxLife: 0.52,
      startScale: 0.3,
      endScale: 4.1,
      startOpacity: 0.94,
    });

    // 2. Spiraling upward inferno pillar of fire flames & golden sparks
    const flameCount = Math.max(12, Math.round(28 * mult));
    const infernoPalette = [0xff3d00, 0xff6a00, 0xfbbf24, 0xfff3b0, themeHex];
    for (let i = 0; i < flameCount; i++) {
      const col = infernoPalette[i % infernoPalette.length];
      const mat = this.acquireAdditiveMaterial(col, 0.98);
      const isFlameChunk = i % 3 !== 0;
      const m = this.acquireMesh(isFlameChunk ? 'crystal' : 'spark', mat);
      const ang = (i / flameCount) * Math.PI * 4 + rnd(-0.25, 0.25);
      const rad = rnd(0.18, 0.92);
      m.position.set(pos.x + Math.cos(ang) * rad, groundY + rnd(0.2, 1.35), pos.z + Math.sin(ang) * rad);
      const swirlSpd = rnd(2.2, 5.2);
      const maxLife = rnd(0.65, 1.25);
      const startSc = isFlameChunk ? rnd(1.05, 1.85) : rnd(0.9, 1.45);
      m.scale.setScalar(startSc);
      this.pushParticle({
        m,
        mat,
        pooledType: 'additive',
        kind: isFlameChunk ? 'crystal' : 'spark',
        vx: -Math.sin(ang) * swirlSpd + Math.cos(ang) * rnd(0.4, 1.8),
        vy: rnd(3.6, 8.8),
        vz: Math.cos(ang) * swirlSpd + Math.sin(ang) * rnd(0.4, 1.8),
        gravity: -1.4,
        drag: 1.05,
        life: maxLife,
        maxLife,
        startScale: startSc,
        endScale: 0.08,
        startOpacity: 0.98,
        spinX: rnd(5, 12),
        spinZ: rnd(5, 12),
      });
    }

    // 3. Dark volcanic scorched smoke plume
    const smokeCount = Math.max(3, Math.round(6 * mult));
    for (let i = 0; i < smokeCount; i++) {
      const mat = this.acquireSmokeMaterial(i % 2 === 0 ? 0x1c1917 : 0x451a03, 0.52);
      const m = this.acquireMesh('smoke', mat);
      m.position.set(pos.x + rnd(-0.5, 0.5), groundY + rnd(0.3, 1.1), pos.z + rnd(-0.5, 0.5));
      const startSc = rnd(0.7, 1.15);
      m.scale.setScalar(startSc);
      this.pushParticle({
        m,
        mat,
        pooledType: 'smoke',
        kind: 'smoke',
        vx: rnd(-1.1, 1.1),
        vy: rnd(2.2, 4.4),
        vz: rnd(-1.1, 1.1),
        gravity: -0.7,
        drag: 1.4,
        life: 0.95,
        maxLife: 0.95,
        startScale: startSc,
        endScale: startSc * 2.6,
        startOpacity: 0.52,
      });
    }

    // 4. Rising 3D Glowing Golden Skull Emblem above the eliminated enemy
    const skullMat = new THREE.SpriteMaterial({
      map: this.getGoldenSkullTexture(),
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const sprite = new THREE.Sprite(skullMat);
    const startY = groundY + 1.25;
    sprite.position.set(pos.x, startY, pos.z);
    sprite.scale.setScalar(0.4);
    sprite.frustumCulled = false;
    this.rootGroup.add(sprite);
    this.activeSkulls.push({
      sprite,
      mat: skullMat,
      life: 1.85,
      maxLife: 1.85,
      startY,
      riseH: 2.35,
      baseScale: 2.15,
    });

    this.triggerLightFlash(_lookTarget.set(pos.x, groundY + 1.5, pos.z), 0xffb300, 6.2, 0.45, density);
  }

  public spawnAirdropOpen(pos: THREE.Vector3, groundY: number, density: ParticleDensityLevel = 2): void {
    const mult = QUALITY_MULTIPLIER[density];
    const sparkCount = Math.max(10, Math.round(24 * mult));
    const mistCount = Math.max(2, Math.round(5 * mult));

    const outerMat = this.acquireAdditiveMaterial(0xffd54f, 0.9);
    const outerRing = this.acquireMesh('shockwave', outerMat);
    outerRing.position.set(pos.x, groundY + 0.14, pos.z);
    outerRing.scale.setScalar(0.8);
    this.pushParticle({
      m: outerRing,
      mat: outerMat,
      pooledType: 'additive',
      kind: 'shockwave',
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      drag: 0,
      life: 0.6,
      maxLife: 0.6,
      startScale: 0.8,
      endScale: 8.2,
      startOpacity: 0.9,
    });

    if (density >= 1) {
      const innerMat = this.acquireAdditiveMaterial(0x38bdf8, 0.78);
      const innerRing = this.acquireMesh('shockwave', innerMat);
      innerRing.position.set(pos.x, groundY + 0.17, pos.z);
      innerRing.scale.setScalar(0.5);
      this.pushParticle({
        m: innerRing,
        mat: innerMat,
        pooledType: 'additive',
        kind: 'shockwave',
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        drag: 0,
        life: 0.44,
        maxLife: 0.44,
        startScale: 0.5,
        endScale: 5.4,
        startOpacity: 0.78,
      });
    }

    const dropPalette = [0xffd54f, 0xffb300, 0xfff8e1, 0x38bdf8];
    for (let i = 0; i < sparkCount; i++) {
      const col = dropPalette[i % dropPalette.length];
      const mat = this.acquireAdditiveMaterial(col, 0.95);
      const m = this.acquireMesh('spark', mat);
      m.position.set(pos.x + rnd(-0.4, 0.4), groundY + rnd(0.4, 1.3), pos.z + rnd(-0.4, 0.4));

      const ang = rnd(0, Math.PI * 2);
      const horiz = rnd(2.2, 8.8);
      const vy = rnd(7.0, 14.5);
      const maxLife = rnd(0.65, 1.1);
      const scale = rnd(0.85, 1.45);
      m.scale.setScalar(scale);

      this.pushParticle({
        m,
        mat,
        pooledType: 'additive',
        kind: 'spark',
        vx: Math.cos(ang) * horiz,
        vy,
        vz: Math.sin(ang) * horiz,
        gravity: 15,
        drag: 1.1,
        life: maxLife,
        maxLife,
        startScale: scale,
        endScale: 0.2,
        startOpacity: 0.95,
      });
    }

    for (let i = 0; i < mistCount; i++) {
      const mat = this.acquireSmokeMaterial(0xfde68a, 0.42);
      const m = this.acquireMesh('smoke', mat);
      m.position.set(pos.x + rnd(-0.5, 0.5), groundY + rnd(0.3, 0.9), pos.z + rnd(-0.5, 0.5));

      const maxLife = rnd(0.65, 0.95);
      const startScale = rnd(0.75, 1.15);
      m.scale.setScalar(startScale);

      this.pushParticle({
        m,
        mat,
        pooledType: 'smoke',
        kind: 'smoke',
        vx: rnd(-1.2, 1.2),
        vy: rnd(2.4, 4.4),
        vz: rnd(-1.2, 1.2),
        gravity: -0.5,
        drag: 1.5,
        life: maxLife,
        maxLife,
        startScale,
        endScale: startScale * 2.5,
        startOpacity: 0.42,
      });
    }

    this.triggerLightFlash(_lookTarget.set(pos.x, groundY + 1.4, pos.z), 0xffd54f, 5.0, 0.38, density);
  }

  public update(dt: number): void {
    if (this.impactLightTimer > 0) {
      this.impactLightTimer -= dt;
      if (this.impactLightTimer <= 0) {
        this.impactLightTimer = 0;
        this.impactLight.intensity = 0;
      } else {
        this.impactLight.intensity = this.impactLightBaseIntensity * (this.impactLightTimer / this.impactLightDuration);
      }
    }

    for (let i = this.active.length - 1; i >= 0; i--) {
      const pt = this.active[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.releaseParticle(pt);
        this.active.splice(i, 1);
        continue;
      }

      const progress = 1 - pt.life / pt.maxLife;

      if (pt.kind === 'shockwave') {
        const eased = 1 - Math.pow(1 - progress, 2.2);
        const s = pt.startScale + (pt.endScale - pt.startScale) * eased;
        pt.m.scale.setScalar(s);
        pt.mat.opacity = pt.startOpacity * Math.pow(1 - progress, 1.5);
        continue;
      }

      if (pt.drag > 0) {
        const damp = Math.max(0, 1 - pt.drag * dt);
        pt.vx *= damp;
        pt.vz *= damp;
      }
      pt.vy -= pt.gravity * dt;

      pt.m.position.x += pt.vx * dt;
      pt.m.position.y += pt.vy * dt;
      pt.m.position.z += pt.vz * dt;

      const s = pt.startScale + (pt.endScale - pt.startScale) * progress;
      pt.m.scale.setScalar(Math.max(0.01, s));

      if (pt.kind === 'casing' || pt.kind === 'crystal') {
        pt.m.rotation.x += (pt.spinX || 12) * dt;
        pt.m.rotation.z += (pt.spinZ || 10) * dt;
        if (pt.kind === 'crystal') {
          pt.mat.opacity = pt.startOpacity * (1 - progress * progress);
        }
      } else if (pt.kind === 'spark') {
        _lookTarget.set(pt.m.position.x + pt.vx, pt.m.position.y + pt.vy, pt.m.position.z + pt.vz);
        pt.m.lookAt(_lookTarget);
        pt.mat.opacity = pt.startOpacity * (1 - progress * progress);
      } else if (pt.kind === 'smoke') {
        pt.m.rotation.y += dt * 0.9;
        pt.mat.opacity = pt.startOpacity * (1 - progress);
      }
    }

    // Update rising 3D Golden Skull death animation sprites
    for (let i = this.activeSkulls.length - 1; i >= 0; i--) {
      const sk = this.activeSkulls[i];
      sk.life -= dt;
      if (sk.life <= 0) {
        this.rootGroup.remove(sk.sprite);
        sk.mat.dispose();
        this.activeSkulls.splice(i, 1);
        continue;
      }
      const p = 1 - sk.life / sk.maxLife;
      const easeOut = 1 - Math.pow(1 - p, 2.4);
      sk.sprite.position.y = sk.startY + sk.riseH * easeOut;
      const popIn = p < 0.16 ? 0.35 + (p / 0.16) * 0.78 : 1.13 + Math.sin(p * 14) * 0.06;
      sk.sprite.scale.setScalar(sk.baseScale * popIn);
      sk.mat.opacity = p < 0.65 ? 1.0 : Math.max(0, 1 - (p - 0.65) / 0.35);
    }
  }

  public clear(): void {
    for (const pt of this.active) {
      this.releaseParticle(pt);
    }
    this.active = [];
    for (const sk of this.activeSkulls) {
      this.rootGroup.remove(sk.sprite);
      sk.mat.dispose();
    }
    this.activeSkulls = [];
    this.impactLightTimer = 0;
    this.impactLight.intensity = 0;
  }

  public dispose(): void {
    this.clear();
    this.scene.remove(this.rootGroup);
    this.scene.remove(this.impactLight);
    this.cubeGeo.dispose();
    this.sparkGeo.dispose();
    this.crystalGeo.dispose();
    this.casingGeo.dispose();
    this.smokeGeo.dispose();
    this.ringGeo.dispose();
    if (this.goldenSkullTex) {
      this.goldenSkullTex.dispose();
      this.goldenSkullTex = null;
    }
    for (const mat of this.opaqueCache.values()) mat.dispose();
    this.opaqueCache.clear();
    for (const mat of this.additivePool) mat.dispose();
    this.additivePool = [];
    for (const mat of this.smokePool) mat.dispose();
    this.smokePool = [];
  }
}
