import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clientToElementNormalized,
  clientToStagePoint,
  getLogicalViewportSize,
} from '../game/fullscreen';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Backpack,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudFog,
  Coins,
  Crosshair,
  DoorOpen,
  Eye,
  Flame,
  Footprints,
  Fuel,
  Gauge,
  HeartPulse,
  LogOut,
  MapPin,
  Megaphone,
  Mic,
  MicOff,
  Package,
  Pause,
  Play,
  Radar,
  Radio,
  Shield,
  ShoppingBag,
  Skull,
  Sliders,
  Smile,
  Snowflake,
  Sparkles,
  ThumbsUp,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { ElitePassEmblemSvg } from '../game/partnershipPass';
import { VehicleHud } from './VehicleHud';
import {
  AmmoCaliber,
  BACKPACK_CONFIGS,
  CLASH_SHOP_ITEMS,
  DEFAULT_HUD_LAYOUT,
  HUD_PRESET_LAYOUTS,
  HUD_THEMES,
  WEAPONS,
  WEAPON_SKINS,
  formatKeyLabel,
  getMapMeta,
  WEATHER_PRESETS,
  isClashMapId,
  mergeHudCustom,
  mergeHudLayout,
  resolveRankTier,
} from '../game/constants';
import { VerifiedVBadge } from './VerifiedVBadge';
import {
  CLASSIC_MODE_EMBLEM_URL,
  HUD_BANNER_PLATE_URL,
  HUD_GEAR_BADGE_URL,
  HUD_KILL_BADGE_URL,
  HUD_MEDKIT_BADGE_URL,
  HUD_SHIELD_EMBLEM_URL,
  getRankEmblemImage,
} from '../game/rankAssets';
import { EMOTES, isEmoteOwned } from '../game/emotes';
import {
  DamageNumberItem,
  DropLootItemHud,
  EmoteId,
  GameNotificationItem,
  HoloScopeType,
  HudModuleId,
  HudPresetId,
  HudSnapshot,
  KillFeedItem,
  LoadoutConfig,
  VendingShopItemHud,
} from '../game/types';
import { BannerPlate } from './BannerPlate';
import { FloatingDamageLayer } from './FloatingDamageLayer';
import {
  GameNotificationEmblem,
  GoldenSkullBadgeSvg,
  MiniHeroProOfficialLogo,
  NetworkSignalBarsSvg,
} from './GameEventLogos';
import { HudCustomizer } from './HudCustomizer';
import { HudActionIcon } from './HudIcons';
import { LootItemSvg } from './LootIcons';
import { MatchInventoryModal } from './MatchInventoryModal';
import { TacticalCombatVitalsHud } from './TacticalCombatVitalsHud';
import { WeaponSvg } from './WeaponIcons';
import weaponHk416AsvalUrl from '../assets/images/weapon_hk416_asval_1797022613015.jpg';
import weaponM249LmgUrl from '../assets/images/weapon_m249_lmg_1797022613655.jpg';
import weaponP90BenelliUrl from '../assets/images/weapon_p90_benelli_1797022620383.jpg';
import weaponCheytacSvdUrl from '../assets/images/weapon_cheytac_svd_1797022615280.jpg';
import dropArmorUrl from '../assets/images/drop_item_armor_1794675886666.jpg';
import dropDroneUrl from '../assets/images/drop_item_drone_1794675886463.jpg';
import attachHoloUrl from '../assets/images/attach_holo_red_1794925563411.jpg';
import attachStockUrl from '../assets/images/attach_stock_t3_1794925566178.jpg';
import attachMagUrl from '../assets/images/attach_mag_drum_1794925566098.jpg';
import attachSilencerUrl from '../assets/images/weapon_socom_suppressor_1797022615721.jpg';

const WEAPON_DROP_IMAGE_MAP: Record<number, string> = {
  0: weaponHk416AsvalUrl,
  1: weaponHk416AsvalUrl,
  2: weaponHk416AsvalUrl,
  3: weaponP90BenelliUrl,
  4: weaponP90BenelliUrl,
  5: weaponP90BenelliUrl,
  6: weaponCheytacSvdUrl,
  7: weaponHk416AsvalUrl,
  8: weaponM249LmgUrl,
  9: weaponP90BenelliUrl,
  10: weaponP90BenelliUrl,
  11: weaponCheytacSvdUrl,
  12: weaponP90BenelliUrl,
  13: weaponP90BenelliUrl,
  14: weaponP90BenelliUrl,
  15: weaponCheytacSvdUrl,
  16: weaponCheytacSvdUrl,
  17: weaponM249LmgUrl,
};

const DROP_ITEM_IMAGE_MAP: Record<string, string> = {
  g_armor: dropArmorUrl,
  g_drone: dropDroneUrl,
};

function resolveLootImageUrl(item: DropLootItemHud): string | undefined {
  if (DROP_ITEM_IMAGE_MAP[item.id]) return DROP_ITEM_IMAGE_MAP[item.id];
  if (item.kind === 'weapon' && typeof item.weaponIndex === 'number') {
    return WEAPON_DROP_IMAGE_MAP[item.weaponIndex] || weaponHk416AsvalUrl;
  }
  if (item.kind === 'attachment') {
    const cat =
      item.attachCategory ||
      (item.id.includes('scope')
        ? 'scope'
        : item.id.includes('stock')
          ? 'stock'
          : item.id.includes('mag')
            ? 'mag'
            : item.id.includes('sil')
              ? 'silencer'
              : undefined);
    if (cat === 'scope') return attachHoloUrl;
    if (cat === 'stock') return attachStockUrl;
    if (cat === 'mag') return attachMagUrl;
    if (cat === 'silencer') return attachSilencerUrl;
  }
  return undefined;
}

interface MatchHudProps {
  hud: HudSnapshot;
  loadout: LoadoutConfig;
  rankedPoints: number;
  killFeed: KillFeedItem[];
  damageNumbers: DamageNumberItem[];
  notifications: GameNotificationItem[];
  onUiClick?: () => void;
  onBindMinimap: (canvas: HTMLCanvasElement | null) => void;
  onBindTeammateOverlay?: (el: HTMLDivElement | null) => void;
  onToggleExpandMap: (expanded: boolean) => void;
  onUpdateLoadout: (next: LoadoutConfig) => void;
  onApplyHudPreset: (presetId: HudPresetId) => void;
  onTogglePause: () => void;
  onQuitToLobby: () => void;
  onInteract: () => void;
  onExitVehicle: () => void;
  onReload: () => void;
  onSwitchWeapon: (weaponIndex: number) => void;
  onCycleWeapon: () => void;
  onToggleAds: () => void;
  onToggleCrouch: () => void;
  onCycleCamera: () => void;
  onCycleScope?: () => void;
  onThrowGrenade: () => void;
  onThrowSmokeGrenade: () => void;
  onThrowFlashbang?: () => void;
  onThrowMolotov?: () => void;
  onTriggerSlide?: () => void;
  onSwitchTrainingWeapon?: (weaponIndex: number) => void;
  onToggleSilencer: () => void;
  onUseMedkit: () => void;
  onDeployIceWall: () => void;
  onStartIceWallPreview?: () => void;
  onConfirmIceWallPreview?: () => void;
  onCancelIceWallPreview?: () => void;
  onToggleDrone: () => void;
  onDroneVertical: (dir: -1 | 0 | 1) => void;
  onPingEnemy: () => void;
  onPingMapPoint: (worldX: number, worldZ: number) => void;
  onToggleMic: () => void;
  onCycleVoiceMode: () => void;
  onToggleVoiceChannel: () => void;
  onToggleMutePeer: (peerId: string) => void;
  onPushToTalk: (active: boolean) => void;
  onTouchJoystick: (x: number, z: number, sprint: boolean) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchFire: (firing: boolean) => void;
  onTouchJump: (down: boolean) => void;
  onCollectDropItem: (dropId: number, itemId: string) => void;
  onCollectDropWeapons: (dropId: number) => void;
  onCollectAllDrop: (dropId: number) => void;
  onCloseDrop: () => void;
  onSpectateNext: () => void;
  onSpectatePrev: () => void;
  onSpectateLike: () => void;
  onSpectateFinish: () => void;
  onToggleClashShop: () => void;
  onBuyClashItem: (itemId: string) => { ok: boolean; message: string } | void;
  onSkipClashBuy: () => void;
  onToggleSprint?: () => void;
  onVehicleBoost?: (active: boolean) => void;
  onVehicleHorn?: () => void;
  onInventoryOpenChange?: (open: boolean) => void;
  onDropWeapon?: (slotIdx: number) => void;
  onEquipScope?: (variant: HoloScopeType) => void;
  onDropAttachment?: (kind: 'scope' | 'silencer' | 'stock' | 'mag') => void;
  onDropSupply?: (
    kind: 'medkit' | 'frag' | 'smoke' | 'ice_wall' | 'drone' | 'ammo',
    ammoCaliber?: AmmoCaliber,
    amount?: number,
  ) => void;
  onPickupNearbyLoot?: (uid: string) => void;
  ownedItems?: string[];
  onPlayEmote?: (id: EmoteId) => void;
  onPeek?: (dir: -1 | 0 | 1) => void;
  onHoldBreath?: (active: boolean) => void;
  onBuyVendingItem?: (itemId: VendingShopItemHud['id']) => boolean | void;
  onCloseVending?: () => void;
  onSkipPrematchWait?: () => void;
  onReplayKillcam?: () => void;
}

