import React, { useState } from 'react';
import { BANNERS, BannerWarImageKey, BannerWarTheme } from '../game/constants';
import imgBarrage from '../assets/images/war_banner_barrage_1794925563421.jpg';
import imgTanks from '../assets/images/war_banner_tanks_1794925563963.jpg';
import imgChopper from '../assets/images/war_banner_chopper_1794925565683.jpg';
import imgSniper from '../assets/images/war_banner_sniper_1794925563306.jpg';
import imgSiege from '../assets/images/war_banner_siege_1794925565691.jpg';
import imgRealFire from '../assets/images/banner_real_fire_1795099013681.jpg';
import imgRealLightning from '../assets/images/banner_real_lightning_1795099013672.jpg';
import imgRealDragon from '../assets/images/banner_real_dragon_1795099013370.jpg';
import imgDarkBat from '../assets/images/banner_dark_bat_1795099012012.jpg';

export const WAR_BANNER_IMAGES: Record<BannerWarImageKey, string> = {
  barrage: imgBarrage,
  tanks: imgTanks,
  chopper: imgChopper,
  sniper: imgSniper,
  siege: imgSiege,
  real_fire: imgRealFire,
  real_lightning: imgRealLightning,
  real_dragon: imgRealDragon,
  dark_bat: imgDarkBat,
};

interface BannerPlateProps {
  bannerIndex?: number;
  bg?: string;
  className?: string;
  children?: React.ReactNode;
}

export type WarEffectVariant = 'elite' | 'high_dmg' | 'season_master' | 'challenger' | 'war';

const BARRAGE_LANES: { cls: string; top: string; width: string; h: string; glow: string }[] = [
  { cls: 'war-tracer-1', top: '12%', width: 'w-14', h: 'h-[2px]', glow: '0 0 8px rgba(251,191,36,0.95)' },
  { cls: 'war-tracer-2', top: '26%', width: 'w-20', h: 'h-[2px]', glow: '0 0 8px rgba(239,68,68,0.95)' },
  { cls: 'war-tracer-3', top: '39%', width: 'w-16', h: 'h-[2.5px]', glow: '0 0 10px rgba(253,224,71,0.95)' },
  { cls: 'war-tracer-4', top: '53%', width: 'w-24', h: 'h-[2px]', glow: '0 0 8px rgba(249,115,22,0.9)' },
  { cls: 'war-tracer-5', top: '67%', width: 'w-16', h: 'h-[2px]', glow: '0 0 8px rgba(251,191,36,0.9)' },
  { cls: 'war-tracer-6', top: '81%', width: 'w-20', h: 'h-[2px]', glow: '0 0 8px rgba(239,68,68,0.9)' },
  { cls: 'war-tracer-7', top: '32%', width: 'w-16', h: 'h-[2px]', glow: '0 0 8px rgba(253,224,71,0.9)' },
  { cls: 'war-tracer-8', top: '74%', width: 'w-20', h: 'h-[2px]', glow: '0 0 8px rgba(249,115,22,0.9)' },
];

