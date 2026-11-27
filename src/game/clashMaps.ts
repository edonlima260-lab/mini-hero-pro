import * as THREE from 'three';
import { CLASH_MAP_HALF } from './constants';
import { ClashMapId } from './types';
import type {
  BushSpot,
  ColliderBox,
  HouseFootprint,
  RoadSegmentDef,
  RoofSurface,
  ShelterBox,
  StairRamp,
} from './world';
import type { MapPoiDef } from './types';

export type ClashBucketKey = 'roads' | 'brick' | 'favelaBrick' | 'cement' | 'iron' | 'glass';

export interface ClashBuilderHelpers {
  addBox: (
    bucket: ClashBucketKey,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: number,
    tileMeters?: number,
  ) => void;
  wlBucket: (
    bucket: ClashBucketKey,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    h: number,
    color: number,
    yBase?: number,
  ) => void;
  addStaircase: (
    x: number,
    y0: number,
    z: number,
    axis: 'x' | 'z',
    dir: 1 | -1,
    width: number,
    rise: number,
    run: number,
    steps: number,
    stepMat?: ClashBucketKey,
    stepColor?: number,
    railColor?: number,
  ) => void;
  buildHouse: (x: number, z: number, plasterTint: number, yBase?: number, forceOneStory?: boolean) => void;
  colliders: ColliderBox[];
  roofs: RoofSurface[];
  stairRamps: StairRamp[];
  shelters: ShelterBox[];
  houses: HouseFootprint[];
  bushes: BushSpot[];
  pois: MapPoiDef[];
  roadSegments: RoadSegmentDef[];
  treePositions: [number, number, number][];
  TL: Record<string, number[][]>;
  PL: { t: number[][]; f: number[][] };
  GR2: number[][];
  SHRUB: number[][];
  FW: number[][];
  FN: number[][];
  worldGroup: THREE.Group;
}

