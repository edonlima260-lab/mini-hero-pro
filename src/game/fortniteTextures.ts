import * as THREE from 'three';

/**
 * Exact procedural texture suite from "Texturas estilo Fortnite" (verbatim algorithms, seeds, colors & counts).
 * Every 512x512 canvas & Three.js CanvasTexture is lazily generated ONCE per session and cached globally
 * so map loading, switching, and rendering stay ultra-lightweight and stutter-free.
 */

export type FortniteTextureId =
  | 'grass'
  | 'sand'
  | 'street'
  | 'bark'
  | 'leaves'
  | 'brick'
  | 'siding'
  | 'roof'
  | 'window';

const N = 512;
let seed = 1;

function rnd(): number {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function hash(i: number, j: number, s: number): number {
  let h = (i * 374761393 + j * 668265263 + s * 982451653) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function vn(x: number, y: number, px: number, py: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const m = (a: number, p: number) => ((a % p) + p) % p;
  const a = hash(m(xi, px), m(yi, py), s);
  const b = hash(m(xi + 1, px), m(yi, py), s);
  const c = hash(m(xi, px), m(yi + 1, py), s);
  const d = hash(m(xi + 1, px), m(yi + 1, py), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(u: number, v: number, px: number, py: number, o: number, s: number): number {
  let t = 0;
  let a = 0.5;
  let n = 0;
  for (let i = 0; i < o; i++) {
    const f = 1 << i;
    t += a * vn(u * px * f, v * py * f, px * f, py * f, s + i);
    n += a;
    a /= 2;
  }
  return t / n;
}

function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function mk(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  return c;
}

function paint(fn: (u: number, v: number) => [number, number, number]): HTMLCanvasElement {
  const c = mk();
  const x = c.getContext('2d')!;
  const id = x.createImageData(N, N);
  const d = id.data;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const p = fn(i / N, j / N);
      const k = (j * N + i) * 4;
      d[k] = p[0];
      d[k + 1] = p[1];
      d[k + 2] = p[2];
      d[k + 3] = 255;
    }
  }
  x.putImageData(id, 0, 0);
  return c;
}

function at(f: (X: number, Y: number) => void, px: number, py: number, r: number): void {
  for (const dx of [-N, 0, N]) {
    for (const dy of [-N, 0, N]) {
      const X = px + dx;
      const Y = py + dy;
      if (X > -r && X < N + r && Y > -r && Y < N + r) f(X, Y);
    }
  }
}

function grain(c: HTMLCanvasElement, a: number): void {
  const x = c.getContext('2d')!;
  const id = x.getImageData(0, 0, N, N);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * a;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  x.putImageData(id, 0, 0);
}

const ss = (a: number, b: number, t: number): number => {
  const clamped = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return clamped * clamped * (3 - 2 * clamped);
};

export const FORTNITE_TEX_GENERATORS: Record<FortniteTextureId, () => HTMLCanvasElement> = {
  grass() {
    seed = 11;
    const c = paint((u, v) => mix([38, 104, 26], [98, 170, 40], fbm(u, v, 4, 4, 4, 1)));
    const x = c.getContext('2d')!;
    x.lineCap = 'round';
    for (let n = 0; n < 4200; n++) {
      const px = rnd() * N;
      const py = rnd() * N;
      const l = 12 + rnd() * 20;
      const a = -Math.PI / 2 + (rnd() - 0.5) * 0.9;
      const bx = (rnd() - 0.5) * 8;
      x.strokeStyle = `hsl(${80 + rnd() * 40},${60 + rnd() * 20}%,${18 + (n / 4200) * 40 + rnd() * 8}%)`;
      x.lineWidth = 1.6 + rnd() * 1.6;
      at(
        (X, Y) => {
          x.beginPath();
          x.moveTo(X, Y);
          x.quadraticCurveTo(X + bx, Y + Math.sin(a) * l * 0.5, X + Math.cos(a) * l, Y + Math.sin(a) * l);
          x.stroke();
        },
        px,
        py,
        30,
      );
    }
    for (let n = 0; n < 40; n++) {
      x.fillStyle = rnd() < 0.5 ? '#ffe45c' : '#fff';
      at(
        (X, Y) => {
          x.beginPath();
          x.arc(X, Y, 2.2, 0, 6.3);
          x.fill();
        },
        rnd() * N,
        rnd() * N,
        4,
      );
    }
    return c;
  },

  sand() {
    seed = 21;
    const c = paint((u, v) => {
      const w = fbm(u, v, 3, 3, 3, 7);
      const r = Math.sin((v * 10 + w * 2.2) * 6.2832) * 0.5 + 0.5;
      const t = fbm(u, v, 6, 6, 4, 8);
      const col = mix([214, 182, 128], [242, 218, 168], t);
      const k = 0.9 + r * 0.12;
      return [col[0] * k, col[1] * k, col[2] * k];
    });
    grain(c, 26);
    return c;
  },

  street() {
    seed = 5;
    const c = paint((u, v) => {
      const g = 60 + fbm(u, v, 6, 6, 4, 3) * 30;
      return [g, g + 1, g + 5];
    });
    const x = c.getContext('2d')!;
    x.strokeStyle = 'rgba(18,18,20,.55)';
    x.lineWidth = 1.6;
    for (let k = 0; k < 5; k++) {
      const pts: [number, number][] = [[rnd() * N, rnd() * N]];
      let a = rnd() * 6.3;
      for (let i = 0; i < 12; i++) {
        a += (rnd() - 0.5) * 1.2;
        const p = pts[i];
        pts.push([p[0] + Math.cos(a) * 14, p[1] + Math.sin(a) * 14]);
      }
      at(
        (X, Y) => {
          x.beginPath();
          pts.forEach((p, i) => {
            const px = p[0] + X - N / 2;
            const py = p[1] + Y - N / 2;
            if (i) x.lineTo(px, py);
            else x.moveTo(px, py);
          });
          x.stroke();
        },
        N / 2,
        N / 2,
        N,
      );
    }
    x.fillStyle = 'rgba(236,236,236,.92)';
    x.fillRect(22, 0, 8, N);
    x.fillRect(N - 30, 0, 8, N);
    x.fillStyle = 'rgba(255,205,40,.94)';
    for (let k = 0; k < 4; k++) x.fillRect(N / 2 - 4, k * 128 + 20, 8, 76);
    for (let n = 0; n < 3000; n++) {
      x.fillStyle = `rgba(${58 + rnd() * 14},${58 + rnd() * 14},${62 + rnd() * 14},.65)`;
      x.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 2.5, 1 + rnd() * 2.5);
    }
    grain(c, 14);
    return c;
  },

  bark() {
    seed = 31;
    const c = paint((u, v) => {
      const t = fbm(u, v, 14, 3, 4, 2);
      const g = fbm(u, v, 5, 2, 3, 4);
      const k = 0.55 + 0.45 * ss(0.35, 0.5, g);
      const col = mix([50, 33, 21], [150, 108, 66], t);
      return [col[0] * k, col[1] * k, col[2] * k];
    });
    grain(c, 14);
    return c;
  },

  leaves() {
    seed = 41;
    const c = paint((u, v) => mix([22, 78, 30], [40, 110, 40], fbm(u, v, 4, 4, 3, 5)));
    const x = c.getContext('2d')!;
    for (let n = 0; n < 1100; n++) {
      const px = rnd() * N;
      const py = rnd() * N;
      const a = rnd() * 6.3;
      const rx = 11 + rnd() * 6;
      const ry = 5 + rnd() * 3;
      const L = 20 + (n / 1100) * 38 + rnd() * 8;
      const f = `hsl(${85 + rnd() * 45},${55 + rnd() * 20}%,${L}%)`;
      at(
        (X, Y) => {
          x.save();
          x.translate(X, Y);
          x.rotate(a);
          x.fillStyle = f;
          x.beginPath();
          x.ellipse(0, 0, rx, ry, 0, 0, 6.3);
          x.fill();
          x.strokeStyle = 'rgba(0,40,0,.35)';
          x.lineWidth = 1;
          x.beginPath();
          x.moveTo(-rx, 0);
          x.lineTo(rx, 0);
          x.stroke();
          x.restore();
        },
        px,
        py,
        20,
      );
    }
    return c;
  },

  brick() {
    seed = 51;
    const c = mk();
    const x = c.getContext('2d')!;
    x.fillStyle = '#c9bdaa';
    x.fillRect(0, 0, N, N);
    for (let r = 0; r < 8; r++) {
      for (let k = 0; k < 5; k++) {
        const x0 = k * 128 + (r % 2) * 64 - 64;
        const y0 = r * 64;
        x.fillStyle = `hsl(${8 + rnd() * 14},${48 + rnd() * 14}%,${34 + rnd() * 12}%)`;
        for (const dx of [0, N]) x.fillRect(x0 + dx + 4, y0 + 4, 120, 56);
      }
    }
    const id = x.getImageData(0, 0, N, N);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - 0.5) * 26;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    }
    x.putImageData(id, 0, 0);
    return c;
  },

  siding() {
    seed = 61;
    return paint((u, v) => {
      const b = (v * 8) % 1;
      const sh = b < 0.08 ? 0.55 : b > 0.92 ? 0.8 : 0.86 + 0.14 * b;
      const gr = 0.94 + 0.06 * fbm(u, v, 2, 40, 3, 9);
      const k = sh * gr;
      const col = mix([232, 216, 182], [246, 234, 206], fbm(u, v, 3, 8, 3, 6));
      return [col[0] * k, col[1] * k, col[2] * k];
    });
  },

  roof() {
    seed = 71;
    return paint((u, v) => {
      const rr = v * 8;
      const r = Math.floor(rr);
      const fy = rr - r;
      const cc = u * 8 + (r % 2) * 0.5;
      const ci = Math.floor(cc);
      const fx = cc - ci;
      const h = hash(((ci % 8) + 8) % 8, r, 3);
      const col = mix([150, 56, 40], [190, 90, 58], h);
      let k = 0.7 + 0.35 * (1 - fy);
      if (fy > 0.86) k *= 0.55;
      if (fx < 0.05 || fx > 0.96) k *= 0.6;
      k *= 0.95 + 0.1 * fbm(u, v, 16, 16, 2, 4);
      return [col[0] * k, col[1] * k, col[2] * k];
    });
  },

  window() {
    seed = 81;
    const c = mk();
    const x = c.getContext('2d')!;
    x.fillStyle = '#f4f1ea';
    x.fillRect(0, 0, N, N);
    const g = x.createLinearGradient(0, 0, N, N);
    g.addColorStop(0, '#bfe6ff');
    g.addColorStop(0.5, '#6fb4ec');
    g.addColorStop(1, '#3a78c4');
    for (const [px, py] of [
      [44, 44],
      [272, 44],
      [44, 272],
      [272, 272],
    ]) {
      x.fillStyle = g;
      x.fillRect(px, py, 196, 196);
      x.fillStyle = 'rgba(255,255,255,.35)';
      x.beginPath();
      x.moveTo(px, py + 110);
      x.lineTo(px + 110, py);
      x.lineTo(px + 160, py);
      x.lineTo(px, py + 160);
      x.fill();
      x.strokeStyle = 'rgba(0,0,0,.25)';
      x.lineWidth = 3;
      x.strokeRect(px, py, 196, 196);
    }
    x.strokeStyle = 'rgba(0,0,0,.3)';
    x.lineWidth = 4;
    x.strokeRect(2, 2, N - 4, N - 4);
    return c;
  },
};

