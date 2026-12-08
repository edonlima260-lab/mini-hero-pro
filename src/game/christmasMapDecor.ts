import * as THREE from 'three';
import {
  buildUe5ChristmasTreeCanopyGeo,
  buildUe5PineLod1Geo,
  buildUe5SculptedTrunkGeo,
  getUe5BarkPbrMaps,
  getUe5PineBoughMaps,
} from './ue5Trees';

export interface ChristmasLampSpot {
  x: number;
  y: number;
  z: number;
  /** Direction the gooseneck arm points (radians, +X = 0, -Z = PI/2 or standard yaw around Y) */
  yaw: number;
  /** Optional street/cluster ID so lamps on the same avenue connect with overhead string lights */
  chainId?: number;
}

export interface ChristmasPlazaSpot {
  x: number;
  y: number;
  z: number;
  scale?: number;
  withSnowman?: boolean;
}

export interface ChristmasStringSpan {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  sag?: number;
  step?: number;
  bulbSize?: number;
}

export interface ChristmasWreathSpot {
  x: number;
  y: number;
  z: number;
  /** Facing angle around Y axis (radians) */
  yaw: number;
  scale?: number;
}

export interface ChristmasLightAnchor {
  x: number;
  y: number;
  z: number;
  colorHex: number;
  baseIntensity: number;
  distance: number;
}

export interface ChristmasDecorSystem {
  group: THREE.Group;
  lampCount: number;
  treeCount: number;
  bulbCount: number;
  /** Call every frame with elapsed time, night factor (0..1), and camera/player position */
  update: (elapsed: number, night: number, camX: number, camY: number, camZ: number) => void;
  /** Dispose all GPU resources cleanly on map rebuild */
  dispose: () => void;
}

// 2027 Festive Holiday Twinkle Palette (Ruby, Warm Gold, Emerald, Ice Sapphire, Festive Magenta, Warm White)
const FESTIVE_COLORS: readonly [number, number, number][] = [
  [1.0, 0.16, 0.28], // Ruby Red
  [1.0, 0.82, 0.22], // Warm Gold
  [0.10, 0.92, 0.48], // Emerald Green
  [0.22, 0.76, 1.0], // Sapphire Ice Blue
  [0.98, 0.28, 0.62], // Festive Magenta
  [1.0, 0.96, 0.82], // Warm Snow White
];

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/** Procedural physically-plausible UE5 inverse-square radial light pool texture for streetlamp ground spill */
function createLightPoolTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 1, size * 0.5, size * 0.5, size * 0.5);
    g.addColorStop(0.0, 'rgba(255, 244, 212, 1.0)');
    g.addColorStop(0.18, 'rgba(255, 224, 152, 0.78)');
    g.addColorStop(0.42, 'rgba(255, 194, 108, 0.36)');
    g.addColorStop(0.72, 'rgba(255, 165, 76, 0.11)');
    g.addColorStop(1.0, 'rgba(255, 145, 50, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Merge an array of geometries with matching position/normal attributes into a single static BufferGeometry */
function mergePartGeoms(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertCount = 0;
  let idxCount = 0;
  for (let i = 0; i < geoms.length; i++) {
    const g = geoms[i];
    vertCount += g.attributes.position.count;
    idxCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vertCount * 3);
  const norm = new Float32Array(vertCount * 3);
  const idx = new Uint32Array(idxCount);
  let vo = 0;
  let io = 0;
  for (let i = 0; i < geoms.length; i++) {
    const g = geoms[i];
    const pc = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, vo * 3);
    if (g.attributes.normal) {
      norm.set(g.attributes.normal.array as Float32Array, vo * 3);
    }
    if (g.index) {
      const src = g.index.array;
      for (let k = 0; k < src.length; k++) idx[io + k] = src[k] + vo;
      io += src.length;
    } else {
      for (let k = 0; k < pc; k++) idx[io + k] = vo + k;
      io += pc;
    }
    vo += pc;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

/**
 * Builds the realistic UE5 urban utility & streetlamp pole (bottom-center grounded at y=0, total height 7.45m):
 *  - Tapered concrete/steel utility shaft with heavy anchor plinth & collar bands
 *  - Upper high-voltage crossarm ("cruzeta" along local X so 3 parallel cables run cleanly along the street!)
 *  - Diagonal galvanized steel V-braces & secondary telecom bracket rack at y=5.15m
 *  - Curved modern cobra-head streetlamp arm extending +1.68m over the roadway with optical hood housing
 */
function buildStreetlampMetalProto(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Tapered urban utility pole shaft (y: 0 -> 7.38m)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.26, 0.16),
    new THREE.Vector2(0.21, 0.28),
    new THREE.Vector2(0.18, 1.05),
    new THREE.Vector2(0.15, 3.85),
    new THREE.Vector2(0.17, 3.92),
    new THREE.Vector2(0.135, 4.02),
    new THREE.Vector2(0.115, 6.82),
    new THREE.Vector2(0.14, 6.92),
    new THREE.Vector2(0.105, 7.32),
    new THREE.Vector2(0.01, 7.42),
  ];
  parts.push(new THREE.LatheGeometry(profile, 9));

  // 2. Upper high-voltage crossarm ("cruzeta" perpendicular to road, along local X: -0.92 -> +0.92)
  const crossarm = new THREE.BoxGeometry(1.88, 0.11, 0.11);
  crossarm.translate(0.0, 6.98, 0.0);
  parts.push(crossarm);

  // Diagonal steel support V-braces under the crossarm
  for (const sx of [-1, 1]) {
    const brace = new THREE.BoxGeometry(0.045, 0.78, 0.045);
    brace.rotateZ(sx * 0.72);
    brace.translate(sx * 0.32, 6.68, 0.0);
    parts.push(brace);
  }

  // 3. Secondary lower telecom / service cable mounting rack + junction box (y: 4.95..5.35m)
  const rack = new THREE.BoxGeometry(0.32, 0.52, 0.10);
  rack.translate(-0.16, 5.15, 0.0);
  parts.push(rack);
  const jBox = new THREE.BoxGeometry(0.24, 0.34, 0.20);
  jBox.translate(-0.18, 4.45, 0.0);
  parts.push(jBox);

  // 4. Curved modern steel streetlamp arm extending +X over the street (+1.68m reach)
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 5.52, 0.0),
    new THREE.Vector3(0.55, 6.08, 0.0),
    new THREE.Vector3(1.22, 6.22, 0.0),
    new THREE.Vector3(1.68, 6.02, 0.0),
  ]);
  parts.push(new THREE.TubeGeometry(armCurve, 9, 0.052, 6, false));

  // 5. Sleek Cobra-Head LED Streetlight Optical Housing + Cooling Fins
  const hood = new THREE.BoxGeometry(0.76, 0.16, 0.36);
  hood.rotateZ(-0.08);
  hood.translate(1.74, 6.02, 0.0);
  parts.push(hood);
  const collar = new THREE.BoxGeometry(0.58, 0.06, 0.30);
  collar.rotateZ(-0.08);
  collar.translate(1.76, 6.12, 0.0);
  parts.push(collar);

  return mergePartGeoms(parts);
}

