import React, { useMemo } from 'react';
import { Cpu, Eye, Gauge, Sparkles, Sun, Wifi, Zap } from 'lucide-react';
import {
  GRAPHICS_PRESETS,
  GraphicsPresetConfig,
  PARTICLE_DENSITY_OPTIONS,
  RENDER_DISTANCE_OPTIONS,
  resolveGraphicsPreset,
} from '../game/constants';
import { detectDeviceHardwareProfile } from '../game/engineCore';
import { LoadoutConfig } from '../game/types';

interface GraphicsSettingsProps {
  loadout: LoadoutConfig;
  onUpdateLoadout: (next: LoadoutConfig) => void;
  onUiClick: () => void;
}

const RENDER_QUALITY_LABELS: readonly string[] = ['Ultra Leve', 'Médio', 'Alto', 'Ultra'];
const FPS_TARGET_OPTIONS: readonly { value: 60 | 90 | 120 | 144; label: string; sub: string }[] = [
  { value: 60, label: '60 FPS', sub: 'Econômico' },
  { value: 90, label: '90 FPS', sub: 'Mobile Pro' },
  { value: 120, label: '120 FPS', sub: 'Competitivo' },
  { value: 144, label: '144 FPS', sub: 'PC Ultra' },
];
const GRASS_DENSITY_OPTS: { value: 0 | 1 | 2; label: string; detail: string }[] = [
  { value: 0, label: 'Desligado', detail: '+FPS Máximo' },
  { value: 1, label: 'Leve', detail: 'Equilibrado' },
  { value: 2, label: 'Alto 3D', detail: 'Imersivo' },
];

