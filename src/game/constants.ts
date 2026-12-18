import {
  BackpackLevel,
  CharacterLook,
  FriendItem,
  GameFormat,
  GraphicsPreset,
  HudCustomStyle,
  HudLayoutMap,
  HudModuleId,
  HudPresetId,
  HudThemeId,
  KeybindAction,
  KeybindMap,
  LoadoutConfig,
  MapId,
  ModularOutfitConfig,
  ParachuteSkinDef,
  ParticleDensityLevel,
  PlayerInventory,
  RankTierInfo,
  SavedHudSlot,
  SavedHudSlotId,
  VendingShopItemHud,
  WeaponDef,
  WeaponSkinDef,
  WeeklyMissionProgress,
} from './types';
import { PROFILE_AVATARS } from './heroPortraits';

export const TOTAL_MATCH_PLAYERS = 50;
export const CLASH_MATCH_PLAYERS = 8;
export const CLASH_2V2_PLAYERS = 4;
export const CLASH_1V1_PLAYERS = 2;

export function isClashFormat(fmt: string | null | undefined): boolean {
  return fmt === 'clash1v1' || fmt === 'clash2v2' || fmt === 'clash4v4';
}

export function normalizeGameFormat(raw: unknown, fallbackMapId?: string): GameFormat {
  if (raw === 'clash1v1') return 'clash1v1';
  if (raw === 'clash2v2') return 'clash2v2';
  if (raw === 'clash4v4') return 'clash4v4';
  if (raw === 'br') return 'br';
  return typeof fallbackMapId === 'string' && fallbackMapId.startsWith('cs_') ? 'clash4v4' : 'br';
}

export function getClashTeamSize(fmt: GameFormat | string | null | undefined): 1 | 2 | 4 {
  if (fmt === 'clash1v1') return 1;
  return fmt === 'clash2v2' ? 2 : 4;
}

export function getModeTotalPlayers(fmt: GameFormat | string | null | undefined, mapId?: string): number {
  if (fmt === 'clash1v1') return CLASH_1V1_PLAYERS;
  if (fmt === 'clash2v2') return CLASH_2V2_PLAYERS;
  if (fmt === 'clash4v4' || (typeof mapId === 'string' && mapId.startsWith('cs_'))) return CLASH_MATCH_PLAYERS;
  return TOTAL_MATCH_PLAYERS;
}

export function getFormatDisplayLabel(fmt: GameFormat | string | null | undefined): string {
  if (fmt === 'clash1v1') return 'Duelo X1 (1v1)';
  if (fmt === 'clash2v2') return 'Contra Squad 2v2';
  if (fmt === 'clash4v4') return 'Contra Squad 4v4';
  return 'Battle Royale';
}

export const CEO_EMAIL = 'edonlima260@gmail.com';
const CEO_STORAGE_KEY = 'mhp_v2_ceo_verified_email';

export function isCeoVerified(): boolean {
  try {
    return (localStorage.getItem(CEO_STORAGE_KEY) || '').trim().toLowerCase() === CEO_EMAIL;
  } catch {
    return false;
  }
}

export function verifyCeoIdentity(emailInput: string): boolean {
  const clean = emailInput.trim().toLowerCase();
  if (clean !== CEO_EMAIL) return false;
  try {
    localStorage.setItem(CEO_STORAGE_KEY, CEO_EMAIL);
  } catch {
    // ignore
  }
  return true;
}

