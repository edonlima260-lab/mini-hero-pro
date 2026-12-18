import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getCharacterPBRBundle, isSharedCharacterPbrTexture } from './pbrTextures';
import {
  createHeroContactShadow,
  upgradeToGtaCharacterMaterial,
  type HeroMaterialSlot,
} from './unityHdrpRig';
import {
  bakeUnityHdrpCharacterMaps,
  resolveHeroArchetype,
  type HeroMaterialArchetype,
} from './unityCharacterBaker';
import { attachModularOutfitGear } from './modularGear';
import type { EmoteId, ModularOutfitConfig } from './types';

export const HERO_GLB_URLS = [
  '/models/heroes/coelha_cyber.glb?v=human2026',
  '/models/heroes/tita_mech.glb?v=human2026',
  '/models/heroes/sombra_urbana.glb?v=human2026',
  '/models/heroes/lobo_alfa.glb?v=human2026',
  '/models/heroes/android_chappie.glb?v=human2026',
  '/models/heroes/agente_toxico.glb?v=human2026',
  '/models/heroes/jenny_comandante.glb?v=human2026',
  '/models/heroes/jenny_estelar.glb?v=human2026',
  '/models/heroes/jenny_corsaria.glb?v=human2026',
  '/models/heroes/agente_terno.glb?v=human2026',
  '/models/heroes/swat_bope.glb?v=human2026',
  '/models/heroes/sniper_ghillie.glb?v=human2026',
  '/models/heroes/agente_urbana.glb?v=human2026',
  '/models/heroes/comandante_blindado.glb?v=human2026',
  '/models/heroes/piloto_combate.glb?v=human2026',
] as const;

const loader = new GLTFLoader();

// Decode embedded GLB textures directly from ArrayBuffer bytes (createImageBitmap + data-URI fallback).
// Eliminates `THREE.GLTFLoader: Couldn't load texture blob:...` failures under iframe / memory pressure.
function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunk));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = dataUrl;
  });
}

loader.register((parser) => ({
  name: 'MHP_SAFE_EMBEDDED_TEXTURE',
  loadTexture(textureIndex: number): Promise<THREE.Texture> | null {
    const json = parser.json;
    const textureDef = json.textures?.[textureIndex];
    if (!textureDef || textureDef.source === undefined) return null;
    const sourceDef = json.images?.[textureDef.source];
    if (!sourceDef || sourceDef.bufferView === undefined) return null;

    const mimeType = sourceDef.mimeType || 'image/png';
    return parser.getDependency('bufferView', sourceDef.bufferView).then(async (bufferView: ArrayBuffer) => {
      const bytes = new Uint8Array(bufferView);
      let imageSource: ImageBitmap | HTMLImageElement;
      if (typeof createImageBitmap === 'function') {
        try {
          imageSource = await createImageBitmap(new Blob([bytes], { type: mimeType }), {
            imageOrientation: 'none',
            premultiplyAlpha: 'none',
          });
        } catch {
          imageSource = await loadImageFromDataUrl(`data:${mimeType};base64,${bytesToBase64(bytes)}`);
        }
      } else {
        imageSource = await loadImageFromDataUrl(`data:${mimeType};base64,${bytesToBase64(bytes)}`);
      }

      const texture = new THREE.Texture(imageSource);
      texture.flipY = false;
      texture.name = textureDef.name || sourceDef.name || `glb_tex_${textureIndex}`;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      parser.associations.set(texture, { textures: textureIndex });
      return texture;
    });
  },
}));

const pendingCache = new Map<string, Promise<GLTF>>();
const resolvedCache = new Map<string, GLTF>();
const gltfToUrl = new WeakMap<GLTF, string>();
const activeRefCounts = new Map<string, number>();
const lastUsedAt = new Map<string, number>();

// Concurrency queue (max 4 simultaneous GLB loads) for brisk skin streaming in Lobby & Pre-Match without main-thread stalls
const MAX_CONCURRENT_GLB_LOADS = 4;
let activeGlbLoads = 0;
const glbLoadQueue: Array<() => void> = [];
// Shared cache of tinted material clones keyed by base material -> (slot+hex) so 50 bots share GPU programs & uniforms!
const sharedTintedMaterialCache = new WeakMap<THREE.Material, Map<string, THREE.Material>>();

function runNextQueuedGlb(): void {
  while (activeGlbLoads < MAX_CONCURRENT_GLB_LOADS && glbLoadQueue.length > 0) {
    const job = glbLoadQueue.shift();
    if (job) {
      activeGlbLoads++;
      job();
    }
  }
}

// Shared lightweight tactical medkit geometry/materials shown in the hero's hands while healing
let _medkitGeo: THREE.BoxGeometry | null = null;
let _medkitCrossGeoA: THREE.BoxGeometry | null = null;
let _medkitCrossGeoB: THREE.BoxGeometry | null = null;
let _medkitBodyMat: THREE.MeshStandardMaterial | null = null;
let _medkitCrossMat: THREE.MeshStandardMaterial | null = null;

function createHandMedkitProp(): THREE.Group {
  if (!_medkitGeo) {
    _medkitGeo = new THREE.BoxGeometry(0.18, 0.13, 0.08);
    _medkitCrossGeoA = new THREE.BoxGeometry(0.08, 0.025, 0.086);
    _medkitCrossGeoB = new THREE.BoxGeometry(0.025, 0.08, 0.086);
    _medkitBodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.12 });
    _medkitCrossMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.1,
    });
  }
  const g = new THREE.Group();
  g.name = 'glbHandMedkit';
  const box = new THREE.Mesh(_medkitGeo, _medkitBodyMat!);
  const c1 = new THREE.Mesh(_medkitCrossGeoA!, _medkitCrossMat!);
  const c2 = new THREE.Mesh(_medkitCrossGeoB!, _medkitCrossMat!);
  g.add(box, c1, c2);
  g.visible = false;
  return g;
}

function detectMaterialSlot(matName: string): HeroMaterialSlot | undefined {
  const n = (matName || '').toLowerCase();
  if (n.includes('accenthdr') || n.includes('emissive') || n.includes('glow') || n.includes('visor')) return 'emissive';
  if (n.includes('mat_eye') || n.includes('wolf3d_eye') || n.includes('cornea') || n.endsWith('_eye') || n === 'eye') return 'eye';
  if (
    n.includes('mat_leather') ||
    n.endsWith('_leather') ||
    n.includes('leather') ||
    n.includes('holster') ||
    n.includes('boot') ||
    n.includes('footwear')
  ) {
    return 'leather';
  }
  if (
    n.includes('mat_skin') ||
    n.endsWith('_skin') ||
    n.includes('wolf3d_skin') ||
    n.includes('wolf3d_head') ||
    n.includes('wolf3d_body') ||
    n.includes('skin') ||
    n.includes('face')
  ) {
    return 'skin';
  }
  if (n.includes('mat_armor') || n.endsWith('_armor') || n.includes('metal') || n.includes('helmet') || n.includes('kevlar')) {
    return 'armor';
  }
  if (n.includes('mat_hair') || n.endsWith('_hair') || n.includes('wolf3d_hair') || n.includes('hair')) return 'hair';
  if (n.includes('mat_cloth') || n.endsWith('_cloth') || n.includes('wolf3d_outfit') || n.includes('cloth') || n.includes('fabric')) {
    return 'cloth';
  }
  return undefined;
}

function enhanceCachedGlbMaterials(gltf: GLTF, url: string): void {
  const isCustomMod = url.startsWith('custom-glb://');
  const baseArchetype = resolveHeroArchetype(url);
  const baseIsArmored = baseArchetype === 'cyber_armor' || baseArchetype === 'mech_metal';
  let armorFallbackNormal: THREE.DataTexture | null = null;
  let clothFallbackNormal: THREE.DataTexture | null = null;
  let leatherFallbackNormal: THREE.DataTexture | null = null;
  let skinFallbackNormal: THREE.DataTexture | null = null;
  try {
    const pbr = getCharacterPBRBundle();
    armorFallbackNormal = pbr.armor.normalMap;
    clothFallbackNormal = pbr.cloth.normalMap;
    leatherFallbackNormal = pbr.leather.normalMap;
    skinFallbackNormal = pbr.skin.normalMap;
  } catch {
    armorFallbackNormal = null;
    clothFallbackNormal = null;
    leatherFallbackNormal = null;
    skinFallbackNormal = null;
  }

  const upgradeMat = (m: THREE.Material): THREE.Material => {
    if (!m || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return m;
    const std = m as THREE.MeshStandardMaterial;
    const slot = detectMaterialSlot(std.name);

    // HDR Emissive visors/goggles/trims bypass texture baking and stay pure un-tonemapped HDR
    if (slot === 'emissive') {
      const upgraded = upgradeToGtaCharacterMaterial(std, {
        isArmored: true,
        isOrganic: false,
        materialSlot: 'emissive',
      });
      std.dispose();
      return upgraded;
    }

    if (slot === 'eye') {
      const upgraded = upgradeToGtaCharacterMaterial(std, {
        isArmored: false,
        isOrganic: false,
        materialSlot: 'eye',
      });
      std.dispose();
      return upgraded;
    }

    let slotArchetype: HeroMaterialArchetype = baseArchetype;
    if (slot === 'skin') {
      slotArchetype = baseArchetype === 'wolf_fur' ? 'wolf_fur' : 'human_tactical';
    } else if (slot === 'armor') {
      slotArchetype = baseArchetype === 'mech_metal' ? 'mech_metal' : 'cyber_armor';
    } else if (slot === 'hair') {
      slotArchetype = 'wolf_fur';
    } else if (slot === 'leather') {
      slotArchetype = 'human_tactical';
    } else if (slot === 'cloth') {
      slotArchetype =
        baseArchetype === 'cyber_armor' || baseArchetype === 'mech_metal' ? 'human_scifi' : baseArchetype;
    }

    const slotIsArmored = slot ? slot === 'armor' : baseIsArmored;
    const slotIsOrganic = slot ? slot === 'skin' : !baseIsArmored;
    const oldSrcMap = std.map;
    const isMobileGpu =
      typeof window !== 'undefined' &&
      (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));
    // On mobile GPUs, skip heavy synchronous CPU 6-map baking (built-in GLBs already ship 512px PBR albedo + shared zero-cost normal maps) to prevent 300-500ms hero-load freezes and 5x VRAM spikes.
    const bakedMaps =
      !isCustomMod && !url.includes('/heroes/mhp_') && !isMobileGpu && oldSrcMap ? bakeUnityHdrpCharacterMaps(oldSrcMap, slotArchetype) : null;

    const fallbackNormal =
      slot === 'leather'
        ? leatherFallbackNormal
        : slot === 'skin'
          ? skinFallbackNormal
          : slotIsArmored
            ? armorFallbackNormal
            : clothFallbackNormal;

    const upgraded = upgradeToGtaCharacterMaterial(std, {
      isArmored: slotIsArmored,
      isOrganic: slotIsOrganic,
      materialSlot: slot,
      normalMap: fallbackNormal,
      bakedMaps,
    });
    if (bakedMaps && oldSrcMap && oldSrcMap !== upgraded.map) {
      oldSrcMap.dispose();
    }
    std.dispose();
    return upgraded;
  };

  gltf.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (mesh.geometry && mesh.geometry.attributes.uv && !mesh.geometry.attributes.uv2) {
      mesh.geometry.setAttribute('uv2', mesh.geometry.attributes.uv);
    }
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(upgradeMat);
    } else if (mesh.material) {
      mesh.material = upgradeMat(mesh.material);
    }
  });
}

export function registerExternalHeroGlb(url: string, gltf: GLTF): void {
  const prev = resolvedCache.get(url);
  if (prev && prev !== gltf) {
    disposeCachedGltfResources(prev);
  }
  try {
    enhanceCachedGlbMaterials(gltf, url);
  } catch (e) {
    console.warn('[MiniHeroPro] Custom GLB material enhance warning:', e);
  }
  gltfToUrl.set(gltf, url);
  resolvedCache.set(url, gltf);
  lastUsedAt.set(url, performance.now());
}

export function unregisterExternalHeroGlb(url: string): void {
  const gltf = resolvedCache.get(url);
  if (gltf) {
    disposeCachedGltfResources(gltf);
    resolvedCache.delete(url);
    lastUsedAt.delete(url);
    activeRefCounts.delete(url);
  }
}

export function preloadHeroGlb(url: string): Promise<GLTF> {
  const cached = resolvedCache.get(url);
  if (cached) {
    lastUsedAt.set(url, performance.now());
    return Promise.resolve(cached);
  }
  const inflight = pendingCache.get(url);
  if (inflight) return inflight;

  // Support restoring persisted user-imported .GLB mods from IndexedDB seamlessly
  if (url.startsWith('custom-glb://')) {
    const modId = url.slice('custom-glb://'.length);
    const p = import('./customGlbImporter').then(async ({ restoreCustomGlbMod }) => {
      const gltf = await restoreCustomGlbMod(modId);
      pendingCache.delete(url);
      if (!gltf) throw new Error(`Custom GLB mod não encontrado: ${modId}`);
      return gltf;
    });
    pendingCache.set(url, p);
    return p;
  }

  const p = new Promise<GLTF>((resolve, reject) => {
    glbLoadQueue.push(() => {
      loader.load(
        url,
        (gltf) => {
          try {
            enhanceCachedGlbMaterials(gltf, url);
          } catch (e) {
            console.warn('[MiniHeroPro] GLB material enhance warning:', e);
          }
          gltfToUrl.set(gltf, url);
          resolvedCache.set(url, gltf);
          lastUsedAt.set(url, performance.now());
          pendingCache.delete(url);
          activeGlbLoads = Math.max(0, activeGlbLoads - 1);
          runNextQueuedGlb();
          resolve(gltf);
        },
        undefined,
        (err) => {
          pendingCache.delete(url);
          activeGlbLoads = Math.max(0, activeGlbLoads - 1);
          runNextQueuedGlb();
          reject(err);
        },
      );
    });
    runNextQueuedGlb();
  });
  pendingCache.set(url, p);
  return p;
}

export function preloadAllHeroGlbs(extraUrls?: readonly string[]): void {
  const urls = extraUrls && extraUrls.length ? extraUrls : HERO_GLB_URLS;
  for (const u of urls) {
    if (u) {
      void preloadHeroGlb(u).catch(() => {
        /* fallback mesh stays visible if network fails */
      });
    }
  }
}

export function getCachedHeroGlb(url: string): GLTF | undefined {
  const hit = resolvedCache.get(url);
  if (hit) lastUsedAt.set(url, performance.now());
  return hit;
}

function disposeCachedGltfResources(gltf: GLTF): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTex = new Set<THREE.Texture>();

  gltf.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
      disposedGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m || disposedMats.has(m)) continue;
        disposedMats.add(m);
        const std = m as THREE.MeshPhysicalMaterial;
        const maps = [
          std.map,
          std.normalMap,
          std.roughnessMap,
          std.metalnessMap,
          std.emissiveMap,
          std.aoMap,
          std.alphaMap,
          std.sheenColorMap,
          std.clearcoatMap,
        ];
        for (const t of maps) {
          if (t && !disposedTex.has(t) && !isSharedCharacterPbrTexture(t)) {
            disposedTex.add(t);
            t.dispose();
          }
        }
        const tintedMap = sharedTintedMaterialCache.get(m);
        if (tintedMap) {
          for (const tm of tintedMap.values()) {
            tm.dispose();
          }
          tintedMap.clear();
          sharedTintedMaterialCache.delete(m);
        }
        m.dispose();
      }
    }
  });
}

export function getHeroGlbCacheStats(): { cachedCount: number; activeRefs: number } {
  let activeRefs = 0;
  for (const count of activeRefCounts.values()) activeRefs += count;
  return { cachedCount: resolvedCache.size, activeRefs };
}

/**
 * Safely evicts unreferenced GLB hero models from GPU VRAM (only when refCount === 0 and not protected).
 * If a hero is needed again later, preloadHeroGlb() reloads it seamlessly on demand.
 */
export function pruneUnusedHeroGlbs(
  protectedUrls: ReadonlySet<string>,
  maxIdleMs = 35_000,
  maxCached = 6,
): number {
  if (resolvedCache.size <= maxCached) return 0;
  const now = performance.now();
  const candidates: Array<{ url: string; usedAt: number }> = [];
  for (const url of resolvedCache.keys()) {
    if (protectedUrls.has(url)) continue;
    if ((activeRefCounts.get(url) ?? 0) > 0) continue;
    const usedAt = lastUsedAt.get(url) ?? 0;
    if (now - usedAt >= maxIdleMs) {
      candidates.push({ url, usedAt });
    }
  }
  candidates.sort((a, b) => a.usedAt - b.usedAt);
  let evicted = 0;
  for (const c of candidates) {
    if (resolvedCache.size <= maxCached) break;
    const gltf = resolvedCache.get(c.url);
    if (gltf) {
      disposeCachedGltfResources(gltf);
      resolvedCache.delete(c.url);
      lastUsedAt.delete(c.url);
      evicted++;
    }
  }
  return evicted;
}

export function disposeAllHeroGlbs(): number {
  let count = 0;
  for (const [url, gltf] of resolvedCache.entries()) {
    disposeCachedGltfResources(gltf);
    resolvedCache.delete(url);
    lastUsedAt.delete(url);
    activeRefCounts.delete(url);
    count++;
  }
  return count;
}

export interface GlbAnimUpdateState {
  dt: number;
  moving: boolean;
  phase?: number;
  speedRatio?: number;
  moveForward?: number;
  moveStrafe?: number;
  turnRate?: number;
  pivoting?: number;
  pivotDir?: number;
  landSquash?: number;
  air: boolean;
  freefall?: boolean;
  parachuting?: boolean;
  divingFast?: boolean;
  parachuteSteerX?: number;
  parachuteSteerZ?: number;
  parachuteOpenT?: number;
  landingRoll?: number;
  vy?: number;
  firing: boolean;
  reloading?: boolean;
  reloadProgress?: number;
  ads?: boolean;
  sprint?: boolean;
  healing: boolean;
  looting: boolean;
  hasWeapon: boolean;
  inVehicle?: boolean;
  crouched?: boolean;
  inLobby?: boolean;
  lobbyTime?: number;
  lobbyState?: 'entering' | 'idle' | 'hero_pose' | 'inspect' | 'squad_ready';
  lobbyStateTime?: number;
  emoteId?: EmoteId | null;
  emoteTime?: number;
}

export type CustomHeroStyleId =
  | 'nova_striker'
  | 'marcus_cyber'
  | 'wrench_shadow'
  | 'panico_ghostface'
  | 'codm_ghost'
  | 'codm_price'
  | 'codm_krueger'
  | 'codm_spectre';

export interface GlbAttachOptions {
  labelText?: string;
  labelSub?: string;
  accentHex?: string;
  verified?: boolean;
  customHeroStyle?: CustomHeroStyleId;
  tint?: { armorHex?: number; clothHex?: number; accentHex?: number };
  modularOutfit?: ModularOutfitConfig;
  castShadow?: boolean;
}

export interface GlbHeroController {
  root: THREE.Object3D;
  gunSocket: THREE.Group;
  update: (state: GlbAnimUpdateState) => void;
  dispose: () => void;
}

/**
 * Draws the Free Fire-style golden faceted Verified "V" shield badge onto any 2D Canvas
 * with an animated glossy diagonal reflection sweep (shimmerPhase in 0..1).
 */
export function drawFreeFireVShield(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  shimmerPhase = 0.25,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  const pts: [number, number][] = [
    [0, -radius],
    [radius * 0.92, -radius * 0.52],
    [radius * 0.72, radius * 0.62],
    [0, radius],
    [-radius * 0.72, radius * 0.62],
    [-radius * 0.92, -radius * 0.52],
  ];

  const traceShield = (scale = 1) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * scale, pts[0][1] * scale);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0] * scale, pts[i][1] * scale);
    }
    ctx.closePath();
  };

  // Realistic layered 3D beveled brushed-gold Verified "V" Shield
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = Math.max(8, radius * 0.48);
  ctx.shadowOffsetY = Math.max(2, radius * 0.08);

  const bg = ctx.createLinearGradient(-radius, -radius, radius, radius);
  bg.addColorStop(0, '#fff4bf');
  bg.addColorStop(0.28, '#eab308');
  bg.addColorStop(0.58, '#ca8a04');
  bg.addColorStop(0.82, '#facc15');
  bg.addColorStop(1, '#854d0e');
  traceShield(1);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Outer machined specular rim
  ctx.lineWidth = Math.max(1.8, radius * 0.09);
  const rimGrad = ctx.createLinearGradient(-radius, -radius, radius, radius);
  rimGrad.addColorStop(0, '#fffbeb');
  rimGrad.addColorStop(0.45, '#fcd34d');
  rimGrad.addColorStop(1, '#92400e');
  ctx.strokeStyle = rimGrad;
  ctx.stroke();

  // Recessed dark bronze bevel groove
  traceShield(0.84);
  ctx.fillStyle = 'rgba(58, 30, 4, 0.58)';
  ctx.fill();

  // Inner satin-gold crest face
  traceShield(0.76);
  const inner = ctx.createLinearGradient(0, -radius * 0.78, 0, radius * 0.78);
  inner.addColorStop(0, '#fef08a');
  inner.addColorStop(0.45, '#eab308');
  inner.addColorStop(1, '#a16207');
  ctx.fillStyle = inner;
  ctx.fill();

  // Crisp engraved shadow under "V"
  ctx.fillStyle = 'rgba(28, 12, 0, 0.62)';
  ctx.beginPath();
  ctx.moveTo(-radius * 0.42, -radius * 0.34 + radius * 0.08);
  ctx.lineTo(-radius * 0.14, -radius * 0.34 + radius * 0.08);
  ctx.lineTo(0, radius * 0.18 + radius * 0.08);
  ctx.lineTo(radius * 0.14, -radius * 0.34 + radius * 0.08);
  ctx.lineTo(radius * 0.42, -radius * 0.34 + radius * 0.08);
  ctx.lineTo(radius * 0.13, radius * 0.5 + radius * 0.08);
  ctx.lineTo(-radius * 0.13, radius * 0.5 + radius * 0.08);
  ctx.closePath();
  ctx.fill();

  // Razor-sharp silver-white metallic "V" emblem
  const vGrad = ctx.createLinearGradient(0, -radius * 0.4, 0, radius * 0.5);
  vGrad.addColorStop(0, '#ffffff');
  vGrad.addColorStop(0.65, '#f8fafc');
  vGrad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = vGrad;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.42, -radius * 0.37);
  ctx.lineTo(-radius * 0.14, -radius * 0.37);
  ctx.lineTo(0, radius * 0.16);
  ctx.lineTo(radius * 0.14, -radius * 0.37);
  ctx.lineTo(radius * 0.42, -radius * 0.37);
  ctx.lineTo(radius * 0.13, radius * 0.48);
  ctx.lineTo(-radius * 0.13, radius * 0.48);
  ctx.closePath();
  ctx.fill();

  // Subtle diagonal specular reflection sweep clipped inside shield
  traceShield(0.94);
  ctx.clip();
  const sweepX = -radius * 2.2 + ((shimmerPhase % 1) * radius * 4.4);
  const shineGrad = ctx.createLinearGradient(sweepX - radius * 0.55, -radius, sweepX + radius * 0.55, radius);
  shineGrad.addColorStop(0, 'rgba(255,255,255,0)');
  shineGrad.addColorStop(0.5, 'rgba(255,255,255,0.68)');
  shineGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shineGrad;
  ctx.beginPath();
  ctx.moveTo(sweepX - radius * 0.38, -radius * 1.2);
  ctx.lineTo(sweepX + radius * 0.12, -radius * 1.2);
  ctx.lineTo(sweepX - radius * 0.32, radius * 1.2);
  ctx.lineTo(sweepX - radius * 0.82, radius * 1.2);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

interface GlbTextPlateHandle {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  material: THREE.SpriteMaterial;
  redraw: (shimmerPhase: number) => void;
  verified: boolean;
}