export interface ClashArenaResult {
  spawnA: [number, number, number][];
  spawnB: [number, number, number][];
  buyBarriers: ColliderBox[];
  buyBarrierGroup: THREE.Group;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const hc = (h: number, s2: number, l: number) => new THREE.Color().setHSL(h / 360, s2, l).getHex();

export function buildClashArena(mapId: ClashMapId, ctx: ClashBuilderHelpers): ClashArenaResult {
  const H = CLASH_MAP_HALF; // 82
  const {
    addBox,
    wlBucket,
    addStaircase,
    buildHouse,
    colliders,
    roofs,
    shelters,
    bushes,
    pois,
    roadSegments,
    treePositions,
    TL,
    PL,
    GR2,
    SHRUB,
    FW,
    FN,
    worldGroup,
  } = ctx;

  const addCrateStack = (x: number, z: number, colorA: number, colorB: number, doubleHeight = false) => {
    wlBucket('iron', x - 1.5, z - 1.5, x + 1.5, z + 1.5, doubleHeight ? 3.2 : 1.7, colorA);
    if (doubleHeight) {
      roofs.push({ x1: x - 1.5, z1: z - 1.5, x2: x + 1.5, z2: z + 1.5, topY: 3.2, minY: 2.5 });
    }
    wlBucket('iron', x + 1.7, z - 1.1, x + 3.9, z + 1.1, 1.45, colorB);
  };

  const addShippingContainer = (x: number, z: number, alongZ: boolean, color: number) => {
    const w = alongZ ? 2.8 : 7.6;
    const d = alongZ ? 7.6 : 2.8;
    wlBucket('iron', x - w / 2, z - d / 2, x + w / 2, z + d / 2, 2.9, color);
    // Corrugated trim stripes
    addBox('iron', w + 0.08, 0.22, d + 0.08, x, 2.8, z, 0x1e293b);
    addBox('iron', w + 0.08, 0.18, d + 0.08, x, 0.12, z, 0x1e293b);
    roofs.push({ x1: x - w / 2, z1: z - d / 2, x2: x + w / 2, z2: z + d / 2, topY: 2.92, minY: 2.2 });
  };

  const addFavelaBlock = (x: number, z: number, storyCount: 1 | 2, color: number, rotMirror = 1) => {
    const w = 8.4;
    const d = 7.4;
    const h = storyCount === 2 ? 6.4 : 3.35;
    const t = 0.42;
    const x1 = x - w / 2;
    const x2 = x + w / 2;
    const z1 = z - d / 2;
    const z2 = z + d / 2;
    const brickTint = 0xffffff;
    // Open-front pass-through favela house with side windows & walkable laje
    wlBucket('favelaBrick', x1, z1, x1 + t, z2, h, brickTint);
    wlBucket('favelaBrick', x2 - t, z1, x2, z2, h, brickTint);
    // Back/front doorway walls (leave 2.8m center doorway)
    wlBucket('favelaBrick', x1, z1, x - 1.35, z1 + t, h, color);
    wlBucket('favelaBrick', x + 1.35, z1, x2, z1 + t, h, color);
    addBox('favelaBrick', 2.7, h - 2.6, t, x, 2.6 + (h - 2.6) / 2, z1 + t / 2, color);

    wlBucket('favelaBrick', x1, z2 - t, x - 1.35, z2, h, color);
    wlBucket('favelaBrick', x + 1.35, z2 - t, x2, z2, h, color);
    addBox('favelaBrick', 2.7, h - 2.6, t, x, 2.6 + (h - 2.6) / 2, z2 - t / 2, color);

    // Laje roof slab + parapet
    addBox('cement', w + 0.5, 0.3, d + 0.5, x, h + 0.15, z, 0xc3c8cf);
    const roofTop = h + 0.3;
    roofs.push({ x1: x1 - 0.3, z1: z1 - 0.3, x2: x2 + 0.3, z2: z2 + 0.3, topY: roofTop, minY: h - 0.6 });
    shelters.push({ x1, z1, x2, z2, roofY: roofTop, baseY: 0 });
    addBox('cement', w + 0.5, 0.55, 0.24, x, roofTop + 0.27, z1 - 0.15, 0xb6bcc4);
    addBox('cement', w + 0.5, 0.55, 0.24, x, roofTop + 0.27, z2 + 0.15, 0xb6bcc4);

    // Exterior ramp stairs up to laje
    const sx = rotMirror > 0 ? x2 + 0.9 : x1 - 0.9;
    addStaircase(sx, 0, z - 2.5, 'z', 1, 1.35, roofTop, 4.8, 10, 'cement', 0xbec3c9, 0x334155);
    addBox('cement', 1.6, 0.24, 1.8, sx, roofTop - 0.12, z + 3.1, 0xc3c8cf);
    roofs.push({ x1: sx - 0.8, z1: z + 2.2, x2: sx + 0.8, z2: z + 4.0, topY: roofTop, minY: roofTop - 1.0 });
  };

  const addTree = (x: number, z: number, pineRatio = 0.5) => {
    const s2 = rnd(0.85, 1.25);
    const ry = rnd(0, 6.28);
    colliders.push([x - 0.45, z - 0.45, x + 0.45, z + 0.45, 4]);
    TL.t.push([x, 1.6 * s2, z, s2, s2, s2, ry, hc(rnd(24, 34), 0.35, rnd(0.45, 0.62))]);
    treePositions.push([x, 1.6 * s2, z]);
    if (Math.random() < pineRatio) {
      const gh2 = rnd(106, 138);
      TL.p1.push([x, 3.8 * s2, z, s2, s2, s2, ry, hc(gh2, 0.45, rnd(0.62, 0.78))]);
      TL.p2.push([x, 5.9 * s2, z, s2, s2, s2, ry + 0.7, hc(gh2, 0.45, rnd(0.68, 0.84))]);
      TL.p3.push([x, 7.8 * s2, z, s2, s2, s2, ry + 1.4, hc(gh2, 0.45, rnd(0.72, 0.88))]);
      TL.p4.push([x, 9.6 * s2, z, s2, s2, s2, ry + 2.1, hc(gh2, 0.45, rnd(0.76, 0.92))]);
    } else {
      const gh2 = rnd(90, 126);
      TL.b1.push([x, 4.9 * s2, z, s2, s2 * 0.95, s2, ry, hc(gh2, 0.45, rnd(0.66, 0.84))]);
      TL.b2.push([x + 0.6 * s2, 6.5 * s2, z - 0.3 * s2, s2 * 0.86, s2 * 0.86, s2 * 0.86, ry + 1.1, hc(gh2, 0.45, rnd(0.72, 0.9))]);
    }
  };

  const addPalm = (x: number, z: number) => {
    const s2 = rnd(0.9, 1.25);
    const ry = rnd(0, 6.28);
    colliders.push([x - 0.38, z - 0.38, x + 0.38, z + 0.38, 4]);
    PL.t.push([x, 3.2 * s2, z, s2, s2, s2, ry, hc(rnd(28, 38), 0.3, rnd(0.6, 0.78))]);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.28 + ry;
      PL.f.push([x + Math.cos(a) * 0.28 * s2, 6.35 * s2, z + Math.sin(a) * 0.28 * s2, s2, s2, s2, -a, hc(rnd(95, 125), 0.42, rnd(0.7, 0.88))]);
    }
  };

