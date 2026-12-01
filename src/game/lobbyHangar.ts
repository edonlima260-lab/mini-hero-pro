import * as THREE from 'three';
import type { LobbyCameraMode } from './types';

interface EmberSeed {
  x: number;
  y: number;
  z: number;
  speed: number;
  phase: number;
}

interface FlyingHeliRig {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  beaconMat: THREE.MeshBasicMaterial;
  baseY: number;
  baseZ: number;
  speed: number;
  phase: number;
  dir: 1 | -1;
  spanX: number;
}

export interface LobbyHangarOptions {
  backgroundImageUrl?: string | null;
}

/**
 * 3D Animated Hangar Lobby stage for Mini Hero Pro.
 * Renders the sunset airfield backdrop with parallax, floating golden embers,
 * tactical hangar architecture, sweeping studio spotlights, AND animated 3D
 * war vehicles (armored battle tank + patrolling tactical humvee/APC) and
 * 3 war helicopters (1 idling on helipad + 2 Apache gunships patrolling sky).
 */
export class LobbyHangarStage {
  public readonly group: THREE.Group;
  public readonly backgroundColor = new THREE.Color(0x162030);
  public readonly fog = new THREE.FogExp2(0x1c2838, 0.0078);
  public isActive = false;
  private cameraLayoutMode: LobbyCameraMode = 'lobby';

  private readonly backdropMesh: THREE.Mesh;
  private readonly backdropMat: THREE.MeshBasicMaterial;
  private readonly fallbackTex: THREE.CanvasTexture;
  private externalTex: THREE.Texture | null = null;

  private readonly particles: THREE.Points;
  private readonly particlePositions: Float32Array;
  private readonly particleSeeds: EmberSeed[] = [];

  private readonly spotCyan: THREE.SpotLight;
  private readonly spotAmber: THREE.SpotLight;
  private readonly accentRingMat: THREE.MeshBasicMaterial;
  private readonly accentGlowMat: THREE.MeshBasicMaterial;

  // Animated 3D War Vehicles & War Helicopters
  private readonly tankGroup: THREE.Group;
  private readonly tankTurret: THREE.Group;
  private readonly tankBeaconMat: THREE.MeshBasicMaterial;
  private readonly humveeGroup: THREE.Group;
  private readonly humveeWheels: THREE.Mesh[] = [];
  private readonly humveeTurret: THREE.Group;
  private readonly humveeBeaconMat: THREE.MeshBasicMaterial;
  private readonly padHeliGroup: THREE.Group;
  private readonly padHeliMainRotor: THREE.Group;
  private readonly padHeliTailRotor: THREE.Group;
  private readonly padHeliBeaconMat: THREE.MeshBasicMaterial;
  private readonly flyingHelis: FlyingHeliRig[] = [];

