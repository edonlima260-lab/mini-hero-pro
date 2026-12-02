import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Film,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import natalGuerraLobbyImg from '../assets/images/loadscreen_natal_guerra_lobby_1796175383347.jpg';
import natalPapaiNoelDropImg from '../assets/images/loadscreen_natal_papai_noel_guerra_1796175383519.jpg';
import natalNeveBatalhaImg from '../assets/images/loadscreen_natal_neve_batalha_1796175384654.jpg';
import cinematicJetStrikeImg from '../assets/images/cinematic_jet_strike_1794674811008.jpg';
import batjetDropImg from '../assets/images/loadscreen_batjet_drop_1794673573768.jpg';
import mhpBatjetTowersImg from '../assets/images/loadscreen_mhp_batjet_towers_1796010037390.jpg';
import mhpSniperRidgeImg from '../assets/images/loadscreen_mhp_sniper_ridge_1796010038613.jpg';
import mhpTacticalClashImg from '../assets/images/loadscreen_mhp_tactical_clash_1796010038429.jpg';
import mhpHeroHangarImg from '../assets/images/loadscreen_mhp_hero_hangar_1796010057196.jpg';
import { TOTAL_MATCH_PLAYERS, formatKeyLabel } from '../game/constants';
import { AnimatedGameLogo } from './AnimatedGameLogo';
import { createChristmas5DState, renderChristmas5DLayer } from '../utils/christmas5dCanvas';
import {
  getOptimalCanvasDpr,
  getViewportSize,
  subscribeViewportResize,
  unlockMobileAudioContext,
} from '../utils/mobileMedia';

interface LobbyVideoLoadScreenProps {
  mode: 'matchmaking' | 'preview' | 'backdrop';
  playerName: string;
  hasElitePass?: boolean;
  squadCount: number;
  playersReady: number;
  totalPlayers?: number;
  realPlayersCount?: number;
  roomId?: string;
  soundEnabled: boolean;
  iceWallKey: string;
  onLaunchNow?: () => void;
  onCancelMatchmaking?: () => void;
  onClosePreview?: () => void;
  onStartMatchFromPreview?: () => void;
}

interface JetUnit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  angle: number;
  shockwave: number;
  trail: { x: number; y: number; alpha: number }[];
}

interface TracerRound {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  maxLife: number;
  color: string;
}

interface ShellCasing {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  life: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface BloodSplatter {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  age: number;
  maxAge: number;
  lobes: { angle: number; dist: number; r: number }[];
  drips: { ox: number; len: number; speed: number; width: number }[];
}

interface MuzzleFlash {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

const SCENE_SEC = 3.5;
const SCENE_CHAPTERS = [
  { start: 0, end: 3.5, label: 'Natal em Guerra · Base Nevada 5D' },
  { start: 3.5, end: 7.0, label: 'Natal em Guerra · Drop do Papai Noel' },
  { start: 7.0, end: 10.5, label: 'Natal em Guerra · Nevasca & Aurora' },
  { start: 10.5, end: 14.0, label: 'Mini Hero Pro · Bat-Jet sobre Torres' },
  { start: 14.0, end: 17.5, label: 'Mini Hero Pro · Choque Tático na Chuva' },
  { start: 17.5, end: 21.0, label: 'Mini Hero Pro · Sniper nos Morros' },
];
const VIDEO_DURATION_SEC = SCENE_CHAPTERS.length * SCENE_SEC;

export const LobbyVideoLoadScreen: React.FC<LobbyVideoLoadScreenProps> = ({
  mode,
  playerName,
  hasElitePass = false,
  squadCount,
  playersReady,
  totalPlayers = TOTAL_MATCH_PLAYERS,
  realPlayersCount = 1,
  roomId,
  soundEnabled,
  iceWallKey,
  onLaunchNow,
  onCancelMatchmaking,
  onClosePreview,
  onStartMatchFromPreview,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [playing, setPlaying] = useState(true);
  const [sfxMuted, setSfxMuted] = useState(!soundEnabled || mode === 'backdrop');
  const [videoTime, setVideoTime] = useState(0);

  const playingRef = useRef(playing);
  const sfxMutedRef = useRef(sfxMuted);
  const isBackdropRef = useRef(mode === 'backdrop');
  const timeRef = useRef(0);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    sfxMutedRef.current = sfxMuted;
  }, [sfxMuted]);

