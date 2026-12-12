import React, { useEffect, useRef } from 'react';
import { getViewportSize, subscribeViewportResize } from '../utils/mobileMedia';
import { CodmLoadingEmblem } from './CodmLoadingEmblem';

export const NEW_LOADING_SCREEN_IMAGE =
  '/assets/aistudio/Carregando_o_Natal_em_Mini_Hero_Pro_bf431050.png';

const LIGHT_BULB_COLORS = ['#ff2e4c', '#ffd13b', '#22e584', '#38bdf8', '#f43f8e', '#fb923c'];

interface SnowFlakeLight {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  alpha: number;
  bokeh: boolean;
}

interface StarGlint {
  xFrac: number;
  yFrac: number;
  phase: number;
  size: number;
  color: string;
}

interface ChristmasSunsetBackdropProps {
  /** Whether to show falling snow + twinkling lights */
  intensity?: 'full' | 'subtle';
  /** Show top twinkling Christmas string lights */
  showStringLights?: boolean;
  /** Kept for API compatibility — lightweight GPU backdrop stays silky 60fps */
  showGiftDrops?: boolean;
  /** Optional dim multiplier for scrim behind foreground modals/cards */
  scrimStrength?: 'light' | 'medium' | 'strong';
  /** Optional callback fired once the hero loading image finishes decoding */
  onImageReady?: () => void;
}

/**
 * Ultra-Light, Silky-Smooth 60fps Unified Mini Hero Pro 2027 Christmas Loading Backdrop.
 * Renders the Festive Christmas 2027 hero artwork as a GPU-composited image (cropped cleanly
 * above the artwork's static bottom footer) with a featherweight 1x-DPR snowfall, star glints,
 * and colorful twinkling holiday string lights overlay. 100% silent.
 */
