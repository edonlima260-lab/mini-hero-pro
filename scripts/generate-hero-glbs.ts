/**
 * Next-Gen Realistic Humanoid 3D Rigged Hero GLB Generator (Mini Hero Pro)
 *
 * Generates 15 photorealistic, anatomically sculpted, smooth-shaded rigged & animated
 * HUMAN .glb characters into public/models/heroes/*.glb with:
 *  - True smooth-shaded indexed BufferGeometries (normals computed BEFORE merging!)
 *  - Authentic human anatomy & proportions:
 *    * 40x32 sculpted human head (brow arch, orbital eye sockets, 3D sculpted eyelids,
 *      dedicated 3D glossy eyeballs on Mat_Eye, sculpted nose bridge/tip/nostrils,
 *      sculpted Cupid's-bow lips, cheekbones, jawline, chin, sculpted 3D helix ears,
 *      sternocleidomastoid neck & clavicles)
 *    * Real articulated 5-finger human hands (sculpted palm, thenar pad, 4 distinct
 *      phalanx-curled fingers + opposable thumb — bare realistic skin or fingerless
 *      tactical gloves exposing real skin fingers!)
 *    * Real anatomically curved human footwear (high-top streetwear sneakers with
 *      sculpted midsole/laces/tongue, Vibram-lugged combat boots, or sleek tailored
 *      leather dress shoes — ZERO boxy bricks!)
 *    * Layered modern human clothing (open-zip streetwear hoodies over tees, leather
 *      bomber/biker jackets, rolled-sleeve tactical combat shirts showing muscular
 *      human forearms, tailored blazers with lapels & silk ties, cargo joggers, denim)
 *    * 9 sculpted layered human hairstyles (modern fade, swept undercut, street wavy,
 *      executive part, high ponytail with bangs, commander bun, cascading waves, bob)
 *  - 7 semantic PBR material slots (Mat_Skin, Mat_Eye, Mat_Cloth, Mat_Armor, Mat_Hair,
 *    Mat_Leather, Mat_AccentHDR) with crisp 512x512 face/skin + 256x256 PBR maps
 *  - 17-bone full humanoid skeleton + 6 fluid skeletal animation clips:
 *    Idle, Run, Jump, Heal, Loot, Shoot
 *
 * Usage: npx tsx scripts/generate-hero-glbs.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// ---------------------------------------------------------------------------
// Minimal PNG encoder for Node GLTFExporter (no native canvas/sharp needed)
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, Buffer.from(data)]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, Buffer.from(data), crcBuf]);
}

function encodeRgbaToPng(rgba: Uint8Array, width: number, height: number): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    const srcStart = y * stride;
    for (let x = 0; x < stride; x++) {
      raw[rowStart + 1 + x] = rgba[srcStart + x];
    }
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0))]);
}

function installNodeGlbShims(): void {
  class FakeCanvas {
    width = 256;
    height = 256;
    private pixels: Uint8Array | null = null;

    getContext(_type: string) {
      const self = this;
      return {
        createImageData(w: number, h: number) {
          return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
        },
        putImageData(imgData: { data: Uint8ClampedArray; width: number; height: number }) {
          self.width = imgData.width;
          self.height = imgData.height;
          self.pixels = new Uint8Array(imgData.data);
        },
        drawImage(src: { data?: Uint8Array; width?: number; height?: number }) {
          if (src && src.data && src.width && src.height) {
            self.width = src.width;
            self.height = src.height;
            self.pixels = new Uint8Array(src.data);
          }
        },
        translate() {},
        scale() {},
        clearRect() {},
      };
    }

    toDataURL(_mime?: string): string {
      const data = this.pixels ?? new Uint8Array(this.width * this.height * 4);
      const png = encodeRgbaToPng(data, this.width, this.height);
      return `data:image/png;base64,${png.toString('base64')}`;
    }

    toBlob(cb: (blob: Blob) => void, mime = 'image/png'): void {
      const data = this.pixels ?? new Uint8Array(this.width * this.height * 4);
      const png = encodeRgbaToPng(data, this.width, this.height);
      cb(new Blob([new Uint8Array(png)], { type: mime }));
    }
  }

  const g = globalThis as Record<string, unknown>;
  if (!g.ImageData) {
    g.ImageData = class NodeImageData {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(dataOrWidth: Uint8ClampedArray | number, width: number, height?: number) {
        if (typeof dataOrWidth === 'number') {
          this.width = dataOrWidth;
          this.height = width;
          this.data = new Uint8ClampedArray(this.width * this.height * 4);
        } else {
          this.data = dataOrWidth;
          this.width = width;
          this.height = height ?? Math.floor(dataOrWidth.length / (width * 4));
        }
      }
    };
  }
  if (!g.document) {
    g.document = {
      createElementNS(_ns: string, tag: string) {
        if (tag === 'canvas') return new FakeCanvas();
        return {};
      },
      createElement(tag: string) {
        if (tag === 'canvas') return new FakeCanvas();
        return {};
      },
    };
  }
  if (!g.FileReader) {
    g.FileReader = class NodeFileReader {
      result: ArrayBuffer | string | null = null;
      onloadend: (() => void) | null = null;
      onload: (() => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;

      readAsArrayBuffer(blob: Blob) {
        blob
          .arrayBuffer()
          .then((buf) => {
            this.result = buf;
            this.onload?.();
            this.onloadend?.();
          })
          .catch((e) => this.onerror?.(e));
      }

      readAsDataURL(blob: Blob) {
        blob
          .arrayBuffer()
          .then((buf) => {
            const b64 = Buffer.from(buf).toString('base64');
            this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
            this.onload?.();
            this.onloadend?.();
          })
          .catch((e) => this.onerror?.(e));
      }
    };
  }
}

// ---------------------------------------------------------------------------
// High-Resolution Procedural Texture Painter (RGBA)
// ---------------------------------------------------------------------------
type RGB = [number, number, number];

function hexToRgb(hex: number): RGB {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function shadeRgb(rgb: RGB, mult: number): RGB {
  return [
    Math.max(0, Math.min(255, Math.round(rgb[0] * mult))),
    Math.max(0, Math.min(255, Math.round(rgb[1] * mult))),
    Math.max(0, Math.min(255, Math.round(rgb[2] * mult))),
  ];
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function hash2d(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

class TexturePainter {
  readonly size: number;
  readonly data: Uint8Array;

  constructor(size = 512) {
    this.size = size;
    this.data = new Uint8Array(size * size * 4);
  }

  fill(rgb: RGB): void {
    for (let i = 0; i < this.size * this.size; i++) {
      const p = i * 4;
      this.data[p] = rgb[0];
      this.data[p + 1] = rgb[1];
      this.data[p + 2] = rgb[2];
      this.data[p + 3] = 255;
    }
  }

  blendPixel(x: number, y: number, rgb: RGB, alpha = 1): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.size || iy < 0 || iy >= this.size) return;
    const p = (iy * this.size + ix) * 4;
    if (alpha >= 0.999) {
      this.data[p] = rgb[0];
      this.data[p + 1] = rgb[1];
      this.data[p + 2] = rgb[2];
      this.data[p + 3] = 255;
    } else {
      const inv = 1 - alpha;
      this.data[p] = Math.round(this.data[p] * inv + rgb[0] * alpha);
      this.data[p + 1] = Math.round(this.data[p + 1] * inv + rgb[1] * alpha);
      this.data[p + 2] = Math.round(this.data[p + 2] * inv + rgb[2] * alpha);
      this.data[p + 3] = 255;
    }
  }

  rect(x: number, y: number, w: number, h: number, rgb: RGB, alpha = 1): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.size, Math.ceil(x + w));
    const y1 = Math.min(this.size, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.blendPixel(px, py, rgb, alpha);
      }
    }
  }

  vGrad(x: number, y: number, w: number, h: number, top: RGB, bot: RGB, alpha = 1): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.size, Math.ceil(x + w));
    const y1 = Math.min(this.size, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      const t = (py - y) / Math.max(1, h - 1);
      const col = mixRgb(top, bot, t);
      for (let px = x0; px < x1; px++) {
        this.blendPixel(px, py, col, alpha);
      }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, rgb: RGB, alpha = 1, soft = 0): void {
    const x0 = Math.max(0, Math.floor(cx - rx - 2));
    const x1 = Math.min(this.size - 1, Math.ceil(cx + rx + 2));
    const y0 = Math.max(0, Math.floor(cy - ry - 2));
    const y1 = Math.min(this.size - 1, Math.ceil(cy + ry + 2));
    for (let py = y0; py <= y1; py++) {
      const dy = (py - cy) / Math.max(0.5, ry);
      for (let px = x0; px <= x1; px++) {
        const dx = (px - cx) / Math.max(0.5, rx);
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d <= 1) {
          const edge = soft > 0 ? Math.min(1, (1 - d) / soft) : 1;
          this.blendPixel(px, py, rgb, alpha * edge);
        }
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, rgb: RGB, thickness = 2, alpha = 1): void {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
    const r = Math.max(0.5, thickness * 0.5);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.ellipse(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, r, rgb, alpha, 0.35);
    }
  }

  toDataTexture(): THREE.DataTexture {
    const tex = new THREE.DataTexture(this.data, this.size, this.size, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
  }
}

// ---------------------------------------------------------------------------
// Photorealistic Human Skin, Eye, Cloth, Denim, Leather & Hair Texture Bakers
// ---------------------------------------------------------------------------

/**
 * 512x512 Photorealistic Human Skin & Face Texture.
 * Front (-Z) maps to U = 0.50 (x = 256), eye level at V = 0.49 (y = 250).
 * Real 3D glossy eyeballs sit in sculpted orbital sockets; the skin map provides
 * subtle dermal pores, subsurface cheek/nose blush, sculpted hair-stroke brows,
 * delicate lashes, realistic nostrils, Cupid's-bow lips, and optional beard/stubble.
 */
function buildFaceSkinTexture(opts: {
  skinHex: number;
  eyeHex: number;
  browHex: number;
  lipHex: number;
  isFemale?: boolean;
  stubble?: boolean;
  beard?: boolean;
  freckles?: boolean;
  scar?: boolean;
  warPaintHex?: number;
}): THREE.DataTexture {
  const S = 512;
  const p = new TexturePainter(S);
  const skin = hexToRgb(opts.skinHex);
  const skinShadow = shadeRgb(skin, 0.76);
  const skinDeep = shadeRgb(skin, 0.62);
  const skinWarm = mixRgb(skin, [216, 102, 82], 0.28);
  const skinBlush = mixRgb(skin, [224, 110, 102], opts.isFemale ? 0.32 : 0.16);
  const skinHighlight = mixRgb(skin, [255, 246, 236], 0.24);
  const brow = hexToRgb(opts.browHex);
  const lip = hexToRgb(opts.lipHex);

  // Smooth natural skin tonal base (forehead slightly sunlit, under-chin gently shaded)
  p.vGrad(0, 0, S, S, shadeRgb(skin, 0.96), shadeRgb(skin, 0.84));

  // Multi-scale organic skin micro-pores & natural dermal mottling (no plastic flat look!)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const fine = (hash2d(x, y, 17) - 0.5) * 5.2;
      const pore = (hash2d(x >> 1, y >> 1, 29) - 0.5) * 4.5;
      const mottle = Math.sin(x * 0.045) * Math.cos(y * 0.042) * 2.4;
      const delta = fine + pore + mottle;
      const idx = (y * S + x) * 4;
      p.data[idx] = Math.max(0, Math.min(255, p.data[idx] + delta));
      p.data[idx + 1] = Math.max(0, Math.min(255, p.data[idx + 1] + delta * 0.88));
      p.data[idx + 2] = Math.max(0, Math.min(255, p.data[idx + 2] + delta * 0.78));
    }
  }

  // Facial color zones (authentic human portrait undertones: warm nose/cheeks, golden forehead, cooler jaw)
  p.ellipse(256, 178, 92, 50, skinHighlight, 0.34, 0.88); // forehead key highlight
  p.ellipse(256, 282, 14, 48, skinHighlight, 0.42, 0.78); // nasal bridge highlight
  p.ellipse(256, 298, 16, 11, skinWarm, 0.28, 0.75); // warm nose tip subsurface blush
  p.ellipse(256, 314, 24, 11, skinShadow, 0.38, 0.72); // under-nose cast shadow
  p.ellipse(256, 323, 6, 9, skinShadow, 0.24, 0.65); // philtrum dimple
  p.ellipse(208, 292, 38, 28, skinBlush, opts.isFemale ? 0.34 : 0.20, 0.88); // left malar cheek warmth
  p.ellipse(304, 292, 38, 28, skinBlush, opts.isFemale ? 0.34 : 0.20, 0.88); // right malar cheek warmth
  p.ellipse(212, 282, 22, 13, skinHighlight, 0.22, 0.82); // left cheekbone specular zone
  p.ellipse(300, 282, 22, 13, skinHighlight, 0.22, 0.82); // right cheekbone specular zone
  p.ellipse(256, 366, 28, 16, skinHighlight, 0.24, 0.82); // chin highlight
  p.ellipse(256, 349, 22, 6, skinShadow, 0.28, 0.75); // mentolabial fold under lower lip
  p.ellipse(256, 405, 112, 46, skinShadow, 0.48, 0.78); // submental jaw/neck shadow

  // Subtle nasolabial contour lines
  p.line(236, 304, 224, 336, skinShadow, 3.0, 0.18);
  p.line(276, 304, 288, 336, skinShadow, 3.0, 0.18);

  // Optional subtle natural freckles across nose & upper cheeks
  if (opts.freckles) {
    const freckleCol = shadeRgb(skin, 0.64);
    for (let i = 0; i < 65; i++) {
      const fx = 192 + hash2d(i, 1, 77) * 128;
      const fy = 270 + hash2d(i, 2, 77) * 34;
      p.ellipse(fx, fy, 1.4, 1.2, freckleCol, 0.38, 0.4);
    }
  }

  // Sculpted stubble or short trimmed beard (authentic human facial hair!)
  if (opts.beard || opts.stubble) {
    const beardCol = shadeRgb(brow, 0.88);
    const density = opts.beard ? 0.62 : 0.26;
    p.ellipse(256, 358, 66, 42, beardCol, density, 0.65);
    p.ellipse(256, 323, 30, 8, beardCol, density * 0.9, 0.55); // mustache band
    const count = opts.beard ? 1600 : 750;
    for (let i = 0; i < count; i++) {
      const sx = 192 + hash2d(i, 1, 55) * 128;
      const sy = 318 + hash2d(i, 2, 55) * 70;
      // Keep lips clear
      if (Math.abs(sx - 256) < 23 && Math.abs(sy - 335) < 11) continue;
      const dx = (sx - 256) / 68;
      const dy = (sy - 356) / 44;
      if (dx * dx + dy * dy <= 1.0) {
        p.line(sx, sy, sx + (hash2d(i, 3, 55) - 0.5) * 2, sy + (opts.beard ? 4 : 2), beardCol, 1.3, opts.beard ? 0.58 : 0.36);
      }
    }
  }

  // Orbital eye socket contour, lashline, tear duct & individual eyebrow hair strokes
  // (3D glossy eyeballs sit right at these socket centers so eyelids frame them naturally!)
  for (const side of [-1, 1]) {
    const ex = 256 + side * 38;
    const ey = 252;
    const ew = opts.isFemale ? 18 : 16.5;
    const eh = opts.isFemale ? 10 : 8.5;

    // Deep soft orbital recess & under-eye shadow
    p.ellipse(ex, ey, 28, 18, skinShadow, 0.44, 0.78);
    p.ellipse(ex, ey + 11, 21, 6, skinShadow, 0.26, 0.72);
    // Dark socket recess behind 3D eyeball for zero seam artifacts
    p.ellipse(ex, ey, ew * 0.88, eh * 0.82, [28, 22, 20], 0.92, 0.25);

    // Pink inner tear-duct caruncle
    p.ellipse(ex - side * (ew - 1), ey + 1, 3.2, 2.5, [196, 116, 114], 0.82, 0.35);

    // Upper eyelid crease & lashline
    p.line(ex - ew - 2, ey - 1, ex - ew * 0.25, ey - eh - 1, [20, 16, 18], opts.isFemale ? 4.2 : 3.0, 0.94);
    p.line(ex - ew * 0.25, ey - eh - 1, ex + ew * 0.35, ey - eh - 1, [20, 16, 18], opts.isFemale ? 4.2 : 3.0, 0.94);
    p.line(ex + ew * 0.35, ey - eh - 1, ex + ew + (opts.isFemale ? 3 : 1), ey - (opts.isFemale ? 3 : 1), [20, 16, 18], opts.isFemale ? 3.8 : 2.6, 0.92);
    p.line(ex - ew * 0.72, ey - eh - 6, ex + ew * 0.72, ey - eh - 6, skinDeep, 2.0, 0.58);
    p.line(ex - ew * 0.6, ey + eh + 1, ex + ew * 0.6, ey + eh + 1, skinDeep, 1.7, 0.48);

    // Realistic Multi-Stroke Eyebrows (individual natural hairs along brow arch)
    const bxIn = ex - side * 19;
    const bxMid = ex + side * 4;
    const bxOut = ex + side * 24;
    const byIn = ey - (opts.isFemale ? 18 : 16);
    const byMid = ey - (opts.isFemale ? 23 : 20);
    const byOut = ey - (opts.isFemale ? 19 : 17);
    const browThickness = opts.isFemale ? 3.4 : 5.4;
    p.line(bxIn, byIn, bxMid, byMid, brow, browThickness, 0.52);
    p.line(bxMid, byMid, bxOut, byOut, brow, browThickness * 0.7, 0.45);
    for (let h = 0; h < 28; h++) {
      const t = h / 27;
      const hx = t < 0.55 ? bxIn + (bxMid - bxIn) * (t / 0.55) : bxMid + (bxOut - bxMid) * ((t - 0.55) / 0.45);
      const hy = t < 0.55 ? byIn + (byMid - byIn) * (t / 0.55) : byMid + (byOut - byMid) * ((t - 0.55) / 0.45);
      const hairLen = (opts.isFemale ? 4.5 : 6.2) * (1 - t * 0.38);
      p.line(hx, hy + hairLen * 0.45, hx + side * 2.5, hy - hairLen * 0.55, brow, 1.35, 0.82);
    }
  }

  // Nostrils & subtle nasal alae shadows
  p.ellipse(246, 304, 4.8, 2.7, skinDeep, 0.80, 0.38);
  p.ellipse(266, 304, 4.8, 2.7, skinDeep, 0.80, 0.38);
  p.ellipse(241, 300, 4.5, 5.5, skinShadow, 0.28, 0.65);
  p.ellipse(271, 300, 4.5, 5.5, skinShadow, 0.28, 0.65);

  // Realistic Sculpted Human Lips (Cupid's bow, vermilion border, soft vertical texture & moist sheen)
  const lipW = opts.isFemale ? 23 : 21;
  const lipY = 335;
  p.ellipse(256 - 7, lipY - 3, lipW * 0.52, opts.isFemale ? 5.8 : 4.4, shadeRgb(lip, 0.86), 0.92, 0.32);
  p.ellipse(256 + 7, lipY - 3, lipW * 0.52, opts.isFemale ? 5.8 : 4.4, shadeRgb(lip, 0.86), 0.92, 0.32);
  p.ellipse(256, lipY + 4.2, lipW * 0.84, opts.isFemale ? 6.8 : 5.2, lip, 0.94, 0.35);
  // Mouth parting crease & natural mouth corners
  p.line(256 - lipW, lipY, 256, lipY + 0.8, shadeRgb(lip, 0.42), 2.1, 0.86);
  p.line(256, lipY + 0.8, 256 + lipW, lipY, shadeRgb(lip, 0.42), 2.1, 0.86);
  p.ellipse(256 - lipW, lipY, 3, 2, skinDeep, 0.52, 0.5);
  p.ellipse(256 + lipW, lipY, 3, 2, skinDeep, 0.52, 0.5);
  // Soft moist highlight on lower lip center
  p.ellipse(256, lipY + 4.5, 11, 2.7, mixRgb(lip, [255, 242, 240], 0.55), opts.isFemale ? 0.52 : 0.25, 0.55);

  // Optional Subtle Tactical Under-Eye Paint or Battle Scar
  if (opts.warPaintHex !== undefined) {
    const wp = hexToRgb(opts.warPaintHex);
    p.line(196, 276, 230, 285, wp, 5.2, 0.70);
    p.line(316, 276, 282, 285, wp, 5.2, 0.70);
  }
  if (opts.scar) {
    p.line(292, 224, 308, 286, [158, 76, 72], 2.8, 0.72);
  }

  return p.toDataTexture();
}

