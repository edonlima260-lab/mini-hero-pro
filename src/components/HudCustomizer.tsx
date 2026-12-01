import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  Eye,
  EyeOff,
  FolderOpen,
  MapPin,
  Maximize2,
  Mic,
  Monitor,
  Palette,
  Pause,
  Pencil,
  RotateCcw,
  Save,
  Shield,
  Skull,
  Sliders,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import {
  DEFAULT_HUD_CUSTOM,
  HUD_MODULE_META,
  HUD_PRESET_LAYOUTS,
  HUD_SLOT_DEFAULTS,
  HUD_THEMES,
  TOTAL_MATCH_PLAYERS,
  cloneDefaultHudLayout,
  loadSavedHudSlots,
  mergeHudCustom,
  mergeHudLayout,
} from '../game/constants';
import {
  HUD_BANNER_PLATE_URL,
  HUD_GEAR_BADGE_URL,
  HUD_KILL_BADGE_URL,
  HUD_MEDKIT_BADGE_URL,
  HUD_SHIELD_EMBLEM_URL,
} from '../game/rankAssets';
import {
  CrosshairStyle,
  HudCustomStyle,
  HudIconPack,
  HudModuleId,
  HudModuleTransform,
  HudPanelStyle,
  HudPresetId,
  HudThemeId,
  LoadoutConfig,
  SavedHudSlot,
  SavedHudSlotId,
  TouchButtonShape,
} from '../game/types';
import { HudActionIcon } from './HudIcons';

interface HudCustomizerProps {
  loadout: LoadoutConfig;
  onUpdateLoadout: (next: LoadoutConfig) => void;
  onUiClick: () => void;
  compact?: boolean;
}

const ACCENT_SWATCHES = [
  '#ef4444',
  '#fbbf24',
  '#06b6d4',
  '#22c55e',
  '#a855f7',
  '#f97316',
  '#ec4899',
  '#e2e8f0',
];

const CROSSHAIR_COLORS = ['#ffffff', '#22d3ee', '#ef4444', '#fbbf24', '#4ade80', '#f472b6'];

