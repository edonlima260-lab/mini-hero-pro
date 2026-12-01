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
  m4: { manufacturer: 'COLT DEFENSE', code: 'M4A1', origin: 'USA', caliber: '5.56 NATO', accent: '#38bdf8', emblem: 'colt' },
  ak: { manufacturer: 'KALASHNIKOV', code: 'AK-47', origin: 'RUS', caliber: '7.62×39', accent: '#f59e0b', emblem: 'izhmash' },
  scar: { manufacturer: 'FN HERSTAL', code: 'SCAR-L', origin: 'BEL', caliber: '5.56 NATO', accent: '#eab308', emblem: 'fn' },
  famas: { manufacturer: 'NEXTER GIAT', code: 'FAMAS', origin: 'FRA', caliber: '5.56 NATO', accent: '#60a5fa', emblem: 'giat' },
  groza: { manufacturer: 'TSKIB SOO', code: 'OTs-14', origin: 'RUS', caliber: '7.62×39', accent: '#f97316', emblem: 'izhmash' },
  xm8: { manufacturer: 'HECKLER & KOCH', code: 'XM8', origin: 'GER', caliber: '5.56 NATO', accent: '#22d3ee', emblem: 'hk' },
  mp5: { manufacturer: 'HECKLER & KOCH', code: 'MP5', origin: 'GER', caliber: '9×19mm', accent: '#38bdf8', emblem: 'hk' },
  mp40: { manufacturer: 'ERMA WERKE', code: 'MP40', origin: 'GER', caliber: '9×19mm', accent: '#94a3b8', emblem: 'hk' },
  ump: { manufacturer: 'HECKLER & KOCH', code: 'UMP45', origin: 'GER', caliber: '.45 ACP', accent: '#38bdf8', emblem: 'hk' },
  vector: { manufacturer: 'KRISS USA', code: 'VECTOR', origin: 'USA', caliber: '.45 ACP', accent: '#a855f7', emblem: 'kriss' },
  p90: { manufacturer: 'FN HERSTAL', code: 'P90', origin: 'BEL', caliber: '5.7×28mm', accent: '#eab308', emblem: 'fn' },
  awm: { manufacturer: 'ACCURACY INT.', code: 'AWM', origin: 'GBR', caliber: '.338 LAPUA', accent: '#4ade80', emblem: 'ai' },
  m82b: { manufacturer: 'BARRETT FIREARMS', code: 'M82B', origin: 'USA', caliber: '.50 BMG', accent: '#ef4444', emblem: 'barrett' },
  kar98: { manufacturer: 'MAUSER WERKE', code: 'KAR98K', origin: 'GER', caliber: '7.92mm', accent: '#d97706', emblem: 'ai' },
  m24: { manufacturer: 'REMINGTON', code: 'M24 SWS', origin: 'USA', caliber: '7.62 NATO', accent: '#34d399', emblem: 'remington' },
  spas: { manufacturer: 'FRANCHI S.P.A.', code: 'SPAS-12', origin: 'ITA', caliber: '12 GAUGE', accent: '#fb923c', emblem: 'franchi' },
  m1887: { manufacturer: 'WINCHESTER', code: 'M1887', origin: 'USA', caliber: '12 GAUGE', accent: '#f59e0b', emblem: 'remington' },
  m1014: { manufacturer: 'BENELLI ARMI', code: 'M1014', origin: 'ITA', caliber: '12 GAUGE', accent: '#f97316', emblem: 'franchi' },
  deagle: { manufacturer: 'IMI / MAGNUM', code: 'D.EAGLE', origin: 'ISR', caliber: '.50 AE', accent: '#fbbf24', emblem: 'imi' },
  usp: { manufacturer: 'HECKLER & KOCH', code: 'USP .45', origin: 'GER', caliber: '.45 ACP', accent: '#94a3b8', emblem: 'hk' },
  g18: { manufacturer: 'GLOCK GES.', code: 'G18C', origin: 'AUT', caliber: '9×19mm', accent: '#60a5fa', emblem: 'hk' },
};

export function getWeaponBrandMeta(weaponIdOrName: string): WeaponBrandMeta {
  const key = weaponIdOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const [k, meta] of Object.entries(WEAPON_BRAND_MAP)) {
    if (key.includes(k)) return meta;
  }
  if (key.includes('sniper') || key.includes('barrett') || key.includes('awp')) return WEAPON_BRAND_MAP.awm;
  if (key.includes('shot') || key.includes('12') || key.includes('doze')) return WEAPON_BRAND_MAP.m1887;
  if (key.includes('desert') || key.includes('eagle') || key.includes('pist')) return WEAPON_BRAND_MAP.deagle;
  if (key.includes('smg') || key.includes('thompson')) return WEAPON_BRAND_MAP.mp5;
  return {
    manufacturer: 'MHP ARMORY',
    code: weaponIdOrName.toUpperCase().slice(0, 7),
    origin: 'PRO',
    caliber: 'EVO TACTICAL',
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
