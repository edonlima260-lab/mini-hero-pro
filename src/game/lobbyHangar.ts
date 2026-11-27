import * as THREE from 'three';

interface EmberSeed {
  x: number;
  y: number;
  z: number;
  speed: number;
  phase: number;
}

export interface LobbyHangarOptions {
  backgroundImageUrl?: string | null;
}

/**
 * 3D Animated Hangar Lobby stage for Mini Hero Pro.
 * Renders the sunset airfield backdrop with parallax, floating golden embers,
 * tactical hangar architecture (metallic floor, side walls, steel roof beam,
 * military cargo crates), and sweeping cyan/amber studio spotlights.
 */
export class LobbyHangarStage {
  public readonly group: THREE.Group;
  public readonly backgroundColor = new THREE.Color(0x131b2e);
  public readonly fog = new THREE.FogExp2(0x182238, 0.012);
  public isActive = false;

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

  private parallaxX = 0;
  private parallaxY = 0;
  private targetParallaxX = 0;
  private targetParallaxY = 0;

  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  constructor(scene: THREE.Scene, options: LobbyHangarOptions = {}) {
    this.group = new THREE.Group();
    this.group.name = 'MHP_LobbyHangarGroup';
    this.group.visible = false;

    // 1. Procedural sunset airfield backdrop
    this.fallbackTex = this.createFallbackBackdropTexture();
    const backdropGeo = new THREE.PlaneGeometry(46, 22);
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
    this.backdropMesh.position.set(0.5, 5.2, -14.5);
    this.group.add(this.backdropMesh);

    // 2. Floating golden embers/particles in the hangar air
    const particleCount = 45;
    this.particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const x = (Math.random() - 0.5) * 20;
      const y = Math.random() * 7.5 + 0.5;
      const z = -10 + Math.random() * 6;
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

    const pMat = new THREE.PointsMaterial({
      color: 0xfbbf24,
      size: 0.14,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    this.disposableMaterials.push(pMat);

    this.particles = new THREE.Points(pGeo, pMat);
    this.group.add(this.particles);

    // 3. Hangar lighting (hemisphere + warm sunset key + sweeping cyan & amber rim spots)
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x2a1f1b, 0.9);
    this.group.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffedd5, 1.45);
    sunLight.position.set(-4, 9, 6);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.bias = -0.0005;
    this.group.add(sunLight);

    this.spotCyan = new THREE.SpotLight(0x38bdf8, 4.5, 25, Math.PI / 4, 0.6);
    this.spotCyan.position.set(-4, 6.5, 3);
    this.spotCyan.target.position.set(0.8, 1.3, 0);
    this.group.add(this.spotCyan);
    this.group.add(this.spotCyan.target);

    this.spotAmber = new THREE.SpotLight(0xf59e0b, 3.8, 25, Math.PI / 4, 0.6);
    this.spotAmber.position.set(5, 5.5, 4);
    this.spotAmber.target.position.set(0.8, 1.1, 0);
    this.group.add(this.spotAmber);
    this.group.add(this.spotAmber.target);

    // 4. Hangar architecture: concrete/metallic floor, side walls, steel roof beam, cargo crates
    const floorGeo = new THREE.PlaneGeometry(55, 55);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x1e2533,
      roughness: 0.62,
      metalness: 0.35,
    });
    this.disposableGeometries.push(floorGeo);
    this.disposableMaterials.push(floorMat);

    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Subtle low-profile illuminated floor marker under the hero at (0.8, 0.015, 0)
    const accentRingGeo = new THREE.RingGeometry(1.12, 1.24, 48);
    this.accentRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.disposableGeometries.push(accentRingGeo);
    this.disposableMaterials.push(this.accentRingMat);

    const accentRing = new THREE.Mesh(accentRingGeo, this.accentRingMat);
    accentRing.rotation.x = -Math.PI / 2;
    accentRing.position.set(0.8, 0.015, 0);
    this.group.add(accentRing);

    const accentGlowGeo = new THREE.CircleGeometry(1.12, 36);
    this.accentGlowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    this.disposableGeometries.push(accentGlowGeo);
    this.disposableMaterials.push(this.accentGlowMat);

    const accentGlow = new THREE.Mesh(accentGlowGeo, this.accentGlowMat);
    accentGlow.rotation.x = -Math.PI / 2;
    accentGlow.position.set(0.8, 0.012, 0);
    this.group.add(accentGlow);

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x171e2b,
      roughness: 0.78,
      metalness: 0.35,
    });
    const wallGeo = new THREE.PlaneGeometry(14, 9);
    this.disposableGeometries.push(wallGeo);
    this.disposableMaterials.push(wallMat);

    const leftWall = new THREE.Mesh(wallGeo, wallMat);
    leftWall.position.set(-8, 4.2, -3);
    leftWall.rotation.y = Math.PI / 2;
    this.group.add(leftWall);

    const rightWall = new THREE.Mesh(wallGeo, wallMat);
    rightWall.position.set(9.5, 4.2, -3);
    rightWall.rotation.y = -Math.PI / 2;
    this.group.add(rightWall);

    const beamGeo = new THREE.BoxGeometry(22, 0.7, 0.9);
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.5,
      metalness: 0.7,
    });
    this.disposableGeometries.push(beamGeo);
    this.disposableMaterials.push(beamMat);

    const roofBeam = new THREE.Mesh(beamGeo, beamMat);
    roofBeam.position.set(0.5, 7.6, -2.5);
    this.group.add(roofBeam);

    // Tactical military cargo crates
    const crateGeo = new THREE.BoxGeometry(1.4, 1.4, 1.4);
    const crateMat1 = new THREE.MeshStandardMaterial({ color: 0x2b3528, roughness: 0.75 });
    const crateMat2 = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    this.disposableGeometries.push(crateGeo);
    this.disposableMaterials.push(crateMat1, crateMat2);

    const crateDefs: [number, number, number, number][] = [
      [-3.6, 0.7, -3.5, 0],
      [-4.4, 0.7, -1.6, 1],
      [4.4, 0.7, -3.2, 0],
      [5.3, 0.7, -1.3, 1],
    ];
    for (const [cx, cy, cz, matIdx] of crateDefs) {
      const crate = new THREE.Mesh(crateGeo, matIdx === 0 ? crateMat1 : crateMat2);
      crate.position.set(cx, cy, cz);
      crate.castShadow = true;
      crate.receiveShadow = true;
      this.group.add(crate);
    }

    scene.add(this.group);
  }

  private createFallbackBackdropTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const ctx = c.getContext('2d');
    if (ctx) {
      // Sunset airfield sky (deep navy -> steel blue -> burnt orange -> warm amber)
      const sky = ctx.createLinearGradient(0, 0, 0, c.height);
      sky.addColorStop(0, '#0b1222');
      sky.addColorStop(0.52, '#1e3a5f');
      sky.addColorStop(0.78, '#c2592b');
      sky.addColorStop(1, '#f59e0b');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, c.width, c.height);

      // Low horizon sun glow
      const sunGrad = ctx.createRadialGradient(860, 440, 12, 860, 440, 180);
      sunGrad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
      sunGrad.addColorStop(0.35, 'rgba(251, 146, 60, 0.45)');
      sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, c.width, c.height);

      // Mountain & airbase silhouettes
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(0, 480);
      ctx.lineTo(220, 390);
      ctx.lineTo(480, 455);
      ctx.lineTo(790, 380);
      ctx.lineTo(1060, 440);
      ctx.lineTo(1280, 400);
      ctx.lineTo(1280, 720);
      ctx.lineTo(0, 720);
      ctx.closePath();
      ctx.fill();

      // Runway deck & yellow beacon lights
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 475, c.width, 245);

      ctx.fillStyle = '#fbbf24';
      for (let x = 80; x < c.width; x += 110) {
        ctx.fillRect(x, 488, 12, 5);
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
    // nx, ny in [-0.5, 0.5]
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

  public update(elapsedTime: number, camera: THREE.PerspectiveCamera, squadCount = 0): void {
    if (!this.isActive) return;

    // Smooth parallax interpolation
    this.parallaxX += (this.targetParallaxX - this.parallaxX) * 0.06;
    this.parallaxY += (this.targetParallaxY - this.parallaxY) * 0.06;

    const driftX = Math.sin(elapsedTime * 0.45) * 0.45 + this.parallaxX;
    const driftY = Math.cos(elapsedTime * 0.35) * 0.25 + this.parallaxY;

    // 1. Animated sunset backdrop plane
    this.backdropMesh.position.x = 0.5 + driftX * 0.85;
    this.backdropMesh.position.y = 5.2 + driftY * 0.4;

    // 2. Sweeping cyan & amber spotlights
    this.spotCyan.position.x = -4 + Math.sin(elapsedTime * 0.8) * 2.2;
    this.spotAmber.position.x = 5 + Math.cos(elapsedTime * 0.65) * 2.0;

    // Subtle pulse on hero floor ring
    this.accentRingMat.opacity = 0.52 + Math.sin(elapsedTime * 2.6) * 0.16;

    // 3. Rising golden embers (in-place buffer update, zero GC)
    const posAttr = this.particles.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = this.particlePositions;
    for (let i = 0; i < this.particleSeeds.length; i++) {
      const seed = this.particleSeeds[i];
      seed.y += seed.speed * 0.015;
      if (seed.y > 8) seed.y = 0.5;
      arr[i * 3] = seed.x + Math.sin(elapsedTime * 0.7 + seed.phase) * 0.45 + this.parallaxX * 0.5;
      arr[i * 3 + 1] = seed.y;
      arr[i * 3 + 2] = seed.z;
    }
    posAttr.needsUpdate = true;

    // 4. Camera framing (pulls slightly wider when squad teammates stand beside the hero)
    const squadPull = squadCount === 0 ? 0 : squadCount === 1 ? 0.65 : 1.25;
    camera.position.set(
      -1.35 + driftX * 0.22 - squadPull * 0.15,
      2.22 + driftY * 0.16 + squadPull * 0.08,
      6.15 + squadPull,
    );
    camera.lookAt(0.65 - squadPull * 0.25, 1.38, 0);
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.fallbackTex.dispose();
    if (this.externalTex) {
      this.externalTex.dispose();
      this.externalTex = null;
    }
    for (const geo of this.disposableGeometries) {
      geo.dispose();
    }
    for (const mat of this.disposableMaterials) {
      mat.dispose();
    }
    this.disposableGeometries.length = 0;
    this.disposableMaterials.length = 0;
  }
}
