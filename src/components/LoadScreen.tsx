import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Globe, RefreshCw, Shield, Smartphone, Users, Volume2, VolumeX, Wifi } from 'lucide-react';
import natalGuerraLobbyImg from '../assets/images/loadscreen_natal_guerra_lobby_1796175383347.jpg';
import natalPapaiNoelDropImg from '../assets/images/loadscreen_natal_papai_noel_guerra_1796175383519.jpg';
import natalNeveBatalhaImg from '../assets/images/loadscreen_natal_neve_batalha_1796175384654.jpg';
import tacticalDesktopSplash from '../assets/images/loadscreen_island_drop_1794673141719.jpg';
import tacticalPortraitSplash from '../assets/images/cinematic_firefight_action_1794674811540.jpg';
import cinematicJetStrikeImg from '../assets/images/cinematic_jet_strike_1794674811008.jpg';
import loadscreenArsenalImg from '../assets/images/loadscreen_realistic_arsenal_1794673575133.jpg';
import loadscreenAirdropImg from '../assets/images/loadscreen_airdrop_supply_1794673143054.jpg';
import mhpBatjetTowersImg from '../assets/images/loadscreen_mhp_batjet_towers_1796010037390.jpg';
import mhpHeroHangarImg from '../assets/images/loadscreen_mhp_hero_hangar_1796010057196.jpg';
import mhpSniperRidgeImg from '../assets/images/loadscreen_mhp_sniper_ridge_1796010038613.jpg';
import mhpTacticalClashImg from '../assets/images/loadscreen_mhp_tactical_clash_1796010038429.jpg';
import { APP_VERSION, TOTAL_MATCH_PLAYERS } from '../game/constants';
import {
  type AppUpdateState,
  checkForAppUpdate,
  reopenAppUpdatePrompt,
} from '../game/pwaUpdater';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AnimatedGameLogo } from './AnimatedGameLogo';
import { EntryAuthCard } from './EntryAuthCard';
import { createChristmas5DState, renderChristmas5DLayer } from '../utils/christmas5dCanvas';
import {
  getOptimalCanvasDpr,
  getViewportSize,
  subscribeViewportResize,
  unlockMobileAudioContext,
} from '../utils/mobileMedia';

interface LoadScreenProps {
  engineReady: boolean;
  playerName: string;
  playerId?: string;
  onlineCount?: number;
  mpConnected?: boolean;
  hasElitePass?: boolean;
  appUpdateState?: AppUpdateState;
  onEnterLobby: () => void;
  onOpenWebsite?: () => void;
  onApplyNickname?: (nick: string) => void;
}

interface JetEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  angle: number;
  shockwave: number;
}

interface TracerBeam {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  maxLife: number;
  color: string;
}

interface EnergySpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
}

interface ReactorRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

const SCENE_SLIDE_SEC = 3.5;
const TRAILER_CHAPTERS = [
  { start: 0, end: 3.5, title: 'NATAL EM GUERRA · BASE NEVADA 5D', sub: 'Neve Caindo, Hangar Blindado & Papai Noel Voando' },
  { start: 3.5, end: 7.0, title: 'NATAL EM GUERRA · DROP DO PAPAI NOEL', sub: 'Salto na Neve, Trenó Mágico & Suprimentos Natalinos' },
  { start: 7.0, end: 10.5, title: 'NATAL EM GUERRA · NOITE DE NEVASCA', sub: 'Clima Natalino em 5D sob Lua Cheia & Aurora Boreal' },
  { start: 10.5, end: 14.0, title: 'MINI HERO PRO · BAT-JET SOBRE TORRES', sub: 'Salto Estratégico sobre Morros e Torres Gigantes' },
  { start: 14.0, end: 17.5, title: 'MINI HERO PRO · HANGAR DO ESQUADRÃO', sub: 'Heróis de Elite Prontos para a Operação' },
  { start: 17.5, end: 21.0, title: 'MINI HERO PRO · VIGIA DA SERRA', sub: 'Snipers de Longa Distância & Drops Aéreos' },
  { start: 21.0, end: 24.5, title: 'MINI HERO PRO · CHOQUE NA CHUVA', sub: 'Paredes de Gelo & Combate Tático sob Chuva' },
  { start: 24.5, end: 28.0, title: 'MINI HERO PRO · ARSENAL BALÍSTICO', sub: 'Bermuda Battle Royale & Arenas Squad 4v4' },
];
const TRAILER_DURATION_SEC = TRAILER_CHAPTERS.length * SCENE_SLIDE_SEC;

