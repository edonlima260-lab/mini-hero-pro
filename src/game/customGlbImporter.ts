import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { registerExternalHeroGlb, unregisterExternalHeroGlb } from './glbCharacters';

export type CustomGlbRigType = 'mixamo' | 'rpm' | 'vrm' | 'unreal' | 'biped' | 'mhp' | 'generic' | 'static';
export type CustomModelFormat = 'fbx' | 'glb';

export interface CustomGlbPermissions {
  fullGameAccess: boolean;
  weaponGrip: boolean;
  fullBodyAnimations: boolean;
  emotes: boolean;
  vehicles: boolean;
  modularGear: boolean;
  allModes: boolean;
}

export const FULL_MOD_PERMISSIONS: CustomGlbPermissions = {
  fullGameAccess: true,
  weaponGrip: true,
  fullBodyAnimations: true,
  emotes: true,
  vehicles: true,
  modularGear: true,
  allModes: true,
};

export interface CustomGlbModMeta {
  id: string;
  name: string;
  format?: CustomModelFormat;
  sourceUrl?: string;
  fileSizeKb: number;
  boneCount: number;
  rigType: CustomGlbRigType;
  animationCount: number;
  createdAt: number;
  permissions?: CustomGlbPermissions;
}

interface StoredCustomGlbRecord extends CustomGlbModMeta {
  buffer?: ArrayBuffer;
  blob?: Blob;
}

const DB_NAME = 'mhp_custom_glb_mods_v1';
const STORE_NAME = 'mods';
const TARGET_HERO_HEIGHT_M = 1.78;
const MAX_CUSTOM_GLB_BYTES = 200 * 1024 * 1024; // 200 MB limit

export function getCustomGlbUrl(id: string): string {
  return `custom-glb://${id}`;
}

function openModsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Falha ao abrir armazenamento local de mods 3D.'));
  });
}

function detectModelFormat(buffer: ArrayBuffer, nameOrUrl?: string): CustomModelFormat {
  const bytes = new Uint8Array(buffer, 0, Math.min(32, buffer.byteLength));
  // Binary FBX magic header: "Kaydara FBX Binary  "
  if (bytes.length >= 18) {
    let ascii = '';
    for (let i = 0; i < 18; i++) ascii += String.fromCharCode(bytes[i]);
    if (ascii.startsWith('Kaydara FBX Binary') || ascii.includes('FBX')) {
      return 'fbx';
    }
  }
  // Binary GLB magic header: "glTF" (0x67, 0x6C, 0x54, 0x46)
  if (bytes.length >= 4 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46) {
    return 'glb';
  }
  // ASCII FBX starts with "; FBX" or "FBXHeaderExtension"
  if (bytes.length >= 8) {
    let head = '';
    for (let i = 0; i < bytes.length; i++) head += String.fromCharCode(bytes[i]);
    const trimmed = head.trimStart();
    if (trimmed.startsWith('; FBX') || trimmed.startsWith('FBXHeader')) {
      return 'fbx';
    }
    if (trimmed.startsWith('{')) {
      return 'glb';
    }
  }
  const lower = (nameOrUrl || '').split('?')[0].toLowerCase();
  if (lower.endsWith('.fbx')) return 'fbx';
  return 'glb';
}

