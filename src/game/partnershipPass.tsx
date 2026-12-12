import React from 'react';

export interface PartnershipRewardTier {
  tier: number;
  xpRequired: number;
  rewardKey: string;
  label: string;
  premiumOnly: boolean;
}

export interface PartnershipPassDef {
  id: string;
  brandName: string;
  passTitle: string;
  tagline: string;
  accentHex: string;
  secondaryHex: string;
  gradientCss: string;
  logoVariant: 'valkyrie' | 'kurogane' | 'aegis' | 'viper' | 'nordic' | 'helios';
  featuredWeaponSkinKey: string;
  featuredHeroKey: string;
  featuredParachuteKey: string;
  priceDiamonds: number;
  rewards: PartnershipRewardTier[];
}

export interface PartnershipPassState {
  activeId: string;
  startedAtIso: string;
  expiresAtIso: string;
  previousIds: string[];
  owned: boolean;
  claimedTiers: number[];
}

export const PARTNERSHIP_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias exatos
const STORAGE_KEY = 'mhp_v3_partnership_pass_v1';

export const PARTNERSHIP_POOL: PartnershipPassDef[] = [
  {
    id: 'valkyrie_aero',
    brandName: 'VALKYRIE AERO DEFENSE',
    passTitle: 'Passe Parceria · Força Aérea Valkyrie',
    tagline: 'Aviação tática, camuflagem de caça e arsenal real de precisão',
    accentHex: '#38bdf8',
    secondaryHex: '#f59e0b',
    gradientCss: 'linear-gradient(125deg, #071324 0%, #0f294a 52%, #1d4ed8 100%)',
    logoVariant: 'valkyrie',
    featuredWeaponSkinKey: 'ws33',
    featuredHeroKey: 'hr8',
    featuredParachuteKey: 'ps8',
    priceDiamonds: 180,
    rewards: [
      { tier: 1, xpRequired: 0, rewardKey: 'ps8', label: 'Paraquedas Força Aérea Azul-Aço', premiumOnly: false },
      { tier: 2, xpRequired: 150, rewardKey: 'g600', label: '+600 Ouro', premiumOnly: false },
      { tier: 3, xpRequired: 300, rewardKey: 'ws33', label: 'HK416A5 Multicam Selva', premiumOnly: true },
      { tier: 4, xpRequired: 500, rewardKey: 'bn10', label: 'Banner Operação Trovão', premiumOnly: false },
      { tier: 5, xpRequired: 700, rewardKey: 'ps6', label: 'Paraquedas Águia Nocturna Carbono', premiumOnly: true },
      { tier: 6, xpRequired: 950, rewardKey: 'd90', label: '+90 Dimas', premiumOnly: true },
      { tier: 7, xpRequired: 1200, rewardKey: 'ws35', label: 'SIG MCX Coyote Deserto', premiumOnly: false },
      { tier: 8, xpRequired: 1500, rewardKey: 'ws37', label: 'MP7A1 SWAT Carbono', premiumOnly: true },
      { tier: 9, xpRequired: 1850, rewardKey: 'd140', label: '+140 Dimas', premiumOnly: true },
      { tier: 10, xpRequired: 2200, rewardKey: 'hr8', label: 'Herói 3D Jenny Frota Estelar', premiumOnly: true },
    ],
  },
  {
    id: 'kurogane_motorsport',
    brandName: 'KUROGANE MOTORSPORT',
    passTitle: 'Passe Parceria · Kurogane Carbon GT',
    tagline: 'Fibra de carbono forjada, velocidade 120 FPS e aço damasco',
    accentHex: '#ef4444',
    secondaryHex: '#facc15',
    gradientCss: 'linear-gradient(125deg, #17080a 0%, #450a0a 50%, #991b1b 100%)',
    logoVariant: 'kurogane',
    featuredWeaponSkinKey: 'ws38',
    featuredHeroKey: 'hr9',
    featuredParachuteKey: 'ps6',
    priceDiamonds: 180,
    rewards: [
      { tier: 1, xpRequired: 0, rewardKey: 'ps6', label: 'Paraquedas Águia Nocturna Carbono', premiumOnly: false },
      { tier: 2, xpRequired: 150, rewardKey: 'g600', label: '+600 Ouro', premiumOnly: false },
      { tier: 3, xpRequired: 300, rewardKey: 'ws37', label: 'MP7A1 SWAT Carbono', premiumOnly: true },
      { tier: 4, xpRequired: 500, rewardKey: 'bn9', label: 'Banner Chuva de Aço', premiumOnly: false },
      { tier: 5, xpRequired: 700, rewardKey: 'ps11', label: 'Paraquedas Fênix Dourada Elite', premiumOnly: true },
      { tier: 6, xpRequired: 950, rewardKey: 'd90', label: '+90 Dimas', premiumOnly: true },
      { tier: 7, xpRequired: 1200, rewardKey: 'ws36', label: 'MK23 SOCOM Titânio CNC', premiumOnly: false },
      { tier: 8, xpRequired: 1500, rewardKey: 'ws38', label: 'Benelli M4 Damasco Real', premiumOnly: true },
      { tier: 9, xpRequired: 1850, rewardKey: 'd140', label: '+140 Dimas', premiumOnly: true },
      { tier: 10, xpRequired: 2200, rewardKey: 'hr9', label: 'Herói 3D Jenny Corsária', premiumOnly: true },
    ],
  },
  {
    id: 'aegis_tactical',
    brandName: 'AEGIS SPEC-OPS DIVISION',
    passTitle: 'Passe Parceria · Aegis Brigada Militar',
    tagline: 'Equipamento de infantaria real, selva amazônica e paraquedistas',
    accentHex: '#22c55e',
    secondaryHex: '#eab308',
    gradientCss: 'linear-gradient(125deg, #07170d 0%, #14361f 52%, #1e4d2b 100%)',
    logoVariant: 'aegis',
    featuredWeaponSkinKey: 'ws34',
    featuredHeroKey: 'hr7',
    featuredParachuteKey: 'ps5',
    priceDiamonds: 180,
    rewards: [
      { tier: 1, xpRequired: 0, rewardKey: 'ps5', label: 'Paraquedas Brigada Paraquedista BR', premiumOnly: false },
      { tier: 2, xpRequired: 150, rewardKey: 'g650', label: '+650 Ouro', premiumOnly: false },
      { tier: 3, xpRequired: 300, rewardKey: 'ws32', label: 'ParaFAL 7.62 BOPE Fosco', premiumOnly: true },
      { tier: 4, xpRequired: 500, rewardKey: 'bn8', label: 'Banner Invasão Blindada', premiumOnly: false },
      { tier: 5, xpRequired: 700, rewardKey: 'ps9', label: 'Paraquedas Multicam Black Ops', premiumOnly: true },
      { tier: 6, xpRequired: 950, rewardKey: 'd90', label: '+90 Dimas', premiumOnly: true },
      { tier: 7, xpRequired: 1200, rewardKey: 'ws33', label: 'HK416A5 Multicam Selva', premiumOnly: false },
      { tier: 8, xpRequired: 1500, rewardKey: 'ws34', label: 'CheyTac M200 Ghillie', premiumOnly: true },
      { tier: 9, xpRequired: 1850, rewardKey: 'd140', label: '+140 Dimas', premiumOnly: true },
      { tier: 10, xpRequired: 2200, rewardKey: 'hr7', label: 'Herói 3D Jenny Comandante', premiumOnly: true },
    ],
  },
  {
    id: 'viper_ballistics',
    brandName: 'VIPER BALLISTICS CORP',
    passTitle: 'Passe Parceria · Viper Operações Deserto',
    tagline: 'Acabamento Cerakote FDE, calibres pesados e blindagem urbana',
    accentHex: '#f59e0b',
    secondaryHex: '#94a3b8',
    gradientCss: 'linear-gradient(125deg, #1b1206 0%, #4d320e 52%, #92400e 100%)',
    logoVariant: 'viper',
    featuredWeaponSkinKey: 'ws35',
    featuredHeroKey: 'hr5',
    featuredParachuteKey: 'ps7',
    priceDiamonds: 180,
    rewards: [
      { tier: 1, xpRequired: 0, rewardKey: 'ps7', label: 'Paraquedas Tigre Urbano Digital', premiumOnly: false },
      { tier: 2, xpRequired: 150, rewardKey: 'g650', label: '+650 Ouro', premiumOnly: false },
      { tier: 3, xpRequired: 300, rewardKey: 'ws35', label: 'SIG MCX Coyote Deserto', premiumOnly: true },
      { tier: 4, xpRequired: 500, rewardKey: 'bn6', label: 'Banner Bombardeio Aéreo', premiumOnly: false },
      { tier: 5, xpRequired: 700, rewardKey: 'ps10', label: 'Paraquedas Tubarão Naval', premiumOnly: true },
      { tier: 6, xpRequired: 950, rewardKey: 'd90', label: '+90 Dimas', premiumOnly: true },
      { tier: 7, xpRequired: 1200, rewardKey: 'ws32', label: 'ParaFAL 7.62 BOPE Fosco', premiumOnly: false },
      { tier: 8, xpRequired: 1500, rewardKey: 'ws36', label: 'MK23 SOCOM Titânio CNC', premiumOnly: true },
      { tier: 9, xpRequired: 1850, rewardKey: 'd140', label: '+140 Dimas', premiumOnly: true },
      { tier: 10, xpRequired: 2200, rewardKey: 'hr5', label: 'Herói 3D Android Chappie', premiumOnly: true },
    ],
  },
  {
    id: 'nordic_frost',
    brandName: 'NORDIC FROST COMMAND',
    passTitle: 'Passe Parceria · Divisão Ártica Nordic',
    tagline: 'Camuflagem alpina real, rifles anti-material e óptica térmica',
    accentHex: '#22d3ee',
    secondaryHex: '#e2e8f0',
    gradientCss: 'linear-gradient(125deg, #061822 0%, #0e3a52 52%, #0369a1 100%)',
    logoVariant: 'nordic',
    featuredWeaponSkinKey: 'ws39',
    featuredHeroKey: 'hr10',
    featuredParachuteKey: 'ps12',
    priceDiamonds: 180,
    rewards: [
      { tier: 1, xpRequired: 0, rewardKey: 'ps12', label: 'Paraquedas Ártico Neve Camo', premiumOnly: false },
      { tier: 2, xpRequired: 150, rewardKey: 'g650', label: '+650 Ouro', premiumOnly: false },
      { tier: 3, xpRequired: 300, rewardKey: 'ws39', label: 'Barrett MRAD Ártico Neve', premiumOnly: true },
      { tier: 4, xpRequired: 500, rewardKey: 'bn14', label: 'Banner Campeão 4v4 Mestre', premiumOnly: false },
      { tier: 5, xpRequired: 700, rewardKey: 'ps13', label: 'Paraquedas Trovão Relâmpago', premiumOnly: true },
      { tier: 6, xpRequired: 950, rewardKey: 'd90', label: '+90 Dimas', premiumOnly: true },
      { tier: 7, xpRequired: 1200, rewardKey: 'ws37', label: 'MP7A1 SWAT Carbono', premiumOnly: false },
      { tier: 8, xpRequired: 1500, rewardKey: 'ws38', label: 'Benelli M4 Damasco Real', premiumOnly: true },
      { tier: 9, xpRequired: 1850, rewardKey: 'd140', label: '+140 Dimas', premiumOnly: true },
      { tier: 10, xpRequired: 2200, rewardKey: 'hr10', label: 'Herói 3D Agente Terno Branco', premiumOnly: true },
    ],
  },
  {
    id: 'helios_precision',
    brandName: 'HELIOS PRECISION ARMS',
    passTitle: 'Passe Parceria · Helios Ouro 24K',
    tagline: 'Engenharia balística suíça, acabamentos em ouro real e aço inox',
    accentHex: '#fbbf24',
    secondaryHex: '#f97316',
    gradientCss: 'linear-gradient(125deg, #1c1304 0%, #5c3b08 52%, #b45309 100%)',
    logoVariant: 'helios',
    featuredWeaponSkinKey: 'ws36',
    featuredHeroKey: 'hr4',
    featuredParachuteKey: 'ps11',
    priceDiamonds: 180,
    rewards: [
      { tier: 1, xpRequired: 0, rewardKey: 'ps11', label: 'Paraquedas Fênix Dourada Elite', premiumOnly: false },
      { tier: 2, xpRequired: 150, rewardKey: 'g700', label: '+700 Ouro', premiumOnly: false },
      { tier: 3, xpRequired: 300, rewardKey: 'ws36', label: 'MK23 SOCOM Titânio CNC', premiumOnly: true },
      { tier: 4, xpRequired: 500, rewardKey: 'bn4', label: 'Banner Ouro Real', premiumOnly: false },
      { tier: 5, xpRequired: 700, rewardKey: 'ps5', label: 'Paraquedas Brigada Paraquedista BR', premiumOnly: true },
      { tier: 6, xpRequired: 950, rewardKey: 'd100', label: '+100 Dimas', premiumOnly: true },
      { tier: 7, xpRequired: 1200, rewardKey: 'ws34', label: 'CheyTac M200 Ghillie', premiumOnly: false },
      { tier: 8, xpRequired: 1500, rewardKey: 'ws32', label: 'ParaFAL 7.62 BOPE Fosco', premiumOnly: true },
      { tier: 9, xpRequired: 1850, rewardKey: 'd150', label: '+150 Dimas', premiumOnly: true },
      { tier: 10, xpRequired: 2200, rewardKey: 'hr4', label: 'Herói 3D Lobo Alfa', premiumOnly: true },
    ],
  },
];

