import React from 'react';

interface CodmCompassStripProps {
  bearingDeg: number;
  compassDir: string;
  locationName?: string;
}

const COMPASS_LABELS: Record<number, { label: string; major: boolean }> = {
  0: { label: 'N', major: true },
  45: { label: 'NE', major: false },
  90: { label: 'L', major: true },
  135: { label: 'SE', major: false },
  180: { label: 'S', major: true },
  225: { label: 'SO', major: false },
  270: { label: 'O', major: true },
  315: { label: 'NO', major: false },
};

// Pixels per 15-degree tick step on the CODM tactical compass tape
const STEP_DEG = 15;
const PX_PER_DEG = 2.4;

/**
 * Call of Duty: Mobile Top-Center Live Tactical Compass Ruler
 * Renders a smoothly translating 360-degree tape with cardinal markers,
 * yellow center pointer, numeric heading, and subtle current sector name.
 */
export const CodmCompassStrip: React.FC<CodmCompassStripProps> = React.memo(
  ({ bearingDeg, compassDir, locationName }) => {
    const normDeg = ((Math.round(bearingDeg) % 360) + 360) % 360;
    const baseTick = Math.floor(normDeg / STEP_DEG) * STEP_DEG;
    const fineOffset = normDeg - baseTick;

    // Render ticks spanning -90° to +90° around the player's current heading
    const ticks: number[] = [];
    for (let offset = -6; offset <= 6; offset += 1) {
      ticks.push(offset);
    }

    return (
      <div className="flex flex-col items-center pointer-events-none select-none w-[220px] sm:w-[300px] lg:w-[340px]">
        {/* Top Heading Readout + Center Tactical Chevron */}
        <div className="flex items-center gap-1.5 leading-none mb-0.5">
          <span className="font-mono-num text-[10px] font-extrabold text-amber-300 tracking-wider drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] tabular-nums">
            {normDeg}°
          </span>
          <span className="text-[9px] font-display font-bold uppercase tracking-widest text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
            {compassDir}
          </span>
          {locationName && (
            <>
              <span className="text-white/30 text-[9px]">·</span>
              <span className="text-[9.5px] font-semibold text-slate-200/90 truncate max-w-[110px] sm:max-w-[160px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                {locationName}
              </span>
            </>
          )}
        </div>

        {/* Horizontal Translucent Compass Ruler */}
        <div className="relative w-full h-5 overflow-hidden codm-compass-mask bg-gradient-to-b from-black/45 to-black/15 border-b border-white/15">
          {/* Center Yellow Pointer Needle */}
          <div
            className="absolute left-1/2 top-0 -translate-x-1/2 z-10 w-0 h-0 border-l-[4px] border-r-[4px] border-t-[5px] border-l-transparent border-r-transparent border-t-amber-300 drop-shadow-[0_0_4px_rgba(250,204,21,0.9)]"
            aria-hidden="true"
          />

          <div
            className="absolute inset-0"
            style={{
              transform: `translate3d(${(-fineOffset * PX_PER_DEG).toFixed(1)}px, 0, 0)`,
            }}
          >
            {ticks.map((slot) => {
              const deg = (((baseTick + slot * STEP_DEG) % 360) + 360) % 360;
              const info = COMPASS_LABELS[deg];
              const leftPx = slot * STEP_DEG * PX_PER_DEG;
              return (
                <div
                  key={slot}
                  className="absolute top-0 bottom-0 flex flex-col items-center justify-end pb-0.5"
                  style={{
                    left: `calc(50% + ${leftPx}px)`,
                    transform: 'translateX(-50%)',
                  }}
                >
                  <span
                    className={
                      info?.major
                        ? 'font-display text-[10px] font-black text-amber-300 leading-none drop-shadow-[0_1px_2px_#000]'
                        : info
                          ? 'font-display text-[9px] font-bold text-white/90 leading-none drop-shadow-[0_1px_2px_#000]'
                          : 'font-mono-num text-[8px] font-semibold text-slate-300/75 leading-none tabular-nums'
                    }
                  >
                    {info ? info.label : deg}
                  </span>
                  <span
                    className={`mt-0.5 w-px ${
                      info?.major
                        ? 'h-1.5 bg-amber-300'
                        : info
                          ? 'h-1 bg-white/75'
                          : 'h-1 bg-white/35'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  },
);

CodmCompassStrip.displayName = 'CodmCompassStrip';
