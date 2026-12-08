import * as THREE from 'three';

export type InstancedLayerKind = 'veg' | 'grass' | 'shrub' | 'detail' | 'struct';

/**
 * Spatial density tier computed per Quadtree leaf:
 *  - 0: sparse (open beaches / outskirts — keep full density, coarse nodes)
 *  - 1: medium (rolling hills / woodland edges — gentle far-ring thinning)
 *  - 2: dense  (Vila yards / dense forests — tight leaf bounds, earlier LOD1 & mid-far overdraw thinning)
 */
export type DensityTier = 0 | 1 | 2;

/**
 * Hardware culling tier for adaptive mobile/desktop budgeting:
 *  - 0: Desktop / high-end GPU (full budgets, full dual-LOD)
 *  - 1: Mid-range Android & iOS (tight Vila LOD1 handoff, front-to-back instance caps, skip micro-scatter)
 *  - 2: Entry mobile / thermal guard (single-draw-call LOD1 grass/shrub collapse, aggressive Vila budgets)
 */
export type MobileCullTier = 0 | 1 | 2;

export interface QuadtreeLayerConfig {
  kind: InstancedLayerKind;
  lod0Mesh: THREE.InstancedMesh;
  lod1Mesh: THREE.InstancedMesh | null;
  /** World-space XYZ center of each instance (length = count * 3). */
  posXYZ: Float32Array;
  /** World-space 4x4 transform matrix of each instance (length = count * 16). */
  matrices: Float32Array;
  /** Per-instance RGB colors (length = count * 3). */
  colors: Float32Array;
  count: number;
  nearDist: number;
  farDist: number;
  /** Bounding margin (meters) added around instances for canopy/wind sway so frustum never clips edges. */
  aabbPad: number;
  /** Max instances per leaf before subdividing (lower = tighter culling in dense areas like Vila). */
  maxLeafInstances?: number;
  /** Maximum quadtree subdivision depth. */
  maxDepth?: number;
  /** Minimum leaf cell width in meters. */
  minCellSize?: number;
  /** True for decorative micro-scatter (flowers/ferns) that can be skipped on mid-range mobile to save draw calls. */
  microScatter?: boolean;
}

interface QuadNode {
  id: number;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  cx: number;
  cy: number;
  cz: number;
  radius: number;
  /** Contiguous inclusive start index in spatially reordered layer arrays. */
  start: number;
  /** Contiguous exclusive end index in spatially reordered layer arrays. */
  end: number;
  /** Instances per square meter inside this node's footprint. */
  density: number;
  /** Pre-classified density bucket (0=sparse, 1=medium, 2=dense). */
  densityTier: DensityTier;
  children: (QuadNode | null)[] | null;
}

export interface QuadtreeInstancedLayer {
  kind: InstancedLayerKind;
  microScatter: boolean;
  count: number;
  posXYZ: Float32Array;
  matrices: Float32Array;
  colors: Float32Array;
  lod0Mesh: THREE.InstancedMesh;
  lod1Mesh: THREE.InstancedMesh | null;
  nearDist: number;
  farDist: number;
  aabbPad: number;
  root: QuadNode | null;
  leafCount: number;
  denseLeafCount: number;
  lastVisibleCount0: number;
  lastVisibleCount1: number;
  lastVisitedLeaves: number;
  lastSig0: number;
  lastSig1: number;
  lastUploadSkipped: boolean;
}

export interface QuadtreeCullParams {
  camX: number;
  camZ: number;
  lodMult: number;
  effectiveVis: number;
  grassDensity: number;
  quality: number;
  mobileTier: MobileCullTier;
  updateStructLayers: boolean;
  /** Optional active camera frustum for 3D view-frustum culling. */
  frustum: THREE.Frustum | null;
  /** Exact camera world XZ position for straddling-leaf horizontal cone tests. */
  frustumOriginX: number;
  frustumOriginZ: number;
  /** Camera look forward XZ (unit vector) for fast per-instance dot fallback on frustum-straddling leaves. */
  fwdX: number;
  fwdZ: number;
  /** Cosine of half horizontal FOV + safety margin for fast straddling-leaf rejection. */
  minCosAngle: number;
  /** When true (e.g. high-altitude skydive/plane), hide tiny ground grass/shrub/detail layers to maximize airborne FPS. */
  hideGroundFoliage?: boolean;
}

export interface QuadtreeLayerStats {
  totalInstances: number;
  visibleLod0: number;
  visibleLod1: number;
  culledInstances: number;
  totalLeaves: number;
  denseLeaves: number;
  visitedLeaves: number;
  activeDrawCalls: number;
  skippedGpuUploads: number;
}

// ---------------------------------------------------------------------------
// Module-scoped zero-GC scratch helpers (NEVER allocate inside cull traversal)
// ---------------------------------------------------------------------------
const _projScreenMatrix = new THREE.Matrix4();
const _frustum = new THREE.Frustum();
const _camForward = new THREE.Vector3();
const _tmpSphere = new THREE.Sphere();

const ALL_PLANES_MASK = 0x3f; // 6 frustum planes (bits 0..5)
const FRUSTUM_OUTSIDE = -1;

