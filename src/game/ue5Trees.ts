import * as THREE from 'three';

export interface Ue5BarkPbrMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface Ue5LeafMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

let _cachedBark: Ue5BarkPbrMaps | null = null;
let _cachedBroadleaf: Ue5LeafMaps | null = null;
let _cachedPine: Ue5LeafMaps | null = null;
let _cachedPalm: Ue5LeafMaps | null = null;

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function vNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += vNoise(x * freq, y * freq) * amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return sum;
}

function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const u = at(x, y - 1);
      const dn = at(x, y + 1);
      let nx = (l - r) * strength;
      let ny = (u - dn) * strength;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/**
 * UE5-grade deeply furrowed realistic tree bark PBR texture set (Albedo + Normal + Roughness)
 * with longitudinal cracked bark plates, organic fissures, knots, and subtle root-collar moss.
 */
export function getUe5BarkPbrMaps(maxAniso = 4): Ue5BarkPbrMaps {
  if (_cachedBark) return _cachedBark;
  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);
  const ad = aImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const rd = rImg.data;

  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Seamless-friendly horizontal wave + longitudinal ridged bark plates
      const warp = fbm2(u * 5.0, v * 3.0, 3) * 0.45;
      const ridgeBase = Math.sin((u * 14.0 + warp * 3.8) * Math.PI * 2) * 0.5 + 0.5;
      const crack = Math.pow(ridgeBase, 0.58);
      const micro = fbm2(u * 26.0, v * 10.0, 4);
      const plate = fbm2(u * 12.0 + 13.7, v * 4.5 + 7.1, 3);
      // Occasional horizontal bark fissure seams
      const seam = Math.pow(Math.abs(Math.sin((v * 18.0 + micro * 1.4) * Math.PI)), 0.35);

      const hVal = Math.max(0, Math.min(1, crack * 0.56 + micro * 0.28 + plate * 0.22 - (1 - seam) * 0.14));
      height[y * size + x] = hVal;

      // Rich realistic tropical/oak bark palette: deep dark crevice -> warm umber ridge -> weathered grey-brown highlight
      let rCol = 46 + hVal * 76 + (plate - 0.5) * 26;
      let gCol = 34 + hVal * 56 + (plate - 0.5) * 18;
      let bCol = 24 + hVal * 38 + (micro - 0.5) * 14;

      // Natural subtle forest moss & lichen patches near the root base (v > 0.72) and damp fissures
      const mossNoise = fbm2(u * 10.0 + 4.2, v * 8.0 + 1.7, 3);
      const rootMoss = Math.max(0, (v - 0.68) * 2.8) * Math.max(0, mossNoise - 0.42);
      const lichen = Math.max(0, mossNoise - 0.72) * 1.4 * hVal;
      if (rootMoss > 0.01) {
        const m = Math.min(0.68, rootMoss * 1.4);
        rCol = rCol * (1 - m) + 54 * m;
        gCol = gCol * (1 - m) + 86 * m;
        bCol = bCol * (1 - m) + 36 * m;
      }
      if (lichen > 0.01) {
        const lc = Math.min(0.32, lichen);
        rCol = rCol * (1 - lc) + 126 * lc;
        gCol = gCol * (1 - lc) + 132 * lc;
        bCol = bCol * (1 - lc) + 108 * lc;
      }

      const idx = (y * size + x) * 4;
      ad[idx] = Math.max(12, Math.min(240, Math.round(rCol)));
      ad[idx + 1] = Math.max(10, Math.min(230, Math.round(gCol)));
      ad[idx + 2] = Math.max(8, Math.min(215, Math.round(bCol)));
      ad[idx + 3] = 255;

      // Deep fissures = rougher (0.97), raised bark ridges = slightly smoother (0.78)
      const roughByte = Math.round((0.97 - hVal * 0.19) * 255);
      rd[idx] = roughByte;
      rd[idx + 1] = roughByte;
      rd[idx + 2] = roughByte;
      rd[idx + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(4, maxAniso);
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = Math.min(4, maxAniso);
  roughnessMap.needsUpdate = true;

  const normalMap = buildNormalFromHeight(height, size, 4.2, maxAniso, 2, 2);
  _cachedBark = { map, normalMap, roughnessMap };
  return _cachedBark;
}

/**
 * Helper to draw a single realistic pointed serrated leaf with midrib & lateral veins
 */