export function clearCeoVerification(): void {
  try {
    localStorage.removeItem(CEO_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export interface BackpackConfigDef {
  level: BackpackLevel;
  name: string;
  shortName: string;
  maxAmmoPerCaliber: number;
  maxMedkits: number;
  maxGrenades: number;
  maxSmokes: number;
  maxIceWalls: number;
  maxDrones: number;
  hex: number;
  accentHex: number;
  cssColor: string;
}

export const BACKPACK_CONFIGS: Record<BackpackLevel, BackpackConfigDef> = {
  0: {
    level: 0,
    name: 'Sem Mochila',
    shortName: 'Nv.0',
    maxAmmoPerCaliber: 90,
    maxMedkits: 3,
    maxGrenades: 2,
    maxSmokes: 2,
    maxIceWalls: 3,
    maxDrones: 1,
    hex: 0x475569,
    accentHex: 0x94a3b8,
    cssColor: '#94a3b8',
  },
  1: {
    level: 1,
    name: 'Mochila Nv.1 · Recruta',
    shortName: 'Nv.1',
    maxAmmoPerCaliber: 150,
    maxMedkits: 5,
    maxGrenades: 3,
    maxSmokes: 3,
    maxIceWalls: 5,
    maxDrones: 1,
    hex: 0x365314,
    accentHex: 0x4ade80,
    cssColor: '#4ade80',
  },
  2: {
    level: 2,
    name: 'Mochila Nv.2 · Tática',
    shortName: 'Nv.2',
    maxAmmoPerCaliber: 220,
    maxMedkits: 7,
    maxGrenades: 4,
    maxSmokes: 4,
    maxIceWalls: 7,
    maxDrones: 2,
    hex: 0x1e3a5f,
    accentHex: 0x38bdf8,
    cssColor: '#38bdf8',
  },
  3: {
    level: 3,
    name: 'Mochila Nv.3 · Vanguarda',
    shortName: 'Nv.3',
    maxAmmoPerCaliber: 300,
    maxMedkits: 9,
    maxGrenades: 5,
    maxSmokes: 5,
    maxIceWalls: 9,
    maxDrones: 2,
    hex: 0x4c1d95,
    accentHex: 0xc084fc,
    cssColor: '#c084fc',
  },
  4: {
    level: 4,
    name: 'Mochila Nv.4 · Apex Mk',
    shortName: 'Nv.4',
    maxAmmoPerCaliber: 420,
    maxMedkits: 12,
    maxGrenades: 7,
    maxSmokes: 7,
    maxIceWalls: 11,
    maxDrones: 3,
    hex: 0x991b1b,
    accentHex: 0xfbbf24,
    cssColor: '#fbbf24',
  },
  5: {
    level: 5,
    name: 'Mochila Nv.5 · Titânio Supremo',
    shortName: 'Nv.5',
    maxAmmoPerCaliber: 600,
    maxMedkits: 15,
    maxGrenades: 9,
    maxSmokes: 9,
    maxIceWalls: 14,
    maxDrones: 3,
    hex: 0x111827,
    accentHex: 0xf43f5e,
    cssColor: '#f43f5e',
  },
};

export interface TacticalLootThemeDef {
  id: number;
  label: string;
  primaryHex: number;
  secondaryHex: number;
  glowHex: number;
  cssPrimary: string;
  cssAccent: string;
  emblemText: string;
}

export const TACTICAL_LOOT_THEMES: TacticalLootThemeDef[] = [
  {
    id: 0,
    label: 'CARMESIM APEX',
    primaryHex: 0x991b1b,
    secondaryHex: 0xfbbf24,
    glowHex: 0x38bdf8,
    cssPrimary: '#991b1b',
    cssAccent: '#fbbf24',
    emblemText: 'APEX',
  },
  {
    id: 1,
    label: 'ESCUDO AZUL',
    primaryHex: 0x1d4ed8,
    secondaryHex: 0xdc2626,
    glowHex: 0x93c5fd,
    cssPrimary: '#1d4ed8',
    cssAccent: '#60a5fa',
    emblemText: 'AEGIS',
  },
  {
    id: 2,
    label: 'PLASMA VIOLETA',
    primaryHex: 0x1f1235,
    secondaryHex: 0xa855f7,
    glowHex: 0xc084fc,
    cssPrimary: '#4c1d95',
    cssAccent: '#c084fc',
    emblemText: 'VOID',
  },
  {
    id: 3,
    label: 'TITÂNIO ÁRTICO',
    primaryHex: 0x1e293b,
    secondaryHex: 0xe2e8f0,
    glowHex: 0x38bdf8,
    cssPrimary: '#1e293b',
    cssAccent: '#38bdf8',
    emblemText: 'TITAN',
  },
  {
    id: 4,
    label: 'BIO TÓXICO',
    primaryHex: 0x14532d,
    secondaryHex: 0x4ade80,
    glowHex: 0x22c55e,
    cssPrimary: '#14532d',
    cssAccent: '#4ade80',
    emblemText: 'BIO',
  },
];

export interface MapMeta {
  id: MapId;
  name: string;
  subtitle: string;
  badge: string;
  accent: string;
}

export const MAP_LIST: MapMeta[] = [
  {
    id: 'a_ilha',
    name: 'A Ilha',
    subtitle: 'Cidade · Favelas · Floresta & Serra · Porto c/ Galpões · 6 Piers · Ponte Suspensa',
    badge: 'NOVO · RANK & CLÁSSICO',
    accent: '#10b981',
  },
  {
    id: 'ilha_tropical',
    name: 'Ilha Tropical',
    subtitle: 'Casas c/ Muros, Móveis & Vidros · Rio · Ponte',
    badge: 'RANK & CLÁSSICO',
    accent: '#14b8a6',
  },
];

export const CLASH_MAP_LIST: MapMeta[] = [
  {
    id: 'a_ilha',
    name: 'A Ilha (1v1 / 2v2 / 4v4)',
    subtitle: 'Cidade · Favelas · Porto Industrial · 6 Piers · Ilha da Ponte',
    badge: 'A ILHA',
    accent: '#10b981',
  },
  {
    id: 'ilha_tropical',
    name: 'Ilha Tropical (1v1 / 2v2 / 4v4)',
    subtitle: 'Vila Oeste · Ponte Central · Vila Leste · Foz do Rio',
    badge: 'ILHA TROPICAL',
    accent: '#14b8a6',
  },
  {
    id: 'cs_ilha',
    name: 'Ilha Arena',
    subtitle: 'Praia · Contêineres · Doca · Torre Central',
    badge: 'ARENA COSTEIRA',
    accent: '#06b6d4',
  },
  {
    id: 'cs_favela',
    name: 'Favela Arena',
    subtitle: 'Becos · Lajes · Tijolo Baiano · Mirante',
    badge: 'COMUNIDADE',
    accent: '#f97316',
  },
  {
    id: 'cs_cidade',
    name: 'Cidade Arena',
    subtitle: 'Avenida · Lojas · Ônibus Blindado · Praça',
    badge: 'URBANO',
    accent: '#3b82f6',
  },
  {
    id: 'cs_floresta',
    name: 'Floresta Arena',
    subtitle: 'Pinheiros · Rochas · Cabanas · Neblina',
    badge: 'SELVA TÁTICA',
    accent: '#22c55e',
  },
  {
    id: 'cs_arena',
    name: 'Clock Arena',
    subtitle: 'Galpão Bermuda · Passarelas · Torres',
    badge: 'CLÁSSICO FF',
    accent: '#ef4444',
  },
];

export const ALL_MAP_IDS: MapId[] = [
  'a_ilha',
  'ilha_tropical',
  'cs_ilha',
  'cs_favela',
  'cs_cidade',
  'cs_floresta',
  'cs_arena',
];

export function isClashMapId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith('cs_');
}

export function isLargeIslandMapId(id: string | null | undefined): boolean {
  return id === 'a_ilha' || id === 'ilha_tropical';
}

export function getMapMeta(id: MapId): MapMeta {
  return [...MAP_LIST, ...CLASH_MAP_LIST].find((m) => m.id === id) || MAP_LIST[0];
}

export function normalizeMapId(raw: unknown): MapId {
  if (typeof raw === 'string' && (ALL_MAP_IDS as string[]).includes(raw)) {
    return raw as MapId;
  }
  return 'a_ilha';
}

export const MAP_HALF = 700;
export const CLASH_MAP_HALF = 82;

export interface ClashShopItemDef {
  id: string;
  category: 'weapon' | 'armor' | 'gear';
  name: string;
  detail: string;
  price: number;
  weaponIndex?: number;
  armorAmount?: number;
  medkits?: number;
  frags?: number;
  smokes?: number;
  iceWalls?: number;
  silencer?: boolean;
  drones?: number;
}

export const CLASH_SHOP_ITEMS: ClashShopItemDef[] = [
  { id: 'cw_g18c', category: 'weapon', weaponIndex: 4, name: 'Glock 18C', detail: '9mm · 16 dano · Pistola Full-Auto', price: 400 },
  { id: 'cw_mk23', category: 'weapon', weaponIndex: 12, name: 'MK23 SOCOM', detail: '.50 AE · 54 dano · Pistola Tática', price: 480 },
  { id: 'cw_ksg12', category: 'weapon', weaponIndex: 14, name: 'KSG-12', detail: '12 ga · 20x8 dano · Doze Bullpup', price: 1050 },
  { id: 'cw_mp7', category: 'weapon', weaponIndex: 3, name: 'MP7A1', detail: '9mm · 15 dano · PDW Alta Cadência', price: 850 },
  { id: 'cw_evo3', category: 'weapon', weaponIndex: 13, name: 'Scorpion EVO 3', detail: '9mm · 16 dano · SMG Tática', price: 980 },
  { id: 'cw_p90', category: 'weapon', weaponIndex: 9, name: 'FN P90', detail: '9mm · 15 dano · Carregador 50 tiros', price: 1180 },
  { id: 'cw_m4shot', category: 'weapon', weaponIndex: 5, name: 'Benelli M4', detail: '12 ga · 18x7 dano · Doze USMC', price: 1250 },
  { id: 'cw_aa12', category: 'weapon', weaponIndex: 10, name: 'AA-12', detail: '12 ga · 15x6 dano · Doze Automática', price: 1450 },
  { id: 'cw_mcx', category: 'weapon', weaponIndex: 1, name: 'SIG MCX (M13)', detail: '5.56mm · 19 dano · Cadência rápida', price: 1450 },
  { id: 'cw_hk416', category: 'weapon', weaponIndex: 0, name: 'HK416A5', detail: '5.56mm · 21 dano · Fuzil SpecOps', price: 1550 },
  { id: 'cw_asval', category: 'weapon', weaponIndex: 7, name: 'AS VAL', detail: '7.62mm · 23 dano · Supressor Integrado', price: 1750 },
  { id: 'cw_parafal', category: 'weapon', weaponIndex: 2, name: 'ParaFAL 7.62', detail: '7.62mm · 28 dano · Alto Impacto', price: 1900 },
  { id: 'cw_m249', category: 'weapon', weaponIndex: 8, name: 'M249 SAW', detail: '5.56mm · 20 dano · LMG 100 tiros', price: 2150 },
  { id: 'cw_pkm', category: 'weapon', weaponIndex: 17, name: 'PKM Pecheneg', detail: '7.62mm · 26 dano · LMG Pesada 80 tiros', price: 2250 },
  { id: 'cw_mk14', category: 'weapon', weaponIndex: 16, name: 'Mk14 EBR', detail: '7.62mm · 56 dano · DMR Tática', price: 2200 },
  { id: 'cw_svd', category: 'weapon', weaponIndex: 15, name: 'SVD Dragunov', detail: '7.62mm · 64 dano · DMR Semi-Auto', price: 2350 },
  { id: 'cw_cheytac', category: 'weapon', weaponIndex: 6, name: 'CheyTac M200', detail: '.338 · 124 dano · Sniper Precisão', price: 2650 },
  { id: 'cw_mrad', category: 'weapon', weaponIndex: 11, name: 'Barrett MRAD', detail: '.338 · 146 dano · Sniper Antimaterial', price: 2950 },
  { id: 'cg_armor1', category: 'armor', armorAmount: 65, name: 'Colete Nv.2', detail: '65 pts de blindagem tática', price: 450 },
  { id: 'cg_armor2', category: 'armor', armorAmount: 100, name: 'Colete Nv.3', detail: '100 pts de blindagem completa', price: 800 },
  { id: 'cg_ice', category: 'gear', iceWalls: 2, name: '2x Parede de Gelo', detail: 'Cobertura instantânea em trocações', price: 400 },
  { id: 'cg_medkit', category: 'gear', medkits: 2, name: '2x Kit Médico', detail: 'Recupera +50 HP cada uso', price: 350 },
  { id: 'cg_frag', category: 'gear', frags: 1, name: 'Granada Explosiva', detail: 'Explosão tática de alto dano', price: 350 },
  { id: 'cg_smoke', category: 'gear', smokes: 1, name: 'Granada de Fumaça', detail: 'Cortina de fumaça para avançar', price: 250 },
  { id: 'cg_silencer', category: 'gear', silencer: true, name: 'Supressor SOCOM QDC', detail: 'Titânio estriado · Som subsônico e furtivo', price: 450 },
  { id: 'cg_drone', category: 'gear', drones: 1, name: 'Drone Tático', detail: 'Revela os 4 inimigos no radar', price: 650 },
];

export const BASE_CHARACTERS: CharacterLook[] = [
  { n: 'Kael', subtitle: 'Operador Humano 3D', glbModel: '/models/heroes/lobo_alfa.glb?v=human2026', accentHex: '#f59e0b', s: 0xd49c7a, t: 0x3b261c, p: 0x2b332c, h: 0x281e17 },
  { n: 'Luna', subtitle: 'Comandante Humana 3D', glbModel: '/models/heroes/jenny_comandante.glb?v=human2026', accentHex: '#f59e0b', s: 0xe6b493, t: 0x4b382a, p: 0x2d241e, h: 0x3a2416 },
  { n: 'Rex', subtitle: 'Urbano Streetwear 3D', glbModel: '/models/heroes/sombra_urbana.glb?v=human2026', accentHex: '#ef4444', s: 0xdca785, t: 0x181a22, p: 0x1a1d24, h: 0x181618 },
  { n: 'Zara', subtitle: 'Agente Humana 3D', glbModel: '/models/heroes/agente_urbana.glb?v=human2026', accentHex: '#f43f5e', s: 0xe2af90, t: 0x231a18, p: 0x242c38, h: 0x2a1a14 },
];

export const BOT_NAMES = [
  'Tigre', 'Falcão', 'Sombra', 'Raio', 'Lobo', 'Cobra', 'Fênix', 'Titan',
  'Neon', 'Vortex', 'Pantera', 'Rocha', 'Zumbi', 'Ninja', 'Bravo', 'Spectre',
  'Águia', 'Corvo', 'Viper', 'Jaguara', 'Trovão', 'Relíquia', 'Brutus', 'Atirador',
  'KobraBR', 'Sargento', 'Cacique', 'Furacão', 'Mamba', 'Fantasma', 'OuroFino', 'Nômade',
  'Dardo', 'Gavião', 'Escorpião', 'Puma', 'Guardião', 'Raptor', 'Kodiak', 'Valkiria',
  'Centauro', 'Draco', 'Alvorada', 'Spartano', 'Lince', 'Tempestade', 'Mercenário', 'Sentinela',
  'Arqueiro', 'Comandante', 'Fúria', 'Impacto', 'Ciclone', 'Vanguarda',
];

export const WEAPONS: WeaponDef[] = [
  { id: 0, n: 'HK416A5', at: '5.56mm', rate: 0.084, dmg: 21, mag: 30, pel: 1, sp: 0.0040, rng: 152, auto: true, rl: 1.42, zoom: 48, slot: 0, color: 0x38bdf8 },
  { id: 1, n: 'SIG MCX', at: '5.56mm', rate: 0.074, dmg: 19, mag: 30, pel: 1, sp: 0.0038, rng: 144, auto: true, rl: 1.38, zoom: 48, slot: 0, color: 0x22d3ee },
  { id: 2, n: 'ParaFAL 7.62', at: '7.62mm', rate: 0.102, dmg: 28, mag: 25, pel: 1, sp: 0.0056, rng: 162, auto: true, rl: 1.65, zoom: 46, slot: 0, color: 0xf59e0b },
  { id: 3, n: 'MP7A1', at: '9mm', rate: 0.056, dmg: 15, mag: 40, pel: 1, sp: 0.0058, rng: 88, auto: true, rl: 1.18, zoom: 54, slot: 0, color: 0x4ade80 },
  { id: 4, n: 'Glock 18C', at: '9mm', rate: 0.072, dmg: 16, mag: 20, pel: 1, sp: 0.0068, rng: 75, auto: true, rl: 1.12, zoom: 55, slot: 1, color: 0x60a5fa },
  { id: 5, n: 'Benelli M4', at: '12 ga', rate: 0.56, dmg: 18, mag: 7, pel: 7, sp: 0.042, rng: 42, auto: false, rl: 1.75, zoom: 55, slot: 1, color: 0xef4444 },
  { id: 6, n: 'CheyTac M200', at: '.338', rate: 1.18, dmg: 124, mag: 5, pel: 1, sp: 0.0007, rng: 265, auto: false, rl: 2.0, zoom: 19, slot: 2, color: 0xfacc15 },
  { id: 7, n: 'AS VAL', at: '7.62mm', rate: 0.068, dmg: 23, mag: 25, pel: 1, sp: 0.0036, rng: 132, auto: true, rl: 1.40, zoom: 48, slot: 0, color: 0x10b981 },
  { id: 8, n: 'M249 SAW', at: '5.56mm', rate: 0.078, dmg: 20, mag: 100, pel: 1, sp: 0.0054, rng: 152, auto: true, rl: 2.35, zoom: 48, slot: 0, color: 0xf97316 },
  { id: 9, n: 'FN P90', at: '9mm', rate: 0.052, dmg: 15, mag: 50, pel: 1, sp: 0.0054, rng: 86, auto: true, rl: 1.42, zoom: 54, slot: 0, color: 0x06b6d4 },
  { id: 10, n: 'AA-12', at: '12 ga', rate: 0.26, dmg: 15, mag: 12, pel: 6, sp: 0.048, rng: 38, auto: true, rl: 1.95, zoom: 55, slot: 1, color: 0xf43f5e },
  { id: 11, n: 'Barrett MRAD', at: '.338', rate: 1.28, dmg: 146, mag: 5, pel: 1, sp: 0.0005, rng: 285, auto: false, rl: 2.15, zoom: 17, slot: 2, color: 0xeab308 },
  { id: 12, n: 'MK23 SOCOM', at: '.50 AE', rate: 0.30, dmg: 54, mag: 10, pel: 1, sp: 0.0026, rng: 112, auto: false, rl: 1.32, zoom: 54, slot: 1, color: 0x94a3b8 },
  { id: 13, n: 'Scorpion EVO 3', at: '9mm', rate: 0.060, dmg: 16, mag: 32, pel: 1, sp: 0.0050, rng: 90, auto: true, rl: 1.24, zoom: 52, slot: 0, color: 0x38bdf8 },
  { id: 14, n: 'KSG-12', at: '12 ga', rate: 0.48, dmg: 20, mag: 8, pel: 8, sp: 0.044, rng: 36, auto: false, rl: 1.65, zoom: 55, slot: 1, color: 0xd97706 },
  { id: 15, n: 'SVD Dragunov', at: '7.62mm', rate: 0.36, dmg: 64, mag: 10, pel: 1, sp: 0.0014, rng: 228, auto: false, rl: 1.75, zoom: 24, slot: 2, color: 0xb45309 },
  { id: 16, n: 'Mk14 EBR', at: '7.62mm', rate: 0.28, dmg: 56, mag: 15, pel: 1, sp: 0.0018, rng: 212, auto: false, rl: 1.68, zoom: 26, slot: 2, color: 0x64748b },
  { id: 17, n: 'PKM Pecheneg', at: '7.62mm', rate: 0.092, dmg: 26, mag: 80, pel: 1, sp: 0.0060, rng: 158, auto: true, rl: 2.55, zoom: 48, slot: 0, color: 0xc084fc },
];

export function isShotgunWeapon(w: number): boolean {
  return w === 5 || w === 10 || w === 14;
}

export function isSniperWeapon(w: number): boolean {
  return w === 6 || w === 11 || w === 15 || w === 16;
}

export function isSidearmPistolWeapon(w: number): boolean {
  return w === 4 || w === 12;
}

export function isBullpupWeapon(w: number): boolean {
  return w === 9 || w === 14;
}

export function isLmgWeapon(w: number): boolean {
  return w === 8 || w === 17;
}

export function isIntegrallySuppressedWeapon(w: number): boolean {
  return w === 7; // AS VAL — supressor integrado de fábrica
}

export function canWeaponUseScope(w: number): boolean {
  return w >= 0 && (WEAPONS[w]?.slot === 0 || isSniperWeapon(w));
}

export function canWeaponUseSilencer(w: number): boolean {
  return w >= 0 && !isShotgunWeapon(w) && !isIntegrallySuppressedWeapon(w);
}

export type AmmoCaliber = '5.56mm' | '7.62mm' | '9mm' | '.50 AE' | '12 ga' | '.338';

export interface AmmoTypeDef {
  caliber: AmmoCaliber;
  label: string;
  weaponsLabel: string;
  amount: number;
  color: number;
  accent: number;
}

export const AMMO_TYPES: Record<AmmoCaliber, AmmoTypeDef> = {
  '5.56mm': {
    caliber: '5.56mm',
    label: '5.56mm NATO',
    weaponsLabel: 'HK416A5 · SIG MCX · M249 SAW',
    amount: 36,
    color: 0x3b7a3e,
    accent: 0x86efac,
  },
  '7.62mm': {
    caliber: '7.62mm',
    label: '7.62mm Tático',
    weaponsLabel: 'ParaFAL · AS VAL · PKM · SVD · Mk14',
    amount: 32,
    color: 0x9a5418,
    accent: 0xfcd34d,
  },
  '9mm': {
    caliber: '9mm',
    label: '9mm / 5.7mm PDW',
    weaponsLabel: 'MP7A1 · FN P90 · EVO 3 · Glock 18C',
    amount: 40,
    color: 0x1d6ea8,
    accent: 0x7dd3fc,
  },
  '.50 AE': {
    caliber: '.50 AE',
    label: '.45 / .50 SOCOM',
    weaponsLabel: 'MK23 SOCOM Tática',
    amount: 16,
    color: 0xb45309,
    accent: 0xfde68a,
  },
  '12 ga': {
    caliber: '12 ga',
    label: 'Cartuchos 12 ga',
    weaponsLabel: 'Benelli M4 · AA-12 · KSG-12',
    amount: 16,
    color: 0x991b1b,
    accent: 0xfca5a5,
  },
  '.338': {
    caliber: '.338',
    label: '.338 / .408 Magnum',
    weaponsLabel: 'CheyTac M200 · Barrett MRAD',
    amount: 10,
    color: 0x854d0e,
    accent: 0xfef08a,
  },
};

export const AMMO_CALIBERS: AmmoCaliber[] = ['5.56mm', '7.62mm', '9mm', '.50 AE', '12 ga', '.338'];

export function getWeaponCaliber(weaponIndex: number): AmmoCaliber {
  return (WEAPONS[weaponIndex]?.at as AmmoCaliber) || '5.56mm';
}

export const GUN_DIMENSIONS: [number, number, number, number][] = [
  [1.04, 1.02, 1, 0],  // 0 HK416A5
  [0.98, 1.04, 1, 0],  // 1 SIG MCX
  [1.16, 1.02, 1, 0],  // 2 ParaFAL 7.62
  [0.64, 1.06, 1, 0],  // 3 MP7A1
  [0.48, 1.18, 0, 0],  // 4 Glock 18C
  [1.06, 0.34, 1, 0],  // 5 Benelli M4
  [1.56, 1.04, 1, 1],  // 6 CheyTac M200
  [1.08, 1.02, 1, 0],  // 7 AS VAL (Integrated Suppressor)
  [1.24, 1.18, 1, 0],  // 8 M249 SAW (LMG)
  [0.72, 0.35, 1, 0],  // 9 FN P90 (Top Mag Bullpup)
  [1.08, 0.96, 1, 0],  // 10 AA-12 (Drum Shotgun)
  [1.68, 1.14, 1, 1],  // 11 Barrett MRAD
  [0.54, 1.05, 0, 0],  // 12 MK23 SOCOM
  [0.74, 1.08, 1, 0],  // 13 Scorpion EVO 3
  [0.86, 0.28, 1, 0],  // 14 KSG-12 (Dual-Tube Bullpup)
  [1.46, 0.96, 1, 1],  // 15 SVD Dragunov (DMR)
  [1.36, 1.02, 1, 1],  // 16 Mk14 EBR (DMR)
  [1.34, 1.24, 1, 0],  // 17 PKM Pecheneg (Heavy LMG)
];

export interface WeaponDefaultProfile {
  receiverFinish: WeaponSkinDef['finish'];
  receiverHex: number;
  receiverMetal: number;
  furnitureFinish: WeaponSkinDef['finish'];
  furnitureHex: number;
  furnitureMetal: number;
  gripUsesFurniture?: boolean;
}

// Per-weapon authentic Special Forces military finishes (Cerakote, FDE, Carbon, Brushed Steel, Walnut)
export const WEAPON_DEFAULT_PROFILES: WeaponDefaultProfile[] = [
  { receiverFinish: 'matte', receiverHex: 0x242a33, receiverMetal: 0.78, furnitureFinish: 'fde', furnitureHex: 0x8d7b60, furnitureMetal: 0.16 }, // 0 HK416A5
  { receiverFinish: 'fde', receiverHex: 0x9b8361, receiverMetal: 0.42, furnitureFinish: 'matte', furnitureHex: 0x22272f, furnitureMetal: 0.15 }, // 1 SIG MCX Spear
  { receiverFinish: 'matte', receiverHex: 0x2a3038, receiverMetal: 0.82, furnitureFinish: 'matte', furnitureHex: 0x1d2229, furnitureMetal: 0.14 }, // 2 ParaFAL 7.62
  { receiverFinish: 'matte', receiverHex: 0x232830, receiverMetal: 0.72, furnitureFinish: 'carbon', furnitureHex: 0x2c333e, furnitureMetal: 0.22 }, // 3 MP7A1
  { receiverFinish: 'matte', receiverHex: 0x1e242c, receiverMetal: 0.80, furnitureFinish: 'matte', furnitureHex: 0x2b313a, furnitureMetal: 0.14 }, // 4 Glock 18C
  { receiverFinish: 'matte', receiverHex: 0x262c34, receiverMetal: 0.84, furnitureFinish: 'matte', furnitureHex: 0x1c2128, furnitureMetal: 0.16 }, // 5 Benelli M4
  { receiverFinish: 'fde', receiverHex: 0xa68d67, receiverMetal: 0.45, furnitureFinish: 'matte', furnitureHex: 0x20252d, furnitureMetal: 0.55 }, // 6 CheyTac M200
  { receiverFinish: 'matte', receiverHex: 0x1f252d, receiverMetal: 0.84, furnitureFinish: 'matte', furnitureHex: 0x2d343e, furnitureMetal: 0.22 }, // 7 AS VAL
  { receiverFinish: 'matte', receiverHex: 0x2f3640, receiverMetal: 0.86, furnitureFinish: 'camo', furnitureHex: 0x4b563a, furnitureMetal: 0.18 }, // 8 M249 SAW
  { receiverFinish: 'carbon', receiverHex: 0x1e232b, receiverMetal: 0.52, furnitureFinish: 'matte', furnitureHex: 0x2d343f, furnitureMetal: 0.16 }, // 9 FN P90
  { receiverFinish: 'matte', receiverHex: 0x343c47, receiverMetal: 0.76, furnitureFinish: 'matte', furnitureHex: 0x21262e, furnitureMetal: 0.18 }, // 10 AA-12
  { receiverFinish: 'matte', receiverHex: 0x3b424d, receiverMetal: 0.88, furnitureFinish: 'fde', furnitureHex: 0x9c8664, furnitureMetal: 0.22 }, // 11 Barrett MRAD
  { receiverFinish: 'chrome', receiverHex: 0x9da7b4, receiverMetal: 0.90, furnitureFinish: 'matte', furnitureHex: 0x232830, furnitureMetal: 0.18 }, // 12 MK23 SOCOM
  { receiverFinish: 'matte', receiverHex: 0x282f39, receiverMetal: 0.70, furnitureFinish: 'matte', furnitureHex: 0x3b4452, furnitureMetal: 0.18 }, // 13 Scorpion EVO 3
  { receiverFinish: 'matte', receiverHex: 0x2a313b, receiverMetal: 0.78, furnitureFinish: 'fde', furnitureHex: 0x8b7454, furnitureMetal: 0.14 }, // 14 KSG-12
  { receiverFinish: 'matte', receiverHex: 0x2b313a, receiverMetal: 0.82, furnitureFinish: 'wood', furnitureHex: 0x8f532c, furnitureMetal: 0.05, gripUsesFurniture: true }, // 15 SVD Dragunov
  { receiverFinish: 'matte', receiverHex: 0x3b434e, receiverMetal: 0.86, furnitureFinish: 'matte', furnitureHex: 0x232830, furnitureMetal: 0.28 }, // 16 Mk14 EBR
  { receiverFinish: 'matte', receiverHex: 0x2c323b, receiverMetal: 0.88, furnitureFinish: 'wood', furnitureHex: 0x7b4726, furnitureMetal: 0.08 }, // 17 PKM Pecheneg
];

// Curated weapon skins per new firearm for ground loot, crates, bots & signature drops
export const WEAPON_CURATED_SKINS: Record<number, number[]> = {
  0: [50, 49, 54, 10, 12, 33, 24],     // HK416A5 (Canção Demoníaca Mítica + Dark Matter)
  1: [51, 55, 9, 35, 10, 30],          // SIG MCX (Estrela da Manhã Mítica + Diamante CODM)
  2: [54, 49, 32, 12, 25, 1],          // ParaFAL 7.62
  3: [52, 49, 37, 10, 11],             // MP7A1 (Cyber Legend Mítica)
  4: [55, 54, 10, 11, 1],              // Glock 18C
  5: [54, 38, 10, 12],                 // Benelli M4
  6: [53, 55, 34, 27, 9, 48],          // CheyTac M200 (Zealot Sombrio Mítica)
  7: [49, 52, 10, 12, 31],             // AS VAL
  8: [50, 54, 12, 9, 29],              // M249 SAW
  9: [52, 55, 10, 26, 22],             // FN P90
  10: [50, 10, 38, 44],                // AA-12
  11: [53, 39, 28, 20, 6],             // Barrett MRAD
  12: [55, 36, 11, 1],                 // MK23 SOCOM
  13: [52, 10, 12, 22],                // Scorpion EVO 3
  14: [54, 9, 10, 45],                 // KSG-12
  15: [51, 8, 4, 42],                  // SVD Dragunov
  16: [51, 11, 10, 43],                // Mk14 EBR
  17: [50, 8, 12, 41],                 // PKM Pecheneg
};

// 29 Operadores Humanos Realistas 3D em GLB (rosto real, olhos 3D, mãos 5 dedos, roupas e calçados modernos)
export const HEROES: Partial<CharacterLook>[] = [
  {
    n: 'Luna Cyber',
    subtitle: 'Streetwear Tech Humana 3D',
    glbModel: '/models/heroes/coelha_cyber.glb?v=human2026',
    accentHex: '#38bdf8',
    s: 0xf4d2bc,
    t: 0xe6edf6,
    p: 0x1e293b,
    h: 0x262938,
    emb: 0x38bdf8,
    glow: 0x38bdf8,
    boot: 0xe6edf6,
    spd: 1.12,
    arm: 25,
    ab: '+12% velocidade · +25 colete · Humano 3D Realista',
  },
  {
    n: 'Titã Vanguarda Exo',
    subtitle: 'Soldado Pesado Humano 3D',
    glbModel: '/models/heroes/tita_mech.glb?v=human2026',
    accentHex: '#f97316',
    s: 0xbd8968,
    t: 0x1f2633,
    p: 0x12161f,
    h: 0x1c1b1d,
    armor: 1,
    emb: 0xf97316,
    glow: 0xf97316,
    boot: 0x1f2228,
    arm: 65,
    spd: 0.96,
    ab: '+65 colete pesado · Braços e rosto humanos 3D',
  },
  {
    n: 'Sombra Urbana',
    subtitle: 'Moletom Streetwear & Tênis 3D',
    glbModel: '/models/heroes/sombra_urbana.glb?v=human2026',
    accentHex: '#ef4444',
    s: 0xdca785,
    t: 0x181a22,
    p: 0x1a1d24,
    h: 0x181618,
    emb: 0xef4444,
    boot: 0x18181b,
    spd: 1.10,
    ice: 2,
    ab: '+10% agilidade urbana · +2 gelos · Humano 3D Realista',
  },
  {
    n: 'Lobo Alfa',
    subtitle: 'Jaqueta Couro & Barba Real 3D',
    glbModel: '/models/heroes/lobo_alfa.glb?v=human2026',
    accentHex: '#f59e0b',
    s: 0xd49c7a,
    t: 0x3b261c,
    p: 0x2b332c,
    h: 0x281e17,
    emb: 0xfbbf24,
    boot: 0x3b261c,
    spd: 1.16,
    regen: 1.6,
    ab: '+16% velocidade · +1.6 HP/s · Humano 3D Realista',
  },
  {
    n: 'Leo Tech',
    subtitle: 'Runner Urbano & Tênis 3D',
    glbModel: '/models/heroes/android_chappie.glb?v=human2026',
    accentHex: '#38bdf8',
    s: 0x8f5d40,
    t: 0xd8e2ee,
    p: 0x263140,
    h: 0x141212,
    emb: 0x38bdf8,
    glow: 0x38bdf8,
    boot: 0xd8e2ee,
    arm: 45,
    spd: 1.05,
    ab: '+45 colete tático · +5% velocidade · Humano 3D Realista',
  },
  {
    n: 'Agente Tóxico',
    subtitle: 'Operador Bio-Tático Humano 3D',
    glbModel: '/models/heroes/agente_toxico.glb?v=human2026',
    accentHex: '#84cc16',
    s: 0xd29e7d,
    t: 0x1e2c22,
    p: 0x121b15,
    h: 0x1f221e,
    emb: 0x84cc16,
    glow: 0x84cc16,
    boot: 0x1b211c,
    regen: 2.4,
    arm: 20,
    ab: 'Regenera 2.4 HP/s · +20 colete · Humano 3D Realista',
  },
  {
    n: 'Jenny Comandante',
    subtitle: 'Boina & Jaqueta Couro 3D',
    glbModel: '/models/heroes/jenny_comandante.glb?v=human2026',
    accentHex: '#b45309',
    s: 0xe6b493,
    t: 0x4b382a,
    p: 0x2d241e,
    h: 0x3a2416,
    emb: 0xfbbf24,
    boot: 0x3d241b,
    arm: 35,
    spd: 1.06,
    ab: '+35 colete tático · +6% cadência · Humana 3D Realista',
  },
  {
    n: 'Jenny Frota Estelar',
    subtitle: 'Capitã Carmesim Humana 3D',
    glbModel: '/models/heroes/jenny_estelar.glb?v=human2026',
    accentHex: '#ef4444',
    s: 0xf0c5a8,
    t: 0x881d30,
    p: 0x242a3a,
    h: 0x161822,
    emb: 0x38bdf8,
    glow: 0x38bdf8,
    boot: 0x1c1e26,
    arm: 30,
    spd: 1.12,
    ab: '+30 escudo tático · +12% agilidade · Humana 3D Realista',
  },
  {
    n: 'Jenny Corsária',
    subtitle: 'Sobretudo Couro & Platinado 3D',
    glbModel: '/models/heroes/jenny_corsaria.glb?v=human2026',
    accentHex: '#a855f7',
    s: 0xefd1bd,
    t: 0x2b1d3d,
    p: 0x21192b,
    h: 0xdbe2ee,
    emb: 0xc084fc,
    glow: 0xc084fc,
    boot: 0x21192b,
    spd: 1.14,
    ice: 3,
    ab: '+14% velocidade · +3 gelos · Humana 3D Realista',
  },
  {
    n: 'Agente Terno Branco',
    subtitle: 'Executivo Blazer & Gravata 3D',
    glbModel: '/models/heroes/agente_terno.glb?v=human2026',
    accentHex: '#e2e8f0',
    s: 0xdfa987,
    t: 0xeff3f8,
    p: 0x4c4f56,
    h: 0x1c1c22,
    emb: 0xdc2626,
    boot: 0x1a1716,
    arm: 40,
    regen: 2.0,
    spd: 1.08,
    ab: '+40 blindagem executiva · +2.0 HP/s · Humano 3D Realista',
  },
  {
    n: 'US Army Ranger',
    subtitle: 'Exército EUA · Operador Humano 3D',
    glbModel: '/models/heroes/lobo_alfa.glb?v=human2026',
    glbTint: { armorHex: 0x5c6443, clothHex: 0x4b5336, accentHex: 0x84cc16 },
    accentHex: '#84cc16',
    s: 0xd49c7a,
    t: 0x5c6443,
    p: 0x4b5336,
    h: 0x281e17,
    boot: 0x7c6546,
    emb: 0xc9a227,
    usArmy: 'ranger',
    arm: 45,
    spd: 1.1,
    ab: '+45 colete OCP · +10% velocidade · Humano 3D Realista',
  },
  {
    n: 'US Delta Force',
    subtitle: 'Forças Especiais SOCOM 3D',
    glbModel: '/models/heroes/swat_bope.glb?v=human2026',
    glbTint: { armorHex: 0x2e373b, clothHex: 0x1f2529, accentHex: 0x38bdf8 },
    accentHex: '#38bdf8',
    s: 0xcf9b78,
    t: 0x262c29,
    p: 0x202523,
    h: 0x181718,
    boot: 0x171413,
    emb: 0x38bdf8,
    usArmy: 'delta',
    arm: 55,
    spd: 1.08,
    ice: 2,
    ab: '+55 blindagem SOCOM · +8% vel · +2 gelos · Humano 3D',
  },
  {
    n: 'US Marine Desert',
    subtitle: 'Fuzileiro Naval Humano 3D',
    glbModel: '/models/heroes/comandante_blindado.glb?v=human2026',
    glbTint: { armorHex: 0xb09664, clothHex: 0x8f794d, accentHex: 0xeab308 },
    accentHex: '#eab308',
    s: 0xc89574,
    t: 0x9c8b68,
    p: 0x8a7958,
    h: 0x2f2e2e,
    boot: 0x8a704c,
    emb: 0xd97706,
    usArmy: 'marine',
    arm: 40,
    regen: 1.8,
    spd: 1.06,
    ab: '+40 colete deserto · +1.8 HP/s · Humano 3D Realista',
  },
  {
    n: 'Sniper Ghillie Floresta',
    subtitle: 'Atirador Camuflagem 3D Humano',
    glbModel: '/models/heroes/sniper_ghillie.glb?v=human2026',
    accentHex: '#22c55e',
    s: 0xcb9774,
    t: 0x374727,
    p: 0x26331b,
    h: 0x2d271e,
    boot: 0x3a2e22,
    arm: 35,
    spd: 1.12,
    ab: 'Manto Ghillie & rosto humano real · +12% vel · +35 colete',
  },
  {
    n: 'Sniper Ghillie Deserto',
    subtitle: 'Atirador Árido Humano 3D',
    glbModel: '/models/heroes/sniper_ghillie.glb?v=human2026',
    glbTint: { armorHex: 0xb09664, clothHex: 0x8f794d, accentHex: 0xf59e0b },
    accentHex: '#f59e0b',
    s: 0xcb9774,
    t: 0x8f7c54,
    p: 0x7d6b47,
    h: 0x2d271e,
    boot: 0x826d4a,
    arm: 35,
    spd: 1.12,
    regen: 1.5,
    ab: 'Ghillie Deserto Humano 3D · +12% vel · +1.5 HP/s',
  },
  {
    n: 'Lucas Urbano',
    subtitle: 'Streetwear Dourado Humano 3D',
    glbModel: '/models/heroes/sombra_urbana.glb?v=human2026',
    glbTint: { armorHex: 0xf59e0b, clothHex: 0x1e293b, accentHex: 0xfacc15 },
    accentHex: '#facc15',
    s: 0xdca785,
    t: 0x1e293b,
    p: 0x181c24,
    h: 0x181618,
    boot: 0x18181b,
    emb: 0xfacc15,
    arm: 35,
    spd: 1.12,
    regen: 1.2,
    ab: '+12% velocidade · +35 colete · +1.2 HP/s · Humano 3D',
  },
  {
    n: 'Nova Striker',
    subtitle: 'Jaqueta Carmesim Humana 3D',
    glbModel: '/models/heroes/piloto_combate.glb?v=human2026',
    glbTint: { armorHex: 0xe11d48, clothHex: 0x1e1b38, accentHex: 0xf43f5e },
    accentHex: '#f43f5e',
    s: 0xd8a280,
    t: 0x1e1b38,
    p: 0x171430,
    h: 0x1f1916,
    armor: 1,
    emb: 0xf43f5e,
    glow: 0xf43f5e,
    boot: 0x1d1a1a,
    arm: 45,
    spd: 1.15,
    regen: 1.5,
    ab: '+15% velocidade · +45 colete · +1.5 HP/s · Humano 3D',
  },
  {
    n: 'Marcus Cyber',
    subtitle: 'Hacker Streetwear Humano 3D',
    glbModel: '/models/heroes/android_chappie.glb?v=human2026',
    glbTint: { armorHex: 0x3b6ea5, clothHex: 0x263140, accentHex: 0x38bdf8 },
    accentHex: '#38bdf8',
    s: 0x8f5d40,
    t: 0x263140,
    p: 0x1e293b,
    h: 0x141212,
    emb: 0x38bdf8,
    glow: 0x38bdf8,
    boot: 0x1c222b,
    arm: 40,
    spd: 1.14,
    ice: 3,
    ab: '+14% agilidade · +40 colete · +3 gelos · Humano 3D',
  },
  {
    n: 'Wrench Shadow',
    subtitle: 'Street Rebelde Humano 3D',
    glbModel: '/models/heroes/sombra_urbana.glb?v=human2026',
    glbTint: { armorHex: 0x27272a, clothHex: 0x18181b, accentHex: 0xef4444 },
    accentHex: '#ef4444',
    s: 0xdca785,
    t: 0x18181b,
    p: 0x27272a,
    h: 0x181618,
    armor: 1,
    emb: 0xef4444,
    glow: 0xef4444,
    boot: 0x18181b,
    arm: 50,
    spd: 1.12,
    regen: 2.2,
    ab: '+12% velocidade · +50 colete · +2.2 HP/s · Humano 3D',
  },
  {
    n: 'Capitão BOPE',
    subtitle: 'Operações Especiais Humano 3D',
    glbModel: '/models/heroes/swat_bope.glb?v=human2026',
    accentHex: '#22c55e',
    s: 0xcf9b78,
    t: 0x181c22,
    p: 0x101318,
    h: 0x181718,
    boot: 0x171413,
    emb: 0x22c55e,
    glow: 0x22c55e,
    arm: 60,
    spd: 1.12,
    ice: 2,
    ab: 'Comandante BOPE rosto real & headset · +60 colete · +12% vel',
  },
  {
    n: 'Espectro Ghillie',
    subtitle: 'Recon Camuflado Humano 3D',
    glbModel: '/models/heroes/sniper_ghillie.glb?v=human2026',
    accentHex: '#84cc16',
    s: 0xcb9774,
    t: 0x374727,
    p: 0x26331b,
    h: 0x2d271e,
    boot: 0x3a2e22,
    emb: 0x84cc16,
    arm: 45,
    spd: 1.14,
    regen: 1.8,
    ab: 'Manto Ghillie & rosto real · +14% vel · +1.8 HP/s · Humano 3D',
  },
  {
    n: 'Valkíria Urbana',
    subtitle: 'Jaqueta Couro & Headset 3D',
    glbModel: '/models/heroes/agente_urbana.glb?v=human2026',
    accentHex: '#f43f5e',
    s: 0xe2af90,
    t: 0x231a18,
    p: 0x242c38,
    h: 0x2a1a14,
    boot: 0x231a18,
    emb: 0xf43f5e,
    glow: 0xf43f5e,
    arm: 50,
    spd: 1.16,
    regen: 1.6,
    ab: 'Jaqueta couro PBR & coldre · +16% agilidade · +50 colete · Humana 3D',
  },
  {
    n: 'Titã Vanguarda',
    subtitle: 'Comandante Veterano Humano 3D',
    glbModel: '/models/heroes/comandante_blindado.glb?v=human2026',
    accentHex: '#f59e0b',
    s: 0xc89574,
    t: 0x2b3036,
    p: 0x1b1e22,
    h: 0x2f2e2e,
    armor: 1,
    boot: 0x2b1e16,
    emb: 0xf59e0b,
    glow: 0xf59e0b,
    arm: 75,
    spd: 1.02,
    ice: 2,
    ab: 'Comandante veterano rosto & braços reais · +75 blindagem · +2 gelos',
  },
  {
    n: 'Falcão Piloto',
    subtitle: 'Jaqueta Bomber Tática Humana 3D',
    glbModel: '/models/heroes/piloto_combate.glb?v=human2026',
    accentHex: '#38bdf8',
    s: 0xd8a280,
    t: 0x1c2430,
    p: 0x111722,
    h: 0x1f1916,
    boot: 0x1d1a1a,
    emb: 0x38bdf8,
    glow: 0x38bdf8,
    arm: 50,
    spd: 1.15,
    regen: 2.0,
    ab: 'Jaqueta bomber & rosto real · +15% vel · +2.0 HP/s · Humano 3D',
  },
  {
    n: 'Comandante Fantasma',
    subtitle: 'Operador Noturno Elite · Humano 3D',
    glbModel: '/models/heroes/agente_terno.glb?v=human2026',
    glbTint: { armorHex: 0x0f172a, clothHex: 0x181c24, accentHex: 0x38bdf8 },
    accentHex: '#38bdf8',
    s: 0xdfa987,
    t: 0x181c24,
    p: 0x11151c,
    h: 0x1c1c22,
    boot: 0x1a1716,
    emb: 0x38bdf8,
    glow: 0x38bdf8,
    arm: 65,
    spd: 1.16,
    regen: 2.2,
    ab: 'Terno tático preto & mãos reais · +65 colete · +16% vel · +2.2 HP/s',
  },
  {
    n: 'Operador Tático',
    subtitle: 'Forças Especiais Humano 3D',
    glbModel: '/models/heroes/lobo_alfa.glb?v=human2026',
    glbTint: { armorHex: 0x5c6443, clothHex: 0x4b5336, accentHex: 0xd97706 },
    accentHex: '#84cc16',
    s: 0xd49c7a,
    t: 0x4b5336,
    p: 0x3d442c,
    h: 0x281e17,
    boot: 0x3b261c,
    emb: 0xd97706,
    usArmy: 'ranger',
    arm: 55,
    spd: 1.14,
    regen: 1.8,
    ab: 'Uniforme tático humano real · +55 colete · +14% vel · +1.8 HP/s',
  },
  {
    n: 'Soldado de Elite Tier 1',
    subtitle: 'Operador Noturno Humano 3D',
    glbModel: '/models/heroes/swat_bope.glb?v=human2026',
    glbTint: { armorHex: 0x39422b, clothHex: 0x2c3322, accentHex: 0x38bdf8 },
    accentHex: '#38bdf8',
    s: 0xcf9b78,
    t: 0x39422b,
    p: 0x2c3322,
    h: 0x181718,
    boot: 0x171413,
    emb: 0x38bdf8,
    glow: 0x22c55e,
    usArmy: 'delta',
    arm: 65,
    spd: 1.12,
    ice: 2,
    ab: 'Operador Tier 1 rosto & barba reais · +65 colete · +12% vel · +2 gelos',
  },
  {
    n: 'Guerreiro Veterano',
    subtitle: 'Couro & Colete Tático Humano 3D',
    glbModel: '/models/heroes/comandante_blindado.glb?v=human2026',
    glbTint: { armorHex: 0x57534e, clothHex: 0x4a2c1a, accentHex: 0xf59e0b },
    accentHex: '#f59e0b',
    s: 0xc89574,
    t: 0x4a2c1a,
    p: 0x362318,
    h: 0x2f2e2e,
    armor: 1,
    boot: 0x2b1e16,
    emb: 0xf59e0b,
    arm: 75,
    spd: 1.06,
    regen: 2.4,
    ab: 'Veterano com braços & rosto humanos reais · +75 blindagem · +2.4 HP/s',
  },
  {
    n: 'Sentinela Sci-Fi',
    subtitle: 'Bomber Tática & Rosto Real 3D',
    glbModel: '/models/heroes/piloto_combate.glb?v=human2026',
    accentHex: '#22d3ee',
    s: 0xd8a280,
    t: 0x1c2430,
    p: 0x111722,
    h: 0x1f1916,
    armor: 1,
    boot: 0x1d1a1a,
    emb: 0x22d3ee,
    glow: 0x22d3ee,
    arm: 60,
    spd: 1.16,
    regen: 2.0,
    ab: 'Operador humano 3D com jaqueta bomber ciano · +60 colete · +16% vel',
  },
  // 5 Novos Operadores Realistas UE5: Pânico (Ghostface) + Operadores CODM
  {
    n: 'Pânico — Ghostface Realista',
    subtitle: 'Máscara Branca & Capa Esfarrapada 3D',
    glbModel: '/models/heroes/swat_bope.glb?v=human2026',
    glbTint: { armorHex: 0x0a0b0f, clothHex: 0x08090d, accentHex: 0xef4444 },
    customHeroStyle: 'panico_ghostface',
    accentHex: '#ef4444',
    s: 0x16181f,
    t: 0x0b0c10,
    p: 0x08090d,
    h: 0x050608,
    boot: 0x0c0d11,
    emb: 0xef4444,
    arm: 58,
    spd: 1.15,
    ice: 2,
    ab: 'Máscara & Capa Realista Pânico com física 3D · +58 colete · +15% vel · +2 gelos',
  },
  {
    n: 'Ghost — Jawbone CODM',
    subtitle: 'Task Force 141 · Caveira & Capa Tática',
    glbModel: '/models/heroes/swat_bope.glb?v=human2026',
    glbTint: { armorHex: 0x141820, clothHex: 0x1b2029, accentHex: 0xe2e8f0 },
    customHeroStyle: 'codm_ghost',
    accentHex: '#e2e8f0',
    s: 0x262930,
    t: 0x191e26,
    p: 0x13171e,
    h: 0x0f1218,
    armor: 1,
    boot: 0x141416,
    emb: 0xe2e8f0,
    arm: 72,
    spd: 1.14,
    ice: 2,
    ab: 'Operador CODM Task Force 141 · Máscara Caveira & Capa Poncho · +72 colete · +14% vel',
  },
  {
    n: 'Capitão Price — TF141',
    subtitle: 'CODM Bravo Six · Boonie & Rádio Tático',
    glbModel: '/models/heroes/comandante_blindado.glb?v=human2026',
    glbTint: { armorHex: 0x4b563c, clothHex: 0x5c533e, accentHex: 0xf59e0b },
    customHeroStyle: 'codm_price',
    accentHex: '#f59e0b',
    s: 0xd4a483,
    t: 0x515940,
    p: 0x4b4333,
    h: 0x3b2a1e,
    armor: 1,
    boot: 0x2f251b,
    emb: 0xf59e0b,
    arm: 80,
    spd: 1.09,
    regen: 2.5,
    ab: 'Líder Bravo Six TF141 · Chapéu Boonie & Colete Pesado · +80 colete · +2.5 HP/s',
  },
  {
    n: 'Krueger — Ceifador CODM',
    subtitle: 'Operador Chimera · Véu Sniper Realista',
    glbModel: '/models/heroes/sniper_ghillie.glb?v=human2026',
    glbTint: { armorHex: 0x282e25, clothHex: 0x363d32, accentHex: 0x84cc16 },
    customHeroStyle: 'codm_krueger',
    accentHex: '#84cc16',
    s: 0x282d25,
    t: 0x30362b,
    p: 0x242921,
    h: 0x1d211b,
    armor: 1,
    boot: 0x1e1d19,
    emb: 0x84cc16,
    arm: 66,
    spd: 1.13,
    ice: 2,
    ab: 'Operador Chimera CODM · Véu Furtivo & Colete Assalto · +66 colete · +13% vel',
  },
  {
    n: 'Spectre — T-3 Mítico CODM',
    subtitle: 'Exoesqueleto Cyber · Visor & Katana Neon',
    glbModel: '/models/heroes/sombra_urbana.glb?v=human2026',
    glbTint: { armorHex: 0x111621, clothHex: 0x171d2c, accentHex: 0x38bdf8 },
    customHeroStyle: 'codm_spectre',
    accentHex: '#38bdf8',
    s: 0x121620,
    t: 0x141b28,
    p: 0x0e131d,
    h: 0x0b0f17,
    armor: 1,
    boot: 0x11151f,
    emb: 0x38bdf8,
    glow: 0xef4444,
    arm: 68,
    spd: 1.18,
    regen: 2.2,
    ab: 'Operador Mítico T-3 CODM · Visor Neon & Katana nas Costas · +68 colete · +18% vel',
  },
  {
    n: 'Soldado Falcão',
    subtitle: 'Operador Tático 3D',
    glbModel: '/models/heroes/mhp_soldado.glb?v=1',
    accentHex: '#84cc16',
    s: 0xc89574,
    t: 0x4b5336,
    p: 0x2c3322,
    h: 0x181718,
    ab: 'Herói 3D novo · visual exclusivo',
  },
  {
    n: 'Astronauta Órbita',
    subtitle: 'Explorador Espacial 3D',
    glbModel: '/models/heroes/mhp_astronauta.glb?v=1',
    accentHex: '#38bdf8',
    s: 0xd8a280,
    t: 0xe5e7eb,
    p: 0xd1d5db,
    h: 0x1f1916,
    ab: 'Herói 3D novo · visual exclusivo',
  },
  {
    n: 'Sapo Street',
    subtitle: 'Streetwear 3D',
    glbModel: '/models/heroes/mhp_sapo.glb?v=1',
    accentHex: '#22c55e',
    s: 0x6b9b37,
    t: 0x9ca3af,
    p: 0x6b7280,
    h: 0x374151,
    ab: 'Herói 3D novo · visual exclusivo',
  },
  {
    n: 'Atleta Maya',
    subtitle: 'Esportista 3D',
    glbModel: '/models/heroes/mhp_atleta.glb?v=1',
    accentHex: '#f43f5e',
    s: 0xd49c7a,
    t: 0xe11d48,
    p: 0x2563eb,
    h: 0x4a2a1a,
    ab: 'Herói 3D novo · visual exclusivo',
  },
  {
    n: 'Treinador Léo',
    subtitle: 'Aventureiro 3D',
    glbModel: '/models/heroes/mhp_treinador.glb?v=1',
    accentHex: '#f59e0b',
    s: 0xe6b493,
    t: 0x1d4e6b,
    p: 0x3b1f1f,
    h: 0x3a2416,
    ab: 'Herói 3D novo · visual exclusivo',
  },
];

export const WEAPON_SKINS: WeaponSkinDef[] = [
  { n: 'Cerakote Padrão', c: 0x22262c, mt: 0.42, em: 0, finish: 'matte', sub: 'Aço Fosco & Polímero SpecOps' },
  { n: 'Titânio Nitreto 24K', c: 0xeab308, mt: 0.94, em: 0x6b4700, finish: 'gold', sub: 'Revestimento PVD Dourado', isGlowing: true, glowColor: 0xfacc15, pulseSpeed: 2.2 },
  { n: 'Trítio NVG Noturno', c: 0x10b981, mt: 0.45, em: 0x10b981, finish: 'neon', sub: 'Mira Fosforescente Tática', isGlowing: true, glowColor: 0x34d399, pulseSpeed: 2.8 },
  { n: 'Anodizado Carmesim CNC', c: 0xd32f2f, mt: 0.72, em: 0x7f1d1d, finish: 'ruby', sub: 'Alumínio Aeronáutico Vermelho', isGlowing: true, glowColor: 0xf87171, pulseSpeed: 2.1 },
  { n: 'Selva OTAN Real', c: 0x556b2f, mt: 0.16, em: 0, finish: 'camo', sub: 'Pintura Fosca Woodland' },
  { n: 'Crio-Nitrogênio Tático', c: 0x67e8f9, mt: 0.86, em: 0x06b6d4, finish: 'ice', sub: 'Cano Refrigerado & Névoa 3D', isGlowing: true, glowColor: 0x67e8f9, pulseSpeed: 2.7, effectType: 'frost_crystals', trailColor: 0xa5f3fc, muzzleColor: 0x22d3ee, effectLabel: 'Crio-Ops' },
  { n: 'Platina Lapidada SpecOps', c: 0xdbeafe, mt: 0.98, em: 0x60a5fa, finish: 'diamond', sub: 'Aço Espelhado & Brilho 4K', isGlowing: true, glowColor: 0xe0f2fe, pulseSpeed: 3.1, effectType: 'diamond_sparkle', trailColor: 0xe0f2fe, muzzleColor: 0xbae6fd, effectLabel: 'Platina 4K' },
  { n: 'Obsidiana Gravada CNC', c: 0x3b0764, mt: 0.88, em: 0xc026d3, finish: 'dragon', sub: 'Gravura Tática & Fibra Neon', isGlowing: true, glowColor: 0xe879f9, pulseSpeed: 3.3, effectType: 'dragon_lights', trailColor: 0xe879f9, muzzleColor: 0xd946ef, effectLabel: 'Master CNC' },
  { n: 'Nogueira Militar', c: 0x8b4c26, mt: 0.24, em: 0, finish: 'wood', sub: 'Coronha Madeira & Aço Oxidado' },
  { n: 'Coyote Tan FDE', c: 0xb89c72, mt: 0.22, em: 0, finish: 'fde', sub: 'Flat Dark Earth Forças Especiais' },
  { n: 'Kevlar Carbono 3K', c: 0x1d222b, mt: 0.62, em: 0, finish: 'carbon', sub: 'Fibra Balística Anti-Reflexo' },
  { n: 'Aço Inox Usinado', c: 0xd1d7de, mt: 0.94, em: 0, finish: 'chrome', sub: 'CNC Aço Cirúrgico Escovado' },
  { n: 'Multicam Black Tier-1', c: 0x525644, mt: 0.20, em: 0, finish: 'camo', sub: 'Camuflagem Operacional Noturna' },
  { n: 'Railgun Indução Ciano', c: 0x1e293b, mt: 0.92, em: 0x38bdf8, finish: 'energy', sub: 'Bobina Eletromagnética Tática', isGlowing: true, glowColor: 0x38bdf8, pulseSpeed: 3.4 },
  { n: 'Grafeno Pulso Violeta', c: 0x18181b, mt: 0.88, em: 0xa855f7, finish: 'vibranium', sub: 'Chassi Experimental DARPA', isGlowing: true, glowColor: 0xc084fc, pulseSpeed: 3.2 },
  { n: 'Ártico Subzero Elétrico', c: 0x1e3a8a, mt: 0.94, em: 0x60a5fa, finish: 'plasma', sub: 'Liga Polar Alta Voltagem', isGlowing: true, glowColor: 0x7dd3fc, pulseSpeed: 3.6 },
  { n: 'Cano Superaquecido CNC', c: 0x450a0a, mt: 0.84, em: 0xef4444, finish: 'energy', sub: 'Aço Escuro & Traçante Rubi', isGlowing: true, glowColor: 0xf87171, pulseSpeed: 3.5 },
  { n: 'Protótipo Quântico DARPA', c: 0x0f172a, mt: 0.88, em: 0x2dd4bf, finish: 'plasma', sub: 'Cano Ventilado & Núcleo Ciano', isGlowing: true, glowColor: 0x2dd4bf, pulseSpeed: 3.9 },
  { n: 'Titânio Termobárico', c: 0x7c2d12, mt: 0.95, em: 0xf59e0b, finish: 'titanium', sub: 'Nanoliga Escovada & Brasas', isGlowing: true, glowColor: 0xfbbf24, pulseSpeed: 2.9, effectType: 'gold_ember', trailColor: 0xfbbf24, muzzleColor: 0xf59e0b, effectLabel: 'Termobárico' },
  { n: 'Damasco Cinético CNC', c: 0x1e1b2e, mt: 0.94, em: 0xa855f7, finish: 'damascus', sub: 'Aço Forjado & Traçante Violeta', isGlowing: true, glowColor: 0xc084fc, pulseSpeed: 3.1, effectType: 'vibranium_pulse', trailColor: 0xc084fc, muzzleColor: 0xa855f7, effectLabel: 'Damasco CNC' },
  { n: 'Tungstênio Arco-Voltaico', c: 0x334155, mt: 0.96, em: 0x38bdf8, finish: 'uru', sub: 'Metal Pesado & Descarga Tática', isGlowing: true, glowColor: 0x7dd3fc, pulseSpeed: 3.5, effectType: 'crimson_lightning', trailColor: 0x7dd3fc, muzzleColor: 0x38bdf8, effectLabel: 'Arco Tático' },
  { n: 'Carbono Traçante Rubi', c: 0x18181b, mt: 0.84, em: 0xef4444, finish: 'carbon', sub: 'Fibra Balística & Vento Térmico', isGlowing: true, glowColor: 0xf87171, pulseSpeed: 2.8, effectType: 'dragon_fire', trailColor: 0xf87171, muzzleColor: 0xef4444, effectLabel: 'Traçante Rubi' },
  { n: 'Night-Ops Laser Ciano', c: 0x111827, mt: 0.88, em: 0x06b6d4, finish: 'titanium', sub: 'Cerakote Fosco & Laser AN/PEQ', isGlowing: true, glowColor: 0x22d3ee, pulseSpeed: 3.0, effectType: 'plasma_orbit', trailColor: 0x22d3ee, muzzleColor: 0x06b6d4, effectLabel: 'Night-Ops' },
  { n: 'Tungstênio Bio-Tático', c: 0x2c3329, mt: 0.9, em: 0x22c55e, finish: 'damascus', sub: 'Liga Militar & Trítio Verde', isGlowing: true, glowColor: 0x4ade80, pulseSpeed: 2.6, effectType: 'vibranium_pulse', trailColor: 0x4ade80, muzzleColor: 0x22c55e, effectLabel: 'Bio-Tático' },
  // Novas Skins Mastercraft Evo HDR (ws24..ws31 · Efeitos Balísticos & Térmicos Nv.1→7)
  { n: 'HK416A5 Valkyrie Azul Evo', c: 0x0f172a, mt: 0.95, em: 0x0284c7, finish: 'energy', sub: 'Cano Ventilado & Chamas Azuis · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0x38bdf8, pulseSpeed: 3.8, effectType: 'dragon_fire', trailColor: 0x38bdf8, muzzleColor: 0x60a5fa, effectLabel: 'MASTERCRAFT' },
  { n: 'ParaFAL 7.62 Fúria Evo', c: 0x450a0a, mt: 0.93, em: 0xef4444, finish: 'ruby', sub: 'Raios Balísticos Carmesim · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xf87171, pulseSpeed: 4.1, effectType: 'crimson_lightning', trailColor: 0xfbbf24, muzzleColor: 0xef4444, effectLabel: 'MASTERCRAFT' },
  { n: 'FN P90 Víbora Neon Evo', c: 0x1f0a1d, mt: 0.91, em: 0xd946ef, finish: 'vibranium', sub: 'Carregador Translúcido HDR · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xe879f9, pulseSpeed: 3.6, effectType: 'vibranium_pulse', trailColor: 0xe879f9, muzzleColor: 0xc026d3, effectLabel: 'MASTERCRAFT' },
  { n: 'CheyTac M200 Solar Evo', c: 0x78350f, mt: 0.96, em: 0xf97316, finish: 'gold', sub: 'Brasas Térmicas & Freio Ouro · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xfbbf24, pulseSpeed: 3.4, effectType: 'gold_ember', trailColor: 0xf97316, muzzleColor: 0xfde047, effectLabel: 'MASTERCRAFT' },
  { n: 'Barrett MRAD Crio Evo', c: 0x083344, mt: 0.90, em: 0x22d3ee, finish: 'ice', sub: 'Cano Nitrogênio Glacial 3D · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0x67e8f9, pulseSpeed: 2.9, effectType: 'frost_crystals', trailColor: 0xa5f3fc, muzzleColor: 0x22d3ee, effectLabel: 'MASTERCRAFT' },
  { n: 'M249 SAW Tempestade Evo', c: 0x052e16, mt: 0.95, em: 0xfacc15, finish: 'plasma', sub: 'Bobina Elétrica & Fita Ouro · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0x4ade80, pulseSpeed: 4.2, effectType: 'plasma_orbit', trailColor: 0x4ade80, muzzleColor: 0xfacc15, effectLabel: 'MASTERCRAFT' },
  { n: 'SIG MCX Hyperion HDR Evo', c: 0x291506, mt: 0.98, em: 0xff9800, finish: 'gold', sub: 'Núcleo Térmico CNC UE5 · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xfde047, pulseSpeed: 4.4, effectType: 'gold_ember', trailColor: 0xfde047, muzzleColor: 0xffb703, effectLabel: 'HDR EVO Nv.7' },
  { n: 'AS VAL Railgun HDR Evo', c: 0x090d24, mt: 0.96, em: 0x38bdf8, finish: 'plasma', sub: 'Supressor Quântico UE5 · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0x22d3ee, pulseSpeed: 4.6, effectType: 'plasma_orbit', trailColor: 0x22d3ee, muzzleColor: 0xa855f7, effectLabel: 'HDR EVO Nv.7' },
  // Novas Skins Realistas Forças Especiais (ws32..ws39)
  { n: 'ParaFAL 7.62 BOPE Fosco', c: 0x23272e, mt: 0.56, em: 0, finish: 'matte', sub: 'Aço Oxidado Preto & Polímero Tático' },
  { n: 'HK416A5 Multicam Selva', c: 0x515f3d, mt: 0.22, em: 0, finish: 'camo', sub: 'Camuflagem Operacional OTAN Real' },
  { n: 'CheyTac M200 Ghillie', c: 0x3a4d2c, mt: 0.16, em: 0, finish: 'camo', sub: 'Pintura Fosca Sniper Floresta' },
  { n: 'SIG MCX Coyote Deserto', c: 0xc2a878, mt: 0.24, em: 0, finish: 'fde', sub: 'Flat Dark Earth Forças Especiais' },
  { n: 'MK23 SOCOM Titânio CNC', c: 0xe2e8f0, mt: 0.96, em: 0, finish: 'chrome', sub: 'Aço Inox Espelhado & Trava Preta' },
  { n: 'MP7A1 SWAT Carbono', c: 0x1a1f28, mt: 0.64, em: 0, finish: 'carbon', sub: 'Polímero Balístico & Fibra 3K' },
  { n: 'Benelli M4 Damasco Real', c: 0x4b5563, mt: 0.88, em: 0, finish: 'damascus', sub: 'Aço Damasco Forjado Tático' },
  { n: 'Barrett MRAD Ártico Neve', c: 0xdbeafe, mt: 0.24, em: 0, finish: 'matte', sub: 'Camuflagem Alpina Anti-Reflexo' },
  // Novas Skins Mastercraft Elementais Reais (ws40..ws45)
  { n: 'Cano Incendiário Térmico', c: 0x7c2d12, mt: 0.88, em: 0xf97316, finish: 'fire', sub: 'Vento Térmico 3D & Brasas Reais', isGlowing: true, glowColor: 0xff7b00, pulseSpeed: 3.9, effectType: 'fire_flame', trailColor: 0xfb923c, muzzleColor: 0xff6b00, effectLabel: 'Térmico 3D' },
  { n: 'PKM Fornalha Térmica Evo', c: 0x450a0a, mt: 0.92, em: 0xff4500, finish: 'fire', sub: 'Cano Superaquecido HDR · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xff5500, pulseSpeed: 4.3, effectType: 'fire_flame', trailColor: 0xff6b00, muzzleColor: 0xfde047, effectLabel: 'TÉRMICO EVO' },
  { n: 'SVD Zero Absoluto Evo', c: 0x0c4a6e, mt: 0.90, em: 0x38bdf8, finish: 'ice', sub: 'Cristais Criogênicos 3D · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0x7dd3fc, pulseSpeed: 3.1, effectType: 'frost_crystals', trailColor: 0xe0f2fe, muzzleColor: 0x38bdf8, effectLabel: 'CRIO EVO' },
  { n: 'Mk14 Platina Prismática Evo', c: 0xe0f2fe, mt: 0.99, em: 0x38bdf8, finish: 'diamond', sub: 'Chassi Espelhado 4K · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xf8fafc, pulseSpeed: 3.7, effectType: 'diamond_sparkle', trailColor: 0xf0f9ff, muzzleColor: 0xbae6fd, effectLabel: 'PLATINA 4K' },
  { n: 'AA-12 Soberana Ouro Evo', c: 0x451a03, mt: 0.95, em: 0xfbbf24, finish: 'dragon', sub: 'Gravura Ouro 24K & Luzes · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xfde047, pulseSpeed: 4.2, effectType: 'dragon_lights', trailColor: 0xfbbf24, muzzleColor: 0xfef08a, effectLabel: 'OURO 24K' },
  { n: 'KSG-12 Carmesim HDR Evo', c: 0x4c0519, mt: 0.94, em: 0xf43f5e, finish: 'dragon', sub: 'Chassi CNC & Luzes HDR · Nv.1→7', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xfb7185, pulseSpeed: 4.5, effectType: 'dragon_lights', trailColor: 0xf43f5e, muzzleColor: 0xfda4af, effectLabel: 'CNC HDR' },
  // Dimas Royale — Novas Skins Mastercraft Lendárias (ws46..ws48)
  { n: 'HK416A5 Soberana Ígnea Royale', c: 0x1e130b, mt: 0.97, em: 0xff6a00, finish: 'fire', sub: 'Carbono 24K · Cano Térmico · Caveira Dourada no Abate', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xff8c00, pulseSpeed: 4.6, effectType: 'royale_inferno', trailColor: 0xff9500, muzzleColor: 0xfde047, effectLabel: 'LENDÁRIA ROYALE', isRoyaleLegendary: true, royaleSeason: 1, deathEffect: 'inferno_skull' },
  { n: 'ParaFAL 7.62 Fênix Royale', c: 0x260909, mt: 0.96, em: 0xff3d00, finish: 'fire', sub: 'Titânio Vulcânico · Traçante Magma · Caveira Dourada', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xff5722, pulseSpeed: 4.8, effectType: 'royale_inferno', trailColor: 0xff5722, muzzleColor: 0xffd54f, effectLabel: 'LENDÁRIA ROYALE', isRoyaleLegendary: true, royaleSeason: 2, deathEffect: 'phoenix_fire' },
  { n: 'CheyTac M200 Ceifador Royale', c: 0x1a1407, mt: 0.98, em: 0xf59e0b, finish: 'fire', sub: 'Ouro Solar CNC · Feixe Incandescente · Caveira Dourada', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xfbbf24, pulseSpeed: 4.7, effectType: 'royale_inferno', trailColor: 0xfbbf24, muzzleColor: 0xfff59d, effectLabel: 'LENDÁRIA ROYALE', isRoyaleLegendary: true, royaleSeason: 3, deathEffect: 'solar_reaper' },
  // Skins Míticas & Maestria Estilo Call of Duty Mobile UE5 (ws49..ws55 · Shaders Animados em Tempo Real)
  { n: 'Dark Matter Cósmica CODM', c: 0x1c0b2e, mt: 0.94, em: 0xa855f7, finish: 'dark_matter', sub: 'Nebulosa Cósmica Animada · Estrelas & Vórtice Mítico CODM', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xc084fc, pulseSpeed: 3.8, effectType: 'dark_matter_vortex', trailColor: 0xa855f7, muzzleColor: 0xd8b4fe, effectLabel: 'MÍTICA CODM', isRoyaleLegendary: true, deathEffect: 'inferno_skull' },
  { n: 'HK416A5 Canção Demoníaca Mítica', c: 0x19090b, mt: 0.96, em: 0xef4444, finish: 'mythic_demon', sub: 'Demonsong CODM · Fissuras de Magma Pulsante & Núcleo Infernal', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xef4444, pulseSpeed: 4.4, effectType: 'mythic_demon_core', trailColor: 0xf97316, muzzleColor: 0xfef08a, effectLabel: 'MÍTICA CODM', isRoyaleLegendary: true, deathEffect: 'inferno_skull' },
  { n: 'SIG MCX Estrela da Manhã Mítica', c: 0x1d170b, mt: 0.98, em: 0xf59e0b, finish: 'mythic_morningstar', sub: 'Morningstar CODM · Aço Celestial Ouro 24K & Halo Solar Animado', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xfbbf24, pulseSpeed: 4.0, effectType: 'mythic_morningstar_halo', trailColor: 0xfde047, muzzleColor: 0xfef9c3, effectLabel: 'MÍTICA CODM', isRoyaleLegendary: true, deathEffect: 'solar_reaper' },
  { n: 'MP7A1 Cyber Legend Mítica', c: 0x091624, mt: 0.95, em: 0x22d3ee, finish: 'mythic_cyber', sub: 'Circuitos Holográficos Animados · Pulso Ciano/Magenta CODM', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0x22d3ee, pulseSpeed: 4.5, effectType: 'mythic_cyber_pulse', trailColor: 0x38bdf8, muzzleColor: 0xf472b6, effectLabel: 'MÍTICA CODM', isRoyaleLegendary: true, deathEffect: 'phoenix_fire' },
  { n: 'CheyTac M200 Zealot Sombrio Mítica', c: 0x180a26, mt: 0.96, em: 0xec4899, finish: 'dark_matter', sub: 'Zealot CODM · Energia Sombria Animada & Traçante Violeta', isGlowing: true, isEvo: true, evoMaxLevel: 7, glowColor: 0xec4899, pulseSpeed: 4.2, effectType: 'dark_matter_vortex', trailColor: 0xd946ef, muzzleColor: 0xf43f5e, effectLabel: 'MÍTICA CODM', isRoyaleLegendary: true, deathEffect: 'inferno_skull' },
  { n: 'Damasco Real CODM', c: 0x1d3b66, mt: 0.95, em: 0, finish: 'codm_damascus', sub: 'Camuflagem Maestria CODM · Ondas Azul Cobalto & Carmesim UE5' },
  { n: 'Diamante Ouro 24K CODM', c: 0xfbbf24, mt: 0.99, em: 0xd97706, finish: 'diamond', sub: 'Camuflagem Maestria CODM · Diamante Lapidado & Cano Ouro 24K', isGlowing: true, glowColor: 0xfef08a, pulseSpeed: 3.2, effectType: 'diamond_sparkle', trailColor: 0xfef08a, muzzleColor: 0xfde047, effectLabel: 'DIAMANTE CODM' },
];

export const PARACHUTE_SKINS: ParachuteSkinDef[] = [
  { n: 'Padrão Âmbar', c: 0xf59e0b, accent: 0x1e293b, pattern: 'solid', sub: 'Paraquedas Base Militar' },
  { n: 'Asa Noturna Stealth', c: 0x141821, accent: 0xef4444, pattern: 'bat', sub: 'Asa Tática Vermelha' },
  { n: 'Selva Militar', c: 0x3f542a, accent: 0x243218, pattern: 'camo', sub: 'Camuflado Floresta Real' },
  { n: 'Resgate Aéreo SAR', c: 0xea580c, accent: 0xe2e8f0, pattern: 'stripe', sub: 'Alta Visibilidade Resgate' },
  { n: 'Deserto Coyote', c: 0xb89c72, accent: 0x4a3d2a, pattern: 'camo', sub: 'Operação Areia Tática' },
  { n: 'Brigada Paraquedista', c: 0x2d4222, accent: 0xf59e0b, pattern: 'brigade', sub: '7 Células · Forças Especiais' },
  { n: 'Águia Força Aérea', c: 0x1e3a5f, accent: 0xfbbf24, pattern: 'eagle', sub: 'Esquadrão Aéreo Oficial' },
  { n: 'Camo Digital Urbano', c: 0x475569, accent: 0x0f172a, pattern: 'digital', sub: 'Pixel Tático Metropolitano' },
  { n: 'Tubarão P-40 Caça', c: 0x334155, accent: 0xdc2626, pattern: 'shark', sub: 'Pintura Clássica de Aviação' },
  { n: 'Fênix Solar Tática', c: 0x991b1b, accent: 0xf97316, pattern: 'phoenix', sub: 'Vela Aerodinâmica Rubi' },
  { n: 'Fibra Carbono Stealth', c: 0x111827, accent: 0x06b6d4, pattern: 'carbon', sub: 'Trama Balística & Faixa Ciano' },
  { n: 'Operação Ártico', c: 0xe2e8f0, accent: 0x3b82f6, pattern: 'arctic', sub: 'Camuflagem Alpina de Neve' },
  { n: 'Trovão SpecOps', c: 0x18181b, accent: 0x38bdf8, pattern: 'lightning', sub: 'Salto Noturno Alta Altitude' },
  { n: 'Guarda Real Ouro 24K', c: 0x1c1917, accent: 0xeab308, pattern: 'brigade', sub: 'Tecido Ônix & Brasão Dourado' },
];

export type BannerWarTheme =
  | 'bombardment'
  | 'frontline'
  | 'armor'
  | 'tracers'
  | 'storm'
  | 'danger'
  | 'season_master'
  | 'challenger'
  | 'elite_war'
  | 'war_barrage'
  | 'war_tanks'
  | 'war_chopper'
  | 'war_sniper'
  | 'war_siege'
  | 'real_fire'
  | 'real_lightning'
  | 'real_dragon'
  | 'dark_bat';

export type BannerWarImageKey =
  | 'barrage'
  | 'tanks'
  | 'chopper'
  | 'sniper'
  | 'siege'
  | 'real_fire'
  | 'real_lightning'
  | 'real_dragon'
  | 'dark_bat';

export interface BannerDef {
  n: string;
  bg: string;
  warTheme?: BannerWarTheme;
  imageKey?: BannerWarImageKey;
  sub?: string;
  seasonBadge?: string;
}

export interface HoloScopeConfig {
  id: 0 | 1 | 2 | 3 | 4 | 5;
  name: string;
  shortLabel: string;
  fovScale: number;
  reticleColor: string;
  lensHex: number;
  spreadMult: number;
  zoomLabel: string;
  isThermal?: boolean;
}

export const HOLO_SCOPES: HoloScopeConfig[] = [
  { id: 0, name: 'Mira de Ferro', shortLabel: 'Ferro', fovScale: 1.0, reticleColor: '#ffffff', lensHex: 0x38bdf8, spreadMult: 1.0, zoomLabel: '1.0x' },
  { id: 1, name: 'Holo Red Dot', shortLabel: 'Holo Red', fovScale: 0.78, reticleColor: '#ef4444', lensHex: 0xf87171, spreadMult: 0.86, zoomLabel: '1.4x' },
  { id: 2, name: 'EOTech Holo Ciano', shortLabel: 'EOTech', fovScale: 0.7, reticleColor: '#22d3ee', lensHex: 0x22d3ee, spreadMult: 0.78, zoomLabel: '1.8x' },
  { id: 3, name: 'Holo Tática 2x Verde', shortLabel: 'Holo 2x', fovScale: 0.56, reticleColor: '#4ade80', lensHex: 0x4ade80, spreadMult: 0.68, zoomLabel: '2.2x' },
  { id: 4, name: 'Mira Térmica IR 4x', shortLabel: 'Térmica 4x', fovScale: 0.34, reticleColor: '#ff7043', lensHex: 0xff5722, spreadMult: 0.52, zoomLabel: '4.0x IR', isThermal: true },
  { id: 5, name: 'Mira Térmica IR 8x', shortLabel: 'Térmica 8x', fovScale: 0.19, reticleColor: '#ff3d00', lensHex: 0xff1744, spreadMult: 0.40, zoomLabel: '8.0x IR', isThermal: true },
];

export interface StockTierConfig {
  level: 0 | 1 | 2 | 3;
  name: string;
  shortLabel: string;
  spreadMult: number;
  recoilMult: number;
  color: string;
}

export const STOCK_TIERS: StockTierConfig[] = [
  { level: 0, name: 'Sem Coronha', shortLabel: 'Base', spreadMult: 1.0, recoilMult: 1.0, color: '#94a3b8' },
  { level: 1, name: 'Coronha Nv.1 Tática', shortLabel: 'Cor. Nv1', spreadMult: 0.84, recoilMult: 0.85, color: '#38bdf8' },
  { level: 2, name: 'Coronha Nv.2 Carbono', shortLabel: 'Cor. Nv2', spreadMult: 0.7, recoilMult: 0.7, color: '#a855f7' },
  { level: 3, name: 'Coronha Nv.3 Titânio', shortLabel: 'Cor. Nv3', spreadMult: 0.56, recoilMult: 0.55, color: '#fbbf24' },
];

export interface MagTierConfig {
  level: 0 | 1 | 2 | 3;
  name: string;
  shortLabel: string;
  capMult: number;
  reloadMult: number;
  color: string;
}

export const MAG_TIERS: MagTierConfig[] = [
  { level: 0, name: 'Pente Padrão', shortLabel: 'Pente Base', capMult: 1.0, reloadMult: 1.0, color: '#94a3b8' },
  { level: 1, name: 'Pente Nv.1 Rápido', shortLabel: 'Pente Nv1', capMult: 1.25, reloadMult: 0.86, color: '#38bdf8' },
  { level: 2, name: 'Pente Nv.2 Estendido', shortLabel: 'Pente Nv2', capMult: 1.48, reloadMult: 0.75, color: '#a855f7' },
  { level: 3, name: 'Pente Nv.3 Tambor Duplo', shortLabel: 'Tambor Nv3', capMult: 1.75, reloadMult: 0.62, color: '#fbbf24' },
];

export const BANNERS: BannerDef[] = [
  { n: 'Vanguarda Azul', bg: 'linear-gradient(125deg,#0c1e38 0%,#1e3a63 50%,#2f6bb0 100%)', warTheme: 'storm', sub: 'Animado · Pulso Tático Inicial' },
  { n: 'Chamas Vivas', bg: 'linear-gradient(125deg,#7f1d1d 0%,#ff6f00 55%,#ffca28 100%)', warTheme: 'real_fire', sub: 'Animado · Brasas & Fogo Vivo' },
  { n: 'Neon Cibernético', bg: 'linear-gradient(125deg,#082f49 0%,#7c4dff 55%,#ff4081 100%)', warTheme: 'tracers', sub: 'Animado · Traçantes Neon' },
  { n: 'Selva Tática', bg: 'linear-gradient(125deg,#0f291e 0%,#1b5e20 55%,#4ade80 100%)', warTheme: 'armor', sub: 'Animado · Radar de Selva' },
  { n: 'Ouro Imperial', bg: 'linear-gradient(125deg,#451a03 0%,#d97706 50%,#fde047 100%)', warTheme: 'challenger', sub: 'Animado · Brilho Dourado' },
  { n: 'Galáxia Quântica', bg: 'linear-gradient(125deg,#090d26 0%,#5b21b6 50%,#06b6d4 100%)', warTheme: 'real_lightning', sub: 'Animado · Descarga Estelar' },
  // Banners Animados de Guerra (bn6..bn11)
  { n: 'Bombardeio Aéreo', bg: 'linear-gradient(125deg,#18090c 0%,#7f1d1d 55%,#d97706 100%)', warTheme: 'bombardment', sub: 'Guerra · Mísseis & Explosões' },
  { n: 'Frente de Batalha', bg: 'linear-gradient(125deg,#0f172a 0%,#334155 48%,#b91c1c 100%)', warTheme: 'frontline', sub: 'Guerra · Traçantes & Fogo' },
  { n: 'Invasão Blindada', bg: 'linear-gradient(125deg,#111c14 0%,#2d4225 55%,#854d0e 100%)', warTheme: 'armor', sub: 'Guerra · Radar & Holofotes' },
  { n: 'Chuva de Aço', bg: 'linear-gradient(125deg,#090d16 0%,#1e293b 52%,#ea580c 100%)', warTheme: 'tracers', sub: 'Guerra · Rajada Balística' },
  { n: 'Operação Trovão', bg: 'linear-gradient(125deg,#0c1222 0%,#1d4ed8 52%,#38bdf8 100%)', warTheme: 'storm', sub: 'Guerra · Tempestade Tática' },
  { n: 'Zona Danger', bg: 'linear-gradient(125deg,#2a0808 0%,#991b1b 55%,#f59e0b 100%)', warTheme: 'danger', sub: 'Guerra · Alerta Artilharia' },
  // Modelos Mestre de Temporada, Desafiante & Elite Suprema (bn12..bn15)
  {
    n: 'Mestre de Temporada',
    bg: 'linear-gradient(125deg,#1c060c 0%,#991b1b 45%,#f59e0b 100%)',
    warTheme: 'season_master',
    sub: 'Temporada 1 · Patente Mestre',
    seasonBadge: 'MESTRE T1',
  },
  {
    n: 'Desafiante Apex',
    bg: 'linear-gradient(125deg,#0c1024 0%,#b45309 42%,#fde047 80%,#22d3ee 100%)',
    warTheme: 'challenger',
    sub: 'Top Global · Elite Desafiante',
    seasonBadge: 'DESAFIANTE',
  },
  {
    n: 'Campeão 4v4 Mestre',
    bg: 'linear-gradient(125deg,#07131e 0%,#0284c7 48%,#fbbf24 100%)',
    warTheme: 'season_master',
    sub: 'Contra Squad 4v4 · Prestígio',
    seasonBadge: 'CS 4V4 MESTRE',
  },
  {
    n: 'Guardião Guerra Suprema',
    bg: 'linear-gradient(125deg,#18080d 0%,#b91c1c 42%,#1d4ed8 78%,#fbbf24 100%)',
    warTheme: 'elite_war',
    sub: 'Vanguarda Elite · Batalha Final',
    seasonBadge: 'ELITE WAR',
  },
  // Banners Cinematográficos de Guerra (bn16..bn21)
  {
    n: 'Chuva de Chumbo',
    bg: 'linear-gradient(125deg,#160606 0%,#7f1d1d 50%,#f59e0b 100%)',
    warTheme: 'war_barrage',
    imageKey: 'barrage',
    sub: 'Guerra Noturna · Fogo Cruzado Intenso',
    seasonBadge: 'BARRAGE WAR',
  },
  {
    n: 'Comboio na Ponte',
    bg: 'linear-gradient(125deg,#180f07 0%,#7c2d12 48%,#ea580c 100%)',
    warTheme: 'war_tanks',
    imageKey: 'tanks',
    sub: 'Blindados · Travessia Sob Fogo',
    seasonBadge: 'BLITZKRIEG',
  },
  {
    n: 'Ataque Aéreo Apache',
    bg: 'linear-gradient(125deg,#07101f 0%,#9a3412 50%,#fb923c 100%)',
    warTheme: 'war_chopper',
    imageKey: 'chopper',
    sub: 'Rajada de Minigun & Foguetes',
    seasonBadge: 'GUNSHIP',
  },
  {
    n: 'Sniper Sob Chuva',
    bg: 'linear-gradient(125deg,#050b16 0%,#1e293b 52%,#ef4444 100%)',
    warTheme: 'war_sniper',
    imageKey: 'sniper',
    sub: 'Mira Holográfica · Alta Precisão',
    seasonBadge: 'HOLO SNIPER',
  },
  {
    n: 'Cerco Urbano 2 Andares',
    bg: 'linear-gradient(125deg,#1a0a06 0%,#78350f 52%,#f59e0b 100%)',
    warTheme: 'war_siege',
    imageKey: 'siege',
    sub: 'Combate de Rua · Bermuda Real',
    seasonBadge: 'CERCO TOTAL',
  },
  {
    n: 'Fogo Cruzado Supremo',
    bg: 'linear-gradient(125deg,#110508 0%,#991b1b 45%,#facc15 100%)',
    warTheme: 'war_barrage',
    imageKey: 'chopper',
    sub: 'Bilhões de Tiros · Elite de Guerra',
    seasonBadge: 'GUERRA TOTAL',
  },
  {
    n: 'Fogo Real Infernal',
    bg: 'linear-gradient(125deg,#1a0400 0%,#b91c1c 45%,#f97316 80%,#fef08a 100%)',
    warTheme: 'real_fire',
    imageKey: 'real_fire',
    sub: 'Chamas Reais Animadas · Brasas Vivas',
    seasonBadge: 'FOGO REAL',
  },
  {
    n: 'Tempestade de Raios',
    bg: 'linear-gradient(125deg,#020617 0%,#0c4a6e 45%,#06b6d4 82%,#e0f2fe 100%)',
    warTheme: 'real_lightning',
    imageKey: 'real_lightning',
    sub: 'Alta Voltagem · Descarga Elétrica Real',
    seasonBadge: 'RAIO REAL',
  },
  {
    n: 'Dragão de Fogo',
    bg: 'linear-gradient(125deg,#120303 0%,#7f1d1d 42%,#ea580c 78%,#fde047 100%)',
    warTheme: 'real_dragon',
    imageKey: 'real_dragon',
    sub: 'Sopro Flamejante · Lenda Dracônica',
    seasonBadge: 'DRAGÃO',
  },
  {
    n: 'Cavaleiro das Trevas',
    bg: 'linear-gradient(125deg,#020617 0%,#0f172a 48%,#1e293b 78%,#eab308 100%)',
    warTheme: 'dark_bat',
    imageKey: 'dark_bat',
    sub: 'Sinal Noturno · Chuva & Relâmpago',
    seasonBadge: 'MORCEGO',
  },
  // Novos Banners Animados Coleção 30 (bn26..bn29)
  {
    n: 'Morro em Chamas',
    bg: 'linear-gradient(125deg,#1f0705 0%,#b91c1c 48%,#f97316 82%,#fde047 100%)',
    warTheme: 'war_siege',
    imageKey: 'siege',
    sub: 'Favela & Laje · Combate Intenso',
    seasonBadge: 'MORRO WAR',
  },
  {
    n: 'Esquadrão Apache',
    bg: 'linear-gradient(125deg,#071324 0%,#1d4ed8 46%,#38bdf8 82%,#f59e0b 100%)',
    warTheme: 'war_chopper',
    imageKey: 'chopper',
    sub: 'Helicópteros de Guerra · Ataque Aéreo',
    seasonBadge: 'APACHE V5',
  },
  {
    n: 'Blindado Supremo',
    bg: 'linear-gradient(125deg,#121810 0%,#3f6212 46%,#eab308 82%,#fef08a 100%)',
    warTheme: 'war_tanks',
    imageKey: 'tanks',
    sub: 'Tanques Pesados · Fronteira Real',
    seasonBadge: 'TANK PRO',
  },
  {
    n: 'Verificado Lendário',
    bg: 'linear-gradient(125deg,#1a1002 0%,#b45309 42%,#fbbf24 76%,#fffbeb 100%)',
    warTheme: 'challenger',
    imageKey: 'real_dragon',
    sub: 'Edição V Oficial · Brilho Dourado',
    seasonBadge: 'VERIFICADO V',
  },
];

export interface SeasonPrestigeModel {
  bannerKey: string;
  bannerIndex: number;
  title: string;
  tierLabel: string;
  subtitle: string;
  rpHint: string;
  warTheme: BannerWarTheme;
}

export const SEASON_PRESTIGE_MODELS: SeasonPrestigeModel[] = [
  {
    bannerKey: 'bn12',
    bannerIndex: 12,
    title: 'Mestre de Temporada T1',
    tierLabel: 'MESTRE',
    subtitle: 'Traçantes carmesim & selo dourado de temporada',
    rpHint: 'Rank Mestre · 3.200+ RP',
    warTheme: 'season_master',
  },
  {
    bannerKey: 'bn13',
    bannerIndex: 13,
    title: 'Desafiante Apex Global',
    tierLabel: 'DESAFIANTE',
    subtitle: 'Brilho solar + radar supremo do topo mundial',
    rpHint: 'Top Global · 4.000+ RP',
    warTheme: 'challenger',
  },
  {
    bannerKey: 'bn14',
    bannerIndex: 14,
    title: 'Campeão Contra Squad 4v4',
    tierLabel: 'CS MESTRE',
    subtitle: 'Modelo tático exclusivo dos campeões 4v4',
    rpHint: 'Squad 4v4 · 7 Rounds',
    warTheme: 'season_master',
  },
  {
    bannerKey: 'bn15',
    bannerIndex: 15,
    title: 'Guardião · Guerra Suprema',
    tierLabel: 'ELITE WAR',
    subtitle: 'Tempestade tática + rajada balística Elite',
    rpHint: 'Edição Vanguarda Elite',
    warTheme: 'elite_war',
  },
];

export function isHighDamageWeapon(weaponIndex: number): boolean {
  const w = WEAPONS[weaponIndex];
  if (!w) return false;
  return w.dmg >= 25 || w.dmg * w.pel >= 80;
}

export const TIME_PRESETS: [string, number][] = [
  ['Amanhecer', 6],
  ['Meio-dia', 12],
  ['Tarde', 16.5],
  ['Pôr do sol', 18.7],
  ['Noite', 23],
  ['Ciclo 24h', 0],
];

export const WEATHER_PRESETS = [
  'Dia Tropical MAX',
  'Pôr do Sol MAX',
  'Tempestade',
  'Neblina Tática',
  'Neve & Geada',
];

export const VENDING_SHOP_ITEMS: VendingShopItemHud[] = [
  {
    id: 'vest3',
    name: 'Colete Blindado Nv.3',
    detail: 'Restaura 100% do colete + blindagem reforçada',
    cost: 200,
    accent: '#38bdf8',
  },
  {
    id: 'medkit2',
    name: 'Kit Médico Tático x2',
    detail: '+2 Kits Médicos imediatos na mochila',
    cost: 150,
    accent: '#10b981',
  },
  {
    id: 'gloo3',
    name: 'Parede de Gelo x3',
    detail: '+3 Paredes de Gelo para cobertura rápida',
    cost: 180,
    accent: '#22d3ee',
  },
  {
    id: 'ammo_pack',
    name: 'Pacote de Munição MAX',
    detail: '+120 munições para a arma equipada',
    cost: 120,
    accent: '#f59e0b',
  },
  {
    id: 'frags2',
    name: 'Kit Granada & Fumaça',
    detail: '+2 Granadas de Fragmentação + 2 Fumaças',
    cost: 140,
    accent: '#f97316',
  },
  {
    id: 'uav_drone',
    name: 'Drone Scanner UAV',
    detail: '+1 Drone tático para revelar inimigos',
    cost: 250,
    accent: '#a855f7',
  },
  {
    id: 'adrenaline',
    name: 'Injeção Adrenalina MAX',
    detail: 'Cura 100% HP instantâneo + reforço de colete',
    cost: 160,
    accent: '#ec4899',
  },
  {
    id: 'awm_drop',
    name: 'Sniper CheyTac M200 Lendária',
    detail: 'Equipa CheyTac M200 + 25 munições .338 de alto impacto',
    cost: 320,
    accent: '#facc15',
  },
  {
    id: 'revive_squad',
    name: 'Cartão Reviver Esquadrão',
    detail: 'Reanima aliados abatidos com salto de paraquedas',
    cost: 300,
    accent: '#22c55e',
  },
  {
    id: 'custom_drop',
    name: 'Drop Personalizado EDON',
    detail: 'Chama um Drop Tático exclusivo na sua posição',
    cost: 340,
    accent: '#06b6d4',
  },
  {
    id: 'bounty_contract',
    name: 'Contrato Caçador (+450)',
    detail: 'Marca o rival mais próximo no radar por 50s',
    cost: 100,
    accent: '#ef4444',
  },
];

// Loja — Heróis 3D GLB + Arsenal Evolutivo HDR + Skins Realistas + 13 Paraquedas Reais
export const SHOP_CATALOG: Record<string, [number, 'g' | 'd']> = {
  hr2: [140, 'd'],
  hr3: [120, 'd'],
  hr4: [180, 'd'],
  hr5: [200, 'd'],
  hr6: [150, 'd'],
  hr7: [220, 'd'],
  hr8: [260, 'd'],
  hr9: [280, 'd'],
  hr10: [320, 'd'],
  hr12: [1600, 'g'],
  hr13: [1400, 'g'],
  hr15: [1800, 'g'],
  hr17: [350, 'd'],
  hr18: [420, 'd'],
  hr19: [480, 'd'],
  hr25: [450, 'd'],
  hr26: [320, 'd'],
  hr27: [360, 'd'],
  hr28: [340, 'd'],
  hr29: [380, 'd'],
  // Novos Operadores CODM & Pânico Realista (Capa + Máscara 3D)
  hr30: [360, 'd'],
  hr31: [390, 'd'],
  hr32: [320, 'd'],
  hr33: [310, 'd'],
  hr34: [420, 'd'],
  hr35: [320, 'd'],
  hr36: [380, 'd'],
  hr37: [300, 'd'],
  hr38: [340, 'd'],
  hr39: [300, 'd'],
  // Skins Míticas & Maestria CODM UE5 (Animadas)
  ws49: [340, 'd'],
  ws50: [360, 'd'],
  ws51: [360, 'd'],
  ws52: [350, 'd'],
  ws53: [370, 'd'],
  ws54: [2200, 'g'],
  ws55: [280, 'd'],
  // Skins de Armas Evolutivas HDR (Nv.1 → Nv.7 em partida)
  ws24: [190, 'd'],
  ws25: [210, 'd'],
  ws26: [220, 'd'],
  ws27: [240, 'd'],
  ws28: [200, 'd'],
  ws29: [250, 'd'],
  ws30: [320, 'd'],
  ws31: [340, 'd'],
  ws41: [260, 'd'],
  ws42: [250, 'd'],
  ws43: [290, 'd'],
  ws44: [310, 'd'],
  ws45: [330, 'd'],
  // Skins de Armas Realistas Militares
  ws8: [900, 'g'],
  ws9: [950, 'g'],
  ws10: [1200, 'g'],
  ws11: [1100, 'g'],
  ws12: [1250, 'g'],
  ws32: [1400, 'g'],
  ws33: [1500, 'g'],
  ws34: [1600, 'g'],
  ws35: [1450, 'g'],
  ws36: [95, 'd'],
  ws37: [85, 'd'],
  ws38: [110, 'd'],
  ws39: [105, 'd'],
  // Paraquedas Reais (13 modelos táticos na loja)
  ps1: [800, 'g'],
  ps2: [700, 'g'],
  ps3: [750, 'g'],
  ps4: [850, 'g'],
  ps5: [1100, 'g'],
  ps6: [1300, 'g'],
  ps7: [1200, 'g'],
  ps8: [1450, 'g'],
  ps9: [95, 'd'],
  ps10: [110, 'd'],
  ps11: [1150, 'g'],
  ps12: [125, 'd'],
  ps13: [150, 'd'],
  // 30 Avatares Animados na Loja (av0 é grátis inicial; av1..av29 compráveis)
  av1: [600, 'g'],
  av2: [650, 'g'],
  av3: [700, 'g'],
  av4: [800, 'g'],
  av5: [850, 'g'],
  av6: [900, 'g'],
  av7: [950, 'g'],
  av8: [120, 'd'],
  av9: [130, 'd'],
  av10: [140, 'd'],
  av11: [1000, 'g'],
  av12: [1100, 'g'],
  av13: [95, 'd'],
  av14: [1050, 'g'],
  av15: [1150, 'g'],
  av16: [110, 'd'],
  av17: [1200, 'g'],
  av18: [1250, 'g'],
  av19: [160, 'd'],
  av20: [165, 'd'],
  av21: [175, 'd'],
  av22: [135, 'd'],
  av23: [140, 'd'],
  av24: [145, 'd'],
  av25: [150, 'd'],
  av26: [155, 'd'],
  av27: [1300, 'g'],
  av28: [185, 'd'],
  av29: [210, 'd'],
  // 30 Banners Animados na Loja (bn0 é grátis inicial; bn1..bn29 compráveis)
  bn1: [550, 'g'],
  bn2: [600, 'g'],
  bn3: [650, 'g'],
  bn4: [750, 'g'],
  bn5: [850, 'g'],
  bn6: [900, 'g'],
  bn7: [950, 'g'],
  bn8: [1000, 'g'],
  bn9: [1050, 'g'],
  bn10: [1100, 'g'],
  bn11: [1150, 'g'],
  bn12: [120, 'd'],
  bn13: [150, 'd'],
  bn14: [125, 'd'],
  bn15: [145, 'd'],
  bn16: [130, 'd'],
  bn17: [135, 'd'],
  bn18: [140, 'd'],
  bn19: [145, 'd'],
  bn20: [150, 'd'],
  bn21: [165, 'd'],
  bn22: [180, 'd'],
  bn23: [185, 'd'],
  bn24: [195, 'd'],
  bn25: [190, 'd'],
  bn26: [160, 'd'],
  bn27: [175, 'd'],
  bn28: [170, 'd'],
  bn29: [220, 'd'],
  // Emotes, Danças & Animações na Loja (em1 Dança do Booyah é grátis inicial)
  em2: [1800, 'g'],
  em3: [220, 'd'],
  em4: [2400, 'g'],
  em5: [180, 'd'],
  em6: [340, 'd'],
};

// Passe Elite Tático Completo (Níveis 1 a 30 — Trilha Grátis + Trilha Elite)
export const PASS_FREE: Record<number, string> = {
  1: 'ws8',
  2: 'g300',
  3: 'bn1',
  4: 'ps2',
  5: 'ws9',
  6: 'g400',
  7: 'bn2',
  8: 'ws3',
  9: 'ps3',
  10: 'hr3',
  11: 'g500',
  12: 'bn3',
  13: 'ws10',
  14: 'd25',
  15: 'hr2',
  16: 'g600',
  17: 'ws11',
  18: 'bn6',
  19: 'ps4',
  20: 'ws12',
  21: 'd40',
  22: 'hr6',
  23: 'bn7',
  24: 'g800',
  25: 'ws6',
  26: 'bn8',
  27: 'd60',
  28: 'ws22',
  29: 'g1000',
  30: 'hr4',
};

export const PASS_PREMIUM: Record<number, string> = {
  1: 'ws18',
  2: 'bn9',
  3: 'hr5',
  4: 'ps1',
  5: 'ws21',
  6: 'd80',
  7: 'bn10',
  8: 'ws14',
  9: 'bn4',
  10: 'hr7',
  11: 'ws19',
  12: 'g1200',
  13: 'bn11',
  14: 'ws15',
  15: 'hr8',
  16: 'd100',
  17: 'ws23',
  18: 'bn12',
  19: 'bn5',
  20: 'ws20',
  21: 'bn14',
  22: 'd120',
  23: 'ws16',
  24: 'hr9',
  25: 'ws30',
  26: 'bn15',
  27: 'ws27',
  28: 'd160',
  29: 'ws31',
  30: 'hr10',
};

export function parsePassReward(key: string): { kind: 'item'; itemKey: string; label: string } | { kind: 'coins'; amount: number; label: string } | { kind: 'diamonds'; amount: number; label: string } {
  if (/^g\d+$/.test(key)) {
    const amount = Number(key.slice(1));
    return { kind: 'coins', amount, label: `+${amount} Ouro` };
  }
  if (/^d\d+$/.test(key)) {
    const amount = Number(key.slice(1));
    return { kind: 'diamonds', amount, label: `+${amount} Dimas` };
  }
  return { kind: 'item', itemKey: key, label: itemDisplayName(key) };
}

export const WEAPON_PATHS = [
  // 0 HK416A5 (Quad-rail tactical AR + EOTech)
  '<path d="M6 25h30v15H10z"/><path d="M36 23h56v17H36z"/><rect x="92" y="25" width="48" height="12"/><rect x="140" y="29" width="44" height="4"/><rect x="184" y="27" width="8" height="8"/><rect x="52" y="14" width="24" height="9" rx="2"/><rect x="118" y="20" width="16" height="5"/><path d="M62 40h13l-2 21H59z"/><path d="M40 40h12l-6 18H34z"/><rect x="104" y="37" width="7" height="13"/>',
  // 1 SIG MCX (M13 stealth carbine)
  '<path d="M8 25l24 2v12L8 44z" fill="none" stroke="currentColor" stroke-width="4"/><rect x="32" y="23" width="60" height="16" rx="2"/><rect x="92" y="24" width="48" height="13" rx="1"/><rect x="140" y="28" width="42" height="4"/><rect x="180" y="26" width="10" height="8"/><rect x="46" y="15" width="32" height="8" rx="2"/><path d="M64 39h13l-2 21H61z"/><path d="M40 39h11l-5 18H35z"/>',
  // 2 ParaFAL 7.62 (Heavy NATO battle rifle)
  '<path d="M6 28l30-3v15L10 43z"/><rect x="36" y="24" width="56" height="15"/><rect x="92" y="26" width="52" height="11"/><rect x="144" y="30" width="44" height="4"/><rect x="184" y="27" width="9" height="9"/><rect x="46" y="17" width="34" height="6" rx="1"/><path d="M62 39h15l1 22H60z"/><path d="M40 39h12l-6 18H34z"/>',
  // 3 MP7A1 (Compact PDW with forward grip)
  '<path d="M12 29h24v6H12z"/><rect x="36" y="23" width="82" height="16" rx="2"/><rect x="44" y="17" width="46" height="6"/><rect x="118" y="28" width="26" height="5"/><path d="M50 39h13l-5 25H44z"/><rect x="96" y="39" width="7" height="16"/>',
  // 4 Glock 18C (Tactical full-auto sidearm)
  '<rect x="44" y="21" width="102" height="13" rx="1"/><rect x="46" y="34" width="84" height="8"/><path d="M48 35h22l-8 31H38z"/><rect x="82" y="42" width="24" height="8" rx="2"/><rect x="142" y="24" width="10" height="6"/>',
  // 5 Benelli M4 (USMC Tactical Shotgun)
  '<path d="M6 28h32v14H12z"/><rect x="38" y="25" width="48" height="14"/><rect x="86" y="26" width="96" height="6"/><rect x="86" y="34" width="84" height="5"/><rect x="94" y="32" width="38" height="9" rx="1"/><path d="M42 39h12l-6 17H36z"/><rect x="50" y="19" width="28" height="5"/>',
  // 6 CheyTac M200 (Intervention precision bolt sniper)
  '<path d="M6 27h38v16H12z"/><rect x="44" y="25" width="56" height="14"/><rect x="100" y="28" width="82" height="5"/><polygon points="182,24 196,23 196,36 182,35"/><rect x="52" y="11" width="52" height="9" rx="4"/><rect x="60" y="20" width="4" height="5"/><rect x="88" y="20" width="4" height="5"/><rect x="68" y="39" width="14" height="15"/><path d="M112 33l-7 25M126 33l7 25" stroke="currentColor" stroke-width="3" fill="none"/>',
  // 7 AS VAL (Integrally suppressed SpecOps rifle)
  '<path d="M8 26l28 2v12L10 43z" fill="none" stroke="currentColor" stroke-width="3.5"/><rect x="36" y="24" width="56" height="15"/><rect x="92" y="25" width="94" height="12" rx="3"/><rect x="48" y="14" width="36" height="8" rx="2"/><path d="M64 39h14l6 21-12 3z"/><path d="M42 39h11l-5 18H36z"/>',
  // 8 M249 SAW (100-round Squad LMG with box mag & bipod)
  '<path d="M6 25h30v17H10z"/><rect x="36" y="22" width="66" height="19" rx="2"/><rect x="102" y="25" width="46" height="12"/><rect x="148" y="29" width="40" height="5"/><rect x="56" y="41" width="26" height="22" rx="2"/><path d="M38 41h12l-5 16H33z"/><rect x="48" y="13" width="36" height="8" rx="2"/><path d="M122 37l-6 23M134 37l6 23" stroke="currentColor" stroke-width="3" fill="none"/>',
  // 9 FN P90 (Bullpup top-magazine PDW)
  '<path d="M14 25h118v19H14z" rx="4"/><rect x="36" y="19" width="76" height="7" rx="2"/><rect x="94" y="13" width="34" height="6" rx="1"/><rect x="132" y="29" width="24" height="6"/><path d="M34 44h28v13H34z" fill="none" stroke="currentColor" stroke-width="4"/><path d="M84 44h22v13H84z" fill="none" stroke="currentColor" stroke-width="4"/>',
  // 10 AA-12 (Full-auto drum combat shotgun)
  '<path d="M8 24h112v18H12z" rx="2"/><rect x="120" y="28" width="54" height="7"/><rect x="174" y="26" width="10" height="10"/><circle cx="78" cy="50" r="13"/><path d="M44 42h12l-5 17H39z"/><rect x="52" y="17" width="38" height="6"/>',
  // 11 Barrett MRAD (Anti-materiel sniper)
  '<path d="M6 25h42v19H10z"/><rect x="48" y="23" width="62" height="16"/><rect x="110" y="28" width="72" height="5"/><polygon points="182,24 197,23 197,36 182,35"/><rect x="56" y="10" width="54" height="10" rx="3"/><rect x="74" y="39" width="18" height="16"/><path d="M118 33l-7 25M132 33l7 25" stroke="currentColor" stroke-width="3" fill="none"/>',
  // 12 MK23 SOCOM (Heavy tactical pistol)
  '<path d="M38 22h112v14H38z"/><rect x="150" y="26" width="20" height="6"/><path d="M44 36h94v8H44z"/><path d="M44 36h24l-8 30H34z"/><rect x="108" y="42" width="28" height="7" rx="1"/>',
  // 13 Scorpion EVO 3 (Modern tactical SMG)
  '<path d="M8 25l24 2v12L8 44z" fill="none" stroke="currentColor" stroke-width="4"/><rect x="32" y="23" width="76" height="16" rx="2"/><rect x="44" y="17" width="44" height="5"/><rect x="108" y="28" width="28" height="5"/><path d="M68 39h13l6 23-12 3z"/><path d="M42 39h11l-5 17H36z"/><rect x="96" y="39" width="7" height="14"/>',
  // 14 KSG-12 (Bullpup dual-tube shotgun)
  '<path d="M12 23h118v20H12z" rx="2"/><rect x="130" y="25" width="36" height="6"/><rect x="130" y="33" width="32" height="6"/><rect x="36" y="16" width="74" height="6"/><path d="M62 43h13l-5 19H56z"/><rect x="96" y="43" width="28" height="7"/>',
  // 15 SVD Dragunov (Semi-auto precision DMR)
  '<path d="M6 27h40v16H10z" fill="none" stroke="currentColor" stroke-width="4"/><rect x="46" y="25" width="52" height="13"/><rect x="98" y="27" width="46" height="9"/><rect x="144" y="29" width="44" height="4"/><rect x="52" y="13" width="44" height="8" rx="3"/><path d="M68 38h13l4 18H66z"/>',
  // 16 Mk14 EBR (Tactical chassis DMR)
  '<path d="M6 27h34v14H10z"/><rect x="40" y="24" width="66" height="15"/><rect x="106" y="26" width="46" height="11"/><rect x="152" y="29" width="36" height="4"/><rect x="50" y="13" width="46" height="8" rx="3"/><path d="M68 39h14l1 19H67z"/><path d="M44 39h11l-5 17H38z"/><path d="M120 37l-5 20M132 37l5 20" stroke="currentColor" stroke-width="2.6" fill="none"/>',
  // 17 PKM Pecheneg (Heavy 7.62mm belt-fed LMG)
  '<path d="M6 26h34v18H10z"/><rect x="40" y="23" width="68" height="18"/><rect x="108" y="26" width="42" height="10"/><rect x="150" y="29" width="40" height="5"/><rect x="64" y="41" width="28" height="23" rx="2"/><path d="M44 41h12l-5 16H39z"/><path d="M128 36l-7 24M140 36l7 24" stroke="currentColor" stroke-width="3" fill="none"/>',
];

export const hexCss = (n: number) => '#' + n.toString(16).padStart(6, '0');

export function resolveLook(lo: LoadoutConfig): CharacterLook {
  const heroIdx = lo.hr >= 1 && lo.hr <= HEROES.length ? lo.hr - 1 : 0;
  const baseLook: CharacterLook = {
    ...(BASE_CHARACTERS[lo.sel] || BASE_CHARACTERS[0]),
    ...HEROES[heroIdx],
    playerNick: lo.nick?.trim() || undefined,
    verified: Boolean(lo.vf),
    modularOutfit: lo.modularOutfit,
    customGlbId: lo.customGlbId || null,
    customGlbName: lo.customGlbName,
  };
  if (lo.customGlbId) {
    return {
      ...baseLook,
      n: lo.customGlbName || 'Mod .GLB',
      subtitle: 'Personagem Mod .GLB',
      glbModel: `custom-glb://${lo.customGlbId}`,
      glbTint: undefined,
      customHeroStyle: undefined,
      accentHex: '#38bdf8',
    };
  }
  return baseLook;
}

export function itemDisplayName(key: string): string {
  const prefix = key.slice(0, 2);
  const idx = Number(key.slice(2));
  if (prefix === 'hr') return HEROES[idx - 1]?.n || key;
  if (prefix === 'ws') return WEAPON_SKINS[idx]?.n || key;
  if (prefix === 'ps') return PARACHUTE_SKINS[idx]?.n || key;
  if (prefix === 'bn') return BANNERS[idx]?.n || key;
  if (prefix === 'av') return PROFILE_AVATARS[idx]?.name || key;
  if (prefix === 'em') {
    const emoteNames: Record<number, string> = {
      1: 'Dança do Booyah',
      2: 'Samba do Vitória',
      3: 'Moonwalk Lendário',
      4: 'Flexão Tática',
      5: 'Continência Elite',
      6: 'Dab Supremo',
    };
    return emoteNames[idx] || key;
  }
  return key;
}

const isCoarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer:coarse)').matches;

export interface GraphicsPresetConfig {
  id: Exclude<GraphicsPreset, 'custom'>;
  label: string;
  summary: string;
  q: 0 | 1 | 2 | 3;
  vd: 0 | 1 | 2;
  particleDensity: ParticleDensityLevel;
  sh: boolean;
  targetFps: 60 | 90 | 120 | 144;
  grassDensity?: 0 | 1 | 2;
  unityPostProcess: boolean;
  unityBloom: boolean;
  unityReflections: boolean;
}

export const GRAPHICS_PRESETS: GraphicsPresetConfig[] = [
  {
    id: 'ultra_light',
    label: 'Super Leve (Qualquer Celular)',
    summary: 'Máximo FPS em qualquer Android, iOS ou PC fraco: zero sombras, zero grama 3D e resolução adaptativa',
    q: 0,
    vd: 0,
    particleDensity: 0,
    sh: false,
    targetFps: 120,
    grassDensity: 0,
    unityPostProcess: false,
    unityBloom: false,
    unityReflections: false,
  },
  {
    id: 'ultra_fps',
    label: 'Turbo 120 FPS',
    summary: 'Fluidez competitiva de 120Hz em Android, iOS e PC com ACES HDR direto e zero engasgos',
    q: 1,
    vd: 1,
    particleDensity: 1,
    sh: false,
    targetFps: 120,
    grassDensity: 1,
    unityPostProcess: false,
    unityBloom: false,
    unityReflections: true,
  },
  {
    id: 'performance',
    label: 'Desempenho 90 FPS',
    summary: 'Leve e nítido para partidas longas sem aquecer o aparelho, mantendo reflexos suaves',
    q: 0,
    vd: 0,
    particleDensity: 0,
    sh: false,
    targetFps: 90,
    grassDensity: 0,
    unityPostProcess: false,
    unityBloom: false,
    unityReflections: true,
  },
  {
    id: 'balanced',
    label: 'Balanceado HD',
    summary: 'Equilíbrio ideal entre nitidez, sombras otimizadas e alta taxa de quadros',
    q: 2,
    vd: 1,
    particleDensity: 2,
    sh: true,
    targetFps: 120,
    grassDensity: 1,
    unityPostProcess: true,
    unityBloom: true,
    unityReflections: true,
  },
  {
    id: 'ultra_4k_120',
    label: 'Ultra 144 FPS (PC)',
    summary: 'Pipeline completo com HDR, Bloom, reflexos físicos e sombras 2K a até 144 FPS',
    q: 3,
    vd: 2,
    particleDensity: 2,
    sh: true,
    targetFps: 144,
    grassDensity: 2,
    unityPostProcess: true,
    unityBloom: true,
    unityReflections: true,
  },
  {
    id: 'quality',
    label: 'Ultra Cinema',
    summary: 'Máximo alcance visual e partículas no máximo com sombras suaves',
    q: 3,
    vd: 2,
    particleDensity: 3,
    sh: true,
    targetFps: 60,
    grassDensity: 2,
    unityPostProcess: true,
    unityBloom: true,
    unityReflections: true,
  },
];

export const PARTICLE_DENSITY_OPTIONS: { value: ParticleDensityLevel; label: string; detail: string }[] = [
  { value: 0, label: 'Baixa', detail: '45%' },
  { value: 1, label: 'Média', detail: '75%' },
  { value: 2, label: 'Alta', detail: '100%' },
  { value: 3, label: 'Máxima', detail: '135%' },
];

export const RENDER_DISTANCE_OPTIONS: { value: 0 | 1 | 2; label: string; detail: string }[] = [
  { value: 0, label: 'Curta', detail: '180m' },
  { value: 1, label: 'Média', detail: '260m' },
  { value: 2, label: 'Longa', detail: '380m' },
];

export function resolveGraphicsPreset(
  lo: Pick<LoadoutConfig, 'q' | 'vd' | 'particleDensity' | 'sh' | 'targetFps' | 'unityReflections'>,
): GraphicsPreset {
  const match = GRAPHICS_PRESETS.find(
    (p) =>
      p.q === lo.q &&
      p.vd === lo.vd &&
      p.particleDensity === lo.particleDensity &&
      p.sh === lo.sh &&
      p.targetFps === lo.targetFps &&
      (p.id !== 'ultra_light' || lo.unityReflections === false),
  );
  return match ? match.id : 'custom';
}

export const DEFAULT_KEYBINDS: KeybindMap = {
  iceWall: 'q',
  medkit: 'h',
  grenade: 'g',
  smokeGrenade: 'y',
  interact: 'e',
  reload: 'r',
  crouch: 'c',
  ads: 'z',
  camera: 'v',
  map: 'm',
  ping: 't',
  voicePtt: 'b',
  drone: 'f',
};

export interface KeybindMeta {
  action: KeybindAction;
  label: string;
  description: string;
  featured?: boolean;
}

export const KEYBIND_ACTIONS: KeybindMeta[] = [
  { action: 'iceWall', label: 'Parede de Gelo', description: 'Cria cobertura instantânea à frente', featured: true },
  { action: 'medkit', label: 'Kit Médico (Medkit)', description: 'Inicia cura de +50 HP (saque no mapa)', featured: true },
  { action: 'ping', label: 'Marcar Inimigo (Ping)', description: 'Sinaliza inimigo ou perigo com som para o esquadrão', featured: true },
  { action: 'drone', label: 'Drone de Reconhecimento', description: 'Sobrevoa a área por 15s e marca inimigos para o esquadrão', featured: true },
  { action: 'voicePtt', label: 'Chat de Voz (PTT / Mic)', description: 'Fala no modo Push-to-Talk ou alterna microfone', featured: true },
  { action: 'grenade', label: 'Granada de Explosão', description: 'Arremessa granada explosiva (saque no mapa)', featured: true },
  { action: 'smokeGrenade', label: 'Granada de Fumaça', description: 'Cria cortina de fumaça que oculta dos inimigos', featured: true },
  { action: 'interact', label: 'Interagir', description: 'Entrar em veículos, abrir drops e pegar armas', featured: true },
  { action: 'reload', label: 'Recarregar Arma', description: 'Recarrega o carregador atual' },
  { action: 'crouch', label: 'Agachar / Levantar', description: 'Reduz recuo e perfil do personagem' },
  { action: 'ads', label: 'Mirar (ADS / Zoom)', description: 'Ativa mira precisa ou luneta' },
  { action: 'camera', label: 'Trocar Câmera', description: 'Alterna entre 1ª e 3ª pessoa' },
  { action: 'map', label: 'Expandir Mapa', description: 'Abre ou reduz o mapa tático' },
];

export const RESERVED_KEYS = new Set(['escape', 'w', 'a', 's', 'd', 'shift', ' ', '1', '2', '3', 'p']);

export function formatKeyLabel(key: string): string {
  const k = (key || '').toLowerCase();
  if (k === ' ') return 'ESPAÇO';
  if (k === 'control') return 'CTRL';
  if (k === 'alt') return 'ALT';
  if (k === 'tab') return 'TAB';
  if (k === 'capslock') return 'CAPS';
  if (k === 'enter') return 'ENTER';
  if (k === 'backspace') return 'BACK';
  if (k === 'arrowup') return '↑';
  if (k === 'arrowdown') return '↓';
  if (k === 'arrowleft') return '←';
  if (k === 'arrowright') return '→';
  return k.toUpperCase();
}

export interface HudModuleMeta {
  id: HudModuleId;
  label: string;
  description: string;
  touchOnly?: boolean;
}

export const HUD_MODULE_META: HudModuleMeta[] = [
  { id: 'topBar', label: 'Bússola e Vivos', description: 'Contador de vivos, abates, espectadores e zona' },
  { id: 'minimap', label: 'Minimapa Tático', description: 'Radar da ilha e marcações do esquadrão' },
  { id: 'status', label: 'Vida e Blindagem', description: 'HP, colete, kit médico, gelo, granada e drone' },
  { id: 'weapons', label: 'Armas e Munição', description: 'Cartucho ativo e barra de 3 slots de armas' },
  { id: 'actions', label: 'Ações & FPS', description: 'Pausa, câmera, ping e FPS' },
  { id: 'voice', label: 'Chat de Voz', description: 'Controles de microfone e proximidade' },
  { id: 'killFeed', label: 'Feed de Abates', description: 'Registro de eliminações da partida' },
  { id: 'squad', label: 'Painel do Esquadrão', description: 'Vida e áudio dos aliados em equipe' },
  { id: 'prompt', label: 'Aviso de Interação', description: 'Botão contextual para veículos, loot e drops' },
  { id: 'joystick', label: 'Joystick Analógico', description: 'Analógico virtual de movimentação (Touch)', touchOnly: true },
  { id: 'touchRight', label: 'Atirar (Direito)', description: 'Botão principal de disparo no lado direito', touchOnly: true },
  { id: 'touchFireLeft', label: 'Atirar (Esquerdo)', description: 'Segundo botão de disparo no lado esquerdo', touchOnly: true },
  { id: 'btnJump', label: 'Botão Pular', description: 'Posição livre do botão de salto / paraquedas', touchOnly: true },
  { id: 'btnCrouch', label: 'Botão Agachar', description: 'Posição livre do botão agachar / levantar', touchOnly: true },
  { id: 'btnMedkit', label: 'Kit Médico', description: 'Posição livre do botão rápido de cura', touchOnly: true },
  { id: 'btnGrenade', label: 'Granada Explosiva', description: 'Posição livre para lançar granada explosiva', touchOnly: true },
  { id: 'btnSmoke', label: 'Granada Fumaça', description: 'Posição livre para cortina de fumaça', touchOnly: true },
  { id: 'btnIceWall', label: 'Parede de Gelo', description: 'Posição livre do botão rápido de gelo', touchOnly: true },
  { id: 'btnAds', label: 'Botão Mirar (ADS)', description: 'Posição livre do botão de mira/luneta', touchOnly: true },
  { id: 'btnReload', label: 'Recarregar', description: 'Posição livre do botão de recarga rápida', touchOnly: true },
  { id: 'btnSwitch', label: 'Trocar Arma', description: 'Posição livre do botão de alternar arma', touchOnly: true },
  { id: 'touchUtils', label: 'Utilitários (Drone/Mic/Sil)', description: 'Barra compacta de Drone, Ping, Mic e Silenciador', touchOnly: true },
];

export const HUD_THEMES: Record<
  HudThemeId,
  { label: string; accent: string; secondary: string; plateBg: string; border: string }
> = {
  stark_crimson: {
    label: 'Carmesim & Ouro',
    accent: '#ef4444',
    secondary: '#fbbf24',
    plateBg: 'linear-gradient(155deg, rgba(18, 11, 16, 0.54), rgba(9, 13, 22, 0.44))',
    border: 'rgba(255, 255, 255, 0.10)',
  },
  shield_cyber: {
    label: 'Ciano Tático',
    accent: '#06b6d4',
    secondary: '#38bdf8',
    plateBg: 'linear-gradient(155deg, rgba(8, 18, 30, 0.54), rgba(9, 14, 24, 0.44))',
    border: 'rgba(255, 255, 255, 0.10)',
  },
  wakanda_vibranium: {
    label: 'Plasma Violeta',
    accent: '#a855f7',
    secondary: '#facc15',
    plateBg: 'linear-gradient(155deg, rgba(18, 11, 28, 0.54), rgba(10, 12, 22, 0.44))',
    border: 'rgba(255, 255, 255, 0.10)',
  },
  stealth_obsidian: {
    label: 'Obsidiana Furtiva',
    accent: '#e2e8f0',
    secondary: '#94a3b8',
    plateBg: 'linear-gradient(155deg, rgba(10, 14, 20, 0.52), rgba(14, 18, 26, 0.42))',
    border: 'rgba(255, 255, 255, 0.09)',
  },
  codm_ops: {
    label: 'Call of Duty Tático (Padrão)',
    accent: '#facc15',
    secondary: '#fde047',
    plateBg: 'linear-gradient(180deg, rgba(10, 13, 19, 0.72), rgba(7, 10, 15, 0.56))',
    border: 'rgba(255, 255, 255, 0.14)',
  },
};

export const DEFAULT_HUD_CUSTOM: HudCustomStyle = {
  theme: 'codm_ops',
  accentColor: '#facc15',
  panelStyle: 'minimal',
  globalScale: 1,
  globalOpacity: 0.96,
  crosshairStyle: 'classic',
  crosshairColor: '#ffffff',
  crosshairSize: 1,
  minimapShape: 'square',
  joystickMode: 'floating',
  buttonShape: 'round',
  iconPack: 'minimal_pro',
  showWeaponSlotsMobile: true,
};

export function mergeHudCustom(saved?: Partial<HudCustomStyle>): HudCustomStyle {
  if (!saved || typeof saved !== 'object') return { ...DEFAULT_HUD_CUSTOM };
  const theme: HudThemeId =
    saved.theme && saved.theme in HUD_THEMES ? saved.theme : DEFAULT_HUD_CUSTOM.theme;
  return {
    theme,
    accentColor: typeof saved.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(saved.accentColor)
      ? saved.accentColor
      : DEFAULT_HUD_CUSTOM.accentColor,
    panelStyle:
      saved.panelStyle === 'rounded' || saved.panelStyle === 'minimal' ? saved.panelStyle : 'chamfer',
    globalScale:
      typeof saved.globalScale === 'number'
        ? Math.max(0.75, Math.min(1.25, saved.globalScale))
        : DEFAULT_HUD_CUSTOM.globalScale,
    globalOpacity:
      typeof saved.globalOpacity === 'number'
        ? Math.max(0.4, Math.min(1, saved.globalOpacity))
        : DEFAULT_HUD_CUSTOM.globalOpacity,
    crosshairStyle:
      saved.crosshairStyle === 'classic' ||
      saved.crosshairStyle === 'dot' ||
      saved.crosshairStyle === 'circle'
        ? saved.crosshairStyle
        : 'tactical',
    crosshairColor:
      typeof saved.crosshairColor === 'string' && /^#[0-9a-f]{6}$/i.test(saved.crosshairColor)
        ? saved.crosshairColor
        : DEFAULT_HUD_CUSTOM.crosshairColor,
    crosshairSize:
      typeof saved.crosshairSize === 'number'
        ? Math.max(0.7, Math.min(1.5, saved.crosshairSize))
        : DEFAULT_HUD_CUSTOM.crosshairSize,
    minimapShape: saved.minimapShape === 'circle' ? 'circle' : 'square',
    joystickMode: saved.joystickMode === 'fixed' ? 'fixed' : 'floating',
    buttonShape:
      saved.buttonShape === 'hex' || saved.buttonShape === 'square' ? saved.buttonShape : 'round',
    iconPack:
      saved.iconPack === 'stark_hud' || saved.iconPack === 'minimal_pro' ? saved.iconPack : 'vanguard',
    showWeaponSlotsMobile:
      typeof saved.showWeaponSlotsMobile === 'boolean'
        ? saved.showWeaponSlotsMobile
        : DEFAULT_HUD_CUSTOM.showWeaponSlotsMobile,
  };
}

export const DEFAULT_HUD_LAYOUT: HudLayoutMap = {
  actions: { xPct: 74, yPct: 7, scale: 0.96, opacity: 1, visible: true },
  voice: { xPct: 74, yPct: 16, scale: 0.94, opacity: 1, visible: true },
  killFeed: { xPct: 11, yPct: 24, scale: 0.94, opacity: 1, visible: true },
  topBar: { xPct: 50, yPct: 5, scale: 1, opacity: 1, visible: true },
  minimap: { xPct: 91, yPct: 16, scale: 1, opacity: 1, visible: true },
  squad: { xPct: 11, yPct: 11, scale: 0.96, opacity: 1, visible: true },
  status: { xPct: 50, yPct: 79, scale: 1, opacity: 1, visible: true },
  prompt: { xPct: 50, yPct: 62, scale: 1, opacity: 1, visible: true },
  weapons: { xPct: 50, yPct: 91, scale: 1, opacity: 1, visible: true },
  joystick: { xPct: 12, yPct: 78, scale: 1, opacity: 0.95, visible: true },
  touchRight: { xPct: 89, yPct: 80, scale: 1.06, opacity: 1, visible: true },
  touchFireLeft: { xPct: 22, yPct: 58, scale: 1, opacity: 1, visible: true },
  touchUtils: { xPct: 82, yPct: 48, scale: 0.95, opacity: 1, visible: true },
  btnJump: { xPct: 93, yPct: 58, scale: 1, opacity: 1, visible: true },
  btnCrouch: { xPct: 83, yPct: 89, scale: 1, opacity: 1, visible: true },
  btnAds: { xPct: 93, yPct: 44, scale: 1, opacity: 1, visible: true },
  btnReload: { xPct: 75, yPct: 80, scale: 0.95, opacity: 1, visible: true },
  btnSwitch: { xPct: 75, yPct: 67, scale: 0.95, opacity: 1, visible: true },
  btnIceWall: { xPct: 83, yPct: 65, scale: 1, opacity: 1, visible: true },
  btnMedkit: { xPct: 30, yPct: 88, scale: 1, opacity: 1, visible: true },
  btnGrenade: { xPct: 68, yPct: 88, scale: 0.95, opacity: 1, visible: true },
  btnSmoke: { xPct: 68, yPct: 75, scale: 0.95, opacity: 1, visible: true },
};

export const HUD_PRESET_LAYOUTS: Record<HudPresetId, { label: string; subtitle: string; layout: HudLayoutMap }> = {
  stark: {
    label: 'Call of Duty Tático (Padrão)',
    subtitle: 'Bússola no topo, mapa quadrado, barra branca/azul e arco de combate CODM',
    layout: {
      ...DEFAULT_HUD_LAYOUT,
    },
  },
  freefire: {
    label: 'Battle Royale Pro',
    subtitle: 'Estilo competitivo clássico com kit e gelo de acesso imediato',
    layout: {
      actions: { xPct: 11, yPct: 6, scale: 0.95, opacity: 1, visible: true },
      voice: { xPct: 11, yPct: 16, scale: 0.95, opacity: 0.95, visible: true },
      killFeed: { xPct: 11, yPct: 28, scale: 0.95, opacity: 0.95, visible: true },
      topBar: { xPct: 50, yPct: 6, scale: 1, opacity: 1, visible: true },
      minimap: { xPct: 90, yPct: 15, scale: 1, opacity: 1, visible: true },
      squad: { xPct: 11, yPct: 41, scale: 0.95, opacity: 0.95, visible: true },
      status: { xPct: 50, yPct: 89, scale: 1, opacity: 1, visible: true },
      prompt: { xPct: 50, yPct: 64, scale: 1, opacity: 1, visible: true },
      weapons: { xPct: 86, yPct: 37, scale: 0.92, opacity: 1, visible: true },
      joystick: { xPct: 12, yPct: 78, scale: 1.05, opacity: 0.95, visible: true },
      touchRight: { xPct: 89, yPct: 78, scale: 1.12, opacity: 1, visible: true },
      touchFireLeft: { xPct: 24, yPct: 57, scale: 1.08, opacity: 1, visible: true },
      touchUtils: { xPct: 79, yPct: 49, scale: 0.95, opacity: 1, visible: true },
      btnJump: { xPct: 92, yPct: 58, scale: 1.05, opacity: 1, visible: true },
      btnCrouch: { xPct: 81, yPct: 89, scale: 1.05, opacity: 1, visible: true },
      btnAds: { xPct: 92, yPct: 46, scale: 1.05, opacity: 1, visible: true },
      btnReload: { xPct: 74, yPct: 76, scale: 1, opacity: 1, visible: true },
      btnSwitch: { xPct: 74, yPct: 63, scale: 1, opacity: 1, visible: true },
      btnIceWall: { xPct: 81, yPct: 63, scale: 1.08, opacity: 1, visible: true },
      btnMedkit: { xPct: 66, yPct: 88, scale: 1.05, opacity: 1, visible: true },
      btnGrenade: { xPct: 66, yPct: 75, scale: 1, opacity: 1, visible: true },
      btnSmoke: { xPct: 66, yPct: 62, scale: 0.95, opacity: 1, visible: true },
    },
  },
  claw4: {
    label: '4 Dedos Claw (CODM Pro)',
    subtitle: 'Pular, deslizar e mirar altos para 4 dedos simultâneos estilo Call of Duty Mobile',
    layout: {
      actions: { xPct: 10, yPct: 6, scale: 0.9, opacity: 0.95, visible: true },
      voice: { xPct: 10, yPct: 16, scale: 0.88, opacity: 0.9, visible: true },
      killFeed: { xPct: 89, yPct: 28, scale: 0.88, opacity: 0.95, visible: true },
      topBar: { xPct: 50, yPct: 6, scale: 0.96, opacity: 1, visible: true },
      minimap: { xPct: 91, yPct: 14, scale: 0.95, opacity: 1, visible: true },
      squad: { xPct: 10, yPct: 33, scale: 0.88, opacity: 0.92, visible: true },
      status: { xPct: 50, yPct: 89, scale: 0.95, opacity: 1, visible: true },
      prompt: { xPct: 50, yPct: 66, scale: 0.98, opacity: 1, visible: true },
      weapons: { xPct: 50, yPct: 77, scale: 0.92, opacity: 1, visible: true },
      joystick: { xPct: 14, yPct: 75, scale: 1.05, opacity: 0.95, visible: true },
      touchRight: { xPct: 89, yPct: 78, scale: 1.12, opacity: 1, visible: true },
      touchFireLeft: { xPct: 24, yPct: 45, scale: 1.14, opacity: 1, visible: true },
      touchUtils: { xPct: 77, yPct: 41, scale: 0.9, opacity: 0.95, visible: true },
      btnJump: { xPct: 76, yPct: 54, scale: 1.05, opacity: 1, visible: true },
      btnCrouch: { xPct: 84, yPct: 54, scale: 1.05, opacity: 1, visible: true },
      btnAds: { xPct: 92, yPct: 54, scale: 1.08, opacity: 1, visible: true },
      btnReload: { xPct: 76, yPct: 75, scale: 0.98, opacity: 1, visible: true },
      btnSwitch: { xPct: 76, yPct: 65, scale: 0.98, opacity: 1, visible: true },
      btnIceWall: { xPct: 82, yPct: 88, scale: 1.06, opacity: 1, visible: true },
      btnMedkit: { xPct: 68, yPct: 88, scale: 1, opacity: 1, visible: true },
      btnGrenade: { xPct: 68, yPct: 75, scale: 0.95, opacity: 1, visible: true },
      btnSmoke: { xPct: 68, yPct: 63, scale: 0.95, opacity: 1, visible: true },
    },
  },
  minimal: {
    label: 'Minimalista Limpo',
    subtitle: 'Máxima visibilidade da arena com botões compactos',
    layout: {
      actions: { xPct: 10, yPct: 6, scale: 0.9, opacity: 0.85, visible: true },
      voice: { xPct: 10, yPct: 16, scale: 0.9, opacity: 0.8, visible: false },
      killFeed: { xPct: 10, yPct: 28, scale: 0.9, opacity: 0.88, visible: true },
      topBar: { xPct: 50, yPct: 5, scale: 0.92, opacity: 0.92, visible: true },
      minimap: { xPct: 92, yPct: 14, scale: 0.9, opacity: 0.9, visible: true },
      squad: { xPct: 10, yPct: 41, scale: 0.88, opacity: 0.88, visible: true },
      status: { xPct: 50, yPct: 77, scale: 0.92, opacity: 0.92, visible: true },
      prompt: { xPct: 50, yPct: 65, scale: 0.95, opacity: 0.95, visible: true },
      weapons: { xPct: 50, yPct: 91, scale: 0.92, opacity: 0.92, visible: true },
      joystick: { xPct: 12, yPct: 79, scale: 0.95, opacity: 0.88, visible: true },
      touchRight: { xPct: 90, yPct: 82, scale: 0.98, opacity: 0.94, visible: true },
      touchFireLeft: { xPct: 24, yPct: 59, scale: 0.95, opacity: 0.9, visible: true },
      touchUtils: { xPct: 80, yPct: 50, scale: 0.85, opacity: 0.85, visible: true },
      btnJump: { xPct: 92, yPct: 62, scale: 0.92, opacity: 0.92, visible: true },
      btnCrouch: { xPct: 82, yPct: 89, scale: 0.92, opacity: 0.92, visible: true },
      btnAds: { xPct: 92, yPct: 49, scale: 0.92, opacity: 0.92, visible: true },
      btnReload: { xPct: 75, yPct: 78, scale: 0.88, opacity: 0.9, visible: true },
      btnSwitch: { xPct: 75, yPct: 66, scale: 0.88, opacity: 0.9, visible: true },
      btnIceWall: { xPct: 82, yPct: 65, scale: 0.92, opacity: 0.92, visible: true },
      btnMedkit: { xPct: 68, yPct: 89, scale: 0.9, opacity: 0.9, visible: true },
      btnGrenade: { xPct: 68, yPct: 76, scale: 0.88, opacity: 0.9, visible: true },
      btnSmoke: { xPct: 68, yPct: 64, scale: 0.88, opacity: 0.9, visible: false },
    },
  },
};

export function cloneDefaultHudLayout(): HudLayoutMap {
  const out = {} as HudLayoutMap;
  (Object.keys(DEFAULT_HUD_LAYOUT) as HudModuleId[]).forEach((k) => {
    out[k] = { ...DEFAULT_HUD_LAYOUT[k] };
  });
  return out;
}

export function resolveRankTier(rp: number): RankTierInfo {
  const pts = Math.max(0, Math.round(rp || 0));
  if (pts >= 3800) {
    return {
      id: 'challenger',
      name: 'Desafiante',
      division: '',
      fullLabel: 'Desafiante',
      minRp: 3800,
      nextRp: 4500,
      progressPct: Math.min(100, Math.round(((pts - 3800) / 700) * 100)),
      color: '#f43f5e',
      accent: '#fde047',
      badgeTier: 'challenger',
    };
  }
  if (pts >= 3000) {
    return {
      id: 'master',
      name: 'Mestre',
      division: '',
      fullLabel: 'Mestre',
      minRp: 3000,
      nextRp: 3800,
      progressPct: Math.min(100, Math.round(((pts - 3000) / 800) * 100)),
      color: '#ef4444',
      accent: '#fbbf24',
      badgeTier: 'high',
    };
  }
  const tiers: {
    id: string;
    name: string;
    base: number;
    color: string;
    accent: string;
    badgeTier: 'low' | 'mid' | 'high';
  }[] = [
    { id: 'bronze', name: 'Bronze', base: 0, color: '#cd7f32', accent: '#f59e0b', badgeTier: 'low' },
    { id: 'silver', name: 'Prata', base: 600, color: '#cbd5e1', accent: '#94a3b8', badgeTier: 'low' },
    { id: 'gold', name: 'Ouro', base: 1200, color: '#fbbf24', accent: '#f59e0b', badgeTier: 'mid' },
    { id: 'platinum', name: 'Platina', base: 1800, color: '#38bdf8', accent: '#7dd3fc', badgeTier: 'mid' },
    { id: 'diamond', name: 'Diamante', base: 2400, color: '#60a5fa', accent: '#c084fc', badgeTier: 'high' },
  ];
  const tierIdx = Math.min(tiers.length - 1, Math.floor(pts / 600));
  const tier = tiers[tierIdx];
  const intoTier = pts - tier.base;
  const divIdx = Math.min(2, Math.floor(intoTier / 200));
  const divisions: ('III' | 'II' | 'I')[] = ['III', 'II', 'I'];
  const division = divisions[divIdx];
  const minRp = tier.base + divIdx * 200;
  const nextRp = minRp + 200;
  return {
    id: `${tier.id}_${division}`,
    name: tier.name,
    division,
    fullLabel: `${tier.name} ${division}`,
    minRp,
    nextRp,
    progressPct: Math.min(100, Math.max(0, Math.round(((pts - minRp) / 200) * 100))),
    color: tier.color,
    accent: tier.accent,
    badgeTier: tier.badgeTier,
  };
}

export function calculateRankedDelta(
  placement: number,
  totalPlayers: number,
  kills: number,
  currentRp: number,
  gameFormat: GameFormat = 'br',
): number {
  const rankIdx = Math.min(6, Math.floor(Math.max(0, currentRp) / 600));
  if (isClashFormat(gameFormat)) {
    const entryFee = [0, 6, 10, 14, 18, 22, 26][rankIdx];
    const winBonus = placement === 1 ? 42 : 6;
    const killBonus = Math.min(30, kills * 4);
    return Math.max(-currentRp, winBonus + killBonus - entryFee);
  }
  const entryFee = [0, 8, 14, 20, 26, 32, 36][rankIdx];
  let placeBonus = 4;
  if (placement === 1) placeBonus = 52;
  else if (placement <= 3) placeBonus = 38;
  else if (placement <= 6) placeBonus = 28;
  else if (placement <= 12) placeBonus = 18;
  else if (placement <= Math.ceil(totalPlayers * 0.65)) placeBonus = 10;
  const killBonus = Math.min(40, kills * 6);
  const raw = placeBonus + killBonus - entryFee;
  return Math.max(-currentRp, raw);
}

export const DEFAULT_LOADOUT: LoadoutConfig = {
  sel: 0,
  pri: 0,
  sec: 0,
  ws: 0,
  ou: 0,
  parachuteSkin: 0,
  tm: 1,
  wx: 0,
  dynamicWeather: true,
  hr: 1,
  nick: '',
  avatarId: 0,
  bn: 0,
  an: 0,
  vf: false,
  sil: false,
  sc: 0,
  mu: true,
  sh: false,
  vd: isCoarsePointer ? 0 : 1,
  hs: 1,
  bo: 2,
  fp: true,
  vb: true,
  sd: true,
  q: isCoarsePointer ? 0 : 2,
  targetFps: 120,
  dynamicRes: true,
  grassDensity: isCoarsePointer ? 0 : 2,
  gfxPreset: isCoarsePointer ? 'ultra_light' : 'balanced',
  particleDensity: isCoarsePointer ? 0 : 2,
  unityPostProcess: !isCoarsePointer,
  unityBloom: !isCoarsePointer,
  unityReflections: !isCoarsePointer,
  maxGraphics: !isCoarsePointer,
  sens: 1,
  sensFirstPerson: 1,
  sensThirdPerson: 1,
  scopeSens: {
    redDot: 1.0,
    scope2x: 0.85,
    scope4x: 0.65,
    scope8x: 0.48,
  },
  gyroMode: 'off',
  gyroSens: 1.0,
  gyroInvertY: false,
  aimAssistStrength: 65,
  dynamicTimeOfDay: true,
  autoFpsOptimize: true,
  clanId: null,
  clanTag: '',
  clanName: '',
  keybinds: { ...DEFAULT_KEYBINDS },
  touchHud: isCoarsePointer,
  gameFormat: 'br',
  brTeamSize: 'squad',
  autoFillTeam: true,
  matchMode: 'classic',
  mapId: 'a_ilha',
  hudLayout: cloneDefaultHudLayout(),
  hudCustom: { ...DEFAULT_HUD_CUSTOM },
  savedHudSlots: {},
  activeHudSlotId: null,
  modularOutfit: {
    headgear: 'none',
    vest: 'none',
    gear: 'none',
    outfitTint: '#181c22',
  },
  customGlbId: null,
  customGlbName: undefined,
};

export const DEFAULT_MODULAR_OUTFIT: ModularOutfitConfig = {
  headgear: 'none',
  vest: 'none',
  gear: 'none',
  outfitTint: '#181c22',
};

export function getIsoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export interface WeeklyMissionDef {
  index: 0 | 1 | 2 | 3;
  title: string;
  description: string;
  metric: 'kills' | 'wins' | 'damage' | 'headshots';
  target: number;
  rewardLabel: string;
  coins: number;
  diamonds: number;
  xp: number;
}

export const WEEKLY_MISSIONS: WeeklyMissionDef[] = [
  {
    index: 0,
    title: 'Caçador Semanal',
    description: 'Elimine 40 oponentes durante a semana',
    metric: 'kills',
    target: 40,
    rewardLabel: '600 Moedas + 120 XP',
    coins: 600,
    diamonds: 0,
    xp: 120,
  },
  {
    index: 1,
    title: 'Vencedor da Ilha',
    description: 'Conquiste 3 vitórias (Booyah!)',
    metric: 'wins',
    target: 3,
    rewardLabel: '25 Diamantes + 200 XP',
    coins: 0,
    diamonds: 25,
    xp: 200,
  },
  {
    index: 2,
    title: 'Artilharia Pesada',
    description: 'Cause 4.000 de dano acumulado em combate',
    metric: 'damage',
    target: 4000,
    rewardLabel: '500 Moedas + 100 XP',
    coins: 500,
    diamonds: 0,
    xp: 100,
  },
  {
    index: 3,
    title: 'Mira Cirúrgica',
    description: 'Acerte 10 eliminações com tiro na cabeça',
    metric: 'headshots',
    target: 10,
    rewardLabel: '15 Diamantes + 150 XP',
    coins: 0,
    diamonds: 15,
    xp: 150,
  },
];

export function createDefaultWeeklyProgress(weekKey = getIsoWeekKey()): WeeklyMissionProgress {
  return {
    weekKey,
    kills: 0,
    wins: 0,
    matches: 0,
    damage: 0,
    headshots: 0,
    claimed: [false, false, false, false],
  };
}

export function createDefaultInventory(): PlayerInventory {
  const today = new Date().toISOString().slice(0, 10);
  return {
    g: 5000,
    d: 5000,
    own: ['ou0', 'ws0', 'ws5', 'ws6', 'ws7', 'ws40', 'ps0', 'hr1', 'hr11', 'hr14', 'hr16', 'hr20', 'hr21', 'hr22', 'hr23', 'hr24', 'hr26', 'hr27', 'hr28', 'hr29', 'bn0', 'bn16', 'bn22', 'bn23', 'bn24', 'bn25'],
    xp: 0,
    prem: false,
    likes: 0,
    likedIds: [],
    bonus5kGranted: true,
    ch: { k: 0, p: 0, t: 0, d: today },
    cl: [false, false, false],
    weekly: createDefaultWeeklyProgress(),
    history: [],
    rankedPoints: 300,
    bestRankedPoints: 300,
    st: { p: 0, k: 0, w: 0, hs: 0, dmg: 0 },
  };
}

export function mergeHudLayout(saved?: Partial<HudLayoutMap>): HudLayoutMap {
  const base = cloneDefaultHudLayout();
  if (!saved || typeof saved !== 'object') return base;
  (Object.keys(base) as HudModuleId[]).forEach((id) => {
    const entry = saved[id];
    if (entry && typeof entry === 'object') {
      base[id] = {
        xPct: typeof entry.xPct === 'number' ? Math.max(5, Math.min(95, entry.xPct)) : base[id].xPct,
        yPct: typeof entry.yPct === 'number' ? Math.max(5, Math.min(95, entry.yPct)) : base[id].yPct,
        scale: typeof entry.scale === 'number' ? Math.max(0.7, Math.min(1.4, entry.scale)) : base[id].scale,
        opacity: typeof entry.opacity === 'number' ? Math.max(0.35, Math.min(1, entry.opacity)) : base[id].opacity,
        visible: typeof entry.visible === 'boolean' ? entry.visible : base[id].visible,
      };
    }
  });
  // Auto-heal legacy/misplaced status cards positioned near the top edge where they clip & collide with the top bar
  if (base.status.yPct < 42) {
    base.status = { ...DEFAULT_HUD_LAYOUT.status };
  }
  return base;
}

export const SAVED_HUD_SLOTS_STORAGE_KEY = 'mhp_saved_huds_v1';

export const HUD_SLOT_DEFAULTS: { id: SavedHudSlotId; defaultName: string; hint: string }[] = [
  { id: 'slot1', defaultName: 'HUD 1 · Principal', hint: 'Battle Royale' },
  { id: 'slot2', defaultName: 'HUD 2 · 4 Dedos', hint: 'Claw / Mobile' },
  { id: 'slot3', defaultName: 'HUD 3 · Clash', hint: 'CS 4v4 / Rápido' },
];

const VALID_HUD_SLOT_IDS: SavedHudSlotId[] = ['slot1', 'slot2', 'slot3'];

export function sanitizeSavedHudSlots(
  raw: unknown,
): Partial<Record<SavedHudSlotId, SavedHudSlot>> {
  const result: Partial<Record<SavedHudSlotId, SavedHudSlot>> = {};
  if (!raw || typeof raw !== 'object') return result;
  const obj = raw as Record<string, unknown>;
  for (const id of VALID_HUD_SLOT_IDS) {
    const entry = obj[id];
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    if (!rec.layout || typeof rec.layout !== 'object') continue;
    const defMeta = HUD_SLOT_DEFAULTS.find((d) => d.id === id);
    const rawName = typeof rec.name === 'string' ? rec.name.trim().slice(0, 28) : '';
    result[id] = {
      id,
      name: rawName || defMeta?.defaultName || id.toUpperCase(),
      updatedAt: typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? rec.updatedAt : Date.now(),
      layout: mergeHudLayout(rec.layout as Partial<HudLayoutMap>),
      custom: mergeHudCustom(rec.custom as Partial<HudCustomStyle>),
      touchHud: typeof rec.touchHud === 'boolean' ? rec.touchHud : undefined,
    };
  }
  return result;
}

export function loadSavedHudSlots(
  fromLoadout?: unknown,
): Partial<Record<SavedHudSlotId, SavedHudSlot>> {
  const fromLo = sanitizeSavedHudSlots(fromLoadout);
  let fromBackup: Partial<Record<SavedHudSlotId, SavedHudSlot>> = {};
  try {
    const raw = localStorage.getItem(SAVED_HUD_SLOTS_STORAGE_KEY);
    if (raw) {
      fromBackup = sanitizeSavedHudSlots(JSON.parse(raw));
    }
  } catch {
    // ignore storage read errors
  }
  const merged: Partial<Record<SavedHudSlotId, SavedHudSlot>> = {};
  for (const id of VALID_HUD_SLOT_IDS) {
    const a = fromLo[id];
    const b = fromBackup[id];
    if (a && b) {
      merged[id] = a.updatedAt >= b.updatedAt ? a : b;
    } else if (a) {
      merged[id] = a;
    } else if (b) {
      merged[id] = b;
    }
  }
  return merged;
}

export function saveHudSlotsBackup(
  slots: Partial<Record<SavedHudSlotId, SavedHudSlot>> | undefined,
): void {
  try {
    localStorage.setItem(
      SAVED_HUD_SLOTS_STORAGE_KEY,
      JSON.stringify(sanitizeSavedHudSlots(slots)),
    );
  } catch {
    // ignore storage write errors
  }
}

export function loadSavedLoadout(): LoadoutConfig {
  try {
    const raw = localStorage.getItem('mhp_v2_lo');
    if (raw) {
      const parsed = JSON.parse(raw);
      const baseSens = typeof parsed.sens === 'number' ? parsed.sens : DEFAULT_LOADOUT.sens;
      const mergedLayout = mergeHudLayout(parsed.hudLayout);
      if (
        !parsed.hudV3Fixed &&
        Math.abs(mergedLayout.status.xPct - 11) < 2 &&
        Math.abs(mergedLayout.status.yPct - 87) < 3
      ) {
        mergedLayout.status = { ...DEFAULT_HUD_LAYOUT.status };
        mergedLayout.squad = { ...DEFAULT_HUD_LAYOUT.squad };
        mergedLayout.prompt = { ...DEFAULT_HUD_LAYOUT.prompt };
      }
      if (!parsed.hudV4Fixed) {
        mergedLayout.touchRight = { ...DEFAULT_HUD_LAYOUT.touchRight };
        mergedLayout.touchFireLeft = { ...DEFAULT_HUD_LAYOUT.touchFireLeft };
      }
      if (!parsed.hudV5Fixed && mergedLayout.actions.xPct >= 10 && mergedLayout.actions.yPct <= 8) {
        mergedLayout.actions = { ...DEFAULT_HUD_LAYOUT.actions };
      }
      // Migrate players to the new 10-hero GLB roster (Coelha Cyber = hr 1)
      const validHr =
        parsed.glbHeroesV1 && typeof parsed.hr === 'number' && parsed.hr >= 1 && parsed.hr <= HEROES.length
          ? parsed.hr
          : 1;
      const validPri =
        typeof parsed.pri === 'number' && parsed.pri >= 0 && parsed.pri < WEAPONS.length
          ? parsed.pri
          : DEFAULT_LOADOUT.pri;
      const merged: LoadoutConfig = {
        ...DEFAULT_LOADOUT,
        ...parsed,
        pri: validPri,
        hr: validHr,
        wx:
          typeof parsed.wx === 'number' && parsed.wx >= 0 && parsed.wx < WEATHER_PRESETS.length
            ? parsed.wx
            : 0,
        ou: 0,
        an: 0,
        vf: isCeoVerified(),
        sens: baseSens,
        sensFirstPerson: typeof parsed.sensFirstPerson === 'number' ? parsed.sensFirstPerson : baseSens,
        sensThirdPerson: typeof parsed.sensThirdPerson === 'number' ? parsed.sensThirdPerson : baseSens,
        keybinds: { ...DEFAULT_KEYBINDS, ...(parsed.keybinds || {}) },
        dynamicWeather: typeof parsed.dynamicWeather === 'boolean' ? parsed.dynamicWeather : true,
        parachuteSkin: typeof parsed.parachuteSkin === 'number' ? parsed.parachuteSkin : 0,
        particleDensity: (parsed.particleDensity ?? parsed.q ?? DEFAULT_LOADOUT.particleDensity) as ParticleDensityLevel,
        targetFps:
          parsed.targetFps === 60 || parsed.targetFps === 90 || parsed.targetFps === 120 || parsed.targetFps === 144
            ? parsed.targetFps
            : 120,
        dynamicRes:
          !localStorage.getItem('mhp_perf_v400')
            ? true
            : typeof parsed.dynamicRes === 'boolean'
              ? parsed.dynamicRes
              : DEFAULT_LOADOUT.dynamicRes,
        autoFpsOptimize:
          !localStorage.getItem('mhp_perf_v400')
            ? true
            : typeof parsed.autoFpsOptimize === 'boolean'
              ? parsed.autoFpsOptimize
              : true,
        grassDensity:
          parsed.grassDensity === 0 || parsed.grassDensity === 1 || parsed.grassDensity === 2
            ? parsed.grassDensity
            : DEFAULT_LOADOUT.grassDensity,
        unityPostProcess:
          isCoarsePointer && !localStorage.getItem('mhp_mobile_perf_v401')
            ? false
            : !parsed.unityHdrV2
              ? !isCoarsePointer
              : typeof parsed.unityPostProcess === 'boolean'
                ? parsed.unityPostProcess
                : DEFAULT_LOADOUT.unityPostProcess,
        unityBloom:
          isCoarsePointer && !localStorage.getItem('mhp_mobile_perf_v401')
            ? false
            : !parsed.unityHdrV2
              ? !isCoarsePointer
              : typeof parsed.unityBloom === 'boolean'
                ? parsed.unityBloom
                : DEFAULT_LOADOUT.unityBloom,
        unityReflections:
          !parsed.unityHdrV2
            ? !isCoarsePointer
            : typeof parsed.unityReflections === 'boolean'
              ? parsed.unityReflections
              : DEFAULT_LOADOUT.unityReflections,
        matchMode: parsed.matchMode === 'ranked' ? 'ranked' : 'classic',
        mapId: normalizeMapId(parsed.mapId),
        gameFormat: normalizeGameFormat(parsed.gameFormat, normalizeMapId(parsed.mapId)),
        hudLayout: mergedLayout,
        hudCustom: mergeHudCustom(parsed.hudCustom),
        savedHudSlots: loadSavedHudSlots(parsed.savedHudSlots),
        activeHudSlotId:
          parsed.activeHudSlotId === 'slot1' ||
          parsed.activeHudSlotId === 'slot2' ||
          parsed.activeHudSlotId === 'slot3'
            ? parsed.activeHudSlotId
            : null,
        modularOutfit:
          parsed.modularOutfit && typeof parsed.modularOutfit === 'object'
            ? { ...DEFAULT_MODULAR_OUTFIT, ...parsed.modularOutfit }
            : { ...DEFAULT_MODULAR_OUTFIT },
        customGlbId: typeof parsed.customGlbId === 'string' && parsed.customGlbId.length > 0 ? parsed.customGlbId : null,
        customGlbName: typeof parsed.customGlbName === 'string' ? parsed.customGlbName : undefined,
      };
      // One-time ultra-light rescue for mobile devices previously stuck in heavy Ultra/Shadow presets (incl. PC cloud sync)
      if (isCoarsePointer && !localStorage.getItem('mhp_mobile_perf_v401')) {
        const memGb = ((navigator as unknown as { deviceMemory?: number }).deviceMemory || 4);
        const cores = navigator.hardwareConcurrency || 4;
        if (merged.q >= 2 || merged.sh || memGb <= 4 || cores <= 6) {
          merged.q = memGb <= 4 ? 0 : 1;
          merged.vd = 0;
          merged.sh = false;
          merged.particleDensity = memGb <= 4 ? 0 : 1;
          merged.grassDensity = memGb <= 4 ? 0 : 1;
          merged.unityReflections = memGb > 4;
          merged.targetFps = 120;
          merged.dynamicRes = true;
          merged.autoFpsOptimize = true;
        }
      }
      // One-time v9.2.0 deep performance rescue for mobile devices so previously saved Ultra/Shadow/Bloom/Grass presets stop causing freezes
      if (isCoarsePointer && !localStorage.getItem('mhp_perf_rescue_v920')) {
        const memGb = ((navigator as unknown as { deviceMemory?: number }).deviceMemory || 4);
        merged.q = Math.min(merged.q, memGb <= 4 ? 0 : 1) as 0 | 1 | 2 | 3;
        merged.vd = 0;
        merged.sh = false;
        merged.grassDensity = 0;
        merged.unityPostProcess = false;
        merged.unityBloom = false;
        merged.particleDensity = memGb <= 4 ? 0 : 1;
        merged.dynamicRes = true;
        merged.autoFpsOptimize = true;
      }
      // One-time upgrade to the new Call of Duty Mobile HUD layout & crisp tactical theme
      if (!localStorage.getItem('mhp_codm_hud_v1')) {
        merged.hudLayout = cloneDefaultHudLayout();
        merged.hudCustom = { ...DEFAULT_HUD_CUSTOM };
      }
      if (merged.gameFormat === 'br' && !isLargeIslandMapId(merged.mapId)) {
        merged.mapId = 'a_ilha';
      }
      try {
        if (isCoarsePointer) {
          localStorage.setItem('mhp_mobile_perf_v301', '1');
          localStorage.setItem('mhp_mobile_perf_v400', '1');
          localStorage.setItem('mhp_mobile_perf_v401', '1');
          localStorage.setItem('mhp_perf_rescue_v920', '1');
        }
        localStorage.setItem('mhp_codm_hud_v1', '1');
        localStorage.setItem('mhp_perf_v352', '1');
        localStorage.setItem('mhp_perf_v400', '1');
      } catch {
        // ignore storage restrictions
      }
      merged.gfxPreset = resolveGraphicsPreset(merged);
      return merged;
    }
    const legacy = localStorage.getItem('mhp');
    if (legacy) {
      const parsed = JSON.parse(legacy);
      const baseSens = typeof parsed.sens === 'number' ? parsed.sens : DEFAULT_LOADOUT.sens;
      const merged: LoadoutConfig = {
        ...DEFAULT_LOADOUT,
        ...parsed,
        hr: 1,
        wx:
          typeof parsed.wx === 'number' && parsed.wx >= 0 && parsed.wx < WEATHER_PRESETS.length
            ? parsed.wx
            : 0,
        ou: 0,
        an: 0,
        sens: baseSens,
        sensFirstPerson: baseSens,
        sensThirdPerson: baseSens,
        keybinds: { ...DEFAULT_KEYBINDS },
        vf: isCeoVerified(),
        sil: Boolean(parsed.sil),
        mu: parsed.mu !== 0,
        sh: parsed.sh !== 0,
        fp: parsed.fp !== 0,
        vb: parsed.vb !== 0,
        sd: parsed.sd !== 0,
        targetFps: 120,
      };
      merged.particleDensity = (merged.q ?? DEFAULT_LOADOUT.particleDensity) as ParticleDensityLevel;
      merged.gfxPreset = resolveGraphicsPreset(merged);
      return merged;
    }
  } catch {
    // ignore storage errors
  }
  return {
    ...DEFAULT_LOADOUT,
    vf: isCeoVerified(),
    keybinds: { ...DEFAULT_KEYBINDS },
    savedHudSlots: loadSavedHudSlots(),
    activeHudSlotId: null,
  };
}

export function loadSavedInventory(): PlayerInventory {
  const def = createDefaultInventory();
  const currentWeek = getIsoWeekKey();
  try {
    const raw = localStorage.getItem('mhp_v2_inv') || localStorage.getItem('mhp2');
    if (raw) {
      const parsed = JSON.parse(raw);
      const sameWeek = parsed.weekly && parsed.weekly.weekKey === currentWeek;
      const weekly: WeeklyMissionProgress = sameWeek
        ? {
            ...createDefaultWeeklyProgress(currentWeek),
            ...parsed.weekly,
            claimed: [
              Boolean(parsed.weekly.claimed?.[0]),
              Boolean(parsed.weekly.claimed?.[1]),
              Boolean(parsed.weekly.claimed?.[2]),
              Boolean(parsed.weekly.claimed?.[3]),
            ],
          }
        : createDefaultWeeklyProgress(currentWeek);

      const needs5kBonus = !parsed.bonus5kGranted;
      const baseG = typeof parsed.g === 'number' ? parsed.g : 0;
      const baseD = typeof parsed.d === 'number' ? parsed.d : 0;
      const legacyOwn: string[] = Array.isArray(parsed.own) ? parsed.own : [];
      // Clean legacy hero/outfit/anime keys when migrating to the new GLB roster
      const cleanedOwn = parsed.glbHeroesV1
        ? legacyOwn
        : legacyOwn.filter((k) => !/^hr(?!1$)\d+$/.test(k) && !/^ou([1-9]\d*)$/.test(k) && !/^an\d+$/.test(k));

      const merged: PlayerInventory = {
        ...def,
        ...parsed,
        g: needs5kBonus ? baseG + 5000 : baseG,
        d: needs5kBonus ? baseD + 5000 : baseD,
        bonus5kGranted: true,
        likes: typeof parsed.likes === 'number' ? Math.max(0, parsed.likes) : 0,
        likedIds: Array.isArray(parsed.likedIds) ? parsed.likedIds : [],
        own: Array.from(new Set([...def.own, ...cleanedOwn])),
        st: { ...def.st, ...(parsed.st || {}) },
        ch: { ...def.ch, ...(parsed.ch || {}) },
        cl: [Boolean(parsed.cl?.[0]), Boolean(parsed.cl?.[1]), Boolean(parsed.cl?.[2])],
        weekly,
        history: Array.isArray(parsed.history) ? parsed.history.slice(-20) : [],
        rankedPoints: typeof parsed.rankedPoints === 'number' ? Math.max(0, parsed.rankedPoints) : def.rankedPoints,
        bestRankedPoints:
          typeof parsed.bestRankedPoints === 'number'
            ? Math.max(0, parsed.bestRankedPoints)
            : typeof parsed.rankedPoints === 'number'
              ? Math.max(0, parsed.rankedPoints)
              : def.bestRankedPoints,
      };
      return merged;
    }
  } catch {
    // ignore
  }
  return def;
}

export function saveLoadout(lo: LoadoutConfig): void {
  try {
    const cleanSlots = sanitizeSavedHudSlots(lo.savedHudSlots);
    localStorage.setItem(
      'mhp_v2_lo',
      JSON.stringify({
        ...lo,
        savedHudSlots: cleanSlots,
        hudV3Fixed: true,
        hudV4Fixed: true,
        hudV5Fixed: true,
        glareFixV1: true,
        glbHeroesV1: true,
        unityHdrV2: true,
      }),
    );
    saveHudSlotsBackup(cleanSlots);
  } catch {
    // ignore
  }
}

export function saveInventory(inv: PlayerInventory): void {
  try {
    localStorage.setItem('mhp_v2_inv', JSON.stringify({ ...inv, glbHeroesV1: true }));
  } catch {
    // ignore
  }
}

export function getPassLevel(xp: number): number {
  return Math.floor((xp || 0) / 100) + 1;
}

export const DEFAULT_FRIENDS: FriendItem[] = [
  { id: 'fr_kaio', nick: 'KaioBR', level: 14, status: 'online', sel: 0, hr: 1, ou: 0, an: 0, bn: 1, pri: 2, ws: 8, likes: 48, hasElitePass: true },
  { id: 'fr_maju', nick: 'MajuSniper', level: 19, status: 'online', sel: 1, hr: 8, ou: 0, an: 0, bn: 2, pri: 15, ws: 27, likes: 86, hasElitePass: true },
  { id: 'fr_davi', nick: 'DaviTático', level: 9, status: 'online', sel: 2, hr: 2, ou: 0, an: 0, bn: 3, pri: 16, ws: 12, likes: 21 },
  { id: 'fr_luana', nick: 'LuanaPro', level: 22, status: 'ingame', sel: 3, hr: 7, ou: 0, an: 0, bn: 5, pri: 13, ws: 10, likes: 134, hasElitePass: true },
  { id: 'fr_pedro', nick: 'PedroFPS', level: 7, status: 'offline', sel: 0, hr: 3, ou: 0, an: 0, bn: 0, pri: 17, ws: 8, likes: 12 },
  { id: 'fr_rafa', nick: 'RafaNinja', level: 12, status: 'offline', sel: 2, hr: 4, ou: 0, an: 0, bn: 4, pri: 0, ws: 24, likes: 35 },
];

export function resolveFriendLook(f: FriendItem): CharacterLook {
  return {
    ...(BASE_CHARACTERS[f.sel] || BASE_CHARACTERS[0]),
    ...(HEROES[Math.max(0, (f.hr || 1) - 1)] || HEROES[0]),
    playerNick: f.nick,
    verified: Boolean(f.verified),
  };
}

export function buildLookSummary(lo: LoadoutConfig, hasElitePass = false) {
  return {
    sel: lo.sel,
    hr: lo.hr,
    ou: lo.ou,
    an: lo.an,
    bn: lo.bn,
    pri: lo.pri,
    ws: lo.ws,
    hasElitePass,
    verified: Boolean(lo.vf),
  };
}

export function resolveLookSummary(look: {
  sel: number;
  hr: number;
  ou: number;
  an: number;
  verified?: boolean;
  nick?: string;
}): CharacterLook {
  return {
    ...(BASE_CHARACTERS[look.sel] || BASE_CHARACTERS[0]),
    ...(HEROES[Math.max(0, (look.hr || 1) - 1)] || HEROES[0]),
    playerNick: look.nick,
    verified: Boolean(look.verified),
  };
}

export function getOrCreatePlayerId(): string {
  const storageKey = 'mhp_v2_pid';
  try {
    const existing = localStorage.getItem(storageKey);
    if (existing && /^MHP-[A-Z0-9]{4,8}$/.test(existing)) {
      return existing;
    }
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    const pid = `MHP-${code}`;
    localStorage.setItem(storageKey, pid);
    return pid;
  } catch {
    return `MHP-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  }
}

export function loadSavedFriends(): FriendItem[] {
  try {
    const raw = localStorage.getItem('mhp_v2_friends');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_FRIENDS.map((f) => ({ ...f }));
}

export function saveFriends(friends: FriendItem[]): void {
  try {
    localStorage.setItem('mhp_v2_friends', JSON.stringify(friends));
  } catch {
    // ignore
  }
}

export const APP_VERSION = 'v9.2.0';
export const LATEST_GAME_UPDATE = {
  version: APP_VERSION,
  kicker: 'OTIMIZAÇÃO PROFUNDA ANTI-TRAVAMENTO + CORREÇÃO GERAL DE BUGS',
  title: 'Miniheropro v9.2.0 — Motor Leve, Sem Travamentos e Carregamento Instantâneo',
  summary:
    'Otimização pesada em todo o motor 3D: eliminados os downloads de 21 MB de skins para bots na partida, materiais ultra-pesados convertidos para shaders rápidos, texturas e terreno até 4x mais leves no celular, correção de vazamentos de memória e lobby direto em máxima fluidez.',
  highlights: [
    'Fim dos travamentos ao iniciar partida: bots otimizados sem sobrecarregar RAM/GPU e sem baixar dezenas de modelos simultâneos',
    'Shaders e materiais até 50% mais leves em casas, ruas, armas, avião, veículos e lobby mantendo o visual realista UE 5.9',
    'Carregamento até 4x mais rápido no celular com texturas adaptativas, grama sob demanda e loop pausado sem gastar CPU nas telas iniciais',
    'Vazamentos de memória corrigidos na Zona Danger e caixas de suprimentos + limpeza total de filtros lentos sobre o jogo',
  ],
} as const;
export const GAME_SLUG = 'mini-hero-pro';
export const PUBLIC_PLAY_URL = 'https://ais-pre-o2wulpdk4yf5ja7putdkji-550480304714.us-east1.run.app';

export function getPublicOrigin(): string {
  if (typeof window === 'undefined') return PUBLIC_PLAY_URL;
  const host = window.location.hostname || '';
  if (host === 'localhost' || host === '127.0.0.1') {
    return PUBLIC_PLAY_URL;
  }
  return window.location.origin.replace(/\/+$/, '');
}

export function getPublicPlayBaseUrl(): string {
  return getPublicOrigin();
}

export function getPublicSiteUrl(subpath?: 'android' | 'ios' | 'beta' | 'jogar'): string {
  const origin = getPublicOrigin();
  if (!subpath || subpath === 'beta') return `${origin}/?site=1`;
  if (subpath === 'jogar') return `${origin}/`;
  return `${origin}/?site=1&guide=${subpath}`;
}

export function buildShareInviteUrl(playerId: string, mapId: string, matchMode: string): string {
  const origin = getPublicOrigin();
  const params = new URLSearchParams({
    convite: playerId,
    mapa: mapId,
    modo: matchMode,
  });
  return `${origin}/?${params.toString()}`;
}
