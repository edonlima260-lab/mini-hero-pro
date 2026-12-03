import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Globe, RefreshCw, Shield, Smartphone, Volume2, VolumeX, Wifi } from 'lucide-react';
import { APP_VERSION, TOTAL_MATCH_PLAYERS } from '../game/constants';
import {
  type AppUpdateState,
  checkForAppUpdate,
  reopenAppUpdatePrompt,
} from '../game/pwaUpdater';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { EntryAuthCard } from './EntryAuthCard';
import { unlockMobileAudioContext } from '../utils/mobileMedia';
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './ChristmasSunsetBackdrop';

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

const LOADING_TIPS: string[] = [
  'Dica: Pressione [TAB] ou [I] na partida para gerenciar sua mochila, equipar miras e descartar itens.',
  'Dica: Use Deslize Tático [Shift + C], Flashbang [Y] e Molotov [U] para dominar confrontos.',
  'Dica: Experimente a Ilha de Treinamento Livre e as Salas Personalizadas diretamente pelo lobby.',
  'Dica: Paredes de gelo bloqueiam disparos inimigos imediatamente durante trocas em campo aberto.',
  'Dica: Entre com sua conta Google ou e-mail para salvar skins, clã e ranking na nuvem.',
];

// Warm festive major/heroic progression (Hz)
const FESTIVE_CHORDS: { bass: number; notes: number[] }[] = [
  { bass: 65.41, notes: [261.63, 329.63, 392.0, 523.25] }, // C major
  { bass: 55.0, notes: [220.0, 261.63, 329.63, 440.0] }, // Am
  { bass: 87.31, notes: [174.61, 220.0, 261.63, 349.23] }, // F major
  { bass: 98.0, notes: [196.0, 246.94, 293.66, 392.0] }, // G major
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
  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  const [imageReady, setImageReady] = useState(false);
  const [progress, setProgress] = useState(18);
  const [tipIndex, setTipIndex] = useState(0);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);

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
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtxRef.current) {
        const ctx = new Ctx();
        const master = ctx.createGain();
        master.gain.value = audioMutedRef.current ? 0 : 0.22;
        master.connect(ctx.destination);
        audioCtxRef.current = ctx;
        masterGainRef.current = master;
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void unlockMobileAudioContext(ctx).then((ok) => {
          if (ok) setAudioUnlocked(true);
        });
      } else if (ctx.state === 'running') {
        setAudioUnlocked(true);
      }
      if (masterGainRef.current) {
        masterGainRef.current.gain.setTargetAtTime(
          audioMutedRef.current ? 0 : 0.22,
          ctx.currentTime,
          0.05,
        );
      }
      return ctx;
    } catch {
      return null;
    }
  }, []);

  const playFestivePad = useCallback((chordIdx: number) => {
    if (audioMutedRef.current) return;
    const ctx = audioCtxRef.current;
    const master = masterGainRef.current;
    if (!ctx || !master || ctx.state !== 'running') return;

    const chord = FESTIVE_CHORDS[chordIdx % FESTIVE_CHORDS.length];
    const now = ctx.currentTime;
    try {
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(chord.bass, now);
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.14, now + 0.4);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 3.4);
      sub.connect(subGain);
      subGain.connect(master);
      sub.start(now);
      sub.stop(now + 3.45);

      chord.notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === chord.notes.length - 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        g.gain.setValueAtTime(0.0001, now + idx * 0.08);
        g.gain.linearRampToValueAtTime(0.05, now + idx * 0.08 + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0006, now + 2.8);
        osc.connect(g);
        g.connect(master);
        osc.start(now + idx * 0.08);
        osc.stop(now + 2.9);
      });
    } catch {
      // ignore
    }
  }, []);

  // Gentle ambient holiday soundtrack loop once audio unlocks
  useEffect(() => {
    let chordStep = 0;
    const tryUnlock = () => {
      const ctx = ensureAudioReady();
      if (ctx && ctx.state === 'running') {
        setAudioUnlocked(true);
      }
    };
    window.addEventListener('pointerdown', tryUnlock, { passive: true });
    window.addEventListener('keydown', tryUnlock, { passive: true });
    tryUnlock();

    const interval = window.setInterval(() => {
      if (audioCtxRef.current?.state === 'running' && !audioMutedRef.current) {
        playFestivePad(chordStep++);
      }
    }, 3600);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pointerdown', tryUnlock);
      window.removeEventListener('keydown', tryUnlock);
      stopAudioEngine();
    };
  }, [ensureAudioReady, playFestivePad, stopAudioEngine]);

  const toggleAudioMute = () => {
    const next = !audioMuted;
    setAudioMuted(next);
    audioMutedRef.current = next;
    const ctx = ensureAudioReady();
    if (ctx && masterGainRef.current) {
      masterGainRef.current.gain.setTargetAtTime(next ? 0 : 0.22, ctx.currentTime, 0.04);
      if (!next && ctx.state === 'running') {
        playFestivePad(0);
      }
    }
  };

  // Fallback timer if image decode event is delayed
  useEffect(() => {
    const fallback = window.setTimeout(() => setImageReady(true), 600);
    return () => window.clearTimeout(fallback);
  }, []);

  // Smooth fast live progress ramp to 100%
  useEffect(() => {
    const iv = window.setInterval(() => {
      setProgress((prev) => {
        const cap = engineReady && imageReady ? 100 : engineReady ? 96 : 86;
        if (prev >= cap) return prev;
        return Math.min(cap, prev + (engineReady ? 14 : 6));
      });
    }, 45);
    return () => window.clearInterval(iv);
  }, [engineReady, imageReady]);

  // Rotate tactical tips
  useEffect(() => {
    const iv = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % LOADING_TIPS.length);
    }, 4500);
    return () => window.clearInterval(iv);
  }, []);

  const isReady = progress >= 100 && engineReady;

  const statusText =
    progress < 40
      ? 'Carregando terreno 3D de Bermuda e arenas 4v4…'
      : progress < 78
        ? 'Preparando heróis 3D, arsenal PBR e clima de Natal…'
        : progress < 100
          ? 'Sincronizando conta, clãs e salas personalizadas…'
          : 'Tudo pronto para entrar na batalha';

  return (
    <div className="fixed inset-0 z-40 bg-[#050a14] text-white flex flex-col justify-between overflow-hidden select-none">
      <ChristmasSunsetBackdrop
        intensity="full"
        showStringLights
        showGiftDrops
        scrimStrength="medium"
        onImageReady={() => setImageReady(true)}
      />

      {/* Top Navigation / Quick Actions Bar */}
      <header className="relative z-10 flex items-center justify-between gap-2 sm:gap-3 mhp-safe-top mhp-safe-x pt-7 pb-2 sm:px-8 sm:pt-7">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-200 font-semibold min-w-0">
          <span className="font-display font-bold tracking-wide text-white whitespace-nowrap">
            Mini Hero Pro
          </span>
          <span className="text-white/35" aria-hidden="true">·</span>
          <span className="text-amber-300/95 truncate">{APP_VERSION} · Edição Natal</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-slate-200 font-semibold shrink-0">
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
              className="h-9 px-2.5 rounded-lg bg-[#08101f]/88 border border-white/15 hover:border-sky-400/60 text-xs font-bold text-slate-200 hover:text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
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
            className="h-9 px-2.5 sm:px-3 rounded-lg bg-[#08101f]/88 border border-white/15 hover:border-amber-400/70 text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            title={audioMuted ? 'Ativar áudio natalino' : 'Silenciar áudio'}
          >
            {audioMuted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-300" />
            )}
            <span className="hidden md:inline">
              {audioMuted ? 'Áudio Off' : audioUnlocked ? 'Som Natal' : 'Ativar Som'}
            </span>
          </button>

          {onOpenWebsite && (
            <button
              type="button"
              onClick={() => {
                stopAudioEngine();
                onOpenWebsite();
              }}
              className="h-9 px-2.5 sm:px-3 rounded-lg bg-[#08101f]/88 border border-white/15 hover:border-amber-400/70 text-xs font-bold text-slate-200 hover:text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              title="Abrir site oficial e download Beta Android/iOS"
            >
              <Globe className="w-4 h-4 text-amber-400" />
              <span className="hidden md:inline">Site Beta</span>
            </button>
          )}

          <span className="hidden lg:inline-flex items-center gap-1.5 text-emerald-300 whitespace-nowrap">
            <Wifi className="w-3.5 h-3.5" />
            {mpConnected ? `${onlineCount} online` : 'Modo Local'}
          </span>

          <span className="hidden sm:inline-flex items-center gap-1.5 text-slate-100 whitespace-nowrap">
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            <span className={hasElitePass ? 'elite-pass-name font-bold' : ''}>{playerName}</span>
            {playerId && (
              <span className="hidden xl:inline font-mono-num text-[11px] text-sky-300">{playerId}</span>
            )}
          </span>
        </div>
      </header>

      {/* Center Compact Entry Auth Card (Positioned cleanly so the sunset battle art shines) */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-end sm:justify-center text-center px-4 overflow-y-auto py-2">
        <div className="max-w-md w-full flex flex-col items-center mt-auto sm:my-auto">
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

          <div className="mt-2 text-[11px] sm:text-xs text-slate-200/90 font-medium drop-shadow">
            Battle Royale {TOTAL_MATCH_PLAYERS}P · 5 Arenas 4v4 · Ilha de Treino · Salas X1
          </div>
        </div>
      </main>

      {/* Bottom Animated Christmas Loading Bar Dock */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-5 sm:px-10 sm:pb-7">
        <div className="max-w-2xl mx-auto rounded-2xl bg-[#070d1a]/94 border border-amber-400/35 px-4 py-3 sm:px-6 sm:py-4 shadow-[0_12px_40px_rgba(0,0,0,0.65)]">
          <ChristmasProgressBar
            progress={progress}
            label={isReady ? 'PRONTO PARA BATALHA' : 'CARREGANDO…'}
            sublabel={statusText}
            rightText={`${progress}%`}
            tip={LOADING_TIPS[tipIndex]}
          />
        </div>
      </footer>
    </div>
  );
};