function convertSingleFbxMaterial(mat: THREE.Material): THREE.Material {
  if (!mat) return mat;
  if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    const std = mat as THREE.MeshStandardMaterial;
    if (std.map) {
      std.map.colorSpace = THREE.SRGBColorSpace;
      std.map.needsUpdate = true;
    }
    return std;
  }

  const src = mat as THREE.MeshPhongMaterial & THREE.MeshLambertMaterial;
  if (src.map) {
    src.map.colorSpace = THREE.SRGBColorSpace;
    src.map.needsUpdate = true;
  }
  if (src.emissiveMap) {
    src.emissiveMap.colorSpace = THREE.SRGBColorSpace;
    src.emissiveMap.needsUpdate = true;
  }

  const hasTexture = Boolean(src.map);
  const shininess = typeof src.shininess === 'number' ? src.shininess : 30;
  const estRoughness = THREE.MathUtils.clamp(1.0 - Math.sqrt(Math.max(0, shininess)) / 14, 0.42, 0.86);

  const pbr = new THREE.MeshStandardMaterial({
    name: src.name,
    color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
    map: src.map ?? null,
    normalMap: src.normalMap ?? null,
    bumpMap: src.bumpMap ?? null,
    bumpScale: src.bumpScale ?? 0.02,
    aoMap: src.aoMap ?? null,
    emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0x000000),
    emissiveMap: src.emissiveMap ?? null,
    emissiveIntensity: src.emissiveIntensity ?? 1.0,
    alphaMap: src.alphaMap ?? null,
    transparent: Boolean(src.transparent || (typeof src.opacity === 'number' && src.opacity < 0.995)),
    opacity: typeof src.opacity === 'number' ? src.opacity : 1.0,
    alphaTest: src.alphaTest > 0 ? src.alphaTest : src.transparent ? 0.05 : 0,
    side: src.side ?? THREE.FrontSide,
    roughness: hasTexture ? estRoughness : 0.68,
    metalness: 0.1,
  });

  // Dispose replaced Phong/Lambert shell without disposing shared textures transferred to `pbr`
  src.map = null;
  src.normalMap = null;
  src.bumpMap = null;
  src.aoMap = null;
  src.emissiveMap = null;
  src.alphaMap = null;
  src.dispose();
  return pbr;
}

function parseFbxArrayBuffer(buffer: ArrayBuffer, resourcePath = ''): GLTF {
  const loader = new FBXLoader();
  let fbx: THREE.Group;
  try {
    fbx = loader.parse(buffer, resourcePath);
  } catch (err) {
    throw new Error(
      err instanceof Error
        ? `Erro ao ler arquivo .FBX: ${err.message}`
        : 'Arquivo .FBX inválido ou corrompido.',
    );
  }

  fbx.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(convertSingleFbxMaterial);
    } else if (mesh.material) {
      mesh.material = convertSingleFbxMaterial(mesh.material);
    }
  });

  const sceneRoot = new THREE.Group();
  sceneRoot.name = 'mhpImportedFbxRoot';
  sceneRoot.add(fbx);

  return {
    scene: sceneRoot,
    scenes: [sceneRoot],
    animations: Array.isArray(fbx.animations) ? fbx.animations : [],
    cameras: [],
    asset: { version: '2.0', generator: 'MiniHeroPro-FBXLoader' },
    parser: {} as GLTF['parser'],
    userData: { sourceFormat: 'fbx' },
  };
}

function detectRigInfo(root: THREE.Object3D): { boneCount: number; rigType: CustomGlbRigType } {
  const boneNames: string[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      boneNames.push((obj.name || '').toLowerCase());
    }
  });
  const count = boneNames.length;
  if (count === 0) return { boneCount: 0, rigType: 'static' };
  if (boneNames.some((n) => n.includes('mixamorig'))) return { boneCount: count, rigType: 'mixamo' };
  if (boneNames.some((n) => n.includes('j_bip_'))) return { boneCount: count, rigType: 'vrm' };
  if (boneNames.some((n) => n.includes('bip01') || n.includes('valvebiped'))) return { boneCount: count, rigType: 'biped' };
  if (boneNames.some((n) => n === 'upperarm_r' || n === 'lowerarm_r' || n === 'pelvis' || n === 'thigh_r')) {
    return { boneCount: count, rigType: 'unreal' };
  }
  if (boneNames.includes('hips') && boneNames.includes('leftupleg') && boneNames.includes('righthand')) {
    return { boneCount: count, rigType: 'rpm' };
  }
  if (boneNames.includes('hips') && boneNames.includes('leftthigh') && boneNames.includes('righthand')) {
    return { boneCount: count, rigType: 'mhp' };
  }
  return { boneCount: count, rigType: 'generic' };
}

/**
 * Inspects foot-to-toe or shoulder-left/right bone positions to determine whether an imported FBX/GLB
 * faces +Z (standard Mixamo/glTF/RPM/VRM/Blender/Unreal) or already faces -Z (Mini Hero Pro forward).
 */
