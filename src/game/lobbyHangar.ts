import * as THREE from 'three';
import type { LobbyCameraMode } from './types';

interface EmberSeed {
  x: number;
  y: number;
  z: number;
  speed: number;
  phase: number;
}

interface FlyingHeliRig {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  beaconMat: THREE.MeshBasicMaterial;
  baseY: number;
  baseZ: number;
  speed: number;
  phase: number;
  dir: 1 | -1;
  spanX: number;
}

export interface LobbyHangarOptions {
  backgroundImageUrl?: string | null;
}

/**
 * 3D Animated Hangar Lobby stage for Mini Hero Pro.
 * Renders the sunset airfield backdrop with parallax, floating golden embers,
 * tactical hangar architecture, sweeping studio spotlights, AND animated 3D
 * war vehicles (armored battle tank + patrolling tactical humvee/APC) and
 * 3 war helicopters (1 idling on helipad + 2 Apache gunships patrolling sky).
 */
export class LobbyHangarStage {
  public readonly group: THREE.Group;
  public readonly backgroundColor = new THREE.Color(0x0d1b2f);
  public readonly fog = new THREE.FogExp2(0x132642, 0.0082);
  public isActive = false;
  private cameraLayoutMode: LobbyCameraMode = 'lobby';

  private readonly backdropMesh: THREE.Mesh;
  private readonly backdropMat: THREE.MeshBasicMaterial;
  private readonly skyBackdropMat: THREE.ShaderMaterial;
  private readonly fallbackTex: THREE.CanvasTexture;
  private externalTex: THREE.Texture | null = null;
  private readonly lobbyTimeUniform = { value: 0 };
  private readonly lobbyParallaxUniform = { value: new THREE.Vector2(0, 0) };
  private readonly lobbyBgTexUniform: { value: THREE.Texture | null } = { value: null };
  private readonly lobbyHasBgTexUniform = { value: 0 };
  private readonly lobbyClimateTintUniform = { value: new THREE.Color(1.06, 1.04, 1.02) };
  private readonly lobbyClimateGlowUniform = { value: new THREE.Color(0.18, 0.78, 0.96) };
  private readonly lobbyMaxBoostUniform = { value: 1.1 };
  private readonly lobbySnowIntensityUniform = { value: 0.85 };
  private climateWxIndex = 0;
  private climateMaxGraphics = true;

  private readonly particles: THREE.Points;
  private readonly particlePositions: Float32Array;
  private readonly particleSeeds: EmberSeed[] = [];

  // Multi-layer 3D/5D falling snowstorm
  private readonly snowPoints: THREE.Points;
  private readonly snowPositions: Float32Array;
  private readonly snowSeeds: { x: number; y: number; z: number; fallSpeed: number; sway: number; phase: number }[] = [];

  // Flying 5D stylized animated Santa Claus & Reindeer Sleigh + golden stardust trail
  private readonly santaGroup: THREE.Group;
  private readonly santaWaveArm: THREE.Group;
  private readonly santaReindeerLegs: THREE.Object3D[] = [];
  private readonly santaRudolphNoseMat: THREE.MeshBasicMaterial;
  private readonly santaTrailPoints: THREE.Points;
  private readonly santaTrailPositions: Float32Array;
  private readonly santaTrailAges: Float32Array;
  private santaTrailCursor = 0;
  private santaTrailSpawnAccum = 0;
  private readonly christmasLightMats: THREE.MeshBasicMaterial[] = [];

  private readonly spotCyan: THREE.SpotLight;
  private readonly spotAmber: THREE.SpotLight;
  private readonly accentRingMat: THREE.MeshBasicMaterial;
  private readonly accentGlowMat: THREE.MeshBasicMaterial;