const _canvasCache = new Map<FortniteTextureId, HTMLCanvasElement>();
const _textureCache = new Map<string, THREE.CanvasTexture>();

const isTouchDevice = (): boolean =>
  typeof window !== 'undefined' &&
  (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));

/** Returns the exact 512x512 procedural canvas (generated once and cached for the entire session). */
export function getFortniteCanvas(id: FortniteTextureId): HTMLCanvasElement {
  let c = _canvasCache.get(id);
  if (!c) {
    c = FORTNITE_TEX_GENERATORS[id]();
    _canvasCache.set(id, c);
  }
  return c;
}

/**
 * Returns a cached GPU-ready THREE.CanvasTexture backed by the verbatim 512x512 canvas.
 * Marked with `userData.sharedFortniteTex = true` so world disposal never destroys cached VRAM assets.
 */
export function getFortniteTexture(
  id: FortniteTextureId,
  maxAniso = 4,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const key = `${id}:${repeatX}:${repeatY}`;
  const cached = _textureCache.get(key);
  if (cached) return cached;

  const canvas = getFortniteCanvas(id);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (id === 'window' && repeatX === 1 && repeatY === 1) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(isTouchDevice() ? 4 : 8, Math.max(1, maxAniso));
  tex.userData.sharedFortniteTex = true;
  tex.needsUpdate = true;
  _textureCache.set(key, tex);
  return tex;
}