// Pre-allocated scratch buffers for zero-GC front-to-back child sorting up to maxDepth 9
const MAX_TRAVERSE_DEPTH = 10;
const _sortNodes: (QuadNode | null)[][] = Array.from({ length: MAX_TRAVERSE_DEPTH }, () => [null, null, null, null]);
const _sortDists: Float64Array[] = Array.from({ length: MAX_TRAVERSE_DEPTH }, () => new Float64Array(4));

/**
 * Plane-masked 3-state AABB vs Frustum classification (zero allocations).
 * Only tests planes whose bit is set in `inMask`:
 *  - Returns FRUSTUM_OUTSIDE (-1) if the box is completely outside any active plane -> prune whole branch!
 *  - Returns 0 if the box is completely inside ALL active planes -> children skip frustum tests completely!
 *  - Returns non-zero `outMask` containing ONLY the planes the box straddles -> children skip already-inside planes!
 */
function classifyBoxFrustumMasked(
  frustum: THREE.Frustum,
  inMask: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): number {
  const planes = frustum.planes;
  let outMask = 0;
  for (let i = 0; i < 6; i++) {
    const bit = 1 << i;
    if ((inMask & bit) === 0) continue;
    const plane = planes[i];
    const nx = plane.normal.x;
    const ny = plane.normal.y;
    const nz = plane.normal.z;
    const c = plane.constant;

    // Positive vertex (farthest along plane normal)
    const px = nx >= 0 ? maxX : minX;
    const py = ny >= 0 ? maxY : minY;
    const pz = nz >= 0 ? maxZ : minZ;
    if (nx * px + ny * py + nz * pz + c < 0) {
      return FRUSTUM_OUTSIDE;
    }

    // Negative vertex (nearest along plane normal): if outside, box straddles this plane -> keep bit for children
    const qx = nx >= 0 ? minX : maxX;
    const qy = ny >= 0 ? minY : maxY;
    const qz = nz >= 0 ? minZ : maxZ;
    if (nx * qx + ny * qy + nz * qz + c < 0) {
      outMask |= bit;
    }
  }
  return outMask;
}

/** Fast 6-plane AABB frustum intersection helper for world spatial chunks (zero allocations). */
export function isBoxInFrustum(
  frustum: THREE.Frustum,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): boolean {
  const planes = frustum.planes;
  for (let i = 0; i < 6; i++) {
    const plane = planes[i];
    const nx = plane.normal.x;
    const ny = plane.normal.y;
    const nz = plane.normal.z;
    const px = nx >= 0 ? maxX : minX;
    const py = ny >= 0 ? maxY : minY;
    const pz = nz >= 0 ? maxZ : minZ;
    if (nx * px + ny * py + nz * pz + plane.constant < 0) {
      return false;
    }
  }
  return true;
}

/** Squared horizontal distance from point (x, z) to 2D AABB [minX..maxX, minZ..maxZ]. */
function pointToBoxMinDistSqXZ(
  x: number,
  z: number,
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
): number {
  const dx = x < minX ? minX - x : x > maxX ? x - maxX : 0;
  const dz = z < minZ ? minZ - z : z > maxZ ? z - maxZ : 0;
  return dx * dx + dz * dz;
}

/** Squared horizontal distance from point (x, z) to the farthest corner of 2D AABB. */
function pointToBoxMaxDistSqXZ(
  x: number,
  z: number,
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
): number {
  const dx = Math.max(Math.abs(x - minX), Math.abs(x - maxX));
  const dz = Math.max(Math.abs(z - minZ), Math.abs(z - maxZ));
  return dx * dx + dz * dz;
}

/** Fast 32-bit FNV-1a mix step for buffer upload dirty detection. */
function mixHash(h: number, val: number): number {
  return Math.imul((h ^ val) | 0, 16777619) | 0;
}

/**
 * Extracts camera frustum & 3D forward vector into module-scoped scratch objects.
 * Returns null if camera is not provided.
 */
export function extractCameraFrustum(camera?: THREE.Camera | null): {
  frustum: THREE.Frustum;
  originX: number;
  originZ: number;
  fwdX: number;
  fwdY: number;
  fwdZ: number;
  lookX: number;
  lookZ: number;
  minCosAngle: number;
} | null {
  if (!camera) return null;
  camera.updateMatrixWorld();
  _projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frustum.setFromProjectionMatrix(_projScreenMatrix);
  camera.getWorldDirection(_camForward);
  const fLenXZ = Math.hypot(_camForward.x, _camForward.z);
  const lookX = fLenXZ > 1e-4 ? _camForward.x / fLenXZ : 0;
  const lookZ = fLenXZ > 1e-4 ? _camForward.z / fLenXZ : -1;

  // Compute generous horizontal cone cosine for straddling-leaf instance tests
  let minCosAngle = -0.25;
  if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
    const persp = camera as THREE.PerspectiveCamera;
    const vFovRad = THREE.MathUtils.degToRad(persp.fov || 65);
    const aspect = persp.aspect || 1.78;
    const hHalfFov = Math.atan(Math.tan(vFovRad * 0.5) * aspect);
    // Add generous 24deg safety padding so tree crowns & fast turns never clip between throttled re-culls
    minCosAngle = Math.cos(Math.min(Math.PI * 0.88, hHalfFov + 0.42));
  }
  return {
    frustum: _frustum,
    originX: camera.position.x,
    originZ: camera.position.z,
    fwdX: _camForward.x,
    fwdY: _camForward.y,
    fwdZ: _camForward.z,
    lookX,
    lookZ,
    minCosAngle,
  };
}