  const addBushSpot = (x: number, z: number) => {
    bushes.push({ x, z });
    for (const o of [[0, 0], [1.0, 0.5], [-0.9, 0.7]]) {
      TL.bu.push([x + o[0], 0.9, z + o[1], 1.1, 0.88, 1.1, rnd(0, 6), hc(rnd(92, 128), 0.45, rnd(0.62, 0.84))]);
    }
  };

  // Perimeter Boundary Walls / Natural Guardrails around playable arena
  const B = H - 3; // 79
  const wallMatColor = mapId === 'cs_floresta' ? 0x5d4037 : mapId === 'cs_ilha' ? 0xc2b280 : 0x475569;
  wlBucket(mapId === 'cs_favela' ? 'favelaBrick' : 'cement', -B, -B, B, -B + 1.2, 2.8, wallMatColor);
  wlBucket(mapId === 'cs_favela' ? 'favelaBrick' : 'cement', -B, B - 1.2, B, B, 2.8, wallMatColor);
  wlBucket(mapId === 'cs_favela' ? 'favelaBrick' : 'cement', -B, -B, -B + 1.2, B, 2.8, wallMatColor);
  wlBucket(mapId === 'cs_favela' ? 'favelaBrick' : 'cement', B - 1.2, -B, B, B, 2.8, wallMatColor);

  // Spawn Zone Floor Pads (Team A South +60, Team B North -60)
  addBox('roads', 34, 0.08, 12, 0, 0.04, 60, 0x1e293b);
  addBox('roads', 34, 0.08, 12, 0, 0.04, -60, 0x1e293b);
  addBox('iron', 34, 0.1, 0.35, 0, 0.06, 54, 0x38bdf8);
  addBox('iron', 34, 0.1, 0.35, 0, 0.06, -54, 0xef4444);

