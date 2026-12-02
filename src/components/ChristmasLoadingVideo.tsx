import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FastForward, Volume2, VolumeX } from 'lucide-react';
import natalGuerraLobbyImg from '../assets/images/loadscreen_natal_guerra_lobby_1796175383347.jpg';
import natalPapaiNoelDropImg from '../assets/images/loadscreen_natal_papai_noel_guerra_1796175383519.jpg';
import natalNeveBatalhaImg from '../assets/images/loadscreen_natal_neve_batalha_1796175384654.jpg';
import { createChristmas5DState, renderChristmas5DLayer } from '../utils/christmas5dCanvas';
import {
  getOptimalCanvasDpr,
  getViewportSize,
  subscribeViewportResize,
  unlockMobileAudioContext,
} from '../utils/mobileMedia';

interface ChristmasLoadingVideoProps {
  engineReady: boolean;
  onComplete: () => void;
}

interface GiftParachute {
  x: number;
  y: number;
  vy: number;
  swayPhase: number;
  swayAmp: number;
  scale: number;
  ribbonColor: string;
  boxColor: string;
}

const VIDEO_DURATION_SEC = 7.5;

const CHRISTMAS_SCENES = [
  {
    src: natalGuerraLobbyImg,
    title: 'Especial de Natal · Base Nevada',
    status: 'Carregando cenário nevado e luzes de Natal…',
    zoomFrom: 1.04,
    zoomTo: 1.14,
    panXFrom: -0.02,
    panXTo: 0.02,
  },
  {
    src: natalPapaiNoelDropImg,
    title: 'Especial de Natal · Papai Noel em Ação',
    status: 'Sincronizando trenó do Papai Noel e presentes aéreos…',
    zoomFrom: 1.12,
    zoomTo: 1.03,
    panXFrom: 0.025,
    panXTo: -0.02,
  },
  {
    src: natalNeveBatalhaImg,
    title: 'Especial de Natal · Preparando Lobby',
    status: 'Abrindo tela de entrada do lobby…',
    zoomFrom: 1.05,
    zoomTo: 1.15,
    panXFrom: -0.015,
    panXTo: 0.015,
  },
] as const;

// Festive Christmas celesta melody notes (Hz) triggered sequentially across the 7.5s intro video
const CHRISTMAS_BELL_NOTES: { time: number; freq: number; dur: number }[] = [
  { time: 0.15, freq: 659.25, dur: 0.35 }, // E5
  { time: 0.50, freq: 659.25, dur: 0.35 }, // E5
  { time: 0.85, freq: 659.25, dur: 0.65 }, // E5
  { time: 1.55, freq: 659.25, dur: 0.35 }, // E5
  { time: 1.90, freq: 659.25, dur: 0.35 }, // E5
  { time: 2.25, freq: 659.25, dur: 0.65 }, // E5
  { time: 2.95, freq: 659.25, dur: 0.35 }, // E5
  { time: 3.30, freq: 783.99, dur: 0.35 }, // G5
  { time: 3.65, freq: 523.25, dur: 0.45 }, // C5
  { time: 4.10, freq: 587.33, dur: 0.32 }, // D5
  { time: 4.45, freq: 659.25, dur: 0.90 }, // E5
  { time: 5.45, freq: 698.46, dur: 0.35 }, // F5
  { time: 5.80, freq: 698.46, dur: 0.35 }, // F5
  { time: 6.15, freq: 659.25, dur: 0.35 }, // E5
  { time: 6.50, freq: 587.33, dur: 0.38 }, // D5
  { time: 6.90, freq: 523.25, dur: 0.85 }, // C5
];

const LIGHT_BULB_COLORS = ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8', '#f97316'];

function formatClock(sec: number): string {
  const s = Math.max(0, Math.min(99, Math.floor(sec)));
  return `00:${s < 10 ? `0${s}` : s}`;
}

