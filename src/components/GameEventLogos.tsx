import React from 'react';
import { GameNotificationKind } from '../game/types';

interface LogoProps {
  className?: string;
}

/**
 * Original Mini Hero Pro Official Winged Tactical Crest
 * Used for official system alerts, updates, VIP & command headers.
 */
export const MiniHeroProOfficialLogo: React.FC<LogoProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="mhpGoldMetal" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fde68a" />
        <stop offset="48%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
      <linearGradient id="mhpCoreBg" x1="24" y1="6" x2="24" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1e293b" />
        <stop offset="100%" stopColor="#090d16" />
      </linearGradient>
    </defs>
    {/* Tactical Wing Blades */}
    <path d="M3 16L11 13L13 21L5 22L3 16Z" fill="url(#mhpGoldMetal)" opacity="0.92" />
    <path d="M45 16L37 13L35 21L43 22L45 16Z" fill="url(#mhpGoldMetal)" opacity="0.92" />
    {/* Armored Hex Shield */}
    <path
      d="M24 4L39 10.5V24.5C39 33.8 32.5 40.6 24 44C15.5 40.6 9 33.8 9 24.5V10.5L24 4Z"
      fill="url(#mhpCoreBg)"
      stroke="url(#mhpGoldMetal)"
      strokeWidth="2.2"
    />
    {/* Inner Metallic Bevel */}
    <path
      d="M24 8L35.5 13V24.2C35.5 31.4 30.4 36.8 24 39.6C17.6 36.8 12.5 31.4 12.5 24.2V13L24 8Z"
      stroke="#fbbf24"
      strokeOpacity="0.32"
      strokeWidth="1"
    />
    {/* MHP Combat Chevron & Crown Star */}
    <path d="M24 12.5L25.6 16.4L29.8 16.7L26.5 19.4L27.6 23.4L24 21.2L20.4 23.4L21.5 19.4L18.2 16.7L22.4 16.4L24 12.5Z" fill="#fde68a" />
    <path d="M16.5 26.5L24 32.5L31.5 26.5V30.3L24 36.2L16.5 30.3V26.5Z" fill="url(#mhpGoldMetal)" />
  </svg>
);

/**
 * Combat Elimination / Headshot Crest
 */
export const CombatKillCrest: React.FC<LogoProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="mhpKillRim" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fda4af" />
        <stop offset="50%" stopColor="#ef4444" />
        <stop offset="100%" stopColor="#991b1b" />
      </linearGradient>
    </defs>
    <polygon
      points="24,4 42,14 42,34 24,44 6,34 6,14"
      fill="#160a0e"
      stroke="url(#mhpKillRim)"
      strokeWidth="2.2"
    />
    <circle cx="24" cy="24" r="10.5" stroke="#f87171" strokeWidth="1.6" strokeDasharray="4 2.5" />
    <path d="M24 9V15M24 33V39M9 24H15M33 24H39" stroke="#fca5a5" strokeWidth="2" strokeLinecap="round" />
    <path
      d="M19 20.5C19 17.8 21.2 16 24 16C26.8 16 29 17.8 29 20.5C29 22.4 28 23.9 26.8 24.8V28H21.2V24.8C20 23.9 19 22.4 19 20.5Z"
      fill="#fef2f2"
    />
    <circle cx="22.1" cy="21" r="1.35" fill="#991b1b" />
    <circle cx="25.9" cy="21" r="1.35" fill="#991b1b" />
    <path d="M22.2 28V30.5M24 28V30.5M25.8 28V30.5" stroke="#fecaca" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

/**
 * Squad Tactical 4-Diamond Unit Emblem
 */
export const SquadTacticalCrest: React.FC<LogoProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="mhpSquadRim" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#7dd3fc" />
        <stop offset="50%" stopColor="#0ea5e9" />
        <stop offset="100%" stopColor="#0369a1" />
      </linearGradient>
    </defs>
    <path
      d="M24 4L41 12V28.5L24 44L7 28.5V12L24 4Z"
      fill="#081524"
      stroke="url(#mhpSquadRim)"
      strokeWidth="2.2"
    />
    {/* 4-Squad Tactical Diamonds */}
    <polygon points="24,11 29.5,16.5 24,22 18.5,16.5" fill="#38bdf8" />
    <polygon points="15.5,20 20.5,25 15.5,30 10.5,25" fill="#0ea5e9" opacity="0.88" />
    <polygon points="32.5,20 37.5,25 32.5,30 27.5,25" fill="#0ea5e9" opacity="0.88" />
    <polygon points="24,26 29.5,31.5 24,37 18.5,31.5" fill="#bae6fd" />
  </svg>
);

