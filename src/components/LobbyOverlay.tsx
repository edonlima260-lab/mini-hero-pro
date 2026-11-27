import React, { useEffect, useState } from 'react';
import { triggerArchiveDownload } from '../utils/downloadArchive';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Crown,
  Diamond,
  Download,
  Lock,
  Mail,
  Maximize2,
  Minimize2,
  Settings,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Swords,
  Trophy,
  User,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  BANNERS,
  BASE_CHARACTERS,
  CEO_EMAIL,
  CLASH_MAP_LIST,
  HEROES,
  MAP_LIST,
  PARACHUTE_SKINS,
  PASS_FREE,
  PASS_PREMIUM,
  SHOP_CATALOG,
  TIME_PRESETS,
  WEAPONS,
  WEAPON_SKINS,
  WEATHER_PRESETS,
  clearCeoVerification,
  getMapMeta,
  getModeTotalPlayers,
  getPassLevel,
  isClashFormat,
  isClashMapId,
  isHighDamageWeapon,
  itemDisplayName,
  formatKeyLabel,
  mergeHudLayout,
  parsePassReward,
  resolveRankTier,
  verifyCeoIdentity,
} from '../game/constants';
import { getRankEmblemImage } from '../game/rankAssets';
import { FriendItem, GameFormat, LoadoutConfig, LobbyTab, MapId, PlayerInventory } from '../game/types';
import {
  ElitePassEmblemSvg,
  PartnershipLogoSvg,
  PartnershipPassState,
  formatPartnershipCountdown,
  getPartnershipById,
  loadOrRotatePartnershipPass,
} from '../game/partnershipPass';
import { BannerPlate, WarBannerEffect } from './BannerPlate';
import { ControlsSettings } from './ControlsSettings';
import { GraphicsSettings } from './GraphicsSettings';
import { HudCustomizer } from './HudCustomizer';
import { PlayerProfile } from './PlayerProfile';
import { UpdateBanner } from './UpdateBanner';
import { CharacterAvatarSvg, ParachuteSvg, WeaponSvg } from './WeaponIcons';

interface LobbyOverlayProps {
  loadout: LoadoutConfig;
  inventory: PlayerInventory;
  friends: FriendItem[];
  squadIds: string[];
  squadLeaderId?: string | null;
  localPlayerId?: string;
  onlinePlayersCount?: number;
  pendingRequestsCount?: number;
  unreadNotificationsCount?: number;
  mpConnected?: boolean;
  mpLatencyMs?: number | null;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onOpenNotifications?: () => void;
  onCopyInviteLink?: () => void;
  onUpdateLoadout: (next: LoadoutConfig) => void;
  onBuyItem: (key: string) => { ok: boolean; message: string };
  onBuyPremiumPass: () => { ok: boolean; message: string };
  partnershipPass?: PartnershipPassState;
  onBuyPartnershipPass?: () => { ok: boolean; message: string };
  onClaimPartnershipTier?: (tier: number) => { ok: boolean; message: string };
  onOpenFriends: () => void;
  onKickSquadMember: (id: string) => void;
  onStartMatch: () => void;
  onTriggerHeroPose?: () => void;
  onPreviewEvoWeapon?: (skinIndex: number | null, evoLevel: number) => void;
  onPreviewHero?: (heroIdx: number | null) => void;
  onClearPreview?: () => void;
  onOpenWebsite?: () => void;
  serverAppVersion?: string | null;
  onForceUpdate?: () => void;
  onUiClick: () => void;
}

const NAV_TABS: { id: LobbyTab; label: string }[] = [
  { id: 'lobby', label: 'Hangar' },
  { id: 'profile', label: 'Perfil' },
  { id: 'armory', label: 'Armas & Heróis' },
  { id: 'pass', label: 'Passe Elite' },
  { id: 'challenges', label: 'Eventos' },
  { id: 'shop', label: 'Loja' },
  { id: 'career', label: 'Carreira' },
  { id: 'settings', label: 'Config' },
];

const HANGAR_MODES: { format: GameFormat; label: string; shortMeta: string }[] = [
  { format: 'clash1v1', label: 'X1 / CONTRA SQUAD', shortMeta: '1v1 · 5 Gelos · 7 Rounds' },
  { format: 'clash2v2', label: '2v2 BERMUDA', shortMeta: '4 Jogadores · 7 Rounds' },
  { format: 'clash4v4', label: '4v4 CONTRA SQUAD', shortMeta: '8 Jogadores · 7 Rounds' },
  { format: 'br', label: 'BATTLE ROYALE', shortMeta: '50 Jogadores · Bermuda' },
];

const SECONDARY_WEAPON_IDS = [4, 5, 10, 12, 14];
const REALISTIC_WEAPON_SKIN_INDICES = [8, 9, 10, 11, 12, 32, 33, 34, 35, 36, 37, 38, 39];

