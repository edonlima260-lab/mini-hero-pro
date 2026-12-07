import * as THREE from 'three';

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

/** Procedural soft radial glow texture for ground light pools beneath each streetlamp */
function createLightPoolTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 2, size * 0.5, size * 0.5, size * 0.5);
    g.addColorStop(0.0, 'rgba(255, 232, 168, 0.95)');
    g.addColorStop(0.28, 'rgba(255, 198, 108, 0.58)');
    g.addColorStop(0.62, 'rgba(255, 168, 72, 0.18)');
    g.addColorStop(1.0, 'rgba(255, 150, 50, 0.0)');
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
 * Builds the realistic cast-iron streetlamp post + curved gooseneck arm + decorative lantern hood
 * as a single crisp multi-part Lathe + Tube + Cylinder merged prototype (bottom-center grounded at y=0).
 */
function buildStreetlampMetalProto(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Fluted cast-iron base plinth & tapered tall pole (LatheGeometry, y: 0 -> 6.05m)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.30, 0.0),
    new THREE.Vector2(0.28, 0.14),
    new THREE.Vector2(0.22, 0.22),
    new THREE.Vector2(0.20, 0.72),
    new THREE.Vector2(0.24, 0.78),
    new THREE.Vector2(0.15, 0.90),
    new THREE.Vector2(0.13, 3.65),
    new THREE.Vector2(0.16, 3.74),
    new THREE.Vector2(0.11, 3.85),
    new THREE.Vector2(0.095, 5.75),
    new THREE.Vector2(0.14, 5.84),
    new THREE.Vector2(0.06, 6.02),
    new THREE.Vector2(0.005, 6.18),
  ];
  parts.push(new THREE.LatheGeometry(profile, 10));

  // 2. Curved Victorian-modern gooseneck arm extending +X over the street (+1.45m reach)
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 5.42, 0.0),
    new THREE.Vector3(0.45, 5.98, 0.0),
    new THREE.Vector3(1.08, 6.12, 0.0),
    new THREE.Vector3(1.42, 5.78, 0.0),
  ]);
  parts.push(new THREE.TubeGeometry(armCurve, 10, 0.055, 6, false));

  // 3. Diagonal scroll support brace under gooseneck arm
  const braceCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 4.92, 0.0),
    new THREE.Vector3(0.42, 5.32, 0.0),
    new THREE.Vector3(0.82, 5.86, 0.0),
  ]);
  parts.push(new THREE.TubeGeometry(braceCurve, 6, 0.032, 5, false));

  // 4. Decorative flared lantern hood cap above the glowing glass diffuser
  const hood = new THREE.ConeGeometry(0.36, 0.24, 8);
  hood.translate(1.42, 5.74, 0.0);
  parts.push(hood);

  // 5. Lower lantern collar rim
  const rim = new THREE.CylinderGeometry(0.14, 0.08, 0.08, 8);
  rim.translate(1.42, 5.20, 0.0);
  parts.push(rim);

  return mergePartGeoms(parts);
}

/**
 * Builds the realistic glowing lantern glass diffuser core positioned at the end of the gooseneck arm.
 */
function buildLanternGlassProto(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.24, 0.14, 0.42, 8);
  g.translate(1.42, 5.44, 0.0);
  return g;
}

/**
 * Builds a soft vertex-alpha downward volumetric light cone under the lantern head.
 * Uses open-ended cone (rTop > 0 to avoid NaN normals) with smooth alpha falloff.
 */
