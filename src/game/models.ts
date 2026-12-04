import * as THREE from 'three';
import {
  AMMO_TYPES,
  AmmoCaliber,
  BACKPACK_CONFIGS,
  GUN_DIMENSIONS,
  HOLO_SCOPES,
  PARACHUTE_SKINS,
  TACTICAL_LOOT_THEMES,
  WEAPON_DEFAULT_PROFILES,
  WEAPON_SKINS,
  canWeaponUseSilencer,
  isBullpupWeapon,
  isShotgunWeapon,
  isSidearmPistolWeapon,
  isSniperWeapon,
} from './constants';
import { AttachmentTier, BackpackLevel, CharacterLook, HoloScopeType, WeaponSkinFinish } from './types';
import { getCharacterPBRBundle, getWeaponPBRMaps } from './pbrTextures';
import {
  attachGlbHeroController,
  getCachedHeroGlb,
  preloadHeroGlb,
  type GlbHeroController,
} from './glbCharacters';

const _color = new THREE.Color();
const stdMat = (c: number, roughness = 0.85, metalness = 0.05) =>
  new THREE.MeshStandardMaterial({ color: c, roughness, metalness });

let _contactShadowTex: THREE.CanvasTexture | null = null;

function getContactShadowTex(): THREE.CanvasTexture {
  if (_contactShadowTex) return _contactShadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(4, 7, 12, 0.56)');
  grad.addColorStop(0.55, 'rgba(4, 7, 12, 0.24)');
  grad.addColorStop(1, 'rgba(4, 7, 12, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  _contactShadowTex = tex;
  return tex;
}

// Procedural alpha-cutout multi-leaf cluster texture for realistic 3D ghillie foliage cards
let _ghillieLeafTex: THREE.CanvasTexture | null = null;
function getGhillieLeafTex(): THREE.CanvasTexture {
  if (_ghillieLeafTex) return _ghillieLeafTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);
  // Central stem
  g.strokeStyle = '#3c4922';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(64, 120);
  g.lineTo(64, 18);
  g.stroke();

  const leaves: [number, number, number, number, number, string][] = [
    [64, 30, 18, 34, 0, '#9fb86a'],
    [40, 48, 16, 30, -0.65, '#86a255'],
    [88, 50, 16, 30, 0.65, '#9ab566'],
    [34, 78, 17, 32, -0.82, '#769148'],
    [94, 80, 17, 32, 0.82, '#8da85d'],
    [50, 100, 15, 28, -0.48, '#a6bf72'],
    [78, 100, 15, 28, 0.48, '#7e9950'],
    [64, 62, 16, 30, 0.12, '#b0c97c'],
  ];
  for (const [lx, ly, rx, ry, rot, col] of leaves) {
    g.save();
    g.translate(lx, ly);
    g.rotate(rot);
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(220, 240, 175, 0.38)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(0, -ry * 0.72);
    g.lineTo(0, ry * 0.72);
    g.stroke();
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _ghillieLeafTex = tex;
  return tex;
}



let _realisticCanopyGeoCache: THREE.BufferGeometry | null = null;
export function buildRealisticCanopyGeometry(): THREE.BufferGeometry {
  if (_realisticCanopyGeoCache) return _realisticCanopyGeoCache;
  // Realistic 7-cell curved ram-air tactical parafoil canopy with beveled stabilizer end-flaps
  const segX = 14;
  const segZ = 6;
  const geo = new THREE.PlaneGeometry(5.6, 2.75, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / 2.8; // -1..1 across span
    const nz = z / 1.375; // -1..1 chord (front to back)
    // Graceful parabolic ram-air arch across the span
    const archY = (1 - nx * nx * 0.78) * 1.12;
    // Airfoil camber puff along chord (thicker near leading edge, tapers to trailing edge)
    const camberY = Math.cos(nz * Math.PI * 0.5) * 0.34;
    // 7 distinct ram-air inflated fabric cells along the span
    const cellPhase = Math.abs(Math.sin((nx * 3.5) * Math.PI));
    const cellPuff = cellPhase * 0.14 * (1 - Math.abs(nz) * 0.55);
    // Stabilizer end-flaps curl downward slightly on outer wingtips
    const tipDrop = Math.abs(nx) > 0.86 ? (Math.abs(nx) - 0.86) * 2.2 : 0;
    pos.setXYZ(i, x, archY + camberY + cellPuff - tipDrop, z * (1 - nx * nx * 0.14));
  }
  geo.computeVertexNormals();
  _realisticCanopyGeoCache = geo;
  return geo;
}

const _parachuteMatCache: Partial<Record<number, THREE.MeshStandardMaterial>> = {};
export function getParachuteMaterial(skinIndex: number): THREE.MeshStandardMaterial {
  const idx = skinIndex >= 0 && skinIndex < PARACHUTE_SKINS.length ? skinIndex : 0;
  if (_parachuteMatCache[idx]) return _parachuteMatCache[idx]!;
  const def = PARACHUTE_SKINS[idx];
  const hexStr = (h: number) => '#' + h.toString(16).padStart(6, '0');

  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const baseHex = hexStr(def.c);
  const accHex = hexStr(def.accent);

  // Ripstop nylon base fill
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 256, 256);

  // Subtle ripstop fabric cross-hatch weave
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  g.lineWidth = 1;
  for (let i = 0; i < 256; i += 8) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 256);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(256, i);
    g.stroke();
  }

  if (def.pattern === 'bat') {
    g.fillStyle = accHex;
    g.fillRect(0, 108, 256, 40);
    g.beginPath();
    g.moveTo(128, 62);
    g.lineTo(198, 128);
    g.lineTo(128, 194);
    g.lineTo(58, 128);
    g.closePath();
    g.fill();
  } else if (def.pattern === 'camo') {
    g.fillStyle = accHex;
    for (let i = 0; i < 42; i++) {
      g.beginPath();
      g.ellipse((i * 59) % 256, (i * 83) % 256, 26, 15, i * 0.6, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(15,23,12,0.35)';
    for (let i = 0; i < 24; i++) {
      g.beginPath();
      g.ellipse((i * 97 + 30) % 256, (i * 53 + 20) % 256, 18, 11, i * 0.9, 0, Math.PI * 2);
      g.fill();
    }
  } else if (def.pattern === 'stripe') {
    g.fillStyle = accHex;
    g.fillRect(0, 34, 256, 36);
    g.fillRect(0, 186, 256, 36);
    g.fillStyle = 'rgba(15,23,42,0.45)';
    g.fillRect(0, 118, 256, 20);
  } else if (def.pattern === 'brigade') {
    // Paratrooper Brigade tactical chevron & central gold/amber emblem
    g.fillStyle = accHex;
    g.fillRect(0, 16, 256, 16);
    g.fillRect(0, 224, 256, 16);
    g.beginPath();
    g.moveTo(128, 56);
    g.lineTo(194, 134);
    g.lineTo(170, 134);
    g.lineTo(128, 86);
    g.lineTo(86, 134);
    g.lineTo(62, 134);
    g.closePath();
    g.fill();
    g.beginPath();
    g.arc(128, 162, 24, 0, Math.PI * 2);
    g.fill();
  } else if (def.pattern === 'eagle') {
    // Air Force twin-wing eagle crest
    g.fillStyle = accHex;
    g.fillRect(0, 212, 256, 22);
    g.beginPath();
    g.moveTo(32, 112);
    g.lineTo(106, 96);
    g.lineTo(128, 66);
    g.lineTo(150, 96);
    g.lineTo(224, 112);
    g.lineTo(180, 146);
    g.lineTo(128, 136);
    g.lineTo(76, 146);
    g.closePath();
    g.fill();
  } else if (def.pattern === 'digital') {
    // Urban tactical digital pixel blocks
    for (let y = 0; y < 256; y += 16) {
      for (let x = 0; x < 256; x += 16) {
        const h = ((x * 37 + y * 91) ^ (x >> 2)) & 7;
        if (h < 2) {
          g.fillStyle = accHex;
          g.fillRect(x, y, 16, 16);
        } else if (h === 3) {
          g.fillStyle = 'rgba(226,232,240,0.22)';
          g.fillRect(x, y, 16, 16);
        }
      }
    }
  } else if (def.pattern === 'shark') {
    // Aviation P-40 shark-mouth graphics across leading edge
    g.fillStyle = accHex;
    g.fillRect(0, 0, 256, 48);
    g.fillStyle = '#f8fafc';
    for (let x = 16; x < 240; x += 28) {
      g.beginPath();
      g.moveTo(x, 48);
      g.lineTo(x + 14, 84);
      g.lineTo(x + 28, 48);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#facc15';
    g.beginPath();
    g.arc(72, 132, 16, 0, Math.PI * 2);
    g.arc(184, 132, 16, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#0f172a';
    g.beginPath();
    g.arc(72, 132, 7, 0, Math.PI * 2);
    g.arc(184, 132, 7, 0, Math.PI * 2);
    g.fill();
  } else if (def.pattern === 'phoenix') {
    // Sweeping twin flame wing panels
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, accHex);
    grad.addColorStop(0.55, baseHex);
    grad.addColorStop(1, '#facc15');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(254,240,138,0.82)';
    g.beginPath();
    g.moveTo(128, 36);
    g.lineTo(222, 152);
    g.lineTo(156, 140);
    g.lineTo(128, 212);
    g.lineTo(100, 140);
    g.lineTo(34, 152);
    g.closePath();
    g.fill();
  } else if (def.pattern === 'carbon') {
    // Woven ballistic carbon diagonal checker + neon cyan center trim
    g.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 0; y < 256; y += 12) {
      for (let x = (y % 24 === 0 ? 0 : 6); x < 256; x += 12) {
        g.fillRect(x, y, 6, 6);
      }
    }
    g.fillStyle = accHex;
    g.fillRect(114, 0, 28, 256);
    g.fillRect(0, 118, 256, 18);
  } else if (def.pattern === 'arctic') {
    // Alpine snow splinter camo
    g.fillStyle = 'rgba(148,163,184,0.45)';
    for (let i = 0; i < 18; i++) {
      g.beginPath();
      const px = (i * 71) % 256;
      const py = (i * 47) % 256;
      g.moveTo(px, py);
      g.lineTo(px + 42, py + 12);
      g.lineTo(px + 18, py + 44);
      g.closePath();
      g.fill();
    }
    g.fillStyle = accHex;
    g.fillRect(0, 20, 256, 20);
    g.fillRect(0, 216, 256, 20);
  } else if (def.pattern === 'lightning') {
    // SpecOps night canopy with bright bolt across center
    g.strokeStyle = accHex;
    g.lineWidth = 14;
    g.lineJoin = 'miter';
    g.beginPath();
    g.moveTo(148, 18);
    g.lineTo(96, 120);
    g.lineTo(148, 120);
    g.lineTo(104, 238);
    g.stroke();
  } else {
    g.fillStyle = accHex;
    g.fillRect(0, 224, 256, 32);
    g.fillRect(0, 0, 256, 20);
  }

  // Realistic 7-cell stitched rib seams + tension tape lines
  g.strokeStyle = 'rgba(0,0,0,0.34)';
  g.lineWidth = 3;
  for (let i = 1; i < 7; i++) {
    const x = (i * 256) / 7;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 256);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.lineWidth = 1;
  g.strokeRect(4, 4, 248, 248);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.54,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  _parachuteMatCache[idx] = mat;
  return mat;
}

let _parachuteLinesGeoCache: THREE.BufferGeometry | null = null;
let _parachuteLinesMatCache: THREE.LineBasicMaterial | null = null;
let _parachuteHandleGeoCache: THREE.CylinderGeometry | null = null;
let _parachuteHandleMatCache: THREE.MeshStandardMaterial | null = null;

/**
 * Builds a complete Free Fire-style tactical ram-air parachute rig pivoted at the character's shoulder/backpack (y = 1.45).
 * Scaling this group from 0.1 -> 1.0 makes the canopy + shroud lines bloom smoothly straight out of the backpack!
 */
export function buildParachuteRig(canopyMaterial: THREE.Material): THREE.Group {
  const rig = new THREE.Group();
  rig.name = 'ParachuteRig';
  rig.position.set(0, 1.45, 0);

  const canopyMesh = new THREE.Mesh(buildRealisticCanopyGeometry(), canopyMaterial);
  canopyMesh.position.set(0, 1.82, -0.04);
  canopyMesh.castShadow = false;
  rig.add(canopyMesh);

  if (!_parachuteLinesGeoCache) {
    // 8 left + 8 right suspension lines from canopy ribs to hand riser toggles + 2 shoulder harness risers
    const pts: number[] = [];
    const addSeg = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => {
      pts.push(x1, y1, z1, x2, y2, z2);
    };
    const canopyAnchorY = (x: number, z: number): number => {
      const nx = x / 2.8;
      const nz = z / 1.375;
      const archY = (1 - nx * nx * 0.78) * 1.12;
      const camberY = Math.cos(nz * Math.PI * 0.5) * 0.34;
      const tipDrop = Math.abs(nx) > 0.86 ? (Math.abs(nx) - 0.86) * 2.2 : 0;
      return 1.82 + archY + camberY - tipDrop - 0.02;
    };

    const leftGrip: [number, number, number] = [-0.34, 0.56, 0.04];
    const rightGrip: [number, number, number] = [0.34, 0.56, 0.04];
    const ribXs = [0.42, 1.15, 1.88, 2.52];
    const chordZs = [-0.78, 0.68];

    for (const rx of ribXs) {
      for (const cz of chordZs) {
        const ly = canopyAnchorY(-rx, cz);
        addSeg(leftGrip[0], leftGrip[1], leftGrip[2], -rx, ly, cz - 0.04);
        const ry = canopyAnchorY(rx, cz);
        addSeg(rightGrip[0], rightGrip[1], rightGrip[2], rx, ry, cz - 0.04);
      }
    }
    // Shoulder harness risers from hands down to shoulder straps
    addSeg(leftGrip[0], leftGrip[1], leftGrip[2], -0.17, 0.02, -0.05);
    addSeg(rightGrip[0], rightGrip[1], rightGrip[2], 0.17, 0.02, -0.05);

    _parachuteLinesGeoCache = new THREE.BufferGeometry();
    _parachuteLinesGeoCache.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }
  if (!_parachuteLinesMatCache) {
    _parachuteLinesMatCache = new THREE.LineBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.78,
    });
  }
  const shroudLines = new THREE.LineSegments(_parachuteLinesGeoCache, _parachuteLinesMatCache);
  rig.add(shroudLines);

  if (!_parachuteHandleGeoCache) {
    _parachuteHandleGeoCache = new THREE.CylinderGeometry(0.022, 0.022, 0.14, 6);
    _parachuteHandleGeoCache.rotateZ(Math.PI * 0.5);
  }
  if (!_parachuteHandleMatCache) {
    _parachuteHandleMatCache = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.45,
      metalness: 0.25,
    });
  }
  const leftToggle = new THREE.Mesh(_parachuteHandleGeoCache, _parachuteHandleMatCache);
  leftToggle.position.set(-0.34, 0.56, 0.04);
  const rightToggle = new THREE.Mesh(_parachuteHandleGeoCache, _parachuteHandleMatCache);
  rightToggle.position.set(0.34, 0.56, 0.04);
  rig.add(leftToggle, rightToggle);

  return rig;
}

// Shared Sculpted Weapon Geometries & Unity PBR Materials
interface SharedGunAssets {
  body: THREE.BufferGeometry;
  upper: THREE.BufferGeometry;
  barrel: THREE.CylinderGeometry;
  gasBlock: THREE.BoxGeometry;
  gasTube: THREE.CylinderGeometry;
  muzzleBrake: THREE.CylinderGeometry;
  boltPlate: THREE.BoxGeometry;
  chargingHandle: THREE.BoxGeometry;
  triggerGuard: THREE.BoxGeometry;
  mag: THREE.BufferGeometry;
  magPlate: THREE.BoxGeometry;
  stock: THREE.BufferGeometry;
  buttpad: THREE.BoxGeometry;
  scopeTube: THREE.CylinderGeometry;
  scopeMount: THREE.BoxGeometry;
  scopeLens: THREE.CylinderGeometry;
  holoHood: THREE.BoxGeometry;
  holoDot: THREE.SphereGeometry;
  hand: THREE.BufferGeometry;
  rail: THREE.BufferGeometry;
  grip: THREE.BufferGeometry;
  fs: THREE.BoxGeometry;
  triangleFs: THREE.BufferGeometry;
  revolverCylinder: THREE.BufferGeometry;
  doubleBarrels: THREE.BufferGeometry;
  wireStock: THREE.BufferGeometry;
  foregrip: THREE.BufferGeometry;
  bipodLegs: THREE.BufferGeometry;
  umpMag: THREE.BufferGeometry;
  lever: THREE.BoxGeometry;
  bipod: THREE.BoxGeometry;
  sil: THREE.CylinderGeometry;
  flashPetal: THREE.BufferGeometry;
  flashCore: THREE.SphereGeometry;
  energyStrip: THREE.BoxGeometry;
  energyCore: THREE.BoxGeometry;
  energyRail: THREE.BoxGeometry;
  darkMetal: THREE.MeshStandardMaterial;
  steelMetal: THREE.MeshStandardMaterial;
  polymerMat: THREE.MeshStandardMaterial;
  lensMat: THREE.MeshStandardMaterial;
  reticleMat: THREE.MeshBasicMaterial;
  flashMat: THREE.MeshBasicMaterial;
  flashCoreMat: THREE.MeshBasicMaterial;
}

function makeExtrudedProfile(
  pts: [number, number][],
  widthX: number,
  bevelSize = 0.008,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: widthX,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 4,
  });
  // Rotate so 2D X -> Z (forward/back) and depth -> centered X
  geom.translate(0, 0, -widthX * 0.5);
  geom.rotateY(Math.PI / 2);
  // Normalize UVs across small firearm scales so PBR normal/roughness/wear seams map crisply
  const uvAttr = geom.attributes.uv;
  if (uvAttr) {
    const arr = uvAttr.array as Float32Array;
    for (let i = 0; i < arr.length; i++) {
      arr[i] *= 2.6;
    }
    uvAttr.needsUpdate = true;
  }
  geom.computeVertexNormals();
  return geom;
}

function mergeSimpleGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertCount = 0;
  let idxCount = 0;
  for (const g of geos) {
    vertCount += g.attributes.position.count;
    idxCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vertCount * 3);
  const norm = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const idx = new Uint32Array(idxCount);
  let vOff = 0;
  let iOff = 0;
  for (const g of geos) {
    const pc = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, vOff * 3);
    norm.set(g.attributes.normal.array as Float32Array, vOff * 3);
    if (g.attributes.uv) {
      uv.set(g.attributes.uv.array as Float32Array, vOff * 2);
    }
    if (g.index) {
      const arr = g.index.array;
      for (let i = 0; i < arr.length; i++) idx[iOff + i] = arr[i] + vOff;
      iOff += arr.length;
    } else {
      for (let i = 0; i < pc; i++) idx[iOff + i] = vOff + i;
      iOff += pc;
    }
    vOff += pc;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

let _gunAssets: SharedGunAssets | null = null;
function getGunAssets(): SharedGunAssets {
  if (_gunAssets) return _gunAssets;

  const pbr = getCharacterPBRBundle();

  // Chamfered lower tactical receiver with flared magwell & angled rear tang
  const body = makeExtrudedProfile(
    [
      [-0.24, -0.055],
      [0.24, -0.055],
      [0.26, 0.015],
      [0.22, 0.06],
      [-0.24, 0.055],
      [-0.27, 0.01],
    ],
    0.074,
    0.008,
  );

  // Sculpted upper milled receiver
  const upper = makeExtrudedProfile(
    [
      [-0.22, -0.02],
      [0.24, -0.02],
      [0.25, 0.024],
      [-0.21, 0.026],
    ],
    0.064,
    0.006,
  );

  // Ergonomic curved magazine with structural reinforcement ribs
  const magShell = makeExtrudedProfile(
    [
      [-0.044, 0.11],
      [0.048, 0.11],
      [0.062, -0.11],
      [-0.03, -0.115],
    ],
    0.05,
    0.005,
  );
  const magRibs: THREE.BufferGeometry[] = [magShell];
  for (const ry of [-0.055, 0, 0.055]) {
    const rib = new THREE.BoxGeometry(0.064, 0.012, 0.092);
    rib.translate(0, ry, 0.005);
    magRibs.push(rib);
  }
  const mag = mergeSimpleGeos(magRibs);

  // Skeletonized tactical carbine stock with cheek riser pad
  const stock = makeExtrudedProfile(
    [
      [-0.14, 0.052],
      [0.14, 0.058],
      [0.145, -0.072],
      [0.08, -0.072],
      [-0.04, -0.015],
      [-0.14, 0.01],
    ],
    0.054,
    0.006,
  );

  // Fluted vented tactical M-LOK handguard with cooling ribs
  const handMain = makeExtrudedProfile(
    [
      [-0.135, -0.04],
      [0.135, -0.04],
      [0.135, 0.042],
      [-0.125, 0.042],
    ],
    0.068,
    0.009,
  );
  const handParts: THREE.BufferGeometry[] = [handMain];
  for (let hz = -0.1; hz <= 0.1; hz += 0.04) {
    const rib = new THREE.BoxGeometry(0.09, 0.012, 0.018);
    rib.translate(0, 0.048, hz);
    handParts.push(rib);
    const botRib = new THREE.BoxGeometry(0.064, 0.014, 0.018);
    botRib.translate(0, -0.048, hz);
    handParts.push(botRib);
  }
  const hand = mergeSimpleGeos(handParts);

  // Contoured ergonomic pistol grip
  const grip = makeExtrudedProfile(
    [
      [-0.034, 0.072],
      [0.032, 0.072],
      [0.042, -0.072],
      [-0.024, -0.072],
    ],
    0.046,
    0.006,
  );

  // Notched Picatinny 1913 top rail (machined cross-slots catching crisp specular light)
  const railParts: THREE.BufferGeometry[] = [new THREE.BoxGeometry(0.026, 0.01, 0.46)];
  for (let rz = -0.215; rz <= 0.215; rz += 0.028) {
    const tooth = new THREE.BoxGeometry(0.034, 0.01, 0.015);
    tooth.translate(0, 0.008, rz);
    railParts.push(tooth);
  }
  const rail = mergeSimpleGeos(railParts);

  const barrel = new THREE.CylinderGeometry(0.015, 0.02, 0.46, 14);
  barrel.rotateX(Math.PI / 2);

  const gasTube = new THREE.CylinderGeometry(0.007, 0.007, 0.24, 8);
  gasTube.rotateX(Math.PI / 2);

  // Slotted 3-chamber tactical compensator muzzle brake
  const brakeCore = new THREE.CylinderGeometry(0.023, 0.019, 0.078, 12);
  brakeCore.rotateX(Math.PI / 2);
  const brakeRing1 = new THREE.CylinderGeometry(0.027, 0.027, 0.013, 12);
  brakeRing1.rotateX(Math.PI / 2);
  brakeRing1.translate(0, 0, -0.018);
  const brakeRing2 = new THREE.CylinderGeometry(0.027, 0.027, 0.013, 12);
  brakeRing2.rotateX(Math.PI / 2);
  brakeRing2.translate(0, 0, 0.012);
  const muzzleBrake = mergeSimpleGeos([brakeCore, brakeRing1, brakeRing2]) as THREE.CylinderGeometry;

  const scopeTube = new THREE.CylinderGeometry(0.032, 0.028, 0.31, 16);
  scopeTube.rotateX(Math.PI / 2);

  const scopeLens = new THREE.CylinderGeometry(0.026, 0.026, 0.014, 16);
  scopeLens.rotateX(Math.PI / 2);

  const sil = new THREE.CylinderGeometry(0.027, 0.027, 0.26, 16);
  sil.rotateX(Math.PI / 2);

  // Tapered flash petal for additive 3D muzzle star
  const flashPetal = new THREE.ConeGeometry(0.046, 0.32, 6);
  flashPetal.translate(0, 0.16, 0);

  // Classic AR-15 / M4A1 A-frame triangular front sight post
  const triangleFs = makeExtrudedProfile(
    [
      [-0.025, -0.015],
      [0.025, -0.015],
      [0.01, 0.045],
      [-0.008, 0.045],
    ],
    0.018,
    0.003,
  );

  // Fluted 6-shot revolver cylinder
  const cylMain = new THREE.CylinderGeometry(0.038, 0.038, 0.095, 14);
  cylMain.rotateX(Math.PI / 2);
  const cylPin = new THREE.CylinderGeometry(0.012, 0.012, 0.115, 8);
  cylPin.rotateX(Math.PI / 2);
  const revolverCylinder = mergeSimpleGeos([cylMain, cylPin]);

  // Twin side-by-side shotgun barrels + center vent rib for Cano Duplo
  const brLeft = new THREE.CylinderGeometry(0.017, 0.019, 0.48, 12);
  brLeft.rotateX(Math.PI / 2);
  brLeft.translate(-0.017, 0, 0);
  const brRight = new THREE.CylinderGeometry(0.017, 0.019, 0.48, 12);
  brRight.rotateX(Math.PI / 2);
  brRight.translate(0.017, 0, 0);
  const brRib = new THREE.BoxGeometry(0.022, 0.014, 0.47);
  brRib.translate(0, 0.011, 0);
  const doubleBarrels = mergeSimpleGeos([brLeft, brRight, brRib]);

  // Folding skeleton wire stock (UMP-45 / AKS-74U / MP5)
  const wsTop = new THREE.BoxGeometry(0.024, 0.02, 0.28);
  wsTop.translate(0, 0.036, 0);
  const wsBot = new THREE.BoxGeometry(0.02, 0.018, 0.28);
  wsBot.rotateX(-0.22);
  wsBot.translate(0, -0.018, 0);
  const wsPad = new THREE.BoxGeometry(0.034, 0.115, 0.028);
  wsPad.translate(0, 0.0, 0.135);
  const wireStock = mergeSimpleGeos([wsTop, wsBot, wsPad]);

  // Vertical tactical foregrip (UMP-45 / FAMAS / Vector / Groza)
  const fgCol = new THREE.CylinderGeometry(0.019, 0.022, 0.115, 10);
  const fgCollar = new THREE.BoxGeometry(0.044, 0.018, 0.048);
  fgCollar.translate(0, 0.055, 0);
  const foregrip = mergeSimpleGeos([fgCol, fgCollar]);

  // Deployed V-angled sniper bipod legs (AWM / M82B / M24 Madeira)
  const legL = new THREE.CylinderGeometry(0.008, 0.01, 0.21, 8);
  legL.rotateZ(0.36);
  legL.translate(-0.055, -0.095, 0);
  const legR = new THREE.CylinderGeometry(0.008, 0.01, 0.21, 8);
  legR.rotateZ(-0.36);
  legR.translate(0.055, -0.095, 0);
  const footL = new THREE.CylinderGeometry(0.015, 0.017, 0.024, 8);
  footL.translate(-0.092, -0.19, 0);
  const footR = new THREE.CylinderGeometry(0.015, 0.017, 0.024, 8);
  footR.translate(0.092, -0.19, 0);
  const bipodLegs = mergeSimpleGeos([legL, legR, footL, footR]);

  // Straight vertical SMG stick magazine (UMP-45 / Vector / MP5)
  const umpMag = makeExtrudedProfile(
    [
      [-0.026, 0.11],
      [0.028, 0.11],
      [0.028, -0.125],
      [-0.026, -0.125],
    ],
    0.038,
    0.004,
  );

  _gunAssets = {
    body,
    upper,
    barrel,
    gasBlock: new THREE.BoxGeometry(0.032, 0.042, 0.036),
    gasTube,
    muzzleBrake,
    boltPlate: new THREE.BoxGeometry(0.01, 0.026, 0.085),
    chargingHandle: new THREE.BoxGeometry(0.044, 0.014, 0.024),
    triggerGuard: new THREE.BoxGeometry(0.022, 0.036, 0.068),
    mag,
    magPlate: new THREE.BoxGeometry(0.056, 0.018, 0.095),
    stock,
    buttpad: new THREE.BoxGeometry(0.068, 0.135, 0.034),
    scopeTube,
    scopeMount: new THREE.BoxGeometry(0.046, 0.036, 0.032),
    scopeLens,
    holoHood: new THREE.BoxGeometry(0.044, 0.044, 0.072),
    holoDot: new THREE.SphereGeometry(0.0045, 8, 6),
    hand,
    rail,
    grip,
    fs: new THREE.BoxGeometry(0.012, 0.048, 0.016),
    triangleFs,
    revolverCylinder,
    doubleBarrels,
    wireStock,
    foregrip,
    bipodLegs,
    umpMag,
    lever: new THREE.BoxGeometry(0.026, 0.095, 0.14),
    bipod: new THREE.BoxGeometry(0.22, 0.022, 0.024),
    sil,
    flashPetal,
    flashCore: new THREE.SphereGeometry(0.048, 8, 6),
    energyStrip: new THREE.BoxGeometry(0.086, 0.016, 0.38),
    energyCore: new THREE.BoxGeometry(0.09, 0.04, 0.12),
    energyRail: new THREE.BoxGeometry(0.036, 0.009, 0.32),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.darkMetal.map,
      normalMap: pbr.darkMetal.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: pbr.darkMetal.roughnessMap,
      metalnessMap: pbr.darkMetal.metalnessMap,
      roughness: 0.86,
      metalness: 0.85,
      envMapIntensity: 0.96,
    }),
    steelMetal: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.steelMetal.map,
      normalMap: pbr.steelMetal.normalMap,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughnessMap: pbr.steelMetal.roughnessMap,
      metalnessMap: pbr.steelMetal.metalnessMap,
      roughness: 0.54,
      metalness: 0.98,
      envMapIntensity: 1.32,
    }),
    polymerMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.polymerKnurl.map,
      normalMap: pbr.polymerKnurl.normalMap,
      normalScale: new THREE.Vector2(1.16, 1.16),
      roughnessMap: pbr.polymerKnurl.roughnessMap,
      metalnessMap: pbr.polymerKnurl.metalnessMap,
      roughness: 0.96,
      metalness: 0.08,
      envMapIntensity: 0.48,
    }),
    lensMat: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.06,
      metalness: 0.94,
      emissive: 0x0284c7,
      emissiveIntensity: 0.34,
      envMapIntensity: 1.45,
    }),
    reticleMat: new THREE.MeshBasicMaterial({ color: 0xff2e43 }),
    flashMat: new THREE.MeshBasicMaterial({
      color: 0xffd54f,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    flashCoreMat: new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  };
  return _gunAssets;
}

export interface GunGroup extends THREE.Group {
  parts: Record<string, THREE.Mesh>;
  mat: THREE.MeshStandardMaterial;
  furnitureMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshStandardMaterial;
  glowParts: THREE.Mesh[];
  holoDotMat?: THREE.MeshBasicMaterial;
  muzzleFlash?: THREE.Group;
  muzzleFlashMat?: THREE.MeshBasicMaterial;
  fxGroup?: THREE.Group;
  fxNodes?: THREE.Object3D[];
  fireAuraGroup?: THREE.Group;
  fireAuraMat?: THREE.ShaderMaterial;
  iceCrystalGroup?: THREE.Group;
  iceCrystalNodes?: THREE.Mesh[];
  diamondSparkleGroup?: THREE.Group;
  diamondSparkles?: THREE.Mesh[];
  dragonRigGroup?: THREE.Group;
  dragonWings?: [THREE.Object3D, THREE.Object3D];
  dragonLightMat?: THREE.MeshBasicMaterial;
}

export interface CharacterGroup extends THREE.Group {
  upperBody: THREE.Group;
  headGroup: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  legs: THREE.Group[];
  shins: THREE.Group[];
  feet: THREE.Group[];
  gun: GunGroup;
  canopy?: THREE.Mesh;
  lodLevel: 0 | 1 | 2;
  lod0Group: THREE.Group;
  lod1Group: THREE.Group;
  lod2Group: THREE.Group;
  lod1Legs: THREE.Mesh[];
  lod1Gun?: THREE.Mesh;
  glbController?: GlbHeroController;
  glbDisposed?: boolean;
}

export interface VehicleObject {
  g: THREE.Group;
  lod0Group: THREE.Group;
  lod1Group: THREE.Group;
  lod1Rotor?: THREE.Group | null;
  lodLevel: 0 | 1;
  x: number;
  z: number;
  y: number;
  yaw: number;
  sp: number;
  car: 0 | 1 | 2; // 0 = moto, 1 = car, 2 = helicopter
  m: number;
  r: number;
  rt: THREE.Group | null;
  tr: THREE.Group | null;
  wheels: THREE.Object3D[];
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMats: THREE.MeshStandardMaterial[];
  headlightBeams: THREE.Object3D[];
  lightsOn: boolean;
  fuel: number;
  maxFuel: number;
  hp: number;
  maxHp: number;
  pitchTilt: number;
  rollTilt: number;
  prevSp: number;
  trackTimer: number;
  smokeTimer: number;
}

// Shared lightweight vertex-color PBR materials for LOD1/LOD2 distance proxies (zero extra shader compilations)
let _lodProxyMat: THREE.MeshStandardMaterial | null = null;
function getLodProxyMat(): THREE.MeshStandardMaterial {
  if (!_lodProxyMat) {
    _lodProxyMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.12,
    });
  }
  return _lodProxyMat;
}

let _lodSimpleLegGeo: THREE.BoxGeometry | null = null;
function getLodSimpleLegGeo(): THREE.BoxGeometry {
  if (!_lodSimpleLegGeo) {
    _lodSimpleLegGeo = new THREE.BoxGeometry(0.22, 0.86, 0.24);
    _lodSimpleLegGeo.translate(0, -0.43, 0);
  }
  return _lodSimpleLegGeo;
}

let _lodSimpleGunGeo: THREE.BufferGeometry | null = null;
function getLodSimpleGunGeo(): THREE.BufferGeometry {
  if (!_lodSimpleGunGeo) {
    const parts: [THREE.BufferGeometry, number][] = [
      [new THREE.BoxGeometry(0.08, 0.12, 0.56).translate(0, 0, -0.18), 0x1e242c],
      [new THREE.BoxGeometry(0.05, 0.05, 0.42).translate(0, 0.02, -0.58), 0x11151b],
      [new THREE.BoxGeometry(0.06, 0.18, 0.09).translate(0, -0.11, -0.16), 0x262c34],
    ];
    _lodSimpleGunGeo = mergeColorPartsRaw(parts);
  }
  return _lodSimpleGunGeo;
}

function mergeColorPartsRaw(list: [THREE.BufferGeometry, number][]): THREE.BufferGeometry {
  let vertCount = 0;
  let idxCount = 0;
  for (const [g] of list) {
    vertCount += g.attributes.position.count;
    idxCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vertCount * 3);
  const norm = new Float32Array(vertCount * 3);
  const col = new Float32Array(vertCount * 3);
  const idx = new Uint32Array(idxCount);
  let vOffset = 0;
  let iOffset = 0;
  for (const [g, hex] of list) {
    const pc = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, vOffset * 3);
    norm.set(g.attributes.normal.array as Float32Array, vOffset * 3);
    _color.setHex(hex);
    for (let i = 0; i < pc; i++) _color.toArray(col, (vOffset + i) * 3);
    if (g.index) {
      const arr = g.index.array;
      for (let i = 0; i < arr.length; i++) idx[iOffset + i] = arr[i] + vOffset;
      iOffset += arr.length;
    } else {
      for (let i = 0; i < pc; i++) idx[iOffset + i] = vOffset + i;
      iOffset += pc;
    }
    vOffset += pc;
    g.dispose();
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geom.setIndex(new THREE.BufferAttribute(idx, 1));
  return geom;
}

export function setCharacterLod(g: CharacterGroup, level: 0 | 1 | 2): void {
  if (g.lodLevel === level) {
    if (level === 1 && g.lod1Gun) {
      g.lod1Gun.visible = g.gun.visible;
    }
    return;
  }
  g.lodLevel = level;
  g.lod0Group.visible = level === 0;
  g.lod1Group.visible = level === 1;
  g.lod2Group.visible = level === 2;
  if (level === 1 && g.lod1Gun) {
    g.lod1Gun.visible = g.gun.visible;
  }
}