export const ChristmasLoadingVideo: React.FC<ChristmasLoadingVideoProps> = ({
  engineReady,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const finishedRef = useRef(false);
  const engineReadyRef = useRef(engineReady);
  engineReadyRef.current = engineReady;

  const [elapsedSec, setElapsedSec] = useState(0);
  const [progress, setProgress] = useState(0);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const stopAudio = useCallback(() => {
    const ctx = audioCtxRef.current;
    audioCtxRef.current = null;
    masterGainRef.current = null;
    if (ctx) {
      try {
        void ctx.close();
      } catch {
        // ignore
      }
    }
  }, []);

  const ensureAudio = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtxRef.current) {
        const ctx = new Ctx();
        const master = ctx.createGain();
        master.gain.value = mutedRef.current ? 0 : 0.28;
        master.connect(ctx.destination);
        audioCtxRef.current = ctx;
        masterGainRef.current = master;
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void unlockMobileAudioContext(ctx);
      }
      if (masterGainRef.current) {
        masterGainRef.current.gain.setTargetAtTime(
          mutedRef.current ? 0 : 0.28,
          ctx.currentTime,
          0.05,
        );
      }
      return ctx;
    } catch {
      return null;
    }
  }, []);

  const playChristmasChime = useCallback(
    (freq: number, dur: number) => {
      if (mutedRef.current) return;
      const ctx = audioCtxRef.current;
      const master = masterGainRef.current;
      if (!ctx || !master || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      try {
        // Warm bell fundamental + crystal harmonic overtone
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, now);
        osc2.frequency.setValueAtTime(freq * 2, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + dur + 0.28);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.value = 0.22;

        osc1.connect(gain);
        osc2.connect(overtoneGain);
        overtoneGain.connect(gain);
        gain.connect(master);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + dur + 0.32);
        osc2.stop(now + dur + 0.32);
      } catch {
        // ignore audio scheduling edge cases
      }
    },
    [],
  );

  const finishVideo = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    stopAudio();
    window.setTimeout(() => {
      onComplete();
    }, 360);
  }, [onComplete, stopAudio]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    const ctx = ensureAudio();
    if (ctx && masterGainRef.current) {
      masterGainRef.current.gain.setTargetAtTime(next ? 0 : 0.28, ctx.currentTime, 0.04);
    }
  };

  // Unlock audio on first gesture anywhere during the Christmas video
  useEffect(() => {
    const unlock = () => {
      ensureAudio();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    ensureAudio();
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      stopAudio();
    };
  }, [ensureAudio, stopAudio]);

  // 60fps Christmas Loading Video renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const loadedImages: (HTMLImageElement | null)[] = CHRISTMAS_SCENES.map(() => null);
    CHRISTMAS_SCENES.forEach((scene, idx) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        loadedImages[idx] = img;
      };
      img.src = scene.src;
    });

    let vw = 1280;
    let vh = 720;
    let dpr = 1;
    let christmas5d = createChristmas5DState(vw, vh, 92);

    const gifts: GiftParachute[] = Array.from({ length: 5 }, (_, i) => ({
      x: 0.14 + i * 0.19 + (i % 2 === 0 ? 0.02 : -0.02),
      y: -0.15 - i * 0.22,
      vy: 0.042 + (i % 3) * 0.008,
      swayPhase: i * 1.4,
      swayAmp: 16 + (i % 2) * 8,
      scale: 0.72 + (i % 3) * 0.14,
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
      christmas5d = createChristmas5DState(vw, vh, vw < 768 ? 58 : 92);
    };
    resize();
    const unsubResize = subscribeViewportResize(resize);

    const startPerf = performance.now();
    let prevPerf = startPerf;
    let nextNoteIdx = 0;
    let lastUiSync = 0;
    let rafId = 0;

    const drawCoverScene = (
      img: HTMLImageElement,
      zoom: number,
      panX: number,
      alpha: number,
    ) => {
      if (alpha <= 0.005 || !img.naturalWidth || !img.naturalHeight) return;
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const viewAspect = vw / vh;
      let drawW = vw * zoom;
      let drawH = vh * zoom;
      if (imgAspect > viewAspect) {
        drawH = vh * zoom;
        drawW = drawH * imgAspect;
      } else {
        drawW = vw * zoom;
        drawH = drawW / imgAspect;
      }
      const dx = (vw - drawW) * 0.5 + panX * vw;
      const dy = (vh - drawH) * 0.5;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, dx, dy, drawW, drawH);
      ctx.restore();
    };

    const drawAuroraCurtains = (t: number) => {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const bandH = vh * 0.34;
      const g = ctx.createLinearGradient(0, 0, vw, bandH);
      const pulse = 0.55 + Math.sin(t * 1.15) * 0.18;
      g.addColorStop(0, `rgba(16, 185, 129, ${0.14 * pulse})`);
      g.addColorStop(0.38, `rgba(56, 189, 248, ${0.18 * pulse})`);
      g.addColorStop(0.72, `rgba(251, 191, 36, ${0.11 * pulse})`);
      g.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(vw, 0);
      for (let x = vw; x >= 0; x -= 64) {
        const wave =
          Math.sin(x * 0.0045 + t * 0.9) * 26 +
          Math.cos(x * 0.009 - t * 0.6) * 14;
        ctx.lineTo(x, bandH * 0.62 + wave);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawGiftParachutes = (dt: number, t: number) => {
      for (const g of gifts) {
        g.y += g.vy * dt;
        if (g.y > 1.12) {
          g.y = -0.14;
        }
        const px = g.x * vw + Math.sin(t * 1.2 + g.swayPhase) * g.swayAmp;
        const py = g.y * vh;
        const sc = g.scale * (vw < 640 ? 0.78 : 1);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.sin(t * 1.2 + g.swayPhase) * 0.09);
        ctx.scale(sc, sc);

        // Parachute canopy (festive red & white stripes)
        ctx.beginPath();
        ctx.arc(0, -26, 22, Math.PI, 0, false);
        ctx.closePath();
        ctx.fillStyle = 'rgba(220, 38, 38, 0.88)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -26, 22, Math.PI * 1.32, Math.PI * 1.68, false);
        ctx.lineTo(0, -26);
        ctx.closePath();
        ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
        ctx.fill();

        // Suspension cords
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-19, -25);
        ctx.lineTo(-7, -2);
        ctx.moveTo(19, -25);
        ctx.lineTo(7, -2);
        ctx.moveTo(0, -25);
        ctx.lineTo(0, -2);
        ctx.stroke();

        // Gift crate
        ctx.fillStyle = g.boxColor;
        ctx.fillRect(-10, -2, 20, 18);
        ctx.fillStyle = g.ribbonColor;
        ctx.fillRect(-2.5, -2, 5, 18);
        ctx.fillRect(-10, 5, 20, 4);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(-10, -2, 20, 18);
        ctx.restore();
      }
    };

    const drawChristmasStringLights = (t: number) => {
      const count = Math.max(10, Math.min(24, Math.floor(vw / 72)));
      const yBase = 10;
      ctx.save();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= count; i++) {
        const x = (i / count) * vw;
        const sag = Math.sin((i / count) * Math.PI * 3) * 8;
        if (i === 0) ctx.moveTo(x, yBase + sag);
        else ctx.lineTo(x, yBase + sag);
      }
      ctx.stroke();

      for (let i = 1; i < count; i++) {
        const x = (i / count) * vw;
        const sag = Math.sin((i / count) * Math.PI * 3) * 8;
        const y = yBase + sag + 5;
        const color = LIGHT_BULB_COLORS[i % LIGHT_BULB_COLORS.length];
        const glow = 0.55 + 0.45 * Math.sin(t * 3.4 + i * 0.9);

        ctx.globalAlpha = 0.28 * glow;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.92 * glow;
        ctx.beginPath();
        ctx.arc(x, y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevPerf) / 1000));
      prevPerf = now;
      const elapsed = (now - startPerf) / 1000;

      // Schedule festive celesta notes in sync with video timeline
      while (
        nextNoteIdx < CHRISTMAS_BELL_NOTES.length &&
        elapsed >= CHRISTMAS_BELL_NOTES[nextNoteIdx].time
      ) {
        const n = CHRISTMAS_BELL_NOTES[nextNoteIdx];
        playChristmasChime(n.freq, n.dur);
        nextNoteIdx++;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Deep midnight winter base gradient
      const bg = ctx.createLinearGradient(0, 0, 0, vh);
      bg.addColorStop(0, '#040915');
      bg.addColorStop(0.55, '#09182e');
      bg.addColorStop(1, '#070f1d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, vw, vh);

      // 3-act Christmas scene timeline with smooth crossfades
      const segDur = VIDEO_DURATION_SEC / CHRISTMAS_SCENES.length;
      const clampedT = Math.min(elapsed, VIDEO_DURATION_SEC - 0.001);
      const curIdx = Math.min(CHRISTMAS_SCENES.length - 1, Math.floor(clampedT / segDur));
      const localProgress = Math.min(1, (clampedT - curIdx * segDur) / segDur);
      const scene = CHRISTMAS_SCENES[curIdx];
      const curImg = loadedImages[curIdx];
      if (curImg) {
        const zoom = scene.zoomFrom + (scene.zoomTo - scene.zoomFrom) * localProgress;
        const panX = scene.panXFrom + (scene.panXTo - scene.panXFrom) * localProgress;
        drawCoverScene(curImg, zoom, panX, 1);
      }

      // Crossfade into next Christmas scene near end of segment
      const fadeWindow = 0.28;
      if (localProgress > 1 - fadeWindow && curIdx < CHRISTMAS_SCENES.length - 1) {
        const nextImg = loadedImages[curIdx + 1];
        const nextScene = CHRISTMAS_SCENES[curIdx + 1];
        if (nextImg) {
          const blend = (localProgress - (1 - fadeWindow)) / fadeWindow;
          drawCoverScene(nextImg, nextScene.zoomFrom, nextScene.panXFrom, blend);
        }
      }

      // Atmospheric Christmas Aurora, parachute gift drops, 5D snow + flying Santa sleigh, string lights
      drawAuroraCurtains(elapsed);
      drawGiftParachutes(dt, elapsed);
      renderChristmas5DLayer(ctx, christmas5d, vw, vh, dt, elapsed);
      drawChristmasStringLights(elapsed);

      // Cinema fade-in from black during first 0.45s
      if (elapsed < 0.45) {
        ctx.fillStyle = `rgba(4, 8, 18, ${1 - elapsed / 0.45})`;
        ctx.fillRect(0, 0, vw, vh);
      }

      // Sync React HUD state at ~15Hz to avoid needless React churn
      if (now - lastUiSync >= 66) {
        lastUiSync = now;
        const timePct = Math.min(100, Math.round((elapsed / VIDEO_DURATION_SEC) * 100));
        const effectivePct = engineReadyRef.current ? timePct : Math.min(94, timePct);
        setElapsedSec(Math.min(VIDEO_DURATION_SEC, elapsed));
        setProgress(effectivePct);
        setSceneIdx(curIdx);
      }

      // Auto-complete cleanly once the Christmas loading video ends and engine is ready (or fallback at 9.2s)
      if ((elapsed >= VIDEO_DURATION_SEC && engineReadyRef.current) || elapsed >= 9.2) {
        finishVideo();
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      unsubResize();
    };
  }, [finishVideo, playChristmasChime]);

  const activeScene = CHRISTMAS_SCENES[sceneIdx] ?? CHRISTMAS_SCENES[0];

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#040915] text-white flex flex-col justify-between overflow-hidden select-none transition-opacity duration-350 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* 60fps Fullscreen Christmas Loading Video Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      {/* Measured Cinema Contrast Scrim */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(4,9,21,0.82) 0%, rgba(4,9,21,0.22) 24%, rgba(4,9,21,0.34) 68%, rgba(4,9,21,0.92) 100%)',
        }}
      />

      {/* Top Controls Bar */}
      <header className="relative z-10 flex items-center justify-between gap-4 mhp-safe-top mhp-safe-x pt-6 sm:px-8 sm:pt-7">
        <div className="min-w-0">
          <div className="font-display text-xs sm:text-sm font-bold tracking-[0.14em] text-amber-300 uppercase truncate">
            {activeScene.title}
          </div>
          <div className="text-[11px] text-slate-300/90 truncate">
            Vídeo de Carregamento · Natal em Guerra
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-[#091121]/90 hover:bg-[#101c33] border border-white/15 text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            title={muted ? 'Ativar som do vídeo de Natal' : 'Silenciar vídeo de Natal'}
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-300" />
            )}
            <span className="hidden sm:inline">{muted ? 'Som Off' : 'Som Natal'}</span>
          </button>

          <button
            type="button"
            onClick={finishVideo}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors shadow-[0_0_24px_rgba(251,191,36,0.35)]"
          >
            <span>Pular Vídeo</span>
            <FastForward className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Center Hero Official Logo & Game Name Lockup */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6">
        <div className="flex flex-col items-center max-w-xl w-full">
          {/* Official App Emblem */}
          <div className="relative mb-4 sm:mb-5">
            <div
              aria-hidden="true"
              className="absolute -inset-4 rounded-3xl opacity-75 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, rgba(251,191,36,0.36) 0%, rgba(220,38,38,0.22) 48%, rgba(4,9,21,0) 74%)',
              }}
            />
            {!logoImgFailed ? (
              <img
                src="/pwa-192x192.png"
                alt="Logo oficial Mini Hero Pro"
                referrerPolicy="no-referrer"
                onError={() => setLogoImgFailed(true)}
                className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-2 border-amber-300/80 bg-[#080d14] object-cover shadow-[0_12px_36px_rgba(0,0,0,0.75)]"
              />
            ) : (
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-2 border-amber-300/80 bg-[#080d14] flex items-center justify-center font-display text-2xl font-black text-amber-300">
                MHP
              </div>
            )}
          </div>

          {/* Official Game Name */}
          <h1 className="mhp-hdr-wordmark font-display text-4xl sm:text-6xl font-black tracking-[0.08em] uppercase leading-[0.95] text-balance">
            <span className="text-white">MINI HERO </span>
            <span className="mhp-gold-text">PRO</span>
          </h1>

          <p className="mt-2.5 text-sm sm:text-base font-medium text-sky-100/95 drop-shadow">
            Edição Especial de Natal · Neve em 5D e Papai Noel no Céu
          </p>
        </div>
      </main>

      {/* Bottom Cinema Loading Timeline */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-6 sm:px-10 sm:pb-8">
        <div className="max-w-xl mx-auto space-y-2.5">
          <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
            <span className="font-semibold text-slate-100 truncate drop-shadow">
              {activeScene.status}
            </span>
            <span className="font-mono-num font-bold text-amber-300 shrink-0">
              {progress}% · {formatClock(elapsedSec)} / {formatClock(VIDEO_DURATION_SEC)}
            </span>
          </div>

          <div className="h-2.5 rounded-full bg-[#070e1b]/95 overflow-hidden border border-white/15">
            <div
              className="mhp-bar-shimmer h-full bg-gradient-to-r from-red-500 via-amber-400 to-emerald-400 transition-all duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex items-center justify-center gap-2 text-[11px] sm:text-xs text-slate-300/90">
            {CHRISTMAS_SCENES.map((s, idx) => (
              <span
                key={s.title}
                className={`h-1.5 rounded-full transition-all ${
                  idx === sceneIdx
                    ? 'w-7 bg-amber-400'
                    : idx < sceneIdx
                      ? 'w-3 bg-emerald-400/80'
                      : 'w-2.5 bg-white/25'
                }`}
              />
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
};