export const LobbyOverlay: React.FC<LobbyOverlayProps> = React.memo(({
  loadout,
  inventory,
  friends,
  squadIds,
  squadLeaderId: _squadLeaderId,
  localPlayerId: _localPlayerId,
  onlinePlayersCount = 1,
  pendingRequestsCount = 0,
  unreadNotificationsCount = 0,
  mpConnected = false,
  mpLatencyMs = null,
  isFullscreen = false,
  onToggleFullscreen,
  onOpenNotifications,
  onCopyInviteLink,
  onUpdateLoadout,
  onBuyItem,
  onBuyPremiumPass,
  partnershipPass,
  onBuyPartnershipPass,
  onClaimPartnershipTier,
  onOpenFriends,
  onKickSquadMember,
  onStartMatch,
  onTriggerHeroPose,
  onPreviewEvoWeapon,
  onPreviewHero,
  onClearPreview,
  onOpenWebsite,
  serverAppVersion,
  onForceUpdate,
  onUiClick,
}) => {
  const [activeTab, setActiveTab] = useState<LobbyTab>('lobby');
  const [passSubTab, setPassSubTab] = useState<'elite' | 'partnership'>('elite');
  const [shopSection, setShopSection] = useState<
    'heroes' | 'evo_weapons' | 'realistic_weapons' | 'parachutes'
  >('heroes');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [evoPreviewLevel, setEvoPreviewLevel] = useState<number>(7);
  const [settingsSubTab, setSettingsSubTab] = useState<'general' | 'controls' | 'hud'>('general');
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [modeDrawerOpen, setModeDrawerOpen] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [rankEmblemFailed, setRankEmblemFailed] = useState(false);
  const [ceoEmailInput, setCeoEmailInput] = useState('');
  const [ceoAuthFeedback, setCeoAuthFeedback] = useState<string | null>(null);
  const [downloadingUnity, setDownloadingUnity] = useState(false);

  useEffect(() => {
    if (activeTab !== 'pass') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [activeTab]);

  const activePartnership = partnershipPass ?? loadOrRotatePartnershipPass().state;
  const partnerDef = getPartnershipById(activePartnership.activeId);
  const partnerCountdown = formatPartnershipCountdown(activePartnership.expiresAtIso, nowMs);

  const currentRp = inventory.rankedPoints ?? 300;
  const bestRp = inventory.bestRankedPoints ?? currentRp;
  const rankInfo = resolveRankTier(currentRp);
  const bestRankInfo = resolveRankTier(bestRp);
  const rankEmblemUrl = getRankEmblemImage(rankInfo.badgeTier);

  const passLevel = getPassLevel(inventory.xp);
  const xpIntoLevel = (inventory.xp || 0) % 100;
  const displayNick = loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'MiniHero';
  const avatarInitials = displayNick.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'MH';
  const onlineFriendsCount = friends.filter((f) => f.status === 'online').length;
  const squadFriends = squadIds
    .map((id) => friends.find((f) => f.id === id || f.playerId === id))
    .filter((f): f is FriendItem => Boolean(f));
  const isClashMode = isClashFormat(loadout.gameFormat) || isClashMapId(loadout.mapId);
  const isClash1v1 = loadout.gameFormat === 'clash1v1';
  const isClash2v2 = loadout.gameFormat === 'clash2v2';
  const modeTotalPlayers = getModeTotalPlayers(loadout.gameFormat, loadout.mapId);

  const currentModeIdx = Math.max(
    0,
    HANGAR_MODES.findIndex((m) => m.format === (loadout.gameFormat || 'br')),
  );
  const activeModeDef = HANGAR_MODES[currentModeIdx] || HANGAR_MODES[0];

  const challenges = [
    { label: 'Eliminar 20 oponentes', cur: inventory.ch.k, max: 20, reward: '300 Moedas', done: inventory.cl[0] },
    { label: 'Jogar 3 partidas', cur: inventory.ch.p, max: 3, reward: '200 Moedas', done: inventory.cl[1] },
    { label: 'Ficar no Top 10', cur: inventory.ch.t, max: 1, reward: '5 Diamantes', done: inventory.cl[2] },
  ];

  const update = (patch: Partial<LoadoutConfig>) => {
    onUiClick();
    onUpdateLoadout({ ...loadout, ...patch });
  };

  const cycleHangarMode = (delta: number) => {
    const nextIdx = (currentModeIdx + delta + HANGAR_MODES.length) % HANGAR_MODES.length;
    const nextMode = HANGAR_MODES[nextIdx];
    const brMap: MapId = loadout.mapId === 'ilha_tropical' ? 'ilha_tropical' : 'bermuda';
    update({
      gameFormat: nextMode.format,
      mapId: nextMode.format === 'br' ? brMap : loadout.mapId || 'bermuda',
    });
  };

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => setFeedbackMsg((cur) => (cur === msg ? null : cur)), 2800);
  };

  const renderRewardIcon = (key: string) => {
    const prefix = key.slice(0, 2);
    const idx = Number(key.slice(2));
    if (prefix === 'hr') return <CharacterAvatarSvg look={HEROES[idx - 1]} baseIndex={loadout.sel} className="w-8 h-11" />;
    if (prefix === 'ws') return <WeaponSvg weaponIndex={loadout.pri} skinIndex={idx} className="w-16 h-6" />;
    if (prefix === 'ps') return <ParachuteSvg skinIndex={idx} className="w-12 h-8" />;
    if (prefix === 'bn') {
      return <BannerPlate bannerIndex={idx} className="w-16 h-4 rounded-sm border border-white/25" />;
    }
    return null;
  };

  return (
    <div className="fixed inset-0 z-20 w-full max-w-full overflow-hidden pointer-events-none flex flex-col justify-between pt-[var(--sat)] pb-[var(--sab)] pl-[var(--sal)] pr-[var(--sar)]">
      {/* Top Bar: Clean Hangar HUD on 'lobby', Navigation Strip on sub-tabs */}
      {activeTab === 'lobby' ? (
        <header className="relative z-20 flex items-start justify-between gap-2 sm:gap-3 px-2.5 sm:px-5 pt-2.5 sm:pt-4 hud-contain">
          {/* Top Left: Compact Player Profile Card */}
          <button
            type="button"
            onClick={() => {
              onUiClick();
              setModeDrawerOpen(false);
              setActiveTab('profile');
            }}
            className="pointer-events-auto flex items-center gap-2.5 bg-[#0f141e]/88 hover:bg-[#162032]/92 border border-white/15 hover:border-amber-400/50 rounded-[10px] px-2.5 sm:px-3.5 py-1.5 text-left transition-colors cursor-pointer shrink-0"
          >
            <div className="w-9 h-9 rounded-md bg-gradient-to-br from-[#f59e0b] to-[#ea580c] flex items-center justify-center font-display font-black text-sm text-white shrink-0 shadow-sm">
              {avatarInitials}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {loadout.vf && (
                  <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-sky-500 text-white text-[9px] font-extrabold uppercase leading-none">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                    CEO
                  </span>
                )}
                {inventory.prem && (
                  <ElitePassEmblemSvg className="w-4 h-4 shrink-0" />
                )}
                <span className={`font-display text-xs sm:text-sm font-extrabold tracking-wide truncate max-w-[110px] sm:max-w-[160px] ${inventory.prem ? 'elite-pass-name' : 'text-white'}`}>
                  {displayNick}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono-num text-slate-300 mt-0.5">
                <span className="text-amber-300 font-bold">NV. {passLevel}</span>
                <span className="inline-flex items-center gap-0.5 text-amber-200">
                  <Coins className="w-3 h-3 text-amber-400" />
                  {inventory.g}
                </span>
                <span className="inline-flex items-center gap-0.5 text-sky-200">
                  <Diamond className="w-3 h-3 text-sky-400" />
                  {inventory.d}
                </span>
              </div>
            </div>
          </button>

          {/* Top Center: Mode Carousel + Quick Classic/Ranked Switch */}
          <div className="pointer-events-auto relative flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1.5 sm:gap-3 bg-[#0f141e]/90 border border-white/15 rounded-[10px] px-2 sm:px-3 py-1.5 shadow-lg">
              <button
                type="button"
                aria-label="Modo anterior"
                onClick={() => cycleHangarMode(-1)}
                className="w-7 h-7 rounded-md bg-white/8 hover:bg-amber-400/20 text-slate-100 hover:text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen((prev) => !prev);
                }}
                className="text-center min-w-[132px] sm:min-w-[192px] px-1 cursor-pointer group"
                title="Clique para escolher mapa e opções da partida"
              >
                <div className="text-[9px] sm:text-[10px] uppercase tracking-[1.2px] text-slate-400 font-semibold leading-none">
                  MODO DE JOGO · {getMapMeta(loadout.mapId).name}
                </div>
                <div className="font-display text-xs sm:text-sm font-extrabold text-slate-50 group-hover:text-amber-300 tracking-wide mt-0.5 truncate transition-colors">
                  {activeModeDef.label}
                </div>
              </button>
              <button
                type="button"
                aria-label="Próximo modo"
                onClick={() => cycleHangarMode(1)}
                className="w-7 h-7 rounded-md bg-white/8 hover:bg-amber-400/20 text-slate-100 hover:text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Compact 1-tap Classic vs Ranked strip */}
            <div className="flex items-center gap-1 bg-[#0f141e]/85 border border-white/12 rounded-md p-0.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => update({ matchMode: 'classic' })}
                className={`px-2.5 py-0.5 rounded transition-colors cursor-pointer ${
                  loadout.matchMode !== 'ranked'
                    ? 'bg-sky-500/25 text-sky-200 border border-sky-400/50'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                CLÁSSICA
              </button>
              <button
                type="button"
                onClick={() => update({ matchMode: 'ranked' })}
                className={`px-2.5 py-0.5 rounded transition-colors cursor-pointer ${
                  loadout.matchMode === 'ranked'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                RANKEADA · {rankInfo.fullLabel}
              </button>
            </div>

            {/* Expandable Mode & Arena Popover (only when user clicks mode title) */}
            {modeDrawerOpen && (
              <div className="absolute top-full mt-2 w-[290px] sm:w-[340px] bg-[#0f141e]/96 border border-white/15 rounded-xl p-3 shadow-2xl space-y-2.5 z-40">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-bold text-amber-300 uppercase tracking-wider">
                    Selecionar Modo &amp; Arena
                  </span>
                  <button
                    type="button"
                    onClick={() => setModeDrawerOpen(false)}
                    className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {HANGAR_MODES.map((m) => {
                    const active = (loadout.gameFormat || 'br') === m.format;
                    return (
                      <button
                        key={m.format}
                        type="button"
                        onClick={() => {
                          const brMap: MapId = loadout.mapId === 'ilha_tropical' ? 'ilha_tropical' : 'bermuda';
                          update({
                            gameFormat: m.format,
                            mapId: m.format === 'br' ? brMap : loadout.mapId || 'bermuda',
                          });
                        }}
                        className={`px-2.5 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/20 border-amber-400 text-white'
                            : 'bg-slate-950/85 border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-[11px] font-bold leading-tight truncate">{m.label}</div>
                        <div className="text-[9px] text-slate-400 truncate mt-0.5">{m.shortMeta}</div>
                      </button>
                    );
                  })}
                </div>

                {!isClashMode && (
                  <div className="pt-2 border-t border-white/10">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Mapa ({activeModeDef.label})
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {MAP_LIST.map((mp) => {
                        const active = loadout.mapId === mp.id;
                        return (
                          <button
                            key={mp.id}
                            type="button"
                            onClick={() => {
                              update({ gameFormat: 'br', mapId: mp.id });
                              setModeDrawerOpen(false);
                            }}
                            className={`px-2 py-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-teal-500/20 border-teal-400 text-white'
                                : 'bg-slate-950/85 border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            <div className="text-[11px] font-bold leading-tight truncate">{mp.name}</div>
                            <div className="text-[9px] text-slate-400 truncate">{mp.badge}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {isClashMode && (
                  <div className="pt-2 border-t border-white/10">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Arena ({activeModeDef.label})
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 max-h-[168px] overflow-y-auto game-scroll">
                      {CLASH_MAP_LIST.map((mp) => {
                        const active = loadout.mapId === mp.id;
                        const activeFmt: GameFormat = isClash1v1 ? 'clash1v1' : isClash2v2 ? 'clash2v2' : 'clash4v4';
                        return (
                          <button
                            key={mp.id}
                            type="button"
                            onClick={() => {
                              update({ gameFormat: activeFmt, mapId: mp.id });
                              setModeDrawerOpen(false);
                            }}
                            className={`px-2 py-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-cyan-500/20 border-cyan-400 text-white'
                                : 'bg-slate-950/85 border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            <div className="text-[11px] font-bold leading-tight truncate">{mp.name}</div>
                            <div className="text-[9px] text-slate-400 truncate">{mp.badge}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                  <span>{activeModeDef.shortMeta}</span>
                  <span className="font-mono-num text-emerald-300 font-semibold">
                    {mpConnected ? `${onlinePlayersCount} online` : 'Offline'}
                    {typeof mpLatencyMs === 'number' ? ` · ${mpLatencyMs}ms` : ''}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Top Right: Live Ping Readout + Compact Hangar Utility Icons */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              title={
                mpConnected
                  ? `Servidor Online · ${onlinePlayersCount} jogadores${typeof mpLatencyMs === 'number' ? ` · Ping ${mpLatencyMs}ms` : ''}`
                  : 'Reconectando ao servidor multiplayer...'
              }
              className="hidden sm:flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-[#0f141e]/88 border border-white/15 font-mono-num text-[11px] font-bold select-none"
            >
              {mpConnected ? (
                <Wifi
                  className={`w-3.5 h-3.5 shrink-0 ${
                    typeof mpLatencyMs === 'number'
                      ? mpLatencyMs <= 75
                        ? 'text-emerald-400'
                        : mpLatencyMs <= 140
                          ? 'text-amber-400'
                          : 'text-rose-400'
                      : 'text-emerald-400'
                  }`}
                />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              )}
              <span
                className={
                  !mpConnected
                    ? 'text-rose-300'
                    : typeof mpLatencyMs === 'number'
                      ? mpLatencyMs <= 75
                        ? 'text-emerald-300'
                        : mpLatencyMs <= 140
                          ? 'text-amber-300'
                          : 'text-rose-300'
                      : 'text-slate-300'
                }
              >
                {mpConnected ? (typeof mpLatencyMs === 'number' ? `${mpLatencyMs}ms` : 'OK') : 'OFF'}
              </span>
            </div>
            {onOpenNotifications && (
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  onOpenNotifications();
                }}
                title="Correio & Notificações"
                className="relative w-9 h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 hover:border-amber-400/50 text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Mail className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center leading-none">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setGraphicsOpen(true);
              }}
              title="Gráficos & FPS"
              className="w-9 h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 hover:border-amber-400/50 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setModeDrawerOpen(false);
                setActiveTab('settings');
              }}
              title="Configurações & Controles"
              className="w-9 h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 hover:border-amber-400/50 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => update({ sd: !loadout.sd })}
              title={loadout.sd ? 'Silenciar áudio' : 'Ativar áudio'}
              className="hidden sm:flex w-9 h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 text-slate-200 hover:text-white items-center justify-center transition-colors cursor-pointer"
            >
              {loadout.sd ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-rose-400" />}
            </button>
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  onToggleFullscreen();
                }}
                title={isFullscreen ? 'Sair da Tela Cheia' : 'Ativar Tela Cheia'}
                className="hidden sm:flex w-9 h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 text-sky-300 hover:text-white items-center justify-center transition-colors cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}
          </div>
        </header>
      ) : (
        <header className="pointer-events-auto w-full min-w-0 flex items-center justify-between gap-2 lg:gap-4 px-3 sm:px-5 py-2.5 bg-[#0a111c]/95 border-b border-white/10">
          <button
            type="button"
            onClick={() => {
              onUiClick();
              onClearPreview?.();
              setActiveTab('lobby');
              onTriggerHeroPose?.();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-400/18 hover:bg-amber-400/30 border border-amber-400/50 text-amber-200 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar ao Hangar</span>
          </button>

          <nav className="flex-1 min-w-0 flex items-center justify-start xl:justify-center gap-1 sm:gap-1.5 overflow-x-auto game-scroll">
            {NAV_TABS.filter((t) => t.id !== 'lobby').map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setActiveTab(t.id);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-3 text-xs font-mono-num font-bold text-slate-100 bg-slate-900/90 border border-white/10 px-3 py-1.5 rounded-md shrink-0">
            <span className="flex items-center gap-1 text-amber-300">
              <Coins className="w-3.5 h-3.5" />
              {inventory.g}
            </span>
            <span className="text-white/20">|</span>
            <span className="flex items-center gap-1 text-sky-300">
              <Diamond className="w-3.5 h-3.5" />
              {inventory.d}
            </span>
          </div>
        </header>
      )}

      <UpdateBanner
        clientVersion={APP_VERSION}
        serverVersion={serverAppVersion}
        onReload={onForceUpdate}
        onUiClick={onUiClick}
      />

      {/* Main Content Area */}
      <div className="relative flex-1 min-h-0 flex items-center justify-between px-2.5 sm:px-5 py-2 overflow-hidden">
        {/* HANGAR LOBBY HUD (Unobstructed 3D Hangar Center, Flex-Aligned Rails Never Collide with Header/Footer) */}
        {activeTab === 'lobby' && (
          <>
            {/* Left Vertical Hangar Navigation Stack */}
            <aside className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2 w-[104px] sm:w-[132px] z-10 hud-contain">
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(false);
                  onTriggerHeroPose?.();
                }}
                className="w-full text-left px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-lg bg-amber-500/20 border border-amber-400/75 shadow-[inset_0_0_12px_rgba(245,158,11,0.16)] text-[#fde68a] font-display text-[11px] sm:text-[13px] font-extrabold tracking-wider transition-colors cursor-pointer"
              >
                LOBBY
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(false);
                  setActiveTab('profile');
                }}
                className="w-full text-left px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-lg bg-[#0f141e]/86 hover:bg-[#1a2234]/94 border border-white/14 hover:border-amber-400/50 text-slate-200 hover:text-amber-200 font-display text-[11px] sm:text-[13px] font-bold tracking-wider transition-colors cursor-pointer"
              >
                INVENTÁRIO
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(false);
                  setActiveTab('armory');
                }}
                className="w-full text-left px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-lg bg-[#0f141e]/86 hover:bg-[#1a2234]/94 border border-white/14 hover:border-amber-400/50 text-slate-200 hover:text-amber-200 font-display text-[11px] sm:text-[13px] font-bold tracking-wider transition-colors cursor-pointer"
              >
                ARMAS
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(false);
                  setActiveTab('shop');
                }}
                className="w-full text-left px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-lg bg-[#0f141e]/86 hover:bg-[#1a2234]/94 border border-white/14 hover:border-amber-400/50 text-slate-200 hover:text-amber-200 font-display text-[11px] sm:text-[13px] font-bold tracking-wider transition-colors cursor-pointer"
              >
                LOJA
              </button>
            </aside>

            {/* Right Compact Quick-Action Rail */}
            <aside className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2 w-[104px] sm:w-[126px] z-10 hud-contain">
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(false);
                  onOpenFriends();
                }}
                className="relative w-full px-3 py-2 sm:py-2.5 rounded-lg bg-[#0f141e]/86 hover:bg-[#1a2234]/94 border border-white/14 hover:border-sky-400/60 text-slate-100 font-display text-[11px] sm:text-[13px] font-bold tracking-wider flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
              >
                <span>AMIGOS</span>
                <span className="font-mono-num text-[11px] text-emerald-300 font-bold">
                  {onlineFriendsCount}
                </span>
                {pendingRequestsCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono-num font-bold leading-none">
                    +{pendingRequestsCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(false);
                  setActiveTab('challenges');
                }}
                className="w-full text-center px-3 py-2 sm:py-2.5 rounded-lg bg-[#0f141e]/86 hover:bg-[#1a2234]/94 border border-white/14 hover:border-amber-400/50 text-slate-100 hover:text-amber-200 font-display text-[11px] sm:text-[13px] font-bold tracking-wider transition-colors cursor-pointer"
              >
                EVENTOS
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(false);
                  setActiveTab('pass');
                }}
                className="w-full text-center px-3 py-2 rounded-lg bg-[#0f141e]/86 hover:bg-[#1a2234]/94 border border-amber-400/35 hover:border-amber-400 text-amber-300 font-display text-[10px] sm:text-xs font-bold tracking-wider transition-colors cursor-pointer"
              >
                PASSE ELITE
              </button>
            </aside>
          </>
        )}

        {/* Drawer Panel for Non-Lobby Tabs */}
        {activeTab !== 'lobby' && (
          <section className="pointer-events-auto mx-auto my-auto w-full max-w-4xl max-h-[calc(100dvh-86px)] bg-[#0b1320]/96 border border-white/15 rounded-xl flex flex-col overflow-hidden overscroll-contain shadow-2xl hud-contain">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <h2 className="font-display text-lg font-bold text-white tracking-wide flex items-center gap-2">
                {activeTab === 'profile' && <><User className="w-5 h-5 text-sky-400" /> Perfil do Jogador</>}
                {activeTab === 'armory' && <><Swords className="w-5 h-5 text-amber-400" /> Armário e Aparência</>}
                {activeTab === 'pass' && <><Crown className="w-5 h-5 text-red-400" /> Passe Elite &amp; Parceria 30 Dias (Nível {passLevel}/30)</>}
                {activeTab === 'challenges' && <><Sparkles className="w-5 h-5 text-sky-400" /> Desafios Diários</>}
                {activeTab === 'shop' && <><ShoppingBag className="w-5 h-5 text-emerald-400" /> Loja Remasterizada · Heróis, Armas &amp; Paraquedas</>}
                {activeTab === 'career' && <><Trophy className="w-5 h-5 text-amber-400" /> Estatísticas de Carreira</>}
                {activeTab === 'settings' && <><Shield className="w-5 h-5 text-sky-400" /> Configurações</>}
              </h2>
              <div className="flex items-center gap-3">
                {feedbackMsg && (
                  <span className="text-xs font-semibold text-amber-300 bg-amber-500/15 border border-amber-400/30 px-2.5 py-1 rounded">
                    {feedbackMsg}
                  </span>
                )}
                <button
                  onClick={() => {
                    onUiClick();
                    onClearPreview?.();
                    setActiveTab('lobby');
                  }}
                  className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Fechar painel"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto game-scroll space-y-6 text-sm text-slate-200">
              {/* PLAYER PROFILE TAB */}
              {activeTab === 'profile' && (
                <PlayerProfile
                  loadout={loadout}
                  inventory={inventory}
                  onStartMatch={onStartMatch}
                  onUiClick={onUiClick}
                />
              )}

              {/* ARMORY TAB */}
              {activeTab === 'armory' && (
                <>
                  {/* Nickname & Verification */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1.5">Apelido em partida</label>
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-slate-400 shrink-0" />
                        <input
                          type="text"
                          maxLength={14}
                          value={loadout.nick}
                          placeholder="Seu nome"
                          onChange={(e) => onUpdateLoadout({ ...loadout, nick: e.target.value.slice(0, 14) })}
                          className="w-full px-3 py-2 rounded-md bg-slate-950 border border-white/15 text-white text-sm focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-slate-400 mb-1.5">
                        Selo Verificado (Exclusivo CEO)
                      </span>
                      {loadout.vf ? (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-sky-500/15 border border-sky-400/50">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-200">
                            <span className="w-4 h-4 rounded-full bg-sky-500 text-white flex items-center justify-center">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                            CEO Verificado ({CEO_EMAIL})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              clearCeoVerification();
                              update({ vf: false });
                              setCeoAuthFeedback('Selo CEO desativado.');
                            }}
                            className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-white/15 text-[11px] font-semibold text-slate-200 cursor-pointer"
                          >
                            Sair
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex gap-2">
                            <input
                              type="email"
                              value={ceoEmailInput}
                              onChange={(e) => {
                                setCeoEmailInput(e.target.value);
                                if (ceoAuthFeedback) setCeoAuthFeedback(null);
                              }}
                              placeholder="E-mail oficial do CEO"
                              className="flex-1 min-w-0 px-3 py-2 rounded-md bg-slate-950 border border-white/15 text-white text-xs focus:outline-none focus:border-sky-400"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                onUiClick();
                                const ok = verifyCeoIdentity(ceoEmailInput);
                                if (ok) {
                                  update({ vf: true });
                                  setCeoEmailInput('');
                                  setCeoAuthFeedback('Selo Verificado do CEO ativado.');
                                } else {
                                  setCeoAuthFeedback('Acesso restrito: apenas o e-mail do CEO pode ativar.');
                                }
                              }}
                              className="px-3 py-2 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer"
                            >
                              Autenticar CEO
                            </button>
                          </div>
                          {ceoAuthFeedback && (
                            <p className="text-[11px] text-amber-300">{ceoAuthFeedback}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Base Character */}
                  <div>
                    <div className="text-xs font-semibold text-slate-400 mb-2">Personagem Base</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {BASE_CHARACTERS.map((c, i) => (
                        <button
                          key={c.n}
                          onClick={() => update({ sel: i })}
                          className={`flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            loadout.sel === i
                              ? 'bg-amber-400/15 border-amber-400 text-white'
                              : 'bg-slate-950/70 border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <CharacterAvatarSvg look={c} baseIndex={i} className="w-7 h-10 shrink-0" />
                          <span className="font-semibold text-xs">{c.n}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 10 Rigged 3D GLB Heroes */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                        Heróis 3D em GLB (10 Personagens Rigados &amp; Animados)
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-emerald-200">
                        Correr · Pular · Curar · Lootear · Atirar
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                      {HEROES.map((h, i) => {
                        const heroIdx = i + 1;
                        const key = `hr${heroIdx}`;
                        const owned = heroIdx === 1 || inventory.own.includes(key);
                        const selected = (loadout.hr || 1) === heroIdx;
                        const isSpecialTier = heroIdx >= 7;
                        return (
                          <button
                            key={key}
                            onClick={() => (owned ? update({ hr: heroIdx, ou: 0, an: 0 }) : setActiveTab('shop'))}
                            className={`relative overflow-hidden flex items-center gap-2.5 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'bg-amber-400/20 border-amber-400 text-white'
                                : isSpecialTier
                                  ? 'bg-slate-950/90 border-sky-400/40 text-slate-200 hover:border-amber-400/70'
                                  : 'bg-slate-950/75 border-white/15 text-slate-200 hover:border-white/35'
                            } ${!owned ? 'opacity-65' : ''}`}
                          >
                            {isSpecialTier && <WarBannerEffect variant="elite" className="opacity-55" />}
                            <CharacterAvatarSvg look={h} baseIndex={loadout.sel} className="relative z-10 w-8 h-11 shrink-0" />
                            <div className="relative z-10 min-w-0">
                              <div className="text-xs font-bold truncate flex items-center gap-1">
                                {!owned && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                                {h.n}
                              </div>
                              <div className="text-[10px] text-amber-300/90 truncate">{h.subtitle || 'Herói 3D GLB'}</div>
                              <div className="text-[10px] text-slate-300 truncate">{h.ab}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Weapons & Skins */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs font-semibold text-slate-400 mb-2">
                        Arma Principal (Fuzis, SMGs &amp; Snipers · Alto Dano com Banner Animado)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {[0, 1, 2, 3, 7, 8, 9, 13, 16, 17, 6, 11, 15].map((id) => {
                          const highDmg = isHighDamageWeapon(id);
                          return (
                            <button
                              key={id}
                              onClick={() => update({ pri: id })}
                              className={`relative overflow-hidden flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-md border text-xs font-semibold cursor-pointer ${
                                loadout.pri === id
                                  ? 'bg-amber-400/15 border-amber-400 text-white'
                                  : highDmg
                                    ? 'bg-slate-950 border-orange-400/45 text-slate-100'
                                    : 'bg-slate-950 border-white/10 text-slate-300'
                              }`}
                            >
                              {highDmg && <WarBannerEffect variant="high_dmg" className="opacity-70" />}
                              <div className="relative z-10 min-w-0 text-left">
                                <div className="truncate">{WEAPONS[id].n}</div>
                                <div className={`text-[9px] font-mono-num ${highDmg ? 'text-amber-300 font-bold' : 'text-slate-400'}`}>
                                  {WEAPONS[id].dmg} dano{highDmg ? ' · ELITE' : ''}
                                </div>
                              </div>
                              <WeaponSvg weaponIndex={id} skinIndex={loadout.ws} className="relative z-10 w-11 h-5 shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-slate-400 mb-2">Arma Secundária &amp; Acessórios</div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
                        {SECONDARY_WEAPON_IDS.map((wId, secIdx) => {
                          const w = WEAPONS[wId];
                          const highDmg = isHighDamageWeapon(wId);
                          return (
                            <button
                              key={w.id}
                              onClick={() => update({ sec: secIdx })}
                              className={`relative overflow-hidden flex flex-col items-center justify-between gap-1 px-2 py-2 rounded-md border text-xs font-semibold cursor-pointer ${
                                loadout.sec === secIdx
                                  ? 'bg-amber-400/15 border-amber-400 text-white'
                                  : highDmg
                                    ? 'bg-slate-950 border-orange-400/45 text-slate-100'
                                    : 'bg-slate-950 border-white/10 text-slate-300'
                              }`}
                            >
                              {highDmg && <WarBannerEffect variant="high_dmg" className="opacity-65" />}
                              <WeaponSvg weaponIndex={w.id} skinIndex={loadout.ws} className="relative z-10 w-12 h-5" />
                              <span className="relative z-10 truncate">{w.n}</span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(['Padrão', 'Mira 4x', 'Mira 8x'] as const).map((label, scIdx) => (
                          <button
                            key={label}
                            onClick={() => update({ sc: scIdx as 0 | 1 | 2 })}
                            className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                              loadout.sc === scIdx
                                ? 'bg-sky-400/20 border-sky-400 text-sky-200'
                                : 'bg-slate-950 border-white/10 text-slate-300'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                        <div className="px-2.5 py-1.5 rounded-md border border-emerald-400/30 bg-emerald-500/10 text-xs font-semibold text-emerald-200">
                          Silenciador: Saque em Partida [N]
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Weapon Skins & Evo HDR Stage Simulator */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-400">
                        Skin da Arma · Evolução HDR em Partida (abates elevam a arma de Nv.1 até Nv.7)
                      </div>
                      {WEAPON_SKINS[loadout.ws]?.isEvo && (
                        <div className="flex items-center gap-1 bg-slate-950/90 border border-amber-400/40 rounded-md px-2 py-1">
                          <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider mr-1">
                            Testar Evo HDR
                          </span>
                          {[1, 3, 5, 7].map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => {
                                onUiClick();
                                setEvoPreviewLevel(lvl);
                                onPreviewEvoWeapon?.(loadout.ws, lvl);
                                showToast(`Prévia 3D HDR: ${WEAPON_SKINS[loadout.ws]?.n} · Nv.${lvl}`);
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono-num font-bold cursor-pointer transition-colors ${
                                evoPreviewLevel === lvl
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-slate-900 text-slate-300 hover:text-white'
                              }`}
                            >
                              Nv.{lvl}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {WEAPON_SKINS.map((ws, i) => {
                        const owned = inventory.own.includes(`ws${i}`);
                        const hasFx = Boolean(ws.effectType || ws.isGlowing);
                        const isEvo = Boolean(ws.isEvo);
                        const isEliteSkin = i >= 13;
                        return (
                          <button
                            key={ws.n}
                            onClick={() => {
                              if (owned) {
                                update({ ws: i });
                                if (isEvo || hasFx) {
                                  onPreviewEvoWeapon?.(i, isEvo ? evoPreviewLevel : 7);
                                }
                              } else {
                                onUiClick();
                                onPreviewEvoWeapon?.(i, 7);
                                setShopSection('evo_weapons');
                                setActiveTab('shop');
                              }
                            }}
                            className={`relative overflow-hidden flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                              isEvo ? 'mhp-evo-sheen' : ''
                            } ${
                              loadout.ws === i
                                ? 'bg-amber-400/15 border-amber-400 text-white'
                                : isEvo
                                  ? 'bg-slate-950 border-amber-400/55 text-amber-50'
                                  : ws.effectType
                                    ? 'bg-slate-950 border-amber-400/35 text-slate-100'
                                    : hasFx
                                      ? 'bg-slate-950 border-sky-400/35 text-slate-200'
                                      : 'bg-slate-950 border-white/10 text-slate-300'
                            } ${!owned ? 'opacity-70' : ''}`}
                          >
                            {(hasFx || isEliteSkin) && (
                              <WarBannerEffect variant={isEliteSkin ? 'elite' : 'high_dmg'} className="opacity-65" />
                            )}
                            {!owned && <Lock className="relative z-10 w-3 h-3 text-amber-400" />}
                            <WeaponSvg weaponIndex={loadout.pri} skinIndex={i} className="relative z-10 w-11 h-5" />
                            <span className="relative z-10">{ws.n}</span>
                            {hasFx && (
                              <span
                                className={`relative z-10 text-[9px] font-mono-num font-bold uppercase ${
                                  isEvo ? 'text-amber-300' : 'text-sky-300'
                                }`}
                              >
                                · {ws.effectLabel || 'HDR'}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-400 mb-2">Skin do Paraquedas (Salto da Aeronave Tática)</div>
                    <div className="flex flex-wrap gap-2">
                      {PARACHUTE_SKINS.map((ps, i) => {
                        const owned = inventory.own.includes(`ps${i}`);
                        return (
                          <button
                            key={ps.n}
                            onClick={() => (owned ? update({ parachuteSkin: i }) : setActiveTab('shop'))}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                              loadout.parachuteSkin === i
                                ? 'bg-amber-400/15 border-amber-400 text-white'
                                : 'bg-slate-950 border-white/10 text-slate-300'
                            } ${!owned ? 'opacity-60' : ''}`}
                          >
                            {!owned && <Lock className="w-3 h-3 text-amber-400" />}
                            <ParachuteSvg skinIndex={i} className="w-7 h-5" />
                            <span>{ps.n}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-400 mb-2">
                      Banner do Perfil, Banners de Guerra &amp; Modelos Mestre / Desafiante
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {BANNERS.map((b, i) => {
                        const owned = inventory.own.includes(`bn${i}`);
                        return (
                          <button
                            key={b.n}
                            onClick={() => (owned ? update({ bn: i }) : setActiveTab('shop'))}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                              loadout.bn === i
                                ? 'bg-amber-400/15 border-amber-400 text-white'
                                : b.seasonBadge
                                  ? 'bg-slate-950 border-amber-400/50 text-amber-100'
                                  : b.warTheme
                                    ? 'bg-slate-950 border-orange-400/40 text-slate-100'
                                    : 'bg-slate-950 border-white/10 text-slate-300'
                            } ${!owned ? 'opacity-65' : ''}`}
                          >
                            {!owned && <Lock className="w-3 h-3 text-amber-400" />}
                            <BannerPlate bannerIndex={i} className="w-14 h-5 rounded-sm border border-white/25 shrink-0" />
                            <span>{b.n}</span>
                            {b.seasonBadge ? (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400/60 text-amber-200 uppercase">
                                {b.seasonBadge}
                              </span>
                            ) : b.warTheme ? (
                              <span className="text-[9px] px-1 py-0.5 rounded bg-red-600/30 border border-amber-400/50 text-amber-200 uppercase">
                                Guerra
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Time & Weather */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs font-semibold text-slate-400 mb-2">Horário da Ilha</div>
                      <div className="flex flex-wrap gap-1.5">
                        {TIME_PRESETS.map(([name], i) => (
                          <button
                            key={name}
                            onClick={() => update({ tm: i })}
                            className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                              loadout.tm === i
                                ? 'bg-amber-400/15 border-amber-400 text-white'
                                : 'bg-slate-950 border-white/10 text-slate-300'
                            }`}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-semibold text-slate-400">Clima Inicial</span>
                        <button
                          onClick={() => update({ dynamicWeather: !loadout.dynamicWeather })}
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${
                            loadout.dynamicWeather
                              ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                              : 'bg-slate-950 border-white/10 text-slate-400'
                          }`}
                        >
                          Ciclo Dinâmico: {loadout.dynamicWeather ? 'Ligado' : 'Desligado'}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {WEATHER_PRESETS.map((name, i) => (
                          <button
                            key={name}
                            onClick={() => update({ wx: i })}
                            className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                              loadout.wx === i
                                ? 'bg-amber-400/15 border-amber-400 text-white'
                                : 'bg-slate-950 border-white/10 text-slate-300'
                            }`}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* PASS TAB: Passe Tático Elite (com Emblema) + Passe de Parceria Aleatória (30 Dias) */}
              {activeTab === 'pass' && (
                <div className="space-y-4">
                  {/* Pass Switcher: Elite Pass vs 30-Day Random Partnership Pass */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setPassSubTab('elite');
                      }}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        passSubTab === 'elite'
                          ? 'bg-gradient-to-r from-red-600 to-amber-500 text-white shadow-lg'
                          : 'bg-slate-950/85 border border-white/15 text-slate-300 hover:text-white'
                      }`}
                    >
                      <ElitePassEmblemSvg className="w-4 h-4 shrink-0" />
                      <span>Passe Elite · Emblema + 30 Níveis</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setPassSubTab('partnership');
                      }}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        passSubTab === 'partnership'
                          ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-lg'
                          : 'bg-slate-950/85 border border-sky-400/35 text-sky-200 hover:text-white'
                      }`}
                    >
                      <PartnershipLogoSvg
                        variant={partnerDef.logoVariant}
                        accentHex={partnerDef.accentHex}
                        secondaryHex={partnerDef.secondaryHex}
                        className="w-4 h-4 shrink-0"
                      />
                      <span>Passe Parceria: {partnerDef.brandName}</span>
                      <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-black/35 border border-white/20">
                        {partnerCountdown}
                      </span>
                    </button>
                  </div>

                  {passSubTab === 'elite' && (
                    <>
                      <div className="mhp-evo-sheen rounded-xl border border-amber-400/45 bg-gradient-to-r from-[#240a12] via-[#101829] to-[#0a1426] p-4 shadow-xl space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3.5">
                            <div className="w-14 h-14 rounded-xl bg-slate-950/90 border border-amber-400/50 flex items-center justify-center shrink-0 shadow-[0_0_18px_rgba(251,191,36,0.28)]">
                              <ElitePassEmblemSvg className="w-11 h-11" />
                            </div>
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                                <Crown className="w-3.5 h-3.5 text-amber-300" />
                                <span>Passe Tático Elite · Emblema Oficial Exclusivo</span>
                              </div>
                              <div className="font-display text-lg font-bold text-white">
                                Nível <span className="font-mono-num text-amber-300">{passLevel}/30</span> ·{' '}
                                <span className="font-mono-num text-sky-300">{xpIntoLevel}/100 XP</span>
                              </div>
                              <div className="text-xs text-slate-300">
                                Ao comprar você recebe imediatamente o{' '}
                                <span className="text-amber-300 font-bold">Emblema Oficial do Passe</span> no Lobby, Perfil e Kill Feed +{' '}
                                <span className="elite-pass-name font-bold">Nome Carmesim Luminoso</span>.
                              </div>
                            </div>
                          </div>
                          {inventory.prem ? (
                            <div className="flex flex-col items-end gap-1">
                              <span className="flex items-center gap-1.5 text-xs font-bold bg-red-600/25 border border-red-400/60 px-3.5 py-1.5 rounded-md">
                                <ElitePassEmblemSvg className="w-4 h-4 shrink-0" />
                                <span className="elite-pass-name">Passe Elite + Emblema Ativos</span>
                              </span>
                              <span className="text-[11px] text-emerald-300 font-semibold">
                                Emblema equipado no seu perfil, lobby e abates
                              </span>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                onUiClick();
                                const res = onBuyPremiumPass();
                                showToast(res.message);
                              }}
                              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 text-white text-xs font-bold shadow-lg cursor-pointer whitespace-nowrap"
                            >
                              <Award className="w-4 h-4" /> Comprar Passe + Emblema · 200 Dimas
                            </button>
                          )}
                        </div>

                        {/* Season Pass Progress Bar */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-300">
                            <span>Progresso da Temporada ({Math.min(100, Math.round((passLevel / 30) * 100))}%)</span>
                            <span>Próximo marco: Nv.{Math.min(30, passLevel + 1)}</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-950/90 overflow-hidden border border-white/10">
                            <div
                              className="h-full bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 transition-all duration-300"
                              style={{ width: `${Math.min(100, ((passLevel - 1 + xpIntoLevel / 100) / 30) * 100)}%` }}
                            />
                          </div>
                        </div>

                        {/* Interactive Highlight Milestones (Live 3D HDR Preview) */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                          {[
                            { lvl: 15, key: 'hr8', tag: 'Nv.15 · Herói 3D GLB' },
                            { lvl: 25, key: 'ws30', tag: 'Nv.25 · Evo HDR Solar' },
                            { lvl: 29, key: 'ws31', tag: 'Nv.29 · Evo HDR Quântico' },
                            { lvl: 30, key: 'hr10', tag: 'Nv.30 · Herói Supremo' },
                          ].map((m) => {
                            const isHero = m.key.startsWith('hr');
                            const idx = Number(m.key.slice(2));
                            return (
                              <button
                                key={m.key}
                                type="button"
                                onClick={() => {
                                  onUiClick();
                                  if (isHero) {
                                    onPreviewHero?.(idx);
                                    showToast(`Prévia 3D HDR: ${itemDisplayName(m.key)}`);
                                  } else {
                                    onPreviewEvoWeapon?.(idx, 7);
                                    showToast(`Prévia Evo Nv.7 HDR: ${itemDisplayName(m.key)}`);
                                  }
                                }}
                                className="flex items-center gap-2 p-2 rounded-lg bg-slate-950/80 border border-amber-400/30 hover:border-amber-400 text-left transition-colors cursor-pointer"
                              >
                                <div className="shrink-0">{renderRewardIcon(m.key)}</div>
                                <div className="min-w-0">
                                  <div className="text-[10px] font-mono-num font-bold text-amber-300">{m.tag}</div>
                                  <div className="text-[11px] font-bold text-white truncate">{itemDisplayName(m.key)}</div>
                                  <div className="text-[10px] text-sky-300">Ver em 3D HDR</div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {Array.from({ length: 30 }, (_, idx) => idx + 1).map((lvl) => {
                          const freeKey = PASS_FREE[lvl];
                          const premKey = PASS_PREMIUM[lvl];
                          const freeInfo = freeKey ? parsePassReward(freeKey) : null;
                          const premInfo = premKey ? parsePassReward(premKey) : null;
                          const unlocked = passLevel >= lvl;
                          const previewPassItem = (key: string) => {
                            if (key.startsWith('hr')) {
                              onUiClick();
                              onPreviewHero?.(Number(key.slice(2)));
                              showToast(`Prévia 3D HDR: ${itemDisplayName(key)}`);
                            } else if (key.startsWith('ws')) {
                              onUiClick();
                              onPreviewEvoWeapon?.(Number(key.slice(2)), 7);
                              showToast(`Prévia Arma HDR: ${itemDisplayName(key)}`);
                            }
                          };
                          return (
                            <div
                              key={lvl}
                              className={`rounded-lg border p-2.5 flex flex-col gap-2 ${
                                unlocked ? 'bg-amber-400/10 border-amber-400/50' : 'bg-slate-950/75 border-white/10'
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs font-bold">
                                <span className="font-mono-num text-white">Nv {lvl}</span>
                                {unlocked ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Lock className="w-3.5 h-3.5 text-slate-500" />}
                              </div>

                              {/* Trilha Tática (Grátis) */}
                              <div
                                onClick={() => freeInfo?.kind === 'item' && previewPassItem(freeInfo.itemKey)}
                                className={`flex flex-col items-center justify-center min-h-[60px] bg-slate-900/75 rounded p-1.5 border border-white/5 ${
                                  freeInfo?.kind === 'item' && (freeInfo.itemKey.startsWith('hr') || freeInfo.itemKey.startsWith('ws'))
                                    ? 'cursor-pointer hover:border-sky-400/50 transition-colors'
                                    : ''
                                }`}
                              >
                                <span className="text-[9px] uppercase tracking-wider text-sky-300/80 mb-0.5">Trilha Tática</span>
                                {freeInfo ? (
                                  freeInfo.kind === 'item' ? (
                                    <>
                                      {renderRewardIcon(freeInfo.itemKey)}
                                      <span className="text-[10px] text-slate-200 mt-1 text-center truncate w-full">
                                        {freeInfo.label}
                                      </span>
                                    </>
                                  ) : (
                                    <span
                                      className={`text-xs font-mono-num font-bold my-auto ${
                                        freeInfo.kind === 'diamonds' ? 'text-sky-300' : 'text-amber-300'
                                      }`}
                                    >
                                      {freeInfo.label}
                                    </span>
                                  )
                                ) : (
                                  <span className="text-xs font-mono-num text-amber-300">+50 Ouro</span>
                                )}
                              </div>

                              {/* Trilha Elite Pro */}
                              <div
                                onClick={() => premInfo?.kind === 'item' && previewPassItem(premInfo.itemKey)}
                                className={`flex flex-col items-center justify-center min-h-[64px] rounded p-1.5 border border-dashed ${
                                  inventory.prem
                                    ? 'bg-red-950/35 border-red-400/50'
                                    : 'bg-slate-950/70 border-red-500/25 opacity-80'
                                } ${
                                  premInfo?.kind === 'item' && (premInfo.itemKey.startsWith('hr') || premInfo.itemKey.startsWith('ws'))
                                    ? 'cursor-pointer hover:border-amber-400/70 transition-colors'
                                    : ''
                                }`}
                              >
                                <span className="text-[9px] uppercase tracking-wider text-rose-300/90 mb-0.5">Elite Pro</span>
                                {premInfo ? (
                                  premInfo.kind === 'item' ? (
                                    <>
                                      {renderRewardIcon(premInfo.itemKey)}
                                      <span className="text-[10px] text-amber-200 font-semibold mt-1 text-center truncate w-full">
                                        {premInfo.label}
                                      </span>
                                    </>
                                  ) : (
                                    <span
                                      className={`text-xs font-mono-num font-bold my-auto ${
                                        premInfo.kind === 'diamonds' ? 'text-sky-300' : 'text-amber-300'
                                      }`}
                                    >
                                      {premInfo.label}
                                    </span>
                                  )
                                ) : (
                                  <span className="text-xs text-slate-500">—</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {/* 30-DAY RANDOM PARTNERSHIP PASS VIEW */}
                  {passSubTab === 'partnership' && (
                    <div className="space-y-4">
                      <div
                        className="rounded-xl border p-4 shadow-xl space-y-3.5"
                        style={{
                          background: partnerDef.gradientCss,
                          borderColor: `${partnerDef.accentHex}88`,
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3.5">
                            <div className="w-16 h-16 rounded-xl bg-slate-950/85 border border-white/20 flex items-center justify-center shrink-0 shadow-lg">
                              <PartnershipLogoSvg
                                variant={partnerDef.logoVariant}
                                accentHex={partnerDef.accentHex}
                                secondaryHex={partnerDef.secondaryHex}
                                className="w-14 h-14"
                              />
                            </div>
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className="text-[11px] font-bold uppercase tracking-[0.2em]"
                                  style={{ color: partnerDef.accentHex }}
                                >
                                  {partnerDef.brandName}
                                </span>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-950/85 border border-white/20 font-mono-num text-[10px] font-bold text-amber-300">
                                  <Clock className="w-3 h-3" />
                                  Expira em {partnerCountdown}
                                </span>
                              </div>
                              <h3 className="font-display text-lg font-bold text-white">
                                {partnerDef.passTitle}
                              </h3>
                              <p className="text-xs text-slate-200/90 max-w-xl">
                                {partnerDef.tagline}. Ciclo exclusivo de 30 dias — ao expirar, o passe gira automaticamente para uma nova parceria aleatória.
                              </p>
                            </div>
                          </div>

                          {activePartnership.owned ? (
                            <div className="flex flex-col items-end gap-1">
                              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500/25 border border-emerald-400 text-emerald-200 text-xs font-bold">
                                <Check className="w-4 h-4" /> Passe Parceria Ativo
                              </span>
                              <span className="text-[11px] font-mono-num text-slate-200">
                                Seu XP atual: {inventory.xp} XP
                              </span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onUiClick();
                                if (onBuyPartnershipPass) {
                                  const res = onBuyPartnershipPass();
                                  showToast(res.message);
                                }
                              }}
                              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shadow-lg cursor-pointer whitespace-nowrap"
                            >
                              <Diamond className="w-4 h-4" />
                              Ativar Parceria · {partnerDef.priceDiamonds} Dimas
                            </button>
                          )}
                        </div>

                        {/* Featured Partnership Showcase (Realistic Weapon, Hero 3D, Realistic Parachute) */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {[
                            {
                              tag: 'Arma Realista Destaque',
                              key: partnerDef.featuredWeaponSkinKey,
                            },
                            {
                              tag: 'Personagem 3D Parceria',
                              key: partnerDef.featuredHeroKey,
                            },
                            {
                              tag: 'Paraquedas Real Parceria',
                              key: partnerDef.featuredParachuteKey,
                            },
                          ].map((feat) => (
                            <button
                              key={feat.key}
                              type="button"
                              onClick={() => {
                                onUiClick();
                                if (feat.key.startsWith('hr')) {
                                  onPreviewHero?.(Number(feat.key.slice(2)));
                                  showToast(`Prévia 3D: ${itemDisplayName(feat.key)}`);
                                } else if (feat.key.startsWith('ws')) {
                                  onPreviewEvoWeapon?.(Number(feat.key.slice(2)), 1);
                                  showToast(`Prévia Arma Realista: ${itemDisplayName(feat.key)}`);
                                } else {
                                  showToast(`Paraquedas Parceria: ${itemDisplayName(feat.key)}`);
                                }
                              }}
                              className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-950/80 border border-white/15 hover:border-amber-400/70 text-left cursor-pointer transition-colors"
                            >
                              <div className="shrink-0">{renderRewardIcon(feat.key)}</div>
                              <div className="min-w-0">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                  {feat.tag}
                                </div>
                                <div className="text-xs font-bold text-white truncate">
                                  {itemDisplayName(feat.key)}
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 10-Tier Partnership Reward Track */}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {partnerDef.rewards.map((tier) => {
                          const xpMet = inventory.xp >= tier.xpRequired;
                          const claimed = activePartnership.claimedTiers.includes(tier.tier);
                          const canClaim =
                            xpMet && !claimed && (!tier.premiumOnly || activePartnership.owned);
                          const parsed = parsePassReward(tier.rewardKey);
                          return (
                            <div
                              key={tier.tier}
                              className={`rounded-lg border p-2.5 flex flex-col gap-2 ${
                                claimed
                                  ? 'bg-emerald-500/12 border-emerald-400/50'
                                  : canClaim
                                    ? 'bg-amber-400/15 border-amber-400'
                                    : 'bg-slate-950/80 border-white/10'
                              }`}
                            >
                              <div className="flex items-center justify-between text-[11px] font-bold">
                                <span className="font-mono-num text-white">Marco {tier.tier}</span>
                                <span
                                  className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-bold ${
                                    tier.premiumOnly
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                                      : 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                                  }`}
                                >
                                  {tier.premiumOnly ? 'Parceria' : 'Grátis'}
                                </span>
                              </div>

                              <div
                                onClick={() => {
                                  if (parsed.kind === 'item') {
                                    if (parsed.itemKey.startsWith('hr')) {
                                      onUiClick();
                                      onPreviewHero?.(Number(parsed.itemKey.slice(2)));
                                    } else if (parsed.itemKey.startsWith('ws')) {
                                      onUiClick();
                                      onPreviewEvoWeapon?.(Number(parsed.itemKey.slice(2)), 1);
                                    }
                                  }
                                }}
                                className="flex flex-col items-center justify-center min-h-[68px] rounded bg-slate-900/75 border border-white/5 p-1.5 cursor-pointer"
                              >
                                {parsed.kind === 'item' ? (
                                  renderRewardIcon(parsed.itemKey)
                                ) : (
                                  <span
                                    className={`text-sm font-mono-num font-bold ${
                                      parsed.kind === 'diamonds' ? 'text-sky-300' : 'text-amber-300'
                                    }`}
                                  >
                                    {parsed.label}
                                  </span>
                                )}
                                <span className="text-[10px] text-slate-200 text-center mt-1 line-clamp-2">
                                  {tier.label}
                                </span>
                              </div>

                              <div className="mt-auto space-y-1">
                                <div className="text-[10px] font-mono-num text-slate-400 text-center">
                                  {tier.xpRequired} XP
                                </div>
                                {claimed ? (
                                  <div className="w-full py-1 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[11px] font-bold text-center">
                                    Resgatado
                                  </div>
                                ) : canClaim ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onUiClick();
                                      if (onClaimPartnershipTier) {
                                        const res = onClaimPartnershipTier(tier.tier);
                                        showToast(res.message);
                                      }
                                    }}
                                    className="w-full py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold cursor-pointer"
                                  >
                                    Resgatar
                                  </button>
                                ) : (
                                  <div className="w-full py-1 rounded bg-slate-900/80 border border-white/10 text-slate-500 text-[10px] font-bold text-center flex items-center justify-center gap-1">
                                    <Lock className="w-3 h-3" />
                                    {!xpMet ? `${tier.xpRequired} XP` : 'Passe Parceria'}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CHALLENGES TAB */}
              {activeTab === 'challenges' && (
                <div className="space-y-3">
                  {challenges.map((c, idx) => (
                    <div key={idx} className="bg-slate-950/70 border border-white/10 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-semibold text-white">{c.label}</span>
                        <span className="text-xs font-mono-num text-amber-300">
                          Recompensa: {c.reward} {c.done ? '· Concluído' : ''}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className={`h-full ${c.done ? 'bg-emerald-400' : 'bg-sky-400'}`}
                          style={{ width: `${Math.min(100, (c.cur / c.max) * 100)}%` }}
                        />
                      </div>
                      <div className="text-xs text-slate-400 font-mono-num mt-1.5">
                        {Math.min(c.cur, c.max)} / {c.max}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* SHOP TAB: Loja de Dimas · Heróis 3D GLB + Arsenal Evolutivo HDR */}
              {activeTab === 'shop' && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-sky-400/35 bg-gradient-to-br from-[#0e192a] via-[#111827] to-[#0a1220] p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300 mb-1">
                          Loja de Dimas · Unity HDRP Showcase
                        </div>
                        <h3 className="font-display text-lg font-bold text-white">
                          {shopSection === 'heroes'
                            ? '10 Heróis em 3D (GLB) com Texturas HDRP'
                            : shopSection === 'evo_weapons'
                              ? 'Arsenal Evolutivo HDR · Skins Evo (Nv.1 → Nv.7)'
                              : shopSection === 'realistic_weapons'
                                ? 'Arsenal Militar Realista · Acabamentos Reais'
                                : 'Paraquedas Táticos Reais · 7 Células Ram-Air'}
                        </h3>
                        <p className="text-xs text-slate-300">
                          {shopSection === 'heroes'
                            ? 'Rig 3D GLB completo com texturas avançadas 1024px e animações realistas de caminhada, corrida e salto.'
                            : shopSection === 'evo_weapons'
                              ? 'Armas evolutivas com cristais 3D, anéis de plasma e Bloom HDR que evoluem a cada abate na partida.'
                              : shopSection === 'realistic_weapons'
                                ? 'Pinturas militares reais em Nogueira, Multicam Selva, Cerakote FDE, Ghillie, Aço Damasco e Cromo 24K.'
                                : '13 paraquedas táticos reais com velame curvo de 7 células em nylon ripstop e insígnias militares.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-3 text-xs font-mono-num font-bold bg-slate-950/90 border border-white/10 px-3 py-1.5 rounded-md">
                          <span className="flex items-center gap-1 text-amber-300">
                            <Coins className="w-3.5 h-3.5" /> {inventory.g}
                          </span>
                          <span className="text-white/20">|</span>
                          <span className="flex items-center gap-1 text-sky-300">
                            <Diamond className="w-3.5 h-3.5" /> {inventory.d}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onUiClick();
                            onClearPreview?.();
                            setActiveTab('armory');
                          }}
                          className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                        >
                          Armário
                        </button>
                      </div>
                    </div>

                    {/* Store Category Switcher */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onUiClick();
                            setShopSection('heroes');
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                            shopSection === 'heroes'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-950/85 border border-white/10 text-slate-300 hover:text-white'
                          }`}
                        >
                          Heróis 3D ({HEROES.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUiClick();
                            setShopSection('realistic_weapons');
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                            shopSection === 'realistic_weapons'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-950/85 border border-emerald-400/35 text-emerald-200 hover:text-white'
                          }`}
                        >
                          Armas Realistas ({REALISTIC_WEAPON_SKIN_INDICES.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUiClick();
                            setShopSection('parachutes');
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                            shopSection === 'parachutes'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-950/85 border border-sky-400/35 text-sky-200 hover:text-white'
                          }`}
                        >
                          Paraquedas Reais ({PARACHUTE_SKINS.length - 1})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUiClick();
                            setShopSection('evo_weapons');
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                            shopSection === 'evo_weapons'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-950/85 border border-amber-400/35 text-amber-200 hover:text-white'
                          }`}
                        >
                          Armas Evo HDR ({WEAPON_SKINS.filter((s) => s.isEvo).length})
                        </button>
                      </div>

                      {shopSection === 'evo_weapons' && (
                        <div className="flex items-center gap-1 bg-slate-950/90 border border-amber-400/35 rounded-md px-2 py-1">
                          <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider mr-1">
                            Nível Evo 3D
                          </span>
                          {[1, 3, 5, 7].map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => {
                                onUiClick();
                                setEvoPreviewLevel(lvl);
                                onPreviewEvoWeapon?.(null, lvl);
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono-num font-bold cursor-pointer transition-colors ${
                                evoPreviewLevel === lvl
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-slate-900 text-slate-300 hover:text-white'
                              }`}
                            >
                              Nv.{lvl}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Section 1: 10 3D GLB Heroes */}
                    {shopSection === 'heroes' && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                        {HEROES.map((h, i) => {
                          const heroIdx = i + 1;
                          const key = `hr${heroIdx}`;
                          const price = SHOP_CATALOG[key];
                          const isStarter = heroIdx === 1;
                          const owned = isStarter || inventory.own.includes(key);
                          const equipped = (loadout.hr || 1) === heroIdx;
                          const isEliteTier = heroIdx >= 7;
                          return (
                            <div
                              key={key}
                              className={`relative overflow-hidden rounded-lg border p-3 flex flex-col items-center text-center gap-2 transition-colors ${
                                equipped
                                  ? 'bg-slate-950/95 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.2)]'
                                  : owned
                                    ? 'bg-slate-950/90 border-emerald-400/45'
                                    : isEliteTier
                                      ? 'bg-slate-950/85 border-sky-400/40 hover:border-amber-400/70'
                                      : 'bg-slate-950/85 border-white/15 hover:border-amber-400/70'
                              }`}
                            >
                              {isEliteTier && <WarBannerEffect variant="elite" className="opacity-65" />}
                              <div className="relative z-10 w-full flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                                <span className="text-sky-300">GLB HDR</span>
                                <span className="text-amber-300">
                                  {isStarter ? 'Inicial' : h.arm ? `+${h.arm} ARM` : h.spd ? 'Ágil' : 'Elite'}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onUiClick();
                                  onPreviewHero?.(heroIdx);
                                  showToast(`Prévia 3D HDR: ${h.n}`);
                                }}
                                title="Visualizar herói no palco 3D HDR"
                                className="relative z-10 h-16 flex items-center justify-center cursor-pointer hover:scale-105 transition-transform"
                              >
                                <CharacterAvatarSvg look={h} baseIndex={loadout.sel} className="w-11 h-16" />
                              </button>
                              <div className="relative z-10 min-w-0 w-full">
                                <div className="text-xs font-bold text-white truncate">{h.n}</div>
                                <div className="text-[10px] text-amber-300/90 truncate">{h.subtitle || 'Herói 3D GLB'}</div>
                                <div className="text-[10px] text-slate-300 line-clamp-2 mt-0.5">{h.ab}</div>
                              </div>
                              {owned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClearPreview?.();
                                    update({ hr: heroIdx, ou: 0, an: 0 });
                                    showToast(`${h.n} equipado no personagem 3D!`);
                                  }}
                                  className={`relative z-10 mt-auto w-full py-1.5 rounded text-xs font-bold cursor-pointer flex items-center justify-center gap-1 ${
                                    equipped
                                      ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-300'
                                      : 'bg-slate-800 hover:bg-slate-700 text-white border border-white/15'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{equipped ? 'Equipado' : 'Equipar'}</span>
                                </button>
                              ) : price ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUiClick();
                                    const res = onBuyItem(key);
                                    if (res.ok) {
                                      onPreviewHero?.(heroIdx);
                                    }
                                    showToast(res.message);
                                  }}
                                  className="relative z-10 mt-auto w-full py-1.5 rounded bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold font-mono-num cursor-pointer flex items-center justify-center gap-1"
                                >
                                  <Diamond className="w-3.5 h-3.5" />
                                  <span>{price[0]}</span>
                                </button>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Section 2: Evolutionary HDR Weapon Skins (ws24..ws31) */}
                    {shopSection === 'evo_weapons' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                        {WEAPON_SKINS.map((ws, skinIdx) => {
                          if (!ws.isEvo) return null;
                          const key = `ws${skinIdx}`;
                          const price = SHOP_CATALOG[key];
                          const owned = inventory.own.includes(key);
                          const equipped = loadout.ws === skinIdx;
                          const accentHex = `#${(ws.glowColor ?? ws.em ?? 0x38bdf8).toString(16).padStart(6, '0')}`;
                          return (
                            <div
                              key={key}
                              className={`mhp-evo-sheen relative rounded-lg border p-3 flex flex-col gap-2.5 transition-colors ${
                                equipped
                                  ? 'bg-slate-950/95 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.25)]'
                                  : 'bg-slate-950/90 border-white/15 hover:border-amber-400/70'
                              }`}
                            >
                              <WarBannerEffect variant="elite" className="opacity-55" />
                              <div className="relative z-10 flex items-center justify-between text-[10px] font-mono-num font-bold uppercase">
                                <span style={{ color: accentHex }}>{ws.effectLabel || 'EVO Nv.7'}</span>
                                <span className="text-slate-400">HDR Bloom</span>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  onUiClick();
                                  onPreviewEvoWeapon?.(skinIdx, evoPreviewLevel);
                                  showToast(`Prévia 3D HDR: ${ws.n} (Nv.${evoPreviewLevel})`);
                                }}
                                title="Clique para inspecionar evolução em 3D HDR"
                                className="relative z-10 h-16 rounded-md bg-slate-900/80 border border-white/10 flex items-center justify-center cursor-pointer hover:border-amber-400/60 transition-colors"
                              >
                                <WeaponSvg weaponIndex={loadout.pri} skinIndex={skinIdx} className="w-28 h-10" />
                              </button>

                              <div className="relative z-10 min-w-0">
                                <div className="text-xs font-bold text-white truncate">{ws.n}</div>
                                <div className="text-[10px] text-slate-300 truncate">{ws.sub}</div>
                              </div>

                              {/* Evo Stage Meter Nv.1 → Nv.7 */}
                              <div className="relative z-10 flex items-center gap-1" aria-label="Estágios evolutivos">
                                {[1, 2, 3, 4, 5, 6, 7].map((stage) => (
                                  <button
                                    key={stage}
                                    type="button"
                                    onClick={() => {
                                      onUiClick();
                                      setEvoPreviewLevel(stage);
                                      onPreviewEvoWeapon?.(skinIdx, stage);
                                    }}
                                    title={`Prévia Nv.${stage}`}
                                    className="flex-1 h-1.5 rounded-full transition-opacity cursor-pointer"
                                    style={{
                                      backgroundColor: stage <= evoPreviewLevel ? accentHex : 'rgba(148,163,184,0.22)',
                                    }}
                                  />
                                ))}
                              </div>

                              {owned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClearPreview?.();
                                    update({ ws: skinIdx });
                                    onPreviewEvoWeapon?.(skinIdx, evoPreviewLevel);
                                    showToast(`${ws.n} equipada no arsenal!`);
                                  }}
                                  className={`relative z-10 mt-auto w-full py-1.5 rounded text-xs font-bold cursor-pointer flex items-center justify-center gap-1 ${
                                    equipped
                                      ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-300'
                                      : 'bg-slate-800 hover:bg-slate-700 text-white border border-white/15'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{equipped ? 'Equipada' : 'Equipar Evo'}</span>
                                </button>
                              ) : price ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUiClick();
                                    const res = onBuyItem(key);
                                    if (res.ok) {
                                      update({ ws: skinIdx });
                                      onPreviewEvoWeapon?.(skinIdx, 7);
                                    }
                                    showToast(res.message);
                                  }}
                                  className="relative z-10 mt-auto w-full py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold font-mono-num cursor-pointer flex items-center justify-center gap-1"
                                >
                                  <Diamond className="w-3.5 h-3.5" />
                                  <span>{price[0]}</span>
                                </button>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* CAREER TAB */}
              {activeTab === 'career' && (
                <div className="space-y-4">
                  <div className="bg-slate-950/85 border border-amber-400/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      {!rankEmblemFailed ? (
                        <img
                          src={rankEmblemUrl}
                          alt={rankInfo.fullLabel}
                          referrerPolicy="no-referrer"
                          onError={() => setRankEmblemFailed(true)}
                          className="w-14 h-14 rounded-lg object-cover border border-amber-400/50 shrink-0"
                        />
                      ) : (
                        <Trophy className="w-10 h-10 text-amber-400 shrink-0" />
                      )}
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Patente Rankeada Atual
                        </div>
                        <div className="font-display text-2xl font-bold" style={{ color: rankInfo.color }}>
                          {rankInfo.fullLabel}
                        </div>
                        <div className="text-xs font-mono-num text-slate-300">
                          {currentRp} RP · Melhor: {bestRankInfo.fullLabel} ({bestRp} RP)
                        </div>
                      </div>
                    </div>
                    <div className="w-full sm:w-56 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-300">
                        <span>Progresso de Divisão</span>
                        <span>{rankInfo.progressPct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full transition-all duration-300"
                          style={{ width: `${rankInfo.progressPct}%`, backgroundColor: rankInfo.color }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      { label: 'Partidas Jogadas', value: inventory.st.p },
                      { label: 'Abates Totais', value: inventory.st.k },
                      { label: 'Vitórias (Booyah!)', value: inventory.st.w },
                      {
                        label: 'Taxa K/D',
                        value: (inventory.st.k / Math.max(1, inventory.st.p - inventory.st.w)).toFixed(2),
                      },
                      { label: 'Tiros na Cabeça', value: inventory.st.hs },
                      { label: 'Dano Total Causado', value: inventory.st.dmg },
                      { label: 'Nível do Passe', value: passLevel },
                      { label: 'Itens Desbloqueados', value: inventory.own.length },
                    ].map((stat) => (
                      <div key={stat.label} className="bg-slate-950/75 border border-white/10 rounded-lg p-4">
                        <div className="text-xs text-slate-400 mb-1">{stat.label}</div>
                        <div className="font-mono-num text-2xl font-bold text-white">{stat.value}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SETTINGS TAB */}
              {activeTab === 'settings' && (
                <div className="space-y-5">
                  {/* Settings Sub-tabs */}
                  <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
                    <button
                      onClick={() => {
                        onUiClick();
                        setSettingsSubTab('general');
                      }}
                      className={`px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        settingsSubTab === 'general'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-950/80 border border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      Gráficos e Geral
                    </button>
                    <button
                      onClick={() => {
                        onUiClick();
                        setSettingsSubTab('controls');
                      }}
                      className={`px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        settingsSubTab === 'controls'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-950/80 border border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      Controles e Sensibilidade
                    </button>
                    <button
                      onClick={() => {
                        onUiClick();
                        setSettingsSubTab('hud');
                      }}
                      className={`px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        settingsSubTab === 'hud'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-950/80 border border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      Personalizar HUD
                    </button>
                  </div>

                  {settingsSubTab === 'general' && (
                    <>
                      <GraphicsSettings
                        loadout={loadout}
                        onUpdateLoadout={onUpdateLoadout}
                        onUiClick={onUiClick}
                      />

                      <div className="pt-3 border-t border-white/10">
                        <div className="text-xs font-semibold text-slate-400 mb-2.5">Áudio, Exibição e Interface</div>
                        <div className="flex flex-wrap gap-2 items-center">
                          {[
                            { key: 'sd' as const, label: 'Efeitos Sonoros' },
                            { key: 'mu' as const, label: 'Música do Lobby' },
                            { key: 'fp' as const, label: 'Mostrar FPS' },
                            { key: 'vb' as const, label: 'Vibração' },
                            { key: 'touchHud' as const, label: 'Botões Touch na Tela' },
                          ].map((t) => (
                            <button
                              key={t.key}
                              onClick={() => update({ [t.key]: !loadout[t.key] })}
                              className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                                loadout[t.key]
                                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                  : 'bg-slate-950 border-white/10 text-slate-400'
                              }`}
                            >
                              {t.label}: {loadout[t.key] ? 'Sim' : 'Não'}
                            </button>
                          ))}
                          {(() => {
                            const leftFireVisible = mergeHudLayout(loadout.hudLayout).touchFireLeft.visible;
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextLayout = mergeHudLayout(loadout.hudLayout);
                                  nextLayout.touchFireLeft = {
                                    ...nextLayout.touchFireLeft,
                                    visible: !nextLayout.touchFireLeft.visible,
                                  };
                                  update({ hudLayout: nextLayout });
                                }}
                                className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                                  leftFireVisible
                                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                    : 'bg-slate-950 border-white/10 text-slate-400'
                                }`}
                              >
                                Botão Atirar Esquerdo: {leftFireVisible ? 'Sim' : 'Não'}
                              </button>
                            );
                          })()}
                        </div>
                      </div>

                      <div className="bg-slate-950/70 border border-white/10 rounded-lg p-3.5 text-xs text-slate-300 leading-relaxed">
                        <strong className="text-white block mb-1">Resumo dos Controles no PC:</strong>
                        WASD mover · Shift correr · Espaço pular / abrir paraquedas · {formatKeyLabel(loadout.keybinds.crouch)} agachar · Clique esquerdo atirar · Botão direito / {formatKeyLabel(loadout.keybinds.ads)} mirar · {formatKeyLabel(loadout.keybinds.reload)} recarregar · 1/2/3 trocar arma · {formatKeyLabel(loadout.keybinds.iceWall)} parede de gelo · {formatKeyLabel(loadout.keybinds.grenade)} granada · {formatKeyLabel(loadout.keybinds.smokeGrenade)} fumaça · {formatKeyLabel(loadout.keybinds.medkit)} kit médico · {formatKeyLabel(loadout.keybinds.ping)} marcar inimigo (ping) · {formatKeyLabel(loadout.keybinds.interact)} interagir · {formatKeyLabel(loadout.keybinds.camera)} trocar câmera · X zoom · N silenciador (após loot) · {formatKeyLabel(loadout.keybinds.map)} expandir mapa · Esc pausar.
                      </div>

                      <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-950/70 border border-indigo-400/25 rounded-lg p-3.5">
                        <div>
                          <div className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                            <Download className="w-4 h-4" />
                            Projeto Completo Unity 6 Hub (.zip)
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Baixe o pacote completo pronto para abrir e jogar direto no Unity Hub.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={downloadingUnity}
                          onClick={() => {
                            onUiClick();
                            void triggerArchiveDownload(
                              '/api/export/unity.zip',
                              `MiniHeroPro-Unity6-${serverAppVersion || APP_VERSION}.zip`,
                              (busy) => setDownloadingUnity(busy),
                            );
                          }}
                          className="px-3.5 py-2 rounded-md bg-indigo-500/25 hover:bg-indigo-500/40 disabled:opacity-60 border border-indigo-400/50 text-indigo-100 text-xs font-extrabold tracking-wide cursor-pointer transition-colors"
                        >
                          {downloadingUnity ? 'Baixando (.zip)...' : 'Baixar Unity 6 (.zip)'}
                        </button>
                      </div>

                      {onOpenWebsite && (
                        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-950/70 border border-amber-400/20 rounded-lg p-3.5">
                          <div>
                            <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                              <Smartphone className="w-4 h-4" />
                              Site Oficial & Download Beta (Android / iOS)
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Baixe o app no celular, registre seu teste Beta ou envie feedback técnico.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onUiClick();
                              onOpenWebsite();
                            }}
                            className="px-3.5 py-2 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold tracking-wide cursor-pointer transition-colors"
                          >
                            Abrir Portal Beta
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {settingsSubTab === 'controls' && (
                    <ControlsSettings
                      loadout={loadout}
                      onUpdateLoadout={onUpdateLoadout}
                      onUiClick={onUiClick}
                    />
                  )}

                  {settingsSubTab === 'hud' && (
                    <HudCustomizer
                      loadout={loadout}
                      onUpdateLoadout={onUpdateLoadout}
                      onUiClick={onUiClick}
                    />
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Bottom Hangar Action Bar (Lobby Tab Only) */}
      {activeTab === 'lobby' && (
        <footer className="relative z-10 flex items-end justify-between gap-2.5 sm:gap-3 px-2.5 sm:px-5 pb-2.5 sm:pb-4 hud-contain">
          {/* Bottom Left: Hangar Status Hint + Squad Quick Strip */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2 max-w-[60%] min-w-0">
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onTriggerHeroPose?.();
              }}
              className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/14 text-slate-300 hover:text-amber-200 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer truncate"
            >
              Hangar 3D · Arraste para girar
            </button>

            {squadFriends.length > 0 && (
              <div className="flex items-center gap-1.5 bg-[#0f141e]/86 border border-sky-400/35 rounded-lg px-2.5 py-1.5">
                <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="text-[11px] font-bold text-sky-200">
                  Squad ({1 + squadFriends.length}/4)
                </span>
                {squadFriends.map((ally) => (
                  <span
                    key={ally.id}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/20 text-[10px] font-semibold text-white"
                  >
                    <span className="truncate max-w-[70px]">{ally.nick}</span>
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        onKickSquadMember(ally.playerId || ally.id);
                      }}
                      title="Remover do esquadrão"
                      className="text-slate-300 hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onUiClick();
                onOpenFriends();
              }}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#0f141e]/86 hover:bg-[#192336] border border-white/14 hover:border-sky-400/50 text-sky-300 text-xs font-bold transition-colors cursor-pointer"
              title="Convidar amigos para o esquadrão"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Convidar</span>
            </button>

            {onCopyInviteLink && (
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  onCopyInviteLink();
                  setCopiedLink(true);
                  window.setTimeout(() => setCopiedLink(false), 1800);
                }}
                className="hidden md:inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#0f141e]/86 hover:bg-[#192336] border border-white/14 hover:border-emerald-400/50 text-emerald-300 text-xs font-bold transition-colors cursor-pointer"
                title="Copiar link público para jogar online na mesma partida"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Link Copiado!' : 'Link Público'}</span>
              </button>
            )}
          </div>

          {/* Bottom Right: Glowing Amber START Button */}
          <button
            type="button"
            onClick={() => {
              onUiClick();
              setModeDrawerOpen(false);
              onStartMatch();
            }}
            className="pointer-events-auto shrink-0 px-8 sm:px-12 py-2.5 sm:py-3 rounded-[10px] bg-gradient-to-b from-[#fbbf24] to-[#ea580c] border-2 border-[#fde68a] text-white font-display font-black tracking-[2px] shadow-[0_0_24px_rgba(245,158,11,0.5)] hover:brightness-110 hover:scale-[1.03] active:scale-[0.98] transition-all cursor-pointer flex flex-col items-center leading-none"
          >
            <span className="text-xl sm:text-2xl">START</span>
            <span className="text-[9px] sm:text-[10px] font-bold tracking-[1.4px] text-amber-100/95 mt-0.5 uppercase">
              {loadout.matchMode === 'ranked' ? 'RANKEADA' : 'CLÁSSICA'} · {modeTotalPlayers}P
            </span>
          </button>
        </footer>
      )}

      {/* Quick Graphics Settings Modal from Lobby */}
      {graphicsOpen && activeTab === 'lobby' && (
        <div
          className="fixed inset-0 z-30 pointer-events-auto bg-black/70 flex items-center justify-center p-4"
          onClick={() => setGraphicsOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] bg-[#0b1320]/95 border border-white/15 rounded-xl flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <h2 className="font-display text-lg font-bold text-white tracking-wide flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-amber-400" />
                Configurações Gráficas
              </h2>
              <button
                onClick={() => {
                  onUiClick();
                  setGraphicsOpen(false);
                }}
                className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Fechar configurações gráficas"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto game-scroll text-sm text-slate-200">
              <GraphicsSettings
                loadout={loadout}
                onUpdateLoadout={onUpdateLoadout}
                onUiClick={onUiClick}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
LobbyOverlay.displayName = 'LobbyOverlay';
