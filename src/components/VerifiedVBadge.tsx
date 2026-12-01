import React from 'react';

interface VerifiedVBadgeProps {
  size?: 'xs' | 'sm' | 'md';
  showLabel?: boolean;
  className?: string;
}

const SIZE_MAP: Record<'xs' | 'sm' | 'md', { box: string; svg: string; text: string }> = {
  xs: { box: 'w-4 h-4 rounded-[4px]', svg: 'w-4 h-4', text: 'text-[9px]' },
  sm: { box: 'w-5 h-5 rounded-[5px]', svg: 'w-5 h-5', text: 'text-[10px]' },
  md: { box: 'w-6 h-6 rounded-[6px]', svg: 'w-6 h-6', text: 'text-[11px]' },
};

/**
 * Free Fire-style Official Verified "V" Shield Badge with animated glossy
 * diagonal reflection sweep visible to every player across Lobby, HUD, and 3D world.
 */
export const VerifiedVBadge: React.FC<VerifiedVBadgeProps> = ({
  size = 'sm',
  showLabel = false,
  className = '',
}) => {
  const cfg = SIZE_MAP[size];

  return (
    <span
      className={`inline-flex items-center gap-1 shrink-0 select-none ${className}`}
      title="Verificado Oficial"
    >
      <span className={`ff-v-badge ${cfg.box}`}>
        <svg viewBox="0 0 28 28" className={`${cfg.svg} block`} aria-hidden="true">
          <defs>
            <linearGradient id="ffVGoldBg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="45%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id="ffVInner" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <polygon
            points="14,1.5 26,6.5 23.2,21.5 14,26.8 4.8,21.5 2,6.5"
            fill="url(#ffVGoldBg)"
            stroke="#fffbeb"
            strokeWidth="1.5"
          />
          <polygon
            points="14,4 23.2,8 21,20 14,24.2 7,20 4.8,8"
            fill="url(#ffVInner)"
            opacity="0.95"
          />
          <path
            d="M8.5 9.2 L12.2 9.2 L14 16.4 L15.8 9.2 L19.5 9.2 L15.6 20.6 L12.4 20.6 Z"
            fill="#1f1200"
            transform="translate(0, 0.8)"
            opacity="0.45"
          />
          <path
            d="M8.5 8.8 L12.2 8.8 L14 16.2 L15.8 8.8 L19.5 8.8 L15.6 20.2 L12.4 20.2 Z"
            fill="#ffffff"
          />
        </svg>
        <span className="ff-v-shine" />
      </span>
      {showLabel && (
        <span
          className={`${cfg.text} font-display font-black uppercase tracking-wider text-amber-200 bg-gradient-to-r from-amber-500/30 to-yellow-500/20 border border-amber-300/60 px-1.5 py-0.5 rounded shadow-[0_0_10px_rgba(251,191,36,0.45)]`}
        >
          VERIFICADO
        </span>
      )}
    </span>
  );
};
