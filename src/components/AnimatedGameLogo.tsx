import React from 'react';

interface AnimatedGameLogoProps {
  variant?: 'header' | 'hero';
  subtitle?: string;
  className?: string;
}

/**
 * Custom animated tactical metallic crest & HDR wordmark for MINI HERO PRO.
 * Engineered for 100% compatibility across Android (Chrome, Samsung, MIUI, WebView)
 * and iOS (Safari 14-18, iPhone/iPad, Low Power Mode):
 * - Rotating rings live on dedicated HTML/SVG compositor layers (50% 50% origin) instead of
 *   animated SVG <g> transforms, which break or drift off-center on iOS Safari WebKit.
 * - Metallic gold text uses explicit -webkit-background-clip: text + inline-block fallback.
 */
export const AnimatedGameLogo: React.FC<AnimatedGameLogoProps> = ({
  variant = 'header',
  subtitle,
  className = '',
}) => {
  const isHero = variant === 'hero';
  const uid = isHero ? 'hero' : 'hdr';
  const emblemSize = isHero
    ? 'w-16 h-16 sm:w-24 sm:h-24 landscape:max-sm:w-14 landscape:max-sm:h-14'
    : 'w-8 h-8 sm:w-9 sm:h-9';

  return (
    <div
      className={`inline-flex ${
        isHero ? 'flex-col items-center gap-2 sm:gap-3' : 'items-center gap-2 sm:gap-2.5'
      } select-none ${className}`}
    >
      {/* Kinetic Tactical Shield & HDR Reticle Crest (Multi-Layer GPU Composited for iOS/Android) */}
      <div className={`relative ${emblemSize} shrink-0 flex items-center justify-center mhp-gpu-layer`}>
        {/* Ambient HDR Radiant Halo */}
        <div
          aria-hidden="true"
          className={`mhp-logo-aura pointer-events-none absolute inset-[-16%] rounded-full ${
            isHero ? 'opacity-85' : 'opacity-65'
          }`}
          style={{
            background:
              'radial-gradient(circle, rgba(251,191,36,0.44) 0%, rgba(56,189,248,0.24) 48%, rgba(8,13,20,0) 74%)',
          }}
        />

        {/* Layer 1: Outer Precision Rotating Reticle Ring (CW) — HTML div wrapper guarantees iOS CoreAnimation spin */}
        <div
          aria-hidden="true"
          className="mhp-logo-ring-cw pointer-events-none absolute inset-0 z-10 w-full h-full"
        >
          <svg
            viewBox="0 0 100 100"
            className="w-full h-full overflow-visible block"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`mhpRingGold_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="50%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#b45309" />
              </linearGradient>
            </defs>
            <circle
              cx="50"
              cy="50"
              r="45"
              fill="none"
              stroke={`url(#mhpRingGold_${uid})`}
              strokeWidth="2"
              strokeDasharray="18 10 6 10"
              strokeLinecap="round"
              opacity="0.92"
            />
            <line x1="50" y1="2" x2="50" y2="9" stroke="#fde047" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="50" y1="91" x2="50" y2="98" stroke="#fde047" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="2" y1="50" x2="9" y2="50" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="91" y1="50" x2="98" y2="50" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </div>

        {/* Layer 2: Counter-Rotating Inner Cyber Arc (CCW) — HTML div wrapper guarantees iOS CoreAnimation spin */}
        <div
          aria-hidden="true"
          className="mhp-logo-ring-ccw pointer-events-none absolute inset-0 z-10 w-full h-full"
        >
          <svg
            viewBox="0 0 100 100"
            className="w-full h-full overflow-visible block"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`mhpArcCyan_${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="50%" stopColor="#e0f2fe" />
                <stop offset="100%" stopColor="#0284c7" />
              </linearGradient>
            </defs>
            <circle
              cx="50"
              cy="50"
              r="38"
              fill="none"
              stroke={`url(#mhpArcCyan_${uid})`}
              strokeWidth="1.6"
              strokeDasharray="24 36"
              strokeLinecap="round"
              opacity="0.86"
            />
          </svg>
        </div>

        {/* Layer 3: Static Beveled Hexagonal Tactical Crest Body */}
        <svg
          viewBox="0 0 100 100"
          className="relative z-20 w-full h-full overflow-visible drop-shadow-[0_4px_14px_rgba(251,191,36,0.35)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`mhpGold_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="45%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id={`mhpSteel_${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="50%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#020617" />
            </linearGradient>
            <linearGradient id={`mhpCyan_${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#e0f2fe" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>

          <polygon
            points="50,12 82,28 79,66 50,88 21,66 18,28"
            fill={`url(#mhpSteel_${uid})`}
            stroke={`url(#mhpGold_${uid})`}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <polygon
            points="50,18 76,32 73,63 50,81 27,63 24,32"
            fill="none"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          {/* Tactical Visor Chevron / Stylized "M" & "H" Wings */}
          <path
            d="M31 61 V36 L42 47 L50 37 L58 47 L69 36 V61 L62 61 V47 L50 58 L38 47 V61 Z"
            fill={`url(#mhpGold_${uid})`}
          />
          {/* HDR Glowing Cyan Tactical Core Visor Bar */}
          <polygon points="39,30 61,30 56,35 44,35" fill={`url(#mhpCyan_${uid})`} />
          <polygon points="46,66 54,66 50,74" fill="#38bdf8" />
        </svg>

        {/* Layer 4: Diagonal Specular Metallic Sheen Sweep */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1 z-30 rounded-full overflow-hidden"
        >
          <div className="mhp-logo-sheen absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent" />
        </div>
      </div>

      {/* Wordmark */}
      {isHero ? (
        <div className="flex flex-col items-center text-center">
          <h1 className="mhp-hdr-wordmark font-display text-3xl sm:text-6xl landscape:max-sm:text-3xl font-black tracking-[0.08em] uppercase leading-[0.95]">
            <span className="text-white">MINI HERO </span>
            <span className="mhp-gold-text">PRO</span>
          </h1>
          {subtitle && (
            <p className="mt-1.5 sm:mt-2 text-[11px] sm:text-sm text-sky-200/95 font-semibold tracking-wide drop-shadow">
              {subtitle}
            </p>
          )}
        </div>
      ) : (
        <div className="min-w-0 flex flex-col text-left leading-none">
          <span className="mhp-hdr-wordmark font-display text-sm sm:text-lg font-bold tracking-[0.07em] text-white whitespace-nowrap">
            MINI HERO <span className="mhp-gold-text">PRO</span>
          </span>
          {subtitle && (
            <span className="text-[10px] font-semibold tracking-wider text-sky-300/90 truncate mt-0.5 max-w-[160px] sm:max-w-[260px]">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