function drawRealisticLeaf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  len: number,
  wid: number,
  angle: number,
  hueShift: number,
  bright: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  // Leaf silhouette with organic pointed tip and subtle lobe curve
  const grad = ctx.createLinearGradient(0, 0, len, 0);
  const r0 = Math.round(Math.max(18, Math.min(220, (34 + hueShift * 14) * bright)));
  const g0 = Math.round(Math.max(40, Math.min(245, (92 + hueShift * 18) * bright)));
  const b0 = Math.round(Math.max(14, Math.min(180, (24 + hueShift * 8) * bright)));
  const r1 = Math.round(Math.max(24, Math.min(245, (74 + hueShift * 20) * bright)));
  const g1 = Math.round(Math.max(60, Math.min(255, (152 + hueShift * 16) * bright)));
  const b1 = Math.round(Math.max(18, Math.min(195, (38 + hueShift * 10) * bright)));

  grad.addColorStop(0.0, `rgb(${r0},${g0},${b0})`);
  grad.addColorStop(0.62, `rgb(${r1},${g1},${b1})`);
  grad.addColorStop(1.0, `rgb(${Math.min(255, r1 + 26)},${Math.min(255, g1 + 24)},${Math.min(255, b1 + 12)})`);

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.24, -wid * 0.85, len * 0.68, -wid * 0.62, len, 0);
  ctx.bezierCurveTo(len * 0.68, wid * 0.62, len * 0.24, wid * 0.85, 0, 0);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp subtle leaf margin shading
  ctx.strokeStyle = `rgba(${Math.max(8, r0 - 16)},${Math.max(22, g0 - 24)},${Math.max(6, b0 - 10)},0.52)`;
  ctx.lineWidth = Math.max(0.8, wid * 0.055);
  ctx.stroke();

  // Central midrib vein + delicate diagonal lateral veins
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len * 0.90, 0);
  for (let v = 1; v <= 4; v++) {
    const t = v * 0.18;
    const vx = len * t;
    const vw = wid * (0.48 - Math.abs(t - 0.42) * 0.55);
    ctx.moveTo(vx, 0);
    ctx.lineTo(vx + len * 0.14, -vw);
    ctx.moveTo(vx, 0);
    ctx.lineTo(vx + len * 0.14, vw);
  }
  ctx.strokeStyle = `rgba(${Math.min(255, r1 + 48)},${Math.min(255, g1 + 42)},${Math.min(255, b1 + 20)},0.44)`;
  ctx.lineWidth = Math.max(0.8, wid * 0.045);
  ctx.stroke();

  ctx.restore();
}

/**
 * Procedural 512x512 real botanical broadleaf sprig cluster (alpha cutout + normal map)
 * with woody twigs and 58 individual overlapping veined leaves.
 */
export function getUe5BroadleafClusterMaps(maxAniso = 4): Ue5LeafMaps {
  if (_cachedBroadleaf) return _cachedBroadleaf;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Deterministic PRNG for lush balanced botanical cluster
  let seed = 202709;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 1. Draw woody sub-twigs branching from center/lower-center
  const cx = size * 0.5;
  const cy = size * 0.54;
  ctx.lineCap = 'round';
  const branches: { x0: number; y0: number; x1: number; y1: number; ang: number }[] = [];
  for (let b = 0; b < 7; b++) {
    const ang = -Math.PI * 0.5 + (b - 3) * 0.44 + (rnd() - 0.5) * 0.14;
    const len = size * (0.30 + rnd() * 0.11);
    const x1 = cx + Math.cos(ang) * len;
    const y1 = cy + Math.sin(ang) * len;
    branches.push({ x0: cx, y0: cy, x1, y1, ang });
    ctx.beginPath();
    ctx.moveTo(cx, cy + 28);
    ctx.quadraticCurveTo((cx + x1) * 0.5, (cy + y1) * 0.5 - 10, x1, y1);
    ctx.strokeStyle = '#4a321e';
    ctx.lineWidth = 6.5 - Math.abs(b - 3) * 0.6;
    ctx.stroke();
  }

  // 2. Back shadow layer of deeper-green interior leaves for rich canopy volume
  for (let b = 0; b < branches.length; b++) {
    const br = branches[b];
    for (let k = 0; k < 5; k++) {
      const t = 0.22 + (k / 4) * 0.72;
      const lx = br.x0 + (br.x1 - br.x0) * t + (rnd() - 0.5) * 18;
      const ly = br.y0 + (br.y1 - br.y0) * t + (rnd() - 0.5) * 18;
      const side = k % 2 === 0 ? 1 : -1;
      const ang = br.ang + side * (0.48 + rnd() * 0.52);
      drawRealisticLeaf(ctx, lx, ly, 58 + rnd() * 28, 28 + rnd() * 14, ang, rnd() - 0.4, 0.74 + rnd() * 0.16);
    }
  }

  // 3. Mid & outer sunlit foliage leaves fanning organically around every twig tip
  for (let b = 0; b < branches.length; b++) {
    const br = branches[b];
    for (let k = 0; k < 6; k++) {
      const t = 0.34 + (k / 5) * 0.66;
      const lx = br.x0 + (br.x1 - br.x0) * t + (rnd() - 0.5) * 14;
      const ly = br.y0 + (br.y1 - br.y0) * t + (rnd() - 0.5) * 14;
      const side = k % 2 === 0 ? -1 : 1;
      const ang = br.ang + (k === 5 ? (rnd() - 0.5) * 0.25 : side * (0.36 + rnd() * 0.58));
      drawRealisticLeaf(ctx, lx, ly, 54 + rnd() * 32, 26 + rnd() * 14, ang, rnd() * 0.9 - 0.25, 0.94 + rnd() * 0.24);
    }
  }

  // 4. Center crown highlight leaves filling the core while keeping crisp serrated sky gaps at edges
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + rnd() * 0.3;
    const rad = 18 + rnd() * 76;
    const lx = cx + Math.cos(ang) * rad;
    const ly = cy - 16 + Math.sin(ang) * rad;
    drawRealisticLeaf(ctx, lx, ly, 50 + rnd() * 26, 25 + rnd() * 12, ang + (rnd() - 0.5) * 0.5, rnd() * 0.7, 1.0 + rnd() * 0.22);
  }

  // Generate leaf-blade relief normal map from luminance + alpha
  const nSize = 256;
  const tmp = document.createElement('canvas');
  tmp.width = nSize;
  tmp.height = nSize;
  const tCtx = tmp.getContext('2d')!;
  tCtx.drawImage(canvas, 0, 0, nSize, nSize);
  const px = tCtx.getImageData(0, 0, nSize, nSize).data;
  const hArr = new Float32Array(nSize * nSize);
  for (let i = 0; i < nSize * nSize; i++) {
    const a = px[i * 4 + 3] / 255;
    const lum = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
    hArr[i] = a * (0.35 + lum * 0.65);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(4, maxAniso);
  map.needsUpdate = true;

  const normalMap = buildNormalFromHeight(hArr, nSize, 2.4, maxAniso, 1, 1);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  _cachedBroadleaf = { map, normalMap };
  return _cachedBroadleaf;
}

