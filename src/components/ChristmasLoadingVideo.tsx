import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FastForward, Volume2, VolumeX } from 'lucide-react';
import { APP_VERSION } from '../game/constants';
import { unlockMobileAudioContext } from '../utils/mobileMedia';
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './ChristmasSunsetBackdrop';

interface ChristmasLoadingVideoProps {
  engineReady: boolean;
  paused?: boolean;
  onComplete: () => void;
}

const INTRO_DURATION_SEC = 2.2;

const STAGE_MESSAGES = [
  'Acendendo luzes de Natal e neve 5D na arena…',
  'Sincronizando helicópteros, paraquedistas e presentes aéreos…',
  'Preparando esquadrões, armas PBR e servidor online…',
  'Abrindo portal de entrada do Mini Hero Pro…',
] as const;

// Festive Christmas celesta melody notes (Hz)
const CHRISTMAS_BELL_NOTES: { time: number; freq: number; dur: number }[] = [
  { time: 0.12, freq: 659.25, dur: 0.32 }, // E5
  { time: 0.44, freq: 659.25, dur: 0.32 }, // E5
  { time: 0.76, freq: 659.25, dur: 0.58 }, // E5
  { time: 1.42, freq: 659.25, dur: 0.32 }, // E5
  { time: 1.74, freq: 659.25, dur: 0.32 }, // E5
  { time: 2.06, freq: 659.25, dur: 0.58 }, // E5
  { time: 2.72, freq: 659.25, dur: 0.32 }, // E5
  { time: 3.04, freq: 783.99, dur: 0.32 }, // G5
  { time: 3.36, freq: 523.25, dur: 0.40 }, // C5
  { time: 3.78, freq: 587.33, dur: 0.30 }, // D5
  { time: 4.10, freq: 659.25, dur: 0.72 }, // E5
];

export const ChristmasLoadingVideo: React.FC<ChristmasLoadingVideoProps> = ({
  engineReady,
  paused = false,
  onComplete,
}) => {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const finishedRef = useRef(false);
  const engineReadyRef = useRef(engineReady);
  engineReadyRef.current = engineReady;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const [progress, setProgress] = useState(0);
  const [stageIdx, setStageIdx] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [muted, setMuted] = useState(false);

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
        master.gain.value = mutedRef.current ? 0 : 0.24;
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
          mutedRef.current ? 0 : 0.24,
          ctx.currentTime,
          0.05,
        );
      }
      return ctx;
    } catch {
      return null;
    }
  }, []);

  const playChristmasChime = useCallback((freq: number, dur: number) => {
    if (mutedRef.current) return;
    const ctx = audioCtxRef.current;
    const master = masterGainRef.current;
    if (!ctx || !master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    try {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      const overtoneGain = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);
      osc2.frequency.setValueAtTime(freq * 2, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur + 0.26);
      overtoneGain.gain.value = 0.22;

      osc1.connect(gain);
      osc2.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(master);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.3);
      osc2.stop(now + dur + 0.3);
    } catch {
      // ignore
    }
  }, []);

  const finishIntro = useCallback(() => {
    if (finishedRef.current || pausedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    stopAudio();
    window.setTimeout(() => {
      onComplete();
    }, 180);
  }, [onComplete, stopAudio]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    const ctx = ensureAudio();
    if (ctx && masterGainRef.current) {
      masterGainRef.current.gain.setTargetAtTime(next ? 0 : 0.24, ctx.currentTime, 0.04);
    }
  };

  useEffect(() => {
    const unlock = () => ensureAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    ensureAudio();
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      stopAudio();
    };
  }, [ensureAudio, stopAudio]);

  useEffect(() => {
    let lastFramePerf = performance.now();
    let elapsed = 0;
    let nextNoteIdx = 0;
    let rafId = 0;
    let lastSync = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.1, Math.max(0, (now - lastFramePerf) / 1000));
      lastFramePerf = now;

      if (pausedRef.current) {
        return;
      }

      elapsed += dt;

      while (
        nextNoteIdx < CHRISTMAS_BELL_NOTES.length &&
        elapsed >= CHRISTMAS_BELL_NOTES[nextNoteIdx].time
      ) {
        const note = CHRISTMAS_BELL_NOTES[nextNoteIdx];
        playChristmasChime(note.freq, note.dur);
        nextNoteIdx++;
      }

      if (now - lastSync >= 50) {
        lastSync = now;
        const rawPct = Math.min(100, Math.round((elapsed / INTRO_DURATION_SEC) * 100));
        const effectivePct = engineReadyRef.current ? rawPct : Math.min(95, rawPct);
        setProgress(effectivePct);
        setStageIdx(
          Math.min(
            STAGE_MESSAGES.length - 1,
            Math.floor((effectivePct / 100) * STAGE_MESSAGES.length),
          ),
        );
      }

      if ((elapsed >= INTRO_DURATION_SEC && engineReadyRef.current) || elapsed >= 4.2) {
        finishIntro();
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [finishIntro, playChristmasChime]);

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#050a14] text-white flex flex-col justify-between overflow-hidden select-none transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <ChristmasSunsetBackdrop
        intensity="full"
        showStringLights
        showGiftDrops
        scrimStrength="light"
      />

      {/* Top Controls Bar */}
      <header className="relative z-10 flex items-center justify-between gap-4 mhp-safe-top mhp-safe-x pt-7 sm:px-8 sm:pt-8">
        <div className="text-xs sm:text-sm font-semibold text-amber-200/95 drop-shadow truncate">
          Especial de Natal · {APP_VERSION}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-[#08101f]/88 hover:bg-[#111d36] border border-white/15 text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            title={muted ? 'Ativar música natalina' : 'Silenciar música natalina'}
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
            onClick={finishIntro}
            disabled={paused}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-display text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors shadow-[0_0_24px_rgba(251,191,36,0.35)]"
          >
            <span>Entrar</span>
            <FastForward className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Bottom Animated Christmas Loading Bar Dock */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-6 sm:px-10 sm:pb-8">
        <div className="max-w-2xl mx-auto rounded-2xl bg-[#070d1a]/94 border border-amber-400/35 px-4 py-3.5 sm:px-6 sm:py-4 shadow-[0_12px_40px_rgba(0,0,0,0.65)]">
          <ChristmasProgressBar
            progress={progress}
            label={paused ? 'ATUALIZAÇÃO DISPONÍVEL' : 'CARREGANDO…'}
            sublabel={paused ? 'Aguardando sua permissão para atualizar e iniciar o jogo…' : STAGE_MESSAGES[stageIdx]}
            rightText={`${progress}%`}
          />
        </div>
      </footer>
    </div>
  );
};
