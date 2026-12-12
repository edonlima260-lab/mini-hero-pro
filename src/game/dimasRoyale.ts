import weaponMastercraftRoyaleBanner from '../assets/images/weapon_mastercraft_royale_1797022617048.jpg';
import dimasRoyaleWeaponLogo from '../assets/images/dimas_royale_weapon_logo_1796096891154.jpg';
import weaponHk416AsvalBanner from '../assets/images/weapon_hk416_asval_1797022613015.jpg';
import weaponCheytacSvdBanner from '../assets/images/weapon_cheytac_svd_1797022615280.jpg';

export const DIMAS_ROYALE_CYCLE_DAYS = 30;
export const DIMAS_ROYALE_CYCLE_MS = DIMAS_ROYALE_CYCLE_DAYS * 24 * 60 * 60 * 1000;
export const DIMAS_ROYALE_COST_SINGLE = 60;
export const DIMAS_ROYALE_COST_TEN = 540; // 10+1 Giros estilo Free Fire
export const DIMAS_ROYALE_PITY_MAX = 100;

export const DIMAS_ROYALE_OFFICIAL_LOGO_URL = dimasRoyaleWeaponLogo;

const ROYALE_STORAGE_KEY = 'mhp_dimas_royale_v1';

export interface DimasRoyaleSeasonDef {
  id: string;
  seasonNumber: number;
  title: string;
  subtitle: string;
  weaponIndex: number;
  weaponLabel: string;
  skinIndex: number;
  skinKey: string;
  bannerImg: string;
  logoImg: string;
  accentHex: string;
  glowHex: string;
  deathEffectLabel: string;
  shotEffectLabel: string;
  killFeedBadgeLabel: string;
  tagline: string;
}

export const DIMAS_ROYALE_SEASONS: DimasRoyaleSeasonDef[] = [
  {
    id: 'royale_s1_hk416_sovereign',
    seasonNumber: 1,
    title: 'HK416A5 Soberana Ígnea',
    subtitle: 'Edição Mastercraft · Cano Térmico 3D',
    weaponIndex: 0,
    weaponLabel: 'HK416A5',
    skinIndex: 46,
    skinKey: 'ws46',
    bannerImg: weaponMastercraftRoyaleBanner,
    logoImg: dimasRoyaleWeaponLogo,
    accentHex: '#f59e0b',
    glowHex: '#ff6a00',
    deathEffectLabel: 'Explosão Térmica & Caveira Dourada 3D',
    shotEffectLabel: 'Cano Superaquecido + Traçante Ígneo',
    killFeedBadgeLabel: 'Caveira Dourada Brilhando ao lado do Nick',
    tagline: 'Fibra de carbono obsidiana e titânio ouro 24K com saídas térmicas incandescentes.',
  },
  {
    id: 'royale_s2_parafal_phoenix',
    seasonNumber: 2,
    title: 'ParaFAL 7.62 Fênix',
    subtitle: 'Edição Mastercraft · Titânio Vulcânico',
    weaponIndex: 2,
    weaponLabel: 'ParaFAL 7.62',
    skinIndex: 47,
    skinKey: 'ws47',
    bannerImg: weaponHk416AsvalBanner,
    logoImg: dimasRoyaleWeaponLogo,
    accentHex: '#ef4444',
    glowHex: '#ff3d00',
    deathEffectLabel: 'Explosão Fênix Carmesim & Caveira Dourada 3D',
    shotEffectLabel: 'Disparo Magma 7.62mm + Brasas HDR',
    killFeedBadgeLabel: 'Caveira Dourada Brilhando ao lado do Nick',
    tagline: 'Fuzil de combate 7.62mm em titânio vulcânico com veios de magma dourado.',
  },
  {
    id: 'royale_s3_cheytac_reaper',
    seasonNumber: 3,
    title: 'CheyTac M200 Ceifador',
    subtitle: 'Edição Mastercraft · Ouro Solar CNC',
    weaponIndex: 6,
    weaponLabel: 'CheyTac M200',
    skinIndex: 48,
    skinKey: 'ws48',
    bannerImg: weaponCheytacSvdBanner,
    logoImg: dimasRoyaleWeaponLogo,
    accentHex: '#fbbf24',
    glowHex: '#f59e0b',
    deathEffectLabel: 'Pilar Solar Incandescente & Caveira Dourada 3D',
    shotEffectLabel: 'Feixe Balístico .408 + Impacto Solar',
    killFeedBadgeLabel: 'Caveira Dourada Brilhando ao lado do Nick',
    tagline: 'Sniper de longo alcance usinada em ouro solar CNC com freio de boca térmico.',
  },
];

export type RoyalePrizeTier = 'legendary' | 'epic' | 'rare' | 'currency';

