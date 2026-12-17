import * as THREE from 'three';
import { unityCharacterWeatherUniforms } from './unityHdrpRig';
import { packFortniteCanvasRgba } from './fortniteTextures';

export interface TerrainLakeInput {
  x: number;
  z: number;
  rx: number;
  rz: number;
  rot: number;
}

export interface TerrainRiverPoint {
  x: number;
  z: number;
  w: number;
}

export interface UnifiedTerrainParams {
  halfSize: number;
  isClash: boolean;
  isBermuda: boolean;
  isTropical: boolean;
  maxAniso: number;
  isWebGL2: boolean;
  hills: [number, number, number, number, number?][];
  lakes: TerrainLakeInput[];
  riverPath?: TerrainRiverPoint[];
  groundHeight: (x: number, z: number) => number;
  useFullHeightfield?: boolean;
  getMoisture?: (x: number, z: number) => number;
}

export interface UnifiedTerrainResult {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  splatMap: THREE.DataTexture;
  textureArray: THREE.DataArrayTexture | null;
  fallbackTextures: THREE.DataTexture[];
  /** Representative primary texture kept for compatibility */
  primaryTexture: THREE.Texture;
  setAnisotropy: (aniso: number) => void;
  dispose: () => void;
}

// Fast deterministic 2D hash & value noise for seamless CPU splat-map baking
function hash2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x: number, z: number): number {
  return (
    valueNoise2D(x, z) * 0.56 +
    valueNoise2D(x * 2.03 + 17.1, z * 2.03 + 9.4) * 0.29 +
    valueNoise2D(x * 4.11 + 31.7, z * 4.11 + 23.2) * 0.15
  );
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}


/**
 * Generates 4 tileable RGBA terrain layers (RGB = exact sRGB albedo, A = linear height/relief):
 *   Layer 0: Exact verbatim TEX.grass() (vivid green grass with blades & tiny flowers)
 *   Layer 1: Lightweight warm packed trail earth (blends softly with grass/sand)
 *   Layer 2: Exact verbatim TEX.sand() (warm sand dunes with ripples & grain)
 *   Layer 3: Lightweight hillside granite rock strata
 */
const _terrainLayerCache = new Map<string, Uint8Array[]>();

