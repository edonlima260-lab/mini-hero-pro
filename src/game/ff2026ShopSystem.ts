import {
  BANNERS,
  HEROES,
  PARACHUTE_SKINS,
  SHOP_CATALOG,
  WEAPON_SKINS,
  itemDisplayName,
} from './constants';
import { PROFILE_AVATARS } from './heroPortraits';
import type { LoadoutConfig, ModularOutfitConfig } from './types';

export type ItemRarityTier = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export interface ShopTransactionRequest {
  costCoins?: number;
  costDiamonds?: number;
  rewardCoins?: number;
  rewardDiamonds?: number;
  rewardXp?: number;
  unlockKeys?: string[];
  label: string;
}

export interface RarityMeta {
  tier: ItemRarityTier;
  label: string;
  border: string;
  bg: string;
  text: string;
  glow: string;
  barColor: string;
}

export const RARITY_META: Record<ItemRarityTier, RarityMeta> = {
  common: {
    tier: 'common',
    label: 'COMUM',
    border: 'border-slate-500/40',
    bg: 'bg-slate-800/70',
    text: 'text-slate-300',
    glow: 'rgba(148,163,184,0.18)',
    barColor: '#94a3b8',
  },
  rare: {
    tier: 'rare',
    label: 'RARO',
    border: 'border-sky-400/55',
    bg: 'bg-sky-950/60',
    text: 'text-sky-300',
    glow: 'rgba(56,189,248,0.24)',
    barColor: '#38bdf8',
  },
  epic: {
    tier: 'epic',
    label: 'ÉPICO',
    border: 'border-purple-400/65',
    bg: 'bg-purple-950/60',
    text: 'text-purple-300',
    glow: 'rgba(168,85,247,0.28)',
    barColor: '#c084fc',
  },
  legendary: {
    tier: 'legendary',
    label: 'LENDÁRIO',
    border: 'border-amber-400/75',
    bg: 'bg-amber-950/55',
    text: 'text-amber-300',
    glow: 'rgba(251,191,36,0.34)',
    barColor: '#fbbf24',
  },
  mythic: {
    tier: 'mythic',
    label: 'ARTEFATO MÍTICO',
    border: 'border-rose-400/85',
    bg: 'bg-gradient-to-br from-rose-950/75 via-amber-950/55 to-slate-950/85',
    text: 'text-rose-200',
    glow: 'rgba(244,63,94,0.42)',
    barColor: '#fb7185',
  },
};

export interface WeaponSkinAttributeBonus {
  label: string;
  delta: '++' | '+' | '-';
  value: number; // 0..100 visual bar
}

export function getItemRarity(key: string): RarityMeta {
  const prefix = key.slice(0, 2);
  const idx = Number(key.slice(2));
  if (prefix === 'ws') {
    const skin = WEAPON_SKINS[idx];
    if (skin?.isRoyaleLegendary) return RARITY_META.mythic;
    if (skin?.isEvo) return RARITY_META.legendary;
    if (skin?.isGlowing || skin?.effectType) return RARITY_META.epic;
    const price = SHOP_CATALOG[key]?.[0] ?? 0;
    if (price >= 180) return RARITY_META.epic;
    if (price >= 80) return RARITY_META.rare;
    return RARITY_META.common;
  }
  if (prefix === 'hr') {
    const price = SHOP_CATALOG[key];
    if (!price) return RARITY_META.rare;
    if (price[1] === 'd' && price[0] >= 260) return RARITY_META.mythic;
    if (price[1] === 'd' && price[0] >= 180) return RARITY_META.legendary;
    if (price[1] === 'd') return RARITY_META.epic;
    return RARITY_META.rare;
  }
  if (prefix === 'em') return RARITY_META.epic;
  if (prefix === 'ps') {
    const price = SHOP_CATALOG[key]?.[0] ?? 0;
    return price >= 100 ? RARITY_META.epic : RARITY_META.rare;
  }
  if (prefix === 'bn' || prefix === 'av') {
    const price = SHOP_CATALOG[key];
    if (price?.[1] === 'd' && price[0] >= 75) return RARITY_META.legendary;
    if (price?.[1] === 'd') return RARITY_META.epic;
    return RARITY_META.rare;
  }
  return RARITY_META.common;
}