export interface DimasRoyalePrizeItem {
  id: string;
  label: string;
  tier: RoyalePrizeTier;
  weight: number;
  kind: 'skin' | 'diamonds' | 'coins';
  skinIndex?: number;
  weaponIndex?: number;
  itemKey?: string;
  amount?: number;
  duplicateDiamonds?: number;
  duplicateCoins?: number;
}

export interface DimasRoyaleProgress {
  cycleStartMs: number;
  luck: number; // 0..100 Sorte (garante a Skin Lendária em 100!)
  totalSpins: number;
  lastCycleIndex: number;
}

export interface DimasRoyaleActiveState {
  activeSeason: DimasRoyaleSeasonDef;
  nextSeason: DimasRoyaleSeasonDef;
  cycleIndex: number;
  remainingMs: number;
  formattedCountdown: string;
  daysLeft: number;
  pool: DimasRoyalePrizeItem[];
  progress: DimasRoyaleProgress;
}

export interface DimasRoyaleSpinReward {
  prize: DimasRoyalePrizeItem;
  isDuplicate: boolean;
  convertedDiamonds: number;
  convertedCoins: number;
  isGrandPrize: boolean;
}

export function loadDimasRoyaleProgress(nowMs = Date.now()): DimasRoyaleProgress {
  try {
    const raw = localStorage.getItem(ROYALE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DimasRoyaleProgress>;
      if (typeof parsed.cycleStartMs === 'number' && parsed.cycleStartMs > 0) {
        const elapsed = Math.max(0, nowMs - parsed.cycleStartMs);
        const cycleIdx = Math.floor(elapsed / DIMAS_ROYALE_CYCLE_MS);
        const prevIdx = typeof parsed.lastCycleIndex === 'number' ? parsed.lastCycleIndex : cycleIdx;
        // When a 30-day cycle finishes and rotates to the next legendary skin, keep progress clean
        if (cycleIdx !== prevIdx) {
          const rotated: DimasRoyaleProgress = {
            cycleStartMs: parsed.cycleStartMs,
            luck: Math.min(DIMAS_ROYALE_PITY_MAX, Math.max(0, Number(parsed.luck) || 0)),
            totalSpins: Number(parsed.totalSpins) || 0,
            lastCycleIndex: cycleIdx,
          };
          saveDimasRoyaleProgress(rotated);
          return rotated;
        }
        return {
          cycleStartMs: parsed.cycleStartMs,
          luck: Math.min(DIMAS_ROYALE_PITY_MAX, Math.max(0, Number(parsed.luck) || 0)),
          totalSpins: Number(parsed.totalSpins) || 0,
          lastCycleIndex: cycleIdx,
        };
      }
    }
  } catch {
    // fallback below
  }
  const initial: DimasRoyaleProgress = {
    cycleStartMs: nowMs,
    luck: 0,
    totalSpins: 0,
    lastCycleIndex: 0,
  };
  saveDimasRoyaleProgress(initial);
  return initial;
}