/** Fast sphere-in-frustum helper (reuses module scratch sphere, zero GC). */
export function isSphereInFrustum(
  frustum: THREE.Frustum,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
): boolean {
  _tmpSphere.center.set(cx, cy, cz);
  _tmpSphere.radius = radius;
  return frustum.intersectsSphere(_tmpSphere);
}

/**
 * Classifies a leaf's instance density (instances/m²) into 3 tiers per vegetation type.
 */
function classifyDensityTier(kind: InstancedLayerKind, density: number): DensityTier {
  if (kind === 'grass') {
    return density >= 0.022 ? 2 : density >= 0.010 ? 1 : 0;
  }
  if (kind === 'shrub') {
    return density >= 0.014 ? 2 : density >= 0.006 ? 1 : 0;
  }
  if (kind === 'veg') {
    return density >= 0.010 ? 2 : density >= 0.0045 ? 1 : 0;
  }
  return density >= 0.018 ? 2 : density >= 0.008 ? 1 : 0;
}

/**
 * Computes the front-to-back visible instance budget for a layer based on device tier.
 * Because the Quadtree visits leaves strictly nearest-first, capping far instances keeps
 * nearby Vila foliage 100% lush while bounding mid-range Android/iOS GPU draw cost!
 */
function resolveMobileInstanceBudget(
  kind: InstancedLayerKind,
  mobileTier: MobileCullTier,
  quality: number,
  totalCount: number,
): number {
  if (mobileTier === 0) return totalCount;
  if (kind === 'grass') {
    if (mobileTier === 2) return Math.min(totalCount, 120);
    return Math.min(totalCount, quality >= 2 ? 220 : 160);
  }
  if (kind === 'shrub') {
    if (mobileTier === 2) return Math.min(totalCount, 75);
    return Math.min(totalCount, quality >= 2 ? 135 : 95);
  }
  if (kind === 'veg') {
    if (mobileTier === 2) return Math.min(totalCount, 185);
    return Math.min(totalCount, quality >= 2 ? 290 : 225);
  }
  return totalCount;
}

/**
 * Builds an Adaptive Density Spatial Quadtree over an instanced layer and
 * spatially reorders `posXYZ`, `matrices`, and `colors` in-place into contiguous leaf order.
 *
 * Benefits:
 * - Dense zones (e.g. Vila Oeste / Vila Leste / Floresta) subdivide tightly down to ~14-20m leaves for razor-tight frustum pruning.
 * - Sparse zones stay in coarse parent leaves to minimize tree depth and traversal overhead.
 * - Contiguous leaf storage allows single-call `Float32Array.set(subarray)` bulk copies!
 * - Each leaf stores its density tier (0/1/2) for adaptive LOD transitions & mobile overdraw reduction.
 */
