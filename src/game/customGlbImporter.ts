import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { registerExternalHeroGlb, unregisterExternalHeroGlb } from './glbCharacters';

export type CustomGlbRigType = 'mixamo' | 'rpm' | 'mhp' | 'generic' | 'static';

export interface CustomGlbModMeta {
  id: string;
  name: string;
  fileSizeKb: number;
  boneCount: number;
  rigType: CustomGlbRigType;
  animationCount: number;
  createdAt: number;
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
    req.onerror = () => reject(req.error ?? new Error('Falha ao abrir armazenamento local de mods GLB.'));
  });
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
  if (boneNames.includes('hips') && boneNames.includes('leftupleg') && boneNames.includes('righthand')) {
    return { boneCount: count, rigType: 'rpm' };
  }
  if (boneNames.includes('hips') && boneNames.includes('leftthigh') && boneNames.includes('righthand')) {
    return { boneCount: count, rigType: 'mhp' };
  }
  return { boneCount: count, rigType: 'generic' };
}

/**
 * Normalizes any external GLB character (Mixamo, Blender, Ready Player Me) so it stands cleanly
 * at 1.78m height with soles planted at y = 0 and facing -Z (Mini Hero Pro forward direction).
 */
function normalizeImportedGltf(gltf: GLTF, rigType: CustomGlbRigType): void {
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  rawBox.getSize(size);
  rawBox.getCenter(center);

  // Wrap existing scene children into a clean normalization pivot so SkeletonUtils.clone preserves transforms
  const wrapper = new THREE.Group();
  wrapper.name = 'mhpImportedGlbNormalized';
  const children = [...scene.children];
  for (const ch of children) {
    wrapper.add(ch);
  }
  scene.add(wrapper);

  const rawHeight = size.y > 0.05 ? size.y : 1.78;
  const scale = TARGET_HERO_HEIGHT_M / rawHeight;
  wrapper.scale.setScalar(scale);

  // Most Mixamo / Ready Player Me / Blender humanoid exports face +Z; rotate 180° around Y to match -Z forward!
  const needsFlipZ = rigType === 'mixamo' || rigType === 'rpm';
  if (needsFlipZ) {
    wrapper.rotation.y = Math.PI;
  }

  scene.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(scene);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  wrapper.position.x -= scaledCenter.x;
  wrapper.position.z -= scaledCenter.z;
  wrapper.position.y -= scaledBox.min.y;
  scene.updateMatrixWorld(true);
}

function parseGlbArrayBuffer(buffer: ArrayBuffer): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(
      buffer,
      '',
      (gltf) => resolve(gltf),
      (err) => reject(err instanceof Error ? err : new Error('Arquivo .GLB inválido ou corrompido.')),
    );
  });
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
          .map(({ buffer: _b, blob: _bl, ...meta }) => meta)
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
  if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
    throw new Error('Selecione um arquivo .GLB ou .GLTF válido (Mixamo, Blender ou Ready Player Me).');
  }
  if (file.size > MAX_CUSTOM_GLB_BYTES) {
    throw new Error('Arquivo muito grande. O limite máximo é 200 MB.');
  }

  const buffer = await file.arrayBuffer();
  const gltf = await parseGlbArrayBuffer(buffer);
  const { boneCount, rigType } = detectRigInfo(gltf.scene);
  normalizeImportedGltf(gltf, rigType);

  const id = `mod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const cleanName = file.name.replace(/\.(glb|gltf)$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 32) || 'Herói Custom GLB';

  const meta: CustomGlbModMeta = {
    id,
    name: cleanName,
    fileSizeKb: Math.max(1, Math.round(file.size / 1024)),
    boneCount,
    rigType,
    animationCount: gltf.animations?.length ?? 0,
    createdAt: Date.now(),
  };

  const url = getCustomGlbUrl(id);
  registerExternalHeroGlb(url, gltf);

  try {
    const db = await openModsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ ...meta, blob: file } satisfies StoredCustomGlbRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Falha ao salvar mod GLB localmente.'));
    });
  } catch (persistErr) {
    console.warn('[MiniHeroPro] Custom GLB loaded in memory (IndexedDB persistence skipped):', persistErr);
  }

  return meta;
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
    const gltf = await parseGlbArrayBuffer(rawBuffer);
    normalizeImportedGltf(gltf, rec.rigType);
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