export const HudCustomizer: React.FC<HudCustomizerProps> = ({
  loadout,
  onUpdateLoadout,
  onUiClick,
  compact = false,
}) => {
  const layout = mergeHudLayout(loadout.hudLayout);
  const hudCustom = mergeHudCustom(loadout.hudCustom);
  const themeCfg = HUD_THEMES[hudCustom.theme];

  const [subTab, setSubTab] = useState<'layout' | 'style'>('layout');
  const [selectedId, setSelectedId] = useState<HudModuleId>('weapons');
  const [previewTouch, setPreviewTouch] = useState<boolean>(loadout.touchHud || true);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<SavedHudSlotId | null>(null);
  const [editingSlotName, setEditingSlotName] = useState('');
  const saveTimerRef = useRef<number | null>(null);

  const savedSlots = loadSavedHudSlots(loadout.savedHudSlots);
  const activeSlotId: SavedHudSlotId | null = loadout.activeHudSlotId ?? null;

  const showSaveFeedback = (msg: string) => {
    setSaveNotice(msg);
    setJustSaved(true);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      setJustSaved(false);
      setSaveNotice(null);
    }, 3200);
  };

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const formatSavedAt = (ts: number) => {
    try {
      const d = new Date(ts);
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mi = String(d.getMinutes()).padStart(2, '0');
      return `${dd}/${mm} ${hh}:${mi}`;
    } catch {
      return 'Salvo';
    }
  };

  const handleSaveToSlot = (slotId: SavedHudSlotId) => {
    onUiClick();
    const defMeta = HUD_SLOT_DEFAULTS.find((d) => d.id === slotId);
    const existing = savedSlots[slotId];
    const slotName = existing?.name?.trim() || defMeta?.defaultName || slotId.toUpperCase();
    const snapshot: SavedHudSlot = {
      id: slotId,
      name: slotName,
      updatedAt: Date.now(),
      layout: mergeHudLayout(loadout.hudLayout),
      custom: mergeHudCustom(loadout.hudCustom),
      touchHud: loadout.touchHud,
    };
    const nextSlots: Partial<Record<SavedHudSlotId, SavedHudSlot>> = {
      ...savedSlots,
      [slotId]: snapshot,
    };
    onUpdateLoadout({
      ...loadout,
      hudLayout: snapshot.layout,
      hudCustom: snapshot.custom,
      savedHudSlots: nextSlots,
      activeHudSlotId: slotId,
    });
    showSaveFeedback(`HUD salvo em "${slotName}"`);
  };

  const handleQuickSaveCurrent = () => {
    const targetSlot: SavedHudSlotId = activeSlotId || 'slot1';
    handleSaveToSlot(targetSlot);
  };

  const handleLoadSlot = (slotId: SavedHudSlotId) => {
    const slot = savedSlots[slotId];
    if (!slot) return;
    onUiClick();
    onUpdateLoadout({
      ...loadout,
      hudLayout: mergeHudLayout(slot.layout),
      hudCustom: mergeHudCustom(slot.custom),
      touchHud: typeof slot.touchHud === 'boolean' ? slot.touchHud : loadout.touchHud,
      savedHudSlots: savedSlots,
      activeHudSlotId: slotId,
    });
    showSaveFeedback(`HUD "${slot.name}" carregado`);
  };

  const handleDeleteSlot = (slotId: SavedHudSlotId) => {
    const slot = savedSlots[slotId];
    if (!slot) return;
    onUiClick();
    const nextSlots: Partial<Record<SavedHudSlotId, SavedHudSlot>> = { ...savedSlots };
    delete nextSlots[slotId];
    onUpdateLoadout({
      ...loadout,
      savedHudSlots: nextSlots,
      activeHudSlotId: activeSlotId === slotId ? null : activeSlotId,
    });
    showSaveFeedback(`Slot "${slot.name}" limpo`);
  };

  const handleCommitSlotRename = (slotId: SavedHudSlotId) => {
    const existing = savedSlots[slotId];
    const trimmed = editingSlotName.trim().slice(0, 28);
    setEditingSlotId(null);
    if (!existing || !trimmed || trimmed === existing.name) return;
    const nextSlots: Partial<Record<SavedHudSlotId, SavedHudSlot>> = {
      ...savedSlots,
      [slotId]: {
        ...existing,
        name: trimmed,
        updatedAt: Date.now(),
      },
    };
    onUpdateLoadout({
      ...loadout,
      savedHudSlots: nextSlots,
    });
    showSaveFeedback(`Renomeado para "${trimmed}"`);
  };

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: HudModuleId;
    startX: number;
    startY: number;
    origXPct: number;
    origYPct: number;
  } | null>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const loadoutRef = useRef(loadout);
  loadoutRef.current = loadout;

  const updateModule = (id: HudModuleId, patch: Partial<HudModuleTransform>) => {
    const cur = mergeHudLayout(loadout.hudLayout);
    const nextEntry = {
      ...cur[id],
      ...patch,
    };
    nextEntry.xPct = Math.max(5, Math.min(95, Number(nextEntry.xPct.toFixed(1))));
    nextEntry.yPct = Math.max(5, Math.min(95, Number(nextEntry.yPct.toFixed(1))));
    onUpdateLoadout({
      ...loadout,
      hudLayout: {
        ...cur,
        [id]: nextEntry,
      },
    });
  };

  const updateCustom = (patch: Partial<HudCustomStyle>) => {
    const nextCustom = mergeHudCustom({ ...hudCustom, ...patch });
    onUpdateLoadout({
      ...loadout,
      hudCustom: nextCustom,
    });
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      const stage = stageRef.current;
      if (!drag || !stage) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
      const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
      const xPct = Math.max(5, Math.min(95, Number((drag.origXPct + dxPct).toFixed(1))));
      const yPct = Math.max(5, Math.min(95, Number((drag.origYPct + dyPct).toFixed(1))));

      const cur = layoutRef.current;
      const latestLoadout = loadoutRef.current;
      onUpdateLoadout({
        ...latestLoadout,
        hudLayout: {
          ...cur,
          [drag.id]: {
            ...cur[drag.id],
            xPct,
            yPct,
          },
        },
      });
    };

    const onUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [onUpdateLoadout]);

  const selectedMeta = HUD_MODULE_META.find((m) => m.id === selectedId) || HUD_MODULE_META[0];
  const selectedCfg = layout[selectedId];
  const visibleModules = HUD_MODULE_META.filter((m) => !m.touchOnly || previewTouch);

  const panelShapeClass =
    hudCustom.panelStyle === 'chamfer'
      ? 'hud-v2-chamfer'
      : hudCustom.panelStyle === 'rounded'
        ? 'rounded-xl'
        : 'rounded-md';

  const touchBtnShapeClass =
    hudCustom.buttonShape === 'hex'
      ? 'hud-v2-hex'
      : hudCustom.buttonShape === 'square'
        ? 'rounded-md'
        : 'rounded-full';

  const plateStyle: React.CSSProperties = {
    background: hudCustom.panelStyle === 'minimal' ? 'rgba(8, 13, 20, 0.62)' : themeCfg.plateBg,
    border: `1px solid ${hudCustom.accentColor}66`,
  };

  const renderCrosshairGlyph = (scaleOverride = 1) => {
    const sz = hudCustom.crosshairSize * scaleOverride;
    const col = hudCustom.crosshairColor;
    if (hudCustom.crosshairStyle === 'dot') {
      return (
        <div
          className="rounded-full shadow-[0_0_4px_#000]"
          style={{
            width: `${Math.max(4, Math.round(6 * sz))}px`,
            height: `${Math.max(4, Math.round(6 * sz))}px`,
            backgroundColor: col,
            boxShadow: `0 0 0 1px rgba(0,0,0,0.85), 0 0 8px ${col}`,
          }}
        />
      );
    }
    if (hudCustom.crosshairStyle === 'circle') {
      const dim = Math.round(22 * sz);
      return (
        <div
          className="rounded-full flex items-center justify-center"
          style={{
            width: `${dim}px`,
            height: `${dim}px`,
            border: `2px solid ${col}`,
            boxShadow: '0 0 4px rgba(0,0,0,0.9)',
          }}
        >
          <div className="w-1 h-1 rounded-full" style={{ backgroundColor: col }} />
        </div>
      );
    }
    const barLen = Math.round(8 * sz);
    const gap = Math.round(6 * sz);
    return (
      <div className="relative flex items-center justify-center" style={{ width: 32 * sz, height: 32 * sz }}>
        <div className="w-1 h-1 rounded-full" style={{ backgroundColor: col }} />
        <div
          className="absolute w-0.5"
          style={{ height: barLen, transform: `translateY(-${gap}px)`, backgroundColor: col }}
        />
        <div
          className="absolute w-0.5"
          style={{ height: barLen, transform: `translateY(${gap}px)`, backgroundColor: col }}
        />
        <div
          className="absolute h-0.5"
          style={{ width: barLen, transform: `translateX(-${gap}px)`, backgroundColor: col }}
        />
        <div
          className="absolute h-0.5"
          style={{ width: barLen, transform: `translateX(${gap}px)`, backgroundColor: col }}
        />
        {hudCustom.crosshairStyle === 'tactical' && (
          <div
            className="absolute rounded-full border opacity-45"
            style={{ width: 22 * sz, height: 22 * sz, borderColor: col }}
          />
        )}
      </div>
    );
  };

  const renderModulePreview = (id: HudModuleId) => {
    switch (id) {
      case 'actions':
        return (
          <div className={`flex items-center gap-1 px-1.5 py-1 ${panelShapeClass}`} style={plateStyle}>
            <img
              src={HUD_SHIELD_EMBLEM_URL}
              alt="Emblema"
              referrerPolicy="no-referrer"
              className="w-4 h-4 rounded-sm object-cover scale-110"
            />
            <Pause className="w-3 h-3 text-white" />
            <Camera className="w-3 h-3 text-white" />
            <MapPin className="w-3 h-3" style={{ color: hudCustom.accentColor }} />
            <Maximize2 className="w-3 h-3 text-sky-300" />
            <span className="text-[9px] font-mono-num text-emerald-300 font-bold">120</span>
          </div>
        );
      case 'voice':
        return (
          <div className={`px-2 py-1 text-[9px] flex items-center gap-1.5 whitespace-nowrap ${panelShapeClass}`} style={plateStyle}>
            <Mic className="w-3 h-3 text-emerald-300" />
            <span className="text-slate-100 font-semibold">Voz Prox</span>
          </div>
        );
      case 'killFeed':
        return (
          <div className={`px-2 py-1 text-[9px] text-white whitespace-nowrap flex items-center gap-1 ${panelShapeClass}`} style={plateStyle}>
            <div className="w-3.5 h-3.5 overflow-hidden rounded-sm shrink-0">
              <img src={HUD_KILL_BADGE_URL} alt="Kill" referrerPolicy="no-referrer" className="w-full h-full object-cover scale-[1.18]" />
            </div>
            <span>Você · Oponente</span>
          </div>
        );
      case 'topBar':
        return (
          <div className={`relative overflow-hidden px-2.5 py-1 flex items-center gap-2 whitespace-nowrap ${panelShapeClass}`} style={plateStyle}>
            <img
              src={HUD_BANNER_PLATE_URL}
              alt="Placa"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
            />
            <img
              src={HUD_SHIELD_EMBLEM_URL}
              alt="Emblema"
              referrerPolicy="no-referrer"
              className="relative w-4 h-4 rounded-sm object-cover scale-110"
            />
            <span className="relative text-[9px] font-mono-num font-bold text-white">VIVOS 42/{TOTAL_MATCH_PLAYERS}</span>
            <div className="relative w-3.5 h-3.5 overflow-hidden rounded-sm">
              <img src={HUD_KILL_BADGE_URL} alt="Abates" referrerPolicy="no-referrer" className="w-full h-full object-cover scale-[1.18]" />
            </div>
            <span className="relative text-[9px] font-mono-num font-bold text-amber-300">5</span>
          </div>
        );
      case 'minimap':
        return (
          <div
            className={`w-14 h-14 bg-emerald-950/90 border-2 flex flex-col items-center justify-center relative ${
              hudCustom.minimapShape === 'circle' ? 'rounded-full' : 'rounded-xl'
            }`}
            style={{ borderColor: hudCustom.accentColor }}
          >
            <div className="w-8 h-8 rounded-full border border-white/40" />
            <span className="text-[8px] font-mono-num text-amber-300 font-bold mt-0.5">MAPA</span>
          </div>
        );
      case 'squad':
        return (
          <div className={`px-2 py-1 w-28 space-y-1 ${panelShapeClass}`} style={plateStyle}>
            <div className="flex items-center gap-1 text-[9px] text-sky-300 font-bold">
              <Users className="w-2.5 h-2.5" /> Esquadrão
            </div>
            <div className="h-1 rounded bg-sky-400 w-4/5" />
            <div className="h-1 rounded bg-emerald-400 w-3/5" />
          </div>
        );
      case 'status':
        return (
          <div className={`px-2.5 py-1.5 w-32 space-y-1 ${panelShapeClass}`} style={plateStyle}>
            <div className="flex items-center justify-between text-[9px] text-white font-bold">
              <span>HP 100</span>
              <span className="flex items-center gap-0.5 text-sky-300">
                <Shield className="w-2.5 h-2.5" /> 75
              </span>
            </div>
            <div className="h-1.5 rounded w-full" style={{ backgroundColor: hudCustom.accentColor }} />
            <div className="flex items-center gap-1 pt-0.5">
              <img src={HUD_MEDKIT_BADGE_URL} alt="Kit" referrerPolicy="no-referrer" className="w-3.5 h-3.5 rounded-sm object-cover scale-110" />
              <img src={HUD_GEAR_BADGE_URL} alt="Gear" referrerPolicy="no-referrer" className="w-3.5 h-3.5 rounded-sm object-cover scale-110" />
              <Skull className="w-3 h-3 text-amber-300 ml-auto" />
            </div>
          </div>
        );
      case 'prompt':
        return (
          <div
            className="px-2.5 py-1 rounded text-slate-950 text-[9px] font-bold whitespace-nowrap"
            style={{ backgroundColor: hudCustom.accentColor, color: '#ffffff' }}
          >
            [F] Pegar AK-47
          </div>
        );
      case 'weapons':
        return (
          <div className={`flex items-center gap-1 px-2 py-1 whitespace-nowrap ${panelShapeClass}`} style={plateStyle}>
            <span
              className="px-1.5 py-0.5 rounded border text-[9px] font-mono-num text-white font-bold"
              style={{ borderColor: hudCustom.accentColor, backgroundColor: `${hudCustom.accentColor}26` }}
            >
              1 · M4A1
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-white/10 text-[9px] font-mono-num text-slate-300">
              2 · MP5
            </span>
          </div>
        );
      case 'joystick':
        return (
          <div
            className="w-12 h-12 rounded-full border-2 border-dashed flex items-center justify-center bg-black/40"
            style={{ borderColor: hudCustom.accentColor }}
          >
            <div className="w-5 h-5 rounded-full bg-white/80" />
          </div>
        );
      case 'touchRight':
        return (
          <div
            className={`w-11 h-11 border-2 border-amber-300 flex items-center justify-center text-white shadow-lg ${touchBtnShapeClass}`}
            style={{ backgroundColor: hudCustom.accentColor }}
          >
            <HudActionIcon kind="fire" pack={hudCustom.iconPack} className="w-6 h-6" />
          </div>
        );
      case 'touchFireLeft':
        return (
          <div
            className={`w-10 h-10 border-2 border-amber-300 flex items-center justify-center text-white shadow-lg ${touchBtnShapeClass}`}
            style={{ backgroundColor: hudCustom.accentColor }}
          >
            <HudActionIcon kind="fire" pack={hudCustom.iconPack} className="w-5 h-5" />
          </div>
        );
      case 'btnJump':
        return (
          <div className={`w-8 h-8 bg-slate-950/90 border-2 border-white/80 text-white flex items-center justify-center ${touchBtnShapeClass}`}>
            <HudActionIcon kind="jump" pack={hudCustom.iconPack} className="w-4 h-4" />
          </div>
        );
      case 'btnCrouch':
        return (
          <div className={`w-8 h-8 bg-slate-950/90 border-2 border-white/80 text-white flex items-center justify-center ${touchBtnShapeClass}`}>
            <HudActionIcon kind="crouch" pack={hudCustom.iconPack} className="w-4 h-4" />
          </div>
        );
      case 'btnAds':
        return (
          <div className={`w-8 h-8 bg-slate-950/90 border-2 border-white/80 text-white flex items-center justify-center ${touchBtnShapeClass}`}>
            <HudActionIcon kind="ads" pack={hudCustom.iconPack} className="w-4 h-4" />
          </div>
        );
      case 'btnReload':
        return (
          <div className={`w-8 h-8 bg-slate-950/90 border-2 border-white/80 text-white flex items-center justify-center ${touchBtnShapeClass}`}>
            <HudActionIcon kind="reload" pack={hudCustom.iconPack} className="w-4 h-4" />
          </div>
        );
      case 'btnSwitch':
        return (
          <div className={`w-8 h-8 bg-slate-950/90 border-2 border-white/80 text-white flex items-center justify-center ${touchBtnShapeClass}`}>
            <HudActionIcon kind="switch" pack={hudCustom.iconPack} className="w-4 h-4" />
          </div>
        );
      case 'btnMedkit':
        return (
          <div className={`w-8 h-8 bg-slate-950/90 border-2 border-emerald-400 text-emerald-300 flex items-center justify-center relative ${touchBtnShapeClass}`}>
            <HudActionIcon kind="medkit" pack={hudCustom.iconPack} className="w-4 h-4" />
            <span className="absolute -bottom-0.5 -right-0.5 text-[7px] font-bold bg-emerald-400 text-slate-950 px-1 rounded-full">3</span>
          </div>
        );
      case 'btnIceWall':
        return (
          <div className={`w-8 h-8 bg-slate-950/90 border-2 border-sky-400 text-sky-300 flex items-center justify-center relative ${touchBtnShapeClass}`}>
            <HudActionIcon kind="icewall" pack={hudCustom.iconPack} className="w-4 h-4" />
            <span className="absolute -bottom-0.5 -right-0.5 text-[7px] font-bold bg-sky-400 text-slate-950 px-1 rounded-full">4</span>
          </div>
        );
      case 'btnGrenade':
        return (
          <div className={`w-8 h-8 bg-slate-950/90 border-2 border-amber-400 text-amber-300 flex items-center justify-center relative ${touchBtnShapeClass}`}>
            <HudActionIcon kind="grenade" pack={hudCustom.iconPack} className="w-4 h-4" />
            <span className="absolute -bottom-0.5 -right-0.5 text-[7px] font-bold bg-amber-400 text-slate-950 px-1 rounded-full">2</span>
          </div>
        );
      case 'btnSmoke':
        return (
          <div className={`w-8 h-8 bg-slate-950/90 border-2 border-slate-300 text-slate-200 flex items-center justify-center relative ${touchBtnShapeClass}`}>
            <HudActionIcon kind="smoke" pack={hudCustom.iconPack} className="w-4 h-4" />
            <span className="absolute -bottom-0.5 -right-0.5 text-[7px] font-bold bg-slate-200 text-slate-950 px-1 rounded-full">1</span>
          </div>
        );
      case 'touchUtils':
        return (
          <div className={`flex items-center gap-1 px-1.5 py-1 ${panelShapeClass}`} style={plateStyle}>
            <HudActionIcon kind="drone" pack={hudCustom.iconPack} className="w-3.5 h-3.5 text-cyan-300" />
            <HudActionIcon kind="ping" pack={hudCustom.iconPack} className="w-3.5 h-3.5 text-amber-300" />
            <HudActionIcon kind="mic" pack={hudCustom.iconPack} className="w-3.5 h-3.5 text-emerald-300" />
            <span className="text-[8px] font-bold text-slate-200 px-1 rounded border border-white/25">SIL</span>
          </div>
        );
    }
  };

  return (
    <div className="space-y-3.5 select-none">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/85 border border-white/10 rounded-lg p-3">
        <div>
          <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
            <span>Personalizar Tudo · HUD V2 Tático</span>
            <span
              className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase"
              style={{ backgroundColor: `${hudCustom.accentColor}28`, color: hudCustom.accentColor, border: `1px solid ${hudCustom.accentColor}66` }}
            >
              {themeCfg.label}
            </span>
          </div>
          <div className="text-[11px] text-slate-400">
            Arraste e personalize tudo: Pular, Agachar, Kit Médico, Granada, Fumaça, Gelo, Mirar, Recarregar, Trocar, Atirar e logos.
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-md bg-slate-900 border border-white/10 p-0.5">
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setSubTab('layout');
              }}
              className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 cursor-pointer ${
                subTab === 'layout' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Posição (22 Blocos)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setSubTab('style');
              }}
              className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 cursor-pointer ${
                subTab === 'style' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Estilo, Mira &amp; Controles</span>
            </button>
          </div>
          <button
            type="button"
            onClick={handleQuickSaveCurrent}
            className={`px-3 py-1.5 rounded-md border text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              justSaved
                ? 'bg-emerald-500 border-emerald-300 text-slate-950 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                : 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/70 text-emerald-200'
            }`}
          >
            {justSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            <span>{justSaved ? 'HUD Salvo' : 'Salvar HUD'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onUiClick();
              onUpdateLoadout({
                ...loadout,
                hudLayout: cloneDefaultHudLayout(),
                hudCustom: { ...DEFAULT_HUD_CUSTOM },
                savedHudSlots: savedSlots,
                activeHudSlotId: null,
              });
              showSaveFeedback('HUD atual restaurado para o padrão (seus slots salvos foram mantidos)');
            }}
            className="px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-amber-300 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar Tudo</span>
          </button>
        </div>
      </div>

      {/* Saved Custom HUD Slots (HUD 1 / HUD 2 / HUD 3) */}
      <div className="bg-slate-950/80 border border-white/10 rounded-lg p-2.5 sm:p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Save className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-xs font-bold text-white">Meus HUDs Salvos</span>
            <span className="text-[10px] text-slate-400">
              Salve até 3 configurações completas (posição, tamanho, tema, cores e mira)
            </span>
          </div>
          {saveNotice && (
            <div className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-[11px] font-bold text-emerald-200 flex items-center gap-1">
              <Check className="w-3 h-3 shrink-0" />
              <span>{saveNotice}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {HUD_SLOT_DEFAULTS.map((slotMeta) => {
            const saved = savedSlots[slotMeta.id];
            const isActive = activeSlotId === slotMeta.id && Boolean(saved);
            const isEditing = editingSlotId === slotMeta.id;
            const slotTheme = saved ? HUD_THEMES[saved.custom.theme] : null;
            return (
              <div
                key={slotMeta.id}
                className={`rounded-lg border p-2.5 flex flex-col justify-between gap-2 transition-colors ${
                  isActive
                    ? 'bg-emerald-500/10 border-emerald-400/65'
                    : saved
                      ? 'bg-slate-900/85 border-white/12'
                      : 'bg-slate-950/60 border-dashed border-white/12'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5 min-w-0">
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingSlotName}
                        maxLength={28}
                        autoFocus
                        onChange={(e) => setEditingSlotName(e.target.value)}
                        onBlur={() => handleCommitSlotRename(slotMeta.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCommitSlotRename(slotMeta.id);
                          if (e.key === 'Escape') setEditingSlotId(null);
                        }}
                        className="w-full px-1.5 py-0.5 rounded bg-slate-950 border border-amber-400/70 text-xs font-bold text-white outline-none"
                      />
                    ) : (
                      <div className="flex items-center gap-1.5 min-w-0">
                        {saved && (
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/30"
                            style={{ backgroundColor: saved.custom.accentColor }}
                          />
                        )}
                        <span className="text-xs font-bold text-white truncate">
                          {saved ? saved.name : slotMeta.defaultName}
                        </span>
                        {saved && (
                          <button
                            type="button"
                            onClick={() => {
                              onUiClick();
                              setEditingSlotId(slotMeta.id);
                              setEditingSlotName(saved.name);
                            }}
                            title="Renomear HUD salvo"
                            className="text-slate-400 hover:text-amber-300 shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">
                      {saved
                        ? `${slotTheme?.label || 'Personalizado'} · ${formatSavedAt(saved.updatedAt)}`
                        : `Slot vazio · ${slotMeta.hint}`}
                    </div>
                  </div>
                  {isActive && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/60 text-[9px] font-extrabold text-emerald-200 uppercase shrink-0">
                      Ativo
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSaveToSlot(slotMeta.id)}
                    className="flex-1 px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-[11px] font-bold text-emerald-200 flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    <Save className="w-3 h-3" />
                    <span>{saved ? 'Atualizar' : 'Salvar aqui'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!saved}
                    onClick={() => handleLoadSlot(slotMeta.id)}
                    className={`flex-1 px-2 py-1 rounded border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                      saved
                        ? 'bg-amber-400/15 hover:bg-amber-400/30 border-amber-400/55 text-amber-200 cursor-pointer'
                        : 'bg-slate-900/60 border-white/5 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    <FolderOpen className="w-3 h-3" />
                    <span>Carregar</span>
                  </button>
                  {saved && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(slotMeta.id)}
                      title="Limpar este slot"
                      className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-300 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {subTab === 'layout' && (
        <>
          {/* Presets + Touch/Desktop Preview Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
              {(Object.keys(HUD_PRESET_LAYOUTS) as HudPresetId[]).map((presetId) => {
                const preset = HUD_PRESET_LAYOUTS[presetId];
                return (
                  <button
                    key={presetId}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onUpdateLoadout({
                        ...loadout,
                        hudLayout: mergeHudLayout(preset.layout),
                        savedHudSlots: savedSlots,
                        activeHudSlotId: null,
                      });
                      showSaveFeedback(`Preset "${preset.label}" aplicado`);
                    }}
                    className="text-left px-2.5 py-2 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-white/12 hover:border-amber-400/55 transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-bold text-amber-300 truncate">{preset.label}</div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{preset.subtitle}</div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                onUiClick();
                setPreviewTouch((v) => !v);
              }}
              className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                previewTouch
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-slate-900 border-white/15 text-slate-300 hover:text-white'
              }`}
            >
              {previewTouch ? <Smartphone className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
              <span>{previewTouch ? 'Touch: Visível' : 'Desktop'}</span>
            </button>
          </div>

          {/* Interactive 16:9 Drag Stage */}
          <div
            ref={stageRef}
            className={`relative touch-none w-full aspect-[16/9] ${compact ? 'min-h-[210px] max-h-[42vh]' : 'min-h-[270px]'} rounded-xl overflow-hidden border border-white/15 bg-[#070d16] shadow-inner`}
            style={{
              backgroundImage:
                'radial-gradient(circle at 50% 35%, rgba(30, 64, 96, 0.45), rgba(7, 13, 22, 0.96) 72%), linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
              backgroundSize: '100% 100%, 36px 36px, 36px 36px',
            }}
          >
            {/* Center Crosshair Guide */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-75">
              {renderCrosshairGlyph(0.85)}
            </div>

            {/* Draggable HUD Modules */}
            {visibleModules.map((meta) => {
              const cfg = layout[meta.id];
              const isSelected = selectedId === meta.id;
              return (
                <div
                  key={meta.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    onUiClick();
                    setSelectedId(meta.id);
                    dragRef.current = {
                      id: meta.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origXPct: cfg.xPct,
                      origYPct: cfg.yPct,
                    };
                  }}
                  style={{
                    left: `${cfg.xPct}%`,
                    top: `${cfg.yPct}%`,
                    transform: `translate(-50%, -50%) scale(${Number((cfg.scale * hudCustom.globalScale).toFixed(2))})`,
                    opacity: cfg.visible ? cfg.opacity * hudCustom.globalOpacity : 0.25,
                  }}
                  className={`absolute touch-none cursor-grab active:cursor-grabbing rounded-md p-0.5 transition-shadow ${
                    isSelected
                      ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.5)] z-20'
                      : 'ring-1 ring-white/20 hover:ring-white/50 z-10'
                  }`}
                  title={`Arrastar: ${meta.label}`}
                >
                  {renderModulePreview(meta.id)}
                  {!cfg.visible && (
                    <div className="absolute inset-0 bg-black/60 rounded flex items-center justify-center text-[9px] font-bold text-rose-300">
                      OCULTO
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Quick Module Selector Pills */}
          <div className="flex flex-wrap gap-1.5">
            {visibleModules.map((meta) => {
              const active = selectedId === meta.id;
              const hidden = !layout[meta.id].visible;
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setSelectedId(meta.id);
                  }}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : hidden
                        ? 'bg-slate-950/60 border-white/10 text-slate-500'
                        : 'bg-slate-950/80 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>

          {/* Selected Module Inspector + Fine Nudge */}
          <div className="bg-slate-950/85 border border-white/10 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-3">
              <div className="text-[11px] text-slate-400">Bloco Selecionado</div>
              <div className="text-sm font-bold text-amber-300 truncate">{selectedMeta.label}</div>
              <div className="text-[10px] font-mono-num text-slate-400">
                X: {selectedCfg.xPct.toFixed(0)}% · Y: {selectedCfg.yPct.toFixed(0)}%
              </div>
            </div>

            <div className="sm:col-span-3 flex items-center gap-1">
              <button
                type="button"
                onClick={() => updateModule(selectedId, { xPct: selectedCfg.xPct - 1 })}
                className="w-8 h-8 rounded bg-slate-900 hover:bg-slate-800 border border-white/15 flex items-center justify-center text-white cursor-pointer"
                title="Mover 1% para esquerda"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updateModule(selectedId, { yPct: selectedCfg.yPct - 1 })}
                className="w-8 h-8 rounded bg-slate-900 hover:bg-slate-800 border border-white/15 flex items-center justify-center text-white cursor-pointer"
                title="Mover 1% para cima"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updateModule(selectedId, { yPct: selectedCfg.yPct + 1 })}
                className="w-8 h-8 rounded bg-slate-900 hover:bg-slate-800 border border-white/15 flex items-center justify-center text-white cursor-pointer"
                title="Mover 1% para baixo"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updateModule(selectedId, { xPct: selectedCfg.xPct + 1 })}
                className="w-8 h-8 rounded bg-slate-900 hover:bg-slate-800 border border-white/15 flex items-center justify-center text-white cursor-pointer"
                title="Mover 1% para direita"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                <span>Escala</span>
                <span className="font-mono-num font-bold text-white">{Math.round(selectedCfg.scale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={selectedCfg.scale}
                onChange={(e) => updateModule(selectedId, { scale: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                <span>Opacidade</span>
                <span className="font-mono-num font-bold text-white">{Math.round(selectedCfg.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1.0}
                step={0.05}
                value={selectedCfg.opacity}
                onChange={(e) => updateModule(selectedId, { opacity: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </div>

            <div className="sm:col-span-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  updateModule(selectedId, { visible: !selectedCfg.visible });
                }}
                className={`w-full px-3 py-2 rounded-md border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  selectedCfg.visible
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-rose-500/20 border-rose-400 text-rose-200'
                }`}
              >
                {selectedCfg.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{selectedCfg.visible ? 'Visível' : 'Oculto'}</span>
              </button>
            </div>
          </div>
        </>
      )}

      {subTab === 'style' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Themes & Accent Color */}
          <div className="bg-slate-950/85 border border-white/10 rounded-lg p-3.5 space-y-3">
            <div className="text-xs font-bold text-amber-300 uppercase tracking-wider">Tema e Cor do HUD</div>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(HUD_THEMES) as HudThemeId[]).map((tid) => {
                const t = HUD_THEMES[tid];
                const active = hudCustom.theme === tid;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      updateCustom({ theme: tid, accentColor: t.accent });
                    }}
                    className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-slate-900'
                        : 'border-white/10 bg-slate-950/60 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/30"
                        style={{ backgroundColor: t.accent }}
                      />
                      <span className="text-xs font-bold text-white truncate">{t.label}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Cor de Destaque Livre</span>
                <span className="font-mono-num font-bold uppercase text-white">{hudCustom.accentColor}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      updateCustom({ accentColor: hex });
                    }}
                    className={`w-7 h-7 rounded-md border-2 cursor-pointer transition-transform ${
                      hudCustom.accentColor.toLowerCase() === hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-white/20 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Cor ${hex}`}
                  />
                ))}
                <label className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-900 border border-white/15 text-[11px] text-slate-200 cursor-pointer">
                  <input
                    type="color"
                    value={hudCustom.accentColor}
                    onChange={(e) => updateCustom({ accentColor: e.target.value })}
                    className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                  />
                  <span>Outra</span>
                </label>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                  <span>Escala Global</span>
                  <span className="font-mono-num font-bold text-white">{Math.round(hudCustom.globalScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.25}
                  step={0.05}
                  value={hudCustom.globalScale}
                  onChange={(e) => updateCustom({ globalScale: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                  <span>Opacidade Global</span>
                  <span className="font-mono-num font-bold text-white">{Math.round(hudCustom.globalOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1}
                  step={0.05}
                  value={hudCustom.globalOpacity}
                  onChange={(e) => updateCustom({ globalOpacity: Number(e.target.value) })}
                  className="w-full accent-sky-400"
                />
              </div>
            </div>
          </div>

          {/* Shapes, Crosshair, Minimap & Touch Controls */}
          <div className="bg-slate-950/85 border border-white/10 rounded-lg p-3.5 space-y-3">
            <div className="text-xs font-bold text-sky-300 uppercase tracking-wider">Placas, Mira &amp; Controles</div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400">Estilo das Placas</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'chamfer', label: 'Chanfrado' },
                    { id: 'rounded', label: 'Arredondado' },
                    { id: 'minimal', label: 'Minimalista' },
                  ] as { id: HudPanelStyle; label: string }[]
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      updateCustom({ panelStyle: p.id });
                    }}
                    className={`py-1.5 rounded border text-xs font-bold cursor-pointer ${
                      hudCustom.panelStyle === p.id
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-900 border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400">Logos dos Botões (Ícones Táticos)</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'vanguard', label: 'Vanguarda', preview: 'fire' as const },
                    { id: 'stark_hud', label: 'Tático Aero', preview: 'icewall' as const },
                    { id: 'minimal_pro', label: 'Minimal Pro', preview: 'jump' as const },
                  ] as { id: HudIconPack; label: string; preview: 'fire' | 'icewall' | 'jump' }[]
                ).map((pack) => {
                  const active = (hudCustom.iconPack || 'vanguard') === pack.id;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => {
                        onUiClick();
                        updateCustom({ iconPack: pack.id });
                      }}
                      className={`py-1.5 px-2 rounded border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        active
                          ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                          : 'bg-slate-900 border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      <HudActionIcon kind={pack.preview} pack={pack.id} className="w-3.5 h-3.5" />
                      <span>{pack.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="text-[11px] text-slate-400 mb-1">Botões Touch</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'round', label: 'Redondo' },
                      { id: 'hex', label: 'Hex' },
                      { id: 'square', label: 'Quad' },
                    ] as { id: TouchButtonShape; label: string }[]
                  ).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        onUiClick();
                        updateCustom({ buttonShape: b.id });
                      }}
                      className={`py-1.5 rounded border text-[11px] font-bold cursor-pointer ${
                        hudCustom.buttonShape === b.id
                          ? 'bg-sky-400 text-slate-950 border-sky-300'
                          : 'bg-slate-900 border-white/10 text-slate-300'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1">Formato do Radar</div>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'square', label: 'Quadrado' },
                      { id: 'circle', label: 'Redondo' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onUiClick();
                        updateCustom({ minimapShape: m.id });
                      }}
                      className={`py-1.5 rounded border text-[11px] font-bold cursor-pointer ${
                        hudCustom.minimapShape === m.id
                          ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                          : 'bg-slate-900 border-white/10 text-slate-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Crosshair Customization */}
            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">Mira Central Personalizada</span>
                <div className="w-12 h-9 rounded bg-slate-900 border border-white/15 flex items-center justify-center">
                  {renderCrosshairGlyph(0.95)}
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'tactical', label: 'Tática' },
                    { id: 'classic', label: 'Cruz' },
                    { id: 'dot', label: 'Ponto' },
                    { id: 'circle', label: 'Anel' },
                  ] as { id: CrosshairStyle; label: string }[]
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      updateCustom({ crosshairStyle: c.id });
                    }}
                    className={`py-1 rounded border text-[11px] font-bold cursor-pointer ${
                      hudCustom.crosshairStyle === c.id
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-900 border-white/10 text-slate-300'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {CROSSHAIR_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      updateCustom({ crosshairColor: hex });
                    }}
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                      hudCustom.crosshairColor.toLowerCase() === hex.toLowerCase()
                        ? 'border-amber-400 scale-110'
                        : 'border-white/25'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Mira ${hex}`}
                  />
                ))}
                <div className="flex-1 min-w-[110px]">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Tamanho</span>
                    <span className="font-mono-num text-white">{Math.round(hudCustom.crosshairSize * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.5}
                    step={0.05}
                    value={hudCustom.crosshairSize}
                    onChange={(e) => updateCustom({ crosshairSize: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </div>
              </div>
            </div>

            {/* Joystick Mode, Mobile Weapon Slots & Left Fire Button */}
            <div className="pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  updateCustom({
                    joystickMode: hudCustom.joystickMode === 'floating' ? 'fixed' : 'floating',
                  });
                }}
                className="px-3 py-2 rounded-lg bg-slate-900 border border-white/15 hover:border-sky-400/50 text-xs font-semibold text-slate-200 flex items-center justify-between cursor-pointer"
              >
                <span>Joystick</span>
                <span className="text-sky-300 font-bold">
                  {hudCustom.joystickMode === 'fixed' ? 'Fixo' : 'Flutuante'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  updateCustom({ showWeaponSlotsMobile: !hudCustom.showWeaponSlotsMobile });
                }}
                className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                  hudCustom.showWeaponSlotsMobile
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                    : 'bg-slate-900 border-white/15 text-slate-400'
                }`}
              >
                <span>Slots no Celular</span>
                <span className="font-bold">{hudCustom.showWeaponSlotsMobile ? 'Sim' : 'Não'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  updateModule('touchFireLeft', { visible: !layout.touchFireLeft.visible });
                }}
                className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                  layout.touchFireLeft.visible
                    ? 'bg-amber-500/15 border-amber-400/60 text-amber-200'
                    : 'bg-slate-900 border-white/15 text-slate-400'
                }`}
              >
                <span>Atirar Esquerdo</span>
                <span className="font-bold">{layout.touchFireLeft.visible ? 'Ativo' : 'Oculto'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
