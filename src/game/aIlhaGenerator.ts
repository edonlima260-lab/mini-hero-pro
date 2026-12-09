/**
 * "A Ilha" — Complete Deterministic 3D Battle Royale Archipelago Generator (Seed 2026)
 *
 * Faithful, high-realism evolution of the 4-sector procedural island map:
 *   - Sector 0 (Parte 1): Cidade (Urban center, enterable houses, towers, hospital, favela)
 *   - Sector 1 (Parte 2): Floresta e Serra (Highland mountains, dense pine/broadleaf woods, cabins, mirante, favela)
 *   - Sector 2 (Parte 3): Porto Industrial (Enterable steel warehouses / galpões, shipping containers, cranes, refinery, favela)
 *   - Sector 3 (Parte 4): Ilha da Ponte (Southeast satellite island linked by the Grand Suspension Bridge, lighthouse, resort, beaches)
 *   - 6 Coastal Wooden Piers extending from golden beaches into the turquoise ocean
 *   - A* slope-aware road network + smoothed terrain building pads so every enterable house, warehouse & favela sits flush on the ground
 */

export type AIlhaSector = 0 | 1 | 2 | 3;

export interface AIlhaPoi {
  name: string;
  gx: number;
  gy: number;
  wx: number;
  wz: number;
  wy: number;
  radGrid: number;
  radWorld: number;
  kind: 'c' | 'v' | 'g' | 'p' | 'favela';
  sector: AIlhaSector;
  major: boolean;
}

export interface AIlhaPier {
  name: string;
  gx: number;
  gy: number;
  wx: number;
  wz: number;
  angle: number; // radians in XZ plane (cos = +x, sin = +z)
  length: number;
  deckY: number;
}

export interface AIlhaRoadNode {
  x: number;
  z: number;
  y: number;
  isBridge: boolean;
  isMainBridge: boolean;
}

export interface AIlhaRoadPath {
  nodes: AIlhaRoadNode[];
  isMain: boolean;
  width: number;
}

export interface AIlhaSuspensionBridge {
  nodes: AIlhaRoadNode[];
  startIdx: number;
  endIdx: number;
  rampLen: number;
  deckY: number;
  pylon1Idx: number;
  pylon2Idx: number;
  width: number;
}

export interface AIlhaBuildLot {
  x: number;
  z: number;
  y: number;
  kind: 'house' | 'tower' | 'warehouse' | 'hangar' | 'container' | 'hospital' | 'lighthouse' | 'silo' | 'crane';
  sector: AIlhaSector;
  rotY: number;
  w: number;
  d: number;
  h: number;
  colorHex: number;
  twoStory?: boolean;
}

export interface AIlhaFavelaSite {
  name: string;
  x: number;
  z: number;
  y: number;
  sector: AIlhaSector;
  spread: number;
}

export interface AIlhaMilitaryBase {
  name: string;
  x: number;
  z: number;
  y: number;
  w: number;
  d: number;
  helipads: [number, number][];
}

export interface AIlhaMapData {
  seed: number;
  gridN: number;
  worldSpan: number;
  halfSpan: number;
  waterLevel: number;
  /** Raw heightfield (meters) indexed [gy * gridN + gx] */
  heightGrid: Float32Array;
  /** Normalized height [0..1] indexed [gy * gridN + gx] */
  rawNormH: Float32Array;
  /** Moisture [0..1] indexed [gy * gridN + gx] */
  moistureGrid: Float32Array;
  /** Road occupancy mask (1 = road) */
  roadMask: Uint8Array;
  /** Building occupancy mask (1 = building) */
  buildMask: Uint8Array;
  pois: AIlhaPoi[];
  piers: AIlhaPier[];
  roads: AIlhaRoadPath[];
  mainBridge: AIlhaSuspensionBridge | null;
  lots: AIlhaBuildLot[];
  favelas: AIlhaFavelaSite[];
  helipads: [number, number][];
  militaryBase: AIlhaMilitaryBase | null;
  militaryBases: AIlhaMilitaryBase[];
  sectorCenters: { name: string; x: number; z: number; y: number }[];
  groundHeight: (x: number, z: number) => number;
  getMoisture: (x: number, z: number) => number;
  getSectorAt: (x: number, z: number) => AIlhaSector;
  isOnRoadMask: (x: number, z: number) => boolean;
  isDryLand: (x: number, z: number, minHeight?: number) => boolean;
}

function makeMulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeValueNoise(seed: number): (x: number, y: number, octaves: number) => number {
  const r = makeMulberry32(seed);
  const P = new Uint8Array(512);
  for (let i = 0; i < 256; i++) P[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const tmp = P[i];
    P[i] = P[j];
    P[j] = tmp;
  }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];

  const g = (x: number, y: number) => P[(P[x & 255] + y) & 255] / 255;
  const sm = (t: number) => t * t * (3 - 2 * t);
  const vn = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = sm(x - xi);
    const yf = sm(y - yi);
    const a = g(xi, yi);
    const b = g(xi + 1, yi);
    const c = g(xi, yi + 1);
    const d = g(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
  return (x: number, y: number, octaves: number) => {
    let v = 0;
    let amp = 0.5;
    let freq = 1;
    let sum = 0;
    for (let i = 0; i < octaves; i++) {
      v += vn(x * freq, y * freq) * amp;
      sum += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return v / sum;
  };
}

let _cachedAIlha: AIlhaMapData | null = null;

/**
 * Generates (and caches) the complete deterministic "A Ilha" map layout,
 * heightfield, A* roads, grand suspension bridge, 6 piers, 3 favelas,
 * industrial port warehouses/containers/cranes, urban city & satellite island.
 */
export function getAIlhaMapData(seed = 2026): AIlhaMapData {
  if (_cachedAIlha && _cachedAIlha.seed === seed) {
    return _cachedAIlha;
  }

  // Grid resolution 256x256 gives ~5.4m per cell over 1380m span -> fast A* + crisp coastlines
  const N = 256;
  const WORLD_SPAN = 1380;
  const HALF_SPAN = WORLD_SPAN * 0.5;
  const CELL_WORLD = WORLD_SPAN / N;
  const WATER_LEVEL = -0.18;
  const SCALE_384 = 384 / N; // Preserve exact seed=2026 spatial noise frequencies from 384-grid original

  const r = makeMulberry32(seed);
  const nz = makeValueNoise(seed);
  const nm = makeValueNoise(seed + 7);

  // Satellite 4th island ("Parte 4 · Ilha da Ponte") in Southeast corner — exact proportional coords of (330/384, 330/384, R=46/384)
  const C4x = (330 / 384) * N;
  const C4y = (330 / 384) * N;
  const R4 = (46 / 384) * N;

  const sectorOfGrid = (gx: number, gy: number): AIlhaSector => {
    if (Math.hypot(gx - C4x, gy - C4y) < R4 * 1.15) return 3;
    const raw = Math.floor(((Math.atan2(gy - N * 0.5, gx - N * 0.5) + Math.PI) / (2 * Math.PI)) * 3) % 3;
    return (raw < 0 ? raw + 3 : raw) as AIlhaSector;
  };

  const gridToWorld = (g: number) => (g / (N - 1) - 0.5) * WORLD_SPAN;
  const worldToGrid = (w: number) => (w / WORLD_SPAN + 0.5) * (N - 1);

  const rawNormH = new Float32Array(N * N);
  const moistureGrid = new Float32Array(N * N);
  const heightGrid = new Float32Array(N * N);

  // Playable Battle Royale height mapping:
  //   h < 0.30 -> ocean floor down to -4.4m (smooth swimming transition)
  //   0.30..0.34 -> golden coastal sandy beach (0.0m -> 1.1m)
  //   0.34..0.72 -> rolling playable lowlands & foothills (1.1m -> 17.5m)
  //   0.72..1.00 -> dramatic Serra Alta rocky mountain ridges (17.5m -> 31m)
  const normToMeters = (h: number): number => {
    if (h < 0.30) {
      const depth = (0.30 - h) / 0.30;
      return -0.22 - Math.pow(depth, 0.85) * 4.4;
    }
    const land = h - 0.30;
    if (land < 0.04) {
      return (land / 0.04) * 1.15;
    }
    if (land < 0.42) {
      const t = (land - 0.04) / 0.38;
      return 1.15 + Math.pow(t, 1.12) * 16.5;
    }
    const peak = (land - 0.42) / 0.32;
    return 17.65 + Math.min(1.15, peak) * 14.0;
  };

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = (x / N - 0.5) * 2;
      const dy = (y / N - 0.5) * 2;
      const d = Math.sqrt(dx * dx + dy * dy);
      const sx = x * SCALE_384;
      const sy = y * SCALE_384;
      const an0 = ((Math.atan2(y - N * 0.5, x - N * 0.5) + Math.PI) / (2 * Math.PI)) * 3;
      const w1 = Math.max(0, 1 - Math.abs(an0 - 1.5) / 1.1);
      const dist4 = Math.hypot(x - C4x, y - C4y);
      const s4 = Math.max(0, 1 - dist4 / R4);
      const straitT = (dist4 - R4 * 1.08) / (R4 * 0.28);
      const straitCut = Math.exp(-straitT * straitT) * 0.36;
      const hVal = nz(sx / 90, sy / 90, 5) * 1.15 - Math.pow(d, 2.2) * 0.95 + 0.18 + w1 * 0.1 + s4 * s4 * (3 - 2 * s4) - straitCut;
      const mVal = Math.min(1, nm(sx / 60 + 20, sy / 60 + 20, 4) + w1 * 0.25);
      const idx = y * N + x;
      rawNormH[idx] = hVal;
      moistureGrid[idx] = mVal;
      heightGrid[idx] = normToMeters(hVal);
    }
  }

  // Cell-level protection mask so later pads/roads NEVER corrupt earlier favelas, airbases, or house floors
  const lockedPadMask = new Uint8Array(N * N);

  // Smooth circular terrain pad flattener so favelas & landmarks sit 100% flush with zero floating/buried edges
  const flattenPad = (
    wx: number,
    wz: number,
    flatRadiusWorld: number,
    skirtWorld: number,
    targetY?: number,
    lockCore = true,
    respectLock = true,
  ): number => {
    const cgx = worldToGrid(wx);
    const cgy = worldToGrid(wz);
    const ix0 = Math.max(0, Math.min(N - 1, Math.round(cgx)));
    const iy0 = Math.max(0, Math.min(N - 1, Math.round(cgy)));
    const totalR = flatRadiusWorld + skirtWorld;
    const rCells = Math.ceil(totalR / CELL_WORLD) + 1;
    const minX = Math.max(1, ix0 - rCells);
    const maxX = Math.min(N - 2, ix0 + rCells);
    const minY = Math.max(1, iy0 - rCells);
    const maxY = Math.min(N - 2, iy0 + rCells);

    let padY = targetY !== undefined ? targetY : heightGrid[iy0 * N + ix0];
    if (targetY === undefined) {
      let sum = 0;
      let cnt = 0;
      for (let gy = minY; gy <= maxY; gy++) {
        const dz = gridToWorld(gy) - wz;
        for (let gx = minX; gx <= maxX; gx++) {
          const dist = Math.hypot(gridToWorld(gx) - wx, dz);
          if (dist <= flatRadiusWorld) {
            sum += heightGrid[gy * N + gx];
            cnt++;
          }
        }
      }
      padY = Math.max(1.15, cnt > 0 ? sum / cnt : heightGrid[iy0 * N + ix0]);
    }

    for (let gy = minY; gy <= maxY; gy++) {
      const py = gridToWorld(gy);
      const dz = py - wz;
      for (let gx = minX; gx <= maxX; gx++) {
        const px = gridToWorld(gx);
        const dist = Math.hypot(px - wx, dz);
        if (dist >= totalR) continue;
        const idx = gy * N + gx;
        if (respectLock && lockedPadMask[idx]) continue;
        if (rawNormH[idx] < 0.305 && dist > flatRadiusWorld * 0.85) continue;
        if (dist <= flatRadiusWorld) {
          heightGrid[idx] = padY;
          if (lockCore) lockedPadMask[idx] = 1;
        } else {
          const t = (dist - flatRadiusWorld) / Math.max(0.01, skirtWorld);
          const blend = t * t * (3 - 2 * t);
          heightGrid[idx] = padY * (1 - blend) + heightGrid[idx] * blend;
        }
      }
    }
    return padY;
  };

  // Smooth rectangular terrain pad flattener for airbases, houses, towers, hangars & warehouses
  const flattenRectPad = (
    wx: number,
    wz: number,
    halfW: number,
    halfD: number,
    skirtWorld: number,
    targetY?: number,
    lockCore = true,
    respectLock = true,
  ): number => {
    const cgx = worldToGrid(wx);
    const cgy = worldToGrid(wz);
    const ix0 = Math.max(0, Math.min(N - 1, Math.round(cgx)));
    const iy0 = Math.max(0, Math.min(N - 1, Math.round(cgy)));
    const rxCells = Math.ceil((halfW + skirtWorld) / CELL_WORLD) + 1;
    const rzCells = Math.ceil((halfD + skirtWorld) / CELL_WORLD) + 1;
    const minX = Math.max(1, ix0 - rxCells);
    const maxX = Math.min(N - 2, ix0 + rxCells);
    const minY = Math.max(1, iy0 - rzCells);
    const maxY = Math.min(N - 2, iy0 + rzCells);

    let padY = targetY !== undefined ? targetY : heightGrid[iy0 * N + ix0];
    if (targetY === undefined) {
      let sum = 0;
      let cnt = 0;
      for (let gy = minY; gy <= maxY; gy++) {
        const adz = Math.abs(gridToWorld(gy) - wz);
        if (adz > halfD) continue;
        for (let gx = minX; gx <= maxX; gx++) {
          if (Math.abs(gridToWorld(gx) - wx) <= halfW) {
            sum += heightGrid[gy * N + gx];
            cnt++;
          }
        }
      }
      padY = Math.max(1.15, cnt > 0 ? sum / cnt : heightGrid[iy0 * N + ix0]);
    }

    for (let gy = minY; gy <= maxY; gy++) {
      const oy = Math.max(0, Math.abs(gridToWorld(gy) - wz) - halfD);
      for (let gx = minX; gx <= maxX; gx++) {
        const ox = Math.max(0, Math.abs(gridToWorld(gx) - wx) - halfW);
        const outDist = Math.hypot(ox, oy);
        if (outDist >= skirtWorld) continue;
        const idx = gy * N + gx;
        if (respectLock && lockedPadMask[idx]) continue;
        if (rawNormH[idx] < 0.305 && outDist > 1.0) continue;
        if (outDist <= 0.001) {
          heightGrid[idx] = padY;
          if (lockCore) lockedPadMask[idx] = 1;
        } else {
          const t = outDist / Math.max(0.01, skirtWorld);
          const blend = t * t * (3 - 2 * t);
          heightGrid[idx] = padY * (1 - blend) + heightGrid[idx] * blend;
        }
      }
    }
    return padY;
  };

  // Bilinear smooth height sampler for buttery-smooth walking, driving & building grounding
  const sampleGridBilinear = (grid: Float32Array, wx: number, wz: number, fallback: number): number => {
    const gx = worldToGrid(wx);
    const gy = worldToGrid(wz);
    if (gx < 0 || gy < 0 || gx >= N - 1 || gy >= N - 1) return fallback;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const row0 = y0 * N + x0;
    const row1 = row0 + N;
    const a = grid[row0];
    const b = grid[row0 + 1];
    const c = grid[row1];
    const d = grid[row1 + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };

  const groundHeight = (x: number, z: number): number => sampleGridBilinear(heightGrid, x, z, -4.2);
  const getMoisture = (x: number, z: number): number => sampleGridBilinear(moistureGrid, x, z, 0.35);
  const getSectorAt = (x: number, z: number): AIlhaSector => {
    const gx = Math.max(0, Math.min(N - 1, worldToGrid(x)));
    const gy = Math.max(0, Math.min(N - 1, worldToGrid(z)));
    return sectorOfGrid(gx, gy);
  };

  // =========================================================================
  // 1. DISCOVER NAMED POIs ACROSS ALL 4 SECTORS (Matching Mapa_3D_8545fddb)
  // =========================================================================
  const SECTOR_NAMES: Record<AIlhaSector, string[]> = {
    0: [
      'Centro',
      'Bairro Alto',
      'Praça Nova',
      'Hospital Central',
      'Distrito Sul',
      'Vila Cinzenta',
      'Av. Principal',
      'Mercado Central',
      'Estação Norte',
    ],
    1: [
      'Serra Alta',
      'Mata Fechada',
      'Vale Verde',
      'Lagoa Azul',
      'Cabana do Lenhador',
      'Mirante da Serra',
      'Forte Pedra',
      'Fazenda Ouro',
      'Aldeia do Sul',
    ],
    2: [
      'Porto Salgado',
      'Estaleiro Norte',
      'Galpões Leste',
      'Refinaria',
      'Depósito Central',
      'Terminal Cargas',
      'Doca 3',
      'Cais Velho',
      'Usina Porto',
    ],
    3: ['Ilha da Ponte', 'Farol Coral', 'Resort Coral', 'Praia Dourada', 'Vila Marinha'],
  };
  const sectorNameCounts = [0, 0, 0, 0];
  const pois: AIlhaPoi[] = [];

  // Main island POIs (18 well-spaced districts across Sectors 0, 1, 2)
  const targetMainPois = 18;
  let tries = 0;
  while (pois.length < targetMainPois && tries < 10000) {
    tries++;
    const gx = 16 + r() * (N - 32);
    const gy = 16 + r() * (N - 32);
    const h = rawNormH[(gy | 0) * N + (gx | 0)];
    if (h < 0.36 || h > 0.62) continue;
    const sec = sectorOfGrid(gx, gy);
    if (sec === 3) continue; // Sector 3 POIs placed specifically on Ilha da Ponte below
    const minDistGrid = N * 0.105;
    if (pois.some((q) => Math.hypot(q.gx - gx, q.gy - gy) < minDistGrid)) continue;
    const radGrid = sec === 0 ? 11 + r() * 5 : sec === 2 ? 10 + r() * 5 : 8 + r() * 4;
    const wx = gridToWorld(gx);
    const wz = gridToWorld(gy);
    const name = SECTOR_NAMES[sec][sectorNameCounts[sec]++ % SECTOR_NAMES[sec].length];
    pois.push({
      name,
      gx,
      gy,
      wx,
      wz,
      wy: groundHeight(wx, wz),
      radGrid,
      radWorld: radGrid * CELL_WORLD,
      kind: sec === 0 ? 'c' : sec === 2 ? 'g' : 'v',
      sector: sec,
      major: sectorNameCounts[sec] <= 4,
    });
  }

  // Sector 3 POIs on "Parte 4 · Ilha da Ponte" (3 distinct spots: Bridge Landing / Resort / Farol)
  let s3Count = 0;
  tries = 0;
  while (s3Count < 3 && tries < 5000) {
    tries++;
    const gx = C4x + (r() - 0.5) * R4 * 1.25;
    const gy = C4y + (r() - 0.5) * R4 * 1.25;
    if (gx < 6 || gy < 6 || gx >= N - 6 || gy >= N - 6) continue;
    const h = rawNormH[(gy | 0) * N + (gx | 0)];
    if (h < 0.36 || h > 0.68) continue;
    if (pois.some((q) => Math.hypot(q.gx - gx, q.gy - gy) < 11)) continue;
    const wx = gridToWorld(gx);
    const wz = gridToWorld(gy);
    const name = SECTOR_NAMES[3][sectorNameCounts[3]++ % SECTOR_NAMES[3].length];
    pois.push({
      name,
      gx,
      gy,
      wx,
      wz,
      wy: groundHeight(wx, wz),
      radGrid: 7.5,
      radWorld: 7.5 * CELL_WORLD,
      kind: 'v',
      sector: 3,
      major: s3Count < 2,
    });
    s3Count++;
  }

  // =========================================================================
  // 2. DISCOVER 6 COASTAL WOODEN PIERS ("Pier 1" .. "Pier 6")
  // =========================================================================
  const piers: AIlhaPier[] = [];
  tries = 0;
  while (piers.length < 6 && tries < 35000) {
    tries++;
    const qx = 12 + r() * (N - 24);
    const qy = 12 + r() * (N - 24);
    const hq = rawNormH[(qy | 0) * N + (qx | 0)];
    if (hq < 0.312 || hq > 0.355) continue;
    // Test 8 angles to find clearest direction straight into deep ocean
    let bestAngle = -1;
    let bestDeep = 1;
    for (let ai = 0; ai < 8; ai++) {
      const an = (ai / 8) * Math.PI * 2 + r() * 0.25;
      const ex = qx + Math.cos(an) * 7.5;
      const ey = qy + Math.sin(an) * 7.5;
      const midx = qx + Math.cos(an) * 3.5;
      const midy = qy + Math.sin(an) * 3.5;
      if (ex < 3 || ey < 3 || ex >= N - 3 || ey >= N - 3) continue;
      const hEnd = rawNormH[(ey | 0) * N + (ex | 0)];
      const hMid = rawNormH[(midy | 0) * N + (midx | 0)];
      if (hEnd < 0.265 && hMid < 0.295 && hEnd < bestDeep) {
        bestDeep = hEnd;
        bestAngle = an;
      }
    }
    if (bestAngle < 0) continue;
    if (piers.some((p) => Math.hypot(p.gx - qx, p.gy - qy) < 34)) continue;
    const wx = gridToWorld(qx);
    const wz = gridToWorld(qy);
    const pierName = `Pier ${piers.length + 1}`;
    piers.push({
      name: pierName,
      gx: qx,
      gy: qy,
      wx,
      wz,
      angle: bestAngle,
      length: 40,
      deckY: 1.05,
    });
    // Also register inland approach POI behind each pier so roads connect directly to the piers!
    const ix = Math.max(8, Math.min(N - 8, qx - Math.cos(bestAngle) * 4.5));
    const iy = Math.max(8, Math.min(N - 8, qy - Math.sin(bestAngle) * 4.5));
    const pwx = gridToWorld(ix);
    const pwz = gridToWorld(iy);
    pois.push({
      name: pierName,
      gx: ix,
      gy: iy,
      wx: pwx,
      wz: pwz,
      wy: groundHeight(pwx, pwz),
      radGrid: 5.5,
      radWorld: 5.5 * CELL_WORLD,
      kind: 'p',
      sector: sectorOfGrid(ix, iy),
      major: false,
    });
  }

  // =========================================================================
  // 3. SELECT 3 AUTHENTIC BRAZILIAN FAVELA HILLSIDE SITES (Sectors 0, 1, 2)
  // =========================================================================
  const favelas: AIlhaFavelaSite[] = [];
  const favelaNames: Record<number, string> = {
    0: 'Favela do Bairro Alto',
    1: 'Favela da Serra',
    2: 'Favela do Porto',
  };
  for (const targetSec of [0, 1, 2] as AIlhaSector[]) {
    let bestSite: { gx: number; gy: number; score: number } | null = null;
    for (let attempt = 0; attempt < 2500; attempt++) {
      const gx = 20 + r() * (N - 40);
      const gy = 20 + r() * (N - 40);
      if (sectorOfGrid(gx, gy) !== targetSec) continue;
      const h = rawNormH[(gy | 0) * N + (gx | 0)];
      if (h < 0.42 || h > 0.64) continue;
      // Clear of existing POIs & piers
      if (pois.some((p) => Math.hypot(p.gx - gx, p.gy - gy) < 16)) continue;
      if (favelas.some((f) => Math.hypot(worldToGrid(f.x) - gx, worldToGrid(f.z) - gy) < 30)) continue;
      // Ensure full favela plateau is on solid dry land (prevents coastal cliff drops!)
      let dryOk = true;
      for (const [ox, oy] of [[-7, -7], [7, -7], [-7, 7], [7, 7], [0, -8], [0, 8], [-8, 0], [8, 0]]) {
        const nx0 = (gx + ox) | 0;
        const ny0 = (gy + oy) | 0;
        if (nx0 < 3 || ny0 < 3 || nx0 >= N - 3 || ny0 >= N - 3 || rawNormH[ny0 * N + nx0] < 0.345) {
          dryOk = false;
          break;
        }
      }
      if (!dryOk) continue;
      // Prefer scenic elevated hillsides
      const score = h;
      if (!bestSite || score > bestSite.score) {
        bestSite = { gx, gy, score };
      }
    }
    if (!bestSite) {
      for (let attempt = 0; attempt < 2000; attempt++) {
        const gx = 20 + r() * (N - 40);
        const gy = 20 + r() * (N - 40);
        if (sectorOfGrid(gx, gy) !== targetSec) continue;
        const h = rawNormH[(gy | 0) * N + (gx | 0)];
        if (h < 0.37 || h > 0.72) continue;
        if (pois.some((p) => Math.hypot(p.gx - gx, p.gy - gy) < 11)) continue;
        if (!bestSite || h > bestSite.score) bestSite = { gx, gy, score: h };
      }
    }
    if (bestSite) {
      const fx = gridToWorld(bestSite.gx);
      const fz = gridToWorld(bestSite.gy);
      const fy = flattenRectPad(fx, fz, 46, 46, 26, undefined, true, true);
      const name = favelaNames[targetSec];
      favelas.push({
        name,
        x: fx,
        z: fz,
        y: fy,
        sector: targetSec,
        spread: 4,
      });
      pois.push({
        name,
        gx: bestSite.gx,
        gy: bestSite.gy,
        wx: fx,
        wz: fz,
        wy: fy,
        radGrid: 10.5,
        radWorld: 10.5 * CELL_WORLD,
        kind: 'favela',
        sector: targetSec,
        major: true,
      });
    }
  }

  // =========================================================================
  // 3B. SELECT TWO DEDICATED MILITARY AIR BASES ("Base Aérea Militar" & "Base Aérea do Norte")
  // =========================================================================
  const militaryBases: AIlhaMilitaryBase[] = [];
  const airBaseNames = ['Base Aérea Militar', 'Base Aérea do Norte'];
  for (let bIdx = 0; bIdx < 2; bIdx++) {
    let bestBase: { gx: number; gy: number; score: number } | null = null;
    const minPoiGap = bIdx === 0 ? 18 : 15;
    for (let attempt = 0; attempt < 3000; attempt++) {
      const gx = 28 + r() * (N - 56);
      const gy = 28 + r() * (N - 56);
      const sec = sectorOfGrid(gx, gy);
      if (sec === 3) continue;
      const h = rawNormH[(gy | 0) * N + (gx | 0)];
      if (h < 0.365 || h > 0.58) continue;
      if (pois.some((p) => Math.hypot(p.gx - gx, p.gy - gy) < minPoiGap)) continue;
      if (militaryBases.some((mb) => Math.hypot(worldToGrid(mb.x) - gx, worldToGrid(mb.z) - gy) < 38)) continue;
      let dryOk = true;
      for (const [ox, oy] of [[-9, -6], [9, -6], [-9, 6], [9, 6], [0, -7], [0, 7]]) {
        const nh = rawNormH[((gy + oy) | 0) * N + ((gx + ox) | 0)];
        if (nh < 0.342) {
          dryOk = false;
          break;
        }
      }
      if (!dryOk) continue;
      const score = 1.0 - Math.abs(h - 0.44);
      if (!bestBase || score > bestBase.score) {
        bestBase = { gx, gy, score };
      }
    }
    if (!bestBase) {
      for (let attempt = 0; attempt < 2500; attempt++) {
        const gx = 24 + r() * (N - 48);
        const gy = 24 + r() * (N - 48);
        if (sectorOfGrid(gx, gy) === 3) continue;
        const h = rawNormH[(gy | 0) * N + (gx | 0)];
        if (h < 0.35 || h > 0.64) continue;
        if (pois.some((p) => Math.hypot(p.gx - gx, p.gy - gy) < 12)) continue;
        if (militaryBases.some((mb) => Math.hypot(worldToGrid(mb.x) - gx, worldToGrid(mb.z) - gy) < 28)) continue;
        const score = 1.0 - Math.abs(h - 0.44);
        if (!bestBase || score > bestBase.score) bestBase = { gx, gy, score };
      }
    }
    if (bestBase) {
      const bx = gridToWorld(bestBase.gx);
      const bz = gridToWorld(bestBase.gy);
      const bw = bIdx === 0 ? 116 : 104;
      const bd = bIdx === 0 ? 80 : 72;
      const by = flattenRectPad(bx, bz, bw * 0.5 + 14, bd * 0.5 + 14, 24, undefined, true, true);
      const baseName = airBaseNames[bIdx];
      militaryBases.push({
        name: baseName,
        x: bx,
        z: bz,
        y: by,
        w: bw,
        d: bd,
        helipads: [
          [bx - 22, bz - 12],
          [bx + 18, bz - 14],
        ],
      });
      pois.push({
        name: baseName,
        gx: bestBase.gx,
        gy: bestBase.gy,
        wx: bx,
        wz: bz,
        wy: by,
        radGrid: 12,
        radWorld: 12 * CELL_WORLD,
        kind: 'g',
        sector: sectorOfGrid(bestBase.gx, bestBase.gy),
        major: true,
      });
    }
  }
  const militaryBase: AIlhaMilitaryBase | null = militaryBases[0] ?? null;

  // =========================================================================
  // 3C. ADD 3 CHARMING NAMED RESIDENTIAL VILLAGES ("Vilas" with Cozy Clustered Houses)
  // =========================================================================
  const extraVilaSpecs: { name: string; sector: AIlhaSector }[] = [
    { name: 'Vila da Praia', sector: 0 },
    { name: 'Vila das Flores', sector: 1 },
    { name: 'Vila do Morro', sector: 2 },
  ];
  for (const vila of extraVilaSpecs) {
    let bestVila: { gx: number; gy: number; score: number } | null = null;
    for (let attempt = 0; attempt < 1800; attempt++) {
      const gx = 16 + r() * (N - 32);
      const gy = 16 + r() * (N - 32);
      if (sectorOfGrid(gx, gy) !== vila.sector) continue;
      const h = rawNormH[(gy | 0) * N + (gx | 0)];
      if (h < 0.355 || h > 0.60) continue;
      if (pois.some((p) => Math.hypot(p.gx - gx, p.gy - gy) < 13.5)) continue;
      const score = 1.0 - Math.abs(h - 0.43);
      if (!bestVila || score > bestVila.score) bestVila = { gx, gy, score };
    }
    if (bestVila) {
      const vx = gridToWorld(bestVila.gx);
      const vz = gridToWorld(bestVila.gy);
      pois.push({
        name: vila.name,
        gx: bestVila.gx,
        gy: bestVila.gy,
        wx: vx,
        wz: vz,
        wy: groundHeight(vx, vz),
        radGrid: 9.0,
        radWorld: 9.0 * CELL_WORLD,
        kind: 'v',
        sector: vila.sector,
        major: true,
      });
    }
  }

  // Gently terrace major non-pier POIs WITHOUT overwriting locked favelas or airbases
  const airBaseNameSet = new Set(airBaseNames);
  for (const p of pois) {
    if (p.kind === 'favela' || p.kind === 'p' || airBaseNameSet.has(p.name)) continue;
    const flatR = p.kind === 'c' ? 42 : p.kind === 'g' ? 40 : 30;
    p.wy = flattenPad(p.wx, p.wz, flatR, 22, undefined, false, true);
  }
  // Gently level coastal pier entrance ramps
  for (const pier of piers) {
    flattenPad(pier.wx, pier.wz, 7.5, 10, 0.78, false, true);
  }

  // =========================================================================
  // 4. A* SLOPE-AWARE ROAD NETWORK + GRAND SUSPENSION BRIDGE TO ILHA DA PONTE
  // =========================================================================
  const roadPairs: { a: number; b: number; main: boolean }[] = [];
  if (pois.length > 1) {
    // Prim's MST so EVERY single district, favela, pier & island is road-connected
    const inTree = [0];
    const remaining: number[] = [];
    for (let i = 1; i < pois.length; i++) remaining.push(i);
    while (remaining.length > 0) {
      let best: { a: number; b: number; d: number } | null = null;
      for (const a of inTree) {
        for (const b of remaining) {
          const dd = Math.hypot(pois[a].gx - pois[b].gx, pois[a].gy - pois[b].gy);
          if (!best || dd < best.d) best = { a, b, d: dd };
        }
      }
      if (!best) break;
      roadPairs.push({ a: best.a, b: best.b, main: false });
      inTree.push(best.b);
      remaining.splice(remaining.indexOf(best.b), 1);
    }
    // Add 5 scenic loop shortcuts across the main island
    for (let i = 0; i < 5; i++) {
      const ea = Math.floor(r() * pois.length);
      const eb = Math.floor(r() * pois.length);
      if (ea !== eb && pois[ea].sector !== 3 && pois[eb].sector !== 3) {
        roadPairs.push({ a: ea, b: eb, main: false });
      }
    }
    // Ensure a dedicated MAIN HIGHWAY & GRAND SUSPENSION BRIDGE link to Sector 3 (Ilha da Ponte)!
    const idxS3 = pois.findIndex((p) => p.sector === 3);
    if (idxS3 >= 0) {
      let nearestMain = -1;
      let bestD = 1e9;
      pois.forEach((p, idx) => {
        if (p.sector !== 3 && p.kind !== 'p') {
          const dd = Math.hypot(p.gx - pois[idxS3].gx, p.gy - pois[idxS3].gy);
          if (dd < bestD) {
            bestD = dd;
            nearestMain = idx;
          }
        }
      });
      if (nearestMain >= 0) {
        roadPairs.unshift({ a: nearestMain, b: idxS3, main: true });
      }
    }
  }

  const roadMask = new Uint8Array(N * N);
  const roadCoreMask = new Uint8Array(N * N);
  const buildMask = new Uint8Array(N * N);

  // Reusable A* buffers
  const GArr = new Float32Array(N * N);
  const PrevArr = new Int32Array(N * N);

  const runAStar = (sx: number, sy: number, tx: number, ty: number): [number, number][] => {
    GArr.fill(1e9);
    PrevArr.fill(-1);
    const S = sy * N + sx;
    const T = ty * N + tx;
    const heapF: number[] = [];
    const heapK: number[] = [];
    const push = (k: number, f: number) => {
      heapF.push(f);
      heapK.push(k);
      let i = heapF.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= heapF[i]) break;
        const tf = heapF[p];
        heapF[p] = heapF[i];
        heapF[i] = tf;
        const tk = heapK[p];
        heapK[p] = heapK[i];
        heapK[i] = tk;
        i = p;
      }
    };
    const pop = (): number => {
      const top = heapK[0];
      const lastF = heapF.pop()!;
      const lastK = heapK.pop()!;
      if (heapF.length > 0) {
        heapF[0] = lastF;
        heapK[0] = lastK;
        let i = 0;
        const len = heapF.length;
        for (;;) {
          const l = (i << 1) + 1;
          let m = i;
          if (l < len && heapF[l] < heapF[m]) m = l;
          if (l + 1 < len && heapF[l + 1] < heapF[m]) m = l + 1;
          if (m === i) break;
          const tf = heapF[m];
          heapF[m] = heapF[i];
          heapF[i] = tf;
          const tk = heapK[m];
          heapK[m] = heapK[i];
          heapK[i] = tk;
          i = m;
        }
      }
      return top;
    };

    GArr[S] = 0;
    push(S, 0);
    while (heapF.length > 0) {
      const cur = pop();
      if (cur === T) break;
      const cx0 = cur % N;
      const cy0 = (cur / N) | 0;
      const h0 = rawNormH[cur];
      for (let dy0 = -1; dy0 <= 1; dy0++) {
        for (let dx0 = -1; dx0 <= 1; dx0++) {
          if (!dx0 && !dy0) continue;
          const nx0 = cx0 + dx0;
          const ny0 = cy0 + dy0;
          if (nx0 < 1 || ny0 < 1 || nx0 >= N - 1 || ny0 >= N - 1) continue;
          const nk = ny0 * N + nx0;
          const h1 = rawNormH[nk];
          let cost = dx0 && dy0 ? 1.414 : 1.0;
          cost *= 1 + Math.abs(h1 - h0) * 240;
          if (h1 < 0.308) cost *= 13;
          else if (h1 > 0.68) cost *= 5.5;
          else if (h1 < 0.34) cost *= 1.45;
          if (roadCoreMask[nk]) cost *= 0.36;
          const ng = GArr[cur] + cost;
          if (ng < GArr[nk]) {
            GArr[nk] = ng;
            PrevArr[nk] = cur;
            push(nk, ng + Math.hypot(nx0 - tx, ny0 - ty));
          }
        }
      }
    }
    const path: [number, number][] = [];
    if (PrevArr[T] < 0 && S !== T) return path;
    let k = T;
    while (k >= 0) {
      path.push([k % N, (k / N) | 0]);
      k = PrevArr[k];
    }
    return path.reverse();
  };

  const roads: AIlhaRoadPath[] = [];
  let mainBridge: AIlhaSuspensionBridge | null = null;

  for (const rp of roadPairs) {
    const A = pois[rp.a];
    const B = pois[rp.b];
    const rawPath = runAStar(Math.round(A.gx), Math.round(A.gy), Math.round(B.gx), Math.round(B.gy));
    if (rawPath.length < 4) continue;

    // 10 iterations of Laplacian path smoothing turn 8-way A* grid paths into silky-smooth GTA/UE5 highway curves
    const pts: [number, number][] = rawPath.map(([x, y]) => [x, y]);
    const L = pts.length;
    for (let it = 0; it < 10; it++) {
      for (let i = 1; i < L - 1; i++) {
        pts[i] = [
          (pts[i - 1][0] + 2 * pts[i][0] + pts[i + 1][0]) * 0.25,
          (pts[i - 1][1] + 2 * pts[i][1] + pts[i + 1][1]) * 0.25,
        ];
      }
    }

    const isWater: boolean[] = new Array(L).fill(false);
    const isMainBr: boolean[] = new Array(L).fill(false);
    const groundYs: number[] = new Array(L).fill(0);
    const finalYs: number[] = new Array(L).fill(0);

    for (let i = 0; i < L; i++) {
      const gx = Math.max(1, Math.min(N - 2, Math.round(pts[i][0])));
      const gy = Math.max(1, Math.min(N - 2, Math.round(pts[i][1])));
      const wx = gridToWorld(pts[i][0]);
      const wz = gridToWorld(pts[i][1]);
      const gh = groundHeight(wx, wz);
      isWater[i] = rawNormH[gy * N + gx] < 0.308 || gh < WATER_LEVEL + 0.12;
      groundYs[i] = Math.max(gh, 0.25) + 0.08;
      finalYs[i] = groundYs[i];
      for (let u = -2; u <= 2; u++) {
        for (let v = -2; v <= 2; v++) {
          if (u * u + v * v <= 6) {
            const mx = gx + u;
            const my = gy + v;
            if (mx >= 0 && my >= 0 && mx < N && my < N) roadMask[my * N + mx] = 1;
          }
        }
      }
      roadCoreMask[gy * N + gx] = 1;
    }

    // Elevate water crossings into bridges — and upgrade the main strait to Ilha da Ponte into the Grand Suspension Bridge!
    for (let i = 0; i < L; i++) {
      if (!isWater[i]) continue;
      const a2 = i;
      while (i < L && isWater[i]) i++;
      const b2 = i - 1;
      const spanLen = b2 - a2 + 1;
      const isBig = rp.main && spanLen >= 3;
      const leftY = a2 > 0 ? groundYs[a2 - 1] : 1.2;
      const rightY = b2 + 1 < L ? groundYs[b2 + 1] : 1.2;
      const deckY = isBig ? Math.max(leftY, rightY, 9.2) : Math.max(leftY, rightY, 1.45);
      const rampLen = isBig ? 10 : 3;

      // Smooth climbable entrance & exit ramps on both shores
      for (let j = 1; j <= rampLen; j++) {
        const idxL = a2 - j;
        if (idxL >= 0) {
          const baseL = groundYs[Math.max(0, a2 - rampLen)];
          const t = 1 - j / rampLen;
          const rampY = baseL + (deckY - baseL) * t;
          if (rampY > finalYs[idxL]) {
            finalYs[idxL] = rampY;
            isWater[idxL] = true;
            if (isBig) isMainBr[idxL] = true;
          }
        }
        const idxR = b2 + j;
        if (idxR < L) {
          const baseR = groundYs[Math.min(L - 1, b2 + rampLen)];
          const t = 1 - j / rampLen;
          const rampY = baseR + (deckY - baseR) * t;
          if (rampY > finalYs[idxR]) {
            finalYs[idxR] = rampY;
            isWater[idxR] = true;
            if (isBig) isMainBr[idxR] = true;
          }
        }
      }
      for (let k = a2; k <= b2; k++) {
        finalYs[k] = deckY;
        if (isBig) isMainBr[k] = true;
      }

      if (isBig && (!mainBridge || spanLen > mainBridge.endIdx - mainBridge.startIdx)) {
        const nodesFull: AIlhaRoadNode[] = pts.map(([gx, gy], idx) => ({
          x: gridToWorld(gx),
          z: gridToWorld(gy),
          y: finalYs[idx],
          isBridge: isWater[idx],
          isMainBridge: isMainBr[idx],
        }));
        const p1 = Math.max(1, a2 + Math.round((b2 - a2) * 0.22));
        const p2 = Math.min(L - 2, a2 + Math.round((b2 - a2) * 0.78));
        mainBridge = {
          nodes: nodesFull,
          startIdx: Math.max(0, a2 - rampLen),
          endIdx: Math.min(L - 1, b2 + rampLen),
          rampLen,
          deckY,
          pylon1Idx: p1,
          pylon2Idx: p2,
          width: 10.6,
        };
      }
    }

    // Keep every node along curves and terrain undulations so asphalt ribbons follow hills with sub-decimeter accuracy
    const roadNodes: AIlhaRoadNode[] = [];
    for (let i = 0; i < L; i++) {
      roadNodes.push({
        x: gridToWorld(pts[i][0]),
        z: gridToWorld(pts[i][1]),
        y: finalYs[i],
        isBridge: isWater[i],
        isMainBridge: isMainBr[i],
      });
    }
    roads.push({
      nodes: roadNodes,
      isMain: rp.main,
      width: rp.main ? 10.2 : 8.4,
    });
  }

  // =========================================================================
  // 5. PLACE ARCHITECTURAL BUILDING LOTS (Houses, Towers, Galpões, Containers, Cranes, Hospital, Lighthouse)
  // =========================================================================
  const lots: AIlhaBuildLot[] = [];
  const CONTAINER_COLORS = [0xb91c1c, 0x1d4ed8, 0xd97706, 0x15803d, 0x475569];
  const HOUSE_COLORS = [0xe8d5b7, 0xd9a5a0, 0xb8c4d6, 0xc5d6b0, 0xf2c97d, 0xe0c9a6, 0xd6cfc4];

  const markLotMask = (gx: number, gy: number, rCells: number): boolean => {
    const cx = Math.round(gx);
    const cy = Math.round(gy);
    for (let dy = -rCells; dy <= rCells; dy++) {
      for (let dx = -rCells; dx <= rCells; dx++) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 3 || ny < 3 || nx >= N - 3 || ny >= N - 3) return false;
        const idx = ny * N + nx;
        if (roadMask[idx] || buildMask[idx] || lockedPadMask[idx] || rawNormH[idx] < 0.342) return false;
      }
    }
    for (let dy = -rCells; dy <= rCells; dy++) {
      for (let dx = -rCells; dx <= rCells; dx++) {
        buildMask[(cy + dy) * N + (cx + dx)] = 1;
      }
    }
    return true;
  };

  // Reserve favela & military base footprints so generic lots don't overlap them
  for (const fav of favelas) {
    const fgx = Math.round(worldToGrid(fav.x));
    const fgy = Math.round(worldToGrid(fav.z));
    for (let dy = -11; dy <= 11; dy++) {
      for (let dx = -11; dx <= 11; dx++) {
        const nx = fgx + dx;
        const ny = fgy + dy;
        if (nx >= 0 && ny >= 0 && nx < N && ny < N) buildMask[ny * N + nx] = 1;
      }
    }
  }
  for (const mb of militaryBases) {
    const bgx = Math.round(worldToGrid(mb.x));
    const bgy = Math.round(worldToGrid(mb.z));
    for (let dy = -11; dy <= 11; dy++) {
      for (let dx = -14; dx <= 14; dx++) {
        const nx = bgx + dx;
        const ny = bgy + dy;
        if (nx >= 0 && ny >= 0 && nx < N && ny < N) buildMask[ny * N + nx] = 1;
      }
    }
  }

  let placedHospital = false;
  let placedLighthouse = false;
  const helipads: [number, number][] = [];
  for (const mb of militaryBases) {
    for (const hp of mb.helipads) helipads.push(hp);
  }

  const findRingLot = (cx: number, cy: number, rCells: number, minRad: number, maxRad: number): [number, number] | null => {
    for (let rad = minRad; rad <= maxRad; rad += 1.5) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const gx = cx + Math.cos(ang) * rad;
        const gy = cy + Math.sin(ang) * rad;
        if (markLotMask(gx, gy, rCells)) return [gx, gy];
      }
    }
    return null;
  };

  for (const p of pois) {
    if (p.kind === 'favela' || airBaseNameSet.has(p.name)) continue;

    // Special landmark: Hospital Central in Sector 0 (guaranteed ring placement clear of roads!)
    if (p.sector === 0 && !placedHospital && (p.name.includes('Hospital') || p.name === 'Centro')) {
      const spot = findRingLot(p.gx, p.gy, 4, 5.5, 16);
      if (spot) {
        const hx = gridToWorld(spot[0]);
        const hz = gridToWorld(spot[1]);
        lots.push({
          x: hx,
          z: hz,
          y: flattenRectPad(hx, hz, 22, 16, 12, undefined, true, true),
          kind: 'hospital',
          sector: 0,
          rotY: 0,
          w: 34,
          d: 20,
          h: 13.6,
          colorHex: 0xf1f5f9,
        });
        placedHospital = true;
      }
    }

    // Special landmark: Iconic Coastal Lighthouse (Farol) on Sector 3 (Ilha da Ponte)!
    if (p.sector === 3 && !placedLighthouse) {
      const spot = findRingLot(p.gx, p.gy, 3, 4.0, 14);
      if (spot) {
        const lx = gridToWorld(spot[0]);
        const lz = gridToWorld(spot[1]);
        lots.push({
          x: lx,
          z: lz,
          y: flattenPad(lx, lz, 12, 10, undefined, true, true),
          kind: 'lighthouse',
          sector: 3,
          rotY: 0,
          w: 10,
          d: 10,
          h: 32,
          colorHex: 0xfef2f2,
        });
        placedLighthouse = true;
      }
    }

    // Additional Helipad spots (Cidade, Porto & Ilha da Ponte)
    if (helipads.length < 4 && (p.sector === 0 || p.sector === 2 || p.sector === 3)) {
      const spot = findRingLot(p.gx, p.gy, 3, 5.0, 12);
      if (spot) {
        const hwx = gridToWorld(spot[0]);
        const hwz = gridToWorld(spot[1]);
        flattenPad(hwx, hwz, 13, 10, undefined, true, true);
        helipads.push([hwx, hwz]);
      }
    }

    // Populate well-spaced, zero-overlap sector structures around EVERY POI (City, Port, Forest Villages, Vilas & Piers)
    const attempts = p.kind === 'c' ? 76 : p.kind === 'g' ? 58 : p.kind === 'p' ? 32 : 56;
    const maxLots = p.kind === 'c' ? 14 : p.kind === 'g' ? 12 : p.kind === 'p' ? 5 : 10;
    let builtHere = 0;
    let builtHangarsHere = 0;

    for (let a = 0; a < attempts && builtHere < maxLots; a++) {
      const ang = r() * Math.PI * 2;
      const dist = (0.28 + Math.sqrt(r()) * 0.72) * p.radGrid;
      const bx = p.gx + Math.cos(ang) * dist;
      const by = p.gy + Math.sin(ang) * dist;
      if (bx < 9 || by < 9 || bx >= N - 9 || by >= N - 9) continue;

      if (p.kind === 'g') {
        // SECTOR 2: PORTO INDUSTRIAL — 2027 Enterable Aviation/Cargo Hangars, Warehouses, Containers, Cranes & Silos!
        const roll = r();
        if (builtHangarsHere < 1 && roll < 0.45) {
          if (!markLotMask(bx, by, 4)) continue;
          const wx = gridToWorld(bx);
          const wz = gridToWorld(by);
          const wy = flattenRectPad(wx, wz, 19, 16, 11, undefined, true, true);
          lots.push({
            x: wx,
            z: wz,
            y: wy,
            kind: 'hangar',
            sector: 2,
            rotY: 0,
            w: 28,
            d: 22,
            h: 10.2,
            colorHex: 0x334155,
          });
          builtHangarsHere++;
          builtHere++;
        } else if (roll < 0.34) {
          if (!markLotMask(bx, by, 3)) continue;
          const wx = gridToWorld(bx);
          const wz = gridToWorld(by);
          const ww = 22 + ((r() * 4) | 0);
          const wy = flattenRectPad(wx, wz, ww * 0.5 + 5.0, 12.0, 10, undefined, true, true);
          lots.push({
            x: wx,
            z: wz,
            y: wy,
            kind: 'warehouse',
            sector: 2,
            rotY: 0,
            w: ww,
            d: 14,
            h: 7.4,
            colorHex: [0x334155, 0x1e3a5f, 0x3f3f46, 0x451a03][builtHere % 4],
          });
          builtHere++;
        } else if (roll < 0.50) {
          // Enterable 2-story Port Administration / Dockside House
          if (!markLotMask(bx, by, 3)) continue;
          const wx = gridToWorld(bx);
          const wz = gridToWorld(by);
          const wy = flattenRectPad(wx, wz, 11.5, 11.0, 9.5, undefined, true, true);
          lots.push({
            x: wx,
            z: wz,
            y: wy,
            kind: 'house',
            sector: 2,
            rotY: 0,
            w: 14,
            d: 12,
            h: 7.6,
            colorHex: HOUSE_COLORS[Math.floor(r() * HOUSE_COLORS.length)],
            twoStory: true,
          });
          builtHere++;
        } else if (roll < 0.80) {
          if (!markLotMask(bx, by, 2)) continue;
          const wx = gridToWorld(bx);
          const wz = gridToWorld(by);
          const rotY = Math.floor(r() * 4) * (Math.PI * 0.5);
          const wy = flattenRectPad(wx, wz, 7.2, 7.2, 7.5, undefined, true, true);
          lots.push({
            x: wx,
            z: wz,
            y: wy,
            kind: 'container',
            sector: 2,
            rotY,
            w: 3.1,
            d: 8.6,
            h: 3.1,
            colorHex: CONTAINER_COLORS[Math.floor(r() * CONTAINER_COLORS.length)],
          });
          builtHere++;
        } else if (roll < 0.91) {
          if (!markLotMask(bx, by, 2)) continue;
          const wx = gridToWorld(bx);
          const wz = gridToWorld(by);
          const wy = flattenRectPad(wx, wz, 8.0, 8.0, 8.0, undefined, true, true);
          lots.push({
            x: wx,
            z: wz,
            y: wy,
            kind: 'crane',
            sector: 2,
            rotY: r() * Math.PI * 2,
            w: 8,
            d: 8,
            h: 22,
            colorHex: 0xeab308,
          });
          builtHere++;
        } else {
          if (!markLotMask(bx, by, 2)) continue;
          const wx = gridToWorld(bx);
          const wz = gridToWorld(by);
          const wy = flattenPad(wx, wz, 8.0, 8.0, undefined, true, true);
          lots.push({
            x: wx,
            z: wz,
            y: wy,
            kind: 'silo',
            sector: 2,
            rotY: 0,
            w: 7.2,
            d: 7.2,
            h: 11.5,
            colorHex: 0xdbeafe,
          });
          builtHere++;
        }
      } else if (p.kind === 'c') {
        // SECTOR 0: CIDADE — Multi-story Urban Towers + Enterable 2-Story Houses (zero overlap!)
        const isTower = builtHere < 2 && dist < p.radGrid * 0.56;
        if (!markLotMask(bx, by, 3)) continue;
        const wx = gridToWorld(bx);
        const wz = gridToWorld(by);
        const wy = flattenRectPad(wx, wz, isTower ? 12.2 : 11.5, isTower ? 11.8 : 11.0, 9.5, undefined, true, true);
        if (isTower) {
          lots.push({
            x: wx,
            z: wz,
            y: wy,
            kind: 'tower',
            sector: 0,
            rotY: 0,
            w: 15,
            d: 14,
            h: 16 + Math.floor(r() * 3) * 4,
            colorHex: [0xcbd5e1, 0x94a3b8, 0xd6d3d1, 0xb8c4d6][Math.floor(r() * 4)],
          });
        } else {
          lots.push({
            x: wx,
            z: wz,
            y: wy,
            kind: 'house',
            sector: 0,
            rotY: 0,
            w: 14,
            d: 12,
            h: 7.6,
            colorHex: HOUSE_COLORS[Math.floor(r() * HOUSE_COLORS.length)],
            twoStory: true,
          });
        }
        builtHere++;
      } else {
        // SECTOR 1 (Floresta/Serra), SECTOR 3 (Ilha da Ponte Resort), & Pier Coastal Villages — Rich 2-Story Enterable Houses!
        const isPierWarehouse = p.kind === 'p' && builtHere === 0 && p.name === 'Pier 2';
        if (!markLotMask(bx, by, 3)) continue;
        const wx = gridToWorld(bx);
        const wz = gridToWorld(by);
        const wy = flattenRectPad(
          wx,
          wz,
          isPierWarehouse ? 14.5 : 11.5,
          isPierWarehouse ? 11.5 : 11.0,
          9.5,
          undefined,
          true,
          true,
        );
        lots.push({
          x: wx,
          z: wz,
          y: wy,
          kind: isPierWarehouse ? 'warehouse' : 'house',
          sector: p.sector,
          rotY: 0,
          w: isPierWarehouse ? 20 : 14,
          d: isPierWarehouse ? 13 : 12,
          h: isPierWarehouse ? 7.0 : 7.6,
          colorHex: isPierWarehouse ? 0x1e3a5f : HOUSE_COLORS[Math.floor(r() * HOUSE_COLORS.length)],
          twoStory: p.sector === 3 || p.kind === 'p' || r() < 0.82,
        });
        builtHere++;
      }
    }
  }

  // =========================================================================
  // 5B. FINAL NON-DESTRUCTIVE ROADBED GRADING & HEIGHT RE-SYNC PASS
  //     Grades smooth asphalt corridors across unlocked cells, then re-syncs
  //     ALL road nodes, lots, favelas, airbases & POIs to exact groundHeight!
  // =========================================================================
  for (const rd of roads) {
    const nodes = rd.nodes;
    const flatHalf = rd.width * 0.5 + 3.4;
    const skirtW = 6.2;
    // Sample current terrain along non-bridge nodes & softly smooth longitudinal bumps (5 passes for zero ripples)
    const targetYs = nodes.map((nd) =>
      nd.isBridge ? nd.y : Math.max(WATER_LEVEL + 0.36, groundHeight(nd.x, nd.z)),
    );
    for (let pass = 0; pass < 5; pass++) {
      for (let i = 1; i < nodes.length - 1; i++) {
        if (nodes[i].isBridge || nodes[i - 1].isBridge || nodes[i + 1].isBridge) continue;
        targetYs[i] = targetYs[i - 1] * 0.25 + targetYs[i] * 0.50 + targetYs[i + 1] * 0.25;
      }
    }
    // Grade roadbed cross-sections smoothly on unlocked cells only (never disturbs house/favela/airbase pads!)
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      if (nd.isBridge) continue;
      flattenPad(nd.x, nd.z, flatHalf, skirtW, targetYs[i], false, true);
    }
  }

  // Deterministic Final Height Sync: EVERY building, favela, airbase, POI & non-bridge road node matches final terrain!
  for (const fav of favelas) {
    fav.y = groundHeight(fav.x, fav.z);
  }
  for (const mb of militaryBases) {
    mb.y = groundHeight(mb.x, mb.z);
  }
  for (const lot of lots) {
    lot.y = groundHeight(lot.x, lot.z);
  }
  for (const p of pois) {
    p.wy = groundHeight(p.wx, p.wz);
  }
  for (const rd of roads) {
    const nodes = rd.nodes;
    for (let i = 0; i < nodes.length; i++) {
      if (!nodes[i].isBridge) {
        const gh = groundHeight(nodes[i].x, nodes[i].z);
        if (gh < WATER_LEVEL + 0.22) {
          // Promote coastal dip node to low causeway bridge so road never sinks into water or floats above ground
          nodes[i].isBridge = true;
          nodes[i].y = WATER_LEVEL + 0.55;
        } else {
          nodes[i].y = gh + 0.08;
        }
      }
    }
    // Smoothly connect the first/last ramp node of any bridge to the adjacent final shore elevation
    for (let i = 1; i < nodes.length - 1; i++) {
      if (nodes[i].isBridge && !nodes[i - 1].isBridge) {
        nodes[i].y = Math.max(nodes[i].y, nodes[i - 1].y);
      } else if (nodes[i].isBridge && !nodes[i + 1].isBridge) {
        nodes[i].y = Math.max(nodes[i].y, nodes[i + 1].y);
      }
    }
  }
  if (mainBridge) {
    for (let i = 0; i < mainBridge.nodes.length; i++) {
      if (!mainBridge.nodes[i].isBridge) {
        mainBridge.nodes[i].y = Math.max(groundHeight(mainBridge.nodes[i].x, mainBridge.nodes[i].z), WATER_LEVEL + 0.32) + 0.08;
      }
    }
  }

  // Sector macro labels (exact 4 parts from Mapa_3D_8545fddb.html)
  const sectorLabelNames = [
    'PARTE 1 · CIDADE',
    'PARTE 2 · FLORESTA E SERRA',
    'PARTE 3 · PORTO INDUSTRIAL',
    'PARTE 4 · ILHA DA PONTE',
  ];
  const sectorCenters = sectorLabelNames.map((name, s) => {
    const mid = -Math.PI + (s + 0.5) * ((2 * Math.PI) / 3);
    const gx = s === 3 ? C4x : N * 0.5 + Math.cos(mid) * N * 0.27;
    const gy = s === 3 ? C4y : N * 0.5 + Math.sin(mid) * N * 0.27;
    const x = gridToWorld(gx);
    const z = gridToWorld(gy);
    return { name, x, z, y: groundHeight(x, z) };
  });

  const isOnRoadMask = (x: number, z: number): boolean => {
    const gx = Math.round(worldToGrid(x));
    const gy = Math.round(worldToGrid(z));
    if (gx < 0 || gy < 0 || gx >= N || gy >= N) return false;
    return roadMask[gy * N + gx] === 1;
  };

  const isDryLand = (x: number, z: number, minHeight = 0.45): boolean => {
    return groundHeight(x, z) >= minHeight;
  };

  _cachedAIlha = {
    seed,
    gridN: N,
    worldSpan: WORLD_SPAN,
    halfSpan: HALF_SPAN,
    waterLevel: WATER_LEVEL,
    heightGrid,
    rawNormH,
    moistureGrid,
    roadMask,
    buildMask,
    pois,
    piers,
    roads,
    mainBridge,
    lots,
    favelas,
    helipads,
    militaryBase,
    militaryBases,
    sectorCenters,
    groundHeight,
    getMoisture,
    getSectorAt,
    isOnRoadMask,
    isDryLand,
  };

  return _cachedAIlha;
}