export function setVehicleLod(v: VehicleObject, level: 0 | 1): void {
  if (v.lodLevel === level) return;
  v.lodLevel = level;
  v.lod0Group.visible = level === 0;
  v.lod1Group.visible = level === 1;
}

type PbrBucket = 'cloth' | 'skin' | 'armor' | 'leather';
type PartEntry = [THREE.BufferGeometry, number, PbrBucket?];

let _charBucketMats: Record<PbrBucket, THREE.MeshStandardMaterial> | null = null;
function getCharBucketMats(): Record<PbrBucket, THREE.MeshStandardMaterial> {
  if (_charBucketMats) return _charBucketMats;
  const pbr = getCharacterPBRBundle();
  _charBucketMats = {
    cloth: new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: pbr.cloth.map,
      normalMap: pbr.cloth.normalMap,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughnessMap: pbr.cloth.roughnessMap,
      metalnessMap: pbr.cloth.metalnessMap,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.35,
    }),
    skin: new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: pbr.skin.map,
      normalMap: pbr.skin.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: pbr.skin.roughnessMap,
      metalnessMap: pbr.skin.metalnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.28,
    }),
    armor: new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: pbr.armor.map,
      normalMap: pbr.armor.normalMap,
      normalScale: new THREE.Vector2(0.94, 0.94),
      roughnessMap: pbr.armor.roughnessMap,
      metalnessMap: pbr.armor.metalnessMap,
      roughness: 0.85,
      metalness: 0.96,
      envMapIntensity: 0.98,
    }),
    leather: new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: pbr.leather.map,
      normalMap: pbr.leather.normalMap,
      normalScale: new THREE.Vector2(0.76, 0.76),
      roughnessMap: pbr.leather.roughnessMap,
      metalnessMap: pbr.leather.metalnessMap,
      roughness: 0.95,
      metalness: 0.08,
      envMapIntensity: 0.46,
    }),
  };
  return _charBucketMats;
}

function buildBucketMesh(list: PartEntry[], mat: THREE.Material): THREE.Mesh {
  let vertCount = 0;
  let idxCount = 0;
  for (const [g] of list) {
    vertCount += g.attributes.position.count;
    idxCount += g.index ? g.index.count : g.attributes.position.count;
  }

  const pos = new Float32Array(vertCount * 3);
  const norm = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const col = new Float32Array(vertCount * 3);
  const idx = new Uint32Array(idxCount);

  let vOffset = 0;
  let iOffset = 0;

  for (const [g, hex] of list) {
    const pc = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, vOffset * 3);
    norm.set(g.attributes.normal.array as Float32Array, vOffset * 3);
    if (g.attributes.uv) {
      uv.set(g.attributes.uv.array as Float32Array, vOffset * 2);
    }
    _color.setHex(hex);
    for (let i = 0; i < pc; i++) {
      _color.toArray(col, (vOffset + i) * 3);
    }
    if (g.index) {
      const arr = g.index.array;
      for (let i = 0; i < arr.length; i++) {
        idx[iOffset + i] = arr[i] + vOffset;
      }
      iOffset += arr.length;
    } else {
      for (let i = 0; i < pc; i++) {
        idx[iOffset + i] = vOffset + i;
      }
      iOffset += pc;
    }
    vOffset += pc;
    g.dispose();
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geom.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function mergeBucketedParts(list: PartEntry[], metallicDefault = false): THREE.Group {
  const mats = getCharBucketMats();
  const buckets: Record<PbrBucket, PartEntry[]> = {
    cloth: [],
    skin: [],
    armor: [],
    leather: [],
  };
  const fallback: PbrBucket = metallicDefault ? 'armor' : 'cloth';
  for (const entry of list) {
    const b = entry[2] ?? fallback;
    buckets[b].push(entry);
  }
  const grp = new THREE.Group();
  (['cloth', 'skin', 'armor', 'leather'] as PbrBucket[]).forEach((b) => {
    if (buckets[b].length > 0) {
      grp.add(buildBucketMesh(buckets[b], mats[b]));
    }
  });
  return grp;
}

function addPart(
  list: PartEntry[],
  g: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  c: number,
  sx?: number,
  sy?: number,
  sz?: number,
  bucket?: PbrBucket,
): void {
  if (sx !== undefined && sy !== undefined && sz !== undefined) g.scale(sx, sy, sz);
  g.translate(x, y, z);
  list.push([g, c, bucket]);
}

// Anatomical sculpted muscle limb using LatheGeometry (deltoid/bicep, forearm, thigh, calf taper)
function addLimb(
  list: PartEntry[],
  a: [number, number, number],
  b: [number, number, number],
  r1: number,
  r2: number,
  c: number,
  bucket?: PbrBucket,
): void {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const rMid = Math.max(r1, r2) * 1.07;
  const pts = [
    new THREE.Vector2(r2 * 0.94, -len * 0.5),
    new THREE.Vector2(r2 * 1.02, -len * 0.28),
    new THREE.Vector2(rMid, len * 0.08),
    new THREE.Vector2(r1 * 1.03, len * 0.36),
    new THREE.Vector2(r1 * 0.92, len * 0.5),
  ];
  const g = new THREE.LatheGeometry(pts, 12);
  g.computeVertexNormals();
  const o = new THREE.Object3D();
  g.rotateX(Math.PI / 2);
  o.position.copy(va).add(vb).multiplyScalar(0.5);
  o.lookAt(vb);
  o.updateMatrix();
  g.applyMatrix4(o.matrix);
  list.push([g, c, bucket]);
}

export function buildWeapon(): GunGroup {
  const G = new THREE.Group() as GunGroup;
  const A = getGunAssets();
  const basePbr = getWeaponPBRMaps('matte', 0x22262c);
  const furnPbr = getWeaponPBRMaps('matte', 0x2f3641);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: basePbr.map,
    normalMap: basePbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: basePbr.roughnessMap,
    metalnessMap: basePbr.metalnessMap,
    roughness: 0.94,
    metalness: 0.78,
    envMapIntensity: 0.74,
  });
  const furnitureMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: furnPbr.map,
    normalMap: furnPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: furnPbr.roughnessMap,
    metalnessMap: furnPbr.metalnessMap,
    roughness: 0.88,
    metalness: 0.14,
    envMapIntensity: 0.65,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.5,
    roughness: 0.2,
    metalness: 0.35,
  });
  const parts: Record<string, THREE.Mesh> = {};
  const glowParts: THREE.Mesh[] = [];

  const ad = (k: string, geom: THREE.BufferGeometry, x: number, y: number, z: number, mt?: THREE.Material, cast = false) => {
    const b = new THREE.Mesh(geom, mt || mat);
    b.position.set(x, y, z);
    b.castShadow = cast;
    G.add(b);
    parts[k] = b;
    return b;
  };

  ad('body', A.body, 0, 0, 0, mat, true);
  ad('upper', A.upper, 0, 0.056, -0.01, mat, false);
  ad('boltPlate', A.boltPlate, 0.034, 0.052, -0.03, A.steelMetal, false);
  ad('chargingHandle', A.chargingHandle, 0, 0.068, 0.22, A.darkMetal, false);
  ad('triggerGuard', A.triggerGuard, 0, -0.068, 0.09, A.darkMetal, false);
  ad('barrel', A.barrel, 0, 0.025, -0.47, A.darkMetal, false);
  ad('doubleBarrels', A.doubleBarrels, 0, 0.025, -0.47, A.darkMetal, false).visible = false;
  ad('revolverCylinder', A.revolverCylinder, 0, 0.022, -0.06, A.steelMetal, false).visible = false;
  ad('gasBlock', A.gasBlock, 0, 0.04, -0.45, A.darkMetal, false);
  ad('gasTube', A.gasTube, 0, 0.052, -0.32, A.steelMetal, false);
  ad('muzzleBrake', A.muzzleBrake, 0, 0.025, -0.695, A.darkMetal, false);

  const mag = ad('mag', A.mag, 0, -0.155, -0.05, A.darkMetal, false);
  const magPlate = new THREE.Mesh(A.magPlate, A.polymerMat);
  magPlate.position.set(0, -0.115, 0.015);
  mag.add(magPlate);

  ad('umpMag', A.umpMag, 0, -0.155, -0.05, A.polymerMat, false).visible = false;

  ad('stock', A.stock, 0, -0.015, 0.39, furnitureMat, false);
  ad('buttpad', A.buttpad, 0, -0.015, 0.545, A.polymerMat, false);
  ad('wireStock', A.wireStock, 0, -0.005, 0.36, A.darkMetal, false).visible = false;

  const scope = ad('scope', A.scopeTube, 0, 0.132, -0.04, A.darkMetal, false);
  const mountA = new THREE.Mesh(A.scopeMount, A.darkMetal);
  mountA.position.set(0, -0.032, -0.08);
  scope.add(mountA);
  const mountB = new THREE.Mesh(A.scopeMount, A.darkMetal);
  mountB.position.set(0, -0.032, 0.07);
  scope.add(mountB);
  const lensFront = new THREE.Mesh(A.scopeLens, A.lensMat);
  lensFront.position.set(0, 0, -0.152);
  scope.add(lensFront);
  const lensRear = new THREE.Mesh(A.scopeLens, A.lensMat);
  lensRear.position.set(0, 0, 0.152);
  scope.add(lensRear);

  // Holographic reflex optic (shown when magnifying scope is inactive)
  const holo = ad('holo', A.holoHood, 0, 0.112, -0.02, A.darkMetal, false);
  const holoGlass = new THREE.Mesh(A.scopeLens, A.lensMat);
  holoGlass.scale.set(0.55, 0.55, 0.35);
  holoGlass.position.set(0, 0.004, -0.01);
  holo.add(holoGlass);
  const holoDotMat = A.reticleMat.clone();
  const holoDot = new THREE.Mesh(A.holoDot, holoDotMat);
  holoDot.position.set(0, 0.004, 0);
  holo.add(holoDot);
  G.holoDotMat = holoDotMat;

  ad('hand', A.hand, 0, -0.005, -0.3, furnitureMat, false);
  ad('rail', A.rail, 0, 0.084, -0.04, A.darkMetal, false);
  const grip = ad('grip', A.grip, 0, -0.12, 0.14, A.polymerMat, false);
  grip.rotation.x = 0.2;
  ad('foregrip', A.foregrip, 0, -0.105, -0.32, A.polymerMat, false).visible = false;
  ad('fs', A.fs, 0, 0.068, -0.64, A.darkMetal, false);
  ad('triangleFs', A.triangleFs, 0, 0.072, -0.48, A.darkMetal, false).visible = false;
  ad('lever', A.lever, 0, -0.115, 0.02, A.darkMetal, false);
  ad('bipod', A.bipod, 0, -0.062, -0.42, A.darkMetal, false);
  ad('bipodLegs', A.bipodLegs, 0, -0.068, -0.44, A.darkMetal, false).visible = false;
  const sil = ad('sil', A.sil, 0, 0.025, -0.785, A.darkMetal, false);
  sil.visible = false;

  // Glowing energy accents for special glowing weapon skins
  const strip = ad('energyStrip', A.energyStrip, 0, 0.032, -0.08, glowMat, false);
  const core = ad('energyCore', A.energyCore, 0, -0.01, -0.02, glowMat, false);
  const eRail = ad('energyRail', A.energyRail, 0, 0.092, -0.04, glowMat, false);
  strip.visible = false;
  core.visible = false;
  eRail.visible = false;
  glowParts.push(strip, core, eRail);

  // Evolutionary 3D HDR energy aura (shared geometries — Nv.1→Nv.7 shards, dual plasma rings & muzzle halo)
  const fxGroup = new THREE.Group();
  fxGroup.visible = false;
  const fxNodes: THREE.Object3D[] = [];
  const shardGeo = getSharedEvoShardGeo();
  for (let i = 0; i < 6; i++) {
    const shard = new THREE.Mesh(shardGeo, glowMat);
    shard.userData._fxPhase = i * (Math.PI / 3);
    shard.userData._fxTier = i < 2 ? 1 : i < 4 ? 3 : 5;
    fxGroup.add(shard);
    fxNodes.push(shard);
  }
  const haloGeo = getSharedEvoHaloGeo();
  const haloA = new THREE.Mesh(haloGeo, glowMat);
  haloA.position.set(0, 0.025, -0.18);
  haloA.userData._fxTier = 2;
  fxGroup.add(haloA);
  fxNodes.push(haloA);

  const haloB = new THREE.Mesh(haloGeo, glowMat);
  haloB.position.set(0, 0.025, -0.44);
  haloB.scale.setScalar(0.84);
  haloB.userData._fxTier = 4;
  fxGroup.add(haloB);
  fxNodes.push(haloB);

  const muzzleHalo = new THREE.Mesh(haloGeo, glowMat);
  muzzleHalo.position.set(0, 0.025, -0.66);
  muzzleHalo.scale.setScalar(0.68);
  muzzleHalo.userData._fxTier = 6;
  fxGroup.add(muzzleHalo);
  fxNodes.push(muzzleHalo);
  G.add(fxGroup);

  // ── Animated Elemental & Legendary 3D Skin Attachments ─────────────────────
  // 1. Animated Fire Flame Shader Sheath (GLSL rising flames wrapping barrel, receiver & magazine)
  const fireAuraGroup = new THREE.Group();
  fireAuraGroup.visible = false;
  const fireAuraMat = createAnimatedFlameShaderMat(0xff4500, 0xfef08a);
  const flameBladeGeo = getSharedFlameBladeGeo();
  const flameOffsets: [number, number, number, number, number][] = [
    [0, 0.085, -0.14, 0, 1.08],
    [0, 0.088, -0.34, Math.PI * 0.12, 1.04],
    [0, 0.082, -0.52, -Math.PI * 0.1, 0.96],
    [0.056, 0.055, -0.26, Math.PI * 0.38, 0.9],
    [-0.056, 0.055, -0.26, -Math.PI * 0.38, 0.9],
    [0.052, 0.052, -0.48, Math.PI * 0.44, 0.84],
    [-0.052, 0.052, -0.48, -Math.PI * 0.44, 0.84],
    [0, 0.068, -0.66, Math.PI * 0.5, 0.82],
    [0, -0.05, -0.05, Math.PI * 0.25, 0.72],
  ];
  for (let i = 0; i < flameOffsets.length; i++) {
    const [fx, fy, fz, ry, sc] = flameOffsets[i];
    const blade = new THREE.Mesh(flameBladeGeo, fireAuraMat);
    blade.position.set(fx, fy, fz);
    blade.rotation.y = ry;
    blade.scale.set(sc, sc * 1.18, sc);
    fireAuraGroup.add(blade);
  }
  G.add(fireAuraGroup);

  // 2. Animated Ice Crystal Spikes (translucent glacial prisms along rail & handguard)
  const iceCrystalGroup = new THREE.Group();
  iceCrystalGroup.visible = false;
  const iceCrystalNodes: THREE.Mesh[] = [];
  const iceSpikeGeo = getSharedIceSpikeGeo();
  const iceMat = getSharedIceCrystalMat();
  const iceLayout: [number, number, number, number, number, number][] = [
    [0, 0.115, -0.14, 0.22, 0, 0.08],
    [0.045, 0.07, -0.34, 0.3, 0.3, -0.45],
    [-0.045, 0.07, -0.34, 0.3, -0.3, 0.45],
    [0, 0.105, -0.52, -0.25, 0, 0],
    [0.038, 0.03, -0.64, -0.35, 0, -0.55],
    [-0.038, 0.03, -0.64, -0.35, 0, 0.55],
  ];
  for (let i = 0; i < iceLayout.length; i++) {
    const [ix, iy, iz, rx, ry, rz] = iceLayout[i];
    const sp = new THREE.Mesh(iceSpikeGeo, iceMat);
    sp.position.set(ix, iy, iz);
    sp.rotation.set(rx, ry, rz);
    sp.userData._icePhase = i * 1.15;
    sp.userData._iceBaseY = iy;
    iceCrystalGroup.add(sp);
    iceCrystalNodes.push(sp);
  }
  G.add(iceCrystalGroup);

  // 3. Sparkling Diamond 4-Point 3D Star-Flares (staggered twinkling prismatic glints)
  const diamondSparkleGroup = new THREE.Group();
  diamondSparkleGroup.visible = false;
  const diamondSparkles: THREE.Mesh[] = [];
  const starGeo = getSharedDiamondStarGeo();
  const starMat = getSharedDiamondSparkleMat();
  const starSpots: [number, number, number][] = [
    [0.055, 0.07, -0.06],
    [-0.055, 0.06, -0.18],
    [0.048, 0.11, -0.3],
    [-0.048, 0.03, -0.42],
    [0.045, 0.075, -0.56],
    [0, 0.08, -0.68],
    [0.04, -0.12, -0.04],
    [-0.04, 0.05, 0.24],
  ];
  for (let i = 0; i < starSpots.length; i++) {
    const [sx, sy, sz] = starSpots[i];
    const st = new THREE.Mesh(starGeo, starMat);
    st.position.set(sx, sy, sz);
    st.userData._spPhase = i * 0.92;
    diamondSparkleGroup.add(st);
    diamondSparkles.push(st);
  }
  G.add(diamondSparkleGroup);

  // 4. Sculpted Glowing Dragon Rig (draconic crest, twin swept horns, glowing eyes, swept luminous wings & light ribs)
  const dragonRigGroup = new THREE.Group();
  dragonRigGroup.visible = false;
  const dragonLightMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const hornGeo = getSharedIceSpikeGeo();
  const hornL = new THREE.Mesh(hornGeo, glowMat);
  hornL.position.set(-0.042, 0.125, -0.12);
  hornL.rotation.set(0.68, 0.15, 0.36);
  hornL.scale.set(0.85, 1.35, 0.85);
  const hornR = new THREE.Mesh(hornGeo, glowMat);
  hornR.position.set(0.042, 0.125, -0.12);
  hornR.rotation.set(0.68, -0.15, -0.36);
  hornR.scale.set(0.85, 1.35, 0.85);
  dragonRigGroup.add(hornL, hornR);

  // Twin glowing dragon eyes on front receiver
  const eyeGeo = getSharedDragonEyeGeo();
  const eyeL = new THREE.Mesh(eyeGeo, dragonLightMat);
  eyeL.position.set(-0.046, 0.058, -0.25);
  const eyeR = new THREE.Mesh(eyeGeo, dragonLightMat);
  eyeR.position.set(0.046, 0.058, -0.25);
  dragonRigGroup.add(eyeL, eyeR);

  // Luminous pulsing light nodes along barrel spine
  for (let i = 0; i < 4; i++) {
    const node = new THREE.Mesh(eyeGeo, dragonLightMat);
    node.position.set(0, 0.095, -0.26 - i * 0.11);
    node.scale.set(1.1, 0.7, 2.2);
    dragonRigGroup.add(node);
  }

  // Swept translucent draconic side wings
  const wingGeo = getSharedDragonWingGeo();
  const wingL = new THREE.Mesh(wingGeo, dragonLightMat);
  wingL.position.set(-0.048, 0.052, -0.16);
  wingL.rotation.set(0.12, -0.35, 0.52);
  const wingR = new THREE.Mesh(wingGeo, dragonLightMat);
  wingR.position.set(0.048, 0.052, -0.16);
  wingR.rotation.set(0.12, 0.35, -0.52);
  wingR.scale.x = -1;
  dragonRigGroup.add(wingL, wingR);
  G.add(dragonRigGroup);

  // Realistic 3D Multi-Petal Radial Muzzle Flash Star + Hot Plasma Core (HDR Bloom enabled)
  const mfGroup = new THREE.Group();
  mfGroup.position.set(0, 0.025, -0.75);
  const mfMat = A.flashMat.clone();
  mfMat.toneMapped = false;
  const forwardCone = new THREE.Mesh(A.flashPetal, mfMat);
  forwardCone.rotation.x = -Math.PI / 2;
  forwardCone.scale.set(1.1, 1.35, 1.1);
  mfGroup.add(forwardCone);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(A.flashPetal, mfMat);
    fin.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
    fin.scale.set(0.7, 0.72, 0.7);
    mfGroup.add(fin);
  }
  const coreMesh = new THREE.Mesh(A.flashCore, A.flashCoreMat);
  mfGroup.add(coreMesh);
  mfGroup.visible = false;
  G.add(mfGroup);

  G.parts = parts;
  G.mat = mat;
  G.furnitureMat = furnitureMat;
  G.glowMat = glowMat;
  G.glowParts = glowParts;
  G.muzzleFlash = mfGroup;
  G.muzzleFlashMat = mfMat;
  G.fxGroup = fxGroup;
  G.fxNodes = fxNodes;
  G.fireAuraGroup = fireAuraGroup;
  G.fireAuraMat = fireAuraMat;
  G.iceCrystalGroup = iceCrystalGroup;
  G.iceCrystalNodes = iceCrystalNodes;
  G.diamondSparkleGroup = diamondSparkleGroup;
  G.diamondSparkles = diamondSparkles;
  G.dragonRigGroup = dragonRigGroup;
  G.dragonWings = [wingL, wingR];
  G.dragonLightMat = dragonLightMat;
  return G;
}

export function setGunDimensions(G: GunGroup, w: number): void {
  if (w < 0) {
    G.visible = false;
    return;
  }
  G.visible = true;
  const A = getGunAssets();
  const d = GUN_DIMENSIONS[w] || GUN_DIMENSIONS[0];
  const q = G.parts;
  const isSidearm = isSidearmPistolWeapon(w);
  const isShotgun = isShotgunWeapon(w);
  const isSniper = isSniperWeapon(w);
  const isRevolver = w === 12;
  const isDoubleBarrel = w === 14;
  const isBullpup = isBullpupWeapon(w);
  const usesWireStock = w === 3 || w === 13 || w === 17;
  const usesStickMag = w === 3 || w === 9 || w === 13;
  const usesForegrip = w === 8 || w === 9 || w === 13 || w === 16;

  G.scale.z = d[0];

  // Receiver & barrel layout
  q.body.visible = true;
  q.upper.visible = true;
  if (q.revolverCylinder) {
    q.revolverCylinder.visible = isRevolver;
  }
  q.barrel.visible = !isDoubleBarrel;
  q.barrel.position.set(0, 0.025, isRevolver ? -0.34 : -0.47);
  q.barrel.scale.set(
    w === 11 ? 1.28 : isRevolver ? 1.1 : 1,
    w === 11 ? 1.28 : isRevolver ? 1.1 : 1,
    isRevolver ? 0.65 : w === 4 ? 0.55 : w === 17 ? 0.62 : 1,
  );
  if (q.doubleBarrels) {
    q.doubleBarrels.visible = isDoubleBarrel;
  }

  // Magazines (bullpups place mag behind pistol grip; revolver & shotguns hide box mag)
  const hideMag = isRevolver || isShotgun;
  q.mag.visible = !hideMag && !usesStickMag;
  if (q.mag.visible) {
    if (isSidearm) {
      q.mag.position.set(0, -0.135, 0.14);
      q.mag.scale.set(0.82, 0.34, 0.72);
      q.mag.rotation.x = 0.2;
    } else {
      q.mag.position.set(0, -0.155, isBullpup ? 0.25 : w === 15 ? -0.02 : -0.05);
      q.mag.scale.set(1, w === 15 ? 0.28 : d[1], 1);
      q.mag.rotation.x = w === 2 || w === 8 || w === 17 ? -0.34 : 0;
    }
  }
  if (q.umpMag) {
    q.umpMag.visible = !hideMag && usesStickMag;
    q.umpMag.position.set(0, -0.155, -0.05);
    q.umpMag.scale.set(1, d[1], 1);
    q.umpMag.rotation.x = w === 9 ? 0.15 : 0.04;
  }

  // Stocks: folding wire skeleton stock vs full solid stock
  const hasStock = Boolean(d[2]);
  q.stock.visible = hasStock && !usesWireStock;
  q.stock.scale.set(1, w === 14 ? 0.92 : 1, w === 16 ? 0.66 : 1);
  if (q.buttpad) {
    q.buttpad.visible = hasStock && !usesWireStock;
    q.buttpad.scale.set(1, 1, 1);
    q.buttpad.position.z = w === 16 ? 0.45 : 0.545;
  }
  if (q.wireStock) {
    q.wireStock.visible = hasStock && usesWireStock;
    q.wireStock.scale.set(1, 1, w === 13 ? 1.08 : 0.95);
  }

  // Optics
  q.scope.visible = Boolean(d[3]);
  q.scope.scale.set(1, 1, 1);
  if (q.holo) {
    q.holo.visible = !d[3] && !isSidearm;
    q.holo.scale.set(1, 1, 1);
  }

  // Handguard, grip & foregrip
  q.hand.visible = !isSidearm;
  q.hand.scale.set(1, isDoubleBarrel ? 0.78 : 1, isDoubleBarrel ? 0.78 : w === 17 ? 0.76 : 1);
  const prof = WEAPON_DEFAULT_PROFILES[w] || WEAPON_DEFAULT_PROFILES[0];
  q.grip.material = prof.gripUsesFurniture ? G.furnitureMat : A.polymerMat;
  if (q.foregrip) {
    q.foregrip.visible = usesForegrip;
  }

  // Rails, gas system, sights, shotgun lever & sniper bipod legs
  if (q.gasBlock) q.gasBlock.visible = !isSidearm && !isShotgun && !isBullpup;
  if (q.gasTube) q.gasTube.visible = !isSidearm && !isShotgun && !isBullpup;
  q.lever.visible = isShotgun;
  q.bipod.visible = isSniper;
  if (q.bipodLegs) {
    q.bipodLegs.visible = isSniper;
  }
  q.rail.visible = !isSidearm && !isShotgun;
  q.rail.scale.z = w === 16 ? 1.24 : w === 17 ? 0.75 : 1;
  if (q.energyRail) {
    q.energyRail.visible = Boolean(q.energyStrip?.visible) && !isSidearm && !isShotgun;
  }
  if (q.fs) {
    q.fs.visible = w !== 0 && !isSniper;
    q.fs.position.set(0, 0.068, isRevolver ? -0.44 : isSidearm ? -0.42 : -0.64);
  }
  if (q.triangleFs) {
    q.triangleFs.visible = w === 0;
  }
  if (q.muzzleBrake) {
    q.muzzleBrake.visible = !isSidearm && !isDoubleBarrel;
    q.muzzleBrake.scale.set(
      w === 11 ? 1.45 : w === 17 ? 1.22 : 1,
      w === 11 ? 1.35 : w === 17 ? 1.22 : 1,
      w === 11 ? 1.38 : 1,
    );
  }
}

export function setGunAttachments(
  G: GunGroup,
  w: number,
  opts: {
    scopeVariant?: HoloScopeType;
    stockLevel?: AttachmentTier;
    magLevel?: AttachmentTier;
    silencer?: boolean;
  },
): void {
  if (w < 0) {
    G.visible = false;
    return;
  }
  const d = GUN_DIMENSIONS[w] || GUN_DIMENSIONS[0];
  const q = G.parts;
  const sv = opts.scopeVariant ?? 0;
  const st = opts.stockLevel ?? 0;
  const mg = opts.magLevel ?? 0;
  const isSidearm = isSidearmPistolWeapon(w);
  const isShotgun = isShotgunWeapon(w);
  const usesWireStock = w === 3 || w === 13 || w === 17;

  if (q.sil) {
    q.sil.visible = Boolean(opts.silencer) && canWeaponUseSilencer(w);
  }

  // Stock geometry scaling
  if (d[2]) {
    if (usesWireStock && q.wireStock) {
      q.wireStock.visible = true;
      q.wireStock.scale.set(1, 1 + st * 0.06, 0.95 + st * 0.12);
    } else {
      q.stock.visible = true;
      q.stock.scale.set(1 + st * 0.08, 1 + st * 0.07, (w === 16 ? 0.66 : 0.9) + st * 0.14);
      if (q.buttpad) {
        q.buttpad.visible = true;
        q.buttpad.scale.set(1 + st * 0.1, 1 + st * 0.08, 1);
      }
    }
  }

  // Magazine capacity scaling (Nv.3 widens into dual-drum magazine on rifles/SMGs)
  if (!isSidearm && !isShotgun) {
    if (q.umpMag && q.umpMag.visible) {
      q.umpMag.scale.set(mg >= 3 ? 1.85 : 1 + mg * 0.12, d[1] * (1 + mg * 0.15), mg >= 3 ? 1.2 : 1 + mg * 0.08);
    } else if (q.mag.visible) {
      const baseY = w === 15 ? 0.28 : d[1];
      q.mag.scale.set(mg >= 3 && w !== 15 ? 2.15 : 1 + mg * 0.14, baseY * (1 + mg * 0.15), mg >= 3 && w !== 15 ? 1.25 : 1 + mg * 0.08);
    }
  }

  // Holographic sight & sniper / FLIR thermal 4x & 8x optics
  if (isSniperWeapon(w)) {
    q.scope.visible = true;
    q.scope.scale.set(
      sv === 5 ? 1.24 : sv === 4 ? 1.16 : 1.0,
      sv === 5 ? 1.24 : sv === 4 ? 1.16 : 1.0,
      sv === 5 ? 1.38 : sv === 4 ? 1.2 : 1.0,
    );
    if (q.holo) q.holo.visible = false;
  } else if ((sv === 4 || sv === 5) && !isSidearm) {
    q.scope.visible = true;
    q.scope.scale.set(
      sv === 5 ? 1.16 : 1.04,
      sv === 5 ? 1.16 : 1.04,
      sv === 5 ? 1.28 : 1.08,
    );
    if (q.holo) q.holo.visible = false;
  } else if (sv >= 1 && !isSidearm) {
    q.scope.visible = false;
    if (q.holo) {
      q.holo.visible = true;
      const sc = sv === 3 ? 1.26 : sv === 2 ? 1.15 : 1.0;
      q.holo.scale.set(sc, sc * 0.96, sv === 3 ? 1.32 : 1.05);
    }
    if (G.holoDotMat) {
      G.holoDotMat.color.setHex(HOLO_SCOPES[sv]?.lensHex ?? 0xef4444);
    }
  } else {
    q.scope.visible = Boolean(d[3]);
    if (q.holo) q.holo.visible = false;
  }
}

export function applyWeaponSkin(gun: GunGroup, weaponIndex: number, skinIndex: number): void {
  if (weaponIndex < 0) {
    gun.visible = false;
    return;
  }
  const prof = WEAPON_DEFAULT_PROFILES[weaponIndex] || WEAPON_DEFAULT_PROFILES[0];
  const q = WEAPON_SKINS[skinIndex] || WEAPON_SKINS[0];
  const isDefaultSkin = !skinIndex || skinIndex === 0;

  // Receiver material: per-weapon authentic metal/finish on Padrão, or WEAPON_SKINS[skinIndex] PBR finish
  const rFinish = isDefaultSkin ? prof.receiverFinish : q.finish;
  const rHex = isDefaultSkin ? prof.receiverHex : q.c;
  const pbr = getWeaponPBRMaps(rFinish, rHex);
  if (gun.mat.map !== pbr.map) {
    const hadMap = Boolean(gun.mat.map);
    gun.mat.map = pbr.map;
    gun.mat.normalMap = pbr.normalMap;
    gun.mat.roughnessMap = pbr.roughnessMap;
    gun.mat.metalnessMap = pbr.metalnessMap;
    if (!hadMap) gun.mat.needsUpdate = true;
  }
  gun.mat.color.setHex(0xffffff);
  const effMt = isDefaultSkin ? prof.receiverMetal : q.mt;
  gun.mat.roughness = effMt > 0.72 || q.isGlowing ? 0.88 : 1.0;
  gun.mat.metalness = 1.0;
  const normalPower = rFinish === 'carbon' || rFinish === 'damascus' || rFinish === 'uru' ? 1.12 : 0.96;
  gun.mat.normalScale.set(normalPower, normalPower);
  gun.mat.envMapIntensity = effMt > 0.72 || q.isGlowing ? 1.18 : 0.92;
  gun.mat.emissive.setHex(isDefaultSkin ? 0 : q.em || 0);
  gun.mat.emissiveIntensity = !isDefaultSkin && q.isGlowing ? 0.18 : !isDefaultSkin && q.em ? 0.1 : 0;

  // Two-tone furniture material (stock, handguard, wood/sage/FDE grip)
  let fFinish = prof.furnitureFinish;
  let fHex = prof.furnitureHex;
  let fMt = prof.furnitureMetal;
  if (!isDefaultSkin) {
    if (q.finish === 'wood') {
      fFinish = 'wood';
      fHex = 0x9e5e34;
      fMt = 0.04;
      // Contrast steel receiver against wood furniture on "Madeira & Aço" skin
      const steelPbr = getWeaponPBRMaps('matte', 0x3b424c);
      const hadSteelMap = Boolean(gun.mat.map);
      gun.mat.map = steelPbr.map;
      gun.mat.normalMap = steelPbr.normalMap;
      gun.mat.roughnessMap = steelPbr.roughnessMap;
      gun.mat.metalnessMap = steelPbr.metalnessMap;
      if (!hadSteelMap) gun.mat.needsUpdate = true;
    } else if (q.finish === 'fde' || q.finish === 'camo') {
      fFinish = q.finish;
      fHex = q.c;
      fMt = 0.15;
    } else if (q.finish === 'gold' || q.finish === 'chrome') {
      fFinish = prof.furnitureFinish === 'wood' ? 'wood' : 'carbon';
      fHex = prof.furnitureFinish === 'wood' ? prof.furnitureHex : 0x1d222b;
      fMt = prof.furnitureFinish === 'wood' ? 0.04 : 0.35;
    } else {
      fFinish = 'carbon';
      fHex = 0x1d222b;
      fMt = 0.38;
    }
  }
  const fPbr = getWeaponPBRMaps(fFinish, fHex);
  if (gun.furnitureMat.map !== fPbr.map) {
    const hadFurnMap = Boolean(gun.furnitureMat.map);
    gun.furnitureMat.map = fPbr.map;
    gun.furnitureMat.normalMap = fPbr.normalMap;
    gun.furnitureMat.roughnessMap = fPbr.roughnessMap;
    gun.furnitureMat.metalnessMap = fPbr.metalnessMap;
    if (!hadFurnMap) gun.furnitureMat.needsUpdate = true;
  }
  gun.furnitureMat.color.setHex(0xffffff);
  gun.furnitureMat.roughness = fFinish === 'wood' ? 0.92 : 0.98;
  gun.furnitureMat.metalness = Math.max(0.05, fMt);
  gun.furnitureMat.emissive.setHex(!isDefaultSkin && q.isGlowing ? q.em || 0 : 0);
  gun.furnitureMat.emissiveIntensity = !isDefaultSkin && q.isGlowing ? 0.08 : 0;

  const glowHex = q.glowColor ?? q.em ?? q.c;
  const showGlow = !isDefaultSkin && Boolean(q.isGlowing);
  const isEvo = !isDefaultSkin && Boolean(q.isEvo || q.effectType);
  gun.glowMat.color.setHex(glowHex);
  gun.glowMat.emissive.setHex(glowHex);
  // HDR emissive intensity (> 1.28 crosses Unity HDRP Selective Bloom threshold cleanly!)
  gun.glowMat.emissiveIntensity = isEvo ? 2.15 : showGlow ? 1.18 : 0;
  for (const gp of gun.glowParts) {
    gp.visible = showGlow || isEvo;
  }
  if (gun.fxGroup) {
    gun.fxGroup.visible = isEvo || showGlow;
  }

  // Toggle animated Fire, Ice, Sparkling Diamond, and Glowing Dragon 3D attachments
  const eff = !isDefaultSkin ? q.effectType : undefined;
  const isRoyaleFire = eff === 'royale_inferno' || Boolean(q.isRoyaleLegendary);
  const showFire =
    isRoyaleFire || eff === 'fire_flame' || eff === 'dragon_fire' || (!isDefaultSkin && q.finish === 'fire');
  const showIce = eff === 'frost_crystals' || (!isDefaultSkin && q.finish === 'ice');
  const showDiamond = eff === 'diamond_sparkle' || (!isDefaultSkin && q.finish === 'diamond');
  const showDragon = eff === 'dragon_lights' || eff === 'dragon_fire' || (!isDefaultSkin && q.finish === 'dragon');

  if (gun.fireAuraGroup) {
    gun.fireAuraGroup.visible = showFire;
    gun.fireAuraGroup.scale.setScalar(isRoyaleFire ? 1.18 : 1.0);
    if (showFire && gun.fireAuraMat) {
      gun.fireAuraMat.uniforms.uColorOuter.value.setHex(isRoyaleFire ? 0xff4500 : glowHex);
      gun.fireAuraMat.uniforms.uColorCore.value.setHex(
        isRoyaleFire ? 0xfff3b0 : eff === 'dragon_fire' ? 0xfde047 : 0xfff7ed,
      );
    }
  }
  if (gun.iceCrystalGroup) {
    gun.iceCrystalGroup.visible = showIce;
  }
  if (gun.diamondSparkleGroup) {
    gun.diamondSparkleGroup.visible = showDiamond;
  }
  if (gun.dragonRigGroup) {
    gun.dragonRigGroup.visible = showDragon;
    if (showDragon && gun.dragonLightMat) {
      gun.dragonLightMat.color.setHex(glowHex);
    }
  }

  if (gun.muzzleFlashMat) {
    gun.muzzleFlashMat.color.setHex(!isDefaultSkin ? (q.muzzleColor ?? (showGlow ? glowHex : 0xffd54f)) : 0xffd54f);
    gun.muzzleFlashMat.color.multiplyScalar(isRoyaleFire ? 2.2 : isEvo ? 1.85 : 1.45);
  }
  setGunDimensions(gun, weaponIndex);
}