export const MatchHud: React.FC<MatchHudProps> = React.memo(({
  hud,
  loadout,
  rankedPoints,
  killFeed,
  damageNumbers,
  notifications,
  onUiClick,
  onBindMinimap,
  onBindTeammateOverlay,
  onToggleExpandMap,
  onUpdateLoadout,
  onApplyHudPreset,
  onTogglePause,
  onQuitToLobby,
  onInteract,
  onExitVehicle,
  onReload,
  onSwitchWeapon,
  onCycleWeapon,
  onToggleAds,
  onToggleCrouch,
  onCycleCamera,
  onCycleScope,
  onThrowGrenade,
  onThrowSmokeGrenade,
  onThrowFlashbang,
  onThrowMolotov,
  onTriggerSlide,
  onSwitchTrainingWeapon,
  onToggleSilencer,
  onUseMedkit,
  onDeployIceWall,
  onStartIceWallPreview,
  onConfirmIceWallPreview,
  onCancelIceWallPreview,
  onToggleDrone,
  onDroneVertical,
  onPingEnemy,
  onPingMapPoint,
  onToggleMic,
  onCycleVoiceMode,
  onToggleVoiceChannel,
  onToggleMutePeer,
  onPushToTalk,
  onTouchJoystick,
  onTouchLook,
  onTouchFire,
  onTouchJump,
  onCollectDropItem,
  onCollectDropWeapons,
  onCollectAllDrop,
  onCloseDrop,
  onSpectateNext,
  onSpectatePrev,
  onSpectateLike,
  onSpectateFinish,
  onToggleClashShop,
  onBuyClashItem,
  onSkipClashBuy,
  onToggleSprint,
  onVehicleBoost,
  onVehicleHorn,
  onInventoryOpenChange,
  onDropWeapon,
  onEquipScope,
  onDropAttachment,
  onDropSupply,
  onPickupNearbyLoot,
  ownedItems = [],
  onPlayEmote,
  onPeek,
  onHoldBreath,
  onBuyVendingItem,
  onCloseVending,
  onSkipPrematchWait,
  onReplayKillcam,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const teammateOverlayRef = useRef<HTMLDivElement | null>(null);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [emoteWheelOpen, setEmoteWheelOpen] = useState(false);
  const [brokenEmoteImgs, setBrokenEmoteImgs] = useState<Record<string, boolean>>({});
  const [clashFeedback, setClashFeedback] = useState<string | null>(null);
  const [clashCategory, setClashCategory] = useState<'all' | 'weapon' | 'armor' | 'gear'>('all');
  const [failedDropImages, setFailedDropImages] = useState<Record<string, boolean>>({});
  const [crestBroken, setCrestBroken] = useState(false);
  const [bannerBroken, setBannerBroken] = useState(false);
  const [killBadgeBroken, setKillBadgeBroken] = useState(false);
  const [medkitBadgeBroken, setMedkitBadgeBroken] = useState(false);
  const [gearBadgeBroken, setGearBadgeBroken] = useState(false);
  const [modeEmblemBroken, setModeEmblemBroken] = useState(false);

  const ownedEmotes = useMemo(
    () => EMOTES.filter((em) => isEmoteOwned(em, ownedItems)),
    [ownedItems],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hud.paused || hud.hp <= 0 || hud.airState > 0 || hud.inVehicle || hud.spectator?.active) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      if (k === 'b' && !e.repeat) {
        e.preventDefault();
        setEmoteWheelOpen((prev) => {
          const next = !prev;
          if (next && document.pointerLockElement) {
            document.exitPointerLock();
          }
          return next;
        });
        return;
      }
      if (emoteWheelOpen && k >= '1' && k <= '6') {
        const idx = Number(k) - 1;
        const chosen = ownedEmotes[idx];
        if (chosen) {
          e.preventDefault();
          onPlayEmote?.(chosen.id);
          setEmoteWheelOpen(false);
        }
      } else if (emoteWheelOpen && k === 'escape') {
        setEmoteWheelOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [emoteWheelOpen, hud.airState, hud.hp, hud.inVehicle, hud.paused, hud.spectator?.active, onPlayEmote, ownedEmotes]);

  const joyState = useRef<{ id: number | null; ox: number; oy: number; dx: number; dy: number }>({
    id: null,
    ox: 0,
    oy: 0,
    dx: 0,
    dy: 0,
  });
  const joyActiveRingRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyIdleGuideRef = useRef<HTMLDivElement | null>(null);

  const joyDomPendingRef = useRef<{ active: boolean; ox: number; oy: number; dx: number; dy: number } | null>(null);
  const joyDomRafRef = useRef<number | null>(null);
  const joyDomAppliedRef = useRef<{ active: boolean; ox: number; oy: number; dx: number; dy: number }>({
    active: false,
    ox: -999,
    oy: -999,
    dx: 0,
    dy: 0,
  });

  const flushJoyDom = () => {
    joyDomRafRef.current = null;
    const next = joyDomPendingRef.current;
    if (!next) return;
    joyDomPendingRef.current = null;
    const prev = joyDomAppliedRef.current;
    const ring = joyActiveRingRef.current;
    const knob = joyKnobRef.current;
    const idle = joyIdleGuideRef.current;

    const activeChanged = next.active !== prev.active;
    const originChanged =
      next.active && (activeChanged || Math.abs(next.ox - prev.ox) >= 0.5 || Math.abs(next.oy - prev.oy) >= 0.5);
    const knobChanged =
      activeChanged || Math.abs(next.dx - prev.dx) >= 0.45 || Math.abs(next.dy - prev.dy) >= 0.45;

    if (ring) {
      if (activeChanged) {
        ring.style.opacity = next.active ? '1' : '0';
        if (!next.active) {
          ring.style.transform = 'translate3d(-999px, -999px, 0)';
        }
      }
      if (originChanged) {
        ring.style.transform = `translate3d(${(next.ox - 56).toFixed(1)}px, ${(next.oy - 56).toFixed(1)}px, 0)`;
      }
    }
    if (knob && knobChanged) {
      knob.style.transform = next.active
        ? `translate3d(${next.dx.toFixed(1)}px, ${next.dy.toFixed(1)}px, 0)`
        : 'translate3d(0px, 0px, 0)';
    }
    if (idle && activeChanged) {
      idle.style.opacity = next.active ? '0' : '1';
    }

    prev.active = next.active;
    if (next.active) {
      prev.ox = next.ox;
      prev.oy = next.oy;
      prev.dx = next.dx;
      prev.dy = next.dy;
    } else {
      prev.ox = -999;
      prev.oy = -999;
      prev.dx = 0;
      prev.dy = 0;
    }
  };

  // Coalesce 120–240Hz Android touch pointermove events into at most one GPU-composited DOM update per frame
  const updateJoyDom = (active: boolean, ox: number, oy: number, dx: number, dy: number) => {
    const pending = joyDomPendingRef.current;
    if (pending) {
      pending.active = active;
      pending.ox = ox;
      pending.oy = oy;
      pending.dx = dx;
      pending.dy = dy;
    } else {
      joyDomPendingRef.current = { active, ox, oy, dx, dy };
    }
    if (joyDomRafRef.current === null) {
      joyDomRafRef.current = requestAnimationFrame(flushJoyDom);
    }
  };

  useEffect(() => {
    return () => {
      if (joyDomRafRef.current !== null) {
        cancelAnimationFrame(joyDomRafRef.current);
        joyDomRafRef.current = null;
      }
    };
  }, []);

  // Automatically clear held on-foot joystick/fire state when entering or exiting a vehicle
  useEffect(() => {
    joyState.current.id = null;
    if (joyDomRafRef.current !== null) {
      cancelAnimationFrame(joyDomRafRef.current);
      joyDomRafRef.current = null;
    }
    joyDomPendingRef.current = null;
    joyDomAppliedRef.current = { active: false, ox: -999, oy: -999, dx: 0, dy: 0 };
    if (joyActiveRingRef.current) {
      joyActiveRingRef.current.style.opacity = '0';
      joyActiveRingRef.current.style.transform = 'translate3d(-999px, -999px, 0)';
    }
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
    if (joyIdleGuideRef.current) {
      joyIdleGuideRef.current.style.opacity = '1';
    }
    onTouchJoystick(0, 0, false);
    onTouchFire(false);
    setEmoteWheelOpen(false);
  }, [hud.inVehicle, onTouchFire, onTouchJoystick]);
  const lookTouch = useRef<{ id: number | null; x: number; y: number }>({ id: null, x: 0, y: 0 });

  useEffect(() => {
    if (hud.paused || hud.spectator?.active) {
      if (joyState.current.id !== null) {
        joyState.current.id = null;
        joyState.current.dx = 0;
        joyState.current.dy = 0;
        updateJoyDom(false, 0, 0, 0, 0);
        onTouchJoystick(0, 0, false);
      }
      lookTouch.current.id = null;
    }
  }, [hud.paused, hud.spectator?.active, onTouchJoystick]);

  const bindMinimapCanvas = useCallback(
    (node: HTMLCanvasElement | null) => {
      minimapRef.current = node;
      onBindMinimap(node);
    },
    [onBindMinimap],
  );

  useEffect(() => {
    onBindTeammateOverlay?.(teammateOverlayRef.current);
    return () => onBindTeammateOverlay?.(null);
  }, [onBindTeammateOverlay]);

  useEffect(() => {
    onToggleExpandMap(mapExpanded);
  }, [mapExpanded, onToggleExpandMap]);

  const setInventoryVisible = (next: boolean) => {
    setInventoryOpen(next);
    onInventoryOpenChange?.(next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hud.paused || hud.spectator?.active || hud.activeDrop) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const code = e.code;
      if (code === 'Tab' || code === 'KeyI') {
        e.preventDefault();
        setInventoryOpen((prev) => {
          const next = !prev;
          onInventoryOpenChange?.(next);
          return next;
        });
      } else if (code === 'Escape' && inventoryOpen) {
        e.preventDefault();
        setInventoryOpen(false);
        onInventoryOpenChange?.(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.paused, hud.spectator?.active, hud.activeDrop, inventoryOpen, onInventoryOpenChange]);

  useEffect(() => {
    if (!hud.paused && customizerOpen) {
      setCustomizerOpen(false);
    }
  }, [hud.paused, customizerOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === loadout.keybinds.map) {
        setMapExpanded((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loadout.keybinds.map]);

  const hudLayout = mergeHudLayout(loadout.hudLayout);
  const hudCustom = mergeHudCustom(loadout.hudCustom);
  const themeCfg = HUD_THEMES[hudCustom.theme];
  const accent = hudCustom.accentColor;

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
        ? 'rounded-xl'
        : 'rounded-full';

  const plateStyle = (accented = false): React.CSSProperties => ({
    background: hudCustom.panelStyle === 'minimal' ? 'rgba(8, 13, 22, 0.36)' : themeCfg.plateBg,
    border: `1px solid ${accented ? `${accent}3d` : 'rgba(255, 255, 255, 0.09)'}`,
    boxShadow: accented
      ? `0 10px 28px rgba(0, 0, 0, 0.32), inset 0 1px 0 ${accent}2e, inset 0 0 0 0.5px rgba(255,255,255,0.06)`
      : '0 8px 24px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
  });

  const isCustomPositioned = (id: HudModuleId): boolean => {
    const m = hudLayout[id];
    const def = DEFAULT_HUD_LAYOUT[id];
    return Math.abs(m.xPct - def.xPct) > 1.5 || Math.abs(m.yPct - def.yPct) > 1.5;
  };

  const getModStyle = (id: HudModuleId, minEdgePx = 72, minEdgeYPx = 28): React.CSSProperties => {
    const m = hudLayout[id];
    const effectiveScale = Number((m.scale * hudCustom.globalScale).toFixed(3));
    const scalePad = Math.max(1, effectiveScale);
    const padX = Math.round(minEdgePx * scalePad);
    const padY = Math.round(minEdgeYPx * scalePad);
    return {
      left: `clamp(calc(var(--sal) + ${padX}px), ${m.xPct}%, calc(100vw - var(--sar) - ${padX}px))`,
      top: `clamp(calc(var(--sat) + ${padY}px), ${m.yPct}%, calc(100dvh - var(--sab) - ${padY}px))`,
      transform: `translate(-50%, -50%) scale(${effectiveScale})`,
      opacity: Number((m.opacity * hudCustom.globalOpacity).toFixed(3)),
    };
  };

  const getGridModStyle = (
    id: HudModuleId,
    origin: string,
    minEdgePx = 72,
    minEdgeYPx = 28,
  ): { isFreeform: boolean; style: React.CSSProperties } => {
    const m = hudLayout[id];
    if (isCustomPositioned(id)) {
      return { isFreeform: true, style: getModStyle(id, minEdgePx, minEdgeYPx) };
    }
    const effectiveScale = Number((m.scale * hudCustom.globalScale).toFixed(3));
    return {
      isFreeform: false,
      style: {
        opacity: Number((m.opacity * hudCustom.globalOpacity).toFixed(3)),
        transform: effectiveScale !== 1 ? `scale(${effectiveScale})` : undefined,
        transformOrigin: origin,
      },
    };
  };

  const getFixedJoystickOrigin = (): { ox: number; oy: number } => {
    const m = hudLayout.joystick;
    const { width: vw, height: vh } = getLogicalViewportSize();
    const ox = Math.max(64, Math.min(vw * 0.45, (vw * m.xPct) / 100));
    const oy = Math.max(96, Math.min(vh - 64, (vh * m.yPct) / 100));
    return { ox, oy };
  };

  const isSpectating = Boolean(hud.spectator?.active);
  const isPrematch = Boolean(hud.prematch?.active);
  const prematchData = hud.prematch ?? null;
  const spec = hud.spectator;
  const isRanked = hud.matchMode === 'ranked';
  const rankInfo = resolveRankTier(rankedPoints);
  const modeEmblemUrl = isRanked ? getRankEmblemImage(rankInfo.badgeTier) : CLASSIC_MODE_EMBLEM_URL;

  const alivePct = Math.round((hud.alive / Math.max(1, hud.total)) * 100);
  const progVal = hud.reloading > 0 ? hud.reloading : hud.healing > 0 ? hud.healing : 0;
  const visibleNotifications = notifications.slice(-1);

  const renderCodmHitmarker = () => {
    if (hud.hitMarker === 'none') return null;
    const isKill = hud.hitMarker === 'kill';
    const isHead = hud.hitMarker === 'head';
    const isArmor = hud.hitMarker === 'armor';
    const col = isKill ? '#ff2a3c' : isHead ? '#fbbf24' : isArmor ? '#38bdf8' : '#ffffff';
    const shadow = isKill
      ? '0 0 8px rgba(255,42,60,0.95), 0 0 2px #000'
      : isHead
        ? '0 0 8px rgba(251,191,36,0.95), 0 0 2px #000'
        : isArmor
          ? '0 0 6px rgba(56,189,248,0.9), 0 0 2px #000'
          : '0 0 3px rgba(0,0,0,0.95)';
    const offset = isKill ? 10 : isHead ? 9 : 8;
    const len = isKill ? 11 : isHead ? 10 : 8;
    const thick = isKill || isHead ? 2.5 : 2;
    const angles = [45, 135, 225, 315];

    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {angles.map((deg) => (
          <div
            key={deg}
            className="absolute"
            style={{
              transform: `rotate(${deg}deg) translateX(${offset}px)`,
              width: `${len}px`,
              height: `${thick}px`,
              backgroundColor: col,
              boxShadow: shadow,
              borderRadius: '1px',
            }}
          />
        ))}
        {(isKill || isHead) &&
          angles.map((deg) => (
            <div
              key={`outer_${deg}`}
              className="absolute"
              style={{
                transform: `rotate(${deg}deg) translateX(${offset + 8}px)`,
                width: '5px',
                height: '2px',
                backgroundColor: isKill ? '#ff2a3c' : '#fde68a',
                boxShadow: shadow,
                opacity: 0.92,
                borderRadius: '1px',
              }}
            />
          ))}
      </div>
    );
  };

  const renderCustomCrosshair = () => {
    const gap = Math.max(4, Math.round((7 + hud.crosshairSpread) * hudCustom.crosshairSize));
    const barLen = Math.max(7, Math.round(10 * hudCustom.crosshairSize));
    const isFpReflexAds = hud.ads && !hud.scoped && hud.cameraMode === 0 && hud.weaponIndex >= 0;
    const baseCol =
      hud.hitMarker === 'kill'
        ? '#ff2a3c'
        : hud.hitMarker === 'head'
          ? '#fbbf24'
          : hud.hitMarker === 'armor'
            ? '#38bdf8'
            : hud.hitMarker === 'body'
              ? '#ef4444'
              : hudCustom.crosshairColor;

    if (isFpReflexAds) {
      return (
        <div className="relative w-16 h-16 flex items-center justify-center">
          {/* Crisp CODM 1st-Person Red Dot / EOTech Holographic Center Reticle */}
          <div
            className="w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor: '#ff2e43',
              boxShadow: '0 0 8px rgba(255,46,67,0.98), 0 0 2px #fff',
            }}
          />
          <div
            className="absolute w-7 h-7 rounded-full border border-rose-500/55"
            style={{ boxShadow: '0 0 8px rgba(255,46,67,0.35)' }}
          />
          {renderCodmHitmarker()}
        </div>
      );
    }

    return (
      <div className="relative w-16 h-16 flex items-center justify-center">
        {hudCustom.crosshairStyle === 'dot' ? (
          <div
            className="rounded-full"
            style={{
              width: Math.max(5, Math.round(6 * hudCustom.crosshairSize)),
              height: Math.max(5, Math.round(6 * hudCustom.crosshairSize)),
              backgroundColor: baseCol,
              boxShadow: `0 0 0 1.5px rgba(0,0,0,0.85), 0 0 10px ${baseCol}`,
            }}
          />
        ) : hudCustom.crosshairStyle === 'circle' ? (
          <>
            <div
              className="rounded-full transition-all duration-75"
              style={{
                width: Math.round((20 + hud.crosshairSpread * 1.4) * hudCustom.crosshairSize),
                height: Math.round((20 + hud.crosshairSpread * 1.4) * hudCustom.crosshairSize),
                border: `2px solid ${baseCol}`,
                boxShadow: '0 0 4px rgba(0,0,0,0.9)',
              }}
            />
            <div
              className="absolute w-1 h-1 rounded-full"
              style={{ backgroundColor: baseCol, boxShadow: '0 0 2px #000' }}
            />
          </>
        ) : (
          <>
            <div
              className="w-1 h-1 rounded-full"
              style={{ backgroundColor: baseCol, boxShadow: '0 0 2px #000' }}
            />
            <div
              className="absolute w-0.5 shadow-[0_0_2px_#000]"
              style={{ height: barLen, transform: `translateY(-${gap}px)`, backgroundColor: baseCol }}
            />
            <div
              className="absolute w-0.5 shadow-[0_0_2px_#000]"
              style={{ height: barLen, transform: `translateY(${gap}px)`, backgroundColor: baseCol }}
            />
            <div
              className="absolute h-0.5 shadow-[0_0_2px_#000]"
              style={{ width: barLen, transform: `translateX(-${gap}px)`, backgroundColor: baseCol }}
            />
            <div
              className="absolute h-0.5 shadow-[0_0_2px_#000]"
              style={{ width: barLen, transform: `translateX(${gap}px)`, backgroundColor: baseCol }}
            />
            {hudCustom.crosshairStyle === 'tactical' && (
              <div
                className="absolute rounded-full border opacity-45"
                style={{
                  width: Math.round((22 + hud.crosshairSpread) * hudCustom.crosshairSize),
                  height: Math.round((22 + hud.crosshairSpread) * hudCustom.crosshairSize),
                  borderColor: baseCol,
                }}
              />
            )}
          </>
        )}

        {renderCodmHitmarker()}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Realistic Radial Crimson-Edge Impact Vignette (keeps center sightline crisp) */}
      {hud.damageFlash > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-75"
          style={{
            opacity: Math.min(1, hud.damageFlash * 1.15),
            background:
              'radial-gradient(ellipse at center, rgba(185,28,28,0) 44%, rgba(153,27,27,0.34) 76%, rgba(127,29,29,0.72) 100%)',
            boxShadow: 'inset 0 0 64px rgba(220,38,38,0.55)',
          }}
        />
      )}

      {/* Sleek Curved Tactical Directional Damage Arc */}
      {hud.damageDirectionRad !== null && (
        <div
          className="fixed left-1/2 top-1/2 w-56 h-56 sm:w-64 sm:h-64 -ml-28 -mt-28 sm:-ml-32 sm:-mt-32 pointer-events-none"
          style={{ transform: `rotate(${hud.damageDirectionRad}rad)` }}
        >
          <svg
            viewBox="0 0 200 200"
            className="w-full h-full drop-shadow-[0_0_12px_rgba(239,68,68,0.92)]"
            aria-hidden="true"
          >
            <path
              d="M 52 24 A 88 88 0 0 1 148 24"
              fill="none"
              stroke="url(#dmgArcGrad)"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <polygon points="100,4 91,18 109,18" fill="#fca5a5" />
            <defs>
              <linearGradient id="dmgArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="rgba(239,68,68,0)" />
                <stop offset="35%" stopColor="rgba(239,68,68,0.95)" />
                <stop offset="50%" stopColor="rgba(254,202,202,1)" />
                <stop offset="65%" stopColor="rgba(239,68,68,0.95)" />
                <stop offset="100%" stopColor="rgba(239,68,68,0)" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      )}

      {/* Directional Nearby Enemy Sound & Movement Indicators */}
      {!isSpectating &&
        hud.airState === 0 &&
        hud.nearbyThreats &&
        hud.nearbyThreats.length > 0 &&
        hud.nearbyThreats.map((cue) => {
          const isHot = cue.kind === 'gunshot' || cue.distM <= 16;
          const isMid = cue.kind === 'vehicle' || cue.distM <= 32;
          const cueColor = isHot ? '#ef4444' : isMid ? '#f59e0b' : '#38bdf8';
          return (
            <div
              key={cue.id}
              className="fixed left-1/2 top-1/2 w-64 h-64 sm:w-72 sm:h-72 -ml-32 -mt-32 sm:-ml-36 sm:-mt-36 pointer-events-none"
              style={{
                transform: `rotate(${cue.relRad}rad)`,
                opacity: Math.max(0.35, Math.min(0.95, cue.intensity)),
              }}
            >
              <div className="flex flex-col items-center pt-1">
                <div
                  className="w-11 h-2 rounded-full"
                  style={{
                    backgroundColor: cueColor,
                    boxShadow: `0 0 10px ${cueColor}`,
                  }}
                />
                <div
                  className="mt-1 px-1.5 py-0.5 rounded bg-slate-950/90 border text-[9px] font-mono-num font-bold leading-none"
                  style={{
                    borderColor: cueColor,
                    color: cueColor,
                    transform: `rotate(${-cue.relRad}rad)`,
                  }}
                >
                  {cue.kind === 'gunshot'
                    ? 'TIRO '
                    : cue.kind === 'vehicle'
                      ? 'VEÍC '
                      : cue.kind === 'sprint'
                        ? 'CORRIDA '
                        : 'PASSOS '}
                  {cue.distM}m
                </div>
              </div>
            </div>
          );
        })}

      {/* Scope & FLIR Infrared Thermal 4x/8x ADS Overlays */}
      {hud.scoped && (
        <div
          className="fixed inset-0 pointer-events-none overflow-hidden"
          style={{
            background: hud.thermalActive
              ? 'radial-gradient(circle at center, rgba(16, 26, 78, 0.28) 0%, rgba(28, 12, 64, 0.34) 26%, rgba(4, 7, 16, 0.97) 30.5%)'
              : 'radial-gradient(circle at center, transparent 28%, rgba(4, 7, 12, 0.96) 29.5%)',
          }}
        >
          {/* FLIR Infrared Bolometer Scanlines & Heat Signature Targets */}
          {hud.thermalActive && (
            <>
              <div
                className="absolute inset-0 opacity-25"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(0deg, rgba(125,211,252,0.16) 0px, rgba(125,211,252,0.16) 1px, transparent 1px, transparent 4px)',
                }}
              />
              {/* Live Incandescent Thermal Heat Signatures (Enemies & Zombies) */}
              {hud.thermalTargets.map((t) => {
                const isZombie = t.kind === 'zombie';
                return (
                  <div
                    key={t.id}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${(t.x * 100).toFixed(2)}%`,
                      top: `${(t.y * 100).toFixed(2)}%`,
                    }}
                  >
                    {/* Glowing FLIR thermal body heat signature */}
                    <div
                      className="rounded-full blur-[3px]"
                      style={{
                        width: `${Math.round(t.sizePx * 0.68)}px`,
                        height: `${Math.round(t.sizePx * 1.15)}px`,
                        background: isZombie
                          ? 'radial-gradient(ellipse at center, #fef08a 12%, #f97316 48%, #dc2626 78%, transparent 100%)'
                          : 'radial-gradient(ellipse at center, #ffffff 18%, #fde047 46%, #f97316 74%, rgba(220,38,38,0.2) 96%, transparent 100%)',
                        opacity: 0.78,
                      }}
                    />
                    {/* Tactical FLIR corner lock-on bracket + distance */}
                    <div
                      className="absolute inset-[-4px] border border-amber-300/80 rounded-sm"
                      style={{
                        borderColor: isZombie ? 'rgba(248,113,113,0.92)' : 'rgba(253,224,71,0.92)',
                        boxShadow: isZombie
                          ? '0 0 10px rgba(239,68,68,0.65)'
                          : '0 0 10px rgba(251,191,36,0.65)',
                      }}
                    />
                    <div
                      className="absolute left-1/2 -top-4 -translate-x-1/2 whitespace-nowrap px-1 py-0.5 rounded bg-slate-950/85 font-mono-num text-[9px] font-bold tracking-wider"
                      style={{ color: isZombie ? '#fca5a5' : '#fef08a' }}
                    >
                      {isZombie ? '☠ ZUMBI' : '🔥 CALOR'} {t.distM}m
                    </div>
                  </div>
                );
              })}

              {/* Thermal Scope Rim & Mil-Dot Rangefinder Ring */}
              <div
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                style={{
                  width: 'min(58vw, 58vh)',
                  height: 'min(58vw, 58vh)',
                  borderColor: hud.scopeVariant === 5 ? 'rgba(255,61,0,0.65)' : 'rgba(251,146,60,0.6)',
                  boxShadow:
                    hud.scopeVariant === 5
                      ? 'inset 0 0 42px rgba(255,23,68,0.22), 0 0 28px rgba(30,27,75,0.8)'
                      : 'inset 0 0 36px rgba(251,146,60,0.18), 0 0 24px rgba(30,27,75,0.75)',
                }}
              />
            </>
          )}

          {/* Precision CODM Calibrated Mil-Dot Sniper Stadia & Optical Bezel */}
          {!hud.thermalActive && (
            <div
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-700/75"
              style={{
                width: 'min(58vw, 58vh)',
                height: 'min(58vw, 58vh)',
                boxShadow: 'inset 0 0 42px rgba(2,6,14,0.68), 0 0 0 6px rgba(8,12,20,0.85)',
              }}
            />
          )}
          <div
            className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2"
            style={{ backgroundColor: hud.thermalActive ? 'rgba(253, 224, 71, 0.58)' : 'rgba(6, 10, 16, 0.84)' }}
          />
          <div
            className="absolute top-1/2 left-0 right-0 h-px -translate-y-1/2"
            style={{ backgroundColor: hud.thermalActive ? 'rgba(253, 224, 71, 0.58)' : 'rgba(6, 10, 16, 0.84)' }}
          />
          {/* Calibrated Mil-Dot Elevation & Windage Hash Ticks */}
          {[-96, -64, -32, 32, 64, 96].map((px) => (
            <div
              key={`v_${px}`}
              className="absolute left-1/2 top-1/2 -translate-x-1/2"
              style={{
                transform: `translate(-50%, ${px}px)`,
                width: px > 0 ? `${Math.max(8, 22 - px * 0.12)}px` : '10px',
                height: '1.5px',
                backgroundColor: hud.thermalActive ? 'rgba(253, 224, 71, 0.72)' : 'rgba(10, 14, 22, 0.88)',
              }}
            />
          ))}
          {[-96, -64, -32, 32, 64, 96].map((px) => (
            <div
              key={`h_${px}`}
              className="absolute left-1/2 top-1/2 -translate-y-1/2"
              style={{
                transform: `translate(${px}px, -50%)`,
                width: '1.5px',
                height: '9px',
                backgroundColor: hud.thermalActive ? 'rgba(253, 224, 71, 0.72)' : 'rgba(10, 14, 22, 0.88)',
              }}
            />
          ))}
          <div
            className="absolute left-1/2 top-1/2 w-2 h-2 -ml-1 -mt-1 rounded-full shadow-[0_0_10px_currentColor]"
            style={{
              backgroundColor:
                hud.scopeVariant === 5 ? '#ff1744' : hud.scopeVariant === 4 ? '#fb923c' : '#ef4444',
              color:
                hud.scopeVariant === 5 ? '#ff1744' : hud.scopeVariant === 4 ? '#fb923c' : '#ef4444',
            }}
          />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 flex items-center justify-center">
            {renderCodmHitmarker()}
          </div>

          {/* Scope Magnification & FLIR Telemetry Readout */}
          {hud.thermalActive && (
            <div className="absolute left-[13vw] top-[14vh] flex flex-col gap-1 font-mono-num">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950/88 border border-orange-500/50 text-orange-300 text-xs font-bold tracking-wider">
                <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                <span>FLIR INFRAVERMELHO · {hud.scopeZoomLabel}</span>
              </div>
              <div className="px-2.5 py-0.5 rounded bg-slate-950/75 text-[11px] font-bold text-amber-200/90">
                CONTATOS TÉRMICOS: {hud.thermalTargets.length}
                {hud.zombiesAlive > 0 ? ` · ☠ ${hud.zombiesAlive} ZUMBIS` : ''}
              </div>
            </div>
          )}

          {/* Sniper Hold-Breath Stamina & Interactive Peek Controls */}
          <div
            data-hud-interactive="true"
            className="absolute left-1/2 bottom-[10.5vh] -translate-x-1/2 flex items-center gap-2 font-mono-num pointer-events-auto"
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onPeek?.(-1);
              }}
              className={`px-2.5 py-2 rounded border text-[10px] font-bold tracking-wider uppercase transition-colors ${
                hud.peekDir === -1
                  ? 'bg-amber-500/30 border-amber-400 text-amber-200'
                  : 'bg-slate-950/85 border-white/15 text-slate-300 hover:border-amber-400/60'
              }`}
              aria-label="Inclinar à esquerda"
            >
              ◄ Q
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onHoldBreath?.(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onHoldBreath?.(false);
              }}
              onPointerCancel={() => onHoldBreath?.(false)}
              onPointerLeave={() => onHoldBreath?.(false)}
              className="flex flex-col items-center gap-1 px-3 py-1.5 rounded bg-slate-950/88 border border-white/15 min-w-[176px] active:border-sky-400/70"
            >
              <div className="w-full flex items-center justify-between text-[10px] font-bold tracking-wider uppercase">
                <span className={hud.breathHolding ? 'text-sky-300' : 'text-slate-300'}>
                  {hud.breathHolding ? 'FÔLEGO PRESO' : 'FÔLEGO [SHIFT]'}
                </span>
                <span className={hud.breathHolding ? 'text-sky-200' : 'text-slate-400'}>
                  {Math.round(hud.breathPct ?? 100)}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-sm bg-slate-900 overflow-hidden border border-white/10">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${Math.max(0, Math.min(100, Math.round(hud.breathPct ?? 100)))}%`,
                    backgroundColor: hud.breathHolding
                      ? '#38bdf8'
                      : (hud.breathPct ?? 100) < 28
                        ? '#ef4444'
                        : '#94a3b8',
                  }}
                />
              </div>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onPeek?.(1);
              }}
              className={`px-2.5 py-2 rounded border text-[10px] font-bold tracking-wider uppercase transition-colors ${
                hud.peekDir === 1
                  ? 'bg-amber-500/30 border-amber-400 text-amber-200'
                  : 'bg-slate-950/85 border-white/15 text-slate-300 hover:border-amber-400/60'
              }`}
              aria-label="Inclinar à direita"
            >
              E ►
            </button>
          </div>

          <span
            className={`absolute right-[14vw] bottom-[14vh] font-display text-xl font-bold drop-shadow ${
              hud.thermalActive ? 'text-orange-400' : 'text-amber-300'
            }`}
          >
            {hud.scopeZoomLabel}
          </span>
        </div>
      )}

      {/* Tactical Peek Controls when aiming (ADS) or currently leaning outside sniper scope */}
      {!isSpectating && !hud.scoped && !hud.inVehicle && !hud.droneActive && !hud.paused && (hud.ads || Boolean(hud.peekDir)) ? (
        <div
          data-hud-interactive="true"
          className="fixed left-1/2 top-[13.5vh] -translate-x-1/2 z-20 flex items-center gap-1.5 font-mono-num pointer-events-auto"
        >
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onPeek?.(-1);
            }}
            className={`px-2.5 py-1 rounded border text-[10px] font-bold tracking-widest uppercase transition-colors ${
              hud.peekDir === -1
                ? 'bg-amber-500/35 border-amber-400 text-amber-200'
                : 'bg-slate-950/80 border-white/15 text-slate-300 hover:border-amber-400/50'
            }`}
          >
            ◄ PEEK [Q]
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onPeek?.(1);
            }}
            className={`px-2.5 py-1 rounded border text-[10px] font-bold tracking-widest uppercase transition-colors ${
              hud.peekDir === 1
                ? 'bg-amber-500/35 border-amber-400 text-amber-200'
                : 'bg-slate-950/80 border-white/15 text-slate-300 hover:border-amber-400/50'
            }`}
          >
            PEEK [E] ►
          </button>
        </div>
      ) : null}

      {/* Holographic Reflex Sights (Variants 1 = Red Dot, 2 = EOTech Cyan, 3 = Holo 2x Green) */}
      {!isSpectating && !hud.scoped && hud.ads && hud.scopeVariant >= 1 && hud.scopeVariant <= 3 && !hud.droneActive && (() => {
        const sv = hud.scopeVariant;
        const holoCol = sv === 3 ? '#4ade80' : sv === 2 ? '#22d3ee' : '#ef4444';
        return (
          <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
            <div
              className="relative w-44 h-44 sm:w-52 sm:h-52 rounded-2xl border-2 flex items-center justify-center"
              style={{
                borderColor: 'rgba(15,23,42,0.82)',
                boxShadow: `0 0 0 3px rgba(15,23,42,0.55), inset 0 0 28px ${holoCol}18`,
                background: `radial-gradient(circle at center, ${holoCol}10 0%, transparent 72%)`,
              }}
            >
              <svg viewBox="0 0 100 100" className="w-24 h-24 drop-shadow-[0_0_6px_rgba(0,0,0,0.9)]">
                {sv === 1 && (
                  <>
                    <circle cx="50" cy="50" r="18" fill="none" stroke={holoCol} strokeWidth="1.2" strokeOpacity="0.65" />
                    <circle cx="50" cy="50" r="2.8" fill={holoCol} />
                  </>
                )}
                {sv === 2 && (
                  <>
                    <circle cx="50" cy="50" r="24" fill="none" stroke={holoCol} strokeWidth="2.2" strokeDasharray="12 5" />
                    <line x1="50" y1="18" x2="50" y2="27" stroke={holoCol} strokeWidth="2" />
                    <line x1="50" y1="73" x2="50" y2="82" stroke={holoCol} strokeWidth="2" />
                    <line x1="18" y1="50" x2="27" y2="50" stroke={holoCol} strokeWidth="2" />
                    <line x1="73" y1="50" x2="82" y2="50" stroke={holoCol} strokeWidth="2" />
                    <circle cx="50" cy="50" r="2.5" fill="#ffffff" />
                  </>
                )}
                {sv === 3 && (
                  <>
                    <circle cx="50" cy="50" r="28" fill="none" stroke={holoCol} strokeWidth="1.4" strokeOpacity="0.8" />
                    <path d="M40 58 L50 47 L60 58" fill="none" stroke={holoCol} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    <line x1="50" y1="53" x2="50" y2="70" stroke={holoCol} strokeWidth="1.4" strokeDasharray="3 3" />
                    <circle cx="50" cy="49" r="1.8" fill="#ffffff" />
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                {renderCodmHitmarker()}
              </div>
              <span
                className="absolute -bottom-5 px-2 py-0.5 rounded bg-slate-950/90 border border-white/15 font-mono-num text-[10px] font-bold"
                style={{ color: holoCol }}
              >
                {hud.scopeLabel} · {hud.scopeZoomLabel}
              </span>
            </div>
          </div>
        );
      })()}

      {/* Recon Drone Camera Overlay */}
      {hud.droneActive && (
        <div className="fixed inset-0 pointer-events-none">
          <div className="absolute inset-4 sm:inset-8 border border-cyan-400/35 rounded-xl">
            <div className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-cyan-300 rounded-tl-xl" />
            <div className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-cyan-300 rounded-tr-xl" />
            <div className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-cyan-300 rounded-bl-xl" />
            <div className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-cyan-300 rounded-br-xl" />
          </div>

          <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-[#07131f]/90 border border-cyan-400/50 rounded-xl px-4 py-2.5 flex items-center gap-4 shadow-xl">
            <div className="flex items-center gap-2 text-cyan-300 font-display font-bold text-xs sm:text-sm tracking-wide">
              <Radar className="w-4 h-4 shrink-0" />
              <span>DRONE DE RECONHECIMENTO</span>
            </div>
            <div className="h-4 w-px bg-cyan-400/25" />
            <div className="font-mono-num text-xs text-white font-bold">
              {hud.droneTimeLeft.toFixed(1)}s
            </div>
            <div className="w-20 sm:w-28 h-1.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all duration-100"
                style={{ width: `${Math.min(100, (hud.droneTimeLeft / 15) * 100)}%` }}
              />
            </div>
            <span className="hidden sm:inline font-mono-num text-[11px] text-cyan-200">
              Alt {hud.droneAltitude}m · Marcados: {hud.droneMarkedCount}
            </span>
            <button
              data-hud-interactive="true"
              onClick={onToggleDrone}
              className="pointer-events-auto px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] whitespace-nowrap cursor-pointer"
            >
              Recolher [{formatKeyLabel(loadout.keybinds.drone)}]
            </button>
          </div>

          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-cyan-300 shadow-[0_0_6px_#22d3ee]" />
            <div className="absolute inset-0 rounded-full border border-cyan-400/50" />
          </div>
        </div>
      )}

      {/* Dynamic Custom Center Crosshair + Hitmarker (shown on foot, in helicopter, or during vehicle Drive-By lean-out) */}
      {!isPrematch && !isSpectating && !hud.scoped && !(hud.ads && hud.scopeVariant >= 1 && hud.scopeVariant <= 3) && !hud.paused && !hud.droneActive && (!hud.inVehicle || hud.vehicleType === 'heli' || Boolean(hud.vehicleLeanOut)) && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          {renderCustomCrosshair()}
        </div>
      )}

      {/* 3D World-Projected Friend Overhead Nameplates & Off-Screen Edge Locators (60 FPS zero-GC DOM sync) */}
      <div
        ref={teammateOverlayRef}
        className="pointer-events-none fixed inset-0 z-[5] overflow-hidden"
        style={{ display: !hud.paused && !isSpectating && hud.squadTeammates.length > 0 ? 'block' : 'none' }}
      >
        {hud.squadTeammates.map((ally) => {
          const hpColor = ally.hp < 35 ? '#f87171' : ally.hp < 65 ? '#fbbf24' : ally.colorHex;
          return (
            <div
              key={ally.id}
              data-ally-id={ally.id}
              className="fixed left-0 top-0 opacity-0 will-change-transform transition-opacity duration-100"
            >
              {/* Child 0: On-Screen Overhead Nameplate anchored cleanly above the friend's head */}
              <div className="hidden flex-col items-center origin-bottom">
                <div
                  className="rounded-md bg-[#070d18]/90 px-2 py-1 shadow-[0_4px_14px_rgba(0,0,0,0.65)] border"
                  style={{
                    borderColor: `${ally.colorHex}aa`,
                    boxShadow: `0 4px 14px rgba(0,0,0,0.65), inset 0 1.5px 0 ${ally.colorHex}`,
                  }}
                >
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <span
                      className="w-4 h-4 rounded-[3px] font-mono-num text-[10px] font-black text-[#06101d] flex items-center justify-center shrink-0 leading-none"
                      style={{ backgroundColor: ally.colorHex }}
                    >
                      {ally.slotNumber}
                    </span>
                    {ally.verified && <VerifiedVBadge size="xs" />}
                    <span
                      className={`text-[11px] font-extrabold tracking-tight max-w-[116px] truncate leading-tight ${
                        ally.hasElitePass
                          ? 'elite-pass-name'
                          : ally.speaking && !ally.muted
                            ? 'text-emerald-300'
                            : 'text-white'
                      }`}
                    >
                      {ally.nick}
                    </span>
                    {ally.speaking && !ally.muted && (
                      <Volume2 className="w-3 h-3 text-emerald-400 shrink-0" />
                    )}
                    <span
                      className="font-mono-num text-[10px] font-bold leading-none pl-0.5"
                      style={{ color: ally.colorHex }}
                    >
                      {ally.distanceM}m
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <div className="h-[3.5px] flex-1 min-w-[54px] rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="h-full transition-all duration-150"
                        style={{ width: `${Math.max(0, Math.min(100, ally.hp))}%`, backgroundColor: hpColor }}
                      />
                    </div>
                    {ally.statusLabel && (
                      <span className="text-[8.5px] font-bold uppercase tracking-wider text-slate-300 leading-none whitespace-nowrap">
                        {ally.statusLabel}
                      </span>
                    )}
                  </div>
                </div>
                <div
                  className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent"
                  style={{ borderTopColor: ally.colorHex }}
                />
              </div>

              {/* Child 1: Off-Screen Edge Directional Locator */}
              <div className="hidden relative items-center justify-center -translate-x-1/2 -translate-y-1/2">
                {/* Child 1.0: Rotating directional arrow orbiting the circular slot badge */}
                <div className="pointer-events-none absolute -inset-3 flex items-center justify-end">
                  <svg width="11" height="12" viewBox="0 0 11 12" fill="none" className="drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                    <path
                      d="M1.2 1.2L9.8 6L1.2 10.8L3.4 6L1.2 1.2Z"
                      fill={ally.colorHex}
                      stroke="#06101d"
                      strokeWidth="1.2"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                {/* Circular Slot Number Core */}
                <div
                  className="w-6 h-6 rounded-full border-2 border-white flex items-center justify-center shadow-[0_2px_10px_rgba(0,0,0,0.75)]"
                  style={{ backgroundColor: ally.colorHex }}
                >
                  <span className="font-mono-num text-[11px] font-black text-[#06101d] leading-none">
                    {ally.slotNumber}
                  </span>
                </div>

                {/* Upright Compact Friend Name + Distance Tag */}
                <div
                  className="absolute top-full mt-1 left-1/2 -translate-x-1/2 rounded bg-[#070d18]/92 border px-1.5 py-0.5 flex items-center gap-1 whitespace-nowrap shadow-[0_2px_8px_rgba(0,0,0,0.75)]"
                  style={{ borderColor: `${ally.colorHex}88` }}
                >
                  <span className="text-[10px] font-bold text-white max-w-[78px] truncate leading-none">
                    {ally.nick}
                  </span>
                  <span
                    className="font-mono-num text-[9.5px] font-bold leading-none"
                    style={{ color: ally.colorHex }}
                  >
                    {ally.distanceM}m
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tactical Dynamic Floating Damage Numbers Layer */}
      <FloatingDamageLayer damageNumbers={damageNumbers} />

      {/* BACKGROUND TOUCH & SPECTATOR CAPTURE LAYER (z-[1], beneath CSS Grid interactive HUD) */}
      {isSpectating && spec && !hud.paused && (
        <div
          data-hud-interactive="true"
          className="pointer-events-auto fixed inset-x-0 top-16 bottom-36 z-[1] cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            const pt = clientToStagePoint(e.clientX, e.clientY);
            lookTouch.current = { id: e.pointerId, x: pt.x, y: pt.y };
          }}
          onPointerMove={(e) => {
            if (e.pointerId !== lookTouch.current.id) return;
            const pt = clientToStagePoint(e.clientX, e.clientY);
            onTouchLook(pt.x - lookTouch.current.x, pt.y - lookTouch.current.y);
            lookTouch.current.x = pt.x;
            lookTouch.current.y = pt.y;
          }}
          onPointerUp={(e) => {
            if (e.pointerId === lookTouch.current.id) lookTouch.current.id = null;
          }}
          onPointerCancel={() => {
            lookTouch.current.id = null;
          }}
        />
      )}

      {!isSpectating && loadout.touchHud && !hud.paused && (
        <>
          {!hud.inVehicle && (
            <div
              data-hud-interactive="true"
              className="pointer-events-auto touch-none fixed left-0 bottom-0 top-14 w-1/2 z-[1]"
            onPointerDown={(e) => {
              if (joyState.current.id !== null) return;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore unsupported capture
              }
              const pt = clientToStagePoint(e.clientX, e.clientY);
              if (hudCustom.joystickMode === 'fixed') {
                const { ox, oy } = getFixedJoystickOrigin();
                let dx = pt.x - ox;
                let dy = pt.y - oy;
                const dist = Math.hypot(dx, dy);
                if (dist > 52) {
                  dx *= 52 / dist;
                  dy *= 52 / dist;
                }
                joyState.current = { id: e.pointerId, ox, oy, dx, dy };
                updateJoyDom(true, ox, oy, dx, dy);
                const norm = Math.min(1, dist / 52);
                const ang = Math.atan2(dy, dx);
                onTouchJoystick(norm > 0.1 ? Math.cos(ang) * norm : 0, norm > 0.1 ? Math.sin(ang) * norm : 0, norm > 0.9);
              } else {
                joyState.current = { id: e.pointerId, ox: pt.x, oy: pt.y, dx: 0, dy: 0 };
                updateJoyDom(true, pt.x, pt.y, 0, 0);
              }
            }}
            onPointerMove={(e) => {
              if (e.pointerId !== joyState.current.id) return;
              const pt = clientToStagePoint(e.clientX, e.clientY);
              let dx = pt.x - joyState.current.ox;
              let dy = pt.y - joyState.current.oy;
              const dist = Math.hypot(dx, dy);
              if (dist > 52) {
                dx *= 52 / dist;
                dy *= 52 / dist;
              }
              joyState.current.dx = dx;
              joyState.current.dy = dy;
              updateJoyDom(true, joyState.current.ox, joyState.current.oy, dx, dy);
              const norm = Math.min(1, dist / 52);
              const ang = Math.atan2(dy, dx);
              onTouchJoystick(norm > 0.1 ? Math.cos(ang) * norm : 0, norm > 0.1 ? Math.sin(ang) * norm : 0, norm > 0.9);
            }}
            onPointerUp={(e) => {
              if (e.pointerId !== joyState.current.id) return;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              joyState.current.id = null;
              updateJoyDom(false, 0, 0, 0, 0);
              onTouchJoystick(0, 0, false);
            }}
            onPointerCancel={(e) => {
              if (e.pointerId !== joyState.current.id && joyState.current.id !== null) return;
              joyState.current.id = null;
              updateJoyDom(false, 0, 0, 0, 0);
              onTouchJoystick(0, 0, false);
            }}
          />
          )}

          <div
            data-hud-interactive="true"
            className="pointer-events-auto touch-none fixed right-0 bottom-0 top-14 w-1/2 z-[1]"
            onPointerDown={(e) => {
              if (lookTouch.current.id !== null) return;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              const pt = clientToStagePoint(e.clientX, e.clientY);
              lookTouch.current = { id: e.pointerId, x: pt.x, y: pt.y };
            }}
            onPointerMove={(e) => {
              if (e.pointerId !== lookTouch.current.id) return;
              const pt = clientToStagePoint(e.clientX, e.clientY);
              onTouchLook(pt.x - lookTouch.current.x, pt.y - lookTouch.current.y);
              lookTouch.current.x = pt.x;
              lookTouch.current.y = pt.y;
            }}
            onPointerUp={(e) => {
              if (e.pointerId === lookTouch.current.id) {
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                lookTouch.current.id = null;
              }
            }}
            onPointerCancel={() => {
              lookTouch.current.id = null;
            }}
          />

          {/* Active Dynamic Virtual Joystick Visual (On-Foot Only — hidden automatically in vehicles) */}
          {!hud.inVehicle && (
            <div
              ref={joyActiveRingRef}
              className="fixed top-0 left-0 z-[15] w-28 h-28 rounded-full border-2 bg-black/25 pointer-events-none will-change-transform hud-contain"
              style={{ opacity: 0, transform: 'translate3d(-999px, -999px, 0)', borderColor: accent }}
            >
              <div
                ref={joyKnobRef}
                className="w-11 h-11 rounded-full bg-white/85 absolute left-1/2 top-1/2 -ml-[22px] -mt-[22px] shadow-md will-change-transform"
                style={{ transform: 'translate3d(0px, 0px, 0)' }}
              />
            </div>
          )}
        </>
      )}

      {/* ========================================================================
          PRIMARY RESPONSIVE CSS GRID HUD OVERLAY
          Adapts seamlessly across Mobile Portrait, Mobile Landscape, Tablet & Desktop
          ======================================================================== */}
      <div className="match-hud-grid fixed inset-0 z-10 pointer-events-none">
        {/* GRID AREA: TOP-LEFT — Tactical Actions + Live FPS & Ping */}
        <div className="match-hud-area-top-left">
          {hudLayout.actions.visible && (() => {
            const mod = getGridModStyle('actions', 'top left', 84, 24);
            return (
              <div
                className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} inline-flex items-center gap-1 hud-contain`}
                style={mod.style}
              >
                <div className={`aaa-glass-hud grid grid-flow-col auto-cols-max items-center gap-1 px-1.5 py-1 ${panelShapeClass}`} style={plateStyle(true)}>
                  <div className="hidden xl:block w-5 h-5 rounded-sm overflow-hidden border border-white/10 shrink-0">
                    {!crestBroken ? (
                      <img
                        src={HUD_SHIELD_EMBLEM_URL}
                        alt="Emblema HUD"
                        referrerPolicy="no-referrer"
                        onError={() => setCrestBroken(true)}
                        className="w-full h-full object-cover scale-110"
                      />
                    ) : (
                      <div className="w-full h-full bg-slate-900/60 flex items-center justify-center">
                        <Shield className="w-3.5 h-3.5 text-amber-400" />
                      </div>
                    )}
                  </div>
                  <button
                    data-hud-interactive="true"
                    onClick={onTogglePause}
                    className="pointer-events-auto w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] text-white flex items-center justify-center transition-colors cursor-pointer"
                    title="Pausar e Personalizar HUD (Esc)"
                  >
                    <Pause className="w-3.5 h-3.5" />
                  </button>
                  <button
                    data-hud-interactive="true"
                    onClick={onCycleCamera}
                    className="pointer-events-auto w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] text-white flex items-center justify-center transition-colors cursor-pointer"
                    title={`Trocar câmera (${formatKeyLabel(loadout.keybinds.camera)})`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                  <button
                    data-hud-interactive="true"
                    onClick={onPingEnemy}
                    className="pointer-events-auto h-7 sm:h-8 px-1.5 sm:px-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] flex items-center gap-1 transition-colors cursor-pointer text-[10px] font-bold"
                    style={{ color: accent }}
                    title={`Marcar inimigo / perigo (${formatKeyLabel(loadout.keybinds.ping)})`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span className="font-mono-num hidden 2xl:inline">[{formatKeyLabel(loadout.keybinds.ping)}]</span>
                  </button>
                  {!isSpectating && hud.airState === 0 && !hud.inVehicle && (
                    <div className="relative">
                      <button
                        data-hud-interactive="true"
                        onClick={() => {
                          onUiClick?.();
                          setEmoteWheelOpen((prev) => !prev);
                        }}
                        className={`pointer-events-auto h-7 sm:h-8 px-1.5 sm:px-2 rounded border flex items-center gap-1 transition-colors cursor-pointer text-[10px] font-bold ${
                          emoteWheelOpen || hud.activeEmoteId
                            ? 'bg-amber-400 border-amber-200 text-slate-950'
                            : 'bg-slate-900/92 border-fuchsia-400/50 text-fuchsia-200 hover:border-amber-400'
                        }`}
                        title="Emotes & Danças 3D [B]"
                      >
                        <Smile className="w-3.5 h-3.5" />
                        <span className="font-mono-num hidden sm:inline">[B]</span>
                      </button>

                      {emoteWheelOpen && (
                        <div
                          data-hud-interactive="true"
                          className="absolute top-10 left-0 z-50 w-[260px] sm:w-[290px] rounded-xl bg-[#090f1d]/96 border border-fuchsia-400/55 p-2 shadow-2xl pointer-events-auto"
                        >
                          <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-white/10">
                            <span className="font-display text-[11px] font-extrabold uppercase tracking-wider text-fuchsia-200">
                              Emotes 3D · Teclas 1-{ownedEmotes.length}
                            </span>
                            <button
                              type="button"
                              onClick={() => setEmoteWheelOpen(false)}
                              className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                              aria-label="Fechar emotes"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {ownedEmotes.map((em, idx) => (
                              <button
                                key={em.id}
                                type="button"
                                onClick={() => {
                                  onUiClick?.();
                                  onPlayEmote?.(em.id);
                                  setEmoteWheelOpen(false);
                                }}
                                className={`relative rounded-lg overflow-hidden border text-left transition-all cursor-pointer group ${
                                  hud.activeEmoteId === em.id
                                    ? 'border-amber-400 bg-amber-500/20'
                                    : 'border-white/15 hover:border-amber-400 bg-slate-900'
                                }`}
                              >
                                <div className="aspect-[4/3] w-full bg-slate-950 relative overflow-hidden">
                                  {!brokenEmoteImgs[em.id] ? (
                                    <img
                                      src={em.image}
                                      alt={em.name}
                                      referrerPolicy="no-referrer"
                                      onError={() =>
                                        setBrokenEmoteImgs((prev) => ({ ...prev, [em.id]: true }))
                                      }
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                      <Smile className="w-4 h-4 text-amber-300" />
                                    </div>
                                  )}
                                  <span className="absolute top-1 left-1 px-1 rounded bg-black/75 text-[9px] font-mono-num font-bold text-amber-300">
                                    {idx + 1}
                                  </span>
                                </div>
                                <div className="px-1 py-0.5 bg-[#0b1220]">
                                  <div className="text-[9px] font-extrabold text-white truncate">
                                    {em.shortName}
                                  </div>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {(() => {
                    const targetGoal = hud.fpsTarget ?? loadout.targetFps ?? 120;
                    const gfxTag = hud.graphicsTierLabel ?? (['BAIXO', 'MÉDIO', 'ALTO', 'ULTRA'][loadout.q] ?? 'ALTO');
                    const hasPing = typeof hud.pingMs === 'number';
                    const isConnectedNet = Boolean(hud.netConnected || hasPing);
                    const jitterVal = hud.pingJitterMs ?? 0;
                    const netStab = hud.netStabilityPct ?? 100;
                    const fpsStab = hud.fpsStabilityPct ?? 98;
                    const frameMsVal =
                      typeof hud.frameTimeMs === 'number' && Number.isFinite(hud.frameTimeMs)
                        ? hud.frameTimeMs.toFixed(1)
                        : (1000 / Math.max(1, hud.fps)).toFixed(1);
                    const fpsTone =
                      hud.fps >= (targetGoal >= 120 ? 85 : 55)
                        ? 'text-emerald-300'
                        : hud.fps >= (targetGoal >= 120 ? 55 : 44)
                          ? 'text-sky-300'
                          : hud.fps >= 34
                            ? 'text-amber-300'
                            : 'text-rose-300';
                    const pingTone = !isConnectedNet
                      ? 'text-amber-300'
                      : hasPing
                        ? hud.pingMs! <= 55
                          ? 'text-emerald-300'
                          : hud.pingMs! <= 110
                            ? 'text-sky-300'
                            : hud.pingMs! <= 175
                              ? 'text-amber-300'
                              : 'text-rose-300'
                        : 'text-emerald-300';
                    const pingTierTag = !isConnectedNet
                      ? 'RECON'
                      : hasPing
                        ? hud.pingMs! <= 55
                          ? 'ULTRA'
                          : hud.pingMs! <= 110
                            ? 'PRO'
                            : hud.pingMs! <= 175
                              ? 'BOM'
                              : 'ALTO'
                        : 'PRO';

                    return (
                      <div
                        title={`UE5 Stat Unit · ${hud.fps} FPS (${frameMsVal}ms · Média ${hud.fpsAvg ?? hud.fps} · ${fpsStab}% estável · ${gfxTag} · ${hud.renderResLabel})${
                          hasPing
                            ? ` · Ping ${hud.pingMs}ms (±${jitterVal}ms · ${netStab}% · ${pingTierTag})`
                            : ' · Sincronizando rede...'
                        }`}
                        className="px-2 py-0.5 rounded bg-[#080e1a]/95 border border-white/15 text-[10px] font-mono-num font-bold whitespace-nowrap flex items-center gap-1.5 shadow-sm"
                      >
                        <span className={`inline-flex items-center gap-1 ${fpsTone}`}>
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              hud.fpsQuality === 'ultra'
                                ? 'bg-emerald-400'
                                : hud.fpsQuality === 'pro'
                                  ? 'bg-sky-400'
                                  : hud.fpsQuality === 'boost'
                                    ? 'bg-amber-400 animate-pulse'
                                    : 'bg-amber-300'
                            }`}
                          />
                          <span>{hud.fps}</span>
                          <span className="text-[8.5px] opacity-80">FPS</span>
                          <span className="hidden sm:inline text-[8.5px] text-slate-300/80">{frameMsVal}ms</span>
                          <span className="hidden md:inline text-[8px] px-1 rounded bg-white/8 text-slate-200/90 tracking-wider">
                            {gfxTag}
                          </span>
                        </span>
                        <span className={`border-l border-white/15 pl-1.5 inline-flex items-center gap-1 ${pingTone}`}>
                          <NetworkSignalBarsSvg
                            pingMs={hasPing ? hud.pingMs! : null}
                            connected={isConnectedNet}
                            className="w-3.5 h-3 shrink-0"
                          />
                          <span>{hasPing ? `${hud.pingMs}ms` : 'RECON'}</span>
                          {hasPing && (
                            <span className="hidden xl:inline text-[8.5px] opacity-75">±{jitterVal}</span>
                          )}
                          {hasPing && (
                            <span className="hidden lg:inline text-[8.5px] uppercase tracking-wider opacity-85">
                              {pingTierTag}
                            </span>
                          )}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>
            );
          })()}
        </div>

        {/* GRID AREA: TOP-CENTER — Pre-Match EDON Countdown Banner OR Tactical Combat Plate */}
        <div className="match-hud-area-top-center">
          {isPrematch && prematchData && !prematchData.boarding && (
            <div
              data-hud-interactive="true"
              className="pointer-events-auto flex flex-col items-center gap-1"
            >
              <div
                className={`flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-1.5 border border-amber-400/55 bg-[#070d1a]/92 shadow-[0_10px_28px_rgba(0,0,0,0.62)] ${panelShapeClass}`}
              >
                <div className="flex flex-col leading-tight">
                  <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300">
                    MINI HERO PRO · EM DESENVOLVIMENTO POR EDON
                  </span>
                  <div className="flex items-center gap-2 text-[10px] sm:text-[11px] text-slate-200 font-semibold">
                    <span className="inline-flex items-center gap-1 text-sky-300 font-mono-num">
                      <Users className="w-3 h-3" />
                      {prematchData.playersReady}/{prematchData.totalPlayers}
                    </span>
                    <span className="text-white/30" aria-hidden="true">·</span>
                    <span className="truncate max-w-[140px] sm:max-w-[200px]">
                      {prematchData.mapName} ({prematchData.modeLabel})
                    </span>
                  </div>
                </div>

                <div
                  className={`px-2.5 py-1 rounded-md border font-mono-num font-bold text-sm sm:text-base tabular-nums tracking-wider ${
                    prematchData.secondsLeft <= 5
                      ? 'bg-red-500/25 border-red-400 text-red-200'
                      : 'bg-amber-400/15 border-amber-400/60 text-amber-300'
                  }`}
                >
                  {`${String(Math.floor(Math.max(0, prematchData.secondsLeft) / 60)).padStart(2, '0')}:${String(Math.max(0, prematchData.secondsLeft) % 60).padStart(2, '0')}`}
                </div>

                {onSkipPrematchWait && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onUiClick?.();
                      onSkipPrematchWait();
                    }}
                    className="h-7 sm:h-8 px-2.5 sm:px-3 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-[10px] sm:text-[11px] uppercase tracking-wide flex items-center gap-1 whitespace-nowrap cursor-pointer shadow-[0_0_14px_rgba(251,191,36,0.3)]"
                  >
                    <span>Embarcar</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {!isPrematch && hudLayout.topBar.visible && (() => {
            const mod = getGridModStyle('topBar', 'top center', 162, 32);
            return (
              <div
                className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} grid grid-flow-row auto-rows-max justify-items-start sm:justify-items-center gap-1 hud-contain`}
                style={mod.style}
              >
                <div
                  className={`aaa-glass-hud relative overflow-hidden grid grid-flow-col auto-cols-max items-center gap-1.5 sm:gap-2.5 px-2.5 sm:px-3 py-1 sm:py-1.5 max-w-full ${panelShapeClass}`}
                  style={plateStyle(true)}
                >
                  {!bannerBroken && (
                    <img
                      src={HUD_BANNER_PLATE_URL}
                      alt="Painel Tático"
                      referrerPolicy="no-referrer"
                      onError={() => setBannerBroken(true)}
                      className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
                    />
                  )}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background: 'linear-gradient(90deg, rgba(6,10,18,0.42), rgba(6,10,18,0.18), rgba(6,10,18,0.42))',
                    }}
                  />

                  <div className="relative z-10 flex items-center gap-1.5 pr-1.5 sm:pr-2 border-r border-white/15">
                    {!modeEmblemBroken ? (
                      <img
                        src={modeEmblemUrl}
                        alt={isRanked ? rankInfo.fullLabel : 'Modo Clássico'}
                        referrerPolicy="no-referrer"
                        onError={() => setModeEmblemBroken(true)}
                        className="w-6 h-6 sm:w-7 sm:h-7 rounded-sm object-cover border shrink-0"
                        style={{ borderColor: accent }}
                      />
                    ) : (
                      <Shield className="w-5 h-5 text-amber-400 shrink-0" />
                    )}
                    <div className="leading-tight hidden md:block">
                      <div className="text-[9px] font-bold uppercase tracking-wider" style={{ color: accent }}>
                        {isRanked ? 'Rankeada' : 'Clássica'}
                      </div>
                      <div className="text-[11px] font-display font-bold uppercase" style={{ color: isRanked ? rankInfo.color : '#38bdf8' }}>
                        {isRanked ? rankInfo.fullLabel : 'TÁTICA'}
                      </div>
                    </div>
                  </div>

                  <div className="relative z-10 flex flex-col gap-0.5 w-20 sm:w-32">
                    <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-mono-num font-bold text-white">
                      <span className="truncate">
                        {hud.clash?.active
                          ? `${(hud.clash.modeLabel || '4v4').toUpperCase()} ${hud.clash.aliveA}x${hud.clash.aliveB}`
                          : `VIVOS ${hud.alive}/${hud.total}`}
                      </span>
                      <span className="text-slate-300 hidden sm:inline">{alivePct}%</span>
                    </div>
                    <div className="h-1.5 rounded-sm bg-slate-950/90 overflow-hidden border border-white/15">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${alivePct}%`,
                          background: `linear-gradient(90deg, ${accent}, ${themeCfg.secondary})`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="relative z-10 h-4 w-px bg-white/15" />

                  <div className="relative z-10 flex items-center gap-1 font-mono-num text-xs sm:text-sm font-bold text-amber-300" title="Abates">
                    <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-sm overflow-hidden border border-amber-400/40 shrink-0">
                      {!killBadgeBroken ? (
                        <img
                          src={HUD_KILL_BADGE_URL}
                          alt="Abates"
                          referrerPolicy="no-referrer"
                          onError={() => setKillBadgeBroken(true)}
                          className="w-full h-full object-cover scale-[1.18]"
                        />
                      ) : (
                        <Skull className="w-3.5 h-3.5 text-amber-400" />
                      )}
                    </div>
                    <span>{hud.kills}</span>
                  </div>

                  <div className="relative z-10 h-4 w-px bg-white/15 hidden sm:block" />

                  <div className="relative z-10 hidden sm:flex items-center gap-1 font-mono-num text-xs font-bold text-sky-300" title="Espectadores">
                    <Eye className="w-3.5 h-3.5 text-sky-400" />
                    <span>{hud.spectatorsCount}</span>
                  </div>

                  <div className="relative z-10 hidden sm:flex items-center gap-1 font-mono-num text-xs font-bold text-rose-300" title="Likes na partida">
                    <ThumbsUp className="w-3.5 h-3.5 text-rose-400" />
                    <span>{hud.matchLikes}</span>
                  </div>
                </div>

                <div
                  className={`flex flex-wrap items-center justify-start sm:justify-center gap-x-1.5 gap-y-0.5 text-[10px] sm:text-[11px] font-mono-num font-semibold px-2 sm:px-3 py-0.5 text-slate-200 max-w-full ${panelShapeClass}`}
                  style={plateStyle(false)}
                >
                  <span className="text-emerald-300 font-bold flex items-center gap-1 truncate max-w-[110px] sm:max-w-none">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate">{hud.currentLocationName}</span>
                  </span>
                  <span className="text-white/20">|</span>
                  <span className="font-bold whitespace-nowrap" style={{ color: themeCfg.secondary }}>
                    {hud.compassDir} {hud.bearingDeg}°
                  </span>
                  <span className="text-white/20 hidden md:inline">|</span>
                  <span className="hidden md:inline">{hud.hourText}</span>
                  <span className="text-white/20 hidden sm:inline">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick?.();
                      const nextWx = ((loadout.wx ?? 0) + 1) % WEATHER_PRESETS.length;
                      onUpdateLoadout({ ...loadout, wx: nextWx });
                    }}
                    className="hidden sm:inline-flex items-center gap-1 text-sky-200 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                    title="Toque para trocar o clima ao vivo na partida"
                  >
                    <span>
                      {loadout.wx === 1 ? '🌅' : loadout.wx === 2 ? '⛈' : loadout.wx === 3 ? '🌫' : loadout.wx === 4 ? '❄' : '☀'}
                    </span>
                    <span>
                      {hud.weatherLabel}
                      {hud.visibilityPct < 95 ? ` · ${hud.visibilityPct}%` : ''}
                    </span>
                  </button>
                  {!hud.clash?.active && typeof hud.matchTokens === 'number' && (
                    <>
                      <span className="text-white/20">|</span>
                      <span className="inline-flex items-center gap-1 text-amber-300 font-bold whitespace-nowrap" title="Moedas FF para Máquina de Venda">
                        <Coins className="w-3 h-3 shrink-0" />
                        {hud.matchTokens}
                      </span>
                    </>
                  )}
                  <span className="text-white/20">|</span>
                  <span className={`whitespace-nowrap ${hud.outsideZone ? 'text-red-400 font-bold' : 'text-emerald-300'}`}>
                    {hud.outsideZone
                      ? 'FORA DA ZONA!'
                      : `Zona ${String(Math.floor(hud.zoneSecondsLeft / 60)).padStart(2, '0')}:${String(hud.zoneSecondsLeft % 60).padStart(2, '0')} · ${hud.zoneDistance}m`}
                  </span>
                  {hud.dangerZone?.enabled && (
                    <>
                      <span className="text-white/20">|</span>
                      <span
                        className={`whitespace-nowrap ${
                          hud.dangerZone.active || hud.dangerZone.warning
                            ? 'text-red-400 font-bold'
                            : 'text-amber-300 font-semibold'
                        }`}
                      >
                        {hud.dangerZone.active || hud.dangerZone.warning
                          ? `DANGER ${hud.dangerZone.secondsLeft}s`
                          : `Danger ${String(Math.floor(hud.dangerZone.secondsToNext / 60)).padStart(2, '0')}:${String(hud.dangerZone.secondsToNext % 60).padStart(2, '0')}`}
                      </span>
                    </>
                  )}
                  {hud.roomId && (
                    <>
                      <span className="text-white/20 hidden lg:inline">|</span>
                      <span className="text-sky-300 font-bold whitespace-nowrap hidden lg:inline">
                        {hud.roomId} · {hud.realPlayersCount ?? 1} real
                      </span>
                    </>
                  )}
                </div>

                {!isSpectating && hud.airState === 0 && hud.nearestThreatDistM !== null && hud.nearestThreatDistM <= 48 && (
                  <div
                    className={`px-2.5 py-0.5 rounded border text-[10px] sm:text-[11px] font-mono-num font-bold tracking-wide uppercase ${
                      hud.nearestThreatDistM <= 18
                        ? 'bg-red-950/90 border-red-400 text-red-200'
                        : 'bg-amber-950/85 border-amber-400/80 text-amber-200'
                    }`}
                  >
                    ⚠ Inimigo por perto · {hud.nearestThreatDistM}m
                  </div>
                )}

                {hud.clash?.active && (
                  <div
                    data-hud-interactive="true"
                    className={`pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-2.5 py-1 border ${panelShapeClass}`}
                    style={plateStyle(true)}
                  >
                    <div className="flex items-center gap-1 font-display text-xs sm:text-sm font-black">
                      <span className="text-cyan-300">AZUL</span>
                      <span className="px-1.5 py-0.5 rounded bg-cyan-500/25 border border-cyan-400/60 text-white font-mono-num">
                        {hud.clash.winsA}
                      </span>
                    </div>
                    <span className="text-[10px] sm:text-[11px] font-mono-num font-bold text-amber-300 px-0.5">
                      R{hud.clash.round}/{hud.clash.maxRounds} ·{' '}
                      {hud.clash.phase === 'buy'
                        ? `COMPRA ${hud.clash.phaseSecondsLeft}s`
                        : hud.clash.phase === 'round_end'
                          ? `FIM ${hud.clash.phaseSecondsLeft}s`
                          : `COMBATE ${hud.clash.phaseSecondsLeft}s`}
                    </span>
                    <div className="flex items-center gap-1 font-display text-xs sm:text-sm font-black">
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-400/60 text-white font-mono-num">
                        {hud.clash.winsB}
                      </span>
                      <span className="text-rose-300">RIVAL</span>
                    </div>
                    <div className="h-4 w-px bg-white/15 hidden sm:block" />
                    <div className="flex items-center gap-1 text-xs font-mono-num font-bold text-amber-300">
                      <Coins className="w-3.5 h-3.5" />
                      <span>${hud.clash.cash}</span>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleClashShop}
                      className="min-h-[34px] sm:min-h-[40px] px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] sm:text-xs font-display font-bold uppercase tracking-wide flex items-center gap-1 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Loja [B]</span>
                    </button>
                    {hud.clash.phase === 'buy' && (
                      <button
                        type="button"
                        onClick={onSkipClashBuy}
                        className="min-h-[34px] sm:min-h-[40px] px-2 py-1 rounded bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/60 text-emerald-200 text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer"
                      >
                        Iniciar Já
                      </button>
                    )}
                  </div>
                )}

                {hud.dangerZone?.enabled && (hud.dangerZone.warning || hud.dangerZone.active) && (
                  <div
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-[10px] sm:text-[11px] font-display font-bold uppercase tracking-wide border ${panelShapeClass} ${
                      hud.dangerZone.insidePlayer && !hud.dangerZone.sheltered
                        ? 'bg-red-950/92 border-red-400 text-red-200'
                        : hud.dangerZone.insidePlayer && hud.dangerZone.sheltered
                          ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                          : 'bg-amber-950/90 border-amber-400 text-amber-200'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {hud.dangerZone.warning
                        ? `ALERTA DANGER · Bombardeio em ${hud.dangerZone.secondsLeft}s`
                        : hud.dangerZone.insidePlayer
                          ? hud.dangerZone.sheltered
                            ? `ABRIGADO SOB LAJE/CASA · Danger ${hud.dangerZone.secondsLeft}s`
                            : `PERIGO NA ZONA DANGER · Entre numa casa! (${hud.dangerZone.secondsLeft}s)`
                          : `DANGER BERMUDA ATIVA · ${hud.dangerZone.secondsLeft}s`}
                    </span>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* GRID AREA: TOP-RIGHT — Tactical Minimap (Expands to Centered Overlay on Tap/M; hidden in Pre-Match Lobby) */}
        <div className="match-hud-area-top-right">
          {!isPrematch && (hudLayout.minimap.visible || mapExpanded) && (() => {
            const mod = getGridModStyle('minimap', 'top right', 66, 66);
            return (
              <div
                className={
                  mapExpanded
                    ? 'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1.5'
                    : `${mod.isFreeform ? 'fixed z-20' : 'relative'} flex flex-col items-end gap-1 hud-contain`
                }
                style={mapExpanded ? undefined : mod.style}
              >
                <canvas
                  ref={bindMinimapCanvas}
                  width={480}
                  height={480}
                  data-hud-interactive="true"
                  onClick={(e) => {
                    if (!mapExpanded) {
                      setMapExpanded(true);
                      return;
                    }
                    const rect = e.currentTarget.getBoundingClientRect();
                    const { nx, ny: nz } = clientToElementNormalized(e.clientX, e.clientY, rect);
                    const half = hud.mapHalfSize || 700;
                    const pad = isClashMapId(hud.mapId) ? 10 : 20;
                    const span = 2 * half + pad * 2;
                    const worldX = nx * span - (half + pad);
                    const worldZ = nz * span - (half + pad);
                    onPingMapPoint(worldX, worldZ);
                  }}
                  title={
                    mapExpanded
                      ? 'Clique no mapa para marcar inimigo com ping sonoro'
                      : `Clique ou pressione ${formatKeyLabel(loadout.keybinds.map)} para expandir`
                  }
                  style={{ borderColor: accent }}
                  className={`pointer-events-auto cursor-pointer border-2 shadow-2xl transition-all bg-[#0b325c] ${
                    mapExpanded
                      ? 'w-[min(78dvh,420px)] h-[min(78dvh,420px)] rounded-xl'
                      : hudCustom.minimapShape === 'circle'
                        ? 'w-20 h-20 sm:w-28 sm:h-28 lg:w-32 lg:h-32 rounded-full'
                        : 'w-20 h-20 sm:w-28 sm:h-28 lg:w-32 lg:h-32 rounded-xl'
                  }`}
                />
                <div className="flex flex-wrap items-center justify-end sm:justify-center gap-1">
                  {mapExpanded && (
                    <button
                      data-hud-interactive="true"
                      onClick={() => setMapExpanded(false)}
                      className="pointer-events-auto text-[10px] font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 px-2.5 py-0.5 rounded cursor-pointer"
                    >
                      Reduzir
                    </button>
                  )}
                  <span className="text-[9px] sm:text-[10px] font-mono-num text-slate-200 bg-[#090e16]/90 border border-white/15 px-1.5 py-0.5 rounded max-w-[118px] sm:max-w-none truncate">
                    {mapExpanded
                      ? `${getMapMeta(hud.mapId).name} · Clique para marcar`
                      : `[${formatKeyLabel(loadout.keybinds.map)}] ${getMapMeta(hud.mapId).name}`}
                  </span>
                </div>
                {mapExpanded && (
                  <div className="flex flex-wrap items-center justify-center gap-2.5 px-2.5 py-1 rounded bg-[#090e16]/90 border border-white/15 text-[9px] font-semibold text-slate-300">
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-white inline-block" /> Zona Segura</span>
                    <span className="flex items-center gap-1"><span className="w-2 h-2 bg-amber-400 inline-block" /> Drop Tático</span>
                    <span className="flex items-center gap-1"><span className="w-2 h-2 bg-yellow-300 inline-block" /> Veículo</span>
                    <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-sky-400 inline-block" /> Tirolesa</span>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* GRID AREA: MID-LEFT — Voice Chat, Kill Feed & Squad Roster (Stacked via CSS Grid, Never Collides) */}
        <div className="match-hud-area-mid-left grid grid-flow-row auto-rows-max gap-1.5 max-w-[215px] sm:max-w-[270px]">
          {/* MODULE 2: Proximity Voice Chat Controls */}
          {hudLayout.voice.visible && (() => {
            const mod = getGridModStyle('voice', 'top left', 120, 38);
            return (
              <div
                className={`${mod.isFreeform ? 'fixed z-20 w-[232px]' : 'relative w-full max-w-[232px] match-hud-hide-short'} pointer-events-auto flex flex-col gap-1.5 p-2 hud-contain ${panelShapeClass}`}
                style={{ ...mod.style, ...plateStyle(false) }}
              >
                <div className="flex items-center gap-1">
                  <button
                    data-hud-interactive="true"
                    onClick={onToggleMic}
                    onPointerDown={() => {
                      if (hud.voice.micMode === 'ptt') onPushToTalk(true);
                    }}
                    onPointerUp={() => {
                      if (hud.voice.micMode === 'ptt') onPushToTalk(false);
                    }}
                    className={`h-7 px-2 rounded border text-[10px] sm:text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      hud.voice.micEnabled
                        ? hud.voice.speaking
                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                          : 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
                    }`}
                    title={`Microfone (${formatKeyLabel(loadout.keybinds.voicePtt)} no modo PTT)`}
                  >
                    {hud.voice.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                    <span className="truncate">
                      {hud.voice.micMode === 'off'
                        ? 'Mic Off'
                        : hud.voice.micMode === 'ptt'
                          ? `PTT [${formatKeyLabel(loadout.keybinds.voicePtt)}]`
                          : 'Aberto'}
                    </span>
                  </button>

                  <button
                    data-hud-interactive="true"
                    onClick={onCycleVoiceMode}
                    className="h-7 px-1.5 sm:px-2 rounded bg-slate-900 border border-white/10 hover:border-white/25 text-[10px] font-semibold text-slate-300 cursor-pointer"
                    title="Alternar modo: PTT / Aberto / Desligado"
                  >
                    Modo
                  </button>

                  <button
                    data-hud-interactive="true"
                    onClick={onToggleVoiceChannel}
                    className={`h-7 px-1.5 sm:px-2 rounded border text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                      hud.voice.voiceChannel === 'proximity'
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                        : 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                    }`}
                    title="Alternar canal: Proximidade (48m) ou Esquadrão"
                  >
                    <Radio className="w-3 h-3" />
                    <span>{hud.voice.voiceChannel === 'proximity' ? 'Prox' : 'Squad'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 text-[10px] text-slate-400">
                  <div className="flex-1 h-1.5 rounded-sm bg-slate-950 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${
                        hud.voice.speaking ? 'bg-emerald-400' : 'bg-sky-400'
                      }`}
                      style={{ width: `${Math.round(hud.voice.micLevel * 100)}%` }}
                    />
                  </div>
                  <span className="font-mono-num shrink-0">
                    {hud.voice.micPermission === 'denied'
                      ? 'Sem mic'
                      : hud.voice.wsConnected
                        ? `${hud.voice.connectedPeersCount} online`
                        : 'Reconectando'}
                  </span>
                </div>

                {hud.voice.nearbySpeakers.length > 0 && (
                  <div className="pt-1 border-t border-white/10 space-y-1">
                    {hud.voice.nearbySpeakers.map((sp) => (
                      <div key={sp.peerId} className="flex items-center justify-between gap-2 text-[11px]">
                        <span
                          className={`truncate font-semibold ${
                            sp.muted
                              ? 'text-slate-500 line-through'
                              : sp.speaking
                                ? 'text-emerald-300'
                                : sp.isSquad
                                  ? 'text-sky-200'
                                  : 'text-slate-200'
                          }`}
                        >
                          {sp.nick}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono-num text-[10px] text-slate-400">{sp.distanceM}m</span>
                          <button
                            data-hud-interactive="true"
                            onClick={() => onToggleMutePeer(sp.peerId)}
                            className={`p-1 rounded border cursor-pointer ${
                              sp.muted
                                ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                                : 'bg-slate-900 border-white/10 text-slate-300 hover:text-white'
                            }`}
                            title={sp.muted ? `Reativar voz de ${sp.nick}` : `Silenciar ${sp.nick}`}
                          >
                            {sp.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* MODULE 3: Kill Feed with Verified Badge & Elite Pass Emblem */}
          {hudLayout.killFeed.visible && killFeed.length > 0 && (() => {
            const mod = getGridModStyle('killFeed', 'top left', 148, 28);
            return (
              <div
                className={`${mod.isFreeform ? 'fixed z-20 w-[296px]' : 'relative w-full'} flex flex-col gap-1 hud-contain`}
                style={mod.style}
              >
                {killFeed.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center gap-1 sm:gap-1.5 px-2 py-0.5 sm:py-1 text-[10px] sm:text-xs font-semibold ${panelShapeClass} ${
                      item.killerGoldenSkull
                        ? 'text-amber-100 ring-1 ring-amber-400/75 shadow-[0_0_16px_rgba(245,158,11,0.45)]'
                        : item.isMe
                          ? 'text-white'
                          : 'text-slate-200'
                    }`}
                    style={
                      item.killerGoldenSkull
                        ? {
                            background:
                              'linear-gradient(90deg, rgba(69,26,3,0.94) 0%, rgba(120,53,15,0.88) 42%, rgba(15,23,42,0.92) 100%)',
                            border: '1px solid rgba(251, 191, 36, 0.72)',
                          }
                        : plateStyle(item.isMe)
                    }
                  >
                    {item.killerGoldenSkull ? (
                      <GoldenSkullBadgeSvg className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 golden-skull-glow" />
                    ) : (
                      <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-sm overflow-hidden shrink-0 border border-white/15">
                        {!killBadgeBroken ? (
                          <img
                            src={HUD_KILL_BADGE_URL}
                            alt="Abate"
                            referrerPolicy="no-referrer"
                            onError={() => setKillBadgeBroken(true)}
                            className="w-full h-full object-cover scale-[1.18]"
                          />
                        ) : (
                          <Skull className="w-3 h-3 text-red-400" />
                        )}
                      </div>
                    )}
                    <span className="inline-flex items-center gap-0.5 min-w-0 max-w-[92px] sm:max-w-[126px]">
                      {item.killerVerified && <VerifiedVBadge size="xs" />}
                      {item.killerElitePass && <ElitePassEmblemSvg className="w-3.5 h-3.5 shrink-0" />}
                      <span
                        className={`truncate ${
                          item.killerGoldenSkull
                            ? 'royale-gold-nick'
                            : item.killerElitePass
                              ? 'elite-pass-name font-bold'
                              : ''
                        }`}
                      >
                        {item.killer}
                      </span>
                      {item.killerGoldenSkull && (
                        <GoldenSkullBadgeSvg className="w-3.5 h-3.5 shrink-0 golden-skull-glow" />
                      )}
                    </span>
                    {item.weaponIndex !== null ? (
                      <WeaponSvg weaponIndex={item.weaponIndex} className="w-6 sm:w-8 h-3 sm:h-3.5 text-amber-200 shrink-0" />
                    ) : (
                      <Skull className="w-3 h-3 text-red-400 shrink-0" />
                    )}
                    <span className="inline-flex items-center gap-0.5 min-w-0 max-w-[72px] sm:max-w-[96px]">
                      {item.victimVerified && <VerifiedVBadge size="xs" />}
                      <span className={`truncate ${item.victimElitePass ? 'elite-pass-name font-bold' : ''}`}>
                        {item.victim}
                      </span>
                    </span>
                    {item.isHeadshot && <Crosshair className="w-3 h-3 text-amber-400 shrink-0" />}
                  </div>
                ))}
              </div>
            );
          })()}

          {/* MODULE 6: Squad Teammates (Color-Coded with Live Map Location & Compass) */}
          {hudLayout.squad.visible && hud.squadTeammates.length > 0 && (() => {
            const mod = getGridModStyle('squad', 'top left', 112, 42);
            return (
              <div
                className={`${mod.isFreeform ? 'fixed z-20 w-48 sm:w-60' : 'relative w-full max-w-[244px]'} p-2 space-y-2 hud-contain ${panelShapeClass}`}
                style={{ ...mod.style, ...plateStyle(false) }}
              >
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-sky-300 border-b border-white/10 pb-1">
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> Esquadrão
                  </span>
                  <span className="font-mono-num text-slate-300">
                    {hud.squadTeammates.filter((t) => t.alive).length + (hud.hp > 0 ? 1 : 0)}/{hud.squadTeammates.length + 1}
                  </span>
                </div>
                {hud.squadTeammates.map((ally) => {
                  const barColor = !ally.alive
                    ? '#475569'
                    : ally.hp < 35
                      ? '#f87171'
                      : ally.hp < 65
                        ? '#fbbf24'
                        : ally.colorHex;
                  return (
                    <div key={ally.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px]">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-4 h-4 rounded-[3px] font-mono-num text-[10px] font-black text-[#06101d] flex items-center justify-center shrink-0 leading-none"
                            style={{ backgroundColor: ally.alive ? ally.colorHex : '#475569' }}
                          >
                            {ally.slotNumber}
                          </span>
                          {ally.verified && <VerifiedVBadge size="xs" />}
                          <span
                            className={`font-bold truncate ${
                              !ally.alive
                                ? 'text-slate-500 line-through'
                                : ally.hasElitePass
                                  ? 'elite-pass-name'
                                  : ally.speaking && !ally.muted
                                    ? 'text-emerald-300'
                                    : 'text-white'
                            }`}
                          >
                            {ally.nick}
                          </span>
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {ally.alive && (
                            <span
                              className="font-mono-num text-[10px] font-bold"
                              style={{ color: ally.colorHex }}
                            >
                              {ally.distanceM}m
                            </span>
                          )}
                          <button
                            data-hud-interactive="true"
                            onClick={() => onToggleMutePeer(ally.id)}
                            className={`pointer-events-auto p-1 rounded border transition-colors cursor-pointer ${
                              ally.muted
                                ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                                : ally.speaking
                                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                                  : 'bg-slate-900/90 border-white/10 text-slate-300 hover:text-white'
                            }`}
                            title={ally.muted ? `Reativar voz de ${ally.nick}` : `Silenciar ${ally.nick}`}
                          >
                            {ally.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-1.5 text-[9.5px] leading-none text-slate-300">
                        <span className="inline-flex items-center gap-1 min-w-0 truncate">
                          <MapPin className="w-2.5 h-2.5 shrink-0" style={{ color: ally.alive ? ally.colorHex : '#64748b' }} />
                          <span className="truncate">{ally.alive ? ally.locationName : 'Eliminado'}</span>
                        </span>
                        <span className="font-mono-num text-[9px] font-semibold text-slate-400 shrink-0">
                          {ally.alive
                            ? ally.statusLabel
                              ? `${ally.compassDir} · ${ally.statusLabel}`
                              : ally.compassDir
                            : `${ally.kills}K`}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <div className="h-1.5 flex-1 rounded-sm bg-slate-900 overflow-hidden">
                          <div
                            className="h-full transition-all duration-150"
                            style={{ width: `${Math.max(0, Math.min(100, ally.hp))}%`, backgroundColor: barColor }}
                          />
                        </div>
                        <span className="font-mono-num text-[9px] text-slate-400 w-5 text-right leading-none">
                          {ally.alive ? ally.hp : 0}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>

        {/* GRID AREA: MID-CENTER — Unobstructed Sightline + Stacked Alerts (Top) + Interact Prompt (Bottom) */}
        <div className="match-hud-area-mid-center grid grid-rows-[auto_minmax(0,1fr)_auto] items-center justify-items-center w-full h-full pointer-events-none">
          {/* Upper Center Stack: Spectator Badge, Notifications, Kill & Streak Banners */}
          <div className="flex flex-col items-center gap-1.5 pt-1 max-w-[92vw]">
            {isSpectating && spec && !hud.paused && (
              <div
                className={`flex items-center gap-2 px-3 py-1 ${panelShapeClass}`}
                style={plateStyle(true)}
              >
                <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">
                  Assistindo ao Vivo
                </span>
                <span className="text-xs font-mono-num text-slate-200 whitespace-nowrap">
                  Jogador {spec.spectatorIndex + 1}/{Math.max(1, spec.totalTargets)}
                </span>
              </div>
            )}

            {visibleNotifications.length > 0 && (
              <div className="flex flex-col items-center">
                {visibleNotifications.map((n) => {
                  const accentColor =
                    n.kind === 'kill'
                      ? '#f87171'
                      : n.kind === 'zone'
                        ? '#fb923c'
                        : n.kind === 'drop' || n.kind === 'loot' || n.kind === 'squad'
                          ? '#38bdf8'
                          : n.kind === 'friend'
                            ? '#34d399'
                            : n.kind === 'like'
                              ? '#f472b6'
                              : accent;
                  return (
                    <div
                      key={n.id}
                      className={`relative overflow-hidden px-2.5 py-0.5 max-w-[min(82vw,310px)] flex items-center gap-1.5 animate-notif-in text-white bg-[#080e1a]/88 shadow-[0_4px_14px_rgba(0,0,0,0.5)] ${panelShapeClass}`}
                      style={{
                        border: `1px solid ${accentColor}66`,
                      }}
                    >
                      <GameNotificationEmblem kind={n.kind} className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-[10.5px] font-semibold tracking-tight truncate leading-snug">
                        {n.title}
                      </span>
                      {n.detail && (
                        <span className="text-[10px] text-slate-300 truncate max-w-[110px] shrink-0">
                          · {n.detail}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {hud.codmMedal && !hud.killBannerActive && !isSpectating && (
              <div
                key={hud.codmMedal.id}
                className="pointer-events-none flex flex-col items-center px-5 py-1.5 border-y"
                style={{
                  borderColor:
                    hud.codmMedal.accent === 'gold'
                      ? 'rgba(251, 191, 36, 0.72)'
                      : hud.codmMedal.accent === 'cyan'
                        ? 'rgba(56, 189, 248, 0.72)'
                        : 'rgba(239, 68, 68, 0.78)',
                  background:
                    'linear-gradient(90deg, transparent, rgba(8, 12, 19, 0.9) 22%, rgba(8, 12, 19, 0.92) 78%, transparent)',
                }}
              >
                <span
                  className="font-display text-sm sm:text-base font-extrabold tracking-[0.22em] uppercase leading-tight"
                  style={{
                    color:
                      hud.codmMedal.accent === 'gold'
                        ? '#fde047'
                        : hud.codmMedal.accent === 'cyan'
                          ? '#7dd3fc'
                          : '#f87171',
                  }}
                >
                  {hud.codmMedal.title}
                </span>
                <span className="font-mono-num text-[9.5px] font-bold tracking-[0.18em] text-slate-300 uppercase">
                  {hud.codmMedal.sub}
                </span>
              </div>
            )}

            {hud.killBannerActive && !isSpectating && (
              <div
                className={`px-7 py-1.5 font-display text-xl sm:text-3xl font-black tracking-widest uppercase whitespace-nowrap pointer-events-none flex flex-col items-center gap-0.5 ${
                  hud.killBannerGoldenSkull
                    ? 'text-amber-100 drop-shadow-[0_2px_18px_rgba(245,158,11,0.95)]'
                    : 'text-white drop-shadow-[0_2px_12px_rgba(220,38,38,0.9)]'
                }`}
                style={{
                  background: hud.killBannerGoldenSkull
                    ? 'linear-gradient(90deg, transparent, rgba(180, 83, 9, 0.94) 18%, rgba(234, 88, 12, 0.95) 50%, rgba(180, 83, 9, 0.94) 82%, transparent)'
                    : 'linear-gradient(90deg, transparent, rgba(185, 28, 28, 0.92) 20%, rgba(185, 28, 28, 0.92) 80%, transparent)',
                }}
              >
                <div className="flex items-center gap-2.5">
                  {hud.killBannerGoldenSkull ? (
                    <GoldenSkullBadgeSvg className="w-8 h-8 sm:w-10 sm:h-10 shrink-0 golden-skull-glow" />
                  ) : (
                    <GameNotificationEmblem kind="kill" className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
                  )}
                  <span className={hud.killBannerGoldenSkull ? 'royale-gold-nick' : ''}>
                    {hud.killBannerGoldenSkull ? `${hud.playerName} · ELIMINADO!` : 'ELIMINADO!'}
                  </span>
                  {hud.killBannerGoldenSkull && (
                    <GoldenSkullBadgeSvg className="w-8 h-8 sm:w-10 sm:h-10 shrink-0 golden-skull-glow" />
                  )}
                </div>
                {hud.killBannerGoldenSkull && hud.killBannerSkinName && (
                  <span className="text-[10px] sm:text-xs font-bold tracking-[0.2em] text-amber-200">
                    {hud.killBannerSkinName}
                  </span>
                )}
              </div>
            )}

            {!isSpectating && hud.bannerMessage && visibleNotifications.length === 0 && (
              <div
                className={`relative overflow-hidden px-2.5 py-0.5 max-w-[min(82vw,310px)] text-[10.5px] font-semibold text-white flex items-center gap-1.5 bg-[#080e1a]/88 ${panelShapeClass}`}
                style={plateStyle(true)}
              >
                <MiniHeroProOfficialLogo className="w-3.5 h-3.5 shrink-0" />
                {hud.verified && hud.bannerMessage.includes('☠') && (
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <VerifiedVBadge size="xs" />
                    <span className="text-[10px] font-bold tracking-wider uppercase text-amber-200">
                      {hud.playerName}
                    </span>
                  </span>
                )}
                <span className="truncate">{hud.bannerMessage}</span>
              </div>
            )}

            {hud.streakMessage && (
              <div className="font-display text-xl sm:text-3xl font-bold text-amber-300 drop-shadow-[0_2px_10px_rgba(245,158,11,0.85)] whitespace-nowrap">
                {hud.streakMessage}
              </div>
            )}
          </div>

          {/* Open Center Aiming Sightline Spacer */}
          <div className="pointer-events-none" aria-hidden="true" />

          {/* Lower Center Stack: Gloo Preview Hint + MODULE 8 Contextual Interact Prompt & Progress */}
          <div className="flex flex-col items-center gap-1.5 pb-1">
            {hud.glooPreviewActive && !isSpectating && (
              <div className="px-3 py-1 rounded bg-slate-950/90 border border-cyan-400/70 text-cyan-200 text-xs font-bold whitespace-nowrap pointer-events-none">
                Prévia do Gelo ativa · Solte para posicionar
              </div>
            )}

            {!isSpectating && !hud.inVehicle && hudLayout.prompt.visible && (hud.promptText || progVal > 0) && (() => {
              const mod = getGridModStyle('prompt', 'bottom center', 110, 26);
              return (
                <div
                  className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} flex flex-col items-center gap-1.5`}
                  style={mod.style}
                >
                  {hud.promptText && (
                    <button
                      data-hud-interactive="true"
                      onClick={onInteract}
                      style={{ backgroundColor: accent, color: '#ffffff' }}
                      className={`pointer-events-auto min-h-[38px] sm:min-h-[42px] flex items-center gap-2 px-3.5 py-1.5 font-bold text-xs shadow-lg cursor-pointer whitespace-nowrap border border-white/30 ${panelShapeClass}`}
                    >
                      {hud.promptText.includes('Porta') ? (
                        <DoorOpen className="w-3.5 h-3.5" />
                      ) : hud.promptText.includes('Loot') || hud.promptText.includes('Drop') ? (
                        <Package className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUp className="w-3.5 h-3.5" />
                      )}
                      <span>{hud.promptText}</span>
                    </button>
                  )}
                  {progVal > 0 && (
                    <div className="w-40 sm:w-44 h-2 rounded-sm bg-slate-950/90 border border-white/15 overflow-hidden">
                      <div className="h-full transition-all duration-75" style={{ width: `${progVal * 100}%`, backgroundColor: accent }} />
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* FREE FIRE VERTICAL ALTITUDE & SPEED DROP GAUGE */}
        {!isSpectating && !hud.paused && (hud.airState === 2 || hud.airState === 3) && (() => {
          const groundAlt = Math.max(0, hud.groundAltitude ?? hud.altitude);
          const speedKmh = Math.max(0, hud.dropSpeedKmh ?? 0);
          const isParachute = hud.airState === 3;
          const isFastDive = !isParachute && speedKmh >= 155;
          const altPct = Math.max(0, Math.min(100, (groundAlt / 320) * 100));
          const autoOpenPct = Math.min(100, (52 / 320) * 100);
          return (
            <div className="fixed right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 pointer-events-none flex flex-col items-end gap-2">
              <div className="flex items-stretch gap-2.5 px-2.5 py-2.5 rounded-lg bg-[#090f1d]/92 border border-white/15 shadow-xl">
                <div className="flex flex-col justify-between items-end text-right min-w-[66px]">
                  <div>
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      {isParachute ? 'Paraquedas' : isFastDive ? 'Mergulho' : 'Queda Livre'}
                    </div>
                    <div className={`font-mono text-lg font-extrabold leading-none mt-0.5 tabular-nums ${
                      isFastDive ? 'text-sky-300' : isParachute ? 'text-amber-300' : 'text-white'
                    }`}>
                      {speedKmh}
                    </div>
                    <div className="text-[9px] font-bold text-slate-400">KM/H</div>
                  </div>
                  <div className="pt-2 border-t border-white/10 w-full">
                    <div className="font-mono text-sm font-extrabold text-white leading-none tabular-nums">
                      {groundAlt}m
                    </div>
                    <div className="text-[8px] font-bold uppercase tracking-wider text-slate-400 mt-0.5">
                      Altitude
                    </div>
                  </div>
                </div>
                <div className="relative w-3 h-36 rounded-full bg-slate-900 border border-white/15 overflow-hidden">
                  <div
                    className="absolute inset-x-0 bottom-0 bg-amber-500/35 border-t border-amber-400"
                    style={{ height: `${autoOpenPct}%` }}
                  />
                  <div
                    className={`absolute inset-x-0 bottom-0 transition-all duration-75 ${
                      isParachute ? 'bg-amber-400/75' : isFastDive ? 'bg-sky-400/80' : 'bg-white/60'
                    }`}
                    style={{ height: `${altPct}%` }}
                  />
                  <div
                    className="absolute left-0 right-0 h-1.5 -mb-0.5 bg-white shadow-[0_0_8px_#fff] transition-all duration-75"
                    style={{ bottom: `${altPct}%` }}
                  />
                </div>
              </div>
              {!isParachute && (
                <button
                  data-hud-interactive="true"
                  onClick={onInteract}
                  className="pointer-events-auto px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-extrabold text-[11px] uppercase tracking-wider shadow-lg border border-amber-200/70 cursor-pointer transition"
                >
                  Abrir Paraquedas [Espaço]
                </button>
              )}
              <div className="px-2 py-1 rounded bg-[#090f1d]/90 border border-white/10 text-[10px] font-semibold text-slate-300 whitespace-nowrap">
                {isParachute ? 'W/S: Planar · A/D: Curva' : 'W: Mergulhar · A/D: Virar'}
              </div>
            </div>
          );
        })()}

        {/* GRID AREA: MID-RIGHT — MODULE 22 Tactical Utilities (On-Foot Only — auto-hidden in vehicles) */}
        <div className="match-hud-area-mid-right">
          {!isPrematch && !isSpectating && loadout.touchHud && !hud.paused && !hud.inVehicle && hudLayout.touchUtils.visible && (() => {
            const mod = getGridModStyle('touchUtils', 'right center', 68, 28);
            return (
              <div
                data-hud-interactive="true"
                className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} pointer-events-auto flex flex-col items-end gap-1.5`}
                style={mod.style}
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onToggleDrone();
                    }}
                    className={`w-10 h-10 border-2 flex items-center justify-center relative ${touchBtnShapeClass} ${
                      hud.droneActive
                        ? 'bg-cyan-500 text-slate-950 border-cyan-200'
                        : hud.drones > 0
                          ? 'bg-slate-950/88 border-cyan-400 text-cyan-300'
                          : 'bg-slate-950/60 border-white/25 text-slate-500'
                    }`}
                    title="Drone de Reconhecimento"
                  >
                    <HudActionIcon kind="drone" pack={hudCustom.iconPack} className="w-4 h-4" />
                    <span className="absolute -bottom-1 -right-1 text-[8px] font-bold bg-cyan-400 text-slate-950 px-1 rounded-full">
                      {hud.droneActive ? `${Math.ceil(hud.droneTimeLeft)}s` : hud.drones}
                    </span>
                  </button>
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onPingEnemy();
                    }}
                    className={`w-10 h-10 bg-slate-950/88 border-2 border-amber-400 text-amber-300 flex items-center justify-center ${touchBtnShapeClass}`}
                    title="Marcar inimigo (Ping)"
                  >
                    <HudActionIcon kind="ping" pack={hudCustom.iconPack} className="w-4 h-4" />
                  </button>
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onToggleMic();
                    }}
                    className={`w-10 h-10 border-2 flex items-center justify-center ${touchBtnShapeClass} ${
                      hud.voice.micEnabled
                        ? 'bg-emerald-900/80 border-emerald-400 text-emerald-300'
                        : 'bg-slate-950/88 border-white/60 text-slate-300'
                    }`}
                    title="Alternar Microfone"
                  >
                    <HudActionIcon
                      kind={hud.voice.micEnabled ? 'mic' : 'mic_off'}
                      pack={hudCustom.iconPack}
                      className="w-4 h-4"
                    />
                  </button>
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onToggleSilencer();
                    }}
                    className={`w-10 h-10 border-2 flex items-center justify-center text-[9px] font-bold ${touchBtnShapeClass} ${
                      !hud.hasSilencer
                        ? 'bg-slate-950/60 border-white/25 text-slate-500'
                        : hud.silencer
                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                          : 'bg-slate-950/88 border-white/70 text-slate-200'
                    }`}
                    title="Supressor SOCOM QDC"
                  >
                    QDC
                  </button>
                </div>
                {hud.droneActive && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onDroneVertical(-1);
                      }}
                      onPointerUp={() => onDroneVertical(0)}
                      onPointerCancel={() => onDroneVertical(0)}
                      className={`w-10 h-10 bg-slate-900/88 border-2 border-cyan-400 text-cyan-300 flex items-center justify-center ${touchBtnShapeClass}`}
                      title="Descer drone"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onDroneVertical(1);
                      }}
                      onPointerUp={() => onDroneVertical(0)}
                      onPointerCancel={() => onDroneVertical(0)}
                      className={`w-10 h-10 bg-slate-900/88 border-2 border-cyan-400 text-cyan-300 flex items-center justify-center ${touchBtnShapeClass}`}
                      title="Subir drone"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* GRID AREA: BOT-LEFT — Left Thumb Zone (Sprint Toggle, Left Fire Trigger & Idle Joystick Anchor) */}
        <div className="match-hud-area-bot-left grid grid-flow-row auto-rows-max justify-items-start gap-2">
          {/* SPRINT ("CORRER") TOGGLE BUTTON (On Foot) */}
          {!isSpectating && !hud.paused && !hud.inVehicle && !hud.droneActive && hud.airState === 0 && (
            <button
              type="button"
              data-hud-interactive="true"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleSprint?.();
              }}
              className={`pointer-events-auto min-h-[40px] sm:min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 font-display font-bold text-xs uppercase tracking-wider shadow-lg active:scale-95 transition-colors cursor-pointer ${
                hud.sprinting || hud.autoSprint
                  ? 'bg-amber-400 border-white text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.55)]'
                  : 'bg-slate-950/88 border-white/55 text-slate-100 hover:border-amber-300'
              }`}
              title="Correr / Corrida Automática [SHIFT ou CAPS]"
            >
              <Footprints className="w-4 h-4 shrink-0" />
              <span>{hud.autoSprint ? 'Correndo' : hud.sprinting ? 'Sprint' : 'Correr'}</span>
              <span className="hidden md:inline font-mono-num text-[10px] opacity-75">[SHIFT]</span>
            </button>
          )}

          {!isSpectating && loadout.touchHud && !hud.paused && !hud.inVehicle && (
            <div className="grid grid-flow-col auto-cols-max items-end gap-2.5">
              {/* Idle Virtual Joystick Guide (opacity toggled via ref with zero React re-renders) */}
              {hudLayout.joystick.visible && (() => {
                const mod = getGridModStyle('joystick', 'bottom left', 56, 56);
                return (
                  <div
                    ref={joyIdleGuideRef}
                    className={`${mod.isFreeform ? 'fixed z-10' : 'relative'} w-22 h-22 sm:w-24 sm:h-24 rounded-full border-2 border-dashed bg-black/20 pointer-events-none flex items-center justify-center`}
                    style={{ ...mod.style, borderColor: `${accent}88` }}
                  >
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/35 border border-white/60" />
                  </div>
                );
              })()}

              {/* MODULE 12: Left Secondary Fire Button (hidden during Pre-Match Lobby) */}
              {!isPrematch && hudLayout.touchFireLeft.visible && (() => {
                const mod = getGridModStyle('touchFireLeft', 'bottom left', 36, 36);
                return (
                  <button
                    type="button"
                    data-hud-interactive="true"
                    style={{ ...mod.style, backgroundColor: accent }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onTouchFire(true);
                    }}
                    onPointerUp={() => onTouchFire(false)}
                    onPointerCancel={() => onTouchFire(false)}
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} pointer-events-auto w-13 h-13 sm:w-14 sm:h-14 border-2 border-amber-300 text-white shadow-xl flex items-center justify-center active:scale-95 transition-transform ${touchBtnShapeClass}`}
                    title="Atirar (Esquerdo)"
                  >
                    <HudActionIcon kind="fire" pack={hudCustom.iconPack} className="w-6 h-6 sm:w-7 sm:h-7" />
                  </button>
                );
              })()}
            </div>
          )}
        </div>

        {/* GRID AREA: BOT-CENTER — Vitals + Weapon Hotbar OR Vehicle Cockpit OR Live Spectator Dock */}
        <div className="match-hud-area-bot-center flex flex-col items-center justify-end w-full">
          {/* LIVE SPECTATOR DOCK */}
          {isSpectating && spec && !hud.paused && (
            <div
              data-hud-interactive="true"
              className={`pointer-events-auto w-full max-w-[540px] p-3 sm:p-3.5 space-y-2.5 ${panelShapeClass}`}
              style={plateStyle(true)}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-sky-400 shrink-0" />
                    <span
                      className={`font-display text-base sm:text-lg font-bold truncate ${
                        spec.targetElitePass ? 'elite-pass-name' : 'text-white'
                      }`}
                    >
                      {spec.targetNick}
                    </span>
                    {spec.targetIsReal && (
                      <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 shrink-0">
                        REAL
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-300 flex items-center gap-2 mt-0.5">
                    <span className="text-amber-300 font-semibold">{spec.targetHero}</span>
                    <span>·</span>
                    <span>
                      {spec.targetWeaponIndex >= 0 && WEAPONS[spec.targetWeaponIndex]
                        ? WEAPONS[spec.targetWeaponIndex].n
                        : 'Desarmado'}
                    </span>
                    <span>·</span>
                    <span className="font-mono-num text-rose-300 font-bold">{spec.targetKills} abates</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onSpectatePrev}
                    className="h-9 px-2.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-bold text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span className="hidden sm:inline">Anterior</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSpectateNext}
                    className="h-9 px-2.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-bold text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <span className="hidden sm:inline">Próximo</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-rose-400">HP</span>
                  <div className="flex-1 h-2 rounded-sm bg-slate-950 border border-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-150"
                      style={{ width: `${Math.max(0, Math.min(100, spec.targetHp))}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-xs font-bold text-white w-7 text-right">
                    {Math.round(spec.targetHp)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <div className="flex-1 h-2 rounded-sm bg-slate-950 border border-white/10 overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-150"
                      style={{ width: `${Math.max(0, Math.min(100, spec.targetArmor))}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-xs font-bold text-cyan-200 w-7 text-right">
                    {Math.round(spec.targetArmor)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-[1fr_auto] gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={spec.likedTarget}
                  onClick={onSpectateLike}
                  className={`h-10 px-3 sm:px-4 rounded-lg font-display font-bold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                    spec.likedTarget
                      ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 cursor-default'
                      : 'bg-rose-600 hover:bg-rose-500 border border-amber-300/60 text-white shadow-lg'
                  }`}
                >
                  <ThumbsUp className="w-4 h-4 shrink-0" />
                  <span className="truncate">{spec.likedTarget ? 'Curtiu! 👍' : `Dar Like 👍 para ${spec.targetNick}`}</span>
                </button>

                <button
                  type="button"
                  onClick={onSpectateFinish}
                  className="h-10 px-3.5 sm:px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs sm:text-sm tracking-wide flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Ver Resultado</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* DEDICATED COMPACT VEHICLE COCKPIT & STEERING WHEEL HUD */}
          {!isSpectating && !hud.paused && hud.inVehicle && !hud.droneActive && (
            <VehicleHud
              hud={hud}
              interactKeyLabel={formatKeyLabel(loadout.keybinds.interact)}
              showTouchControls={Boolean(loadout.touchHud)}
              accent={accent}
              onDriveInput={onTouchJoystick}
              onVehicleBoost={onVehicleBoost}
              onVehicleHorn={onVehicleHorn}
              onExitVehicle={onExitVehicle}
              onCycleCamera={onCycleCamera}
              onTouchJump={onTouchJump}
              onToggleCrouch={onToggleCrouch}
              onTouchFire={onTouchFire}
            />
          )}

          {/* ON-FOOT COMBAT DOCK: Responsive CSS Grid uniting Player Vitals (MODULE 7) + Weapon Hotbar (MODULE 9) */}
          {!isPrematch && !isSpectating && !hud.inVehicle && (
            <div className="grid grid-cols-1 gap-1.5 w-full max-w-[330px] sm:max-w-[380px] justify-items-center">
              {/* MODULE 7: Player Tactical Vitals, Armor & Consumables */}
              {hudLayout.status.visible && (() => {
                const mod = getGridModStyle('status', 'bottom center', 112, 46);
                return (
                  <div
                    className={`${mod.isFreeform ? 'fixed z-20 w-60 sm:w-72' : 'relative w-full max-w-[296px] sm:max-w-[324px]'} p-2 sm:p-2.5 space-y-1 sm:space-y-1.5 hud-contain ${panelShapeClass}`}
                    style={{ ...mod.style, ...plateStyle(false) }}
                  >
                    <BannerPlate
                      bannerIndex={hud.bannerIndex}
                      bg={hud.bannerBg}
                      className="px-2 py-0.5 sm:py-1 rounded-sm border border-white/15 match-hud-hide-short"
                    >
                      <div className="w-full flex items-center gap-1.5">
                        {hud.verified && <VerifiedVBadge size="xs" />}
                        <span
                          className={`text-[11px] sm:text-xs font-bold truncate ${
                            hud.hasElitePass ? 'elite-pass-name' : 'text-white'
                          }`}
                        >
                          {hud.playerName}
                        </span>
                        {hud.heroLabel && <span className="text-[10px] text-white/85 truncate ml-auto">{hud.heroLabel}</span>}
                      </div>
                    </BannerPlate>

                    <TacticalCombatVitalsHud
                      hp={hud.hp}
                      maxHp={hud.maxHp}
                      armor={hud.armor}
                      armorMax={hud.armorMax}
                      vestTier={hud.vestTier}
                      vestDurabilityPct={hud.vestDurabilityPct}
                      healing={hud.healing}
                      cameraMode={hud.cameraMode}
                      onCycleCamera={onCycleCamera}
                      onUseMedkit={onUseMedkit}
                      medkits={hud.medkits}
                    />

                    <button
                      type="button"
                      data-hud-interactive="true"
                      onClick={() => setInventoryVisible(!inventoryOpen)}
                      className="pointer-events-auto w-full flex items-center justify-between gap-2 px-1.5 py-1 rounded-sm bg-slate-950/85 hover:bg-slate-900 border border-amber-400/35 hover:border-amber-400/75 text-[10px] font-mono-num transition-colors cursor-pointer"
                      title="Abrir Inventário / Mochila [TAB ou I]"
                    >
                      <span className="flex items-center gap-1 font-bold" style={{ color: BACKPACK_CONFIGS[hud.backpackLevel].cssColor }}>
                        <Backpack className="w-3.5 h-3.5 shrink-0" />
                        Mochila {BACKPACK_CONFIGS[hud.backpackLevel].shortName}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/45 text-amber-300 font-bold text-[9px] uppercase tracking-wider">
                        Inventário [TAB]
                      </span>
                    </button>

                    <div className="grid grid-cols-6 items-center gap-1 pt-1 border-t border-white/10 text-[10px] sm:text-[11px] font-mono-num text-slate-200">
                      <button
                        data-hud-interactive="true"
                        onClick={onUseMedkit}
                        className="pointer-events-auto hover:text-emerald-300 cursor-pointer flex items-center justify-center gap-0.5"
                        title={`Kit Médico (${formatKeyLabel(loadout.keybinds.medkit)})`}
                      >
                        <span className="w-4 h-4 rounded-sm overflow-hidden border border-emerald-400/50 shrink-0 inline-flex items-center justify-center">
                          {!medkitBadgeBroken ? (
                            <img
                              src={HUD_MEDKIT_BADGE_URL}
                              alt="Kit Médico"
                              referrerPolicy="no-referrer"
                              onError={() => setMedkitBadgeBroken(true)}
                              className="w-full h-full object-cover scale-110"
                            />
                          ) : (
                            <HeartPulse className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                        </span>
                        <span>{hud.medkits}</span>
                      </button>

                      <button
                        data-hud-interactive="true"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          if (onStartIceWallPreview) onStartIceWallPreview();
                        }}
                        onPointerUp={(e) => {
                          e.stopPropagation();
                          if (onConfirmIceWallPreview) onConfirmIceWallPreview();
                          else onDeployIceWall();
                        }}
                        onPointerCancel={() => onCancelIceWallPreview?.()}
                        className={`pointer-events-auto flex items-center justify-center gap-0.5 hover:text-sky-300 cursor-pointer ${
                          hud.glooPreviewActive ? 'text-cyan-300 font-bold' : ''
                        }`}
                        title={`Parede de Gelo — segure para mirar, solte para colocar (${formatKeyLabel(loadout.keybinds.iceWall)})`}
                      >
                        <span className="w-4 h-4 rounded-sm overflow-hidden border border-sky-400/50 shrink-0 inline-flex items-center justify-center">
                          {!gearBadgeBroken ? (
                            <img
                              src={HUD_GEAR_BADGE_URL}
                              alt="Gelo"
                              referrerPolicy="no-referrer"
                              onError={() => setGearBadgeBroken(true)}
                              className="w-full h-full object-cover scale-110"
                            />
                          ) : (
                            <Snowflake className="w-3.5 h-3.5 text-sky-300" />
                          )}
                        </span>
                        <span>{hud.iceWalls}</span>
                      </button>

                      <button
                        data-hud-interactive="true"
                        onClick={onThrowGrenade}
                        className="pointer-events-auto hover:text-amber-300 cursor-pointer flex items-center justify-center gap-0.5"
                        title={`Granada de Explosão (${formatKeyLabel(loadout.keybinds.grenade)})`}
                      >
                        <Flame className="w-3.5 h-3.5 text-amber-400" />
                        <span>{hud.grenades}</span>
                      </button>

                      <button
                        data-hud-interactive="true"
                        onClick={onThrowSmokeGrenade}
                        className="pointer-events-auto hover:text-slate-100 cursor-pointer flex items-center justify-center gap-0.5"
                        title={`Granada de Fumaça (${formatKeyLabel(loadout.keybinds.smokeGrenade)})`}
                      >
                        <CloudFog className="w-3.5 h-3.5 text-slate-300" />
                        <span>{hud.smokeGrenades}</span>
                      </button>

                      {onThrowFlashbang && (
                        <button
                          data-hud-interactive="true"
                          onClick={onThrowFlashbang}
                          className="pointer-events-auto hover:text-cyan-200 cursor-pointer flex items-center justify-center gap-0.5"
                          title="Granada de Luz / Flashbang [Y]"
                        >
                          <Zap className="w-3.5 h-3.5 text-cyan-300" />
                          <span>{hud.flashbangs ?? 0}</span>
                        </button>
                      )}

                      {onThrowMolotov && (
                        <button
                          data-hud-interactive="true"
                          onClick={onThrowMolotov}
                          className="pointer-events-auto hover:text-orange-200 cursor-pointer flex items-center justify-center gap-0.5"
                          title="Coquetel Molotov Incendiário [U]"
                        >
                          <Flame className="w-3.5 h-3.5 text-orange-500" />
                          <span>{hud.molotovs ?? 0}</span>
                        </button>
                      )}

                      <button
                        data-hud-interactive="true"
                        onClick={onToggleDrone}
                        className={`pointer-events-auto flex items-center justify-center gap-0.5 cursor-pointer ${
                          hud.droneActive
                            ? 'text-cyan-300 font-bold'
                            : hud.drones > 0
                              ? 'text-cyan-200 hover:text-cyan-100'
                              : 'text-slate-500'
                        }`}
                        title={`Drone (${formatKeyLabel(loadout.keybinds.drone)})`}
                      >
                        <Radar className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{hud.drones}</span>
                      </button>

                      <button
                        data-hud-interactive="true"
                        onClick={onToggleSilencer}
                        className={`pointer-events-auto text-[9px] px-1 py-0.5 rounded border cursor-pointer text-center ${
                          !hud.hasSilencer
                            ? 'bg-slate-900/70 border-white/10 text-slate-500'
                            : hud.silencer
                              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300 font-bold'
                              : 'bg-slate-900 border-white/20 text-slate-300'
                        }`}
                        title={hud.hasSilencer ? 'Alternar Supressor SOCOM QDC [N]' : 'Supressor SOCOM QDC não coletado'}
                      >
                        {hud.hasSilencer ? (hud.silencer ? 'QDC' : 'OFF') : 'QDC'}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* MODULE 9: Ammo Readout & 3-Slot Weapon Hotbar */}
              {hudLayout.weapons.visible && (() => {
                const mod = getGridModStyle('weapons', 'bottom center', 135, 34);
                return (
                  <div
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative w-full'} flex flex-col items-center gap-1 hud-contain`}
                    style={mod.style}
                  >
                    <div className="font-mono-num text-white drop-shadow-[0_1px_4px_#000] text-xs sm:text-sm font-bold flex items-center gap-2">
                      {hud.weaponIndex < 0 ? (
                        <span className={`px-3 py-0.5 sm:py-1 text-[11px] sm:text-xs text-slate-200 font-sans whitespace-nowrap ${panelShapeClass}`} style={plateStyle(false)}>
                          Desarmado · <span style={{ color: themeCfg.secondary }} className="font-semibold">Colete arma e munição</span>
                        </span>
                      ) : hud.reloading > 0 ? (
                        <span className={`px-2.5 py-0.5 text-amber-300 text-xs ${panelShapeClass}`} style={plateStyle(true)}>
                          Recarregando…
                        </span>
                      ) : (
                        <div className={`flex items-center gap-2 px-2.5 sm:px-3 py-0.5 ${panelShapeClass}`} style={plateStyle(false)}>
                          <span>
                            <strong className="text-lg sm:text-2xl">{hud.ammo[hud.weaponIndex] ?? 0}</strong>
                            <span className="text-slate-300"> / {hud.reserve[hud.weaponIndex] ?? 0}</span>
                          </span>
                          {hud.activeCaliber && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold border"
                              style={{ borderColor: `${accent}88`, color: themeCfg.secondary, backgroundColor: `${accent}22` }}
                            >
                              {hud.activeCaliber}
                            </span>
                          )}
                          {(() => {
                            const activeSkinIdx = hud.activeWeaponSkinIndex ?? loadout.ws;
                            const activeSkinDef = WEAPON_SKINS[activeSkinIdx];
                            if (!(hud.activeWeaponSkinGlow || Boolean(activeSkinDef?.effectType)) || !hud.activeWeaponSkinName) {
                              return null;
                            }
                            return (
                              <span
                                className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 border text-[10px] font-bold"
                                style={{ borderColor: hud.weaponSkinColor, color: hud.weaponSkinColor }}
                              >
                                <Sparkles className="w-2.5 h-2.5" />
                                {activeSkinDef?.effectLabel || hud.activeWeaponSkinName}
                              </span>
                            );
                          })()}
                        </div>
                      )}
                    </div>

                    <div className={`${hudCustom.showWeaponSlotsMobile ? 'grid' : 'hidden sm:grid'} grid-cols-3 gap-1.5 w-full max-w-[300px] sm:max-w-[340px]`}>
                      {hud.loadoutSlots.map((wId, slotIdx) => {
                        if (wId < 0 || !WEAPONS[wId]) {
                          return (
                            <div
                              key={`empty-${slotIdx}`}
                              className={`flex flex-col items-center justify-center h-[36px] sm:h-[46px] px-1.5 py-0.5 text-slate-500 text-[10px] font-semibold ${panelShapeClass}`}
                              style={plateStyle(false)}
                            >
                              <span className="font-mono-num">[{slotIdx + 1}]</span>
                              <span>Vazio</span>
                            </div>
                          );
                        }
                        const active = wId === hud.weaponIndex;
                        const wDef = WEAPONS[wId];
                        const slotSkinIdx = hud.weaponSlotSkins?.[wId] ?? loadout.ws;
                        return (
                          <button
                            key={`${slotIdx}-${wId}`}
                            data-hud-interactive="true"
                            onClick={() => onSwitchWeapon(wId)}
                            style={plateStyle(active)}
                            className={`pointer-events-auto flex flex-col items-center px-1.5 sm:px-2 py-1 transition-colors cursor-pointer min-w-0 ${panelShapeClass} ${
                              active ? 'text-white' : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            <WeaponSvg weaponIndex={wId} skinIndex={slotSkinIdx} className="w-10 sm:w-14 h-3.5 sm:h-5" />
                            <div className="flex items-center justify-between w-full text-[9px] sm:text-[11px] font-bold mt-0.5 gap-1">
                              <span className="truncate">{wDef.n}</span>
                              <span className="font-mono-num shrink-0" style={{ color: themeCfg.secondary }}>{hud.ammo[wId] ?? 0}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Equipped Attachments Strip */}
                    {hud.weaponIndex >= 0 && (
                      <div className="flex flex-wrap items-center justify-center gap-1 match-hud-hide-short">
                        <button
                          type="button"
                          data-hud-interactive="true"
                          onClick={onCycleScope}
                          className={`pointer-events-auto flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${
                            hud.scopeVariant > 0
                              ? 'bg-slate-950/90 border-sky-400/60 text-sky-200'
                              : 'bg-slate-950/75 border-white/10 text-slate-400'
                          }`}
                          title="Alternar Mira Holográfica equipada [K]"
                        >
                          <img src={attachHoloUrl} alt="Mira" referrerPolicy="no-referrer" className="w-4 h-3 rounded-xs object-cover" />
                          <span>{hud.scopeLabel}</span>
                        </button>

                        <div
                          className={`flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold ${
                            hud.stockLevel > 0
                              ? 'bg-slate-950/90 border-amber-400/60 text-amber-200'
                              : 'bg-slate-950/75 border-white/10 text-slate-500'
                          }`}
                          title={hud.stockLabel}
                        >
                          <img src={attachStockUrl} alt="Coronha" referrerPolicy="no-referrer" className="w-4 h-3 rounded-xs object-cover" />
                          <span>{hud.stockLevel > 0 ? `Cor. Nv${hud.stockLevel}` : 'Sem Cor.'}</span>
                        </div>

                        <div
                          className={`flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold ${
                            hud.magLevel > 0
                              ? 'bg-slate-950/90 border-purple-400/60 text-purple-200'
                              : 'bg-slate-950/75 border-white/10 text-slate-500'
                          }`}
                          title={hud.magLabel}
                        >
                          <img src={attachMagUrl} alt="Pente" referrerPolicy="no-referrer" className="w-4 h-3 rounded-xs object-cover" />
                          <span>{hud.magLevel > 0 ? `Pente Nv${hud.magLevel}` : 'Pente Base'}</span>
                        </div>

                        {hud.hasSilencer && (
                          <button
                            type="button"
                            data-hud-interactive="true"
                            onClick={onToggleSilencer}
                            className={`pointer-events-auto px-1.5 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${
                              hud.silencer
                                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                                : 'bg-slate-950/80 border-white/15 text-slate-400'
                            }`}
                          >
                            {hud.silencer ? 'SIL' : 'SIL OFF'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* GRID AREA: BOT-RIGHT — Ergonomic CSS Grid Touch Combat Pad OR Desktop Pointer Lock Hint */}
        <div className="match-hud-area-bot-right">
          {!isSpectating && !loadout.touchHud && !hud.pointerLocked && !hud.paused && (
            <div
              className={`px-3 py-1.5 text-xs text-slate-300 ${panelShapeClass}`}
              style={plateStyle(false)}
            >
              Clique no jogo para travar a mira · <span className="font-mono-num text-white">Esc</span> libera / pausa
            </div>
          )}

          {!isSpectating && loadout.touchHud && !hud.paused && !hud.inVehicle && isPrematch && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-hud-interactive="true"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleCrouch();
                }}
                className={`pointer-events-auto w-12 h-12 border-2 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass} ${
                  hud.crouching
                    ? 'bg-amber-400 border-white text-slate-950'
                    : 'bg-slate-950/88 border-white/80 text-white'
                }`}
                title="Agachar"
              >
                <HudActionIcon kind="crouch" pack={hudCustom.iconPack} className="w-5 h-5" />
              </button>
              <button
                type="button"
                data-hud-interactive="true"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onTouchJump(true);
                }}
                onPointerUp={() => onTouchJump(false)}
                onPointerCancel={() => onTouchJump(false)}
                className={`pointer-events-auto w-14 h-14 bg-slate-950/90 border-2 border-amber-300 text-white flex items-center justify-center shadow-xl active:scale-95 ${touchBtnShapeClass}`}
                title="Pular"
              >
                <HudActionIcon kind="jump" pack={hudCustom.iconPack} className="w-6 h-6" />
              </button>
            </div>
          )}

          {!isPrematch && !isSpectating && loadout.touchHud && !hud.paused && !hud.inVehicle && (
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2 items-end justify-items-center">
              {/* Row 1: Tactical Consumables & ADS Scope */}
              {hudLayout.btnSmoke.visible ? (() => {
                const mod = getGridModStyle('btnSmoke', 'bottom right', 26, 26);
                return (
                  <button
                    type="button"
                    data-hud-interactive="true"
                    style={mod.style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onThrowSmokeGrenade();
                    }}
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} pointer-events-auto w-11 h-11 bg-slate-950/90 border-2 border-slate-300 text-slate-200 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
                    title="Granada de Fumaça"
                  >
                    <HudActionIcon kind="smoke" pack={hudCustom.iconPack} className="w-5 h-5" />
                    <span className="absolute -bottom-1 -right-1 text-[9px] font-bold bg-slate-200 text-slate-950 px-1.5 rounded-full">
                      {hud.smokeGrenades}
                    </span>
                  </button>
                );
              })() : <div className="w-11 h-11 pointer-events-none" />}

              {hudLayout.btnGrenade.visible ? (() => {
                const mod = getGridModStyle('btnGrenade', 'bottom right', 26, 26);
                return (
                  <button
                    type="button"
                    data-hud-interactive="true"
                    style={mod.style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onThrowGrenade();
                    }}
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} pointer-events-auto w-11 h-11 bg-slate-950/90 border-2 border-amber-400 text-amber-300 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
                    title="Granada de Explosão"
                  >
                    <HudActionIcon kind="grenade" pack={hudCustom.iconPack} className="w-5 h-5" />
                    <span className="absolute -bottom-1 -right-1 text-[9px] font-bold bg-amber-400 text-slate-950 px-1.5 rounded-full">
                      {hud.grenades}
                    </span>
                  </button>
                );
              })() : <div className="w-11 h-11 pointer-events-none" />}

              {hudLayout.btnMedkit.visible ? (() => {
                const mod = getGridModStyle('btnMedkit', 'bottom right', 26, 26);
                return (
                  <button
                    type="button"
                    data-hud-interactive="true"
                    style={mod.style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onUseMedkit();
                    }}
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} pointer-events-auto w-11 h-11 bg-slate-950/90 border-2 border-emerald-400 text-emerald-300 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
                    title="Kit Médico"
                  >
                    <HudActionIcon kind="medkit" pack={hudCustom.iconPack} className="w-5 h-5" />
                    <span className="absolute -bottom-1 -right-1 text-[9px] font-bold bg-emerald-400 text-slate-950 px-1.5 rounded-full">
                      {hud.medkits}
                    </span>
                  </button>
                );
              })() : <div className="w-11 h-11 pointer-events-none" />}

              {hudLayout.btnAds.visible ? (() => {
                const mod = getGridModStyle('btnAds', 'bottom right', 26, 26);
                return (
                  <button
                    type="button"
                    data-hud-interactive="true"
                    style={mod.style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onToggleAds();
                    }}
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} pointer-events-auto w-11 h-11 border-2 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass} ${
                      hud.scoped
                        ? 'bg-sky-400 border-white text-slate-950'
                        : 'bg-slate-950/88 border-white/80 text-white'
                    }`}
                    title="Mirar (ADS)"
                  >
                    <HudActionIcon kind="ads" pack={hudCustom.iconPack} className="w-5 h-5" />
                  </button>
                );
              })() : <div className="w-11 h-11 pointer-events-none" />}

              {/* Row 2: Switch, Ice Wall, Jump & Contextual Quick Interact */}
              {hudLayout.btnSwitch.visible ? (() => {
                const mod = getGridModStyle('btnSwitch', 'bottom right', 26, 26);
                return (
                  <button
                    type="button"
                    data-hud-interactive="true"
                    style={mod.style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onCycleWeapon();
                    }}
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} pointer-events-auto w-11 h-11 bg-slate-950/88 border-2 border-white/80 text-white flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
                    title="Trocar arma"
                  >
                    <HudActionIcon kind="switch" pack={hudCustom.iconPack} className="w-5 h-5" />
                  </button>
                );
              })() : <div className="w-11 h-11 pointer-events-none" />}

              {hudLayout.btnIceWall.visible ? (() => {
                const mod = getGridModStyle('btnIceWall', 'bottom right', 26, 26);
                return (
                  <button
                    type="button"
                    data-hud-interactive="true"
                    style={mod.style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (onStartIceWallPreview) onStartIceWallPreview();
                      else onDeployIceWall();
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      if (onConfirmIceWallPreview) onConfirmIceWallPreview();
                    }}
                    onPointerCancel={(e) => {
                      e.stopPropagation();
                      onCancelIceWallPreview?.();
                    }}
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} pointer-events-auto w-11 h-11 border-2 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass} ${
                      hud.glooPreviewActive
                        ? 'bg-cyan-500/35 border-cyan-300 text-white'
                        : 'bg-slate-950/90 border-sky-400 text-sky-300'
                    }`}
                    title="Parede de Gelo (Segure para prévia, solte para colocar)"
                  >
                    <HudActionIcon kind="icewall" pack={hudCustom.iconPack} className="w-5 h-5" />
                    <span className="absolute -bottom-1 -right-1 text-[9px] font-bold bg-sky-400 text-slate-950 px-1.5 rounded-full">
                      {hud.iceWalls}
                    </span>
                  </button>
                );
              })() : <div className="w-11 h-11 pointer-events-none" />}

              {hudLayout.btnJump.visible ? (() => {
                const mod = getGridModStyle('btnJump', 'bottom right', 26, 26);
                return (
                  <button
                    type="button"
                    data-hud-interactive="true"
                    style={mod.style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onTouchJump(true);
                    }}
                    onPointerUp={() => onTouchJump(false)}
                    onPointerCancel={() => onTouchJump(false)}
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} pointer-events-auto w-11 h-11 bg-slate-950/88 border-2 border-white/80 text-white flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
                    title="Pular"
                  >
                    <HudActionIcon kind="jump" pack={hudCustom.iconPack} className="w-5 h-5" />
                  </button>
                );
              })() : <div className="w-11 h-11 pointer-events-none" />}

              {hud.canInteract ? (
                <button
                  type="button"
                  data-hud-interactive="true"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onInteract();
                  }}
                  className={`pointer-events-auto w-11 h-11 bg-amber-400 text-slate-950 font-bold flex items-center justify-center shadow-lg border-2 border-white/80 active:scale-95 ${touchBtnShapeClass}`}
                  title="Interagir"
                >
                  <HudActionIcon kind="interact" pack={hudCustom.iconPack} className="w-5 h-5" />
                </button>
              ) : (
                <div className="w-11 h-11 pointer-events-none" />
              )}

              {/* Row 3: Reload, Crouch & Prominent Primary Fire Trigger */}
              {hudLayout.btnReload.visible ? (() => {
                const mod = getGridModStyle('btnReload', 'bottom right', 26, 26);
                return (
                  <button
                    type="button"
                    data-hud-interactive="true"
                    style={mod.style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onReload();
                    }}
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} pointer-events-auto w-11 h-11 bg-slate-950/88 border-2 border-white/80 text-white flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
                    title="Recarregar"
                  >
                    <HudActionIcon kind="reload" pack={hudCustom.iconPack} className="w-5 h-5" />
                  </button>
                );
              })() : <div className="w-11 h-11 pointer-events-none" />}

              {hudLayout.btnCrouch.visible ? (() => {
                const mod = getGridModStyle('btnCrouch', 'bottom right', 26, 26);
                const slideReady = hud.sprinting && !hud.crouching && !hud.sliding;
                return (
                  <button
                    type="button"
                    data-hud-interactive="true"
                    style={mod.style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onToggleCrouch();
                    }}
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative'} pointer-events-auto w-11 h-11 border-2 flex flex-col items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass} ${
                      hud.sliding
                        ? 'bg-cyan-400 border-white text-slate-950'
                        : slideReady
                          ? 'bg-amber-500/90 border-amber-200 text-slate-950'
                          : hud.crouching
                            ? 'bg-amber-400 border-white text-slate-950'
                            : 'bg-slate-950/88 border-white/80 text-white'
                    }`}
                    title={slideReady ? 'Deslizar (Slide Tático)' : 'Agachar'}
                  >
                    <HudActionIcon kind="crouch" pack={hudCustom.iconPack} className="w-4 h-4" />
                    {(slideReady || hud.sliding) && (
                      <span className="font-mono-num text-[7px] font-black leading-none tracking-tighter uppercase mt-0.5">
                        SLIDE
                      </span>
                    )}
                  </button>
                );
              })() : <div className="w-11 h-11 pointer-events-none" />}

              {hudLayout.touchRight.visible ? (() => {
                const mod = getGridModStyle('touchRight', 'bottom right', 38, 38);
                return (
                  <div
                    data-hud-interactive="true"
                    className={`${mod.isFreeform ? 'fixed z-20' : 'relative col-span-2 justify-self-end'} pointer-events-auto flex items-center justify-center`}
                    style={mod.style}
                  >
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onTouchFire(true);
                      }}
                      onPointerUp={() => onTouchFire(false)}
                      onPointerCancel={() => onTouchFire(false)}
                      style={{ backgroundColor: accent }}
                      className={`w-[62px] h-[62px] sm:w-[68px] sm:h-[68px] border-2 border-amber-300 text-white shadow-xl flex items-center justify-center active:scale-95 transition-transform ${touchBtnShapeClass}`}
                      title="Atirar"
                    >
                      <HudActionIcon kind="fire" pack={hudCustom.iconPack} className="w-8 h-8" />
                    </button>
                  </div>
                );
              })() : <div className="col-span-2" />}
            </div>
          )}
        </div>
      </div>

      {/* Tactical Drop & Elimination Loot Inspector Modal */}
      {hud.activeDrop && !hud.paused && (() => {
        const dropData = hud.activeDrop;
        const isEliteDeath = dropData.sourceType === 'elite_death';
        const modalAccent = dropData.lootAccent || (isEliteDeath ? '#ef4444' : '#f59e0b');
        return (
          <div
            data-hud-interactive="true"
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto fixed inset-0 z-30 bg-black/75 flex items-center justify-center p-3 sm:p-5"
          >
            <div
              className="w-full max-w-3xl bg-[#0a0f18] border rounded-xl overflow-hidden shadow-2xl"
              style={{ borderColor: `${modalAccent}88` }}
            >
              <div
                className="flex items-center justify-between gap-3 px-4 py-3 bg-[#111827] border-b"
                style={{ borderColor: `${modalAccent}55` }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-11 h-11 rounded-lg overflow-hidden border bg-slate-900 shrink-0 flex items-center justify-center"
                    style={{ borderColor: modalAccent }}
                  >
                    {!gearBadgeBroken ? (
                      <img
                        src={HUD_GEAR_BADGE_URL}
                        alt={isEliteDeath ? 'Loot Tático' : 'Drop Tático'}
                        referrerPolicy="no-referrer"
                        onError={() => setGearBadgeBroken(true)}
                        className="w-full h-full object-cover scale-110"
                      />
                    ) : (
                      <Package className="w-6 h-6 text-amber-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display text-base sm:text-lg font-bold tracking-wide uppercase" style={{ color: isEliteDeath ? '#f87171' : '#fcd34d' }}>
                        {isEliteDeath
                          ? `Baú Tático · ${dropData.ownerNick || 'Oponente'}`
                          : `Drop Tático #${dropData.dropId}`}
                      </h3>
                      {dropData.lootThemeLabel && (
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border text-white"
                          style={{ backgroundColor: `${modalAccent}33`, borderColor: modalAccent }}
                        >
                          {dropData.lootThemeLabel}
                        </span>
                      )}
                      {!isEliteDeath && (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                            dropData.smokeActive
                              ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                              : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                          }`}
                        >
                          {dropData.smokeActive
                            ? `Fumaça ativa · ${dropData.itemsRemaining} item(ns)`
                            : 'Fumaça apagada'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300 truncate">
                      {isEliteDeath
                        ? 'Todos os equipamentos, mochila e suprimentos do oponente abatido — pegue item por item ou clique em Lotear Tudo.'
                        : 'Drop com camuflagem tática: a fumaça só apaga após a coleta total de todos os itens.'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={onCloseDrop}
                  className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                  title="Fechar (ESC)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[62dvh] overflow-y-auto game-scroll">
                {dropData.items.map((item: DropLootItemHud) => {
                  const imgSrc = resolveLootImageUrl(item);
                  const imgBroken = Boolean(failedDropImages[item.id]);
                  const isWeapon = item.kind === 'weapon';
                  const kindLabel =
                    item.kind === 'weapon'
                      ? 'Arma'
                      : item.kind === 'ammo'
                        ? 'Munição'
                        : item.kind === 'backpack'
                          ? `Mochila Nv.${item.backpackLevel ?? 1}`
                          : item.kind === 'ice_wall'
                            ? 'Gelo'
                            : item.kind === 'armor'
                              ? 'Colete'
                              : item.kind === 'drone'
                                ? 'Drone'
                                : item.kind === 'attachment'
                                  ? item.attachCategory === 'scope'
                                    ? 'Mira Holo'
                                    : item.attachCategory === 'stock'
                                      ? `Coronha Nv.${item.attachTier ?? 1}`
                                      : item.attachCategory === 'mag'
                                        ? `Pente Nv.${item.attachTier ?? 1}`
                                        : 'Supressor QDC'
                                  : 'Suprimentos';
                  const kindBadgeClass =
                    item.kind === 'weapon'
                      ? 'bg-amber-400 text-slate-950'
                      : item.kind === 'backpack'
                        ? 'bg-purple-400 text-slate-950'
                        : item.kind === 'ammo'
                          ? 'bg-orange-400 text-slate-950'
                          : item.kind === 'ice_wall'
                            ? 'bg-cyan-300 text-slate-950'
                            : item.kind === 'attachment'
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-sky-400 text-slate-950';

                  return (
                    <div
                      key={item.id}
                      className={`rounded-lg border overflow-hidden flex flex-col transition-colors ${
                        item.taken
                          ? 'bg-slate-900/55 border-white/10 opacity-60'
                          : isWeapon
                            ? 'bg-[#121a2a] border-amber-400/55'
                            : item.kind === 'backpack'
                              ? 'bg-[#17122a] border-purple-400/55'
                              : 'bg-[#101826] border-sky-400/40'
                      }`}
                    >
                      <div className="relative aspect-[4/3] w-full bg-[#060910] overflow-hidden border-b border-white/10">
                        {imgSrc && !imgBroken ? (
                          <img
                            src={imgSrc}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedDropImages((prev) => ({ ...prev, [item.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-900 via-[#101c2d] to-slate-950 text-amber-300 px-3 text-center">
                            <LootItemSvg
                              item={item}
                              skinIndex={item.skinIndex ?? loadout.ws}
                              className="w-28 h-20 drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
                            />
                            <span className="font-display text-xs font-bold text-white leading-tight">{item.name}</span>
                          </div>
                        )}
                        <span
                          className={`absolute top-2 left-2 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${kindBadgeClass}`}
                        >
                          {kindLabel}
                        </span>
                        {item.taken && (
                          <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                            <span className="px-2.5 py-1 rounded bg-emerald-500/90 text-slate-950 text-xs font-bold uppercase flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Coletado
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="p-2.5 flex flex-col justify-between flex-1 gap-2">
                        <div>
                          <div className="font-display text-sm font-bold text-white leading-tight">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                            {item.detail}
                          </div>
                        </div>
                        <button
                          disabled={item.taken}
                          onClick={() => onCollectDropItem(dropData.dropId, item.id)}
                          className={`w-full py-1.5 rounded text-xs font-bold uppercase tracking-wide transition-colors ${
                            item.taken
                              ? 'bg-slate-800 text-slate-500 cursor-default'
                              : isWeapon
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                                : 'bg-sky-400 hover:bg-sky-300 text-slate-950 cursor-pointer'
                          }`}
                        >
                          {item.taken ? 'Coletado' : 'Coletar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="px-4 py-3 bg-[#0f1624] border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-300">
                  Restantes no baú:{' '}
                  <span className="font-mono-num font-bold text-white">
                    {dropData.itemsRemaining}
                  </span>{' '}
                  ({dropData.weaponsRemaining} armas)
                </div>
                <div className="flex items-center gap-2">
                  <button
                    disabled={dropData.weaponsRemaining === 0}
                    onClick={() => onCollectDropWeapons(dropData.dropId)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide ${
                      dropData.weaponsRemaining === 0
                        ? 'bg-slate-800 text-slate-500 cursor-default'
                        : 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                    }`}
                  >
                    Coletar Armas
                  </button>
                  <button
                    disabled={dropData.itemsRemaining === 0}
                    onClick={() => onCollectAllDrop(dropData.dropId)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide ${
                      dropData.itemsRemaining === 0
                        ? 'bg-slate-800 text-slate-500 cursor-default'
                        : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 cursor-pointer'
                    }`}
                  >
                    {isEliteDeath ? 'Lotear Tudo' : 'Coletar Tudo'}
                  </button>
                  <button
                    onClick={onCloseDrop}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Jump Pad (Catapulta) Flight Indicator */}
      {hud.jumpPadFlying && !hud.paused && (
        <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-[28]">
          <div className="px-4 py-1.5 rounded-lg bg-[#081322]/90 border border-cyan-400/70 text-cyan-200 text-xs font-extrabold uppercase tracking-widest flex items-center gap-2 shadow-lg">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>Catapulta Ativa · Voo Tático</span>
          </div>
        </div>
      )}

      {/* In-Match FF Vending Machine Kiosk Modal */}
      {hud.vendingOpen && !hud.paused && hud.vendingItems && (
        <div
          data-hud-interactive="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed inset-0 z-[36] bg-black/75 flex items-center justify-center p-3 sm:p-5"
        >
          <div className="w-full max-w-2xl bg-[#09101d] border border-sky-400/60 rounded-xl overflow-hidden shadow-2xl flex flex-col max-h-[85dvh]">
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#0e192d] border-b border-sky-400/30">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-sky-400 shrink-0" />
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-white tracking-wide uppercase truncate">
                    Máquina de Venda FF · {hud.vendingLocationName || 'Ilha'}
                  </h3>
                </div>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Ganhe Moedas FF eliminando inimigos (+150) e sobrevivendo na ilha.
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/50 text-amber-300 font-mono-num font-extrabold text-sm">
                  <Coins className="w-4 h-4" />
                  <span>{hud.matchTokens ?? 0}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick?.();
                    onCloseVending?.();
                  }}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  aria-label="Fechar Máquina de Venda"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto">
              {hud.vendingItems.map((item) => {
                const canAfford = (hud.matchTokens ?? 0) >= item.cost;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!canAfford}
                    onClick={() => {
                      onUiClick?.();
                      onBuyVendingItem?.(item.id);
                    }}
                    className={`text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                      canAfford
                        ? 'bg-[#101c31] border-white/15 hover:border-sky-400/70 hover:bg-[#14233d] cursor-pointer'
                        : 'bg-[#0b1322] border-white/5 opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-white truncate" style={{ color: item.accent }}>
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                        {item.detail}
                      </div>
                    </div>
                    <div className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 font-mono-num text-xs font-extrabold">
                      <Coins className="w-3.5 h-3.5" />
                      <span>{item.cost}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="px-4 py-2.5 bg-[#070d18] border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
              <span>Pressione {formatKeyLabel(loadout.keybinds.interact)} ou clique em Fechar para voltar ao combate</span>
              <button
                type="button"
                onClick={() => {
                  onUiClick?.();
                  onCloseVending?.();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs cursor-pointer"
              >
                Voltar ao Combate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4v4 Weapon & Gear Shop Modal */}
      {hud.clash?.active && hud.clash.shopOpen && !hud.paused && (() => {
        const equippedSkin = WEAPON_SKINS[loadout.ws] || WEAPON_SKINS[0];
        const filteredShop = CLASH_SHOP_ITEMS.filter(
          (it) => clashCategory === 'all' || it.category === clashCategory,
        );
        return (
          <div
            data-hud-interactive="true"
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto fixed inset-0 z-[35] bg-black/75 flex items-center justify-center p-3 sm:p-5"
          >
            <div className="w-full max-w-4xl bg-[#0a0f18] border border-cyan-400/50 rounded-xl overflow-hidden shadow-2xl flex flex-col max-h-[88dvh]">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#111827] border-b border-cyan-400/30">
                <div>
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="w-5 h-5 text-amber-400" />
                    <h3 className="font-display text-lg font-bold text-white tracking-wide uppercase">
                      Loja Tática {(hud.clash.modeLabel || '4v4').toUpperCase()} · Round {hud.clash.round}/{hud.clash.maxRounds}
                      {hud.clash.arenaName ? ` · ${hud.clash.arenaName}` : ''}
                    </h3>
                    <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[10px] font-bold uppercase">
                      Skin Ativa: {equippedSkin.n}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Compre armas equipadas com sua skin visual, coletes, gelos e utilidades para este round.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-amber-400/50 flex items-center gap-1.5 font-mono-num text-sm font-bold text-amber-300">
                    <Coins className="w-4 h-4" />
                    <span>${hud.clash.cash}</span>
                  </div>
                  {hud.clash.phase === 'buy' && (
                    <button
                      type="button"
                      onClick={onSkipClashBuy}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold uppercase cursor-pointer"
                    >
                      Começar Agora
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onToggleClashShop}
                    className="w-10 h-10 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-slate-200 flex items-center justify-center cursor-pointer"
                    title="Fechar Loja (B / ESC)"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="px-4 py-2.5 bg-[#0d1421] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Tudo' },
                      { id: 'weapon', label: 'Armas (Com Skin)' },
                      { id: 'armor', label: 'Coletes' },
                      { id: 'gear', label: 'Utilidades & Gelo' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setClashCategory(tab.id)}
                      className={`min-h-[36px] px-3 py-1 rounded-md border text-xs font-bold cursor-pointer ${
                        clashCategory === tab.id
                          ? 'bg-cyan-500/25 border-cyan-400 text-white'
                          : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {clashFeedback && (
                  <span className="text-xs font-semibold text-amber-300">{clashFeedback}</span>
                )}
              </div>

              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 overflow-y-auto game-scroll">
                {filteredShop.map((item) => {
                  const canAfford = hud.clash!.cash >= item.price;
                  const buyDisabled = hud.clash!.phase !== 'buy' || !canAfford;
                  const iconItem: Pick<DropLootItemHud, 'id' | 'kind' | 'itemVariant' | 'weaponIndex' | 'backpackLevel' | 'ammoCaliber'> =
                    item.category === 'weapon'
                      ? { id: item.id, kind: 'weapon', weaponIndex: item.weaponIndex }
                      : item.category === 'armor'
                        ? { id: item.id, kind: 'armor' }
                        : item.iceWalls
                          ? { id: item.id, kind: 'ice_wall' }
                          : item.drones
                            ? { id: item.id, kind: 'drone' }
                            : item.silencer
                              ? { id: item.id, kind: 'attachment', itemVariant: 'silencer' }
                              : item.frags
                                ? { id: item.id, kind: 'consumable', itemVariant: 'frag' }
                                : item.smokes
                                  ? { id: item.id, kind: 'consumable', itemVariant: 'smoke' }
                                  : { id: item.id, kind: 'consumable', itemVariant: 'medkit' };

                  return (
                    <div
                      key={item.id}
                      className={`rounded-lg border p-3 flex flex-col gap-2.5 ${
                        canAfford ? 'bg-[#101827] border-white/15' : 'bg-slate-950/70 border-white/10 opacity-75'
                      }`}
                    >
                      <div className="h-16 rounded-md bg-[#060910] border border-white/10 flex items-center justify-center px-2">
                        {item.category === 'weapon' && typeof item.weaponIndex === 'number' ? (
                          <WeaponSvg weaponIndex={item.weaponIndex} skinIndex={loadout.ws} className="w-32 h-12" />
                        ) : (
                          <LootItemSvg item={iconItem} className="w-20 h-14" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-white truncate">{item.name}</span>
                          <span className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                            ${item.price}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 mt-0.5">{item.detail}</div>
                      </div>
                      <button
                        type="button"
                        disabled={buyDisabled}
                        onClick={() => {
                          const res = onBuyClashItem(item.id);
                          if (res && res.message) {
                            setClashFeedback(res.message);
                            window.setTimeout(() => setClashFeedback((cur) => (cur === res.message ? null : cur)), 2500);
                          }
                        }}
                        className={`min-h-[40px] w-full py-1.5 rounded text-xs font-bold uppercase tracking-wide transition-colors ${
                          hud.clash!.phase !== 'buy'
                            ? 'bg-slate-800 text-slate-400 cursor-default'
                            : canAfford
                              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                              : 'bg-slate-800 text-rose-300/80 cursor-not-allowed'
                        }`}
                      >
                        {hud.clash!.phase !== 'buy'
                          ? 'Fase de Compra Encerrada'
                          : canAfford
                            ? `Comprar ($${item.price})`
                            : 'Dinheiro Insuficiente'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Pause Modal + In-Match Full HUD Customizer */}
      {hud.paused && (
        <div
          data-hud-interactive="true"
          className="pointer-events-auto fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-3 sm:p-4"
        >
          {customizerOpen ? (
            <div className="w-full max-w-4xl max-h-[92dvh] bg-[#090e16] border border-white/15 rounded-xl flex flex-col overflow-hidden shadow-2xl">
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-amber-400" />
                  Personalizar Tudo (HUD na Partida)
                </h2>
                <button
                  type="button"
                  onClick={() => setCustomizerOpen(false)}
                  className="px-3 py-1.5 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Concluir</span>
                </button>
              </div>
              <div className="p-4 overflow-y-auto game-scroll">
                <HudCustomizer
                  loadout={loadout}
                  onUpdateLoadout={onUpdateLoadout}
                  onUiClick={() => onUiClick?.()}
                  compact
                />
              </div>
            </div>
          ) : (
            <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto game-scroll bg-[#090e16] border border-white/15 rounded-xl p-5 sm:p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-bold text-white">Jogo Pausado</h2>
                <div className="flex items-center gap-2 px-2.5 py-1 rounded bg-slate-900 border border-white/10">
                  {!modeEmblemBroken && (
                    <img
                      src={modeEmblemUrl}
                      alt={isRanked ? rankInfo.fullLabel : 'Clássica'}
                      referrerPolicy="no-referrer"
                      onError={() => setModeEmblemBroken(true)}
                      className="w-5 h-5 rounded-sm object-cover"
                    />
                  )}
                  <span className="text-xs font-bold uppercase" style={{ color: isRanked ? rankInfo.color : '#38bdf8' }}>
                    {isRanked ? `Rankeada · ${rankInfo.fullLabel}` : 'Clássica'}
                  </span>
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Sensibilidade 1ª Pessoa</span>
                    <span className="font-mono-num text-sky-300">{loadout.sensFirstPerson.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={3.0}
                    step={0.1}
                    value={loadout.sensFirstPerson}
                    onChange={(e) => onUpdateLoadout({ ...loadout, sensFirstPerson: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Sensibilidade 3ª Pessoa</span>
                    <span className="font-mono-num text-amber-300">{loadout.sensThirdPerson.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={3.0}
                    step={0.1}
                    value={loadout.sensThirdPerson}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdateLoadout({ ...loadout, sensThirdPerson: val, sens: val });
                    }}
                    className="w-full accent-amber-400"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => onUpdateLoadout({ ...loadout, maxGraphics: !(loadout.maxGraphics !== false) })}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-bold cursor-pointer ${
                      loadout.maxGraphics !== false
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-slate-900 border-white/10 text-slate-300'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Gráficos MAX: {loadout.maxGraphics !== false ? 'ON' : 'OFF'}
                  </button>
                  <button
                    onClick={() => onUpdateLoadout({ ...loadout, sh: !loadout.sh })}
                    className={`px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                      loadout.sh ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200' : 'bg-slate-900 border-white/10 text-slate-300'
                    }`}
                  >
                    Sombras: {loadout.sh ? 'Ligadas' : 'Desligadas'}
                  </button>
                  <button
                    onClick={() => onUpdateLoadout({ ...loadout, sd: !loadout.sd })}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                      loadout.sd ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200' : 'bg-slate-900 border-white/10 text-slate-300'
                    }`}
                  >
                    {loadout.sd ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    Sons: {loadout.sd ? 'Ligados' : 'Desligados'}
                  </button>
                  <button
                    onClick={() => onUpdateLoadout({ ...loadout, touchHud: !loadout.touchHud })}
                    className={`px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                      loadout.touchHud ? 'bg-amber-500/20 border-amber-400 text-amber-200' : 'bg-slate-900 border-white/10 text-slate-300'
                    }`}
                  >
                    Botões Touch: {loadout.touchHud ? 'Ligados' : 'Desligados'}
                  </button>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Clima Ao Vivo (Ultra MAX)
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {WEATHER_PRESETS.map((label, idx) => {
                      const active = (loadout.wx ?? 0) === idx;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => {
                            onUiClick?.();
                            onUpdateLoadout({ ...loadout, wx: idx });
                          }}
                          className={`px-2 py-1.5 rounded border text-[11px] font-bold cursor-pointer transition-colors truncate ${
                            active
                              ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                              : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {idx === 1 ? '🌅 ' : idx === 2 ? '⛈ ' : idx === 3 ? '🌫 ' : idx === 4 ? '❄ ' : '☀ '}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextLayout = mergeHudLayout(loadout.hudLayout);
                      nextLayout.touchFireLeft = {
                        ...nextLayout.touchFireLeft,
                        visible: !nextLayout.touchFireLeft.visible,
                      };
                      onUpdateLoadout({ ...loadout, hudLayout: nextLayout });
                    }}
                    className={`px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                      hudLayout.touchFireLeft.visible
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-slate-900 border-white/10 text-slate-300'
                    }`}
                  >
                    Atirar Esquerdo: {hudLayout.touchFireLeft.visible ? 'Ativo' : 'Oculto'}
                  </button>
                </div>

                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      Personalização do HUD
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick?.();
                        setCustomizerOpen(true);
                      }}
                      className="px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Personalizar Tudo (HUD)</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(Object.keys(HUD_PRESET_LAYOUTS) as HudPresetId[]).map((pid) => {
                      const preset = HUD_PRESET_LAYOUTS[pid];
                      const isClaw = pid === 'claw4';
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => {
                            onUiClick?.();
                            onApplyHudPreset(pid);
                          }}
                          className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                            isClaw
                              ? 'bg-amber-400/14 hover:bg-amber-400/24 border-amber-400/55 text-amber-100'
                              : 'bg-slate-900 hover:bg-slate-800 border-white/14 hover:border-amber-400/50 text-slate-100'
                          }`}
                          title={preset.subtitle}
                        >
                          <div className="text-[11px] font-display font-extrabold tracking-wide truncate">
                            {preset.label.replace(' (Padrão)', '')}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">{preset.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={onTogglePause}
                  className="flex-1 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" /> Continuar
                </button>
                <button
                  onClick={onQuitToLobby}
                  className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm cursor-pointer"
                >
                  Sair para o Lobby
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Flashbang White-Out Screen Blind Overlay */}
      {(hud.flashBlindAlpha ?? 0) > 0.01 && (
        <div
          className="fixed inset-0 z-[48] pointer-events-none bg-white transition-opacity duration-75"
          style={{ opacity: Math.min(0.98, hud.flashBlindAlpha ?? 0) }}
        />
      )}

      {/* Tactical Slide / Vault / Custom Room / Auto-FPS Compact Badges */}
      {!isSpectating && (hud.sliding || hud.vaulting || hud.customRoomCode) && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[26] pointer-events-none flex items-center gap-2">
          {hud.sliding && (
            <span className="px-2.5 py-0.5 rounded bg-cyan-500/25 border border-cyan-300/60 text-[11px] font-black uppercase tracking-wider text-cyan-100">
              DESLIZANDO (SLIDE)
            </span>
          )}
          {hud.vaulting && (
            <span className="px-2.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-300/60 text-[11px] font-black uppercase tracking-wider text-emerald-100">
              ESCALANDO (VAULT)
            </span>
          )}
          {hud.customRoomCode && (
            <span className="px-2.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-mono-num font-black text-amber-200">
              SALA #{hud.customRoomCode}
            </span>
          )}
        </div>
      )}

      {/* Mobile / Quick Tactical Slide Trigger when sprinting */}
      {!isSpectating && !hud.paused && hud.sprinting && !hud.inVehicle && !hud.downed?.isDowned && onTriggerSlide && (
        <button
          type="button"
          data-hud-interactive="true"
          onClick={onTriggerSlide}
          className="fixed right-4 bottom-40 z-[28] pointer-events-auto px-3 py-1.5 rounded-lg bg-cyan-500/25 hover:bg-cyan-500/40 border border-cyan-300/60 text-[11px] font-black text-cyan-100 shadow-lg cursor-pointer"
        >
          SLIDE [C]
        </button>
      )}

      {/* Downed (Knocked) Bleed-Out & Ally Revive Overlay */}
      {hud.downed?.isDowned && !isSpectating && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-[35] pointer-events-none w-72 max-w-[90vw] rounded-xl border border-rose-400/60 bg-slate-950/90 p-3 shadow-2xl">
          <div className="flex items-center justify-between text-xs font-black text-rose-300 mb-1.5">
            <span>
              {hud.downed.beingRevivedBy
                ? `💚 ${hud.downed.beingRevivedBy} reanimando você...`
                : '🩸 DERRUBADO — Rasteje para cobertura!'}
            </span>
            <span className="font-mono-num">{hud.downed.bleedoutPct}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-100 ${
                hud.downed.beingRevivedBy ? 'bg-emerald-400' : 'bg-rose-500'
              }`}
              style={{
                width: `${Math.round(
                  hud.downed.beingRevivedBy ? hud.downed.reviveProgressPct : hud.downed.bleedoutPct,
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* 2027 Dynamic World Event & Tactical Contract Tracker (Clean, zero-blur solid dark surface) */}
      {!hud.paused && !isSpectating && !hud.prematch?.active && (hud.worldEvent?.active || hud.tacticalContract?.active) && (
        <div className="fixed top-[86px] left-3 z-[26] pointer-events-none flex flex-col gap-2 max-w-[260px]">
          {hud.worldEvent?.active && (
            <div className="rounded-xl border border-sky-400/35 bg-[#071120]/92 px-3 py-2 shadow-lg">
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold tracking-wide text-sky-300">
                <span className="truncate">{hud.worldEvent.title}</span>
                <span className="font-mono tabular-nums text-white/90 shrink-0">{hud.worldEvent.timeLeftSec}s</span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-300 leading-tight">{hud.worldEvent.subtitle}</div>
              {hud.worldEvent.kind !== 'storm_surge' && (
                <div className="mt-1.5 flex items-center gap-2 text-[10px] font-mono tabular-nums text-slate-400">
                  <span>{hud.worldEvent.distM}m</span>
                  <span aria-hidden="true">·</span>
                  <span>{hud.worldEvent.bearingDeg}°</span>
                  {typeof hud.worldEvent.hpPct === 'number' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-300 font-bold">HP {hud.worldEvent.hpPct}%</span>
                    </>
                  )}
                </div>
              )}
              {typeof hud.worldEvent.hpPct === 'number' && (
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-transform duration-150"
                    style={{ width: `${Math.max(0, Math.min(100, hud.worldEvent.hpPct))}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {hud.tacticalContract?.active && (
            <div className="rounded-xl border border-rose-500/45 bg-[#180a10]/92 px-3 py-2 shadow-lg">
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold tracking-wide text-rose-300">
                <span className="truncate">{hud.tacticalContract.title}</span>
                <span className="font-mono tabular-nums text-white shrink-0">{hud.tacticalContract.timeLeftSec}s</span>
              </div>
              <div className="mt-0.5 text-xs font-bold text-white truncate">{hud.tacticalContract.targetName}</div>
              <div className="mt-1 flex items-center gap-2 text-[10px] font-mono tabular-nums text-slate-300">
                <span>Alvo a {hud.tacticalContract.distM}m</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300 font-bold">+{hud.tacticalContract.rewardTokens} Moedas</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2027 Tactical Reload (+1) & Drive-By Lean-Out Subtle Action Feedback */}
      {!hud.paused && !isSpectating && (hud.tacticalReloadActive || hud.vehicleLeanOut) && (
        <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-[26] pointer-events-none flex items-center gap-3 rounded-lg border border-white/15 bg-[#08101c]/90 px-3 py-1 text-[11px] font-semibold text-slate-100">
          {hud.tacticalReloadActive && (
            <span className="text-emerald-300 whitespace-nowrap">Recarga Tática Rápida · +1 na Câmara</span>
          )}
          {hud.vehicleLeanOut && (
            <span className="text-amber-300 whitespace-nowrap">Combate pela Janela Ativo</span>
          )}
        </div>
      )}

      {/* Instant Killcam Recap Card (Shown on Elimination / Spectator Mode) */}
      {isSpectating && hud.killcam && (
        <div
          data-hud-interactive="true"
          className="fixed top-16 right-4 z-[36] pointer-events-auto w-72 max-w-[88vw] rounded-xl border border-rose-500/50 bg-slate-950/95 p-3.5 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">
              {hud.killcamReplayActive ? 'KILLCAM 3D ATIVA' : 'RECAP DA ELIMINAÇÃO'}
            </span>
            {onReplayKillcam && (
              <button
                type="button"
                onClick={() => onReplayKillcam()}
                className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold transition-colors whitespace-nowrap"
              >
                Rever Killcam
              </button>
            )}
          </div>
          <div className="text-sm font-black text-white flex items-center justify-between gap-2">
            <span className="truncate">{hud.killcam.killerNick}</span>
            {hud.killcam.isHeadshot && (
              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black">
                CAPA HS
              </span>
            )}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5 text-[11px] font-mono-num">
            <div className="rounded bg-slate-900 px-2 py-1 border border-white/10">
              <div className="text-[9px] text-slate-400">ARMA</div>
              <div className="font-bold text-amber-300 truncate">{hud.killcam.weaponName}</div>
            </div>
            <div className="rounded bg-slate-900 px-2 py-1 border border-white/10">
              <div className="text-[9px] text-slate-400">DISTÂNCIA</div>
              <div className="font-bold text-sky-300">{hud.killcam.distanceM}m</div>
            </div>
            <div className="rounded bg-slate-900 px-2 py-1 border border-white/10">
              <div className="text-[9px] text-slate-400">HP INIMIGO</div>
              <div className="font-bold text-emerald-300">{hud.killcam.killerHpRemaining}</div>
            </div>
          </div>
        </div>
      )}

      {/* Ilha de Treinamento Livre: DPS Telemetry & Instant Weapon Switcher */}
      {hud.training?.active && !hud.paused && (
        <div
          data-hud-interactive="true"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[28] pointer-events-auto max-w-[95vw] rounded-xl border border-emerald-400/45 bg-slate-950/94 px-3.5 py-2 shadow-xl space-y-1.5"
        >
          <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-mono-num">
            <span className="font-black text-emerald-300 uppercase tracking-wider">🎯 ILHA DE TREINO</span>
            <span className="text-white">
              DPS <strong className="text-amber-300">{hud.training.dps}</strong>
            </span>
            <span className="text-white">
              PRECISÃO <strong className="text-sky-300">{hud.training.accuracyPct}%</strong>
            </span>
            <span className="text-white">
              CAPAS <strong className="text-rose-300">{hud.training.headshots}</strong>
            </span>
            <span className="text-white">
              ALVOS <strong className="text-emerald-300">{hud.training.targetsKnocked}</strong>
            </span>
            {hud.training.lastHitDistanceM > 0 && (
              <span className="text-slate-300">ULT: {hud.training.lastHitDistanceM}m</span>
            )}
          </div>
          {onSwitchTrainingWeapon && (
            <div className="flex flex-wrap items-center justify-center gap-1">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((wIdx) => {
                const w = WEAPONS[wIdx];
                if (!w) return null;
                const active = hud.weaponIndex === wIdx;
                return (
                  <button
                    key={wIdx}
                    type="button"
                    onClick={() => onSwitchTrainingWeapon(wIdx)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition ${
                      active
                        ? 'bg-emerald-400 border-emerald-200 text-slate-950'
                        : 'bg-slate-900 border-white/15 text-slate-300 hover:border-emerald-400/60'
                    }`}
                  >
                    {w.n}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* IN-MATCH TACTICAL INVENTORY / BACKPACK MODAL */}
      {inventoryOpen && !isSpectating && !hud.paused && !hud.activeDrop && (
        <MatchInventoryModal
          hud={hud}
          loadout={loadout}
          onClose={() => setInventoryVisible(false)}
          onSwitchWeapon={(w) => onSwitchWeapon(w)}
          onDropWeapon={(slotIdx) => onDropWeapon?.(slotIdx)}
          onEquipScope={(sv) => onEquipScope?.(sv)}
          onToggleSilencer={onToggleSilencer}
          onDropAttachment={(kind) => onDropAttachment?.(kind)}
          onDropSupply={(kind, cal, amt) => onDropSupply?.(kind, cal, amt)}
          onPickupNearbyLoot={(uid) => onPickupNearbyLoot?.(uid)}
          onUseMedkit={onUseMedkit}
          onDeployIceWall={onDeployIceWall}
          onThrowGrenade={onThrowGrenade}
          onThrowSmokeGrenade={onThrowSmokeGrenade}
          onToggleDrone={onToggleDrone}
        />
      )}
    </div>
  );
});
MatchHud.displayName = 'MatchHud';
