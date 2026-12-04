import * as THREE from 'three';

const _dummy = new THREE.Object3D();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
const _up = new THREE.Vector3(0, 1, 0);
const _fwd = new THREE.Vector3(0, 0, 1);
const _nrm = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _col = new THREE.Color();
const _emberCol = new THREE.Color(0xff7b29);

interface BouncingShell {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  bounces: number;
  life: number;
  maxLife: number;
  scaleX: number;
  scaleY: number;
}

interface PuffParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  scale0: number;
  scale1: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

interface SplinterChip {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  life: number;
  maxLife: number;
  sx: number;
  sy: number;
  sz: number;
}

interface WaterRipple {
  active: boolean;
  x: number;
  y: number;
  z: number;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface FootprintRecord {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  mirror: number;
  life: number;
  maxLife: number;
}

interface AmbientMote {
  ox: number;
  oy: number;
  oz: number;
  phase: number;
  speed: number;
  scale: number;
}

function makeBulletHoleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    // Outer scorch/dust halo
    const outer = ctx.createRadialGradient(64, 64, 10, 64, 64, 58);
    outer.addColorStop(0, 'rgba(12, 10, 8, 0.96)');
    outer.addColorStop(0.28, 'rgba(28, 24, 20, 0.88)');
    outer.addColorStop(0.55, 'rgba(58, 52, 44, 0.42)');
    outer.addColorStop(1, 'rgba(40, 36, 32, 0)');
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, 128, 128);

    // Radial micro-cracks
    ctx.strokeStyle = 'rgba(18, 16, 14, 0.72)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.22;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 10, 64 + Math.sin(a) * 10);
      ctx.lineTo(64 + Math.cos(a + 0.08) * 34, 64 + Math.sin(a + 0.08) * 34);
      ctx.lineTo(64 + Math.cos(a - 0.06) * 50, 64 + Math.sin(a - 0.06) * 50);
      ctx.stroke();
    }

    // Core dark bullet cavity
    const core = ctx.createRadialGradient(64, 64, 1, 64, 64, 15);
    core.addColorStop(0, 'rgba(4, 4, 4, 1)');
    core.addColorStop(0.7, 'rgba(18, 16, 14, 0.95)');
    core.addColorStop(1, 'rgba(42, 38, 34, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(64, 64, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTireTrackTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 128);
    // Soft rubber skid band with chevron tread ribs
    const grad = ctx.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0, 'rgba(20, 18, 16, 0)');
    grad.addColorStop(0.18, 'rgba(22, 20, 18, 0.56)');
    grad.addColorStop(0.5, 'rgba(18, 16, 14, 0.64)');
    grad.addColorStop(0.82, 'rgba(22, 20, 18, 0.56)');
    grad.addColorStop(1, 'rgba(20, 18, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 128);

    ctx.fillStyle = 'rgba(10, 9, 8, 0.34)';
    for (let y = 4; y < 124; y += 16) {
      ctx.fillRect(12, y, 16, 7);
      ctx.fillRect(36, y + 5, 16, 7);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFootprintTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 128);
    ctx.fillStyle = 'rgba(28, 22, 16, 0.56)';
    // Forefoot sole
    ctx.beginPath();
    ctx.ellipse(32, 42, 17, 29, 0, 0, Math.PI * 2);
    ctx.fill();
    // Heel sole
    ctx.beginPath();
    ctx.ellipse(32, 96, 13, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tread lugs
    ctx.fillStyle = 'rgba(16, 12, 8, 0.42)';
    for (let y = 22; y <= 62; y += 10) {
      ctx.fillRect(18, y, 28, 4);
    }
    ctx.fillRect(21, 90, 22, 5);
    ctx.fillRect(22, 102, 20, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRippleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    const drawRing = (r: number, lw: number, alpha: number) => {
      ctx.strokeStyle = `rgba(225, 245, 255, ${alpha})`;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(64, 64, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    drawRing(54, 4.5, 0.72);
    drawRing(38, 3.0, 0.48);
    drawRing(22, 2.0, 0.28);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Zero-GC Instanced Realism VFX System:
 * - Persistent surface-aligned bullet impact decals
 * - Physics-bouncing ejected brass shell casings with surface bounce callback
 * - Instanced volumetric puffs (hot barrel heat-smoke, vehicle hood smoke/embers, tire dust & water spray)
 * - Instanced flying wooden crate splinters
 * - Persistent vehicle tire tracks & terrain footprints
 * - Expanding concentric lake water ripples
 */
export class RealismEffectsSystem {
  private root: THREE.Group;

  // 1. Bullet impact decals
  private decalMesh: THREE.InstancedMesh;
  private decalCap: number;
  private decalCursor = 0;

  // 2. Bouncing brass shell casings
  private shellMesh: THREE.InstancedMesh;
  private shells: BouncingShell[] = [];
  private shellCap: number;
  private shellCursor = 0;

  // 3. Soft instanced puffs (barrel smoke, vehicle damage smoke, tire dust, water spray)
  private puffMesh: THREE.InstancedMesh;
  private puffs: PuffParticle[] = [];
  private puffCap: number;
  private puffCursor = 0;

  // 4. Wood splinters (destructible cover crates & wood penetration)
  private splinterMesh: THREE.InstancedMesh;
  private splinters: SplinterChip[] = [];
  private splinterCap: number;
  private splinterCursor = 0;

  // 5. Tire tracks
  private trackMesh: THREE.InstancedMesh;
  private trackCap: number;
  private trackCursor = 0;

  // 6. Footprints
  private footMesh: THREE.InstancedMesh;
  private footprints: FootprintRecord[] = [];
  private footCap: number;
  private footCursor = 0;
  private footParity = 0;

  // 7. Water ripples
  private rippleMesh: THREE.InstancedMesh;
  private ripples: WaterRipple[] = [];
  private rippleCap: number;
  private rippleCursor = 0;

  // 8. Atmospheric floating dust / sun motes / late-zone embers (1 single draw call)
  private moteMesh: THREE.InstancedMesh;
  private moteMat: THREE.MeshBasicMaterial;
  private motes: AmbientMote[] = [];
  private moteCap: number;
  private moteTime = 0;

  private textures: THREE.Texture[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor(scene: THREE.Scene, isMobile: boolean) {
    this.root = new THREE.Group();
    this.root.name = 'RealismEffectsRoot';
    scene.add(this.root);

    this.decalCap = isMobile ? 48 : 96;
    this.shellCap = isMobile ? 24 : 48;
    this.puffCap = isMobile ? 64 : 128;
    this.splinterCap = isMobile ? 28 : 56;
    this.trackCap = isMobile ? 80 : 160;
    this.footCap = isMobile ? 32 : 64;
    this.rippleCap = isMobile ? 18 : 36;
    this.moteCap = isMobile ? 22 : 48;

    // 1. Bullet decals
    const bulletTex = makeBulletHoleTexture();
    const decalGeo = new THREE.PlaneGeometry(0.19, 0.19);
    const decalMat = new THREE.MeshBasicMaterial({
      map: bulletTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.decalMesh = new THREE.InstancedMesh(decalGeo, decalMat, this.decalCap);
    this.decalMesh.frustumCulled = false;
    this.decalMesh.renderOrder = 2;
    this.root.add(this.decalMesh);

    // 2. Bouncing brass shells
    const shellGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.056, 6);
    shellGeo.rotateZ(Math.PI / 2);
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xe6b84c,
      metalness: 0.88,
      roughness: 0.24,
    });
    this.shellMesh = new THREE.InstancedMesh(shellGeo, shellMat, this.shellCap);
    this.shellMesh.frustumCulled = false;
    this.root.add(this.shellMesh);
    for (let i = 0; i < this.shellCap; i++) {
      this.shells.push({
        active: false,
        x: 0, y: -100, z: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        vrx: 0, vry: 0, vrz: 0,
        bounces: 0, life: 0, maxLife: 1,
        scaleX: 1, scaleY: 1,
      });
    }

    // 3. Soft puffs (vertex-colored / instanceColor volumetric puffs)
    const puffGeo = new THREE.IcosahedronGeometry(0.24, 1);
    const puffMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, this.puffCap);
    this.puffMesh.frustumCulled = false;
    this.puffMesh.renderOrder = 4;
    this.root.add(this.puffMesh);
    for (let i = 0; i < this.puffCap; i++) {
      this.puffs.push({
        active: false,
        x: 0, y: -100, z: 0,
        vx: 0, vy: 0, vz: 0,
        gravity: 0, drag: 0.96,
        scale0: 0.2, scale1: 1,
        life: 0, maxLife: 1,
        r: 0.8, g: 0.8, b: 0.8,
      });
      this.puffMesh.setColorAt(i, _col.setRGB(0.85, 0.85, 0.85));
    }

    // 4. Wood splinters
    const splinterGeo = new THREE.BoxGeometry(0.08, 0.035, 0.34);
    const splinterMat = new THREE.MeshStandardMaterial({
      color: 0x9c6b3b,
      roughness: 0.9,
      metalness: 0.02,
    });
    this.splinterMesh = new THREE.InstancedMesh(splinterGeo, splinterMat, this.splinterCap);
    this.splinterMesh.frustumCulled = false;
    this.root.add(this.splinterMesh);
    for (let i = 0; i < this.splinterCap; i++) {
      this.splinters.push({
        active: false,
        x: 0, y: -100, z: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        vrx: 0, vry: 0,
        life: 0, maxLife: 1,
        sx: 1, sy: 1, sz: 1,
      });
    }

    // 5. Vehicle tire tracks
    const trackTex = makeTireTrackTexture();
    const trackGeo = new THREE.PlaneGeometry(0.42, 1.35);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMat = new THREE.MeshBasicMaterial({
      map: trackTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.trackMesh = new THREE.InstancedMesh(trackGeo, trackMat, this.trackCap);
    this.trackMesh.frustumCulled = false;
    this.trackMesh.renderOrder = 2;
    this.root.add(this.trackMesh);

    // 6. Boot footprints
    const footTex = makeFootprintTexture();
    const footGeo = new THREE.PlaneGeometry(0.24, 0.44);
    footGeo.rotateX(-Math.PI / 2);
    const footMat = new THREE.MeshBasicMaterial({
      map: footTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.footMesh = new THREE.InstancedMesh(footGeo, footMat, this.footCap);
    this.footMesh.frustumCulled = false;
    this.footMesh.renderOrder = 2;
    this.root.add(this.footMesh);
    for (let i = 0; i < this.footCap; i++) {
      this.footprints.push({
        active: false, x: 0, y: -100, z: 0, yaw: 0, mirror: 1, life: 0, maxLife: 16,
      });
    }

    // 7. Concentric water ripples
    const rippleTex = makeRippleTexture();
    const rippleGeo = new THREE.PlaneGeometry(1, 1);
    rippleGeo.rotateX(-Math.PI / 2);
    const rippleMat = new THREE.MeshBasicMaterial({
      map: rippleTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.rippleMesh = new THREE.InstancedMesh(rippleGeo, rippleMat, this.rippleCap);
    this.rippleMesh.frustumCulled = false;
    this.rippleMesh.renderOrder = 3;
    this.root.add(this.rippleMesh);
    for (let i = 0; i < this.rippleCap; i++) {
      this.ripples.push({
        active: false, x: 0, y: -100, z: 0, life: 0, maxLife: 1, maxRadius: 2,
      });
    }

    // 8. Atmospheric sunlit dust motes / late-circle embers (ultra-light 1 draw call)
    const moteGeo = new THREE.OctahedronGeometry(0.038, 0);
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0xfff0cc,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.moteMat = moteMat;
    this.moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, this.moteCap);
    this.moteMesh.frustumCulled = false;
    this.moteMesh.renderOrder = 3;
    this.root.add(this.moteMesh);
    for (let i = 0; i < this.moteCap; i++) {
      this.motes.push({
        ox: (Math.random() - 0.5) * 26,
        oy: 0.4 + Math.random() * 6.5,
        oz: (Math.random() - 0.5) * 26,
        phase: Math.random() * Math.PI * 2,
        speed: 0.45 + Math.random() * 0.9,
        scale: 0.55 + Math.random() * 0.95,
      });
    }

    this.textures.push(bulletTex, trackTex, footTex, rippleTex);
    this.geometries.push(decalGeo, shellGeo, puffGeo, splinterGeo, trackGeo, footGeo, rippleGeo, moteGeo);
    this.materials.push(decalMat, shellMat, puffMat, splinterMat, trackMat, footMat, rippleMat, moteMat);
    this.clear();
  }

  public clear(): void {
    for (let i = 0; i < this.decalCap; i++) this.decalMesh.setMatrixAt(i, _zeroMat);
    this.decalMesh.instanceMatrix.needsUpdate = true;
    this.decalCursor = 0;

    for (let i = 0; i < this.shellCap; i++) {
      this.shells[i].active = false;
      this.shellMesh.setMatrixAt(i, _zeroMat);
    }
    this.shellMesh.instanceMatrix.needsUpdate = true;
    this.shellCursor = 0;

    for (let i = 0; i < this.puffCap; i++) {
      this.puffs[i].active = false;
      this.puffMesh.setMatrixAt(i, _zeroMat);
    }
    this.puffMesh.instanceMatrix.needsUpdate = true;
    this.puffCursor = 0;

    for (let i = 0; i < this.splinterCap; i++) {
      this.splinters[i].active = false;
      this.splinterMesh.setMatrixAt(i, _zeroMat);
    }
    this.splinterMesh.instanceMatrix.needsUpdate = true;
    this.splinterCursor = 0;

    for (let i = 0; i < this.trackCap; i++) this.trackMesh.setMatrixAt(i, _zeroMat);
    this.trackMesh.instanceMatrix.needsUpdate = true;
    this.trackCursor = 0;

    for (let i = 0; i < this.footCap; i++) {
      this.footprints[i].active = false;
      this.footMesh.setMatrixAt(i, _zeroMat);
    }
    this.footMesh.instanceMatrix.needsUpdate = true;
    this.footCursor = 0;

    for (let i = 0; i < this.rippleCap; i++) {
      this.ripples[i].active = false;
      this.rippleMesh.setMatrixAt(i, _zeroMat);
    }
    this.rippleMesh.instanceMatrix.needsUpdate = true;
    this.rippleCursor = 0;
  }

  /**
   * Places a surface-aligned bullet impact hole decal with slight normal offset to avoid Z-fighting.
   */
  public spawnBulletDecal(x: number, y: number, z: number, nx: number, ny: number, nz: number, scale = 1.0): void {
    const idx = this.decalCursor;
    this.decalCursor = (this.decalCursor + 1) % this.decalCap;
    _nrm.set(nx, ny, nz);
    if (_nrm.lengthSq() < 0.01) _nrm.set(0, 1, 0);
    else _nrm.normalize();

    _q.setFromUnitVectors(_fwd, _nrm);
    _dummy.position.set(x + _nrm.x * 0.016, y + _nrm.y * 0.016, z + _nrm.z * 0.016);
    _dummy.quaternion.copy(_q);
    _dummy.rotateZ(Math.random() * Math.PI * 2);
    const s = scale * (0.82 + Math.random() * 0.42);
    _dummy.scale.set(s, s, s);
    _dummy.updateMatrix();
    this.decalMesh.setMatrixAt(idx, _dummy.matrix);
    this.decalMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Ejects a physical brass shell casing that arcs, tumbles, and bounces on terrain/floors.
   */
  public spawnBrassShell(
    x: number,
    y: number,
    z: number,
    rightX: number,
    rightZ: number,
    fwdX: number,
    fwdZ: number,
    isShotgun = false,
    isSniper = false,
  ): void {
    const idx = this.shellCursor;
    this.shellCursor = (this.shellCursor + 1) % this.shellCap;
    const s = this.shells[idx];
    const sideSpd = 1.7 + Math.random() * 1.35;
    const backSpd = -0.35 - Math.random() * 0.55;
    s.active = true;
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = rightX * sideSpd + fwdX * backSpd + (Math.random() - 0.5) * 0.4;
    s.vy = 1.35 + Math.random() * 0.95;
    s.vz = rightZ * sideSpd + fwdZ * backSpd + (Math.random() - 0.5) * 0.4;
    s.rx = Math.random() * 6.28;
    s.ry = Math.random() * 6.28;
    s.rz = Math.random() * 6.28;
    s.vrx = (Math.random() - 0.5) * 26;
    s.vry = (Math.random() - 0.5) * 22;
    s.vrz = (Math.random() - 0.5) * 28;
    s.bounces = 0;
    s.life = 0;
    s.maxLife = 5.5 + Math.random() * 2.0;
    s.scaleX = isShotgun ? 1.55 : isSniper ? 1.45 : 1.0;
    s.scaleY = isShotgun ? 1.6 : isSniper ? 1.25 : 1.0;
  }

  /**
   * Spawns a lightweight instanced volumetric puff (barrel heat-smoke, hood smoke, tire dust, water spray).
   */
  public spawnPuff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    scale0: number,
    scale1: number,
    maxLife: number,
    colorHex: number,
    gravity = 0,
    drag = 0.94,
  ): void {
    const idx = this.puffCursor;
    this.puffCursor = (this.puffCursor + 1) % this.puffCap;
    const pf = this.puffs[idx];
    pf.active = true;
    pf.x = x;
    pf.y = y;
    pf.z = z;
    pf.vx = vx;
    pf.vy = vy;
    pf.vz = vz;
    pf.gravity = gravity;
    pf.drag = drag;
    pf.scale0 = scale0;
    pf.scale1 = scale1;
    pf.life = 0;
    pf.maxLife = maxLife;
    _col.setHex(colorHex);
    pf.r = _col.r;
    pf.g = _col.g;
    pf.b = _col.b;
    this.puffMesh.setColorAt(idx, _col);
    if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
  }

  /**
   * Emits rising hot-barrel gunsmoke wisp from muzzle after firing bursts.
   */
  public spawnBarrelSmoke(x: number, y: number, z: number, windX = 0.2): void {
    this.spawnPuff(
      x + (Math.random() - 0.5) * 0.04,
      y + 0.02,
      z + (Math.random() - 0.5) * 0.04,
      windX * 0.35 + (Math.random() - 0.5) * 0.16,
      0.55 + Math.random() * 0.35,
      (Math.random() - 0.5) * 0.16,
      0.16,
      0.68,
      0.85 + Math.random() * 0.45,
      0xdce2e8,
      0.22,
      0.95,
    );
  }

  /**
   * Emits vehicle tire dust, mud spray, or wet asphalt mist behind rear wheels.
   */
  public spawnTireSpray(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    surface: 'road' | 'grass' | 'sand' | 'water' | 'wood' | 'snow' | 'metal',
    isWet: boolean,
  ): void {
    const color =
      surface === 'water'
        ? 0xd6f1ff
        : surface === 'sand'
          ? 0xd2ba8c
          : surface === 'snow'
            ? 0xf0f6ff
            : isWet
              ? 0xb8cad8
              : 0x8f7d63;
    const isWater = surface === 'water';
    this.spawnPuff(
      x + (Math.random() - 0.5) * 0.25,
      y + 0.14,
      z + (Math.random() - 0.5) * 0.25,
      vx * 0.25 + (Math.random() - 0.5) * 1.4,
      isWater ? 1.8 + Math.random() * 1.4 : 0.75 + Math.random() * 0.85,
      vz * 0.25 + (Math.random() - 0.5) * 1.4,
      isWater ? 0.35 : 0.42,
      isWater ? 1.15 : 1.65,
      isWater ? 0.55 : 0.78,
      color,
      isWater ? -5.5 : 0.35,
      0.92,
    );
  }

  /**
   * Emits vehicle engine damage smoke (+ orange flame embers under 30% HP).
   */
  public spawnVehicleDamageSmoke(x: number, y: number, z: number, hpRatio: number): void {
    const isCritical = hpRatio < 0.32;
    const smokeCol = isCritical ? 0x22201e : hpRatio < 0.52 ? 0x5c5b58 : 0xb2b6ba;
    this.spawnPuff(
      x + (Math.random() - 0.5) * 0.35,
      y,
      z + (Math.random() - 0.5) * 0.35,
      (Math.random() - 0.5) * 0.7,
      1.6 + Math.random() * 1.2,
      (Math.random() - 0.5) * 0.7,
      0.42,
      isCritical ? 2.1 : 1.55,
      1.05 + Math.random() * 0.45,
      smokeCol,
      0.45,
      0.94,
    );
    if (isCritical && Math.random() < 0.65) {
      this.spawnPuff(
        x + (Math.random() - 0.5) * 0.22,
        y - 0.05,
        z + (Math.random() - 0.5) * 0.22,
        (Math.random() - 0.5) * 0.6,
        1.9 + Math.random() * 1.1,
        (Math.random() - 0.5) * 0.6,
        0.24,
        0.72,
        0.38,
        0xff6b1a,
        0.6,
        0.9,
      );
    }
  }

  /**
   * Stamps a persistent vehicle tire skid/dirt track on the terrain surface.
   */
  public spawnTireTrack(x: number, y: number, z: number, yaw: number, widthScale = 1.0): void {
    const idx = this.trackCursor;
    this.trackCursor = (this.trackCursor + 1) % this.trackCap;
    _dummy.position.set(x, y + 0.032, z);
    _dummy.rotation.set(0, yaw, 0);
    _dummy.scale.set(widthScale, 1, 1);
    _dummy.updateMatrix();
    this.trackMesh.setMatrixAt(idx, _dummy.matrix);
    this.trackMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Stamps a temporary boot footprint on sand, shoreline, or rain-soaked mud.
   */
  public spawnFootprint(x: number, y: number, z: number, yaw: number): void {
    const idx = this.footCursor;
    this.footCursor = (this.footCursor + 1) % this.footCap;
    this.footParity = (this.footParity + 1) & 1;
    const side = this.footParity === 0 ? -0.14 : 0.14;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const fp = this.footprints[idx];
    fp.active = true;
    fp.x = x + rx * side;
    fp.y = y + 0.028;
    fp.z = z + rz * side;
    fp.yaw = yaw;
    fp.mirror = this.footParity === 0 ? 1 : -1;
    fp.life = 0;
    fp.maxLife = 18;
    _dummy.position.set(fp.x, fp.y, fp.z);
    _dummy.rotation.set(0, fp.yaw, 0);
    _dummy.scale.set(fp.mirror, 1, 1);
    _dummy.updateMatrix();
    this.footMesh.setMatrixAt(idx, _dummy.matrix);
    this.footMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Spawns expanding concentric water ripples + splash droplets on water impact.
   */
  public spawnWaterSplash(x: number, y: number, z: number, strength = 1.0): void {
    const idx = this.rippleCursor;
    this.rippleCursor = (this.rippleCursor + 1) % this.rippleCap;
    const rp = this.ripples[idx];
    rp.active = true;
    rp.x = x;
    rp.y = y + 0.04;
    rp.z = z;
    rp.life = 0;
    rp.maxLife = 0.95 + strength * 0.45;
    rp.maxRadius = 1.4 + strength * 1.9;

    const dropCount = strength > 1.2 ? 4 : 2;
    for (let i = 0; i < dropCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.9 + Math.random() * 1.6) * strength;
      this.spawnPuff(
        x + Math.cos(ang) * 0.15,
        y + 0.12,
        z + Math.sin(ang) * 0.15,
        Math.cos(ang) * spd,
        (1.8 + Math.random() * 1.6) * Math.min(1.6, strength),
        Math.sin(ang) * spd,
        0.18 * strength,
        0.52 * strength,
        0.48,
        0xd8f3ff,
        -8.2,
        0.94,
      );
    }
  }

  /**
   * Spawns flying physical wood splinters when bullets penetrate wood or shatter wooden cover crates.
   */
  public spawnWoodSplinters(x: number, y: number, z: number, count = 10, burstSpeed = 4.2): void {
    const n = Math.min(count, 16);
    for (let i = 0; i < n; i++) {
      const idx = this.splinterCursor;
      this.splinterCursor = (this.splinterCursor + 1) % this.splinterCap;
      const sp = this.splinters[idx];
      const ang = Math.random() * Math.PI * 2;
      const spd = burstSpeed * (0.45 + Math.random() * 0.85);
      sp.active = true;
      sp.x = x + (Math.random() - 0.5) * 0.45;
      sp.y = y + (Math.random() - 0.5) * 0.45;
      sp.z = z + (Math.random() - 0.5) * 0.45;
      sp.vx = Math.cos(ang) * spd;
      sp.vy = 2.0 + Math.random() * 3.4;
      sp.vz = Math.sin(ang) * spd;
      sp.rx = Math.random() * 6.28;
      sp.ry = Math.random() * 6.28;
      sp.rz = Math.random() * 6.28;
      sp.vrx = (Math.random() - 0.5) * 18;
      sp.vry = (Math.random() - 0.5) * 16;
      sp.life = 0;
      sp.maxLife = 1.6 + Math.random() * 0.9;
      sp.sx = 0.65 + Math.random() * 0.8;
      sp.sy = 0.65 + Math.random() * 0.7;
      sp.sz = 0.7 + Math.random() * 1.1;
    }
    this.spawnPuff(x, y, z, 0, 0.9, 0, 0.55, 1.7, 0.65, 0xb89668, 0.2, 0.91);
  }

  /**
   * Emits lightweight terrain dust puffs on hard sprint steps, sudden braking, slides, or high landings.
   */
  public spawnFootDust(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    surface: 'road' | 'grass' | 'sand' | 'water' | 'wood' | 'snow' | 'metal',
    strength = 1.0,
  ): void {
    if (surface === 'water') {
      this.spawnWaterSplash(x, y, z, strength * 0.95);
      return;
    }
    if (surface === 'metal' || surface === 'wood') return;
    const color =
      surface === 'sand'
        ? 0xd6bd8d
        : surface === 'snow'
          ? 0xedf6ff
          : surface === 'road'
            ? 0x9ca3af
            : 0x8d7b60;
    const count = strength > 1.35 ? 3 : 1;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spread = strength > 1.35 ? 1.45 * strength : 0.45;
      this.spawnPuff(
        x + (Math.random() - 0.5) * 0.26,
        y + 0.08,
        z + (Math.random() - 0.5) * 0.26,
        vx * 0.16 + Math.cos(ang) * spread,
        (0.42 + Math.random() * 0.48) * Math.min(1.6, strength),
        vz * 0.16 + Math.sin(ang) * spread,
        0.22 * Math.min(1.5, strength),
        0.82 * Math.min(1.8, strength),
        0.48 + Math.random() * 0.25,
        color,
        0.18,
        0.92,
      );
    }
  }

  /**
   * Spawns surface-aware bullet impact material plumes (cement cloud, dirt clod, hot metal smoke, sawdust, or water splash).
   */
  public spawnSurfaceImpact(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    surface: 'road' | 'grass' | 'sand' | 'water' | 'wood' | 'snow' | 'metal',
  ): void {
    if (surface === 'water') {
      this.spawnWaterSplash(x, y, z, 0.95);
      return;
    }
    if (surface === 'wood') {
      this.spawnWoodSplinters(x, y, z, 3, 2.5);
      return;
    }
    const color =
      surface === 'metal'
        ? 0xffc870
        : surface === 'sand'
          ? 0xd9c293
          : surface === 'snow'
            ? 0xf2f8ff
            : surface === 'grass'
              ? 0x7b694e
              : 0xb4bac2;
    const puffCount = surface === 'metal' ? 1 : 2;
    for (let i = 0; i < puffCount; i++) {
      this.spawnPuff(
        x + nx * 0.05,
        y + ny * 0.05,
        z + nz * 0.05,
        nx * (1.2 + Math.random() * 1.1) + (Math.random() - 0.5) * 0.7,
        ny * (0.9 + Math.random() * 0.9) + 0.45,
        nz * (1.2 + Math.random() * 1.1) + (Math.random() - 0.5) * 0.7,
        surface === 'metal' ? 0.14 : 0.22,
        surface === 'metal' ? 0.48 : 0.85,
        surface === 'metal' ? 0.26 : 0.48,
        color,
        surface === 'grass' || surface === 'sand' ? -2.2 : 0.25,
        0.91,
      );
    }
  }

  /**
   * Updates atmospheric floating dust / sun motes / late-Safe-Zone embers in a single zero-GC pass.
   */
  public updateAmbientMotes(
    dt: number,
    cx: number,
    cy: number,
    cz: number,
    windX: number,
    lateTension: number,
    visible: boolean,
  ): void {
    this.moteMesh.visible = visible;
    if (!visible) return;
    this.moteTime += dt;

    // Tint shifts smoothly from warm golden sunlit dust -> fiery late-circle embers
    if (lateTension > 0.25) {
      _col.setHex(0xfff0cc).lerp(_emberCol, Math.min(1, (lateTension - 0.25) * 1.35));
      this.moteMat.color.copy(_col);
      this.moteMat.opacity = 0.34 + lateTension * 0.24;
    } else {
      this.moteMat.color.setHex(0xfff0cc);
      this.moteMat.opacity = 0.28;
    }

    const span = 26;
    const half = span * 0.5;
    const t = this.moteTime;
    const rise = 0.14 + lateTension * 0.52;

    for (let i = 0; i < this.moteCap; i++) {
      const m = this.motes[i];
      m.ox += (windX * 0.45 + Math.sin(t * 0.6 + m.phase) * 0.18) * dt;
      m.oy += (rise + Math.cos(t * 0.8 + m.phase) * 0.12) * dt;
      m.oz += Math.cos(t * 0.55 + m.phase) * 0.16 * dt;

      // Wrap seamlessly around player box
      const wx = ((((m.ox - cx + half) % span) + span) % span) - half + cx;
      const wz = ((((m.oz - cz + half) % span) + span) % span) - half + cz;
      const wy = cy - 0.6 + ((((m.oy) % 7.0) + 7.0) % 7.0);

      const pulse = 0.65 + 0.35 * Math.sin(t * (2.0 + m.speed) + m.phase);
      _dummy.position.set(wx, wy, wz);
      _dummy.rotation.set(t * m.speed, t * 0.7, m.phase);
      _dummy.scale.setScalar(m.scale * pulse * (1 + lateTension * 0.35));
      _dummy.updateMatrix();
      this.moteMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.moteMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Steps all active physical shells, puffs, splinters, footprints, and ripples (zero heap allocations).
   */
  public update(
    dt: number,
    sampleGroundY: (x: number, z: number, refY: number) => number,
    onShellBounce?: (x: number, y: number, z: number) => void,
  ): void {
    // 1. Update bouncing brass shells
    let shellDirty = false;
    for (let i = 0; i < this.shellCap; i++) {
      const s = this.shells[i];
      if (!s.active) continue;
      shellDirty = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.shellMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      if (s.bounces < 3) {
        s.vy -= 14.5 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        s.rx += s.vrx * dt;
        s.ry += s.vry * dt;
        s.rz += s.vrz * dt;
        const gy = sampleGroundY(s.x, s.z, s.y + 0.5) + 0.018;
        if (s.y <= gy) {
          s.y = gy;
          if (s.bounces === 0 && onShellBounce) {
            onShellBounce(s.x, s.y, s.z);
          }
          s.bounces++;
          s.vy = Math.abs(s.vy) * 0.36;
          s.vx *= 0.52;
          s.vz *= 0.52;
          s.vrx *= 0.45;
          s.vry *= 0.45;
          s.vrz *= 0.45;
          if (s.vy < 0.35) {
            s.bounces = 3;
            s.rx = 0;
            s.rz = 0;
          }
        }
      }
      const fade = s.life > s.maxLife - 0.8 ? Math.max(0.01, (s.maxLife - s.life) / 0.8) : 1;
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(s.rx, s.ry, s.rz);
      _dummy.scale.set(s.scaleX * fade, s.scaleY * fade, s.scaleY * fade);
      _dummy.updateMatrix();
      this.shellMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (shellDirty) this.shellMesh.instanceMatrix.needsUpdate = true;

    // 2. Update volumetric puffs
    let puffDirty = false;
    for (let i = 0; i < this.puffCap; i++) {
      const pf = this.puffs[i];
      if (!pf.active) continue;
      puffDirty = true;
      pf.life += dt;
      if (pf.life >= pf.maxLife) {
        pf.active = false;
        this.puffMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      const dragF = Math.pow(pf.drag, dt * 60);
      pf.vx *= dragF;
      pf.vz *= dragF;
      pf.vy += pf.gravity * dt;
      pf.x += pf.vx * dt;
      pf.y += pf.vy * dt;
      pf.z += pf.vz * dt;
      const t = pf.life / pf.maxLife;
      const fade = t < 0.18 ? t / 0.18 : 1 - (t - 0.18) / 0.82;
      const sc = (pf.scale0 + (pf.scale1 - pf.scale0) * t) * Math.max(0.02, fade);
      _dummy.position.set(pf.x, pf.y, pf.z);
      _dummy.rotation.set(t * 1.4, t * 2.1, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      this.puffMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (puffDirty) this.puffMesh.instanceMatrix.needsUpdate = true;

    // 3. Update wood splinters
    let splinterDirty = false;
    for (let i = 0; i < this.splinterCap; i++) {
      const sp = this.splinters[i];
      if (!sp.active) continue;
      splinterDirty = true;
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sp.active = false;
        this.splinterMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      sp.vy -= 16 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;
      sp.rx += sp.vrx * dt;
      sp.ry += sp.vry * dt;
      const gy = sampleGroundY(sp.x, sp.z, sp.y + 0.5) + 0.03;
      if (sp.y < gy) {
        sp.y = gy;
        sp.vy = Math.abs(sp.vy) * 0.25;
        sp.vx *= 0.55;
        sp.vz *= 0.55;
        sp.vrx *= 0.4;
        sp.vry *= 0.4;
      }
      const fade = sp.life > sp.maxLife - 0.45 ? Math.max(0.01, (sp.maxLife - sp.life) / 0.45) : 1;
      _dummy.position.set(sp.x, sp.y, sp.z);
      _dummy.rotation.set(sp.rx, sp.ry, sp.rz);
      _dummy.scale.set(sp.sx * fade, sp.sy * fade, sp.sz * fade);
      _dummy.updateMatrix();
      this.splinterMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (splinterDirty) this.splinterMesh.instanceMatrix.needsUpdate = true;

    // 4. Expire old footprints smoothly
    let footDirty = false;
    for (let i = 0; i < this.footCap; i++) {
      const fp = this.footprints[i];
      if (!fp.active) continue;
      fp.life += dt;
      if (fp.life >= fp.maxLife) {
        fp.active = false;
        this.footMesh.setMatrixAt(i, _zeroMat);
        footDirty = true;
      } else if (fp.life > fp.maxLife - 2.5) {
        const s = Math.max(0.02, (fp.maxLife - fp.life) / 2.5);
        _dummy.position.set(fp.x, fp.y, fp.z);
        _dummy.rotation.set(0, fp.yaw, 0);
        _dummy.scale.set(fp.mirror * s, 1, s);
        _dummy.updateMatrix();
        this.footMesh.setMatrixAt(i, _dummy.matrix);
        footDirty = true;
      }
    }
    if (footDirty) this.footMesh.instanceMatrix.needsUpdate = true;

    // 5. Expand & fade water ripples
    let rippleDirty = false;
    for (let i = 0; i < this.rippleCap; i++) {
      const rp = this.ripples[i];
      if (!rp.active) continue;
      rippleDirty = true;
      rp.life += dt;
      if (rp.life >= rp.maxLife) {
        rp.active = false;
        this.rippleMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      const t = rp.life / rp.maxLife;
      const rad = 0.25 + rp.maxRadius * Math.pow(t, 0.72);
      const shrinkEnd = t > 0.84 ? Math.max(0.02, 1 - (t - 0.84) / 0.16) : 1;
      _dummy.position.set(rp.x, rp.y, rp.z);
      _dummy.rotation.set(0, t * 0.4, 0);
      _dummy.scale.set(rad * shrinkEnd, 1, rad * shrinkEnd);
      _dummy.updateMatrix();
      this.rippleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (rippleDirty) this.rippleMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    this.textures.forEach((t) => t.dispose());
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
