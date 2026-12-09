import * as THREE from 'three';

export interface Ue5AircraftGroup extends THREE.Group {
  props: THREE.Group[];
}

interface Ue5AircraftTextureSet {
  fuselageMap: THREE.CanvasTexture;
  fuselageBump: THREE.CanvasTexture;
  fuselageRough: THREE.CanvasTexture;
  propBlurMap: THREE.CanvasTexture;
}

let _cachedAircraftTextures: Ue5AircraftTextureSet | null = null;

function getUe5AircraftTextures(): Ue5AircraftTextureSet {
  if (_cachedAircraftTextures) return _cachedAircraftTextures;

  // 1. Photorealistic UE5 Aluminum Aircraft Skin (riveted panels, weathering, tactical military livery)
  const sz = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = sz;
  colCanvas.height = sz;
  const g = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = sz;
  bumpCanvas.height = sz;
  const bg = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = sz;
  roughCanvas.height = sz;
  const rg = roughCanvas.getContext('2d')!;

  // Base tactical aerospace slate-alloy gradient (upper sunlit titanium-gray -> lower gunmetal)
  const baseGrad = g.createLinearGradient(0, 0, 0, sz);
  baseGrad.addColorStop(0, '#8e9ba8');
  baseGrad.addColorStop(0.42, '#778594');
  baseGrad.addColorStop(0.54, '#5a6877');
  baseGrad.addColorStop(1, '#4c5968');
  g.fillStyle = baseGrad;
  g.fillRect(0, 0, sz, sz);

  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, sz, sz);

  rg.fillStyle = '#707070';
  rg.fillRect(0, 0, sz, sz);

  // Subtle brushed aluminum grain & panel tonal variation
  const cols = 8;
  const rows = 8;
  const pw = sz / cols;
  const ph = sz / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const seed = (r * 37 + c * 73) % 19;
      const delta = (seed - 9) * 1.4;
      g.fillStyle = delta >= 0 ? `rgba(255,255,255,${(delta * 0.005).toFixed(3)})` : `rgba(12,18,28,${(-delta * 0.006).toFixed(3)})`;
      g.fillRect(c * pw + 1, r * ph + 1, pw - 2, ph - 2);

      // Roughness variation per alloy sheet
      const rShade = 96 + ((seed * 7) % 44);
      rg.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
      rg.fillRect(c * pw + 1, r * ph + 1, pw - 2, ph - 2);
    }
  }

  // Crisp recessed aircraft skin panel seams + subtle exhaust/rain streaking
  g.strokeStyle = 'rgba(20, 28, 38, 0.42)';
  g.lineWidth = 1.5;
  bg.strokeStyle = '#383838';
  bg.lineWidth = 2;
  rg.strokeStyle = '#b4b4b4';
  rg.lineWidth = 2;

  for (let i = 1; i < cols; i++) {
    const x = i * pw;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, sz); g.stroke();
    bg.beginPath(); bg.moveTo(x, 0); bg.lineTo(x, sz); bg.stroke();
    rg.beginPath(); rg.moveTo(x, 0); rg.lineTo(x, sz); rg.stroke();
  }
  for (let j = 1; j < rows; j++) {
    const y = j * ph;
    g.beginPath(); g.moveTo(0, y); g.lineTo(sz, y); g.stroke();
    bg.beginPath(); bg.moveTo(0, y); bg.lineTo(sz, y); bg.stroke();
    rg.beginPath(); rg.moveTo(0, y); rg.lineTo(sz, y); rg.stroke();
  }

  // Rivet rows along every panel edge
  g.fillStyle = 'rgba(25, 34, 46, 0.34)';
  bg.fillStyle = '#525252';
  for (let r = 0; r < rows; r++) {
    const yTop = r * ph + 5;
    const yBot = (r + 1) * ph - 5;
    for (let x = 6; x < sz; x += 12) {
      g.fillRect(x, yTop, 1.5, 1.5);
      g.fillRect(x, yBot, 1.5, 1.5);
      bg.fillRect(x, yTop, 2, 2);
      bg.fillRect(x, yBot, 2, 2);
    }
  }

  // Subtle aerodynamic airflow & exhaust weathering streaks
  for (let s = 0; s < 36; s++) {
    const sx = ((s * 83) % sz);
    const sy = ((s * 47) % sz);
    const sw = 28 + (s % 4) * 18;
    const gr = g.createLinearGradient(sx, sy, sx + sw, sy);
    gr.addColorStop(0, 'rgba(18, 22, 28, 0.14)');
    gr.addColorStop(1, 'rgba(18, 22, 28, 0)');
    g.fillStyle = gr;
    g.fillRect(sx, sy, sw, 2 + (s % 3));
  }

  // Subtle tactical fuselage cheatline & stencil markings
  g.fillStyle = 'rgba(245, 158, 11, 0.72)';
  g.fillRect(0, sz * 0.49, sz, 7);
  g.fillStyle = 'rgba(241, 245, 249, 0.58)';
  g.fillRect(0, sz * 0.49 - 3, sz, 2);

  const fuselageMap = new THREE.CanvasTexture(colCanvas);
  fuselageMap.colorSpace = THREE.SRGBColorSpace;
  fuselageMap.wrapS = fuselageMap.wrapT = THREE.RepeatWrapping;
  fuselageMap.repeat.set(2, 2);
  fuselageMap.anisotropy = 4;

  const fuselageBump = new THREE.CanvasTexture(bumpCanvas);
  fuselageBump.wrapS = fuselageBump.wrapT = THREE.RepeatWrapping;
  fuselageBump.repeat.set(2, 2);

  const fuselageRough = new THREE.CanvasTexture(roughCanvas);
  fuselageRough.wrapS = fuselageRough.wrapT = THREE.RepeatWrapping;
  fuselageRough.repeat.set(2, 2);

  // 2. High-Speed 6-Blade Spinning Propeller Motion-Blur Disc Texture
  const psz = 256;
  const pc = document.createElement('canvas');
  pc.width = psz;
  pc.height = psz;
  const pg = pc.getContext('2d')!;
  const half = psz * 0.5;
  pg.clearRect(0, 0, psz, psz);

  // Subtle translucent swept rotor disc
  const discGrad = pg.createRadialGradient(half, half, 12, half, half, half - 4);
  discGrad.addColorStop(0, 'rgba(20, 24, 30, 0.42)');
  discGrad.addColorStop(0.55, 'rgba(42, 48, 58, 0.24)');
  discGrad.addColorStop(0.86, 'rgba(28, 34, 42, 0.18)');
  discGrad.addColorStop(0.93, 'rgba(250, 204, 21, 0.56)'); // iconic aviation yellow tip blur ring!
  discGrad.addColorStop(0.98, 'rgba(250, 204, 21, 0.18)');
  discGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  pg.fillStyle = discGrad;
  pg.beginPath();
  pg.arc(half, half, half - 2, 0, Math.PI * 2);
  pg.fill();

  // 6 radial swept motion-blur streaks
  pg.save();
  pg.translate(half, half);
  for (let b = 0; b < 6; b++) {
    pg.rotate((Math.PI * 2) / 6);
    const bladeGrad = pg.createLinearGradient(0, -14, 0, 14);
    bladeGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
    bladeGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.36)');
    bladeGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    pg.fillStyle = bladeGrad;
    pg.beginPath();
    pg.moveTo(14, -4);
    pg.lineTo(half - 10, -13);
    pg.lineTo(half - 10, 13);
    pg.lineTo(14, 4);
    pg.closePath();
    pg.fill();
  }
  pg.restore();

  const propBlurMap = new THREE.CanvasTexture(pc);
  propBlurMap.colorSpace = THREE.SRGBColorSpace;

  _cachedAircraftTextures = { fuselageMap, fuselageBump, fuselageRough, propBlurMap };
  return _cachedAircraftTextures;
}

