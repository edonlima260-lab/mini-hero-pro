import * as THREE from 'three';
import { getHeroGlbCacheStats, pruneUnusedHeroGlbs, disposeAllHeroGlbs } from './glbCharacters';
import {
  getWeaponPbrCacheKey,
  getWeaponPbrCacheSize,
  isSharedCharacterPbrTexture,
  pruneUnusedWeaponPBRMaps,
  disposeAllWeaponPBRMaps,
} from './pbrTextures';
import { WEAPON_SKINS } from './constants';

export interface AssetManagerStats {
  culledThisFrame: number;
  visibleThisFrame: number;
  cachedHeroGlbs: number;
  activeHeroGlbRefs: number;
  cachedWeaponPbrSets: number;
  evictedGlbsTotal: number;
  evictedPbrSetsTotal: number;
  disposedObjectsTotal: number;
}

export interface CullablePositionItem {
  x: number;
  y?: number;
  z: number;
}

export interface MatchCullLists {
  camera: THREE.Camera;
  originX: number;
  originZ: number;
  perfAutoTier: 0 | 1 | 2;
  pickupVisDist: number;
  crateVisDist: number;
  worldVisDist: number;
  activeVehicle: object | null;
  player: object | null;
  groundWeapons: Array<{ x: number; y: number; z: number; g: THREE.Object3D }>;
  ammoPickups: Array<{ x: number; y: number; z: number; g: THREE.Object3D }>;
  backpackPickups: Array<{ x: number; y: number; z: number; g: THREE.Object3D }>;
  dronePickups: Array<{ x: number; y: number; z: number; g: THREE.Object3D }>;
  consumablePickups: Array<{ x: number; y: number; z: number; g: THREE.Object3D }>;
  attachmentPickups: Array<{ x: number; y: number; z: number; g: THREE.Object3D }>;
  fuelCanPickups: Array<{ x: number; y: number; z: number; g: THREE.Object3D }>;
  crates: Array<{ x: number; z: number; m: THREE.Object3D }>;
  deathLootBoxes: Array<{ x: number; y: number; z: number; g: THREE.Object3D }>;
  drops: Array<{ x: number; y: number; z: number; g: THREE.Object3D }>;
  smokeClouds: Array<{ x: number; y: number; z: number; g: THREE.Object3D; radius: number }>;
  vehicles: Array<{ x: number; y: number; z: number; g: THREE.Object3D }>;
  actors: Array<{ x: number; y: number; z: number; hp: number; air: number; veh: object | null; g: THREE.Object3D; inFrustum?: boolean }>;
  cullPickups?: boolean;
  isAirborneHigh?: boolean;
}

// Pre-allocated zero-GC math scratch objects for per-frame frustum culling
const _projScreenMatrix = new THREE.Matrix4();
const _frustum = new THREE.Frustum();
const _sphere = new THREE.Sphere();

/**
 * AssetManager — Smart Frustum/Distance Culling & GPU VRAM LRU Memory Manager for GameEngine.
 * - Eliminates off-camera GPU draw calls and off-screen animation overhead using a zero-GC 6-plane camera frustum.
 * - Dynamically tightens culling radii under frame-time pressure (perfAutoTier 1/2) to stabilize FPS.
 * - Tracks and safely evicts unreferenced GLB hero models and unused weapon skin PBR texture sets from VRAM.
 */
export class AssetManager {
  private culledThisFrame = 0;
  private visibleThisFrame = 0;
  private evictedGlbsTotal = 0;
  private evictedPbrSetsTotal = 0;
  private disposedObjectsTotal = 0;
  private sweepTimer = 0;
  private protectedGlbUrls = new Set<string>();
  private protectedPbrKeys = new Set<string>();