/**
 * Builds the 3 glazed ceramic high-voltage insulators atop the utility crossarm + 2 lower telecom spools.
 */
function buildCeramicInsulatorsProto(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const ix of [-0.78, 0.0, 0.78]) {
    const ins = new THREE.CylinderGeometry(0.055, 0.075, 0.22, 6);
    ins.translate(ix, 7.12, 0.0);
    parts.push(ins);
  }
  for (const sy of [5.32, 4.98]) {
    const spool = new THREE.CylinderGeometry(0.045, 0.045, 0.10, 6);
    spool.rotateZ(Math.PI * 0.5);
    spool.translate(-0.30, sy, 0.0);
    parts.push(spool);
  }
  return mergePartGeoms(parts);
}

/**
 * Builds the bright recessed UE5 LED optical diffuser lens beneath the cobra-head luminaire.
 */
function buildLanternGlassProto(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(0.62, 0.07, 0.28);
  g.rotateZ(-0.08);
  g.translate(1.76, 5.93, 0.0);
  return g;
}

/**
 * Builds a realistic wide atmospheric volumetric light cone under the cobra-head luminaire.
 */
function buildVolumetricBeamProto(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.28, 3.65, 5.88, 12, 1, true);
  g.translate(1.76, 2.98, 0.0);
  return g;
}

/**
 * Builds the 2027 Realistic Christmas Map Decoration & Streetlamp Lighting System.
 * Ultra-lightweight (~10 total draw calls for the entire map!) with:
 *  - Realistic composite cast-iron streetlamps with glowing lantern diffusers
 *  - Festive pine wreaths, crimson bows & gold ornament bells on every pole
 *  - Overhead catenary festoon cables connecting lamps along streets
 *  - GPU-animated colorful twinkling pisca-pisca bulbs (1 single shader draw call!)
 *  - Pooled real THREE.PointLights dynamically illuminating the nearest 4–6 streetlamps/trees
 *  - Grand 2027 Plaza Christmas Trees + Golden Stars + Wrapped Gifts + 3D Snowmen
 */
