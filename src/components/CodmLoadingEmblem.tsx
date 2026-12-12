import React from 'react';

export interface CodmLoadingEmblemProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_PX: Record<NonNullable<CodmLoadingEmblemProps['size']>, number> = {
  xs: 18,
  sm: 24,
  md: 36,
  lg: 48,
};

/**
 * Authentic Call of Duty Mobile / Modern Warfare tactical loading emblem:
 * counter-rotating notched outer radar ring, inner tactical arc sweep,
 * corner lock-on brackets, and pulsing golden COD chevron-diamond core.
 * Pure GPU-composited SVG transforms (zero layout thrash, 60/120fps silky).
 */
export const CodmLoadingEmblem: React.FC<CodmLoadingEmblemProps> = ({
  size = 'sm',
  className = '',
}) => {
  const px = SIZE_PX[size];

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: px, height: px }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 64 64"
        width={px}
        height={px}
        fill="none"
        className="overflow-visible drop-shadow-[0_0_8px_rgba(250,204,21,0.55)]"
      >
        {/* Outer rotating notched tactical ring (clockwise) */}
        <g className="codm-spin-cw origin-center">
          <circle
            cx="32"
            cy="32"
            r="27"
            stroke="rgba(250,204,21,0.28)"
            strokeWidth="1.6"
            strokeDasharray="10 6 4 6"
          />
          <path
            d="M32 3 A29 29 0 0 1 56 17"
            stroke="#facc15"
            strokeWidth="2.8"
            strokeLinecap="square"
          />
          <path
            d="M32 61 A29 29 0 0 1 8 47"
            stroke="#fde047"
            strokeWidth="2.8"
            strokeLinecap="square"
          />
          {/* 4 cardinal tactical rangefinder ticks */}
          <line x1="32" y1="0.5" x2="32" y2="6.5" stroke="#fef08a" strokeWidth="2" />
          <line x1="32" y1="57.5" x2="32" y2="63.5" stroke="#fef08a" strokeWidth="2" />
          <line x1="0.5" y1="32" x2="6.5" y2="32" stroke="#facc15" strokeWidth="1.6" />
          <line x1="57.5" y1="32" x2="63.5" y2="32" stroke="#facc15" strokeWidth="1.6" />
        </g>

        {/* Inner counter-rotating segmented target ring */}
        <g className="codm-spin-ccw origin-center">
          <circle
            cx="32"
            cy="32"
            r="19.5"
            stroke="rgba(255,255,255,0.26)"
            strokeWidth="1.4"
            strokeDasharray="6 5"
          />
          <path
            d="M49 22 A19.5 19.5 0 0 1 44 47"
            stroke="#38bdf8"
            strokeWidth="2.2"
            strokeLinecap="square"
          />
          <path
            d="M15 42 A19.5 19.5 0 0 1 20 17"
            stroke="#f59e0b"
            strokeWidth="2.2"
            strokeLinecap="square"
          />
        </g>

        {/* Pulsing Call of Duty tactical chevron + diamond core */}
        <g className="codm-core-pulse origin-center">
          <polygon
            points="32,16 44,32 32,48 20,32"
            fill="rgba(250,204,21,0.16)"
            stroke="#facc15"
            strokeWidth="1.8"
          />
          {/* Double military rank chevron inside diamond */}
          <polyline
            points="26,31 32,24 38,31"
            fill="none"
            stroke="#fef9c3"
            strokeWidth="2.6"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          <polyline
            points="27.5,37.5 32,32.5 36.5,37.5"
            fill="none"
            stroke="#facc15"
            strokeWidth="2.2"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          <circle cx="32" cy="41.5" r="1.7" fill="#ffffff" />
        </g>
      </svg>
    </span>
  );
};

export interface CodmCornerLoadingBadgeProps {
  label?: string;
  progress?: number;
  className?: string;
}

/**
 * Iconic Call of Duty bottom-right/floating tactical corner loading indicator
 * with chamfered tactical brackets, spinning CODM emblem, and live telemetry readout.
 */
export const CodmCornerLoadingBadge: React.FC<CodmCornerLoadingBadgeProps> = ({
  label = 'CARREGANDO',
  progress,
  className = '',
}) => {
  const pct = typeof progress === 'number' ? Math.max(0, Math.min(100, Math.round(progress))) : null;

  return (
    <div
      className={`codm-panel-in pointer-events-none select-none inline-flex items-center gap-2.5 px-3 py-1.5 bg-[#070b14]/88 border border-amber-400/45 shadow-[0_6px_22px_rgba(0,0,0,0.65),0_0_16px_rgba(250,204,21,0.18)] backdrop-blur-md ${className}`}
      style={{
        clipPath: 'polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px)',
      }}
    >
      <CodmLoadingEmblem size="sm" />
      <div className="flex flex-col leading-none">
        <span className="font-display text-[9.5px] sm:text-[10.5px] font-bold uppercase tracking-[0.16em] text-amber-300 drop-shadow">
          {label}
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-[9px] font-mono-num uppercase tracking-[0.12em] text-slate-300/90">
          <span className="inline-block w-1.5 h-1.5 bg-amber-400 codm-core-pulse" />
          <span>{pct !== null ? `SYNC ${pct}%` : 'TACTICAL OS'}</span>
        </span>
      </div>
    </div>
  );
};