let _sharedEvoShardGeo: THREE.OctahedronGeometry | null = null;
let _sharedEvoHaloGeo: THREE.TorusGeometry | null = null;
let _sharedFlameBladeGeo: THREE.PlaneGeometry | null = null;
let _sharedIceSpikeGeo: THREE.ConeGeometry | null = null;
let _sharedIceCrystalMat: THREE.MeshPhysicalMaterial | null = null;
let _sharedDiamondStarGeo: THREE.OctahedronGeometry | null = null;
let _sharedDiamondSparkleMat: THREE.MeshBasicMaterial | null = null;
let _sharedDragonEyeGeo: THREE.SphereGeometry | null = null;
let _sharedDragonWingGeo: THREE.BufferGeometry | null = null;

function getSharedEvoShardGeo(): THREE.OctahedronGeometry {
  if (!_sharedEvoShardGeo) {
    _sharedEvoShardGeo = new THREE.OctahedronGeometry(0.032, 0);
    _sharedEvoShardGeo.userData.sharedAsset = true;
  }
  return _sharedEvoShardGeo;
}

function getSharedEvoHaloGeo(): THREE.TorusGeometry {
  if (!_sharedEvoHaloGeo) {
    _sharedEvoHaloGeo = new THREE.TorusGeometry(0.098, 0.008, 6, 24);
    _sharedEvoHaloGeo.userData.sharedAsset = true;
  }
  return _sharedEvoHaloGeo;
}

function getSharedFlameBladeGeo(): THREE.PlaneGeometry {
  if (!_sharedFlameBladeGeo) {
    _sharedFlameBladeGeo = new THREE.PlaneGeometry(0.24, 0.2, 1, 6);
    _sharedFlameBladeGeo.translate(0, 0.06, 0);
    _sharedFlameBladeGeo.userData.sharedAsset = true;
  }
  return _sharedFlameBladeGeo;
}

function getSharedIceSpikeGeo(): THREE.ConeGeometry {
  if (!_sharedIceSpikeGeo) {
    _sharedIceSpikeGeo = new THREE.ConeGeometry(0.026, 0.115, 5);
    _sharedIceSpikeGeo.userData.sharedAsset = true;
  }
  return _sharedIceSpikeGeo;
}

function getSharedIceCrystalMat(): THREE.MeshPhysicalMaterial {
  if (!_sharedIceCrystalMat) {
    _sharedIceCrystalMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.75,
      roughness: 0.1,
      metalness: 0.15,
      transparent: true,
      opacity: 0.84,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    _sharedIceCrystalMat.userData.sharedAsset = true;
  }
  return _sharedIceCrystalMat;
}

function getSharedDiamondStarGeo(): THREE.OctahedronGeometry {
  if (!_sharedDiamondStarGeo) {
    _sharedDiamondStarGeo = new THREE.OctahedronGeometry(0.036, 0);
    _sharedDiamondStarGeo.scale(1.0, 1.45, 0.35);
    _sharedDiamondStarGeo.userData.sharedAsset = true;
  }
  return _sharedDiamondStarGeo;
}

function getSharedDiamondSparkleMat(): THREE.MeshBasicMaterial {
  if (!_sharedDiamondSparkleMat) {
    _sharedDiamondSparkleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    _sharedDiamondSparkleMat.userData.sharedAsset = true;
  }
  return _sharedDiamondSparkleMat;
}

function getSharedDragonEyeGeo(): THREE.SphereGeometry {
  if (!_sharedDragonEyeGeo) {
    _sharedDragonEyeGeo = new THREE.SphereGeometry(0.014, 7, 6);
    _sharedDragonEyeGeo.userData.sharedAsset = true;
  }
  return _sharedDragonEyeGeo;
}

function getSharedDragonWingGeo(): THREE.BufferGeometry {
  if (!_sharedDragonWingGeo) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(-0.18, 0.09);
    shape.lineTo(-0.13, 0.02);
    shape.lineTo(-0.22, -0.03);
    shape.lineTo(-0.1, -0.05);
    shape.lineTo(-0.04, -0.11);
    shape.closePath();
    _sharedDragonWingGeo = new THREE.ShapeGeometry(shape);
    _sharedDragonWingGeo.userData.sharedAsset = true;
  }
  return _sharedDragonWingGeo;
}

function createAnimatedFlameShaderMat(outerHex: number, coreHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uColorOuter: { value: new THREE.Color(outerHex) },
      uColorCore: { value: new THREE.Color(coreHex) },
    },
    vertexShader: `
      precision mediump float;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = sin(uTime * 8.5 + uv.y * 5.0 + position.x * 9.0) * 0.024 * uv.y;
        p.x += sway;
        p.z += cos(uTime * 7.2 + uv.y * 4.2) * 0.018 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      precision mediump float;
      uniform float uTime;
      uniform vec3 uColorOuter;
      uniform vec3 uColorCore;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec2 uv = vUv;
        float cx = abs(uv.x - 0.5) * 2.0;
        float n1 = noise(vec2(uv.x * 4.5, uv.y * 3.8 - uTime * 4.2));
        float n2 = noise(vec2(uv.x * 9.0 + 2.1, uv.y * 6.5 - uTime * 6.8));
        float turb = n1 * 0.65 + n2 * 0.35;
        float taper = mix(0.95, 0.14, pow(uv.y, 1.15));
        float shape = smoothstep(taper, taper - 0.32, cx + (turb - 0.5) * 0.52);
        float vertical = smoothstep(0.0, 0.16, uv.y) * smoothstep(1.0, 0.28, uv.y + (turb - 0.45) * 0.35);
        float alpha = clamp(shape * vertical, 0.0, 1.0);
        if (alpha < 0.03) discard;
        float core = smoothstep(0.35, 0.92, alpha * (1.0 - uv.y * 0.55));
        vec3 col = mix(uColorOuter, uColorCore, core) * 1.65;
        gl_FragColor = vec4(col, alpha * 0.92);
      }
    `,
  });
}

export function updateWeaponGlow(
  gun: GunGroup | undefined | null,
  timeSec: number,
  skinIndex: number,
  evoLevel = 7,
): void {
  if (!gun || !gun.visible) return;
  const q = WEAPON_SKINS[skinIndex];
  if (!q || (!q.isGlowing && !q.effectType && !q.isEvo)) return;

  const isEvo = Boolean(q.isEvo || q.effectType);
  const clampedEvo = Math.max(1, Math.min(7, Math.round(evoLevel)));
  const evoNorm = (clampedEvo - 1) / 6; // 0.0 at Nv.1 -> 1.0 at Nv.7
  const speed = (q.pulseSpeed ?? 2.8) * (isEvo ? 0.78 + evoNorm * 0.58 : 1.0);
  const wave = 0.5 + 0.5 * Math.sin(timeSec * speed);
  const doubleWave = 0.5 + 0.5 * Math.sin(timeSec * speed * 1.9 + 0.8);

  // True Unity HDRP emissive scaling: Evo Nv.3+ breaks the 1.25 bloom threshold for glowing energy!
  if (isEvo) {
    gun.mat.emissiveIntensity = 0.22 + evoNorm * 0.42 + wave * (0.18 + evoNorm * 0.24);
    gun.glowMat.emissiveIntensity = 1.24 + evoNorm * 1.55 + wave * (0.36 + evoNorm * 0.52);
  } else {
    gun.mat.emissiveIntensity = 0.16 + wave * 0.18;
    gun.glowMat.emissiveIntensity = 0.92 + wave * 0.54;
  }

  // 1. Animated Fire Flame Shader tick (extra blazing intensity for Dimas Royale Legendary skins)
  if (gun.fireAuraGroup?.visible && gun.fireAuraMat) {
    const isRoyale = q.effectType === 'royale_inferno' || Boolean(q.isRoyaleLegendary);
    gun.fireAuraMat.uniforms.uTime.value = isRoyale ? timeSec * 1.28 : timeSec;
    if (isRoyale) {
      const flicker = 1.12 + 0.14 * Math.sin(timeSec * 11.5);
      gun.fireAuraGroup.scale.set(1.15, flicker * 1.15, 1.15);
    }
  }

  // 2. Animated Ice Crystal hover & glacial shimmer
  if (gun.iceCrystalGroup?.visible && gun.iceCrystalNodes) {
    for (let i = 0; i < gun.iceCrystalNodes.length; i++) {
      const sp = gun.iceCrystalNodes[i];
      const ph = (sp.userData._icePhase as number) || 0;
      const baseY = (sp.userData._iceBaseY as number) || 0.08;
      sp.position.y = baseY + Math.sin(timeSec * 3.1 + ph) * 0.008;
      const sc = 0.92 + 0.16 * (0.5 + 0.5 * Math.sin(timeSec * 4.2 + ph));
      sp.scale.set(sc, sc * 1.08, sc);
    }
  }

  // 3. Sparkling Diamond intense 4-point star-glint twinkle
  if (gun.diamondSparkleGroup?.visible && gun.diamondSparkles) {
    for (let i = 0; i < gun.diamondSparkles.length; i++) {
      const st = gun.diamondSparkles[i];
      const ph = (st.userData._spPhase as number) || 0;
      const flash = Math.pow(Math.max(0, Math.sin(timeSec * 5.6 + ph)), 3.0);
      const sc = 0.18 + flash * 1.45;
      st.scale.setScalar(sc);
      st.rotation.z = timeSec * 2.4 + ph;
      st.rotation.y = timeSec * 3.2 - ph;
    }
  }

  // 4. Glowing Dragon Lights wing-flare & radiant pulse
  if (gun.dragonRigGroup?.visible) {
    if (gun.dragonWings) {
      const flap = Math.sin(timeSec * 4.8) * 0.18;
      gun.dragonWings[0].rotation.z = 0.52 + flap;
      gun.dragonWings[1].rotation.z = -0.52 - flap;
    }
    if (gun.dragonLightMat) {
      gun.dragonLightMat.opacity = 0.68 + doubleWave * 0.32;
    }
  }

  if (gun.fxGroup && gun.fxGroup.visible && gun.fxNodes) {
    const orbitRadius = 0.092 + evoNorm * 0.044;
    for (let i = 0; i < gun.fxNodes.length; i++) {
      const node = gun.fxNodes[i];
      const reqTier = (node.userData._fxTier as number) || 1;
      node.visible = isEvo ? clampedEvo >= reqTier : i < 2;
      if (!node.visible) continue;

      if (i < 6) {
        const helixDir = i % 2 === 0 ? 1 : -1;
        const ang = timeSec * (speed * (0.85 + (i % 3) * 0.14)) * helixDir + (node.userData._fxPhase || 0);
        const r = orbitRadius * (i >= 4 ? 1.22 : 1.0);
        node.position.set(
          Math.cos(ang) * r,
          0.032 + Math.sin(ang * 2.0) * (0.028 + evoNorm * 0.018),
          -0.12 - (i % 3) * 0.21 + Math.sin(ang) * 0.045,
        );
        node.rotation.y = ang * 1.8;
        node.rotation.x = ang * 1.1;
        const shardScale = 0.68 + evoNorm * 0.56 + wave * 0.28;
        node.scale.setScalar(shardScale);
      } else {
        const ringIdx = i - 6; // 0 = haloA, 1 = haloB, 2 = muzzleHalo
        const dir = ringIdx % 2 === 0 ? 1 : -1;
        node.rotation.z = timeSec * speed * (0.85 + ringIdx * 0.25) * dir;
        node.rotation.x = Math.sin(timeSec * speed * 0.55 + i) * (0.18 + evoNorm * 0.16);
        const baseScale = ringIdx === 0 ? 1.0 : ringIdx === 1 ? 0.84 : 0.68;
        const pulseScale = baseScale * (0.88 + evoNorm * 0.24 + doubleWave * 0.1);
        node.scale.setScalar(pulseScale);
      }
    }
  }
}

