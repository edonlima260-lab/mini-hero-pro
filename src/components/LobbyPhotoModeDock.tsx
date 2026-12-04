import React from 'react';
import {
  Camera,
  Eye,
  RotateCcw,
  RotateCw,
  Snowflake,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface LobbyPhotoModeDockProps {
  christmasEnabled: boolean;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCamera: () => void;
  onTriggerPose: () => void;
  onToggleChristmas: () => void;
  onCapturePhoto: () => void;
  onExitPhotoMode: () => void;
  onUiClick: () => void;
}

export const LobbyPhotoModeDock: React.FC<LobbyPhotoModeDockProps> = ({
  christmasEnabled,
  onRotateLeft,
  onRotateRight,
  onZoomIn,
  onZoomOut,
  onResetCamera,
  onTriggerPose,
  onToggleChristmas,
  onCapturePhoto,
  onExitPhotoMode,
  onUiClick,
}) => {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex flex-col items-center gap-2 px-3">
      <div className="pointer-events-auto text-[11px] font-semibold text-slate-200 bg-[#070d18]/85 border border-white/15 px-3 py-1 rounded-lg">
        Modo Foto · Arraste para girar em 360° ou use a roda do mouse para zoom
      </div>

      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-xl bg-[#09101d]/94 border border-white/15 shadow-2xl max-w-[96vw]">
        <button
          type="button"
          onClick={() => {
            onUiClick();
            onRotateLeft();
          }}
          title="Girar para a esquerda"
          className="h-10 px-3 rounded-lg bg-white/5 hover:bg-white/15 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4 text-amber-300" />
          <span className="hidden sm:inline">Girar</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onUiClick();
            onRotateRight();
          }}
          title="Girar para a direita"
          className="h-10 px-3 rounded-lg bg-white/5 hover:bg-white/15 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <RotateCw className="w-4 h-4 text-amber-300" />
        </button>

        <button
          type="button"
          onClick={() => {
            onUiClick();
            onZoomIn();
          }}
          title="Aproximar câmera"
          className="h-10 px-3 rounded-lg bg-white/5 hover:bg-white/15 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <ZoomIn className="w-4 h-4 text-sky-300" />
          <span className="hidden md:inline">Zoom +</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onUiClick();
            onZoomOut();
          }}
          title="Afastar câmera"
          className="h-10 px-3 rounded-lg bg-white/5 hover:bg-white/15 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <ZoomOut className="w-4 h-4 text-sky-300" />
          <span className="hidden md:inline">Zoom -</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onUiClick();
            onTriggerPose();
          }}
          title="Executar pose do herói"
          className="h-10 px-3 rounded-lg bg-white/5 hover:bg-white/15 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <Sparkles className="w-4 h-4 text-amber-300" />
          <span className="hidden sm:inline">Pose</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onUiClick();
            onToggleChristmas();
          }}
          title="Alternar clima natalino no Hangar 3D"
          className={`h-10 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
            christmasEnabled
              ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
              : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
          }`}
        >
          <Snowflake className="w-4 h-4" />
          <span className="hidden sm:inline">{christmasEnabled ? 'Natal ON' : 'Natal OFF'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onUiClick();
            onResetCamera();
          }}
          title="Resetar câmera"
          className="h-10 px-3 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
        >
          Resetar
        </button>

        <button
          type="button"
          onClick={() => {
            onUiClick();
            onCapturePhoto();
          }}
          title="Salvar foto PNG do seu personagem"
          className="h-10 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <Camera className="w-4 h-4" />
          <span>Salvar Foto</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onUiClick();
            onExitPhotoMode();
          }}
          title="Mostrar menus do Lobby (Esc)"
          className="h-10 px-3.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <Eye className="w-4 h-4" />
          <span>Mostrar HUD</span>
        </button>
      </div>
    </div>
  );
};
