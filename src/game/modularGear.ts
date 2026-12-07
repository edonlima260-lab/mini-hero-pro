import * as THREE from 'three';
import { getCharacterPBRBundle } from './pbrTextures';
import { upgradeToGtaCharacterMaterial } from './unityHdrpRig';
import type {
  ModularBackGearId,
  ModularHeadgearId,
  ModularOutfitConfig,
  ModularVestId,
} from './types';

export interface ModularGearBones {
  head?: THREE.Object3D;
  chest?: THREE.Object3D;
  spine?: THREE.Object3D;
}

export interface ModularGearAttachmentResult {
  objects: THREE.Object3D[];
  dispose: () => void;
}

export const MODULAR_OUTFIT_TINTS = [
  { id: '#181c22', label: 'Preto BOPE' },
  { id: '#3a4a2b', label: 'Verde Oliva' },
  { id: '#9c8763', label: 'Areia Deserto' },
  { id: '#334155', label: 'Cinza Urbano' },
  { id: '#1e3a5f', label: 'Azul Tático' },
  { id: '#7f1d1d', label: 'Carmesim Elite' },
] as const;

export const MODULAR_HEADGEAR_OPTIONS: ReadonlyArray<{ id: ModularHeadgearId; label: string; desc: string }> = [
  { id: 'none', label: 'Padrão', desc: 'Cabeça original do herói' },
  { id: 'nvg_helmet', label: 'FAST + NVG', desc: 'Capacete balístico c/ visão noturna' },
  { id: 'balaclava', label: 'Balaclava', desc: 'Máscara tática + óculos balísticos' },
  { id: 'beret', label: 'Boina Elite', desc: 'Boina Forças Especiais + insígnia' },
  { id: 'pilot_visor', label: 'Capacete Piloto', desc: 'Capacete HGU + viseira espelhada' },
  { id: 'ghillie_hood', label: 'Capuz Ghillie', desc: 'Capuz 3D de folhagem sniper' },
];

export const MODULAR_VEST_OPTIONS: ReadonlyArray<{ id: ModularVestId; label: string; desc: string }> = [
  { id: 'none', label: 'Padrão', desc: 'Uniforme original do herói' },
  { id: 'plate_carrier', label: 'Plate Carrier', desc: 'Colete balístico + 3 carregadores' },
  { id: 'heavy_juggernaut', label: 'Juggernaut', desc: 'Blindagem pesada + gola balística' },
  { id: 'ghillie_mantle', label: 'Manto Ghillie', desc: 'Camuflagem 3D ombros e peito' },
  { id: 'flight_harness', label: 'Arnês Combate', desc: 'Cintos de paraquedas e sobrevivência' },
];

export const MODULAR_BACKGEAR_OPTIONS: ReadonlyArray<{ id: ModularBackGearId; label: string; desc: string }> = [
  { id: 'none', label: 'Nenhum', desc: 'Costas livres' },
  { id: 'tactical_pack', label: 'Mochila Assalto', desc: 'Mochila modular 3D c/ bolsos' },
  { id: 'tactical_cape', label: 'Capa Tática', desc: 'Capa fluida sobre os ombros' },
  { id: 'radio_pack', label: 'Rádio PRC-152', desc: 'Mochila de comunicações + antena' },
];

