import React, { useId } from 'react';
import { BASE_CHARACTERS, PARACHUTE_SKINS, WEAPON_DEFAULT_PROFILES, WEAPON_PATHS, WEAPON_SKINS, hexCss } from '../game/constants';
import { CharacterLook } from '../game/types';

export const WeaponSvg: React.FC<{ weaponIndex: number; skinIndex?: number; className?: string }> = ({
  weaponIndex,
  skinIndex,
  className = 'w-16 h-6',
}) => {
  const uid = useId().replace(/:/g, '');
  const skin = skinIndex !== undefined ? WEAPON_SKINS[skinIndex] : undefined;
  const isDefaultSkin = !skinIndex || skinIndex === 0;
  const prof = WEAPON_DEFAULT_PROFILES[weaponIndex] || WEAPON_DEFAULT_PROFILES[0];
  const baseColor = isDefaultSkin
    ? hexCss(prof.receiverHex)
    : skin
      ? hexCss(skin.c)
      : 'currentColor';
  const glowHex = skin?.glowColor ? hexCss(skin.glowColor) : skin?.em ? hexCss(skin.em) : undefined;
  const isGlowing = Boolean(skin?.isGlowing);
  const glow = glowHex
    ? `drop-shadow(0 0 ${isGlowing ? '7px' : '4px'} ${glowHex})`
    : undefined;
  const finish = isDefaultSkin ? prof.receiverFinish : skin?.finish;

  let fillVal = baseColor;
  let defs: React.ReactNode = null;

  if (isDefaultSkin && (prof.furnitureFinish === 'wood' || prof.furnitureHex !== prof.receiverHex)) {
    const id = `twotone_${uid}`;
    fillVal = `url(#${id})`;
    const recHex = hexCss(prof.receiverHex);
    const furnHex = hexCss(prof.furnitureHex);
    const recHi = prof.receiverFinish === 'chrome' ? '#e2e8f0' : recHex;
    defs = (
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0.25">
          <stop offset="0%" stopColor={furnHex} />
          <stop offset="28%" stopColor={furnHex} />
          <stop offset="32%" stopColor={recHi} />
          <stop offset="68%" stopColor={recHex} />
          <stop offset="72%" stopColor={prof.furnitureFinish === 'wood' ? furnHex : recHex} />
          <stop offset="100%" stopColor={recHex} />
        </linearGradient>
      </defs>
    );
  } else if (finish === 'wood') {
    const id = `wood_${uid}`;
    fillVal = `url(#${id})`;
    defs = (
      <defs>
        <pattern id={id} width="24" height="8" patternUnits="userSpaceOnUse">
          <rect width="24" height="8" fill="#7c4322" />
          <line x1="0" y1="2" x2="24" y2="2" stroke="#5a2e14" strokeWidth="1.5" />
          <line x1="0" y1="6" x2="24" y2="5" stroke="#9e5a31" strokeWidth="1" />
        </pattern>
      </defs>
    );
  } else if (finish === 'carbon') {
    const id = `carbon_${uid}`;
    fillVal = `url(#${id})`;
    defs = (
      <defs>
        <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="#171c24" />
          <rect width="3" height="3" fill="#2c3544" />
          <rect x="3" y="3" width="3" height="3" fill="#2c3544" />
        </pattern>
      </defs>
    );
  } else if (finish === 'camo') {
    const id = `camo_${uid}`;
    fillVal = `url(#${id})`;
    defs = (
      <defs>
        <pattern id={id} width="22" height="16" patternUnits="userSpaceOnUse">
          <rect width="22" height="16" fill={skin?.c === 0x706c4e ? '#706c4e' : '#4b5e2e'} />
          <ellipse cx="6" cy="5" rx="5" ry="3" fill="#2f3d1d" />
          <ellipse cx="16" cy="11" rx="6" ry="3.5" fill={skin?.c === 0x706c4e ? '#9b916c' : '#6e7e46'} />
          <circle cx="15" cy="4" r="2.5" fill="#4a3822" />
        </pattern>
      </defs>
    );
  } else if (finish === 'chrome' || finish === 'gold') {
    const id = `metal_${uid}`;
    fillVal = `url(#${id})`;
    const isGold = finish === 'gold';
    defs = (
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isGold ? '#b45309' : '#94a3b8'} />
          <stop offset="45%" stopColor={isGold ? '#fde047' : '#f8fafc'} />
          <stop offset="100%" stopColor={isGold ? '#92400e' : '#64748b'} />
        </linearGradient>
      </defs>
    );
  } else if (finish === 'vibranium' || finish === 'damascus') {
    const id = `vib_${uid}`;
    fillVal = `url(#${id})`;
    const isGreen = skin?.c === 0x2c3329;
    defs = (
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor={isGreen ? '#1f261d' : '#18181b'} />
          <stop offset="35%" stopColor={isGreen ? '#14532d' : '#3b0764'} />
          <stop offset="55%" stopColor={glowHex || '#c084fc'} />
          <stop offset="75%" stopColor={isGreen ? '#2c3329' : '#27272a'} />
          <stop offset="100%" stopColor="#09090b" />
        </linearGradient>
      </defs>
    );
  } else if (finish === 'titanium' || finish === 'uru') {
    const id = `ti_${uid}`;
    fillVal = `url(#${id})`;
    defs = (
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0%" stopColor={baseColor} />
          <stop offset="40%" stopColor="#cbd5e1" stopOpacity="0.55" />
          <stop offset="55%" stopColor={glowHex || '#38bdf8'} />
          <stop offset="75%" stopColor={baseColor} />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
      </defs>
    );
  } else if (finish === 'fire') {
    const id = `fire_${uid}`;
    fillVal = `url(#${id})`;
    defs = (
      <defs>
        <linearGradient id={id} x1="0" y1="0.8" x2="1" y2="0.1">
          <stop offset="0%" stopColor="#450a0a" />
          <stop offset="32%" stopColor="#dc2626" />
          <stop offset="62%" stopColor="#f97316" />
          <stop offset="86%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#fff7ed" />
        </linearGradient>
      </defs>
    );
  } else if (finish === 'diamond') {
    const id = `diamond_${uid}`;
    fillVal = `url(#${id})`;
    defs = (
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0.7">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="28%" stopColor="#ffffff" />
          <stop offset="52%" stopColor="#38bdf8" />
          <stop offset="76%" stopColor="#f5d0fe" />
          <stop offset="100%" stopColor="#e0f2fe" />
        </linearGradient>
      </defs>
    );
  } else if (finish === 'dragon') {
    const id = `dragon_${uid}`;
    fillVal = `url(#${id})`;
    const hi = glowHex || '#fbbf24';
    defs = (
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0.5">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="30%" stopColor={baseColor} />
          <stop offset="56%" stopColor={hi} />
          <stop offset="82%" stopColor={baseColor} />
          <stop offset="100%" stopColor="#090d16" />
        </linearGradient>
      </defs>
    );
  } else if (finish === 'energy' || finish === 'plasma' || finish === 'neon' || finish === 'ice' || finish === 'ruby') {
    const id = `energy_${uid}`;
    fillVal = `url(#${id})`;
    const hi = glowHex || baseColor;
    defs = (
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0%" stopColor={baseColor} />
          <stop offset="38%" stopColor={hi} />
          <stop offset="58%" stopColor="#ffffff" stopOpacity="0.88" />
          <stop offset="78%" stopColor={hi} />
          <stop offset="100%" stopColor={baseColor} />
        </linearGradient>
      </defs>
    );
  }

  const effectType = skin?.effectType;
  const vfxColor = glowHex || baseColor;

  return (
    <svg
      viewBox="0 0 200 70"
      className={`${className} ${isGlowing ? 'animate-skin-glow' : ''}`}
      style={{ color: vfxColor, filter: glow }}
      fill={fillVal}
    >
      {defs}

      {/* Free Fire Inspired Special Weapon Skin VFX Overlay */}
      {effectType === 'dragon_fire' && (
        <g className="ff-weapon-vfx" opacity="0.88">
          <path
            d="M12 42 Q35 12, 72 22 T138 18 T188 26 Q155 48, 105 45 T24 48 Z"
            fill="none"
            stroke={vfxColor}
            strokeWidth="2.2"
          />
          <polygon points="36,16 44,4 50,18" fill={vfxColor} opacity="0.75" />
          <polygon points="94,14 103,2 110,16" fill="#fef08a" opacity="0.7" />
        </g>
      )}
      {effectType === 'crimson_lightning' && (
        <g className="hero-avatar-bolt">
          <polyline
            points="16,34 42,14 60,26 92,8 118,24 152,10 184,26"
            fill="none"
            stroke={vfxColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
      {effectType === 'frost_crystals' && (
        <g className="ff-weapon-vfx">
          <polygon points="48,14 54,6 60,14 54,22" fill="#e0f2fe" opacity="0.85" />
          <polygon points="122,12 128,4 134,12 128,20" fill={vfxColor} opacity="0.85" />
          <polygon points="164,20 169,14 174,20 169,26" fill="#ffffff" opacity="0.8" />
        </g>
      )}
      {effectType === 'plasma_orbit' && (
        <g className="ff-weapon-vfx">
          <ellipse cx="102" cy="34" rx="74" ry="20" fill="none" stroke={vfxColor} strokeWidth="1.6" strokeDasharray="8 5" />
          <circle cx="176" cy="30" r="4" fill="#fef08a" opacity="0.9" />
        </g>
      )}
      {effectType === 'gold_ember' && (
        <g className="ff-weapon-vfx">
          <circle cx="42" cy="18" r="2.6" fill="#fde047" />
          <circle cx="88" cy="12" r="2.2" fill="#fb923c" />
          <circle cx="136" cy="15" r="2.8" fill="#fef08a" />
          <circle cx="172" cy="22" r="2" fill="#f97316" />
        </g>
      )}
      {effectType === 'vibranium_pulse' && (
        <g className="ff-weapon-vfx">
          <path d="M24 22 L44 10 L66 20 L92 10 L118 20 L148 12" fill="none" stroke={vfxColor} strokeWidth="2" />
          <circle cx="92" cy="10" r="3" fill="#f0abfc" />
        </g>
      )}
      {(effectType === 'fire_flame' || effectType === 'royale_inferno') && (
        <g className="ff-weapon-vfx" opacity="0.96">
          <path d="M16 38 Q34 6, 54 24 Q72 0, 94 20 Q114 2, 136 18 Q158 4, 184 26" fill="none" stroke="#ff5500" strokeWidth={effectType === 'royale_inferno' ? '3.1' : '2.6'} />
          <polygon points="44,24 54,2 64,24" fill="#ff5500" opacity="0.88" />
          <polygon points="92,22 104,0 116,22" fill="#fde047" opacity="0.94" />
          <polygon points="142,24 152,4 162,24" fill="#fb923c" opacity="0.88" />
          {effectType === 'royale_inferno' && (
            <>
              <circle cx="32" cy="14" r="2.6" fill="#fef08a" />
              <circle cx="128" cy="10" r="2.8" fill="#fde047" />
              <circle cx="174" cy="16" r="2.4" fill="#ff7b00" />
            </>
          )}
        </g>
      )}
      {effectType === 'diamond_sparkle' && (
        <g>
          <path className="mhp-diamond-twinkle" d="M46 8 L49 15 L56 18 L49 21 L46 28 L43 21 L36 18 L43 15 Z" fill="#ffffff" />
          <path className="mhp-diamond-twinkle" d="M108 4 L111 11 L118 14 L111 17 L108 24 L105 17 L98 14 L105 11 Z" fill="#e0f2fe" />
          <path className="mhp-diamond-twinkle" d="M162 12 L164 17 L169 19 L164 21 L162 26 L160 21 L155 19 L160 17 Z" fill="#67e8f9" />
        </g>
      )}
      {effectType === 'dragon_lights' && (
        <g className="ff-weapon-vfx" opacity="0.95">
          <path d="M18 32 Q50 4, 96 14 T182 22" fill="none" stroke={vfxColor} strokeWidth="2.4" />
          <polygon points="62,18 76,3 88,16" fill={vfxColor} opacity="0.88" />
          <polygon points="118,16 134,3 144,18" fill="#fef08a" opacity="0.82" />
          <circle cx="88" cy="18" r="3" fill="#ffffff" />
          <circle cx="136" cy="18" r="2.8" fill={vfxColor} />
        </g>
      )}

      <g dangerouslySetInnerHTML={{ __html: WEAPON_PATHS[weaponIndex] || WEAPON_PATHS[0] }} />
    </svg>
  );
};

export const ParachuteSvg: React.FC<{ skinIndex: number; className?: string }> = ({
  skinIndex,
  className = 'w-14 h-9',
}) => {
  const skin = PARACHUTE_SKINS[skinIndex] || PARACHUTE_SKINS[0];
  const main = hexCss(skin.c);
  const acc = hexCss(skin.accent);
  const clipId = `para-clip-${skinIndex}`;
  return (
    <svg viewBox="0 0 80 48" className={className} aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <path d="M5 23 C12 7, 68 7, 75 23 C65 18, 56 18, 48 21 C42 19, 38 19, 32 21 C24 18, 15 18, 5 23 Z" />
        </clipPath>
      </defs>
      {/* Inflated 7-cell ram-air parafoil canopy */}
      <path
        d="M5 23 C12 7, 68 7, 75 23 C65 18, 56 18, 48 21 C42 19, 38 19, 32 21 C24 18, 15 18, 5 23 Z"
        fill={main}
        stroke={acc}
        strokeWidth="1.4"
      />
      <g clipPath={`url(#${clipId})`}>
        {skin.pattern === 'bat' && (
          <path d="M40 10 L45 14 L54 11 L49 18 L40 20 L31 18 L26 11 L35 14 Z" fill={acc} />
        )}
        {skin.pattern === 'camo' && (
          <>
            <ellipse cx="18" cy="16" rx="8" ry="4" fill={acc} opacity="0.85" />
            <ellipse cx="40" cy="13" rx="10" ry="4.5" fill={acc} opacity="0.8" />
            <ellipse cx="62" cy="17" rx="8" ry="4" fill={acc} opacity="0.85" />
            <ellipse cx="30" cy="19" rx="6" ry="3" fill="#0f172a" opacity="0.45" />
          </>
        )}
        {skin.pattern === 'stripe' && (
          <>
            <rect x="20" y="7" width="7" height="17" fill={acc} />
            <rect x="53" y="7" width="7" height="17" fill={acc} />
            <rect x="37" y="7" width="6" height="17" fill={acc} opacity="0.6" />
          </>
        )}
        {skin.pattern === 'brigade' && (
          <>
            <polygon points="40,8 48,15 40,21 32,15" fill={acc} />
            <line x1="16" y1="15" x2="30" y2="15" stroke={acc} strokeWidth="2.2" />
            <line x1="50" y1="15" x2="64" y2="15" stroke={acc} strokeWidth="2.2" />
          </>
        )}
        {skin.pattern === 'eagle' && (
          <path d="M12 16 L32 12 L40 9 L48 12 L68 16 L54 18 L40 15 L26 18 Z" fill={acc} />
        )}
        {skin.pattern === 'digital' && (
          <>
            <rect x="14" y="12" width="7" height="5" fill={acc} />
            <rect x="23" y="15" width="6" height="4" fill="#0f172a" opacity="0.55" />
            <rect x="34" y="10" width="9" height="5" fill={acc} />
            <rect x="46" y="14" width="7" height="5" fill={acc} opacity="0.8" />
            <rect x="58" y="12" width="8" height="5" fill="#0f172a" opacity="0.55" />
          </>
        )}
        {skin.pattern === 'shark' && (
          <>
            <path d="M18 17 L24 12 L29 17 L35 12 L40 17 L45 12 L51 17 L56 12 L62 17" fill="none" stroke="#ffffff" strokeWidth="2" />
            <circle cx="24" cy="11" r="2" fill={acc} />
            <circle cx="56" cy="11" r="2" fill={acc} />
          </>
        )}
        {skin.pattern === 'phoenix' && (
          <>
            <path d="M40 8 C50 11, 62 10, 72 18 C58 17, 50 19, 40 21 C30 19, 22 17, 8 18 C18 10, 30 11, 40 8 Z" fill={acc} opacity="0.88" />
            <circle cx="40" cy="13" r="3" fill="#fef08a" />
          </>
        )}
        {skin.pattern === 'carbon' && (
          <>
            <path d="M10 10 L70 10 M10 14 L70 14 M10 18 L70 18" stroke={acc} strokeWidth="1" strokeDasharray="4 4" opacity="0.7" />
            <rect x="33" y="9" width="14" height="12" fill={acc} opacity="0.35" />
          </>
        )}
        {skin.pattern === 'arctic' && (
          <>
            <polygon points="10,20 26,10 38,20" fill={acc} opacity="0.75" />
            <polygon points="40,19 54,9 68,20" fill="#ffffff" opacity="0.65" />
          </>
        )}
        {skin.pattern === 'lightning' && (
          <>
            <polyline points="22,9 18,15 24,15 19,21" fill="none" stroke={acc} strokeWidth="2.2" />
            <polyline points="42,8 37,14 43,14 38,21" fill="none" stroke="#ffffff" strokeWidth="2" />
            <polyline points="59,9 55,15 61,15 56,21" fill="none" stroke={acc} strokeWidth="2.2" />
          </>
        )}
        {/* 7-cell ripstop seam lines */}
        <line x1="16" y1="8" x2="15" y2="22" stroke="#020617" strokeOpacity="0.45" strokeWidth="1" />
        <line x1="25" y1="8" x2="25" y2="22" stroke="#020617" strokeOpacity="0.45" strokeWidth="1" />
        <line x1="35" y1="8" x2="35" y2="22" stroke="#020617" strokeOpacity="0.45" strokeWidth="1" />
        <line x1="45" y1="8" x2="45" y2="22" stroke="#020617" strokeOpacity="0.45" strokeWidth="1" />
        <line x1="55" y1="8" x2="55" y2="22" stroke="#020617" strokeOpacity="0.45" strokeWidth="1" />
        <line x1="64" y1="8" x2="65" y2="22" stroke="#020617" strokeOpacity="0.45" strokeWidth="1" />
      </g>
      {/* Suspension lines & risers */}
      <line x1="9" y1="22" x2="35" y2="39" stroke="#cbd5e1" strokeWidth="1" opacity="0.85" />
      <line x1="22" y1="19" x2="36" y2="39" stroke="#cbd5e1" strokeWidth="1" opacity="0.85" />
      <line x1="35" y1="20" x2="38" y2="39" stroke="#cbd5e1" strokeWidth="1" opacity="0.85" />
      <line x1="45" y1="20" x2="42" y2="39" stroke="#cbd5e1" strokeWidth="1" opacity="0.85" />
      <line x1="58" y1="19" x2="44" y2="39" stroke="#cbd5e1" strokeWidth="1" opacity="0.85" />
      <line x1="71" y1="22" x2="45" y2="39" stroke="#cbd5e1" strokeWidth="1" opacity="0.85" />
      {/* Tactical harness pack */}
      <rect x="35" y="38" width="10" height="7" rx="1.8" fill="#0f172a" stroke={acc} strokeWidth="1.2" />
      <line x1="37" y1="41.5" x2="43" y2="41.5" stroke={acc} strokeWidth="1.2" />
    </svg>
  );
};

export const CharacterAvatarSvg: React.FC<{
  look: Partial<CharacterLook>;
  baseIndex?: number;
  className?: string;
}> = ({ look, baseIndex = 0, className = 'w-7 h-10' }) => {
  const q = { ...BASE_CHARACTERS[baseIndex], ...look };
  const c = (n: number) => hexCss(n);
  const hasHeroAura = Boolean(q.glow || q.arcReactor || q.hammer || q.eyeAmulet || q.hulkScale || q.chaosAura);

  if (q.cartoonBean) {
    return (
      <svg className={className} viewBox="0 0 30 46" aria-hidden="true">
        {/* Spiky purple mohawk */}
        <polygon points="10.5,8 12.2,1.5 14.5,7.2" fill="#a855f7" />
        <polygon points="13.2,7.5 15.2,0.8 17.4,7.5" fill="#c084fc" />
        <polygon points="16.2,7.8 18.8,2.2 19.8,8.5" fill="#a855f7" />
        {/* Yellow cartoon bean body */}
        <rect x="7" y="6" width="16" height="26" rx="8" fill="#facc15" />
        {/* Half-lidded cool eyes */}
        <ellipse cx="12" cy="14" rx="2.5" ry="3.1" fill="#ffffff" />
        <ellipse cx="18" cy="14" rx="2.5" ry="3.1" fill="#ffffff" />
        <circle cx="12.2" cy="14.6" r="1.05" fill="#0f172a" />
        <circle cx="18.2" cy="14.6" r="1.05" fill="#0f172a" />
        <rect x="9.3" y="10.6" width="5.4" height="2.6" rx="0.8" fill="#eab308" />
        <rect x="15.3" y="10.6" width="5.4" height="2.6" rx="0.8" fill="#eab308" />
        {/* Wide flat lavender mouth */}
        <rect x="11" y="19.2" width="8" height="2.2" rx="1" fill="#d8b4fe" />
        <line x1="11.6" y1="20.3" x2="18.4" y2="20.3" stroke="#1e293b" strokeWidth="0.6" />
        {/* Sky-blue shorts + drawstrings */}
        <rect x="7" y="25.5" width="16" height="8" rx="2" fill="#38bdf8" />
        <rect x="7" y="25.5" width="16" height="1.6" fill="#0284c7" />
        <line x1="14" y1="26.8" x2="13.2" y2="31" stroke="#0f172a" strokeWidth="0.8" />
        <line x1="16" y1="26.8" x2="16.8" y2="31" stroke="#0f172a" strokeWidth="0.8" />
        {/* Thin yellow arms + peace-sign right hand */}
        <line x1="7" y1="21" x2="3.5" y2="27" stroke="#facc15" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="23" y1="21" x2="26.5" y2="15.5" stroke="#facc15" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="26" y1="15.5" x2="25" y2="11.8" stroke="#facc15" strokeWidth="1.2" strokeLinecap="round" />
        <line x1="27" y1="15.5" x2="28.3" y2="12" stroke="#facc15" strokeWidth="1.2" strokeLinecap="round" />
        {/* Thin yellow legs & cartoon feet */}
        <rect x="10.4" y="33.5" width="2.4" height="9" rx="1.2" fill="#facc15" />
        <rect x="17.2" y="33.5" width="2.4" height="9" rx="1.2" fill="#facc15" />
        <ellipse cx="11" cy="43" rx="2.6" ry="1.5" fill="#eab308" />
        <ellipse cx="19" cy="43" rx="2.6" ry="1.5" fill="#eab308" />
      </svg>
    );
  }

  return (
    <svg
      className={`${className} ${hasHeroAura ? 'hero-avatar-pulse' : ''}`}
      viewBox="0 0 30 46"
      aria-hidden="true"
    >
      {/* Back Animated Hero Auras */}
      {q.arcReactor && (
        <circle cx="15" cy="19.5" r="7.5" fill="none" stroke="#38bdf8" strokeWidth="0.9" strokeDasharray="3 2" className="hero-avatar-orbit" />
      )}
      {q.hammer && (
        <g className="hero-avatar-bolt">
          <polyline points="2,14 6,8 4,18 9,12" fill="none" stroke="#7dd3fc" strokeWidth="1.1" />
          <polyline points="28,12 24,18 26,22 21,28" fill="none" stroke="#7dd3fc" strokeWidth="1.1" />
        </g>
      )}
      {q.eyeAmulet && (
        <g className="hero-avatar-orbit-head">
          <circle cx="15" cy="18" r="10.5" fill="none" stroke="#f59e0b" strokeWidth="0.8" strokeDasharray="2.5 2.5" opacity="0.78" />
          <rect x="7.6" y="10.6" width="14.8" height="14.8" fill="none" stroke="#22c55e" strokeWidth="0.6" opacity="0.6" />
        </g>
      )}
      {q.hulkScale && (
        <circle cx="15" cy="22" r="11" fill="none" stroke="#4ade80" strokeWidth="0.9" opacity="0.45" className="hero-avatar-shield" />
      )}

      {/* Energy Aura */}
      {q.chaosAura ? (
        <g className="hero-avatar-orbit">
          <circle cx="3" cy="20" r="2.4" fill="#ef4444" opacity="0.88" />
          <circle cx="27" cy="20" r="2.4" fill="#fb7185" opacity="0.88" />
          <circle cx="15" cy="31" r="1.8" fill="#ef4444" opacity="0.72" />
        </g>
      ) : null}

      {/* Back accessories: Cape, Shield, Quiver/Bow, Ghillie Cloak, Wavy Hair */}
      {q.cape ? <rect x="5" y="15" width="20" height="22" rx="1.5" fill={c(q.cape)} /> : null}
      {q.ghillieCloak ? <polygon points="15,10 3,34 27,34" fill="#344123" opacity="0.95" /> : null}
      {q.wavyBlonde ? (
        <>
          <ellipse cx="15" cy="11.5" rx="8.8" ry="6.2" fill={c(q.h)} />
          <ellipse cx="15" cy="17.5" rx="7.2" ry="4" fill="#d9aa38" />
        </>
      ) : null}
      {q.shieldBack ? (
        <g className="hero-avatar-shield">
          <circle cx="23" cy="21" r="6.2" fill="#dc2626" stroke="#f8fafc" strokeWidth="1.2" />
          <circle cx="23" cy="21" r="3.4" fill="#1d4ed8" />
          <circle cx="23" cy="21" r="1.4" fill="#f8fafc" />
        </g>
      ) : null}
      {q.bow ? (
        <g>
          <path d="M24 12 C28 18, 28 28, 24 34" fill="none" stroke="#a855f7" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="24" y1="12" x2="24" y2="34" stroke="#e9d5ff" strokeWidth="0.6" className="hero-avatar-bolt" />
        </g>
      ) : null}

      {/* Torso & Arms */}
      <rect
        x={q.hulkScale ? 6.5 : 8}
        y="14"
        width={q.hulkScale ? 17 : 14}
        height="14"
        rx="3"
        fill={q.utilityUniform ? '#8f97a0' : c(q.t)}
      />
      {q.utilityUniform ? (
        <>
          <rect x="8" y="17.5" width="14" height="10.5" rx="1.5" fill={c(q.t)} />
          <rect x="9.5" y="18.5" width="3.8" height="4" rx="0.6" fill="#8a929b" />
          <rect x="16.7" y="18.5" width="3.8" height="4" rx="0.6" fill="#8a929b" />
          <rect x="7.5" y="26" width="15" height="2.4" fill="#6f4a2e" />
          <rect x="13.5" y="25.8" width="3" height="2.8" rx="0.4" fill="#d8dee6" />
          <rect x="5.5" y="25.5" width="2.5" height="3.2" rx="0.5" fill="#634026" />
          <rect x="22" y="25.5" width="2.5" height="3.2" rx="0.5" fill="#634026" />
        </>
      ) : null}
      <rect
        x={q.hulkScale ? 2.5 : 4}
        y="15"
        width={q.hulkScale ? 4.5 : 4}
        height="12"
        rx="2"
        fill={q.utilityUniform ? '#8f97a0' : c(q.t)}
      />
      <rect
        x={q.hulkScale ? 23 : 22}
        y="15"
        width={q.hulkScale ? 4.5 : 4}
        height="12"
        rx="2"
        fill={q.utilityUniform ? '#8f97a0' : c(q.t)}
      />
      {q.utilityUniform ? (
        <>
          <rect x="4" y="20" width="4" height="5" rx="1" fill={c(q.t)} />
          <rect x="22" y="20" width="4" height="5" rx="1" fill={c(q.t)} />
        </>
      ) : null}

      {/* Nano-Spy Sculpted Armor Seams */}
      {q.nanoSpy ? (
        <>
          <line x1="15" y1="15" x2="15" y2="27" stroke="#5c7599" strokeWidth="1.1" />
          <line x1="9" y1="19" x2="21" y2="19" stroke="#4b607f" strokeWidth="0.9" />
          <line x1="9.5" y1="22.5" x2="20.5" y2="22.5" stroke="#4b607f" strokeWidth="0.8" />
          <line x1="10" y1="25.5" x2="20" y2="25.5" stroke="#4b607f" strokeWidth="0.8" />
        </>
      ) : null}

      {/* Shoulder Armor Pads */}
      {q.shoulderArmor ? (
        <>
          <rect x="3" y="14" width="5.5" height="3.5" rx="1" fill={q.emb ? c(q.emb) : '#cbd5e1'} />
          <rect x="21.5" y="14" width="5.5" height="3.5" rx="1" fill={q.emb ? c(q.emb) : '#cbd5e1'} />
        </>
      ) : null}

      {/* Ghillie Foliage & 3D Leaves */}
      {q.ghillie || q.ghillieCloak || q.ghillieLeaves ? (
        <>
          <circle cx="6" cy="15" r="3" fill="#3d4f28" />
          <circle cx="24" cy="15" r="3" fill="#556838" />
          <circle cx="10" cy="19" r="2.3" fill="#5d7236" />
          <circle cx="20" cy="20" r="2.3" fill="#455825" />
          <circle cx="14" cy="24" r="2.2" fill="#738a45" />
          {q.ghillieLeaves ? (
            <>
              <circle cx="10.5" cy="34" r="2.2" fill="#5d7236" />
              <circle cx="19.5" cy="35" r="2.2" fill="#738a45" />
              <rect x="8" y="26" width="14" height="2.4" fill="#4b5636" />
            </>
          ) : null}
        </>
      ) : null}

      {/* Spider-Man Blue Torso Panels & Web Lines */}
      {q.webPattern ? (
        <>
          <rect x="8.5" y="18" width="2.5" height="10" fill="#1d4ed8" />
          <rect x="19" y="18" width="2.5" height="10" fill="#1d4ed8" />
          <line x1="11" y1="16" x2="19" y2="16" stroke="#090d16" strokeWidth="0.6" opacity="0.6" />
          <line x1="11" y1="24" x2="19" y2="24" stroke="#090d16" strokeWidth="0.6" opacity="0.6" />
        </>
      ) : null}

      {/* Legs & Boots */}
      <rect x="9" y="28" width="5" height="14" fill={c(q.p)} />
      <rect x="16" y="28" width="5" height="14" fill={c(q.p)} />
      <rect x="8" y="42" width="7" height="3" fill={q.boot ? c(q.boot) : '#222'} />
      <rect x="15" y="42" width="7" height="3" fill={q.boot ? c(q.boot) : '#222'} />

      {/* Hero Handheld & Wrist Gear */}
      {q.hammer ? (
        <g className="hero-avatar-bolt">
          <rect x="1.5" y="25" width="3" height="4" rx="0.5" fill="#94a3b8" />
          <rect x="2.6" y="23" width="1" height="3" fill="#78350f" />
        </g>
      ) : null}
      {q.claws ? (
        <g className="hero-avatar-bolt">
          <line x1="3.5" y1="26" x2="3.5" y2="29" stroke="#e2e8f0" strokeWidth="0.9" />
          <line x1="5" y1="26" x2="5" y2="29" stroke="#e2e8f0" strokeWidth="0.9" />
          <line x1="25" y1="26" x2="25" y2="29" stroke="#e2e8f0" strokeWidth="0.9" />
          <line x1="26.5" y1="26" x2="26.5" y2="29" stroke="#e2e8f0" strokeWidth="0.9" />
        </g>
      ) : null}
      {q.widowBite ? (
        <g className="hero-avatar-bolt">
          <rect x="4" y="24" width="4" height="1.5" fill="#22d3ee" />
          <rect x="22" y="24" width="4" height="1.5" fill="#22d3ee" />
        </g>
      ) : null}

      {/* Long Hair Back Layer */}
      {q.long ? <rect x="8.5" y="8" width="13" height="10" rx="2" fill={c(q.h)} opacity="0.85" /> : null}

      {/* Head & Helmet/Mask */}
      <circle cx="15" cy="8" r="6" fill={q.faceplate || q.webPattern || q.claws || q.nanoSpy ? c(q.h) : c(q.s)} />
      {q.faceplate ? (
        <>
          <rect x="11" y="4.5" width="8" height="7" rx="2" fill="#f59e0b" />
          <rect x="11.5" y="6.8" width="2.6" height="1.2" rx="0.5" fill="#38bdf8" className="hero-avatar-bolt" />
          <rect x="15.9" y="6.8" width="2.6" height="1.2" rx="0.5" fill="#38bdf8" className="hero-avatar-bolt" />
        </>
      ) : q.nanoSpy ? (
        <>
          <path d="M8.5 7.5a6.5 6.5 0 0 1 13 0z" fill="#1b202b" />
          <rect x="10.2" y="6.8" width="9.6" height="2.4" rx="1" fill="#0b0e14" />
          <circle cx="12.2" cy="8" r="0.85" fill="#fbbf24" />
          <circle cx="13.8" cy="8" r="0.65" fill="#f59e0b" />
          <circle cx="16.2" cy="8" r="0.65" fill="#f59e0b" />
          <circle cx="17.8" cy="8" r="0.85" fill="#fbbf24" />
        </>
      ) : (
        <path d="M8.5 7.5a6.5 6.5 0 0 1 13 0z" fill={c(q.helm || q.h)} />
      )}

      {/* Gold Crown for Comandante Peach */}
      {q.goldCrown ? (
        <>
          <polygon points="11.5,3.5 12.6,0.8 15,2.5 17.4,0.8 18.5,3.5" fill="#fbbf24" stroke="#b45309" strokeWidth="0.4" />
          <circle cx="15" cy="2.6" r="0.7" fill="#38bdf8" />
        </>
      ) : null}

      {/* Panther Ears */}
      {q.ears ? (
        <>
          <polygon points="9.5,4 11.5,1 12.8,4" fill={c(q.h)} />
          <polygon points="17.2,4 18.5,1 20.5,4" fill={c(q.h)} />
        </>
      ) : null}

      {/* Scarlet Witch Tiara */}
      {q.tiara ? (
        <polygon points="10.5,5.5 12.5,2 15,4.2 17.5,2 19.5,5.5" fill="#dc2626" stroke="#fca5a5" strokeWidth="0.5" />
      ) : null}

      {/* Hawkeye Eyepiece */}
      {q.eyepiece ? <rect x="15.5" y="6.2" width="4.2" height="2" rx="0.6" fill="#a855f7" /> : null}

      {/* Angular Eyes */}
      {q.webPattern ? (
        <>
          <polygon points="10.5,6.8 14,7.8 11.2,9.2" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.6" className="hero-avatar-bolt" />
          <polygon points="19.5,6.8 16,7.8 18.8,9.2" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.6" className="hero-avatar-bolt" />
        </>
      ) : null}

      {/* Cyber Necklace & Eyes */}
      {q.claws ? (
        <>
          <path d="M10.5 14.5 Q15 17 19.5 14.5" fill="none" stroke="#c084fc" strokeWidth="1.2" className="hero-avatar-bolt" />
          <rect x="11.5" y="6.8" width="2.3" height="1" fill="#e2e8f0" />
          <rect x="16.2" y="6.8" width="2.3" height="1" fill="#e2e8f0" />
        </>
      ) : null}

      {q.nvg ? (
        <>
          <circle cx="13" cy="5.5" r="1.4" fill={c(q.nvg)} />
          <circle cx="17" cy="5.5" r="1.4" fill={c(q.nvg)} />
        </>
      ) : null}
      {q.headset ? <rect x="7.5" y="6.5" width="2" height="4" rx="1" fill={c(q.headset)} /> : null}
      {q.flightMask ? <rect x="11" y="9" width="8" height="4.5" rx="1.5" fill="#111827" /> : null}
      {q.ghillieCloak || q.ghillieLeaves ? (
        <>
          <rect x="10.2" y="8.8" width="9.6" height="4.2" rx="1.2" fill={c(q.mask || 0x2f3324)} />
          <rect x="10.8" y="6.4" width="3.7" height="2" rx="0.5" fill="#0d1117" stroke="#374151" strokeWidth="0.4" />
          <rect x="15.5" y="6.4" width="3.7" height="2" rx="0.5" fill="#0d1117" stroke="#374151" strokeWidth="0.4" />
        </>
      ) : q.mask && !q.webPattern && !q.claws ? (
        <rect x="10" y="7" width="10" height="3" fill={c(q.mask)} />
      ) : null}
      {q.armor && !q.arcReactor ? <rect x="9" y="16" width="12" height="10" fill="#2b2b2b" opacity="0.55" /> : null}

      {/* Core Reactor / Emblem */}
      {q.arcReactor ? (
        <circle cx="15" cy="19.5" r="2.1" fill="#38bdf8" stroke="#f8fafc" strokeWidth="0.7" className="hero-avatar-bolt" />
      ) : q.eyeAmulet ? (
        <circle cx="15" cy="18.5" r="2" fill="#22c55e" stroke="#fbbf24" strokeWidth="0.8" className="hero-avatar-bolt" />
      ) : q.emb && !q.shieldBack ? (
        <rect x="13" y="18" width="4" height="4" rx="0.8" fill={c(q.emb)} />
      ) : q.shieldBack ? (
        <polygon points="15,17 16.5,20.5 13.5,20.5" fill="#f8fafc" />
      ) : null}
    </svg>
  );
};
