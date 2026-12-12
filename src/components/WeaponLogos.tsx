import React from 'react';

export interface WeaponBrandMeta {
  manufacturer: string;
  code: string;
  origin: string;
  caliber: string;
  accent: string;
  emblem: 'colt' | 'izhmash' | 'hk' | 'fn' | 'ai' | 'barrett' | 'imi' | 'kriss' | 'franchi' | 'remington' | 'giat' | 'evo';
}

const WEAPON_BRAND_MAP: Record<string, WeaponBrandMeta> = {
  hk416: { manufacturer: 'HECKLER & KOCH', code: 'HK416A5', origin: 'GER', caliber: '5.56 NATO', accent: '#38bdf8', emblem: 'hk' },
  mcx: { manufacturer: 'SIG SAUER', code: 'MCX SPEAR', origin: 'USA', caliber: '5.56 NATO', accent: '#22d3ee', emblem: 'colt' },
  parafal: { manufacturer: 'IMBEL / FN', code: 'PARAFAL', origin: 'BRA', caliber: '7.62 NATO', accent: '#f59e0b', emblem: 'fn' },
  mp7: { manufacturer: 'HECKLER & KOCH', code: 'MP7A1', origin: 'GER', caliber: '4.6×30mm', accent: '#4ade80', emblem: 'hk' },
  glock: { manufacturer: 'GLOCK GES.', code: 'G18C', origin: 'AUT', caliber: '9×19mm', accent: '#60a5fa', emblem: 'hk' },
  benelli: { manufacturer: 'BENELLI ARMI', code: 'M4 M1014', origin: 'ITA', caliber: '12 GAUGE', accent: '#ef4444', emblem: 'franchi' },
  cheytac: { manufacturer: 'CHEYTAC USA', code: 'M200', origin: 'USA', caliber: '.408 / .338', accent: '#facc15', emblem: 'ai' },
  asval: { manufacturer: 'TSNIITOCHMASH', code: 'AS VAL', origin: 'RUS', caliber: '9×39 SUB', accent: '#10b981', emblem: 'izhmash' },
  m249: { manufacturer: 'FN HERSTAL', code: 'M249 SAW', origin: 'BEL', caliber: '5.56 NATO', accent: '#f97316', emblem: 'fn' },
  p90: { manufacturer: 'FN HERSTAL', code: 'FN P90', origin: 'BEL', caliber: '5.7×28mm', accent: '#06b6d4', emblem: 'fn' },
  aa12: { manufacturer: 'MPS AUTO', code: 'AA-12', origin: 'USA', caliber: '12 GAUGE', accent: '#f43f5e', emblem: 'remington' },
  barrett: { manufacturer: 'BARRETT FIREARMS', code: 'MRAD', origin: 'USA', caliber: '.338 LAPUA', accent: '#eab308', emblem: 'barrett' },
  mk23: { manufacturer: 'HECKLER & KOCH', code: 'MK23 SOCOM', origin: 'GER', caliber: '.45 / .50', accent: '#94a3b8', emblem: 'hk' },
  scorpion: { manufacturer: 'CZ UB', code: 'EVO 3', origin: 'CZE', caliber: '9×19mm', accent: '#38bdf8', emblem: 'kriss' },
  ksg: { manufacturer: 'KEL-TEC', code: 'KSG-12', origin: 'USA', caliber: '12 GAUGE', accent: '#d97706', emblem: 'remington' },
  svd: { manufacturer: 'IZHMASH', code: 'SVD DMR', origin: 'RUS', caliber: '7.62×54R', accent: '#b45309', emblem: 'izhmash' },
  mk14: { manufacturer: 'SAGE / US NAVY', code: 'Mk14 EBR', origin: 'USA', caliber: '7.62 NATO', accent: '#64748b', emblem: 'colt' },
  pkm: { manufacturer: 'DEGTYARYOV', code: 'PKM LMG', origin: 'RUS', caliber: '7.62×54R', accent: '#c084fc', emblem: 'izhmash' },
};

export function getWeaponBrandMeta(weaponIdOrName: string): WeaponBrandMeta {
  const key = weaponIdOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const [k, meta] of Object.entries(WEAPON_BRAND_MAP)) {
    if (key.includes(k)) return meta;
  }
  if (key.includes('sniper') || key.includes('mrad') || key.includes('m200')) return WEAPON_BRAND_MAP.cheytac;
  if (key.includes('shot') || key.includes('12') || key.includes('doze')) return WEAPON_BRAND_MAP.benelli;
  if (key.includes('socom') || key.includes('pist')) return WEAPON_BRAND_MAP.mk23;
  if (key.includes('smg') || key.includes('evo')) return WEAPON_BRAND_MAP.mp7;
  return {
    manufacturer: 'SPECOPS ARMORY',
    code: weaponIdOrName.toUpperCase().slice(0, 8),
    origin: 'PRO',
    caliber: 'NATO TACTICAL',
    accent: '#fbbf24',
    emblem: 'evo',
  };
}

interface WeaponBrandLogoProps {
  weaponId: string;
  size?: 'sm' | 'md';
  showDetails?: boolean;
}