  // Per-Map Distinct Competitive Architecture
  if (mapId === 'cs_ilha') {
    pois.push(
      { name: 'Praia Sul (Base A)', x: 0, z: 58, major: true },
      { name: 'Torre Farol', x: 0, z: 0, major: true },
      { name: 'Doca Oeste', x: -44, z: 0 },
      { name: 'Contêiner Leste', x: 44, z: 0 },
      { name: 'Praia Norte (Base B)', x: 0, z: -58, major: true },
    );

    // Sandy beach deck overlay & central asphalt pier spine
    addBox('cement', 132, 0.05, 132, 0, 0.02, 0, 0xe7d29d);
    addBox('roads', 14, 0.08, 126, 0, 0.04, 0, 0x525866);
    roadSegments.push({ x1: 0, z1: -62, x2: 0, z2: 62, w: 14 });

    // Central raised lookout deck with ramps from North & South
    addBox('cement', 12, 3.0, 12, 0, 1.5, 0, 0xd4c29a);
    colliders.push([-6, -6, 6, 6, 3.0]);
    roofs.push({ x1: -6, z1: -6, x2: 6, z2: 6, topY: 3.02, minY: 2.3 });
    addBox('iron', 4.4, 0.65, 0.25, -3.7, 3.35, 5.85, 0x334155);
    addBox('iron', 4.4, 0.65, 0.25, 3.7, 3.35, 5.85, 0x334155);
    addBox('iron', 4.4, 0.65, 0.25, -3.7, 3.35, -5.85, 0x334155);
    addBox('iron', 4.4, 0.65, 0.25, 3.7, 3.35, -5.85, 0x334155);
    addStaircase(0, 0, 11.4, 'z', -1, 2.4, 3.02, 5.4, 10, 'cement', 0xc9b88e, 0x1e293b);
    addStaircase(0, 0, -11.4, 'z', 1, 2.4, 3.02, 5.4, 10, 'cement', 0xc9b88e, 0x1e293b);

    // Beach houses on flanks
    buildHouse(-44, 24, 0xf2c97d, 0, true);
    buildHouse(44, -24, 0x8fb8de, 0, true);

    // Shipping containers & crate cover across mid lanes
    addShippingContainer(-24, 0, true, 0xd97706);
    addShippingContainer(24, 0, true, 0x0284c7);
    addShippingContainer(-42, -16, false, 0x0f766e);
    addShippingContainer(42, 16, false, 0xb91c1c);
    addCrateStack(-13, 24, 0x334155, 0xd97706, true);
    addCrateStack(13, -24, 0x334155, 0x0284c7, true);
    addCrateStack(-16, -24, 0x475569, 0xca8a04, false);
    addCrateStack(16, 24, 0x475569, 0xca8a04, false);

    // Palm groves & coastal bushes
    for (const [px, pz] of [
      [-60, 44], [60, 44], [-60, -44], [60, -44],
      [-58, 4], [58, -4], [-30, 42], [30, -42],
      [-32, -40], [32, 40],
    ]) {
      addPalm(px, pz);
    }
    for (const [bx, bz] of [[-18, 8], [18, -8], [-54, -28], [54, 28], [-28, 18], [28, -18]]) {
      addBushSpot(bx, bz);
    }
  } else if (mapId === 'cs_favela') {
    pois.push(
      { name: 'Escadão Sul (Base A)', x: 0, z: 58, major: true },
      { name: 'Laje Central', x: 0, z: 0, major: true },
      { name: 'Beco Oeste', x: -34, z: 0 },
      { name: 'Viela Leste', x: 34, z: 0 },
      { name: 'Mirante Norte (Base B)', x: 0, z: -58, major: true },
    );

    // Alleyway concrete lanes
    addBox('roads', 8, 0.06, 128, 0, 0.03, 0, 0x4b5563);
    addBox('roads', 124, 0.06, 7, 0, 0.03, 0, 0x4b5563);
    addBox('roads', 6, 0.06, 112, -32, 0.03, 0, 0x4b5563);
    addBox('roads', 6, 0.06, 112, 32, 0.03, 0, 0x4b5563);
    roadSegments.push(
      { x1: 0, z1: -64, x2: 0, z2: 64, w: 8 },
      { x1: -62, z1: 0, x2: 62, z2: 0, w: 7 },
    );

    // Asymmetric layered Favela blocks with accessible lajes
    addFavelaBlock(-17, 16, 2, 0xe89b72, 1);
    addFavelaBlock(17, -16, 2, 0x7aa6d6, -1);
    addFavelaBlock(-46, 0, 1, 0xf2c97d, 1);
    addFavelaBlock(46, 0, 1, 0x9ac494, -1);
    addFavelaBlock(-20, -28, 1, 0xd9807a, 1);
    addFavelaBlock(20, 28, 1, 0xe8d5b7, -1);
    addFavelaBlock(-48, 32, 2, 0xf59e0b, 1);
    addFavelaBlock(48, -32, 2, 0x38bdf8, -1);

    // Mid low brick walls & concrete water tanks for peek fights
    wlBucket('favelaBrick', -5, -1.2, -1.5, 1.2, 1.55, 0xffffff);
    wlBucket('favelaBrick', 1.5, -1.2, 5, 1.2, 1.55, 0xffffff);
    wlBucket('cement', -9, 28, -3, 30, 1.45, 0x9ca3af);
    wlBucket('cement', 3, -30, 9, -28, 1.45, 0x9ca3af);
    addCrateStack(0, 12, 0xb45309, 0x475569, false);
    addCrateStack(0, -12, 0xb45309, 0x475569, false);

    for (const [bx, bz] of [[-58, -18], [58, 18], [-28, 44], [28, -44]]) {
      addBushSpot(bx, bz);
    }
    for (const [tx, tz] of [[-64, 52], [64, 52], [-64, -52], [64, -52], [-62, 0], [62, 0]]) {
      addTree(tx, tz, 0.25);
    }
  } else if (mapId === 'cs_cidade') {
    pois.push(
      { name: 'Avenida Sul (Base A)', x: 0, z: 58, major: true },
      { name: 'Praça Central', x: 0, z: 0, major: true },
      { name: 'Galeria Oeste', x: -38, z: 0 },
      { name: 'Comercial Leste', x: 38, z: 0 },
      { name: 'Avenida Norte (Base B)', x: 0, z: -58, major: true },
    );

    // Full urban asphalt grid + crosswalk stripes
    addBox('roads', 142, 0.05, 142, 0, 0.02, 0, 0x2c3138);
    addBox('roads', 0.3, 0.07, 130, 0, 0.04, 0, 0xfacc15);
    addBox('roads', 130, 0.07, 0.3, 0, 0.04, 0, 0xf8fafc);
    roadSegments.push(
      { x1: 0, z1: -65, x2: 0, z2: 65, w: 12 },
      { x1: -65, z1: 0, x2: 65, z2: 0, w: 12 },
    );

    // Sidewalks & Corner Two-Story Buildings (with hinged doors & lajes!)
    addBox('cement', 34, 0.14, 34, 0, 0.07, 0, 0x94a3b8);
    buildHouse(-40, 22, 0xcbd5e1, 0, false);
    buildHouse(40, -22, 0xe2c9a6, 0, false);
    buildHouse(-40, -24, 0xb8c4d6, 0, true);
    buildHouse(40, 24, 0xd9a5a0, 0, true);

    // Central plaza armored monument & glass bus shelters
    wlBucket('cement', -3.2, -3.2, 3.2, 3.2, 2.2, 0x64748b);
    addBox('iron', 2.2, 3.6, 2.2, 0, 3.8, 0, 0x1e293b);
    for (const sx of [-11, 11]) {
      wlBucket('cement', sx - 2.6, -1.0, sx + 2.6, 1.0, 1.5, 0x94a3b8);
      addBox('glass', 4.6, 1.6, 0.12, sx, 2.1, 0, 0x82bde0);
    }

    // Parked city delivery trucks / cargo trailers on flanks
    addShippingContainer(-18, 28, false, 0x334155);
    addShippingContainer(18, -28, false, 0x1d4ed8);
    addCrateStack(-16, -28, 0x475569, 0x94a3b8, false);
    addCrateStack(16, 28, 0x475569, 0x94a3b8, false);

    // Urban planter trees
    for (const [tx, tz] of [[-58, 46], [58, 46], [-58, -46], [58, -46], [-18, 12], [18, -12]]) {
      addTree(tx, tz, 0.15);
    }
  } else if (mapId === 'cs_floresta') {
    pois.push(
      { name: 'Acampamento Sul (Base A)', x: 0, z: 58, major: true },
      { name: 'Clareira Central', x: 0, z: 0, major: true },
      { name: 'Cabana Oeste', x: -38, z: 8 },
      { name: 'Cabana Leste', x: 38, z: -8 },
      { name: 'Acampamento Norte (Base B)', x: 0, z: -58, major: true },
    );

    // Dirt forest trails
    addBox('roads', 7, 0.05, 128, 0, 0.03, 0, 0x6b533b);
    addBox('roads', 110, 0.05, 6, 0, 0.03, 0, 0x6b533b);
    roadSegments.push(
      { x1: 0, z1: -64, x2: 0, z2: 64, w: 7 },
      { x1: -55, z1: 0, x2: 55, z2: 0, w: 6 },
    );

    // Wooden ranger cabins on left and right flanks
    buildHouse(-38, 14, 0x8d6e63, 0, true);
    buildHouse(38, -14, 0x8d6e63, 0, true);

    // Central raised timber watch platform
    addBox('brick', 9, 2.4, 9, 0, 1.2, 0, 0x6d4c41);
    colliders.push([-4.5, -4.5, 4.5, 4.5, 2.4]);
    roofs.push({ x1: -4.5, z1: -4.5, x2: 4.5, z2: 4.5, topY: 2.42, minY: 1.7 });
    addStaircase(0, 0, 9.0, 'z', -1, 2.0, 2.42, 4.5, 8, 'brick', 0x795548, 0x3e2723);
    addStaircase(0, 0, -9.0, 'z', 1, 2.0, 2.42, 4.5, 8, 'brick', 0x795548, 0x3e2723);

    // Granite boulders & thick woodland cover
    const rocks: [number, number, number][] = [
      [-14, 22, 2.1], [14, -22, 2.1], [-18, -16, 1.9], [18, 16, 1.9],
      [-26, 36, 1.8], [26, -36, 1.8], [-54, -26, 2.2], [54, 26, 2.2],
      [-10, 8, 1.4], [10, -8, 1.4],
    ];
    for (const [rx, rz, sc] of rocks) {
      TL.ro.push([rx, 0.55 * sc, rz, sc * 1.4, sc * 1.05, sc * 1.3, rnd(0, 6), 0x7b8288]);
      colliders.push([rx - sc * 1.1, rz - sc * 1.0, rx + sc * 1.1, rz + sc * 1.0, sc * 1.7]);
    }

    // Dense trees & tactical stealth bushes ("matos")
    for (let i = 0; i < 44; i++) {
      const x = rnd(-72, 72);
      const z = rnd(-72, 72);
      if (Math.abs(x) < 9 || Math.abs(z) > 50 || colliders.some((b) => x > b[0] - 2.6 && x < b[2] + 2.6 && z > b[1] - 2.6 && z < b[3] + 2.6)) {
        continue;
      }
      addTree(x, z, 0.72);
    }
    for (const [bx, bz] of [
      [-12, 0], [12, 0], [-22, 24], [22, -24], [-22, -24], [22, 24], [-48, 0], [48, 0], [-14, 38], [14, -38],
    ]) {
      addBushSpot(bx, bz);
    }
  } else {
    // cs_arena — Clock Arena 4v4 (Steel Industrial Yard & Catwalk Tower)
    pois.push(
      { name: 'Doca Sul (Base A)', x: 0, z: 58, major: true },
      { name: 'Torre Clock Arena', x: 0, z: 0, major: true },
      { name: 'Galpão Oeste', x: -42, z: 0 },
      { name: 'Galpão Leste', x: 42, z: 0 },
      { name: 'Doca Norte (Base B)', x: 0, z: -58, major: true },
    );

    addBox('roads', 142, 0.05, 142, 0, 0.02, 0, 0x353b44);
    addBox('cement', 48, 0.08, 48, 0, 0.04, 0, 0x57606b);
    roadSegments.push({ x1: 0, z1: -64, x2: 0, z2: 64, w: 12 });

    // Central steel clocktower deck + elevated catwalk arms
    addBox('iron', 11, 3.6, 11, 0, 1.8, 0, 0x334155);
    colliders.push([-5.5, -5.5, 5.5, 5.5, 3.6]);
    roofs.push({ x1: -5.5, z1: -5.5, x2: 5.5, z2: 5.5, topY: 3.62, minY: 2.8 });
    addBox('cement', 3.4, 9.5, 3.4, 0, 4.75, 0, 0x475569);
    colliders.push([-1.7, -1.7, 1.7, 1.7, 9.5]);
    addBox('iron', 3.6, 1.4, 0.14, 0, 7.6, 1.75, 0xfacc15);
    addBox('iron', 3.6, 1.4, 0.14, 0, 7.6, -1.75, 0xfacc15);
    addStaircase(0, 0, 11.4, 'z', -1, 2.2, 3.62, 5.9, 11, 'iron', 0x475569, 0xf59e0b);
    addStaircase(0, 0, -11.4, 'z', 1, 2.2, 3.62, 5.9, 11, 'iron', 0x475569, 0xf59e0b);

    // Side steel hangars / bunkers
    addShippingContainer(-38, 0, true, 0xb91c1c);
    addShippingContainer(38, 0, true, 0x1d4ed8);
    buildHouse(-44, -26, 0x94a3b8, 0, true);
    buildHouse(44, 26, 0x94a3b8, 0, true);

    addCrateStack(-18, 22, 0x334155, 0xf59e0b, true);
    addCrateStack(18, -22, 0x334155, 0xf59e0b, true);
    addCrateStack(-18, -22, 0x475569, 0x0284c7, false);
    addCrateStack(18, 22, 0x475569, 0x0284c7, false);
    wlBucket('cement', -10, 36, -3.5, 38, 1.6, 0x64748b);
    wlBucket('cement', 3.5, -38, 10, -36, 1.6, 0x64748b);

    for (const [tx, tz] of [[-62, 48], [62, 48], [-62, -48], [62, -48]]) {
      addTree(tx, tz, 0.5);
    }
    for (const [bx, bz] of [[-26, 12], [26, -12], [-26, -12], [26, 12]]) {
      addBushSpot(bx, bz);
    }
  }

