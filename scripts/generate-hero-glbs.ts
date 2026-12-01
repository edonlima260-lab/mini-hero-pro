/**
 * Free Fire 2026 Next-Gen Sculpted Multi-Material Rigged Hero GLB Generator
 *
 * Generates 10 high-detail, smooth-shaded, anatomically sculpted rigged & animated
 * .glb hero characters into public/models/heroes/*.glb with:
 *  - True smooth-shaded indexed BufferGeometries (normals computed BEFORE merging!)
 *  - Sculpted stylized-realistic 2026 proportions (V-jaw, nose, lips, ears, brow, contoured torso,
 *    muscular limbs, layered jackets, 3D ballistic vests, pouches, drop-leg holsters, knee pads,
 *    multi-part lugged combat boots, open-front tactical hoods, layered 3D sculpted hair locks)
 *  - 5 semantic PBR material slots per hero (Mat_Skin, Mat_Cloth, Mat_Armor, Mat_Hair, Mat_AccentHDR)
 *    with crisp 512x512 procedural textures (upgraded to 1024x1024 6-map Unity HDRP at runtime)
 *  - 17-bone full humanoid skeleton + 6 fluid skeletal animation clips:
 *    Idle (heroic Free Fire stance), Run, Jump, Heal, Loot, Shoot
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
// High-Resolution 512x512 Procedural Texture Painter (RGBA)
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
// 512x512 Semantic PBR Texture Generators (Skin, Cloth, Armor, Hair, HDR)
// ---------------------------------------------------------------------------

/**
 * Generates a 512x512 Free Fire 2026 Stylized-Realistic Face & Skin Texture.
 * Our sculpted head rotates UV so that front (-Z) maps precisely to U = 0.50!
 * V = 0 is top of head, V = 1 is chin/neck (flipY = false).
 */
function buildFaceSkinTexture(opts: {
  skinHex: number;
  eyeHex: number;
  browHex: number;
  lipHex: number;
  isFemale?: boolean;
  stubble?: boolean;
  warPaintHex?: number;
  scar?: boolean;
  eyepatch?: boolean;
  wolfFace?: boolean;
  furSecondaryHex?: number;
}): THREE.DataTexture {
  const S = 512;
  const p = new TexturePainter(S);
  const skin = hexToRgb(opts.skinHex);
  const skinShadow = shadeRgb(skin, 0.78);
  const skinWarm = mixRgb(skin, [225, 118, 96], 0.22);
  const skinHighlight = mixRgb(skin, [255, 245, 234], 0.24);
  const brow = hexToRgb(opts.browHex);
  const eyeCol = hexToRgb(opts.eyeHex);
  const lip = hexToRgb(opts.lipHex);

  // Base smooth skin gradient with subtle forehead-to-chin warmth
  p.vGrad(0, 0, S, S, shadeRgb(skin, 0.94), skinShadow);
  // Central face warmth & organic skin micro-variation
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = (hash2d(x, y, 17) - 0.5) * 6;
      const idx = (y * S + x) * 4;
      p.data[idx] = Math.max(0, Math.min(255, p.data[idx] + n));
      p.data[idx + 1] = Math.max(0, Math.min(255, p.data[idx + 1] + n * 0.85));
      p.data[idx + 2] = Math.max(0, Math.min(255, p.data[idx + 2] + n * 0.75));
    }
  }

  if (opts.wolfFace) {
    // Stylized Dire Wolf Fur Facial Markings
    const furLight = hexToRgb(opts.furSecondaryHex ?? 0xd8dee9);
    const furDark = shadeRgb(skin, 0.58);
    // Directional fur strokes
    for (let i = 0; i < 4200; i++) {
      const fx = Math.floor(hash2d(i, 1, 91) * S);
      const fy = Math.floor(hash2d(i, 2, 91) * S);
      const len = 10 + hash2d(i, 3, 91) * 18;
      const col = hash2d(i, 4, 91) > 0.55 ? furLight : furDark;
      p.line(fx, fy, fx + (fx < S * 0.5 ? -3 : 3), fy + len, col, 2.2, 0.28);
    }
    // Bright cheek & snout mask
    p.ellipse(256, 315, 72, 68, furLight, 0.78, 0.65);
    p.ellipse(256, 200, 88, 36, furDark, 0.62, 0.6);
    // Fierce predator amber eyes
    for (const side of [-1, 1]) {
      const ex = 256 + side * 42;
      const ey = 248;
      p.ellipse(ex, ey, 22, 13, [14, 16, 20], 0.96, 0.25);
      p.ellipse(ex, ey, 16, 9, eyeCol, 0.98, 0.2);
      p.ellipse(ex, ey, 5, 8, [12, 12, 14], 1, 0.1);
      p.ellipse(ex - 4, ey - 3, 3.5, 3.5, [255, 250, 220], 0.95);
    }
    // Dark snout bridge & nose leather
    p.ellipse(256, 304, 24, 15, [18, 20, 24], 0.95, 0.25);
    p.line(256, 318, 256, 342, [18, 20, 24], 4, 0.9);
    p.line(232, 346, 256, 340, [18, 20, 24], 4, 0.9);
    p.line(280, 346, 256, 340, [18, 20, 24], 4, 0.9);
    return p.toDataTexture();
  }

  // Soft studio face contour: sunlit forehead/cheeks, shaded eye sockets & under-jaw
  p.ellipse(256, 175, 86, 46, skinHighlight, 0.35, 0.85);
  p.ellipse(256, 282, 16, 44, skinHighlight, 0.38, 0.75); // nose bridge highlight
  p.ellipse(256, 310, 20, 10, skinShadow, 0.34, 0.75); // under nose shadow
  p.ellipse(212, 294, 34, 24, skinWarm, opts.isFemale ? 0.34 : 0.18, 0.85); // left cheek blush
  p.ellipse(300, 294, 34, 24, skinWarm, opts.isFemale ? 0.34 : 0.18, 0.85); // right cheek blush
  p.ellipse(256, 392, 95, 42, skinShadow, 0.45, 0.75); // jawline/neck AO

  // Subtle stubble / 5-o'clock shadow for rugged male agents
  if (opts.stubble) {
    p.ellipse(256, 354, 62, 38, shadeRgb(skin, 0.68), 0.32, 0.65);
    for (let i = 0; i < 650; i++) {
      const sx = 200 + hash2d(i, 1, 55) * 112;
      const sy = 324 + hash2d(i, 2, 55) * 58;
      p.blendPixel(sx, sy, shadeRgb(skin, 0.52), 0.42);
    }
  }

  // Orbital eye socket soft shading
  for (const side of [-1, 1]) {
    const ex = 256 + side * 38;
    const ey = 252;
    p.ellipse(ex, ey, 26, 17, skinShadow, 0.42, 0.75);
    p.ellipse(ex, ey + 11, 20, 6, skinShadow, 0.25, 0.7);
  }

  // High-detail Free Fire 2026 Stylized-Realistic Eyes (centered at U=0.5 ± 0.074, V=0.49)
  for (const side of [-1, 1]) {
    if (opts.eyepatch && side === -1) {
      // Dark tactical eyepatch pad + diagonal strap
      p.ellipse(218, 252, 26, 20, [20, 24, 32], 0.98, 0.15);
      p.line(150, 212, 256, 262, [24, 28, 36], 8, 0.95);
      continue;
    }
    const ex = 256 + side * 38;
    const ey = 252;
    const ew = opts.isFemale ? 18.5 : 17.0;
    const eh = opts.isFemale ? 11.2 : 9.2;

    // Sclera (slightly warm off-white with upper eyelid shadow)
    p.ellipse(ex, ey, ew, eh, [244, 246, 250], 0.98, 0.16);
    p.ellipse(ex, ey - eh * 0.45, ew, eh * 0.55, [190, 198, 212], 0.45, 0.5);

    // Rich shaded Iris + limbal ring + pupil + dual studio catchlights
    const ir = opts.isFemale ? 9.6 : 8.4;
    p.ellipse(ex, ey + 0.5, ir + 1.4, ir + 1.4, shadeRgb(eyeCol, 0.35), 0.98, 0.18);
    p.ellipse(ex, ey + 0.5, ir, ir, eyeCol, 0.98, 0.15);
    p.ellipse(ex, ey + 2.5, ir * 0.78, ir * 0.55, mixRgb(eyeCol, [255, 255, 255], 0.38), 0.65, 0.5);
    p.ellipse(ex, ey + 0.3, ir * 0.48, ir * 0.48, [12, 14, 18], 1.0, 0.12);
    // Bright studio catchlight dots (makes eyes look alive in Unity HDRP!)
    p.ellipse(ex - 3.0, ey - 2.6, 2.7, 2.7, [255, 255, 255], 0.96, 0.2);
    p.ellipse(ex + 2.8, ey + 2.4, 1.4, 1.4, [235, 245, 255], 0.72, 0.2);

    // Upper lash line & eyeliner wing (sharper & fuller on female heroes)
    const lashThick = opts.isFemale ? 4.4 : 3.2;
    p.line(ex - ew - 2, ey - 2, ex - ew * 0.3, ey - eh - 0.5, [18, 16, 22], lashThick, 0.96);
    p.line(ex - ew * 0.3, ey - eh - 0.5, ex + ew * 0.4, ey - eh - 0.5, [18, 16, 22], lashThick, 0.96);
    p.line(ex + ew * 0.4, ey - eh - 0.5, ex + ew + (opts.isFemale ? 4 : 1), ey - (opts.isFemale ? 4 : 1), [18, 16, 22], lashThick * 0.9, 0.95);
    // Subtle lower lid line
    p.line(ex - ew * 0.65, ey + eh - 0.5, ex + ew * 0.65, ey + eh - 0.5, shadeRgb(skin, 0.52), 1.8, 0.52);
    // Upper eyelid crease
    p.line(ex - ew * 0.75, ey - eh - 5, ex + ew * 0.75, ey - eh - 5, shadeRgb(skin, 0.65), 1.8, 0.55);

    // Sculpted expressive eyebrows
    const bxIn = ex - side * 19;
    const bxMid = ex + side * 4;
    const bxOut = ex + side * 24;
    const byIn = ey - (opts.isFemale ? 18 : 16);
    const byMid = ey - (opts.isFemale ? 23 : 20);
    const byOut = ey - (opts.isFemale ? 19 : 17);
    const browT = opts.isFemale ? 4.2 : 6.0;
    p.line(bxIn, byIn, bxMid, byMid, brow, browT, 0.92);
    p.line(bxMid, byMid, bxOut, byOut, brow, browT * 0.72, 0.88);
  }

  // Nostrils & Nose Tip Shading
  p.ellipse(247, 304, 4.5, 2.8, shadeRgb(skin, 0.52), 0.72, 0.4);
  p.ellipse(265, 304, 4.5, 2.8, shadeRgb(skin, 0.52), 0.72, 0.4);
  p.ellipse(256, 297, 8, 5, skinHighlight, 0.4, 0.7);

  // Sculpted Lips (Cupid's bow upper lip + glossy lower lip highlight)
  const lipW = opts.isFemale ? 23 : 21;
  const lipY = 335;
  p.ellipse(256 - 7, lipY - 3, lipW * 0.52, opts.isFemale ? 5.8 : 4.2, shadeRgb(lip, 0.88), 0.92, 0.3);
  p.ellipse(256 + 7, lipY - 3, lipW * 0.52, opts.isFemale ? 5.8 : 4.2, shadeRgb(lip, 0.88), 0.92, 0.3);
  p.ellipse(256, lipY + 4, lipW * 0.85, opts.isFemale ? 6.8 : 5.0, lip, 0.94, 0.32);
  p.line(256 - lipW, lipY, 256 + lipW, lipY, shadeRgb(lip, 0.5), 2.2, 0.85);
  p.ellipse(256, lipY + 4.5, 11, 2.8, mixRgb(lip, [255, 240, 240], 0.55), opts.isFemale ? 0.52 : 0.22, 0.55);

  // Optional Tactical War-Paint or Battle Scar
  if (opts.warPaintHex !== undefined) {
    const wp = hexToRgb(opts.warPaintHex);
    p.line(196, 276, 232, 286, wp, 6, 0.78);
    p.line(316, 276, 280, 286, wp, 6, 0.78);
  }
  if (opts.scar) {
    p.line(292, 224, 308, 288, [160, 72, 68], 3.2, 0.76);
  }

  return p.toDataTexture();
}

/**
 * Generates a 512x512 Tactical Ripstop Cloth / Tailored Fabric / Leather Texture
 * with woven micro-grid, stitched seams, pocket flaps, tactical stripes & fabric fold AO.
 */
