import React from 'react';
import { HudIconPack } from '../game/types';

export type HudActionIconKind =
  | 'fire'
  | 'jump'
  | 'crouch'
  | 'medkit'
  | 'grenade'
  | 'smoke'
  | 'icewall'
  | 'ads'
  | 'reload'
  | 'switch'
  | 'interact'
  | 'drone'
  | 'ping'
  | 'mic'
  | 'mic_off';

interface HudActionIconProps {
  kind: HudActionIconKind;
  pack?: HudIconPack;
  className?: string;
}

export const HudActionIcon: React.FC<HudActionIconProps> = ({
  kind,
  pack = 'vanguard',
  className = 'w-5 h-5',
}) => {
  const isStark = pack === 'stark_hud';
  const isMinimal = pack === 'minimal_pro';
  const strokeW = isMinimal ? 1.85 : 2.1;

  const techFrame = isStark ? (
    <polygon
      points="12,1.5 21,6.5 21,17.5 12,22.5 3,17.5 3,6.5"
      fill="none"
      stroke="currentColor"
      strokeOpacity="0.3"
      strokeWidth="1.1"
    />
  ) : null;

  switch (kind) {
    case 'fire':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* Stylized Muzzle Blast + Bullet Tracer Emblem */}
          <path
            d="M4 14.5h6.5l1.5 3.5h3.2l-1-3.8 4.8-1.4c1.1-.35 1.8-.9 1.8-1.8 0-.9-.7-1.45-1.8-1.8L14.2 8l1-3.5H12l-1.5 3.5H4a1.5 1.5 0 0 0-1.5 1.5v3.5A1.5 1.5 0 0 0 4 14.5Z"
            fill={isMinimal ? 'none' : 'currentColor'}
            fillOpacity={isMinimal ? 0 : 0.24}
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinejoin="round"
          />
          <circle cx="17.5" cy="11" r="1.4" fill="currentColor" />
          <path
            d="M21.5 11h1.5M19.5 6.8l1.6-1.4M19.5 15.2l1.6 1.4"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
        </svg>
      );

    case 'jump':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* Vaulting / Paratrooper Silhouette + Upward Boost Arc */}
          <circle cx="12.5" cy="4.8" r="2.1" fill="currentColor" />
          <path
            d="M7.5 10.5l4-2.3 4.5 2.1M11.5 8.4l-.8 4.8-3.6 3.5M12.2 12.6l3.4 2.1 1.4 4.1"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {!isMinimal && (
            <path
              d="M5 19.5c2.2-1.2 4.5-1.6 7-1.5"
              stroke="currentColor"
              strokeOpacity="0.6"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeDasharray="2 2"
            />
          )}
        </svg>
      );

    case 'crouch':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* Kneeling / Crouched Tactical Operative Silhouette */}
          <circle cx="13.5" cy="6.5" r="2" fill="currentColor" />
          <path
            d="M9.5 11.2l3.8-1.4 3.5 1.4M12.8 10l-1.8 4.4 4.2 1.2v3.6M11 14.4l-4.2 1.4-1.2 3.4"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M5 20h14"
            stroke="currentColor"
            strokeOpacity="0.55"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'medkit':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* Tactical First-Aid Satchel with Bold Red/Emerald Cross */}
          <path
            d="M9 6V4.6A1.6 1.6 0 0 1 10.6 3h2.8A1.6 1.6 0 0 1 15 4.6V6"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
          <rect
            x="3.8"
            y="6"
            width="16.4"
            height="14"
            rx="3.2"
            fill={isMinimal ? 'none' : 'currentColor'}
            fillOpacity={isMinimal ? 0 : 0.18}
            stroke="currentColor"
            strokeWidth={strokeW}
          />
          <path
            d="M12 9.5v7M8.5 13h7"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'grenade':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* M67 Frag Grenade with Spoon Lever, Pull Pin & Knurled Body */}
          <path
            d="M10.5 4.5h3.2M14 4.5l3.2 2.4c.5.4.8 1 .8 1.7v2.4"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
          <circle cx="8" cy="5.8" r="1.7" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M12 7.2c-3.2 0-5.4 2.4-5.4 6 0 3.7 2.2 6.8 5.4 6.8s5.4-3.1 5.4-6.8c0-3.6-2.2-6-5.4-6Z"
            fill={isMinimal ? 'none' : 'currentColor'}
            fillOpacity={isMinimal ? 0 : 0.22}
            stroke="currentColor"
            strokeWidth={strokeW}
          />
          {!isMinimal && (
            <path
              d="M7.5 12.2h9M7.8 15.6h8.4M12 7.6v12"
              stroke="currentColor"
              strokeOpacity="0.65"
              strokeWidth="1.4"
            />
          )}
        </svg>
      );

    case 'smoke':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* M18 Smoke Canister with Rising Tactical Plume */}
          <rect
            x="6.5"
            y="10.5"
            width="8"
            height="10"
            rx="1.8"
            fill={isMinimal ? 'none' : 'currentColor'}
            fillOpacity={isMinimal ? 0 : 0.22}
            stroke="currentColor"
            strokeWidth={strokeW}
          />
          <path
            d="M9 10.5V8.3h3v2.2M6.8 15.2h7.4"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path
            d="M13 6.5c.8-1.8 3.2-2.3 4.8-1.2 1.2.8 1.5 2.4.7 3.6 1.5.5 2.2 2 1.6 3.5-.5 1.3-2 2-3.4 1.7"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
        </svg>
      );

    case 'icewall':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* Crystalline Cryo Barrier Wall Shield */}
          <path
            d="M3.5 19.5V10l4.2-4.8 4.3 3.2 4.3-3.6 4.2 5v9.7H3.5Z"
            fill={isMinimal ? 'none' : 'currentColor'}
            fillOpacity={isMinimal ? 0 : 0.2}
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinejoin="round"
          />
          <path
            d="M7.7 5.2v14.3M12 8.4v11.1M16.3 4.8v14.7M3.5 14.5h17"
            stroke="currentColor"
            strokeOpacity="0.65"
            strokeWidth="1.4"
          />
        </svg>
      );

    case 'ads':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* Holographic Precision Scope Reticle */}
          <circle
            cx="12"
            cy="12"
            r="7.2"
            fill={isMinimal ? 'none' : 'currentColor'}
            fillOpacity={isMinimal ? 0 : 0.14}
            stroke="currentColor"
            strokeWidth={strokeW}
          />
          <path
            d="M12 2.5v4.2M12 17.3v4.2M2.5 12h4.2M17.3 12h4.2"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="1.7" fill="currentColor" />
        </svg>
      );

    case 'reload':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* Magazine Cycle Arrow + Cartridge Silhouette */}
          <path
            d="M4.5 11.5A7.5 7.5 0 0 1 18.2 7.3M19.5 12.5A7.5 7.5 0 0 1 5.8 16.7"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
          <path
            d="M16.2 4.3l2.6 3.1-3.8.7M7.8 19.7l-2.6-3.1 3.8-.7"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10.7 15.5v-4.2l1.3-2.1 1.3 2.1v4.2h-2.6Z"
            fill="currentColor"
          />
        </svg>
      );

    case 'switch':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* Dual Weapon Swap Arrows */}
          <path
            d="M4.5 8.5h13.8l-2.9-3M19.5 15.5H5.7l2.9 3"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {!isMinimal && (
            <>
              <rect x="4.5" y="10.8" width="6.5" height="2.4" rx="0.8" fill="currentColor" fillOpacity="0.45" />
              <rect x="13" y="10.8" width="6.5" height="2.4" rx="0.8" fill="currentColor" />
            </>
          )}
        </svg>
      );

    case 'interact':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* Loot / Action Hand Grab Icon */}
          <path
            d="M12 4.5v8.5M9.5 7.5v5.5M14.5 7v6M17 9.5v5a5 5 0 0 1-5 5h-.5a5 5 0 0 1-4.8-3.6L5.5 12a1.4 1.4 0 0 1 2.4-1.2l1.6 1.8"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'drone':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          {/* Quadcopter Recon Drone */}
          <circle cx="6.2" cy="6.8" r="2.6" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="17.8" cy="6.8" r="2.6" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="6.2" cy="17.2" r="2.6" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="17.8" cy="17.2" r="2.6" stroke="currentColor" strokeWidth="1.7" />
          <path
            d="M8.2 8.7l7.6 6.6M15.8 8.7l-7.6 6.6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <rect x="9.6" y="10.1" width="4.8" height="3.8" rx="1.2" fill="currentColor" />
        </svg>
      );

    case 'ping':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          <path
            d="M12 20.5s5.8-5.4 5.8-10.4a5.8 5.8 0 1 0-11.6 0c0 5 5.8 10.4 5.8 10.4Z"
            fill={isMinimal ? 'none' : 'currentColor'}
            fillOpacity={isMinimal ? 0 : 0.22}
            stroke="currentColor"
            strokeWidth={strokeW}
          />
          <path d="M12 8.2v3.6M10.2 10h3.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'mic':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          <rect
            x="9"
            y="4"
            width="6"
            height="10.5"
            rx="3"
            fill={isMinimal ? 'none' : 'currentColor'}
            fillOpacity={isMinimal ? 0 : 0.24}
            stroke="currentColor"
            strokeWidth={strokeW}
          />
          <path
            d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.8 21h6.4"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
        </svg>
      );

    case 'mic_off':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {techFrame}
          <path
            d="M9 8.5V7a3 3 0 0 1 6 0v4.5M14.6 13.8A3 3 0 0 1 9 11.5M5.5 11.5a6.5 6.5 0 0 0 11 4.6M12 18v3M4.5 4.5l15 15"
            stroke="currentColor"
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
        </svg>
      );
  }
};