function buildLeafCardsMesh(cards: [THREE.BufferGeometry, number][]): THREE.Mesh | null {
  if (!cards.length) return null;
  let vertCount = 0;
  let idxCount = 0;
  for (const [g] of cards) {
    vertCount += g.attributes.position.count;
    idxCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vertCount * 3);
  const norm = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const col = new Float32Array(vertCount * 3);
  const idx = new Uint32Array(idxCount);
  let vOffset = 0;
  let iOffset = 0;
  for (const [g, hex] of cards) {
    const pc = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, vOffset * 3);
    norm.set(g.attributes.normal.array as Float32Array, vOffset * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array as Float32Array, vOffset * 2);
    _color.setHex(hex);
    for (let i = 0; i < pc; i++) _color.toArray(col, (vOffset + i) * 3);
    if (g.index) {
      const arr = g.index.array;
      for (let i = 0; i < arr.length; i++) idx[iOffset + i] = arr[i] + vOffset;
      iOffset += arr.length;
    } else {
      for (let i = 0; i < pc; i++) idx[iOffset + i] = vOffset + i;
      iOffset += pc;
    }
    vOffset += pc;
    g.dispose();
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geom.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(
    geom,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: getGhillieLeafTex(),
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildCharacter(s: CharacterLook): CharacterGroup {
  const g = new THREE.Group() as CharacterGroup;
  const lod0Group = new THREE.Group();
  const lod1Group = new THREE.Group();
  const lod2Group = new THREE.Group();
  lod1Group.visible = false;
  lod2Group.visible = false;
  g.add(lod0Group, lod1Group, lod2Group);
  g.lod0Group = lod0Group;
  g.lod1Group = lod1Group;
  g.lod2Group = lod2Group;
  g.lodLevel = 0;

  // Dedicated 3D Cartoon Bean Hero ("Zé Paz": yellow bean body, spiky purple mohawk, half-lidded eyes, lavender lips, cyan shorts)
  if (s.cartoonBean) {
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42, metalness: 0.04 });
    const yellowShadeMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.48, metalness: 0.04 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.45, metalness: 0.08 });
    const hairTipMat = new THREE.MeshStandardMaterial({ color: 0xc084fc, roughness: 0.4, metalness: 0.08 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.52, metalness: 0.05 });
    const shortsTrimMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55, metalness: 0.06 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.02 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.1 });
    const lipMat = new THREE.MeshStandardMaterial({ color: 0xd8b4fe, roughness: 0.38, metalness: 0.04 });

    const upperBody = new THREE.Group();
    upperBody.position.set(0, 0.895, 0);

    // Rounded yellow bean torso (pelvis up to chest)
    const beanBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.62, 10, 18), yellowMat);
    beanBody.position.set(0, 0.45, 0);
    beanBody.scale.set(1.04, 1.0, 0.92);
    beanBody.castShadow = true;
    beanBody.receiveShadow = true;
    upperBody.add(beanBody);

    // Sky-blue shorts wrapping waist & hips with dark waistband and drawstring cords
    const shortsPelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.345, 0.34, 18), shortsMat);
    shortsPelvis.position.set(0, 0.14, 0);
    shortsPelvis.scale.set(1.04, 1, 0.93);
    shortsPelvis.castShadow = true;
    shortsPelvis.receiveShadow = true;
    upperBody.add(shortsPelvis);

    const waistBand = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.036, 8, 20), shortsTrimMat);
    waistBand.rotation.x = Math.PI / 2;
    waistBand.position.set(0, 0.30, 0);
    waistBand.scale.set(1.04, 0.93, 1);
    upperBody.add(waistBand);

    // Twin front drawstrings hanging at waist center (-Z is forward)
    for (const dx of [-0.045, 0.045]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), darkMat);
      cord.position.set(dx, 0.21, -0.305);
      cord.rotation.z = dx > 0 ? -0.18 : 0.18;
      upperBody.add(cord);
    }

    // Head Group (seamless rounded top of the yellow bean + spiky purple mohawk + cool half-lidded eyes + wide lavender mouth)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.78, 0);

    const headCap = new THREE.Mesh(new THREE.SphereGeometry(0.315, 18, 14), yellowMat);
    headCap.position.set(0, 0.14, 0);
    headCap.scale.set(1.02, 1.08, 0.92);
    headCap.castShadow = true;
    headCap.receiveShadow = true;
    headGroup.add(headCap);

    // 4 spiky lavender-purple mohawk hair crests on top crown
    const spikes: Array<[number, number, number, number, number, number]> = [
      [0, 0.50, -0.09, 0.10, 0.26, -0.32],
      [0, 0.52, 0.02, 0.11, 0.29, -0.05],
      [0, 0.48, 0.13, 0.095, 0.24, 0.24],
      [-0.08, 0.45, -0.03, 0.075, 0.20, -0.15],
      [0.08, 0.45, -0.03, 0.075, 0.20, -0.15],
    ];
    spikes.forEach(([sx, sy, sz, rad, ht, rx], idx) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(rad, ht, 7), idx % 2 === 0 ? hairMat : hairTipMat);
      sp.position.set(sx, sy, sz);
      sp.rotation.x = rx;
      sp.rotation.z = sx < 0 ? 0.28 : sx > 0 ? -0.28 : 0;
      sp.castShadow = true;
      headGroup.add(sp);
    });

    // Cool half-lidded cartoon eyes (facing -Z)
    for (const side of [-1, 1]) {
      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), whiteMat);
      eyeWhite.position.set(side * 0.105, 0.18, -0.245);
      eyeWhite.scale.set(0.92, 1.16, 0.52);
      headGroup.add(eyeWhite);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), darkMat);
      pupil.position.set(side * 0.102, 0.165, -0.288);
      pupil.scale.set(1, 1.05, 0.55);
      headGroup.add(pupil);

      // Heavy half-lidded yellow eyelid angled slightly for laid-back vibe
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.08, 0.075), yellowShadeMat);
      lid.position.set(side * 0.105, 0.245, -0.268);
      lid.rotation.z = side * -0.08;
      headGroup.add(lid);
    }

    // Wide flat lavender cartoon mouth
    const mouthBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.056, 0.052), lipMat);
    mouthBase.position.set(0, 0.035, -0.275);
    headGroup.add(mouthBase);
    const mouthLine = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.014, 0.058), darkMat);
    mouthLine.position.set(0, 0.036, -0.277);
    headGroup.add(mouthLine);

    upperBody.add(headGroup);

    // Thin articulated yellow Right Arm + weapon mount (0% torso clipping)
    const rightArm = new THREE.Group();
    rightArm.position.set(0.37, 0.56, 0);
    const rShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), yellowMat);
    const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.28, 10), yellowMat);
    rUpper.position.set(-0.02, -0.14, -0.04);
    rUpper.rotation.x = 0.25;
    const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.042, 0.28, 10), yellowMat);
    rFore.position.set(-0.05, -0.22, -0.18);
    rFore.rotation.x = 1.12;
    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), yellowShadeMat);
    rHand.position.set(-0.07, -0.24, -0.32);
    // Peace-sign fingers tucked cleanly on right hand
    const f1 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.013, 0.095, 6), yellowMat);
    f1.position.set(-0.09, -0.18, -0.35);
    f1.rotation.z = 0.22;
    const f2 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.013, 0.095, 6), yellowMat);
    f2.position.set(-0.05, -0.18, -0.35);
    f2.rotation.z = -0.22;
    rightArm.add(rShoulder, rUpper, rFore, rHand, f1, f2);

    const gun = buildWeapon();
    gun.position.set(-0.07, -0.14, -0.44);
    gun.scale.setScalar(0.88);
    rightArm.add(gun);
    upperBody.add(rightArm);

    // Thin articulated yellow Left Arm
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.37, 0.56, 0);
    const lShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), yellowMat);
    const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.28, 10), yellowMat);
    lUpper.position.set(0, -0.14, -0.02);
    const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.042, 0.26, 10), yellowMat);
    lFore.position.set(0.02, -0.39, -0.10);
    lFore.rotation.x = 0.36;
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), yellowShadeMat);
    lHand.position.set(0.02, -0.53, -0.17);
    leftArm.add(lShoulder, lUpper, lFore, lHand);
    upperBody.add(leftArm);

    lod0Group.add(upperBody);
    g.upperBody = upperBody;
    g.headGroup = headGroup;
    g.rightArm = rightArm;
    g.leftArm = leftArm;
    g.gun = gun;

    // Articulated Legs: sky-blue shorts cuffs -> yellow cartoon legs -> rounded cartoon yellow feet
    const shins: THREE.Group[] = [];
    const feet: THREE.Group[] = [];
    g.legs = [-0.155, 0.155].map((lx) => {
      const lg = new THREE.Group();
      lg.position.set(lx, 0.88, 0);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.128, 0.24, 12), shortsMat);
      cuff.position.set(0, -0.10, 0);
      cuff.castShadow = true;
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.30, 10), yellowMat);
      thigh.position.set(0, -0.32, 0);
      thigh.castShadow = true;
      lg.add(cuff, thigh);

      const sg = new THREE.Group();
      sg.position.set(0, -0.45, 0);
      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.34, 10), yellowMat);
      calf.position.set(0, -0.16, 0);
      calf.castShadow = true;
      sg.add(calf);

      const fg = new THREE.Group();
      fg.position.set(0, -0.32, 0);
      const footMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.13, 6, 10), yellowShadeMat);
      footMesh.rotation.x = Math.PI / 2;
      footMesh.position.set(0, -0.045, -0.055);
      footMesh.castShadow = true;
      fg.add(footMesh);
      sg.add(fg);
      feet.push(fg);

      lg.add(sg);
      shins.push(sg);
      lod0Group.add(lg);
      return lg;
    });
    g.shins = shins;
    g.feet = feet;

    // Lightweight LOD1 & LOD2 proxies for Zé Paz
    const proxyMat = getLodProxyMat();
    const l1Parts: [THREE.BufferGeometry, number][] = [
      [new THREE.CapsuleGeometry(0.31, 0.86, 5, 8).translate(0, 1.42, 0), 0xfacc15],
      [new THREE.CylinderGeometry(0.32, 0.34, 0.34, 8).translate(0, 1.02, 0), 0x38bdf8],
      [new THREE.ConeGeometry(0.11, 0.28, 5).translate(0, 2.15, 0), 0xa855f7],
    ];
    const lod1Body = new THREE.Mesh(mergeColorPartsRaw(l1Parts), proxyMat);
    lod1Group.add(lod1Body);
    const legGeo = getLodSimpleLegGeo();
    const lod1LegMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 });
    g.lod1Legs = [-0.155, 0.155].map((lx) => {
      const lm = new THREE.Mesh(legGeo, lod1LegMat);
      lm.position.set(lx, 0.88, 0);
      lod1Group.add(lm);
      return lm;
    });
    const lod1Gun = new THREE.Mesh(getLodSimpleGunGeo(), proxyMat);
    lod1Gun.position.set(0.24, 1.2, -0.22);
    lod1Group.add(lod1Gun);
    g.lod1Gun = lod1Gun;

    const l2Parts: [THREE.BufferGeometry, number][] = [
      [new THREE.BoxGeometry(0.46, 0.72, 0.32).translate(0, 0.56, 0), 0x38bdf8],
      [new THREE.BoxGeometry(0.58, 0.96, 0.44).translate(0, 1.46, 0), 0xfacc15],
      [new THREE.BoxGeometry(0.24, 0.24, 0.30).translate(0, 2.08, 0), 0xa855f7],
    ];
    lod2Group.add(new THREE.Mesh(mergeColorPartsRaw(l2Parts), proxyMat));
    return g;
  }

  // Dedicated 3D Articulated Skeleton Warrior Hero ("Esqueleto Real" — full bone-white skull, open ribcage, spine, pelvis, paired forearm/shin bones, 5-finger skeletal hands holding weapons!)
  if (s.skeletonHero) {
    const boneMat = new THREE.MeshPhysicalMaterial({
      color: 0xeee9df,
      roughness: 0.46,
      metalness: 0.04,
      clearcoat: 0.14,
      clearcoatRoughness: 0.62,
    });
    const boneShadeMat = new THREE.MeshStandardMaterial({
      color: 0xc9c1b2,
      roughness: 0.64,
      metalness: 0.05,
    });
    const socketMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f17,
      roughness: 0.92,
      metalness: 0.04,
    });
    const eyeGlintMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.1,
    });

    const addBoneShaft = (
      parent: THREE.Object3D,
      a: [number, number, number],
      b: [number, number, number],
      rTop: number,
      rBot: number,
      mat: THREE.Material = boneMat,
    ) => {
      const va = new THREE.Vector3(a[0], a[1], a[2]);
      const vb = new THREE.Vector3(b[0], b[1], b[2]);
      const dir = vb.clone().sub(va);
      const len = dir.length();
      if (len < 0.001) return;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, 8), mat);
      shaft.position.copy(va).addScaledVector(dir, 0.5);
      shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      parent.add(shaft);
    };

    // Ground contact shadow disc planted at y = 0.008
    const skelShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.44, 18),
      new THREE.MeshBasicMaterial({
        map: getContactShadowTex(),
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    );
    skelShadow.rotation.x = -Math.PI / 2;
    skelShadow.position.y = 0.008;
    lod0Group.add(skelShadow);

    const upperBody = new THREE.Group();
    upperBody.position.set(0, 0.88, 0);

    // Sculpted Pelvis & Sacrum
    const sacrum = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.14, 7), boneShadeMat);
    sacrum.rotation.x = Math.PI;
    sacrum.position.set(0, 0.03, 0.04);
    sacrum.castShadow = true;
    upperBody.add(sacrum);

    for (const side of [-1, 1]) {
      const ilium = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), boneMat);
      ilium.scale.set(0.82, 0.92, 0.52);
      ilium.position.set(side * 0.125, 0.06, -0.01);
      ilium.rotation.z = side * -0.26;
      ilium.castShadow = true;
      upperBody.add(ilium);

      const hipCup = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.018, 6, 10), boneShadeMat);
      hipCup.position.set(side * 0.145, -0.01, 0);
      hipCup.rotation.y = Math.PI / 2;
      upperBody.add(hipCup);
    }
    const pubisBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.20, 7), boneMat);
    pubisBridge.rotation.z = Math.PI / 2;
    pubisBridge.position.set(0, -0.025, -0.045);
    upperBody.add(pubisBridge);

    // Articulated Spine (8 stacked vertebrae + dorsal processes)
    for (let v = 0; v < 8; v++) {
      const vy = 0.10 + v * 0.072;
      const vz = 0.042 - Math.sin((v / 7) * Math.PI) * 0.025;
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038 - v * 0.0012, 0.041 - v * 0.0012, 0.044, 9),
        v % 2 === 0 ? boneMat : boneShadeMat,
      );
      disc.position.set(0, vy, vz);
      disc.castShadow = true;
      upperBody.add(disc);

      const spinous = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.042, 5), boneShadeMat);
      spinous.rotation.x = Math.PI * 0.58;
      spinous.position.set(0, vy - 0.005, vz + 0.042);
      upperBody.add(spinous);
    }

    // Open Curved Ribcage (6 pairs of tubular bone ribs + central sternum + clavicles + scapulae)
    const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.25, 0.026), boneMat);
    sternum.position.set(0, 0.45, -0.118);
    sternum.rotation.x = 0.08;
    sternum.castShadow = true;
    upperBody.add(sternum);

    for (let r = 0; r < 6; r++) {
      const ry = 0.56 - r * 0.052;
      const rxScale = r === 0 ? 0.84 : r === 5 ? 0.78 : 1.06 - Math.abs(r - 2) * 0.06;
      const ribRad = 0.145 * rxScale;
      const ribArc = new THREE.Mesh(
        new THREE.TorusGeometry(ribRad, 0.0145, 7, 16, Math.PI * (r >= 4 ? 1.48 : 1.72)),
        r % 2 === 0 ? boneMat : boneShadeMat,
      );
      ribArc.rotation.x = Math.PI / 2 + 0.14;
      ribArc.rotation.z = -Math.PI * 0.36;
      ribArc.scale.set(1.14, 0.86, 1);
      ribArc.position.set(0, ry, -0.01);
      ribArc.castShadow = true;
      upperBody.add(ribArc);
    }

    // Clavicles & Scapulae
    for (const side of [-1, 1]) {
      addBoneShaft(upperBody, [side * 0.03, 0.585, -0.105], [side * 0.245, 0.595, -0.01], 0.017, 0.019, boneMat);
      const scapula = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.024), boneShadeMat);
      scapula.position.set(side * 0.125, 0.49, 0.095);
      scapula.rotation.y = side * 0.22;
      scapula.rotation.z = side * -0.16;
      scapula.castShadow = true;
      upperBody.add(scapula);
    }

    // Sculpted 3D Skull Group (cranium, brow ridge, cheekbones, dark eye sockets + spectral glint, nasal cavity, teeth & jaw)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.68, 0);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), boneMat);
    cranium.position.set(0, 0.175, 0.01);
    cranium.scale.set(0.94, 1.08, 1.06);
    cranium.castShadow = true;
    cranium.receiveShadow = true;
    headGroup.add(cranium);

    const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.036, 0.075), boneMat);
    browRidge.position.set(0, 0.19, -0.118);
    headGroup.add(browRidge);

    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), boneMat);
      cheek.position.set(side * 0.092, 0.112, -0.105);
      cheek.scale.set(0.95, 0.85, 0.85);
      headGroup.add(cheek);

      const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), socketMat);
      eyeSocket.position.set(side * 0.056, 0.15, -0.126);
      eyeSocket.scale.set(1.02, 0.92, 0.58);
      headGroup.add(eyeSocket);

      const eyeGlint = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), eyeGlintMat);
      eyeGlint.position.set(side * 0.056, 0.15, -0.144);
      headGroup.add(eyeGlint);
    }

    const nasalCavity = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.046, 4), socketMat);
    nasalCavity.position.set(0, 0.108, -0.146);
    headGroup.add(nasalCavity);

    const maxilla = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.068, 0.052, 12), boneMat);
    maxilla.position.set(0, 0.078, -0.092);
    headGroup.add(maxilla);

    const teethBack = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.04), socketMat);
    teethBack.position.set(0, 0.055, -0.132);
    headGroup.add(teethBack);

    for (let t = -2; t <= 2; t++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.026, 0.016), boneMat);
      tooth.position.set(t * 0.02, 0.057, -0.148);
      headGroup.add(tooth);
    }

    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.048, 0.115), boneShadeMat);
    jaw.position.set(0, 0.024, -0.088);
    jaw.castShadow = true;
    headGroup.add(jaw);

    upperBody.add(headGroup);

    // Articulated Skeletal Right Arm (shoulder -> humerus -> elbow -> radius & ulna -> 5 skeletal fingers gripping weapon!)
    const rightArm = new THREE.Group();
    rightArm.position.set(0.265, 0.56, 0);
    const rShoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), boneMat);
    rightArm.add(rShoulderBall);
    addBoneShaft(rightArm, [0, 0, 0], [-0.02, -0.24, -0.05], 0.025, 0.021, boneMat);
    const rElbow = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 8), boneShadeMat);
    rElbow.position.set(-0.02, -0.24, -0.05);
    rightArm.add(rElbow);
    // Paired radius & ulna bones leading directly to pistol grip
    addBoneShaft(rightArm, [-0.01, -0.24, -0.05], [-0.058, -0.23, -0.31], 0.016, 0.013, boneMat);
    addBoneShaft(rightArm, [-0.03, -0.25, -0.05], [-0.078, -0.245, -0.31], 0.014, 0.012, boneShadeMat);
    const rWrist = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.034, 0.052), boneMat);
    rWrist.position.set(-0.068, -0.235, -0.325);
    rightArm.add(rWrist);
    // 4 bony fingers + thumb curled firmly around the weapon's pistol grip
    for (let fi = 0; fi < 4; fi++) {
      const fBone = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.007, 0.064, 6), boneMat);
      fBone.position.set(-0.055, -0.22 - fi * 0.014, -0.352);
      fBone.rotation.z = Math.PI * 0.44;
      fBone.rotation.y = 0.25;
      rightArm.add(fBone);
    }
    const rThumb = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.052, 6), boneShadeMat);
    rThumb.position.set(-0.088, -0.21, -0.342);
    rThumb.rotation.z = -0.65;
    rightArm.add(rThumb);

    // Mount weapon directly in right skeletal hand (pistol grip centered inside palm/fingers!)
    const gun = buildWeapon();
    gun.position.set(-0.07, -0.14, -0.45);
    gun.scale.setScalar(0.88);
    rightArm.add(gun);
    upperBody.add(rightArm);

    // Articulated Skeletal Left Arm (shoulder -> humerus -> radius & ulna -> 5 bony fingers supporting rifle barrel!)
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.265, 0.56, 0);
    const lShoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), boneMat);
    leftArm.add(lShoulderBall);
    addBoneShaft(leftArm, [0, 0, 0], [0, -0.27, -0.05], 0.025, 0.021, boneMat);
    const lElbow = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 8), boneShadeMat);
    lElbow.position.set(0, -0.27, -0.05);
    leftArm.add(lElbow);
    addBoneShaft(leftArm, [-0.01, -0.27, -0.05], [0.01, -0.52, -0.16], 0.016, 0.013, boneMat);
    addBoneShaft(leftArm, [0.012, -0.27, -0.05], [0.03, -0.52, -0.16], 0.014, 0.012, boneShadeMat);
    const lWrist = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.034, 0.052), boneMat);
    lWrist.position.set(0.02, -0.54, -0.17);
    leftArm.add(lWrist);
    for (let fi = 0; fi < 4; fi++) {
      const fBone = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.007, 0.068, 6), boneMat);
      fBone.position.set(0.004 + fi * 0.011, -0.575, -0.195);
      fBone.rotation.x = 0.42;
      leftArm.add(fBone);
    }
    upperBody.add(leftArm);

    lod0Group.add(upperBody);
    g.upperBody = upperBody;
    g.headGroup = headGroup;
    g.rightArm = rightArm;
    g.leftArm = leftArm;
    g.gun = gun;

    // Articulated Skeletal Legs (femur -> patella knee -> tibia & fibula -> skeletal feet planted flush at y = 0!)
    const shins: THREE.Group[] = [];
    const feet: THREE.Group[] = [];
    g.legs = [-0.145, 0.145].map((lx) => {
      const lg = new THREE.Group();
      lg.position.set(lx, 0.88, 0);
      const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), boneMat);
      lg.add(hipBall);
      addBoneShaft(lg, [0, 0, 0], [0, -0.44, 0], 0.032, 0.026, boneMat);

      const sg = new THREE.Group();
      sg.position.set(0, -0.44, 0);
      const kneeCondyle = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), boneShadeMat);
      kneeCondyle.scale.set(1.12, 0.88, 1.0);
      sg.add(kneeCondyle);
      const patella = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), boneMat);
      patella.position.set(0, 0.005, -0.042);
      patella.scale.set(1, 1.1, 0.55);
      sg.add(patella);
      // Paired tibia & fibula
      addBoneShaft(sg, [0, 0, 0], [0, -0.38, 0], 0.027, 0.022, boneMat);
      addBoneShaft(sg, [lx > 0 ? 0.022 : -0.022, -0.02, 0.012], [lx > 0 ? 0.02 : -0.02, -0.37, 0.008], 0.012, 0.011, boneShadeMat);

      const fg = new THREE.Group();
      fg.position.set(0, -0.38, 0);
      const ankle = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), boneShadeMat);
      fg.add(ankle);
      const calcaneus = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.048, 0.09), boneMat);
      calcaneus.position.set(0, -0.034, 0.012);
      calcaneus.castShadow = true;
      fg.add(calcaneus);
      // 4 articulated skeletal toe rays resting flush on ground (y = -0.06 -> world y = 0.00)
      for (let ti = -1.5; ti <= 1.5; ti += 1) {
        const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.135, 6), boneMat);
        toe.rotation.x = Math.PI / 2;
        toe.position.set(ti * 0.019, -0.046, -0.072);
        toe.castShadow = true;
        fg.add(toe);
      }
      sg.add(fg);
      feet.push(fg);

      lg.add(sg);
      shins.push(sg);
      lod0Group.add(lg);
      return lg;
    });
    g.shins = shins;
    g.feet = feet;

    // Lightweight LOD1 & LOD2 bone-white silhouettes for Esqueleto Real
    const proxyMat = getLodProxyMat();
    const l1Parts: [THREE.BufferGeometry, number][] = [
      [new THREE.CylinderGeometry(0.16, 0.12, 0.56, 8).translate(0, 1.24, 0), 0xebe6dc],
      [new THREE.SphereGeometry(0.16, 10, 8).translate(0, 1.76, 0), 0xf4f0e8],
    ];
    lod1Group.add(new THREE.Mesh(mergeColorPartsRaw(l1Parts), proxyMat));
    const legGeo = getLodSimpleLegGeo();
    const lod1LegMat = new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.65 });
    g.lod1Legs = [-0.145, 0.145].map((lx) => {
      const lm = new THREE.Mesh(legGeo, lod1LegMat);
      lm.position.set(lx, 0.88, 0);
      lm.scale.set(0.55, 1, 0.55);
      lod1Group.add(lm);
      return lm;
    });
    const lod1Gun = new THREE.Mesh(getLodSimpleGunGeo(), proxyMat);
    lod1Gun.position.set(0.24, 1.2, -0.24);
    lod1Group.add(lod1Gun);
    g.lod1Gun = lod1Gun;

    const l2Parts: [THREE.BufferGeometry, number][] = [
      [new THREE.BoxGeometry(0.28, 0.84, 0.20).translate(0, 0.42, 0), 0xd8d1c2],
      [new THREE.BoxGeometry(0.38, 0.68, 0.24).translate(0, 1.22, 0), 0xebe6dc],
      [new THREE.BoxGeometry(0.28, 0.32, 0.28).translate(0, 1.78, 0), 0xf4f0e8],
    ];
    lod2Group.add(new THREE.Mesh(mergeColorPartsRaw(l2Parts), proxyMat));
    return g;
  }

  const dk = (c: number, f = 0.45) => new THREE.Color(c).multiplyScalar(f).getHex();
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);

  const mkSp = (
    list: PartEntry[],
    r: number,
    x: number,
    y: number,
    z: number,
    c: number,
    sx?: number,
    sy?: number,
    sz?: number,
    bucket?: PbrBucket,
  ) => addPart(list, new THREE.SphereGeometry(r, 12, 9), x, y, z, c, sx, sy, sz, bucket);
  const mkBo = (
    list: PartEntry[],
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    c: number,
    bucket?: PbrBucket,
  ) => addPart(list, new THREE.BoxGeometry(w, h, d), x, y, z, c, undefined, undefined, undefined, bucket);
  const mkCy = (
    list: PartEntry[],
    r1: number,
    r2: number,
    h: number,
    x: number,
    y: number,
    z: number,
    c: number,
    sx?: number,
    sy?: number,
    sz?: number,
    bucket?: PbrBucket,
  ) => addPart(list, new THREE.CylinderGeometry(r1, r2, h, 12), x, y, z, c, sx, sy, sz, bucket);

  const addLeafTuft = (
    cards: [THREE.BufferGeometry, number][],
    x: number,
    y: number,
    z: number,
    size: number,
    rx: number,
    ry: number,
    rz: number,
    hex: number,
  ) => {
    const p1 = new THREE.PlaneGeometry(size, size * 1.18);
    p1.rotateX(rx);
    p1.rotateY(ry);
    p1.rotateZ(rz);
    p1.translate(x, y, z);
    cards.push([p1, hex]);

    const p2 = new THREE.PlaneGeometry(size * 0.9, size * 1.1);
    p2.rotateX(rx + 0.25);
    p2.rotateY(ry + Math.PI * 0.48);
    p2.rotateZ(rz - 0.18);
    p2.translate(x, y, z);
    cards.push([p2, dk(hex, 0.86)]);
  };

  // Articulated Upper Body pivoted at hip/waist y = 0.90
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.9, 0);
  const UB: PartEntry[] = [];
  const UB_LEAVES: [THREE.BufferGeometry, number][] = [];
  const ubSp = (r: number, x: number, y: number, z: number, c: number, sx?: number, sy?: number, sz?: number, b?: PbrBucket) =>
    mkSp(UB, r, x, y - 0.9, z, c, sx, sy, sz, b);
  const ubBo = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, b?: PbrBucket) =>
    mkBo(UB, w, h, d, x, y - 0.9, z, c, b);
  const ubCy = (r1: number, r2: number, h: number, x: number, y: number, z: number, c: number, sx?: number, sy?: number, sz?: number, b?: PbrBucket) =>
    mkCy(UB, r1, r2, h, x, y - 0.9, z, c, sx, sy, sz, b);

  // Articulated Head pivoted at neck base y = 1.62 (local y = 0.72 inside upperBody)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0);
  const HD: PartEntry[] = [];
  const HD_LEAVES: [THREE.BufferGeometry, number][] = [];
  const hdSp = (r: number, x: number, y: number, z: number, c: number, sx?: number, sy?: number, sz?: number, b?: PbrBucket) =>
    mkSp(HD, r, x, y - 1.62, z, c, sx, sy, sz, b);
  const hdBo = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, b?: PbrBucket) =>
    mkBo(HD, w, h, d, x, y - 1.62, z, c, b);
  const hdCy = (r1: number, r2: number, h: number, x: number, y: number, z: number, c: number, sx?: number, sy?: number, sz?: number, b?: PbrBucket) =>
    mkCy(HD, r1, r2, h, x, y - 1.62, z, c, sx, sy, sz, b);

  const isSpecialOutfit = Boolean(s.ghillieCloak || s.ghillieLeaves || s.nanoSpy || s.utilityUniform || s.usArmy);
  const suitBucket: PbrBucket = s.metallic ? 'armor' : 'cloth';
  const skinOrSuitBucket: PbrBucket = s.faceplate || s.webPattern || s.nanoSpy ? suitBucket : 'skin';
  const leafPalette = s.ghillieDesert
    ? [0xc9b384, 0xa89266, 0xd8c499, 0x8d774f, 0xb8a073]
    : s.ghillieFull
      ? [0x4d632c, 0x35471c, 0x677e3c, 0x524526, 0x7a924a]
      : s.ghillieLeaves
        ? [0x5d7236, 0x455825, 0x738a45, 0x5c4f2d, 0x829752]
        : [0x3d4d25, 0x2c3a1a, 0x4e6030, 0x524529, 0x62733c];

  // Ground contact shadow disc planted at feet (y = 0.008) for Unity grounding
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 20),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTex(),
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.009;
  lod0Group.add(shadowDisc);

  // Sculpted Anatomical Torso (LatheGeometry: hips -> tapered waist -> athletic chest -> shoulders)
  const torsoPts = [
    new THREE.Vector2(0.0, 0.85 - 0.9),
    new THREE.Vector2(0.246, 0.88 - 0.9),
    new THREE.Vector2(0.266, 0.98 - 0.9),
    new THREE.Vector2(0.234, 1.12 - 0.9),
    new THREE.Vector2(0.288, 1.32 - 0.9),
    new THREE.Vector2(0.326, 1.48 - 0.9),
    new THREE.Vector2(0.264, 1.59 - 0.9),
    new THREE.Vector2(0.112, 1.63 - 0.9),
    new THREE.Vector2(0.0, 1.64 - 0.9),
  ];
  const torsoLathe = new THREE.LatheGeometry(torsoPts, 18);
  torsoLathe.computeVertexNormals();
  addPart(UB, torsoLathe, 0, 0, 0, s.t, 1.0, 1.0, 0.72, suitBucket);
  // Realistic human chest (pectorals), collarbone/clavicles, sternum & trapezius anatomy
  ubSp(0.142, -0.128, 1.38, -0.112, dk(s.t, 0.95), 1.12, 0.94, 0.82, suitBucket);
  ubSp(0.142, 0.128, 1.38, -0.112, dk(s.t, 0.95), 1.12, 0.94, 0.82, suitBucket);
  // Clavicle / collarbone ridges & upper shoulder trapezius slope
  addLimb(UB, [-0.04, 1.545 - 0.9, -0.13], [-0.27, 1.535 - 0.9, -0.05], 0.026, 0.022, dk(s.t, 0.96), suitBucket);
  addLimb(UB, [0.04, 1.545 - 0.9, -0.13], [0.27, 1.535 - 0.9, -0.05], 0.026, 0.022, dk(s.t, 0.96), suitBucket);
  ubSp(0.175, 0, 1.55, 0.02, dk(s.t, 0.92), 1.64, 0.56, 0.95, suitBucket);
  // Subtle athletic abdominal core & oblique taper
  ubSp(0.088, -0.068, 1.14, -0.135, dk(s.t, 0.93), 1.0, 1.35, 0.62, suitBucket);
  ubSp(0.088, 0.068, 1.14, -0.135, dk(s.t, 0.93), 1.0, 1.35, 0.62, suitBucket);
  // Anatomical shoulder-blade lat contour on upper back
  ubSp(0.135, -0.14, 1.4, 0.115, dk(s.t, 0.9), 1.05, 1.1, 0.72, suitBucket);
  ubSp(0.135, 0.14, 1.4, 0.115, dk(s.t, 0.9), 1.05, 1.1, 0.72, suitBucket);

  if (s.utilityUniform) {
    // Comandante Peach: two-tone grey & bright yellow collared utility jumpsuit shirt + brown tool belt + side pouches
    ubCy(0.328, 0.285, 0.24, 0, 1.44, 0, 0x8f97a0, 1.01, 1, 0.74, 'cloth');
    ubCy(0.285, 0.265, 0.34, 0, 1.15, 0, s.t, 1.01, 1, 0.74, 'cloth');
    ubBo(0.14, 0.08, 0.08, -0.09, 1.56, -0.17, 0x8f97a0, 'cloth');
    ubBo(0.14, 0.08, 0.08, 0.09, 1.56, -0.17, 0x8f97a0, 'cloth');
    ubBo(0.055, 0.52, 0.025, 0, 1.24, -0.21, 0xeab308, 'cloth');
    for (const by of [1.44, 1.32, 1.2, 1.08]) {
      ubSp(0.015, 0, by, -0.222, 0x334155, undefined, undefined, undefined, 'armor');
    }
    for (const px of [-0.14, 0.14]) {
      ubBo(0.13, 0.15, 0.04, px, 1.31, -0.205, 0x8a929b, 'cloth');
      ubBo(0.14, 0.045, 0.048, px, 1.375, -0.208, 0x767f88, 'cloth');
      ubSp(0.013, px, 1.36, -0.232, 0x475569, undefined, undefined, undefined, 'armor');
    }
    ubCy(0.295, 0.295, 0.1, 0, 0.91, 0, 0x6f4a2e, 1, 1, 0.78, 'leather');
    ubBo(0.11, 0.09, 0.04, 0, 0.91, -0.225, 0xd8dee6, 'armor');
    ubBo(0.06, 0.05, 0.045, 0, 0.91, -0.23, 0x5c3c24, 'leather');
    ubBo(0.14, 0.16, 0.16, -0.31, 0.89, 0, 0x634026, 'leather');
    ubBo(0.14, 0.16, 0.16, 0.31, 0.89, 0, 0x634026, 'leather');
    ubBo(0.15, 0.04, 0.17, -0.31, 0.95, 0, 0x7a5132, 'leather');
    ubBo(0.15, 0.04, 0.17, 0.31, 0.95, 0, 0x7a5132, 'leather');
  } else if (s.nanoSpy) {
    ubBo(0.58, 0.34, 0.4, 0, 1.37, -0.01, 0x1a1f29, 'cloth');
    ubBo(0.24, 0.22, 0.09, -0.14, 1.39, -0.205, 0x262d3a, 'armor');
    ubBo(0.24, 0.22, 0.09, 0.14, 1.39, -0.205, 0x262d3a, 'armor');
    ubBo(0.06, 0.46, 0.06, 0, 1.26, -0.215, 0x4b607f, 'armor');
    ubBo(0.46, 0.032, 0.43, 0, 1.48, 0, 0x4b607f, 'armor');
    for (const ay of [1.2, 1.1, 1.0]) {
      ubBo(0.32, 0.072, 0.06, 0, ay, -0.2, 0x222936, 'armor');
      ubBo(0.34, 0.018, 0.065, 0, ay - 0.038, -0.202, 0x4b607f, 'armor');
    }
    for (let k = 0; k < 5; k++) {
      ubBo(0.16, 0.08, 0.11, 0, 1.02 + k * 0.11, 0.2, k % 2 === 0 ? 0x252c38 : 0x4b607f, 'armor');
    }
    ubBo(0.38, 0.28, 0.09, 0, 1.38, 0.18, 0x161b24, 'armor');
    ubCy(0.285, 0.285, 0.085, 0, 0.91, 0, 0x161b24, 1, 1, 0.77, 'leather');
    ubBo(0.11, 0.065, 0.04, 0, 0.91, -0.22, 0x5c7599, 'armor');
  } else if (!isSpecialOutfit) {
    // Tactical Kevlar plate carrier + MOLLE mag pouches + radio + assault pack + leather belt
    ubBo(0.64, 0.42, 0.39, 0, 1.35, -0.01, dk(s.t, 0.48), 'cloth');
    ubBo(0.32, 0.28, 0.055, 0, 1.4, -0.21, 0x2f3640, 'armor');
    ubBo(0.3, 0.025, 0.06, 0, 1.46, -0.215, 0x1d232a, 'armor');
    ubBo(0.3, 0.025, 0.06, 0, 1.36, -0.215, 0x1d232a, 'armor');
    ubBo(0.11, 0.15, 0.075, 0.16, 1.15, -0.205, 0x2c352d, 'cloth');
    ubBo(0.11, 0.15, 0.075, -0.16, 1.15, -0.205, 0x2c352d, 'cloth');
    ubBo(0.09, 0.13, 0.07, 0, 1.15, -0.205, 0x252d26, 'cloth');
    ubBo(0.06, 0.11, 0.05, -0.25, 1.5, -0.19, 0x1b1f24, 'armor');
    ubCy(0.008, 0.008, 0.18, -0.26, 1.62, -0.19, 0x111111, undefined, undefined, undefined, 'armor');
    ubBo(0.5, 0.58, 0.25, 0, 1.31, 0.34, 0x384236, 'cloth');
    ubBo(0.42, 0.22, 0.11, 0, 1.11, 0.5, 0x2f372e, 'cloth');
    ubCy(0.07, 0.07, 0.48, 0, 1.63, 0.35, 0x293028, 1, 1, 1, 'cloth');
    ubBo(0.06, 0.5, 0.04, -0.2, 1.38, -0.21, 0x22252a, 'leather');
    ubBo(0.06, 0.5, 0.04, 0.2, 1.38, -0.21, 0x22252a, 'leather');
    ubCy(0.285, 0.285, 0.095, 0, 0.9, 0, 0x22252a, 1, 1, 0.76, 'leather');
    ubBo(0.1, 0.07, 0.035, 0, 0.9, -0.215, s.emb || 0xc9a227, 'armor');
    ubBo(0.12, 0.15, 0.14, 0.3, 0.83, 0, 0x2f3337, 'leather');
    ubBo(0.12, 0.15, 0.14, -0.3, 0.83, 0, 0x2f3337, 'leather');
  } else if (s.usArmy) {
    // Authentic US Army / SOCOM / USMC Plate Carrier, 5.56mm Mag Pouches, Tactical Radio + Whip Antenna, Hydration Pack & US Flag Patch
    const isDelta = s.usArmy === 'delta';
    const isMarine = s.usArmy === 'marine';
    const vestCol = isDelta ? 0x1c2120 : isMarine ? 0x9c8863 : 0x7a6b4f; // Ranger Coyote / Marine Tan / Delta Black-Olive
    const pouchCol = isDelta ? 0x252b29 : isMarine ? 0x877452 : 0x685a41;
    const strapCol = isDelta ? 0x151819 : 0x4c4230;
    // Heavy JPC / IOTV Plate Carrier torso armor
    ubBo(0.62, 0.46, 0.41, 0, 1.35, -0.01, vestCol, 'cloth');
    ubBo(0.42, 0.34, 0.08, 0, 1.39, -0.22, dk(vestCol, 0.92), 'armor');
    ubBo(0.42, 0.34, 0.08, 0, 1.39, 0.21, dk(vestCol, 0.92), 'armor');
    // MOLLE webbing ribs + velcro ID patch on upper chest
    ubBo(0.36, 0.024, 0.085, 0, 1.49, -0.224, strapCol, 'cloth');
    ubBo(0.36, 0.024, 0.085, 0, 1.41, -0.224, strapCol, 'cloth');
    ubBo(0.36, 0.024, 0.085, 0, 1.33, -0.224, strapCol, 'cloth');
    ubBo(0.18, 0.065, 0.02, 0, 1.47, -0.268, isDelta ? 0x111417 : 0x3f3626, 'cloth');
    // US Flag chest morale patch (blue canton + red/white stripes)
    ubBo(0.055, 0.032, 0.018, -0.048, 1.476, -0.278, isDelta ? 0x334155 : 0x1e3a8a, 'cloth');
    ubBo(0.065, 0.010, 0.018, 0.014, 1.488, -0.278, isDelta ? 0x64748b : 0xb91c1c, 'cloth');
    ubBo(0.065, 0.010, 0.018, 0.014, 1.476, -0.278, isDelta ? 0x94a3b8 : 0xf1f5f9, 'cloth');
    ubBo(0.065, 0.010, 0.018, 0.014, 1.464, -0.278, isDelta ? 0x64748b : 0xb91c1c, 'cloth');
    // 3x 5.56mm NATO STANAG magazine pouches across front carrier
    for (const mx of [-0.145, 0, 0.145]) {
      ubBo(0.115, 0.165, 0.085, mx, 1.19, -0.235, pouchCol, 'cloth');
      ubBo(0.095, 0.04, 0.05, mx, 1.28, -0.235, 0x1f2428, 'armor'); // magazine top lip
      ubBo(0.118, 0.025, 0.09, mx, 1.22, -0.237, strapCol, 'leather');
    }
    // Tactical PRC-152 Radio + PTT + Tall Whip Antenna on left shoulder
    ubBo(0.085, 0.17, 0.07, -0.26, 1.38, -0.17, 0x1a1e22, 'armor');
    ubBo(0.04, 0.05, 0.03, -0.19, 1.50, -0.22, 0x111417, 'armor');
    ubCy(0.009, 0.006, 0.44, -0.27, 1.66, -0.16, 0x14171a, undefined, undefined, undefined, 'armor');
    // Frag grenade + IFAK pouch on right waist
    ubSp(0.048, 0.25, 1.18, -0.19, 0x3b4d2b, 0.9, 1.15, 0.9, 'armor');
    ubBo(0.11, 0.14, 0.11, 0.28, 1.04, -0.06, pouchCol, 'cloth');
    // Shoulder carrier pads + back hydration/assault pack
    ubBo(0.12, 0.07, 0.34, -0.20, 1.58, 0.0, vestCol, 'cloth');
    ubBo(0.12, 0.07, 0.34, 0.20, 1.58, 0.0, vestCol, 'cloth');
    ubBo(0.46, 0.56, 0.22, 0, 1.31, 0.33, pouchCol, 'cloth');
    ubBo(0.38, 0.22, 0.10, 0, 1.12, 0.46, dk(pouchCol, 0.9), 'cloth');
    ubBo(0.40, 0.04, 0.24, 0, 1.44, 0.34, strapCol, 'leather');
    ubBo(0.40, 0.04, 0.24, 0, 1.20, 0.34, strapCol, 'leather');
    // War belt + Cobra buckle + tactical dump/side holsters
    ubCy(0.295, 0.295, 0.10, 0, 0.91, 0, strapCol, 1, 1, 0.78, 'leather');
    ubBo(0.11, 0.075, 0.04, 0, 0.91, -0.225, isDelta ? 0x64748b : 0xc9a227, 'armor');
    ubBo(0.12, 0.16, 0.15, 0.31, 0.85, 0.0, pouchCol, 'leather');
    ubBo(0.12, 0.16, 0.15, -0.31, 0.85, 0.0, pouchCol, 'leather');
    // 3D US Flag shoulder patch on right deltoid!
    ubBo(0.022, 0.095, 0.145, 0.41, 1.49, 0.0, isDelta ? 0x1e293b : 0xf1f5f9, 'cloth');
    ubBo(0.025, 0.050, 0.068, 0.415, 1.512, -0.036, isDelta ? 0x334155 : 0x1e3a8a, 'cloth');
    ubBo(0.025, 0.015, 0.142, 0.414, 1.472, 0.0, isDelta ? 0x64748b : 0xb91c1c, 'cloth');
    ubBo(0.025, 0.015, 0.142, 0.414, 1.452, 0.0, isDelta ? 0x64748b : 0xb91c1c, 'cloth');
  } else if (s.ghillieCloak || s.ghillieLeaves) {
    const gBaseDark = s.ghillieDesert ? 0x7d6b47 : 0x344123;
    const gBaseMid = s.ghillieDesert ? 0x948058 : 0x394626;
    const gBaseDeep = s.ghillieDesert ? 0x69593a : 0x2c371e;
    const gBelt = s.ghillieDesert ? 0x6e5c3e : 0x4b5636;
    ubBo(0.6, 0.44, 0.38, 0, 1.32, 0, dk(s.t, 0.78), 'cloth');
    ubCy(0.3, 0.3, 0.11, 0, 0.92, 0, gBelt, 1, 1, 0.78, 'leather');
    ubBo(0.11, 0.08, 0.04, 0, 0.92, -0.225, dk(gBelt, 0.75), 'armor');
    for (const px of [-0.24, -0.12, 0.12, 0.24]) {
      ubBo(0.095, 0.14, 0.08, px, 0.94, -0.21, gBaseMid, 'cloth');
      ubBo(0.095, 0.14, 0.08, px, 0.94, 0.21, gBaseMid, 'cloth');
    }
    if (s.ghillieCloak) {
      ubCy(0.39, 0.56, 0.66, 0, 1.24, 0.04, gBaseDark, 1.1, 1, 0.86, 'cloth');
      ubBo(0.80, 0.98, 0.10, 0, 1.05, 0.24, gBaseDeep, 'cloth');
      ubBo(0.74, 0.48, 0.09, 0, 1.34, -0.19, gBaseMid, 'cloth');
      const cloakCount = s.ghillieFull ? 64 : 42;
      for (let i = 0; i < cloakCount; i++) {
        const a = (i / cloakCount) * Math.PI * 2;
        const y = rnd(0.74, 1.60);
        const rad = y > 1.3 ? 0.39 : 0.45;
        addLeafTuft(
          UB_LEAVES,
          Math.cos(a) * rad + rnd(-0.04, 0.04),
          y - 0.9,
          Math.sin(a) * rad * 0.80 + rnd(-0.04, 0.04),
          rnd(0.26, 0.42),
          rnd(-0.5, 0.5),
          a + rnd(-0.5, 0.5),
          rnd(-0.4, 0.4),
          leafPalette[i % leafPalette.length],
        );
      }
      const backCount = s.ghillieFull ? 28 : 16;
      for (let i = 0; i < backCount; i++) {
        addLeafTuft(
          UB_LEAVES,
          rnd(-0.38, 0.38),
          rnd(0.60, 1.54) - 0.9,
          0.27 + rnd(0, 0.07),
          rnd(0.28, 0.44),
          rnd(-0.35, 0.35),
          rnd(-0.6, 0.6),
          rnd(-0.4, 0.4),
          leafPalette[i % leafPalette.length],
        );
      }
    }
    if (s.ghillieLeaves) {
      const leafCount = s.ghillieFull ? 62 : 46;
      for (let i = 0; i < leafCount; i++) {
        const a = (i / leafCount) * Math.PI * 2;
        const y = rnd(0.82, 1.62);
        addLeafTuft(
          UB_LEAVES,
          Math.cos(a) * rnd(0.28, 0.40),
          y - 0.9,
          Math.sin(a) * rnd(0.22, 0.32),
          rnd(0.22, 0.38),
          rnd(-0.6, 0.6),
          a,
          rnd(-0.4, 0.4),
          leafPalette[i % leafPalette.length],
        );
      }
    }
  } else {
    // Armored hero chest plates & belt
    ubBo(0.26, 0.2, 0.08, -0.13, 1.38, -0.19, dk(s.t, 0.85), s.metallic ? 'armor' : 'cloth');
    ubBo(0.26, 0.2, 0.08, 0.13, 1.38, -0.19, dk(s.t, 0.85), s.metallic ? 'armor' : 'cloth');
    ubBo(0.48, 0.24, 0.1, 0, 1.35, 0.19, dk(s.t, 0.72), s.metallic ? 'armor' : 'cloth');
    ubCy(0.285, 0.285, 0.095, 0, 0.9, 0, dk(s.t, 0.35), 1, 1, 0.76, 'leather');
    ubBo(0.1, 0.07, 0.035, 0, 0.9, -0.215, s.emb || 0xc9a227, 'armor');
  }

  // Sculpted Anatomical Neck (throat + sternocleidomastoid tendons), Cranium, Cheekbones, Jawline, Chin & Detailed Human Face
  const neckCol = s.faceplate || s.nanoSpy ? s.t : s.s;
  const neckLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.116, -0.095),
      new THREE.Vector2(0.098, -0.03),
      new THREE.Vector2(0.088, 0.035),
      new THREE.Vector2(0.094, 0.09),
    ],
    14,
  );
  neckLathe.computeVertexNormals();
  addPart(HD, neckLathe, 0, 1.665 - 1.62, 0, neckCol, 1.0, 1.0, 1.04, skinOrSuitBucket);
  // Throat contour (Adam's apple / larynx) & lateral neck tendons
  hdSp(0.036, 0, 1.675, -0.072, dk(neckCol, 0.96), 0.92, 1.15, 0.85, skinOrSuitBucket);
  addLimb(HD, [-0.074, 1.72 - 1.62, 0.02], [-0.032, 1.585 - 1.62, -0.075], 0.022, 0.018, dk(neckCol, 0.95), skinOrSuitBucket);
  addLimb(HD, [0.074, 1.72 - 1.62, 0.02], [0.032, 1.585 - 1.62, -0.075], 0.022, 0.018, dk(neckCol, 0.95), skinOrSuitBucket);

  const headBaseHex = s.faceplate || s.webPattern || s.nanoSpy ? s.t : s.s;
  // Sculpted realistic human cranium, forehead, cheekbones, jawline, chin & ears
  addPart(HD, new THREE.SphereGeometry(0.228, 20, 16), 0, 1.90 - 1.62, 0.01, headBaseHex, 0.95, 1.12, 1.01, skinOrSuitBucket);
  // Sculpted jawline & chin
  hdSp(0.146, 0, 1.782, -0.056, dk(headBaseHex, 0.96), 1.08, 0.84, 0.96, skinOrSuitBucket);
  hdSp(0.072, 0, 1.728, -0.158, dk(headBaseHex, 0.95), 1.08, 0.72, 0.88, skinOrSuitBucket);
  // Zygomatic cheekbones
  hdSp(0.074, -0.112, 1.848, -0.146, dk(headBaseHex, 0.97), 0.92, 0.66, 0.78, skinOrSuitBucket);
  hdSp(0.074, 0.112, 1.848, -0.146, dk(headBaseHex, 0.97), 0.92, 0.66, 0.78, skinOrSuitBucket);
  // Sculpted anatomical outer & inner ears (helix + lobe)
  hdSp(0.05, 0.224, 1.878, 0.012, headBaseHex, 0.58, 1.12, 0.84, skinOrSuitBucket);
  hdSp(0.05, -0.224, 1.878, 0.012, headBaseHex, 0.58, 1.12, 0.84, skinOrSuitBucket);
  hdSp(0.026, 0.227, 1.878, 0.014, dk(headBaseHex, 0.80), 0.45, 0.76, 0.60, skinOrSuitBucket);
  hdSp(0.026, -0.227, 1.878, 0.014, dk(headBaseHex, 0.80), 0.45, 0.76, 0.60, skinOrSuitBucket);

  if (s.nanoSpy) {
    hdSp(0.252, 0, 1.895, 0.008, 0x1b202b, 1.0, 1.13, 1.04, 'armor');
    hdBo(0.056, 0.35, 0.27, 0, 1.96, 0.02, 0x3b4d6b, 'armor');
    hdBo(0.24, 0.11, 0.08, 0, 1.78, -0.21, 0x262e3d, 'armor');
    hdSp(0.064, -0.238, 1.88, 0.01, 0x4b607f, 0.55, 1.1, 1.0, 'armor');
    hdSp(0.064, 0.238, 1.88, 0.01, 0x4b607f, 0.55, 1.1, 1.0, 'armor');
    hdBo(0.3, 0.082, 0.05, 0, 1.9, -0.224, 0x0b0e14, 'armor');
    for (const side of [-1, 1]) {
      hdSp(0.022, side * 0.06, 1.902, -0.248, 0xfbbf24, undefined, undefined, undefined, 'armor');
      hdSp(0.016, side * 0.105, 1.898, -0.242, 0xf59e0b, undefined, undefined, undefined, 'armor');
    }
  } else if (!s.faceplate && !s.webPattern) {
    // Realistic human nose (nasal bridge, sculpted tip & left/right nostrils)
    addLimb(HD, [0, 1.922 - 1.62, -0.214], [0, 1.832 - 1.62, -0.246], 0.018, 0.023, dk(s.s, 0.96), 'skin');
    hdSp(0.026, 0, 1.828, -0.249, dk(s.s, 0.94), 1.08, 0.86, 0.94, 'skin');
    hdSp(0.017, -0.021, 1.822, -0.238, dk(s.s, 0.91), 0.95, 0.78, 0.85, 'skin');
    hdSp(0.017, 0.021, 1.822, -0.238, dk(s.s, 0.91), 0.95, 0.78, 0.85, 'skin');
    hdSp(0.008, -0.015, 1.815, -0.243, dk(s.s, 0.52), 1.1, 0.65, 0.7, 'skin');
    hdSp(0.008, 0.015, 1.815, -0.243, dk(s.s, 0.52), 1.1, 0.65, 0.7, 'skin');

    // Brow ridge & supraorbital bone contour
    hdSp(0.07, -0.078, 1.95, -0.196, dk(s.s, 0.92), 1.38, 0.42, 0.56, 'skin');
    hdSp(0.07, 0.078, 1.95, -0.196, dk(s.s, 0.92), 1.38, 0.42, 0.56, 'skin');

    // Detailed human eyes (recessed socket, sclera, iris, pupil, specular catchlight, upper & lower eyelids, 2-segment arched eyebrows)
    const irisHex = s.eyes || 0x2c1b10;
    const browHex = dk(s.h || 0x1e1610, 0.80);
    for (const side of [-1, 1]) {
      const x = side * 0.078;
      // Orbital socket depth shade
      hdSp(0.044, x, 1.906, -0.196, dk(s.s, 0.87), 1.18, 0.84, 0.45, 'skin');
      // Sclera (white of eye)
      hdSp(0.036, x, 1.906, -0.207, 0xfafcff, 1.08, 0.72, 0.46, 'armor');
      // Colored iris + dark pupil + specular light catch
      hdSp(0.021, x, 1.906, -0.224, irisHex, 1, 1, 0.65, 'armor');
      hdSp(0.011, x, 1.906, -0.232, 0x0b0d10, undefined, undefined, undefined, 'armor');
      hdSp(0.006, x + 0.007, 1.913, -0.236, 0xffffff, undefined, undefined, undefined, 'armor');
      // Upper eyelid crease + dark eyelash rim + lower eyelid contour
      hdBo(0.072, 0.013, 0.022, x, 1.933, -0.217, dk(s.s, 0.78), 'skin');
      hdBo(0.068, 0.007, 0.022, x, 1.925, -0.221, 0x171210, 'cloth');
      hdBo(0.062, 0.009, 0.018, x, 1.883, -0.214, dk(s.s, 0.86), 'skin');
      // Natural 2-segment sculpted arched eyebrows (inner brow + tapered outer arch)
      addLimb(HD, [side * 0.036, 1.958 - 1.62, -0.22], [side * 0.088, 1.970 - 1.62, -0.214], 0.013, 0.011, browHex, 'cloth');
      addLimb(HD, [side * 0.088, 1.970 - 1.62, -0.214], [side * 0.128, 1.956 - 1.62, -0.194], 0.010, 0.006, browHex, 'cloth');
    }

    // Sculpted upper & lower human lips + subtle mouth line
    hdSp(0.044, 0, 1.772, -0.218, 0xa85050, 1.18, 0.34, 0.52, 'skin');
    hdSp(0.040, 0, 1.755, -0.216, 0x944141, 1.05, 0.36, 0.54, 'skin');
    hdBo(0.076, 0.005, 0.018, 0, 1.763, -0.224, 0x562222, 'skin');

    if (s.wavyBlonde) {
      addPart(HD, new THREE.SphereGeometry(0.268, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), 0, 1.93 - 1.62, 0.02, s.h, undefined, undefined, undefined, 'cloth');
      hdSp(0.27, 0, 1.82, 0.14, s.h, 1.08, 1.18, 0.95, 'cloth');
      hdSp(0.25, 0, 1.66, 0.16, dk(s.h, 0.94), 1.18, 1.12, 0.86, 'cloth');
      hdSp(0.14, -0.23, 1.86, -0.02, s.h, 0.75, 1.25, 0.95, 'cloth');
      hdSp(0.14, 0.23, 1.86, -0.02, s.h, 0.75, 1.25, 0.95, 'cloth');
      hdSp(0.13, -0.2, 1.99, -0.14, dk(s.h, 0.96), 1.05, 0.75, 0.85, 'cloth');
      hdSp(0.13, 0.2, 1.99, -0.14, dk(s.h, 0.96), 1.05, 0.75, 0.85, 'cloth');
      hdSp(0.036, -0.245, 1.82, 0.01, 0xfefefe, undefined, undefined, undefined, 'armor');
      hdSp(0.036, 0.245, 1.82, 0.01, 0xfefefe, undefined, undefined, undefined, 'armor');
    } else if (!s.helm && !s.webPattern && s.n !== 'Pantera Negra' && !s.ghillieCloak && !s.ghillieLeaves) {
      addPart(HD, new THREE.SphereGeometry(0.258, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), 0, 1.925 - 1.62, 0.015, s.h, undefined, undefined, undefined, 'cloth');
      hdSp(0.245, 0, 1.825, 0.11, s.h, 0.96, 1.06, 0.88, 'cloth');
      hdSp(0.21, 0, 1.99, 0.02, s.h, 1.08, 0.68, 1.08, 'cloth');
      hdBo(0.28, 0.055, 0.075, 0, 2.015, -0.195, s.h, 'cloth');
      hdBo(0.11, 0.065, 0.06, -0.095, 1.995, -0.205, dk(s.h, 0.9), 'cloth');
      hdBo(0.11, 0.065, 0.06, 0.095, 1.995, -0.205, dk(s.h, 0.9), 'cloth');
      hdBo(0.045, 0.14, 0.075, -0.222, 1.92, -0.07, dk(s.h, 0.92), 'cloth');
      hdBo(0.045, 0.14, 0.075, 0.222, 1.92, -0.07, dk(s.h, 0.92), 'cloth');
    }
  }

  if (s.goldCrown) {
    hdCy(0.125, 0.115, 0.06, 0, 2.17, 0.01, 0xf59e0b, undefined, undefined, undefined, 'armor');
    addPart(HD, new THREE.ConeGeometry(0.042, 0.11, 4), 0, 2.24 - 1.62, -0.09, 0xfbbf24, undefined, undefined, undefined, 'armor');
    addPart(HD, new THREE.ConeGeometry(0.036, 0.095, 4), -0.09, 2.23 - 1.62, 0.02, 0xfbbf24, undefined, undefined, undefined, 'armor');
    addPart(HD, new THREE.ConeGeometry(0.036, 0.095, 4), 0.09, 2.23 - 1.62, 0.02, 0xfbbf24, undefined, undefined, undefined, 'armor');
    addPart(HD, new THREE.ConeGeometry(0.036, 0.095, 4), 0, 2.23 - 1.62, 0.11, 0xfbbf24, undefined, undefined, undefined, 'armor');
    hdSp(0.022, 0, 2.18, -0.12, 0x38bdf8, undefined, undefined, undefined, 'armor');
    hdSp(0.018, -0.11, 2.18, 0.01, 0xef4444, undefined, undefined, undefined, 'armor');
    hdSp(0.018, 0.11, 2.18, 0.01, 0xef4444, undefined, undefined, undefined, 'armor');
  }

  if (!s.nanoSpy && !s.wavyBlonde && !s.ghillieCloak && !s.ghillieLeaves) {
    const tb = new THREE.TorusGeometry(0.252, 0.026, 6, 12);
    tb.rotateX(Math.PI / 2);
    addPart(HD, tb, 0, 1.96 - 1.62, 0, s.t, undefined, undefined, undefined, suitBucket);
  }

  if (s.ghillieCloak || s.ghillieLeaves) {
    const hoodBase = s.helm || s.t;
    addPart(HD, new THREE.SphereGeometry(0.292, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.66), 0, 1.92 - 1.62, 0.02, hoodBase, undefined, undefined, undefined, 'cloth');
    hdBo(0.45, 0.38, 0.18, 0, 1.84, 0.16, dk(s.t, 0.85), 'cloth');
    hdCy(0.248, 0.252, 0.18, 0, 1.77, -0.01, s.mask || (s.ghillieDesert ? 0x6b5a3c : 0x2f3324), 1, 1, 1.03, 'cloth');
    // Tactical sniper goggles / brow scrim
    hdBo(0.29, 0.09, 0.055, 0, 1.91, -0.232, s.ghillieDesert ? 0x52452f : 0x1c201b, 'armor');
    hdBo(0.11, 0.06, 0.06, -0.072, 1.91, -0.24, 0x0d1117, 'armor');
    hdBo(0.11, 0.06, 0.06, 0.072, 1.91, -0.24, 0x0d1117, 'armor');
    const headLeafCount = s.ghillieFull ? 28 : 16;
    for (let i = 0; i < headLeafCount; i++) {
      const a = (i / headLeafCount) * Math.PI * 2;
      addLeafTuft(
        HD_LEAVES,
        Math.cos(a) * 0.27,
        rnd(1.80, 2.22) - 1.62,
        Math.sin(a) * 0.25 + 0.03,
        rnd(0.22, 0.36),
        rnd(-0.5, 0.5),
        a,
        rnd(-0.35, 0.35),
        leafPalette[i % leafPalette.length],
      );
    }
    if (s.ghillieFull) {
      // Draped crown & hood fringe foliage so sniper head blends completely
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        addLeafTuft(
          HD_LEAVES,
          Math.cos(a) * 0.15,
          2.16 - 1.62,
          Math.sin(a) * 0.15,
          rnd(0.24, 0.34),
          rnd(-0.3, 0.3),
          a,
          rnd(-0.25, 0.25),
          leafPalette[(i + 2) % leafPalette.length],
        );
      }
    }
  }

  // Existing Hero & Outfit accessories converted cleanly to upperBody / headGroup coordinates
  if (s.armor && !s.faceplate) {
    ubBo(0.52, 0.55, 0.085, 0, 1.38, -0.25, 0x272c30, 'armor');
    ubBo(0.16, 0.16, 0.03, 0, 1.4, -0.3, 0x111111, 'armor');
    ubBo(0.1, 0.1, 0.04, -0.18, 1.58, -0.29, 0x3a3f44, 'armor');
    ubBo(0.1, 0.1, 0.04, 0.18, 1.58, -0.29, 0x3a3f44, 'armor');
    ubBo(0.1, 0.1, 0.04, -0.18, 1.2, -0.29, 0x3a3f44, 'armor');
    ubBo(0.1, 0.1, 0.04, 0.18, 1.2, -0.29, 0x3a3f44, 'armor');
    ubBo(0.32, 0.3, 0.06, 0, 0.82, -0.25, 0x4a5a3a, 'cloth');
    ubBo(0.1, 0.16, 0.1, 0.3, 1.3, -0.25, 0x3e3e3e, 'armor');
    ubBo(0.1, 0.16, 0.1, -0.3, 1.3, -0.25, 0x3e3e3e, 'armor');
    ubSp(0.19, 0.4, 1.54, 0, s.t, 1, 0.8, 1, 'armor');
    ubSp(0.19, -0.4, 1.54, 0, s.t, 1, 0.8, 1, 'armor');
    ubBo(0.14, 0.06, 0.3, 0.42, 1.65, 0, 0x2b2b2b, 'armor');
    ubBo(0.14, 0.06, 0.3, -0.42, 1.65, 0, 0x2b2b2b, 'armor');
    hdCy(0.2, 0.17, 0.2, 0, 1.68, 0, 0xb08968, undefined, undefined, undefined, 'skin');
    addPart(HD, new THREE.SphereGeometry(0.29, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.62), 0, 1.93 - 1.62, 0.02, s.helm || 0x6b7a52, undefined, undefined, undefined, 'armor');
    hdBo(0.36, 0.3, 0.07, 0, 1.82, -0.235, s.helm || 0x6b7a52, 'armor');
    hdBo(0.09, 0.05, 0.02, -0.09, 1.88, -0.275, 0x111111, 'armor');
    hdBo(0.09, 0.05, 0.02, 0.09, 1.88, -0.275, 0x111111, 'armor');
    hdBo(0.1, 0.12, 0.04, 0, 1.98, -0.27, 0x3a3f44, 'armor');
    ubBo(0.05, 0.5, 0.02, 0.2, 1.72, 0.46, 0x333333, 'armor');
  }
  if (s.faceplate) {
    hdSp(0.265, 0, 1.89, 0.01, s.t, 1, 1.12, 1.02, 'armor');
    hdBo(0.32, 0.34, 0.06, 0, 1.87, -0.215, 0xf59e0b, 'armor');
    hdBo(0.11, 0.11, 0.05, 0, 2.04, -0.22, s.t, 'armor');
    hdBo(0.09, 0.026, 0.025, -0.084, 1.905, -0.245, 0x7dd3fc, 'armor');
    hdBo(0.09, 0.026, 0.025, 0.084, 1.905, -0.245, 0x7dd3fc, 'armor');
    hdBo(0.14, 0.02, 0.02, 0, 1.76, -0.245, 0x78350f, 'armor');
    ubBo(0.56, 0.18, 0.12, 0, 1.45, -0.21, 0xf59e0b, 'armor');
  }
  if (s.arcReactor) {
    const ring = new THREE.TorusGeometry(0.095, 0.022, 6, 12);
    addPart(UB, ring, 0, 1.38 - 0.9, -0.23, 0xf59e0b, undefined, undefined, undefined, 'armor');
    ubCy(0.078, 0.078, 0.04, 0, 1.38, -0.225, 0x38bdf8, undefined, undefined, undefined, 'armor');
    const rDisc = new THREE.CylinderGeometry(0.072, 0.072, 0.035, 8);
    rDisc.rotateX(Math.PI / 2);
    addPart(UB, rDisc, 0, 1.38 - 0.9, -0.235, 0x7dd3fc, undefined, undefined, undefined, 'armor');
  }
  if (s.shoulderArmor) {
    const pCol = s.faceplate ? 0xf59e0b : s.emb || s.t;
    ubSp(0.18, 0.4, 1.54, 0, pCol, 1.05, 0.72, 1.08, 'armor');
    ubSp(0.18, -0.4, 1.54, 0, pCol, 1.05, 0.72, 1.08, 'armor');
  }
  if (s.shieldBack) {
    const sOuter = new THREE.CylinderGeometry(0.56, 0.56, 0.05, 24);
    sOuter.rotateX(Math.PI / 2);
    addPart(UB, sOuter, 0, 1.28 - 0.9, 0.3, 0xdc2626, undefined, undefined, undefined, 'armor');
    const sMid = new THREE.CylinderGeometry(0.43, 0.43, 0.058, 24);
    sMid.rotateX(Math.PI / 2);
    addPart(UB, sMid, 0, 1.28 - 0.9, 0.31, 0xf8fafc, undefined, undefined, undefined, 'armor');
    const sInner = new THREE.CylinderGeometry(0.3, 0.3, 0.064, 24);
    sInner.rotateX(Math.PI / 2);
    addPart(UB, sInner, 0, 1.28 - 0.9, 0.32, 0xdc2626, undefined, undefined, undefined, 'armor');
    const sCore = new THREE.CylinderGeometry(0.18, 0.18, 0.072, 20);
    sCore.rotateX(Math.PI / 2);
    addPart(UB, sCore, 0, 1.28 - 0.9, 0.33, 0x1e40af, undefined, undefined, undefined, 'armor');
    ubBo(0.14, 0.14, 0.03, 0, 1.28, 0.36, 0xf8fafc, 'armor');
    ubBo(0.15, 0.15, 0.03, 0, 1.38, -0.22, 0xf8fafc, 'cloth');
    ubBo(0.08, 0.14, 0.03, -0.1, 1.06, -0.21, 0xdc2626, 'cloth');
    ubBo(0.08, 0.14, 0.03, 0.1, 1.06, -0.21, 0xdc2626, 'cloth');
    ubBo(0.08, 0.14, 0.03, 0, 1.06, -0.21, 0xf8fafc, 'cloth');
    hdBo(0.09, 0.09, 0.03, 0, 2.02, -0.245, 0xf8fafc, 'armor');
  }
  if (s.hammer) {
    for (const [dx, dy] of [[-0.14, 1.46], [0.14, 1.46], [-0.12, 1.26], [0.12, 1.26], [-0.1, 1.06], [0.1, 1.06]]) {
      const d = new THREE.CylinderGeometry(0.055, 0.055, 0.03, 10);
      d.rotateX(Math.PI / 2);
      addPart(UB, d, dx, dy - 0.9, -0.22, 0xcbd5e1, undefined, undefined, undefined, 'armor');
    }
    ubBo(0.24, 0.15, 0.15, -0.28, 1.24, 0.28, 0x94a3b8, 'armor');
    ubCy(0.025, 0.025, 0.42, -0.28, 0.98, 0.28, 0x78350f, undefined, undefined, undefined, 'leather');
    ubBo(0.26, 0.16, 0.02, -0.28, 1.24, 0.36, 0x38bdf8, 'armor');
  }
  if (s.widowBite) {
    ubBo(0.11, 0.11, 0.03, 0, 0.9, -0.225, 0xef4444, 'armor');
  }
  if (s.bow) {
    const bowArc = new THREE.TorusGeometry(0.46, 0.026, 6, 14, Math.PI * 0.9);
    bowArc.rotateZ(-Math.PI * 0.45);
    addPart(UB, bowArc, -0.1, 1.28 - 0.9, 0.27, 0x3b0764, undefined, undefined, undefined, 'armor');
    addLimb(UB, [-0.36, 1.64 - 0.9, 0.27], [0.16, 0.92 - 0.9, 0.27], 0.008, 0.008, 0xe2e8f0, 'cloth');
    ubCy(0.07, 0.055, 0.54, 0.14, 1.32, 0.28, 0x1c1917, undefined, undefined, undefined, 'leather');
    ubBo(0.07, 0.12, 0.07, 0.14, 1.62, 0.28, 0xa855f7, 'armor');
  }
  if (s.eyepiece) hdBo(0.26, 0.055, 0.04, 0, 1.91, -0.245, 0xa855f7, 'armor');
  if (s.claws) {
    const collar = new THREE.TorusGeometry(0.21, 0.025, 6, 14);
    collar.rotateX(Math.PI / 2.2);
    addPart(UB, collar, 0, 1.57 - 0.9, -0.05, 0xcbd5e1, undefined, undefined, undefined, 'armor');
    ubBo(0.18, 0.022, 0.03, -0.12, 1.42, -0.22, 0xa855f7, 'armor');
    ubBo(0.18, 0.022, 0.03, 0.12, 1.42, -0.22, 0xa855f7, 'armor');
  }
  if (s.webPattern) {
    hdBo(0.11, 0.065, 0.03, -0.09, 1.91, -0.238, 0xf8fafc, 'armor');
    hdBo(0.11, 0.065, 0.03, 0.09, 1.91, -0.238, 0xf8fafc, 'armor');
    hdBo(0.13, 0.016, 0.034, -0.09, 1.945, -0.238, 0x090d16, 'cloth');
    hdBo(0.13, 0.016, 0.034, 0.09, 1.945, -0.238, 0x090d16, 'cloth');
    ubSp(0.065, 0, 1.36, -0.22, 0x090d16, 0.8, 1.3, 0.5, 'cloth');
    ubBo(0.24, 0.022, 0.02, 0, 1.41, -0.22, 0x090d16, 'cloth');
    ubBo(0.24, 0.022, 0.02, 0, 1.31, -0.22, 0x090d16, 'cloth');
    ubBo(0.08, 0.42, 0.26, -0.27, 1.22, 0, 0x1d4ed8, 'cloth');
    ubBo(0.08, 0.42, 0.26, 0.27, 1.22, 0, 0x1d4ed8, 'cloth');
  }
  if (s.eyeAmulet) {
    ubBo(0.46, 0.24, 0.06, 0, 1.68, 0.24, 0xb91c1c, 'cloth');
    ubBo(0.06, 0.22, 0.24, -0.24, 1.66, 0.14, 0xb91c1c, 'cloth');
    ubBo(0.06, 0.22, 0.24, 0.24, 1.66, 0.14, 0xb91c1c, 'cloth');
    const amu = new THREE.CylinderGeometry(0.075, 0.075, 0.035, 12);
    amu.rotateX(Math.PI / 2);
    addPart(UB, amu, 0, 1.38 - 0.9, -0.22, 0xfbbf24, undefined, undefined, undefined, 'armor');
    ubSp(0.04, 0, 1.38, -0.245, 0x22c55e, undefined, undefined, undefined, 'armor');
  }
  if (s.tiara) {
    hdBo(0.32, 0.055, 0.04, 0, 2.02, -0.225, 0xdc2626, 'armor');
    addPart(HD, new THREE.ConeGeometry(0.045, 0.16, 4), -0.1, 2.1 - 1.62, -0.21, 0xdc2626, undefined, undefined, undefined, 'armor');
    addPart(HD, new THREE.ConeGeometry(0.055, 0.2, 4), 0, 2.13 - 1.62, -0.22, 0xef4444, undefined, undefined, undefined, 'armor');
    addPart(HD, new THREE.ConeGeometry(0.045, 0.16, 4), 0.1, 2.1 - 1.62, -0.21, 0xdc2626, undefined, undefined, undefined, 'armor');
  }
  if (s.camo) {
    for (let i = 0; i < 32; i++) {
      const a = rnd(0, 6.28);
      const y = rnd(0.95, 1.55);
      ubSp(rnd(0.032, 0.065), Math.cos(a) * 0.28, y, Math.sin(a) * 0.2, s.camo[i % s.camo.length], 1, 1, 0.5, 'cloth');
    }
  }
  if (s.spike) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      addPart(HD, new THREE.ConeGeometry(0.07, 0.3, 6), Math.cos(a) * 0.15, 2.1 - 1.62, Math.sin(a) * 0.13, s.h, undefined, undefined, undefined, 'cloth');
    }
  }
  if (s.eyes && !s.webPattern && !s.nanoSpy) {
    for (const x of [-0.084, 0.084]) {
      hdSp(0.05, x, 1.905, -0.205, 0xffffff, 1, 1.1, 0.5, 'armor');
      hdSp(0.034, x, 1.905, -0.228, s.eyes, undefined, undefined, undefined, 'armor');
      hdSp(0.014, x + 0.01, 1.92, -0.242, 0xffffff, undefined, undefined, undefined, 'armor');
    }
  }
  if (s.band) hdBo(0.16, 0.1, 0.03, 0, 1.96, -0.27, s.band, 'armor');
  if (s.scarf) {
    ubCy(0.2, 0.18, 0.12, 0, 1.62, 0, s.scarf, undefined, undefined, undefined, 'cloth');
    ubBo(0.12, 0.5, 0.04, 0.1, 1.3, 0.3, s.scarf, 'cloth');
  }
  if (s.skirt) addPart(UB, new THREE.CylinderGeometry(0.22, 0.38, 0.3, 12), 0, -0.1, 0, s.skirt, undefined, undefined, undefined, 'cloth');
  if (s.ribbon) ubBo(0.14, 0.1, 0.04, 0, 1.5, -0.26, s.ribbon, 'cloth');
  if (s.katana) {
    addLimb(UB, [0.25, 0.1, 0.5], [-0.25, 0.85, 0.5], 0.025, 0.025, 0xcfd8dc, 'armor');
    addLimb(UB, [0.25, 0.1, 0.5], [0.3, 0.0, 0.5], 0.04, 0.04, 0x111111, 'leather');
  }
  if (s.ears) {
    addPart(HD, new THREE.ConeGeometry(0.06, 0.16, 4), -0.14, 2.12 - 1.62, 0, s.h, undefined, undefined, undefined, 'cloth');
    addPart(HD, new THREE.ConeGeometry(0.06, 0.16, 4), 0.14, 2.12 - 1.62, 0, s.h, undefined, undefined, undefined, 'cloth');
  }
  if (s.long) ubBo(0.36, 0.62, 0.11, 0, 1.55, 0.22, s.h, 'cloth');
  if (s.bun) hdSp(0.1, 0, 2.12, 0.05, s.h, undefined, undefined, undefined, 'cloth');
  if (s.pads) {
    ubSp(0.2, 0.42, 1.58, 0, s.pads, 1, 0.7, 1, 'armor');
    ubSp(0.2, -0.42, 1.58, 0, s.pads, 1, 0.7, 1, 'armor');
  }
  if (s.helm && !s.armor && !s.ghillieCloak && !s.ghillieLeaves) {
    addPart(HD, new THREE.SphereGeometry(0.282, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.59), 0, 1.93 - 1.62, 0.01, s.helm, undefined, undefined, undefined, 'armor');
    hdBo(0.32, 0.05, 0.08, 0, 1.98, -0.22, dk(s.helm, 0.8), 'armor');
    if (s.usArmy) {
      // FAST / OPS-CORE side ARC rails, rear NVG battery pack & chinstrap
      hdBo(0.035, 0.06, 0.24, -0.275, 1.95, 0.02, 0x1a1e22, 'armor');
      hdBo(0.035, 0.06, 0.24, 0.275, 1.95, 0.02, 0x1a1e22, 'armor');
      hdBo(0.16, 0.09, 0.07, 0, 1.94, 0.27, 0x1e2226, 'armor');
      hdBo(0.035, 0.14, 0.035, -0.19, 1.79, -0.05, 0x26292d, 'leather');
      hdBo(0.035, 0.14, 0.035, 0.19, 1.79, -0.05, 0x26292d, 'leather');
      if (s.usArmy === 'marine') {
        // USMC Desert ballistic sand goggles resting on helmet brow
        hdBo(0.29, 0.085, 0.065, 0, 2.02, -0.245, 0x6b5c42, 'armor');
        hdBo(0.24, 0.058, 0.03, 0, 2.02, -0.275, 0x111827, 'armor');
      }
      if (s.usArmy === 'delta') {
        // SOCOM lower tactical balaclava + ballistic eye-pro
        hdCy(0.24, 0.23, 0.17, 0, 1.76, -0.01, 0x16191d, 1, 1, 1.02, 'cloth');
        hdBo(0.27, 0.075, 0.05, 0, 1.905, -0.23, 0x0c1015, 'armor');
      }
    }
  }
  if (s.nvg) {
    hdBo(0.14, 0.065, 0.06, 0, 2.03, -0.265, 0x161a20, 'armor');
    if (s.usArmy) {
      // GPNVG-18 Quad-Lens Panoramic Night Vision Goggles (4 optical tubes!)
      for (const nx of [-0.105, -0.038, 0.038, 0.105]) {
        const tube = new THREE.CylinderGeometry(0.025, 0.025, 0.11, 10);
        tube.rotateX(Math.PI / 2);
        addPart(HD, tube, nx, 1.98 - 1.62, -0.295, 0x14171c, undefined, undefined, undefined, 'armor');
        hdSp(0.019, nx, 1.98, -0.348, s.nvg, undefined, undefined, undefined, 'armor');
      }
    } else {
      hdCy(0.03, 0.03, 0.1, -0.055, 1.97, -0.28, 0x111418, undefined, undefined, undefined, 'armor');
      hdCy(0.03, 0.03, 0.1, 0.055, 1.97, -0.28, 0x111418, undefined, undefined, undefined, 'armor');
      hdSp(0.022, -0.055, 1.97, -0.32, s.nvg, undefined, undefined, undefined, 'armor');
      hdSp(0.022, 0.055, 1.97, -0.32, s.nvg, undefined, undefined, undefined, 'armor');
    }
  }
  if (s.headset) {
    hdSp(0.075, -0.255, 1.88, 0, s.headset, 0.65, 1.15, 1, 'armor');
    hdSp(0.075, 0.255, 1.88, 0, s.headset, 0.65, 1.15, 1, 'armor');
    hdBo(0.02, 0.02, 0.16, -0.22, 1.8, -0.14, 0x111111, 'armor');
  }
  if (s.ghillie && !s.ghillieCloak && !s.ghillieLeaves) {
    const gCols = [0x3d4f28, 0x263418, 0x556838, 0x4b3b24];
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      ubSp(rnd(0.055, 0.09), side * rnd(0.24, 0.44), rnd(1.38, 1.62), rnd(-0.14, 0.18), gCols[i % gCols.length], 1.1, 0.7, 1.1, 'cloth');
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      hdSp(0.065, Math.cos(a) * 0.22, 2.06, Math.sin(a) * 0.2, gCols[i % gCols.length], 1.2, 0.75, 1.2, 'cloth');
    }
  }
  if (s.flightMask) {
    hdBo(0.26, 0.09, 0.06, 0, 1.9, -0.245, 0x0f172a, 'armor');
    hdCy(0.075, 0.055, 0.11, 0, 1.78, -0.23, 0x1e242c, undefined, undefined, undefined, 'armor');
    hdCy(0.022, 0.022, 0.24, 0, 1.64, -0.24, 0x111418, undefined, undefined, undefined, 'leather');
  }
  if (s.cape) ubBo(0.62, 0.98, 0.05, 0, 1.08, 0.26, s.cape, 'cloth');
  if (s.mask && !s.ghillieCloak && !s.ghillieLeaves) hdBo(0.3, 0.1, 0.05, 0, 1.88, -0.23, s.mask, 'cloth');
  if (s.emb && !s.arcReactor && !s.shieldBack && !s.webPattern) ubBo(0.16, 0.16, 0.03, 0, 1.34, -0.22, s.emb, 'armor');
  if (s.glow && !s.arcReactor) ubSp(0.06, 0, 1.34, -0.24, s.glow, undefined, undefined, undefined, 'armor');

  // Sculpted Deltoid Caps on upperBody
  ubSp(0.135, 0.36, 1.5, 0, s.nanoSpy ? 0x262e3d : s.utilityUniform ? 0x8f97a0 : s.t, 1.0, 0.88, 0.96, suitBucket);
  ubSp(0.135, -0.36, 1.5, 0, s.nanoSpy ? 0x262e3d : s.utilityUniform ? 0x8f97a0 : s.t, 1.0, 0.88, 0.96, suitBucket);

  // Assemble headGroup & upperBody with cached multi-bucket PBR materials
  headGroup.add(mergeBucketedParts(HD, Boolean(s.metallic)));
  const hdLeavesMesh = buildLeafCardsMesh(HD_LEAVES);
  if (hdLeavesMesh) headGroup.add(hdLeavesMesh);
  upperBody.add(headGroup);

  upperBody.add(mergeBucketedParts(UB, Boolean(s.metallic)));
  const ubLeavesMesh = buildLeafCardsMesh(UB_LEAVES);
  if (ubLeavesMesh) upperBody.add(ubLeavesMesh);

  // Helper to sculpt realistic human hands with palm, knuckles, opposable thumb & 4 articulated fingers
  const addAnatomicalHand = (
    list: PartEntry[],
    wx: number,
    wy: number,
    wz: number,
    side: 1 | -1, // 1 = right hand, -1 = left hand
    palmCol: number,
    palmBucket: PbrBucket,
    fingerCol: number,
    fingerBucket: PbrBucket,
    gripPose: boolean,
  ) => {
    // Wrist joint + dorsal metacarpal palm
    mkSp(list, 0.052, wx, wy, wz, palmCol, 1.02, 0.82, 1.05, palmBucket);
    mkBo(list, 0.084, 0.036, 0.092, wx, wy - 0.006, wz - 0.048, palmCol, palmBucket);
    // Knuckle ridge across base of fingers
    mkSp(list, 0.044, wx, wy + 0.004, wz - 0.088, dk(palmCol, 0.94), 1.05, 0.45, 0.45, palmBucket);

    // 4 articulated fingers (index, middle, ring, pinky) with proximal + curled distal phalanges
    const fingerSpecs = [
      { ox: -side * 0.031, len: 0.054, rad: 0.0115 }, // index
      { ox: -side * 0.010, len: 0.060, rad: 0.0120 }, // middle
      { ox: side * 0.011, len: 0.055, rad: 0.0112 },  // ring
      { ox: side * 0.031, len: 0.044, rad: 0.0098 },  // pinky
    ];
    for (const f of fingerSpecs) {
      const fx = wx + f.ox;
      const fy0 = wy - 0.006;
      const fz0 = wz - 0.090;
      const fy1 = fy0 - (gripPose ? 0.014 : 0.010);
      const fz1 = fz0 - f.len * 0.56;
      const fy2 = fy1 - (gripPose ? 0.028 : 0.018);
      const fz2 = fz1 - f.len * (gripPose ? 0.36 : 0.44);
      // Proximal phalanx
      addLimb(list, [fx, fy0, fz0], [fx, fy1, fz1], f.rad, f.rad * 0.88, fingerCol, fingerBucket);
      // Distal phalanx + fingertip
      addLimb(list, [fx, fy1, fz1], [fx, fy2, fz2], f.rad * 0.86, f.rad * 0.72, fingerCol, fingerBucket);
      mkSp(list, f.rad * 0.76, fx, fy2, fz2, fingerCol, undefined, undefined, undefined, fingerBucket);
    }

    // Opposable thumb (medial side, 2 phalanges + pad)
    const tx0 = wx - side * 0.044;
    const ty0 = wy - 0.012;
    const tz0 = wz - 0.032;
    const tx1 = tx0 - side * 0.024;
    const ty1 = ty0 - 0.016;
    const tz1 = tz0 - 0.034;
    const tx2 = tx1 - side * 0.006;
    const ty2 = ty1 - 0.012;
    const tz2 = tz1 - 0.030;
    addLimb(list, [tx0, ty0, tz0], [tx1, ty1, tz1], 0.014, 0.012, fingerCol, fingerBucket);
    addLimb(list, [tx1, ty1, tz1], [tx2, ty2, tz2], 0.012, 0.010, fingerCol, fingerBucket);
    mkSp(list, 0.0105, tx2, ty2, tz2, fingerCol, undefined, undefined, undefined, fingerBucket);
  };

  // Articulated Sculpted Right Arm (deltoid -> biceps/triceps -> elbow -> forearm -> wrist -> 5-finger hand)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.37, 0.58, 0);
  const RA: PartEntry[] = [];
  const RA_LEAVES: [THREE.BufferGeometry, number][] = [];
  const raUpperCol = s.nanoSpy ? 0x232a36 : s.utilityUniform ? 0x8f97a0 : s.t;
  const raForeIsSuit = Boolean(s.nanoSpy || s.utilityUniform || s.faceplate || s.webPattern || s.claws || s.ghillieCloak || s.ghillieLeaves || s.usArmy);
  const raForeCol = s.nanoSpy ? 0x1c212b : s.utilityUniform ? s.t : raForeIsSuit ? s.t : s.s;
  const raForeBucket: PbrBucket = raForeIsSuit ? suitBucket : 'skin';
  const raGloveCol = s.faceplate ? 0xf59e0b : s.nanoSpy ? 0x161b24 : s.usArmy === 'marine' ? 0x7c6949 : s.usArmy === 'ranger' ? 0x5c4f38 : 0x1d2229;
  const raGloveBucket: PbrBucket = s.faceplate || s.nanoSpy ? 'armor' : 'leather';
  // Tactical fingerless skin fingertips on normal characters so fingers are visibly human!
  const fingerSkinCol = s.faceplate || s.nanoSpy || s.webPattern ? raGloveCol : s.s;
  const fingerSkinBucket: PbrBucket = s.faceplate || s.nanoSpy || s.webPattern ? raGloveBucket : 'skin';
  addLimb(RA, [0, 0, 0], [0.02, -0.26, -0.15], 0.092, 0.074, raUpperCol, suitBucket);
  mkSp(RA, 0.078, 0.012, -0.13, -0.08, dk(raUpperCol, 0.96), 0.96, 1.24, 1.04, suitBucket); // bicep muscle contour
  addLimb(RA, [0.02, -0.26, -0.15], [-0.1, -0.22, -0.31], 0.070, 0.052, raForeCol, raForeBucket);
  mkSp(RA, 0.072, 0.02, -0.26, -0.15, s.nanoSpy ? 0x4b607f : dk(s.t, 0.52), undefined, undefined, undefined, 'armor');
  addAnatomicalHand(RA, -0.1, -0.22, -0.32, 1, raGloveCol, raGloveBucket, fingerSkinCol, fingerSkinBucket, true);
  if (s.widowBite) {
    mkCy(RA, 0.082, 0.082, 0.11, -0.06, -0.23, -0.24, 0x111827, undefined, undefined, undefined, 'armor');
    mkBo(RA, 0.04, 0.05, 0.04, -0.06, -0.21, -0.29, 0x22d3ee, 'armor');
  }
  if (s.faceplate) mkSp(RA, 0.055, -0.1, -0.22, -0.39, 0x38bdf8, undefined, undefined, undefined, 'armor');
  if (s.chaosAura) mkSp(RA, 0.075, -0.1, -0.22, -0.4, 0xef4444, undefined, undefined, undefined, 'armor');
  if (s.claws) {
    for (const cz of [-0.03, 0, 0.03]) {
      mkBo(RA, 0.015, 0.015, 0.11, -0.1 + cz, -0.24, -0.45, 0xe2e8f0, 'armor');
    }
  }
  if (s.ghillieCloak || s.ghillieLeaves) {
    const armLeafCount = s.ghillieFull ? 16 : 8;
    for (let i = 0; i < armLeafCount; i++) {
      const f = i / Math.max(1, armLeafCount - 1);
      addLeafTuft(
        RA_LEAVES,
        0.02 - f * 0.11 + rnd(-0.02, 0.02),
        -0.05 - f * 0.18 + rnd(-0.02, 0.02),
        -0.04 - f * 0.25 + rnd(-0.02, 0.02),
        rnd(0.20, 0.30),
        rnd(-0.45, 0.45),
        rnd(0, 6.28),
        0,
        leafPalette[i % leafPalette.length],
      );
    }
  }
  rightArm.add(mergeBucketedParts(RA, Boolean(s.metallic)));
  const raLeavesMesh = buildLeafCardsMesh(RA_LEAVES);
  if (raLeavesMesh) rightArm.add(raLeavesMesh);

  // Mount Gun inside rightArm so pistol grip sits squarely in the right hand with the buttstock 100% clear of the chest
  const gun = buildWeapon();
  gun.position.set(-0.07, -0.12, -0.46);
  gun.scale.setScalar(0.88);
  rightArm.add(gun);
  upperBody.add(rightArm);

  // Articulated Sculpted Left Arm (deltoid -> biceps -> elbow -> forearm -> wrist -> 5-finger hand)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.37, 0.58, 0);
  const LA: PartEntry[] = [];
  const LA_LEAVES: [THREE.BufferGeometry, number][] = [];
  addLimb(LA, [0, 0, 0], [0, -0.28, -0.05], 0.092, 0.074, raUpperCol, suitBucket);
  mkSp(LA, 0.078, -0.008, -0.14, -0.025, dk(raUpperCol, 0.96), 0.96, 1.24, 1.04, suitBucket);
  addLimb(LA, [0, -0.28, -0.05], [0.02, -0.52, -0.16], 0.070, 0.052, raForeCol, raForeBucket);
  mkSp(LA, 0.072, 0, -0.28, -0.05, s.nanoSpy ? 0x4b607f : dk(s.t, 0.52), undefined, undefined, undefined, 'armor');
  addAnatomicalHand(LA, 0.02, -0.54, -0.17, -1, raGloveCol, raGloveBucket, fingerSkinCol, fingerSkinBucket, true);
  if (s.widowBite) mkBo(LA, 0.06, 0.07, 0.06, 0.02, -0.45, -0.14, 0x22d3ee, 'armor');
  if (s.chaosAura) mkSp(LA, 0.085, 0.02, -0.56, -0.24, 0xef4444, undefined, undefined, undefined, 'armor');
  if (s.claws) mkBo(LA, 0.08, 0.02, 0.12, 0.02, -0.56, -0.32, 0xe2e8f0, 'armor');
  if (s.ghillieCloak || s.ghillieLeaves) {
    const armLeafCount = s.ghillieFull ? 16 : 8;
    for (let i = 0; i < armLeafCount; i++) {
      const f = i / Math.max(1, armLeafCount - 1);
      addLeafTuft(
        LA_LEAVES,
        rnd(-0.02, 0.03),
        -0.05 - f * 0.48,
        -0.04 - f * 0.13,
        rnd(0.20, 0.30),
        rnd(-0.45, 0.45),
        rnd(0, 6.28),
        0,
        leafPalette[i % leafPalette.length],
      );
    }
  }
  leftArm.add(mergeBucketedParts(LA, Boolean(s.metallic)));
  const laLeavesMesh = buildLeafCardsMesh(LA_LEAVES);
  if (laLeavesMesh) leftArm.add(laLeavesMesh);
  upperBody.add(leftArm);

  lod0Group.add(upperBody);
  g.upperBody = upperBody;
  g.headGroup = headGroup;
  g.rightArm = rightArm;
  g.leftArm = leftArm;
  g.gun = gun;

  // Articulated Hip -> Knee (shin) -> Ankle (foot) legs with anatomical quadriceps thigh & calf muscles
  const shins: THREE.Group[] = [];
  const feet: THREE.Group[] = [];
  g.legs = [-0.155, 0.155].map((x, legIdx) => {
    const lg = new THREE.Group();
    const thighParts: PartEntry[] = [];
    const thighLeaves: [THREE.BufferGeometry, number][] = [];
    const thighLathe = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.106, -0.46),
        new THREE.Vector2(0.126, -0.30),
        new THREE.Vector2(0.150, -0.14),
        new THREE.Vector2(0.156, 0.0),
      ],
      14,
    );
    thighLathe.computeVertexNormals();
    addPart(thighParts, thighLathe, 0, 0, 0, s.p, undefined, undefined, undefined, suitBucket);
    // Anatomical quadriceps front curve + glute/hip cap for muscular human thigh (coxa)
    mkSp(thighParts, 0.118, 0, -0.21, -0.042, dk(s.p, 0.96), 0.96, 1.55, 0.82, suitBucket);
    mkSp(thighParts, 0.132, 0, -0.02, 0.032, dk(s.p, 0.94), 1.06, 0.92, 0.98, suitBucket);
    if (s.nanoSpy) {
      mkBo(thighParts, 0.17, 0.26, 0.14, legIdx ? 0.04 : -0.04, -0.24, -0.06, 0x262e3d, 'armor');
      mkBo(thighParts, 0.04, 0.34, 0.18, legIdx ? 0.12 : -0.12, -0.22, 0, 0x4b607f, 'armor');
    }
    if (s.utilityUniform || s.usArmy) {
      mkBo(thighParts, 0.08, 0.16, 0.16, legIdx ? 0.11 : -0.11, -0.26, 0, dk(s.p, 0.88), 'cloth');
      if (s.usArmy && legIdx === 1) {
        // Drop-leg tactical sidearm holster on right thigh
        mkBo(thighParts, 0.09, 0.18, 0.13, 0.135, -0.22, -0.02, s.usArmy === 'delta' ? 0x16191d : 0x5c4f38, 'armor');
      }
    }
    if (s.camo) {
      for (let i = 0; i < 6; i++) {
        const a = rnd(0, 6.28);
        const y = rnd(-0.42, -0.04);
        mkSp(thighParts, rnd(0.03, 0.05), Math.cos(a) * 0.135, y, Math.sin(a) * 0.135, s.camo[i % s.camo.length], undefined, undefined, undefined, 'cloth');
      }
    }
    if (s.ghillieCloak || s.ghillieLeaves) {
      const thighLeafCount = s.ghillieFull ? 16 : 8;
      for (let i = 0; i < thighLeafCount; i++) {
        const a = (i / thighLeafCount) * Math.PI * 2 + rnd(-0.2, 0.2);
        addLeafTuft(
          thighLeaves,
          Math.cos(a) * 0.15,
          rnd(-0.44, -0.03),
          Math.sin(a) * 0.15,
          rnd(0.20, 0.30),
          rnd(-0.45, 0.45),
          a,
          0,
          leafPalette[i % leafPalette.length],
        );
      }
    }
    lg.position.set(x, 0.9, 0);
    lg.add(mergeBucketedParts(thighParts, Boolean(s.metallic)));
    const tlMesh = buildLeafCardsMesh(thighLeaves);
    if (tlMesh) lg.add(tlMesh);

    const sg = new THREE.Group();
    sg.position.set(0, -0.46, 0);
    const shinParts: PartEntry[] = [];
    const shinLeaves: [THREE.BufferGeometry, number][] = [];
    const calfLathe = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.086, -0.34),
        new THREE.Vector2(0.114, -0.22),
        new THREE.Vector2(0.122, -0.12),
        new THREE.Vector2(0.108, 0.0),
      ],
      14,
    );
    calfLathe.computeVertexNormals();
    addPart(shinParts, calfLathe, 0, 0, 0, s.p, undefined, undefined, undefined, suitBucket);
    const kneePadCol = s.nanoSpy ? 0x3b4d6b : s.usArmy === 'marine' ? 0x7c6a4a : s.usArmy === 'ranger' ? 0x5c503a : 0x21262c;
    mkSp(shinParts, 0.114, 0, 0, -0.068, kneePadCol, 0.95, 0.92, 0.85, 'armor');
    mkBo(shinParts, 0.2, 0.095, 0.18, 0, -0.04, -0.075, s.nanoSpy ? 0x222936 : dk(s.p), 'armor');
    mkCy(shinParts, 0.112, 0.112, 0.06, 0, -0.25, 0, s.nanoSpy ? 0x4b607f : dk(s.p, 0.7), undefined, undefined, undefined, 'leather');
    if (s.armor || s.usArmy) mkSp(shinParts, 0.145, 0, 0, -0.085, kneePadCol, 1, 1, 0.6, 'armor');
    if (s.camo) {
      for (let i = 0; i < 4; i++) {
        const a = rnd(0, 6.28);
        mkSp(shinParts, rnd(0.028, 0.045), Math.cos(a) * 0.1, rnd(-0.28, -0.04), Math.sin(a) * 0.1, s.camo[i % s.camo.length], undefined, undefined, undefined, 'cloth');
      }
    }
    if (s.ghillieCloak || s.ghillieLeaves) {
      const shinLeafCount = s.ghillieFull ? 14 : 7;
      for (let i = 0; i < shinLeafCount; i++) {
        const a = (i / shinLeafCount) * Math.PI * 2 + rnd(-0.2, 0.2);
        addLeafTuft(
          shinLeaves,
          Math.cos(a) * 0.12,
          rnd(-0.30, -0.02),
          Math.sin(a) * 0.12,
          rnd(0.19, 0.28),
          rnd(-0.45, 0.45),
          a,
          0,
          leafPalette[i % leafPalette.length],
        );
      }
    }
    sg.add(mergeBucketedParts(shinParts, Boolean(s.metallic)));
    const slMesh = buildLeafCardsMesh(shinLeaves);
    if (slMesh) sg.add(slMesh);

    // Ankle-pivoted contoured tactical combat boot (world sole at y = 0)
    const fg = new THREE.Group();
    const ft: PartEntry[] = [];
    const bootCol = s.boot || 0x242424;
    const bootMatBucket: PbrBucket = s.metallic ? 'armor' : 'leather';
    mkCy(ft, 0.092, 0.102, 0.1, 0, -0.02, 0, bootCol, undefined, undefined, undefined, bootMatBucket);
    mkBo(ft, 0.19, 0.1, 0.33, 0, -0.045, -0.05, bootCol, bootMatBucket);
    mkSp(ft, 0.098, 0, -0.056, -0.185, s.utilityUniform ? dk(bootCol, 0.85) : 0x17191d, 0.96, 0.72, 1.08, 'armor');
    mkBo(ft, 0.18, 0.088, 0.1, 0, -0.05, 0.088, dk(bootCol, 0.75), bootMatBucket);
    mkBo(ft, 0.11, 0.028, 0.14, 0, 0.015, -0.09, s.utilityUniform ? 0x3f2918 : 0x111111, 'leather');
    mkBo(ft, 0.21, 0.038, 0.38, 0, -0.101, -0.05, s.utilityUniform ? 0x3b2618 : 0x101215, 'leather');
    fg.position.set(0, -0.32, 0);
    fg.add(mergeBucketedParts(ft, Boolean(s.metallic)));
    sg.add(fg);
    feet.push(fg);

    lg.add(sg);
    shins.push(sg);
    lod0Group.add(lg);
    return lg;
  });
  g.shins = shins;
  g.feet = feet;

  // Build smooth anatomical LOD1 & LOD2 silhouettes (zero BoxGeometry bricks — contoured humanoids even at 120m+)
  const proxyMat = getLodProxyMat();
  const l1Parts: [THREE.BufferGeometry, number][] = [];
  const l1TorsoCol = s.nanoSpy ? 0x1e2430 : s.t;
  const l1HeadCol = s.faceplate || s.webPattern || s.nanoSpy ? s.t : s.s;
  const l1HairCol = s.h || dk(l1TorsoCol, 0.7);
  // Contoured upper/lower torso + shoulders + neck
  addPart(l1Parts, new THREE.CylinderGeometry(0.27, 0.20, 0.44, 10), 0, 1.38, 0, l1TorsoCol, 1.04, 1.0, 0.72);
  addPart(l1Parts, new THREE.CylinderGeometry(0.20, 0.23, 0.30, 10), 0, 1.04, 0, l1TorsoCol, 1.0, 1.0, 0.74);
  addPart(l1Parts, new THREE.CylinderGeometry(0.085, 0.095, 0.14, 8), 0, 1.65, 0, l1HeadCol);
  addPart(l1Parts, new THREE.SphereGeometry(0.18, 10, 8), 0, 1.84, 0, l1HeadCol, 0.94, 1.12, 0.98);
  if (!s.faceplate && !s.webPattern && !s.nanoSpy) {
    addPart(l1Parts, new THREE.SphereGeometry(0.19, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), 0, 1.87, 0.01, l1HairCol, 1.0, 1.08, 1.04);
  }
  // Rounded capsule shoulders & arms
  addPart(l1Parts, new THREE.CapsuleGeometry(0.068, 0.42, 4, 8), -0.32, 1.30, -0.06, s.t);
  addPart(l1Parts, new THREE.CapsuleGeometry(0.068, 0.42, 4, 8), 0.32, 1.30, -0.10, s.t);
  const lod1Body = new THREE.Mesh(mergeColorPartsRaw(l1Parts), proxyMat);
  lod1Body.castShadow = false;
  lod1Body.receiveShadow = true;
  lod1Group.add(lod1Body);

  const legGeo = getLodSimpleLegGeo();
  const legColor = s.p;
  const lod1LegMat = new THREE.MeshStandardMaterial({ color: legColor, roughness: 0.82, metalness: 0.08 });
  const lod1Legs: THREE.Mesh[] = [-0.145, 0.145].map((lx) => {
    const lm = new THREE.Mesh(legGeo, lod1LegMat);
    lm.position.set(lx, 0.88, 0);
    lm.castShadow = false;
    lod1Group.add(lm);
    return lm;
  });
  g.lod1Legs = lod1Legs;

  const lod1Gun = new THREE.Mesh(getLodSimpleGunGeo(), proxyMat);
  lod1Gun.position.set(0.24, 1.2, -0.22);
  lod1Gun.castShadow = false;
  lod1Group.add(lod1Gun);
  g.lod1Gun = lod1Gun;

  // LOD2 lightweight sculpted humanoid silhouette (zero boxes — smooth capsules & sphere for distant 150m+ targets)
  const l2Parts: [THREE.BufferGeometry, number][] = [
    [new THREE.CapsuleGeometry(0.11, 0.62, 4, 6).translate(-0.13, 0.44, 0), s.p],
    [new THREE.CapsuleGeometry(0.11, 0.62, 4, 6).translate(0.13, 0.44, 0), s.p],
    [new THREE.CylinderGeometry(0.26, 0.20, 0.72, 8).scale(1.0, 1.0, 0.72).translate(0, 1.24, 0), l1TorsoCol],
    [new THREE.CapsuleGeometry(0.06, 0.42, 3, 6).translate(-0.30, 1.28, 0), l1TorsoCol],
    [new THREE.CapsuleGeometry(0.06, 0.42, 3, 6).translate(0.30, 1.28, 0), l1TorsoCol],
    [new THREE.SphereGeometry(0.175, 8, 6).scale(0.95, 1.12, 1.0).translate(0, 1.82, 0), l1HeadCol],
  ];
  const lod2Mesh = new THREE.Mesh(mergeColorPartsRaw(l2Parts), proxyMat);
  lod2Mesh.castShadow = false;
  lod2Mesh.receiveShadow = false;
  lod2Group.add(lod2Mesh);

  if (s.hulkScale) {
    g.scale.set(s.hulkScale, 1 + (s.hulkScale - 1) * 0.65, s.hulkScale);
  }

  if (s.glbModel) {
    const hideProcedural = [upperBody, ...g.legs];
    for (const part of hideProcedural) {
      if (part !== gun) part.visible = false;
    }
    const attachOptions = {
      labelText: s.playerNick || s.n,
      labelSub: s.playerNick ? `${s.n} · ${s.subtitle || 'Operador 3D GLB'}` : s.subtitle || 'Operador 3D GLB',
      accentHex: s.accentHex || '#38bdf8',
      verified: Boolean(s.verified),
      customHeroStyle: s.customHeroStyle,
      tint: s.glbTint,
      modularOutfit: s.modularOutfit,
    };
    const cachedGlb = getCachedHeroGlb(s.glbModel);
    if (cachedGlb) {
      g.glbController = attachGlbHeroController(cachedGlb, lod0Group, gun, hideProcedural, attachOptions);
    } else {
      void preloadHeroGlb(s.glbModel)
        .then((gltf) => {
          if (g.glbDisposed) return;
          g.glbController = attachGlbHeroController(gltf, lod0Group, gun, hideProcedural, attachOptions);
        })
        .catch(() => {
          for (const part of hideProcedural) {
            if (part !== gun) part.visible = true;
          }
        });
    }
  }
  return g;
}