function buildTacticalClothTexture(opts: {
  primaryHex: number;
  secondaryHex: number;
  accentHex: number;
  isSuit?: boolean;
  isLeather?: boolean;
  camo?: boolean;
  hazardStripes?: boolean;
}): THREE.DataTexture {
  const S = 256;
  const p = new TexturePainter(S);
  const c1 = hexToRgb(opts.primaryHex);
  const c2 = hexToRgb(opts.secondaryHex);
  const acc = hexToRgb(opts.accentHex);

  // Subtle vertical tonal shading
  p.vGrad(0, 0, S, S, shadeRgb(c1, 1.07), shadeRgb(c1, 0.84));

  // Ripstop diamond micro-weave OR fine worsted suit twill OR leather pebble grain
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = (y * S + x) * 4;
      let delta = 0;
      if (opts.isSuit) {
        const twill = ((x + y) & 3) === 0 ? 5 : -2;
        delta = twill + (hash2d(x, y, 21) - 0.5) * 4;
      } else if (opts.isLeather) {
        const grain = Math.sin(x * 0.42) * Math.cos(y * 0.42) * 5;
        delta = grain + (hash2d(x, y, 33) - 0.5) * 9;
      } else {
        // Ripstop tactical grid (every 8px reinforced thread + micro cross-hatch)
        const grid = x % 8 === 0 || y % 8 === 0 ? 7 : 0;
        const weave = ((x ^ y) & 1) === 0 ? 3 : -3;
        delta = grid + weave + (hash2d(x, y, 11) - 0.5) * 6;
      }
      // Subtle organic cloth fold ripples
      const fold = Math.sin(x * 0.045 + Math.sin(y * 0.025) * 1.8) * 6;
      const tot = delta + fold;
      p.data[idx] = Math.max(0, Math.min(255, p.data[idx] + tot));
      p.data[idx + 1] = Math.max(0, Math.min(255, p.data[idx + 1] + tot));
      p.data[idx + 2] = Math.max(0, Math.min(255, p.data[idx + 2] + tot));
    }
  }

  // Optional tactical urban/bio camo patches
  if (opts.camo) {
    for (let i = 0; i < 42; i++) {
      const cx = hash2d(i, 1, 71) * S;
      const cy = hash2d(i, 2, 71) * S;
      const rx = 24 + hash2d(i, 3, 71) * 46;
      const ry = 16 + hash2d(i, 4, 71) * 32;
      p.ellipse(cx, cy, rx, ry, i % 3 === 0 ? shadeRgb(c2, 0.85) : c2, 0.36, 0.35);
    }
  }

  // Secondary tactical panels & double-stitched seams
  if (!opts.isSuit) {
    // Upper yoke & lower panel contrast
    p.rect(0, 0, S, 72, c2, 0.48);
    p.rect(0, S - 88, S, 88, shadeRgb(c2, 0.86), 0.52);
    // Horizontal stitched seams
    for (const sy of [72, 196, 332, S - 88]) {
      p.rect(0, sy - 2, S, 4, shadeRgb(c1, 0.5), 0.75);
      for (let x = 6; x < S; x += 12) {
        p.rect(x, sy - 6, 5, 2, shadeRgb(c1, 1.32), 0.55);
        p.rect(x, sy + 5, 5, 2, shadeRgb(c1, 1.32), 0.55);
      }
    }
    // Vertical seam lines & piping
    for (const sx of [128, 256, 384]) {
      p.rect(sx - 2, 0, 4, S, shadeRgb(c1, 0.52), 0.65);
    }
    // Accent technical piping trim
    p.rect(0, 194, S, 6, acc, 0.85);
    p.rect(0, S - 92, S, 5, acc, 0.82);
  } else {
    // Executive tailored suit seams, subtle vertical pinstripe & crisp lapel crease
    for (let x = 0; x < S; x += 16) {
      p.rect(x, 0, 1, S, shadeRgb(c1, 0.92), 0.45);
    }
    p.rect(254, 0, 4, S, shadeRgb(c1, 0.62), 0.5);
  }

  if (opts.hazardStripes) {
    // Bio-hazard diagonal warning band along lower cuff/hem
    for (let x = -64; x < S + 64; x += 28) {
      p.line(x, S - 76, x + 28, S - 46, acc, 10, 0.85);
    }
  }

  return p.toDataTexture();
}

/**
 * Generates a 512x512 CNC Brushed Titanium / Carbon-Fiber Tactical Armor Texture
 * with panel bevels, hex rivets, carbon weave & metallic edge-wear highlights.
 */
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

  p.vGrad(0, 0, S, S, shadeRgb(base, 1.12), shadeRgb(base, 0.82));

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = (y * S + x) * 4;
      let d = 0;
      if (opts.carbon) {
        // 2x2 diagonal twill carbon fiber weave
        const cell = ((x >> 2) + (y >> 2)) & 3;
        d = cell < 2 ? 9 : -8;
        d += (hash2d(x, y, 47) - 0.5) * 4;
      } else {
        // Directional CNC brushed titanium streaks
        const streak = (hash2d(x >> 3, y, 59) - 0.5) * 14;
        d = streak + (hash2d(x, y, 61) - 0.5) * 4;
      }
      p.data[idx] = Math.max(0, Math.min(255, p.data[idx] + d));
      p.data[idx + 1] = Math.max(0, Math.min(255, p.data[idx + 1] + d));
      p.data[idx + 2] = Math.max(0, Math.min(255, p.data[idx + 2] + d));
    }
  }

  // Beveled armor plate seams + subtle specular edge-wear
  for (const py of [64, 192, 320, 448]) {
    p.rect(0, py - 3, S, 4, shadeRgb(base, 0.35), 0.9);
    p.rect(0, py + 1, S, 2, shadeRgb(base, 1.38), 0.72); // edge highlight
  }
  for (const px of [96, 256, 416]) {
    p.rect(px - 2, 0, 3, S, shadeRgb(base, 0.38), 0.85);
    p.rect(px + 1, 0, 2, S, shadeRgb(base, 1.35), 0.65);
  }
  // Accent stripe + tactical rivets
  p.rect(0, 182, S, 8, acc, 0.9);
  p.rect(0, 326, S, 6, trim, 0.85);
  for (let rx = 32; rx < S; rx += 64) {
    for (const ry of [80, 208, 336]) {
      p.ellipse(rx, ry, 5, 5, shadeRgb(base, 0.3), 0.9);
      p.ellipse(rx - 1, ry - 1, 2.5, 2.5, shadeRgb(base, 1.5), 0.85);
    }
  }

  return p.toDataTexture();
}

/**
 * Generates a realistic grained tactical leather texture for combat boots, gloves, holsters & belts.
 */
function buildLeatherTexture(baseHex: number, stitchHex = 0x9ca3af): THREE.DataTexture {
  const S = 256;
  const p = new TexturePainter(S);
  const base = hexToRgb(baseHex);
  const stitch = hexToRgb(stitchHex);
  p.vGrad(0, 0, S, S, shadeRgb(base, 1.1), shadeRgb(base, 0.82));

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = (y * S + x) * 4;
      const pebble = (hash2d(x >> 1, y >> 1, 311) - 0.5) * 16;
      const crease = Math.sin(y * 0.24 + hash2d(x >> 3, y >> 3, 317) * 2.5) * 5;
      const d = pebble + crease;
      p.data[idx] = Math.max(0, Math.min(255, p.data[idx] + d));
      p.data[idx + 1] = Math.max(0, Math.min(255, p.data[idx + 1] + d));
      p.data[idx + 2] = Math.max(0, Math.min(255, p.data[idx + 2] + d));
    }
  }
  for (const sy of [64, 192]) {
    p.rect(0, sy - 2, S, 3, shadeRgb(base, 0.42), 0.85);
    for (let x = 4; x < S; x += 12) {
      p.rect(x, sy - 6, 5, 2, stitch, 0.55);
      p.rect(x, sy + 4, 5, 2, stitch, 0.55);
    }
  }
  return p.toDataTexture();
}

/**
 * Generates a 512x512 Anisotropic Hair Strand Texture with rich depth & specular sheen band.
 */
