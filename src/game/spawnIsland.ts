import * as THREE from 'three';
import { getFortniteTexture } from './fortniteTextures';

export interface SpawnIslandJumpPad {
  x: number;
  z: number;
  radius: number;
  launchVy: number;
}

export interface SpawnIslandHandle {
  root: THREE.Group;
  radius: number;
  jumpPads: SpawnIslandJumpPad[];
  surfaceHeight: (x: number, z: number) => number;
  clampInside: (pos: { x: number; z: number }) => void;
  update: (dt: number, elapsed: number, secondsLeft: number, playersReady: number, totalPlayers: number) => void;
  dispose: () => void;
}

export interface SpawnIslandOptions {
  mapName: string;
  modeLabel: string;
  maxAnisotropy: number;
  totalPlayers: number;
  totalSeconds: number;
}

/**
 * Draws the giant 1024x512 Stadium LED Jumbotron Scoreboard texture featuring:
 * - Official Mini Hero Pro crest & metallic title
 * - Prominent "EM DESENVOLVIMENTO POR EDON" developer banner
 * - Live player count, map/mode, and 30-second boarding countdown
 */
function drawEdonScoreboard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  secondsLeft: number,
  playersReady: number,
  totalPlayers: number,
  mapName: string,
  modeLabel: string,
): void {
  const sec = Math.max(0, Math.ceil(secondsLeft));
  const urgent = sec <= 5;

  // Deep obsidian stadium LED backdrop with subtle radial spotlight glow
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#071124');
  bg.addColorStop(0.45, '#0b1830');
  bg.addColorStop(1, '#050b16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Warm golden top halo behind the logo
  const halo = ctx.createRadialGradient(w * 0.5, 92, 16, w * 0.5, 110, 360);
  halo.addColorStop(0, urgent ? 'rgba(239, 68, 68, 0.32)' : 'rgba(251, 191, 36, 0.28)');
  halo.addColorStop(0.6, 'rgba(56, 189, 248, 0.08)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // Subtle LED scanline texture
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 2);
  }

  // Outer gold metallic stadium frame
  ctx.strokeStyle = urgent ? '#f87171' : '#f59e0b';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  // Corner tactical accent brackets
  const corners: [number, number, number, number][] = [
    [22, 22, 1, 1],
    [w - 22, 22, -1, 1],
    [22, h - 22, 1, -1],
    [w - 22, h - 22, -1, -1],
  ];
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 5;
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * 34);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * 34, cy);
    ctx.stroke();
  }

  // ===== TOP: OFFICIAL MINI HERO PRO CREST LOGO =====
  const logoCx = w * 0.5;
  const shieldY = 74;

  // Stylized Golden Winged Emblem behind title
  ctx.save();
  ctx.translate(logoCx, shieldY);

  // Wings
  const wingGrad = ctx.createLinearGradient(-190, 0, 190, 0);
  wingGrad.addColorStop(0, 'rgba(251, 191, 36, 0.12)');
  wingGrad.addColorStop(0.35, '#f59e0b');
  wingGrad.addColorStop(0.5, '#fef08a');
  wingGrad.addColorStop(0.65, '#f59e0b');
  wingGrad.addColorStop(1, 'rgba(251, 191, 36, 0.12)');
  ctx.fillStyle = wingGrad;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * 38, -8);
    ctx.lineTo(dir * 188, -22);
    ctx.lineTo(dir * 162, -6);
    ctx.lineTo(dir * 134, 4);
    ctx.lineTo(dir * 38, 12);
    ctx.closePath();
    ctx.fill();
  }

  // Center tactical shield
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(30, -20);
  ctx.lineTo(24, 14);
  ctx.lineTo(0, 32);
  ctx.lineTo(-24, 14);
  ctx.lineTo(-30, -20);
  ctx.closePath();
  const shieldGrad = ctx.createLinearGradient(0, -34, 0, 32);
  shieldGrad.addColorStop(0, '#fde047');
  shieldGrad.addColorStop(0.5, '#f59e0b');
  shieldGrad.addColorStop(1, '#b45309');
  ctx.fillStyle = shieldGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  // Inner star / crosshair glyph inside shield
  ctx.fillStyle = '#09111f';
  ctx.font = '900 26px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M', 0, 1);
  ctx.restore();

  // Main Title: MINI HERO PRO
  const titleGrad = ctx.createLinearGradient(0, 114, 0, 178);
  titleGrad.addColorStop(0, '#ffffff');
  titleGrad.addColorStop(0.52, '#fef08a');
  titleGrad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = titleGrad;
  ctx.font = '900 62px "Chakra Petch", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(245, 158, 11, 0.55)';
  ctx.shadowBlur = 18;
  ctx.fillText('MINI HERO PRO', logoCx, 146);
  ctx.shadowBlur = 0;

  // ===== DEVELOPER CREDIT BAR: EM DESENVOLVIMENTO POR EDON =====
  const barW = 680;
  const barH = 54;
  const barX = (w - barW) * 0.5;
  const barY = 190;

  const devBg = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  devBg.addColorStop(0, 'rgba(245, 158, 11, 0.08)');
  devBg.addColorStop(0.18, 'rgba(245, 158, 11, 0.28)');
  devBg.addColorStop(0.5, 'rgba(251, 191, 36, 0.36)');
  devBg.addColorStop(0.82, 'rgba(245, 158, 11, 0.28)');
  devBg.addColorStop(1, 'rgba(245, 158, 11, 0.08)');
  ctx.fillStyle = devBg;
  ctx.fillRect(barX, barY, barW, barH);

  ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
  ctx.lineWidth = 2;
  ctx.strokeRect(barX, barY, barW, barH);

  ctx.fillStyle = '#fef9c3';
  ctx.font = '800 30px "Chakra Petch", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EM DESENVOLVIMENTO POR EDON', logoCx, barY + barH * 0.5 + 1);

  // ===== LIVE SCOREBOARD PANELS (3 COLUMNS) =====
  const rowY = 272;
  const boxH = 154;
  const colW = 286;
  const gap = 22;
  const startX = (w - (colW * 3 + gap * 2)) * 0.5;

  const drawPanel = (x: number, title: string, value: string, sub: string, valColor: string, accentBorder: string) => {
    ctx.fillStyle = 'rgba(6, 13, 26, 0.90)';
    ctx.fillRect(x, rowY, colW, boxH);
    ctx.strokeStyle = accentBorder;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, rowY, colW, boxH);

    // Subtle top glow line
    ctx.fillStyle = accentBorder;
    ctx.fillRect(x, rowY, colW, 5);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, x + colW * 0.5, rowY + 32);

    ctx.fillStyle = valColor;
    ctx.font = '900 56px "JetBrains Mono", monospace';
    ctx.fillText(value, x + colW * 0.5, rowY + 86);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sub, x + colW * 0.5, rowY + 132);
  };

  // Column 1: Players in lobby
  drawPanel(
    startX,
    'JOGADORES NA ILHA',
    `${playersReady}/${totalPlayers}`,
    'TODOS OS OPERADORES PRONTOS',
    '#38bdf8',
    'rgba(56, 189, 248, 0.72)',
  );

  // Column 2: 30s Countdown Timer
  const timerStr = `00:${String(sec).padStart(2, '0')}`;
  drawPanel(
    startX + colW + gap,
    'EMBARQUE NO AVIÃO',
    timerStr,
    sec <= 0 ? 'DECOLANDO AGORA!' : urgent ? 'PREPARE-SE PARA EMBARCAR!' : 'LOBBY DE AQUECIMENTO',
    urgent ? '#fb7185' : '#fde047',
    urgent ? 'rgba(244, 63, 94, 0.92)' : 'rgba(251, 191, 36, 0.85)',
  );

  // Column 3: Map & Mode
  drawPanel(
    startX + (colW + gap) * 2,
    'DESTINO DA PARTIDA',
    mapName.toUpperCase().slice(0, 12),
    `MODO ${modeLabel.toUpperCase()} · BATTLE ROYALE`,
    '#34d399',
    'rgba(52, 211, 153, 0.72)',
  );

  // Bottom ticker strip
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(42, h - 62, w - 84, 30);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'MINI HERO PRO  ·  CRIADO & DESENVOLVIDO POR EDON  ·  LOOT NAS CASAS & LAJES  ·  BOA SORTE!',
    logoCx,
    h - 47,
  );
}