const LOADING_TIPS: string[] = [
  'Dica: Pressione [TAB] ou [I] na partida para abrir o Inventário, equipar miras/silenciadores e descartar itens no chão.',
  'Dica: Tiros distantes soam abafados pelo ar — ouça os ecos nos morros para localizar confrontos no mapa.',
  'Dica: Todos saltam desarmados do Bat-Jet — pouse perto de casas ou torres para coletar armas e mochila.',
  'Dica: Paredes de gelo bloqueiam disparos inimigos imediatamente durante trocas em campo aberto.',
  'Dica: Colete silenciadores, miras térmicas, coronhas e carregadores para turbinar seu arsenal na partida.',
];

// Heroic minor-to-major brass/strings progression (Hz roots & triads)
const HERO_CHORDS: { bass: number; notes: number[] }[] = [
  { bass: 73.42, notes: [146.83, 220.0, 293.66, 349.23] }, // Dm (D3 A3 D4 F4)
  { bass: 58.27, notes: [116.54, 174.61, 233.08, 293.66] }, // Bb (Bb2 F3 Bb3 D4)
  { bass: 65.41, notes: [130.81, 196.0, 261.63, 329.63] }, // C (C3 G3 C4 E4)
  { bass: 73.42, notes: [146.83, 220.0, 293.66, 369.99] }, // D Heroic Major lift (D3 A3 D4 F#4)
];

