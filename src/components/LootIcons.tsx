import React from 'react';
import { AMMO_TYPES, BACKPACK_CONFIGS } from '../game/constants';
import { BackpackLevel, DropLootItemHud } from '../game/types';
import { WeaponSvg } from './WeaponIcons';

export const LootItemSvg: React.FC<{
  item: Pick<
    DropLootItemHud,
    'id' | 'kind' | 'itemVariant' | 'attachCategory' | 'attachTier' | 'scopeVariant' | 'weaponIndex' | 'backpackLevel' | 'ammoCaliber'
  >;
  skinIndex?: number;
  className?: string;
}> = ({ item, skinIndex, className = 'w-24 h-20' }) => {
  if (item.kind === 'weapon' && typeof item.weaponIndex === 'number') {
    return (
      <div className="w-full h-full flex items-center justify-center p-2">
        <WeaponSvg weaponIndex={item.weaponIndex} skinIndex={skinIndex} className="w-full h-14 max-w-[156px]" />
      </div>
    );
  }

  if (item.kind === 'backpack') {
    const lv = (item.backpackLevel ?? 1) as BackpackLevel;
    const cfg = BACKPACK_CONFIGS[lv];
    const bodyColors: Record<BackpackLevel, [string, string]> = {
      0: ['#475569', '#94a3b8'],
      1: ['#365314', '#4ade80'],
      2: ['#1e3a8a', '#38bdf8'],
      3: ['#4c1d95', '#c084fc'],
      4: ['#991b1b', '#fbbf24'],
      5: ['#0f172a', '#f43f5e'],
    };
    const [main, acc] = bodyColors[lv];
    return (
      <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`bp_${lv}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={main} />
            <stop offset="100%" stopColor="#090d16" />
          </linearGradient>
        </defs>
        {/* Shoulder straps */}
        <path d="M36 14 C28 14, 24 24, 26 42" fill="none" stroke="#1e293b" strokeWidth="6" strokeLinecap="round" />
        <path d="M84 14 C92 14, 96 24, 94 42" fill="none" stroke="#1e293b" strokeWidth="6" strokeLinecap="round" />
        {/* Side pouches for Lv2+ */}
        {lv >= 2 && (
          <>
            <rect x="20" y="34" width="12" height="30" rx="4" fill={main} stroke={acc} strokeWidth="1.4" />
            <rect x="88" y="34" width="12" height="30" rx="4" fill={main} stroke={acc} strokeWidth="1.4" />
          </>
        )}
        {/* Main tactical pack */}
        <rect x="30" y="16" width="60" height="62" rx="11" fill={`url(#bp_${lv})`} stroke={acc} strokeWidth="2.2" />
        {/* Top armored flap */}
        <path d="M31 24 C31 15, 89 15, 89 24 L89 41 L31 41 Z" fill={main} stroke={acc} strokeWidth="1.8" />
        {/* Tactical webbing & buckle straps */}
        <rect x="42" y="36" width="6" height="16" rx="1.5" fill="#cbd5e1" />
        <rect x="72" y="36" width="6" height="16" rx="1.5" fill="#cbd5e1" />
        <rect x="41" y="42" width="8" height="5" rx="1" fill={acc} />
        <rect x="71" y="42" width="8" height="5" rx="1" fill={acc} />
        {/* Front zippered pouch */}
        <rect x="38" y="51" width="44" height="21" rx="5" fill="#0b1220" stroke={acc} strokeWidth="1.5" />
        <line x1="42" y1="57" x2="78" y2="57" stroke="#64748b" strokeWidth="1.5" strokeDasharray="3 2" />
        {/* Level armor core for Lv3-5 */}
        {lv >= 3 && (
          <polygon points="60,21 67,29 60,37 53,29" fill={acc} stroke="#ffffff" strokeWidth="1" />
        )}
        {/* Level pill stamp */}
        <rect x="47" y="60" width="26" height="9" rx="2.5" fill={acc} />
        <text x="60" y="67" textAnchor="middle" fill="#090d16" fontSize="7" fontWeight="900" fontFamily="monospace">
          NV.{lv}
        </text>
        <title>{cfg.name}</title>
      </svg>
    );
  }

  if (item.kind === 'attachment') {
    const cat =
      item.attachCategory ||
      (item.id.includes('scope')
        ? 'scope'
        : item.id.includes('stock')
          ? 'stock'
          : item.id.includes('mag')
            ? 'mag'
            : 'silencer');
    const tier = item.attachTier ?? 1;
    const tierAccent = tier >= 3 ? '#fbbf24' : tier === 2 ? '#c084fc' : '#38bdf8';

    if (cat === 'scope') {
      const sv = item.scopeVariant ?? 1;
      const lensCol =
        sv === 5 ? '#ff1744' : sv === 4 ? '#ff7043' : sv === 3 ? '#4ade80' : sv === 2 ? '#22d3ee' : '#ef4444';
      const isThermal = sv === 4 || sv === 5;
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <rect x="24" y="62" width="72" height="10" rx="2" fill="#1e293b" stroke="#64748b" strokeWidth="1.5" />
          {isThermal ? (
            <>
              <rect x="18" y="24" width="84" height="34" rx="8" fill="#111827" stroke={lensCol} strokeWidth="2.2" />
              <rect x="10" y="20" width="16" height="42" rx="4" fill="#1e1b4b" stroke={lensCol} strokeWidth="2" />
              <rect x="94" y="27" width="14" height="28" rx="3" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.6" />
              <circle cx="60" cy="41" r="14" fill="#1e1b4b" stroke={lensCol} strokeWidth="1.8" />
              <circle cx="60" cy="41" r="8" fill="none" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="3 2" />
              <line x1="42" y1="41" x2="78" y2="41" stroke="#fde047" strokeWidth="1.3" />
              <line x1="60" y1="24" x2="60" y2="58" stroke="#fde047" strokeWidth="1.3" />
              <circle cx="60" cy="41" r="2.8" fill="#fef08a" />
              <text x="60" y="84" textAnchor="middle" fill={lensCol} fontSize="11" fontWeight="800" fontFamily="monospace">
                {sv === 5 ? 'IR 8X' : 'IR 4X'}
              </text>
            </>
          ) : (
            <>
              <path d="M30 62 L36 22 L84 22 L90 62 Z" fill="#0f172a" stroke={lensCol} strokeWidth="2.2" />
              <circle cx="60" cy="40" r="14" fill="#040812" stroke={lensCol} strokeWidth="1.5" />
              {sv === 2 && <circle cx="60" cy="40" r="8" fill="none" stroke={lensCol} strokeWidth="1.4" strokeDasharray="4 2" />}
              {sv === 3 && <path d="M54 44 L60 37 L66 44" fill="none" stroke={lensCol} strokeWidth="1.8" />}
              <circle cx="60" cy="40" r="2.6" fill={lensCol} />
            </>
          )}
        </svg>
      );
    }

    if (cat === 'stock') {
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          <path d="M18 32 L78 28 L88 22 L98 22 L98 38 L82 40 L26 68 L14 68 Z" fill="#1e293b" stroke={tierAccent} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="34,44 68,38 64,49 32,58" fill="#090d16" stroke={tierAccent} strokeWidth="1.2" />
          <rect x="12" y="30" width="8" height="40" rx="2" fill="#0f172a" stroke={tierAccent} strokeWidth="1.4" />
        </svg>
      );
    }

    if (cat === 'mag') {
      return (
        <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
          {tier >= 3 ? (
            <>
              <circle cx="38" cy="54" r="18" fill="#1e293b" stroke={tierAccent} strokeWidth="2.2" />
              <circle cx="82" cy="54" r="18" fill="#1e293b" stroke={tierAccent} strokeWidth="2.2" />
              <rect x="46" y="20" width="28" height="44" rx="4" fill="#0f172a" stroke={tierAccent} strokeWidth="2.2" />
              <rect x="52" y="14" width="16" height="8" rx="1" fill="#eab308" />
            </>
          ) : (
            <>
              <path d="M46 18 L74 18 L70 68 L40 74 Z" fill="#1e293b" stroke={tierAccent} strokeWidth="2.2" />
              <rect x="50" y="12" width="18" height="7" rx="1" fill="#eab308" />
              <line x1="48" y1="36" x2="68" y2="36" stroke={tierAccent} strokeWidth="1.6" />
              <line x1="46" y1="52" x2="66" y2="52" stroke={tierAccent} strokeWidth="1.6" />
            </>
          )}
        </svg>
      );
    }

    // Realistic Knurled Tactical Silencer / Suppressor
    return (
      <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="silBody" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="45%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#090d16" />
          </linearGradient>
        </defs>
        {/* Threaded muzzle collar */}
        <rect x="14" y="37" width="14" height="16" rx="2" fill="#eab308" stroke="#fef08a" strokeWidth="1.2" />
        <line x1="18" y1="37" x2="18" y2="53" stroke="#713f12" strokeWidth="1.5" />
        <line x1="22" y1="37" x2="22" y2="53" stroke="#713f12" strokeWidth="1.5" />
        {/* Main matte suppressor tube */}
        <rect x="28" y="31" width="76" height="28" rx="5" fill="url(#silBody)" stroke="#10b981" strokeWidth="1.8" />
        {/* Cooling baffles & knurled ribs */}
        {[40, 48, 56, 64, 72, 80, 88].map((rx) => (
          <line key={rx} x1={rx} y1="33" x2={rx} y2="57" stroke="#334155" strokeWidth="2.4" />
        ))}
        {/* Highlight ridge */}
        <rect x="33" y="34" width="66" height="4" rx="2" fill="#94a3b8" opacity="0.35" />
        {/* End cap & sound-wave emblem */}
        <rect x="100" y="34" width="7" height="22" rx="2" fill="#0f172a" stroke="#34d399" strokeWidth="1.2" />
        <path d="M52 21 Q60 15 68 21" fill="none" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
        <path d="M55 26 Q60 22 65 26" fill="none" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (item.kind === 'armor') {
    return (
      <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
        <path
          d="M36 16 L48 16 L52 25 L68 25 L72 16 L84 16 L92 32 L85 39 L85 74 L35 74 L35 39 L28 32 Z"
          fill="#1e293b"
          stroke="#38bdf8"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <rect x="44" y="32" width="32" height="22" rx="3" fill="#0f172a" stroke="#7dd3fc" strokeWidth="1.4" />
        <rect x="42" y="58" width="16" height="12" rx="2" fill="#334155" stroke="#38bdf8" strokeWidth="1" />
        <rect x="62" y="58" width="16" height="12" rx="2" fill="#334155" stroke="#38bdf8" strokeWidth="1" />
        <polygon points="60,36 67,43 60,50 53,43" fill="#38bdf8" />
      </svg>
    );
  }

  if (item.kind === 'ice_wall') {
    return (
      <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
        <polygon points="60,12 88,28 84,74 36,74 32,28" fill="#0c4a6e" stroke="#67e8f9" strokeWidth="2.4" />
        <polygon points="60,18 79,30 75,68 45,68 41,30" fill="#0284c7" opacity="0.65" />
        <line x1="60" y1="22" x2="60" y2="66" stroke="#e0f2fe" strokeWidth="2.5" />
        <line x1="42" y1="45" x2="78" y2="45" stroke="#e0f2fe" strokeWidth="2.5" />
        <line x1="48" y1="31" x2="72" y2="59" stroke="#bae6fd" strokeWidth="1.8" />
        <line x1="72" y1="31" x2="48" y2="59" stroke="#bae6fd" strokeWidth="1.8" />
      </svg>
    );
  }

  if (item.kind === 'drone') {
    return (
      <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
        <line x1="30" y1="26" x2="90" y2="64" stroke="#64748b" strokeWidth="4.5" strokeLinecap="round" />
        <line x1="90" y1="26" x2="30" y2="64" stroke="#64748b" strokeWidth="4.5" strokeLinecap="round" />
        {[[30, 26], [90, 26], [30, 64], [90, 64]].map(([cx, cy], i) => (
          <g key={i}>
            <circle cx={cx} cy={cy} r="13" fill="#0f172a" fillOpacity="0.45" stroke="#22d3ee" strokeWidth="1.6" strokeDasharray="5 3" />
            <circle cx={cx} cy={cy} r="3.5" fill="#94a3b8" />
          </g>
        ))}
        <rect x="46" y="34" width="28" height="22" rx="6" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
        <circle cx="60" cy="45" r="5.5" fill="#22d3ee" />
      </svg>
    );
  }

  if (item.kind === 'ammo') {
    const cal = (item.ammoCaliber as keyof typeof AMMO_TYPES) || '5.56mm';
    const def = AMMO_TYPES[cal] || AMMO_TYPES['5.56mm'];
    const accHex = `#${def.accent.toString(16).padStart(6, '0')}`;
    return (
      <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
        <rect x="24" y="26" width="72" height="46" rx="5" fill="#1e293b" stroke={accHex} strokeWidth="2.2" />
        <rect x="24" y="26" width="72" height="12" rx="3" fill="#334155" stroke={accHex} strokeWidth="1.5" />
        {[40, 52, 64, 76].map((bx) => (
          <g key={bx}>
            <rect x={bx} y="44" width="6" height="20" rx="1" fill="#eab308" />
            <polygon points={`${bx},44 ${bx + 3},36 ${bx + 6},44`} fill="#f59e0b" />
          </g>
        ))}
      </svg>
    );
  }

  // Consumables: separate realistic Medkit, Frag Grenade, and Smoke Canister!
  const variant =
    item.itemVariant ||
    (item.id.includes('smoke') ? 'smoke' : item.id.includes('frag') ? 'frag' : 'medkit');

  if (variant === 'frag') {
    // M67 Realistic Frag Grenade
    return (
      <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
        {/* Top fuse + curved spoon lever */}
        <rect x="52" y="16" width="16" height="12" rx="2" fill="#94a3b8" />
        <path d="M68 18 C82 22, 86 38, 82 56" fill="none" stroke="#cbd5e1" strokeWidth="5" strokeLinecap="round" />
        {/* Pull pin ring */}
        <circle cx="44" cy="22" r="7" fill="none" stroke="#fbbf24" strokeWidth="2.5" />
        {/* Textured olive body */}
        <ellipse cx="60" cy="52" rx="22" ry="25" fill="#365314" stroke="#84cc16" strokeWidth="2" />
        <line x1="40" y1="45" x2="80" y2="45" stroke="#1a2e05" strokeWidth="2" />
        <line x1="40" y1="59" x2="80" y2="59" stroke="#1a2e05" strokeWidth="2" />
        <line x1="60" y1="28" x2="60" y2="76" stroke="#1a2e05" strokeWidth="2" />
        <rect x="44" y="49" width="32" height="7" rx="1.5" fill="#eab308" opacity="0.88" />
      </svg>
    );
  }

  if (variant === 'smoke') {
    // M18 Tactical Smoke Canister
    return (
      <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
        <circle cx="45" cy="20" r="6" fill="none" stroke="#38bdf8" strokeWidth="2.2" />
        <rect x="51" y="15" width="18" height="9" rx="2" fill="#94a3b8" />
        <rect x="43" y="24" width="34" height="52" rx="5" fill="#334155" stroke="#cbd5e1" strokeWidth="2" />
        <rect x="43" y="34" width="34" height="12" fill="#e2e8f0" />
        <rect x="43" y="54" width="34" height="8" fill="#38bdf8" opacity="0.7" />
        {/* Smoke wisps */}
        <circle cx="84" cy="24" r="7" fill="#e2e8f0" opacity="0.45" />
        <circle cx="92" cy="18" r="5" fill="#f8fafc" opacity="0.35" />
      </svg>
    );
  }

  // Medkit Tactical Hard-Case
  return (
    <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
      {/* Carrying handle */}
      <path d="M46 22 L46 15 L74 15 L74 22" fill="none" stroke="#cbd5e1" strokeWidth="4.5" strokeLinejoin="round" />
      {/* White/slate medical hard case */}
      <rect x="24" y="22" width="72" height="54" rx="8" fill="#f1f5f9" stroke="#ef4444" strokeWidth="2.5" />
      {/* Latches */}
      <rect x="34" y="20" width="9" height="6" rx="1" fill="#475569" />
      <rect x="77" y="20" width="9" height="6" rx="1" fill="#475569" />
      {/* Bold Red Medical Cross */}
      <rect x="54" y="33" width="12" height="32" rx="2" fill="#dc2626" />
      <rect x="44" y="43" width="32" height="12" rx="2" fill="#dc2626" />
    </svg>
  );
};