/**
 * Procedural 512x512 real conifer pine needle bough texture (alpha cutout + normal map)
 * with woody central branches and hundreds of crisp radiating evergreen needles.
 */
export function getUe5PineBoughMaps(maxAniso = 4): Ue5LeafMaps {
  if (_cachedPine) return _cachedPine;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  let seed = 884211;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Draw a main conifer bough radiating from bottom-center (size/2, size*0.95) upward to top tip
  const drawTwigWithNeedles = (x0: number, y0: number, x1: number, y1: number, needleLen: number, count: number) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const baseAng = Math.atan2(dy, dx);

    // Woody twig spine
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = '#4e331f';
    ctx.lineWidth = Math.max(2.2, needleLen * 0.14);
    ctx.lineCap = 'round';
    ctx.stroke();

    // Dense feathered evergreen needles along both sides of the twig
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const bx = x0 + dx * t;
      const by = y0 + dy * t;
      const taper = 1.0 - t * 0.42;
      for (const side of [-1, 1]) {
        const spread = side * (0.42 + rnd() * 0.45);
        const len = needleLen * taper * (0.72 + rnd() * 0.42);
        const ang = baseAng + spread;
        const nx = bx + Math.cos(ang) * len;
        const ny = by + Math.sin(ang) * len;

        const bright = 0.72 + t * 0.36 + rnd() * 0.20;
        const rC = Math.round(Math.min(180, 22 * bright + rnd() * 14));
        const gC = Math.round(Math.min(235, 86 * bright + rnd() * 28));
        const bC = Math.round(Math.min(165, 42 * bright + rnd() * 14));

        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(nx, ny);
        ctx.strokeStyle = `rgb(${rC},${gC},${bC})`;
        ctx.lineWidth = 2.6 + rnd() * 1.4;
        ctx.stroke();
      }
    }
  };

  const bx = size * 0.5;
  const by = size * 0.94;
  // Lateral feathery pine shoots branching off the main spine
  const subShoots: [number, number, number, number, number][] = [
    [0.18, -0.78, 0.36, 42, 28],
    [0.18, 0.78, 0.36, 42, 28],
    [0.36, -0.66, 0.34, 40, 26],
    [0.36, 0.66, 0.34, 40, 26],
    [0.54, -0.56, 0.28, 36, 22],
    [0.54, 0.56, 0.28, 36, 22],
    [0.72, -0.45, 0.20, 32, 18],
    [0.72, 0.45, 0.20, 32, 18],
  ];
  for (const [t, angOff, lenFrac, nLen, nCnt] of subShoots) {
    const sx = bx;
    const sy = by - t * size * 0.84;
    const ang = -Math.PI * 0.5 + angOff;
    const ex = sx + Math.cos(ang) * (size * lenFrac);
    const ey = sy + Math.sin(ang) * (size * lenFrac);
    drawTwigWithNeedles(sx, sy, ex, ey, nLen, nCnt);
  }
  // Main central pine bough spine
  drawTwigWithNeedles(bx, by, bx, size * 0.06, 48, 44);

  const nSize = 256;
  const tmp = document.createElement('canvas');
  tmp.width = nSize;
  tmp.height = nSize;
  const tCtx = tmp.getContext('2d')!;
  tCtx.drawImage(canvas, 0, 0, nSize, nSize);
  const px = tCtx.getImageData(0, 0, nSize, nSize).data;
  const hArr = new Float32Array(nSize * nSize);
  for (let i = 0; i < nSize * nSize; i++) {
    const a = px[i * 4 + 3] / 255;
    const lum = (px[i * 4 + 1] / 255);
    hArr[i] = a * (0.3 + lum * 0.7);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(4, maxAniso);
  map.needsUpdate = true;

  const normalMap = buildNormalFromHeight(hArr, nSize, 2.2, maxAniso, 1, 1);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  _cachedPine = { map, normalMap };
  return _cachedPine;
}