/**
 * Packs a verbatim 512x512 Fortnite canvas into an RGBA Uint8Array (RGB = exact sRGB pixels, A = luminance relief)
 * at the requested resolution (`size`, e.g. 256/384/512) for fast GPU DataArrayTexture terrain splatting.
 */
export function packFortniteCanvasRgba(id: FortniteTextureId, size: number): Uint8Array {
  const src = getFortniteCanvas(id);
  let rgba: Uint8ClampedArray;
  if (size === src.width && size === src.height) {
    rgba = src.getContext('2d')!.getImageData(0, 0, size, size).data;
  } else {
    const tmp = document.createElement('canvas');
    tmp.width = tmp.height = size;
    const g = tmp.getContext('2d')!;
    g.drawImage(src, 0, 0, size, size);
    rgba = g.getImageData(0, 0, size, size).data;
  }
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    const r = rgba[o];
    const gr = rgba[o + 1];
    const b = rgba[o + 2];
    out[o] = r;
    out[o + 1] = gr;
    out[o + 2] = b;
    // Derive crisp height/relief in Alpha directly from exact texture luminance (zero alteration to RGB!)
    out[o + 3] = Math.min(255, Math.max(0, Math.round(r * 0.299 + gr * 0.587 + b * 0.114)));
  }
  return out;
}