/**
 * 256x256 Photorealistic 3D Human Eyeball Texture (Mat_Eye).
 * Sphere rotated so front (-Z) maps to U = 0.50 (x = 128), V = 0.50 (y = 128).
 */
function buildRealisticEyeTexture(eyeHex: number): THREE.DataTexture {
  const S = 256;
  const p = new TexturePainter(S);
  const iris = hexToRgb(eyeHex);
  const irisDark = shadeRgb(iris, 0.34);
  const irisLight = mixRgb(iris, [255, 248, 220], 0.38);

  // Off-white natural sclera with soft warm pink outer edges
  p.fill([244, 243, 241]);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (x - 128) / 128;
      const dy = (y - 128) / 128;
      const d = Math.hypot(dx, dy);
      if (d > 0.35) {
        const edgePink = Math.min(1, (d - 0.35) / 0.55) * 0.24;
        p.blendPixel(x, y, [218, 175, 172], edgePink);
      }
    }
  }

  // Subtle upper sclera shadow cast by upper eyelid
  p.vGrad(0, 0, S, 118, [188, 192, 204], [244, 243, 241], 0.32);

  // Iris centered at (128, 128) — radius ~27px on equirectangular sphere front
  const ir = 27;
  // Soft limbal ring
  p.ellipse(128, 128, ir + 2.8, ir + 2.8, irisDark, 0.96, 0.22);
  p.ellipse(128, 128, ir, ir, iris, 0.98, 0.14);

  // Radial human iris stroma fibers
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const col = i % 3 === 0 ? irisLight : i % 2 === 0 ? iris : shadeRgb(iris, 0.65);
    const r0 = 9;
    const r1 = ir - 2.5;
    p.line(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0, 128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1, col, 1.35, 0.55);
  }
  // Warm golden-amber collarette around pupil
  p.ellipse(128, 128, 14, 14, mixRgb(iris, [230, 185, 110], 0.4), 0.45, 0.55);

  // Crisp deep black pupil
  p.ellipse(128, 128, 10.5, 10.5, [10, 12, 16], 1.0, 0.14);

  // Dual specular studio catchlights (makes eyes feel genuinely alive!)
  p.ellipse(121, 121, 4.6, 4.6, [255, 255, 255], 0.98, 0.22);
  p.ellipse(135, 134, 2.2, 2.2, [232, 244, 255], 0.78, 0.25);

  return p.toDataTexture();
}

/**
 * 256x256 Realistic Human Apparel Texture (Cotton Fleece, Denim Twill, Ripstop, Suit Worsted, Leather).
 */
function buildTacticalClothTexture(opts: {
  primaryHex: number;
  secondaryHex: number;
  accentHex: number;
  isSuit?: boolean;
  isLeather?: boolean;
  isDenim?: boolean;
  camo?: boolean;
  hazardStripes?: boolean;
}): THREE.DataTexture {
  const S = 256;
  const p = new TexturePainter(S);
  const c1 = hexToRgb(opts.primaryHex);
  const c2 = hexToRgb(opts.secondaryHex);
  const acc = hexToRgb(opts.accentHex);

  p.vGrad(0, 0, S, S, shadeRgb(c1, 1.08), shadeRgb(c1, 0.84));

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = (y * S + x) * 4;
      let delta = 0;
      if (opts.isSuit) {
        const twill = ((x + y) & 3) === 0 ? 4.5 : -1.5;
        delta = twill + (hash2d(x, y, 21) - 0.5) * 3.5;
      } else if (opts.isLeather) {
        const grain = Math.sin(x * 0.48) * Math.cos(y * 0.48) * 5.2;
        delta = grain + (hash2d(x, y, 33) - 0.5) * 8.5;
      } else if (opts.isDenim) {
        const diag = ((x + y * 2) & 3) === 0 ? 6 : -3;
        const slub = (hash2d(x >> 2, y, 41) - 0.5) * 7;
        delta = diag + slub;
      } else {
        const grid = x % 8 === 0 || y % 8 === 0 ? 5.5 : 0;
        const weave = ((x ^ y) & 1) === 0 ? 2.5 : -2.5;
        delta = grid + weave + (hash2d(x, y, 11) - 0.5) * 5.5;
      }
      // Subtle organic cloth drape folds
      const fold = Math.sin(x * 0.055 + Math.sin(y * 0.03) * 1.9) * 5.5;
      const tot = delta + fold;
      p.data[idx] = Math.max(0, Math.min(255, p.data[idx] + tot));
      p.data[idx + 1] = Math.max(0, Math.min(255, p.data[idx + 1] + tot));
      p.data[idx + 2] = Math.max(0, Math.min(255, p.data[idx + 2] + tot));
    }
  }

  if (opts.camo) {
    for (let i = 0; i < 36; i++) {
      const cx = hash2d(i, 1, 71) * S;
      const cy = hash2d(i, 2, 71) * S;
      const rx = 18 + hash2d(i, 3, 71) * 34;
      const ry = 12 + hash2d(i, 4, 71) * 24;
      p.ellipse(cx, cy, rx, ry, i % 3 === 0 ? shadeRgb(c2, 0.85) : c2, 0.38, 0.35);
    }
  }

  if (!opts.isSuit) {
    // Subtle shoulder yoke & stitched garment seams
    p.rect(0, 0, S, 42, c2, 0.36);
    p.rect(0, S - 46, S, 46, shadeRgb(c2, 0.88), 0.42);
    for (const sy of [42, 128, 210]) {
      p.rect(0, sy - 1, S, 2, shadeRgb(c1, 0.56), 0.72);
      for (let x = 4; x < S; x += 10) {
        p.rect(x, sy - 4, 4, 1.5, shadeRgb(c1, 1.28), 0.48);
        p.rect(x, sy + 3, 4, 1.5, shadeRgb(c1, 1.28), 0.48);
      }
    }
    for (const sx of [64, 128, 192]) {
      p.rect(sx - 1, 0, 2, S, shadeRgb(c1, 0.56), 0.52);
    }
    // Crisp modern streetwear / tactical accent piping
    p.rect(0, 126, S, 3, acc, 0.78);
  } else {
    for (let x = 0; x < S; x += 14) {
      p.rect(x, 0, 1, S, shadeRgb(c1, 0.93), 0.42);
    }
    p.rect(127, 0, 2, S, shadeRgb(c1, 0.65), 0.48);
  }

  if (opts.hazardStripes) {
    for (let x = -32; x < S + 32; x += 22) {
      p.line(x, S - 40, x + 18, S - 22, acc, 6, 0.75);
    }
  }

  return p.toDataTexture();
}

function buildArmorTexture(opts: {
  baseHex: number;
  trimHex: number;
  accentHex: number;
  carbon?: boolean;
}): THREE.DataTexture {
  const S = 256;
  const p = new TexturePainter(S);
  const base = hexToRgb(opts.baseHex);
  const trim = hexToRgb(opts.trimHex);
  const acc = hexToRgb(opts.accentHex);

  p.vGrad(0, 0, S, S, shadeRgb(base, 1.12), shadeRgb(base, 0.84));
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = (y * S + x) * 4;
      let d = 0;
      if (opts.carbon) {
        const cell = ((x >> 2) + (y >> 2)) & 3;
        d = (cell < 2 ? 7 : -6) + (hash2d(x, y, 47) - 0.5) * 3.5;
      } else {
        d = (hash2d(x >> 3, y, 59) - 0.5) * 10 + (hash2d(x, y, 61) - 0.5) * 3.5;
      }
      p.data[idx] = Math.max(0, Math.min(255, p.data[idx] + d));
      p.data[idx + 1] = Math.max(0, Math.min(255, p.data[idx + 1] + d));
      p.data[idx + 2] = Math.max(0, Math.min(255, p.data[idx + 2] + d));
    }
  }

  for (const py of [64, 148, 212]) {
    p.rect(0, py - 2, S, 3, shadeRgb(base, 0.40), 0.85);
    p.rect(0, py + 1, S, 1.5, shadeRgb(base, 1.32), 0.65);
  }
  p.rect(0, 142, S, 4, acc, 0.85);
  p.rect(0, 216, S, 4, trim, 0.8);
  return p.toDataTexture();
}

function buildLeatherTexture(baseHex: number, stitchHex = 0x9ca3af): THREE.DataTexture {
  const S = 256;
  const p = new TexturePainter(S);
  const base = hexToRgb(baseHex);
  const stitch = hexToRgb(stitchHex);
  p.vGrad(0, 0, S, S, shadeRgb(base, 1.1), shadeRgb(base, 0.82));

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = (y * S + x) * 4;
      const pebble = (hash2d(x >> 1, y >> 1, 311) - 0.5) * 14;
      const crease = Math.sin(y * 0.24 + hash2d(x >> 3, y >> 3, 317) * 2.4) * 4.5;
      const d = pebble + crease;
      p.data[idx] = Math.max(0, Math.min(255, p.data[idx] + d));
      p.data[idx + 1] = Math.max(0, Math.min(255, p.data[idx + 1] + d));
      p.data[idx + 2] = Math.max(0, Math.min(255, p.data[idx + 2] + d));
    }
  }
  for (const sy of [64, 192]) {
    p.rect(0, sy - 1.5, S, 2.5, shadeRgb(base, 0.44), 0.82);
    for (let x = 4; x < S; x += 12) {
      p.rect(x, sy - 5, 4.5, 1.8, stitch, 0.52);
      p.rect(x, sy + 3.5, 4.5, 1.8, stitch, 0.52);
    }
  }
  return p.toDataTexture();
}

function buildHairTexture(hairHex: number, highlightHex?: number): THREE.DataTexture {
  const S = 256;
  const p = new TexturePainter(S);
  const base = hexToRgb(hairHex);
  const dark = shadeRgb(base, 0.52);
  const hi = highlightHex !== undefined ? hexToRgb(highlightHex) : mixRgb(base, [255, 250, 242], 0.34);

  p.vGrad(0, 0, S, S, dark, base);
  for (let y = 0; y < S; y++) {
    const band = Math.exp(-Math.pow((y - S * 0.42) / 52, 2));
    for (let x = 0; x < S; x++) {
      const strand = Math.sin(x * 0.85 + Math.sin(y * 0.035) * 3.0) * 0.5 + 0.5;
      const fineStrand = Math.sin(x * 2.1 + y * 0.02) * 0.5 + 0.5;
      const micro = hash2d(x >> 1, y >> 4, 83);
      const t = Math.max(0, Math.min(1, strand * 0.38 + fineStrand * 0.18 + micro * 0.28 + band * 0.42));
      const col = t > 0.62 ? mixRgb(base, hi, (t - 0.62) / 0.38) : mixRgb(dark, base, t / 0.62);
      p.blendPixel(x, y, col, 1);
    }
  }
  return p.toDataTexture();
}

// ---------------------------------------------------------------------------
// 17-Bone Humanoid Skeleton (exact bone names expected by glbCharacters.ts!)
// ---------------------------------------------------------------------------
const BONE_NAMES = [
  'Hips', // 0
  'Spine', // 1
  'Chest', // 2
  'Neck', // 3
  'Head', // 4
  'LeftUpperArm', // 5
  'LeftForearm', // 6
  'LeftHand', // 7
  'RightUpperArm', // 8
  'RightForearm', // 9
  'RightHand', // 10
  'LeftThigh', // 11
  'LeftShin', // 12
  'LeftFoot', // 13
  'RightThigh', // 14
  'RightShin', // 15
  'RightFoot', // 16
] as const;

const BONE_IDX: Record<(typeof BONE_NAMES)[number], number> = {
  Hips: 0,
  Spine: 1,
  Chest: 2,
  Neck: 3,
  Head: 4,
  LeftUpperArm: 5,
  LeftForearm: 6,
  LeftHand: 7,
  RightUpperArm: 8,
  RightForearm: 9,
  RightHand: 10,
  LeftThigh: 11,
  LeftShin: 12,
  LeftFoot: 13,
  RightThigh: 14,
  RightShin: 15,
  RightFoot: 16,
};

type BoneName = (typeof BONE_NAMES)[number];

function buildHeroSkeleton(): { bones: THREE.Bone[]; skeleton: THREE.Skeleton; hips: THREE.Bone } {
  const b = (name: BoneName, x: number, y: number, z: number): THREE.Bone => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    return bone;
  };

  const hips = b('Hips', 0, 0.94, 0);
  const spine = b('Spine', 0, 0.16, 0);
  const chest = b('Chest', 0, 0.24, 0);
  const neck = b('Neck', 0, 0.22, 0);
  const head = b('Head', 0, 0.11, 0);

  const lUpper = b('LeftUpperArm', 0.23, 0.16, 0);
  const lFore = b('LeftForearm', 0, -0.28, 0);
  const lHand = b('LeftHand', 0, -0.26, 0);

  const rUpper = b('RightUpperArm', -0.23, 0.16, 0);
  const rFore = b('RightForearm', 0, -0.28, 0);
  const rHand = b('RightHand', 0, -0.26, 0);

  const lThigh = b('LeftThigh', 0.105, -0.04, 0);
  const lShin = b('LeftShin', 0, -0.43, 0);
  const lFoot = b('LeftFoot', 0, -0.41, 0);

  const rThigh = b('RightThigh', -0.105, -0.04, 0);
  const rShin = b('RightShin', 0, -0.43, 0);
  const rFoot = b('RightFoot', 0, -0.41, 0);

  hips.add(spine, lThigh, rThigh);
  spine.add(chest);
  chest.add(neck, lUpper, rUpper);
  neck.add(head);
  lUpper.add(lFore);
  lFore.add(lHand);
  rUpper.add(rFore);
  rFore.add(rHand);
  lThigh.add(lShin);
  lShin.add(lFoot);
  rThigh.add(rShin);
  rShin.add(rFoot);

  hips.updateMatrixWorld(true);
  const bones = [
    hips, spine, chest, neck, head,
    lUpper, lFore, lHand,
    rUpper, rFore, rHand,
    lThigh, lShin, lFoot,
    rThigh, rShin, rFoot,
  ];
  return { bones, skeleton: new THREE.Skeleton(bones), hips };
}

