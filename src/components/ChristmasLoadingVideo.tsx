import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FastForward } from 'lucide-react';
import { APP_VERSION } from '../game/constants';
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './ChristmasSunsetBackdrop';

interface ChristmasLoadingVideoProps {
  engineReady: boolean;
  paused?: boolean;
  onComplete: () => void;
}

const INTRO_DURATION_SEC = 2.0;

const STAGE_MESSAGES = [
  'Acendendo postes natalinos e iluminação realista 2027…',
  'Decorando os mapas com pisca-pisca colorido e árvores de Natal…',
  'Sincronizando heróis 3D, arsenal PBR e servidor online…',
  'Prepare-se para a diversão no Mini Hero Pro Natal 2027…',
] as const;

export const ChristmasLoadingVideo: React.FC<ChristmasLoadingVideoProps> = ({
  engineReady,
  paused = false,
  onComplete,
}) => {
  const finishedRef = useRef(false);
  const engineReadyRef = useRef(engineReady);
  engineReadyRef.current = engineReady;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const [progress, setProgress] = useState(0);
  const [stageIdx, setStageIdx] = useState(0);
  const [exiting, setExiting] = useState(false);

  const finishIntro = useCallback(() => {
    if (finishedRef.current || pausedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 160);
  }, [onComplete]);

  useEffect(() => {
    let lastFramePerf = performance.now();
    let elapsed = 0;
    let rafId = 0;
    let lastSync = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.08, Math.max(0, (now - lastFramePerf) / 1000));
      lastFramePerf = now;

      if (pausedRef.current) {
        return;
      }

      elapsed += dt;

      if (now - lastSync >= 48) {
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

      if ((elapsed >= INTRO_DURATION_SEC && engineReadyRef.current) || elapsed >= 3.8) {
        finishIntro();
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [finishIntro]);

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

      {/* Compact Top Controls Bar (100% silent loading screen) */}
      <header className="relative z-10 flex items-center justify-between gap-3 mhp-safe-top mhp-safe-x pt-2.5 sm:px-6 sm:pt-3">
        <div className="text-[11px] sm:text-xs font-semibold text-amber-200/95 drop-shadow truncate">
          Mini Hero Pro · {APP_VERSION}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={finishIntro}
            disabled={paused}
            className="h-7 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-display text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shadow-[0_0_16px_rgba(251,191,36,0.3)]"
          >
            <span>Entrar</span>
            <FastForward className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Bottom Ultra-Compact Loading Bar Dock */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-2.5 sm:px-6 sm:pb-4">
        <div className="max-w-[290px] sm:max-w-sm mx-auto rounded-xl bg-[#070d1a]/92 border border-amber-400/35 px-3 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.6)]">
          <ChristmasProgressBar
            progress={progress}
            label={paused ? 'ATUALIZAÇÃO DISPONÍVEL' : 'CARREGANDO…'}
            sublabel={paused ? 'Aguardando permissão para atualizar…' : STAGE_MESSAGES[stageIdx]}
            rightText={`${progress}%`}
          />
        </div>
      </footer>
    </div>
  );
};