export function saveDimasRoyaleProgress(progress: DimasRoyaleProgress): void {
  try {
    localStorage.setItem(ROYALE_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }
}

export function formatDimasRoyaleCountdown(remainingMs: number): string {
  const clamped = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(clamped / 86400);
  const hours = Math.floor((clamped % 86400) / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
}

export function buildRoyalePoolForSeason(season: DimasRoyaleSeasonDef): DimasRoyalePrizeItem[] {
  return [
    {
      id: `grand_${season.skinKey}`,
      label: season.title,
      tier: 'legendary',
      weight: 3.5,
      kind: 'skin',
      skinIndex: season.skinIndex,
      weaponIndex: season.weaponIndex,
      itemKey: season.skinKey,
      duplicateDiamonds: 150,
    },
    {
      id: 'epic_ws41',
      label: 'PKM Fornalha Térmica Evo',
      tier: 'epic',
      weight: 6.5,
      kind: 'skin',
      skinIndex: 41,
      weaponIndex: 17,
      itemKey: 'ws41',
      duplicateDiamonds: 55,
    },
    {
      id: 'epic_ws40',
      label: 'Cano Incendiário Térmico',
      tier: 'epic',
      weight: 8.5,
      kind: 'skin',
      skinIndex: 40,
      weaponIndex: 0,
      itemKey: 'ws40',
      duplicateDiamonds: 45,
    },
    {
      id: 'epic_ws44',
      label: 'AA-12 Soberana Ouro Evo',
      tier: 'epic',
      weight: 6.5,
      kind: 'skin',
      skinIndex: 44,
      weaponIndex: 10,
      itemKey: 'ws44',
      duplicateDiamonds: 55,
    },
    {
      id: 'rare_ws43',
      label: 'Mk14 Platina Prismática Evo',
      tier: 'rare',
      weight: 9.0,
      kind: 'skin',
      skinIndex: 43,
      weaponIndex: 16,
      itemKey: 'ws43',
      duplicateDiamonds: 40,
    },
    {
      id: 'rare_ws1',
      label: 'Titânio Nitreto 24K',
      tier: 'rare',
      weight: 12.0,
      kind: 'skin',
      skinIndex: 1,
      weaponIndex: 12,
      itemKey: 'ws1',
      duplicateCoins: 650,
    },
    {
      id: 'cur_d45',
      label: '+45 Dimas Bônus',
      tier: 'currency',
      weight: 14.0,
      kind: 'diamonds',
      amount: 45,
    },
    {
      id: 'cur_g850',
      label: '+850 Ouro Tático',
      tier: 'currency',
      weight: 20.0,
      kind: 'coins',
      amount: 850,
    },
    {
      id: 'cur_g450',
      label: '+450 Ouro Tático',
      tier: 'currency',
      weight: 20.0,
      kind: 'coins',
      amount: 450,
    },
  ];
}

export function getActiveDimasRoyaleState(nowMs = Date.now()): DimasRoyaleActiveState {
  const progress = loadDimasRoyaleProgress(nowMs);
  const elapsed = Math.max(0, nowMs - progress.cycleStartMs);
  const cycleIndex = Math.floor(elapsed / DIMAS_ROYALE_CYCLE_MS);
  const activeSeason = DIMAS_ROYALE_SEASONS[cycleIndex % DIMAS_ROYALE_SEASONS.length];
  const nextSeason = DIMAS_ROYALE_SEASONS[(cycleIndex + 1) % DIMAS_ROYALE_SEASONS.length];
  const nextRotationMs = progress.cycleStartMs + (cycleIndex + 1) * DIMAS_ROYALE_CYCLE_MS;
  const remainingMs = Math.max(0, nextRotationMs - nowMs);
  const daysLeft = Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));

  return {
    activeSeason,
    nextSeason,
    cycleIndex,
    remainingMs,
    formattedCountdown: formatDimasRoyaleCountdown(remainingMs),
    daysLeft,
    pool: buildRoyalePoolForSeason(activeSeason),
    progress,
  };
}

export function rollDimasRoyaleSpins(
  spinCount: 1 | 11,
  ownedKeys: Set<string>,
  nowMs = Date.now(),
): {
  rewards: DimasRoyaleSpinReward[];
  nextProgress: DimasRoyaleProgress;
  activeSeason: DimasRoyaleSeasonDef;
} {
  const state = getActiveDimasRoyaleState(nowMs);
  const { pool, activeSeason } = state;
  const grandPrize = pool[0];
  let luck = state.progress.luck;
  let totalSpins = state.progress.totalSpins;
  const workingOwned = new Set(ownedKeys);
  const rewards: DimasRoyaleSpinReward[] = [];
  const totalWeight = pool.reduce((acc, item) => acc + item.weight, 0);

  for (let s = 0; s < spinCount; s++) {
    totalSpins += 1;
    luck += spinCount === 11 ? 3 : 4; // Smooth Sorte build-up (10+1 gives +33 Sorte!)

    let chosen: DimasRoyalePrizeItem;
    if (luck >= DIMAS_ROYALE_PITY_MAX) {
      chosen = grandPrize;
      luck = 0;
    } else {
      // Slightly boost grand prize odds as Sorte climbs past 60
      const luckBonus = luck >= 60 ? (luck - 55) * 0.14 : 0;
      const roll = Math.random() * (totalWeight + luckBonus);
      if (roll < grandPrize.weight + luckBonus) {
        chosen = grandPrize;
        luck = 0;
      } else {
        let cursor = grandPrize.weight + luckBonus;
        chosen = pool[pool.length - 1];
        for (let i = 1; i < pool.length; i++) {
          cursor += pool[i].weight;
          if (roll <= cursor) {
            chosen = pool[i];
            break;
          }
        }
      }
    }

    const isGrandPrize = chosen.id === grandPrize.id;
    let isDuplicate = false;
    let convertedDiamonds = 0;
    let convertedCoins = 0;

    if (chosen.kind === 'skin' && chosen.itemKey) {
      if (workingOwned.has(chosen.itemKey)) {
        isDuplicate = true;
        convertedDiamonds = chosen.duplicateDiamonds ?? 0;
        convertedCoins = chosen.duplicateCoins ?? 0;
      } else {
        workingOwned.add(chosen.itemKey);
      }
    }

    rewards.push({
      prize: chosen,
      isDuplicate,
      convertedDiamonds,
      convertedCoins,
      isGrandPrize,
    });
  }

  const nextProgress: DimasRoyaleProgress = {
    cycleStartMs: state.progress.cycleStartMs,
    luck: Math.min(DIMAS_ROYALE_PITY_MAX, luck),
    totalSpins,
    lastCycleIndex: state.cycleIndex,
  };
  saveDimasRoyaleProgress(nextProgress);

  return { rewards, nextProgress, activeSeason };
}