export const GraphicsSettings: React.FC<GraphicsSettingsProps> = ({
  loadout,
  onUpdateLoadout,
  onUiClick,
}) => {
  const activePreset = resolveGraphicsPreset(loadout);
  const hwProfile = useMemo(() => detectDeviceHardwareProfile(), []);

  const applyPreset = (preset: GraphicsPresetConfig) => {
    onUiClick();
    onUpdateLoadout({
      ...loadout,
      gfxPreset: preset.id,
      q: preset.q,
      vd: preset.vd,
      particleDensity: preset.particleDensity,
      sh: preset.sh,
      targetFps: preset.targetFps,
      grassDensity: preset.grassDensity ?? loadout.grassDensity,
      unityPostProcess: preset.unityPostProcess,
      unityBloom: preset.unityBloom,
      unityReflections: preset.unityReflections,
      dynamicRes: true,
      autoFpsOptimize: true,
    });
  };

  const applyCustomPatch = (patch: Partial<LoadoutConfig>) => {
    onUiClick();
    const merged: LoadoutConfig = { ...loadout, ...patch };
    merged.gfxPreset = resolveGraphicsPreset(merged);
    onUpdateLoadout(merged);
  };

  const applySmartAutoOptimize = () => {
    if (hwProfile.tier === 'ultra_light') {
      applyCustomPatch({
        q: 0,
        vd: 0,
        particleDensity: 0,
        sh: false,
        targetFps: 120,
        grassDensity: 0,
        unityPostProcess: false,
        unityBloom: false,
        unityReflections: false,
        dynamicRes: true,
        autoFpsOptimize: true,
        maxGraphics: false,
      });
      return;
    }
    if (hwProfile.tier === 'mobile_mid') {
      applyCustomPatch({
        q: 1,
        vd: 0,
        particleDensity: 1,
        sh: false,
        targetFps: 120,
        grassDensity: 0,
        unityPostProcess: false,
        unityBloom: false,
        unityReflections: true,
        dynamicRes: true,
        autoFpsOptimize: true,
        maxGraphics: false,
      });
      return;
    }
    if (hwProfile.tier === 'mobile_high') {
      applyCustomPatch({
        q: 2,
        vd: 1,
        particleDensity: 1,
        sh: false,
        targetFps: 120,
        grassDensity: 1,
        unityPostProcess: false,
        unityBloom: false,
        unityReflections: true,
        dynamicRes: true,
        autoFpsOptimize: true,
        maxGraphics: true,
      });
      return;
    }
    if (hwProfile.tier === 'pc_mid') {
      applyCustomPatch({
        q: 2,
        vd: 1,
        particleDensity: 2,
        sh: true,
        targetFps: 120,
        grassDensity: 1,
        unityPostProcess: true,
        unityBloom: true,
        unityReflections: true,
        dynamicRes: true,
        autoFpsOptimize: true,
        maxGraphics: true,
      });
      return;
    }
    applyCustomPatch({
      q: 3,
      vd: 2,
      particleDensity: 2,
      sh: true,
      targetFps: 144,
      grassDensity: 2,
      unityPostProcess: true,
      unityBloom: true,
      unityReflections: true,
      dynamicRes: true,
      autoFpsOptimize: true,
      maxGraphics: true,
    });
  };

  return (
    <div className="space-y-4">
      {/* Smart Auto-Optimizer + Ping Anti-Lag Card */}
      <div className="aaa-glass-hud rounded-lg p-3.5 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-display font-bold tracking-wide text-white flex flex-wrap items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Motor Turbo FPS + Ping Ultra-Baixo</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-mono-num text-emerald-200">
                <Cpu className="w-3 h-3" />
                {hwProfile.tierLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-300/90 mt-1 leading-snug">
              Ajusta automaticamente resolução dinâmica, sombras, LOD e pacotes compactos de rede para rodar liso em qualquer Android, iOS ou PC.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={applySmartAutoOptimize}
              className="h-10 px-3.5 rounded-md bg-gradient-to-r from-emerald-500/25 via-cyan-500/25 to-amber-500/25 hover:from-emerald-500/35 hover:to-amber-500/35 border border-emerald-400/50 text-xs font-bold text-white whitespace-nowrap cursor-pointer transition-colors"
            >
              Auto-Otimizar
            </button>
            <button
              type="button"
              onClick={() => applyPreset(GRAPHICS_PRESETS[0])}
              className="h-10 px-3.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-cyan-400/40 text-xs font-bold text-cyan-200 whitespace-nowrap cursor-pointer transition-colors"
            >
              Super Leve
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10 text-[10px] text-slate-300 font-mono-num">
          <span className="inline-flex items-center gap-1 text-emerald-300">
            <Wifi className="w-3 h-3" />
            Netcode Micro-Frame (-78% dados · Ping Instantâneo)
          </span>
          <span className="text-slate-400">Anti-Bufferbloat Ativo</span>
          <span className="text-slate-400">Zero-Copy Mobile GPU</span>
        </div>
      </div>

      {/* Presets */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Modo Gráfico</span>
          </div>
          {activePreset === 'custom' && (
            <span className="text-[11px] font-semibold text-sky-300 bg-sky-500/15 border border-sky-400/30 px-2 py-0.5 rounded">
              Personalizado
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {GRAPHICS_PRESETS.map((preset) => {
            const selected = activePreset === preset.id;
            const particleMeta = PARTICLE_DENSITY_OPTIONS.find((p) => p.value === preset.particleDensity);
            const distMeta = RENDER_DISTANCE_OPTIONS.find((d) => d.value === preset.vd);
            return (
              <button
                key={preset.id}
                onClick={() => applyPreset(preset)}
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer flex flex-col gap-1.5 ${
                  selected
                    ? preset.id === 'ultra_light' || preset.id === 'ultra_fps'
                      ? 'bg-emerald-500/15 border-emerald-400 text-white'
                      : preset.id === 'ultra_4k_120'
                        ? 'bg-cyan-500/15 border-cyan-400 text-white'
                        : 'bg-amber-400/15 border-amber-400 text-white'
                    : preset.id === 'ultra_light'
                      ? 'bg-slate-950/85 border-emerald-400/35 text-slate-200 hover:border-emerald-400/75 hover:text-white'
                      : 'bg-slate-950/80 border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm tracking-wide">
                    {preset.label}
                  </span>
                  {selected ? (
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                        preset.id === 'ultra_light' || preset.id === 'ultra_fps'
                          ? 'text-emerald-300'
                          : preset.id === 'ultra_4k_120'
                            ? 'text-cyan-300'
                            : 'text-amber-300'
                      }`}
                    >
                      Ativo
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono-num text-slate-400 shrink-0">
                      {preset.targetFps} FPS
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">{preset.summary}</p>
                <div className="mt-auto pt-1.5 border-t border-white/10 flex items-center justify-between text-[11px] font-mono-num text-slate-300">
                  <span>Part. {particleMeta?.detail}</span>
                  <span>{distMeta?.detail}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Granular Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* FPS Target Selector */}
        <div className="sm:col-span-2 bg-slate-950/70 border border-emerald-400/25 rounded-lg p-3 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Meta de Taxa de Quadros (FPS)</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Ajusta o orçamento de quadro em tempo real para rodar liso de 60Hz até 144Hz sem engasgos.
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {FPS_TARGET_OPTIONS.map((opt) => {
              const active = (loadout.targetFps ?? 120) === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => applyCustomPatch({ targetFps: opt.value })}
                  className={`py-2 px-3 rounded-md border text-center transition-colors cursor-pointer ${
                    active
                      ? opt.value >= 120
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-amber-400/20 border-amber-400 text-amber-200'
                      : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-bold font-mono-num whitespace-nowrap">{opt.label}</div>
                  <div className="text-[10px] text-slate-400">{opt.sub}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Particle Density */}
        <div className="bg-slate-950/70 border border-white/10 rounded-lg p-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-2">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              Densidade das Partículas
            </span>
            <span className="font-mono-num text-amber-300">
              {PARTICLE_DENSITY_OPTIONS.find((o) => o.value === loadout.particleDensity)?.detail}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {PARTICLE_DENSITY_OPTIONS.map((opt) => {
              const active = loadout.particleDensity === opt.value;
              return (
                <button
                  key={opt.value}
                  onClick={() => applyCustomPatch({ particleDensity: opt.value })}
                  className={`px-2 py-1.5 rounded-md border text-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                      : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-semibold whitespace-nowrap">{opt.label}</div>
                  <div className="text-[10px] font-mono-num text-slate-400">{opt.detail}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Render Distance */}
        <div className="bg-slate-950/70 border border-white/10 rounded-lg p-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-2">
            <span className="flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              Distância de Renderização
            </span>
            <span className="font-mono-num text-sky-300">
              {RENDER_DISTANCE_OPTIONS.find((o) => o.value === loadout.vd)?.detail}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {RENDER_DISTANCE_OPTIONS.map((opt) => {
              const active = loadout.vd === opt.value;
              return (
                <button
                  key={opt.value}
                  onClick={() => applyCustomPatch({ vd: opt.value })}
                  className={`px-2 py-1.5 rounded-md border text-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-400/20 border-sky-400 text-sky-200'
                      : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-semibold whitespace-nowrap">{opt.label}</div>
                  <div className="text-[10px] font-mono-num text-slate-400">{opt.detail}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Resolution Quality */}
        <div className="bg-slate-950/70 border border-white/10 rounded-lg p-3">
          <div className="text-xs font-semibold text-slate-300 mb-2">Qualidade de Renderização</div>
          <div className="grid grid-cols-4 gap-1.5">
            {RENDER_QUALITY_LABELS.map((label, i) => (
              <button
                key={label}
                onClick={() => applyCustomPatch({ q: i as 0 | 1 | 2 | 3 })}
                className={`px-2 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  loadout.q === i
                    ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                    : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Shadows */}
        <div className="bg-slate-950/70 border border-white/10 rounded-lg p-3 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              Sombras Dinâmicas
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {loadout.q < 2 ? 'Requer Qualidade Alto ou Ultra' : 'Ativa sombras em tempo real no mapa'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => applyCustomPatch({ sh: !loadout.sh })}
            className={`min-h-[40px] px-3 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              loadout.sh
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-slate-900/90 border-white/10 text-slate-400'
            }`}
          >
            {loadout.sh ? 'Ligadas' : 'Desligadas'}
          </button>
        </div>

        {/* Dynamic Resolution Auto-FPS */}
        <div className="bg-slate-950/70 border border-emerald-400/25 rounded-lg p-3 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Resolução Dinâmica (Auto-FPS)</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Ajusta a escala 3D em tempo real para eliminar quedas de FPS e travamentos.
            </div>
          </div>
          <button
            type="button"
            onClick={() => applyCustomPatch({ dynamicRes: !(loadout.dynamicRes ?? true) })}
            className={`min-h-[40px] px-3 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              (loadout.dynamicRes ?? true)
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-slate-900/90 border-white/10 text-slate-400'
            }`}
          >
            {(loadout.dynamicRes ?? true) ? 'Ativada' : 'Desativada'}
          </button>
        </div>

        {/* Unreal Engine 5 + GTA 6 Ultra-Realismo — PBR · Reflexo Molhado · 120 FPS */}
        <div className="sm:col-span-2 bg-slate-950/80 border border-cyan-400/35 rounded-lg p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>Unreal Engine 5 Avançada (PBR Físico · Reflexos · 120 FPS)</span>
              </div>
              <div className="text-[10px] font-mono-num text-cyan-300/90 mt-0.5">
                ACES Filmic · Asfalto Molhado · Vida Costeira · Shaders Pré-Compilados · Auto-FPS
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                applyCustomPatch({
                  q: 3,
                  vd: 2,
                  particleDensity: 3,
                  sh: true,
                  targetFps: 120,
                  grassDensity: 2,
                  unityPostProcess: true,
                  unityBloom: true,
                  unityReflections: true,
                  dynamicRes: true,
                })
              }
              className="px-2.5 py-1.5 rounded-md bg-gradient-to-r from-cyan-500/25 to-amber-500/25 hover:from-cyan-500/35 hover:to-amber-500/35 border border-cyan-300/50 text-[11px] font-bold text-cyan-100 whitespace-nowrap cursor-pointer transition-colors"
            >
              Ativar Engine Máxima
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => applyCustomPatch({ unityPostProcess: !(loadout.unityPostProcess ?? true) })}
              className={`px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                (loadout.unityPostProcess ?? true)
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                  : 'bg-slate-900/90 border-white/10 text-slate-400'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Volume Stack 6.0</span>
                <span className="text-[10px] font-bold uppercase">
                  {(loadout.unityPostProcess ?? true) ? 'Ativo' : 'Off'}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Cavity AO, Rain Lens, Clima &amp; Impacto</div>
            </button>
            <button
              type="button"
              onClick={() => applyCustomPatch({ unityBloom: !(loadout.unityBloom ?? (loadout.q >= 2)) })}
              className={`px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                (loadout.unityBloom ?? (loadout.q >= 2))
                  ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                  : 'bg-slate-900/90 border-white/10 text-slate-400'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Bloom HDRP AgX</span>
                <span className="text-[10px] font-bold uppercase">
                  {(loadout.unityBloom ?? (loadout.q >= 2)) ? 'Ativo' : 'Off'}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Halation seletivo no Lobby, tiros e sol</div>
            </button>
            <button
              type="button"
              onClick={() => applyCustomPatch({ unityReflections: !(loadout.unityReflections ?? true) })}
              className={`px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                (loadout.unityReflections ?? true)
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                  : 'bg-slate-900/90 border-white/10 text-slate-400'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>IBL 4-Painéis &amp; 2K</span>
                <span className="text-[10px] font-bold uppercase">
                  {(loadout.unityReflections ?? true) ? 'Ativo' : 'Off'}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Reflexo físico + Sombras 2K sem tremor</div>
            </button>
          </div>
        </div>

        {/* 3D Grass & Bush Density */}
        <div className="sm:col-span-2 bg-slate-950/70 border border-white/10 rounded-lg p-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-2">
            <span>Grama &amp; Matos 3D no Mapa</span>
            <span className="font-mono-num text-emerald-300">
              {GRASS_DENSITY_OPTS.find((o) => o.value === (loadout.grassDensity ?? 2))?.label}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {GRASS_DENSITY_OPTS.map((opt) => {
              const active = (loadout.grassDensity ?? 2) === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => applyCustomPatch({ grassDensity: opt.value })}
                  className={`px-3 py-2 rounded-md border text-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-semibold whitespace-nowrap">{opt.label}</div>
                  <div className="text-[10px] font-mono-num text-slate-400">{opt.detail}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