/**
 * Rank Prestige & Booyah Crest
 */
export const RankPrestigeCrest: React.FC<LogoProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="mhpRankGold" x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="50%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#c2410c" />
      </linearGradient>
    </defs>
    <path
      d="M24 4L40 11L37 31L24 44L11 31L8 11L24 4Z"
      fill="#1b1206"
      stroke="url(#mhpRankGold)"
      strokeWidth="2.2"
    />
    <path d="M15 21L18.5 14L24 19L29.5 14L33 21L31.5 25.5H16.5L15 21Z" fill="url(#mhpRankGold)" />
    <path d="M16 28.5L24 34L32 28.5V32.2L24 38L16 32.2V28.5Z" fill="#fde68a" />
  </svg>
);

/**
 * Airdrop & Rare Tactical Loot Crest
 */
export const SupplyDropCrest: React.FC<LogoProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <rect x="6" y="6" width="36" height="36" rx="8" fill="#0b1724" stroke="#38bdf8" strokeWidth="2" />
    {/* Parachute Canopy */}
    <path d="M13 19C13 13 18 10 24 10C30 10 35 13 35 19H13Z" fill="#f59e0b" />
    <path d="M19 19C19 14 21 10.5 24 10.5C27 10.5 29 14 29 19H19Z" fill="#fef3c7" opacity="0.85" />
    {/* Rigging Cords */}
    <path d="M15 19L19.5 27M24 19V27M33 19L28.5 27" stroke="#94a3b8" strokeWidth="1.4" />
    {/* Armored Supply Crate */}
    <rect x="17" y="27" width="14" height="11" rx="1.8" fill="#0284c7" stroke="#bae6fd" strokeWidth="1.5" />
    <path d="M17 32.5H31M24 27V38" stroke="#e0f2fe" strokeWidth="1.3" />
  </svg>
);

/**
 * Safe Zone Storm Radar Alert Crest
 */
export const SafeZoneAlertCrest: React.FC<LogoProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <polygon
      points="24,5 43,39 5,39"
      fill="#1b0e0a"
      stroke="#fb923c"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
    <path d="M24 16V27" stroke="#fde68a" strokeWidth="3.2" strokeLinecap="round" />
    <circle cx="24" cy="33" r="2.2" fill="#f97316" />
  </svg>
);

/**
 * Social / Friends / Comms Link Crest
 */
export const SocialFriendCrest: React.FC<LogoProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <path
      d="M24 4L40 12V36L24 44L8 36V12L24 4Z"
      fill="#071a14"
      stroke="#34d399"
      strokeWidth="2.1"
    />
    <circle cx="21" cy="19" r="5" fill="#6ee7b7" />
    <path d="M13 33C13 28.5 16.5 26 21 26C25.5 26 29 28.5 29 33" stroke="#6ee7b7" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M32 18V26M28 22H36" stroke="#a7f3d0" strokeWidth="2.3" strokeLinecap="round" />
  </svg>
);

/**
 * Match Honor / Like Ribbon Crest
 */
export const LikeHonorCrest: React.FC<LogoProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <circle cx="24" cy="24" r="19" fill="#1e0b18" stroke="#f472b6" strokeWidth="2.2" />
    <path
      d="M24 34.5L15.2 26.2C12.8 23.9 12.8 20.1 15.2 17.8C17.4 15.7 20.9 16 22.9 18.4L24 19.8L25.1 18.4C27.1 16 30.6 15.7 32.8 17.8C35.2 20.1 35.2 23.9 32.8 26.2L24 34.5Z"
      fill="#f472b6"
      stroke="#fbcfe8"
      strokeWidth="1.4"
    />
  </svg>
);

/**
 * Unified Original Game Notification Crest Dispatcher
 */
export const GameNotificationEmblem: React.FC<{
  kind: GameNotificationKind;
  className?: string;
}> = ({ kind, className = 'w-8 h-8' }) => {
  switch (kind) {
    case 'kill':
      return <CombatKillCrest className={className} />;
    case 'squad':
    case 'match':
      return <SquadTacticalCrest className={className} />;
    case 'friend':
      return <SocialFriendCrest className={className} />;
    case 'rank':
      return <RankPrestigeCrest className={className} />;
    case 'drop':
    case 'loot':
      return <SupplyDropCrest className={className} />;
    case 'zone':
      return <SafeZoneAlertCrest className={className} />;
    case 'like':
      return <LikeHonorCrest className={className} />;
    case 'system':
    default:
      return <MiniHeroProOfficialLogo className={className} />;
  }
};

