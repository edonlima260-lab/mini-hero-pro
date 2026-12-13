import * as THREE from 'three';
import { CLASH_MAP_HALF, MAP_HALF, isClashMapId, normalizeMapId } from './constants';
import { ClashArenaResult, buildClashArena } from './clashMaps';
import { CampfireGroup, buildAnimatedCampfire } from './models';
import { ClashMapId, MapId, MapPoiDef } from './types';
import { AIlhaMapData, getAIlhaMapData } from './aIlhaGenerator';
import {
  InstancedLayerKind,
  MobileCullTier,
  QuadtreeCullParams,
  QuadtreeInstancedLayer,
  QuadtreeLayerStats,
  buildQuadtreeInstancedLayer,
  cullAndPackQuadtreeLayer,
  extractCameraFrustum,
  getQuadtreeLayerStats,
  isBoxInFrustum,
  isSphereInFrustum,
} from './vegetationQuadtree';
import { buildUnifiedSplatTerrain } from './terrainSplatting';
import { getArchitecturalPbrMaps, getBrushedSteelPbrMaps, getFortniteTexture } from './fortniteTextures';
import { createUe5PhysicalMaterial, getUe5ProceduralCanvasMaps } from './ue5PhysicalMaterials';
import {
  ChristmasDecorSystem,
  ChristmasLampSpot,
  ChristmasLightAnchor,
  ChristmasPlazaSpot,
  ChristmasStringSpan,
  ChristmasWreathSpot,
  buildChristmasMapDecor,
} from './christmasMapDecor';
import { Ue5GrassFieldHandle, createUe5GrassField } from './ue5GrassField';
import {
  buildUe5BroadleafCrownGeo,
  buildUe5BroadleafLod1Geo,
  buildUe5BushGeo,
  buildUe5BushLod1Geo,
  buildUe5FernGeo,
  buildUe5FoliageLod1Material,
  buildUe5FoliageMaterial,
  buildUe5PalmCrownGeo,
  buildUe5PalmLod1Geo,
  buildUe5PalmTrunkGeo,
  buildUe5PineLod1Geo,
  buildUe5PineWhorlGeo,
  buildUe5SculptedTrunkGeo,
  buildUe5TrunkLod1Geo,
  getUe5BarkPbrMaps,
  getUe5BroadleafClusterMaps,
  getUe5PalmFrondMaps,
  getUe5PineBoughMaps,
} from './ue5Trees';

export interface OrientedRect {
  cx: number;
  cz: number;
  ux: number;
  uz: number;
  fx: number;
  fz: number;
  halfW: number;
  halfL: number;
}

export interface ColliderBox {
  0: number; // x1
  1: number; // z1
  2: number; // x2
  3: number; // z2
  4: number; // h
  minY?: number;
  disabled?: boolean;
  ice?: boolean;
  glassWindowId?: number;
  woodCrateId?: number;
  penetrable?: boolean;
  hp?: number;
  m?: THREE.Mesh;
  oriented?: OrientedRect;
}

export interface BreakableCrateObj {
  id: number;
  mesh: THREE.Group;
  collider: ColliderBox;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  broken: boolean;
}

export interface RoofSurface {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  topY: number;
  minY: number;
  oriented?: OrientedRect;
}

export interface StairRamp {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  baseY: number;
  topY: number;
  oriented?: OrientedRect;
}

export interface ShelterBox {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  roofY: number;
  baseY: number;
}

export interface DoorObj {
  id: number;
  pivot: THREE.Group;
  pivotRight?: THREE.Group;
  x: number;
  y: number;
  z: number;
  open: boolean;
  anim: number;
  collider: ColliderBox;
}

export interface GlassWindowObj {
  id: number;
  x: number;
  y: number;
  z: number;
  alongZ: boolean;
  broken: boolean;
  collider: ColliderBox;
}

export interface HouseFootprint {
  0: number;
  1: number;
  2: number;
  3: number;
  4?: number; // 1 = skyscraper tower, 2 = air base structure
}

export interface ZiplineDef {
  a: [number, number, number];
  b: [number, number, number];
}

export interface JumpPadDef {
  id: string;
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirZ: number;
  launchSpeed: number;
  launchVy: number;
  label: string;
}

export interface VendingMachineDef {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  locationName: string;
}

export interface BushSpot {
  x: number;
  z: number;
}

export interface AirBaseInfo {
  x: number;
  z: number;
  w: number;
  d: number;
  helipads: [number, number][];
}

export interface LakeDef {
  x: number;
  z: number;
  rx: number;
  rz: number;
  rot: number;
}

export interface RoadSegmentDef {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  w: number;
  bridge?: boolean;
}

export interface WorldData {
  mapId: MapId;
  halfSize: number;
  aIlhaData?: AIlhaMapData;
  worldGroup: THREE.Group;
  pois: MapPoiDef[];
  roadSegments: RoadSegmentDef[];
  colliders: ColliderBox[];
  roofs: RoofSurface[];
  stairRamps: StairRamp[];
  shelters: ShelterBox[];
  doors: DoorObj[];
  glassWindows: GlassWindowObj[];
  houses: HouseFootprint[];
  indoorLootSpots: [number, number, number][];
  lajeLootSpots: [number, number, number][];
  bushes: BushSpot[];
  ziplines: ZiplineDef[];
  jumpPads: JumpPadDef[];
  vendingMachines: VendingMachineDef[];
  treePositions: [number, number, number][];
  hills: [number, number, number, number, number?][];
  lakes: LakeDef[];
  riverPath?: { x: number; z: number; w: number }[];
  airBase: AirBaseInfo;
  campfires: CampfireGroup[];
  terrainMesh: THREE.Mesh;
  setTerrainAnisotropy: (aniso: number) => void;
  disposeTerrainResources: () => void;
  waterTexture: THREE.CanvasTexture;
  waterUniforms: {
    uWaterTime: { value: number };
    uWaterSunDir: { value: THREE.Vector3 };
    uWaterSunColor: { value: THREE.Color };
  };
  foliageUniforms: {
    uFoliageTime: { value: number };
    uWindStrength: { value: number };
    uPlayerPos: { value: THREE.Vector3 };
    uVehiclePos: { value: THREE.Vector4 };
  };
  grassInstanced: THREE.InstancedMesh | null;
  ue5Grass: Ue5GrassFieldHandle;
  shrubInstanced: THREE.InstancedMesh | null;
  maxGrassCount: number;
  maxShrubCount: number;
  updateLod: (
    camX: number,
    camZ: number,
    lodMult: number,
    maxVisDist: number,
    grassDensity: number,
    quality: number,
    force?: boolean,
    camera?: THREE.Camera | null,
    mobileTier?: MobileCullTier,
  ) => void;
  getQuadtreeStats: () => QuadtreeLayerStats;
  setGlassWindowBroken: (winId: number, broken: boolean) => void;
  resetAllGlassWindows: () => void;
  breakableCrates: BreakableCrateObj[];
  damageBreakableCrate: (crateId: number, dmg: number) => { brokenNow: boolean; x: number; y: number; z: number } | null;
  resetAllBreakableCrates: () => void;
  isIndoors: (x: number, y: number, z: number) => boolean;
  spawnA?: [number, number, number][];
  spawnB?: [number, number, number][];
  buyBarriers?: ColliderBox[];
  buyBarrierGroup?: THREE.Group;
  towerMaterials: THREE.MeshStandardMaterial[];
  towerLod1Materials: THREE.MeshStandardMaterial[];
  roadMaterial: THREE.MeshPhysicalMaterial;
  skyUniforms: {
    top: { value: THREE.Color };
    mid: { value: THREE.Color };
    bot: { value: THREE.Color };
    sd: { value: THREE.Vector3 };
    tm: { value: number };
    cover: { value: number };
    night: { value: number };
    uLightning: { value: number };
  };
  skyDome: THREE.Mesh;
  weatherUniforms: {
    uTime: { value: number };
    uRainOpacity: { value: number };
    uSnowOpacity: { value: number };
    uWindX: { value: number };
  };
  rainLines: THREE.LineSegments;
  rainMaterial: THREE.ShaderMaterial;
  rainPositions: Float32Array;
  snowPoints: THREE.Points;
  snowMaterial: THREE.ShaderMaterial;
  skyCanvas: HTMLCanvasElement;
  skyTexture: THREE.CanvasTexture;
  zoneMesh: THREE.Mesh;
  dynamicColliders: ColliderBox[];
  addDynamicCollider: (b: ColliderBox) => void;
  removeDynamicCollider: (b: ColliderBox) => void;
  pushOutCircle: (o: { x: number; y: number; z: number; hit: number }, r: number) => void;
  raycastColliders: (x: number, y: number, z: number) => ColliderBox | null;
  raycastWorldSegment: (
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
  ) => { hit: boolean; t: number; box?: ColliderBox };
  pointBlocked: (x: number, y: number, z: number, pad?: number) => boolean;
  groundHeight: (x: number, z: number) => number;
  surfaceHeight: (x: number, z: number, feetY?: number) => number;
  findSafeLandingSpot: (x: number, z: number, y: number) => { x: number; y: number; z: number; relocated: boolean };
  waterLevel: number;
  getWaterDepth: (x: number, z: number) => number;
  isFreeGround: (x: number, z: number, margin: number) => boolean;
  inHill: (x: number, z: number, r: number) => boolean;
  christmasDecor: ChristmasDecorSystem;
}

export function disposeWorld(scene: THREE.Scene, world: WorldData): void {
  scene.remove(world.worldGroup);
  const disposedMats = new Set<THREE.Material>();
  const disposedTexs = new Set<THREE.Texture>();
  const disposeMat = (m: THREE.Material) => {
    if (disposedMats.has(m)) return;
    disposedMats.add(m);
    const std = m as THREE.MeshStandardMaterial;
    if (std.map && !std.map.userData?.sharedFortniteTex && !disposedTexs.has(std.map)) {
      disposedTexs.add(std.map);
      std.map.dispose();
    }
    if (std.bumpMap && !std.bumpMap.userData?.sharedFortniteTex && !disposedTexs.has(std.bumpMap)) {
      disposedTexs.add(std.bumpMap);
      std.bumpMap.dispose();
    }
    if (std.normalMap && !std.normalMap.userData?.sharedFortniteTex && !disposedTexs.has(std.normalMap)) {
      disposedTexs.add(std.normalMap);
      std.normalMap.dispose();
    }
    if (std.roughnessMap && !std.roughnessMap.userData?.sharedFortniteTex && !disposedTexs.has(std.roughnessMap)) {
      disposedTexs.add(std.roughnessMap);
      std.roughnessMap.dispose();
    }
    if (std.metalnessMap && !std.metalnessMap.userData?.sharedFortniteTex && !disposedTexs.has(std.metalnessMap)) {
      disposedTexs.add(std.metalnessMap);
      std.metalnessMap.dispose();
    }
    if (std.emissiveMap && !std.emissiveMap.userData?.sharedFortniteTex && !disposedTexs.has(std.emissiveMap)) {
      disposedTexs.add(std.emissiveMap);
      std.emissiveMap.dispose();
    }
    const shaderMat = m as THREE.ShaderMaterial;
    const uMapTex = shaderMat.uniforms?.uMap?.value as THREE.Texture | undefined;
    if (uMapTex && !uMapTex.userData?.sharedFortniteTex && typeof uMapTex.dispose === 'function' && !disposedTexs.has(uMapTex)) {
      disposedTexs.add(uMapTex);
      uMapTex.dispose();
    }
    m.dispose();
  };
  world.worldGroup.traverse((obj) => {
    const anyObj = obj as unknown as {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (anyObj.geometry) anyObj.geometry.dispose();
    if (anyObj.material) {
      if (Array.isArray(anyObj.material)) anyObj.material.forEach(disposeMat);
      else disposeMat(anyObj.material);
    }
  });
  world.christmasDecor.dispose();
  world.disposeTerrainResources();
  world.waterTexture.dispose();
  world.skyTexture.dispose();
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);


function mergeSimpleGeoms(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertCount = 0;
  let idxCount = 0;
  for (const g of geoms) {
    vertCount += g.attributes.position.count;
    idxCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vertCount * 3);
  const norm = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const idx = new Uint32Array(idxCount);
  let vo = 0;
  let io = 0;
  for (const g of geoms) {
    const pc = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, vo * 3);
    norm.set(g.attributes.normal.array as Float32Array, vo * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array as Float32Array, vo * 2);
    if (g.index) {
      const src = g.index.array;
      for (let i = 0; i < src.length; i++) idx[io + i] = src[i] + vo;
      io += src.length;
    } else {
      for (let i = 0; i < pc; i++) idx[io + i] = vo + i;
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
  return out;
}

export function buildWorld(
  scene: THREE.Scene,
  maxAniso: number,
  rawMapId: MapId = 'bermuda',
  isWebGL2 = true,
): WorldData {
  const mapId = normalizeMapId(rawMapId);
  const isClash = isClashMapId(mapId);
  const H = isClash ? CLASH_MAP_HALF : MAP_HALF;
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const colliders: ColliderBox[] = [];
  const roofs: RoofSurface[] = [];
  const stairRamps: StairRamp[] = [];
  const shelters: ShelterBox[] = [];
  const doors: DoorObj[] = [];
  const doorsGroup = new THREE.Group();
  worldGroup.add(doorsGroup);
  let doorIdSeq = 1;
  const glassWindows: GlassWindowObj[] = [];
  const glassWindowsGroup = new THREE.Group();
  worldGroup.add(glassWindowsGroup);
  const campfires: CampfireGroup[] = [];
  const christmasLampSpots: ChristmasLampSpot[] = [];
  const christmasPlazaSpots: ChristmasPlazaSpot[] = [];
  const christmasExtraStrings: ChristmasStringSpan[] = [];
  const christmasExtraWreaths: ChristmasWreathSpot[] = [];
  const christmasExtraLightAnchors: ChristmasLightAnchor[] = [];
  let christmasLampChainSeq = 1;

  // Single vertex-colored material + merged geometry per door leaf (cuts 8 draw calls/door -> 2, and eliminates 400+ shadow calls)
  const doorMergedMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.22,
  });
  const buildMergedDoorLeafGeo = (sideSign: 1 | -1): THREE.BufferGeometry => {
    const parts: THREE.BufferGeometry[] = [];
    const addColoredPart = (
      w: number,
      h: number,
      d: number,
      px: number,
      py: number,
      pz: number,
      hex: number,
    ) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(px, py, pz);
      const count = g.attributes.position.count;
      const colArr = new Float32Array(count * 3);
      const c = new THREE.Color(hex);
      for (let i = 0; i < count; i++) c.toArray(colArr, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      parts.push(g);
    };
    // Main wood door panel
    addColoredPart(1.48, 2.68, 0.12, sideSign * 0.74, 1.35, 0, 0x5d4037);
    // Inset frosted glass window pane
    addColoredPart(0.46, 0.62, 0.14, sideSign * 0.74, 1.82, 0, 0x7cb8db);
    // Brass door handle
    addColoredPart(0.08, 0.22, 0.22, sideSign * 1.32, 1.15, 0, 0xfacc15);
    // Iron kick-plate trim
    addColoredPart(1.50, 0.16, 0.13, sideSign * 0.74, 0.10, 0, 0x262b31);

    let vCount = 0;
    let iCount = 0;
    for (const p of parts) {
      vCount += p.attributes.position.count;
      iCount += p.index ? p.index.count : p.attributes.position.count;
    }
    const pos = new Float32Array(vCount * 3);
    const norm = new Float32Array(vCount * 3);
    const col = new Float32Array(vCount * 3);
    const idx = new Uint32Array(iCount);
    let vo = 0;
    let io = 0;
    for (const p of parts) {
      const pc = p.attributes.position.count;
      pos.set(p.attributes.position.array as Float32Array, vo * 3);
      norm.set(p.attributes.normal.array as Float32Array, vo * 3);
      col.set(p.attributes.color.array as Float32Array, vo * 3);
      if (p.index) {
        const src = p.index.array;
        for (let k = 0; k < src.length; k++) idx[io + k] = src[k] + vo;
        io += src.length;
      } else {
        for (let k = 0; k < pc; k++) idx[io + k] = vo + k;
        io += pc;
      }
      vo += pc;
      p.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    return out;
  };
  const doorLeftMergedGeo = buildMergedDoorLeafGeo(1);
  const doorRightMergedGeo = buildMergedDoorLeafGeo(-1);

  // Exact cached 4-pane Fortnite window texture (opaque & crisp — zero transparent overdraw)
  const windowTex = getFortniteTexture('window', maxAniso);
  const breakableGlassMat = new THREE.MeshStandardMaterial({
    map: windowTex,
    color: 0xffffff,
    roughness: 0.16,
    metalness: 0.18,
    envMapIntensity: 0.9,
  });
  const winGlassUnitGeo = new THREE.BoxGeometry(1, 1, 1);
  const houses: HouseFootprint[] = [];
  const indoorLootSpots: [number, number, number][] = [];
  const lajeLootSpots: [number, number, number][] = [];
  const bushes: BushSpot[] = [];
  const ziplines: ZiplineDef[] = [];
  const towerMaterials: THREE.MeshStandardMaterial[] = [];
  const towerLod1Materials: THREE.MeshStandardMaterial[] = [];
  const roadSegments: RoadSegmentDef[] = [];
  const isBermuda = mapId === 'bermuda';
  const isTropical = mapId === 'ilha_tropical';
  const isNovoRecomeco = mapId === 'novo_recomeco';
  const isAIlha = mapId === 'a_ilha';
  const aIlhaData: AIlhaMapData | undefined = isAIlha ? getAIlhaMapData(2026) : undefined;
  const isLargeMap = isBermuda || isTropical || isNovoRecomeco || isAIlha;

  // Inland Water Surface Level (lakes & rivers carve real underwater beds down to -2.3m beneath this level)
  const WATER_LEVEL = -0.18;

  // Helper to smoothly Catmull-Rom / linear-subdivide scenic river control points
  const buildSmoothRiverPath = (
    ctrl: [number, number, number][],
    subdivsPerSeg = 4,
  ): { x: number; z: number; w: number }[] => {
    const out: { x: number; z: number; w: number }[] = [];
    for (let i = 0; i < ctrl.length - 1; i++) {
      const p0 = ctrl[Math.max(0, i - 1)];
      const p1 = ctrl[i];
      const p2 = ctrl[i + 1];
      const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
      const steps = i === ctrl.length - 2 ? subdivsPerSeg + 1 : subdivsPerSeg;
      for (let s = 0; s < steps; s++) {
        const t = s / subdivsPerSeg;
        const t2 = t * t;
        const t3 = t2 * t;
        const cr = (v0: number, v1: number, v2: number, v3: number) =>
          0.5 *
          (2 * v1 +
            (-v0 + v2) * t +
            (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 +
            (-v0 + 3 * v1 - 3 * v2 + v3) * t3);
        out.push({
          x: cr(p0[0], p1[0], p2[0], p3[0]),
          z: cr(p0[1], p1[1], p2[1], p3[1]),
          w: p1[2] + (p2[2] - p1[2]) * t,
        });
      }
    }
    return out;
  };

  // Tropical Island sinuous central river path (headwaters in northern mountains -> southern ocean mouth)
  const tropicalRiverCenterX = (z: number) => Math.sin(z * 0.0046) * 44 + Math.sin(z * 0.0108 + 0.8) * 16;
  const tropicalRiverHalfW = (z: number) => {
    const mouthBoost = z > 360 ? ((z - 360) / 340) * 26 : 0;
    const sourceNarrow = z < -340 ? Math.max(0, (-340 - z) / 210) * 7 : 0;
    return 19 + mouthBoost - sourceNarrow;
  };

  // Real scenic rivers across all BR maps (clear of buildings & spanning underneath bridges!)
  const riverPath: { x: number; z: number; w: number }[] | undefined = isTropical
    ? Array.from({ length: 62 }, (_, idx) => {
        const z = -515 + idx * 20;
        return { x: tropicalRiverCenterX(z), z, w: tropicalRiverHalfW(z) * 2 };
      })
    : isBermuda
      ? buildSmoothRiverPath(
          [
            [58, -640, 42],
            [10, -518, 34], // Passes under Bullseye <-> Shipyard Bridge
            [-24, -412, 30],
            [-46, -310, 28],
            [-58, -230, 36], // Flows into Lago do Vale
            [42, -258, 28],
            [168, -296, 30],
            [282, -334, 32],
            [374, -354, 34], // Passes under Mill <-> Riverside Bridge & Cachoeira da Serra
            [478, -372, 38],
            [620, -350, 46], // Flows into East Ocean
          ],
          4,
        )
      : isNovoRecomeco
        ? buildSmoothRiverPath(
            [
              [340, -640, 40],
              [332, -480, 34],
              [344, -350, 30],
              [378, -245, 28], // Clear west of Mirante Leste & east of Bairro Norte
              [442, -135, 30],
              [472, -12, 32],
              [470, 118, 32],
              [485, 226, 34], // Passes under Estrada Praia Dourada Leste Bridge
              [508, 345, 42], // Feeds Lagoa Praia Leste
              [462, 480, 38],
              [418, 640, 46], // Flows into South Ocean
            ],
            4,
          )
        : undefined;

  // Precomputed river segment bounds for ultra-fast O(1) early-out in groundHeight / physics / spawning
  interface RiverSegCache {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    abx: number;
    abz: number;
    invLenSq: number;
    wa: number;
    wb: number;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  }
  const riverSegs: RiverSegCache[] = [];
  let riverMinX = 1e9;
  let riverMaxX = -1e9;
  let riverMinZ = 1e9;
  let riverMaxZ = -1e9;
  if (riverPath && riverPath.length >= 2) {
    for (let i = 0; i < riverPath.length - 1; i++) {
      const a = riverPath[i];
      const b = riverPath[i + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const lenSq = abx * abx + abz * abz;
      const segMaxHW = Math.max(a.w, b.w) * 0.5 + 32;
      const sMinX = Math.min(a.x, b.x) - segMaxHW;
      const sMaxX = Math.max(a.x, b.x) + segMaxHW;
      const sMinZ = Math.min(a.z, b.z) - segMaxHW;
      const sMaxZ = Math.max(a.z, b.z) + segMaxHW;
      if (sMinX < riverMinX) riverMinX = sMinX;
      if (sMaxX > riverMaxX) riverMaxX = sMaxX;
      if (sMinZ < riverMinZ) riverMinZ = sMinZ;
      if (sMaxZ > riverMaxZ) riverMaxZ = sMaxZ;
      riverSegs.push({
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        abx,
        abz,
        invLenSq: lenSq > 1e-4 ? 1 / lenSq : 0,
        wa: a.w * 0.5,
        wb: b.w * 0.5,
        minX: sMinX,
        maxX: sMaxX,
        minZ: sMinZ,
        maxZ: sMaxZ,
      });
    }
  }

  const riverDistInfo = (x: number, z: number): { dist: number; halfW: number } | null => {
    if (riverSegs.length === 0 || x < riverMinX || x > riverMaxX || z < riverMinZ || z > riverMaxZ) return null;
    let bestD = 1e9;
    let bestHW = 0;
    for (let i = 0; i < riverSegs.length; i++) {
      const sg = riverSegs[i];
      if (x < sg.minX || x > sg.maxX || z < sg.minZ || z > sg.maxZ) continue;
      let t = ((x - sg.ax) * sg.abx + (z - sg.az) * sg.abz) * sg.invLenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const dx = x - (sg.ax + sg.abx * t);
      const dz = z - (sg.az + sg.abz * t);
      const d = Math.hypot(dx, dz);
      if (d < bestD) {
        bestD = d;
        bestHW = sg.wa + (sg.wb - sg.wa) * t;
      }
    }
    return bestD < 1e8 ? { dist: bestD, halfW: bestHW } : null;
  };

  const inRiver = (x: number, z: number, pad = 0): boolean => {
    if (isTropical) {
      if (z < -525) return false;
      return Math.abs(x - tropicalRiverCenterX(z)) < tropicalRiverHalfW(z) + pad;
    }
    const info = riverDistInfo(x, z);
    return info !== null && info.dist < info.halfW + pad;
  };
  const inTropicalRiver = inRiver;

  // Playable scenic highland hills (morros) topped with giant landmark towers (clear of roads, lakes, airbase & river)
  interface GiantHillTowerSpec {
    x: number;
    z: number;
    r: number;
    h: number;
    flatR: number;
    towerH: number;
    name: string;
  }
  const giantHillTowers: GiantHillTowerSpec[] = isClash || isAIlha
    ? []
    : isNovoRecomeco
      ? [
          { x: 455, z: -245, r: 58, h: 20, flatR: 18, towerH: 56, name: 'MIRANTE LESTE' },
          { x: -455, z: 365, r: 56, h: 19, flatR: 17, towerH: 54, name: 'FAROL SUDOESTE' },
        ]
      : isTropical
        ? [
            { x: -415, z: -185, r: 58, h: 22, flatR: 18, towerH: 60, name: 'MORRO TORRE OESTE' },
            { x: 415, z: -175, r: 58, h: 22, flatR: 18, towerH: 58, name: 'MORRO TORRE LESTE' },
            { x: 405, z: 375, r: 56, h: 20, flatR: 17, towerH: 54, name: 'MORRO FAROL SUL' },
          ]
        : [
            { x: -185, z: -285, r: 58, h: 22, flatR: 18, towerH: 62, name: 'MORRO TORRE NORTE' },
            { x: 315, z: -245, r: 56, h: 20, flatR: 17, towerH: 56, name: 'MORRO SENTINELA' },
            { x: -275, z: 295, r: 58, h: 21, flatR: 18, towerH: 58, name: 'MORRO MIRANTE SUL' },
            { x: 365, z: 315, r: 55, h: 19, flatR: 17, towerH: 54, name: 'MORRO TITAN' },
          ];
  const hills: [number, number, number, number, number?][] = giantHillTowers.map((g) => [g.x, g.z, g.r, g.h, g.flatR]);
  // Natural playable rolling hills, ridges & climbable slopes ("subidas e ladeiras") clear of roads, lakes & rivers
  if (isBermuda) {
    hills.push(
      [95, 22, 42, 8.8, 10],     // Colina do Peak
      [185, 185, 42, 8.2, 10],   // Ladeira Central (Bimasakti / Kotatua)
      [-45, 455, 46, 9.2, 12],   // Subida Sul (Mars Electric / Factory)
      [-440, -155, 46, 10.5, 12],// Ladeira Oeste (acima Base Aérea)
      [-415, 365, 46, 9.8, 12],  // Morro Rim Nam Sul
      [-325, -412, 42, 8.5, 10], // Colina Norte (Observatory / Bullseye)
    );
  } else if (isTropical) {
    hills.push(
      [-255, -90, 40, 8.2, 10],  // Ladeira Vila Oeste Norte
      [255, -95, 40, 8.2, 10],   // Ladeira Vila Leste Norte
      [-255, 120, 40, 7.6, 10],  // Subida Sul-Oeste
      [255, 120, 40, 7.6, 10],   // Subida Sul-Leste
      [-115, 365, 42, 8.6, 10],  // Morro da Praia Oeste
      [115, 365, 42, 8.6, 10],   // Morro da Praia Leste
    );
  } else if (isNovoRecomeco) {
    // Morro Oeste (Favela do Morro — towering 24m hillside overlooking Cidade Central)
    hills.push([-295, 25, 165, 24, 48]);
    // Morro Norte (Fazendas & Terras Altas — lush 16m elevated highland plateau)
    hills.push([35, -355, 165, 16, 66]);
    // Additional tactical rolling slopes & ridges ("subidas e ladeiras")
    hills.push(
      [262, -245, 42, 8.8, 10],  // Ladeira Leste-Norte
      [-245, -355, 44, 9.2, 11], // Colina Enseada
      [262, 335, 42, 8.4, 10],   // Ladeira Porto Leste
      [-375, 225, 44, 9.5, 11],  // Subida do Farol
      [105, 318, 36, 6.4, 9],    // Colina do Porto Sul
    );
  }

  // Military Air Base ("Base Aérea" / Delegacia Central Helipontos) where helicopters are stationed
  const airBase: AirBaseInfo = isBermuda
    ? {
        x: -295,
        z: -55,
        w: 138,
        d: 94,
        helipads: [
          [-330, -73],
          [-282, -73],
          [-330, -37],
          [-282, -37],
        ],
      }
    : isNovoRecomeco
      ? {
          x: 238,
          z: 148,
          w: 98,
          d: 76,
          helipads: [
            [264, 130],
            [264, 166],
            [125, 425],
          ],
        }
      : isAIlha && aIlhaData
        ? {
            x: aIlhaData.militaryBase?.x ?? aIlhaData.helipads[0]?.[0] ?? 0,
            z: aIlhaData.militaryBase?.z ?? aIlhaData.helipads[0]?.[1] ?? 0,
            w: aIlhaData.militaryBase?.w ?? 0,
            d: aIlhaData.militaryBase?.d ?? 0,
            helipads: aIlhaData.helipads,
          }
        : {
            x: 0,
            z: 0,
            w: 0,
            d: 0,
            helipads: [],
          };

  // Spatial Hash Grids (24m cells) for O(1) surfaceHeight, physics pushOut, and raycasting
  const SPATIAL_CELL = 24;
  const spatialKey = (gx: number, gz: number) => (gx + 512) * 1024 + (gz + 512);
  const colliderGrid = new Map<number, ColliderBox[]>();
  const roofGrid = new Map<number, RoofSurface[]>();
  const rampGrid = new Map<number, StairRamp[]>();
  const dynamicColliders: ColliderBox[] = [];
  let spatialIndexBuilt = false;

  const insertIntoGrid = <T>(
    grid: Map<number, T[]>,
    item: T,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
  ) => {
    const gx0 = Math.floor(Math.min(x1, x2) / SPATIAL_CELL);
    const gx1 = Math.floor(Math.max(x1, x2) / SPATIAL_CELL);
    const gz0 = Math.floor(Math.min(z1, z2) / SPATIAL_CELL);
    const gz1 = Math.floor(Math.max(z1, z2) / SPATIAL_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = spatialKey(gx, gz);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  };

  const normalizeBoxBounds = (b: ColliderBox) => {
    if (b[0] > b[2]) {
      const tmp = b[0];
      b[0] = b[2];
      b[2] = tmp;
    }
    if (b[1] > b[3]) {
      const tmp = b[1];
      b[1] = b[3];
      b[3] = tmp;
    }
  };

  const buildSpatialIndex = () => {
    colliderGrid.clear();
    roofGrid.clear();
    rampGrid.clear();
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      normalizeBoxBounds(b);
      insertIntoGrid(colliderGrid, b, b[0], b[1], b[2], b[3]);
    }
    for (let i = 0; i < roofs.length; i++) {
      const r = roofs[i];
      if (r.x1 > r.x2) {
        const tmp = r.x1;
        r.x1 = r.x2;
        r.x2 = tmp;
      }
      if (r.z1 > r.z2) {
        const tmp = r.z1;
        r.z1 = r.z2;
        r.z2 = tmp;
      }
      insertIntoGrid(roofGrid, r, r.x1, r.z1, r.x2, r.z2);
    }
    for (let i = 0; i < stairRamps.length; i++) {
      const s = stairRamps[i];
      if (s.x1 > s.x2) {
        const tmp = s.x1;
        s.x1 = s.x2;
        s.x2 = tmp;
      }
      if (s.z1 > s.z2) {
        const tmp = s.z1;
        s.z1 = s.z2;
        s.z2 = tmp;
      }
      insertIntoGrid(rampGrid, s, s.x1, s.z1, s.x2, s.z2);
    }
    spatialIndexBuilt = true;
  };

  const addDynamicCollider = (b: ColliderBox) => {
    normalizeBoxBounds(b);
    colliders.push(b);
    dynamicColliders.push(b);
  };

  const removeDynamicCollider = (b: ColliderBox) => {
    const idx = colliders.indexOf(b);
    if (idx >= 0) colliders.splice(idx, 1);
    const dIdx = dynamicColliders.indexOf(b);
    if (dIdx >= 0) dynamicColliders.splice(dIdx, 1);
  };

  const pushOutAgainstBox = (o: { x: number; y: number; z: number; hit: number }, r: number, b: ColliderBox) => {
    if (b.disabled || o.y >= b[4] - 0.08 || o.y + 1.85 <= (b.minY ?? -10)) return;
    const rPad = r + 0.004;
    if (b.oriented) {
      const ob = b.oriented;
      const rx = o.x - ob.cx;
      const rz = o.z - ob.cz;
      const lx = rx * ob.ux + rz * ob.uz;
      const lz = rx * ob.fx + rz * ob.fz;
      const clx = Math.max(-ob.halfW, Math.min(lx, ob.halfW));
      const clz = Math.max(-ob.halfL, Math.min(lz, ob.halfL));
      const dlx = lx - clx;
      const dlz = lz - clz;
      const dSq = dlx * dlx + dlz * dlz;
      if (dSq < r * r) {
        let nxL = 0;
        let nzL = 0;
        let targetLx = lx;
        let targetLz = lz;
        if (dSq < 1e-8) {
          const penX = ob.halfW - Math.abs(lx);
          const penZ = ob.halfL - Math.abs(lz);
          if (penX < penZ) {
            nxL = lx >= 0 ? 1 : -1;
            targetLx = nxL * (ob.halfW + rPad);
          } else {
            nzL = lz >= 0 ? 1 : -1;
            targetLz = nzL * (ob.halfL + rPad);
          }
        } else {
          const d = Math.sqrt(dSq);
          targetLx = clx + (dlx / d) * rPad;
          targetLz = clz + (dlz / d) * rPad;
        }
        o.x = ob.cx + targetLx * ob.ux + targetLz * ob.fx;
        o.z = ob.cz + targetLx * ob.uz + targetLz * ob.fz;
        o.hit = 1;
      }
      return;
    }
    const cx = Math.max(b[0], Math.min(o.x, b[2]));
    const cz = Math.max(b[1], Math.min(o.z, b[3]));
    const dx = o.x - cx;
    const dz = o.z - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < r * r) {
      if (dSq < 1e-8) {
        const l = o.x - b[0];
        const rr = b[2] - o.x;
        const t = o.z - b[1];
        const bt = b[3] - o.z;
        const m = Math.min(l, rr, t, bt);
        if (m === l) o.x = b[0] - rPad;
        else if (m === rr) o.x = b[2] + rPad;
        else if (m === t) o.z = b[1] - rPad;
        else o.z = b[3] + rPad;
      } else {
        const d = Math.sqrt(dSq);
        o.x = cx + (dx / d) * rPad;
        o.z = cz + (dz / d) * rPad;
      }
      o.hit = 1;
    }
  };

  const pushOutCircle = (o: { x: number; y: number; z: number; hit: number }, r: number) => {
    let anyHit = 0;
    for (let pass = 0; pass < 5; pass++) {
      o.hit = 0;
      const gx0 = Math.floor((o.x - r) / SPATIAL_CELL);
      const gx1 = Math.floor((o.x + r) / SPATIAL_CELL);
      const gz0 = Math.floor((o.z - r) / SPATIAL_CELL);
      const gz1 = Math.floor((o.z + r) / SPATIAL_CELL);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const bucket = colliderGrid.get(spatialKey(gx, gz));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            pushOutAgainstBox(o, r, bucket[i]);
          }
        }
      }
      for (let i = 0; i < dynamicColliders.length; i++) {
        pushOutAgainstBox(o, r, dynamicColliders[i]);
      }
      if (o.hit) {
        anyHit = 1;
      } else {
        break;
      }
    }
    o.hit = anyHit;
  };

  const insideCollider = (x: number, y: number, z: number, b: ColliderBox, pad = 0): boolean => {
    if (b.disabled || y >= b[4] + (pad > 0 ? 0.3 : 0) || y < (b.minY ?? -50)) return false;
    if (b.oriented) {
      const ob = b.oriented;
      const rx = x - ob.cx;
      const rz = z - ob.cz;
      const lx = rx * ob.ux + rz * ob.uz;
      const lz = rx * ob.fx + rz * ob.fz;
      return Math.abs(lx) < ob.halfW + pad && Math.abs(lz) < ob.halfL + pad;
    }
    return x > b[0] - pad && x < b[2] + pad && z > b[1] - pad && z < b[3] + pad;
  };

  const raycastColliders = (x: number, y: number, z: number): ColliderBox | null => {
    const bucket = colliderGrid.get(spatialKey(Math.floor(x / SPATIAL_CELL), Math.floor(z / SPATIAL_CELL)));
    if (bucket) {
      for (let i = 0; i < bucket.length; i++) {
        const b = bucket[i];
        if (insideCollider(x, y, z, b, 0)) return b;
      }
    }
    for (let i = 0; i < dynamicColliders.length; i++) {
      const b = dynamicColliders[i];
      if (insideCollider(x, y, z, b, 0)) return b;
    }
    return null;
  };

  // Exact analytic Ray-AABB slab test returning hit distance in [0.001, maxT] or -1
  const intersectRayAABB = (
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
    maxT: number,
  ): number => {
    let tmin = 0.001;
    let tmax = maxT;

    if (Math.abs(dx) < 1e-8) {
      if (ox < minX || ox > maxX) return -1;
    } else {
      const inv = 1 / dx;
      let t1 = (minX - ox) * inv;
      let t2 = (maxX - ox) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }

    if (Math.abs(dy) < 1e-8) {
      if (oy < minY || oy > maxY) return -1;
    } else {
      const inv = 1 / dy;
      let t1 = (minY - oy) * inv;
      let t2 = (maxY - oy) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }

    if (Math.abs(dz) < 1e-8) {
      if (oz < minZ || oz > maxZ) return -1;
    } else {
      const inv = 1 / dz;
      let t1 = (minZ - oz) * inv;
      let t2 = (maxZ - oz) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }

    return tmin <= tmax && tmax >= 0.001 ? tmin : -1;
  };

  const intersectRayCollider = (
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxT: number,
    b: ColliderBox,
  ): number => {
    if (b.disabled) return -1;
    const minY = b.minY ?? -50;
    const maxY = b[4];
    if (b.oriented) {
      const ob = b.oriented;
      const rx = ox - ob.cx;
      const rz = oz - ob.cz;
      const lox = rx * ob.ux + rz * ob.uz;
      const loz = rx * ob.fx + rz * ob.fz;
      const ldx = dx * ob.ux + dz * ob.uz;
      const ldz = dx * ob.fx + dz * ob.fz;
      return intersectRayAABB(
        lox,
        oy,
        loz,
        ldx,
        dy,
        ldz,
        -ob.halfW,
        minY,
        -ob.halfL,
        ob.halfW,
        maxY,
        ob.halfL,
        maxT,
      );
    }
    return intersectRayAABB(ox, oy, oz, dx, dy, dz, b[0], minY, b[1], b[2], maxY, b[3], maxT);
  };

  const intersectRayRoof = (
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxT: number,
    r: RoofSurface,
  ): number => {
    const minY = r.topY - 0.34;
    const maxY = r.topY + 0.04;
    if (r.oriented) {
      const ob = r.oriented;
      const rx = ox - ob.cx;
      const rz = oz - ob.cz;
      const lox = rx * ob.ux + rz * ob.uz;
      const loz = rx * ob.fx + rz * ob.fz;
      const ldx = dx * ob.ux + dz * ob.uz;
      const ldz = dx * ob.fx + dz * ob.fz;
      return intersectRayAABB(
        lox,
        oy,
        loz,
        ldx,
        dy,
        ldz,
        -ob.halfW,
        minY,
        -ob.halfL,
        ob.halfW,
        maxY,
        ob.halfL,
        maxT,
      );
    }
    return intersectRayAABB(ox, oy, oz, dx, dy, dz, r.x1, minY, r.z1, r.x2, maxY, r.z2, maxT);
  };

  const _rayWorldResult: { hit: boolean; t: number; box?: ColliderBox } = {
    hit: false,
    t: 0,
    box: undefined,
  };

  const raycastWorldSegment = (
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
  ): { hit: boolean; t: number; box?: ColliderBox } => {
    let bestT = maxDist;
    let hit = false;
    let hitBox: ColliderBox | undefined;

    // 1. Dynamic colliders (ice walls, closed doors, clash barriers)
    for (let i = 0; i < dynamicColliders.length; i++) {
      const b = dynamicColliders[i];
      const t = intersectRayCollider(ox, oy, oz, dx, dy, dz, bestT, b);
      if (t >= 0 && t < bestT) {
        bestT = t;
        hit = true;
        hitBox = b;
      }
    }

    // 2. 2D DDA traversal over spatial grid (walls, buildings, trees, rocks, roofs & floors)
    let gx = Math.floor(ox / SPATIAL_CELL);
    let gz = Math.floor(oz / SPATIAL_CELL);
    const stepX = dx > 1e-8 ? 1 : dx < -1e-8 ? -1 : 0;
    const stepZ = dz > 1e-8 ? 1 : dz < -1e-8 ? -1 : 0;
    const tDeltaX = stepX !== 0 ? Math.abs(SPATIAL_CELL / dx) : 1e9;
    const tDeltaZ = stepZ !== 0 ? Math.abs(SPATIAL_CELL / dz) : 1e9;
    let tMaxX =
      stepX > 0
        ? ((gx + 1) * SPATIAL_CELL - ox) / dx
        : stepX < 0
          ? (gx * SPATIAL_CELL - ox) / dx
          : 1e9;
    let tMaxZ =
      stepZ > 0
        ? ((gz + 1) * SPATIAL_CELL - oz) / dz
        : stepZ < 0
          ? (gz * SPATIAL_CELL - oz) / dz
          : 1e9;

    let cellEntryT = 0;
    for (let step = 0; step < 96; step++) {
      if (cellEntryT > bestT) break;
      const key = spatialKey(gx, gz);
      const bucket = colliderGrid.get(key);
      if (bucket) {
        for (let i = 0; i < bucket.length; i++) {
          const b = bucket[i];
          const t = intersectRayCollider(ox, oy, oz, dx, dy, dz, bestT, b);
          if (t >= 0 && t < bestT) {
            bestT = t;
            hit = true;
            hitBox = b;
          }
        }
      }
      const rBucket = roofGrid.get(key);
      if (rBucket) {
        for (let i = 0; i < rBucket.length; i++) {
          const t = intersectRayRoof(ox, oy, oz, dx, dy, dz, bestT, rBucket[i]);
          if (t >= 0 && t < bestT) {
            bestT = t;
            hit = true;
            hitBox = undefined;
          }
        }
      }

      if (tMaxX < tMaxZ) {
        cellEntryT = tMaxX;
        tMaxX += tDeltaX;
        gx += stepX;
      } else {
        cellEntryT = tMaxZ;
        tMaxZ += tDeltaZ;
        gz += stepZ;
      }
    }

    // 3. Terrain / hills / mountains height intersection clamped to [0.04, bestT]
    if (bestT > 0.04) {
      let prevT = 0.04;
      const sampleStep = bestT > 90 ? 1.1 : 0.55;
      for (let t = 0.04; t <= bestT; t += sampleStep) {
        const px = ox + dx * t;
        const py = oy + dy * t;
        const pz = oz + dz * t;
        const gh = groundHeight(px, pz);
        if (py <= gh) {
          let lo = prevT;
          let hi = t;
          for (let k = 0; k < 4; k++) {
            const mid = (lo + hi) * 0.5;
            if (oy + dy * mid <= groundHeight(ox + dx * mid, oz + dz * mid)) hi = mid;
            else lo = mid;
          }
          if (hi < bestT) {
            bestT = hi;
            hit = true;
            hitBox = undefined;
          }
          break;
        }
        prevT = t;
      }
    }

    _rayWorldResult.hit = hit;
    _rayWorldResult.t = bestT;
    _rayWorldResult.box = hitBox;
    return _rayWorldResult;
  };

  const pointBlocked = (x: number, y: number, z: number, pad = 0): boolean => {
    const gx0 = Math.floor((x - pad) / SPATIAL_CELL);
    const gx1 = Math.floor((x + pad) / SPATIAL_CELL);
    const gz0 = Math.floor((z - pad) / SPATIAL_CELL);
    const gz1 = Math.floor((z + pad) / SPATIAL_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const bucket = colliderGrid.get(spatialKey(gx, gz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          if (insideCollider(x, y, z, bucket[i], pad)) return true;
        }
      }
    }
    for (let i = 0; i < dynamicColliders.length; i++) {
      if (insideCollider(x, y, z, dynamicColliders[i], pad)) return true;
    }
    return false;
  };

  // Natural Lakes & Coastal Channels (defined before groundHeight so real underwater lakebeds carve smoothly!)
  const lakes: LakeDef[] = isBermuda
    ? [
        { x: 350, z: 365, rx: 148, rz: 42, rot: -0.68 }, // Sentosa Channel
        { x: 245, z: -310, rx: 120, rz: 28, rot: 0.25 }, // Riverside Canal
        { x: -565, z: 255, rx: 64, rz: 46, rot: 0.3 }, // Rim Nam Bay
        { x: 110, z: -615, rx: 110, rz: 36, rot: 0.04 }, // Shipyard Cove
        { x: -75, z: -225, rx: 38, rz: 26, rot: 0.4 }, // Lago do Vale
      ]
    : isNovoRecomeco
      ? [
          { x: -335, z: -465, rx: 68, rz: 36, rot: 0.22 }, // Enseada Norte
          { x: 510, z: 345, rx: 56, rz: 34, rot: -0.42 }, // Lagoa Praia Leste
          { x: -210, z: 475, rx: 58, rz: 30, rot: 0.16 }, // Baía do Porto Oeste
          { x: 255, z: -375, rx: 44, rz: 28, rot: -0.25 }, // Lagoa das Palmeiras
        ]
      : isTropical
        ? [
            { x: tropicalRiverCenterX(-485), z: -485, rx: 38, rz: 30, rot: 0.1 }, // Lago da Nascente
            { x: -390, z: 340, rx: 44, rz: 28, rot: -0.35 }, // Lagoa Oeste
            { x: 410, z: 310, rx: 46, rz: 30, rot: 0.42 }, // Lagoa Leste
          ]
        : [];

  // Precomputed lake trig & bounds for zero-overhead groundHeight carving
  const lakeCaches = lakes.map((lk) => ({
    lk,
    cos: Math.cos(-lk.rot),
    sin: Math.sin(-lk.rot),
    maxBound: Math.max(lk.rx, lk.rz) * 1.24 + 8,
  }));

  const groundHeight = (x: number, z: number): number => {
    if (isAIlha && aIlhaData) {
      return aIlhaData.groundHeight(x, z);
    }
    let y = 0;
    for (let i = 0; i < hills.length; i++) {
      const h = hills[i];
      const dx = x - h[0];
      const dz = z - h[1];
      const r = h[2];
      if (Math.abs(dx) >= r || Math.abs(dz) >= r) continue;
      const dSq = dx * dx + dz * dz;
      if (dSq >= r * r) continue;
      const d = Math.sqrt(dSq);
      const flatR = h[4] || 0;
      if (d <= flatR) {
        if (h[3] > y) y = h[3];
      } else {
        const hy = h[3] * 0.5 * (1 + Math.cos((Math.PI * (d - flatR)) / (r - flatR)));
        if (hy > y) y = hy;
      }
    }
    if (y > 0.01) return y;

    // Carve real sculpted underwater lakebeds (down to -2.35m)
    let bedY = 0;
    for (let i = 0; i < lakeCaches.length; i++) {
      const lc = lakeCaches[i];
      const dx = x - lc.lk.x;
      const dz = z - lc.lk.z;
      if (Math.abs(dx) > lc.maxBound || Math.abs(dz) > lc.maxBound) continue;
      const lx = dx * lc.cos - dz * lc.sin;
      const lz = dx * lc.sin + dz * lc.cos;
      const eDist = Math.hypot(lx / lc.lk.rx, lz / lc.lk.rz);
      if (eDist < 1.18) {
        // Gentle sandy bank from 1.18 -> 0.45, flat-ish natural deep basin in center
        const t = Math.max(0, Math.min(1, (1.18 - eDist) / 0.78));
        const smooth = t * t * (3 - 2 * t);
        const ripple = Math.sin(x * 0.19) * Math.cos(z * 0.21) * 0.08 * smooth;
        const ly = -2.35 * smooth + ripple;
        if (ly < bedY) bedY = ly;
      }
    }

    // Carve real sculpted underwater riverbeds (down to -2.05m) on ALL maps with a river
    if (isTropical && z >= -528) {
      const rx = tropicalRiverCenterX(z);
      const hw = tropicalRiverHalfW(z);
      const dist = Math.abs(x - rx);
      const bankOuter = hw + 9.5;
      if (dist < bankOuter) {
        const t = Math.max(0, Math.min(1, (bankOuter - dist) / (hw * 0.72 + 9.5)));
        const smooth = t * t * (3 - 2 * t);
        const ripple = Math.sin(x * 0.22 + z * 0.08) * 0.07 * smooth;
        const ry = -2.10 * smooth + ripple;
        if (ry < bedY) bedY = ry;
      }
    } else if (riverSegs.length > 0) {
      const info = riverDistInfo(x, z);
      if (info) {
        const bankOuter = info.halfW + 9.0;
        if (info.dist < bankOuter) {
          const t = Math.max(0, Math.min(1, (bankOuter - info.dist) / (info.halfW * 0.75 + 9.0)));
          const smooth = t * t * (3 - 2 * t);
          const ripple = Math.sin(x * 0.21 - z * 0.17) * 0.07 * smooth;
          const ry = -1.95 * smooth + ripple;
          if (ry < bedY) bedY = ry;
        }
      }
    }

    return bedY;
  };

  const getWaterDepth = (x: number, z: number): number => {
    const gh = groundHeight(x, z);
    return gh < WATER_LEVEL ? WATER_LEVEL - gh : 0;
  };

  const surfaceHeight = (x: number, z: number, feetY = 9999): number => {
    let best = groundHeight(x, z);
    const key = spatialKey(Math.floor(x / SPATIAL_CELL), Math.floor(z / SPATIAL_CELL));
    const localRoofs = spatialIndexBuilt ? roofGrid.get(key) : roofs;
    if (localRoofs) {
      for (let i = 0; i < localRoofs.length; i++) {
        const r = localRoofs[i];
        let hit = false;
        if (r.oriented) {
          const ob = r.oriented;
          const rx = x - ob.cx;
          const rz = z - ob.cz;
          const lx = rx * ob.ux + rz * ob.uz;
          const lz = rx * ob.fx + rz * ob.fz;
          hit = Math.abs(lx) <= ob.halfW && Math.abs(lz) <= ob.halfL;
        } else {
          hit = x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2;
        }
        if (hit && feetY >= r.topY - 1.35 && r.topY > best) {
          best = r.topY;
        }
      }
    }
    const localRamps = spatialIndexBuilt ? rampGrid.get(key) : stairRamps;
    if (localRamps) {
      for (let i = 0; i < localRamps.length; i++) {
        const s = localRamps[i];
        if (s.oriented) {
          const ob = s.oriented;
          const rx = x - ob.cx;
          const rz = z - ob.cz;
          const lx = rx * ob.ux + rz * ob.uz;
          const lz = rx * ob.fx + rz * ob.fz;
          if (Math.abs(lx) <= ob.halfW && Math.abs(lz) <= ob.halfL) {
            const raw = (lz + ob.halfL) / Math.max(0.2, ob.halfL * 2);
            const t = Math.max(0, Math.min(1, s.dir === 1 ? raw : 1 - raw));
            const ry = s.baseY + t * (s.topY - s.baseY);
            if (feetY >= ry - 1.5 && feetY <= s.topY + 1.8 && ry > best) {
              best = ry;
            }
          }
        } else if (x >= s.x1 && x <= s.x2 && z >= s.z1 && z <= s.z2) {
          const span = s.axis === 'z' ? Math.max(0.2, s.z2 - s.z1) : Math.max(0.2, s.x2 - s.x1);
          const raw = s.axis === 'z' ? (z - s.z1) / span : (x - s.x1) / span;
          const t = Math.max(0, Math.min(1, s.dir === 1 ? raw : 1 - raw));
          const ry = s.baseY + t * (s.topY - s.baseY);
          if (feetY >= ry - 1.5 && feetY <= s.topY + 1.8 && ry > best) {
            best = ry;
          }
        }
      }
    }
    return best;
  };

  // Parachute / spawn trap guard: rejects solid interiors, hollow cliffs, and rim ocean pits, snapping to nearest safe ground/roof
  const findSafeLandingSpot = (
    rawX: number,
    rawZ: number,
    rawY: number,
  ): { x: number; y: number; z: number; relocated: boolean } => {
    const safeHalf = isClash ? H - 5 : H - 22;
    const baseX = Math.max(-safeHalf, Math.min(safeHalf, rawX));
    const baseZ = Math.max(-safeHalf, Math.min(safeHalf, rawZ));
    const probe = { x: baseX, y: rawY, z: baseZ, hit: 0 };

    const isSpotSafe = (cx: number, cy: number, cz: number): boolean => {
      if (Math.abs(cx) > safeHalf || Math.abs(cz) > safeHalf) return false;
      const gh = groundHeight(cx, cz);
      if (cy < gh - 0.15) return false;
      // Avoid deep ocean traps along island perimeter
      if (!isClash && cy < WATER_LEVEL - 0.65 && (Math.abs(cx) > H - 64 || Math.abs(cz) > H - 64)) return false;
      // Reject steep unwalkable mountain cores/cliff faces when landing directly on terrain
      const onRoof = cy > gh + 0.65;
      if (!onRoof) {
        const slope = Math.abs(groundHeight(cx + 2.0, cz) - gh) + Math.abs(groundHeight(cx, cz + 2.0) - gh);
        if (slope > 3.6) return false;
      }
      if (pointBlocked(cx, cy + 0.55, cz, 0.52) || pointBlocked(cx, cy + 1.45, cz, 0.46)) return false;
      return true;
    };

    const initialY = Math.max(groundHeight(baseX, baseZ), surfaceHeight(baseX, baseZ, rawY + 1.6));
    probe.y = initialY;
    pushOutCircle(probe, 0.72);
    const settledY = Math.max(groundHeight(probe.x, probe.z), surfaceHeight(probe.x, probe.z, probe.y + 1.2));
    if (isSpotSafe(probe.x, settledY, probe.z)) {
      const moved = Math.hypot(probe.x - rawX, probe.z - rawZ) > 0.35;
      return { x: probe.x, y: settledY, z: probe.z, relocated: moved };
    }

    // Concentric search to escape any narrow gap, sealed tower interior, or cliff pit
    const radii = [2.2, 4.2, 7.0, 11.0, 16.5, 24.0, 34.0];
    for (let ri = 0; ri < radii.length; ri++) {
      const rad = radii[ri];
      for (let ai = 0; ai < 12; ai++) {
        const ang = (ai / 12) * Math.PI * 2 + ri * 0.25;
        const cx = Math.max(-safeHalf, Math.min(safeHalf, baseX + Math.cos(ang) * rad));
        const cz = Math.max(-safeHalf, Math.min(safeHalf, baseZ + Math.sin(ang) * rad));
        const cy = Math.max(groundHeight(cx, cz), surfaceHeight(cx, cz, rawY + 6.0));
        if (isSpotSafe(cx, cy, cz)) {
          return { x: cx, y: cy, z: cz, relocated: true };
        }
      }
    }

    const fallbackY = Math.max(WATER_LEVEL + 0.2, groundHeight(baseX, baseZ));
    return { x: baseX, y: fallbackY, z: baseZ, relocated: true };
  };

  const inHill = (x: number, z: number, r: number) =>
    hills.some((h) => Math.hypot(x - h[0], z - h[1]) < h[2] + r);

  const nearAirBase = (x: number, z: number, m = 12) =>
    airBase.w > 0 && Math.abs(x - airBase.x) < airBase.w / 2 + m && Math.abs(z - airBase.z) < airBase.d / 2 + m;

  // Named POIs for Tactical Minimap & HUD Location Badge
  const pois: MapPoiDef[] = isBermuda
    ? [
        { name: 'Observatory', x: -490, z: -470, major: true },
        { name: 'Bullseye', x: -155, z: -490 },
        { name: 'Shipyard', x: 110, z: -535, major: true },
        { name: 'Mill', x: 495, z: -455, major: true },
        { name: 'Graveyard', x: -345, z: -295, major: true },
        { name: 'Serra das Montanhas', x: -455, z: -370, major: true },
        { name: 'Cachoeira da Serra', x: 375, z: -345, major: true },
        { name: 'Floresta Densa', x: 355, z: -245, major: true },
        { name: 'Riverside', x: 255, z: -235 },
        { name: 'Plantation', x: 210, z: -140 },
        { name: 'Base Aérea Militar', x: -295, z: -55, major: true },
        { name: 'Clock Tower', x: -135, z: 35, major: true },
        { name: 'Peak', x: 75, z: -35, major: true },
        { name: 'Keraton', x: 505, z: -15 },
        { name: 'Katulistiwa', x: -335, z: 130 },
        { name: 'Hospital Central', x: -245, z: 225, major: true },
        { name: 'Bimasakti Strip', x: -18, z: 175, major: true },
        { name: 'Kotatua', x: 335, z: 60 },
        { name: 'Rim Nam Village', x: -525, z: 215, major: true },
        { name: 'Cape Town', x: 515, z: 225, major: true },
        { name: 'Pochinok', x: -145, z: 345, major: true },
        { name: 'Factory', x: 115, z: 365, major: true },
        { name: 'Mars Electric', x: -225, z: 515, major: true },
        { name: 'Sentosa', x: 435, z: 495, major: true },
      ]
    : isNovoRecomeco
      ? [
          { name: 'Cidade Central', x: 35, z: -15, major: true },
          { name: 'Favela do Morro', x: -295, z: 25, major: true },
          { name: 'Delegacia Central', x: 222, z: 148, major: true },
          { name: 'Heliponto Central', x: 264, z: 148, major: true },
          { name: 'Morro Norte · Fazendas', x: 35, z: -355, major: true },
          { name: 'Porto Sul', x: 35, z: 425, major: true },
          { name: 'Cais dos Contêineres', x: -55, z: 445 },
          { name: 'Vila Leste', x: 365, z: -25, major: true },
          { name: 'Bairro Norte', x: 35, z: -155 },
          { name: 'Praia Dourada Sul', x: -235, z: 530, major: true },
          { name: 'Praia Dourada Leste', x: 505, z: 225, major: true },
          { name: 'Enseada Norte', x: -325, z: -410, major: true },
          { name: 'Bosque Noroeste', x: -455, z: -215 },
          { name: 'Mirante Leste', x: 455, z: -245, major: true },
          { name: 'Farol Sudoeste', x: -455, z: 365, major: true },
        ]
      : isTropical
        ? [
            { name: 'Montanhas do Norte', x: 0, z: -525, major: true },
            { name: 'Cachoeira da Nascente', x: 6, z: -435, major: true },
            { name: 'Serra Oeste', x: -310, z: -475 },
            { name: 'Serra Leste', x: 315, z: -465 },
            { name: 'Ponte Norte', x: tropicalRiverCenterX(-185), z: -185, major: true },
            { name: 'Vila Oeste', x: -175, z: -25, major: true },
            { name: 'Ponte Central', x: tropicalRiverCenterX(18), z: 18, major: true },
            { name: 'Vila Leste', x: 175, z: 15, major: true },
            { name: 'Porto Oeste', x: -215, z: 220, major: true },
            { name: 'Ponte Sul', x: tropicalRiverCenterX(225), z: 225, major: true },
            { name: 'Porto Leste', x: 215, z: 225, major: true },
            { name: 'Bosque das Bananeiras', x: -395, z: 65 },
            { name: 'Mata Tropical Leste', x: 405, z: -120 },
            { name: 'Foz do Rio', x: tropicalRiverCenterX(460), z: 460, major: true },
            { name: 'Praia Sul Oeste', x: -245, z: 545, major: true },
            { name: 'Praia Sul Leste', x: 260, z: 540, major: true },
          ]
        : isAIlha && aIlhaData
          ? aIlhaData.pois.map((p) => ({ name: p.name, x: p.wx, z: p.wz, major: p.major }))
          : [];

  const nearLake = (x: number, z: number, margin = 4): boolean =>
    lakeCaches.some((lc) => {
      const dx = x - lc.lk.x;
      const dz = z - lc.lk.z;
      const maxR = Math.max(lc.lk.rx, lc.lk.rz) + margin;
      if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) return false;
      const lx = dx * lc.cos - dz * lc.sin;
      const lz = dx * lc.sin + dz * lc.cos;
      const nx = lx / (lc.lk.rx + margin);
      const nz = lz / (lc.lk.rz + margin);
      return nx * nx + nz * nz < 1;
    });

  // Single-Draw-Call Unified Terrain Relief (Flat Island + Sloped Coastal Beaches + All Hills)
  // Powered by WebGL2 sampler2DArray (THREE.DataArrayTexture) + Baked RGBA Splat Map + Height-Blended Splatting
  const unifiedTerrain = buildUnifiedSplatTerrain({
    halfSize: H,
    isClash,
    isBermuda,
    isTropical,
    maxAniso,
    isWebGL2,
    hills,
    lakes,
    riverPath,
    groundHeight,
    useFullHeightfield: isAIlha,
    getMoisture: aIlhaData?.getMoisture,
  });
  const groundMesh = unifiedTerrain.mesh;

  // Realistic Animated Reflective Water Shader + Lake Basins & Shorelines
  const wc = document.createElement('canvas');
  wc.width = wc.height = 128;
  {
    const g = wc.getContext('2d')!;
    g.fillStyle = '#0e6e9e';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(110, 210, 245, 0.16)';
    g.lineWidth = 1.6;
    for (let i = 0; i < 14; i++) {
      g.beginPath();
      const y = Math.random() * 128;
      const x = Math.random() * 128;
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 16, y - 4, x + 36, y);
      g.stroke();
    }
  }
  const waterTexture = new THREE.CanvasTexture(wc);
  waterTexture.colorSpace = THREE.SRGBColorSpace;
  waterTexture.wrapS = waterTexture.wrapT = THREE.RepeatWrapping;
  waterTexture.repeat.set(52, 52);
  waterTexture.anisotropy = Math.min(8, maxAniso);

  const waterUniforms = {
    uWaterTime: { value: 0 },
    uWaterSunDir: { value: new THREE.Vector3(0.5, 0.85, 0.3).normalize() },
    uWaterSunColor: { value: new THREE.Color(0xfff4df) },
  };
  const foliageUniforms = {
    uFoliageTime: { value: 0 },
    uWindStrength: { value: 1.0 },
    uPlayerPos: { value: new THREE.Vector3(0, -100, 0) },
    uVehiclePos: { value: new THREE.Vector4(0, -100, 0, 0) },
  };
  // GPU-animated weather uniforms (zero per-frame JS vertex loops or VBO uploads on PC/Android/iOS)
  const weatherUniforms = {
    uTime: { value: 0 },
    uRainOpacity: { value: 0 },
    uSnowOpacity: { value: 0 },
    uWindX: { value: 0.24 },
  };

  const createRealWaterMaterial = (
    colorHex: number,
    opacity: number,
    waveScale: number,
    repeatTex: boolean,
    foamMode: 'sea' | 'lake' | 'river' = 'sea',
  ) => {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      map: repeatTex ? waterTexture : undefined,
      roughness: 0.06,
      metalness: 0.44,
      envMapIntensity: 1.68,
      transparent: true,
      opacity,
    });
    const foamId = foamMode === 'river' ? 2 : foamMode === 'lake' ? 1 : 0;
    mat.customProgramCacheKey = () => `real-water-max-v2-${waveScale}-${foamId}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterTime = waterUniforms.uWaterTime;
      shader.uniforms.uWaterSunDir = waterUniforms.uWaterSunDir;
      shader.uniforms.uWaterSunColor = waterUniforms.uWaterSunColor;
      shader.uniforms.uHalfIsland = { value: H };

      shader.vertexShader =
        `uniform float uWaterTime;\nvarying vec3 vWaterWorldPos;\nvarying vec2 vWaterLocalUv;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vWaterLocalUv = uv;
        vec4 wPos = modelMatrix * vec4(transformed, 1.0);
        vWaterWorldPos = wPos.xyz;
        float waveH = sin(wPos.x * 0.28 + uWaterTime * 1.9) * cos(wPos.z * 0.24 - uWaterTime * 1.4) * ${waveScale.toFixed(3)}
                    + sin((wPos.x + wPos.z) * 0.58 + uWaterTime * 2.5) * ${(waveScale * 0.45).toFixed(3)};
        transformed.y += waveH;
        `,
      );

      shader.fragmentShader =
        `uniform float uWaterTime;\nuniform vec3 uWaterSunDir;\nuniform vec3 uWaterSunColor;\nuniform float uHalfIsland;\nvarying vec3 vWaterWorldPos;\nvarying vec2 vWaterLocalUv;\n` +
        shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec3 toWaterCam = cameraPosition - vWaterWorldPos;
        float waterCamDist = length(toWaterCam);
        float rippleFade = 1.0 - smoothstep(42.0, 210.0, waterCamDist);
        float oceanSwell = sin(vWaterWorldPos.x * 0.042 + uWaterTime * 0.55) * cos(vWaterWorldPos.z * 0.038 - uWaterTime * 0.45) * 0.5 + 0.5;
        float cw1 = sin(vWaterWorldPos.x * 0.45 + uWaterTime * 1.8) * cos(vWaterWorldPos.z * 0.38 - uWaterTime * 1.5);
        float cw2 = sin(vWaterWorldPos.x * 1.15 - uWaterTime * 2.4 + sin(vWaterWorldPos.z * 0.8)) * 0.5;
        float nearCaustic = smoothstep(0.28, 1.0, (cw1 + cw2) * 0.5 + 0.5);
        float caustic = mix(0.28 + oceanSwell * 0.24, nearCaustic, rippleFade);
        float crestFoam = smoothstep(0.76, 0.98, nearCaustic) * 0.30 * rippleFade;
        // Animated Free Fire MAX shoreline surf foam around beaches, lakes & riverbanks
        float shoreBand = 0.0;
        ${
          foamId === 2
            ? `float bankDist = min(vWaterLocalUv.x, 1.0 - vWaterLocalUv.x);
               float foamWave = sin(vWaterLocalUv.y * 14.0 - uWaterTime * 3.1 + sin(vWaterWorldPos.x * 0.3)) * 0.5 + 0.5;
               shoreBand = (1.0 - smoothstep(0.02, 0.22, bankDist)) * (0.48 + 0.52 * foamWave);`
            : foamId === 1
              ? `float radDist = length(vWaterLocalUv - vec2(0.5)) * 2.0;
                 float foamWave = sin(radDist * 26.0 - uWaterTime * 2.8 + cw1 * 2.0) * 0.5 + 0.5;
                 shoreBand = smoothstep(0.74, 0.97, radDist) * (0.45 + 0.55 * foamWave);`
              : `float islandEdge = max(abs(vWaterWorldPos.x), abs(vWaterWorldPos.z));
                 float surfZone = 1.0 - smoothstep(1.0, 22.0, abs(islandEdge - (uHalfIsland + 18.0)));
                 float surfLine = sin((islandEdge - uHalfIsland) * 0.55 - uWaterTime * 2.2 + oceanSwell * 1.4) * 0.5 + 0.5;
                 shoreBand = surfZone * smoothstep(0.35, 0.92, surfLine) * (0.35 + 0.37 * rippleFade);`
        }
        vec3 viewW = toWaterCam / max(waterCamDist, 0.001);
        float dHxW = (cos(vWaterWorldPos.x * 0.55 + uWaterTime * 2.1) * 0.09 + cos((vWaterWorldPos.x - vWaterWorldPos.z) * 1.35 + uWaterTime * 3.1) * 0.05) * rippleFade
                   + cos(vWaterWorldPos.x * 0.045 + uWaterTime * 0.55) * 0.022;
        float dHzW = (sin(vWaterWorldPos.z * 0.52 - uWaterTime * 1.9) * 0.09 + sin((vWaterWorldPos.x + vWaterWorldPos.z) * 1.25 - uWaterTime * 2.7) * 0.05) * rippleFade
                   + sin(vWaterWorldPos.z * 0.042 - uWaterTime * 0.45) * 0.022;
        vec3 waveN = normalize(vec3(-dHxW, 1.0, -dHzW));
        float fresnel = pow(max(0.0001, 1.0 - max(dot(viewW, waveN), 0.0)), 3.2);
        vec3 sunDirW = normalize(uWaterSunDir);
        vec3 halfVec = normalize(viewW + sunDirW);
        float sunVis = smoothstep(-0.04, 0.24, sunDirW.y);
        float ndh = max(0.0001, dot(waveN, halfVec));
        float sunSpec = (pow(ndh, 96.0) * 1.25 + pow(ndh, 20.0) * 0.24) * sunVis;
        vec3 baseWater = mix(diffuseColor.rgb * 0.78, diffuseColor.rgb * 1.24 + vec3(0.05, 0.17, 0.22), caustic);
        vec3 skyTint = mix(vec3(0.18, 0.25, 0.40), vec3(0.58, 0.82, 0.99) * (0.65 + 0.35 * uWaterSunColor), sunVis);
        vec3 foamColor = mix(vec3(0.84, 0.94, 1.0), vec3(1.0, 0.96, 0.90), clamp(1.0 - sunDirW.y * 2.2, 0.0, 0.65));
        diffuseColor.rgb = mix(baseWater, skyTint, fresnel * 0.42) + foamColor * (crestFoam + shoreBand * 0.54) + uWaterSunColor * sunSpec;
        diffuseColor.a = clamp(diffuseColor.a + shoreBand * 0.22, 0.0, 0.98);
        `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
        #include <normal_fragment_maps>
        float normRippleFade = 1.0 - smoothstep(42.0, 210.0, length(cameraPosition - vWaterWorldPos));
        float dHx = (cos(vWaterWorldPos.x * 0.55 + uWaterTime * 2.1) * 0.08 + cos((vWaterWorldPos.x - vWaterWorldPos.z) * 1.35 + uWaterTime * 3.1) * 0.045) * normRippleFade;
        float dHz = (sin(vWaterWorldPos.z * 0.52 - uWaterTime * 1.9) * 0.08 + sin((vWaterWorldPos.x + vWaterWorldPos.z) * 1.25 - uWaterTime * 2.7) * 0.045) * normRippleFade;
        vec3 rippleWorldN = normalize(vec3(-dHx, 1.0, -dHz));
        vec3 rippleViewN = normalize((viewMatrix * vec4(rippleWorldN, 0.0)).xyz);
        normal = normalize(mix(normal, rippleViewN, 0.68 * normRippleFade));
        `,
      );
    };
    return mat;
  };

  const seaGeo = new THREE.PlaneGeometry(6000, 6000, 32, 32);
  seaGeo.rotateX(-Math.PI / 2);
  const seaMesh = new THREE.Mesh(
    seaGeo,
    createRealWaterMaterial(
      isAIlha ? 0x0c88b8 : isNovoRecomeco ? 0x0b7da8 : isTropical ? 0x16a4c6 : 0x1b79b8,
      isAIlha ? 0.90 : isNovoRecomeco || isTropical ? 0.94 : 0.96,
      isAIlha ? 0.08 : 0.06,
      true,
    ),
  );
  seaMesh.position.y = isAIlha ? WATER_LEVEL : -1.35;
  seaMesh.castShadow = false;
  seaMesh.receiveShadow = true;
  worldGroup.add(seaMesh);
  worldGroup.add(groundMesh);

  // Crystal-clear semi-transparent lake & river water surfaces floating cleanly at WATER_LEVEL (-0.18)
  // over the real sculpted underwater beds baked into UnifiedSplatTerrain (eliminates 2x extra disc draw calls!)
  const lakeWaterMat = createRealWaterMaterial(0x16a4be, 0.64, 0.022, false, 'lake');
  lakeWaterMat.depthWrite = false;
  const lakeReedGeoParts: THREE.BufferGeometry[] = [];
  const lakeReedTransforms: [number, number, number][] = [];
  const lakeRockTransforms: number[][] = [];

  for (const lk of lakes) {
    const waterGeo = new THREE.CircleGeometry(1, 44);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMesh = new THREE.Mesh(waterGeo, lakeWaterMat);
    waterMesh.position.set(lk.x, WATER_LEVEL, lk.z);
    waterMesh.rotation.y = lk.rot;
    waterMesh.scale.set(lk.rx * 1.12, 1, lk.rz * 1.12);
    waterMesh.castShadow = false;
    waterMesh.receiveShadow = false;
    waterMesh.renderOrder = 3;
    waterMesh.updateMatrix();
    waterMesh.matrixAutoUpdate = false;
    worldGroup.add(waterMesh);

    // Shoreline reeds, lakeside boulders & submerged underwater lakebed rocks!
    const c = Math.cos(lk.rot);
    const s = Math.sin(lk.rot);
    for (let k = 0; k < 28; k++) {
      const ang = (k / 28) * Math.PI * 2 + rnd(-0.08, 0.08);
      const rScale = rnd(0.98, 1.16);
      const lx = Math.cos(ang) * lk.rx * rScale;
      const lz = Math.sin(ang) * lk.rz * rScale;
      const wx = lk.x + lx * c - lz * s;
      const wz = lk.z + lx * s + lz * c;
      const gy = groundHeight(wx, wz);
      if (k % 3 === 0) {
        const rs = rnd(0.55, 1.35);
        lakeRockTransforms.push([wx, gy + 0.30 * rs, wz, rs * 1.2, rs * 0.72, rs, rnd(0, 6.28), 0x7b8288]);
      } else if (gy > WATER_LEVEL - 0.15) {
        lakeReedTransforms.push([wx, wz, rnd(0.85, 1.4)]);
      }
    }
    // Submerged lakebed stones resting on the true underwater floor
    for (let k = 0; k < 10; k++) {
      const ang = rnd(0, Math.PI * 2);
      const radF = rnd(0.2, 0.82);
      const lx = Math.cos(ang) * lk.rx * radF;
      const lz = Math.sin(ang) * lk.rz * radF;
      const wx = lk.x + lx * c - lz * s;
      const wz = lk.z + lx * s + lz * c;
      const gy = groundHeight(wx, wz);
      if (gy < WATER_LEVEL - 0.35) {
        const rs = rnd(0.65, 1.45);
        lakeRockTransforms.push([wx, gy + 0.25 * rs, wz, rs * 1.35, rs * 0.55, rs * 1.1, rnd(0, 6.28), 0x5c6b70]);
      }
    }
  }

  // Wide Crystalline River Surface Ribbon (works seamlessly for ANY curve/orientation on Bermuda, Novo Recomeço & Ilha Tropical!)
  if (riverPath && riverPath.length >= 2) {
    const buildOrientedRiverRibbon = (extraHalfW: number, yPos: number) => {
      const nPts = riverPath.length;
      const pos = new Float32Array(nPts * 2 * 3);
      const uvs = new Float32Array(nPts * 2 * 2);
      const idx: number[] = [];
      for (let i = 0; i < nPts; i++) {
        const prev = riverPath[Math.max(0, i - 1)];
        const pt = riverPath[i];
        const next = riverPath[Math.min(nPts - 1, i + 1)];
        let tx = next.x - prev.x;
        let tz = next.z - prev.z;
        const tLen = Math.hypot(tx, tz) || 1;
        tx /= tLen;
        tz /= tLen;
        // Perpendicular bank normal in XZ plane
        const nx = -tz;
        const nz = tx;
        const hw = pt.w * 0.5 + extraHalfW;
        const vBase = i * 2;
        pos[vBase * 3] = pt.x - nx * hw;
        pos[vBase * 3 + 1] = yPos;
        pos[vBase * 3 + 2] = pt.z - nz * hw;
        pos[(vBase + 1) * 3] = pt.x + nx * hw;
        pos[(vBase + 1) * 3 + 1] = yPos;
        pos[(vBase + 1) * 3 + 2] = pt.z + nz * hw;
        uvs[vBase * 2] = 0;
        uvs[vBase * 2 + 1] = i * 0.5;
        uvs[(vBase + 1) * 2] = 1;
        uvs[(vBase + 1) * 2 + 1] = i * 0.5;
        if (i < nPts - 1) {
          const a = vBase;
          const b = vBase + 1;
          const c = vBase + 2;
          const d = vBase + 3;
          idx.push(a, c, b, b, c, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };

    const riverWaterMat = createRealWaterMaterial(isTropical ? 0x1ac0d4 : 0x179cc0, 0.62, 0.020, false, 'river');
    riverWaterMat.depthWrite = false;
    const riverWaterMesh = new THREE.Mesh(buildOrientedRiverRibbon(5.5, WATER_LEVEL), riverWaterMat);
    riverWaterMesh.castShadow = false;
    riverWaterMesh.receiveShadow = false;
    riverWaterMesh.renderOrder = 3;
    riverWaterMesh.updateMatrix();
    riverWaterMesh.matrixAutoUpdate = false;
    worldGroup.add(riverWaterMesh);

    // Riverbank reeds, shoreline rocks & submerged riverbed stones along the real sculpted trough
    for (let i = 2; i < riverPath.length - 3; i++) {
      const prev = riverPath[i - 1];
      const pt = riverPath[i];
      const next = riverPath[i + 1];
      if (isTropical && (Math.abs(pt.z - -185) < 22 || Math.abs(pt.z - 18) < 22 || Math.abs(pt.z - 225) < 22)) continue;
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const tLen = Math.hypot(tx, tz) || 1;
      tx /= tLen;
      tz /= tLen;
      const nx = -tz;
      const nz = tx;
      for (const side of [-1, 1]) {
        const distBank = pt.w * 0.5 + rnd(3.2, 8.2);
        const bankX = pt.x + side * nx * distBank + rnd(-3, 3);
        const bankZ = pt.z + side * nz * distBank + rnd(-3, 3);
        const gy = groundHeight(bankX, bankZ);
        if (i % 3 === 0) {
          const rs = rnd(0.65, 1.55);
          lakeRockTransforms.push([bankX, gy + 0.30 * rs, bankZ, rs * 1.25, rs * 0.72, rs, rnd(0, 6.28), 0x828b92]);
        } else if (gy > WATER_LEVEL - 0.15) {
          lakeReedTransforms.push([bankX, bankZ, rnd(0.9, 1.45)]);
        }
      }
      // Submerged riverbed boulders resting on the real channel floor
      if (i % 4 === 0) {
        const subOff = rnd(-0.45, 0.45) * pt.w;
        const sx = pt.x + nx * subOff;
        const sz = pt.z + nz * subOff;
        const gy = groundHeight(sx, sz);
        if (gy < WATER_LEVEL - 0.4) {
          const rs = rnd(0.6, 1.35);
          lakeRockTransforms.push([sx, gy + 0.22 * rs, sz, rs * 1.3, rs * 0.52, rs, rnd(0, 6.28), 0x5c6d74]);
        }
      }
    }
  }

  // Lake & river reeds are registered into the Adaptive Density Quadtree below (eliminates unculled draw calls)

  // Globally cached exact Fortnite textures (generated ONCE per session — instant map loading)
  const brickTex = getFortniteTexture('brick', maxAniso);
  const favelaBrickTex = brickTex;
  const cementTex = getFortniteTexture('siding', maxAniso);
  const roofTex = getFortniteTexture('roof', maxAniso);
  const asphaltTex = getFortniteTexture('street', maxAniso);

  type BucketKey = 'roads' | 'brick' | 'favelaBrick' | 'cement' | 'roof' | 'iron' | 'glass';
  const CHUNK_GRID = isClash ? 1 : 4;
  const CHUNK_COUNT = CHUNK_GRID * CHUNK_GRID;
  const CHUNK_CELL_SIZE = (H * 2) / CHUNK_GRID;
  const CHUNK_RADIUS = CHUNK_CELL_SIZE * 0.72;

  interface SpatialChunk {
    cx: number;
    cz: number;
    centerX: number;
    centerZ: number;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    group: THREE.Group;
    buckets: Record<BucketKey, THREE.BufferGeometry[]>;
  }
  const spatialChunks: SpatialChunk[] = [];
  for (let cz = 0; cz < CHUNK_GRID; cz++) {
    for (let cx = 0; cx < CHUNK_GRID; cx++) {
      const grp = new THREE.Group();
      worldGroup.add(grp);
      const cMinX = -H + cx * CHUNK_CELL_SIZE;
      const cMinZ = -H + cz * CHUNK_CELL_SIZE;
      spatialChunks.push({
        cx,
        cz,
        centerX: cMinX + 0.5 * CHUNK_CELL_SIZE,
        centerZ: cMinZ + 0.5 * CHUNK_CELL_SIZE,
        minX: cMinX - 18,
        maxX: cMinX + CHUNK_CELL_SIZE + 18,
        minZ: cMinZ - 18,
        maxZ: cMinZ + CHUNK_CELL_SIZE + 18,
        group: grp,
        buckets: {
          roads: [],
          brick: [],
          favelaBrick: [],
          cement: [],
          roof: [],
          iron: [],
          glass: [],
        },
      });
    }
  }
  const getChunkIndex = (x: number, z: number) => {
    if (CHUNK_GRID === 1) return 0;
    const cx = Math.max(0, Math.min(CHUNK_GRID - 1, Math.floor(((x + H) / (H * 2)) * CHUNK_GRID)));
    const cz = Math.max(0, Math.min(CHUNK_GRID - 1, Math.floor(((z + H) / (H * 2)) * CHUNK_GRID)));
    return cz * CHUNK_GRID + cx;
  };

  // Building GPU Instancing Lists (w, h, d, x, y, z, color)
  type InstBoxSpec = [number, number, number, number, number, number, number];
  const detailIronBoxes: InstBoxSpec[] = [];
  const detailGlassBoxes: InstBoxSpec[] = [];
  const detailCementBoxes: InstBoxSpec[] = [];
  const structIronBoxes: InstBoxSpec[] = [];
  const structGlassBoxes: InstBoxSpec[] = [];

  const _col = new THREE.Color();
  const pushGeom = (bucket: BucketKey, g: THREE.BufferGeometry, x: number, y: number, z: number, c: number) => {
    g.translate(x, y, z);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    _col.setHex(c);
    for (let i = 0; i < n; i++) _col.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    spatialChunks[getChunkIndex(x, z)].buckets[bucket].push(g);
  };

  const scaleBoxUvs = (g: THREE.BufferGeometry, w: number, h: number, d: number, tileMeters = 2.6) => {
    const uv = g.attributes.uv;
    if (!uv) return;
    // BoxGeometry faces: 0: +x (d x h), 1: -x (d x h), 2: +y (w x d), 3: -y (w x d), 4: +z (w x h), 5: -z (w x h)
    const faceScales: [number, number][] = [
      [d / tileMeters, h / tileMeters],
      [d / tileMeters, h / tileMeters],
      [w / tileMeters, d / tileMeters],
      [w / tileMeters, d / tileMeters],
      [w / tileMeters, h / tileMeters],
      [w / tileMeters, h / tileMeters],
    ];
    for (let f = 0; f < 6; f++) {
      const [sx, sy] = faceScales[f];
      for (let v = 0; v < 4; v++) {
        const idx = f * 4 + v;
        if (idx < uv.count) {
          uv.setXY(idx, uv.getX(idx) * sx, uv.getY(idx) * sy);
        }
      }
    }
  };

  // Keeps U in [0..1] across road width so white curb edges + yellow dashed centerline align natively along road length!
  const scaleRoadBoxUvs = (g: THREE.BufferGeometry, len: number, tileLen = 10) => {
    const uv = g.attributes.uv;
    if (!uv) return;
    const vRep = Math.max(1, len / tileLen);
    for (let f = 0; f < 6; f++) {
      const isTopOrBot = f === 2 || f === 3;
      const sx = isTopOrBot ? 1.0 : vRep;
      const sy = isTopOrBot ? vRep : 1.0;
      for (let v = 0; v < 4; v++) {
        const idx = f * 4 + v;
        if (idx < uv.count) {
          uv.setXY(idx, uv.getX(idx) * sx, uv.getY(idx) * sy);
        }
      }
    }
  };

  const addBox = (
    bucket: BucketKey,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    c: number,
    tileMeters = 2.6,
  ) => {
    const maxDim = Math.max(w, h, d);
    const minDim = Math.min(w, h, d);
    const isDetailBox = bucket !== 'roads' && (maxDim < 2.2 || (minDim <= 0.22 && w * d < 4.5));
    if (isDetailBox) {
      if (bucket === 'iron') {
        detailIronBoxes.push([w, h, d, x, y, z, c]);
        return;
      }
      if (bucket === 'glass') {
        detailGlassBoxes.push([w, h, d, x, y, z, c]);
        return;
      }
      if (bucket === 'cement') {
        detailCementBoxes.push([w, h, d, x, y, z, c]);
        return;
      }
    } else if (bucket === 'iron') {
      structIronBoxes.push([w, h, d, x, y, z, c]);
      return;
    } else if (bucket === 'glass') {
      structGlassBoxes.push([w, h, d, x, y, z, c]);
      return;
    }

    const g = new THREE.BoxGeometry(w, h, d);
    if (bucket === 'brick' || bucket === 'favelaBrick' || bucket === 'cement' || bucket === 'roof') {
      scaleBoxUvs(g, w, h, d, tileMeters);
    } else if (bucket === 'roads') {
      if (d > w * 1.4) scaleRoadBoxUvs(g, d, 10);
      else scaleBoxUvs(g, w, h, d, 10);
    }
    pushGeom(bucket, g, x, y, z, c);
  };

  const sbx = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) =>
    addBox('cement', w, h, d, x, y, z, c);

  const wlBucket = (
    bucket: BucketKey,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    h: number,
    c: number,
    yBase = 0,
  ) => {
    addBox(bucket, x2 - x1, h, z2 - z1, (x1 + x2) / 2, yBase + h / 2, (z1 + z2) / 2, c);
    colliders.push([x1, z1, x2, z2, yBase + h]);
  };

  const wlSeg = (
    bucket: BucketKey,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    h: number,
    c: number,
    yBase = 0,
  ) => {
    if (x2 - x1 <= 0.02 || z2 - z1 <= 0.02 || h <= 0.02) return;
    addBox(bucket, x2 - x1, h, z2 - z1, (x1 + x2) / 2, yBase + h / 2, (z1 + z2) / 2, c);
    const col: ColliderBox = [x1, z1, x2, z2, yBase + h];
    if (yBase > 0.01) col.minY = yBase;
    colliders.push(col);
  };

  const wl = (x1: number, z1: number, x2: number, z2: number, h: number, c: number) =>
    wlBucket('cement', x1, z1, x2, z2, h, c);

  // Realistic concrete steps + iron handrails helper (along +Z or +X)
  const addStaircase = (
    x: number,
    y0: number,
    z: number,
    axis: 'x' | 'z',
    dir: 1 | -1,
    width: number,
    rise: number,
    run: number,
    steps: number,
    stepMat: BucketKey = 'cement',
    stepColor = 0xc5c9ce,
    railColor = 0x262b31,
  ) => {
    const stepH = rise / steps;
    const stepD = run / steps;
    for (let i = 0; i < steps; i++) {
      const cy = y0 + (i + 0.5) * stepH;
      const offset = dir * (i + 0.5) * stepD;
      if (axis === 'z') {
        addBox(stepMat, width, stepH, stepD * 1.05, x, cy, z + offset, stepColor, 1.8);
      } else {
        addBox(stepMat, stepD * 1.05, stepH, width, x + offset, cy, z, stepColor, 1.8);
      }
    }
    // Iron side stringers & handrail posts
    const halfW = width * 0.5 + 0.04;
    const midOffset = dir * run * 0.5;
    const midY = y0 + rise * 0.5;
    const len = Math.hypot(run, rise);
    const slope = Math.atan2(rise, run);
    if (axis === 'z') {
      const zMin = dir === 1 ? z : z - run;
      const zMax = dir === 1 ? z + run : z;
      stairRamps.push({
        x1: x - width * 0.55,
        z1: zMin - 0.15,
        x2: x + width * 0.55,
        z2: zMax + 0.15,
        axis: 'z',
        dir,
        baseY: y0,
        topY: y0 + rise,
      });
    } else {
      const xMin = dir === 1 ? x : x - run;
      const xMax = dir === 1 ? x + run : x;
      stairRamps.push({
        x1: xMin - 0.15,
        z1: z - width * 0.55,
        x2: xMax + 0.15,
        z2: z + width * 0.55,
        axis: 'x',
        dir,
        baseY: y0,
        topY: y0 + rise,
      });
    }
    for (const side of [-1, 1]) {
      // Handrail sloped bar
      const rail = new THREE.BoxGeometry(axis === 'z' ? 0.06 : len, 0.06, axis === 'z' ? len : 0.06);
      if (axis === 'z') {
        rail.rotateX(-dir * slope);
        pushGeom('iron', rail, x + side * halfW, midY + 0.85, z + midOffset, railColor);
      } else {
        rail.rotateZ(dir * slope);
        pushGeom('iron', rail, x + midOffset, midY + 0.85, z + side * halfW, railColor);
      }
      // Vertical iron posts at bottom, middle, top
      for (const f of [0.1, 0.5, 0.92]) {
        const py = y0 + f * rise + 0.42;
        const pOff = dir * f * run;
        if (axis === 'z') {
          addBox('iron', 0.05, 0.88, 0.05, x + side * halfW, py, z + pOff, railColor);
        } else {
          addBox('iron', 0.05, 0.88, 0.05, x + pOff, py, z + side * halfW, railColor);
        }
      }
    }
  };

  const ZQ: [number, number, number, number][] = isBermuda
    ? [
        [75, -35, -135, 35], // Peak -> Clock Tower
        [75, -35, -18, 175], // Peak -> Bimasakti Strip
        [495, -455, 255, -235], // Mill -> Riverside
        [-490, -470, -155, -490], // Observatory -> Bullseye
        [435, 495, 515, 225], // Sentosa -> Cape Town
        [-525, 215, -335, 130], // Rim Nam -> Katulistiwa
      ]
    : isNovoRecomeco
      ? [
          [-248, 25, -96, -15], // Favela do Morro -> Cidade Central
          [-252, 78, -118, 215], // Favela do Morro -> Acesso Porto
          [35, -288, 35, -152], // Morro Norte Fazendas -> Cidade Central
          [222, 118, 358, -18], // Delegacia Central -> Vila Leste
          [222, 180, 95, 392], // Delegacia Central -> Porto Sul
          [448, -238, 225, -152], // Mirante Leste -> Avenida Norte
        ]
      : isAIlha && aIlhaData
        ? (() => {
            const zList: [number, number, number, number][] = [];
            const s0 = aIlhaData.pois.find((p) => p.sector === 0);
            const s1 = aIlhaData.pois.find((p) => p.sector === 1);
            const s2 = aIlhaData.pois.find((p) => p.sector === 2);
            const s3 = aIlhaData.pois.find((p) => p.sector === 3);
            if (s0 && s1) zList.push([s0.wx + 16, s0.wz + 16, s1.wx - 16, s1.wz - 16]);
            if (s1 && s2) zList.push([s1.wx + 14, s1.wz + 14, s2.wx - 14, s2.wz - 14]);
            if (s2 && s0) zList.push([s2.wx - 14, s2.wz + 14, s0.wx + 14, s0.wz - 14]);
            if (s2 && s3) zList.push([s2.wx + 18, s2.wz + 18, s3.wx - 18, s3.wz - 18]);
            if (aIlhaData.favelas[0] && s0) {
              zList.push([aIlhaData.favelas[0].x + 28, aIlhaData.favelas[0].z, s0.wx - 18, s0.wz]);
            }
            return zList;
          })()
        : [];
  const FV: [number, number][] = isBermuda
    ? [
        [-525, 215], // Morro Rim Nam (Favela Costeira)
        [505, -15],  // Morro Keraton (Favela Leste)
        [-225, -365], // Morro do Norte (Favela Alta)
        [155, 365],  // Morro do Sul (Favela da Laje)
      ]
    : isTropical
      ? [
          [-265, 225], // Morro da Praia Tropical
          [260, -195], // Favela do Mirante Tropical
        ]
      : [];

  const distPointToSeg = (px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    if (lenSq === 0) return Math.hypot(px - x1, pz - z1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
    return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
  };

  const onRoad = (x: number, z?: number, extraPad = 3.5): boolean => {
    if (isLargeMap) {
      if (z === undefined) return false;
      return roadSegments.some((r) => distPointToSeg(x, z, r.x1, r.z1, r.x2, r.z2) < r.w * 0.5 + extraPad);
    }
    const onGrid = (c: number) => {
      const k = Math.round(c / 56);
      return Math.abs(c - 56 * k) < 8 && (Math.abs(k * 56) <= 252 || k % 2 === 0);
    };
    return onGrid(x) || (z !== undefined && onGrid(z));
  };

  // Exact rectangular footprint clearance checker against ALL roads, sidewalks & bridges
  // Guarantees ZERO buildings, houses, towers, stairs, porches or fences ever sit on a street!
  const boxOverlapsRoad = (x1: number, z1: number, x2: number, z2: number, sidewalkPad = 3.4): boolean => {
    if (!isLargeMap) return false;
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const halfW = (x2 - x1) * 0.5;
    const halfD = (z2 - z1) * 0.5;
    const diagR = Math.hypot(halfW, halfD);

    for (let i = 0; i < roadSegments.length; i++) {
      const r = roadSegments[i];
      const clearDist = r.w * 0.5 + sidewalkPad;
      // Fast reject using bounding radius
      if (distPointToSeg(cx, cz, r.x1, r.z1, r.x2, r.z2) >= clearDist + diagR + 1.0) continue;
      // Sample 9 points on the footprint (center, 4 corners, 4 edge midpoints) + 2 intermediate points along the road
      const pts: [number, number][] = [
        [cx, cz],
        [x1, z1],
        [x2, z1],
        [x1, z2],
        [x2, z2],
        [cx, z1],
        [cx, z2],
        [x1, cz],
        [x2, cz],
      ];
      for (let p = 0; p < pts.length; p++) {
        if (distPointToSeg(pts[p][0], pts[p][1], r.x1, r.z1, r.x2, r.z2) < clearDist) {
          return true;
        }
      }
      // Also check if the road segment passes cleanly through the box interior
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const len = Math.hypot(dx, dz) || 1;
      const tProj = Math.max(0, Math.min(1, ((cx - r.x1) * dx + (cz - r.z1) * dz) / (len * len)));
      const rx = r.x1 + dx * tProj;
      const rz = r.z1 + dz * tProj;
      if (rx >= x1 - clearDist && rx <= x2 + clearDist && rz >= z1 - clearDist && rz <= z2 + clearDist) {
        return true;
      }
    }
    return false;
  };

  const boxOverlapsExisting = (x1: number, z1: number, x2: number, z2: number, pad = 2.5): boolean => {
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const halfMax = Math.max(x2 - x1, z2 - z1) * 0.5;
    if (Math.abs(cx) > H - 46 - halfMax || Math.abs(cz) > H - 46 - halfMax) return true;
    if (nearAirBase(cx, cz, halfMax + pad + 4)) return true;
    if (nearLake(cx, cz, halfMax + pad + 4)) return true;
    if (inRiver(cx, cz, halfMax + pad + 6)) return true;
    if (inHill(cx, cz, halfMax + 2)) return true;
    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      if (x2 + pad > h[0] - 2.6 && x1 - pad < h[2] + 2.6 && z2 + pad > h[1] - 2.6 && z1 - pad < h[3] + 5.2) {
        return true;
      }
    }
    return false;
  };

  // Finds the nearest 100% road-free, sidewalk-free, lake-free, collision-free urban lot!
  const findClearLot = (
    prefX: number,
    prefZ: number,
    halfW: number,
    halfD: number,
    frontExtra = 4.6,
    sideExtra = 2.8,
  ): [number, number] | null => {
    if (!isBermuda && !isNovoRecomeco) return [prefX, prefZ];
    const check = (x: number, z: number) => {
      const x1 = x - halfW - sideExtra;
      const x2 = x + halfW + sideExtra;
      const z1 = z - halfD - 1.5;
      const z2 = z + halfD + frontExtra;
      return !boxOverlapsRoad(x1, z1, x2, z2, 3.6) && !boxOverlapsExisting(x1, z1, x2, z2, 2.2);
    };
    if (check(prefX, prefZ)) return [prefX, prefZ];
    for (let rad = 6; rad <= 96; rad += 6) {
      const steps = Math.max(12, Math.round((2 * Math.PI * rad) / 8));
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * Math.PI * 2;
        const cx = Math.round(prefX + Math.cos(ang) * rad);
        const cz = Math.round(prefZ + Math.sin(ang) * rad);
        if (check(cx, cz)) return [cx, cz];
      }
    }
    return null;
  };

  const nearFavela = (x: number, z: number, r: number) => FV.some((f) => Math.hypot(x - f[0], z - f[1]) < r);
  const nearZipline = (x: number, z: number, r: number) =>
    ZQ.some((q) => [[q[0], q[1]], [q[2], q[3]]].some((p) => Math.hypot(x - p[0], z - p[1]) < r));

  const isFreeGround = (x: number, z: number, m: number) =>
    (!isAIlha || (groundHeight(x, z) >= WATER_LEVEL + 0.55 && !aIlhaData?.isOnRoadMask(x, z))) &&
    !onRoad(x, z, m + 3.8) &&
    !nearZipline(x, z, 6) &&
    !nearAirBase(x, z, m + 4) &&
    !nearLake(x, z, m + 4) &&
    !inRiver(x, z, m + 5) &&
    !colliders.some((b) => x > b[0] - m && x < b[2] + m && z > b[1] - m && z < b[3] + m);

  const makeOriented = (cx: number, cz: number, ang: number, halfW: number, halfL: number): OrientedRect => ({
    cx,
    cz,
    ux: Math.cos(ang),
    uz: -Math.sin(ang),
    fx: Math.sin(ang),
    fz: Math.cos(ang),
    halfW,
    halfL,
  });

  const orientedBounds = (o: OrientedRect): [number, number, number, number] => {
    const ex = Math.abs(o.ux) * o.halfW + Math.abs(o.fx) * o.halfL;
    const ez = Math.abs(o.uz) * o.halfW + Math.abs(o.fz) * o.halfL;
    return [o.cx - ex, o.cz - ez, o.cx + ex, o.cz + ez];
  };

  // Roads: Real Textured Asphalt Highways, Sidewalks, Crosswalks, Streetlamps & Drivable/Walkable Bridges
  const addRoadSegment = (x1: number, z1: number, x2: number, z2: number, w = 11, y = 0.04, bridge = false, cityCurbs = false) => {
    roadSegments.push({ x1, z1, x2, z2, w, bridge });
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    const fx = dx / (len || 1);
    const fz = dz / (len || 1);
    const ux = Math.cos(ang);
    const uz = -Math.sin(ang);

    if (bridge) {
      const deckY = 3.25;
      const rampLen = Math.min(26, Math.max(18, len * 0.23));
      const deckLen = Math.max(10, len - rampLen * 2);
      const slopePitch = Math.atan2(deckY - 0.04, rampLen);
      const rampHyp = Math.hypot(rampLen, deckY - 0.04);

      // Central flat bridge deck (roof surface + exact street texture with native white curbs & yellow center dashes)
      const midDist = rampLen + deckLen * 0.5;
      const dcx = x1 + fx * midDist;
      const dcz = z1 + fz * midDist;
      const deckGeo = new THREE.BoxGeometry(w, 0.56, deckLen + 1.4);
      scaleRoadBoxUvs(deckGeo, deckLen + 1.4, 10);
      deckGeo.rotateY(ang);
      pushGeom('roads', deckGeo, dcx, deckY - 0.28, dcz, 0xffffff);

      const deckCurbW = new THREE.BoxGeometry(0.65, 0.22, deckLen + 1.4);
      deckCurbW.rotateY(ang);
      for (const side of [-1, 1]) {
        const curG = deckCurbW.clone();
        pushGeom('cement', curG, dcx + ux * side * (w * 0.48), deckY + 0.08, dcz + uz * side * (w * 0.48), 0xadb4bd);
      }

      const deckOrient = makeOriented(dcx, dcz, ang, w * 0.5 + 0.4, deckLen * 0.5 + 0.8);
      const deckAabb = orientedBounds(deckOrient);
      roofs.push({
        x1: deckAabb[0],
        z1: deckAabb[1],
        x2: deckAabb[2],
        z2: deckAabb[3],
        topY: deckY,
        minY: deckY - 1.4,
        oriented: deckOrient,
      });

      // Approach Ramp 1 (rising from ground at x1,z1 -> deckY)
      const r1cx = x1 + fx * (rampLen * 0.5);
      const r1cz = z1 + fz * (rampLen * 0.5);
      const r1Geo = new THREE.BoxGeometry(w, 0.48, rampHyp + 0.8);
      scaleRoadBoxUvs(r1Geo, rampHyp + 0.8, 10);
      r1Geo.rotateX(-slopePitch);
      r1Geo.rotateY(ang);
      pushGeom('roads', r1Geo, r1cx, (0.04 + deckY) * 0.5 - 0.22, r1cz, 0xffffff);
      const r1Orient = makeOriented(r1cx, r1cz, ang, w * 0.5 + 0.4, rampLen * 0.5 + 0.8);
      const r1Aabb = orientedBounds(r1Orient);
      stairRamps.push({
        x1: r1Aabb[0],
        z1: r1Aabb[1],
        x2: r1Aabb[2],
        z2: r1Aabb[3],
        axis: 'z',
        dir: 1,
        baseY: 0.04,
        topY: deckY,
        oriented: r1Orient,
      });

      // Approach Ramp 2 (descending from deckY -> ground at x2,z2)
      const r2cx = x1 + fx * (len - rampLen * 0.5);
      const r2cz = z1 + fz * (len - rampLen * 0.5);
      const r2Geo = new THREE.BoxGeometry(w, 0.48, rampHyp + 0.8);
      scaleRoadBoxUvs(r2Geo, rampHyp + 0.8, 10);
      r2Geo.rotateX(slopePitch);
      r2Geo.rotateY(ang);
      pushGeom('roads', r2Geo, r2cx, (0.04 + deckY) * 0.5 - 0.22, r2cz, 0xffffff);
      const r2Orient = makeOriented(r2cx, r2cz, ang, w * 0.5 + 0.4, rampLen * 0.5 + 0.8);
      const r2Aabb = orientedBounds(r2Orient);
      stairRamps.push({
        x1: r2Aabb[0],
        z1: r2Aabb[1],
        x2: r2Aabb[2],
        z2: r2Aabb[3],
        axis: 'z',
        dir: -1,
        baseY: 0.04,
        topY: deckY,
        oriented: r2Orient,
      });

      // Steel bridge side railings + OBB guardrails so vehicles & players stay safely on bridge
      for (const side of [-1, 1]) {
        const off = side * (w * 0.48);
        const deckRail = new THREE.BoxGeometry(0.32, 1.15, deckLen);
        deckRail.rotateY(ang);
        pushGeom('iron', deckRail, dcx + ux * off, deckY + 0.58, dcz + uz * off, 0x334155);

        const railOrient = makeOriented(dcx + ux * off, dcz + uz * off, ang, 0.35, deckLen * 0.5);
        const railAabb = orientedBounds(railOrient);
        colliders.push(Object.assign([railAabb[0], railAabb[1], railAabb[2], railAabb[3], deckY + 1.35] as ColliderBox, {
          minY: deckY - 0.4,
          oriented: railOrient,
        }));

        // Ramp side guardrails (visual + stepped OBB colliders)
        const r1Rail = new THREE.BoxGeometry(0.3, 1.1, rampHyp);
        r1Rail.rotateX(-slopePitch);
        r1Rail.rotateY(ang);
        pushGeom('iron', r1Rail, r1cx + ux * off, (0.04 + deckY) * 0.5 + 0.55, r1cz + uz * off, 0x334155);

        const r2Rail = new THREE.BoxGeometry(0.3, 1.1, rampHyp);
        r2Rail.rotateX(slopePitch);
        r2Rail.rotateY(ang);
        pushGeom('iron', r2Rail, r2cx + ux * off, (0.04 + deckY) * 0.5 + 0.55, r2cz + uz * off, 0x334155);

        const r1RailOrient = makeOriented(r1cx + ux * off, r1cz + uz * off, ang, 0.32, rampLen * 0.46);
        const r1RailAabb = orientedBounds(r1RailOrient);
        colliders.push(Object.assign([r1RailAabb[0], r1RailAabb[1], r1RailAabb[2], r1RailAabb[3], deckY + 1.2] as ColliderBox, {
          minY: 0.05,
          oriented: r1RailOrient,
        }));

        const r2RailOrient = makeOriented(r2cx + ux * off, r2cz + uz * off, ang, 0.32, rampLen * 0.46);
        const r2RailAabb = orientedBounds(r2RailOrient);
        colliders.push(Object.assign([r2RailAabb[0], r2RailAabb[1], r2RailAabb[2], r2RailAabb[3], deckY + 1.2] as ColliderBox, {
          minY: 0.05,
          oriented: r2RailOrient,
        }));
      }

      // Elevated suspension portal trusses & glowing bridge lamps + submerged river piers
      for (const f of [0.22, 0.36, 0.5, 0.64, 0.78]) {
        const dist = f * len;
        const px = x1 + fx * dist;
        const pz = z1 + fz * dist;
        const pH = dist < rampLen || dist > len - rampLen ? 2.4 : deckY + 0.6;
        for (const side of [-1, 1]) {
          addBox('cement', 1.4, pH + 1.4, 1.4, px + ux * side * (w * 0.42), pH * 0.5 - 0.5, pz + uz * side * (w * 0.42), 0x9aa1a8);
        }
        if (Math.abs(f - 0.36) < 0.05 || Math.abs(f - 0.64) < 0.05) {
          // Tall steel bridge portal arch
          for (const side of [-1, 1]) {
            addBox('iron', 0.65, 8.2, 0.65, px + ux * side * (w * 0.48), deckY + 4.1, pz + uz * side * (w * 0.48), 0x1e293b);
          }
          const cross = new THREE.BoxGeometry(w + 0.6, 0.65, 0.65);
          cross.rotateY(ang);
          pushGeom('iron', cross, px, deckY + 7.9, pz, 0x334155);
          const lamp = new THREE.BoxGeometry(1.1, 0.25, 0.35);
          lamp.rotateY(ang);
          pushGeom('glass', lamp, px, deckY + 7.5, pz, 0xfef08a);
        }
      }
      return;
    }

    // Unique tiny vertical stagger per road segment prevents crossing road intersections from Z-fighting!
    const segIdx = roadSegments.length;
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const sy = y + 0.09 + (segIdx % 9) * 0.016;
    const slabH = 0.16;
    const slabTop = sy + slabH * 0.5;
    const slab = new THREE.BoxGeometry(w, slabH, len + w * 0.36);
    scaleRoadBoxUvs(slab, len + w * 0.36, 10);
    slab.rotateY(ang);
    pushGeom('roads', slab, cx, sy, cz, 0xffffff);

    // Sidewalks & Streetlamps on city avenues and major intersections
    if (cityCurbs || w >= 11) {
      const curbLen = Math.max(8, len - 10);
      for (const side of [-1, 1]) {
        const sw = new THREE.BoxGeometry(2.2, 0.24, curbLen);
        scaleBoxUvs(sw, 2.2, 0.24, curbLen, 3);
        sw.rotateY(ang);
        pushGeom('cement', sw, cx + ux * side * (w * 0.5 + 1.15), 0.14, cz + uz * side * (w * 0.5 + 1.15), 0xb4bcc6);
      }
      // Crosswalk zebra bars near both ends of city streets
      for (const endD of [12, len - 12]) {
        if (len < 34 || (endD > len * 0.46 && endD < len * 0.54)) continue;
        for (let b = -3.4; b <= 3.4; b += 1.36) {
          const bar = new THREE.BoxGeometry(0.58, 0.04, 2.3);
          bar.rotateY(ang);
          pushGeom('roads', bar, x1 + fx * endD + ux * b, slabTop + 0.035, z1 + fz * endD + uz * b, 0xf8fafc);
        }
      }
    }

    // UE5 Urban Utility Streetlamp Poles + Overhead Multi-Strand Power Wiring along ALL streets & avenues!
    if (len >= 22) {
      const segChainId = christmasLampChainSeq++;
      const side = (segIdx % 2 === 0) ? 1 : -1;
      const poleSpacing = w >= 11 ? 30 : 34;
      const startOff = Math.min(14, len * 0.25);
      for (let d = startOff; d <= len - startOff; d += poleSpacing) {
        const lx = x1 + fx * d + ux * side * (w * 0.5 + 1.85);
        const lz = z1 + fz * d + uz * side * (w * 0.5 + 1.85);
        const ly = groundHeight(lx, lz);
        if (ly <= WATER_LEVEL + 0.45) continue;
        let tooClose = false;
        for (let k = 0; k < christmasLampSpots.length; k++) {
          const dxk = christmasLampSpots[k].x - lx;
          const dzk = christmasLampSpots[k].z - lz;
          if (dxk * dxk + dzk * dzk < 16 * 16) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;
        const dirX = -ux * side;
        const dirZ = -uz * side;
        christmasLampSpots.push({
          x: lx,
          y: ly,
          z: lz,
          yaw: Math.atan2(-dirZ, dirX),
          chainId: segChainId,
        });
      }
    }
  };

  // Smooth circular asphalt roundabout & concrete curb island at major highway junctions (eliminates jagged intersections!)
  const addRoundaboutJunction = (rx: number, rz: number, outerR = 16, islandR = 6.2) => {
    const apron = new THREE.CylinderGeometry(outerR, outerR + 0.5, 0.18, 28);
    pushGeom('roads', apron, rx, 0.15, rz, 0x2c323b);
    const ring = new THREE.CylinderGeometry(outerR - 0.8, outerR - 0.8, 0.04, 28);
    pushGeom('roads', ring, rx, 0.25, rz, 0x374151);
    const island = new THREE.CylinderGeometry(islandR, islandR + 0.4, 0.42, 24);
    pushGeom('cement', island, rx, 0.25, rz, 0xc3cbd4);
    // Decorative green planter core inside roundabout
    const planter = new THREE.CylinderGeometry(Math.max(2.2, islandR - 1.1), Math.max(2.2, islandR - 1.1), 0.14, 20);
    pushGeom('cement', planter, rx, 0.50, rz, 0x4b7735);
    // Small low curb collider only on central planter island so cars smoothly drive around the roundabout!
    colliders.push([rx - islandR * 0.72, rz - islandR * 0.72, rx + islandR * 0.72, rz + islandR * 0.72, 1.1]);
    // Festive 2027 Grand Christmas Tree centerpiece crowning the roundabout island
    christmasPlazaSpots.push({
      x: rx,
      y: 0.55,
      z: rz,
      scale: 1.04,
      withSnowman: false,
    });
  };

  if (isBermuda) {
    // Perimeter & Interior Bermuda Highways + Multi-Bridge Island Crossings
    addRoadSegment(-490, -470, -155, -490, 11, 0.04, false, true); // Observatory -> Bullseye
    addRoadSegment(-155, -490, 110, -535, 11.5, 0.04, true); // Bullseye -> Shipyard Cove Bridge
    addRoadSegment(110, -535, 495, -455, 11, 0.04, false, true); // Shipyard -> Mill
    addRoadSegment(495, -455, 255, -235, 11.5, 0.04, true); // Mill -> Riverside Canal Bridge
    addRoadSegment(255, -235, 210, -140, 10.5, 0.04, false, true); // Riverside -> Plantation
    addRoadSegment(210, -140, 505, -15, 10.5); // Plantation -> Keraton
    addRoadSegment(505, -15, 515, 225, 11, 0.04, false, true); // Keraton -> Cape Town
    addRoadSegment(515, 225, 435, 495, 11.5, 0.04, true); // Cape Town -> Sentosa Channel Bridge
    addRoadSegment(435, 495, 115, 365, 11.5, 0.04, true); // Sentosa -> Factory Bay Bridge
    addRoadSegment(115, 365, -145, 345, 11.5, 0.04, false, true); // Factory -> Pochinok
    addRoadSegment(-145, 345, -225, 515, 11, 0.04, false, true); // Pochinok -> Mars Electric
    addRoadSegment(-225, 515, -525, 215, 10.5); // Mars Electric -> Rim Nam
    addRoadSegment(-525, 215, -335, 130, 10.5, 0.04, false, true); // Rim Nam -> Katulistiwa
    addRoadSegment(-335, 130, -295, -55, 11); // Katulistiwa -> Hangar
    addRoadSegment(-295, -55, -345, -295, 10.5); // Hangar -> Graveyard
    addRoadSegment(-345, -295, -490, -470, 10.5); // Graveyard -> Observatory
    // Central Urban Cross Boulevards (Clock Tower, Peak, Bimasakti Strip, Kotatua)
    addRoadSegment(-335, 130, -135, 35, 12, 0.04, false, true); // Katulistiwa -> Clock Tower
    addRoadSegment(-135, 35, -18, 175, 13, 0.04, false, true); // Clock Tower -> Bimasakti Strip Avenue
    addRoadSegment(-18, 175, -145, 345, 12, 0.04, false, true); // Bimasakti Strip -> Pochinok
    addRoadSegment(-135, 35, 210, -140, 11, 0.04, false, true); // Clock Tower -> Plantation (Peak Boulevard)
    addRoadSegment(-18, 175, 335, 60, 11, 0.04, false, true); // Bimasakti Strip -> Kotatua
    addRoadSegment(335, 60, 515, 225, 11, 0.04, false, true); // Kotatua -> Cape Town
    addRoadSegment(-18, 175, 115, 365, 12, 0.04, false, true); // Bimasakti Strip -> Factory
    // Cross-Town Side Streets inside Clock Tower, Pochinok & Cape Town
    addRoadSegment(-190, 20, -80, 50, 8.5, 0.04, false, true);
    addRoadSegment(-205, 345, -80, 345, 8.5, 0.04, false, true);
    addRoadSegment(465, 225, 565, 225, 8.5, 0.04, false, true);

    // Clean Roundabout Junctions where major boulevards converge (zero Z-fighting & realistic city hubs)
    addRoundaboutJunction(-135, 35, 15.5, 5.2); // Clock Tower Hub
    addRoundaboutJunction(-18, 175, 17.5, 6.2); // Bimasakti Strip Central Hub
    addRoundaboutJunction(-145, 345, 14.5, 4.6); // Pochinok Junction
    addRoundaboutJunction(115, 365, 14.0, 4.4); // Factory Highway Junction
    addRoundaboutJunction(515, 225, 14.0, 4.4); // Cape Town Coastal Roundabout
    addRoundaboutJunction(335, 60, 13.0, 4.0); // Kotatua Hub
  } else if (isTropical) {
    // Packed-earth dirt roads connecting Vila Oeste & Vila Leste directly down to the riverbanks & bridges
    const addDirtRoad = (x1: number, z1: number, x2: number, z2: number, w = 9.5) => {
      roadSegments.push({ x1, z1, x2, z2, w, bridge: false });
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 1) return;
      const ang = Math.atan2(dx, dz);
      const cx = (x1 + x2) * 0.5;
      const cz = (z1 + z2) * 0.5;
      // Outer sandy earth shoulder
      const shoulder = new THREE.BoxGeometry(w + 2.4, 0.08, len + 2.4);
      shoulder.rotateY(ang);
      pushGeom('roads', shoulder, cx, 0.05, cz, 0xc9a672);
      // Warm compacted clay/dirt roadbed
      const dirt = new THREE.BoxGeometry(w, 0.11, len + 1.4);
      dirt.rotateY(ang);
      pushGeom('roads', dirt, cx, 0.075, cz, 0xb0834d);
      // Tire-rut center track shading
      const track = new THREE.BoxGeometry(w * 0.44, 0.03, Math.max(4, len - 2));
      track.rotateY(ang);
      pushGeom('roads', track, cx, 0.135, cz, 0x9b6e3c);
    };

    const addRiverBridge = (bz: number, w = 12) => {
      const rx = tropicalRiverCenterX(bz);
      const span = tropicalRiverHalfW(bz) * 2 + 26;
      const x1 = rx - span * 0.5;
      const x2 = rx + span * 0.5;
      roadSegments.push({ x1, z1: bz, x2, z2: bz, w, bridge: true });
      const deckY = 1.65;
      // Concrete bridge deck
      addBox('cement', span, 0.42, w, rx, deckY - 0.21, bz, 0xb9c0c8, 3.0);
      addBox('roads', span - 1.2, 0.08, w - 1.6, rx, deckY + 0.04, bz, 0x9c7b52, 3.0);
      roofs.push({
        x1: x1 - 0.5,
        z1: bz - w * 0.5,
        x2: x2 + 0.5,
        z2: bz + w * 0.5,
        topY: deckY + 0.08,
        minY: 0.4,
      });
      // Concrete bridge guardrails (both north & south edges)
      wlBucket('cement', x1 + 1, bz - w * 0.5 - 0.1, x2 - 1, bz - w * 0.5 + 0.42, 1.15, 0xcbd5e1, deckY);
      wlBucket('cement', x1 + 1, bz + w * 0.5 - 0.42, x2 - 1, bz + w * 0.5 + 0.1, 1.15, 0xcbd5e1, deckY);
      // Support piers down into riverbed
      for (let px = x1 + 10; px <= x2 - 10; px += 14) {
        addBox('cement', 1.4, deckY + 1.8, 1.4, px, (deckY - 1.8) * 0.5, bz - w * 0.36, 0x94a3b8);
        addBox('cement', 1.4, deckY + 1.8, 1.4, px, (deckY - 1.8) * 0.5, bz + w * 0.36, 0x94a3b8);
      }
      // Smooth approach ramps on West and East ends (walkable & drivable!)
      const rampLen = 11.5;
      const rampSteps = 7;
      for (const side of [-1, 1]) {
        const startX = side < 0 ? x1 - rampLen : x2;
        const endX = side < 0 ? x1 : x2 + rampLen;
        stairRamps.push({
          x1: Math.min(startX, endX),
          z1: bz - w * 0.5,
          x2: Math.max(startX, endX),
          z2: bz + w * 0.5,
          axis: 'x',
          dir: side < 0 ? 1 : -1,
          baseY: 0.08,
          topY: deckY + 0.08,
        });
        for (let s = 0; s < rampSteps; s++) {
          const t0 = s / rampSteps;
          const t1 = (s + 1) / rampSteps;
          const sh = (side < 0 ? t1 : 1 - t0) * deckY;
          const sx = startX + ((t0 + t1) * 0.5) * rampLen;
          addBox('cement', rampLen / rampSteps + 0.18, Math.max(0.18, sh), w, sx, sh * 0.5, bz, 0xb89668);
        }
      }
    };

    // 3 Bridges connecting Vila Oeste <-> Vila Leste across the wide central river
    const bxN = tropicalRiverCenterX(-185);
    const bxC = tropicalRiverCenterX(18);
    const bxS = tropicalRiverCenterX(225);
    addRiverBridge(-185, 11.5);
    addRiverBridge(18, 13.0);
    addRiverBridge(225, 11.5);

    // West Village Dirt Road Network (interconnecting houses down to the riverbank & bridges)
    addDirtRoad(-380, -185, bxN - 34, -185, 9.5);
    addDirtRoad(-395, 18, bxC - 34, 18, 10.5);
    addDirtRoad(-365, 225, bxS - 34, 225, 9.5);
    addDirtRoad(-185, -310, -185, 495, 10.0); // Main West Village Spine
    addDirtRoad(-325, -240, -325, 410, 8.8);  // Outer West Coastal Trail
    addDirtRoad(-185, -90, bxC - 36, -85, 8.2); // Riverbank access lane
    addDirtRoad(-185, 125, bxS - 38, 120, 8.2); // Riverbank access lane
    addDirtRoad(-325, 410, -185, 495, 9.0);     // South-West Beach Loop

    // East Village Dirt Road Network
    addDirtRoad(bxN + 34, -185, 385, -185, 9.5);
    addDirtRoad(bxC + 34, 18, 395, 18, 10.5);
    addDirtRoad(bxS + 34, 225, 370, 225, 9.5);
    addDirtRoad(185, -310, 185, 495, 10.0); // Main East Village Spine
    addDirtRoad(330, -245, 330, 410, 8.8);  // Outer East Coastal Trail
    addDirtRoad(bxC + 36, -80, 185, -85, 8.2); // Riverbank access lane
    addDirtRoad(bxS + 38, 130, 185, 125, 8.2); // Riverbank access lane
    addDirtRoad(330, 410, 185, 495, 9.0);      // South-East Beach Loop
  } else if (isNovoRecomeco) {
    // =========================================================================
    // NOVO RECOMEÇO: Paved Asphalt Avenue Grid connecting Cidade Central,
    // Delegacia Central + Heliponto, Morro Oeste Favela base, Morro Norte & Porto Sul
    // =========================================================================
    // East-West Urban Avenues
    addRoadSegment(-125, -155, 365, -155, 11.0, 0.04, false, true); // Av. Perimetral Norte
    addRoadSegment(-125, -15, 365, -15, 12.0, 0.04, false, true);   // Av. Central Novo Recomeço
    addRoadSegment(-125, 115, 215, 115, 11.5, 0.04, false, true);   // Av. Delegacia Central
    addRoadSegment(-125, 245, 365, 245, 10.5, 0.04, false, true);   // Av. Porto & Costa Sul
    // North-South Urban Boulevards
    addRoadSegment(-115, -205, -115, 295, 10.5, 0.04, false, true); // Av. Base do Morro (Favela)
    addRoadSegment(35, -215, 35, 395, 12.0, 0.04, false, true);     // Av. Principal (Norte <-> Porto Sul)
    addRoadSegment(175, -165, 175, 255, 11.0, 0.04, false, true);   // Av. Leste & Delegacia
    addRoadSegment(345, -175, 345, 315, 10.0, 0.04, false, true);   // Av. Vila Leste & Praia Dourada
    // Coastal & Tactical Connector Arterials
    addRoadSegment(35, 395, -95, 425, 10.0, 0.04, false, false);    // Acesso Cais dos Contêineres
    addRoadSegment(35, 395, 175, 395, 10.0, 0.04, false, false);    // Acesso Heliponto do Porto
    addRoadSegment(345, 245, 495, 225, 9.6, 0.04, true, false);    // Ponte Estrada Praia Dourada Leste sobre o Rio
    addRoadSegment(-115, 245, -265, 365, 9.2, 0.04, false, false);  // Estrada Praia Sul & Farol
    addRoadSegment(-115, -155, -255, -275, 9.0, 0.04, false, false);// Estrada Enseada Norte

    // Clean Roundabout Junctions at Major City Intersections
    addRoundaboutJunction(35, -15, 16.5, 5.8);   // Praça Novo Recomeço
    addRoundaboutJunction(175, 115, 14.5, 4.8);  // Rotatória Delegacia Central
    addRoundaboutJunction(-115, 115, 14.0, 4.6); // Acesso Morro Oeste (Favela)
    addRoundaboutJunction(35, -155, 14.5, 4.8);  // Portal Morro Norte (Fazendas)
    addRoundaboutJunction(35, 245, 14.5, 4.8);   // Portal Porto Sul
  }

  const HOUSE_MURO_PALETTE = [
    0xc5c2ba,
    0xcfc4b4,
    0xbebcb5,
    0xc9bda9,
    0xc0beb6,
    0xcbc0b2,
  ];
  const HOUSE_FABRIC_PALETTE = [
    0x2563eb, // Azul Royal
    0xb91c1c, // Vinho
    0x0f766e, // Petróleo
    0x92400e, // Caramelo Escuro
    0x4c1d95, // Roxo Veludo
    0x334155, // Grafite
    0x15803d, // Verde Musgo
  ];

  // Realistic Houses (Photorealistic Weathered Stucco, Terracotta Roofs, Dark Wood/Iron Frames, Breakable Reflective Glass)
  const buildHouse = (
    rawX: number,
    rawZ: number,
    _plasterTint: number,
    yBase = 0,
    forceOneStory = false,
    forceTwoStory = false,
    exactPos = false,
  ) => {
    const w = 14;
    const d = 12;
    const lot =
      !exactPos && isLargeMap && yBase <= 0.1
        ? findClearLot(rawX, rawZ, w * 0.5, d * 0.5, 5.2, 2.6)
        : ([rawX, rawZ] as [number, number]);
    if (!lot) return;
    if (isTropical && inTropicalRiver(lot[0], lot[1], 14)) return;
    const x = lot[0];
    const z = lot[1];
    const two = forceOneStory ? false : (forceTwoStory || Math.random() < 0.80);
    const brickWalls = Math.random() < 0.38;
    const t = 0.5;
    const h = two ? 7.6 : 4.2;
    const x1 = x - w / 2;
    const x2 = x + w / 2;
    const z1 = z - d / 2;
    const z2 = z + d / 2;
    const wallBucket: BucketKey = brickWalls ? 'brick' : 'cement';
    // UE 5.9 Real-Life Residential Architectural Stucco & Natural Stone Palette
    const sidingTints = [0xe8e2d6, 0xddd6c8, 0xd4cdc0, 0xcfd4d8, 0xe2d8c7, 0xc8c3b8];
    const randomHouseColor = sidingTints[(Math.random() * sidingTints.length) | 0];
    const wallColor = brickWalls ? 0xf2ece4 : randomHouseColor;
    const muroColor = HOUSE_MURO_PALETTE[(Math.random() * HOUSE_MURO_PALETTE.length) | 0];
    const fabricColor = HOUSE_FABRIC_PALETTE[(Math.random() * HOUSE_FABRIC_PALETTE.length) | 0];
    const bedFabricColor = HOUSE_FABRIC_PALETTE[(Math.random() * HOUSE_FABRIC_PALETTE.length) | 0];
    const rugColor = HOUSE_FABRIC_PALETTE[(Math.random() * HOUSE_FABRIC_PALETTE.length) | 0];
    const cementColor = 0xa8a39b;
    const plinthColor = 0x726e66; // Grounded dark weathered concrete skirt at house foundation
    const ironColor = 0x24262b; // Anodized charcoal-bronze real architectural window & door framing
    const woodDark = 0x4b311e;
    const woodLight = 0x825937;

    // Helper: Breakable Glass Window (batched into 1 single InstancedMesh draw call for the entire map!)
    const addBreakableWindow = (wx: number, wy: number, wz: number, alongZ: boolean, sillDir: number) => {
      const winId = glassWindows.length;
      const halfSpan = 0.9;
      const halfThick = 0.24;
      const winCol: ColliderBox = alongZ
        ? [wx - halfSpan, wz - halfThick, wx + halfSpan, wz + halfThick, wy + 0.68]
        : [wx - halfThick, wz - halfSpan, wx + halfThick, wz + halfSpan, wy + 0.68];
      winCol.minY = wy - 0.68;
      winCol.disabled = false;
      winCol.glassWindowId = winId;
      colliders.push(winCol);
      glassWindows.push({
        id: winId,
        x: wx,
        y: wy,
        z: wz,
        alongZ,
        broken: false,
        collider: winCol,
      });

      // Dark aluminum/iron window frame & concrete sill around the open cutout
      if (alongZ) {
        addBox('iron', 1.88, 0.08, 0.16, wx, wy + 0.70, wz, ironColor);
        addBox('iron', 1.88, 0.08, 0.16, wx, wy - 0.70, wz, ironColor);
        addBox('iron', 0.08, 1.40, 0.16, wx - 0.90, wy, wz, ironColor);
        addBox('iron', 0.08, 1.40, 0.16, wx + 0.90, wy, wz, ironColor);
        addBox('cement', 2.04, 0.14, 0.36, wx, wy - 0.76, wz + sillDir * 0.08, cementColor);
      } else {
        addBox('iron', 0.16, 0.08, 1.88, wx, wy + 0.70, wz, ironColor);
        addBox('iron', 0.16, 0.08, 1.88, wx, wy - 0.70, wz, ironColor);
        addBox('iron', 0.16, 1.40, 0.08, wx, wy, wz - 0.90, ironColor);
        addBox('iron', 0.16, 1.40, 0.08, wx, wy, wz + 0.90, ironColor);
        addBox('cement', 0.36, 0.14, 2.04, wx + sillDir * 0.08, wy - 0.76, wz, cementColor);
      }
    };

    // Helper: Build one floor's 4 exterior walls with REAL window cutouts & doorway opening
    const buildFloorWalls = (floorY: number, floorH: number, isUpper: boolean) => {
      const winBot = floorY + (isUpper ? 1.05 : 1.18);
      const winTop = winBot + 1.42;
      const winCenterY = (winBot + winTop) * 0.5;
      const sillH = winBot - floorY;
      const lintelH = floorY + floorH - winTop;

      // FRONT WALL (z2 - t .. z2): central doorway [x - 1.58 .. x + 1.58], left window [x - 5.35 .. x - 3.55], right window [x + 3.55 .. x + 5.35]
      wlSeg(wallBucket, x1, z2 - t, x - 5.35, z2, floorH, wallColor, floorY);
      wlSeg(wallBucket, x - 3.55, z2 - t, x - 1.58, z2, floorH, wallColor, floorY);
      wlSeg(wallBucket, x + 1.58, z2 - t, x + 3.55, z2, floorH, wallColor, floorY);
      wlSeg(wallBucket, x + 5.35, z2 - t, x2, z2, floorH, wallColor, floorY);
      // Front doorway lintel
      const doorTopY = floorY + 2.8;
      wlSeg(wallBucket, x - 1.58, z2 - t, x + 1.58, z2, floorY + floorH - doorTopY, wallColor, doorTopY);
      // Front window sills & lintels + breakable glass panes
      for (const ox of [-4.45, 4.45]) {
        wlSeg(wallBucket, x + ox - 0.9, z2 - t, x + ox + 0.9, z2, sillH, wallColor, floorY);
        wlSeg(wallBucket, x + ox - 0.9, z2 - t, x + ox + 0.9, z2, lintelH, wallColor, winTop);
        addBreakableWindow(x + ox, winCenterY, z2 - t * 0.5, true, 1);
      }

      // REAR WALL (z1 .. z1 + t): left window [x - 5.35 .. x - 3.55], right window [x + 3.55 .. x + 5.35]
      wlSeg(wallBucket, x1, z1, x - 5.35, z1 + t, floorH, wallColor, floorY);
      wlSeg(wallBucket, x - 3.55, z1, x + 3.55, z1 + t, floorH, wallColor, floorY);
      wlSeg(wallBucket, x + 5.35, z1, x2, z1 + t, floorH, wallColor, floorY);
      for (const ox of [-4.45, 4.45]) {
        wlSeg(wallBucket, x + ox - 0.9, z1, x + ox + 0.9, z1 + t, sillH, wallColor, floorY);
        wlSeg(wallBucket, x + ox - 0.9, z1, x + ox + 0.9, z1 + t, lintelH, wallColor, winTop);
        addBreakableWindow(x + ox, winCenterY, z1 + t * 0.5, true, -1);
      }

      // LEFT & RIGHT SIDE WALLS: centered window [z - 0.9 .. z + 0.9]
      for (const [sx1, sx2, sDir] of [
        [x1, x1 + t, -1],
        [x2 - t, x2, 1],
      ] as [number, number, number][]) {
        wlSeg(wallBucket, sx1, z1, sx2, z - 0.9, floorH, wallColor, floorY);
        wlSeg(wallBucket, sx1, z + 0.9, sx2, z2, floorH, wallColor, floorY);
        wlSeg(wallBucket, sx1, z - 0.9, sx2, z + 0.9, sillH, wallColor, floorY);
        wlSeg(wallBucket, sx1, z - 0.9, sx2, z + 0.9, lintelH, wallColor, winTop);
        addBreakableWindow((sx1 + sx2) * 0.5, winCenterY, z, false, sDir);
      }

      // Iron doorway frame
      addBox('iron', 0.1, 2.75, 0.18, x - 1.54, floorY + 1.38, z2 - 0.22, ironColor);
      addBox('iron', 0.1, 2.75, 0.18, x + 1.54, floorY + 1.38, z2 - 0.22, ironColor);
      addBox('iron', 3.16, 0.12, 0.2, x, floorY + 2.76, z2 - 0.22, ironColor);
    };

    // Helper: Hinged Interactive Double Door (2 merged static-matrix leaves instead of 8 meshes, frustum-culled!)
    const addDoubleDoor = (doorFloorY: number) => {
      const pivotLeft = new THREE.Group();
      pivotLeft.position.set(x - 1.5, doorFloorY, z2 - 0.25);
      const leafLeft = new THREE.Mesh(doorLeftMergedGeo, doorMergedMat);
      leafLeft.castShadow = false;
      leafLeft.receiveShadow = true;
      leafLeft.matrixAutoUpdate = false;
      leafLeft.updateMatrix();
      pivotLeft.add(leafLeft);
      pivotLeft.matrixAutoUpdate = false;
      pivotLeft.updateMatrix();
      doorsGroup.add(pivotLeft);

      const pivotRight = new THREE.Group();
      pivotRight.position.set(x + 1.5, doorFloorY, z2 - 0.25);
      const leafRight = new THREE.Mesh(doorRightMergedGeo, doorMergedMat);
      leafRight.castShadow = false;
      leafRight.receiveShadow = true;
      leafRight.matrixAutoUpdate = false;
      leafRight.updateMatrix();
      pivotRight.add(leafRight);
      pivotRight.matrixAutoUpdate = false;
      pivotRight.updateMatrix();
      doorsGroup.add(pivotRight);

      const doorCol: ColliderBox = [x - 1.58, z2 - t - 0.05, x + 1.58, z2 + 0.05, doorFloorY + 2.8];
      doorCol.minY = doorFloorY;
      doorCol.disabled = false;
      doorCol.penetrable = true;
      colliders.push(doorCol);
      doors.push({
        id: doorIdSeq++,
        pivot: pivotLeft,
        pivotRight,
        x,
        y: doorFloorY,
        z: z2 - 0.25,
        open: false,
        anim: 0,
        collider: doorCol,
      });
    };

    // Build 1st-floor walls with real breakable windows + front double door
    const groundFrontH = two ? 4.15 : h;
    buildFloorWalls(yBase, groundFrontH, false);
    addDoubleDoor(yBase);

    // Grounded weathered concrete foundation plinth, hillside skirt & 2027 covered entrance porch
    if (yBase > 0.1) {
      addBox('cement', w + 0.72, 2.3, d + 0.72, x, yBase - 1.12, z, 0x7b766c, 3.0);
      const plinthCol: ColliderBox = [x1 - 0.36, z1 - 0.36, x2 + 0.36, z2 + 0.36, yBase - 0.04];
      plinthCol.minY = yBase - 2.35;
      colliders.push(plinthCol);
    }
    for (const cx of [x1, x2]) {
      for (const cz of [z1, z2]) {
        addBox('cement', 0.65, h + 0.25, 0.65, cx, yBase + h / 2, cz, cementColor);
      }
    }
    addBox('cement', w + 0.34, 0.62, 0.20, x, yBase + 0.31, z1 - 0.08, plinthColor);
    addBox('cement', w + 0.34, 0.62, 0.20, x, yBase + 0.31, z2 + 0.08, plinthColor);
    addBox('cement', 0.20, 0.62, d + 0.34, x1 - 0.08, yBase + 0.31, z, plinthColor);
    addBox('cement', 0.20, 0.62, d + 0.34, x2 + 0.08, yBase + 0.31, z, plinthColor);
    addBox('cement', w, 0.12, d, x, yBase + 0.06, z, 0xb5b1a8);
    // Covered 2027 Entrance Porch Canopy + Steps
    addBox('cement', 4.6, 0.2, 1.8, x, yBase + 3.06, z2 + 0.9, 0xd4cfc5);
    addBox('iron', 0.14, 3.0, 0.14, x - 2.15, yBase + 1.5, z2 + 1.65, ironColor);
    addBox('iron', 0.14, 3.0, 0.14, x + 2.15, yBase + 1.5, z2 + 1.65, ironColor);
    addBox('cement', 3.8, 0.14, 1.1, x, yBase + 0.07, z2 + 0.55, 0xb5b0a6);

    // =========================================================================
    // 1ST FLOOR COMPLETE INTERIOR FURNITURE (Living Room + Dining + Kitchen)
    // Leaves central doorway corridor [x - 1.6 .. x + 1.6] 100% open & snag-free
    // =========================================================================
    const yF1 = yBase + 0.12;
    // Living Room Rug (raised +0.03m to prevent Z-fighting)
    addBox('cement', 3.6, 0.04, 2.8, x - 3.6, yF1 + 0.02, z + 0.9, rugColor);
    // 3-Seat Sofa along left interior wall
    addBox('cement', 1.0, 0.42, 2.8, x1 + 1.15, yF1 + 0.21, z + 1.1, fabricColor);
    addBox('cement', 0.26, 0.62, 2.8, x1 + 0.78, yF1 + 0.68, z + 1.1, fabricColor);
    addBox('cement', 1.0, 0.34, 0.24, x1 + 1.15, yF1 + 0.56, z - 0.2, fabricColor);
    addBox('cement', 1.0, 0.34, 0.24, x1 + 1.15, yF1 + 0.56, z + 2.4, fabricColor);
    addBox('cement', 0.28, 0.28, 0.38, x1 + 1.02, yF1 + 0.54, z + 0.35, 0xf8fafc); // pillow 1
    addBox('cement', 0.28, 0.28, 0.38, x1 + 1.02, yF1 + 0.54, z + 1.85, 0xfef08a); // pillow 2
    const sofaCol: ColliderBox = [x1 + 0.62, z - 0.34, x1 + 1.68, z + 2.54, yF1 + 0.98];
    sofaCol.minY = yBase;
    colliders.push(sofaCol);

    // Coffee Table in front of sofa
    addBox('cement', 0.85, 0.08, 1.45, x1 + 2.75, yF1 + 0.48, z + 1.1, woodLight);
    for (const [lx, lz] of [[-0.34, -0.62], [0.34, -0.62], [-0.34, 0.62], [0.34, 0.62]]) {
      addBox('iron', 0.07, 0.44, 0.07, x1 + 2.75 + lx, yF1 + 0.22, z + 1.1 + lz, ironColor);
    }

    // TV Stand & Flatscreen TV on rear-left wall
    addBox('cement', 2.4, 0.58, 0.62, x - 3.6, yF1 + 0.29, z1 + 0.92, woodDark);
    addBox('iron', 1.85, 1.02, 0.09, x - 3.6, yF1 + 1.14, z1 + 0.84, 0x111827);
    addBox('glass', 1.72, 0.90, 0.04, x - 3.6, yF1 + 1.14, z1 + 0.90, 0x38bdf8);

    // Dining Table & 4 Chairs on east side
    const dtX = x + 3.7;
    const dtZ = z + 1.3;
    addBox('cement', 1.35, 0.09, 2.25, dtX, yF1 + 0.78, dtZ, woodLight);
    for (const [lx, lz] of [[-0.58, -1.0], [0.58, -1.0], [-0.58, 1.0], [0.58, 1.0]]) {
      addBox('cement', 0.09, 0.75, 0.09, dtX + lx, yF1 + 0.375, dtZ + lz, woodDark);
    }
    const tableCol: ColliderBox = [dtX - 0.7, dtZ - 1.15, dtX + 0.7, dtZ + 1.15, yF1 + 0.88];
    tableCol.minY = yBase;
    colliders.push(tableCol);
    // 4 Dining Chairs (2 west, 2 east of table)
    for (const side of [-1, 1]) {
      for (const czOff of [-0.58, 0.58]) {
        const chX = dtX + side * 0.92;
        const chZ = dtZ + czOff;
        addBox('cement', 0.46, 0.07, 0.46, chX, yF1 + 0.45, chZ, woodDark);
        addBox('cement', 0.07, 0.50, 0.46, chX + side * 0.2, yF1 + 0.72, chZ, woodDark);
        addBox('iron', 0.05, 0.44, 0.05, chX - 0.18, yF1 + 0.22, chZ - 0.18, ironColor);
        addBox('iron', 0.05, 0.44, 0.05, chX + 0.18, yF1 + 0.22, chZ - 0.18, ironColor);
        addBox('iron', 0.05, 0.44, 0.05, chX - 0.18, yF1 + 0.22, chZ + 0.18, ironColor);
        addBox('iron', 0.05, 0.44, 0.05, chX + 0.18, yF1 + 0.22, chZ + 0.18, ironColor);
      }
    }

    // Kitchen Counter, Sink & Tall Refrigerator in rear-right corner
    addBox('cement', 2.8, 0.88, 0.85, x + 3.2, yF1 + 0.44, z1 + 1.0, 0xe2e8f0);
    addBox('cement', 2.9, 0.08, 0.92, x + 3.2, yF1 + 0.90, z1 + 1.0, 0x475569);
    addBox('iron', 0.75, 0.06, 0.52, x + 2.8, yF1 + 0.95, z1 + 1.0, 0x94a3b8);
    // Tall Stainless Refrigerator
    addBox('cement', 1.05, 2.05, 0.95, x2 - 1.15, yF1 + 1.025, z1 + 1.08, 0xe5e7eb);
    addBox('iron', 0.06, 0.75, 0.06, x2 - 1.62, yF1 + 1.35, z1 + 1.56, 0x64748b);
    const fridgeCol: ColliderBox = [x2 - 1.7, z1 + 0.58, x2 - 0.6, z1 + 1.58, yF1 + 2.08];
    fridgeCol.minY = yBase;
    colliders.push(fridgeCol);

    // Front concrete porch steps + iron porch columns
    addBox('cement', 4.4, 0.28, 2.4, x, yBase + 0.14, z2 + 1.2, 0xc3c8ce);
    addBox('cement', 4.4, 0.14, 0.7, x, yBase + 0.07, z2 + 2.65, 0xb6bcc2);
    addBox('iron', 0.22, 2.6, 0.22, x - 2.05, yBase + 1.45, z2 + 2.1, ironColor);
    addBox('iron', 0.22, 2.6, 0.22, x + 2.05, yBase + 1.45, z2 + 2.1, ironColor);
    addBox('cement', 4.9, 0.22, 2.6, x, yBase + 2.88, z2 + 1.3, cementColor);
    roofs.push({ x1: x - 2.3, z1: z2, x2: x + 2.3, z2: z2 + 2.4, topY: yBase + 0.28, minY: yBase });

    const roofTop = yBase + h + 0.36;

    if (two) {
      // Walkable 2nd-floor interior floor slab + 2nd-floor walls w/ breakable windows + balcony double door!
      addBox('cement', w + 0.2, 0.34, d + 0.2, x, yBase + 4.15, z, cementColor);
      roofs.push({
        x1: x1 + 0.25,
        z1: z1 + 0.25,
        x2: x2 - 0.25,
        z2: z2 + 0.1,
        topY: yBase + 4.32,
        minY: yBase + 3.1,
      });
      buildFloorWalls(yBase + 4.15, h - 4.15, true);
      addDoubleDoor(yBase + 4.15);

      // =========================================================================
      // 2ND FLOOR COMPLETE INTERIOR FURNITURE (Master Bedroom + Study)
      // =========================================================================
      const yF2 = yBase + 4.32;
      // Double Bed in rear-left corner
      addBox('cement', 2.3, 0.34, 2.6, x1 + 2.4, yF2 + 0.17, z1 + 2.1, woodDark);
      addBox('cement', 2.3, 1.12, 0.16, x1 + 2.4, yF2 + 0.58, z1 + 0.84, woodDark); // headboard
      addBox('cement', 2.15, 0.24, 2.42, x1 + 2.4, yF2 + 0.44, z1 + 2.12, 0xf8fafc); // mattress
      addBox('cement', 2.18, 0.26, 1.65, x1 + 2.4, yF2 + 0.47, z1 + 2.52, bedFabricColor); // blanket
      addBox('cement', 0.72, 0.16, 0.44, x1 + 1.88, yF2 + 0.62, z1 + 1.24, 0xffffff); // pillow L
      addBox('cement', 0.72, 0.16, 0.44, x1 + 2.92, yF2 + 0.62, z1 + 1.24, 0xffffff); // pillow R
      const bedCol: ColliderBox = [x1 + 1.2, z1 + 0.76, x1 + 3.6, z1 + 3.45, yF2 + 0.76];
      bedCol.minY = yBase + 4.15;
      colliders.push(bedCol);

      // Bedside Nightstand + Lamp
      addBox('cement', 0.62, 0.56, 0.56, x1 + 4.1, yF2 + 0.28, z1 + 1.1, woodLight);
      addBox('iron', 0.12, 0.26, 0.12, x1 + 4.1, yF2 + 0.69, z1 + 1.1, ironColor);
      addBox('cement', 0.32, 0.24, 0.32, x1 + 4.1, yF2 + 0.90, z1 + 1.1, 0xfef3c7);

      // Tall Wardrobe (Guarda-Roupa) along left wall
      addBox('cement', 0.85, 2.25, 2.2, x1 + 1.05, yF2 + 1.125, z + 2.4, woodDark);
      addBox('iron', 0.05, 0.42, 0.05, x1 + 1.5, yF2 + 1.18, z + 2.24, 0xfacc15);
      addBox('iron', 0.05, 0.42, 0.05, x1 + 1.5, yF2 + 1.18, z + 2.56, 0xfacc15);
      const wardCol: ColliderBox = [x1 + 0.6, z + 1.26, x1 + 1.52, z + 3.54, yF2 + 2.3];
      wardCol.minY = yBase + 4.15;
      colliders.push(wardCol);

      // Study Desk + Office Chair + Monitor on east side
      addBox('cement', 0.9, 0.08, 1.9, x2 - 1.15, yF2 + 0.78, z - 0.8, woodLight);
      addBox('iron', 0.08, 0.76, 0.08, x2 - 1.54, yF2 + 0.38, z - 1.66, ironColor);
      addBox('iron', 0.08, 0.76, 0.08, x2 - 1.54, yF2 + 0.38, z + 0.06, ironColor);
      addBox('iron', 0.08, 0.76, 0.08, x2 - 0.76, yF2 + 0.38, z - 1.66, ironColor);
      addBox('iron', 0.08, 0.76, 0.08, x2 - 0.76, yF2 + 0.38, z + 0.06, ironColor);
      addBox('iron', 0.1, 0.56, 0.88, x2 - 0.92, yF2 + 1.14, z - 0.8, 0x111827); // monitor
      addBox('cement', 0.52, 0.08, 0.52, x2 - 2.05, yF2 + 0.46, z - 0.8, fabricColor); // chair seat
      addBox('cement', 0.08, 0.56, 0.50, x2 - 2.28, yF2 + 0.74, z - 0.8, fabricColor); // chair back
      // Bedroom Rug
      addBox('cement', 2.8, 0.04, 2.4, x + 2.6, yF2 + 0.02, z + 2.0, rugColor);

      // 2nd floor architectural cornice belt + front balcony with 2027 cedar pergola rafters
      addBox('cement', w + 0.48, 0.22, d + 0.48, x, yBase + 4.22, z, 0xdad5cc);
      addBox('cement', w + 3.8, 0.24, 2.3, x, yBase + 4.15, z2 + 1.15, cementColor);
      addBox('iron', w + 3.8, 0.07, 0.07, x, yBase + 5.1, z2 + 2.25, ironColor);
      for (let i = -7; i <= 7; i += 1.4) {
        addBox('iron', 0.06, 0.92, 0.06, x + i, yBase + 4.64, z2 + 2.25, ironColor);
      }
      // Modern timber pergola beam canopy above 2nd floor balcony
      addBox('iron', 6.4, 0.12, 0.14, x, yBase + 7.12, z2 + 2.05, woodDark);
      for (let rx = -2.8; rx <= 2.8; rx += 1.12) {
        addBox('iron', 0.1, 0.12, 2.2, x + rx, yBase + 7.22, z2 + 1.05, woodLight);
      }
      roofs.push({
        x1: x - w / 2 - 2.0,
        z1: z2 - 0.65,
        x2: x + w / 2 + 2.0,
        z2: z2 + 2.35,
        topY: yBase + 4.27,
        minY: yBase + 3.1,
      });

      // Flight 1 (Ground -> 2nd floor balcony on right side, wide snag-free staircase)
      addStaircase(x2 + 1.1, yBase, z - 2.6, 'z', 1, 1.65, 4.27, 5.4, 12, 'cement', 0xc4c9cf, ironColor);
      addBox('cement', 2.1, 0.26, 3.8, x2 + 1.1, yBase + 4.14, z + 4.5, cementColor);
      roofs.push({ x1: x2 + 0.05, z1: z + 2.6, x2: x2 + 2.15, z2: z + 6.45, topY: yBase + 4.27, minY: yBase + 3.1 });
      addBox('iron', 0.06, 0.92, 3.8, x2 + 2.05, yBase + 4.72, z + 4.5, ironColor);

      // Flight 2 (2nd floor balcony -> Laje roof on left side, wide snag-free staircase)
      addStaircase(x1 - 1.1, yBase + 4.27, z + 4.3, 'z', -1, 1.65, roofTop - (yBase + 4.27), 5.6, 11, 'cement', 0xc4c9cf, ironColor);
      addBox('cement', 2.1, 0.26, 2.4, x1 - 1.1, roofTop - 0.13, z - 2.5, cementColor);
      roofs.push({ x1: x1 - 2.15, z1: z - 3.7, x2: x1 - 0.05, z2: z - 1.3, topY: roofTop, minY: roofTop - 1.3 });
      addBox('iron', 0.06, 0.92, 2.4, x1 - 2.05, roofTop + 0.46, z - 2.5, ironColor);
    } else {
      // Single-story exterior staircase directly to walkable Laje
      addStaircase(x2 + 1.1, yBase, z - 2.6, 'z', 1, 1.65, roofTop - yBase, 5.4, 12, 'cement', 0xc4c9cf, ironColor);
      addBox('cement', 2.1, 0.26, 2.5, x2 + 1.1, roofTop - 0.13, z + 3.9, cementColor);
      roofs.push({ x1: x2 + 0.05, z1: z + 2.6, x2: x2 + 2.15, z2: z + 5.2, topY: roofTop, minY: roofTop - 1.3 });
      addBox('iron', 0.06, 0.92, 2.5, x2 + 2.05, roofTop + 0.46, z + 3.9, ironColor);
    }

    // Record guaranteed 1st-floor & 2nd-floor interior loot spots inside this complete house
    indoorLootSpots.push([x - 2.4, yF1 + 0.08, z + 1.4]);
    indoorLootSpots.push([x + 2.2, yF1 + 0.08, z - 1.2]);
    if (two) {
      const yF2Spot = yBase + 4.32;
      indoorLootSpots.push([x - 1.6, yF2Spot + 0.08, z + 1.8]);
      indoorLootSpots.push([x + 2.0, yF2Spot + 0.08, z + 0.6]);
    }

    // Choose architectural roof type: ~68% photorealistic pitched Mediterranean terracotta clay tile roof, ~32% concrete Laje
    const roofHash = Math.abs(Math.round(x * 13 + z * 7)) % 100;
    const usePitchedTelhado = roofHash < 68;

    if (usePitchedTelhado) {
      // Darkened eave overhang slab + Real Pitched Terracotta Clay Tile Roof (Telhado Duas Águas)
      addBox('cement', w + 0.8, 0.32, d + 0.8, x, yBase + h + 0.16, z, 0x9b968c, 3.0);
      shelters.push({ x1, z1, x2, z2, roofY: roofTop, baseY: yBase });

      const ridgeH = 2.75;
      const steps = 6;
      const halfSpan = d * 0.5 + 0.95;
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const stepH = 0.28;
        const stepY = roofTop + 0.18 + t0 * ridgeH;
        const stepDepth = Math.max(1.2, (1 - t0) * halfSpan * 2);
        // Exact Fortnite staggered red clay roof tiles
        addBox('roof', w + 1.7, stepH, stepDepth, x, stepY, z, 0xffffff, 2.4);
        // Gable walls closing left & right triangular eaves
        if (s < steps - 1) {
          addBox(wallBucket, 0.34, stepH + 0.12, Math.max(0.8, stepDepth - 1.1), x1 + 0.22, stepY - 0.1, z, wallColor);
          addBox(wallBucket, 0.34, stepH + 0.12, Math.max(0.8, stepDepth - 1.1), x2 - 0.22, stepY - 0.1, z, wallColor);
        }
      }
      // Ceramic ridge cap beam (cumeeira) + brick chimney
      addBox('roof', w + 1.85, 0.34, 0.62, x, roofTop + ridgeH + 0.36, z, 0xffffff, 2.2);
      addBox('brick', 0.95, 1.85, 0.95, x + w * 0.28, roofTop + ridgeH * 0.72 + 0.7, z - d * 0.18, 0xffffff);
      addBox('cement', 1.12, 0.16, 1.12, x + w * 0.28, roofTop + ridgeH * 0.72 + 1.66, z - d * 0.18, cementColor);
      // Walkable top ridge surface & loot on front balcony/porch
      roofs.push({
        x1: x1 - 0.5,
        z1: z1 - 0.5,
        x2: x2 + 0.5,
        z2: z2 + 0.5,
        topY: roofTop + ridgeH * 0.65,
        minY: yBase + h - 0.5,
      });
      if (two) {
        lajeLootSpots.push([x, yBase + 4.35, z2 + 1.15]);
      }
    } else {
      // Walkable Reinforced Concrete Laje Slab
      addBox('cement', w + 0.8, 0.36, d + 0.8, x, yBase + h + 0.18, z, 0xc3c8cf, 3.0);
      roofs.push({
        x1: x1 - 0.45,
        z1: z1 - 0.45,
        x2: x2 + 0.45,
        z2: z2 + 0.45,
        topY: roofTop,
        minY: yBase + h - 0.5,
      });
      shelters.push({ x1, z1, x2, z2, roofY: roofTop, baseY: yBase });

      // Low concrete parapet ("mureta da laje") with opening for stair arrival
      const parH = 0.62;
      addBox('cement', w + 0.8, parH, 0.28, x, roofTop + parH / 2, z1 - 0.26, cementColor);
      addBox('cement', w + 0.8, parH, 0.28, x, roofTop + parH / 2, z2 + 0.26, cementColor);
      if (two) {
        addBox('cement', 0.28, parH, 2.5, x1 - 0.26, roofTop + parH / 2, z1 + 0.85, cementColor);
        addBox('cement', 0.28, parH, 7.6, x1 - 0.26, roofTop + parH / 2, z + 2.6, cementColor);
        addBox('cement', 0.28, parH, d + 0.8, x2 + 0.26, roofTop + parH / 2, z, cementColor);
      } else {
        addBox('cement', 0.28, parH, d + 0.8, x1 - 0.26, roofTop + parH / 2, z, cementColor);
        addBox('cement', 0.28, parH, 9.0, x2 + 0.26, roofTop + parH / 2, z - 1.9, cementColor);
        addBox('cement', 0.28, parH, 1.3, x2 + 0.26, roofTop + parH / 2, z2 - 0.25, cementColor);
      }

      // Water Tank ("Caixa d'água") + TV Antenna on Laje
      addBox('cement', 1.9, 0.55, 1.9, x + 4.4, roofTop + 0.275, z - 3.6, cementColor);
      const tankCyl = new THREE.CylinderGeometry(0.88, 0.94, 1.35, 12);
      pushGeom('glass', tankCyl, x + 4.4, roofTop + 1.22, z - 3.6, 0x1d4ed8);
      const tankCol: ColliderBox = [x + 3.4, z - 4.6, x + 5.4, z - 2.6, roofTop + 1.95];
      tankCol.minY = roofTop;
      colliders.push(tankCol);
      addBox('iron', 0.08, 2.6, 0.08, x - 4.2, roofTop + 1.3, z - 3.4, ironColor);
      addBox('iron', 1.1, 0.06, 0.06, x - 4.2, roofTop + 2.35, z - 3.4, ironColor);

      // Guaranteed High-Tier Laje Loot Spots
      lajeLootSpots.push([x - 1.4, roofTop + 0.08, z + 0.8]);
      lajeLootSpots.push([x + 1.6, roofTop + 0.08, z + 1.8]);
    }

    // =========================================================================
    // RESIDENTIAL PERIMETER WALL ("MURO") AROUND EACH HOUSE (Road & River Safe!)
    // Encloses yard with solid cover walls, concrete coping cap & 4.6m front gate
    // =========================================================================
    const mx1 = x1 - 3.2;
    const mx2 = x2 + 3.2;
    const mz1 = z1 - 2.6;
    const mz2 = z2 + 4.9;
    const muroH = 1.92;
    const muroT = 0.36;
    const canPlaceMuro = (ax1: number, az1: number, ax2: number, az2: number) => {
      if (isClash) return false;
      if (boxOverlapsRoad(ax1, az1, ax2, az2, 1.8)) return false;
      if (isTropical && inTropicalRiver((ax1 + ax2) * 0.5, (az1 + az2) * 0.5, 4.5)) return false;
      return true;
    };
    const addMuroSegment = (ax1: number, az1: number, ax2: number, az2: number) => {
      if (!canPlaceMuro(ax1, az1, ax2, az2)) return;
      wlSeg('cement', ax1, az1, ax2, az2, muroH, muroColor, yBase);
      // Concrete top coping cap on muro
      addBox(
        'cement',
        ax2 - ax1 + 0.14,
        0.14,
        az2 - az1 + 0.14,
        (ax1 + ax2) * 0.5,
        yBase + muroH + 0.07,
        (az1 + az2) * 0.5,
        0x94a3b8,
      );
    };

    // Front Muro (left & right wings leaving wide 4.6m front entrance gate aligned with porch)
    addMuroSegment(mx1, mz2 - muroT, x - 2.3, mz2);
    addMuroSegment(x + 2.3, mz2 - muroT, mx2, mz2);
    // Decorative Entrance Gate Pillars
    if (canPlaceMuro(x - 2.6, mz2 - 0.6, x + 2.6, mz2 + 0.2)) {
      for (const gx of [x - 2.35, x + 2.35]) {
        wlSeg('cement', gx - 0.28, mz2 - 0.48, gx + 0.28, mz2 + 0.08, 2.28, cementColor, yBase);
        addBox('cement', 0.70, 0.14, 0.70, gx, yBase + 2.34, mz2 - 0.2, 0x64748b);
      }
    }
    // Left, Right & Rear Muros
    addMuroSegment(mx1, mz1, mx1 + muroT, mz2);
    addMuroSegment(mx2 - muroT, mz1, mx2, mz2);
    addMuroSegment(mx1, mz1, mx2, mz1 + muroT);

    houses.push([x1, z1, x2, z2, two ? 3 : 0]);
  };

  // Skyscraper Glass Window Texture (emissive at night + crisp mullions)
  const WT = document.createElement('canvas');
  const WE = document.createElement('canvas');
  WT.width = WT.height = WE.width = WE.height = 64;
  {
    const a = WT.getContext('2d')!;
    const b = WE.getContext('2d')!;
    a.fillStyle = '#36414d';
    a.fillRect(0, 0, 64, 64);
    b.fillStyle = '#000000';
    b.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const on = Math.random() < 0.62;
        a.fillStyle = on ? '#9bd0f5' : '#4a647d';
        a.fillRect(i * 16 + 2, j * 16 + 3, 12, 10);
        if (on) {
          b.fillStyle = '#ffe6a3';
          b.fillRect(i * 16 + 2, j * 16 + 3, 12, 10);
        }
      }
    }
  }
  const wtx = new THREE.CanvasTexture(WT);
  wtx.colorSpace = THREE.SRGBColorSpace;
  const wex = new THREE.CanvasTexture(WE);
  wex.colorSpace = THREE.SRGBColorSpace;
  [wtx, wex].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(4, maxAniso);
  });

  // Realistic Skyscraper Buildings (Concrete frame, Brick base & piers, Reflective Glass Curtain Wall, Iron mullions & Exterior Stairs + LOD1 distant silhouette)
  interface TowerLodEntry {
    x: number;
    z: number;
    cy: number;
    r: number;
    lod0: THREE.Group;
    lod1: THREE.Mesh;
  }
  const towerLods: TowerLodEntry[] = [];
  const towerUnitBox = new THREE.BoxGeometry(1, 1, 1);

  // Shared pooled tower materials (cuts ~35+ redundant MeshStandardMaterial shader instances down to 5!)
  const towerMatPool = [0xeaf4fc, 0xd8eaf6, 0xf2ede4, 0xd4e2ea].map((tint) => {
    const mat = new THREE.MeshStandardMaterial({
      map: wtx,
      emissiveMap: wex,
      emissive: 0xffd98e,
      emissiveIntensity: 0,
      color: tint,
      roughness: 0.34,
      metalness: 0.48,
      envMapIntensity: 0.5,
    });
    towerMaterials.push(mat);
    return mat;
  });
  const sharedTowerLod1Mat = new THREE.MeshStandardMaterial({
    map: wtx,
    emissiveMap: wex,
    color: 0xaab8c4,
    emissive: 0xd9b878,
    emissiveIntensity: 0,
    roughness: 0.68,
    metalness: 0.25,
    envMapIntensity: 0.35,
  });
  towerLod1Materials.push(sharedTowerLod1Mat);
  const giantBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const giantBeaconGeo = new THREE.SphereGeometry(1.15, 8, 6);

  const buildTower = (rawX: number, rawZ: number, w: number, d: number, h: number, yBase = 0, exactPos = false) => {
    const lot = !exactPos && isBermuda ? findClearLot(rawX, rawZ, w * 0.5, d * 0.5, 3.2, 2.4) : ([rawX, rawZ] as [number, number]);
    if (!lot) return;
    const x = lot[0];
    const z = lot[1];
    const x1 = x - w / 2;
    const x2 = x + w / 2;
    const z1 = z - d / 2;
    const z2 = z + d / 2;
    const cementColor = [0xd6d9de, 0xc7ccd2, 0xcfc9be][(Math.random() * 3) | 0];
    const ironColor = 0x22272e;
    const m = towerMatPool[(Math.abs(Math.round(x + z)) + towerLods.length) % towerMatPool.length];
    // Clean paved urban plaza base under each skyscraper (slightly raised with zero Z-fighting)
    addBox('cement', w + 3.2, 0.22, d + 3.2, x, yBase + 0.11, z, 0xb8c0ca, 3.2);

    const g = new THREE.BoxGeometry(w - 0.5, h, d - 0.5);
    const u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * w) / 10, (u.getY(i) * h) / 10);
    const towerLod0 = new THREE.Group();
    const me = new THREE.Mesh(g, m);
    me.position.set(x, yBase + h / 2, z);
    me.castShadow = me.receiveShadow = true;
    me.updateMatrix();
    me.matrixAutoUpdate = false;
    towerLod0.add(me);

    const baseH = Math.min(4.6, h * 0.25);
    for (const cx of [x1 + 0.5, x2 - 0.5]) {
      for (const cz of [z1 + 0.5, z2 - 0.5]) {
        addBox('cement', 1.2, h + 0.3, 1.2, cx, yBase + h / 2, cz, cementColor);
        addBox('brick', 1.32, baseH, 1.32, cx, yBase + baseH / 2, cz, 0xffffff);
      }
    }
    const floorStep = h > 42 ? 6.0 : 4.5;
    for (let fy = 4.2; fy < h - 1; fy += floorStep) {
      addBox('cement', w + 0.25, 0.48, d + 0.25, x, yBase + fy, z, cementColor);
      addBox('iron', w + 0.34, 0.1, d + 0.34, x, yBase + fy + 0.32, z, ironColor);
    }
    addBox('brick', w * 0.55, baseH, 0.35, x, yBase + baseH / 2, z1 + 0.15, 0xffffff);
    addBox('cement', 6.2, 0.25, 2.4, x, yBase + 3.6, z2 + 1.0, cementColor);
    addBox('iron', 0.18, 3.6, 0.18, x - 2.8, yBase + 1.8, z2 + 2.0, ironColor);
    addBox('iron', 0.18, 3.6, 0.18, x + 2.8, yBase + 1.8, z2 + 2.0, ironColor);
    addBox('cement', 5.6, 0.26, 1.6, x, yBase + 0.13, z2 + 0.8, 0xbec3c8);
    addBox('cement', 5.6, 0.13, 0.8, x, yBase + 0.065, z2 + 1.8, 0xb0b6bc);

    const tiers = Math.min(3, Math.floor((h - 2) / 4.5));
    for (let fl = 0; fl < tiers; fl++) {
      const y0 = yBase + fl * 4.5;
      const dir = fl % 2 === 0 ? 1 : -1;
      const startZ = dir === 1 ? z - 2.6 : z + 2.6;
      addStaircase(x2 + 0.72, y0, startZ, 'z', dir, 1.2, 4.5, 5.2, 10, 'iron', 0x323842, ironColor);
      addBox('iron', 1.4, 0.16, 1.6, x2 + 0.72, y0 + 4.45, z + dir * 3.3, 0x2b313a);
      addBox('iron', 0.06, 0.9, 1.6, x2 + 1.4, y0 + 4.95, z + dir * 3.3, ironColor);
    }

    let th = h;
    if (h > 28) {
      const w2 = w * 0.7;
      const d2 = d * 0.7;
      const h2 = h * 0.28;
      const g2 = new THREE.BoxGeometry(w2 - 0.4, h2, d2 - 0.4);
      const u2 = g2.attributes.uv;
      for (let i = 0; i < u2.count; i++) u2.setXY(i, (u2.getX(i) * w2) / 10, (u2.getY(i) * h2) / 10);
      const m2 = new THREE.Mesh(g2, m);
      m2.position.set(x, yBase + h + h2 / 2, z);
      m2.castShadow = true;
      m2.updateMatrix();
      m2.matrixAutoUpdate = false;
      towerLod0.add(m2);
      th = h + h2;
      addBox('cement', w + 0.4, 0.9, d + 0.4, x, yBase + h + 0.45, z, cementColor);
      addBox('brick', 2.8, 2.4, 2.8, x + w2 / 4, yBase + th + 1.2, z + d2 / 4, 0xffffff);
      addBox('cement', 3.0, 0.25, 3.0, x + w2 / 4, yBase + th + 2.5, z + d2 / 4, cementColor);
      const spireH = h >= 50 ? 20.0 : 7.5;
      addBox('iron', h >= 50 ? 0.55 : 0.26, spireH, h >= 50 ? 0.55 : 0.26, x, yBase + th + spireH * 0.5, z, ironColor);
      addBox('iron', h >= 50 ? 5.2 : 1.8, 0.14, 0.14, x, yBase + th + spireH * 0.72, z, ironColor);
      if (h >= 50) {
        // Giant hill-tower sky observation ring & glowing red aviation beacon visible from the Bat-Jet
        addBox('cement', w2 + 3.2, 0.85, d2 + 3.2, x, yBase + th + 0.42, z, 0xcbd5e1);
        addBox('iron', 0.14, 0.14, 5.2, x, yBase + th + spireH * 0.72, z, ironColor);
        const beacon = new THREE.Mesh(giantBeaconGeo, giantBeaconMat);
        beacon.position.set(x, yBase + th + spireH + 0.9, z);
        beacon.updateMatrix();
        beacon.matrixAutoUpdate = false;
        worldGroup.add(beacon);
      }
    } else {
      addBox('cement', w + 0.4, 0.8, d + 0.4, x, yBase + h + 0.4, z, cementColor);
      addBox('brick', 2.4, 1.6, 2.4, x + w / 4, yBase + h + 0.8, z, 0xffffff);
      addBox('iron', 1.2, 0.9, 1.2, x - w / 4, yBase + h + 0.45, z - d / 4, 0x454e59);
    }

    towerLod0.updateMatrix();
    towerLod0.matrixAutoUpdate = false;
    worldGroup.add(towerLod0);
    // Low-poly 12-triangle distant tower silhouette (shared material for minimal draw-call overhead)
    const towerLod1 = new THREE.Mesh(towerUnitBox, sharedTowerLod1Mat);
    towerLod1.position.set(x, yBase + th / 2, z);
    // Slightly inset inside the outer cement slabs & corner pillars so LOD1 NEVER Z-fights with spatialChunks!
    towerLod1.scale.set(Math.max(4, w - 0.85), Math.max(4, th - 0.3), Math.max(4, d - 0.85));
    towerLod1.castShadow = false;
    towerLod1.receiveShadow = false;
    towerLod1.visible = false;
    towerLod1.updateMatrix();
    towerLod1.matrixAutoUpdate = false;
    worldGroup.add(towerLod1);
    towerLods.push({
      x,
      z,
      cy: yBase + th * 0.5,
      r: Math.max(36, th * 0.68),
      lod0: towerLod0,
      lod1: towerLod1,
    });

    colliders.push([x1 - 0.22, z1 - 0.22, x2 + 0.22, z2 + 0.22, yBase + th + 0.5]);
    roofs.push({ x1: x1 - 0.25, z1: z1 - 0.25, x2: x2 + 0.25, z2: z2 + 0.25, topY: yBase + th + 0.5, minY: yBase + th - 1 });
    shelters.push({ x1, z1, x2, z2, roofY: yBase + th + 0.5, baseY: yBase });
    houses.push([x1, z1, x2, z2, 1]);
  };

  // Build all Giant Landmark Towers perched atop the highland hills (morros)
  const buildGiantHillTowers = () => {
    for (let i = 0; i < giantHillTowers.length; i++) {
      const spec = giantHillTowers[i];
      // Wide reinforced plateau apron + tactical cover crates around the giant tower base
      addBox('cement', 26, 0.45, 26, spec.x, spec.h + 0.12, spec.z, 0x94a3b8, 4.0);
      roofs.push({
        x1: spec.x - 13,
        z1: spec.z - 13,
        x2: spec.x + 13,
        z2: spec.z + 13,
        topY: spec.h + 0.35,
        minY: spec.h - 1.2,
      });
      for (const [ox, oz] of [[-10.5, -10.5], [10.5, -10.5], [-10.5, 10.5], [10.5, 10.5]] as [number, number][]) {
        addBox('iron', 2.2, 1.5, 2.2, spec.x + ox, spec.h + 0.95, spec.z + oz, 0x475569);
        colliders.push([
          spec.x + ox - 1.15,
          spec.z + oz - 1.15,
          spec.x + ox + 1.15,
          spec.z + oz + 1.15,
          spec.h + 1.75,
        ]);
      }
      buildTower(spec.x, spec.z, 18, 18, spec.towerH, spec.h, true);
      pois.push({ name: spec.name, x: spec.x, z: spec.z, major: true });
    }
  };

  // Authentic 2027 Brazilian Morro & Favelas (Tight Walkable Becos / Alleys, Stepped Escadarias, 100% Enterable 2-Story & 3-Story Houses, Overhead Alley Wires/Awnings, Warm Alley Lamps & Guaranteed Loot)
  const buildFavela = (cx: number, cz: number, spread = 4, groundOffset = 0, forceBuildMorro = false) => {
    const plasterTints = [0xe89b72, 0xf2c97d, 0x9dc79c, 0x8fb8de, 0xf4a261, 0xe76f51, 0xd4a373, 0xe2e8f0, 0xf59e0b, 0x60a5fa];
    const laundryTints = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xf8fafc, 0xf97316];
    const cementColor = 0xb9bec4;
    const ironColor = 0x22272d;
    const alleyLampGeos: THREE.BufferGeometry[] = [];

    // 1. Stepped Hillside "Morro" Concrete Terraces with Real Climbable Escadarias & Beco Corridors
    const stepDist = 9.2; // Tight authentic 2.4m-3.0m Brazilian becos (walkable tactical alleys!) between staggered houses
    const t1Half = Math.max(25, spread * 6.8);
    const t2Half = Math.max(13.5, spread * 3.6);
    const t1H = 2.4;
    const t2H = 4.8;
    const canBuildMorro = forceBuildMorro || (!boxOverlapsRoad(cx - t1Half, cz - t1Half, cx + t1Half, cz + t1Half, 2.0) && !nearLake(cx, cz, 8));
    if (canBuildMorro) {
      if (groundOffset > 0.1) {
        addBox('cement', t1Half * 2 + 2.2, 2.8, t1Half * 2 + 2.2, cx, groundOffset - 1.35, cz, 0x737a84, 4.0);
      }
      addBox('cement', t1Half * 2, t1H, t1Half * 2, cx, groundOffset + t1H * 0.5, cz, 0x9ca3af, 4.0);
      roofs.push({ x1: cx - t1Half, z1: cz - t1Half, x2: cx + t1Half, z2: cz + t1Half, topY: groundOffset + t1H, minY: groundOffset });
      addBox('cement', t2Half * 2, t2H - t1H, t2Half * 2, cx, groundOffset + t1H + (t2H - t1H) * 0.5, cz, 0x8b929c, 4.0);
      roofs.push({ x1: cx - t2Half, z1: cz - t2Half, x2: cx + t2Half, z2: cz + t2Half, topY: groundOffset + t2H, minY: groundOffset + t1H - 0.4 });

      // Wide Concrete Escadarias climbing both levels of the Morro along all 4 Beco approaches
      addStaircase(cx, groundOffset, cz + t1Half + 5.8, 'z', -1, 3.6, t1H, 6.2, 10, 'cement', 0xc4c9cf, 0xf59e0b);
      addStaircase(cx, groundOffset, cz - t1Half - 5.8, 'z', 1, 3.6, t1H, 6.2, 10, 'cement', 0xc4c9cf, 0xf59e0b);
      addStaircase(cx + t1Half + 5.8, groundOffset, cz, 'x', -1, 3.4, t1H, 6.2, 10, 'cement', 0xc4c9cf, 0x38bdf8);
      addStaircase(cx - t1Half - 5.8, groundOffset, cz, 'x', 1, 3.4, t1H, 6.2, 10, 'cement', 0xc4c9cf, 0x38bdf8);
      addStaircase(cx + t2Half + 5.2, groundOffset + t1H, cz, 'x', -1, 3.2, t2H - t1H, 5.6, 10, 'cement', 0xc4c9cf, 0xf59e0b);
      addStaircase(cx - t2Half - 5.2, groundOffset + t1H, cz, 'x', 1, 3.2, t2H - t1H, 5.6, 10, 'cement', 0xc4c9cf, 0xf59e0b);
      addStaircase(cx, groundOffset + t1H, cz + t2Half + 5.2, 'z', -1, 3.2, t2H - t1H, 5.6, 10, 'cement', 0xc4c9cf, 0x38bdf8);
      addStaircase(cx, groundOffset + t1H, cz - t2Half - 5.2, 'z', 1, 3.2, t2H - t1H, 5.6, 10, 'cement', 0xc4c9cf, 0x38bdf8);

      // Painted colorful Beco Escadaria riser stripes (iconic Rio Selarón / Brazilian community steps!)
      addBox('roads', 3.4, 0.08, t1Half * 2 - 4, cx, groundOffset + t1H + 0.04, cz, 0x6b7280);
      addBox('roads', t1Half * 2 - 4, 0.08, 3.4, cx, groundOffset + t1H + 0.04, cz, 0x6b7280);
      // Overhead festive UE5 pisca-pisca string lights crisscrossing the central Favela Escadarias & Becos!
      const favY1 = groundOffset + t1H + 4.25;
      const favY2 = groundOffset + t2H + 4.45;
      christmasExtraStrings.push(
        { ax: cx - t1Half + 3, ay: favY1, az: cz - 1.9, bx: cx + t1Half - 3, by: favY1, bz: cz + 1.9, sag: 0.75, step: 2.2, bulbSize: 1.16 },
        { ax: cx - 1.9, ay: favY1, az: cz - t1Half + 3, bx: cx + 1.9, by: favY1, bz: cz + t1Half - 3, sag: 0.75, step: 2.2, bulbSize: 1.16 },
        { ax: cx - t2Half + 2, ay: favY2, az: cz - t2Half + 2, bx: cx + t2Half - 2, by: favY2, bz: cz + t2Half - 2, sag: 0.65, step: 2.0, bulbSize: 1.2 },
        { ax: cx + t2Half - 2, ay: favY2, az: cz - t2Half + 2, bx: cx - t2Half + 2, by: favY2, bz: cz + t2Half - 2, sag: 0.65, step: 2.0, bulbSize: 1.2 },
      );
      christmasExtraLightAnchors.push({
        x: cx,
        y: groundOffset + t2H + 3.6,
        z: cz,
        colorHex: 0xffd07a,
        baseIntensity: 20,
        distance: 32,
      });
    }

    for (let i = -spread; i <= spread; i++) {
      for (let j = -spread; j <= spread; j++) {
        if (Math.hypot(i, j) > spread + 0.35) continue;
        // Carve crisp central North-South & East-West Becos (real walkable narrow alley corridors!)
        if (i === 0 && (j === 0 || Math.abs(j) === 2 || Math.abs(j) === spread)) continue;
        if (j === 0 && (Math.abs(i) === 2 || Math.abs(i) === spread)) continue;
        if (Math.random() < 0.14) continue;

        const x = cx + i * stepDist + rnd(-0.35, 0.35);
        const z = cz + j * stepDist + rnd(-0.35, 0.35);
        const w = rnd(6.1, 6.7);
        const d = rnd(5.9, 6.5);
        if (
          (!forceBuildMorro && boxOverlapsRoad(x - w * 0.5 - 1.8, z - d * 0.5 - 1.5, x + w * 0.5 + 1.8, z + d * 0.5 + 2.0, 3.2)) ||
          nearLake(x, z, 6) ||
          (isTropical && inTropicalRiver(x, z, 8))
        ) {
          continue;
        }

        // Determine exact base elevation on the terraced Morro
        let yBase = groundOffset;
        if (canBuildMorro) {
          const inT2 = Math.abs(x - cx) < t2Half - w * 0.42 && Math.abs(z - cz) < t2Half - d * 0.42;
          const inT1 = Math.abs(x - cx) < t1Half - w * 0.42 && Math.abs(z - cz) < t1Half - d * 0.42;
          yBase = groundOffset + (inT2 ? t2H : inT1 ? t1H : 0);
        }

        // Dense Brazilian favela skyline: 76% 2-story enterable, 14% 3-story peak laje!
        const storyRoll = Math.random();
        const twoStory = storyRoll < 0.78;
        const threeStory = twoStory && Math.hypot(i, j) <= 2.3 && storyRoll < 0.22;
        const h1 = 3.25;
        const h2 = twoStory ? 3.05 : 0;
        const h3 = threeStory ? 2.95 : 0;
        const h = h1 + h2 + h3;
        const rawBrick = Math.random() < 0.48;
        const mainBucket: BucketKey = rawBrick ? 'favelaBrick' : 'cement';
        const mainColor = rawBrick ? 0xffffff : plasterTints[(Math.random() * plasterTints.length) | 0];
        const x1 = x - w * 0.5;
        const x2 = x + w * 0.5;
        const z1 = z - d * 0.5;
        const z2 = z + d * 0.5;
        const wt = 0.34;
        const hasBackPassThrough = Math.random() < 0.48; // Walk right through ground floor from one beco into the next!

        // Enterable Hollow Ground Floor (4 walls + 2.0m front doorway + optional rear beco pass-through doorway!)
        addBox('cement', w, 0.16, d, x, yBase + 0.08, z, 0xa8aeb5);
        wlSeg(mainBucket, x1, z1, x1 + wt, z2, h1, mainColor, yBase); // Left wall
        wlSeg(mainBucket, x2 - wt, z1, x2, z2, h1, mainColor, yBase); // Right wall
        const doorW = 2.0;
        // Front wall split around wide 2.0m enterable doorway
        wlSeg(mainBucket, x1, z2 - wt, x - doorW * 0.5, z2, h1, mainColor, yBase);
        wlSeg(mainBucket, x + doorW * 0.5, z2 - wt, x2, z2, h1, mainColor, yBase);
        addBox(mainBucket, doorW + 0.12, h1 - 2.35, wt, x, yBase + 2.35 + (h1 - 2.35) * 0.5, z2 - wt * 0.5, mainColor);
        if (hasBackPassThrough) {
          wlSeg(mainBucket, x1, z1, x - doorW * 0.5, z1 + wt, h1, mainColor, yBase);
          wlSeg(mainBucket, x + doorW * 0.5, z1, x2, z1 + wt, h1, mainColor, yBase);
          addBox(mainBucket, doorW + 0.12, h1 - 2.35, wt, x, yBase + 2.35 + (h1 - 2.35) * 0.5, z1 + wt * 0.5, mainColor);
        } else {
          wlSeg(mainBucket, x1, z1, x2, z1 + wt, h1, mainColor, yBase);
        }

        // Corrugated zinc rain-awning jutting out over the front Beco doorway + iron doorway lintel
        addBox('iron', doorW + 1.2, 0.08, 1.05, x, yBase + 2.68, z2 + 0.52, 0x5c646e);
        addBox('iron', 0.08, 2.38, 0.12, x - doorW * 0.5, yBase + 1.19, z2, ironColor);
        addBox('iron', 0.08, 2.38, 0.12, x + doorW * 0.5, yBase + 1.19, z2, ironColor);

        // Reinforced corner concrete columns + exposed iron rebar on top
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            addBox('cement', 0.34, h + 0.16, 0.34, x + sx * (w * 0.5 - 0.12), yBase + h * 0.5, z + sz * (d * 0.5 - 0.12), cementColor);
            addBox('iron', 0.05, 0.72, 0.05, x + sx * (w * 0.5 - 0.12), yBase + h + 0.52, z + sz * (d * 0.5 - 0.12), 0x452b1d);
          }
        }

        // Window with iron grille on front-right wall
        addBox('glass', 1.15, 0.92, 0.08, x + w * 0.28, yBase + 1.9, z2 + 0.04, 0x6ea8cc);
        addBox('iron', 1.24, 0.06, 0.12, x + w * 0.28, yBase + 2.36, z2 + 0.05, ironColor);
        addBox('iron', 1.24, 0.06, 0.12, x + w * 0.28, yBase + 1.44, z2 + 0.05, ironColor);

        // Warm Beco Alley Wall Lamp & Overhead Alley Power Wires / Colorful Clothesline spanning across the narrow Beco!
        if ((Math.abs(i) + Math.abs(j)) % 2 === 0) {
          addBox('iron', 0.08, 0.08, 0.65, x2 + 0.32, yBase + 3.05, z2 - 0.2, ironColor);
          const lampGeo = new THREE.SphereGeometry(0.16, 6, 5);
          lampGeo.translate(x2 + 0.62, yBase + 2.98, z2 - 0.2);
          alleyLampGeos.push(lampGeo);
          // Overhead power wire & hanging clothesline stretching across the narrow Beco to the neighboring house!
          const spanLen = Math.max(2.1, stepDist - w + 0.4);
          addBox('iron', spanLen, 0.035, 0.035, x2 + spanLen * 0.5 - 0.1, yBase + 3.85, z, 0x111827);
          if (Math.random() < 0.65) {
            for (let cl = 0; cl < 3; cl++) {
              const cxOff = x2 + 0.45 + cl * 0.68;
              const clothCol = laundryTints[(Math.abs(i * 3 + j + cl)) % laundryTints.length];
              addBox('cement', 0.42, 0.48, 0.04, cxOff, yBase + 3.55, z, clothCol);
            }
          }
        }

        // First concrete slab
        addBox('cement', w + 0.55, 0.24, d + 0.55, x, yBase + h1 + 0.12, z, cementColor);
        let lajeTopY = yBase + h1 + 0.24;

        // Exterior real climbable stairs up to 1st laje / 2nd floor (left side, tucked tightly so becos stay clear!)
        addStaircase(x1 - 0.66, yBase, z - d * 0.35, 'z', 1, 1.05, h1 + 0.24, d * 0.72, 9, 'cement', 0xbec3c8, ironColor);

        if (twoStory) {
          const upperBucket: BucketKey = Math.random() < 0.52 ? 'favelaBrick' : 'cement';
          const upperColor = upperBucket === 'favelaBrick' ? 0xffffff : plasterTints[(Math.random() * plasterTints.length) | 0];
          const y2 = yBase + h1 + 0.24;
          // Walkable 2nd floor + cantilevered front beco balcony + enterable hollow upper room
          addBox('cement', w + 0.6, 0.2, 1.25, x, y2 - 0.1, z2 + 0.62, cementColor);
          addBox('iron', w + 0.6, 0.06, 0.06, x, y2 + 0.88, z2 + 1.2, ironColor);
          for (let bx = -w * 0.44; bx <= w * 0.44; bx += 1.1) {
            addBox('iron', 0.05, 0.88, 0.05, x + bx, y2 + 0.44, z2 + 1.2, ironColor);
          }
          roofs.push({ x1: x1 - 0.35, z1: z1 - 0.3, x2: x2 + 0.35, z2: z2 + 1.25, topY: y2, minY: yBase + h1 - 0.6 });
          wlSeg(upperBucket, x1 + 0.1, z1 + 0.1, x2 - 0.1, z1 + 0.1 + wt, h2, upperColor, y2);
          wlSeg(upperBucket, x1 + 0.1, z1 + 0.1, x1 + 0.1 + wt, z2 - 0.1, h2, upperColor, y2);
          wlSeg(upperBucket, x2 - 0.1 - wt, z1 + 0.1, x2 - 0.1, z2 - 0.1, h2, upperColor, y2);
          wlSeg(upperBucket, x1 + 0.1, z2 - 0.1 - wt, x - 0.95, z2 - 0.1, h2, upperColor, y2);
          wlSeg(upperBucket, x + 0.95, z2 - 0.1 - wt, x2 - 0.1, z2 - 0.1, h2, upperColor, y2);
          addBox('glass', 1.1, 0.85, 0.08, x - w * 0.27, y2 + 1.65, z2 + 0.02, 0x7ec2eb);
          // 2nd floor exterior staircase up to top laje / 3rd floor (right side)
          addStaircase(x2 + 0.66, y2, z + d * 0.34, 'z', -1, 1.05, h2 + 0.24, d * 0.7, 9, 'cement', 0xbec3c8, ironColor);
          addBox('cement', w + 0.6, 0.24, d + 0.6, x, y2 + h2 + 0.12, z, cementColor);
          lajeTopY = y2 + h2 + 0.24;
          indoorLootSpots.push([x, y2 + 0.12, z]);

          if (threeStory) {
            const y3 = lajeTopY;
            const b3Color = plasterTints[(Math.abs(i * 5 + j * 3)) % plasterTints.length];
            roofs.push({ x1: x1 - 0.3, z1: z1 - 0.3, x2: x2 + 0.3, z2: z2 + 0.3, topY: y3, minY: y2 + h2 - 0.6 });
            wlSeg('favelaBrick', x1 + 0.2, z1 + 0.2, x2 - 0.2, z1 + 0.2 + wt, h3, 0xffffff, y3);
            wlSeg('cement', x1 + 0.2, z1 + 0.2, x1 + 0.2 + wt, z2 - 0.2, h3, b3Color, y3);
            wlSeg('cement', x2 - 0.2 - wt, z1 + 0.2, x2 - 0.2, z2 - 0.2, h3, b3Color, y3);
            wlSeg('favelaBrick', x1 + 0.2, z2 - 0.2 - wt, x - 0.9, z2 - 0.2, h3, 0xffffff, y3);
            wlSeg('favelaBrick', x + 0.9, z2 - 0.2 - wt, x2 - 0.2, z2 - 0.2, h3, 0xffffff, y3);
            addBox('cement', w + 0.4, 0.24, d + 0.4, x, y3 + h3 + 0.12, z, cementColor);
            lajeTopY = y3 + h3 + 0.24;
            indoorLootSpots.push([x, y3 + 0.12, z]);
          }

          // Top Laje corrugated zinc sun-canopy on slim posts
          addBox('iron', w * 0.72, 0.08, d * 0.65, x, lajeTopY + 2.25, z, 0x5c646e);
          for (const sx of [-1, 1]) {
            addBox('iron', 0.07, 2.2, 0.07, x + sx * (w * 0.32), lajeTopY + 1.1, z + d * 0.28, ironColor);
            addBox('iron', 0.07, 2.2, 0.07, x + sx * (w * 0.32), lajeTopY + 1.1, z - d * 0.28, ironColor);
          }
        }

        // Low concrete mureta around walkable laje + blue caixa d'água
        addBox('cement', w + 0.5, 0.48, 0.22, x, lajeTopY + 0.24, z1 - 0.18, cementColor);
        addBox('cement', w + 0.5, 0.48, 0.22, x, lajeTopY + 0.24, z2 + 0.18, cementColor);
        if (Math.random() < 0.6) {
          addBox('cement', 1.35, 0.42, 1.35, x + w * 0.22, lajeTopY + 0.21, z - d * 0.2, cementColor);
          addBox('glass', 1.12, 1.05, 1.12, x + w * 0.22, lajeTopY + 0.94, z - d * 0.2, 0x1976d2);
        }

        roofs.push({
          x1: x1 - 0.35,
          z1: z1 - 0.35,
          x2: x2 + 0.35,
          z2: z2 + 0.35,
          topY: lajeTopY,
          minY: lajeTopY - 1.1,
        });
        shelters.push({ x1, z1, x2, z2, roofY: lajeTopY, baseY: yBase });
        houses.push([x1, z1, x2, z2]);

        // Guaranteed Loot Inside EVERY Favela House AND On EVERY Favela Laje!
        indoorLootSpots.push([x, yBase + 0.22, z]);
        lajeLootSpots.push([x - 0.7, lajeTopY + 0.08, z + 0.5]);
      }
    }

    if (alleyLampGeos.length) {
      const mergedLamps = mergeSimpleGeoms(alleyLampGeos);
      if (mergedLamps) {
        const lampMat = new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.85,
          roughness: 0.2,
        });
        worldGroup.add(new THREE.Mesh(mergedLamps, lampMat));
      }
    }
  };

  // Build Military Air Base ("Base Aérea do Exército" / Bermuda & A Ilha Hangar Bases) where helicopters & fighter jets are stationed
  const buildAirBase = (
    yBase = 0,
    customBase?: { x: number; z: number; w: number; d: number; helipads: [number, number][] },
  ) => {
    const baseSpec = customBase ?? airBase;
    const { x: bx, z: bz, w: bw, d: bd, helipads } = baseSpec;
    if (bw <= 0 || bd <= 0) return;
    const x1 = bx - bw / 2;
    const x2 = bx + bw / 2;
    const z1 = bz - bd / 2;
    const z2 = bz + bd / 2;
    const cementColor = 0x9aa0a6;
    const ironColor = 0x262c33;

    // Grounded foundation skirt when placed on elevated terrain plateaus (A Ilha)
    if (yBase > 0.1) {
      addBox('cement', bw + 2.4, 2.8, bd + 2.4, bx, yBase - 1.32, bz, 0x6b7280, 5.0);
    }
    addBox('cement', bw, 0.24, bd, bx, yBase + 0.12, bz, cementColor, 5.0);
    if (yBase > 0.1) {
      roofs.push({ x1, z1, x2, z2, topY: yBase + 0.24, minY: yBase - 1.6 });
    }
    // Military Airfield Runway & Threshold Markings along the apron
    addBox('roads', bw - 14, 0.08, 12.5, bx - 6, yBase + 0.27, bz + bd * 0.28, 0x323840);
    for (let rx = -bw / 2 + 16; rx <= bw / 2 - 22; rx += 11) {
      addBox('roads', 5.2, 0.09, 0.55, bx + rx, yBase + 0.30, bz + bd * 0.28, 0xf8fafc);
    }
    for (const tzOff of [-4.2, -2.1, 0, 2.1, 4.2]) {
      addBox('roads', 6.5, 0.09, 0.9, x1 + 12, yBase + 0.30, bz + bd * 0.28 + tzOff, 0xf8fafc);
    }
    addBox('roads', bw - 14, 0.08, 0.55, bx, yBase + 0.28, bz, 0xfacc15);

    helipads.forEach(([hx, hz]) => {
      if (Math.abs(hx - bx) > bw * 0.55 || Math.abs(hz - bz) > bd * 0.55) return;
      const padBase = new THREE.CylinderGeometry(8.2, 8.6, 0.16, 20);
      pushGeom('cement', padBase, hx, yBase + 0.26, hz, 0x6b727a);
      const padRing = new THREE.CylinderGeometry(7.2, 7.2, 0.12, 20);
      pushGeom('roads', padRing, hx, yBase + 0.34, hz, 0xfacc15);
      const padInner = new THREE.CylinderGeometry(6.5, 6.5, 0.10, 20);
      pushGeom('roads', padInner, hx, yBase + 0.40, hz, 0x4b525a);
      addBox('roads', 0.7, 0.08, 5.8, hx - 1.8, yBase + 0.48, hz, 0xfacc15);
      addBox('roads', 0.7, 0.08, 5.8, hx + 1.8, yBase + 0.48, hz, 0xfacc15);
      addBox('roads', 3.6, 0.08, 0.75, hx, yBase + 0.48, hz, 0xfacc15);
      for (const sx of [-7.6, 7.6]) {
        for (const sz of [-7.6, 7.6]) {
          addBox('iron', 0.35, 0.3, 0.35, hx + sx, yBase + 0.42, hz + sz, 0xf59e0b);
        }
      }
    });

    // Primary Military Curved-Arch Aviation Hangar 01 (2027 Enterable Drive-Through + Interior Catwalk!)
    buildHangar2027(x2 - 18, bz - 10, 24, 34, 9.8, yBase, true);

    // Secondary Air Base Curved-Arch Hangar 02 ("Hangar Aeronáutico 02")
    buildHangar2027(bx - 8, z1 + 14, 28, 20, 8.8, yBase, true);

    // Parked Tactical Fighter Jet on the Military Air Base Apron
    const buildParkedJet = (jx: number, jz: number, bodyHex: number) => {
      addBox('iron', 14.5, 1.35, 2.2, jx, yBase + 1.85, jz, bodyHex); // Fuselage
      addBox('iron', 3.4, 0.9, 1.4, jx + 8.6, yBase + 1.75, jz, 0x334155); // Nose cone
      addBox('glass', 3.8, 0.85, 1.25, jx + 3.2, yBase + 2.65, jz, 0x38bdf8); // Canopy cockpit
      addBox('iron', 5.2, 0.24, 11.8, jx - 0.8, yBase + 1.65, jz, bodyHex); // Swept delta wings
      addBox('iron', 2.4, 2.8, 0.28, jx - 6.0, yBase + 3.3, jz - 0.75, bodyHex); // Twin vertical stabilizers
      addBox('iron', 2.4, 2.8, 0.28, jx - 6.0, yBase + 3.3, jz + 0.75, bodyHex);
      addBox('iron', 2.2, 0.2, 5.2, jx - 6.2, yBase + 1.7, jz, 0x475569); // Tailplanes
      // Landing gear struts
      addBox('iron', 0.35, 1.15, 0.35, jx + 5.2, yBase + 0.65, jz, 0x1e293b);
      addBox('iron', 0.35, 1.15, 0.35, jx - 1.5, yBase + 0.65, jz - 2.4, 0x1e293b);
      addBox('iron', 0.35, 1.15, 0.35, jx - 1.5, yBase + 0.65, jz + 2.4, 0x1e293b);
      colliders.push([jx - 7.5, jz - 5.5, jx + 9.5, jz + 5.5, yBase + 3.8]);
    };
    buildParkedJet(bx + 18, bz + bd * 0.28, 0x4b5563);
    buildParkedJet(bx - 22, bz + bd * 0.28, 0x3f4f3c);

    // Air Traffic Control Tower + Radar Dome
    const tx = bx - Math.min(52, bw * 0.41);
    const tz = bz - Math.min(32, bd * 0.34);
    wlSeg('cement', tx - 3.6, tz - 3.6, tx + 3.6, tz + 3.6, 12, 0xc3c8cd, yBase);
    addBox('brick', 7.3, 4.2, 7.3, tx, yBase + 2.1, tz, 0xffffff);
    addStaircase(tx + 4.35, yBase, tz - 3.0, 'z', 1, 1.3, 6.0, 6.2, 12, 'iron', 0x3a414a, ironColor);
    addStaircase(tx + 4.35, yBase + 6.0, tz + 3.0, 'z', -1, 1.3, 6.0, 6.2, 12, 'iron', 0x3a414a, ironColor);
    addBox('iron', 1.6, 0.22, 1.8, tx + 4.35, yBase + 5.95, tz + 3.5, 0x2f363f);
    addBox('cement', 10.2, 0.45, 10.2, tx, yBase + 12.2, tz, 0xd4d8dc);
    addBox('glass', 9.2, 3.4, 9.2, tx, yBase + 14.1, tz, 0x7ec2eb);
    for (const sx of [-4.6, 0, 4.6]) {
      for (const sz of [-4.6, 4.6]) {
        addBox('iron', 0.2, 3.6, 0.2, tx + sx, yBase + 14.1, tz + sz, ironColor);
      }
    }
    addBox('cement', 10.6, 0.45, 10.6, tx, yBase + 16.0, tz, 0xc3c8cd);
    addBox('iron', 0.35, 5.2, 0.35, tx, yBase + 18.8, tz, ironColor);
    addBox('iron', 4.6, 1.2, 0.24, tx, yBase + 21.0, tz, 0xf59e0b); // Wide radar bar
    const radarDome = new THREE.SphereGeometry(2.1, 12, 10);
    pushGeom('cement', radarDome, tx + 3.1, yBase + 17.6, tz - 2.6, 0xe2e8f0);
    roofs.push({ x1: tx - 5.2, z1: tz - 5.2, x2: tx + 5.2, z2: tz + 5.2, topY: yBase + 16.22, minY: yBase + 15.0 });
    shelters.push({ x1: tx - 4.6, z1: tz - 4.6, x2: tx + 4.6, z2: tz + 4.6, roofY: yBase + 16.22, baseY: yBase });
    houses.push([tx - 4, tz - 4, tx + 4, tz + 4, 2]);
    lajeLootSpots.push([tx, yBase + 16.3, tz]);

    wlSeg('cement', x1, z1, x2, z1 + 0.6, 2.6, 0x8e959c, yBase);
    wlSeg('cement', x1, z2 - 0.6, x2, z2, 2.6, 0x8e959c, yBase);
    wlSeg('cement', x2 - 0.6, z1, x2, z2, 2.6, 0x8e959c, yBase);
    wlSeg('cement', x1, z1, x1 + 0.6, bz - 9, 2.6, 0x8e959c, yBase);
    wlSeg('cement', x1, bz + 9, x1 + 0.6, z2, 2.6, 0x8e959c, yBase);
    addBox('iron', bw, 0.9, 0.08, bx, yBase + 3.05, z1 + 0.3, ironColor);
    addBox('iron', bw, 0.9, 0.08, bx, yBase + 3.05, z2 - 0.3, ironColor);
    wlSeg('brick', x1 + 2, bz + 10, x1 + 6, bz + 14, 3.0, 0xffffff, yBase);
    addBox('glass', 2.4, 1.1, 0.12, x1 + 4, yBase + 1.9, bz + 10.02, 0x82bde0);
    addBox('iron', 4.6, 0.16, 4.6, x1 + 4, yBase + 3.1, bz + 12, ironColor);
  };

  // Massive 2027 Enterable Curved-Arch Aviation & Cargo Hangar (Drive-Through Open Bays, Vaulted Steel Ribs, Interior Elevated Catwalk & High-Tier Loot!)
  const buildHangar2027 = (
    hx: number,
    hz: number,
    w = 28,
    d = 22,
    h = 10.0,
    yBase = 0,
    exactPos = false,
  ) => {
    const lot = exactPos ? ([hx, hz] as [number, number]) : findClearLot(hx, hz, w * 0.5 + 2, d * 0.5 + 2, 3.0, 3.0);
    if (!lot) return;
    const [cx, cz] = lot;
    const x1 = cx - w * 0.5;
    const x2 = cx + w * 0.5;
    const z1 = cz - d * 0.5;
    const z2 = cz + d * 0.5;
    const ironDark = 0x222933;
    const steelRoof = 0x46505c;

    // Grounded weathered concrete tarmac apron + hillside foundation skirt
    if (yBase > 0.1) {
      addBox('cement', w + 4.8, 2.6, d + 4.8, cx, yBase - 1.25, cz, 0x62676d, 4.0);
    }
    addBox('cement', w + 4.2, 0.24, d + 4.2, cx, yBase + 0.12, cz, 0x8d9196, 4.0);
    // Muted weathered aviation yellow guide taxi line running straight through the open hangar bay
    addBox('roads', 0.48, 0.08, d + 3.4, cx, yBase + 0.26, cz, 0xc9a332);

    // Side structural reinforced-concrete walls + giant drive-through open bay doors on BOTH north & south ends!
    const sideWallH = h * 0.74;
    const doorHalfOpen = Math.min(7.2, w * 0.34);
    wlSeg('cement', x1, z1, x1 + 0.72, z2, sideWallH, 0x8e9296, yBase);
    wlSeg('cement', x2 - 0.72, z1, x2, z2, sideWallH, 0x8e9296, yBase);
    // Ground-level concrete weathering plinth along hangar exterior walls
    addBox('cement', 0.92, 0.85, d + 0.2, x1 + 0.36, yBase + 0.42, cz, 0x5d6166);
    addBox('cement', 0.92, 0.85, d + 0.2, x2 - 0.36, yBase + 0.42, cz, 0x5d6166);
    // Front & rear galvanized industrial sliding bay door wings (leaving a massive 14m+ clear center portal!)
    for (const endZ of [z1, z2 - 0.72]) {
      wlSeg('iron', x1, endZ, cx - doorHalfOpen, endZ + 0.72, sideWallH, 0x3b444e, yBase);
      wlSeg('iron', cx + doorHalfOpen, endZ, x2, endZ + 0.72, sideWallH, 0x3b444e, yBase);
      // Weathered aviation safety-ochre steel lintel beam above the open bay
      addBox('iron', doorHalfOpen * 2 + 1.2, 0.58, 0.85, cx, yBase + sideWallH - 0.22, endZ + 0.36, 0xb88628);
    }
    // Realistic tinted industrial clerestory glass ribbons along upper left & right walls
    addBox('glass', 0.22, 1.55, d - 3.6, x1 + 0.52, yBase + sideWallH - 1.35, cz, 0x56748e);
    addBox('glass', 0.22, 1.55, d - 3.6, x2 - 0.52, yBase + sideWallH - 1.35, cz, 0x56748e);

    // 5-Step Vaulted Curved-Arch Steel Hangar Roof + Heavy Exterior Arch Ribs
    const archRise = h - sideWallH + 1.4;
    const archSteps = 5;
    for (let s = 0; s < archSteps; s++) {
      const t0 = s / (archSteps - 1);
      const archY = yBase + sideWallH + Math.sin(t0 * Math.PI * 0.5) * archRise;
      const archW = w * (1.04 - t0 * 0.68);
      addBox('iron', archW, 0.42, d + 1.4, cx, archY, cz, s % 2 === 0 ? steelRoof : 0x475569);
    }
    // Exterior structural steel rib arches every ~5.5m
    const ribCount = Math.max(3, Math.round(d / 5.5));
    for (let r = 0; r <= ribCount; r++) {
      const rz = z1 + (r / ribCount) * d;
      addBox('iron', 0.55, sideWallH + 0.3, 0.55, x1 - 0.15, yBase + sideWallH * 0.5, rz, ironDark);
      addBox('iron', 0.55, sideWallH + 0.3, 0.55, x2 + 0.15, yBase + sideWallH * 0.5, rz, ironDark);
      addBox('iron', w * 0.92, 0.44, 0.42, cx, yBase + sideWallH + archRise * 0.55, rz, ironDark);
    }

    // Interior Elevated Tactical Catwalk Gallery (along right inner wall) + Real Climbable Steel Stairs!
    const catY = yBase + 4.05;
    const catW = 2.6;
    const catX = x2 - 0.72 - catW * 0.5;
    addBox('iron', catW, 0.22, d - 3.6, catX, catY, cz, 0x475569);
    addBox('iron', 0.08, 0.95, d - 3.6, catX - catW * 0.48, catY + 0.5, cz, 0xf59e0b);
    roofs.push({
      x1: catX - catW * 0.5,
      z1: z1 + 1.8,
      x2: catX + catW * 0.5,
      z2: z2 - 1.8,
      topY: catY + 0.14,
      minY: catY - 1.0,
    });
    addStaircase(catX - 0.1, yBase + 0.2, z1 + 2.4, 'z', 1, 1.45, catY - yBase, 5.4, 11, 'iron', 0x334155, 0xf59e0b);

    // Interior tactical military supply crates & fuel drums (great CQB cover inside the hangar!)
    addBox('cement', 2.4, 1.55, 2.4, x1 + 2.9, yBase + 0.98, cz - d * 0.22, 0x556b2f);
    colliders.push([x1 + 1.7, cz - d * 0.22 - 1.2, x1 + 4.1, cz - d * 0.22 + 1.2, yBase + 1.8]);
    addBox('cement', 2.2, 1.45, 2.2, x1 + 2.9, yBase + 0.92, cz + d * 0.24, 0x92400e);
    colliders.push([x1 + 1.8, cz + d * 0.24 - 1.1, x1 + 4.0, cz + d * 0.24 + 1.1, yBase + 1.7]);
    pushGeom('iron', new THREE.CylinderGeometry(0.45, 0.45, 1.2, 8), x1 + 2.2, yBase + 0.82, cz, 0xdc2626);
    pushGeom('iron', new THREE.CylinderGeometry(0.45, 0.45, 1.2, 8), x1 + 3.2, yBase + 0.82, cz + 0.4, 0xeab308);

    const topRoofY = yBase + sideWallH + archRise + 0.25;
    houses.push([x1, z1, x2, z2, 2]);
    roofs.push({ x1: x1 - 0.5, z1: z1 - 0.5, x2: x2 + 0.5, z2: z2 + 0.5, topY: topRoofY, minY: yBase + sideWallH - 0.4 });
    shelters.push({ x1, z1, x2, z2, roofY: topRoofY, baseY: yBase });

    // Guaranteed High-Tier Aviation Loot: Floor Bay + Elevated Catwalk + Roof!
    indoorLootSpots.push(
      [cx, yBase + 0.3, cz - d * 0.24],
      [cx, yBase + 0.3, cz + d * 0.24],
      [x1 + 4.6, yBase + 0.3, cz],
      [catX, catY + 0.22, cz - 2.0],
      [catX, catY + 0.22, cz + 3.0],
    );
    lajeLootSpots.push([cx, topRoofY + 0.14, cz]);
  };

  // Reusable Steel Industrial Warehouse ("Galpão") — strictly road-safe & elevation-aware
  const buildWarehouse = (wx: number, wz: number, w = 22, d = 14, h = 7.4, roofHex = 0x334155, wallHex = 0xcbd5e1, yBase = 0, exactPos = false) => {
    const lot = exactPos ? ([wx, wz] as [number, number]) : findClearLot(wx, wz, w / 2 + 1.5, d / 2 + 1.5, 2.6, 2.6);
    if (!lot) return;
    const [cx, cz] = lot;
    if (yBase > 0.1) {
      addBox('cement', w + 3.6, 2.2, d + 3.6, cx, yBase - 1.05, cz, 0x64748b, 2.8);
    }
    addBox('cement', w + 3.2, 0.22, d + 3.2, cx, yBase + 0.11, cz, 0x94a3b8, 2.8);
    // Back & side walls with wide front/rear loading openings
    wlSeg('cement', cx - w / 2, cz - d / 2, cx - w / 2 + 0.6, cz + d / 2, h, wallHex, yBase);
    wlSeg('cement', cx + w / 2 - 0.6, cz - d / 2, cx + w / 2, cz + d / 2, h, wallHex, yBase);
    wlSeg('cement', cx - w / 2, cz - d / 2, cx - 3.6, cz - d / 2 + 0.6, h, wallHex, yBase);
    wlSeg('cement', cx + 3.6, cz - d / 2, cx + w / 2, cz - d / 2 + 0.6, h, wallHex, yBase);
    wlSeg('cement', cx - w / 2, cz + d / 2 - 0.6, cx - 3.6, cz + d / 2, h, wallHex, yBase);
    wlSeg('cement', cx + 3.6, cz + d / 2 - 0.6, cx + w / 2, cz + d / 2, h, wallHex, yBase);
    // Steel corrugated roof, ridge truss & clerestory skylight windows
    addBox('iron', w + 1.2, 0.45, d + 1.2, cx, yBase + h + 0.22, cz, roofHex);
    addBox('iron', w + 0.4, 0.72, 1.4, cx, yBase + h + 0.72, cz, 0x475569);
    addBox('glass', w - 4, 1.25, 0.22, cx, yBase + h - 1.4, cz - d / 2 + 0.5, 0x7dd3fc);
    addBox('glass', w - 4, 1.25, 0.22, cx, yBase + h - 1.4, cz + d / 2 - 0.5, 0x7dd3fc);
    addBox('iron', 7.4, 0.55, 0.5, cx, yBase + 5.2, cz + d / 2 - 0.25, 0xf59e0b);
    // Interior storage crates & tactical cover
    addBox('cement', 2.2, 1.5, 2.2, cx - w * 0.28, yBase + 0.95, cz - d * 0.18, 0xb45309);
    colliders.push([cx - w * 0.28 - 1.1, cz - d * 0.18 - 1.1, cx - w * 0.28 + 1.1, cz - d * 0.18 + 1.1, yBase + 1.8]);
    addBox('cement', 2.0, 1.4, 2.0, cx + w * 0.26, yBase + 0.9, cz + d * 0.16, 0x92400e);
    colliders.push([cx + w * 0.26 - 1.0, cz + d * 0.16 - 1.0, cx + w * 0.26 + 1.0, cz + d * 0.16 + 1.0, yBase + 1.7]);
    addStaircase(cx + w / 2 + 0.9, yBase, cz - d * 0.28, 'z', 1, 1.2, h + 0.4, d * 0.56, 12, 'iron', 0x3a414a, 0x1e293b);
    houses.push([cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, 2]);
    roofs.push({ x1: cx - w / 2 - 0.5, z1: cz - d / 2 - 0.5, x2: cx + w / 2 + 0.5, z2: cz + d / 2 + 0.5, topY: yBase + h + 0.45, minY: yBase + h - 0.6 });
    shelters.push({ x1: cx - w / 2, z1: cz - d / 2, x2: cx + w / 2, z2: cz + d / 2, roofY: yBase + h + 0.45, baseY: yBase });
    indoorLootSpots.push(
      [cx, yBase + 0.25, cz],
      [cx - w * 0.30, yBase + 0.25, cz + d * 0.22],
      [cx + w * 0.30, yBase + 0.25, cz - d * 0.22],
      [cx, yBase + 0.25, cz - d * 0.30],
    );
    lajeLootSpots.push(
      [cx - w * 0.22, yBase + h + 0.52, cz],
      [cx + w * 0.22, yBase + h + 0.52, cz + 1.2],
    );
  };

  // Multi-story Clinical Hospital Central with Ambulance Portico, Glass Atrium & Red Cross Helipad Roof
  const buildHospitalCentral = (hx: number, hz: number, yBase = 0, exactPos = false) => {
    const lot = exactPos ? ([hx, hz] as [number, number]) : findClearLot(hx, hz, 20, 14, 3.0, 3.0);
    if (!lot) return;
    const [cx, cz] = lot;
    const w = 34;
    const d = 20;
    const h = 13.6;
    if (yBase > 0.1) {
      addBox('cement', w + 10.6, 2.4, d + 10.6, cx, yBase - 1.15, cz, 0x94a3b8, 4.0);
    }
    // Paved clinical plaza & ambulance drop-off apron
    addBox('cement', w + 10, 0.24, d + 10, cx, yBase + 0.12, cz, 0xcbd5e1, 4.0);
    // Ground floor & upper clinical wings (white concrete + clinical teal accent band)
    wlSeg('cement', cx - w / 2, cz - d / 2, cx + w / 2, cz - d / 2 + 0.7, h, 0xf1f5f9, yBase);
    wlSeg('cement', cx - w / 2, cz - d / 2, cx - w / 2 + 0.7, cz + d / 2, h, 0xf1f5f9, yBase);
    wlSeg('cement', cx + w / 2 - 0.7, cz - d / 2, cx + w / 2, cz + d / 2, h, 0xf1f5f9, yBase);
    wlSeg('cement', cx - w / 2, cz + d / 2 - 0.7, cx - 4.2, cz + d / 2, h, 0xf1f5f9, yBase);
    wlSeg('cement', cx + 4.2, cz + d / 2 - 0.7, cx + w / 2, cz + d / 2, h, 0xf1f5f9, yBase);
    // Floor slab + roof deck
    addBox('cement', w, 0.35, d, cx, yBase + 6.8, cz, 0xe2e8f0);
    addBox('cement', w + 1.2, 0.55, d + 1.2, cx, yBase + h + 0.25, cz, 0xe2e8f0);
    // Teal medical trim & ribbon windows across all floors
    addBox('iron', w + 0.5, 0.75, d + 0.5, cx, yBase + 6.9, cz, 0x0d9488);
    addBox('iron', w + 0.6, 0.65, d + 0.6, cx, yBase + h + 0.55, cz, 0x0f766e);
    for (const fy of [3.2, 10.1]) {
      addBox('glass', w - 6, 2.2, 0.25, cx, yBase + fy, cz - d / 2 + 0.4, 0x93c5fd);
      addBox('glass', 9.5, 2.2, 0.25, cx - 10.2, yBase + fy, cz + d / 2 - 0.35, 0x93c5fd);
      addBox('glass', 9.5, 2.2, 0.25, cx + 10.2, yBase + fy, cz + d / 2 - 0.35, 0x93c5fd);
    }
    // Front Glass Emergency Atrium + Ambulance Canopy Porch
    addBox('glass', 8.2, 4.4, 0.25, cx, yBase + 9.6, cz + d / 2 - 0.3, 0x7dd3fc);
    addBox('cement', 11.5, 0.42, 5.4, cx, yBase + 4.4, cz + d / 2 + 2.7, 0xf8fafc);
    addBox('iron', 11.8, 0.36, 0.3, cx, yBase + 4.75, cz + d / 2 + 5.2, 0xdc2626); // Red Emergency bar
    for (const px of [-4.8, 4.8]) {
      addBox('cement', 0.55, 4.3, 0.55, cx + px, yBase + 2.15, cz + d / 2 + 4.8, 0xe2e8f0);
    }
    // Bold Red Cross (+) Emblem on Front Facade AND Roof Helipad
    addBox('iron', 3.4, 1.0, 0.35, cx, yBase + 11.6, cz + d / 2 + 0.1, 0xdc2626);
    addBox('iron', 1.0, 3.4, 0.35, cx, yBase + 11.6, cz + d / 2 + 0.1, 0xdc2626);
    // Roof Helipad Circle + Red Cross
    const hPad = new THREE.CylinderGeometry(6.8, 7.0, 0.18, 24);
    pushGeom('cement', hPad, cx, yBase + h + 0.62, cz, 0x475569);
    addBox('iron', 6.8, 0.12, 2.1, cx, yBase + h + 0.75, cz, 0xdc2626);
    addBox('iron', 2.1, 0.12, 6.8, cx, yBase + h + 0.75, cz, 0xdc2626);
    // Exterior access staircase to roof
    addStaircase(cx + w / 2 + 1.0, yBase, cz - 5.5, 'z', 1, 1.4, 6.8, 8.2, 12, 'cement', 0xcbd5e1, 0x0f766e);
    addStaircase(cx + w / 2 + 1.0, yBase + 6.8, cz + 2.8, 'z', -1, 1.4, 6.8, 8.2, 12, 'cement', 0xcbd5e1, 0x0f766e);

    houses.push([cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, 1]);
    roofs.push({ x1: cx - w / 2 - 0.6, z1: cz - d / 2 - 0.6, x2: cx + w / 2 + 0.6, z2: cz + d / 2 + 0.6, topY: yBase + h + 0.62, minY: yBase + h - 0.8 });
    indoorLootSpots.push(
      [cx, yBase + 0.25, cz],
      [cx - 9.5, yBase + 0.25, cz - 4.2],
      [cx + 9.5, yBase + 0.25, cz - 4.2],
      [cx - 8.5, yBase + 0.25, cz + 4.5],
      [cx + 8.5, yBase + 0.25, cz + 4.5],
    );
    lajeLootSpots.push(
      [cx, yBase + h + 0.72, cz],
      [cx - 10.5, yBase + h + 0.68, cz - 3.5],
      [cx + 10.5, yBase + h + 0.68, cz + 3.5],
    );
    shelters.push({ x1: cx - w / 2, z1: cz - d / 2, x2: cx + w / 2, z2: cz + d / 2, roofY: yBase + h + 0.62, baseY: yBase });
  };

  if (isBermuda) {
    // 1. CLOCK TOWER (-135, 35) - Iconic brick & cement clock tower on a road-free plaza beside the roundabout
    {
      const ctLot = findClearLot(-135, 6, 7.2, 7.2, 2.4, 2.4) ?? [-135, -4];
      const cx = ctLot[0];
      const cz = ctLot[1];
      addBox('cement', 19.5, 0.24, 19.5, cx, 0.12, cz, 0xc3cbd4, 3.2);
      wlBucket('brick', cx - 6.5, cz - 6.5, cx + 6.5, cz + 6.5, 11, 0xffffff);
      addBox('cement', 13.8, 0.7, 13.8, cx, 11.1, cz, 0xd4d7dc);
      wlBucket('brick', cx - 4.5, cz - 4.5, cx + 4.5, cz + 4.5, 13, 0xffffff, 11);
      addBox('cement', 9.6, 0.6, 9.6, cx, 24.2, cz, 0xd4d7dc);
      // 4 glowing clock dials
      addBox('glass', 3.6, 3.6, 0.25, cx, 20.5, cz + 4.55, 0xfef3c7);
      addBox('glass', 3.6, 3.6, 0.25, cx, 20.5, cz - 4.55, 0xfef3c7);
      addBox('glass', 0.25, 3.6, 3.6, cx + 4.55, 20.5, cz, 0xfef3c7);
      addBox('glass', 0.25, 3.6, 3.6, cx - 4.55, 20.5, cz, 0xfef3c7);
      addBox('iron', 0.18, 1.4, 0.35, cx, 21.0, cz + 4.68, 0x111827);
      addBox('iron', 1.1, 0.18, 0.35, cx + 0.5, 20.5, cz + 4.68, 0x111827);
      const spire = new THREE.ConeGeometry(6.8, 9.5, 4);
      spire.rotateY(Math.PI / 4);
      pushGeom('iron', spire, cx, 29.2, cz, 0x3b444f);
      houses.push([cx - 6.5, cz - 6.5, cx + 6.5, cz + 6.5, 1]);
      for (const [ox, oz] of [[-46, -24], [38, -32], [-44, 46], [42, 40], [-74, -18], [68, 22]]) {
        buildHouse(-135 + ox, 35 + oz, 0xe8d5b7, 0, false, true);
      }
    }

    // 2. PEAK (75, -35) - Manor Compound neatly set back from Peak Boulevard
    {
      const px = 75;
      const pz = -35;
      const py = 0;
      buildHouse(px + 6, pz + 10, 0xf2dfc4, py, false, true);
      buildHouse(px - 28, pz + 24, 0xd8c3a5, py, false, true);
      buildHouse(px + 34, pz - 16, 0xc7d6e6, py, false, true);
      buildHouse(px + 28, pz + 32, 0xe4b8a8, py);
      if (!boxOverlapsRoad(px - 42, pz + 38, px - 18, pz + 40, 3.0)) {
        wlBucket('cement', px - 42, pz + 38, px - 18, pz + 40, 2.2, 0xb8bec6, py);
      }
      if (!boxOverlapsRoad(px + 18, pz - 42, px + 40, pz - 40, 3.0)) {
        wlBucket('brick', px + 18, pz - 42, px + 40, pz - 40, 2.2, 0xffffff, py);
      }
    }

    // 3. BIMASAKTI STRIP (-18, 175) - Downtown skyscrapers neatly flanking the avenues + central monument inside the roundabout island
    {
      const bx = -18;
      const bz = 175;
      // 4 Skyscrapers cleanly offset into the 4 urban quadrants outside all avenues (findClearLot guarantees zero road overlap!)
      buildTower(bx - 38, bz - 30, 16, 16, 32);
      buildTower(bx + 36, bz - 32, 16, 15, 26);
      buildTower(bx - 38, bz + 34, 15, 16, 24);
      buildTower(bx + 38, bz + 34, 17, 16, 36);
      // Iconic Bimasakti Central Steel Tower stands cleanly inside the 6.2m roundabout island (never blocking traffic!)
      addBox('iron', 4.2, 42, 4.2, bx, 21.4, bz, 0x3b424d);
      addBox('cement', 7.8, 0.8, 7.8, bx, 42.4, bz, 0x9ca3af);
      colliders.push([bx - 2.2, bz - 2.2, bx + 2.2, bz + 2.2, 42.6]);
      buildHouse(bx - 64, bz + 4, 0xd5c4a8, 0, false, true);
      buildHouse(bx + 64, bz - 6, 0xbecfe0, 0, false, true);
      buildHouse(bx - 62, bz - 30, 0xe8d5b7, 0, false, true);
      buildHouse(bx + 64, bz + 30, 0xc5d6b0, 0, false, true);
    }

    // 4. FACTORY (115, 365) - Industrial hall neatly beside the highway (never blocking the road!)
    {
      const facLot = findClearLot(115, 324, 24, 18, 4, 4) ?? [115, 316];
      const fx = facLot[0];
      const fz = facLot[1];
      addBox('cement', 54, 0.22, 42, fx, 0.11, fz, 0xa8b0ba, 4.0);
      wlBucket('cement', fx - 22, fz - 16, fx + 22, fz - 15.2, 12, 0xa8afb8);
      wlBucket('brick', fx - 22, fz + 15.2, fx + 22, fz + 16, 12, 0xffffff);
      wlBucket('cement', fx - 22, fz - 15.2, fx - 21.2, fz - 3, 12, 0xa8afb8);
      wlBucket('cement', fx + 21.2, fz + 3, fx + 22, fz + 15.2, 12, 0xa8afb8);
      addBox('iron', 45, 0.5, 33, fx, 12.2, fz, 0x3b444d);
      addBox('glass', 38, 2.2, 0.2, fx, 9.2, fz - 15.5, 0x7cb9de);
      addStaircase(fx + 23.2, 0, fz - 8, 'z', 1, 1.8, 12.0, 14, 16, 'iron', 0x3a414a, 0x1f242a);
      // 2 Brick Smokestacks behind industrial hall
      for (const sx of [fx - 12, fx + 12]) {
        const st = new THREE.CylinderGeometry(1.4, 2.2, 26, 12);
        pushGeom('brick', st, sx, 13, fz - 22, 0xffffff);
        colliders.push([sx - 2, fz - 24, sx + 2, fz - 20, 26]);
      }
      // Yard shipping containers (guarded against roads)
      if (!boxOverlapsRoad(fx - 38, fz + 2, fx - 28, fz + 7, 3.0)) {
        wlBucket('iron', fx - 38, fz + 2, fx - 28, fz + 7, 3.2, 0xb91c1c);
      }
      if (!boxOverlapsRoad(fx - 38, fz - 10, fx - 28, fz - 5, 3.0)) {
        wlBucket('iron', fx - 38, fz - 10, fx - 28, fz - 5, 3.2, 0x1d4ed8);
      }
      houses.push([fx - 22, fz - 16, fx + 22, fz + 16, 2]);
      roofs.push({ x1: fx - 22.4, z1: fz - 16.4, x2: fx + 22.4, z2: fz + 16.4, topY: 12.45, minY: 11.2 });
      shelters.push({ x1: fx - 22, z1: fz - 16, x2: fx + 22, z2: fz + 16, roofY: 12.45, baseY: 0 });
      buildHouse(fx + 44, fz - 14, 0xcbd5e1, 0, false, true);
    }

    // 5. OBSERVATORY (-490, -470) - Positioned cleanly beside the highway bend
    {
      const obsLot = findClearLot(-510, -502, 16, 16, 3, 3) ?? [-516, -508];
      const ox = obsLot[0];
      const oz = obsLot[1];
      const oy = 0;
      addBox('cement', 34, 0.22, 34, ox, 0.11, oz, 0xc4ccd4, 3.5);
      wlBucket('cement', ox - 14, oz - 14, ox + 14, oz + 14, 7, 0xd8dce2, oy);
      const dome = new THREE.SphereGeometry(12.5, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
      pushGeom('cement', dome, ox, oy + 7, oz, 0xe8edf2);
      addBox('glass', 3.4, 5.2, 13, ox, oy + 12, oz - 4, 0x7ec2eb);
      addBox('iron', 0.4, 10, 0.4, ox + 16, oy + 5, oz + 14, 0x2a3038);
      houses.push([ox - 14, oz - 14, ox + 14, oz + 14, 1]);
      buildHouse(-460, -445, 0xd1d5db, oy, false, true);
      buildHouse(-455, -505, 0xd1d5db, oy, false, true);
    }

    // 6. GRAVEYARD (-345, -295) - Road-free manor compound
    {
      const gx = -345;
      const gz = -295;
      const gy = 0;
      buildHouse(gx - 28, gz - 12, 0xcbc2b4, gy, false, true);
      buildHouse(gx + 28, gz - 18, 0xbfa89e, gy);
      buildHouse(gx - 26, gz + 24, 0xb8c4d6, gy);
      if (!boxOverlapsRoad(gx - 56, gz - 30, gx - 32, gz - 29, 3.2)) {
        wlBucket('cement', gx - 56, gz - 30, gx - 32, gz - 29, 2.0, 0x9ca3af, gy);
      }
      if (!boxOverlapsRoad(gx + 16, gz + 26, gx + 38, gz + 27, 3.2)) {
        wlBucket('cement', gx + 16, gz + 26, gx + 38, gz + 27, 2.0, 0x9ca3af, gy);
      }
    }

    // 7. SHIPYARD (110, -535) - Cranes, shipping containers & dock warehouses cleanly offset from highway
    {
      const sx = 110;
      const sz = -535;
      buildTower(sx - 34, sz + 26, 18, 14, 16);
      buildHouse(sx + 38, sz + 26, 0xb8c4d6, 0, false, true);
      // 3 Port Cranes along northern dock edge (guarded from roads)
      for (const cx of [sx - 24, sx + 4, sx + 32]) {
        const cz = sz - 24;
        if (!boxOverlapsRoad(cx - 3, cz - 14, cx + 3, cz + 4, 2.5)) {
          addBox('iron', 2.2, 24, 2.2, cx, 12, cz, 0xd97706);
          addBox('iron', 2.0, 1.8, 22, cx, 23, cz - 7, 0xf59e0b);
          colliders.push([cx - 1.5, cz - 2, cx + 1.5, cz + 2, 24]);
        }
      }
      for (let i = 0; i < 6; i++) {
        const kx = sx - 26 + i * 11;
        const kz = sz + 18;
        if (!boxOverlapsRoad(kx, kz, kx + 7.5, kz + 5, 3.0)) {
          wlBucket('iron', kx, kz, kx + 7.5, kz + 5, 3.2, [0xdc2626, 0x2563eb, 0x16a34a, 0xea580c][i % 4]);
        }
      }
    }

    // 8. MILL (495, -455, grounded flat yBase=0) - Industrial factory halls
    {
      const mx = 495;
      const mz = -455;
      const my = 0;
      buildTower(mx - 24, mz - 24, 18, 14, 14, my);
      buildHouse(mx + 26, mz - 20, 0xcfd6de, my, false, true);
      buildHouse(mx - 22, mz + 28, 0xe0c9a6, my, false, true);
      buildHouse(mx + 26, mz + 28, 0xb8c4d6, my);
    }

    // 9. BULLSEYE (-155, -490) - Range compound cleanly north/south of highway
    {
      const bx = -155;
      const bz = -490;
      buildHouse(bx - 24, bz - 24, 0xd6c7b2, 0, false, true);
      buildHouse(bx + 24, bz - 24, 0xc5d6b0);
      if (!boxOverlapsRoad(bx - 22, bz + 20, bx + 22, bz + 21.5, 3.2)) {
        wlBucket('brick', bx - 22, bz + 20, bx + 22, bz + 21.5, 3.4, 0xffffff);
      }
      buildHouse(bx, bz + 38, 0xe0c9a6, 0, false, true);
    }

    // 10. PLANTATION (210, -140, grounded flat yBase=0)
    {
      buildHouse(196, -152, 0xdec49e, 0, false, true);
      buildHouse(228, -128, 0xc5d6b0, 0, false, true);
      buildHouse(192, -118, 0xe0c9a6, 0);
    }

    // 11. RIVERSIDE (255, -235)
    {
      buildHouse(238, -225, 0xe0c9a6, 0, false, true);
      buildHouse(274, -242, 0xb8c4d6, 0, false, true);
      buildHouse(265, -210, 0xd9a5a0);
    }

    // 12. KATULISTIWA (-335, 130)
    {
      buildHouse(-355, 118, 0xe0c9a6, 0, false, true);
      buildHouse(-318, 120, 0xc5d6b0, 0, false, true);
      buildHouse(-348, 152, 0xb8c4d6, 0, false, true);
      buildTower(-316, 154, 15, 14, 20);
    }

    // 13. KOTATUA (335, 60)
    {
      buildHouse(318, 46, 0xe0c9a6, 0, false, true);
      buildHouse(354, 48, 0xd9a5a0, 0, false, true);
      buildHouse(336, 82, 0xc5d6b0);
    }

    // 14. CAPE TOWN (515, 225)
    {
      buildTower(500, 210, 15, 14, 22);
      buildHouse(535, 212, 0xf2c97d, 0, false, true);
      buildHouse(504, 245, 0x8fb8de, 0, false, true);
      buildHouse(536, 248, 0xe89b72, 0, false, true);
      buildHouse(470, 244, 0xd5c4a8, 0, false, true);
    }

    // 15. SENTOSA (435, 495) - Southeast Island
    {
      buildTower(425, 482, 16, 14, 22);
      buildHouse(460, 480, 0xe8d5b7, 0, false, true);
      buildHouse(414, 518, 0xb8c4d6, 0, false, true);
      buildHouse(454, 520, 0xc5d6b0, 0, false, true);
      buildHouse(488, 502, 0xe0c9a6);
    }

    // 16. POCHINOK (-145, 345) - Iconic dense 2-story residential neighborhood
    {
      buildHouse(-165, 330, 0xe0c9a6, 0, false, true);
      buildHouse(-128, 332, 0xb8c4d6, 0, false, true);
      buildHouse(-164, 364, 0xd9a5a0, 0, false, true);
      buildHouse(-126, 366, 0xc5d6b0, 0, false, true);
      buildHouse(-100, 348, 0xe8d5b7, 0, false, true);
      buildHouse(-194, 346, 0xd8c3a5, 0, false, true);
    }

    // 17. MARS ELECTRIC (-225, 515) - Substation & electrical steel pylons
    {
      const mx = -225;
      const mz = 515;
      buildTower(mx - 20, mz - 12, 18, 14, 16);
      buildHouse(mx + 22, mz - 14, 0xb8c4d6, 0, false, true);
      buildHouse(mx + 18, mz + 22, 0xd1d5db, 0, false, true);
      for (const [px, pz] of [[mx - 28, mz + 24], [mx - 6, mz + 30], [mx + 26, mz + 10]]) {
        if (boxOverlapsRoad(px - 4.5, pz - 2.5, px + 4.5, pz + 2.5, 3.2)) continue;
        addBox('iron', 2.4, 20, 2.4, px, 10, pz, 0x475569);
        addBox('iron', 8.5, 0.45, 0.45, px, 17, pz, 0x64748b);
        addBox('iron', 6.2, 0.4, 0.4, px, 19.5, pz, 0x64748b);
        colliders.push([px - 1.3, pz - 1.3, px + 1.3, pz + 1.3, 20]);
      }
    }

    // 18. HOSPITAL CENTRAL (-245, 225) — Complexo hospitalar com pronto-socorro, heliponto Cruz Vermelha & anexos
    {
      buildHospitalCentral(-245, 225);
      buildHouse(-286, 210, 0xe2e8f0, 0, false, true);
      buildHouse(-205, 250, 0xdbeafe, 0, false, true);
    }

    // 19. GALPÕES INDUSTRIAIS & PRÉDIOS EXTRAS REMASTERIZADOS (100% livres de ruas via findClearLot)
    {
      // Galpões de logística & abastecimento em pontos estratégicos do mapa
      buildWarehouse(168, 342, 24, 15, 7.8, 0x334155, 0xcbd5e1);   // Galpão Factory Leste
      buildWarehouse(155, -502, 24, 14, 7.4, 0x1e3a5f, 0xdbeafe);  // Galpão Doca Shipyard
      buildWarehouse(368, 96, 22, 14, 7.2, 0x3f3f46, 0xd6d3d1);    // Galpão Kotatua
      buildWarehouse(-258, 468, 22, 14, 7.4, 0x1e293b, 0xcbd5e1);  // Galpão Mars Electric
      buildWarehouse(124, -68, 20, 14, 7.0, 0x451a03, 0xe7e5e4);   // Galpão Suprimentos Peak
      buildWarehouse(-368, 174, 20, 13, 7.0, 0x334155, 0xd1d5db);  // Galpão Katulistiwa

      // Novos prédios urbanos & apartamentos de 4-7 andares
      buildTower(-84, 142, 15, 14, 24);  // Torre Bimasakti Oeste
      buildTower(38, 212, 15, 14, 28);   // Torre Bimasakti Sul
      buildTower(-175, 290, 14, 14, 20); // Edifício Residencial Pochinok Norte
      buildTower(305, 108, 14, 14, 22);  // Edifício Comercial Kotatua
      buildTower(465, 185, 15, 14, 20);  // Edifício Mirante Cape Town
      buildGiantHillTowers();            // Morros com Torres Gigantes de Bermuda

      // Mais casas residenciais variadas em bairros de Bermuda
      const extraHouses: [number, number, number][] = [
        [-95, -24, 0xe8d5b7],
        [-178, 72, 0xc7d6e6],
        [118, 8, 0xf2dfc4],
        [44, 265, 0xd9a5a0],
        [-78, 392, 0xc5d6b0],
        [248, 138, 0xe0c9a6],
        [422, 28, 0xb8c4d6],
        [-278, -238, 0xd8c3a5],
        [-58, -432, 0xcfd6de],
        [285, -395, 0xe8d5b7],
        [192, 438, 0xbecfe0],
        [-312, 412, 0xd5c4a8],
      ];
      for (const [ehx, ehz, ehCol] of extraHouses) {
        if (!nearAirBase(ehx, ehz, 18) && !nearLake(ehx, ehz, 14)) {
          buildHouse(ehx, ehz, ehCol, 0, false, true);
        }
      }
    }

    // Coastal Wooden Piers around Bermuda Island Shores (North, South, East, West Beaches)
    const pierLocations: [number, number, boolean][] = [
      [110, -H + 10, true],   // Shipyard Pier
      [-225, H - 10, true],   // Mars Electric South Pier
      [-H + 10, 215, false],  // Rim Nam West Pier
      [H - 10, 225, false],   // Cape Town East Pier
    ];
    for (const [px, pz, northSouth] of pierLocations) {
      if (northSouth) {
        addBox('cement', 7.5, 0.42, 26, px, 0.35, pz, 0x8b6b4a);
        roofs.push({ x1: px - 3.8, z1: pz - 13, x2: px + 3.8, z2: pz + 13, topY: 0.56, minY: -0.2 });
        for (let d = -10; d <= 10; d += 10) {
          addBox('iron', 0.4, 1.4, 0.4, px - 3.4, 0.5, pz + d, 0x4a3b2c);
          addBox('iron', 0.4, 1.4, 0.4, px + 3.4, 0.5, pz + d, 0x4a3b2c);
        }
      } else {
        addBox('cement', 26, 0.42, 7.5, px, 0.35, pz, 0x8b6b4a);
        roofs.push({ x1: px - 13, z1: pz - 3.8, x2: px + 13, z2: pz + 3.8, topY: 0.56, minY: -0.2 });
        for (let d = -10; d <= 10; d += 10) {
          addBox('iron', 0.4, 1.4, 0.4, px + d, 0.5, pz - 3.4, 0x4a3b2c);
          addBox('iron', 0.4, 1.4, 0.4, px + d, 0.5, pz + 3.4, 0x4a3b2c);
        }
      }
    }
  }

  const hc = (h: number, s2: number, l: number) => new THREE.Color().setHSL(h / 360, s2, l).getHex();
  const TL: Record<string, number[][]> = { t: [], p1: [], p2: [], p3: [], p4: [], b1: [], b2: [], bu: [], ro: [...lakeRockTransforms] };
  const treePositions: [number, number, number][] = [];
  const PL: { t: number[][]; f: number[][] } = { t: [], f: [] };
  const GR2: number[][] = [];
  const SHRUB: number[][] = [];
  const FW: number[][] = [];
  const FN: number[][] = [];
  let clashArena: ClashArenaResult | null = null;

  if (isClash) {
    clashArena = buildClashArena(mapId as ClashMapId, {
      addBox,
      wlBucket,
      addStaircase,
      buildHouse,
      colliders,
      roofs,
      stairRamps,
      shelters,
      houses,
      bushes,
      pois,
      roadSegments,
      treePositions,
      TL,
      PL,
      GR2,
      SHRUB,
      FW,
      FN,
      worldGroup,
    });
  } else if (isAIlha) {
    // A Ilha builds its complete custom 4-sector world, favelas, twin airbases, villages, 6 piers & suspension bridge below
  } else if (isTropical) {
    // Build Morro & Favela compounds on Ilha Tropical
    FV.forEach((f) => buildFavela(f[0], f[1], 3));
  } else if (isBermuda) {
    // 18 & 19. 4 Full Morro & Favela compounds across Bermuda (Rim Nam, Keraton, Morro Norte, Morro Sul)
    FV.forEach((f) => buildFavela(f[0], f[1], 4));

    // Additional scattered Bermuda hillside & roadside complete houses (with telhados, lajes, stairs & loot)
    const spotPts: [number, number][] = [
      [-60, -340], [180, -390], [380, -340], [-420, -140], [-420, 30], [-220, -190],
      [60, 110], [215, 225], [-40, 480], [260, 440], [340, -110], [-360, 390],
      [-120, 260], [110, -255], [415, 155], [-290, 315], [40, -145], [295, -45],
      [-455, -260], [450, -240], [-155, -460], [95, 285],
    ];
    for (const [sx, sz] of spotPts) {
      if (!onRoad(sx, sz) && !nearLake(sx, sz, 14) && !nearAirBase(sx, sz, 16) && !inHill(sx, sz, 16)) {
        const twoStory = (Math.abs(sx + sz) | 0) % 2 === 0;
        buildHouse(sx, sz, [0xe0c9a6, 0xb8c4d6, 0xd9a5a0, 0xc5d6b0, 0xf2c97d][(Math.abs(sx + sz) | 0) % 5], 0, false, twoStory);
      }
    }
    buildAirBase();

    // Tactical road/field cover barriers (concrete & brick)
    for (let i = 0; i < 36; i++) {
      const x = rnd(-H + 30, H - 30);
      const z = rnd(-H + 30, H - 30);
      if (isFreeGround(x, z, 5) && !nearFavela(x, z, 85) && !inHill(x, z, 10) && !nearAirBase(x, z, 16)) {
        wlBucket(i % 2 === 0 ? 'brick' : 'cement', x - 3, z - 1.2, x + 3, z + 1.2, 2.4, i % 2 === 0 ? 0xffffff : 0xb0b7be);
      }
    }
  }

  // Flush each material bucket per spatial chunk for automatic frustum & distance culling
  const flushBucket = (key: BucketKey, mat: THREE.Material, castShadow = true) => {
    for (let ci = 0; ci < spatialChunks.length; ci++) {
      const chunk = spatialChunks[ci];
      const list = chunk.buckets[key];
      if (!list.length) continue;
      let n = 0;
      let m = 0;
      list.forEach((g) => {
        n += g.attributes.position.count;
        m += g.index ? g.index.count : g.attributes.position.count;
      });
      const pos = new Float32Array(n * 3);
      const norm = new Float32Array(n * 3);
      const uv = new Float32Array(n * 2);
      const col = new Float32Array(n * 3);
      const idx = new Uint32Array(m);
      let o = 0;
      let q = 0;
      list.forEach((g) => {
        const pc = g.attributes.position.count;
        pos.set(g.attributes.position.array as Float32Array, o * 3);
        norm.set(g.attributes.normal.array as Float32Array, o * 3);
        if (g.attributes.uv) {
          uv.set(g.attributes.uv.array as Float32Array, o * 2);
        }
        col.set(g.attributes.color.array as Float32Array, o * 3);
        if (g.index) {
          const arr = g.index.array;
          for (let i = 0; i < arr.length; i++) idx[q + i] = arr[i] + o;
          q += arr.length;
        } else {
          for (let i = 0; i < pc; i++) idx[q + i] = o + i;
          q += pc;
        }
        o += pc;
        g.dispose();
      });
      list.length = 0;
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geom.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geom.setIndex(new THREE.BufferAttribute(idx, 1));
      geom.computeBoundingSphere();
      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      chunk.group.add(mesh);
    }
  };

  // UE5 + GTA 6 Photorealistic Architectural MeshPhysicalMaterial Suite
  // Optimized single-relief sampling (procedural canvas bumpMap + roughnessMap) with zero redundant dual normal+bump ALU
  // and clearcoat reserved strictly for glass, brushed steel, and rain-reactive wet asphalt — cuts fragment cost by ~45% for 120 FPS!
  const windowPbr = getArchitecturalPbrMaps('window', maxAniso);
  const steelPbr = getBrushedSteelPbrMaps(maxAniso);

  const canvasGlass = getUe5ProceduralCanvasMaps('architectural_glass', maxAniso);
  const canvasAsphalt = getUe5ProceduralCanvasMaps('asphalt', maxAniso);
  const canvasBrick = getUe5ProceduralCanvasMaps('brick', maxAniso);
  const canvasFavela = getUe5ProceduralCanvasMaps('favela_brick', maxAniso);
  const canvasConcrete = getUe5ProceduralCanvasMaps('concrete', maxAniso);
  const canvasRoof = getUe5ProceduralCanvasMaps('roof', maxAniso);
  const canvasSteel = getUe5ProceduralCanvasMaps('brushed_metal', maxAniso);

  const glassBucketMat = createUe5PhysicalMaterial(
    'architectural_glass',
    {
      map: windowTex,
      roughnessMap: canvasGlass.roughnessMap,
      bumpMap: canvasGlass.bumpMap,
      bumpScale: 0.024,
      metalnessMap: windowPbr.metalnessMap,
      vertexColors: true,
      roughness: 0.2,
      metalness: 0.88,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      ior: 1.52,
      reflectivity: 0.96,
      envMapIntensity: 1.65,
      emissive: 0x9c8149,
      emissiveIntensity: 0,
    },
    maxAniso,
  );
  towerLod1Materials.push(glassBucketMat);

  const roadBucketMat = createUe5PhysicalMaterial(
    'asphalt',
    {
      map: asphaltTex,
      roughnessMap: canvasAsphalt.roughnessMap,
      bumpMap: canvasAsphalt.bumpMap,
      bumpScale: 0.056,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.06,
      clearcoat: 0.14,
      clearcoatRoughness: 0.62,
      envMapIntensity: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    },
    maxAniso,
  );
  let activeRoadMaterial: THREE.MeshPhysicalMaterial = roadBucketMat;

  const brickBucketMat = createUe5PhysicalMaterial(
    'brick',
    {
      map: brickTex,
      roughnessMap: canvasBrick.roughnessMap,
      bumpMap: canvasBrick.bumpMap,
      bumpScale: 0.084,
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.02,
      clearcoat: 0,
      sheen: 0,
      envMapIntensity: 0.88,
    },
    maxAniso,
  );

  const favelaBucketMat = createUe5PhysicalMaterial(
    'favela_brick',
    {
      map: favelaBrickTex,
      roughnessMap: canvasFavela.roughnessMap,
      bumpMap: canvasFavela.bumpMap,
      bumpScale: 0.088,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      clearcoat: 0,
      sheen: 0,
      envMapIntensity: 0.84,
    },
    maxAniso,
  );

  const cementBucketMat = createUe5PhysicalMaterial(
    'concrete',
    {
      map: cementTex,
      roughnessMap: canvasConcrete.roughnessMap,
      bumpMap: canvasConcrete.bumpMap,
      bumpScale: 0.062,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
      clearcoat: 0,
      sheen: 0,
      envMapIntensity: 0.90,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    },
    maxAniso,
  );

  const roofBucketMat = createUe5PhysicalMaterial(
    'roof',
    {
      map: roofTex,
      roughnessMap: canvasRoof.roughnessMap,
      bumpMap: canvasRoof.bumpMap,
      bumpScale: 0.080,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.05,
      clearcoat: 0,
      sheen: 0,
      envMapIntensity: 0.92,
    },
    maxAniso,
  );

  const ironBucketMat = createUe5PhysicalMaterial(
    'brushed_metal',
    {
      map: canvasSteel.map,
      roughnessMap: canvasSteel.roughnessMap,
      bumpMap: canvasSteel.bumpMap,
      bumpScale: 0.052,
      metalnessMap: steelPbr.metalnessMap,
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.90,
      clearcoat: 0.26,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.48,
    },
    maxAniso,
  );

  flushBucket('roads', roadBucketMat, false);
  flushBucket('brick', brickBucketMat);
  flushBucket('favelaBrick', favelaBucketMat);
  flushBucket('cement', cementBucketMat);
  flushBucket('roof', roofBucketMat);
  flushBucket('iron', ironBucketMat);
  flushBucket('glass', glassBucketMat, false);

  // Adaptive Density Quadtree + Frustum-Culled Instanced Layer Manager (Vegetation + Building Details + Structural Modules)
  const instLodLayers: QuadtreeInstancedLayer[] = [];

  const registerInstBoxLayer = (
    kind: 'detail' | 'struct',
    boxes: InstBoxSpec[],
    unitGeo: THREE.BufferGeometry,
    mat: THREE.Material,
    castShadow: boolean,
    nearDist: number,
    farDist: number,
  ) => {
    if (!boxes.length) return;
    const count = boxes.length;
    const posXYZ = new Float32Array(count * 3);
    const matrices = new Float32Array(count * 16);
    const colors = new Float32Array(count * 3);
    const mesh = new THREE.InstancedMesh(unitGeo, mat, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const [w, h, d, x, y, z, hex] = boxes[i];
      posXYZ[i * 3] = x;
      posXYZ[i * 3 + 1] = y;
      posXYZ[i * 3 + 2] = z;
      o.position.set(x, y, z);
      o.scale.set(w, h, d);
      o.rotation.set(0, 0, 0);
      o.updateMatrix();
      matrices.set(o.matrix.elements, i * 16);
      mesh.setMatrixAt(i, o.matrix);
      c.setHex(hex);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      mesh.setColorAt(i, c);
    }
    if (mesh.instanceColor) mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.computeBoundingSphere();
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    worldGroup.add(mesh);
    instLodLayers.push(
      buildQuadtreeInstancedLayer({
        kind,
        lod0Mesh: mesh,
        lod1Mesh: null,
        posXYZ,
        matrices,
        colors,
        count,
        nearDist,
        farDist,
        aabbPad: kind === 'struct' ? 8.5 : 4.0,
        maxLeafInstances: 48,
        maxDepth: 5,
        minCellSize: 36,
      }),
    );
    boxes.length = 0;
  };

  const instUnitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  registerInstBoxLayer('detail', detailIronBoxes, instUnitBoxGeo, ironBucketMat, false, 118, 118);
  registerInstBoxLayer('detail', detailGlassBoxes, instUnitBoxGeo, glassBucketMat, false, 118, 118);
  registerInstBoxLayer('detail', detailCementBoxes, instUnitBoxGeo, cementBucketMat, false, 118, 118);
  registerInstBoxLayer('struct', structIronBoxes, instUnitBoxGeo, ironBucketMat, true, 420, 420);
  registerInstBoxLayer('struct', structGlassBoxes, instUnitBoxGeo, glassBucketMat, false, 420, 420);

  // Flat ground plane — zero hill mounds

  const sharedFlatNatureMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.92 });

  // Instanced Realistic Foliage w/ Adaptive Density Quadtree + Plane-Masked Frustum Culling + Dual-LOD Mesh Partitioning
  const inst = (
    g: THREE.BufferGeometry,
    l: number[][],
    castShadow = true,
    mat?: THREE.Material,
    lod1Geo?: THREE.BufferGeometry | null,
    nearDist = 72,
    farDist = 320,
    kind: InstancedLayerKind = 'veg',
    microScatter = false,
    neutralTint = false,
    lod1Mat?: THREE.Material,
  ): THREE.InstancedMesh | null => {
    if (!l.length) return null;
    const count = l.length;
    const baseMat = mat || sharedFlatNatureMat;
    const m0 = new THREE.InstancedMesh(g, baseMat, count);
    m0.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const m1 = lod1Geo ? new THREE.InstancedMesh(lod1Geo, lod1Mat || baseMat, count) : null;
    if (m1) m1.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const posXYZ = new Float32Array(count * 3);
    const matrices = new Float32Array(count * 16);
    const colors = new Float32Array(count * 3);
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = l[i];
      const wy = a[1] + groundHeight(a[0], a[2]);
      posXYZ[i * 3] = a[0];
      posXYZ[i * 3 + 1] = wy;
      posXYZ[i * 3 + 2] = a[2];
      o.position.set(a[0], wy, a[2]);
      o.scale.set(a[3], a[4], a[5]);
      o.rotation.set(rnd(-0.06, 0.06), a[6], rnd(-0.06, 0.06));
      o.updateMatrix();
      matrices.set(o.matrix.elements, i * 16);
      m0.setMatrixAt(i, o.matrix);
      if (m1) m1.setMatrixAt(i, o.matrix);
      if (neutralTint) {
        const v = 0.94 + ((i * 37) % 7) * 0.01;
        c.setRGB(v, v, v);
      } else {
        c.setHex(a[7]);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      m0.setColorAt(i, c);
      if (m1) m1.setColorAt(i, c);
    }
    if (m0.instanceColor) m0.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m0.castShadow = castShadow;
    m0.receiveShadow = true;
    m0.frustumCulled = false;
    m0.computeBoundingSphere();
    m0.matrixAutoUpdate = false;
    m0.updateMatrix();
    worldGroup.add(m0);

    if (m1) {
      if (m1.instanceColor) m1.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m1.castShadow = false;
      m1.receiveShadow = true;
      m1.frustumCulled = false;
      m1.count = 0;
      m1.visible = false;
      m1.computeBoundingSphere();
      m1.matrixAutoUpdate = false;
      m1.updateMatrix();
      worldGroup.add(m1);
    }

    instLodLayers.push(
      buildQuadtreeInstancedLayer({
        kind,
        microScatter,
        lod0Mesh: m0,
        lod1Mesh: m1,
        posXYZ,
        matrices,
        colors,
        count,
        nearDist,
        farDist,
        aabbPad: kind === 'veg' ? 7.0 : kind === 'shrub' ? 3.0 : 2.0,
        maxLeafInstances: kind === 'grass' ? 44 : kind === 'shrub' ? 32 : 24,
        maxDepth: 7,
        minCellSize: kind === 'grass' ? 14 : kind === 'shrub' ? 18 : 20,
      }),
    );
    return m0;
  };

  const bananaTrunkTransforms: number[][] = [];
  const bananaCrownTransforms: number[][] = [];

  if (isBermuda) {
    // Global Bermuda forest & woodland trees (expanded count, strictly road/building/lake safe)
    for (let i = 0, n = 0; i < 4400 && n < 880; i++) {
      const x = rnd(-H + 25, H - 25);
      const z = rnd(-H + 25, H - 25);
      if (!isFreeGround(x, z, 3) || nearFavela(x, z, 80) || nearAirBase(x, z, 14) || nearLake(x, z, 4)) continue;
      n++;
      const s2 = rnd(0.85, 1.58);
      const ry = rnd(0, 6.28);
      colliders.push([x - 0.5, z - 0.5, x + 0.5, z + 0.5, 4 + groundHeight(x, z)]);
      TL.t.push([x, 1.6 * s2, z, s2, s2, s2, ry, hc(rnd(24, 34), 0.35, rnd(0.45, 0.65))]);
      treePositions.push([x, 1.6 * s2, z]);
      if (Math.random() < 0.5) {
        const gh2 = rnd(105, 142);
        TL.p1.push([x, 3.8 * s2, z, s2, s2, s2, ry, hc(gh2, 0.45, rnd(0.62, 0.8))]);
        TL.p2.push([x, 5.9 * s2, z, s2, s2, s2, ry + 0.7, hc(gh2, 0.45, rnd(0.68, 0.85))]);
        TL.p3.push([x, 7.8 * s2, z, s2, s2, s2, ry + 1.4, hc(gh2, 0.45, rnd(0.72, 0.9))]);
        TL.p4.push([x, 9.6 * s2, z, s2, s2, s2, ry + 2.1, hc(gh2, 0.45, rnd(0.76, 0.94))]);
      } else {
        const gh2 = Math.random() < 0.1 ? rnd(28, 44) : rnd(88, 128);
        TL.b1.push([x, 4.9 * s2, z, s2, s2 * 0.95, s2, ry, hc(gh2, 0.46, rnd(0.68, 0.88))]);
        TL.b2.push([x + 0.7 * s2, 6.6 * s2, z - 0.4 * s2, s2 * 0.9, s2 * 0.9, s2 * 0.9, ry + 1.1, hc(gh2, 0.46, rnd(0.74, 0.94))]);
      }
    }

    // Dedicated "Floresta Densa" & Serra Biomes (lush multi-canopy oak & pine forest with realistic leaves & dense understory)
    const forestZones: [number, number, number, number][] = [
      [355, -245, 148, 230],  // Floresta Densa Principal (Nordeste)
      [365, -325, 112, 155],  // Mata da Cachoeira da Serra
      [-410, -210, 108, 120], // Bosque Oeste (entre Graveyard e Base Aérea)
      [-415, 365, 115, 135],  // Floresta da Montanha Sudoeste
    ];
    for (const [fcx, fcz, fRad, targetCount] of forestZones) {
      for (let i = 0, fn = 0; i < targetCount * 6 && fn < targetCount; i++) {
        const ang = rnd(0, Math.PI * 2);
        const rad = Math.sqrt(Math.random()) * fRad;
        const x = fcx + Math.cos(ang) * rad;
        const z = fcz + Math.sin(ang) * rad;
        if (Math.abs(x) > H - 24 || Math.abs(z) > H - 24) continue;
        if (!isFreeGround(x, z, 2.8) || nearFavela(x, z, 72) || nearAirBase(x, z, 16) || nearLake(x, z, 4)) continue;
        fn++;
        const s2 = rnd(1.05, 1.82); // Tall ancient forest trees
        const ry = rnd(0, 6.28);
        colliders.push([x - 0.55, z - 0.55, x + 0.55, z + 0.55, 4.5 + groundHeight(x, z)]);
        TL.t.push([x, 1.65 * s2, z, s2 * 1.05, s2 * 1.12, s2 * 1.05, ry, hc(rnd(22, 32), 0.36, rnd(0.38, 0.56))]);
        treePositions.push([x, 1.65 * s2, z]);
        if (Math.random() < 0.38) {
          const gh2 = rnd(112, 148);
          TL.p1.push([x, 3.9 * s2, z, s2 * 1.08, s2, s2 * 1.08, ry, hc(gh2, 0.5, rnd(0.56, 0.74))]);
          TL.p2.push([x, 6.1 * s2, z, s2 * 1.06, s2, s2 * 1.06, ry + 0.8, hc(gh2, 0.5, rnd(0.62, 0.8))]);
          TL.p3.push([x, 8.1 * s2, z, s2, s2, s2, ry + 1.5, hc(gh2, 0.5, rnd(0.68, 0.85))]);
          TL.p4.push([x, 10.0 * s2, z, s2, s2, s2, ry + 2.2, hc(gh2, 0.5, rnd(0.72, 0.9))]);
        } else {
          // Layered triple-crown leafy forest giant
          const gh2 = rnd(94, 134);
          TL.b1.push([x, 4.8 * s2, z, s2 * 1.15, s2, s2 * 1.15, ry, hc(gh2, 0.52, rnd(0.6, 0.78))]);
          TL.b2.push([x + 0.9 * s2, 6.8 * s2, z - 0.5 * s2, s2 * 0.98, s2 * 0.95, s2 * 0.98, ry + 1.1, hc(gh2, 0.52, rnd(0.68, 0.86))]);
          TL.b2.push([x - 0.8 * s2, 6.2 * s2, z + 0.7 * s2, s2 * 0.88, s2 * 0.88, s2 * 0.88, ry + 2.4, hc(gh2 + 6, 0.5, rnd(0.65, 0.84))]);
        }
        // Forest floor tactical bushes & moss rocks
        if (fn % 3 === 0) {
          bushes.push({ x: x + 2.1, z: z - 1.6 });
          TL.bu.push([x + 2.1, 0.9, z - 1.6, 1.3, 1.05, 1.3, rnd(0, 6), hc(rnd(95, 132), 0.48, rnd(0.54, 0.76))]);
        }
        if (fn % 9 === 0) {
          const rk = rnd(0.8, 1.65);
          const rx = x - 1.8;
          const rz = z + 1.4;
          TL.ro.push([rx, 0.36 * rk, rz, rk, rk * 0.75, rk, rnd(0, 6), 0x6f7c6c]);
          const rgy = groundHeight(rx, rz);
          colliders.push([rx - rk * 0.68, rz - rk * 0.68, rx + rk * 0.68, rz + rk * 0.68, rgy + rk * 0.92]);
        }
      }
    }

    for (let i = 0, n = 0; i < 820 && n < 225; i++) {
      const x = rnd(-H + 26, H - 26);
      const z = rnd(-H + 26, H - 26);
      if (!isFreeGround(x, z, 4) || nearFavela(x, z, 80) || nearAirBase(x, z, 14) || nearLake(x, z, 3)) continue;
      n++;
      bushes.push({ x, z });
      for (const o of [[0, 0], [1.2, 0.6], [-1, 0.8]]) {
        TL.bu.push([x + o[0], 0.9, z + o[1], 1.15, 0.9, 1.15, rnd(0, 6), hc(rnd(92, 130), 0.45, rnd(0.62, 0.85))]);
      }
    }

    for (let i = 0; i < 64; i++) {
      const k = rnd(0.55, 1.55);
      const rx = rnd(-H + 30, H - 30);
      const rz = rnd(-H + 30, H - 30);
      if (onRoad(rx, rz, 6.5) || nearAirBase(rx, rz, 14) || nearLake(rx, rz, 3) || pointBlocked(rx, 0.5, rz, 2.5)) continue;
      TL.ro.push([rx, 0.4 * k, rz, k, k * 0.8, k, rnd(0, 6), 0x8a8f94]);
      if (k >= 0.72) {
        const rgy = groundHeight(rx, rz);
        colliders.push([rx - k * 0.68, rz - k * 0.68, rx + k * 0.68, rz + k * 0.68, rgy + k * 0.95]);
      }
    }
    // Scenic coastal rock outcrops along Bermuda shoreline (natural island framing!)
    for (let i = 0; i < 48; i++) {
      const side = i % 4;
      const along = rnd(-H + 40, H - 40);
      const edge = (H - rnd(12, 26)) * (side < 2 ? 1 : -1);
      const rx = side % 2 === 0 ? along : edge;
      const rz = side % 2 === 0 ? edge : along;
      if (onRoad(rx, rz, 8) || nearLake(rx, rz, 6)) continue;
      const k = rnd(1.4, 3.2);
      TL.ro.push([rx, 0.35 * k, rz, k * 1.3, k * 0.75, k * 1.15, rnd(0, 6), 0x7c838a]);
      const rgy = groundHeight(rx, rz);
      colliders.push([rx - k * 0.82, rz - k * 0.76, rx + k * 0.82, rz + k * 0.76, rgy + k * 0.95]);
    }

    for (let i = 0, n = 0; i < 2500 && n < 180; i++) {
      const c = Math.random() < 0.6;
      const x = c ? (Math.random() < 0.5 ? -1 : 1) * rnd(H - 100, H - 22) : rnd(-H + 25, H - 25);
      const z = c ? rnd(-H + 25, H - 25) : (Math.random() < 0.5 ? -1 : 1) * rnd(H - 100, H - 22);
      if (!isFreeGround(x, z, 3) || nearFavela(x, z, 80) || nearAirBase(x, z, 14) || nearLake(x, z, 4)) continue;
      n++;
      const s2 = rnd(0.8, 1.3);
      const ry = rnd(0, 6.28);
      colliders.push([x - 0.4, z - 0.4, x + 0.4, z + 0.4, 4 + groundHeight(x, z)]);
      PL.t.push([x, 3.2 * s2, z, s2, s2, s2, ry, hc(rnd(26, 36), 0.24, rnd(0.46, 0.62))]);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * 6.28 + ry;
        PL.f.push([x + Math.cos(a) * 0.28 * s2, 6.35 * s2, z + Math.sin(a) * 0.28 * s2, s2, s2, s2, -a, hc(rnd(78, 106), 0.30, rnd(0.50, 0.68))]);
      }
    }

    // Index all static colliders, roofs, and stair ramps before foliage placement & runtime play
    buildSpatialIndex();

    // Scatter shrubs, ferns, and wildflowers (dense 3D grass blades are driven by the dynamic UE5 grass field)
    for (let i = 0, n = 0; i < 8200 && n < 2800; i++) {
      const x = rnd(-H + 20, H - 20);
      const z = rnd(-H + 20, H - 20);
      if (
        onRoad(x, z) ||
        nearFavela(x, z, 70) ||
        nearAirBase(x, z, 4) ||
        nearLake(x, z, 2) ||
        pointBlocked(x, 0.5, z, 0.5)
      ) {
        continue;
      }
      n++;
      const sk = rnd(0.92, 1.82);
      SHRUB.push([x + rnd(-0.65, 0.65), 0, z + rnd(-0.65, 0.65), sk, sk * rnd(0.92, 1.42), sk, rnd(0, 6.28), hc(rnd(70, 102), rnd(0.28, 0.44), rnd(0.42, 0.66))]);
      if (n % 6 === 0) FN.push([x, 0.14, z, rnd(0.82, 1.55), 0.52, rnd(0.82, 1.55), rnd(0, 6), hc(rnd(78, 108), 0.34, rnd(0.22, 0.34))]);
      if (n % 10 === 0) {
        const k = rnd(0.84, 1.66);
        FW.push([x + 0.3, 0.42 * k, z, k * 0.82, k * 0.82, k * 0.82, 0, [0xe8dc96, 0xf2efe6, 0xd9c0a8, 0xd4c898][n % 4]]);
      }
    }
  } else if (isTropical) {
    // =========================================================================
    // ILHA TROPICAL: Dense 2-Story Concrete-Slab Village on BOTH Riverbanks,
    // Banana Groves, Lush Broadleaf Forests, Coastal Palms, & River Docks
    // =========================================================================
    const villageColors = [
      0xe9c496, // warm cream plaster
      0xd98a6c, // coastal terracotta
      0xf1dc99, // sunlit ochre
      0xa9cee0, // tropical pale sky blue
      0xb8d4b2, // mint plaster
      0xe4b0a2, // soft coral
      0xd6cfc4, // concrete stucco
      0xc7b198, // sandy adobe
    ];

    const bananaCoords: [number, number][] = [];
    const placeTropicalHouse = (hx: number, hz: number, idx: number, forceTwo = true) => {
      if (inTropicalRiver(hx, hz, 20) || nearLake(hx, hz, 12)) return;
      buildHouse(hx, hz, villageColors[idx % villageColors.length], 0, false, forceTwo);
      // Queue banana trees right beside village homes
      if (idx % 2 === 0) {
        bananaCoords.push([hx + (idx % 4 === 0 ? -11.5 : 11.5), hz + rnd(-5, 5)]);
      }
    };

    // 1. VILA OESTE (Dense 2-story concrete-slab houses along West Riverbank & Spine)
    const westLots: [number, number][] = [
      // Riverfront West Row
      [-92, -235], [-102, -145], [-96, -100], [-88, -45], [-96, 60], [-105, 115], [-98, 175], [-108, 275], [-112, 330],
      // Central Vila Oeste Blocks
      [-145, -245], [-148, -142], [-145, -52], [-146, 58], [-148, 158], [-146, 268], [-148, 365],
      [-228, -240], [-226, -145], [-228, -48], [-226, 62], [-228, 165], [-226, 272], [-232, 365],
      // Outer Vila Oeste & Porto Oeste
      [-282, -138], [-285, -35], [-282, 72], [-286, 178], [-284, 276],
      // Praia Sul Oeste
      [-245, 455], [-195, 535], [-285, 535],
    ];
    westLots.forEach(([x, z], i) => placeTropicalHouse(x, z, i, i % 5 !== 4));

    // 2. VILA LESTE (Dense 2-story concrete-slab houses along East Riverbank & Spine)
    const eastLots: [number, number][] = [
      // Riverfront East Row
      [96, -235], [102, -145], [96, -98], [92, -40], [96, 62], [106, 118], [98, 178], [110, 275], [116, 335],
      // Central Vila Leste Blocks
      [146, -245], [148, -142], [145, -48], [146, 58], [148, 162], [146, 268], [148, 368],
      [228, -240], [226, -142], [228, -45], [226, 65], [228, 168], [226, 272], [232, 365],
      // Outer Vila Leste & Porto Leste
      [284, -135], [286, -32], [284, 76], [288, 178], [285, 275],
      // Praia Sul Leste
      [248, 455], [202, 535], [292, 535],
    ];
    eastLots.forEach(([x, z], i) => placeTropicalHouse(x, z, i + 3, i % 5 !== 3));

    // 3. Wooden River Docks & Supply Warehouses at Porto Oeste & Porto Leste
    for (const [dz, side] of [[-85, -1], [125, -1], [-80, 1], [130, 1]] as [number, number][]) {
      const rx = tropicalRiverCenterX(dz) + side * (tropicalRiverHalfW(dz) + 1.5);
      addBox('cement', 9.5, 0.45, 7.5, rx, 0.72, dz, 0x9c7b52, 2.6);
      roofs.push({ x1: rx - 4.75, z1: dz - 3.75, x2: rx + 4.75, z2: dz + 3.75, topY: 0.96, minY: 0.1 });
      for (const ox of [-3.8, 3.8]) {
        for (const oz of [-3.0, 3.0]) {
          addBox('iron', 0.36, 1.4, 0.36, rx + ox, 0.25, dz + oz, 0x5c4033);
        }
      }
      // Dock crates for tactical cover
      addBox('cement', 1.8, 1.4, 1.8, rx - side * 2.2, 1.65, dz - 2.1, 0xb45309);
      colliders.push([rx - side * 2.2 - 0.95, dz - 3.05, rx - side * 2.2 + 0.95, dz - 1.15, 2.4]);
    }

    // 4. Riverbank Ziplines & Giant Hill Landmark Towers overlooking the island
    ZQ.push(
      [-155, -120, 155, -120],
      [-160, 125, 160, 125],
      [-260, 360, 260, 360],
      [-210, -290, 210, -290],
    );
    buildGiantHillTowers();

    // 5. Dense Lush Broadleaf Forest around the Northern Mountain Foothills & Outer Coasts
    const tropicalForestZones: [number, number, number, number][] = [
      [-340, -370, 165, 195], // Mata da Serra Oeste
      [345, -365, 165, 195],  // Mata da Serra Leste
      [0, -375, 145, 125],    // Bosque da Nascente
      [-475, -45, 165, 185],  // Selva Costeira Oeste
      [480, -35, 165, 185],   // Selva Costeira Leste
      [-455, 290, 155, 145],  // Mata Sudoeste
      [460, 285, 155, 145],   // Mata Sudeste
    ];
    for (const [fcx, fcz, fRad, targetCount] of tropicalForestZones) {
      for (let i = 0, fn = 0; i < targetCount * 6 && fn < targetCount; i++) {
        const ang = rnd(0, Math.PI * 2);
        const rad = Math.sqrt(Math.random()) * fRad;
        const x = fcx + Math.cos(ang) * rad;
        const z = fcz + Math.sin(ang) * rad;
        if (Math.abs(x) > H - 24 || Math.abs(z) > H - 24) continue;
        if (inTropicalRiver(x, z, 9) || nearLake(x, z, 5) || !isFreeGround(x, z, 3.0)) continue;
        fn++;
        const s2 = rnd(1.05, 1.78);
        const ry = rnd(0, 6.28);
        colliders.push([x - 0.52, z - 0.52, x + 0.52, z + 0.52, 4.6]);
        TL.t.push([x, 1.65 * s2, z, s2 * 1.04, s2 * 1.12, s2 * 1.04, ry, hc(rnd(24, 34), 0.38, rnd(0.38, 0.54))]);
        treePositions.push([x, 1.65 * s2, z]);
        const gh2 = rnd(96, 134);
        TL.b1.push([x, 4.8 * s2, z, s2 * 1.18, s2 * 1.02, s2 * 1.18, ry, hc(gh2, 0.56, rnd(0.62, 0.82))]);
        TL.b2.push([x + 0.85 * s2, 6.7 * s2, z - 0.45 * s2, s2 * 0.98, s2 * 0.95, s2 * 0.98, ry + 1.15, hc(gh2 + 4, 0.54, rnd(0.68, 0.88))]);
        if (fn % 2 === 0) {
          TL.b2.push([x - 0.78 * s2, 6.1 * s2, z + 0.65 * s2, s2 * 0.88, s2 * 0.88, s2 * 0.88, ry + 2.35, hc(gh2 - 4, 0.52, rnd(0.64, 0.84))]);
        }
        if (fn % 4 === 0) {
          bushes.push({ x: x + 2.2, z: z - 1.5 });
          TL.bu.push([x + 2.2, 0.9, z - 1.5, 1.28, 1.05, 1.28, rnd(0, 6), hc(rnd(94, 132), 0.5, rnd(0.56, 0.78))]);
        }
      }
    }

    // Scattered interior leafy shade trees throughout the village yards & riverbanks
    for (let i = 0, n = 0; i < 1600 && n < 240; i++) {
      const x = rnd(-H + 34, H - 34);
      const z = rnd(-H + 45, H - 34);
      if (inTropicalRiver(x, z, 8) || nearLake(x, z, 5) || !isFreeGround(x, z, 3.4)) continue;
      n++;
      const s2 = rnd(0.95, 1.52);
      const ry = rnd(0, 6.28);
      colliders.push([x - 0.48, z - 0.48, x + 0.48, z + 0.48, 4.4]);
      TL.t.push([x, 1.65 * s2, z, s2, s2 * 1.08, s2, ry, hc(rnd(24, 34), 0.36, rnd(0.4, 0.56))]);
      treePositions.push([x, 1.65 * s2, z]);
      const gh2 = rnd(94, 132);
      TL.b1.push([x, 4.85 * s2, z, s2 * 1.12, s2, s2 * 1.12, ry, hc(gh2, 0.54, rnd(0.64, 0.84))]);
      TL.b2.push([x + 0.7 * s2, 6.55 * s2, z - 0.4 * s2, s2 * 0.92, s2 * 0.92, s2 * 0.92, ry + 1.2, hc(gh2 + 5, 0.52, rnd(0.7, 0.9))]);
    }

    // Coastal Coconut Palms ringing all golden beaches & river mouth
    for (let i = 0, n = 0; i < 2400 && n < 210; i++) {
      const edgeRing = Math.random() < 0.78;
      const x = edgeRing
        ? (Math.random() < 0.5 ? (Math.random() < 0.5 ? -1 : 1) * rnd(H - 95, H - 18) : rnd(-H + 22, H - 22))
        : tropicalRiverCenterX(rnd(-160, 560)) + (Math.random() < 0.5 ? -1 : 1) * rnd(28, 65);
      const z = edgeRing
        ? (Math.abs(x) > H - 100 ? rnd(-H + 25, H - 25) : (Math.random() < 0.3 ? -1 : 1) * rnd(H - 110, H - 18))
        : rnd(-160, 560);
      if (Math.abs(x) > H - 14 || Math.abs(z) > H - 14) continue;
      if (inTropicalRiver(x, z, 6) || nearLake(x, z, 4) || !isFreeGround(x, z, 3.0)) continue;
      n++;
      const s2 = rnd(0.85, 1.38);
      const ry = rnd(0, 6.28);
      colliders.push([x - 0.4, z - 0.4, x + 0.4, z + 0.4, 4.2]);
      PL.t.push([x, 3.2 * s2, z, s2, s2, s2, ry, hc(rnd(28, 38), 0.32, rnd(0.62, 0.78))]);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * 6.28 + ry;
        PL.f.push([x + Math.cos(a) * 0.28 * s2, 6.35 * s2, z + Math.sin(a) * 0.28 * s2, s2, s2, s2, -a, hc(rnd(96, 126), 0.48, rnd(0.72, 0.92))]);
      }
    }

    // Tropical Banana Trees ("bananeiras") scattered next to village houses & along river trails
    for (let i = 0; i < 65; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      bananaCoords.push([side * rnd(74, 345), rnd(-260, 440)]);
    }
    for (const [bx, bz] of bananaCoords) {
      if (Math.abs(bx) > H - 25 || Math.abs(bz) > H - 25) continue;
      if (inTropicalRiver(bx, bz, 7) || nearLake(bx, bz, 4) || onRoad(bx, bz, 3.5) || pointBlocked(bx, 0.5, bz, 1.6)) continue;
      const sc = rnd(0.85, 1.28);
      const ry = rnd(0, 6.28);
      colliders.push([bx - 0.35, bz - 0.35, bx + 0.35, bz + 0.35, 3.2]);
      // Trunk merged into unified bark layer (-2 draw calls in Vila!); crown uses 1 compound 7-frond instance (7x fewer instances!)
      bananaTrunkTransforms.push([bx, 1.55 * sc, bz, sc * 0.68, sc * 3.1, sc * 0.68, ry, hc(rnd(78, 96), 0.46, rnd(0.52, 0.66))]);
      bananaCrownTransforms.push([bx, 3.05 * sc, bz, sc, sc, sc, ry, hc(rnd(86, 114), 0.54, rnd(0.68, 0.9))]);
    }

    // Coastal & Interior Rocks (with solid colliders so players cannot walk through boulders)
    for (let i = 0; i < 82; i++) {
      const k = rnd(0.7, 2.2);
      const rx = rnd(-H + 26, H - 26);
      const rz = rnd(-H + 26, H - 26);
      if (inTropicalRiver(rx, rz, 4) || onRoad(rx, rz, 5.5) || nearLake(rx, rz, 3) || pointBlocked(rx, 0.5, rz, 2.2)) continue;
      TL.ro.push([rx, 0.38 * k, rz, k * 1.18, k * 0.78, k, rnd(0, 6), 0x818a91]);
      const rgy = groundHeight(rx, rz);
      colliders.push([rx - k * 0.76, rz - k * 0.68, rx + k * 0.76, rz + k * 0.68, rgy + k * 0.94]);
    }

    // Tactical Bushes
    for (let i = 0, n = 0; i < 720 && n < 210; i++) {
      const x = rnd(-H + 26, H - 26);
      const z = rnd(-H + 26, H - 26);
      if (inTropicalRiver(x, z, 6) || !isFreeGround(x, z, 3.6) || nearLake(x, z, 3)) continue;
      n++;
      bushes.push({ x, z });
      for (const o of [[0, 0], [1.1, 0.5], [-0.9, 0.7]]) {
        TL.bu.push([x + o[0], 0.9, z + o[1], 1.15, 0.92, 1.15, rnd(0, 6), hc(rnd(94, 130), 0.48, rnd(0.64, 0.86))]);
      }
    }

    // Flush Ilha Tropical houses, villages & docks into spatial chunks
    flushBucket('roads', roadBucketMat, false);
    flushBucket('brick', brickBucketMat);
    flushBucket('favelaBrick', favelaBucketMat);
    flushBucket('cement', cementBucketMat);
    flushBucket('roof', roofBucketMat);
    flushBucket('iron', ironBucketMat);
    flushBucket('glass', glassBucketMat, false);
    registerInstBoxLayer('detail', detailIronBoxes, instUnitBoxGeo, ironBucketMat, false, 118, 118);
    registerInstBoxLayer('detail', detailGlassBoxes, instUnitBoxGeo, glassBucketMat, false, 118, 118);
    registerInstBoxLayer('detail', detailCementBoxes, instUnitBoxGeo, cementBucketMat, false, 118, 118);
    registerInstBoxLayer('struct', structIronBoxes, instUnitBoxGeo, ironBucketMat, true, 420, 420);
    registerInstBoxLayer('struct', structGlassBoxes, instUnitBoxGeo, glassBucketMat, false, 420, 420);

    // Index colliders before spawning dense tall grass & banana instanced meshes
    buildSpatialIndex();

    // Tropical shrubs, ferns, and wildflowers (3D grass blades handled by dynamic UE5 grass field)
    for (let i = 0, n = 0; i < 7600 && n < 2600; i++) {
      const x = rnd(-H + 20, H - 20);
      const z = rnd(-H + 20, H - 20);
      if (inTropicalRiver(x, z, 5) || onRoad(x, z) || nearLake(x, z, 2) || pointBlocked(x, 0.5, z, 0.5)) continue;
      n++;
      const sk = rnd(0.95, 1.85);
      SHRUB.push([x + rnd(-0.65, 0.65), 0, z + rnd(-0.65, 0.65), sk, sk * rnd(0.92, 1.44), sk, rnd(0, 6.28), hc(rnd(70, 104), rnd(0.28, 0.44), rnd(0.42, 0.66))]);
      if (n % 6 === 0) FN.push([x, 0.14, z, rnd(0.85, 1.6), 0.54, rnd(0.85, 1.6), rnd(0, 6), hc(rnd(78, 108), 0.36, rnd(0.22, 0.34))]);
      if (n % 10 === 0) {
        const k = rnd(0.88, 1.72);
        FW.push([x + 0.3, 0.42 * k, z, k * 0.82, k * 0.82, k * 0.82, 0, [0xe8dc96, 0xd9a87a, 0xe8e2d5, 0xd4c898][n % 4]]);
      }
    }
  } else if (isNovoRecomeco) {
    // =========================================================================
    // NOVO RECOMEÇO — COMPLETE ADVANCED 3D BATTLE ROYALE ISLAND
    // 1. Cidade Central (Colorful Enterable Houses + Plaza + Doors)
    // 2. Delegacia Central + Dual Circular Helipontos (Spawn real Apaches!)
    // 3. Favela do Morro Oeste (32+ Terraced Hillside Shacks + Interactive Doors + Escadarias)
    // 4. Morro Norte (Fazendas, Red Barns, Silos & Elevated Farmhouses)
    // 5. Porto Sul & Cais dos Contêineres + Praia Dourada + Mirantes
    // =========================================================================

    // Reusable interactive hinged double-door helper for custom landmark buildings
    const addLandmarkDoubleDoor = (dx: number, doorFloorY: number, dz: number) => {
      const pivotLeft = new THREE.Group();
      pivotLeft.position.set(dx - 1.5, doorFloorY, dz);
      const leafLeft = new THREE.Mesh(doorLeftMergedGeo, doorMergedMat);
      leafLeft.castShadow = false;
      leafLeft.receiveShadow = true;
      leafLeft.matrixAutoUpdate = false;
      leafLeft.updateMatrix();
      pivotLeft.add(leafLeft);
      pivotLeft.matrixAutoUpdate = false;
      pivotLeft.updateMatrix();
      doorsGroup.add(pivotLeft);

      const pivotRight = new THREE.Group();
      pivotRight.position.set(dx + 1.5, doorFloorY, dz);
      const leafRight = new THREE.Mesh(doorRightMergedGeo, doorMergedMat);
      leafRight.castShadow = false;
      leafRight.receiveShadow = true;
      leafRight.matrixAutoUpdate = false;
      leafRight.updateMatrix();
      pivotRight.add(leafRight);
      pivotRight.matrixAutoUpdate = false;
      pivotRight.updateMatrix();
      doorsGroup.add(pivotRight);

      const doorCol: ColliderBox = [dx - 1.58, dz - 0.32, dx + 1.58, dz + 0.32, doorFloorY + 2.85];
      doorCol.minY = doorFloorY;
      doorCol.disabled = false;
      colliders.push(doorCol);
      doors.push({
        id: doorIdSeq++,
        pivot: pivotLeft,
        pivotRight,
        x: dx,
        y: doorFloorY,
        z: dz,
        open: false,
        anim: 0,
        collider: doorCol,
      });
    };

    // Helper: Circular Concrete Helipad with Blue/Yellow Ring, Giant "H" & Beacon Lights
    const buildCircularHelipad = (hx: number, hz: number, hy = 0.24, ringHex = 0x38bdf8) => {
      const padBase = new THREE.CylinderGeometry(9.2, 9.8, 0.24, 24);
      pushGeom('cement', padBase, hx, hy, hz, 0x525c68);
      const padRing = new THREE.CylinderGeometry(8.0, 8.0, 0.14, 24);
      pushGeom('roads', padRing, hx, hy + 0.10, hz, ringHex);
      const padInner = new THREE.CylinderGeometry(7.2, 7.2, 0.12, 24);
      pushGeom('roads', padInner, hx, hy + 0.16, hz, 0x374151);
      // Giant high-contrast "H" markings
      addBox('roads', 0.85, 0.08, 6.2, hx - 2.1, hy + 0.25, hz, 0xfacc15);
      addBox('roads', 0.85, 0.08, 6.2, hx + 2.1, hy + 0.25, hz, 0xfacc15);
      addBox('roads', 4.2, 0.08, 0.9, hx, hy + 0.25, hz, 0xfacc15);
      // Corner tactical beacon bollards
      for (const sx of [-8.2, 8.2]) {
        for (const sz of [-8.2, 8.2]) {
          addBox('iron', 0.38, 0.45, 0.38, hx + sx, hy + 0.28, hz + sz, 0x38bdf8);
        }
      }
      roofs.push({ x1: hx - 9.2, z1: hz - 9.2, x2: hx + 9.2, z2: hz + 9.2, topY: hy + 0.24, minY: hy - 0.5 });
    };

    // -------------------------------------------------------------------------
    // 1. DELEGACIA CENTRAL & HELIPONTO (Sul-Leste da Cidade: x=222, z=148)
    // -------------------------------------------------------------------------
    {
      const dx = 222;
      const dz = 148;
      const w = 28;
      const d = 18;
      const h = 9.2;
      const x1 = dx - w * 0.5;
      const x2 = dx + w * 0.5;
      const z1 = dz - d * 0.5;
      const z2 = dz + d * 0.5;
      const policeSlate = 0x2c3e50;
      const policeBlue = 0x3498db;
      const trimLight = 0xe2e8f0;
      const ironDark = 0x1e293b;

      // Full paved Police HQ & Helipad apron
      addBox('cement', 98, 0.24, 76, 238, 0.12, 148, 0x94a3b8, 4.5);
      // Yellow tactical safety stripe bordering helipad zone
      addBox('roads', 0.65, 0.06, 68, 245, 0.27, 148, 0xfacc15);

      // Perimeter security Jersey barriers with front vehicle entry gap
      wlBucket('cement', 190, 110, 286, 111.2, 1.35, 0x64748b);
      wlBucket('cement', 190, 185, 286, 186.2, 1.35, 0x64748b);
      wlBucket('cement', 285, 110, 286.2, 186, 1.35, 0x64748b);
      wlBucket('cement', 190, 110, 191.2, 134, 1.35, 0x64748b);
      wlBucket('cement', 190, 162, 191.2, 186, 1.35, 0x64748b);

      // Main Enterable Delegacia Building (hollow walls + wide double door on front z2)
      addBox('cement', w, 0.28, d, dx, 0.24, dz, 0xcbd5e1);
      wlBucket('cement', x1, z1, x2, z1 + 0.6, h, policeSlate); // Rear wall
      wlBucket('cement', x1, z1, x1 + 0.6, z2, h, policeSlate); // West wall
      wlBucket('cement', x2 - 0.6, z1, x2, z2, h, policeSlate); // East wall
      // Front wall split around wide 3.1m double doorway
      wlBucket('cement', x1, z2 - 0.6, dx - 1.55, z2, h, policeSlate);
      wlBucket('cement', dx + 1.55, z2 - 0.6, x2, z2, h, policeSlate);
      addBox('cement', 3.4, h - 2.85, 0.62, dx, 2.85 + (h - 2.85) * 0.5, z2 - 0.3, policeSlate);

      // Signature Vibrant Blue Police Stripe wrapping all 4 facades (user blueprint signature!)
      addBox('iron', w + 0.45, 1.35, d + 0.45, dx, 4.9, dz, policeBlue);
      addBox('iron', w + 0.5, 0.42, d + 0.5, dx, h + 0.25, dz, policeBlue);
      // White tactical trim cornice
      addBox('cement', w + 1.0, 0.48, d + 1.0, dx, h + 0.62, dz, trimLight);

      // Bulletproof blue-tinted windows on upper & lower floors
      addBox('glass', 8.2, 2.0, 0.2, dx - 7.8, 2.4, z2 + 0.05, 0x7dd3fc);
      addBox('glass', 8.2, 2.0, 0.2, dx + 7.8, 2.4, z2 + 0.05, 0x7dd3fc);
      addBox('glass', 20.0, 1.9, 0.2, dx, 7.2, z2 + 0.05, 0x93c5fd);
      addBox('glass', 20.0, 1.9, 0.2, dx, 7.2, z1 - 0.05, 0x93c5fd);

      // Front entrance canopy + siren beacons (red & blue!)
      addBox('cement', 8.6, 0.34, 4.0, dx, 3.65, z2 + 2.0, 0x334155);
      addBox('iron', 0.28, 3.5, 0.28, dx - 3.9, 1.8, z2 + 3.7, ironDark);
      addBox('iron', 0.28, 3.5, 0.28, dx + 3.9, 1.8, z2 + 3.7, ironDark);
      addBox('iron', 1.6, 0.42, 0.42, dx - 1.2, 4.02, z2 + 3.85, 0x2563eb);
      addBox('iron', 1.6, 0.42, 0.42, dx + 1.2, 4.02, z2 + 3.85, 0xdc2626);

      // Interactive Double Door into Delegacia Central!
      addLandmarkDoubleDoor(dx, 0.36, z2 - 0.25);

      // Interior Police Reception Desk, Command Monitors & Iron Detention Cells
      addBox('cement', 6.4, 1.05, 1.1, dx - 5.5, 0.88, dz + 2.2, 0x475569);
      colliders.push([dx - 8.7, dz + 1.6, dx - 2.3, dz + 2.8, 1.5]);
      addBox('iron', 3.4, 1.1, 0.14, dx - 5.5, 1.95, dz + 2.2, 0x0f172a);
      addBox('glass', 3.2, 0.95, 0.06, dx - 5.5, 1.95, dz + 2.3, 0x38bdf8);
      // Iron Jail Cell bars on rear-east corner
      for (let bx = dx + 4.0; bx <= dx + 12.2; bx += 0.9) {
        addBox('iron', 0.12, 3.8, 0.12, bx, 2.25, dz - 2.4, ironDark);
      }
      addBox('iron', 8.8, 0.22, 0.22, dx + 8.1, 4.1, dz - 2.4, ironDark);
      colliders.push([dx + 3.8, dz - 2.6, dx + 12.5, dz - 2.2, 4.2]);

      // Flat sniper rooftop + parapet cover + comm antenna + exterior staircase
      addBox('cement', w + 0.6, 0.95, 0.35, dx, h + 1.28, z1 - 0.2, 0x475569);
      addBox('cement', w + 0.6, 0.95, 0.35, dx, h + 1.28, z2 + 0.2, 0x475569);
      addBox('iron', 0.35, 7.2, 0.35, dx - 9.5, h + 4.2, dz - 5.0, ironDark);
      addBox('iron', 2.4, 0.22, 2.4, dx - 9.5, h + 7.4, dz - 5.0, policeBlue);
      addStaircase(x1 - 1.1, 0.24, dz - 4.5, 'z', 1, 1.55, 4.6, 6.8, 12, 'iron', 0x475569, policeBlue);
      addStaircase(x1 - 1.1, 4.84, dz + 2.6, 'z', -1, 1.55, h + 0.86 - 4.84, 6.8, 12, 'iron', 0x475569, policeBlue);

      roofs.push({ x1: x1 - 0.5, z1: z1 - 0.5, x2: x2 + 0.5, z2: z2 + 0.5, topY: h + 0.86, minY: h - 0.8 });
      shelters.push({ x1, z1, x2, z2, roofY: h + 0.86, baseY: 0.24 });
      houses.push([x1, z1, x2, z2, 2]);
      indoorLootSpots.push([dx, 0.45, dz + 0.5], [dx + 7.5, 0.45, dz + 3.5], [dx - 7.5, 0.45, dz - 4.5]);
      lajeLootSpots.push([dx, h + 0.96, dz], [dx + 6.5, h + 0.96, dz - 2.5]);

      // Dual Circular Helipontos right beside Delegacia Central (real Apache Helicopters spawn here!)
      buildCircularHelipad(264, 130, 0.28, 0x3498db);
      buildCircularHelipad(264, 166, 0.28, 0x3498db);
    }

    // -------------------------------------------------------------------------
    // 2. CIDADE CENTRAL & VILA LESTE (Colorful Enterable Houses w/ Doors & Furniture)
    // -------------------------------------------------------------------------
    // Praça Novo Recomeço Monument inside central roundabout (35, -15)
    addBox('cement', 7.2, 0.45, 7.2, 35, 0.35, -15, 0xcbd5e1);
    const monCyl = new THREE.CylinderGeometry(1.1, 1.6, 5.4, 12);
    pushGeom('cement', monCyl, 35, 3.1, -15, 0xe2e8f0);
    const monTop = new THREE.OctahedronGeometry(1.35, 0);
    pushGeom('iron', monTop, 35, 6.8, -15, 0x38bdf8);
    colliders.push([33.4, -16.6, 36.6, -13.4, 7.5]);

    const cityPalette = [0xf2dfc4, 0xd8c3a5, 0xa8dadc, 0xe9c46a, 0xe4b8a8, 0xc5d6b0, 0xb8c4d6, 0xe0c9a6];
    const cityHouseCoords: [number, number, boolean][] = [
      // Quadrante Noroeste da Cidade Central
      [-76, -112, true], [-32, -112, true], [-76, -60, false], [-30, -58, true],
      [-78, 32, true], [-32, 34, false], [-78, 82, true], [-32, 82, true],
      // Quadrante Nordeste da Cidade Central
      [82, -112, true], [132, -112, true], [82, -60, true], [134, -58, false],
      [84, 34, true], [132, 36, true], [82, 82, false], [130, 82, true],
      // Zona Sul da Cidade (entre Av. Delegacia e Av. Porto)
      [-76, 162, true], [-28, 162, false], [-76, 206, true],
      [82, 162, true], [132, 164, true], [84, 206, false], [134, 206, true],
      // Vila Leste (entre Av. Delegacia Leste e Av. Costeira Leste)
      [232, -110, true], [288, -108, false], [232, -56, true], [290, -56, true],
      [232, 34, true], [292, 34, false], [292, 84, true],
      [392, -98, true], [392, -38, false], [392, 34, true], [392, 112, true], [392, 190, false],
      // Bairro Norte (ao longo da Av. Perimetral Norte)
      [-68, -196, true], [122, -196, true], [242, -196, false],
      // Praia Dourada Sul & Leste (Casas Costeiras)
      [-215, 515, false], [-255, 535, true], [-175, 540, false],
      [485, 190, true], [515, 240, false], [470, 275, true],
    ];
    cityHouseCoords.forEach(([hx, hz, two], i) => {
      buildHouse(hx, hz, cityPalette[i % cityPalette.length], 0, !two, two);
    });

    // -------------------------------------------------------------------------
    // 3. FAVELA DO MORRO OESTE (Real 3D Hillside Terraced Shacks w/ Interactive Doors!)
    //    Centered on Morro Oeste (-295, 25), rising up to +24m overlooking Cidade Central!
    // -------------------------------------------------------------------------
    {
      const favelaColors = [0xe76f51, 0xf4a261, 0xe9c46a, 0x2a9d8f, 0x8fb8de, 0xd4a373, 0xc77dff, 0xe2e8f0];
      const shackCoords: [number, number, boolean][] = [
        // Topo do Morro (Platô +24m — Mirante da Favela)
        [-312, 8, true], [-282, 6, true], [-316, 36, true], [-280, 40, false], [-298, -18, true], [-298, 60, true],
        // Encosta Leste (descendo de frente para a Cidade Central — combate vertical intenso!)
        [-248, -22, true], [-246, 10, true], [-248, 42, false], [-246, 74, true],
        [-216, -42, false], [-212, -8, true], [-214, 28, true], [-212, 64, false], [-216, 98, true],
        [-182, -26, true], [-180, 12, false], [-182, 48, true], [-180, 84, true],
        // Encosta Norte & Sul do Morro
        [-272, -58, true], [-318, -56, false], [-268, 96, true], [-316, 94, false],
        [-348, -24, true], [-352, 16, false], [-348, 56, true],
        // Pé do Morro (Becos próximos à Av. Base do Morro)
        [-152, -46, false], [-152, -4, true], [-152, 42, true], [-152, 88, false],
      ];

      shackCoords.forEach(([sx, sz, twoStory], idx) => {
        const yGround = groundHeight(sx, sz);
        const w = twoStory ? 7.2 : 6.2;
        const d = twoStory ? 6.8 : 6.0;
        const h1 = 3.25;
        const h2 = twoStory ? 3.05 : 0;
        const hTot = h1 + h2;
        const x1 = sx - w * 0.5;
        const x2 = sx + w * 0.5;
        const z1 = sz - d * 0.5;
        const z2 = sz + d * 0.5;
        const wt = 0.34;
        const rawBrick = idx % 3 === 0;
        const bucket: BucketKey = rawBrick ? 'favelaBrick' : 'cement';
        const tint = rawBrick ? 0xffffff : favelaColors[idx % favelaColors.length];

        // Deep concrete retaining foundation plinth so zero corners float on the hillside slope!
        const minCornerY = Math.min(
          groundHeight(x1, z1),
          groundHeight(x2, z1),
          groundHeight(x1, z2),
          groundHeight(x2, z2),
        );
        const plinthTop = Math.max(yGround, minCornerY + 0.15);
        const plinthH = Math.max(0.6, plinthTop - (minCornerY - 2.6));
        addBox('cement', w + 0.5, plinthH, d + 0.5, sx, plinthTop - plinthH * 0.5, sz, 0x8b929c);
        roofs.push({ x1: x1 - 0.3, z1: z1 - 0.3, x2: x2 + 0.3, z2: z2 + 0.3, topY: plinthTop + 0.12, minY: plinthTop - 1.2 });

        // Hollow enterable 1st floor walls + real interactive hinged front door
        wlSeg(bucket, x1, z1, x2, z1 + wt, h1, tint, plinthTop);
        wlSeg(bucket, x1, z1, x1 + wt, z2, h1, tint, plinthTop);
        wlSeg(bucket, x2 - wt, z1, x2, z2, h1, tint, plinthTop);
        wlSeg(bucket, x1, z2 - wt, sx - 1.5, z2, h1, tint, plinthTop);
        wlSeg(bucket, sx + 1.5, z2 - wt, x2, z2, h1, tint, plinthTop);
        addBox(bucket, 3.1, h1 - 2.75, wt, sx, plinthTop + 2.75 + (h1 - 2.75) * 0.5, z2 - wt * 0.5, tint);
        // Real interactive hinged door (press E / tap Abrir!)
        addLandmarkDoubleDoor(sx, plinthTop, z2 - 0.22);

        // Front window with iron frame
        addBox('glass', 1.2, 0.95, 0.08, sx + w * 0.28, plinthTop + 1.85, z2 + 0.04, 0x7dd3fc);
        addBox('iron', 1.28, 0.07, 0.12, sx + w * 0.28, plinthTop + 2.34, z2 + 0.05, 0x1e293b);

        // Concrete slab + climbable exterior stair
        addBox('cement', w + 0.5, 0.24, d + 0.5, sx, plinthTop + h1 + 0.12, sz, 0xb9bec4);
        let lajeTopY = plinthTop + h1 + 0.24;
        addStaircase(x1 - 0.78, plinthTop, sz - d * 0.34, 'z', 1, 1.15, h1 + 0.24, d * 0.72, 9, 'cement', 0xbec3c8, 0x22272d);

        if (twoStory) {
          const y2 = plinthTop + h1 + 0.24;
          const upperBucket: BucketKey = idx % 2 === 0 ? 'favelaBrick' : 'cement';
          const upperTint = upperBucket === 'favelaBrick' ? 0xffffff : favelaColors[(idx + 3) % favelaColors.length];
          roofs.push({ x1: x1 - 0.3, z1: z1 - 0.3, x2: x2 + 0.3, z2: z2 + 0.3, topY: y2, minY: y2 - 1.0 });
          wlSeg(upperBucket, x1 + 0.1, z1 + 0.1, x2 - 0.1, z1 + 0.1 + wt, h2, upperTint, y2);
          wlSeg(upperBucket, x1 + 0.1, z1 + 0.1, x1 + 0.1 + wt, z2 - 0.1, h2, upperTint, y2);
          wlSeg(upperBucket, x2 - 0.1 - wt, z1 + 0.1, x2 - 0.1, z2 - 0.1, h2, upperTint, y2);
          wlSeg(upperBucket, x1 + 0.1, z2 - 0.1 - wt, sx - 0.95, z2 - 0.1, h2, upperTint, y2);
          wlSeg(upperBucket, sx + 0.95, z2 - 0.1 - wt, x2 - 0.1, z2 - 0.1, h2, upperTint, y2);
          addStaircase(x2 + 0.78, y2, sz + d * 0.32, 'z', -1, 1.15, h2 + 0.24, d * 0.7, 9, 'cement', 0xbec3c8, 0x22272d);
          addBox('cement', w + 0.6, 0.24, d + 0.6, sx, y2 + h2 + 0.12, sz, 0xb9bec4);
          lajeTopY = y2 + h2 + 0.24;
          // Corrugated metal canopy on top laje
          addBox('iron', w * 0.7, 0.08, d * 0.6, sx, lajeTopY + 2.2, sz, 0x5c646e);
          indoorLootSpots.push([sx, y2 + 0.12, sz]);
        }

        // Low mureta parapet + iconic blue caixa d'água
        addBox('cement', w + 0.45, 0.5, 0.22, sx, lajeTopY + 0.25, z1 - 0.15, 0xb9bec4);
        addBox('cement', w + 0.45, 0.5, 0.22, sx, lajeTopY + 0.25, z2 + 0.15, 0xb9bec4);
        if (idx % 2 === 0) {
          addBox('glass', 1.15, 1.05, 1.15, sx + w * 0.22, lajeTopY + 0.62, sz - d * 0.2, 0x1976d2);
        }

        roofs.push({ x1: x1 - 0.35, z1: z1 - 0.35, x2: x2 + 0.35, z2: z2 + 0.35, topY: lajeTopY, minY: lajeTopY - 1.1 });
        shelters.push({ x1, z1, x2, z2, roofY: lajeTopY, baseY: plinthTop });
        houses.push([x1, z1, x2, z2]);
        indoorLootSpots.push([sx, plinthTop + 0.2, sz]);
        lajeLootSpots.push([sx - 0.6, lajeTopY + 0.1, sz + 0.4]);
        // Keep vertical reference
        void hTot;
      });
    }

    // -------------------------------------------------------------------------
    // 4. MORRO NORTE — FAZENDAS & TERRAS ALTAS (x=35, z=-355, +16m elevated plateau)
    // -------------------------------------------------------------------------
    {
      const fzY = groundHeight(35, -355);
      // 3 Rural Farmhouses on the elevated northern plateau (with doors & furniture!)
      buildHouse(-6, -342, 0xe8d5b7, fzY, true, false);
      buildHouse(76, -342, 0xd8c3a5, fzY, false, true);
      buildHouse(35, -395, 0xc5d6b0, fzY, true, false);

      // Iconic Red Agricultural Barn (Celeiro Vermelho) — enterable + hay-bale tactical cover
      const buildFarmBarn = (bx: number, bz: number) => {
        const by = groundHeight(bx, bz);
        const bw = 18;
        const bd = 12;
        const bh = 6.4;
        addBox('cement', bw + 1.2, 1.2, bd + 1.2, bx, by - 0.5, bz, 0x8b929c);
        wlBucket('brick', bx - bw / 2, bz - bd / 2, bx + bw / 2, bz - bd / 2 + 0.5, bh, 0xb91c1c, by);
        wlBucket('brick', bx - bw / 2, bz - bd / 2, bx - bw / 2 + 0.5, bz + bd / 2, bh, 0xb91c1c, by);
        wlBucket('brick', bx + bw / 2 - 0.5, bz - bd / 2, bx + bw / 2, bz + bd / 2, bh, 0xb91c1c, by);
        wlBucket('brick', bx - bw / 2, bz + bd / 2 - 0.5, bx - 2.4, bz + bd / 2, bh, 0xb91c1c, by);
        wlBucket('brick', bx + 2.4, bz + bd / 2 - 0.5, bx + bw / 2, bz + bd / 2, bh, 0xb91c1c, by);
        // White barn X-trim & corrugated roof
        addBox('cement', bw + 0.3, 0.35, bd + 0.3, bx, by + bh + 0.15, bz, 0xf8fafc);
        addBox('iron', bw + 1.4, 0.45, bd + 1.4, bx, by + bh + 0.52, bz, 0x334155);
        // Golden hay bales inside & outside for sniper cover
        for (const [hxOff, hzOff] of [[-5.5, -2.5], [5.5, -2.2], [-11.5, 2.5], [11.2, 3.2]]) {
          addBox('cement', 2.2, 1.35, 1.6, bx + hxOff, by + 0.68, bz + hzOff, 0xd9a84e);
          colliders.push([bx + hxOff - 1.15, bz + hzOff - 0.85, bx + hxOff + 1.15, bz + hzOff + 0.85, by + 1.4]);
        }
        addStaircase(bx + bw / 2 + 0.85, by, bz - 3.0, 'z', 1, 1.2, bh + 0.72, 6.4, 12, 'iron', 0x475569, 0x1e293b);
        roofs.push({ x1: bx - bw / 2 - 0.5, z1: bz - bd / 2 - 0.5, x2: bx + bw / 2 + 0.5, z2: bz + bd / 2 + 0.5, topY: by + bh + 0.75, minY: by + bh - 0.8 });
        shelters.push({ x1: bx - bw / 2, z1: bz - bd / 2, x2: bx + bw / 2, z2: bz + bd / 2, roofY: by + bh + 0.75, baseY: by });
        houses.push([bx - bw / 2, bz - bd / 2, bx + bw / 2, bz + bd / 2]);
        indoorLootSpots.push([bx, by + 0.25, bz], [bx - 4, by + 0.25, bz + 2]);
        lajeLootSpots.push([bx, by + bh + 0.85, bz]);
      };
      buildFarmBarn(35, -330);
      buildFarmBarn(-18, -385);

      // 2 Metallic Cylindrical Grain Silos beside the Main Barn
      for (const [sx, sz] of [[52, -326], [59, -326]] as [number, number][]) {
        const sy = groundHeight(sx, sz);
        const siloBody = new THREE.CylinderGeometry(3.1, 3.2, 11.5, 16);
        pushGeom('iron', siloBody, sx, sy + 5.75, sz, 0xcbd5e1);
        const siloCap = new THREE.ConeGeometry(3.3, 2.6, 16);
        pushGeom('iron', siloCap, sx, sy + 12.8, sz, 0x94a3b8);
        colliders.push([sx - 3.2, sz - 3.2, sx + 3.2, sz + 3.2, sy + 14.0]);
      }

      // Wooden Ranch Fence framing the northern hilltop overlook
      for (let fx = -48; fx <= 116; fx += 8) {
        const fy = groundHeight(fx, -306);
        addBox('cement', 0.22, 1.35, 0.22, fx, fy + 0.68, -306, 0x8b5a2b);
        if (fx < 116) {
          addBox('cement', 8.0, 0.14, 0.12, fx + 4, fy + 1.05, -306, 0x9c6b3b);
          addBox('cement', 8.0, 0.14, 0.12, fx + 4, fy + 0.55, -306, 0x9c6b3b);
        }
      }
    }

    // -------------------------------------------------------------------------
    // 5. PORTO SUL & CAIS DOS CONTÊINERES (x=35, z=425)
    // -------------------------------------------------------------------------
    {
      // Concrete port dock apron
      addBox('cement', 225, 0.28, 128, 25, 0.14, 445, 0x9ca3af, 5.0);
      // Coastal Heliponto at East end of Porto Sul (matches airBase.helipads[2])
      buildCircularHelipad(125, 425, 0.30, 0xfacc15);

      // 2 Enterable Steel Port Warehouses (Galpões Portuários)
      buildWarehouse(58, 398, 26, 15, 7.6, 0x1e3a5f, 0xdbeafe);
      buildWarehouse(-18, 398, 24, 15, 7.6, 0x334155, 0xe2e8f0);

      // Colorful Tactical Shipping Containers in CQB alleys (walkable roofs + loot!)
      const containerSpecs: [number, number, number, number, number][] = [
        [-68, 430, 9.6, 3.2, 0x1d4ed8],
        [-68, 446, 9.6, 3.2, 0xb91c1c],
        [-68, 462, 9.6, 3.2, 0xd97706],
        [-48, 434, 3.2, 9.6, 0x047857],
        [-48, 456, 3.2, 9.6, 0x334155],
        [-22, 442, 9.6, 3.2, 0xb91c1c],
        [-22, 460, 9.6, 3.2, 0x1d4ed8],
        [14, 446, 9.6, 3.2, 0xd97706],
        [14, 462, 9.6, 3.2, 0x0f766e],
        [46, 446, 9.6, 3.2, 0x1e40af],
        [78, 446, 3.2, 9.6, 0x991b1b],
        [94, 462, 9.6, 3.2, 0x475569],
      ];
      for (const [cx, cz, cw, cd, col] of containerSpecs) {
        const ch = 3.1;
        addBox('iron', cw, ch, cd, cx, 0.28 + ch * 0.5, cz, col);
        colliders.push([cx - cw * 0.5, cz - cd * 0.5, cx + cw * 0.5, cz + cd * 0.5, 0.28 + ch]);
        roofs.push({ x1: cx - cw * 0.5, z1: cz - cd * 0.5, x2: cx + cw * 0.5, z2: cz + cd * 0.5, topY: 0.28 + ch, minY: 2.0 });
        lajeLootSpots.push([cx, 0.28 + ch + 0.1, cz]);
      }
      // Climbable ramp up onto the central container block
      addStaircase(-22, 0.28, 436, 'z', 1, 2.2, 3.1, 4.4, 8, 'iron', 0x475569, 0xfacc15);

      // Towering Yellow Industrial Port Crane (Guindaste)
      const crX = 28;
      const crZ = 486;
      for (const ox of [-5.2, 5.2]) {
        for (const oz of [-3.2, 3.2]) {
          addBox('iron', 0.85, 19.0, 0.85, crX + ox, 9.5, crZ + oz, 0xeab308);
          colliders.push([crX + ox - 0.55, crZ + oz - 0.55, crX + ox + 0.55, crZ + oz + 0.55, 19.0]);
        }
      }
      addBox('iron', 12.0, 1.4, 8.0, crX, 18.8, crZ, 0xca8a04);
      addBox('iron', 2.4, 1.6, 32.0, crX, 20.6, crZ + 8.0, 0xfacc15);

      // Southern Dock Pier jutting out toward the ocean
      addBox('cement', 16, 0.55, 72, 28, 0.45, 544, 0x9c7b52, 3.2);
      roofs.push({ x1: 20, z1: 508, x2: 36, z2: 580, topY: 0.72, minY: -0.2 });
      for (let pz = 514; pz <= 576; pz += 10) {
        addBox('iron', 0.48, 2.2, 0.48, 21.2, -0.4, pz, 0x4b3621);
        addBox('iron', 0.48, 2.2, 0.48, 34.8, -0.4, pz, 0x4b3621);
      }
      indoorLootSpots.push([28, 0.82, 548], [28, 0.82, 572]);
    }

    // 6. Giant Scenic Mirante Towers on Outer Ridges
    buildGiantHillTowers();

    // 7. Dense Broadleaf Forests & Pine Groves around Morro Norte, Bosque Noroeste & Outer Island
    const novoForestZones: [number, number, number, number][] = [
      [-455, -215, 155, 165], // Bosque Noroeste
      [-175, -355, 140, 115], // Mata Oeste do Morro Norte
      [255, -355, 155, 135],  // Mata Nordeste
      [485, -55, 135, 115],   // Mata Costeira Leste
      [-465, 195, 135, 110],  // Mata Sudoeste (atrás da Favela)
      [355, 395, 135, 110],   // Mata Sudeste
    ];
    for (const [fcx, fcz, fRad, targetCount] of novoForestZones) {
      for (let i = 0, fn = 0; i < targetCount * 6 && fn < targetCount; i++) {
        const ang = rnd(0, Math.PI * 2);
        const rad = Math.sqrt(Math.random()) * fRad;
        const x = fcx + Math.cos(ang) * rad;
        const z = fcz + Math.sin(ang) * rad;
        if (Math.abs(x) > H - 24 || Math.abs(z) > H - 24) continue;
        if (nearLake(x, z, 5) || !isFreeGround(x, z, 3.2)) continue;
        const gy = groundHeight(x, z);
        fn++;
        const s2 = rnd(1.0, 1.7);
        const ry = rnd(0, 6.28);
        colliders.push([x - 0.5, z - 0.5, x + 0.5, z + 0.5, gy + 4.5]);
        TL.t.push([x, 1.65 * s2, z, s2, s2 * 1.1, s2, ry, hc(rnd(24, 34), 0.38, rnd(0.38, 0.54))]);
        treePositions.push([x, gy + 1.65 * s2, z]);
        const gh2 = rnd(96, 134);
        TL.b1.push([x, 4.8 * s2, z, s2 * 1.15, s2, s2 * 1.15, ry, hc(gh2, 0.54, rnd(0.62, 0.82))]);
        TL.b2.push([x + 0.8 * s2, 6.6 * s2, z - 0.4 * s2, s2 * 0.94, s2 * 0.92, s2 * 0.94, ry + 1.2, hc(gh2 + 5, 0.52, rnd(0.68, 0.88))]);
        if (fn % 4 === 0) {
          bushes.push({ x: x + 2.1, z: z - 1.4 });
          TL.bu.push([x + 2.1, 0.88, z - 1.4, 1.25, 1.0, 1.25, rnd(0, 6), hc(rnd(94, 132), 0.48, rnd(0.56, 0.78))]);
        }
      }
    }

    // Scattered Urban Shade Trees & Hillside Trees
    for (let i = 0, n = 0; i < 1400 && n < 200; i++) {
      const x = rnd(-H + 34, H - 34);
      const z = rnd(-H + 34, H - 34);
      if (nearLake(x, z, 5) || !isFreeGround(x, z, 3.6)) continue;
      const gy = groundHeight(x, z);
      n++;
      const s2 = rnd(0.95, 1.48);
      const ry = rnd(0, 6.28);
      colliders.push([x - 0.46, z - 0.46, x + 0.46, z + 0.46, gy + 4.3]);
      TL.t.push([x, 1.65 * s2, z, s2, s2 * 1.06, s2, ry, hc(rnd(24, 34), 0.36, rnd(0.4, 0.56))]);
      treePositions.push([x, gy + 1.65 * s2, z]);
      const gh2 = rnd(94, 130);
      TL.b1.push([x, 4.8 * s2, z, s2 * 1.1, s2, s2 * 1.1, ry, hc(gh2, 0.52, rnd(0.64, 0.84))]);
      TL.b2.push([x + 0.65 * s2, 6.45 * s2, z - 0.38 * s2, s2 * 0.9, s2 * 0.9, s2 * 0.9, ry + 1.2, hc(gh2 + 4, 0.5, rnd(0.7, 0.88))]);
    }

    // Coastal Coconut Palms ringing all golden beaches of Novo Recomeço
    for (let i = 0, n = 0; i < 2200 && n < 195; i++) {
      const x = Math.random() < 0.5 ? (Math.random() < 0.5 ? -1 : 1) * rnd(H - 96, H - 18) : rnd(-H + 22, H - 22);
      const z = Math.abs(x) > H - 102 ? rnd(-H + 24, H - 24) : (Math.random() < 0.5 ? -1 : 1) * rnd(H - 102, H - 18);
      if (Math.abs(x) > H - 14 || Math.abs(z) > H - 14) continue;
      if (nearLake(x, z, 4) || !isFreeGround(x, z, 3.0)) continue;
      const gy = groundHeight(x, z);
      n++;
      const s2 = rnd(0.85, 1.36);
      const ry = rnd(0, 6.28);
      colliders.push([x - 0.4, z - 0.4, x + 0.4, z + 0.4, gy + 4.2]);
      PL.t.push([x, 3.2 * s2, z, s2, s2, s2, ry, hc(rnd(28, 38), 0.32, rnd(0.62, 0.78))]);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * 6.28 + ry;
        PL.f.push([x + Math.cos(a) * 0.28 * s2, 6.35 * s2, z + Math.sin(a) * 0.28 * s2, s2, s2, s2, -a, hc(rnd(96, 126), 0.48, rnd(0.72, 0.92))]);
      }
    }

    // Coastal & Hillside Rocks (with solid colliders)
    for (let i = 0; i < 88; i++) {
      const k = rnd(0.75, 2.3);
      const rx = rnd(-H + 26, H - 26);
      const rz = rnd(-H + 26, H - 26);
      if (onRoad(rx, rz, 5.5) || nearLake(rx, rz, 3) || pointBlocked(rx, 0.5, rz, 2.2)) continue;
      TL.ro.push([rx, 0.38 * k, rz, k * 1.18, k * 0.78, k, rnd(0, 6), 0x818a91]);
      const rgy = groundHeight(rx, rz);
      colliders.push([rx - k * 0.76, rz - k * 0.68, rx + k * 0.76, rz + k * 0.68, rgy + k * 0.95]);
    }

    // Tactical Bushes
    for (let i = 0, n = 0; i < 720 && n < 200; i++) {
      const x = rnd(-H + 26, H - 26);
      const z = rnd(-H + 26, H - 26);
      if (!isFreeGround(x, z, 3.6) || nearLake(x, z, 3)) continue;
      n++;
      bushes.push({ x, z });
      for (const o of [[0, 0], [1.1, 0.5], [-0.9, 0.7]]) {
        TL.bu.push([x + o[0], 0.9, z + o[1], 1.15, 0.92, 1.15, rnd(0, 6), hc(rnd(94, 130), 0.48, rnd(0.64, 0.86))]);
      }
    }

    // Flush Novo Recomeço city, delegacia, favela, fazendas & porto into spatial chunks
    flushBucket('roads', roadBucketMat, false);
    flushBucket('brick', brickBucketMat);
    flushBucket('favelaBrick', favelaBucketMat);
    flushBucket('cement', cementBucketMat);
    flushBucket('roof', roofBucketMat);
    flushBucket('iron', ironBucketMat);
    flushBucket('glass', glassBucketMat, false);
    registerInstBoxLayer('detail', detailIronBoxes, instUnitBoxGeo, ironBucketMat, false, 118, 118);
    registerInstBoxLayer('detail', detailGlassBoxes, instUnitBoxGeo, glassBucketMat, false, 118, 118);
    registerInstBoxLayer('detail', detailCementBoxes, instUnitBoxGeo, cementBucketMat, false, 118, 118);
    registerInstBoxLayer('struct', structIronBoxes, instUnitBoxGeo, ironBucketMat, true, 420, 420);
    registerInstBoxLayer('struct', structGlassBoxes, instUnitBoxGeo, glassBucketMat, false, 420, 420);

    buildSpatialIndex();

    // Understory shrubs, ferns, and wildflowers (3D grass blades handled by dynamic UE5 grass field)
    for (let i = 0, n = 0; i < 7200 && n < 2400; i++) {
      const x = rnd(-H + 20, H - 20);
      const z = rnd(-H + 20, H - 20);
      if (onRoad(x, z) || nearLake(x, z, 2) || nearAirBase(x, z, 4) || pointBlocked(x, 0.5, z, 0.5)) continue;
      n++;
      const sk = rnd(0.95, 1.8);
      SHRUB.push([x + rnd(-0.65, 0.65), 0, z + rnd(-0.65, 0.65), sk, sk * rnd(0.9, 1.4), sk, rnd(0, 6.28), hc(rnd(70, 104), rnd(0.28, 0.44), rnd(0.42, 0.66))]);
      if (n % 7 === 0) FN.push([x, 0.14, z, rnd(0.85, 1.55), 0.52, rnd(0.85, 1.55), rnd(0, 6), hc(rnd(78, 108), 0.36, rnd(0.22, 0.34))]);
      if (n % 11 === 0) {
        const k = rnd(0.88, 1.68);
        FW.push([x + 0.3, 0.42 * k, z, k * 0.82, k * 0.82, k * 0.82, 0, [0xe8dc96, 0xd9a87a, 0xe8e2d5, 0xd4c898][n % 4]]);
      }
    }
  } else if (isAIlha && aIlhaData) {
    // =========================================================================
    // "A ILHA" — COMPLETE PHOTOREALISTIC 3D ARCHIPELAGO (SEED 2026)
    //   Parte 1 · Cidade (Casas, Prédios, Hospital Central, Favela do Bairro Alto)
    //   Parte 2 · Floresta e Serra (Mata densa, Cabanas, Mirantes, Favela da Serra)
    //   Parte 3 · Porto Industrial (Galpões, Contêineres, Guindastes, Silos, Favela do Porto)
    //   Parte 4 · Ilha da Ponte (Ponte Suspensa gigante, Farol Coral, Resort, Heliponto)
    //   + 6 Piers de Madeira Costeiros sobre o mar azul com barcos e caixas táticas
    // =========================================================================

    // 1. A* ORGANIC ASPHALT ROAD NETWORK & WALKABLE/DRIVEABLE BRIDGES
    {
      const roadPos: number[] = [];
      const roadUv: number[] = [];
      const roadIdx: number[] = [];
      const bridgePos: number[] = [];
      const bridgeUv: number[] = [];
      const bridgeIdx: number[] = [];
      let vRun = 0;

      const pushRibbonSeg = (
        arrPos: number[],
        arrUv: number[],
        arrIdx: number[],
        ax: number,
        ay: number,
        az: number,
        bx: number,
        by: number,
        bz: number,
        halfW: number,
        v0: number,
        v1: number,
      ) => {
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz) || 1;
        const nx = (-dz / len) * halfW;
        const nz = (dx / len) * halfW;
        const base = arrPos.length / 3;
        arrPos.push(
          ax + nx, ay, az + nz,
          ax - nx, ay, az - nz,
          bx + nx, by, bz + nz,
          bx - nx, by, bz - nz,
        );
        arrUv.push(0, v0, 1, v0, 0, v1, 1, v1);
        arrIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      };

      /**
       * Continuous mitered multi-station terrain road strip builder:
       * Shares vertices seamlessly between adjacent segments along curves (eliminating triangular wedge gaps,
       * jagged white edge lines, and overlapping Z-fighting triangles on bends), samples 5 cross-road terrain heights
       * plus mid-segment ground peaks, and buries sloped -0.90m asphalt curb skirts cleanly into the terrain.
       */
      const pushContinuousTerrainRun = (
        arrPos: number[],
        arrUv: number[],
        arrIdx: number[],
        runNodes: { x: number; y: number; z: number }[],
        halfW: number,
        vStart: number,
      ): number => {
        const count = runNodes.length;
        if (count < 2) return vStart;

        // Subdivide long segments (> 5.5m) so curved slopes follow terrain with sub-decimeter fidelity
        const dense: { x: number; y: number; z: number }[] = [runNodes[0]];
        for (let i = 0; i < count - 1; i++) {
          const a = runNodes[i];
          const b = runNodes[i + 1];
          const segLen = Math.hypot(b.x - a.x, b.z - a.z);
          if (segLen < 0.35) continue;
          const steps = Math.max(1, Math.min(4, Math.ceil(segLen / 5.5)));
          for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const px = a.x + (b.x - a.x) * t;
            const pz = a.z + (b.z - a.z) * t;
            const py = Math.max(a.y + (b.y - a.y) * t, groundHeight(px, pz) + 0.12);
            dense.push({ x: px, y: py, z: pz });
          }
        }
        if (dense.length < 2) return vStart;

        const baseStart = arrPos.length / 3;
        let vCur = vStart;
        const skirtDrop = 0.92;

        for (let i = 0; i < dense.length; i++) {
          const cur = dense[i];
          const prev = dense[Math.max(0, i - 1)];
          const next = dense[Math.min(dense.length - 1, i + 1)];

          if (i > 0) {
            vCur += Math.hypot(cur.x - prev.x, cur.z - prev.z) * 0.08;
          }

          // Smooth mitered tangent & clamped normal across bends
          let tx = next.x - prev.x;
          let tz = next.z - prev.z;
          const tLen = Math.hypot(tx, tz);
          if (tLen > 0.001) {
            tx /= tLen;
            tz /= tLen;
          } else {
            tx = 1;
            tz = 0;
          }
          let miterScale = 1.0;
          if (i > 0 && i < dense.length - 1) {
            const d1x = cur.x - prev.x, d1z = cur.z - prev.z;
            const d2x = next.x - cur.x, d2z = next.z - cur.z;
            const l1 = Math.hypot(d1x, d1z) || 1;
            const l2 = Math.hypot(d2x, d2z) || 1;
            const dot = Math.max(-0.5, Math.min(1, (d1x / l1) * (d2x / l2) + (d1z / l1) * (d2z / l2)));
            const cosHalf = Math.sqrt(Math.max(0.55, (1 + dot) * 0.5));
            miterScale = Math.min(1.22, 1 / cosHalf);
          }

          const nx = -tz * halfW * miterScale;
          const nz = tx * halfW * miterScale;

          const lx = cur.x + nx, lz = cur.z + nz;
          const rx = cur.x - nx, rz = cur.z - nz;
          const mlx = cur.x + nx * 0.5, mlz = cur.z + nz * 0.5;
          const mrx = cur.x - nx * 0.5, mrz = cur.z - nz * 0.5;

          // Sample 5 terrain heights across road width so ZERO hillocks or grass triangles ever poke through asphalt
          const ghL = groundHeight(lx, lz);
          const ghML = groundHeight(mlx, mlz);
          const ghC = groundHeight(cur.x, cur.z);
          const ghMR = groundHeight(mrx, mrz);
          const ghR = groundHeight(rx, rz);

          const maxCrossH = Math.max(cur.y - 0.08, ghL, ghML, ghC, ghMR, ghR);
          const cY = maxCrossH + 0.28;
          const lY = Math.max(ghL + 0.22, cY - 0.08);
          const rY = Math.max(ghR + 0.22, cY - 0.08);

          // 5-vertex cross-section: [0] L-skirt, [1] L-edge, [2] Center crown, [3] R-edge, [4] R-skirt
          arrPos.push(
            lx, lY - skirtDrop, lz,
            lx, lY, lz,
            cur.x, cY, cur.z,
            rx, rY, rz,
            rx, rY - skirtDrop, rz,
          );
          arrUv.push(
            0, vCur, 0.04, vCur, 0.5, vCur, 0.96, vCur, 1, vCur,
          );

          if (i > 0) {
            const rowA = baseStart + (i - 1) * 5;
            const rowB = baseStart + i * 5;
            for (let s = 0; s < 4; s++) {
              const a0 = rowA + s;
              const a1 = rowA + s + 1;
              const b0 = rowB + s;
              const b1 = rowB + s + 1;
              arrIdx.push(a0, b0, a1, a1, b0, b1);
            }
          }
        }
        return vCur;
      };

      const bridgePiers: [number, number, number][] = [];

      for (const rd of aIlhaData.roads) {
        const nodes = rd.nodes;
        const halfW = rd.width * 0.5;
        let terrainRun: { x: number; y: number; z: number }[] = [];

        const flushTerrainRun = () => {
          if (terrainRun.length >= 2) {
            vRun = pushContinuousTerrainRun(roadPos, roadUv, roadIdx, terrainRun, halfW, vRun);
          }
          terrainRun = [];
        };

        for (let i = 0; i < nodes.length - 1; i++) {
          const a = nodes[i];
          const b = nodes[i + 1];
          const segLen = Math.hypot(b.x - a.x, b.z - a.z);
          if (segLen < 0.4) continue;
          const isBr = a.isBridge || b.isBridge;
          if (isBr) {
            flushTerrainRun();
            const vNext = vRun + segLen * 0.08;
            pushRibbonSeg(bridgePos, bridgeUv, bridgeIdx, a.x, a.y + 0.14, a.z, b.x, b.y + 0.14, b.z, halfW + 0.55, vRun, vNext);
            // Make EVERY bridge segment 100% walkable & driveable via oriented stairRamps / roofs!
            const mx = (a.x + b.x) * 0.5;
            const mz = (a.z + b.z) * 0.5;
            const ang = Math.atan2(b.x - a.x, b.z - a.z);
            const ob = makeOriented(mx, mz, ang, halfW + 0.8, segLen * 0.5 + 0.9);
            const [bx1, bz1, bx2, bz2] = orientedBounds(ob);
            if (Math.abs(b.y - a.y) > 0.18) {
              const dir: 1 | -1 = b.y >= a.y ? 1 : -1;
              stairRamps.push({
                x1: bx1,
                z1: bz1,
                x2: bx2,
                z2: bz2,
                axis: 'z',
                dir,
                baseY: Math.min(a.y, b.y),
                topY: Math.max(a.y, b.y),
                oriented: ob,
              });
            } else {
              const topY = Math.max(a.y, b.y);
              roofs.push({ x1: bx1, z1: bz1, x2: bx2, z2: bz2, topY, minY: topY - 1.5, oriented: ob });
            }
            // Support bridge piers descending into the ocean bed
            if (i % 2 === 0 && a.y > groundHeight(a.x, a.z) + 0.8) {
              bridgePiers.push([a.x, a.y, a.z]);
            }
            vRun = vNext;
          } else {
            if (terrainRun.length === 0) {
              terrainRun.push(a);
            }
            terrainRun.push(b);
          }
          // Register segments for minimap rendering (sample every 2nd segment for ultra-clean curves)
          if (i % 2 === 0 || isBr) {
            roadSegments.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, w: rd.width, bridge: isBr });
          }
        }
        flushTerrainRun();
      }

      if (roadPos.length > 0) {
        const rg = new THREE.BufferGeometry();
        rg.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
        rg.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
        rg.setIndex(roadIdx);
        rg.computeVertexNormals();
        const aIlhaRoadMat = createUe5PhysicalMaterial(
          'asphalt',
          {
            map: asphaltTex,
            roughnessMap: canvasAsphalt.roughnessMap,
            bumpMap: canvasAsphalt.bumpMap,
            bumpScale: 0.052,
            color: 0xffffff,
            roughness: 0.92,
            metalness: 0.06,
            clearcoat: 0.14,
            clearcoatRoughness: 0.62,
            envMapIntensity: 0.96,
            polygonOffset: true,
            polygonOffsetFactor: -4,
            polygonOffsetUnits: -4,
            side: THREE.FrontSide,
          },
          maxAniso,
        );
        activeRoadMaterial = aIlhaRoadMat;
        const roadMesh = new THREE.Mesh(rg, aIlhaRoadMat);
        roadMesh.receiveShadow = true;
        roadMesh.renderOrder = 1;
        worldGroup.add(roadMesh);
      }

      if (bridgePos.length > 0) {
        const bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.Float32BufferAttribute(bridgePos, 3));
        bg.setAttribute('uv', new THREE.Float32BufferAttribute(bridgeUv, 2));
        bg.setIndex(bridgeIdx);
        bg.computeVertexNormals();
        const bridgeMat = createUe5PhysicalMaterial(
          'asphalt',
          {
            map: asphaltTex,
            roughnessMap: canvasAsphalt.roughnessMap,
            bumpMap: canvasAsphalt.bumpMap,
            bumpScale: 0.045,
            color: 0xffffff,
            roughness: 0.84,
            metalness: 0.08,
            clearcoat: 0.16,
            clearcoatRoughness: 0.55,
            envMapIntensity: 1.0,
            side: THREE.DoubleSide,
          },
          maxAniso,
        );
        const bridgeMesh = new THREE.Mesh(bg, bridgeMat);
        bridgeMesh.receiveShadow = true;
        worldGroup.add(bridgeMesh);
      }

      // Reinforced concrete bridge piers planted firmly into the ocean floor
      for (const [px, py, pz] of bridgePiers) {
        const pierH = py + 5.2;
        addBox('cement', 2.4, pierH, 2.4, px, py - pierH * 0.5 - 0.12, pz, 0x9ca3af);
        addBox('cement', 3.4, 0.9, 3.4, px, py - 0.55, pz, 0x7c8591);
      }
    }

    // 2. THE GRAND SUSPENSION BRIDGE ("Ponte Suspensa" linking Main Island <-> Parte 4 · Ilha da Ponte)
    if (aIlhaData.mainBridge) {
      const mb = aIlhaData.mainBridge;
      const nodes = mb.nodes;
      const a0 = mb.startIdx;
      const b0 = mb.endIdx;
      const halfW = mb.width * 0.5 + 0.65;
      const dkb = mb.deckY;
      const pylonTop = dkb + 28;
      const i1 = mb.pylon1Idx;
      const i2 = mb.pylon2Idx;

      const frameAt = (k: number) => {
        const p0 = nodes[Math.max(0, k - 1)];
        const p1 = nodes[Math.min(nodes.length - 1, k + 1)];
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const ln = Math.hypot(dx, dz) || 1;
        return { nx: -dz / ln, nz: dx / ln, ry: Math.atan2(dx, dz) };
      };
      const ptOnBridge = (k: number, side: number, lat: number, y: number) => {
        const f = frameAt(k);
        return new THREE.Vector3(nodes[k].x + f.nx * side * lat, y, nodes[k].z + f.nz * side * lat);
      };

      // Twin Monumental Reinforced-Concrete H-Frame Suspension Pylons + Red Aviation Beacons
      const concretePylonMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cb, roughness: 0.72, metalness: 0.08 });
      const beaconMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.2, roughness: 0.2 });
      const steelCableMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.82 });
      const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.65 });

      const _beamUp = new THREE.Vector3(0, 1, 0);
      const _beamDir = new THREE.Vector3();
      const _beamMid = new THREE.Vector3();
      const _beamQuat = new THREE.Quaternion();
      const addBeamBetween = (a: THREE.Vector3, b: THREE.Vector3, radius: number, bucket: BucketKey, hex: number) => {
        const dist = a.distanceTo(b);
        if (dist < 0.05) return;
        const geo = new THREE.CylinderGeometry(radius, radius, dist, 5, 1, true);
        _beamDir.subVectors(b, a).normalize();
        _beamQuat.setFromUnitVectors(_beamUp, _beamDir);
        geo.applyQuaternion(_beamQuat);
        _beamMid.addVectors(a, b).multiplyScalar(0.5);
        pushGeom(bucket, geo, _beamMid.x, _beamMid.y, _beamMid.z, hex);
      };

      const beaconEmissiveGeos: THREE.BufferGeometry[] = [];
      for (const ti of [i1, i2]) {
        const f = frameAt(ti);
        for (const s of [-1, 1]) {
          const legH = pylonTop + 6.5;
          const legGeo = new THREE.BoxGeometry(2.4, legH, 2.6);
          legGeo.rotateY(f.ry);
          const pos = ptOnBridge(ti, s, halfW + 1.0, (pylonTop - 6.5) * 0.5);
          pushGeom('cement', legGeo, pos.x, pos.y, pos.z, 0xcbd5e1);
          const beaconGeo = new THREE.SphereGeometry(0.55, 7, 6);
          beaconGeo.translate(pos.x, pylonTop + 0.55, pos.z);
          beaconEmissiveGeos.push(beaconGeo);
        }
        // Upper & middle portal cross-beams bracing the H-pylon
        for (const beamY of [pylonTop - 2.2, pylonTop - 11.5]) {
          const beamGeo = new THREE.BoxGeometry(halfW * 2 + 4.4, 2.0, 2.0);
          beamGeo.rotateY(f.ry);
          const bp = ptOnBridge(ti, 0, 0, beamY);
          pushGeom('cement', beamGeo, bp.x, bp.y, bp.z, 0xcbd5e1);
        }
      }
      if (beaconEmissiveGeos.length) {
        const mergedBeacons = mergeSimpleGeoms(beaconEmissiveGeos);
        if (mergedBeacons) worldGroup.add(new THREE.Mesh(mergedBeacons, beaconMat));
      }

      // Sweeping Parabolic Main Suspension Cables + Vertical Suspender Hangers + Guardrails (100% chunk-batched!)
      for (const s of [-1, 1]) {
        // Side safety guardrail + steel posts
        for (let k = a0; k < b0; k++) {
          const pA = ptOnBridge(k, s, halfW - 0.15, nodes[k].y + 1.15);
          const pB = ptOnBridge(k + 1, s, halfW - 0.15, nodes[k + 1].y + 1.15);
          addBeamBetween(pA, pB, 0.12, 'iron', 0xe2e8f0);
          if (k % 3 === 0) {
            addBeamBetween(ptOnBridge(k, s, halfW - 0.15, nodes[k].y), pA, 0.1, 'iron', 0xcbd5e1);
          }
        }
        // Main span catenary cable between Pylon 1 & Pylon 2
        const spanN = Math.max(1, i2 - i1);
        for (let k = i1; k < i2; k++) {
          const tA = (k - i1) / spanN;
          const tB = (k + 1 - i1) / spanN;
          const yA = dkb + 3.2 + (pylonTop - dkb - 3.2) * Math.pow(2 * tA - 1, 2);
          const yB = dkb + 3.2 + (pylonTop - dkb - 3.2) * Math.pow(2 * tB - 1, 2);
          const cA = ptOnBridge(k, s, halfW + 1.0, yA);
          const cB = ptOnBridge(k + 1, s, halfW + 1.0, yB);
          addBeamBetween(cA, cB, 0.24, 'iron', 0x334155);
          if ((k - i1) % 3 === 1) {
            addBeamBetween(cA, ptOnBridge(k, s, halfW - 0.15, nodes[k].y + 1.15), 0.08, 'iron', 0x475569);
          }
        }
        // Approach cable (Start -> Pylon 1)
        const app1 = Math.max(1, i1 - a0);
        for (let k = a0; k < i1; k++) {
          const tA = (k - a0) / app1;
          const tB = (k + 1 - a0) / app1;
          const yA = nodes[k].y + 1.8 + (pylonTop - nodes[k].y - 1.8) * tA * tA;
          const yB = nodes[k + 1].y + 1.8 + (pylonTop - nodes[k + 1].y - 1.8) * tB * tB;
          const cA = ptOnBridge(k, s, halfW + 1.0, yA);
          const cB = ptOnBridge(k + 1, s, halfW + 1.0, yB);
          addBeamBetween(cA, cB, 0.22, 'iron', 0x334155);
          if (k % 4 === 0 && k > a0) {
            addBeamBetween(cA, ptOnBridge(k, s, halfW - 0.15, nodes[k].y + 1.15), 0.075, 'iron', 0x475569);
          }
        }
        // Exit cable (Pylon 2 -> End)
        const app2 = Math.max(1, b0 - i2);
        for (let k = i2; k < b0; k++) {
          const tA = (k - i2) / app2;
          const tB = (k + 1 - i2) / app2;
          const yA = pylonTop - (pylonTop - nodes[b0].y - 1.8) * Math.pow(tA, 0.62);
          const yB = pylonTop - (pylonTop - nodes[b0].y - 1.8) * Math.pow(tB, 0.62);
          const cA = ptOnBridge(k, s, halfW + 1.0, yA);
          const cB = ptOnBridge(k + 1, s, halfW + 1.0, yB);
          addBeamBetween(cA, cB, 0.22, 'iron', 0x334155);
          if (k % 4 === 0) {
            addBeamBetween(cA, ptOnBridge(k, s, halfW - 0.15, nodes[k].y + 1.15), 0.075, 'iron', 0x475569);
          }
        }
      }
      void concretePylonMat;
      void steelCableMat;
      void railMat;
    }

    // 3. SIX 2027 REALISTIC COASTAL WOODEN PIERS ("Pier 1" .. "Pier 6") WITH GORGEOUS ENTERABLE 2-STORY WATERFRONT STILT HOUSES + DOCKED BOATS (100% chunk-batched!)
    {
      const lanternMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.85, roughness: 0.18 });
      const pierGlowGeos: THREE.BufferGeometry[] = [];
      const pushLocal = (
        bucket: BucketKey,
        geo: THREE.BufferGeometry,
        lx: number,
        ly: number,
        lz: number,
        cx: number,
        cy: number,
        cz: number,
        yaw: number,
        hex: number,
      ) => {
        const cYaw = Math.cos(yaw);
        const sYaw = Math.sin(yaw);
        const wx = cx + lx * cYaw + lz * sYaw;
        const wz = cz - lx * sYaw + lz * cYaw;
        geo.rotateY(yaw);
        pushGeom(bucket, geo, wx, cy + ly, wz, hex);
      };

      const pierHouseWallTints = [0xfdfaf3, 0xf6efe2, 0xeef5fb, 0xfef7ec, 0xf2f6f0, 0xfaf3eb];
      const pierTrimTints = [0x0369a1, 0x0f766e, 0x1d4ed8, 0x92400e, 0x0e7490, 0x1e40af];

      for (let pi = 0; pi < aIlhaData.piers.length; pi++) {
        const pier = aIlhaData.piers[pi];
        const ca = Math.cos(pier.angle);
        const sa = Math.sin(pier.angle);
        const pierW = 6.6;
        const pierL = pier.length;
        const cx = pier.wx + ca * (pierL * 0.5);
        const cz = pier.wz + sa * (pierL * 0.5);
        const yaw = -pier.angle + Math.PI * 0.5;
        const cy = pier.deckY;
        const cYaw = Math.cos(yaw);
        const sYaw = Math.sin(yaw);

        // Weathered teakwood plank boardwalk + side curb beams
        pushLocal('cement', new THREE.BoxGeometry(pierW, 0.36, pierL), 0, 0, 0, cx, cy, cz, yaw, 0x8b6743);
        for (const sx of [-1, 1]) {
          pushLocal('cement', new THREE.BoxGeometry(0.28, 0.44, pierL), sx * (pierW * 0.48), 0.06, 0, cx, cy, cz, yaw, 0x5c3a21);
        }

        // Heavy dark marine pilings + handrail balusters driven deep into the seabed
        for (let zOff = -pierL * 0.46; zOff <= pierL * 0.46; zOff += 5.4) {
          for (const sx of [-1, 1]) {
            pushLocal('cement', new THREE.CylinderGeometry(0.25, 0.30, 7.6, 6), sx * (pierW * 0.45), -2.5, zOff, cx, cy, cz, yaw, 0x452d1a);
            pushLocal('cement', new THREE.BoxGeometry(0.16, 1.15, 0.16), sx * (pierW * 0.45), 0.72, zOff, cx, cy, cz, yaw, 0xf8fafc);
          }
        }
        // Crisp white coastal boardwalk handrails + warm glowing pier lantern posts + UE5 Christmas pisca-pisca along BOTH sides!
        for (const sx of [-1, 1]) {
          pushLocal('cement', new THREE.BoxGeometry(0.14, 0.10, pierL - 3.6), sx * (pierW * 0.45), 1.24, 0, cx, cy, cz, yaw, 0xf8fafc);
          pushLocal('cement', new THREE.BoxGeometry(0.08, 0.08, pierL - 3.6), sx * (pierW * 0.45), 0.74, 0, cx, cy, cz, yaw, 0xd4c3a3);
        }
        const postZs = [-pierL * 0.42, -pierL * 0.12, pierL * 0.18, pierL * 0.44];
        for (let pzi = 0; pzi < postZs.length; pzi++) {
          const zOff = postZs[pzi];
          for (const sx of [-1, 1]) {
            const lx = sx * (pierW * 0.43);
            pushLocal('iron', new THREE.CylinderGeometry(0.08, 0.10, 3.2, 6), lx, 1.65, zOff, cx, cy, cz, yaw, 0x1e293b);
            const wx = cx + lx * cYaw + zOff * sYaw;
            const wz = cz - lx * sYaw + zOff * cYaw;
            const bulbGeo = new THREE.SphereGeometry(0.20, 6, 6);
            bulbGeo.translate(wx, cy + 3.32, wz);
            pierGlowGeos.push(bulbGeo);
            // Animated twinkling pisca-pisca festoons draped between boardwalk lantern posts!
            if (pzi > 0) {
              const prevZ = postZs[pzi - 1];
              const pwx = cx + lx * cYaw + prevZ * sYaw;
              const pwz = cz - lx * sYaw + prevZ * cYaw;
              christmasExtraStrings.push({
                ax: pwx,
                ay: cy + 3.12,
                az: pwz,
                bx: wx,
                by: cy + 3.12,
                bz: wz,
                sag: 0.55,
                step: 1.25,
                bulbSize: 1.22,
              });
            }
          }
          // Overhead archway pisca-pisca crossing the pier boardwalk at every lantern pair!
          const lxA = -(pierW * 0.43);
          const lxB = pierW * 0.43;
          christmasExtraStrings.push({
            ax: cx + lxA * cYaw + zOff * sYaw,
            ay: cy + 3.22,
            az: cz - lxA * sYaw + zOff * cYaw,
            bx: cx + lxB * cYaw + zOff * sYaw,
            by: cy + 3.22,
            bz: cz - lxB * sYaw + zOff * cYaw,
            sag: 0.42,
            step: 0.95,
            bulbSize: 1.28,
          });
        }
        // Cozy wooden pier benches + nautical red/white life-buoy accents
        pushLocal('cement', new THREE.BoxGeometry(0.65, 0.45, 2.2), -pierW * 0.34, 0.38, -pierL * 0.22, cx, cy, cz, yaw, 0x7c5a38);
        pushLocal('cement', new THREE.BoxGeometry(0.65, 0.45, 2.2), pierW * 0.34, 0.38, pierL * 0.06, cx, cy, cz, yaw, 0x7c5a38);

        // Moored realistic 2027 cabin cruiser yacht docked alongside the boardwalk!
        const bx = pierW * 0.5 + 2.4;
        const by = -pier.deckY + WATER_LEVEL + 0.34;
        const bz = -pierL * 0.04;
        pushLocal('iron', new THREE.BoxGeometry(2.4, 0.88, 6.8), bx, by, bz, cx, cy, cz, yaw, 0xf8fafc);
        pushLocal('iron', new THREE.BoxGeometry(2.48, 0.22, 6.6), bx, by + 0.34, bz, cx, cy, cz, yaw, pierTrimTints[pi % pierTrimTints.length]);
        const bowGeo = new THREE.ConeGeometry(1.5, 2.4, 4);
        bowGeo.rotateX(Math.PI * 0.5);
        bowGeo.rotateY(Math.PI * 0.25);
        bowGeo.scale(0.85, 1.0, 0.48);
        pushLocal('iron', bowGeo, bx, by + 0.05, bz + 4.3, cx, cy, cz, yaw, 0xf8fafc);
        pushLocal('iron', new THREE.BoxGeometry(1.85, 1.32, 2.3), bx, by + 0.96, bz - 0.5, cx, cy, cz, yaw, pierTrimTints[pi % pierTrimTints.length]);
        pushLocal('glass', new THREE.BoxGeometry(1.75, 0.65, 1.9), bx, by + 1.15, bz - 0.1, cx, cy, cz, yaw, 0x7dd3fc);
        pushLocal('iron', new THREE.BoxGeometry(2.05, 0.14, 2.6), bx, by + 1.68, bz - 0.5, cx, cy, cz, yaw, 0xf8fafc);

        // Register 100% walkable oriented boardwalk deck + smooth sandy-beach entry ramp!
        const rampLen = 4.6;
        const rcx = pier.wx - ca * (rampLen * 0.45);
        const rcz = pier.wz - sa * (rampLen * 0.45);
        const beachY = Math.max(WATER_LEVEL + 0.12, groundHeight(rcx - ca * 1.6, rcz - sa * 1.6));
        pushLocal('cement', new THREE.BoxGeometry(pierW - 0.3, 0.34, rampLen), 0, -0.18, -pierL * 0.5 - rampLen * 0.42, cx, cy, cz, yaw, 0x8b6743);
        const obRamp = makeOriented(rcx, rcz, yaw, pierW * 0.5 + 0.45, rampLen * 0.5 + 0.6);
        const [rx1, rz1, rx2, rz2] = orientedBounds(obRamp);
        stairRamps.push({
          x1: rx1,
          z1: rz1,
          x2: rx2,
          z2: rz2,
          axis: 'z',
          dir: 1,
          baseY: beachY,
          topY: pier.deckY + 0.2,
          oriented: obRamp,
        });
        const obPier = makeOriented(cx, cz, yaw, pierW * 0.5 + 0.45, pierL * 0.5 + 0.8);
        const [px1, pz1, px2, pz2] = orientedBounds(obPier);
        roofs.push({ x1: px1, z1: pz1, x2: px2, z2: pz2, topY: pier.deckY + 0.2, minY: -0.5, oriented: obPier });

        // =====================================================================
        // UE5 COMPLETE ENTERABLE 3-STORY CHRISTMAS PIER MANSION ("Casa de 3 Andares do Pier")
        // Full 1st Floor + 2nd Floor Ocean Suite + 3rd Floor Panoramic Penthouse + Animated Pisca-Pisca & Christmas Tree!
        // =====================================================================
        // Position mansion cleanly beyond boardwalk end so deck veranda connects outside all 1st-floor walls
        const tcx = pier.wx + ca * (pierL + 8.2);
        const tcz = pier.wz + sa * (pierL + 8.2);
        const platW = 19.2;
        const platD = 16.8;
        const deckY = pier.deckY + 0.16;
        const vW = 11.4;
        const vD = 9.4;
        const vH1 = 3.75;
        const vH2 = 3.45;
        const vH3 = 3.25;
        const vx1 = tcx - vW * 0.5;
        const vx2 = tcx + vW * 0.5;
        const vz1 = tcz - vD * 0.5;
        const vz2 = tcz + vD * 0.5;
        const wt = 0.4;
        const wallHex = pierHouseWallTints[pi % pierHouseWallTints.length];
        const accentHex = pierTrimTints[pi % pierTrimTints.length];
        const woodBeam = 0x5c3a21;
        const woodDeck = 0x8d6741;
        const xmasRed = 0xdc2626;
        const xmasGreen = 0x15803d;
        const xmasGold = 0xfbbf24;

        // Grand Stilt Timber Platform + 16 Deep Marine Pilings into the Turquoise Ocean
        addBox('cement', platW, 0.38, platD, tcx, pier.deckY, tcz, woodDeck, 2.5);
        addBox('cement', platW + 0.36, 0.24, platD + 0.36, tcx, pier.deckY - 0.18, tcz, woodBeam);
        for (const sx of [-0.46, -0.16, 0.16, 0.46]) {
          for (const sz of [-0.46, -0.16, 0.16, 0.46]) {
            if (Math.abs(sx) < 0.3 && Math.abs(sz) < 0.3) continue;
            pushGeom('cement', new THREE.CylinderGeometry(0.28, 0.34, 8.4, 7), tcx + sx * platW, pier.deckY - 4.1, tcz + sz * platD, 0x3f2817);
          }
        }
        // Walkable wraparound ocean-view terrace floor
        roofs.push({
          x1: tcx - platW * 0.5 - 0.45,
          z1: tcz - platD * 0.5 - 0.45,
          x2: tcx + platW * 0.5 + 0.45,
          z2: tcz + platD * 0.5 + 0.45,
          topY: deckY,
          minY: -0.6,
        });
        // Crisp white coastal corner deck posts & glowing festive corner lanterns + deck garland string lights!
        const deckCorners: [number, number][] = [
          [tcx - platW * 0.5 + 0.3, tcz - platD * 0.5 + 0.3],
          [tcx + platW * 0.5 - 0.3, tcz - platD * 0.5 + 0.3],
          [tcx + platW * 0.5 - 0.3, tcz + platD * 0.5 - 0.3],
          [tcx - platW * 0.5 + 0.3, tcz + platD * 0.5 - 0.3],
        ];
        for (let ci = 0; ci < 4; ci++) {
          const [cpx, cpz] = deckCorners[ci];
          addBox('cement', 0.26, 2.4, 0.26, cpx, deckY + 1.2, cpz, 0xf8fafc);
          addBox('iron', 0.34, 0.16, 0.34, cpx, deckY + 2.38, cpz, xmasRed);
          const gBulb = new THREE.SphereGeometry(0.22, 6, 6);
          gBulb.translate(cpx, deckY + 2.58, cpz);
          pierGlowGeos.push(gBulb);
        }

        // Helper to string UE5 twinkling pisca-pisca around a full rectangular floor perimeter
        const pushRectPisca = (rx1: number, rz1: number, rx2: number, rz2: number, py: number, sag = 0.28, step = 1.05, size = 1.28) => {
          christmasExtraStrings.push(
            { ax: rx1, ay: py, az: rz1, bx: rx2, by: py, bz: rz1, sag, step, bulbSize: size },
            { ax: rx2, ay: py, az: rz1, bx: rx2, by: py, bz: rz2, sag, step, bulbSize: size },
            { ax: rx2, ay: py, az: rz2, bx: rx1, by: py, bz: rz2, sag, step, bulbSize: size },
            { ax: rx1, ay: py, az: rz2, bx: rx1, by: py, bz: rz1, sag, step, bulbSize: size },
          );
        };

        // 1ST FLOOR: 100% ENTERABLE HOLLOW COASTAL CHRISTMAS VILLA
        addBox('cement', vW, 0.14, vD, tcx, deckY + 0.07, tcz, 0xb8966e);
        for (const cxp of [vx1, vx2]) {
          for (const czp of [vz1, vz2]) {
            addBox('cement', 0.48, vH1 + vH2 + 0.24, 0.48, cxp, deckY + (vH1 + vH2) * 0.5, czp, woodBeam);
          }
        }
        // North & South walls split around wide 2.6m OPEN walk-through doorways + festive red/green pine garlands!
        const pDoorHalf = 1.3;
        for (const [wzA, wzB, faceYaw] of [
          [vz1, vz1 + wt, Math.PI],
          [vz2 - wt, vz2, 0],
        ] as [number, number, number][]) {
          wlSeg('cement', vx1, wzA, tcx - pDoorHalf, wzB, vH1, wallHex, deckY);
          wlSeg('cement', tcx + pDoorHalf, wzA, vx2, wzB, vH1, wallHex, deckY);
          addBox('cement', pDoorHalf * 2 + 0.2, vH1 - 2.65, wt, tcx, deckY + 2.65 + (vH1 - 2.65) * 0.5, (wzA + wzB) * 0.5, wallHex);
          addBox('iron', pDoorHalf * 2 + 0.36, 0.22, wt + 0.14, tcx, deckY + 2.70, (wzA + wzB) * 0.5, xmasGreen);
          // 3D Christmas Wreath with Crimson Bow & Twinkling Micro-Bulbs over both 1st-floor entrances!
          christmasExtraWreaths.push({
            x: tcx,
            y: deckY + 3.16,
            z: faceYaw === 0 ? vz2 + 0.14 : vz1 - 0.14,
            yaw: faceYaw,
            scale: 1.08,
          });
        }
        // East & West walls with wide panoramic ocean-view window openings + festive holiday shutters!
        for (const [wxA, wxB] of [[vx1, vx1 + wt], [vx2 - wt, vx2]] as [number, number][]) {
          wlSeg('cement', wxA, vz1, wxB, tcz - 1.55, vH1, wallHex, deckY);
          wlSeg('cement', wxA, tcz + 1.55, wxB, vz2, vH1, wallHex, deckY);
          wlSeg('cement', wxA, tcz - 1.55, wxB, tcz + 1.55, 1.05, wallHex, deckY);
          addBox('cement', wt, vH1 - 2.55, 3.1, (wxA + wxB) * 0.5, deckY + 2.55 + (vH1 - 2.55) * 0.5, tcz, wallHex);
          addBox('iron', wt + 0.14, 1.55, 0.34, (wxA + wxB) * 0.5, deckY + 1.82, tcz - 1.66, xmasRed);
          addBox('iron', wt + 0.14, 1.55, 0.34, (wxA + wxB) * 0.5, deckY + 1.82, tcz + 1.66, xmasRed);
        }
        // Interior 1st-Floor Festive Lounge Furniture + Christmas Gift Boxes (center corridor stays 100% snag-free!)
        addBox('cement', 2.3, 0.78, 1.1, vx1 + 1.9, deckY + 0.45, tcz, woodDeck); // Banquet table
        addBox('iron', 2.0, 0.08, 0.65, vx1 + 1.9, deckY + 0.88, tcz, xmasRed); // Red holiday table runner
        addBox('cement', 1.9, 0.52, 0.88, vx2 - 1.7, deckY + 0.32, tcz - 1.8, accentHex); // Coastal sofa
        addBox('cement', 1.9, 0.92, 0.22, vx2 - 1.7, deckY + 0.56, tcz - 2.2, accentHex);
        // Wrapped indoor Christmas presents tucked neatly in the corner
        addBox('iron', 0.68, 0.62, 0.68, vx2 - 1.35, deckY + 0.36, tcz + 2.2, xmasRed);
        addBox('iron', 0.72, 0.64, 0.12, vx2 - 1.35, deckY + 0.37, tcz + 2.2, xmasGold);
        addBox('iron', 0.52, 0.48, 0.52, vx2 - 2.1, deckY + 0.29, tcz + 2.4, xmasGreen);

        // Glowing Waterfront Christmas Tree + Wrapped Gifts right on the spacious pier veranda corner!
        christmasPlazaSpots.push({
          x: tcx - platW * 0.36,
          y: deckY,
          z: tcz + platD * 0.34,
          scale: 0.62,
          withSnowman: false,
        });

        // Exterior Timber Staircase 1 -> 2 (East side)
        const y2Floor = deckY + vH1 + 0.24;
        addStaircase(vx2 + 1.15, deckY, tcz - 2.5, 'z', 1, 1.5, vH1 + 0.24, 5.4, 11, 'cement', 0x9b6b43, 0xf8fafc);

        // 2ND FLOOR: Walkable Wraparound Ocean Balcony + Complete Enterable 2nd-Floor Christmas Suite!
        addBox('cement', vW + 3.6, 0.28, vD + 3.4, tcx, deckY + vH1 + 0.12, tcz, 0x9b6b43);
        roofs.push({
          x1: vx1 - 1.85,
          z1: vz1 - 1.75,
          x2: vx2 + 1.85,
          z2: vz2 + 1.75,
          topY: y2Floor,
          minY: deckY + vH1 - 0.6,
        });
        // Crisp white 2nd-floor balcony guardrails + festive evergreen garland trim!
        addBox('cement', vW + 3.6, 0.10, 0.10, tcx, y2Floor + 0.94, vz2 + 1.64, 0xf8fafc);
        addBox('cement', vW + 3.6, 0.10, 0.10, tcx, y2Floor + 0.94, vz1 - 1.64, 0xf8fafc);
        addBox('cement', 0.10, 0.10, vD + 3.4, vx1 - 1.74, y2Floor + 0.94, tcz, 0xf8fafc);
        addBox('iron', vW + 3.5, 0.16, 0.16, tcx, y2Floor + 0.80, vz2 + 1.66, xmasGreen);
        addBox('iron', vW + 3.5, 0.16, 0.16, tcx, y2Floor + 0.80, vz1 - 1.66, xmasGreen);

        const uW = vW * 0.86;
        const uD = vD * 0.82;
        const ux1 = tcx - uW * 0.5;
        const ux2 = tcx + uW * 0.5;
        const uz1 = tcz - uD * 0.5;
        const uz2 = tcz + uD * 0.5;
        wlSeg('cement', ux1, uz1, ux2, uz1 + wt, vH2, wallHex, y2Floor);
        wlSeg('cement', ux1, uz1, ux1 + wt, uz2, vH2, wallHex, y2Floor);
        wlSeg('cement', ux2 - wt, uz1, ux2, uz2, vH2, wallHex, y2Floor);
        // Wide 2.4m enterable doorway on South + North-facing ocean window + 2nd-floor wreath!
        wlSeg('cement', ux1, uz2 - wt, tcx - 1.25, uz2, vH2, wallHex, y2Floor);
        wlSeg('cement', tcx + 1.25, uz2 - wt, ux2, uz2, vH2, wallHex, y2Floor);
        addBox('cement', 2.7, vH2 - 2.55, wt, tcx, y2Floor + 2.55 + (vH2 - 2.55) * 0.5, uz2 - wt * 0.5, wallHex);
        addBox('glass', 2.8, 1.4, 0.12, tcx, y2Floor + 1.78, uz1 - 0.04, 0x7dd3fc);
        addBox('iron', 3.0, 0.14, 0.18, tcx, y2Floor + 2.52, uz1 - 0.04, xmasRed);
        christmasExtraWreaths.push({ x: tcx, y: y2Floor + 2.96, z: uz2 + 0.14, yaw: 0, scale: 1.0 });
        // 2nd-floor bedroom furniture (bed + side table)
        addBox('cement', 2.1, 0.52, 1.6, ux1 + 1.65, y2Floor + 0.26, uz1 + 1.45, 0xf8fafc);
        addBox('iron', 2.12, 0.22, 1.05, ux1 + 1.65, y2Floor + 0.44, uz1 + 1.75, xmasRed);

        // Exterior Timber Staircase 2 -> 3 (West side, climbing smoothly to the 3rd Floor Penthouse!)
        const y3Floor = y2Floor + vH2 + 0.24;
        addStaircase(ux1 - 0.92, y2Floor, tcz + 2.4, 'z', -1, 1.4, vH2 + 0.24, 5.1, 11, 'cement', 0x9b6b43, 0xf8fafc);

        // 3RD FLOOR (COBERTURA PANORÂMICA DE NATAL): Walkable Sunset Terrace + Enterable 3rd-Floor Penthouse Suite!
        addBox('cement', uW + 3.0, 0.28, uD + 3.0, tcx, y2Floor + vH2 + 0.12, tcz, 0x9b6b43);
        roofs.push({
          x1: ux1 - 1.55,
          z1: uz1 - 1.55,
          x2: ux2 + 1.55,
          z2: uz2 + 1.55,
          topY: y3Floor,
          minY: y2Floor + vH2 - 0.6,
        });
        // Crisp 3rd-floor penthouse railings + festive golden/emerald trim
        addBox('cement', uW + 3.0, 0.10, 0.10, tcx, y3Floor + 0.94, uz2 + 1.44, 0xf8fafc);
        addBox('cement', uW + 3.0, 0.10, 0.10, tcx, y3Floor + 0.94, uz1 - 1.44, 0xf8fafc);
        addBox('cement', 0.10, 0.10, uD + 3.0, ux2 + 1.44, y3Floor + 0.94, tcz, 0xf8fafc);
        addBox('iron', uW + 2.9, 0.14, 0.14, tcx, y3Floor + 0.80, uz2 + 1.46, xmasRed);

        const pW = uW * 0.80;
        const pD = uD * 0.78;
        const px3a = tcx - pW * 0.5;
        const px3b = tcx + pW * 0.5;
        const pz3a = tcz - pD * 0.5;
        const pz3b = tcz + pD * 0.5;
        wlSeg('cement', px3a, pz3a, px3b, pz3a + wt, vH3, wallHex, y3Floor);
        wlSeg('cement', px3a, pz3a, px3a + wt, pz3b, vH3, wallHex, y3Floor);
        wlSeg('cement', px3b - wt, pz3a, px3b, pz3b, vH3, wallHex, y3Floor);
        // Wide 2.3m open penthouse terrace entrance on South + panoramic skylights!
        wlSeg('cement', px3a, pz3b - wt, tcx - 1.15, pz3b, vH3, wallHex, y3Floor);
        wlSeg('cement', tcx + 1.15, pz3b - wt, px3b, pz3b, vH3, wallHex, y3Floor);
        addBox('cement', 2.5, vH3 - 2.45, wt, tcx, y3Floor + 2.45 + (vH3 - 2.45) * 0.5, pz3b - wt * 0.5, wallHex);
        addBox('glass', 2.5, 1.35, 0.12, tcx, y3Floor + 1.72, pz3a - 0.04, 0x7dd3fc);
        christmasExtraWreaths.push({ x: tcx, y: y3Floor + 2.86, z: pz3b + 0.14, yaw: 0, scale: 0.95 });

        // Stunning Pitched Mediterranean Gabled Roof + Festive Brick Chimney + Pergola Rafters atop the 3rd Floor!
        const villaRoofY = y3Floor + vH3 + 0.12;
        addBox('cement', pW + 1.5, 0.28, pD + 1.5, tcx, villaRoofY, tcz, 0xf8fafc);
        const pSteps = 5;
        for (let rs = 0; rs < pSteps; rs++) {
          const t0 = rs / pSteps;
          const rDepth = Math.max(1.1, (1 - t0) * (pD + 2.2));
          addBox('roof', pW + 2.1, 0.28, rDepth, tcx, villaRoofY + 0.22 + t0 * 2.25, tcz, 0xffffff, 2.2);
        }
        addBox('iron', pW + 2.3, 0.22, 0.34, tcx, villaRoofY + 2.42, tcz, xmasRed); // Festive crimson ridge cap
        // Cozy brick Christmas chimney rising beside the ridge
        addBox('brick', 1.1, 2.2, 1.1, px3b - 1.2, villaRoofY + 1.65, pz3a + 1.2, 0x991b1b);
        addBox('cement', 1.3, 0.2, 1.3, px3b - 1.2, villaRoofY + 2.75, pz3a + 1.2, 0xf8fafc);
        // Pergola shade beams over the 3rd-floor panoramic terrace
        for (let px = -pW * 0.42; px <= pW * 0.42; px += 1.35) {
          addBox('cement', 0.12, 0.14, 2.1, tcx + px, villaRoofY - 0.14, pz3b + 0.95, woodBeam);
        }

        // UE5 ANIMATED TWINKLING PISCA-PISCA LIGHTS ON ALL 3 FLOORS + ROOF RIDGE + TERRACE!
        // Floor 1 Eaves, Floor 2 Balcony & Eaves, Floor 3 Terrace Eaves & Gable Ridge Peak
        pushRectPisca(vx1 - 1.6, vz1 - 1.5, vx2 + 1.6, vz2 + 1.5, y2Floor + 0.92, 0.24, 1.1, 1.24);
        pushRectPisca(ux1 - 1.45, uz1 - 1.45, ux2 + 1.45, uz2 + 1.45, y3Floor + 0.92, 0.24, 1.05, 1.28);
        pushRectPisca(px3a - 0.85, pz3a - 0.85, px3b + 0.85, pz3b + 0.85, villaRoofY + 0.08, 0.22, 0.95, 1.32);
        // Sparkling Pisca-Pisca along the 3rd-floor Gable Ridge Peak + Diagonal Roof Eaves!
        christmasExtraStrings.push(
          { ax: px3a - 1.0, ay: villaRoofY + 2.55, az: tcz, bx: px3b + 1.0, by: villaRoofY + 2.55, bz: tcz, sag: 0.05, step: 0.85, bulbSize: 1.45 },
          { ax: px3a - 0.9, ay: villaRoofY + 0.16, az: pz3b + 0.9, bx: px3a - 0.9, by: villaRoofY + 2.52, bz: tcz, sag: 0.06, step: 0.9, bulbSize: 1.30 },
          { ax: px3b + 0.9, ay: villaRoofY + 0.16, az: pz3b + 0.9, bx: px3b + 0.9, by: villaRoofY + 2.52, bz: tcz, sag: 0.06, step: 0.9, bulbSize: 1.30 },
          { ax: px3a - 0.9, ay: villaRoofY + 0.16, az: pz3a - 0.9, bx: px3a - 0.9, by: villaRoofY + 2.52, bz: tcz, sag: 0.06, step: 0.9, bulbSize: 1.30 },
          { ax: px3b + 0.9, ay: villaRoofY + 0.16, az: pz3a - 0.9, bx: px3b + 0.9, by: villaRoofY + 2.52, bz: tcz, sag: 0.06, step: 0.9, bulbSize: 1.30 },
        );
        // Real Dynamic PointLight Anchors bathing the 3-story Christmas pier villa in warm holiday light!
        christmasExtraLightAnchors.push(
          { x: tcx, y: y2Floor + 2.2, z: vz2 + 1.2, colorHex: 0xffd27d, baseIntensity: 26, distance: 36 },
          { x: tcx, y: villaRoofY + 1.5, z: tcz, colorHex: 0xffbe68, baseIntensity: 22, distance: 34 },
        );

        shelters.push({ x1: vx1, z1: vz1, x2: vx2, z2: vz2, roofY: villaRoofY, baseY: deckY });
        houses.push([vx1, vz1, vx2, vz2]);

        // Guaranteed High-Tier Waterfront Loot on ALL 3 FLOORS + Ocean Veranda!
        indoorLootSpots.push(
          [tcx, deckY + 0.22, tcz],
          [tcx, y2Floor + 0.18, tcz],
          [tcx, y3Floor + 0.18, tcz],
        );
        lajeLootSpots.push(
          [tcx - 2.6, y2Floor + 0.18, vz2 + 0.85],
          [tcx + 2.2, y3Floor + 0.18, pz3b + 0.75],
          [tcx + 3.4, deckY + 0.22, tcz + platD * 0.36],
        );
      }
      if (pierGlowGeos.length) {
        const mergedLanterns = mergeSimpleGeoms(pierGlowGeos);
        if (mergedLanterns) worldGroup.add(new THREE.Mesh(mergedLanterns, lanternMat));
      }
    }

    // 4. THREE AUTHENTIC BRAZILIAN FAVELAS (Bairro Alto, Serra & Porto — Real Tight Becos, Escadarias & Enterable 2-Story/3-Story Houses!)
    for (const fav of aIlhaData.favelas) {
      buildFavela(fav.x, fav.z, fav.spread, fav.y, true);
    }

    // 4B. TWIN MILITARY AIR BASES ("Base Aérea Militar" & "Base Aérea do Norte" — Runways, Curved-Arch Hangars, Control Towers, Fighter Jets & Helipads!)
    for (const mb of aIlhaData.militaryBases) {
      buildAirBase(mb.y, mb);
    }

    // 5. ALL ARCHITECTURAL LANDMARKS & STRUCTURES ACROSS ALL 4 SECTORS (100% chunk-batched!)
    {
      const lhGlowMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 2.6, roughness: 0.15 });
      const pushRot = (
        bucket: BucketKey,
        geo: THREE.BufferGeometry,
        lx: number,
        ly: number,
        lz: number,
        cx: number,
        cy: number,
        cz: number,
        yaw: number,
        hex: number,
      ) => {
        const cYaw = Math.cos(yaw);
        const sYaw = Math.sin(yaw);
        geo.rotateY(yaw);
        pushGeom(bucket, geo, cx + lx * cYaw + lz * sYaw, cy + ly, cz - lx * sYaw + lz * cYaw, hex);
      };

      for (const lot of aIlhaData.lots) {
        if (lot.kind === 'house') {
          buildHouse(lot.x, lot.z, lot.colorHex, lot.y, false, Boolean(lot.twoStory), true);
        } else if (lot.kind === 'hangar') {
          buildHangar2027(lot.x, lot.z, lot.w, lot.d, lot.h, lot.y, true);
        } else if (lot.kind === 'tower') {
          buildTower(lot.x, lot.z, lot.w, lot.d, lot.h, lot.y, true);
        } else if (lot.kind === 'warehouse') {
          buildWarehouse(lot.x, lot.z, lot.w, lot.d, lot.h, lot.colorHex, 0xd4dbe4, lot.y, true);
        } else if (lot.kind === 'hospital') {
          buildHospitalCentral(lot.x, lot.z, lot.y, true);
        } else if (lot.kind === 'container') {
          // Realistic stacked Shipping Containers in Porto Industrial (walkable tops + cover!)
          const stackTwo = Math.random() < 0.38;
          const cw = lot.rotY % Math.PI === 0 ? lot.w : lot.d;
          const cd = lot.rotY % Math.PI === 0 ? lot.d : lot.w;
          const ch = lot.h;
          const baseY = lot.y;
          addBox('iron', cw, ch, cd, lot.x, baseY + ch * 0.5, lot.z, lot.colorHex);
          addBox('iron', cw + 0.12, 0.22, cd + 0.12, lot.x, baseY + ch + 0.08, lot.z, 0x334155);
          const totalH = stackTwo ? ch * 2 : ch;
          if (stackTwo) {
            const topCol = [0x1d4ed8, 0xd97706, 0xb91c1c, 0x15803d][((lot.x + lot.z) | 0) & 3];
            addBox('iron', cw, ch, cd, lot.x, baseY + ch * 1.5, lot.z, topCol);
          }
          colliders.push([lot.x - cw * 0.5, lot.z - cd * 0.5, lot.x + cw * 0.5, lot.z + cd * 0.5, baseY + totalH]);
          roofs.push({
            x1: lot.x - cw * 0.5,
            z1: lot.z - cd * 0.5,
            x2: lot.x + cw * 0.5,
            z2: lot.z + cd * 0.5,
            topY: baseY + totalH + 0.1,
            minY: baseY + totalH - 0.8,
          });
          lajeLootSpots.push([lot.x, baseY + totalH + 0.16, lot.z]);
        } else if (lot.kind === 'crane') {
          // Multi-part Industrial Harbor Gantry Crane (Guindaste Portuário — chunk-batched!)
          for (const sx of [-2.4, 2.4]) {
            for (const sz of [-2.4, 2.4]) {
              pushRot('iron', new THREE.BoxGeometry(0.55, 8.5, 0.55), sx, 4.25, sz, lot.x, lot.y, lot.z, lot.rotY, 0x1e293b);
            }
          }
          pushRot('iron', new THREE.BoxGeometry(5.8, 0.65, 5.8), 0, 8.6, 0, lot.x, lot.y, lot.z, lot.rotY, 0x1e293b);
          pushRot('iron', new THREE.BoxGeometry(1.9, 13.5, 1.9), 0, 15.4, 0, lot.x, lot.y, lot.z, lot.rotY, 0xeab308);
          pushRot('iron', new THREE.BoxGeometry(2.6, 2.4, 3.0), 0, 17.5, 1.8, lot.x, lot.y, lot.z, lot.rotY, 0xeab308);
          pushRot('iron', new THREE.BoxGeometry(1.1, 1.1, 22.0), 0, 21.8, 6.2, lot.x, lot.y, lot.z, lot.rotY, 0xeab308);
          pushRot('iron', new THREE.BoxGeometry(2.4, 2.0, 3.2), 0, 21.4, -4.6, lot.x, lot.y, lot.z, lot.rotY, 0x1e293b);
          pushRot('iron', new THREE.CylinderGeometry(0.06, 0.06, 11.0, 5), 0, 16.0, 14.5, lot.x, lot.y, lot.z, lot.rotY, 0x334155);
          colliders.push([lot.x - 2.8, lot.z - 2.8, lot.x + 2.8, lot.z + 2.8, lot.y + 8.8]);
        } else if (lot.kind === 'silo') {
          // Industrial Refinery Silo Tank + Dome Cap (chunk-batched!)
          pushGeom('iron', new THREE.CylinderGeometry(3.4, 3.5, 9.6, 14), lot.x, lot.y + 4.8, lot.z, 0xdbeafe);
          pushGeom('iron', new THREE.SphereGeometry(3.4, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), lot.x, lot.y + 9.6, lot.z, 0x1e293b);
          pushGeom('iron', new THREE.CylinderGeometry(3.52, 3.52, 0.8, 14), lot.x, lot.y + 7.4, lot.z, 0xdc2626);
          colliders.push([lot.x - 3.6, lot.z - 3.6, lot.x + 3.6, lot.z + 3.6, lot.y + 10.5]);
        } else if (lot.kind === 'lighthouse') {
          // Iconic 32m Red & White Coastal Lighthouse ("Farol Coral") on Parte 4 · Ilha da Ponte!
          pushGeom('cement', new THREE.CylinderGeometry(4.8, 5.4, 3.2, 12), lot.x, lot.y + 1.6, lot.z, 0xf8fafc);
          const bandHex = [0xf8fafc, 0xdc2626, 0xf8fafc, 0xdc2626, 0xf8fafc, 0xdc2626];
          for (let bi = 0; bi < bandHex.length; bi++) {
            const rBot = 4.2 - bi * 0.34;
            const rTop = 4.2 - (bi + 1) * 0.34;
            pushGeom('cement', new THREE.CylinderGeometry(rTop, rBot, 4.1, 14), lot.x, lot.y + 3.2 + bi * 4.1 + 2.05, lot.z, bandHex[bi]);
          }
          pushGeom('iron', new THREE.CylinderGeometry(2.9, 2.6, 0.7, 14), lot.x, lot.y + 28.1, lot.z, 0x1e293b);
          const lanternMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 2.8, 12), lhGlowMat);
          lanternMesh.position.set(lot.x, lot.y + 29.8, lot.z);
          worldGroup.add(lanternMesh);
          pushGeom('iron', new THREE.ConeGeometry(2.25, 2.2, 12), lot.x, lot.y + 32.3, lot.z, 0xdc2626);
          colliders.push([lot.x - 4.8, lot.z - 4.8, lot.x + 4.8, lot.z + 4.8, lot.y + 32]);
        }
      }

      // Helipad Concrete Circles + Yellow "H" Markings for Helicopter Spawns (Cidade, Porto & Ilha da Ponte)
      for (const [hx, hz] of aIlhaData.helipads) {
        const hy = groundHeight(hx, hz);
        const padGeo = new THREE.CylinderGeometry(8.2, 8.6, 0.34, 18);
        pushGeom('cement', padGeo, hx, hy + 0.14, hz, 0x334155);
        addBox('iron', 1.1, 0.12, 6.2, hx - 2.2, hy + 0.34, hz, 0xfbbf24);
        addBox('iron', 1.1, 0.12, 6.2, hx + 2.2, hy + 0.34, hz, 0xfbbf24);
        addBox('iron', 4.4, 0.12, 1.1, hx, hy + 0.34, hz, 0xfbbf24);
      }

      // CRITICAL: Flush ALL A Ilha building, favela, warehouse, hospital, bridge, pier, crane, silo & lighthouse buckets + instanced detail/struct layers!
      flushBucket('roads', roadBucketMat, false);
      flushBucket('brick', brickBucketMat);
      flushBucket('favelaBrick', favelaBucketMat);
      flushBucket('cement', cementBucketMat);
      flushBucket('roof', roofBucketMat);
      flushBucket('iron', ironBucketMat);
      flushBucket('glass', glassBucketMat, false);
      registerInstBoxLayer('detail', detailIronBoxes, instUnitBoxGeo, ironBucketMat, false, 118, 118);
      registerInstBoxLayer('detail', detailGlassBoxes, instUnitBoxGeo, glassBucketMat, false, 118, 118);
      registerInstBoxLayer('detail', detailCementBoxes, instUnitBoxGeo, cementBucketMat, false, 118, 118);
      registerInstBoxLayer('struct', structIronBoxes, instUnitBoxGeo, ironBucketMat, true, 420, 420);
      registerInstBoxLayer('struct', structGlassBoxes, instUnitBoxGeo, glassBucketMat, false, 420, 420);
    }

    // 6. RICH MULTI-BIOME VEGETATION (Balanced for fast load & silky 60 FPS across Android, iOS & PC!)
    for (let i = 0, fn = 0; i < 3600 && fn < 480; i++) {
      const x = rnd(-H + 22, H - 22);
      const z = rnd(-H + 22, H - 22);
      const gy = groundHeight(x, z);
      if (gy < 1.35 || gy > 24.5) continue;
      if (!isFreeGround(x, z, 3.0)) continue;
      const sec = aIlhaData.getSectorAt(x, z);
      const moist = aIlhaData.getMoisture(x, z);
      const chance = sec === 1 ? 0.82 : sec === 3 ? 0.26 : moist > 0.52 ? 0.38 : 0.13;
      if (Math.random() > chance) continue;
      fn++;
      const s2 = rnd(0.95, 1.72);
      const ry = rnd(0, 6.28);
      colliders.push([x - 0.5, z - 0.5, x + 0.5, z + 0.5, gy + 4.5]);
      TL.t.push([x, 1.65 * s2, z, s2, s2 * 1.1, s2, ry, hc(rnd(24, 34), 0.36, rnd(0.36, 0.52))]);
      treePositions.push([x, gy + 1.65 * s2, z]);
      const isPine = sec === 1 || gy > 10.5 || fn % 3 === 0;
      if (isPine) {
        const ph = rnd(106, 138);
        TL.p1.push([x, 3.65 * s2, z, s2 * 1.04, s2 * 1.06, s2 * 1.04, ry, hc(ph, 0.44, rnd(0.34, 0.48))]);
        TL.p2.push([x, 5.55 * s2, z, s2 * 1.04, s2 * 1.06, s2 * 1.04, ry + 0.65, hc(ph + 4, 0.46, rnd(0.40, 0.54))]);
        TL.p3.push([x, 7.25 * s2, z, s2 * 1.02, s2 * 1.04, s2 * 1.02, ry + 1.3, hc(ph + 7, 0.48, rnd(0.46, 0.62))]);
      } else {
        const gh2 = rnd(94, 132);
        TL.b1.push([x, 4.8 * s2, z, s2 * 1.14, s2, s2 * 1.14, ry, hc(gh2, 0.52, rnd(0.56, 0.78))]);
        TL.b2.push([x + 0.72 * s2, 6.5 * s2, z - 0.42 * s2, s2 * 0.94, s2 * 0.92, s2 * 0.94, ry + 1.15, hc(gh2 + 4, 0.5, rnd(0.64, 0.86))]);
      }
      if (fn % 6 === 0) {
        bushes.push({ x: x + 2.1, z: z - 1.4 });
        TL.bu.push([x + 2.1, 0.9, z - 1.4, 1.24, 1.02, 1.24, rnd(0, 6), hc(rnd(94, 132), 0.48, rnd(0.54, 0.76))]);
      }
    }

    // Coastal Coconut Palms lining all golden sandy beaches (0.4m .. 2.3m elevation) & Parte 4 · Ilha da Ponte!
    for (let i = 0, pn = 0; i < 2400 && pn < 125; i++) {
      const x = rnd(-H + 18, H - 18);
      const z = rnd(-H + 18, H - 18);
      const gy = groundHeight(x, z);
      if (gy < 0.42 || gy > 2.45) continue;
      if (!isFreeGround(x, z, 2.8)) continue;
      pn++;
      const s2 = rnd(0.88, 1.42);
      const ry = rnd(0, 6.28);
      colliders.push([x - 0.42, z - 0.42, x + 0.42, z + 0.42, gy + 4.3]);
      PL.t.push([x, 3.2 * s2, z, s2, s2, s2, ry, hc(rnd(28, 38), 0.32, rnd(0.60, 0.78))]);
    }

    // Scenic Serra Alta & Coastal Granite Boulders (with solid colliders)
    for (let i = 0, rn = 0; i < 380 && rn < 92; i++) {
      const rx = rnd(-H + 20, H - 20);
      const rz = rnd(-H + 20, H - 20);
      const gy = groundHeight(rx, rz);
      if (gy < 0.25) continue;
      if (!isFreeGround(rx, rz, 2.6)) continue;
      rn++;
      const k = rnd(0.8, 2.5);
      TL.ro.push([rx, 0.36 * k, rz, k * 1.22, k * 0.8, k, rnd(0, 6), gy > 13 ? 0x6b7280 : 0x818a91]);
      colliders.push([rx - k * 0.78, rz - k * 0.68, rx + k * 0.78, rz + k * 0.68, gy + k * 0.95]);
    }

    // Tactical Concealment Bushes across open meadows
    for (let i = 0, bn = 0; i < 650 && bn < 95; i++) {
      const x = rnd(-H + 24, H - 24);
      const z = rnd(-H + 24, H - 24);
      const gy = groundHeight(x, z);
      if (gy < 1.1 || !isFreeGround(x, z, 3.2)) continue;
      bn++;
      bushes.push({ x, z });
      for (const o of [[0, 0], [1.0, 0.5], [-0.85, 0.65]]) {
        TL.bu.push([x + o[0], 0.88, z + o[1], 1.15, 0.92, 1.15, rnd(0, 6), hc(rnd(94, 130), 0.48, rnd(0.60, 0.82))]);
      }
    }

    buildSpatialIndex();

    // Meadow understory shrubs, ferns, and wildflowers (3D grass blades handled by dynamic UE5 grass field)
    for (let i = 0, n = 0; i < 3200 && n < 720; i++) {
      const x = rnd(-H + 18, H - 18);
      const z = rnd(-H + 18, H - 18);
      const gy = groundHeight(x, z);
      if (gy < 1.35 || gy > 19.5) continue;
      if (aIlhaData.isOnRoadMask(x, z) || pointBlocked(x, gy + 0.5, z, 0.6)) continue;
      n++;
      const sk = rnd(0.92, 1.75);
      SHRUB.push([x + rnd(-0.6, 0.6), 0, z + rnd(-0.6, 0.6), sk, sk * rnd(0.9, 1.4), sk, rnd(0, 6.28), hc(rnd(70, 104), 0.3, rnd(0.42, 0.66))]);
      if (n % 6 === 0) FN.push([x, 0.14, z, rnd(0.85, 1.5), 0.52, rnd(0.85, 1.5), rnd(0, 6), hc(rnd(78, 108), 0.36, rnd(0.22, 0.34))]);
      if (n % 10 === 0) {
        const k = rnd(0.86, 1.65);
        FW.push([x + 0.3, 0.42 * k, z, k * 0.82, k * 0.82, k * 0.82, 0, [0xe8dc96, 0xd9a87a, 0xe8e2d5, 0xd4c898][n % 4]]);
      }
    }
  } else {
    buildSpatialIndex();
  }

  // UE5 Realistic Tree Bark PBR (deep fissures, root moss, normal/roughness) + Real Botanical Alpha-Cutout Leaf Clusters & SSS Wind Shader!
  const ue5BarkPbr = getUe5BarkPbrMaps(maxAniso);
  const barkMat = new THREE.MeshStandardMaterial({
    map: ue5BarkPbr.map,
    normalMap: ue5BarkPbr.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: ue5BarkPbr.roughnessMap,
    color: 0xffffff,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.34,
  });

  const leavesTex = getFortniteTexture('leaves', maxAniso, 2, 2);

  // Lightweight vertex-only wind sway for opaque distant LOD1 silhouettes & bushes (ZERO alpha-discard overdraw beyond 48m!)
  const applyCanopyWindShader = (mat: THREE.MeshStandardMaterial, key: string, amp: number) => {
    mat.customProgramCacheKey = () => `${key}-lite-v1`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFoliageTime = foliageUniforms.uFoliageTime;
      shader.uniforms.uWindStrength = foliageUniforms.uWindStrength;
      shader.vertexShader = `uniform float uFoliageTime;\nuniform float uWindStrength;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          float cPhase = instanceMatrix[3][0] * 0.19 + instanceMatrix[3][2] * 0.23;
        #else
          float cPhase = position.x * 0.35 + position.z * 0.35;
        #endif
        float leafFlutter = sin(uFoliageTime * 1.85 + cPhase + position.y * 0.5) * ${amp.toFixed(3)} * uWindStrength;
        transformed.x += leafFlutter;
        transformed.z += leafFlutter * 0.72;
        `,
      );
    };
    return mat;
  };

  // Shared live sun direction uniform (also bound to skyUniforms.sd so day/night sun updates drive UE5 leaf SSS translucency!)
  const sharedSunDirUniform = { value: new THREE.Vector3(0, 1, 0) };

  // UE5 Photorealistic Botanical Foliage Materials (Real veined leaves, conifer needles & pinnate palm fronds + Backlit Sun SSS!)
  // Used across BOTH LOD0 & lightweight crossed-card LOD1 so ZERO primitive sphere/cone trees appear at ANY distance!
  const ue5BroadleafMaps = getUe5BroadleafClusterMaps(maxAniso);
  const ue5PineMaps = getUe5PineBoughMaps(maxAniso);
  const ue5PalmMaps = getUe5PalmFrondMaps(maxAniso);

  const leafCanopyMat = buildUe5FoliageMaterial(
    ue5BroadleafMaps,
    foliageUniforms,
    sharedSunDirUniform,
    { key: 'broadleaf', color: 0xffffff, swayAmp: 0.115, sssTint: [0.46, 0.82, 0.16], alphaTest: 0.42 },
  );
  const pineCanopyMat = buildUe5FoliageMaterial(
    ue5PineMaps,
    foliageUniforms,
    sharedSunDirUniform,
    { key: 'pine', color: 0xf0faf2, swayAmp: 0.085, sssTint: [0.24, 0.64, 0.22], alphaTest: 0.38 },
  );
  const palmFrondMat = buildUe5FoliageMaterial(
    ue5PalmMaps,
    foliageUniforms,
    sharedSunDirUniform,
    { key: 'palm', color: 0xffffff, swayAmp: 0.13, sssTint: [0.54, 0.86, 0.18], alphaTest: 0.38 },
  );
  const bananaFrondMat = buildUe5FoliageMaterial(
    ue5PalmMaps,
    foliageUniforms,
    sharedSunDirUniform,
    { key: 'banana', color: 0xdff7b8, swayAmp: 0.11, sssTint: [0.52, 0.84, 0.18], alphaTest: 0.36 },
  );
  // Ultra-lightweight UE5 LOD1 materials (real botanical alpha-cutout textures, ZERO normalMap/SSS shader cost beyond ~58m!)
  const leafLod1Mat = buildUe5FoliageLod1Material(ue5BroadleafMaps, { color: 0xffffff, alphaTest: 0.44 });
  const pineLod1Mat = buildUe5FoliageLod1Material(ue5PineMaps, { color: 0xf0faf2, alphaTest: 0.42 });
  const palmLod1Mat = buildUe5FoliageLod1Material(ue5PalmMaps, { color: 0xffffff, alphaTest: 0.42 });
  const bananaLod1Mat = buildUe5FoliageLod1Material(ue5PalmMaps, { color: 0xdff7b8, alphaTest: 0.40 });
  const bushLod1Mat = buildUe5FoliageLod1Material(ue5BroadleafMaps, { color: 0xf2fce8, alphaTest: 0.44 });

  // UE5 Interactive Ground Bush Material (Real botanical veined leaf sprigs + wind sway + player/vehicle parting!)
  const buildUe5GroundFoliageMat = (
    maps: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture },
    key: string,
    swayScale: number,
    tintHex = 0xffffff,
  ) => {
    const mat = new THREE.MeshStandardMaterial({
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(0.68, 0.68),
      color: tintHex,
      alphaTest: 0.40,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.35,
    });
    mat.customProgramCacheKey = () => `${key}-ue5-ground-v2`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFoliageTime = foliageUniforms.uFoliageTime;
      shader.uniforms.uWindStrength = foliageUniforms.uWindStrength;
      shader.uniforms.uPlayerPos = foliageUniforms.uPlayerPos;
      shader.uniforms.uVehiclePos = foliageUniforms.uVehiclePos;
      shader.vertexShader =
        `uniform float uFoliageTime;\nuniform float uWindStrength;\nuniform vec3 uPlayerPos;\nuniform vec4 uVehiclePos;\n` +
        shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 iWorld = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float fPhase = iWorld.x * 0.37 + iWorld.z * 0.43;
        #else
          vec3 iWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
          float fPhase = position.x * 0.5 + position.z * 0.5;
        #endif
        float tipMask = clamp(position.y * 1.15, 0.0, 1.0);
        float tipSq = tipMask * tipMask;
        float gustTotal = sin(uFoliageTime * 2.25 + fPhase) * 0.11 * ${swayScale.toFixed(2)} * uWindStrength;
        transformed.x += gustTotal * tipSq;
        transformed.z += gustTotal * 0.72 * tipSq;

        vec2 toBlade = iWorld.xz - uPlayerPos.xz;
        float pDist = length(toBlade);
        float pPush = (1.0 - smoothstep(0.25, 2.1, pDist)) * smoothstep(2.4, 0.45, abs(iWorld.y - uPlayerPos.y));
        vec2 pushDir = toBlade / max(pDist, 0.001);
        transformed.x += pushDir.x * pPush * 0.65 * tipSq;
        transformed.z += pushDir.y * pPush * 0.65 * tipSq;
        transformed.y -= pPush * 0.28 * tipSq;

        if (uVehiclePos.w > 0.1) {
          vec2 toVeh = iWorld.xz - uVehiclePos.xz;
          float vDist = length(toVeh);
          float vPush = (1.0 - smoothstep(0.4, uVehiclePos.w, vDist)) * smoothstep(3.0, 0.6, abs(iWorld.y - uVehiclePos.y));
          vec2 vDir = toVeh / max(vDist, 0.001);
          transformed.x += vDir.x * vPush * 0.85 * tipSq;
          transformed.z += vDir.y * vPush * 0.85 * tipSq;
          transformed.y -= vPush * 0.42 * tipSq;
        }
        `,
      );
    };
    return mat;
  };

  const wildWeedMat = buildUe5GroundFoliageMat(ue5BroadleafMaps, 'wild-bush-ue5', 0.72, 0xf2fce8);
  const fernFoliageMat = buildUe5GroundFoliageMat(ue5PalmMaps, 'forest-fern-ue5', 0.85, 0xd8f2c2);
  void leavesTex;
  void applyCanopyWindShader;

  // UE5 Sculpted Bark Trunks (flared buttress roots + organic taper + 4 Y-forked primary branches) + Curved Ringed Palm Trunks!
  const ue5TreeTrunkGeo = buildUe5SculptedTrunkGeo();
  const ue5PalmTrunkGeo = buildUe5PalmTrunkGeo();
  const ue5TrunkLod1Geo = buildUe5TrunkLod1Geo();
  const forestTrunks: number[][] = [];
  const palmTrunks: number[][] = [];
  const palmCrowns: number[][] = [];
  for (let i = 0; i < PL.t.length; i++) {
    const a = PL.t[i];
    const ry = a[6];
    const s2 = a[3];
    palmTrunks.push([a[0], a[1], a[2], s2 * 0.92, a[4] * 6.4, a[5] * 0.92, ry, a[7]]);
    // Offset crown cleanly onto the gracefully bowed top of the UE5 curved palm trunk
    const topLeanX = Math.cos(ry) * 0.14 * s2 + Math.sin(ry) * 0.06 * s2;
    const topLeanZ = -Math.sin(ry) * 0.14 * s2 + Math.cos(ry) * 0.06 * s2;
    palmCrowns.push([a[0] + topLeanX, 6.32 * a[4], a[2] + topLeanZ, s2, a[4], a[5], ry, 0xffffff]);
  }
  for (let i = 0; i < TL.t.length; i++) {
    const a = TL.t[i];
    forestTrunks.push([a[0], a[1], a[2], a[3] * 1.18, a[4] * 3.45, a[5] * 1.18, a[6], a[7]]);
  }
  for (let i = 0; i < bananaTrunkTransforms.length; i++) {
    palmTrunks.push(bananaTrunkTransforms[i]);
  }

  // 2. Unified Pine Canopy (all 4 conifer tiers with UE5 drooping needle-bough whorls!)
  const unifiedPineCanopy: number[][] = [];
  const pineTierGroups: [number[][], number][] = [
    [TL.p1, 2.9],
    [TL.p2, 2.35],
    [TL.p3, 1.75],
    [TL.p4, 1.15],
  ];
  for (let gIdx = 0; gIdx < pineTierGroups.length; gIdx++) {
    const [arr, rScale] = pineTierGroups[gIdx];
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      unifiedPineCanopy.push([a[0], a[1], a[2], a[3] * rScale, a[4] * rScale, a[5] * rScale, a[6], a[7]]);
    }
  }

  // 3. Unified Broadleaf Canopy (layered UE5 real-leaf sprig crowns!)
  const unifiedBroadleafCanopy: number[][] = [];
  for (let i = 0; i < TL.b1.length; i++) unifiedBroadleafCanopy.push(TL.b1[i]);
  for (let i = 0; i < TL.b2.length; i++) {
    const a = TL.b2[i];
    unifiedBroadleafCanopy.push([a[0], a[1], a[2], a[3] * 0.78, a[4] * 0.78, a[5] * 0.78, a[6], a[7]]);
  }
  for (let i = 0; i < TL.bu.length; i++) {
    const a = TL.bu[i];
    unifiedBroadleafCanopy.push([a[0], a[1], a[2], a[3] * 0.46, a[4] * 0.46, a[5] * 0.46, a[6], a[7]]);
  }

  // 100% UE5 Realistic Trees & Botanical Foliage at EVERY distance (LOD0 full 3D PBR/SSS -> LOD1 ultra-light Lambert botanical cards!)
  inst(ue5TreeTrunkGeo, forestTrunks, false, barkMat, ue5TrunkLod1Geo, 64, 275, 'veg', false, true);
  inst(ue5PalmTrunkGeo, palmTrunks, false, barkMat, ue5TrunkLod1Geo, 62, 275, 'veg', false, true);
  inst(buildUe5PalmCrownGeo(), palmCrowns, false, palmFrondMat, buildUe5PalmLod1Geo(), 60, 270, 'veg', false, true, palmLod1Mat);
  inst(buildUe5PineWhorlGeo(1.0), unifiedPineCanopy, false, pineCanopyMat, buildUe5PineLod1Geo(1.0), 60, 270, 'veg', false, true, pineLod1Mat);
  inst(buildUe5BroadleafCrownGeo(1.0), unifiedBroadleafCanopy, false, leafCanopyMat, buildUe5BroadleafLod1Geo(1.0), 58, 260, 'veg', false, true, leafLod1Mat);

  if (bananaCrownTransforms.length > 0) {
    inst(buildUe5PalmCrownGeo(), bananaCrownTransforms, false, bananaFrondMat, buildUe5PalmLod1Geo(), 48, 210, 'veg', false, true, bananaLod1Mat);
  }

  const shrubInstanced = inst(buildUe5BushGeo(), SHRUB, false, wildWeedMat, buildUe5BushLod1Geo(), 34, 88, 'shrub', false, true, bushLod1Mat);
  // Micro-scatter wildflowers & UE5 botanical ferns (automatically skipped on mid-range/entry Android & iOS)
  inst(new THREE.SphereGeometry(0.13, 5, 4), FW, false, sharedFlatNatureMat, null, 30, 30, 'shrub', true);
  inst(buildUe5FernGeo(), FN, false, fernFoliageMat, null, 38, 38, 'shrub', true, true);
  inst(new THREE.DodecahedronGeometry(1), TL.ro, false, sharedFlatNatureMat, new THREE.OctahedronGeometry(1, 0), 42, 165, 'veg');

  // Register river & lake reeds into the Quadtree + Frustum Culling manager
  if (lakeReedTransforms.length > 0) {
    for (let b = 0; b < 5; b++) {
      const stalk = new THREE.ConeGeometry(0.055, 1.35, 4);
      stalk.translate(Math.cos(b * 1.25) * 0.18, 0.65, Math.sin(b * 1.25) * 0.18);
      stalk.rotateZ((b - 2) * 0.08);
      lakeReedGeoParts.push(stalk);
    }
    const reedGeo = mergeSimpleGeoms(lakeReedGeoParts);
    const reedLod1Geo = new THREE.ConeGeometry(0.2, 1.35, 3);
    reedLod1Geo.translate(0, 0.65, 0);
    const reedMat = new THREE.MeshStandardMaterial({ color: 0x4f7d32, roughness: 0.85 });
    reedMat.customProgramCacheKey = () => 'lake-reeds-bend-v1';
    reedMat.onBeforeCompile = (shader) => {
      shader.uniforms.uFoliageTime = foliageUniforms.uFoliageTime;
      shader.uniforms.uWindStrength = foliageUniforms.uWindStrength;
      shader.uniforms.uPlayerPos = foliageUniforms.uPlayerPos;
      shader.uniforms.uVehiclePos = foliageUniforms.uVehiclePos;
      shader.vertexShader =
        `uniform float uFoliageTime;\nuniform float uWindStrength;\nuniform vec3 uPlayerPos;\nuniform vec4 uVehiclePos;\n` +
        shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 rWorld = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 rWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif
        float rTip = clamp(position.y / 1.35, 0.0, 1.0);
        float rTipSq = rTip * rTip;
        float rWave = sin(uFoliageTime * 2.1 + rWorld.x * 0.24 + rWorld.z * 0.19) * 0.14 * uWindStrength;
        transformed.x += rWave * rTipSq;
        vec2 rToP = rWorld.xz - uPlayerPos.xz;
        float rDist = length(rToP);
        float rPush = (1.0 - smoothstep(0.25, 2.1, rDist)) * smoothstep(2.6, 0.4, abs(rWorld.y - uPlayerPos.y));
        transformed.xz += (rToP / max(rDist, 0.001)) * rPush * 0.72 * rTipSq;
        transformed.y -= rPush * 0.25 * rTipSq;
        `,
      );
    };
    const reedList: number[][] = lakeReedTransforms.map(([rx, rz, sc]) => [
      rx,
      0.03,
      rz,
      sc,
      sc,
      sc,
      rnd(0, 6.28),
      0xffffff,
    ]);
    inst(reedGeo, reedList, false, reedMat, reedLod1Geo, 46, 135, 'shrub');
  }

  // Ziplines (distance & airborne-culled so steel cables NEVER streak black lines across the island from the airplane!)
  const ziplineVisuals: Array<{ cx: number; cy: number; cz: number; r: number; group: THREE.Group }> = [];
  if (ZQ.length > 0) {
    const zipPoleGeo = new THREE.CylinderGeometry(0.35, 0.35, 1.0, 8);
    const zipPoleMat = new THREE.MeshStandardMaterial({ color: 0x90a4ae, roughness: 0.4, metalness: 0.6 });
    const zipBeaconGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.22, 10);
    const zipBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.3,
      metalness: 0.4,
    });
    const zipCableMat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.72 });
    for (const q of ZQ) {
      const ya = groundHeight(q[0], q[1]) + 9.5;
      const yb = groundHeight(q[2], q[3]) + 4.5;
      const a: [number, number, number] = [q[0], ya, q[1]];
      const b: [number, number, number] = [q[2], yb, q[3]];
      ziplines.push({ a, b });
      const zGroup = new THREE.Group();
      for (const p of [a, b]) {
        const m = new THREE.Mesh(zipPoleGeo, zipPoleMat);
        m.position.set(p[0], p[1] * 0.5, p[2]);
        m.scale.set(1, p[1], 1);
        m.castShadow = false;
        zGroup.add(m);
        const cap = new THREE.Mesh(zipBeaconGeo, zipBeaconMat);
        cap.position.set(p[0], p[1] + 0.14, p[2]);
        zGroup.add(cap);
      }
      zGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]),
          zipCableMat,
        ),
      );
      worldGroup.add(zGroup);
      const cx = (a[0] + b[0]) * 0.5;
      const cy = (a[1] + b[1]) * 0.5;
      const cz = (a[2] + b[2]) * 0.5;
      const r = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 0.5 + 8;
      ziplineVisuals.push({ cx, cy, cz, r, group: zGroup });
    }
  }

  // =========================================================================
  // FREE FIRE MAX MAP UPGRADE: Tactical Jump Pads (Catapultas) & Vending Machines
  // =========================================================================
  const jumpPads: JumpPadDef[] = [];
  const vendingMachines: VendingMachineDef[] = [];

  if (!isClash) {
    const rawJumpPads: Array<[string, number, number, number, number, number, number, string]> = isBermuda
      ? [
          ['jp_peak', 54, -22, -0.78, 0.62, 30, 21.5, 'Catapulta Peak → Clock Tower'],
          ['jp_clock', -112, 48, 0.85, -0.52, 29, 20.5, 'Catapulta Clock Tower → Peak'],
          ['jp_factory', 92, 342, -0.65, -0.76, 30, 21.0, 'Catapulta Factory → Bimasakti'],
          ['jp_mill', 462, -425, -0.72, 0.69, 31, 22.0, 'Catapulta Mill → Riverside'],
          ['jp_pochinok', -125, 318, 0.62, -0.78, 29, 20.5, 'Catapulta Pochinok → Centro'],
        ]
      : isNovoRecomeco
        ? [
            ['jp_nr_city', 12, -32, -0.82, 0.57, 30, 21.0, 'Catapulta Cidade → Morro'],
            ['jp_nr_favela', -258, 12, 0.92, -0.39, 31, 22.0, 'Catapulta Favela → Centro'],
            ['jp_nr_porto', 22, 392, 0.12, -0.99, 30, 21.0, 'Catapulta Porto Sul → Cidade'],
            ['jp_nr_delegacia', 198, 134, -0.76, -0.65, 29, 20.5, 'Catapulta Delegacia → Centro'],
          ]
        : isAIlha && aIlhaData
          ? (() => {
              const jps: Array<[string, number, number, number, number, number, number, string]> = [];
              const picks = aIlhaData.pois.filter((p) => p.major).slice(0, 5);
              picks.forEach((p, idx) => {
                const target = picks[(idx + 1) % picks.length];
                const dx = target.wx - p.wx;
                const dz = target.wz - p.wz;
                const d = Math.hypot(dx, dz) || 1;
                jps.push([
                  `jp_ilha_${idx}`,
                  p.wx + (dx / d) * 18,
                  p.wz + (dz / d) * 18,
                  dx / d,
                  dz / d,
                  31,
                  22.0,
                  `Catapulta ${p.name} → ${target.name}`,
                ]);
              });
              return jps;
            })()
          : [
              ['jp_tr_oeste', -138, -14, 0.98, 0.16, 31, 21.5, 'Catapulta Vila Oeste → Leste'],
              ['jp_tr_leste', 138, 22, -0.98, -0.18, 31, 21.5, 'Catapulta Vila Leste → Oeste'],
              ['jp_tr_porto_w', -182, 208, 0.88, -0.47, 30, 21.0, 'Catapulta Porto Oeste → Ponte'],
              ['jp_tr_norte', -28, -162, 0.86, 0.51, 30, 21.0, 'Catapulta Ponte Norte → Rio'],
            ];

    const jpBaseGeo = new THREE.CylinderGeometry(1.85, 2.25, 0.34, 16);
    const jpRingGeo = new THREE.TorusGeometry(1.58, 0.11, 8, 24);
    jpRingGeo.rotateX(Math.PI / 2);
    const jpCoreGeo = new THREE.CylinderGeometry(1.18, 1.32, 0.12, 16);
    const jpArrowGeo = new THREE.ConeGeometry(0.45, 0.95, 4);
    jpArrowGeo.rotateX(Math.PI / 2);

    const jpBaseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 });
    const jpGlowMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.25,
    });
    const jpAmberMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.15,
      roughness: 0.3,
      metalness: 0.3,
    });

    const jpBeamGeo = new THREE.CylinderGeometry(0.42, 1.35, 22, 12, 1, true);
    const jpBeamMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const jpHaloRingGeo = new THREE.TorusGeometry(1.42, 0.06, 6, 20);
    jpHaloRingGeo.rotateX(Math.PI / 2);

    for (const [id, x, z, dirX, dirZ, launchSpeed, launchVy, label] of rawJumpPads) {
      const y = Math.max(0.02, groundHeight(x, z));
      const dLen = Math.hypot(dirX, dirZ) || 1;
      jumpPads.push({ id, x, y, z, dirX: dirX / dLen, dirZ: dirZ / dLen, launchSpeed, launchVy, label });

      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      const base = new THREE.Mesh(jpBaseGeo, jpBaseMat);
      base.position.y = 0.17;
      grp.add(base);
      const core = new THREE.Mesh(jpCoreGeo, jpGlowMat);
      core.position.y = 0.35;
      grp.add(core);
      const ring = new THREE.Mesh(jpRingGeo, jpAmberMat);
      ring.position.y = 0.44;
      grp.add(ring);
      const arrow = new THREE.Mesh(jpArrowGeo, jpAmberMat);
      arrow.position.set((dirX / dLen) * 1.15, 0.56, (dirZ / dLen) * 1.15);
      arrow.rotation.y = Math.atan2(dirX, dirZ);
      grp.add(arrow);
      const beam = new THREE.Mesh(jpBeamGeo, jpBeamMat);
      beam.position.y = 11.4;
      grp.add(beam);
      const halo = new THREE.Mesh(jpHaloRingGeo, jpGlowMat);
      halo.position.y = 3.2;
      grp.add(halo);
      worldGroup.add(grp);
    }

    const rawVendings: Array<[string, number, number, number, string]> = isBermuda
      ? [
          ['vm_clock', -126, 26, 0.4, 'Clock Tower'],
          ['vm_peak', 68, -42, -0.6, 'Peak'],
          ['vm_bima', -24, 162, 1.2, 'Bimasakti Strip'],
          ['vm_factory', 102, 355, 2.4, 'Factory'],
          ['vm_pochinok', -138, 336, 0.2, 'Pochinok'],
          ['vm_mill', 480, -445, -1.4, 'Mill'],
        ]
      : isNovoRecomeco
        ? [
            ['vm_nr_city', 28, -22, 0.2, 'Cidade Central'],
            ['vm_nr_favela', -282, 18, 1.3, 'Favela do Morro'],
            ['vm_nr_delegacia', 214, 140, -0.9, 'Delegacia Central'],
            ['vm_nr_porto', 28, 412, 3.0, 'Porto Sul'],
            ['vm_nr_vila', 352, -18, -1.5, 'Vila Leste'],
          ]
        : isAIlha && aIlhaData
          ? aIlhaData.pois
              .filter((p) => p.major)
              .slice(0, 6)
              .map((p, idx) => [`vm_ilha_${idx}`, p.wx + 12, p.wz - 10, idx * 0.9, p.name] as [string, number, number, number, string])
          : [
              ['vm_tr_oeste', -164, -18, 1.2, 'Vila Oeste'],
              ['vm_tr_leste', 164, 18, -1.2, 'Vila Leste'],
              ['vm_tr_porto_w', -204, 212, 0.6, 'Porto Oeste'],
              ['vm_tr_porto_e', 204, 218, -0.6, 'Porto Leste'],
            ];

    const vmBodyGeo = new THREE.BoxGeometry(1.42, 2.35, 1.05);
    const vmScreenGeo = new THREE.PlaneGeometry(0.96, 1.18);
    const vmSignGeo = new THREE.BoxGeometry(1.36, 0.34, 0.26);
    const vmBeamGeo = new THREE.CylinderGeometry(0.28, 0.92, 26, 10, 1, true);
    const vmHoloGeo = new THREE.OctahedronGeometry(0.46, 0);
    const vmBodyMat = new THREE.MeshStandardMaterial({ color: 0x0f2547, roughness: 0.38, metalness: 0.68 });
    const vmScreenMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.2,
    });
    const vmSignMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.45,
      roughness: 0.25,
      metalness: 0.4,
    });
    const vmBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.20,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    for (const [id, x, z, rotY, locationName] of rawVendings) {
      const y = Math.max(0.02, groundHeight(x, z));
      vendingMachines.push({ id, x, y, z, rotY, locationName });

      const vg = new THREE.Group();
      vg.position.set(x, y, z);
      vg.rotation.y = rotY;
      const body = new THREE.Mesh(vmBodyGeo, vmBodyMat);
      body.position.y = 1.18;
      vg.add(body);
      const scr = new THREE.Mesh(vmScreenGeo, vmScreenMat);
      scr.position.set(0, 1.32, 0.54);
      vg.add(scr);
      const sign = new THREE.Mesh(vmSignGeo, vmSignMat);
      sign.position.set(0, 2.52, 0.22);
      vg.add(sign);
      const vBeam = new THREE.Mesh(vmBeamGeo, vmBeamMat);
      vBeam.position.y = 15.2;
      vg.add(vBeam);
      const holo = new THREE.Mesh(vmHoloGeo, vmSignMat);
      holo.position.y = 3.55;
      vg.add(holo);
      worldGroup.add(vg);
      const vmCol: ColliderBox = Object.assign([x - 0.74, z - 0.56, x + 0.74, z + 0.56, y + 2.36] as [number, number, number, number, number], {
        minY: y,
      });
      colliders.push(vmCol);
    }
  }

  // Open ocean horizon (outer mountain ring removed)

  // Sky canvas & atmospheric sky dome (no hard floating sun/moon orb)
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 2;
  skyCanvas.height = 256;
  const skyTexture = new THREE.CanvasTexture(skyCanvas);
  skyTexture.colorSpace = THREE.SRGBColorSpace;

  const skyUniforms = {
    top: { value: new THREE.Color(0x2f7bd1) },
    mid: { value: new THREE.Color(0x9fd0f0) },
    bot: { value: new THREE.Color(0xdff0fa) },
    sd: sharedSunDirUniform,
    tm: { value: 0 },
    cover: { value: 0.45 },
    night: { value: 0 },
    uLightning: { value: 0 },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(120, 28, 14),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      depthFunc: THREE.LessEqualDepth,
      fog: false,
      vertexShader: 'varying vec3 v;void main(){v=normalize(position);vec4 pos=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=pos.xyww;}',
      fragmentShader: `precision mediump float;
varying vec3 v;uniform vec3 top,mid,bot,sd;uniform float tm,cover,night,uLightning;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}
float fb(vec2 p){float a=.54,s=0.;mat2 m=mat2(0.80,0.60,-0.60,0.80);for(int i=0;i<3;i++){s+=a*ns(p);p=m*p*2.04+vec2(13.7,7.3);a*=.48;}return s;}
void main(){
  vec3 d=normalize(v);
  vec3 sunDir=normalize(sd);
  float h=d.y;
  float sunEl=clamp(sunDir.y,-0.25,1.0);
  float sunsetBand=smoothstep(0.52,-0.04,sunEl)*(1.-night);

  // Engine 6 Physical Rayleigh Atmosphere + Aerial Horizon Scattering
  float horizonCurve=pow(1.-clamp(h,0.,1.),3.0);
  vec3 c=mix(bot,mid,smoothstep(-0.08,0.22,h));
  c=mix(c,top,smoothstep(0.18,0.88,h));
  c=mix(c,mix(bot,vec3(1.0,0.70,0.42),sunsetBand*0.72),horizonCurve*0.34*(1.-night*0.65));

  // Mie Forward Scattering, Solar Corona & Crepuscular Sunbeams (God-Rays)
  float s=max(dot(d,sunDir),0.);
  if(sunsetBand>0.02){
    vec2 dHoriz=normalize(vec2(d.x,d.z)+vec2(0.0001));
    vec2 sHoriz=normalize(vec2(sunDir.x,sunDir.z)+vec2(0.0001));
    float horizonGlow=exp(-abs(h)*5.8)*pow(max(dot(dHoriz,sHoriz),0.),2.1);
    c+=vec3(1.0,0.48,0.16)*(horizonGlow*0.78*sunsetBand);
  }
  if(night<0.98){
    float sunDisc=smoothstep(0.9982,0.9995,s)*(1.-cover*0.62);
    float godRays=s>0.32?(0.5+0.5*sin(atan(d.y-sunDir.y,dot(cross(vec3(0.,1.,0.),sunDir),d))*11.0+tm*0.18))*pow(s,5.8)*smoothstep(0.0,0.42,h)*(0.28+0.58*cover):0.0;
    vec3 sunTone=mix(vec3(1.0,0.94,0.80),vec3(1.0,0.72,0.38),sunsetBand*0.75);
    c+=sunTone*(pow(s,6.5)*0.28+pow(s,52.)*0.46+sunDisc*1.85+godRays*0.26)*(1.-night);
  }

  // Crisp Lunar Disc & Atmospheric Moonlight Halo
  if(night>0.01){
    float m=max(dot(d,-sunDir),0.);
    float moonDisc=smoothstep(0.9986,0.9994,m);
    c+=vec3(0.64,0.78,1.0)*(pow(m,12.)*0.18+pow(m,90.)*0.28+moonDisc*1.05)*night;
  }

  if(h>0.01){
    // High-altitude wispy cirrus streaks (single lightweight noise tap)
    vec2 uvHi=d.xz/(h+0.24)*1.65+vec2(tm*0.012,-tm*0.006);
    float cirrus=smoothstep(0.56,0.88,ns(uvHi)*0.65+ns(uvHi*2.15)*0.35)*smoothstep(0.04,0.32,h)*(0.32+0.44*cover);
    vec3 cirrusCol=mix(vec3(0.94,0.97,1.0),vec3(1.0,0.74,0.44),sunsetBand)*mix(1.,0.24,night);
    c=mix(c,cirrusCol,cirrus*0.46);

    // Engine 6 Volumetric-Look Sculpted Cumulus Deck (high-FPS 3-octave FBM + conditional self-shadow)
    vec2 uv=d.xz/(h+0.165)*1.28+vec2(tm*0.0115,tm*0.0058);
    float baseF=fb(uv);
    float f=baseF*0.80+ns(uv*3.1-vec2(tm*0.016,0.0))*0.20;
    float cl=smoothstep(1.0-cover,1.0-cover+0.28,f)*smoothstep(0.012,0.19,h);
    if(cl>0.008){
      float fShadow=ns(uv-sunDir.xz*0.18)*0.68+ns((uv-sunDir.xz*0.18)*2.1)*0.32;
      float selfShade=clamp((f-fShadow)*3.3+0.56,0.18,1.0);
      float silver=pow(s,4.2)*(1.0-cl*0.46)*0.78*(1.-night);
      vec3 cloudShadow=mix(vec3(0.44,0.52,0.64),vec3(0.42,0.26,0.32),sunsetBand);
      vec3 cloudLit=mix(vec3(1.0,0.99,0.97),vec3(1.0,0.72,0.42),sunsetBand);
      vec3 cc=(mix(cloudShadow,cloudLit,selfShade)+mix(vec3(1.0,0.95,0.84),vec3(1.0,0.78,0.46),sunsetBand)*silver)*mix(1.,0.24,night);
      cc+=vec3(0.76,0.88,1.0)*uLightning*(0.48+0.72*(1.-selfShade));
      float horizonFade=smoothstep(0.012,0.16,h);
      c=mix(c,cc,cl*0.96*horizonFade);
    }

    if(uLightning>0.01){
      c+=vec3(0.44,0.58,0.82)*uLightning*0.32*smoothstep(0.0,0.5,h);
    }

    // Night Milky Way galactic band & twinkling starfield (ZERO cost during daytime!)
    if(night>0.01){
      float clearSky=(1.-cl)*night;
      if(clearSky>0.01){
        float milkyBand=exp(-pow((d.x*0.72-d.z*0.48+d.y*0.35)*3.4,2.0))*ns(d.xz*4.2+vec2(1.4,2.9));
        c+=vec3(0.16,0.22,0.36)*milkyBand*clearSky*smoothstep(0.08,0.45,h)*0.45;
        float az=atan(d.z,d.x);float el=asin(clamp(h,-1.,1.));
        vec2 su=vec2(az*88.,el*88.);vec2 sc=floor(su);vec2 sf=fract(su)-.5;
        float sr=hs(sc);
        float twinkle=0.68+0.32*sin(tm*3.2+sr*62.8);
        float starDot=smoothstep(.15,.018,length(sf))*step(.982,sr)*clearSky*smoothstep(.10,.38,h)*twinkle;
        vec3 starTint=mix(vec3(0.84,0.92,1.0),vec3(1.0,0.92,0.78),fract(sr*19.7));
        c+=starTint*starDot*1.15;
      }
    }
  }
  gl_FragColor=vec4(c,1.);
}`,
    }),
  );
  skyDome.frustumCulled = false;
  skyDome.renderOrder = 100;
  worldGroup.add(skyDome);

  // GPU-animated Wind-Slanted Rain streaks with smooth camera-distance fade
  const rainCount = 640;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainEndFlag = new Float32Array(rainCount * 2);
  for (let i = 0; i < rainCount; i++) {
    const x = rnd(-28, 28);
    const y = rnd(0, 30);
    const z = rnd(-28, 28);
    rainPositions[i * 6] = x;
    rainPositions[i * 6 + 1] = y;
    rainPositions[i * 6 + 2] = z;
    rainPositions[i * 6 + 3] = x;
    rainPositions[i * 6 + 4] = y;
    rainPositions[i * 6 + 5] = z;
    rainEndFlag[i * 2] = 0;
    rainEndFlag[i * 2 + 1] = 1;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rainEndFlag, 1));
  const rainMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: weatherUniforms.uTime,
      uOpacity: weatherUniforms.uRainOpacity,
      uWindX: weatherUniforms.uWindX,
      uColor: { value: new THREE.Color(0xc8ddf2) },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWindX;
      attribute float aEnd;
      varying float vFade;
      void main() {
        vec3 p = position;
        float dropY = mod(p.y - uTime * 31.0, 30.0);
        p.y = dropY - aEnd * 0.95;
        p.x = mod(p.x + uTime * uWindX * 8.0 + 28.0, 56.0) - 28.0 + aEnd * uWindX * 0.65;
        float distFade = 1.0 - smoothstep(14.0, 28.0, length(p.xz));
        vFade = distFade * mix(0.35, 1.0, aEnd) * smoothstep(0.0, 2.5, dropY);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vFade;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity * vFade);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMaterial);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  worldGroup.add(rainLines);

  // GPU-animated drifting snowflakes for "Neve & Geada" climate (zero per-frame JS vertex updates!)
  const snowCount = 520;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowSeeds = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = rnd(-30, 30);
    snowPositions[i * 3 + 1] = rnd(0, 26);
    snowPositions[i * 3 + 2] = rnd(-30, 30);
    snowSeeds[i] = rnd(0, 6.283);
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeeds, 1));
  const snowMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: weatherUniforms.uTime,
      uOpacity: weatherUniforms.uSnowOpacity,
      uWindX: weatherUniforms.uWindX,
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWindX;
      attribute float aSeed;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float fallY = mod(p.y - uTime * (2.6 + fract(aSeed) * 1.4), 26.0);
        p.y = fallY;
        p.x = mod(p.x + uTime * uWindX * 2.2 + sin(uTime * 1.3 + aSeed) * 1.35 + 30.0, 60.0) - 30.0;
        p.z = mod(p.z + cos(uTime * 1.1 + aSeed * 1.4) * 1.15 + 30.0, 60.0) - 30.0;
        float dFade = 1.0 - smoothstep(14.0, 30.0, length(p.xz));
        vAlpha = dFade * smoothstep(0.0, 2.2, fallY) * (0.55 + 0.45 * sin(aSeed * 3.1));
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((38.0 + fract(aSeed * 7.3) * 28.0) / max(1.0, -mvPos.z), 2.0, 7.5);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float r = dot(c, c);
        if (r > 0.25) discard;
        float soft = smoothstep(0.25, 0.04, r);
        gl_FragColor = vec4(0.92, 0.96, 1.0, soft * vAlpha * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMaterial);
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  worldGroup.add(snowPoints);

  // Safe zone cylinder (hidden until scaled & positioned during an active match)
  const zoneMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 90, 64, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff2b2b, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
  );
  zoneMesh.visible = false;
  worldGroup.add(zoneMesh);

  // Build ONE single InstancedMesh for ALL breakable glass windows (~1,200 draw calls -> 1 draw call!)
  let glassInstancedMesh: THREE.InstancedMesh | null = null;
  const _glassMat4 = new THREE.Matrix4();
  const writeGlassMatrix = (win: GlassWindowObj, intact: boolean) => {
    if (!glassInstancedMesh) return;
    if (intact) {
      const sx = win.alongZ ? 1.76 : 0.07;
      const sy = 1.36;
      const sz = win.alongZ ? 0.07 : 1.76;
      _glassMat4.makeScale(sx, sy, sz);
      _glassMat4.setPosition(win.x, win.y, win.z);
    } else {
      _glassMat4.makeScale(0, 0, 0);
      _glassMat4.setPosition(win.x, -999, win.z);
    }
    glassInstancedMesh.setMatrixAt(win.id, _glassMat4);
  };
  if (glassWindows.length > 0) {
    glassInstancedMesh = new THREE.InstancedMesh(winGlassUnitGeo, breakableGlassMat, glassWindows.length);
    glassInstancedMesh.renderOrder = 2;
    glassInstancedMesh.castShadow = false;
    glassInstancedMesh.receiveShadow = false;
    glassInstancedMesh.frustumCulled = false;
    glassInstancedMesh.matrixAutoUpdate = false;
    glassInstancedMesh.updateMatrix();
    for (let i = 0; i < glassWindows.length; i++) {
      writeGlassMatrix(glassWindows[i], true);
    }
    glassInstancedMesh.instanceMatrix.needsUpdate = true;
    glassWindowsGroup.add(glassInstancedMesh);
  }

  const setGlassWindowBroken = (winId: number, broken: boolean) => {
    const win = glassWindows[winId];
    if (!win) return;
    win.broken = broken;
    win.collider.disabled = broken;
    if (glassInstancedMesh) {
      writeGlassMatrix(win, !broken);
      glassInstancedMesh.instanceMatrix.clearUpdateRanges();
      glassInstancedMesh.instanceMatrix.addUpdateRange(winId * 16, 16);
      glassInstancedMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const resetAllGlassWindows = () => {
    if (!glassWindows.length) return;
    let changed = false;
    for (let i = 0; i < glassWindows.length; i++) {
      const win = glassWindows[i];
      if (win.broken || win.collider.disabled) {
        win.broken = false;
        win.collider.disabled = false;
        writeGlassMatrix(win, true);
        changed = true;
      }
    }
    if (changed && glassInstancedMesh) {
      glassInstancedMesh.instanceMatrix.clearUpdateRanges();
      glassInstancedMesh.instanceMatrix.needsUpdate = true;
    }
  };

  // Freeze static world object matrices to avoid unnecessary per-frame transform recalculation
  for (const obj of worldGroup.children) {
    if (obj === skyDome || obj === rainLines || obj === snowPoints || obj === zoneMesh) continue;
    obj.traverse((child) => {
      child.matrixAutoUpdate = false;
      child.updateMatrix();
    });
  }

  let lastLodX = 1e9;
  let lastLodZ = 1e9;
  let lastLodAtMs = -1e9;
  let lastFwdX = 0;
  let lastFwdY = 0;
  let lastFwdZ = -1;
  let lastHasFrustum = false;
  let lastLodMult = -1;
  let lastLodDist = -1;
  let lastLodGrass = -1;
  let lastLodQual = -1;
  let lastMobileTier: MobileCullTier = 0;
  let lastStructLodX = 1e9;
  let lastStructLodZ = 1e9;
  let lastStructFwdX = 0;
  let lastStructFwdY = 0;
  let lastStructFwdZ = -1;
  let lastStructLodMult = -1;
  let lastStructLodDist = -1;
  let lastStructLodQual = -1;
  let lastStructMobileTier: MobileCullTier = 0;

  // Progressive time-slicing state so walking never uploads all instanced GPU buffers in one frame
  let pendingQuadtreeCursor = -1;
  let lastHideFoliage = false;

  // Reusable zero-GC cull parameter object shared across every updateLod pass
  const sharedCullParams: QuadtreeCullParams = {
    camX: 0,
    camZ: 0,
    lodMult: 1,
    effectiveVis: 260,
    grassDensity: 2,
    quality: 2,
    mobileTier: 0,
    updateStructLayers: true,
    frustum: null,
    frustumOriginX: 0,
    frustumOriginZ: 0,
    fwdX: 0,
    fwdZ: -1,
    minCosAngle: -1,
    hideGroundFoliage: false,
  };

  const updateLod = (
    camX: number,
    camZ: number,
    lodMult: number,
    maxVisDist: number,
    grassDensity: number,
    quality: number,
    force = false,
    camera: THREE.Camera | null = null,
    mobileTier: MobileCullTier = 0,
  ) => {
    const camFrustum = extractCameraFrustum(camera);
    const hasFrustum = Boolean(camFrustum);
    const fwdX = camFrustum ? camFrustum.fwdX : 0;
    const fwdY = camFrustum ? camFrustum.fwdY : 0;
    const fwdZ = camFrustum ? camFrustum.fwdZ : -1;
    const camAltY = camera ? camera.position.y : 0;
    const hideGroundFoliage = !isClash && camAltY > 28;

    const movedSq = (camX - lastLodX) * (camX - lastLodX) + (camZ - lastLodZ) * (camZ - lastLodZ);
    const fwdDot = fwdX * lastFwdX + fwdY * lastFwdY + fwdZ * lastFwdZ;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const minCadenceMs = hideGroundFoliage ? (mobileTier >= 1 ? 720 : 380) : mobileTier >= 1 ? 460 : 210;
    const settingsChanged =
      hideGroundFoliage !== lastHideFoliage ||
      Math.abs(lodMult - lastLodMult) >= 0.08 ||
      Math.abs(maxVisDist - lastLodDist) >= 24 ||
      grassDensity !== lastLodGrass ||
      quality !== lastLodQual ||
      mobileTier !== lastMobileTier;

    // While airborne at 300m, avoid re-packing Quadtrees every 21m (which stalls mobile at 75m/s airplane speed!)
    const moveTrigSq = hideGroundFoliage ? (mobileTier >= 1 ? 4900 : 2500) : mobileTier >= 1 ? 441 : 225;
    const forceMoveSq = hideGroundFoliage ? (mobileTier >= 1 ? 8100 : 4900) : mobileTier >= 1 ? 784 : 361;
    const canTriggerByCadence = force || settingsChanged || movedSq >= forceMoveSq || nowMs - lastLodAtMs >= minCadenceMs;
    const needsTrigger =
      canTriggerByCadence &&
      (force ||
        settingsChanged ||
        movedSq >= moveTrigSq ||
        (hasFrustum && (!lastHasFrustum || fwdDot < (mobileTier >= 1 ? 0.87 : 0.90))));

    if (!needsTrigger) {
      // Finish time-sliced Quadtree layers strictly 1 layer/frame on mobile (zero GPU upload stalls while walking!)
      if (pendingQuadtreeCursor >= 0 && pendingQuadtreeCursor < instLodLayers.length) {
        const layersPerFrame = mobileTier >= 1 ? 1 : 3;
        const endIdx = Math.min(instLodLayers.length, pendingQuadtreeCursor + layersPerFrame);
        for (let li = pendingQuadtreeCursor; li < endIdx; li++) {
          cullAndPackQuadtreeLayer(instLodLayers[li], sharedCullParams);
        }
        pendingQuadtreeCursor = endIdx >= instLodLayers.length ? -1 : endIdx;
      }
      return;
    }

    lastLodAtMs = nowMs;
    lastLodX = camX;
    lastLodZ = camZ;
    lastFwdX = fwdX;
    lastFwdY = fwdY;
    lastFwdZ = fwdZ;
    lastHasFrustum = hasFrustum;
    lastLodMult = lodMult;
    lastLodDist = maxVisDist;
    lastLodGrass = grassDensity;
    lastLodQual = quality;
    lastMobileTier = mobileTier;
    lastHideFoliage = hideGroundFoliage;

    const structMovedSq = (camX - lastStructLodX) * (camX - lastStructLodX) + (camZ - lastStructLodZ) * (camZ - lastStructLodZ);
    const structFwdDot = fwdX * lastStructFwdX + fwdY * lastStructFwdY + fwdZ * lastStructFwdZ;
    const updateStructLayers =
      force ||
      hideGroundFoliage !== sharedCullParams.hideGroundFoliage ||
      structMovedSq >= (mobileTier >= 1 ? 441 : 289) ||
      (hasFrustum && structFwdDot < (mobileTier >= 1 ? 0.93 : 0.96)) ||
      Math.abs(lodMult - lastStructLodMult) >= 0.12 ||
      Math.abs(maxVisDist - lastStructLodDist) >= 28 ||
      quality !== lastStructLodQual ||
      mobileTier !== lastStructMobileTier;
    if (updateStructLayers) {
      lastStructLodX = camX;
      lastStructLodZ = camZ;
      lastStructFwdX = fwdX;
      lastStructFwdY = fwdY;
      lastStructFwdZ = fwdZ;
      lastStructLodMult = lodMult;
      lastStructLodDist = maxVisDist;
      lastStructLodQual = quality;
      lastStructMobileTier = mobileTier;
    }

    const effectiveVis = isClash ? Math.max(maxVisDist, 220) : maxVisDist;
    const isAirborneView = !isClash && (camAltY > 28 || effectiveVis >= 440);
    // Tighter airborne chunk cutoff on mobile slashes airplane draw calls by >55% while preserving crisp island panorama
    const chunkCutoff = isAirborneView
      ? mobileTier >= 2
        ? 540
        : mobileTier === 1
          ? 680
          : 1080
      : effectiveVis + CHUNK_RADIUS + 64;
    const chunkCutoffSq = chunkCutoff * chunkCutoff;
    const frustum = camFrustum ? camFrustum.frustum : null;

    // Exact 6-plane 3D AABB Frustum Culling on world SpatialChunks (even while skydiving!)
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const ch = spatialChunks[i];
      if (isClash) {
        ch.group.visible = true;
        continue;
      }
      const dx = camX < ch.minX ? ch.minX - camX : camX > ch.maxX ? camX - ch.maxX : 0;
      const dz = camZ < ch.minZ ? ch.minZ - camZ : camZ > ch.maxZ ? camZ - ch.maxZ : 0;
      const dSq = dx * dx + dz * dz;
      if (dSq > chunkCutoffSq) {
        ch.group.visible = false;
      } else if (frustum && dSq > 225) {
        ch.group.visible = isBoxInFrustum(frustum, ch.minX, -12, ch.minZ, ch.maxX, 132, ch.maxZ);
      } else {
        ch.group.visible = true;
      }
    }

    const towerLod1Dist = (isClash ? 180 : isAirborneView ? 180 : mobileTier >= 1 ? 140 : 200) * lodMult;
    const towerLod1Sq = towerLod1Dist * towerLod1Dist;
    const towerVisR = isAirborneView ? (mobileTier >= 2 ? 480 : mobileTier === 1 ? 620 : 960) : effectiveVis + 110;
    const towerVisSq = towerVisR * towerVisR;
    for (let i = 0; i < towerLods.length; i++) {
      const t = towerLods[i];
      const dx = t.x - camX;
      const dz = t.z - camZ;
      const dSq = dx * dx + dz * dz;
      if (dSq > towerVisSq || (frustum && dSq > 45 * 45 && !isSphereInFrustum(frustum, t.x, t.cy, t.z, t.r))) {
        t.lod0.visible = false;
        t.lod1.visible = false;
      } else if (dSq > towerLod1Sq) {
        t.lod0.visible = false;
        t.lod1.visible = true;
      } else {
        t.lod0.visible = true;
        t.lod1.visible = false;
      }
    }

    sharedCullParams.camX = camX;
    sharedCullParams.camZ = camZ;
    sharedCullParams.lodMult = lodMult;
    sharedCullParams.effectiveVis = isAirborneView
      ? Math.min(effectiveVis, mobileTier >= 2 ? 380 : mobileTier === 1 ? 490 : 820)
      : effectiveVis;
    sharedCullParams.grassDensity = grassDensity;
    sharedCullParams.quality = quality;
    sharedCullParams.mobileTier = mobileTier;
    sharedCullParams.updateStructLayers = force || updateStructLayers;
    sharedCullParams.frustum = frustum;
    sharedCullParams.frustumOriginX = camFrustum ? camFrustum.originX : camX;
    sharedCullParams.frustumOriginZ = camFrustum ? camFrustum.originZ : camZ;
    sharedCullParams.fwdX = camFrustum ? camFrustum.lookX : 0;
    sharedCullParams.fwdZ = camFrustum ? camFrustum.lookZ : -1;
    sharedCullParams.minCosAngle = camFrustum ? camFrustum.minCosAngle : -1;
    sharedCullParams.hideGroundFoliage = hideGroundFoliage;

    // Distance + airborne culling for zipline cables & poles (prevents ugly black streaks across the island from the plane!)
    const zipMaxDist = hideGroundFoliage ? 0 : mobileTier >= 1 ? 165 : 230;
    for (let i = 0; i < ziplineVisuals.length; i++) {
      const zv = ziplineVisuals[i];
      if (zipMaxDist <= 0) {
        zv.group.visible = false;
        continue;
      }
      const dx = zv.cx - camX;
      const dz = zv.cz - camZ;
      const maxR = zipMaxDist + zv.r;
      zv.group.visible =
        dx * dx + dz * dz <= maxR * maxR &&
        (!frustum || isSphereInFrustum(frustum, zv.cx, zv.cy, zv.cz, zv.r));
    }

    // Distance + Frustum cull all hinged house doors (hide completely while skydiving above 28m!)
    const doorVisDist = hideGroundFoliage ? 0 : mobileTier >= 2 ? 52 : mobileTier === 1 ? 68 : 104;
    const doorVisSq = doorVisDist * doorVisDist;
    for (let i = 0; i < doors.length; i++) {
      const dr = doors[i];
      if (doorVisSq <= 0) {
        dr.pivot.visible = false;
        if (dr.pivotRight) dr.pivotRight.visible = false;
        continue;
      }
      const dx = dr.x - camX;
      const dz = dr.z - camZ;
      const dSq = dx * dx + dz * dz;
      const vis =
        dSq <= doorVisSq &&
        (!frustum || dSq <= 196 || isSphereInFrustum(frustum, dr.x, dr.y + 1.4, dr.z, 2.4));
      dr.pivot.visible = vis;
      if (dr.pivotRight) dr.pivotRight.visible = vis;
    }

    // Distance + Frustum cull multi-mesh animated campfires (hide while skydiving above 28m!)
    const fireVisSq = hideGroundFoliage ? 0 : (mobileTier >= 1 ? 64 : 92) * (mobileTier >= 1 ? 64 : 92);
    for (let i = 0; i < campfires.length; i++) {
      const cf = campfires[i];
      if (fireVisSq <= 0) {
        cf.visible = false;
        continue;
      }
      const dx = cf.position.x - camX;
      const dz = cf.position.z - camZ;
      const dSq = dx * dx + dz * dz;
      cf.visible =
        dSq <= fireVisSq &&
        (!frustum || dSq <= 144 || isSphereInFrustum(frustum, cf.position.x, cf.position.y + 1.0, cf.position.z, 2.5));
    }

    // On forced/altitude transitions pack all layers immediately; while walking pack 1 layer/frame on mobile to eliminate GPU stalls!
    if (force || settingsChanged) {
      for (let li = 0; li < instLodLayers.length; li++) {
        cullAndPackQuadtreeLayer(instLodLayers[li], sharedCullParams);
      }
      pendingQuadtreeCursor = -1;
    } else {
      const firstBatch = Math.min(instLodLayers.length, mobileTier >= 1 ? 1 : 4);
      for (let li = 0; li < firstBatch; li++) {
        cullAndPackQuadtreeLayer(instLodLayers[li], sharedCullParams);
      }
      pendingQuadtreeCursor = firstBatch >= instLodLayers.length ? -1 : firstBatch;
    }
  };

  const getQuadtreeStats = (): QuadtreeLayerStats => getQuadtreeLayerStats(instLodLayers);

  // Spawn animated 3D campfires (fogueiras) across strategic camps in Bermuda and Clash arenas
  const candidateFires: [number, number][] = isClash
    ? [
        [-22, -16],
        [22, 16],
        [-14, 24],
        [14, -24],
      ]
    : [
        // Base Militar Aérea, Floresta, Peak, Hospital, Clock Tower, Mars Electric
        [airBase.x - 28, airBase.z + 26],
        [airBase.x + 34, airBase.z - 22],
        [-138, -118],
        [12, -26],
        [-68, 92],
        [118, 86],
        [-146, 22],
        [148, -96],
      ];
  for (let i = 0; i < candidateFires.length; i++) {
    let fx = candidateFires[i][0];
    let fz = candidateFires[i][1];
    // Find a clear spot nearby if blocked by a building/road
    if (pointBlocked(fx, fz, 2.2)) {
      let placed = false;
      for (let step = 1; step <= 8 && !placed; step++) {
        const ang = step * 0.9;
        const rad = 4.5 + step * 2.5;
        const tx = fx + Math.cos(ang) * rad;
        const tz = fz + Math.sin(ang) * rad;
        if (Math.abs(tx) < H - 14 && Math.abs(tz) < H - 14 && !pointBlocked(tx, tz, 2.2)) {
          fx = tx;
          fz = tz;
          placed = true;
        }
      }
      if (!placed) continue;
    }
    const fy = groundHeight(fx, fz);
    if (fy < 0.05) continue;
    const cf = buildAnimatedCampfire({ scale: isClash ? 0.95 : 1.12, withLight: false });
    cf.position.set(fx, fy, fz);
    worldGroup.add(cf);
    campfires.push(cf);
  }

  // Towering 3D Granite Mountains & Animated GLSL Waterfalls (Cachoeiras) with Splash Lagoons
  {
    const mountainRockMat = new THREE.MeshStandardMaterial({
      color: 0x5c646b,
      roughness: 0.93,
      metalness: 0.04,
      flatShading: true,
    });
    const mountainMossMat = new THREE.MeshStandardMaterial({
      color: 0x3b5835,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    });
    const mountainCrestMat = new THREE.MeshStandardMaterial({
      color: 0x9aa4ad,
      roughness: 0.88,
      metalness: 0.06,
      flatShading: true,
    });

    // Animated GLSL Waterfall Stream Shader (driven automatically by waterUniforms.uWaterTime)
    const waterfallMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: waterUniforms.uWaterTime,
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        uniform float uTime;
        varying vec2 vUv;

        float waveNoise(vec2 p) {
          return sin(p.x * 9.0 + sin(p.y * 5.0)) * 0.5 + 0.5;
        }

        void main() {
          vec2 uv1 = vec2(vUv.x * 2.4, vUv.y * 3.8 + uTime * 2.35);
          vec2 uv2 = vec2(vUv.x * 5.2 + 0.35, vUv.y * 6.5 + uTime * 3.45);
          float streak1 = waveNoise(uv1);
          float streak2 = waveNoise(uv2);
          float foam = smoothstep(0.46, 0.92, streak1 * 0.62 + streak2 * 0.52);

          // Extra turbulent white cascade mist at the top lip and bottom splash impact
          float topFoam = smoothstep(0.84, 1.0, vUv.y) * 0.72;
          float baseFoam = smoothstep(0.24, 0.0, vUv.y) * 0.92;
          float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);

          vec3 deepAqua = vec3(0.08, 0.48, 0.66);
          vec3 brightAqua = vec3(0.26, 0.76, 0.90);
          vec3 whiteFoam = vec3(0.92, 0.98, 1.0);

          vec3 col = mix(deepAqua, brightAqua, streak1 * 0.65 + 0.25);
          col = mix(col, whiteFoam, clamp(foam * 0.72 + topFoam + baseFoam, 0.0, 0.96));
          float alpha = clamp((0.68 + foam * 0.28 + baseFoam * 0.3) * edgeFade, 0.0, 0.95);
          if (alpha < 0.05) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Animated Splash Lagoon & Expanding Foam Ripple Shader
    const lagoonMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: waterUniforms.uWaterTime,
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 d = vUv - 0.5;
          float r = length(d) * 2.0;
          if (r > 1.0) discard;
          float ripple = sin(r * 18.0 - uTime * 4.4) * 0.5 + 0.5;
          float centerSpray = smoothstep(0.46, 0.05, r);
          float shoreFoam = smoothstep(0.78, 0.96, r) * 0.45;
          vec3 waterCol = mix(vec3(0.06, 0.42, 0.58), vec3(0.18, 0.68, 0.82), 1.0 - r * 0.6);
          vec3 col = mix(waterCol, vec3(0.92, 0.98, 1.0), clamp(centerSpray * 0.82 + ripple * 0.18 + shoreFoam, 0.0, 0.92));
          float alpha = smoothstep(1.0, 0.76, r) * 0.88;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    });

    const buildJaggedPeakGeo = (radius: number, height: number, seed: number) => {
      const geo = new THREE.ConeGeometry(radius, height, 9, 4);
      geo.translate(0, height * 0.5, 0);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const hFrac = vy / height;
        if (hFrac > 0.04 && hFrac < 0.96) {
          const ang = Math.atan2(vz, vx);
          const ridge = 1 + Math.sin(ang * 3.0 + seed) * 0.18 + Math.cos(ang * 5.0 - seed * 1.4) * 0.11;
          const jitter = 0.86 + Math.abs(Math.sin(vx * 0.17 + vz * 0.21 + seed)) * 0.28;
          pos.setXYZ(i, vx * ridge * jitter, vy, vz * ridge * jitter);
        }
      }
      geo.computeVertexNormals();
      return geo;
    };

    interface MountainSpec {
      x: number;
      z: number;
      radius: number;
      height: number;
      seed: number;
      waterfall?: { dirX: number; dirZ: number; width: number; fallH: number; poolRadius: number };
    }

    const mountains: MountainSpec[] = isClash
      ? [
          // Scenic perimeter alpine peaks & distant waterfall visible outside Clash 4v4 arena
          {
            x: 0,
            z: -(H + 58),
            radius: 52,
            height: 62,
            seed: 1.7,
            waterfall: { dirX: 0, dirZ: 1, width: 10.5, fallH: 34, poolRadius: 15 },
          },
          { x: -(H + 62), z: -48, radius: 44, height: 50, seed: 3.1 },
          { x: H + 62, z: 42, radius: 46, height: 54, seed: 5.4 },
        ]
      : isNovoRecomeco
        ? [
            // Scenic Coastal Granite Headlands & Waterfalls framing Novo Recomeço
            {
              x: -525,
              z: -485,
              radius: 56,
              height: 62,
              seed: 1.9,
              waterfall: { dirX: 0.55, dirZ: 0.84, width: 11.5, fallH: 34, poolRadius: 17 },
            },
            {
              x: 525,
              z: -475,
              radius: 54,
              height: 58,
              seed: 3.4,
              waterfall: { dirX: -0.45, dirZ: 0.89, width: 10.5, fallH: 30, poolRadius: 15 },
            },
            { x: -555, z: -20, radius: 48, height: 52, seed: 5.2 },
            { x: 565, z: 485, radius: 48, height: 50, seed: 7.1 },
          ]
        : isTropical
          ? [
              // Tall lush northern mountain range feeding the crystal central river
              {
                x: tropicalRiverCenterX(-535),
                z: -545,
                radius: 78,
                height: 82,
                seed: 1.4,
                waterfall: { dirX: 0, dirZ: 1, width: 15.5, fallH: 44, poolRadius: 24 },
              },
              { x: -165, z: -530, radius: 72, height: 74, seed: 2.7 },
              { x: 175, z: -528, radius: 74, height: 76, seed: 4.1 },
              { x: -335, z: -510, radius: 66, height: 64, seed: 5.8 },
              { x: 340, z: -508, radius: 68, height: 68, seed: 7.2 },
              { x: -495, z: -475, radius: 58, height: 54, seed: 8.6 },
              { x: 500, z: -470, radius: 60, height: 56, seed: 9.9 },
            ]
        : [
            // 1. Serra da Cachoeira Principal (Nordeste, junto à Floresta Densa)
            {
              x: 388,
              z: -382,
              radius: 46,
              height: 58,
              seed: 1.2,
              waterfall: { dirX: -0.18, dirZ: 0.98, width: 11.5, fallH: 34, poolRadius: 17 },
            },
            // 2. Serra das Montanhas Noroeste com Cachoeira da Mata
            {
              x: -468,
              z: -372,
              radius: 44,
              height: 54,
              seed: 2.8,
              waterfall: { dirX: 0.56, dirZ: 0.83, width: 9.8, fallH: 30, poolRadius: 15 },
            },
            // 3. Montanha do Sudoeste com Cachoeira Cristalina
            {
              x: -458,
              z: 428,
              radius: 42,
              height: 49,
              seed: 4.5,
              waterfall: { dirX: 0.66, dirZ: -0.75, width: 9.2, fallH: 26, poolRadius: 14 },
            },
            // 4. Cordilheira Leste
            { x: 562, z: -158, radius: 48, height: 60, seed: 6.1 },
            // 5. Serra do Norte
            { x: -24, z: -552, radius: 45, height: 52, seed: 7.4 },
            // 6. Pico do Sul
            { x: 218, z: 526, radius: 40, height: 47, seed: 8.9 },
          ];

    // Merge all mountain peaks, granite crests, mossy foothills, wet chutes & shoreline boulders into 4 static draw calls (~75 -> 4 draw calls!)
    const mountainRockGeoms: THREE.BufferGeometry[] = [];
    const mountainMossGeoms: THREE.BufferGeometry[] = [];
    const mountainCrestGeoms: THREE.BufferGeometry[] = [];
    const waterfallChuteGeoms: THREE.BufferGeometry[] = [];
    const waterfallChuteMat = new THREE.MeshStandardMaterial({ color: 0x333c44, roughness: 0.55, metalness: 0.08 });
    const boulderProto = new THREE.DodecahedronGeometry(1.0, 0);

    for (const mt of mountains) {
      const baseY = groundHeight(mt.x, mt.z) - 2.2;

      // Main jagged granite spire
      const mainGeo = buildJaggedPeakGeo(mt.radius, mt.height, mt.seed);
      mainGeo.translate(mt.x, baseY, mt.z);
      mountainRockGeoms.push(mainGeo);

      // Upper mineral/alpine granite crest cap
      const crestGeo = buildJaggedPeakGeo(mt.radius * 0.42, mt.height * 0.42, mt.seed + 0.6);
      crestGeo.translate(mt.x, baseY + mt.height * 0.58, mt.z);
      mountainCrestGeoms.push(crestGeo);

      // Layered mossy foothills & rocky buttresses surrounding the mountain
      for (let b = 0; b < 5; b++) {
        const ang = (b / 5) * Math.PI * 2 + mt.seed;
        const dist = mt.radius * (0.46 + (b % 2) * 0.14);
        const subR = mt.radius * (0.48 + (b % 3) * 0.08);
        const subH = mt.height * (0.42 + (b % 2) * 0.16);
        const bx = mt.x + Math.cos(ang) * dist;
        const bz = mt.z + Math.sin(ang) * dist;
        const bGeo = buildJaggedPeakGeo(subR, subH, mt.seed + b * 1.9);
        bGeo.translate(bx, baseY - 0.5, bz);
        if (b % 2 === 0) mountainMossGeoms.push(bGeo);
        else mountainRockGeoms.push(bGeo);
        // Solid buttress collider so players cannot parachute or walk into hollow mountain flanks
        if (!isClash && Math.abs(bx) < H - 8 && Math.abs(bz) < H - 8) {
          const bRad = subR * 0.66;
          colliders.push([bx - bRad, bz - bRad, bx + bRad, bz + bRad, baseY + subH + 3.0]);
        }
      }

      // Full-height solid mountain core collider (prevents skydivers/players from falling inside hollow peaks!)
      if (!isClash && Math.abs(mt.x) < H - 8 && Math.abs(mt.z) < H - 8) {
        const cRad = mt.radius * 0.78;
        colliders.push([mt.x - cRad, mt.z - cRad, mt.x + cRad, mt.z + cRad, baseY + mt.height + 6.0]);
      }

      // Animated 3D Waterfall (Cachoeira) cascading down the mountain cliff into a splash lagoon
      if (mt.waterfall) {
        const wf = mt.waterfall;
        const normLen = Math.hypot(wf.dirX, wf.dirZ) || 1;
        const dx = wf.dirX / normLen;
        const dz = wf.dirZ / normLen;
        const yaw = Math.atan2(dx, dz);

        // Dark wet cliff chute behind the falling water (merged into shared waterfallChuteGeoms)
        const cliffOffset = mt.radius * 0.52;
        const chuteGeo = new THREE.BoxGeometry(wf.width * 1.24, wf.fallH + 4, 6.5);
        chuteGeo.rotateY(yaw);
        chuteGeo.translate(mt.x + dx * cliffOffset, baseY + wf.fallH * 0.5 + 1.5, mt.z + dz * cliffOffset);
        waterfallChuteGeoms.push(chuteGeo);

        // Primary curved waterfall ribbon (tilts smoothly outward toward the lagoon)
        const fallOffset = cliffOffset + 3.6;
        const fallGeo = new THREE.PlaneGeometry(wf.width, wf.fallH, 4, 10);
        const fPos = fallGeo.attributes.position;
        for (let k = 0; k < fPos.count; k++) {
          const fy = fPos.getY(k);
          const t = 1 - (fy + wf.fallH * 0.5) / wf.fallH; // 0 top -> 1 bottom
          const zCurve = Math.pow(t, 1.35) * 6.2;
          fPos.setZ(k, zCurve);
        }
        fallGeo.computeVertexNormals();
        const fallMesh = new THREE.Mesh(fallGeo, waterfallMat);
        fallMesh.position.set(mt.x + dx * fallOffset, baseY + wf.fallH * 0.5 + 2.0, mt.z + dz * fallOffset);
        fallMesh.rotation.y = yaw;
        fallMesh.updateMatrix();
        fallMesh.matrixAutoUpdate = false;
        worldGroup.add(fallMesh);

        // Secondary outer veil spray ribbon for rich 3D depth
        const veilMesh = new THREE.Mesh(fallGeo, waterfallMat);
        veilMesh.position.set(mt.x + dx * (fallOffset + 0.65), baseY + wf.fallH * 0.5 + 1.6, mt.z + dz * (fallOffset + 0.65));
        veilMesh.rotation.y = yaw;
        veilMesh.scale.set(0.82, 0.96, 1.05);
        veilMesh.updateMatrix();
        veilMesh.matrixAutoUpdate = false;
        worldGroup.add(veilMesh);

        // Turquoise splash lagoon at the waterfall base
        const poolDist = fallOffset + 9.2;
        const px = mt.x + dx * poolDist;
        const pz = mt.z + dz * poolDist;
        const poolY = groundHeight(px, pz) + 0.16;
        const lagoon = new THREE.Mesh(new THREE.CircleGeometry(wf.poolRadius, 24), lagoonMat);
        lagoon.rotation.x = -Math.PI / 2;
        lagoon.position.set(px, poolY, pz);
        lagoon.updateMatrix();
        lagoon.matrixAutoUpdate = false;
        worldGroup.add(lagoon);

        // River boulders & foam mist rocks ringing the lagoon shoreline (merged into mountainRock/MossGeoms!)
        for (let r = 0; r < 10; r++) {
          const rAng = yaw + Math.PI * 0.25 + (r / 9) * Math.PI * 1.5;
          const bDist = wf.poolRadius * (0.86 + (r % 3) * 0.1);
          const bx = px + Math.cos(rAng) * bDist;
          const bz = pz + Math.sin(rAng) * bDist;
          const bs = 1.6 + (r % 4) * 0.75;
          const bGeo = boulderProto.clone();
          bGeo.scale(bs * 1.25, bs * 0.78, bs);
          bGeo.rotateY(r * 1.1);
          bGeo.translate(bx, groundHeight(bx, bz) + bs * 0.35, bz);
          if (r % 3 === 0) mountainMossGeoms.push(bGeo);
          else mountainRockGeoms.push(bGeo);
        }
      }
    }
    boulderProto.dispose();

    const emitMergedMountain = (geoms: THREE.BufferGeometry[], mat: THREE.Material, receiveShadow: boolean) => {
      if (!geoms.length) return;
      const mesh = new THREE.Mesh(mergeSimpleGeoms(geoms), mat);
      mesh.castShadow = false;
      mesh.receiveShadow = receiveShadow;
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      worldGroup.add(mesh);
    };
    emitMergedMountain(mountainRockGeoms, mountainRockMat, true);
    emitMergedMountain(mountainMossGeoms, mountainMossMat, true);
    emitMergedMountain(mountainCrestGeoms, mountainCrestMat, false);
    emitMergedMountain(waterfallChuteGeoms, waterfallChuteMat, false);

    // Re-index colliders so newly added mountain cores are included in spatial collision lookups
    if (!isClash) {
      buildSpatialIndex();
    }
  }

  // Destructible Tactical Wooden Cover Crates across POIs (Composite 4-part crates with real shatter physics)
  const breakableCrates: BreakableCrateObj[] = [];
  const crateGroupRoot = new THREE.Group();
  worldGroup.add(crateGroupRoot);
  {
    const crateWoodMat = new THREE.MeshStandardMaterial({ color: 0x8d5e34, roughness: 0.88, metalness: 0.04 });
    const crateFrameMat = new THREE.MeshStandardMaterial({ color: 0x5c3b1e, roughness: 0.82, metalness: 0.08 });
    const crateStrapMat = new THREE.MeshStandardMaterial({ color: 0x2f343a, roughness: 0.44, metalness: 0.72 });
    const coreGeo = new THREE.BoxGeometry(1.42, 1.32, 1.42);
    const frameHGeo = new THREE.BoxGeometry(1.5, 0.14, 1.5);
    const diagGeo = new THREE.BoxGeometry(1.48, 0.14, 0.12);
    const strapGeo = new THREE.BoxGeometry(1.52, 0.06, 1.52);

    const maxCrates = isClash ? 10 : 22;
    for (let pi = 0; pi < pois.length && breakableCrates.length < maxCrates; pi++) {
      const poi = pois[pi];
      for (let attempt = 0; attempt < 6 && breakableCrates.length < maxCrates; attempt++) {
        const ang = (pi * 2.1 + attempt * 1.37) % (Math.PI * 2);
        const rad = 11 + (attempt % 3) * 7.5;
        const cx = poi.x + Math.cos(ang) * rad;
        const cz = poi.z + Math.sin(ang) * rad;
        if (Math.abs(cx) > H - 24 || Math.abs(cz) > H - 24) continue;
        if (!isFreeGround(cx, cz, 2.2)) continue;
        const cy = groundHeight(cx, cz);
        const grp = new THREE.Group();
        grp.position.set(cx, cy, cz);

        const body = new THREE.Mesh(coreGeo, crateWoodMat);
        body.position.y = 0.66;
        body.castShadow = false;
        body.receiveShadow = true;
        grp.add(body);

        const topFrame = new THREE.Mesh(frameHGeo, crateFrameMat);
        topFrame.position.y = 1.28;
        grp.add(topFrame);
        const botFrame = new THREE.Mesh(frameHGeo, crateFrameMat);
        botFrame.position.y = 0.07;
        grp.add(botFrame);

        const strap = new THREE.Mesh(strapGeo, crateStrapMat);
        strap.position.y = 0.68;
        grp.add(strap);

        const brace = new THREE.Mesh(diagGeo, crateFrameMat);
        brace.position.set(0, 0.68, 0.71);
        brace.rotation.z = 0.72;
        grp.add(brace);

        crateGroupRoot.add(grp);
        const cid = breakableCrates.length;
        const col: ColliderBox = [cx - 0.76, cz - 0.76, cx + 0.76, cz + 0.76, cy + 1.38];
        col.minY = cy;
        col.woodCrateId = cid;
        col.penetrable = true;
        colliders.push(col);
        breakableCrates.push({
          id: cid,
          mesh: grp,
          collider: col,
          x: cx,
          y: cy + 0.68,
          z: cz,
          hp: 65,
          maxHp: 65,
          broken: false,
        });
        break;
      }
    }
    if (breakableCrates.length > 0) {
      buildSpatialIndex();
    }
  }

  const damageBreakableCrate = (
    crateId: number,
    dmg: number,
  ): { brokenNow: boolean; x: number; y: number; z: number } | null => {
    const cr = breakableCrates[crateId];
    if (!cr || cr.broken) return null;
    cr.hp -= dmg;
    if (cr.hp <= 0) {
      cr.broken = true;
      cr.mesh.visible = false;
      cr.collider.disabled = true;
      return { brokenNow: true, x: cr.x, y: cr.y, z: cr.z };
    }
    // Subtle physical impact jolt on surviving crate
    cr.mesh.rotation.y += (Math.random() - 0.5) * 0.08;
    return { brokenNow: false, x: cr.x, y: cr.y, z: cr.z };
  };

  const resetAllBreakableCrates = (): void => {
    for (let i = 0; i < breakableCrates.length; i++) {
      const cr = breakableCrates[i];
      cr.hp = cr.maxHp;
      cr.broken = false;
      cr.mesh.visible = true;
      cr.mesh.rotation.y = 0;
      cr.collider.disabled = false;
    }
  };

  const isIndoors = (x: number, y: number, z: number): boolean => {
    // Check shelters first (hangars, warehouses, gazebos)
    for (let i = 0; i < shelters.length; i++) {
      const sh = shelters[i];
      if (x >= sh.x1 && x <= sh.x2 && z >= sh.z1 && z <= sh.z2 && y <= sh.roofY + 0.5) {
        return true;
      }
    }
    // Check house roof slabs directly overhead
    const gx = Math.floor(x / SPATIAL_CELL);
    const gz = Math.floor(z / SPATIAL_CELL);
    const rBucket = roofGrid.get(spatialKey(gx, gz));
    if (rBucket) {
      for (let i = 0; i < rBucket.length; i++) {
        const rf = rBucket[i];
        if (x >= rf.x1 && x <= rf.x2 && z >= rf.z1 && z <= rf.z2 && y < rf.minY - 0.2 && rf.minY - y < 8.5) {
          return true;
        }
      }
    }
    return false;
  };

  // =========================================================================
  // 2027 REALISTIC CHRISTMAS STREETLAMPS, TWINKLING PISCA-PISCA & PLAZA DECOR
  // =========================================================================
  const isCoarseWorldClient =
    typeof window !== 'undefined' &&
    (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));
  const maxMapLamps = isClash ? (isCoarseWorldClient ? 14 : 18) : isCoarseWorldClient ? 145 : 240;
  const maxMapTrees = isClash ? 2 : isAIlha ? (isCoarseWorldClient ? 10 : 14) : isCoarseWorldClient ? 6 : 9;
  const canPlaceLamp = (lx: number, lz: number, minGap = 20): boolean => {
    if (christmasLampSpots.length >= maxMapLamps) return false;
    if (Math.abs(lx) > H - 14 || Math.abs(lz) > H - 14) return false;
    const ly = groundHeight(lx, lz);
    if (ly <= WATER_LEVEL + 0.55) return false;
    const minGapSq = minGap * minGap;
    for (let i = 0; i < christmasLampSpots.length; i++) {
      const dx = christmasLampSpots[i].x - lx;
      const dz = christmasLampSpots[i].z - lz;
      if (dx * dx + dz * dz < minGapSq) return false;
    }
    return true;
  };
  const canPlacePlazaTree = (px: number, pz: number, minGap = 48): boolean => {
    if (christmasPlazaSpots.length >= maxMapTrees) return false;
    if (Math.abs(px) > H - 22 || Math.abs(pz) > H - 22) return false;
    const py = groundHeight(px, pz);
    if (py <= WATER_LEVEL + 0.75) return false;
    if (!isFreeGround(px, pz, 4.2)) return false;
    const minGapSq = minGap * minGap;
    for (let i = 0; i < christmasPlazaSpots.length; i++) {
      const dx = christmasPlazaSpots[i].x - px;
      const dz = christmasPlazaSpots[i].z - pz;
      if (dx * dx + dz * dz < minGapSq) return false;
    }
    return true;
  };

  if (aIlhaData) {
    // Place continuous aligned UE5 utility poles + 5-strand overhead power wiring along EVERY road on A Ilha!
    for (let r = 0; r < aIlhaData.roads.length && christmasLampSpots.length < maxMapLamps; r++) {
      const rd = aIlhaData.roads[r];
      if (!rd.nodes || rd.nodes.length < 3) continue;
      let chainId = christmasLampChainSeq++;
      let accDist = 20;
      const side = r % 2 === 0 ? 1 : -1;
      const spacing = rd.isMain ? 36 : 42;
      const roadHalf = rd.width * 0.5 + 1.55;
      for (let ni = 1; ni < rd.nodes.length && christmasLampSpots.length < maxMapLamps; ni++) {
        const prev = rd.nodes[ni - 1];
        const curr = rd.nodes[ni];
        if (curr.isBridge || curr.isMainBridge) {
          // Break utility wire chain across open water suspension bridge spans cleanly
          chainId = christmasLampChainSeq++;
          accDist = 18;
          continue;
        }
        const segLen = Math.hypot(curr.x - prev.x, curr.z - prev.z);
        if (segLen < 0.2) continue;
        accDist += segLen;
        if (accDist < spacing) continue;
        accDist = 0;
        const fx = (curr.x - prev.x) / segLen;
        const fz = (curr.z - prev.z) / segLen;
        const ux = -fz;
        const uz = fx;
        let lx = curr.x + ux * side * roadHalf;
        let lz = curr.z + uz * side * roadHalf;
        let useSide = side;
        if (aIlhaData.isOnRoadMask(lx, lz) || !canPlaceLamp(lx, lz, 19)) {
          // Try opposite curb if primary side overlaps an intersection/road pad
          lx = curr.x - ux * side * roadHalf;
          lz = curr.z - uz * side * roadHalf;
          useSide = -side;
          if (aIlhaData.isOnRoadMask(lx, lz) || !canPlaceLamp(lx, lz, 19)) continue;
        }
        const ly = groundHeight(lx, lz);
        const dirX = -ux * useSide;
        const dirZ = -uz * useSide;
        christmasLampSpots.push({
          x: lx,
          y: ly,
          z: lz,
          yaw: Math.atan2(-dirZ, dirX),
          chainId,
        });
      }
    }
  } else if (isTropical) {
    // Place continuous aligned UE5 utility poles + overhead power wiring along EVERY road on Ilha Tropical!
    for (let r = 0; r < roadSegments.length && christmasLampSpots.length < maxMapLamps; r++) {
      const seg = roadSegments[r];
      if (seg.bridge) continue;
      const dx = seg.x2 - seg.x1;
      const dz = seg.z2 - seg.z1;
      const len = Math.hypot(dx, dz);
      if (len < 22) continue;
      const fx = dx / len;
      const fz = dz / len;
      const ux = -fz;
      const uz = fx;
      const chainId = christmasLampChainSeq++;
      const side = r % 2 === 0 ? 1 : -1;
      for (let d = 12; d <= len - 12 && christmasLampSpots.length < maxMapLamps; d += 30) {
        const lx = seg.x1 + fx * d + ux * side * (seg.w * 0.5 + 1.9);
        const lz = seg.z1 + fz * d + uz * side * (seg.w * 0.5 + 1.9);
        if (!canPlaceLamp(lx, lz, 18)) continue;
        const dirX = -ux * side;
        const dirZ = -uz * side;
        christmasLampSpots.push({
          x: lx,
          y: groundHeight(lx, lz),
          z: lz,
          yaw: Math.atan2(-dirZ, dirX),
          chainId,
        });
      }
    }
  } else if (isClash) {
    // 4v4 Clash Arenas: realistic festive streetlamps framing the main courtyard lanes + overhead pisca-pisca
    const clashChain = christmasLampChainSeq++;
    const ringOffsets: [number, number][] = [
      [-28, -32], [28, -32], [-34, -12], [34, -12],
      [-34, 12], [34, 12], [-28, 32], [28, 32],
      [-14, -44], [14, -44], [-14, 44], [14, 44],
    ];
    for (let i = 0; i < ringOffsets.length; i++) {
      const [rx, rz] = ringOffsets[i];
      if (!isFreeGround(rx, rz, 2.2) || !canPlaceLamp(rx, rz, 14)) continue;
      const dirX = -rx;
      const dirZ = -rz;
      christmasLampSpots.push({
        x: rx,
        y: groundHeight(rx, rz),
        z: rz,
        yaw: Math.atan2(-dirZ, dirX),
        chainId: clashChain,
      });
    }
    // Two festive Christmas Trees + Snowmen near the north & south Clash plazas
    const clashTreeCandidates: [number, number][] = [
      [0, -48], [0, 48], [-22, -46], [22, 46], [-24, 0], [24, 0],
    ];
    for (let i = 0; i < clashTreeCandidates.length && christmasPlazaSpots.length < maxMapTrees; i++) {
      const [tx, tz] = clashTreeCandidates[i];
      if (canPlacePlazaTree(tx, tz, 28)) {
        christmasPlazaSpots.push({ x: tx, y: groundHeight(tx, tz), z: tz, scale: 0.92, withSnowman: true });
      }
    }
  }

  // Add Grand 2027 Christmas Trees, Gifts & Snowmen + Perimeter Lamps at major POI plazas across BR maps
  if (!isClash) {
    for (let pi = 0; pi < pois.length; pi++) {
      const poi = pois[pi];
      // Add a festive plaza Christmas Tree + Snowman near open POI centers
      if (christmasPlazaSpots.length < maxMapTrees) {
        for (let attempt = 0; attempt < 8; attempt++) {
          const ang = pi * 1.45 + attempt * 0.785;
          const dist = attempt === 0 ? 0 : 12 + (attempt % 3) * 7.5;
          const px = poi.x + Math.cos(ang) * dist;
          const pz = poi.z + Math.sin(ang) * dist;
          if (aIlhaData && aIlhaData.isOnRoadMask(px, pz)) continue;
          if (canPlacePlazaTree(px, pz, 72)) {
            const py = groundHeight(px, pz);
            christmasPlazaSpots.push({ x: px, y: py, z: pz, scale: 1.08, withSnowman: true });
            // Add slender trunk collider for the plaza Christmas tree
            colliders.push([px - 0.95, pz - 0.95, px + 0.95, pz + 0.95, py + 5.2]);
            // Place 3 welcoming streetlamps circling the plaza tree for rich overhead pisca-pisca!
            const plazaChain = christmasLampChainSeq++;
            for (let li = 0; li < 3; li++) {
              const lang = ang + (li / 3) * Math.PI * 2;
              const lx = px + Math.cos(lang) * 10.5;
              const lz = pz + Math.sin(lang) * 10.5;
              if (aIlhaData && aIlhaData.isOnRoadMask(lx, lz)) continue;
              if (!isFreeGround(lx, lz, 1.8) || !canPlaceLamp(lx, lz, 14)) continue;
              christmasLampSpots.push({
                x: lx,
                y: groundHeight(lx, lz),
                z: lz,
                yaw: Math.atan2(-(pz - lz), px - lx),
                chainId: plazaChain,
              });
            }
            break;
          }
        }
      }
    }
    buildSpatialIndex();
  } else {
    buildSpatialIndex();
  }

  const isCoarseClient =
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer:coarse)').matches);
  const christmasDecor = buildChristmasMapDecor(
    worldGroup,
    christmasLampSpots,
    christmasPlazaSpots,
    {
      isCoarse: isCoarseClient,
      isClash,
      extraStrings: christmasExtraStrings,
      extraWreaths: christmasExtraWreaths,
      extraLightAnchors: christmasExtraLightAnchors,
    },
  );

  // UE5 High-Density Dynamic-Chunk 3D Grass Field (15,000–25,000 curved 3-segment blades in 1 draw call!)
  const ue5Grass = createUe5GrassField({
    halfSize: H,
    waterLevel: WATER_LEVEL,
    isClash,
    isAIlha,
    groundHeight,
    roadSegments,
    houses,
    isOnRoadMask: aIlhaData?.isOnRoadMask,
    foliageUniforms,
    sunDirUniform: skyUniforms.sd,
  });
  worldGroup.add(ue5Grass.mesh);

  // Run initial LOD pass around map center so Lobby/World compile has valid non-zero buffers
  updateLod(0, 0, 1.0, 260, 2, 2, true);

  return {
    mapId,
    halfSize: H,
    aIlhaData,
    worldGroup,
    pois,
    roadSegments,
    colliders,
    roofs,
    stairRamps,
    shelters,
    doors,
    glassWindows,
    houses,
    indoorLootSpots,
    lajeLootSpots,
    bushes,
    ziplines,
    jumpPads,
    vendingMachines,
    treePositions,
    hills,
    lakes,
    riverPath,
    airBase,
    campfires,
    terrainMesh: unifiedTerrain.mesh,
    setTerrainAnisotropy: unifiedTerrain.setAnisotropy,
    disposeTerrainResources: () => {
      unifiedTerrain.dispose();
      ue5Grass.dispose();
    },
    waterTexture,
    waterUniforms,
    foliageUniforms,
    grassInstanced: ue5Grass.mesh,
    ue5Grass,
    shrubInstanced,
    maxGrassCount: ue5Grass.maxBladeCount,
    maxShrubCount: SHRUB.length,
    updateLod,
    getQuadtreeStats,
    setGlassWindowBroken,
    resetAllGlassWindows,
    breakableCrates,
    damageBreakableCrate,
    resetAllBreakableCrates,
    isIndoors,
    spawnA: clashArena?.spawnA,
    spawnB: clashArena?.spawnB,
    buyBarriers: clashArena?.buyBarriers,
    buyBarrierGroup: clashArena?.buyBarrierGroup,
    towerMaterials,
    towerLod1Materials,
    roadMaterial: activeRoadMaterial,
    skyUniforms,
    skyDome,
    weatherUniforms,
    rainLines,
    rainMaterial,
    rainPositions,
    snowPoints,
    snowMaterial,
    skyCanvas,
    skyTexture,
    zoneMesh,
    dynamicColliders,
    addDynamicCollider,
    removeDynamicCollider,
    pushOutCircle,
    raycastColliders,
    raycastWorldSegment,
    pointBlocked,
    groundHeight,
    surfaceHeight,
    findSafeLandingSpot,
    waterLevel: WATER_LEVEL,
    getWaterDepth,
    isFreeGround,
    inHill,
    christmasDecor,
  };
}