  // Animated 3D War Vehicles & War Helicopters
  private readonly tankGroup: THREE.Group;
  private readonly tankTurret: THREE.Group;
  private readonly tankBeaconMat: THREE.MeshBasicMaterial;
  private readonly humveeGroup: THREE.Group;
  private readonly humveeWheels: THREE.Mesh[] = [];
  private readonly humveeTurret: THREE.Group;
  private readonly humveeBeaconMat: THREE.MeshBasicMaterial;
  private readonly padHeliGroup: THREE.Group;
  private readonly padHeliMainRotor: THREE.Group;
  private readonly padHeliTailRotor: THREE.Group;
  private readonly padHeliBeaconMat: THREE.MeshBasicMaterial;
  private readonly flyingHelis: FlyingHeliRig[] = [];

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

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.disposableTextures.push(t);
    return t;
  }

  private createTarmacTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
    const sz = 512;
    const c = document.createElement('canvas');
    c.width = c.height = sz;
    const g = c.getContext('2d')!;
    const bc = document.createElement('canvas');
    bc.width = bc.height = sz;
    const bg = bc.getContext('2d')!;

    g.fillStyle = '#252d39';
    g.fillRect(0, 0, sz, sz);
    bg.fillStyle = '#7c7c7c';
    bg.fillRect(0, 0, sz, sz);

    // Realistic poured concrete slab joints with tar sealant
    g.strokeStyle = 'rgba(9, 13, 20, 0.62)';
    g.lineWidth = 3;
    bg.strokeStyle = '#2c2c2c';
    bg.lineWidth = 4;
    for (let i = 0; i <= 4; i++) {
      const p = (i / 4) * sz;
      g.beginPath();
      g.moveTo(p, 0);
      g.lineTo(p, sz);
      g.moveTo(0, p);
      g.lineTo(sz, p);
      g.stroke();
      bg.beginPath();
      bg.moveTo(p, 0);
      bg.lineTo(p, sz);
      bg.moveTo(0, p);
      bg.lineTo(sz, p);
      bg.stroke();
    }

    // Subtle weathered concrete tonal variation & oil tire marks
    for (let i = 0; i < 2800; i++) {
      const x = (i * 293 + ((i * 47) % 89)) % sz;
      const y = (i * 467 + ((i * 29) % 73)) % sz;
      const bright = i % 3 === 0;
      g.fillStyle = bright ? 'rgba(186, 198, 214, 0.09)' : 'rgba(8, 12, 18, 0.14)';
      g.fillRect(x, y, 2, 2);
      bg.fillStyle = bright ? 'rgba(205,205,205,0.20)' : 'rgba(52,52,52,0.22)';
      bg.fillRect(x, y, 2, 2);
    }

    // Weathered golden-amber airfield centerline stripes
    g.fillStyle = 'rgba(234, 179, 8, 0.48)';
    for (let y = 24; y < sz; y += 128) {
      g.fillRect(sz * 0.5 - 7, y, 14, 68);
    }

    const map = this.trackTex(new THREE.CanvasTexture(c));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(9, 9);
    map.anisotropy = 16;

    const bumpMap = this.trackTex(new THREE.CanvasTexture(bc));
    bumpMap.colorSpace = THREE.NoColorSpace;
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(9, 9);
    bumpMap.anisotropy = 16;

    return { map, bumpMap };
  }

  private createSoftEmberTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 248, 220, 1)');
    grad.addColorStop(0.28, 'rgba(251, 191, 36, 0.85)');
    grad.addColorStop(0.65, 'rgba(245, 158, 11, 0.22)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createSnowflakeTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, 64, 64);
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 28);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.45, 'rgba(224, 242, 254, 0.85)');
    grad.addColorStop(1, 'rgba(224, 242, 254, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    // Crisp 6-pointed crystalline snowflake arms
    g.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    g.lineWidth = 2.2;
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const cx = 32 + Math.cos(a) * 20;
      const cy = 32 + Math.sin(a) * 20;
      g.beginPath();
      g.moveTo(32, 32);
      g.lineTo(cx, cy);
      g.stroke();
    }
    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createHangarWallTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#182130';
    g.fillRect(0, 0, 256, 256);

    // Corrugated steel ribbing
    for (let x = 0; x < 256; x += 16) {
      g.fillStyle = 'rgba(255, 255, 255, 0.06)';
      g.fillRect(x, 0, 5, 256);
      g.fillStyle = 'rgba(0, 0, 0, 0.28)';
      g.fillRect(x + 9, 0, 6, 256);
    }
    // Horizontal structural girder seams
    g.fillStyle = '#0f172a';
    g.fillRect(0, 84, 256, 8);
    g.fillRect(0, 174, 256, 8);
    // Yellow/black tactical hazard footer stripe
    g.fillStyle = '#d97706';
    g.fillRect(0, 224, 256, 24);
    g.fillStyle = '#111827';
    for (let x = -32; x < 288; x += 28) {
      g.beginPath();
      g.moveTo(x, 248);
      g.lineTo(x + 14, 224);
      g.lineTo(x + 26, 224);
      g.lineTo(x + 12, 248);
      g.closePath();
      g.fill();
    }
    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    return tex;
  }

  private createMilitaryCrateTexture(baseHex: string, accentHex: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 8;
    g.strokeRect(10, 10, 108, 108);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(14, 58, 100, 12);
    g.fillStyle = '#111827';
    const b = 18;
    g.fillRect(0, 0, b, b);
    g.fillRect(128 - b, 0, b, b);
    g.fillRect(0, 128 - b, b, b);
    g.fillRect(128 - b, 128 - b, b, b);
    g.fillStyle = accentHex;
    g.fillRect(26, 24, 38, 6);
    g.fillRect(26, 34, 22, 4);
    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(3, 6, 12, 0.72)');
    grad.addColorStop(0.55, 'rgba(3, 6, 12, 0.36)');
    grad.addColorStop(1, 'rgba(3, 6, 12, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return this.trackTex(new THREE.CanvasTexture(c));
  }

  constructor(scene: THREE.Scene, options: LobbyHangarOptions = {}) {
    this.group = new THREE.Group();
    this.group.name = 'MHP_LobbyHangarGroup';
    this.group.visible = false;

    // 1. Engine 6 5D Christmas & War Animated Sky Backdrop (blends holiday war loadscreen + live GPU blizzard snow & aurora!)
    this.fallbackTex = this.createFallbackBackdropTexture();
    this.lobbyBgTexUniform.value = this.fallbackTex;
    const backdropGeo = new THREE.PlaneGeometry(58, 28);
    this.disposableGeometries.push(backdropGeo);

    this.backdropMat = new THREE.MeshBasicMaterial({
      map: this.fallbackTex,
      depthWrite: false,
      fog: false,
    });
    this.disposableMaterials.push(this.backdropMat);

    this.skyBackdropMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.lobbyTimeUniform,
        uParallax: this.lobbyParallaxUniform,
        uBgTex: this.lobbyBgTexUniform,
        uHasBgTex: this.lobbyHasBgTexUniform,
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
uniform sampler2D uBgTex;
uniform float uHasBgTex;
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
float fbm(vec2 p){
  float s = 0.0, a = 0.52;
  mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
  for(int i = 0; i < 4; i++){ s += a * n2(p); p = m * p * 2.03 + vec2(9.2, 5.7); a *= 0.49; }
  return s;
}
float snowLayer(vec2 uv, float scale, float speed, float wind, float t){
  vec2 p = uv * scale;
  p.y += t * speed;
  p.x += sin(t * 0.8 + p.y * 0.4) * 0.45 + t * wind;
  vec2 id = floor(p);
  vec2 f = fract(p) - 0.5;
  float r = h21(id);
  vec2 off = vec2(fract(r * 19.3) - 0.5, fract(r * 41.7) - 0.5) * 0.56;
  float d = length(f - off);
  float size = mix(0.05, 0.14, fract(r * 73.1));
  return smoothstep(size, size * 0.18, d) * step(0.52, r);
}
void main(){
  vec2 uv = vUv;
  vec2 pUv = clamp((uv - 0.5) * 0.94 + 0.5 + uParallax * vec2(-0.014, -0.008), 0.002, 0.998);

  vec3 col;
  if(uHasBgTex > 0.5){
    // High-fidelity Christmas & War 5D Loadscreen integrated directly into the living 3D Lobby sky
    col = texture2D(uBgTex, pUv).rgb;
    // Live animated Aurora / Climate Atmosphere shimmer sweeping over upper sky
    float aurWave = sin(uv.x * 7.5 + uTime * 0.55) * 0.5 + 0.5;
    float aurMask = smoothstep(0.40, 0.88, uv.y) * smoothstep(1.0, 0.68, uv.y) * (0.35 + 0.65 * n2(vec2(uv.x * 4.2 + uTime * 0.08, uv.y * 2.5)));
    vec3 aurCol = mix(uClimateGlow, vec3(1.0, 0.62, 0.28), aurWave * 0.28);
    col += aurCol * aurMask * 0.24 * uMaxBoost;
    // Horizon glow & ground blend
    float bottomBlend = smoothstep(0.24, 0.0, uv.y);
    col = mix(col, vec3(0.14, 0.22, 0.34) * uClimateTint, bottomBlend * 0.48);
  } else {
    float h = clamp((uv.y - 0.16) / 0.84, 0.0, 1.0);
    vec3 zenith = vec3(0.04, 0.09, 0.20);
    vec3 midSky = vec3(0.09, 0.21, 0.38);
    vec3 horizonCol = vec3(0.32, 0.48, 0.68);
    col = mix(horizonCol, midSky, smoothstep(0.0, 0.45, h));
    col = mix(col, zenith, smoothstep(0.38, 0.96, h));

    // Luminous full sun/moon glow synced to selected climate
    vec2 moonUv = vec2(0.56 - uParallax.x * 0.015, 0.62 - uParallax.y * 0.01);
    float mDist = length((uv - moonUv) * vec2(1.9, 1.0));
    col += mix(vec3(0.84, 0.93, 1.0), uClimateGlow, 0.45) * (exp(-mDist * 4.2) * 0.52 + smoothstep(0.085, 0.055, mDist) * 0.95);

    // Dynamic Climate Atmosphere Curtains
    float aur = fbm(vec2(uv.x * 3.8 + uTime * 0.06, uv.y * 2.2 - uTime * 0.03));
    float aurBand = smoothstep(0.45, 0.76, aur) * smoothstep(0.30, 0.75, uv.y) * smoothstep(0.98, 0.65, uv.y);
    col += mix(uClimateGlow, vec3(0.98, 0.42, 0.28), sin(uv.x * 6.0 + uTime * 0.4) * 0.28 + 0.28) * aurBand * 0.54;

    // Snow-capped mountain peaks
    float ridge = 0.24 + 0.075 * sin(uv.x * 9.5 + 0.8) + 0.035 * sin(uv.x * 23.0 + 2.1);
    if(uv.y < ridge){
      float snowCap = smoothstep(ridge - 0.055, ridge - 0.008, uv.y);
      col = mix(vec3(0.11, 0.17, 0.28), vec3(0.82, 0.90, 0.98), snowCap * 0.82);
    }
    // Warm festive runway holiday beacons
    float bx = fract(uv.x * 16.0) - 0.5;
    float by = (uv.y - 0.185) * 14.0;
    float bGlow = exp(-(bx * bx * 12.0 + by * by * 14.0)) * (0.75 + 0.25 * sin(uTime * 3.8 + floor(uv.x * 16.0)));
    vec3 bCol = mod(floor(uv.x * 16.0), 2.0) < 0.5 ? vec3(1.0, 0.28, 0.28) : vec3(1.0, 0.84, 0.34);
    col += bCol * bGlow * 0.85;
  }

  // Apply Free Fire MAX live climate color grade & vibrance right inside Lobby Hangar
  col *= uClimateTint;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, uMaxBoost);

  // Live GPU falling snow across background sky when Christmas or Neve & Geada is active
  if(uSnowIntensity > 0.05){
    float snFar = snowLayer(uv + uParallax * 0.012, 20.0, 0.56, -0.18, uTime);
    col += vec3(0.92, 0.97, 1.0) * (snFar * 0.68 * uSnowIntensity);
  }

  gl_FragColor = vec4(col, 1.0);
}`,
    });
    this.disposableMaterials.push(this.skyBackdropMat);

    if (options.backgroundImageUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(
        options.backgroundImageUrl,
        (loadedTex) => {
          loadedTex.colorSpace = THREE.SRGBColorSpace;
          loadedTex.anisotropy = 8;
          this.externalTex = loadedTex;
          this.lobbyBgTexUniform.value = loadedTex;
          this.lobbyHasBgTexUniform.value = 1.0;
        },
        undefined,
        () => {
          // Keep procedural aurora & snow Christmas sky if external image fails
        },
      );
    }

    this.backdropMesh = new THREE.Mesh(backdropGeo, this.skyBackdropMat);
    this.backdropMesh.position.set(0.5, 5.4, -18.5);
    this.group.add(this.backdropMesh);

    const isMobileHangar =
      typeof window !== 'undefined' &&
      (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));

    // 2. Floating golden Christmas stardust sparkles in the hangar air
    const particleCount = isMobileHangar ? 20 : 42;
    this.particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const x = (Math.random() - 0.5) * 22;
      const y = Math.random() * 7.5 + 0.5;
      const z = -11 + Math.random() * 7;
      this.particlePositions[i * 3] = x;
      this.particlePositions[i * 3 + 1] = y;
      this.particlePositions[i * 3 + 2] = z;
      this.particleSeeds.push({
        x,
        y,
        z,
        speed: 0.25 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
      });
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    this.disposableGeometries.push(pGeo);

    const emberTex = this.createSoftEmberTexture();
    const pMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      map: emberTex,
      size: 0.22,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.disposableMaterials.push(pMat);

    this.particles = new THREE.Points(pGeo, pMat);
    this.group.add(this.particles);

    // 2b. Multi-Layer 3D/5D Falling Christmas Snowstorm across foreground, hero & hangar depths!
    const snowCount = isMobileHangar ? 72 : 155;
    this.snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      const x = (Math.random() - 0.5) * 32;
      const y = Math.random() * 10.5;
      const z = -15.5 + Math.random() * 19.5;
      this.snowPositions[i * 3] = x;
      this.snowPositions[i * 3 + 1] = y;
      this.snowPositions[i * 3 + 2] = z;
      this.snowSeeds.push({
        x,
        y,
        z,
        fallSpeed: 1.05 + Math.random() * 1.45,
        sway: 0.38 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
      });
    }
    const snowGeo = this.trackGeo(new THREE.BufferGeometry());
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const snowTex = this.createSnowflakeTexture();
    const snowMat = this.trackMat(
      new THREE.PointsMaterial({
        color: 0xf0f9ff,
        map: snowTex,
        size: 0.24,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    this.group.add(this.snowPoints);

    // 3. Balanced Christmas-Winter Hangar Studio Spotlights (icy arctic rim + warm festive golden key)
    this.spotCyan = new THREE.SpotLight(0xbae6fd, 2.05, 28, Math.PI / 4, 0.72);
    this.spotCyan.position.set(-4.2, 6.2, 3.2);
    this.spotCyan.target.position.set(0.8, 1.25, 0);

    this.spotAmber = new THREE.SpotLight(0xffd27d, 2.65, 28, Math.PI / 4, 0.68);
    this.spotAmber.position.set(4.8, 5.8, 4.0);
    this.spotAmber.target.position.set(0.8, 1.15, 0);

    if (!isMobileHangar) {
      this.group.add(this.spotCyan);
      this.group.add(this.spotCyan.target);
      this.group.add(this.spotAmber);
      this.group.add(this.spotAmber.target);
    }

    // 4. Hangar architecture: Engine 6 5D Snow-Blanketed War Tarmac + Sparkling Ice Crystals + 3D Snowdrifts + Christmas Pine Trees
    const tarmacTex = this.createTarmacTextures();
    const floorGeo = new THREE.PlaneGeometry(68, 68);
    const floorMat = new THREE.MeshStandardMaterial({
      map: tarmacTex.map,
      bumpMap: tarmacTex.bumpMap,
      bumpScale: 0.085,
      color: 0xe2ecf8,
      roughness: 0.64,
      metalness: 0.14,
      envMapIntensity: 1.05,
    });
    floorMat.customProgramCacheKey = () => 'lobby-tarmac-christmas-5d-v1';
    floorMat.onBeforeCompile = (shader) => {
      shader.uniforms.uLobbyTime = this.lobbyTimeUniform;
      shader.vertexShader = `varying vec3 vTarmacWPos;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vTarmacWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `,
      );
      shader.fragmentShader =
        `uniform float uLobbyTime;\nvarying vec3 vTarmacWPos;\n` +
        `float tHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}\n` +
        `float tNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(tHash(i),tHash(i+vec2(1.0,0.0)),f.x),mix(tHash(i+vec2(0.0,1.0)),tHash(i+vec2(1.0,1.0)),f.x),f.y);}\n` +
        shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        // Thick glistening Christmas snow blanket on hangar runway with realistic tire tracks & sparkling ice crystals
        float tMacro = tNoise(vTarmacWPos.xz * 0.24);
        float tMid = tNoise(vTarmacWPos.xz * 0.85);
        float tMicro = tNoise(vTarmacWPos.xz * 5.6);
        float tirePath = smoothstep(0.6, 2.2, abs(vTarmacWPos.x - 0.8)) * 0.35 + 0.65;
        float snowMask = clamp(smoothstep(0.20, 0.72, tMacro * 0.68 + tMid * 0.32) * 0.86 * tirePath + 0.32, 0.0, 0.96);
        vec3 snowCol = mix(vec3(0.76, 0.86, 0.96), vec3(0.97, 0.99, 1.0), tMicro * 0.55 + 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.88, snowCol, snowMask);

        // Ice-glazed puddles & diamond snow crystal micro-sparkles catching aurora + holiday spotlights
        vec3 tView = normalize(cameraPosition - vTarmacWPos);
        float tFres = pow(1.0 - max(tView.y, 0.0), 3.4);
        float glintHash = tHash(floor(vTarmacWPos.xz * 18.0));
        float crystalGlint = step(0.955, glintHash) * (0.5 + 0.5 * sin(uLobbyTime * 4.5 + glintHash * 62.8)) * snowMask;
        vec3 holidayRefl = mix(vec3(0.32, 0.68, 0.94), vec3(1.0, 0.76, 0.38), smoothstep(-6.0, 8.0, vTarmacWPos.x));
        diffuseColor.rgb += holidayRefl * tFres * 0.28 + vec3(1.0, 0.99, 0.96) * crystalGlint * 0.75;
        `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        float icePatch = smoothstep(0.56, 0.78, tMacro);
        roughnessFactor = mix(0.68, 0.16, icePatch * 0.82);
        `,
      );
    };
    this.disposableGeometries.push(floorGeo);
    this.disposableMaterials.push(floorMat);

    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // 4a. Sculpted 3D Snowdrifts / Snowbanks piled organically on the snowy hangar ground (1 draw call!)
    {
      const driftGeo = this.trackGeo(new THREE.SphereGeometry(1.0, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55));
      const driftMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xeef6ff,
          roughness: 0.72,
          metalness: 0.04,
          envMapIntensity: 0.75,
        }),
      );
      const driftSpecs: [number, number, number, number, number][] = [
        [-4.2, -1.8, 2.3, 0.42, 1.9],
        [-7.5, -5.2, 3.4, 0.68, 2.6],
        [-11.0, -8.5, 4.2, 0.85, 3.2],
        [4.8, -1.9, 2.5, 0.45, 2.0],
        [8.4, -4.8, 3.6, 0.72, 2.8],
        [11.6, -9.2, 4.4, 0.92, 3.4],
        [-2.8, -11.5, 3.8, 0.62, 2.5],
        [3.6, -12.2, 4.1, 0.70, 2.7],
        [-6.0, 1.4, 2.6, 0.36, 1.9],
        [6.4, 1.2, 2.8, 0.38, 2.0],
        [-9.2, -1.6, 3.1, 0.58, 2.4],
        [9.8, -2.0, 3.3, 0.62, 2.5],
        [-0.4, -13.8, 4.6, 0.75, 2.9],
        [13.4, -5.5, 4.0, 0.82, 3.0],
      ];
      const drifts = new THREE.InstancedMesh(driftGeo, driftMat, driftSpecs.length);
      const dObj = new THREE.Object3D();
      for (let i = 0; i < driftSpecs.length; i++) {
        const [dx, dz, sx, sy, sz] = driftSpecs[i];
        dObj.position.set(dx, -0.04, dz);
        dObj.rotation.set(0, i * 0.85, 0);
        dObj.scale.set(sx, sy, sz);
        dObj.updateMatrix();
        drifts.setMatrixAt(i, dObj.matrix);
      }
      drifts.instanceMatrix.needsUpdate = true;
      drifts.receiveShadow = true;
      this.group.add(drifts);
    }

    // 4b. Decorated Glowing 3D Christmas Pine Trees framing the snowy war hangar!
    {
      const trunkMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x4a2e1b, roughness: 0.92 }));
      const pineMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x164e2e, roughness: 0.84 }));
      const snowCapMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f7ff, roughness: 0.62 }));
      const starMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      const bulbColors = [0xff3b3b, 0xfbbf24, 0x38bdf8, 0x34d399];
      const bulbMats = bulbColors.map((hex) => {
        const m = this.trackMat(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 1 }));
        this.christmasLightMats.push(m);
        return m;
      });
      const trunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.26, 0.95, 8));
      const cone1Geo = this.trackGeo(new THREE.ConeGeometry(1.45, 1.9, 9));
      const cone2Geo = this.trackGeo(new THREE.ConeGeometry(1.12, 1.65, 9));
      const cone3Geo = this.trackGeo(new THREE.ConeGeometry(0.76, 1.35, 9));
      const snowRingGeo = this.trackGeo(new THREE.ConeGeometry(0.78, 0.42, 9));
      const starGeo = this.trackGeo(new THREE.OctahedronGeometry(0.24, 0));
      const bulbGeo = this.trackGeo(new THREE.SphereGeometry(0.085, 8, 8));

      const treePlacements: [number, number, number][] = [
        [-5.6, -4.6, 1.18],
        [6.3, -4.9, 1.24],
        [-9.8, -9.8, 1.42],
        [9.6, -9.4, 1.36],
      ];
      for (let t = 0; t < treePlacements.length; t++) {
        const [tx, tz, sc] = treePlacements[t];
        const tree = new THREE.Group();
        tree.position.set(tx, 0, tz);
        tree.scale.setScalar(sc);

        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 0.47;
        tree.add(trunk);

        const c1 = new THREE.Mesh(cone1Geo, pineMat);
        c1.position.y = 1.6;
        tree.add(c1);

        const c2 = new THREE.Mesh(cone2Geo, pineMat);
        c2.position.y = 2.62;
        tree.add(c2);

        const c3 = new THREE.Mesh(cone3Geo, pineMat);
        c3.position.y = 3.55;
        tree.add(c3);

        // Fresh snow cap resting on the upper pine tip
        const cap = new THREE.Mesh(snowRingGeo, snowCapMat);
        cap.position.y = 4.02;
        tree.add(cap);

        // Glowing golden Christmas star topper
        const star = new THREE.Mesh(starGeo, starMat);
        star.position.y = 4.35;
        tree.add(star);

        // Twinkling colorful Christmas ornaments spiralling up the tree
        for (let b = 0; b < 14; b++) {
          const frac = b / 13;
          const by = 1.05 + frac * 2.85;
          const br = (1.32 - frac * 0.92);
          const ba = b * 1.45 + t * 0.8;
          const bulb = new THREE.Mesh(bulbGeo, bulbMats[(b + t) % bulbMats.length]);
          bulb.position.set(Math.cos(ba) * br, by, Math.sin(ba) * br);
          tree.add(bulb);
        }

        this.christmasDecorGroup.add(tree);
      }

      // Festive 3D wrapped gift boxes stacked near the foreground pine trees (multi-part box + cross ribbons)
      const giftBoxGeo = this.trackGeo(new THREE.BoxGeometry(0.46, 0.38, 0.46));
      const ribbonXGeo = this.trackGeo(new THREE.BoxGeometry(0.49, 0.40, 0.08));
      const ribbonZGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 0.40, 0.49));
      const bowGeo = this.trackGeo(new THREE.TorusGeometry(0.075, 0.025, 6, 10));
      const giftWrapMats = [
        this.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48, metalness: 0.12 })),
        this.trackMat(new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.52, metalness: 0.1 })),
        this.trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.46, metalness: 0.16 })),
      ];
      const ribbonGoldMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.72 }),
      );
      const giftSpots: [number, number, number, number, number][] = [
        [-4.55, -3.55, 1.0, 0.35, 0],
        [-4.02, -3.22, 0.78, -0.45, 1],
        [-4.35, -3.38, 0.62, 0.2, 2],
        [5.25, -3.75, 1.05, -0.3, 1],
        [4.72, -3.42, 0.82, 0.5, 0],
      ];
      for (let gIdx = 0; gIdx < giftSpots.length; gIdx++) {
        const [gx, gz, gScale, gRot, matIdx] = giftSpots[gIdx];
        const gift = new THREE.Group();
        gift.position.set(gx, gIdx === 2 ? 0.38 : 0, gz);
        gift.rotation.y = gRot;
        gift.scale.setScalar(gScale);
        const body = new THREE.Mesh(giftBoxGeo, giftWrapMats[matIdx]);
        body.position.y = 0.19;
        gift.add(body);
        const rx = new THREE.Mesh(ribbonXGeo, ribbonGoldMat);
        rx.position.y = 0.19;
        gift.add(rx);
        const rz = new THREE.Mesh(ribbonZGeo, ribbonGoldMat);
        rz.position.y = 0.19;
        gift.add(rz);
        const bowL = new THREE.Mesh(bowGeo, ribbonGoldMat);
        bowL.position.set(-0.06, 0.41, 0);
        bowL.rotation.y = 0.4;
        gift.add(bowL);
        const bowR = new THREE.Mesh(bowGeo, ribbonGoldMat);
        bowR.position.set(0.06, 0.41, 0);
        bowR.rotation.y = -0.4;
        gift.add(bowR);
        this.christmasDecorGroup.add(gift);
      }

      this.group.add(this.christmasDecorGroup);
    }

    // 4c. Frost-Tipped Living Perimeter Airfield Grass (1 single InstancedMesh draw call, GPU animated!)
    {
      const gCanvas = document.createElement('canvas');
      gCanvas.width = gCanvas.height = 128;
      const gx = gCanvas.getContext('2d')!;
      gx.clearRect(0, 0, 128, 128);
      for (let b = 0; b < 24; b++) {
        const bx = 14 + (b / 23) * 100 + ((b % 3) - 1) * 3;
        const bh = 54 + ((b * 37) % 62);
        const lean = ((b % 5) - 2) * 9;
        const grad = gx.createLinearGradient(bx, 128, bx + lean, 128 - bh);
        grad.addColorStop(0, '#1e3824');
        grad.addColorStop(0.55, '#467a52');
        grad.addColorStop(0.84, '#d8ecfc');
        grad.addColorStop(1, '#ffffff');
        gx.strokeStyle = grad;
        gx.lineWidth = 3.6 - (b % 3) * 0.7;
        gx.lineCap = 'round';
        gx.beginPath();
        gx.moveTo(bx, 128);
        gx.quadraticCurveTo(bx + lean * 0.45, 128 - bh * 0.55, bx + lean, 128 - bh);
        gx.stroke();
      }
      const gTex = this.trackTex(new THREE.CanvasTexture(gCanvas));
      gTex.colorSpace = THREE.SRGBColorSpace;
      gTex.anisotropy = 8;

      const tuftParts: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 3; k++) {
        const card = new THREE.PlaneGeometry(0.95, 0.62, 1, 2);
        card.translate(0, 0.31, 0);
        card.rotateY((k * Math.PI) / 3);
        tuftParts.push(card);
      }
      const vertCount = tuftParts.reduce((a, g) => a + g.attributes.position.count, 0);
      const idxCount = tuftParts.reduce((a, g) => a + (g.index ? g.index.count : g.attributes.position.count), 0);
      const mergedPos = new Float32Array(vertCount * 3);
      const mergedNorm = new Float32Array(vertCount * 3);
      const mergedUv = new Float32Array(vertCount * 2);
      const mergedIdx = new Uint16Array(idxCount);
      let vOff = 0;
      let iOff = 0;
      for (const part of tuftParts) {
        mergedPos.set(part.attributes.position.array as Float32Array, vOff * 3);
        mergedNorm.set(part.attributes.normal.array as Float32Array, vOff * 3);
        mergedUv.set(part.attributes.uv.array as Float32Array, vOff * 2);
        const pIdx = part.index!;
        for (let j = 0; j < pIdx.count; j++) {
          mergedIdx[iOff++] = pIdx.getX(j) + vOff;
        }
        vOff += part.attributes.position.count;
        part.dispose();
      }
      const lobbyGrassGeo = this.trackGeo(new THREE.BufferGeometry());
      lobbyGrassGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
      lobbyGrassGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
      lobbyGrassGeo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
      lobbyGrassGeo.setIndex(new THREE.BufferAttribute(mergedIdx, 1));

      const lobbyGrassMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          map: gTex,
          alphaTest: 0.32,
          side: THREE.DoubleSide,
          roughness: 0.78,
          metalness: 0.0,
          envMapIntensity: 0.45,
        }),
      );
      lobbyGrassMat.customProgramCacheKey = () => 'lobby-grass-christmas-v1';
      lobbyGrassMat.onBeforeCompile = (shader) => {
        shader.uniforms.uLobbyTime = this.lobbyTimeUniform;
        shader.vertexShader = `uniform float uLobbyTime;\nvarying float vLGTip;\n` + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float lgTip = clamp(position.y / 0.62, 0.0, 1.0);
          vec3 lgW = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float lgWave = sin(uLobbyTime * 2.1 + lgW.x * 0.42 + lgW.z * 0.38) * 0.11 + cos(uLobbyTime * 3.8 + lgW.x * 0.9) * 0.035;
          transformed.x += lgWave * lgTip * lgTip;
          transformed.z += lgWave * 0.6 * lgTip * lgTip;
          vLGTip = lgTip;
          `,
        );
        shader.fragmentShader = `varying float vLGTip;\n` + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb * 0.72, vec3(0.92, 0.96, 1.0), vLGTip * 0.52);
          `,
        );
      };

      const tuftCount = isMobileHangar ? 72 : 168;
      const lobbyGrass = new THREE.InstancedMesh(lobbyGrassGeo, lobbyGrassMat, tuftCount);
      const gDummy = new THREE.Object3D();
      for (let i = 0; i < tuftCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const s1 = ((i * 73 + 19) % 100) / 100;
        const s2 = ((i * 137 + 41) % 100) / 100;
        const gxPos = side * (6.2 + s1 * 11.5);
        const gzPos = -15.2 + s2 * 13.8;
        const gScale = 0.72 + ((i * 29) % 10) * 0.07;
        gDummy.position.set(gxPos, 0.0, gzPos);
        gDummy.rotation.set(0, s1 * Math.PI * 2, 0);
        gDummy.scale.set(gScale, gScale * (0.85 + s2 * 0.45), gScale);
        gDummy.updateMatrix();
        lobbyGrass.setMatrixAt(i, gDummy.matrix);
      }
      lobbyGrass.instanceMatrix.needsUpdate = true;
      lobbyGrass.receiveShadow = true;
      this.group.add(lobbyGrass);
    }

    // 4d. Flying 3D/5D Stylized Cartoon Santa Claus & Illuminated Reindeer Sleigh + Golden Stardust Trail!
    {
      const santaGroup = new THREE.Group();
      const redSuitMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xe11d2e, roughness: 0.42, metalness: 0.08, emissive: 0x3b070c, emissiveIntensity: 0.35 }),
      );
      const sleighGoldMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.85, emissive: 0x78350f, emissiveIntensity: 0.45 }),
      );
      const whiteFurMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, emissive: 0xcbd5e1, emissiveIntensity: 0.22 }),
      );
      const skinMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xfed7aa, roughness: 0.65 }));
      const beltMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 }));
      const sackMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78 }));
      const deerMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x9c5528, roughness: 0.68 }));
      const antlerMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2b887, roughness: 0.75 }));
      this.santaRudolphNoseMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xff2424 }));

      // Gleaming Crimson Sleigh Body & Curved Golden Runners (faces +Z)
      const sleighBase = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.15, 0.48, 2.05)), redSuitMat);
      sleighBase.position.set(0, 0.36, -0.3);
      santaGroup.add(sleighBase);

      const sleighBack = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.18, 0.72, 0.22)), redSuitMat);
      sleighBack.position.set(0, 0.74, -1.26);
      sleighBack.rotation.x = -0.22;
      santaGroup.add(sleighBack);

      const sleighTrim = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.22, 0.09, 2.12)), sleighGoldMat);
      sleighTrim.position.set(0, 0.61, -0.3);
      santaGroup.add(sleighTrim);

      for (const side of [-0.52, 0.52]) {
        const runner = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.08, 0.08, 2.55)), sleighGoldMat);
        runner.position.set(side, 0.04, -0.2);
        santaGroup.add(runner);
        const curl = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.24, 0.045, 8, 12, Math.PI)), sleighGoldMat);
        curl.position.set(side, 0.28, 1.05);
        curl.rotation.y = Math.PI / 2;
        santaGroup.add(curl);
      }

      // Overflowing gift sack & colorful wrapped holiday boxes behind Santa
      const giftSack = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.46, 12, 10)), sackMat);
      giftSack.position.set(0, 0.85, -0.88);
      santaGroup.add(giftSack);
      const gift1 = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.32, 0.32, 0.32)), sleighGoldMat);
      gift1.position.set(-0.28, 1.12, -0.78);
      gift1.rotation.set(0.2, 0.4, -0.15);
      santaGroup.add(gift1);
      const gift2 = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.28, 0.28, 0.28)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 })),
      );
      gift2.position.set(0.28, 1.08, -0.82);
      gift2.rotation.set(-0.15, -0.3, 0.2);
      santaGroup.add(gift2);

      // Stylized 5D Cartoon Santa Claus sitting proudly in the sleigh
      const santaTorso = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.44, 12, 10)), redSuitMat);
      santaTorso.scale.set(1.0, 1.15, 0.95);
      santaTorso.position.set(0, 0.96, 0.02);
      santaGroup.add(santaTorso);

      const santaBelt = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.14, 12)), beltMat);
      santaBelt.position.set(0, 0.84, 0.02);
      santaGroup.add(santaBelt);

      const buckle = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.18, 0.16, 0.08)), sleighGoldMat);
      buckle.position.set(0, 0.84, 0.46);
      santaGroup.add(buckle);

      const santaHead = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.28, 12, 10)), skinMat);
      santaHead.position.set(0, 1.56, 0.06);
      santaGroup.add(santaHead);

      const santaBeard = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.26, 10, 8)), whiteFurMat);
      santaBeard.scale.set(1.05, 1.15, 0.82);
      santaBeard.position.set(0, 1.38, 0.22);
      santaGroup.add(santaBeard);

      const hatBrim = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.26, 0.07, 8, 14)), whiteFurMat);
      hatBrim.rotation.x = Math.PI / 2;
      hatBrim.position.set(0, 1.76, 0.06);
      santaGroup.add(hatBrim);

      const hatCone = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.25, 0.58, 10)), redSuitMat);
      hatCone.position.set(0, 2.02, -0.02);
      hatCone.rotation.x = -0.35;
      santaGroup.add(hatCone);

      const hatPom = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.09, 8, 8)), whiteFurMat);
      hatPom.position.set(0, 2.26, -0.14);
      santaGroup.add(hatPom);

      // Animated waving right arm!
      const waveArm = new THREE.Group();
      waveArm.position.set(0.42, 1.24, 0.08);
      const armSleeve = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.10, 0.12, 0.56, 8)), redSuitMat);
      armSleeve.position.set(0, 0.26, 0);
      waveArm.add(armSleeve);
      const armCuff = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.12, 8, 8)), whiteFurMat);
      armCuff.position.set(0, 0.52, 0);
      waveArm.add(armCuff);
      const armGlove = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.11, 8, 8)), sackMat);
      armGlove.position.set(0, 0.62, 0);
      waveArm.add(armGlove);
      santaGroup.add(waveArm);
      this.santaWaveArm = waveArm;

      // 2 Animated Flying Cartoon Reindeer pulled ahead of the sleigh (front one is Rudolph!)
      const legGeo = this.trackGeo(new THREE.CylinderGeometry(0.055, 0.045, 0.52, 6));
      const deerOffsets: [number, number, boolean][] = [
        [0, 2.45, false],
        [0, 4.35, true],
      ];
      for (const [dx, dz, isRudolph] of deerOffsets) {
        const deer = new THREE.Group();
        deer.position.set(dx, 0.42, dz);

        const body = new THREE.Mesh(this.trackGeo(new THREE.CapsuleGeometry(0.22, 0.56, 6, 10)), deerMat);
        body.rotation.x = Math.PI / 2;
        deer.add(body);

        const neck = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.10, 0.14, 0.42, 8)), deerMat);
        neck.position.set(0, 0.24, 0.34);
        neck.rotation.x = 0.42;
        deer.add(neck);

        const head = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.17, 10, 8)), deerMat);
        head.scale.set(0.85, 0.85, 1.35);
        head.position.set(0, 0.44, 0.50);
        deer.add(head);

        // Antlers
        for (const aSide of [-1, 1]) {
          const ant = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.022, 0.03, 0.42, 5)), antlerMat);
          ant.position.set(aSide * 0.12, 0.68, 0.42);
          ant.rotation.z = -aSide * 0.42;
          ant.rotation.x = -0.18;
          deer.add(ant);
        }

        // Festive red-gold harness collar
        const collar = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.17, 0.04, 6, 12)), redSuitMat);
        collar.position.set(0, 0.12, 0.28);
        collar.rotation.x = Math.PI / 2 - 0.3;
        deer.add(collar);

        if (isRudolph) {
          const rNose = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.085, 8, 8)), this.santaRudolphNoseMat);
          rNose.position.set(0, 0.44, 0.72);
          deer.add(rNose);
        }

        // 4 Animated Galloping Legs
        const legCoords: [number, number][] = [
          [-0.14, 0.24],
          [0.14, 0.24],
          [-0.14, -0.26],
          [0.14, -0.26],
        ];
        for (const [lx, lz] of legCoords) {
          const legPivot = new THREE.Group();
          legPivot.position.set(lx, -0.06, lz);
          const legMesh = new THREE.Mesh(legGeo, deerMat);
          legMesh.position.y = -0.24;
          legPivot.add(legMesh);
          deer.add(legPivot);
          this.santaReindeerLegs.push(legPivot);
        }

        santaGroup.add(deer);
      }

      // Golden luminous reins linking sleigh to reindeer
      for (const rSide of [-0.26, 0.26]) {
        const rein = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 4.1, 5)), sleighGoldMat);
        rein.rotation.x = Math.PI / 2;
        rein.position.set(rSide, 0.68, 2.35);
        santaGroup.add(rein);
      }

      santaGroup.scale.setScalar(0.88);
      santaGroup.position.set(-10, 5.4, -9.2);
      this.santaGroup = santaGroup;
      this.group.add(this.santaGroup);

      // 5D Magical Golden Stardust Ribbon streaming behind Santa's flying sleigh
      const trailCount = 44;
      this.santaTrailPositions = new Float32Array(trailCount * 3);
      this.santaTrailAges = new Float32Array(trailCount);
      for (let i = 0; i < trailCount; i++) {
        this.santaTrailPositions[i * 3] = 0;
        this.santaTrailPositions[i * 3 + 1] = -100;
        this.santaTrailPositions[i * 3 + 2] = 0;
        this.santaTrailAges[i] = 99;
      }
      const trailGeo = this.trackGeo(new THREE.BufferGeometry());
      trailGeo.setAttribute('position', new THREE.BufferAttribute(this.santaTrailPositions, 3));
      const trailMat = this.trackMat(
        new THREE.PointsMaterial({
          color: 0xfde047,
          map: emberTex,
          size: 0.42,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          sizeAttenuation: true,
        }),
      );
      this.santaTrailPoints = new THREE.Points(trailGeo, trailMat);
      this.santaTrailPoints.frustumCulled = false;
      this.group.add(this.santaTrailPoints);
    }

    // Grounded soft contact shadow under center hero + subtle refined floor pad ring at (0.8, 0.004, 0)
    const heroPadShadowGeo = this.trackGeo(new THREE.PlaneGeometry(1.75, 1.75));
    const heroPadShadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.createContactShadowTexture(),
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
    );
    const heroPadShadow = new THREE.Mesh(heroPadShadowGeo, heroPadShadowMat);
    heroPadShadow.rotation.x = -Math.PI / 2;
    heroPadShadow.position.set(0.8, 0.003, 0);
    this.group.add(heroPadShadow);

    const accentRingGeo = new THREE.RingGeometry(1.08, 1.16, 48);
    this.accentRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.disposableGeometries.push(accentRingGeo);
    this.disposableMaterials.push(this.accentRingMat);

    const accentRing = new THREE.Mesh(accentRingGeo, this.accentRingMat);
    accentRing.rotation.x = -Math.PI / 2;
    accentRing.position.set(0.8, 0.005, 0);
    this.group.add(accentRing);

    const accentGlowGeo = new THREE.CircleGeometry(1.08, 36);
    this.accentGlowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.disposableGeometries.push(accentGlowGeo);
    this.disposableMaterials.push(this.accentGlowMat);

    const accentGlow = new THREE.Mesh(accentGlowGeo, this.accentGlowMat);
    accentGlow.rotation.x = -Math.PI / 2;
    accentGlow.position.set(0.8, 0.004, 0);
    this.group.add(accentGlow);

    const wallMat = new THREE.MeshStandardMaterial({
      map: this.createHangarWallTexture(),
      color: 0xcbd5e1,
      roughness: 0.68,
      metalness: 0.42,
    });
    const wallGeo = new THREE.PlaneGeometry(14, 9);
    this.disposableGeometries.push(wallGeo);
    this.disposableMaterials.push(wallMat);

    const leftWall = new THREE.Mesh(wallGeo, wallMat);
    leftWall.position.set(-10.5, 4.2, -3);
    leftWall.rotation.y = Math.PI / 2;
    this.group.add(leftWall);

    const rightWall = new THREE.Mesh(wallGeo, wallMat);
    rightWall.position.set(11.5, 4.2, -3);
    rightWall.rotation.y = -Math.PI / 2;
    this.group.add(rightWall);

    const beamGeo = new THREE.BoxGeometry(24, 0.7, 0.9);
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.46,
      metalness: 0.74,
    });
    this.disposableGeometries.push(beamGeo);
    this.disposableMaterials.push(beamMat);

    const roofBeam = new THREE.Mesh(beamGeo, beamMat);
    roofBeam.position.set(0.5, 7.6, -2.5);
    this.group.add(roofBeam);

    // Tactical military cargo crates with procedural PBR stenciling
    const crateGeo = new THREE.BoxGeometry(1.35, 1.35, 1.35);
    const crateMat1 = new THREE.MeshStandardMaterial({
      map: this.createMilitaryCrateTexture('#33402c', '#f59e0b'),
      roughness: 0.72,
      metalness: 0.2,
    });
    const crateMat2 = new THREE.MeshStandardMaterial({
      map: this.createMilitaryCrateTexture('#223044', '#38bdf8'),
      roughness: 0.64,
      metalness: 0.28,
    });
    this.disposableGeometries.push(crateGeo);
    this.disposableMaterials.push(crateMat1, crateMat2);

    const crateDefs: [number, number, number, number][] = [
      [-4.2, 0.68, -3.5, 0],
      [-5.1, 0.68, -1.6, 1],
      [4.8, 0.68, -3.2, 0],
      [5.7, 0.68, -1.3, 1],
    ];
    for (const [cx, cy, cz, matIdx] of crateDefs) {
      const crate = new THREE.Mesh(crateGeo, matIdx === 0 ? crateMat1 : crateMat2);
      crate.position.set(cx, cy, cz);
      crate.castShadow = !isMobileHangar;
      crate.receiveShadow = !isMobileHangar;
      this.group.add(crate);
    }

    // 5. Shared War Vehicle & Helicopter PBR Materials
    const oliveMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4832, roughness: 0.65, metalness: 0.35 }));
    const darkArmorMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2720, roughness: 0.58, metalness: 0.55 }));
    const gunmetalMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.42, metalness: 0.78 }));
    const sandArmorMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x6b5d45, roughness: 0.68, metalness: 0.28 }));
    const rubberMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.9, metalness: 0.1 }));
    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.85,
      }),
    );
    const headlightMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));

    // Grounded contact shadow texture so war vehicles stay visually anchored even when dynamic shadows are off on low-end phones
    const contactShadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      }),
    );
    const addContactShadow = (parent: THREE.Group, sx: number, sz: number) => {
      const shGeo = this.trackGeo(new THREE.PlaneGeometry(sx, sz));
      const shMesh = new THREE.Mesh(shGeo, contactShadowMat);
      shMesh.rotation.x = -Math.PI / 2;
      shMesh.position.y = 0.02;
      parent.add(shMesh);
    };

    // 6. Animated Battle Tank (left-back tarmac, scanning turret & amber beacon)
    const tankBuilt = this.buildBattleTank(oliveMat, darkArmorMat, gunmetalMat, rubberMat, headlightMat);
    this.tankGroup = tankBuilt.group;
    this.tankTurret = tankBuilt.turret;
    this.tankBeaconMat = tankBuilt.beaconMat;
    addContactShadow(this.tankGroup, 4.4, 6.2);
    this.tankGroup.position.set(-4.35, 0, -7.8);
    this.tankGroup.rotation.y = 0.52;
    this.group.add(this.tankGroup);

    // 7. Animated Patrolling Armored Humvee / War APC (cruises across back tarmac)
    const humveeBuilt = this.buildArmoredHumvee(sandArmorMat, darkArmorMat, gunmetalMat, rubberMat, glassMat, headlightMat);
    this.humveeGroup = humveeBuilt.group;
    this.humveeTurret = humveeBuilt.turret;
    this.humveeBeaconMat = humveeBuilt.beaconMat;
    this.humveeWheels.push(...humveeBuilt.wheels);
    addContactShadow(this.humveeGroup, 3.2, 5.0);
    this.humveeGroup.position.set(1.5, 0, -10.4);
    this.group.add(this.humveeGroup);

    // 8. Animated Apache War Helicopter on Helipad (right-back, spinning rotors & glowing nav lights)
    const padHeli = this.buildWarHelicopter(darkArmorMat, oliveMat, gunmetalMat, glassMat, 0xfbbf24);
    this.padHeliGroup = padHeli.group;
    this.padHeliMainRotor = padHeli.mainRotor;
    this.padHeliTailRotor = padHeli.tailRotor;
    this.padHeliBeaconMat = padHeli.beaconMat;
    this.padHeliGroup.position.set(5.1, 0, -7.4);
    this.padHeliGroup.rotation.y = -0.68;
    this.padHeliGroup.scale.setScalar(0.84);
    this.group.add(this.padHeliGroup);

    // Helipad painted ring under parked helicopter
    const padRingGeo = this.trackGeo(new THREE.RingGeometry(2.1, 2.35, 36));
    const padRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
    );
    const padRing = new THREE.Mesh(padRingGeo, padRingMat);
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.set(5.1, 0.02, -7.4);
    this.group.add(padRing);

    // 9. Two Flying War Helicopters patrolling the sunset sky above the hangar
    const skyHeli1 = this.buildWarHelicopter(darkArmorMat, gunmetalMat, gunmetalMat, glassMat, 0xef4444);
    skyHeli1.group.scale.setScalar(0.62);
    this.group.add(skyHeli1.group);
    this.flyingHelis.push({
      ...skyHeli1,
      baseY: 5.55,
      baseZ: -13.2,
      speed: 2.35,
      phase: 0,
      dir: 1,
      spanX: 16,
    });

    const skyHeli2 = this.buildWarHelicopter(oliveMat, darkArmorMat, gunmetalMat, glassMat, 0x38bdf8);
    skyHeli2.group.scale.setScalar(0.48);
    this.group.add(skyHeli2.group);
    this.flyingHelis.push({
      ...skyHeli2,
      baseY: 6.75,
      baseZ: -15.4,
      speed: 1.75,
      phase: 7.5,
      dir: -1,
      spanX: 18,
    });

    // Freeze static hangar architecture matrices to eliminate per-frame matrix traversal cost
    const dynamicRoots = new Set<THREE.Object3D>([
      this.group,
      this.backdropMesh,
      this.spotCyan,
      this.spotAmber,
      this.tankGroup,
      this.humveeGroup,
      this.padHeliGroup,
      this.particles,
      ...this.flyingHelis.map((h) => h.group),
    ]);
    this.group.updateMatrixWorld(true);
    for (const child of this.group.children) {
      if (!dynamicRoots.has(child)) {
        child.traverse((node) => {
          node.updateMatrix();
          node.matrixAutoUpdate = false;
        });
      }
    }

    scene.add(this.group);
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposableGeometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.disposableMaterials.push(mat);
    return mat;
  }

  private buildBattleTank(
    oliveMat: THREE.Material,
    darkArmorMat: THREE.Material,
    gunmetalMat: THREE.Material,
    rubberMat: THREE.Material,
    headlightMat: THREE.Material,
  ): { group: THREE.Group; turret: THREE.Group; beaconMat: THREE.MeshBasicMaterial } {
    const group = new THREE.Group();

    // Tracks left & right
    const trackGeo = this.trackGeo(new THREE.BoxGeometry(0.64, 0.72, 4.2));
    for (const sx of [-1.05, 1.05]) {
      const track = new THREE.Mesh(trackGeo, rubberMat);
      track.position.set(sx, 0.38, 0);
      group.add(track);
    }

    // Armored sloped hull
    const hull = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.2, 0.84, 3.9)), oliveMat);
    hull.position.set(0, 0.88, 0);
    hull.receiveShadow = true;
    group.add(hull);

    // Front glacis plate & reactive armor blocks
    const glacis = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.1, 0.42, 0.9)), darkArmorMat);
    glacis.position.set(0, 0.92, 1.85);
    glacis.rotation.x = 0.45;
    group.add(glacis);

    // Headlights
    const hlGeo = this.trackGeo(new THREE.BoxGeometry(0.26, 0.14, 0.08));
    for (const sx of [-0.78, 0.78]) {
      const hl = new THREE.Mesh(hlGeo, headlightMat);
      hl.position.set(sx, 1.08, 1.98);
      group.add(hl);
    }

    // Rotating Turret
    const turret = new THREE.Group();
    turret.position.set(0, 1.32, -0.15);

    const turretBody = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.65, 0.68, 2.05)), oliveMat);
    turretBody.position.set(0, 0.32, 0);
    turretBody.castShadow = true;
    turret.add(turretBody);

    const mantlet = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.75, 0.44, 0.48)), darkArmorMat);
    mantlet.position.set(0, 0.34, 1.05);
    turret.add(mantlet);

    const barrel = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.095, 0.12, 3.05, 10)), gunmetalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.36, 2.45);
    turret.add(barrel);

    const muzzle = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 10)), darkArmorMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.36, 3.92);
    turret.add(muzzle);

    // Antenna + Amber tactical beacon
    const antenna = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.015, 0.02, 1.35, 6)), gunmetalMat);
    antenna.position.set(-0.55, 1.12, -0.75);
    turret.add(antenna);

    const beaconMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    const beacon = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.09, 8, 8)), beaconMat);
    beacon.position.set(0.45, 0.74, -0.45);
    turret.add(beacon);

    group.add(turret);
    return { group, turret, beaconMat };
  }

  private buildArmoredHumvee(
    sandArmorMat: THREE.Material,
    darkArmorMat: THREE.Material,
    gunmetalMat: THREE.Material,
    rubberMat: THREE.Material,
    glassMat: THREE.Material,
    headlightMat: THREE.Material,
  ): {
    group: THREE.Group;
    turret: THREE.Group;
    wheels: THREE.Mesh[];
    beaconMat: THREE.MeshBasicMaterial;
  } {
    const group = new THREE.Group();
    const wheels: THREE.Mesh[] = [];

    // Lower armored chassis
    const body = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.88, 0.74, 3.65)), sandArmorMat);
    body.position.set(0, 0.82, 0);
    body.castShadow = true;
    group.add(body);

    // Armored cabin
    const cabin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.74, 0.68, 2.05)), sandArmorMat);
    cabin.position.set(0, 1.46, -0.22);
    cabin.castShadow = true;
    group.add(cabin);

    // Sloped windshield
    const windshield = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.56, 0.48, 0.08)), glassMat);
    windshield.position.set(0, 1.48, 0.82);
    windshield.rotation.x = -0.22;
    group.add(windshield);

    // Bumper + Headlights
    const bumper = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.96, 0.28, 0.3)), darkArmorMat);
    bumper.position.set(0, 0.56, 1.88);
    group.add(bumper);

    const hlGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 0.14, 0.08));
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(hlGeo, headlightMat);
      hl.position.set(sx, 0.92, 1.85);
      group.add(hl);
    }

    // 4 Rotating military wheels
    const wheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 14));
    const wheelPositions: [number, number, number][] = [
      [-1.0, 0.46, 1.2],
      [1.0, 0.46, 1.2],
      [-1.0, 0.46, -1.15],
      [1.0, 0.46, -1.15],
    ];
    for (const [wx, wy, wz] of wheelPositions) {
      const w = new THREE.Mesh(wheelGeo, rubberMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, wy, wz);
      group.add(w);
      wheels.push(w);
    }

    // Roof Heavy Machine Gun Turret
    const turret = new THREE.Group();
    turret.position.set(0, 1.86, -0.2);

    const ring = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.42, 0.45, 0.16, 12)), darkArmorMat);
    turret.add(ring);

    const shield = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.68, 0.42, 0.08)), darkArmorMat);
    shield.position.set(0, 0.28, 0.34);
    turret.add(shield);

    const mgBarrel = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 1.32, 8)), gunmetalMat);
    mgBarrel.rotation.x = Math.PI / 2;
    mgBarrel.position.set(0, 0.32, 0.85);
    turret.add(mgBarrel);

    const beaconMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    const beacon = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.08, 8, 8)), beaconMat);
    beacon.position.set(-0.35, 0.46, -0.25);
    turret.add(beacon);

    group.add(turret);
    return { group, turret, wheels, beaconMat };
  }

  private buildWarHelicopter(
    hullMat: THREE.Material,
    accentMat: THREE.Material,
    gunmetalMat: THREE.Material,
    glassMat: THREE.Material,
    beaconHex: number,
  ): {
    group: THREE.Group;
    mainRotor: THREE.Group;
    tailRotor: THREE.Group;
    beaconMat: THREE.MeshBasicMaterial;
  } {
    const group = new THREE.Group();

    // Landing skids
    const skidGeo = this.trackGeo(new THREE.BoxGeometry(0.12, 0.1, 3.1));
    const strutGeo = this.trackGeo(new THREE.BoxGeometry(0.1, 0.65, 0.12));
    for (const sx of [-0.95, 0.95]) {
      const skid = new THREE.Mesh(skidGeo, gunmetalMat);
      skid.position.set(sx, 0.08, 0.1);
      group.add(skid);
      for (const sz of [-0.75, 0.85]) {
        const strut = new THREE.Mesh(strutGeo, gunmetalMat);
        strut.position.set(sx * 0.82, 0.42, sz);
        strut.rotation.z = sx > 0 ? 0.22 : -0.22;
        group.add(strut);
      }
    }

    // Fuselage body
    const hull = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.55, 1.18, 3.65)), hullMat);
    hull.position.set(0, 1.24, 0.1);
    hull.castShadow = true;
    group.add(hull);

    // Armored cockpit canopy
    const canopy = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.32, 0.74, 1.38)), glassMat);
    canopy.position.set(0, 1.36, 1.88);
    canopy.rotation.x = 0.28;
    group.add(canopy);

    // Nose radar & chin cannon
    const nose = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.95, 0.48, 0.95)), accentMat);
    nose.position.set(0, 0.92, 2.28);
    group.add(nose);

    const chinGun = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 1.05, 8)), gunmetalMat);
    chinGun.rotation.x = Math.PI / 2;
    chinGun.position.set(0, 0.66, 2.55);
    group.add(chinGun);

    // Side weapon stub wings + rocket pods
    const wing = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.1, 0.16, 0.78)), accentMat);
    wing.position.set(0, 1.18, 0.35);
    group.add(wing);

    const podGeo = this.trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 1.18, 10));
    for (const sx of [-1.72, 1.72]) {
      const pod = new THREE.Mesh(podGeo, gunmetalMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(sx, 1.0, 0.48);
      group.add(pod);
    }

    // Tail boom & vertical fin
    const tailBoom = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.44, 0.48, 3.6)), hullMat);
    tailBoom.position.set(0, 1.38, -3.3);
    group.add(tailBoom);

    const tailFin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, 1.28, 0.78)), accentMat);
    tailFin.position.set(0, 1.92, -4.95);
    tailFin.rotation.x = -0.22;
    group.add(tailFin);

    // Main Rotor Mast + 4 Blades
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 2.02, 0.15);

    const mast = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 10)), gunmetalMat);
    mast.position.set(0, -0.1, 0);
    mainRotor.add(mast);

    const bladeGeo = this.trackGeo(new THREE.BoxGeometry(6.6, 0.05, 0.26));
    const blade1 = new THREE.Mesh(bladeGeo, gunmetalMat);
    const blade2 = new THREE.Mesh(bladeGeo, gunmetalMat);
    blade2.rotation.y = Math.PI / 2;
    mainRotor.add(blade1, blade2);
    group.add(mainRotor);

    // Tail Rotor
    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.24, 1.92, -4.95);
    const tBladeGeo = this.trackGeo(new THREE.BoxGeometry(0.05, 1.25, 0.14));
    const tb1 = new THREE.Mesh(tBladeGeo, gunmetalMat);
    const tb2 = new THREE.Mesh(tBladeGeo, gunmetalMat);
    tb2.rotation.x = Math.PI / 2;
    tailRotor.add(tb1, tb2);
    group.add(tailRotor);

    // Navigation strobe beacon
    const beaconMat = this.trackMat(new THREE.MeshBasicMaterial({ color: beaconHex }));
    const beacon = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.11, 8, 8)), beaconMat);
    beacon.position.set(0, 2.58, -5.0);
    group.add(beacon);

    return { group, mainRotor, tailRotor, beaconMat };
  }

  private createFallbackBackdropTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const ctx = c.getContext('2d');
    if (ctx) {
      // Photorealistic Golden-Hour Tactical Airfield Sky Gradient
      const sky = ctx.createLinearGradient(0, 0, 0, 500);
      sky.addColorStop(0, '#0d192b');
      sky.addColorStop(0.32, '#1d3554');
      sky.addColorStop(0.58, '#4a5a75');
      sky.addColorStop(0.76, '#b86843');
      sky.addColorStop(0.90, '#e89852');
      sky.addColorStop(1, '#fbd38d');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, c.width, c.height);

      // Soft atmospheric solar corona & horizon scattering
      const sunX = 760;
      const sunY = 430;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 340);
      sunGlow.addColorStop(0, 'rgba(255, 250, 224, 0.92)');
      sunGlow.addColorStop(0.18, 'rgba(253, 214, 138, 0.56)');
      sunGlow.addColorStop(0.48, 'rgba(234, 128, 64, 0.22)');
      sunGlow.addColorStop(1, 'rgba(234, 128, 64, 0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, c.width, 560);

      // Layered sunlit volumetric twilight clouds
      const drawCloudBand = (cx: number, cy: number, rx: number, ry: number, topColor: string, rimColor: string) => {
        const g1 = ctx.createRadialGradient(cx, cy + ry * 0.35, rx * 0.1, cx, cy, rx);
        g1.addColorStop(0, rimColor);
        g1.addColorStop(0.55, topColor);
        g1.addColorStop(1, 'rgba(25, 36, 54, 0)');
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fillStyle = g1;
        ctx.fill();
        ctx.restore();
      };
      drawCloudBand(220, 210, 220, 56, 'rgba(56, 73, 102, 0.42)', 'rgba(232, 165, 114, 0.34)');
      drawCloudBand(520, 175, 260, 62, 'rgba(42, 60, 88, 0.38)', 'rgba(246, 185, 122, 0.38)');
      drawCloudBand(980, 230, 250, 58, 'rgba(48, 64, 92, 0.40)', 'rgba(251, 191, 120, 0.42)');
      drawCloudBand(680, 290, 310, 50, 'rgba(92, 86, 104, 0.32)', 'rgba(254, 215, 152, 0.45)');
      drawCloudBand(140, 330, 240, 44, 'rgba(64, 72, 94, 0.36)', 'rgba(220, 146, 98, 0.30)');

      // Distant misty mountain range (atmospheric perspective)
      ctx.fillStyle = '#2c3a4f';
      ctx.beginPath();
      ctx.moveTo(0, 475);
      ctx.lineTo(160, 405);
      ctx.lineTo(350, 438);
      ctx.lineTo(540, 378);
      ctx.lineTo(740, 424);
      ctx.lineTo(940, 368);
      ctx.lineTo(1140, 412);
      ctx.lineTo(1280, 386);
      ctx.lineTo(1280, 560);
      ctx.lineTo(0, 560);
      ctx.closePath();
      ctx.fill();

      // Closer darker ridge silhouette
      ctx.fillStyle = '#182232';
      ctx.beginPath();
      ctx.moveTo(0, 490);
      ctx.lineTo(240, 428);
      ctx.lineTo(470, 466);
      ctx.lineTo(790, 418);
      ctx.lineTo(1060, 456);
      ctx.lineTo(1280, 424);
      ctx.lineTo(1280, 720);
      ctx.lineTo(0, 720);
      ctx.closePath();
      ctx.fill();

      // Warm golden valley mist separating mountains and airfield tarmac
      const haze = ctx.createLinearGradient(0, 420, 0, 515);
      haze.addColorStop(0, 'rgba(245, 168, 96, 0)');
      haze.addColorStop(0.55, 'rgba(245, 174, 108, 0.22)');
      haze.addColorStop(1, 'rgba(20, 29, 44, 0.85)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 420, c.width, 100);

      // Distant airfield runway horizon & control tower lights
      ctx.fillStyle = '#111927';
      ctx.fillRect(0, 488, c.width, 232);

      // Soft warm runway approach beacons
      for (let x = 70; x < c.width; x += 96) {
        const lg = ctx.createRadialGradient(x, 496, 1, x, 496, 14);
        lg.addColorStop(0, 'rgba(254, 243, 199, 0.95)');
        lg.addColorStop(0.4, 'rgba(245, 158, 11, 0.45)');
        lg.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(x - 14, 482, 28, 28);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public setAccentColor(hex: number): void {
    this.accentRingMat.color.setHex(hex);
    this.accentGlowMat.color.setHex(hex);
  }

  public setPointerNormalized(nx: number, ny: number): void {
    this.targetParallaxX = nx * 1.4;
    this.targetParallaxY = ny * 0.7;
  }

  public setClimateMood(wxIndex: number, maxGraphics: boolean): void {
    this.climateWxIndex = Math.max(0, Math.min(4, wxIndex));
    this.climateMaxGraphics = maxGraphics;
    const boost = maxGraphics ? 1.22 : 0.95;
    this.lobbyMaxBoostUniform.value = maxGraphics ? 1.15 : 0.96;

    if (this.climateWxIndex === 1) {
      // Pôr do Sol MAX: dourado intenso + névoa quente + spotlights âmbar
      this.backgroundColor.setHex(0x261522);
      this.fog.color.setHex(0x3b1f29);
      this.fog.density = 0.0088;
      this.lobbyClimateTintUniform.value.setRGB(1.24, 0.90, 0.68);
      this.lobbyClimateGlowUniform.value.setRGB(1.0, 0.56, 0.18);
      this.spotCyan.color.setHex(0xfb923c);
      this.spotCyan.intensity = 2.3 * boost;
      this.spotAmber.color.setHex(0xffc966);
      this.spotAmber.intensity = 3.1 * boost;
      this.accentRingMat.color.setHex(0xf59e0b);
      this.accentGlowMat.color.setHex(0xfbbf24);
    } else if (this.climateWxIndex === 2) {
      // Tempestade MAX: azul elétrico + contraste de tempestade
      this.backgroundColor.setHex(0x0a1426);
      this.fog.color.setHex(0x10203a);
      this.fog.density = 0.0108;
      this.lobbyClimateTintUniform.value.setRGB(0.78, 0.88, 1.14);
      this.lobbyClimateGlowUniform.value.setRGB(0.24, 0.68, 1.0);
      this.spotCyan.color.setHex(0x38bdf8);
      this.spotCyan.intensity = 2.8 * boost;
      this.spotAmber.color.setHex(0x818cf8);
      this.spotAmber.intensity = 2.2 * boost;
      this.accentRingMat.color.setHex(0x38bdf8);
      this.accentGlowMat.color.setHex(0x60a5fa);
    } else if (this.climateWxIndex === 3) {
      // Neblina Tática: névoa esmeralda/cinza volumétrica
      this.backgroundColor.setHex(0x122228);
      this.fog.color.setHex(0x1f363d);
      this.fog.density = 0.0135;
      this.lobbyClimateTintUniform.value.setRGB(0.86, 0.98, 0.96);
      this.lobbyClimateGlowUniform.value.setRGB(0.18, 0.86, 0.72);
      this.spotCyan.color.setHex(0x2dd4bf);
      this.spotCyan.intensity = 2.4 * boost;
      this.spotAmber.color.setHex(0xcbd5e1);
      this.spotAmber.intensity = 2.1 * boost;
      this.accentRingMat.color.setHex(0x2dd4bf);
      this.accentGlowMat.color.setHex(0x5eead4);
    } else if (this.climateWxIndex === 4) {
      // Neve & Geada: azul ártico cristalino + neve garantida
      this.backgroundColor.setHex(0x0e2038);
      this.fog.color.setHex(0x1a3554);
      this.fog.density = 0.0094;
      this.lobbyClimateTintUniform.value.setRGB(0.95, 1.08, 1.24);
      this.lobbyClimateGlowUniform.value.setRGB(0.45, 0.88, 1.0);
      this.spotCyan.color.setHex(0x7dd3fc);
      this.spotCyan.intensity = 2.75 * boost;
      this.spotAmber.color.setHex(0xe0f2fe);
      this.spotAmber.intensity = 2.6 * boost;
      this.accentRingMat.color.setHex(0x7dd3fc);
      this.accentGlowMat.color.setHex(0xe0f2fe);
    } else {
      // Dia Tropical MAX: luz solar vibrante + ciano cristalino
      this.backgroundColor.setHex(0x0f243d);
      this.fog.color.setHex(0x18385c);
      this.fog.density = 0.0074;
      this.lobbyClimateTintUniform.value.setRGB(1.12, 1.08, 1.03);
      this.lobbyClimateGlowUniform.value.setRGB(0.16, 0.82, 0.98);
      this.spotCyan.color.setHex(0x38bdf8);
      this.spotCyan.intensity = 2.35 * boost;
      this.spotAmber.color.setHex(0xffe082);
      this.spotAmber.intensity = 2.9 * boost;
      this.accentRingMat.color.setHex(0x38bdf8);
      this.accentGlowMat.color.setHex(0xfbbf24);
    }

    const showSnow = this.christmasEnabled || this.climateWxIndex === 4;
    this.snowPoints.visible = showSnow;
    this.lobbySnowIntensityUniform.value = this.climateWxIndex === 4 ? 1.15 : this.christmasEnabled ? 0.72 : 0.0;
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

    const driftX = Math.sin(elapsedTime * 0.45) * 0.45 + this.parallaxX;
    const driftY = Math.cos(elapsedTime * 0.35) * 0.25 + this.parallaxY;

    // 1. Engine 6 GPU-animated sunset sky, wet tarmac shimmer & living airfield grass uniforms (zero GC)
    this.lobbyTimeUniform.value = elapsedTime;
    this.lobbyParallaxUniform.value.set(this.parallaxX, this.parallaxY);
    this.backdropMesh.position.x = 0.5 + driftX * 0.85;
    this.backdropMesh.position.y = 5.4 + driftY * 0.4;

    // 2. Sweeping cyan & amber spotlights
    this.spotCyan.position.x = -4 + Math.sin(elapsedTime * 0.8) * 2.2;
    this.spotAmber.position.x = 5 + Math.cos(elapsedTime * 0.65) * 2.0;

    // Subtle pulse on hero floor ring
    this.accentRingMat.opacity = 0.52 + Math.sin(elapsedTime * 2.6) * 0.16;

    // 3. Animated Battle Tank (engine rumble + scanning turret + beacon strobe)
    this.tankGroup.position.y = Math.sin(elapsedTime * 18) * 0.008;
    this.tankTurret.rotation.y = Math.sin(elapsedTime * 0.55) * 0.52;
    this.tankBeaconMat.color.setHex(Math.sin(elapsedTime * 6.5) > 0 ? 0xfbbf24 : 0x78350f);

    // 4. Patrolling Armored Humvee / APC (cruises across airfield runway with spinning wheels)
    const patrolPhase = (elapsedTime * 0.26) % (Math.PI * 2);
    const patrolX = Math.sin(patrolPhase) * 9.5;
    const patrolVel = Math.cos(patrolPhase);
    this.humveeGroup.position.x = patrolX;
    this.humveeGroup.position.y = Math.abs(Math.sin(elapsedTime * 11)) * 0.025;
    this.humveeGroup.rotation.y = patrolVel >= 0 ? Math.PI / 2 : -Math.PI / 2;
    this.humveeTurret.rotation.y = Math.sin(elapsedTime * 1.1) * 0.7;
    const wheelSpin = elapsedTime * 4.8 * (patrolVel >= 0 ? 1 : -1);
    for (let i = 0; i < this.humveeWheels.length; i++) {
      this.humveeWheels[i].rotation.x = wheelSpin;
    }
    this.humveeBeaconMat.color.setHex(Math.sin(elapsedTime * 9) > 0 ? 0x38bdf8 : 0x0c4a6e);

    // 5. Idling War Helicopter on Helipad (fast spinning rotors + turbine hover vibration)
    this.padHeliMainRotor.rotation.y = elapsedTime * 18.5;
    this.padHeliTailRotor.rotation.x = elapsedTime * 26.0;
    this.padHeliGroup.position.y = Math.sin(elapsedTime * 2.2) * 0.04;
    this.padHeliBeaconMat.color.setHex(Math.sin(elapsedTime * 7.5) > 0 ? 0xfef08a : 0x92400e);

    // 6. Flying Apache War Helicopters patrolling sunset sky
    for (let i = 0; i < this.flyingHelis.length; i++) {
      const h = this.flyingHelis[i];
      const cycle = ((elapsedTime * h.speed + h.phase) % (h.spanX * 2)) - h.spanX;
      const x = cycle * h.dir;
      const bobY = Math.sin(elapsedTime * 1.6 + h.phase) * 0.35;
      h.group.position.set(x, h.baseY + bobY, h.baseZ);
      h.group.rotation.y = h.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      h.group.rotation.x = 0.14; // forward pitch flight attitude
      h.group.rotation.z = Math.sin(elapsedTime * 1.2 + h.phase) * 0.08;
      h.mainRotor.rotation.y = elapsedTime * 26.0;
      h.tailRotor.rotation.x = elapsedTime * 34.0;
      h.beaconMat.color.setHex(Math.sin(elapsedTime * 10 + i * 2) > 0 ? 0xfef08a : 0xef4444);
    }

    // 7. Rising golden Christmas sparkles + Multi-Layer 3D/5D Falling Snowstorm (zero GC!)
    const posAttr = this.particles.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = this.particlePositions;
    for (let i = 0; i < this.particleSeeds.length; i++) {
      const seed = this.particleSeeds[i];
      seed.y += seed.speed * safeDt * 0.92;
      if (seed.y > 8) seed.y = 0.5;
      arr[i * 3] = seed.x + Math.sin(elapsedTime * 0.7 + seed.phase) * 0.45 + this.parallaxX * 0.5;
      arr[i * 3 + 1] = seed.y;
      arr[i * 3 + 2] = seed.z;
    }
    posAttr.needsUpdate = true;

    const snowAttr = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const sArr = this.snowPositions;
    for (let i = 0; i < this.snowSeeds.length; i++) {
      const sf = this.snowSeeds[i];
      sf.y -= sf.fallSpeed * safeDt;
      sf.x -= 0.55 * safeDt;
      if (sf.y < -0.1) {
        sf.y = 10.2;
        sf.x = (Math.random() - 0.5) * 32;
      }
      if (sf.x < -16.5) sf.x = 16.5;
      sArr[i * 3] = sf.x + Math.sin(elapsedTime * 1.45 + sf.phase) * sf.sway + this.parallaxX * 0.35;
      sArr[i * 3 + 1] = sf.y;
      sArr[i * 3 + 2] = sf.z;
    }
    snowAttr.needsUpdate = true;

    // 7b. Flying 3D/5D Animated Santa Claus & Reindeer Sleigh sweeping across the snowy Christmas sky!
    {
      const cycle = ((elapsedTime * 0.115) % 2.0);
      const dir = cycle < 1.0 ? 1 : -1;
      const u = cycle < 1.0 ? cycle : cycle - 1.0;
      const sx = dir === 1 ? -14.5 + u * 29.0 : 14.5 - u * 29.0;
      const arcAngle = u * Math.PI * 2.0;
      const sy = 5.15 + Math.sin(arcAngle) * 0.95 + Math.sin(elapsedTime * 2.4) * 0.12;
      const sz = -8.8 - Math.sin(u * Math.PI) * 2.4;
      this.santaGroup.position.set(sx, sy, sz);
      // Face direction of flight (+X when dir=1, -X when dir=-1) + lively climb/dive pitch & bank
      this.santaGroup.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      this.santaGroup.rotation.x = -Math.cos(arcAngle) * 0.16;
      this.santaGroup.rotation.z = Math.sin(arcAngle) * 0.12 * dir;

      // Cheerful cartoon Santa waving arm + galloping flying reindeer legs + pulsing Rudolph nose!
      this.santaWaveArm.rotation.z = -0.35 + Math.sin(elapsedTime * 8.2) * 0.52;
      for (let li = 0; li < this.santaReindeerLegs.length; li++) {
        const pairPhase = li < 4 ? 0 : 1.5;
        const isFront = li % 4 < 2;
        this.santaReindeerLegs[li].rotation.x = Math.sin(elapsedTime * 11.5 + pairPhase + (isFront ? 0 : Math.PI)) * 0.65;
      }
      const nosePulse = 0.72 + 0.28 * Math.sin(elapsedTime * 8.5);
      this.santaRudolphNoseMat.color.setRGB(1.0, 0.12 * nosePulse, 0.12 * nosePulse);

      // Twinkle Christmas tree ornaments smoothly
      for (let ci = 0; ci < this.christmasLightMats.length; ci++) {
        const tw = 0.65 + 0.35 * Math.sin(elapsedTime * 4.2 + ci * 1.7);
        this.christmasLightMats[ci].opacity = tw;
      }

      // Emit golden stardust trail particles behind the sleigh runners
      this.santaTrailSpawnAccum += safeDt;
      while (this.santaTrailSpawnAccum >= 0.04) {
        this.santaTrailSpawnAccum -= 0.04;
        const idx = this.santaTrailCursor;
        this.santaTrailCursor = (this.santaTrailCursor + 1) % this.santaTrailAges.length;
        this.santaTrailPositions[idx * 3] = sx - dir * 1.15 + (Math.random() - 0.5) * 0.35;
        this.santaTrailPositions[idx * 3 + 1] = sy + 0.15 + (Math.random() - 0.5) * 0.28;
        this.santaTrailPositions[idx * 3 + 2] = sz + (Math.random() - 0.5) * 0.35;
        this.santaTrailAges[idx] = 0;
      }
      const trailAttr = this.santaTrailPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let ti = 0; ti < this.santaTrailAges.length; ti++) {
        this.santaTrailAges[ti] += safeDt;
        if (this.santaTrailAges[ti] > 1.75) {
          this.santaTrailPositions[ti * 3 + 1] = -100;
        } else {
          this.santaTrailPositions[ti * 3 + 1] -= 0.32 * safeDt;
        }
      }
      trailAttr.needsUpdate = true;
    }

    // 8. Hero-close framing in lobby & Split-Screen Armory showcase modes + smooth interactive zoom
    this.zoomOffset = THREE.MathUtils.damp(this.zoomOffset, this.targetZoomOffset, 9.0, safeDt);
    const squadPull =
      this.cameraLayoutMode === 'lobby' ? (squadCount === 0 ? 0 : squadCount === 1 ? 0.95 : 1.75) : 0;
    const isDesktopWide = typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
    const zoomFactor = this.cameraLayoutMode === 'lobby' ? this.zoomOffset : 0;
    let targetCamX = 0.08 + driftX * 0.16 - squadPull * 0.42 - zoomFactor * 0.18;
    let targetCamY = 1.64 + driftY * 0.1 + squadPull * 0.18 + zoomFactor * 0.14;
    let targetCamZ = Math.max(1.85, 3.55 + squadPull * 1.15 + zoomFactor * 1.15);
    let targetLookX = 0.72 - squadPull * 0.34;
    let targetLookY = 1.24 + squadPull * 0.06 - zoomFactor * 0.08;

    if (this.cameraLayoutMode === 'armory_hero') {
      // Shift look target rightward on desktop so the 3D Hero sits cleanly centered in the LEFT 60% showcase
      const sideShift = isDesktopWide ? 0.82 : 0.06;
      targetCamX = 0.78 + sideShift * 0.6 + driftX * 0.12;
      targetCamY = 1.56 + driftY * 0.08;
      targetCamZ = isDesktopWide ? 3.22 : 3.58;
      targetLookX = 0.8 + sideShift;
      targetLookY = 1.18;
    } else if (this.cameraLayoutMode === 'armory_weapon') {
      // Close-up weapon inspection framing centered in the LEFT 60% showcase
      const sideShift = isDesktopWide ? 0.62 : 0.04;
      targetCamX = 0.82 + sideShift * 0.52 + driftX * 0.08;
      targetCamY = 1.44 + driftY * 0.06;
      targetCamZ = isDesktopWide ? 2.28 : 2.68;
      targetLookX = 0.82 + sideShift;
      targetLookY = 1.26;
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
    this.snowPoints.visible = enabled || this.climateWxIndex === 4;
    this.lobbySnowIntensityUniform.value = this.climateWxIndex === 4 ? 1.15 : enabled ? 0.72 : 0.0;
    this.santaGroup.visible = enabled;
    this.santaTrailPoints.visible = enabled;
    this.christmasDecorGroup.visible = enabled;
  }

  public isChristmasMode(): boolean {
    return this.christmasEnabled;
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.fallbackTex.dispose();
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