function createGlbTextPlate(
  labelText: string,
  labelSub?: string,
  accentHex = '#38bdf8',
  verified = false,
): GlbTextPlateHandle | null {
  if (typeof document === 'undefined' || !labelText) return null;
  const isMobilePlate =
    typeof window !== 'undefined' &&
    (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));
  // Logical 1120x272 layout scaled to crisp 560x136 on mobile (840x204 desktop) to slash GPU upload bandwidth
  const W = 1120;
  const H = 272;
  const plateScale = isMobilePlate ? 0.5 : 0.75;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * plateScale);
  canvas.height = Math.round(H * plateScale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.anisotropy = 4;

  const cleanLabel = labelText.slice(0, 20);
  const tracePlatePath = (x: number, y: number, w: number, h: number, c: number) => {
    ctx.beginPath();
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w - c, y);
    ctx.lineTo(x + w, y + c);
    ctx.lineTo(x + w, y + h - c);
    ctx.lineTo(x + w - c, y + h);
    ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.lineTo(x, y + c);
    ctx.closePath();
  };

  const redraw = (shimmerPhase: number) => {
    ctx.setTransform(plateScale, 0, 0, plateScale, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();

    const px = 28;
    const py = 24;
    const pw = W - 56;
    const ph = H - 48;
    const cham = 24;

    // 1. Soft grounded outer shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = isMobilePlate ? 6 : 16;
    ctx.shadowOffsetY = isMobilePlate ? 4 : 8;
    tracePlatePath(px, py, pw, ph, cham);
    ctx.fillStyle = 'rgba(7, 11, 18, 0.92)';
    ctx.fill();
    ctx.restore();

    // 2. Clipped realistic brushed obsidian-steel + smoked glass backing
    ctx.save();
    tracePlatePath(px, py, pw, ph, cham);
    ctx.clip();

    const bodyGrad = ctx.createLinearGradient(px, py, px, py + ph);
    if (verified) {
      bodyGrad.addColorStop(0, 'rgba(22, 20, 18, 0.94)');
      bodyGrad.addColorStop(0.45, 'rgba(13, 15, 22, 0.92)');
      bodyGrad.addColorStop(1, 'rgba(8, 10, 15, 0.95)');
    } else {
      bodyGrad.addColorStop(0, 'rgba(15, 23, 36, 0.93)');
      bodyGrad.addColorStop(0.5, 'rgba(10, 15, 25, 0.91)');
      bodyGrad.addColorStop(1, 'rgba(6, 10, 18, 0.95)');
    }
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Subtle horizontal brushed-metal texture lines
    ctx.fillStyle = 'rgba(255, 255, 255, 0.024)';
    for (let yLine = py + 3; yLine < py + ph; yLine += 4) {
      ctx.fillRect(px, yLine, pw, 1);
    }

    // Subtle warm/cool radial core glow behind emblem & nick
    const auraGrad = ctx.createRadialGradient(W * 0.5, py + ph * 0.36, 20, W * 0.5, py + ph * 0.45, pw * 0.48);
    if (verified) {
      auraGrad.addColorStop(0, 'rgba(217, 165, 56, 0.16)');
      auraGrad.addColorStop(0.6, 'rgba(180, 118, 22, 0.05)');
      auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      auraGrad.addColorStop(0, 'rgba(56, 189, 248, 0.15)');
      auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = auraGrad;
    ctx.fillRect(px, py, pw, ph);

    // Smoked glass top-half specular sheen
    const glassSheen = ctx.createLinearGradient(px, py, px + pw * 0.16, py + ph * 0.56);
    glassSheen.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
    glassSheen.addColorStop(0.55, 'rgba(255, 255, 255, 0.03)');
    glassSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glassSheen;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + pw, py);
    ctx.lineTo(px + pw, py + ph * 0.36);
    ctx.lineTo(px, py + ph * 0.52);
    ctx.closePath();
    ctx.fill();

    // Subtle animated metallic light sweep across glass frame for Verified accounts
    if (verified) {
      const sweepX = px - 220 + ((shimmerPhase % 1) * (pw + 440));
      const plateGlint = ctx.createLinearGradient(sweepX - 95, py, sweepX + 95, py + ph);
      plateGlint.addColorStop(0, 'rgba(255, 248, 214, 0)');
      plateGlint.addColorStop(0.5, 'rgba(255, 244, 198, 0.08)');
      plateGlint.addColorStop(1, 'rgba(255, 248, 214, 0)');
      ctx.fillStyle = plateGlint;
      ctx.beginPath();
      ctx.moveTo(sweepX - 70, py);
      ctx.lineTo(sweepX + 40, py);
      ctx.lineTo(sweepX - 40, py + ph);
      ctx.lineTo(sweepX - 150, py + ph);
      ctx.closePath();
      ctx.fill();
    }

    // Bottom dark brushed footer band for subtitle separation
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fillRect(px, py + ph - 62, pw, 62);
    ctx.fillStyle = verified ? 'rgba(234, 179, 8, 0.24)' : 'rgba(148, 163, 184, 0.20)';
    ctx.fillRect(px + 34, py + ph - 62, pw - 68, 1.5);

    ctx.restore();

    // 3. Precision metallic outer bezel + delicate inner recessed rim
    const borderGrad = ctx.createLinearGradient(px, py, px + pw, py + ph);
    if (verified) {
      borderGrad.addColorStop(0, '#e6c26b');
      borderGrad.addColorStop(0.28, '#9e6d1c');
      borderGrad.addColorStop(0.52, '#fff0b8');
      borderGrad.addColorStop(0.76, '#b88324');
      borderGrad.addColorStop(1, '#7c5313');
    } else {
      borderGrad.addColorStop(0, '#cbd5e1');
      borderGrad.addColorStop(0.35, accentHex);
      borderGrad.addColorStop(0.7, '#64748b');
      borderGrad.addColorStop(1, '#334155');
    }
    tracePlatePath(px, py, pw, ph, cham);
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();

    tracePlatePath(px + 6, py + 6, pw - 12, ph - 12, cham - 4);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    // 4. Machined CNC Corner Brackets
    ctx.strokeStyle = verified ? '#fde68a' : '#e2e8f0';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'square';
    const bLen = 28;
    // Top-left & bottom-right highlights
    ctx.beginPath();
    ctx.moveTo(px + cham + bLen, py);
    ctx.lineTo(px + cham, py);
    ctx.lineTo(px, py + cham);
    ctx.lineTo(px, py + cham + bLen);
    ctx.moveTo(px + pw - cham - bLen, py + ph);
    ctx.lineTo(px + pw - cham, py + ph);
    ctx.lineTo(px + pw, py + ph - cham);
    ctx.lineTo(px + pw, py + ph - cham - bLen);
    ctx.stroke();

    // Top-left subtle tactical indicator bar
    const barGrad = ctx.createLinearGradient(px + 34, py + 20, px + 165, py + 20);
    barGrad.addColorStop(0, verified ? '#facc15' : accentHex);
    barGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = barGrad;
    ctx.fillRect(px + 34, py + 20, 130, 4);

    // 5. Crisp Top-Right Verification Tag
    ctx.font = '700 22px "Chakra Petch", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = verified ? '#f3d27a' : '#94a3b8';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 4;
    ctx.fillText(verified ? 'VERIFICADO OFICIAL' : 'OPERADOR TÁTICO', px + pw - 34, py + 15);
    ctx.shadowBlur = 0;

    // 6. Razor-Sharp Player Nickname + Metallic 3D Verified "V" Shield
    ctx.font = '800 68px "Chakra Petch", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const maxNickWidth = 760;
    const textWidth = Math.min(maxNickWidth, ctx.measureText(cleanLabel).width);
    const badgeRadius = 35;
    const badgeGap = verified ? badgeRadius * 2 + 24 : 0;
    const totalWidth = textWidth + badgeGap;
    const startX = (W - totalWidth) * 0.5;
    const nickCenterY = py + 106;

    if (verified) {
      drawFreeFireVShield(ctx, startX + badgeRadius, nickCenterY, badgeRadius, shimmerPhase);
    }

    // Crisp dark engraved drop shadow + bright platinum-white fill
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillText(cleanLabel, startX + badgeGap + 2, nickCenterY + 4, maxNickWidth);

    const nickGrad = ctx.createLinearGradient(0, nickCenterY - 34, 0, nickCenterY + 34);
    nickGrad.addColorStop(0, '#ffffff');
    nickGrad.addColorStop(0.65, '#f1f5f9');
    nickGrad.addColorStop(1, verified ? '#f5e1a4' : '#cbd5e1');
    ctx.fillStyle = nickGrad;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 10;
    ctx.fillText(cleanLabel, startX + badgeGap, nickCenterY, maxNickWidth);
    ctx.shadowBlur = 0;

    // 7. Crisp Hero Archetype Subtitle inside Footer Band
    if (labelSub) {
      ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = verified ? '#e6cc86' : '#cbd5e1';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 4;
      ctx.fillText(labelSub.slice(0, 40), W * 0.5, py + ph - 30);
    }
    ctx.restore();
    texture.needsUpdate = true;
  };

  redraw(0.25);

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.name = 'glbHeroTextPlate';
  sprite.position.set(0, 2.04, 0);
  sprite.scale.set(1.36, 0.33, 1);
  sprite.visible = false;
  return { sprite, texture, material, redraw, verified };
}

/**
 * Mounts custom sculpted 3D bone-attached outfits, headwear, backpacks, masks, and armor
 * for the 3 user-uploaded heroes (Nova Striker, Marcus Cyber, Wrench Shadow) so they match
 * their reference designs in 3D instead of rendering as plain tinted suits.
 */
function attachCustomHeroGear(
  style: CustomHeroStyleId,
  bones: {
    head?: THREE.Object3D;
    chest?: THREE.Object3D;
    spine?: THREE.Object3D;
    hips?: THREE.Object3D;
    leftUpperArm?: THREE.Object3D;
    rightUpperArm?: THREE.Object3D;
    leftForearm?: THREE.Object3D;
    rightForearm?: THREE.Object3D;
    leftFoot?: THREE.Object3D;
    rightFoot?: THREE.Object3D;
  },
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[],
  texs: THREE.Texture[],
  attachedObjects: THREE.Object3D[],
): void {
  const gTrack = <T extends THREE.BufferGeometry>(geo: T): T => {
    geos.push(geo);
    return geo;
  };
  const mTrack = <T extends THREE.Material>(mat: T): T => {
    mats.push(mat);
    return mat;
  };
  const mount = (parent: THREE.Object3D | undefined, obj: THREE.Object3D) => {
    if (!parent) return;
    parent.add(obj);
    attachedObjects.push(obj);
  };

  if (style === 'nova_striker') {
    const crimsonMat = mTrack(
      new THREE.MeshPhysicalMaterial({ color: 0xe11d48, emissive: 0x4c0519, emissiveIntensity: 0.25, roughness: 0.26, metalness: 0.62, clearcoat: 0.65 }),
    );
    const navySuitMat = mTrack(
      new THREE.MeshPhysicalMaterial({ color: 0x1e1b4b, roughness: 0.44, metalness: 0.25, sheen: 0.4 }),
    );
    const silverMat = mTrack(
      new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, roughness: 0.20, metalness: 0.88, clearcoat: 0.5 }),
    );

    // Sleek sculpted front-facing (-Z) Crimson/Silver kinetic chestplate & pauldrons
    if (bones.chest) {
      const chestGroup = new THREE.Group();
      const frontPlate = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.165, 0.142, 0.23, 20, 1, false, Math.PI * 0.68, Math.PI * 0.64)), crimsonMat);
      frontPlate.position.set(0, 0.02, -0.02);
      chestGroup.add(frontPlate);

      const backCore = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.155, 0.135, 0.24, 20, 1, false, -Math.PI * 0.30, Math.PI * 0.60)), navySuitMat);
      backCore.position.set(0, 0.02, 0.02);
      chestGroup.add(backCore);

      for (const sx of [-0.20, 0.20]) {
        const pauldron = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.088, 16, 12)), crimsonMat);
        pauldron.scale.set(1.02, 0.68, 1.08);
        pauldron.position.set(sx, 0.125, 0);
        chestGroup.add(pauldron);
      }
      mount(bones.chest, chestGroup);
    }

    // Contoured circular kinetic waist belt (no blocky boxes)
    if (bones.hips) {
      const belt = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.156, 0.158, 0.062, 24)), silverMat);
      belt.scale.set(1.0, 1.0, 0.80);
      belt.position.set(0, 0.06, 0);
      const buckle = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.036, 14, 12)), crimsonMat);
      buckle.scale.set(1.3, 0.85, 0.45);
      buckle.position.set(0, 0.06, -0.126);
      const g = new THREE.Group();
      g.add(belt, buckle);
      mount(bones.hips, g);
    }

    // Sleek bracer gauntlets on both forearms
    for (const fa of [bones.leftForearm, bones.rightForearm]) {
      if (!fa) continue;
      const cuff = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.054, 0.048, 0.15, 16)), silverMat);
      cuff.position.set(0, -0.11, 0);
      mount(fa, cuff);
    }
  } else if (style === 'marcus_cyber') {
    const bomberBlueMat = mTrack(
      new THREE.MeshStandardMaterial({ color: 0x3b6696, roughness: 0.62, metalness: 0.14 }),
    );
    const ribDarkMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.82, metalness: 0.05 }));
    const teeCharcoalMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.85, metalness: 0.04 }));
    const shirtHemMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xd6d3c9, roughness: 0.86, metalness: 0.02 }));
    const bagMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x20242b, roughness: 0.72, metalness: 0.12 }));
    const shadesMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.12, metalness: 0.9 }));
    const tanBootMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xb07c49, roughness: 0.72, metalness: 0.05 }));

    // DEDSEC Blue Baseball Cap + Dark Sunglasses
    if (bones.head) {
      const headGear = new THREE.Group();
      const capTexCanvas = document.createElement('canvas');
      capTexCanvas.width = 128;
      capTexCanvas.height = 64;
      const cctx = capTexCanvas.getContext('2d');
      if (cctx) {
        cctx.fillStyle = '#3b6696';
        cctx.fillRect(0, 0, 128, 64);
        cctx.fillStyle = '#dbeafe';
        cctx.font = '900 22px monospace';
        cctx.textAlign = 'center';
        cctx.textBaseline = 'middle';
        cctx.fillText('DEDSEC', 64, 34);
      }
      const capTex = new THREE.CanvasTexture(capTexCanvas);
      capTex.colorSpace = THREE.SRGBColorSpace;
      texs.push(capTex);
      const capPatchMat = mTrack(new THREE.MeshStandardMaterial({ map: capTex, roughness: 0.75 }));

      const dome = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.132, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)), bomberBlueMat);
      dome.position.set(0, 0.12, 0);
      const brim = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.18, 0.018, 0.13)), bomberBlueMat);
      brim.position.set(0, 0.135, 0.135);
      brim.rotation.x = 0.08;
      const patch = new THREE.Mesh(gTrack(new THREE.PlaneGeometry(0.12, 0.05)), capPatchMat);
      patch.position.set(0, 0.185, 0.124);

      // Dark Sunglasses across eyes
      const lensL = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.068, 0.042, 0.025)), shadesMat);
      lensL.position.set(-0.045, 0.075, 0.118);
      const lensR = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.068, 0.042, 0.025)), shadesMat);
      lensR.position.set(0.045, 0.075, 0.118);
      const bridge = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.036, 0.012, 0.02)), shadesMat);
      bridge.position.set(0, 0.085, 0.12);

      headGear.add(dome, brim, patch, lensL, lensR, bridge);
      mount(bones.head, headGear);
    }

    // Steel-Blue Contoured Bomber Jacket, Dark Graphic Tee, Diagonal Sling Strap w/ Pins & Rear Messenger Bag
    if (bones.chest) {
      const torsoGear = new THREE.Group();
      // Contoured open bomber jacket shell wrapping anatomically around chest
      const jacketShell = new THREE.Mesh(
        gTrack(new THREE.CylinderGeometry(0.185, 0.165, 0.34, 16, 1, false, Math.PI * 0.12, Math.PI * 1.76)),
        bomberBlueMat,
      );
      jacketShell.scale.set(1.06, 1.0, 0.78);
      jacketShell.position.set(0, -0.02, -0.005);
      const collar = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.11, 0.125, 0.06, 14)), ribDarkMat);
      collar.position.set(0, 0.165, 0);
      const teeCenter = new THREE.Mesh(
        gTrack(new THREE.CylinderGeometry(0.165, 0.15, 0.33, 12, 1, false, -Math.PI * 0.18, Math.PI * 0.36)),
        teeCharcoalMat,
      );
      teeCenter.scale.set(1.02, 1.0, 0.78);
      teeCenter.position.set(0, -0.02, 0.005);

      // Diagonal sling strap across chest with 3 colorful hacker pins
      const strap = new THREE.Mesh(gTrack(new THREE.TorusGeometry(0.175, 0.018, 8, 22)), bagMat);
      strap.position.set(0.01, 0.0, 0.0);
      strap.scale.set(1.06, 1.24, 0.80);
      strap.rotation.z = -0.64;

      const pinColors = [0xf59e0b, 0xef4444, 0x38bdf8];
      for (let i = 0; i < 3; i++) {
        const pMat = mTrack(new THREE.MeshBasicMaterial({ color: pinColors[i] }));
        const pin = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.016, 0.016, 0.01, 10)), pMat);
        pin.rotation.x = Math.PI / 2;
        pin.position.set(-0.04 + i * 0.045, 0.07 - i * 0.035, 0.148);
        torsoGear.add(pin);
      }

      // Contoured matte black DEDSEC messenger bag with stickers
      const bag = new THREE.Mesh(gTrack(new THREE.CapsuleGeometry(0.075, 0.20, 6, 12)), bagMat);
      bag.rotation.z = Math.PI / 2 - 0.22;
      bag.scale.set(1.2, 1.0, 0.65);
      bag.position.set(0.03, -0.05, -0.175);
      const bagPin1 = new THREE.Mesh(
        gTrack(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 10)),
        mTrack(new THREE.MeshBasicMaterial({ color: 0xfacc15 })),
      );
      bagPin1.rotation.x = Math.PI / 2;
      bagPin1.position.set(-0.04, -0.09, -0.225);
      const bagPin2 = new THREE.Mesh(
        gTrack(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 10)),
        mTrack(new THREE.MeshBasicMaterial({ color: 0xf43f5e })),
      );
      bagPin2.rotation.x = Math.PI / 2;
      bagPin2.position.set(0.02, -0.08, -0.225);

      torsoGear.add(jacketShell, collar, teeCenter, strap, bag, bagPin1, bagPin2);
      mount(bones.chest, torsoGear);
    }

    // Contoured off-white shirt hem peeking beneath bomber jacket waist
    if (bones.hips) {
      const hem = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.168, 0.176, 0.065, 16)), shirtHemMat);
      hem.scale.set(1.04, 1.0, 0.76);
      hem.position.set(0, 0.08, 0);
      mount(bones.hips, hem);
    }

    // Blue bomber sleeves on upper arms
    for (const ua of [bones.leftUpperArm, bones.rightUpperArm]) {
      if (!ua) continue;
      const sleeve = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.068, 0.062, 0.24, 12)), bomberBlueMat);
      sleeve.position.set(0, -0.11, 0);
      mount(ua, sleeve);
    }

    // Contoured high-top sneakers
    for (const ft of [bones.leftFoot, bones.rightFoot]) {
      if (!ft) continue;
      const shoe = new THREE.Mesh(gTrack(new THREE.CapsuleGeometry(0.052, 0.13, 6, 10)), tanBootMat);
      shoe.rotation.x = Math.PI / 2;
      shoe.scale.set(1.06, 1.0, 0.92);
      shoe.position.set(0, -0.02, 0.04);
      mount(ft, shoe);
    }
  } else if (style === 'wrench_shadow') {
    const hoodMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x3f434a, roughness: 0.85, metalness: 0.05 }));
    const leatherMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.52, metalness: 0.28 }));
    const studMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.92 }));
    const redBandMat = mTrack(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55, metalness: 0.15 }));

    // Charcoal Hood + Matte Black Studded LED Mask ("# #" glowing eyes)
    if (bones.head) {
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = 160;
      maskCanvas.height = 128;
      const mctx = maskCanvas.getContext('2d');
      if (mctx) {
        mctx.fillStyle = '#09090b';
        mctx.fillRect(0, 0, 160, 128);
        // LED "# #" eyes
        mctx.fillStyle = '#f8fafc';
        mctx.shadowColor = '#38bdf8';
        mctx.shadowBlur = 10;
        mctx.font = '900 44px monospace';
        mctx.textAlign = 'center';
        mctx.textBaseline = 'middle';
        mctx.fillText('#', 48, 44);
        mctx.fillText('#', 112, 44);
        mctx.shadowBlur = 0;
        // Metal mouth spikes
        mctx.fillStyle = '#cbd5e1';
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 6; c++) {
            mctx.beginPath();
            mctx.arc(38 + c * 17, 80 + r * 15, 3.2, 0, Math.PI * 2);
            mctx.fill();
          }
        }
      }
      const maskTex = new THREE.CanvasTexture(maskCanvas);
      maskTex.colorSpace = THREE.SRGBColorSpace;
      texs.push(maskTex);
      const maskFaceMat = mTrack(
        new THREE.MeshStandardMaterial({ map: maskTex, emissive: 0x38bdf8, emissiveMap: maskTex, emissiveIntensity: 0.45, roughness: 0.35 }),
      );

      const headGear = new THREE.Group();
      const hood = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.158, 16, 12)), hoodMat);
      hood.position.set(0, 0.105, -0.018);
      hood.scale.set(1.06, 1.15, 1.12);
      const maskShell = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.115, 14, 10)), leatherMat);
      maskShell.scale.set(0.95, 1.04, 0.55);
      maskShell.position.set(0, 0.075, 0.105);
      const maskFace = new THREE.Mesh(gTrack(new THREE.PlaneGeometry(0.185, 0.165)), maskFaceMat);
      maskFace.position.set(0, 0.075, 0.166);

      headGear.add(hood, maskShell, maskFace);
      mount(bones.head, headGear);
    }

    // Contoured Studded Punk Leather Vest + Silver Shoulder Spikes + Red/Black Anarchy Smiley Back Patch
    if (bones.chest) {
      const backCanvas = document.createElement('canvas');
      backCanvas.width = 160;
      backCanvas.height = 160;
      const bctx = backCanvas.getContext('2d');
      if (bctx) {
        bctx.fillStyle = '#dc2626';
        bctx.fillRect(0, 0, 160, 82);
        bctx.fillStyle = '#18181b';
        bctx.fillRect(0, 82, 160, 78);
        bctx.strokeStyle = '#ffffff';
        bctx.lineWidth = 6;
        bctx.beginPath();
        bctx.arc(80, 82, 42, 0, Math.PI * 2);
        bctx.stroke();
        // X X eyes + stitched punk smile
        bctx.font = '900 28px sans-serif';
        bctx.fillStyle = '#ffffff';
        bctx.textAlign = 'center';
        bctx.fillText('X   X', 80, 74);
        bctx.beginPath();
        bctx.arc(80, 86, 22, 0.2, Math.PI - 0.2);
        bctx.stroke();
      }
      const backTex = new THREE.CanvasTexture(backCanvas);
      backTex.colorSpace = THREE.SRGBColorSpace;
      texs.push(backTex);
      const backPatchMat = mTrack(new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.72 }));

      const vestGroup = new THREE.Group();
      const vestShell = new THREE.Mesh(
        gTrack(new THREE.CylinderGeometry(0.182, 0.162, 0.35, 16, 1, false, Math.PI * 0.10, Math.PI * 1.80)),
        leatherMat,
      );
      vestShell.scale.set(1.06, 1.0, 0.78);
      vestShell.position.set(0, -0.02, -0.005);
      const backPatch = new THREE.Mesh(gTrack(new THREE.PlaneGeometry(0.21, 0.21)), backPatchMat);
      backPatch.position.set(0, 0.0, -0.148);
      backPatch.rotation.y = Math.PI;
      vestGroup.add(vestShell);

      // Silver Punk Shoulder Spikes
      const spikeGeo = gTrack(new THREE.ConeGeometry(0.018, 0.052, 6));
      for (const sx of [-0.2, 0.2]) {
        for (let z = -0.06; z <= 0.06; z += 0.04) {
          const sp = new THREE.Mesh(spikeGeo, studMat);
          sp.position.set(sx, 0.165, z);
          sp.rotation.z = sx > 0 ? -0.35 : 0.35;
          vestGroup.add(sp);
        }
      }

      vestGroup.add(backPatch);
      mount(bones.chest, vestGroup);
    }

    // Red Studded Wristbands on both forearms
    for (const fa of [bones.leftForearm, bones.rightForearm]) {
      if (!fa) continue;
      const cuff = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.048, 0.048, 0.055, 10)), redBandMat);
      cuff.position.set(0, -0.17, 0);
      mount(fa, cuff);
    }
  } else if (style === 'panico_ghostface') {
    // =========================================================================
    // PÂNICO (GHOSTFACE REALISTA) — Máscara Esculpida + Capuz + Capa Esfarrapada Animada
    // Convention: native MHP rig faces -Z (front), back is +Z
    // =========================================================================
    const clothPbr = getCharacterPBRBundle().cloth;
    const reaperClothMat = mTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0x0b0c10,
        normalMap: clothPbr.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.90,
        metalness: 0.04,
        sheen: 0.42,
        sheenColor: new THREE.Color(0x1f2430),
        sheenRoughness: 0.78,
        side: THREE.DoubleSide,
      }),
    );
    const reaperInnerMat = mTrack(
      new THREE.MeshStandardMaterial({
        color: 0x06070a,
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    const leatherMat = mTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0x121318,
        roughness: 0.44,
        metalness: 0.14,
        clearcoat: 0.18,
      }),
    );
    const bladeSteelMat = mTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0xdbe3ee,
        roughness: 0.14,
        metalness: 0.96,
        clearcoat: 0.55,
      }),
    );

    // 1. High-resolution sculpted Porcelain Ghostface Mask Texture (256x320)
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = 256;
    maskCanvas.height = 320;
    const mctx = maskCanvas.getContext('2d');
    if (mctx) {
      mctx.clearRect(0, 0, 256, 320);
      // Elongated ghostly pale porcelain base silhouette
      const baseGrad = mctx.createRadialGradient(128, 124, 18, 128, 155, 145);
      baseGrad.addColorStop(0, '#fcfbf7');
      baseGrad.addColorStop(0.58, '#ebe8df');
      baseGrad.addColorStop(0.88, '#c5c0b5');
      baseGrad.addColorStop(1, '#7c7870');
      mctx.fillStyle = baseGrad;
      mctx.beginPath();
      mctx.moveTo(128, 12);
      mctx.bezierCurveTo(212, 14, 230, 88, 214, 162);
      mctx.bezierCurveTo(202, 224, 178, 298, 128, 308);
      mctx.bezierCurveTo(78, 298, 54, 224, 42, 162);
      mctx.bezierCurveTo(26, 88, 44, 14, 128, 12);
      mctx.closePath();
      mctx.fill();

      // Sculpted hollow cheekbone & brow shadow contours
      mctx.fillStyle = 'rgba(28, 30, 36, 0.22)';
      mctx.beginPath();
      mctx.ellipse(68, 178, 22, 42, 0.28, 0, Math.PI * 2);
      mctx.ellipse(188, 178, 22, 42, -0.28, 0, Math.PI * 2);
      mctx.fill();

      // Subtle forehead tension creases
      mctx.strokeStyle = 'rgba(65, 62, 58, 0.25)';
      mctx.lineWidth = 3;
      mctx.beginPath();
      mctx.moveTo(84, 58);
      mctx.quadraticCurveTo(128, 46, 172, 58);
      mctx.stroke();

      // Iconic slanted downturned hollow black teardrop eyes
      mctx.fillStyle = '#050608';
      // Left eye void
      mctx.beginPath();
      mctx.moveTo(64, 118);
      mctx.bezierCurveTo(72, 86, 108, 92, 112, 126);
      mctx.bezierCurveTo(106, 146, 72, 156, 62, 140);
      mctx.closePath();
      mctx.fill();
      // Right eye void
      mctx.beginPath();
      mctx.moveTo(192, 118);
      mctx.bezierCurveTo(184, 86, 148, 92, 144, 126);
      mctx.bezierCurveTo(150, 146, 184, 156, 194, 140);
      mctx.closePath();
      mctx.fill();

      // Deep dark eye-rim shading
      mctx.strokeStyle = 'rgba(20, 22, 26, 0.45)';
      mctx.lineWidth = 4;
      mctx.stroke();

      // Hollow elongated triangular nasal slits
      mctx.fillStyle = '#07080b';
      mctx.beginPath();
      mctx.moveTo(126, 142);
      mctx.lineTo(114, 172);
      mctx.lineTo(124, 170);
      mctx.closePath();
      mctx.fill();
      mctx.beginPath();
      mctx.moveTo(130, 142);
      mctx.lineTo(142, 172);
      mctx.lineTo(132, 170);
      mctx.closePath();
      mctx.fill();

      // Iconic elongated screaming hollow black mouth ("Scream" contour)
      mctx.fillStyle = '#040507';
      mctx.beginPath();
      mctx.moveTo(128, 182);
      mctx.bezierCurveTo(154, 182, 162, 212, 152, 250);
      mctx.bezierCurveTo(145, 280, 138, 294, 128, 294);
      mctx.bezierCurveTo(118, 294, 111, 280, 104, 250);
      mctx.bezierCurveTo(94, 212, 102, 182, 128, 182);
      mctx.closePath();
      mctx.fill();

      // Slight glossy highlight on nose ridge & cheekbones
      mctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      mctx.beginPath();
      mctx.ellipse(128, 124, 7, 18, 0, 0, Math.PI * 2);
      mctx.ellipse(90, 156, 12, 6, -0.25, 0, Math.PI * 2);
      mctx.ellipse(166, 156, 12, 6, 0.25, 0, Math.PI * 2);
      mctx.fill();
    }
    const maskTex = new THREE.CanvasTexture(maskCanvas);
    maskTex.colorSpace = THREE.SRGBColorSpace;
    texs.push(maskTex);
    const ghostMaskMat = mTrack(
      new THREE.MeshPhysicalMaterial({
        map: maskTex,
        transparent: true,
        alphaTest: 0.15,
        roughness: 0.34,
        metalness: 0.04,
        clearcoat: 0.42,
        clearcoatRoughness: 0.28,
        side: THREE.DoubleSide,
      }),
    );

    if (bones.head) {
      const headGroup = new THREE.Group();
      // Deep black shrouded hood framing the sculpted white Ghostface mask (character faces -Z!)
      const cowlOuter = new THREE.Mesh(
        gTrack(new THREE.SphereGeometry(0.168, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.78)),
        reaperClothMat,
      );
      cowlOuter.scale.set(1.04, 1.18, 1.20);
      cowlOuter.position.set(0, 0.095, 0.025);

      // Draped hood brow overhang & side cheeks framing the white mask
      const browArch = new THREE.Mesh(
        gTrack(new THREE.TorusGeometry(0.125, 0.036, 10, 20, Math.PI * 1.32)),
        reaperClothMat,
      );
      browArch.position.set(0, 0.075, -0.095);
      browArch.rotation.z = -Math.PI * 0.16;
      browArch.scale.set(1.0, 1.32, 0.95);

      // Black under-balaclava backing behind the mask
      const underMask = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.116, 14, 12)), reaperInnerMat);
      underMask.scale.set(0.96, 1.12, 0.98);
      underMask.position.set(0, 0.078, -0.015);

      // Sculpted curved 3D Ghostface mask shell facing -Z
      const maskGeo = gTrack(new THREE.SphereGeometry(0.118, 18, 16, Math.PI * 0.16, Math.PI * 0.68, Math.PI * 0.14, Math.PI * 0.76));
      maskGeo.scale(0.92, 1.34, 0.76);
      const maskMesh = new THREE.Mesh(maskGeo, ghostMaskMat);
      // Rotate sphere front (which is +Z at phi=PI/2) to face -Z!
      maskMesh.rotation.y = Math.PI;
      maskMesh.position.set(0, 0.062, -0.042);

      // Draped black neck shroud descending from hood into shoulders
      const neckShroud = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.125, 0.185, 0.17, 16, 1, true)), reaperClothMat);
      neckShroud.position.set(0, -0.045, 0.01);

      headGroup.add(cowlOuter, browArch, underMask, maskMesh, neckShroud);
      mount(bones.head, headGroup);
    }

    // 2. Draped Black Reaper Robe Torso + Multi-Panel Flowing Tattered Cape (animated via gearSwayNodes!)
    if (bones.chest) {
      const torsoGroup = new THREE.Group();
      // Draped robe shoulders & mantle
      const robeBody = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.195, 0.215, 0.38, 18)), reaperClothMat);
      robeBody.scale.set(1.08, 1.0, 0.84);
      robeBody.position.set(0, -0.03, 0.0);
      const shoulderMantle = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.165, 0.265, 0.16, 18, 1, true)), reaperClothMat);
      shoulderMantle.scale.set(1.12, 1.0, 0.86);
      shoulderMantle.position.set(0, 0.10, 0.01);
      torsoGroup.add(robeBody, shoulderMantle);

      // Articulated 3-segment Flowing Tattered Black Cape on back (+Z)!
      const capeTexCanvas = document.createElement('canvas');
      capeTexCanvas.width = 128;
      capeTexCanvas.height = 192;
      const cctx = capeTexCanvas.getContext('2d');
      if (cctx) {
        cctx.fillStyle = '#0a0b0f';
        cctx.fillRect(0, 0, 128, 192);
        // Subtle draped vertical cloth folds
        for (let fx = 0; fx < 128; fx += 8) {
          const foldShade = Math.sin(fx * 0.22) * 10 + 14;
          cctx.fillStyle = `rgb(${foldShade}, ${foldShade + 1}, ${foldShade + 4})`;
          cctx.fillRect(fx, 0, 4, 192);
        }
        // Shredded / jagged Ghostface reaper hem at bottom of cape
        cctx.globalCompositeOperation = 'destination-out';
        cctx.beginPath();
        cctx.moveTo(0, 192);
        for (let sx = 0; sx <= 128; sx += 16) {
          const tipY = 148 + ((sx * 19) % 34);
          cctx.lineTo(sx, tipY);
          cctx.lineTo(sx + 8, 192);
        }
        cctx.lineTo(128, 192);
        cctx.closePath();
        cctx.fill();
        cctx.globalCompositeOperation = 'source-over';
      }
      const capeTex = new THREE.CanvasTexture(capeTexCanvas);
      capeTex.colorSpace = THREE.SRGBColorSpace;
      texs.push(capeTex);
      const tatteredCapeMat = mTrack(
        new THREE.MeshPhysicalMaterial({
          map: capeTex,
          normalMap: clothPbr.normalMap,
          normalScale: new THREE.Vector2(0.75, 0.75),
          transparent: true,
          alphaTest: 0.35,
          roughness: 0.88,
          metalness: 0.04,
          sheen: 0.38,
          sheenColor: new THREE.Color(0x272d3b),
          side: THREE.DoubleSide,
        }),
      );

      // Upper cape pivot attached behind shoulders (+Z)
      const capeUpper = new THREE.Group();
      capeUpper.name = 'cape_panico_upper';
      capeUpper.position.set(0, 0.145, 0.135);
      capeUpper.rotation.x = 0.10;
      const upperPanel = new THREE.Mesh(gTrack(new THREE.PlaneGeometry(0.46, 0.42, 4, 3)), reaperClothMat);
      upperPanel.position.set(0, -0.21, 0.02);
      capeUpper.add(upperPanel);

      // Mid cape segment chained to upper cape for multi-joint flowing cloth motion
      const capeMid = new THREE.Group();
      capeMid.name = 'cape_panico_mid';
      capeMid.position.set(0, -0.40, 0.02);
      capeMid.rotation.x = 0.06;
      const midPanel = new THREE.Mesh(gTrack(new THREE.PlaneGeometry(0.54, 0.40, 4, 3)), reaperClothMat);
      midPanel.position.set(0, -0.20, 0.01);
      capeMid.add(midPanel);
      capeUpper.add(capeMid);

      // Lower tattered hem segment chained to mid cape
      const capeLower = new THREE.Group();
      capeLower.name = 'cape_panico_lower';
      capeLower.position.set(0, -0.38, 0.01);
      capeLower.rotation.x = 0.05;
      const lowerPanel = new THREE.Mesh(gTrack(new THREE.PlaneGeometry(0.62, 0.44, 4, 3)), tatteredCapeMat);
      lowerPanel.position.set(0, -0.22, 0.005);
      capeLower.add(lowerPanel);
      capeMid.add(capeLower);

      torsoGroup.add(capeUpper);
      mount(bones.chest, torsoGroup);
    }

    // 3. Reaper Waist Sash, Draped Robe Skirt & Hunting Knife Sheath on Hip
    if (bones.hips) {
      const hipGroup = new THREE.Group();
      const sash = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.185, 0.215, 0.12, 18)), leatherMat);
      sash.scale.set(1.06, 1.0, 0.84);
      sash.position.set(0, 0.04, 0);
      const skirtDrape = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.205, 0.255, 0.34, 18, 1, true)), reaperClothMat);
      skirtDrape.scale.set(1.05, 1.0, 0.86);
      skirtDrape.position.set(0, -0.16, 0);

      // Buck-120 style hunting knife holstered on right hip
      const knifeGroup = new THREE.Group();
      knifeGroup.position.set(0.195, -0.02, -0.04);
      knifeGroup.rotation.set(0.28, 0.15, -0.18);
      const sheath = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.018, 0.012, 0.17, 8)), leatherMat);
      sheath.position.set(0, -0.09, 0);
      const hilt = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.015, 0.014, 0.09, 8)), leatherMat);
      hilt.position.set(0, 0.045, 0);
      const guard = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.052, 0.012, 0.022)), bladeSteelMat);
      guard.position.set(0, 0.0, 0);
      const pommel = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.017, 0.016, 0.022, 8)), bladeSteelMat);
      pommel.position.set(0, 0.095, 0);
      knifeGroup.add(sheath, hilt, guard, pommel);

      hipGroup.add(sash, skirtDrape, knifeGroup);
      mount(bones.hips, hipGroup);
    }

    // 4. Draped Long Reaper Sleeves on forearms
    for (const fa of [bones.leftForearm, bones.rightForearm]) {
      if (!fa) continue;
      const sleeveCuff = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.058, 0.088, 0.20, 12, 1, true)), reaperClothMat);
      sleeveCuff.position.set(0, -0.10, 0);
      mount(fa, sleeveCuff);
    }
  } else if (style === 'codm_ghost') {
    // =========================================================================
    // GHOST — JAWBONE (CALL OF DUTY MOBILE TASK FORCE 141)
    // Sculpted White Skull Jawbone Balaclava + Dark Sunglasses + Headset + Black Poncho Cape + Plate Carrier
    // =========================================================================
    const clothPbr = getCharacterPBRBundle().cloth;
    const matteBlkMat = mTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0x11141a,
        normalMap: clothPbr.normalMap,
        roughness: 0.84,
        metalness: 0.08,
        sheen: 0.26,
        side: THREE.DoubleSide,
      }),
    );
    const vestMat = mTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0x1c212b,
        normalMap: clothPbr.normalMap,
        roughness: 0.68,
        metalness: 0.22,
      }),
    );
    const shadesMat = mTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0x05070c,
        roughness: 0.08,
        metalness: 0.92,
        clearcoat: 0.9,
      }),
    );
    const headsetMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x2c3340, roughness: 0.45, metalness: 0.52 }));

    // High-detail CODM Ghost Skull Jawbone Mask Texture (256x256)
    const skullCanvas = document.createElement('canvas');
    skullCanvas.width = 256;
    skullCanvas.height = 256;
    const sctx = skullCanvas.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#0f1217';
      sctx.fillRect(0, 0, 256, 256);
      // Weathered bone-white sculpted skull mask over black balaclava
      const boneGrad = sctx.createRadialGradient(128, 120, 14, 128, 132, 108);
      boneGrad.addColorStop(0, '#f8f5ec');
      boneGrad.addColorStop(0.65, '#dcd6c6');
      boneGrad.addColorStop(1, '#8c8679');
      sctx.fillStyle = boneGrad;
      // Upper skull cheekbones & brow plate
      sctx.beginPath();
      sctx.moveTo(58, 72);
      sctx.quadraticCurveTo(128, 42, 198, 72);
      sctx.lineTo(206, 142);
      sctx.lineTo(176, 178);
      sctx.lineTo(164, 224);
      sctx.lineTo(92, 224);
      sctx.lineTo(80, 178);
      sctx.lineTo(50, 142);
      sctx.closePath();
      sctx.fill();
      // Deep black eye sockets
      sctx.fillStyle = '#07090d';
      sctx.beginPath();
      sctx.ellipse(90, 106, 24, 18, -0.14, 0, Math.PI * 2);
      sctx.ellipse(166, 106, 24, 18, 0.14, 0, Math.PI * 2);
      sctx.fill();
      // Nasal bone cavity
      sctx.beginPath();
      sctx.moveTo(128, 118);
      sctx.lineTo(113, 152);
      sctx.lineTo(143, 152);
      sctx.closePath();
      sctx.fill();
      // Jawbone clenched skull teeth
      sctx.fillStyle = '#11141a';
      sctx.fillRect(88, 168, 80, 34);
      sctx.fillStyle = '#f2ede0';
      for (let ti = 0; ti < 7; ti++) {
        sctx.fillRect(91 + ti * 11, 170, 8, 13);
        sctx.fillRect(91 + ti * 11, 186, 8, 13);
      }
      // Combat cracks & weathered scuff lines
      sctx.strokeStyle = 'rgba(20, 20, 22, 0.55)';
      sctx.lineWidth = 2.5;
      sctx.beginPath();
      sctx.moveTo(154, 62);
      sctx.lineTo(146, 88);
      sctx.lineTo(158, 102);
      sctx.stroke();
    }
    const skullTex = new THREE.CanvasTexture(skullCanvas);
    skullTex.colorSpace = THREE.SRGBColorSpace;
    texs.push(skullTex);
    const skullMaskMat = mTrack(
      new THREE.MeshPhysicalMaterial({
        map: skullTex,
        roughness: 0.48,
        metalness: 0.08,
        clearcoat: 0.18,
      }),
    );

    if (bones.head) {
      const hg = new THREE.Group();
      const balaclava = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.132, 16, 14)), matteBlkMat);
      balaclava.scale.set(1.02, 1.10, 1.06);
      balaclava.position.set(0, 0.085, 0.0);

      // Sculpted Ghost Skull Jawbone faceplate facing -Z
      const skullGeo = gTrack(new THREE.SphereGeometry(0.124, 16, 14, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.16, Math.PI * 0.72));
      const skullPlate = new THREE.Mesh(skullGeo, skullMaskMat);
      skullPlate.rotation.y = Math.PI;
      skullPlate.scale.set(0.98, 1.12, 0.88);
      skullPlate.position.set(0, 0.075, -0.025);

      // Dark tactical ballistic sunglasses (-Z)
      const lensL = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.056, 0.032, 0.018)), shadesMat);
      lensL.position.set(-0.040, 0.095, -0.126);
      const lensR = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.056, 0.032, 0.018)), shadesMat);
      lensR.position.set(0.040, 0.095, -0.126);
      const bridge = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.032, 0.010, 0.016)), shadesMat);
      bridge.position.set(0, 0.101, -0.128);

      // ComTac Tactical Headset + Mic
      const band = new THREE.Mesh(gTrack(new THREE.TorusGeometry(0.138, 0.012, 8, 20, Math.PI)), headsetMat);
      band.position.set(0, 0.105, 0.0);
      const earL = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.038, 0.038, 0.028, 12)), headsetMat);
      earL.rotation.z = Math.PI / 2;
      earL.position.set(-0.136, 0.085, 0.0);
      const earR = earL.clone();
      earR.position.set(0.136, 0.085, 0.0);
      hg.add(balaclava, skullPlate, lensL, lensR, bridge, band, earL, earR);
      mount(bones.head, hg);
    }

    if (bones.chest) {
      const cg = new THREE.Group();
      // Draped tactical shoulder poncho + heavy plate carrier + 3 mag pouches
      const carrier = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.188, 0.172, 0.34, 18)), vestMat);
      carrier.scale.set(1.06, 1.0, 0.84);
      carrier.position.set(0, -0.01, 0);
      const shoulderPoncho = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.165, 0.255, 0.17, 16, 1, true)), matteBlkMat);
      shoulderPoncho.scale.set(1.12, 1.0, 0.86);
      shoulderPoncho.position.set(0, 0.11, 0.01);
      for (const mx of [-0.068, 0, 0.068]) {
        const magPouch = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.052, 0.11, 0.042)), matteBlkMat);
        magPouch.position.set(mx, -0.06, -0.155);
        cg.add(magPouch);
      }
      // Flowing Ghost Jawbone Tactical Back Cape (+Z)
      const capeUpper = new THREE.Group();
      capeUpper.name = 'cape_ghost_upper';
      capeUpper.position.set(0, 0.135, 0.138);
      capeUpper.rotation.x = 0.08;
      const upperMesh = new THREE.Mesh(gTrack(new THREE.PlaneGeometry(0.44, 0.42, 3, 2)), matteBlkMat);
      upperMesh.position.set(0, -0.21, 0.015);
      capeUpper.add(upperMesh);
      const capeLower = new THREE.Group();
      capeLower.name = 'cape_ghost_lower';
      capeLower.position.set(0, -0.40, 0.015);
      capeLower.rotation.x = 0.06;
      const lowerMesh = new THREE.Mesh(gTrack(new THREE.PlaneGeometry(0.50, 0.38, 3, 2)), matteBlkMat);
      lowerMesh.position.set(0, -0.19, 0.01);
      capeLower.add(lowerMesh);
      capeUpper.add(capeLower);

      cg.add(carrier, shoulderPoncho, capeUpper);
      mount(bones.chest, cg);
    }
  } else if (style === 'codm_price') {
    // =========================================================================
    // CAPITÃO PRICE — TASK FORCE 141 (CODM)
    // Iconic Olive Boonie Hat + Comms Headset + Heavy TF141 Plate Carrier & Pouches
    // =========================================================================
    const clothPbr = getCharacterPBRBundle().cloth;
    const oliveMat = mTrack(
      new THREE.MeshPhysicalMaterial({ color: 0x3f4c35, normalMap: clothPbr.normalMap, roughness: 0.82, metalness: 0.06, side: THREE.DoubleSide }),
    );
    const tanRigMat = mTrack(
      new THREE.MeshPhysicalMaterial({ color: 0x6f6148, normalMap: clothPbr.normalMap, roughness: 0.74, metalness: 0.12 }),
    );
    const darkMetalMat = mTrack(new THREE.MeshStandardMaterial({ color: 0x242a34, roughness: 0.42, metalness: 0.65 }));

    if (bones.head) {
      const hg = new THREE.Group();
      // Classic floppy TF141 Olive Boonie Hat
      const crown = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.118, 0.132, 0.105, 16)), oliveMat);
      crown.position.set(0, 0.165, 0.0);
      const bandLoop = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.134, 0.134, 0.024, 16)), tanRigMat);
      bandLoop.position.set(0, 0.130, 0.0);
      const brim = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.215, 0.228, 0.016, 20)), oliveMat);
      brim.position.set(0, 0.118, -0.006);
      brim.rotation.x = 0.06;
      // Comms Headset under boonie
      const earL = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.036, 0.036, 0.026, 12)), darkMetalMat);
      earL.rotation.z = Math.PI / 2;
      earL.position.set(-0.132, 0.075, 0.0);
      const earR = earL.clone();
      earR.position.set(0.132, 0.075, 0.0);
      hg.add(crown, bandLoop, brim, earL, earR);
      mount(bones.head, hg);
    }

    if (bones.chest) {
      const cg = new THREE.Group();
      const plate = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.192, 0.175, 0.35, 18)), tanRigMat);
      plate.scale.set(1.06, 1.0, 0.85);
      plate.position.set(0, -0.01, 0);
      for (const mx of [-0.072, 0, 0.072]) {
        const pouch = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.054, 0.115, 0.044)), oliveMat);
        pouch.position.set(mx, -0.055, -0.158);
        cg.add(pouch);
      }
      const radio = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.058, 0.13, 0.038)), darkMetalMat);
      radio.position.set(-0.12, 0.03, 0.155);
      const antenna = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.005, 0.007, 0.28, 6)), darkMetalMat);
      antenna.position.set(-0.135, 0.21, 0.155);
      cg.add(plate, radio, antenna);
      mount(bones.chest, cg);
    }
  } else if (style === 'codm_krueger') {
    // =========================================================================
    // KRUEGER — CEIFADOR (CODM)
    // Iconic Draped Frogman Sniper Veil Hood + Helmet + Ballistic Goggles + Heavy Rig
    // =========================================================================
    const clothPbr = getCharacterPBRBundle().cloth;
    const veilMat = mTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0x353b31,
        normalMap: clothPbr.normalMap,
        roughness: 0.88,
        metalness: 0.05,
        sheen: 0.32,
        side: THREE.DoubleSide,
      }),
    );
    const rigMat = mTrack(new THREE.MeshPhysicalMaterial({ color: 0x1e2320, normalMap: clothPbr.normalMap, roughness: 0.72, metalness: 0.18 }));
    const goggleLensMat = mTrack(new THREE.MeshPhysicalMaterial({ color: 0x0a1018, roughness: 0.08, metalness: 0.90, clearcoat: 0.9 }));

    if (bones.head) {
      const hg = new THREE.Group();
      // Draped sniper mesh veil hanging over helmet & face (-Z)
      const veilDome = new THREE.Mesh(gTrack(new THREE.SphereGeometry(0.162, 16, 14)), veilMat);
      veilDome.scale.set(1.06, 1.14, 1.15);
      veilDome.position.set(0, 0.10, 0.01);
      const veilFront = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.142, 0.168, 0.21, 16, 1, true)), veilMat);
      veilFront.position.set(0, 0.02, -0.012);
      // Helmet goggles resting on brow (-Z)
      const goggleL = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.062, 0.042, 0.030)), goggleLensMat);
      goggleL.position.set(-0.044, 0.132, -0.142);
      const goggleR = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.062, 0.042, 0.030)), goggleLensMat);
      goggleR.position.set(0.044, 0.132, -0.142);
      hg.add(veilDome, veilFront, goggleL, goggleR);
      mount(bones.head, hg);
    }

    if (bones.chest) {
      const cg = new THREE.Group();
      const rig = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.194, 0.178, 0.36, 18)), rigMat);
      rig.scale.set(1.07, 1.0, 0.86);
      rig.position.set(0, -0.01, 0);
      const veilCape = new THREE.Group();
      veilCape.name = 'cape_krueger_veil';
      veilCape.position.set(0, 0.14, 0.12);
      const veilBack = new THREE.Mesh(gTrack(new THREE.PlaneGeometry(0.38, 0.34, 3, 2)), veilMat);
      veilBack.position.set(0, -0.17, 0.02);
      veilCape.add(veilBack);
      cg.add(rig, veilCape);
      mount(bones.chest, cg);
    }
  } else if (style === 'codm_spectre') {
    // =========================================================================
    // SPECTRE — T-3 MÍTICO (CODM CYBER ASSASSIN)
    // Angular Carbon-Titanium Cyber Helmet + Glowing Visor + Pauldrons + Illuminated Katana
    // =========================================================================
    const carbonMat = mTrack(
      new THREE.MeshPhysicalMaterial({ color: 0x141822, roughness: 0.24, metalness: 0.78, clearcoat: 0.75 }),
    );
    const chromeTrimMat = mTrack(
      new THREE.MeshPhysicalMaterial({ color: 0x94a3b8, roughness: 0.18, metalness: 0.94, clearcoat: 0.6 }),
    );
    const visorGlowMat = mTrack(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xf43f5e,
        emissiveIntensity: 2.4,
        roughness: 0.12,
        metalness: 0.4,
      }),
    );
    const cyberCyanMat = mTrack(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 2.1,
        roughness: 0.15,
        metalness: 0.35,
      }),
    );

    if (bones.head) {
      const hg = new THREE.Group();
      const helm = new THREE.Mesh(gTrack(new THREE.OctahedronGeometry(0.148, 2)), carbonMat);
      helm.scale.set(0.96, 1.08, 1.14);
      helm.position.set(0, 0.095, 0.0);
      // Glowing crimson cyber V-visor facing -Z
      const visorL = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.088, 0.022, 0.022)), visorGlowMat);
      visorL.position.set(-0.042, 0.098, -0.142);
      visorL.rotation.z = -0.22;
      const visorR = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.088, 0.022, 0.022)), visorGlowMat);
      visorR.position.set(0.042, 0.098, -0.142);
      visorR.rotation.z = 0.22;
      // Twin aero-fins on sides of helmet
      const finL = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.016, 0.085, 0.14)), chromeTrimMat);
      finL.position.set(-0.138, 0.14, 0.03);
      finL.rotation.x = -0.35;
      const finR = finL.clone();
      finR.position.set(0.138, 0.14, 0.03);
      hg.add(helm, visorL, visorR, finL, finR);
      mount(bones.head, hg);
    }

    if (bones.chest) {
      const cg = new THREE.Group();
      const exoChest = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.188, 0.162, 0.34, 16)), carbonMat);
      exoChest.scale.set(1.06, 1.0, 0.84);
      exoChest.position.set(0, -0.01, 0);
      const coreStrip = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.09, 0.024, 0.024)), cyberCyanMat);
      coreStrip.position.set(0, 0.05, -0.155);
      for (const sx of [-0.215, 0.215]) {
        const pauldron = new THREE.Mesh(gTrack(new THREE.OctahedronGeometry(0.085, 1)), carbonMat);
        pauldron.scale.set(1.05, 0.65, 1.15);
        pauldron.position.set(sx, 0.135, 0);
        const trim = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.09, 0.014, 0.085)), visorGlowMat);
        trim.position.set(sx, 0.155, 0);
        cg.add(pauldron, trim);
      }
      // Illuminated Cyber Katana & Scabbard mounted diagonally on back (+Z)
      const katanaGroup = new THREE.Group();
      katanaGroup.position.set(0.02, 0.04, 0.165);
      katanaGroup.rotation.z = -0.58;
      const scabbard = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.034, 0.68, 0.024)), carbonMat);
      const neonEdge = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.010, 0.66, 0.028)), cyberCyanMat);
      neonEdge.position.x = 0.014;
      const handle = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.015, 0.014, 0.20, 8)), chromeTrimMat);
      handle.position.y = 0.44;
      katanaGroup.add(scabbard, neonEdge, handle);
      cg.add(exoChest, coreStrip, katanaGroup);
      mount(bones.chest, cg);
    }
  }
}