  private parallaxX = 0;
  private parallaxY = 0;
  private targetParallaxX = 0;
  private targetParallaxY = 0;

  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];
  private readonly disposableTextures: THREE.Texture[] = [];
  private readonly cameraPosSmooth = new THREE.Vector3(0.08, 1.64, 3.55);
  private readonly cameraLookSmooth = new THREE.Vector3(0.72, 1.24, 0);
  private cameraInitialized = false;

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.disposableTextures.push(t);
    return t;
  }

  private createTarmacTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
    const sz = 512;
    const c = document.createElement('canvas');
    c.width = c.height = sz;
    const g = c.getContext('2d')!;
    const bc = document.createElement('canvas');
    bc.width = bc.height = sz;
    const bg = bc.getContext('2d')!;

    g.fillStyle = '#252d39';
    g.fillRect(0, 0, sz, sz);
    bg.fillStyle = '#7c7c7c';
    bg.fillRect(0, 0, sz, sz);

    // Realistic poured concrete slab joints with tar sealant
    g.strokeStyle = 'rgba(9, 13, 20, 0.62)';
    g.lineWidth = 3;
    bg.strokeStyle = '#2c2c2c';
    bg.lineWidth = 4;
    for (let i = 0; i <= 4; i++) {
      const p = (i / 4) * sz;
      g.beginPath();
      g.moveTo(p, 0);
      g.lineTo(p, sz);
      g.moveTo(0, p);
      g.lineTo(sz, p);
      g.stroke();
      bg.beginPath();
      bg.moveTo(p, 0);
      bg.lineTo(p, sz);
      bg.moveTo(0, p);
      bg.lineTo(sz, p);
      bg.stroke();
    }

    // Subtle weathered concrete tonal variation & oil tire marks
    for (let i = 0; i < 2800; i++) {
      const x = (i * 293 + ((i * 47) % 89)) % sz;
      const y = (i * 467 + ((i * 29) % 73)) % sz;
      const bright = i % 3 === 0;
      g.fillStyle = bright ? 'rgba(186, 198, 214, 0.09)' : 'rgba(8, 12, 18, 0.14)';
      g.fillRect(x, y, 2, 2);
      bg.fillStyle = bright ? 'rgba(205,205,205,0.20)' : 'rgba(52,52,52,0.22)';
      bg.fillRect(x, y, 2, 2);
    }

    // Weathered golden-amber airfield centerline stripes
    g.fillStyle = 'rgba(234, 179, 8, 0.48)';
    for (let y = 24; y < sz; y += 128) {
      g.fillRect(sz * 0.5 - 7, y, 14, 68);
    }

    const map = this.trackTex(new THREE.CanvasTexture(c));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(9, 9);
    map.anisotropy = 8;

    const bumpMap = this.trackTex(new THREE.CanvasTexture(bc));
    bumpMap.colorSpace = THREE.NoColorSpace;
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(9, 9);
    bumpMap.anisotropy = 8;

    return { map, bumpMap };
  }

  private createSoftEmberTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 248, 220, 1)');
    grad.addColorStop(0.28, 'rgba(251, 191, 36, 0.85)');
    grad.addColorStop(0.65, 'rgba(245, 158, 11, 0.22)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createHangarWallTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#182130';
    g.fillRect(0, 0, 256, 256);

    // Corrugated steel ribbing
    for (let x = 0; x < 256; x += 16) {
      g.fillStyle = 'rgba(255, 255, 255, 0.06)';
      g.fillRect(x, 0, 5, 256);
      g.fillStyle = 'rgba(0, 0, 0, 0.28)';
      g.fillRect(x + 9, 0, 6, 256);
    }
    // Horizontal structural girder seams
    g.fillStyle = '#0f172a';
    g.fillRect(0, 84, 256, 8);
    g.fillRect(0, 174, 256, 8);
    // Yellow/black tactical hazard footer stripe
    g.fillStyle = '#d97706';
    g.fillRect(0, 224, 256, 24);
    g.fillStyle = '#111827';
    for (let x = -32; x < 288; x += 28) {
      g.beginPath();
      g.moveTo(x, 248);
      g.lineTo(x + 14, 224);
      g.lineTo(x + 26, 224);
      g.lineTo(x + 12, 248);
      g.closePath();
      g.fill();
    }
    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    return tex;
  }

  private createMilitaryCrateTexture(baseHex: string, accentHex: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 8;
    g.strokeRect(10, 10, 108, 108);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(14, 58, 100, 12);
    g.fillStyle = '#111827';
    const b = 18;
    g.fillRect(0, 0, b, b);
    g.fillRect(128 - b, 0, b, b);
    g.fillRect(0, 128 - b, b, b);
    g.fillRect(128 - b, 128 - b, b, b);
    g.fillStyle = accentHex;
    g.fillRect(26, 24, 38, 6);
    g.fillRect(26, 34, 22, 4);
    const tex = this.trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(3, 6, 12, 0.72)');
    grad.addColorStop(0.55, 'rgba(3, 6, 12, 0.36)');
    grad.addColorStop(1, 'rgba(3, 6, 12, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return this.trackTex(new THREE.CanvasTexture(c));
  }

  constructor(scene: THREE.Scene, options: LobbyHangarOptions = {}) {
    this.group = new THREE.Group();
    this.group.name = 'MHP_LobbyHangarGroup';
    this.group.visible = false;

    // 1. Procedural sunset airfield backdrop
    this.fallbackTex = this.createFallbackBackdropTexture();
    const backdropGeo = new THREE.PlaneGeometry(54, 26);
    this.disposableGeometries.push(backdropGeo);

    this.backdropMat = new THREE.MeshBasicMaterial({
      map: this.fallbackTex,
      depthWrite: false,
      fog: false,
    });
    this.disposableMaterials.push(this.backdropMat);

    if (options.backgroundImageUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(
        options.backgroundImageUrl,
        (loadedTex) => {
          loadedTex.colorSpace = THREE.SRGBColorSpace;
          this.externalTex = loadedTex;
          this.backdropMat.map = loadedTex;
          this.backdropMat.needsUpdate = true;
        },
        undefined,
        () => {
          // Keep procedural fallback texture if external image fails
        },
      );
    }

    this.backdropMesh = new THREE.Mesh(backdropGeo, this.backdropMat);
    this.backdropMesh.position.set(0.5, 5.4, -18.5);
    this.group.add(this.backdropMesh);

    const isMobileHangar =
      typeof window !== 'undefined' &&
      (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));

    // 2. Floating golden embers/particles in the hangar air
    const particleCount = isMobileHangar ? 22 : 48;
    this.particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const x = (Math.random() - 0.5) * 22;
      const y = Math.random() * 7.5 + 0.5;
      const z = -11 + Math.random() * 7;
      this.particlePositions[i * 3] = x;
      this.particlePositions[i * 3 + 1] = y;
      this.particlePositions[i * 3 + 2] = z;
      this.particleSeeds.push({
        x,
        y,
        z,
        speed: 0.25 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
      });
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    this.disposableGeometries.push(pGeo);

    const emberTex = this.createSoftEmberTexture();
    const pMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      map: emberTex,
      size: 0.24,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.disposableMaterials.push(pMat);

    this.particles = new THREE.Points(pGeo, pMat);
    this.group.add(this.particles);

    // 3. Balanced Realistic Studio Hangar Spotlights (warm golden key + soft cool rim without neon washout)
    this.spotCyan = new THREE.SpotLight(0x93c5fd, 1.85, 26, Math.PI / 4, 0.72);
    this.spotCyan.position.set(-4.2, 6.2, 3.2);
    this.spotCyan.target.position.set(0.8, 1.25, 0);

    this.spotAmber = new THREE.SpotLight(0xffd28a, 2.55, 26, Math.PI / 4, 0.68);
    this.spotAmber.position.set(4.8, 5.8, 4.0);
    this.spotAmber.target.position.set(0.8, 1.15, 0);

    if (!isMobileHangar) {
      this.group.add(this.spotCyan);
      this.group.add(this.spotCyan.target);
      this.group.add(this.spotAmber);
      this.group.add(this.spotAmber.target);
    }

    // 4. Hangar architecture: textured PBR concrete tarmac floor, corrugated steel walls, roof beam, stenciled crates
    const tarmacTex = this.createTarmacTextures();
    const floorGeo = new THREE.PlaneGeometry(68, 68);
    const floorMat = new THREE.MeshStandardMaterial({
      map: tarmacTex.map,
      bumpMap: tarmacTex.bumpMap,
      bumpScale: 0.06,
      color: 0xd0d9e6,
      roughness: 0.78,
      metalness: 0.14,
      envMapIntensity: 0.65,
    });
    this.disposableGeometries.push(floorGeo);
    this.disposableMaterials.push(floorMat);

    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Grounded soft contact shadow under center hero + subtle refined floor pad ring at (0.8, 0.004, 0)
    const heroPadShadowGeo = this.trackGeo(new THREE.PlaneGeometry(1.75, 1.75));
    const heroPadShadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.createContactShadowTexture(),
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
    );
    const heroPadShadow = new THREE.Mesh(heroPadShadowGeo, heroPadShadowMat);
    heroPadShadow.rotation.x = -Math.PI / 2;
    heroPadShadow.position.set(0.8, 0.003, 0);
    this.group.add(heroPadShadow);

    const accentRingGeo = new THREE.RingGeometry(1.08, 1.16, 48);
    this.accentRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.disposableGeometries.push(accentRingGeo);
    this.disposableMaterials.push(this.accentRingMat);

    const accentRing = new THREE.Mesh(accentRingGeo, this.accentRingMat);
    accentRing.rotation.x = -Math.PI / 2;
    accentRing.position.set(0.8, 0.005, 0);
    this.group.add(accentRing);

    const accentGlowGeo = new THREE.CircleGeometry(1.08, 36);
    this.accentGlowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.disposableGeometries.push(accentGlowGeo);
    this.disposableMaterials.push(this.accentGlowMat);

    const accentGlow = new THREE.Mesh(accentGlowGeo, this.accentGlowMat);
    accentGlow.rotation.x = -Math.PI / 2;
    accentGlow.position.set(0.8, 0.004, 0);
    this.group.add(accentGlow);

    const wallMat = new THREE.MeshStandardMaterial({
      map: this.createHangarWallTexture(),
      color: 0xcbd5e1,
      roughness: 0.68,
      metalness: 0.42,
    });
    const wallGeo = new THREE.PlaneGeometry(14, 9);
    this.disposableGeometries.push(wallGeo);
    this.disposableMaterials.push(wallMat);

    const leftWall = new THREE.Mesh(wallGeo, wallMat);
    leftWall.position.set(-10.5, 4.2, -3);
    leftWall.rotation.y = Math.PI / 2;
    this.group.add(leftWall);

    const rightWall = new THREE.Mesh(wallGeo, wallMat);
    rightWall.position.set(11.5, 4.2, -3);
    rightWall.rotation.y = -Math.PI / 2;
    this.group.add(rightWall);

    const beamGeo = new THREE.BoxGeometry(24, 0.7, 0.9);
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.46,
      metalness: 0.74,
    });
    this.disposableGeometries.push(beamGeo);
    this.disposableMaterials.push(beamMat);

    const roofBeam = new THREE.Mesh(beamGeo, beamMat);
    roofBeam.position.set(0.5, 7.6, -2.5);
    this.group.add(roofBeam);

    // Tactical military cargo crates with procedural PBR stenciling
    const crateGeo = new THREE.BoxGeometry(1.35, 1.35, 1.35);
    const crateMat1 = new THREE.MeshStandardMaterial({
      map: this.createMilitaryCrateTexture('#33402c', '#f59e0b'),
      roughness: 0.72,
      metalness: 0.2,
    });
    const crateMat2 = new THREE.MeshStandardMaterial({
      map: this.createMilitaryCrateTexture('#223044', '#38bdf8'),
      roughness: 0.64,
      metalness: 0.28,
    });
    this.disposableGeometries.push(crateGeo);
    this.disposableMaterials.push(crateMat1, crateMat2);

    const crateDefs: [number, number, number, number][] = [
      [-4.2, 0.68, -3.5, 0],
      [-5.1, 0.68, -1.6, 1],
      [4.8, 0.68, -3.2, 0],
      [5.7, 0.68, -1.3, 1],
    ];
    for (const [cx, cy, cz, matIdx] of crateDefs) {
      const crate = new THREE.Mesh(crateGeo, matIdx === 0 ? crateMat1 : crateMat2);
      crate.position.set(cx, cy, cz);
      crate.castShadow = !isMobileHangar;
      crate.receiveShadow = !isMobileHangar;
      this.group.add(crate);
    }

    // 5. Shared War Vehicle & Helicopter PBR Materials
    const oliveMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4832, roughness: 0.65, metalness: 0.35 }));
    const darkArmorMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2720, roughness: 0.58, metalness: 0.55 }));
    const gunmetalMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.42, metalness: 0.78 }));
    const sandArmorMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x6b5d45, roughness: 0.68, metalness: 0.28 }));
    const rubberMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.9, metalness: 0.1 }));
    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.85,
      }),
    );
    const headlightMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));

    // Grounded contact shadow texture so war vehicles stay visually anchored even when dynamic shadows are off on low-end phones
    const contactShadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      }),
    );
    const addContactShadow = (parent: THREE.Group, sx: number, sz: number) => {
      const shGeo = this.trackGeo(new THREE.PlaneGeometry(sx, sz));
      const shMesh = new THREE.Mesh(shGeo, contactShadowMat);
      shMesh.rotation.x = -Math.PI / 2;
      shMesh.position.y = 0.02;
      parent.add(shMesh);
    };

    // 6. Animated Battle Tank (left-back tarmac, scanning turret & amber beacon)
    const tankBuilt = this.buildBattleTank(oliveMat, darkArmorMat, gunmetalMat, rubberMat, headlightMat);
    this.tankGroup = tankBuilt.group;
    this.tankTurret = tankBuilt.turret;
    this.tankBeaconMat = tankBuilt.beaconMat;
    addContactShadow(this.tankGroup, 4.4, 6.2);
    this.tankGroup.position.set(-4.35, 0, -7.8);
    this.tankGroup.rotation.y = 0.52;
    this.group.add(this.tankGroup);

    // 7. Animated Patrolling Armored Humvee / War APC (cruises across back tarmac)
    const humveeBuilt = this.buildArmoredHumvee(sandArmorMat, darkArmorMat, gunmetalMat, rubberMat, glassMat, headlightMat);
    this.humveeGroup = humveeBuilt.group;
    this.humveeTurret = humveeBuilt.turret;
    this.humveeBeaconMat = humveeBuilt.beaconMat;
    this.humveeWheels.push(...humveeBuilt.wheels);
    addContactShadow(this.humveeGroup, 3.2, 5.0);
    this.humveeGroup.position.set(1.5, 0, -10.4);
    this.group.add(this.humveeGroup);

    // 8. Animated Apache War Helicopter on Helipad (right-back, spinning rotors & glowing nav lights)
    const padHeli = this.buildWarHelicopter(darkArmorMat, oliveMat, gunmetalMat, glassMat, 0xfbbf24);
    this.padHeliGroup = padHeli.group;
    this.padHeliMainRotor = padHeli.mainRotor;
    this.padHeliTailRotor = padHeli.tailRotor;
    this.padHeliBeaconMat = padHeli.beaconMat;
    this.padHeliGroup.position.set(5.1, 0, -7.4);
    this.padHeliGroup.rotation.y = -0.68;
    this.padHeliGroup.scale.setScalar(0.84);
    this.group.add(this.padHeliGroup);

    // Helipad painted ring under parked helicopter
    const padRingGeo = this.trackGeo(new THREE.RingGeometry(2.1, 2.35, 36));
    const padRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
    );
    const padRing = new THREE.Mesh(padRingGeo, padRingMat);
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.set(5.1, 0.02, -7.4);
    this.group.add(padRing);

    // 9. Two Flying War Helicopters patrolling the sunset sky above the hangar
    const skyHeli1 = this.buildWarHelicopter(darkArmorMat, gunmetalMat, gunmetalMat, glassMat, 0xef4444);
    skyHeli1.group.scale.setScalar(0.62);
    this.group.add(skyHeli1.group);
    this.flyingHelis.push({
      ...skyHeli1,
      baseY: 5.55,
      baseZ: -13.2,
      speed: 2.35,
      phase: 0,
      dir: 1,
      spanX: 16,
    });

    const skyHeli2 = this.buildWarHelicopter(oliveMat, darkArmorMat, gunmetalMat, glassMat, 0x38bdf8);
    skyHeli2.group.scale.setScalar(0.48);
    this.group.add(skyHeli2.group);
    this.flyingHelis.push({
      ...skyHeli2,
      baseY: 6.75,
      baseZ: -15.4,
      speed: 1.75,
      phase: 7.5,
      dir: -1,
      spanX: 18,
    });

    // Freeze static hangar architecture matrices to eliminate per-frame matrix traversal cost
    const dynamicRoots = new Set<THREE.Object3D>([
      this.group,
      this.backdropMesh,
      this.spotCyan,
      this.spotAmber,
      this.tankGroup,
      this.humveeGroup,
      this.padHeliGroup,
      this.particles,
      ...this.flyingHelis.map((h) => h.group),
    ]);
    this.group.updateMatrixWorld(true);
    for (const child of this.group.children) {
      if (!dynamicRoots.has(child)) {
        child.traverse((node) => {
          node.updateMatrix();
          node.matrixAutoUpdate = false;
        });
      }
    }

    scene.add(this.group);
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposableGeometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.disposableMaterials.push(mat);
    return mat;
  }

  private buildBattleTank(
    oliveMat: THREE.Material,
    darkArmorMat: THREE.Material,
    gunmetalMat: THREE.Material,
    rubberMat: THREE.Material,
    headlightMat: THREE.Material,
  ): { group: THREE.Group; turret: THREE.Group; beaconMat: THREE.MeshBasicMaterial } {
    const group = new THREE.Group();

    // Tracks left & right
    const trackGeo = this.trackGeo(new THREE.BoxGeometry(0.64, 0.72, 4.2));
    for (const sx of [-1.05, 1.05]) {
      const track = new THREE.Mesh(trackGeo, rubberMat);
      track.position.set(sx, 0.38, 0);
      group.add(track);
    }

    // Armored sloped hull
    const hull = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.2, 0.84, 3.9)), oliveMat);
    hull.position.set(0, 0.88, 0);
    hull.receiveShadow = true;
    group.add(hull);

    // Front glacis plate & reactive armor blocks
    const glacis = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.1, 0.42, 0.9)), darkArmorMat);
    glacis.position.set(0, 0.92, 1.85);
    glacis.rotation.x = 0.45;
    group.add(glacis);

    // Headlights
    const hlGeo = this.trackGeo(new THREE.BoxGeometry(0.26, 0.14, 0.08));
    for (const sx of [-0.78, 0.78]) {
      const hl = new THREE.Mesh(hlGeo, headlightMat);
      hl.position.set(sx, 1.08, 1.98);
      group.add(hl);
    }

    // Rotating Turret
    const turret = new THREE.Group();
    turret.position.set(0, 1.32, -0.15);

    const turretBody = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.65, 0.68, 2.05)), oliveMat);
    turretBody.position.set(0, 0.32, 0);
    turretBody.castShadow = true;
    turret.add(turretBody);

    const mantlet = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.75, 0.44, 0.48)), darkArmorMat);
    mantlet.position.set(0, 0.34, 1.05);
    turret.add(mantlet);

    const barrel = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.095, 0.12, 3.05, 10)), gunmetalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.36, 2.45);
    turret.add(barrel);

    const muzzle = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 10)), darkArmorMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.36, 3.92);
    turret.add(muzzle);

    // Antenna + Amber tactical beacon
    const antenna = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.015, 0.02, 1.35, 6)), gunmetalMat);
    antenna.position.set(-0.55, 1.12, -0.75);
    turret.add(antenna);

    const beaconMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    const beacon = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.09, 8, 8)), beaconMat);
    beacon.position.set(0.45, 0.74, -0.45);
    turret.add(beacon);

    group.add(turret);
    return { group, turret, beaconMat };
  }

  private buildArmoredHumvee(
    sandArmorMat: THREE.Material,
    darkArmorMat: THREE.Material,
    gunmetalMat: THREE.Material,
    rubberMat: THREE.Material,
    glassMat: THREE.Material,
    headlightMat: THREE.Material,
  ): {
    group: THREE.Group;
    turret: THREE.Group;
    wheels: THREE.Mesh[];
    beaconMat: THREE.MeshBasicMaterial;
  } {
    const group = new THREE.Group();
    const wheels: THREE.Mesh[] = [];

    // Lower armored chassis
    const body = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.88, 0.74, 3.65)), sandArmorMat);
    body.position.set(0, 0.82, 0);
    body.castShadow = true;
    group.add(body);

    // Armored cabin
    const cabin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.74, 0.68, 2.05)), sandArmorMat);
    cabin.position.set(0, 1.46, -0.22);
    cabin.castShadow = true;
    group.add(cabin);

    // Sloped windshield
    const windshield = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.56, 0.48, 0.08)), glassMat);
    windshield.position.set(0, 1.48, 0.82);
    windshield.rotation.x = -0.22;
    group.add(windshield);

    // Bumper + Headlights
    const bumper = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.96, 0.28, 0.3)), darkArmorMat);
    bumper.position.set(0, 0.56, 1.88);
    group.add(bumper);

    const hlGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 0.14, 0.08));
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(hlGeo, headlightMat);
      hl.position.set(sx, 0.92, 1.85);
      group.add(hl);
    }

    // 4 Rotating military wheels
    const wheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 14));
    const wheelPositions: [number, number, number][] = [
      [-1.0, 0.46, 1.2],
      [1.0, 0.46, 1.2],
      [-1.0, 0.46, -1.15],
      [1.0, 0.46, -1.15],
    ];
    for (const [wx, wy, wz] of wheelPositions) {
      const w = new THREE.Mesh(wheelGeo, rubberMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, wy, wz);
      group.add(w);
      wheels.push(w);
    }

    // Roof Heavy Machine Gun Turret
    const turret = new THREE.Group();
    turret.position.set(0, 1.86, -0.2);

    const ring = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.42, 0.45, 0.16, 12)), darkArmorMat);
    turret.add(ring);

    const shield = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.68, 0.42, 0.08)), darkArmorMat);
    shield.position.set(0, 0.28, 0.34);
    turret.add(shield);

    const mgBarrel = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 1.32, 8)), gunmetalMat);
    mgBarrel.rotation.x = Math.PI / 2;
    mgBarrel.position.set(0, 0.32, 0.85);
    turret.add(mgBarrel);

    const beaconMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    const beacon = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.08, 8, 8)), beaconMat);
    beacon.position.set(-0.35, 0.46, -0.25);
    turret.add(beacon);

    group.add(turret);
    return { group, turret, wheels, beaconMat };
  }

  private buildWarHelicopter(
    hullMat: THREE.Material,
    accentMat: THREE.Material,
    gunmetalMat: THREE.Material,
    glassMat: THREE.Material,
    beaconHex: number,
  ): {
    group: THREE.Group;
    mainRotor: THREE.Group;
    tailRotor: THREE.Group;
    beaconMat: THREE.MeshBasicMaterial;
  } {
    const group = new THREE.Group();

    // Landing skids
    const skidGeo = this.trackGeo(new THREE.BoxGeometry(0.12, 0.1, 3.1));
    const strutGeo = this.trackGeo(new THREE.BoxGeometry(0.1, 0.65, 0.12));
    for (const sx of [-0.95, 0.95]) {
      const skid = new THREE.Mesh(skidGeo, gunmetalMat);
      skid.position.set(sx, 0.08, 0.1);
      group.add(skid);
      for (const sz of [-0.75, 0.85]) {
        const strut = new THREE.Mesh(strutGeo, gunmetalMat);
        strut.position.set(sx * 0.82, 0.42, sz);
        strut.rotation.z = sx > 0 ? 0.22 : -0.22;
        group.add(strut);
      }
    }

    // Fuselage body
    const hull = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.55, 1.18, 3.65)), hullMat);
    hull.position.set(0, 1.24, 0.1);
    hull.castShadow = true;
    group.add(hull);

    // Armored cockpit canopy
    const canopy = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.32, 0.74, 1.38)), glassMat);
    canopy.position.set(0, 1.36, 1.88);
    canopy.rotation.x = 0.28;
    group.add(canopy);

    // Nose radar & chin cannon
    const nose = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.95, 0.48, 0.95)), accentMat);
    nose.position.set(0, 0.92, 2.28);
    group.add(nose);

    const chinGun = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 1.05, 8)), gunmetalMat);
    chinGun.rotation.x = Math.PI / 2;
    chinGun.position.set(0, 0.66, 2.55);
    group.add(chinGun);

    // Side weapon stub wings + rocket pods
    const wing = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.1, 0.16, 0.78)), accentMat);
    wing.position.set(0, 1.18, 0.35);
    group.add(wing);

    const podGeo = this.trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 1.18, 10));
    for (const sx of [-1.72, 1.72]) {
      const pod = new THREE.Mesh(podGeo, gunmetalMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(sx, 1.0, 0.48);
      group.add(pod);
    }

    // Tail boom & vertical fin
    const tailBoom = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.44, 0.48, 3.6)), hullMat);
    tailBoom.position.set(0, 1.38, -3.3);
    group.add(tailBoom);

    const tailFin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, 1.28, 0.78)), accentMat);
    tailFin.position.set(0, 1.92, -4.95);
    tailFin.rotation.x = -0.22;
    group.add(tailFin);

    // Main Rotor Mast + 4 Blades
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 2.02, 0.15);

    const mast = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 10)), gunmetalMat);
    mast.position.set(0, -0.1, 0);
    mainRotor.add(mast);

    const bladeGeo = this.trackGeo(new THREE.BoxGeometry(6.6, 0.05, 0.26));
    const blade1 = new THREE.Mesh(bladeGeo, gunmetalMat);
    const blade2 = new THREE.Mesh(bladeGeo, gunmetalMat);
    blade2.rotation.y = Math.PI / 2;
    mainRotor.add(blade1, blade2);
    group.add(mainRotor);

    // Tail Rotor
    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.24, 1.92, -4.95);
    const tBladeGeo = this.trackGeo(new THREE.BoxGeometry(0.05, 1.25, 0.14));
    const tb1 = new THREE.Mesh(tBladeGeo, gunmetalMat);
    const tb2 = new THREE.Mesh(tBladeGeo, gunmetalMat);
    tb2.rotation.x = Math.PI / 2;
    tailRotor.add(tb1, tb2);
    group.add(tailRotor);

    // Navigation strobe beacon
    const beaconMat = this.trackMat(new THREE.MeshBasicMaterial({ color: beaconHex }));
    const beacon = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.11, 8, 8)), beaconMat);
    beacon.position.set(0, 2.58, -5.0);
    group.add(beacon);

    return { group, mainRotor, tailRotor, beaconMat };
  }

  private createFallbackBackdropTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const ctx = c.getContext('2d');
    if (ctx) {
      // Photorealistic Golden-Hour Tactical Airfield Sky Gradient
      const sky = ctx.createLinearGradient(0, 0, 0, 500);
      sky.addColorStop(0, '#0d192b');
      sky.addColorStop(0.32, '#1d3554');
      sky.addColorStop(0.58, '#4a5a75');
      sky.addColorStop(0.76, '#b86843');
      sky.addColorStop(0.90, '#e89852');
      sky.addColorStop(1, '#fbd38d');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, c.width, c.height);

      // Soft atmospheric solar corona & horizon scattering
      const sunX = 760;
      const sunY = 430;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 340);
      sunGlow.addColorStop(0, 'rgba(255, 250, 224, 0.92)');
      sunGlow.addColorStop(0.18, 'rgba(253, 214, 138, 0.56)');
      sunGlow.addColorStop(0.48, 'rgba(234, 128, 64, 0.22)');
      sunGlow.addColorStop(1, 'rgba(234, 128, 64, 0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, c.width, 560);

      // Layered sunlit volumetric twilight clouds
      const drawCloudBand = (cx: number, cy: number, rx: number, ry: number, topColor: string, rimColor: string) => {
        const g1 = ctx.createRadialGradient(cx, cy + ry * 0.35, rx * 0.1, cx, cy, rx);
        g1.addColorStop(0, rimColor);
        g1.addColorStop(0.55, topColor);
        g1.addColorStop(1, 'rgba(25, 36, 54, 0)');
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fillStyle = g1;
        ctx.fill();
        ctx.restore();
      };
      drawCloudBand(220, 210, 220, 56, 'rgba(56, 73, 102, 0.42)', 'rgba(232, 165, 114, 0.34)');
      drawCloudBand(520, 175, 260, 62, 'rgba(42, 60, 88, 0.38)', 'rgba(246, 185, 122, 0.38)');
      drawCloudBand(980, 230, 250, 58, 'rgba(48, 64, 92, 0.40)', 'rgba(251, 191, 120, 0.42)');
      drawCloudBand(680, 290, 310, 50, 'rgba(92, 86, 104, 0.32)', 'rgba(254, 215, 152, 0.45)');
      drawCloudBand(140, 330, 240, 44, 'rgba(64, 72, 94, 0.36)', 'rgba(220, 146, 98, 0.30)');

      // Distant misty mountain range (atmospheric perspective)
      ctx.fillStyle = '#2c3a4f';
      ctx.beginPath();
      ctx.moveTo(0, 475);
      ctx.lineTo(160, 405);
      ctx.lineTo(350, 438);
      ctx.lineTo(540, 378);
      ctx.lineTo(740, 424);
      ctx.lineTo(940, 368);
      ctx.lineTo(1140, 412);
      ctx.lineTo(1280, 386);
      ctx.lineTo(1280, 560);
      ctx.lineTo(0, 560);
      ctx.closePath();
      ctx.fill();

      // Closer darker ridge silhouette
      ctx.fillStyle = '#182232';
      ctx.beginPath();
      ctx.moveTo(0, 490);
      ctx.lineTo(240, 428);
      ctx.lineTo(470, 466);
      ctx.lineTo(790, 418);
      ctx.lineTo(1060, 456);
      ctx.lineTo(1280, 424);
      ctx.lineTo(1280, 720);
      ctx.lineTo(0, 720);
      ctx.closePath();
      ctx.fill();

      // Warm golden valley mist separating mountains and airfield tarmac
      const haze = ctx.createLinearGradient(0, 420, 0, 515);
      haze.addColorStop(0, 'rgba(245, 168, 96, 0)');
      haze.addColorStop(0.55, 'rgba(245, 174, 108, 0.22)');
      haze.addColorStop(1, 'rgba(20, 29, 44, 0.85)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 420, c.width, 100);

      // Distant airfield runway horizon & control tower lights
      ctx.fillStyle = '#111927';
      ctx.fillRect(0, 488, c.width, 232);

      // Soft warm runway approach beacons
      for (let x = 70; x < c.width; x += 96) {
        const lg = ctx.createRadialGradient(x, 496, 1, x, 496, 14);
        lg.addColorStop(0, 'rgba(254, 243, 199, 0.95)');
        lg.addColorStop(0.4, 'rgba(245, 158, 11, 0.45)');
        lg.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(x - 14, 482, 28, 28);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public setAccentColor(hex: number): void {
    this.accentRingMat.color.setHex(hex);
    this.accentGlowMat.color.setHex(hex);
  }

  public setPointerNormalized(nx: number, ny: number): void {
    this.targetParallaxX = nx * 1.4;
    this.targetParallaxY = ny * 0.7;
  }

  public show(): void {
    this.isActive = true;
    this.group.visible = true;
  }

  public hide(): void {
    this.isActive = false;
    this.group.visible = false;
  }

  public update(elapsedTime: number, camera: THREE.PerspectiveCamera, squadCount = 0, dt = 0.016): void {
    if (!this.isActive) return;

    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.parallaxX = THREE.MathUtils.damp(this.parallaxX, this.targetParallaxX, 4.5, safeDt);
    this.parallaxY = THREE.MathUtils.damp(this.parallaxY, this.targetParallaxY, 4.5, safeDt);

    const driftX = Math.sin(elapsedTime * 0.45) * 0.45 + this.parallaxX;
    const driftY = Math.cos(elapsedTime * 0.35) * 0.25 + this.parallaxY;

    // 1. Animated sunset backdrop plane
    this.backdropMesh.position.x = 0.5 + driftX * 0.85;
    this.backdropMesh.position.y = 5.4 + driftY * 0.4;

    // 2. Sweeping cyan & amber spotlights
    this.spotCyan.position.x = -4 + Math.sin(elapsedTime * 0.8) * 2.2;
    this.spotAmber.position.x = 5 + Math.cos(elapsedTime * 0.65) * 2.0;

    // Subtle pulse on hero floor ring
    this.accentRingMat.opacity = 0.52 + Math.sin(elapsedTime * 2.6) * 0.16;

    // 3. Animated Battle Tank (engine rumble + scanning turret + beacon strobe)
    this.tankGroup.position.y = Math.sin(elapsedTime * 18) * 0.008;
    this.tankTurret.rotation.y = Math.sin(elapsedTime * 0.55) * 0.52;
    this.tankBeaconMat.color.setHex(Math.sin(elapsedTime * 6.5) > 0 ? 0xfbbf24 : 0x78350f);

    // 4. Patrolling Armored Humvee / APC (cruises across airfield runway with spinning wheels)
    const patrolPhase = (elapsedTime * 0.26) % (Math.PI * 2);
    const patrolX = Math.sin(patrolPhase) * 9.5;
    const patrolVel = Math.cos(patrolPhase);
    this.humveeGroup.position.x = patrolX;
    this.humveeGroup.position.y = Math.abs(Math.sin(elapsedTime * 11)) * 0.025;
    this.humveeGroup.rotation.y = patrolVel >= 0 ? Math.PI / 2 : -Math.PI / 2;
    this.humveeTurret.rotation.y = Math.sin(elapsedTime * 1.1) * 0.7;
    const wheelSpin = elapsedTime * 4.8 * (patrolVel >= 0 ? 1 : -1);
    for (let i = 0; i < this.humveeWheels.length; i++) {
      this.humveeWheels[i].rotation.x = wheelSpin;
    }
    this.humveeBeaconMat.color.setHex(Math.sin(elapsedTime * 9) > 0 ? 0x38bdf8 : 0x0c4a6e);

    // 5. Idling War Helicopter on Helipad (fast spinning rotors + turbine hover vibration)
    this.padHeliMainRotor.rotation.y = elapsedTime * 18.5;
    this.padHeliTailRotor.rotation.x = elapsedTime * 26.0;
    this.padHeliGroup.position.y = Math.sin(elapsedTime * 2.2) * 0.04;
    this.padHeliBeaconMat.color.setHex(Math.sin(elapsedTime * 7.5) > 0 ? 0xfef08a : 0x92400e);

    // 6. Flying Apache War Helicopters patrolling sunset sky
    for (let i = 0; i < this.flyingHelis.length; i++) {
      const h = this.flyingHelis[i];
      const cycle = ((elapsedTime * h.speed + h.phase) % (h.spanX * 2)) - h.spanX;
      const x = cycle * h.dir;
      const bobY = Math.sin(elapsedTime * 1.6 + h.phase) * 0.35;
      h.group.position.set(x, h.baseY + bobY, h.baseZ);
      h.group.rotation.y = h.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      h.group.rotation.x = 0.14; // forward pitch flight attitude
      h.group.rotation.z = Math.sin(elapsedTime * 1.2 + h.phase) * 0.08;
      h.mainRotor.rotation.y = elapsedTime * 26.0;
      h.tailRotor.rotation.x = elapsedTime * 34.0;
      h.beaconMat.color.setHex(Math.sin(elapsedTime * 10 + i * 2) > 0 ? 0xfef08a : 0xef4444);
    }

    // 7. Rising golden embers (frame-rate independent dt step, zero GC)
    const posAttr = this.particles.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = this.particlePositions;
    for (let i = 0; i < this.particleSeeds.length; i++) {
      const seed = this.particleSeeds[i];
      seed.y += seed.speed * safeDt * 0.92;
      if (seed.y > 8) seed.y = 0.5;
      arr[i * 3] = seed.x + Math.sin(elapsedTime * 0.7 + seed.phase) * 0.45 + this.parallaxX * 0.5;
      arr[i * 3 + 1] = seed.y;
      arr[i * 3 + 2] = seed.z;
    }
    posAttr.needsUpdate = true;

    // 8. Hero-close framing in lobby & Split-Screen Armory showcase modes
    const squadPull =
      this.cameraLayoutMode === 'lobby' ? (squadCount === 0 ? 0 : squadCount === 1 ? 0.95 : 1.75) : 0;
    const isDesktopWide = typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
    let targetCamX = 0.08 + driftX * 0.16 - squadPull * 0.42;
    let targetCamY = 1.64 + driftY * 0.1 + squadPull * 0.18;
    let targetCamZ = 3.55 + squadPull * 1.15;
    let targetLookX = 0.72 - squadPull * 0.34;
    let targetLookY = 1.24 + squadPull * 0.06;

    if (this.cameraLayoutMode === 'armory_hero') {
      // Shift look target rightward on desktop so the 3D Hero sits cleanly centered in the LEFT 60% showcase
      const sideShift = isDesktopWide ? 0.82 : 0.06;
      targetCamX = 0.78 + sideShift * 0.6 + driftX * 0.12;
      targetCamY = 1.56 + driftY * 0.08;
      targetCamZ = isDesktopWide ? 3.22 : 3.58;
      targetLookX = 0.8 + sideShift;
      targetLookY = 1.18;
    } else if (this.cameraLayoutMode === 'armory_weapon') {
      // Close-up weapon inspection framing centered in the LEFT 60% showcase
      const sideShift = isDesktopWide ? 0.62 : 0.04;
      targetCamX = 0.82 + sideShift * 0.52 + driftX * 0.08;
      targetCamY = 1.44 + driftY * 0.06;
      targetCamZ = isDesktopWide ? 2.28 : 2.68;
      targetLookX = 0.82 + sideShift;
      targetLookY = 1.26;
    }

    if (!this.cameraInitialized) {
      this.cameraInitialized = true;
      this.cameraPosSmooth.set(targetCamX, targetCamY, targetCamZ);
      this.cameraLookSmooth.set(targetLookX, targetLookY, 0);
    } else {
      const dampRate = this.cameraLayoutMode === 'lobby' ? 7.5 : 8.5;
      this.cameraPosSmooth.x = THREE.MathUtils.damp(this.cameraPosSmooth.x, targetCamX, dampRate, safeDt);
      this.cameraPosSmooth.y = THREE.MathUtils.damp(this.cameraPosSmooth.y, targetCamY, dampRate, safeDt);
      this.cameraPosSmooth.z = THREE.MathUtils.damp(this.cameraPosSmooth.z, targetCamZ, dampRate, safeDt);
      this.cameraLookSmooth.x = THREE.MathUtils.damp(this.cameraLookSmooth.x, targetLookX, dampRate, safeDt);
      this.cameraLookSmooth.y = THREE.MathUtils.damp(this.cameraLookSmooth.y, targetLookY, dampRate, safeDt);
    }
    camera.position.copy(this.cameraPosSmooth);
    camera.lookAt(this.cameraLookSmooth);
  }

  public setCameraLayoutMode(mode: LobbyCameraMode): void {
    this.cameraLayoutMode = mode;
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.fallbackTex.dispose();
    if (this.externalTex) {
      this.externalTex.dispose();
      this.externalTex = null;
    }
    for (const tex of this.disposableTextures) {
      tex.dispose();
    }
    for (const geo of this.disposableGeometries) {
      geo.dispose();
    }
    for (const mat of this.disposableMaterials) {
      mat.dispose();
    }
    this.disposableTextures.length = 0;
    this.disposableGeometries.length = 0;
    this.disposableMaterials.length = 0;
  }
}
