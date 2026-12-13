import * as THREE from 'three';
import type { LobbyCameraMode } from './types';
import {
  buildUe5PineWhorlGeo,
  buildUe5SculptedTrunkGeo,
  getUe5BarkPbrMaps,
  getUe5PineBoughMaps,
} from './ue5Trees';
import { createUe5PhysicalMaterial, getUe5ProceduralCanvasMaps } from './ue5PhysicalMaterials';

export interface LobbyHangarOptions {
  backgroundImageUrl?: string | null;
}

/**
 * Lightweight, Photorealistic 3D Winter Alpine Lobby Stage for Mini Hero Pro.
 * - Zero hangar walls, zero tanks, zero helicopters, zero military crates (ultra-fast mobile & desktop FPS!)
 * - Crisp moonlit alpine starry sky + snow-capped mountain silhouette (no cluttered wallpaper behind hero)
 * - Realistic 3D illuminated background billboard mounted on sturdy twin posts ("poste") displaying the official logo art
 * - Natural sculpted snow-dusted spruce trees with delicate low-glare warm fairy lights
 * - Finely textured packed snow ground, subtle stone hero pad, soft contact shadow, and gentle snowfall
 */
export class LobbyHangarStage {
  public readonly group: THREE.Group;
  public readonly backgroundColor = new THREE.Color(0x091324);
  public readonly fog = new THREE.FogExp2(0x0d1b30, 0.0155);
  public isActive = false;
  private cameraLayoutMode: LobbyCameraMode = 'lobby';

  private readonly backdropMesh: THREE.Mesh;
  private readonly skyBackdropMat: THREE.ShaderMaterial;
  private externalTex: THREE.Texture | null = null;
  private readonly billboardFaceMat: THREE.MeshStandardMaterial;

  private readonly lobbyTimeUniform = { value: 0 };
  private readonly lobbyParallaxUniform = { value: new THREE.Vector2(0, 0) };
  private readonly lobbyClimateTintUniform = { value: new THREE.Color(1.0, 1.0, 1.0) };
  private readonly lobbyClimateGlowUniform = { value: new THREE.Color(0.24, 0.56, 0.88) };
  private readonly lobbyMaxBoostUniform = { value: 1.05 };
  private readonly lobbySnowIntensityUniform = { value: 0.55 };
  private climateWxIndex = 0;
  private climateMaxGraphics = true;

  // Lightweight gentle falling snow
  private readonly snowPoints: THREE.Points;
  private readonly snowPositions: Float32Array;
  private readonly snowSeeds: { x: number; y: number; z: number; fallSpeed: number; sway: number; phase: number }[] = [];

  private readonly christmasTreeRigs: { group: THREE.Group; phase: number; starHalo: THREE.Sprite }[] = [];
  private readonly spotKey: THREE.DirectionalLight;
  private readonly spotRim: THREE.DirectionalLight;
  private readonly portraitFill: THREE.DirectionalLight;
  private readonly accentRingMat: THREE.MeshBasicMaterial;
  private readonly accentOuterRingMat: THREE.MeshBasicMaterial;
  private readonly accentGlowMat: THREE.MeshBasicMaterial;

  private parallaxX = 0;
  private parallaxY = 0;
  private targetParallaxX = 0;
  private targetParallaxY = 0;

