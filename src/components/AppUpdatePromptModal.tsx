import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  HardDriveDownload,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  type AppUpdateProgress,
  type AppUpdateState,
  applyPermittedAppUpdate,
  dismissAppUpdatePrompt,
  getFallbackHighlights,
} from '../game/pwaUpdater';
import { AnimatedGameLogo } from './AnimatedGameLogo';

interface AppUpdatePromptModalProps {
  updateState: AppUpdateState;
  inActiveMatch: boolean;
  onUpdateReadyToStart?: () => void;
}

function formatBytesMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.1 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 0.1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${mb.toFixed(1)} MB`;
}

export const AppUpdatePromptModal: React.FC<AppUpdatePromptModalProps> = ({
  updateState,
  inActiveMatch,
  onUpdateReadyToStart,
}) => {
  const [updating, setUpdating] = useState(false);
  const [progress, setProgress] = useState<AppUpdateProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Never interrupt an active firefight — queue modal until lobby / entry screen
  if (inActiveMatch) return null;
  if (!updateState.updateAvailable || !updateState.promptOpen) return null;

  const targetVersion =
    updateState.manifest?.appVersion || updateState.latestVersion || 'Nova Versão';
  const releaseTitle =
    updateState.manifest?.releaseTitle || `Atualização Oficial ${targetVersion}`;
  const releaseSummary =
    updateState.manifest?.releaseSummary ||
    'Novos arquivos, melhorias de estabilidade e recursos implementados estão prontos para serem carregados no seu aplicativo.';
  const highlights =
    updateState.manifest?.highlights && updateState.manifest.highlights.length > 0
      ? updateState.manifest.highlights.slice(0, 4)
      : getFallbackHighlights().slice(0, 4);
  const totalBytes = updateState.manifest?.totalBytes ?? 1_250_000;
  const filesCount = updateState.manifest?.files?.length ?? 6;

  const handleAllowUpdate = async () => {
    if (updating) return;
    setErrorMsg(null);
    setUpdating(true);
    try {
      await applyPermittedAppUpdate((next) => {
        setProgress(next);
      });
      setUpdating(false);
      onUpdateReadyToStart?.();
    } catch (err) {
      setUpdating(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir o download dos novos arquivos. Tente novamente.',
      );
    }
  };

  return (
    <div className="fixed inset-0 z-[140] bg-slate-950/92 flex items-center justify-center p-4 pointer-events-auto">
      <div className="w-full max-w-lg rounded-2xl bg-[#0b1322] border border-amber-400/45 shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100">
        {/* Header */}
        <div className="relative px-5 py-4 bg-gradient-to-r from-[#131f36] via-[#0f182a] to-[#131f36] border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center text-amber-300 shrink-0">
              <HardDriveDownload className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300">
                <Sparkles className="w-3 h-3" />
                <span>
                  {updateState.isStandaloneApp
                    ? 'Atualização do App Instalado'
                    : 'Nova Atualização Disponível'}
                </span>
              </div>
              <h2 className="font-display text-base sm:text-lg font-black text-white truncate">
                {releaseTitle}
              </h2>
            </div>
          </div>

          {!updating && (
            <button
              type="button"
              onClick={dismissAppUpdatePrompt}
              className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer transition-colors shrink-0"
              title="Atualizar depois"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[80dvh] overflow-y-auto">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/90 border border-white/10 px-3.5 py-2.5">
            <AnimatedGameLogo variant="header" />
            <div className="text-right font-mono-num">
              <div className="text-[11px] text-slate-400">
                Atual <span className="text-slate-200 font-bold">{updateState.currentVersion}</span>
              </div>
              <div className="text-xs font-extrabold text-emerald-300">
                Nova {targetVersion} · {filesCount} arquivos ({formatBytesMb(totalBytes)})
              </div>
            </div>
          </div>

          {!updating ? (
            <>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {releaseSummary}
              </p>

              <div className="rounded-xl bg-slate-900/75 border border-white/10 p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <FileCode2 className="w-3.5 h-3.5" />
                  Novidades e arquivos implementados nesta versão
                </div>
                <ul className="space-y-1.5 text-xs text-slate-200">
                  {highlights.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3.5 py-2.5 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 px-3.5 py-2.5 text-[11px] text-emerald-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Ao permitir, os novos arquivos serão carregados e o jogo iniciará normalmente sem perder sua conta ou progresso.
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleAllowUpdate()}
                  className="flex-1 h-12 px-5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:from-amber-200 hover:to-amber-400 active:scale-[0.99] text-slate-950 font-display font-black text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_28px_rgba(251,191,36,0.45)] cursor-pointer transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>Permitir Atualização &amp; Iniciar Jogo</span>
                </button>
                <button
                  type="button"
                  onClick={dismissAppUpdatePrompt}
                  className="h-12 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-300 hover:text-white font-bold text-xs cursor-pointer transition-colors"
                >
                  Depois
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-4 py-2">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/45 flex items-center justify-center text-sky-300 shrink-0">
                  {progress?.stage === 'reloading' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-display font-extrabold text-white truncate">
                    {progress?.currentFileLabel || 'Iniciando carregamento dos arquivos…'}
                  </div>
                  <div className="text-xs text-slate-400 font-mono-num mt-0.5">
                    Arquivos: {progress?.completedFiles ?? 0}/{progress?.totalFiles ?? filesCount} ·{' '}
                    {formatBytesMb(progress?.downloadedBytes ?? 0)} /{' '}
                    {formatBytesMb(progress?.totalBytes ?? totalBytes)}
                  </div>
                </div>
                <div className="font-mono-num text-lg font-black text-amber-300 shrink-0">
                  {progress?.percent ?? 8}%
                </div>
              </div>

              <div className="h-3 rounded-full bg-slate-950 border border-white/15 overflow-hidden">
                <div
                  className="mhp-bar-shimmer h-full bg-gradient-to-r from-amber-400 via-emerald-400 to-sky-400 transition-all duration-200"
                  style={{ width: `${Math.max(6, progress?.percent ?? 8)}%` }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-[10px] font-bold uppercase tracking-wider">
                <div
                  className={`rounded-lg px-2.5 py-2 border flex items-center gap-1.5 ${
                    progress && progress.percent >= 12
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                      : 'bg-slate-900/70 border-white/10 text-slate-400'
                  }`}
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>1. Baixando</span>
                </div>
                <div
                  className={`rounded-lg px-2.5 py-2 border flex items-center gap-1.5 ${
                    progress && progress.percent >= 85
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                      : 'bg-slate-900/70 border-white/10 text-slate-400'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>2. Aplicando</span>
                </div>
                <div
                  className={`rounded-lg px-2.5 py-2 border flex items-center gap-1.5 ${
                    progress && progress.percent >= 98
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                      : 'bg-slate-900/70 border-white/10 text-slate-400'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>3. Iniciando</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