type BaseAnimKey = 'Idle' | 'Run' | 'Jump' | 'Heal';

// Zero-allocation scratch vectors & quaternions for 2-Bone Analytical Arm IK (60-120 FPS mobile-safe)
const _ikDown = new THREE.Vector3(0, -1, 0);
const _ikD = new THREE.Vector3();
const _ikU = new THREE.Vector3();
const _ikBend = new THREE.Vector3();
const _ikElbow = new THREE.Vector3();
const _ikDir1 = new THREE.Vector3();
const _ikDir2 = new THREE.Vector3();
const _ikDir2Local = new THREE.Vector3();
const _ikQUpper = new THREE.Quaternion();
const _ikQUpperInv = new THREE.Quaternion();
const _ikQFore = new THREE.Quaternion();
const _ikQHandRest = new THREE.Quaternion();
const _ikTargetR = new THREE.Vector3();
const _ikTargetL = new THREE.Vector3();
const _ikPoleR = new THREE.Vector3();
const _ikPoleL = new THREE.Vector3();
const _ikGripLocal = new THREE.Vector3(0, -0.112, 0.142);
const _ikGuardLocal = new THREE.Vector3(0, -0.055, -0.285);
// Wrist-offset weapon targets for external GLB/FBX rigs (Mixamo/RPM/Blender/Sketchfab) so the palm & curled fingers wrap pistol grip & forward handguard/foregrip with ZERO magazine clipping
const _extGripLocal = new THREE.Vector3(0.012, -0.116, 0.198);
const _extGuardLocal = new THREE.Vector3(-0.012, -0.072, -0.312);

// Zero-allocation scratch math for universal world-space arm IK & 1:1 metric hand tracking (external/custom GLBs)
const _extInvHost = new THREE.Matrix4();
const _extShPos = new THREE.Vector3();
const _extElPos = new THREE.Vector3();
const _extHaPos = new THREE.Vector3();
const _extTargetHost = new THREE.Vector3();
const _extPoleHost = new THREE.Vector3();
const _extDesiredElbow = new THREE.Vector3();
const _extCurDir = new THREE.Vector3();
const _extDesDir = new THREE.Vector3();
const _extWorldDelta = new THREE.Quaternion();
const _extParentWorldQ = new THREE.Quaternion();
const _extParentWorldQInv = new THREE.Quaternion();
const _extBoneWorldQ = new THREE.Quaternion();
const _extHostWorldQ = new THREE.Quaternion();
const _extHostWorldQInv = new THREE.Quaternion();
const _extGripOffset = new THREE.Vector3();
const _extHandInHost = new THREE.Vector3();
const _extGunTargetQ = new THREE.Quaternion();
const _extGunEuler = new THREE.Euler();
const _extD = new THREE.Vector3();
const _extU = new THREE.Vector3();
const _extBend = new THREE.Vector3();
const _extHostDeltaEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _extHostDeltaQ = new THREE.Quaternion();
const _extBonePosA = new THREE.Vector3();
const _extBonePosB = new THREE.Vector3();
const _extWristChildPos = new THREE.Vector3();
const _extWristTargetWorld = new THREE.Vector3();
const _extFingerTargetWorld = new THREE.Vector3();
const _extFingerChildPos = new THREE.Vector3();

interface ExternalFingerBone {
  bone: THREE.Bone;
  childBone: THREE.Bone | null;
  restQ: THREE.Quaternion;
  isThumb: boolean;
  depth: number;
}

/**
 * Axis-agnostic wrist alignment and inward finger curling for external GLB/FBX rigs.
 * Uses world-space direction vectors toward the weapon contact point so fingers ALWAYS curl
 * smoothly inward around the grip/handguard on Mixamo/Blender/RPM/VRM/Unreal without splaying or bloating hands.
 */
function applyExternalHandGripPose(
  hostGroup: THREE.Object3D,
  handBone: THREE.Object3D | undefined,
  fingers: ExternalFingerBone[],
  aimPointInHost: THREE.Vector3,
  curlAmount: number,
  gripCenterInHost: THREE.Vector3,
): void {
  if (!handBone || !handBone.parent) return;

  hostGroup.updateWorldMatrix(true, false);

  // 1. Gently align wrist forward axis toward the weapon contact axis (receiver / barrel)
  const refChild = fingers.find((f) => !f.isThumb && f.depth === 1)?.bone ?? fingers[0]?.bone;
  if (refChild) {
    handBone.parent.updateWorldMatrix(true, false);
    handBone.updateWorldMatrix(false, false);
    refChild.updateWorldMatrix(false, false);

    handBone.getWorldPosition(_extBonePosA);
    refChild.getWorldPosition(_extWristChildPos);
    _extCurDir.subVectors(_extWristChildPos, _extBonePosA);
    const curLen = _extCurDir.length();

    _extWristTargetWorld.copy(aimPointInHost).applyMatrix4(hostGroup.matrixWorld);
    _extDesDir.subVectors(_extWristTargetWorld, _extBonePosA);
    const desLen = _extDesDir.length();

    if (curLen > 0.004 && desLen > 0.01) {
      _extCurDir.divideScalar(curLen);
      _extDesDir.divideScalar(desLen);
      if (_extCurDir.dot(_extDesDir) > -0.92) {
        _extWorldDelta.setFromUnitVectors(_extCurDir, _extDesDir);
        handBone.parent.getWorldQuaternion(_extParentWorldQ);
        _extParentWorldQInv.copy(_extParentWorldQ).invert();
        handBone.getWorldQuaternion(_extBoneWorldQ);
        _extBoneWorldQ.premultiply(_extWorldDelta).premultiply(_extParentWorldQInv);
        handBone.quaternion.slerp(_extBoneWorldQ, 0.58);
        handBone.updateWorldMatrix(false, false);
      }
    }
  }

  // 2. Axis-agnostic inward curl: steer each phalanx gently toward the weapon grip center in world space
  if (fingers.length === 0 || curlAmount <= 0.01) return;
  _extFingerTargetWorld.copy(gripCenterInHost).applyMatrix4(hostGroup.matrixWorld);

  for (let i = 0; i < fingers.length; i++) {
    const f = fingers[i];
    if (!f.childBone || !f.bone.parent) continue;
    f.bone.parent.updateWorldMatrix(false, false);
    f.bone.updateWorldMatrix(false, false);
    f.childBone.updateWorldMatrix(false, false);

    f.bone.getWorldPosition(_extBonePosA);
    f.childBone.getWorldPosition(_extFingerChildPos);
    _extCurDir.subVectors(_extFingerChildPos, _extBonePosA);
    const curLen = _extCurDir.length();

    _extDesDir.subVectors(_extFingerTargetWorld, _extBonePosA);
    const desLen = _extDesDir.length();

    if (curLen > 0.002 && desLen > 0.005) {
      _extCurDir.divideScalar(curLen);
      _extDesDir.divideScalar(desLen);
      if (_extCurDir.dot(_extDesDir) > -0.88) {
        _extWorldDelta.setFromUnitVectors(_extCurDir, _extDesDir);
        f.bone.parent.getWorldQuaternion(_extParentWorldQ);
        _extParentWorldQInv.copy(_extParentWorldQ).invert();
        f.bone.getWorldQuaternion(_extBoneWorldQ);
        _extBoneWorldQ.premultiply(_extWorldDelta).premultiply(_extParentWorldQInv);
        const w = (f.isThumb ? 0.34 : f.depth === 1 ? 0.36 : 0.48) * curlAmount;
        f.bone.quaternion.slerp(_extBoneWorldQ, Math.min(0.62, w));
        f.bone.updateWorldMatrix(false, false);
      }
    }
  }
}