function detectFacingPlusZ(root: THREE.Object3D, rigType: CustomGlbRigType): boolean {
  if (rigType === 'mhp') return false;
  if (rigType === 'mixamo' || rigType === 'rpm' || rigType === 'vrm' || rigType === 'unreal' || rigType === 'biped') {
    let footObj: THREE.Object3D | null = null;
    let toeObj: THREE.Object3D | null = null;
    root.traverse((o) => {
      if (!(o as THREE.Bone).isBone || !o.name) return;
      const n = o.name.toLowerCase();
      if (!footObj && /(foot|ankle)/.test(n) && !/toe|ball/.test(n)) footObj = o;
      if (!toeObj && /(toe|ball)/.test(n)) toeObj = o;
    });
    if (footObj && toeObj) {
      const fPos = new THREE.Vector3();
      const tPos = new THREE.Vector3();
      (footObj as THREE.Object3D).getWorldPosition(fPos);
      (toeObj as THREE.Object3D).getWorldPosition(tPos);
      const dz = tPos.z - fPos.z;
      if (Math.abs(dz) > 0.015) {
        return dz > 0;
      }
    }
    return true;
  }

  let footObj: THREE.Object3D | null = null;
  let toeObj: THREE.Object3D | null = null;
  let rightHandObj: THREE.Object3D | null = null;
  let leftHandObj: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (!o.name) return;
    const n = o.name.toLowerCase();
    if (!footObj && /(foot|ankle)/.test(n) && !/toe|ball/.test(n)) footObj = o;
    if (!toeObj && /(toe|ball)/.test(n)) toeObj = o;
    if (!rightHandObj && /(right|[^a-z]r)[_.\-\s]?(hand|arm|wrist)|(hand|arm)[_.\-\s]?(right|r)$/.test(n)) rightHandObj = o;
    if (!leftHandObj && /(left|[^a-z]l)[_.\-\s]?(hand|arm|wrist)|(hand|arm)[_.\-\s]?(left|l)$/.test(n)) leftHandObj = o;
  });

  if (footObj && toeObj) {
    const fPos = new THREE.Vector3();
    const tPos = new THREE.Vector3();
    (footObj as THREE.Object3D).getWorldPosition(fPos);
    (toeObj as THREE.Object3D).getWorldPosition(tPos);
    const dz = tPos.z - fPos.z;
    if (Math.abs(dz) > 0.015) return dz > 0;
  }

  if (rightHandObj && leftHandObj) {
    const rPos = new THREE.Vector3();
    const lPos = new THREE.Vector3();
    (rightHandObj as THREE.Object3D).getWorldPosition(rPos);
    (leftHandObj as THREE.Object3D).getWorldPosition(lPos);
    if (Math.abs(rPos.x - lPos.x) > 0.08) {
      return rPos.x < lPos.x;
    }
  }

  return true;
}

/**
 * Normalizes any external FBX/GLB/GLTF/VRM character (Mixamo cm->m, Blender, Ready Player Me, VRM, Unreal, static)
 * so it stands upright at 1.78m height with soles planted at y = 0 and facing -Z (Mini Hero Pro forward direction).
 */
function normalizeImportedGltf(gltf: GLTF, rigType: CustomGlbRigType, format: CustomModelFormat): void {
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  rawBox.getSize(size);

  // Wrap existing scene children into a clean normalization pivot so SkeletonUtils.clone preserves transforms & FBX anim scale
  const wrapper = new THREE.Group();
  wrapper.name = 'mhpImportedGlbNormalized';
  const children = [...scene.children];
  for (const ch of children) {
    wrapper.add(ch);
  }
  scene.add(wrapper);

  // Auto-fix lying-down Z-up exports (common in raw Blender/3dsMax exports)
  if (size.z > size.y * 1.45 && size.z > size.x * 1.35) {
    wrapper.rotation.x = -Math.PI / 2;
    scene.updateMatrixWorld(true);
    rawBox.setFromObject(scene);
    rawBox.getSize(size);
  }

  // Mixamo FBX files come in centimeters (~170-185 units -> ~0.01 scale); adapt automatically to exact 1.78m height
  const rawHeight = size.y > 0.05 ? size.y : format === 'fbx' ? 178 : TARGET_HERO_HEIGHT_M;
  const scale = TARGET_HERO_HEIGHT_M / rawHeight;
  wrapper.scale.setScalar(scale);

  scene.updateMatrixWorld(true);
  if (detectFacingPlusZ(scene, rigType)) {
    wrapper.rotation.y += Math.PI;
  }

  scene.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(scene);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  if (Number.isFinite(scaledCenter.x)) wrapper.position.x -= scaledCenter.x;
  if (Number.isFinite(scaledCenter.z)) wrapper.position.z -= scaledCenter.z;
  if (Number.isFinite(scaledBox.min.y)) wrapper.position.y -= scaledBox.min.y;
  scene.updateMatrixWorld(true);
}

