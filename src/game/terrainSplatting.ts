import * as THREE from 'three';
import { unityCharacterWeatherUniforms } from './unityHdrpRig';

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

// Seeded PRNG so procedural terrain layer textures look identical and crisp across sessions
function makePrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates 4 tileable 512x512 RGBA terrain layers (RGB = photorealistic sRGB albedo, A = linear height/relief):
 *   Layer 0: Olive Meadow Grass
 *   Layer 1: Packed Clay-Loam Dirt & Pebbles
 *   Layer 2: Sunlit Coastal / Inland Sand Ripples
 *   Layer 3: Weathered Hillside Limestone / Rock Strata
 */
// Module-level cache so procedural terrain layers bake ONCE per session (instant map switching!)
const _terrainLayerCache = new Map<string, Uint8Array[]>();

function generateTerrainLayerPixels(size: number, isBermuda: boolean): Uint8Array[] {
  const cacheKey = `${size}_${isBermuda ? 1 : 0}`;
  const cached = _terrainLayerCache.get(cacheKey);
  if (cached) return cached;

  const makeCanvasPair = () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const h = document.createElement('canvas');
    h.width = h.height = size;
    return { c, g: c.getContext('2d')!, h, hg: h.getContext('2d')! };
  };

  const packRgba = (c: HTMLCanvasElement, h: HTMLCanvasElement): Uint8Array => {
    const cg = c.getContext('2d')!;
    const hg = h.getContext('2d')!;
    const rgb = cg.getImageData(0, 0, size, size).data;
    const hgt = hg.getImageData(0, 0, size, size).data;
    const out = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const o = i * 4;
      out[o] = rgb[o];
      out[o + 1] = rgb[o + 1];
      out[o + 2] = rgb[o + 2];
      out[o + 3] = hgt[o]; // grayscale height stored in linear Alpha channel
    }
    return out;
  };

  const drawWrappedEllipse = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number,
    rot: number,
    style: string,
  ) => {
    ctx.fillStyle = style;
    const pad = Math.max(rx, ry) + 4;
    for (const ox of [-size, 0, size]) {
      if (x + ox < -pad || x + ox > size + pad) continue;
      for (const oy of [-size, 0, size]) {
        if (y + oy < -pad || y + oy > size + pad) continue;
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  const texScale = size / 512;
  const densityScale = texScale * texScale;

  // =========================================================================
  // LAYER 0: Photorealistic Olive Meadow Grass + Dry Straw Blades
  // =========================================================================
  const grass = makeCanvasPair();
  {
    const rng = makePrng(104729);
    const { g, hg } = grass;
    g.fillStyle = isBermuda ? '#505b34' : '#526037';
    g.fillRect(0, 0, size, size);
    hg.fillStyle = '#5c5c5c';
    hg.fillRect(0, 0, size, size);

    // Seamless organic meadow & shaded earth clumps
    const clumpCount = Math.max(48, Math.round(160 * densityScale));
    for (let i = 0; i < clumpCount; i++) {
      const px = rng() * size;
      const py = rng() * size;
      const rx = (14 + rng() * 38) * texScale;
      const ry = (10 + rng() * 30) * texScale;
      const rot = rng() * Math.PI;
      const col =
        i % 4 === 0
          ? 'rgba(134, 124, 86, 0.22)'
          : i % 5 === 0
            ? 'rgba(48, 46, 28, 0.22)'
            : i % 3 === 0
              ? 'rgba(104, 118, 60, 0.20)'
              : 'rgba(54, 72, 34, 0.20)';
      const hCol = i % 4 === 0 ? 'rgba(64,64,64,0.28)' : 'rgba(156,156,156,0.22)';
      drawWrappedEllipse(g, px, py, rx, ry, rot, col);
      drawWrappedEllipse(hg, px, py, rx, ry, rot, hCol);
    }

    // Fine underlying soil specks
    const speckCount = Math.max(420, Math.round(1600 * densityScale));
    for (let i = 0; i < speckCount; i++) {
      const sx = rng() * size;
      const sy = rng() * size;
      g.fillStyle = i % 3 === 0 ? 'rgba(164, 148, 112, 0.26)' : 'rgba(40, 38, 22, 0.28)';
      g.fillRect(sx, sy, 1.5, 1.5);
    }

    // Crisp wrapped olive & dry-straw grass blades with high-relief alpha tips
    const bladeCount = Math.max(1800, Math.round(7800 * densityScale));
    for (let i = 0; i < bladeCount; i++) {
      const bx = rng() * size;
      const by = rng() * size;
      const len = (4 + rng() * 9.5) * texScale;
      const tilt = (rng() - 0.5) * 7.5 * texScale;
      const isDry = i % 7 === 0;
      const hue = isDry ? 40 + ((rng() * 14) | 0) : 68 + ((rng() * 30) | 0);
      const sat = 24 + ((rng() * 16) | 0);
      const lum = isDry ? 40 + ((rng() * 15) | 0) : 21 + ((rng() * 19) | 0);
      const lw = Math.max(0.7, (0.8 + rng() * 1.1) * texScale);

      const strokeBlade = (ox: number, oy: number) => {
        g.strokeStyle = `hsla(${hue},${sat}%,${lum}%,0.86)`;
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(bx + ox, by + oy);
        g.lineTo(bx + ox + tilt, by + oy - len);
        g.stroke();

        const hv = Math.min(250, Math.max(92, (124 + (lum - 18) * 4.5) | 0));
        hg.strokeStyle = `rgb(${hv},${hv},${hv})`;
        hg.lineWidth = Math.max(0.9, 1.25 * texScale);
        hg.beginPath();
        hg.moveTo(bx + ox, by + oy);
        hg.lineTo(bx + ox + tilt, by + oy - len);
        hg.stroke();
      };

      strokeBlade(0, 0);
      if (bx < 12 * texScale) strokeBlade(size, 0);
      else if (bx > size - 12 * texScale) strokeBlade(-size, 0);
      if (by < 14 * texScale) strokeBlade(0, size);
    }
  }

  // =========================================================================
  // LAYER 1: Packed Natural Earth / Terracotta Clay-Loam Dirt + Pebbles
  // =========================================================================
  const dirt = makeCanvasPair();
  {
    const rng = makePrng(229403);
    const { g, hg } = dirt;
    g.fillStyle = '#82694a';
    g.fillRect(0, 0, size, size);
    hg.fillStyle = '#767676';
    hg.fillRect(0, 0, size, size);

    // Seamless soil tonal clods & damp humus patches
    const clodCount = Math.max(55, Math.round(150 * densityScale));
    for (let i = 0; i < clodCount; i++) {
      const px = rng() * size;
      const py = rng() * size;
      const rx = (12 + rng() * 44) * texScale;
      const ry = (9 + rng() * 32) * texScale;
      const rot = rng() * Math.PI;
      const col =
        i % 3 === 0
          ? 'rgba(104, 80, 52, 0.28)'
          : i % 4 === 0
            ? 'rgba(162, 138, 102, 0.24)'
            : 'rgba(64, 48, 32, 0.24)';
      const hCol = i % 3 === 0 ? 'rgba(154,154,154,0.28)' : 'rgba(68,68,68,0.26)';
      drawWrappedEllipse(g, px, py, rx, ry, rot, col);
      drawWrappedEllipse(hg, px, py, rx, ry, rot, hCol);
    }

    // Subtle sun-baked soil crevices / root fissures
    const fissureCount = Math.max(24, Math.round(58 * densityScale));
    for (let i = 0; i < fissureCount; i++) {
      let cx = rng() * size;
      let cy = rng() * size;
      const ang = rng() * Math.PI * 2;
      g.strokeStyle = 'rgba(52, 38, 24, 0.34)';
      g.lineWidth = Math.max(0.8, (1.2 + rng() * 1.4) * texScale);
      hg.strokeStyle = 'rgba(32, 32, 32, 0.52)';
      hg.lineWidth = Math.max(1.0, 1.8 * texScale);
      g.beginPath();
      hg.beginPath();
      g.moveTo(cx, cy);
      hg.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += Math.cos(ang + (rng() - 0.5) * 1.1) * (8 + rng() * 12) * texScale;
        cy += Math.sin(ang + (rng() - 0.5) * 1.1) * (8 + rng() * 12) * texScale;
        g.lineTo(cx, cy);
        hg.lineTo(cx, cy);
      }
      g.stroke();
      hg.stroke();
    }

    // Natural packed gravel & embedded pebbles (raised height pops through transitions)
    const pebbleCount = Math.max(260, Math.round(980 * densityScale));
    for (let i = 0; i < pebbleCount; i++) {
      const px = rng() * size;
      const py = rng() * size;
      const pr = Math.max(0.9, (1.1 + rng() * 3.1) * texScale);
      const tone = 112 + ((rng() * 72) | 0);
      const col = `rgba(${tone}, ${(tone * 0.91) | 0}, ${(tone * 0.77) | 0}, 0.72)`;
      const hVal = Math.min(248, 178 + ((rng() * 68) | 0));
      drawWrappedEllipse(g, px, py, pr, pr * (0.65 + rng() * 0.35), rng() * Math.PI, col);
      drawWrappedEllipse(hg, px, py, pr, pr * 0.8, rng() * Math.PI, `rgba(${hVal},${hVal},${hVal},0.78)`);
    }

    // Micro silt grit
    const siltCount = Math.max(950, Math.round(3800 * densityScale));
    for (let i = 0; i < siltCount; i++) {
      const sx = rng() * size;
      const sy = rng() * size;
      g.fillStyle = i % 2 === 0 ? 'rgba(176, 152, 118, 0.24)' : 'rgba(58, 44, 28, 0.26)';
      g.fillRect(sx, sy, 1.4, 1.4);
      hg.fillStyle = i % 2 === 0 ? 'rgba(182,182,182,0.22)' : 'rgba(72,72,72,0.22)';
      hg.fillRect(sx, sy, 1.4, 1.4);
    }
  }

  // =========================================================================
  // LAYER 2: Photorealistic Golden Coastal & Inland Sand Ripples
  // =========================================================================
  const sand = makeCanvasPair();
  {
    const rng = makePrng(381977);
    const { g, hg } = sand;
    g.fillStyle = '#c6b38c';
    g.fillRect(0, 0, size, size);
    hg.fillStyle = '#7c7c7c';
    hg.fillRect(0, 0, size, size);

    // Soft dune tonal sweeps
    for (let i = 0; i < 85; i++) {
      const px = rng() * size;
      const py = rng() * size;
      const col = i % 2 === 0 ? 'rgba(156, 136, 98, 0.16)' : 'rgba(228, 214, 184, 0.18)';
      drawWrappedEllipse(g, px, py, 28 + rng() * 38, 14 + rng() * 20, (rng() - 0.5) * 0.35, col);
    }

    // Seamless periodic wind-sculpted sand ripples (exact edge match at x=0 and x=size!)
    const rippleRows = 48;
    for (let i = 0; i < rippleRows; i++) {
      const baseY = ((i + 0.5) / rippleRows) * size;
      const phase = (i % 6) * 1.047;
      g.strokeStyle = i % 2 === 0 ? 'rgba(136, 116, 80, 0.25)' : 'rgba(238, 226, 198, 0.26)';
      g.lineWidth = 3.0;
      hg.strokeStyle = i % 2 === 0 ? 'rgba(66, 66, 66, 0.44)' : 'rgba(202, 202, 202, 0.44)';
      hg.lineWidth = 3.4;

      g.beginPath();
      hg.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const y = baseY + Math.sin((x / size) * Math.PI * 2 + phase) * 4.5;
        if (x === 0) {
          g.moveTo(x, y);
          hg.moveTo(x, y);
        } else {
          g.lineTo(x, y);
          hg.lineTo(x, y);
        }
      }
      g.stroke();
      hg.stroke();
    }

    // Granular quartz, mineral & tiny coastal shell grains
    const sandGrainCount = Math.max(1400, Math.round(5800 * densityScale));
    for (let i = 0; i < sandGrainCount; i++) {
      const sx = rng() * size;
      const sy = rng() * size;
      g.fillStyle =
        i % 5 === 0
          ? 'rgba(248, 240, 220, 0.36)'
          : i % 3 === 0
            ? 'rgba(116, 98, 68, 0.26)'
            : 'rgba(164, 144, 108, 0.24)';
      g.fillRect(sx, sy, 1.5, 1.5);
      hg.fillStyle = i % 2 === 0 ? 'rgba(218,218,218,0.28)' : 'rgba(62,62,62,0.28)';
      hg.fillRect(sx, sy, 1.5, 1.5);
    }
  }

  // =========================================================================
  // LAYER 3: Weathered Hillside Limestone / Granite Rock & Scree Gravel
  // =========================================================================
  const rock = makeCanvasPair();
  {
    const rng = makePrng(519283);
    const { g, hg } = rock;
    g.fillStyle = '#736f67';
    g.fillRect(0, 0, size, size);
    hg.fillStyle = '#808080';
    hg.fillRect(0, 0, size, size);

    // Layered mineral strata & weathered limestone slabs
    const slabCount = Math.max(60, Math.round(145 * densityScale));
    for (let i = 0; i < slabCount; i++) {
      const px = rng() * size;
      const py = rng() * size;
      const rx = (18 + rng() * 52) * texScale;
      const ry = (8 + rng() * 24) * texScale;
      const rot = (rng() - 0.5) * 0.45;
      const shade = 86 + ((rng() * 68) | 0);
      const warm = i % 3 === 0 ? 8 : 0;
      const col = `rgba(${shade + warm}, ${shade + (warm >> 1)}, ${shade - 4}, 0.42)`;
      const hVal = Math.min(245, Math.max(40, (shade * 1.45) | 0));
      drawWrappedEllipse(g, px, py, rx, ry, rot, col);
      drawWrappedEllipse(hg, px, py, rx, ry, rot, `rgba(${hVal},${hVal},${hVal},0.48)`);
    }

    // Crisp geological strata cracks & shadow fractures
    const crackCount = Math.max(24, Math.round(44 * texScale));
    for (let i = 0; i < crackCount; i++) {
      const baseY = (i / crackCount) * size;
      g.strokeStyle = 'rgba(34, 32, 28, 0.48)';
      g.lineWidth = Math.max(1.0, (1.6 + rng() * 1.8) * texScale);
      hg.strokeStyle = 'rgba(20, 20, 20, 0.72)';
      hg.lineWidth = Math.max(1.4, 2.4 * texScale);
      g.beginPath();
      hg.beginPath();
      for (let x = 0; x <= size; x += 24) {
        const y = baseY + Math.sin((x / size) * Math.PI * 2 + i * 0.9) * 8 * texScale + (rng() - 0.5) * 4;
        if (x === 0) {
          g.moveTo(x, y);
          hg.moveTo(x, y);
        } else {
          g.lineTo(x, y);
          hg.lineTo(x, y);
        }
      }
      g.stroke();
      hg.stroke();
    }

    // Subtle olive lichen/moss dust & angular scree chips
    const screeCount = Math.max(900, Math.round(3200 * densityScale));
    for (let i = 0; i < screeCount; i++) {
      const sx = rng() * size;
      const sy = rng() * size;
      g.fillStyle =
        i % 9 === 0
          ? 'rgba(94, 104, 68, 0.30)'
          : i % 2 === 0
            ? 'rgba(182, 176, 166, 0.28)'
            : 'rgba(46, 44, 40, 0.32)';
      g.fillRect(sx, sy, 2, 1.6);
      hg.fillStyle = i % 2 === 0 ? 'rgba(232,232,232,0.34)' : 'rgba(38,38,38,0.34)';
      hg.fillRect(sx, sy, 2, 1.6);
    }
  }

  const result = [
    packRgba(grass.c, grass.h),
    packRgba(dirt.c, dirt.h),
    packRgba(sand.c, sand.h),
    packRgba(rock.c, rock.h),
  ];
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

  // 1. Continuous base island + coastal beach slopes + sculpted underwater river/lake basins (1 mesh!)
  const baseSegs = isClash ? 24 : useFullHeightfield ? 192 : 124;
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
  const LAYER_SZ = isMobileTerrain ? 384 : 512;
  const layerPixels = generateTerrainLayerPixels(LAYER_SZ, isBermuda);
  const clampedAniso = Math.min(isMobileTerrain ? 8 : 16, Math.max(1, maxAniso));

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
    size: useFullHeightfield ? 512 : 384,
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
    roughness: 0.90,
    metalness: 0.02,
    envMapIntensity: 0.42,
  });

  const useArray = Boolean(textureArray);
  material.customProgramCacheKey = () => (useArray ? 'terrain-texarray-splat-8k-v3' : 'terrain-2dsplat-8k-v3');

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSplatMap = { value: splatMap };
    shader.uniforms.uTerrainHalf = { value: terrainHalf };
    shader.uniforms.uTileScale = { value: isClash ? 0.145 : 0.125 };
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
      float tSplatRough = 0.92;
      {
        vec2 wp = vTerrainWPos.xz;
        vec2 splatUv = clamp(wp / (uTerrainHalf * 2.0) + 0.5, 0.001, 0.999);
        vec4 w = texture2D(uSplatMap, splatUv);

        // World-space tiling UV (seamless across flat island, beach slope, and all hills)
        vec2 tileUv = wp * uTileScale;

        // Branch-skipped layer sampling: pure meadow or pure beach pixels do only 1 array fetch!
        vec4 t0 = vec4(0.32, 0.36, 0.21, 0.5);
        vec4 t1 = vec4(0.51, 0.41, 0.29, 0.5);
        vec4 t2 = vec4(0.77, 0.70, 0.55, 0.5);
        vec4 t3 = vec4(0.45, 0.43, 0.40, 0.5);

        if (w.r > 0.006) t0 = ${sampleLayer(0, 'tileUv')};
        if (w.g > 0.006) t1 = ${sampleLayer(1, 'tileUv * 0.92')};
        if (w.b > 0.006) t2 = ${sampleLayer(2, 'tileUv * 0.78')};
        if (w.a > 0.006) t3 = ${sampleLayer(3, 'tileUv * 0.62')};

        // Height-based texture splatting (grass blades, dirt pebbles & rock ridges interleave sharply!)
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

        // Zero-fetch harmonic macro anti-tiling modulation (looks natural even from plane altitude)
        float macroA = sin(wp.x * 0.017 + cos(wp.y * 0.013) * 1.4) * cos(wp.y * 0.019 - sin(wp.x * 0.011));
        float macroB = sin(wp.x * 0.053 - wp.y * 0.041) * 0.5 + 0.5;
        float macroShade = mix(0.87, 1.11, macroA * 0.32 + macroB * 0.36 + 0.32);

        // 8K close-up procedural micro-grain (crisp grass blades, quartz sand & rock pores up close!)
        float tCamDist = length(vViewPosition);
        float microFade = 1.0 - smoothstep(10.0, 40.0, tCamDist);
        float tMicroGrain = 0.0;
        if (microFade > 0.01) {
          float g1 = fract(sin(dot(floor(wp * 6.5), vec2(127.1, 311.7))) * 43758.5453);
          float g2 = sin(wp.x * 9.4 + sin(wp.y * 7.8) * 1.3) * cos(wp.y * 8.9 - cos(wp.x * 6.7));
          tMicroGrain = ((g1 - 0.5) * 0.14 + g2 * 0.07) * microFade;
        }

        // Warm sunlit straw tint in drier grass zones
        c0 *= mix(vec3(1.0), vec3(1.12, 1.05, 0.88), smoothstep(0.15, 0.65, w.g + w.b) * 0.58);

        vec3 blendedCol = (c0 * b.r + c1 * b.g + c2 * b.b + c3 * b.a) * (macroShade + tMicroGrain);
        tSplatHeight = clamp(t0.a * b.r + t1.a * b.g + t2.a * b.b + t3.a * b.a + tMicroGrain * 0.65, 0.0, 1.0);

        // Subtle crevice AO darkening in deep height pockets for 8K depth pop
        blendedCol *= mix(0.86, 1.08, smoothstep(0.16, 0.84, tSplatHeight));

        // Per-biome physical roughness (Grass 0.92, Dirt 0.88, Sand 0.84, Rock 0.78)
        tSplatRough = b.r * 0.92 + b.g * 0.88 + b.b * 0.84 + b.a * 0.78;

        // Wet shoreline sand + deep submerged riverbed/lakebed attenuation & aqua-teal color absorption
        float shoreWet = smoothstep(-0.02, -0.38, vTerrainWPos.y) * (b.b + b.g * 0.65 + b.a * 0.55);
        float submergeDepth = smoothstep(-0.18, -2.15, vTerrainWPos.y);
        float rainWet = clamp(uRainWetness, 0.0, 1.0);
        float totalWet = clamp(max(shoreWet, rainWet * (0.48 + 0.35 * (b.g + b.a))), 0.0, 0.94);

        blendedCol *= mix(1.0, 0.64, shoreWet * 0.82 + rainWet * 0.22);
        blendedCol = mix(blendedCol, blendedCol * vec3(0.42, 0.74, 0.80), submergeDepth * 0.80);
        tSplatRough = mix(tSplatRough, 0.18, totalWet * 0.88);

        // Frost & snow dusting during Neve & Geada climate (accumulates naturally on hills, grass & rock ridges)
        float snowAmt = clamp(uSnowCover, 0.0, 1.0);
        if (snowAmt > 0.01) {
          float snowHeightMask = smoothstep(-0.08, 0.45, vTerrainWPos.y) * (0.45 + 0.55 * tSplatHeight);
          float snowMask = clamp(snowAmt * snowHeightMask * (0.68 + 0.32 * macroB), 0.0, 0.82);
          blendedCol = mix(blendedCol, vec3(0.86, 0.92, 0.98), snowMask);
          tSplatRough = mix(tSplatRough, 0.36, snowMask * 0.72);
        }

        // 8K photorealistic natural vibrancy & depth balance
        if (uMaxVibrancy > 1.01) {
          float lum = dot(blendedCol, vec3(0.2126, 0.7152, 0.0722));
          blendedCol = mix(vec3(lum), blendedCol, 1.18);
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

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      {
        // Crisp 8K relief normal perturbation that fades smoothly at long range to prevent shimmering
        float camDist = length(vViewPosition);
        float bumpFade = 1.0 - smoothstep(48.0, 165.0, camDist);
        if (bumpFade > 0.01) {
          normal = perturbTerrainNormal(-vViewPosition, normal, tSplatHeight, 0.52 * bumpFade);
        }
      }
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
