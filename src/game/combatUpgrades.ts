import * as THREE from 'three';

export interface MolotovZone {
  id: number;
  group: THREE.Group;
  light: THREE.PointLight;
  flames: THREE.Mesh[];
  x: number;
  y: number;
  z: number;
  radius: number;
  ttl: number;
  maxTtl: number;
  ownerTeam: number;
  ownerIsPlayer: boolean;
  tickAccum: number;
}

export interface RagdollCorpse {
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fallAxisX: number;
  fallAxisZ: number;
  fallAngle: number;
  targetAngle: number;
  age: number;
  maxAge: number;
}

export interface TrainingTarget {
  id: number;
  group: THREE.Group;
  plate: THREE.Mesh;
  headPlate: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  x: number;
  y: number;
  z: number;
  distanceM: number;
  moving: boolean;
  moveAmp: number;
  moveSpeed: number;
  phase: number;
  hp: number;
  maxHp: number;
  knockedTimer: number;
  hitFlashTimer: number;
}

export interface TrainingRangeMetrics {
  active: boolean;
  shotsFired: number;
  hits: number;
  headshots: number;
  targetsKnocked: number;
  recentDamage: number;
  dps: number;
  accuracyPct: number;
  lastHitDistanceM: number;
}

const _sharedFlameGeo = new THREE.ConeGeometry(0.45, 1.35, 6);
const _sharedRingGeo = new THREE.RingGeometry(0.4, 3.6, 20);
const _sharedTargetPostGeo = new THREE.BoxGeometry(0.18, 1.35, 0.14);
const _sharedTargetBodyGeo = new THREE.BoxGeometry(0.72, 0.95, 0.14);
const _sharedTargetHeadGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.16, 12);
const _sharedTargetBaseGeo = new THREE.BoxGeometry(0.9, 0.18, 0.65);

/**
 * Manages Molotov fire zones, directional ragdoll elimination falls,
 * flashbang visual/audio intensities, and Training Island firing range targets.
 */
export class CombatUpgradesManager {
  private scene: THREE.Scene;
  private molotovZones: MolotovZone[] = [];
  private ragdolls: RagdollCorpse[] = [];
  private trainingTargets: TrainingTarget[] = [];
  private trainingProps: THREE.Object3D[] = [];
  private nextId = 1;

  // Training range telemetry
  private trainingActive = false;
  private shotsFired = 0;
  private hits = 0;
  private headshots = 0;
  private targetsKnocked = 0;
  private lastHitDistanceM = 0;
  private damageLog: { t: number; dmg: number }[] = [];
  private simTime = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public clearAll(): void {
    for (const mz of this.molotovZones) {
      this.scene.remove(mz.group);
      mz.flames.forEach((f) => {
        (f.material as THREE.Material).dispose();
      });
    }
    this.molotovZones = [];

    for (const rd of this.ragdolls) {
      this.scene.remove(rd.group);
    }
    this.ragdolls = [];

    this.clearTrainingRange();
  }

  public clear(): void {
    this.clearAll();
  }

  public dispose(): void {
    this.clearAll();
  }

  public clearTrainingRange(): void {
    for (const t of this.trainingTargets) {
      this.scene.remove(t.group);
    }
    this.trainingTargets = [];
    for (const prop of this.trainingProps) {
      this.scene.remove(prop);
    }
    this.trainingProps = [];
    this.trainingActive = false;
    this.shotsFired = 0;
    this.hits = 0;
    this.headshots = 0;
    this.targetsKnocked = 0;
    this.lastHitDistanceM = 0;
    this.damageLog = [];
  }

