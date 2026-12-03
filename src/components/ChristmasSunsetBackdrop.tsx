import React, { useEffect, useRef } from 'react';
import { Snowflake } from 'lucide-react';
import { createChristmas5DState, renderChristmas5DLayer } from '../utils/christmas5dCanvas';
import { getOptimalCanvasDpr, getViewportSize, subscribeViewportResize } from '../utils/mobileMedia';

export const NEW_LOADING_SCREEN_IMAGE =
  '/assets/aistudio/Carregando__Batalha_ao_P_r_do_Sol_ecd45453.png';

const LIGHT_BULB_COLORS = ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8', '#f97316'];

interface GiftParachute {
  x: number;
  y: number;
  vy: number;
  swayPhase: number;
  swayAmp: number;
  scale: number;
  boxColor: string;
  ribbonColor: string;
}

interface ChristmasSunsetBackdropProps {
  /** Whether to show Santa sleigh + falling 5D snow + twinkling lights + gift drops */
  intensity?: 'full' | 'subtle';
  /** Show top twinkling Christmas string lights */
  showStringLights?: boolean;
  /** Show drifting gift parachutes */
  showGiftDrops?: boolean;
  /** Optional dim multiplier (0..1) for scrim behind foreground modals/cards */
  scrimStrength?: 'light' | 'medium' | 'strong';
  /** Optional callback fired once the hero loading image finishes decoding */
  onImageReady?: () => void;
}

/**
 * Unified 60fps Christmas Loading Backdrop built around the official Mini Hero Pro
 * Sunset Battle artwork, cleanly framed above the artwork's static bottom bar so
 * live animated progress indicators render crisply without conflicting percentages.
 */