export const ChristmasSunsetBackdrop: React.FC<ChristmasSunsetBackdropProps> = ({
  intensity = 'full',
  showStringLights = true,
  scrimStrength = 'medium',
  onImageReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onImageReadyRef = useRef(onImageReady);
  onImageReadyRef.current = onImageReady;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isCoarse =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer:coarse)').matches;

    let vw = 1280;
    let vh = 720;
    const flakeCount = reducedMotion ? 12 : intensity === 'subtle' ? 20 : isCoarse ? 28 : 44;
    let flakes: SnowFlakeLight[] = [];

    const glints: StarGlint[] = [
      { xFrac: 0.14, yFrac: 0.12, phase: 0.3, size: 5.5, color: '#fef08a' },
      { xFrac: 0.24, yFrac: 0.22, phase: 1.9, size: 4.5, color: '#e0f2fe' },
      { xFrac: 0.42, yFrac: 0.10, phase: 3.1, size: 6.0, color: '#fde047' },
      { xFrac: 0.64, yFrac: 0.14, phase: 4.4, size: 4.8, color: '#bae6fd' },
      { xFrac: 0.84, yFrac: 0.16, phase: 2.6, size: 5.2, color: '#fef08a' },
      { xFrac: 0.91, yFrac: 0.28, phase: 5.2, size: 4.2, color: '#fecdd3' },
    ];

    const buildFlakes = () => {
      flakes = Array.from({ length: flakeCount }, (_, i) => {
        const bokeh = i % 7 === 0;
        return {
          x: ((i * 97.3) % 100) * 0.01 * vw,
          y: ((i * 61.7) % 100) * 0.01 * vh,
          r: bokeh ? 3.4 + (i % 3) * 1.1 : 1.3 + (i % 4) * 0.65,
          vy: bokeh ? 12 + (i % 3) * 5 : 20 + (i % 5) * 9,
          vx: -9 + (i % 3) * 9,
          phase: i * 1.15,
          alpha: bokeh ? 0.18 + (i % 3) * 0.06 : 0.4 + (i % 4) * 0.14,
          bokeh,
        };
      });
    };

    const resize = () => {
      const size = getViewportSize();
      vw = Math.max(320, size.width);
      vh = Math.max(240, size.height);
      // Keep decorative snow overlay at 1x DPR for zero main-thread fill-rate stalls during 3D scene loads
      canvas.width = vw;
      canvas.height = vh;
      buildFlakes();
    };
    resize();
    const unsubResize = subscribeViewportResize(resize);

    const startPerf = performance.now();
    let prevPerf = startPerf;
    let rafId = 0;
    const minFrameGapMs = isCoarse ? 33 : 20; // Silky zero-jank decorative layer while 3D WebGL boots

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (now - prevPerf < minFrameGapMs) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - prevPerf) / 1000));
      prevPerf = now;
      const elapsed = (now - startPerf) / 1000;

      ctx.clearRect(0, 0, vw, vh);

      // Subtle winter starlight glints in the upper sky
      if (!reducedMotion && intensity === 'full') {
        for (let i = 0; i < glints.length; i++) {
          const g = glints[i];
          const tw = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 2.4 + g.phase), 2);
          const gx = g.xFrac * vw;
          const gy = g.yFrac * vh;
          const s = g.size * (0.7 + 0.45 * tw);
          ctx.strokeStyle = g.color;
          ctx.lineWidth = 1.25;
          ctx.globalAlpha = 0.65 * tw;
          ctx.beginPath();
          ctx.moveTo(gx - s, gy);
          ctx.lineTo(gx + s, gy);
          ctx.moveTo(gx, gy - s);
          ctx.lineTo(gx, gy + s);
          ctx.stroke();
        }
      }

      // Featherweight falling snow particles (crisp crystals + soft bokeh depth flakes)
      ctx.fillStyle = '#f8fafc';
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        if (!reducedMotion) {
          f.y += f.vy * dt;
          f.x += (f.vx + Math.sin(elapsed * 1.15 + f.phase) * 11) * dt;
          if (f.y > vh + 10) {
            f.y = -10;
            f.x = ((i * 53 + elapsed * 37) % vw + vw) % vw;
          }
          if (f.x < -10) f.x = vw + 10;
          else if (f.x > vw + 10) f.x = -10;
        }
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Festive 2027 Top Garland Cable & Colorful Twinkling Pisca-Pisca Bulbs
      if (showStringLights) {
        const count = Math.max(10, Math.min(22, Math.floor(vw / 70)));
        const yBase = 6;
        // Dark pine garland wire drape
        ctx.globalAlpha = 0.78;
        ctx.strokeStyle = 'rgba(12, 32, 24, 0.92)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i <= count; i++) {
          const x = (i / count) * vw;
          const sag = Math.abs(Math.sin((i / count) * Math.PI * 3)) * 9;
          if (i === 0) ctx.moveTo(x, yBase + sag);
          else ctx.lineTo(x, yBase + sag);
        }
        ctx.stroke();

        for (let i = 1; i < count; i++) {
          const x = (i / count) * vw;
          const sag = Math.abs(Math.sin((i / count) * Math.PI * 3)) * 9;
          const y = yBase + sag + 5;
          const color = LIGHT_BULB_COLORS[i % LIGHT_BULB_COLORS.length];
          const wave = reducedMotion
            ? 0.9
            : 0.45 + 0.55 * Math.sin(elapsed * 3.6 + i * 0.95);
          // Outer soft festive halo
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.24 * wave;
          ctx.beginPath();
          ctx.arc(x, y, 10.5, 0, Math.PI * 2);
          ctx.fill();
          // Bulb glass
          ctx.globalAlpha = 0.95 * wave;
          ctx.beginPath();
          ctx.arc(x, y, 3.3, 0, Math.PI * 2);
          ctx.fill();
          // Bright filament center
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.7 * wave;
          ctx.beginPath();
          ctx.arc(x, y - 0.5, 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      unsubResize();
    };
  }, [intensity, showStringLights]);

  const scrimBg =
    scrimStrength === 'light'
      ? 'linear-gradient(180deg, rgba(4,9,22,0.62) 0%, rgba(4,9,22,0.06) 20%, rgba(4,9,22,0.08) 68%, rgba(5,10,22,0.92) 89%, rgba(5,10,22,0.99) 100%)'
      : scrimStrength === 'strong'
        ? 'linear-gradient(180deg, rgba(4,9,22,0.78) 0%, rgba(4,9,22,0.28) 26%, rgba(4,9,22,0.34) 68%, rgba(5,10,22,0.95) 89%, rgba(5,10,22,0.99) 100%)'
        : 'linear-gradient(180deg, rgba(4,9,22,0.70) 0%, rgba(4,9,22,0.12) 22%, rgba(4,9,22,0.18) 68%, rgba(5,10,22,0.94) 89%, rgba(5,10,22,0.99) 100%)';

  return (
    <>
      {/* GPU-composited Christmas 2027 Hero Artwork (cleanly framed across 16:9, 20:9 & rotated phones) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, #061026 0%, #0d1d3c 48%, #050a16 100%)',
        }}
      >
        <img
          src={NEW_LOADING_SCREEN_IMAGE}
          alt="Mini Hero Pro Natal 2027"
          referrerPolicy="no-referrer"
          decoding="async"
          onLoad={() => onImageReadyRef.current?.()}
          onError={() => onImageReadyRef.current?.()}
          className="w-full h-full object-cover object-[50%_20%] will-change-transform select-none"
          style={{
            transform: 'translate3d(0, 0, 0) scale(1.03)',
          }}
        />
      </div>

      {/* Ultra-lightweight 1x-DPR Snow, Star Glints & Twinkling Holiday Lights Overlay */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{ background: scrimBg }}
      />
    </>
  );
};