let _armyOliveTex: THREE.CanvasTexture | null = null;
let _armyCamoTex: THREE.CanvasTexture | null = null;
function getArmyVehicleTex(camo: boolean): THREE.CanvasTexture {
  if (camo && _armyCamoTex) return _armyCamoTex;
  if (!camo && _armyOliveTex) return _armyOliveTex;

  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;

  // Base Brazilian Army Olive Drab ("Verde-Oliva EB")
  g.fillStyle = camo ? '#42532e' : '#3d4d2b';
  g.fillRect(0, 0, 128, 128);

  if (camo) {
    const patches = ['#2b371e', '#55683d', '#4c3e27', '#232c18'];
    for (let i = 0; i < 28; i++) {
      g.fillStyle = patches[i % patches.length];
      g.beginPath();
      g.ellipse(
        (i * 47 + 13) % 128,
        (i * 61 + 19) % 128,
        12 + (i % 15),
        7 + ((i * 3) % 11),
        (i * 0.6) % Math.PI,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
  } else {
    // Subtle military matte paint micro-grain & tactical weathering
    for (let i = 0; i < 240; i++) {
      g.fillStyle = i % 2 === 0 ? 'rgba(22,30,15,0.12)' : 'rgba(130,150,95,0.08)';
      g.fillRect((i * 37) % 128, (i * 53) % 128, 3, 2);
    }
  }

  // Subtle Brazilian Army tactical chevron / EB stencil band
  g.fillStyle = 'rgba(234, 179, 8, 0.22)';
  g.fillRect(0, 118, 128, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (camo) _armyCamoTex = tex;
  else _armyOliveTex = tex;
  return tex;
}

export function buildVehicle(car: 0 | 1 | 2, x: number, z: number, yaw: number, ty?: number): VehicleObject {
  const g = new THREE.Group();
  const lod0Group = new THREE.Group();
  const lod1Group = new THREE.Group();
  lod1Group.visible = false;
  g.add(lod0Group, lod1Group);
  const wheels: THREE.Object3D[] = [];
  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const taillightMats: THREE.MeshStandardMaterial[] = [];
  const headlightBeams: THREE.Object3D[] = [];

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x5d93b8,
    roughness: 0.06,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.52,
    reflectivity: 0.95,
    envMapIntensity: 1.45,
    transparent: true,
    opacity: 0.68,
  });
  const mirrorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.03,
    metalness: 0.98,
    clearcoat: 1.0,
    envMapIntensity: 1.6,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.38, metalness: 0.78, envMapIntensity: 1.2 });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8e2ee,
    roughness: 0.14,
    metalness: 0.95,
    clearcoat: 0.6,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });
  const ebGoldMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.32, metalness: 0.72, envMapIntensity: 1.25 });
  const armyMat = (camo = false) =>
    new THREE.MeshPhysicalMaterial({
      map: getArmyVehicleTex(camo),
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.32,
      clearcoat: 0.82,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.35,
    });
  const oliveMat = armyMat(false);
  const camoMat = armyMat(true);

  const bx = (
    w: number,
    h: number,
    d: number,
    px: number,
    py: number,
    pz: number,
    c: number,
    parent?: THREE.Group,
    mat?: THREE.Material,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || stdMat(c));
    m.position.set(px, py, pz);
    m.castShadow = true;
    m.receiveShadow = true;
    (parent || lod0Group).add(m);
    return m;
  };
  const bp = (w: number, h: number, d: number, px: number, py: number, pz: number, mat: THREE.Material = oliveMat) =>
    bx(w, h, d, px, py, pz, 0x3d4d2b, lod0Group, mat);
  const sp = (
    r: number,
    px: number,
    py: number,
    pz: number,
    sx: number,
    sy: number,
    sz: number,
    mat: THREE.Material,
  ) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), mat);
    m.scale.set(sx, sy, sz);
    m.position.set(px, py, pz);
    m.castShadow = true;
    lod0Group.add(m);
    return m;
  };

    // Detailed Military Wheel Assembly (rubber tire + tread ribs + army olive rim + lug bolts + fender arch)
  const addWheel = (px: number, pz: number, r = 0.46, withArch = true) => {
    const wg = new THREE.Group();
    wg.position.set(px, r, pz);
    const w = car === 1 ? 0.38 : 0.22;

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 16), stdMat(0x14171a, 0.92, 0.05));
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.02, 12), oliveMat);
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.22, w + 0.04, 10), darkMetalMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);

    // Subtle tread/lug spokes so wheel rotation is clearly visible when driving
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, r * 0.9, 0.06), darkMetalMat);
    wg.add(spoke);

    lod0Group.add(wg);
    wheels.push(wg);

    if (withArch && car === 1) {
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.24, r * 1.24, 0.32, 12), darkMetalMat);
      arch.rotation.z = Math.PI / 2;
      arch.position.set(px * 0.93, r + 0.06, pz);
      lod0Group.add(arch);
    }
  };
  const add4Wheels = (frontZ: number, rearZ: number, r = 0.46) => {
    addWheel(-1.02, -frontZ, r);
    addWheel(1.02, -frontZ, r);
    addWheel(-1.02, rearZ, r);
    addWheel(1.02, rearZ, r);
  };

  // Night-activated Headlight + Additive Light Beam Cone
  const addHeadlight = (px: number, py: number, pz: number, radius = 0.14, beamLen = 14) => {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.15, radius * 1.15, 0.08, 10), darkMetalMat);
    housing.rotation.x = Math.PI / 2;
    housing.position.set(px, py, pz);
    lod0Group.add(housing);

    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.15,
      metalness: 0.4,
      emissive: 0xfff3b0,
      emissiveIntensity: 0,
    });
    headlightMats.push(hlMat);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.09, 10), hlMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(px, py, pz - 0.02);
    lod0Group.add(lens);

    // Soft additive volumetric cone projecting forward along -Z
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff6c7,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const beamGeo = new THREE.ConeGeometry(radius * 14, beamLen, 12, 1, true);
    beamGeo.translate(0, -beamLen * 0.5, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(px, py - 0.08, pz - 0.08);
    beam.rotation.x = -0.07;
    beam.visible = false;
    lod0Group.add(beam);
    headlightBeams.push(beam);
  };

  const addTaillight = (px: number, py: number, pz: number) => {
    const tlMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      roughness: 0.25,
      metalness: 0.2,
      emissive: 0xff1e1e,
      emissiveIntensity: 0,
    });
    taillightMats.push(tlMat);
    bx(0.32, 0.14, 0.08, px, py, pz, 0x7f1d1d, lod0Group, tlMat);
  };

  // Exterior Side Mirrors (arm + housing + reflective silver mirror face) + Interior Rearview Mirror
  const addSideMirrors = (w: number, y: number, pz: number) => {
    for (const sx of [-1, 1]) {
      bx(0.16, 0.04, 0.04, sx * (w - 0.02), y - 0.02, pz, 0x181c20, lod0Group, darkMetalMat);
      bx(0.18, 0.14, 0.1, sx * (w + 0.08), y, pz, 0x26311c, lod0Group, oliveMat);
      bx(0.14, 0.11, 0.02, sx * (w + 0.08), y, pz + 0.055, 0xdbeafe, lod0Group, mirrorGlassMat);
    }
    // Interior cabin rearview mirror
    bx(0.24, 0.07, 0.03, 0, y + 0.24, pz - 0.15, 0x111111, lod0Group, darkMetalMat);
    bx(0.2, 0.05, 0.015, 0, y + 0.24, pz - 0.13, 0xdbeafe, lod0Group, mirrorGlassMat);
  };

  // Sculpted Doors (recessed panel outline, upper window glass frame, hinges & metallic door handles)
  const addDoors = (halfW: number, zPositions: number[], doorH = 0.64, centerY = 1.02) => {
    for (const pz of zPositions) {
      for (const sx of [-1, 1]) {
        // Vertical front & rear door seam strips
        bx(0.03, doorH, 0.03, sx * halfW, centerY, pz - 0.44, 0x111512, lod0Group, darkMetalMat);
        bx(0.03, doorH, 0.03, sx * halfW, centerY, pz + 0.44, 0x111512, lod0Group, darkMetalMat);
        // Bottom door threshold seam + side armor step
        bx(0.03, 0.03, 0.88, sx * halfW, centerY - doorH * 0.48, pz, 0x111512, lod0Group, darkMetalMat);
        // Metallic door handle
        bx(0.05, 0.05, 0.18, sx * (halfW + 0.02), centerY + 0.14, pz + 0.24, 0xcbd5e1, lod0Group, chromeMat);
        // Door window glass pane
        bx(0.03, 0.38, 0.72, sx * (halfW - 0.08), centerY + 0.5, pz, 0x6ea2c4, lod0Group, glassMat);
      }
    }
  };

  // Armored Front Grille + Bumper + Brazilian Army Star Emblem
  const addGrille = (pz: number, w: number) => {
    bx(w, 0.3, 0.08, 0, 0.82, pz, 0x161a1d, lod0Group, darkMetalMat);
    for (const gx of [-0.36, -0.18, 0, 0.18, 0.36]) {
      bx(0.04, 0.26, 0.1, gx * w * 0.8, 0.82, pz - 0.01, 0x3b444b, lod0Group, darkMetalMat);
    }
    // Tactical EB yellow badge on hood/grille
    bx(0.22, 0.08, 0.03, 0, 1.08, pz + 0.16, 0xeab308, lod0Group, ebGoldMat);
  };

  let rt: THREE.Group | null = null;
  let tr: THREE.Group | null = null;
  let lod1Rotor: THREE.Group | null = null;
  let mxs = car === 1 ? 28 : 36;
  let rr = car === 1 ? 2 : 1.1;

  if (car === 1) {
    const t = ty ?? Math.floor(Math.random() * 5);
    const bodyMat = t === 0 || t === 3 ? camoMat : oliveMat;

    if (t === 0) {
      // Viatura Leve 4x4 Tática (estilo Marruá / Jeep Blindado Exército Brasileiro)
      bp(1.86, 0.74, 3.85, 0, 0.9, 0, bodyMat);
      bp(1.66, 0.08, 2.0, 0, 1.96, 0.32, bodyMat);
      // Roll-cage & framed cabin glass
      bx(1.58, 0.64, 1.9, 0, 1.6, 0.32, 0x6ea2c4, lod0Group, glassMat);
      for (const sx of [-0.82, 0.82]) {
        bx(0.09, 0.72, 0.09, sx, 1.6, -0.62, 0x181c20, lod0Group, darkMetalMat);
        bx(0.09, 0.72, 0.09, sx, 1.6, 1.28, 0x181c20, lod0Group, darkMetalMat);
      }
      // Armored bull-bar & winch
      bx(1.98, 0.24, 0.28, 0, 0.62, -2.02, 0x181c20, lod0Group, darkMetalMat);
      bx(1.98, 0.24, 0.28, 0, 0.62, 2.02, 0x181c20, lod0Group, darkMetalMat);
      bx(0.5, 0.2, 0.12, 0, 0.68, -2.14, 0x94a3b8, lod0Group, chromeMat);
      // Spare tire mounted on rear door
      const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 12), stdMat(0x14171a, 0.9));
      spare.rotation.x = Math.PI / 2;
      spare.position.set(0, 1.12, 2.04);
      lod0Group.add(spare);

      addHeadlight(-0.65, 1.0, -1.94, 0.14);
      addHeadlight(0.65, 1.0, -1.94, 0.14);
      addTaillight(-0.68, 1.02, 1.94);
      addTaillight(0.68, 1.02, 1.94);
      addGrille(-1.95, 1.05);
      addSideMirrors(0.98, 1.48, -0.58);
      addDoors(0.94, [-0.15, 0.78], 0.62, 1.02);
      add4Wheels(1.32, 1.32, 0.46);
    } else if (t === 1) {
      // SUV Blindado Tático EB
      bp(1.88, 0.76, 4.0, 0, 0.92, 0, bodyMat);
      bx(1.66, 0.66, 2.15, 0, 1.62, 0.4, 0x6ea2c4, lod0Group, glassMat);
      bp(1.68, 0.09, 2.2, 0, 1.98, 0.4, bodyMat);
      const ws = bx(1.56, 0.62, 0.08, 0, 1.66, -0.68, 0x6ea2c4, lod0Group, glassMat);
      ws.rotation.x = -0.42;
      // Roof tactical rack & side yellow EB stripe
      bx(1.35, 0.07, 1.6, 0, 2.06, 0.45, 0x181c20, lod0Group, darkMetalMat);
      for (const sx of [-0.95, 0.95]) {
        bx(0.03, 0.08, 3.6, sx, 1.04, 0, 0xeab308, lod0Group, ebGoldMat);
      }
      bp(1.94, 0.24, 0.3, 0, 0.6, -2.06, darkMetalMat);
      bp(1.94, 0.24, 0.3, 0, 0.6, 2.06, darkMetalMat);
      addHeadlight(-0.68, 1.0, -2.02, 0.14);
      addHeadlight(0.68, 1.0, -2.02, 0.14);
      addTaillight(-0.68, 1.02, 2.02);
      addTaillight(0.68, 1.02, 2.02);
      addGrille(-2.03, 1.12);
      addSideMirrors(1.0, 1.5, -0.45);
      addDoors(0.95, [-0.2, 0.8], 0.64, 1.02);
      add4Wheels(1.34, 1.34, 0.46);
    } else if (t === 2) {
      // Viatura de Transporte / Ambulância Militar EB
      bp(1.94, 0.96, 4.3, 0, 0.95, 0, camoMat);
      bp(1.92, 0.92, 4.2, 0, 1.88, 0.05, oliveMat);
      bx(1.88, 0.52, 1.5, 0, 1.98, -1.25, 0x6ea2c4, lod0Group, glassMat);
      for (const sx of [-0.97, 0.97]) {
        bx(0.04, 0.14, 3.8, sx, 1.25, 0, 0xeab308, lod0Group, ebGoldMat);
        // Side cargo louvers
        bx(0.04, 0.38, 1.1, sx, 1.85, 0.9, 0x262e1e, lod0Group, darkMetalMat);
      }
      addHeadlight(-0.68, 1.05, -2.16, 0.15);
      addHeadlight(0.68, 1.05, -2.16, 0.15);
      addTaillight(-0.72, 1.05, 2.16);
      addTaillight(0.72, 1.05, 2.16);
      addGrille(-2.17, 1.18);
      addSideMirrors(1.04, 1.62, -1.45);
      addDoors(0.98, [-1.05], 0.72, 1.04);
      add4Wheels(1.42, 1.42, 0.48);
      rr = 2.2;
    } else if (t === 3) {
      // Picape Tática Militar 4x4 (Hilux/Ranger EB com santo-antônio)
      bp(2.0, 0.82, 4.85, 0, 0.92, 0, bodyMat);
      bx(1.88, 0.76, 1.95, 0, 1.7, -0.68, 0x6ea2c4, lod0Group, glassMat);
      bp(1.9, 0.09, 2.0, 0, 2.12, -0.68, bodyMat);
      bp(0.12, 0.52, 2.2, -0.94, 1.46, 1.4, bodyMat);
      bp(0.12, 0.52, 2.2, 0.94, 1.46, 1.4, bodyMat);
      bp(2.0, 0.52, 0.12, 0, 1.46, 2.44, bodyMat);
      bx(1.76, 0.1, 2.2, 0, 1.22, 1.4, 0x222629, lod0Group, darkMetalMat);
      // Tubular steel roll bar ("santo-antônio") on bed
      bx(1.88, 0.08, 0.08, 0, 2.02, 0.48, 0x181c20, lod0Group, darkMetalMat);
      bx(0.08, 0.65, 0.08, -0.88, 1.7, 0.48, 0x181c20, lod0Group, darkMetalMat);
      bx(0.08, 0.65, 0.08, 0.88, 1.7, 0.48, 0x181c20, lod0Group, darkMetalMat);
      addHeadlight(-0.72, 1.0, -2.44, 0.14);
      addHeadlight(0.72, 1.0, -2.44, 0.14);
      addTaillight(-0.74, 1.02, 2.45);
      addTaillight(0.74, 1.02, 2.45);
      addGrille(-2.45, 1.22);
      addSideMirrors(1.06, 1.56, -1.18);
      addDoors(1.01, [-1.05, -0.15], 0.64, 1.02);
      add4Wheels(1.56, 1.56, 0.48);
      rr = 2.2;
    } else {
      // Viatura de Comando / Patrulha Militar EB
      bp(1.84, 0.78, 4.35, 0, 0.9, 0, oliveMat);
      bx(1.58, 0.64, 2.15, 0, 1.6, 0.25, 0x6ea2c4, lod0Group, glassMat);
      bp(1.6, 0.08, 2.2, 0, 1.95, 0.25, oliveMat);
      const ws = bx(1.48, 0.6, 0.08, 0, 1.65, -0.8, 0x6ea2c4, lod0Group, glassMat);
      ws.rotation.x = -0.48;
      // Tactical beacon bar & radio antenna on roof
      bx(1.15, 0.12, 0.28, 0, 2.04, 0.25, 0x15803d, lod0Group, stdMat(0x166534, 0.3, 0.4));
      bx(0.55, 0.12, 0.28, 0.3, 2.05, 0.25, 0xeab308, lod0Group, ebGoldMat);
      bx(0.03, 0.85, 0.03, -0.7, 2.38, 1.85, 0x111111, lod0Group, darkMetalMat);

      addHeadlight(-0.66, 0.98, -2.19, 0.14);
      addHeadlight(0.66, 0.98, -2.19, 0.14);
      addTaillight(-0.66, 1.0, 2.19);
      addTaillight(0.66, 1.0, 2.19);
      addGrille(-2.2, 1.1);
      addSideMirrors(0.98, 1.48, -0.5);
      addDoors(0.93, [-0.25, 0.72], 0.62, 1.0);
      add4Wheels(1.4, 1.4, 0.46);
    }

    // Military license plates ("EB-024") front & back
    bx(0.52, 0.15, 0.05, 0, 0.68, -2.18, 0x111111, lod0Group, darkMetalMat);
    bx(0.52, 0.15, 0.05, 0, 0.68, 2.18, 0x111111, lod0Group, darkMetalMat);

    // LOD1 Low-Poly Car Proxy (~90% polygon reduction, 1 merged draw call, no shadow cast)
    const vParts: [THREE.BufferGeometry, number][] = [
      [new THREE.BoxGeometry(1.9, 0.78, 4.1).translate(0, 0.92, 0), 0x3d4d2b],
      [new THREE.BoxGeometry(1.66, 0.68, 2.1).translate(0, 1.62, 0.1), 0x6ea2c4],
      [new THREE.BoxGeometry(1.7, 0.1, 2.14).translate(0, 1.98, 0.1), 0x364525],
    ];
    for (const [wx, wz] of [[-1.02, -1.35], [1.02, -1.35], [-1.02, 1.35], [1.02, 1.35]]) {
      const wg = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 6);
      wg.rotateZ(Math.PI / 2);
      wg.translate(wx, 0.46, wz);
      vParts.push([wg, 0x16191d]);
    }
    const vLod1 = new THREE.Mesh(mergeColorPartsRaw(vParts), getLodProxyMat());
    vLod1.castShadow = false;
    vLod1.receiveShadow = true;
    lod1Group.add(vLod1);
  } else if (car === 0) {
    // Moto Tática de Reconhecimento do Exército Brasileiro (Rodas, Espelhos, Portas/Maletas Laterais & Farol Noturno)
    const wheelR = 0.47;
    // Engine block + chassis frame + skid plate
    bx(0.38, 0.44, 0.64, 0, 0.62, 0, 0x3b4248, lod0Group, darkMetalMat);
    // Sculpted Army Olive Fuel Tank + yellow EB tactical stripe
    bp(0.46, 0.32, 0.8, 0, 1.08, -0.22, oliveMat);
    bx(0.48, 0.06, 0.56, 0, 1.12, -0.22, 0xeab308, lod0Group, ebGoldMat);
    // Padded tactical seat
    bx(0.34, 0.13, 0.82, 0, 1.0, 0.54, 0x141619, lod0Group, stdMat(0x141619, 0.85));

    // Armored side saddlebag pannier doors ("portas/compartimentos laterais" com dobradiça e trava)
    for (const sx of [-1, 1]) {
      bx(0.18, 0.34, 0.58, sx * 0.28, 0.78, 0.65, 0x3d4d2b, lod0Group, camoMat);
      // Door seam border + latch handle
      bx(0.03, 0.3, 0.52, sx * 0.38, 0.78, 0.65, 0x181c20, lod0Group, darkMetalMat);
      bx(0.04, 0.06, 0.14, sx * 0.39, 0.88, 0.65, 0xcbd5e1, lod0Group, chromeMat);
    }

    // Twin front fork shock absorbers + handlebars + handguards
    for (const sx of [-0.14, 0.14]) {
      const fork = bx(0.07, 0.96, 0.07, sx, 0.94, -0.82, 0xcbd5e1, lod0Group, chromeMat);
      fork.rotation.x = 0.32;
    }
    bx(0.92, 0.055, 0.055, 0, 1.48, -0.92, 0x1c2126, lod0Group, darkMetalMat);
    // Front & rear olive fenders ("para-lamas")
    bp(0.28, 0.06, 0.62, 0, 0.96, -0.95, oliveMat);
    bp(0.28, 0.06, 0.58, 0, 0.92, 0.95, oliveMat);
    // Side exhaust pipe + silencer
    bx(0.1, 0.12, 0.92, 0.24, 0.52, 0.6, 0x94a3b8, lod0Group, chromeMat);

    // Side-view Mirrors (stalk + olive housing + reflective silver glass)
    for (const sx of [-1, 1]) {
      bx(0.04, 0.16, 0.04, sx * 0.42, 1.56, -0.92, 0x181c20, lod0Group, darkMetalMat);
      bx(0.15, 0.11, 0.06, sx * 0.46, 1.65, -0.92, 0x2b3620, lod0Group, oliveMat);
      bx(0.12, 0.085, 0.02, sx * 0.46, 1.65, -0.885, 0xdbeafe, lod0Group, mirrorGlassMat);
    }

    // Night-activated Front Headlight + Beam & Rear Taillight
    addHeadlight(0, 1.24, -1.08, 0.15, 13);
    addTaillight(0, 1.02, 1.02);

    // Spinning Front & Rear Military Tires
    addWheel(0, -0.95, wheelR, false);
    addWheel(0, 0.95, wheelR, false);

    // LOD1 Low-Poly Motorcycle Proxy (~92% polygon reduction)
    const mParts: [THREE.BufferGeometry, number][] = [
      [new THREE.BoxGeometry(0.42, 0.52, 1.65).translate(0, 0.88, 0.1), 0x3d4d2b],
      [new THREE.BoxGeometry(0.86, 0.08, 0.08).translate(0, 1.46, -0.88), 0x1c2126],
    ];
    for (const wz of [-0.95, 0.95]) {
      const wg = new THREE.CylinderGeometry(wheelR, wheelR, 0.22, 6);
      wg.rotateZ(Math.PI / 2);
      wg.translate(0, wheelR, wz);
      mParts.push([wg, 0x14171a]);
    }
    const mLod1 = new THREE.Mesh(mergeColorPartsRaw(mParts), getLodProxyMat());
    mLod1.castShadow = false;
    lod1Group.add(mLod1);
  } else {
    // Helicóptero Realista do Exército Brasileiro (AvEx Camo, Portas Laterais, Cabine Vidro, Rotores e Farol Noturno)
    // Main armored fuselage & nose with Brazilian Army Camo Texture
    sp(1.0, 0, 2.08, 0.35, 1.18, 0.96, 2.85, camoMat);
    sp(1.0, 0, 1.92, -2.55, 0.92, 0.72, 1.28, camoMat);

    // Nose FLIR optical turret + tactical night searchlight
    sp(0.32, 0, 1.38, -3.15, 1, 1, 1, darkMetalMat);
    addHeadlight(0, 1.48, -3.48, 0.18, 22);

    // Framed Armored Glass Cockpit Canopy + Visible Interior Console
    bx(1.25, 0.35, 0.8, 0, 1.95, -2.05, 0x111518, lod0Group, darkMetalMat);
    const cn = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), glassMat);
    cn.scale.set(0.88, 0.68, 1.54);
    cn.position.set(0, 2.44, -1.98);
    lod0Group.add(cn);
    // Cockpit side framing pillars + side mirrors/pitot tubes
    bx(0.08, 0.65, 1.6, 0, 2.68, -2.02, 0x1c2218, lod0Group, oliveMat);
    addSideMirrors(1.06, 2.12, -2.35);

    // Sliding Side Cargo Doors ("Portas Laterais") with recessed window & steel rails + EB gold insignia
    for (const sx of [-1, 1]) {
      bx(0.12, 1.1, 1.85, sx * 1.14, 1.98, 0.2, 0x3d4d2b, lod0Group, oliveMat);
      bx(0.04, 0.44, 0.95, sx * 1.21, 2.15, 0.15, 0x6ea2c4, lod0Group, glassMat);
      bx(0.05, 0.05, 1.9, sx * 1.21, 2.52, 0.25, 0x181c20, lod0Group, darkMetalMat);
      bx(0.05, 0.06, 0.24, sx * 1.22, 1.92, -0.45, 0xcbd5e1, lod0Group, chromeMat);
      // Brazilian Army Star / Yellow Tactical Stripe on Fuselage
      bx(0.04, 0.16, 1.2, sx * 1.2, 1.62, 0.25, 0xeab308, lod0Group, ebGoldMat);
    }

    // Tapered Tail Boom + Vertical Fin + Stabilizers + EB Tail Stripe
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.52, 5.6, 10), camoMat);
    tb.rotation.x = Math.PI / 2;
    tb.position.set(0, 2.2, 5.2);
    tb.castShadow = true;
    lod0Group.add(tb);
    bx(0.13, 1.7, 1.15, 0, 2.95, 7.72, 0x3d4d2b, lod0Group, camoMat);
    bx(0.15, 0.28, 1.05, 0, 3.25, 7.72, 0xeab308, lod0Group, ebGoldMat);
    bx(1.9, 0.12, 0.65, 0, 2.2, 7.2, 0x3d4d2b, lod0Group, oliveMat);

    // 4-Blade Tail Rotor (tr)
    tr = new THREE.Group();
    tr.position.set(0.22, 3.0, 7.82);
    bx(0.05, 1.5, 0.16, 0, 0, 0, 0x181c20, tr, darkMetalMat);
    bx(0.05, 0.16, 1.5, 0, 0, 0, 0x181c20, tr, darkMetalMat);
    lod0Group.add(tr);

    // Main Rotor Mast + 4-Blade Articulated Rotor (rt) with yellow tip markings
    bx(0.32, 0.9, 0.32, 0, 3.5, 0.2, 0x1c2126, lod0Group, darkMetalMat);
    rt = new THREE.Group();
    rt.position.set(0, 4.02, 0.2);
    bx(10.8, 0.07, 0.36, 0, 0, 0, 0x181c20, rt, darkMetalMat);
    bx(0.36, 0.07, 10.8, 0, 0, 0, 0x181c20, rt, darkMetalMat);
    for (const [tx, tz] of [
      [-5.1, 0],
      [5.1, 0],
      [0, -5.1],
      [0, 5.1],
    ]) {
      bx(tx ? 0.55 : 0.38, 0.08, tz ? 0.55 : 0.38, tx, 0, tz, 0xeab308, rt, ebGoldMat);
    }
    bx(0.55, 0.32, 0.55, 0, 0.06, 0, 0x111111, rt, darkMetalMat);
    lod0Group.add(rt);

    // Twin Turboshaft Engine Nacelles, Stub Wings, 7-Tube Rocket Pods & Heavy Tubular Landing Skids
    for (const sx of [-1, 1]) {
      bx(1.85, 0.14, 1.05, sx * 1.9, 1.62, 0.4, 0x3d4d2b, lod0Group, oliveMat);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 1.75, 10), darkMetalMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(sx * 2.6, 1.45, 0.2);
      pod.castShadow = true;
      lod0Group.add(pod);
      for (const a of [-0.1, 0.1]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 8), chromeMat);
        cone.rotation.x = -Math.PI / 2;
        cone.position.set(sx * 2.6 + a, 1.45, -0.82);
        lod0Group.add(cone);
      }
      // Landing skids + boarding steps
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 5.2, 10), darkMetalMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx * 1.22, 0.12, 0);
      skid.castShadow = true;
      lod0Group.add(skid);
      bx(0.08, 1.35, 0.08, sx * 1.22, 0.85, -1.2, 0x1c2126, lod0Group, darkMetalMat);
      bx(0.08, 1.35, 0.08, sx * 1.22, 0.85, 1.2, 0x1c2126, lod0Group, darkMetalMat);
      bx(0.48, 0.48, 1.1, sx * 0.72, 3.12, 1.4, 0x262e1e, lod0Group, oliveMat);
      // Wingtip navigation strobes
      bx(0.14, 0.14, 0.14, sx * 2.85, 1.68, 0.4, sx < 0 ? 0xef4444 : 0x22c55e, lod0Group, new THREE.MeshBasicMaterial({ color: sx < 0 ? 0xef4444 : 0x22c55e }));
    }
    bx(0.15, 0.15, 1.4, 0, 1.2, -3.6, 0x1c2126, lod0Group, darkMetalMat);
    addTaillight(0, 3.7, 8.2);
    rr = 3.2;
    mxs = 50;

    // LOD1 Low-Poly Helicopter Proxy (~94% polygon reduction)
    const hParts: [THREE.BufferGeometry, number][] = [
      [new THREE.BoxGeometry(2.2, 1.65, 5.2).translate(0, 2.0, -0.4), 0x42532e],
      [new THREE.BoxGeometry(1.6, 0.9, 2.2).translate(0, 2.25, -2.2), 0x6ea2c4],
      [new THREE.BoxGeometry(0.45, 0.55, 5.4).translate(0, 2.2, 4.9), 0x3d4d2b],
      [new THREE.BoxGeometry(0.16, 1.6, 1.1).translate(0, 2.95, 7.6), 0x3d4d2b],
      [new THREE.BoxGeometry(3.8, 0.18, 1.0).translate(0, 1.62, 0.4), 0x3d4d2b],
    ];
    const hLod1 = new THREE.Mesh(mergeColorPartsRaw(hParts), getLodProxyMat());
    hLod1.castShadow = false;
    lod1Group.add(hLod1);
    lod1Rotor = new THREE.Group();
    lod1Rotor.position.set(0, 4.02, 0.2);
    const rParts: [THREE.BufferGeometry, number][] = [
      [new THREE.BoxGeometry(10.8, 0.08, 0.36), 0x181c20],
      [new THREE.BoxGeometry(0.36, 0.08, 10.8), 0x181c20],
    ];
    lod1Rotor.add(new THREE.Mesh(mergeColorPartsRaw(rParts), getLodProxyMat()));
    lod1Group.add(lod1Rotor);
  }

  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  return {
    g,
    lod0Group,
    lod1Group,
    lod1Rotor,
    lodLevel: 0,
    x,
    z,
    y: 0,
    yaw,
    sp: 0,
    car,
    m: mxs,
    r: rr,
    rt,
    tr,
    wheels,
    headlightMats,
    taillightMats,
    headlightBeams,
    lightsOn: false,
    fuel: 100,
    maxFuel: 100,
    hp: car === 2 ? 320 : car === 1 ? 260 : 180,
    maxHp: car === 2 ? 320 : car === 1 ? 260 : 180,
    pitchTilt: 0,
    rollTilt: 0,
    prevSp: 0,
    trackTimer: 0,
    smokeTimer: 0,
  };
}