export const ChristmasSunsetBackdrop: React.FC<ChristmasSunsetBackdropProps> = ({
  intensity = 'full',
  showStringLights = true,
  showGiftDrops = true,
  scrimStrength = 'medium',
  onImageReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onImageReadyRef = useRef(onImageReady);
  onImageReadyRef.current = onImageReady;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let heroImg: HTMLImageElement | null = null;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      heroImg = img;
      onImageReadyRef.current?.();
    };
    img.onerror = () => {
      onImageReadyRef.current?.();
    };
    img.src = NEW_LOADING_SCREEN_IMAGE;

    let vw = 1280;
    let vh = 720;
    let dpr = 1;
    const baseFlakeCount = intensity === 'subtle' ? 48 : 88;
    let christmas5d = createChristmas5DState(vw, vh, baseFlakeCount);

    let pointerX = 0;
    let pointerY = 0;
    let smoothPx = 0;
    let smoothPy = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion || vw <= 0 || vh <= 0) return;
      pointerX = (e.clientX / vw - 0.5) * 2;
      pointerY = (e.clientY / vh - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const gifts: GiftParachute[] = Array.from({ length: intensity === 'subtle' ? 3 : 5 }, (_, i) => ({
      x: 0.12 + i * 0.19 + (i % 2 === 0 ? 0.02 : -0.02),
      y: -0.14 - i * 0.24,
      vy: 0.036 + (i % 3) * 0.008,
      swayPhase: i * 1.45,
      swayAmp: 14 + (i % 2) * 8,
      scale: 0.68 + (i % 3) * 0.14,
      boxColor: i % 2 === 0 ? '#dc2626' : '#16a34a',
      ribbonColor: '#fbbf24',
    }));

    const resize = () => {
      const size = getViewportSize();
      vw = Math.max(320, size.width);
      vh = Math.max(240, size.height);
      dpr = getOptimalCanvasDpr(false);
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;
      const count = vw < 768 ? Math.round(baseFlakeCount * 0.62) : baseFlakeCount;
      christmas5d = createChristmas5DState(vw, vh, count);
    };
    resize();
    const unsubResize = subscribeViewportResize(resize);

    const startPerf = performance.now();
    let prevPerf = startPerf;
    let rafId = 0;

    const drawFramedArtwork = (elapsed: number) => {
      // Fallback rich twilight-sunset sky gradient while image decodes
      const fallbackBg = ctx.createLinearGradient(0, 0, 0, vh);
      fallbackBg.addColorStop(0, '#0a1428');
      fallbackBg.addColorStop(0.5, '#2b1922');
      fallbackBg.addColorStop(1, '#080d18');
      ctx.fillStyle = fallbackBg;
      ctx.fillRect(0, 0, vw, vh);

      if (!heroImg || !heroImg.naturalWidth || !heroImg.naturalHeight) return;

      // Cleanly crop the top 78.5% of the artwork so the entire logo, helicopters,
      // paratroopers, sunset skyline, and soldier remain hero-framed while the static
      // baked-in "75%" bar at the bottom never conflicts with our live animated bar.
      const srcW = heroImg.naturalWidth;
      const srcH = Math.round(heroImg.naturalHeight * 0.785);
      const srcAspect = srcW / srcH;
      const viewAspect = vw / vh;

      const breathe = reducedMotion ? 1.02 : 1.03 + Math.sin(elapsed * 0.36) * 0.022;
      let drawW = vw * breathe;
      let drawH = vh * breathe;
      if (srcAspect > viewAspect) {
        drawH = vh * breathe;
        drawW = drawH * srcAspect;
      } else {
        drawW = vw * breathe;
        drawH = drawW / srcAspect;
      }

      const panX = reducedMotion ? 0 : Math.sin(elapsed * 0.24) * 10 - smoothPx * 12;
      const panY = reducedMotion ? 0 : Math.cos(elapsed * 0.19) * 5 - smoothPy * 7;
      const dx = (vw - drawW) * 0.5 + panX;
      const dy = (vh - drawH) * 0.42 + panY;

      ctx.drawImage(heroImg, 0, 0, srcW, srcH, dx, dy, drawW, drawH);

      // Subtle festive winter twilight tint (cool sky crown + warm holiday gold horizon)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const auroraH = vh * 0.36;
      const aurora = ctx.createLinearGradient(0, 0, vw, auroraH);
      const pulse = 0.52 + Math.sin(elapsed * 1.1) * 0.16;
      aurora.addColorStop(0, `rgba(16, 185, 129, ${0.13 * pulse})`);
      aurora.addColorStop(0.35, `rgba(56, 189, 248, ${0.16 * pulse})`);
      aurora.addColorStop(0.7, `rgba(251, 191, 36, ${0.12 * pulse})`);
      aurora.addColorStop(1, `rgba(239, 68, 68, ${0.1 * pulse})`);
      ctx.fillStyle = aurora;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(vw, 0);
      for (let x = vw; x >= 0; x -= 64) {
        const wave =
          Math.sin(x * 0.0045 + elapsed * 0.85) * 22 +
          Math.cos(x * 0.0085 - elapsed * 0.55) * 12;
        ctx.lineTo(x, auroraH * 0.58 + wave);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawGiftParachutes = (dt: number, t: number) => {
      if (!showGiftDrops) return;
      for (const g of gifts) {
        if (!reducedMotion) {
          g.y += g.vy * dt;
          if (g.y > 1.1) g.y = -0.14;
        }
        const px = g.x * vw + Math.sin(t * 1.15 + g.swayPhase) * g.swayAmp;
        const py = g.y * vh;
        const sc = g.scale * (vw < 640 ? 0.72 : 0.92);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.sin(t * 1.15 + g.swayPhase) * 0.08);
        ctx.scale(sc, sc);
        ctx.globalAlpha = 0.88;

        ctx.beginPath();
        ctx.arc(0, -24, 20, Math.PI, 0, false);
        ctx.closePath();
        ctx.fillStyle = '#dc2626';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, -24, 20, Math.PI * 1.32, Math.PI * 1.68, false);
        ctx.lineTo(0, -24);
        ctx.closePath();
        ctx.fillStyle = '#f8fafc';
        ctx.fill();

        ctx.strokeStyle = 'rgba(241, 245, 249, 0.75)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-17, -23);
        ctx.lineTo(-6, -2);
        ctx.moveTo(17, -23);
        ctx.lineTo(6, -2);
        ctx.moveTo(0, -23);
        ctx.lineTo(0, -2);
        ctx.stroke();

        ctx.fillStyle = g.boxColor;
        ctx.fillRect(-9, -2, 18, 16);
        ctx.fillStyle = g.ribbonColor;
        ctx.fillRect(-2.2, -2, 4.4, 16);
        ctx.fillRect(-9, 4.5, 18, 3.6);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(-9, -2, 18, 16);
        ctx.restore();
      }
    };

    const drawChristmasStringLights = (t: number) => {
      if (!showStringLights) return;
      const count = Math.max(10, Math.min(26, Math.floor(vw / 68)));
      const yBase = 8;
      ctx.save();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= count; i++) {
        const x = (i / count) * vw;
        const sag = Math.sin((i / count) * Math.PI * 3) * 7;
        if (i === 0) ctx.moveTo(x, yBase + sag);
        else ctx.lineTo(x, yBase + sag);
      }
      ctx.stroke();

      for (let i = 1; i < count; i++) {
        const x = (i / count) * vw;
        const sag = Math.sin((i / count) * Math.PI * 3) * 7;
        const y = yBase + sag + 5;
        const color = LIGHT_BULB_COLORS[i % LIGHT_BULB_COLORS.length];
        const glow = reducedMotion ? 0.8 : 0.55 + 0.45 * Math.sin(t * 3.4 + i * 0.9);

        ctx.globalAlpha = 0.3 * glow;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.94 * glow;
        ctx.beginPath();
        ctx.arc(x, y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawFrostedEdges = () => {
      // Subtle icy winter frost shimmer along top corners
      const frostL = ctx.createRadialGradient(0, 0, 8, 0, 0, Math.min(vw, vh) * 0.42);
      frostL.addColorStop(0, 'rgba(224, 242, 254, 0.16)');
      frostL.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.fillStyle = frostL;
      ctx.fillRect(0, 0, vw * 0.5, vh * 0.5);

      const frostR = ctx.createRadialGradient(vw, 0, 8, vw, 0, Math.min(vw, vh) * 0.42);
      frostR.addColorStop(0, 'rgba(224, 242, 254, 0.16)');
      frostR.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.fillStyle = frostR;
      ctx.fillRect(vw * 0.5, 0, vw * 0.5, vh * 0.5);
    };

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevPerf) / 1000));
      prevPerf = now;
      const elapsed = (now - startPerf) / 1000;

      smoothPx += (pointerX - smoothPx) * Math.min(1, dt * 4);
      smoothPy += (pointerY - smoothPy) * Math.min(1, dt * 4);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFramedArtwork(elapsed);
      drawGiftParachutes(dt, elapsed);
      renderChristmas5DLayer(
        ctx,
        christmas5d,
        vw,
        vh,
        reducedMotion ? 0 : dt,
        elapsed,
        smoothPx,
        smoothPy,
      );
      drawFrostedEdges();
      drawChristmasStringLights(elapsed);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      unsubResize();
    };
  }, [intensity, showGiftDrops, showStringLights]);

  const scrimBg =
    scrimStrength === 'light'
      ? 'linear-gradient(180deg, rgba(6,10,20,0.68) 0%, rgba(6,10,20,0.12) 22%, rgba(6,10,20,0.16) 66%, rgba(6,10,20,0.9) 100%)'
      : scrimStrength === 'strong'
        ? 'linear-gradient(180deg, rgba(5,9,18,0.82) 0%, rgba(5,9,18,0.34) 28%, rgba(5,9,18,0.44) 68%, rgba(5,9,18,0.95) 100%)'
        : 'linear-gradient(180deg, rgba(5,9,18,0.76) 0%, rgba(5,9,18,0.18) 24%, rgba(5,9,18,0.28) 68%, rgba(5,9,18,0.94) 100%)';

  return (
    <>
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
    <div className="w-full space-y-2">
      <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
        <div className="flex items-center gap-2 min-w-0">
          <Snowflake className="w-4 h-4 text-sky-300 animate-spin shrink-0 [animation-duration:6s]" />
          <span className="font-display font-bold tracking-wide text-white truncate drop-shadow">
            {label}
          </span>
        </div>
        <span className="font-mono-num font-extrabold text-amber-300 shrink-0 drop-shadow">
          {rightText ?? `${clamped}%`}
        </span>
      </div>

      {/* Tactical Gold-Framed Christmas Progress Track */}
      <div className="relative h-3.5 sm:h-4 rounded-full bg-[#070d1a]/95 border border-amber-400/55 shadow-[0_0_24px_rgba(251,191,36,0.22)] overflow-hidden p-[2px]">
        {/* Subtle frosty snow gleam on top inner edge */}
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
          {/* Glowing leading star/snow spark on active progress tip */}
          <span
            aria-hidden="true"
            className="absolute right-0 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_12px_#fde047,0_0_22px_#ef4444]"
          />
        </div>
      </div>

      {(sublabel || tip) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-200/90">
          {sublabel && <span className="truncate">{sublabel}</span>}
          {tip && <span className="truncate text-amber-100/85 mx-auto text-center">{tip}</span>}
        </div>
      )}
    </div>
  );
};