/**
 * Procedural 512x512 real tropical coconut palm pinnate frond (alpha cutout + normal map)
 */
export function getUe5PalmFrondMaps(maxAniso = 4): Ue5LeafMaps {
  if (_cachedPalm) return _cachedPalm;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Central woody yellow-green palm rachis spine running from bottom (y=size) to top (y=12)
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size);
  ctx.lineTo(size * 0.5, 14);
  ctx.strokeStyle = '#6c8c2c';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.stroke();

  // 28 pairs of slender pointed palm leaflets fanning symmetrically from the rachis
  const pairs = 28;
  for (let i = 0; i < pairs; i++) {
    const t = 0.04 + (i / (pairs - 1)) * 0.92;
    const py = size * (1 - t);
    const spanEnv = Math.sin(t * Math.PI * 0.94 + 0.08);
    const bladeLen = size * 0.46 * spanEnv;
    const bladeW = 10 + spanEnv * 8;
    for (const side of [-1, 1]) {
      const ang = -Math.PI * 0.5 + side * (1.12 - t * 0.52);
      const ex = size * 0.5 + Math.cos(ang) * bladeLen;
      const ey = py + Math.sin(ang) * bladeLen;
      const mx = size * 0.5 + Math.cos(ang - side * 0.14) * bladeLen * 0.52;
      const my = py + Math.sin(ang - side * 0.14) * bladeLen * 0.52;

      const grad = ctx.createLinearGradient(size * 0.5, py, ex, ey);
      grad.addColorStop(0.0, '#2a6b22');
      grad.addColorStop(0.55, '#4c9e2e');
      grad.addColorStop(1.0, '#7cc643');

      ctx.beginPath();
      ctx.moveTo(size * 0.5, py - bladeW * 0.45);
      ctx.quadraticCurveTo(mx, my - bladeW * 0.35, ex, ey);
      ctx.quadraticCurveTo(mx, my + bladeW * 0.42, size * 0.5, py + bladeW * 0.45);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  const nSize = 256;
  const tmp = document.createElement('canvas');
  tmp.width = nSize;
  tmp.height = nSize;
  const tCtx = tmp.getContext('2d')!;
  tCtx.drawImage(canvas, 0, 0, nSize, nSize);
  const px = tCtx.getImageData(0, 0, nSize, nSize).data;
  const hArr = new Float32Array(nSize * nSize);
  for (let i = 0; i < nSize * nSize; i++) {
    hArr[i] = (px[i * 4 + 3] / 255) * (0.4 + (px[i * 4 + 1] / 255) * 0.6);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(4, maxAniso);
  map.needsUpdate = true;

  const normalMap = buildNormalFromHeight(hArr, nSize, 1.8, maxAniso, 1, 1);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  _cachedPalm = { map, normalMap };
  return _cachedPalm;
}

/** Merge BufferGeometries preserving position, normal & uv cleanly */
function mergeTexturedParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vTotal = 0;
  let iTotal = 0;
  for (let i = 0; i < parts.length; i++) {
    const g = parts[i];
    if (!g.attributes.normal) g.computeVertexNormals();
    vTotal += g.attributes.position.count;
    iTotal += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vTotal * 3);
  const norm = new Float32Array(vTotal * 3);
  const uv = new Float32Array(vTotal * 2);
  const idx = new Uint32Array(iTotal);
  let vo = 0;
  let io = 0;
  for (let i = 0; i < parts.length; i++) {
    const g = parts[i];
    const pc = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, vo * 3);
    norm.set(g.attributes.normal.array as Float32Array, vo * 3);
    if (g.attributes.uv) {
      uv.set(g.attributes.uv.array as Float32Array, vo * 2);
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
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

/**
 * Sculpted UE5 Organic Tree Trunk (y: -0.52 -> +0.76 normalized to match world.ts trunk instancing)
 * Features:
 *   - 5 flared buttress roots gripping the soil
 *   - Organic slightly curved & fluted multi-ring bark trunk
 *   - 4 sturdy Y-forked primary branches reaching upward into the leaf canopy
 */
export function buildUe5SculptedTrunkGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Multi-segment organic curved trunk with root-collar flare (y: -0.52 .. +0.52)
  const radSegs = 9;
  const hSegs = 6;
  const trunk = new THREE.CylinderGeometry(0.16, 0.34, 1.04, radSegs, hSegs, false);
  const pAttr = trunk.attributes.position;
  for (let i = 0; i < pAttr.count; i++) {
    let vx = pAttr.getX(i);
    const vy = pAttr.getY(i);
    let vz = pAttr.getZ(i);
    const t = (vy + 0.52) / 1.04; // 0 bottom -> 1 top
    const ang = Math.atan2(vz, vx);
    // Root flare + 5 organic buttress ribs near the soil
    const flare = Math.pow(Math.max(0, 1 - t * 2.6), 2.1);
    const rib = 1.0 + flare * (0.48 + 0.36 * Math.cos(ang * 5.0));
    // Subtle natural wood lean & twist
    const bendX = Math.sin(t * Math.PI * 0.9) * 0.065;
    const bendZ = Math.cos(t * Math.PI * 0.8) * 0.04 - 0.04;
    vx = vx * rib + bendX;
    vz = vz * rib + bendZ;
    pAttr.setXYZ(i, vx, vy, vz);
  }
  trunk.computeVertexNormals();
  parts.push(trunk);

  // 2. Five flared surface buttress roots anchoring into the terrain
  for (let r = 0; r < 5; r++) {
    const a = (r / 5) * Math.PI * 2 + 0.25;
    const root = new THREE.CylinderGeometry(0.055, 0.14, 0.56, 5);
    root.rotateZ(0.82);
    root.rotateY(a);
    root.translate(Math.cos(a) * 0.28, -0.40, -Math.sin(a) * 0.28);
    parts.push(root);
  }

  // 3. Four structural Y-forked primary branches climbing into the crown
  const branchSpecs: [number, number, number, number][] = [
    [0.0, 0.62, 0.42, 0.28],
    [1.62, 0.58, 0.48, 0.36],
    [3.18, 0.64, 0.44, 0.30],
    [4.75, 0.54, 0.52, 0.42],
  ];
  for (const [ang, len, tilt, startY] of branchSpecs) {
    const br = new THREE.CylinderGeometry(0.055, 0.115, len, 5);
    br.translate(0, len * 0.5, 0);
    br.rotateZ(-tilt);
    br.rotateY(ang);
    br.translate(0.04, startY, 0);
    parts.push(br);
  }

  return mergeTexturedParts(parts);
}

/**
 * Curved ringed UE5 tropical coconut palm trunk (y: -0.5 -> +0.5 normalized)
 */
export function buildUe5PalmTrunkGeo(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.14, 0.32, 1.02, 7, 7, false);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    const y = p.getY(i);
    let z = p.getZ(i);
    const t = (y + 0.51) / 1.02;
    // Gentle graceful tropical palm curve + subtle coconut-trunk growth rings
    const ring = 1.0 + Math.sin(t * Math.PI * 16) * 0.055;
    const flare = Math.pow(Math.max(0, 1 - t * 4.0), 2.0) * 0.38;
    x = x * (ring + flare) + Math.sin(t * Math.PI * 0.68) * 0.18;
    z = z * (ring + flare) + Math.sin(t * Math.PI * 0.45) * 0.08;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Builds a single curved 3D leaf-sprig card (gentle bow so it never looks like a flat billboard)
 */
function buildCurvedLeafCard(w: number, h: number, arch = 0.24): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, 2, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const nx = x / (w * 0.5);
    const ny = y / (h * 0.5);
    // Gentle convex botanical bough curvature
    const z = -(nx * nx * 0.55 + ny * ny * 0.45) * arch;
    p.setZ(i, z);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * UE5 Layered 3D Botanical Broadleaf Crown (22 crossed curved real-leaf sprig boughs)
 * Arranged in an organic dome around the forked branch tips — lush real leaves from every angle!
 */
export function buildUe5BroadleafCrownGeo(scale = 1.0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const golden = 2.3999632;

  // 1. Outer lush sunlit foliage shell (14 angled curved leaf-sprig cards)
  for (let i = 0; i < 14; i++) {
    const u = (i + 0.5) / 14;
    const phi = Math.acos(1 - u * 1.48); // Upper hemisphere + soft lower skirt
    const theta = i * golden;
    const rad = (1.18 + (i % 3) * 0.24) * scale;
    const cx = Math.sin(phi) * Math.cos(theta) * rad * 1.12;
    const cy = Math.cos(phi) * rad * 0.84 + 0.18 * scale;
    const cz = Math.sin(phi) * Math.sin(theta) * rad * 1.12;

    const cardSize = (2.15 + (i % 3) * 0.28) * scale;
    const card = buildCurvedLeafCard(cardSize, cardSize * 0.96, 0.32 * scale);

    // Orient outward with natural organic pitch/roll variation
    const m = new THREE.Matrix4();
    const dummy = new THREE.Object3D();
    dummy.position.set(cx, cy, cz);
    dummy.lookAt(cx * 2.4, cy * 1.6 + 0.6 * scale, cz * 2.4);
    dummy.rotateZ((i % 5) * 0.62 - 1.2);
    dummy.rotateX(((i % 3) - 1) * 0.28);
    dummy.updateMatrix();
    m.copy(dummy.matrix);
    card.applyMatrix4(m);
    parts.push(card);
  }

  // 2. Interior crossed depth cards (8 steeper cards filling the core so looking UP shows dense layered leaves)
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.35;
    const rad = (0.48 + (i % 2) * 0.32) * scale;
    const cx = Math.cos(ang) * rad;
    const cy = ((i % 3) - 1) * 0.34 * scale + 0.22 * scale;
    const cz = Math.sin(ang) * rad;
    const card = buildCurvedLeafCard(2.35 * scale, 2.2 * scale, 0.26 * scale);
    card.rotateX((i % 2 === 0 ? 0.38 : -0.34));
    card.rotateY(ang + Math.PI * 0.35);
    card.translate(cx, cy, cz);
    parts.push(card);
  }

  return mergeTexturedParts(parts);
}

/**
 * UE5 Layered Drooping Conifer Pine Whorl (real radiating feathery needle-bough fans!)
 */
export function buildUe5PineWhorlGeo(radius = 1.0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lowerFans = 8;
  const upperFans = 6;

  // Lower wide drooping pine boughs
  for (let i = 0; i < lowerFans; i++) {
    const ang = (i / lowerFans) * Math.PI * 2;
    const len = radius * 1.48;
    const wid = radius * 1.18;
    const g = new THREE.PlaneGeometry(wid, len, 2, 2);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k);
      const y = p.getY(k);
      const t = (y + len * 0.5) / len; // 0 base -> 1 tip
      // Arch slightly upward then droop gracefully at tips
      const droop = Math.sin(t * Math.PI) * 0.16 * radius - t * t * 0.24 * radius;
      const cup = -Math.abs(x / (wid * 0.5)) * 0.12 * radius;
      p.setZ(k, droop + cup);
    }
    g.computeVertexNormals();
    // Tilt outward horizontally + slight downward bough angle
    g.translate(0, len * 0.44, 0);
    g.rotateX(Math.PI * 0.5 + 0.34);
    g.rotateY(ang);
    g.translate(0, radius * 0.08, 0);
    parts.push(g);
  }

  // Upper steeper staggered boughs for dense evergreen silhouette
  for (let i = 0; i < upperFans; i++) {
    const ang = ((i + 0.5) / upperFans) * Math.PI * 2;
    const len = radius * 1.16;
    const wid = radius * 0.96;
    const g = new THREE.PlaneGeometry(wid, len, 2, 2);
    g.translate(0, len * 0.42, 0);
    g.rotateX(Math.PI * 0.5 - 0.16);
    g.rotateY(ang);
    g.translate(0, radius * 0.52, 0);
    parts.push(g);
  }

  // Crossed vertical spire planes so tree top looks razor-sharp from any elevation
  for (let s = 0; s < 2; s++) {
    const spire = new THREE.PlaneGeometry(radius * 0.95, radius * 1.25);
    spire.rotateY(s * Math.PI * 0.5 + 0.4);
    spire.translate(0, radius * 0.55, 0);
    parts.push(spire);
  }

  return mergeTexturedParts(parts);
}