export interface ViewModelGroup extends THREE.Group {
  gun: GunGroup;
  _w: number;
}

export function buildViewModel(): ViewModelGroup {
  const vg = new THREE.Group() as ViewModelGroup;
  const gun = buildWeapon();
  gun.position.set(0, 0, 0);
  vg.add(gun);
  vg.gun = gun;

  const L: PartEntry[] = [];
  // Right sculpted tactical sleeve ('cloth'), watch bezel ('armor'), fingerless leather glove + exposed gripping fingers ('skin')
  addLimb(L, [0.16, -0.45, 0.55], [0.04, -0.2, 0.18], 0.054, 0.043, 0x2b3624, 'cloth');
  addPart(L, new THREE.CylinderGeometry(0.046, 0.048, 0.045, 12), 0.04, -0.19, 0.17, 0x1b2118, undefined, undefined, undefined, 'cloth');
  addPart(L, new THREE.SphereGeometry(0.046, 12, 10), 0.028, -0.145, 0.115, 0x1a1e24, 0.92, 0.85, 1.12, 'leather');
  addPart(L, new THREE.BoxGeometry(0.066, 0.024, 0.054), 0.026, -0.122, 0.095, 0x2a313b, undefined, undefined, undefined, 'armor');
  // Exposed right-hand fingers wrapping grip
  for (let fi = 0; fi < 3; fi++) {
    addPart(L, new THREE.CapsuleGeometry(0.0085, 0.028, 4, 6), 0.024, -0.138 - fi * 0.017, 0.078 + fi * 0.006, 0xc79574, 1, 1, 1, 'skin');
  }
  // Left sculpted tactical sleeve, wrist watch ('armor'), leather tactical glove & gripping fingers ('skin')
  addLimb(L, [-0.21, -0.42, 0.4], [0, -0.075, -0.24], 0.054, 0.042, 0x2b3624, 'cloth');
  addPart(L, new THREE.CylinderGeometry(0.045, 0.047, 0.042, 12), -0.02, -0.09, -0.2, 0x181c22, undefined, undefined, undefined, 'leather');
  addPart(L, new THREE.CylinderGeometry(0.018, 0.018, 0.01, 12), -0.046, -0.072, -0.205, 0x64748b, 1, 1, 1, 'armor');
  addPart(L, new THREE.SphereGeometry(0.048, 12, 10), 0, -0.05, -0.295, 0x191d23, 1.04, 0.86, 1.12, 'leather');
  addPart(L, new THREE.BoxGeometry(0.066, 0.022, 0.06), -0.015, -0.042, -0.31, 0x2c343e, undefined, undefined, undefined, 'armor');
  addPart(L, new THREE.CapsuleGeometry(0.009, 0.036, 4, 6), -0.034, -0.024, -0.32, 0xc79574, 1, 1, 1, 'skin');
  vg.add(mergeBucketedParts(L, false));

  vg.scale.set(1.26, 1.26, 1.26);
  vg.position.set(0.21, -0.21, -0.54);
  vg.rotation.y = 0.06;
  vg.visible = false;
  vg._w = -1;
  return vg;
}

