import * as THREE from 'three';

export type InstancedLayerKind = 'veg' | 'grass' | 'shrub' | 'detail' | 'struct';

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
}

interface QuadNode {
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
  /** Instances per square meter inside this node's footprint (for density-adaptive LOD thinning). */
  density: number;
  children: (QuadNode | null)[] | null;
}

export interface QuadtreeInstancedLayer {
  kind: InstancedLayerKind;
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
  lastVisibleCount0: number;
  lastVisibleCount1: number;
}

export interface QuadtreeCullParams {
  camX: number;
  camZ: number;
  lodMult: number;
  effectiveVis: number;
  grassDensity: number;
  quality: number;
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
}

// ---------------------------------------------------------------------------
// Module-scoped zero-GC scratch helpers (NEVER allocate inside cull traversal)
// ---------------------------------------------------------------------------
const _projScreenMatrix = new THREE.Matrix4();
const _frustum = new THREE.Frustum();
const _camForward = new THREE.Vector3();
const _tmpSphere = new THREE.Sphere();

const FRUSTUM_OUTSIDE = 0;
const FRUSTUM_INTERSECT = 1;
const FRUSTUM_INSIDE = 2;

/**
 * 3-state AABB vs Frustum plane classification (zero allocations).
 * Returns:
 *  - FRUSTUM_OUTSIDE (0): box is completely outside at least one plane -> prune whole branch!
 *  - FRUSTUM_INSIDE  (2): box is completely inside all 6 planes -> skip frustum tests on children!
 *  - FRUSTUM_INTERSECT (1): box straddles frustum boundary -> recurse into children.
 */
