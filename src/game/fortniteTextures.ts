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

const _isMobileTex =
  typeof window !== 'undefined' &&
  (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));
const N = _isMobileTex ? 256 : 512;
const TEX_S = N / 512;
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
    // UE 5.9 Real-Life Natural Pasture & Soil Turf (organic earth + muted olive/emerald chlorophyll variation)
    const c = paint((u, v) => {
      const macro = fbm(u, v, 3, 3, 4, 1);
      const patch = fbm(u, v, 8, 8, 4, 19);
      const soil = ss(0.62, 0.86, fbm(u, v, 5, 5, 3, 27));
      const base = mix([46, 68, 34], [84, 106, 52], macro);
      const dry = mix(base, [104, 98, 60], patch * 0.34);
      const col = mix(dry, [76, 64, 46], soil * 0.32);
      return [col[0], col[1], col[2]];
    });
    const x = c.getContext('2d')!;
    x.lineCap = 'round';
    const bladeCount = _isMobileTex ? 1100 : 2200;
    for (let n = 0; n < bladeCount; n++) {
      const px = rnd() * N;
      const py = rnd() * N;
      const l = (9 + rnd() * 16) * TEX_S;
      const a = -Math.PI / 2 + (rnd() - 0.5) * 1.1;
      const bx = (rnd() - 0.5) * 6 * TEX_S;
      const dryBlade = rnd() < 0.16;
      const hue = dryBlade ? 42 + rnd() * 14 : 74 + rnd() * 34;
      const sat = dryBlade ? 22 + rnd() * 14 : 26 + rnd() * 20;
      const lit = 16 + (n / bladeCount) * 24 + rnd() * 7;
      x.strokeStyle = `hsl(${hue},${sat}%,${lit}%)`;
      x.lineWidth = (1.1 + rnd() * 1.3) * TEX_S;
      at(
        (X, Y) => {
          x.beginPath();
          x.moveTo(X, Y);
          x.quadraticCurveTo(X + bx, Y + Math.sin(a) * l * 0.5, X + Math.cos(a) * l, Y + Math.sin(a) * l);
          x.stroke();
        },
        px,
        py,
        24 * TEX_S,
      );
    }
    grain(c, 12);
    return c;
  },

  sand() {
    seed = 21;
    // UE 5.9 Real-Life Coastal Quartz Sand (natural mineral specks + fine wind ripples)
    const c = paint((u, v) => {
      const w = fbm(u, v, 3, 3, 3, 7);
      const r = Math.sin((v * 12 + w * 2.4) * 6.2832) * 0.5 + 0.5;
      const t = fbm(u, v, 6, 6, 4, 8);
      const damp = fbm(u, v, 2, 2, 3, 14);
      const col = mix([182, 162, 130], [216, 198, 166], t);
      const k = (0.91 + r * 0.09) * (0.92 + damp * 0.09);
      return [col[0] * k, col[1] * k, col[2] * k];
    });
    grain(c, 22);
    return c;
  },

  street() {
    seed = 5;
    // UE 5.9 Real-Life Highway Asphalt (charcoal mineral aggregate, realistic tire-wear tracks, fine bitumen cracks & weathered road paint)
    const c = paint((u, v) => {
      const agg = fbm(u, v, 10, 10, 4, 3);
      const macro = fbm(u, v, 3, 3, 3, 17);
      const trackL = Math.exp(-Math.pow((u - 0.28) * 7.2, 2));
      const trackR = Math.exp(-Math.pow((u - 0.72) * 7.2, 2));
      const wear = Math.min(1, trackL + trackR) * 9;
      const g = 50 + agg * 22 + macro * 10 - wear;
      return [g, g + 1, g + 3];
    });
    const x = c.getContext('2d')!;
    // Realistic fine tar-sealed bitumen cracks
    x.strokeStyle = 'rgba(20,21,24,.62)';
    x.lineWidth = 1.4;
    for (let k = 0; k < 7; k++) {
      const pts: [number, number][] = [[rnd() * N, rnd() * N]];
      let a = rnd() * 6.3;
      for (let i = 0; i < 14; i++) {
        a += (rnd() - 0.5) * 1.15;
        const p = pts[i];
        pts.push([p[0] + Math.cos(a) * 13, p[1] + Math.sin(a) * 13]);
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
    // Weathered realistic road edge lines & muted highway center dashes
    x.save();
    x.scale(TEX_S, TEX_S);
    x.fillStyle = 'rgba(210,208,200,.72)';
    x.fillRect(22, 0, 7, 512);
    x.fillRect(512 - 29, 0, 7, 512);
    x.fillStyle = 'rgba(208,168,58,.78)';
    for (let k = 0; k < 4; k++) x.fillRect(256 - 3.5, k * 128 + 20, 7, 74);
    x.restore();
    // Fine crushed stone aggregate grit across asphalt & over weathered paint
    const gritCount = _isMobileTex ? 850 : 1800;
    for (let n = 0; n < gritCount; n++) {
      const shade = 44 + rnd() * 42;
      x.fillStyle = `rgba(${shade},${shade},${shade + 2},.55)`;
      const sz = (1 + rnd() * 2.1) * TEX_S;
      x.fillRect(rnd() * N, rnd() * N, sz, sz);
    }
    grain(c, 16);
    return c;
  },

  bark() {
    seed = 31;
    // UE 5.9 Real-Life Furrowed Timber Bark
    const c = paint((u, v) => {
      const t = fbm(u, v, 16, 4, 4, 2);
      const g = fbm(u, v, 6, 2, 3, 4);
      const moss = ss(0.68, 0.88, fbm(u, v, 5, 5, 3, 29));
      const k = 0.48 + 0.52 * ss(0.32, 0.54, g);
      const wood = mix([48, 38, 30], [118, 96, 74], t);
      const col = mix(wood, [62, 74, 46], moss * 0.25);
      return [col[0] * k, col[1] * k, col[2] * k];
    });
    grain(c, 16);
    return c;
  },

  leaves() {
    seed = 41;
    // UE 5.9 Real-Life Natural Forest Canopy Foliage
    const c = paint((u, v) => mix([24, 52, 24], [48, 78, 36], fbm(u, v, 4, 4, 3, 5)));
    const x = c.getContext('2d')!;
    const leafCount = _isMobileTex ? 420 : 820;
    for (let n = 0; n < leafCount; n++) {
      const px = rnd() * N;
      const py = rnd() * N;
      const a = rnd() * 6.3;
      const rx = (10 + rnd() * 5.5) * TEX_S;
      const ry = (4.5 + rnd() * 2.8) * TEX_S;
      const L = 16 + (n / leafCount) * 26 + rnd() * 7;
      const f = `hsl(${82 + rnd() * 34},${28 + rnd() * 18}%,${L}%)`;
      at(
        (X, Y) => {
          x.save();
          x.translate(X, Y);
          x.rotate(a);
          x.fillStyle = f;
          x.beginPath();
          x.ellipse(0, 0, rx, ry, 0, 0, 6.3);
          x.fill();
          x.strokeStyle = 'rgba(10,24,10,.36)';
          x.lineWidth = Math.max(0.5, 0.9 * TEX_S);
          x.beginPath();
          x.moveTo(-rx, 0);
          x.lineTo(rx, 0);
          x.stroke();
          x.restore();
        },
        px,
        py,
        20 * TEX_S,
      );
    }
    return c;
  },

  brick() {
    seed = 51;
    // UE 5.9 Real-Life Kiln-Fired Architectural Brick Masonry with recessed sandy-grey mortar & weathering
    const c = mk();
    const x = c.getContext('2d')!;
    // Natural lime-cement mortar bed
    x.fillStyle = '#aba499';
    x.fillRect(0, 0, N, N);
    const rows = 12;
    const cols = 6;
    const bh = N / rows;
    const bw = N / cols;
    const mortar = 3.2;
    for (let r = 0; r < rows; r++) {
      for (let k = -1; k <= cols; k++) {
        const x0 = k * bw + (r % 2) * (bw * 0.5);
        const y0 = r * bh;
        // Authentic real-world fired clay spectrum (terracotta, burnt umber, dusty russet, kiln-charred bricks)
        const kilnDark = rnd() < 0.14;
        const hue = 11 + rnd() * 14;
        const sat = kilnDark ? 20 + rnd() * 12 : 34 + rnd() * 18;
        const lit = kilnDark ? 22 + rnd() * 8 : 30 + rnd() * 15;
        const fillCol = `hsl(${hue},${sat}%,${lit}%)`;
        for (const dx of [0, N]) {
          const rx = x0 + dx + mortar * 0.5;
          const ry = y0 + mortar * 0.5;
          const rw = bw - mortar;
          const rh = bh - mortar;
          if (rx + rw < -4 || rx > N + 4) continue;
          x.fillStyle = fillCol;
          x.fillRect(rx, ry, rw, rh);
          // Subtle top sun-catch bevel & bottom recessed shadow per brick
          x.fillStyle = 'rgba(255,244,230,0.08)';
          x.fillRect(rx, ry, rw, 2.2);
          x.fillStyle = 'rgba(18,12,8,0.22)';
          x.fillRect(rx, ry + rh - 2.6, rw, 2.6);
        }
      }
    }
    // Real-world rainwater weathering & micro-spalling grain
    const id = x.getImageData(0, 0, N, N);
    const d = id.data;
    for (let j = 0; j < N; j++) {
      const v = j / N;
      for (let i = 0; i < N; i++) {
        const u = i / N;
        const wNoise = fbm(u, v, 5, 3, 3, 59);
        const shade = 0.86 + wNoise * 0.22;
        const grit = (rnd() - 0.5) * 20;
        const o = (j * N + i) * 4;
        d[o] = Math.min(255, Math.max(0, d[o] * shade + grit));
        d[o + 1] = Math.min(255, Math.max(0, d[o + 1] * shade + grit));
        d[o + 2] = Math.min(255, Math.max(0, d[o + 2] * shade + grit));
      }
    }
    x.putImageData(id, 0, 0);
    return c;
  },

  siding() {
    seed = 61;
    // UE 5.9 Real-Life Architectural Stucco Plaster & Weathered Cast Concrete (used on real houses, walls & hangars)
    const c = paint((u, v) => {
      const macro = fbm(u, v, 3, 3, 4, 6);
      const trowel = fbm(u, v, 14, 14, 4, 9);
      const rainStreak = fbm(u, v, 18, 3, 3, 43);
      // Subtle architectural concrete/plaster form-panel seam lines every 1/4 height
      const panelV = (v * 4) % 1;
      const seam = panelV < 0.014 || panelV > 0.986 ? 0.84 : 1.0;
      const base = mix([198, 192, 182], [224, 219, 210], macro);
      const weathered = mix(base, [164, 158, 148], ss(0.58, 0.88, rainStreak) * 0.34);
      const k = seam * (0.91 + trowel * 0.14);
      return [weathered[0] * k, weathered[1] * k, weathered[2] * k];
    });
    grain(c, 14);
    return c;
  },

  roof() {
    seed = 71;
    // UE 5.9 Real-Life Weathered Ceramic Terracotta Canal Roof Tiles (deep overlap AO + natural kiln variation + lichen patina)
    const c = paint((u, v) => {
      const rows = 10;
      const cols = 12;
      const rr = v * rows;
      const r = Math.floor(rr);
      const fy = rr - r;
      const cc = u * cols + (r % 2) * 0.5;
      const ci = Math.floor(cc);
      const fx = cc - ci;
      const h = hash(((ci % cols) + cols) % cols, r, 3);
      const weather = fbm(u, v, 4, 4, 3, 79);
      // Cylindrical ceramic barrel curvature shading across each tile
      const barrel = 0.78 + 0.28 * Math.sin(fx * Math.PI);
      const overlapShadow = fy > 0.84 ? 0.52 : 0.78 + 0.24 * (1 - fy);
      const edgeGroove = fx < 0.07 || fx > 0.93 ? 0.58 : 1.0;
      const kiln = mix([118, 56, 40], [164, 86, 56], h);
      const patinated = mix(kiln, [92, 76, 62], ss(0.58, 0.86, weather) * 0.42);
      const k = barrel * overlapShadow * edgeGroove * (0.92 + 0.12 * fbm(u, v, 18, 18, 2, 4));
      return [patinated[0] * k, patinated[1] * k, patinated[2] * k];
    });
    grain(c, 12);
    return c;
  },

  window() {
    seed = 81;
    // UE 5.9 Real-Life Architectural Double-Glazed Window (dark anodized aluminum mullion frame + realistic sky-reflecting dark glazing)
    const c = mk();
    const x = c.getContext('2d')!;
    x.save();
    x.scale(TEX_S, TEX_S);
    // Anodized dark charcoal-bronze aluminum outer surround
    x.fillStyle = '#252a32';
    x.fillRect(0, 0, 512, 512);
    // Subtle brushed aluminum inner frame bevel
    x.fillStyle = '#363d47';
    x.fillRect(14, 14, 512 - 28, 512 - 28);
    // Deep realistic architectural double-pane glass (dark interior depth + subtle horizon sky reflection)
    const panes: [number, number, number, number][] = [
      [34, 34, 212, 212],
      [266, 34, 212, 212],
      [34, 266, 212, 212],
      [266, 266, 212, 212],
    ];
    for (const [px, py, pw, ph] of panes) {
      const g = x.createLinearGradient(px, py, px + pw * 0.4, py + ph);
      g.addColorStop(0, '#4f6d88');
      g.addColorStop(0.32, '#2d455b');
      g.addColorStop(0.68, '#172534');
      g.addColorStop(1, '#0d1620');
      x.fillStyle = g;
      x.fillRect(px, py, pw, ph);
      // Soft realistic sky/cloud reflection gradient across upper glass
      const refl = x.createLinearGradient(px, py, px + pw, py + ph * 0.75);
      refl.addColorStop(0, 'rgba(205,226,246,0.22)');
      refl.addColorStop(0.45, 'rgba(170,202,230,0.06)');
      refl.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = refl;
      x.fillRect(px, py, pw, ph);
      // Rubber weatherstrip gasket border around each pane
      x.strokeStyle = 'rgba(8,10,14,0.85)';
      x.lineWidth = 4;
      x.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
    }
    // Central transom & mullion shadow lines
    x.strokeStyle = 'rgba(255,255,255,0.12)';
    x.lineWidth = 2;
    x.strokeRect(16, 16, 512 - 32, 512 - 32);
    x.restore();
    grain(c, 8);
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

  const S = _isMobileTex ? 128 : 256;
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