export interface ProceduralPbrMapSet {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  metalnessMap?: THREE.DataTexture;
}

const _archPbrCache = new Map<string, ProceduralPbrMapSet>();
let _steelPbrCache: ProceduralPbrMapSet | null = null;

function finalizeLinearPbrTex(
  data: Uint8Array,
  size: number,
  maxAniso: number,
  repeatX: number,
  repeatY: number,
  clampEdge = false,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.flipY = true;
  if (clampEdge) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(isTouchDevice() ? 4 : 8, Math.max(1, maxAniso));
  tex.userData.sharedFortniteTex = true;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalBytesFromHeight(heightField: Float32Array, size: number, strength: number, tileWrap: boolean): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const sampleH = (x: number, y: number): number => {
    const cx = tileWrap ? ((x % size) + size) % size : Math.max(0, Math.min(size - 1, x));
    const cy = tileWrap ? ((y % size) + size) % size : Math.max(0, Math.min(size - 1, y));
    return heightField[cy * size + cx];
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      let nx = -dX;
      let ny = dY;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const o = (y * size + x) * 4;
      out[o] = Math.min(255, Math.max(0, Math.round((nx * 0.5 + 0.5) * 255)));
      out[o + 1] = Math.min(255, Math.max(0, Math.round((ny * 0.5 + 0.5) * 255)));
      out[o + 2] = Math.min(255, Math.max(0, Math.round((nz * 0.5 + 0.5) * 255)));
      out[o + 3] = 255;
    }
  }
  return out;
}

/**
 * Generates and caches GPU-ready procedural PBR normalMap, roughnessMap (and metalnessMap for glass/frames)
 * aligned pixel-for-pixel with the architectural albedo CanvasTexture — zero extra runtime cost per frame.
 */