// ---------------------------------------------------------------------------
// Multi-Material Smooth-Shaded Indexed Geometry System (7 Semantic Slots!)
// ---------------------------------------------------------------------------
type MatSlot = 'skin' | 'eye' | 'cloth' | 'armor' | 'hair' | 'leather' | 'emissive';

interface SkinnedPart {
  geo: THREE.BufferGeometry;
  slot: MatSlot;
  bone: BoneName;
  boneB?: BoneName;
  blendStartY?: number;
  blendEndY?: number;
}

function mergeSlotParts(parts: SkinnedPart[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;

  let totalVerts = 0;
  let totalIndices = 0;

  const prepared = parts.map((p) => {
    const g = p.geo.clone();
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    const posCount = g.attributes.position.count;
    const idxAttr = g.index;
    const indexCount = idxAttr ? idxAttr.count : posCount;
    totalVerts += posCount;
    totalIndices += indexCount;
    return { g, p, posCount, indexCount };
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const skinIndices = new Uint16Array(totalVerts * 4);
  const skinWeights = new Float32Array(totalVerts * 4);
  const indices = new Uint32Array(totalIndices);

  let vOff = 0;
  let iOff = 0;

  for (const { g, p, posCount, indexCount } of prepared) {
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    const uv = g.attributes.uv;
    const boneAIdx = BONE_IDX[p.bone];
    const boneBIdx = p.boneB ? BONE_IDX[p.boneB] : boneAIdx;
    const hasBlend = Boolean(p.boneB && p.blendStartY !== undefined && p.blendEndY !== undefined);

    for (let i = 0; i < posCount; i++) {
      const vi = vOff + i;
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);

      positions[vi * 3] = vx;
      positions[vi * 3 + 1] = vy;
      positions[vi * 3 + 2] = vz;

      let nx = nrm.getX(i);
      let ny = nrm.getY(i);
      let nz = nrm.getZ(i);
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen > 1e-6) {
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;
      } else {
        nx = 0;
        ny = 1;
        nz = 0;
      }
      normals[vi * 3] = nx;
      normals[vi * 3 + 1] = ny;
      normals[vi * 3 + 2] = nz;

      if (uv) {
        uvs[vi * 2] = uv.getX(i);
        uvs[vi * 2 + 1] = uv.getY(i);
      }

      if (hasBlend) {
        const t = Math.max(0, Math.min(1, (vy - p.blendStartY!) / (p.blendEndY! - p.blendStartY!)));
        skinIndices[vi * 4] = boneAIdx;
        skinIndices[vi * 4 + 1] = boneBIdx;
        skinWeights[vi * 4] = 1 - t;
        skinWeights[vi * 4 + 1] = t;
      } else {
        skinIndices[vi * 4] = boneAIdx;
        skinWeights[vi * 4] = 1;
      }
    }

    if (g.index) {
      const idxArr = g.index.array;
      for (let i = 0; i < indexCount; i++) {
        indices[iOff + i] = idxArr[i] + vOff;
      }
    } else {
      for (let i = 0; i < posCount; i++) {
        indices[iOff + i] = vOff + i;
      }
    }

    vOff += posCount;
    iOff += indexCount;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

// ---------------------------------------------------------------------------
// Organic Humanoid Sculpting Primitives (ZERO Boxy Blocks!)
// ---------------------------------------------------------------------------

/** Smooth sculpted organic lathe with elliptical cross-section & optional anatomical wave */
function buildSculptedLathe(
  profile: Array<{ y: number; rx: number; rz: number; zOff?: number; xOff?: number }>,
  radialSegs = 26,
  cx = 0,
  cz = 0,
  deform?: (x: number, y: number, z: number, angle: number, row: number) => [number, number, number],
): THREE.BufferGeometry {
  const pts = profile.map((p) => new THREE.Vector2(Math.max(0.002, p.rx), p.y));
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  const pos = geo.attributes.position;
  const rows = profile.length;
  for (let i = 0; i < pos.count; i++) {
    const rIdx = i % rows;
    const pr = profile[rIdx];
    const x0 = pos.getX(i);
    const y0 = pos.getY(i);
    const z0 = pos.getZ(i);
    const scaleZ = pr.rz / Math.max(0.002, pr.rx);
    let x = x0 + (pr.xOff ?? 0) + cx;
    let y = y0;
    let z = z0 * scaleZ + (pr.zOff ?? 0) + cz;
    if (deform) {
      const ang = Math.atan2(z0, x0);
      [x, y, z] = deform(x, y, z, ang, rIdx);
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Smooth organic curved tapered tube (for hair locks, collars, jacket lapels, fingers, straps) */
function buildTaperedTube(
  points: Array<[number, number, number]>,
  radii: number[],
  tubularSegs = 16,
  radialSegs = 10,
  scaleX = 1,
  scaleZ = 1,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2])));
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const ringVerts = radialSegs + 1;
  const vertCount = (tubularSegs + 1) * ringVerts + 2; // +2 for smooth tip caps
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();

  const sampleRadius = (t: number): number => {
    if (radii.length === 1) return radii[0];
    const f = t * (radii.length - 1);
    const i0 = Math.min(radii.length - 1, Math.floor(f));
    const i1 = Math.min(radii.length - 1, i0 + 1);
    const frac = f - i0;
    return radii[i0] + (radii[i1] - radii[i0]) * frac;
  };

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, P);
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);
    const r = sampleRadius(t);
    for (let j = 0; j <= radialSegs; j++) {
      const v = (j / radialSegs) * Math.PI * 2;
      const cosV = Math.cos(v) * r * scaleX;
      const sinV = Math.sin(v) * r * scaleZ;
      const vi = i * ringVerts + j;
      positions[vi * 3] = P.x + cosV * N.x + sinV * B.x;
      positions[vi * 3 + 1] = P.y + cosV * N.y + sinV * B.y;
      positions[vi * 3 + 2] = P.z + cosV * N.z + sinV * B.z;
      uvs[vi * 2] = j / radialSegs;
      uvs[vi * 2 + 1] = t;
    }
  }

  // Start & end cap centers
  const startCapIdx = (tubularSegs + 1) * ringVerts;
  const endCapIdx = startCapIdx + 1;
  curve.getPointAt(0, P);
  positions[startCapIdx * 3] = P.x;
  positions[startCapIdx * 3 + 1] = P.y;
  positions[startCapIdx * 3 + 2] = P.z;
  uvs[startCapIdx * 2] = 0.5;
  uvs[startCapIdx * 2 + 1] = 0;

  curve.getPointAt(1, P);
  positions[endCapIdx * 3] = P.x;
  positions[endCapIdx * 3 + 1] = P.y;
  positions[endCapIdx * 3 + 2] = P.z;
  uvs[endCapIdx * 2] = 0.5;
  uvs[endCapIdx * 2 + 1] = 1;

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ringVerts + j;
      const b = (i + 1) * ringVerts + j;
      const c = (i + 1) * ringVerts + (j + 1);
      const d = i * ringVerts + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }
  for (let j = 0; j < radialSegs; j++) {
    indices.push(startCapIdx, j + 1, j);
    const lastRing = tubularSegs * ringVerts;
    indices.push(endCapIdx, lastRing + j, lastRing + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth rounded organic contoured pad/panel (curved elliptical dome — never a boxy brick!) */
function buildContouredShell(
  rx: number,
  ry: number,
  rz: number,
  x: number,
  y: number,
  z: number,
  rxRot = 0,
  ryRot = 0,
  rzRot = 0,
  segs = 16,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, segs, Math.max(10, Math.round(segs * 0.75)));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    // Superellipsoid softening gives tailored contoured edges instead of raw sphere or square block
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const sx = Math.sign(vx) * Math.pow(Math.abs(vx), 0.78) * rx;
    const sy = Math.sign(vy) * Math.pow(Math.abs(vy), 0.78) * ry;
    const sz = Math.sign(vz) * Math.pow(Math.abs(vz), 0.82) * rz;
    pos.setXYZ(i, sx, sy, sz);
  }
  if (rxRot) geo.rotateX(rxRot);
  if (ryRot) geo.rotateY(ryRot);
  if (rzRot) geo.rotateZ(rzRot);
  geo.translate(x, y, z);
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-Detail Sculpted Human Head (40x32 smooth mesh) facing -Z.
 * Deep orbital sockets, sculpted brow ridge, cheekbones, 3D nose bridge/tip/nostril wings,
 * philtrum, sculpted Cupid's-bow upper & lower lips, chin, tapered jawline & cranial dome.
 * UV aligned so front (-Z) maps to U = 0.50, eye line at V = 0.49!
 */
function buildSculptedHumanHead(opts: {
  isFemale?: boolean;
  centerY?: number;
  scale?: number;
}): THREE.BufferGeometry {
  const cy = opts.centerY ?? 1.725;
  const s = opts.scale ?? 1.0;
  const fem = Boolean(opts.isFemale);

  const geo = new THREE.SphereGeometry(0.118 * s, 40, 32);
  geo.rotateY(Math.PI * 0.5);

  const uvAttr = geo.attributes.uv;
  for (let i = 0; i < uvAttr.count; i++) {
    uvAttr.setY(i, 1 - uvAttr.getY(i));
  }

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / (0.118 * s);
    const ny = y / (0.118 * s);
    const nz = z / (0.118 * s);

    // Authentic human cranial proportions
    y *= 1.19;
    x *= fem ? 0.90 : 0.95;
    z *= 1.05;

    // Occipital back-of-head fullness (+Z)
    if (nz > 0.12 && ny > -0.25) {
      z += 0.014 * s * Math.max(0, nz) * Math.max(0, 1 - Math.abs(ny - 0.24));
    }

    // Temple slight inward taper for natural realistic head contour
    const temple = Math.exp(-Math.pow((Math.abs(nx) - 0.85) / 0.25, 2) - Math.pow((ny - 0.16) / 0.24, 2));
    x *= 1 - 0.045 * temple;

    // Sculpted Jawline & Chin (y < 0)
    if (ny < 0) {
      const jawT = Math.min(1, -ny);
      const taper = fem ? 1 - jawT * 0.36 : 1 - jawT * 0.23;
      x *= taper;
      // Subtle mandibular angle for strong realistic male jaw
      if (!fem && ny < -0.28 && ny > -0.68 && nz > -0.35 && nz < 0.35) {
        const jawCorner = Math.exp(-Math.pow((ny + 0.48) / 0.16, 2));
        x *= 1 + 0.065 * jawCorner;
      }
      // Defined chin protrusion forward (-Z)
      if (nz < -0.18 && ny < -0.52) {
        const chinMask = Math.max(0, (-ny - 0.52) / 0.48) * Math.max(0, 1 - Math.abs(nx) * 2.0);
        z -= (fem ? 0.015 : 0.020) * s * chinMask;
        y -= 0.011 * s * chinMask;
      }
    }

    // Front Face Anatomical Landmarks (nz < -0.18)
    if (nz < -0.18) {
      const frontMask = Math.max(0, (-nz - 0.18) / 0.82);

      // Brow ridge prominence
      const browBand = Math.exp(-Math.pow((ny - 0.23) / 0.13, 2)) * Math.max(0, 1 - Math.abs(nx) * 1.12);
      z -= (fem ? 0.006 : 0.012) * s * browBand * frontMask;

      // Sculpted Orbital Eye Sockets (recessed so real 3D eyeballs sit naturally inside!)
      const eyeSocketL = Math.exp(-Math.pow((nx - 0.30) / 0.165, 2) - Math.pow((ny - 0.03) / 0.11, 2));
      const eyeSocketR = Math.exp(-Math.pow((nx + 0.30) / 0.165, 2) - Math.pow((ny - 0.03) / 0.11, 2));
      z += 0.014 * s * (eyeSocketL + eyeSocketR) * frontMask;

      // Sculpted Upper & Lower Eyelid Folds framing the eye sockets
      const lidTopL = Math.exp(-Math.pow((nx - 0.30) / 0.15, 2) - Math.pow((ny - 0.105) / 0.042, 2));
      const lidTopR = Math.exp(-Math.pow((nx + 0.30) / 0.15, 2) - Math.pow((ny - 0.105) / 0.042, 2));
      const lidBotL = Math.exp(-Math.pow((nx - 0.30) / 0.14, 2) - Math.pow((ny + 0.045) / 0.038, 2));
      const lidBotR = Math.exp(-Math.pow((nx + 0.30) / 0.14, 2) - Math.pow((ny + 0.045) / 0.038, 2));
      z -= (0.0065 * (lidTopL + lidTopR) + 0.004 * (lidBotL + lidBotR)) * s * frontMask;

      // Sculpted Zygomatic Cheekbones
      const cheekL = Math.exp(-Math.pow((nx - 0.45) / 0.21, 2) - Math.pow((ny + 0.15) / 0.16, 2));
      const cheekR = Math.exp(-Math.pow((nx + 0.45) / 0.21, 2) - Math.pow((ny + 0.15) / 0.16, 2));
      z -= (fem ? 0.009 : 0.008) * s * (cheekL + cheekR) * frontMask;

      // Sculpted 3D Nose Bridge, Dorsum, Tip & Nostril Wings
      const noseX = Math.exp(-Math.pow(nx / 0.095, 2));
      const noseY = ny > -0.27 && ny < 0.17 ? Math.sin(((ny + 0.27) / 0.44) * Math.PI) : 0;
      const noseTip = Math.exp(-Math.pow((ny + 0.16) / 0.075, 2)) * Math.exp(-Math.pow(nx / 0.11, 2));
      const alaL = Math.exp(-Math.pow((nx - 0.12) / 0.055, 2) - Math.pow((ny + 0.20) / 0.055, 2));
      const alaR = Math.exp(-Math.pow((nx + 0.12) / 0.055, 2) - Math.pow((ny + 0.20) / 0.055, 2));
      z -= (0.016 * noseY * noseX + 0.015 * noseTip + 0.006 * (alaL + alaR)) * s * frontMask;

      // Sculpted Philtrum Recess & Full 3D Upper/Lower Lips
      const philtrum = Math.exp(-Math.pow(nx / 0.045, 2) - Math.pow((ny + 0.29) / 0.048, 2));
      z += 0.003 * s * philtrum * frontMask;

      const lipX = Math.exp(-Math.pow(nx / 0.185, 2));
      const upperLip = Math.exp(-Math.pow((ny + 0.365) / 0.052, 2));
      const lipPart = Math.exp(-Math.pow((ny + 0.415) / 0.022, 2));
      const lowerLip = Math.exp(-Math.pow((ny + 0.46) / 0.058, 2));
      const lipFull = fem ? 1.15 : 0.96;
      z -= (0.0105 * upperLip * lipFull - 0.005 * lipPart + 0.0095 * lowerLip * lipFull) * s * lipX * frontMask;
    }

    pos.setXYZ(i, x, y + cy, z - 0.005);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds 3D Glossy Realistic Human Eyeballs (Mat_Eye) nestled precisely inside the sculpted orbital sockets!
 */
function addRealisticHumanEyes(parts: SkinnedPart[], opts: { isFemale?: boolean; centerY?: number; scale?: number } = {}): void {
  const cy = opts.centerY ?? 1.725;
  const s = opts.scale ?? 1.0;
  const fem = Boolean(opts.isFemale);
  const eyeX = (fem ? 0.033 : 0.035) * s;
  const eyeY = cy + 0.005 * s;
  const eyeZ = -0.1055 * s;
  const eyeR = (fem ? 0.0145 : 0.0138) * s;

  for (const side of [-1, 1]) {
    const ball = new THREE.SphereGeometry(eyeR, 18, 14);
    // Align sphere U=0.5 (iris center) directly forward toward -Z!
    ball.rotateY(Math.PI * 0.5);
    const uvAttr = ball.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setY(i, 1 - uvAttr.getY(i));
    }
    ball.scale(1.02, 0.98, 0.92);
    ball.translate(side * eyeX, eyeY, eyeZ);
    ball.computeVertexNormals();
    parts.push({ geo: ball, slot: 'eye', bone: 'Head' });
  }
}

/** Sculpted 3D Anatomical Human Ears (Helix rim + Earlobe + Inner Concha) */
function addSculptedEars(parts: SkinnedPart[], cy = 1.715, scale = 1.0): void {
  for (const side of [-1, 1]) {
    const base = new THREE.SphereGeometry(0.022 * scale, 14, 12);
    base.scale(0.36, 1.32, 0.72);
    base.rotateY(side * 0.28);
    base.rotateZ(side * -0.12);
    base.translate(side * 0.106 * scale, cy - 0.008, 0.012);
    base.computeVertexNormals();
    parts.push({ geo: base, slot: 'skin', bone: 'Head' });

    // Curved outer helix rim for authentic ear silhouette
    const helix = buildTaperedTube(
      [
        [side * 0.104 * scale, cy + 0.016 * scale, -0.002],
        [side * 0.114 * scale, cy + 0.020 * scale, 0.014],
        [side * 0.115 * scale, cy - 0.005 * scale, 0.024],
        [side * 0.108 * scale, cy - 0.028 * scale, 0.016],
        [side * 0.100 * scale, cy - 0.032 * scale, 0.004],
      ],
      [0.0045 * scale, 0.0055 * scale, 0.005 * scale, 0.006 * scale, 0.0055 * scale],
      12,
      7,
    );
    parts.push({ geo: helix, slot: 'skin', bone: 'Head' });
  }
}

/**
 * 9 Realistic Layered Human Hairstyles (ZERO helmets hiding faces!)
 */
type HairStyle =
  | 'modern_fade'
  | 'undercut_swept'
  | 'street_wavy'
  | 'executive_part'
  | 'buzz_tactical'
  | 'ponytail_swept'
  | 'bun_commander'
  | 'corsair_layered'
  | 'bob_tactical';

function addSculptedHair(parts: SkinnedPart[], style: HairStyle): void {
  // Close-fitted cranial hair scalp covering crown, temples & nape (never covers face/eyes!)
  const cap = new THREE.SphereGeometry(0.127, 28, 20, -0.14 * Math.PI, 1.28 * Math.PI, 0.0, 0.62 * Math.PI);
  const cp = cap.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    cp.setXYZ(i, cp.getX(i) * 0.96, cp.getY(i) * 1.18 + 1.74, cp.getZ(i) * 1.07 + 0.008);
  }
  cap.computeVertexNormals();
  parts.push({ geo: cap, slot: 'hair', bone: 'Head' });

  const crown = new THREE.SphereGeometry(0.123, 24, 16, 0, Math.PI * 2, 0, 0.43 * Math.PI);
  crown.scale(0.95, 1.12, 1.06);
  crown.translate(0, 1.746, 0.004);
  crown.computeVertexNormals();
  parts.push({ geo: crown, slot: 'hair', bone: 'Head' });

  if (style === 'modern_fade' || style === 'buzz_tactical') {
    // Textured athletic modern top fade with natural front quiff strands
    const vol = style === 'buzz_tactical' ? 0.65 : 1.0;
    const strands: Array<Array<[number, number, number]>> = [
      [[0.0, 1.855, 0.06], [0.0, 1.885, -0.02], [-0.01, 1.865, -0.095]],
      [[-0.042, 1.845, 0.05], [-0.048, 1.872, -0.025], [-0.055, 1.848, -0.092]],
      [[0.042, 1.845, 0.05], [0.048, 1.872, -0.025], [0.055, 1.848, -0.092]],
      [[-0.078, 1.825, 0.02], [-0.085, 1.838, -0.04], [-0.088, 1.815, -0.085]],
      [[0.078, 1.825, 0.02], [0.085, 1.838, -0.04], [0.088, 1.815, -0.085]],
    ];
    for (const c of strands) {
      parts.push({ geo: buildTaperedTube(c, [0.018 * vol, 0.024 * vol, 0.013 * vol], 12, 8), slot: 'hair', bone: 'Head' });
    }
  } else if (style === 'undercut_swept') {
    // Sleek modern brushed-back undercut with volumetric swept crown
    const locks: Array<Array<[number, number, number]>> = [
      [[0.0, 1.835, -0.105], [0.0, 1.895, -0.04], [0.0, 1.875, 0.07], [0.0, 1.80, 0.12]],
      [[-0.045, 1.83, -0.098], [-0.055, 1.885, -0.03], [-0.05, 1.86, 0.075]],
      [[0.045, 1.83, -0.098], [0.055, 1.885, -0.03], [0.05, 1.86, 0.075]],
      [[-0.082, 1.81, -0.072], [-0.095, 1.84, 0.0], [-0.082, 1.81, 0.085]],
      [[0.082, 1.81, -0.072], [0.095, 1.84, 0.0], [0.082, 1.81, 0.085]],
    ];
    for (const c of locks) {
      parts.push({ geo: buildTaperedTube(c, [0.015, 0.026, 0.022, 0.014], 14, 8), slot: 'hair', bone: 'Head' });
    }
  } else if (style === 'street_wavy') {
    // Textured wavy modern urban haircut framing forehead & temples
    const locks: Array<Array<[number, number, number]>> = [
      [[0.01, 1.87, 0.02], [-0.02, 1.885, -0.06], [-0.052, 1.825, -0.122]],
      [[0.03, 1.865, 0.01], [0.045, 1.875, -0.065], [0.032, 1.815, -0.124]],
      [[-0.035, 1.855, 0.0], [-0.082, 1.835, -0.075], [-0.105, 1.765, -0.102]],
      [[0.062, 1.85, 0.0], [0.098, 1.825, -0.065], [0.114, 1.755, -0.088]],
      [[0.0, 1.88, 0.05], [0.0, 1.905, -0.02], [-0.008, 1.86, -0.105]],
      [[-0.07, 1.81, 0.05], [-0.108, 1.76, 0.06], [-0.102, 1.69, 0.065]],
      [[0.07, 1.81, 0.05], [0.108, 1.76, 0.06], [0.102, 1.69, 0.065]],
    ];
    for (const c of locks) {
      parts.push({ geo: buildTaperedTube(c, [0.018, 0.025, 0.012], 12, 8), slot: 'hair', bone: 'Head' });
    }
  } else if (style === 'executive_part') {
    // Crisp tailored side-parted executive haircut
    const pomp = buildTaperedTube(
      [
        [0.078, 1.815, -0.082],
        [0.03, 1.875, -0.092],
        [-0.042, 1.882, -0.052],
        [-0.078, 1.852, 0.04],
      ],
      [0.018, 0.030, 0.028, 0.018],
      16,
      10,
    );
    parts.push({ geo: pomp, slot: 'hair', bone: 'Head' });
    const sideSweep = buildTaperedTube(
      [
        [-0.058, 1.852, -0.076],
        [-0.102, 1.812, -0.038],
        [-0.116, 1.752, 0.028],
      ],
      [0.018, 0.022, 0.014],
      12,
      8,
    );
    parts.push({ geo: sideSweep, slot: 'hair', bone: 'Head' });
  } else if (style === 'ponytail_swept' || style === 'bun_commander') {
    // Soft feminine framing side bangs & wisps
    const bangCurves: Array<Array<[number, number, number]>> = [
      [[0.02, 1.852, -0.048], [-0.042, 1.832, -0.114], [-0.094, 1.76, -0.104], [-0.114, 1.665, -0.054]],
      [[0.03, 1.852, -0.04], [0.08, 1.822, -0.104], [0.112, 1.74, -0.08], [0.118, 1.655, -0.036]],
      [[-0.01, 1.862, -0.058], [-0.058, 1.805, -0.120], [-0.082, 1.735, -0.114]],
      [[0.05, 1.852, -0.058], [0.022, 1.805, -0.122], [-0.022, 1.762, -0.120]],
    ];
    for (const c of bangCurves) {
      parts.push({ geo: buildTaperedTube(c, [0.016, 0.022, 0.016, 0.008], 14, 8), slot: 'hair', bone: 'Head' });
    }
    if (style === 'ponytail_swept') {
      const tie = new THREE.TorusGeometry(0.028, 0.0075, 8, 16);
      tie.rotateX(Math.PI * 0.32);
      tie.translate(0, 1.76, 0.135);
      parts.push({ geo: tie, slot: 'leather', bone: 'Head' });

      const tailOffsets: Array<[number, number, number]> = [
        [0, 0, 0.028],
        [-0.022, -0.01, 0.020],
        [0.022, -0.01, 0.020],
        [0, -0.024, 0.022],
      ];
      for (const [ox, oy, rad] of tailOffsets) {
        const tail = buildTaperedTube(
          [
            [ox * 0.45, 1.765 + oy, 0.13],
            [ox * 1.1, 1.725 + oy, 0.215],
            [ox * 1.35, 1.585 + oy, 0.242],
            [ox * 1.0, 1.44 + oy, 0.212],
          ],
          [rad * 0.72, rad * 1.05, rad * 0.85, rad * 0.28],
          16,
          8,
        );
        parts.push({ geo: tail, slot: 'hair', bone: 'Head', boneB: 'Chest', blendStartY: 1.44, blendEndY: 1.64 });
      }
    } else {
      const bun = new THREE.SphereGeometry(0.060, 18, 14);
      bun.scale(1.04, 0.88, 0.96);
      bun.translate(0, 1.822, 0.118);
      bun.computeVertexNormals();
      parts.push({ geo: bun, slot: 'hair', bone: 'Head' });

      const clip = new THREE.TorusGeometry(0.055, 0.007, 8, 20);
      clip.rotateX(Math.PI * 0.35);
      clip.translate(0, 1.805, 0.11);
      parts.push({ geo: clip, slot: 'emissive', bone: 'Head' });
    }
  } else if (style === 'corsair_layered' || style === 'bob_tactical') {
    const lenY = style === 'bob_tactical' ? 1.61 : 1.51;
    const locks: Array<Array<[number, number, number]>> = [
      [[0.04, 1.86, -0.04], [-0.04, 1.82, -0.118], [-0.096, 1.73, -0.114], [-0.114, lenY + 0.04, -0.055]],
      [[0.05, 1.85, -0.03], [0.095, 1.80, -0.098], [0.122, 1.69, -0.058], [0.128, lenY + 0.02, -0.02]],
      [[-0.08, 1.80, 0.01], [-0.130, 1.69, -0.015], [-0.132, lenY + 0.01, 0.02]],
      [[0.08, 1.80, 0.01], [0.130, 1.69, -0.015], [0.132, lenY + 0.01, 0.02]],
      [[0.0, 1.82, 0.09], [0.0, 1.68, 0.142], [0.0, lenY, 0.138]],
      [[-0.055, 1.80, 0.08], [-0.075, 1.67, 0.135], [-0.082, lenY + 0.01, 0.126]],
      [[0.055, 1.80, 0.08], [0.075, 1.67, 0.135], [0.082, lenY + 0.01, 0.126]],
    ];
    for (const c of locks) {
      parts.push({ geo: buildTaperedTube(c, [0.018, 0.026, 0.021, 0.010], 14, 8), slot: 'hair', bone: 'Head' });
    }
  }
}