function generateTerrainLayerPixels(size: number, _isBermuda: boolean): Uint8Array[] {
  const cacheKey = `ue5_dark_moss_soil_v1_${size}`;
  const cached = _terrainLayerCache.get(cacheKey);
  if (cached) return cached;

  // Layer 2: Warm coastal sand dunes with ripples & grain
  const sandBytes = packFortniteCanvasRgba('sand', size);

  // Layer 0 (Dark Earth & Deep Matte Moss), Layer 1 (Damp Trail Soil), Layer 3 (Cliff Granite)
  const grassBytes = new Uint8Array(size * size * 4);
  const dirtBytes = new Uint8Array(size * size * 4);
  const rockBytes = new Uint8Array(size * size * 4);
  const inv = 1 / size;
  const pHash = (ix: number, iy: number, s: number) => {
    let h = (ix * 374761393 + iy * 668265263 + s * 982451653) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const pVn = (x: number, y: number, p: number, s: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % p) + p) % p;
    const y0 = ((yi % p) + p) % p;
    const x1 = (x0 + 1) % p;
    const y1 = (y0 + 1) % p;
    const a = pHash(x0, y0, s);
    const b = pHash(x1, y0, s);
    const c = pHash(x0, y1, s);
    const d = pHash(x1, y1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };

  for (let j = 0; j < size; j++) {
    const v = j * inv;
    for (let i = 0; i < size; i++) {
      const u = i * inv;
      const o = (j * size + i) * 4;
      const n1 = pVn(u * 6, v * 6, 6, 17) * 0.65 + pVn(u * 14, v * 14, 14, 29) * 0.35;
      const gFine = (pHash(i, j, 53) - 0.5) * 16;

      // Layer 0: UE5 Dark Loamy Soil & Deep Matte Forest Moss (grounds the 3D grass roots cleanly)
      const mossMacro = pVn(u * 5, v * 5, 5, 101) * 0.60 + pVn(u * 12, v * 12, 12, 131) * 0.40;
      const soilClump = pVn(u * 18, v * 18, 18, 157) * 0.65 + pVn(u * 36, v * 36, 36, 191) * 0.35;
      const mossMask = smoothstep(0.36, 0.72, mossMacro + (soilClump - 0.5) * 0.24);
      const microGrit = (pHash(i, j, 211) - 0.5) * 14;
      const pebble = pHash(i >> 1, j >> 1, 241) > 0.965 ? 12 : 0;

      // Rich dark damp loam soil: #221c15 -> #382e21
      const soilR = 34 + soilClump * 22 + microGrit * 0.7 + pebble;
      const soilG = 28 + soilClump * 18 + microGrit * 0.6 + pebble * 0.9;
      const soilB = 20 + soilClump * 12 + microGrit * 0.5 + pebble * 0.8;

      // Deep matte forest moss: #1a2a14 -> #2e451e
      const mossR = 25 + soilClump * 20 + microGrit * 0.5;
      const mossG = 42 + soilClump * 28 + microGrit * 0.7;
      const mossB = 18 + soilClump * 12 + microGrit * 0.4;

      grassBytes[o] = Math.min(255, Math.max(0, Math.round(soilR + (mossR - soilR) * mossMask)));
      grassBytes[o + 1] = Math.min(255, Math.max(0, Math.round(soilG + (mossG - soilG) * mossMask)));
      grassBytes[o + 2] = Math.min(255, Math.max(0, Math.round(soilB + (mossB - soilB) * mossMask)));
      grassBytes[o + 3] = Math.min(255, Math.max(0, Math.round(68 + soilClump * 96 + mossMask * 68)));

      // Layer 1: Natural matte damp earth trail blending smoothly into dark soil & moss
      dirtBytes[o] = Math.min(255, Math.max(0, Math.round(88 + n1 * 42 + gFine)));
      dirtBytes[o + 1] = Math.min(255, Math.max(0, Math.round(70 + n1 * 34 + gFine * 0.85)));
      dirtBytes[o + 2] = Math.min(255, Math.max(0, Math.round(48 + n1 * 24 + gFine * 0.7)));
      dirtBytes[o + 3] = Math.min(255, Math.max(0, Math.round(86 + n1 * 138)));

      // Layer 3: Crisp coastal cliff stone / granite strata
      const strata = pVn(u * 5, v * 12, 12, 71) * 0.6 + pVn(u * 16, v * 16, 16, 89) * 0.4;
      const rTone = 96 + strata * 54 + gFine;
      rockBytes[o] = Math.min(255, Math.max(0, Math.round(rTone + 4)));
      rockBytes[o + 1] = Math.min(255, Math.max(0, Math.round(rTone + 2)));
      rockBytes[o + 2] = Math.min(255, Math.max(0, Math.round(rTone)));
      rockBytes[o + 3] = Math.min(255, Math.max(0, Math.round(70 + strata * 170)));
    }
  }

  const result = [grassBytes, dirtBytes, sandBytes, rockBytes];
  _terrainLayerCache.set(cacheKey, result);
  return result;
}

/**
 * Bakes a 512x512 world-space RGBA splat weight map encoding exact map geography:
 *   R = Olive Grass | G = Packed Dirt/Soil | B = Golden Sand (Beaches/Lakes/River) | A = Steep Slope Rock
 */