/**
 * Complete Unreal Engine 5-Grade Real Tactical Military Transport Aircraft (C-130J / C-17 Class)
 * - Wingspan: ~38.4m | Length: ~34.0m | Tail Height: ~11.6m
 * - Full real airframe structure: multi-station pressurized fuselage, dielectric nose radome,
 *   pitot probes & FLIR chin turret, 6-pane glass cockpit with illuminated instrument glow,
 *   fuselage cabin portholes, twin landing-gear sponsons, open rear paratrooper cargo ramp with
 *   hydraulic actuators & illuminated jump bay, high-mounted swept airfoil wings with de-ice leading edges,
 *   flaps, ailerons, flap-track canoe fairings, upturned winglets, underwing auxiliary fuel tanks,
 *   4 heavy turboprop nacelles with spinning 6-blade scimitar propellers + motion-blur discs,
 *   full vertical stabilizer/rudder & horizontal tailplanes, SATCOM dome, navigation strobes & contrails.
 */
export function buildUe5TransportAircraft(): Ue5AircraftGroup {
  const g = new THREE.Group() as Ue5AircraftGroup;
  g.props = [];

  const tex = getUe5AircraftTextures();

  // UE5 Aerospace MeshPhysicalMaterial Suite (Procedural <canvas> Diffuse + Roughness + Bump + Clearcoat/IOR)
  const fuselageMat = new THREE.MeshPhysicalMaterial({
    map: tex.fuselageMap,
    bumpMap: tex.fuselageBump,
    bumpScale: 0.052,
    roughnessMap: tex.fuselageRough,
    color: 0xdbe3ec,
    roughness: 0.42,
    metalness: 0.56,
    clearcoat: 0.42,
    clearcoatRoughness: 0.28,
    ior: 1.56,
    envMapIntensity: 1.38,
  });

  const wingMat = new THREE.MeshPhysicalMaterial({
    map: tex.fuselageMap,
    bumpMap: tex.fuselageBump,
    bumpScale: 0.042,
    roughnessMap: tex.fuselageRough,
    color: 0xc5d0dc,
    roughness: 0.46,
    metalness: 0.52,
    clearcoat: 0.34,
    clearcoatRoughness: 0.34,
    ior: 1.55,
    envMapIntensity: 1.28,
  });

  const darkAlloyMat = new THREE.MeshPhysicalMaterial({
    bumpMap: tex.fuselageBump,
    bumpScale: 0.025,
    roughnessMap: tex.fuselageRough,
    color: 0x26313f,
    roughness: 0.42,
    metalness: 0.76,
    clearcoat: 0.24,
    clearcoatRoughness: 0.36,
    envMapIntensity: 1.22,
  });

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    bumpMap: tex.fuselageBump,
    bumpScale: 0.018,
    roughnessMap: tex.fuselageRough,
    color: 0xa2b0bf,
    roughness: 0.22,
    metalness: 0.92,
    clearcoat: 0.48,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.62,
  });

  const radomeMat = new THREE.MeshPhysicalMaterial({
    bumpMap: tex.fuselageBump,
    bumpScale: 0.016,
    color: 0x1b222c,
    roughness: 0.54,
    metalness: 0.18,
    clearcoat: 0.28,
    clearcoatRoughness: 0.4,
  });

  const accentGoldMat = new THREE.MeshPhysicalMaterial({
    bumpMap: tex.fuselageBump,
    bumpScale: 0.02,
    color: 0xf59e0b,
    roughness: 0.3,
    metalness: 0.52,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    emissive: 0x5c2d06,
    emissiveIntensity: 0.25,
  });

  const accentWhiteMat = new THREE.MeshPhysicalMaterial({
    bumpMap: tex.fuselageBump,
    bumpScale: 0.015,
    color: 0xf1f5f9,
    roughness: 0.38,
    metalness: 0.14,
    clearcoat: 0.45,
    clearcoatRoughness: 0.24,
  });

  const cockpitGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1a2e,
    roughness: 0.06,
    metalness: 0.94,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.54,
    reflectivity: 1.0,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.44,
    envMapIntensity: 2.0,
  });

  const cabinWindowMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.1,
    metalness: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    emissive: 0xfde68a,
    emissiveIntensity: 0.82,
  });

  const cargoBayInteriorMat = new THREE.MeshPhysicalMaterial({
    bumpMap: tex.fuselageBump,
    bumpScale: 0.03,
    color: 0x18202b,
    roughness: 0.76,
    metalness: 0.28,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.54,
  });

  const jumpLightGreenMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const navRedMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
  const navGreenMat = new THREE.MeshBasicMaterial({ color: 0x22ff66 });
  const navWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const landingLightMat = new THREE.MeshBasicMaterial({ color: 0xfff7d6 });

  const propBladeMat = new THREE.MeshPhysicalMaterial({
    color: 0x171c24,
    roughness: 0.34,
    metalness: 0.54,
    clearcoat: 0.32,
    clearcoatRoughness: 0.26,
  });
  const propTipYellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

  const propBlurMat = new THREE.MeshBasicMaterial({
    map: tex.propBlurMap,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const exhaustPlumeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const contrailMat = new THREE.MeshBasicMaterial({
    color: 0xf1f5f9,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  const airframe = new THREE.Group();

  // =========================================================================
  // 1. MULTI-STATION AERODYNAMIC PRESSURIZED FUSELAGE (Nose -16.8m -> Tail +16.4m)
  // =========================================================================
  // LatheGeometry rotates around Y; we rotateX(-PI/2) so lathe +Y maps to world +Z (tail)
  // and lathe -Y maps to world -Z (nose).
  const fuseProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -16.8),  // Radome nose tip
    new THREE.Vector2(0.72, -16.3),
    new THREE.Vector2(1.38, -15.3),
    new THREE.Vector2(1.92, -13.8),  // Forward cockpit transition
    new THREE.Vector2(2.34, -11.6),  // Flight-deck brow
    new THREE.Vector2(2.48, -9.2),   // Full cylindrical pressurized cabin start
    new THREE.Vector2(2.52, -2.5),   // Wingbox mid-body
    new THREE.Vector2(2.50, 5.4),    // Rear cargo cabin
    new THREE.Vector2(2.26, 9.2),    // Rear cargo bay taper
    new THREE.Vector2(1.72, 12.6),   // Upswept rear tailcone
    new THREE.Vector2(1.02, 15.2),
    new THREE.Vector2(0.42, 16.5),   // Tail APU exhaust tip
    new THREE.Vector2(0.01, 16.7),
  ];
  const fuseGeo = new THREE.LatheGeometry(fuseProfile, 20);
  fuseGeo.rotateX(Math.PI / 2);
  // Subtle realistic vertical ovalization + gentle upswept tailcone lift on rear stations
  const fPos = fuseGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const vx = fPos.getX(i);
    let vy = fPos.getY(i);
    const vz = fPos.getZ(i);
    // Slightly wider flat-bottom cargo floor silhouette
    vy *= 1.05;
    if (vy < -1.85 && vz > -10 && vz < 7.5) {
      vy = -1.85 + (vy + 1.85) * 0.45;
    }
    // Real C-130/C-17 upswept rear beavertail for cargo ramp clearance
    if (vz > 6.5) {
      const t = Math.min(1, (vz - 6.5) / 10.2);
      vy += t * t * 1.48;
    }
    // Slight downward aerodynamic nose droop
    if (vz < -12.5) {
      const t = Math.min(1, (-12.5 - vz) / 4.3);
      vy -= t * t * 0.58;
    }
    fPos.setXYZ(i, vx, vy, vz);
  }
  fuseGeo.computeVertexNormals();
  const fuselageMesh = new THREE.Mesh(fuseGeo, fuselageMat);
  airframe.add(fuselageMesh);

  // Dark Dielectric Weather Radar Nose Cap + Pitot Probes + Chin FLIR Sensor Turret
  const radomeGeo = new THREE.SphereGeometry(1.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
  radomeGeo.rotateX(-Math.PI / 2);
  const radome = new THREE.Mesh(radomeGeo, radomeMat);
  radome.position.set(0, -0.52, -15.32);
  radome.scale.set(0.98, 0.96, 1.16);
  airframe.add(radome);

  const pitotGeo = new THREE.CylinderGeometry(0.03, 0.045, 1.2, 6);
  pitotGeo.rotateX(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const pitot = new THREE.Mesh(pitotGeo, titaniumMat);
    pitot.position.set(sx * 1.12, -0.32, -15.6);
    airframe.add(pitot);
  }

  // Forward Chin FLIR Electro-Optical Sensor Ball
  const flirMount = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.45, 10), darkAlloyMat);
  flirMount.position.set(0, -1.78, -13.2);
  airframe.add(flirMount);
  const flirBall = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), radomeMat);
  flirBall.position.set(0, -2.08, -13.2);
  airframe.add(flirBall);
  const flirLens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 10), cockpitGlassMat);
  flirLens.rotation.x = Math.PI / 2;
  flirLens.position.set(0, -2.08, -13.54);
  airframe.add(flirLens);

  // =========================================================================
  // 2. STEPPED 6-PANE ARMORED GLASS COCKPIT & ILLUMINATED CABIN WINDOWS
  // =========================================================================
  const cockpitBrow = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.95, 3.6), fuselageMat);
  cockpitBrow.position.set(0, 1.48, -11.35);
  airframe.add(cockpitBrow);

  // Wraparound angled armored windshield panes (port, center-left, center-right, starboard + side panes)
  const frontPaneGeo = new THREE.BoxGeometry(0.96, 0.78, 0.12);
  const sidePaneGeo = new THREE.BoxGeometry(0.12, 0.74, 1.42);
  for (const sx of [-1, 1]) {
    const innerPane = new THREE.Mesh(frontPaneGeo, cockpitGlassMat);
    innerPane.position.set(sx * 0.52, 1.18, -13.52);
    innerPane.rotation.set(-0.42, sx * -0.24, 0);
    airframe.add(innerPane);

    const outerPane = new THREE.Mesh(frontPaneGeo, cockpitGlassMat);
    outerPane.position.set(sx * 1.32, 1.12, -13.12);
    outerPane.rotation.set(-0.36, sx * -0.68, 0);
    airframe.add(outerPane);

    const sidePane = new THREE.Mesh(sidePaneGeo, cockpitGlassMat);
    sidePane.position.set(sx * 1.78, 1.08, -11.95);
    sidePane.rotation.z = sx * 0.14;
    airframe.add(sidePane);

    // Metallic windshield mullions
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.86, 0.18), darkAlloyMat);
    mullion.position.set(sx * 0.96, 1.18, -13.36);
    mullion.rotation.set(-0.4, sx * -0.44, 0);
    airframe.add(mullion);
  }
  const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.86, 0.18), darkAlloyMat);
  centerMullion.position.set(0, 1.2, -13.62);
  centerMullion.rotation.x = -0.42;
  airframe.add(centerMullion);

  // Port & Starboard Circular Pressurized Cabin Windows + Crew Doors
  const portholeFrameGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12);
  portholeFrameGeo.rotateZ(Math.PI / 2);
  const portholeGlassGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.15, 10);
  portholeGlassGeo.rotateZ(Math.PI / 2);
  const windowZs = [-9.6, -7.8, -6.0, -4.2, 1.6, 3.4, 5.2, 7.0];
  for (const sx of [-1, 1]) {
    for (const wz of windowZs) {
      const frame = new THREE.Mesh(portholeFrameGeo, darkAlloyMat);
      frame.position.set(sx * 2.44, 0.42, wz);
      airframe.add(frame);
      const glass = new THREE.Mesh(portholeGlassGeo, cabinWindowMat);
      glass.position.set(sx * 2.47, 0.42, wz);
      airframe.add(glass);
    }

    // Forward Crew Door & Paratrooper Side Jump Door Frame
    const crewDoor = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.95, 1.12), darkAlloyMat);
    crewDoor.position.set(sx * 2.46, -0.35, -10.55);
    airframe.add(crewDoor);

    const paraDoor = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.85, 1.05), darkAlloyMat);
    paraDoor.position.set(sx * 2.42, -0.18, 8.2);
    airframe.add(paraDoor);

    // Tactical squadron yellow-gold fuselage stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 19.6), accentGoldMat);
    stripe.position.set(sx * 2.48, -0.05, -1.2);
    airframe.add(stripe);
  }

  // =========================================================================
  // 3. MAIN LANDING-GEAR SPONSONS (Iconic C-130 / C-17 Side Wheel-Well Pods)
  // =========================================================================
  const sponsonBodyGeo = new THREE.CylinderGeometry(0.82, 0.78, 8.8, 12);
  sponsonBodyGeo.rotateX(Math.PI / 2);
  const sponsonCapGeo = new THREE.SphereGeometry(0.8, 10, 8);
  for (const sx of [-1, 1]) {
    const pod = new THREE.Mesh(sponsonBodyGeo, fuselageMat);
    pod.position.set(sx * 2.28, -1.52, -0.6);
    pod.scale.set(0.88, 1.04, 1);
    airframe.add(pod);

    const frontCap = new THREE.Mesh(sponsonCapGeo, fuselageMat);
    frontCap.position.set(sx * 2.28, -1.52, -5.0);
    frontCap.scale.set(0.88, 1.02, 2.2);
    airframe.add(frontCap);

    const rearCap = new THREE.Mesh(sponsonCapGeo, fuselageMat);
    rearCap.position.set(sx * 2.28, -1.52, 3.8);
    rearCap.scale.set(0.88, 1.02, 2.3);
    airframe.add(rearCap);

    // Dark recessed wheel-well bay doors & cooling vent
    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 4.6), darkAlloyMat);
    bayDoor.position.set(sx * 2.94, -1.62, -0.5);
    airframe.add(bayDoor);

    // Forward landing lights mounted in sponsons
    const lLight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), landingLightMat);
    lLight.position.set(sx * 2.28, -1.54, -6.62);
    airframe.add(lLight);
  }

  // =========================================================================
  // 4. OPEN REAR PARATROOPER CARGO RAMP & ILLUMINATED JUMP BAY
  // =========================================================================
  const bayInterior = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.1, 4.4), cargoBayInteriorMat);
  bayInterior.position.set(0, -0.35, 9.6);
  airframe.add(bayInterior);

  // Lowered hydraulic rear cargo ramp (angled slightly down for paratrooper jump!)
  const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.24, 4.6), darkAlloyMat);
  rampDeck.position.set(0, -1.42, 12.65);
  rampDeck.rotation.x = -0.22;
  airframe.add(rampDeck);

  // Non-slip yellow safety rails & twin hydraulic ramp actuator struts
  const rampRailGeo = new THREE.BoxGeometry(0.12, 0.12, 4.5);
  const strutGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6);
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(rampRailGeo, accentGoldMat);
    rail.position.set(sx * 1.18, -1.26, 12.65);
    rail.rotation.x = -0.22;
    airframe.add(rail);

    const strut = new THREE.Mesh(strutGeo, titaniumMat);
    strut.position.set(sx * 1.24, -0.45, 11.75);
    strut.rotation.x = 0.42;
    airframe.add(strut);
  }

  // Glowing green "JUMP / SALTAR" light inside rear cargo ramp roof!
  const jumpLight = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.16, 0.28), jumpLightGreenMat);
  jumpLight.position.set(0, 0.62, 11.65);
  airframe.add(jumpLight);

  // =========================================================================
  // 5. HIGH-MOUNTED SWEPT AIRFOIL MAIN WINGS (38.4m Wingspan!) + WINGLETS + FLAPS
  // =========================================================================
  // Dorsal wing-root aerodynamic fairing box
  const wingBox = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.38, 7.6), fuselageMat);
  wingBox.position.set(0, 2.02, -1.8);
  airframe.add(wingBox);
  const wingBoxFront = new THREE.Mesh(new THREE.ConeGeometry(2.35, 3.8, 4), fuselageMat);
  wingBoxFront.rotation.set(-Math.PI / 2, Math.PI / 4, 0);
  wingBoxFront.scale.set(1.25, 1, 0.42);
  wingBoxFront.position.set(0, 2.0, -7.2);
  airframe.add(wingBoxFront);

  const flipGeometryWinding = (geo: THREE.BufferGeometry): void => {
    const idx = geo.getIndex();
    if (idx) {
      const arr = idx.array;
      for (let i = 0; i < arr.length; i += 3) {
        const tmp = arr[i + 1];
        arr[i + 1] = arr[i + 2];
        arr[i + 2] = tmp;
      }
      idx.needsUpdate = true;
    } else {
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i += 3) {
        const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
        pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
        pos.setXYZ(i + 2, x1, y1, z1);
        if (uv) {
          const u1 = uv.getX(i + 1), v1 = uv.getY(i + 1);
          uv.setXY(i + 1, uv.getX(i + 2), uv.getY(i + 2));
          uv.setXY(i + 2, u1, v1);
        }
      }
      pos.needsUpdate = true;
      if (uv) uv.needsUpdate = true;
    }
  };

  // Sculpted tapered swept wing shape (port & starboard mirrored)
  const buildHalfWing = (side: -1 | 1): THREE.Group => {
    const wg = new THREE.Group();

    const wShape = new THREE.Shape();
    wShape.moveTo(0, -3.55);          // Wing root leading edge
    wShape.lineTo(17.2, 0.35);        // Wingtip leading edge (swept back)
    wShape.lineTo(17.2, 2.45);        // Wingtip trailing edge
    wShape.lineTo(9.4, 2.85);         // Mid-wing trailing edge
    wShape.lineTo(0, 3.45);           // Wing root trailing edge
    wShape.closePath();

    const wGeo = new THREE.ExtrudeGeometry(wShape, {
      depth: 0.46,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.12,
      bevelSegments: 2,
    });
    wGeo.rotateX(Math.PI / 2);

    // Taper wing thickness gracefully from root to tip (authentic airfoil taper!)
    const wp = wGeo.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const vx = wp.getX(i);
      const vy = wp.getY(i);
      const vz = wp.getZ(i);
      const spanFrac = Math.max(0, Math.min(1, vx / 17.4));
      const thickScale = 1.0 - spanFrac * 0.64;
      wp.setXYZ(i, vx * side, vy * thickScale, vz);
    }
    if (side < 0) flipGeometryWinding(wGeo);
    wGeo.computeVertexNormals();

    const wingMesh = new THREE.Mesh(wGeo, wingMat);
    wg.add(wingMesh);

    // Polished metallic leading-edge anti-ice strip
    const leStrip = new THREE.Mesh(new THREE.BoxGeometry(16.9, 0.24, 0.34), titaniumMat);
    leStrip.position.set(side * 8.6, -0.18, -1.62);
    leStrip.rotation.y = side * -0.222;
    wg.add(leStrip);

    // Trailing-edge dark segmented flaps & outer ailerons
    const innerFlap = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.16, 0.85), darkAlloyMat);
    innerFlap.position.set(side * 5.2, -0.32, 3.12);
    innerFlap.rotation.set(0.08, side * 0.06, 0);
    wg.add(innerFlap);

    const outerAileron = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.13, 0.72), darkAlloyMat);
    outerAileron.position.set(side * 13.0, -0.26, 2.66);
    outerAileron.rotation.y = side * 0.05;
    wg.add(outerAileron);

    // 3 Underwing aerodynamic flap-track canoe fairings per wing
    const canoeGeo = new THREE.CylinderGeometry(0.14, 0.18, 2.35, 7);
    canoeGeo.rotateX(Math.PI / 2);
    for (const cx of [3.8, 8.1, 12.2]) {
      const canoe = new THREE.Mesh(canoeGeo, darkAlloyMat);
      canoe.position.set(side * cx, -0.58, 2.35 - (cx - 3.8) * 0.04);
      wg.add(canoe);
    }

    // Tactical wing upper roundel stripe
    const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 2.1), accentGoldMat);
    wingStripe.position.set(side * 12.8, 0.08, 1.15);
    wg.add(wingStripe);

    // Upturned aerodynamic winglet (C-17 / modern C-130J style!)
    const wlShape = new THREE.Shape();
    wlShape.moveTo(0, 0);
    wlShape.lineTo(1.85, 0);
    wlShape.lineTo(1.25, 2.45);
    wlShape.lineTo(0.45, 2.45);
    wlShape.closePath();
    const wlGeo = new THREE.ExtrudeGeometry(wlShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 1,
    });
    wlGeo.translate(0, 0, -0.06);
    wlGeo.rotateY(Math.PI / 2);
    const winglet = new THREE.Mesh(wlGeo, accentGoldMat);
    winglet.position.set(side * 17.15, -0.15, 2.35);
    winglet.rotation.z = side * -0.26;
    wg.add(winglet);

    // Wingtip Aviation Navigation Light (Port = Red, Starboard = Green) + Wingtip Condensation Contrail
    const navLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 6),
      side < 0 ? navRedMat : navGreenMat,
    );
    navLight.position.set(side * 17.32, 0.02, 0.72);
    wg.add(navLight);

    const contrailGeo = new THREE.CylinderGeometry(0.06, 0.34, 24.0, 6, 1, true);
    contrailGeo.rotateX(Math.PI / 2);
    const contrail = new THREE.Mesh(contrailGeo, contrailMat);
    contrail.position.set(side * 17.55, 1.95, 14.2);
    wg.add(contrail);

    // Underwing External Auxiliary Fuel Drop Tank on Pylon (between inboard/outboard engines or outboard)
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, 1.95), darkAlloyMat);
    pylon.position.set(side * 13.6, -0.82, 0.55);
    wg.add(pylon);
    const tankBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 4.1, 10), wingMat);
    tankBody.rotation.x = Math.PI / 2;
    tankBody.position.set(side * 13.6, -1.42, 0.55);
    wg.add(tankBody);
    const tankNose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.25, 10), accentGoldMat);
    tankNose.rotation.x = -Math.PI / 2;
    tankNose.position.set(side * 13.6, -1.42, -2.12);
    wg.add(tankNose);
    const tankTail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.25, 10), darkAlloyMat);
    tankTail.rotation.x = Math.PI / 2;
    tankTail.position.set(side * 13.6, -1.42, 3.22);
    wg.add(tankTail);

    wg.position.set(side * 1.95, 2.32, -1.9);
    wg.rotation.z = side * -0.025; // authentic slight high-wing military anhedral stability
    return wg;
  };

  airframe.add(buildHalfWing(-1));
  airframe.add(buildHalfWing(1));

  // =========================================================================
  // 6. FOUR HEAVY UNDERWING TURBOPROP ENGINE NACELLES + 6-BLADE PROPELLERS
  // =========================================================================
  const nacMainGeo = new THREE.CylinderGeometry(0.74, 0.66, 4.8, 12);
  nacMainGeo.rotateX(Math.PI / 2);
  const nacIntakeRingGeo = new THREE.TorusGeometry(0.68, 0.09, 8, 16);
  const nacScoopGeo = new THREE.BoxGeometry(0.68, 0.42, 1.55);
  const nacExhaustGeo = new THREE.CylinderGeometry(0.32, 0.42, 1.45, 10);
  nacExhaustGeo.rotateX(Math.PI / 2);
  const spinnerGeo = new THREE.ConeGeometry(0.46, 1.15, 10);
  spinnerGeo.rotateX(-Math.PI / 2);
  const bladeMainGeo = new THREE.BoxGeometry(0.24, 2.15, 0.06);
  const bladeTipGeo = new THREE.BoxGeometry(0.22, 0.34, 0.065);
  const propDiscGeo = new THREE.CircleGeometry(2.38, 24);
  const exhaustConeGeo = new THREE.ConeGeometry(0.36, 4.8, 8, 1, true);
  exhaustConeGeo.rotateX(Math.PI / 2);

  const engineMounts: [number, number, number][] = [
    [-6.1, 1.68, -3.45],  // Port Inboard Engine #2
    [-11.2, 1.56, -2.35], // Port Outboard Engine #1
    [6.1, 1.68, -3.45],   // Starboard Inboard Engine #3
    [11.2, 1.56, -2.35],  // Starboard Outboard Engine #4
  ];

  for (let ei = 0; ei < engineMounts.length; ei++) {
    const [ex, ey, ez] = engineMounts[ei];
    const eng = new THREE.Group();
    eng.position.set(ex, ey, ez);

    // Aerodynamic wing-to-nacelle pylon
    const engPylon = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 3.6), darkAlloyMat);
    engPylon.position.set(0, 0.45, 0.65);
    eng.add(engPylon);

    // Engine cowling body
    const cowl = new THREE.Mesh(nacMainGeo, fuselageMat);
    eng.add(cowl);

    // Polished metallic front intake ring
    const ring = new THREE.Mesh(nacIntakeRingGeo, titaniumMat);
    ring.position.set(0, 0, -2.36);
    eng.add(ring);

    // Lower chin turbo-compressor air scoop
    const scoop = new THREE.Mesh(nacScoopGeo, darkAlloyMat);
    scoop.position.set(0, -0.68, -1.55);
    eng.add(scoop);

    // Rear exhaust nozzle & subtle turbine heat-plume
    const exhaust = new THREE.Mesh(nacExhaustGeo, darkAlloyMat);
    exhaust.position.set(0, -0.08, 2.82);
    eng.add(exhaust);

    const plume = new THREE.Mesh(exhaustConeGeo, exhaustPlumeMat);
    plume.position.set(0, -0.08, 5.75);
    eng.add(plume);

    // Spinning 6-Blade Scimitar Propeller Assembly (registered in g.props for continuous high-RPM spin!)
    const propHub = new THREE.Group();
    propHub.position.set(0, 0, -2.65);
    propHub.rotation.z = ei * 0.72;

    const spinner = new THREE.Mesh(spinnerGeo, titaniumMat);
    spinner.position.set(0, 0, -0.52);
    propHub.add(spinner);

    for (let b = 0; b < 6; b++) {
      const bWrap = new THREE.Group();
      bWrap.rotation.z = (b / 6) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeMainGeo, propBladeMat);
      blade.position.set(0, 1.18, 0);
      blade.rotation.y = 0.28; // realistic aerodynamic blade pitch angle!
      bWrap.add(blade);
      const tip = new THREE.Mesh(bladeTipGeo, propTipYellowMat);
      tip.position.set(0, 2.16, 0);
      tip.rotation.y = 0.28;
      bWrap.add(tip);
      propHub.add(bWrap);
    }

    // Translucent radial motion-blur prop disc (makes high-RPM propellers look photorealistic from afar!)
    const blurDisc = new THREE.Mesh(propDiscGeo, propBlurMat);
    blurDisc.position.set(0, 0, -0.04);
    propHub.add(blurDisc);

    eng.add(propHub);
    g.props.push(propHub);
    airframe.add(eng);
  }

  // =========================================================================
  // 7. COMPLETE REAL EMPENNAGE (TOWERING VERTICAL FIN + RUDDER + HORIZONTAL TAILPLANES)
  // =========================================================================
  const vTailShape = new THREE.Shape();
  vTailShape.moveTo(0, 0);        // Dorsal leading-edge fillet root
  vTailShape.lineTo(3.2, 1.15);   // Dorsal fin curve
  vTailShape.lineTo(6.9, 8.6);    // Swept vertical fin top leading edge
  vTailShape.lineTo(9.35, 8.6);   // Vertical fin top trailing edge
  vTailShape.lineTo(9.85, 0.2);   // Rudder base
  vTailShape.closePath();

  const vTailGeo = new THREE.ExtrudeGeometry(vTailShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  vTailGeo.translate(0, 0, -0.21);
  vTailGeo.rotateY(-Math.PI / 2);
  const verticalFin = new THREE.Mesh(vTailGeo, fuselageMat);
  verticalFin.position.set(0, 1.75, 6.75);
  airframe.add(verticalFin);

  // Articulated Rudder Trim & High-Visibility Squadron Tail Flash
  const rudderTrim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 7.2, 0.72), darkAlloyMat);
  rudderTrim.position.set(0, 6.1, 16.25);
  rudderTrim.rotation.x = -0.05;
  airframe.add(rudderTrim);

  const tailStripeGold = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.78, 2.55), accentGoldMat);
  tailStripeGold.position.set(0, 8.6, 14.9);
  airframe.add(tailStripeGold);
  const tailStripeWhite = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 2.48), accentWhiteMat);
  tailStripeWhite.position.set(0, 9.16, 14.95);
  airframe.add(tailStripeWhite);

  // High-mounted Tail Anti-Collision Strobe Beacon & Rear White Nav Light
  const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), navRedMat);
  tailBeacon.position.set(0, 10.55, 14.7);
  airframe.add(tailBeacon);
  const tailWhiteNav = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), navWhiteMat);
  tailWhiteNav.position.set(0, 1.65, 16.75);
  airframe.add(tailWhiteNav);

  // Swept Horizontal Tailplanes (Port & Starboard Elevators — 14.2m Tail Span)
  for (const sx of [-1, 1]) {
    const hShape = new THREE.Shape();
    hShape.moveTo(0, -1.6);
    hShape.lineTo(6.8, 0.45);
    hShape.lineTo(6.8, 1.65);
    hShape.lineTo(0, 1.95);
    hShape.closePath();

    const hGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 1,
    });
    hGeo.rotateX(Math.PI / 2);
    const hp = hGeo.attributes.position;
    for (let i = 0; i < hp.count; i++) {
      hp.setX(i, hp.getX(i) * sx);
    }
    if (sx < 0) flipGeometryWinding(hGeo);
    hGeo.computeVertexNormals();
    const hStab = new THREE.Mesh(hGeo, wingMat);
    hStab.position.set(sx * 0.55, 2.42, 13.75);
    hStab.rotation.z = sx * 0.05;
    airframe.add(hStab);

    const elev = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 0.54), darkAlloyMat);
    elev.position.set(sx * 3.85, 2.44, 15.55);
    elev.rotation.y = sx * 0.05;
    airframe.add(elev);
  }

  // =========================================================================
  // 8. DORSAL AVIONICS SUITE (SATCOM Radome, Blade Antennas & Beacons)
  // =========================================================================
  const satcomDome = new THREE.Mesh(new THREE.SphereGeometry(0.66, 12, 8), accentWhiteMat);
  satcomDome.scale.set(0.95, 0.52, 1.95);
  satcomDome.position.set(0, 2.74, -7.8);
  airframe.add(satcomDome);

  const bladeAntGeo = new THREE.BoxGeometry(0.08, 0.85, 0.45);
  for (const az of [-9.4, 3.6, 5.8]) {
    const ant = new THREE.Mesh(bladeAntGeo, darkAlloyMat);
    ant.position.set(0, 2.86, az);
    ant.rotation.x = -0.35;
    airframe.add(ant);
  }

  const dorsalBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), navRedMat);
  dorsalBeacon.position.set(0, 2.9, -4.6);
  airframe.add(dorsalBeacon);

  const bellyBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), navRedMat);
  bellyBeacon.position.set(0, -2.18, -2.5);
  airframe.add(bellyBeacon);

  // Keep shadow casting disabled on high-altitude aircraft for silky 60 FPS on mobile/iOS/PC
  airframe.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });

  g.add(airframe);
  return g;
}