// ---------------------------------------------------------------------------
// REALISTIC 5-FINGER HUMAN HAND BUILDER (Zero Boxy Mittens!)
// ---------------------------------------------------------------------------
function addRealisticHumanHand(
  parts: SkinnedPart[],
  opts: {
    side: 1 | -1; // 1 = Left (+X), -1 = Right (-X)
    ax: number;
    armS: number;
    handBone: BoneName;
    gloveStyle: 'bare_skin' | 'fingerless_tactical' | 'fitted_leather';
  },
): void {
  const { side, ax, armS, handBone, gloveStyle } = opts;
  const palmSlot: MatSlot = gloveStyle === 'bare_skin' ? 'skin' : 'leather';
  const fingerSlot: MatSlot = gloveStyle === 'fitted_leather' ? 'leather' : 'skin';

  // 1. Contoured Anatomical Palm (tapered wrist -> metacarpal arch -> knuckle ridge)
  const palm = buildSculptedLathe(
    [
      { y: 0.858, rx: 0.016 * armS, rz: 0.034 * armS, zOff: -0.008 },
      { y: 0.882, rx: 0.018 * armS, rz: 0.039 * armS, zOff: -0.006 },
      { y: 0.912, rx: 0.017 * armS, rz: 0.036 * armS, zOff: -0.002 },
      { y: 0.935, rx: 0.024 * armS, rz: 0.028 * armS, zOff: 0.0 },
    ],
    16,
    ax,
    0,
  );
  parts.push({ geo: palm, slot: palmSlot, bone: handBone });

  // Thenar thumb muscle pad on inner palm side
  const thenar = buildContouredShell(0.014 * armS, 0.022 * armS, 0.018 * armS, ax - side * 0.010 * armS, 0.892, -0.024 * armS, 0, 0, 0, 10);
  parts.push({ geo: thenar, slot: palmSlot, bone: handBone });

  // Subtle sculpted knuckle guard bar for fingerless tactical gloves
  if (gloveStyle === 'fingerless_tactical') {
    const knuckleBar = buildContouredShell(0.012 * armS, 0.010 * armS, 0.038 * armS, ax + side * 0.012 * armS, 0.864, -0.008, 0, 0, 0, 10);
    parts.push({ geo: knuckleBar, slot: 'armor', bone: handBone });
  }

  // 2. 4 Distinct Articulated Human Fingers (Index, Middle, Ring, Pinky) with natural phalanx curl!
  const fingerSpecs: Array<{ zOff: number; len: number; rad: number; curl: number }> = [
    { zOff: -0.027, len: 0.062, rad: 0.0076, curl: 0.012 }, // Index
    { zOff: -0.009, len: 0.068, rad: 0.0079, curl: 0.015 }, // Middle
    { zOff: 0.009, len: 0.063, rad: 0.0075, curl: 0.016 }, // Ring
    { zOff: 0.026, len: 0.052, rad: 0.0065, curl: 0.017 }, // Pinky
  ];
  for (const f of fingerSpecs) {
    const fz = f.zOff * armS;
    const fy0 = 0.862;
    const fy1 = fy0 - f.len * 0.52 * armS;
    const fy2 = fy0 - f.len * armS;
    const fingerGeo = buildTaperedTube(
      [
        [ax + side * 0.002 * armS, fy0, fz],
        [ax - side * (f.curl * 0.45) * armS, fy1, fz - 0.006 * armS],
        [ax - side * f.curl * armS, fy2, fz - 0.011 * armS],
      ],
      [f.rad * armS, f.rad * 0.90 * armS, f.rad * 0.68 * armS],
      8,
      7,
    );
    parts.push({ geo: fingerGeo, slot: fingerSlot, bone: handBone });
  }

  // 3. Opposable Sculpted Human Thumb (angled forward-inward ready to grip weapons naturally!)
  const thumbGeo = buildTaperedTube(
    [
      [ax - side * 0.008 * armS, 0.896, -0.026 * armS],
      [ax - side * 0.022 * armS, 0.874, -0.044 * armS],
      [ax - side * 0.026 * armS, 0.852, -0.052 * armS],
    ],
    [0.0105 * armS, 0.0088 * armS, 0.0072 * armS],
    8,
    7,
  );
  parts.push({ geo: thumbGeo, slot: fingerSlot, bone: handBone });
}

// ---------------------------------------------------------------------------
// REALISTIC ANATOMICAL HUMAN FOOTWEAR BUILDER (Sneakers, Combat Boots, Dress Shoes!)
// ---------------------------------------------------------------------------
type ShoeStyle = 'sneaker' | 'combat_boot' | 'dress_shoe';