function parseGlbArrayBuffer(buffer: ArrayBuffer): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(
      buffer,
      '',
      (gltf) => resolve(gltf),
      (err) => reject(err instanceof Error ? err : new Error('Arquivo .GLB/.GLTF/.VRM inválido ou corrompido.')),
    );
  });
}

async function parseModelArrayBuffer(
  buffer: ArrayBuffer,
  formatHint?: CustomModelFormat,
  nameOrUrl?: string,
  resourcePath = '',
): Promise<{ gltf: GLTF; format: CustomModelFormat }> {
  const format = formatHint ?? detectModelFormat(buffer, nameOrUrl);
  if (format === 'fbx') {
    return { gltf: parseFbxArrayBuffer(buffer, resourcePath), format: 'fbx' };
  }
  const gltf = await parseGlbArrayBuffer(buffer);
  return { gltf, format: 'glb' };
}

function normalizeRemoteModelUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.includes('COLE_AQUI_O_LINK_DO_SEU_FBX')) {
    throw new Error('Cole o link direto (RAW) do seu arquivo .FBX ou .GLB antes de carregar.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
  } catch {
    throw new Error('Link inválido. Use uma URL completa começando com https:// (ex.: GitHub Raw ou CDN).');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Apenas links HTTP/HTTPS são permitidos.');
  }

  // Auto-convert GitHub web blob URL -> raw.githubusercontent.com so users never hit HTML instead of FBX!
  if (parsed.hostname === 'github.com') {
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length >= 5 && parts[2] === 'blob') {
      const [owner, repo, _blob, branch, ...rest] = parts;
      return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${rest.join('/')}`;
    }
  }

  // Auto-convert Dropbox shared links to direct download
  if (parsed.hostname.endsWith('dropbox.com')) {
    parsed.searchParams.set('dl', '1');
    return parsed.toString();
  }

  return parsed.toString();
}

function extractNameFromUrlOrFile(input: string, format: CustomModelFormat): string {
  const withoutQuery = input.split('?')[0].split('#')[0];
  const lastSeg = withoutQuery.split('/').pop() || input;
  let decoded = lastSeg;
  try {
    decoded = decodeURIComponent(lastSeg);
  } catch {
    decoded = lastSeg;
  }
  const clean = decoded
    .replace(/\.(fbx|glb|gltf|vrm)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .slice(0, 32);
  return clean || (format === 'fbx' ? 'Herói Custom FBX' : 'Herói Custom GLB');
}

async function persistAndRegisterCustomModel(params: {
  buffer: ArrayBuffer;
  blob: Blob;
  rawName: string;
  formatHint?: CustomModelFormat;
  sourceUrl?: string;
  resourcePath?: string;
}): Promise<CustomGlbModMeta> {
  const { buffer, blob, rawName, formatHint, sourceUrl, resourcePath = '' } = params;
  if (buffer.byteLength > MAX_CUSTOM_GLB_BYTES) {
    throw new Error('Arquivo muito grande. O limite máximo é 200 MB.');
  }
  if (buffer.byteLength < 64) {
    throw new Error('Arquivo vazio ou inválido. Verifique se o link aponta direto para o arquivo .FBX/.GLB.');
  }

  const { gltf, format } = await parseModelArrayBuffer(buffer, formatHint, rawName, resourcePath);
  const { boneCount, rigType } = detectRigInfo(gltf.scene);
  normalizeImportedGltf(gltf, rigType, format);

  const id = `mod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const cleanName = extractNameFromUrlOrFile(rawName, format);

  const meta: CustomGlbModMeta = {
    id,
    name: cleanName,
    format,
    sourceUrl,
    fileSizeKb: Math.max(1, Math.round(buffer.byteLength / 1024)),
    boneCount,
    rigType,
    animationCount: gltf.animations?.length ?? 0,
    createdAt: Date.now(),
    permissions: { ...FULL_MOD_PERMISSIONS },
  };

  const url = getCustomGlbUrl(id);
  registerExternalHeroGlb(url, gltf);

  try {
    const db = await openModsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ ...meta, blob } satisfies StoredCustomGlbRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Falha ao salvar mod 3D localmente.'));
    });
  } catch (persistErr) {
    console.warn('[MiniHeroPro] Custom 3D model loaded in memory (IndexedDB persistence skipped):', persistErr);
  }

  return meta;
}

