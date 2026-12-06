import * as THREE from 'three';

export type WorldEventKind = 'satellite' | 'convoy' | 'storm_surge';

export interface WorldEventHudState {
  active: boolean;
  kind: WorldEventKind;
  title: string;
  subtitle: string;
  x: number;
  z: number;
  distM: number;
  bearingDeg: number;
  timeLeftSec: number;
  hpPct?: number;
  collected?: boolean;
}

export interface TacticalContractHudState {
  active: boolean;
  kind: 'bounty' | 'supply_run';
  title: string;
  targetName: string;
  distM: number;
  timeLeftSec: number;
  rewardTokens: number;
  x: number;
  z: number;
}

export interface WorldEventCallbacks {
  groundHeight: (x: number, z: number) => number;
  onBanner: (msg: string) => void;
  onSatelliteImpact: (x: number, y: number, z: number) => void;
  onSatelliteCollect: (x: number, y: number, z: number) => void;
  onConvoyDestroyed: (x: number, y: number, z: number) => void;
  onStormSurgeToggle: (active: boolean) => void;
  onEmitSmoke?: (x: number, y: number, z: number, hpRatio: number) => void;
}

const _hitVec = new THREE.Vector3();
const _toCenter = new THREE.Vector3();

function buildSatelliteMesh(): { group: THREE.Group; beacon: THREE.Mesh; ring: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = 'WorldEvent2027_Satellite';

  const foilMat = new THREE.MeshStandardMaterial({
    color: 0xe6b422,
    metalness: 0.92,
    roughness: 0.24,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.36,
  });
  const solarMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f3b82,
    metalness: 0.42,
    roughness: 0.14,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.1,
  });

  // 1. Primary octagonal gold-foil satellite bus (grounded bottom-center)
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 1.55, 8), foilMat);
  core.position.y = 0.85;
  core.rotation.z = 0.18;
  group.add(core);

  // 2. Carbon heat-shield cap
  const heatShield = new THREE.Mesh(new THREE.ConeGeometry(1.12, 0.55, 8), chassisMat);
  heatShield.position.set(0.14, 1.72, 0);
  heatShield.rotation.z = 0.18;
  group.add(heatShield);

  // 3. Twin articulated solar wing arrays
  for (const side of [-1, 1]) {
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), chassisMat);
    boom.rotation.z = Math.PI * 0.5 + side * 0.18;
    boom.position.set(side * 1.35, 1.05, 0);
    group.add(boom);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.06, 0.92), solarMat);
    panel.position.set(side * 2.25, 1.16 + side * 0.12, 0);
    panel.rotation.set(0.22 * side, 0, side * 0.24);
    group.add(panel);
  }

  // 4. Parabolic telemetry dish
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
    chassisMat,
  );
  dish.position.set(-0.25, 1.98, 0.42);
  dish.rotation.set(0.55, 0.2, 0.3);
  group.add(dish);

  // 5. Glowing sky telemetry beam (lightweight additive cylinder)
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.48, 36, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  beacon.position.y = 18.5;
  group.add(beacon);

  // 6. Pulsing ground telemetry halo ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 2.35, 24),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.08;
  group.add(ring);

  // 7. Data core orb on side
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), beaconMat);
  orb.position.set(0, 1.1, 1.05);
  group.add(orb);

  return { group, beacon, ring };
}