function addRealisticFootwear(
  parts: SkinnedPart[],
  opts: {
    side: 1 | -1;
    lx: number;
    legS: number;
    shinBone: BoneName;
    footBone: BoneName;
    shoeStyle: ShoeStyle;
    bootSlot: MatSlot;
    accentSole?: boolean;
  },
): void {
  const { lx, legS, shinBone, footBone, shoeStyle, bootSlot, accentSole } = opts;

  if (shoeStyle === 'sneaker') {
    // Modern High-Top Streetwear Sneaker (contoured padded collar, smooth curved toe box, athletic midsole & laces!)
    const collar = buildSculptedLathe(
      [
        { y: 0.072, rx: 0.052 * legS, rz: 0.068 * legS, zOff: -0.008 },
        { y: 0.135, rx: 0.054 * legS, rz: 0.064 * legS, zOff: 0.002 },
        { y: 0.175, rx: 0.058 * legS, rz: 0.066 * legS, zOff: 0.006 },
      ],
      20,
      lx,
      0,
    );
    parts.push({ geo: collar, slot: bootSlot, bone: shinBone });

    // Sculpted Curved Sneaker Upper (heel -> arch -> rounded curved toe box)
    const upper = buildTaperedTube(
      [
        [lx, 0.068, 0.058],
        [lx, 0.066, -0.015],
        [lx, 0.054, -0.095],
        [lx, 0.044, -0.158],
      ],
      [0.048 * legS, 0.051 * legS, 0.047 * legS, 0.036 * legS],
      14,
      12,
      1.06,
      0.86,
    );
    parts.push({ geo: upper, slot: bootSlot, bone: footBone });

    // Sculpted Athletic Foam Midsole & Rubber Outsole (y = 0.00 to 0.034 — flush on ground!)
    const midsole = buildTaperedTube(
      [
        [lx, 0.022, 0.064],
        [lx, 0.020, -0.015],
        [lx, 0.018, -0.105],
        [lx, 0.019, -0.168],
      ],
      [0.050 * legS, 0.052 * legS, 0.050 * legS, 0.038 * legS],
      14,
      10,
      1.10,
      0.42,
    );
    parts.push({ geo: midsole, slot: accentSole ? 'emissive' : 'armor', bone: footBone });

    // Sculpted Sneaker Tongue & 3 Crossed Shoelace Straps
    const tongue = buildContouredShell(0.032 * legS, 0.048, 0.018, lx, 0.132, -0.052, -0.35, 0, 0, 10);
    parts.push({ geo: tongue, slot: 'cloth', bone: shinBone });
    for (let i = 0; i < 3; i++) {
      const ly = 0.088 + i * 0.022;
      const lz = -0.072 + i * 0.012;
      const lace = buildTaperedTube(
        [
          [lx - 0.032 * legS, ly, lz],
          [lx, ly + 0.006, lz - 0.010],
          [lx + 0.032 * legS, ly, lz],
        ],
        [0.005, 0.0055, 0.005],
        8,
        6,
      );
      parts.push({ geo: lace, slot: 'armor', bone: footBone });
    }
  } else if (shoeStyle === 'dress_shoe') {
    // Sleek Tailored Leather Oxford / Chelsea Tactical Shoe
    const ankle = buildSculptedLathe(
      [
        { y: 0.062, rx: 0.048 * legS, rz: 0.060 * legS, zOff: -0.004 },
        { y: 0.135, rx: 0.050 * legS, rz: 0.056 * legS, zOff: 0.0 },
      ],
      20,
      lx,
      0,
    );
    parts.push({ geo: ankle, slot: bootSlot, bone: shinBone });

    const vamp = buildTaperedTube(
      [
        [lx, 0.056, 0.055],
        [lx, 0.052, -0.02],
        [lx, 0.040, -0.105],
        [lx, 0.030, -0.168],
      ],
      [0.044 * legS, 0.046 * legS, 0.041 * legS, 0.026 * legS],
      14,
      12,
      1.02,
      0.72,
    );
    parts.push({ geo: vamp, slot: bootSlot, bone: footBone });

    const sole = buildTaperedTube(
      [
        [lx, 0.015, 0.058],
        [lx, 0.012, -0.02],
        [lx, 0.011, -0.11],
        [lx, 0.012, -0.172],
      ],
      [0.044 * legS, 0.045 * legS, 0.042 * legS, 0.027 * legS],
      12,
      10,
      1.05,
      0.28,
    );
    parts.push({ geo: sole, slot: 'armor', bone: footBone });
  } else {
    // Realistic Modern Tactical Combat Boot (anatomical ankle shaft, curved leather vamp, Vibram lugged outsole & laces)
    const shaft = buildSculptedLathe(
      [
        { y: 0.068, rx: 0.054 * legS, rz: 0.068 * legS, zOff: -0.006 },
        { y: 0.165, rx: 0.058 * legS, rz: 0.064 * legS, zOff: 0.0 },
        { y: 0.245, rx: 0.065 * legS, rz: 0.071 * legS, zOff: 0.003 },
      ],
      22,
      lx,
      0,
    );
    parts.push({ geo: shaft, slot: bootSlot, bone: shinBone });

    const vamp = buildTaperedTube(
      [
        [lx, 0.068, 0.060],
        [lx, 0.064, -0.018],
        [lx, 0.052, -0.102],
        [lx, 0.042, -0.162],
      ],
      [0.049 * legS, 0.052 * legS, 0.048 * legS, 0.036 * legS],
      14,
      12,
      1.06,
      0.84,
    );
    parts.push({ geo: vamp, slot: bootSlot, bone: footBone });

    // Lugged Outsole & Distinct Heel Counter (grounded flush at y = 0.00!)
    const sole = buildTaperedTube(
      [
        [lx, 0.021, 0.066],
        [lx, 0.018, -0.018],
        [lx, 0.018, -0.108],
        [lx, 0.019, -0.168],
      ],
      [0.052 * legS, 0.052 * legS, 0.051 * legS, 0.039 * legS],
      14,
      10,
      1.10,
      0.40,
    );
    parts.push({ geo: sole, slot: 'armor', bone: footBone });

    // Speed-lace crisscross across shin front
    for (let i = 0; i < 4; i++) {
      const ly = 0.095 + i * 0.032;
      const lz = -0.066 + i * 0.004;
      const lace = buildTaperedTube(
        [
          [lx - 0.034 * legS, ly, lz],
          [lx, ly + 0.007, lz - 0.008],
          [lx + 0.034 * legS, ly, lz],
        ],
        [0.0045, 0.005, 0.0045],
        8,
        6,
      );
      parts.push({ geo: lace, slot: 'armor', bone: shinBone });
    }
  }
}

// ---------------------------------------------------------------------------
// REALISTIC ANATOMICAL HUMAN BODY & MODERN LAYERED CLOTHING BUILDER
// ---------------------------------------------------------------------------
type OutfitStyle =
  | 'street_hoodie'
  | 'bomber_jacket'
  | 'tactical_field'
  | 'tailored_suit'
  | 'athleisure_recon'
  | 'trench_coat';

interface HumanBodyStyle {
  isFemale?: boolean;
  athleticBuild?: 'slim' | 'athletic' | 'broad';
  outfit: OutfitStyle;
  torsoSlot?: MatSlot;
  pantsSlot?: MatSlot;
  armSlot?: MatSlot;
  bootSlot?: MatSlot;
  gloveStyle?: 'bare_skin' | 'fingerless_tactical' | 'fitted_leather';
  shoeStyle?: ShoeStyle;
  rolledSleeves?: boolean;
  shortSleeves?: boolean;
  hasTacticalVest?: boolean;
  hasDropHolster?: boolean;
  hasKneePads?: boolean;
  hasBelt?: boolean;
  hasSlingBag?: boolean;
  hasHoodDown?: boolean;
  accentSole?: boolean;
}

function addRealisticHumanBody(parts: SkinnedPart[], style: HumanBodyStyle): void {
  const fem = Boolean(style.isFemale);
  const broad = style.athleticBuild === 'broad';
  const slim = style.athleticBuild === 'slim';
  const sW = broad ? 1.12 : fem ? 0.86 : slim ? 0.96 : 1.02;
  const wW = broad ? 1.05 : fem ? 0.75 : slim ? 0.88 : 0.92;
  const hW = broad ? 1.06 : fem ? 1.00 : 0.95;

  const torsoSlot = style.torsoSlot ?? 'cloth';
  const pantsSlot = style.pantsSlot ?? 'cloth';
  const armSlot = style.armSlot ?? torsoSlot;
  const bootSlot = style.bootSlot ?? 'leather';
  const gloveStyle = style.gloveStyle ?? 'fingerless_tactical';
  const shoeStyle = style.shoeStyle ?? 'combat_boot';

  // 1. Anatomically Sculpted Human Torso (Pelvis -> Natural Waist -> Ribcage -> Chest/Pecs -> Shoulders & Clavicles)
  const torsoGeo = buildSculptedLathe(
    [
      { y: 0.855, rx: 0.136 * hW, rz: 0.104 * hW, zOff: 0.008 },
      { y: 0.92, rx: 0.148 * hW, rz: 0.115 * hW, zOff: 0.007 },
      { y: 0.99, rx: 0.148 * hW, rz: 0.116 * hW, zOff: 0.004 },
      { y: 1.09, rx: 0.126 * wW, rz: 0.098 * wW, zOff: 0.0 },
      { y: 1.21, rx: 0.156 * sW, rz: 0.120 * sW, zOff: -0.007 },
      { y: 1.33, rx: 0.192 * sW, rz: fem ? 0.138 * sW : 0.134 * sW, zOff: fem ? -0.022 : -0.014 },
      { y: 1.44, rx: 0.210 * sW, rz: 0.124 * sW, zOff: -0.005 },
      { y: 1.515, rx: 0.142 * sW, rz: 0.096 * sW, zOff: 0.003 },
      { y: 1.555, rx: 0.076, rz: 0.070, zOff: 0.005 },
    ],
    32,
    0,
    0,
    // Subtle natural clothing fold ripple & dorsal spine contour
    (x, y, z, ang) => {
      const backGroove = Math.sin(ang) > 0.72 && y > 1.05 && y < 1.46 ? Math.pow(Math.max(0, Math.sin(ang) - 0.72) / 0.28, 2) * 0.008 : 0;
      const drape = Math.sin(y * 34 + ang * 3) * 0.0022;
      return [x + Math.cos(ang) * drape, y, z - backGroove + Math.sin(ang) * drape];
    },
  );
  parts.push({ geo: torsoGeo, slot: torsoSlot, bone: 'Hips', boneB: 'Chest', blendStartY: 0.98, blendEndY: 1.38 });

  // 2. Real Human Skin Neck + Clavicle/Upper-Chest Skin Triangle (visible inside open collars/jackets!)
  const neckGeo = buildSculptedLathe(
    [
      { y: 1.47, rx: 0.088 * sW, rz: 0.080 * sW, zOff: -0.012 },
      { y: 1.525, rx: 0.062, rz: 0.060, zOff: 0.002 },
      { y: 1.585, rx: 0.049, rz: 0.050, zOff: 0.001 },
      { y: 1.66, rx: 0.052, rz: 0.055, zOff: 0.0 },
    ],
    24,
  );
  parts.push({ geo: neckGeo, slot: 'skin', bone: 'Chest', boneB: 'Neck', blendStartY: 1.51, blendEndY: 1.62 });

  // 3. Layered Modern Human Jacket / Hoodie / Blazer / Trench Coat Silhouette Details
  if (style.outfit === 'street_hoodie' || style.outfit === 'bomber_jacket' || style.outfit === 'trench_coat') {
    const hemY = style.outfit === 'trench_coat' ? 0.62 : 0.84;
    const hemFlare = style.outfit === 'trench_coat' ? 1.24 : 1.08;
    const jacketHem = buildSculptedLathe(
      [
        { y: hemY, rx: 0.168 * hW * hemFlare, rz: 0.132 * hW * hemFlare, zOff: 0.012 },
        { y: (hemY + 1.01) * 0.5, rx: 0.162 * hW, rz: 0.126 * hW, zOff: 0.006 },
        { y: 1.01, rx: 0.140 * wW, rz: 0.110 * wW, zOff: 0.0 },
      ],
      28,
    );
    parts.push({ geo: jacketHem, slot: torsoSlot, bone: 'Hips' });

    // Open-Front Jacket Lapel / Zip Trim Panels framing an inner shirt!
    for (const side of [-1, 1]) {
      const trimCurve = buildTaperedTube(
        [
          [side * 0.062 * sW, 1.52, -0.072],
          [side * 0.054 * sW, 1.36, -0.134 * sW],
          [side * 0.044 * wW, 1.12, -0.106 * wW],
          [side * 0.056 * hW, hemY + 0.04, -0.125 * hW],
        ],
        [0.016, 0.020, 0.018, 0.016],
        16,
        8,
      );
      parts.push({ geo: trimCurve, slot: style.outfit === 'bomber_jacket' ? 'leather' : torsoSlot, bone: 'Chest', boneB: 'Hips', blendStartY: 1.05, blendEndY: 1.34 });
    }

    // Inner T-Shirt / Crew-neck Panel visible down center chest
    const innerTee = buildContouredShell(0.068 * sW, 0.19, 0.026, 0, 1.34, -0.126 * sW, 0.05, 0, 0, 14);
    parts.push({ geo: innerTee, slot: 'armor', bone: 'Chest' });

    // Sculpted Open Jacket Collar wrapping neck gracefully
    const collar = buildTaperedTube(
      [
        [-0.074 * sW, 1.515, -0.068],
        [-0.094 * sW, 1.565, -0.020],
        [-0.084 * sW, 1.595, 0.054],
        [0.0, 1.61, 0.084],
        [0.084 * sW, 1.595, 0.054],
        [0.094 * sW, 1.565, -0.020],
        [0.074 * sW, 1.515, -0.068],
      ],
      [0.014, 0.019, 0.020, 0.020, 0.020, 0.019, 0.014],
      20,
      9,
    );
    parts.push({ geo: collar, slot: torsoSlot, bone: 'Chest' });

    // Optional relaxed hoodie draped behind shoulders/neck (iconic modern streetwear!)
    if (style.hasHoodDown || style.outfit === 'street_hoodie') {
      const hoodDrape = buildTaperedTube(
        [
          [-0.105 * sW, 1.51, -0.02],
          [-0.125 * sW, 1.53, 0.09],
          [0.0, 1.49, 0.155],
          [0.125 * sW, 1.53, 0.09],
          [0.105 * sW, 1.51, -0.02],
        ],
        [0.022, 0.034, 0.042, 0.034, 0.022],
        18,
        10,
      );
      parts.push({ geo: hoodDrape, slot: torsoSlot, bone: 'Chest' });
    }
  } else if (style.outfit === 'tailored_suit') {
    // Crisp Tailored Executive Blazer Hem + Notched Lapels + Inner Shirt + Silk Tie
    const suitHem = buildSculptedLathe(
      [
        { y: 0.78, rx: 0.172 * hW, rz: 0.132 * hW, zOff: 0.010 },
        { y: 0.90, rx: 0.160 * hW, rz: 0.122 * hW, zOff: 0.005 },
        { y: 1.00, rx: 0.138 * wW, rz: 0.106 * wW, zOff: 0.0 },
      ],
      28,
    );
    parts.push({ geo: suitHem, slot: torsoSlot, bone: 'Hips' });

    const shirtV = buildContouredShell(0.066 * sW, 0.16, 0.024, 0, 1.40, -0.126 * sW, 0.06, 0, 0, 14);
    parts.push({ geo: shirtV, slot: 'armor', bone: 'Chest' });

    for (const side of [-1, 1]) {
      const lapel = buildTaperedTube(
        [
          [side * 0.062 * sW, 1.53, -0.062],
          [side * 0.072 * sW, 1.44, -0.124 * sW],
          [side * 0.046 * sW, 1.32, -0.138 * sW],
          [side * 0.016 * sW, 1.18, -0.120 * sW],
        ],
        [0.014, 0.024, 0.022, 0.014],
        14,
        8,
      );
      parts.push({ geo: lapel, slot: torsoSlot, bone: 'Chest' });
    }
    const tie = buildTaperedTube(
      [
        [0, 1.50, -0.088],
        [0, 1.41, -0.138 * sW],
        [0, 1.29, -0.140 * sW],
        [0, 1.16, -0.118 * wW],
      ],
      [0.014, 0.012, 0.018, 0.010],
      12,
      8,
      1.3,
      0.45,
    );
    parts.push({ geo: tie, slot: 'emissive', bone: 'Chest' });
  } else {
    // Fitted Athletic / Tactical Field Collar
    const collar = buildTaperedTube(
      [
        [-0.072 * sW, 1.52, -0.064],
        [-0.086 * sW, 1.555, -0.018],
        [0.0, 1.585, 0.076],
        [0.086 * sW, 1.555, -0.018],
        [0.072 * sW, 1.52, -0.064],
      ],
      [0.013, 0.016, 0.017, 0.016, 0.013],
      18,
      8,
    );
    parts.push({ geo: collar, slot: torsoSlot, bone: 'Chest' });
  }

  // 4. Optional Sleek Contoured Low-Profile Tactical Vest (curved organic armor shell — zero boxy rectangles!)
  if (style.hasTacticalVest) {
    const vestFront = buildContouredShell(0.145 * sW, 0.155, 0.042, 0, 1.32, -0.124 * sW, 0.08, 0, 0, 16);
    const vestBack = buildContouredShell(0.142 * sW, 0.160, 0.042, 0, 1.33, 0.118 * sW, -0.06, 0, 0, 16);
    parts.push({ geo: vestFront, slot: 'armor', bone: 'Chest' });
    parts.push({ geo: vestBack, slot: 'armor', bone: 'Chest' });

    for (const side of [-1, 1]) {
      const strap = buildTaperedTube(
        [
          [side * 0.095 * sW, 1.43, -0.112 * sW],
          [side * 0.112 * sW, 1.525, -0.01],
          [side * 0.096 * sW, 1.44, 0.110 * sW],
        ],
        [0.020, 0.021, 0.020],
        14,
        8,
        1.1,
        0.55,
      );
      parts.push({ geo: strap, slot: 'leather', bone: 'Chest' });
    }
    // Subtle chest emblem / telemetry line
    const emblem = buildContouredShell(0.036, 0.010, 0.008, 0, 1.39, -0.162 * sW, 0, 0, 0, 10);
    parts.push({ geo: emblem, slot: 'emissive', bone: 'Chest' });
  }

  // 5. Optional Diagonal Modern Streetwear Cross-Body Sling Bag
  if (style.hasSlingBag) {
    const sling = buildTaperedTube(
      [
        [-0.14 * sW, 1.48, -0.05],
        [-0.02, 1.31, -0.142 * sW],
        [0.125 * wW, 1.09, -0.112 * wW],
        [0.155 * wW, 1.12, 0.04],
        [0.04, 1.32, 0.138 * sW],
        [-0.14 * sW, 1.48, 0.05],
      ],
      [0.016, 0.018, 0.016, 0.016, 0.018, 0.016],
      22,
      8,
      1.2,
      0.55,
    );
    parts.push({ geo: sling, slot: 'leather', bone: 'Chest' });
    const pouch = buildContouredShell(0.068, 0.048, 0.028, -0.02, 1.29, -0.148 * sW, 0, 0, -0.35, 14);
    parts.push({ geo: pouch, slot: 'armor', bone: 'Chest' });
  }

  // 6. Contoured Leather Waist Belt with Metallic Buckle
  if (style.hasBelt !== false) {
    const belt = buildSculptedLathe(
      [
        { y: 0.992, rx: 0.152 * wW, rz: 0.118 * wW, zOff: 0.002 },
        { y: 1.022, rx: 0.156 * wW, rz: 0.122 * wW, zOff: 0.002 },
        { y: 1.052, rx: 0.150 * wW, rz: 0.116 * wW, zOff: 0.002 },
      ],
      28,
    );
    parts.push({ geo: belt, slot: 'leather', bone: 'Hips' });
    const buckle = buildContouredShell(0.028, 0.022, 0.014, 0, 1.022, -0.124 * wW, 0, 0, 0, 10);
    parts.push({ geo: buckle, slot: 'armor', bone: 'Hips' });
  }

  // 7. Sculpted Muscular Human Arms + Visible Skin Forearms (when rolled/short) + 5-Finger Human Hands!
  for (const side of [1, -1] as const) {
    const isLeft = side === 1;
    const upperBone: BoneName = isLeft ? 'LeftUpperArm' : 'RightUpperArm';
    const foreBone: BoneName = isLeft ? 'LeftForearm' : 'RightForearm';
    const handBone: BoneName = isLeft ? 'LeftHand' : 'RightHand';
    const ax = side * (broad ? 0.252 : fem ? 0.208 : 0.232);
    const armS = broad ? 1.18 : fem ? 0.82 : slim ? 0.94 : 1.0;

    // Smooth Deltoid Cap blended seamlessly into Chest
    const delt = new THREE.SphereGeometry(0.072 * armS, 20, 16);
    delt.scale(1.04, 1.14, 1.02);
    delt.translate(ax * 0.93, 1.445, 0);
    delt.computeVertexNormals();
    parts.push({ geo: delt, slot: armSlot, bone: upperBone, boneB: 'Chest', blendStartY: 1.41, blendEndY: 1.52 });

    // Sculpted Upper Arm (Deltoid -> Bicep/Tricep contour -> Elbow)
    const upperGeo = buildSculptedLathe(
      [
        { y: 1.175, rx: 0.045 * armS, rz: 0.047 * armS },
        { y: 1.28, rx: 0.056 * armS, rz: 0.060 * armS, zOff: -0.004 },
        { y: 1.38, rx: 0.063 * armS, rz: 0.065 * armS },
        { y: 1.465, rx: 0.058 * armS, rz: 0.060 * armS },
      ],
      24,
      ax,
      0,
    );
    parts.push({ geo: upperGeo, slot: style.shortSleeves ? 'skin' : armSlot, bone: foreBone, boneB: upperBone, blendStartY: 1.175, blendEndY: 1.23 });

    if (style.shortSleeves) {
      // Fitted short sleeve covering shoulder & upper bicep
      const shortSleeve = buildSculptedLathe(
        [
          { y: 1.31, rx: 0.064 * armS, rz: 0.066 * armS },
          { y: 1.39, rx: 0.068 * armS, rz: 0.070 * armS },
          { y: 1.47, rx: 0.063 * armS, rz: 0.065 * armS },
        ],
        22,
        ax,
        0,
      );
      parts.push({ geo: shortSleeve, slot: armSlot, bone: upperBone });
    } else if (style.rolledSleeves) {
      const roll = new THREE.TorusGeometry(0.054 * armS, 0.011 * armS, 10, 20);
      roll.rotateX(Math.PI * 0.5);
      roll.translate(ax, 1.205, 0);
      roll.computeVertexNormals();
      parts.push({ geo: roll, slot: armSlot, bone: upperBone });
    }

    // Sculpted Anatomical Forearm (Brachioradialis taper down to realistic wrist)
    const foreSlot: MatSlot = style.rolledSleeves || style.shortSleeves ? 'skin' : armSlot;
    const foreGeo = buildSculptedLathe(
      [
        { y: 0.928, rx: 0.034 * armS, rz: 0.032 * armS },
        { y: 1.03, rx: 0.045 * armS, rz: 0.047 * armS },
        { y: 1.135, rx: 0.051 * armS, rz: 0.052 * armS },
        { y: 1.21, rx: 0.047 * armS, rz: 0.049 * armS },
      ],
      24,
      ax,
      0,
    );
    parts.push({ geo: foreGeo, slot: foreSlot, bone: foreBone, boneB: upperBone, blendStartY: 1.16, blendEndY: 1.215 });

    // Stylish Tactical Watch on Left Wrist (subtle realistic human detail!)
    if (isLeft && (style.rolledSleeves || style.shortSleeves || gloveStyle === 'bare_skin')) {
      const band = new THREE.TorusGeometry(0.038 * armS, 0.0055 * armS, 8, 18);
      band.rotateX(Math.PI * 0.5);
      band.translate(ax, 0.962, 0);
      parts.push({ geo: band, slot: 'leather', bone: foreBone });
      const dial = new THREE.CylinderGeometry(0.016 * armS, 0.016 * armS, 0.008, 14);
      dial.rotateZ(Math.PI * 0.5);
      dial.translate(ax + 0.037 * armS, 0.962, -0.004);
      parts.push({ geo: dial, slot: 'armor', bone: foreBone });
    }

    // Glove wrist cuff if wearing fingerless/leather gloves
    if (gloveStyle !== 'bare_skin') {
      const cuff = buildSculptedLathe(
        [
          { y: 0.925, rx: 0.039 * armS, rz: 0.037 * armS },
          { y: 0.965, rx: 0.042 * armS, rz: 0.041 * armS },
        ],
        18,
        ax,
        0,
      );
      parts.push({ geo: cuff, slot: 'leather', bone: foreBone });
    }

    // Real 5-Finger Sculpted Human Hand!
    addRealisticHumanHand(parts, { side, ax, armS, handBone, gloveStyle });
  }

  // 8. Anatomically Sculpted Legs (Tailored Denim / Cargo Joggers / Combat Trousers) + Realistic Footwear!
  for (const side of [1, -1] as const) {
    const isLeft = side === 1;
    const thighBone: BoneName = isLeft ? 'LeftThigh' : 'RightThigh';
    const shinBone: BoneName = isLeft ? 'LeftShin' : 'RightShin';
    const footBone: BoneName = isLeft ? 'LeftFoot' : 'RightFoot';
    const lx = side * (fem ? 0.102 : 0.110);
    const legS = broad ? 1.12 : fem ? 0.93 : 1.0;

    // Smooth Contoured Thigh with subtle trouser crease
    const thighGeo = buildSculptedLathe(
      [
        { y: 0.48, rx: 0.062 * legS, rz: 0.066 * legS },
        { y: 0.64, rx: 0.081 * legS, rz: 0.087 * legS, zOff: -0.005 },
        { y: 0.79, rx: 0.094 * legS, rz: 0.098 * legS, zOff: -0.003 },
        { y: 0.94, rx: 0.096 * legS, rz: 0.096 * legS },
      ],
      24,
      lx,
      0,
    );
    parts.push({ geo: thighGeo, slot: pantsSlot, bone: thighBone, boneB: 'Hips', blendStartY: 0.84, blendEndY: 0.94 });

    // Optional Sleek Contoured Side Thigh Holster (organic rounded shape, never boxy!)
    if (style.hasDropHolster && !isLeft) {
      const strap = buildSculptedLathe(
        [
          { y: 0.675, rx: 0.088 * legS, rz: 0.093 * legS, zOff: -0.005 },
          { y: 0.702, rx: 0.090 * legS, rz: 0.095 * legS, zOff: -0.005 },
        ],
        20,
        lx,
        0,
      );
      parts.push({ geo: strap, slot: 'leather', bone: thighBone });
      const holst = buildContouredShell(0.024, 0.062, 0.044, lx - 0.090 * legS, 0.685, -0.012, 0, 0, 0, 12);
      parts.push({ geo: holst, slot: 'leather', bone: thighBone });
    }

    // Sculpted Calf & Tapered Pant Cuff
    const shinGeo = buildSculptedLathe(
      [
        { y: 0.145, rx: 0.048 * legS, rz: 0.054 * legS },
        { y: 0.28, rx: 0.061 * legS, rz: 0.067 * legS, zOff: 0.007 },
        { y: 0.40, rx: 0.067 * legS, rz: 0.071 * legS, zOff: 0.004 },
        { y: 0.52, rx: 0.063 * legS, rz: 0.067 * legS },
      ],
      24,
      lx,
      0,
    );
    parts.push({ geo: shinGeo, slot: pantsSlot, bone: shinBone, boneB: thighBone, blendStartY: 0.46, blendEndY: 0.525 });

    // Optional Sleek Contoured Low-Profile Knee Pad
    if (style.hasKneePads) {
      const pad = buildContouredShell(0.042 * legS, 0.052 * legS, 0.022, lx, 0.495, -0.066 * legS, -0.08, 0, 0, 12);
      parts.push({ geo: pad, slot: 'armor', bone: shinBone });
    }

    // Real Sculpted Human Footwear (Sneaker / Combat Boot / Dress Shoe — grounded flush at y = 0!)
    addRealisticFootwear(parts, {
      side,
      lx,
      legS,
      shinBone,
      footBone,
      shoeStyle,
      bootSlot,
      accentSole: style.accentSole,
    });
  }
}