function pickRandomPartnership(excludeId?: string): PartnershipPassDef {
  const candidates = excludeId
    ? PARTNERSHIP_POOL.filter((p) => p.id !== excludeId)
    : PARTNERSHIP_POOL;
  const list = candidates.length > 0 ? candidates : PARTNERSHIP_POOL;
  const idx = Math.floor(Math.random() * list.length);
  return list[idx] ?? PARTNERSHIP_POOL[0];
}

export function getPartnershipById(id: string): PartnershipPassDef {
  return PARTNERSHIP_POOL.find((p) => p.id === id) ?? PARTNERSHIP_POOL[0];
}

export function savePartnershipPassState(state: PartnershipPassState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Loads the active 30-day random partnership pass.
 * If none exists or if the 30-day cycle has expired, automatically rotates
 * to a different random partnership for a fresh 30-day window.
 */
export function loadOrRotatePartnershipPass(): { state: PartnershipPassState; rotated: boolean } {
  const now = Date.now();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PartnershipPassState>;
      const expMs = parsed.expiresAtIso ? Date.parse(parsed.expiresAtIso) : 0;
      const validDef = parsed.activeId && PARTNERSHIP_POOL.some((p) => p.id === parsed.activeId);
      if (validDef && Number.isFinite(expMs) && expMs > now) {
        return {
          state: {
            activeId: parsed.activeId!,
            startedAtIso: parsed.startedAtIso || new Date(expMs - PARTNERSHIP_DURATION_MS).toISOString(),
            expiresAtIso: parsed.expiresAtIso!,
            previousIds: Array.isArray(parsed.previousIds) ? parsed.previousIds : [],
            owned: Boolean(parsed.owned),
            claimedTiers: Array.isArray(parsed.claimedTiers) ? parsed.claimedTiers : [],
          },
          rotated: false,
        };
      }
      // Expired! Rotate to another random partnership automatically
      const next = pickRandomPartnership(parsed.activeId);
      const nextState: PartnershipPassState = {
        activeId: next.id,
        startedAtIso: new Date(now).toISOString(),
        expiresAtIso: new Date(now + PARTNERSHIP_DURATION_MS).toISOString(),
        previousIds: [...(Array.isArray(parsed.previousIds) ? parsed.previousIds.slice(-4) : []), ...(parsed.activeId ? [parsed.activeId] : [])],
        owned: false,
        claimedTiers: [],
      };
      savePartnershipPassState(nextState);
      return { state: nextState, rotated: true };
    }
  } catch {
    // fallback to fresh random partnership
  }

  const initial = pickRandomPartnership();
  const initialState: PartnershipPassState = {
    activeId: initial.id,
    startedAtIso: new Date(now).toISOString(),
    expiresAtIso: new Date(now + PARTNERSHIP_DURATION_MS).toISOString(),
    previousIds: [],
    owned: false,
    claimedTiers: [],
  };
  savePartnershipPassState(initialState);
  return { state: initialState, rotated: false };
}