/**
 * Realistic Tactical Ballistic Plate Carrier Vest SVG
 * Dynamically shows 4 ceramic armor plates (25% each), tier coloring, and damage fracture lines.
 */
export const BallisticVestHudSvg: React.FC<{
  armor: number;
  className?: string;
}> = ({ armor, className = 'w-11 h-11' }) => {
  const pct = Math.max(0, Math.min(100, armor));
  const platesLit = pct <= 0 ? 0 : Math.ceil(pct / 25);
  const tierColor =
    pct >= 75
      ? '#38bdf8' // NV.4 Ceramic Ice-Cyan
      : pct >= 50
        ? '#22d3ee' // NV.3 Tactical Cyan
        : pct >= 25
          ? '#fbbf24' // NV.2 Worn Amber
          : pct > 0
            ? '#f97316' // NV.1 Critical Orange
            : '#475569'; // Broken Vest

  const vestStroke = pct > 0 ? tierColor : '#64748b';
  const plateFill = (plateIndex: number) =>
    plateIndex <= platesLit ? tierColor : 'rgba(15, 23, 42, 0.85)';
  const plateOpacity = (plateIndex: number) => {
    if (plateIndex > platesLit) return 0.35;
    if (plateIndex < platesLit) return 0.95;
    // Partial top plate brightness
    const rem = pct - (plateIndex - 1) * 25;
    return Math.max(0.45, Math.min(1, rem / 25));
  };

  return (
    <svg viewBox="0 0 52 52" fill="none" className={className} aria-hidden="true">
      {/* Shoulder Straps & Collar Plate Carrier Silhouette */}
      <path
        d="M14 7H20L22.5 13H29.5L32 7H38L41 16L45 20V37L41 44H11L7 37V20L11 16L14 7Z"
        fill="#0c1322"
        stroke={vestStroke}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Tactical Shoulder Buckles */}
      <rect x="14.5" y="9" width="4.5" height="3" rx="0.8" fill={vestStroke} opacity="0.85" />
      <rect x="33" y="9" width="4.5" height="3" rx="0.8" fill={vestStroke} opacity="0.85" />

      {/* Plate 4 (Top Upper Chest Ceramic Plate) */}
      <path
        d="M17 16H35L36.5 22.5H15.5L17 16Z"
        fill={plateFill(4)}
        fillOpacity={plateOpacity(4)}
        stroke="#020617"
        strokeWidth="1"
      />
      {/* Plate 3 (Mid-Upper Sternum Plate) */}
      <rect
        x="15.5"
        y="24"
        width="21"
        height="5.5"
        rx="1"
        fill={plateFill(3)}
        fillOpacity={plateOpacity(3)}
        stroke="#020617"
        strokeWidth="1"
      />
      {/* Plate 2 (Mid-Lower Kevlar MOLLE Pouch Plate) */}
      <rect
        x="15.5"
        y="31"
        width="21"
        height="5"
        rx="1"
        fill={plateFill(2)}
        fillOpacity={plateOpacity(2)}
        stroke="#020617"
        strokeWidth="1"
      />
      {/* Plate 1 (Lower Abdomen Trauma Guard Plate) */}
      <path
        d="M16.5 37.5H35.5L34 41.5H18L16.5 37.5Z"
        fill={plateFill(1)}
        fillOpacity={plateOpacity(1)}
        stroke="#020617"
        strokeWidth="1"
      />

      {/* Side Cummerbund Straps */}
      <path d="M9.5 24H13.5M9.5 29H13.5M9.5 34H13.5" stroke={vestStroke} strokeOpacity="0.65" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M38.5 24H42.5M38.5 29H42.5M38.5 34H42.5" stroke={vestStroke} strokeOpacity="0.65" strokeWidth="1.5" strokeLinecap="round" />

      {/* Fracture Crack Overlay when Damaged (<50%) */}
      {pct < 50 && (
        <path
          d="M21 16.5L25 22.5L22.5 28L28 34.5"
          stroke={pct === 0 ? '#ef4444' : '#fef08a'}
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={pct === 0 ? '0.9' : '0.72'}
        />
      )}
    </svg>
  );
};

/**
 * Biometric Tactical Health Cross + EKG Pulse Emblem
 */
