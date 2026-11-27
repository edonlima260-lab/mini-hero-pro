import React, { useEffect, useRef, useState } from 'react';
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
  Maximize2,
  Megaphone,
  Mic,
  MicOff,
  Minimize2,
  Package,
  Pause,
  Play,
  Radar,
  Radio,
  Shield,
  ShoppingBag,
  Skull,
  Sliders,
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
import {
  BACKPACK_CONFIGS,
  CLASH_SHOP_ITEMS,
  HUD_PRESET_LAYOUTS,
  HUD_THEMES,
  WEAPONS,
  WEAPON_SKINS,
  formatKeyLabel,
  getMapMeta,
  isClashMapId,
  mergeHudCustom,
  mergeHudLayout,
  resolveRankTier,
} from '../game/constants';
import { isFullscreenActive, toggleFullscreen } from '../game/fullscreen';
import {
  CLASSIC_MODE_EMBLEM_URL,
  HUD_BANNER_PLATE_URL,
  HUD_GEAR_BADGE_URL,
  HUD_KILL_BADGE_URL,
  HUD_MEDKIT_BADGE_URL,
  HUD_SHIELD_EMBLEM_URL,
  getRankEmblemImage,
} from '../game/rankAssets';
import {
  DamageNumberItem,
  DropLootItemHud,
  GameNotificationItem,
  HudModuleId,
  HudPresetId,
  HudSnapshot,
  KillFeedItem,
  LoadoutConfig,
} from '../game/types';
import { BannerPlate } from './BannerPlate';
import { HudCustomizer } from './HudCustomizer';
import { HudActionIcon } from './HudIcons';
import { LootItemSvg } from './LootIcons';
import { WeaponSvg } from './WeaponIcons';
import dropAk47Url from '../assets/images/drop_item_ak47_1794675884354.jpg';
import dropM1887Url from '../assets/images/drop_item_m1887_1794675885102.jpg';
import dropAwmUrl from '../assets/images/drop_item_awm_1794675885860.jpg';
import dropArmorUrl from '../assets/images/drop_item_armor_1794675886666.jpg';
import dropDroneUrl from '../assets/images/drop_item_drone_1794675886463.jpg';
import attachHoloUrl from '../assets/images/attach_holo_red_1794925563411.jpg';
import attachStockUrl from '../assets/images/attach_stock_t3_1794925566178.jpg';
import attachMagUrl from '../assets/images/attach_mag_drum_1794925566098.jpg';

const DROP_ITEM_IMAGE_MAP: Record<string, string> = {
  w_ak47: dropAk47Url,
  w_m1887: dropM1887Url,
  w_awm: dropAwmUrl,
  g_armor: dropArmorUrl,
  g_drone: dropDroneUrl,
};

