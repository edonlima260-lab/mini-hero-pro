import * as THREE from 'three';

export type HeroMaterialArchetype =
  | 'human_suit'
  | 'human_tactical'
  | 'human_scifi'
  | 'wolf_fur'
  | 'cyber_armor'
  | 'mech_metal'
  | 'hazmat_suit';

export interface BakedUnityCharacterMaps {
  albedoMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  metalnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
  emissiveMap: THREE.DataTexture | null;
  archetype: HeroMaterialArchetype;
  resolution: number;
}

export function resolveHeroArchetype(url: string): HeroMaterialArchetype {
  if (url.includes('agente_terno')) return 'human_suit';
  if (url.includes('jenny_') || url.includes('agente_urbana')) return 'human_tactical';
  if (url.includes('swat_bope') || url.includes('sniper_ghillie') || url.includes('piloto_combate')) return 'human_tactical';
  if (url.includes('comandante_blindado')) return 'cyber_armor';
  if (url.includes('sombra_urbana')) return 'human_tactical';
  if (url.includes('lobo_alfa')) return 'wolf_fur';
  if (url.includes('agente_toxico')) return 'hazmat_suit';
  if (url.includes('tita_mech')) return 'mech_metal';
  if (url.includes('android_chappie') || url.includes('coelha_cyber')) return 'cyber_armor';
  return 'human_tactical';
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

// Fast deterministic spatial hash in [0, 1]
function hash2(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}

function configureMap(
  data: Uint8Array,
  size: number,
  srgb: boolean,
  flipY: boolean,
  anisotropy = 8,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.flipY = flipY;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Unity HDRP Real-Time Character Texture Super-Resolution & 6-Map Photorealistic Baker.
 * Synthesizes fast, crisp 512x512 (256x256 on mobile) PBR maps with low VRAM footprint.
 */
export function bakeUnityHdrpCharacterMaps(
  sourceMap: THREE.Texture,
  archetype: HeroMaterialArchetype,
): BakedUnityCharacterMaps | null {
  const img = sourceMap.image as
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap
    | { width: number; height: number }
    | undefined;
  if (!img || !img.width || !img.height) return null;

  const isCoarse =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(pointer:coarse)').matches || window.innerWidth < 768);
  const size = isCoarse ? 128 : 256;
  const total = size * size;

  // Draw source texture into an upscaled high-quality canvas
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Match Three.js GLTF texture orientation (flipY === false for GLB textures)
  ctx.drawImage(img as CanvasImageSource, 0, 0, size, size);
  const srcPixels = ctx.getImageData(0, 0, size, size).data;

  // Precompute luminance buffer for multi-scale unsharp clarity, cavity AO, and macro-normal sculpting
  const luma = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    luma[i] = (srcPixels[p] * 0.2126 + srcPixels[p + 1] * 0.7152 + srcPixels[p + 2] * 0.0722) / 255;
  }

  // Fast 2-pass separable box blur (radius = 3px and 10px) for Local Cavity AO & Unsharp Mask
  const blurSmall = new Float32Array(total);
  const blurWide = new Float32Array(total);
  const temp = new Float32Array(total);

  const boxBlur = (input: Float32Array, output: Float32Array, radius: number) => {
    const inv = 1 / (radius * 2 + 1);
    // Horizontal
    for (let y = 0; y < size; y++) {
      const row = y * size;
      let acc = input[row] * (radius + 1);
      for (let k = 1; k <= radius; k++) acc += input[row + Math.min(size - 1, k)];
      for (let x = 0; x < size; x++) {
        temp[row + x] = acc * inv;
        const addX = Math.min(size - 1, x + radius + 1);
        const remX = Math.max(0, x - radius);
        acc += input[row + addX] - input[row + remX];
      }
    }
    // Vertical
    for (let x = 0; x < size; x++) {
      let acc = temp[x] * (radius + 1);
      for (let k = 1; k <= radius; k++) acc += temp[Math.min(size - 1, k) * size + x];
      for (let y = 0; y < size; y++) {
        output[y * size + x] = acc * inv;
        const addY = Math.min(size - 1, y + radius + 1);
        const remY = Math.max(0, y - radius);
        acc += temp[addY * size + x] - temp[remY * size + x];
      }
    }
  };

  boxBlur(luma, blurSmall, size >= 512 ? 2 : 1);
  boxBlur(luma, blurWide, size >= 512 ? 6 : 3);

  const albedoOut = new Uint8Array(total * 4);
  const roughOut = new Uint8Array(total * 4);
  const metalOut = new Uint8Array(total * 4);
  const aoOut = new Uint8Array(total * 4);
  const heightField = new Float32Array(total);
  const hasTechEmissive =
    archetype === 'cyber_armor' || archetype === 'mech_metal' || archetype === 'hazmat_suit';
  const emissiveOut = hasTechEmissive ? new Uint8Array(total * 4) : null;
  let emissivePixelCount = 0;

  const isHuman =
    archetype === 'human_suit' || archetype === 'human_tactical' || archetype === 'human_scifi';
  const isArmored = archetype === 'cyber_armor' || archetype === 'mech_metal';
  const isFur = archetype === 'wolf_fur';
  const scaleFreq = size / 512;

  for (let y = 0; y < size; y++) {
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const idx = row + x;
      const p4 = idx * 4;

      const r0 = srcPixels[p4] / 255;
      const g0 = srcPixels[p4 + 1] / 255;
      const b0 = srcPixels[p4 + 2] / 255;
      const a0 = srcPixels[p4 + 3];

      const L = luma[idx];
      const maxC = Math.max(r0, g0, b0);
      const minC = Math.min(r0, g0, b0);
      const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;

      // Local edge & cavity metrics from real character artwork
      const detailDelta = L - blurSmall[idx];
      const cavityDelta = L - blurWide[idx];

      // --- Semantic Material Classification per pixel ---
      // 1. Human skin detection (warm flesh chromaticity)
      let skinWeight = 0;
      if (isHuman) {
        const rgDiff = r0 - g0;
        const rbDiff = r0 - b0;
        const gbDiff = g0 - b0;
        if (r0 > 0.24 && rgDiff > 0.025 && rbDiff > 0.075 && gbDiff > -0.02 && sat < 0.62 && L > 0.16 && L < 0.86) {
          skinWeight = clamp01((rbDiff - 0.075) * 7.5) * clamp01((rgDiff - 0.02) * 10.0) * clamp01((0.64 - sat) * 3.5);
        }
      }

      // 2. Glowing optic / cyber visor / neon accent detection
      let glowWeight = 0;
      if (hasTechEmissive) {
        const cyanGlow = b0 > 0.56 && g0 > 0.48 && r0 < 0.55 && sat > 0.34;
        const toxicGlow = g0 > 0.56 && r0 > 0.38 && b0 < 0.32 && sat > 0.42;
        const amberGlow = r0 > 0.72 && g0 > 0.42 && b0 < 0.25 && sat > 0.52;
        if (cyanGlow || toxicGlow || amberGlow) {
          glowWeight = clamp01((maxC - 0.45) * 2.2) * clamp01(sat * 1.4);
        }
      }

      // 3. Dark leather / tactical boots / hair / dark metallic trim
      const darkWeight = clamp01((0.28 - L) * 4.2) * (1 - skinWeight);
      // 4. Neutral bright metallic / brushed steel / white armor plate
      const neutralMetalWeight =
        (isArmored ? 0.72 : archetype === 'human_scifi' ? 0.28 : 0.14) *
        clamp01((0.26 - sat) * 4.5) *
        clamp01((L - 0.22) * 2.6) *
        (1 - skinWeight);
      const clothWeight = clamp01(1 - skinWeight - glowWeight - neutralMetalWeight * 0.85);

      // --- Procedural High-Frequency Micro-Detail aligned to material zone ---
      const sx = x / scaleFreq;
      const sy = y / scaleFreq;
      let microHeight = 0;
      let albedoDetail = 0;
      let rough = 0.68;
      let metal = 0.04;

      if (skinWeight > 0.25) {
        // Unity Digital Human Dermal Micro-Pores + subtle capillary mottling
        const poreFine = smoothNoise(sx * 0.55, sy * 0.55, 19) - 0.5;
        const poreMicro = (hash2(x, y, 73) - 0.5) * 0.65;
        const skinMottle = smoothNoise(sx * 0.07, sy * 0.07, 41) - 0.5;
        microHeight = poreFine * 0.18 + poreMicro * 0.09;
        albedoDetail = skinMottle * 0.032 + poreFine * 0.014;
        rough = 0.45 + poreFine * 0.07 - Math.max(0, detailDelta) * 0.12;
        metal = 0.0;
      } else if (isFur) {
        // Anisotropic wolf fur strands (directional vertical-diagonal micro-fibers)
        const strand = smoothNoise(sx * 0.95, sy * 0.16, 107) - 0.5;
        const undercoat = smoothNoise(sx * 0.22, sy * 0.08, 131) - 0.5;
        microHeight = strand * 0.48 + undercoat * 0.26;
        albedoDetail = strand * 0.075 + undercoat * 0.04;
        rough = 0.74 + strand * 0.10;
        metal = 0.02;
      } else if (isArmored) {
        // Brushed CNC titanium/ceramic armor grain + crisp panel seam micro-bevels
        const brush = smoothNoise(sx * 0.14, sy * 0.82, 211) - 0.5;
        const microPit = (hash2(x, y, 257) - 0.5) * 0.35;
        const edgeWear = clamp01(Math.abs(detailDelta) * 6.5);
        microHeight = brush * 0.24 + microPit * 0.08;
        albedoDetail = brush * 0.032 + edgeWear * 0.045;
        rough = archetype === 'mech_metal' ? 0.28 + brush * 0.08 - edgeWear * 0.08 : 0.24 + brush * 0.09;
        metal = clamp01(0.42 + neutralMetalWeight * 0.55 - darkWeight * 0.12 + edgeWear * 0.18);
      } else {
        // Fine diagonal twill / tailored suit weave & pebbled tactical leather
        const twill = Math.sin((sx + sy * 1.15) * 1.55) * 0.5 + Math.cos((sx - sy * 0.95) * 1.45) * 0.5;
        const weaveNoise = smoothNoise(sx * 0.48, sy * 0.48, 307) - 0.5;
        const leatherGrain = smoothNoise(sx * 0.34, sy * 0.34, 353) - 0.5;
        const isLeather = darkWeight > 0.38;
        microHeight = isLeather
          ? leatherGrain * 0.36 + weaveNoise * 0.12
          : twill * 0.18 + weaveNoise * 0.14;
        albedoDetail = isLeather
          ? leatherGrain * 0.038
          : twill * 0.018 + weaveNoise * 0.024;
        rough = isLeather
          ? 0.31 + leatherGrain * 0.08
          : archetype === 'hazmat_suit'
            ? 0.42 + weaveNoise * 0.08
            : archetype === 'human_suit'
              ? 0.74 + weaveNoise * 0.08
              : 0.68 + weaveNoise * 0.10;
        metal = clamp01(neutralMetalWeight * 0.65 + (isLeather ? 0.08 : 0.02));
      }

      // Glossy wet eye/visor catchlight (very dark small regions adjacent to high contrast on humans, or cyber visors)
      if (glowWeight > 0.15) {
        rough = 0.10;
        metal = 0.25;
      }

      // --- 1. Super-Resolved HD Albedo (Unsharp clarity + subtle micro-detail + tonal richness) ---
      const sharpen = Math.max(-0.14, Math.min(0.16, detailDelta * 1.55));
      const cavityBoost = Math.max(-0.10, Math.min(0.08, cavityDelta * 0.35));
      const gain = 1.0 + sharpen + cavityBoost + albedoDetail;

      // Subtle warm dermal sub-tone richness on skin so faces look alive under Unity HDRP ACES
      let rOut = r0 * gain;
      let gOut = g0 * gain;
      let bOut = b0 * gain;
      if (skinWeight > 0.1) {
        const blush = Math.max(0, -cavityDelta) * 0.14 * skinWeight;
        rOut += blush * 0.65;
        gOut += blush * 0.14;
      }

      albedoOut[p4] = clampByte(clamp01(rOut) * 255);
      albedoOut[p4 + 1] = clampByte(clamp01(gOut) * 255);
      albedoOut[p4 + 2] = clampByte(clamp01(bOut) * 255);
      albedoOut[p4 + 3] = a0;

      // --- 2. Combined Macro + Micro Heightfield for Sculpted Normal Baking ---
      // Macro seams/folds from real artwork + semantic micro-relief
      heightField[idx] = clamp01(0.5 + (L - 0.5) * 0.62 + detailDelta * 1.45 + microHeight * (0.28 + clothWeight * 0.18));

      // --- 3. Roughness Map ---
      const rByte = clampByte(clamp01(rough - Math.max(0, cavityDelta) * 0.08) * 255);
      roughOut[p4] = rByte;
      roughOut[p4 + 1] = rByte;
      roughOut[p4 + 2] = rByte;
      roughOut[p4 + 3] = 255;

      // --- 4. Metalness Map ---
      const mByte = clampByte(clamp01(metal) * 255);
      metalOut[p4] = mByte;
      metalOut[p4 + 1] = mByte;
      metalOut[p4 + 2] = mByte;
      metalOut[p4 + 3] = 255;

      // --- 5. Multi-Scale Baked Cavity AO Map ---
      const aoVal = clamp01(1.0 + Math.min(0, cavityDelta) * 1.35 + Math.min(0, detailDelta) * 0.65);
      const aoByte = clampByte((0.46 + aoVal * 0.54) * 255);
      aoOut[p4] = aoByte;
      aoOut[p4 + 1] = aoByte;
      aoOut[p4 + 2] = aoByte;
      aoOut[p4 + 3] = 255;

      // --- 6. HDR Emissive Accent Map ---
      if (emissiveOut) {
        if (glowWeight > 0.18) {
          emissivePixelCount++;
          const emBoost = glowWeight * 1.25;
          emissiveOut[p4] = clampByte(clamp01(r0 * emBoost) * 255);
          emissiveOut[p4 + 1] = clampByte(clamp01(g0 * emBoost) * 255);
          emissiveOut[p4 + 2] = clampByte(clamp01(b0 * emBoost) * 255);
          emissiveOut[p4 + 3] = 255;
        } else {
          emissiveOut[p4] = 0;
          emissiveOut[p4 + 1] = 0;
          emissiveOut[p4 + 2] = 0;
          emissiveOut[p4 + 3] = 255;
        }
      }
    }
  }

  // --- Bake Character-Aligned 3x3 Sobel Tangent-Space Normal Map ---
  const normalOut = new Uint8Array(total * 4);
  const normalStrength = isArmored ? 3.2 : isFur ? 3.6 : 2.55;
  const maxCoord = size - 1;

  for (let y = 0; y < size; y++) {
    const ym1 = Math.max(0, y - 1) * size;
    const y0 = y * size;
    const yp1 = Math.min(maxCoord, y + 1) * size;
    for (let x = 0; x < size; x++) {
      const xm1 = Math.max(0, x - 1);
      const xp1 = Math.min(maxCoord, x + 1);

      const tl = heightField[ym1 + xm1];
      const t = heightField[ym1 + x];
      const tr = heightField[ym1 + xp1];
      const l = heightField[y0 + xm1];
      const r = heightField[y0 + xp1];
      const bl = heightField[yp1 + xm1];
      const b = heightField[yp1 + x];
      const br = heightField[yp1 + xp1];

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * normalStrength;
      let ny = -dY * normalStrength;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const p4 = (y0 + x) * 4;
      normalOut[p4] = clampByte((nx * 0.5 + 0.5) * 255);
      normalOut[p4 + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      normalOut[p4 + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      normalOut[p4 + 3] = 255;
    }
  }

  const flipY = sourceMap.flipY;
  const aniso = isCoarse ? 8 : 16;

  return {
    albedoMap: configureMap(albedoOut, size, true, flipY, aniso),
    normalMap: configureMap(normalOut, size, false, flipY, aniso),
    roughnessMap: configureMap(roughOut, size, false, flipY, aniso),
    metalnessMap: configureMap(metalOut, size, false, flipY, aniso),
    aoMap: configureMap(aoOut, size, false, flipY, aniso),
    emissiveMap:
      emissiveOut && emissivePixelCount > 24
        ? configureMap(emissiveOut, size, true, flipY, aniso)
        : null,
    archetype,
    resolution: size,
  };
}
