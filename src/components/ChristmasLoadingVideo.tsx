import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FastForward, Maximize2 } from 'lucide-react';
import { APP_VERSION } from '../game/constants';
import {
  enterFullscreen,
  isFullscreenApiSupported,
  isTouchOrMobileDevice,
  subscribeDomFullscreen,
} from '../game/fullscreen';
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './ChristmasSunsetBackdrop';
import { CodmCornerLoadingBadge } from './CodmLoadingEmblem';

interface ChristmasLoadingVideoProps {
  engineReady: boolean;
  paused?: boolean;
  onComplete: () => void;
}

const INTRO_DURATION_SEC = 1.2;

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
  const [domFullscreen, setDomFullscreen] = useState(false);
  const showMobileFsHint = isTouchOrMobileDevice() && isFullscreenApiSupported() && !domFullscreen;

  useEffect(() => subscribeDomFullscreen(setDomFullscreen), []);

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
      onClick={() => {
        if (!domFullscreen) {
          void enterFullscreen(true);
        }
      }}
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

      {/* Top dark edge veil while Android status bar is still visible pre-tap */}
      {showMobileFsHint && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[12] h-7 bg-gradient-to-b from-[#050a14] via-[#050a14]/75 to-transparent"
        />
      )}

      {/* Compact Top Controls Bar (100% silent loading screen) */}
      <header
        className={`relative z-10 flex items-center justify-between gap-3 mhp-safe-top mhp-safe-x sm:px-6 sm:pt-3 ${
          showMobileFsHint ? 'pt-7' : 'pt-2.5'
        }`}
      >
        <div className="text-[11px] sm:text-xs font-semibold text-amber-200/95 drop-shadow truncate">
          Mini Hero Pro · {APP_VERSION}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {showMobileFsHint && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void enterFullscreen(true);
              }}
              className="h-7 px-2.5 rounded-lg bg-emerald-500/30 hover:bg-emerald-500/45 border border-emerald-400/75 text-emerald-100 text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shadow-[0_0_14px_rgba(16,185,129,0.35)]"
              title="Ocultar barra de status e ícones do celular"
            >
              <Maximize2 className="w-3 h-3 text-emerald-300" />
              <span>Ocultar Barras</span>
            </button>
          )}
          <button
            type="button"
            data-codm-sfx="confirm"
            onClick={(e) => {
              e.stopPropagation();
              void enterFullscreen(true);
              finishIntro();
            }}
            disabled={paused}
            className="codm-btn h-7 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-display text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shadow-[0_0_16px_rgba(251,191,36,0.3)]"
          >
            <span>Entrar</span>
            <FastForward className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Bottom Ultra-Compact CODM + AAA Glassmorphism Loading Bar Dock */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-2 sm:px-6 sm:pb-3.5">
        <div className="hidden sm:flex justify-end mb-2">
          <CodmCornerLoadingBadge
            label={paused ? 'ATUALIZAÇÃO' : 'CARREGANDO'}
            progress={progress}
          />
        </div>
        <div className="codm-panel-in aaa-glass-hud max-w-[300px] sm:max-w-sm mx-auto rounded-xl px-3.5 py-2 border border-amber-400/25">
          <ChristmasProgressBar
            progress={progress}
            label={paused ? 'ATUALIZAÇÃO DISPONÍVEL' : 'INICIANDO ENGINE UE 5.9…'}
            sublabel={
              paused
                ? 'Aguardando permissão para atualizar…'
                : showMobileFsHint
                  ? 'Toque na tela para ocultar as barras do celular'
                  : STAGE_MESSAGES[stageIdx]
            }
            rightText={`${progress}%`}
          />
        </div>
      </footer>
    </div>
  );
};