export const BiometricHealthCrestSvg: React.FC<{
  hp: number;
  className?: string;
}> = ({ hp, className = 'w-5 h-5' }) => {
  const color = hp > 60 ? '#34d399' : hp > 30 ? '#fbbf24' : '#f43f5e';
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="4" fill="#0b1322" stroke={color} strokeWidth="1.6" />
      <path
        d="M4.5 12.5H8L9.8 7.5L12.6 16.5L14.8 11L16.2 12.5H19.5"
        stroke={color}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/**
 * Esports 4-Bar Network Signal Strength Icon
 */
export const NetworkSignalBarsSvg: React.FC<{
  pingMs: number | null;
  connected: boolean;
  className?: string;
}> = ({ pingMs, connected, className = 'w-4 h-3.5' }) => {
  const activeBars = !connected
    ? 0
    : pingMs === null
      ? 4
      : pingMs <= 65
        ? 4
        : pingMs <= 120
          ? 3
          : pingMs <= 185
            ? 2
            : 1;
  const barColor = !connected
    ? '#f43f5e'
    : activeBars === 4
      ? '#34d399'
      : activeBars === 3
        ? '#38bdf8'
        : activeBars === 2
          ? '#fbbf24'
          : '#f43f5e';

  return (
    <svg viewBox="0 0 18 14" fill="none" className={className} aria-hidden="true">
      <rect x="1" y="10" width="3" height="4" rx="0.8" fill={activeBars >= 1 ? barColor : '#334155'} />
      <rect x="5.5" y="7" width="3" height="7" rx="0.8" fill={activeBars >= 2 ? barColor : '#334155'} />
      <rect x="10" y="4" width="3" height="10" rx="0.8" fill={activeBars >= 3 ? barColor : '#334155'} />
      <rect x="14.5" y="1" width="3" height="13" rx="0.8" fill={activeBars >= 4 ? barColor : '#334155'} />
    </svg>
  );
};

/**
 * Dimas Royale Luminous 24K Golden Skull Emblem (appears glowing beside killer's Nick)
 */
export const GoldenSkullBadgeSvg: React.FC<{
  className?: string;
}> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <defs>
      <radialGradient id="mhpGoldSkullAura" cx="50%" cy="48%" r="50%">
        <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
        <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.5" />
        <stop offset="100%" stopColor="#ea580c" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="mhpGoldSkullMetal" x1="8" y1="4" x2="24" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fffbeb" />
        <stop offset="32%" stopColor="#fde047" />
        <stop offset="70%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#92400e" />
      </linearGradient>
    </defs>
    {/* Radiant golden flame halo */}
    <circle cx="16" cy="16" r="15" fill="url(#mhpGoldSkullAura)" />
    {/* Crown fire spikes */}
    <path
      d="M16 2.2L18.6 7.4L23.8 5.2L22.2 10.6L26.8 13.6L22.2 15.8L9.8 15.8L5.2 13.6L9.8 10.6L8.2 5.2L13.4 7.4Z"
      fill="#fb923c"
      opacity="0.72"
    />
    {/* Sculpted 24K Gold Skull */}
    <path
      d="M16 5.5C10.5 5.5 6.8 9.2 6.8 14.3C6.8 17.3 8.1 19.6 10.3 20.9L10.7 24.8C10.8 25.8 11.7 26.5 12.7 26.5H19.3C20.3 26.5 21.2 25.8 21.3 24.8L21.7 20.9C23.9 19.6 25.2 17.3 25.2 14.3C25.2 9.2 21.5 5.5 16 5.5Z"
      fill="url(#mhpGoldSkullMetal)"
      stroke="#fef9c3"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    {/* Glowing fiery eyes */}
    <ellipse cx="12.2" cy="15.2" rx="2.7" ry="2.2" fill="#290d02" />
    <ellipse cx="19.8" cy="15.2" rx="2.7" ry="2.2" fill="#290d02" />
    <circle cx="12.2" cy="15.1" r="1.45" fill="#fff7ed" />
    <circle cx="19.8" cy="15.1" r="1.45" fill="#fff7ed" />
    <circle cx="12.2" cy="15.1" r="0.8" fill="#fb923c" />
    <circle cx="19.8" cy="15.1" r="0.8" fill="#fb923c" />
    {/* Nose + Jaw teeth */}
    <path d="M16 17.5L17.4 20.2H14.6L16 17.5Z" fill="#451a03" />
    <path
      d="M13.2 22.8V26.2M16 22.8V26.4M18.8 22.8V26.2"
      stroke="#451a03"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);