function buildHairTexture(hairHex: number, highlightHex?: number): THREE.DataTexture {
  const S = 256;
  const p = new TexturePainter(S);
  const base = hexToRgb(hairHex);
  const dark = shadeRgb(base, 0.56);
  const hi = highlightHex !== undefined ? hexToRgb(highlightHex) : mixRgb(base, [255, 252, 246], 0.36);

  p.vGrad(0, 0, S, S, dark, base);
  // Specular anisotropic highlight halo band around middle
  for (let y = 0; y < S; y++) {
    const band = Math.exp(-Math.pow((y - S * 0.42) / 56, 2));
    for (let x = 0; x < S; x++) {
      const strand = Math.sin(x * 0.72 + Math.sin(y * 0.03) * 3.0) * 0.5 + 0.5;
      const micro = hash2d(x >> 1, y >> 4, 83);
      const t = Math.max(0, Math.min(1, strand * 0.45 + micro * 0.35 + band * 0.45));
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
// Multi-Material Smooth-Shaded Indexed Geometry System
// ---------------------------------------------------------------------------
type MatSlot = 'skin' | 'cloth' | 'armor' | 'hair' | 'leather' | 'emissive';

interface SkinnedPart {
  geo: THREE.BufferGeometry;
  slot: MatSlot;
  bone: BoneName;
  boneB?: BoneName;
  blendStartY?: number;
  blendEndY?: number;
}

/**
 * Merges SkinnedParts of the same material slot while PRESERVING smooth indexed vertex normals!
 * CRITICAL: Never calls computeVertexNormals() on non-indexed geometry!
 */
function mergeSlotParts(parts: SkinnedPart[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;

  let totalVerts = 0;
  let totalIndices = 0;

  const prepared = parts.map((p) => {
    const g = p.geo.clone();
    // Ensure smooth normals exist BEFORE any merging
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
// High-Craft Free Fire 2026 Sculpted Geometry Primitives
// ---------------------------------------------------------------------------

/** Builds a smooth sculpted organic lathe tube with elliptical cross-section deformation */
function buildSculptedLathe(
  profile: Array<{ y: number; rx: number; rz: number; zOff?: number }>,
  radialSegs = 24,
  cx = 0,
  cz = 0,
): THREE.BufferGeometry {
  const pts = profile.map((p) => new THREE.Vector2(Math.max(0.002, p.rx), p.y));
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  const pos = geo.attributes.position;
  const rows = profile.length;
  for (let i = 0; i < pos.count; i++) {
    const rIdx = i % rows;
    const pr = profile[rIdx];
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const scaleZ = pr.rz / Math.max(0.002, pr.rx);
    pos.setXYZ(i, x + cx, y, z * scaleZ + (pr.zOff ?? 0) + cz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a Free Fire 2026 Stylized-Realistic Sculpted Human Head facing -Z.
 * UV is aligned so front (-Z) sits at U = 0.50, V = 0.49 = eye level!
 */
function buildSculptedHumanHead(opts: {
  isFemale?: boolean;
  centerY?: number;
  scale?: number;
}): THREE.BufferGeometry {
  const cy = opts.centerY ?? 1.725;
  const s = opts.scale ?? 1.0;
  const fem = Boolean(opts.isFemale);

  // Rotate Y by +PI/2 so Three.js SphereGeometry's U=0.5 faces -Z!
  const geo = new THREE.SphereGeometry(0.118 * s, 32, 24);
  geo.rotateY(Math.PI * 0.5);

  // Align SphereGeometry UV.y with glTF flipY=false so image row 0 is top of head and row 511 is chin!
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

    // Cranial elongation (height > depth > width)
    y *= 1.18;
    x *= fem ? 0.91 : 0.96;
    z *= 1.04;

    // Back of cranium fullness (+Z)
    if (nz > 0.15 && ny > -0.2) {
      z += 0.012 * s * Math.max(0, nz) * Math.max(0, 1 - Math.abs(ny - 0.25));
    }

    // Tapered athletic jawline & chin (y < 0)
    if (ny < 0) {
      const jawT = Math.min(1, -ny);
      const taper = fem ? 1 - jawT * 0.34 : 1 - jawT * 0.24;
      x *= taper;
      // Defined chin protrusion forward (-Z)
      if (nz < -0.2 && ny < -0.55) {
        const chinMask = Math.max(0, (-ny - 0.55) / 0.45) * Math.max(0, 1 - Math.abs(nx) * 2.1);
        z -= (fem ? 0.014 : 0.018) * s * chinMask;
        y -= 0.010 * s * chinMask;
      }
    }

    // Front face sculpting (nz < -0.2)
    if (nz < -0.2) {
      const frontMask = Math.max(0, (-nz - 0.2) / 0.8);
      // Brow ridge prominence
      const browBand = Math.exp(-Math.pow((ny - 0.22) / 0.14, 2)) * Math.max(0, 1 - Math.abs(nx) * 1.15);
      z -= (fem ? 0.005 : 0.010) * s * browBand * frontMask;

      // Subtle eye socket recess
      const eyeSocketL = Math.exp(-Math.pow((nx - 0.30) / 0.17, 2) - Math.pow((ny - 0.04) / 0.12, 2));
      const eyeSocketR = Math.exp(-Math.pow((nx + 0.30) / 0.17, 2) - Math.pow((ny - 0.04) / 0.12, 2));
      z += 0.008 * s * (eyeSocketL + eyeSocketR) * frontMask;

      // Cheekbone definition
      const cheekL = Math.exp(-Math.pow((nx - 0.46) / 0.22, 2) - Math.pow((ny + 0.14) / 0.16, 2));
      const cheekR = Math.exp(-Math.pow((nx + 0.46) / 0.22, 2) - Math.pow((ny + 0.14) / 0.16, 2));
      z -= 0.007 * s * (cheekL + cheekR) * frontMask;

      // Sculpted 3D Nose Bridge & Tip
      const noseX = Math.exp(-Math.pow(nx / 0.11, 2));
      const noseY = ny > -0.28 && ny < 0.16 ? Math.sin(((ny + 0.28) / 0.44) * Math.PI) : 0;
      const noseTip = Math.exp(-Math.pow((ny + 0.16) / 0.09, 2));
      z -= (0.015 * noseY + 0.012 * noseTip) * s * noseX * frontMask;

      // Sculpted 3D Lips protrusion
      const lipX = Math.exp(-Math.pow(nx / 0.20, 2));
      const upperLip = Math.exp(-Math.pow((ny + 0.37) / 0.06, 2));
      const lowerLip = Math.exp(-Math.pow((ny + 0.46) / 0.065, 2));
      z -= (0.009 * upperLip + 0.008 * lowerLip) * s * lipX * frontMask;
    }

    pos.setXYZ(i, x, y + cy, z - 0.005);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted anatomical ears on ±X of the head */
function addSculptedEars(parts: SkinnedPart[], cy = 1.715, scale = 1.0): void {
  for (const side of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.024 * scale, 14, 12);
    ear.scale(0.42, 1.35, 0.78);
    ear.rotateY(side * 0.28);
    ear.rotateZ(side * -0.12);
    ear.translate(side * 0.108 * scale, cy - 0.01, 0.012);
    ear.computeVertexNormals();
    parts.push({ geo: ear, slot: 'skin', bone: 'Head' });
  }
}

/** Beveled tactical plate / pouch / buckle box (smooth rounded bevels via ExtrudeGeometry!) */
function buildBeveledPlate(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  bevel = 0.01,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const hw = Math.max(0.004, w * 0.5 - bevel);
  const hh = Math.max(0.004, h * 0.5 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.center();
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  geo.translate(x, y, z);
  geo.computeVertexNormals();
  return geo;
}

function buildCurvedTube(
  points: Array<[number, number, number]>,
  radius: number,
  tubularSegs = 18,
  radialSegs = 10,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2])));
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an OPEN-FRONT sculpted tactical hood that wraps around back, top, and sides of the head
 * while leaving a wide dramatic open front aperture (-Z) so the face, gas mask, or goggles shine!
 */
function addOpenFrontTacticalHood(parts: SkinnedPart[], slot: MatSlot, trimSlot: MatSlot): void {
  // Partial outer hood shell (covers back + sides + top; open on front -Z!)
  // SphereGeometry phi=0 is +X, phi=PI/2 is -Z? Wait: in Three.js SphereGeometry:
  // x = -r * cos(phi) * sin(theta), z = r * sin(phi) * sin(theta)
  // So +Z is phi=PI/2, -X is phi=0, +X is phi=PI, -Z (FRONT) is phi=3*PI/2!
  // Covering back+sides means phi from -0.25*PI to +1.25*PI (length 1.5*PI, leaving 0.5*PI open at -Z!)
  const hoodShell = new THREE.SphereGeometry(0.158, 28, 20, -0.18 * Math.PI, 1.36 * Math.PI, 0.08 * Math.PI, 0.72 * Math.PI);
  const pos = hoodShell.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Elongate hood peak slightly backward and flare bottom around shoulders
    y *= 1.18;
    if (z > 0.02) z *= 1.22;
    if (y < -0.02) {
      const flare = 1 + Math.min(1, (-y) / 0.14) * 0.28;
      x *= flare;
      z *= flare;
    }
    pos.setXYZ(i, x, y + 1.735, z + 0.015);
  }
  hoodShell.computeVertexNormals();
  parts.push({ geo: hoodShell, slot, bone: 'Head', boneB: 'Chest', blendStartY: 1.54, blendEndY: 1.66 });

  // Thick folded hood front rim framing the open face
  const hoodRim = buildCurvedTube(
    [
      [-0.125, 1.57, -0.06],
      [-0.142, 1.68, -0.075],
      [-0.112, 1.81, -0.085],
      [0.0, 1.885, -0.095],
      [0.112, 1.81, -0.085],
      [0.142, 1.68, -0.075],
      [0.125, 1.57, -0.06],
    ],
    0.022,
    24,
    10,
  );
  parts.push({ geo: hoodRim, slot, bone: 'Head' });

  // Glowing / Accent inner piping along hood rim
  const rimAccent = buildCurvedTube(
    [
      [-0.122, 1.58, -0.072],
      [-0.138, 1.69, -0.086],
      [-0.106, 1.815, -0.096],
      [0.0, 1.888, -0.106],
      [0.106, 1.815, -0.096],
      [0.138, 1.69, -0.086],
      [0.122, 1.58, -0.072],
    ],
    0.006,
    24,
    8,
  );
  parts.push({ geo: rimAccent, slot: trimSlot, bone: 'Head' });

  // Draped cowl collar connecting hood seamlessly into shoulders
  const cowl = buildSculptedLathe(
    [
      { y: 1.50, rx: 0.195, rz: 0.165, zOff: 0.01 },
      { y: 1.56, rx: 0.165, rz: 0.145, zOff: 0.005 },
      { y: 1.61, rx: 0.135, rz: 0.125, zOff: 0.005 },
    ],
    24,
  );
  parts.push({ geo: cowl, slot, bone: 'Chest' });
}

/**
 * Builds sculpted 3D Free Fire 2026 layered hairstyles (NO plain ball spheres!)
 */
function addSculptedHair(
  parts: SkinnedPart[],
  style: 'ponytail_swept' | 'bun_commander' | 'corsair_layered' | 'executive_part' | 'street_spiky',
): void {
  // Base cranial hair cap fitted smoothly over top/back of skull (never hides face!)
  const cap = new THREE.SphereGeometry(0.128, 28, 20, -0.14 * Math.PI, 1.28 * Math.PI, 0.0, 0.62 * Math.PI);
  const cp = cap.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    cp.setXYZ(i, cp.getX(i) * 0.96, cp.getY(i) * 1.18 + 1.74, cp.getZ(i) * 1.07 + 0.008);
  }
  cap.computeVertexNormals();
  parts.push({ geo: cap, slot: 'hair', bone: 'Head' });

  // Top crown hair volume
  const crown = new THREE.SphereGeometry(0.124, 24, 16, 0, Math.PI * 2, 0, 0.44 * Math.PI);
  crown.scale(0.95, 1.12, 1.06);
  crown.translate(0, 1.745, 0.004);
  crown.computeVertexNormals();
  parts.push({ geo: crown, slot: 'hair', bone: 'Head' });

  if (style === 'ponytail_swept' || style === 'bun_commander') {
    // Swept feminine side bangs framing forehead & temples
    const bangCurves: Array<Array<[number, number, number]>> = [
      [[0.02, 1.85, -0.05], [-0.04, 1.83, -0.115], [-0.095, 1.76, -0.105], [-0.118, 1.66, -0.055]],
      [[0.03, 1.85, -0.04], [0.08, 1.82, -0.105], [0.115, 1.74, -0.08], [0.122, 1.65, -0.035]],
      [[-0.01, 1.86, -0.06], [-0.06, 1.80, -0.122], [-0.082, 1.73, -0.116]],
      [[0.05, 1.85, -0.06], [0.02, 1.80, -0.125], [-0.025, 1.755, -0.122]],
    ];
    for (const c of bangCurves) {
      parts.push({ geo: buildCurvedTube(c, 0.021, 14, 8), slot: 'hair', bone: 'Head' });
    }

    if (style === 'ponytail_swept') {
      // Dynamic high flowing tactical ponytail (layered tapered locks!)
      const tie = new THREE.TorusGeometry(0.028, 0.008, 8, 16);
      tie.rotateX(Math.PI * 0.32);
      tie.translate(0, 1.76, 0.135);
      parts.push({ geo: tie, slot: 'armor', bone: 'Head' });

      const tailOffsets = [
        [0, 0, 0.030],
        [-0.022, -0.01, 0.022],
        [0.022, -0.01, 0.022],
        [0, -0.025, 0.024],
      ];
      for (const [ox, oy, rad] of tailOffsets) {
        const tail = buildCurvedTube(
          [
            [ox * 0.5, 1.765 + oy, 0.13],
            [ox * 1.1, 1.73 + oy, 0.215],
            [ox * 1.4, 1.59 + oy, 0.245],
            [ox * 1.1, 1.44 + oy, 0.215],
          ],
          rad,
          16,
          8,
        );
        parts.push({ geo: tail, slot: 'hair', bone: 'Head', boneB: 'Chest', blendStartY: 1.44, blendEndY: 1.64 });
      }
    } else {
      // Sleek high Star-Fleet tactical bun + glowing cyber hairclip
      const bun = new THREE.SphereGeometry(0.062, 18, 14);
      bun.scale(1.05, 0.88, 0.96);
      bun.translate(0, 1.82, 0.118);
      bun.computeVertexNormals();
      parts.push({ geo: bun, slot: 'hair', bone: 'Head' });

      const clip = new THREE.TorusGeometry(0.056, 0.008, 8, 20);
      clip.rotateX(Math.PI * 0.35);
      clip.translate(0, 1.805, 0.11);
      parts.push({ geo: clip, slot: 'emissive', bone: 'Head' });
    }
  } else if (style === 'corsair_layered') {
    // Dramatic platinum swept asymmetry locks cascading past jaw & shoulders
    const locks: Array<Array<[number, number, number]>> = [
      [[0.04, 1.86, -0.04], [-0.04, 1.82, -0.12], [-0.095, 1.73, -0.118], [-0.115, 1.58, -0.06]],
      [[0.05, 1.85, -0.03], [0.095, 1.80, -0.10], [0.125, 1.68, -0.06], [0.132, 1.54, -0.02]],
      [[-0.08, 1.80, 0.01], [-0.132, 1.69, -0.02], [-0.138, 1.54, 0.02]],
      [[0.08, 1.80, 0.01], [0.132, 1.69, -0.02], [0.136, 1.55, 0.03]],
      [[0.0, 1.82, 0.09], [0.0, 1.67, 0.145], [0.0, 1.51, 0.145]],
      [[-0.055, 1.80, 0.08], [-0.075, 1.66, 0.135], [-0.085, 1.51, 0.13]],
      [[0.055, 1.80, 0.08], [0.075, 1.66, 0.135], [0.085, 1.51, 0.13]],
    ];
    for (const c of locks) {
      parts.push({ geo: buildCurvedTube(c, 0.024, 14, 8), slot: 'hair', bone: 'Head' });
    }
  } else if (style === 'executive_part') {
    // Crisp sculpted side-parted pompadour (John Wick / Agent style)
    const pomp = buildCurvedTube(
      [
        [0.08, 1.815, -0.08],
        [0.03, 1.875, -0.095],
        [-0.04, 1.885, -0.06],
        [-0.075, 1.855, 0.03],
      ],
      0.032,
      16,
      10,
    );
    parts.push({ geo: pomp, slot: 'hair', bone: 'Head' });
    const sideSweep = buildCurvedTube(
      [
        [-0.06, 1.855, -0.075],
        [-0.105, 1.815, -0.04],
        [-0.118, 1.755, 0.025],
      ],
      0.022,
      12,
      8,
    );
    parts.push({ geo: sideSweep, slot: 'hair', bone: 'Head' });
  } else if (style === 'street_spiky') {
    // Free Fire 2026 dynamic street-tech spiky frontal locks
    const spikes: Array<Array<[number, number, number]>> = [
      [[0.0, 1.86, -0.03], [-0.02, 1.87, -0.10], [-0.045, 1.81, -0.132]],
      [[0.04, 1.85, -0.03], [0.055, 1.85, -0.10], [0.04, 1.79, -0.13]],
      [[-0.05, 1.84, -0.02], [-0.09, 1.82, -0.09], [-0.11, 1.75, -0.11]],
      [[0.07, 1.83, -0.01], [0.105, 1.80, -0.075], [0.12, 1.73, -0.095]],
      [[0.0, 1.87, 0.02], [0.0, 1.90, -0.05], [-0.01, 1.86, -0.11]],
    ];
    for (const c of spikes) {
      parts.push({ geo: buildCurvedTube(c, 0.022, 12, 8), slot: 'hair', bone: 'Head' });
    }
  }
}

// ---------------------------------------------------------------------------
// Core Free Fire 2026 Sculpted Athletic Body Builder (Shared Anatomical Rig)
// ---------------------------------------------------------------------------
interface BodyStyle {
  isFemale?: boolean;
  bulky?: boolean;
  torsoSlot?: MatSlot;
  pantsSlot?: MatSlot;
  armSlot?: MatSlot;
  gloveSlot?: MatSlot;
  bootSlot?: MatSlot;
  beltSlot?: MatSlot;
  hasNeckSkin?: boolean;
  hasPlateCarrier?: boolean;
  hasTacticalBelt?: boolean;
  hasDropHolster?: boolean;
  hasKneePads?: boolean;
  hasShoulderPauldrons?: boolean;
  hasWristHud?: boolean;
  hasCargoPockets?: boolean;
  rolledSleeves?: boolean;
  jacketHem?: boolean;
  openCollar?: boolean;
}

function addFreeFire2026Body(parts: SkinnedPart[], style: BodyStyle): void {
  const fem = Boolean(style.isFemale);
  const bulky = Boolean(style.bulky);
  const sW = bulky ? 1.18 : fem ? 0.87 : 1.02;
  const wW = bulky ? 1.14 : fem ? 0.78 : 0.94;
  const hW = bulky ? 1.12 : fem ? 0.99 : 0.96;

  const torsoSlot = style.torsoSlot ?? 'cloth';
  const pantsSlot = style.pantsSlot ?? 'cloth';
  const armSlot = style.armSlot ?? torsoSlot;
  const gloveSlot = style.gloveSlot ?? 'leather';
  const bootSlot = style.bootSlot ?? 'leather';
  const beltSlot = style.beltSlot ?? 'leather';

  // 1. High-Res Sculpted Anatomical Torso (Pelvis -> Tapered Waist -> Ribcage -> Clavicles & Shoulders)
  const torsoGeo = buildSculptedLathe(
    [
      { y: 0.86, rx: 0.138 * hW, rz: 0.106 * hW, zOff: 0.008 },
      { y: 0.92, rx: 0.150 * hW, rz: 0.116 * hW, zOff: 0.006 },
      { y: 0.99, rx: 0.152 * hW, rz: 0.118 * hW, zOff: 0.004 },
      { y: 1.08, rx: 0.130 * wW, rz: 0.100 * wW, zOff: 0.0 },
      { y: 1.21, rx: 0.158 * sW, rz: 0.124 * sW, zOff: -0.007 },
      { y: 1.34, rx: 0.196 * sW, rz: 0.140 * sW, zOff: fem ? -0.020 : -0.013 },
      { y: 1.46, rx: 0.214 * sW, rz: 0.128 * sW, zOff: -0.004 },
      { y: 1.53, rx: 0.136 * sW, rz: 0.096 * sW, zOff: 0.004 },
      { y: 1.565, rx: 0.068, rz: 0.064, zOff: 0.005 },
    ],
    32,
  );
  parts.push({ geo: torsoGeo, slot: torsoSlot, bone: 'Hips', boneB: 'Chest', blendStartY: 0.98, blendEndY: 1.38 });

  // Sculpted Anatomical Neck with smooth Chest -> Neck blend
  const neckGeo = buildSculptedLathe(
    [
      { y: 1.515, rx: 0.066, rz: 0.064, zOff: 0.004 },
      { y: 1.585, rx: 0.052, rz: 0.052, zOff: 0.002 },
      { y: 1.655, rx: 0.055, rz: 0.057, zOff: 0.0 },
    ],
    22,
  );
  parts.push({ geo: neckGeo, slot: style.hasNeckSkin ? 'skin' : torsoSlot, bone: 'Chest', boneB: 'Neck', blendStartY: 1.52, blendEndY: 1.62 });

  // Optional Flared Tactical Jacket Hem
  if (style.jacketHem) {
    const hem = buildSculptedLathe(
      [
        { y: 0.80, rx: 0.188 * hW, rz: 0.146 * hW, zOff: 0.012 },
        { y: 0.90, rx: 0.172 * hW, rz: 0.132 * hW, zOff: 0.006 },
        { y: 1.00, rx: 0.148 * wW, rz: 0.114 * wW, zOff: 0.0 },
      ],
      28,
    );
    parts.push({ geo: hem, slot: torsoSlot, bone: 'Hips' });
  }

  // Optional Standing High-Tech Tactical Collar
  if (style.openCollar) {
    const collar = buildCurvedTube(
      [
        [-0.078, 1.52, -0.072],
        [-0.098, 1.57, -0.025],
        [-0.088, 1.60, 0.055],
        [0.0, 1.615, 0.088],
        [0.088, 1.60, 0.055],
        [0.098, 1.57, -0.025],
        [0.078, 1.52, -0.072],
      ],
      0.018,
      22,
      10,
    );
    parts.push({ geo: collar, slot: torsoSlot, bone: 'Chest' });
  }

  // 2. Layered 3D Ballistic Plate Carrier / Tactical Chest Rig
  if (style.hasPlateCarrier) {
    const frontPlate = buildBeveledPlate(0.25 * sW, 0.27, 0.052, 0, 1.32, -0.132 * sW, 0.014, 0.08, 0, 0);
    const backPlate = buildBeveledPlate(0.24 * sW, 0.28, 0.052, 0, 1.33, 0.125 * sW, 0.014, -0.06, 0, 0);
    parts.push({ geo: frontPlate, slot: 'armor', bone: 'Chest' });
    parts.push({ geo: backPlate, slot: 'armor', bone: 'Chest' });

    // Cummerbund side wrap connecting front & back ballistic plates
    for (const side of [-1, 1]) {
      const sideBand = buildBeveledPlate(0.036, 0.15, 0.22 * sW, side * 0.165 * sW, 1.24, 0.0, 0.008);
      parts.push({ geo: sideBand, slot: 'armor', bone: 'Chest', boneB: 'Spine', blendStartY: 1.16, blendEndY: 1.32 });
    }

    // Twin armored shoulder harness straps
    for (const side of [-1, 1]) {
      const strap = buildCurvedTube(
        [
          [side * 0.095 * sW, 1.44, -0.115 * sW],
          [side * 0.115 * sW, 1.535, -0.015],
          [side * 0.098 * sW, 1.45, 0.115 * sW],
        ],
        0.022,
        16,
        10,
      );
      parts.push({ geo: strap, slot: 'leather', bone: 'Chest' });
    }

    // 3D Triple Rifle Magazine Pouches across lower chest rig
    for (const ox of [-0.076, 0, 0.076]) {
      const pouch = buildBeveledPlate(0.058, 0.105, 0.044, ox * sW, 1.18, -0.145 * sW, 0.008);
      parts.push({ geo: pouch, slot: 'armor', bone: 'Spine', boneB: 'Chest', blendStartY: 1.12, blendEndY: 1.24 });
    }

    // Glowing Tactical Core / Telemetry Strip on Upper Chest
    const core = buildBeveledPlate(0.085, 0.026, 0.018, 0, 1.39, -0.156 * sW, 0.004);
    parts.push({ geo: core, slot: 'emissive', bone: 'Chest' });
  }

  // 3. Tactical Utility Belt with 3D Metallic Buckle & Leather Side Pouches
  if (style.hasTacticalBelt) {
    const belt = buildSculptedLathe(
      [
        { y: 0.99, rx: 0.156 * wW, rz: 0.122 * wW, zOff: 0.002 },
        { y: 1.025, rx: 0.160 * wW, rz: 0.126 * wW, zOff: 0.002 },
        { y: 1.06, rx: 0.154 * wW, rz: 0.120 * wW, zOff: 0.002 },
      ],
      28,
    );
    parts.push({ geo: belt, slot: beltSlot, bone: 'Hips' });

    // 3D Buckle + side hip pouches
    parts.push({
      geo: buildBeveledPlate(0.068, 0.056, 0.032, 0, 1.025, -0.128 * wW, 0.007),
      slot: 'armor',
      bone: 'Hips',
    });
    for (const side of [-1, 1]) {
      parts.push({
        geo: buildBeveledPlate(0.048, 0.088, 0.075, side * 0.165 * wW, 1.01, -0.01, 0.008),
        slot: 'leather',
        bone: 'Hips',
      });
    }
  }

  // 4. Sculpted Muscular Arms with Smooth Shoulder/Elbow Blending + Articulated Tactical Gloves
  for (const side of [1, -1]) {
    const isLeft = side === 1;
    const upperBone: BoneName = isLeft ? 'LeftUpperArm' : 'RightUpperArm';
    const foreBone: BoneName = isLeft ? 'LeftForearm' : 'RightForearm';
    const handBone: BoneName = isLeft ? 'LeftHand' : 'RightHand';
    const ax = side * (bulky ? 0.258 : fem ? 0.214 : 0.236);
    const armS = bulky ? 1.24 : fem ? 0.84 : 1.0;

    // Smooth Deltoid Cap blended between Chest & UpperArm so shoulders never separate
    const delt = new THREE.SphereGeometry(0.074 * armS, 20, 16);
    delt.scale(1.06, 1.14, 1.04);
    delt.translate(ax * 0.93, 1.445, 0);
    delt.computeVertexNormals();
    parts.push({ geo: delt, slot: armSlot, bone: upperBone, boneB: 'Chest', blendStartY: 1.41, blendEndY: 1.52 });

    // Sculpted Upper Arm (Deltoid -> Bicep -> Smooth Elbow)
    const upperGeo = buildSculptedLathe(
      [
        { y: 1.175, rx: 0.048 * armS, rz: 0.050 * armS },
        { y: 1.28, rx: 0.059 * armS, rz: 0.063 * armS, zOff: -0.004 },
        { y: 1.38, rx: 0.065 * armS, rz: 0.067 * armS },
        { y: 1.465, rx: 0.060 * armS, rz: 0.062 * armS },
      ],
      24,
      ax,
      0,
    );
    parts.push({ geo: upperGeo, slot: armSlot, bone: foreBone, boneB: upperBone, blendStartY: 1.175, blendEndY: 1.23 });

    // Rolled sleeve cuff if rolledSleeves is active
    if (style.rolledSleeves) {
      const roll = new THREE.TorusGeometry(0.056 * armS, 0.012 * armS, 10, 20);
      roll.rotateX(Math.PI * 0.5);
      roll.translate(ax, 1.21, 0);
      roll.computeVertexNormals();
      parts.push({ geo: roll, slot: armSlot, bone: upperBone });
    }

    // Sculpted Forearm (Smooth Elbow -> Brachioradialis -> Wrist)
    const foreSlot: MatSlot = style.rolledSleeves ? 'skin' : armSlot;
    const foreGeo = buildSculptedLathe(
      [
        { y: 0.925, rx: 0.038 * armS, rz: 0.036 * armS },
        { y: 1.04, rx: 0.049 * armS, rz: 0.051 * armS },
        { y: 1.14, rx: 0.054 * armS, rz: 0.054 * armS },
        { y: 1.21, rx: 0.049 * armS, rz: 0.051 * armS },
      ],
      24,
      ax,
      0,
    );
    parts.push({ geo: foreGeo, slot: foreSlot, bone: foreBone, boneB: upperBone, blendStartY: 1.16, blendEndY: 1.215 });

    // Forearm Tactical Leather/Armored Wrist Cuff
    const cuff = buildSculptedLathe(
      [
        { y: 0.94, rx: 0.045 * armS, rz: 0.043 * armS },
        { y: 1.03, rx: 0.052 * armS, rz: 0.052 * armS },
      ],
      20,
      ax,
      0,
    );
    parts.push({ geo: cuff, slot: gloveSlot, bone: foreBone });

    // Optional Layered Armored Shoulder Pauldrons
    if (style.hasShoulderPauldrons) {
      const pauld = buildBeveledPlate(
        0.115 * armS,
        0.135 * armS,
        0.135 * armS,
        ax + side * 0.038 * armS,
        1.455,
        0,
        0.016,
        0,
        0,
        side * -0.24,
      );
      parts.push({ geo: pauld, slot: 'armor', bone: upperBone });
    }

    // Optional Wrist-Mounted Holographic Tactical HUD on Left Forearm
    if (style.hasWristHud && isLeft) {
      const hudFrame = buildBeveledPlate(0.022, 0.072, 0.048, ax + 0.048 * armS, 1.005, -0.008, 0.004);
      const hudScreen = buildBeveledPlate(0.008, 0.056, 0.034, ax + 0.058 * armS, 1.005, -0.008, 0.002);
      parts.push({ geo: hudFrame, slot: 'armor', bone: foreBone });
      parts.push({ geo: hudScreen, slot: 'emissive', bone: foreBone });
    }

    // Articulated Sculpted Leather Tactical Glove (Palm + Knuckle Guard + Curled Fingers + Thumb)
    const palm = buildBeveledPlate(0.044 * armS, 0.076 * armS, 0.072 * armS, ax, 0.895, -0.006, 0.011);
    const fingers = buildBeveledPlate(0.040 * armS, 0.058 * armS, 0.058 * armS, ax, 0.842, -0.014, 0.010, 0.25, 0, 0);
    const thumb = buildBeveledPlate(0.024 * armS, 0.048 * armS, 0.028 * armS, ax - side * 0.022 * armS, 0.885, -0.042, 0.007, 0.35, 0, side * 0.3);
    parts.push({ geo: palm, slot: gloveSlot, bone: handBone });
    parts.push({ geo: fingers, slot: gloveSlot, bone: handBone });
    parts.push({ geo: thumb, slot: gloveSlot, bone: handBone });
  }

  // 5. Sculpted Athletic Legs with Smooth Hip/Knee Blending + Cargo Pockets + Combat Boots
  for (const side of [1, -1]) {
    const isLeft = side === 1;
    const thighBone: BoneName = isLeft ? 'LeftThigh' : 'RightThigh';
    const shinBone: BoneName = isLeft ? 'LeftShin' : 'RightShin';
    const footBone: BoneName = isLeft ? 'LeftFoot' : 'RightFoot';
    const lx = side * (fem ? 0.104 : 0.112);
    const legS = bulky ? 1.18 : fem ? 0.94 : 1.02;

    // Sculpted Athletic Thigh smoothly blended into Pelvis/Hips at the top
    const thighGeo = buildSculptedLathe(
      [
        { y: 0.48, rx: 0.064 * legS, rz: 0.068 * legS },
        { y: 0.64, rx: 0.083 * legS, rz: 0.089 * legS, zOff: -0.006 },
        { y: 0.79, rx: 0.095 * legS, rz: 0.099 * legS, zOff: -0.004 },
        { y: 0.94, rx: 0.098 * legS, rz: 0.098 * legS },
      ],
      24,
      lx,
      0,
    );
    parts.push({ geo: thighGeo, slot: pantsSlot, bone: thighBone, boneB: 'Hips', blendStartY: 0.84, blendEndY: 0.94 });

    // Optional 3D Cargo Thigh Pockets with Flap
    if (style.hasCargoPockets) {
      const pocket = buildBeveledPlate(0.036, 0.145, 0.115, lx + side * 0.088 * legS, 0.66, 0.006, 0.009);
      const flap = buildBeveledPlate(0.040, 0.032, 0.118, lx + side * 0.090 * legS, 0.72, 0.006, 0.005);
      parts.push({ geo: pocket, slot: pantsSlot, bone: thighBone });
      parts.push({ geo: flap, slot: pantsSlot, bone: thighBone });
    }

    // Optional Tactical Drop-Leg Holster (Right Thigh) & Utility Strap Pouch (Left Thigh)
    if (style.hasDropHolster) {
      const strapA = buildSculptedLathe(
        [
          { y: 0.67, rx: 0.091 * legS, rz: 0.096 * legS, zOff: -0.005 },
          { y: 0.70, rx: 0.093 * legS, rz: 0.098 * legS, zOff: -0.005 },
        ],
        22,
        lx,
        0,
      );
      parts.push({ geo: strapA, slot: 'leather', bone: thighBone });

      const holster = buildBeveledPlate(
        0.048,
        0.135,
        0.088,
        lx + side * 0.094 * legS,
        0.685,
        -0.012,
        0.01,
      );
      parts.push({ geo: holster, slot: 'leather', bone: thighBone });
    }

    // Sculpted Shin & Calf smoothly blended into Knee/Thigh
    const shinGeo = buildSculptedLathe(
      [
        { y: 0.14, rx: 0.050 * legS, rz: 0.056 * legS },
        { y: 0.28, rx: 0.063 * legS, rz: 0.069 * legS, zOff: 0.008 },
        { y: 0.40, rx: 0.069 * legS, rz: 0.073 * legS, zOff: 0.004 },
        { y: 0.52, rx: 0.065 * legS, rz: 0.069 * legS },
      ],
      24,
      lx,
      0,
    );
    parts.push({ geo: shinGeo, slot: pantsSlot, bone: shinBone, boneB: thighBone, blendStartY: 0.46, blendEndY: 0.525 });

    // Sculpted 3D Armored Knee Pad
    if (style.hasKneePads) {
      const pad = buildBeveledPlate(0.088 * legS, 0.105 * legS, 0.045, lx, 0.495, -0.068 * legS, 0.014, -0.1, 0, 0);
      parts.push({ geo: pad, slot: 'armor', bone: shinBone });
    }

    // Multi-Part High-Detail Leather Combat Boot (Grounded flush at y = 0.00!)
    const bootShaft = buildSculptedLathe(
      [
        { y: 0.065, rx: 0.058 * legS, rz: 0.072 * legS, zOff: -0.01 },
        { y: 0.175, rx: 0.061 * legS, rz: 0.067 * legS },
        { y: 0.265, rx: 0.069 * legS, rz: 0.075 * legS, zOff: 0.003 },
      ],
      22,
      lx,
      0,
    );
    parts.push({ geo: bootShaft, slot: bootSlot, bone: shinBone });

    // Boot Vamp / Rounded Leather Toe Box
    const vamp = buildBeveledPlate(0.104 * legS, 0.078, 0.205, lx, 0.062, -0.048, 0.018);
    parts.push({ geo: vamp, slot: bootSlot, bone: footBone });

    // Thick Lugged Combat Outsole + Heel Block (y = 0.00 to 0.034)
    const sole = buildBeveledPlate(0.114 * legS, 0.034, 0.236, lx, 0.017, -0.048, 0.007);
    parts.push({ geo: sole, slot: 'armor', bone: footBone });

    // Leather Ankle Buckle Strap
    const ankleStrap = buildBeveledPlate(0.126 * legS, 0.026, 0.135, lx, 0.155, -0.008, 0.005);
    parts.push({ geo: ankleStrap, slot: 'armor', bone: shinBone });
  }
}

// ---------------------------------------------------------------------------
// Realistic Special Forces & Tactical Layered Clothing Builders
// ---------------------------------------------------------------------------

/** Ops-Core FAST Ballistic Helmet + ARC Side Rails + Peltor Headset + Dual-Tube NVG + Optional Balaclava */
function addOpsCoreFastHelmetWithNvg(parts: SkinnedPart[], opts: { balaclava?: boolean; nvg?: boolean } = {}): void {
  // High-cut ballistic shell dome
  const dome = new THREE.SphereGeometry(0.136, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.57);
  dome.scale(1.01, 1.08, 1.10);
  dome.translate(0, 1.76, 0.008);
  dome.computeVertexNormals();
  parts.push({ geo: dome, slot: 'armor', bone: 'Head' });

  // Lower ballistic rear neck skirt
  const rearSkirt = buildBeveledPlate(0.21, 0.08, 0.055, 0, 1.71, 0.118, 0.014, 0.18, 0, 0);
  parts.push({ geo: rearSkirt, slot: 'armor', bone: 'Head' });

  // ARC accessory side rails & Peltor ComTac ear-cups
  for (const side of [-1, 1]) {
    const rail = buildBeveledPlate(0.024, 0.038, 0.14, side * 0.132, 1.77, -0.005, 0.005);
    parts.push({ geo: rail, slot: 'armor', bone: 'Head' });
    const earCup = new THREE.CylinderGeometry(0.036, 0.036, 0.034, 16);
    earCup.rotateZ(Math.PI * 0.5);
    earCup.translate(side * 0.134, 1.715, 0.006);
    earCup.computeVertexNormals();
    parts.push({ geo: earCup, slot: 'leather', bone: 'Head' });
  }
  // Comms boom mic sweeping to mouth
  const mic = buildCurvedTube(
    [
      [-0.134, 1.70, 0.002],
      [-0.122, 1.675, -0.075],
      [-0.048, 1.665, -0.126],
    ],
    0.006,
    12,
    8,
  );
  parts.push({ geo: mic, slot: 'armor', bone: 'Head' });

  if (opts.nvg !== false) {
    // Wilcox NVG shroud & folding arm
    const shroud = buildBeveledPlate(0.052, 0.055, 0.026, 0, 1.825, -0.132, 0.006);
    const arm = buildBeveledPlate(0.034, 0.026, 0.072, 0, 1.805, -0.165, 0.005, 0.25, 0, 0);
    parts.push({ geo: shroud, slot: 'armor', bone: 'Head' });
    parts.push({ geo: arm, slot: 'armor', bone: 'Head' });
    // Dual-tube AN/PVS-31 night vision binoculars + glowing HDR optics
    for (const side of [-1, 1]) {
      const tube = new THREE.CylinderGeometry(0.017, 0.019, 0.095, 16);
      tube.rotateX(Math.PI * 0.5);
      tube.translate(side * 0.034, 1.785, -0.185);
      tube.computeVertexNormals();
      parts.push({ geo: tube, slot: 'armor', bone: 'Head' });

      const lens = new THREE.CylinderGeometry(0.013, 0.013, 0.01, 14);
      lens.rotateX(Math.PI * 0.5);
      lens.translate(side * 0.034, 1.785, -0.232);
      lens.computeVertexNormals();
      parts.push({ geo: lens, slot: 'emissive', bone: 'Head' });
    }
  }

  if (opts.balaclava) {
    // Tight tactical balaclava covering jaw, nose bridge & neck (leaves eyes visible!)
    const mask = buildSculptedLathe(
      [
        { y: 1.54, rx: 0.070, rz: 0.068, zOff: 0.002 },
        { y: 1.62, rx: 0.088, rz: 0.096, zOff: -0.012 },
        { y: 1.69, rx: 0.114, rz: 0.120, zOff: -0.014 },
        { y: 1.725, rx: 0.112, rz: 0.116, zOff: -0.010 },
      ],
      26,
    );
    parts.push({ geo: mask, slot: 'cloth', bone: 'Head' });
  }
}

/** Realistic 3D Sculpted Ghillie Foliage Mantle, Hood & Camo Leaf Clusters */
function addGhillieFoliageSuit(parts: SkinnedPart[]): void {
  addOpenFrontTacticalHood(parts, 'cloth', 'armor');

  // Layered 3D shoulder mantle & burlap cloak strips
  const mantle = buildSculptedLathe(
    [
      { y: 1.24, rx: 0.285, rz: 0.215, zOff: 0.018 },
      { y: 1.38, rx: 0.270, rz: 0.195, zOff: 0.012 },
      { y: 1.50, rx: 0.230, rz: 0.165, zOff: 0.008 },
      { y: 1.57, rx: 0.145, rz: 0.130, zOff: 0.005 },
    ],
    26,
  );
  parts.push({ geo: mantle, slot: 'cloth', bone: 'Chest' });

  // Sculpted 3D camouflage leaf/burlap tufts clustered organically around hood, shoulders & back
  const tuftCoords: Array<[number, number, number, BoneName, number]> = [
    [-0.10, 1.87, -0.05, 'Head', 0.048],
    [0.09, 1.88, -0.04, 'Head', 0.046],
    [0.0, 1.91, 0.04, 'Head', 0.052],
    [-0.14, 1.78, 0.06, 'Head', 0.050],
    [0.14, 1.78, 0.06, 'Head', 0.050],
    [-0.22, 1.52, -0.04, 'Chest', 0.058],
    [0.22, 1.52, -0.04, 'Chest', 0.058],
    [-0.16, 1.46, 0.14, 'Chest', 0.062],
    [0.16, 1.46, 0.14, 'Chest', 0.062],
    [0.0, 1.42, 0.18, 'Chest', 0.066],
    [-0.12, 1.30, 0.17, 'Chest', 0.060],
    [0.12, 1.30, 0.17, 'Chest', 0.060],
    [0.0, 1.22, 0.17, 'Spine', 0.058],
    [-0.26, 1.38, 0.02, 'RightUpperArm', 0.052],
    [0.26, 1.38, 0.02, 'LeftUpperArm', 0.052],
  ];
  for (let i = 0; i < tuftCoords.length; i++) {
    const [tx, ty, tz, bone, r] = tuftCoords[i];
    const tuft = new THREE.IcosahedronGeometry(r, 1);
    tuft.scale(1.25, 0.72, 1.15);
    tuft.rotateY(i * 0.9);
    tuft.rotateZ((i % 2 === 0 ? 1 : -1) * 0.35);
    tuft.translate(tx, ty, tz);
    tuft.computeVertexNormals();
    parts.push({ geo: tuft, slot: i % 3 === 0 ? 'armor' : 'cloth', bone });
  }
}

/** Heavy Juggernaut Composite Armor + Blast Collar + Armored Helmet with Ballistic Visor */
function addHeavyJuggernautArmor(parts: SkinnedPart[]): void {
  // Heavy blast-protective neck gorget / collar
  const blastCollar = buildSculptedLathe(
    [
      { y: 1.49, rx: 0.215, rz: 0.175, zOff: 0.005 },
      { y: 1.56, rx: 0.185, rz: 0.155, zOff: 0.004 },
      { y: 1.62, rx: 0.155, rz: 0.140, zOff: 0.002 },
    ],
    24,
  );
  parts.push({ geo: blastCollar, slot: 'armor', bone: 'Chest' });

  // Multi-tier reinforced ballistic chest & groin protector
  const upperChest = buildBeveledPlate(0.34, 0.20, 0.085, 0, 1.38, -0.155, 0.018, 0.12, 0, 0);
  const lowerAb = buildBeveledPlate(0.27, 0.14, 0.065, 0, 1.18, -0.152, 0.014);
  const groinGuard = buildBeveledPlate(0.17, 0.14, 0.048, 0, 0.96, -0.135, 0.012, -0.08, 0, 0);
  const backPack = buildBeveledPlate(0.30, 0.34, 0.11, 0, 1.34, 0.165, 0.018);
  parts.push({ geo: upperChest, slot: 'armor', bone: 'Chest' });
  parts.push({ geo: lowerAb, slot: 'armor', bone: 'Spine' });
  parts.push({ geo: groinGuard, slot: 'armor', bone: 'Hips' });
  parts.push({ geo: backPack, slot: 'armor', bone: 'Chest' });

  // Heavy Altyn / K6-3 Juggernaut Helmet with armored face shield & glowing ballistic slit
  const helm = new THREE.SphereGeometry(0.148, 28, 20);
  helm.scale(1.02, 1.08, 1.12);
  helm.translate(0, 1.745, 0.006);
  helm.computeVertexNormals();
  parts.push({ geo: helm, slot: 'armor', bone: 'Head' });

  const faceShield = buildBeveledPlate(0.21, 0.17, 0.065, 0, 1.72, -0.128, 0.016);
  const visorSlit = buildBeveledPlate(0.155, 0.038, 0.022, 0, 1.752, -0.158, 0.005);
  parts.push({ geo: faceShield, slot: 'armor', bone: 'Head' });
  parts.push({ geo: visorSlit, slot: 'emissive', bone: 'Head' });
}

/** Aviation Combat Pilot HGU-55 Flight Helmet + Mirrored Visor + Oxygen Mask & Survival Harness */
function addCombatPilotGear(parts: SkinnedPart[]): void {
  // Flight Helmet Shell
  const shell = new THREE.SphereGeometry(0.142, 28, 20);
  shell.scale(1.03, 1.08, 1.12);
  shell.translate(0, 1.745, 0.008);
  shell.computeVertexNormals();
  parts.push({ geo: shell, slot: 'armor', bone: 'Head' });

  // Curved reflective aviation sun visor housing + tinted visor shield
  const visorHousing = buildBeveledPlate(0.21, 0.06, 0.09, 0, 1.83, -0.075, 0.016);
  const visorLens = new THREE.SphereGeometry(0.132, 24, 16, Math.PI * 1.18, Math.PI * 0.64, Math.PI * 0.30, Math.PI * 0.28);
  visorLens.translate(0, 1.74, -0.024);
  visorLens.computeVertexNormals();
  parts.push({ geo: visorHousing, slot: 'armor', bone: 'Head' });
  parts.push({ geo: visorLens, slot: 'emissive', bone: 'Head' });

  // Fighter Pilot Oxygen Mask & Corrugated Breathing Hose
  const oxyMask = buildBeveledPlate(0.095, 0.092, 0.075, 0, 1.665, -0.138, 0.018, 0.18, 0, 0);
  const hose = buildCurvedTube(
    [
      [0, 1.64, -0.165],
      [0.045, 1.56, -0.165],
      [0.095, 1.47, -0.148],
      [0.09, 1.38, -0.135],
    ],
    0.015,
    16,
    10,
  );
  parts.push({ geo: oxyMask, slot: 'leather', bone: 'Head' });
  parts.push({ geo: hose, slot: 'leather', bone: 'Head', boneB: 'Chest', blendStartY: 1.40, blendEndY: 1.58 });

  // Parachute / G-Suit Survival Harness Straps across Chest & Shoulders
  for (const side of [-1, 1]) {
    const harness = buildCurvedTube(
      [
        [side * 0.09, 1.06, -0.125],
        [side * 0.115, 1.32, -0.135],
        [side * 0.11, 1.52, -0.02],
        [side * 0.10, 1.32, 0.125],
        [side * 0.085, 1.06, 0.115],
      ],
      0.018,
      20,
      8,
    );
    parts.push({ geo: harness, slot: 'leather', bone: 'Chest', boneB: 'Spine', blendStartY: 1.08, blendEndY: 1.32 });
  }
  const chestBuckle = buildBeveledPlate(0.18, 0.042, 0.028, 0, 1.32, -0.142, 0.006);
  parts.push({ geo: chestBuckle, slot: 'armor', bone: 'Chest' });
}

// ---------------------------------------------------------------------------
// 15 Realistic & Next-Gen Hero Recipes (10 Original Upgraded + 5 New Realistic Tactical)
// ---------------------------------------------------------------------------
interface HeroRecipe {
  slug: string;
  label: string;
  skinTex: () => THREE.DataTexture;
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
  // =========================================================================
  // 1. AGENTE TÓXICO — Free Fire 2026 Elite Bio-Hazard Commando
  // =========================================================================
  {
    slug: 'agente_toxico',
    label: 'Agente Tóxico',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xc89a7a,
        eyeHex: 0xa3e635,
        browHex: 0x262920,
        lipHex: 0x8c5b4a,
        stubble: true,
      }),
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
    hairTex: () => buildHairTexture(0x1f2420),
    accentHex: 0x9ef01a,
    emissiveIntensity: 2.6,
    armorMetalness: 0.76,
    armorRoughness: 0.28,
    clothRoughness: 0.68,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        gloveSlot: 'armor',
        bootSlot: 'armor',
        hasPlateCarrier: true,
        hasTacticalBelt: true,
        hasDropHolster: true,
        hasKneePads: true,
        hasShoulderPauldrons: true,
        hasWristHud: true,
        jacketHem: true,
      });

      // Sculpted Head inside OPEN-FRONT hood (face & goggles 100% visible!)
      parts.push({ geo: buildSculptedHumanHead({ isFemale: false }), slot: 'skin', bone: 'Head' });
      addOpenFrontTacticalHood(parts, 'cloth', 'emissive');

      // High-Detail 3D Dual-Filter Tactical Respirator Gas Mask (lower face)
      const maskHousing = buildBeveledPlate(0.112, 0.088, 0.095, 0, 1.665, -0.102, 0.02);
      parts.push({ geo: maskHousing, slot: 'armor', bone: 'Head' });

      // Front intake valve grille
      const snout = new THREE.CylinderGeometry(0.026, 0.032, 0.042, 16);
      snout.rotateX(Math.PI * 0.5);
      snout.translate(0, 1.66, -0.155);
      snout.computeVertexNormals();
      parts.push({ geo: snout, slot: 'armor', bone: 'Head' });

      // Twin angled side carbon-filter canisters with glowing bio-rings
      for (const side of [-1, 1]) {
        const canister = new THREE.CylinderGeometry(0.036, 0.036, 0.056, 18);
        canister.rotateZ(side * 0.45);
        canister.rotateX(Math.PI * 0.45);
        canister.translate(side * 0.072, 1.655, -0.118);
        canister.computeVertexNormals();
        parts.push({ geo: canister, slot: 'armor', bone: 'Head' });

        const ring = new THREE.TorusGeometry(0.033, 0.006, 8, 18);
        ring.rotateY(side * 0.48);
        ring.translate(side * 0.085, 1.65, -0.136);
        parts.push({ geo: ring, slot: 'emissive', bone: 'Head' });
      }

      // Beveled Gunmetal Goggle Frame + Glowing HDR Toxic-Lime Lenses!
      const goggleFrame = buildBeveledPlate(0.172, 0.068, 0.052, 0, 1.742, -0.112, 0.012);
      parts.push({ geo: goggleFrame, slot: 'armor', bone: 'Head' });
      for (const side of [-1, 1]) {
        const lens = buildBeveledPlate(0.062, 0.044, 0.018, side * 0.042, 1.742, -0.136, 0.006, 0, side * -0.18, 0);
        parts.push({ geo: lens, slot: 'emissive', bone: 'Head' });
      }

      // Dorsal Bio-Hazard Pressurized Tank Backpack + Corrugated Breather Hoses
      const packBase = buildBeveledPlate(0.24, 0.30, 0.11, 0, 1.32, 0.175, 0.02);
      parts.push({ geo: packBase, slot: 'armor', bone: 'Chest' });
      for (const side of [-1, 1]) {
        const tank = new THREE.CylinderGeometry(0.044, 0.044, 0.25, 18);
        tank.translate(side * 0.062, 1.33, 0.228);
        tank.computeVertexNormals();
        parts.push({ geo: tank, slot: 'armor', bone: 'Chest' });

        // Glowing liquid-bio glass gauge tube inside tank
        const glowTube = new THREE.CylinderGeometry(0.022, 0.022, 0.19, 14);
        glowTube.translate(side * 0.062, 1.33, 0.258);
        glowTube.computeVertexNormals();
        parts.push({ geo: glowTube, slot: 'emissive', bone: 'Chest' });

        // Curved hose from chest/mask over shoulder to dorsal bio-tank
        const hose = buildCurvedTube(
          [
            [side * 0.068, 1.63, -0.10],
            [side * 0.135, 1.56, -0.04],
            [side * 0.145, 1.52, 0.11],
            [side * 0.075, 1.44, 0.21],
          ],
          0.013,
          18,
          8,
        );
        parts.push({ geo: hose, slot: 'armor', bone: 'Chest' });

        // Neon Bio-Energy Stripes on Forearms & Shin Armor
        const armStrip = buildBeveledPlate(0.014, 0.12, 0.014, side * 0.285, 1.03, -0.02, 0.003);
        parts.push({ geo: armStrip, slot: 'emissive', bone: side === 1 ? 'LeftForearm' : 'RightForearm' });
        const shinStrip = buildBeveledPlate(0.018, 0.14, 0.016, side * 0.112, 0.34, -0.072, 0.003);
        parts.push({ geo: shinStrip, slot: 'emissive', bone: side === 1 ? 'LeftShin' : 'RightShin' });
      }
    },
  },

  // =========================================================================
  // 2. COELHA CYBER — Free Fire 2026 Cyber-Recon Evo Heroine
  // =========================================================================
  {
    slug: 'coelha_cyber',
    label: 'Coelha Cyber',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xf4d2bc,
        eyeHex: 0x38bdf8,
        browHex: 0x2a2e3a,
        lipHex: 0xd97386,
        isFemale: true,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x172030,
        secondaryHex: 0x26344a,
        accentHex: 0x38bdf8,
        isLeather: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0xe6eef8,
        trimHex: 0x1e293b,
        accentHex: 0x38bdf8,
        carbon: false,
      }),
    hairTex: () => buildHairTexture(0xdbeafe, 0x38bdf8),
    accentHex: 0x38bdf8,
    emissiveIntensity: 2.6,
    armorMetalness: 0.68,
    armorRoughness: 0.20,
    clothRoughness: 0.42,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        isFemale: true,
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        armSlot: 'cloth',
        gloveSlot: 'armor',
        bootSlot: 'armor',
        hasPlateCarrier: true,
        hasTacticalBelt: true,
        hasKneePads: true,
        hasShoulderPauldrons: true,
        hasWristHud: true,
        openCollar: true,
      });

      // Sleek Pearl-White Cyber-Bunny Armored Helmet (curved aero shell + glowing cyan visor!)
      const helmet = buildSculptedHumanHead({ isFemale: true, scale: 1.07 });
      parts.push({ geo: helmet, slot: 'armor', bone: 'Head' });

      // Curved Panoramic Neon-Cyan Cyber Visor across face
      const visor = new THREE.SphereGeometry(0.132, 26, 16, 1.15 * Math.PI, 0.70 * Math.PI, 0.34 * Math.PI, 0.28 * Math.PI);
      visor.scale(0.95, 1.08, 1.04);
      visor.translate(0, 1.735, -0.012);
      visor.computeVertexNormals();
      parts.push({ geo: visor, slot: 'emissive', bone: 'Head' });

      // Iconic Articulated Sculpted Cyber-Bunny Ear Fins (armored shell + glowing cyan inner core!)
      for (const side of [-1, 1]) {
        const earOuter = buildBeveledPlate(0.056, 0.29, 0.036, side * 0.072, 1.98, 0.03, 0.012, -0.22, side * 0.14, side * -0.15);
        const earGlow = buildBeveledPlate(0.022, 0.22, 0.018, side * 0.072, 1.98, 0.012, 0.005, -0.22, side * 0.14, side * -0.15);
        parts.push({ geo: earOuter, slot: 'armor', bone: 'Head' });
        parts.push({ geo: earGlow, slot: 'emissive', bone: 'Head' });

        // Sleek armored thigh plates & cyber heel fins
        const thighPlate = buildBeveledPlate(0.055, 0.17, 0.095, side * 0.168, 0.72, -0.01, 0.012);
        parts.push({ geo: thighPlate, slot: 'armor', bone: side === 1 ? 'LeftThigh' : 'RightThigh' });
      }

      // Twin Dorsal Cyber Jet-Thrusters with glowing cyan rings
      for (const side of [-1, 1]) {
        const pod = buildBeveledPlate(0.072, 0.22, 0.088, side * 0.075, 1.35, 0.165, 0.015, 0.12, 0, side * -0.08);
        parts.push({ geo: pod, slot: 'armor', bone: 'Chest' });
        const ring = new THREE.TorusGeometry(0.028, 0.007, 8, 16);
        ring.rotateX(Math.PI * 0.5);
        ring.translate(side * 0.078, 1.23, 0.175);
        parts.push({ geo: ring, slot: 'emissive', bone: 'Chest' });
      }
    },
  },

  // =========================================================================
  // 3. TITÃ MECH — Free Fire 2026 Heavy Vanguard Exosuit Titan
  // =========================================================================
  {
    slug: 'tita_mech',
    label: 'Titã Mech',
    skinTex: () => buildArmorTexture({ baseHex: 0x3b4454, trimHex: 0x1e2430, accentHex: 0xf59e0b }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x1e2530,
        secondaryHex: 0x12161e,
        accentHex: 0xf59e0b,
        hazardStripes: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x4b5563,
        trimHex: 0x1f2937,
        accentHex: 0xf97316,
        carbon: false,
      }),
    hairTex: () => buildHairTexture(0x27272a),
    accentHex: 0xf97316,
    emissiveIntensity: 2.7,
    armorMetalness: 0.86,
    armorRoughness: 0.24,
    clothRoughness: 0.52,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        bulky: true,
        torsoSlot: 'armor',
        pantsSlot: 'armor',
        armSlot: 'armor',
        gloveSlot: 'armor',
        bootSlot: 'armor',
        hasPlateCarrier: true,
        hasTacticalBelt: true,
        hasKneePads: true,
        hasShoulderPauldrons: true,
      });

      // Heavy Angular Vanguard Mech Helmet + Glowing Amber Optical T-Visor
      const helm = buildBeveledPlate(0.225, 0.255, 0.245, 0, 1.745, 0.0, 0.036);
      parts.push({ geo: helm, slot: 'armor', bone: 'Head' });
      const crest = buildBeveledPlate(0.056, 0.068, 0.22, 0, 1.875, 0.015, 0.012);
      parts.push({ geo: crest, slot: 'armor', bone: 'Head' });
      const visorH = buildBeveledPlate(0.165, 0.044, 0.032, 0, 1.755, -0.118, 0.008);
      const visorV = buildBeveledPlate(0.036, 0.088, 0.030, 0, 1.715, -0.120, 0.006);
      parts.push({ geo: visorH, slot: 'emissive', bone: 'Head' });
      parts.push({ geo: visorV, slot: 'emissive', bone: 'Head' });

      // Heavy Reactor Core on Chest + Oversized Armored Shoulder Shields + Dorsal Thruster Pack
      const reactorRing = new THREE.TorusGeometry(0.052, 0.014, 10, 20);
      reactorRing.translate(0, 1.34, -0.185);
      parts.push({ geo: reactorRing, slot: 'armor', bone: 'Chest' });
      const reactorCore = new THREE.CylinderGeometry(0.038, 0.038, 0.024, 18);
      reactorCore.rotateX(Math.PI * 0.5);
      reactorCore.translate(0, 1.34, -0.186);
      parts.push({ geo: reactorCore, slot: 'emissive', bone: 'Chest' });

      for (const side of [-1, 1]) {
        const heavyShield = buildBeveledPlate(0.15, 0.19, 0.18, side * 0.325, 1.48, 0.0, 0.022, 0, 0, side * -0.22);
        parts.push({ geo: heavyShield, slot: 'armor', bone: side === 1 ? 'LeftUpperArm' : 'RightUpperArm' });
        const shoulderStrip = buildBeveledPlate(0.02, 0.12, 0.024, side * 0.398, 1.49, -0.05, 0.004);
        parts.push({ geo: shoulderStrip, slot: 'emissive', bone: side === 1 ? 'LeftUpperArm' : 'RightUpperArm' });
      }
      const reactorPack = buildBeveledPlate(0.28, 0.34, 0.14, 0, 1.35, 0.195, 0.024);
      parts.push({ geo: reactorPack, slot: 'armor', bone: 'Chest' });
    },
  },

  // =========================================================================
  // 4. SOMBRA URBANA — Free Fire 2026 Street-Tech Phantom Assassin
  // =========================================================================
  {
    slug: 'sombra_urbana',
    label: 'Sombra Urbana',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xd9a684,
        eyeHex: 0x38bdf8,
        browHex: 0x161822,
        lipHex: 0xa46c5c,
        warPaintHex: 0x22d3ee,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x1a1d2b,
        secondaryHex: 0x2a2f46,
        accentHex: 0x22d3ee,
        camo: false,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x181c28,
        trimHex: 0x312e81,
        accentHex: 0x22d3ee,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x141824, 0x38bdf8),
    accentHex: 0x22d3ee,
    emissiveIntensity: 2.5,
    armorMetalness: 0.65,
    armorRoughness: 0.30,
    clothRoughness: 0.74,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        gloveSlot: 'armor',
        bootSlot: 'armor',
        hasTacticalBelt: true,
        hasDropHolster: true,
        hasKneePads: true,
        hasWristHud: true,
        jacketHem: true,
        openCollar: true,
      });

      // Realistic sculpted head + dynamic spiky street-tech hair + lower tactical half-mask!
      parts.push({ geo: buildSculptedHumanHead({ isFemale: false }), slot: 'skin', bone: 'Head' });
      addSculptedEars(parts);
      addSculptedHair(parts, 'street_spiky');

      // Sculpted Stealth Half-Mask over nose/mouth with glowing cyan vent
      const halfMask = buildBeveledPlate(0.118, 0.082, 0.072, 0, 1.668, -0.095, 0.02);
      parts.push({ geo: halfMask, slot: 'armor', bone: 'Head' });
      const vent = buildBeveledPlate(0.056, 0.014, 0.014, 0, 1.665, -0.132, 0.003);
      parts.push({ geo: vent, slot: 'emissive', bone: 'Head' });

      // Diagonal Techwear Cross-Chest Sling Bag & Glowing Cyber Strap
      const slingStrap = buildCurvedTube(
        [
          [-0.145, 1.49, -0.06],
          [-0.03, 1.32, -0.145],
          [0.125, 1.10, -0.115],
          [0.165, 1.12, 0.04],
          [0.05, 1.32, 0.145],
          [-0.145, 1.49, 0.05],
        ],
        0.020,
        24,
        8,
      );
      parts.push({ geo: slingStrap, slot: 'armor', bone: 'Chest' });
      const chestBag = buildBeveledPlate(0.14, 0.10, 0.052, -0.02, 1.29, -0.152, 0.014, 0, 0, -0.35);
      parts.push({ geo: chestBag, slot: 'armor', bone: 'Chest' });
      const bagGlow = buildBeveledPlate(0.09, 0.014, 0.012, -0.02, 1.29, -0.178, 0.003, 0, 0, -0.35);
      parts.push({ geo: bagGlow, slot: 'emissive', bone: 'Chest' });

      // Glowing Neon Sneaker Sole Trim
      for (const side of [-1, 1]) {
        const soleGlow = buildBeveledPlate(0.118, 0.010, 0.24, side * 0.112, 0.022, -0.048, 0.003);
        parts.push({ geo: soleGlow, slot: 'emissive', bone: side === 1 ? 'LeftFoot' : 'RightFoot' });
      }
    },
  },

  // =========================================================================
  // 5. LOBO ALFA — Free Fire 2026 Cyber-Predator Dire Wolf Warrior
  // =========================================================================
  {
    slug: 'lobo_alfa',
    label: 'Lobo Alfa',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0x626c7c,
        eyeHex: 0xf59e0b,
        browHex: 0x262c36,
        lipHex: 0x1e222a,
        wolfFace: true,
        furSecondaryHex: 0xd8e0ec,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x241d22,
        secondaryHex: 0x451a24,
        accentHex: 0xef4444,
        isLeather: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x2b303c,
        trimHex: 0x7f1d1d,
        accentHex: 0xf59e0b,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x64748b, 0xe2e8f0),
    accentHex: 0xf59e0b,
    emissiveIntensity: 2.5,
    armorMetalness: 0.72,
    armorRoughness: 0.30,
    clothRoughness: 0.62,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        bulky: true,
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        gloveSlot: 'armor',
        bootSlot: 'armor',
        hasPlateCarrier: true,
        hasTacticalBelt: true,
        hasDropHolster: true,
        hasKneePads: true,
        hasShoulderPauldrons: true,
      });

      // Sculpted Dire Wolf Head (elongated contoured muzzle + ears + glowing predator eyes + fur mane!)
      const wolfHead = buildSculptedHumanHead({ isFemale: false, scale: 1.06 });
      parts.push({ geo: wolfHead, slot: 'skin', bone: 'Head' });

      // Contoured Lupine Snout / Muzzle
      const snout = buildSculptedLathe(
        [
          { y: -0.02, rx: 0.062, rz: 0.056 },
          { y: 0.05, rx: 0.048, rz: 0.044 },
          { y: 0.11, rx: 0.032, rz: 0.028 },
        ],
        18,
      );
      snout.rotateX(-Math.PI * 0.5);
      snout.translate(0, 1.69, -0.095);
      snout.computeVertexNormals();
      parts.push({ geo: snout, slot: 'skin', bone: 'Head' });

      // Glowing HDR Amber Wolf Eyes
      for (const side of [-1, 1]) {
        const eye = new THREE.SphereGeometry(0.015, 12, 10);
        eye.scale(1.3, 0.75, 0.6);
        eye.translate(side * 0.046, 1.745, -0.116);
        parts.push({ geo: eye, slot: 'emissive', bone: 'Head' });

        // Sharp Swept Dire Wolf Ears
        const ear = new THREE.ConeGeometry(0.044, 0.145, 14);
        ear.rotateX(-0.18);
        ear.rotateZ(side * -0.26);
        ear.translate(side * 0.082, 1.89, 0.015);
        ear.computeVertexNormals();
        parts.push({ geo: ear, slot: 'hair', bone: 'Head' });
      }

      // Layered Sculpted Wolf Fur Shoulder Mantle / Mane
      const mane = new THREE.TorusGeometry(0.165, 0.052, 12, 24);
      mane.rotateX(Math.PI * 0.46);
      mane.scale(1.18, 0.85, 1.0);
      mane.translate(0, 1.54, 0.01);
      mane.computeVertexNormals();
      parts.push({ geo: mane, slot: 'hair', bone: 'Chest' });

      // Retractable Glowing Energy Claws on Both Gauntlets
      for (const side of [-1, 1]) {
        const handBone: BoneName = side === 1 ? 'LeftHand' : 'RightHand';
        for (const cz of [-0.025, 0, 0.025]) {
          const claw = buildBeveledPlate(0.008, 0.065, 0.010, side * 0.275, 0.84, cz - 0.02, 0.002);
          parts.push({ geo: claw, slot: 'emissive', bone: handBone });
        }
      }
    },
  },

  // =========================================================================
  // 6. ANDROID CHAPPIE — Free Fire 2026 Next-Gen Tactical Combat Android
  // =========================================================================
  {
    slug: 'android_chappie',
    label: 'Android Chappie',
    skinTex: () => buildArmorTexture({ baseHex: 0xdce4ee, trimHex: 0x334155, accentHex: 0x0ea5e9 }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x263140,
        secondaryHex: 0x161d28,
        accentHex: 0x0ea5e9,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0xcbd5e1,
        trimHex: 0x1e293b,
        accentHex: 0x38bdf8,
        carbon: false,
      }),
    hairTex: () => buildHairTexture(0x334155),
    accentHex: 0x38bdf8,
    emissiveIntensity: 2.8,
    armorMetalness: 0.84,
    armorRoughness: 0.22,
    clothRoughness: 0.48,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        torsoSlot: 'armor',
        pantsSlot: 'cloth',
        armSlot: 'armor',
        gloveSlot: 'armor',
        bootSlot: 'armor',
        hasPlateCarrier: true,
        hasTacticalBelt: true,
        hasKneePads: true,
        hasShoulderPauldrons: true,
        hasWristHud: true,
      });

      // Sleek Sculpted Combat Android Head + Central Glowing Blue Camera Optic + Twin Antenna Ears
      const headShell = buildBeveledPlate(0.185, 0.215, 0.215, 0, 1.74, 0, 0.036);
      parts.push({ geo: headShell, slot: 'armor', bone: 'Head' });
      const faceplate = buildBeveledPlate(0.142, 0.118, 0.036, 0, 1.745, -0.104, 0.014);
      parts.push({ geo: faceplate, slot: 'cloth', bone: 'Head' });

      // Glowing HDR Blue Optical Eye Strip + Central Camera Lens
      const eyeBar = buildBeveledPlate(0.112, 0.026, 0.018, 0, 1.755, -0.122, 0.005);
      parts.push({ geo: eyeBar, slot: 'emissive', bone: 'Head' });
      const optic = new THREE.CylinderGeometry(0.022, 0.022, 0.024, 18);
      optic.rotateX(Math.PI * 0.5);
      optic.translate(0, 1.755, -0.124);
      parts.push({ geo: optic, slot: 'emissive', bone: 'Head' });

      // Signature Angled Mechanical Antenna Ears
      for (const side of [-1, 1]) {
        const earBase = buildBeveledPlate(0.038, 0.165, 0.056, side * 0.112, 1.835, 0.015, 0.008, -0.25, 0, side * -0.18);
        parts.push({ geo: earBase, slot: 'armor', bone: 'Head' });
        const earTip = buildBeveledPlate(0.016, 0.085, 0.022, side * 0.126, 1.865, -0.005, 0.003, -0.25, 0, side * -0.18);
        parts.push({ geo: earTip, slot: 'emissive', bone: 'Head' });
      }
    },
  },

  // =========================================================================
  // 7. JENNY COMANDANTE — Free Fire 2026 Special-Ops Female Commander
  // =========================================================================
  {
    slug: 'jenny_comandante',
    label: 'Jenny Comandante',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xe6b593,
        eyeHex: 0x3b82f6,
        browHex: 0x3b2618,
        lipHex: 0xc96c6b,
        isFemale: true,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x4b382a,
        secondaryHex: 0x2c251f,
        accentHex: 0xf59e0b,
        isLeather: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x2d322c,
        trimHex: 0xd97706,
        accentHex: 0xfbbf24,
        carbon: false,
      }),
    hairTex: () => buildHairTexture(0x3a2416, 0x8b5a34),
    accentHex: 0xfbbf24,
    emissiveIntensity: 1.9,
    armorMetalness: 0.62,
    armorRoughness: 0.34,
    clothRoughness: 0.56,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        isFemale: true,
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        gloveSlot: 'armor',
        bootSlot: 'armor',
        hasNeckSkin: true,
        hasPlateCarrier: true,
        hasTacticalBelt: true,
        hasDropHolster: true,
        hasKneePads: true,
        hasWristHud: true,
        jacketHem: true,
        openCollar: true,
      });

      // Sculpted Realistic Female Face + Ponytail + Slanted Special-Ops Beret!
      parts.push({ geo: buildSculptedHumanHead({ isFemale: true }), slot: 'skin', bone: 'Head' });
      addSculptedEars(parts, 1.715, 0.94);
      addSculptedHair(parts, 'ponytail_swept');

      // Slanted Tactical Commander Beret with Gold Badge Pin
      const beret = new THREE.SphereGeometry(0.138, 26, 18);
      beret.scale(1.12, 0.52, 1.08);
      beret.rotateZ(0.28);
      beret.rotateX(-0.08);
      beret.translate(-0.022, 1.845, 0.005);
      beret.computeVertexNormals();
      parts.push({ geo: beret, slot: 'cloth', bone: 'Head' });

      const badge = buildBeveledPlate(0.032, 0.032, 0.012, 0.048, 1.84, -0.122, 0.004, 0, -0.32, 0);
      parts.push({ geo: badge, slot: 'emissive', bone: 'Head' });
    },
  },

  // =========================================================================
  // 8. JENNY FROTA ESTELAR — Free Fire 2026 Crimson Cyber-Captain Heroine
  // =========================================================================
  {
    slug: 'jenny_estelar',
    label: 'Jenny Frota Estelar',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xf0c4a6,
        eyeHex: 0x06b6d4,
        browHex: 0x1e1b24,
        lipHex: 0xd14d63,
        isFemale: true,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x7f1d2d,
        secondaryHex: 0x1e2230,
        accentHex: 0x38bdf8,
        isLeather: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x262c3d,
        trimHex: 0xe2e8f0,
        accentHex: 0x38bdf8,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x141622, 0x38bdf8),
    accentHex: 0x38bdf8,
    emissiveIntensity: 2.4,
    armorMetalness: 0.74,
    armorRoughness: 0.24,
    clothRoughness: 0.46,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        isFemale: true,
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        gloveSlot: 'armor',
        bootSlot: 'armor',
        hasNeckSkin: true,
        hasPlateCarrier: true,
        hasTacticalBelt: true,
        hasDropHolster: true,
        hasKneePads: true,
        hasShoulderPauldrons: true,
        hasWristHud: true,
        openCollar: true,
      });

      parts.push({ geo: buildSculptedHumanHead({ isFemale: true }), slot: 'skin', bone: 'Head' });
      addSculptedEars(parts, 1.715, 0.94);
      addSculptedHair(parts, 'bun_commander');

      // Glowing Star-Fleet Collar Piping + Tactical Comm-Earpiece
      const collarGlow = buildCurvedTube(
        [
          [-0.082, 1.53, -0.078],
          [-0.102, 1.58, -0.02],
          [0.0, 1.62, 0.092],
          [0.102, 1.58, -0.02],
          [0.082, 1.53, -0.078],
        ],
        0.007,
        20,
        8,
      );
      parts.push({ geo: collarGlow, slot: 'emissive', bone: 'Chest' });

      const commMic = buildCurvedTube(
        [
          [0.108, 1.71, 0.005],
          [0.102, 1.69, -0.06],
          [0.055, 1.675, -0.108],
        ],
        0.005,
        12,
        6,
      );
      parts.push({ geo: commMic, slot: 'armor', bone: 'Head' });
    },
  },

  // =========================================================================
  // 9. JENNY CORSÁRIA — Free Fire 2026 Platinum-Haired Shadow Corsair
  // =========================================================================
  {
    slug: 'jenny_corsaria',
    label: 'Jenny Corsária',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xedd0bc,
        eyeHex: 0xa855f7,
        browHex: 0x64748b,
        lipHex: 0xb84a6c,
        isFemale: true,
        eyepatch: true,
        scar: true,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x2b1d3d,
        secondaryHex: 0x162b38,
        accentHex: 0xc084fc,
        isLeather: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x334155,
        trimHex: 0x1e1b2e,
        accentHex: 0xc084fc,
        carbon: false,
      }),
    hairTex: () => buildHairTexture(0xdbe2ee, 0xffffff),
    accentHex: 0xc084fc,
    emissiveIntensity: 2.3,
    armorMetalness: 0.78,
    armorRoughness: 0.26,
    clothRoughness: 0.50,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        isFemale: true,
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        gloveSlot: 'armor',
        bootSlot: 'armor',
        hasNeckSkin: true,
        hasTacticalBelt: true,
        hasDropHolster: true,
        hasKneePads: true,
        hasWristHud: true,
        jacketHem: true,
        openCollar: true,
      });

      parts.push({ geo: buildSculptedHumanHead({ isFemale: true }), slot: 'skin', bone: 'Head' });
      addSculptedEars(parts, 1.715, 0.94);
      addSculptedHair(parts, 'corsair_layered');

      // 3D Cyber-Eyepatch over Left Eye with Glowing Violet Optic Lens
      const patch = buildBeveledPlate(0.052, 0.042, 0.018, 0.042, 1.74, -0.118, 0.006, 0, -0.25, 0);
      parts.push({ geo: patch, slot: 'armor', bone: 'Head' });
      const patchLens = new THREE.SphereGeometry(0.011, 10, 8);
      patchLens.translate(0.044, 1.74, -0.128);
      parts.push({ geo: patchLens, slot: 'emissive', bone: 'Head' });

      // Asymmetric Metallic Corsair Pauldron (Left Shoulder) + Cross-Chest Bandolier
      const leftPauld = buildBeveledPlate(0.11, 0.13, 0.13, 0.245, 1.46, 0, 0.016, 0, 0, -0.26);
      parts.push({ geo: leftPauld, slot: 'armor', bone: 'LeftUpperArm' });
      const bandolier = buildCurvedTube(
        [
          [0.14, 1.50, -0.06],
          [0.02, 1.32, -0.14],
          [-0.12, 1.08, -0.11],
          [-0.14, 1.12, 0.08],
          [0.02, 1.34, 0.14],
          [0.14, 1.50, 0.05],
        ],
        0.019,
        22,
        8,
      );
      parts.push({ geo: bandolier, slot: 'armor', bone: 'Chest' });
    },
  },

  // =========================================================================
  // 10. AGENTE TERNO BRANCO — Free Fire 2026 Executive Hitman in Tailored Suit
  // =========================================================================
  {
    slug: 'agente_terno',
    label: 'Agente Terno Branco',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xdca785,
        eyeHex: 0x334155,
        browHex: 0x1e2026,
        lipHex: 0xa66b5c,
        stubble: true,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0xeef2f7,
        secondaryHex: 0xcbd5e1,
        accentHex: 0xdc2626,
        isSuit: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x181c24,
        trimHex: 0x0f172a,
        accentHex: 0xef4444,
        carbon: false,
      }),
    hairTex: () => buildHairTexture(0x1a1c22, 0x475569),
    accentHex: 0xef4444,
    emissiveIntensity: 1.8,
    armorMetalness: 0.68,
    armorRoughness: 0.24,
    clothRoughness: 0.66,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        armSlot: 'cloth',
        gloveSlot: 'armor',
        bootSlot: 'armor',
        hasNeckSkin: true,
        hasTacticalBelt: true,
        jacketHem: true,
      });

      parts.push({ geo: buildSculptedHumanHead({ isFemale: false }), slot: 'skin', bone: 'Head' });
      addSculptedEars(parts);
      addSculptedHair(parts, 'executive_part');

      // Sleek Executive Tactical Sunglasses
      for (const side of [-1, 1]) {
        const lens = buildBeveledPlate(0.056, 0.032, 0.012, side * 0.042, 1.742, -0.126, 0.004, 0, side * -0.16, 0);
        parts.push({ geo: lens, slot: 'armor', bone: 'Head' });
      }
      parts.push({ geo: buildBeveledPlate(0.032, 0.008, 0.010, 0, 1.746, -0.130, 0.002), slot: 'armor', bone: 'Head' });

      // Sculpted Dark Shirt V-Insert + 3D Blazer Notched Lapels + Crimson Silk Tie
      const shirtV = buildBeveledPlate(0.088, 0.21, 0.022, 0, 1.41, -0.132, 0.006);
      parts.push({ geo: shirtV, slot: 'armor', bone: 'Chest' });

      for (const side of [-1, 1]) {
        const lapel = buildBeveledPlate(0.052, 0.24, 0.024, side * 0.058, 1.38, -0.138, 0.007, 0.06, side * -0.15, side * -0.22);
        parts.push({ geo: lapel, slot: 'cloth', bone: 'Chest' });
      }
      const tie = buildBeveledPlate(0.028, 0.24, 0.016, 0, 1.36, -0.145, 0.004);
      parts.push({ geo: tie, slot: 'emissive', bone: 'Chest' });
      const tiePin = buildBeveledPlate(0.034, 0.008, 0.014, 0, 1.35, -0.154, 0.002);
      parts.push({ geo: tiePin, slot: 'armor', bone: 'Chest' });
    },
  },

  // =========================================================================
  // 11. CAPITÃO BOPE — Realistic Special Forces SWAT/BOPE Tactical Operator
  // =========================================================================
  {
    slug: 'swat_bope',
    label: 'Capitão BOPE',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xcf9c7a,
        eyeHex: 0x3f2e21,
        browHex: 0x1b1917,
        lipHex: 0x9c6556,
        stubble: true,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x181c22,
        secondaryHex: 0x101318,
        accentHex: 0xf59e0b,
        camo: false,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x222831,
        trimHex: 0x11151b,
        accentHex: 0xeab308,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x18181b),
    leatherTex: () => buildLeatherTexture(0x171413, 0x64748b),
    accentHex: 0x22c55e,
    emissiveIntensity: 2.4,
    armorMetalness: 0.42,
    armorRoughness: 0.44,
    clothRoughness: 0.74,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        gloveSlot: 'leather',
        bootSlot: 'leather',
        beltSlot: 'leather',
        hasPlateCarrier: true,
        hasTacticalBelt: true,
        hasDropHolster: true,
        hasKneePads: true,
        hasCargoPockets: true,
        hasWristHud: false,
        jacketHem: true,
        openCollar: true,
      });

      parts.push({ geo: buildSculptedHumanHead({ isFemale: false }), slot: 'skin', bone: 'Head' });
      addSculptedEars(parts);
      addOpsCoreFastHelmetWithNvg(parts, { balaclava: true, nvg: true });

      // Tactical shoulder radio & antenna on left chest rig
      const radio = buildBeveledPlate(0.052, 0.12, 0.036, 0.11, 1.38, -0.148, 0.006);
      const ant = new THREE.CylinderGeometry(0.004, 0.005, 0.24, 8);
      ant.translate(0.125, 1.54, -0.145);
      ant.computeVertexNormals();
      parts.push({ geo: radio, slot: 'armor', bone: 'Chest' });
      parts.push({ geo: ant, slot: 'armor', bone: 'Chest' });
    },
  },

  // =========================================================================
  // 12. ESPECTRO GHILLIE — Realistic 3D Foliage Sniper Recon Operator
  // =========================================================================
  {
    slug: 'sniper_ghillie',
    label: 'Espectro Ghillie',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xc99674,
        eyeHex: 0x3b4d2b,
        browHex: 0x26241d,
        lipHex: 0x8f5d4e,
        stubble: true,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x374727,
        secondaryHex: 0x26331b,
        accentHex: 0x65a30d,
        camo: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x485633,
        trimHex: 0x2b331e,
        accentHex: 0x84cc16,
        carbon: false,
      }),
    hairTex: () => buildHairTexture(0x2d2a20),
    leatherTex: () => buildLeatherTexture(0x3a2e22, 0x78716c),
    accentHex: 0x84cc16,
    emissiveIntensity: 1.9,
    armorMetalness: 0.18,
    armorRoughness: 0.72,
    clothRoughness: 0.84,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        gloveSlot: 'leather',
        bootSlot: 'leather',
        beltSlot: 'leather',
        hasPlateCarrier: true,
        hasTacticalBelt: true,
        hasDropHolster: true,
        hasKneePads: true,
        hasCargoPockets: true,
        jacketHem: true,
      });

      parts.push({ geo: buildSculptedHumanHead({ isFemale: false }), slot: 'skin', bone: 'Head' });
      addGhillieFoliageSuit(parts);

      // Sniper tactical eye-wear & face veil
      const veil = buildSculptedLathe(
        [
          { y: 1.56, rx: 0.08, rz: 0.078, zOff: -0.005 },
          { y: 1.68, rx: 0.114, rz: 0.118, zOff: -0.015 },
        ],
        22,
      );
      parts.push({ geo: veil, slot: 'cloth', bone: 'Head' });
      for (const side of [-1, 1]) {
        const lens = buildBeveledPlate(0.052, 0.032, 0.014, side * 0.04, 1.742, -0.128, 0.004, 0, side * -0.16, 0);
        parts.push({ geo: lens, slot: 'armor', bone: 'Head' });
      }
    },
  },

  // =========================================================================
  // 13. VALKÍRIA URBANA — Realistic Female Tactical Field Operator
  // =========================================================================
  {
    slug: 'agente_urbana',
    label: 'Valkíria Urbana',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xe3b193,
        eyeHex: 0x0ea5e9,
        browHex: 0x2b1d17,
        lipHex: 0xb95f66,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x28323e,
        secondaryHex: 0x1a212b,
        accentHex: 0x38bdf8,
        camo: false,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x1f2530,
        trimHex: 0x334155,
        accentHex: 0x38bdf8,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x281914, 0x6b4232),
    leatherTex: () => buildLeatherTexture(0x2c1d18, 0xa8a29e),
    accentHex: 0x38bdf8,
    emissiveIntensity: 2.1,
    armorMetalness: 0.48,
    armorRoughness: 0.36,
    clothRoughness: 0.66,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        isFemale: true,
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        gloveSlot: 'leather',
        bootSlot: 'leather',
        beltSlot: 'leather',
        hasNeckSkin: true,
        hasPlateCarrier: true,
        hasTacticalBelt: true,
        hasDropHolster: true,
        hasKneePads: true,
        hasCargoPockets: true,
        rolledSleeves: true,
        openCollar: true,
      });

      parts.push({ geo: buildSculptedHumanHead({ isFemale: true }), slot: 'skin', bone: 'Head' });
      addSculptedEars(parts, 1.715, 0.94);
      addSculptedHair(parts, 'ponytail_swept');

      // Tactical headset rested over ponytail crown
      const headband = buildCurvedTube(
        [
          [-0.125, 1.72, 0.005],
          [-0.105, 1.84, 0.0],
          [0, 1.88, -0.005],
          [0.105, 1.84, 0.0],
          [0.125, 1.72, 0.005],
        ],
        0.011,
        18,
        8,
      );
      parts.push({ geo: headband, slot: 'armor', bone: 'Head' });
      for (const side of [-1, 1]) {
        const cup = new THREE.CylinderGeometry(0.032, 0.032, 0.026, 14);
        cup.rotateZ(Math.PI * 0.5);
        cup.translate(side * 0.124, 1.715, 0.005);
        cup.computeVertexNormals();
        parts.push({ geo: cup, slot: 'leather', bone: 'Head' });
      }
    },
  },

  // =========================================================================
  // 14. TITÃ VANGUARDA — Realistic Heavy Ballistic Juggernaut Commander
  // =========================================================================
  {
    slug: 'comandante_blindado',
    label: 'Titã Vanguarda',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xc59574,
        eyeHex: 0x1e293b,
        browHex: 0x1e2024,
        lipHex: 0x8f5b4c,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x2c3035,
        secondaryHex: 0x1b1e22,
        accentHex: 0xf97316,
        camo: true,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x3b424c,
        trimHex: 0x1e242c,
        accentHex: 0xf97316,
        carbon: false,
      }),
    hairTex: () => buildHairTexture(0x27272a),
    leatherTex: () => buildLeatherTexture(0x1f1d1c, 0x94a3b8),
    accentHex: 0xf97316,
    emissiveIntensity: 2.5,
    armorMetalness: 0.72,
    armorRoughness: 0.30,
    clothRoughness: 0.76,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        bulky: true,
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        gloveSlot: 'armor',
        bootSlot: 'leather',
        beltSlot: 'leather',
        hasPlateCarrier: true,
        hasTacticalBelt: true,
        hasDropHolster: true,
        hasKneePads: true,
        hasShoulderPauldrons: true,
        hasCargoPockets: true,
      });

      addHeavyJuggernautArmor(parts);
    },
  },

  // =========================================================================
  // 15. FALCÃO PILOTO — Realistic Fighter & Helicopter Combat Pilot
  // =========================================================================
  {
    slug: 'piloto_combate',
    label: 'Falcão Piloto',
    skinTex: () =>
      buildFaceSkinTexture({
        skinHex: 0xd9a482,
        eyeHex: 0x1e293b,
        browHex: 0x261d17,
        lipHex: 0x9d6454,
      }),
    clothTex: () =>
      buildTacticalClothTexture({
        primaryHex: 0x3d4b37,
        secondaryHex: 0x2c3828,
        accentHex: 0xfacc15,
        camo: false,
      }),
    armorTex: () =>
      buildArmorTexture({
        baseHex: 0x2d343e,
        trimHex: 0x171b21,
        accentHex: 0xfacc15,
        carbon: true,
      }),
    hairTex: () => buildHairTexture(0x231b16),
    leatherTex: () => buildLeatherTexture(0x31261e, 0xd6d3d1),
    accentHex: 0xf59e0b,
    emissiveIntensity: 2.2,
    armorMetalness: 0.64,
    armorRoughness: 0.22,
    clothRoughness: 0.70,
    build: (parts) => {
      addFreeFire2026Body(parts, {
        torsoSlot: 'cloth',
        pantsSlot: 'cloth',
        gloveSlot: 'leather',
        bootSlot: 'leather',
        beltSlot: 'leather',
        hasTacticalBelt: true,
        hasDropHolster: true,
        hasKneePads: true,
        hasCargoPockets: true,
        openCollar: true,
      });

      parts.push({ geo: buildSculptedHumanHead({ isFemale: false }), slot: 'skin', bone: 'Head' });
      addCombatPilotGear(parts);
    },
  },
];

