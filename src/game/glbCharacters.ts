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

export const HERO_GLB_URLS = [
  '/models/heroes/coelha_cyber.glb?v=ff2026',
  '/models/heroes/tita_mech.glb?v=ff2026',
  '/models/heroes/sombra_urbana.glb?v=ff2026',
  '/models/heroes/lobo_alfa.glb?v=ff2026',
  '/models/heroes/android_chappie.glb?v=ff2026',
  '/models/heroes/agente_toxico.glb?v=ff2026',
  '/models/heroes/jenny_comandante.glb?v=ff2026',
  '/models/heroes/jenny_estelar.glb?v=ff2026',
  '/models/heroes/jenny_corsaria.glb?v=ff2026',
  '/models/heroes/agente_terno.glb?v=ff2026',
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

// Concurrency queue (max 2 simultaneous GLB loads) to avoid main-thread stalls & VRAM spikes
const MAX_CONCURRENT_GLB_LOADS = 2;
let activeGlbLoads = 0;
const glbLoadQueue: Array<() => void> = [];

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
  if (n.includes('accenthdr') || n.includes('emissive')) return 'emissive';
  if (n.includes('mat_skin') || n.endsWith('_skin')) return 'skin';
  if (n.includes('mat_armor') || n.endsWith('_armor')) return 'armor';
  if (n.includes('mat_hair') || n.endsWith('_hair')) return 'hair';
  if (n.includes('mat_cloth') || n.endsWith('_cloth')) return 'cloth';
  return undefined;
}

