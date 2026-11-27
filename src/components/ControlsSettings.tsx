import React, { useEffect, useState } from 'react';
import { Camera, Eye, Keyboard, RotateCcw } from 'lucide-react';
import {
  DEFAULT_KEYBINDS,
  KEYBIND_ACTIONS,
  RESERVED_KEYS,
  formatKeyLabel,
} from '../game/constants';
import { KeybindAction, LoadoutConfig } from '../game/types';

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

  const resetDefaults = () => {
    onUiClick();
    setListeningAction(null);
    setNotice('Controles e sensibilidade restaurados para o padrão.');
    onUpdateLoadout({
      ...loadout,
      sens: 1,
      sensFirstPerson: 1,
      sensThirdPerson: 1,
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
          Teclas fixas de movimentação e inventário: <span className="text-slate-200 font-mono-num">WASD</span> mover ·{' '}
          <span className="text-slate-200 font-mono-num">SHIFT</span> correr ·{' '}
          <span className="text-slate-200 font-mono-num">ESPAÇO</span> pular / paraquedas ·{' '}
          <span className="text-slate-200 font-mono-num">1 / 2 / 3</span> trocar arma ·{' '}
          <span className="text-slate-200 font-mono-num">X</span> luneta ·{' '}
          <span className="text-slate-200 font-mono-num">N</span> silenciador.
        </div>
      </div>
    </div>
  );
};