/**
 * Applies an Euler rotation (rx, ry, rz) defined in metric hostGroup space (+X right, +Y up, -Z forward)
 * onto ANY external bone regardless of Mixamo/Blender/VRM/Unreal/Unity/Biped local bone axes or scaling.
 * Must be called after restoring the bone's rest quaternion when no clip drives that bone.
 */
function applyHostSpaceBoneDelta(
  hostGroup: THREE.Object3D,
  bone: THREE.Object3D | undefined,
  rx: number,
  ry: number,
  rz: number,
  weight = 1,
): void {
  if (!bone || !bone.parent || weight <= 0.001) return;
  if (Math.abs(rx) < 1e-4 && Math.abs(ry) < 1e-4 && Math.abs(rz) < 1e-4) return;

  hostGroup.getWorldQuaternion(_extHostWorldQ);
  _extHostWorldQInv.copy(_extHostWorldQ).invert();
  _extHostDeltaEuler.set(rx, ry, rz, 'YXZ');
  _extHostDeltaQ.setFromEuler(_extHostDeltaEuler);
  _extWorldDelta.copy(_extHostWorldQ).multiply(_extHostDeltaQ).multiply(_extHostWorldQInv);

  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_extParentWorldQ);
  _extParentWorldQInv.copy(_extParentWorldQ).invert();
  bone.updateWorldMatrix(true, false);
  bone.getWorldQuaternion(_extBoneWorldQ);
  _extBoneWorldQ.premultiply(_extWorldDelta).premultiply(_extParentWorldQInv);

  if (weight >= 0.999) {
    bone.quaternion.copy(_extBoneWorldQ);
  } else {
    bone.quaternion.slerp(_extBoneWorldQ, weight);
  }
  // Update only this bone's world matrix (avoids traversing 30+ child finger bones on every call)
  bone.updateWorldMatrix(false, false);
}

/**
 * Axis-agnostic world-space 2-Bone Arm IK for external GLB/FBX rigs (Mixamo, Blender, Sketchfab, RPM, Unity, Unreal).
 * Works regardless of centimeter/meter scale, Z-up export, or bone local rest axes!
 */
function solveExternalArmWorldIK(
  hostGroup: THREE.Object3D,
  upperArm: THREE.Object3D | undefined,
  forearm: THREE.Object3D | undefined,
  hand: THREE.Object3D | undefined,
  targetInHost: THREE.Vector3,
  poleInHost: THREE.Vector3,
  weight: number,
): boolean {
  if (!upperArm || !forearm || !hand || weight <= 0.001) return false;
  if (!upperArm.parent || !forearm.parent) return false;

  hostGroup.updateWorldMatrix(true, false);
  _extInvHost.copy(hostGroup.matrixWorld).invert();
  hostGroup.getWorldQuaternion(_extHostWorldQ);
  _extHostWorldQInv.copy(_extHostWorldQ).invert();

  // Targeted ancestor-chain updates only (avoids full-character traversal including 30+ finger bones)
  upperArm.updateWorldMatrix(true, false);
  forearm.updateWorldMatrix(true, false);
  hand.updateWorldMatrix(true, false);

  upperArm.getWorldPosition(_extShPos).applyMatrix4(_extInvHost);
  forearm.getWorldPosition(_extElPos).applyMatrix4(_extInvHost);
  hand.getWorldPosition(_extHaPos).applyMatrix4(_extInvHost);

  const L1 = _extShPos.distanceTo(_extElPos);
  const L2 = _extElPos.distanceTo(_extHaPos);
  // Sanity-check anatomical arm segment lengths in metric hostGroup space
  if (L1 < 0.07 || L1 > 0.72 || L2 < 0.07 || L2 > 0.72) return false;

  _extD.subVectors(targetInHost, _extShPos);
  const rawDist = _extD.length();
  if (rawDist < 0.01) return false;

  const minReach = Math.abs(L1 - L2) + 0.025;
  const maxReach = L1 + L2 - 0.01;
  const dist = Math.max(minReach, Math.min(maxReach, rawDist));

  _extU.copy(_extD).divideScalar(rawDist);

  const cosA = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  const poleDot = poleInHost.dot(_extU);
  _extBend.copy(poleInHost).addScaledVector(_extU, -poleDot);
  if (_extBend.lengthSq() < 1e-5) {
    _extBend.set(0, -1, 0.25).addScaledVector(_extU, -_extU.y);
  }
  _extBend.normalize();

  _extDesiredElbow
    .copy(_extShPos)
    .addScaledVector(_extU, L1 * cosA)
    .addScaledVector(_extBend, L1 * sinA);

  // Rotate upperArm in world space so (shoulder -> elbow) aligns with desired elbow direction
  _extCurDir.subVectors(_extElPos, _extShPos).normalize().applyQuaternion(_extHostWorldQ);
  _extDesDir.subVectors(_extDesiredElbow, _extShPos).normalize().applyQuaternion(_extHostWorldQ);
  _extWorldDelta.setFromUnitVectors(_extCurDir, _extDesDir);

  upperArm.parent.getWorldQuaternion(_extParentWorldQ);
  _extParentWorldQInv.copy(_extParentWorldQ).invert();
  upperArm.getWorldQuaternion(_extBoneWorldQ);
  _extBoneWorldQ.premultiply(_extWorldDelta).premultiply(_extParentWorldQInv);
  if (weight >= 0.999) {
    upperArm.quaternion.copy(_extBoneWorldQ);
  } else {
    upperArm.quaternion.slerp(_extBoneWorldQ, weight);
  }
  upperArm.updateWorldMatrix(false, false);
  forearm.updateWorldMatrix(true, false);
  hand.updateWorldMatrix(true, false);

  // Re-measure live elbow & hand after upperArm moved, then align (elbow -> hand) to targetInHost
  forearm.getWorldPosition(_extElPos).applyMatrix4(_extInvHost);
  hand.getWorldPosition(_extHaPos).applyMatrix4(_extInvHost);
  _extCurDir.subVectors(_extHaPos, _extElPos);
  if (_extCurDir.lengthSq() < 1e-6) return true;
  _extCurDir.normalize().applyQuaternion(_extHostWorldQ);

  _extDesDir.subVectors(targetInHost, _extElPos);
  if (_extDesDir.lengthSq() < 1e-6) return true;
  _extDesDir.normalize().applyQuaternion(_extHostWorldQ);

  _extWorldDelta.setFromUnitVectors(_extCurDir, _extDesDir);
  forearm.parent.getWorldQuaternion(_extParentWorldQ);
  _extParentWorldQInv.copy(_extParentWorldQ).invert();
  forearm.getWorldQuaternion(_extBoneWorldQ);
  _extBoneWorldQ.premultiply(_extWorldDelta).premultiply(_extParentWorldQInv);
  if (weight >= 0.999) {
    forearm.quaternion.copy(_extBoneWorldQ);
  } else {
    forearm.quaternion.slerp(_extBoneWorldQ, weight);
  }
  forearm.updateWorldMatrix(false, false);
  hand.updateWorldMatrix(true, false);
  return true;
}

function solveTwoBoneArmIK(
  upperArm: THREE.Object3D | undefined,
  forearm: THREE.Object3D | undefined,
  hand: THREE.Object3D | undefined,
  targetInChest: THREE.Vector3,
  poleInChest: THREE.Vector3,
  weight: number,
): void {
  if (!upperArm || !forearm || !hand || weight <= 0.001) return;

  const L1 = forearm.position.length() || 0.28;
  const L2 = hand.position.length() || 0.26;

  _ikD.subVectors(targetInChest, upperArm.position);
  const rawDist = _ikD.length();
  if (rawDist < 0.001) return;

  const minReach = Math.abs(L1 - L2) + 0.02;
  const maxReach = L1 + L2 - 0.006;
  const dist = Math.max(minReach, Math.min(maxReach, rawDist));

  _ikU.copy(_ikD).divideScalar(rawDist);

  // Law of cosines for exact elbow hinge angle
  const cosA = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  // Project pole hint orthogonal to shoulder->target axis so elbows always bend naturally outward/down
  const poleDot = poleInChest.dot(_ikU);
  _ikBend.copy(poleInChest).addScaledVector(_ikU, -poleDot);
  if (_ikBend.lengthSq() < 1e-5) {
    _ikBend.set(0, -1, 0.2).addScaledVector(_ikU, -_ikU.y);
  }
  _ikBend.normalize();

  // Exact elbow position in Chest local space
  _ikElbow
    .copy(upperArm.position)
    .addScaledVector(_ikU, L1 * cosA)
    .addScaledVector(_ikBend, L1 * sinA);

  // Upper arm direction (Shoulder -> Elbow)
  _ikDir1.subVectors(_ikElbow, upperArm.position).normalize();
  // Forearm direction (Elbow -> Target Wrist)
  _ikDir2.subVectors(targetInChest, _ikElbow).normalize();

  _ikQUpper.setFromUnitVectors(_ikDown, _ikDir1);
  _ikQUpperInv.copy(_ikQUpper).invert();
  _ikDir2Local.copy(_ikDir2).applyQuaternion(_ikQUpperInv).normalize();
  _ikQFore.setFromUnitVectors(_ikDown, _ikDir2Local);

  if (weight >= 0.999) {
    upperArm.quaternion.copy(_ikQUpper);
    forearm.quaternion.copy(_ikQFore);
    hand.quaternion.copy(_ikQHandRest);
  } else {
    upperArm.quaternion.slerp(_ikQUpper, weight);
    forearm.quaternion.slerp(_ikQFore, weight);
    hand.quaternion.slerp(_ikQHandRest, weight);
  }
}