function buildArmoredConvoyMesh(): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  beacon: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = 'WorldEvent2027_ArmoredConvoy';

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x2c363f,
    metalness: 0.62,
    roughness: 0.38,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x161c22,
    metalness: 0.45,
    roughness: 0.62,
  });
  const goldVaultMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.85,
    roughness: 0.22,
    emissive: 0x78350f,
    emissiveIntensity: 0.35,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f2537,
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 0.9,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x181a1d,
    roughness: 0.88,
    metalness: 0.08,
  });

  // 1. Lower armored chassis hull
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.15, 6.2), hullMat);
  lowerHull.position.y = 1.12;
  group.add(lowerHull);

  // 2. Sloped upper cabin + cargo armor
  const upperHull = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.95, 4.7), hullMat);
  upperHull.position.set(0, 2.08, -0.35);
  group.add(upperHull);

  // 3. Armored slanted windshield + side slats
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.62, 0.16), glassMat);
  windshield.position.set(0, 2.02, 2.05);
  windshield.rotation.x = -0.34;
  group.add(windshield);

  // 4. Heavy front ram bumper
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.52, 0.55), trimMat);
  bumper.position.set(0, 0.78, 3.22);
  group.add(bumper);

  // 5. Roof armored turret cupola + amber radar beacon
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.42, 8), trimMat);
  cupola.position.set(0, 2.74, 0.4);
  group.add(cupola);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 0.32, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.6,
      roughness: 0.2,
    }),
  );
  beacon.position.set(0, 3.08, 0.4);
  group.add(beacon);

  // 6. Rear Gold Loot Vault Door (visual weakpoint/reward indicator)
  const vaultDoor = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.45, 0.22), goldVaultMat);
  vaultDoor.position.set(0, 1.48, -3.12);
  group.add(vaultDoor);

  // 7. Front LED Headlights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  for (const sx of [-0.95, 0.95]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.1), headMat);
    hl.position.set(sx, 1.18, 3.12);
    group.add(hl);
  }

  // 8. 6 Heavy Armored APC Tires
  const wheelGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.44, 12);
  wheelGeo.rotateZ(Math.PI * 0.5);
  const wheels: THREE.Mesh[] = [];
  const zOffsets = [-2.05, 0.0, 2.05];
  for (const wz of zOffsets) {
    for (const wx of [-1.42, 1.42]) {
      const wMesh = new THREE.Mesh(wheelGeo, tireMat);
      wMesh.position.set(wx, 0.58, wz);
      group.add(wMesh);
      wheels.push(wMesh);
    }
  }

  return { group, wheels, beacon };
}

export class WorldEvent2027Manager {
  private readonly scene: THREE.Scene;
  private readonly cb: WorldEventCallbacks;

  private nextEventCooldown = 36;
  private eventCycleIdx = 0;

  private activeKind: WorldEventKind | null = null;
  private activeTimer = 0;

  // Satellite crash state
  private satObj: { group: THREE.Group; beacon: THREE.Mesh; ring: THREE.Mesh } | null = null;
  private satFalling = false;
  private satFallT = 0;
  private satStartX = 0;
  private satStartY = 240;
  private satStartZ = 0;
  private satX = 0;
  private satY = 0;
  private satZ = 0;
  private satCollected = false;

  // Armored Convoy state
  private convoyObj: { group: THREE.Group; wheels: THREE.Mesh[]; beacon: THREE.Mesh } | null = null;
  private convoyX = 0;
  private convoyY = 0;
  private convoyZ = 0;
  private convoyYaw = 0;
  private convoyAngle = 0;
  private convoyOrbitRadius = 120;
  private convoyCenterX = 0;
  private convoyCenterZ = 0;
  private convoyHp = 480;
  private convoyMaxHp = 480;
  private convoySmokeCd = 0;

  // Storm Surge state
  private stormActive = false;

  constructor(scene: THREE.Scene, cb: WorldEventCallbacks) {
    this.scene = scene;
    this.cb = cb;
  }

  public reset(): void {
    this.clearCurrentEvent();
    this.nextEventCooldown = 34;
    this.eventCycleIdx = 0;
  }

  private clearCurrentEvent(): void {
    if (this.satObj) {
      this.disposeGroup(this.satObj.group);
      this.scene.remove(this.satObj.group);
      this.satObj = null;
    }
    if (this.convoyObj) {
      this.disposeGroup(this.convoyObj.group);
      this.scene.remove(this.convoyObj.group);
      this.convoyObj = null;
    }
    if (this.stormActive) {
      this.stormActive = false;
      this.cb.onStormSurgeToggle(false);
    }
    this.activeKind = null;
    this.activeTimer = 0;
    this.satFalling = false;
    this.satCollected = false;
  }

