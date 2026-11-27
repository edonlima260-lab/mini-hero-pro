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
    if (this.active.length < this.maxActive) return;
    // Recycle oldest particle immediately so FPS stays rock solid during heavy firefights
    const oldest = this.active.shift();
    if (oldest) this.releaseParticle(oldest);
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

    if (effectType === 'fire_flame' || effectType === 'dragon_fire') {
      const palette = [0xff4500, 0xff8c00, 0xfde047, color];
      for (let i = 0; i < burst; i++) {
        const col = palette[(Math.random() * palette.length) | 0];
        const mat = this.acquireAdditiveMaterial(col, 0.92);
        const m = this.acquireMesh(i === 0 ? 'crystal' : 'spark', mat);
        m.position.set(pos.x + rnd(-0.22, 0.22), pos.y + rnd(-0.06, 0.12), pos.z + rnd(-0.22, 0.22));
        this.pushParticle({
          m,
          mat,
          pooledType: 'additive',
          kind: i === 0 ? 'crystal' : 'spark',
          vx: rnd(-0.32, 0.32),
          vy: rnd(0.85, 1.75),
          vz: rnd(-0.32, 0.32),
          gravity: -0.65,
          drag: 1.1,
          life: rnd(0.32, 0.48),
          maxLife: 0.48,
          startScale: i === 0 ? 0.65 : 0.45,
          endScale: 0.04,
          startOpacity: 0.92,
          spinX: rnd(4, 10),
          spinZ: rnd(4, 10),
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
  ): void {
    const mult = QUALITY_MULTIPLIER[density];
    const sparkCount = Math.max(2, Math.round((isActorHit ? (isHeadshot ? 7 : 4) : 4) * mult));
    for (let i = 0; i < sparkCount; i++) {
      const col = isActorHit
        ? isHeadshot
          ? i % 2 === 0
            ? 0xfde047
            : 0xf97316
          : i % 2 === 0
            ? 0xf87171
            : 0xdc2626
        : i % 2 === 0
          ? 0xfde68a
          : 0xf59e0b;
      const mat = this.acquireAdditiveMaterial(col, 0.94);
      const m = this.acquireMesh('spark', mat);
      m.position.copy(pos);
      const ang = rnd(0, Math.PI * 2);
      const horiz = rnd(2.2, isHeadshot ? 7.5 : 5.2);
      const vy = rnd(1.5, 5.5);
      this.pushParticle({
        m,
        mat,
        pooledType: 'additive',
        kind: 'spark',
        vx: Math.cos(ang) * horiz,
        vy,
        vz: Math.sin(ang) * horiz,
        gravity: 16,
        drag: 2.2,
        life: 0.24,
        maxLife: 0.24,
        startScale: isHeadshot ? 0.85 : 0.62,
        endScale: 0.1,
        startOpacity: 0.94,
      });
    }
    if (!isActorHit && density >= 1) {
      const dustMat = this.acquireSmokeMaterial(0x94a3b8, 0.34);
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
        gravity: 0.5,
        drag: 2.0,
        life: 0.34,
        maxLife: 0.34,
        startScale: 0.24,
        endScale: 0.85,
        startOpacity: 0.34,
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
  }

  public clear(): void {
    for (const pt of this.active) {
      this.releaseParticle(pt);
    }
    this.active = [];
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
    for (const mat of this.opaqueCache.values()) mat.dispose();
    this.opaqueCache.clear();
    for (const mat of this.additivePool) mat.dispose();
    this.additivePool = [];
    for (const mat of this.smokePool) mat.dispose();
    this.smokePool = [];
  }
}