// ---------------------------------------------------------------------------
// 6 Upgraded Free Fire 2026 Skeletal Animation Clips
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
  // 1. Idle — Confident Free Fire 2026 Hero Showcase / Tactical Low-Ready Stance
  // Weapon held cleanly outward-forward on RightHand with ZERO torso/back clipping!
  const idle = new THREE.AnimationClip('Idle', 2.4, [
    buildTrack('Hips', [0, 1.2, 2.4], [[0, 0.14, 0], [0, 0.16, 0], [0, 0.14, 0]]),
    buildTrack('Spine', [0, 1.2, 2.4], [[-0.02, -0.04, 0], [-0.05, -0.02, 0], [-0.02, -0.04, 0]]),
    buildTrack('Chest', [0, 1.2, 2.4], [[0.03, -0.04, 0], [0.06, -0.05, 0], [0.03, -0.04, 0]]),
    buildTrack('Head', [0, 1.2, 2.4], [[0.01, -0.06, 0.01], [-0.02, -0.10, -0.01], [0.01, -0.06, 0.01]]),
    // Left arm relaxed athletic counter-balance slightly away from hip
    buildTrack('LeftUpperArm', [0, 1.2, 2.4], [[0.14, 0.08, -0.22], [0.18, 0.10, -0.24], [0.14, 0.08, -0.22]]),
    buildTrack('LeftForearm', [0, 1.2, 2.4], [[0.34, -0.18, 0.05], [0.38, -0.16, 0.05], [0.34, -0.18, 0.05]]),
    // Right arm holds rifle crisply forward-right at tactical low-ready (ZERO body clipping!)
    buildTrack('RightUpperArm', [0, 1.2, 2.4], [[0.42, -0.10, 0.24], [0.46, -0.08, 0.26], [0.42, -0.10, 0.24]]),
    buildTrack('RightForearm', [0, 1.2, 2.4], [[0.66, 0.16, -0.06], [0.70, 0.16, -0.06], [0.66, 0.16, -0.06]]),
    // Confident wide hero stance (feet firmly grounded)
    buildTrack('LeftThigh', [0, 2.4], [[0.08, 0.08, -0.07], [0.08, 0.08, -0.07]]),
    buildTrack('RightThigh', [0, 2.4], [[-0.08, -0.10, 0.07], [-0.08, -0.10, 0.07]]),
    buildTrack('LeftShin', [0, 2.4], [[-0.08, 0, 0], [-0.08, 0, 0]]),
    buildTrack('RightShin', [0, 2.4], [[-0.06, 0, 0], [-0.06, 0, 0]]),
  ]);

  // 2. Run (0.62s athletic tactical sprint facing -Z)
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

  // 3. Jump (0.8s airborne tuck)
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

  // 4. Heal (1.0s crouched medkit wrapping motion)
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

  // 5. Loot (0.55s forward dip + scoop)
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

  // 6. Shoot (0.28s shouldered firing stance + crisp recoil kick)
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
// Export All 10 Next-Gen Multi-Material Hero GLBs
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
    const clothTex = bySlot.cloth.length ? recipe.clothTex() : null;
    const armorTex = bySlot.armor.length ? recipe.armorTex() : null;
    const hairTex = bySlot.hair.length ? recipe.hairTex() : null;
    const leatherTex = bySlot.leather.length
      ? (recipe.leatherTex ? recipe.leatherTex() : buildLeatherTexture(0x231d1a))
      : null;
    for (const t of [skinTex, clothTex, armorTex, hairTex, leatherTex]) {
      if (t) disposables.push(t);
    }

    const slotMaterials: Record<MatSlot, THREE.MeshStandardMaterial> = {
      skin: new THREE.MeshStandardMaterial({
        name: 'Mat_Skin',
        map: skinTex,
        roughness: 0.52,
        metalness: 0.0,
      }),
      cloth: new THREE.MeshStandardMaterial({
        name: 'Mat_Cloth',
        map: clothTex,
        roughness: recipe.clothRoughness,
        metalness: 0.05,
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
        roughness: 0.44,
        metalness: 0.05,
      }),
      leather: new THREE.MeshStandardMaterial({
        name: 'Mat_Leather',
        map: leatherTex,
        roughness: 0.42,
        metalness: 0.06,
      }),
      emissive: new THREE.MeshStandardMaterial({
        name: 'Mat_AccentHDR',
        color: recipe.accentHex,
        emissive: recipe.accentHex,
        emissiveIntensity: recipe.emissiveIntensity,
        roughness: 0.10,
        metalness: 0.25,
      }),
    };

    let totalTris = 0;
    let meshCount = 0;

    for (const slot of ['skin', 'cloth', 'armor', 'hair', 'leather', 'emissive'] as MatSlot[]) {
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
      `[FF2026 GLB] ${recipe.slug}.glb — ${Math.round(totalTris)} smooth tris, ${meshCount} PBR materials, ${(
        glbBuffer.byteLength / 1024
      ).toFixed(1)} KB`,
    );
  }
}

generateAllHeroGlbs().catch((err) => {
  console.error('GLB generation failed:', err);
  process.exit(1);
});