const WarOverlay: React.FC<{ theme: BannerWarTheme; hasPhoto?: boolean }> = ({ theme, hasPhoto }) => {
  const isStormOrElite = theme === 'storm' || theme === 'elite_war';
  const isChallenger = theme === 'challenger';
  const isSeasonMaster = theme === 'season_master';
  const isHeavyWar =
    theme === 'war_barrage' ||
    theme === 'war_tanks' ||
    theme === 'war_chopper' ||
    theme === 'war_sniper' ||
    theme === 'war_siege';

  const primaryGrad = isChallenger
    ? 'linear-gradient(90deg, transparent, #22d3ee, #fef08a)'
    : theme === 'elite_war'
      ? 'linear-gradient(90deg, transparent, #ef4444, #38bdf8)'
      : theme === 'war_sniper'
        ? 'linear-gradient(90deg, transparent, #ef4444, #ffffff)'
        : theme === 'danger' || isSeasonMaster
          ? 'linear-gradient(90deg, transparent, #ef4444, #fde047)'
          : 'linear-gradient(90deg, transparent, #f97316, #fef9c3)';

  if (
    theme === 'real_fire' ||
    theme === 'real_lightning' ||
    theme === 'real_dragon' ||
    theme === 'dark_bat'
  ) {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              theme === 'real_fire'
                ? 'linear-gradient(96deg, rgba(16,4,0,0.8) 0%, rgba(28,8,0,0.3) 50%, rgba(249,115,22,0.12) 100%)'
                : theme === 'real_lightning'
                  ? 'linear-gradient(96deg, rgba(2,6,23,0.82) 0%, rgba(8,28,58,0.34) 50%, rgba(6,182,212,0.14) 100%)'
                  : theme === 'real_dragon'
                    ? 'linear-gradient(96deg, rgba(16,3,3,0.82) 0%, rgba(36,8,4,0.32) 52%, rgba(234,88,12,0.14) 100%)'
                    : 'linear-gradient(96deg, rgba(2,6,23,0.84) 0%, rgba(15,23,42,0.36) 52%, rgba(234,179,8,0.12) 100%)',
          }}
        />
        {theme === 'real_fire' && (
          <>
            <div
              className="banner-fire-heat absolute -bottom-3 inset-x-0 h-[58%]"
              style={{
                background:
                  'radial-gradient(ellipse at 55% 100%, rgba(254,240,138,0.58) 0%, rgba(249,115,22,0.5) 42%, transparent 78%)',
                mixBlendMode: 'screen',
              }}
            />
            {[14, 28, 44, 62, 76, 88].map((leftPct, idx) => (
              <span
                key={leftPct}
                className="banner-fire-ember absolute bottom-0 rounded-full"
                style={{
                  left: `${leftPct}%`,
                  width: idx % 2 === 0 ? 4 : 3,
                  height: idx % 2 === 0 ? 4 : 3,
                  background: idx % 2 === 0 ? '#fef08a' : '#fb923c',
                  boxShadow: '0 0 8px #f97316, 0 0 14px #ef4444',
                  animationDelay: `${idx * 0.34}s`,
                  animationDuration: `${1.8 + (idx % 3) * 0.45}s`,
                }}
              />
            ))}
          </>
        )}
        {theme === 'real_lightning' && (
          <>
            <svg viewBox="0 0 320 90" preserveAspectRatio="none" className="banner-bolt-arc-a absolute inset-0 w-full h-full">
              <polyline
                points="188,0 170,22 184,30 156,58 172,62 142,90"
                fill="none"
                stroke="#e0f2fe"
                strokeWidth="2.6"
                style={{ filter: 'drop-shadow(0 0 6px #38bdf8) drop-shadow(0 0 12px #0ea5e9)' }}
              />
              <polyline
                points="170,22 204,40 194,54"
                fill="none"
                stroke="#7dd3fc"
                strokeWidth="1.4"
                style={{ filter: 'drop-shadow(0 0 5px #38bdf8)' }}
              />
            </svg>
            <svg viewBox="0 0 320 90" preserveAspectRatio="none" className="banner-bolt-arc-b absolute inset-0 w-full h-full">
              <polyline
                points="265,0 248,26 260,34 232,64 246,70 220,90"
                fill="none"
                stroke="#f0f9ff"
                strokeWidth="2.2"
                style={{ filter: 'drop-shadow(0 0 6px #22d3ee) drop-shadow(0 0 12px #38bdf8)' }}
              />
            </svg>
            <div
              className="banner-bolt-arc-a absolute inset-0"
              style={{
                background: 'radial-gradient(circle at 65% 40%, rgba(125,211,252,0.36) 0%, transparent 60%)',
                mixBlendMode: 'screen',
              }}
            />
          </>
        )}
        {theme === 'real_dragon' && (
          <>
            <div
              className="banner-dragon-flare absolute inset-y-0 left-0 w-[68%]"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(251,146,60,0.48) 45%, rgba(254,240,138,0.65) 72%, transparent 100%)',
                mixBlendMode: 'screen',
              }}
            />
            {[22, 42, 60, 74, 86].map((leftPct, idx) => (
              <span
                key={leftPct}
                className="banner-fire-ember absolute bottom-0 rounded-full"
                style={{
                  left: `${leftPct}%`,
                  width: 3.5,
                  height: 3.5,
                  background: idx % 2 === 0 ? '#fde047' : '#ef4444',
                  boxShadow: '0 0 8px #f97316, 0 0 14px #dc2626',
                  animationDelay: `${idx * 0.42}s`,
                  animationDuration: `${2.0 + (idx % 2) * 0.55}s`,
                }}
              />
            ))}
          </>
        )}
        {theme === 'dark_bat' && (
          <>
            <div
              className="banner-bat-beam absolute -bottom-10 right-[14%] w-28 h-[185%] origin-bottom"
              style={{
                background: 'linear-gradient(0deg, rgba(250,204,21,0.46) 0%, rgba(250,204,21,0.16) 55%, transparent 100%)',
                clipPath: 'polygon(36% 100%, 64% 100%, 100% 0%, 0% 0%)',
                mixBlendMode: 'screen',
              }}
            />
            <div
              className="banner-bolt-arc-b absolute inset-0"
              style={{
                background: 'radial-gradient(circle at 82% 22%, rgba(147,197,253,0.34) 0%, transparent 55%)',
                mixBlendMode: 'screen',
              }}
            />
            {[18, 34, 52, 68, 82, 92].map((leftPct, idx) => (
              <span
                key={leftPct}
                className="banner-bat-rain absolute top-0 w-[1.5px] h-5 rounded-full bg-slate-200/60"
                style={{
                  left: `${leftPct}%`,
                  transform: 'rotate(18deg)',
                  animationDelay: `${idx * 0.19}s`,
                }}
              />
            ))}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
      {/* Contrast scrim when displaying real war photography */}
      {hasPhoto && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(6,9,16,0.82) 0%, rgba(10,14,22,0.42) 55%, rgba(6,9,16,0.68) 100%)',
          }}
        />
      )}

      {/* Subtle tactical scan grid */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, rgba(255,255,255,0.12) 0 1px, transparent 1px 16px)',
        }}
      />

      {/* Sweeping tactical beam */}
      <div
        className="war-sweep absolute inset-y-0 left-0 w-1/3"
        style={{
          background: isStormOrElite
            ? 'linear-gradient(90deg, transparent, rgba(56, 189, 248, 0.38), transparent)'
            : isChallenger
              ? 'linear-gradient(90deg, transparent, rgba(250, 204, 21, 0.42), transparent)'
              : isSeasonMaster
                ? 'linear-gradient(90deg, transparent, rgba(244, 63, 94, 0.38), transparent)'
                : theme === 'armor'
                  ? 'linear-gradient(90deg, transparent, rgba(250, 204, 21, 0.28), transparent)'
                  : 'linear-gradient(90deg, transparent, rgba(249, 115, 22, 0.38), transparent)',
        }}
      />

      {/* Heavy 8-lane ballistic gunfire barrage ("bilhões de tiros") */}
      {isHeavyWar ? (
        <>
          {BARRAGE_LANES.map((lane, i) => (
            <div
              key={i}
              className={`${lane.cls} ${lane.width} ${lane.h} absolute left-0 rounded-full`}
              style={{
                top: lane.top,
                background: i % 2 === 0 ? primaryGrad : 'linear-gradient(90deg, transparent, #ef4444, #ffffff)',
                boxShadow: lane.glow,
              }}
            />
          ))}
          {/* Rapid muzzle flash bursts along combat flanks */}
          <div
            className="war-muzzle-burst absolute left-1 top-[36%] w-8 h-8 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255,251,235,0.9) 0%, rgba(249,115,22,0.55) 45%, transparent 72%)',
            }}
          />
          <div
            className="war-muzzle-burst absolute right-2 top-[58%] w-9 h-9 rounded-full"
            style={{
              animationDelay: '0.28s',
              background:
                'radial-gradient(circle, rgba(254,240,138,0.85) 0%, rgba(239,68,68,0.5) 48%, transparent 74%)',
            }}
          />
        </>
      ) : (
        (theme === 'bombardment' ||
          theme === 'frontline' ||
          theme === 'tracers' ||
          theme === 'danger' ||
          isSeasonMaster ||
          isChallenger ||
          theme === 'elite_war') && (
          <>
            <div
              className="war-tracer-1 absolute top-[20%] left-0 h-[2px] w-16 rounded-full"
              style={{ background: primaryGrad, boxShadow: '0 0 8px rgba(251, 191, 36, 0.85)' }}
            />
            <div
              className="war-tracer-3 absolute top-[46%] left-0 h-[2px] w-20 rounded-full"
              style={{
                background: 'linear-gradient(90deg, transparent, #ef4444, #ffffff)',
                boxShadow: '0 0 8px rgba(239, 68, 68, 0.85)',
              }}
            />
            <div
              className="war-tracer-b absolute top-[72%] left-0 h-[2px] w-20 rounded-full"
              style={{
                background: isChallenger
                  ? 'linear-gradient(90deg, transparent, #facc15, #ffffff)'
                  : 'linear-gradient(90deg, transparent, #f97316, #fef08a)',
                boxShadow: '0 0 8px rgba(249, 115, 22, 0.85)',
              }}
            />
          </>
        )
      )}

      {/* Artillery explosion / storm flash */}
      {(theme === 'bombardment' ||
        theme === 'danger' ||
        theme === 'frontline' ||
        isSeasonMaster ||
        isChallenger ||
        theme === 'elite_war' ||
        isHeavyWar) && (
        <div
          className="war-flash absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full"
          style={{
            background: isChallenger
              ? 'radial-gradient(circle, rgba(253,224,71,0.72) 0%, rgba(34,211,238,0.28) 55%, transparent 72%)'
              : theme === 'danger' || isSeasonMaster
                ? 'radial-gradient(circle, rgba(239,68,68,0.68) 0%, rgba(245,158,11,0.28) 55%, transparent 72%)'
                : theme === 'elite_war'
                  ? 'radial-gradient(circle, rgba(56,189,248,0.65) 0%, rgba(239,68,68,0.28) 55%, transparent 72%)'
                  : 'radial-gradient(circle, rgba(251,191,36,0.65) 0%, rgba(239,68,68,0.28) 55%, transparent 72%)',
          }}
        />
      )}

      {/* Rotating tactical radar / sniper holo reticle (wrapped in div for iOS Safari CoreAnimation) */}
      {(theme === 'armor' || theme === 'danger' || theme === 'war_tanks' || theme === 'war_sniper' || isChallenger || isSeasonMaster) && (
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 opacity-75 pointer-events-none">
          <div className="war-radar-spin w-full h-full">
            <svg viewBox="0 0 40 40" className="w-full h-full block">
              <circle
                cx="20"
                cy="20"
                r="14"
                fill="none"
                stroke={theme === 'war_sniper' ? '#ef4444' : isChallenger ? '#67e8f9' : theme === 'danger' || isSeasonMaster ? '#fca5a5' : '#fde047'}
                strokeWidth="1.3"
                strokeDasharray="6 4"
              />
              <line
                x1="20"
                y1="20"
                x2="33"
                y2="14"
                stroke={theme === 'war_sniper' ? '#ffffff' : isChallenger ? '#fde047' : theme === 'danger' || isSeasonMaster ? '#ef4444' : '#facc15'}
                strokeWidth="1.6"
              />
            </svg>
          </div>
        </div>
      )}

      {/* Lightning arc for Operação Trovão & Elite War */}
      {isStormOrElite && (
        <svg
          viewBox="0 0 120 32"
          className="hero-avatar-bolt absolute inset-0 w-full h-full opacity-75"
          preserveAspectRatio="none"
        >
          <polyline
            points="6,20 26,10 38,18 64,6 82,22 108,9"
            fill="none"
            stroke={theme === 'elite_war' ? '#fde047' : '#7dd3fc'}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
};

export const WarBannerEffect: React.FC<{
  variant: WarEffectVariant;
  className?: string;
}> = ({ variant, className = '' }) => {
  const sweepBg =
    variant === 'elite'
      ? 'linear-gradient(90deg, transparent, rgba(239, 68, 68, 0.28), rgba(56, 189, 248, 0.24), transparent)'
      : variant === 'challenger'
        ? 'linear-gradient(90deg, transparent, rgba(250, 204, 21, 0.34), rgba(34, 211, 238, 0.22), transparent)'
        : variant === 'season_master'
          ? 'linear-gradient(90deg, transparent, rgba(244, 63, 94, 0.32), rgba(251, 191, 36, 0.24), transparent)'
          : 'linear-gradient(90deg, transparent, rgba(249, 115, 22, 0.3), rgba(250, 204, 21, 0.2), transparent)';

  const tracerGradient =
    variant === 'elite'
      ? 'linear-gradient(90deg, transparent, #ef4444, #38bdf8)'
      : variant === 'challenger'
        ? 'linear-gradient(90deg, transparent, #22d3ee, #fde047)'
        : variant === 'season_master'
          ? 'linear-gradient(90deg, transparent, #f43f5e, #fbbf24)'
          : 'linear-gradient(90deg, transparent, #f97316, #fef08a)';

  const flashBg =
    variant === 'elite'
      ? 'radial-gradient(circle, rgba(239,68,68,0.45) 0%, rgba(56,189,248,0.18) 55%, transparent 74%)'
      : variant === 'challenger'
        ? 'radial-gradient(circle, rgba(253,224,71,0.5) 0%, rgba(34,211,238,0.2) 55%, transparent 74%)'
        : variant === 'season_master'
          ? 'radial-gradient(circle, rgba(244,63,94,0.48) 0%, rgba(251,191,36,0.2) 55%, transparent 74%)'
          : 'radial-gradient(circle, rgba(251,191,36,0.42) 0%, rgba(239,68,68,0.18) 55%, transparent 74%)';

  return (
    <div className={`absolute inset-0 pointer-events-none overflow-hidden ${className}`} aria-hidden="true">
      <div className="war-sweep absolute inset-y-0 left-0 w-1/2" style={{ background: sweepBg }} />
      <div
        className="war-tracer-1 absolute top-[18%] left-0 h-[2px] w-16 rounded-full"
        style={{ background: tracerGradient, boxShadow: '0 0 8px rgba(251, 191, 36, 0.8)' }}
      />
      <div
        className="war-tracer-3 absolute top-[45%] left-0 h-[2px] w-14 rounded-full"
        style={{ background: tracerGradient, boxShadow: '0 0 8px rgba(239, 68, 68, 0.75)' }}
      />
      <div
        className="war-tracer-5 absolute top-[74%] left-0 h-[1.5px] w-16 rounded-full"
        style={{ background: tracerGradient, boxShadow: '0 0 6px rgba(239, 68, 68, 0.65)' }}
      />
      <div className="war-flash absolute -right-2 -top-2 w-14 h-14 rounded-full" style={{ background: flashBg }} />
    </div>
  );
};

export const BannerPlate: React.FC<BannerPlateProps> = ({
  bannerIndex = 0,
  bg,
  className = '',
  children,
}) => {
  const banner = BANNERS[bannerIndex] || BANNERS[0];
  const background = bg || banner?.bg || BANNERS[0].bg;
  const imgSrc = banner?.imageKey ? WAR_BANNER_IMAGES[banner.imageKey] : undefined;
  const [imgFailed, setImgFailed] = useState(false);

  const photoMotionClass =
    banner?.warTheme === 'real_fire'
      ? 'banner-fire-bg'
      : banner?.warTheme === 'real_lightning'
        ? 'banner-bolt-bg'
        : banner?.warTheme === 'real_dragon'
          ? 'banner-dragon-bg'
          : '';

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background }}>
      {imgSrc && !imgFailed && (
        <img
          src={imgSrc}
          alt={banner.n}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`absolute inset-0 w-full h-full object-cover opacity-90 pointer-events-none ${photoMotionClass}`}
        />
      )}
      {banner?.warTheme && <WarOverlay theme={banner.warTheme} hasPhoto={Boolean(imgSrc && !imgFailed)} />}
      {children ? <div className="relative z-10 w-full h-full flex items-center">{children}</div> : null}
    </div>
  );
};