  private readonly christmasDecorGroup = new THREE.Group();
  private christmasEnabled = true;
  private zoomOffset = 0;
  private targetZoomOffset = 0;
  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];
  private readonly disposableTextures: THREE.Texture[] = [];
  private readonly cameraPosSmooth = new THREE.Vector3(0.08, 1.64, 3.55);
  private readonly cameraLookSmooth = new THREE.Vector3(0.72, 1.24, 0);
  private cameraInitialized = false;
  private readonly isMobileLobby: boolean;
  private ultraLightMode = false;
  private snowFrameTick = 0;

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMaterials.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.disposableTextures.push(t);
    return t;
  }

  private createWinterSnowGroundTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
    const sz = 256;
    const c = document.createElement('canvas');
    c.width = c.height = sz;
    const g = c.getContext('2d')!;
    const bc = document.createElement('canvas');
    bc.width = bc.height = sz;
    const bg = bc.getContext('2d')!;

    // Natural packed winter snow base with cool moonlit undertones (realistic value, not blown-out white)
    g.fillStyle = '#bccde0';
    g.fillRect(0, 0, sz, sz);
    bg.fillStyle = '#808080';
    bg.fillRect(0, 0, sz, sz);

    // Subtle organic snowdrift undulations & packed footprints
    for (let i = 0; i < 28; i++) {
      const px = (i * 137 + 29) % sz;
      const py = (i * 211 + 53) % sz;
      const rx = 20 + ((i * 27) % 44);
      const ry = 10 + ((i * 19) % 24);
      const light = i % 2 === 0;
      const grad = g.createRadialGradient(px, py, 2, px, py, rx);
      grad.addColorStop(0, light ? 'rgba(232, 241, 250, 0.55)' : 'rgba(132, 156, 184, 0.34)');
      grad.addColorStop(1, 'rgba(188, 205, 224, 0)');
      g.save();
      g.translate(px, py);
      g.scale(1, ry / rx);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, rx, 0, Math.PI * 2);
      g.fill();
      g.restore();

      const bGrad = bg.createRadialGradient(px, py, 2, px, py, rx);
      bGrad.addColorStop(0, light ? 'rgba(225, 225, 225, 0.45)' : 'rgba(70, 70, 70, 0.38)');
      bGrad.addColorStop(1, 'rgba(128, 128, 128, 0)');
      bg.save();
      bg.translate(px, py);
      bg.scale(1, ry / rx);
      bg.fillStyle = bGrad;
      bg.beginPath();
      bg.arc(0, 0, rx, 0, Math.PI * 2);
      bg.fill();
      bg.restore();
    }

    // Fine natural crystalline snow micro-grain (fast init across all mobile devices)
    for (let i = 0; i < 900; i++) {
      const x = (i * 313 + ((i * 47) % 97)) % sz;
      const y = (i * 521 + ((i * 29) % 89)) % sz;
      const bright = i % 3 !== 0;
      g.fillStyle = bright ? 'rgba(248, 252, 255, 0.22)' : 'rgba(118, 146, 178, 0.16)';
      g.fillRect(x, y, 2, 2);
      bg.fillStyle = bright ? 'rgba(210, 210, 210, 0.28)' : 'rgba(84, 84, 84, 0.26)';
      bg.fillRect(x, y, 2, 2);
    }

    const map = this.trackTex(new THREE.CanvasTexture(c));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(9, 9);
    map.anisotropy = 4;

    const bumpMap = this.trackTex(new THREE.CanvasTexture(bc));
    bumpMap.colorSpace = THREE.NoColorSpace;
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(9, 9);
    bumpMap.anisotropy = 4;

    return { map, bumpMap };
  }

  private createPineBoughTexture(): THREE.CanvasTexture {
    const sz = 512;
    const c = document.createElement('canvas');
    c.width = c.height = sz;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, sz, sz);

    // Rich deep natural Norway spruce evergreen undercoat (realistic dark pine tone, never neon)
    const baseGrad = g.createLinearGradient(0, 0, 0, sz);
    baseGrad.addColorStop(0, '#0d2b1a');
    baseGrad.addColorStop(0.5, '#123922');
    baseGrad.addColorStop(0.84, '#091f12');
    baseGrad.addColorStop(1, 'rgba(8, 26, 15, 0)');
    g.fillStyle = baseGrad;
    g.fillRect(0, 0, sz, sz * 0.86);

    // Organic layered spruce needle fronds with realistic muted snow dusting on upper tips
    for (let row = 0; row < 15; row++) {
      const yBase = (row / 15) * (sz * 0.90);
      const fronds = 18;
      for (let f = 0; f < fronds; f++) {
        const fx = ((f + (row % 2) * 0.5) / fronds) * sz;
        const frondLen = 42 + ((row * 17 + f * 31) % 30);
        const droop = 0.25 + ((f * 13) % 10) * 0.03;
        for (let n = -8; n <= 8; n++) {
          const ang = Math.PI * 0.5 + n * 0.12 + (droop - 0.4) * 0.22;
          const nx = fx + Math.cos(ang) * frondLen;
          const ny = yBase + Math.sin(ang) * frondLen;
          const tone = Math.abs(n) % 3;
          g.strokeStyle = tone === 0 ? '#1c4f31' : tone === 1 ? '#123821' : '#091d11';
          g.lineWidth = 2.8;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(fx, yBase);
          g.lineTo(nx, ny);
          g.stroke();

          // Natural winter frost dusted gently onto upper/outer needle tips
          if (row < 3 || (row % 3 === 0 && Math.abs(n) <= 4)) {
            const snowStart = 0.62;
            const sx = fx + Math.cos(ang) * frondLen * snowStart;
            const sy = yBase + Math.sin(ang) * frondLen * snowStart;
            g.strokeStyle = row < 3 ? 'rgba(220, 234, 248, 0.72)' : 'rgba(202, 222, 242, 0.44)';
            g.lineWidth = 2.2;
            g.beginPath();
            g.moveTo(sx, sy);
            g.lineTo(nx, ny);
            g.stroke();
          }
        }
      }
    }

    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = 8;
    return tex;
  }

  private createSubtleStarGlowTexture(): THREE.CanvasTexture {
    const sz = 64;
    const c = document.createElement('canvas');
    c.width = c.height = sz;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, sz, sz);
    const half = sz * 0.5;
    const core = g.createRadialGradient(half, half, 1, half, half, half);
    core.addColorStop(0, 'rgba(255, 248, 214, 0.85)');
    core.addColorStop(0.28, 'rgba(251, 191, 36, 0.42)');
    core.addColorStop(0.65, 'rgba(245, 158, 11, 0.10)');
    core.addColorStop(1, 'rgba(245, 158, 11, 0)');
    g.fillStyle = core;
    g.fillRect(0, 0, sz, sz);
    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createSnowflakeTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(16, 16, 1, 16, 16, 14);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.5, 'rgba(224, 240, 255, 0.55)');
    grad.addColorStop(1, 'rgba(224, 240, 255, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(4, 10, 22, 0.68)');
    grad.addColorStop(0.55, 'rgba(6, 14, 28, 0.30)');
    grad.addColorStop(1, 'rgba(6, 14, 28, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return this.trackTex(new THREE.CanvasTexture(c));
  }

  private createRuffledPineTierGeometry(radius: number, height: number, lobes: number, radialSegs = 18): THREE.BufferGeometry {
    const safeH = Math.max(0.001, Number.isFinite(height) ? height : 1);
    const safeR = Math.max(0.001, Number.isFinite(radius) ? radius : 0.5);
    const geo = this.trackGeo(new THREE.ConeGeometry(safeR, safeH, radialSegs, 3, true));
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      // Clamp t to [0, 1] so float32 rounding at the apex (vy = +safeH * 0.5 + eps) never makes t negative before Math.pow(t, 1.7)
      const t = THREE.MathUtils.clamp(1 - (vy + safeH * 0.5) / safeH, 0, 1);
      const angle = Math.atan2(vz, vx);
      const lobeWave = 1 + (Math.sin(angle * lobes) * 0.16 + Math.cos(angle * (lobes * 2 - 1)) * 0.07) * t;
      const droopY = -Math.pow(t, 1.7) * safeH * 0.13 * (0.65 + 0.35 * Math.sin(angle * lobes));
      pos.setXYZ(i, vx * lobeWave, vy + droopY, vz * lobeWave);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }

  private createFallbackBillboardTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 288;
    const g = c.getContext('2d')!;
    const bg = g.createLinearGradient(0, 0, 512, 288);
    bg.addColorStop(0, '#0f1e36');
    bg.addColorStop(1, '#1a2c48');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 288);
    g.fillStyle = '#f8fafc';
    g.font = 'bold 44px sans-serif';
    g.textAlign = 'center';
    g.fillText('MINI HERO PRO', 256, 158);
    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  constructor(scene: THREE.Scene, options: LobbyHangarOptions = {}) {
    this.group = new THREE.Group();
    this.group.name = 'MHP_LobbyHangarGroup';
    this.group.visible = false;

    const isMobileLobby =
      typeof window !== 'undefined' &&
      (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));
    this.isMobileLobby = isMobileLobby;

    // 1. Clean Photorealistic Alpine Winter Night Sky & Snow-Capped Mountains (zero cluttered wallpaper!)
    const backdropGeo = this.trackGeo(new THREE.PlaneGeometry(76, 36));
    this.skyBackdropMat = this.trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: this.lobbyTimeUniform,
          uParallax: this.lobbyParallaxUniform,
          uClimateTint: this.lobbyClimateTintUniform,
          uClimateGlow: this.lobbyClimateGlowUniform,
          uMaxBoost: this.lobbyMaxBoostUniform,
          uSnowIntensity: this.lobbySnowIntensityUniform,
        },
        depthWrite: false,
        fog: false,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uParallax;