export async function listCustomGlbMods(): Promise<CustomGlbModMeta[]> {
  try {
    const db = await openModsDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const records = (req.result as StoredCustomGlbRecord[]) || [];
        const metas: CustomGlbModMeta[] = records
          .map(({ buffer: _b, blob: _bl, ...meta }) => ({
            ...meta,
            format: meta.format ?? 'glb',
            permissions: { ...FULL_MOD_PERMISSIONS, ...(meta.permissions ?? {}) },
          }))
          .sort((a, b) => b.createdAt - a.createdAt);
        resolve(metas);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function importCustomGlbFile(file: File): Promise<CustomGlbModMeta> {
  const lower = file.name.toLowerCase();
  const isFbx = lower.endsWith('.fbx');
  const isGlb = lower.endsWith('.glb') || lower.endsWith('.gltf') || lower.endsWith('.vrm');
  if (!isFbx && !isGlb) {
    throw new Error('Selecione um arquivo .FBX, .GLB, .GLTF ou .VRM válido (Mixamo, Blender, VRM, Unreal ou RPM).');
  }
  if (file.size > MAX_CUSTOM_GLB_BYTES) {
    throw new Error('Arquivo muito grande. O limite máximo é 200 MB.');
  }

  const buffer = await file.arrayBuffer();
  return persistAndRegisterCustomModel({
    buffer,
    blob: file,
    rawName: file.name,
    formatHint: isFbx ? 'fbx' : 'glb',
  });
}

export async function importCustomModelFromUrl(rawUrl: string, customName?: string): Promise<CustomGlbModMeta> {
  const normalizedUrl = normalizeRemoteModelUrl(rawUrl);

  let response: Response;
  try {
    response = await fetch(normalizedUrl, { mode: 'cors' });
  } catch {
    throw new Error(
      'Erro ao baixar o arquivo (CORS bloqueado ou sem rede). Use um link RAW com CORS (ex.: GitHub Raw) ou envie o arquivo .FBX direto do aparelho.',
    );
  }

  if (!response.ok) {
    throw new Error(`Não foi possível baixar o modelo (HTTP ${response.status}). Verifique se o link está correto e público.`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error(
      'O link retornou uma página HTML em vez do arquivo 3D. Use o link direto (RAW) do .FBX/.GLB ou envie o arquivo do seu aparelho.',
    );
  }

  const buffer = await response.arrayBuffer();
  const format = detectModelFormat(buffer, normalizedUrl);
  const blob = new Blob([buffer], {
    type: format === 'fbx' ? 'application/octet-stream' : 'model/gltf-binary',
  });

  // Base directory URL so external FBX textures hosted next to the .fbx can resolve cleanly
  const lastSlash = normalizedUrl.lastIndexOf('/');
  const resourcePath = lastSlash >= 0 ? normalizedUrl.slice(0, lastSlash + 1) : '';

  return persistAndRegisterCustomModel({
    buffer,
    blob,
    rawName: customName?.trim() || normalizedUrl,
    formatHint: format,
    sourceUrl: normalizedUrl,
    resourcePath,
  });
}

export async function restoreCustomGlbMod(id: string): Promise<GLTF | null> {
  try {
    const db = await openModsDb();
    const rec = await new Promise<StoredCustomGlbRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as StoredCustomGlbRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!rec) return null;
    const rawBuffer = rec.blob ? await rec.blob.arrayBuffer() : rec.buffer;
    if (!rawBuffer) return null;

    const resourcePath = rec.sourceUrl && rec.sourceUrl.includes('/')
      ? rec.sourceUrl.slice(0, rec.sourceUrl.lastIndexOf('/') + 1)
      : '';
    const { gltf, format } = await parseModelArrayBuffer(rawBuffer, rec.format, rec.name, resourcePath);
    const detected = detectRigInfo(gltf.scene);
    normalizeImportedGltf(gltf, detected.rigType || rec.rigType, format);
    const url = getCustomGlbUrl(rec.id);
    registerExternalHeroGlb(url, gltf);
    return gltf;
  } catch {
    return null;
  }
}

export async function deleteCustomGlbMod(id: string): Promise<void> {
  unregisterExternalHeroGlb(getCustomGlbUrl(id));
  const db = await openModsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