export const LoadScreen: React.FC<LoadScreenProps> = ({
  engineReady,
  playerName,
  playerId,
  onlineCount = 1,
  mpConnected = false,
  hasElitePass = false,
  appUpdateState,
  onEnterLobby,
  onOpenWebsite,
  onApplyNickname,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  const [imagesLoaded, setImagesLoaded] = useState(false);
  const [progress, setProgress] = useState(14);
  const [tipIndex, setTipIndex] = useState(0);
  const [videoTime, setVideoTime] = useState(0);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const manualSeekSecRef = useRef<number | null>(null);

  const audioMutedRef = useRef(audioMuted);
  audioMutedRef.current = audioMuted;

  const stopAudioEngine = useCallback(() => {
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

  const ensureAudioReady = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    try {
      const Ctx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtxRef.current) {
        const ctx = new Ctx();
        const master = ctx.createGain();
        master.gain.value = audioMutedRef.current ? 0 : 0.42;
        master.connect(ctx.destination);
        audioCtxRef.current = ctx;
        masterGainRef.current = master;
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void unlockMobileAudioContext(ctx).then((ok) => {
          if (ok || ctx.state === 'running') setAudioUnlocked(true);
        });
      } else if (ctx.state === 'running') {
        setAudioUnlocked(true);
      }
      if (masterGainRef.current) {
        masterGainRef.current.gain.setTargetAtTime(
          audioMutedRef.current ? 0 : 0.42,
          ctx.currentTime,
          0.06,
        );
      }
      return ctx;
    } catch {
      return null;
    }
  }, []);

  // Trigger individual cinematic trailer SFX (orchestral swell, taiko hit, jet pass, energy pulse — no gunshots)
  const playTrailerSfx = useCallback(
    (kind: 'chord' | 'taiko' | 'jet' | 'arc', stepIdx = 0) => {
      if (audioMutedRef.current) return;
      const ctx = audioCtxRef.current;
      const master = masterGainRef.current;
      if (!ctx || !master || ctx.state !== 'running') return;
      const now = ctx.currentTime;

      try {
        if (kind === 'chord') {
          const chord = HERO_CHORDS[stepIdx % HERO_CHORDS.length];
          const dur = 3.85;

          const padFilter = ctx.createBiquadFilter();
          padFilter.type = 'lowpass';
          padFilter.frequency.setValueAtTime(340, now);
          padFilter.frequency.exponentialRampToValueAtTime(1650, now + 1.6);
          padFilter.frequency.exponentialRampToValueAtTime(720, now + dur);
          padFilter.Q.value = 1.4;

          const padGain = ctx.createGain();
          padGain.gain.setValueAtTime(0.001, now);
          padGain.gain.linearRampToValueAtTime(0.2, now + 0.55);
          padGain.gain.setValueAtTime(0.18, now + dur - 0.8);
          padGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

          padFilter.connect(padGain);
          padGain.connect(master);

          // Low brass bass
          const bassOsc = ctx.createOscillator();
          bassOsc.type = 'sawtooth';
          bassOsc.frequency.setValueAtTime(chord.bass, now);
          bassOsc.connect(padFilter);
          bassOsc.start(now);
          bassOsc.stop(now + dur + 0.05);

          // Detuned orchestral string/horn voices
          chord.notes.forEach((freq, idx) => {
            const oscA = ctx.createOscillator();
            oscA.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
            oscA.frequency.setValueAtTime(freq * 0.997, now);
            const oscB = ctx.createOscillator();
            oscB.type = 'sawtooth';
            oscB.frequency.setValueAtTime(freq * 1.003, now);
            const voiceGain = ctx.createGain();
            voiceGain.gain.value = 0.24;
            oscA.connect(voiceGain);
            oscB.connect(voiceGain);
            voiceGain.connect(padFilter);
            oscA.start(now);
            oscB.start(now);
            oscA.stop(now + dur + 0.05);
            oscB.stop(now + dur + 0.05);
          });
        } else if (kind === 'taiko') {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(125, now);
          osc.frequency.exponentialRampToValueAtTime(38, now + 0.34);
          g.gain.setValueAtTime(0.45, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
          osc.connect(g);
          g.connect(master);
          osc.start(now);
          osc.stop(now + 0.38);

          // Metallic snare / anvil transient
          const len = Math.floor(ctx.sampleRate * 0.14);
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < len; i++) {
            ch[i] = (Math.random() * 2 - 1) * Math.exp((-i / len) * 6);
          }
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1400;
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(0.16, now);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          src.connect(bp);
          bp.connect(ng);
          ng.connect(master);
          src.start(now);
        } else if (kind === 'jet') {
          const dur = 0.9;
          const len = Math.floor(ctx.sampleRate * dur);
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < len; i++) {
            ch[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
          }
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(180, now);
          bp.frequency.exponentialRampToValueAtTime(920, now + 0.36);
          bp.frequency.exponentialRampToValueAtTime(140, now + dur);
          bp.Q.value = 1.6;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.01, now);
          g.gain.linearRampToValueAtTime(0.28, now + 0.3);
          g.gain.exponentialRampToValueAtTime(0.001, now + dur);
          src.connect(bp);
          bp.connect(g);
          g.connect(master);
          src.start(now);
        } else if (kind === 'arc') {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(240, now);
          osc.frequency.exponentialRampToValueAtTime(980, now + 0.25);
          osc.frequency.exponentialRampToValueAtTime(340, now + 0.55);
          g.gain.setValueAtTime(0.01, now);
          g.gain.linearRampToValueAtTime(0.16, now + 0.12);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
          osc.connect(g);
          g.connect(master);
          osc.start(now);
          osc.stop(now + 0.58);
        }
      } catch {
        // ignore audio edge errors
      }
    },
    [],
  );

  // Attempt autoplay + unlock ONCE on first user interaction anywhere on LoadScreen (prevents overlapping audio bursts)
  useEffect(() => {
    let unlockedOnce = false;
    const removeUnlockListeners = () => {
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
    };

    const ctx = ensureAudioReady();
    if (ctx && ctx.state === 'running') {
      unlockedOnce = true;
      playTrailerSfx('chord', 0);
      playTrailerSfx('taiko');
    }

    const unlock = () => {
      if (unlockedOnce) {
        removeUnlockListeners();
        return;
      }
      const unlockedCtx = ensureAudioReady();
      if (unlockedCtx) {
        void unlockMobileAudioContext(unlockedCtx).then((ok) => {
          if (!unlockedOnce && (ok || unlockedCtx.state === 'running')) {
            unlockedOnce = true;
            removeUnlockListeners();
            setAudioUnlocked(true);
            playTrailerSfx('chord', 0);
            playTrailerSfx('taiko');
          }
        });
      }
    };

    if (!unlockedOnce) {
      window.addEventListener('touchstart', unlock, { passive: true });
      window.addEventListener('touchend', unlock, { passive: true });
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('click', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }

    // Orchestral theme pulse every 3.9s & rhythmic taiko beat
    let chordStep = 1;
    const themeTimer = window.setInterval(() => {
      playTrailerSfx('chord', chordStep);
      chordStep = (chordStep + 1) % HERO_CHORDS.length;
    }, 3900);
    const beatTimer = window.setInterval(() => {
      playTrailerSfx('taiko');
    }, 975);

    return () => {
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
      window.clearInterval(themeTimer);
      window.clearInterval(beatTimer);
      stopAudioEngine();
    };
  }, [ensureAudioReady, playTrailerSfx, stopAudioEngine]);

  const toggleAudioMute = () => {
    const nextMuted = !audioMuted;
    setAudioMuted(nextMuted);
    audioMutedRef.current = nextMuted;
    const ctx = ensureAudioReady();
    if (ctx && masterGainRef.current) {
      masterGainRef.current.gain.setTargetAtTime(nextMuted ? 0 : 0.42, ctx.currentTime, 0.05);
      if (!nextMuted && ctx.state === 'running') {
        playTrailerSfx('chord', 0);
        playTrailerSfx('arc');
      }
    }
  };

  // Preload splash images quickly for instant progress ramp
  useEffect(() => {
    let cancelled = false;
    let settled = 0;
    const sources = [
      natalGuerraLobbyImg,
      natalPapaiNoelDropImg,
      natalNeveBatalhaImg,
      mhpBatjetTowersImg,
      mhpHeroHangarImg,
      mhpSniperRidgeImg,
      mhpTacticalClashImg,
      tacticalDesktopSplash,
      tacticalPortraitSplash,
      cinematicJetStrikeImg,
      loadscreenArsenalImg,
      loadscreenAirdropImg,
    ];
    sources.forEach((src) => {
      const img = new window.Image();
      img.referrerPolicy = 'no-referrer';
      const done = () => {
        settled += 1;
        if (!cancelled && settled >= 2) {
          setImagesLoaded(true);
        }
      };
      img.onload = done;
      img.onerror = done;
      img.src = src;
    });

    const fallbackTimer = window.setTimeout(() => {
      if (!cancelled) setImagesLoaded(true);
    }, 2000);

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
    };
  }, []);

  useEffect(() => {
    const iv = window.setInterval(() => {
      setProgress((prev) => {
        const cap = engineReady && imagesLoaded ? 100 : 88;
        if (prev >= cap) return prev;
        const step = cap === 100 ? 8 : 4;
        return Math.min(cap, prev + step);
      });
    }, 50);
    return () => window.clearInterval(iv);
  }, [engineReady, imagesLoaded]);

  useEffect(() => {
    const tipTimer = window.setInterval(() => {
      setTipIndex((cur) => (cur + 1) % LOADING_TIPS.length);
    }, 4200);
    return () => window.clearInterval(tipTimer);
  }, []);

  // Fullscreen 60fps Tactical Cinematic Video Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
    if (!ctx) return;

    // Soften heavy screen shake only if OS requests reduced motion — NEVER freeze the game trailer video on Android/iOS!
    const reducedShake = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const loadImg = (src: string, idx: number, flags: boolean[], arr: HTMLImageElement[]) => {
      const img = new window.Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        flags[idx] = true;
      };
      img.src = src;
      arr[idx] = img;
    };

    const sceneSources = [
      natalGuerraLobbyImg,
      natalPapaiNoelDropImg,
      natalNeveBatalhaImg,
      mhpBatjetTowersImg,
      mhpHeroHangarImg,
      mhpSniperRidgeImg,
      mhpTacticalClashImg,
      loadscreenAirdropImg,
    ];
    const sceneImages: HTMLImageElement[] = [];
    const loaded = sceneSources.map(() => false);
    sceneSources.forEach((src, i) => loadImg(src, i, loaded, sceneImages));

    const jets: JetEntity[] = [];
    const tracers: TracerBeam[] = [];
    const sparks: EnergySpark[] = [];
    const rings: ReactorRing[] = [];
    const christmas5d = createChristmas5DState(getViewportSize().width, getViewportSize().height, 145);
    let pointerPx = 0;
    let pointerPy = 0;
    let smoothPx = 0;
    let smoothPy = 0;
    const onPointerMove5d = (ev: PointerEvent) => {
      const vp = getViewportSize();
      pointerPx = (ev.clientX / Math.max(1, vp.width) - 0.5) * 2;
      pointerPy = (ev.clientY / Math.max(1, vp.height) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove5d, { passive: true });

    let elapsed = 0;
    let lastChapter = -1;
    let jetTimer = 0.25;
    let tracerTimer = 0.14;
    let ringTimer = 0.35;
    let shake = 0;
    let flashWhite = 0;
    let uiSync = 0;
    let viewW = getViewportSize().width;
    let viewH = getViewportSize().height;

    let scrimGrad: CanvasGradient | null = null;
    let currentDpr = 1;
    const resize = () => {
      const dpr = getOptimalCanvasDpr(false);
      currentDpr = dpr;
      const vp = getViewportSize();
      viewW = vp.width;
      viewH = vp.height;
      canvas.width = Math.max(1, Math.floor(viewW * dpr));
      canvas.height = Math.max(1, Math.floor(viewH * dpr));
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scrimGrad = ctx.createRadialGradient(
        viewW * 0.5,
        viewH * 0.48,
        viewW * 0.08,
        viewW * 0.5,
        viewH * 0.5,
        Math.max(viewW, viewH) * 0.78,
      );
      scrimGrad.addColorStop(0, 'rgba(6, 10, 18, 0.34)');
      scrimGrad.addColorStop(0.55, 'rgba(6, 10, 18, 0.52)');
      scrimGrad.addColorStop(1, 'rgba(4, 6, 12, 0.92)');
    };
    resize();
    const unsubResize = subscribeViewportResize(resize);

    const spawnJetSquad = (w: number, h: number) => {
      const fromLeft = Math.random() < 0.6;
      const count = 2 + Math.floor(Math.random() * 2);
      const baseY = h * (0.14 + Math.random() * 0.28);
      const spd = Math.max(w * 0.62, 620);
      const slope = (Math.random() - 0.5) * 0.24;
      const vx = fromLeft ? spd : -spd;
      const vy = spd * slope;
      for (let i = 0; i < count; i++) {
        jets.push({
          x: fromLeft ? -140 - i * 130 : w + 140 + i * 130,
          y: baseY + (i - 0.5) * 52,
          vx,
          vy,
          scale: 0.7 + (i === 0 ? 0.28 : Math.random() * 0.14),
          angle: Math.atan2(vy, vx),
          shockwave: i === 0 ? 0.1 : 0,
        });
      }
      shake = Math.max(shake, 4.5);
      playTrailerSfx('jet');
    };

    const spawnTracerFire = (w: number, h: number) => {
      const left = Math.random() < 0.5;
      const ox = left ? w * (0.04 + Math.random() * 0.15) : w * (0.81 + Math.random() * 0.15);
      const oy = h * (0.28 + Math.random() * 0.44);
      const tx = left ? w * (0.65 + Math.random() * 0.35) : w * (0.0 + Math.random() * 0.35);
      const ty = h * (0.16 + Math.random() * 0.65);
      const angle = Math.atan2(ty - oy, tx - ox);
      const spd = Math.max(w * 1.7, 1380);
      const palette = ['#fbbf24', '#38bdf8', '#c084fc', '#ef4444'];
      const color = palette[Math.floor(Math.random() * palette.length)];

      tracers.push({
        x: ox,
        y: oy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        len: 85 + Math.random() * 90,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.18,
        color,
      });

      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 140 + Math.random() * 340;
        sparks.push({
          x: ox,
          y: oy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: 1.4 + Math.random() * 2.2,
          life: 0,
          maxLife: 0.25 + Math.random() * 0.22,
          color,
          gravity: 340,
        });
      }
    };

    const spawnArcPulse = (w: number, h: number) => {
      const x = w * (0.35 + Math.random() * 0.3);
      const y = h * (0.35 + Math.random() * 0.28);
      const colors = ['#38bdf8', '#fbbf24', '#a855f7'];
      const color = colors[Math.floor(Math.random() * colors.length)];
      rings.push({
        x,
        y,
        radius: 18,
        maxRadius: Math.min(w, h) * (0.28 + Math.random() * 0.2),
        life: 0,
        maxLife: 0.9,
        color,
      });
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 90 + Math.random() * 260;
        sparks.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: 1.8 + Math.random() * 2.4,
          life: 0,
          maxLife: 0.5 + Math.random() * 0.4,
          color,
          gravity: -45,
        });
      }
      playTrailerSfx('arc');
    };

    const drawCoverImage = (img: HTMLImageElement, zoom: number, panX: number, panY: number, alpha: number) => {
      if (alpha <= 0.01 || !img || !img.complete || img.naturalWidth === 0) return;
      const w = viewW;
      const h = viewH;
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

    const drawTacticalJet = (jet: JetEntity) => {
      ctx.save();
      ctx.translate(jet.x, jet.y);
      ctx.rotate(jet.angle);
      ctx.scale(jet.scale, jet.scale);

      // Tactical plasma contrails
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-20, -44);
      ctx.lineTo(-150, -46);
      ctx.moveTo(-20, 44);
      ctx.lineTo(-150, 46);
      ctx.stroke();

      // Twin thruster plumes
      const flick = 0.85 + Math.random() * 0.32;
      const grad = ctx.createLinearGradient(-22, 0, -108 * flick, 0);
      grad.addColorStop(0, 'rgba(224, 242, 254, 0.98)');
      grad.addColorStop(0.35, 'rgba(56, 189, 248, 0.88)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(-52 * flick, -8, 34 * flick, 4.5, 0, 0, Math.PI * 2);
      ctx.ellipse(-52 * flick, 8, 34 * flick, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tactical jet silhouette
      ctx.fillStyle = '#0b1220';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(46, 0);
      ctx.lineTo(15, -10);
      ctx.lineTo(-6, -46);
      ctx.lineTo(-26, -40);
      ctx.lineTo(-18, -14);
      ctx.lineTo(-30, -10);
      ctx.lineTo(-24, 0);
      ctx.lineTo(-30, 10);
      ctx.lineTo(-18, 14);
      ctx.lineTo(-26, 40);
      ctx.lineTo(-6, 46);
      ctx.lineTo(15, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing canopy
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(18, 0, 10, 3.3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    // Initial spark so frame 1 looks dramatic on Android & iOS
    spawnArcPulse(viewW, viewH);
    spawnJetSquad(viewW, viewH);

    let raf = 0;
    let prevTs = 0;

    const frame = (now: number) => {
      const rawDt = prevTs > 0 ? Math.max(0.001, Math.min(0.05, (now - prevTs) / 1000)) : 0.016;
      prevTs = now;
      const dt = rawDt;

      const w = viewW;
      const h = viewH;
      const isPortrait = h > w * 1.05;

      if (dt > 0) {
        const isMobileScreen = Math.min(w, h) < 768;
        if (manualSeekSecRef.current !== null) {
          elapsed = manualSeekSecRef.current % TRAILER_DURATION_SEC;
          manualSeekSecRef.current = null;
          setVideoTime(elapsed);
        } else {
          elapsed = (elapsed + dt) % TRAILER_DURATION_SEC;
        }
        uiSync += dt;
        if (uiSync >= 0.25) {
          uiSync = 0;
          setVideoTime(elapsed);
        }

        const chap = Math.floor(elapsed / SCENE_SLIDE_SEC) % sceneSources.length;
        if (chap !== lastChapter) {
          lastChapter = chap;
          flashWhite = reducedShake ? 0.14 : 0.24;
          shake = Math.max(shake, reducedShake ? 1.5 : 5);
          playTrailerSfx('taiko');
        }

        jetTimer -= dt;
        if (jetTimer <= 0) {
          spawnJetSquad(w, h);
          jetTimer = (chap === 0 || chap === 5 ? 1.25 : 2.6) * (isMobileScreen ? 1.35 : 1.0);
        }

        tracerTimer -= dt;
        if (tracerTimer <= 0) {
          if (tracers.length < (isMobileScreen ? 10 : 22)) {
            spawnTracerFire(w, h);
          }
          tracerTimer = (chap === 3 || chap === 6 ? 0.095 : 0.24) * (isMobileScreen ? 1.45 : 1.0);
        }

        ringTimer -= dt;
        if (ringTimer <= 0) {
          spawnArcPulse(w, h);
          ringTimer = (chap === 1 || chap === 7 ? 1.15 : 2.0) * (isMobileScreen ? 1.3 : 1.0);
        }
      }

      shake = Math.max(0, shake - rawDt * 24);
      flashWhite = Math.max(0, flashWhite - rawDt * 1.4);
      const shakeMult = reducedShake ? 0.35 : 1;
      const sx = shake > 0.15 ? (Math.random() - 0.5) * shake * 2 * shakeMult : 0;
      const sy = shake > 0.15 ? (Math.random() - 0.5) * shake * 2 * shakeMult : 0;

      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      ctx.save();
      ctx.fillStyle = '#050810';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(sx, sy);

      // 8-scene smooth crossfading Mini Hero Pro loading screen gallery with Ken Burns motion
      const sceneCount = sceneImages.length;
      const exactIdx = elapsed / SCENE_SLIDE_SEC;
      const curIdx = Math.floor(exactIdx) % sceneCount;
      const nextIdx = (curIdx + 1) % sceneCount;
      const localFrac = exactIdx - Math.floor(exactIdx);
      const fadeStart = 0.76;
      const nextAlpha = localFrac > fadeStart ? Math.min(1, (localFrac - fadeStart) / (1 - fadeStart)) : 0;
      const curAlpha = 1 - nextAlpha * 0.88;

      const zoom = 1.05 + Math.sin(elapsed * 0.42) * 0.04;
      const panSign = curIdx % 2 === 0 ? 1 : -1;
      if (loaded[curIdx]) {
        drawCoverImage(
          sceneImages[curIdx],
          zoom + localFrac * 0.04,
          panSign * Math.sin(elapsed * 0.55) * 18,
          Math.cos(elapsed * 0.42) * 9,
          curAlpha,
        );
      }
      if (nextAlpha > 0.01 && loaded[nextIdx]) {
        drawCoverImage(
          sceneImages[nextIdx],
          zoom + 0.02,
          -panSign * Math.sin(elapsed * 0.55) * 16,
          -Math.cos(elapsed * 0.42) * 8,
          nextAlpha,
        );
      }

      if (scrimGrad) {
        ctx.fillStyle = scrimGrad;
        ctx.fillRect(-20, -20, w + 40, h + 40);
      }

      // Draw tactical pulse shockwave rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const rg = rings[i];
        if (dt > 0) rg.life += dt;
        const p = rg.life / rg.maxLife;
        if (p >= 1) {
          rings.splice(i, 1);
          continue;
        }
        const curR = rg.radius + (rg.maxRadius - rg.radius) * (1 - Math.pow(1 - p, 2));
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.65;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 3 * (1 - p * 0.6);
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, curR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Tactical jets + sonic shockwaves
      for (let i = jets.length - 1; i >= 0; i--) {
        const j = jets[i];
        if (dt > 0) {
          j.x += j.vx * dt;
          j.y += j.vy * dt;
          if (j.shockwave > 0) j.shockwave += dt * 3.6;
        }
        if (j.shockwave > 0 && j.shockwave < 3.2) {
          ctx.save();
          ctx.strokeStyle = `rgba(56, 189, 248, ${Math.max(0, 0.42 - j.shockwave * 0.12)})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(j.x, j.y, j.shockwave * 44, j.shockwave * 82, j.angle, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        drawTacticalJet(j);
        if (j.x < -360 || j.x > w + 360) jets.splice(i, 1);
      }

      // Tracer gunfire streaks
      for (let i = tracers.length - 1; i >= 0; i--) {
        const tr = tracers[i];
        if (dt > 0) {
          tr.x += tr.vx * dt;
          tr.y += tr.vy * dt;
          tr.life += dt;
        }
        if (tr.life >= tr.maxLife) {
          tracers.splice(i, 1);
          continue;
        }
        const spd = Math.hypot(tr.vx, tr.vy) || 1;
        const nx = tr.vx / spd;
        const ny = tr.vy / spd;
        const tx = tr.x - nx * tr.len;
        const ty = tr.y - ny * tr.len;
        const tg = ctx.createLinearGradient(tx, ty, tr.x, tr.y);
        tg.addColorStop(0, 'rgba(255,255,255,0)');
        tg.addColorStop(0.65, tr.color);
        tg.addColorStop(1, '#ffffff');
        ctx.strokeStyle = tg;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tr.x, tr.y);
        ctx.stroke();
      }

      // Incandescent sparks & energy embers
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        if (dt > 0) {
          sp.vy += sp.gravity * dt;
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

      // 5D Christmas & War animated layer: multi-depth snowfall, ground snow glow & flying cartoon Santa sleigh!
      smoothPx += (pointerPx - smoothPx) * Math.min(1, dt * 5);
      smoothPy += (pointerPy - smoothPy) * Math.min(1, dt * 5);
      renderChristmas5DLayer(ctx, christmas5d, w, h, dt, elapsed, smoothPx, smoothPy);

      // Scene cut flash
      if (flashWhite > 0.01) {
        ctx.fillStyle = `rgba(224, 242, 254, ${flashWhite * 0.35})`;
        ctx.fillRect(-20, -20, w + 40, h + 40);
      }

      ctx.restore();
      raf = window.requestAnimationFrame(frame);
    };

    raf = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove5d);
      unsubResize();
    };
  }, [playTrailerSfx]);

  const isReady = progress >= 100 && engineReady;
  const activeChapter =
    TRAILER_CHAPTERS.find((c) => videoTime >= c.start && videoTime < c.end) ?? TRAILER_CHAPTERS[0];

  const statusText =
    progress < 35
      ? 'Carregando terreno 3D de Bermuda e arenas 4v4…'
      : progress < 72
        ? 'Preparando Heróis 3D em GLB e arsenal PBR…'
        : progress < 100
          ? 'Sincronizando vídeo e áudio cinematográfico…'
          : 'Tudo pronto para entrar na batalha';

  return (
    <div className="fixed inset-0 z-40 bg-[#050810] text-white flex flex-col justify-between overflow-hidden select-none">
      {/* Fullscreen 60fps Tactical Video Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      {/* Cinema Top & Bottom Letterbox Gradient Framing */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(4,6,12,0.88) 0%, rgba(4,6,12,0.18) 22%, rgba(4,6,12,0.22) 72%, rgba(4,6,12,0.94) 100%)',
        }}
      />

      {/* Top Cinema Header with iOS/Android Safe Area */}
      <header className="relative z-10 flex items-center justify-between gap-2 sm:gap-3 mhp-safe-top mhp-safe-x pb-2 sm:px-8 sm:py-4">
        <div className="flex items-center gap-2 min-w-0">
          <AnimatedGameLogo variant="header" subtitle={activeChapter.title} />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 text-xs sm:text-sm text-slate-200 font-semibold shrink-0">
          {appUpdateState?.updateAvailable ? (
            <button
              type="button"
              onClick={reopenAppUpdatePrompt}
              className="h-9 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-[0_0_20px_rgba(251,191,36,0.5)] transition-colors"
              title="Permitir atualização e carregar novos arquivos"
            >
              <Download className="w-4 h-4" />
              <span>Atualizar {appUpdateState.latestVersion || 'App'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void checkForAppUpdate({ openPromptIfAvailable: true })}
              className="h-9 px-2.5 rounded-lg bg-slate-950/85 border border-white/15 hover:border-sky-400/60 text-xs font-bold text-slate-200 hover:text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              title="Verificar novas atualizações do jogo"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${appUpdateState?.checking ? 'animate-spin' : ''}`} />
              <span className="hidden lg:inline">Atualizações</span>
            </button>
          )}

          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={() => void install()}
              className="h-9 px-3 rounded-lg bg-emerald-500/20 border border-emerald-400/55 hover:bg-emerald-500/30 text-xs font-bold text-emerald-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              title="Baixar e instalar o aplicativo Mini Hero Pro no seu aparelho"
            >
              <Smartphone className="w-4 h-4 text-emerald-300" />
              <span className="hidden sm:inline">Instalar App</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleAudioMute}
            className="h-9 px-2.5 sm:px-3 rounded-lg bg-slate-950/85 border border-sky-400/40 hover:border-amber-400/70 text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            title={audioMuted ? 'Ativar áudio cinematográfico' : 'Silenciar vídeo'}
          >
            {audioMuted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-sky-400" />
            )}
            <span className="hidden md:inline">
              {audioMuted ? 'Áudio Off' : audioUnlocked ? 'Áudio Ativo' : 'Ativar Áudio'}
            </span>
          </button>

          {onOpenWebsite && (
            <button
              type="button"
              onClick={() => {
                stopAudioEngine();
                onOpenWebsite();
              }}
              className="h-9 px-2.5 sm:px-3 rounded-lg bg-slate-950/85 border border-white/15 hover:border-amber-400/70 text-xs font-bold text-slate-200 hover:text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              title="Abrir site oficial e download Beta Android/iOS"
            >
              <Globe className="w-4 h-4 text-amber-400" />
              <span className="hidden md:inline">Site Beta</span>
            </button>
          )}

          <span className="hidden lg:inline-flex items-center gap-1.5 text-emerald-300">
            <Wifi className="w-3.5 h-3.5" />
            {mpConnected ? `${onlineCount} online` : 'Modo Local'}
          </span>

          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950/80 border border-white/15 whitespace-nowrap">
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            <span className={hasElitePass ? 'elite-pass-name font-bold' : ''}>{playerName}</span>
            {playerId && (
              <span className="hidden xl:inline font-mono-num text-[11px] text-sky-300 ml-1">{playerId}</span>
            )}
          </span>
        </div>
      </header>

      {/* Center Mini Hero Pro Trailer Title + Entry Auth / Registration + Lobby CTA */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-4 overflow-y-auto py-2">
        <div className="max-w-xl w-full flex flex-col items-center my-auto">
          <div className="text-[10px] sm:text-xs font-bold tracking-[0.2em] text-amber-300 uppercase mb-2">
            {APP_VERSION} · Beta Aberto · Engine 7.0 Ultra-Realismo · Mobile &amp; PC 120 FPS
          </div>

          <AnimatedGameLogo
            variant="hero"
            subtitle={`${activeChapter.sub} · Battle Royale ${TOTAL_MATCH_PLAYERS}P & Squad 4v4`}
          />

          <EntryAuthCard
            isReady={isReady}
            progress={progress}
            playerName={playerName}
            playerId={playerId}
            onApplyNickname={onApplyNickname}
            onEnterLobby={() => {
              stopAudioEngine();
              onEnterLobby();
            }}
          />

          {!audioUnlocked && !audioMuted && (
            <button
              type="button"
              onClick={() => {
                const ctx = ensureAudioReady();
                if (ctx && ctx.state === 'running') {
                  playTrailerSfx('chord', 0);
                  playTrailerSfx('arc');
                }
              }}
              className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-sky-500/20 border border-sky-400/50 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-sky-300" />
              <span>Toque para liberar áudio do trailer</span>
            </button>
          )}

          <div className="mt-2.5 flex items-center justify-center gap-2 text-[11px] sm:text-xs text-slate-300 font-medium">
            <Users className="w-3.5 h-3.5 text-sky-400" />
            <span>Bermuda Battle Royale &amp; 5 Arenas 4v4 · Esquadrões Reais Online</span>
          </div>
        </div>
      </main>

      {/* Bottom Video Timeline + Mini Hero Pro Loading Screen Switcher + Shimmering Loading Bar */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom sm:px-10 sm:pb-8">
        <div className="max-w-xl mx-auto space-y-2">
          {/* Interactive Mini Hero Pro Loading Screen Scene Dots */}
          <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px]">
            <span className="font-display font-bold uppercase tracking-wider text-amber-300 truncate">
              {activeChapter.title}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {TRAILER_CHAPTERS.map((chap, idx) => {
                const isCur = videoTime >= chap.start && videoTime < chap.end;
                return (
                  <button
                    key={chap.title}
                    type="button"
                    onClick={() => {
                      manualSeekSecRef.current = chap.start + 0.05;
                    }}
                    title={`Tela ${idx + 1}/${TRAILER_CHAPTERS.length}: ${chap.title}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      isCur ? 'w-5 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]' : 'w-2 bg-white/30 hover:bg-white/60'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-slate-100 truncate drop-shadow">{statusText}</span>
            <span className="font-mono-num font-bold text-amber-300 shrink-0">
              {progress}% · Tela {Math.min(TRAILER_CHAPTERS.length, Math.floor(videoTime / SCENE_SLIDE_SEC) + 1)}/{TRAILER_CHAPTERS.length}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-950/90 overflow-hidden border border-white/15">
            <div
              className="mhp-bar-shimmer h-full bg-gradient-to-r from-red-500 via-amber-400 to-sky-400 transition-all duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="text-[11px] sm:text-xs text-slate-300/90 text-center truncate drop-shadow">
            {LOADING_TIPS[tipIndex]}
          </div>
        </div>
      </footer>
    </div>
  );
};