uniform vec3 uClimateTint;
uniform vec3 uClimateGlow;
uniform float uMaxBoost;
uniform float uSnowIntensity;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float n2(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main(){
  vec2 uv = vUv;
  vec2 pUv = uv + uParallax * vec2(-0.008, -0.004);

  // Realistic alpine winter night sky gradient
  float h = clamp((uv.y - 0.14) / 0.86, 0.0, 1.0);
  vec3 zenith = vec3(0.025, 0.055, 0.13);
  vec3 midSky = vec3(0.065, 0.13, 0.26);
  vec3 horizon = vec3(0.18, 0.27, 0.42);
  vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.42, h));
  col = mix(col, zenith, smoothstep(0.35, 0.95, h));

  // Crisp subtle twinkling starfield in upper sky
  vec2 starCell = floor(pUv * vec2(140.0, 75.0));
  float starSeed = h21(starCell);
  if (starSeed > 0.978 && uv.y > 0.42) {
    vec2 sf = fract(pUv * vec2(140.0, 75.0)) - 0.5;
    float sDist = length(sf);
    float tw = 0.65 + 0.35 * sin(uTime * (2.0 + starSeed * 4.0) + starSeed * 50.0);
    col += vec3(0.86, 0.93, 1.0) * smoothstep(0.24, 0.02, sDist) * tw * smoothstep(0.42, 0.68, uv.y) * 0.72;
  }

  // Soft realistic full moon & subtle atmospheric lunar corona
  vec2 moonPos = vec2(0.76 - uParallax.x * 0.008, 0.80 - uParallax.y * 0.005);
  float mDist = length((uv - moonPos) * vec2(2.05, 1.0));
  float moonDisc = smoothstep(0.058, 0.050, mDist);
  float moonCrater = 0.88 + 0.12 * n2((uv - moonPos) * 42.0);
  col += vec3(0.70, 0.82, 0.98) * exp(-mDist * 5.2) * 0.26;
  col = mix(col, vec3(0.95, 0.97, 1.0) * moonCrater, moonDisc * 0.92);

  // Subtle soft northern winter aurora ribbon
  float aurN = n2(vec2(pUv.x * 3.2 + uTime * 0.035, pUv.y * 2.0));
  float aurMask = smoothstep(0.42, 0.76, aurN) * smoothstep(0.45, 0.82, uv.y) * smoothstep(0.98, 0.74, uv.y);
  col += mix(uClimateGlow, vec3(0.24, 0.76, 0.66), 0.35) * aurMask * 0.16;

  // Far snow-capped alpine mountain range silhouette
  float ridgeFar = 0.34 + 0.068 * sin(pUv.x * 6.8 + 0.4) + 0.036 * sin(pUv.x * 16.5 + 1.8) + 0.015 * sin(pUv.x * 34.0);
  if (uv.y < ridgeFar) {
    float snowLine = smoothstep(ridgeFar - 0.055, ridgeFar - 0.008, uv.y);
    vec3 mtnRock = vec3(0.08, 0.13, 0.22);
    vec3 mtnSnow = vec3(0.44, 0.56, 0.72);
    col = mix(mtnRock, mtnSnow, snowLine * 0.75);
  }

  // Closer dark alpine pine foothills + valley winter mist blending seamlessly to the snow plaza
  float ridgeNear = 0.24 + 0.034 * sin(pUv.x * 11.2 + 2.3) + 0.018 * cos(pUv.x * 26.0);
  if (uv.y < ridgeNear) {
    float mist = smoothstep(ridgeNear, 0.06, uv.y);
    col = mix(vec3(0.055, 0.095, 0.16), vec3(0.11, 0.18, 0.29), mist * 0.72);
  }

  // Ground horizon mist fusion
  float horizonMist = exp(-abs(uv.y - 0.22) * 14.0);
  col += vec3(0.14, 0.22, 0.34) * horizonMist * 0.28;

  col *= uClimateTint;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, uMaxBoost);

  gl_FragColor = vec4(col, 1.0);
}`,
      }),
    );

    this.backdropMesh = new THREE.Mesh(backdropGeo, this.skyBackdropMat);
    this.backdropMesh.position.set(0.6, 5.2, -21.0);
    this.group.add(this.backdropMesh);

    // 2. Realistic 3D Illuminated Background Billboard Mounted on Twin Posts ("painel bem no fundo com um poste")
    const fallbackBillboardTex = this.createFallbackBillboardTexture();
    this.billboardFaceMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: fallbackBillboardTex,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: fallbackBillboardTex,
        emissiveIntensity: 0.42,
        roughness: 0.34,
        metalness: 0.08,
      }),
    );

    if (options.backgroundImageUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(
        options.backgroundImageUrl,
        (loadedTex) => {
          loadedTex.colorSpace = THREE.SRGBColorSpace;
          loadedTex.anisotropy = 16;
          loadedTex.minFilter = THREE.LinearMipmapLinearFilter;
          loadedTex.magFilter = THREE.LinearFilter;
          this.externalTex = loadedTex;
          this.billboardFaceMat.map = loadedTex;
          this.billboardFaceMat.emissiveMap = loadedTex;
          this.billboardFaceMat.needsUpdate = true;
        },
        undefined,
        () => {
          // keep fallback texture
        },
      );
    }

    {
      const signGroup = new THREE.Group();
      // Positioned cleanly in the deep background behind the plaza so hero & UI stay unobstructed
      signGroup.position.set(0.75, 0, -9.8);
      signGroup.rotation.y = 0.03;

      const postMat = this.trackMat(
        createUe5PhysicalMaterial('brushed_metal', {
          color: 0x324156,
          roughness: 0.46,
          metalness: 0.78,
          clearcoat: 0.28,
          clearcoatRoughness: 0.3,
          envMapIntensity: 1.35,
        }),
      );
      const frameMat = this.trackMat(
        createUe5PhysicalMaterial('brushed_metal', {
          color: 0x1f2a3b,
          roughness: 0.38,
          metalness: 0.82,
          clearcoat: 0.36,
          clearcoatRoughness: 0.22,
          envMapIntensity: 1.45,
        }),
      );
      const concreteMat = this.trackMat(
        createUe5PhysicalMaterial('concrete', {
          color: 0x627285,
          roughness: 0.88,
          metalness: 0.06,
          bumpScale: 0.04,
        }),
      );
      const snowTopMat = this.trackMat(
        createUe5PhysicalMaterial('alpine_snow', {
          color: 0xe6f0fa,
          roughness: 0.76,
          metalness: 0.02,
          clearcoat: 0.24,
          clearcoatRoughness: 0.4,
        }),
      );
      const lampBulbMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfff0c2,
        }),
      );

      // Sturdy twin structural steel posts ("postes") + concrete snow-dusted footings
      const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.11, 0.135, 5.15, 10));
      const footingGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.32, 0.36, 10));
      for (const px of [-2.25, 2.25]) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(px, 2.55, -0.14);
        signGroup.add(post);

        const footing = new THREE.Mesh(footingGeo, concreteMat);
        footing.position.set(px, 0.16, -0.14);
        signGroup.add(footing);
      }

      // Crossbeam steel braces supporting the billboard panel
      const braceGeo = this.trackGeo(new THREE.BoxGeometry(5.1, 0.12, 0.12));
      for (const by of [2.55, 4.75]) {
        const brace = new THREE.Mesh(braceGeo, postMat);
        brace.position.set(0, by, -0.10);
        signGroup.add(brace);
      }

      // Heavy metal billboard backing housing (16:9 aspect ratio matching the official artwork)
      const boardW = 6.2;
      const boardH = 3.48;
      const boardY = 3.85;
      const housingGeo = this.trackGeo(new THREE.BoxGeometry(boardW + 0.24, boardH + 0.24, 0.16));
      const housing = new THREE.Mesh(housingGeo, frameMat);
      housing.position.set(0, boardY, -0.02);
      signGroup.add(housing);

      // High-definition MINIHEROPRO Christmas Artwork display face
      const faceGeo = this.trackGeo(new THREE.PlaneGeometry(boardW, boardH));
      const face = new THREE.Mesh(faceGeo, this.billboardFaceMat);
      face.position.set(0, boardY, 0.075);
      signGroup.add(face);

      // Snow cap resting realistically along the top edge of the billboard frame
      const snowCapGeo = this.trackGeo(new THREE.BoxGeometry(boardW + 0.22, 0.11, 0.22));
      const snowCap = new THREE.Mesh(snowCapGeo, snowTopMat);
      snowCap.position.set(0, boardY + boardH * 0.5 + 0.14, 0.0);
      signGroup.add(snowCap);

      // 3 architectural overhead gooseneck floodlights illuminating the sign softly
      const armGeo = this.trackGeo(new THREE.BoxGeometry(0.05, 0.05, 0.52));
      const hoodGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.08, 0.16));
      const bulbGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 0.03, 0.10));
      for (const lx of [-2.0, 0, 2.0]) {
        const arm = new THREE.Mesh(armGeo, frameMat);
        arm.position.set(lx, boardY + boardH * 0.5 + 0.16, 0.26);
        signGroup.add(arm);
        const hood = new THREE.Mesh(hoodGeo, frameMat);
        hood.position.set(lx, boardY + boardH * 0.5 + 0.14, 0.50);
        hood.rotation.x = 0.35;
        signGroup.add(hood);
        const bulb = new THREE.Mesh(bulbGeo, lampBulbMat);
        bulb.position.set(lx, boardY + boardH * 0.5 + 0.10, 0.49);
        bulb.rotation.x = 0.35;
        signGroup.add(bulb);
      }

      this.group.add(signGroup);
    }

    // 3. Lightweight Gentle Falling Snowflakes
    const snowCount = isMobileLobby ? 68 : 130;
    this.snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      const x = (Math.random() - 0.5) * 26;
      const y = Math.random() * 9.5;
      const z = -12 + Math.random() * 15.5;
      this.snowPositions[i * 3] = x;
      this.snowPositions[i * 3 + 1] = y;
      this.snowPositions[i * 3 + 2] = z;
      this.snowSeeds.push({
        x,
        y,
        z,
        fallSpeed: 0.72 + Math.random() * 0.95,
        sway: 0.28 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
      });
    }
    const snowGeo = this.trackGeo(new THREE.BufferGeometry());
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const snowMat = this.trackMat(
      new THREE.PointsMaterial({
        color: 0xeef6ff,
        map: this.createSnowflakeTexture(),
        size: 0.13,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    this.group.add(this.snowPoints);

    // 4. CODM / UE5 3-Point Military Studio Portrait Lighting (warm tungsten key + razor steel-blue rim + clean portrait fill)
    this.spotKey = new THREE.DirectionalLight(0xffe4b5, 1.56);
    this.spotKey.position.set(3.6, 4.9, 4.2);
    this.spotKey.target.position.set(0.8, 1.26, 0);
    this.spotKey.castShadow = false;

    this.spotRim = new THREE.DirectionalLight(0x6ec3ff, 1.42);
    this.spotRim.position.set(-4.0, 4.1, -3.2);
    this.spotRim.target.position.set(0.8, 1.32, 0);
    this.spotRim.castShadow = false;

    this.portraitFill = new THREE.DirectionalLight(0xd8e8ff, 0.5);
    this.portraitFill.position.set(-3.4, 2.2, 4.6);
    this.portraitFill.target.position.set(0.8, 1.22, 0);
    this.portraitFill.castShadow = false;

    this.group.add(this.spotKey, this.spotKey.target, this.spotRim, this.spotRim.target, this.portraitFill, this.portraitFill.target);

    // 5. Realistic Packed Alpine Snow Ground (lightweight 24x24 mesh with organic perimeter snowbanks)
    const snowGroundTex = this.createWinterSnowGroundTextures();
    const floorGeo = this.trackGeo(new THREE.PlaneGeometry(58, 58, 24, 24));
    {
      const fPos = floorGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < fPos.count; i++) {
        const vx = fPos.getX(i);
        const vy = fPos.getY(i);
        const worldZ = -vy;
        const distHero = Math.hypot(vx - 0.8, worldZ);
        const flatMask = THREE.MathUtils.smoothstep(distHero, 3.6, 10.5);
        const driftHeight =
          (Math.sin(vx * 0.22 + 0.5) * Math.cos(worldZ * 0.20 - 0.3) * 0.42 + 0.34) * flatMask;
        fPos.setZ(i, Math.max(0, driftHeight));
      }
      floorGeo.computeVertexNormals();
    }

    const snowPbr = getUe5ProceduralCanvasMaps('alpine_snow', 6, 9, 9);
    const floorMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: snowGroundTex.map,
        roughnessMap: snowPbr.roughnessMap,
        bumpMap: snowGroundTex.bumpMap,
        bumpScale: 0.085,
        color: 0xd8e6f5,
        roughness: 0.78,
        metalness: 0.03,
        clearcoat: 0.22,
        clearcoatRoughness: 0.44,
        sheen: 0.3,
        sheenColor: new THREE.Color(0xdbeafe),
        sheenRoughness: 0.58,
        ior: 1.31,
        envMapIntensity: 0.92,
      }),
    );

    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // 6. Grounded Dark Slate Hero Stone Pad + Refined Subtle Ring + Soft Contact Shadow (MeshPhysicalMaterial)
    {
      const padGeo = this.trackGeo(new THREE.CylinderGeometry(1.32, 1.44, 0.045, 36));
      const padMat = this.trackMat(
        createUe5PhysicalMaterial('concrete', {
          color: 0x1b2535,
          roughness: 0.34,
          metalness: 0.42,
          clearcoat: 0.56,
          clearcoatRoughness: 0.22,
          bumpScale: 0.026,
          envMapIntensity: 1.38,
        }),
      );
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(0.8, 0.012, 0);
      pad.receiveShadow = true;
      this.group.add(pad);

      // Soft contact shadow under hero boots
      const shadowGeo = this.trackGeo(new THREE.PlaneGeometry(1.9, 1.9));
      const shadowMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.createContactShadowTexture(),
          transparent: true,
          opacity: 0.82,
          depthWrite: false,
        }),
      );
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.set(0.8, 0.038, 0);
      this.group.add(shadowMesh);

      // Refined slim metallic-amber & crimson hero ring (elegant, subtle — never washes out the ground)
      this.accentRingMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        }),
      );
      const ringGeo = this.trackGeo(new THREE.RingGeometry(1.26, 1.32, 48));
      const ringMesh = new THREE.Mesh(ringGeo, this.accentRingMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(0.8, 0.039, 0);
      this.group.add(ringMesh);

      this.accentOuterRingMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xdc2626,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        }),
      );
      const outerRingGeo = this.trackGeo(new THREE.RingGeometry(1.40, 1.43, 48));
      const outerRingMesh = new THREE.Mesh(outerRingGeo, this.accentOuterRingMat);
      outerRingMesh.rotation.x = -Math.PI / 2;
      outerRingMesh.position.set(0.8, 0.036, 0);
      this.group.add(outerRingMesh);

      this.accentGlowMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
        }),
      );
    }

    // 7. UE5 Photorealistic Sculpted Snow-Dusted Pine Trees with Delicate, Low-Glare Warm Fairy Lights
    {
      const ue5Bark = getUe5BarkPbrMaps(4);
      const ue5Pine = getUe5PineBoughMaps(4);
      const starHaloTex = this.createSubtleStarGlowTexture();
      const trunkMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          map: ue5Bark.map,
          normalMap: ue5Bark.normalMap,
          normalScale: new THREE.Vector2(1.3, 1.3),
          roughnessMap: ue5Bark.roughnessMap,
          color: 0xffffff,
          roughness: 1.0,
        }),
      );
      const pineMat = this.trackMat(
        new THREE.MeshLambertMaterial({
          map: ue5Pine.map,
          color: 0xd8eee0,
          alphaTest: 0.42,
          side: THREE.DoubleSide,
        }),
      );
      const starGoldMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfde68a,
          emissive: new THREE.Color(0xd97706),
          emissiveIntensity: 0.72,
          roughness: 0.25,
          metalness: 0.82,
        }),
      );
      const baubleRubyMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xb91c1c,
          roughness: 0.24,
          metalness: 0.72,
        }),
      );
      const baubleGoldMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xd99b26,
          roughness: 0.26,
          metalness: 0.78,
        }),
      );

      // Merge all 4 conifer needle tiers into ONE single BufferGeometry per spruce tree (4 draw calls vs 40, ~80% less Lobby alpha overdraw!)
      const trunkGeo = this.trackGeo(buildUe5SculptedTrunkGeo());
      trunkGeo.scale(0.68, 1.15, 0.68);
      const tierSpecs: { r: number; y: number; rot: number }[] = [
        { r: 1.16, y: 0.96, rot: 0.0 },
        { r: 0.92, y: 1.74, rot: 0.78 },
        { r: 0.66, y: 2.50, rot: 1.56 },
        { r: 0.38, y: 3.22, rot: 2.34 },
      ];
      const mergedPos: number[] = [];
      const mergedNorm: number[] = [];
      const mergedUv: number[] = [];
      const mergedIdx: number[] = [];
      let vCursor = 0;
      for (const spec of tierSpecs) {
        const part = buildUe5PineWhorlGeo(spec.r);
        part.rotateY(spec.rot);
        part.translate(0, spec.y, 0);
        const posAttr = part.getAttribute('position');
        const normAttr = part.getAttribute('normal');
        const uvAttr = part.getAttribute('uv');
        for (let vi = 0; vi < posAttr.count; vi++) {
          mergedPos.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
          mergedNorm.push(normAttr.getX(vi), normAttr.getY(vi), normAttr.getZ(vi));
          mergedUv.push(uvAttr.getX(vi), uvAttr.getY(vi));
        }
        const idxAttr = part.getIndex();
        if (idxAttr) {
          for (let ii = 0; ii < idxAttr.count; ii++) {
            mergedIdx.push(idxAttr.getX(ii) + vCursor);
          }
        } else {
          for (let ii = 0; ii < posAttr.count; ii++) {
            mergedIdx.push(vCursor + ii);
          }
        }
        vCursor += posAttr.count;
        part.dispose();
      }
      const mergedCanopyGeo = this.trackGeo(new THREE.BufferGeometry());
      mergedCanopyGeo.setAttribute('position', new THREE.Float32BufferAttribute(mergedPos, 3));
      mergedCanopyGeo.setAttribute('normal', new THREE.Float32BufferAttribute(mergedNorm, 3));
      mergedCanopyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(mergedUv, 2));
      mergedCanopyGeo.setIndex(mergedIdx);
      mergedCanopyGeo.computeBoundingSphere();

      const starGeo = this.trackGeo(new THREE.OctahedronGeometry(0.16, 0));
      const baubleGeo = this.trackGeo(new THREE.SphereGeometry(0.068, 8, 6));

      // 4 Well-framed Realistic Alpine Spruce Trees flanking the winter plaza & background billboard
      const treePlacements: [number, number, number][] = [
        [-3.75, -3.55, 1.02], // Mid-left Hero Pine
        [4.95, -3.75, 1.08],  // Mid-right Hero Pine
        [-7.6, -7.8, 1.28],   // Far-left Framing Pine
        [8.4, -8.1, 1.32],    // Far-right Framing Pine
      ];

      const fairyPositions: number[] = [];
      const fairyColors: number[] = [];
      const fairyPhases: number[] = [];
      const fairySizes: number[] = [];
      const rubyMatrices: THREE.Matrix4[] = [];
      const goldMatrices: THREE.Matrix4[] = [];
      const tmpObj = new THREE.Object3D();

      // Refined warm, natural holiday lights (NO harsh cyan/white glare!)
      const fairyPalette = [
        new THREE.Color(1.0, 0.84, 0.48), // Soft Warm White
        new THREE.Color(0.95, 0.68, 0.28), // Candlelight Gold
        new THREE.Color(0.88, 0.26, 0.24), // Muted Ruby Red
        new THREE.Color(1.0, 0.90, 0.68), // Warm Champagne
      ];

      for (let t = 0; t < treePlacements.length; t++) {
        const [tx, tz, sc] = treePlacements[t];
        const tree = new THREE.Group();
        tree.position.set(tx, 0, tz);
        tree.scale.setScalar(sc);

        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 0.48;
        tree.add(trunk);

        const canopy = new THREE.Mesh(mergedCanopyGeo, pineMat);
        canopy.rotation.y = t * 0.6;
        tree.add(canopy);

        // Tasteful small golden star topper with gentle low-glare halo
        const star = new THREE.Mesh(starGeo, starGoldMat);
        star.position.y = 3.92;
        star.scale.set(1.0, 1.3, 0.52);
        tree.add(star);

        const starHaloMat = this.trackMat(
          new THREE.SpriteMaterial({
            map: starHaloTex,
            color: 0xfde68a,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        const starHalo = new THREE.Sprite(starHaloMat);
        starHalo.position.set(0, 4.14, 0);
        starHalo.scale.set(0.46, 0.46, 1);
        tree.add(starHalo);

        this.christmasDecorGroup.add(tree);
        this.christmasTreeRigs.push({ group: tree, phase: t * 1.25, starHalo });

        // Delicate, realistic pinpoint fairy lights (small & warm — zero blinding glow!)
        const bulbCount = isMobileLobby ? 28 : 42;
        for (let b = 0; b < bulbCount; b++) {
          const frac = b / (bulbCount - 1);
          const localY = 0.72 + frac * 3.12;
          const localR = (1.42 * (1 - frac * 0.84) + 0.06) * (0.95 + Math.sin(b * 2.9) * 0.05);
          const angle = frac * Math.PI * 9.5 + t * 1.3;
          fairyPositions.push(
            tx + Math.cos(angle) * localR * sc,
            localY * sc,
            tz + Math.sin(angle) * localR * sc,
          );
          const palCol = fairyPalette[(b + t) % fairyPalette.length];
          fairyColors.push(palCol.r, palCol.g, palCol.b);
          fairyPhases.push(b * 0.71 + t * 2.3);
          fairySizes.push((0.36 + (b % 4) * 0.05) * sc);
        }

        // Instanced satin Christmas baubles (zero extra draw calls!)
        const baubleCount = isMobileLobby ? 10 : 16;
        for (let o = 0; o < baubleCount; o++) {
          const frac = o / (baubleCount - 1);
          const localY = 0.88 + frac * 2.65;
          const localR = 1.36 * (1 - frac * 0.80);
          const angle = o * 2.39996 + t * 0.9;
          tmpObj.position.set(
            tx + Math.cos(angle) * localR * sc,
            localY * sc,
            tz + Math.sin(angle) * localR * sc,
          );
          tmpObj.scale.setScalar((0.88 + (o % 3) * 0.14) * sc);
          tmpObj.rotation.set(0, 0, 0);
          tmpObj.updateMatrix();
          if (o % 2 === 0) rubyMatrices.push(tmpObj.matrix.clone());
          else goldMatrices.push(tmpObj.matrix.clone());
        }
      }

      // Single-draw-call subtle pinpoint fairy-light shader (clean tiny bulbs, NO overblown glare!)
      const fairyGeo = this.trackGeo(new THREE.BufferGeometry());
      fairyGeo.setAttribute('position', new THREE.Float32BufferAttribute(fairyPositions, 3));
      fairyGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(fairyColors, 3));
      fairyGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(fairyPhases, 1));
      fairyGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(fairySizes, 1));
      const fairyMat = this.trackMat(
        new THREE.ShaderMaterial({
          uniforms: {
            uTime: this.lobbyTimeUniform,
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.NormalBlending,
          vertexShader: `
            attribute vec3 aColor;
            attribute float aPhase;
            attribute float aSize;
            uniform float uTime;
            varying vec3 vColor;
            varying float vTwinkle;
            void main() {
              vColor = aColor;
              float wave = 0.5 + 0.5 * sin(uTime * 2.4 + aPhase);
              vTwinkle = 0.55 + 0.45 * wave;
              vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
              gl_PointSize = clamp((aSize * 72.0) / max(-mvPosition.z, 1.2), 2.5, 11.0);
              gl_Position = projectionMatrix * mvPosition;
            }
          `,
          fragmentShader: `
            precision mediump float;
            varying vec3 vColor;
            varying float vTwinkle;
            void main() {
              vec2 p = gl_PointCoord - 0.5;
              float d = length(p);
              if (d > 0.5) discard;
              float core = smoothstep(0.24, 0.04, d);
              float halo = exp(-d * 6.5) * 0.55;
              float alpha = clamp((core + halo) * vTwinkle * 0.82, 0.0, 0.90);
              vec3 col = mix(vColor, vec3(1.0, 0.96, 0.86), core * 0.55);
              gl_FragColor = vec4(col, alpha);
            }
          `,
        }),
      );
      const fairyPoints = new THREE.Points(fairyGeo, fairyMat);
      fairyPoints.frustumCulled = false;
      this.christmasDecorGroup.add(fairyPoints);

      const addInstancedBaubles = (mats: THREE.Matrix4[], material: THREE.Material) => {
        if (mats.length === 0) return;
        const inst = new THREE.InstancedMesh(baubleGeo, material, mats.length);
        for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
        inst.instanceMatrix.needsUpdate = true;
        this.christmasDecorGroup.add(inst);
      };
      addInstancedBaubles(rubyMatrices, baubleRubyMat);
      addInstancedBaubles(goldMatrices, baubleGoldMat);

      // Subtle wrapped holiday gift boxes nestled cleanly around the two foreground pine trees (lightweight!)
      const giftBoxGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
      const giftRedMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45 }));
      const giftGreenMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.48 }));
      const giftGoldMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.35, metalness: 0.45 }));
      const giftSpecs: [number, number, number, number, number, THREE.Material][] = [
        [-2.85, -2.95, 0.38, 0.32, 0.38, giftRedMat],
        [-3.32, -2.52, 0.30, 0.26, 0.30, giftGoldMat],
        [4.12, -3.10, 0.40, 0.34, 0.36, giftGreenMat],
        [4.55, -2.68, 0.32, 0.24, 0.32, giftRedMat],
      ];
      for (let gi = 0; gi < giftSpecs.length; gi++) {
        const [gx, gz, sx, sy, sz, gMat] = giftSpecs[gi];
        const box = new THREE.Mesh(giftBoxGeo, gMat);
        box.position.set(gx, sy * 0.5, gz);
        box.scale.set(sx, sy, sz);
        box.rotation.y = gi * 0.65 + 0.3;
        this.christmasDecorGroup.add(box);
      }

      // Cozy Alpine Wooden Lantern Posts framing the plaza softly (2 simple warm-glow winter lamps)
      const lampPostGeo = this.trackGeo(new THREE.CylinderGeometry(0.05, 0.065, 2.35, 8));
      const lampPostMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.85 }));
      const lanternGeo = this.trackGeo(new THREE.CylinderGeometry(0.11, 0.08, 0.26, 6));
      const lanternMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfff3c4,
          emissive: new THREE.Color(0xf59e0b),
          emissiveIntensity: 0.9,
          roughness: 0.3,
        }),
      );
      const capGeo = this.trackGeo(new THREE.ConeGeometry(0.17, 0.14, 6));
      for (const [lx, lz] of [
        [-5.2, -5.2],
        [6.4, -5.4],
      ] as [number, number][]) {
        const lp = new THREE.Mesh(lampPostGeo, lampPostMat);
        lp.position.set(lx, 1.18, lz);
        this.christmasDecorGroup.add(lp);
        const lantern = new THREE.Mesh(lanternGeo, lanternMat);
        lantern.position.set(lx, 2.42, lz);
        this.christmasDecorGroup.add(lantern);
        const cap = new THREE.Mesh(capGeo, lampPostMat);
        cap.position.set(lx, 2.60, lz);
        this.christmasDecorGroup.add(cap);
      }
    }

    this.group.add(this.christmasDecorGroup);
    scene.add(this.group);
    this.setChristmasMode(true);
  }

  public setAccentColor(hex: number): void {
    if (this.christmasEnabled) {
      this.accentRingMat.color.setHex(0xf59e0b);
      this.accentOuterRingMat.color.setHex(0xdc2626);
      this.accentGlowMat.color.setHex(0xf59e0b);
      return;
    }
    this.accentRingMat.color.setHex(hex);
    this.accentOuterRingMat.color.setHex(hex);
    this.accentGlowMat.color.setHex(hex);
  }

  public setPointerNormalized(nx: number, ny: number): void {
    this.targetParallaxX = nx * 1.15;
    this.targetParallaxY = ny * 0.55;
  }

  public setClimateMood(wxIndex: number, maxGraphics: boolean): void {
    this.climateWxIndex = Math.max(0, Math.min(4, wxIndex));
    this.climateMaxGraphics = maxGraphics;
    const boost = maxGraphics ? 1.12 : 0.95;
    this.lobbyMaxBoostUniform.value = maxGraphics ? 1.08 : 0.98;

    if (this.climateWxIndex === 1) {
      this.backgroundColor.setHex(0x161224);
      this.fog.color.setHex(0x1f192e);
      this.fog.density = 0.015;
      this.lobbyClimateTintUniform.value.setRGB(1.12, 0.94, 0.82);
      this.lobbyClimateGlowUniform.value.setRGB(0.88, 0.52, 0.24);
      this.spotRim.color.setHex(0xfdba74);
      this.spotRim.intensity = 0.88 * boost;
      this.spotKey.color.setHex(0xffdfa6);
      this.spotKey.intensity = 1.22 * boost;
      this.portraitFill.intensity = 0.42 * boost;
    } else if (this.climateWxIndex === 2) {
      this.backgroundColor.setHex(0x07101f);
      this.fog.color.setHex(0x0c1930);
      this.fog.density = 0.017;
      this.lobbyClimateTintUniform.value.setRGB(0.84, 0.92, 1.12);
      this.lobbyClimateGlowUniform.value.setRGB(0.24, 0.58, 0.92);
      this.spotRim.color.setHex(0x60a5fa);
      this.spotRim.intensity = 0.95 * boost;
      this.spotKey.color.setHex(0xe2e8f0);
      this.spotKey.intensity = 1.05 * boost;
      this.portraitFill.intensity = 0.44 * boost;
    } else if (this.climateWxIndex === 3) {
      this.backgroundColor.setHex(0x0e1a22);
      this.fog.color.setHex(0x152530);
      this.fog.density = 0.020;
      this.lobbyClimateTintUniform.value.setRGB(0.90, 0.98, 0.98);
      this.lobbyClimateGlowUniform.value.setRGB(0.20, 0.72, 0.64);
      this.spotRim.color.setHex(0x5eead4);
      this.spotRim.intensity = 0.86 * boost;
      this.spotKey.color.setHex(0xe6f0ff);
      this.spotKey.intensity = 1.08 * boost;
      this.portraitFill.intensity = 0.44 * boost;
    } else {
      // Crisp CODM studio-lit moonlit winter stage (high-contrast rim & warm key sculpting PBR armor/weapons)
      this.backgroundColor.setHex(0x091324);
      this.fog.color.setHex(0x0d1b30);
      this.fog.density = 0.0145;
      this.lobbyClimateTintUniform.value.setRGB(1.0, 1.02, 1.06);
      this.lobbyClimateGlowUniform.value.setRGB(0.26, 0.62, 0.92);
      this.spotRim.color.setHex(0x74c6ff);
      this.spotRim.intensity = 1.28 * boost;
      this.spotKey.color.setHex(0xffe4b8);
      this.spotKey.intensity = 1.44 * boost;
      this.portraitFill.intensity = 0.48 * boost;
    }

    const ultraBoost = this.ultraLightMode ? 1.24 : 1.0;
    this.spotKey.intensity *= ultraBoost;
    this.spotRim.intensity *= ultraBoost;
    this.portraitFill.intensity *= this.ultraLightMode ? 1.45 : 1.0;

    // Keep Lobby ultra-lightweight: hide snowfall particles on Ultra-Leve or mobile
    const showSnow = !this.ultraLightMode && !this.isMobileLobby && (this.christmasEnabled || this.climateWxIndex === 4);
    this.snowPoints.visible = showSnow;
    this.lobbySnowIntensityUniform.value = showSnow ? (this.climateWxIndex === 4 ? 0.85 : 0.45) : 0.0;
  }

  public setUltraLightMode(enabled: boolean): void {
    this.ultraLightMode = enabled;
    this.setClimateMood(this.climateWxIndex, this.climateMaxGraphics);
  }

  public show(): void {
    this.isActive = true;
    this.group.visible = true;
    this.setClimateMood(this.climateWxIndex, this.climateMaxGraphics);
  }

  public hide(): void {
    this.isActive = false;
    this.group.visible = false;
  }

  public update(elapsedTime: number, camera: THREE.PerspectiveCamera, squadCount = 0, dt = 0.016): void {
    if (!this.isActive) return;

    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.parallaxX = THREE.MathUtils.damp(this.parallaxX, this.targetParallaxX, 4.5, safeDt);
    this.parallaxY = THREE.MathUtils.damp(this.parallaxY, this.targetParallaxY, 4.5, safeDt);

    const driftX = Math.sin(elapsedTime * 0.38) * 0.30 + this.parallaxX;
    const driftY = Math.cos(elapsedTime * 0.28) * 0.16 + this.parallaxY;

    this.lobbyTimeUniform.value = elapsedTime;
    this.lobbyParallaxUniform.value.set(this.parallaxX, this.parallaxY);
    this.backdropMesh.position.x = 0.6 + driftX * 0.55;
    this.backdropMesh.position.y = 5.2 + driftY * 0.25;

    // Gentle breathing opacity on slim hero pad ring
    this.accentRingMat.opacity = 0.48 + Math.sin(elapsedTime * 2.2) * 0.12;
    this.accentOuterRingMat.opacity = 0.28 + Math.cos(elapsedTime * 1.9) * 0.08;

    // Lightweight falling snow update (zero GC; throttled to 30Hz buffer upload on mobile for locked 60 FPS)
    if (this.snowPoints.visible && (!this.isMobileLobby || (++this.snowFrameTick & 1) === 0)) {
      const snowDt = this.isMobileLobby ? safeDt * 2 : safeDt;
      const snowAttr = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const sArr = this.snowPositions;
      for (let i = 0; i < this.snowSeeds.length; i++) {
        const sf = this.snowSeeds[i];
        sf.y -= sf.fallSpeed * snowDt;
        sf.x -= 0.35 * snowDt;
        if (sf.y < -0.1) {
          sf.y = 9.4;
          sf.x = (Math.random() - 0.5) * 26;
        }
        if (sf.x < -13.5) sf.x = 13.5;
        sArr[i * 3] = sf.x + Math.sin(elapsedTime * 1.2 + sf.phase) * sf.sway + this.parallaxX * 0.2;
        sArr[i * 3 + 1] = sf.y;
        sArr[i * 3 + 2] = sf.z;
      }
      snowAttr.needsUpdate = true;
    }

    // Gentle natural winter breeze sway on spruce trees
    for (let ti = 0; ti < this.christmasTreeRigs.length; ti++) {
      const rig = this.christmasTreeRigs[ti];
      rig.group.rotation.z = Math.sin(elapsedTime * 0.95 + rig.phase) * 0.01;
      const starPulse = 0.42 + Math.sin(elapsedTime * 2.4 + rig.phase) * 0.07;
      rig.starHalo.scale.set(starPulse, starPulse, 1);
    }

    // Smooth hero-centered lobby camera framing & interactive zoom
    this.zoomOffset = THREE.MathUtils.damp(this.zoomOffset, this.targetZoomOffset, 9.0, safeDt);
    const squadPull =
      this.cameraLayoutMode === 'lobby' ? (squadCount === 0 ? 0 : squadCount === 1 ? 0.95 : 1.75) : 0;
    const isDesktopWide = typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
    const zoomFactor = this.cameraLayoutMode === 'lobby' ? this.zoomOffset : 0;
    let targetCamX = 0.08 + driftX * 0.12 - squadPull * 0.42 - zoomFactor * 0.18;
    let targetCamY = 1.62 + driftY * 0.08 + squadPull * 0.18 + zoomFactor * 0.14;
    let targetCamZ = Math.max(1.85, 3.55 + squadPull * 1.15 + zoomFactor * 1.15);
    let targetLookX = 0.72 - squadPull * 0.34;
    let targetLookY = 1.24 + squadPull * 0.06 - zoomFactor * 0.08;

    if (this.cameraLayoutMode === 'armory_hero') {
      const sideShift = isDesktopWide ? 0.82 : 0.06;
      targetCamX = 0.78 + sideShift * 0.6 + driftX * 0.10;
      targetCamY = 1.56 + driftY * 0.06;
      targetCamZ = isDesktopWide ? 3.22 : 3.58;
      targetLookX = 0.8 + sideShift;
      targetLookY = 1.18;
    } else if (this.cameraLayoutMode === 'armory_weapon') {
      // CODM Gunsmith close-up framing to showcase anodized gunmetal, EOTech reflex optic & AN/PEQ-15 module
      const sideShift = isDesktopWide ? 0.56 : 0.04;
      targetCamX = 0.82 + sideShift * 0.48 + driftX * 0.05;
      targetCamY = 1.42 + driftY * 0.04;
      targetCamZ = isDesktopWide ? 1.98 : 2.36;
      targetLookX = 0.82 + sideShift;
      targetLookY = 1.28;
    }

    if (!this.cameraInitialized) {
      this.cameraInitialized = true;
      this.cameraPosSmooth.set(targetCamX, targetCamY, targetCamZ);
      this.cameraLookSmooth.set(targetLookX, targetLookY, 0);
    } else {
      const dampRate = this.cameraLayoutMode === 'lobby' ? 7.5 : 8.5;
      this.cameraPosSmooth.x = THREE.MathUtils.damp(this.cameraPosSmooth.x, targetCamX, dampRate, safeDt);
      this.cameraPosSmooth.y = THREE.MathUtils.damp(this.cameraPosSmooth.y, targetCamY, dampRate, safeDt);
      this.cameraPosSmooth.z = THREE.MathUtils.damp(this.cameraPosSmooth.z, targetCamZ, dampRate, safeDt);
      this.cameraLookSmooth.x = THREE.MathUtils.damp(this.cameraLookSmooth.x, targetLookX, dampRate, safeDt);
      this.cameraLookSmooth.y = THREE.MathUtils.damp(this.cameraLookSmooth.y, targetLookY, dampRate, safeDt);
    }
    camera.position.copy(this.cameraPosSmooth);
    camera.lookAt(this.cameraLookSmooth);
  }

  public setCameraLayoutMode(mode: LobbyCameraMode): void {
    this.cameraLayoutMode = mode;
  }

  public adjustZoom(delta: number): void {
    this.targetZoomOffset = THREE.MathUtils.clamp(this.targetZoomOffset + delta, -1.25, 1.15);
  }

  public setZoom(level: number): void {
    this.targetZoomOffset = THREE.MathUtils.clamp(level, -1.25, 1.15);
  }

  public resetView(): void {
    this.targetZoomOffset = 0;
  }

  public setChristmasMode(enabled: boolean): void {
    this.christmasEnabled = enabled;
    const showSnow = !this.ultraLightMode && !this.isMobileLobby && (enabled || this.climateWxIndex === 4);
    this.snowPoints.visible = showSnow;
    this.lobbySnowIntensityUniform.value = showSnow ? (this.climateWxIndex === 4 ? 0.85 : 0.45) : 0.0;
    this.christmasDecorGroup.visible = enabled;
  }

  public isChristmasMode(): boolean {
    return this.christmasEnabled;
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    if (this.externalTex) {
      this.externalTex.dispose();
      this.externalTex = null;
    }
    for (const tex of this.disposableTextures) {
      tex.dispose();
    }
    for (const geo of this.disposableGeometries) {
      geo.dispose();
    }
    for (const mat of this.disposableMaterials) {
      mat.dispose();
    }
    this.disposableTextures.length = 0;
    this.disposableGeometries.length = 0;
    this.disposableMaterials.length = 0;
  }
}
