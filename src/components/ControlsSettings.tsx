import React, { useEffect, useState } from 'react';
import { Camera, Compass, Crosshair, Eye, Gauge, Keyboard, RotateCcw, Smartphone, Sun } from 'lucide-react';
import {
  DEFAULT_KEYBINDS,
  DEFAULT_LOADOUT,
  KEYBIND_ACTIONS,
  RESERVED_KEYS,
  formatKeyLabel,
} from '../game/constants';
import { GyroController } from '../game/gyroControls';
import { GyroMode, KeybindAction, LoadoutConfig, ScopeSensitivityMap } from '../game/types';

interface ControlsSettingsProps {
  loadout: LoadoutConfig;
  onUpdateLoadout: (next: LoadoutConfig) => void;
  onUiClick: () => void;
}

export const ControlsSettings: React.FC<ControlsSettingsProps> = ({
  loadout,
  onUpdateLoadout,
  onUiClick,
}) => {
  const [listeningAction, setListeningAction] = useState<KeybindAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [gyroStatus, setGyroStatus] = useState<string | null>(null);

  const scopeSens: ScopeSensitivityMap = loadout.scopeSens ?? {
    redDot: 0.9,
    scope2x: 0.72,
    scope4x: 0.48,
    scope8x: 0.28,
  };
  const gyroMode: GyroMode = loadout.gyroMode ?? 'off';
  const gyroSens = loadout.gyroSens ?? 1.0;
  const gyroInvertY = Boolean(loadout.gyroInvertY);
  const aimAssistStrength = loadout.aimAssistStrength ?? 55;
  const dynamicTimeOfDay = loadout.dynamicTimeOfDay !== false;
  const autoFpsOptimize = loadout.autoFpsOptimize !== false;

  useEffect(() => {
    if (!listeningAction) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const key = e.key.toLowerCase();
      if (key === 'escape') {
        setListeningAction(null);
        setNotice(null);
        return;
      }

      if (key === 'dead' || key === 'unidentified' || key === 'meta' || key === 'os') {
        return;
      }

      if (RESERVED_KEYS.has(key)) {
        setNotice(`A tecla "${formatKeyLabel(key)}" é reservada para movimentação ou menu.`);
        setListeningAction(null);
        return;
      }

      const currentAction = listeningAction;
      const previousKey = loadout.keybinds[currentAction];
      const nextKeybinds = { ...loadout.keybinds };

      // Check if another remappable action uses this key -> swap cleanly
      const conflictAction = (Object.keys(nextKeybinds) as KeybindAction[]).find(
        (act) => act !== currentAction && nextKeybinds[act] === key,
      );

      if (conflictAction) {
        nextKeybinds[conflictAction] = previousKey;
        const conflictMeta = KEYBIND_ACTIONS.find((m) => m.action === conflictAction);
        const currentMeta = KEYBIND_ACTIONS.find((m) => m.action === currentAction);
        setNotice(
          `Tecla "${formatKeyLabel(key)}" atribuída a ${currentMeta?.label}; ${conflictMeta?.label} recebeu "${formatKeyLabel(previousKey)}".`,
        );
      } else {
        setNotice(null);
      }

      nextKeybinds[currentAction] = key;
      onUiClick();
      onUpdateLoadout({ ...loadout, keybinds: nextKeybinds });
      setListeningAction(null);
    };

    const handlePointerCancel = () => {
      setListeningAction(null);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('pointerdown', handlePointerCancel);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('pointerdown', handlePointerCancel);
    };
  }, [listeningAction, loadout, onUpdateLoadout, onUiClick]);

  const adjustSens = (field: 'sensFirstPerson' | 'sensThirdPerson', value: number) => {
    const clamped = Math.round(Math.max(0.3, Math.min(3.0, value)) * 10) / 10;
    onUpdateLoadout({
      ...loadout,
      [field]: clamped,
      sens: field === 'sensThirdPerson' ? clamped : loadout.sens,
    });
  };

  const adjustScopeSens = (key: keyof ScopeSensitivityMap, value: number) => {
    const clamped = Math.round(Math.max(0.15, Math.min(2.0, value)) * 100) / 100;
    onUpdateLoadout({
      ...loadout,
      scopeSens: {
        ...scopeSens,
        [key]: clamped,
      },
    });
  };

  const handleSelectGyroMode = async (mode: GyroMode) => {
    onUiClick();
    if (mode !== 'off') {
      const probe = new GyroController();
      const granted = await probe.requestPermission();
      probe.dispose();
      if (!granted) {
        setGyroStatus('Permissão de giroscópio negada ou sensor indisponível neste dispositivo.');
        return;
      }
      setGyroStatus(
        mode === 'always'
          ? 'Giroscópio ativo em tempo integral — incline o aparelho para mirar!'
          : 'Giroscópio ativo apenas ao abrir a mira (ADS/Luneta).',
      );
    } else {
      setGyroStatus('Giroscópio desativado.');
    }
    onUpdateLoadout({ ...loadout, gyroMode: mode });
  };

  const resetDefaults = () => {
    onUiClick();
    setListeningAction(null);
    setNotice('Controles, miras e giroscópio restaurados para o padrão.');
    onUpdateLoadout({
      ...loadout,
      sens: 1,
      sensFirstPerson: 1,
      sensThirdPerson: 1,
      scopeSens: { ...(DEFAULT_LOADOUT.scopeSens ?? { redDot: 0.9, scope2x: 0.72, scope4x: 0.48, scope8x: 0.28 }) },
      gyroMode: 'off',
      gyroSens: 1.0,
      gyroInvertY: false,
      aimAssistStrength: 55,
      dynamicTimeOfDay: true,
      autoFpsOptimize: true,
      keybinds: { ...DEFAULT_KEYBINDS },
    });
  };

  return (
    <div className="space-y-5">
      {/* Separate 1st and 3rd Person Camera Sensitivities */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Sensibilidade da Câmera</span>
          </div>
          <button
            onClick={resetDefaults}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-white/10 bg-slate-950/80 hover:border-white/25 text-xs font-semibold text-slate-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Restaurar Padrões</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* 1st Person Sensitivity */}
          <div className="bg-slate-950/75 border border-white/10 rounded-lg p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Câmera 1ª Pessoa</span>
                </div>
                <div className="text-[11px] text-slate-400">Visão FPS e mira com luneta</div>
              </div>
              <span className="font-mono-num text-sm font-bold text-sky-300 bg-sky-500/15 border border-sky-400/30 px-2 py-0.5 rounded">
                {loadout.sensFirstPerson.toFixed(1)}x
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  onUiClick();
                  adjustSens('sensFirstPerson', loadout.sensFirstPerson - 0.1);
                }}
                className="w-7 h-7 rounded border border-white/10 bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-sm cursor-pointer shrink-0"
                aria-label="Diminuir sensibilidade 1ª pessoa"
              >
                -
              </button>
              <input
                type="range"
                min={0.3}
                max={3.0}
                step={0.1}
                value={loadout.sensFirstPerson}
                onChange={(e) => adjustSens('sensFirstPerson', Number(e.target.value))}
                className="w-full accent-sky-400 cursor-pointer"
              />
              <button
                onClick={() => {
                  onUiClick();
                  adjustSens('sensFirstPerson', loadout.sensFirstPerson + 0.1);
                }}
                className="w-7 h-7 rounded border border-white/10 bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-sm cursor-pointer shrink-0"
                aria-label="Aumentar sensibilidade 1ª pessoa"
              >
                +
              </button>
            </div>
          </div>

          {/* 3rd Person Sensitivity */}
          <div className="bg-slate-950/75 border border-white/10 rounded-lg p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Câmera 3ª Pessoa</span>
                </div>
                <div className="text-[11px] text-slate-400">Visão sobre o ombro, ampla e veículos</div>
              </div>
              <span className="font-mono-num text-sm font-bold text-amber-300 bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 rounded">
                {loadout.sensThirdPerson.toFixed(1)}x
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  onUiClick();
                  adjustSens('sensThirdPerson', loadout.sensThirdPerson - 0.1);
                }}
                className="w-7 h-7 rounded border border-white/10 bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-sm cursor-pointer shrink-0"
                aria-label="Diminuir sensibilidade 3ª pessoa"
              >
                -
              </button>
              <input
                type="range"
                min={0.3}
                max={3.0}
                step={0.1}
                value={loadout.sensThirdPerson}
                onChange={(e) => adjustSens('sensThirdPerson', Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <button
                onClick={() => {
                  onUiClick();
                  adjustSens('sensThirdPerson', loadout.sensThirdPerson + 0.1);
                }}
                className="w-7 h-7 rounded border border-white/10 bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-sm cursor-pointer shrink-0"
                aria-label="Aumentar sensibilidade 3ª pessoa"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Per-Scope Sensitivity */}
      <div className="bg-slate-950/75 border border-white/10 rounded-lg p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <Crosshair className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Sensibilidade por Mira (ADS)</span>
          </div>
          <span className="text-[11px] text-slate-400">Multiplicador fino por zoom</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {([
            ['redDot', 'Red Dot / Ferro (1x)', 'text-emerald-300', 'accent-emerald-400'],
            ['scope2x', 'Mira 2x / Holo', 'text-sky-300', 'accent-sky-400'],
            ['scope4x', 'Mira 4x / Sniper', 'text-amber-300', 'accent-amber-400'],
            ['scope8x', 'Mira 8x / Térmica IR', 'text-rose-300', 'accent-rose-400'],
          ] as const).map(([key, label, textColor, accent]) => (
            <div key={key} className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">{label}</span>
                <span className={`font-mono-num font-bold ${textColor}`}>
                  {Math.round((scopeSens[key] ?? 0.7) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={2.0}
                step={0.05}
                value={scopeSens[key] ?? 0.7}
                onChange={(e) => adjustScopeSens(key, Number(e.target.value))}
                className={`w-full ${accent} cursor-pointer`}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Real Device Gyroscope & Aim Assist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-slate-950/75 border border-white/10 rounded-lg p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Giroscópio Real (Celular)</span>
            </div>
            <Compass className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {([
              ['off', 'Desligado'],
              ['scope_only', 'Só Mirando'],
              ['always', 'Sempre'],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => void handleSelectGyroMode(mode)}
                className={`px-2 py-1.5 rounded-md border text-[11px] font-bold transition cursor-pointer ${
                  gyroMode === mode
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {gyroMode !== 'off' && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">Sensibilidade do Giroscópio</span>
                <span className="font-mono-num font-bold text-cyan-300">{gyroSens.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.5}
                step={0.1}
                value={gyroSens}
                onChange={(e) => onUpdateLoadout({ ...loadout, gyroSens: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
                <span>Inverter eixo vertical (Y)</span>
                <input
                  type="checkbox"
                  checked={gyroInvertY}
                  onChange={(e) => onUpdateLoadout({ ...loadout, gyroInvertY: e.target.checked })}
                  className="accent-cyan-400 cursor-pointer"
                />
              </label>
            </div>
          )}
          {gyroStatus && <p className="text-[10px] text-cyan-300/90 leading-snug">{gyroStatus}</p>}
        </div>

        {/* Aim Assist + Dynamic Day-Night + Auto-FPS */}
        <div className="bg-slate-950/75 border border-white/10 rounded-lg p-3.5 space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5 text-amber-400" />
                <span>Assistência de Mira</span>
              </span>
              <span className="font-mono-num font-bold text-amber-300">{aimAssistStrength}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={aimAssistStrength}
              onChange={(e) => onUpdateLoadout({ ...loadout, aimAssistStrength: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>Ciclo Dinâmico Dia→Noite</span>
              </div>
              <div className="text-[10px] text-slate-400">Tarde vira pôr do sol e noite na partida</div>
            </div>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onUpdateLoadout({ ...loadout, dynamicTimeOfDay: !dynamicTimeOfDay });
              }}
              className={`px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                dynamicTimeOfDay
                  ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                  : 'bg-slate-900 border-white/10 text-slate-400'
              }`}
            >
              {dynamicTimeOfDay ? 'ATIVO' : 'FIXO'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Auto-Otimizador de FPS</span>
              </div>
              <div className="text-[10px] text-slate-400">Escala resolução se cair de 46 FPS</div>
            </div>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onUpdateLoadout({ ...loadout, autoFpsOptimize: !autoFpsOptimize });
              }}
              className={`px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                autoFpsOptimize
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-slate-900 border-white/10 text-slate-400'
              }`}
            >
              {autoFpsOptimize ? 'AUTO' : 'OFF'}
            </button>
          </div>
        </div>
      </div>

      {/* Remappable Quick Interaction Keybinds */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Keyboard className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Remapeamento de Botões de Interação Rápida</span>
          </div>
          <span className="text-[11px] text-slate-400">
            Clique em uma tecla para alterar · Esc cancela
          </span>
        </div>

        {notice && (
          <div className="mb-3 px-3 py-2 rounded-md bg-sky-500/15 border border-sky-400/30 text-xs text-sky-200">
            {notice}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {KEYBIND_ACTIONS.map((item) => {
            const isListening = listeningAction === item.action;
            const currentKey = loadout.keybinds[item.action] || DEFAULT_KEYBINDS[item.action];
            const isDefault = currentKey === DEFAULT_KEYBINDS[item.action];
            return (
              <div
                key={item.action}
                className={`flex items-center justify-between gap-3 p-3 rounded-lg border transition-colors ${
                  isListening
                    ? 'bg-amber-400/12 border-amber-400'
                    : item.featured
                      ? 'bg-slate-950/85 border-white/15'
                      : 'bg-slate-950/65 border-white/10'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span className="truncate">{item.label}</span>
                    {!isDefault && (
                      <span className="text-[10px] font-semibold text-sky-300">Modificado</span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">{item.description}</div>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onUiClick();
                    setNotice(null);
                    setListeningAction(isListening ? null : item.action);
                  }}
                  className={`min-w-[82px] px-3 py-1.5 rounded-md border text-xs font-mono-num font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isListening
                      ? 'bg-amber-400 border-amber-300 text-slate-950'
                      : 'bg-slate-900 border-white/15 hover:border-amber-400/70 text-slate-100'
                  }`}
                >
                  {isListening ? 'Tecla…' : formatKeyLabel(currentKey)}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-3 text-[11px] text-slate-400 leading-relaxed">
          Teclas táticas adicionais: <span className="text-slate-200 font-mono-num">SHIFT + C</span> deslizar (Slide) ·{' '}
          <span className="text-slate-200 font-mono-num">ESPAÇO</span> pular / escalar muro (Vault) ·{' '}
          <span className="text-slate-200 font-mono-num">Y</span> flashbang ·{' '}
          <span className="text-slate-200 font-mono-num">U</span> molotov ·{' '}
          <span className="text-slate-200 font-mono-num">1 / 2 / 3</span> trocar arma ·{' '}
          <span className="text-slate-200 font-mono-num">X</span> luneta ·{' '}
          <span className="text-slate-200 font-mono-num">N</span> silenciador.
        </div>
      </div>
    </div>
  );
};