  // Dense lush real grass & matos across non-road terrain of the 4v4 arena
  const grassTarget = mapId === 'cs_floresta' ? 1850 : mapId === 'cs_cidade' ? 520 : 1250;
  for (let i = 0, n = 0; i < 6500 && n < grassTarget; i++) {
    const x = rnd(-B + 3, B - 3);
    const z = rnd(-B + 3, B - 3);
    if (mapId === 'cs_cidade' && Math.abs(x) < 55 && Math.abs(z) < 55) continue;
    if (colliders.some((b) => x > b[0] - 0.5 && x < b[2] + 0.5 && z > b[1] - 0.5 && z < b[3] + 0.5)) {
      continue;
    }
    n++;
    const k = rnd(0.75, 1.4);
    GR2.push([x, 0, z, k, k * rnd(0.8, 1.25), k, rnd(0, 6.28), hc(rnd(82, 122), rnd(0.45, 0.65), rnd(0.55, 0.8))]);
    if (n % 4 === 0 && SHRUB.length < 480) {
      const sk = rnd(0.85, 1.5);
      SHRUB.push([x + rnd(-0.4, 0.4), 0, z + rnd(-0.4, 0.4), sk, sk * rnd(0.85, 1.25), sk, rnd(0, 6.28), hc(rnd(88, 126), rnd(0.42, 0.62), rnd(0.52, 0.76))]);
    }
    if (n % 18 === 0) FN.push([x, 0.14, z, rnd(0.8, 1.3), 0.45, rnd(0.8, 1.3), rnd(0, 6), hc(rnd(95, 125), 0.55, rnd(0.24, 0.34))]);
    if (n % 22 === 0) FW.push([x + 0.25, 0.4 * k, z, k * 0.85, k * 0.85, k * 0.85, 0, [0xfff176, 0xffffff, 0xf48fb1, 0xce93d8][n % 4]]);
  }