export function getArchitecturalPbrMaps(
  id: FortniteTextureId,
  maxAniso = 4,
  repeatX = 1,
  repeatY = 1,
): ProceduralPbrMapSet {
  const key = `${id}:${repeatX}:${repeatY}`;
  const cached = _archPbrCache.get(key);
  if (cached) return cached;

  const srcCanvas = getFortniteCanvas(id);
  const srcCtx = srcCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, N, N).data;

  const S = 256;
  const heightField = new Float32Array(S * S);
  const roughBytes = new Uint8Array(S * S * 4);
  const needsMetal = id === 'window';
  const metalBytes = needsMetal ? new Uint8Array(S * S * 4) : null;

  for (let j = 0; j < S; j++) {
    const sy = j * 2;
    const v = j / S;
    for (let i = 0; i < S; i++) {
      const sx = i * 2;
      const u = i / S;
      const so = (sy * N + sx) * 4;
      const r = srcData[so] / 255;
      const g = srcData[so + 1] / 255;
      const b = srcData[so + 2] / 255;
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      const micro = (hash(i, j, 91) - 0.5) * 0.08;

      let hVal = lum;
      let roughVal = 0.78;
      let metalVal = 0.02;

      if (id === 'brick') {
        // Distinguish recessed light mortar joints from raised baked clay bricks
        const isMortar = b > r * 0.72 && lum > 0.62;
        if (isMortar) {
          hVal = 0.14 + micro * 0.4;
          roughVal = 0.94;
        } else {
          hVal = 0.68 + lum * 0.30 + micro;
          roughVal = 0.66 + (1.0 - lum) * 0.22 + micro * 0.5;
        }
      } else if (id === 'street') {
        // Tire-polished asphalt wheel tracks + rough cracked aggregate + semi-gloss lane markings
        const isCrack = lum < 0.19;
        const isPaint = lum > 0.68 || (r > 0.72 && g > 0.58 && b < 0.35);
        const trackL = Math.exp(-Math.pow((u - 0.27) * 7.5, 2));
        const trackR = Math.exp(-Math.pow((u - 0.73) * 7.5, 2));
        const tireWear = Math.min(1, trackL + trackR);
        const dampPatch = fbm(u, v, 4, 4, 3, 211);
        if (isCrack) {
          hVal = 0.08;
          roughVal = 0.94;
        } else if (isPaint) {
          hVal = 0.84 + micro * 0.3;
          roughVal = 0.54 + micro * 0.4;
        } else {
          hVal = 0.42 + lum * 0.45 + micro * 1.4;
          roughVal = 0.82 - tireWear * 0.28 - smoothstep(0.56, 0.82, dampPatch) * 0.18 + micro * 0.6;
        }
      } else if (id === 'siding') {
        hVal = 0.25 + lum * 0.72 + micro * 0.6;
        roughVal = 0.62 + (1.0 - lum) * 0.26 + micro * 0.4;
      } else if (id === 'roof') {
        hVal = 0.18 + lum * 0.80 + micro * 0.7;
        roughVal = 0.56 + (1.0 - lum) * 0.28 + micro * 0.4;
      } else if (id === 'window') {
        const isGlass = b > r * 1.12 && b > 0.42;
        if (isGlass) {
          hVal = 0.24;
          roughVal = 0.05;
          metalVal = 0.12;
        } else {
          hVal = 0.86 + lum * 0.10;
          roughVal = 0.66 + (1.0 - lum) * 0.16;
          metalVal = 0.24;
        }
      } else if (id === 'bark') {
        hVal = 0.15 + lum * 0.85 + micro * 0.9;
        roughVal = 0.82 + (1.0 - lum) * 0.14;
      }

      heightField[j * S + i] = Math.max(0, Math.min(1, hVal));
      const rb = Math.min(255, Math.max(0, Math.round(roughVal * 255)));
      const o = (j * S + i) * 4;
      roughBytes[o] = rb;
      roughBytes[o + 1] = rb;
      roughBytes[o + 2] = rb;
      roughBytes[o + 3] = 255;

      if (metalBytes) {
        const mb = Math.min(255, Math.max(0, Math.round(metalVal * 255)));
        metalBytes[o] = mb;
        metalBytes[o + 1] = mb;
        metalBytes[o + 2] = mb;
        metalBytes[o + 3] = 255;
      }
    }
  }

  const strengthMap: Partial<Record<FortniteTextureId, number>> = {
    brick: 3.4,
    street: 2.5,
    siding: 2.6,
    roof: 3.2,
    window: 2.2,
    bark: 3.4,
  };
  const clampEdge = id === 'window' && repeatX === 1 && repeatY === 1;
  const normalBytes = buildNormalBytesFromHeight(heightField, S, strengthMap[id] ?? 2.4, !clampEdge);

  const result: ProceduralPbrMapSet = {
    normalMap: finalizeLinearPbrTex(normalBytes, S, maxAniso, repeatX, repeatY, clampEdge),
    roughnessMap: finalizeLinearPbrTex(roughBytes, S, maxAniso, repeatX, repeatY, clampEdge),
    ...(metalBytes
      ? { metalnessMap: finalizeLinearPbrTex(metalBytes, S, maxAniso, repeatX, repeatY, clampEdge) }
      : {}),
  };
  _archPbrCache.set(key, result);
  return result;
}