function buildVolumetricBeamProto(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.24, 2.35, 5.15, 10, 1, true);
  g.translate(1.42, 2.66, 0.0);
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
  // 1. REALISTIC COMPOSITE CHRISTMAS STREETLAMPS (INSTANCED MESHES)
  // =========================================================================
  const lampCount = lamps.length;
  let lanternGlassMat: THREE.MeshBasicMaterial | null = null;
  let beamMat: THREE.ShaderMaterial | null = null;
  let poolMat: THREE.MeshBasicMaterial | null = null;

  if (lampCount > 0) {
    const metalGeo = buildStreetlampMetalProto();
    const glassGeo = buildLanternGlassProto();
    const beamGeo = buildVolumetricBeamProto();
    const poolGeo = new THREE.PlaneGeometry(7.2, 7.2);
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

    disposableGeoms.push(metalGeo, glassGeo, beamGeo, poolGeo, wreathGeo, bowGeo, bellGeo);

    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x1b2330,
      roughness: 0.34,
      metalness: 0.80,
    });
    lanternGlassMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a3,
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

    // Soft additive volumetric lantern light cone shader with GPU distance culling (zero fill-rate > maxDist)
    const beamMaxDist = isCoarse ? 135.0 : 215.0;
    beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uOpacity: { value: 0.14 },
        uColor: { value: new THREE.Color(0xffcc70) },
        uMaxDist: { value: beamMaxDist },
      },
      vertexShader: `
        uniform float uMaxDist;
        varying vec2 vUv;
        varying float vDistFade;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          float dist = -mvPos.z;
          if (dist > uMaxDist || dist < 0.2) {
            vDistFade = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          vDistFade = smoothstep(uMaxDist, uMaxDist * 0.68, dist);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vDistFade;
        void main() {
          float fadeY = smoothstep(0.0, 0.82, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          float alpha = fadeY * uOpacity * vDistFade;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });

    const poolTex = createLightPoolTexture();
    disposableTexs.push(poolTex);
    poolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    disposableMats.push(metalMat, lanternGlassMat, wreathMat, bowMat, bellMat, beamMat, poolMat);

    const metalInst = new THREE.InstancedMesh(metalGeo, metalMat, lampCount);
    const glassInst = new THREE.InstancedMesh(glassGeo, lanternGlassMat, lampCount);
    const wreathInst = new THREE.InstancedMesh(wreathGeo, wreathMat, lampCount);
    const bowInst = new THREE.InstancedMesh(bowGeo, bowMat, lampCount);
    const bellInst = new THREE.InstancedMesh(bellGeo, bellMat, lampCount);
    const beamInst = new THREE.InstancedMesh(beamGeo, beamMat, lampCount);
    const poolInst = new THREE.InstancedMesh(poolGeo, poolMat, lampCount);

    metalInst.castShadow = false;
    metalInst.receiveShadow = true;
    wreathInst.castShadow = false;
    wreathInst.receiveShadow = true;
    beamInst.renderOrder = 3;
    poolInst.renderOrder = 2;

    for (let i = 0; i < lampCount; i++) {
      const l = lamps[i];
      _dummy.position.set(l.x, l.y, l.z);
      _dummy.rotation.set(0, l.yaw, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();

      metalInst.setMatrixAt(i, _dummy.matrix);
      glassInst.setMatrixAt(i, _dummy.matrix);
      wreathInst.setMatrixAt(i, _dummy.matrix);
      bowInst.setMatrixAt(i, _dummy.matrix);
      bellInst.setMatrixAt(i, _dummy.matrix);
      beamInst.setMatrixAt(i, _dummy.matrix);

      // Ground light pool positioned directly under the lantern head (+1.42 along local +X)
      const cosY = Math.cos(l.yaw);
      const sinY = Math.sin(l.yaw);
      const headX = l.x + cosY * 1.42;
      const headZ = l.z - sinY * 1.42;
      _dummy.position.set(headX, l.y + 0.08, headZ);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      poolInst.setMatrixAt(i, _dummy.matrix);

      // Register real PointLight anchor at the lantern head
      lightAnchors.push({
        x: headX,
        y: l.y + 5.15,
        z: headZ,
        colorHex: 0xffc872,
        baseIntensity: 18,
        distance: 28,
      });

      // Spiral festive twinkling bulbs around the pole & wreath (6 bulbs per lamp)
      for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2 + i * 0.65;
        const bh = 3.55 + (b % 3) * 0.24;
        const br = 0.28 + (b % 2) * 0.10;
        const bx = l.x + cosY * 0.14 + Math.cos(ang) * br;
        const bz = l.z - sinY * 0.14 + Math.sin(ang) * br;
        pushBulb(bx, l.y + bh, bz, i + b, i * 0.7 + b * 1.05, 1.0);
      }
    }

    for (const im of [metalInst, glassInst, wreathInst, bowInst, bellInst, beamInst, poolInst]) {
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      group.add(im);
    }

    // Connect nearby streetlamps on the same road chain (or within 14..58m) with festive overhead catenary string lights!
    const connectedPairs = new Set<string>();
    const maxFestoonSpans = isCoarse ? 52 : 92;
    let spanCount = 0;

    for (let i = 0; i < lampCount && spanCount < maxFestoonSpans; i++) {
      const a = lamps[i];
      let bestIdx = -1;
      let bestDistSq = 58 * 58;
      for (let j = i + 1; j < lampCount; j++) {
        const b = lamps[j];
        if (a.chainId !== undefined && b.chainId !== undefined && a.chainId !== b.chainId) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dSq = dx * dx + dz * dz;
        if (dSq >= 11 * 11 && dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = j;
        }
      }
      if (bestIdx >= 0) {
        const key = `${i}_${bestIdx}`;
        if (!connectedPairs.has(key)) {
          connectedPairs.add(key);
          spanCount++;
          const b = lamps[bestIdx];
          const ax = a.x;
          const ay = a.y + 5.38;
          const az = a.z;
          const bx = b.x;
          const by = b.y + 5.38;
          const bz = b.z;
          const dist = Math.sqrt(bestDistSq);
          const sag = Math.min(2.1, dist * 0.048);
          const segs = Math.max(6, Math.min(12, Math.round(dist / 3.8)));

          let prevX = ax;
          let prevY = ay;
          let prevZ = az;
          for (let s = 1; s <= segs; s++) {
            const t = s / segs;
            const px = ax + (bx - ax) * t;
            const pz = az + (bz - az) * t;
            const py = ay + (by - ay) * t - Math.sin(t * Math.PI) * sag;
            wireVerts.push(prevX, prevY, prevZ, px, py, pz);
            if (s < segs) {
              pushBulb(px, py - 0.14, pz, spanCount * 2 + s, spanCount * 0.8 + s * 0.55, 1.18);
            }
            prevX = px;
            prevY = py;
            prevZ = pz;
          }
        }
      }
    }
  }

  // =========================================================================
  // 2. GRAND 2027 CHRISTMAS TREES, GIFT CLUSTERS & FESTIVE SNOWMEN IN PLAZAS
  // =========================================================================
  const treeCount = plazas.length;
  if (treeCount > 0) {
    // Trunk + 4 layered snowy spruce pine boughs merged cleanly per material
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 2.2, 8);
    trunkGeo.translate(0, 1.1, 0);

    const pineParts: THREE.BufferGeometry[] = [];
    const snowCapParts: THREE.BufferGeometry[] = [];
    const tiers = [
      { y: 2.8, r: 2.85, h: 2.75 },
      { y: 4.55, r: 2.25, h: 2.45 },
      { y: 6.15, r: 1.62, h: 2.15 },
      { y: 7.55, r: 0.98, h: 1.75 },
    ];
    for (let t = 0; t < tiers.length; t++) {
      const tr = tiers[t];
      const cone = new THREE.ConeGeometry(tr.r, tr.h, 11);
      cone.translate(0, tr.y, 0);
      pineParts.push(cone);

      // Frosted snow tip layer crowning each spruce tier
      const cap = new THREE.ConeGeometry(tr.r * 0.62, tr.h * 0.42, 11);
      cap.translate(0, tr.y + tr.h * 0.30, 0);
      snowCapParts.push(cap);
    }
    const pineGeo = mergePartGeoms(pineParts);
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

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b2e19, roughness: 0.92, metalness: 0.02 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x0f5132, roughness: 0.84, metalness: 0.04 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef6ff, roughness: 0.72, metalness: 0.05 });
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
  // 4. ULTRA-LIGHT POOLED POINTLIGHT RIG (1 ON MOBILE / 2 ON DESKTOP -> -50% PBR SHADER ALU!)
  // =========================================================================
  const lightPoolSize = Math.min(lightAnchors.length, isCoarse ? 1 : 2);
  const pooledLights: THREE.PointLight[] = [];
  const pooledTargets: number[] = [];
  for (let i = 0; i < lightPoolSize; i++) {
    const pl = new THREE.PointLight(0xffc972, 0, 32, 1.65);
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
    // Warm glow is always subtly visible at dusk/day and shines richly at sunset & night
    const lightPower = 0.34 + clampedNight * 1.05;

    if (bulbMat) {
      bulbMat.uniforms.uTime.value = elapsed;
      bulbMat.uniforms.uNightBoost.value = clampedNight;
    }
    if (beamMat) {
      beamMat.uniforms.uOpacity.value = 0.055 + clampedNight * 0.185;
    }
    if (poolMat) {
      poolMat.opacity = 0.18 + clampedNight * 0.50;
    }
    if (lanternGlassMat) {
      lanternGlassMat.color.setRGB(
        1.0,
        0.86 + clampedNight * 0.08,
        0.58 + clampedNight * 0.20,
      );
    }

    // Re-assign nearest real PointLights to the camera/player every ~0.16s (zero allocations!)
    if (lightPoolSize > 0 && lightAnchors.length > 0 && elapsed - lastPoolUpdate >= 0.16) {
      lastPoolUpdate = elapsed;
      for (let k = 0; k < lightPoolSize; k++) {
        bestIndices[k] = -1;
        bestDists[k] = 78 * 78; // 78m activation radius for real PointLights
      }

      for (let i = 0; i < lightAnchors.length; i++) {
        const a = lightAnchors[i];
        const dx = a.x - camX;
        const dy = (a.y - camY) * 0.35;
        const dz = a.z - camZ;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq >= bestDists[lightPoolSize - 1]) continue;

        // Insertion sort into tiny 4..6 slot top-K array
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
          // Gentle warm filament breathing + distance fade near 78m edge
          const distFade = Math.max(0, Math.min(1, 1 - (Math.sqrt(bestDists[k]) - 48) / 30));
          pl.intensity = a.baseIntensity * lightPower * distFade * (0.94 + 0.06 * Math.sin(elapsed * 2.4 + idx));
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