  /** Updates the 6 camera frustum planes once per frame (zero allocations). */
  public updateFrustum(camera: THREE.Camera): void {
    camera.updateMatrixWorld();
    _projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreenMatrix);
  }

  /** Fast 2-stage squared-distance + frustum sphere intersection test. */
  public isSphereInView(
    x: number,
    y: number,
    z: number,
    radius: number,
    originX: number,
    originZ: number,
    maxDistSq: number,
    alwaysVisibleNearSq = 36,
  ): boolean {
    const dx = x - originX;
    const dz = z - originZ;
    const dSq = dx * dx + dz * dz;
    if (dSq > maxDistSq) return false;
    // Keep objects very close to the player always visible so shadows & quick camera turns never pop
    if (dSq <= alwaysVisibleNearSq) return true;
    _sphere.center.set(x, y, z);
    _sphere.radius = radius;
    return _frustum.intersectsSphere(_sphere);
  }

  /**
   * Performs full smart frustum + adaptive distance culling across all dynamic match entities.
   * Should be called right after updateCamera(dt) and before rendering so the frustum matches the exact frame.
   */
  public cullMatchEntities(ctx: MatchCullLists): void {
    this.updateFrustum(ctx.camera);
    this.culledThisFrame = 0;
    this.visibleThisFrame = 0;

    // Adaptive thermal/FPS radius tightening when engine detects sustained frame drops
    const tierScale = ctx.perfAutoTier === 2 ? 0.68 : ctx.perfAutoTier === 1 ? 0.84 : 1.0;
    const pickupDist = ctx.pickupVisDist * tierScale;
    const pickupDistSq = pickupDist * pickupDist;
    const crateDist = ctx.crateVisDist * tierScale;
    const crateDistSq = crateDist * crateDist;
    const vehDist = Math.min(ctx.worldVisDist, 240) * tierScale;
    const vehDistSq = vehDist * vehDist;
    const actorDist = Math.min(ctx.worldVisDist, 230) * tierScale;
    const actorDistSq = actorDist * actorDist;
    const dropDist = Math.max(ctx.worldVisDist, 320);
    const dropDistSq = dropDist * dropDist;
    const ox = ctx.originX;
    const oz = ctx.originZ;

    const cullSimpleList = (
      list: Array<{ x: number; y: number; z: number; g: THREE.Object3D }>,
      radius: number,
      maxDistSq: number,
      nearSq: number,
    ) => {
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const vis = this.isSphereInView(item.x, item.y + 0.5, item.z, radius, ox, oz, maxDistSq, nearSq);
        item.g.visible = vis;
        if (vis) this.visibleThisFrame++;
        else this.culledThisFrame++;
      }
    };

    const hideSimpleList = (list: Array<{ g: THREE.Object3D }>) => {
      for (let i = 0; i < list.length; i++) {
        if (list[i].g.visible) list[i].g.visible = false;
      }
      this.culledThisFrame += list.length;
    };

    if (ctx.isAirborneHigh) {
      // Micro-pickups on the floor are invisible from >32m altitude — hide them all to slash airborne draw calls!
      hideSimpleList(ctx.groundWeapons);
      hideSimpleList(ctx.ammoPickups);
      hideSimpleList(ctx.backpackPickups);
      hideSimpleList(ctx.dronePickups);
      hideSimpleList(ctx.consumablePickups);
      hideSimpleList(ctx.attachmentPickups);
      hideSimpleList(ctx.fuelCanPickups);
      hideSimpleList(ctx.deathLootBoxes);
      for (let i = 0; i < ctx.crates.length; i++) {
        if (ctx.crates[i].m.visible) ctx.crates[i].m.visible = false;
      }
      this.culledThisFrame += ctx.crates.length;
    } else if (ctx.cullPickups !== false) {
      cullSimpleList(ctx.groundWeapons, 2.2, pickupDistSq, 49);
      cullSimpleList(ctx.ammoPickups, 1.5, pickupDistSq, 36);
      cullSimpleList(ctx.backpackPickups, 1.6, pickupDistSq, 36);
      cullSimpleList(ctx.dronePickups, 1.6, pickupDistSq, 36);
      cullSimpleList(ctx.consumablePickups, 1.5, pickupDistSq, 36);
      cullSimpleList(ctx.attachmentPickups, 1.5, pickupDistSq, 36);
      cullSimpleList(ctx.fuelCanPickups, 1.6, pickupDistSq, 36);
      cullSimpleList(ctx.deathLootBoxes, 2.4, crateDistSq, 64);

      for (let i = 0; i < ctx.crates.length; i++) {
        const c = ctx.crates[i];
        const vis = this.isSphereInView(c.x, c.m.position.y + 0.5, c.z, 2.0, ox, oz, crateDistSq, 49);
        c.m.visible = vis;
        if (vis) this.visibleThisFrame++;
        else this.culledThisFrame++;
      }
    }

    for (let i = 0; i < ctx.drops.length; i++) {
      const dr = ctx.drops[i];
      // Tall radius covers beacon smoke column & falling parachute
      const vis = this.isSphereInView(dr.x, dr.y + 4.5, dr.z, 12.0, ox, oz, dropDistSq, 144);
      dr.g.visible = vis;
      if (vis) this.visibleThisFrame++;
      else this.culledThisFrame++;
    }

    for (let i = 0; i < ctx.smokeClouds.length; i++) {
      const sc = ctx.smokeClouds[i];
      const vis = this.isSphereInView(sc.x, sc.y + 2.0, sc.z, Math.max(6.0, sc.radius), ox, oz, vehDistSq, 196);
      sc.g.visible = vis;
      if (vis) this.visibleThisFrame++;
      else this.culledThisFrame++;
    }

    for (let i = 0; i < ctx.vehicles.length; i++) {
      const v = ctx.vehicles[i];
      if (v === ctx.activeVehicle) {
        v.g.visible = true;
        this.visibleThisFrame++;
        continue;
      }
      const vis = this.isSphereInView(v.x, v.y + 1.4, v.z, 5.8, ox, oz, vehDistSq, 144);
      v.g.visible = vis;
      if (vis) this.visibleThisFrame++;
      else this.culledThisFrame++;
    }

    for (let i = 0; i < ctx.actors.length; i++) {
      const a = ctx.actors[i];
      if (a === ctx.player) {
        a.inFrustum = true;
        continue;
      }
      if (a.hp <= 0 || a.air === 1) {
        a.g.visible = false;
        a.inFrustum = false;
        this.culledThisFrame++;
        continue;
      }
      // Keep actors within 11m always visible so close footsteps/shadows & rapid turns never pop
      const vis = this.isSphereInView(a.x, a.y + 1.1, a.z, 2.8, ox, oz, actorDistSq, 121);
      a.g.visible = vis;
      a.inFrustum = vis;
      if (vis) this.visibleThisFrame++;
      else this.culledThisFrame++;
    }
  }

  /**
   * Periodic lightweight GPU VRAM sweep called from GameEngine's loop.
   * Frees unreferenced GLB hero caches and stale weapon skin PBR textures without causing frame hitches.
   */
  public tickMemorySweep(
    dt: number,
    activeGlbUrls: Iterable<string>,
    activeSkinIndices: Iterable<number>,
    forceNow = false,
    aggressive = false,
  ): void {
    this.sweepTimer += dt;
    const interval = aggressive ? 8 : 16;
    if (!forceNow && this.sweepTimer < interval) return;
    this.sweepTimer = 0;

    this.protectedGlbUrls.clear();
    for (const u of activeGlbUrls) {
      if (u) this.protectedGlbUrls.add(u);
    }

    this.protectedPbrKeys.clear();
    for (const skinIdx of activeSkinIndices) {
      const sk = WEAPON_SKINS[skinIdx];
      if (!sk) continue;
      this.protectedPbrKeys.add(getWeaponPbrCacheKey(sk.finish, sk.c));
      if (sk.em) this.protectedPbrKeys.add(getWeaponPbrCacheKey(sk.finish, sk.em));
    }

    const maxGlbIdleMs = aggressive ? 12_000 : 35_000;
    const maxGlbCached = aggressive ? 3 : 6;
    const evictedGlbs = pruneUnusedHeroGlbs(this.protectedGlbUrls, maxGlbIdleMs, maxGlbCached);
    this.evictedGlbsTotal += evictedGlbs;

    const maxPbrIdleMs = aggressive ? 15_000 : 45_000;
    const maxPbrCached = aggressive ? 10 : 22;
    const evictedPbr = pruneUnusedWeaponPBRMaps(this.protectedPbrKeys, maxPbrIdleMs, maxPbrCached);
    this.evictedPbrSetsTotal += evictedPbr;
  }

  /**
   * Safely disposes transient Three.js geometries & materials on an object subtree removed from the scene.
   * Respects `userData.sharedAsset = true` and skips shared PBR normal maps to avoid double-disposal.
   */
  public disposeTransientObject(root: THREE.Object3D | null | undefined): void {
    if (!root) return;
    root.traverse((obj) => {
      if (obj.userData?.sharedAsset) return;
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !mesh.geometry.userData?.sharedAsset) {
        mesh.geometry.dispose();
        this.disposedObjectsTotal++;
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!m || m.userData?.sharedAsset) continue;
          const std = m as THREE.MeshStandardMaterial;
          const texList = [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.emissiveMap, std.aoMap];
          for (const tex of texList) {
            if (tex && !tex.userData?.sharedAsset && !isSharedCharacterPbrTexture(tex)) {
              // Only dispose canvas/data textures explicitly marked as transient
              if (tex.userData?.transientAsset) {
                tex.dispose();
              }
            }
          }
          m.dispose();
        }
      }
    });
  }

  /** Releases all managed GLB & weapon PBR GPU caches during full GameEngine shutdown. */
  public disposeAllCaches(): void {
    this.evictedGlbsTotal += disposeAllHeroGlbs();
    this.evictedPbrSetsTotal += disposeAllWeaponPBRMaps();
    this.protectedGlbUrls.clear();
    this.protectedPbrKeys.clear();
  }

  /** Returns current culling and VRAM cache metrics for debugging or adaptive tuning. */
  public getStats(): AssetManagerStats {
    const glbStats = getHeroGlbCacheStats();
    return {
      culledThisFrame: this.culledThisFrame,
      visibleThisFrame: this.visibleThisFrame,
      cachedHeroGlbs: glbStats.cachedCount,
      activeHeroGlbRefs: glbStats.activeRefs,
      cachedWeaponPbrSets: getWeaponPbrCacheSize(),
      evictedGlbsTotal: this.evictedGlbsTotal,
      evictedPbrSetsTotal: this.evictedPbrSetsTotal,
      disposedObjectsTotal: this.disposedObjectsTotal,
    };
  }
}