/**
 * Generates and caches procedural brushed/corrugated industrial steel PBR maps
 * (normalMap + roughnessMap + metalnessMap) for hangars, bridges, pier cranes & metal architecture.
 */
export function getBrushedSteelPbrMaps(maxAniso = 4): ProceduralPbrMapSet {
  if (_steelPbrCache) return _steelPbrCache;

  const S = 256;
  const heightField = new Float32Array(S * S);
  const roughBytes = new Uint8Array(S * S * 4);
  const metalBytes = new Uint8Array(S * S * 4);

  for (let j = 0; j < S; j++) {
    const v = j / S;
    const ribWave = Math.sin(v * Math.PI * 16) * 0.5 + 0.5;
    const panelSeamY = j % 64 < 2 ? 1.0 : 0.0;
    for (let i = 0; i < S; i++) {
      const u = i / S;
      const panelSeamX = i % 128 < 2 ? 1.0 : 0.0;
      const seam = Math.max(panelSeamX, panelSeamY);
      const brush = fbm(u, v, 3, 28, 3, 173);
      const patina = fbm(u, v, 6, 6, 3, 199);

      const hVal = seam > 0.5 ? 0.12 : 0.44 + ribWave * 0.34 + brush * 0.22;
      const roughVal = seam > 0.5 ? 0.72 : 0.20 + (1.0 - brush) * 0.18 + smoothstep(0.62, 0.88, patina) * 0.24;
      const metalVal = seam > 0.5 ? 0.45 : 0.96 - smoothstep(0.64, 0.90, patina) * 0.26;

      heightField[j * S + i] = Math.max(0, Math.min(1, hVal));
      const rb = Math.min(255, Math.max(0, Math.round(roughVal * 255)));
      const mb = Math.min(255, Math.max(0, Math.round(metalVal * 255)));
      const o = (j * S + i) * 4;
      roughBytes[o] = rb;
      roughBytes[o + 1] = rb;
      roughBytes[o + 2] = rb;
      roughBytes[o + 3] = 255;
      metalBytes[o] = mb;
      metalBytes[o + 1] = mb;
      metalBytes[o + 2] = mb;
      metalBytes[o + 3] = 255;
    }
  }

  const normalBytes = buildNormalBytesFromHeight(heightField, S, 2.2, true);
  _steelPbrCache = {
    normalMap: finalizeLinearPbrTex(normalBytes, S, maxAniso, 1, 1, false),
    roughnessMap: finalizeLinearPbrTex(roughBytes, S, maxAniso, 1, 1, false),
    metalnessMap: finalizeLinearPbrTex(metalBytes, S, maxAniso, 1, 1, false),
  };
  return _steelPbrCache;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