// ---------------------------------------------------------------------------
// Realistic Human Head Accessories (NEVER Hide the Human Face!)
// ---------------------------------------------------------------------------

/** Sleek Modern Tactical Comms Headset resting cleanly over ears (100% face visible!) */
function addTacticalHeadset(parts: SkinnedPart[], cy = 1.715): void {
  const band = buildTaperedTube(
    [
      [-0.124, cy + 0.005, 0.005],
      [-0.104, cy + 0.125, 0.0],
      [0, cy + 0.165, -0.004],
      [0.104, cy + 0.125, 0.0],
      [0.124, cy + 0.005, 0.005],
    ],
    [0.009, 0.011, 0.012, 0.011, 0.009],
    18,
    8,
  );
  parts.push({ geo: band, slot: 'armor', bone: 'Head' });
  for (const side of [-1, 1]) {
    const cup = buildContouredShell(0.018, 0.032, 0.030, side * 0.124, cy, 0.005, 0, 0, 0, 12);
    parts.push({ geo: cup, slot: 'leather', bone: 'Head' });
  }
  const mic = buildTaperedTube(
    [
      [-0.124, cy - 0.01, 0.0],
      [-0.112, cy - 0.04, -0.068],
      [-0.048, cy - 0.052, -0.116],
    ],
    [0.0045, 0.004, 0.0055],
    10,
    6,
  );
  parts.push({ geo: mic, slot: 'armor', bone: 'Head' });
}

/** Stylish Modern Backwards Streetwear Cap (full face & hair front 100% visible!) */
function addBackwardsStreetCap(parts: SkinnedPart[]): void {
  const crown = new THREE.SphereGeometry(0.130, 26, 16, 0, Math.PI * 2, 0, 0.48 * Math.PI);
  crown.scale(0.98, 1.06, 1.08);
  crown.translate(0, 1.758, 0.008);
  crown.computeVertexNormals();
  parts.push({ geo: crown, slot: 'armor', bone: 'Head' });

  // Backwards flat brim projecting cleanly behind head (+Z)
  const brim = buildContouredShell(0.088, 0.012, 0.065, 0, 1.775, 0.135, 0.14, 0, 0, 14);
  parts.push({ geo: brim, slot: 'armor', bone: 'Head' });
}

/** Stylish Cyber Accent Headband (frame over hair, full human face 100% visible!) */
function addCyberHeadband(parts: SkinnedPart[]): void {
  const band = buildTaperedTube(
    [
      [-0.118, 1.73, 0.0],
      [-0.10, 1.845, -0.01],
      [0, 1.885, -0.015],
      [0.10, 1.845, -0.01],
      [0.118, 1.73, 0.0],
    ],
    [0.008, 0.010, 0.011, 0.010, 0.008],
    18,
    8,
  );
  parts.push({ geo: band, slot: 'armor', bone: 'Head' });
  for (const side of [-1, 1]) {
    const fin = buildTaperedTube(
      [
        [side * 0.065, 1.86, 0.0],
        [side * 0.082, 1.955, 0.025],
        [side * 0.088, 2.025, 0.045],
      ],
      [0.016, 0.013, 0.006],
      10,
      8,
      1.3,
      0.55,
    );
    parts.push({ geo: fin, slot: 'emissive', bone: 'Head' });
  }
}

/** Realistic Natural Open-Front Ghillie Shoulder Mantle (face 100% visible!) */
function addGhillieShoulderMantle(parts: SkinnedPart[]): void {
  const mantle = buildSculptedLathe(
    [
      { y: 1.26, rx: 0.275, rz: 0.205, zOff: 0.016 },
      { y: 1.39, rx: 0.260, rz: 0.188, zOff: 0.010 },
      { y: 1.50, rx: 0.215, rz: 0.155, zOff: 0.006 },
      { y: 1.555, rx: 0.125, rz: 0.115, zOff: 0.004 },
    ],
    26,
  );
  parts.push({ geo: mantle, slot: 'cloth', bone: 'Chest' });

  const tuftCoords: Array<[number, number, number, BoneName, number]> = [
    [-0.21, 1.50, -0.03, 'Chest', 0.046],
    [0.21, 1.50, -0.03, 'Chest', 0.046],
    [-0.15, 1.45, 0.13, 'Chest', 0.052],
    [0.15, 1.45, 0.13, 'Chest', 0.052],
    [0.0, 1.40, 0.16, 'Chest', 0.056],
    [-0.12, 1.29, 0.15, 'Chest', 0.050],
    [0.12, 1.29, 0.15, 'Chest', 0.050],
  ];
  for (let i = 0; i < tuftCoords.length; i++) {
    const [tx, ty, tz, bone, r] = tuftCoords[i];
    const tuft = buildContouredShell(r * 1.2, r * 0.65, r, tx, ty, tz, 0.2, i * 0.8, (i % 2 ? 1 : -1) * 0.3, 10);
    parts.push({ geo: tuft, slot: i % 2 === 0 ? 'armor' : 'cloth', bone });
  }
}

/** Helper to assemble a complete Realistic Human Head (Skull + 3D Glossy Eyes + 3D Ears + Hair) */
function addFullRealisticHumanHead(
  parts: SkinnedPart[],
  opts: { isFemale?: boolean; hair: HairStyle; scale?: number },
): void {
  const s = opts.scale ?? 1.0;
  parts.push({ geo: buildSculptedHumanHead({ isFemale: opts.isFemale, scale: s }), slot: 'skin', bone: 'Head' });
  addRealisticHumanEyes(parts, { isFemale: opts.isFemale, scale: s });
  addSculptedEars(parts, 1.715, opts.isFemale ? 0.92 * s : s);
  addSculptedHair(parts, opts.hair);
}

// ---------------------------------------------------------------------------
// 15 Next-Gen Realistic Human Hero Recipes (100% Real Human Faces, Hands, Feet & Clothes!)
// ---------------------------------------------------------------------------
interface HeroRecipe {
  slug: string;
  label: string;
  skinTex: () => THREE.DataTexture;
  eyeTex: () => THREE.DataTexture;
  clothTex: () => THREE.DataTexture;
  armorTex: () => THREE.DataTexture;
  hairTex: () => THREE.DataTexture;
  leatherTex?: () => THREE.DataTexture;
  accentHex: number;
  emissiveIntensity: number;
  armorMetalness: number;
  armorRoughness: number;
  clothRoughness: number;
  build: (parts: SkinnedPart[]) => void;
}

