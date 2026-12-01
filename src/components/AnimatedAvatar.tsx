import React from 'react';
import { getProfileAvatar, ProfileAvatarOption } from '../game/heroPortraits';

interface AnimatedAvatarProps {
  avatarId?: number;
  avatar?: ProfileAvatarOption;
  className?: string;
  imgClassName?: string;
  roundedClass?: string;
  showRarityTag?: boolean;
}

/**
 * Renders any of the 30 Animated Profile Avatars with a spinning conic energy border,
 * living zoom-breathe portrait, diagonal glossy reflection sweep, and color-matched aura.
 */
export const AnimatedAvatar: React.FC<AnimatedAvatarProps> = ({
  avatarId = 0,
  avatar,
  className = 'w-12 h-12',
  imgClassName = '',
  roundedClass = 'rounded-lg',
  showRarityTag = false,
}) => {
  const item = avatar || getProfileAvatar(avatarId);

  return (
    <div
      className={`avatar-anim-shell p-[2px] shrink-0 ${roundedClass} ${className}`}
      style={{
        boxShadow: `0 0 14px ${item.accent}55`,
      }}
    >
      <div className={`avatar-anim-border avatar-fx-${item.fx}`} />
      <div className={`relative w-full h-full overflow-hidden bg-slate-950 ${roundedClass}`}>
        <img
          src={item.image}
          alt={item.name}
          className={`w-full h-full object-cover object-top avatar-anim-portrait ${imgClassName}`}
          style={item.filter ? { filter: item.filter } : undefined}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at 50% 10%, transparent 45%, ${item.accent}38 100%)`,
          }}
        />
        <div className="avatar-anim-sheen" />
        {showRarityTag && (
          <span
            className="absolute bottom-0.5 right-0.5 px-1 py-0.2 rounded text-[7px] font-black uppercase tracking-wider bg-slate-950/85 border border-white/20 text-amber-200 leading-tight"
          >
            {item.rarity}
          </span>
        )}
      </div>
    </div>
  );
};