/**
 * UE5 Realistic Tropical Coconut Palm Crown (10 arched pinnate leaf fronds with real leaflet cutouts)
 */
export function buildUe5PalmCrownGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const buildFrondBlade = (w: number, len: number, lift: number, drop: number): THREE.BufferGeometry => {
    const segs = 5;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const halfW = w * 0.5;
      const z = t * len;
      const y = Math.sin(t * Math.PI * 0.85) * lift - t * t * drop;
      const vCup = halfW * 0.24;
      pos.push(-halfW, y - vCup, z, 0, y, z, halfW, y - vCup, z);
      uv.push(0, t, 0.5, t, 1, t);
      if (s < segs) {
        const b = s * 3;
        idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4);
        idx.push(b + 1, b + 4, b + 2, b + 2, b + 4, b + 5);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  // 7 wide outer drooping palm fronds
  for (let k = 0; k < 7; k++) {
    const g = buildFrondBlade(1.42, 3.65, k % 2 === 0 ? 1.05 : 0.86, 1.52);
    const a = (k / 7) * Math.PI * 2;
    g.rotateY(-a);
    g.translate(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16);
    parts.push(g);
  }
  // 4 upright sunlit young inner fronds
  for (let k = 0; k < 4; k++) {
    const g = buildFrondBlade(1.08, 2.45, 1.48, 0.58);
    const a = ((k + 0.35) / 4) * Math.PI * 2;
    g.rotateY(-a);
    g.translate(Math.cos(a) * 0.10, 0.22, Math.sin(a) * 0.10);
    parts.push(g);
  }
  return mergeTexturedParts(parts);
}

