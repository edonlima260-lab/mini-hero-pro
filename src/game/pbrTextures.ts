import * as THREE from 'three';
import { WeaponSkinFinish } from './types';

export interface PbrTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  metalnessMap: THREE.DataTexture;
}

export interface CharacterPbrBundle {
  skin: PbrTextureSet;
  cloth: PbrTextureSet;
  armor: PbrTextureSet;
  leather: PbrTextureSet;
  darkMetal: PbrTextureSet;
  steelMetal: PbrTextureSet;
  polymerKnurl: PbrTextureSet;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// Fast deterministic integer hash in [0, 1] with wrap-safe coordinates
function hash2i(ix: number, iy: number, size: number, seed = 1337): number {
  const x = ix & (size - 1);
  const y = iy & (size - 1);
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967295;
}

function hashTile(px: number, py: number, period: number, seed: number): number {
  const wx = ((px % period) + period) % period;
  const wy = ((py % period) + period) % period;
  let n = (wx * 374761393 + wy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoiseTile(x: number, y: number, period: number, seed = 1337): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hashTile(ix, iy, period, seed);
  const b = hashTile(ix + 1, iy, period, seed);
  const c = hashTile(ix, iy + 1, period, seed);
  const d = hashTile(ix + 1, iy + 1, period, seed);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}

const IS_MOBILE_PBR =
  typeof window !== 'undefined' &&
  (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''));

function configureTex(tex: THREE.DataTexture, srgb: boolean, rx: number, ry: number): THREE.DataTexture {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = IS_MOBILE_PBR ? 4 : 8;
  tex.needsUpdate = true;
  return tex;
}

// 3x3 Sobel filter converting seamless scalar heightfield [0..1] into tangent-space RGB normal map (Linear)
function heightToNormalDataTex(
  height: Float32Array,
  size: number,
  strength: number,
  rx: number,
  ry: number,
): THREE.DataTexture {
  const rgba = new Uint8Array(size * size * 4);
  const mask = size - 1;

  for (let y = 0; y < size; y++) {
    const ym1 = ((y - 1) & mask) * size;
    const y0 = (y & mask) * size;
    const yp1 = ((y + 1) & mask) * size;
    for (let x = 0; x < size; x++) {
      const xm1 = (x - 1) & mask;
      const x0 = x & mask;
      const xp1 = (x + 1) & mask;

      const tl = height[ym1 + xm1];
      const t = height[ym1 + x0];
      const tr = height[ym1 + xp1];
      const l = height[y0 + xm1];
      const r = height[y0 + xp1];
      const bl = height[yp1 + xm1];
      const b = height[yp1 + x0];
      const br = height[yp1 + xp1];

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      rgba[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      rgba[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      rgba[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      rgba[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  return configureTex(tex, false, rx, ry);
}

function grayscaleToLinearTex(gray01: Float32Array, size: number, rx: number, ry: number): THREE.DataTexture {
  const rgba = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const b = clampByte(gray01[i] * 255);
    const p = i * 4;
    rgba[p] = b;
    rgba[p + 1] = b;
    rgba[p + 2] = b;
    rgba[p + 3] = 255;
  }
  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  return configureTex(tex, false, rx, ry);
}

function rgbaToAlbedoTex(rgba: Uint8Array, size: number, rx: number, ry: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  return configureTex(tex, true, rx, ry);
}

// ============================================================================
// WEAPON 4-MAP PBR SYNTHESIS (Albedo + Sobel Normal + Roughness + Metalness)
// ============================================================================
const _weaponPbrCache = new Map<string, PbrTextureSet>();
const _weaponPbrLastUsed = new Map<string, number>();
const _pinnedWeaponPbrKeys = new Set<string>(['matte_3292490', 'chrome_10134706']);

export function getWeaponPbrCacheKey(finish: WeaponSkinFinish | undefined, baseHex: number): string {
  return `${finish || 'matte'}_${baseHex}`;
}

export function getWeaponPBRMaps(finish: WeaponSkinFinish | undefined, baseHex: number): PbrTextureSet {
  const fKey = finish || 'matte';
  const cacheKey = `${fKey}_${baseHex}`;
  const cached = _weaponPbrCache.get(cacheKey);
  if (cached) {
    _weaponPbrLastUsed.set(cacheKey, performance.now());
    return cached;
  }

  const S = 256;
  const total = S * S;
  const albedo = new Uint8Array(total * 4);
  const height = new Float32Array(total);
  const rough = new Float32Array(total);
  const metal = new Float32Array(total);

  const baseR = (baseHex >> 16) & 255;
  const baseG = (baseHex >> 8) & 255;
  const baseB = baseHex & 255;

  const isMulticam = baseHex === 0x706c4e;
  const camoPalette: [number, number, number][] = isMulticam
    ? [
        [111, 106, 75],
        [77, 82, 54],
        [155, 145, 108],
        [60, 52, 36],
        [134, 132, 92],
      ]
    : [
        [75, 94, 46],
        [47, 61, 29],
        [110, 126, 70],
        [74, 56, 34],
      ];

  for (let py = 0; py < S; py++) {
    const y = py;
    // Fine anisotropic CNC brushing & receiver lathe streaks (256px UE5 detail)
    const brushStreak = Math.sin(y * 1.45) * 0.42 + (hash2i(17, y, 256, 91) - 0.5) * 0.92;
    const microMill = Math.sin(y * 3.14159) * 0.18;
    for (let px = 0; px < S; px++) {
      const x = px;
      const idx = py * S + px;
      const p4 = idx * 4;

      const microGrain = hash2i(x, y, 256, 401);
      const nLow = valueNoiseTile(x * 0.03125, y * 0.03125, 8, 701);
      const nMid = valueNoiseTile(x * 0.0625, y * 0.0625, 16, 809);
      const nFine = valueNoiseTile(x * 0.125, y * 0.125, 32, 991);

      // Machined panel seams, recessed cooling vents, Picatinny rail grooves & Substance-style beveled edge wear
      const panelEdgeX = Math.min(x & 127, 128 - (x & 127));
      const panelEdgeY = Math.min(y & 127, 128 - (y & 127));
      const minBorder = Math.min(panelEdgeX, panelEdgeY);
      const isSeam = minBorder <= 1;
      const isBevelEdge = minBorder >= 2 && minBorder <= 4;
      // Cooling louver slots along top-left & bottom-right quadrants
      const inVentBand = (y >= 20 && y <= 34) || (y >= 148 && y <= 162);
      const isVentSlot = inVentBand && x >= 24 && x <= 232 && (x % 24) >= 4 && (x % 24) <= 13;
      // Knurled grip band along lower edge
      const inKnurlBand = y >= 216 && y <= 246 && x >= 16 && x <= 240;
      const knurlPat = inKnurlBand ? ((((x + y) & 7) < 4) !== (((x - y + 256) & 7) < 4) ? 1 : -1) : 0;
      // Corner hex-socket receiver fasteners
      const rxLoc = (x & 127) - 10;
      const ryLoc = (y & 127) - 10;
      const rxLoc2 = (x & 127) - 118;
      const ryLoc2 = (y & 127) - 118;
      const rivetDist = Math.min(
        Math.hypot(rxLoc, ryLoc),
        Math.hypot(rxLoc2, ryLoc),
        Math.hypot(rxLoc, ryLoc2),
        Math.hypot(rxLoc2, ryLoc2),
      );
      const isRivet = rivetDist < 3.4;

      // Edge wear noise mask (bare brushed steel wear concentrated on bevels + fine combat micro-scratches)
      const scratchMask =
        isBevelEdge && nMid > 0.38
          ? (nMid - 0.38) * 1.95
          : nFine > 0.86 && microGrain > 0.50
            ? 0.52
            : 0;

      let r = baseR;
      let g = baseG;
      let b = baseB;
      let h = 0.56 + microGrain * 0.04;
      let rg = 0.42;
      let mt = 0.55;

      if (fKey === 'matte') {
        // UE5 / CODM Parkerized MIL-SPEC Gunmetal & Anodized Aluminum Receiver
        const latheGroove = Math.sin(x * 0.55 + y * 0.1) * 2.2 + microMill * 3.5;
        const lumDelta = brushStreak * 8.5 + latheGroove + (nLow - 0.5) * 19 + (microGrain - 0.5) * 10 + knurlPat * 5.5;
        const boost = baseR < 60 && baseG < 60 && baseB < 60 ? 22 : 4;
        r = baseR + boost + lumDelta;
        g = baseG + boost + lumDelta + 2.0;
        b = baseB + boost + lumDelta + 5.2;
        h = 0.54 + brushStreak * 0.075 + latheGroove * 0.018 + (microGrain - 0.5) * 0.11 + knurlPat * 0.09;
        rg = (inKnurlBand ? 0.58 : 0.30) + (1 - nMid) * 0.17 + (nFine - 0.5) * 0.08;
        mt = baseG > baseR + 12 ? 0.22 + nLow * 0.12 : 0.72 + nLow * 0.20;
      } else if (fKey === 'wood') {
        // Rich oiled American walnut / hardwood furniture honoring baseHex tone + diamond handguard checkering
        const warp = nLow * 18 + nMid * 7;
        const ring = Math.sin((y + warp) * 0.34) * 0.5 + 0.5;
        const microStreak = valueNoiseTile(x * 0.03125, y * 0.25, 32, 353);
        const pore = microGrain > 0.86 && nFine < 0.45 ? 1 : 0;
        const inCheckering = (y >= 170 && y <= 230) && (x >= 24 && x <= 232);
        const ckU = ((x + y) & 7) / 8;
        const ckV = ((((x - y) & 7) + 8) % 8) / 8;
        const diamond = inCheckering ? Math.min(1 - Math.abs(ckU - 0.5) * 2, 1 - Math.abs(ckV - 0.5) * 2) : 0;
        const shade = (ring - 0.5) * 52 + (microStreak - 0.5) * 26 - pore * 36 + (inCheckering ? (diamond - 0.45) * 34 : 0);
        const wR = baseR > 60 ? baseR : 142;
        const wG = baseG > 30 ? baseG : 84;
        const wB = baseB > 15 ? baseB : 42;
        r = wR + shade;
        g = wG + shade * 0.62;
        b = wB + shade * 0.36;
        h = 0.56 + ring * 0.18 - pore * 0.28 + (inCheckering ? diamond * 0.36 - 0.15 : 0);
        rg = (inCheckering ? 0.64 - diamond * 0.18 : 0.36 + (1 - ring) * 0.18 + pore * 0.26);
        mt = 0.04;
      } else if (fKey === 'carbon') {
        // 3K diagonal 2x2 forged carbon fiber twill weave with clearcoat sheen
        const cellX = (x >> 2) & 3;
        const cellY = (y >> 2) & 3;
        const diag = (cellX + cellY) & 3;
        const isWarp = diag < 2;
        const subX = (x & 3) / 4;
        const subY = (y & 3) / 4;
        const crown = isWarp ? Math.sin(subY * Math.PI) : Math.sin(subX * Math.PI);
        const lum = isWarp ? 42 + crown * 34 : 24 + crown * 22;
        r = lum;
        g = lum + 4;
        b = lum + 11;
        if (baseR > 80 && (Math.abs(y - 64) < 3 || Math.abs(y - 192) < 3)) {
          r = r * 0.42 + baseR * 0.68;
          g = g * 0.42 + baseG * 0.68;
          b = b * 0.42 + baseB * 0.68;
          rg = 0.18;
          mt = 0.68;
        } else {
          rg = isWarp ? 0.18 + (1 - crown) * 0.12 : 0.34 + (1 - crown) * 0.14;
          mt = isWarp ? 0.44 : 0.24;
        }
        h = 0.48 + crown * 0.28 + (isWarp ? 0.06 : -0.04);
      } else if (fKey === 'camo') {
        const band = Math.floor((nLow * 3.8 + nMid * 1.8) % camoPalette.length);
        const col = camoPalette[band];
        const grain = (microGrain - 0.5) * 14 + (nFine - 0.5) * 12;
        r = col[0] + grain;
        g = col[1] + grain;
        b = col[2] + grain;
        h = 0.54 + (microGrain - 0.5) * 0.1 + (nFine - 0.5) * 0.06;
        rg = 0.62 + (nFine - 0.5) * 0.14;
        mt = 0.14;
      } else if (fKey === 'fde') {
        // Authentic SOCOM Flat Dark Earth (FDE) Cerakote with subtle metallic flake & knurling
        const tone = (nLow - 0.5) * 18 + (nFine - 0.5) * 11 + (microGrain - 0.5) * 8 + knurlPat * 5;
        const fR = baseR > 40 ? baseR : 186;
        const fG = baseG > 40 ? baseG : 158;
        const fB = baseB > 30 ? baseB : 114;
        r = fR + tone;
        g = fG + tone * 0.85;
        b = fB + tone * 0.72;
        h = 0.55 + (microGrain - 0.5) * 0.10 + knurlPat * 0.08;
        rg = 0.54 + (nMid - 0.5) * 0.14;
        mt = 0.24;
      } else if (fKey === 'codm_damascus') {
        // Iconic Call of Duty Mobile Damascus Completionist Camo (anodized royal blue + crimson red forged waves!)
        const wv =
          Math.sin(x * 0.055 + Math.sin(y * 0.038) * 3.4 + nLow * 3.2) +
          Math.cos(y * 0.048 - x * 0.022 + nMid * 2.1);
        const topo = 0.5 + 0.5 * Math.sin(wv * 4.4);
        const crimsonVein = Math.pow(Math.max(0, Math.sin(wv * 4.4 + 1.15)), 5.0);
        const cobalt = 0.5 + 0.5 * Math.cos(wv * 3.1 - 0.5);
        r = 18 + cobalt * 26 + crimsonVein * 228 + brushStreak * 6;
        g = 34 + cobalt * 66 + topo * 32 + crimsonVein * 24;
        b = 112 + cobalt * 138 + topo * 42 - crimsonVein * 40;
        h = 0.44 + topo * 0.36 + crimsonVein * 0.14;
        rg = 0.22 - topo * 0.10;
        mt = 0.92;
      } else if (fKey === 'dark_matter') {
        // Iconic Call of Duty Dark Matter Cosmic Nebula Camo (deep void obsidian + glowing violet-magenta galaxy veins + stars)
        const swirl =
          Math.sin(x * 0.042 + nLow * 6.5 + Math.cos(y * 0.036 + nMid * 4.0) * 2.4) * 0.5 + 0.5;
        const nebula = Math.pow(swirl, 1.85);
        const plasmaRidge = Math.pow(Math.max(0, 1 - Math.abs(swirl - 0.52) * 4.2), 2.2);
        const star = microGrain > 0.991 && nFine > 0.58 ? 1 : 0;
        r = 16 + nebula * 142 + plasmaRidge * 115 + star * 210;
        g = 8 + nebula * 24 + plasmaRidge * 72 + star * 195;
        b = 34 + nebula * 198 + plasmaRidge * 145 + star * 235;
        h = 0.52 + nebula * 0.22 + plasmaRidge * 0.18;
        rg = 0.18 + (1 - nebula) * 0.24;
        mt = 0.82 - plasmaRidge * 0.22;
      } else if (fKey === 'mythic_demon') {
        // CODM Mythic Kilo 141 Demonsong style: charred volcanic obsidian plates + glowing crimson hellfire fissures
        const cell = Math.sin(x * 0.075 + nLow * 5.8) * Math.cos(y * 0.068 + nMid * 4.8);
        const fissure = Math.pow(Math.max(0, 1 - Math.abs(cell) * 4.6), 2.1);
        const ash = nFine * 22 + brushStreak * 7;
        r = 22 + ash + fissure * 232;
        g = 16 + ash * 0.7 + Math.pow(fissure, 1.55) * 92;
        b = 20 + ash * 0.8 + Math.pow(fissure, 2.4) * 45;
        h = 0.62 - fissure * 0.36 + (nFine - 0.5) * 0.14;
        rg = 0.48 - fissure * 0.36;
        mt = 0.78 - fissure * 0.28;
      } else if (fKey === 'mythic_morningstar') {
        // CODM Mythic M13 Morningstar style: faceted stealth titanium + radiant solar gold/white-amber energy channels
        const triA = Math.abs(((x * 0.09 + y * 0.06 + nLow * 2.2) % 2) - 1);
        const triB = Math.abs(((x * 0.06 - y * 0.11 + nMid * 2.0) % 2) - 1);
        const ridge = Math.min(triA, triB);
        const solarSeam = ridge < 0.09 ? (0.09 - ridge) / 0.09 : 0;
        const plateShade = 32 + (triA * 0.6 + triB * 0.4) * 44 + brushStreak * 8;
        r = plateShade * 0.94 + solarSeam * 240;
        g = plateShade * 0.96 + solarSeam * 195;
        b = plateShade * 1.08 + solarSeam * 90;
        h = 0.56 + (triA - 0.5) * 0.24 - solarSeam * 0.26;
        rg = 0.24 + (1 - triA) * 0.16 - solarSeam * 0.14;
        mt = 0.92;
      } else if (fKey === 'mythic_cyber') {
        // CODM Mythic Switchblade / Spectre Cyber Legend: dark matte carbon + glowing cyan/magenta micro-circuit traces
        const gx = x & 31;
        const gy = y & 31;
        const isTrace =
          (gx === 6 && gy >= 4 && gy <= 26) ||
          (gy === 16 && gx >= 6 && gx <= 24) ||
          (Math.abs(gx - gy) <= 1 && gx >= 14 && gx <= 24);
        const isNode = Math.hypot(gx - 24, gy - 16) < 2.6 || Math.hypot(gx - 6, gy - 4) < 2.2;
        const altMag = ((x >> 5) + (y >> 5)) & 1;
        const baseLum = 22 + (nMid - 0.5) * 14 + brushStreak * 6;
        if (isTrace || isNode) {
          r = altMag ? 236 : 38;
          g = altMag ? 56 : 225;
          b = altMag ? 205 : 255;
          h = 0.34;
          rg = 0.12;
          mt = 0.94;
        } else {
          r = baseLum;
          g = baseLum + 5;
          b = baseLum + 14;
          h = 0.58 + (microGrain - 0.5) * 0.06;
          rg = 0.34 + (1 - nFine) * 0.12;
          mt = 0.72;
        }
      } else if (fKey === 'damascus' || fKey === 'vibranium') {
        const isGreen = (baseHex & 0x00ff00) > 0x003000 && baseR < 60;
        const wv =
          Math.sin(x * 0.045 + Math.sin(y * 0.0275) * 2.8 + nLow * 2.2) +
          Math.cos(y * 0.0375 - x * 0.015 + nMid * 1.4);
        const layer = 0.5 + 0.5 * Math.sin(wv * 3.2);
        const lum = 36 + layer * 80 + brushStreak * 6;
        if (isGreen) {
          r = lum * 0.78;
          g = lum * 1.12;
          b = lum * 0.82;
        } else {
          r = lum * 0.96 + 10;
          g = lum * 0.82;
          b = lum * 1.16 + 16;
        }
        h = 0.45 + layer * 0.35;
        rg = 0.36 - layer * 0.2;
        mt = 0.78 + layer * 0.2;
      } else if (fKey === 'uru') {
        const dimple = valueNoiseTile(x * 0.09, y * 0.09, 46, 512);
        const runeY = (y + 48) % 128;
        const zig = Math.abs(((x * 0.5) % 64) - 32) * 0.65;
        const isRune = Math.abs(runeY - (44 + zig)) < 3.4;
        const lum = 54 + dimple * 36 + (microGrain - 0.5) * 10;
        if (isRune) {
          r = 105;
          g = 195;
          b = 248;
          h = 0.3;
          rg = 0.2;
          mt = 0.86;
        } else {
          r = lum * 0.92;
          g = lum * 1.02;
          b = lum * 1.18;
          h = 0.5 + dimple * 0.28;
          rg = 0.42 - dimple * 0.16;
          mt = 0.9;
        }
      } else if (fKey === 'gold' || fKey === 'chrome') {
        const isGold = fKey === 'gold';
        const streak = brushStreak * 18 + (nLow - 0.5) * 16;
        if (isGold) {
          r = 232 + streak * 0.7;
          g = 182 + streak * 0.65;
          b = 52 + streak * 0.45;
        } else {
          const factor = 1 + streak / 210;
          r = (baseR > 90 ? baseR : 202) * factor;
          g = (baseG > 90 ? baseG : 210) * factor;
          b = (baseB > 90 ? baseB : 220) * factor;
        }
        h = 0.58 + brushStreak * 0.09 + (microGrain - 0.5) * 0.03;
        rg = 0.14 + Math.abs(brushStreak) * 0.07;
        mt = 0.97;
      } else if (fKey === 'fire') {
        // Volcanic obsidian & incandescent flowing magma veins
        const flow = Math.sin(x * 0.055 + nLow * 5.2 + Math.cos(y * 0.045) * 2.2) * 0.5 + 0.5;
        const crack = Math.pow(Math.max(0, 1 - Math.abs(flow - 0.5) * 3.6), 1.8);
        const ember = crack * (0.75 + nMid * 0.45);
        r = 32 + ember * 223 + nFine * 18;
        g = 14 + Math.pow(ember, 1.45) * 168 + nFine * 8;
        b = 10 + Math.pow(ember, 2.4) * 70;
        h = 0.58 - crack * 0.28 + (nFine - 0.5) * 0.14;
        rg = 0.54 - ember * 0.34;
        mt = 0.62 - ember * 0.3;
      } else if (fKey === 'ice') {
        // Glacial cryo-facets with crystalline frost fractures
        const facetA = Math.abs(((x * 0.16 + y * 0.11 + nLow * 6) % 2) - 1);
        const facetB = Math.abs(((x * 0.12 - y * 0.19 + nMid * 5) % 2) - 1);
        const crystal = Math.min(facetA, facetB);
        const frostVein = crystal < 0.16 ? (0.16 - crystal) / 0.16 : 0;
        const sheen = facetA * 0.55 + facetB * 0.45;
        r = baseR * (0.72 + sheen * 0.38) + frostVein * 135;
        g = baseG * (0.8 + sheen * 0.32) + frostVein * 145;
        b = Math.min(255, baseB * (0.86 + sheen * 0.28) + frostVein * 155);
        h = 0.46 + sheen * 0.34 + frostVein * 0.16;
        rg = 0.12 + (1 - sheen) * 0.16;
        mt = 0.72 + sheen * 0.22;
      } else if (fKey === 'diamond') {
        // CODM Completionist Studded Diamond & Gold Bezel Camo
        const gx = ((x + y) & 15) / 16;
        const gy = ((((x - y) & 15) + 16) % 16) / 16;
        const dx = Math.abs(gx - 0.5) * 2;
        const dy = Math.abs(gy - 0.5) * 2;
        const pyramid = 1 - Math.max(dx, dy);
        const isGoldBezel = Math.max(dx, dy) > 0.86;
        const edge = Math.abs(dx - dy) < 0.12 ? 1 : 0;
        const prism = Math.sin((x * 0.18 + y * 0.22) + nLow * 4.5) * 0.5 + 0.5;
        const glint = (pyramid > 0.72 ? 1 : 0) * (0.68 + microGrain * 0.32);
        if (isGoldBezel && baseHex === 0xfbbf24) {
          r = 228 + brushStreak * 12;
          g = 178 + brushStreak * 10;
          b = 54 + brushStreak * 6;
          h = 0.34;
          rg = 0.16;
          mt = 0.98;
        } else {
          r = 172 + pyramid * 62 + edge * 42 + glint * 55 + (prism - 0.5) * 34;
          g = 208 + pyramid * 40 + edge * 36 + glint * 45 + (0.5 - Math.abs(prism - 0.5)) * 28;
          b = 236 + pyramid * 18 + edge * 20 + glint * 20 + (1 - prism) * 22;
          h = 0.42 + pyramid * 0.50 + edge * 0.08;
          rg = 0.04 + (1 - pyramid) * 0.09;
          mt = 0.98;
        }
      } else if (fKey === 'dragon') {
        // Overlapping armored dragon scales with glowing energy channels between scales
        const row = y >> 4;
        const sx = ((x + (row & 1 ? 12 : 0)) % 24) / 24 - 0.5;
        const sy = (y & 15) / 16 - 0.5;
        const scaleDist = Math.hypot(sx * 1.15, sy * 1.05);
        const isScaleCore = scaleDist < 0.44;
        const isScaleRim = scaleDist >= 0.40 && scaleDist < 0.52;
        const dome = Math.max(0, 1 - scaleDist * 2.1);
        if (isScaleRim) {
          r = Math.min(255, baseR * 0.55 + 145);
          g = Math.min(255, baseG * 0.55 + 95);
          b = Math.min(255, baseB * 0.55 + 175);
          h = 0.32;
          rg = 0.18;
          mt = 0.92;
        } else if (isScaleCore) {
          const lum = 0.52 + dome * 0.68 + brushStreak * 0.06;
          r = baseR * lum + dome * 28;
          g = baseG * lum + dome * 20;
          b = baseB * lum + dome * 34;
          h = 0.48 + dome * 0.44;
          rg = 0.22 + (1 - dome) * 0.18;
          mt = 0.86;
        } else {
          r = baseR * 0.42;
          g = baseG * 0.42;
          b = baseB * 0.46;
          h = 0.36;
          rg = 0.48;
          mt = 0.65;
        }
      } else {
        // Anodized/Brushed Titanium, Ruby, Neon, Energy, Plasma
        const streak = brushStreak * 15 + (nLow - 0.5) * 14 + (microGrain - 0.5) * 6;
        r = baseR + streak;
        g = baseG + streak;
        b = baseB + streak;
        h = 0.56 + brushStreak * 0.08 + (microGrain - 0.5) * 0.04;
        rg = 0.22 + (1 - nMid) * 0.12;
        mt = 0.86;
      }

      // Apply CNC panel seams, vents, fasteners & Substance-style edge wear (except on wood stock)
      if (fKey !== 'wood') {
        if (isSeam || isVentSlot) {
          r *= 0.46;
          g *= 0.46;
          b *= 0.46;
          h -= 0.28;
          rg = Math.min(0.92, rg + 0.32);
          mt *= 0.65;
        } else if (isRivet) {
          const bevel = rivetDist < 1.8 ? 1.22 : 0.64;
          r = Math.min(255, r * bevel + 24);
          g = Math.min(255, g * bevel + 24);
          b = Math.min(255, b * bevel + 28);
          h += rivetDist < 2.2 ? 0.20 : -0.12;
          rg = 0.20;
          mt = 0.95;
        } else if (scratchMask > 0.02) {
          // Exposed bare steel wear on bevel edges & micro-scratches
          const w = clamp01(scratchMask);
          r = r * (1 - w * 0.56) + 186 * (w * 0.56);
          g = g * (1 - w * 0.56) + 194 * (w * 0.56);
          b = b * (1 - w * 0.56) + 206 * (w * 0.56);
          h += w * 0.08;
          rg = rg * (1 - w * 0.68) + 0.17 * (w * 0.68);
          mt = Math.max(mt, 0.76 + w * 0.22);
        }
      }

      albedo[p4] = clampByte(r);
      albedo[p4 + 1] = clampByte(g);
      albedo[p4 + 2] = clampByte(b);
      albedo[p4 + 3] = 255;
      height[idx] = clamp01(h);
      rough[idx] = clamp01(rg);
      metal[idx] = clamp01(mt);
    }
  }

  const bundle: PbrTextureSet = {
    map: rgbaToAlbedoTex(albedo, S, 2, 2),
    normalMap: heightToNormalDataTex(height, S, 2.4, 2, 2),
    roughnessMap: grayscaleToLinearTex(rough, S, 2, 2),
    metalnessMap: grayscaleToLinearTex(metal, S, 2, 2),
  };
  _weaponPbrCache.set(cacheKey, bundle);
  _weaponPbrLastUsed.set(cacheKey, performance.now());
  return bundle;
}

export function getWeaponPbrCacheSize(): number {
  return _weaponPbrCache.size;
}

function disposePbrSet(set: PbrTextureSet): void {
  set.map.dispose();
  set.normalMap.dispose();
  set.roughnessMap.dispose();
  set.metalnessMap.dispose();
}

/**
 * Safely evicts least-recently-used weapon skin PBR texture sets from GPU VRAM
 * when they are not referenced by any protected active skin.
 */
export function pruneUnusedWeaponPBRMaps(
  protectedKeys: ReadonlySet<string>,
  maxIdleMs = IS_MOBILE_PBR ? 30_000 : 45_000,
  maxCached = IS_MOBILE_PBR ? 12 : 22,
): number {
  const effectiveMax = IS_MOBILE_PBR ? Math.min(maxCached, 12) : maxCached;
  if (_weaponPbrCache.size <= effectiveMax) return 0;
  const now = performance.now();
  const candidates: Array<{ key: string; usedAt: number }> = [];
  for (const key of _weaponPbrCache.keys()) {
    if (_pinnedWeaponPbrKeys.has(key) || protectedKeys.has(key)) continue;
    const usedAt = _weaponPbrLastUsed.get(key) ?? 0;
    if (now - usedAt >= maxIdleMs) {
      candidates.push({ key, usedAt });
    }
  }
  candidates.sort((a, b) => a.usedAt - b.usedAt);
  let evicted = 0;
  for (const c of candidates) {
    if (_weaponPbrCache.size <= effectiveMax) break;
    const bundle = _weaponPbrCache.get(c.key);
    if (bundle) {
      disposePbrSet(bundle);
      _weaponPbrCache.delete(c.key);
      _weaponPbrLastUsed.delete(c.key);
      evicted++;
    }
  }
  return evicted;
}

export function disposeAllWeaponPBRMaps(): number {
  let count = 0;
  for (const [key, bundle] of _weaponPbrCache.entries()) {
    if (_pinnedWeaponPbrKeys.has(key)) continue;
    disposePbrSet(bundle);
    _weaponPbrCache.delete(key);
    _weaponPbrLastUsed.delete(key);
    count++;
  }
  return count;
}

// ============================================================================
// CHARACTER & ACCESSORY MULTI-MATERIAL PBR SETS (Skin, Cloth, Armor, Leather, Knurl)
// ============================================================================
let _charPbrBundle: CharacterPbrBundle | null = null;

function buildSkinPBR(): PbrTextureSet {
  const S = IS_MOBILE_PBR ? 128 : 256;
  const total = S * S;
  const albedo = new Uint8Array(total * 4);
  const height = new Float32Array(total);
  const rough = new Float32Array(total);
  const metal = new Float32Array(total);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = y * S + x;
      const p4 = idx * 4;
      const nWarm = valueNoiseTile(x * 0.03125, y * 0.03125, 8, 211);
      const nPore = valueNoiseTile(x * 0.125, y * 0.125, 32, 317);
      const micro = hash2i(x, y, S, 419);
      const poreDip = nPore < 0.30 && micro < 0.48 ? 0.18 : 0;

      const v = 244 + (nWarm - 0.5) * 18 - poreDip * 42;
      albedo[p4] = clampByte(v + 4);
      albedo[p4 + 1] = clampByte(v - 1);
      albedo[p4 + 2] = clampByte(v - 5);
      albedo[p4 + 3] = 255;

      height[idx] = clamp01(0.55 + (nPore - 0.5) * 0.18 - poreDip + (micro - 0.5) * 0.06);
      rough[idx] = clamp01(0.58 + (1 - nWarm) * 0.14 + poreDip * 0.28);
      metal[idx] = 0.0;
    }
  }
  return {
    map: rgbaToAlbedoTex(albedo, S, 4, 4),
    normalMap: heightToNormalDataTex(height, S, 1.65, 4, 4),
    roughnessMap: grayscaleToLinearTex(rough, S, 4, 4),
    metalnessMap: grayscaleToLinearTex(metal, S, 4, 4),
  };
}

function buildClothPBR(): PbrTextureSet {
  const S = IS_MOBILE_PBR ? 256 : 512;
  const total = S * S;
  const albedo = new Uint8Array(total * 4);
  const height = new Float32Array(total);
  const rough = new Float32Array(total);
  const metal = new Float32Array(total);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = y * S + x;
      const p4 = idx * 4;
      // Crisp 500D Cordura ripstop grid + woven warp/weft yarn texture + tailored double-stitching seams
      const ripstop = (x % 32 <= 1) || (y % 32 <= 1);
      const twill = (((x >> 1) + (y >> 1)) & 3) < 2;
      const microWeave = ((x ^ y) & 1) === 0 ? 4 : -4;
      const fold = Math.sin(x * 0.0245 + y * 0.0122 + valueNoiseTile(x * 0.015625, y * 0.015625, 8, 521) * 2.8);
      const stitchA = (x % 256 === 10 || x % 256 === 18) && ((y >> 2) & 1) === 0;
      const seamShadow = (x % 256 === 14) || (y % 256 === 14);
      const weaveBoost = (twill ? 10 : -8) + (ripstop ? 14 : 0) + (stitchA ? 20 : 0) + (seamShadow ? -26 : 0) + microWeave;
      const tone = 232 + weaveBoost + fold * 13 + (hash2i(x, y, S, 613) - 0.5) * 9;

      albedo[p4] = clampByte(tone);
      albedo[p4 + 1] = clampByte(tone + 1);
      albedo[p4 + 2] = clampByte(tone + 3);
      albedo[p4 + 3] = 255;

      height[idx] = clamp01(0.5 + (twill ? 0.13 : -0.1) + (ripstop ? 0.16 : 0) + (stitchA ? 0.2 : 0) + (seamShadow ? -0.24 : 0) + fold * 0.13);
      rough[idx] = clamp01(0.82 + (ripstop ? -0.05 : 0.05) + (twill ? -0.03 : 0.03));
      metal[idx] = 0.01;
    }
  }
  return {
    map: rgbaToAlbedoTex(albedo, S, 4, 4),
    normalMap: heightToNormalDataTex(height, S, 2.35, 4, 4),
    roughnessMap: grayscaleToLinearTex(rough, S, 4, 4),
    metalnessMap: grayscaleToLinearTex(metal, S, 4, 4),
  };
}

function buildArmorPBR(): PbrTextureSet {
  const S = IS_MOBILE_PBR ? 128 : 256;
  const total = S * S;
  const albedo = new Uint8Array(total * 4);
  const height = new Float32Array(total);
  const rough = new Float32Array(total);
  const metal = new Float32Array(total);

  for (let y = 0; y < S; y++) {
    const streak = Math.sin(y * 1.15) * 0.45 + (hash2i(11, y, S, 773) - 0.5);
    for (let x = 0; x < S; x++) {
      const idx = y * S + x;
      const p4 = idx * 4;
      const bX = Math.min(x % 128, 128 - (x % 128));
      const bY = Math.min(y % 128, 128 - (y % 128));
      const border = Math.min(bX, bY);
      const seam = border <= 1;
      const edge = border >= 2 && border <= 6;
      const nScuff = valueNoiseTile(x * 0.0625, y * 0.0625, 16, 881);
      const wear = edge && nScuff > 0.44 ? (nScuff - 0.44) * 1.65 : 0;

      let tone = 232 + streak * 16 + wear * 30;
      let h = 0.55 + streak * 0.08 + wear * 0.09;
      let rg = 0.24 + (1 - nScuff) * 0.14 - wear * 0.08;
      let mt = 0.84 + wear * 0.14;

      if (seam) {
        tone *= 0.54;
        h -= 0.26;
        rg = 0.66;
        mt = 0.5;
      }

      albedo[p4] = clampByte(tone);
      albedo[p4 + 1] = clampByte(tone + 2);
      albedo[p4 + 2] = clampByte(tone + 6);
      albedo[p4 + 3] = 255;

      height[idx] = clamp01(h);
      rough[idx] = clamp01(rg);
      metal[idx] = clamp01(mt);
    }
  }
  return {
    map: rgbaToAlbedoTex(albedo, S, 3, 3),
    normalMap: heightToNormalDataTex(height, S, 2.3, 3, 3),
    roughnessMap: grayscaleToLinearTex(rough, S, 3, 3),
    metalnessMap: grayscaleToLinearTex(metal, S, 3, 3),
  };
}

function buildLeatherPBR(): PbrTextureSet {
  const S = IS_MOBILE_PBR ? 128 : 256;
  const total = S * S;
  const albedo = new Uint8Array(total * 4);
  const height = new Float32Array(total);
  const rough = new Float32Array(total);
  const metal = new Float32Array(total);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = y * S + x;
      const p4 = idx * 4;
      const cell = valueNoiseTile(x * 0.125, y * 0.125, 32, 911);
      const crease = valueNoiseTile(x * 0.03125, y * 0.03125, 8, 929);
      const tone = 228 + (cell - 0.5) * 30 - (1 - crease) * 16;
      albedo[p4] = clampByte(tone);
      albedo[p4 + 1] = clampByte(tone);
      albedo[p4 + 2] = clampByte(tone);
      albedo[p4 + 3] = 255;

      height[idx] = clamp01(0.48 + cell * 0.36 - (1 - crease) * 0.15);
      rough[idx] = clamp01(0.45 + (1 - cell) * 0.19);
      metal[idx] = 0.04;
    }
  }
  return {
    map: rgbaToAlbedoTex(albedo, S, 4, 4),
    normalMap: heightToNormalDataTex(height, S, 2.0, 4, 4),
    roughnessMap: grayscaleToLinearTex(rough, S, 4, 4),
    metalnessMap: grayscaleToLinearTex(metal, S, 4, 4),
  };
}