export function getWeaponSkinAttributes(skinIdx: number): WeaponSkinAttributeBonus[] {
  const skin = WEAPON_SKINS[skinIdx];
  if (!skin) return [];
  if (skin.isRoyaleLegendary) {
    return [
      { label: 'Dano', delta: '++', value: 96 },
      { label: 'Cadência', delta: '++', value: 92 },
      { label: 'Precisão', delta: '+', value: 88 },
    ];
  }
  if (skin.isEvo) {
    return [
      { label: 'Dano', delta: '++', value: 90 },
      { label: 'Cadência', delta: '+', value: 84 },
      { label: 'Recarga', delta: '+', value: 80 },
    ];
  }
  const seed = (skinIdx * 7 + 3) % 4;
  if (seed === 0) {
    return [
      { label: 'Dano', delta: '+', value: 78 },
      { label: 'Precisão', delta: '+', value: 76 },
    ];
  }
  if (seed === 1) {
    return [
      { label: 'Cadência', delta: '++', value: 82 },
      { label: 'Alcance', delta: '+', value: 72 },
    ];
  }
  if (seed === 2) {
    return [
      { label: 'Precisão', delta: '++', value: 84 },
      { label: 'Recarga', delta: '+', value: 74 },
    ];
  }
  return [
    { label: 'Dano', delta: '+', value: 76 },
    { label: 'Carregador', delta: '+', value: 78 },
  ];
}

export interface ShopBundleDef {
  id: string;
  name: string;
  tagline: string;
  rarity: ItemRarityTier;
  heroIdx: number;
  weaponSkinIdx: number;
  itemKeys: string[];
  originalDiamonds: number;
  bundleDiamonds: number;
  accentHex: string;
}

