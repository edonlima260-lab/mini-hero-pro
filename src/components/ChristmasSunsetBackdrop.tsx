import React, { useEffect, useRef } from 'react';
import { Snowflake } from 'lucide-react';
import { getViewportSize, subscribeViewportResize } from '../utils/mobileMedia';

export const NEW_LOADING_SCREEN_IMAGE =
  '/assets/aistudio/Carregando__Batalha_ao_P_r_do_Sol_ecd45453.png';

const LIGHT_BULB_COLORS = ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8', '#f97316'];

interface SnowFlakeLight {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  alpha: number;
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
 * Ultra-Light, Silky-Smooth 60fps Unified Mini Hero Pro Loading Backdrop.
 * Renders the Sunset Battle artwork as a GPU-composited image (zero per-frame canvas
 * drawImage stalls!) with a featherweight 1x-DPR snowflake & string-lights overlay.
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
    const flakeCount = reducedMotion ? 10 : intensity === 'subtle' ? 18 : isCoarse ? 24 : 36;
    let flakes: SnowFlakeLight[] = [];

    const buildFlakes = () => {
      flakes = Array.from({ length: flakeCount }, (_, i) => ({
        x: ((i * 97.3) % 100) * 0.01 * vw,
        y: ((i * 61.7) % 100) * 0.01 * vh,
        r: 1.4 + (i % 4) * 0.7,
        vy: 18 + (i % 5) * 9,
        vx: -8 + (i % 3) * 8,
        phase: i * 1.15,
        alpha: 0.34 + (i % 4) * 0.14,
      }));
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
    const minFrameGapMs = isCoarse ? 30 : 16; // Smooth 33fps mobile / 60fps desktop lightweight overlay

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (now - prevPerf < minFrameGapMs) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - prevPerf) / 1000));
      prevPerf = now;
      const elapsed = (now - startPerf) / 1000;

      ctx.clearRect(0, 0, vw, vh);

      // Featherweight falling snow particles
      ctx.fillStyle = '#f8fafc';
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        if (!reducedMotion) {
          f.y += f.vy * dt;
          f.x += (f.vx + Math.sin(elapsed * 1.2 + f.phase) * 10) * dt;
          if (f.y > vh + 8) {
            f.y = -8;
            f.x = ((i * 53 + elapsed * 37) % vw + vw) % vw;
          }
          if (f.x < -8) f.x = vw + 8;
          else if (f.x > vw + 8) f.x = -8;
        }
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp twinkling top holiday string lights
      if (showStringLights) {
        const count = Math.max(8, Math.min(18, Math.floor(vw / 82)));
        const yBase = 7;
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i <= count; i++) {
          const x = (i / count) * vw;
          const sag = Math.sin((i / count) * Math.PI * 3) * 6;
          if (i === 0) ctx.moveTo(x, yBase + sag);
          else ctx.lineTo(x, yBase + sag);
        }
        ctx.stroke();

        for (let i = 1; i < count; i++) {
          const x = (i / count) * vw;
          const sag = Math.sin((i / count) * Math.PI * 3) * 6;
          const y = yBase + sag + 4.5;
          const color = LIGHT_BULB_COLORS[i % LIGHT_BULB_COLORS.length];
          const glow = reducedMotion ? 0.85 : 0.6 + 0.4 * Math.sin(elapsed * 3.1 + i * 0.9);
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.28 * glow;
          ctx.beginPath();
          ctx.arc(x, y, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.94 * glow;
          ctx.beginPath();
          ctx.arc(x, y, 3.1, 0, Math.PI * 2);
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
      ? 'linear-gradient(180deg, rgba(6,10,20,0.68) 0%, rgba(6,10,20,0.12) 22%, rgba(6,10,20,0.16) 66%, rgba(6,10,20,0.9) 100%)'
      : scrimStrength === 'strong'
        ? 'linear-gradient(180deg, rgba(5,9,18,0.82) 0%, rgba(5,9,18,0.34) 28%, rgba(5,9,18,0.44) 68%, rgba(5,9,18,0.95) 100%)'
        : 'linear-gradient(180deg, rgba(5,9,18,0.76) 0%, rgba(5,9,18,0.18) 24%, rgba(5,9,18,0.28) 68%, rgba(5,9,18,0.94) 100%)';

  return (
    <>
      {/* GPU-composited Sunset Battle Hero Artwork (cropped cleanly above static artwork footer) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, #0a1428 0%, #2b1922 52%, #080d18 100%)',
        }}
      >
        <img
          src={NEW_LOADING_SCREEN_IMAGE}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          onLoad={() => onImageReadyRef.current?.()}
          onError={() => onImageReadyRef.current?.()}
          className="w-full h-[126%] object-cover object-top will-change-transform select-none"
          style={{
            transform: 'translate3d(0, -1.5%, 0) scale(1.03)',
          }}
        />
      </div>

      {/* Ultra-lightweight 1x-DPR Snow & Holiday Lights Overlay */}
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
 * Festive animated Mini Hero Pro Christmas loading bar with crimson-gold-emerald
 * candy shimmer, glowing snowflake tip orb, and crisp tabular percentage readout.
 */
export const ChristmasProgressBar: React.FC<ChristmasProgressBarProps> = ({
  progress,
  label = 'CARREGANDO…',
  sublabel,
  rightText,
  tip,
  indeterminate = false,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div className="w-full space-y-1">
      <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Snowflake className="w-3 h-3 text-sky-300 animate-spin shrink-0 [animation-duration:6s]" />
          <span className="font-display font-bold tracking-wide text-white truncate drop-shadow">
            {label}
          </span>
        </div>
        <span className="font-mono-num font-extrabold text-amber-300 shrink-0 drop-shadow">
          {rightText ?? `${clamped}%`}
        </span>
      </div>

      {/* Ultra-Compact Gold-Framed Progress Track */}
      <div className="relative h-2 sm:h-2.5 rounded-full bg-[#070d1a]/95 border border-amber-400/55 shadow-[0_0_14px_rgba(251,191,36,0.2)] overflow-hidden p-[1.5px]">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-sky-100/70 to-transparent pointer-events-none"
        />

        <div
          className={`mhp-xmas-progress-fill relative h-full rounded-full transition-[width] duration-150 ease-out ${
            indeterminate ? 'w-1/2 animate-pulse' : ''
          }`}
          style={indeterminate ? undefined : { width: `${Math.max(4, clamped)}%` }}
        >
          <span
            aria-hidden="true"
            className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white shadow-[0_0_8px_#fde047,0_0_14px_#ef4444]"
          />
        </div>
      </div>

      {(sublabel || tip) && (
        <div className="flex items-center justify-between gap-2 text-[9px] sm:text-[10px] leading-tight text-slate-300/90">
          {sublabel && <span className="truncate">{sublabel}</span>}
          {!sublabel && tip && <span className="truncate text-amber-100/85 mx-auto text-center">{tip}</span>}
        </div>
      )}
    </div>
  );
};
