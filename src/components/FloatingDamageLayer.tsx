import React, { useEffect, useRef, useState } from 'react';
import { DamageNumberItem } from '../game/types';

interface FloatingDamageLayerProps {
  damageNumbers: DamageNumberItem[];
}

function buildDynamicCritShadow(
  outlineHex: string,
  coreRgba: string,
  outerRgba: string,
  critRimRgba: string,
  proximityPow: number,
  isCrit: boolean,
  isLethal: boolean,
): string {
  const boost = (isCrit ? 1.32 : 1.0) * (isLethal ? 1.18 : 1.0);
  const rInner = Math.round((4 + proximityPow * 8) * boost);
  const rMid = Math.round((10 + proximityPow * 16) * boost);
  const rOuter = Math.round((18 + proximityPow * 24) * boost);
  const o = isCrit ? 1.8 : 1.65;
  return [
    `${-o}px ${-o}px 0 ${outlineHex}`,
    `${o}px ${-o}px 0 ${outlineHex}`,
    `${-o}px ${o}px 0 ${outlineHex}`,
    `${o}px ${o}px 0 ${outlineHex}`,
    `0 2px 4px rgba(0, 0, 0, 0.96)`,
    `0 0 ${rInner}px ${coreRgba}`,
    `0 0 ${rMid}px ${critRimRgba}`,
    `0 0 ${rOuter}px ${outerRgba}`,
  ].join(', ');
}

function CritCrosshairIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 1.5L12.1 6.8L17.8 7.2L13.3 10.9L14.7 16.5L10 13.4L5.3 16.5L6.7 10.9L2.2 7.2L7.9 6.8L10 1.5Z"
        fill="#fde047"
        stroke="#422006"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShieldBreakIcon({ broken, className = 'w-3.5 h-3.5' }: { broken?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 2L16.5 4.8V10.5C16.5 14.3 13.7 17.1 10 18.5C6.3 17.1 3.5 14.3 3.5 10.5V4.8L10 2Z"
        fill={broken ? '#0ea5e9' : '#38bdf8'}
        stroke="#082f49"
        strokeWidth="1.3"
      />
      {broken && (
        <path
          d="M10.8 4.2L8.5 9.2L11.5 10.8L8.8 15.8"
          stroke="#fef08a"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

function LethalSkullGlyph({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 2.5C6.4 2.5 4 5 4 8.2C4 10.4 5.2 12 6.6 12.9V15.5H13.4V12.9C14.8 12 16 10.4 16 8.2C16 5 13.6 2.5 10 2.5Z"
        fill="#fef2f2"
        stroke="#7f1d1d"
        strokeWidth="1.2"
      />
      <circle cx="7.9" cy="8.5" r="1.25" fill="#7f1d1d" />
      <circle cx="12.1" cy="8.5" r="1.25" fill="#7f1d1d" />
      <path d="M8.4 15.5V17.4M10 15.5V17.4M11.6 15.5V17.4" stroke="#fca5a5" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export const FloatingDamageLayer: React.FC<FloatingDamageLayerProps> = ({ damageNumbers }) => {
  const [burstTotal, setBurstTotal] = useState<{ total: number; hits: number; hasCrit: boolean } | null>(null);
  const lastSeenIdRef = useRef<number>(0);
  const burstTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let addedDamage = 0;
    let addedHits = 0;
    let addedCrit = false;

    for (let i = 0; i < damageNumbers.length; i++) {
      const d = damageNumbers[i];
      if (d.id <= lastSeenIdRef.current) continue;
      lastSeenIdRef.current = d.id;
      if (d.isIncoming || d.kind === 'incoming' || d.kind === 'gloo') continue;
      addedDamage += d.amount;
      addedHits += 1;
      if (d.isHeadshot || d.kind === 'crit') addedCrit = true;
    }

    if (addedHits > 0) {
      setBurstTotal((prev) => ({
        total: (prev?.total ?? 0) + addedDamage,
        hits: (prev?.hits ?? 0) + addedHits,
        hasCrit: Boolean(prev?.hasCrit || addedCrit),
      }));
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
      burstTimerRef.current = window.setTimeout(() => {
        burstTimerRef.current = null;
        setBurstTotal(null);
      }, 1150);
    }
  }, [damageNumbers]);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

  if (damageNumbers.length === 0 && (!burstTotal || burstTotal.hits < 2)) {
    return null;
  }

  return (
    <div className="fixed inset-0 pointer-events-none z-20 overflow-hidden select-none" aria-hidden="true">
      {/* Individual Tactical Floating Damage Numbers with Distance-Dynamic Crit Glow */}
      {damageNumbers.map((d) => {
        const resolvedKind =
          d.kind ?? (d.isIncoming ? 'incoming' : d.isHeadshot ? 'crit' : 'normal');
        const isCrit = resolvedKind === 'crit' || (d.isHeadshot && !d.isIncoming);
        const isIncoming = resolvedKind === 'incoming' || d.isIncoming;
        const isArmorBreak = resolvedKind === 'armor_break';
        const isGloo = resolvedKind === 'gloo';

        // Continuous proximity intensity: 1.0 at point-blank (<= 6m) -> 0.0 at long range (>= 68m)
        const dist = d.distanceM ?? 24;
        const proximity = Math.max(0, Math.min(1, 1 - (dist - 6) / 62));
        const proximityPow = Math.pow(proximity, 1.3);
        const isCloseRangeHot = !isIncoming && proximity >= 0.55;

        const animClass = isIncoming
          ? 'animate-dmg-incoming'
          : isCrit || d.isLethal || isCloseRangeHot
            ? 'animate-dmg-crit'
            : 'animate-dmg-float';

        const textColor = isIncoming
          ? '#fda4af'
          : isCrit
            ? proximity > 0.65
              ? '#fef9c3'
              : '#fde047'
            : isArmorBreak || isGloo
              ? proximity > 0.65
                ? '#bae6fd'
                : '#38bdf8'
              : proximity > 0.7
                ? '#ffedd5'
                : '#ff453a';

        // Dynamic 'crit'-style glow that intensifies as target distance decreases
        const coreAlpha = (isCrit ? 0.58 : 0.34) + proximityPow * (isCrit ? 0.4 : 0.56);
        const rimAlpha = (isCrit ? 0.55 : 0.24) + proximityPow * (isCrit ? 0.42 : 0.62);
        const outerAlpha = (isCrit ? 0.38 : 0.18) + proximityPow * (isCrit ? 0.52 : 0.58);

        const outlineHex = isIncoming
          ? '#1f0408'
          : isCrit
            ? '#1c1002'
            : isArmorBreak || isGloo
              ? '#041522'
              : '#1a0406';

        const coreRgba = isIncoming
          ? `rgba(251, 113, 133, ${(0.35 + proximityPow * 0.45).toFixed(2)})`
          : isCrit
            ? `rgba(254, 249, 195, ${Math.min(1, coreAlpha).toFixed(2)})`
            : isArmorBreak || isGloo
              ? `rgba(186, 230, 253, ${Math.min(1, coreAlpha).toFixed(2)})`
              : `rgba(253, 224, 71, ${Math.min(1, coreAlpha).toFixed(2)})`;

        const critRimRgba = isIncoming
          ? `rgba(244, 63, 94, ${(0.32 + proximityPow * 0.45).toFixed(2)})`
          : isCrit
            ? `rgba(250, 204, 21, ${Math.min(1, rimAlpha).toFixed(2)})`
            : isArmorBreak || isGloo
              ? `rgba(56, 189, 248, ${Math.min(1, rimAlpha).toFixed(2)})`
              : `rgba(251, 146, 60, ${Math.min(1, rimAlpha).toFixed(2)})`;

        const outerRgba = isIncoming
          ? `rgba(190, 18, 60, ${(0.25 + proximityPow * 0.4).toFixed(2)})`
          : isCrit
            ? `rgba(245, 158, 11, ${Math.min(1, outerAlpha).toFixed(2)})`
            : isArmorBreak || isGloo
              ? `rgba(14, 165, 233, ${Math.min(1, outerAlpha).toFixed(2)})`
              : `rgba(239, 68, 68, ${Math.min(1, outerAlpha).toFixed(2)})`;

        const textShadow = buildDynamicCritShadow(
          outlineHex,
          coreRgba,
          outerRgba,
          critRimRgba,
          proximityPow,
          isCrit,
          Boolean(d.isLethal),
        );

        // Smooth distance-aware typography scale (close combat pops larger & brighter, long-range stays crisp)
        const distScale = 0.92 + proximityPow * 0.28;
        const sizeClass = isIncoming
          ? 'text-base sm:text-lg'
          : isCrit
            ? d.isLethal
              ? 'text-2xl sm:text-[31px]'
              : 'text-xl sm:text-[27px]'
            : d.isLethal
              ? 'text-xl sm:text-2xl'
              : isGloo
                ? 'text-sm sm:text-base'
                : 'text-lg sm:text-[22px]';

        // Dynamic radial crit flare behind close-range / critical hits for instant readability over bright/dark terrain
        const flareOpacity = isIncoming
          ? proximityPow * 0.28
          : Math.min(0.85, (isCrit ? 0.34 : 0.08) + proximityPow * (isCrit ? 0.52 : 0.48));
        const flareColor = isIncoming
          ? 'rgba(244, 63, 94, 0.55)'
          : isCrit
            ? 'rgba(250, 204, 21, 0.65)'
            : isArmorBreak || isGloo
              ? 'rgba(56, 189, 248, 0.58)'
              : 'rgba(251, 146, 60, 0.58)';

        const dropBlur = Math.round((4 + proximityPow * 12) * (isCrit ? 1.25 : 1));
        const styleVars = {
          left: `${Math.round(d.x)}px`,
          top: `${Math.round(d.y)}px`,
          color: textColor,
          textShadow,
          '--dmg-sx': `${Math.round(d.spreadX ?? 0)}px`,
          '--dmg-peak-y': `${Math.round(d.peakY ?? (isCrit ? -78 : -54))}px`,
          '--dmg-end-y': `${Math.round(d.driftY ?? (isCrit ? -58 : -38))}px`,
          '--dmg-tilt': `${(d.tiltDeg ?? 0).toFixed(1)}deg`,
          '--dmg-scale': ((d.scalePeak ?? (isCrit ? 1.48 : 1.24)) * distScale).toFixed(2),
          '--dmg-glow-drop': `drop-shadow(0 0 ${dropBlur}px ${critRimRgba})`,
          '--dmg-glow-peak': `drop-shadow(0 0 ${Math.round(dropBlur * 1.45)}px ${coreRgba}) drop-shadow(0 0 ${Math.round(dropBlur * 1.9)}px ${critRimRgba})`,
        } as React.CSSProperties;

        return (
          <div
            key={d.id}
            className={`fixed font-display font-black tabular-nums leading-none tracking-tight inline-flex flex-col items-center ${animClass}`}
            style={styleVars}
          >
            {flareOpacity > 0.12 && (
              <span
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full -z-10"
                style={{
                  width: `${Math.round(44 + proximityPow * 34 + (isCrit ? 14 : 0))}px`,
                  height: `${Math.round(26 + proximityPow * 20 + (isCrit ? 8 : 0))}px`,
                  opacity: flareOpacity,
                  background: `radial-gradient(ellipse at center, ${flareColor} 0%, transparent 72%)`,
                }}
              />
            )}
            {isCrit && (
              <span
                className="text-[9px] sm:text-[10px] font-mono-num font-extrabold uppercase tracking-[0.14em] text-amber-100 mb-0.5"
                style={{ textShadow: `0 1px 3px rgba(0,0,0,0.98), 0 0 ${Math.round(6 + proximityPow * 10)}px rgba(250,204,21,0.85)` }}
              >
                {d.isLethal ? 'HS · ABATE' : 'CRÍTICO'}
              </span>
            )}
            {isArmorBreak && !isCrit && (
              <span
                className="text-[8px] sm:text-[9px] font-mono-num font-extrabold uppercase tracking-[0.12em] text-cyan-100 mb-0.5"
                style={{ textShadow: `0 1px 3px rgba(0,0,0,0.98), 0 0 ${Math.round(6 + proximityPow * 8)}px rgba(56,189,248,0.85)` }}
              >
                COLETE QUEBRADO
              </span>
            )}
            <span className={`inline-flex items-center gap-1 ${sizeClass}`}>
              {isCrit && <CritCrosshairIcon className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0" />}
              {(isArmorBreak || isGloo || d.armorAbsorbed) && !isCrit && !isIncoming && (
                <ShieldBreakIcon broken={isArmorBreak} className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isIncoming ? `-${d.amount}` : d.amount}</span>
              {d.isLethal && !isIncoming && <LethalSkullGlyph className="w-4 h-4 shrink-0" />}
            </span>
          </div>
        );
      })}

      {/* Compact Rapid-Fire Burst Accumulator (offset upper-right of crosshair, never blocking aim) */}
      {burstTotal && burstTotal.hits >= 2 && (
        <div
          className="fixed left-[calc(50%+68px)] sm:left-[calc(50%+92px)] top-[calc(50%-46px)] sm:top-[calc(50%-54px)] flex items-baseline gap-1.5 font-mono-num tabular-nums"
          style={{
            textShadow: burstTotal.hasCrit
              ? '0 1px 4px rgba(0,0,0,0.98), 0 0 12px rgba(250,204,21,0.75)'
              : '0 1px 4px rgba(0,0,0,0.98), 0 0 10px rgba(251,113,133,0.65)',
          }}
        >
          <span
            className={`text-sm sm:text-base font-black ${
              burstTotal.hasCrit ? 'text-amber-300' : 'text-rose-400'
            }`}
          >
            +{burstTotal.total}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-200/90">
            {burstTotal.hits}x
          </span>
        </div>
      )}
    </div>
  );
};