export const FF2026_BUNDLES: ShopBundleDef[] = [
  {
    id: 'bundle_panico_ghostface_real',
    name: 'Pacote Pânico — Ghostface Realista',
    tagline: 'Máscara & Capa 3D Realista + HK416A5 Canção Demoníaca Mítica + Emote',
    rarity: 'mythic',
    heroIdx: 30,
    weaponSkinIdx: 50,
    itemKeys: ['hr30', 'ws50', 'ps1', 'bn3', 'em5'],
    originalDiamonds: 840,
    bundleDiamonds: 449,
    accentHex: '#ef4444',
  },
  {
    id: 'bundle_codm_ghost_jawbone',
    name: 'Pacote Ghost Jawbone — CODM TF141',
    tagline: 'Operador Caveira & Capa Tática + SIG MCX Estrela da Manhã Mítica',
    rarity: 'mythic',
    heroIdx: 31,
    weaponSkinIdx: 51,
    itemKeys: ['hr31', 'ws51', 'ps10', 'bn8', 'em1'],
    originalDiamonds: 860,
    bundleDiamonds: 459,
    accentHex: '#f59e0b',
  },
  {
    id: 'bundle_codm_spectre_t3_mythic',
    name: 'Pacote Spectre T-3 Mítico — CODM',
    tagline: 'Exoesqueleto Visor & Katana Neon + MP7A1 Cyber Legend + Dark Matter',
    rarity: 'mythic',
    heroIdx: 34,
    weaponSkinIdx: 52,
    itemKeys: ['hr34', 'ws52', 'ws49', 'ps12', 'em6'],
    originalDiamonds: 920,
    bundleDiamonds: 489,
    accentHex: '#38bdf8',
  },
  {
    id: 'bundle_sentinela_scifi_real',
    name: 'Pacote Sentinela Sci-Fi UE5',
    tagline: 'Armadura Titânio Neon + AS VAL Railgun HDR + Avatar Exclusivo',
    rarity: 'mythic',
    heroIdx: 29,
    weaponSkinIdx: 31,
    itemKeys: ['hr29', 'ws31', 'ps4', 'av33', 'em1'],
    originalDiamonds: 780,
    bundleDiamonds: 419,
    accentHex: '#22d3ee',
  },
  {
    id: 'bundle_operador_tatico_ue5',
    name: 'Pacote Operador Tático UE5',
    tagline: 'Forças Especiais Multicam + HK416A5 Selva + Paraquedas + Emote',
    rarity: 'mythic',
    heroIdx: 26,
    weaponSkinIdx: 33,
    itemKeys: ['hr26', 'ws33', 'ps2', 'bn6', 'em1'],
    originalDiamonds: 690,
    bundleDiamonds: 379,
    accentHex: '#84cc16',
  },
  {
    id: 'bundle_soldado_elite_tier1',
    name: 'Pacote Soldado de Elite Tier 1',
    tagline: 'Operador Noturno NVG 4 Lentes + MP7A1 Carbono + Banner Guerra',
    rarity: 'mythic',
    heroIdx: 27,
    weaponSkinIdx: 37,
    itemKeys: ['hr27', 'ws37', 'ps6', 'bn8', 'em5'],
    originalDiamonds: 720,
    bundleDiamonds: 399,
    accentHex: '#38bdf8',
  },
  {
    id: 'bundle_lobo_max',
    name: 'Pacote Lobo Alfa MAX',
    tagline: 'Operador 3D GLB + HK416A5 Mastercraft + Paraquedas + Emote Booyah',
    rarity: 'mythic',
    heroIdx: 4,
    weaponSkinIdx: 24,
    itemKeys: ['hr4', 'ws24', 'ps3', 'bn5', 'em1'],
    originalDiamonds: 640,
    bundleDiamonds: 349,
    accentHex: '#38bdf8',
  },
  {
    id: 'bundle_bope_2026',
    name: 'Pacote Capitão BOPE 2026',
    tagline: 'Força Especial Brasileira + ParaFAL 7.62 BOPE + Banner Guerra',
    rarity: 'legendary',
    heroIdx: 20,
    weaponSkinIdx: 32,
    itemKeys: ['hr20', 'ws32', 'ps5', 'bn8', 'em5'],
    originalDiamonds: 560,
    bundleDiamonds: 299,
    accentHex: '#f59e0b',
  },
  {
    id: 'bundle_coelha_cyber',
    name: 'Pacote Coelha Cyber Neon',
    tagline: 'Visual Cyber 2026 + Arma Plasma + Avatar Animado',
    rarity: 'legendary',
    heroIdx: 1,
    weaponSkinIdx: 17,
    itemKeys: ['hr1', 'ws17', 'ps4', 'av6', 'em3'],
    originalDiamonds: 520,
    bundleDiamonds: 279,
    accentHex: '#ec4899',
  },
  {
    id: 'bundle_jenny_estelar',
    name: 'Pacote Jenny Frota Estelar',
    tagline: 'Comandante Espacial + Arma Estelar HDR + Paraquedas Ártico',
    rarity: 'epic',
    heroIdx: 8,
    weaponSkinIdx: 18,
    itemKeys: ['hr8', 'ws18', 'ps9', 'bn12', 'em6'],
    originalDiamonds: 490,
    bundleDiamonds: 259,
    accentHex: '#a855f7',
  },
  {
    id: 'bundle_sombra_urbana',
    name: 'Pacote Sombra Urbana Stealth',
    tagline: 'Infiltrador Noturno + Rifle Furtivo + Emote Flexão Tática',
    rarity: 'epic',
    heroIdx: 3,
    weaponSkinIdx: 9,
    itemKeys: ['hr3', 'ws9', 'ps7', 'bn4', 'em4'],
    originalDiamonds: 420,
    bundleDiamonds: 219,
    accentHex: '#10b981',
  },
];

export interface DailyDealItem {
  key: string;
  discountPct: number;
  originalPrice: number;
  salePrice: number;
  currency: 'g' | 'd';
}

function getDaySeed(): number {
  const now = new Date();
  return now.getFullYear() * 1000 + now.getMonth() * 40 + now.getDate();
}