export interface PlaneMeshGroup extends THREE.Group {
  props: THREE.Group[];
}

// Heavy Stealth Bat-Jet (~25m wingspan, ~24m length) — larger, imposing Batman aircraft with low draw-call footprint
export function buildPlane(): PlaneMeshGroup {
  const g = new THREE.Group() as PlaneMeshGroup;
  const jet = new THREE.Group();

  const matteBlack = new THREE.MeshStandardMaterial({ color: 0x10131a, roughness: 0.36, metalness: 0.74 });
  const carbonTrim = new THREE.MeshStandardMaterial({ color: 0x1e2533, roughness: 0.28, metalness: 0.86 });
  const goldTrim = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.26,
    metalness: 0.9,
    emissive: 0x451a03,
    emissiveIntensity: 0.28,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.92,
    emissive: 0x0284c7,
    emissiveIntensity: 0.34,
  });
  const afterburnerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 });
  const coreBurnMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const navRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const navGreenMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

  // Central stealth fuselage & angular nose cone
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.05, 8.2, 8), matteBlack);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.42, 0.76, 1);
  jet.add(hull);

  // Armored dorsal spine & underbelly drop bay
  const spine = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 5.4), carbonTrim);
  spine.position.set(0, 0.44, 0.35);
  jet.add(spine);

  const bellyBay = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.36, 4.2), carbonTrim);
  bellyBay.position.set(0, -0.56, 0.55);
  jet.add(bellyBay);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.72, 3.4, 6), matteBlack);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.set(1.28, 1, 0.66);
  nose.position.set(0, -0.04, -5.65);
  jet.add(nose);

  // Dorsal gold tactical Bat-crest stripe & emblem wings
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 3.8), goldTrim);
  crest.position.set(0, 0.68, 0.35);
  jet.add(crest);

  const batEmblem = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.07, 0.72), goldTrim);
  batEmblem.position.set(0, 0.68, 0.15);
  jet.add(batEmblem);

  // Smoked armored cockpit canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 8), canopyMat);
  canopy.scale.set(0.92, 0.58, 2.35);
  canopy.position.set(0, 0.62, -1.85);
  jet.add(canopy);

  // Sculpted scalloped Bat-Wing silhouette (wider & bolder)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -2.8);
  wingShape.lineTo(1.55, -2.0);
  wingShape.lineTo(6.45, 1.45);
  wingShape.lineTo(5.75, 3.15);
  wingShape.quadraticCurveTo(4.25, 2.05, 3.25, 2.95);
  wingShape.quadraticCurveTo(2.05, 1.9, 1.25, 2.7);
  wingShape.lineTo(0, 2.45);
  wingShape.lineTo(-1.25, 2.7);
  wingShape.quadraticCurveTo(-2.05, 1.9, -3.25, 2.95);
  wingShape.quadraticCurveTo(-4.25, 2.05, -5.75, 3.15);
  wingShape.lineTo(-6.45, 1.45);
  wingShape.lineTo(-1.55, -2.0);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.09,
    bevelSegments: 1,
  });
  wingGeo.rotateX(Math.PI / 2);
  const wings = new THREE.Mesh(wingGeo, matteBlack);
  wings.position.set(0, 0.08, 0.55);
  jet.add(wings);

  // Forward Bat-Canards, Armored Air Intakes & Wingtip Navigation Beacons
  const canardGeo = new THREE.BoxGeometry(1.35, 0.08, 0.72);
  const intakeGeo = new THREE.BoxGeometry(0.76, 0.58, 2.35);
  const stripeGeo = new THREE.BoxGeometry(3.4, 0.06, 0.24);
  const navGeo = new THREE.SphereGeometry(0.14, 6, 5);
  for (const sx of [-1, 1]) {
    const canard = new THREE.Mesh(canardGeo, carbonTrim);
    canard.position.set(sx * 1.25, 0.06, -2.95);
    canard.rotation.y = sx * -0.45;
    jet.add(canard);

    const intake = new THREE.Mesh(intakeGeo, carbonTrim);
    intake.position.set(sx * 1.38, -0.02, -0.35);
    jet.add(intake);

    const wingStripe = new THREE.Mesh(stripeGeo, goldTrim);
    wingStripe.position.set(sx * 3.55, 0.16, 0.95);
    wingStripe.rotation.y = sx * 0.42;
    jet.add(wingStripe);

    const nav = new THREE.Mesh(navGeo, sx < 0 ? navRedMat : navGreenMat);
    nav.position.set(sx * 6.32, 0.05, 2.2);
    jet.add(nav);
  }

  // Twin canted Bat-Ear vertical tail stabilizers
  const finGeo = new THREE.BoxGeometry(0.14, 2.15, 1.65);
  const finTrimGeo = new THREE.BoxGeometry(0.16, 0.18, 1.3);
  for (const sx of [-1, 1]) {
    const fin = new THREE.Mesh(finGeo, carbonTrim);
    fin.position.set(sx * 1.55, 1.05, 2.85);
    fin.rotation.z = sx * -0.34;
    fin.rotation.x = 0.24;
    jet.add(fin);

    const finTrim = new THREE.Mesh(finTrimGeo, goldTrim);
    finTrim.position.set(sx * 1.85, 1.85, 3.12);
    finTrim.rotation.z = sx * -0.34;
    finTrim.rotation.x = 0.24;
    jet.add(finTrim);
  }

  // Twin heavy rear jet nacelles with spinning turbine cores & glowing afterburners
  g.props = [];
  const nozzleGeo = new THREE.CylinderGeometry(0.48, 0.38, 2.05, 10);
  nozzleGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.38, 2.25, 8);
  flameGeo.rotateX(Math.PI / 2);
  const innerFlameGeo = new THREE.ConeGeometry(0.22, 1.3, 6);
  innerFlameGeo.rotateX(Math.PI / 2);
  const bladeGeo = new THREE.BoxGeometry(0.68, 0.09, 0.06);

  for (const sx of [-1, 1]) {
    const pod = new THREE.Mesh(nozzleGeo, carbonTrim);
    pod.position.set(sx * 1.05, 0.02, 3.25);
    jet.add(pod);

    const flame = new THREE.Mesh(flameGeo, afterburnerMat);
    flame.position.set(sx * 1.05, 0.02, 5.15);
    jet.add(flame);

    const innerFlame = new THREE.Mesh(innerFlameGeo, coreBurnMat);
    innerFlame.position.set(sx * 1.05, 0.02, 4.72);
    jet.add(innerFlame);

    const turbine = new THREE.Group();
    turbine.position.set(sx * 1.05, 0.02, 4.22);
    const b1 = new THREE.Mesh(bladeGeo, goldTrim);
    const b2 = new THREE.Mesh(bladeGeo, goldTrim);
    b2.rotation.z = Math.PI / 2;
    turbine.add(b1, b2);
    jet.add(turbine);
    g.props.push(turbine);
  }

  // Scale up the Bat-Jet dramatically (~2.15x) for an unmistakable heroic Batman aircraft silhouette
  jet.scale.setScalar(2.15);
  jet.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });
  g.add(jet);

  return g;
}

export interface DropMeshGroup extends THREE.Group {
  pc: THREE.Mesh;
  cords: THREE.Mesh[];
  lid: THREE.Group;
  beacon: THREE.Mesh;
}

const _tacticalDropTexCache: Record<number, THREE.CanvasTexture> = {};
function getTacticalDropTexture(themeIdx = 0): THREE.CanvasTexture {
  const safeIdx = ((themeIdx % TACTICAL_LOOT_THEMES.length) + TACTICAL_LOOT_THEMES.length) % TACTICAL_LOOT_THEMES.length;
  if (_tacticalDropTexCache[safeIdx]) return _tacticalDropTexCache[safeIdx];
  const theme = TACTICAL_LOOT_THEMES[safeIdx];
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, theme.cssPrimary);
  grad.addColorStop(0.55, '#111827');
  grad.addColorStop(1, theme.cssPrimary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = theme.cssAccent;
  ctx.lineWidth = 22;
  ctx.strokeRect(14, 14, 484, 484);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 440, 440);

  const cx = 256;
  const cy = 248;
  const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, 125);
  glow.addColorStop(0, theme.cssAccent);
  glow.addColorStop(0.45, 'rgba(56, 189, 248, 0.38)');
  glow.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 125, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 74, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = theme.cssAccent;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 94, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const icons = ['★', '⚡', '◆', '❖', '▲'];
  ctx.fillText(icons[safeIdx] ?? '★', cx, cy + 2);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(`TÁTICO // ${theme.label}`, 256, 82);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('DROP TÁTICO · PRO', 256, 434);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _tacticalDropTexCache[safeIdx] = tex;
  return tex;
}

export function buildSupplyDrop(themeIdx = 0): DropMeshGroup {
  const safeIdx = ((themeIdx % TACTICAL_LOOT_THEMES.length) + TACTICAL_LOOT_THEMES.length) % TACTICAL_LOOT_THEMES.length;
  const theme = TACTICAL_LOOT_THEMES[safeIdx];
  const g = new THREE.Group() as DropMeshGroup;
  const bx = (w: number, h: number, d: number, px: number, py: number, pz: number, c: number, mat?: THREE.Material, parent: THREE.Object3D = g) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || stdMat(c, 0.55, 0.35));
    m.position.set(px, py, pz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const dropTex = getTacticalDropTexture(safeIdx);
  const dropPanelMat = new THREE.MeshStandardMaterial({
    map: dropTex,
    roughness: 0.34,
    metalness: 0.62,
  });
  const frameMat = stdMat(0x14171d, 0.42, 0.72);
  const goldMat = stdMat(theme.secondaryHex, 0.28, 0.86);
  const innerMat = stdMat(0x0c0f15, 0.75, 0.3);

  bx(2.65, 0.22, 2.65, 0, 0.11, 0, 0x14171d, frameMat);
  bx(2.36, 1.56, 2.36, 0, 0.96, 0, 0x0c0f15, innerMat);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      bx(0.28, 1.78, 0.28, sx * 1.18, 0.98, sz * 1.18, 0x14171d, frameMat);
      bx(0.32, 0.26, 0.32, sx * 1.18, 1.72, sz * 1.18, theme.secondaryHex, goldMat);
      bx(0.32, 0.22, 0.32, sx * 1.18, 0.26, sz * 1.18, theme.secondaryHex, goldMat);
    }
  }

  const panelGeo = new THREE.PlaneGeometry(1.96, 1.48);
  const sideConfigs: [number, number, number, number][] = [
    [0, 0.98, 1.24, 0],
    [0, 0.98, -1.24, Math.PI],
    [1.24, 0.98, 0, Math.PI / 2],
    [-1.24, 0.98, 0, -Math.PI / 2],
  ];
  for (const [px, py, pz, ry] of sideConfigs) {
    const panel = new THREE.Mesh(panelGeo, dropPanelMat);
    panel.position.set(px, py, pz);
    panel.rotation.y = ry;
    g.add(panel);
  }

  const lid = new THREE.Group();
  lid.position.set(0, 1.78, -1.22);
  bx(2.58, 0.22, 2.58, 0, 0.11, 1.22, 0x14171d, frameMat, lid);
  const topArt = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), dropPanelMat);
  topArt.rotation.x = -Math.PI / 2;
  topArt.position.set(0, 0.23, 1.22);
  lid.add(topArt);
  bx(0.95, 0.1, 0.14, 0, 0.24, 2.42, theme.secondaryHex, goldMat, lid);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 0.16, 12),
    new THREE.MeshBasicMaterial({ color: theme.glowHex }),
  );
  beacon.position.set(0, 0.29, 1.22);
  lid.add(beacon);

  g.add(lid);
  g.lid = lid;
  g.beacon = beacon;

  g.pc = new THREE.Mesh(
    new THREE.SphereGeometry(4.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: theme.primaryHex, roughness: 0.65, metalness: 0.2, side: THREE.DoubleSide }),
  );
  g.pc.position.y = 7.4;
  const canopyRim = new THREE.Mesh(new THREE.TorusGeometry(4.35, 0.1, 8, 24), goldMat);
  canopyRim.rotation.x = Math.PI / 2;
  g.pc.add(canopyRim);
  g.add(g.pc);

  g.cords = [];
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      const cord = bx(0.05, 5.8, 0.05, a * 1.9, 4.6, b * 1.9, theme.secondaryHex, goldMat);
      cord.rotation.z = a * 0.24;
      cord.rotation.x = -b * 0.24;
      g.cords.push(cord);
    }
  }
  return g;
}

// Shared geometries & materials for 3D Caliber-Matched Ammo Boxes
let _ammoCaseGeo: THREE.BoxGeometry | null = null;
let _ammoBandGeo: THREE.BoxGeometry | null = null;
let _ammoRingGeo: THREE.RingGeometry | null = null;
const _ammoCaseMats: Partial<Record<AmmoCaliber, THREE.MeshStandardMaterial>> = {};
const _ammoAccentMats: Partial<Record<AmmoCaliber, THREE.MeshBasicMaterial>> = {};

export function buildAmmoBoxMesh(caliber: AmmoCaliber): THREE.Group {
  if (!_ammoCaseGeo || !_ammoBandGeo || !_ammoRingGeo) {
    _ammoCaseGeo = new THREE.BoxGeometry(0.5, 0.28, 0.34);
    _ammoBandGeo = new THREE.BoxGeometry(0.52, 0.075, 0.36);
    _ammoRingGeo = new THREE.RingGeometry(0.42, 0.54, 14);
  }
  const caseGeo = _ammoCaseGeo;
  const bandGeo = _ammoBandGeo;
  const ringGeo = _ammoRingGeo;

  const def = AMMO_TYPES[caliber];
  let caseMat = _ammoCaseMats[caliber];
  let accentMat = _ammoAccentMats[caliber];
  if (!caseMat) {
    caseMat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.5, metalness: 0.32 });
    _ammoCaseMats[caliber] = caseMat;
  }
  if (!accentMat) {
    accentMat = new THREE.MeshBasicMaterial({ color: def.accent, side: THREE.DoubleSide });
    _ammoAccentMats[caliber] = accentMat;
  }

  const g = new THREE.Group();
  const box = new THREE.Mesh(caseGeo, caseMat);
  box.position.y = 0.26;
  g.add(box);

  const band = new THREE.Mesh(bandGeo, accentMat);
  band.position.y = 0.28;
  g.add(band);

  const ring = new THREE.Mesh(ringGeo, accentMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);

  return g;
}

export interface ReconDroneGroup extends THREE.Group {
  rotors: THREE.Mesh[];
}

export function buildReconDroneMesh(): ReconDroneGroup {
  const g = new THREE.Group() as ReconDroneGroup;
  g.rotors = [];

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.32, metalness: 0.78 });
  const armMat = new THREE.MeshStandardMaterial({ color: 0x2a3342, roughness: 0.4, metalness: 0.68 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x082f49,
    roughness: 0.1,
    metalness: 0.9,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.75,
  });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const rotorMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.65, side: THREE.DoubleSide });

  // Central stealth fuselage pod
  const pod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.52), bodyMat);
  g.add(pod);

  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.38), armMat);
  topPlate.position.y = 0.09;
  g.add(topPlate);

  // Optical gimbal dome & glowing cyan sensor lens
  const gimbal = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), lensMat);
  gimbal.position.set(0, -0.1, -0.14);
  g.add(gimbal);

  // Rear cyan status beacon
  const rearLed = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), ledMat);
  rearLed.position.set(0, 0.04, 0.27);
  g.add(rearLed);

  // 4 diagonal quad-rotor arms + motor hubs + spinning rotor blades
  const armGeo = new THREE.BoxGeometry(0.56, 0.04, 0.06);
  const motorGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.09, 8);
  const rotorGeo = new THREE.BoxGeometry(0.46, 0.012, 0.045);

  const corners: [number, number, number][] = [
    [-0.36, 0.03, -0.36],
    [0.36, 0.03, -0.36],
    [-0.36, 0.03, 0.36],
    [0.36, 0.03, 0.36],
  ];

  corners.forEach(([cx, cy, cz], idx) => {
    const arm = new THREE.Mesh(armGeo, armMat);
    arm.position.set(cx * 0.52, cy, cz * 0.52);
    arm.rotation.y = Math.atan2(cx, cz) + Math.PI / 2;
    g.add(arm);

    const motor = new THREE.Mesh(motorGeo, bodyMat);
    motor.position.set(cx, cy + 0.02, cz);
    g.add(motor);

    const blade = new THREE.Mesh(rotorGeo, rotorMat);
    blade.position.set(cx, cy + 0.075, cz);
    blade.rotation.y = idx * 0.7;
    g.add(blade);
    g.rotors.push(blade);
  });

  return g;
}

let _droneCaseGeo: THREE.BoxGeometry | null = null;
let _droneRingGeo: THREE.RingGeometry | null = null;
let _droneBeamGeo: THREE.CylinderGeometry | null = null;
let _droneCaseMat: THREE.MeshStandardMaterial | null = null;
let _droneRingMat: THREE.MeshBasicMaterial | null = null;
let _droneBeamMat: THREE.MeshBasicMaterial | null = null;

export function buildDronePickupMesh(): THREE.Group {
  if (!_droneCaseGeo || !_droneRingGeo || !_droneBeamGeo || !_droneCaseMat || !_droneRingMat || !_droneBeamMat) {
    _droneCaseGeo = new THREE.BoxGeometry(0.68, 0.22, 0.52);
    _droneRingGeo = new THREE.RingGeometry(0.6, 0.76, 18);
    _droneBeamGeo = new THREE.CylinderGeometry(0.28, 0.56, 2.6, 12, 1, true);
    _droneCaseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.55 });
    _droneRingMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide });
    _droneBeamMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }

  const g = new THREE.Group();
  const baseCase = new THREE.Mesh(_droneCaseGeo, _droneCaseMat);
  baseCase.position.y = 0.16;
  g.add(baseCase);

  const dronePreview = buildReconDroneMesh();
  dronePreview.scale.setScalar(0.82);
  dronePreview.position.y = 0.72;
  g.add(dronePreview);

  const ring = new THREE.Mesh(_droneRingGeo, _droneRingMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);

  const beam = new THREE.Mesh(_droneBeamGeo, _droneBeamMat);
  beam.position.y = 1.3;
  g.add(beam);

  return g;
}

// Shared geometries/materials for Silencer, Medkit, Frag Grenade, Smoke Grenade pickups
let _pickupRingGeo: THREE.RingGeometry | null = null;
let _silTubeGeo: THREE.CylinderGeometry | null = null;
let _silRingMat: THREE.MeshBasicMaterial | null = null;
let _silMetalMat: THREE.MeshStandardMaterial | null = null;
let _medCaseGeo: THREE.BoxGeometry | null = null;
let _medCrossAGeo: THREE.BoxGeometry | null = null;
let _medCrossBGeo: THREE.BoxGeometry | null = null;
let _medWhiteMat: THREE.MeshStandardMaterial | null = null;
let _medRedMat: THREE.MeshStandardMaterial | null = null;
let _medRingMat: THREE.MeshBasicMaterial | null = null;
let _grBodyGeo: THREE.SphereGeometry | null = null;
let _grNeckGeo: THREE.CylinderGeometry | null = null;
let _grFragMat: THREE.MeshStandardMaterial | null = null;
let _grFragRingMat: THREE.MeshBasicMaterial | null = null;
let _grSmokeGeo: THREE.CylinderGeometry | null = null;
let _grSmokeMat: THREE.MeshStandardMaterial | null = null;
let _grSmokeRingMat: THREE.MeshBasicMaterial | null = null;

let _pickupAssetsReady = false;

function ensurePickupAssets(): void {
  if (_pickupAssetsReady) return;
  _pickupAssetsReady = true;
  if (!_pickupRingGeo) _pickupRingGeo = new THREE.RingGeometry(0.42, 0.54, 16);

  _silTubeGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.62, 12);
  _silTubeGeo.rotateZ(Math.PI / 2);
  _silRingMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide });
  _silMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.88 });

  _medCaseGeo = new THREE.BoxGeometry(0.48, 0.22, 0.36);
  _medCrossAGeo = new THREE.BoxGeometry(0.22, 0.04, 0.07);
  _medCrossBGeo = new THREE.BoxGeometry(0.07, 0.04, 0.22);
  _medWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.1 });
  _medRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.35, roughness: 0.35 });
  _medRingMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide });

  _grBodyGeo = new THREE.SphereGeometry(0.15, 10, 8);
  _grNeckGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.1, 8);
  _grFragMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.5, metalness: 0.4 });
  _grFragRingMat = new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide });

  _grSmokeGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.32, 10);
  _grSmokeMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.52 });
  _grSmokeRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
}

export function buildSilencerPickupMesh(): THREE.Group {
  ensurePickupAssets();
  const g = new THREE.Group();
  const tube = new THREE.Mesh(_silTubeGeo!, _silMetalMat!);
  tube.position.y = 0.28;
  g.add(tube);

  const ring = new THREE.Mesh(_pickupRingGeo!, _silRingMat!);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);
  return g;
}

export function buildMedkitPickupMesh(): THREE.Group {
  ensurePickupAssets();
  const g = new THREE.Group();
  const box = new THREE.Mesh(_medCaseGeo!, _medWhiteMat!);
  box.position.y = 0.22;
  g.add(box);

  const c1 = new THREE.Mesh(_medCrossAGeo!, _medRedMat!);
  c1.position.y = 0.34;
  g.add(c1);

  const c2 = new THREE.Mesh(_medCrossBGeo!, _medRedMat!);
  c2.position.y = 0.34;
  g.add(c2);

  const ring = new THREE.Mesh(_pickupRingGeo!, _medRingMat!);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);
  return g;
}

export function buildFragGrenadePickupMesh(): THREE.Group {
  ensurePickupAssets();
  const g = new THREE.Group();
  const body = new THREE.Mesh(_grBodyGeo!, _grFragMat!);
  body.scale.set(1, 1.25, 1);
  body.position.y = 0.25;
  g.add(body);

  const neck = new THREE.Mesh(_grNeckGeo!, _silMetalMat!);
  neck.position.y = 0.43;
  g.add(neck);

  const ring = new THREE.Mesh(_pickupRingGeo!, _grFragRingMat!);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);
  return g;
}

export function buildSmokeGrenadePickupMesh(): THREE.Group {
  ensurePickupAssets();
  const g = new THREE.Group();
  const body = new THREE.Mesh(_grSmokeGeo!, _grSmokeMat!);
  body.position.y = 0.26;
  g.add(body);

  const neck = new THREE.Mesh(_grNeckGeo!, _silRingMat!);
  neck.position.y = 0.44;
  g.add(neck);

  const ring = new THREE.Mesh(_pickupRingGeo!, _grSmokeRingMat!);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);
  return g;
}

let _fuelBodyGeo: THREE.BoxGeometry | null = null;
let _fuelCapGeo: THREE.CylinderGeometry | null = null;
let _fuelRedMat: THREE.MeshStandardMaterial | null = null;
let _fuelRingMat: THREE.MeshBasicMaterial | null = null;

export function buildFuelCanPickupMesh(): THREE.Group {
  ensurePickupAssets();
  if (!_fuelBodyGeo) {
    _fuelBodyGeo = new THREE.BoxGeometry(0.36, 0.46, 0.24);
    _fuelCapGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.14, 8);
    _fuelRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.28,
      roughness: 0.35,
      metalness: 0.32,
    });
    _fuelRingMat = new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide });
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(_fuelBodyGeo, _fuelRedMat!);
  body.position.y = 0.28;
  body.castShadow = true;
  g.add(body);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.08, 0.26),
    _silRingMat!,
  );
  stripe.position.y = 0.28;
  g.add(stripe);

  const nozzle = new THREE.Mesh(_fuelCapGeo!, _silRingMat!);
  nozzle.position.set(0.11, 0.54, 0);
  nozzle.rotation.z = -0.35;
  g.add(nozzle);

  const ring = new THREE.Mesh(_pickupRingGeo!, _fuelRingMat!);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);
  return g;
}

export interface SmokeCloudGroup extends THREE.Group {
  mat: THREE.MeshStandardMaterial;
}

let _smokeSphereGeo: THREE.SphereGeometry | null = null;