const HERO_RECIPES: HeroRecipe[] = [
  // 1. PILOTO COMBATE / SENTINELA / OPERADOR — Handsome Human Operator in Tactical Bomber & Sneakers
  {
    slug: 'piloto_combate',
    label: 'Sentinela Elite',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xd8a280,
        eyeHex: 0x3b82f6,
        browHex: 0x241c17,
        lipHex: 0xa66b5c,
        stubble: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x2d6da8),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x1c2430,
        secondaryHex: 0x111722,
        accentHex: 0x22d3ee,
        isDenim: false,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x232d3b,
        trimHex: 0x0f172a,
        accentHex: 0x22d3ee,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x1f1916, 0x52453d),
    leatherTex: () => buildLeatherTexture(0x1d1a1a, 0x94a3b8),
    accentHex: 0x22d3ee,
    emissiveIntensity: 1.9,
    armorMetalness: 0.42,
    armorRoughness: 0.36,
    clothRoughness: 0.68,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        athleticBuild: 'athletic',
        outfit: 'bomber_jacket',
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        bootSlot: 'leather',
        gloveStyle: 'fingerless_tactical',
        shoeStyle: 'combat_boot',
        rolledSleeves: true,
        hasDropHolster: true,
        hasKneePads: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: false, hair: 'undercut_swept' });
    },
  },

  // 2. SOMBRA URBANA — Modern Streetwear Hero (Red/Black Hoodie + High-Top Sneakers + Backwards Cap!)
  {
    slug: 'sombra_urbana',
    label: 'Sombra Urbana',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xdca785,
        eyeHex: 0x4b3621,
        browHex: 0x1a1718,
        lipHex: 0xa5695b,
        stubble: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x523724),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x181a22,
        secondaryHex: 0x7f1d1d,
        accentHex: 0xef4444,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0xb91c1c,
        trimHex: 0x18181b,
        accentHex: 0xf8fafc,
        carbon: false,
      }),
    hairTex: () => buildHairTexture(0x181618, 0x403b3f),
    leatherTex: () => buildLeatherTexture(0x18181b, 0xef4444),
    accentHex: 0xef4444,
    emissiveIntensity: 1.8,
    armorMetalness: 0.24,
    armorRoughness: 0.42,
    clothRoughness: 0.76,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        athleticBuild: 'athletic',
        outfit: 'street_hoodie',
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        bootSlot: 'leather',
        gloveStyle: 'fingerless_tactical',
        shoeStyle: 'sneaker',
        rolledSleeves: true,
        hasSlingBag: true,
        hasHoodDown: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: false, hair: 'street_wavy' });
      addBackwardsStreetCap(parts);
    },
  },

  // 3. AGENTE TERNO — Tailored Executive Human Agent (White Blazer, Crimson Tie, Bare Real 5-Finger Hands!)
  {
    slug: 'agente_terno',
    label: 'Agente Executivo',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xdfa987,
        eyeHex: 0x3b4d5e,
        browHex: 0x1d1f24,
        lipHex: 0xa86b5c,
        stubble: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x475c70),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0xeff3f8,
        secondaryHex: 0xcbd5e1,
        accentHex: 0xdc2626,
        isSuit: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x161a22,
        trimHex: 0x0f172a,
        accentHex: 0xef4444,
      }),
    hairTex: () => buildHairTexture(0x1c1c22, 0x525766),
    leatherTex: () => buildLeatherTexture(0x1a1716, 0x64748b),
    accentHex: 0xdc2626,
    emissiveIntensity: 1.1,
    armorMetalness: 0.36,
    armorRoughness: 0.32,
    clothRoughness: 0.66,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        athleticBuild: 'athletic',
        outfit: 'tailored_suit',
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        bootSlot: 'leather',
        gloveStyle: 'bare_skin',
        shoeStyle: 'dress_shoe',
      });
      addFullRealisticHumanHead(parts, { isFemale: false, hair: 'executive_part' });
    },
  },

  // 4. LOBO ALFA / KAEL / RANGER — Rugged Human Commando (Real Human Face, Leather Jacket, Bare/Fingerless Hands!)
  {
    slug: 'lobo_alfa',
    label: 'Kael Vanguarda',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xd49c7a,
        eyeHex: 0x8b5a2b,
        browHex: 0x261d17,
        lipHex: 0x9e6353,
        beard: true,
        scar: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x8c5c2e),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x2b332c,
        secondaryHex: 0x1e241f,
        accentHex: 0xd97706,
        isDenim: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x272a2f,
        trimHex: 0x181a1e,
        accentHex: 0xf59e0b,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x281e17, 0x665040),
    leatherTex: () => buildLeatherTexture(0x3b261c, 0xd6d3d1),
    accentHex: 0xf59e0b,
    emissiveIntensity: 1.5,
    armorMetalness: 0.38,
    armorRoughness: 0.40,
    clothRoughness: 0.72,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        athleticBuild: 'broad',
        outfit: 'bomber_jacket',
        torsoSlot: 'leather',
        pantsSlot: 'cloth',
        bootSlot: 'leather',
        gloveStyle: 'fingerless_tactical',
        shoeStyle: 'combat_boot',
        rolledSleeves: true,
        hasDropHolster: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: false, hair: 'modern_fade' });
    },
  },

  // 5. JENNY COMANDANTE / LUNA — Realistic Female Tactical Commander (Ponytail, Beret, Leather Field Jacket!)
  {
    slug: 'jenny_comandante',
    label: 'Jenny Comandante',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xe6b493,
        eyeHex: 0x3b82f6,
        browHex: 0x3b2618,
        lipHex: 0xc86b6a,
        isFemale: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x3a7bd5),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x4b382a,
        secondaryHex: 0x2d241e,
        accentHex: 0xf59e0b,
        isLeather: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x2c302b,
        trimHex: 0xd97706,
        accentHex: 0xfbbf24,
      }),
    hairTex: () => buildHairTexture(0x3a2416, 0x8f5e38),
    leatherTex: () => buildLeatherTexture(0x3d241b, 0xfbbf24),
    accentHex: 0xfbbf24,
    emissiveIntensity: 1.6,
    armorMetalness: 0.45,
    armorRoughness: 0.36,
    clothRoughness: 0.58,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        isFemale: true,
        outfit: 'bomber_jacket',
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        bootSlot: 'leather',
        gloveStyle: 'fingerless_tactical',
        shoeStyle: 'combat_boot',
        rolledSleeves: true,
        hasDropHolster: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: true, hair: 'ponytail_swept' });
      // Slanted commander beret resting cleanly on crown (face 100% visible!)
      const beret = new THREE.SphereGeometry(0.135, 24, 16);
      beret.scale(1.10, 0.48, 1.06);
      beret.rotateZ(0.28);
      beret.rotateX(-0.08);
      beret.translate(-0.02, 1.845, 0.008);
      beret.computeVertexNormals();
      parts.push({ geo: beret, slot: 'cloth', bone: 'Head' });
    },
  },

  // 6. JENNY FROTA ESTELAR — Realistic Female Captain (Sleek Bun, Crimson Jacket, Modern Sneakers!)
  {
    slug: 'jenny_estelar',
    label: 'Jenny Estelar',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xf0c5a8,
        eyeHex: 0x06b6d4,
        browHex: 0x211d26,
        lipHex: 0xd15068,
        isFemale: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x1697b8),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x881d30,
        secondaryHex: 0x1e2230,
        accentHex: 0x38bdf8,
        isLeather: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x242a3a,
        trimHex: 0xe2e8f0,
        accentHex: 0x38bdf8,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x161822, 0x4b5575),
    leatherTex: () => buildLeatherTexture(0x1c1e26, 0x38bdf8),
    accentHex: 0x38bdf8,
    emissiveIntensity: 1.9,
    armorMetalness: 0.48,
    armorRoughness: 0.30,
    clothRoughness: 0.50,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        isFemale: true,
        outfit: 'athleisure_recon',
        torsoSlot: 'cloth',
        pantsSlot: 'armor',
        bootSlot: 'leather',
        gloveStyle: 'bare_skin',
        shoeStyle: 'sneaker',
        rolledSleeves: true,
        hasTacticalVest: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: true, hair: 'bun_commander' });
    },
  },

  // 7. JENNY CORSÁRIA — Realistic Female Specialist (Platinum Layered Waves, Long Tactical Leather Coat!)
  {
    slug: 'jenny_corsaria',
    label: 'Jenny Corsária',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xefd1bd,
        eyeHex: 0x8b5cf6,
        browHex: 0x5c6475,
        lipHex: 0xbc4f6e,
        isFemale: true,
        scar: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x7c55c7),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x2b1d3d,
        secondaryHex: 0x172432,
        accentHex: 0xc084fc,
        isLeather: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x2e3748,
        trimHex: 0x1e1b2e,
        accentHex: 0xc084fc,
      }),
    hairTex: () => buildHairTexture(0xdbe2ee, 0xffffff),
    leatherTex: () => buildLeatherTexture(0x21192b, 0xc084fc),
    accentHex: 0xc084fc,
    emissiveIntensity: 1.8,
    armorMetalness: 0.46,
    armorRoughness: 0.32,
    clothRoughness: 0.54,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        isFemale: true,
        outfit: 'trench_coat',
        torsoSlot: 'cloth',
        pantsSlot: 'leather',
        bootSlot: 'leather',
        gloveStyle: 'fingerless_tactical',
        shoeStyle: 'combat_boot',
        rolledSleeves: true,
        hasDropHolster: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: true, hair: 'corsair_layered' });
    },
  },

  // 8. COELHA CYBER / ZARA — Realistic Young Female Street-Cyber Heroine (Real Face, Bob Hair, Hoodie & Sneakers!)
  {
    slug: 'coelha_cyber',
    label: 'Luna Cyber',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xf4d2bc,
        eyeHex: 0x38bdf8,
        browHex: 0x2b2e3a,
        lipHex: 0xd97487,
        isFemale: true,
        freckles: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x2ea7e0),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0xe6edf6,
        secondaryHex: 0x1e293b,
        accentHex: 0x38bdf8,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x1e293b,
        trimHex: 0xe2e8f0,
        accentHex: 0x38bdf8,
      }),
    hairTex: () => buildHairTexture(0x262938, 0x60a5fa),
    leatherTex: () => buildLeatherTexture(0x1e293b, 0x38bdf8),
    accentHex: 0x38bdf8,
    emissiveIntensity: 2.0,
    armorMetalness: 0.36,
    armorRoughness: 0.32,
    clothRoughness: 0.64,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        isFemale: true,
        outfit: 'street_hoodie',
        torsoSlot: 'cloth',
        pantsSlot: 'armor',
        bootSlot: 'cloth',
        gloveStyle: 'bare_skin',
        shoeStyle: 'sneaker',
        rolledSleeves: true,
        hasHoodDown: true,
        accentSole: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: true, hair: 'bob_tactical' });
      addCyberHeadband(parts);
    },
  },

  // 9. AGENTE URBANA — Realistic Female Field Agent (Biker Leather Jacket, Rolled Sleeves, Combat Boots!)
  {
    slug: 'agente_urbana',
    label: 'Valkíria Urbana',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xe2af90,
        eyeHex: 0x10b981,
        browHex: 0x2c1d17,
        lipHex: 0xbe5f68,
        isFemale: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x228b6b),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x242c38,
        secondaryHex: 0x171d26,
        accentHex: 0xf43f5e,
        isDenim: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x1f2530,
        trimHex: 0x334155,
        accentHex: 0xf43f5e,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x2a1a14, 0x704636),
    leatherTex: () => buildLeatherTexture(0x231a18, 0xf43f5e),
    accentHex: 0xf43f5e,
    emissiveIntensity: 1.7,
    armorMetalness: 0.40,
    armorRoughness: 0.38,
    clothRoughness: 0.68,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        isFemale: true,
        outfit: 'bomber_jacket',
        torsoSlot: 'leather',
        pantsSlot: 'cloth',
        bootSlot: 'leather',
        gloveStyle: 'fingerless_tactical',
        shoeStyle: 'combat_boot',
        rolledSleeves: true,
        hasDropHolster: true,
        hasKneePads: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: true, hair: 'ponytail_swept' });
      addTacticalHeadset(parts, 1.715);
    },
  },

  // 10. SWAT BOPE — Realistic Brazilian Special Forces Human Commander (Full Face Visible, Trimmed Beard, Headset!)
  {
    slug: 'swat_bope',
    label: 'Capitão BOPE',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xcf9b78,
        eyeHex: 0x3f2e21,
        browHex: 0x1a1715,
        lipHex: 0x9b6454,
        beard: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x4a3321),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x181c22,
        secondaryHex: 0x101318,
        accentHex: 0xf59e0b,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x222831,
        trimHex: 0x11151b,
        accentHex: 0x22c55e,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x181718, 0x3f3c3a),
    leatherTex: () => buildLeatherTexture(0x171413, 0x64748b),
    accentHex: 0x22c55e,
    emissiveIntensity: 1.8,
    armorMetalness: 0.36,
    armorRoughness: 0.44,
    clothRoughness: 0.74,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        athleticBuild: 'broad',
        outfit: 'tactical_field',
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        bootSlot: 'leather',
        gloveStyle: 'fingerless_tactical',
        shoeStyle: 'combat_boot',
        rolledSleeves: true,
        hasTacticalVest: true,
        hasDropHolster: true,
        hasKneePads: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: false, hair: 'buzz_tactical' });
      addTacticalHeadset(parts, 1.715);
    },
  },

  // 11. SNIPER GHILLIE — Realistic Recon Human Marksman (Real Face Visible, Natural Foliage Shoulder Mantle!)
  {
    slug: 'sniper_ghillie',
    label: 'Espectro Ghillie',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xcb9774,
        eyeHex: 0x4b6333,
        browHex: 0x26231c,
        lipHex: 0x915d4e,
        stubble: true,
        warPaintHex: 0x3b4d29,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x4c6b35),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x374727,
        secondaryHex: 0x26331b,
        accentHex: 0x84cc16,
        camo: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x485633,
        trimHex: 0x2b331e,
        accentHex: 0x84cc16,
      }),
    hairTex: () => buildHairTexture(0x2d271e, 0x5c513e),
    leatherTex: () => buildLeatherTexture(0x3a2e22, 0x84cc16),
    accentHex: 0x84cc16,
    emissiveIntensity: 1.5,
    armorMetalness: 0.20,
    armorRoughness: 0.68,
    clothRoughness: 0.82,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        athleticBuild: 'athletic',
        outfit: 'tactical_field',
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        bootSlot: 'leather',
        gloveStyle: 'fingerless_tactical',
        shoeStyle: 'combat_boot',
        rolledSleeves: true,
        hasTacticalVest: true,
        hasDropHolster: true,
        hasKneePads: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: false, hair: 'modern_fade' });
      addGhillieShoulderMantle(parts);
    },
  },

  // 12. AGENTE TÓXICO — Realistic Bio-Ops Human Specialist (Full Face Visible, Olive/Lime Street Tactical Jacket!)
  {
    slug: 'agente_toxico',
    label: 'Agente Tóxico',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xd29e7d,
        eyeHex: 0x65a30d,
        browHex: 0x22241e,
        lipHex: 0x996252,
        stubble: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x4d8c22),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x1e2c22,
        secondaryHex: 0x121b15,
        accentHex: 0x84cc16,
        camo: true,
        hazardStripes: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x243028,
        trimHex: 0x141c17,
        accentHex: 0xa3e635,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x1f221e, 0x4a5548),
    leatherTex: () => buildLeatherTexture(0x1b211c, 0x84cc16),
    accentHex: 0x84cc16,
    emissiveIntensity: 1.9,
    armorMetalness: 0.42,
    armorRoughness: 0.36,
    clothRoughness: 0.70,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        athleticBuild: 'athletic',
        outfit: 'street_hoodie',
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        bootSlot: 'leather',
        gloveStyle: 'fingerless_tactical',
        shoeStyle: 'combat_boot',
        rolledSleeves: true,
        hasTacticalVest: true,
        hasHoodDown: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: false, hair: 'street_wavy' });
    },
  },

  // 13. COMANDANTE BLINDADO / TITÃ VANGUARDA — Realistic Broad-Shouldered Veteran Commander (Full Face + Beard!)
  {
    slug: 'comandante_blindado',
    label: 'Titã Vanguarda',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xc89574,
        eyeHex: 0x3b2f28,
        browHex: 0x292726,
        lipHex: 0x945e50,
        beard: true,
        scar: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x4f3d30),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x2b3036,
        secondaryHex: 0x1b1e22,
        accentHex: 0xf97316,
        camo: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x3a424d,
        trimHex: 0x1e242c,
        accentHex: 0xf97316,
      }),
    hairTex: () => buildHairTexture(0x2f2e2e, 0x8c8c94),
    leatherTex: () => buildLeatherTexture(0x2b1e16, 0xf59e0b),
    accentHex: 0xf97316,
    emissiveIntensity: 1.7,
    armorMetalness: 0.56,
    armorRoughness: 0.34,
    clothRoughness: 0.72,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        athleticBuild: 'broad',
        outfit: 'tactical_field',
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        bootSlot: 'leather',
        gloveStyle: 'fingerless_tactical',
        shoeStyle: 'combat_boot',
        shortSleeves: true,
        hasTacticalVest: true,
        hasDropHolster: true,
        hasKneePads: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: false, hair: 'buzz_tactical' });
    },
  },

  // 14. TITÃ MECH -> TITÃ EXO-VANGUARDA — Realistic Athletic Human Powerhouse (Visible Real Face, Arms & Hands!)
  {
    slug: 'tita_mech',
    label: 'Titã Vanguarda Exo',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xbd8968,
        eyeHex: 0xd97706,
        browHex: 0x1e1a18,
        lipHex: 0x8d574a,
        stubble: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0xa86420),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x1f2633,
        secondaryHex: 0x12161f,
        accentHex: 0xf97316,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x4b5563,
        trimHex: 0x1f2937,
        accentHex: 0xf97316,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x1c1b1d, 0x4b4a52),
    leatherTex: () => buildLeatherTexture(0x1f2228, 0xf97316),
    accentHex: 0xf97316,
    emissiveIntensity: 1.8,
    armorMetalness: 0.62,
    armorRoughness: 0.28,
    clothRoughness: 0.64,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        athleticBuild: 'broad',
        outfit: 'athleisure_recon',
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        bootSlot: 'leather',
        gloveStyle: 'fingerless_tactical',
        shoeStyle: 'combat_boot',
        shortSleeves: true,
        hasTacticalVest: true,
        hasKneePads: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: false, hair: 'modern_fade' });
    },
  },

  // 15. ANDROID CHAPPIE -> LEO TECH — Realistic Young Male Human Tech-Runner (Rich Warm Brown Skin, Streetwear & Sneakers!)
  {
    slug: 'android_chappie',
    label: 'Leo Tech',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0x8f5d40,
        eyeHex: 0x3b2618,
        browHex: 0x14100e,
        lipHex: 0x764538,
        stubble: true,
      }),
    eyeTex: () => buildRealisticEyeTexture(0x452d1d),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0xd8e2ee,
        secondaryHex: 0x263447,
        accentHex: 0x38bdf8,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x263140,
        trimHex: 0x0f172a,
        accentHex: 0x38bdf8,
      }),
    hairTex: () => buildHairTexture(0x141212, 0x363232),
    leatherTex: () => buildLeatherTexture(0x1c222b, 0x38bdf8),
    accentHex: 0x38bdf8,
    emissiveIntensity: 1.8,
    armorMetalness: 0.34,
    armorRoughness: 0.34,
    clothRoughness: 0.68,
    build: (parts) => {
      addRealisticHumanBody(parts, {
        athleticBuild: 'slim',
        outfit: 'street_hoodie',
        torsoSlot: 'cloth',
        pantsSlot: 'armor',
        bootSlot: 'cloth',
        gloveStyle: 'bare_skin',
        shoeStyle: 'sneaker',
        rolledSleeves: true,
        hasSlingBag: true,
        hasHoodDown: true,
        accentSole: true,
      });
      addFullRealisticHumanHead(parts, { isFemale: false, hair: 'modern_fade' });
    },
  },
];