function makeBeveledBox(w: number, h: number, d: number, bevel = 0.008): THREE.BufferGeometry {
  const hw = Math.max(0.004, w * 0.5 - bevel);
  const hh = Math.max(0.004, h * 0.5 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Attaches real sculpted 3D modular layered clothing & tactical gear directly onto a character's
 * Head and Chest/Spine bones. Compatible with all built-in GLB heroes AND imported external .glb mods!
 *
 * Coordinate convention: character faces -Z (standard Mini Hero Pro rig).
 * Set forwardSign = +1 when attaching to an external +Z-facing rig if needed (normalized to -Z by default).
 */
export function attachModularOutfitGear(
  config: ModularOutfitConfig | undefined,
  bones: ModularGearBones,
  forwardSign: -1 | 1 = -1,
): ModularGearAttachmentResult {
  const objects: THREE.Object3D[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  if (!config) {
    return { objects, dispose: () => {} };
  }

  const hasAny =
    (config.headgear && config.headgear !== 'none') ||
    (config.vest && config.vest !== 'none') ||
    (config.gear && config.gear !== 'none');

  if (!hasAny) {
    return { objects, dispose: () => {} };
  }

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  let clothNormal: THREE.DataTexture | null = null;
  let armorNormal: THREE.DataTexture | null = null;
  let leatherNormal: THREE.DataTexture | null = null;
  try {
    const pbr = getCharacterPBRBundle();
    clothNormal = pbr.cloth.normalMap;
    armorNormal = pbr.armor.normalMap;
    leatherNormal = pbr.leather.normalMap;
  } catch {
    // headless fallback
  }

  const baseColor = new THREE.Color(config.outfitTint || '#181c22');
  const darkTrim = baseColor.clone().multiplyScalar(0.62);
  const metalColor = baseColor.clone().lerp(new THREE.Color(0x475569), 0.35);

  const makePbr = (
    color: THREE.Color | number,
    slot: 'cloth' | 'armor' | 'leather' | 'emissive',
    emissiveHex?: number,
  ): THREE.MeshStandardMaterial => {
    const src = new THREE.MeshStandardMaterial({
      name: `Modular_${slot}`,
      color,
      emissive: emissiveHex ?? 0x000000,
      emissiveIntensity: slot === 'emissive' ? 2.4 : 0,
      roughness: slot === 'armor' ? 0.32 : slot === 'leather' ? 0.42 : 0.74,
      metalness: slot === 'armor' ? 0.62 : slot === 'leather' ? 0.08 : 0.05,
    });
    const upgraded = upgradeToGtaCharacterMaterial(src, {
      isArmored: slot === 'armor',
      isOrganic: false,
      materialSlot: slot,
      normalMap: slot === 'armor' ? armorNormal : slot === 'leather' ? leatherNormal : clothNormal,
    });
    src.dispose();
    return trackMat(upgraded);
  };

  const clothMat = makePbr(baseColor, 'cloth');
  const armorMat = makePbr(metalColor, 'armor');
  const leatherMat = makePbr(darkTrim, 'leather');
  const goldMat = makePbr(0xd4af37, 'armor');
  const nvgGlowMat = makePbr(0x22c55e, 'emissive', 0x22c55e);
  const visorMat = makePbr(0xf59e0b, 'emissive', 0xf59e0b);
  const foliageA = makePbr(baseColor.clone().lerp(new THREE.Color(0x3f5a2a), 0.72), 'cloth');
  const foliageB = makePbr(baseColor.clone().lerp(new THREE.Color(0x5b7038), 0.68), 'cloth');

  const fz = (z: number) => z * forwardSign; // z > 0 means "in front of face/chest"

  const addShadows = (root: THREE.Object3D) => {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
  };

  const _tmpBoneScale = new THREE.Vector3();
  const attachWithWorldScaleCompensation = (parent: THREE.Object3D, child: THREE.Object3D) => {
    parent.updateWorldMatrix(true, false);
    parent.getWorldScale(_tmpBoneScale);
    const avgScale = (Math.abs(_tmpBoneScale.x) + Math.abs(_tmpBoneScale.y) + Math.abs(_tmpBoneScale.z)) / 3;
    if (avgScale > 0.0005 && Math.abs(avgScale - 1) > 0.08) {
      child.scale.setScalar(THREE.MathUtils.clamp(1 / avgScale, 0.25, 150));
    }
    parent.add(child);
  };

  // =========================================================================
  // 1. MODULAR HEADGEAR (Mounted on Head bone)
  // =========================================================================
  if (bones.head && config.headgear && config.headgear !== 'none') {
    const hg = new THREE.Group();
    hg.name = `modularHeadgear_${config.headgear}`;

    if (config.headgear === 'nvg_helmet') {
      const dome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.144, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56)),
        armorMat,
      );
      dome.scale.set(1.02, 1.06, 1.12);
      dome.position.set(0, 0.14, fz(-0.008));
      hg.add(dome);

      const shroud = new THREE.Mesh(trackGeo(makeBeveledBox(0.052, 0.052, 0.026, 0.005)), leatherMat);
      shroud.position.set(0, 0.215, fz(0.136));
      hg.add(shroud);

      const arm = new THREE.Mesh(trackGeo(makeBeveledBox(0.036, 0.026, 0.072, 0.004)), armorMat);
      arm.position.set(0, 0.195, fz(0.168));
      arm.rotation.x = 0.24 * -forwardSign;
      hg.add(arm);

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(trackGeo(makeBeveledBox(0.022, 0.036, 0.14, 0.004)), leatherMat);
        rail.position.set(side * 0.142, 0.155, fz(0.005));
        hg.add(rail);

        const earCup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.032, 14)), leatherMat);
        earCup.rotation.z = Math.PI * 0.5;
        earCup.position.set(side * 0.144, 0.095, fz(-0.006));
        hg.add(earCup);

        const tube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.017, 0.019, 0.095, 14)), armorMat);
        tube.rotation.x = Math.PI * 0.5;
        tube.position.set(side * 0.034, 0.175, fz(0.19));
        hg.add(tube);

        const lens = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.01, 12)), nvgGlowMat);
        lens.rotation.x = Math.PI * 0.5;
        lens.position.set(side * 0.034, 0.175, fz(0.238));
        hg.add(lens);
      }
    } else if (config.headgear === 'balaclava') {
      const maskGeo = trackGeo(
        new THREE.CylinderGeometry(0.122, 0.092, 0.18, 22, 1, false),
      );
      const mask = new THREE.Mesh(maskGeo, clothMat);
      mask.scale.set(0.98, 1.0, 1.06);
      mask.position.set(0, 0.065, fz(0.012));
      hg.add(mask);

      // Tactical ballistic goggles across eyes
      const goggleFrame = new THREE.Mesh(trackGeo(makeBeveledBox(0.165, 0.056, 0.045, 0.009)), leatherMat);
      goggleFrame.position.set(0, 0.125, fz(0.126));
      hg.add(goggleFrame);

      const goggleLens = new THREE.Mesh(trackGeo(makeBeveledBox(0.145, 0.038, 0.022, 0.005)), visorMat);
      goggleLens.position.set(0, 0.125, fz(0.144));
      hg.add(goggleLens);
    } else if (config.headgear === 'beret') {
      const beret = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.146, 22, 14)), clothMat);
      beret.scale.set(1.12, 0.44, 1.10);
      beret.position.set(0.025, 0.235, fz(-0.006));
      beret.rotation.z = -0.24;
      hg.add(beret);

      const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.126, 0.012, 8, 24)), leatherMat);
      band.rotation.x = Math.PI * 0.5;
      band.rotation.y = 0.15;
      band.position.set(0, 0.20, fz(0.0));
      hg.add(band);

      const emblem = new THREE.Mesh(trackGeo(makeBeveledBox(0.032, 0.036, 0.012, 0.003)), goldMat);
      emblem.position.set(-0.045, 0.228, fz(0.118));
      emblem.rotation.y = 0.35 * -forwardSign;
      hg.add(emblem);
    } else if (config.headgear === 'pilot_visor') {
      const shell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.148, 24, 16)), armorMat);
      shell.scale.set(1.03, 1.07, 1.12);
      shell.position.set(0, 0.13, fz(-0.005));
      hg.add(shell);

      const visor = new THREE.Mesh(trackGeo(makeBeveledBox(0.175, 0.072, 0.042, 0.012)), visorMat);
      visor.position.set(0, 0.135, fz(0.138));
      hg.add(visor);

      const oxy = new THREE.Mesh(trackGeo(makeBeveledBox(0.092, 0.082, 0.068, 0.014)), leatherMat);
      oxy.position.set(0, 0.055, fz(0.142));
      hg.add(oxy);
    } else if (config.headgear === 'ghillie_hood') {
      const hood = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.162, 22, 16, -0.18 * Math.PI, 1.36 * Math.PI, 0.06 * Math.PI, 0.72 * Math.PI)),
        foliageA,
      );
      hood.position.set(0, 0.135, fz(-0.012));
      if (forwardSign === 1) hood.rotation.y = Math.PI;
      hg.add(hood);

      const leafGeo = trackGeo(new THREE.IcosahedronGeometry(0.044, 1));
      const spots: Array<[number, number, number]> = [
        [0, 0.285, fz(0.03)],
        [-0.11, 0.24, fz(0.05)],
        [0.11, 0.24, fz(0.05)],
        [-0.145, 0.16, fz(-0.04)],
        [0.145, 0.16, fz(-0.04)],
        [0, 0.25, fz(-0.12)],
      ];
      spots.forEach(([x, y, z], i) => {
        const tuft = new THREE.Mesh(leafGeo, i % 2 === 0 ? foliageA : foliageB);
        tuft.scale.set(1.25, 0.68, 1.15);
        tuft.position.set(x, y, z);
        tuft.rotation.set(i * 0.5, i * 0.9, i * 0.3);
        hg.add(tuft);
      });
    }

    addShadows(hg);
    attachWithWorldScaleCompensation(bones.head, hg);
    objects.push(hg);
  }

  // =========================================================================
  // 2. MODULAR VEST / CHEST ARMOR (Mounted on Chest bone)
  // =========================================================================
  const torsoHost = bones.chest || bones.spine;
  if (torsoHost && config.vest && config.vest !== 'none') {
    const vg = new THREE.Group();
    vg.name = `modularVest_${config.vest}`;

    if (config.vest === 'plate_carrier') {
      const frontPlate = new THREE.Mesh(trackGeo(makeBeveledBox(0.28, 0.28, 0.055, 0.013)), armorMat);
      frontPlate.position.set(0, 0.02, fz(0.145));
      const backPlate = new THREE.Mesh(trackGeo(makeBeveledBox(0.27, 0.29, 0.055, 0.013)), armorMat);
      backPlate.position.set(0, 0.025, fz(-0.142));
      vg.add(frontPlate, backPlate);

      for (const ox of [-0.082, 0, 0.082]) {
        const mag = new THREE.Mesh(trackGeo(makeBeveledBox(0.06, 0.11, 0.046, 0.008)), clothMat);
        mag.position.set(ox, -0.095, fz(0.165));
        vg.add(mag);
      }

      for (const side of [-1, 1]) {
        const strap = new THREE.Mesh(trackGeo(makeBeveledBox(0.058, 0.04, 0.28, 0.008)), leatherMat);
        strap.position.set(side * 0.11, 0.18, 0);
        vg.add(strap);
      }

      const patch = new THREE.Mesh(trackGeo(makeBeveledBox(0.095, 0.03, 0.014, 0.003)), goldMat);
      patch.position.set(0, 0.105, fz(0.175));
      vg.add(patch);
    } else if (config.vest === 'heavy_juggernaut') {
      const chest = new THREE.Mesh(trackGeo(makeBeveledBox(0.36, 0.26, 0.088, 0.018)), armorMat);
      chest.position.set(0, 0.04, fz(0.158));
      const back = new THREE.Mesh(trackGeo(makeBeveledBox(0.33, 0.31, 0.088, 0.018)), armorMat);
      back.position.set(0, 0.03, fz(-0.155));
      const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.21, 0.11, 20, 1, true)), armorMat);
      collar.position.set(0, 0.21, 0);
      vg.add(chest, back, collar);

      for (const side of [-1, 1]) {
        const pauldron = new THREE.Mesh(trackGeo(makeBeveledBox(0.13, 0.15, 0.16, 0.018)), armorMat);
        pauldron.position.set(side * 0.24, 0.13, 0);
        pauldron.rotation.z = side * -0.28;
        vg.add(pauldron);
      }
    } else if (config.vest === 'ghillie_mantle') {
      const mantleGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.29, 0.30, 22, 1, true));
      const mantle = new THREE.Mesh(mantleGeo, foliageA);
      mantle.scale.set(1.02, 1.0, 0.82);
      mantle.position.set(0, 0.08, fz(-0.015));
      vg.add(mantle);

      const leafGeo = trackGeo(new THREE.IcosahedronGeometry(0.056, 1));
      const leafPos: Array<[number, number, number]> = [
        [-0.22, 0.17, fz(0.04)],
        [0.22, 0.17, fz(0.04)],
        [-0.14, 0.14, fz(0.15)],
        [0.14, 0.14, fz(0.15)],
        [0, 0.12, fz(0.17)],
        [-0.18, 0.12, fz(-0.15)],
        [0.18, 0.12, fz(-0.15)],
        [0, 0.08, fz(-0.19)],
      ];
      leafPos.forEach(([x, y, z], i) => {
        const m = new THREE.Mesh(leafGeo, i % 2 === 0 ? foliageA : foliageB);
        m.scale.set(1.25, 0.7, 1.15);
        m.position.set(x, y, z);
        m.rotation.set(i * 0.7, i * 0.4, i * 0.5);
        vg.add(m);
      });
    } else if (config.vest === 'flight_harness') {
      for (const side of [-1, 1]) {
        const frontStrap = new THREE.Mesh(trackGeo(makeBeveledBox(0.042, 0.34, 0.025, 0.005)), leatherMat);
        frontStrap.position.set(side * 0.105, 0.01, fz(0.148));
        const backStrap = new THREE.Mesh(trackGeo(makeBeveledBox(0.042, 0.34, 0.025, 0.005)), leatherMat);
        backStrap.position.set(side * 0.105, 0.01, fz(-0.142));
        vg.add(frontStrap, backStrap);
      }
      const cross = new THREE.Mesh(trackGeo(makeBeveledBox(0.24, 0.046, 0.032, 0.006)), armorMat);
      cross.position.set(0, 0.02, fz(0.155));
      const buckle = new THREE.Mesh(trackGeo(makeBeveledBox(0.068, 0.068, 0.036, 0.008)), goldMat);
      buckle.position.set(0, 0.02, fz(0.162));
      vg.add(cross, buckle);
    }

    addShadows(vg);
    attachWithWorldScaleCompensation(torsoHost, vg);
    objects.push(vg);
  }

  // =========================================================================
  // 3. MODULAR BACKPACK / CAPE / RADIO PACK (Mounted on Chest bone)
  // =========================================================================
  if (torsoHost && config.gear && config.gear !== 'none') {
    const bg = new THREE.Group();
    bg.name = `modularBackGear_${config.gear}`;

    if (config.gear === 'tactical_pack') {
      const mainBag = new THREE.Mesh(trackGeo(makeBeveledBox(0.28, 0.38, 0.14, 0.022)), clothMat);
      mainBag.position.set(0, 0.01, fz(-0.22));
      const subPocket = new THREE.Mesh(trackGeo(makeBeveledBox(0.22, 0.16, 0.06, 0.012)), leatherMat);
      subPocket.position.set(0, -0.08, fz(-0.295));
      const topRoll = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.26, 14)), armorMat);
      topRoll.rotation.z = Math.PI * 0.5;
      topRoll.position.set(0, 0.215, fz(-0.215));
      bg.add(mainBag, subPocket, topRoll);
    } else if (config.gear === 'tactical_cape') {
      const capeGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.88, 6, 10));
      const pos = capeGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const drop = (0.44 - y) / 0.88; // 0 at shoulders, 1 at hem
        const flare = 1 + drop * 0.42;
        const ripple = Math.sin(x * 16) * 0.018 * drop;
        const sweep = drop * drop * 0.14;
        pos.setXYZ(i, x * flare, y, (sweep + ripple) * -forwardSign);
      }
      capeGeo.computeVertexNormals();
      const capeMat = trackMat(clothMat.clone());
      capeMat.side = THREE.DoubleSide;
      const cape = new THREE.Mesh(capeGeo, capeMat);
      cape.position.set(0, -0.25, fz(-0.165));
      bg.add(cape);

      for (const side of [-1, 1]) {
        const clasp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.024, 12, 10)), goldMat);
        clasp.position.set(side * 0.14, 0.175, fz(-0.08));
        bg.add(clasp);
      }
    } else if (config.gear === 'radio_pack') {
      const radioBox = new THREE.Mesh(trackGeo(makeBeveledBox(0.24, 0.30, 0.12, 0.016)), armorMat);
      radioBox.position.set(0, 0.02, fz(-0.21));
      const screen = new THREE.Mesh(trackGeo(makeBeveledBox(0.09, 0.045, 0.015, 0.003)), nvgGlowMat);
      screen.position.set(-0.04, 0.10, fz(-0.272));
      const whip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.004, 0.007, 0.62, 8)), leatherMat);
      whip.position.set(0.085, 0.44, fz(-0.20));
      whip.rotation.z = -0.09;
      bg.add(radioBox, screen, whip);
    }

    addShadows(bg);
    attachWithWorldScaleCompensation(torsoHost, bg);
    objects.push(bg);
  }

  return {
    objects,
    dispose: () => {
      for (const obj of objects) obj.removeFromParent();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