  private disposeGroup(grp: THREE.Object3D): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    grp.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      if (m.geometry) geos.add(m.geometry);
      if (Array.isArray(m.material)) {
        m.material.forEach((mt) => mats.add(mt));
      } else if (m.material) {
        mats.add(m.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  public spawnNextEvent(zoneCenterX: number, zoneCenterZ: number, zoneRadius: number, playerX: number, playerZ: number): void {
    this.clearCurrentEvent();
    const order: WorldEventKind[] = ['satellite', 'convoy', 'storm_surge'];
    const kind = order[this.eventCycleIdx % order.length];
    this.eventCycleIdx++;
    this.activeKind = kind;

    if (kind === 'satellite') {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.min(Math.max(55, zoneRadius * 0.42), 145);
      const tx = zoneCenterX + Math.cos(angle) * dist * 0.45 + (playerX - zoneCenterX) * 0.35;
      const tz = zoneCenterZ + Math.sin(angle) * dist * 0.45 + (playerZ - zoneCenterZ) * 0.35;
      const ty = Math.max(0.4, this.cb.groundHeight(tx, tz));
      this.satX = tx;
      this.satY = ty;
      this.satZ = tz;
      this.satStartX = tx - 95;
      this.satStartY = ty + 235;
      this.satStartZ = tz - 75;
      this.satFalling = true;
      this.satFallT = 0;
      this.satCollected = false;
      this.activeTimer = 85;
      this.satObj = buildSatelliteMesh();
      this.satObj.group.position.set(this.satStartX, this.satStartY, this.satStartZ);
      this.satObj.beacon.visible = false;
      this.satObj.ring.visible = false;
      this.scene.add(this.satObj.group);
      this.cb.onBanner('🛰 EVENTO GLOBAL 2027 · Satélite Orbital EDON entrando na atmosfera!');
    } else if (kind === 'convoy') {
      this.convoyCenterX = zoneCenterX;
      this.convoyCenterZ = zoneCenterZ;
      this.convoyOrbitRadius = Math.max(48, Math.min(135, zoneRadius * 0.55));
      this.convoyAngle = Math.atan2(playerZ - zoneCenterZ, playerX - zoneCenterX) + 0.75;
      this.convoyX = this.convoyCenterX + Math.cos(this.convoyAngle) * this.convoyOrbitRadius;
      this.convoyZ = this.convoyCenterZ + Math.sin(this.convoyAngle) * this.convoyOrbitRadius;
      this.convoyY = Math.max(0.3, this.cb.groundHeight(this.convoyX, this.convoyZ));
      this.convoyHp = this.convoyMaxHp;
      this.activeTimer = 90;
      this.convoyObj = buildArmoredConvoyMesh();
      this.convoyObj.group.position.set(this.convoyX, this.convoyY, this.convoyZ);
      this.scene.add(this.convoyObj.group);
      this.cb.onBanner('🚛 COMBOIO BLINDADO EM ROTA · Destrua o blindado para saque lendário!');
    } else {
      this.stormActive = true;
      this.activeTimer = 34;
      this.cb.onStormSurgeToggle(true);
      this.cb.onBanner('⛈ TEMPESTADE TÁTICA 2027 · Chuva intensa e relâmpagos sobre a ilha!');
    }
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    zoneCenterX: number,
    zoneCenterZ: number,
    zoneRadius: number,
    allowNewEvents: boolean,
  ): void {
    if (!this.activeKind) {
      if (allowNewEvents) {
        this.nextEventCooldown -= dt;
        if (this.nextEventCooldown <= 0) {
          this.spawnNextEvent(zoneCenterX, zoneCenterZ, zoneRadius, playerX, playerZ);
        }
      }
      return;
    }

    this.activeTimer -= dt;

    if (this.activeKind === 'satellite' && this.satObj) {
      if (this.satFalling) {
        this.satFallT = Math.min(1, this.satFallT + dt / 4.2);
        const ease = this.satFallT * this.satFallT;
        const cx = THREE.MathUtils.lerp(this.satStartX, this.satX, ease);
        const cy = THREE.MathUtils.lerp(this.satStartY, this.satY, ease);
        const cz = THREE.MathUtils.lerp(this.satStartZ, this.satZ, ease);
        this.satObj.group.position.set(cx, cy, cz);
        this.satObj.group.rotation.y += dt * 2.8;
        this.satObj.group.rotation.x = 0.45 * (1 - ease);
        if (this.cb.onEmitSmoke && Math.random() < 0.65) {
          this.cb.onEmitSmoke(cx, cy + 0.5, cz, 0.22);
        }
        if (this.satFallT >= 1) {
          this.satFalling = false;
          this.satObj.group.position.set(this.satX, this.satY, this.satZ);
          this.satObj.group.rotation.set(0.12, 0.6, 0.16);
          this.satObj.beacon.visible = true;
          this.satObj.ring.visible = true;
          this.cb.onSatelliteImpact(this.satX, this.satY, this.satZ);
        }
      } else {
        const pulse = 1 + Math.sin(performance.now() * 0.0055) * 0.12;
        this.satObj.ring.scale.set(pulse, pulse, 1);
        this.satObj.beacon.rotation.y += dt * 0.9;
        if (!this.satCollected) {
          const dx = playerX - this.satX;
          const dz = playerZ - this.satZ;
          if (dx * dx + dz * dz < 4.4 * 4.4 && Math.abs(playerY - this.satY) < 4.5) {
            this.satCollected = true;
            this.satObj.beacon.visible = false;
            this.satObj.ring.visible = false;
            this.activeTimer = Math.min(this.activeTimer, 4);
            this.cb.onSatelliteCollect(this.satX, this.satY, this.satZ);
          }
        }
      }
    } else if (this.activeKind === 'convoy' && this.convoyObj) {
      const speedMps = 10.5;
      const angularSpeed = speedMps / Math.max(36, this.convoyOrbitRadius);
      this.convoyAngle += angularSpeed * dt;
      // Gently pull convoy orbit inward as the safe zone shrinks
      const targetRadius = Math.max(36, Math.min(this.convoyOrbitRadius, zoneRadius * 0.64));
      this.convoyOrbitRadius = THREE.MathUtils.damp(this.convoyOrbitRadius, targetRadius, 1.5, dt);
      const nextX = this.convoyCenterX + Math.cos(this.convoyAngle) * this.convoyOrbitRadius;
      const nextZ = this.convoyCenterZ + Math.sin(this.convoyAngle) * this.convoyOrbitRadius;
      const dx = nextX - this.convoyX;
      const dz = nextZ - this.convoyZ;
      this.convoyYaw = Math.atan2(dx, dz);
      this.convoyX = nextX;
      this.convoyZ = nextZ;
      this.convoyY = Math.max(0.25, this.cb.groundHeight(nextX, nextZ));
      this.convoyObj.group.position.set(this.convoyX, this.convoyY, this.convoyZ);
      this.convoyObj.group.rotation.y = this.convoyYaw;

      for (let i = 0; i < this.convoyObj.wheels.length; i++) {
        this.convoyObj.wheels[i].rotation.x += speedMps * dt * 1.8;
      }
      this.convoyObj.beacon.rotation.y += dt * 8.5;

      const hpRatio = this.convoyHp / this.convoyMaxHp;
      if (hpRatio < 0.72 && this.cb.onEmitSmoke) {
        this.convoySmokeCd -= dt;
        if (this.convoySmokeCd <= 0) {
          this.convoySmokeCd = hpRatio < 0.35 ? 0.12 : 0.24;
          this.cb.onEmitSmoke(this.convoyX, this.convoyY + 2.1, this.convoyZ, hpRatio);
        }
      }
    }

    if (this.activeTimer <= 0) {
      this.clearCurrentEvent();
      this.nextEventCooldown = 58;
    }
  }

  /**
   * Ray-sphere hit test for shooting the patrolling Armored Convoy APC.
   */
  public checkBulletHitConvoy(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    damage: number,
  ): { hit: boolean; destroyed: boolean; hitPoint: THREE.Vector3 } | null {
    if (this.activeKind !== 'convoy' || !this.convoyObj || this.convoyHp <= 0) return null;
    _toCenter.set(this.convoyX - origin.x, this.convoyY + 1.5 - origin.y, this.convoyZ - origin.z);
    const proj = _toCenter.dot(dir);
    if (proj < 0 || proj > maxDist) return null;
    const distSq = _toCenter.lengthSq() - proj * proj;
    if (distSq > 3.2 * 3.2) return null;

    _hitVec.copy(origin).addScaledVector(dir, Math.max(0, proj - 1.5));
    this.convoyHp = Math.max(0, this.convoyHp - damage);
    const destroyed = this.convoyHp <= 0;
    if (destroyed) {
      const cx = this.convoyX;
      const cy = this.convoyY;
      const cz = this.convoyZ;
      this.clearCurrentEvent();
      this.nextEventCooldown = 62;
      this.cb.onConvoyDestroyed(cx, cy, cz);
    }
    return { hit: true, destroyed, hitPoint: _hitVec };
  }

  public getHudState(playerX: number, playerZ: number): WorldEventHudState | null {
    if (!this.activeKind) return null;
    if (this.activeKind === 'satellite') {
      const dx = this.satX - playerX;
      const dz = this.satZ - playerZ;
      const distM = Math.round(Math.hypot(dx, dz));
      const bearingDeg = ((Math.round((Math.atan2(dx, -dz) * 180) / Math.PI) % 360) + 360) % 360;
      return {
        active: true,
        kind: 'satellite',
        title: this.satFalling ? 'Satélite Orbital em Queda' : 'Satélite EDON Caído',
        subtitle: this.satCollected
          ? 'Núcleo coletado · Scan orbital ativo'
          : this.satFalling
            ? 'Impacto iminente · Saque mítico'
            : 'Recupere o núcleo (+350 Moedas + Scan)',
        x: this.satX,
        z: this.satZ,
        distM,
        bearingDeg,
        timeLeftSec: Math.max(0, Math.ceil(this.activeTimer)),
        collected: this.satCollected,
      };
    }
    if (this.activeKind === 'convoy') {
      const dx = this.convoyX - playerX;
      const dz = this.convoyZ - playerZ;
      const distM = Math.round(Math.hypot(dx, dz));
      const bearingDeg = ((Math.round((Math.atan2(dx, -dz) * 180) / Math.PI) % 360) + 360) % 360;
      return {
        active: true,
        kind: 'convoy',
        title: 'Comboio Blindado Tático',
        subtitle: 'Atire no blindado para abrir o cofre lendário',
        x: this.convoyX,
        z: this.convoyZ,
        distM,
        bearingDeg,
        timeLeftSec: Math.max(0, Math.ceil(this.activeTimer)),
        hpPct: Math.round((this.convoyHp / this.convoyMaxHp) * 100),
      };
    }
    return {
      active: true,
      kind: 'storm_surge',
      title: 'Tempestade Tática 2027',
      subtitle: 'Chuva intensa · Sobreviva por bônus de moedas',
      x: playerX,
      z: playerZ,
      distM: 0,
      bearingDeg: 0,
      timeLeftSec: Math.max(0, Math.ceil(this.activeTimer)),
    };
  }

  public dispose(): void {
    this.clearCurrentEvent();
  }
}