interface ChristmasProgressBarProps {
  progress: number;
  label?: string;
  sublabel?: string;
  rightText?: string;
  tip?: string;
  indeterminate?: boolean;
}

/**
 * Festive animated Mini Hero Pro 2027 Christmas loading bar with crimson-gold-emerald
 * holiday shimmer, icy top frost highlight, glowing starlight comet orb, and tabular percentage.
 */
export const ChristmasProgressBar: React.FC<ChristmasProgressBarProps> = ({
  progress,
  label = 'CARREGANDO NATAL 2027…',
  sublabel,
  rightText,
  tip,
  indeterminate = false,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div className="w-full space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <CodmLoadingEmblem size="xs" />
          <span className="font-display font-bold uppercase tracking-[0.08em] text-white truncate drop-shadow">
            {label}
          </span>
        </div>
        <span className="font-mono-num tabular-nums font-extrabold text-amber-300 shrink-0 drop-shadow">
          {rightText ?? `${clamped}%`}
        </span>
      </div>

      {/* Authentic Call of Duty Mobile Segmented Tactical Progress Track */}
      <div className="relative h-2 sm:h-2.5 bg-[#060912]/90 border border-amber-400/35 shadow-[0_0_16px_rgba(250,204,21,0.22)] overflow-hidden p-[1.5px]">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-200/45 to-transparent pointer-events-none"
        />

        <div
          className={`codm-progress-fill relative h-full transition-[width] duration-150 ease-out overflow-hidden ${
            indeterminate ? 'w-1/2' : ''
          }`}
          style={indeterminate ? undefined : { width: `${Math.max(4, clamped)}%` }}
        >
          <span
            aria-hidden="true"
            className="codm-progress-sweep absolute inset-y-0 left-0 w-1/3 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute right-0 top-0 bottom-0 w-1.5 bg-white shadow-[0_0_10px_#fef08a,0_0_14px_#facc15]"
          />
        </div>
      </div>

      {(sublabel || tip) && (
        <div className="flex items-center justify-between gap-2 text-[9.5px] sm:text-[10.5px] leading-tight text-slate-200/90">
          {sublabel && <span className="truncate">{sublabel}</span>}
          {!sublabel && tip && (
            <span className="truncate text-amber-100/90 mx-auto text-center">{tip}</span>
          )}
        </div>
      )}
    </div>
  );
};