function enhanceCachedGlbMaterials(gltf: GLTF, url: string): void {
  const baseArchetype = resolveHeroArchetype(url);
  const baseIsArmored = baseArchetype === 'cyber_armor' || baseArchetype === 'mech_metal';
  let armorFallbackNormal: THREE.DataTexture | null = null;
  let clothFallbackNormal: THREE.DataTexture | null = null;
  try {
    const pbr = getCharacterPBRBundle();
    armorFallbackNormal = pbr.armor.normalMap;
    clothFallbackNormal = pbr.cloth.normalMap;
  } catch {
    armorFallbackNormal = null;
    clothFallbackNormal = null;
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

    let slotArchetype: HeroMaterialArchetype = baseArchetype;
    if (slot === 'skin') {
      slotArchetype = baseArchetype === 'wolf_fur' ? 'wolf_fur' : 'human_tactical';
    } else if (slot === 'armor') {
      slotArchetype = baseArchetype === 'mech_metal' ? 'mech_metal' : 'cyber_armor';
    } else if (slot === 'hair') {
      slotArchetype = 'wolf_fur';
    } else if (slot === 'cloth') {
      slotArchetype =
        baseArchetype === 'cyber_armor' || baseArchetype === 'mech_metal' ? 'human_scifi' : baseArchetype;
    }

    const slotIsArmored = slot ? slot === 'armor' : baseIsArmored;
    const slotIsOrganic = slot ? slot === 'skin' : !baseIsArmored;
    const oldSrcMap = std.map;
    const bakedMaps = oldSrcMap ? bakeUnityHdrpCharacterMaps(oldSrcMap, slotArchetype) : null;

    const upgraded = upgradeToGtaCharacterMaterial(std, {
      isArmored: slotIsArmored,
      isOrganic: slotIsOrganic,
      materialSlot: slot,
      normalMap: slotIsArmored ? armorFallbackNormal : clothFallbackNormal,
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

export function preloadHeroGlb(url: string): Promise<GLTF> {
  const cached = resolvedCache.get(url);
  if (cached) {
    lastUsedAt.set(url, performance.now());
    return Promise.resolve(cached);
  }
  const inflight = pendingCache.get(url);
  if (inflight) return inflight;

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
  landSquash?: number;
  air: boolean;
  freefall?: boolean;
  firing: boolean;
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
}

export interface GlbHeroController {
  root: THREE.Object3D;
  gunSocket: THREE.Group;
  update: (state: GlbAnimUpdateState) => void;
  dispose: () => void;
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
const _ikGripLocal = new THREE.Vector3(0, -0.105, 0.135);
const _ikGuardLocal = new THREE.Vector3(0, -0.025, -0.185);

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
): GlbHeroController {
  const assetUrl = gltfToUrl.get(gltf);
  if (assetUrl) {
    activeRefCounts.set(assetUrl, (activeRefCounts.get(assetUrl) ?? 0) + 1);
    lastUsedAt.set(assetUrl, performance.now());
  }

  const cloned = skeletonClone(gltf.scene) as THREE.Group;
  cloned.name = 'glbHeroRoot';

  // Configure per-instance shadow & frustum flags (materials & geometries stay safely shared with the GLTF cache!)
  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
  });

  // Mount gunSocket directly onto Chest bone so two-handed 2-Bone Arm IK locks both RightHand (pistol grip)
  // and LeftHand (barrel handguard) onto the rifle in authentic US Army combat stances!
  const gunSocket = new THREE.Group();
  gunSocket.name = 'glbGunSocket';
  const handMedkit = createHandMedkitProp();
  const hipsBone = cloned.getObjectByName('Hips');
  const rightHand = cloned.getObjectByName('RightHand');
  const leftHand = cloned.getObjectByName('LeftHand');
  const spineBone = cloned.getObjectByName('Spine');
  const chestBone = cloned.getObjectByName('Chest');
  const headBone = cloned.getObjectByName('Head');
  const rightUpperArmBone = cloned.getObjectByName('RightUpperArm');
  const rightForearmBone = cloned.getObjectByName('RightForearm');
  const leftUpperArmBone = cloned.getObjectByName('LeftUpperArm');
  const leftForearmBone = cloned.getObjectByName('LeftForearm');
  const leftThighBone = cloned.getObjectByName('LeftThigh');
  const leftShinBone = cloned.getObjectByName('LeftShin');
  const leftFootBone = cloned.getObjectByName('LeftFoot');
  const rightThighBone = cloned.getObjectByName('RightThigh');
  const rightShinBone = cloned.getObjectByName('RightShin');
  const rightFootBone = cloned.getObjectByName('RightFoot');
  const hipsBaseY = hipsBone?.position.y ?? 0.94;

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

  if (chestBone && hasFullIkRig) {
    gunSocket.position.set(-0.01 * rightSideSign, -0.045, -0.355);
    gunSocket.rotation.set(-0.18, 1.08 * rightSideSign, -0.06 * rightSideSign);
    gunSocket.scale.setScalar(0.78);
    chestBone.add(gunSocket);
    gunSocket.add(gunGroup);
    gunGroup.position.set(0, 0, 0);
    gunGroup.rotation.set(0, 0, 0);
  } else if (rightHand) {
    gunSocket.position.set(-0.02, -0.055, -0.055);
    gunSocket.rotation.set(-Math.PI * 0.45, 0.1, -0.08);
    rightHand.add(gunSocket);
    gunSocket.add(gunGroup);
    gunGroup.position.set(0, 0, 0);
    gunGroup.rotation.set(0, 0, 0);
  } else {
    hostGroup.add(gunSocket);
    gunSocket.add(gunGroup);
  }

  if (leftHand) {
    handMedkit.position.set(0.02, -0.05, -0.04);
    handMedkit.rotation.set(0.3, 0.4, 0.15);
    leftHand.add(handMedkit);
  } else {
    cloned.add(handMedkit);
    handMedkit.position.set(0, 1.05, -0.24);
  }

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

  let currentBase: BaseAnimKey = 'Idle';
  if (baseActions.Idle) {
    baseActions.Idle.reset().setEffectiveWeight(1).play();
    mixer.update(0);
  }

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
  let disposed = false;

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
    const speedRatio = Math.max(0, Math.min(1.35, state.speedRatio ?? (state.sprint ? 1.05 : state.moving ? 0.72 : 0)));
    const rawForward = state.moveForward ?? (state.moving ? 1 : 0);
    const rawStrafe = state.moveStrafe ?? 0;
    const rawTurn = Math.max(-4.5, Math.min(4.5, state.turnRate ?? 0));

    if (typeof state.phase === 'number' && state.moving && !state.air) {
      walkCycleTime = state.phase;
    } else {
      walkCycleTime += dt * (state.sprint ? 11.5 : state.moving ? 7.8 : 2.1);
    }

    moveBlend = THREE.MathUtils.damp(moveBlend, state.moving && !state.air && !state.inVehicle ? 1 : 0, 12, dt);
    sprintBlend = THREE.MathUtils.damp(
      sprintBlend,
      state.moving && state.sprint && !state.crouched && !state.ads && !state.air ? 1 : 0,
      10,
      dt,
    );
    crouchBlend = THREE.MathUtils.damp(
      crouchBlend,
      state.crouched && !state.air && !state.inVehicle && !state.healing && lootHoldTimer <= 0 ? 1 : 0,
      12,
      dt,
    );
    strafeSmooth = THREE.MathUtils.damp(strafeSmooth, state.moving && !state.air ? rawStrafe : 0, 10, dt);
    forwardSmooth = THREE.MathUtils.damp(forwardSmooth, state.moving && !state.air ? rawForward : 0, 10, dt);
    turnSmooth = THREE.MathUtils.damp(turnSmooth, rawTurn, 11, dt);
    if (!state.moving && Math.abs(turnSmooth) > 0.18) {
      turnStepPhase += dt * Math.min(9.5, Math.abs(turnSmooth) * 3.8);
    }

    if (state.inVehicle) {
      switchBase('Idle', 0.12);
      cloned.position.y = -0.34;
      cloned.scale.set(1, 0.94, 1);
      gunSocket.visible = false;
      handMedkit.visible = false;
      contactShadow.visible = false;
      mixer.update(dt);
      if (leftThighBone) leftThighBone.rotation.x = 1.05;
      if (rightThighBone) rightThighBone.rotation.x = 1.05;
      if (leftShinBone) leftShinBone.rotation.x = -1.25;
      if (rightShinBone) rightShinBone.rotation.x = -1.25;
      return;
    }

    contactShadow.visible = !state.air;
    cloned.position.y = 0;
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

    // Locomotion base layer (Air > Run > Idle) with direction-aware speed scaling
    if (state.air) {
      switchBase('Jump', 0.12);
      if (baseActions.Jump) baseActions.Jump.setEffectiveTimeScale(1);
    } else if (state.moving) {
      switchBase('Run', 0.12);
      if (baseActions.Run) {
        const backward = rawForward < -0.25;
        const mag = Math.max(0.58, Math.min(1.62, 0.55 + speedRatio * 0.85));
        baseActions.Run.setEffectiveTimeScale(backward ? -mag * 0.85 : mag);
      }
    } else {
      switchBase('Idle', 0.16);
      if (baseActions.Idle) baseActions.Idle.setEffectiveTimeScale(1);
    }

    // Crisp shoulder recoil impulse while firing
    if (state.firing && state.hasWeapon && lootHoldTimer <= 0.08) {
      recoilKick = Math.min(1, recoilKick + dt * 26);
    } else {
      recoilKick = Math.max(0, recoilKick - dt * 11);
    }

    const showWeapon = state.hasWeapon && lootHoldTimer <= 0.08;
    gunSocket.visible = showWeapon;

    // Reset channels not universally driven by every clip (e.g. Run omits Hips.rotation, Idle omits Hips.translation,
    // Jump omits Chest/Head.rotation) so additive procedural offsets NEVER accumulate across frames!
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

    // Full-Body Biomechanical Locomotion Enhancement Layer (applies to ALL 10 GLB heroes, armed & unarmed!)
    const sCycle = Math.sin(walkCycleTime);
    const cCycle = Math.cos(walkCycleTime);
    const bounce2 = Math.cos(walkCycleTime * 2);
    const squashNorm = Math.min(1, Math.max(0, (state.landSquash ?? 0) / 0.34));
    const sqWave = !state.air && squashNorm > 0.01 ? Math.sin(squashNorm * Math.PI) : 0;

    if (state.freefall) {
      const flutter = Math.sin(walkCycleTime * 1.4) * 0.1;
      if (leftThighBone) leftThighBone.rotation.x = -0.32 + flutter;
      if (rightThighBone) rightThighBone.rotation.x = -0.26 - flutter;
      if (leftShinBone) leftShinBone.rotation.x = -0.48;
      if (rightShinBone) rightShinBone.rotation.x = -0.44;
      if (leftUpperArmBone) {
        leftUpperArmBone.rotation.x = -0.36 + flutter;
        leftUpperArmBone.rotation.z = -0.95 * rightSideSign;
      }
      if (rightUpperArmBone) {
        rightUpperArmBone.rotation.x = -0.36 - flutter;
        rightUpperArmBone.rotation.z = 0.95 * rightSideSign;
      }
    } else if (!state.air) {
      // 1. Hips vertical bounce, crouch drop, landing knee absorb, pelvic counter-twist & strafe lean
      if (hipsBone) {
        const moveBob = moveBlend * (bounce2 * (0.022 + sprintBlend * 0.032) - sprintBlend * 0.02);
        const crouchDrop = crouchBlend * 0.22;
        const landDrop = sqWave * 0.16;
        hipsBone.position.y = Math.max(0.52, hipsBaseY + moveBob - crouchDrop - landDrop);
        hipsBone.rotation.x += moveBlend * (-0.05 - sprintBlend * 0.09) + crouchBlend * -0.06;
        hipsBone.rotation.y += moveBlend * (sCycle * (0.09 + sprintBlend * 0.08) - strafeSmooth * 0.24 * rightSideSign);
        hipsBone.rotation.z += moveBlend * (cCycle * (0.035 + sprintBlend * 0.03) + strafeSmooth * 0.08 * rightSideSign);
      }

      // 2. Expressive leg stride reinforcement, true crouch-walk knees, landing squash & grounded ankle/foot roll
      const extraStride = moveBlend * (0.14 + sprintBlend * 0.22) * (1 - crouchBlend * 0.35);
      const turnWeight = !state.moving ? Math.min(1, Math.abs(turnSmooth) * 0.32) : 0;
      const turnStep = turnWeight > 0.02 ? Math.sin(turnStepPhase) * 0.16 * turnWeight : 0;

      if (leftThighBone) {
        leftThighBone.rotation.x += sCycle * extraStride + crouchBlend * 0.56 + sqWave * 0.44 + turnStep;
        leftThighBone.rotation.z += moveBlend * strafeSmooth * 0.12 * rightSideSign;
      }
      if (rightThighBone) {
        rightThighBone.rotation.x += -sCycle * extraStride + crouchBlend * 0.56 + sqWave * 0.44 - turnStep;
        rightThighBone.rotation.z += moveBlend * strafeSmooth * 0.12 * rightSideSign;
      }
      if (leftShinBone) {
        const lKneeLift = Math.max(0, -cCycle) * moveBlend * (0.18 + sprintBlend * 0.32);
        leftShinBone.rotation.x -= lKneeLift + crouchBlend * 0.96 + sqWave * 0.72 + Math.max(0, turnStep) * 0.8;
      }
      if (rightShinBone) {
        const rKneeLift = Math.max(0, cCycle) * moveBlend * (0.18 + sprintBlend * 0.32);
        rightShinBone.rotation.x -= rKneeLift + crouchBlend * 0.96 + sqWave * 0.72 + Math.max(0, -turnStep) * 0.8;
      }
      if (leftFootBone) {
        leftFootBone.rotation.x =
          moveBlend * (-sCycle * 0.34 - Math.max(0, cCycle) * 0.22 + Math.max(0, -sCycle) * 0.18) +
          crouchBlend * 0.42 +
          sqWave * 0.22;
      }
      if (rightFootBone) {
        rightFootBone.rotation.x =
          moveBlend * (sCycle * 0.34 - Math.max(0, -cCycle) * 0.22 + Math.max(0, sCycle) * 0.18) +
          crouchBlend * 0.42 +
          sqWave * 0.22;
      }

      // 3. Strafe counter-twist, backward lean, turn head-lead & unarmed athletic arm pump
      const backLean = forwardSmooth < -0.2 ? Math.min(1, (-forwardSmooth - 0.2) * 1.25) * 0.12 : 0;
      const turnLead = Math.max(-0.34, Math.min(0.34, turnSmooth * 0.12));
      if (spineBone) {
        spineBone.rotation.x += backLean - sqWave * 0.14;
        spineBone.rotation.y += moveBlend * strafeSmooth * 0.16 * rightSideSign - turnLead * 0.35 * rightSideSign;
        spineBone.rotation.z += moveBlend * (-strafeSmooth * 0.06 * rightSideSign);
      }
      if (headBone) {
        headBone.rotation.y += -turnLead * 0.65 * rightSideSign;
      }

      if (!showWeapon && moveBlend > 0.02) {
        const armAmp = moveBlend * (0.48 + sprintBlend * 0.44);
        if (leftUpperArmBone) {
          leftUpperArmBone.rotation.x += -sCycle * armAmp + sprintBlend * 0.24;
          leftUpperArmBone.rotation.z += -0.06 * rightSideSign;
        }
        if (rightUpperArmBone) {
          rightUpperArmBone.rotation.x += sCycle * armAmp + sprintBlend * 0.24;
          rightUpperArmBone.rotation.z += 0.06 * rightSideSign;
        }
        if (leftForearmBone) {
          leftForearmBone.rotation.x += moveBlend * (0.28 + sprintBlend * 0.42 + Math.max(0, -sCycle) * 0.24);
        }
        if (rightForearmBone) {
          rightForearmBone.rotation.x += moveBlend * (0.28 + sprintBlend * 0.42 + Math.max(0, sCycle) * 0.24);
        }
        if (chestBone) {
          chestBone.rotation.y += -sCycle * moveBlend * (0.12 + sprintBlend * 0.1);
        }
      }
    }

    if (!showWeapon || !hasFullIkRig || !chestBone) return;

    // Target weapon pose in Chest local space + US Army military torso/head posture
    // Kept well clear of chest armor (z <= -0.305) with angled stock outside torso edge so rifle never clips the body
    let tgtGx = -0.01 * rightSideSign;
    let tgtGy = -0.045;
    let tgtGz = -0.355;
    let tgtRx = -0.18;
    let tgtRy = 1.08 * rightSideSign;
    let tgtRz = -0.06 * rightSideSign;

    let spineAddX = 0;
    let spineAddY = 0;
    let chestAddY = 0;
    let chestAddZ = 0;
    let headAddX = 0;
    let headAddY = 0;
    let headAddZ = 0;

    if (state.inLobby && !state.air) {
      // Authentic US Army War Animation Sequence in Lobby (9.2s tactical combat cycle):
      // 0.0-3.2s: Squared US Army Low-Ready Combat Guard (rifle held clearly forward of chest armor)
      // 3.2-6.2s: High-Ready Target Acquisition & Tactical Sector Sweep (buttstock seated cleanly outside shoulder)
      // 6.2-8.0s: US Army Tactical Chamber/Optic Check (angles rifle outward to inspect bolt & weapon skin)
      // 8.0-9.2s: Crisp Snap back to Low-Ready Guard
      const t = state.lobbyTime ?? 0;
      const st = state.lobbyState ?? 'idle';
      const stT = state.lobbyStateTime ?? 0;
      const breath = Math.sin(t * 2.1);

      const cycle = t % 9.2;
      const aimSweepEnv =
        cycle > 3.2 && cycle < 6.2
          ? Math.sin(((cycle - 3.2) / 3.0) * Math.PI)
          : 0;
      const sweepDir = Math.sin((cycle - 3.2) * 2.3);
      const inspectEnv =
        cycle > 6.2 && cycle < 8.1
          ? Math.sin(((cycle - 6.2) / 1.9) * Math.PI)
          : 0;
      const heroSnapEnv =
        st === 'hero_pose' || st === 'squad_ready'
          ? Math.sin(Math.min(1, stT / 1.8) * Math.PI)
          : 0;

      const highReady = Math.max(aimSweepEnv, heroSnapEnv);

      // Base US Army Low-Ready diagonal forward of chest (Right hand on grip, Left hand on barrel handguard)
      const lowGx = -0.01 * rightSideSign;
      const lowGy = -0.045 + breath * 0.006;
      const lowGz = -0.355;
      const lowRx = -0.18 + breath * 0.014;
      const lowRy = 1.08 * rightSideSign;
      const lowRz = -0.06 * rightSideSign;

      // US Army High-Ready Cheek-Weld Aim & Sector Sweep (clamped so buttstock stays outside right torso)
      const highGx = 0.08 * rightSideSign;
      const highGy = 0.035 + breath * 0.004;
      const highGz = -0.31;
      const highRx = 0.02;
      const highRy = Math.max(0.45, 0.52 + sweepDir * 0.07) * rightSideSign;
      const highRz = 0.02 * rightSideSign;

      // Blend Low-Ready -> High-Ready -> Tactical Chamber Check
      tgtGx = THREE.MathUtils.lerp(lowGx, highGx, highReady);
      tgtGy = THREE.MathUtils.lerp(lowGy, highGy, highReady);
      tgtGz = THREE.MathUtils.lerp(lowGz, highGz, highReady);
      tgtRx = THREE.MathUtils.lerp(lowRx, highRx, highReady);
      tgtRy = THREE.MathUtils.lerp(lowRy, highRy, highReady);
      tgtRz = THREE.MathUtils.lerp(lowRz, highRz, highReady);

      if (inspectEnv > 0.01 && highReady < 0.35) {
        tgtGx = THREE.MathUtils.lerp(tgtGx, 0.02 * rightSideSign, inspectEnv);
        tgtGy = THREE.MathUtils.lerp(tgtGy, 0.01, inspectEnv);
        tgtGz = THREE.MathUtils.lerp(tgtGz, -0.36, inspectEnv);
        tgtRx = THREE.MathUtils.lerp(tgtRx, 0.05, inspectEnv);
        tgtRy = THREE.MathUtils.lerp(tgtRy, 0.88 * rightSideSign, inspectEnv);
        tgtRz = THREE.MathUtils.lerp(tgtRz, 0.24 * rightSideSign, inspectEnv);
      }

      // Athletic US Army combat posture (slight bladed fighting stance, squared shoulders, vigilant head scan)
      spineAddX = -0.05 + breath * 0.012 - highReady * 0.04;
      spineAddY = (-0.16 - highReady * 0.08 + sweepDir * aimSweepEnv * 0.14) * rightSideSign;
      chestAddY = (-0.12 - highReady * 0.10 + sweepDir * aimSweepEnv * 0.12) * rightSideSign;
      chestAddZ = Math.sin(t * 0.9) * 0.015;
      headAddY = (0.24 + highReady * 0.14 - inspectEnv * 0.18 + Math.sin(t * 0.68) * 0.10) * rightSideSign;
      headAddX = 0.02 + highReady * 0.04 + inspectEnv * 0.12;
      headAddZ = highReady * 0.06 * rightSideSign;
    } else if (state.ads || state.firing) {
      // US Army Combat Firing / ADS Cheek-Weld Stance: buttstock tucked cleanly outside right shoulder pocket
      const fireVib = state.firing ? Math.sin(walkCycleTime * 18) * 0.008 : 0;
      const kickZ = recoilKick * 0.032;
      const kickPitch = recoilKick * 0.085;
      tgtGx = 0.11 * rightSideSign;
      tgtGy = 0.04 + fireVib;
      tgtGz = -0.305 + kickZ;
      tgtRx = 0.02 + kickPitch;
      tgtRy = 0.34 * rightSideSign;
      tgtRz = 0.0;

      spineAddX = state.crouched ? -0.14 : -0.06;
      chestAddY = -0.20 * rightSideSign;
      headAddY = 0.18 * rightSideSign;
      headAddX = 0.04;
      headAddZ = 0.065 * rightSideSign;
    } else if (state.moving && state.sprint) {
      // US Army Two-Handed Tactical Sprint Carry (rifle held forward across chest with sprint rhythm)
      const s = Math.sin(walkCycleTime);
      const c = Math.cos(walkCycleTime * 2);
      tgtGx = -0.01 * rightSideSign + s * 0.016;
      tgtGy = -0.03 + c * 0.014;
      tgtGz = -0.355;
      tgtRx = -0.15 + s * 0.045;
      tgtRy = (1.06 + s * 0.08) * rightSideSign;
      tgtRz = (-0.07 + s * 0.035) * rightSideSign;

      spineAddX = -0.16;
      chestAddY = (-0.10 + s * 0.08) * rightSideSign;
      headAddX = 0.12;
    } else if (state.moving) {
      // US Army Patrol Combat Walk (muzzle controlled forward-ready, both hands braced)
      const s = Math.sin(walkCycleTime);
      const c = Math.cos(walkCycleTime * 2);
      tgtGx = 0.04 * rightSideSign;
      tgtGy = -0.01 + c * 0.009;
      tgtGz = -0.335;
      tgtRx = -0.09 + s * 0.022;
      tgtRy = (0.62 + s * 0.05) * rightSideSign;
      tgtRz = -0.03 * rightSideSign;

      spineAddX = state.crouched ? -0.18 : -0.08;
      chestAddY = -0.15 * rightSideSign;
      headAddY = 0.12 * rightSideSign;
    } else if (state.crouched) {
      // US Army Kneeling Tactical Brace
      const breath = Math.sin(walkCycleTime);
      tgtGx = 0.06 * rightSideSign;
      tgtGy = 0.015 + breath * 0.005;
      tgtGz = -0.32;
      tgtRx = -0.04;
      tgtRy = 0.50 * rightSideSign;
      tgtRz = -0.02 * rightSideSign;

      spineAddX = -0.16;
      chestAddY = -0.16 * rightSideSign;
      headAddY = 0.14 * rightSideSign;
      headAddX = 0.10;
    } else {
      // US Army Standing Combat Low-Ready Idle
      const breath = Math.sin(walkCycleTime);
      tgtGx = -0.01 * rightSideSign;
      tgtGy = -0.04 + breath * 0.006;
      tgtGz = -0.35;
      tgtRx = -0.17 + breath * 0.012;
      tgtRy = 1.02 * rightSideSign;
      tgtRz = -0.05 * rightSideSign;

      spineAddX = -0.04;
      chestAddY = -0.14 * rightSideSign;
      headAddY = 0.12 * rightSideSign;
    }

    // Apply subtle US Army military torso/head posture overrides cleanly over base Idle/Run
    if (spineBone) {
      spineBone.rotation.x += spineAddX;
      spineBone.rotation.y += spineAddY;
    }
    chestBone.rotation.y += chestAddY;
    chestBone.rotation.z += chestAddZ;
    if (headBone) {
      headBone.rotation.x += headAddX;
      headBone.rotation.y += headAddY;
      headBone.rotation.z += headAddZ;
    }

    // Smoothly damp gunSocket inside Chest space
    const dampSpeed = state.firing || state.ads ? 26 : 14;
    curGx = THREE.MathUtils.damp(curGx, tgtGx, dampSpeed, dt);
    curGy = THREE.MathUtils.damp(curGy, tgtGy, dampSpeed, dt);
    curGz = THREE.MathUtils.damp(curGz, tgtGz, dampSpeed, dt);
    curRx = THREE.MathUtils.damp(curRx, tgtRx, dampSpeed, dt);
    curRy = THREE.MathUtils.damp(curRy, tgtRy, dampSpeed, dt);
    curRz = THREE.MathUtils.damp(curRz, tgtRz, dampSpeed, dt);

    gunSocket.position.set(curGx, curGy, curGz);
    gunSocket.rotation.set(curRx, curRy, curRz);
    gunSocket.scale.setScalar(0.78);
    gunSocket.updateMatrix();

    // Transform exact rifle Pistol Grip (RightHand) & Barrel Handguard (LeftHand) into Chest local space
    _ikTargetR.copy(_ikGripLocal).applyMatrix4(gunSocket.matrix);
    _ikTargetL.copy(_ikGuardLocal).applyMatrix4(gunSocket.matrix);

    // Natural military elbow bend poles (tucked outward-down-back like real US Army C-clamp/firing stance)
    _ikPoleR.set(0.76 * rightSideSign, -0.62, 0.36);
    _ikPoleL.set(-0.74 * rightSideSign, -0.66, 0.34);

    const ikWeight = state.air ? 0.78 : 1.0;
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
    // Detach gunGroup cleanly before removing cloned mesh
    if (gunGroup.parent === gunSocket) {
      hostGroup.add(gunGroup);
    }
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