  public spawnMolotovZone(
    x: number,
    y: number,
    z: number,
    ownerTeam: number,
    ownerIsPlayer: boolean,
  ): void {
    const group = new THREE.Group();
    group.position.set(x, y + 0.05, z);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(_sharedRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    group.add(ring);

    const flames: THREE.Mesh[] = [];
    const flameColors = [0xff4500, 0xff8c00, 0xfbbf24, 0xef4444];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const dist = i < 4 ? Math.random() * 1.0 : 1.1 + Math.random() * 2.2;
      const fMat = new THREE.MeshBasicMaterial({
        color: flameColors[i % flameColors.length],
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const flame = new THREE.Mesh(_sharedFlameGeo, fMat);
      flame.position.set(Math.cos(ang) * dist, 0.58 + Math.random() * 0.25, Math.sin(ang) * dist);
      flame.scale.set(0.75 + Math.random() * 0.7, 0.7 + Math.random() * 0.85, 0.75 + Math.random() * 0.7);
      group.add(flame);
      flames.push(flame);
    }

    const light = new THREE.PointLight(0xff6b1a, 2.4, 14, 1.8);
    light.position.set(0, 1.35, 0);
    group.add(light);

    this.scene.add(group);
    this.molotovZones.push({
      id: this.nextId++,
      group,
      light,
      flames,
      x,
      y,
      z,
      radius: 4.1,
      ttl: 8.5,
      maxTtl: 8.5,
      ownerTeam,
      ownerIsPlayer,
      tickAccum: 0,
    });
  }

  public spawnRagdollCorpse(
    x: number,
    y: number,
    z: number,
    yaw: number,
    impulseDirX: number,
    impulseDirZ: number,
    torsoColor = 0x334155,
    pantsColor = 0x1e293b,
    skinColor = 0xd9a47c,
  ): void {
    // Keep lightweight pool capped at 8 active corpses for 120 FPS mobile smoothness
    if (this.ragdolls.length >= 8) {
      const oldest = this.ragdolls.shift();
      if (oldest) this.scene.remove(oldest.group);
    }

    const root = new THREE.Group();
    root.position.set(x, y + 0.06, z);
    root.rotation.y = yaw;

    const pivot = new THREE.Group();
    root.add(pivot);

    const torsoMat = new THREE.MeshLambertMaterial({ color: torsoColor });
    const pantsMat = new THREE.MeshLambertMaterial({ color: pantsColor });
    const skinMat = new THREE.MeshLambertMaterial({ color: skinColor });

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.75, 0.22), pantsMat);
    legL.position.set(-0.14, 0.38, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.75, 0.22), pantsMat);
    legR.position.set(0.14, 0.38, 0);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.65, 0.28), torsoMat);
    torso.position.set(0, 1.06, 0);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 0.16), torsoMat);
    armL.position.set(-0.35, 1.04, 0);
    armL.rotation.z = 0.32;
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 0.16), torsoMat);
    armR.position.set(0.35, 1.04, 0);
    armR.rotation.z = -0.32;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), skinMat);
    head.position.set(0, 1.56, 0);

    pivot.add(legL, legR, torso, armL, armR, head);
    this.scene.add(root);

    const len = Math.hypot(impulseDirX, impulseDirZ) || 1;
    const nx = impulseDirX / len;
    const nz = impulseDirZ / len;

    this.ragdolls.push({
      group: root,
      x,
      y,
      z,
      vx: nx * 2.4,
      vy: 1.6,
      vz: nz * 2.4,
      fallAxisX: nz,
      fallAxisZ: -nx,
      fallAngle: 0,
      targetAngle: Math.PI * 0.48,
      age: 0,
      maxAge: 6.5,
    });
  }

  public setupTrainingRange(
    originX: number,
    originZ: number,
    getGroundHeight: (x: number, z: number) => number,
  ): void {
    this.clearTrainingRange();
    this.trainingActive = true;

    const distances = [15, 25, 35, 50, 70, 95, 120];
    const laneOffsets = [-10, -5, 0, 5, 10];
    let idx = 0;

    // Range shooting booth platform & barricade rail
    const boothY = getGroundHeight(originX, originZ);
    const railMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(16, 0.95, 0.35), railMat);
    rail.position.set(originX, boothY + 0.48, originZ - 3.2);
    this.scene.add(rail);
    this.trainingProps.push(rail);

    const padMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(18, 0.16, 6.5), padMat);
    pad.position.set(originX, boothY + 0.08, originZ);
    this.scene.add(pad);
    this.trainingProps.push(pad);

    // Spawn 11 steel firing-range targets (mix of static & strafing) across 15m..120m
    for (let dIdx = 0; dIdx < distances.length; dIdx++) {
      const dist = distances[dIdx];
      const countAtDist = dist <= 50 ? 2 : 1;
      for (let c = 0; c < countAtDist; c++) {
        const laneX =
          originX +
          (countAtDist === 2
            ? c === 0
              ? -4.8 - dIdx * 0.9
              : 4.8 + dIdx * 0.9
            : laneOffsets[idx % laneOffsets.length] * 0.8);
        const tz = originZ - dist;
        const ty = getGroundHeight(laneX, tz);

        const group = new THREE.Group();
        group.position.set(laneX, ty, tz);

        const baseMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
        const base = new THREE.Mesh(_sharedTargetBaseGeo, baseMat);
        base.position.y = 0.09;

        const post = new THREE.Mesh(_sharedTargetPostGeo, baseMat);
        post.position.y = 0.72;

        const plateMat = new THREE.MeshLambertMaterial({
          color: dist >= 70 ? 0x38bdf8 : 0xf97316,
          emissive: 0x000000,
        });
        const plate = new THREE.Mesh(_sharedTargetBodyGeo, plateMat);
        plate.position.y = 1.25;

        const headMat = new THREE.MeshLambertMaterial({
          color: 0xfef08a,
          emissive: 0x332200,
        });
        const headPlate = new THREE.Mesh(_sharedTargetHeadGeo, headMat);
        headPlate.rotation.x = Math.PI / 2;
        headPlate.position.y = 1.94;

        group.add(base, post, plate, headPlate);
        this.scene.add(group);

        const isMoving = dIdx >= 1 && (c === 1 || dIdx % 2 === 1);
        this.trainingTargets.push({
          id: this.nextId++,
          group,
          plate,
          headPlate,
          baseX: laneX,
          baseY: ty,
          baseZ: tz,
          x: laneX,
          y: ty,
          z: tz,
          distanceM: dist,
          moving: isMoving,
          moveAmp: isMoving ? 2.6 + (dIdx % 3) * 1.1 : 0,
          moveSpeed: isMoving ? 1.15 + (dIdx % 4) * 0.35 : 0,
          phase: idx * 1.1,
          hp: 100,
          maxHp: 100,
          knockedTimer: 0,
          hitFlashTimer: 0,
        });
        idx++;
      }
    }
  }

  public recordTrainingShot(): void {
    if (!this.trainingActive) return;
    this.shotsFired++;
  }

  public checkTrainingTargetHit(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxRange: number,
    damage: number,
  ): {
    hit: boolean;
    headshot: boolean;
    knocked: boolean;
    distanceM: number;
    hitPoint: THREE.Vector3;
    effectiveDamage: number;
  } | null {
    if (!this.trainingActive || this.trainingTargets.length === 0) return null;

    let bestDist = maxRange;
    let bestTarget: TrainingTarget | null = null;
    let bestHead = false;
    const bestPoint = new THREE.Vector3();

    for (let i = 0; i < this.trainingTargets.length; i++) {
      const t = this.trainingTargets[i];
      if (t.knockedTimer > 0) continue;

      const toX = t.x - origin.x;
      const toY = t.y + 1.35 - origin.y;
      const toZ = t.z - origin.z;
      const proj = toX * dir.x + toY * dir.y + toZ * dir.z;
      if (proj < 0.5 || proj > bestDist) continue;

      const px = origin.x + dir.x * proj;
      const py = origin.y + dir.y * proj;
      const pz = origin.z + dir.z * proj;

      // Head circle check
      const hdx = px - t.x;
      const hdy = py - (t.y + 1.94);
      const hdz = pz - t.z;
      const headDistSq = hdx * hdx + hdy * hdy + hdz * hdz;
      if (headDistSq <= 0.34 * 0.34) {
        bestDist = proj;
        bestTarget = t;
        bestHead = true;
        bestPoint.set(px, py, pz);
        continue;
      }

      // Torso plate check
      const bdx = px - t.x;
      const bdz = pz - t.z;
      const bdy = py - (t.y + 1.25);
      if (Math.hypot(bdx, bdz) <= 0.52 && Math.abs(bdy) <= 0.58) {
        bestDist = proj;
        bestTarget = t;
        bestHead = false;
        bestPoint.set(px, py, pz);
      }
    }

    if (!bestTarget) return null;

    const effDmg = Math.round(damage * (bestHead ? 1.85 : 1.0));
    bestTarget.hp -= effDmg;
    bestTarget.hitFlashTimer = 0.14;
    this.hits++;
    if (bestHead) this.headshots++;
    this.lastHitDistanceM = Math.round(bestDist);
    this.damageLog.push({ t: this.simTime, dmg: effDmg });

    let knocked = false;
    if (bestTarget.hp <= 0) {
      bestTarget.hp = bestTarget.maxHp;
      bestTarget.knockedTimer = 2.6;
      this.targetsKnocked++;
      knocked = true;
    }

    return {
      hit: true,
      headshot: bestHead,
      knocked,
      distanceM: Math.round(bestDist),
      hitPoint: bestPoint,
      effectiveDamage: effDmg,
    };
  }

  public getTrainingMetrics(): TrainingRangeMetrics {
    const cutoff = this.simTime - 4.0;
    let sum = 0;
    for (let i = this.damageLog.length - 1; i >= 0; i--) {
      if (this.damageLog[i].t < cutoff) {
        this.damageLog.splice(0, i + 1);
        break;
      }
      sum += this.damageLog[i].dmg;
    }
    return {
      active: this.trainingActive,
      shotsFired: this.shotsFired,
      hits: this.hits,
      headshots: this.headshots,
      targetsKnocked: this.targetsKnocked,
      recentDamage: sum,
      dps: Math.round(sum / 4),
      accuracyPct: this.shotsFired > 0 ? Math.min(100, Math.round((this.hits / this.shotsFired) * 100)) : 0,
      lastHitDistanceM: this.lastHitDistanceM,
    };
  }

  public update(
    dt: number,
    getGroundHeight: (x: number, z: number) => number,
    onMolotovBurnTick: (x: number, y: number, z: number, radius: number, ownerIsPlayer: boolean, ownerTeam: number) => void,
  ): void {
    this.simTime += dt;

    // 1. Update Molotov fire zones
    for (let i = this.molotovZones.length - 1; i >= 0; i--) {
      const mz = this.molotovZones[i];
      mz.ttl -= dt;
      if (mz.ttl <= 0) {
        this.scene.remove(mz.group);
        mz.flames.forEach((f) => (f.material as THREE.Material).dispose());
        this.molotovZones.splice(i, 1);
        continue;
      }
      const fade = mz.ttl < 1.8 ? mz.ttl / 1.8 : 1.0;
      mz.light.intensity = (1.9 + Math.sin(this.simTime * 22 + mz.id) * 0.65) * fade;
      for (let f = 0; f < mz.flames.length; f++) {
        const flame = mz.flames[f];
        const pulse = 0.75 + 0.35 * Math.sin(this.simTime * 14 + f * 1.7 + mz.id);
        flame.scale.y = pulse * fade * 1.15;
        flame.rotation.y += dt * (2.2 + (f % 3));
        (flame.material as THREE.MeshBasicMaterial).opacity = 0.82 * fade;
      }
      mz.tickAccum += dt;
      if (mz.tickAccum >= 0.45) {
        mz.tickAccum = 0;
        onMolotovBurnTick(mz.x, mz.y, mz.z, mz.radius, mz.ownerIsPlayer, mz.ownerTeam);
      }
    }

    // 2. Update lightweight ragdoll elimination corpses
    for (let i = this.ragdolls.length - 1; i >= 0; i--) {
      const rd = this.ragdolls[i];
      rd.age += dt;
      if (rd.age >= rd.maxAge) {
        this.scene.remove(rd.group);
        this.ragdolls.splice(i, 1);
        continue;
      }
      rd.vy -= 18 * dt;
      rd.x += rd.vx * dt;
      rd.z += rd.vz * dt;
      rd.y += rd.vy * dt;
      const g = getGroundHeight(rd.x, rd.z);
      if (rd.y < g + 0.06) {
        rd.y = g + 0.06;
        rd.vy = 0;
        rd.vx *= Math.max(0, 1 - dt * 9);
        rd.vz *= Math.max(0, 1 - dt * 9);
      }
      rd.fallAngle = Math.min(rd.targetAngle, rd.fallAngle + dt * 4.4);
      rd.group.position.set(rd.x, rd.y, rd.z);
      const pivot = rd.group.children[0];
      if (pivot) {
        pivot.rotation.x = rd.fallAngle;
      }
      if (rd.age > rd.maxAge - 1.2) {
        const s = Math.max(0.05, (rd.maxAge - rd.age) / 1.2);
        rd.group.scale.setScalar(s);
      }
    }

    // 3. Update Training Island steel targets
    if (this.trainingActive) {
      for (let i = 0; i < this.trainingTargets.length; i++) {
        const t = this.trainingTargets[i];
        if (t.moving && t.knockedTimer <= 0) {
          t.x = t.baseX + Math.sin(this.simTime * t.moveSpeed + t.phase) * t.moveAmp;
          t.y = getGroundHeight(t.x, t.z);
          t.group.position.set(t.x, t.y, t.z);
        }
        if (t.knockedTimer > 0) {
          t.knockedTimer = Math.max(0, t.knockedTimer - dt);
          t.group.rotation.x = THREE.MathUtils.lerp(t.group.rotation.x, -Math.PI * 0.46, Math.min(1, dt * 10));
        } else {
          t.group.rotation.x = THREE.MathUtils.lerp(t.group.rotation.x, 0, Math.min(1, dt * 10));
        }
        if (t.hitFlashTimer > 0) {
          t.hitFlashTimer = Math.max(0, t.hitFlashTimer - dt);
          (t.plate.material as THREE.MeshLambertMaterial).emissive.setHex(t.hitFlashTimer > 0 ? 0xffffff : 0x000000);
          (t.headPlate.material as THREE.MeshLambertMaterial).emissive.setHex(t.hitFlashTimer > 0 ? 0xef4444 : 0x332200);
        }
      }
    }
  }
}

export function computeFlashbangBlindIntensity(
  flashPos: THREE.Vector3,
  camPos: THREE.Vector3,
  camDir: THREE.Vector3,
): number {
  const toFlash = new THREE.Vector3().subVectors(flashPos, camPos);
  const dist = toFlash.length();
  if (dist > 26) return 0;
  toFlash.normalize();
  const facing = Math.max(0, camDir.dot(toFlash));
  const distFactor = Math.max(0, 1 - dist / 26);
  // Looking directly at flashbang = full white blind; turned away = brief peripheral glare
  return Math.min(1, distFactor * (0.28 + 0.85 * Math.pow(facing, 1.4)));
}