export function buildQuadtreeInstancedLayer(cfg: QuadtreeLayerConfig): QuadtreeInstancedLayer {
  const {
    kind,
    lod0Mesh,
    lod1Mesh,
    posXYZ,
    matrices,
    colors,
    count,
    nearDist,
    farDist,
    aabbPad,
  } = cfg;

  const microScatter = Boolean(cfg.microScatter);
  const maxLeafInstances =
    cfg.maxLeafInstances ?? (kind === 'grass' ? 44 : kind === 'shrub' ? 32 : kind === 'veg' ? 24 : 44);
  const maxDepth = Math.min(MAX_TRAVERSE_DEPTH - 1, cfg.maxDepth ?? 7);
  const minCellSize = cfg.minCellSize ?? (kind === 'grass' ? 14 : kind === 'shrub' ? 18 : 20);

  if (count <= 0) {
    return {
      kind,
      microScatter,
      count: 0,
      posXYZ,
      matrices,
      colors,
      lod0Mesh,
      lod1Mesh,
      nearDist,
      farDist,
      aabbPad,
      root: null,
      leafCount: 0,
      denseLeafCount: 0,
      lastVisibleCount0: 0,
      lastVisibleCount1: 0,
      lastVisitedLeaves: 0,
      lastSig0: 0,
      lastSig1: 0,
      lastUploadSkipped: false,
    };
  }

  // Compute global XZ bounds
  let gMinX = Infinity;
  let gMaxX = -Infinity;
  let gMinZ = Infinity;
  let gMaxZ = -Infinity;
  for (let i = 0; i < count; i++) {
    const x = posXYZ[i * 3];
    const z = posXYZ[i * 3 + 2];
    if (x < gMinX) gMinX = x;
    if (x > gMaxX) gMaxX = x;
    if (z < gMinZ) gMinZ = z;
    if (z > gMaxZ) gMaxZ = z;
  }

  // Initial index permutation array; will be partitioned in-place into leaf order
  const order = new Uint32Array(count);
  for (let i = 0; i < count; i++) order[i] = i;

  // Temporary scratch buffer for quadrant partitioning (reused across recursion)
  const scratch = new Uint32Array(count);
  let leafCount = 0;
  let denseLeafCount = 0;
  let nextNodeId = 1;

  const computeNodeBounds = (start: number, end: number): [number, number, number, number, number, number] => {
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    for (let k = start; k < end; k++) {
      const idx3 = order[k] * 3;
      const x = posXYZ[idx3];
      const y = posXYZ[idx3 + 1];
      const z = posXYZ[idx3 + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    return [
      minX - aabbPad,
      minY - aabbPad * 0.5,
      minZ - aabbPad,
      maxX + aabbPad,
      maxY + aabbPad * 1.4,
      maxZ + aabbPad,
    ];
  };

  const buildNode = (
    start: number,
    end: number,
    cellMinX: number,
    cellMinZ: number,
    cellMaxX: number,
    cellMaxZ: number,
    depth: number,
  ): QuadNode => {
    const id = nextNodeId++;
    const n = end - start;
    const [minX, minY, minZ, maxX, maxY, maxZ] = computeNodeBounds(start, end);
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const rx = (maxX - minX) * 0.5;
    const ry = (maxY - minY) * 0.5;
    const rz = (maxZ - minZ) * 0.5;
    const radius = Math.sqrt(rx * rx + ry * ry + rz * rz);
    const rawSpanX = Math.max(4, maxX - minX - aabbPad * 2);
    const rawSpanZ = Math.max(4, maxZ - minZ - aabbPad * 2);
    const footprintArea = Math.max(64, rawSpanX * rawSpanZ);
    const density = n / footprintArea;
    const densityTier = classifyDensityTier(kind, density);

    const spanX = cellMaxX - cellMinX;
    const spanZ = cellMaxZ - cellMinZ;

    // Density-adaptive subdivision: dense Vila clusters subdivide deeper for razor-tight frustum pruning
    const effectiveMaxLeaf = densityTier === 2 ? Math.max(12, Math.floor(maxLeafInstances * 0.65)) : maxLeafInstances;
    if (n <= effectiveMaxLeaf || depth >= maxDepth || (spanX <= minCellSize && spanZ <= minCellSize)) {
      leafCount++;
      if (densityTier === 2) denseLeafCount++;
      return {
        id,
        minX,
        minY,
        minZ,
        maxX,
        maxY,
        maxZ,
        cx,
        cy,
        cz,
        radius,
        start,
        end,
        density,
        densityTier,
        children: null,
      };
    }

    const midX = (cellMinX + cellMaxX) * 0.5;
    const midZ = (cellMinZ + cellMaxZ) * 0.5;

    // Count instances per quadrant: 0=SW(x<mid,z<mid), 1=SE(x>=mid,z<mid), 2=NW(x<mid,z>=mid), 3=NE(x>=mid,z>=mid)
    let c0 = 0;
    let c1 = 0;
    let c2 = 0;
    let c3 = 0;
    for (let k = start; k < end; k++) {
      const idx3 = order[k] * 3;
      const q = (posXYZ[idx3] >= midX ? 1 : 0) | (posXYZ[idx3 + 2] >= midZ ? 2 : 0);
      if (q === 0) c0++;
      else if (q === 1) c1++;
      else if (q === 2) c2++;
      else c3++;
    }

    // Guard against degenerate stacked points where all instances land in one quadrant
    if (c0 === n || c1 === n || c2 === n || c3 === n) {
      leafCount++;
      if (densityTier === 2) denseLeafCount++;
      return {
        id,
        minX,
        minY,
        minZ,
        maxX,
        maxY,
        maxZ,
        cx,
        cy,
        cz,
        radius,
        start,
        end,
        density,
        densityTier,
        children: null,
      };
    }

    const o0 = start;
    const o1 = o0 + c0;
    const o2 = o1 + c1;
    const o3 = o2 + c2;
    let w0 = o0;
    let w1 = o1;
    let w2 = o2;
    let w3 = o3;

    for (let k = start; k < end; k++) {
      const origIdx = order[k];
      const idx3 = origIdx * 3;
      const q = (posXYZ[idx3] >= midX ? 1 : 0) | (posXYZ[idx3 + 2] >= midZ ? 2 : 0);
      if (q === 0) scratch[w0++] = origIdx;
      else if (q === 1) scratch[w1++] = origIdx;
      else if (q === 2) scratch[w2++] = origIdx;
      else scratch[w3++] = origIdx;
    }
    for (let k = start; k < end; k++) {
      order[k] = scratch[k];
    }

    const children: (QuadNode | null)[] = [
      c0 > 0 ? buildNode(o0, o1, cellMinX, cellMinZ, midX, midZ, depth + 1) : null,
      c1 > 0 ? buildNode(o1, o2, midX, cellMinZ, cellMaxX, midZ, depth + 1) : null,
      c2 > 0 ? buildNode(o2, o3, cellMinX, midZ, midX, cellMaxZ, depth + 1) : null,
      c3 > 0 ? buildNode(o3, end, midX, midZ, cellMaxX, cellMaxZ, depth + 1) : null,
    ];

    return {
      id,
      minX,
      minY,
      minZ,
      maxX,
      maxY,
      maxZ,
      cx,
      cy,
      cz,
      radius,
      start,
      end,
      density,
      densityTier,
      children,
    };
  };

  const root = buildNode(0, count, gMinX - 1, gMinZ - 1, gMaxX + 1, gMaxZ + 1, 0);

  // Spatially reorder flat typed arrays into Quadtree leaf order for O(1) subarray bulk copies!
  const sortedPosXYZ = new Float32Array(count * 3);
  const sortedMatrices = new Float32Array(count * 16);
  const sortedColors = new Float32Array(count * 3);

  for (let dst = 0; dst < count; dst++) {
    const src = order[dst];
    const s3 = src * 3;
    const d3 = dst * 3;
    sortedPosXYZ[d3] = posXYZ[s3];
    sortedPosXYZ[d3 + 1] = posXYZ[s3 + 1];
    sortedPosXYZ[d3 + 2] = posXYZ[s3 + 2];

    sortedColors[d3] = colors[s3];
    sortedColors[d3 + 1] = colors[s3 + 1];
    sortedColors[d3 + 2] = colors[s3 + 2];

    const s16 = src * 16;
    const d16 = dst * 16;
    sortedMatrices.set(matrices.subarray(s16, s16 + 16), d16);
  }

  return {
    kind,
    microScatter,
    count,
    posXYZ: sortedPosXYZ,
    matrices: sortedMatrices,
    colors: sortedColors,
    lod0Mesh,
    lod1Mesh,
    nearDist,
    farDist,
    aabbPad,
    root,
    leafCount,
    denseLeafCount,
    lastVisibleCount0: 0,
    lastVisibleCount1: 0,
    lastVisitedLeaves: 0,
    lastSig0: 0,
    lastSig1: 0,
    lastUploadSkipped: false,
  };
}

function hideLayerMeshes(layer: QuadtreeInstancedLayer): void {
  const m0 = layer.lod0Mesh;
  const m1 = layer.lod1Mesh;
  if (layer.lastVisibleCount0 > 0 || m0.visible) {
    m0.count = 0;
    m0.visible = false;
    layer.lastVisibleCount0 = 0;
    layer.lastSig0 = 0;
  }
  if (m1 && (layer.lastVisibleCount1 > 0 || m1.visible)) {
    m1.count = 0;
    m1.visible = false;
    layer.lastVisibleCount1 = 0;
    layer.lastSig1 = 0;
  }
  layer.lastVisitedLeaves = 0;
  layer.lastUploadSkipped = true;
}

/**
 * Traverses a layer's Adaptive Density Quadtree front-to-back with Plane-Masked 3-state Frustum Culling,
 * mobile single-draw-call LOD collapse, front-to-back instance budgeting, and GPU bufferSubData skipping.
 */
export function cullAndPackQuadtreeLayer(
  layer: QuadtreeInstancedLayer,
  params: QuadtreeCullParams,
): void {
  if ((layer.kind === 'detail' || layer.kind === 'struct') && !params.updateStructLayers) {
    return;
  }

  const m0 = layer.lod0Mesh;
  const m1 = layer.lod1Mesh;

  if (!layer.root || layer.count === 0) {
    hideLayerMeshes(layer);
    return;
  }

  const {
    camX,
    camZ,
    lodMult,
    effectiveVis,
    grassDensity,
    quality,
    mobileTier,
    frustum,
    frustumOriginX,
    frustumOriginZ,
    fwdX,
    fwdZ,
    minCosAngle,
  } = params;

  // Hide tiny ground foliage & micro-details while high in the plane/skydive (invisible from altitude, huge GPU win!)
  if (params.hideGroundFoliage && (layer.kind === 'grass' || layer.kind === 'shrub' || layer.kind === 'detail')) {
    hideLayerMeshes(layer);
    return;
  }

  // Skip microscopic decorative scatter (tiny flowers/ferns) on mid-range & entry Android/iOS (-2 draw calls in Vila!)
  if (layer.microScatter && (mobileTier >= 1 || quality <= 1)) {
    hideLayerMeshes(layer);
    return;
  }

  if (layer.kind === 'grass' && grassDensity <= 0) {
    hideLayerMeshes(layer);
    return;
  }

  if (layer.kind === 'shrub' && (quality <= 0 || grassDensity <= 0)) {
    hideLayerMeshes(layer);
    return;
  }

  const isDenseGroundFoliage = layer.kind === 'grass' || layer.kind === 'shrub';

  // Mobile Single-Draw-Call LOD1 Collapse: on entry mobile or low-medium mobile grass/shrubs,
  // route all visible tufts into ultra-light LOD1 (4-6 tris) so each ground foliage layer emits ONLY 1 draw call instead of 2!
  const collapseToLod1 = Boolean(
    m1 && isDenseGroundFoliage && (mobileTier >= 2 || (mobileTier === 1 && quality <= 1)),
  );

  const grassStep =
    grassDensity <= 0 ? 999999 : grassDensity === 1 || mobileTier >= 2 ? 2 : quality <= 1 ? 2 : 1;
  const shrubStep =
    quality <= 0 || grassDensity <= 0 ? 999999 : grassDensity === 1 || mobileTier >= 2 ? 2 : 1;
  const baseStep = layer.kind === 'grass' ? grassStep : layer.kind === 'shrub' ? shrubStep : 1;

  const grassScale = grassDensity <= 0 ? 0 : grassDensity === 1 ? 0.78 : mobileTier === 2 ? 0.76 : mobileTier === 1 ? 0.88 : 1;
  const rangeScale = isDenseGroundFoliage ? lodMult * grassScale : lodMult;
  const mobileNearBias =
    layer.kind === 'veg'
      ? mobileTier === 2
        ? 0.74
        : mobileTier === 1
          ? 0.86
          : 1.0
      : mobileTier === 2
        ? 0.64
        : mobileTier === 1
          ? 0.78
          : 1.0;
  const near = layer.nearDist * rangeScale * mobileNearBias;
  const farCap =
    layer.kind === 'detail'
      ? Math.min(effectiveVis, layer.farDist * lodMult * (mobileTier >= 1 ? 0.82 : 1.0))
      : isDenseGroundFoliage
        ? layer.farDist * rangeScale
        : Math.min(effectiveVis + 35, layer.farDist * Math.max(0.75, lodMult));

  const nearSq = near * near;
  const farSq = farCap * farCap;
  // Tighter 360-degree near-camera safety bubble (covers character shadows & rapid turns without keeping distant back-camera foliage)
  const safetyBubbleSq =
    layer.kind === 'veg' || layer.kind === 'struct'
      ? mobileTier >= 1
        ? 18 * 18
        : 24 * 24
      : mobileTier >= 1
        ? 10 * 10
        : 14 * 14;

  const maxLayerInstances = resolveMobileInstanceBudget(layer.kind, mobileTier, quality, layer.count);

  const matArr0 = m0.instanceMatrix.array as Float32Array;
  const colArr0 = m0.instanceColor ? (m0.instanceColor.array as Float32Array) : null;
  const matArr1 = m1 ? (m1.instanceMatrix.array as Float32Array) : null;
  const colArr1 = m1 && m1.instanceColor ? (m1.instanceColor.array as Float32Array) : null;
  const srcMat = layer.matrices;
  const srcCol = layer.colors;
  const posXYZ = layer.posXYZ;

  let c0 = 0;
  let c1 = 0;
  let visitedLeaves = 0;
  let sig0 = 2166136261 | 0;
  let sig1 = 2166136261 | 0;

  const visit = (node: QuadNode, parentPlaneMask: number, depth: number): void => {
    // Early-out once front-to-back mobile instance budget is filled (skips all remaining far Vila branches!)
    if (c0 + c1 >= maxLayerInstances) return;

    // 1. O(1) radial distance rejection on node AABB
    const minDistSq = pointToBoxMinDistSqXZ(camX, camZ, node.minX, node.minZ, node.maxX, node.maxZ);
    if (minDistSq > farSq) return;

    // 2. Hierarchical Plane-Masked Frustum Culling:
    //    Only tests planes the parent straddled; clears bits for planes fully satisfied!
    let planeMask = parentPlaneMask;
    if (frustum && planeMask !== 0 && minDistSq > safetyBubbleSq) {
      planeMask = classifyBoxFrustumMasked(
        frustum,
        planeMask,
        node.minX,
        node.minY,
        node.minZ,
        node.maxX,
        node.maxY,
        node.maxZ,
      );
      if (planeMask === FRUSTUM_OUTSIDE) return;
    }

    // 3. Recurse internal nodes in strict Front-to-Back order (maximizes GPU Early-Z & mobile budget priority!)
    if (node.children) {
      const ch = node.children;
      if (depth < MAX_TRAVERSE_DEPTH) {
        const nodes = _sortNodes[depth];
        const dists = _sortDists[depth];
        let countCh = 0;
        for (let k = 0; k < 4; k++) {
          const child = ch[k];
          if (!child) continue;
          const dx = child.cx - camX;
          const dz = child.cz - camZ;
          const dSq = dx * dx + dz * dz;
          // Insertion sort into tiny 4-element scratch array (zero GC)
          let j = countCh;
          while (j > 0 && dists[j - 1] > dSq) {
            dists[j] = dists[j - 1];
            nodes[j] = nodes[j - 1];
            j--;
          }
          dists[j] = dSq;
          nodes[j] = child;
          countCh++;
        }
        for (let k = 0; k < countCh; k++) {
          visit(nodes[k]!, planeMask, depth + 1);
          if (c0 + c1 >= maxLayerInstances) return;
        }
      } else {
        if (ch[0]) visit(ch[0], planeMask, depth + 1);
        if (ch[1]) visit(ch[1], planeMask, depth + 1);
        if (ch[2]) visit(ch[2], planeMask, depth + 1);
        if (ch[3]) visit(ch[3], planeMask, depth + 1);
      }
      return;
    }

    // 4. Leaf node packing!
    visitedLeaves++;
    const start = node.start;
    const end = node.end;
    const count = end - start;
    const remainingBudget = maxLayerInstances - (c0 + c1);
    if (remainingBudget <= 0) return;

    const maxDistSq = pointToBoxMaxDistSqXZ(camX, camZ, node.minX, node.minZ, node.maxX, node.maxZ);

    // Density-tier adaptive LOD & Vila overdraw thinning:
    // - Dense Vila tier (2): hand off LOD0->LOD1 earlier on mobile to slash canopy/frond fragment overdraw
    const denseFactor =
      layer.kind === 'veg'
        ? mobileTier === 2
          ? 0.68
          : mobileTier === 1
            ? 0.78
            : 0.88
        : mobileTier === 2
          ? 0.42
          : mobileTier === 1
            ? 0.54
            : 0.72;
    const leafNearSq = collapseToLod1 ? 0 : node.densityTier === 2 && m1 ? nearSq * denseFactor : nearSq;

    let leafStep = baseStep;
    if (isDenseGroundFoliage) {
      if (node.densityTier === 2) {
        if (minDistSq > nearSq * (mobileTier >= 1 ? 0.85 : 1.18) && (quality <= 1 || mobileTier >= 1)) {
          leafStep = Math.max(leafStep, 3);
        } else if (minDistSq > nearSq * (mobileTier >= 1 ? 0.44 : 0.62)) {
          leafStep = Math.max(leafStep, 2);
        }
      } else if (node.densityTier === 1 && minDistSq > nearSq * (mobileTier >= 1 ? 0.72 : 0.96)) {
        leafStep = Math.max(leafStep, 2);
      }
    }

    const fullyInside = planeMask === 0;

    // FAST PATH A: Entire leaf is inside frustum & fully within LOD0 & fits in budget -> single bulk memcpy!
    if (!collapseToLod1 && leafStep === 1 && fullyInside && maxDistSq <= leafNearSq && count <= remainingBudget) {
      matArr0.set(srcMat.subarray(start * 16, end * 16), c0 * 16);
      if (colArr0) colArr0.set(srcCol.subarray(start * 3, end * 3), c0 * 3);
      c0 += count;
      sig0 = mixHash(sig0, (node.id << 4) | 1);
      return;
    }

    // FAST PATH B: Entire leaf is inside frustum & cleanly in LOD1 ring (or collapsed to LOD1) & fits in budget -> single bulk memcpy!
    if (
      leafStep === 1 &&
      fullyInside &&
      matArr1 &&
      (collapseToLod1 || minDistSq > leafNearSq) &&
      maxDistSq <= farSq &&
      count <= remainingBudget
    ) {
      matArr1.set(srcMat.subarray(start * 16, end * 16), c1 * 16);
      if (colArr1) colArr1.set(srcCol.subarray(start * 3, end * 3), c1 * 3);
      c1 += count;
      sig1 = mixHash(sig1, (node.id << 4) | 2);
      return;
    }

    // BOUNDARY PATH: Per-instance distance + fast horizontal cone rejection on frustum-straddling leaves
    const checkCone = Boolean(frustum && planeMask !== 0);
    const prevC0 = c0;
    const prevC1 = c1;
    let localHash0 = 0;
    let localHash1 = 0;

    for (let i = start; i < end; i += leafStep) {
      if (c0 + c1 >= maxLayerInstances) break;
      const i3 = i * 3;
      const ix = posXYZ[i3];
      const iz = posXYZ[i3 + 2];
      const dx = ix - camX;
      const dz = iz - camZ;
      const dSq = dx * dx + dz * dz;
      if (dSq > farSq) continue;

      if (checkCone && dSq > safetyBubbleSq) {
        const cdx = ix - frustumOriginX;
        const cdz = iz - frustumOriginZ;
        const cdSq = cdx * cdx + cdz * cdz;
        if (cdSq > safetyBubbleSq) {
          const dot = cdx * fwdX + cdz * fwdZ;
          if (minCosAngle >= 0) {
            if (dot <= 0 || dot * dot < minCosAngle * minCosAngle * cdSq) continue;
          } else if (dot < 0 && dot * dot > minCosAngle * minCosAngle * cdSq) {
            continue;
          }
        }
      }

      if (!collapseToLod1 && dSq <= leafNearSq) {
        const d = c0 * 16;
        const s = i * 16;
        matArr0[d] = srcMat[s];
        matArr0[d + 1] = srcMat[s + 1];
        matArr0[d + 2] = srcMat[s + 2];
        matArr0[d + 3] = srcMat[s + 3];
        matArr0[d + 4] = srcMat[s + 4];
        matArr0[d + 5] = srcMat[s + 5];
        matArr0[d + 6] = srcMat[s + 6];
        matArr0[d + 7] = srcMat[s + 7];
        matArr0[d + 8] = srcMat[s + 8];
        matArr0[d + 9] = srcMat[s + 9];
        matArr0[d + 10] = srcMat[s + 10];
        matArr0[d + 11] = srcMat[s + 11];
        matArr0[d + 12] = srcMat[s + 12];
        matArr0[d + 13] = srcMat[s + 13];
        matArr0[d + 14] = srcMat[s + 14];
        matArr0[d + 15] = srcMat[s + 15];
        if (colArr0) {
          const dst3 = c0 * 3;
          colArr0[dst3] = srcCol[i3];
          colArr0[dst3 + 1] = srcCol[i3 + 1];
          colArr0[dst3 + 2] = srcCol[i3 + 2];
        }
        localHash0 = mixHash(localHash0, i);
        c0++;
      } else if (matArr1) {
        const d = c1 * 16;
        const s = i * 16;
        matArr1[d] = srcMat[s];
        matArr1[d + 1] = srcMat[s + 1];
        matArr1[d + 2] = srcMat[s + 2];
        matArr1[d + 3] = srcMat[s + 3];
        matArr1[d + 4] = srcMat[s + 4];
        matArr1[d + 5] = srcMat[s + 5];
        matArr1[d + 6] = srcMat[s + 6];
        matArr1[d + 7] = srcMat[s + 7];
        matArr1[d + 8] = srcMat[s + 8];
        matArr1[d + 9] = srcMat[s + 9];
        matArr1[d + 10] = srcMat[s + 10];
        matArr1[d + 11] = srcMat[s + 11];
        matArr1[d + 12] = srcMat[s + 12];
        matArr1[d + 13] = srcMat[s + 13];
        matArr1[d + 14] = srcMat[s + 14];
        matArr1[d + 15] = srcMat[s + 15];
        if (colArr1) {
          const dst3 = c1 * 3;
          colArr1[dst3] = srcCol[i3];
          colArr1[dst3 + 1] = srcCol[i3 + 1];
          colArr1[dst3 + 2] = srcCol[i3 + 2];
        }
        localHash1 = mixHash(localHash1, i);
        c1++;
      }
    }

    if (c0 > prevC0) sig0 = mixHash(sig0, (node.id << 4) ^ localHash0 ^ (c0 - prevC0));
    if (c1 > prevC1) sig1 = mixHash(sig1, (node.id << 4) ^ localHash1 ^ (c1 - prevC1));
  };

  visit(layer.root, frustum ? ALL_PLANES_MASK : 0, 0);

  // Finalize buffer signatures with packed counts so unchanged passes skip GPU bufferSubData completely
  const finalSig0 = c0 === 0 ? 0 : mixHash(sig0, c0);
  const finalSig1 = c1 === 0 ? 0 : mixHash(sig1, c1);
  let skipped = true;

  m0.count = c0;
  m0.visible = c0 > 0;
  if (c0 > 0 && (finalSig0 !== layer.lastSig0 || c0 !== layer.lastVisibleCount0)) {
    m0.instanceMatrix.clearUpdateRanges();
    m0.instanceMatrix.addUpdateRange(0, c0 * 16);
    m0.instanceMatrix.needsUpdate = true;
    if (m0.instanceColor) {
      m0.instanceColor.clearUpdateRanges();
      m0.instanceColor.addUpdateRange(0, c0 * 3);
      m0.instanceColor.needsUpdate = true;
    }
    skipped = false;
  }
  layer.lastVisibleCount0 = c0;
  layer.lastSig0 = finalSig0;

  if (m1) {
    m1.count = c1;
    m1.visible = c1 > 0;
    if (c1 > 0 && (finalSig1 !== layer.lastSig1 || c1 !== layer.lastVisibleCount1)) {
      m1.instanceMatrix.clearUpdateRanges();
      m1.instanceMatrix.addUpdateRange(0, c1 * 16);
      m1.instanceMatrix.needsUpdate = true;
      if (m1.instanceColor) {
        m1.instanceColor.clearUpdateRanges();
        m1.instanceColor.addUpdateRange(0, c1 * 3);
        m1.instanceColor.needsUpdate = true;
      }
      skipped = false;
    }
    layer.lastVisibleCount1 = c1;
    layer.lastSig1 = finalSig1;
  }

  layer.lastVisitedLeaves = visitedLeaves;
  layer.lastUploadSkipped = skipped;
}

/** Aggregates live Quadtree culling & draw-call stats across a list of layers (zero-side-effect helper). */
export function getQuadtreeLayerStats(layers: QuadtreeInstancedLayer[]): QuadtreeLayerStats {
  let totalInstances = 0;
  let visibleLod0 = 0;
  let visibleLod1 = 0;
  let totalLeaves = 0;
  let denseLeaves = 0;
  let visitedLeaves = 0;
  let activeDrawCalls = 0;
  let skippedGpuUploads = 0;

  for (let i = 0; i < layers.length; i++) {
    const l = layers[i];
    totalInstances += l.count;
    visibleLod0 += l.lastVisibleCount0;
    visibleLod1 += l.lastVisibleCount1;
    totalLeaves += l.leafCount;
    denseLeaves += l.denseLeafCount;
    visitedLeaves += l.lastVisitedLeaves;
    if (l.lod0Mesh.visible && l.lastVisibleCount0 > 0) activeDrawCalls++;
    if (l.lod1Mesh && l.lod1Mesh.visible && l.lastVisibleCount1 > 0) activeDrawCalls++;
    if (l.lastUploadSkipped) skippedGpuUploads++;
  }

  return {
    totalInstances,
    visibleLod0,
    visibleLod1,
    culledInstances: Math.max(0, totalInstances - visibleLod0 - visibleLod1),
    totalLeaves,
    denseLeaves,
    visitedLeaves,
    activeDrawCalls,
    skippedGpuUploads,
  };
}