function buildWorldSplatMap(params: {
  size: number;
  terrainHalf: number;
  halfGround: number;
  isClash: boolean;
  isTropical: boolean;
  lakes: TerrainLakeInput[];
  riverPath?: TerrainRiverPoint[];
  groundHeight: (x: number, z: number) => number;
  useFullHeightfield?: boolean;
  getMoisture?: (x: number, z: number) => number;
}): THREE.DataTexture {
  const { size, terrainHalf, halfGround, isClash, lakes, riverPath, groundHeight, useFullHeightfield, getMoisture } = params;
  const data = new Uint8Array(size * size * 4);
  const fullSpan = terrainHalf * 2;

  // Precompute river bounding box for ultra-fast early rejection during splat baking
  let rMinX = 1e9;
  let rMaxX = -1e9;
  let rMinZ = 1e9;
  let rMaxZ = -1e9;
  if (riverPath && riverPath.length >= 2) {
    for (let i = 0; i < riverPath.length; i++) {
      const rp = riverPath[i];
      const pad = rp.w * 0.5 + 26;
      if (rp.x - pad < rMinX) rMinX = rp.x - pad;
      if (rp.x + pad > rMaxX) rMaxX = rp.x + pad;
      if (rp.z - pad < rMinZ) rMinZ = rp.z - pad;
      if (rp.z + pad > rMaxZ) rMaxZ = rp.z + pad;
    }
  }

  for (let py = 0; py < size; py++) {
    const vz = ((py + 0.5) / size - 0.5) * fullSpan;
    for (let px = 0; px < size; px++) {
      const vx = ((px + 0.5) / size - 0.5) * fullSpan;

      const nMacro = fbm2D(vx * 0.011 + 4.2, vz * 0.011 - 2.7);
      const nMed = fbm2D(vx * 0.036 - 11.4, vz * 0.036 + 7.9);
      const nDetail = valueNoise2D(vx * 0.11 + 19.3, vz * 0.11 + 5.1);

      // 1. Coastal beach sand around island perimeter (organic height coastline for full heightfields!)
      const edgeDist = Math.max(Math.abs(vx), Math.abs(vz));
      const shoreWobble = (nMed - 0.5) * (isClash ? 8 : 26);
      const preH = useFullHeightfield ? groundHeight(vx, vz) : 0;
      let sandW = useFullHeightfield
        ? 1.0 - smoothstep(0.65, 1.85, preH + (nMed - 0.5) * 0.45)
        : smoothstep(halfGround - (isClash ? 10 : 38), halfGround - 1.5, edgeDist + shoreWobble);

      // 2. Sandy shorelines & submerged beds around natural lakes
      for (let i = 0; i < lakes.length; i++) {
        const lk = lakes[i];
        const dx = vx - lk.x;
        const dz = vz - lk.z;
        const maxR = Math.max(lk.rx, lk.rz) + 28;
        if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;
        const c = Math.cos(-lk.rot);
        const s = Math.sin(-lk.rot);
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        const eDist = Math.hypot(lx / (lk.rx + 16), lz / (lk.rz + 16));
        if (eDist < 1.18) {
          const lakeSand = 1.0 - smoothstep(0.72, 1.16, eDist + (nMed - 0.5) * 0.16);
          if (lakeSand > sandW) sandW = lakeSand;
        }
      }

      // 3. Sandy riverbanks & submerged riverbeds on ALL maps that feature a riverPath
      if (riverPath && riverPath.length >= 2 && vx >= rMinX && vx <= rMaxX && vz >= rMinZ && vz <= rMaxZ) {
        let minRiverD = 1e9;
        let riverHalfW = 20;
        for (let i = 0; i < riverPath.length - 1; i++) {
          const a = riverPath[i];
          const b = riverPath[i + 1];
          const segPad = Math.max(a.w, b.w) * 0.5 + 26;
          if (
            vx < Math.min(a.x, b.x) - segPad ||
            vx > Math.max(a.x, b.x) + segPad ||
            vz < Math.min(a.z, b.z) - segPad ||
            vz > Math.max(a.z, b.z) + segPad
          ) {
            continue;
          }
          const abx = b.x - a.x;
          const abz = b.z - a.z;
          const lenSq = abx * abx + abz * abz;
          const t = lenSq > 1e-4 ? Math.max(0, Math.min(1, ((vx - a.x) * abx + (vz - a.z) * abz) / lenSq)) : 0;
          const d = Math.hypot(vx - (a.x + abx * t), vz - (a.z + abz * t));
          if (d < minRiverD) {
            minRiverD = d;
            riverHalfW = (a.w + (b.w - a.w) * t) * 0.5;
          }
        }
        if (minRiverD < riverHalfW + 20) {
          const bankSand = 1.0 - smoothstep(riverHalfW + 1.5, riverHalfW + 19, minRiverD + (nMed - 0.5) * 7);
          if (bankSand > sandW) sandW = bankSand;
        }
      }

      // 4. Inland sunlit sandy pockets & dry earth clearings
      const biomeField = nMacro * 0.64 + nMed * 0.26 + nDetail * 0.10;
      const inlandSand = smoothstep(0.64, 0.80, biomeField) * (isClash ? 0.52 : 0.72);
      sandW = Math.max(sandW, inlandSand);

      let dirtW = smoothstep(0.49, 0.70, biomeField) * (1.0 - sandW * 0.55) * (isClash ? 0.78 : 0.88);

      // 5. Terrain elevation & slope -> rocky hillside cliffs, dirt foothills & pebbly underwater beds
      const hC = useFullHeightfield ? preH : groundHeight(vx, vz);
      let rockW = 0;
      if (hC > 0.05) {
        const hX = groundHeight(vx + 3.0, vz) - groundHeight(vx - 3.0, vz);
        const hZ = groundHeight(vx, vz + 3.0) - groundHeight(vx, vz - 3.0);
        const slope = Math.hypot(hX, hZ) / 6.0;
        // Steep flanks reveal layered limestone/rock; gentler hill shoulders expose natural packed earth
        rockW = smoothstep(0.20, 0.52, slope + (nMed - 0.5) * 0.14);
        if (useFullHeightfield) {
          // Serra Alta mountain peaks (>17m) transition cleanly into natural alpine granite strata
          const highPeakRock = smoothstep(15.5, 22.5, hC + (nMed - 0.5) * 3.0);
          rockW = Math.max(rockW, highPeakRock);
          // Moisture-driven emerald forests reduce bare dirt in Parte 2 · Floresta e Serra
          const moist = getMoisture ? getMoisture(vx, vz) : 0.45;
          dirtW *= 1.0 - smoothstep(0.45, 0.78, moist) * 0.65;
        }
        const foothillDirt = smoothstep(0.3, 4.5, hC) * (1.0 - smoothstep(9.0, 18.0, hC)) * 0.42;
        dirtW = Math.max(dirtW, foothillDirt * (1.0 - rockW * 0.65));
        // Keep high rocky slopes dry & non-sandy
        sandW *= 1.0 - rockW * 0.85;
      } else if (hC < -0.14) {
        // Real submerged riverbed & lakebed: golden sand shallows transitioning into dark pebble/silt depths
        const deepBed = smoothstep(-0.22, -1.65, hC);
        sandW = Math.max(sandW, 0.78 - deepBed * 0.32);
        dirtW = Math.max(dirtW, 0.25 + deepBed * 0.42);
        rockW = Math.max(rockW, deepBed * (0.28 + nMed * 0.34));
      }

      // 6. Natural olive meadow grass fills the remaining terrain organically
      const nonGrass = Math.min(1.0, sandW + dirtW + rockW);
      let grassW = Math.max(0.0, 1.0 - nonGrass);

      // Normalize to exact 1.0 sum
      const sum = Math.max(0.0001, grassW + dirtW + sandW + rockW);
      grassW /= sum;
      dirtW /= sum;
      sandW /= sum;
      rockW /= sum;

      const idx = (py * size + px) * 4;
      const rB = Math.round(grassW * 255);
      const gB = Math.round(dirtW * 255);
      const bB = Math.round(sandW * 255);
      const aB = Math.max(0, Math.min(255, 255 - rB - gB - bB));
      data[idx] = rB;
      data[idx + 1] = gB;
      data[idx + 2] = bB;
      data[idx + 3] = aB;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Merges the continuous flat island + sloped coastal beaches + all high-resolution hills
 * into ONE SINGLE BufferGeometry so the entire map relief renders in ONE draw call!
 */
function buildUnifiedTerrainGeometry(params: {
  beachOuter: number;
  halfGround: number;
  isClash: boolean;
  hills: [number, number, number, number, number?][];
  groundHeight: (x: number, z: number) => number;
  useFullHeightfield?: boolean;
}): THREE.BufferGeometry {
  const { beachOuter, halfGround, isClash, hills, groundHeight, useFullHeightfield } = params;
  const beachHalf = beachOuter * 0.5;
  const beachWidth = Math.max(8, beachHalf - halfGround);

  const isMobGeo =
    typeof window !== 'undefined' &&
    (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));
  // 1. Continuous base island + coastal beach slopes + sculpted underwater river/lake basins (1 mesh!)
  const baseSegs = isClash ? 24 : useFullHeightfield ? (isMobGeo ? 128 : 164) : (isMobGeo ? 88 : 112);
  const baseGeo = new THREE.PlaneGeometry(beachOuter, beachOuter, baseSegs, baseSegs);
  baseGeo.rotateX(-Math.PI / 2);

  const bPos = baseGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const vx = bPos.getX(i);
    const vz = bPos.getZ(i);
    const edgeDist = Math.max(Math.abs(vx), Math.abs(vz));
    // Carve real negative underwater lake/river beds directly into the seamless base mesh
    const gh = groundHeight(vx, vz);
    let vy = useFullHeightfield ? gh : gh < 0 ? gh : 0;
    if (!useFullHeightfield && edgeDist > halfGround) {
      // Smooth parabolic coastal beach slope dipping gracefully toward the sea (y = -1.35)
      const t = Math.min(1, (edgeDist - halfGround) / beachWidth);
      const beachY = -t * t * 0.92;
      vy = Math.min(vy, beachY);
    }
    bPos.setY(i, vy);
  }
  baseGeo.computeVertexNormals();

  // Strip base triangles completely buried beneath high-res hills to avoid unnecessary overdraw
  const isDeepInsideHill = (vx: number, vz: number): boolean => {
    for (let hi = 0; hi < hills.length; hi++) {
      const h = hills[hi];
      const d = Math.hypot(vx - h[0], vz - h[1]);
      if (d < h[2] * 0.80) return true;
    }
    return false;
  };

  if (hills.length > 0 && baseGeo.index) {
    const srcIdx = baseGeo.index.array;
    const kept: number[] = [];
    for (let i = 0; i < srcIdx.length; i += 3) {
      const a = srcIdx[i];
      const b = srcIdx[i + 1];
      const c = srcIdx[i + 2];
      if (
        isDeepInsideHill(bPos.getX(a), bPos.getZ(a)) &&
        isDeepInsideHill(bPos.getX(b), bPos.getZ(b)) &&
        isDeepInsideHill(bPos.getX(c), bPos.getZ(c))
      ) {
        continue;
      }
      kept.push(a, b, c);
    }
    baseGeo.setIndex(kept);
  }

  // 2. High-resolution playable hills & climbable slopes (morros e ladeiras) matching groundHeight(x, z)
  const geoms: THREE.BufferGeometry[] = [baseGeo];
  for (let hi = 0; hi < hills.length; hi++) {
    const [hx, hz, hr] = hills[hi];
    const span = hr * 2.06;
    const hillSegs = hr >= 52 ? 22 : 16;
    const hGeo = new THREE.PlaneGeometry(span, span, hillSegs, hillSegs);
    hGeo.rotateX(-Math.PI / 2);
    const pos = hGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i) + hx;
      const vz = pos.getZ(i) + hz;
      const dist = Math.hypot(vx - hx, vz - hz);
      const rawY = groundHeight(vx, vz);
      // Slight outer skirt tuck prevents any Z-fighting seam against y=0 island ground
      const skirt = dist >= hr * 0.96 ? -0.32 : rawY <= 0.02 ? -0.22 : rawY;
      pos.setXYZ(i, vx, skirt, vz);
    }
    hGeo.computeVertexNormals();
    geoms.push(hGeo);
  }

  // Merge everything into ONE single BufferGeometry -> 1 draw call for entire map terrain
  let vertCount = 0;
  let idxCount = 0;
  for (const g of geoms) {
    vertCount += g.attributes.position.count;
    idxCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const outPos = new Float32Array(vertCount * 3);
  const outNorm = new Float32Array(vertCount * 3);
  const outUv = new Float32Array(vertCount * 2);
  const outIdx = new Uint32Array(idxCount);

  let vo = 0;
  let io = 0;
  for (const g of geoms) {
    const pc = g.attributes.position.count;
    outPos.set(g.attributes.position.array as Float32Array, vo * 3);
    outNorm.set(g.attributes.normal.array as Float32Array, vo * 3);
    if (g.attributes.uv) outUv.set(g.attributes.uv.array as Float32Array, vo * 2);
    if (g.index) {
      const src = g.index.array;
      for (let i = 0; i < src.length; i++) outIdx[io + i] = src[i] + vo;
      io += src.length;
    } else {
      for (let i = 0; i < pc; i++) outIdx[io + i] = vo + i;
      io += pc;
    }
    vo += pc;
    g.dispose();
  }

  const unified = new THREE.BufferGeometry();
  unified.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  unified.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  unified.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
  unified.setIndex(new THREE.BufferAttribute(outIdx, 1));
  unified.computeBoundingSphere();
  return unified;
}

