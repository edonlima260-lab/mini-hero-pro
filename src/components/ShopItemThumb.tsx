import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface ShopItemThumbProps {
  src: string;
  alt: string;
  filter?: string;
  className?: string;
  imgClassName?: string;
  fallbackGradient?: string;
  children?: React.ReactNode;
}

export const ShopItemThumb: React.FC<ShopItemThumbProps> = ({
  src,
  alt,
  filter,
  className = 'w-12 h-12 rounded-lg',
  imgClassName = 'w-full h-full object-cover',
  fallbackGradient = 'from-slate-800 via-slate-900 to-slate-950',
  children,
}) => {
  const [broken, setBroken] = useState(false);

  return (
    <div className={`relative overflow-hidden bg-slate-950 shrink-0 ${className}`}>
      {!broken && src ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          style={filter ? { filter } : undefined}
          onError={() => setBroken(true)}
          className={imgClassName}
        />
      ) : (
        <div className={`w-full h-full bg-gradient-to-br ${fallbackGradient} flex items-center justify-center`}>
          <Sparkles className="w-5 h-5 text-amber-300/70" />
        </div>
      )}
      {children}
    </div>
  );
};