/**
 * UE5 Sculpted Bark Trunk LOD1 (flared base + 2 primary fork limbs — lightweight 6-sided silhouette using real UE5 bark PBR!)
 */
export function buildUe5TrunkLod1Geo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const main = new THREE.CylinderGeometry(0.16, 0.36, 1.04, 6, 2, false);
  const p = main.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const vy = p.getY(i);
    const t = (vy + 0.52) / 1.04;
    const flare = Math.pow(Math.max(0, 1 - t * 2.4), 1.8) * 0.42;
    p.setX(i, p.getX(i) * (1 + flare));
    p.setZ(i, p.getZ(i) * (1 + flare));
  }
  main.computeVertexNormals();
  parts.push(main);

  for (let b = 0; b < 2; b++) {
    const ang = b * Math.PI + 0.45;
    const limb = new THREE.CylinderGeometry(0.06, 0.11, 0.52, 4);
    limb.translate(0, 0.26, 0);
    limb.rotateZ(-0.44);
    limb.rotateY(ang);
    limb.translate(0, 0.32, 0);
    parts.push(limb);
  }
  return mergeTexturedParts(parts);
}

/**
 * UE5 Botanical Broadleaf LOD1 (8 crossed real-leaf botanical cards — ONLY 16 tris, ZERO icosahedron balls!)
 * Renders real UE5 leaf clusters even at 250m+ distance with negligible GPU cost!
 */