/**
 * Creates the single-draw-call unified terrain mesh with:
 *  - WebGL2 `sampler2DArray` (`THREE.DataArrayTexture`) 4-layer texture array (Grass, Dirt, Sand, Rock)
 *    with automatic WebGL1 4-sampler fallback
 *  - Pre-baked 512x512 world-space RGBA splat weight map
 *  - Height-based texture splatting (sharp realistic blade/pebble/ripple/fissure transitions)
 *  - Zero-extra-fetch analytical screen-space normal perturbation from blended height alpha
 *  - Per-biome roughness + wet shoreline sheen + live rain wetness response
 */
export function buildUnifiedSplatTerrain(params: UnifiedTerrainParams): UnifiedTerrainResult {
  const {
    halfSize,
    isClash,
    isBermuda,
    isTropical,
    maxAniso,
    isWebGL2,
    hills,
    lakes,
    riverPath,
    groundHeight,
    useFullHeightfield,
    getMoisture,
  } = params;

  const groundSpan = isClash ? 2 * halfSize - 4 : 2 * halfSize - 40;
  const halfGround = groundSpan * 0.5;
  const beachOuter = 2 * halfSize + (isClash ? 32 : 112);
  const terrainHalf = beachOuter * 0.5;

  const isMobileTerrain =
    typeof window !== 'undefined' &&
    (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));
  // 256x256 on mobile (4x faster boot & 4x less VRAM), crisp 512x512 on desktop
  const LAYER_SZ = isMobileTerrain ? 256 : 512;
  const layerPixels = generateTerrainLayerPixels(LAYER_SZ, isBermuda);
  const clampedAniso = Math.min(isMobileTerrain ? 4 : 8, Math.max(1, maxAniso));

  let textureArray: THREE.DataArrayTexture | null = null;
  const fallbackTextures: THREE.DataTexture[] = [];

  if (isWebGL2) {
    const sliceBytes = LAYER_SZ * LAYER_SZ * 4;
    const packed = new Uint8Array(sliceBytes * 4);
    for (let l = 0; l < 4; l++) {
      packed.set(layerPixels[l], l * sliceBytes);
    }
    textureArray = new THREE.DataArrayTexture(packed, LAYER_SZ, LAYER_SZ, 4);
    textureArray.format = THREE.RGBAFormat;
    textureArray.type = THREE.UnsignedByteType;
    textureArray.colorSpace = THREE.NoColorSpace;
    textureArray.wrapS = THREE.RepeatWrapping;
    textureArray.wrapT = THREE.RepeatWrapping;
    textureArray.generateMipmaps = true;
    textureArray.minFilter = THREE.LinearMipmapLinearFilter;
    textureArray.magFilter = THREE.LinearFilter;
    textureArray.anisotropy = clampedAniso;
    textureArray.needsUpdate = true;
  } else {
    for (let l = 0; l < 4; l++) {
      const t = new THREE.DataTexture(layerPixels[l], LAYER_SZ, LAYER_SZ, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.colorSpace = THREE.NoColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = clampedAniso;
      t.needsUpdate = true;
      fallbackTextures.push(t);
    }
  }

  const splatMap = buildWorldSplatMap({
    size: isMobileTerrain ? 256 : 384,
    terrainHalf,
    halfGround,
    isClash,
    isTropical,
    lakes,
    riverPath,
    groundHeight,
    useFullHeightfield,
    getMoisture,
  });

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.0,
  });

  const useArray = Boolean(textureArray);
  material.customProgramCacheKey = () => (useArray ? 'terrain-texarray-ue5-matte-v1' : 'terrain-2dsplat-ue5-matte-v1');

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSplatMap = { value: splatMap };
    shader.uniforms.uTerrainHalf = { value: terrainHalf };
    shader.uniforms.uTileScale = { value: isClash ? 0.135 : 0.115 };
    shader.uniforms.uRainWetness = unityCharacterWeatherUniforms.uRainWetness;
    shader.uniforms.uSnowCover = unityCharacterWeatherUniforms.uSnowCover;
    shader.uniforms.uMaxVibrancy = unityCharacterWeatherUniforms.uMaxVibrancy;

    if (useArray && textureArray) {
      shader.uniforms.uTerrainArray = { value: textureArray };
    } else {
      shader.uniforms.uTerrainTex0 = { value: fallbackTextures[0] };
      shader.uniforms.uTerrainTex1 = { value: fallbackTextures[1] };
      shader.uniforms.uTerrainTex2 = { value: fallbackTextures[2] };
      shader.uniforms.uTerrainTex3 = { value: fallbackTextures[3] };
    }

    shader.vertexShader = `varying vec3 vTerrainWPos;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vTerrainWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `,
    );

    const samplerDecl = useArray
      ? `uniform mediump sampler2DArray uTerrainArray;`
      : `uniform sampler2D uTerrainTex0;\nuniform sampler2D uTerrainTex1;\nuniform sampler2D uTerrainTex2;\nuniform sampler2D uTerrainTex3;`;

    const sampleLayer = (idx: number, uvExpr: string) =>
      useArray ? `texture(uTerrainArray, vec3(${uvExpr}, ${idx}.0))` : `texture2D(uTerrainTex${idx}, ${uvExpr})`;

    shader.fragmentShader =
      `
      uniform sampler2D uSplatMap;
      uniform float uTerrainHalf;
      uniform float uTileScale;
      uniform float uRainWetness;
      uniform float uSnowCover;
      uniform float uMaxVibrancy;
      ${samplerDecl}
      varying vec3 vTerrainWPos;

      // Fast accurate sRGB -> Linear conversion (matches SRGBColorSpace textures)
      vec3 terrainSrgbToLinear(vec3 c) {
        return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878);
      }

      // Zero-extra-fetch analytical screen-space normal perturbation from blended height alpha
      vec3 perturbTerrainNormal(vec3 viewPos, vec3 surfNorm, float h, float scale) {
        #if __VERSION__ >= 300
          vec3 dPosX = dFdx(viewPos);
          vec3 dPosY = dFdy(viewPos);
          float dHx = dFdx(h) * scale;
          float dHy = dFdy(h) * scale;
          vec3 r1 = cross(dPosY, surfNorm);
          vec3 r2 = cross(surfNorm, dPosX);
          float det = dot(dPosX, r1);
          float absDet = abs(det);
          if (absDet < 1e-6) return surfNorm;
          float sgn = det < 0.0 ? -1.0 : 1.0;
          vec3 surfGrad = sgn * (dHx * r1 + dHy * r2);
          return normalize(absDet * surfNorm - surfGrad);
        #else
          return surfNorm;
        #endif
      }
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      float tSplatHeight = 0.5;
      float tSplatRough = 1.0;
      {
        vec2 wp = vTerrainWPos.xz;
        vec2 splatUv = clamp(wp / (uTerrainHalf * 2.0) + 0.5, 0.001, 0.999);
        vec4 w = texture2D(uSplatMap, splatUv);

        // World-space tiling UV (seamless across flat island, beach slope, and all hills)
        vec2 tileUv = wp * uTileScale;

        // Branch-skipped layer sampling: pure meadow or pure beach pixels do only 1 array fetch!
        vec4 t0 = vec4(0.14, 0.17, 0.09, 0.5);
        vec4 t1 = vec4(0.38, 0.31, 0.21, 0.5);
        vec4 t2 = vec4(0.77, 0.70, 0.55, 0.5);
        vec4 t3 = vec4(0.42, 0.40, 0.37, 0.5);

        if (w.r > 0.006) t0 = ${sampleLayer(0, 'tileUv')};
        if (w.g > 0.006) t1 = ${sampleLayer(1, 'tileUv * 0.92')};
        if (w.b > 0.006) t2 = ${sampleLayer(2, 'tileUv * 0.78')};
        if (w.a > 0.006) t3 = ${sampleLayer(3, 'tileUv * 0.62')};

        // Height-based texture splatting (dark soil, moss tufts, pebbles & rock ridges interleave sharply!)
        const float H_DEPTH = 0.22;
        vec4 hW = vec4(
          w.r > 0.006 ? w.r + t0.a * H_DEPTH : -1.0,
          w.g > 0.006 ? w.g + t1.a * H_DEPTH : -1.0,
          w.b > 0.006 ? w.b + t2.a * H_DEPTH : -1.0,
          w.a > 0.006 ? w.a + t3.a * H_DEPTH : -1.0
        );
        float maxH = max(max(hW.r, hW.g), max(hW.b, hW.a));
        vec4 b = max(hW - vec4(maxH - H_DEPTH), vec4(0.0));
        b /= max(b.r + b.g + b.b + b.a, 0.0001);

        vec3 c0 = terrainSrgbToLinear(t0.rgb);
        vec3 c1 = terrainSrgbToLinear(t1.rgb);
        vec3 c2 = terrainSrgbToLinear(t2.rgb);
        vec3 c3 = terrainSrgbToLinear(t3.rgb);

        // Rich matte organic ground variation under the 3D grass (zero white glare!)
        float macroShade = 0.94 + 0.09 * sin(wp.x * 0.019 + cos(wp.y * 0.015));
        vec3 blendedCol = (c0 * b.r + c1 * b.g + c2 * b.b + c3 * b.a) * macroShade;
        tSplatHeight = clamp(t0.a * b.r + t1.a * b.g + t2.a * b.b + t3.a * b.a, 0.0, 1.0);
        // Dead-matte dark soil & moss (roughness = 1.0) so zero white specular glare appears beneath grass
        tSplatRough = clamp(b.r * 1.0 + b.g * 1.0 + b.b * 0.98 + b.a * 0.95, 0.95, 1.0);

        // Wet shoreline sand + submerged water tint (strictly matte on land moss/soil)
        float shoreWet = smoothstep(-0.02, -0.38, vTerrainWPos.y) * (b.b + b.g * 0.65 + b.a * 0.55);
        float submergeDepth = smoothstep(-0.18, -2.15, vTerrainWPos.y);
        float rainWet = clamp(uRainWetness, 0.0, 1.0);

        blendedCol *= mix(1.0, 0.72, shoreWet * 0.75 + rainWet * 0.18);
        blendedCol = mix(blendedCol, blendedCol * vec3(0.45, 0.76, 0.82), submergeDepth * 0.78);
        // Keep dry & mossy soil strictly roughness 1.0; only submerged shoreline sand reflects slightly
        tSplatRough = mix(tSplatRough, 0.72, shoreWet * b.b * 0.55);

        // Subtle patchy frost dusting during Neve & Geada (matte linear frost so terrain NEVER glares white!)
        float snowAmt = clamp(uSnowCover, 0.0, 1.0);
        if (snowAmt > 0.01) {
          float frostNoise = 0.5 + 0.5 * sin(wp.x * 0.055 + sin(wp.y * 0.048) * 1.4) * cos(wp.y * 0.051 - cos(wp.x * 0.042) * 1.2);
          float elevMask = smoothstep(0.6, 8.5, vTerrainWPos.y);
          float patchMask = smoothstep(0.32, 0.88, frostNoise * 0.72 + elevMask * 0.45);
          float snowMask = clamp(snowAmt * patchMask * 0.30, 0.0, 0.30);
          vec3 frostLinear = terrainSrgbToLinear(vec3(0.66, 0.74, 0.82));
          blendedCol = mix(blendedCol, frostLinear, snowMask);
        }

        diffuseColor.rgb = blendedCol;
      }
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      roughnessFactor = tSplatRough;
      `,
    );
  };

  const geometry = buildUnifiedTerrainGeometry({
    beachOuter,
    halfGround,
    isClash,
    hills,
    groundHeight,
    useFullHeightfield,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'UnifiedSplatTerrain';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;

  const setAnisotropy = (aniso: number) => {
    const safe = Math.min(16, Math.max(1, aniso));
    if (textureArray) {
      textureArray.anisotropy = safe;
      textureArray.needsUpdate = true;
    } else {
      for (let i = 0; i < fallbackTextures.length; i++) {
        fallbackTextures[i].anisotropy = safe;
        fallbackTextures[i].needsUpdate = true;
      }
    }
  };

  const dispose = () => {
    splatMap.dispose();
    if (textureArray) textureArray.dispose();
    for (let i = 0; i < fallbackTextures.length; i++) {
      fallbackTextures[i].dispose();
    }
  };

  return {
    mesh,
    material,
    splatMap,
    textureArray,
    fallbackTextures,
    primaryTexture: textureArray ?? fallbackTextures[0],
    setAnisotropy,
    dispose,
  };
}