export function getDailyDeals(): DailyDealItem[] {
  const seed = getDaySeed();
  const candidates = Object.entries(SHOP_CATALOG).filter(
    ([k]) => k.startsWith('hr') || k.startsWith('ws') || k.startsWith('ps') || k.startsWith('em'),
  );
  if (candidates.length === 0) return [];
  const deals: DailyDealItem[] = [];
  const used = new Set<string>();
  const discounts = [50, 45, 40, 35, 40, 30];
  for (let i = 0; i < 6; i++) {
    const idx = (seed * 17 + i * 13 + i * i * 7) % candidates.length;
    const [key, [price, cur]] = candidates[idx];
    if (used.has(key)) continue;
    used.add(key);
    const pct = discounts[i % discounts.length];
    deals.push({
      key,
      discountPct: pct,
      originalPrice: price,
      salePrice: Math.max(10, Math.round((price * (100 - pct)) / 100)),
      currency: cur,
    });
  }
  return deals;
}

export function getCountdownToMidnight(): string {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  const diffSec = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Loja Misteriosa (Mystery Shop with Spin-to-Reveal up to 90% OFF)
// ---------------------------------------------------------------------------
export interface MysteryShopState {
  dayKey: string;
  discountPct: number | null; // null = not spun yet today
  purchasedKeys: string[];
}

const MYSTERY_STORAGE_KEY = 'mhp_ff2026_mystery_shop_v1';

export const MYSTERY_SHOP_ITEMS = [
  'hr30',
  'hr31',
  'hr34',
  'ws49',
  'ws50',
  'ws51',
  'ws52',
  'ps10',
  'em1',
];

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function loadMysteryShopState(): MysteryShopState {
  const today = getTodayKey();
  try {
    const raw = window.localStorage.getItem(MYSTERY_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<MysteryShopState>;
      if (p && p.dayKey === today) {
        return {
          dayKey: today,
          discountPct: typeof p.discountPct === 'number' ? p.discountPct : null,
          purchasedKeys: Array.isArray(p.purchasedKeys) ? p.purchasedKeys.map(String) : [],
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { dayKey: today, discountPct: null, purchasedKeys: [] };
}

export function saveMysteryShopState(state: MysteryShopState): void {
  try {
    window.localStorage.setItem(MYSTERY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function rollMysteryDiscount(): number {
  const roll = Math.random();
  if (roll < 0.14) return 90;
  if (roll < 0.34) return 85;
  if (roll < 0.62) return 80;
  if (roll < 0.84) return 75;
  return 65;
}

// ---------------------------------------------------------------------------
// Shop Wallet Extras: Discount Coupons & Mythic Shards (Estilhaços)
// ---------------------------------------------------------------------------
export interface ShopWalletExtras {
  coupons50: number;
  coupons100: number;
  shards: number;
  cumulativeRechargeDiamonds: number;
  claimedRechargeMilestones: number[];
  giftedHistory: { friendName: string; itemLabel: string; sentAt: string }[];
}

const WALLET_EXTRAS_KEY = 'mhp_ff2026_wallet_extras_v1';

export function loadShopWalletExtras(): ShopWalletExtras {
  try {
    const raw = window.localStorage.getItem(WALLET_EXTRAS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<ShopWalletExtras>;
      return {
        coupons50: typeof p.coupons50 === 'number' ? Math.max(0, p.coupons50) : 1,
        coupons100: typeof p.coupons100 === 'number' ? Math.max(0, p.coupons100) : 1,
        shards: typeof p.shards === 'number' ? Math.max(0, p.shards) : 35,
        cumulativeRechargeDiamonds:
          typeof p.cumulativeRechargeDiamonds === 'number' ? Math.max(0, p.cumulativeRechargeDiamonds) : 0,
        claimedRechargeMilestones: Array.isArray(p.claimedRechargeMilestones)
          ? p.claimedRechargeMilestones.map(Number)
          : [],
        giftedHistory: Array.isArray(p.giftedHistory) ? p.giftedHistory.slice(0, 20) : [],
      };
    }
  } catch {
    // ignore
  }
  return {
    coupons50: 1,
    coupons100: 1,
    shards: 35,
    cumulativeRechargeDiamonds: 0,
    claimedRechargeMilestones: [],
    giftedHistory: [],
  };
}

export function saveShopWalletExtras(extras: ShopWalletExtras): void {
  try {
    window.localStorage.setItem(WALLET_EXTRAS_KEY, JSON.stringify(extras));
  } catch {
    // ignore
  }
}

export interface ShardExchangeItem {
  key: string;
  shardCost: number;
  rarity: ItemRarityTier;
}

export const SHARD_EXCHANGE_CATALOG: ShardExchangeItem[] = [
  { key: 'hr30', shardCost: 115, rarity: 'mythic' },
  { key: 'hr31', shardCost: 120, rarity: 'mythic' },
  { key: 'hr32', shardCost: 95, rarity: 'legendary' },
  { key: 'hr33', shardCost: 95, rarity: 'legendary' },
  { key: 'ws49', shardCost: 100, rarity: 'mythic' },
  { key: 'ws55', shardCost: 85, rarity: 'legendary' },
  { key: 'ps11', shardCost: 45, rarity: 'epic' },
  { key: 'em2', shardCost: 50, rarity: 'epic' },
];

// ---------------------------------------------------------------------------
// Sorte Royale 2026: Ouro Royale, Arma Royale & Escolha Royale (Faded Wheel)
// ---------------------------------------------------------------------------
export interface RoyalePrizeDef {
  id: string;
  label: string;
  rarity: ItemRarityTier;
  unlockKey?: string;
  coins?: number;
  diamonds?: number;
  shards?: number;
  coupon50?: number;
  grandPrize?: boolean;
}

export const OURO_ROYALE_PRIZES: RoyalePrizeDef[] = [
  { id: 'or_grand', label: 'Sombra Urbana (Herói 3D)', rarity: 'legendary', unlockKey: 'hr7', grandPrize: true },
  { id: 'or_ws1', label: 'Skin Tática Camuflada', rarity: 'epic', unlockKey: 'ws9' },
  { id: 'or_ps', label: 'Paraquedas Águia Dourada', rarity: 'epic', unlockKey: 'ps6' },
  { id: 'or_em', label: 'Emote Flexão Tática', rarity: 'epic', unlockKey: 'em4' },
  { id: 'or_bn', label: 'Banner Elite de Guerra', rarity: 'rare', unlockKey: 'bn6' },
  { id: 'or_av', label: 'Avatar Animado Guerra', rarity: 'rare', unlockKey: 'av4' },
  { id: 'or_sh', label: '+15 Estilhaços Míticos', rarity: 'rare', shards: 15 },
  { id: 'or_cp', label: 'Cupom -50 Dimas', rarity: 'rare', coupon50: 1 },
  { id: 'or_gold', label: '+450 Moedas de Ouro', rarity: 'common', coins: 450 },
];

export const ARMA_ROYALE_PRIZES: RoyalePrizeDef[] = [
  { id: 'ar_grand', label: 'CheyTac M200 Solar Evo HDR', rarity: 'mythic', unlockKey: 'ws27', grandPrize: true },
  { id: 'ar_evo2', label: 'ParaFAL 7.62 Fúria Evo', rarity: 'legendary', unlockKey: 'ws25' },
  { id: 'ar_evo3', label: 'HK416A5 Valkyrie Azul Evo', rarity: 'legendary', unlockKey: 'ws24' },
  { id: 'ar_real1', label: 'Benelli M4 Damasco Real', rarity: 'epic', unlockKey: 'ws38' },
  { id: 'ar_real2', label: 'SIG MCX Coyote Deserto', rarity: 'epic', unlockKey: 'ws35' },
  { id: 'ar_sh25', label: '+25 Estilhaços Míticos', rarity: 'rare', shards: 25 },
  { id: 'ar_cp', label: 'Cupom -50 Dimas', rarity: 'rare', coupon50: 1 },
  { id: 'ar_g', label: '+900 Moedas de Ouro', rarity: 'common', coins: 900 },
];

export const FADED_WHEEL_PRIZES: RoyalePrizeDef[] = [
  { id: 'fw_grand', label: 'Agente Terno Branco Mítico', rarity: 'mythic', unlockKey: 'hr10', grandPrize: true },
  { id: 'fw_sub', label: 'PKM Fornalha Térmica Evo', rarity: 'mythic', unlockKey: 'ws41' },
  { id: 'fw_em', label: 'Emote Moonwalk Lendário', rarity: 'legendary', unlockKey: 'em3' },
  { id: 'fw_ps', label: 'Paraquedas Relâmpago', rarity: 'epic', unlockKey: 'ps12' },
  { id: 'fw_bn', label: 'Banner Lendário Fogo', rarity: 'epic', unlockKey: 'bn18' },
  { id: 'fw_av', label: 'Avatar Animado Suprema', rarity: 'epic', unlockKey: 'av14' },
  { id: 'fw_sh30', label: '+30 Estilhaços Míticos', rarity: 'rare', shards: 30 },
  { id: 'fw_dm', label: '+120 Diamantes Bônus', rarity: 'rare', diamonds: 120 },
  { id: 'fw_cp', label: 'Cupom -50 Dimas', rarity: 'common', coupon50: 1 },
  { id: 'fw_g', label: '+1.200 Moedas de Ouro', rarity: 'common', coins: 1200 },
];

export const FADED_WHEEL_COSTS = [9, 19, 39, 69, 99, 149, 199, 299] as const;

export interface SorteRoyaleState {
  ouroPity: number; // 0..20
  armaPity: number; // 0..15
  fadedRemovedIds: string[]; // up to 2 eliminated before spinning
  fadedWonIds: string[]; // won slots
}

const SORTE_ROYALE_KEY = 'mhp_ff2026_sorte_royale_v1';

export function loadSorteRoyaleState(): SorteRoyaleState {
  try {
    const raw = window.localStorage.getItem(SORTE_ROYALE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SorteRoyaleState>;
      return {
        ouroPity: typeof p.ouroPity === 'number' ? Math.max(0, Math.min(20, p.ouroPity)) : 0,
        armaPity: typeof p.armaPity === 'number' ? Math.max(0, Math.min(15, p.armaPity)) : 0,
        fadedRemovedIds: Array.isArray(p.fadedRemovedIds) ? p.fadedRemovedIds.slice(0, 2).map(String) : [],
        fadedWonIds: Array.isArray(p.fadedWonIds) ? p.fadedWonIds.map(String) : [],
      };
    }
  } catch {
    // ignore
  }
  return { ouroPity: 0, armaPity: 0, fadedRemovedIds: [], fadedWonIds: [] };
}

export function saveSorteRoyaleState(state: SorteRoyaleState): void {
  try {
    window.localStorage.setItem(SORTE_ROYALE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Cofre (Vault) Presets 1 / 2 / 3
// ---------------------------------------------------------------------------
export interface VaultOutfitPreset {
  slot: 1 | 2 | 3;
  name: string;
  hr: number;
  pri: number;
  ws: number;
  parachuteSkin: number;
  bn: number;
  avatarId: number;
  modularOutfit?: ModularOutfitConfig;
}

const VAULT_PRESETS_KEY = 'mhp_ff2026_vault_presets_v1';

export function loadVaultPresets(fallbackLoadout: LoadoutConfig): VaultOutfitPreset[] {
  const defaults: VaultOutfitPreset[] = [
    {
      slot: 1,
      name: 'Combinação 1 · Rush',
      hr: fallbackLoadout.hr || 1,
      pri: fallbackLoadout.pri ?? 0,
      ws: fallbackLoadout.ws ?? 0,
      parachuteSkin: fallbackLoadout.parachuteSkin ?? 0,
      bn: fallbackLoadout.bn ?? 0,
      avatarId: fallbackLoadout.avatarId ?? 0,
      modularOutfit: fallbackLoadout.modularOutfit,
    },
    {
      slot: 2,
      name: 'Combinação 2 · Sniper',
      hr: Math.min(HEROES.length, Math.max(1, fallbackLoadout.hr || 4)),
      pri: 6,
      ws: fallbackLoadout.ws ?? 0,
      parachuteSkin: fallbackLoadout.parachuteSkin ?? 0,
      bn: fallbackLoadout.bn ?? 0,
      avatarId: fallbackLoadout.avatarId ?? 0,
    },
    {
      slot: 3,
      name: 'Combinação 3 · Elite',
      hr: Math.min(HEROES.length, Math.max(1, fallbackLoadout.hr || 1)),
      pri: 2,
      ws: fallbackLoadout.ws ?? 0,
      parachuteSkin: fallbackLoadout.parachuteSkin ?? 0,
      bn: fallbackLoadout.bn ?? 0,
      avatarId: fallbackLoadout.avatarId ?? 0,
    },
  ];
  try {
    const raw = window.localStorage.getItem(VAULT_PRESETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === 3) {
        return parsed as VaultOutfitPreset[];
      }
    }
  } catch {
    // ignore
  }
  return defaults;
}

export function saveVaultPresets(presets: VaultOutfitPreset[]): void {
  try {
    window.localStorage.setItem(VAULT_PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Cumulative Recharge Event Milestones
// ---------------------------------------------------------------------------
export interface RechargeMilestoneDef {
  id: number;
  targetDiamonds: number;
  title: string;
  subtitle: string;
  unlockKey?: string;
  shards?: number;
  coupon100?: number;
  coins?: number;
}

export const RECHARGE_MILESTONES: RechargeMilestoneDef[] = [
  {
    id: 1,
    targetDiamonds: 100,
    title: 'Cupom -100 Dimas + 15 Estilhaços',
    subtitle: 'Meta inicial de recarga ou reserva',
    shards: 15,
    coupon100: 1,
  },
  {
    id: 2,
    targetDiamonds: 300,
    title: 'Paraquedas Fênix Flamejante',
    subtitle: 'Skin exclusiva de queda livre',
    unlockKey: 'ps8',
    shards: 20,
  },
  {
    id: 3,
    targetDiamonds: 600,
    title: 'Emote Dab Supremo + 2.000 Ouro',
    subtitle: 'Comemoração oficial de Lobby',
    unlockKey: 'em6',
    coins: 2000,
  },
  {
    id: 4,
    targetDiamonds: 1000,
    title: 'Piloto de Combate (Herói 3D GLB)',
    subtitle: 'Prêmio máximo de Recarga Acumulada',
    unlockKey: 'hr24',
    shards: 40,
  },
];

export function describeShopItemMeta(key: string): {
  name: string;
  subtitle: string;
  categoryLabel: string;
  heroIdx?: number;
  weaponSkinIdx?: number;
  parachuteIdx?: number;
  bannerIdx?: number;
  avatarIdx?: number;
} {
  const prefix = key.slice(0, 2);
  const idx = Number(key.slice(2));
  if (prefix === 'hr') {
    const h = HEROES[idx - 1];
    return {
      name: h?.n || itemDisplayName(key),
      subtitle: h?.subtitle || h?.ab || 'Operador 3D Esculpido GLB',
      categoryLabel: 'Personagem 3D',
      heroIdx: idx,
    };
  }
  if (prefix === 'ws') {
    const s = WEAPON_SKINS[idx];
    return {
      name: s?.n || itemDisplayName(key),
      subtitle: s?.sub || (s?.isEvo ? 'Arma Evolutiva HDR Nv.1→7' : 'Acabamento Tático Realista'),
      categoryLabel: s?.isEvo ? 'Arma Evo HDR' : 'Skin de Arma',
      weaponSkinIdx: idx,
    };
  }
  if (prefix === 'ps') {
    const p = PARACHUTE_SKINS[idx];
    return {
      name: p?.n || itemDisplayName(key),
      subtitle: p?.sub || 'Paraquedas de Salto Battle Royale',
      categoryLabel: 'Paraquedas',
      parachuteIdx: idx,
    };
  }
  if (prefix === 'bn') {
    const b = BANNERS[idx];
    return {
      name: b?.n || itemDisplayName(key),
      subtitle: 'Banner de Perfil e Abate',
      categoryLabel: 'Banner',
      bannerIdx: idx,
    };
  }
  if (prefix === 'av') {
    const a = PROFILE_AVATARS[idx];
    return {
      name: a?.name || itemDisplayName(key),
      subtitle: 'Avatar Animado com Moldura',
      categoryLabel: 'Avatar',
      avatarIdx: idx,
    };
  }
  if (prefix === 'em') {
    return {
      name: itemDisplayName(key),
      subtitle: 'Animação de Emote para Lobby e Partida',
      categoryLabel: 'Emote',
    };
  }
  return {
    name: itemDisplayName(key),
    subtitle: 'Item Exclusivo Mini Hero Pro',
    categoryLabel: 'Coleção',
  };
}