/**
 * Draws side wing vertical banners ("MINI HERO PRO · EDON")
 */
function createSideBannerTexture(maxAnisotropy: number, sideLabel: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#09152a');
    bg.addColorStop(0.5, '#132445');
    bg.addColorStop(1, '#070e1c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 512);

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 236, 492);

    // Golden chevron stripes
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    for (let y = 36; y < 480; y += 64) {
      ctx.beginPath();
      ctx.moveTo(20, y + 26);
      ctx.lineTo(128, y);
      ctx.lineTo(236, y + 26);
      ctx.lineTo(236, y + 40);
      ctx.lineTo(128, y + 14);
      ctx.lineTo(20, y + 40);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#fde047';
    ctx.font = '900 34px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MINI', 128, 130);
    ctx.fillText('HERO', 128, 174);
    ctx.fillText('PRO', 128, 218);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(46, 248, 164, 3);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('BY', 128, 294);

    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 44px "Chakra Petch", sans-serif';
    ctx.fillText('EDON', 128, 352);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sideLabel, 128, 428);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws crisp tiled tactical granite esplanade texture for the Spawn Island floor
 */
function createPlazaFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2b3445';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle granite grain & architectural slate tiles
    for (let gx = 0; gx < 4; gx++) {
      for (let gy = 0; gy < 4; gy++) {
        const shade = (gx + gy) % 2 === 0 ? '#303b4e' : '#283244';
        ctx.fillStyle = shade;
        ctx.fillRect(gx * 128 + 3, gy * 128 + 3, 122, 122);
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 2;
        ctx.strokeRect(gx * 128 + 5, gy * 128 + 5, 118, 118);
      }
    }
    // Fine stone speckles
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = 0; i < 420; i++) {
      const x = ((i * 73) % 512);
      const y = ((i * 137) % 512);
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the ultra-lightweight, high-impact 3D Pre-Match Spawn Island where all 50 players
 * gather for 30 seconds before boarding the tactical airplane.
 */
export function buildSpawnIsland(opts: SpawnIslandOptions): SpawnIslandHandle {
  const root = new THREE.Group();
  root.name = 'PreMatchSpawnIsland';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const ISLAND_RADIUS = 36;
  const PLAZA_Y = 1.0;

  // 1. Expansive Tropical Ocean Horizon Ring
  const oceanGeo = trackGeo(new THREE.CircleGeometry(680, 48));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b5d7a,
      roughness: 0.22,
      metalness: 0.35,
    }),
  );
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = -0.35;
  root.add(ocean);

  // Shoreline turquoise foam halo
  const foamGeo = trackGeo(new THREE.RingGeometry(43, 52, 48));
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  const foamRing = new THREE.Mesh(foamGeo, foamMat);
  foamRing.position.y = -0.22;
  root.add(foamRing);

  // 2. Sculpted Sandy Beach & Grass Rim using exact cached Fortnite sand & grass textures
  const beachSandTex = getFortniteTexture('sand', opts.maxAnisotropy, 10, 10);
  const beachGrassTex = getFortniteTexture('grass', opts.maxAnisotropy, 10, 10);
  const beachGeo = trackGeo(new THREE.CylinderGeometry(41, 48, 1.4, 36));
  const beachMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: beachSandTex,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const beachMesh = new THREE.Mesh(beachGeo, beachMat);
  beachMesh.position.y = 0.0;
  root.add(beachMesh);

  // Lush coastal grass ring framing the esplanade
  const grassRingGeo = trackGeo(new THREE.RingGeometry(36.5, 40.9, 36));
  grassRingGeo.rotateX(-Math.PI / 2);
  const grassRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: beachGrassTex,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const grassRing = new THREE.Mesh(grassRingGeo, grassRingMat);
  grassRing.position.y = 0.72;
  root.add(grassRing);

  // 3. Main Tactical Slate Esplanade Floor (y = 1.0)
  const floorTex = trackTex(createPlazaFloorTexture(opts.maxAnisotropy));
  const plazaGeo = trackGeo(new THREE.CylinderGeometry(37.5, 39.2, 0.85, 32));
  const plazaMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.62,
      metalness: 0.14,
    }),
  );
  const plazaMesh = new THREE.Mesh(plazaGeo, plazaMat);
  plazaMesh.position.y = PLAZA_Y - 0.425;
  root.add(plazaMesh);

  // Golden Esplanade Perimeter Ring + Center Tactical Crest Ring (offset +0.02 to prevent Z-fighting)
  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.42,
      roughness: 0.28,
      metalness: 0.78,
    }),
  );
  const cyanGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.24,
      metalness: 0.65,
    }),
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.72,
    }),
  );
  const lightSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.34,
      metalness: 0.78,
    }),
  );
  const warmLampMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
    }),
  );

  const outerRingGeo = trackGeo(new THREE.RingGeometry(34.6, 35.4, 48));
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRing = new THREE.Mesh(outerRingGeo, goldTrimMat);
  outerRing.position.y = PLAZA_Y + 0.025;
  root.add(outerRing);

  const centerRingGeo = trackGeo(new THREE.RingGeometry(6.8, 7.35, 36));
  centerRingGeo.rotateX(-Math.PI / 2);
  const centerRing = new THREE.Mesh(centerRingGeo, cyanGlowMat);
  centerRing.position.set(0, PLAZA_Y + 0.025, 2);
  root.add(centerRing);

  const innerGoldRingGeo = trackGeo(new THREE.RingGeometry(4.2, 4.55, 32));
  innerGoldRingGeo.rotateX(-Math.PI / 2);
  const innerGoldRing = new THREE.Mesh(innerGoldRingGeo, goldTrimMat);
  innerGoldRing.position.set(0, PLAZA_Y + 0.03, 2);
  root.add(innerGoldRing);

  // 4. Elevated North Ceremonial Stage + Wide Stairs (z = -25..-14, x = -15..15)
  const stageGroup = new THREE.Group();
  const stageDeckGeo = trackGeo(new THREE.BoxGeometry(30, 1.1, 11));
  const stageDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x162033,
      roughness: 0.48,
      metalness: 0.36,
    }),
  );
  const stageDeck = new THREE.Mesh(stageDeckGeo, stageDeckMat);
  stageDeck.position.set(0, PLAZA_Y + 0.55, -20.5);
  stageGroup.add(stageDeck);

  // Golden glowing front edge strip on stage
  const stageTrimGeo = trackGeo(new THREE.BoxGeometry(30.2, 0.16, 0.25));
  const stageTrim = new THREE.Mesh(stageTrimGeo, goldTrimMat);
  stageTrim.position.set(0, PLAZA_Y + 1.06, -15.0);
  stageGroup.add(stageTrim);

  // 4 wide stairs climbing smoothly from z = -12.6 to -15.0
  const stairGeo = trackGeo(new THREE.BoxGeometry(16, 0.26, 0.72));
  for (let s = 0; s < 4; s++) {
    const step = new THREE.Mesh(stairGeo, stageDeckMat);
    step.position.set(0, PLAZA_Y + 0.13 + s * 0.26, -12.9 - s * 0.62);
    stageGroup.add(step);
  }
  root.add(stageGroup);

  // 5. GIANT STADIUM LED SCOREBOARD / PLACAR ("MINI HERO PRO · EM DESENVOLVIMENTO POR EDON")
  const boardGroup = new THREE.Group();
  boardGroup.position.set(0, PLAZA_Y + 1.1, -24.2);

  // Dual heavy steel gantry towers + cross bracing
  const towerGeo = trackGeo(new THREE.BoxGeometry(1.4, 14.5, 1.6));
  const leftTower = new THREE.Mesh(towerGeo, darkSteelMat);
  leftTower.position.set(-11.4, 7.25, 0);
  boardGroup.add(leftTower);

  const rightTower = new THREE.Mesh(towerGeo, darkSteelMat);
  rightTower.position.set(11.4, 7.25, 0);
  boardGroup.add(rightTower);

  const topTrussGeo = trackGeo(new THREE.BoxGeometry(25.6, 0.9, 1.9));
  const topTruss = new THREE.Mesh(topTrussGeo, lightSteelMat);
  topTruss.position.set(0, 14.2, 0);
  boardGroup.add(topTruss);

  const lowerBeamGeo = trackGeo(new THREE.BoxGeometry(24.0, 0.75, 1.4));
  const lowerBeam = new THREE.Mesh(lowerBeamGeo, lightSteelMat);
  lowerBeam.position.set(0, 2.75, 0);
  boardGroup.add(lowerBeam);

  // Stadium floodlight pods across the top truss
  const lampGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.42, 0.5));
  for (let i = -2; i <= 2; i++) {
    const lamp = new THREE.Mesh(lampGeo, warmLampMat);
    lamp.position.set(i * 4.6, 14.8, 0.9);
    boardGroup.add(lamp);
  }

  // Main Widescreen LED Frame & Screen
  const bezelGeo = trackGeo(new THREE.BoxGeometry(22.6, 11.2, 0.85));
  const bezel = new THREE.Mesh(bezelGeo, darkSteelMat);
  bezel.position.set(0, 8.5, 0.15);
  boardGroup.add(bezel);

  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1024;
  boardCanvas.height = 512;
  const boardCtx = boardCanvas.getContext('2d');
  if (boardCtx) {
    drawEdonScoreboard(
      boardCtx,
      1024,
      512,
      opts.totalSeconds,
      opts.totalPlayers,
      opts.totalPlayers,
      opts.mapName,
      opts.modeLabel,
    );
  }
  const boardTex = trackTex(new THREE.CanvasTexture(boardCanvas));
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = Math.min(8, opts.maxAnisotropy);
  boardTex.needsUpdate = true;

  const screenGeo = trackGeo(new THREE.PlaneGeometry(21.6, 10.4));
  const screenMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: boardTex,
    }),
  );
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, 8.5, 0.62);
  boardGroup.add(screenMesh);

  // Side vertical glowing EDON wing banners
  const leftBannerTex = trackTex(createSideBannerTexture(opts.maxAnisotropy, 'RANK & CLÁSSICO'));
  const rightBannerTex = trackTex(createSideBannerTexture(opts.maxAnisotropy, '8K ULTRA 3D'));
  const bannerGeo = trackGeo(new THREE.PlaneGeometry(3.8, 7.6));

  const leftBannerMat = trackMat(new THREE.MeshBasicMaterial({ map: leftBannerTex, side: THREE.DoubleSide }));
  const leftBanner = new THREE.Mesh(bannerGeo, leftBannerMat);
  leftBanner.position.set(-14.6, 7.2, 1.4);
  leftBanner.rotation.y = 0.28;
  boardGroup.add(leftBanner);

  const rightBannerMat = trackMat(new THREE.MeshBasicMaterial({ map: rightBannerTex, side: THREE.DoubleSide }));
  const rightBanner = new THREE.Mesh(bannerGeo, rightBannerMat);
  rightBanner.position.set(14.6, 7.2, 1.4);
  rightBanner.rotation.y = -0.28;
  boardGroup.add(rightBanner);

  root.add(boardGroup);

  // 6. East Side Helipad + Parked Composite Multi-Part Tactical Helicopter (with animated spinning rotors!)
  const heliPadGroup = new THREE.Group();
  heliPadGroup.position.set(22, PLAZA_Y + 0.04, -4);

  const padCircleGeo = trackGeo(new THREE.CylinderGeometry(7.2, 7.6, 0.14, 28));
  const padMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.2 }));
  const padCircle = new THREE.Mesh(padCircleGeo, padMat);
  heliPadGroup.add(padCircle);

  const padRingGeo = trackGeo(new THREE.RingGeometry(6.1, 6.7, 28));
  padRingGeo.rotateX(-Math.PI / 2);
  const padRing = new THREE.Mesh(padRingGeo, goldTrimMat);
  padRing.position.y = 0.09;
  heliPadGroup.add(padRing);

  // Composite Tactical Transport Helicopter (hull + cockpit canopy + tail boom + skids + spinning main/tail rotors)
  const heliGroup = new THREE.Group();
  heliGroup.position.set(0, 0.95, 0);
  heliGroup.rotation.y = -0.62;

  const heliHullMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.36, metalness: 0.62 }));
  const heliGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, metalness: 0.85, emissive: 0x0c4a6e, emissiveIntensity: 0.35 }),
  );
  const heliBodyGeo = trackGeo(new THREE.BoxGeometry(2.6, 1.85, 5.8));
  const heliBody = new THREE.Mesh(heliBodyGeo, heliHullMat);
  heliBody.position.y = 0.75;
  heliGroup.add(heliBody);

  const heliNoseGeo = trackGeo(new THREE.BoxGeometry(2.3, 1.35, 1.9));
  const heliNose = new THREE.Mesh(heliNoseGeo, heliGlassMat);
  heliNose.position.set(0, 0.7, 3.35);
  heliNose.rotation.x = 0.24;
  heliGroup.add(heliNose);

  const heliTailGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.65, 5.4));
  const heliTail = new THREE.Mesh(heliTailGeo, heliHullMat);
  heliTail.position.set(0, 1.05, -5.2);
  heliGroup.add(heliTail);

  const heliFinGeo = trackGeo(new THREE.BoxGeometry(0.22, 1.9, 1.1));
  const heliFin = new THREE.Mesh(heliFinGeo, goldTrimMat);
  heliFin.position.set(0, 1.75, -7.6);
  heliGroup.add(heliFin);

  const skidGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 5.4, 8));
  skidGeo.rotateX(Math.PI / 2);
  for (const sx of [-1.25, 1.25]) {
    const skid = new THREE.Mesh(skidGeo, lightSteelMat);
    skid.position.set(sx, -0.58, 0.3);
    heliGroup.add(skid);
  }

  const mainRotorPivot = new THREE.Group();
  mainRotorPivot.position.set(0, 2.05, 0.2);
  const bladeGeo = trackGeo(new THREE.BoxGeometry(10.6, 0.07, 0.34));
  const bladeA = new THREE.Mesh(bladeGeo, darkSteelMat);
  const bladeB = new THREE.Mesh(bladeGeo, darkSteelMat);
  bladeB.rotation.y = Math.PI / 2;
  mainRotorPivot.add(bladeA, bladeB);
  heliGroup.add(mainRotorPivot);

  const tailRotorPivot = new THREE.Group();
  tailRotorPivot.position.set(0.32, 1.85, -7.6);
  const tailBladeGeo = trackGeo(new THREE.BoxGeometry(0.06, 1.65, 0.16));
  const tailBlade = new THREE.Mesh(tailBladeGeo, lightSteelMat);
  tailRotorPivot.add(tailBlade);
  heliGroup.add(tailRotorPivot);

  heliPadGroup.add(heliGroup);
  root.add(heliPadGroup);

  // 7. West Side Tactical Radar Dish & Supply Briefing Deck
  const westDeck = new THREE.Group();
  westDeck.position.set(-22, PLAZA_Y, -4);
  const radarTowerGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.95, 5.2, 8));
  const radarTower = new THREE.Mesh(radarTowerGeo, darkSteelMat);
  radarTower.position.y = 2.6;
  westDeck.add(radarTower);

  const radarPivot = new THREE.Group();
  radarPivot.position.y = 5.4;
  const dishGeo = trackGeo(new THREE.CylinderGeometry(2.1, 0.5, 0.75, 14, 1, true));
  dishGeo.rotateX(Math.PI * 0.35);
  const dishMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.55, side: THREE.DoubleSide }),
  );
  const dish = new THREE.Mesh(dishGeo, dishMat);
  radarPivot.add(dish);
  westDeck.add(radarPivot);

  // Decorative supply crates around the west briefing deck
  const crateGeo = trackGeo(new THREE.BoxGeometry(1.5, 1.1, 1.5));
  const crateMatA = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.32 }));
  const crateMatB = trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.46, metalness: 0.38 }));
  const cratePositions: [number, number, number, boolean][] = [
    [-2.5, 0.55, 2.2, false],
    [-0.9, 0.55, 2.6, true],
    [-1.7, 1.65, 2.4, false],
    [2.4, 0.55, -2.1, true],
  ];
  for (const [cx, cy, cz, alt] of cratePositions) {
    const cr = new THREE.Mesh(crateGeo, alt ? crateMatB : crateMatA);
    cr.position.set(cx, cy, cz);
    cr.rotation.y = alt ? 0.3 : -0.18;
    westDeck.add(cr);
  }
  root.add(westDeck);

  // 8. Two Interactive Jump Pads (Trampolines) on the Plaza Flanks for Pre-Match Fun!
  const jumpPads: SpawnIslandJumpPad[] = [
    { x: -14, z: 12, radius: 2.35, launchVy: 15.5 },
    { x: 14, z: 12, radius: 2.35, launchVy: 15.5 },
  ];
  const padBaseGeo = trackGeo(new THREE.CylinderGeometry(2.2, 2.5, 0.32, 18));
  const padCoreGeo = trackGeo(new THREE.CylinderGeometry(1.55, 1.55, 0.38, 18));
  for (const jp of jumpPads) {
    const base = new THREE.Mesh(padBaseGeo, darkSteelMat);
    base.position.set(jp.x, PLAZA_Y + 0.16, jp.z);
    root.add(base);
    const core = new THREE.Mesh(padCoreGeo, cyanGlowMat);
    core.position.set(jp.x, PLAZA_Y + 0.2, jp.z);
    root.add(core);
  }

  // 9. Perimeter Light Pylons, Coastal Boulders & Instanced Tropical Palm Trees (Ultra-Low Draw Calls!)
  const pylonCount = 12;
  const pylonGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.24, 5.2, 6));
  const pylonBulbGeo = trackGeo(new THREE.SphereGeometry(0.36, 8, 8));
  const pylonInst = new THREE.InstancedMesh(pylonGeo, darkSteelMat, pylonCount);
  const bulbInst = new THREE.InstancedMesh(pylonBulbGeo, warmLampMat, pylonCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < pylonCount; i++) {
    const ang = (i / pylonCount) * Math.PI * 2 + 0.18;
    const px = Math.cos(ang) * 34.8;
    const pz = Math.sin(ang) * 34.8;
    dummy.position.set(px, PLAZA_Y + 2.6, pz);
    dummy.rotation.set(0, -ang, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pylonInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, PLAZA_Y + 5.35, pz);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  }
  pylonInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  root.add(pylonInst, bulbInst);

  // Coastal Volcanic Rocks around beach perimeter (1 draw call)
  const rockCount = 26;
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(2.2, 0));
  const rockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88, metalness: 0.06 }));
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  for (let i = 0; i < rockCount; i++) {
    const ang = (i / rockCount) * Math.PI * 2;
    const dist = 41.5 + (i % 3) * 2.4;
    dummy.position.set(Math.cos(ang) * dist, 0.4 + (i % 2) * 0.6, Math.sin(ang) * dist);
    dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
    const s = 0.8 + (i % 4) * 0.35;
    dummy.scale.set(s * 1.25, s * 0.82, s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  root.add(rockInst);

  // Tropical Palm Trees around island rim (2 draw calls total: trunks + crowns with exact bark & leaves textures)
  const palmCount = 16;
  const palmBarkTex = getFortniteTexture('bark', opts.maxAnisotropy, 1, 3);
  const palmLeavesTex = getFortniteTexture('leaves', opts.maxAnisotropy, 2, 2);
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 7.2, 6));
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: palmBarkTex,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const crownGeo = trackGeo(new THREE.IcosahedronGeometry(2.55, 1));
  crownGeo.scale(1.15, 0.62, 1.15);
  const crownMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: palmLeavesTex,
      roughness: 0.76,
      metalness: 0.02,
    }),
  );
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palmCount);
  for (let i = 0; i < palmCount; i++) {
    const ang = (i / palmCount) * Math.PI * 2 + 0.1;
    // Leave clear view behind scoreboard
    const dist = 38.6 + (i % 2) * 1.8;
    const px = Math.cos(ang) * dist;
    const pz = Math.sin(ang) * dist;
    const leanX = Math.cos(ang) * 0.12;
    const leanZ = Math.sin(ang) * 0.12;
    const scaleH = 0.85 + (i % 3) * 0.18;
    dummy.position.set(px, 0.6 + 3.6 * scaleH, pz);
    dummy.rotation.set(leanZ, ang, -leanX);
    dummy.scale.set(1, scaleH, 1);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px + Math.cos(ang) * 0.4, 0.6 + 7.2 * scaleH, pz + Math.sin(ang) * 0.4);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.set(1.0 + (i % 2) * 0.2, 0.85, 1.0 + (i % 2) * 0.2);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  root.add(trunkInst, crownInst);

  // Fast O(1) analytical ground height for smooth zero-collider walking/jumping
  const surfaceHeight = (x: number, z: number): number => {
    // North Ceremonial Stage Deck (x in [-15, 15], z in [-25.5, -15.0])
    if (x >= -15.2 && x <= 15.2 && z <= -15.0 && z >= -25.8) {
      return PLAZA_Y + 1.1;
    }
    // Smooth wide ceremonial stair ramp (x in [-8.2, 8.2], z in [-15.0, -12.4])
    if (x >= -8.2 && x <= 8.2 && z < -12.4 && z > -15.0) {
      const t = (-12.4 - z) / 2.6;
      return PLAZA_Y + Math.max(0, Math.min(1, t)) * 1.1;
    }
    return PLAZA_Y;
  };

  // Keep player & bots cleanly inside the scenic island plaza (and out of scoreboard back wall)
  const clampInside = (pos: { x: number; z: number }): void => {
    // Keep in front of scoreboard structure
    if (pos.z < -22.2) pos.z = -22.2;
    // Keep outside parked helicopter footprint on east pad
    const hdx = pos.x - 22;
    const hdz = pos.z + 4;
    const hDistSq = hdx * hdx + hdz * hdz;
    if (hDistSq < 18.5 && hDistSq > 0.0001) {
      const hDist = Math.sqrt(hDistSq);
      pos.x = 22 + (hdx / hDist) * 4.35;
      pos.z = -4 + (hdz / hDist) * 4.35;
    }
    // Keep inside island esplanade radius
    const rSq = pos.x * pos.x + pos.z * pos.z;
    const maxR = ISLAND_RADIUS - 1.4;
    if (rSq > maxR * maxR) {
      const r = Math.sqrt(rSq);
      pos.x = (pos.x / r) * maxR;
      pos.z = (pos.z / r) * maxR;
    }
  };

  let lastDrawnSec = -1;
  let lastDrawnPlayers = -1;

  const update = (dt: number, elapsed: number, secondsLeft: number, playersReady: number, totalPlayers: number): void => {
    // Smooth helicopter rotor warm-up & radar rotation
    mainRotorPivot.rotation.y += dt * 11.5;
    tailRotorPivot.rotation.x += dt * 20.0;
    radarPivot.rotation.y += dt * 0.85;
    foamRing.scale.setScalar(1.0 + Math.sin(elapsed * 1.4) * 0.015);

    // Only redraw scoreboard canvas when integer second or player count changes (max 1x/sec — zero frame cost!)
    const secInt = Math.max(0, Math.ceil(secondsLeft));
    if (boardCtx && (secInt !== lastDrawnSec || playersReady !== lastDrawnPlayers)) {
      lastDrawnSec = secInt;
      lastDrawnPlayers = playersReady;
      drawEdonScoreboard(
        boardCtx,
        1024,
        512,
        secInt,
        playersReady,
        totalPlayers,
        opts.mapName,
        opts.modeLabel,
      );
      boardTex.needsUpdate = true;
    }
  };

  const dispose = (): void => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return {
    root,
    radius: ISLAND_RADIUS,
    jumpPads,
    surfaceHeight,
    clampInside,
    update,
    dispose,
  };
}
