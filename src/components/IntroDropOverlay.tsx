import React, { useEffect } from 'react';
import { ChevronRight, Compass, Plane } from 'lucide-react';
import { MAP_LIST } from '../game/constants';
import { IntroDropHudState } from '../game/engine';
import { MapId } from '../game/types';

interface IntroDropOverlayProps {
  playerName: string;
  hasElitePass?: boolean;
  mapId: MapId;
  dropState: IntroDropHudState;
  onSkip: () => void;
}

export const IntroDropOverlay: React.FC<IntroDropOverlayProps> = ({
  playerName,
  hasElitePass = false,
  mapId,
  dropState,
  onSkip,
}) => {
  const mapName = MAP_LIST.find((m) => m.id === mapId)?.name || 'Bermuda';
  const fadeOutAlpha =
    dropState.progress > 0.84 ? Math.min(1, (dropState.progress - 0.84) / 0.16) : 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        onSkip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSkip]);

  return (
    <div className="fixed inset-0 z-30 pointer-events-none select-none flex flex-col justify-between overflow-hidden">
      {/* Subtle cinema widescreen framing */}
      <div className="h-10 sm:h-12 w-full bg-gradient-to-b from-black/85 to-transparent" />

      {/* Smooth cloud-break atmospheric fade right before revealing the lobby/map staging */}
      {fadeOutAlpha > 0.01 && (
        <div
          className="fixed inset-0 bg-[#080d14] pointer-events-none"
          style={{ opacity: fadeOutAlpha * 0.92 }}
        />
      )}

      {/* Top-Left Flight Telemetry + Top-Right Destination (iOS/Android Safe Area) */}
      <div
        className="fixed left-0 right-0 flex items-start justify-between gap-4 z-10 mhp-safe-x"
        style={{ top: 'max(1rem, env(safe-area-inset-top, 0px))' }}
      >
        <div className="tactical-hud-plate-red rounded-lg px-3.5 py-2.5 shadow-lg space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-300 tracking-wide">
            <Plane className="w-4 h-4 shrink-0 text-red-400" />
            <span>{dropState.stageLabel}</span>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-200">
            <span>ALT {dropState.altitudeM}m</span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span>VEL {dropState.speedKmh} km/h</span>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 tactical-hud-plate rounded-lg px-3.5 py-2 text-xs text-slate-200 shadow-lg">
          <Compass className="w-4 h-4 text-sky-400 shrink-0" />
          <span className={`font-semibold ${hasElitePass ? 'elite-pass-name font-bold' : 'text-white'}`}>
            {playerName}
          </span>
          <span className="text-white/25" aria-hidden="true">·</span>
          <span className="text-emerald-300 font-semibold">{mapName}</span>
        </div>
      </div>

      {/* Bottom Progress Strip + Accessible Skip Button (iOS/Android Safe Area) */}
      <div
        className="fixed left-0 right-0 flex items-end justify-between gap-4 z-10 mhp-safe-x"
        style={{ bottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="w-52 sm:w-72 space-y-1.5 tactical-hud-plate rounded-lg px-3 py-2">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-300">
            <span>Drop Aeronave · Tático</span>
            <span className="text-amber-300 font-bold">{Math.round(dropState.progress * 100)}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
            <div
              className="mhp-bar-shimmer h-full bg-gradient-to-r from-red-500 via-amber-400 to-amber-300 transition-[width] duration-75"
              style={{ width: `${Math.round(dropState.progress * 100)}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="pointer-events-auto min-h-[44px] px-4 py-2 rounded-lg bg-slate-950/90 hover:bg-slate-800 border border-white/20 hover:border-amber-400/60 text-xs sm:text-sm font-bold text-white flex items-center gap-1.5 shadow-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <span>Pular Intro</span>
          <ChevronRight className="w-4 h-4 text-amber-400" />
        </button>
      </div>

      <div className="h-10 sm:h-12 w-full bg-gradient-to-t from-black/85 to-transparent" />
    </div>
  );
};