function buildPolymerKnurlPBR(): PbrTextureSet {
  const S = IS_MOBILE_PBR ? 128 : 256;
  const total = S * S;
  const albedo = new Uint8Array(total * 4);
  const height = new Float32Array(total);
  const rough = new Float32Array(total);
  const metal = new Float32Array(total);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = y * S + x;
      const p4 = idx * 4;
      // Diamond-knurled tactical grip stippling
      const u = ((x + y) & 15) / 16;
      const v = ((((x - y) & 15) + 16) % 16) / 16;
      const pyramid = Math.min(1 - Math.abs(u - 0.5) * 2, 1 - Math.abs(v - 0.5) * 2);
      const tone = 30 + pyramid * 18 + (hash2i(x, y, S, 1021) - 0.5) * 6;
      albedo[p4] = clampByte(tone);
      albedo[p4 + 1] = clampByte(tone + 3);
      albedo[p4 + 2] = clampByte(tone + 7);
      albedo[p4 + 3] = 255;

      height[idx] = clamp01(0.3 + pyramid * 0.6);
      rough[idx] = clamp01(0.75 - pyramid * 0.15);
      metal[idx] = 0.08;
    }
  }
  return {
    map: rgbaToAlbedoTex(albedo, S, 4, 4),
    normalMap: heightToNormalDataTex(height, S, 2.6, 4, 4),
    roughnessMap: grayscaleToLinearTex(rough, S, 4, 4),
    metalnessMap: grayscaleToLinearTex(metal, S, 4, 4),
  };
}

export function getCharacterPBRBundle(): CharacterPbrBundle {
  if (_charPbrBundle) return _charPbrBundle;
  _charPbrBundle = {
    skin: buildSkinPBR(),
    cloth: buildClothPBR(),
    armor: buildArmorPBR(),
    leather: buildLeatherPBR(),
    darkMetal: getWeaponPBRMaps('matte', 0x323b4a),
    steelMetal: getWeaponPBRMaps('chrome', 0x9aa4b2),
    polymerKnurl: buildPolymerKnurlPBR(),
  };
  return _charPbrBundle;
}

export function isSharedCharacterPbrTexture(tex: THREE.Texture | null | undefined): boolean {
  if (!tex || !_charPbrBundle) return false;
  const sets = [
    _charPbrBundle.skin,
    _charPbrBundle.cloth,
    _charPbrBundle.armor,
    _charPbrBundle.leather,
    _charPbrBundle.darkMetal,
    _charPbrBundle.steelMetal,
    _charPbrBundle.polymerKnurl,
  ];
  for (const s of sets) {
    if (s.map === tex || s.normalMap === tex || s.roughnessMap === tex || s.metalnessMap === tex) {
      return true;
    }
  }
  return false;
}