export function buildUe5BroadleafLod1Geo(scale = 1.0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 5 angled outer foliage crown cards
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const card = new THREE.PlaneGeometry(3.2 * scale, 2.9 * scale);
    card.rotateX(0.32);
    card.rotateY(ang);
    card.translate(Math.cos(ang) * 0.62 * scale, 0.22 * scale, Math.sin(ang) * 0.62 * scale);
    parts.push(card);
  }
  // 3 crossed top/core cards so airborne & hilltop views look full & natural
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI + 0.3;
    const card = new THREE.PlaneGeometry(3.5 * scale, 2.8 * scale);
    card.rotateX(i === 0 ? Math.PI * 0.38 : -0.18);
    card.rotateY(ang);
    card.translate(0, (i === 0 ? 0.92 : 0.15) * scale, 0);
    parts.push(card);
  }
  return mergeTexturedParts(parts);
}

/**
 * UE5 Botanical Conifer Pine Whorl LOD1 (6 radiating real needle-bough fans + crossed spire — ZERO primitive cones!)
 */
export function buildUe5PineLod1Geo(radius = 1.0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const len = radius * 1.46;
    const wid = radius * 1.15;
    const g = new THREE.PlaneGeometry(wid, len);
    g.translate(0, len * 0.44, 0);
    g.rotateX(Math.PI * 0.5 + 0.30);
    g.rotateY(ang);
    g.translate(0, radius * 0.14, 0);
    parts.push(g);
  }
  for (let s = 0; s < 2; s++) {
    const spire = new THREE.PlaneGeometry(radius * 1.05, radius * 1.28);
    spire.rotateY(s * Math.PI * 0.5 + 0.35);
    spire.translate(0, radius * 0.52, 0);
    parts.push(spire);
  }
  return mergeTexturedParts(parts);
}

/**
 * UE5 Botanical Palm Crown LOD1 (6 arched pinnate palm frond blades using real palm leaflet texture!)
 */
export function buildUe5PalmLod1Geo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const segs = 3;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const w = 1.44;
    const len = 3.55;
    const lift = k % 2 === 0 ? 1.0 : 0.82;
    const drop = 1.48;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const halfW = w * 0.5;
      const z = t * len;
      const y = Math.sin(t * Math.PI * 0.85) * lift - t * t * drop;
      pos.push(-halfW, y - 0.12, z, halfW, y - 0.12, z);
      uv.push(0, t, 1, t);
      if (s < segs) {
        const b = s * 2;
        idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const a = (k / 6) * Math.PI * 2;
    g.rotateY(-a);
    g.translate(Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15);
    parts.push(g);
  }
  return mergeTexturedParts(parts);
}

/**
 * UE5 Realistic Multi-Card Botanical Forest Bush ("matos reais UE5" — 10 arched real-leaf sprig cards, ZERO spheres!)
 */
export function buildUe5BushGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 7 outward-leaning botanical leaf sprig cards
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + (i % 2) * 0.18;
    const r = 0.24 + (i % 3) * 0.10;
    const card = buildCurvedLeafCard(1.18, 1.06, 0.18);
    card.rotateX(0.36 + (i % 2) * 0.16);
    card.rotateY(ang);
    card.translate(Math.cos(ang) * r, 0.44 + (i % 2) * 0.12, Math.sin(ang) * r);
    parts.push(card);
  }
  // 3 fuller upper crown leaf sprigs
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + 0.5;
    const card = buildCurvedLeafCard(1.08, 0.98, 0.16);
    card.rotateX(-0.22);
    card.rotateY(ang);
    card.translate(Math.cos(ang) * 0.14, 0.68, Math.sin(ang) * 0.14);
    parts.push(card);
  }
  return mergeTexturedParts(parts);
}

/**
 * UE5 Lightweight Botanical Bush LOD1 (4 crossed real-leaf cards — ZERO icosahedron spheres!)
 */
export function buildUe5BushLod1Geo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI;
    const card = new THREE.PlaneGeometry(1.42, 1.12);
    card.rotateX(0.18 * (i % 2 === 0 ? 1 : -1));
    card.rotateY(ang);
    card.translate(0, 0.52, 0);
    parts.push(card);
  }
  return mergeTexturedParts(parts);
}

/**
 * UE5 Botanical Forest Fern (6 arched pinnate fern fronds — replaces primitive ConeGeometry ferns!)
 */