export function attachGlbHeroController(
  gltf: GLTF,
  hostGroup: THREE.Group,
  gunGroup: THREE.Group,
  proceduralPartsToHide: THREE.Object3D[],
  options?: GlbAttachOptions,
): GlbHeroController {
  const assetUrl = gltfToUrl.get(gltf);
  if (assetUrl) {
    activeRefCounts.set(assetUrl, (activeRefCounts.get(assetUrl) ?? 0) + 1);
    lastUsedAt.set(assetUrl, performance.now());
  }

  const cloned = skeletonClone(gltf.scene) as THREE.Group;
  cloned.name = 'glbHeroRoot';

  const clonedTintMaterials: THREE.Material[] = [];
  const customGearGeos: THREE.BufferGeometry[] = [];
  const customGearMats: THREE.Material[] = [];
  const customGearTexs: THREE.Texture[] = [];
  const customGearObjects: THREE.Object3D[] = [];
  const tint = options?.tint;
  const customStyle = options?.customHeroStyle;
  const allowCastShadow = options?.castShadow !== false;
  const applyTintToMat = (mat: THREE.Material): THREE.Material => {
    if (!tint || !(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) return mat;
    const std = mat as THREE.MeshStandardMaterial;
    const slot = detectMaterialSlot(std.name);

    // Never strip or distort photorealistic human skin, 3D glossy eyes, or sculpted hair!
    if (slot === 'skin' || slot === 'eye' || slot === 'hair' || slot === 'leather') {
      return mat;
    }

    let targetHex: number | undefined;
    if (slot === 'emissive' && tint.accentHex !== undefined) targetHex = tint.accentHex;
    else if (slot === 'armor' && tint.armorHex !== undefined) targetHex = tint.armorHex;
    else if ((slot === 'cloth' || !slot) && tint.clothHex !== undefined) targetHex = tint.clothHex;
    if (targetHex === undefined) return mat;

    // Reuse cached tinted GPU material across all bots sharing the same hero skin (cuts state changes & VRAM!)
    let bucket = sharedTintedMaterialCache.get(std);
    if (!bucket) {
      bucket = new Map<string, THREE.Material>();
      sharedTintedMaterialCache.set(std, bucket);
    }
    const cacheKey = `${slot ?? 'cloth'}_${targetHex}`;
    const existing = bucket.get(cacheKey);
    if (existing) return existing;

    const copy = std.clone();
    if (slot === 'emissive') {
      copy.color.setHex(targetHex);
      copy.emissive.setHex(targetHex);
    } else {
      // Preserve fabric weave & stitching textures while subtly shifting garment hue
      copy.color.lerp(new THREE.Color(targetHex), 0.45);
    }
    bucket.set(cacheKey, copy);
    return copy;
  };

  // Configure per-instance shadow & frustum flags + collect 2027 facial blink morphs & secondary cloth/gear sway nodes once
  const blinkTargets: Array<{ mesh: THREE.Mesh; idx: number }> = [];
  const gearSwayNodes: Array<{ node: THREE.Object3D; baseRx: number; baseRz: number }> = [];
  const blinkPhaseOffset = Math.random() * 6.28;
  let gearSwayX = 0;
  let gearSwayZ = 0;

  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      mesh.castShadow = allowCastShadow;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      if ((tint || customStyle) && mesh.material) {
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map(applyTintToMat)
          : applyTintToMat(mesh.material);
      }
      if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        for (const [mName, mIdx] of Object.entries(mesh.morphTargetDictionary)) {
          if (/blink|eye.?close|eyelid/i.test(mName)) {
            blinkTargets.push({ mesh, idx: mIdx });
          }
        }
      }
    }
    if (
      obj !== cloned &&
      !(obj as THREE.SkinnedMesh).isSkinnedMesh &&
      obj.name &&
      /backpack|cape|cloak|scarf|ponytail|braid|strap|pouch|charm|antenna|satchel/i.test(obj.name)
    ) {
      gearSwayNodes.push({ node: obj, baseRx: obj.rotation.x, baseRz: obj.rotation.z });
    }
  });

  // Lobby nicks are now rendered via razor-sharp 60 FPS native DOM projections (eliminates WebGL bloom blur & GPU redraw stalls)
  const textPlate: ReturnType<typeof createGlbTextPlate> | null = null;

  // Mount gunSocket directly onto Chest bone so two-handed 2-Bone Arm IK locks both RightHand (pistol grip)
  // and LeftHand (barrel handguard) onto the rifle in authentic US Army combat stances!
  const gunSocket = new THREE.Group();
  gunSocket.name = 'glbGunSocket';
  const handMedkit = createHandMedkitProp();
  // Universal humanoid bone lookup supporting Native MHP, Mixamo (mixamorig1..9:*), Ready Player Me, Blender Rigify, Unreal, Unity, Biped & Sketchfab
  const normalizeBoneKey = (raw: string): string =>
    raw
      .toLowerCase()
      .replace(/^armature[|/:._-]?/, '')
      .replace(/^mixamorig\d*[|/:._-]?/, '')
      .replace(/^valvebiped[|/:._-]?/, '')
      .replace(/^bip0*\d*[|/:._-]?/, '')
      .replace(/^cc_base_/, '')
      .replace(/^j_bip_/, '')
      .replace(/^(def|org|mch|sk|bone)[|/:._-]?/, '')
      .replace(/[^a-z0-9]/g, '');

  const findBone = (aliases: string[], regexFallback?: RegExp): THREE.Object3D | undefined => {
    for (const exact of aliases) {
      const hit = cloned.getObjectByName(exact);
      if (hit) return hit;
    }
    const normAliases = aliases.map((a) => normalizeBoneKey(a));
    let exactNormHit: THREE.Object3D | undefined;
    let regexHit: THREE.Object3D | undefined;
    cloned.traverse((o) => {
      if (exactNormHit || !o.name) return;
      const clean = normalizeBoneKey(o.name);
      if (normAliases.includes(clean)) {
        exactNormHit = o;
        return;
      }
      if (!regexHit && regexFallback && (o as THREE.Bone).isBone && regexFallback.test(o.name)) {
        regexHit = o;
      }
    });
    return exactNormHit ?? regexHit;
  };

  const hipsBone = findBone(
    ['Hips', 'mixamorigHips', 'pelvis', 'root_hips', 'hip', 'c_hips', 'j_bip_c_hips'],
    /(^|[^a-z])(hips?|pelvis)([^a-z0-9]|$)/i,
  );
  let rightHand = findBone(
    [
      'RightHand', 'mixamorigRightHand', 'hand_r', 'r_hand', 'right_hand', 'handr', 'rhand',
      'RightWrist', 'wrist_r', 'r_wrist', 'RightPalm', 'palm_r', 'j_bip_r_hand', 'bip01_r_hand',
    ],
    /(right|[^a-z]r)[_.\-\s]?(hand|wrist|palm)|(hand|wrist|palm)[_.\-\s]?(right|r)([^a-z0-9]|$)/i,
  );
  let leftHand = findBone(
    [
      'LeftHand', 'mixamorigLeftHand', 'hand_l', 'l_hand', 'left_hand', 'handl', 'lhand',
      'LeftWrist', 'wrist_l', 'l_wrist', 'LeftPalm', 'palm_l', 'j_bip_l_hand', 'bip01_l_hand',
    ],
    /(left|[^a-z]l)[_.\-\s]?(hand|wrist|palm)|(hand|wrist|palm)[_.\-\s]?(left|l)([^a-z0-9]|$)/i,
  );
  const spineBone = findBone(
    ['Spine', 'mixamorigSpine', 'spine_01', 'spine1', 'torso', 'c_spine', 'j_bip_c_spine', 'bip01_spine'],
    /(^|[^a-z])spine[_.\-\s]?0?1?([^a-z0-9]|$)/i,
  );
  const chestBone =
    findBone(
      [
        'Chest', 'Spine2', 'mixamorigSpine2', 'UpperChest', 'Spine1', 'spine_03', 'spine_02',
        'upper_chest', 'ribcage', 'thorax', 'c_chest', 'c_upperchest', 'j_bip_c_chest', 'j_bip_c_upperchest',
      ],
      /(chest|thorax|ribcage|spine[_.\-\s]?0?[23])/i,
    ) ?? spineBone;
  const headBone = findBone(
    ['Head', 'mixamorigHead', 'head', 'skull', 'cranium', 'c_head', 'j_bip_c_head', 'bip01_head'],
    /(^|[^a-z])(head|skull|cranium)([^a-z0-9]|$)/i,
  );
  let rightUpperArmBone = findBone(
    [
      'RightUpperArm', 'RightArm', 'mixamorigRightArm', 'upperarm_r', 'upper_arm_r', 'arm_r',
      'r_upperarm', 'r_arm', 'right_arm', 'humerus_r', 'rshldr', 'r_upper_arm', 'j_bip_r_upperarm', 'bip01_r_upperarm',
    ],
    /(right|[^a-z]r)[_.\-\s]?(upper[_.\-\s]?arm|arm|humerus|shldr)|(upper[_.\-\s]?arm|arm|humerus)[_.\-\s]?(right|r)([^a-z0-9]|$)/i,
  );
  let rightForearmBone = findBone(
    [
      'RightForearm', 'RightForeArm', 'RightLowerArm', 'mixamorigRightForeArm', 'lowerarm_r', 'lower_arm_r',
      'forearm_r', 'r_forearm', 'r_lowerarm', 'right_forearm', 'elbow_r', 'rforearm', 'j_bip_r_lowerarm', 'bip01_r_forearm',
    ],
    /(right|[^a-z]r)[_.\-\s]?(fore[_.\-\s]?arm|lower[_.\-\s]?arm|elbow)|(fore[_.\-\s]?arm|lower[_.\-\s]?arm|elbow)[_.\-\s]?(right|r)([^a-z0-9]|$)/i,
  );
  let leftUpperArmBone = findBone(
    [
      'LeftUpperArm', 'LeftArm', 'mixamorigLeftArm', 'upperarm_l', 'upper_arm_l', 'arm_l',
      'l_upperarm', 'l_arm', 'left_arm', 'humerus_l', 'lshldr', 'l_upper_arm', 'j_bip_l_upperarm', 'bip01_l_upperarm',
    ],
    /(left|[^a-z]l)[_.\-\s]?(upper[_.\-\s]?arm|arm|humerus|shldr)|(upper[_.\-\s]?arm|arm|humerus)[_.\-\s]?(left|l)([^a-z0-9]|$)/i,
  );
  let leftForearmBone = findBone(
    [
      'LeftForearm', 'LeftForeArm', 'LeftLowerArm', 'mixamorigLeftForeArm', 'lowerarm_l', 'lower_arm_l',
      'forearm_l', 'l_forearm', 'l_lowerarm', 'left_forearm', 'elbow_l', 'lforearm', 'j_bip_l_lowerarm', 'bip01_l_forearm',
    ],
    /(left|[^a-z]l)[_.\-\s]?(fore[_.\-\s]?arm|lower[_.\-\s]?arm|elbow)|(fore[_.\-\s]?arm|lower[_.\-\s]?arm|elbow)[_.\-\s]?(left|l)([^a-z0-9]|$)/i,
  );
  let leftThighBone = findBone(
    [
      'LeftThigh', 'LeftUpLeg', 'LeftUpperLeg', 'mixamorigLeftUpLeg', 'thigh_l', 'upleg_l', 'upperleg_l',
      'l_thigh', 'l_upperleg', 'l_upleg', 'femur_l', 'lthigh', 'j_bip_l_upperleg', 'bip01_l_thigh',
    ],
    /(left|[^a-z]l)[_.\-\s]?(up[_.\-\s]?leg|upper[_.\-\s]?leg|thigh|femur)|(up[_.\-\s]?leg|upper[_.\-\s]?leg|thigh|femur)[_.\-\s]?(left|l)([^a-z0-9]|$)/i,
  );
  let leftShinBone = findBone(
    [
      'LeftShin', 'LeftLeg', 'LeftLowerLeg', 'mixamorigLeftLeg', 'calf_l', 'shin_l', 'leg_l', 'lowerleg_l',
      'l_calf', 'l_shin', 'l_lowerleg', 'tibia_l', 'lshin', 'j_bip_l_lowerleg', 'bip01_l_calf',
    ],
    /(left|[^a-z]l)[_.\-\s]?(lower[_.\-\s]?leg|shin|calf|knee|tibia|leg)|(lower[_.\-\s]?leg|shin|calf|knee|tibia|leg)[_.\-\s]?(left|l)([^a-z0-9]|$)/i,
  );
  let leftFootBone = findBone(
    [
      'LeftFoot', 'mixamorigLeftFoot', 'foot_l', 'l_foot', 'ankle_l', 'lfoot', 'j_bip_l_foot', 'bip01_l_foot',
    ],
    /(left|[^a-z]l)[_.\-\s]?(foot|ankle)|(foot|ankle)[_.\-\s]?(left|l)([^a-z0-9]|$)/i,
  );
  let rightThighBone = findBone(
    [
      'RightThigh', 'RightUpLeg', 'RightUpperLeg', 'mixamorigRightUpLeg', 'thigh_r', 'upleg_r', 'upperleg_r',
      'r_thigh', 'r_upperleg', 'r_upleg', 'femur_r', 'rthigh', 'j_bip_r_upperleg', 'bip01_r_thigh',
    ],
    /(right|[^a-z]r)[_.\-\s]?(up[_.\-\s]?leg|upper[_.\-\s]?leg|thigh|femur)|(up[_.\-\s]?leg|upper[_.\-\s]?leg|thigh|femur)[_.\-\s]?(right|r)([^a-z0-9]|$)/i,
  );
  let rightShinBone = findBone(
    [
      'RightShin', 'RightLeg', 'RightLowerLeg', 'mixamorigRightLeg', 'calf_r', 'shin_r', 'leg_r', 'lowerleg_r',
      'r_calf', 'r_shin', 'r_lowerleg', 'tibia_r', 'rshin', 'j_bip_r_lowerleg', 'bip01_r_calf',
    ],
    /(right|[^a-z]r)[_.\-\s]?(lower[_.\-\s]?leg|shin|calf|knee|tibia|leg)|(lower[_.\-\s]?leg|shin|calf|knee|tibia|leg)[_.\-\s]?(right|r)([^a-z0-9]|$)/i,
  );
  let rightFootBone = findBone(
    [
      'RightFoot', 'mixamorigRightFoot', 'foot_r', 'r_foot', 'ankle_r', 'rfoot', 'j_bip_r_foot', 'bip01_r_foot',
    ],
    /(right|[^a-z]r)[_.\-\s]?(foot|ankle)|(foot|ankle)[_.\-\s]?(right|r)([^a-z0-9]|$)/i,
  );
  const hipsBaseY = hipsBone?.position.y ?? 0.94;
  const isCustomExternalGlb = Boolean(assetUrl?.startsWith('custom-glb://'));

  // Geometric skeleton auto-mapper fallback for external mods with obfuscated/numeric bone names (e.g., Bone_001..Bone_040)
  if (isCustomExternalGlb && (!rightHand || !leftHand || !leftThighBone || !rightThighBone)) {
    cloned.updateMatrixWorld(true);
    const allBones: { bone: THREE.Bone; pos: THREE.Vector3 }[] = [];
    cloned.traverse((o) => {
      if ((o as THREE.Bone).isBone) {
        const p = new THREE.Vector3();
        o.getWorldPosition(p);
        allBones.push({ bone: o as THREE.Bone, pos: p });
      }
    });
    if (allBones.length >= 8) {
      // Find right (+X) and left (-X) hand chains (bone -> parent forearm -> grandparent upperArm) near shoulder/chest height
      const pickArmChain = (sideSign: 1 | -1) => {
        let bestHand: THREE.Bone | undefined;
        let bestScore = -Infinity;
        for (const entry of allBones) {
          const b = entry.bone;
          const p1 = b.parent as THREE.Bone | null;
          const p2 = p1?.parent as THREE.Bone | null;
          if (!p1?.isBone || !p2?.isBone) continue;
          if (entry.pos.y < 0.62 || entry.pos.y > 1.72) continue;
          if (entry.pos.x * sideSign < 0.16) continue;
          p1.getWorldPosition(_extBonePosA);
          p2.getWorldPosition(_extBonePosB);
          const l1 = _extBonePosB.distanceTo(_extBonePosA);
          const l2 = _extBonePosA.distanceTo(entry.pos);
          if (l1 < 0.12 || l1 > 0.55 || l2 < 0.12 || l2 > 0.52) continue;
          if (_extBonePosB.y < 1.05 || _extBonePosB.y > 1.68) continue;
          const score = Math.abs(entry.pos.x) * 2.2 - Math.abs(_extBonePosB.y - 1.42) - Math.abs(l1 - l2);
          if (score > bestScore) {
            bestScore = score;
            bestHand = b;
          }
        }
        return bestHand
          ? {
              hand: bestHand,
              forearm: bestHand.parent as THREE.Bone,
              upperArm: bestHand.parent!.parent as THREE.Bone,
            }
          : null;
      };
      if (!rightHand || !rightForearmBone || !rightUpperArmBone) {
        const chainR = pickArmChain(1);
        if (chainR) {
          rightHand = rightHand ?? chainR.hand;
          rightForearmBone = rightForearmBone ?? chainR.forearm;
          rightUpperArmBone = rightUpperArmBone ?? chainR.upperArm;
        }
      }
      if (!leftHand || !leftForearmBone || !leftUpperArmBone) {
        const chainL = pickArmChain(-1);
        if (chainL) {
          leftHand = leftHand ?? chainL.hand;
          leftForearmBone = leftForearmBone ?? chainL.forearm;
          leftUpperArmBone = leftUpperArmBone ?? chainL.upperArm;
        }
      }

      const pickLegChain = (sideSign: 1 | -1) => {
        let bestFoot: THREE.Bone | undefined;
        let bestScore = -Infinity;
        for (const entry of allBones) {
          const b = entry.bone;
          const p1 = b.parent as THREE.Bone | null;
          const p2 = p1?.parent as THREE.Bone | null;
          if (!p1?.isBone || !p2?.isBone) continue;
          if (entry.pos.y > 0.34) continue;
          if (entry.pos.x * sideSign < 0.03) continue;
          p1.getWorldPosition(_extBonePosA);
          p2.getWorldPosition(_extBonePosB);
          const l1 = _extBonePosB.distanceTo(_extBonePosA);
          const l2 = _extBonePosA.distanceTo(entry.pos);
          if (l1 < 0.22 || l1 > 0.65 || l2 < 0.22 || l2 > 0.65) continue;
          if (_extBonePosB.y < 0.65 || _extBonePosB.y > 1.15) continue;
          const score = (1.0 - entry.pos.y) * 2.0 + (l1 + l2) - Math.abs(entry.pos.x - 0.12 * sideSign);
          if (score > bestScore) {
            bestScore = score;
            bestFoot = b;
          }
        }
        return bestFoot
          ? {
              foot: bestFoot,
              shin: bestFoot.parent as THREE.Bone,
              thigh: bestFoot.parent!.parent as THREE.Bone,
            }
          : null;
      };
      if (!leftThighBone || !leftShinBone) {
        const legL = pickLegChain(-1);
        if (legL) {
          leftThighBone = leftThighBone ?? legL.thigh;
          leftShinBone = leftShinBone ?? legL.shin;
          leftFootBone = leftFootBone ?? legL.foot;
        }
      }
      if (!rightThighBone || !rightShinBone) {
        const legR = pickLegChain(1);
        if (legR) {
          rightThighBone = rightThighBone ?? legR.thigh;
          rightShinBone = rightShinBone ?? legR.shin;
          rightFootBone = rightFootBone ?? legR.foot;
        }
      }
    }
  }

  // Ensure thigh -> shin -> foot chains are strictly distinct (guards against regex collisions on ambiguous bone names like "LeftLeg")
  const firstChildBone = (parentBone: THREE.Object3D | undefined): THREE.Bone | undefined => {
    if (!parentBone) return undefined;
    for (const c of parentBone.children) {
      if ((c as THREE.Bone).isBone) return c as THREE.Bone;
    }
    return undefined;
  };
  if (leftThighBone && leftShinBone === leftThighBone) {
    leftShinBone = firstChildBone(leftThighBone);
  }
  if (leftShinBone && leftFootBone === leftShinBone) {
    leftFootBone = firstChildBone(leftShinBone);
  }
  if (rightThighBone && rightShinBone === rightThighBone) {
    rightShinBone = firstChildBone(rightThighBone);
  }
  if (rightShinBone && rightFootBone === rightShinBone) {
    rightFootBone = firstChildBone(rightShinBone);
  }

  // Capture complete rest-pose transforms for EVERY bone in the external skeleton BEFORE AnimationMixer runs!
  // This guarantees zero leftover twists on Spine1/Clavicle/Shoulder/Roll/ToeBase bones when switching between embedded clips & procedural animation.
  const allExternalBonesRest: {
    bone: THREE.Bone;
    pos: THREE.Vector3;
    quat: THREE.Quaternion;
    scale: THREE.Vector3;
  }[] = [];
  if (isCustomExternalGlb) {
    cloned.traverse((o) => {
      if ((o as THREE.Bone).isBone) {
        const b = o as THREE.Bone;
        allExternalBonesRest.push({
          bone: b,
          pos: b.position.clone(),
          quat: b.quaternion.clone(),
          scale: b.scale.clone(),
        });
      }
    });
  }

  // Collect all descendant finger bones under RightHand & LeftHand for axis-agnostic weapon finger curling
  const collectFingerBones = (handBone: THREE.Object3D | undefined): ExternalFingerBone[] => {
    if (!handBone) return [];
    const list: ExternalFingerBone[] = [];
    const walk = (node: THREE.Object3D, depth: number) => {
      for (const child of node.children) {
        if ((child as THREE.Bone).isBone) {
          const b = child as THREE.Bone;
          const n = b.name.toLowerCase();
          if (!/end|_end$|nub|tip|weapon|gun|socket/i.test(n)) {
            const firstChild = (b.children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone | undefined) ?? null;
            list.push({
              bone: b,
              childBone: firstChild,
              restQ: b.quaternion.clone(),
              isThumb: /thumb|pollex|polegar/i.test(n),
              depth,
            });
          }
          if (depth < 3) walk(b, depth + 1);
        }
      }
    };
    walk(handBone, 1);
    return list;
  };
  const rightFingerBones = isCustomExternalGlb ? collectFingerBones(rightHand) : [];
  const leftFingerBones = isCustomExternalGlb ? collectFingerBones(leftHand) : [];

  // Calibrate anatomical hand proportions for external GLB/FBX skins (prevents oversized stylized hands like Soldier.glb!)
  let externalHandScaleFactor = 1;
  if (isCustomExternalGlb && (rightHand || leftHand)) {
    cloned.updateMatrixWorld(true);
    let maxHandSpan = 0;
    const sampleHand = rightHand ?? leftHand;
    if (sampleHand) {
      sampleHand.getWorldPosition(_extBonePosA);
      sampleHand.traverse((o) => {
        if (o !== sampleHand && (o as THREE.Bone).isBone) {
          o.getWorldPosition(_extBonePosB);
          const d = _extBonePosA.distanceTo(_extBonePosB);
          if (d > maxHandSpan && d < 0.45) maxHandSpan = d;
        }
      });
    }
    // Ideal human wrist-to-fingertip bone span on a 1.72m character is ~0.115m; clamp gently between 0.72 and 0.84
    externalHandScaleFactor =
      maxHandSpan > 0.04 ? THREE.MathUtils.clamp(0.115 / maxHandSpan, 0.72, 0.84) : 0.80;
    if (rightHand) rightHand.scale.multiplyScalar(externalHandScaleFactor);
    if (leftHand) leftHand.scale.multiplyScalar(externalHandScaleFactor);
    for (let i = 0; i < allExternalBonesRest.length; i++) {
      const rec = allExternalBonesRest[i];
      if (rec.bone === rightHand || rec.bone === leftHand) {
        rec.scale.copy(rec.bone.scale);
      }
    }
  }
  const restRightHandScale = rightHand ? rightHand.scale.clone() : null;
  const restLeftHandScale = leftHand ? leftHand.scale.clone() : null;

  const restHipsPos = hipsBone ? hipsBone.position.clone() : null;
  const restRightUpperQ = rightUpperArmBone ? rightUpperArmBone.quaternion.clone() : null;
  const restRightForeQ = rightForearmBone ? rightForearmBone.quaternion.clone() : null;
  const restRightHandQ = rightHand ? rightHand.quaternion.clone() : null;
  const restLeftUpperQ = leftUpperArmBone ? leftUpperArmBone.quaternion.clone() : null;
  const restLeftForeQ = leftForearmBone ? leftForearmBone.quaternion.clone() : null;
  const restLeftHandQ = leftHand ? leftHand.quaternion.clone() : null;

  const restoreExternalRestPose = (includeLegsAndTorso: boolean, includeArms: boolean) => {
    if (includeLegsAndTorso) {
      for (let i = 0; i < allExternalBonesRest.length; i++) {
        const rec = allExternalBonesRest[i];
        rec.bone.quaternion.copy(rec.quat);
        rec.bone.scale.copy(rec.scale);
        if (rec.bone === hipsBone) {
          rec.bone.position.copy(rec.pos);
        }
      }
    } else if (hipsBone && restHipsPos) {
      // Prevent embedded Mixamo/GLB clips with root-motion XZ travel from drifting the character off its collider
      hipsBone.position.x = restHipsPos.x;
      hipsBone.position.z = restHipsPos.z;
    }
    // Always preserve calibrated anatomical hand scale even when an embedded clip has scale keyframes
    if (rightHand && restRightHandScale) rightHand.scale.copy(restRightHandScale);
    if (leftHand && restLeftHandScale) leftHand.scale.copy(restLeftHandScale);
    if (includeArms) {
      if (rightUpperArmBone && restRightUpperQ) rightUpperArmBone.quaternion.copy(restRightUpperQ);
      if (rightForearmBone && restRightForeQ) rightForearmBone.quaternion.copy(restRightForeQ);
      if (rightHand && restRightHandQ) rightHand.quaternion.copy(restRightHandQ);
      if (leftUpperArmBone && restLeftUpperQ) leftUpperArmBone.quaternion.copy(restLeftUpperQ);
      if (leftForearmBone && restLeftForeQ) leftForearmBone.quaternion.copy(restLeftForeQ);
      if (leftHand && restLeftHandQ) leftHand.quaternion.copy(restLeftHandQ);
      for (let i = 0; i < rightFingerBones.length; i++) {
        rightFingerBones[i].bone.quaternion.copy(rightFingerBones[i].restQ);
      }
      for (let i = 0; i < leftFingerBones.length; i++) {
        leftFingerBones[i].bone.quaternion.copy(leftFingerBones[i].restQ);
      }
    }
  };

  // Mount custom 3D bone-attached outfits & accessories for Nova Striker / Marcus Cyber / Wrench Shadow
  if (customStyle) {
    attachCustomHeroGear(
      customStyle,
      {
        head: headBone,
        chest: chestBone,
        spine: spineBone,
        hips: hipsBone,
        leftUpperArm: leftUpperArmBone,
        rightUpperArm: rightUpperArmBone,
        leftForearm: leftForearmBone,
        rightForearm: rightForearmBone,
        leftFoot: leftFootBone,
        rightFoot: rightFootBone,
      },
      customGearGeos,
      customGearMats,
      customGearTexs,
      customGearObjects,
    );
    // Register any custom-attached capes/cloaks (e.g., Pânico tattered cape, CODM Ghost poncho, Krueger veil) into secondary cloth sway!
    for (let ci = 0; ci < customGearObjects.length; ci++) {
      customGearObjects[ci].traverse((sub) => {
        if (/cape|cloak|veil|poncho/i.test(sub.name || '')) {
          gearSwayNodes.push({ node: sub, baseRx: sub.rotation.x, baseRz: sub.rotation.z });
        }
      });
    }
  }

  // Refresh bone world matrices before attaching modular gear so centimeter-scale FBX/Mixamo skeletons get exact 1:1 scale compensation!
  cloned.updateMatrixWorld(true);
  // Mount live 3D Modular Layered Tactical Clothing (Helmet/NVG, Plate Carrier, Ghillie, Backpack/Cape)
  const modularAttachment = attachModularOutfitGear(
    options?.modularOutfit,
    {
      head: headBone,
      chest: chestBone,
      spine: spineBone,
    },
    isCustomExternalGlb ? 1 : -1,
  );

  // Auto-detect skeleton handedness (+X vs -X shoulder side)
  const rightSideSign = (rightUpperArmBone?.position.x ?? -0.23) < 0 ? -1 : 1;
  const hasFullIkRig = Boolean(
    chestBone &&
      rightUpperArmBone &&
      rightForearmBone &&
      rightHand &&
      leftUpperArmBone &&
      leftForearmBone &&
      leftHand,
  );
  const isNativeMhpRig = !isCustomExternalGlb && hasFullIkRig && Boolean(chestBone);

  // Slim native MHP sculpted hands to realistic athletic human proportions (0.78x) so hands never look oversized on weapons
  const nativeHandScale = 0.78;
  if (isNativeMhpRig) {
    if (rightHand) rightHand.scale.setScalar(nativeHandScale);
    if (leftHand) leftHand.scale.setScalar(nativeHandScale);
  }

  if (isNativeMhpRig && chestBone) {
    gunSocket.position.set(-0.01 * rightSideSign, -0.045, -0.355);
    gunSocket.rotation.set(-0.18, 1.08 * rightSideSign, -0.06 * rightSideSign);
    gunSocket.scale.setScalar(0.84);
    chestBone.add(gunSocket);
    gunSocket.add(gunGroup);
    gunGroup.position.set(0, 0, 0);
    gunGroup.rotation.set(0, 0, 0);
    gunGroup.scale.setScalar(1);
  } else {
    // External/custom GLBs & FBXs (Mixamo, Sketchfab, Blender, RPM, static) ALWAYS mount gunSocket in 1:1 metric hostGroup space!
    // This prevents 0.01x centimeter-export scaling bugs or Z-up rotation bugs from shrinking or hiding the weapon.
    gunSocket.position.set(0.22, 1.08, -0.34);
    gunSocket.rotation.set(-0.12, 0.35, -0.04);
    gunSocket.scale.setScalar(0.86);
    hostGroup.add(gunSocket);
    gunSocket.add(gunGroup);
    gunGroup.position.set(0, 0, 0);
    gunGroup.rotation.set(0, 0, 0);
    gunGroup.scale.setScalar(1);
  }

  if (isNativeMhpRig && leftHand) {
    handMedkit.position.set(0.02, -0.05, -0.04);
    handMedkit.rotation.set(0.3, 0.4, 0.15);
    handMedkit.scale.setScalar(1 / nativeHandScale);
    leftHand.add(handMedkit);
  } else {
    // Mount handMedkit in 1:1 metric hostGroup space for external FBX/GLB rigs so centimeter skeletons never shrink it 100x
    handMedkit.position.set(0, 1.03, -0.35);
    handMedkit.rotation.set(0.25, 0.3, 0.1);
    handMedkit.scale.setScalar(1);
    hostGroup.add(handMedkit);
  }

  // Compute exact unparented local ground baseline BEFORE attaching to hostGroup!
  // Previously, measuring Box3 AFTER hostGroup.add(cloned) during the lobby drop animation
  // captured hostGroup's mid-air world Y (+0.18m) and permanently pushed the hero's boots underground.
  let groundOffsetY = 0;
  if (isCustomExternalGlb) {
    cloned.position.set(0, 0, 0);
    cloned.updateMatrixWorld(true);
    try {
      const restBox = new THREE.Box3();
      cloned.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (
          (mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) &&
          mesh.name !== 'glbHeroTextPlate'
        ) {
          restBox.expandByObject(mesh);
        }
      });
      if (Number.isFinite(restBox.min.y) && Math.abs(restBox.min.y) > 0.004 && Math.abs(restBox.min.y) < 0.65) {
        groundOffsetY = -restBox.min.y;
      }
    } catch {
      groundOffsetY = 0;
    }
  }
  // Precompute anatomical leg segment lengths for zero-allocation grounded boot-sole clamping
  const hipToThighY = leftThighBone ? leftThighBone.position.y : -0.03;
  const thighLen = leftShinBone ? Math.max(0.24, Math.abs(leftShinBone.position.y)) : 0.42;
  const shinLen = leftFootBone ? Math.max(0.24, Math.abs(leftFootBone.position.y)) : 0.41;
  const restLegReach = -hipToThighY + thighLen + shinLen;
  const bootSoleThickness = Math.max(0.055, Math.min(0.14, hipsBaseY - restLegReach));
  const isMobileGlbDevice =
    typeof window !== 'undefined' &&
    (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));

  const contactShadow = createHeroContactShadow();
  hostGroup.add(contactShadow);

  hostGroup.add(cloned);
  for (const part of proceduralPartsToHide) {
    if (part !== gunGroup) part.visible = false;
  }

  const mixer = new THREE.AnimationMixer(cloned);
  const clipMap = new Map<string, THREE.AnimationClip>();
  for (const clip of gltf.animations) {
    clipMap.set(clip.name, clip);
  }

  const makeAction = (name: string, loopOnce = false): THREE.AnimationAction | null => {
    const clip = clipMap.get(name);
    if (!clip) return null;
    const action = mixer.clipAction(clip);
    if (loopOnce) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = false;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    return action;
  };

  const baseActions: Record<BaseAnimKey, THREE.AnimationAction | null> = {
    Idle: makeAction('Idle'),
    Run: makeAction('Run'),
    Jump: makeAction('Jump'),
    Heal: makeAction('Heal'),
  };
  const lootAction = makeAction('Loot', true);

  // For custom/external GLBs (Mixamo, Sketchfab, Blender, Three.js Soldier.glb, etc.), detect Idle / Walk / Run / Jump clips reliably!
  let extWalkAction: THREE.AnimationAction | null = null;
  if (isCustomExternalGlb && gltf.animations.length > 0) {
    const usableClips = gltf.animations.filter((c) => !/t[\s_-]?pose|a[\s_-]?pose|bind|rest/i.test(c.name || ''));
    const pool = usableClips.length > 0 ? usableClips : gltf.animations;
    const pickByRegex = (rx: RegExp) => pool.find((c) => rx.test(c.name || '')) ?? null;
    if (!baseActions.Idle) {
      const idleClip = pickByRegex(/idle|stand|breath|wait/i) ?? pool[0];
      if (idleClip) {
        baseActions.Idle = mixer.clipAction(idleClip);
        baseActions.Idle.setLoop(THREE.LoopRepeat, Infinity);
      }
    }
    const walkClip = pickByRegex(/walk|jog|strut/i);
    if (walkClip) {
      extWalkAction = mixer.clipAction(walkClip);
      extWalkAction.setLoop(THREE.LoopRepeat, Infinity);
    }
    if (!baseActions.Run) {
      const runClip = pickByRegex(/run|sprint|dash|move|loco/i) ?? walkClip;
      if (runClip && runClip !== baseActions.Idle?.getClip()) {
        baseActions.Run = mixer.clipAction(runClip);
        baseActions.Run.setLoop(THREE.LoopRepeat, Infinity);
      }
    }
    if (!baseActions.Jump) {
      const jumpClip = pickByRegex(/jump|fall|air|leap/i);
      if (jumpClip && jumpClip !== baseActions.Idle?.getClip()) {
        baseActions.Jump = mixer.clipAction(jumpClip);
        baseActions.Jump.setLoop(THREE.LoopRepeat, Infinity);
      }
    }
  } else if (!baseActions.Idle && !baseActions.Run && gltf.animations.length > 0) {
    const pickByRegex = (rx: RegExp) => gltf.animations.find((c) => rx.test(c.name || '')) ?? null;
    const idleClip = pickByRegex(/idle|stand|breath|wait/i) ?? gltf.animations[0];
    if (idleClip) {
      baseActions.Idle = mixer.clipAction(idleClip);
      baseActions.Idle.setLoop(THREE.LoopRepeat, Infinity);
    }
  }
  const hasExternalEmbeddedAnim =
    isCustomExternalGlb && Boolean(baseActions.Idle || baseActions.Run || extWalkAction);
  let activeExternalAction: THREE.AnimationAction | null = baseActions.Idle;
  const switchExternalAction = (nextAct: THREE.AnimationAction | null, fadeSec = 0.16) => {
    if (!nextAct || activeExternalAction === nextAct) return;
    nextAct.enabled = true;
    nextAct.reset().setEffectiveWeight(1).fadeIn(fadeSec).play();
    if (activeExternalAction && activeExternalAction !== nextAct) {
      activeExternalAction.fadeOut(fadeSec);
    }
    activeExternalAction = nextAct;
  };

  let currentBase: BaseAnimKey = 'Idle';
  if (baseActions.Idle) {
    baseActions.Idle.reset().setEffectiveWeight(1).play();
    mixer.update(0);
  }

  cloned.position.y = groundOffsetY;

  let wasLooting = false;
  let lootHoldTimer = 0;
  let recoilKick = 0;
  let walkCycleTime = 0;
  let turnStepPhase = 0;
  let moveBlend = 0;
  let sprintBlend = 0;
  let crouchBlend = 0;
  let strafeSmooth = 0;
  let forwardSmooth = 1;
  let turnSmooth = 0;
  let pivotSmooth = 0;
  let speedSmooth = 0;
  let disposed = false;

  // Zero-allocation damped biomechanical bone channels for silky Idle <-> Walk <-> Jog <-> Sprint <-> Aim transitions
  let curHipY = hipsBaseY;
  let curHipRx = 0;
  let curHipRy = 0;
  let curHipRz = 0;
  let curLThighX = 0.08;
  let curRThighX = -0.07;
  let curLThighZ = 0;
  let curRThighZ = 0;
  let curLShinX = -0.12;
  let curRShinX = -0.08;
  let curLFootX = 0.04;
  let curRFootX = 0.12;
  let curSpineX = 0;
  let curSpineY = 0;
  let curSpineZ = 0;
  let curChestY = 0;
  let curChestZ = 0;
  let curHeadX = 0;
  let curHeadY = 0;
  let curHeadZ = 0;
  let curLArmX = 0;
  let curLArmZ = -0.14 * rightSideSign;
  let curRArmX = 0;
  let curRArmZ = 0.14 * rightSideSign;
  let curLForeX = 0.22;
  let curRForeX = 0.22;

  // Smoothed gunSocket pose state (Chest local space — kept clear of torso & chest armor)
  let curGx = -0.01 * rightSideSign;
  let curGy = -0.045;
  let curGz = -0.355;
  let curRx = -0.18;
  let curRy = 1.08 * rightSideSign;
  let curRz = -0.06 * rightSideSign;

  const switchBase = (next: BaseAnimKey, fadeSec = 0.16) => {
    if (currentBase === next) return;
    const prevAct = baseActions[currentBase];
    const nextAct = baseActions[next];
    if (nextAct) {
      nextAct.enabled = true;
      nextAct.reset().setEffectiveWeight(1).fadeIn(fadeSec).play();
    }
    if (prevAct && prevAct !== nextAct) {
      prevAct.fadeOut(fadeSec);
    }
    currentBase = next;
  };

  const update = (state: GlbAnimUpdateState) => {
    if (disposed) return;
    const dt = Math.min(0.06, Math.max(0.001, state.dt));
    const speedRatio = Math.max(0, Math.min(1.65, state.speedRatio ?? (state.sprint ? 1.25 : state.moving ? 0.78 : 0)));
    const rawForward = state.moveForward ?? (state.moving ? 1 : 0);
    const rawStrafe = state.moveStrafe ?? 0;
    const rawTurn = Math.max(-5.5, Math.min(5.5, state.turnRate ?? 0));
    const rawPivot = Math.max(0, Math.min(1, state.pivoting ?? 0));

    if (typeof state.phase === 'number' && state.moving && !state.air) {
      walkCycleTime = state.phase;
    } else {
      walkCycleTime += dt * (state.sprint ? 16.2 : state.moving ? 11.4 : 2.1);
    }

    pivotSmooth = THREE.MathUtils.damp(pivotSmooth, !state.air && !state.inVehicle ? rawPivot : 0, 14, dt);
    const effectiveMoveTarget = state.moving && !state.air && !state.inVehicle ? Math.max(0.18, 1 - pivotSmooth * 0.72) : 0;
    moveBlend = THREE.MathUtils.damp(moveBlend, effectiveMoveTarget, 12, dt);
    speedSmooth = THREE.MathUtils.damp(speedSmooth, state.moving && !state.air ? speedRatio : 0, 11, dt);
    sprintBlend = THREE.MathUtils.damp(
      sprintBlend,
      state.moving && state.sprint && !state.crouched && !state.ads && !state.air ? Math.max(0, 1 - pivotSmooth * 1.15) : 0,
      10,
      dt,
    );
    crouchBlend = THREE.MathUtils.damp(
      crouchBlend,
      state.crouched && !state.air && !state.inVehicle && !state.healing && lootHoldTimer <= 0 ? 1 : 0,
      11,
      dt,
    );
    strafeSmooth = THREE.MathUtils.damp(strafeSmooth, state.moving && !state.air ? rawStrafe : 0, 11, dt);
    forwardSmooth = THREE.MathUtils.damp(forwardSmooth, state.moving && !state.air ? rawForward : 0, 11, dt);
    turnSmooth = THREE.MathUtils.damp(turnSmooth, rawTurn, 12, dt);
    if ((!state.moving || pivotSmooth > 0.12) && Math.abs(turnSmooth) > 0.2) {
      turnStepPhase += dt * Math.min(9.0, Math.abs(turnSmooth) * 3.4);
    }

    if (state.inVehicle) {
      switchBase('Idle', 0.12);
      cloned.position.y = groundOffsetY - 0.34;
      cloned.rotation.set(0, 0, 0);
      cloned.scale.set(1, 0.94, 1);
      gunSocket.visible = false;
      handMedkit.visible = false;
      contactShadow.visible = false;
      mixer.update(dt);
      if (!isNativeMhpRig) {
        // Restore AFTER mixer.update so embedded FBX/GLB clips never fight seated vehicle pose
        restoreExternalRestPose(true, true);
      }
      if (isNativeMhpRig) {
        if (leftThighBone) leftThighBone.rotation.x = 1.05;
        if (rightThighBone) rightThighBone.rotation.x = 1.05;
        if (leftShinBone) leftShinBone.rotation.x = -1.25;
        if (rightShinBone) rightShinBone.rotation.x = -1.25;
      } else {
        // Axis-agnostic seated driving pose + BOTH hands gripping the steering wheel / handlebars!
        hostGroup.updateMatrixWorld(true);
        applyHostSpaceBoneDelta(hostGroup, leftThighBone, 1.08, 0, 0.08, 1);
        applyHostSpaceBoneDelta(hostGroup, rightThighBone, 1.08, 0, -0.08, 1);
        applyHostSpaceBoneDelta(hostGroup, leftShinBone, -1.28, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, rightShinBone, -1.28, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, spineBone, -0.10, 0, 0, 1);
        if (rightUpperArmBone && rightForearmBone && rightHand) {
          _extTargetHost.set(0.24, 0.92, -0.44);
          _extPoleHost.set(0.65, -0.55, 0.35);
          solveExternalArmWorldIK(hostGroup, rightUpperArmBone, rightForearmBone, rightHand, _extTargetHost, _extPoleHost, 0.94);
        }
        if (leftUpperArmBone && leftForearmBone && leftHand) {
          _extTargetHost.set(-0.24, 0.92, -0.44);
          _extPoleHost.set(-0.65, -0.55, 0.35);
          solveExternalArmWorldIK(hostGroup, leftUpperArmBone, leftForearmBone, leftHand, _extTargetHost, _extPoleHost, 0.94);
        }
      }
      return;
    }

    contactShadow.visible = !state.air;
    cloned.position.y = groundOffsetY;
    cloned.scale.set(1, 1, 1);

    // Priority 1: Healing (using medkit)
    if (state.healing) {
      switchBase('Heal', 0.14);
      lootHoldTimer = 0;
      wasLooting = false;
      recoilKick = 0;
      if (lootAction && lootAction.isRunning()) lootAction.fadeOut(0.1);
      gunSocket.visible = false;
      handMedkit.visible = true;
      mixer.update(dt);
      if (!isNativeMhpRig) {
        // Restore AFTER mixer.update so embedded FBX/GLB clips never twist legs or arms while healing
        restoreExternalRestPose(true, true);
        const healPulse = Math.sin(walkCycleTime * 2.4) * 0.04;
        cloned.position.y = groundOffsetY - 0.14;
        hostGroup.updateMatrixWorld(true);
        applyHostSpaceBoneDelta(hostGroup, spineBone, -0.18, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, headBone, 0.22, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, leftThighBone, 0.42, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, rightThighBone, 0.32, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, leftShinBone, -0.68, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, rightShinBone, -0.54, 0, 0, 1);
        if (leftUpperArmBone && leftForearmBone && leftHand) {
          _extTargetHost.set(-0.08, 1.02 + healPulse, -0.34);
          _extPoleHost.set(-0.7, -0.55, 0.3);
          solveExternalArmWorldIK(hostGroup, leftUpperArmBone, leftForearmBone, leftHand, _extTargetHost, _extPoleHost, 0.95);
        }
        if (rightUpperArmBone && rightForearmBone && rightHand) {
          _extTargetHost.set(0.08, 1.04 - healPulse, -0.36);
          _extPoleHost.set(0.7, -0.55, 0.3);
          solveExternalArmWorldIK(hostGroup, rightUpperArmBone, rightForearmBone, rightHand, _extTargetHost, _extPoleHost, 0.95);
        }
        // Track 1:1 metric handMedkit directly onto the left hand position
        if (leftHand) {
          leftHand.updateWorldMatrix(true, false);
          hostGroup.updateWorldMatrix(true, false);
          _extInvHost.copy(hostGroup.matrixWorld).invert();
          leftHand.getWorldPosition(_extHandInHost).applyMatrix4(_extInvHost);
          if (
            Number.isFinite(_extHandInHost.x) &&
            Number.isFinite(_extHandInHost.y) &&
            Number.isFinite(_extHandInHost.z) &&
            Math.abs(_extHandInHost.x) < 0.9 &&
            _extHandInHost.y > 0.3 &&
            _extHandInHost.y < 1.65
          ) {
            handMedkit.position.set(_extHandInHost.x + 0.04, _extHandInHost.y - 0.02, _extHandInHost.z - 0.03);
          } else {
            handMedkit.position.set(0, 1.03 + healPulse, -0.35);
          }
        } else {
          handMedkit.position.set(0, 1.03 + healPulse, -0.35);
        }
      }
      return;
    }

    handMedkit.visible = false;

    // Priority 2: Looting trigger (one-shot high-weight grab)
    if (state.looting && !wasLooting) {
      lootHoldTimer = 0.56;
      if (lootAction) {
        lootAction.enabled = true;
        lootAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(4.5).fadeIn(0.06).play();
      }
    }
    wasLooting = state.looting;

    if (lootHoldTimer > 0) {
      lootHoldTimer = Math.max(0, lootHoldTimer - dt);
      if (lootHoldTimer <= 0.12 && lootAction) {
        lootAction.fadeOut(0.12);
      }
    }

    // Locomotion base layer: keep Idle clip gently running as subtle breathing baseline while our damped biomechanical solver
    // drives grounded Lobby stances, 3-gear Match locomotion (Walk -> Jog -> Sprint), and athletic Jump arcs cleanly!
    // NOTE: Never run the GLB Jump clip on native MHP rigs because it writes conflicting Y/Z ankle/shin twists.
    if (state.air && !isNativeMhpRig) {
      switchBase('Jump', 0.12);
      if (baseActions.Jump) baseActions.Jump.setEffectiveTimeScale(0.85);
    } else {
      switchBase('Idle', 0.18);
      if (baseActions.Idle) baseActions.Idle.setEffectiveTimeScale(state.inLobby ? 0.45 : state.moving ? 0.35 : 0.72);
    }

    // Crisp shoulder recoil impulse while firing
    if (state.firing && state.hasWeapon && lootHoldTimer <= 0.08) {
      recoilKick = Math.min(1, recoilKick + dt * 28);
    } else {
      recoilKick = Math.max(0, recoilKick - dt * 12);
    }

    const activeEmote = !state.inVehicle && !state.air && !state.healing ? state.emoteId ?? null : null;
    const emT = state.emoteTime ?? 0;
    const showWeapon = state.hasWeapon && lootHoldTimer <= 0.08 && !activeEmote && !state.freefall && !state.parachuting;
    gunSocket.visible = showWeapon;
    if (showWeapon && gunGroup.parent === gunSocket) {
      gunGroup.visible = true;
    }

    // Universal 3D Emote / Dance Choreography for ALL GLB/FBX rigs (Native MHP + External/Custom!)
    if (activeEmote) {
      if (baseActions.Idle) {
        switchBase('Idle', 0.14);
        baseActions.Idle.setEffectiveTimeScale(0.25);
      }
      mixer.update(dt);
      if (!isNativeMhpRig) {
        // Restore AFTER mixer.update so embedded FBX/GLB clips never fight emote choreography
        restoreExternalRestPose(true, true);
      }

      let eRootY = 0;
      let eRootYaw = 0;
      let eRootTiltX = 0;
      let eRootTiltZ = 0;
      let eHipDrop = 0;
      let eSpineX = 0;
      let eSpineY = 0;
      let eSpineZ = 0;
      let eHeadX = 0;
      let eHeadY = 0;
      let eHeadZ = 0;
      let eLThighX = 0;
      let eRThighX = 0;
      let eLShinX = 0;
      let eRShinX = 0;
      let eLArmX = 0;
      let eLArmZ = 0;
      let eLForeX = 0;
      let eRArmX = 0;
      let eRArmZ = 0;
      let eRForeX = 0;

      if (activeEmote === 'booyah') {
        const beat = emT * 7.8;
        const hop = Math.abs(Math.sin(beat));
        const spinP = emT > 1.8 && emT < 2.55 ? (emT - 1.8) / 0.75 : 0;
        eRootY = hop * 0.16;
        eRootYaw = spinP > 0 ? spinP * Math.PI * 2 : Math.sin(beat * 0.5) * 0.22;
        eSpineZ = Math.sin(beat) * 0.14;
        eHeadZ = -Math.sin(beat) * 0.12;
        eHeadX = -0.1 + hop * 0.12;
        eLArmX = -2.45 + Math.sin(beat) * 0.45;
        eRArmX = -2.45 - Math.sin(beat) * 0.45;
        eLArmZ = -0.35;
        eRArmZ = 0.35;
        eLForeX = -0.55;
        eRForeX = -0.55;
        eLThighX = hop * 0.34;
        eRThighX = (1 - hop) * 0.24;
        eLShinX = -hop * 0.55;
        eRShinX = -(1 - hop) * 0.36;
      } else if (activeEmote === 'samba') {
        const beat = emT * 11.5;
        const s = Math.sin(beat);
        const c = Math.cos(beat);
        eRootY = Math.abs(c) * 0.08;
        eRootYaw = Math.sin(beat * 0.5) * 0.32;
        eSpineY = s * 0.28;
        eSpineZ = c * 0.12;
        eHeadY = -s * 0.18;
        eHeadZ = -c * 0.1;
        eLArmX = -1.25 + s * 0.65;
        eRArmX = -1.25 - s * 0.65;
        eLArmZ = -0.45 + c * 0.2;
        eRArmZ = 0.45 - c * 0.2;
        eLForeX = -0.85;
        eRForeX = -0.85;
        eLThighX = Math.max(0, s) * 0.68;
        eRThighX = Math.max(0, -s) * 0.68;
        eLShinX = -Math.max(0, s) * 0.95;
        eRShinX = -Math.max(0, -s) * 0.95;
      } else if (activeEmote === 'moonwalk') {
        const beat = emT * 5.8;
        const spinPhase = emT % 3.2 > 2.25 ? ((emT % 3.2) - 2.25) / 0.95 : 0;
        const glide = Math.sin(beat);
        eRootYaw = spinPhase > 0 ? spinPhase * Math.PI * 2 : 0.42;
        eRootTiltZ = Math.sin(beat * 0.5) * 0.06;
        eSpineX = -0.12;
        eHeadX = 0.16;
        eHeadZ = 0.14;
        eRArmX = -2.05;
        eRArmZ = 0.18;
        eRForeX = -1.25;
        eLArmX = 0.25 + glide * 0.4;
        eLArmZ = -0.25;
        eLThighX = glide * 0.48;
        eRThighX = -glide * 0.48;
        eLShinX = -Math.max(0, glide) * 0.62;
        eRShinX = -Math.max(0, -glide) * 0.62;
      } else if (activeEmote === 'pushup') {
        const cyc = (emT % 3.0) / 3.0;
        const squat = cyc < 0.68 ? Math.sin((cyc / 0.68) * Math.PI * 2) * 0.5 + 0.5 : 0;
        const flex = cyc >= 0.68 ? Math.sin(((cyc - 0.68) / 0.32) * Math.PI) : 0;
        eHipDrop = squat * 0.34;
        eSpineX = squat * -0.45 + flex * 0.14;
        eHeadX = squat * 0.35 - flex * 0.1;
        eLThighX = squat * 1.08;
        eRThighX = squat * 1.08;
        eLShinX = -squat * 1.48;
        eRShinX = -squat * 1.48;
        eLArmX = squat * -1.45 - flex * 1.55;
        eRArmX = squat * -1.45 - flex * 1.55;
        eLArmZ = -0.25 - flex * 0.85;
        eRArmZ = 0.25 + flex * 0.85;
        eLForeX = -0.4 - flex * 1.15;
        eRForeX = -0.4 - flex * 1.15;
      } else if (activeEmote === 'salute') {
        const beat = Math.min(1, emT * 3.5);
        const pound = emT < 1.15 ? Math.abs(Math.sin(emT * 11)) : 0;
        eSpineX = 0.08 * beat;
        eHeadX = -0.05 * beat;
        eRArmX = emT < 1.15 ? -1.35 - pound * 0.25 : -2.18 * beat;
        eRArmZ = emT < 1.15 ? -0.35 : 0.45 * beat;
        eRForeX = emT < 1.15 ? -1.4 : -1.55 * beat;
        eLArmX = 0.06;
        eLArmZ = -0.08;
      } else if (activeEmote === 'dab') {
        const phaseD = emT % 2.2;
        const strike = phaseD < 0.65 ? phaseD / 0.65 : phaseD < 1.55 ? 1 : Math.max(0, 1 - (phaseD - 1.55) / 0.65);
        const wave = Math.sin(emT * 8.5) * (1 - strike);
        eRootY = strike > 0.85 && phaseD < 0.95 ? 0.12 : 0;
        eSpineY = -0.32 * strike;
        eSpineZ = 0.18 * strike;
        eHeadX = 0.42 * strike;
        eHeadY = 0.45 * strike;
        eRArmX = -1.65 * strike + wave * 0.5;
        eRArmZ = -0.82 * strike;
        eRForeX = -1.42 * strike;
        eLArmX = -1.92 * strike - wave * 0.5;
        eLArmZ = -0.95 * strike;
        eLForeX = -0.1 * strike;
        eLThighX = 0.22 * strike;
        eRThighX = -0.18 * strike;
        eLShinX = -0.34 * strike;
      }

      cloned.position.y = groundOffsetY + eRootY - (isNativeMhpRig ? 0 : eHipDrop);
      cloned.rotation.set(eRootTiltX, eRootYaw, eRootTiltZ);
      if (isNativeMhpRig) {
        const dEm = 15;
        if (hipsBone) {
          hipsBone.position.y = THREE.MathUtils.damp(hipsBone.position.y, hipsBaseY - eHipDrop, dEm, dt);
          hipsBone.rotation.set(0, 0, 0);
        }
        if (spineBone) {
          spineBone.rotation.x = THREE.MathUtils.damp(spineBone.rotation.x, eSpineX, dEm, dt);
          spineBone.rotation.y = THREE.MathUtils.damp(spineBone.rotation.y, eSpineY, dEm, dt);
          spineBone.rotation.z = THREE.MathUtils.damp(spineBone.rotation.z, eSpineZ, dEm, dt);
        }
        if (headBone) {
          headBone.rotation.x = THREE.MathUtils.damp(headBone.rotation.x, eHeadX, dEm, dt);
          headBone.rotation.y = THREE.MathUtils.damp(headBone.rotation.y, eHeadY, dEm, dt);
          headBone.rotation.z = THREE.MathUtils.damp(headBone.rotation.z, eHeadZ, dEm, dt);
        }
        if (leftUpperArmBone) {
          leftUpperArmBone.rotation.x = THREE.MathUtils.damp(leftUpperArmBone.rotation.x, eLArmX, dEm, dt);
          leftUpperArmBone.rotation.z = THREE.MathUtils.damp(leftUpperArmBone.rotation.z, eLArmZ * -rightSideSign, dEm, dt);
        }
        if (rightUpperArmBone) {
          rightUpperArmBone.rotation.x = THREE.MathUtils.damp(rightUpperArmBone.rotation.x, eRArmX, dEm, dt);
          rightUpperArmBone.rotation.z = THREE.MathUtils.damp(rightUpperArmBone.rotation.z, eRArmZ * -rightSideSign, dEm, dt);
        }
        if (leftForearmBone) leftForearmBone.rotation.x = THREE.MathUtils.damp(leftForearmBone.rotation.x, eLForeX, dEm, dt);
        if (rightForearmBone) rightForearmBone.rotation.x = THREE.MathUtils.damp(rightForearmBone.rotation.x, eRForeX, dEm, dt);
        if (leftThighBone) leftThighBone.rotation.x = THREE.MathUtils.damp(leftThighBone.rotation.x, eLThighX, dEm, dt);
        if (rightThighBone) rightThighBone.rotation.x = THREE.MathUtils.damp(rightThighBone.rotation.x, eRThighX, dEm, dt);
        if (leftShinBone) leftShinBone.rotation.x = THREE.MathUtils.damp(leftShinBone.rotation.x, eLShinX, dEm, dt);
        if (rightShinBone) rightShinBone.rotation.x = THREE.MathUtils.damp(rightShinBone.rotation.x, eRShinX, dEm, dt);
      } else {
        // Full-body axis-agnostic choreography for ALL external/custom mod GLBs during emotes (legs + spine + head + both arms)!
        hostGroup.updateMatrixWorld(true);
        applyHostSpaceBoneDelta(hostGroup, spineBone, eSpineX, eSpineY, eSpineZ, 1);
        applyHostSpaceBoneDelta(hostGroup, headBone, eHeadX, eHeadY, eHeadZ, 1);
        applyHostSpaceBoneDelta(hostGroup, leftThighBone, eLThighX, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, rightThighBone, eRThighX, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, leftShinBone, eLShinX, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, rightShinBone, eRShinX, 0, 0, 1);
        if (rightUpperArmBone && rightForearmBone && rightHand) {
          _extTargetHost.set(0.32 + eRArmZ * 0.42, 1.35 + Math.max(0, -eRArmX * 0.24) - eHipDrop, -0.24);
          _extPoleHost.set(0.7, -0.4, 0.35);
          solveExternalArmWorldIK(hostGroup, rightUpperArmBone, rightForearmBone, rightHand, _extTargetHost, _extPoleHost, 0.9);
        }
        if (leftUpperArmBone && leftForearmBone && leftHand) {
          _extTargetHost.set(-0.32 + eLArmZ * 0.42, 1.35 + Math.max(0, -eLArmX * 0.24) - eHipDrop, -0.24);
          _extPoleHost.set(-0.7, -0.4, 0.35);
          solveExternalArmWorldIK(hostGroup, leftUpperArmBone, leftForearmBone, leftHand, _extTargetHost, _extPoleHost, 0.9);
        }
      }
      return;
    } else if (cloned.rotation.x !== 0 || cloned.rotation.y !== 0 || cloned.rotation.z !== 0) {
      cloned.rotation.set(0, 0, 0);
    }

    // =========================================================================
    // EXTERNAL / IMPORTED MOD GLBs (Mixamo, VRM, RPM, Blender, Unreal, Biped, Static):
    // Full Axis-Agnostic Biomechanical Body Animator + Guaranteed Two-Handed Weapon Grip!
    // Every imported mod character gets complete Walk/Jog/Sprint/Crouch/Jump/Skydive/Parachute/
    // Loot/Reload/ADS/Fire animations AND physically touches & holds every equipped weapon!
    // =========================================================================
    if (!isNativeMhpRig) {
      const hasEmbeddedRun = Boolean(baseActions.Run);
      const hasEmbeddedWalk = Boolean(extWalkAction);
      const hasEmbeddedLocomotion = hasEmbeddedRun || hasEmbeddedWalk;
      const hasEmbeddedJump = Boolean(baseActions.Jump);

      if (state.air && hasEmbeddedJump) {
        switchExternalAction(baseActions.Jump, 0.14);
      } else if (state.moving && !state.inLobby && hasEmbeddedLocomotion) {
        if (!state.sprint && extWalkAction) {
          switchExternalAction(extWalkAction, 0.16);
          extWalkAction.setEffectiveTimeScale(Math.max(0.72, Math.min(1.25, speedSmooth > 0.05 ? speedSmooth * 1.15 : 1.0)));
        } else if (baseActions.Run) {
          switchExternalAction(baseActions.Run, 0.14);
          baseActions.Run.setEffectiveTimeScale(state.sprint ? 1.12 : 0.88);
        } else if (extWalkAction) {
          switchExternalAction(extWalkAction, 0.14);
          extWalkAction.setEffectiveTimeScale(state.sprint ? 1.38 : 1.0);
        }
      } else if (baseActions.Idle) {
        switchExternalAction(baseActions.Idle, 0.20);
        baseActions.Idle.setEffectiveTimeScale(state.inLobby ? 0.85 : 0.72);
      }

      // Use embedded motion-capture Idle/Walk/Run clips whenever available!
      // Only drive legs procedurally when no embedded clip covers the current state (crouch, air, skydive, parachute, roll, loot, or clip-less rig).
      const driveLegsProcedurally =
        !hasExternalEmbeddedAnim ||
        (state.moving && !hasEmbeddedLocomotion) ||
        (state.air && !hasEmbeddedJump) ||
        Boolean(state.crouched) ||
        Boolean(state.freefall) ||
        Boolean(state.parachuting) ||
        Boolean(state.landingRoll && state.landingRoll > 0.01) ||
        lootHoldTimer > 0.05;

      // Keep embedded arms intact during unarmed Idle/Walk/Run; take over arms with 2-Bone IK whenever armed or in procedural states.
      const driveArmsProcedurally =
        showWeapon ||
        driveLegsProcedurally ||
        Boolean(state.freefall) ||
        Boolean(state.parachuting) ||
        lootHoldTimer > 0.05;

      // Advance embedded AnimationMixer FIRST, then cleanly restore ALL bones for procedurally driven channels so ZERO stray tracks twist shins/feet/shoulders!
      mixer.update(dt);
      restoreExternalRestPose(driveLegsProcedurally, driveArmsProcedurally);

      const tExt = state.lobbyTime ?? walkCycleTime;
      const breathExt = Math.sin(tExt * 2.1);
      const weightExt = Math.sin(tExt * 0.72);
      const sCycleE = Math.sin(walkCycleTime);
      const cCycleE = Math.cos(walkCycleTime);
      const squashNormE = Math.min(1, Math.max(0, (state.landSquash ?? 0) / 0.34));
      const sqWaveE = !state.air && squashNormE > 0.01 ? Math.sin(squashNormE * Math.PI) : 0;
      const rollExt =
        state.landingRoll && state.landingRoll > 0
          ? Math.sin(Math.min(1, state.landingRoll / 0.55) * Math.PI)
          : 0;
      const crouchDrop = crouchBlend * 0.22;
      const moveBounce =
        driveLegsProcedurally && !state.inLobby && !state.air
          ? Math.abs(sCycleE) * (0.026 + sprintBlend * 0.020) * moveBlend
          : 0;

      // Target biomechanical channels (shared metric hostGroup axes: +X right, +Y up, -Z forward)
      let eSpineX = -0.02 + breathExt * 0.012;
      let eSpineY = 0;
      let eSpineZ = weightExt * 0.016;
      let eHeadX = -breathExt * 0.008;
      let eHeadY = state.inLobby ? Math.sin(tExt * 0.62) * 0.09 : 0;
      let eHeadZ = 0;
      let eLThighX = 0.04;
      let eRThighX = -0.04;
      let eLShinX = -0.08;
      let eRShinX = -0.06;
      let eLFootX = 0.03;
      let eRFootX = 0.04;
      let rootPitchE = 0;
      let rootRollE = 0;

      const hasSkeletonLimbs = Boolean(leftThighBone || rightThighBone || spineBone || rightUpperArmBone);

      if (state.freefall) {
        const fast = Boolean(state.divingFast);
        const steerX = THREE.MathUtils.clamp(state.parachuteSteerX ?? 0, -1, 1);
        const flutter = Math.sin(walkCycleTime * (fast ? 3.2 : 1.9)) * (fast ? 0.05 : 0.09);
        eSpineX = fast ? 0.16 : 0.2;
        eSpineZ = -steerX * 0.22;
        eHeadX = 0.42;
        eHeadY = -steerX * 0.25;
        eLThighX = fast ? -0.1 : -0.24 + flutter;
        eRThighX = fast ? -0.1 : -0.20 - flutter;
        eLShinX = fast ? -0.15 : -0.56;
        eRShinX = fast ? -0.15 : -0.50;
        rootPitchE = fast ? -0.95 : -0.58;
        rootRollE = -steerX * 0.26;
      } else if (state.parachuting) {
        const steerX = THREE.MathUtils.clamp(state.parachuteSteerX ?? 0, -1, 1);
        const steerZ = THREE.MathUtils.clamp(state.parachuteSteerZ ?? 0, -1, 1);
        const sway = Math.sin(walkCycleTime * 1.15);
        eSpineX = -0.05 + steerZ * 0.08;
        eSpineZ = -steerX * 0.1;
        eHeadX = 0.12;
        eHeadY = -steerX * 0.22;
        eLThighX = 0.30 + sway * 0.06;
        eRThighX = 0.20 - sway * 0.06;
        eLShinX = -0.44;
        eRShinX = -0.34;
        rootRollE = -steerX * 0.14;
      } else if (state.air) {
        const vy = state.vy ?? 0;
        const rising = vy > 1.8;
        eSpineX = rising ? -0.08 : -0.14;
        eHeadX = 0.10;
        eLThighX = rising ? 0.58 : 0.34;
        eRThighX = rising ? -0.20 : 0.18;
        eLShinX = rising ? -0.78 : -0.48;
        eRShinX = rising ? -0.36 : -0.38;
        eLFootX = THREE.MathUtils.clamp(-(eLThighX + eLShinX) * 0.42 - (rising ? 0.10 : 0.04), -0.26, 0.22);
        eRFootX = THREE.MathUtils.clamp(-(eRThighX + eRShinX) * 0.42 - (rising ? 0.08 : 0.04), -0.26, 0.22);
        rootPitchE = rising ? -0.06 : 0.05;
      } else if (rollExt > 0.02) {
        eSpineX = -0.44 * rollExt;
        eHeadX = 0.28 * rollExt;
        eLThighX = 0.78 * rollExt;
        eRThighX = 0.62 * rollExt;
        eLShinX = -1.05 * rollExt;
        eRShinX = -0.92 * rollExt;
        rootPitchE = -0.28 * rollExt;
      } else if (lootHoldTimer > 0.05) {
        const lp = Math.sin(Math.min(1, lootHoldTimer / 0.56) * Math.PI);
        eSpineX = -0.34 * lp;
        eHeadX = 0.24 * lp;
        eLThighX = 0.44 * lp;
        eRThighX = 0.32 * lp;
        eLShinX = -0.68 * lp;
        eRShinX = -0.52 * lp;
      } else {
        // Calibrated natural athletic Walk / Jog / Sprint stride (anatomical knee limits — never hyper-folded backwards!)
        const spdScaleE = Math.max(0.45, Math.min(1.48, speedSmooth > 0.05 ? speedSmooth : sprintBlend > 0.45 ? 1.18 : 0.78));
        const walkingBackE = forwardSmooth < -0.25;
        const swingDirE = walkingBackE ? -1 : 1;
        const strideAmpE = (0.42 + sprintBlend * 0.28) * (0.60 + spdScaleE * 0.42) * (1 - crouchBlend * 0.34);

        const idleLTh = 0.05 + crouchBlend * 0.58 + sqWaveE * 0.36;
        const idleRTh = -0.04 + crouchBlend * 0.52 + sqWaveE * 0.36;
        const idleLSh = THREE.MathUtils.clamp(-0.08 - crouchBlend * 0.94 - sqWaveE * 0.52, -1.28, -0.04);
        const idleRSh = THREE.MathUtils.clamp(-0.06 - crouchBlend * 0.88 - sqWaveE * 0.52, -1.28, -0.04);

        const walkLTh = (sCycleE >= 0 ? sCycleE * strideAmpE * 1.10 : sCycleE * strideAmpE * 0.84) + crouchBlend * 0.52 + sqWaveE * 0.28;
        const walkRTh = (-sCycleE >= 0 ? -sCycleE * strideAmpE * 1.10 : -sCycleE * strideAmpE * 0.84) + crouchBlend * 0.52 + sqWaveE * 0.28;
        const lSwingE = Math.max(0, cCycleE * swingDirE);
        const rSwingE = Math.max(0, -cCycleE * swingDirE);
        const lToeE = Math.max(0, -sCycleE * swingDirE);
        const rToeE = Math.max(0, sCycleE * swingDirE);
        const kneePeakE = (0.54 + sprintBlend * 0.34) * (0.64 + spdScaleE * 0.36) * (1 - crouchBlend * 0.32);
        const walkLSh = THREE.MathUtils.clamp(
          -(0.08 + lSwingE * kneePeakE + lToeE * (0.14 + sprintBlend * 0.12) + crouchBlend * 0.76 + sqWaveE * 0.38),
          -1.34,
          -0.04,
        );
        const walkRSh = THREE.MathUtils.clamp(
          -(0.08 + rSwingE * kneePeakE + rToeE * (0.14 + sprintBlend * 0.12) + crouchBlend * 0.76 + sqWaveE * 0.38),
          -1.34,
          -0.04,
        );

        eLThighX = THREE.MathUtils.lerp(idleLTh, walkLTh, moveBlend);
        eRThighX = THREE.MathUtils.lerp(idleRTh, walkRTh, moveBlend);
        eLShinX = THREE.MathUtils.clamp(THREE.MathUtils.lerp(idleLSh, walkLSh, moveBlend), -1.34, -0.04);
        eRShinX = THREE.MathUtils.clamp(THREE.MathUtils.lerp(idleRSh, walkRSh, moveBlend), -1.34, -0.04);
        const footLevelFactor = 0.48 + crouchBlend * 0.44;
        eLFootX = THREE.MathUtils.clamp(-(eLThighX + eLShinX) * footLevelFactor, -0.32, 0.44);
        eRFootX = THREE.MathUtils.clamp(-(eRThighX + eRShinX) * footLevelFactor, -0.32, 0.44);

        const turnBankE = THREE.MathUtils.clamp(-turnSmooth * 0.048, -0.14, 0.14);
        const forwardLeanE = walkingBackE ? 0.06 * moveBlend : (-0.06 - sprintBlend * 0.13) * moveBlend;
        eSpineX = forwardLeanE + breathExt * 0.012 * (1 - moveBlend * 0.5) - crouchBlend * 0.14 - sqWaveE * 0.12 + recoilKick * 0.05;
        eSpineY = moveBlend * (sCycleE * (0.06 + sprintBlend * 0.05) + strafeSmooth * 0.14) + (state.ads || state.firing ? -0.12 : 0);
        eSpineZ = moveBlend * (-strafeSmooth * 0.048 + turnBankE) + (1 - moveBlend) * weightExt * 0.018;
        eHeadX = -forwardLeanE * 0.7 + crouchBlend * 0.10;
        eHeadY = THREE.MathUtils.clamp(-turnSmooth * 0.08, -0.30, 0.30) + (state.ads || state.firing ? 0.10 : state.inLobby ? Math.sin(tExt * 0.62) * 0.09 : 0);
        eHeadZ = -eSpineZ * 0.45;

        // Dynamic root motion fallback for static (0-bone) mod meshes so even unrigged mods feel responsive & alive!
        if (!hasSkeletonLimbs) {
          rootPitchE = forwardLeanE * 0.85 - crouchBlend * 0.09 + recoilKick * 0.06;
          rootRollE = moveBlend * (sCycleE * (0.04 + sprintBlend * 0.03) - strafeSmooth * 0.07) + turnBankE * 0.75;
        }
      }

      // Smooth exponential damping across external procedural channels (zero jitter!)
      const extLegDamp = state.air ? 15 : 17;
      const extBodyDamp = state.firing || state.ads ? 18 : 13;
      curLThighX = THREE.MathUtils.damp(curLThighX, eLThighX, extLegDamp, dt);
      curRThighX = THREE.MathUtils.damp(curRThighX, eRThighX, extLegDamp, dt);
      curLShinX = THREE.MathUtils.damp(curLShinX, eLShinX, extLegDamp, dt);
      curRShinX = THREE.MathUtils.damp(curRShinX, eRShinX, extLegDamp, dt);
      curLFootX = THREE.MathUtils.damp(curLFootX, eLFootX, extLegDamp, dt);
      curRFootX = THREE.MathUtils.damp(curRFootX, eRFootX, extLegDamp, dt);
      curSpineX = THREE.MathUtils.damp(curSpineX, eSpineX, extBodyDamp, dt);
      curSpineY = THREE.MathUtils.damp(curSpineY, eSpineY, extBodyDamp, dt);
      curSpineZ = THREE.MathUtils.damp(curSpineZ, eSpineZ, extBodyDamp, dt);
      curHeadX = THREE.MathUtils.damp(curHeadX, eHeadX, extBodyDamp, dt);
      curHeadY = THREE.MathUtils.damp(curHeadY, eHeadY, extBodyDamp, dt);
      curHeadZ = THREE.MathUtils.damp(curHeadZ, eHeadZ, extBodyDamp, dt);

      cloned.position.y = groundOffsetY - crouchDrop - rollExt * 0.28 - sqWaveE * 0.14 + moveBounce;
      cloned.rotation.set(rootPitchE, 0, rootRollE);
      if (!hasSkeletonLimbs) {
        const breathScaleY = 1 + breathExt * 0.008 - crouchBlend * 0.12 - sqWaveE * 0.08;
        cloned.scale.set(1 + crouchBlend * 0.04, breathScaleY, 1 + crouchBlend * 0.04);
      }

      hostGroup.updateMatrixWorld(true);
      if (driveLegsProcedurally) {
        applyHostSpaceBoneDelta(hostGroup, leftThighBone, curLThighX, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, rightThighBone, curRThighX, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, leftShinBone, curLShinX, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, rightShinBone, curRShinX, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, leftFootBone, curLFootX, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, rightFootBone, curRFootX, 0, 0, 1);
        applyHostSpaceBoneDelta(hostGroup, spineBone, curSpineX, curSpineY * 0.55, curSpineZ, 1);
        if (chestBone && chestBone !== spineBone) {
          applyHostSpaceBoneDelta(hostGroup, chestBone, curSpineX * 0.35, curSpineY * 0.45, curSpineZ * 0.4, 1);
        }
        applyHostSpaceBoneDelta(hostGroup, headBone, curHeadX, curHeadY, curHeadZ, 1);
        // Refresh only the cloned skeletal hierarchy (skip traversing weapon/canopy subtrees twice)
        cloned.updateMatrixWorld(true);
      }

      // Measure actual shoulder height/side in hostGroup metric space once for natural arm/weapon proportions
      _extInvHost.copy(hostGroup.matrixWorld).invert();
      let shoulderSide = 1;
      let measuredShoulderY = 1.40 - crouchDrop;
      if (rightUpperArmBone) {
        rightUpperArmBone.getWorldPosition(_extShPos).applyMatrix4(_extInvHost);
        if (Math.abs(_extShPos.x) > 0.03) {
          shoulderSide = _extShPos.x >= 0 ? 1 : -1;
        }
        if (_extShPos.y > 0.72 && _extShPos.y < 1.75) {
          measuredShoulderY = _extShPos.y;
        }
      }

      if (state.parachuting) {
        const steerX = state.parachuteSteerX ?? 0;
        const pullL = Math.max(0, -steerX) * 0.16;
        const pullR = Math.max(0, steerX) * 0.16;
        if (rightUpperArmBone && rightForearmBone && rightHand) {
          _extTargetHost.set(0.32 * shoulderSide, measuredShoulderY + 0.54 - pullR, 0.04);
          _extPoleHost.set(0.62 * shoulderSide, 1.50, -0.35);
          solveExternalArmWorldIK(hostGroup, rightUpperArmBone, rightForearmBone, rightHand, _extTargetHost, _extPoleHost, 0.95);
        }
        if (leftUpperArmBone && leftForearmBone && leftHand) {
          _extTargetHost.set(-0.32 * shoulderSide, measuredShoulderY + 0.54 - pullL, 0.04);
          _extPoleHost.set(-0.62 * shoulderSide, 1.50, -0.35);
          solveExternalArmWorldIK(hostGroup, leftUpperArmBone, leftForearmBone, leftHand, _extTargetHost, _extPoleHost, 0.95);
        }
        return;
      }

      if (state.freefall) {
        const fast = Boolean(state.divingFast);
        const flutter = Math.sin(walkCycleTime * (fast ? 3.2 : 1.9)) * 0.06;
        if (rightUpperArmBone && rightForearmBone && rightHand) {
          _extTargetHost.set((fast ? 0.34 : 0.72) * shoulderSide, fast ? 0.88 : measuredShoulderY + 0.04 + flutter, fast ? 0.16 : 0.08);
          _extPoleHost.set(0.75 * shoulderSide, 1.1, 0.45);
          solveExternalArmWorldIK(hostGroup, rightUpperArmBone, rightForearmBone, rightHand, _extTargetHost, _extPoleHost, 0.92);
        }
        if (leftUpperArmBone && leftForearmBone && leftHand) {
          _extTargetHost.set((fast ? -0.34 : -0.72) * shoulderSide, fast ? 0.88 : measuredShoulderY + 0.04 - flutter, fast ? 0.16 : 0.08);
          _extPoleHost.set(-0.75 * shoulderSide, 1.1, 0.45);
          solveExternalArmWorldIK(hostGroup, leftUpperArmBone, leftForearmBone, leftHand, _extTargetHost, _extPoleHost, 0.92);
        }
        return;
      }

      if (lootHoldTimer > 0.05) {
        const lp = Math.sin(Math.min(1, lootHoldTimer / 0.56) * Math.PI);
        if (rightUpperArmBone && rightForearmBone && rightHand) {
          _extTargetHost.set(0.14 * shoulderSide, measuredShoulderY - 0.35 - lp * 0.42, -0.36 - lp * 0.14);
          _extPoleHost.set(0.60 * shoulderSide, -0.35, 0.40);
          solveExternalArmWorldIK(hostGroup, rightUpperArmBone, rightForearmBone, rightHand, _extTargetHost, _extPoleHost, 0.94);
        }
        if (leftUpperArmBone && leftForearmBone && leftHand) {
          _extTargetHost.set(-0.20 * shoulderSide, measuredShoulderY - 0.44 - lp * 0.16, -0.20);
          _extPoleHost.set(-0.60 * shoulderSide, -0.45, 0.40);
          solveExternalArmWorldIK(hostGroup, leftUpperArmBone, leftForearmBone, leftHand, _extTargetHost, _extPoleHost, 0.85);
        }
        return;
      }

      // Unarmed arms: when embedded Idle/Walk/Run clip is active, let the real mocap arm animation play untouched!
      // Otherwise drive natural athletic arms (relaxed by hips in idle, bent ~80° pumping front-to-back in sprint — NEVER airplane sideways!).
      if (!showWeapon) {
        if (!driveArmsProcedurally) {
          return;
        }
        const armSwing = sCycleE * (0.20 + sprintBlend * 0.14) * moveBlend;
        const idleHandY = measuredShoulderY - 0.54;
        const runHandY = measuredShoulderY - 0.34 + sprintBlend * 0.04;
        const baseHandY = THREE.MathUtils.lerp(idleHandY, runHandY, moveBlend);
        const baseHandZ = THREE.MathUtils.lerp(-0.03, -0.18, moveBlend);
        if (rightUpperArmBone && rightForearmBone && rightHand) {
          _extTargetHost.set(
            0.21 * shoulderSide,
            baseHandY + Math.max(0, -armSwing) * 0.18,
            baseHandZ + armSwing,
          );
          _extPoleHost.set(0.24 * shoulderSide, -0.52, 0.84);
          solveExternalArmWorldIK(hostGroup, rightUpperArmBone, rightForearmBone, rightHand, _extTargetHost, _extPoleHost, 0.90);
        }
        if (leftUpperArmBone && leftForearmBone && leftHand) {
          _extTargetHost.set(
            -0.21 * shoulderSide,
            baseHandY + Math.max(0, armSwing) * 0.18,
            baseHandZ - armSwing,
          );
          _extPoleHost.set(-0.24 * shoulderSide, -0.52, 0.84);
          solveExternalArmWorldIK(hostGroup, leftUpperArmBone, leftForearmBone, leftHand, _extTargetHost, _extPoleHost, 0.90);
        }
        return;
      }

      // =========================================================================
      // GUARANTEED TWO-HANDED WEAPON GRIP ("TOCA NAS ARMAS") FOR ALL MOD SKINS
      // Compute clean 1:1 metric weapon pose in hostGroup space (forward = -Z),
      // solve right wrist -> pistol grip (_extGripLocal), lock gunSocket dead-center,
      // solve left wrist -> forward handguard (_extGuardLocal — zero mag clipping!),
      // then orient BOTH wrists & curl ALL finger bones tightly around the weapon!
      // =========================================================================
      const isReloading = Boolean(state.reloading);
      const rProg = THREE.MathUtils.clamp(state.reloadProgress ?? 0, 0, 1);
      const reloadTilt = isReloading ? Math.sin(rProg * Math.PI) : 0;

      let wRx = -0.08 + breathExt * 0.010;
      let wRy = 0.32;
      let wRz = -0.04;
      let anchorX = 0.16;
      let anchorY = measuredShoulderY - 0.25 + moveBounce;
      let anchorZ = -0.34;

      if (state.inLobby && !state.air) {
        const cyc = tExt % 10.4;
        const aimPhase = cyc > 3.5 && cyc < 6.5 ? Math.sin(((cyc - 3.5) / 3.0) * Math.PI) : 0;
        const inspectPhase = cyc > 6.8 && cyc < 9.4 ? Math.sin(((cyc - 6.8) / 2.6) * Math.PI) : 0;
        wRx = THREE.MathUtils.lerp(-0.07, 0.01, aimPhase) + inspectPhase * 0.06 + breathExt * 0.010;
        wRy = THREE.MathUtils.lerp(0.54, 0.18, aimPhase) + inspectPhase * 0.20;
        wRz = THREE.MathUtils.lerp(-0.04, 0.02, aimPhase) + inspectPhase * 0.18;
        anchorX = THREE.MathUtils.lerp(0.15, 0.13, aimPhase);
        anchorY = measuredShoulderY - THREE.MathUtils.lerp(0.25, 0.15, aimPhase) + breathExt * 0.007;
        anchorZ = THREE.MathUtils.lerp(-0.34, -0.37, aimPhase);
      } else if (isReloading) {
        wRx = 0.20 * reloadTilt - 0.05;
        wRy = 0.56 * reloadTilt + 0.20;
        wRz = 0.30 * reloadTilt;
        anchorX = 0.15;
        anchorY = measuredShoulderY - 0.22 + moveBounce + reloadTilt * 0.04;
        anchorZ = -0.33;
      } else if (state.ads || state.firing) {
        const kickZ = recoilKick * 0.036;
        const kickPitch = recoilKick * 0.088;
        wRx = 0.015 + kickPitch;
        wRy = 0.08;
        wRz = 0;
        anchorX = 0.13;
        anchorY = measuredShoulderY - 0.14 + moveBounce;
        anchorZ = -0.37 + kickZ;
      } else if (state.moving && state.sprint) {
        const s = sCycleE;
        wRx = -0.14 + s * 0.04;
        wRy = 0.60 + s * 0.06;
        wRz = -0.05;
        anchorX = 0.12 + s * 0.018;
        anchorY = measuredShoulderY - 0.28 + moveBounce;
        anchorZ = -0.34;
      } else if (state.moving) {
        const s = sCycleE;
        wRx = -0.07 + s * 0.022;
        wRy = 0.28 + s * 0.035;
        wRz = -0.03;
        anchorX = 0.16 + s * 0.01;
        anchorY = measuredShoulderY - 0.24 + moveBounce;
        anchorZ = -0.34;
      }

      const dampExt = state.firing || state.ads ? 24 : 14;
      curRx = THREE.MathUtils.damp(curRx, wRx, dampExt, dt);
      curRy = THREE.MathUtils.damp(curRy, wRy, dampExt, dt);
      curRz = THREE.MathUtils.damp(curRz, wRz, dampExt, dt);

      _extGunEuler.set(curRx, curRy, curRz, 'YXZ');
      _extGunTargetQ.setFromEuler(_extGunEuler);
      const gunScale = 0.86;
      anchorY = THREE.MathUtils.clamp(anchorY, 0.74, 1.48);
      anchorX = shoulderSide * Math.abs(anchorX);

      // Step 1: Bring Right Wrist onto the weapon pistol grip target using axis-agnostic 2-bone World IK
      _extTargetHost.set(anchorX, anchorY, anchorZ);
      _extPoleHost.set(0.62 * shoulderSide, -0.68, 0.44);

      const solvedRightArm = solveExternalArmWorldIK(
        hostGroup,
        rightUpperArmBone,
        rightForearmBone,
        rightHand,
        _extTargetHost,
        _extPoleHost,
        0.98,
      );

      // Step 2: Read live Right Wrist position in 1:1 metric hostGroup space and snap the weapon pistol grip DEAD-CENTER into the hand!
      let hasTrackedHand = false;
      const handAnchorBone = rightHand ?? rightForearmBone;
      if (handAnchorBone) {
        handAnchorBone.updateWorldMatrix(true, false);
        hostGroup.updateWorldMatrix(true, false);
        _extInvHost.copy(hostGroup.matrixWorld).invert();
        handAnchorBone.getWorldPosition(_extHandInHost).applyMatrix4(_extInvHost);
        if (
          Number.isFinite(_extHandInHost.x) &&
          Number.isFinite(_extHandInHost.y) &&
          Number.isFinite(_extHandInHost.z) &&
          Math.abs(_extHandInHost.x) < 0.95 &&
          _extHandInHost.y > 0.3 &&
          _extHandInHost.y < 1.75 &&
          Math.abs(_extHandInHost.z) < 0.95
        ) {
          hasTrackedHand = true;
        }
      }

      if (!hasTrackedHand) {
        _extHandInHost.copy(_extTargetHost);
      }

      // Position gunSocket so gun's pistol grip (_extGripLocal) locks cleanly into the mod's right palm (zero magazine clipping!)
      _extGripOffset.copy(_extGripLocal).multiplyScalar(gunScale).applyQuaternion(_extGunTargetQ);
      gunSocket.quaternion.copy(_extGunTargetQ);
      gunSocket.scale.setScalar(gunScale);
      gunSocket.position.copy(_extHandInHost).sub(_extGripOffset);
      gunSocket.updateMatrix();

      // Orient Right Wrist toward trigger guard / receiver & curl right fingers inward around pistol grip
      _extTargetHost.set(0, -0.055, 0.06).applyMatrix4(gunSocket.matrix);
      _extPoleHost.set(0, -0.125, 0.135).applyMatrix4(gunSocket.matrix);
      applyExternalHandGripPose(hostGroup, rightHand, rightFingerBones, _extTargetHost, 0.92, _extPoleHost);

      // Step 3: Bring Left Wrist cleanly onto the forward rifle handguard/foregrip (completely clear of magazine!)
      if (leftUpperArmBone && leftForearmBone && leftHand) {
        if (isReloading) {
          const guardPos = _extTargetHost.copy(_extGuardLocal).applyMatrix4(gunSocket.matrix);
          let leftCurl = 0.88;
          if (rProg < 0.42) {
            const p = rProg / 0.42;
            const pouchX = -0.22 * shoulderSide;
            const pouchY = Math.max(0.72, anchorY - 0.34);
            const pouchZ = -0.06;
            guardPos.set(
              THREE.MathUtils.lerp(guardPos.x, pouchX, p),
              THREE.MathUtils.lerp(guardPos.y, pouchY, p),
              THREE.MathUtils.lerp(guardPos.z, pouchZ, p),
            );
            leftCurl = THREE.MathUtils.lerp(0.88, 0.42, p);
          } else if (rProg < 0.8) {
            const p = (rProg - 0.42) / 0.38;
            const magWellX = gunSocket.position.x;
            const magWellY = gunSocket.position.y - 0.12;
            const magWellZ = gunSocket.position.z - 0.05;
            guardPos.set(
              THREE.MathUtils.lerp(-0.22 * shoulderSide, magWellX, p),
              THREE.MathUtils.lerp(Math.max(0.72, anchorY - 0.34), magWellY, p),
              THREE.MathUtils.lerp(-0.06, magWellZ, p),
            );
            leftCurl = 0.80;
          }
          _extPoleHost.set(-0.62 * shoulderSide, -0.68, 0.44);
          solveExternalArmWorldIK(hostGroup, leftUpperArmBone, leftForearmBone, leftHand, guardPos, _extPoleHost, 0.95);
          applyExternalHandGripPose(hostGroup, leftHand, leftFingerBones, guardPos, leftCurl, guardPos);
        } else if (solvedRightArm || hasTrackedHand) {
          _extTargetHost.copy(_extGuardLocal).applyMatrix4(gunSocket.matrix);
          _extPoleHost.set(-0.62 * shoulderSide, -0.68, 0.44);
          solveExternalArmWorldIK(
            hostGroup,
            leftUpperArmBone,
            leftForearmBone,
            leftHand,
            _extTargetHost,
            _extPoleHost,
            0.96,
          );
          // Orient Left Wrist along the forward barrel/handguard & curl left fingers inward around the foregrip!
          _extTargetHost.set(0, -0.015, -0.44).applyMatrix4(gunSocket.matrix);
          _extPoleHost.set(0, -0.025, -0.32).applyMatrix4(gunSocket.matrix);
          applyExternalHandGripPose(hostGroup, leftHand, leftFingerBones, _extTargetHost, 0.88, _extPoleHost);
        }
      }
      return;
    }

    // Reset channels so additive offsets never accumulate across frames
    if (hipsBone) {
      hipsBone.position.y = hipsBaseY;
      hipsBone.rotation.set(0, 0, 0);
    }
    if (spineBone) spineBone.rotation.set(0, 0, 0);
    if (chestBone) chestBone.rotation.set(0, 0, 0);
    if (headBone) headBone.rotation.set(0, 0, 0);
    if (leftFootBone) leftFootBone.rotation.set(0, 0, 0);
    if (rightFootBone) rightFootBone.rotation.set(0, 0, 0);

    mixer.update(dt);

    // Unified Damped Biomechanical Full-Body Solver (Lobby + Player Match + Bots + Remote Players)
    const sCycle = Math.sin(walkCycleTime);
    const cCycle = Math.cos(walkCycleTime);
    const bounce2 = Math.cos(walkCycleTime * 2);
    const squashNorm = Math.min(1, Math.max(0, (state.landSquash ?? 0) / 0.34));
    let sqWave = !state.air && squashNorm > 0.01 ? Math.sin(squashNorm * Math.PI) : 0;

    // Lobby entry touchdown knee-compression recovery wave (smooth planted landing!)
    if (state.inLobby && state.lobbyState === 'entering' && !state.air) {
      const stT = state.lobbyStateTime ?? 0;
      if (stT >= 0.62 && stT <= 1.28) {
        const landP = (stT - 0.62) / 0.66;
        sqWave = Math.max(sqWave, Math.sin(landP * Math.PI) * 0.92);
      }
    }

    const tClock = state.lobbyTime ?? walkCycleTime;
    const breathPrimary = Math.sin(tClock * 2.05);
    const breathSubtle = Math.sin(tClock * 4.1) * 0.22;
    const breath = breathPrimary + breathSubtle;
    const weightShift = Math.sin(tClock * 0.68);

    // Target biomechanical bone values
    let tHipY = hipsBaseY;
    let tHipRx = 0;
    let tHipRy = 0;
    let tHipRz = 0;
    let tLThighX = 0.09;
    let tRThighX = -0.07;
    let tLThighZ = 0.025 * rightSideSign;
    let tRThighZ = -0.025 * rightSideSign;
    let tLShinX = -0.14;
    let tRShinX = -0.09;
    let tLFootX = 0.05;
    let tRFootX = 0.14;
    let tSpineX = 0;
    let tSpineY = 0;
    let tSpineZ = 0;
    let tChestY = 0;
    let tChestZ = 0;
    let tHeadX = 0;
    let tHeadY = 0;
    let tHeadZ = 0;
    let tLArmX = 0.08;
    let tLArmZ = -0.15 * rightSideSign;
    let tRArmX = -0.06;
    let tRArmZ = 0.15 * rightSideSign;
    let tLForeX = 0.24;
    let tRForeX = 0.24;

    if (state.freefall) {
      // Authentic Free Fire Skydive: Wide Aerodynamic Arch Glide vs Bullet Fast-Dive (Acelerar)
      const fast = Boolean(state.divingFast);
      const steerX = THREE.MathUtils.clamp(state.parachuteSteerX ?? 0, -1, 1);
      const flutter = Math.sin(walkCycleTime * (fast ? 3.4 : 1.85)) * (fast ? 0.05 : 0.10);
      const kick = Math.sin(walkCycleTime * (fast ? 4.2 : 2.3)) * (fast ? 0.06 : 0.14);
      if (fast) {
        // Head-first bullet dive: arms tucked tight back along ribs, legs straight together
        tHipRx = 0.08;
        tHipRz = -steerX * 0.16 + flutter * 0.25;
        tLThighX = -0.10 + kick * 0.5;
        tRThighX = -0.10 - kick * 0.5;
        tLShinX = -0.14;
        tRShinX = -0.14;
        tLFootX = -0.32;
        tRFootX = -0.32;
        tLArmX = -0.22 + flutter;
        tLArmZ = -0.26 * rightSideSign;
        tRArmX = -0.22 - flutter;
        tRArmZ = 0.26 * rightSideSign;
        tLForeX = 0.16;
        tRForeX = 0.16;
        tSpineX = 0.16;
        tHeadX = 0.42;
        tHeadY = -steerX * 0.22;
      } else {
        // Spread-eagle Free Fire skydive glide with banking wind flutter
        tHipRx = 0.22;
        tHipRz = -steerX * 0.22 + flutter * 0.35;
        tLThighX = -0.28 + kick;
        tRThighX = -0.24 - kick;
        tLThighZ = 0.16 * rightSideSign;
        tRThighZ = -0.16 * rightSideSign;
        tLShinX = -0.62 + kick * 0.4;
        tRShinX = -0.58 - kick * 0.4;
        tLFootX = -0.26;
        tRFootX = -0.26;
        tLArmX = 0.24 + flutter - steerX * 0.18;
        tLArmZ = -1.12 * rightSideSign;
        tRArmX = 0.24 - flutter + steerX * 0.18;
        tRArmZ = 1.12 * rightSideSign;
        tLForeX = 0.48;
        tRForeX = 0.48;
        tSpineX = 0.18;
        tHeadX = 0.48;
        tHeadY = -steerX * 0.28;
      }
    } else if (state.parachuting) {
      // Authentic Free Fire Parachute Hang: BOTH hands raised high gripping the steering risers,
      // smooth deploy jerk settle, banking legs & alternating toggle pull when turning!
      const steerX = THREE.MathUtils.clamp(state.parachuteSteerX ?? 0, -1, 1);
      const steerZ = THREE.MathUtils.clamp(state.parachuteSteerZ ?? 0, -1, 1);
      const openT = state.parachuteOpenT ?? 1;
      const openSnap = openT < 0.75 ? Math.sin((openT / 0.75) * Math.PI) : 0;
      const sway = Math.sin(walkCycleTime * 1.15);
      const pullL = Math.max(0, -steerX);
      const pullR = Math.max(0, steerX);

      tHipY = hipsBaseY + openSnap * 0.06;
      tHipRx = 0.10 - steerZ * 0.12 - openSnap * 0.18;
      tHipRz = -steerX * 0.14 + sway * 0.03;
      tSpineX = -0.06 + steerZ * 0.08;
      tSpineZ = -steerX * 0.09;
      tHeadX = 0.14;
      tHeadY = -steerX * 0.26;

      // Suspended legs hanging naturally under the harness with gentle air swing
      tLThighX = 0.34 - steerZ * 0.16 + sway * 0.06 + openSnap * 0.22;
      tRThighX = 0.20 - steerZ * 0.14 - sway * 0.06 + openSnap * 0.14;
      tLThighZ = 0.06 * rightSideSign;
      tRThighZ = -0.06 * rightSideSign;
      tLShinX = -0.46 - sway * 0.05;
      tRShinX = -0.34 + sway * 0.05;
      tLFootX = -0.18;
      tRFootX = -0.16;

      // Both hands raised high overhead holding the left & right parachute steering toggles!
      tLArmX = 2.66 - pullL * 0.34 + openSnap * 0.12;
      tLArmZ = (-0.20 - pullL * 0.12) * rightSideSign;
      tRArmX = 2.66 - pullR * 0.34 + openSnap * 0.12;
      tRArmZ = (0.20 + pullR * 0.12) * rightSideSign;
      tLForeX = 0.28 + pullL * 0.36;
      tRForeX = 0.28 + pullR * 0.36;
    } else if (state.air) {
      // Dynamic athletic jump arc driven by vertical velocity (anatomically neutral ankles — zero foot inversion/clipping!)
      const vy = state.vy ?? 0;
      const rising = vy > 1.8;
      const falling = vy < -1.8;
      tHipY = hipsBaseY + (rising ? 0.035 : falling ? -0.02 : 0.015);
      tHipRx = rising ? -0.12 : falling ? -0.18 : -0.15;
      tHipRy = rising ? 0.06 * rightSideSign : -0.04 * rightSideSign;
      tLThighX = rising ? 0.74 : falling ? 0.38 : 0.56;
      tRThighX = rising ? -0.24 : falling ? 0.22 : 0.12;
      tLShinX = rising ? -1.04 : falling ? -0.56 : -0.82;
      tRShinX = rising ? -0.46 : falling ? -0.42 : -0.62;
      // Keep boots aligned smoothly along shin trajectory with gentle athletic plantar-flexion (never twisted or bent into shin!)
      tLFootX = THREE.MathUtils.clamp(-(tLThighX + tLShinX) * 0.46 - (rising ? 0.12 : 0.04), -0.32, 0.24);
      tRFootX = THREE.MathUtils.clamp(-(tRThighX + tRShinX) * 0.46 - (rising ? 0.10 : 0.04), -0.32, 0.24);
      tSpineX = rising ? -0.10 : -0.16;
      tHeadX = rising ? 0.08 : 0.15;
      tLArmX = rising ? 0.68 : 0.34;
      tLArmZ = -0.40 * rightSideSign;
      tRArmX = rising ? -0.36 : 0.30;
      tRArmZ = 0.40 * rightSideSign;
      tLForeX = 0.46;
      tRForeX = 0.44;
    } else if (state.landingRoll && state.landingRoll > 0.01) {
      // Authentic Free Fire Touchdown Tactical Crouch-Roll Absorb -> Instant Ready Recovery!
      const pRoll = Math.sin(Math.min(1, state.landingRoll / 0.55) * Math.PI);
      tHipY = hipsBaseY - pRoll * 0.34;
      tHipRx = -0.48 * pRoll;
      tHipRz = 0.16 * pRoll;
      tSpineX = -0.46 * pRoll;
      tSpineY = 0.22 * pRoll;
      tHeadX = 0.36 * pRoll;
      tLThighX = 0.98 * pRoll + 0.1;
      tRThighX = 0.72 * pRoll - 0.08;
      tLShinX = Math.max(-1.42, -1.32 * pRoll - 0.10);
      tRShinX = Math.max(-1.42, -1.12 * pRoll - 0.08);
      tLFootX = THREE.MathUtils.clamp(-(tLThighX + tLShinX) * 0.75, -0.32, 0.44);
      tRFootX = THREE.MathUtils.clamp(-(tRThighX + tRShinX) * 0.75, -0.32, 0.44);
      tLArmX = 1.12 * pRoll;
      tLArmZ = -0.32 * rightSideSign;
      tRArmX = 0.85 * pRoll;
      tRArmZ = 0.42 * rightSideSign;
      tLForeX = 0.78 * pRoll;
      tRForeX = 0.72 * pRoll;
    } else {
      // Grounded state: smooth continuous blend between Planted Athletic Idle <-> 3-Gear Walk/Jog/Sprint!
      const spdScale = Math.max(0.35, Math.min(1.52, speedSmooth > 0.05 ? speedSmooth : sprintBlend > 0.45 ? 1.24 : 0.75));
      const walkingBack = forwardSmooth < -0.25;
      const swingDir = walkingBack ? -1 : 1;
      const strideAmp = (0.50 + sprintBlend * 0.42) * (0.56 + spdScale * 0.46) * (1 - crouchBlend * 0.38);

      // Idle planted athletic stance (feet firmly flat on floor, subtle organic weight transfer & anatomical crouch!)
      const idleHipY = hipsBaseY - 0.004 + breath * 0.004 - crouchBlend * 0.25 - sqWave * 0.16;
      const idleHipRx = -0.02 - crouchBlend * 0.12 - sqWave * 0.08;
      const idleHipRy = (state.inLobby ? 0.16 : showWeapon ? 0.12 : 0.04) * rightSideSign + weightShift * 0.03;
      const idleHipRz = weightShift * 0.022;

      // Subtle grounded turn-in-place & sharp-reversal athletic pivot plant (lowers center of gravity & plants feet smoothly)
      const turnWeight = Math.max(!state.moving ? Math.min(1, Math.abs(turnSmooth) * 0.26) : 0, pivotSmooth);
      const turnStep = turnWeight > 0.04 ? Math.sin(turnStepPhase) * (0.095 + pivotSmooth * 0.14) * turnWeight : 0;
      const pivotPlant = pivotSmooth * 0.85;

      const idleLThigh = (state.inLobby ? 0.12 : 0.08) + weightShift * 0.02 + crouchBlend * 0.64 + sqWave * 0.42 + pivotPlant * 0.24 + turnStep;
      const idleRThigh = (state.inLobby ? -0.09 : -0.07) - weightShift * 0.02 + crouchBlend * 0.56 + sqWave * 0.42 + pivotPlant * 0.22 - turnStep;
      const idleLShin = THREE.MathUtils.clamp(
        -(state.inLobby ? 0.15 : 0.11) - Math.max(0, weightShift) * 0.03 - crouchBlend * 1.12 - sqWave * 0.66 - pivotPlant * 0.42 - Math.max(0, turnStep) * 0.52,
        -1.38,
        -0.05,
      );
      const idleRShin = THREE.MathUtils.clamp(
        -(state.inLobby ? 0.09 : 0.08) - Math.max(0, -weightShift) * 0.03 - crouchBlend * 1.02 - sqWave * 0.66 - pivotPlant * 0.40 - Math.max(0, -turnStep) * 0.52,
        -1.38,
        -0.05,
      );
      // Plant boot soles 100% level on ground during idle & crouch (zero toe-clipping!)
      const idleLFoot = THREE.MathUtils.clamp(-(idleLThigh + idleLShin), -0.34, 0.52);
      const idleRFoot = THREE.MathUtils.clamp(-(idleRThigh + idleRShin), -0.34, 0.52);

      // 3-Gear Biomechanical Walk / Jog / Sprint Cycle synced 1:1 with ground speed
      const strideDrop = Math.abs(sCycle) * strideAmp * 0.048;
      const moveBob = bounce2 * (0.018 + sprintBlend * 0.032) * Math.min(1.35, spdScale) - strideDrop - sprintBlend * 0.022;
      const walkHipY = Math.max(0.52, hipsBaseY + moveBob - crouchBlend * 0.24 - sqWave * 0.15 - pivotPlant * 0.055);
      const turnBank = Math.max(-0.18, Math.min(0.18, -turnSmooth * (0.048 + pivotSmooth * 0.028) * (0.5 + sprintBlend * 0.5)));
      const walkHipRx = (walkingBack ? 0.05 : -0.06) - sprintBlend * 0.13 - crouchBlend * 0.11 - pivotPlant * 0.05;
      const walkHipRy = -sCycle * (0.09 + sprintBlend * 0.085) - strafeSmooth * 0.22 * rightSideSign;
      const walkHipRz = cCycle * (0.032 + sprintBlend * 0.028) + strafeSmooth * 0.075 * rightSideSign + turnBank;

      const walkLThigh = (sCycle >= 0 ? sCycle * strideAmp * 1.14 : sCycle * strideAmp * 0.88) + crouchBlend * 0.58 + sqWave * 0.34;
      const walkRThigh = (-sCycle >= 0 ? -sCycle * strideAmp * 1.14 : -sCycle * strideAmp * 0.88) + crouchBlend * 0.58 + sqWave * 0.34;

      const lSwing = Math.max(0, cCycle * swingDir);
      const rSwing = Math.max(0, -cCycle * swingDir);
      const lToeOff = Math.max(0, -sCycle * swingDir);
      const rToeOff = Math.max(0, sCycle * swingDir);
      const lStanceLoad = Math.max(0, -cCycle * swingDir);
      const rStanceLoad = Math.max(0, cCycle * swingDir);

      // Clamp TOTAL shin flexion AFTER adding crouchBlend & sqWave so knees never hyper-fold into thighs!
      const swingKneePeak = (0.76 + sprintBlend * 0.52) * (0.62 + Math.min(1.35, spdScale) * 0.38) * (1 - crouchBlend * 0.42);
      const walkLShin = THREE.MathUtils.clamp(
        -(0.07 + lSwing * swingKneePeak + lToeOff * (0.24 + sprintBlend * 0.22) * (1 - crouchBlend * 0.45) + lStanceLoad * 0.07 + crouchBlend * 0.92 + sqWave * 0.48),
        -1.44,
        -0.05,
      );
      const walkRShin = THREE.MathUtils.clamp(
        -(0.07 + rSwing * swingKneePeak + rToeOff * (0.24 + sprintBlend * 0.22) * (1 - crouchBlend * 0.45) + rStanceLoad * 0.07 + crouchBlend * 0.92 + sqWave * 0.48),
        -1.44,
        -0.05,
      );

      const lFlatFoot = -(walkLThigh + walkLShin);
      const rFlatFoot = -(walkRThigh + walkRShin);
      const crouchFootBlend = crouchBlend * 0.58;
      const walkLFoot = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(
          lStanceLoad * lFlatFoot * 0.82 + lToeOff * 0.28 + lSwing * 0.14 - Math.max(0, sCycle * swingDir) * 0.12,
          lFlatFoot,
          crouchFootBlend,
        ),
        -0.40,
        0.54,
      );
      const walkRFoot = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(
          rStanceLoad * rFlatFoot * 0.82 + rToeOff * 0.28 + rSwing * 0.14 - Math.max(0, -sCycle * swingDir) * 0.12,
          rFlatFoot,
          crouchFootBlend,
        ),
        -0.40,
        0.54,
      );

      const strafeSplay = strafeSmooth * 0.13 * rightSideSign;

      tHipY = THREE.MathUtils.lerp(idleHipY - pivotPlant * 0.05, walkHipY, moveBlend);
      tHipRx = THREE.MathUtils.lerp(idleHipRx - pivotPlant * 0.04, walkHipRx, moveBlend);
      tHipRy = THREE.MathUtils.lerp(idleHipRy, walkHipRy, moveBlend);
      tHipRz = THREE.MathUtils.lerp(idleHipRz + turnBank * 0.6, walkHipRz, moveBlend);

      tLThighX = THREE.MathUtils.lerp(idleLThigh, walkLThigh, moveBlend);
      tRThighX = THREE.MathUtils.lerp(idleRThigh, walkRThigh, moveBlend);
      tLThighZ = THREE.MathUtils.lerp(0.03 * rightSideSign, strafeSplay, moveBlend);
      tRThighZ = THREE.MathUtils.lerp(-0.03 * rightSideSign, -strafeSplay, moveBlend);
      tLShinX = THREE.MathUtils.clamp(THREE.MathUtils.lerp(idleLShin, walkLShin, moveBlend), -1.44, -0.05);
      tRShinX = THREE.MathUtils.clamp(THREE.MathUtils.lerp(idleRShin, walkRShin, moveBlend), -1.44, -0.05);
      tLFootX = THREE.MathUtils.lerp(idleLFoot, walkLFoot, moveBlend);
      tRFootX = THREE.MathUtils.lerp(idleRFoot, walkRFoot, moveBlend);

      // Upper-body biomechanical counter-rotation, banking lean, breathing & anticipatory head/chest pivot lead
      const backLean = walkingBack ? Math.min(1, (-forwardSmooth - 0.2) * 1.2) * 0.11 : 0;
      const forwardLean = !walkingBack ? moveBlend * (-0.07 - sprintBlend * 0.16) : 0;
      const turnLead = Math.max(-0.46, Math.min(0.46, turnSmooth * (0.11 + pivotSmooth * 0.065)));

      tSpineX = forwardLean + backLean + breath * 0.011 * (1 - moveBlend * 0.6) - crouchBlend * 0.14 - sqWave * 0.16 - pivotPlant * 0.06;
      tSpineY = moveBlend * (sCycle * (0.07 + sprintBlend * 0.06) + strafeSmooth * 0.16 * rightSideSign) - turnLead * (0.34 + pivotSmooth * 0.24) * rightSideSign;
      tSpineZ = moveBlend * (-strafeSmooth * 0.055 * rightSideSign + turnBank * 0.85) + (1 - moveBlend) * (-weightShift * 0.018 + turnBank * 0.65);
      tHeadX = -(forwardLean + backLean) * 0.76 + crouchBlend * 0.12 - breath * 0.008;
      tHeadY = -turnLead * (0.68 + pivotSmooth * 0.22) * rightSideSign + (1 - moveBlend) * Math.sin(tClock * 0.58) * 0.08 * (1 - pivotSmooth);
      tHeadZ = -tSpineZ * 0.55;

      // Natural unarmed arm swing & athletic relaxed idle arms
      if (!showWeapon) {
        const armAmp = (0.48 + sprintBlend * 0.44) * (0.62 + spdScale * 0.38);
        const idleLArm = 0.08 + breath * 0.025 + weightShift * 0.02;
        const idleRArm = -0.07 - breath * 0.025 - weightShift * 0.02;
        const walkLArm = -sCycle * armAmp + sprintBlend * 0.22;
        const walkRArm = sCycle * armAmp + sprintBlend * 0.22;
        const walkLFore = 0.28 + sprintBlend * 0.62 + Math.max(0, -sCycle) * 0.28;
        const walkRFore = 0.28 + sprintBlend * 0.62 + Math.max(0, sCycle) * 0.28;

        tLArmX = THREE.MathUtils.lerp(idleLArm, walkLArm, moveBlend);
        tRArmX = THREE.MathUtils.lerp(idleRArm, walkRArm, moveBlend);
        tLArmZ = THREE.MathUtils.lerp(-0.16 * rightSideSign, -0.12 * rightSideSign, moveBlend);
        tRArmZ = THREE.MathUtils.lerp(0.16 * rightSideSign, 0.12 * rightSideSign, moveBlend);
        tLForeX = THREE.MathUtils.lerp(0.24, walkLFore, moveBlend);
        tRForeX = THREE.MathUtils.lerp(0.24, walkRFore, moveBlend);
        tChestY += -sCycle * moveBlend * (0.12 + sprintBlend * 0.11);
      }
    }

    // Weapon posture & upper-body tactical overrides (Lobby Showcase / ADS / Fire / Sprint Carry / Combat Patrol)
    let tgtGx = -0.01 * rightSideSign;
    let tgtGy = -0.045;
    let tgtGz = -0.355;
    let tgtRx = -0.18;
    let tgtRy = 1.08 * rightSideSign;
    let tgtRz = -0.06 * rightSideSign;

    if (showWeapon && hasFullIkRig && chestBone) {
      if (state.inLobby && !state.air) {
        // Smooth 3-Beat Tactical Showcase Cycle with cubic smoothstep envelopes (zero pops, grounded & heroic!)
        const t = state.lobbyTime ?? 0;
        const st = state.lobbyState ?? 'idle';
        const stT = state.lobbyStateTime ?? 0;
        const cycle = t % 10.4;

        const smoothBand = (val: number, start: number, end: number, edge = 0.65) => {
          if (val <= start || val >= end) return 0;
          const up = THREE.MathUtils.smoothstep(val, start, start + edge);
          const down = 1 - THREE.MathUtils.smoothstep(val, end - edge, end);
          return up * down;
        };

        const aimSweepEnv = smoothBand(cycle, 3.4, 6.6, 0.72);
        const sweepDir = Math.sin((cycle - 3.4) * 1.9);
        const inspectEnv = smoothBand(cycle, 6.8, 9.4, 0.65);
        const heroSnapEnv =
          st === 'hero_pose' || st === 'squad_ready'
            ? Math.sin(Math.min(1, stT / 1.85) * Math.PI)
            : 0;

        const highReady = Math.max(aimSweepEnv, heroSnapEnv);

        // Beat 1: Grounded Low-Ready Combat Guard
        const lowGx = -0.01 * rightSideSign + weightShift * 0.006;
        const lowGy = -0.046 + breath * 0.0055;
        const lowGz = -0.355;
        const lowRx = -0.17 + breath * 0.012;
        const lowRy = 1.06 * rightSideSign;
        const lowRz = -0.055 * rightSideSign;

        // Beat 2: High-Ready Shoulder Cheek-Weld Target Scan
        const highGx = 0.082 * rightSideSign;
        const highGy = 0.036 + breath * 0.003;
        const highGz = -0.312;
        const highRx = 0.02;
        const highRy = Math.max(0.45, 0.52 + sweepDir * 0.08) * rightSideSign;
        const highRz = 0.02 * rightSideSign;

        tgtGx = THREE.MathUtils.lerp(lowGx, highGx, highReady);
        tgtGy = THREE.MathUtils.lerp(lowGy, highGy, highReady);
        tgtGz = THREE.MathUtils.lerp(lowGz, highGz, highReady);
        tgtRx = THREE.MathUtils.lerp(lowRx, highRx, highReady);
        tgtRy = THREE.MathUtils.lerp(lowRy, highRy, highReady);
        tgtRz = THREE.MathUtils.lerp(lowRz, highRz, highReady);

        // Beat 3: Tactical Rifle & Skin Inspection
        if (inspectEnv > 0.01 && highReady < 0.35) {
          tgtGx = THREE.MathUtils.lerp(tgtGx, 0.025 * rightSideSign, inspectEnv);
          tgtGy = THREE.MathUtils.lerp(tgtGy, 0.012, inspectEnv);
          tgtGz = THREE.MathUtils.lerp(tgtGz, -0.362, inspectEnv);
          tgtRx = THREE.MathUtils.lerp(tgtRx, 0.06, inspectEnv);
          tgtRy = THREE.MathUtils.lerp(tgtRy, 0.86 * rightSideSign, inspectEnv);
          tgtRz = THREE.MathUtils.lerp(tgtRz, 0.26 * rightSideSign, inspectEnv);
        }

        tSpineX += -0.045 + breath * 0.011 - highReady * 0.045;
        tSpineY += (-0.15 - highReady * 0.08 + sweepDir * aimSweepEnv * 0.14) * rightSideSign;
        tChestY += (-0.12 - highReady * 0.1 + sweepDir * aimSweepEnv * 0.12) * rightSideSign;
        tChestZ += weightShift * 0.016;
        tHeadY += (0.22 + highReady * 0.14 - inspectEnv * 0.16 + Math.sin(t * 0.62) * 0.09) * rightSideSign;
        tHeadX += 0.02 + highReady * 0.045 + inspectEnv * 0.13;
        tHeadZ += highReady * 0.055 * rightSideSign;
      } else if (state.ads || state.firing) {
        const fireVib = state.firing ? Math.sin(walkCycleTime * 20) * 0.008 : 0;
        const kickZ = recoilKick * 0.036;
        const kickPitch = recoilKick * 0.092;
        tgtGx = 0.11 * rightSideSign;
        tgtGy = 0.04 + fireVib;
        tgtGz = -0.305 + kickZ;
        tgtRx = 0.02 + kickPitch;
        tgtRy = 0.34 * rightSideSign;
        tgtRz = 0.0;

        tSpineX += (state.crouched ? -0.14 : -0.06) + recoilKick * 0.045;
        tChestY += -0.2 * rightSideSign;
        tHeadY += 0.18 * rightSideSign;
        tHeadX += 0.04;
        tHeadZ += 0.065 * rightSideSign;
      } else if (state.moving && state.sprint) {
        const s = Math.sin(walkCycleTime);
        const c = Math.cos(walkCycleTime * 2);
        tgtGx = -0.01 * rightSideSign + s * 0.018;
        tgtGy = -0.032 + c * 0.016;
        tgtGz = -0.355;
        tgtRx = -0.15 + s * 0.05;
        tgtRy = (1.06 + s * 0.09) * rightSideSign;
        tgtRz = (-0.07 + s * 0.04) * rightSideSign;

        tSpineX += -0.14;
        tChestY += (-0.1 + s * 0.09) * rightSideSign;
        tHeadX += 0.11;
      } else if (state.moving) {
        const s = Math.sin(walkCycleTime);
        const c = Math.cos(walkCycleTime * 2);
        tgtGx = 0.04 * rightSideSign + s * 0.008;
        tgtGy = -0.01 + c * 0.01;
        tgtGz = -0.335;
        tgtRx = -0.09 + s * 0.024;
        tgtRy = (0.62 + s * 0.055) * rightSideSign;
        tgtRz = -0.03 * rightSideSign;

        tSpineX += state.crouched ? -0.16 : -0.06;
        tChestY += -0.15 * rightSideSign;
        tHeadY += 0.12 * rightSideSign;
      } else if (state.crouched) {
        tgtGx = 0.06 * rightSideSign;
        tgtGy = 0.015 + breath * 0.005;
        tgtGz = -0.32;
        tgtRx = -0.04;
        tgtRy = 0.5 * rightSideSign;
        tgtRz = -0.02 * rightSideSign;

        tSpineX += -0.14;
        tChestY += -0.16 * rightSideSign;
        tHeadY += 0.14 * rightSideSign;
        tHeadX += 0.09;
      } else {
        tgtGx = -0.01 * rightSideSign;
        tgtGy = -0.04 + breath * 0.0055;
        tgtGz = -0.35;
        tgtRx = -0.17 + breath * 0.011;
        tgtRy = 1.02 * rightSideSign;
        tgtRz = -0.05 * rightSideSign;

        tSpineX += -0.04;
        tChestY += -0.14 * rightSideSign;
        tHeadY += 0.12 * rightSideSign;
      }
    }

    // Apply silky exponential damping across all skeletal joints (zero jitter, zero abrupt pose snaps!)
    const legDamp = state.air ? 15 : 17;
    const bodyDamp = state.firing || state.ads ? 18 : 12;

    curHipY = THREE.MathUtils.damp(curHipY, tHipY, legDamp, dt);
    curHipRx = THREE.MathUtils.damp(curHipRx, tHipRx, bodyDamp, dt);
    curHipRy = THREE.MathUtils.damp(curHipRy, tHipRy, bodyDamp, dt);
    curHipRz = THREE.MathUtils.damp(curHipRz, tHipRz, bodyDamp, dt);

    curLThighX = THREE.MathUtils.damp(curLThighX, tLThighX, legDamp, dt);
    curRThighX = THREE.MathUtils.damp(curRThighX, tRThighX, legDamp, dt);
    curLThighZ = THREE.MathUtils.damp(curLThighZ, tLThighZ, legDamp, dt);
    curRThighZ = THREE.MathUtils.damp(curRThighZ, tRThighZ, legDamp, dt);
    curLShinX = THREE.MathUtils.damp(curLShinX, tLShinX, legDamp, dt);
    curRShinX = THREE.MathUtils.damp(curRShinX, tRShinX, legDamp, dt);
    curLFootX = THREE.MathUtils.damp(curLFootX, tLFootX, legDamp, dt);
    curRFootX = THREE.MathUtils.damp(curRFootX, tRFootX, legDamp, dt);

    curSpineX = THREE.MathUtils.damp(curSpineX, tSpineX, bodyDamp, dt);
    curSpineY = THREE.MathUtils.damp(curSpineY, tSpineY, bodyDamp, dt);
    curSpineZ = THREE.MathUtils.damp(curSpineZ, tSpineZ, bodyDamp, dt);
    curChestY = THREE.MathUtils.damp(curChestY, tChestY, bodyDamp, dt);
    curChestZ = THREE.MathUtils.damp(curChestZ, tChestZ, bodyDamp, dt);
    curHeadX = THREE.MathUtils.damp(curHeadX, tHeadX, bodyDamp, dt);
    curHeadY = THREE.MathUtils.damp(curHeadY, tHeadY, bodyDamp, dt);
    curHeadZ = THREE.MathUtils.damp(curHeadZ, tHeadZ, bodyDamp, dt);

    if (hipsBone) {
      hipsBone.position.y = curHipY;
      hipsBone.rotation.set(curHipRx, curHipRy, curHipRz);
    }
    if (leftThighBone) {
      leftThighBone.rotation.x = curLThighX;
      leftThighBone.rotation.y = 0;
      leftThighBone.rotation.z = curLThighZ;
    }
    if (rightThighBone) {
      rightThighBone.rotation.x = curRThighX;
      rightThighBone.rotation.y = 0;
      rightThighBone.rotation.z = curRThighZ;
    }
    if (leftShinBone) leftShinBone.rotation.set(curLShinX, 0, 0);
    if (rightShinBone) rightShinBone.rotation.set(curRShinX, 0, 0);
    if (leftFootBone) leftFootBone.rotation.set(curLFootX, 0, 0);
    if (rightFootBone) rightFootBone.rotation.set(curRFootX, 0, 0);

    // Real-time zero-allocation boot-sole floor clamp: guarantees boots NEVER clip through OR float above ground on crouch/idle/run
    if (!state.air && !state.freefall && !state.inVehicle) {
      const lDrop =
        -hipToThighY + thighLen * Math.cos(curLThighX) + shinLen * Math.cos(curLThighX + curLShinX);
      const rDrop =
        -hipToThighY + thighLen * Math.cos(curRThighX) + shinLen * Math.cos(curRThighX + curRShinX);
      const lToeDip = Math.abs(Math.sin(curLThighX + curLShinX + curLFootX)) * 0.036;
      const rToeDip = Math.abs(Math.sin(curRThighX + curRShinX + curRFootX)) * 0.036;
      const lowestSoleY = curHipY - Math.max(lDrop + lToeDip, rDrop + rToeDip) - bootSoleThickness;
      const floorTargetY = 0.004;
      if (lowestSoleY < floorTargetY) {
        cloned.position.y = groundOffsetY + Math.min(0.28, floorTargetY - lowestSoleY);
      } else if ((!state.moving || crouchBlend > 0.15) && lowestSoleY > floorTargetY + 0.004) {
        cloned.position.y = groundOffsetY - Math.min(0.14, lowestSoleY - floorTargetY);
      } else {
        cloned.position.y = groundOffsetY;
      }
    }

    if (spineBone) {
      spineBone.rotation.x += curSpineX;
      spineBone.rotation.y += curSpineY;
      spineBone.rotation.z += curSpineZ;
    }
    if (chestBone) {
      chestBone.rotation.y += curChestY;
      chestBone.rotation.z += curChestZ;
    }
    if (headBone) {
      const microLookY = state.inLobby ? Math.sin(tClock * 1.15 + blinkPhaseOffset) * 0.032 : 0;
      const microLookX = state.inLobby ? Math.cos(tClock * 0.85 + blinkPhaseOffset) * 0.018 : 0;
      headBone.rotation.x += curHeadX + microLookX;
      headBone.rotation.y += curHeadY + microLookY;
      headBone.rotation.z += curHeadZ;
    }

    // 2027 Natural Eye-Blink Morph Cadence (zero-GC, organic 3.8s-5.2s interval)
    if (blinkTargets.length > 0) {
      const blinkCycle = (tClock + blinkPhaseOffset) % 4.4;
      const blinkVal =
        blinkCycle > 4.22 ? Math.sin(((blinkCycle - 4.22) / 0.18) * Math.PI) : 0;
      for (let bi = 0; bi < blinkTargets.length; bi++) {
        const bt = blinkTargets[bi];
        if (bt.mesh.morphTargetInfluences) {
          bt.mesh.morphTargetInfluences[bt.idx] = blinkVal;
        }
      }
    }

    // 2027 Secondary Cloth, Backpack & Accessory Spring Sway
    if (gearSwayNodes.length > 0) {
      const targetSwayX =
        (state.moving ? (state.sprint ? 0.16 : 0.08) + Math.abs(Math.sin(walkCycleTime)) * 0.08 : 0) +
        (state.air ? Math.max(-0.22, Math.min(0.28, -(state.vy ?? 0) * 0.025)) : 0) +
        sqWave * 0.14;
      const targetSwayZ = state.moving ? Math.sin(walkCycleTime) * (state.sprint ? 0.09 : 0.045) : Math.sin(tClock * 1.6) * 0.015;
      gearSwayX = THREE.MathUtils.damp(gearSwayX, targetSwayX, 12, dt);
      gearSwayZ = THREE.MathUtils.damp(gearSwayZ, targetSwayZ, 12, dt);
      for (let gi = 0; gi < gearSwayNodes.length; gi++) {
        const gn = gearSwayNodes[gi];
        gn.node.rotation.x = gn.baseRx + gearSwayX;
        gn.node.rotation.z = gn.baseRz + gearSwayZ;
      }
    }

    if (!showWeapon) {
      curLArmX = THREE.MathUtils.damp(curLArmX, tLArmX, legDamp, dt);
      curLArmZ = THREE.MathUtils.damp(curLArmZ, tLArmZ, legDamp, dt);
      curRArmX = THREE.MathUtils.damp(curRArmX, tRArmX, legDamp, dt);
      curRArmZ = THREE.MathUtils.damp(curRArmZ, tRArmZ, legDamp, dt);
      curLForeX = THREE.MathUtils.damp(curLForeX, tLForeX, legDamp, dt);
      curRForeX = THREE.MathUtils.damp(curRForeX, tRForeX, legDamp, dt);
      if (leftUpperArmBone) {
        leftUpperArmBone.rotation.x = curLArmX;
        leftUpperArmBone.rotation.z = curLArmZ;
      }
      if (rightUpperArmBone) {
        rightUpperArmBone.rotation.x = curRArmX;
        rightUpperArmBone.rotation.z = curRArmZ;
      }
      if (leftForearmBone) leftForearmBone.rotation.x = curLForeX;
      if (rightForearmBone) rightForearmBone.rotation.x = curRForeX;
      return;
    }

    if (!hasFullIkRig || !chestBone) return;

    // Smoothly damp gunSocket inside Chest space
    const dampSpeed = state.firing || state.ads ? 26 : 13;
    curGx = THREE.MathUtils.damp(curGx, tgtGx, dampSpeed, dt);
    curGy = THREE.MathUtils.damp(curGy, tgtGy, dampSpeed, dt);
    curGz = THREE.MathUtils.damp(curGz, tgtGz, dampSpeed, dt);
    curRx = THREE.MathUtils.damp(curRx, tgtRx, dampSpeed, dt);
    curRy = THREE.MathUtils.damp(curRy, tgtRy, dampSpeed, dt);
    curRz = THREE.MathUtils.damp(curRz, tgtRz, dampSpeed, dt);

    gunSocket.position.set(curGx, curGy, curGz);
    gunSocket.rotation.set(curRx, curRy, curRz);
    gunSocket.scale.setScalar(0.84);
    gunSocket.updateMatrix();

    // Transform exact rifle Pistol Grip (RightHand) & Barrel Handguard (LeftHand) into Chest local space
    _ikTargetR.copy(_ikGripLocal).applyMatrix4(gunSocket.matrix);
    _ikTargetL.copy(_ikGuardLocal).applyMatrix4(gunSocket.matrix);

    // Natural military elbow bend poles (tucked outward-down-back like real US Army C-clamp/firing stance)
    _ikPoleR.set(0.76 * rightSideSign, -0.62, 0.36);
    _ikPoleL.set(-0.74 * rightSideSign, -0.66, 0.34);

    const ikWeight = state.air ? 0.8 : 1.0;
    solveTwoBoneArmIK(rightUpperArmBone, rightForearmBone, rightHand, _ikTargetR, _ikPoleR, ikWeight);
    solveTwoBoneArmIK(leftUpperArmBone, leftForearmBone, leftHand, _ikTargetL, _ikPoleL, ikWeight);
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (assetUrl) {
      const nextCount = Math.max(0, (activeRefCounts.get(assetUrl) ?? 1) - 1);
      if (nextCount === 0) activeRefCounts.delete(assetUrl);
      else activeRefCounts.set(assetUrl, nextCount);
      lastUsedAt.set(assetUrl, performance.now());
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(cloned);
    // Detach gunGroup cleanly before removing cloned mesh & host-mounted gunSocket
    if (gunGroup.parent === gunSocket) {
      hostGroup.add(gunGroup);
    }
    gunSocket.removeFromParent();
    for (const m of clonedTintMaterials) {
      m.dispose();
    }
    for (const obj of customGearObjects) {
      obj.removeFromParent();
    }
    for (const g of customGearGeos) g.dispose();
    for (const m of customGearMats) m.dispose();
    for (const t of customGearTexs) t.dispose();
    modularAttachment.dispose();
    handMedkit.removeFromParent();
    contactShadow.removeFromParent();
    cloned.removeFromParent();
    // Note: geometries & materials belong to the shared GLTF cache — released safely via pruneUnusedHeroGlbs() when refCount === 0!
  };

  return {
    root: cloned,
    gunSocket,
    update,
    dispose,
  };
}