  useEffect(() => {
    isBackdropRef.current = mode === 'backdrop';
  }, [mode]);

  // Lightweight procedural WebAudio trailer SFX (jet flyby & impact thuds — no gunshots)
  const triggerSfx = useRef((kind: 'jet' | 'impact') => {
    if (isBackdropRef.current || sfxMutedRef.current || typeof window === 'undefined') return;
    try {
      const Ctx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void unlockMobileAudioContext(ctx);
      }
      if (ctx.state !== 'running') return;
      const now = ctx.currentTime;

      if (kind === 'jet') {
        const dur = 0.75;
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) {
          ch[i] = (Math.random() * 2 - 1) * Math.sin((i / ch.length) * Math.PI);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(160, now);
        filter.frequency.exponentialRampToValueAtTime(780, now + 0.32);
        filter.frequency.exponentialRampToValueAtTime(120, now + dur);
        filter.Q.value = 1.4;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(0.16, now + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);
      } else if (kind === 'impact') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(135, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.21);
      }
    } catch {
      // Audio playback skipped cleanly if restricted
    }
  });

  useEffect(() => {
    const unlock = () => {
      if (isBackdropRef.current || sfxMutedRef.current) return;
      try {
        const Ctx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new Ctx();
        }
        void unlockMobileAudioContext(audioCtxRef.current);
      } catch {
        // ignore
      }
    };
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('pointerdown', unlock, { passive: true });
    return () => {
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('pointerdown', unlock);
      try {
        void audioCtxRef.current?.close();
      } catch {
        // ignore
      }
      audioCtxRef.current = null;
    };
  }, []);

  // Main 60fps HTML5 Canvas cinematic video compositing loop (skipped completely in Lobby backdrop for max 3D FPS!)
  useEffect(() => {
    if (mode === 'backdrop') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
    if (!ctx) return;

    // Soften heavy camera shake only if OS sets reduced motion — NEVER freeze the video!
    const reducedShake = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const bgSources = [
      natalGuerraLobbyImg,
      natalPapaiNoelDropImg,
      natalNeveBatalhaImg,
      mhpBatjetTowersImg,
      mhpTacticalClashImg,
      mhpSniperRidgeImg,
    ];
    const bgImages: HTMLImageElement[] = [];
    const loadedFlags = bgSources.map(() => false);
    bgSources.forEach((src, idx) => {
      const img = new window.Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        loadedFlags[idx] = true;
      };
      img.src = src;
      bgImages.push(img);
    });

    const jets: JetUnit[] = [];
    const tracers: TracerRound[] = [];
    const shells: ShellCasing[] = [];
    const sparks: SparkParticle[] = [];
    const bloods: BloodSplatter[] = [];
    const flashes: MuzzleFlash[] = [];
    const christmas5d = createChristmas5DState(getViewportSize().width, getViewportSize().height, 130);

    let shakeAmp = 0;
    let bloodFlashAlpha = 0;
    let jetCooldown = 0.2;
    let shotCooldown = 0.12;
    let bloodCooldown = 0.9;
    let uiSyncAccum = 0;

    const spawnJetSquadron = (w: number, h: number) => {
      const fromLeft = Math.random() < 0.65;
      const count = 2 + Math.floor(Math.random() * 2);
      const baseY = h * (0.16 + Math.random() * 0.34);
      const speed = Math.max(w * 0.65, 620) * (0.85 + Math.random() * 0.35);
      const slope = (Math.random() - 0.5) * 0.26;
      const vx = fromLeft ? speed : -speed;
      const vy = speed * slope;

      for (let i = 0; i < count; i++) {
        jets.push({
          x: fromLeft ? -140 - i * 135 : w + 140 + i * 135,
          y: baseY + (i - (count - 1) / 2) * 58,
          vx,
          vy,
          scale: 0.72 + (i === 0 ? 0.28 : Math.random() * 0.16),
          angle: Math.atan2(vy, vx),
          shockwave: i === 0 ? 1 : 0,
          trail: [],
        });
      }
      shakeAmp = Math.max(shakeAmp, 5.5);
      triggerSfx.current('jet');
    };

    const spawnGunBurst = (w: number, h: number) => {
      const leftSide = Math.random() < 0.5;
      const originX = leftSide ? w * (0.04 + Math.random() * 0.16) : w * (0.8 + Math.random() * 0.16);
      const originY = h * (0.28 + Math.random() * 0.45);
      const targetX = leftSide ? w * (0.7 + Math.random() * 0.35) : w * (0.0 + Math.random() * 0.3);
      const targetY = h * (0.15 + Math.random() * 0.65);

      const dx = targetX - originX;
      const dy = targetY - originY;
      const baseAngle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.14;
      const spd = Math.max(w * 1.6, 1300) + Math.random() * 500;

      tracers.push({
        x: originX,
        y: originY,
        vx: Math.cos(baseAngle) * spd,
        vy: Math.sin(baseAngle) * spd,
        len: 75 + Math.random() * 90,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.22,
        color: Math.random() < 0.25 ? '#f87171' : '#fbbf24',
      });

      flashes.push({
        x: originX,
        y: originY,
        radius: 34 + Math.random() * 34,
        life: 0,
        maxLife: 0.085,
      });

      // Brass shell casing ejection
      shells.push({
        x: originX + (leftSide ? 24 : -24),
        y: originY - 6,
        vx: (leftSide ? -1 : 1) * (90 + Math.random() * 140),
        vy: -170 - Math.random() * 140,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 18,
        life: 0,
      });

      // Sparks at impact point or barrel
      const sparkX = Math.random() < 0.55 ? originX : w * (0.28 + Math.random() * 0.44);
      const sparkY = Math.random() < 0.55 ? originY : h * (0.24 + Math.random() * 0.48);
      for (let s = 0; s < 8; s++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 160 + Math.random() * 440;
        sparks.push({
          x: sparkX,
          y: sparkY,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: 1.5 + Math.random() * 2.5,
          life: 0,
          maxLife: 0.25 + Math.random() * 0.25,
          color: Math.random() < 0.5 ? '#fde047' : '#fb923c',
        });
      }

      shakeAmp = Math.max(shakeAmp, 3.8);
    };

    const spawnBloodHit = (w: number, h: number) => {
      const marginX = w * 0.12;
      const marginY = h * 0.14;
      const x = marginX + Math.random() * (w - marginX * 2);
      const y = marginY + Math.random() * (h - marginY * 2);
      const radius = 26 + Math.random() * 42;

      const lobes: { angle: number; dist: number; r: number }[] = [];
      const lobeCount = 10 + Math.floor(Math.random() * 8);
      for (let i = 0; i < lobeCount; i++) {
        lobes.push({
          angle: (i / lobeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4,
          dist: radius * (0.45 + Math.random() * 1.45),
          r: 3 + Math.random() * (radius * 0.34),
        });
      }

      const drips: { ox: number; len: number; speed: number; width: number }[] = [];
      const dripCount = 3 + Math.floor(Math.random() * 3);
      for (let d = 0; d < dripCount; d++) {
        drips.push({
          ox: (Math.random() - 0.5) * radius * 1.1,
          len: 6 + Math.random() * 18,
          speed: 22 + Math.random() * 34,
          width: 2 + Math.random() * 3.5,
        });
      }

      bloods.push({
        x,
        y,
        radius,
        alpha: 0.92,
        age: 0,
        maxAge: 3.4 + Math.random() * 1.4,
        lobes,
        drips,
      });

      // Radial blood droplets spraying outward
      for (let p = 0; p < 14; p++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 140 + Math.random() * 380;
        sparks.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: 2.2 + Math.random() * 3.4,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.3,
          color: Math.random() < 0.5 ? '#dc2626' : '#991b1b',
        });
      }

      bloodFlashAlpha = Math.min(0.42, bloodFlashAlpha + 0.24);
      shakeAmp = Math.max(shakeAmp, 7.5);
      triggerSfx.current('impact');
    };

    let viewW = getViewportSize().width;
    let viewH = getViewportSize().height;
    let cachedBgGrad: CanvasGradient | null = null;
    let cachedBloodGrad: CanvasGradient | null = null;
    let currentDpr = 1;
    const isCoarseDevice =
      typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer:coarse)').matches);
    const resize = () => {
      const baseDpr = getOptimalCanvasDpr(isBackdropRef.current);
      const dpr = isBackdropRef.current && isCoarseDevice ? Math.min(baseDpr, 0.6) : baseDpr;
      currentDpr = dpr;
      const vp = getViewportSize();
      viewW = vp.width;
      viewH = vp.height;
      canvas.width = Math.max(1, Math.floor(viewW * dpr));
      canvas.height = Math.max(1, Math.floor(viewH * dpr));
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cachedBgGrad = ctx.createRadialGradient(
        viewW * 0.5,
        viewH * 0.45,
        viewW * 0.1,
        viewW * 0.5,
        viewH * 0.5,
        Math.max(viewW, viewH) * 0.75,
      );
      cachedBgGrad.addColorStop(0, 'rgba(8, 12, 20, 0.25)');
      cachedBgGrad.addColorStop(1, 'rgba(4, 6, 11, 0.88)');
      cachedBloodGrad = ctx.createRadialGradient(
        viewW * 0.5,
        viewH * 0.5,
        viewW * 0.25,
        viewW * 0.5,
        viewH * 0.5,
        Math.max(viewW, viewH) * 0.72,
      );
      cachedBloodGrad.addColorStop(0, 'rgba(185, 28, 28, 0)');
      cachedBloodGrad.addColorStop(1, 'rgba(153, 27, 27, 1)');
    };
    resize();
    const unsubResize = subscribeViewportResize(resize);

    // Seed initial action right away so frame 1 is already electric
    spawnJetSquadron(viewW, viewH);
    spawnGunBurst(viewW, viewH);
    spawnBloodHit(viewW, viewH);

    let rafId = 0;
    let lastTs = 0;
    let lastDrawTs = 0;

    const drawStealthJet = (jet: JetUnit) => {
      ctx.save();
      ctx.translate(jet.x, jet.y);
      ctx.rotate(jet.angle);
      ctx.scale(jet.scale, jet.scale);

      // Wingtip vapor contrails
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-22, -46);
      ctx.lineTo(-140, -48);
      ctx.moveTo(-22, 46);
      ctx.lineTo(-140, 48);
      ctx.stroke();

      // Twin afterburner plumes
      const flicker = 0.85 + Math.random() * 0.35;
      const gradTop = ctx.createLinearGradient(-24, 0, -110 * flicker, 0);
      gradTop.addColorStop(0, 'rgba(254, 240, 138, 0.98)');
      gradTop.addColorStop(0.3, 'rgba(245, 158, 11, 0.85)');
      gradTop.addColorStop(0.7, 'rgba(56, 189, 248, 0.45)');
      gradTop.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = gradTop;
      ctx.beginPath();
      ctx.ellipse(-56 * flicker, -7, 36 * flicker, 4.5, 0, 0, Math.PI * 2);
      ctx.ellipse(-56 * flicker, 7, 36 * flicker, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bat-Jet dark angular delta silhouette
      ctx.fillStyle = '#090d16';
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(48, 0); // nose
      ctx.lineTo(14, -9);
      ctx.lineTo(-6, -48); // swept left bat-wing tip
      ctx.lineTo(-26, -44);
      ctx.lineTo(-18, -15);
      ctx.lineTo(-30, -11);
      ctx.lineTo(-24, 0);
      ctx.lineTo(-30, 11);
      ctx.lineTo(-18, 15);
      ctx.lineTo(-26, 44);
      ctx.lineTo(-6, 48); // swept right bat-wing tip
      ctx.lineTo(14, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cockpit amber visor
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(18, 0, 10, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawBackdropImage = (img: HTMLImageElement, zoom: number, panX: number, panY: number, alpha: number) => {
      if (alpha <= 0.01) return;
      const w = viewW;
      const h = viewH;
      if (!img.complete || img.naturalWidth === 0) return;

      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      const dx = (w - dw) * 0.5 + panX;
      const dy = (h - dh) * 0.5 + panY;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    };

    const frame = (now: number) => {
      // Pace Lobby backdrop canvas to ~24 FPS on mobile so WebGL gets full Android compositor bandwidth
      if (isBackdropRef.current && isCoarseDevice && lastDrawTs > 0 && now - lastDrawTs < 41) {
        rafId = window.requestAnimationFrame(frame);
        return;
      }
      lastDrawTs = now;

      const rawDt = lastTs > 0 ? Math.max(0.001, Math.min(0.06, (now - lastTs) / 1000)) : 0.016;
      lastTs = now;
      const dt = playingRef.current ? rawDt : 0;

      const w = viewW;
      const h = viewH;

      if (dt > 0) {
        timeRef.current = (timeRef.current + dt) % VIDEO_DURATION_SEC;
        if (!isBackdropRef.current) {
          uiSyncAccum += dt;
          if (uiSyncAccum >= 0.25) {
            uiSyncAccum = 0;
            setVideoTime(timeRef.current);
          }
        }

        const t = timeRef.current;
        const inJetScene = t < 4.2;
        const inGunScene = t >= 3.2 && t < 9.2;
        const inBloodScene = t >= 6.5;

        jetCooldown -= dt;
        if (jetCooldown <= 0) {
          spawnJetSquadron(w, h);
          jetCooldown = inJetScene ? 1.05 + Math.random() * 0.6 : 2.1 + Math.random() * 1.1;
        }

        shotCooldown -= dt;
        if (shotCooldown <= 0) {
          spawnGunBurst(w, h);
          shotCooldown = inGunScene ? 0.075 + Math.random() * 0.08 : 0.18 + Math.random() * 0.18;
        }

        bloodCooldown -= dt;
        if (bloodCooldown <= 0) {
          spawnBloodHit(w, h);
          bloodCooldown = inBloodScene ? 0.65 + Math.random() * 0.55 : 1.4 + Math.random() * 0.9;
        }
      }

      shakeAmp = Math.max(0, shakeAmp - rawDt * 24);
      bloodFlashAlpha = Math.max(0, bloodFlashAlpha - rawDt * 0.95);

      const shakeScale = reducedShake ? 0.35 : 1;
      const shakeX = shakeAmp > 0.1 ? (Math.random() - 0.5) * shakeAmp * 2 * shakeScale : 0;
      const shakeY = shakeAmp > 0.1 ? (Math.random() - 0.5) * shakeAmp * 2 * shakeScale : 0;

      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      ctx.save();
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(shakeX, shakeY);

      // 6-scene Mini Hero Pro video reel crossfades with Ken Burns pan & zoom
      const t = timeRef.current;
      const totalScenes = bgImages.length;
      const rawIdx = t / SCENE_SEC;
      const curScene = Math.floor(rawIdx) % totalScenes;
      const nextScene = (curScene + 1) % totalScenes;
      const frac = rawIdx - Math.floor(rawIdx);
      const nextAlpha = frac > 0.74 ? Math.min(1, (frac - 0.74) / 0.26) : 0;
      const curAlpha = 1 - nextAlpha * 0.85;

      const zoomBase = 1.05 + Math.sin(t * 0.5) * 0.04;
      const panDir = curScene % 2 === 0 ? 1 : -1;
      if (loadedFlags[curScene]) {
        drawBackdropImage(
          bgImages[curScene],
          zoomBase + frac * 0.04,
          panDir * Math.sin(t * 0.72) * 18,
          Math.cos(t * 0.55) * 9,
          curAlpha,
        );
      }
      if (nextAlpha > 0.01 && loadedFlags[nextScene]) {
        drawBackdropImage(
          bgImages[nextScene],
          zoomBase + 0.02,
          -panDir * Math.sin(t * 0.72) * 16,
          -Math.cos(t * 0.55) * 8,
          nextAlpha,
        );
      }

      // Dark tactical contrast grade + widescreen letterbox feel (cached on resize)
      if (cachedBgGrad) {
        ctx.fillStyle = cachedBgGrad;
        ctx.fillRect(-20, -20, w + 40, h + 40);
      }

      // Update & draw jets + sonic shockwaves
      for (let i = jets.length - 1; i >= 0; i--) {
        const j = jets[i];
        if (dt > 0) {
          j.x += j.vx * dt;
          j.y += j.vy * dt;
          if (j.shockwave > 0) j.shockwave += dt * 3.8;
        }
        if (j.shockwave > 0 && j.shockwave < 3.2) {
          ctx.save();
          ctx.strokeStyle = `rgba(251, 191, 36, ${Math.max(0, 0.35 - j.shockwave * 0.1)})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(j.x, j.y, j.shockwave * 48, j.shockwave * 85, j.angle, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        drawStealthJet(j);
        if (j.x < -360 || j.x > w + 360) {
          jets.splice(i, 1);
        }
      }

      // Update & draw muzzle flashes
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        if (dt > 0) f.life += dt;
        const p = f.life / f.maxLife;
        if (p >= 1) {
          flashes.splice(i, 1);
          continue;
        }
        const r = f.radius * (1 - p * 0.35);
        const fg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
        fg.addColorStop(0, `rgba(255, 251, 235, ${1 - p})`);
        fg.addColorStop(0.35, `rgba(251, 191, 36, ${(1 - p) * 0.85})`);
        fg.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Update & draw tracer gunshots
      for (let i = tracers.length - 1; i >= 0; i--) {
        const tr = tracers[i];
        if (dt > 0) {
          tr.x += tr.vx * dt;
          tr.y += tr.vy * dt;
          tr.life += dt;
        }
        const p = tr.life / tr.maxLife;
        if (p >= 1) {
          tracers.splice(i, 1);
          continue;
        }
        const spd = Math.hypot(tr.vx, tr.vy) || 1;
        const nx = tr.vx / spd;
        const ny = tr.vy / spd;
        const tx = tr.x - nx * tr.len;
        const ty = tr.y - ny * tr.len;

        const tg = ctx.createLinearGradient(tx, ty, tr.x, tr.y);
        tg.addColorStop(0, 'rgba(251, 191, 36, 0)');
        tg.addColorStop(0.7, tr.color);
        tg.addColorStop(1, '#ffffff');
        ctx.strokeStyle = tg;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tr.x, tr.y);
        ctx.stroke();
      }

      // Update & draw ejecting brass shell casings
      for (let i = shells.length - 1; i >= 0; i--) {
        const sh = shells[i];
        if (dt > 0) {
          sh.vy += 680 * dt;
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;
          sh.rot += sh.vrot * dt;
          sh.life += dt;
        }
        if (sh.life > 1.4 || sh.y > h + 40) {
          shells.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-4.5, -1.6, 9, 3.2);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-4.5, -1.6, 3, 3.2);
        ctx.restore();
      }

      // Update & draw sparks + blood droplets
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        if (dt > 0) {
          sp.vy += 420 * dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.life += dt;
        }
        const p = sp.life / sp.maxLife;
        if (p >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * (1 - p * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Update & draw crimson blood splatters on camera visor
      for (let i = bloods.length - 1; i >= 0; i--) {
        const b = bloods[i];
        if (dt > 0) {
          b.age += dt;
          for (const d of b.drips) {
            d.len += d.speed * dt;
          }
        }
        const fade = b.age > b.maxAge - 0.8 ? Math.max(0, (b.maxAge - b.age) / 0.8) : 1;
        if (fade <= 0) {
          bloods.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = b.alpha * fade;

        // Main blood core
        const rg = ctx.createRadialGradient(b.x, b.y, b.radius * 0.15, b.x, b.y, b.radius);
        rg.addColorStop(0, '#7f1d1d');
        rg.addColorStop(0.55, '#b91c1c');
        rg.addColorStop(1, 'rgba(153, 27, 27, 0.15)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();

        // Organic arterial splatter lobes
        ctx.fillStyle = '#991b1b';
        for (const l of b.lobes) {
          const lx = b.x + Math.cos(l.angle) * l.dist;
          const ly = b.y + Math.sin(l.angle) * l.dist;
          ctx.beginPath();
          ctx.arc(lx, ly, l.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Viscous blood drips sliding down lens
        ctx.strokeStyle = '#991b1b';
        ctx.lineCap = 'round';
        for (const d of b.drips) {
          ctx.lineWidth = d.width;
          ctx.beginPath();
          ctx.moveTo(b.x + d.ox, b.y + b.radius * 0.35);
          ctx.lineTo(b.x + d.ox, b.y + b.radius * 0.35 + d.len);
          ctx.stroke();
        }

        ctx.restore();
      }

      // 5D Christmas & War snowstorm + animated flying cartoon Santa Claus & sleigh
      renderChristmas5DLayer(ctx, christmas5d, w, h, dt, timeRef.current, 0, 0);

      // Crimson hit flash vignette (cached gradient, zero per-frame allocation)
      if (bloodFlashAlpha > 0.01 && cachedBloodGrad) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, bloodFlashAlpha);
        ctx.fillStyle = cachedBloodGrad;
        ctx.fillRect(-20, -20, w + 40, h + 40);
        ctx.restore();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      unsubResize();
    };
  }, [mode]);

  const currentChapter =
    SCENE_CHAPTERS.find((c) => videoTime >= c.start && videoTime < c.end)?.label || SCENE_CHAPTERS[0].label;
  const videoProgressPct = Math.min(100, (videoTime / VIDEO_DURATION_SEC) * 100);
  const matchmakingPct = Math.min(100, Math.round((playersReady / Math.max(1, totalPlayers)) * 100));

  if (mode === 'backdrop') {
    return (
      <div className="fixed inset-0 z-0 bg-gradient-to-b from-[#071122] via-[#0d1c33] to-[#08101c] pointer-events-none select-none overflow-hidden">
        {/* High-Fidelity 5D Christmas & War Snowy Base Backdrop (GPU-composited) */}
        <img
          src={natalGuerraLobbyImg}
          alt="Base Militar Natalina Mini Hero Pro com neve, tanques, helicópteros e Papai Noel voando"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center mhp-lobby-bg-drift"
        />
        {/* Winter aurora + warm Christmas light scrim so 3D hero & weapon skins pop */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 26% 78%, rgba(56, 189, 248, 0.16) 0%, transparent 52%), radial-gradient(ellipse at 82% 72%, rgba(245, 158, 11, 0.18) 0%, transparent 44%), linear-gradient(180deg, rgba(6, 12, 24, 0.44) 0%, rgba(6, 12, 24, 0.12) 44%, rgba(8, 15, 28, 0.64) 100%)',
          }}
        />
        {/* Subtle floating snow/sparkle accents synced with 3D snowfall */}
        <div className="mhp-lobby-embers" aria-hidden="true">
          <span style={{ left: '16%', animationDelay: '0s', animationDuration: '4.6s', background: '#e0f2fe' }} />
          <span style={{ left: '28%', animationDelay: '1.1s', animationDuration: '5.2s', background: '#ffffff' }} />
          <span style={{ left: '44%', animationDelay: '2.3s', animationDuration: '4.1s', background: '#fef08a' }} />
          <span style={{ left: '68%', animationDelay: '0.6s', animationDuration: '5.5s', background: '#e0f2fe' }} />
          <span style={{ left: '82%', animationDelay: '1.9s', animationDuration: '4.8s', background: '#ffffff' }} />
          <span style={{ left: '91%', animationDelay: '3.1s', animationDuration: '5.0s', background: '#bae6fd' }} />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[35] bg-[#05070c] text-white flex flex-col justify-between overflow-hidden">
      {/* Live 60fps Video Effects Canvas (Jets, Gunfire Tracers, Blood Splatters) */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      {/* Top Cinema Header with Custom Animated Logo + iOS/Android Safe Area */}
      <header className="relative z-10 flex items-center justify-between gap-3 mhp-safe-top mhp-safe-x pb-3 sm:px-8 sm:py-4 bg-gradient-to-b from-black/85 via-black/45 to-transparent">
        <div className="flex items-center gap-2.5 min-w-0">
          <AnimatedGameLogo variant="header" subtitle={currentChapter} />
          <Film className="hidden sm:block w-3.5 h-3.5 text-rose-400 shrink-0" />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSfxMuted((m) => !m)}
            className="h-10 px-3 rounded-lg bg-slate-950/85 border border-white/15 hover:border-amber-400/60 text-xs font-semibold text-slate-100 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            title={sfxMuted ? 'Ativar áudio dos efeitos' : 'Silenciar efeitos do vídeo'}
          >
            {sfxMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            <span className="hidden sm:inline">{sfxMuted ? 'Som Off' : 'Som Vídeo'}</span>
          </button>

          {mode === 'preview' && onClosePreview && (
            <button
              type="button"
              onClick={onClosePreview}
              className="h-10 px-3.5 rounded-lg bg-slate-950/85 border border-white/15 hover:border-white/40 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Voltar ao Lobby</span>
            </button>
          )}
        </div>
      </header>

      {/* Center Hero Title Reveal with Measured Contrast Scrim */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 pointer-events-none select-none my-auto">
        <div className="px-8 py-6 rounded-2xl bg-black/55 border border-red-500/25 shadow-[0_0_60px_rgba(185,28,28,0.35)] max-w-2xl">
          <div className="text-xs sm:text-sm font-semibold tracking-widest text-rose-300 mb-1.5">
            Operação Aérea · Fogo Real · Zona de Combate
          </div>
          <h1
            className="font-display text-4xl sm:text-6xl md:text-7xl font-black tracking-wider text-white leading-none"
            style={{
              textShadow: '0 4px 24px rgba(220, 38, 38, 0.75), 0 2px 6px rgba(0, 0, 0, 0.95)',
            }}
          >
            MINI HERÓI <span className="text-amber-400">PRO</span>
          </h1>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm text-slate-200 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-amber-400" />
              <span className={hasElitePass ? 'elite-pass-name font-bold' : ''}>{playerName}</span>
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-sky-400" />
              {squadCount > 1 ? `Esquadrão ${squadCount}/4` : 'Solo Tático'}
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span>Aeronave Tática · Arsenal Pro</span>
          </div>
        </div>
      </div>

      {/* Bottom Video Timeline / Matchmaking Launch Bar with iOS/Android Safe Area */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pt-6 sm:px-8 sm:pb-6 sm:pt-8 bg-gradient-to-t from-black/95 via-black/75 to-transparent">
        <div className="max-w-5xl mx-auto bg-[#0b111d]/92 border border-white/15 rounded-xl p-3.5 sm:p-5 space-y-3">
          {/* Video Timeline Scrubber */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-300 font-mono-num">
              <span className="truncate">{mode === 'matchmaking' ? 'Embarcando na Aeronave Tática para o salto…' : 'Sequência Cinematográfica · Mini Herói Pro'}</span>
              <span className="shrink-0 ml-2">
                {videoTime.toFixed(1)}s / {VIDEO_DURATION_SEC}.0s
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="mhp-bar-shimmer h-full bg-gradient-to-r from-red-600 via-amber-400 to-amber-300 transition-[width] duration-75"
                style={{ width: `${videoProgressPct}%` }}
              />
            </div>
          </div>

          {mode === 'matchmaking' ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-white">
                    {roomId ? `Sala Online ${roomId} · ${realPlayersCount} jogador(es) reais` : 'Jogadores prontos na Aeronave'}
                  </span>
                  <span className="font-mono-num font-bold text-amber-300">
                    {playersReady} / {totalPlayers} ({matchmakingPct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-950 overflow-hidden border border-white/10">
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{ width: `${matchmakingPct}%` }}
                  />
                </div>
                <p className="text-xs text-slate-400 truncate">
                  Salto desarmado · Colete armas e munições no mapa · Parede de gelo [{formatKeyLabel(iceWallKey)}]
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {onCancelMatchmaking && (
                  <button
                    type="button"
                    onClick={onCancelMatchmaking}
                    className="h-11 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs sm:text-sm font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
                {onLaunchNow && (
                  <button
                    type="button"
                    onClick={onLaunchNow}
                    className="h-11 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm sm:text-base tracking-wide flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <span>{playersReady >= totalPlayers ? (totalPlayers <= 8 ? 'ENTRAR 4V4' : 'SALTAR AGORA') : 'PULAR INTRO'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs sm:text-sm font-semibold text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {playing ? <Pause className="w-4 h-4 text-amber-400" /> : <Play className="w-4 h-4 text-emerald-400" />}
                  <span>{playing ? 'Pausar Vídeo' : 'Reproduzir'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    timeRef.current = 0;
                    setVideoTime(0);
                    setPlaying(true);
                  }}
                  className="h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs sm:text-sm font-semibold text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-sky-400" />
                  <span>Reiniciar</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {onStartMatchFromPreview && (
                  <button
                    type="button"
                    onClick={onStartMatchFromPreview}
                    className="h-10 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm tracking-wide flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>JOGAR PARTIDA</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};