export function buildUe5FernGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const ang = (k / 6) * Math.PI * 2 + (k % 2) * 0.12;
    const segs = 3;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const w = 0.52;
    const len = 1.12 + (k % 2) * 0.16;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const halfW = w * 0.5 * (1 - t * 0.25);
      const z = t * len;
      const y = Math.sin(t * Math.PI * 0.82) * 0.58 - t * t * 0.28 + 0.08;
      pos.push(-halfW, y, z, halfW, y, z);
      uv.push(0, t, 1, t);
      if (s < segs) {
        const b = s * 2;
        idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.rotateY(-ang);
    parts.push(g);
  }
  return mergeTexturedParts(parts);
}

/**
 * UE5 Realistic Layered Evergreen Christmas Tree Canopy (4 lush feathered conifer needle-bough whorls!)
 * Replaces primitive stacked ConeGeometry Christmas trees in plazas, piers & Spawn Island!
 */
export function buildUe5ChristmasTreeCanopyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tiers = [
    { y: 2.25, r: 2.15, rot: 0.0 },
    { y: 3.95, r: 1.72, rot: 0.55 },
    { y: 5.50, r: 1.28, rot: 1.1 },
    { y: 6.95, r: 0.82, rot: 1.65 },
  ];
  for (let i = 0; i < tiers.length; i++) {
    const tr = tiers[i];
    const whorl = buildUe5PineWhorlGeo(tr.r);
    whorl.rotateY(tr.rot);
    whorl.translate(0, tr.y, 0);
    parts.push(whorl);
  }
  return mergeTexturedParts(parts);
}

/**
 * UE5 Foliage Material with Alpha Cutout, Real Leaf Normal Mapping, Multi-Frequency Wind Flutter,
 * Interior Canopy Ambient Occlusion, and Backlit Subsurface Scattering (SSS) Sun Translucency!
 */
export function buildUe5FoliageMaterial(
  maps: Ue5LeafMaps,
  foliageUniforms: {
    uFoliageTime: { value: number };
    uWindStrength: { value: number };
  },
  sunDirUniform: { value: THREE.Vector3 },
  options: {
    key: string;
    color?: number;
    swayAmp?: number;
    sssTint?: [number, number, number];
    alphaTest?: number;
  },
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    color: options.color ?? 0xffffff,
    alphaTest: options.alphaTest ?? 0.42,
    side: THREE.DoubleSide,
    roughness: 0.74,
    metalness: 0.0,
    envMapIntensity: 0.38,
  });

  const amp = options.swayAmp ?? 0.11;
  const sss = options.sssTint ?? [0.46, 0.78, 0.16];

  mat.customProgramCacheKey = () => `ue5-foliage-${options.key}-v1`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFoliageTime = foliageUniforms.uFoliageTime;
    shader.uniforms.uWindStrength = foliageUniforms.uWindStrength;
    shader.uniforms.uSunDir = sunDirUniform;

    shader.vertexShader =
      `uniform float uFoliageTime;\nuniform float uWindStrength;\nvarying float vCanopyAO;\nvarying vec3 vLeafWorldPos;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float cPhase = instOrigin.x * 0.17 + instOrigin.z * 0.21;
      #else
        float cPhase = position.x * 0.35 + position.z * 0.35;
      #endif
      float radialDist = length(position.xyz);
      // Canopy interior Ambient Occlusion: core is darker shaded green, outer tips catch full sunlight
      vCanopyAO = clamp(0.58 + radialDist * 0.22 + clamp(position.y * 0.14, -0.12, 0.22), 0.52, 1.14);

      // UE5 dual-wave wind: broad bough sway + crisp high-frequency leaf flutter
      float broadSway = sin(uFoliageTime * 1.55 + cPhase + position.y * 0.45) * ${amp.toFixed(3)};
      float tipFlutter = cos(uFoliageTime * 4.4 + cPhase * 1.9 + position.x * 2.1 + position.z * 1.8) * ${(amp * 0.34).toFixed(3)};
      float windMag = (broadSway + tipFlutter) * uWindStrength * clamp(radialDist * 0.45 + 0.35, 0.35, 1.35);
      transformed.x += windMag;
      transformed.z += windMag * 0.72;
      transformed.y += tipFlutter * 0.35 * uWindStrength;
      `,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      #ifdef USE_INSTANCING
        vLeafWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vLeafWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif
      `,
    );

    shader.fragmentShader =
      `uniform vec3 uSunDir;\nvarying float vCanopyAO;\nvarying vec3 vLeafWorldPos;\n` +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      // Apply soft canopy interior AO + UE5 backlit Subsurface Scattering (SSS) sunlit leaf glow
      vec3 viewToLeaf = normalize(vLeafWorldPos - cameraPosition);
      vec3 sDir = normalize(uSunDir);
      float backLight = pow(clamp(dot(viewToLeaf, sDir), 0.0, 1.0), 3.0);
      float sunUp = clamp(sDir.y * 2.2, 0.0, 1.0);
      vec3 sssGlow = vec3(${sss[0].toFixed(2)}, ${sss[1].toFixed(2)}, ${sss[2].toFixed(2)}) * backLight * sunUp * 0.42 * vCanopyAO;
      gl_FragColor.rgb = gl_FragColor.rgb * vCanopyAO + sssGlow;
      #include <dithering_fragment>
      `,
    );
  };

  return mat;
}