function resolveLootImageUrl(item: DropLootItemHud): string | undefined {
  if (DROP_ITEM_IMAGE_MAP[item.id]) return DROP_ITEM_IMAGE_MAP[item.id];
  if (item.kind === 'attachment') {
    const cat =
      item.attachCategory ||
      (item.id.includes('scope')
        ? 'scope'
        : item.id.includes('stock')
          ? 'stock'
          : item.id.includes('mag')
            ? 'mag'
            : undefined);
    if (cat === 'scope') return attachHoloUrl;
    if (cat === 'stock') return attachStockUrl;
    if (cat === 'mag') return attachMagUrl;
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
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onUiClick?: () => void;
  onBindMinimap: (canvas: HTMLCanvasElement | null) => void;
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
}

export const MatchHud: React.FC<MatchHudProps> = React.memo(({
  hud,
  loadout,
  rankedPoints,
  killFeed,
  damageNumbers,
  notifications,
  isFullscreen: isFullscreenProp,
  onToggleFullscreen,
  onUiClick,
  onBindMinimap,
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
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [clashFeedback, setClashFeedback] = useState<string | null>(null);
  const [clashCategory, setClashCategory] = useState<'all' | 'weapon' | 'armor' | 'gear'>('all');
  const [localFullscreen, setLocalFullscreen] = useState(() => isFullscreenActive());
  const [failedDropImages, setFailedDropImages] = useState<Record<string, boolean>>({});
  const [crestBroken, setCrestBroken] = useState(false);
  const [bannerBroken, setBannerBroken] = useState(false);
  const [killBadgeBroken, setKillBadgeBroken] = useState(false);
  const [medkitBadgeBroken, setMedkitBadgeBroken] = useState(false);
  const [gearBadgeBroken, setGearBadgeBroken] = useState(false);
  const [modeEmblemBroken, setModeEmblemBroken] = useState(false);

  const joyState = useRef<{ id: number | null; ox: number; oy: number; dx: number; dy: number }>({
    id: null,
    ox: 0,
    oy: 0,
    dx: 0,
    dy: 0,
  });
  const [joyVisual, setJoyVisual] = useState<{ active: boolean; ox: number; oy: number; dx: number; dy: number }>({
    active: false,
    ox: 0,
    oy: 0,
    dx: 0,
    dy: 0,
  });
  const lookTouch = useRef<{ id: number | null; x: number; y: number }>({ id: null, x: 0, y: 0 });

  useEffect(() => {
    onBindMinimap(minimapRef.current);
    return () => onBindMinimap(null);
  }, [onBindMinimap]);

  useEffect(() => {
    onToggleExpandMap(mapExpanded);
  }, [mapExpanded, onToggleExpandMap]);

  useEffect(() => {
    if (!hud.paused && customizerOpen) {
      setCustomizerOpen(false);
    }
  }, [hud.paused, customizerOpen]);

  useEffect(() => {
    const syncFs = () => setLocalFullscreen(isFullscreenActive());
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    window.addEventListener('resize', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
      window.removeEventListener('resize', syncFs);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === loadout.keybinds.map) {
        setMapExpanded((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loadout.keybinds.map]);

  const fullscreenOn = isFullscreenProp ?? localFullscreen;
  const handleFullscreenClick = () => {
    onUiClick?.();
    if (onToggleFullscreen) {
      onToggleFullscreen();
    } else {
      const isTouch = window.matchMedia?.('(pointer:coarse)').matches ?? false;
      void toggleFullscreen(isTouch).then(setLocalFullscreen);
    }
  };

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
    background: hudCustom.panelStyle === 'minimal' ? 'rgba(8, 13, 20, 0.56)' : themeCfg.plateBg,
    border: `1px solid ${accented ? `${accent}aa` : `${accent}52`}`,
    boxShadow: accented
      ? `0 10px 26px rgba(0,0,0,0.58), inset 0 1px 0 ${accent}33`
      : '0 8px 22px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.06)',
  });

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

  const getFixedJoystickOrigin = (): { ox: number; oy: number } => {
    const m = hudLayout.joystick;
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    const ox = Math.max(64, Math.min(vw * 0.45, (vw * m.xPct) / 100));
    const oy = Math.max(96, Math.min(vh - 64, (vh * m.yPct) / 100));
    return { ox, oy };
  };

  const isSpectating = Boolean(hud.spectator?.active);
  const spec = hud.spectator;
  const isRanked = hud.matchMode === 'ranked';
  const rankInfo = resolveRankTier(rankedPoints);
  const modeEmblemUrl = isRanked ? getRankEmblemImage(rankInfo.badgeTier) : CLASSIC_MODE_EMBLEM_URL;

  const alivePct = Math.round((hud.alive / Math.max(1, hud.total)) * 100);
  const hpColor = hud.hp < 30 ? '#ef4444' : hud.hp < 60 ? '#fbbf24' : '#10b981';
  const progVal = hud.reloading > 0 ? hud.reloading : hud.healing > 0 ? hud.healing : 0;
  const visibleNotifications = notifications.slice(-3);

  const renderCustomCrosshair = () => {
    const gap = Math.max(4, Math.round((7 + hud.crosshairSpread) * hudCustom.crosshairSize));
    const barLen = Math.max(7, Math.round(10 * hudCustom.crosshairSize));
    const baseCol =
      hud.hitMarker === 'head'
        ? '#fbbf24'
        : hud.hitMarker === 'body'
          ? '#ef4444'
          : hudCustom.crosshairColor;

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

        {hud.hitMarker !== 'none' && (
          <>
            <div
              className="absolute w-4 h-0.5 rotate-45"
              style={{ backgroundColor: hud.hitMarker === 'head' ? '#fbbf24' : '#ffffff' }}
            />
            <div
              className="absolute w-4 h-0.5 -rotate-45"
              style={{ backgroundColor: hud.hitMarker === 'head' ? '#fbbf24' : '#ffffff' }}
            />
          </>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Damage Vignette */}
      {hud.damageFlash > 0.01 && (
        <div
          className="fixed inset-0 bg-red-600 pointer-events-none transition-opacity duration-75"
          style={{ opacity: hud.damageFlash * 0.42 }}
        />
      )}

      {/* Directional Damage Indicator */}
      {hud.damageDirectionRad !== null && (
        <div
          className="fixed left-1/2 top-1/2 w-60 h-60 -ml-[120px] -mt-[120px] pointer-events-none"
          style={{ transform: `rotate(${hud.damageDirectionRad}rad)` }}
        >
          <div className="mx-auto w-0 h-0 border-l-[14px] border-r-[14px] border-b-[26px] border-l-transparent border-r-transparent border-b-red-500 drop-shadow-[0_0_8px_rgba(239,68,68,0.9)]" />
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

          {/* Precision Stadia Crosshair */}
          <div
            className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2"
            style={{ backgroundColor: hud.thermalActive ? 'rgba(253, 224, 71, 0.58)' : 'rgba(0, 0, 0, 0.75)' }}
          />
          <div
            className="absolute top-1/2 left-0 right-0 h-px -translate-y-1/2"
            style={{ backgroundColor: hud.thermalActive ? 'rgba(253, 224, 71, 0.58)' : 'rgba(0, 0, 0, 0.75)' }}
          />
          <div
            className="absolute left-1/2 top-1/2 w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full shadow-[0_0_10px_currentColor]"
            style={{
              backgroundColor:
                hud.scopeVariant === 5 ? '#ff1744' : hud.scopeVariant === 4 ? '#fb923c' : '#ef4444',
              color:
                hud.scopeVariant === 5 ? '#ff1744' : hud.scopeVariant === 4 ? '#fb923c' : '#ef4444',
            }}
          />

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

          <span
            className={`absolute right-[14vw] bottom-[14vh] font-display text-xl font-bold drop-shadow ${
              hud.thermalActive ? 'text-orange-400' : 'text-amber-300'
            }`}
          >
            {hud.scopeZoomLabel}
          </span>
        </div>
      )}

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

      {/* Dynamic Custom Center Crosshair + Hitmarker */}
      {!isSpectating && !hud.scoped && !(hud.ads && hud.scopeVariant >= 1 && hud.scopeVariant <= 3) && !hud.paused && !hud.droneActive && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          {renderCustomCrosshair()}
        </div>
      )}

      {/* Floating Damage Numbers */}
      {damageNumbers.map((d) => (
        <div
          key={d.id}
          className="fixed font-display font-bold text-lg pointer-events-none animate-dmg-float drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]"
          style={{
            left: d.x,
            top: d.y,
            color: d.isIncoming ? '#fca5a5' : d.isHeadshot ? '#fbbf24' : '#ffffff',
          }}
        >
          {d.isIncoming ? `-${d.amount}` : `${d.amount}${d.isHeadshot ? ' ✦' : ''}`}
        </div>
      ))}

      {/* MODULE 1: Tactical Actions + Fullscreen Toggle + FPS & Live Ping */}
      {hudLayout.actions.visible && (
        <div
          className="fixed flex items-center gap-1 hud-contain"
          style={{
            ...getModStyle('actions', 84, 24),
            transform: `translate(0, -50%) scale(${hudLayout.actions.scale * hudCustom.globalScale})`,
            left: `max(8px, calc(${hudLayout.actions.xPct}% - 56px))`,
          }}
        >
          <div className={`flex items-center gap-1 px-1.5 py-1 ${panelShapeClass}`} style={plateStyle(true)}>
            <div className="hidden xl:block w-5 h-5 rounded-sm overflow-hidden border shrink-0" style={{ borderColor: `${accent}88` }}>
              {!crestBroken ? (
                <img
                  src={HUD_SHIELD_EMBLEM_URL}
                  alt="Emblema HUD"
                  referrerPolicy="no-referrer"
                  onError={() => setCrestBroken(true)}
                  className="w-full h-full object-cover scale-110"
                />
              ) : (
                <div className="w-full h-full bg-slate-900 flex items-center justify-center">
                  <Shield className="w-3.5 h-3.5 text-amber-400" />
                </div>
              )}
            </div>
            <button
              data-hud-interactive="true"
              onClick={onTogglePause}
              className="pointer-events-auto w-6 h-6 sm:w-7 sm:h-7 rounded bg-slate-900/90 border border-white/15 text-white flex items-center justify-center hover:border-amber-400/70 transition-colors cursor-pointer"
              title="Pausar e Personalizar HUD (Esc)"
            >
              <Pause className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
            <button
              data-hud-interactive="true"
              onClick={onCycleCamera}
              className="pointer-events-auto w-6 h-6 sm:w-7 sm:h-7 rounded bg-slate-900/90 border border-white/15 text-white flex items-center justify-center hover:border-amber-400/70 transition-colors cursor-pointer"
              title={`Trocar câmera (${formatKeyLabel(loadout.keybinds.camera)})`}
            >
              <Camera className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
            <button
              data-hud-interactive="true"
              onClick={onPingEnemy}
              className="pointer-events-auto h-6 sm:h-7 px-1.5 rounded bg-slate-900/90 border border-white/15 flex items-center gap-1 hover:border-amber-400/70 transition-colors cursor-pointer text-[10px] font-bold"
              style={{ color: accent }}
              title={`Marcar inimigo / perigo (${formatKeyLabel(loadout.keybinds.ping)})`}
            >
              <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span className="font-mono-num hidden 2xl:inline">[{formatKeyLabel(loadout.keybinds.ping)}]</span>
            </button>
            <button
              data-hud-interactive="true"
              onClick={handleFullscreenClick}
              className="pointer-events-auto w-6 h-6 sm:w-7 sm:h-7 rounded bg-slate-900/90 border border-white/15 text-sky-300 flex items-center justify-center hover:border-sky-400/70 transition-colors cursor-pointer"
              title={fullscreenOn ? 'Sair da Tela Cheia' : 'Ativar Tela Cheia'}
            >
              {fullscreenOn ? <Minimize2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Maximize2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
            </button>
            {(loadout.fp || typeof hud.pingMs === 'number') && (
              <div
                title={`Meta: ${loadout.targetFps ?? 120} FPS · Res ${hud.renderResLabel}${typeof hud.pingMs === 'number' ? ` · Ping ${hud.pingMs}ms` : ''}`}
                className="px-1.5 py-0.5 rounded bg-slate-950/92 border border-white/10 text-[10px] font-mono-num font-bold whitespace-nowrap flex items-center gap-1"
              >
                {loadout.fp && (
                  <span
                    className={
                      hud.fps >= ((loadout.targetFps ?? 120) >= 120 ? 90 : 55)
                        ? 'text-emerald-300'
                        : hud.fps >= ((loadout.targetFps ?? 120) >= 120 ? 55 : 40)
                          ? 'text-amber-300'
                          : 'text-rose-300'
                    }
                  >
                    {hud.fps}
                    <span className="hidden sm:inline ml-0.5">FPS</span>
                  </span>
                )}
                {typeof hud.pingMs === 'number' && (
                  <span
                    className={`${loadout.fp ? 'border-l border-white/15 pl-1' : ''} ${
                      hud.pingMs <= 75
                        ? 'text-emerald-300'
                        : hud.pingMs <= 140
                          ? 'text-amber-300'
                          : 'text-rose-300'
                    }`}
                  >
                    {hud.pingMs}ms
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODULE 2: Proximity Voice Chat Controls */}
      {hudLayout.voice.visible && (
        <div
          className={`fixed pointer-events-auto flex flex-col gap-1.5 p-2 w-[232px] hud-contain ${panelShapeClass}`}
          style={{ ...getModStyle('voice', 120, 38), ...plateStyle(false) }}
        >
          <div className="flex items-center gap-1.5">
            <button
              data-hud-interactive="true"
              onClick={onToggleMic}
              onPointerDown={() => {
                if (hud.voice.micMode === 'ptt') onPushToTalk(true);
              }}
              onPointerUp={() => {
                if (hud.voice.micMode === 'ptt') onPushToTalk(false);
              }}
              className={`h-7 px-2 rounded border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                hud.voice.micEnabled
                  ? hud.voice.speaking
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
              }`}
              title={`Microfone (${formatKeyLabel(loadout.keybinds.voicePtt)} no modo PTT)`}
            >
              {hud.voice.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span>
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
              className="h-7 px-2 rounded bg-slate-900 border border-white/10 hover:border-white/25 text-[10px] font-semibold text-slate-300 cursor-pointer"
              title="Alternar modo: PTT / Aberto / Desligado"
            >
              Modo
            </button>

            <button
              data-hud-interactive="true"
              onClick={onToggleVoiceChannel}
              className={`h-7 px-2 rounded border text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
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
      )}

      {/* MODULE 3: Kill Feed with Verified Badge & Elite Pass Emblem */}
      {hudLayout.killFeed.visible && killFeed.length > 0 && (
        <div className="fixed flex flex-col gap-1 w-[296px]" style={getModStyle('killFeed', 148, 28)}>
          {killFeed.map((item) => (
            <div
              key={item.id}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold ${panelShapeClass} ${
                item.isMe ? 'text-white' : 'text-slate-200'
              }`}
              style={plateStyle(item.isMe)}
            >
              <div className="w-4 h-4 rounded-sm overflow-hidden shrink-0 border border-white/15">
                {!killBadgeBroken ? (
                  <img
                    src={HUD_KILL_BADGE_URL}
                    alt="Abate"
                    referrerPolicy="no-referrer"
                    onError={() => setKillBadgeBroken(true)}
                    className="w-full h-full object-cover scale-[1.18]"
                  />
                ) : (
                  <Skull className="w-3.5 h-3.5 text-red-400" />
                )}
              </div>
              <span className="inline-flex items-center gap-1 min-w-0 max-w-[106px]">
                {item.killerVerified && (
                  <span
                    className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-sky-500 text-white shrink-0 shadow-[0_0_6px_rgba(14,165,233,0.75)]"
                    title="Jogador Verificado"
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
                {item.killerElitePass && <ElitePassEmblemSvg className="w-4 h-4 shrink-0" />}
                <span className={`truncate ${item.killerElitePass ? 'elite-pass-name font-bold' : ''}`}>
                  {item.killer}
                </span>
              </span>
              {item.weaponIndex !== null ? (
                <WeaponSvg weaponIndex={item.weaponIndex} className="w-8 h-3.5 text-slate-300 shrink-0" />
              ) : (
                <Skull className="w-3 h-3 text-red-400 shrink-0" />
              )}
              <span className="inline-flex items-center gap-1 min-w-0 max-w-[92px]">
                {item.victimVerified && (
                  <span
                    className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-sky-500 text-white shrink-0"
                    title="Jogador Verificado"
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
                <span className={`truncate ${item.victimElitePass ? 'elite-pass-name font-bold' : ''}`}>
                  {item.victim}
                </span>
              </span>
              {item.isHeadshot && <Crosshair className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
            </div>
          ))}
        </div>
      )}

      {/* MODULE 4: Top Center Tactical Combat Plate V2 (New Banner Image + Kill Badge + Telemetry) */}
      {hudLayout.topBar.visible && (
        <div className="fixed flex flex-col items-center gap-1" style={getModStyle('topBar', 162, 32)}>
          <div
            className={`relative overflow-hidden flex items-center gap-2 sm:gap-2.5 px-3 py-1.5 ${panelShapeClass}`}
            style={plateStyle(true)}
          >
            {!bannerBroken && (
              <img
                src={HUD_BANNER_PLATE_URL}
                alt="Painel Tático"
                referrerPolicy="no-referrer"
                onError={() => setBannerBroken(true)}
                className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
              />
            )}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: 'linear-gradient(90deg, rgba(6,10,18,0.82), rgba(6,10,18,0.45), rgba(6,10,18,0.82))',
              }}
            />

            <div className="relative z-10 flex items-center gap-2 pr-2 border-r border-white/15">
              {!modeEmblemBroken ? (
                <img
                  src={modeEmblemUrl}
                  alt={isRanked ? rankInfo.fullLabel : 'Modo Clássico'}
                  referrerPolicy="no-referrer"
                  onError={() => setModeEmblemBroken(true)}
                  className="w-7 h-7 rounded-sm object-cover border shrink-0"
                  style={{ borderColor: accent }}
                />
              ) : (
                <Shield className="w-5 h-5 text-amber-400 shrink-0" />
              )}
              <div className="leading-tight hidden sm:block">
                <div className="text-[9px] font-bold uppercase tracking-wider" style={{ color: accent }}>
                  {isRanked ? 'Rankeada' : 'Clássica'}
                </div>
                <div className="text-[11px] font-display font-bold uppercase" style={{ color: isRanked ? rankInfo.color : '#38bdf8' }}>
                  {isRanked ? rankInfo.fullLabel : 'TÁTICA'}
                </div>
              </div>
            </div>

            <div className="relative z-10 flex flex-col gap-1 w-24 sm:w-36">
              <div className="flex items-center justify-between text-[11px] font-mono-num font-bold text-white">
                <span>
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

            <div className="relative z-10 h-5 w-px bg-white/15" />

            <div className="relative z-10 flex items-center gap-1.5 font-mono-num text-xs sm:text-sm font-bold text-amber-300" title="Abates">
              <div className="w-5 h-5 rounded-sm overflow-hidden border border-amber-400/40 shrink-0">
                {!killBadgeBroken ? (
                  <img
                    src={HUD_KILL_BADGE_URL}
                    alt="Abates"
                    referrerPolicy="no-referrer"
                    onError={() => setKillBadgeBroken(true)}
                    className="w-full h-full object-cover scale-[1.18]"
                  />
                ) : (
                  <Skull className="w-4 h-4 text-amber-400" />
                )}
              </div>
              <span>{hud.kills}</span>
            </div>

            <div className="relative z-10 h-5 w-px bg-white/15" />

            <div className="relative z-10 flex items-center gap-1 font-mono-num text-xs font-bold text-sky-300" title="Espectadores">
              <Eye className="w-3.5 h-3.5 text-sky-400" />
              <span>{hud.spectatorsCount}</span>
            </div>

            <div className="relative z-10 flex items-center gap-1 font-mono-num text-xs font-bold text-rose-300" title="Likes na partida">
              <ThumbsUp className="w-3.5 h-3.5 text-rose-400" />
              <span>{hud.matchLikes}</span>
            </div>
          </div>

          <div
            className={`flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-[54vw] lg:max-w-none text-[10px] sm:text-[11px] font-mono-num font-semibold px-2.5 sm:px-3 py-0.5 text-slate-200 ${panelShapeClass}`}
            style={plateStyle(false)}
          >
            <span className="text-emerald-300 font-bold flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {hud.currentLocationName}
            </span>
            <span className="text-white/20">|</span>
            <span className="font-bold" style={{ color: themeCfg.secondary }}>
              {hud.compassDir} {hud.bearingDeg}°
            </span>
            <span className="text-white/20 hidden sm:inline">|</span>
            <span className="hidden sm:inline">{hud.hourText}</span>
            <span className="text-white/20 hidden md:inline">|</span>
            <span className="hidden md:inline text-slate-200">
              {hud.weatherLabel}
              {hud.visibilityPct < 95 ? ` · ${hud.visibilityPct}%` : ''}
            </span>
            <span className="text-white/20">|</span>
            <span className={hud.outsideZone ? 'text-red-400 font-bold' : 'text-emerald-300'}>
              {hud.outsideZone
                ? 'FORA DA ZONA!'
                : `Zona ${String(Math.floor(hud.zoneSecondsLeft / 60)).padStart(2, '0')}:${String(hud.zoneSecondsLeft % 60).padStart(2, '0')} · ${hud.zoneDistance}m`}
            </span>
            {hud.dangerZone?.enabled && (
              <>
                <span className="text-white/20">|</span>
                <span
                  className={
                    hud.dangerZone.active || hud.dangerZone.warning
                      ? 'text-red-400 font-bold'
                      : 'text-amber-300 font-semibold'
                  }
                >
                  {hud.dangerZone.active || hud.dangerZone.warning
                    ? `DANGER ${hud.dangerZone.secondsLeft}s`
                    : `Danger ${String(Math.floor(hud.dangerZone.secondsToNext / 60)).padStart(2, '0')}:${String(hud.dangerZone.secondsToNext % 60).padStart(2, '0')}`}
                </span>
              </>
            )}
            {hud.roomId && (
              <>
                <span className="text-white/20 hidden sm:inline">|</span>
                <span className="text-sky-300 font-bold whitespace-nowrap hidden sm:inline">
                  {hud.roomId} · {hud.realPlayersCount ?? 1} real
                </span>
              </>
            )}
          </div>

          {!isSpectating && hud.airState === 0 && hud.nearestThreatDistM !== null && hud.nearestThreatDistM <= 48 && (
            <div
              className={`px-3 py-0.5 rounded border text-[11px] font-mono-num font-bold tracking-wide uppercase ${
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
              className={`pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 border ${panelShapeClass}`}
              style={plateStyle(true)}
            >
              <div className="flex items-center gap-1.5 font-display text-xs sm:text-sm font-black">
                <span className="text-cyan-300">AZUL</span>
                <span className="px-2 py-0.5 rounded bg-cyan-500/25 border border-cyan-400/60 text-white font-mono-num">
                  {hud.clash.winsA}
                </span>
              </div>
              <span className="text-[11px] font-mono-num font-bold text-amber-300 px-1">
                R{hud.clash.round}/{hud.clash.maxRounds} ·{' '}
                {hud.clash.phase === 'buy'
                  ? `COMPRA ${hud.clash.phaseSecondsLeft}s`
                  : hud.clash.phase === 'round_end'
                    ? `FIM ${hud.clash.phaseSecondsLeft}s`
                    : `COMBATE ${hud.clash.phaseSecondsLeft}s`}
              </span>
              <div className="flex items-center gap-1.5 font-display text-xs sm:text-sm font-black">
                <span className="px-2 py-0.5 rounded bg-rose-500/25 border border-rose-400/60 text-white font-mono-num">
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
                className="min-h-[36px] sm:min-h-[44px] px-3 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-display font-bold uppercase tracking-wide flex items-center gap-1.5 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Loja [B]</span>
              </button>
              {hud.clash.phase === 'buy' && (
                <button
                  type="button"
                  onClick={onSkipClashBuy}
                  className="min-h-[36px] sm:min-h-[44px] px-2.5 py-1 rounded bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/60 text-emerald-200 text-[11px] font-bold uppercase cursor-pointer"
                >
                  Iniciar Já
                </button>
              )}
            </div>
          )}

          {hud.dangerZone?.enabled && (hud.dangerZone.warning || hud.dangerZone.active) && (
            <div
              className={`flex items-center gap-2 px-3 py-1 text-[11px] font-display font-bold uppercase tracking-wide border ${panelShapeClass} ${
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
                  ? `ALERTA DANGER BERMUDA · Bombardeio em ${hud.dangerZone.secondsLeft}s`
                  : hud.dangerZone.insidePlayer
                    ? hud.dangerZone.sheltered
                      ? `ABRIGADO SOB LAJE/CASA · Danger ${hud.dangerZone.secondsLeft}s`
                      : `PERIGO NA ZONA DANGER · Entre numa casa ou laje! (${hud.dangerZone.secondsLeft}s)`
                    : `DANGER BERMUDA ATIVA · ${hud.dangerZone.secondsLeft}s`}
              </span>
            </div>
          )}
        </div>
      )}

      {/* MODULE 5: Tactical Minimap (Square or Circle) */}
      {(hudLayout.minimap.visible || mapExpanded) && (
        <div
          className={
            mapExpanded
              ? 'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1.5'
              : 'fixed flex flex-col items-end gap-1'
          }
          style={mapExpanded ? undefined : getModStyle('minimap', 66, 66)}
        >
          <canvas
            ref={minimapRef}
            width={480}
            height={480}
            data-hud-interactive="true"
            onClick={(e) => {
              if (!mapExpanded) {
                setMapExpanded(true);
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = (e.clientX - rect.left) / rect.width;
              const nz = (e.clientY - rect.top) / rect.height;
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
                  ? 'w-26 h-26 sm:w-32 sm:h-32 rounded-full'
                  : 'w-26 h-26 sm:w-32 sm:h-32 rounded-xl'
            }`}
          />
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {mapExpanded && (
              <button
                data-hud-interactive="true"
                onClick={() => setMapExpanded(false)}
                className="pointer-events-auto text-[10px] font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 px-2.5 py-0.5 rounded cursor-pointer"
              >
                Reduzir
              </button>
            )}
            <span className="text-[10px] font-mono-num text-slate-200 bg-[#090e16]/90 border border-white/15 px-1.5 py-0.5 rounded">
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
      )}

      {/* Rich Tactical Stacked Notifications */}
      {visibleNotifications.length > 0 && (
        <div className="fixed top-[calc(var(--sat)+76px)] left-1/2 -translate-x-1/2 z-[25] flex flex-col items-center gap-1.5 pointer-events-none max-w-[90vw]">
          {visibleNotifications.map((n) => {
            const IconComp =
              n.kind === 'kill'
                ? Skull
                : n.kind === 'like'
                  ? ThumbsUp
                  : n.kind === 'drop'
                    ? Package
                    : n.kind === 'loot'
                      ? Sparkles
                      : n.kind === 'zone'
                        ? AlertTriangle
                        : n.kind === 'squad' || n.kind === 'friend'
                          ? Users
                          : n.kind === 'rank'
                            ? Trophy
                            : Shield;
            return (
              <div
                key={n.id}
                className={`px-3.5 py-1.5 flex items-center gap-2 animate-notif-in text-white ${panelShapeClass}`}
                style={plateStyle(true)}
              >
                <IconComp className="w-3.5 h-3.5 shrink-0" style={{ color: accent }} />
                <div className="min-w-0 flex items-center gap-2">
                  <span className="text-xs font-display font-bold tracking-wide whitespace-nowrap">
                    {n.title}
                  </span>
                  {n.detail && (
                    <span className="text-[11px] text-slate-300 truncate max-w-[240px]">
                      {n.detail}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Center Kill / Streak Banners */}
      {!isSpectating && hud.bannerMessage && visibleNotifications.length === 0 && (
        <div
          className={`fixed top-[24%] left-1/2 -translate-x-1/2 px-4 py-1.5 text-sm sm:text-base font-display font-bold text-white whitespace-nowrap flex items-center gap-2 ${panelShapeClass}`}
          style={plateStyle(true)}
        >
          {hud.verified && hud.bannerMessage.includes('☠') && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500 text-white text-[10px] font-bold tracking-wider uppercase shrink-0">
              <Check className="w-3 h-3 stroke-[3]" />
              {hud.playerName}
            </span>
          )}
          <span>{hud.bannerMessage}</span>
        </div>
      )}
      {hud.killBannerActive && !isSpectating && (
        <div
          className="fixed top-[20%] left-1/2 -translate-x-1/2 px-10 py-2 font-display text-2xl sm:text-3xl font-black tracking-widest text-white uppercase whitespace-nowrap pointer-events-none drop-shadow-[0_2px_12px_rgba(220,38,38,0.9)]"
          style={{
            background: 'linear-gradient(90deg, transparent, rgba(220, 38, 38, 0.92) 22%, rgba(220, 38, 38, 0.92) 78%, transparent)',
          }}
        >
          ELIMINADO!
        </div>
      )}
      {hud.glooPreviewActive && !isSpectating && (
        <div className="fixed top-[62%] left-1/2 -translate-x-1/2 px-3 py-1 rounded bg-slate-950/90 border border-cyan-400/70 text-cyan-200 text-xs font-bold whitespace-nowrap pointer-events-none">
          Prévia do Gelo ativa · Solte para posicionar
        </div>
      )}
      {hud.streakMessage && (
        <div className="fixed top-[32%] left-1/2 -translate-x-1/2 font-display text-2xl sm:text-3xl font-bold text-amber-300 drop-shadow-[0_2px_10px_rgba(245,158,11,0.85)] whitespace-nowrap">
          {hud.streakMessage}
        </div>
      )}

      {/* MODULE 6: Squad Teammates */}
      {hudLayout.squad.visible && hud.squadTeammates.length > 0 && (
        <div
          className={`fixed w-44 sm:w-56 p-2.5 space-y-1.5 ${panelShapeClass}`}
          style={{ ...getModStyle('squad', 112, 42), ...plateStyle(false) }}
        >
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-sky-300">
            <span className="flex items-center gap-1">
              <Users className="w-3.5 h-3.5" /> Esquadrão
            </span>
            <span className="font-mono-num text-slate-400">
              {hud.squadTeammates.filter((t) => t.alive).length + (hud.hp > 0 ? 1 : 0)}/{hud.squadTeammates.length + 1}
            </span>
          </div>
          {hud.squadTeammates.map((ally) => (
            <div key={ally.id} className="space-y-0.5">
              <div className="flex items-center justify-between gap-1.5 text-[11px]">
                <span
                  className={`font-semibold truncate ${
                    !ally.alive
                      ? 'text-slate-500 line-through'
                      : ally.hasElitePass
                        ? 'elite-pass-name font-bold'
                        : ally.speaking && !ally.muted
                          ? 'text-emerald-300'
                          : 'text-white'
                  }`}
                >
                  {ally.nick}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono-num text-[10px] text-slate-400">
                    {ally.alive ? `${ally.distanceM}m` : 'Eliminado'}
                  </span>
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
              <div className="h-1.5 rounded-sm bg-slate-900 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    !ally.alive ? 'bg-slate-600' : ally.hp < 35 ? 'bg-amber-400' : 'bg-sky-400'
                  }`}
                  style={{ width: `${ally.hp}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODULE 7: Player Tactical Vitals, Armor & New Consumable Badges */}
      {!isSpectating && hudLayout.status.visible && (
        <div
          className={`fixed w-52 sm:w-64 p-2.5 space-y-1.5 ${panelShapeClass}`}
          style={{ ...getModStyle('status', 112, 46), ...plateStyle(false) }}
        >
          <BannerPlate
            bannerIndex={hud.bannerIndex}
            bg={hud.bannerBg}
            className="px-2 py-1 rounded-sm border border-white/15"
          >
            <div className="w-full flex items-center gap-2">
              {hud.verified && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/90 text-white text-[9px] font-extrabold uppercase tracking-wider shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                  CEO
                </span>
              )}
              <span
                className={`text-xs font-bold truncate ${
                  hud.hasElitePass ? 'elite-pass-name' : 'text-white'
                }`}
              >
                {hud.playerName}
              </span>
              {hud.heroLabel && <span className="text-[10px] text-white/85 truncate ml-auto">{hud.heroLabel}</span>}
            </div>
          </BannerPlate>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold w-5" style={{ color: accent }}>HP</span>
            <div className="relative flex-1 h-2.5 rounded-sm bg-slate-950 border border-white/10 overflow-hidden">
              <div className="h-full transition-all duration-150" style={{ width: `${hud.hp}%`, backgroundColor: hpColor }} />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(to right, transparent, transparent 9px, rgba(8,13,20,0.65) 9px, rgba(8,13,20,0.65) 11px)',
                }}
              />
            </div>
            <span className="font-mono-num text-xs font-bold text-white w-7 text-right">{Math.round(hud.hp)}</span>
          </div>

          <div className="flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-cyan-400 shrink-0 ml-0.5" />
            <div className="relative flex-1 h-2 rounded-sm bg-slate-950 border border-white/10 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-cyan-500 to-sky-300 transition-all duration-150" style={{ width: `${hud.armor}%` }} />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(to right, transparent, transparent 9px, rgba(8,13,20,0.65) 9px, rgba(8,13,20,0.65) 11px)',
                }}
              />
            </div>
            <span className="font-mono-num text-xs font-bold text-cyan-200 w-7 text-right">{Math.round(hud.armor)}</span>
          </div>

          <div className="flex items-center justify-between gap-2 px-1.5 py-0.5 rounded-sm bg-slate-950/75 border border-white/10 text-[10px] font-mono-num">
            <span className="flex items-center gap-1 font-bold" style={{ color: BACKPACK_CONFIGS[hud.backpackLevel].cssColor }}>
              <Backpack className="w-3 h-3 shrink-0" />
              Mochila {BACKPACK_CONFIGS[hud.backpackLevel].shortName}
            </span>
            <span className="text-slate-400">
              Cap. {BACKPACK_CONFIGS[hud.backpackLevel].maxAmmoPerCaliber} mun
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 pt-1 border-t border-white/10 text-[11px] font-mono-num text-slate-200">
            <button
              data-hud-interactive="true"
              onClick={onUseMedkit}
              className="pointer-events-auto hover:text-emerald-300 cursor-pointer flex items-center gap-1"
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
              className={`pointer-events-auto flex items-center gap-1 hover:text-sky-300 cursor-pointer ${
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
              className="pointer-events-auto hover:text-amber-300 cursor-pointer flex items-center gap-1"
              title={`Granada de Explosão (${formatKeyLabel(loadout.keybinds.grenade)})`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>{hud.grenades}</span>
            </button>

            <button
              data-hud-interactive="true"
              onClick={onThrowSmokeGrenade}
              className="pointer-events-auto hover:text-slate-100 cursor-pointer flex items-center gap-1"
              title={`Granada de Fumaça (${formatKeyLabel(loadout.keybinds.smokeGrenade)})`}
            >
              <CloudFog className="w-3.5 h-3.5 text-slate-300" />
              <span>{hud.smokeGrenades}</span>
            </button>

            <button
              data-hud-interactive="true"
              onClick={onToggleDrone}
              className={`pointer-events-auto flex items-center gap-1 cursor-pointer ${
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
              className={`pointer-events-auto text-[10px] px-1.5 py-0.5 rounded border cursor-pointer ${
                !hud.hasSilencer
                  ? 'bg-slate-900/70 border-white/10 text-slate-500'
                  : hud.silencer
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300 font-bold'
                    : 'bg-slate-900 border-white/20 text-slate-300'
              }`}
              title={hud.hasSilencer ? 'Alternar Silenciador [N]' : 'Silenciador não coletado'}
            >
              {hud.hasSilencer ? (hud.silencer ? 'SIL ON' : 'SIL OFF') : 'Sem Sil.'}
            </button>
          </div>
        </div>
      )}

      {/* MODULE 8: Contextual Interact Prompt & Progress */}
      {!isSpectating && !hud.inVehicle && hudLayout.prompt.visible && (hud.promptText || progVal > 0) && (
        <div className="fixed flex flex-col items-center gap-1.5" style={getModStyle('prompt', 110, 26)}>
          {hud.promptText && (
            <button
              data-hud-interactive="true"
              onClick={onInteract}
              style={{ backgroundColor: accent, color: '#ffffff' }}
              className={`pointer-events-auto flex items-center gap-2 px-3.5 py-1.5 font-bold text-xs shadow-lg cursor-pointer whitespace-nowrap border border-white/30 ${panelShapeClass}`}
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
            <div className="w-44 h-2 rounded-sm bg-slate-950/90 border border-white/15 overflow-hidden">
              <div className="h-full transition-all duration-75" style={{ width: `${progVal * 100}%`, backgroundColor: accent }} />
            </div>
          )}
        </div>
      )}

      {/* MODULE 9: Ammo Readout & 3-Slot Weapon Hotbar (Hidden inside vehicles so Cockpit HUD is clean) */}
      {!isSpectating && !hud.inVehicle && hudLayout.weapons.visible && (
        <div className="fixed flex flex-col items-center gap-1" style={getModStyle('weapons', 135, 34)}>
          <div className="font-mono-num text-white drop-shadow-[0_1px_4px_#000] text-sm font-bold flex items-center gap-2">
            {hud.weaponIndex < 0 ? (
              <span className={`px-3 py-1 text-xs text-slate-200 font-sans whitespace-nowrap ${panelShapeClass}`} style={plateStyle(false)}>
                Desarmado · <span style={{ color: themeCfg.secondary }} className="font-semibold">Colete arma e munição</span>
              </span>
            ) : hud.reloading > 0 ? (
              <span className={`px-2.5 py-0.5 text-amber-300 text-xs ${panelShapeClass}`} style={plateStyle(true)}>
                Recarregando…
              </span>
            ) : (
              <div className={`flex items-center gap-2 px-3 py-0.5 ${panelShapeClass}`} style={plateStyle(false)}>
                <span>
                  <strong className="text-xl sm:text-2xl">{hud.ammo[hud.weaponIndex] ?? 0}</strong>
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

          <div className={`${hudCustom.showWeaponSlotsMobile ? 'flex' : 'hidden sm:flex'} items-center gap-1.5`}>
            {hud.loadoutSlots.map((wId, slotIdx) => {
              if (wId < 0 || !WEAPONS[wId]) {
                return (
                  <div
                    key={`empty-${slotIdx}`}
                    className={`flex flex-col items-center justify-center min-w-[66px] sm:min-w-[84px] h-[38px] sm:h-[46px] px-2 py-1 text-slate-500 text-[10px] font-semibold ${panelShapeClass}`}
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
                  className={`pointer-events-auto flex flex-col items-center min-w-[70px] sm:min-w-[88px] px-2 py-1 transition-colors cursor-pointer ${panelShapeClass} ${
                    active ? 'text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <WeaponSvg weaponIndex={wId} skinIndex={slotSkinIdx} className="w-11 sm:w-14 h-4 sm:h-5" />
                  <div className="flex items-center justify-between w-full text-[10px] sm:text-[11px] font-bold mt-0.5 gap-1">
                    <span className="truncate">{wDef.n}</span>
                    <span className="font-mono-num" style={{ color: themeCfg.secondary }}>{hud.ammo[wId] ?? 0}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Equipped Attachments Strip (Mira Holo, Coronha, Pente, Silenciador) */}
          {hud.weaponIndex >= 0 && (
            <div className="flex items-center justify-center gap-1.5 mt-0.5">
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
      )}

      {/* EXCLUSIVE REMASTERED CAR, MOTO & HELI COCKPIT HUD */}
      {!isSpectating && !hud.paused && hud.inVehicle && !hud.droneActive && (() => {
        const isMoto = hud.vehicleType === 'moto';
        const isHeli = hud.vehicleType === 'heli';
        const maxKmh = Math.max(
          40,
          hud.vehicleMaxSpeedKmh || (isHeli ? 145 : isMoto ? 148 : 112),
        );
        const speedKmh = Math.max(0, Math.round(hud.vehicleSpeedKmh));
        const speedRatio = Math.max(0, Math.min(1, speedKmh / maxKmh));
        const fuelPct = Math.max(0, Math.min(100, Math.round(hud.vehicleFuelPct)));
        const nitroPct = Math.max(0, Math.min(100, Math.round(hud.vehicleNitroPct ?? 100)));
        const rpmPct = Math.max(0, Math.min(100, Math.round(hud.vehicleRpmPct ?? speedRatio * 100)));
        const gearLabel = hud.vehicleGear || (speedKmh > 2 ? '1' : 'N');
        const isLowFuel = fuelPct > 0 && fuelPct < 20;
        const isEmptyFuel = fuelPct <= 0;
        const arcLen = 169.65;
        const arcOffset = arcLen * (1 - speedRatio);
        const speedColor = isEmptyFuel
          ? '#ef4444'
          : hud.vehicleBoosting
            ? '#38bdf8'
            : speedRatio > 0.8
              ? '#f59e0b'
              : isMoto
                ? '#fb923c'
                : accent;
        const fuelBarColor = isEmptyFuel || isLowFuel ? '#ef4444' : fuelPct < 45 ? '#fbbf24' : '#10b981';
        const vehicleLabel =
          hud.vehicleName ||
          (isHeli
            ? `Helicóptero · Alt ${hud.altitude}m`
            : isMoto
              ? 'Moto Superbike 1000cc'
              : 'Viatura Blindada V8');

        return (
          <div
            data-hud-interactive="true"
            onPointerDown={(e) => e.stopPropagation()}
            className={`pointer-events-auto fixed left-1/2 -translate-x-1/2 bottom-[calc(var(--sab)+10px)] z-30 w-[min(96vw,490px)] px-3.5 py-2.5 ${panelShapeClass}`}
            style={{
              ...plateStyle(true),
              borderColor: hud.vehicleBoosting
                ? 'rgba(56,189,248,0.85)'
                : isMoto
                  ? 'rgba(251,146,60,0.65)'
                  : 'rgba(148,163,184,0.35)',
            }}
          >
            {/* Low / Empty Fuel Alert Strip */}
            {(isLowFuel || isEmptyFuel) && (
              <div
                className={`mb-2 px-2.5 py-1 rounded border flex items-center justify-center gap-1.5 text-[11px] font-display font-bold uppercase tracking-wider ${
                  isEmptyFuel
                    ? 'bg-red-950/90 border-red-400 text-red-200'
                    : 'bg-amber-950/90 border-amber-400 text-amber-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isEmptyFuel
                    ? 'TANQUE VAZIO — REABASTEÇA NUM GALÃO!'
                    : `COMBUSTÍVEL BAIXO (${fuelPct}%) — PROCURE GALÃO`}
                </span>
              </div>
            )}

            {/* MOTO SPORTBIKE 14,000 RPM SHIFT-LIGHT STRIP */}
            {isMoto && (
              <div className="mb-2">
                <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-300 mb-1">
                  <span className="font-display font-bold uppercase tracking-wider text-orange-300">
                    {vehicleLabel} · 6 Marchas
                  </span>
                  <span className={rpmPct > 84 ? 'text-red-400 font-bold' : 'text-amber-300'}>
                    {(rpmPct * 0.14).toFixed(1)}k RPM
                  </span>
                </div>
                <div className="flex gap-0.5 h-2">
                  {Array.from({ length: 14 }).map((_, idx) => {
                    const threshold = ((idx + 1) / 14) * 100;
                    const lit = rpmPct >= threshold - 3;
                    const segColor =
                      idx >= 11 ? '#ef4444' : idx >= 8 ? '#f59e0b' : '#22c55e';
                    return (
                      <div
                        key={idx}
                        className="flex-1 rounded-[2px] transition-colors duration-75"
                        style={{
                          backgroundColor: lit ? segColor : 'rgba(15,23,42,0.85)',
                          boxShadow: lit && idx >= 11 ? '0 0 6px #ef4444' : undefined,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              {/* Left: Speedometer + Gear Readout */}
              {isMoto ? (
                <div className="w-[116px] shrink-0 rounded-lg bg-slate-950/90 border border-orange-400/35 px-2.5 py-2 flex items-center justify-between">
                  <div className="flex flex-col leading-none">
                    <span className="font-mono-num text-2xl font-extrabold text-white tracking-tight">
                      {speedKmh}
                    </span>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-orange-300 mt-1">
                      KM/H
                    </span>
                  </div>
                  <div className="flex flex-col items-center justify-center w-9 h-11 rounded bg-orange-500/20 border border-orange-400/60">
                    <span className="text-[8px] font-bold uppercase text-orange-200 leading-none">
                      M
                    </span>
                    <span className="font-mono-num text-lg font-extrabold text-white leading-none mt-0.5">
                      {gearLabel}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="relative w-[118px] h-[72px] shrink-0 flex flex-col items-center justify-end">
                  <svg viewBox="0 0 140 82" className="w-full h-full overflow-visible" aria-hidden="true">
                    <path
                      d="M 16 70 A 54 54 0 0 1 124 70"
                      fill="none"
                      stroke="rgba(148,163,184,0.22)"
                      strokeWidth="10"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 16 70 A 54 54 0 0 1 124 70"
                      fill="none"
                      stroke={speedColor}
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={arcLen}
                      strokeDashoffset={arcOffset}
                      style={{ transition: 'stroke-dashoffset 80ms linear, stroke 140ms ease' }}
                    />
                  </svg>
                  <div className="absolute inset-x-0 bottom-0 flex flex-col items-center leading-none">
                    <div className="flex items-baseline gap-1">
                      <span className="font-mono-num text-xl font-extrabold text-white tracking-tight">
                        {speedKmh}
                      </span>
                      {!isHeli && (
                        <span className="font-mono-num text-[11px] font-bold px-1 py-0.2 rounded bg-amber-400/20 border border-amber-400/50 text-amber-300">
                          {gearLabel}
                        </span>
                      )}
                    </div>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400 mt-0.5">
                      {isHeli ? `ALT ${hud.altitude}M` : 'KM/H · V8'}
                    </span>
                  </div>
                </div>
              )}

              {/* Right: Telemetry Bars & Interactive Vehicle Controls */}
              <div className="flex-1 min-w-0 space-y-1.5">
                {!isMoto && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wide text-white truncate">
                      <Gauge className="w-3.5 h-3.5 shrink-0" style={{ color: accent }} />
                      <span className="truncate">{vehicleLabel}</span>
                    </span>
                    <span className="font-mono-num text-[11px] text-amber-300 font-bold shrink-0">
                      {isHeli ? `${speedKmh} km/h` : `${(rpmPct * 0.08).toFixed(1)}k RPM`}
                    </span>
                  </div>
                )}

                {/* Dual Telemetry Bars: Fuel & Nitro/Turbo */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-mono-num mb-0.5">
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <Fuel className="w-3 h-3" />
                        COMB
                      </span>
                      <span className={isEmptyFuel || isLowFuel ? 'text-red-400 font-bold' : 'text-emerald-300 font-bold'}>
                        {fuelPct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-sm bg-slate-950 border border-white/15 overflow-hidden">
                      <div
                        className="h-full transition-all duration-150"
                        style={{ width: `${fuelPct}%`, backgroundColor: fuelBarColor }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[10px] font-mono-num mb-0.5">
                      <span className="inline-flex items-center gap-1 text-sky-300">
                        <Zap className="w-3 h-3" />
                        NITRO
                      </span>
                      <span className={hud.vehicleBoosting ? 'text-sky-200 font-bold' : 'text-sky-300 font-bold'}>
                        {nitroPct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-sm bg-slate-950 border border-white/15 overflow-hidden">
                      <div
                        className="h-full transition-all duration-100"
                        style={{
                          width: `${nitroPct}%`,
                          backgroundColor: hud.vehicleBoosting ? '#38bdf8' : '#0284c7',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Controls Row: Turbo + Horn + Heli Climb/Descend + Exit */}
                <div className="flex items-center gap-1.5 pt-0.5">
                  {!isHeli && (
                    <>
                      <button
                        type="button"
                        data-hud-interactive="true"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onVehicleBoost?.(true);
                        }}
                        onPointerUp={() => onVehicleBoost?.(false)}
                        onPointerLeave={() => onVehicleBoost?.(false)}
                        onPointerCancel={() => onVehicleBoost?.(false)}
                        className={`min-h-[42px] px-2.5 rounded-lg border font-display font-bold text-[11px] uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
                          hud.vehicleBoosting
                            ? 'bg-sky-500 border-white text-slate-950 shadow-[0_0_12px_rgba(56,189,248,0.7)]'
                            : 'bg-sky-950/90 hover:bg-sky-900 border-sky-400/60 text-sky-200'
                        }`}
                        title="Ativar Turbo / Nitro [SHIFT]"
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        <span>Turbo</span>
                      </button>

                      <button
                        type="button"
                        data-hud-interactive="true"
                        onClick={() => onVehicleHorn?.()}
                        className="min-h-[42px] px-2.5 rounded-lg bg-slate-900/95 hover:bg-slate-800 border border-amber-400/50 text-amber-200 font-display font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                        title="Buzinar [H]"
                      >
                        <Megaphone className="w-3.5 h-3.5 shrink-0" />
                        <span className="hidden sm:inline">Buzina</span>
                      </button>
                    </>
                  )}

                  {isHeli && loadout.touchHud && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onTouchJump(true);
                        }}
                        onPointerUp={() => onTouchJump(false)}
                        onPointerCancel={() => onTouchJump(false)}
                        className="h-[42px] px-2.5 rounded-lg bg-slate-900 border border-sky-400/50 text-sky-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Subir Helicóptero"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={onToggleCrouch}
                        className="h-[42px] px-2.5 rounded-lg bg-slate-900 border border-amber-400/50 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Descer Helicóptero"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    data-hud-interactive="true"
                    onClick={onExitVehicle}
                    className="flex-1 min-h-[42px] px-2.5 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-500 active:scale-[0.99] border border-amber-300/70 text-white font-display font-bold text-xs tracking-wide flex items-center justify-center gap-1.5 shadow-lg transition-all cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span>Sair</span>
                    <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-black/35 border border-white/25">
                      [{formatKeyLabel(loadout.keybinds.interact)}]
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* SPRINT ("CORRER") TOGGLE BUTTON (On Foot) */}
      {!isSpectating && !hud.paused && !hud.inVehicle && !hud.droneActive && hud.airState === 0 && (
        <button
          type="button"
          data-hud-interactive="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleSprint?.();
          }}
          className={`pointer-events-auto fixed left-4 bottom-[calc(var(--sab)+142px)] sm:left-5 sm:bottom-[calc(var(--sab)+20px)] z-20 flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 font-display font-bold text-xs uppercase tracking-wider shadow-lg active:scale-95 transition-colors cursor-pointer ${
            hud.sprinting || hud.autoSprint
              ? 'bg-amber-400 border-white text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.55)]'
              : 'bg-slate-950/88 border-white/55 text-slate-100 hover:border-amber-300'
          }`}
          title="Correr / Corrida Automática [SHIFT ou CAPS]"
        >
          <Footprints className="w-4 h-4 shrink-0" />
          <span>{hud.autoSprint ? 'Correndo' : hud.sprinting ? 'Sprint' : 'Correr'}</span>
          <span className="hidden sm:inline font-mono-num text-[10px] opacity-75">[SHIFT]</span>
        </button>
      )}

      {/* LIVE SPECTATOR MODE OVERLAY */}
      {isSpectating && spec && !hud.paused && (
        <>
          <div
            data-hud-interactive="true"
            className="pointer-events-auto fixed inset-x-0 top-20 bottom-36 z-10 cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              lookTouch.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              if (e.pointerId !== lookTouch.current.id) return;
              onTouchLook(e.clientX - lookTouch.current.x, e.clientY - lookTouch.current.y);
              lookTouch.current.x = e.clientX;
              lookTouch.current.y = e.clientY;
            }}
            onPointerUp={(e) => {
              if (e.pointerId === lookTouch.current.id) lookTouch.current.id = null;
            }}
            onPointerCancel={() => {
              lookTouch.current.id = null;
            }}
          />

          <div
            className={`fixed top-[calc(var(--sat)+88px)] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-3.5 py-1.5 ${panelShapeClass}`}
            style={plateStyle(true)}
          >
            <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">
              Assistindo ao Vivo
            </span>
            <span className="text-xs font-mono-num text-slate-200 whitespace-nowrap">
              Jogador {spec.spectatorIndex + 1}/{Math.max(1, spec.totalTargets)}
            </span>
          </div>

          <div
            data-hud-interactive="true"
            className={`pointer-events-auto fixed bottom-[calc(var(--sab)+14px)] left-1/2 -translate-x-1/2 z-30 w-[min(94vw,560px)] p-3.5 space-y-3 ${panelShapeClass}`}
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

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={spec.likedTarget}
                onClick={onSpectateLike}
                className={`flex-1 h-10 px-4 rounded-lg font-display font-bold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                  spec.likedTarget
                    ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 cursor-default'
                    : 'bg-rose-600 hover:bg-rose-500 border border-amber-300/60 text-white shadow-lg'
                }`}
              >
                <ThumbsUp className="w-4 h-4" />
                <span>{spec.likedTarget ? 'Curtiu! 👍' : `Dar Like 👍 para ${spec.targetNick}`}</span>
              </button>

              <button
                type="button"
                onClick={onSpectateFinish}
                className="h-10 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs sm:text-sm tracking-wide flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Ver Resultado</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Desktop Pointer Lock Hint */}
      {!isSpectating && !loadout.touchHud && !hud.pointerLocked && !hud.paused && (
        <div
          className={`fixed bottom-[calc(var(--sab)+12px)] right-[calc(var(--sar)+12px)] px-3 py-1.5 text-xs text-slate-300 ${panelShapeClass}`}
          style={plateStyle(false)}
        >
          Clique no jogo para travar a mira · <span className="font-mono-num text-white">Esc</span> libera / pausa
        </div>
      )}

      {/* Touch Controls Layer (Customizable Joystick + Shape-customizable Action Buttons) */}
      {!isSpectating && loadout.touchHud && !hud.paused && (
        <>
          <div
            data-hud-interactive="true"
            className="pointer-events-auto fixed left-0 bottom-0 top-24 w-1/2"
            onPointerDown={(e) => {
              if (joyState.current.id !== null) return;
              if (hudCustom.joystickMode === 'fixed') {
                const { ox, oy } = getFixedJoystickOrigin();
                let dx = e.clientX - ox;
                let dy = e.clientY - oy;
                const dist = Math.hypot(dx, dy);
                if (dist > 52) {
                  dx *= 52 / dist;
                  dy *= 52 / dist;
                }
                joyState.current = { id: e.pointerId, ox, oy, dx, dy };
                setJoyVisual({ active: true, ox, oy, dx, dy });
                const norm = Math.min(1, dist / 52);
                const ang = Math.atan2(dy, dx);
                onTouchJoystick(norm > 0.1 ? Math.cos(ang) * norm : 0, norm > 0.1 ? Math.sin(ang) * norm : 0, norm > 0.9);
              } else {
                joyState.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
                setJoyVisual({ active: true, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 });
              }
            }}
            onPointerMove={(e) => {
              if (e.pointerId !== joyState.current.id) return;
              let dx = e.clientX - joyState.current.ox;
              let dy = e.clientY - joyState.current.oy;
              const dist = Math.hypot(dx, dy);
              if (dist > 52) {
                dx *= 52 / dist;
                dy *= 52 / dist;
              }
              joyState.current.dx = dx;
              joyState.current.dy = dy;
              setJoyVisual({ active: true, ox: joyState.current.ox, oy: joyState.current.oy, dx, dy });
              const norm = Math.min(1, dist / 52);
              const ang = Math.atan2(dy, dx);
              onTouchJoystick(norm > 0.1 ? Math.cos(ang) * norm : 0, norm > 0.1 ? Math.sin(ang) * norm : 0, norm > 0.9);
            }}
            onPointerUp={(e) => {
              if (e.pointerId !== joyState.current.id) return;
              joyState.current.id = null;
              setJoyVisual({ active: false, ox: 0, oy: 0, dx: 0, dy: 0 });
              onTouchJoystick(0, 0, false);
            }}
            onPointerCancel={() => {
              joyState.current.id = null;
              setJoyVisual({ active: false, ox: 0, oy: 0, dx: 0, dy: 0 });
              onTouchJoystick(0, 0, false);
            }}
          />

          <div
            data-hud-interactive="true"
            className="pointer-events-auto fixed right-0 bottom-0 top-24 w-1/2"
            onPointerDown={(e) => {
              if (lookTouch.current.id !== null) return;
              lookTouch.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              if (e.pointerId !== lookTouch.current.id) return;
              onTouchLook(e.clientX - lookTouch.current.x, e.clientY - lookTouch.current.y);
              lookTouch.current.x = e.clientX;
              lookTouch.current.y = e.clientY;
            }}
            onPointerUp={(e) => {
              if (e.pointerId === lookTouch.current.id) lookTouch.current.id = null;
            }}
            onPointerCancel={() => {
              lookTouch.current.id = null;
            }}
          />

          {/* Active or Customizable Idle Joystick Indicator */}
          {joyVisual.active ? (
            <div
              className="fixed w-28 h-28 -ml-14 -mt-14 rounded-full border-2 bg-black/25 pointer-events-none"
              style={{ left: joyVisual.ox, top: joyVisual.oy, borderColor: accent }}
            >
              <div
                className="w-11 h-11 rounded-full bg-white/85 absolute left-1/2 top-1/2 -ml-[22px] -mt-[22px] shadow-md"
                style={{ transform: `translate(${joyVisual.dx}px, ${joyVisual.dy}px)` }}
              />
            </div>
          ) : hudLayout.joystick.visible ? (
            <div
              className="fixed w-24 h-24 rounded-full border-2 border-dashed bg-black/20 pointer-events-none flex items-center justify-center"
              style={{ ...getModStyle('joystick', 56, 56), borderColor: `${accent}88` }}
            >
              <div className="w-9 h-9 rounded-full bg-white/35 border border-white/60" />
            </div>
          ) : null}

          {/* MODULE 10: Right Main Fire Button + Floating Interact Trigger */}
          {hudLayout.touchRight.visible && (
            <div
              data-hud-interactive="true"
              className="pointer-events-auto fixed flex flex-col items-center gap-1.5"
              style={getModStyle('touchRight', 38, 38)}
            >
              {hud.canInteract && (
                <button
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onInteract();
                  }}
                  className={`w-10 h-10 bg-amber-400 text-slate-950 font-bold flex items-center justify-center shadow-lg border-2 border-white/80 ${touchBtnShapeClass}`}
                  title="Interagir"
                >
                  <HudActionIcon kind="interact" pack={hudCustom.iconPack} className="w-5 h-5" />
                </button>
              )}
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onTouchFire(true);
                }}
                onPointerUp={() => onTouchFire(false)}
                onPointerCancel={() => onTouchFire(false)}
                style={{ backgroundColor: accent }}
                className={`w-15 h-15 sm:w-16 sm:h-16 border-2 border-amber-300 text-white shadow-xl flex items-center justify-center active:scale-95 transition-transform ${touchBtnShapeClass}`}
                title="Atirar"
              >
                <HudActionIcon kind="fire" pack={hudCustom.iconPack} className="w-8 h-8" />
              </button>
            </div>
          )}

          {/* MODULE 12: Left Fire Button */}
          {hudLayout.touchFireLeft.visible && (
            <button
              type="button"
              data-hud-interactive="true"
              style={{ ...getModStyle('touchFireLeft', 36, 36), backgroundColor: accent }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchFire(true);
              }}
              onPointerUp={() => onTouchFire(false)}
              onPointerCancel={() => onTouchFire(false)}
              className={`pointer-events-auto fixed z-10 w-14 h-14 sm:w-15 sm:h-15 border-2 border-amber-300 text-white shadow-xl flex items-center justify-center active:scale-95 transition-transform ${touchBtnShapeClass}`}
              title="Atirar (Esquerdo)"
            >
              <HudActionIcon kind="fire" pack={hudCustom.iconPack} className="w-7 h-7" />
            </button>
          )}

          {/* MODULE 13: Independent Jump */}
          {hudLayout.btnJump.visible && (
            <button
              type="button"
              data-hud-interactive="true"
              style={getModStyle('btnJump', 26, 26)}
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchJump(true);
              }}
              onPointerUp={() => onTouchJump(false)}
              onPointerCancel={() => onTouchJump(false)}
              className={`pointer-events-auto fixed w-10 h-10 sm:w-11 sm:h-11 bg-slate-950/88 border-2 border-white/80 text-white flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
              title="Pular"
            >
              <HudActionIcon kind="jump" pack={hudCustom.iconPack} className="w-5 h-5" />
            </button>
          )}

          {/* MODULE 14: Independent Crouch */}
          {hudLayout.btnCrouch.visible && (
            <button
              type="button"
              data-hud-interactive="true"
              style={getModStyle('btnCrouch', 26, 26)}
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleCrouch();
              }}
              className={`pointer-events-auto fixed w-10 h-10 sm:w-11 sm:h-11 border-2 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass} ${
                hud.crouching
                  ? 'bg-amber-400 border-white text-slate-950'
                  : 'bg-slate-950/88 border-white/80 text-white'
              }`}
              title="Agachar"
            >
              <HudActionIcon kind="crouch" pack={hudCustom.iconPack} className="w-5 h-5" />
            </button>
          )}

          {/* MODULE 15: Independent ADS Scope */}
          {hudLayout.btnAds.visible && (
            <button
              type="button"
              data-hud-interactive="true"
              style={getModStyle('btnAds', 26, 26)}
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleAds();
              }}
              className={`pointer-events-auto fixed w-10 h-10 sm:w-11 sm:h-11 border-2 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass} ${
                hud.scoped
                  ? 'bg-sky-400 border-white text-slate-950'
                  : 'bg-slate-950/88 border-white/80 text-white'
              }`}
              title="Mirar (ADS)"
            >
              <HudActionIcon kind="ads" pack={hudCustom.iconPack} className="w-5 h-5" />
            </button>
          )}

          {/* MODULE 16: Independent Reload */}
          {hudLayout.btnReload.visible && (
            <button
              type="button"
              data-hud-interactive="true"
              style={getModStyle('btnReload', 26, 26)}
              onPointerDown={(e) => {
                e.stopPropagation();
                onReload();
              }}
              className={`pointer-events-auto fixed w-10 h-10 sm:w-11 sm:h-11 bg-slate-950/88 border-2 border-white/80 text-white flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
              title="Recarregar"
            >
              <HudActionIcon kind="reload" pack={hudCustom.iconPack} className="w-5 h-5" />
            </button>
          )}

          {/* MODULE 17: Independent Switch Weapon */}
          {hudLayout.btnSwitch.visible && (
            <button
              type="button"
              data-hud-interactive="true"
              style={getModStyle('btnSwitch', 26, 26)}
              onPointerDown={(e) => {
                e.stopPropagation();
                onCycleWeapon();
              }}
              className={`pointer-events-auto fixed w-10 h-10 sm:w-11 sm:h-11 bg-slate-950/88 border-2 border-white/80 text-white flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
              title="Trocar arma"
            >
              <HudActionIcon kind="switch" pack={hudCustom.iconPack} className="w-5 h-5" />
            </button>
          )}

          {/* MODULE 18: Independent Ice Wall */}
          {hudLayout.btnIceWall.visible && (
            <button
              type="button"
              data-hud-interactive="true"
              style={getModStyle('btnIceWall', 26, 26)}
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
              className={`pointer-events-auto fixed w-10 h-10 sm:w-11 sm:h-11 border-2 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass} ${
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
          )}

          {/* MODULE 19: Independent Medkit */}
          {hudLayout.btnMedkit.visible && (
            <button
              type="button"
              data-hud-interactive="true"
              style={getModStyle('btnMedkit', 26, 26)}
              onPointerDown={(e) => {
                e.stopPropagation();
                onUseMedkit();
              }}
              className={`pointer-events-auto fixed w-10 h-10 sm:w-11 sm:h-11 bg-slate-950/90 border-2 border-emerald-400 text-emerald-300 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
              title="Kit Médico"
            >
              <HudActionIcon kind="medkit" pack={hudCustom.iconPack} className="w-5 h-5" />
              <span className="absolute -bottom-1 -right-1 text-[9px] font-bold bg-emerald-400 text-slate-950 px-1.5 rounded-full">
                {hud.medkits}
              </span>
            </button>
          )}

          {/* MODULE 20: Independent Frag Grenade */}
          {hudLayout.btnGrenade.visible && (
            <button
              type="button"
              data-hud-interactive="true"
              style={getModStyle('btnGrenade', 26, 26)}
              onPointerDown={(e) => {
                e.stopPropagation();
                onThrowGrenade();
              }}
              className={`pointer-events-auto fixed w-10 h-10 sm:w-11 sm:h-11 bg-slate-950/90 border-2 border-amber-400 text-amber-300 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
              title="Granada de Explosão"
            >
              <HudActionIcon kind="grenade" pack={hudCustom.iconPack} className="w-5 h-5" />
              <span className="absolute -bottom-1 -right-1 text-[9px] font-bold bg-amber-400 text-slate-950 px-1.5 rounded-full">
                {hud.grenades}
              </span>
            </button>
          )}

          {/* MODULE 21: Independent Smoke Grenade */}
          {hudLayout.btnSmoke.visible && (
            <button
              type="button"
              data-hud-interactive="true"
              style={getModStyle('btnSmoke', 26, 26)}
              onPointerDown={(e) => {
                e.stopPropagation();
                onThrowSmokeGrenade();
              }}
              className={`pointer-events-auto fixed w-10 h-10 sm:w-11 sm:h-11 bg-slate-950/90 border-2 border-slate-300 text-slate-200 flex items-center justify-center shadow-lg active:scale-95 ${touchBtnShapeClass}`}
              title="Granada de Fumaça"
            >
              <HudActionIcon kind="smoke" pack={hudCustom.iconPack} className="w-5 h-5" />
              <span className="absolute -bottom-1 -right-1 text-[9px] font-bold bg-slate-200 text-slate-950 px-1.5 rounded-full">
                {hud.smokeGrenades}
              </span>
            </button>
          )}

          {/* MODULE 22: Independent Tactical Utilities (Drone, Ping, Mic, Silencer) */}
          {hudLayout.touchUtils.visible && (
            <div
              data-hud-interactive="true"
              className="pointer-events-auto fixed flex flex-col items-end gap-1.5"
              style={getModStyle('touchUtils', 68, 28)}
            >
              <div className="flex items-center gap-1.5">
                <button
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onToggleDrone();
                  }}
                  className={`w-9 h-9 border-2 flex items-center justify-center relative ${touchBtnShapeClass} ${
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
                  className={`w-9 h-9 bg-slate-950/88 border-2 border-amber-400 text-amber-300 flex items-center justify-center ${touchBtnShapeClass}`}
                  title="Marcar inimigo (Ping)"
                >
                  <HudActionIcon kind="ping" pack={hudCustom.iconPack} className="w-4 h-4" />
                </button>
                <button
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onToggleMic();
                  }}
                  className={`w-9 h-9 border-2 flex items-center justify-center ${touchBtnShapeClass} ${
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
                  className={`w-9 h-9 border-2 flex items-center justify-center text-[9px] font-bold ${touchBtnShapeClass} ${
                    !hud.hasSilencer
                      ? 'bg-slate-950/60 border-white/25 text-slate-500'
                      : hud.silencer
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-slate-950/88 border-white/70 text-slate-200'
                  }`}
                  title="Silenciador"
                >
                  SIL
                </button>
              </div>
              {hud.droneActive && (
                <div className="flex items-center gap-1.5">
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onDroneVertical(-1);
                    }}
                    onPointerUp={() => onDroneVertical(0)}
                    onPointerCancel={() => onDroneVertical(0)}
                    className={`w-8 h-8 bg-slate-900/88 border-2 border-cyan-400 text-cyan-300 flex items-center justify-center ${touchBtnShapeClass}`}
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
                    className={`w-8 h-8 bg-slate-900/88 border-2 border-cyan-400 text-cyan-300 flex items-center justify-center ${touchBtnShapeClass}`}
                    title="Subir drone"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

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
                                        : 'Silenciador'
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
                  <button
                    type="button"
                    onClick={handleFullscreenClick}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                      fullscreenOn
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-900 border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {fullscreenOn ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    <span>Tela Cheia: {fullscreenOn ? 'Ativa' : 'Ativar'}</span>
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
                  <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(HUD_PRESET_LAYOUTS) as HudPresetId[]).map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => onApplyHudPreset(pid)}
                        className="px-2 py-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-white/15 hover:border-amber-400/55 text-[11px] font-semibold text-amber-200 truncate cursor-pointer"
                        title={HUD_PRESET_LAYOUTS[pid].subtitle}
                      >
                        {HUD_PRESET_LAYOUTS[pid].label.replace(' (Padrão)', '')}
                      </button>
                    ))}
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
    </div>
  );
});
MatchHud.displayName = 'MatchHud';