export function formatPartnershipCountdown(expiresAtIso: string, nowMs = Date.now()): string {
  const diff = Math.max(0, Date.parse(expiresAtIso) - nowMs);
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const mins = Math.floor((diff % 3_600_000) / 60_000);
  return `${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}

/**
 * Advanced metallic SVG emblem unlocked immediately when purchasing the Elite Pass.
 */
export const ElitePassEmblemSvg: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 64 64" className={className} aria-label="Emblema Passe Elite">
    <defs>
      <linearGradient id="mhp-elite-gold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="48%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
      <linearGradient id="mhp-elite-crimson" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#ef4444" />
        <stop offset="100%" stopColor="#7f1d1d" />
      </linearGradient>
    </defs>
    {/* Tactical Wings */}
    <path d="M4 22 L18 16 L22 28 L8 31 Z M60 22 L46 16 L42 28 L56 31 Z" fill="url(#mhp-elite-gold)" opacity="0.92" />
    <path d="M8 33 L20 30 L23 39 L12 40 Z M56 33 L44 30 L41 39 L52 40 Z" fill="#fbbf24" opacity="0.72" />
    {/* Outer Shield */}
    <path
      d="M32 5 L50 13 V33 C50 45.5 41.5 54.5 32 59 C22.5 54.5 14 45.5 14 33 V13 Z"
      fill="url(#mhp-elite-crimson)"
      stroke="url(#mhp-elite-gold)"
      strokeWidth="3"
    />
    {/* Inner Bevel */}
    <path
      d="M32 11 L45 17 V32.5 C45 42 38.8 49 32 52.8 C25.2 49 19 42 19 32.5 V17 Z"
      fill="#16080c"
      fillOpacity="0.65"
      stroke="#fde047"
      strokeOpacity="0.45"
      strokeWidth="1.2"
    />
    {/* Crown & Star */}
    <path d="M22 33 L25 22 L32 28 L39 22 L42 33 Z" fill="url(#mhp-elite-gold)" />
    <rect x="22" y="34" width="20" height="3.2" rx="1.2" fill="#fef08a" />
    <polygon points="32,39.5 33.8,43.4 38,43.8 34.8,46.6 35.8,50.7 32,48.5 28.2,50.7 29.2,46.6 26,43.8 30.2,43.4" fill="#fde047" />
  </svg>
);

/**
 * Advanced custom vector brand logo for each 30-day random Partnership Pass.
 */
export const PartnershipLogoSvg: React.FC<{
  variant: PartnershipPassDef['logoVariant'];
  accentHex: string;
  secondaryHex: string;
  className?: string;
}> = ({ variant, accentHex, secondaryHex, className = 'w-12 h-12' }) => {
  const gradId = `mhp-partner-${variant}`;
  return (
    <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={accentHex} />
          <stop offset="100%" stopColor={secondaryHex} />
        </linearGradient>
      </defs>
      {/* Hexagonal Tactical Crest Frame */}
      <polygon
        points="36,4 64,19 64,53 36,68 8,53 8,19"
        fill="#0b1220"
        stroke={`url(#${gradId})`}
        strokeWidth="2.8"
      />
      <polygon
        points="36,10 58,22 58,50 36,62 14,50 14,22"
        fill="none"
        stroke={accentHex}
        strokeOpacity="0.32"
        strokeWidth="1.2"
      />
      {variant === 'valkyrie' && (
        <g fill={`url(#${gradId})`}>
          <path d="M16 30 L34 22 L30 34 L19 36 Z M56 30 L38 22 L42 34 L53 36 Z" />
          <path d="M36 16 L42 46 L36 54 L30 46 Z" />
          <circle cx="36" cy="33" r="3.5" fill="#fff" />
        </g>
      )}
      {variant === 'kurogane' && (
        <g fill={`url(#${gradId})`}>
          <path d="M18 46 L28 22 H44 L54 46 H45 L41 34 H31 L27 46 Z" />
          <path d="M24 50 H48 L44 55 H28 Z" opacity="0.85" />
          <rect x="33" y="25" width="6" height="6" rx="1" fill="#fff" />
        </g>
      )}
      {variant === 'aegis' && (
        <g>
          <path d="M36 15 L52 22 V37 C52 46 44 53 36 57 C28 53 20 46 20 37 V22 Z" fill={`url(#${gradId})`} opacity="0.9" />
          <path d="M36 22 L43 38 H29 Z" fill="#0b1220" />
          <rect x="34.2" y="28" width="3.6" height="14" fill="#fff" />
          <rect x="29" y="33.2" width="14" height="3.6" fill="#fff" />
        </g>
      )}
      {variant === 'viper' && (
        <g fill={`url(#${gradId})`}>
          <path d="M20 24 L36 54 L52 24 H43 L36 39 L29 24 Z" />
          <polygon points="36,16 42,23 36,29 30,23" fill="#fff" />
        </g>
      )}
      {variant === 'nordic' && (
        <g stroke={`url(#${gradId})`} strokeWidth="3.2" strokeLinecap="round" fill="none">
          <line x1="36" y1="15" x2="36" y2="57" />
          <line x1="18" y1="26" x2="54" y2="46" />
          <line x1="54" y1="26" x2="18" y2="46" />
          <polygon points="36,27 44,36 36,45 28,36" fill={accentHex} stroke="none" />
        </g>
      )}
      {variant === 'helios' && (
        <g>
          <circle cx="36" cy="36" r="11" fill={`url(#${gradId})`} />
          <circle cx="36" cy="36" r="6" fill="#0b1220" />
          <circle cx="36" cy="36" r="3" fill="#fef08a" />
          <path
            d="M36 14 V21 M36 51 V58 M14 36 H21 M51 36 H58 M20 20 L25 25 M47 47 L52 52 M52 20 L47 25 M25 47 L20 52"
            stroke={`url(#${gradId})`}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
};