export function buildChristmasMapDecor(
  parentGroup: THREE.Group,
  lamps: ChristmasLampSpot[],
  plazas: ChristmasPlazaSpot[],
  options?: {
    isCoarse?: boolean;
    isClash?: boolean;
    extraStrings?: ChristmasStringSpan[];
    extraWreaths?: ChristmasWreathSpot[];
    extraLightAnchors?: ChristmasLightAnchor[];
  },
): ChristmasDecorSystem {
  const isCoarse = Boolean(options?.isCoarse);
  const group = new THREE.Group();
  group.name = 'ChristmasMapDecor2027';
  parentGroup.add(group);

  const disposableGeoms: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];

  // Shared bulb collector arrays for the single GPU-animated pisca-pisca Points shader
  const bulbPositions: number[] = [];
  const bulbColors: number[] = [];
  const bulbPhases: number[] = [];
  const bulbSizes: number[] = [];
  const wireVerts: number[] = [];

  const pushBulb = (x: number, y: number, z: number, colorIdx: number, phase: number, size: number) => {
    bulbPositions.push(x, y, z);
    const c = FESTIVE_COLORS[((colorIdx % FESTIVE_COLORS.length) + FESTIVE_COLORS.length) % FESTIVE_COLORS.length];
    bulbColors.push(c[0], c[1], c[2]);
    bulbPhases.push(phase);
    bulbSizes.push(size);
  };

  // Real light anchor points (streetlamp lantern heads + plaza tree stars) for the dynamic PointLight pool
  interface LightAnchor {
    x: number;
    y: number;
    z: number;
    colorHex: number;
    baseIntensity: number;
    distance: number;
  }
  const lightAnchors: LightAnchor[] = [];

  // =========================================================================
  // 1. UE5 URBAN UTILITY STREETLAMPS + MULTI-STRAND OVERHEAD POWER WIRING & VOLUMETRIC LIGHT
  // =========================================================================
  const lampCount = lamps.length;
  let lanternGlassMat: THREE.MeshBasicMaterial | null = null;
  let beamMat: THREE.ShaderMaterial | null = null;
  let poolMat: THREE.MeshBasicMaterial | null = null;
  let haloMat: THREE.ShaderMaterial | null = null;

  if (lampCount > 0) {
    const metalGeo = buildStreetlampMetalProto();
    const insulatorGeo = buildCeramicInsulatorsProto();
    const glassGeo = buildLanternGlassProto();
    const beamGeo = buildVolumetricBeamProto();
    const poolGeo = new THREE.PlaneGeometry(12.4, 12.4);
    poolGeo.rotateX(-Math.PI / 2);

    // Festive wreath, red ribbon bow & gold bell prototypes attached to pole at y = 3.85m
    const wreathGeo = new THREE.TorusGeometry(0.32, 0.11, 7, 14);
    wreathGeo.rotateY(Math.PI * 0.5);
    wreathGeo.translate(0.18, 3.86, 0);

    const bowParts: THREE.BufferGeometry[] = [];
    const bowL = new THREE.BoxGeometry(0.10, 0.16, 0.22);
    bowL.rotateX(0.32);
    bowL.translate(0.28, 4.18, -0.11);
    bowParts.push(bowL);
    const bowR = new THREE.BoxGeometry(0.10, 0.16, 0.22);
    bowR.rotateX(-0.32);
    bowR.translate(0.28, 4.18, 0.11);
    bowParts.push(bowR);
    const bowTailL = new THREE.BoxGeometry(0.08, 0.28, 0.08);
    bowTailL.rotateX(-0.18);
    bowTailL.translate(0.29, 3.98, -0.07);
    bowParts.push(bowTailL);
    const bowTailR = new THREE.BoxGeometry(0.08, 0.28, 0.08);
    bowTailR.rotateX(0.18);
    bowTailR.translate(0.29, 3.98, 0.07);
    bowParts.push(bowTailR);
    const bowGeo = mergePartGeoms(bowParts);

    const bellGeo = new THREE.ConeGeometry(0.09, 0.15, 7);
    bellGeo.translate(0.27, 3.74, 0);

    disposableGeoms.push(metalGeo, insulatorGeo, glassGeo, beamGeo, poolGeo, wreathGeo, bowGeo, bellGeo);

    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x3b4450,
      roughness: 0.58,
      metalness: 0.42,
    });
    const insulatorMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.18,
      metalness: 0.15,
    });
    lanternGlassMat = new THREE.MeshBasicMaterial({
      color: 0xfff0be,
    });
    const wreathMat = new THREE.MeshStandardMaterial({
      color: 0x156534,
      roughness: 0.86,
      metalness: 0.04,
    });
    const bowMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.42,
      metalness: 0.14,
      emissive: 0x450a0a,
      emissiveIntensity: 0.35,
    });
    const bellMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.22,
      metalness: 0.88,
      emissive: 0x78350f,
      emissiveIntensity: 0.28,
    });

    // UE5 Volumetric Fog Streetlight Cone Shader with Fresnel View-Angle Edge Softening + GPU Distance Culling!
    const beamMaxDist = isCoarse ? 145.0 : 235.0;
    beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uOpacity: { value: 0.18 },
        uColor: { value: new THREE.Color(0xffd282) },
        uMaxDist: { value: beamMaxDist },
      },
      vertexShader: `
        uniform float uMaxDist;
        varying vec2 vUv;
        varying float vDistFade;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          float dist = -mvPos.z;
          if (dist > uMaxDist || dist < 0.25) {
            vDistFade = 0.0;
            vViewNormal = vec3(0.0, 0.0, 1.0);
            vViewDir = vec3(0.0, 0.0, 1.0);
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          mat3 instNormMat = mat3(modelViewMatrix * instanceMatrix);
          vViewNormal = normalize(instNormMat * normal);
          vViewDir = normalize(-mvPos.xyz);
          vDistFade = smoothstep(uMaxDist, uMaxDist * 0.65, dist);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vDistFade;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        void main() {
          // Physically soft UE5 volumetric edge falloff (Fresnel prevents hard cone silhouette!)
          float fresnel = pow(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 1.55);
          // Brighter hot scattering near luminaire, smoothly diffusing down toward the asphalt
          float verticalFade = smoothstep(0.0, 0.86, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
          float hotCore = pow(vUv.y, 2.2) * 0.65 + 0.35;
          float alpha = verticalFade * fresnel * hotCore * uOpacity * vDistFade;
          if (alpha < 0.004) discard;
          vec3 col = mix(uColor, vec3(1.0, 0.97, 0.88), pow(vUv.y, 2.6) * 0.45);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const poolTex = createLightPoolTexture();
    disposableTexs.push(poolTex);
    poolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    disposableMats.push(metalMat, insulatorMat, lanternGlassMat, wreathMat, bowMat, bellMat, beamMat, poolMat);

    const metalInst = new THREE.InstancedMesh(metalGeo, metalMat, lampCount);
    const insulatorInst = new THREE.InstancedMesh(insulatorGeo, insulatorMat, lampCount);
    const glassInst = new THREE.InstancedMesh(glassGeo, lanternGlassMat, lampCount);
    const wreathInst = new THREE.InstancedMesh(wreathGeo, wreathMat, lampCount);
    const bowInst = new THREE.InstancedMesh(bowGeo, bowMat, lampCount);
    const bellInst = new THREE.InstancedMesh(bellGeo, bellMat, lampCount);
    const beamInst = isCoarse ? null : new THREE.InstancedMesh(beamGeo, beamMat, lampCount);
    const poolInst = new THREE.InstancedMesh(poolGeo, poolMat, lampCount);

    metalInst.castShadow = false;
    metalInst.receiveShadow = true;
    insulatorInst.castShadow = false;
    insulatorInst.receiveShadow = false;
    wreathInst.castShadow = false;
    wreathInst.receiveShadow = true;
    if (beamInst) beamInst.renderOrder = 3;
    poolInst.renderOrder = 2;

    // Collect every streetlamp luminaire head for the UE5 Optical Bloom Halo Sprite pass (1 draw call!)
    const haloPositions: number[] = [];

    for (let i = 0; i < lampCount; i++) {
      const l = lamps[i];
      _dummy.position.set(l.x, l.y, l.z);
      _dummy.rotation.set(0, l.yaw, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();

      metalInst.setMatrixAt(i, _dummy.matrix);
      insulatorInst.setMatrixAt(i, _dummy.matrix);
      glassInst.setMatrixAt(i, _dummy.matrix);
      wreathInst.setMatrixAt(i, _dummy.matrix);
      bowInst.setMatrixAt(i, _dummy.matrix);
      bellInst.setMatrixAt(i, _dummy.matrix);
      if (beamInst) beamInst.setMatrixAt(i, _dummy.matrix);

      // Ground light pool positioned directly under the cobra-head luminaire (+1.76 along local +X)
      const cosY = Math.cos(l.yaw);
      const sinY = Math.sin(l.yaw);
      const headX = l.x + cosY * 1.76;
      const headZ = l.z - sinY * 1.76;
      _dummy.position.set(headX, l.y + 0.08, headZ);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      poolInst.setMatrixAt(i, _dummy.matrix);

      haloPositions.push(headX, l.y + 5.88, headZ);

      // Register real UE5 PointLight anchor right beneath the luminaire head!
      lightAnchors.push({
        x: headX,
        y: l.y + 5.45,
        z: headZ,
        colorHex: 0xffcf82,
        baseIntensity: 26,
        distance: 36,
      });

      // Spiral festive twinkling bulbs around the wreath on every 2nd streetlamp (keeps mobile crisp & lush)
      if (!isCoarse || i % 2 === 0) {
        for (let b = 0; b < 5; b++) {
          const ang = (b / 5) * Math.PI * 2 + i * 0.65;
          const bh = 3.58 + (b % 3) * 0.22;
          const br = 0.28 + (b % 2) * 0.09;
          const bx = l.x + cosY * 0.14 + Math.cos(ang) * br;
          const bz = l.z - sinY * 0.14 + Math.sin(ang) * br;
          pushBulb(bx, l.y + bh, bz, i + b, i * 0.7 + b * 1.05, 0.96);
        }
      }
    }

    const lampMeshes: THREE.InstancedMesh[] = [
      metalInst,
      insulatorInst,
      glassInst,
      wreathInst,
      bowInst,
      bellInst,
      poolInst,
    ];
    if (beamInst) lampMeshes.push(beamInst);
    for (const im of lampMeshes) {
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      group.add(im);
    }

    // UE5 Atmospheric Optical Bloom Halo + Subtle Anamorphic Lens Flare at EVERY Streetlamp Luminaire (1 draw call!)
    if (haloPositions.length > 0) {
      const haloGeo = new THREE.BufferGeometry();
      haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPositions, 3));
      haloGeo.computeBoundingSphere();
      disposableGeoms.push(haloGeo);

      const haloMaxDist = isCoarse ? 220.0 : 340.0;
      haloMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uIntensity: { value: 0.78 },
          uMaxDist: { value: haloMaxDist },
        },
        vertexShader: `
          uniform float uMaxDist;
          varying float vFade;
          void main() {
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            float dist = -mvPos.z;
            if (dist > uMaxDist || dist < 0.35) {
              vFade = 0.0;
              gl_PointSize = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }
            vFade = smoothstep(uMaxDist, uMaxDist * 0.55, dist);
            float px = 420.0 / max(2.2, dist);
            gl_PointSize = clamp(px, 4.0, 68.0);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uIntensity;
          varying float vFade;
          void main() {
            vec2 p = gl_PointCoord - vec2(0.5);
            float d = length(p);
            if (d > 0.5) discard;
            // Hot white-gold LED filament + soft atmospheric bloom + subtle UE5 horizontal anamorphic flare
            float core = smoothstep(0.16, 0.015, d);
            float bloom = pow(max(0.0, 1.0 - d * 2.0), 2.5);
            float streak = exp(-abs(p.y) * 26.0) * smoothstep(0.5, 0.04, abs(p.x)) * 0.34;
            vec3 warmHalo = vec3(1.0, 0.78, 0.42);
            vec3 hotCore = vec3(1.0, 0.98, 0.90);
            vec3 col = mix(warmHalo, hotCore, clamp(core * 0.85 + streak * 0.4, 0.0, 1.0));
            float alpha = clamp((core * 0.85 + bloom * 0.62 + streak) * uIntensity * vFade, 0.0, 1.0);
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      disposableMats.push(haloMat);
      const haloPoints = new THREE.Points(haloGeo, haloMat);
      haloPoints.frustumCulled = false;
      haloPoints.renderOrder = 4;
      haloPoints.matrixAutoUpdate = false;
      haloPoints.updateMatrix();
      group.add(haloPoints);
    }

    // =========================================================================
    // 1B. CONTINUOUS MULTI-STRAND OVERHEAD UTILITY POWER WIRING ("FIAÇÃO") ON EVERY STREET!
    //     3 parallel high-voltage cables (crossarm insulators) + 2 lower telecom/distribution cables!
    // =========================================================================
    const pushUtilityCableSpan = (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      sag: number,
      segs: number,
    ) => {
      let prevX = ax;
      let prevY = ay;
      let prevZ = az;
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const px = ax + (bx - ax) * t;
        const pz = az + (bz - az) * t;
        const py = ay + (by - ay) * t - Math.sin(t * Math.PI) * sag;
        wireVerts.push(prevX, prevY, prevZ, px, py, pz);
        prevX = px;
        prevY = py;
        prevZ = pz;
      }
    };

    const connectUtilityPoles = (a: ChristmasLampSpot, b: ChristmasLampSpot, dist: number, withPisca: boolean, spanIdx: number) => {
      const cosA = Math.cos(a.yaw);
      const sinA = Math.sin(a.yaw);
      const cosB = Math.cos(b.yaw);
      const sinB = Math.sin(b.yaw);
      // Align crossarm sides cleanly so parallel high-voltage cables NEVER twist across each other!
      const dotAlign = cosA * cosB + sinA * sinB;
      const bSign = dotAlign >= 0 ? 1 : -1;
      const segs = isCoarse ? 5 : 8;
      const hvSag = Math.min(1.65, dist * 0.038);
      const lvSag = Math.min(2.15, dist * 0.052);

      // 3 parallel high-voltage overhead cables strung insulator-to-insulator across the upper crossarm!
      for (const ix of [-0.78, 0.0, 0.78]) {
        const ax = a.x + cosA * ix;
        const az = a.z - sinA * ix;
        const bx = b.x + cosB * (ix * bSign);
        const bz = b.z - sinB * (ix * bSign);
        pushUtilityCableSpan(ax, a.y + 7.18, az, bx, b.y + 7.18, bz, hvSag, segs);
      }

      // 2 lower thicker telecom & low-voltage distribution cables hanging neatly beneath!
      const aRackX = a.x - cosA * 0.30;
      const aRackZ = a.z + sinA * 0.30;
      const bRackX = b.x - cosB * 0.30;
      const bRackZ = b.z + sinB * 0.30;
      pushUtilityCableSpan(aRackX, a.y + 5.32, aRackZ, bRackX, b.y + 5.32, bRackZ, lvSag * 0.88, segs);
      pushUtilityCableSpan(aRackX, a.y + 4.98, aRackZ, bRackX, b.y + 4.98, bRackZ, lvSag, segs);

      // Festive holiday twinkling pisca-pisca bulbs draped along central/plaza boulevards
      if (withPisca) {
        const bulbSegs = Math.max(5, Math.min(10, Math.round(dist / 4.2)));
        for (let s = 1; s < bulbSegs; s++) {
          const t = s / bulbSegs;
          const px = aRackX + (bRackX - aRackX) * t;
          const pz = aRackZ + (bRackZ - aRackZ) * t;
          const py = (a.y + 4.98) * (1 - t) + (b.y + 4.98) * t - Math.sin(t * Math.PI) * lvSag;
          pushBulb(px, py - 0.14, pz, spanIdx * 2 + s, spanIdx * 0.7 + s * 0.52, 1.12);
        }
      }
    };

    // Group poles by street chainId so EVERY consecutive pole on EVERY road is continuously wired!
    const chainMap = new Map<number, number[]>();
    const unchained: number[] = [];
    for (let i = 0; i < lampCount; i++) {
      const cid = lamps[i].chainId;
      if (cid !== undefined) {
        let list = chainMap.get(cid);
        if (!list) {
          list = [];
          chainMap.set(cid, list);
        }
        list.push(i);
      } else {
        unchained.push(i);
      }
    }

    const connectedPairs = new Set<string>();
    let spanCount = 0;
    const maxPiscaSpans = isCoarse ? 46 : 86;

    // 1. Sequential pole-to-pole wiring along every road chain
    chainMap.forEach((indices) => {
      for (let k = 0; k + 1 < indices.length; k++) {
        const i = indices[k];
        const j = indices[k + 1];
        const a = lamps[i];
        const b = lamps[j];
        const dist = Math.hypot(b.x - a.x, b.z - a.z);
        if (dist < 6 || dist > 68) continue;
        const key = i < j ? `${i}_${j}` : `${j}_${i}`;
        if (connectedPairs.has(key)) continue;
        connectedPairs.add(key);
        spanCount++;
        connectUtilityPoles(a, b, dist, spanCount <= maxPiscaSpans, spanCount);
      }
    });

    // 2. Also bridge road intersections & unchained poles to their nearest neighbor pole (within 10..44m) so no street corner has dangling dead wires!
    for (let i = 0; i < lampCount; i++) {
      const a = lamps[i];
      let bestIdx = -1;
      let bestDistSq = 44 * 44;
      for (let j = i + 1; j < lampCount; j++) {
        const b = lamps[j];
        if (a.chainId !== undefined && b.chainId !== undefined && a.chainId === b.chainId) continue;
        const key = `${i}_${j}`;
        if (connectedPairs.has(key)) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dSq = dx * dx + dz * dz;
        if (dSq >= 10 * 10 && dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = j;
        }
      }
      if (bestIdx >= 0) {
        const key = `${i}_${bestIdx}`;
        connectedPairs.add(key);
        spanCount++;
        connectUtilityPoles(a, lamps[bestIdx], Math.sqrt(bestDistSq), false, spanCount);
      }
    }
    void unchained;
  }

  // =========================================================================
  // 2. GRAND 2027 CHRISTMAS TREES, GIFT CLUSTERS & FESTIVE SNOWMEN IN PLAZAS
  // =========================================================================
  const treeCount = plazas.length;
  if (treeCount > 0) {
    // UE5 Sculpted Bark Trunk + 4 Lush Layered Feathered Evergreen Pine-Bough Whorls (ZERO primitive cones!)
    const trunkGeo = buildUe5SculptedTrunkGeo();
    trunkGeo.scale(1.15, 2.55, 1.15);
    trunkGeo.translate(0, 1.25, 0);

    const pineGeo = buildUe5ChristmasTreeCanopyGeo();

    // Delicate snow-frosted upper needle tips resting organically atop each UE5 conifer bough tier
    const snowCapParts: THREE.BufferGeometry[] = [];
    const frostTiers = [
      { y: 2.52, r: 1.55, rot: 0.25 },
      { y: 4.18, r: 1.24, rot: 0.85 },
      { y: 5.70, r: 0.92, rot: 1.45 },
      { y: 7.12, r: 0.58, rot: 2.05 },
    ];
    for (let t = 0; t < frostTiers.length; t++) {
      const ft = frostTiers[t];
      const frostWhorl = buildUe5PineLod1Geo(ft.r);
      frostWhorl.rotateY(ft.rot);
      frostWhorl.translate(0, ft.y, 0);
      snowCapParts.push(frostWhorl);
    }
    const snowCapGeo = mergePartGeoms(snowCapParts);

    // 3D Star topper (double intersected octahedron)
    const starParts: THREE.BufferGeometry[] = [];
    const s1 = new THREE.OctahedronGeometry(0.55, 0);
    s1.scale(1.0, 1.35, 0.36);
    s1.translate(0, 8.75, 0);
    starParts.push(s1);
    const s2 = new THREE.OctahedronGeometry(0.55, 0);
    s2.scale(1.0, 1.35, 0.36);
    s2.rotateY(Math.PI * 0.5);
    s2.translate(0, 8.75, 0);
    starParts.push(s2);
    const starGeo = mergePartGeoms(starParts);

    const ue5Bark = getUe5BarkPbrMaps(4);
    const ue5Pine = getUe5PineBoughMaps(4);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: ue5Bark.map,
      normalMap: ue5Bark.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: ue5Bark.roughnessMap,
      color: 0xffffff,
      roughness: 1.0,
      metalness: 0.0,
    });
    const pineMat = new THREE.MeshStandardMaterial({
      map: ue5Pine.map,
      normalMap: ue5Pine.normalMap,
      normalScale: new THREE.Vector2(0.78, 0.78),
      color: 0xdff7e6,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.02,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      map: ue5Pine.map,
      color: 0xf4f9ff,
      emissive: 0x1e293b,
      emissiveIntensity: 0.14,
      alphaTest: 0.48,
      side: THREE.DoubleSide,
      roughness: 0.68,
      metalness: 0.04,
    });
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffe46b });

    disposableGeoms.push(trunkGeo, pineGeo, snowCapGeo, starGeo);
    disposableMats.push(trunkMat, pineMat, snowMat, starMat);

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const pineInst = new THREE.InstancedMesh(pineGeo, pineMat, treeCount);
    const snowInst = new THREE.InstancedMesh(snowCapGeo, snowMat, treeCount);
    const starInst = new THREE.InstancedMesh(starGeo, starMat, treeCount);

    // Gift boxes (5 gifts per plaza tree) & ornaments (14 glossy baubles per tree)
    const giftBoxGeo = new THREE.BoxGeometry(0.88, 0.72, 0.88);
    giftBoxGeo.translate(0, 0.36, 0);
    const giftRibbonParts: THREE.BufferGeometry[] = [];
    const r1 = new THREE.BoxGeometry(0.92, 0.75, 0.14);
    r1.translate(0, 0.375, 0);
    giftRibbonParts.push(r1);
    const r2 = new THREE.BoxGeometry(0.14, 0.75, 0.92);
    r2.translate(0, 0.375, 0);
    giftRibbonParts.push(r2);
    const giftRibbonGeo = mergePartGeoms(giftRibbonParts);
    const baubleGeo = new THREE.SphereGeometry(0.17, 7, 6);

    const giftBoxMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.18 });
    const giftRibbonMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.82 });
    const baubleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0.86 });

    disposableGeoms.push(giftBoxGeo, giftRibbonGeo, baubleGeo);
    disposableMats.push(giftBoxMat, giftRibbonMat, baubleMat);

    const giftsPerTree = 5;
    const baublesPerTree = 14;
    const giftInst = new THREE.InstancedMesh(giftBoxGeo, giftBoxMat, treeCount * giftsPerTree);
    const ribbonInst = new THREE.InstancedMesh(giftRibbonGeo, giftRibbonMat, treeCount * giftsPerTree);
    const baubleInst = new THREE.InstancedMesh(baubleGeo, baubleMat, treeCount * baublesPerTree);

    // Festive Snowman (optional next to plaza trees)
    const snowmanCount = plazas.filter((p) => p.withSnowman !== false).length;
    const snowBodyParts: THREE.BufferGeometry[] = [];
    const sb1 = new THREE.SphereGeometry(0.62, 10, 8);
    sb1.translate(0, 0.56, 0);
    snowBodyParts.push(sb1);
    const sb2 = new THREE.SphereGeometry(0.45, 10, 8);
    sb2.translate(0, 1.42, 0);
    snowBodyParts.push(sb2);
    const sb3 = new THREE.SphereGeometry(0.32, 10, 8);
    sb3.translate(0, 2.04, 0);
    snowBodyParts.push(sb3);
    const pom = new THREE.SphereGeometry(0.09, 6, 6);
    pom.translate(0.18, 2.66, 0);
    snowBodyParts.push(pom);
    const snowmanBodyGeo = mergePartGeoms(snowBodyParts);

    const snowAccParts: THREE.BufferGeometry[] = [];
    const hat = new THREE.ConeGeometry(0.28, 0.56, 8);
    hat.rotateZ(-0.22);
    hat.translate(0.06, 2.48, 0);
    snowAccParts.push(hat);
    const scarf = new THREE.TorusGeometry(0.32, 0.08, 6, 12);
    scarf.rotateX(Math.PI * 0.5);
    scarf.translate(0, 1.78, 0);
    snowAccParts.push(scarf);
    const snowmanHatGeo = mergePartGeoms(snowAccParts);

    const carrotGeo = new THREE.ConeGeometry(0.06, 0.30, 6);
    carrotGeo.rotateX(Math.PI * 0.5);
    carrotGeo.translate(0, 2.03, 0.40);

    const snowmanRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.62, metalness: 0.06 });
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65, metalness: 0.02 });
    disposableGeoms.push(snowmanBodyGeo, snowmanHatGeo, carrotGeo);
    disposableMats.push(snowmanRedMat, carrotMat);

    const smBodyInst = snowmanCount > 0 ? new THREE.InstancedMesh(snowmanBodyGeo, snowMat, snowmanCount) : null;
    const smHatInst = snowmanCount > 0 ? new THREE.InstancedMesh(snowmanHatGeo, snowmanRedMat, snowmanCount) : null;
    const smCarrotInst = snowmanCount > 0 ? new THREE.InstancedMesh(carrotGeo, carrotMat, snowmanCount) : null;

    const giftPalette = [0xdc2626, 0x16a34a, 0x2563eb, 0xeab308, 0xdb2777];
    const baublePalette = [0xef4444, 0xfacc15, 0x38bdf8, 0x22c55e, 0xf43f8e, 0xf8fafc];

    let giftCursor = 0;
    let baubleCursor = 0;
    let smCursor = 0;

    for (let i = 0; i < treeCount; i++) {
      const pl = plazas[i];
      const sc = pl.scale ?? 1.0;

      _dummy.position.set(pl.x, pl.y, pl.z);
      _dummy.rotation.set(0, i * 1.13, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      trunkInst.setMatrixAt(i, _dummy.matrix);
      pineInst.setMatrixAt(i, _dummy.matrix);
      snowInst.setMatrixAt(i, _dummy.matrix);
      starInst.setMatrixAt(i, _dummy.matrix);

      // Register real golden-festive PointLight anchor near the Christmas tree center
      lightAnchors.push({
        x: pl.x,
        y: pl.y + 5.2 * sc,
        z: pl.z,
        colorHex: 0xffd57a,
        baseIntensity: 24,
        distance: 34,
      });

      // Spiral twinkling pisca-pisca bulbs climbing the entire Christmas tree (32 bulbs/tree)
      const treeBulbs = isCoarse ? 24 : 34;
      for (let b = 0; b < treeBulbs; b++) {
        const t = b / (treeBulbs - 1);
        const ang = t * Math.PI * 8.5 + i * 1.4;
        const h = (1.65 + t * 6.55) * sc;
        const rad = (2.82 * (1 - t * 0.78) + 0.14) * sc;
        pushBulb(
          pl.x + Math.cos(ang) * rad,
          pl.y + h,
          pl.z + Math.sin(ang) * rad,
          i + b,
          b * 0.42 + i * 1.3,
          1.35,
        );
      }
      // Star topper sparkling glow bulb
      pushBulb(pl.x, pl.y + 8.75 * sc, pl.z, 1, i * 0.5, 2.35);

      // Glossy metallic baubles nestled on the pine boughs
      for (let b = 0; b < baublesPerTree; b++) {
        const t = (b + 0.4) / baublesPerTree;
        const ang = b * 2.39996 + i * 0.7;
        const h = (2.0 + t * 5.7) * sc;
        const rad = (2.55 * (1 - t * 0.74)) * sc;
        _dummy.position.set(pl.x + Math.cos(ang) * rad, pl.y + h, pl.z + Math.sin(ang) * rad);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(sc * (0.85 + (b % 3) * 0.18));
        _dummy.updateMatrix();
        baubleInst.setMatrixAt(baubleCursor, _dummy.matrix);
        baubleInst.setColorAt(baubleCursor, _color.setHex(baublePalette[(i + b) % baublePalette.length]));
        baubleCursor++;
      }

      // Wrapped gift boxes clustered around the tree base
      for (let g = 0; g < giftsPerTree; g++) {
        const ang = (g / giftsPerTree) * Math.PI * 2 + i * 0.9;
        const dist = (1.65 + (g % 2) * 0.65) * sc;
        const gs = (0.78 + (g % 3) * 0.24) * sc;
        _dummy.position.set(pl.x + Math.cos(ang) * dist, pl.y, pl.z + Math.sin(ang) * dist);
        _dummy.rotation.set(0, ang + 0.45, 0);
        _dummy.scale.set(gs, gs * (0.85 + (g % 2) * 0.3), gs);
        _dummy.updateMatrix();
        giftInst.setMatrixAt(giftCursor, _dummy.matrix);
        ribbonInst.setMatrixAt(giftCursor, _dummy.matrix);
        giftInst.setColorAt(giftCursor, _color.setHex(giftPalette[(i + g) % giftPalette.length]));
        giftCursor++;
      }

      // Cheerful 3D Snowman standing beside the Christmas tree
      if (pl.withSnowman !== false && smBodyInst && smHatInst && smCarrotInst) {
        const smAng = i * 1.7 + 0.8;
        const smDist = 3.15 * sc;
        _dummy.position.set(pl.x + Math.cos(smAng) * smDist, pl.y, pl.z + Math.sin(smAng) * smDist);
        _dummy.rotation.set(0, smAng + Math.PI * 0.35, 0);
        _dummy.scale.setScalar(Math.min(1.15, sc));
        _dummy.updateMatrix();
        smBodyInst.setMatrixAt(smCursor, _dummy.matrix);
        smHatInst.setMatrixAt(smCursor, _dummy.matrix);
        smCarrotInst.setMatrixAt(smCursor, _dummy.matrix);
        smCursor++;
      }
    }

    for (const im of [trunkInst, pineInst, snowInst, starInst, giftInst, ribbonInst, baubleInst]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      group.add(im);
    }
    if (smBodyInst && smHatInst && smCarrotInst) {
      for (const im of [smBodyInst, smHatInst, smCarrotInst]) {
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        im.matrixAutoUpdate = false;
        im.updateMatrix();
        group.add(im);
      }
    }
  }

  // =========================================================================
  // 2B. EXTRA ARCHITECTURAL PISCA-PISCA STRINGS, FESTIVE WREATHS & LIGHT ANCHORS
  //     (Pier 3-Story Christmas Villas, Boardwalk Rails, Favela Becos & Villages)
  // =========================================================================
  const extraStrings = options?.extraStrings;
  if (extraStrings && extraStrings.length > 0) {
    for (let si = 0; si < extraStrings.length; si++) {
      const sp = extraStrings[si];
      const dx = sp.bx - sp.ax;
      const dy = sp.by - sp.ay;
      const dz = sp.bz - sp.az;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.4) continue;
      const step = sp.step ?? (isCoarse ? 1.35 : 0.95);
      const segs = Math.max(3, Math.min(28, Math.round(dist / step)));
      const sag = sp.sag ?? Math.min(0.65, dist * 0.045);
      const bSize = sp.bulbSize ?? 1.24;

      let prevX = sp.ax;
      let prevY = sp.ay;
      let prevZ = sp.az;
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const px = sp.ax + dx * t;
        const pz = sp.az + dz * t;
        const py = sp.ay + dy * t - Math.sin(t * Math.PI) * sag;
        wireVerts.push(prevX, prevY, prevZ, px, py, pz);
        if (s < segs) {
          pushBulb(px, py - 0.08, pz, si * 3 + s, si * 0.65 + s * 0.48, bSize);
        }
        prevX = px;
        prevY = py;
        prevZ = pz;
      }
    }
  }

  const extraWreaths = options?.extraWreaths;
  if (extraWreaths && extraWreaths.length > 0) {
    const wGeo = new THREE.TorusGeometry(0.46, 0.14, 7, 14);
    const bParts: THREE.BufferGeometry[] = [];
    const bL = new THREE.BoxGeometry(0.28, 0.18, 0.12);
    bL.rotateZ(0.32);
    bL.translate(-0.14, 0.44, 0.12);
    bParts.push(bL);
    const bR = new THREE.BoxGeometry(0.28, 0.18, 0.12);
    bR.rotateZ(-0.32);
    bR.translate(0.14, 0.44, 0.12);
    bParts.push(bR);
    const bTailL = new THREE.BoxGeometry(0.10, 0.34, 0.08);
    bTailL.rotateZ(-0.18);
    bTailL.translate(-0.08, 0.22, 0.12);
    bParts.push(bTailL);
    const bTailR = new THREE.BoxGeometry(0.10, 0.34, 0.08);
    bTailR.rotateZ(0.18);
    bTailR.translate(0.08, 0.22, 0.12);
    bParts.push(bTailR);
    const wBowGeo = mergePartGeoms(bParts);
    const wBellGeo = new THREE.ConeGeometry(0.12, 0.18, 7);
    wBellGeo.translate(0, -0.10, 0.12);

    const wMat = new THREE.MeshStandardMaterial({ color: 0x156534, roughness: 0.84, metalness: 0.04 });
    const wBowMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.38,
      metalness: 0.16,
      emissive: 0x5c0b0b,
      emissiveIntensity: 0.42,
    });
    const wBellMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.22,
      metalness: 0.88,
      emissive: 0x78350f,
      emissiveIntensity: 0.34,
    });
    disposableGeoms.push(wGeo, wBowGeo, wBellGeo);
    disposableMats.push(wMat, wBowMat, wBellMat);

    const wInst = new THREE.InstancedMesh(wGeo, wMat, extraWreaths.length);
    const wBowInst = new THREE.InstancedMesh(wBowGeo, wBowMat, extraWreaths.length);
    const wBellInst = new THREE.InstancedMesh(wBellGeo, wBellMat, extraWreaths.length);

    for (let i = 0; i < extraWreaths.length; i++) {
      const wr = extraWreaths[i];
      const sc = wr.scale ?? 1.0;
      _dummy.position.set(wr.x, wr.y, wr.z);
      _dummy.rotation.set(0, wr.yaw, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      wInst.setMatrixAt(i, _dummy.matrix);
      wBowInst.setMatrixAt(i, _dummy.matrix);
      wBellInst.setMatrixAt(i, _dummy.matrix);

      // Ring of 6 twinkling micro-bulbs nestled around each festive architectural wreath
      const cY = Math.cos(wr.yaw);
      const sY = Math.sin(wr.yaw);
      for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2 + i * 0.4;
        const lx = Math.cos(ang) * 0.46 * sc;
        const ly = Math.sin(ang) * 0.46 * sc;
        const lz = 0.16 * sc;
        pushBulb(
          wr.x + lx * cY + lz * sY,
          wr.y + ly,
          wr.z - lx * sY + lz * cY,
          i + b,
          i * 0.8 + b * 0.9,
          0.88 * sc,
        );
      }
    }
    for (const im of [wInst, wBowInst, wBellInst]) {
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      group.add(im);
    }
  }

  const extraLightAnchors = options?.extraLightAnchors;
  if (extraLightAnchors && extraLightAnchors.length > 0) {
    for (let i = 0; i < extraLightAnchors.length; i++) {
      lightAnchors.push(extraLightAnchors[i]);
    }
  }

  // =========================================================================
  // 3. OVERHEAD CATENARY WIRES + SINGLE-DRAW-CALL GPU TWINKLING PISCA-PISCA
  // =========================================================================
  if (wireVerts.length > 0) {
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
    const wireMat = new THREE.LineBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.78 });
    disposableGeoms.push(wireGeo);
    disposableMats.push(wireMat);
    const wireLines = new THREE.LineSegments(wireGeo, wireMat);
    wireLines.matrixAutoUpdate = false;
    wireLines.updateMatrix();
    group.add(wireLines);
  }

  const bulbCount = bulbPositions.length / 3;
  let bulbMat: THREE.ShaderMaterial | null = null;

  if (bulbCount > 0) {
    const bulbGeo = new THREE.BufferGeometry();
    bulbGeo.setAttribute('position', new THREE.Float32BufferAttribute(bulbPositions, 3));
    bulbGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(bulbColors, 3));
    bulbGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(bulbPhases, 1));
    bulbGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(bulbSizes, 1));
    bulbGeo.computeBoundingSphere();
    disposableGeoms.push(bulbGeo);

    const bulbMaxDist = isCoarse ? 148.0 : 240.0;
    bulbMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uNightBoost: { value: 0.35 },
        uMaxDist: { value: bulbMaxDist },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aPhase;
        attribute float aSize;
        uniform float uTime;
        uniform float uNightBoost;
        uniform float uMaxDist;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = -mvPos.z;
          if (dist > uMaxDist || dist < 0.4) {
            vTwinkle = 0.0;
            vColor = aColor;
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          vColor = aColor;
          // Crisp 2027 holiday twinkle wave: alternate chasing sparkle + warm harmonic pulse
          float chase = 0.5 + 0.5 * sin(uTime * 4.2 + aPhase * 2.1);
          float shimmer = 0.5 + 0.5 * cos(uTime * 2.1 - aPhase * 1.35);
          float tw = 0.32 + 0.68 * pow(mix(chase, shimmer, 0.35), 1.45);
          float distFade = smoothstep(uMaxDist, uMaxDist * 0.72, dist);
          vTwinkle = tw * (0.78 + uNightBoost * 0.52) * distFade;

          float basePx = (145.0 * aSize * (0.85 + 0.32 * tw)) / max(1.8, dist);
          gl_PointSize = clamp(basePx, 2.2, 24.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vec2 p = gl_PointCoord - vec2(0.5);
          float d = length(p);
          if (d > 0.5) discard;
          // Hot white-tinted glass bulb center + rich saturated colored festive halo
          float core = smoothstep(0.24, 0.03, d);
          float halo = pow(max(0.0, 1.0 - d * 2.0), 2.1);
          vec3 col = mix(vColor * 1.25, vec3(1.0, 0.99, 0.94), core * 0.78);
          float alpha = clamp((halo * 0.88 + core * 0.65) * vTwinkle, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    disposableMats.push(bulbMat);

    const bulbPoints = new THREE.Points(bulbGeo, bulbMat);
    bulbPoints.frustumCulled = false;
    bulbPoints.renderOrder = 4;
    bulbPoints.matrixAutoUpdate = false;
    bulbPoints.updateMatrix();
    group.add(bulbPoints);
  }

  // =========================================================================
  // 4. UE5 REAL-TIME POOLED POINTLIGHT RIG (1 ON MOBILE / 3 ON DESKTOP — ULTRA-LIGHT DYNAMIC STREET LIGHTING!)
  // =========================================================================
  const lightPoolSize = Math.min(lightAnchors.length, isCoarse ? 1 : 3);
  const pooledLights: THREE.PointLight[] = [];
  const pooledTargets: number[] = [];
  for (let i = 0; i < lightPoolSize; i++) {
    const pl = new THREE.PointLight(0xffcf82, 0, 38, 1.5);
    pl.castShadow = false;
    pl.position.set(0, -100, 0);
    group.add(pl);
    pooledLights.push(pl);
    pooledTargets.push(-1);
  }

  let lastPoolUpdate = -10;
  const bestIndices = new Int32Array(Math.max(1, lightPoolSize));
  const bestDists = new Float32Array(Math.max(1, lightPoolSize));

  const update = (elapsed: number, night: number, camX: number, camY: number, camZ: number) => {
    const clampedNight = Math.max(0, Math.min(1, night));
    // Rich UE5 streetlamp illumination: visible warm glow in golden-hour/day AND dramatic volumetric bloom at dusk & night!
    const lightPower = 0.52 + clampedNight * 1.18;

    if (bulbMat) {
      bulbMat.uniforms.uTime.value = elapsed;
      bulbMat.uniforms.uNightBoost.value = clampedNight;
    }
    if (beamMat) {
      beamMat.uniforms.uOpacity.value = 0.095 + clampedNight * 0.245;
    }
    if (haloMat) {
      haloMat.uniforms.uIntensity.value = 0.52 + clampedNight * 0.72;
    }
    if (poolMat) {
      poolMat.opacity = 0.24 + clampedNight * 0.58;
    }
    if (lanternGlassMat) {
      lanternGlassMat.color.setRGB(
        1.0,
        0.90 + clampedNight * 0.08,
        0.66 + clampedNight * 0.22,
      );
    }

    // Re-assign nearest real PointLights to the camera/player every ~0.12s (zero allocations!)
    if (lightPoolSize > 0 && lightAnchors.length > 0 && elapsed - lastPoolUpdate >= 0.12) {
      lastPoolUpdate = elapsed;
      for (let k = 0; k < lightPoolSize; k++) {
        bestIndices[k] = -1;
        bestDists[k] = 88 * 88; // 88m activation radius for real UE5 PointLights
      }

      for (let i = 0; i < lightAnchors.length; i++) {
        const a = lightAnchors[i];
        const dx = a.x - camX;
        const dy = (a.y - camY) * 0.35;
        const dz = a.z - camZ;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq >= bestDists[lightPoolSize - 1]) continue;

        let pos = lightPoolSize - 1;
        while (pos > 0 && dSq < bestDists[pos - 1]) {
          bestDists[pos] = bestDists[pos - 1];
          bestIndices[pos] = bestIndices[pos - 1];
          pos--;
        }
        bestDists[pos] = dSq;
        bestIndices[pos] = i;
      }

      for (let k = 0; k < lightPoolSize; k++) {
        const pl = pooledLights[k];
        const idx = bestIndices[k];
        if (idx >= 0) {
          const a = lightAnchors[idx];
          pl.position.set(a.x, a.y, a.z);
          pl.color.setHex(a.colorHex);
          pl.distance = a.distance;
          const distFade = Math.max(0, Math.min(1, 1 - (Math.sqrt(bestDists[k]) - 54) / 34));
          pl.intensity = a.baseIntensity * lightPower * distFade * (0.95 + 0.05 * Math.sin(elapsed * 2.2 + idx));
        } else {
          pl.intensity = 0;
        }
      }
    }
  };

  const dispose = () => {
    parentGroup.remove(group);
    for (let i = 0; i < disposableGeoms.length; i++) disposableGeoms[i].dispose();
    for (let i = 0; i < disposableMats.length; i++) disposableMats[i].dispose();
    for (let i = 0; i < disposableTexs.length; i++) disposableTexs[i].dispose();
    for (let i = 0; i < pooledLights.length; i++) group.remove(pooledLights[i]);
  };

  // Run one initial visual state pass
  update(0, 0.35, 0, 2, 0);

  return {
    group,
    lampCount,
    treeCount,
    bulbCount,
    update,
    dispose,
  };
}
