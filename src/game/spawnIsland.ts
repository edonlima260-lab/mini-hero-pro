import * as THREE from 'three';
import { getFortniteTexture } from './fortniteTextures';
import {
  ChristmasLampSpot,
  ChristmasPlazaSpot,
  buildChristmasMapDecor,
} from './christmasMapDecor';
import {
  buildUe5PalmCrownGeo,
  buildUe5PalmTrunkGeo,
  getUe5BarkPbrMaps,
  getUe5PalmFrondMaps,
} from './ue5Trees';

export interface SpawnIslandJumpPad {
  x: number;
  z: number;
  radius: number;
  launchVy: number;
}

export interface SpawnIslandHandle {
  root: THREE.Group;
  radius: number;
  jumpPads: SpawnIslandJumpPad[];
  surfaceHeight: (x: number, z: number) => number;
  clampInside: (pos: { x: number; z: number }) => void;
  update: (dt: number, elapsed: number, secondsLeft: number, playersReady: number, totalPlayers: number) => void;
  dispose: () => void;
}

export interface SpawnIslandOptions {
  mapName: string;
  modeLabel: string;
  maxAnisotropy: number;
  totalPlayers: number;
  totalSeconds: number;
}

const EDON_PANEL_LOGO_URL = '/assets/aistudio/Jogo_em_Desenvolvimento__EDON_Festivo_300d98aa.png';

let cachedEdonLogoImg: HTMLImageElement | null = null;
let cachedEdonLogoLoaded = false;

function getEdonLogoImage(onLoad?: () => void): HTMLImageElement | null {
  if (typeof window === 'undefined') return null;
  if (!cachedEdonLogoImg) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      cachedEdonLogoLoaded = true;
      onLoad?.();
    };
    img.src = EDON_PANEL_LOGO_URL;
    cachedEdonLogoImg = img;
  } else if (cachedEdonLogoLoaded) {
    return cachedEdonLogoImg;
  } else if (onLoad) {
    const prev = cachedEdonLogoImg.onload;
    cachedEdonLogoImg.onload = (ev) => {
      cachedEdonLogoLoaded = true;
      if (typeof prev === 'function') prev.call(cachedEdonLogoImg!, ev);
      onLoad();
    };
  }
  return cachedEdonLogoLoaded ? cachedEdonLogoImg : null;
}

/**
 * Formats seconds as MM:SS (e.g. 60 -> "01:00", 59 -> "00:59").
 */
function formatCountdownMMSS(totalSec: number): string {
  const sec = Math.max(0, Math.ceil(totalSec));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

/**
 * Draws the giant 1024x512 Stadium LED Jumbotron Scoreboard texture featuring:
 * - The full-bleed festive "JOGO SENDO DESENVOLVIDO POR EDON" artwork
 * - Sleek bottom stadium HUD strip with live player count, map/mode, and 1-minute countdown
 */
function drawEdonScoreboard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  secondsLeft: number,
  playersReady: number,
  totalPlayers: number,
  mapName: string,
  modeLabel: string,
  logoImg: HTMLImageElement | null,
): void {
  const sec = Math.max(0, Math.ceil(secondsLeft));
  const urgent = sec <= 5;
  const barH = 92;
  const artH = h - barH;

  // Deep obsidian stadium LED backdrop (fallback while logo image loads)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#071124');
  bg.addColorStop(0.5, '#0c1830');
  bg.addColorStop(1, '#050b16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Full-bleed EDON Festive Logo filling the main LED display cleanly
  if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
    const imgRatio = logoImg.naturalWidth / logoImg.naturalHeight;
    const targetRatio = w / artH;
    let sx = 0;
    let sy = 0;
    let sw = logoImg.naturalWidth;
    let sh = logoImg.naturalHeight;
    if (imgRatio > targetRatio) {
      sw = logoImg.naturalHeight * targetRatio;
      sx = (logoImg.naturalWidth - sw) * 0.5;
    } else {
      sh = logoImg.naturalWidth / targetRatio;
      sy = (logoImg.naturalHeight - sh) * 0.42;
    }
    ctx.drawImage(logoImg, sx, sy, sw, sh, 0, 0, w, artH);
  } else {
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 54px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JOGO SENDO DESENVOLVIDO POR EDON', w * 0.5, artH * 0.5);
  }

  // Subtle vignette fade into bottom stadium scoreboard bar
  const fadeGrad = ctx.createLinearGradient(0, artH - 42, 0, artH);
  fadeGrad.addColorStop(0, 'rgba(5, 11, 22, 0)');
  fadeGrad.addColorStop(1, 'rgba(5, 11, 22, 0.96)');
  ctx.fillStyle = fadeGrad;
  ctx.fillRect(0, artH - 42, w, 42);

  // Sleek bottom live stadium telemetry strip
  ctx.fillStyle = '#060d1c';
  ctx.fillRect(0, artH, w, barH);

  // Glowing golden/urgent separator hairline
  ctx.fillStyle = urgent ? '#f87171' : '#f59e0b';
  ctx.fillRect(0, artH, w, 4);

  // 3 compact live columns along the bottom bar
  const colW = w / 3;
  const drawStripCell = (idx: number, label: string, value: string, valColor: string) => {
    const cx = colW * idx + colW * 0.5;
    if (idx > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(colW * idx, artH + 14, 2, barH - 28);
    }
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, artH + 26);

    ctx.fillStyle = valColor;
    ctx.font = '900 34px "JetBrains Mono", "Chakra Petch", monospace';
    ctx.fillText(value, cx, artH + 62);
  };

  drawStripCell(0, 'JOGADORES NA ILHA', `${playersReady}/${totalPlayers}`, '#38bdf8');
  drawStripCell(
    1,
    sec <= 0 ? 'DECOLANDO AGORA!' : 'EMBARQUE NO AVIÃO',
    formatCountdownMMSS(sec),
    urgent ? '#fb7185' : '#fde047',
  );
  drawStripCell(2, `MODO ${modeLabel.toUpperCase()}`, mapName.toUpperCase().slice(0, 14), '#34d399');

  // Outer gold metallic stadium frame
  ctx.strokeStyle = urgent ? '#f87171' : '#f59e0b';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);
}

/**
 * Loads the official festive EDON logo texture for the left & right wing LED panels.
 */
function createEdonWingPanelTexture(maxAnisotropy: number): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(EDON_PANEL_LOGO_URL);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Deterministic fast hash for organic stone & wood grain without external network assets.
 */
function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates a photorealistic PBR texture trio (albedo, bumpMap, roughnessMap) for sunlit
 * Coastal Architectural Travertine & Basalt Stone Pavers on the Spawn Island esplanade.
 */
function createPlazaPbrTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  colC.width = bumpC.width = roughC.width = size;
  colC.height = bumpC.height = roughC.height = size;

  const colCtx = colC.getContext('2d')!;
  const bumpCtx = bumpC.getContext('2d')!;
  const roughCtx = roughC.getContext('2d')!;

  // Deep recessed weathered mortar base
  colCtx.fillStyle = '#5a554c';
  colCtx.fillRect(0, 0, size, size);
  bumpCtx.fillStyle = '#242424';
  bumpCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#f2f2f2'; // Mortar is matte (high roughness)
  roughCtx.fillRect(0, 0, size, size);

  // Interlocking ashlar stone pavers (4x4 rows with running-bond offset)
  const rows = 4;
  const cols = 4;
  const cellH = size / rows;
  const cellW = size / cols;
  const palettes = [
    [194, 184, 164],
    [182, 173, 154],
    [203, 194, 174],
    [172, 164, 148],
    [188, 178, 158],
    [164, 157, 142],
  ];

  for (let row = 0; row < rows; row++) {
    const rowShift = (row % 2) * (cellW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x0 = col * cellW + rowShift;
      const y0 = row * cellH;
      const seed = hash2d(col + 17, row + 31);
      const pal = palettes[Math.floor(seed * palettes.length) % palettes.length];
      const pad = 4;
      const px = x0 + pad;
      const py = y0 + pad;
      const pw = cellW - pad * 2;
      const ph = cellH - pad * 2;

      // Subtle directional stone slab gradient (warm sunlit top-left to cool stone bottom-right)
      const grad = colCtx.createLinearGradient(px, py, px + pw, py + ph);
      const r0 = Math.min(255, pal[0] + 10);
      const g0 = Math.min(255, pal[1] + 9);
      const b0 = Math.min(255, pal[2] + 7);
      const r1 = Math.max(0, pal[0] - 12);
      const g1 = Math.max(0, pal[1] - 11);
      const b1 = Math.max(0, pal[2] - 10);
      grad.addColorStop(0, `rgb(${r0},${g0},${b0})`);
      grad.addColorStop(1, `rgb(${r1},${g1},${b1})`);
      colCtx.fillStyle = grad;
      colCtx.fillRect(px, py, pw, ph);

      // Raised travertine stone face on bump map with beveled rim
      const bumpVal = 185 + Math.floor(seed * 38);
      bumpCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      bumpCtx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
      bumpCtx.strokeStyle = 'rgb(115,115,115)';
      bumpCtx.lineWidth = 3;
      bumpCtx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);

      // Honed stone roughness variation (slightly smoother sunlit centers ~0.46-0.62)
      const roughVal = 118 + Math.floor(seed * 42);
      roughCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      roughCtx.fillRect(px + 1, py + 1, pw - 2, ph - 2);

      // Subtle travertine mineral veins across each stone tile
      colCtx.strokeStyle = `rgba(110, 102, 88, ${0.09 + seed * 0.08})`;
      colCtx.lineWidth = 1.6;
      colCtx.beginPath();
      const vy = py + ph * (0.25 + seed * 0.5);
      colCtx.moveTo(px + 3, vy);
      colCtx.bezierCurveTo(px + pw * 0.35, vy - 8, px + pw * 0.65, vy + 9, px + pw - 3, vy + (seed - 0.5) * 14);
      colCtx.stroke();

      // Crisp chamfered stone highlight on top & left edge
      colCtx.strokeStyle = 'rgba(255, 250, 238, 0.22)';
      colCtx.lineWidth = 1.5;
      colCtx.beginPath();
      colCtx.moveTo(px, py + ph);
      colCtx.lineTo(px, py);
      colCtx.lineTo(px + pw, py);
      colCtx.stroke();

      // Ambient occlusion shadow on bottom & right edge
      colCtx.strokeStyle = 'rgba(42, 38, 32, 0.28)';
      colCtx.beginPath();
      colCtx.moveTo(px + pw, py);
      colCtx.lineTo(px + pw, py + ph);
      colCtx.lineTo(px, py + ph);
      colCtx.stroke();
    }
  }

  // Fine geological speckles & travertine pores across the whole tile
  for (let i = 0; i < 1600; i++) {
    const sx = hash2d(i, 1.3) * size;
    const sy = hash2d(i, 7.9) * size;
    const w = 1 + (i % 3);
    const h = 1 + ((i * 3) % 2);
    const bright = i % 3 === 0;
    colCtx.fillStyle = bright ? 'rgba(255, 248, 235, 0.085)' : 'rgba(55, 48, 38, 0.095)';
    colCtx.fillRect(sx, sy, w, h);

    bumpCtx.fillStyle = bright ? 'rgba(255,255,255,0.08)' : 'rgba(30,30,30,0.14)';
    bumpCtx.fillRect(sx, sy, w, h);

    roughCtx.fillStyle = bright ? 'rgba(90,90,90,0.1)' : 'rgba(210,210,210,0.12)';
    roughCtx.fillRect(sx, sy, w, h);
  }

  const setup = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(canvas);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(13, 13);
    t.anisotropy = Math.min(8, maxAnisotropy);
    t.needsUpdate = true;
    return t;
  };

  return {
    map: setup(colC, true),
    bumpMap: setup(bumpC, false),
    roughnessMap: setup(roughC, false),
  };
}

/**
 * Generates weathered coastal cedar timber plank PBR textures (albedo + bump) for the South Pier.
 */
function createWoodDeckTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  colC.width = bumpC.width = size;
  colC.height = bumpC.height = size;
  const colCtx = colC.getContext('2d')!;
  const bumpCtx = bumpC.getContext('2d')!;

  colCtx.fillStyle = '#3b2819';
  colCtx.fillRect(0, 0, size, size);
  bumpCtx.fillStyle = '#181818';
  bumpCtx.fillRect(0, 0, size, size);

  const planks = 8;
  const pH = size / planks;
  const tones = ['#8b6240', '#7c5637', '#956d49', '#6f4b2f', '#875f3e'];
  for (let i = 0; i < planks; i++) {
    const y = i * pH;
    colCtx.fillStyle = tones[i % tones.length];
    colCtx.fillRect(0, y + 2, size, pH - 3);
    bumpCtx.fillStyle = '#c8c8c8';
    bumpCtx.fillRect(0, y + 2, size, pH - 3);

    // Subtle wood grain fibers
    for (let g = 0; g < 18; g++) {
      const gy = y + 3 + (g / 18) * (pH - 6);
      colCtx.fillStyle = g % 2 === 0 ? 'rgba(42, 24, 12, 0.14)' : 'rgba(218, 185, 142, 0.09)';
      colCtx.fillRect(0, gy, size, 1.2);
      bumpCtx.fillStyle = g % 2 === 0 ? 'rgba(80,80,80,0.16)' : 'rgba(235,235,235,0.12)';
      bumpCtx.fillRect(0, gy, size, 1);
    }

    // Iron deck nails near edges
    colCtx.fillStyle = '#2d2620';
    colCtx.fillRect(10, y + pH * 0.35, 3, 3);
    colCtx.fillRect(10, y + pH * 0.65, 3, 3);
    colCtx.fillRect(size - 14, y + pH * 0.35, 3, 3);
    colCtx.fillRect(size - 14, y + pH * 0.65, 3, 3);
  }

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 6);
  map.anisotropy = Math.min(8, maxAnisotropy);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 6);
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Draws a crisp painted concrete helipad surface texture with weathered asphalt grain and bold yellow H.
 */
function createHelipadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2b3440';
  ctx.fillRect(0, 0, size, size);

  // Concrete aggregate speckle
  for (let i = 0; i < 650; i++) {
    const x = hash2d(i, 4.1) * size;
    const y = hash2d(i, 9.2) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer safety dashed ring
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.41, 0, Math.PI * 2);
  ctx.stroke();

  // Inner white ring
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.34, 0, Math.PI * 2);
  ctx.stroke();

  // Bold Helipad H
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(size * 0.32, size * 0.25, size * 0.09, size * 0.5);
  ctx.fillRect(size * 0.59, size * 0.25, size * 0.09, size * 0.5);
  ctx.fillRect(size * 0.32, size * 0.455, size * 0.36, size * 0.09);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a lightweight, realistic curved tropical palm frond geometry (single arched blade with UV).
 */
function createPalmFrondGeometry(): THREE.BufferGeometry {
  const segs = 6;
  const len = 3.85;
  const maxHalfW = 0.76;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = t * len;
    // Natural upward lift then graceful coastal droop
    const y = Math.sin(t * Math.PI * 0.85) * 0.58 - t * t * 1.12;
    const w = Math.sin(Math.pow(t, 0.72) * Math.PI) * maxHalfW;
    // Center rib slightly raised vs leaf edges (V-cross-section catches sunlit specular realistically!)
    positions.push(-w, y - w * 0.22, z);
    uvs.push(0, t);
    positions.push(0, y + 0.06, z);
    uvs.push(0.5, t);
    positions.push(w, y - w * 0.22, z);
    uvs.push(1, t);

    if (i < segs) {
      const r0 = i * 3;
      const r1 = (i + 1) * 3;
      indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
      indices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a gracefully curved coastal palm trunk geometry.
 */
function createCurvedPalmTrunkGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.16, 0.34, 7.6, 7, 6);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = (y + 3.8) / 7.6; // 0 at base, 1 at top
    // Organic coastal curve bowing gently outward (+Z in local space)
    const bend = t * t * 1.25;
    pos.setZ(i, pos.getZ(i) + bend);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the photorealistic, ultra-optimized 3D Pre-Match Spawn Island where all 50 players
 * gather for 1 minute before boarding the tactical airplane.
 */
export function buildSpawnIsland(opts: SpawnIslandOptions): SpawnIslandHandle {
  const root = new THREE.Group();
  root.name = 'PreMatchSpawnIsland';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const ISLAND_RADIUS = 36;
  const PLAZA_Y = 1.0;

  // 1. GPU-Animated Reflective Tropical Ocean (Single draw call, turquoise shallows, surf foam & sunlit glint!)
  const oceanUniforms = {
    uTime: { value: 0 },
  };
  const oceanGeo = trackGeo(new THREE.CircleGeometry(700, 64));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0a5d82,
      roughness: 0.14,
      metalness: 0.42,
    }),
  );
  oceanMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = oceanUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vOceanWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vOceanWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vOceanWorldPos;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float oDist = length(vOceanWorldPos.xz);
        float nearFade = 1.0 - smoothstep(120.0, 380.0, oDist);
        float w1 = sin(vOceanWorldPos.x * 0.24 + uTime * 1.45 + cos(vOceanWorldPos.z * 0.19 - uTime * 0.9));
        float w2 = cos(vOceanWorldPos.z * 0.31 - uTime * 1.25 + sin(vOceanWorldPos.x * 0.21 + uTime * 0.7));
        float wave = (w1 + w2) * 0.5;
        vec3 shallowCol = vec3(0.11, 0.74, 0.78);
        vec3 midCol = vec3(0.04, 0.38, 0.56);
        vec3 deepCol = vec3(0.03, 0.17, 0.34);
        float tShallow = smoothstep(43.0, 74.0, oDist);
        float tDeep = smoothstep(85.0, 320.0, oDist);
        vec3 waterBase = mix(shallowCol, midCol, tShallow);
        waterBase = mix(waterBase, deepCol, tDeep);
        waterBase += vec3(0.03, 0.08, 0.09) * wave * nearFade;
        // Rolling animated turquoise/white shoreline surf foam around the beach rim
        float surfBand = smoothstep(55.5, 46.5, oDist) * smoothstep(41.5, 45.2, oDist);
        float surfPulse = 0.5 + 0.5 * sin(oDist * 1.15 - uTime * 2.2 + w1 * 1.4);
        float foamAmt = surfBand * smoothstep(0.32, 0.88, surfPulse) * 0.72;
        // Crisp sunlit wave crest sparkle near the island & pier
        float glint = pow(max(0.0, wave), 4.0) * nearFade * 0.24;
        diffuseColor.rgb = mix(waterBase + vec3(glint * 0.75, glint * 0.9, glint), vec3(0.88, 0.96, 0.99), foamAmt);`,
      );
  };
  oceanMat.customProgramCacheKey = () => 'spawn-island-tropical-ocean-v2';
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = -0.32;
  root.add(ocean);

  // 2. Sculpted Sandy Beach & Lush Coastal Grass Rim (using exact cached Fortnite sand & grass textures)
  const beachSandTex = getFortniteTexture('sand', opts.maxAnisotropy, 12, 12);
  const beachGrassTex = getFortniteTexture('grass', opts.maxAnisotropy, 12, 12);
  const beachGeo = trackGeo(new THREE.CylinderGeometry(41.2, 48.5, 1.45, 48));
  const beachMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8eb,
      map: beachSandTex,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const beachMesh = new THREE.Mesh(beachGeo, beachMat);
  beachMesh.position.y = 0.0;
  beachMesh.receiveShadow = true;
  root.add(beachMesh);

  // Lush coastal grass ring framing the esplanade
  const grassRingGeo = trackGeo(new THREE.RingGeometry(36.4, 41.3, 48));
  grassRingGeo.rotateX(-Math.PI / 2);
  const grassRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: beachGrassTex,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );
  const grassRing = new THREE.Mesh(grassRingGeo, grassRingMat);
  grassRing.position.y = 0.74;
  grassRing.receiveShadow = true;
  root.add(grassRing);

  // 3. Photorealistic PBR Travertine & Basalt Esplanade Floor (y = 1.0)
  const plazaPbr = createPlazaPbrTextures(opts.maxAnisotropy);
  trackTex(plazaPbr.map);
  trackTex(plazaPbr.bumpMap);
  trackTex(plazaPbr.roughnessMap);

  const plazaGeo = trackGeo(new THREE.CylinderGeometry(37.4, 39.0, 0.85, 48));
  const plazaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plazaPbr.map,
      bumpMap: plazaPbr.bumpMap,
      bumpScale: 0.045,
      roughnessMap: plazaPbr.roughnessMap,
      roughness: 0.85,
      metalness: 0.06,
    }),
  );
  const plazaMesh = new THREE.Mesh(plazaGeo, plazaMat);
  plazaMesh.position.y = PLAZA_Y - 0.425;
  plazaMesh.receiveShadow = true;
  root.add(plazaMesh);

  // Shared PBR architectural materials
  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.26,
      metalness: 0.82,
    }),
  );
  const cyanGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.65,
    }),
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.38,
      metalness: 0.76,
    }),
  );
  const lightSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.32,
      metalness: 0.8,
    }),
  );
  const basaltStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x333c48,
      bumpMap: plazaPbr.bumpMap,
      bumpScale: 0.03,
      roughness: 0.68,
      metalness: 0.14,
    }),
  );
  const warmLampMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
    }),
  );

  // Sculpted Honed Basalt Sea-Wall Curb ringing the travertine plaza (with clean gap at South Pier entrance)
  const curbGeo = trackGeo(new THREE.RingGeometry(35.6, 37.45, 48));
  curbGeo.rotateX(-Math.PI / 2);
  const curbMesh = new THREE.Mesh(curbGeo, basaltStoneMat);
  curbMesh.position.y = PLAZA_Y + 0.018;
  curbMesh.receiveShadow = true;
  root.add(curbMesh);

  // Brushed Gold Perimeter Inlay Ring + Honed Basalt Center Compass Medallion
  const outerRingGeo = trackGeo(new THREE.RingGeometry(34.7, 35.35, 56));
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRing = new THREE.Mesh(outerRingGeo, goldTrimMat);
  outerRing.position.y = PLAZA_Y + 0.026;
  root.add(outerRing);

  const centerDiscGeo = trackGeo(new THREE.CircleGeometry(7.2, 40));
  centerDiscGeo.rotateX(-Math.PI / 2);
  const centerDisc = new THREE.Mesh(centerDiscGeo, basaltStoneMat);
  centerDisc.position.set(0, PLAZA_Y + 0.016, 2);
  centerDisc.receiveShadow = true;
  root.add(centerDisc);

  const centerRingGeo = trackGeo(new THREE.RingGeometry(6.85, 7.35, 40));
  centerRingGeo.rotateX(-Math.PI / 2);
  const centerRing = new THREE.Mesh(centerRingGeo, cyanGlowMat);
  centerRing.position.set(0, PLAZA_Y + 0.028, 2);
  root.add(centerRing);

  const innerGoldRingGeo = trackGeo(new THREE.RingGeometry(4.15, 4.5, 36));
  innerGoldRingGeo.rotateX(-Math.PI / 2);
  const innerGoldRing = new THREE.Mesh(innerGoldRingGeo, goldTrimMat);
  innerGoldRing.position.set(0, PLAZA_Y + 0.032, 2);
  root.add(innerGoldRing);

  // 4. Elevated North Ceremonial Granite Stage + Wide Stairs (z = -25..-14, x = -15..15)
  const stageGroup = new THREE.Group();
  const stageDeckGeo = trackGeo(new THREE.BoxGeometry(30, 1.1, 11));
  const stageDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x263142,
      bumpMap: plazaPbr.bumpMap,
      bumpScale: 0.025,
      roughness: 0.44,
      metalness: 0.28,
    }),
  );
  const stageDeck = new THREE.Mesh(stageDeckGeo, stageDeckMat);
  stageDeck.position.set(0, PLAZA_Y + 0.55, -20.5);
  stageDeck.receiveShadow = true;
  stageGroup.add(stageDeck);

  // Golden glowing front edge strip on stage
  const stageTrimGeo = trackGeo(new THREE.BoxGeometry(30.2, 0.16, 0.25));
  const stageTrim = new THREE.Mesh(stageTrimGeo, goldTrimMat);
  stageTrim.position.set(0, PLAZA_Y + 1.06, -15.0);
  stageGroup.add(stageTrim);

  // 4 wide stairs climbing smoothly from z = -12.6 to -15.0
  const stairGeo = trackGeo(new THREE.BoxGeometry(16, 0.26, 0.72));
  for (let s = 0; s < 4; s++) {
    const step = new THREE.Mesh(stairGeo, stageDeckMat);
    step.position.set(0, PLAZA_Y + 0.13 + s * 0.26, -12.9 - s * 0.62);
    step.receiveShadow = true;
    stageGroup.add(step);
  }
  root.add(stageGroup);

  // 5. GIANT STADIUM LED SCOREBOARD + 2 WING PANELS (All 3 displaying the Festive EDON Logo!)
  const boardGroup = new THREE.Group();
  boardGroup.position.set(0, PLAZA_Y + 1.1, -24.2);

  // Dual heavy steel gantry towers + cross bracing
  const towerGeo = trackGeo(new THREE.BoxGeometry(1.4, 14.5, 1.6));
  const leftTower = new THREE.Mesh(towerGeo, darkSteelMat);
  leftTower.position.set(-11.4, 7.25, 0);
  boardGroup.add(leftTower);

  const rightTower = new THREE.Mesh(towerGeo, darkSteelMat);
  rightTower.position.set(11.4, 7.25, 0);
  boardGroup.add(rightTower);

  const topTrussGeo = trackGeo(new THREE.BoxGeometry(25.6, 0.9, 1.9));
  const topTruss = new THREE.Mesh(topTrussGeo, lightSteelMat);
  topTruss.position.set(0, 14.2, 0);
  boardGroup.add(topTruss);

  const lowerBeamGeo = trackGeo(new THREE.BoxGeometry(24.0, 0.75, 1.4));
  const lowerBeam = new THREE.Mesh(lowerBeamGeo, lightSteelMat);
  lowerBeam.position.set(0, 2.75, 0);
  boardGroup.add(lowerBeam);

  // Stadium floodlight pods across the top truss
  const lampGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.42, 0.5));
  for (let i = -2; i <= 2; i++) {
    const lamp = new THREE.Mesh(lampGeo, warmLampMat);
    lamp.position.set(i * 4.6, 14.8, 0.9);
    boardGroup.add(lamp);
  }

  // Main Widescreen LED Frame & Screen
  const bezelGeo = trackGeo(new THREE.BoxGeometry(22.6, 11.2, 0.85));
  const bezel = new THREE.Mesh(bezelGeo, darkSteelMat);
  bezel.position.set(0, 8.5, 0.15);
  boardGroup.add(bezel);

  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1024;
  boardCanvas.height = 512;
  const boardCtx = boardCanvas.getContext('2d');
  let latestSec = opts.totalSeconds;
  let latestPlayersReady = opts.totalPlayers;
  let latestTotalPlayers = opts.totalPlayers;
  let disposed = false;

  const boardTex = trackTex(new THREE.CanvasTexture(boardCanvas));
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = Math.min(8, opts.maxAnisotropy);

  const redrawMainPanel = () => {
    if (disposed || !boardCtx) return;
    const img = getEdonLogoImage(() => {
      if (!disposed) redrawMainPanel();
    });
    drawEdonScoreboard(
      boardCtx,
      1024,
      512,
      latestSec,
      latestPlayersReady,
      latestTotalPlayers,
      opts.mapName,
      opts.modeLabel,
      img,
    );
    boardTex.needsUpdate = true;
  };
  redrawMainPanel();

  const screenGeo = trackGeo(new THREE.PlaneGeometry(21.6, 10.4));
  const screenMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: boardTex,
    }),
  );
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, 8.5, 0.62);
  boardGroup.add(screenMesh);

  // Left & Right Widescreen EDON Logo LED Panels (Panels 2 & 3 flanking the giant central panel!)
  const wingPanelTex = trackTex(createEdonWingPanelTexture(opts.maxAnisotropy));
  const wingBezelGeo = trackGeo(new THREE.BoxGeometry(8.4, 5.1, 0.55));
  const wingTrimGeo = trackGeo(new THREE.BoxGeometry(8.56, 0.16, 0.62));
  const wingScreenGeo = trackGeo(new THREE.PlaneGeometry(7.9, 4.5));
  const wingPillarGeo = trackGeo(new THREE.BoxGeometry(0.65, 8.4, 0.65));
  const wingPanelMat = trackMat(new THREE.MeshBasicMaterial({ map: wingPanelTex, side: THREE.DoubleSide }));

  for (const side of [-1, 1] as const) {
    const wingGroup = new THREE.Group();
    wingGroup.position.set(side * 16.4, 0, 2.2);
    wingGroup.rotation.y = -side * 0.28;

    const wingPillar = new THREE.Mesh(wingPillarGeo, darkSteelMat);
    wingPillar.position.set(0, 4.2, -0.15);
    wingGroup.add(wingPillar);

    const wingBezel = new THREE.Mesh(wingBezelGeo, darkSteelMat);
    wingBezel.position.set(0, 8.4, 0);
    wingGroup.add(wingBezel);

    const wingTopTrim = new THREE.Mesh(wingTrimGeo, goldTrimMat);
    wingTopTrim.position.set(0, 11.0, 0);
    wingGroup.add(wingTopTrim);

    const wingBotTrim = new THREE.Mesh(wingTrimGeo, goldTrimMat);
    wingBotTrim.position.set(0, 5.8, 0);
    wingGroup.add(wingBotTrim);

    const wingScreen = new THREE.Mesh(wingScreenGeo, wingPanelMat);
    wingScreen.position.set(0, 8.4, 0.31);
    wingGroup.add(wingScreen);

    boardGroup.add(wingGroup);
  }

  root.add(boardGroup);

  // 6. East Side Helipad (with painted H) + Parked Composite Tactical Helicopter (animated rotors!)
  const heliPadGroup = new THREE.Group();
  heliPadGroup.position.set(22, PLAZA_Y + 0.04, -4);

  const heliPadTex = trackTex(createHelipadTexture(opts.maxAnisotropy));
  const padCircleGeo = trackGeo(new THREE.CylinderGeometry(7.2, 7.6, 0.16, 32));
  const padMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: heliPadTex,
      roughness: 0.72,
      metalness: 0.14,
    }),
  );
  const padCircle = new THREE.Mesh(padCircleGeo, padMat);
  padCircle.receiveShadow = true;
  heliPadGroup.add(padCircle);

  // Composite Tactical Transport Helicopter (hull + cockpit canopy + tail boom + skids + spinning main/tail rotors)
  const heliGroup = new THREE.Group();
  heliGroup.position.set(0, 0.95, 0);
  heliGroup.rotation.y = -0.62;

  const heliHullMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.34, metalness: 0.64 }));
  const heliGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.08,
      metalness: 0.88,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.35,
    }),
  );
  const heliBodyGeo = trackGeo(new THREE.BoxGeometry(2.6, 1.85, 5.8));
  const heliBody = new THREE.Mesh(heliBodyGeo, heliHullMat);
  heliBody.position.y = 0.75;
  heliGroup.add(heliBody);

  const heliNoseGeo = trackGeo(new THREE.BoxGeometry(2.3, 1.35, 1.9));
  const heliNose = new THREE.Mesh(heliNoseGeo, heliGlassMat);
  heliNose.position.set(0, 0.7, 3.35);
  heliNose.rotation.x = 0.24;
  heliGroup.add(heliNose);

  const heliTailGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.65, 5.4));
  const heliTail = new THREE.Mesh(heliTailGeo, heliHullMat);
  heliTail.position.set(0, 1.05, -5.2);
  heliGroup.add(heliTail);

  const heliFinGeo = trackGeo(new THREE.BoxGeometry(0.22, 1.9, 1.1));
  const heliFin = new THREE.Mesh(heliFinGeo, goldTrimMat);
  heliFin.position.set(0, 1.75, -7.6);
  heliGroup.add(heliFin);

  const skidGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 5.4, 8));
  skidGeo.rotateX(Math.PI / 2);
  for (const sx of [-1.25, 1.25]) {
    const skid = new THREE.Mesh(skidGeo, lightSteelMat);
    skid.position.set(sx, -0.58, 0.3);
    heliGroup.add(skid);
  }

  const mainRotorPivot = new THREE.Group();
  mainRotorPivot.position.set(0, 2.05, 0.2);
  const bladeGeo = trackGeo(new THREE.BoxGeometry(10.6, 0.07, 0.34));
  const bladeA = new THREE.Mesh(bladeGeo, darkSteelMat);
  const bladeB = new THREE.Mesh(bladeGeo, darkSteelMat);
  bladeB.rotation.y = Math.PI / 2;
  mainRotorPivot.add(bladeA, bladeB);
  heliGroup.add(mainRotorPivot);

  const tailRotorPivot = new THREE.Group();
  tailRotorPivot.position.set(0.32, 1.85, -7.6);
  const tailBladeGeo = trackGeo(new THREE.BoxGeometry(0.06, 1.65, 0.16));
  const tailBlade = new THREE.Mesh(tailBladeGeo, lightSteelMat);
  tailRotorPivot.add(tailBlade);
  heliGroup.add(tailRotorPivot);

  heliPadGroup.add(heliGroup);
  root.add(heliPadGroup);

  // 7. West Side Tactical Briefing Pavilion, Radar Dish & Supply Cargo Bay
  const westDeck = new THREE.Group();
  westDeck.position.set(-22, PLAZA_Y, -4);

  // Covered Open-Air Tactical Briefing Canopy (4 steel posts + pitched corrugated shade roof + tactical holo table)
  const canopyPostGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 4.1, 8));
  const canopyOffsets: [number, number][] = [
    [-4.2, -3.2],
    [4.2, -3.2],
    [-4.2, 3.2],
    [4.2, 3.2],
  ];
  for (const [cx, cz] of canopyOffsets) {
    const post = new THREE.Mesh(canopyPostGeo, darkSteelMat);
    post.position.set(cx, 2.05, cz);
    westDeck.add(post);
  }
  const canopyRoofGeo = trackGeo(new THREE.BoxGeometry(9.6, 0.22, 7.6));
  const canopyRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b4859, roughness: 0.48, metalness: 0.56 }),
  );
  const canopyRoof = new THREE.Mesh(canopyRoofGeo, canopyRoofMat);
  canopyRoof.position.set(0, 4.22, 0);
  canopyRoof.rotation.z = -0.05;
  westDeck.add(canopyRoof);

  // Tactical Briefing Table with glowing cyan island hologram strip
  const tableBaseGeo = trackGeo(new THREE.BoxGeometry(3.4, 0.92, 1.9));
  const tableBase = new THREE.Mesh(tableBaseGeo, darkSteelMat);
  tableBase.position.set(0.6, 0.46, 0);
  westDeck.add(tableBase);

  const tableTopGeo = trackGeo(new THREE.BoxGeometry(3.1, 0.08, 1.6));
  const tableTop = new THREE.Mesh(tableTopGeo, cyanGlowMat);
  tableTop.position.set(0.6, 0.96, 0);
  westDeck.add(tableTop);

  // Rotating Radar Tower mounted beside the pavilion
  const radarTowerGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.85, 5.8, 8));
  const radarTower = new THREE.Mesh(radarTowerGeo, darkSteelMat);
  radarTower.position.set(-4.8, 2.9, -4.4);
  westDeck.add(radarTower);

  const radarPivot = new THREE.Group();
  radarPivot.position.set(-4.8, 6.0, -4.4);
  const dishGeo = trackGeo(new THREE.CylinderGeometry(2.05, 0.48, 0.72, 14, 1, true));
  dishGeo.rotateX(Math.PI * 0.35);
  const dishMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.58, side: THREE.DoubleSide }),
  );
  const dish = new THREE.Mesh(dishGeo, dishMat);
  radarPivot.add(dish);
  westDeck.add(radarPivot);

  // Decorative military supply crates around the west briefing deck
  const crateGeo = trackGeo(new THREE.BoxGeometry(1.5, 1.1, 1.5));
  const crateMatA = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4d36, roughness: 0.62, metalness: 0.22 }));
  const crateMatB = trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.48, metalness: 0.34 }));
  const cratePositions: [number, number, number, boolean][] = [
    [-2.8, 0.55, 2.1, false],
    [-1.2, 0.55, 2.5, true],
    [-2.0, 1.65, 2.3, false],
    [2.8, 0.55, -2.0, true],
  ];
  for (const [cx, cy, cz, alt] of cratePositions) {
    const cr = new THREE.Mesh(crateGeo, alt ? crateMatB : crateMatA);
    cr.position.set(cx, cy, cz);
    cr.rotation.y = alt ? 0.3 : -0.18;
    westDeck.add(cr);
  }
  root.add(westDeck);

  // 8. Scenic South Coastal Wooden Pier + Moored Speedboat (Walkable over the animated turquoise sea!)
  const pierWood = createWoodDeckTextures(opts.maxAnisotropy);
  trackTex(pierWood.map);
  trackTex(pierWood.bumpMap);
  const pierDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pierWood.map,
      bumpMap: pierWood.bumpMap,
      bumpScale: 0.04,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const pierPilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c422c,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );

  // Main wooden walkway extending from z = 34.8 to z = 54.0 (width 7.6m)
  const pierDeckGeo = trackGeo(new THREE.BoxGeometry(7.6, 0.34, 19.6));
  const pierDeck = new THREE.Mesh(pierDeckGeo, pierDeckMat);
  pierDeck.position.set(0, PLAZA_Y - 0.12, 44.4);
  pierDeck.receiveShadow = true;
  root.add(pierDeck);

  // Timber pilings & bollard posts along both sides of the pier (1 InstancedMesh = 1 draw call!)
  const pilingGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 3.5, 8));
  const pilingCoords: [number, number][] = [];
  for (let pz = 36.2; pz <= 53.8; pz += 3.5) {
    pilingCoords.push([-3.65, pz], [3.65, pz]);
  }
  const pilingInst = new THREE.InstancedMesh(pilingGeo, pierPilingMat, pilingCoords.length);
  const dummy = new THREE.Object3D();
  pilingCoords.forEach(([px, pz], idx) => {
    dummy.position.set(px, PLAZA_Y - 0.55, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pilingInst.setMatrixAt(idx, dummy.matrix);
  });
  pilingInst.instanceMatrix.needsUpdate = true;
  root.add(pilingInst);

  // Warm coastal pier lanterns at the end of the dock
  const pierLanternGeo = trackGeo(new THREE.SphereGeometry(0.24, 8, 8));
  for (const lx of [-3.65, 3.65]) {
    const lantern = new THREE.Mesh(pierLanternGeo, warmLampMat);
    lantern.position.set(lx, PLAZA_Y + 1.32, 53.7);
    root.add(lantern);
  }

  // Moored Coastal Speedboat gently bobbing beside the South Pier!
  const boatGroup = new THREE.Group();
  boatGroup.position.set(7.4, -0.05, 49.2);
  boatGroup.rotation.y = 0.24;
  const boatHullMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.24, metalness: 0.18 }));
  const boatStripeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.28, metalness: 0.35 }));
  const boatHullGeo = trackGeo(new THREE.BoxGeometry(2.3, 0.85, 6.4));
  const boatHull = new THREE.Mesh(boatHullGeo, boatHullMat);
  boatHull.position.y = 0.32;
  boatGroup.add(boatHull);
  const boatBowGeo = trackGeo(new THREE.ConeGeometry(1.42, 2.3, 4));
  boatBowGeo.rotateX(Math.PI / 2);
  boatBowGeo.rotateZ(Math.PI / 4);
  const boatBow = new THREE.Mesh(boatBowGeo, boatHullMat);
  boatBow.position.set(0, 0.36, 4.3);
  boatBow.scale.set(1.12, 0.58, 1.0);
  boatGroup.add(boatBow);
  const boatStripeGeo = trackGeo(new THREE.BoxGeometry(2.38, 0.22, 6.2));
  const boatStripe = new THREE.Mesh(boatStripeGeo, boatStripeMat);
  boatStripe.position.set(0, 0.52, 0);
  boatGroup.add(boatStripe);
  const boatCabinGeo = trackGeo(new THREE.BoxGeometry(1.75, 0.78, 2.2));
  const boatCabin = new THREE.Mesh(boatCabinGeo, heliGlassMat);
  boatCabin.position.set(0, 1.05, 0.45);
  boatGroup.add(boatCabin);
  root.add(boatGroup);

  // 9. Two Interactive Jump Pads (Trampolines) on the Plaza Flanks for Pre-Match Fun!
  const jumpPads: SpawnIslandJumpPad[] = [
    { x: -14, z: 12, radius: 2.35, launchVy: 15.5 },
    { x: 14, z: 12, radius: 2.35, launchVy: 15.5 },
  ];
  const padBaseGeo = trackGeo(new THREE.CylinderGeometry(2.2, 2.5, 0.32, 20));
  const padCoreGeo = trackGeo(new THREE.CylinderGeometry(1.55, 1.55, 0.38, 20));
  for (const jp of jumpPads) {
    const base = new THREE.Mesh(padBaseGeo, darkSteelMat);
    base.position.set(jp.x, PLAZA_Y + 0.16, jp.z);
    root.add(base);
    const core = new THREE.Mesh(padCoreGeo, cyanGlowMat);
    core.position.set(jp.x, PLAZA_Y + 0.2, jp.z);
    root.add(core);
  }

  // 10. Perimeter Architectural Light Pylons (Instanced — 2 draw calls)
  const pylonAngles: number[] = [];
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + 0.24;
    const pz = Math.sin(ang) * 34.8;
    const px = Math.cos(ang) * 34.8;
    // Keep South Pier entrance clean
    if (pz > 31 && Math.abs(px) < 6.2) continue;
    pylonAngles.push(ang);
  }
  const pylonGeo = trackGeo(new THREE.CylinderGeometry(0.15, 0.23, 5.2, 8));
  const pylonBulbGeo = trackGeo(new THREE.SphereGeometry(0.34, 8, 8));
  const pylonInst = new THREE.InstancedMesh(pylonGeo, darkSteelMat, pylonAngles.length);
  const bulbInst = new THREE.InstancedMesh(pylonBulbGeo, warmLampMat, pylonAngles.length);
  pylonAngles.forEach((ang, i) => {
    const px = Math.cos(ang) * 34.8;
    const pz = Math.sin(ang) * 34.8;
    dummy.position.set(px, PLAZA_Y + 2.6, pz);
    dummy.rotation.set(0, -ang, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pylonInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, PLAZA_Y + 5.35, pz);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  });
  pylonInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  root.add(pylonInst, bulbInst);

  // 11. Coastal Volcanic Boulders around beach perimeter (1 draw call)
  const rockSlots: { x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number }[] = [];
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2;
    const dist = 41.8 + (i % 3) * 2.4;
    const rx = Math.cos(ang) * dist;
    const rz = Math.sin(ang) * dist;
    // Leave South Pier & Speedboat bay completely open
    if (rz > 32 && rx > -8 && rx < 13) continue;
    rockSlots.push({
      x: rx,
      y: 0.32 + (i % 2) * 0.55,
      z: rz,
      rx: i * 0.7,
      ry: i * 1.1,
      rz: i * 0.4,
      s: 0.85 + (i % 4) * 0.35,
    });
  }
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(2.15, 1));
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x525d6b,
      bumpMap: plazaPbr.bumpMap,
      bumpScale: 0.06,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockSlots.length);
  rockSlots.forEach((rk, i) => {
    dummy.position.set(rk.x, rk.y, rk.z);
    dummy.rotation.set(rk.rx, rk.ry, rk.rz);
    dummy.scale.set(rk.s * 1.28, rk.s * 0.78, rk.s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  root.add(rockInst);

  // 12. UE5 Photorealistic Coastal Coconut Palm Trees + Coconuts (ONLY 3 Instanced Draw Calls!)
  const ue5BarkPbr = getUe5BarkPbrMaps(opts.maxAnisotropy);
  const ue5PalmMaps = getUe5PalmFrondMaps(opts.maxAnisotropy);
  const palmTrunkGeo = trackGeo(buildUe5PalmTrunkGeo());
  const palmCrownGeo = trackGeo(buildUe5PalmCrownGeo());
  const coconutGeo = trackGeo(new THREE.SphereGeometry(0.22, 7, 6));
  void createCurvedPalmTrunkGeometry;
  void createPalmFrondGeometry;

  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ue5BarkPbr.map,
      normalMap: ue5BarkPbr.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: ue5BarkPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
    }),
  );
  const frondMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ue5PalmMaps.map,
      normalMap: ue5PalmMaps.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      alphaTest: 0.38,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const coconutMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3a1e,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );

  const palmSites: { x: number; z: number; ang: number; scaleH: number }[] = [];
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + 0.14;
    const dist = 38.4 + (i % 3) * 1.1;
    const px = Math.cos(ang) * dist;
    const pz = Math.sin(ang) * dist;
    // Keep South Pier entrance and Scoreboard back clear
    if (pz > 32 && Math.abs(px) < 8.5) continue;
    if (pz < -32 && Math.abs(px) < 16) continue;
    palmSites.push({ x: px, z: pz, ang, scaleH: 0.86 + (i % 3) * 0.18 });
  }

  const coconutsPerPalm = 3;
  const trunkInst = new THREE.InstancedMesh(palmTrunkGeo, trunkMat, palmSites.length);
  const crownInst = new THREE.InstancedMesh(palmCrownGeo, frondMat, palmSites.length);
  const coconutInst = new THREE.InstancedMesh(coconutGeo, coconutMat, palmSites.length * coconutsPerPalm);

  let coconutIdx = 0;
  palmSites.forEach((ps, i) => {
    const yawOut = Math.atan2(ps.x, ps.z); // Curved trunk bows gracefully outward toward the ocean
    const trunkH = 6.9 * ps.scaleH;
    dummy.position.set(ps.x, 0.56 + trunkH * 0.48, ps.z);
    dummy.rotation.set(0, yawOut, 0);
    dummy.scale.set(0.95 * ps.scaleH, trunkH, 0.95 * ps.scaleH);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    // Align full 11-frond UE5 botanical crown dead-center atop the curved ringed palm trunk
    const crownX = ps.x + (Math.cos(yawOut) * 0.15 + Math.sin(yawOut) * 0.06) * ps.scaleH;
    const crownY = 0.56 + trunkH * 0.97;
    const crownZ = ps.z + (-Math.sin(yawOut) * 0.15 + Math.cos(yawOut) * 0.06) * ps.scaleH;

    dummy.position.set(crownX, crownY, crownZ);
    dummy.rotation.set(0, yawOut + i * 0.65, 0);
    const cScale = 0.96 + ps.scaleH * 0.14;
    dummy.scale.set(cScale, cScale, cScale);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);

    for (let c = 0; c < coconutsPerPalm; c++) {
      const cAng = (c / coconutsPerPalm) * Math.PI * 2 + i;
      dummy.position.set(crownX + Math.cos(cAng) * 0.34, crownY - 0.28, crownZ + Math.sin(cAng) * 0.34);
      dummy.rotation.set(0, cAng, 0);
      dummy.scale.set(1, 1.15, 1);
      dummy.updateMatrix();
      coconutInst.setMatrixAt(coconutIdx++, dummy.matrix);
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  coconutInst.instanceMatrix.needsUpdate = true;
  root.add(trunkInst, crownInst, coconutInst);

  // Fast O(1) analytical ground height for smooth zero-collider walking/jumping
  const surfaceHeight = (x: number, z: number): number => {
    // North Ceremonial Stage Deck (x in [-15, 15], z in [-25.5, -15.0])
    if (x >= -15.2 && x <= 15.2 && z <= -15.0 && z >= -25.8) {
      return PLAZA_Y + 1.1;
    }
    // Smooth wide ceremonial stair ramp (x in [-8.2, 8.2], z in [-15.0, -12.4])
    if (x >= -8.2 && x <= 8.2 && z < -12.4 && z > -15.0) {
      const t = (-12.4 - z) / 2.6;
      return PLAZA_Y + Math.max(0, Math.min(1, t)) * 1.1;
    }
    // Walkable South Coastal Wooden Pier
    if (z > 34.4 && z <= 54.0 && Math.abs(x) <= 3.7) {
      return PLAZA_Y + 0.05;
    }
    return PLAZA_Y;
  };

  // Keep player & bots cleanly inside the scenic island plaza + walkable South Wooden Pier
  const clampInside = (pos: { x: number; z: number }): void => {
    // Keep in front of scoreboard structure
    if (pos.z < -22.2) pos.z = -22.2;
    // Keep outside parked helicopter footprint on east pad
    const hdx = pos.x - 22;
    const hdz = pos.z + 4;
    const hDistSq = hdx * hdx + hdz * hdz;
    if (hDistSq < 18.5 && hDistSq > 0.0001) {
      const hDist = Math.sqrt(hDistSq);
      pos.x = 22 + (hdx / hDist) * 4.35;
      pos.z = -4 + (hdz / hDist) * 4.35;
    }
    // Allow seamless walking out onto the South Coastal Wooden Pier (z = 34.4..53.2, |x| <= 3.25)
    if (pos.z > 33.8 && Math.abs(pos.x) <= 3.45) {
      pos.x = Math.max(-3.15, Math.min(3.15, pos.x));
      if (pos.z > 53.1) pos.z = 53.1;
      return;
    }
    // Keep inside island esplanade radius
    const rSq = pos.x * pos.x + pos.z * pos.z;
    const maxR = ISLAND_RADIUS - 1.4;
    if (rSq > maxR * maxR) {
      const r = Math.sqrt(rSq);
      pos.x = (pos.x / r) * maxR;
      pos.z = (pos.z / r) * maxR;
    }
  };

  // Festive 2027 Christmas streetlamps ring, overhead twinkling pisca-pisca & 2 plaza Christmas Trees on Spawn Island
  const spawnLampSpots: ChristmasLampSpot[] = [];
  const spawnLampAngles = [-2.55, -2.05, -1.55, -1.05, -0.55, 0.35, 0.85, 1.35, 1.85, 2.35];
  for (let i = 0; i < spawnLampAngles.length; i++) {
    const a = spawnLampAngles[i];
    const r = ISLAND_RADIUS - 3.6;
    const lx = Math.cos(a) * r;
    const lz = Math.sin(a) * r;
    spawnLampSpots.push({
      x: lx,
      y: surfaceHeight(lx, lz),
      z: lz,
      yaw: Math.atan2(-(-lz), -lx),
      chainId: 1,
    });
  }
  const spawnPlazaSpots: ChristmasPlazaSpot[] = [
    { x: -17.5, y: surfaceHeight(-17.5, -10.5), z: -10.5, scale: 0.95, withSnowman: true },
    { x: 17.5, y: surfaceHeight(17.5, -10.5), z: -10.5, scale: 0.95, withSnowman: true },
  ];
  const isCoarseSpawn =
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer:coarse)').matches);
  const spawnChristmasDecor = buildChristmasMapDecor(root, spawnLampSpots, spawnPlazaSpots, {
    isCoarse: isCoarseSpawn,
    isClash: true,
  });

  let lastDrawnSec = -1;
  let lastDrawnPlayers = -1;

  const update = (dt: number, elapsed: number, secondsLeft: number, playersReady: number, totalPlayers: number): void => {
    // Smooth GPU ocean waves, moored boat bobbing, helicopter rotor warm-up & radar rotation
    oceanUniforms.uTime.value = elapsed;
    mainRotorPivot.rotation.y += dt * 11.5;
    tailRotorPivot.rotation.x += dt * 20.0;
    radarPivot.rotation.y += dt * 0.85;
    boatGroup.position.y = -0.05 + Math.sin(elapsed * 1.65) * 0.14;
    boatGroup.rotation.z = Math.sin(elapsed * 1.35) * 0.045;
    boatGroup.rotation.x = Math.cos(elapsed * 1.1) * 0.028;
    spawnChristmasDecor.update(elapsed, 0.55, 0, 2.5, 8);

    // Only redraw scoreboard canvas when integer second or player count changes (max 1x/sec — zero frame cost!)
    const secInt = Math.max(0, Math.ceil(secondsLeft));
    if (boardCtx && (secInt !== lastDrawnSec || playersReady !== lastDrawnPlayers)) {
      lastDrawnSec = secInt;
      lastDrawnPlayers = playersReady;
      latestSec = secInt;
      latestPlayersReady = playersReady;
      latestTotalPlayers = totalPlayers;
      redrawMainPanel();
    }
  };

  const dispose = (): void => {
    disposed = true;
    spawnChristmasDecor.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return {
    root,
    radius: ISLAND_RADIUS,
    jumpPads,
    surfaceHeight,
    clampInside,
    update,
    dispose,
  };
}