export const WeaponBrandLogo: React.FC<WeaponBrandLogoProps> = ({
  weaponId,
  size = 'sm',
  showDetails = true,
}) => {
  const meta = getWeaponBrandMeta(weaponId);
  const iconSize = size === 'sm' ? 22 : 28;

  return (
    <div className="inline-flex items-center gap-1.5 min-w-0">
      <div
        className="shrink-0 flex items-center justify-center rounded border bg-slate-950/90"
        style={{
          width: iconSize,
          height: iconSize,
          borderColor: `${meta.accent}66`,
          boxShadow: `inset 0 0 8px ${meta.accent}22`,
        }}
        title={`${meta.manufacturer} • ${meta.caliber}`}
      >
        <svg
          width={iconSize - 6}
          height={iconSize - 6}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {meta.emblem === 'colt' && (
            <>
              <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" stroke={meta.accent} strokeWidth="1.8" />
              <path d="M8 15L12 6L16 15M9.5 12.5H14.5" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
            </>
          )}
          {meta.emblem === 'izhmash' && (
            <>
              <polygon points="12,2 22,12 12,22 2,12" stroke={meta.accent} strokeWidth="1.8" />
              <path d="M12 6L15 12L12 18L9 12Z" fill={meta.accent} />
            </>
          )}
          {meta.emblem === 'hk' && (
            <>
              <rect x="2.5" y="4.5" width="19" height="15" rx="2" stroke={meta.accent} strokeWidth="1.8" />
              <path d="M6 8V16M6 12H10.5M10.5 8V16M14 8V16M18 8L14.5 12L18 16" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
          {meta.emblem === 'fn' && (
            <>
              <circle cx="12" cy="12" r="9.5" stroke={meta.accent} strokeWidth="1.8" />
              <path d="M7.5 16V8H12M7.5 12H11M13.5 16V8L17.5 16V8" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
          {meta.emblem === 'ai' && (
            <>
              <circle cx="12" cy="12" r="8.5" stroke={meta.accent} strokeWidth="1.7" />
              <path d="M12 2V7M12 17V22M2 12H7M17 12H22" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
              <circle cx="12" cy="12" r="2" fill={meta.accent} />
            </>
          )}
          {meta.emblem === 'barrett' && (
            <>
              <path d="M3 12L7 5H17L21 12L17 19H7L3 12Z" stroke={meta.accent} strokeWidth="1.8" />
              <path d="M7 12H17M14 9L17 12L14 15" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
          {meta.emblem === 'imi' && (
            <>
              <polygon points="12,3 20,17 4,17" stroke={meta.accent} strokeWidth="1.7" />
              <polygon points="12,21 20,7 4,7" stroke="#fff" strokeWidth="1.3" strokeOpacity="0.85" />
            </>
          )}
          {meta.emblem === 'kriss' && (
            <>
              <path d="M4 5H14L20 12L14 19H4L10 12L4 5Z" stroke={meta.accent} strokeWidth="1.8" strokeLinejoin="round" />
              <circle cx="13" cy="12" r="2" fill="#fff" />
            </>
          )}
          {meta.emblem === 'franchi' && (
            <>
              <rect x="3" y="3" width="18" height="18" rx="4" stroke={meta.accent} strokeWidth="1.8" />
              <path d="M8 16L16 8M9 8H16V15" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
          {meta.emblem === 'remington' && (
            <>
              <ellipse cx="12" cy="12" rx="9.5" ry="6.5" stroke={meta.accent} strokeWidth="1.8" />
              <path d="M8.5 15V9H13C14.5 9 14.5 12 13 12H8.5M12.5 12L15 15" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
          {meta.emblem === 'giat' && (
            <>
              <path d="M12 2L20 6V13C20 17.5 16.5 20.5 12 22C7.5 20.5 4 17.5 4 13V6L12 2Z" stroke={meta.accent} strokeWidth="1.8" />
              <path d="M8 12H16M12 8V16" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
            </>
          )}
          {meta.emblem === 'evo' && (
            <>
              <polygon points="12,2 15,9 22,12 15,15 12,22 9,15 2,12 9,9" stroke={meta.accent} strokeWidth="1.7" fill={`${meta.accent}33`} />
            </>
          )}
        </svg>
      </div>
      {showDetails && (
        <div className="min-w-0 leading-none">
          <div className="text-[9px] font-black tracking-wider text-slate-200 uppercase truncate">
            {meta.manufacturer}
          </div>
          <div className="text-[8px] font-bold tracking-widest uppercase truncate mt-0.5" style={{ color: meta.accent }}>
            {meta.caliber} • {meta.origin}
          </div>
        </div>
      )}
    </div>
  );
};

export const GameOfficialLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="inline-flex items-center gap-2 select-none">
    <div className="relative w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 via-orange-500 to-red-600 p-[1.5px] shadow-[0_4px_16px_rgba(245,158,11,0.35)]">
      <div className="w-full h-full rounded-[7px] bg-slate-950 flex items-center justify-center">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path d="M12 2L20 6V12.5C20 17.2 16.6 20.7 12 22C7.4 20.7 4 17.2 4 12.5V6L12 2Z" stroke="#fbbf24" strokeWidth="2" />
          <path d="M8.5 15L12 7L15.5 15M9.8 12.8H14.2" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
    {!compact && (
      <div className="leading-none">
        <div className="text-[12px] font-black tracking-[0.14em] text-white uppercase">
          MINI HERO <span className="text-amber-400">PRO</span>
        </div>
        <div className="text-[8px] font-bold tracking-[0.2em] text-sky-400 uppercase mt-0.5">
          UNITY 6 HDRP • GLB EDITION
        </div>
      </div>
    )}
  </div>
);