export function buildSmokeCloudGroup(): SmokeCloudGroup {
  if (!_smokeSphereGeo) {
    _smokeSphereGeo = new THREE.SphereGeometry(1, 12, 9);
  }
  const g = new THREE.Group() as SmokeCloudGroup;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0x475569,
    emissiveIntensity: 0.22,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });

  const puffs: [number, number, number, number][] = [
    [0, 2.2, 0, 3.6],
    [-2.4, 1.8, 1.2, 3.0],
    [2.5, 1.9, -1.1, 3.1],
    [1.2, 2.0, 2.4, 2.9],
    [-1.4, 2.1, -2.3, 2.9],
    [0.2, 3.8, 0.2, 2.8],
    [-1.8, 3.2, -0.8, 2.4],
    [1.8, 3.1, 0.9, 2.4],
  ];
  for (const [px, py, pz, r] of puffs) {
    const m = new THREE.Mesh(_smokeSphereGeo, mat);
    m.position.set(px, py, pz);
    m.scale.setScalar(r);
    g.add(m);
  }
  g.mat = mat;
  return g;
}

// ---------- Mochilas Nv.1 .. Nv.5 (Pickups 3D) ----------
let _bpMainGeo: THREE.BoxGeometry | null = null;
let _bpFlapGeo: THREE.BoxGeometry | null = null;
let _bpPocketGeo: THREE.BoxGeometry | null = null;
let _bpSideGeo: THREE.BoxGeometry | null = null;
let _bpPlateGeo: THREE.BoxGeometry | null = null;
let _bpCoreGeo: THREE.OctahedronGeometry | null = null;
let _bpBeamGeo: THREE.CylinderGeometry | null = null;

export function buildBackpackPickupMesh(level: 1 | 2 | 3 | 4 | 5): THREE.Group {
  ensurePickupAssets();
  if (!_bpMainGeo) {
    _bpMainGeo = new THREE.BoxGeometry(0.46, 0.52, 0.28);
    _bpFlapGeo = new THREE.BoxGeometry(0.48, 0.14, 0.30);
    _bpPocketGeo = new THREE.BoxGeometry(0.32, 0.22, 0.10);
    _bpSideGeo = new THREE.BoxGeometry(0.11, 0.28, 0.18);
    _bpPlateGeo = new THREE.BoxGeometry(0.36, 0.08, 0.04);
    _bpCoreGeo = new THREE.OctahedronGeometry(0.08, 0);
    _bpBeamGeo = new THREE.CylinderGeometry(0.03, 0.16, 1.4, 8, 1, true);
  }
  const cfg = BACKPACK_CONFIGS[level as BackpackLevel];
  const g = new THREE.Group();
  const scale = 0.86 + level * 0.08;

  const packMat = new THREE.MeshStandardMaterial({
    color: cfg.hex,
    roughness: level >= 4 ? 0.35 : 0.68,
    metalness: level >= 4 ? 0.45 : 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: cfg.accentHex,
    emissive: cfg.accentHex,
    emissiveIntensity: level >= 3 ? 0.42 : 0.14,
    roughness: 0.32,
    metalness: 0.6,
  });

  const body = new THREE.Mesh(_bpMainGeo!, packMat);
  body.position.set(0, 0.38 * scale, 0);
  body.scale.setScalar(scale);
  body.castShadow = true;
  g.add(body);

  const flap = new THREE.Mesh(_bpFlapGeo!, trimMat);
  flap.position.set(0, 0.62 * scale, 0);
  flap.scale.setScalar(scale);
  g.add(flap);

  const pocket = new THREE.Mesh(_bpPocketGeo!, trimMat);
  pocket.position.set(0, 0.32 * scale, 0.16 * scale);
  pocket.scale.setScalar(scale);
  g.add(pocket);

  if (level >= 2) {
    for (const sx of [-0.27, 0.27]) {
      const side = new THREE.Mesh(_bpSideGeo!, packMat);
      side.position.set(sx * scale, 0.35 * scale, 0);
      side.scale.setScalar(scale);
      g.add(side);
    }
  }

  if (level >= 3) {
    const plate = new THREE.Mesh(_bpPlateGeo!, trimMat);
    plate.position.set(0, 0.48 * scale, 0.16 * scale);
    plate.scale.setScalar(scale);
    g.add(plate);
  }

  if (level >= 4) {
    const coreMat = new THREE.MeshBasicMaterial({ color: cfg.accentHex });
    const core = new THREE.Mesh(_bpCoreGeo!, coreMat);
    core.position.set(0, 0.46 * scale, 0.21 * scale);
    g.add(core);
  }

  if (level >= 4) {
    const beamMat = new THREE.MeshBasicMaterial({
      color: cfg.accentHex,
      transparent: true,
      opacity: level === 5 ? 0.26 : 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(_bpBeamGeo!, beamMat);
    beam.position.y = 0.78;
    g.add(beam);
  }

  const ringMat = new THREE.MeshBasicMaterial({
    color: cfg.accentHex,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(_pickupRingGeo!, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.scale.setScalar(0.95 + level * 0.06);
  g.add(ring);
  return g;
}

// ---------- Caixas de Loot Táticas ao Abater Oponentes ----------
export interface TacticalLootBoxGroup extends THREE.Group {
  lid: THREE.Group;
  crystal: THREE.Mesh;
}

const _tacticalChestTexCache: Record<number, THREE.CanvasTexture> = {};
function getTacticalChestTexture(variant: number): THREE.CanvasTexture {
  const idx = ((variant % TACTICAL_LOOT_THEMES.length) + TACTICAL_LOOT_THEMES.length) % TACTICAL_LOOT_THEMES.length;
  if (_tacticalChestTexCache[idx]) return _tacticalChestTexCache[idx];
  const theme = TACTICAL_LOOT_THEMES[idx];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = theme.cssPrimary;
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(0,0,0,0.34)';
  g.fillRect(10, 14, 236, 100);
  g.strokeStyle = theme.cssAccent;
  g.lineWidth = 5;
  g.strokeRect(8, 12, 240, 104);
  g.beginPath();
  g.arc(128, 64, 30, 0, Math.PI * 2);
  g.fillStyle = theme.cssPrimary;
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = theme.cssAccent;
  g.stroke();
  g.fillStyle = '#ffffff';
  g.font = 'bold 26px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const glyphs = ['▲', '★', '◆', '⚡', '✦'];
  g.fillText(glyphs[idx] ?? '▲', 128, 65);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _tacticalChestTexCache[idx] = tex;
  return tex;
}

let _mlBodyGeo: THREE.BoxGeometry | null = null;
let _mlLidGeo: THREE.BoxGeometry | null = null;
let _mlBandGeo: THREE.BoxGeometry | null = null;
let _mlCrystalGeo: THREE.OctahedronGeometry | null = null;
let _mlRingGeo: THREE.RingGeometry | null = null;

export function buildTacticalLootBoxMesh(variant: number): TacticalLootBoxGroup {
  if (!_mlBodyGeo) {
    _mlBodyGeo = new THREE.BoxGeometry(1.18, 0.58, 0.78);
    _mlLidGeo = new THREE.BoxGeometry(1.22, 0.18, 0.82);
    _mlBandGeo = new THREE.BoxGeometry(1.24, 0.10, 0.84);
    _mlCrystalGeo = new THREE.OctahedronGeometry(0.18, 0);
    _mlRingGeo = new THREE.RingGeometry(0.75, 0.92, 24);
  }
  const idx = ((variant % TACTICAL_LOOT_THEMES.length) + TACTICAL_LOOT_THEMES.length) % TACTICAL_LOOT_THEMES.length;
  const theme = TACTICAL_LOOT_THEMES[idx];
  const g = new THREE.Group() as TacticalLootBoxGroup;

  const bodyMat = new THREE.MeshStandardMaterial({
    map: getTacticalChestTexture(idx),
    roughness: 0.34,
    metalness: 0.55,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: theme.secondaryHex,
    emissive: theme.secondaryHex,
    emissiveIntensity: 0.38,
    roughness: 0.25,
    metalness: 0.78,
  });

  const body = new THREE.Mesh(_mlBodyGeo!, bodyMat);
  body.position.y = 0.29;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const band = new THREE.Mesh(_mlBandGeo!, trimMat);
  band.position.y = 0.56;
  g.add(band);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.62, -0.39);
  const lid = new THREE.Mesh(_mlLidGeo!, bodyMat);
  lid.position.set(0, 0.08, 0.39);
  lid.castShadow = true;
  lidPivot.add(lid);
  const lidTrim = new THREE.Mesh(_mlBandGeo!, trimMat);
  lidTrim.position.set(0, 0.16, 0.39);
  lidTrim.scale.set(0.95, 0.6, 0.24);
  lidPivot.add(lidTrim);
  g.add(lidPivot);
  g.lid = lidPivot;

  const crystalMat = new THREE.MeshBasicMaterial({ color: theme.glowHex });
  const crystal = new THREE.Mesh(_mlCrystalGeo!, crystalMat);
  crystal.position.y = 1.24;
  g.add(crystal);
  g.crystal = crystal;

  const ringMat = new THREE.MeshBasicMaterial({
    color: theme.secondaryHex,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(_mlRingGeo!, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);

  return g;
}

// ---------- Zona Danger Bermuda (Alvo no chão + Míssil/Morteiro) ----------
let _dangerRingGeo: THREE.RingGeometry | null = null;
let _dangerDiskGeo: THREE.CircleGeometry | null = null;
let _dangerShellBodyGeo: THREE.CylinderGeometry | null = null;
let _dangerShellNoseGeo: THREE.ConeGeometry | null = null;

export function buildDangerTargetRingMesh(): THREE.Mesh {
  if (!_dangerRingGeo) {
    _dangerRingGeo = new THREE.RingGeometry(4.2, 5.2, 24);
    _dangerDiskGeo = new THREE.CircleGeometry(4.2, 24);
    _dangerRingGeo!.userData.sharedAsset = true;
    _dangerDiskGeo.userData.sharedAsset = true;
  }
  const mat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(_dangerRingGeo!, mat);
  ring.rotation.x = -Math.PI / 2;
  const fill = new THREE.Mesh(
    _dangerDiskGeo!,
    new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.add(fill);
  return ring;
}

export function buildDangerShellMesh(): THREE.Group {
  if (!_dangerShellBodyGeo) {
    _dangerShellBodyGeo = new THREE.CylinderGeometry(0.22, 0.26, 1.3, 8);
    _dangerShellNoseGeo = new THREE.ConeGeometry(0.26, 0.55, 8);
    _dangerShellBodyGeo.userData.sharedAsset = true;
    _dangerShellNoseGeo.userData.sharedAsset = true;
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    _dangerShellBodyGeo!,
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.7 }),
  );
  g.add(body);
  const nose = new THREE.Mesh(
    _dangerShellNoseGeo!,
    new THREE.MeshBasicMaterial({ color: 0xf97316 }),
  );
  nose.rotation.x = Math.PI;
  nose.position.y = -0.9;
  g.add(nose);
  return g;
}

// ---------- Ground Loot 3D Pickups: Miras Holográficas, Coronhas & Pentes ----------
let _attBasePlateGeo: THREE.BoxGeometry | null = null;
let _attHoloHoodGeo: THREE.BoxGeometry | null = null;
let _attHoloLensGeo: THREE.CylinderGeometry | null = null;
let _attStockBodyGeo: THREE.BoxGeometry | null = null;
let _attStockPadGeo: THREE.BoxGeometry | null = null;
let _attMagBodyGeo: THREE.BoxGeometry | null = null;
let _attMagDrumGeo: THREE.CylinderGeometry | null = null;

function ensureAttachPickupGeos(): void {
  if (_attBasePlateGeo) return;
  _attBasePlateGeo = new THREE.BoxGeometry(0.46, 0.08, 0.34);
  _attHoloHoodGeo = new THREE.BoxGeometry(0.26, 0.24, 0.34);
  _attHoloLensGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16);
  _attHoloLensGeo.rotateX(Math.PI / 2);
  _attStockBodyGeo = new THREE.BoxGeometry(0.14, 0.22, 0.56);
  _attStockPadGeo = new THREE.BoxGeometry(0.16, 0.32, 0.1);
  _attMagBodyGeo = new THREE.BoxGeometry(0.12, 0.44, 0.2);
  _attMagDrumGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.18, 14);
  _attMagDrumGeo.rotateX(Math.PI / 2);
}

export function buildHoloScopePickupMesh(variant: 1 | 2 | 3 | 4 | 5): THREE.Group {
  ensurePickupAssets();
  ensureAttachPickupGeos();
  const g = new THREE.Group();
  const cfg = HOLO_SCOPES[variant] || HOLO_SCOPES[1];

  const base = new THREE.Mesh(_attBasePlateGeo!, stdMat(0x1e293b, 0.5, 0.65));
  base.position.y = 0.08;
  g.add(base);

  if (variant === 4 || variant === 5) {
    // Military FLIR Infrared Thermal Scope housing (4x compact thermal / 8x long-range sniper thermal)
    const len = variant === 5 ? 0.88 : 0.68;
    const rad = variant === 5 ? 0.135 : 0.12;
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(rad, rad * 0.9, len, 14).rotateX(Math.PI / 2),
      stdMat(0x111827, 0.32, 0.84),
    );
    tube.position.y = 0.29;
    g.add(tube);

    // Front germanium infrared objective bell + thermal cooling fins
    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 1.24, rad * 1.02, 0.18, 14).rotateX(Math.PI / 2),
      stdMat(0x1e1b4b, 0.28, 0.88),
    );
    bell.position.set(0, 0.29, -len * 0.44);
    g.add(bell);

    // Top elevation & thermal mode turret
    const turret = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.11, 10),
      stdMat(cfg.lensHex, 0.35, 0.72),
    );
    turret.position.set(0, 0.42, 0.04);
    g.add(turret);

    // Glowing infrared thermal front lens disc
    const irLens = new THREE.Mesh(
      _attHoloLensGeo!,
      new THREE.MeshBasicMaterial({ color: cfg.lensHex }),
    );
    irLens.position.set(0, 0.29, -len * 0.53);
    irLens.scale.setScalar(variant === 5 ? 1.25 : 1.08);
    g.add(irLens);
  } else {
    const hood = new THREE.Mesh(_attHoloHoodGeo!, stdMat(0x0f172a, 0.38, 0.72));
    hood.position.y = 0.24;
    hood.scale.setScalar(variant === 3 ? 1.2 : 1.0);
    g.add(hood);

    const lens = new THREE.Mesh(
      _attHoloLensGeo!,
      new THREE.MeshBasicMaterial({ color: cfg.lensHex }),
    );
    lens.position.set(0, 0.26, 0);
    g.add(lens);
  }

  const ring = new THREE.Mesh(
    _pickupRingGeo!,
    new THREE.MeshBasicMaterial({ color: cfg.lensHex, transparent: true, opacity: variant >= 4 ? 0.92 : 0.75, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);
  return g;
}

export function buildStockPickupMesh(level: 1 | 2 | 3): THREE.Group {
  ensurePickupAssets();
  ensureAttachPickupGeos();
  const g = new THREE.Group();
  const col = level >= 3 ? 0xfbbf24 : level === 2 ? 0xc084fc : 0x38bdf8;
  const body = new THREE.Mesh(_attStockBodyGeo!, stdMat(0x1f2937, 0.48, 0.58));
  body.position.y = 0.24;
  g.add(body);
  const pad = new THREE.Mesh(_attStockPadGeo!, stdMat(col, 0.38, 0.7));
  pad.position.set(0, 0.22, 0.28);
  g.add(pad);
  const ring = new THREE.Mesh(
    _pickupRingGeo!,
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);
  return g;
}

export function buildMagPickupMesh(level: 1 | 2 | 3): THREE.Group {
  ensurePickupAssets();
  ensureAttachPickupGeos();
  const g = new THREE.Group();
  const col = level >= 3 ? 0xfbbf24 : level === 2 ? 0xc084fc : 0x38bdf8;
  if (level >= 3) {
    const drumL = new THREE.Mesh(_attMagDrumGeo!, stdMat(0x0f172a, 0.36, 0.72));
    drumL.position.set(-0.14, 0.22, 0);
    const drumR = new THREE.Mesh(_attMagDrumGeo!, stdMat(0x0f172a, 0.36, 0.72));
    drumR.position.set(0.14, 0.22, 0);
    const neck = new THREE.Mesh(_attMagBodyGeo!, stdMat(col, 0.32, 0.75));
    neck.position.set(0, 0.34, 0);
    g.add(drumL, drumR, neck);
  } else {
    const mag = new THREE.Mesh(_attMagBodyGeo!, stdMat(0x1e293b, 0.42, 0.68));
    mag.position.y = 0.26;
    mag.rotation.z = -0.18;
    mag.scale.y = level === 2 ? 1.24 : 1.0;
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.08, 0.22),
      stdMat(col, 0.3, 0.78),
    );
    cap.position.set(-0.04, 0.07, 0);
    g.add(mag, cap);
  }
  const ring = new THREE.Mesh(
    _pickupRingGeo!,
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);
  return g;
}

// ── Animated 3D Campfire (Fogueira Animada para Lobby e Mapas) ───────────────
export interface CampfireGroup extends THREE.Group {
  update: (timeSec: number) => void;
  fireLight?: THREE.PointLight;
}

let _campfireStoneGeo: THREE.DodecahedronGeometry | null = null;
let _campfireLogGeo: THREE.CylinderGeometry | null = null;
let _campfireCoalGeo: THREE.CylinderGeometry | null = null;
let _campfireFlameGeo: THREE.PlaneGeometry | null = null;
let _campfireEmberGeo: THREE.OctahedronGeometry | null = null;
let _campfireSmokeGeo: THREE.IcosahedronGeometry | null = null;
let _campfireStoneMat: THREE.MeshStandardMaterial | null = null;
let _campfireLogMat: THREE.MeshStandardMaterial | null = null;
let _campfireEmberMat: THREE.MeshBasicMaterial | null = null;
let _campfireSmokeMat: THREE.MeshBasicMaterial | null = null;

function ensureCampfireSharedAssets(): void {
  if (_campfireStoneGeo) return;
  _campfireStoneGeo = new THREE.DodecahedronGeometry(0.16, 0);
  _campfireLogGeo = new THREE.CylinderGeometry(0.065, 0.082, 0.88, 7);
  _campfireCoalGeo = new THREE.CylinderGeometry(0.36, 0.42, 0.09, 12);
  _campfireFlameGeo = new THREE.PlaneGeometry(0.86, 1.08, 1, 7);
  _campfireFlameGeo.translate(0, 0.54, 0);
  _campfireEmberGeo = new THREE.OctahedronGeometry(0.032, 0);
  _campfireSmokeGeo = new THREE.IcosahedronGeometry(0.22, 1);

  _campfireStoneMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.92,
    metalness: 0.06,
  });
  _campfireLogMat = new THREE.MeshStandardMaterial({
    color: 0x3b2416,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.25,
    roughness: 0.94,
    metalness: 0.04,
  });
  _campfireEmberMat = new THREE.MeshBasicMaterial({
    color: 0xfdba74,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  _campfireSmokeMat = new THREE.MeshBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
}

export function buildAnimatedCampfire(opts?: { scale?: number; withLight?: boolean }): CampfireGroup {
  ensureCampfireSharedAssets();
  const scale = opts?.scale ?? 1.0;
  const withLight = Boolean(opts?.withLight);
  const g = new THREE.Group() as CampfireGroup;
  g.scale.setScalar(scale);

  // 1. Stone hearth ring (10 irregular boulders)
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const stone = new THREE.Mesh(_campfireStoneGeo!, _campfireStoneMat!);
    const r = 0.56 + (i % 2 === 0 ? 0.04 : -0.02);
    stone.position.set(Math.cos(ang) * r, 0.08, Math.sin(ang) * r);
    stone.rotation.set(i * 0.7, ang, i * 0.4);
    stone.scale.set(1.15, 0.72 + (i % 3) * 0.14, 1.0);
    g.add(stone);
  }

  // 2. Glowing coal bed
  const coalMat = new THREE.MeshStandardMaterial({
    color: 0x431407,
    emissive: 0xf97316,
    emissiveIntensity: 1.55,
    roughness: 0.85,
    metalness: 0.05,
    toneMapped: false,
  });
  const coals = new THREE.Mesh(_campfireCoalGeo!, coalMat);
  coals.position.y = 0.045;
  g.add(coals);

  // 3. Crossed charred timber logs (teepee/campfire stack)
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + 0.25;
    const log = new THREE.Mesh(_campfireLogGeo!, _campfireLogMat!);
    log.position.set(Math.cos(ang) * 0.17, 0.19, Math.sin(ang) * 0.17);
    log.rotation.order = 'YXZ';
    log.rotation.y = ang;
    log.rotation.x = 0.92;
    g.add(log);
  }

  // 4. 3-Layer Custom GLSL Animated Volumetric Flame Planes
  const flameMat = createAnimatedFlameShaderMat(0xff4500, 0xfef08a);
  for (let i = 0; i < 3; i++) {
    const plane = new THREE.Mesh(_campfireFlameGeo!, flameMat);
    plane.position.y = 0.08;
    plane.rotation.y = (i * Math.PI) / 3;
    g.add(plane);
  }

  // 5. 10 Zero-GC Pooled Rising Embers + 3 Soft Smoke Puffs
  const embers: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const em = new THREE.Mesh(_campfireEmberGeo!, _campfireEmberMat!);
    em.userData._ph = i * 0.67;
    em.userData._rad = 0.12 + (i % 4) * 0.07;
    em.userData._spd = 0.55 + (i % 3) * 0.22;
    g.add(em);
    embers.push(em);
  }

  const smokes: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const sm = new THREE.Mesh(_campfireSmokeGeo!, _campfireSmokeMat!);
    sm.userData._ph = i * 2.1;
    g.add(sm);
    smokes.push(sm);
  }

  // 6. Optional warm flickering firelight
  let fireLight: THREE.PointLight | undefined;
  if (withLight) {
    fireLight = new THREE.PointLight(0xff7b29, 2.8, 9.5, 1.5);
    fireLight.position.set(0, 0.85, 0);
    g.add(fireLight);
    g.fireLight = fireLight;
  }

  g.update = (timeSec: number) => {
    flameMat.uniforms.uTime.value = timeSec;
    const flick = 0.86 + Math.sin(timeSec * 11.4) * 0.1 + Math.sin(timeSec * 19.2) * 0.07;
    coalMat.emissiveIntensity = 1.35 * flick;

    if (fireLight) {
      fireLight.intensity = 2.65 * flick;
    }

    for (let i = 0; i < embers.length; i++) {
      const em = embers[i];
      const ph = em.userData._ph as number;
      const rad = em.userData._rad as number;
      const spd = em.userData._spd as number;
      const cycle = (timeSec * spd + ph) % 1.0;
      const swirl = timeSec * 2.4 + ph * 6.28;
      em.position.set(
        Math.cos(swirl) * (rad + cycle * 0.18),
        0.24 + cycle * 1.48,
        Math.sin(swirl) * (rad + cycle * 0.18),
      );
      const sc = Math.sin(cycle * Math.PI) * 1.15;
      em.scale.setScalar(Math.max(0.02, sc));
      em.rotation.y = swirl;
    }

    for (let i = 0; i < smokes.length; i++) {
      const sm = smokes[i];
      const ph = sm.userData._ph as number;
      const cycle = (timeSec * 0.28 + ph) % 1.0;
      sm.position.set(
        Math.sin(timeSec * 0.9 + ph) * (0.08 + cycle * 0.25),
        0.95 + cycle * 1.35,
        Math.cos(timeSec * 0.8 + ph) * (0.08 + cycle * 0.25),
      );
      const sc = 0.55 + cycle * 1.55;
      sm.scale.setScalar(sc);
      sm.rotation.y = timeSec * 0.5 + ph;
    }
  };

  return g;
}

export interface ZombieGroup extends THREE.Group {
  upperBody: THREE.Group;
  headGroup: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  legs: THREE.Group[];
  eyeMat: THREE.MeshBasicMaterial;
  variant: 0 | 1 | 2 | 3;
  skinName: string;
}

/**
 * Realistic 3D Zombie with full human-corpse anatomy (crooked neck, sunken skull/face, glowing infected eyes,
 * bloody exposed jaw & jagged teeth, torn clothing & exposed ribs, clawed 5-finger hands, tattered legs & boots)
 * and 4 distinct realistic zombie skins.
 */
export function buildZombie(variant: 0 | 1 | 2 | 3): ZombieGroup {
  const g = new THREE.Group() as ZombieGroup;
  g.variant = variant;

  const SKINS = [
    {
      name: 'Zumbi Militar Infectado',
      skin: 0x6f7f67,
      rot: 0x4a5743,
      blood: 0x7c1118,
      shirt: 0x3b4734,
      vest: 0x262e23,
      pants: 0x2f352b,
      boot: 0x1a1c19,
      eye: 0xff2a2a,
      scale: 1.02,
      helmet: true,
      exposedRibs: false,
      toxicLesions: false,
    },
    {
      name: 'Zumbi Cientista Tóxico',
      skin: 0x809488,
      rot: 0x455e4e,
      blood: 0x86151c,
      shirt: 0xcbd5ce,
      vest: 0x9aa89e,
      pants: 0x283036,
      boot: 0x191d21,
      eye: 0x4ade80,
      scale: 0.99,
      helmet: false,
      exposedRibs: true,
      toxicLesions: true,
    },
    {
      name: 'Zumbi Mutante Blindado',
      skin: 0x5c6157,
      rot: 0x383d35,
      blood: 0x6e0e14,
      shirt: 0x22262e,
      vest: 0x161920,
      pants: 0x1e2229,
      boot: 0x111317,
      eye: 0xf59e0b,
      scale: 1.15,
      helmet: false,
      exposedRibs: true,
      toxicLesions: false,
    },
    {
      name: 'Zumbi Corredor Sanguinário',
      skin: 0x8c877c,
      rot: 0x5d5249,
      blood: 0x991118,
      shirt: 0x3f2428,
      vest: 0x29171a,
      pants: 0x23252b,
      boot: 0x16171a,
      eye: 0xff1744,
      scale: 0.96,
      helmet: false,
      exposedRibs: false,
      toxicLesions: false,
    },
  ] as const;

  const sk = SKINS[variant] || SKINS[0];
  g.skinName = sk.name;

  const zSp = (list: PartEntry[], r: number, x: number, y: number, z: number, c: number, sx?: number, sy?: number, sz?: number, b: PbrBucket = 'skin') =>
    addPart(list, new THREE.SphereGeometry(r, 10, 8), x, y, z, c, sx, sy, sz, b);
  const zBo = (list: PartEntry[], w: number, h: number, d: number, x: number, y: number, z: number, c: number, b: PbrBucket = 'cloth') =>
    addPart(list, new THREE.BoxGeometry(w, h, d), x, y, z, c, undefined, undefined, undefined, b);

  // Ground contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 16),
    new THREE.MeshBasicMaterial({ map: getContactShadowTex(), transparent: true, depthWrite: false, opacity: 0.72 }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.01;
  g.add(shadowDisc);

  // Hunched Anatomical Zombie Upper Body
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.88, 0);
  const UB: PartEntry[] = [];
  const torsoLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, -0.04),
      new THREE.Vector2(0.22, 0.0),
      new THREE.Vector2(0.24, 0.14),
      new THREE.Vector2(0.21, 0.28),
      new THREE.Vector2(0.29, 0.48),
      new THREE.Vector2(0.31, 0.62),
      new THREE.Vector2(0.22, 0.71),
      new THREE.Vector2(0.10, 0.75),
      new THREE.Vector2(0.0, 0.76),
    ],
    14,
  );
  torsoLathe.computeVertexNormals();
  addPart(UB, torsoLathe, 0, 0, 0, sk.shirt, 1.0, 1.0, 0.74, 'cloth');
  // Torn vest/coat panels & blood lacerations
  zBo(UB, 0.54, 0.36, 0.36, 0, 0.45, -0.02, sk.vest, 'cloth');
  zSp(UB, 0.14, -0.11, 0.46, -0.15, sk.blood, 1.1, 0.9, 0.45, 'skin');
  zSp(UB, 0.12, 0.13, 0.32, -0.14, sk.blood, 0.95, 1.1, 0.45, 'skin');
  zSp(UB, 0.11, 0.04, 0.52, 0.15, sk.rot, 1.2, 0.9, 0.55, 'skin');
  // Exposed ribcage & gory chest cavity on toxic/mutant variants
  if (sk.exposedRibs) {
    zBo(UB, 0.24, 0.26, 0.08, 0, 0.38, -0.18, sk.blood, 'skin');
    for (let r = 0; r < 3; r++) {
      zBo(UB, 0.22, 0.024, 0.045, 0, 0.31 + r * 0.068, -0.205, 0xd9d2c0, 'armor');
    }
  }
  if (sk.toxicLesions) {
    zSp(UB, 0.055, -0.15, 0.52, -0.17, 0x4ade80, 1.1, 0.8, 0.6, 'armor');
    zSp(UB, 0.048, 0.16, 0.42, 0.15, 0x22c55e, 1.0, 1.0, 0.7, 'armor');
  }
  // Torn waist belt
  zBo(UB, 0.52, 0.08, 0.38, 0, 0.03, 0, 0x1e1a16, 'leather');
  // Hunched bony shoulders
  zSp(UB, 0.135, 0.34, 0.60, -0.02, sk.shirt, 1.0, 0.86, 0.96, 'cloth');
  zSp(UB, 0.135, -0.34, 0.60, -0.02, sk.skin, 0.94, 0.82, 0.90, 'skin');
  upperBody.add(mergeBucketedParts(UB, false));

  // Crooked Zombie Head (gaunt skull, hollow cheeks, exposed bloody jaw & teeth, glowing eyes)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.73, -0.04);
  const HD: PartEntry[] = [];
  // Crooked rotted neck with tendons
  addLimb(HD, [0, -0.08, 0.02], [0.015, 0.09, -0.02], 0.096, 0.078, sk.skin, 'skin');
  addLimb(HD, [-0.06, -0.06, 0.02], [-0.025, 0.07, -0.055], 0.022, 0.016, sk.blood, 'skin');
  // Gaunt cranium & cheekbones
  addPart(HD, new THREE.SphereGeometry(0.215, 14, 11), 0, 0.27, 0, sk.skin, 0.92, 1.12, 1.02, 'skin');
  zSp(HD, 0.075, -0.105, 0.23, -0.135, sk.rot, 0.88, 0.65, 0.72, 'skin');
  zSp(HD, 0.075, 0.105, 0.23, -0.135, sk.rot, 0.88, 0.65, 0.72, 'skin');
  // Sunken dark orbital sockets + bony brow ridge
  zSp(HD, 0.052, -0.078, 0.29, -0.185, 0x1b1514, 1.1, 0.85, 0.55, 'skin');
  zSp(HD, 0.052, 0.078, 0.29, -0.185, 0x1b1514, 1.1, 0.85, 0.55, 'skin');
  zBo(HD, 0.26, 0.032, 0.05, 0, 0.34, -0.19, sk.rot, 'skin');
  // Decayed nose bridge
  zBo(HD, 0.032, 0.055, 0.045, 0, 0.24, -0.21, sk.rot, 'skin');
  // Open bloody jaw & jagged teeth
  zBo(HD, 0.14, 0.085, 0.07, 0, 0.13, -0.185, sk.blood, 'skin');
  for (const tx of [-0.045, -0.022, 0, 0.022, 0.045]) {
    zBo(HD, 0.014, 0.024, 0.016, tx, 0.155, -0.218, 0xe8e0c8, 'armor');
    zBo(HD, 0.014, 0.022, 0.016, tx, 0.115, -0.214, 0xd8ceb0, 'armor');
  }
  // Torn ears & blood smear around mouth
  zSp(HD, 0.042, 0.205, 0.26, 0.01, sk.rot, 0.55, 1.0, 0.8, 'skin');
  zSp(HD, 0.042, -0.205, 0.26, 0.01, sk.rot, 0.55, 1.0, 0.8, 'skin');
  zSp(HD, 0.07, 0, 0.09, -0.175, sk.blood, 1.2, 0.65, 0.6, 'skin');

  if (sk.helmet) {
    // Cracked military combat helmet
    addPart(HD, new THREE.SphereGeometry(0.25, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), 0, 0.30, 0.01, 0x3a4332, undefined, undefined, undefined, 'armor');
    zBo(HD, 0.28, 0.045, 0.07, 0, 0.34, -0.21, 0x262c20, 'armor');
  } else {
    // Patchy tangled hair tufts
    zSp(HD, 0.20, 0, 0.36, 0.03, 0x1b1917, 1.0, 0.62, 1.0, 'cloth');
    zSp(HD, 0.15, 0.04, 0.28, 0.13, 0x1b1917, 0.9, 0.9, 0.8, 'cloth');
  }
  headGroup.add(mergeBucketedParts(HD, false));

  // Glowing infected eyes (separate emissive basic material so they pierce darkness & fog!)
  const eyeMat = new THREE.MeshBasicMaterial({ color: sk.eye });
  const eyeGeo = new THREE.SphereGeometry(0.024, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.078, 0.292, -0.214);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.078, 0.292, -0.214);
  headGroup.add(eyeL, eyeR);
  g.eyeMat = eyeMat;
  upperBody.add(headGroup);

  // Clawed Zombie Arms (outstretched forward with 5 bloody clawed fingers on BOTH hands!)
  const makeZombieArm = (side: 1 | -1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.35, 0.57, -0.02);
    const AP: PartEntry[] = [];
    // Upper arm (one torn sleeve, one bare necrotic arm)
    const upperCol = side === 1 ? sk.shirt : sk.skin;
    const upperB: PbrBucket = side === 1 ? 'cloth' : 'skin';
    addLimb(AP, [0, 0, 0], [0, -0.14, -0.28], 0.082, 0.064, upperCol, upperB);
    addLimb(AP, [0, -0.14, -0.28], [-side * 0.03, -0.16, -0.58], 0.062, 0.046, sk.skin, 'skin');
    zSp(AP, 0.062, 0, -0.14, -0.28, sk.blood, 1, 1, 1, 'skin');
    // Clawed palm + 5 bloody fingers reaching forward
    zSp(AP, 0.052, -side * 0.03, -0.16, -0.62, sk.skin, 1.05, 0.72, 1.12, 'skin');
    for (let f = 0; f < 4; f++) {
      const fx = -side * 0.03 + (f - 1.5) * 0.022;
      addLimb(AP, [fx, -0.16, -0.66], [fx, -0.19, -0.75], 0.011, 0.007, sk.blood, 'skin');
    }
    // Clawed opposable thumb
    addLimb(
      AP,
      [-side * 0.07, -0.17, -0.62],
      [-side * 0.095, -0.20, -0.70],
      0.012,
      0.008,
      sk.blood,
      'skin',
    );
    arm.add(mergeBucketedParts(AP, false));
    upperBody.add(arm);
    return arm;
  };
  g.rightArm = makeZombieArm(1);
  g.leftArm = makeZombieArm(-1);
  g.upperBody = upperBody;
  g.headGroup = headGroup;
  g.add(upperBody);

  // Tattered Zombie Legs (thighs, exposed bloody knee, calves & tattered boots)
  g.legs = [-0.15, 0.15].map((x, idx) => {
    const lg = new THREE.Group();
    lg.position.set(x, 0.88, 0);
    const LP: PartEntry[] = [];
    addLimb(LP, [0, 0, 0], [0, -0.44, 0], 0.135, 0.098, sk.pants, 'cloth');
    addLimb(LP, [0, -0.44, 0], [0, -0.78, 0], 0.096, 0.076, idx === 0 ? sk.pants : sk.skin, idx === 0 ? 'cloth' : 'skin');
    zSp(LP, 0.086, 0, -0.44, -0.04, sk.blood, 0.95, 0.9, 0.75, 'skin');
    zBo(LP, 0.18, 0.11, 0.30, 0, -0.82, -0.04, sk.boot, 'leather');
    lg.add(mergeBucketedParts(LP, false));
    g.add(lg);
    return lg;
  });

  g.scale.setScalar(sk.scale);
  return g;
}