function classifyBoxFrustum(
  frustum: THREE.Frustum,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): number {
  const planes = frustum.planes;
  let allInside = true;
  for (let i = 0; i < 6; i++) {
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

    // Negative vertex (nearest along plane normal)
    if (allInside) {
      const qx = nx >= 0 ? minX : maxX;
      const qy = ny >= 0 ? minY : maxY;
      const qz = nz >= 0 ? minZ : maxZ;
      if (nx * qx + ny * qy + nz * qz + c < 0) {
        allInside = false;
      }
    }
  }
  return allInside ? FRUSTUM_INSIDE : FRUSTUM_INTERSECT;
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

/**
 * Extracts camera frustum & horizontal forward vector into module-scoped scratch objects.
 * Returns null if camera is not provided.
 */
export function extractCameraFrustum(camera?: THREE.Camera | null): {
  frustum: THREE.Frustum;
  originX: number;
  originZ: number;
  fwdX: number;
  fwdZ: number;
  minCosAngle: number;
} | null {
  if (!camera) return null;
  camera.updateMatrixWorld();
  _projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frustum.setFromProjectionMatrix(_projScreenMatrix);
  camera.getWorldDirection(_camForward);
  const fLen = Math.hypot(_camForward.x, _camForward.z);
  const fwdX = fLen > 1e-4 ? _camForward.x / fLen : 0;
  const fwdZ = fLen > 1e-4 ? _camForward.z / fLen : -1;

  // Compute generous horizontal cone cosine for straddling-leaf instance tests
  let minCosAngle = -0.25;
  if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
    const persp = camera as THREE.PerspectiveCamera;
    const vFovRad = THREE.MathUtils.degToRad(persp.fov || 65);
    const aspect = persp.aspect || 1.78;
    const hHalfFov = Math.atan(Math.tan(vFovRad * 0.5) * aspect);
    // Add generous 18deg safety padding so tree crowns & wide-FOV turns never clip
    minCosAngle = Math.cos(Math.min(Math.PI * 0.85, hHalfFov + 0.32));
  }
  return {
    frustum: _frustum,
    originX: camera.position.x,
    originZ: camera.position.z,
    fwdX,
    fwdZ,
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
 * Builds an Adaptive Density Spatial Quadtree over an instanced layer and
 * spatially reorders `posXYZ`, `matrices`, and `colors` in-place into contiguous leaf order.
 *
 * Benefits:
 * - Dense zones (e.g. Vila / Floresta) subdivide tightly down to ~28-36m leaves for fine frustum pruning.
 * - Sparse zones stay in coarse parent leaves to minimize tree depth and traversal overhead.
 * - Contiguous leaf storage allows single-call `Float32Array.set(subarray)` bulk copies!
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

  const maxLeafInstances =
    cfg.maxLeafInstances ?? (kind === 'grass' ? 64 : kind === 'shrub' ? 48 : kind === 'veg' ? 36 : 48);
  const maxDepth = cfg.maxDepth ?? 5;
  const minCellSize = cfg.minCellSize ?? (kind === 'grass' ? 24 : 30);

  if (count <= 0) {
    return {
      kind,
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
      lastVisibleCount0: 0,
      lastVisibleCount1: 0,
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
    const n = end - start;
    const [minX, minY, minZ, maxX, maxY, maxZ] = computeNodeBounds(start, end);
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const rx = (maxX - minX) * 0.5;
    const ry = (maxY - minY) * 0.5;
    const rz = (maxZ - minZ) * 0.5;
    const radius = Math.sqrt(rx * rx + ry * ry + rz * rz);
    const footprintArea = Math.max(100, (maxX - minX) * (maxZ - minZ));
    const density = n / footprintArea;

    const spanX = cellMaxX - cellMinX;
    const spanZ = cellMaxZ - cellMinZ;

    // Density-adaptive subdivision: stop early if sparse or cell is small enough
    if (n <= maxLeafInstances || depth >= maxDepth || (spanX <= minCellSize && spanZ <= minCellSize)) {
      leafCount++;
      return {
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
      return {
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
    lastVisibleCount0: 0,
    lastVisibleCount1: 0,
  };
}

/**
 * Traverses a layer's Adaptive Density Quadtree with 3-state Frustum Culling + radial LOD bands
 * and packs only visible instances into `lod0Mesh` / `lod1Mesh` using bulk `Float32Array.set()` copies.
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
    m0.count = 0;
    m0.visible = false;
    if (m1) {
      m1.count = 0;
      m1.visible = false;
    }
    return;
  }

  const {
    camX,
    camZ,
    lodMult,
    effectiveVis,
    grassDensity,
    quality,
    frustum,
    frustumOriginX,
    frustumOriginZ,
    fwdX,
    fwdZ,
    minCosAngle,
  } = params;

  if (layer.kind === 'grass' && grassDensity <= 0) {
    if (layer.lastVisibleCount0 > 0 || m0.visible) {
      m0.count = 0;
      m0.visible = false;
      layer.lastVisibleCount0 = 0;
    }
    if (m1 && (layer.lastVisibleCount1 > 0 || m1.visible)) {
      m1.count = 0;
      m1.visible = false;
      layer.lastVisibleCount1 = 0;
    }
    return;
  }

  if (layer.kind === 'shrub' && (quality <= 0 || grassDensity <= 0)) {
    if (layer.lastVisibleCount0 > 0 || m0.visible) {
      m0.count = 0;
      m0.visible = false;
      layer.lastVisibleCount0 = 0;
    }
    if (m1 && (layer.lastVisibleCount1 > 0 || m1.visible)) {
      m1.count = 0;
      m1.visible = false;
      layer.lastVisibleCount1 = 0;
    }
    return;
  }

  const grassStep = grassDensity <= 0 ? 999999 : grassDensity === 1 ? 2 : quality <= 1 ? 2 : 1;
  const shrubStep = quality <= 0 || grassDensity <= 0 ? 999999 : grassDensity === 1 ? 2 : 1;
  const grassScale = grassDensity <= 0 ? 0 : grassDensity === 1 ? 0.78 : 1;
  const baseStep = layer.kind === 'grass' ? grassStep : layer.kind === 'shrub' ? shrubStep : 1;

  const rangeScale = layer.kind === 'grass' || layer.kind === 'shrub' ? lodMult * grassScale : lodMult;
  const near = layer.nearDist * rangeScale;
  const farCap =
    layer.kind === 'detail'
      ? Math.min(effectiveVis, layer.farDist * lodMult)
      : layer.kind === 'grass' || layer.kind === 'shrub'
        ? layer.farDist * rangeScale
        : Math.min(effectiveVis + 35, layer.farDist * Math.max(0.78, lodMult));

  const nearSq = near * near;
  const farSq = farCap * farCap;
  // Keep a 360-degree safety bubble right around the player/camera so shadows & instant turns never pop
  const safetyBubbleSq = layer.kind === 'veg' || layer.kind === 'struct' ? 24 * 24 : 14 * 14;
  const isDenseGroundFoliage = layer.kind === 'grass' || layer.kind === 'shrub';

  const matArr0 = m0.instanceMatrix.array as Float32Array;
  const colArr0 = m0.instanceColor ? (m0.instanceColor.array as Float32Array) : null;
  const matArr1 = m1 ? (m1.instanceMatrix.array as Float32Array) : null;
  const colArr1 = m1 && m1.instanceColor ? (m1.instanceColor.array as Float32Array) : null;
  const srcMat = layer.matrices;
  const srcCol = layer.colors;
  const posXYZ = layer.posXYZ;

  let c0 = 0;
  let c1 = 0;

  const visit = (node: QuadNode, parentFrustumState: number): void => {
    // 1. O(1) radial distance rejection on node AABB
    const minDistSq = pointToBoxMinDistSqXZ(camX, camZ, node.minX, node.minZ, node.maxX, node.maxZ);
    if (minDistSq > farSq) return;

    // 2. Hierarchical 3-state Frustum Culling (skip if already INSIDE or overlapping near-camera safety bubble)
    let frustumState = parentFrustumState;
    if (frustum && frustumState === FRUSTUM_INTERSECT && minDistSq > safetyBubbleSq) {
      frustumState = classifyBoxFrustum(
        frustum,
        node.minX,
        node.minY,
        node.minZ,
        node.maxX,
        node.maxY,
        node.maxZ,
      );
      if (frustumState === FRUSTUM_OUTSIDE) return;
    }

    // 3. Recurse internal nodes
    if (node.children) {
      const ch = node.children;
      if (ch[0]) visit(ch[0], frustumState);
      if (ch[1]) visit(ch[1], frustumState);
      if (ch[2]) visit(ch[2], frustumState);
      if (ch[3]) visit(ch[3], frustumState);
      return;
    }

    // 4. Leaf node packing!
    const start = node.start;
    const end = node.end;
    const count = end - start;
    const maxDistSq = pointToBoxMaxDistSqXZ(camX, camZ, node.minX, node.minZ, node.maxX, node.maxZ);

    // Density-adaptive thinning in ultra-dense zones (like the Vila) at mid-to-far grass/shrub range:
    // preserves 100% lush density up close while cutting pixel overdraw in half across dense background yards.
    let leafStep = baseStep;
    if (isDenseGroundFoliage && node.density > 0.022 && minDistSq > nearSq * 0.72) {
      leafStep = Math.max(leafStep, 2);
    }

    // FAST PATH A: Entire leaf is inside frustum (or safety bubble) & fully within LOD0 -> single memcpy!
    if (leafStep === 1 && frustumState === FRUSTUM_INSIDE && maxDistSq <= nearSq) {
      matArr0.set(srcMat.subarray(start * 16, end * 16), c0 * 16);
      if (colArr0) colArr0.set(srcCol.subarray(start * 3, end * 3), c0 * 3);
      c0 += count;
      return;
    }

    // FAST PATH B: Entire leaf is inside frustum & cleanly in the LOD1 ring -> single memcpy!
    if (leafStep === 1 && frustumState === FRUSTUM_INSIDE && matArr1 && minDistSq > nearSq && maxDistSq <= farSq) {
      matArr1.set(srcMat.subarray(start * 16, end * 16), c1 * 16);
      if (colArr1) colArr1.set(srcCol.subarray(start * 3, end * 3), c1 * 3);
      c1 += count;
      return;
    }

    // BOUNDARY PATH: Per-instance distance + cheap horizontal cone test on frustum-straddling leaves
    const checkCone = Boolean(frustum && frustumState === FRUSTUM_INTERSECT);
    for (let i = start; i < end; i += leafStep) {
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

      if (dSq <= nearSq) {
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
        c1++;
      }
    }
  };

  visit(layer.root, frustum ? FRUSTUM_INTERSECT : FRUSTUM_INSIDE);

  // Upload ONLY the visible range to GPU
  m0.count = c0;
  m0.visible = c0 > 0;
  layer.lastVisibleCount0 = c0;
  if (c0 > 0) {
    m0.instanceMatrix.clearUpdateRanges();
    m0.instanceMatrix.addUpdateRange(0, c0 * 16);
    m0.instanceMatrix.needsUpdate = true;
    if (m0.instanceColor) {
      m0.instanceColor.clearUpdateRanges();
      m0.instanceColor.addUpdateRange(0, c0 * 3);
      m0.instanceColor.needsUpdate = true;
    }
  }

  if (m1) {
    m1.count = c1;
    m1.visible = c1 > 0;
    layer.lastVisibleCount1 = c1;
    if (c1 > 0) {
      m1.instanceMatrix.clearUpdateRanges();
      m1.instanceMatrix.addUpdateRange(0, c1 * 16);
      m1.instanceMatrix.needsUpdate = true;
      if (m1.instanceColor) {
        m1.instanceColor.clearUpdateRanges();
        m1.instanceColor.addUpdateRange(0, c1 * 3);
        m1.instanceColor.needsUpdate = true;
      }
    }
  }
}