// ---------------------------------------------------------------------------
// 6 Fluid Skeletal Animation Clips (Idle, Run, Jump, Heal, Loot, Shoot)
// ---------------------------------------------------------------------------
function buildTrack(bone: BoneName, times: number[], eulers: Array<[number, number, number]>): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'XYZ');
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz, 'XYZ');
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values);
}

function buildHeroAnimations(): THREE.AnimationClip[] {
  const idle = new THREE.AnimationClip('Idle', 2.4, [
    buildTrack('Hips', [0, 1.2, 2.4], [[0, 0.14, 0], [0, 0.16, 0], [0, 0.14, 0]]),
    buildTrack('Spine', [0, 1.2, 2.4], [[-0.02, -0.04, 0], [-0.05, -0.02, 0], [-0.02, -0.04, 0]]),
    buildTrack('Chest', [0, 1.2, 2.4], [[0.03, -0.04, 0], [0.06, -0.05, 0], [0.03, -0.04, 0]]),
    buildTrack('Head', [0, 1.2, 2.4], [[0.01, -0.06, 0.01], [-0.02, -0.10, -0.01], [0.01, -0.06, 0.01]]),
    buildTrack('LeftUpperArm', [0, 1.2, 2.4], [[0.14, 0.08, -0.22], [0.18, 0.10, -0.24], [0.14, 0.08, -0.22]]),
    buildTrack('LeftForearm', [0, 1.2, 2.4], [[0.34, -0.18, 0.05], [0.38, -0.16, 0.05], [0.34, -0.18, 0.05]]),
    buildTrack('RightUpperArm', [0, 1.2, 2.4], [[0.42, -0.10, 0.24], [0.46, -0.08, 0.26], [0.42, -0.10, 0.24]]),
    buildTrack('RightForearm', [0, 1.2, 2.4], [[0.66, 0.16, -0.06], [0.70, 0.16, -0.06], [0.66, 0.16, -0.06]]),
    buildTrack('LeftThigh', [0, 2.4], [[0.08, 0.08, -0.07], [0.08, 0.08, -0.07]]),
    buildTrack('RightThigh', [0, 2.4], [[-0.08, -0.10, 0.07], [-0.08, -0.10, 0.07]]),
    buildTrack('LeftShin', [0, 2.4], [[-0.08, 0, 0], [-0.08, 0, 0]]),
    buildTrack('RightShin', [0, 2.4], [[-0.06, 0, 0], [-0.06, 0, 0]]),
  ]);

  const runT = [0, 0.155, 0.31, 0.465, 0.62];
  const run = new THREE.AnimationClip('Run', 0.62, [
    new THREE.VectorKeyframeTrack('Hips.position', runT, [
      0, 0.91, 0,
      0, 0.96, 0,
      0, 0.91, 0,
      0, 0.96, 0,
      0, 0.91, 0,
    ]),
    buildTrack('Spine', runT, [[-0.18, 0.09, 0], [-0.15, 0, 0], [-0.18, -0.09, 0], [-0.15, 0, 0], [-0.18, 0.09, 0]]),
    buildTrack('Chest', runT, [[-0.06, 0.11, 0], [-0.04, 0, 0], [-0.06, -0.11, 0], [-0.04, 0, 0], [-0.06, 0.11, 0]]),
    buildTrack('Head', runT, [[0.18, -0.06, 0], [0.16, 0, 0], [0.18, 0.06, 0], [0.16, 0, 0], [0.18, -0.06, 0]]),
    buildTrack('LeftThigh', runT, [[0.80, 0, 0], [0.12, 0, 0], [-0.68, 0, 0], [0.15, 0, 0], [0.80, 0, 0]]),
    buildTrack('LeftShin', runT, [[-0.36, 0, 0], [-1.08, 0, 0], [-0.42, 0, 0], [-0.18, 0, 0], [-0.36, 0, 0]]),
    buildTrack('RightThigh', runT, [[-0.68, 0, 0], [0.15, 0, 0], [0.80, 0, 0], [0.12, 0, 0], [-0.68, 0, 0]]),
    buildTrack('RightShin', runT, [[-0.42, 0, 0], [-0.18, 0, 0], [-0.36, 0, 0], [-1.08, 0, 0], [-0.42, 0, 0]]),
    buildTrack('LeftUpperArm', runT, [[-0.46, 0, -0.22], [0.16, 0, -0.20], [0.68, 0, -0.18], [0.16, 0, -0.20], [-0.46, 0, -0.22]]),
    buildTrack('LeftForearm', runT, [[0.58, 0, 0], [0.86, 0, 0], [1.05, 0, 0], [0.76, 0, 0], [0.58, 0, 0]]),
    buildTrack('RightUpperArm', runT, [[0.62, 0, 0.22], [0.38, 0, 0.24], [-0.14, 0, 0.24], [0.34, 0, 0.24], [0.62, 0, 0.22]]),
    buildTrack('RightForearm', runT, [[0.86, 0.16, 0], [0.70, 0.16, 0], [0.58, 0.14, 0], [0.74, 0.16, 0], [0.86, 0.16, 0]]),
  ]);

  const jumpT = [0, 0.4, 0.8];
  const jump = new THREE.AnimationClip('Jump', 0.8, [
    new THREE.VectorKeyframeTrack('Hips.position', jumpT, [0, 0.95, 0, 0, 0.99, 0, 0, 0.95, 0]),
    buildTrack('Spine', jumpT, [[-0.14, 0, 0], [-0.20, 0, 0], [-0.14, 0, 0]]),
    buildTrack('LeftThigh', jumpT, [[0.85, 0, 0], [0.95, 0, 0], [0.85, 0, 0]]),
    buildTrack('LeftShin', jumpT, [[-1.12, 0, 0], [-1.25, 0, 0], [-1.12, 0, 0]]),
    buildTrack('RightThigh', jumpT, [[-0.25, 0, 0], [-0.15, 0, 0], [-0.25, 0, 0]]),
    buildTrack('RightShin', jumpT, [[-0.58, 0, 0], [-0.72, 0, 0], [-0.58, 0, 0]]),
    buildTrack('LeftUpperArm', jumpT, [[0.65, 0, -0.48], [0.78, 0, -0.56], [0.65, 0, -0.48]]),
    buildTrack('LeftForearm', jumpT, [[0.52, 0, 0], [0.62, 0, 0], [0.52, 0, 0]]),
    buildTrack('RightUpperArm', jumpT, [[0.48, 0, 0.38], [0.58, 0, 0.45], [0.48, 0, 0.38]]),
    buildTrack('RightForearm', jumpT, [[0.62, 0.2, 0], [0.72, 0.2, 0], [0.62, 0.2, 0]]),
  ]);

  const healT = [0, 0.25, 0.5, 0.75, 1.0];
  const heal = new THREE.AnimationClip('Heal', 1.0, [
    new THREE.VectorKeyframeTrack('Hips.position', healT, [
      0, 0.75, 0,
      0, 0.73, 0,
      0, 0.75, 0,
      0, 0.73, 0,
      0, 0.75, 0,
    ]),
    buildTrack('Spine', healT, [[-0.28, 0, 0], [-0.34, 0.05, 0], [-0.28, 0, 0], [-0.34, -0.05, 0], [-0.28, 0, 0]]),
    buildTrack('Head', healT, [[0.34, 0, 0], [0.38, -0.06, 0], [0.34, 0, 0], [0.38, 0.06, 0], [0.34, 0, 0]]),
    buildTrack('LeftThigh', healT, [[0.72, 0, 0], [0.74, 0, 0], [0.72, 0, 0], [0.74, 0, 0], [0.72, 0, 0]]),
    buildTrack('LeftShin', healT, [[-1.18, 0, 0], [-1.20, 0, 0], [-1.18, 0, 0], [-1.20, 0, 0], [-1.18, 0, 0]]),
    buildTrack('RightThigh', healT, [[0.48, 0, 0], [0.50, 0, 0], [0.48, 0, 0], [0.50, 0, 0], [0.48, 0, 0]]),
    buildTrack('RightShin', healT, [[-0.95, 0, 0], [-0.98, 0, 0], [-0.95, 0, 0], [-0.98, 0, 0], [-0.95, 0, 0]]),
    buildTrack('LeftUpperArm', healT, [[0.78, -0.45, -0.10], [0.95, -0.58, -0.14], [0.78, -0.45, -0.10], [0.92, -0.52, -0.12], [0.78, -0.45, -0.10]]),
    buildTrack('LeftForearm', healT, [[1.25, -0.35, 0], [1.45, -0.42, 0], [1.25, -0.35, 0], [1.42, -0.40, 0], [1.25, -0.35, 0]]),
    buildTrack('RightUpperArm', healT, [[0.82, 0.48, 0.10], [0.68, 0.38, 0.12], [0.82, 0.48, 0.10], [0.66, 0.36, 0.12], [0.82, 0.48, 0.10]]),
    buildTrack('RightForearm', healT, [[1.30, 0.32, 0], [1.15, 0.25, 0], [1.30, 0.32, 0], [1.12, 0.24, 0], [1.30, 0.32, 0]]),
  ]);

  const lootT = [0, 0.22, 0.38, 0.55];
  const loot = new THREE.AnimationClip('Loot', 0.55, [
    new THREE.VectorKeyframeTrack('Hips.position', lootT, [0, 0.91, 0, 0, 0.69, 0, 0, 0.73, 0, 0, 0.91, 0]),
    buildTrack('Spine', lootT, [[-0.12, 0, 0], [-0.52, 0.22, 0], [-0.42, 0.16, 0], [-0.12, 0, 0]]),
    buildTrack('Head', lootT, [[0.14, 0, 0], [0.35, -0.14, 0], [0.28, -0.10, 0], [0.14, 0, 0]]),
    buildTrack('LeftThigh', lootT, [[0.1, 0, 0], [0.64, 0, 0], [0.54, 0, 0], [0.1, 0, 0]]),
    buildTrack('LeftShin', lootT, [[-0.15, 0, 0], [-1.02, 0, 0], [-0.84, 0, 0], [-0.15, 0, 0]]),
    buildTrack('RightThigh', lootT, [[-0.08, 0, 0], [0.36, 0, 0], [0.28, 0, 0], [-0.08, 0, 0]]),
    buildTrack('RightShin', lootT, [[-0.12, 0, 0], [-0.68, 0, 0], [-0.54, 0, 0], [-0.12, 0, 0]]),
    buildTrack('LeftUpperArm', lootT, [[0.32, 0, -0.12], [1.32, -0.18, -0.08], [1.02, -0.35, -0.10], [0.32, 0, -0.12]]),
    buildTrack('LeftForearm', lootT, [[0.45, 0, 0], [0.25, 0, 0], [0.75, -0.25, 0], [0.45, 0, 0]]),
    buildTrack('RightUpperArm', lootT, [[0.34, 0, 0.16], [0.22, 0.15, 0.24], [0.28, 0.12, 0.20], [0.34, 0, 0.16]]),
  ]);

  const shootT = [0, 0.06, 0.16, 0.28];
  const shoot = new THREE.AnimationClip('Shoot', 0.28, [
    buildTrack('Spine', shootT, [[-0.05, 0.10, 0], [0.06, 0.14, 0], [-0.02, 0.10, 0], [-0.05, 0.10, 0]]),
    buildTrack('Chest', shootT, [[0.02, 0.06, 0], [0.08, 0.08, 0], [0.03, 0.06, 0], [0.02, 0.06, 0]]),
    buildTrack('RightUpperArm', shootT, [[0.98, 0.08, 0.12], [1.16, 0.08, 0.12], [1.00, 0.08, 0.12], [0.98, 0.08, 0.12]]),
    buildTrack('RightForearm', shootT, [[0.52, 0.14, 0], [0.64, 0.14, 0], [0.54, 0.14, 0], [0.52, 0.14, 0]]),
    buildTrack('LeftUpperArm', shootT, [[0.88, -0.38, -0.08], [1.02, -0.36, -0.08], [0.90, -0.38, -0.08], [0.88, -0.38, -0.08]]),
    buildTrack('LeftForearm', shootT, [[0.72, -0.22, 0], [0.82, -0.20, 0], [0.74, -0.22, 0], [0.72, -0.22, 0]]),
  ]);

  return [idle, run, jump, heal, loot, shoot];
}

// ---------------------------------------------------------------------------
// Export All 15 Photorealistic Human Hero GLBs
// ---------------------------------------------------------------------------
async function generateAllHeroGlbs(): Promise<void> {
  installNodeGlbShims();
  const outDir = path.resolve(process.cwd(), 'public', 'models', 'heroes');
  fs.mkdirSync(outDir, { recursive: true });

  const exporter = new GLTFExporter();
  const clips = buildHeroAnimations();

  for (const recipe of HERO_RECIPES) {
    const parts: SkinnedPart[] = [];
    recipe.build(parts);

    const bySlot: Record<MatSlot, SkinnedPart[]> = {
      skin: [],
      eye: [],
      cloth: [],
      armor: [],
      hair: [],
      leather: [],
      emissive: [],
    };
    for (const p of parts) {
      bySlot[p.slot].push(p);
    }

    const { skeleton, hips } = buildHeroSkeleton();
    const root = new THREE.Group();
    root.name = recipe.slug;
    root.add(hips);

    const disposables: Array<{ dispose: () => void }> = [];

    const skinTex = bySlot.skin.length ? recipe.skinTex() : null;
    const eyeTex = bySlot.eye.length ? recipe.eyeTex() : null;
    const clothTex = bySlot.cloth.length ? recipe.clothTex() : null;
    const armorTex = bySlot.armor.length ? recipe.armorTex() : null;
    const hairTex = bySlot.hair.length ? recipe.hairTex() : null;
    const leatherTex = bySlot.leather.length
      ? (recipe.leatherTex ? recipe.leatherTex() : buildLeatherTexture(0x231d1a))
      : null;
    for (const t of [skinTex, eyeTex, clothTex, armorTex, hairTex, leatherTex]) {
      if (t) disposables.push(t);
    }

    const slotMaterials: Record<MatSlot, THREE.MeshStandardMaterial> = {
      skin: new THREE.MeshStandardMaterial({
        name: 'Mat_Skin',
        map: skinTex,
        roughness: 0.50,
        metalness: 0.0,
      }),
      eye: new THREE.MeshStandardMaterial({
        name: 'Mat_Eye',
        map: eyeTex,
        roughness: 0.06,
        metalness: 0.04,
      }),
      cloth: new THREE.MeshStandardMaterial({
        name: 'Mat_Cloth',
        map: clothTex,
        roughness: recipe.clothRoughness,
        metalness: 0.04,
      }),
      armor: new THREE.MeshStandardMaterial({
        name: 'Mat_Armor',
        map: armorTex,
        roughness: recipe.armorRoughness,
        metalness: recipe.armorMetalness,
      }),
      hair: new THREE.MeshStandardMaterial({
        name: 'Mat_Hair',
        map: hairTex,
        roughness: 0.42,
        metalness: 0.05,
      }),
      leather: new THREE.MeshStandardMaterial({
        name: 'Mat_Leather',
        map: leatherTex,
        roughness: 0.40,
        metalness: 0.06,
      }),
      emissive: new THREE.MeshStandardMaterial({
        name: 'Mat_AccentHDR',
        color: recipe.accentHex,
        emissive: recipe.accentHex,
        emissiveIntensity: recipe.emissiveIntensity,
        roughness: 0.12,
        metalness: 0.22,
      }),
    };

    let totalTris = 0;
    let meshCount = 0;

    for (const slot of ['skin', 'eye', 'cloth', 'armor', 'hair', 'leather', 'emissive'] as MatSlot[]) {
      const geo = mergeSlotParts(bySlot[slot]);
      if (!geo) continue;
      const mat = slotMaterials[slot];
      const sm = new THREE.SkinnedMesh(geo, mat);
      sm.name = `${recipe.slug}_${slot}`;
      sm.bind(skeleton);
      root.add(sm);
      disposables.push(geo, mat);
      totalTris += geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
      meshCount++;
    }

    const glbBuffer = (await exporter.parseAsync(root, {
      binary: true,
      animations: clips,
    })) as ArrayBuffer;

    const outPath = path.join(outDir, `${recipe.slug}.glb`);
    fs.writeFileSync(outPath, Buffer.from(glbBuffer));
    for (const d of disposables) d.dispose();

    console.log(
      `[HUMAN 3D GLB] ${recipe.slug}.glb (${recipe.label}) — ${Math.round(totalTris)} smooth tris, ${meshCount} PBR slots, ${(
        glbBuffer.byteLength / 1024
      ).toFixed(1)} KB`,
    );
  }
}

generateAllHeroGlbs().catch((err) => {
  console.error('GLB generation failed:', err);
  process.exit(1);
});