  // Buy-Phase Translucent Energy Barriers (at z = +42 for Team A and z = -42 for Team B)
  const buyBarrierGroup = new THREE.Group();
  worldGroup.add(buyBarrierGroup);

  const southBarrierCollider: ColliderBox = [-B, 41.2, B, 42.2, 8.0];
  southBarrierCollider.disabled = false;
  colliders.push(southBarrierCollider);

  const northBarrierCollider: ColliderBox = [-B, -42.2, B, -41.2, 8.0];
  northBarrierCollider.disabled = false;
  colliders.push(northBarrierCollider);

  const barrierGeo = new THREE.PlaneGeometry(B * 2, 4.8);
  const southMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const northMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const southMesh = new THREE.Mesh(barrierGeo, southMat);
  southMesh.position.set(0, 2.4, 41.7);
  buyBarrierGroup.add(southMesh);

  const northMesh = new THREE.Mesh(barrierGeo, northMat);
  northMesh.position.set(0, 2.4, -41.7);
  buyBarrierGroup.add(northMesh);

  return {
    spawnA: [
      [-9, 0, 60],
      [-3, 0, 60],
      [3, 0, 60],
      [9, 0, 60],
    ],
    spawnB: [
      [-9, 0, -60],
      [-3, 0, -60],
      [3, 0, -60],
      [9, 0, -60],
    ],
    buyBarriers: [southBarrierCollider, northBarrierCollider],
    buyBarrierGroup,
  };
}
