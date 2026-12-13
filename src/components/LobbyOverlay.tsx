import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BellOff,
  BellRing,
  CalendarCheck2,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Coins,
  Compass,
  Copy,
  CreditCard,
  Crown,
  Diamond,
  Flame,
  Gem,
  Gift,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Mic,
  MicOff,
  Music2,
  Newspaper,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Settings,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Smile,
  Snowflake,
  Sparkles,
  Swords,
  Trophy,
  Upload,
  User,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { LobbyMusicTrackInfo } from '../game/audio';
import {
  APP_VERSION,
  BANNERS,
  BASE_CHARACTERS,
  HEROES,
  LATEST_GAME_UPDATE,
  MAP_LIST,
  PARACHUTE_SKINS,
  PASS_FREE,
  PASS_PREMIUM,
  SHOP_CATALOG,
  WEAPONS,
  WEAPON_SKINS,
  WEATHER_PRESETS,
  getMapMeta,
  getModeTotalPlayers,
  getPassLevel,
  isClashFormat,
  isClashMapId,
  itemDisplayName,
  formatKeyLabel,
  mergeHudLayout,
  parsePassReward,
  resolveRankTier,
} from '../game/constants';
import { getRankEmblemImage } from '../game/rankAssets';
import { EMOTES, isEmoteOwned } from '../game/emotes';
import {
  BrTeamSize,
  EmoteId,
  FriendItem,
  GameFormat,
  LoadoutConfig,
  LobbyCameraMode,
  LobbyTab,
  MapId,
  OnlinePlayerSummary,
  PlayerInventory,
  VoiceStateHud,
} from '../game/types';
import {
  ElitePassEmblemSvg,
  PartnershipLogoSvg,
  PartnershipPassState,
  formatPartnershipCountdown,
  getPartnershipById,
  loadOrRotatePartnershipPass,
} from '../game/partnershipPass';
import {
  type UpdateNotificationState,
  getUpdateNotificationState,
  requestGameNotificationsPermission,
  sendTestUpdateNotification,
  setGameNotificationsEnabled,
  subscribeUpdateNotificationState,
} from '../game/updateNotifications';
import { AnimatedAvatar } from './AnimatedAvatar';
import { BannerPlate, WarBannerEffect } from './BannerPlate';
import { ControlsSettings } from './ControlsSettings';
import type { RechargeCreditReward } from './DiamondStoreModal';
import type { DimasRoyaleSpinResult } from './DimasRoyaleModal';
import { GoldenSkullBadgeSvg, NetworkSignalBarsSvg } from './GameEventLogos';
import { getActiveDimasRoyaleState } from '../game/dimasRoyale';
import { GraphicsSettings } from './GraphicsSettings';
import { PlayerProfile } from './PlayerProfile';
import { UpdateBanner } from './UpdateBanner';
import { useFirebase } from '../contexts/FirebaseContext';
import { CloudAccountModal, GoogleLogoSvg } from './CloudAccountModal';
import { LobbyGlobalChat } from './LobbyGlobalChat';
import { VerifiedVBadge } from './VerifiedVBadge';
import { CharacterAvatarSvg, ParachuteSvg, WeaponSvg } from './WeaponIcons';
import { GameOfficialLogo, WeaponBrandLogo } from './WeaponLogos';
import { PROFILE_AVATARS, getHeroPortrait } from '../game/heroPortraits';
import type { RechargeCategory } from '../game/rechargeCatalog';
import storeEventHeroesWarImg from '../assets/images/store_event_heroes_war_1795875658966.jpg';
import storeEventLimitedEdImg from '../assets/images/store_event_limited_edition_1795875659708.jpg';
import storeEventTacticalPassImg from '../assets/images/store_event_tactical_pass_1795875660879.jpg';
import lobbyNewsUpdateImg from '../assets/images/lobby_news_update_villa_1795876482860.jpg';
import lobbyNewsPassImg from '../assets/images/lobby_news_tactical_pass_1795876485295.jpg';
import lobbyNewsOutfitsImg from '../assets/images/lobby_news_new_outfits_1795876484709.jpg';
import { LobbyPhotoModeDock } from './LobbyPhotoModeDock';
import {
  OFFICIAL_MAILBOX_ITEMS,
  type CodiguinDef,
  type DailyCheckinDayDef,
  type LobbyMailItem,
  type LobbyRewardGrant,
  canClaimDailyCheckinToday,
  countUnclaimedLobbyMail,
  getTodayDateKey,
  loadDailyCheckinState,
  loadLobbyMailboxState,
  saveDailyCheckinState,
  saveLobbyMailboxState,
} from '../game/lobbySystems';
import type { CustomRoomRules } from '../game/types';
import type { FF2026ShopCategory } from './FreeFire2026Shop';

const CinematicModeSelectorModal = lazy(() =>
  import('./CinematicModeSelectorModal').then((m) => ({ default: m.CinematicModeSelectorModal })),
);
const DiamondStoreModal = lazy(() =>
  import('./DiamondStoreModal').then((m) => ({ default: m.DiamondStoreModal })),
);
const DimasRoyaleModal = lazy(() =>
  import('./DimasRoyaleModal').then((m) => ({ default: m.DimasRoyaleModal })),
);
const HudCustomizer = lazy(() =>
  import('./HudCustomizer').then((m) => ({ default: m.HudCustomizer })),
);
const SplitScreenArmory = lazy(() =>
  import('./SplitScreenArmory').then((m) => ({ default: m.SplitScreenArmory })),
);
const CustomRoomModal = lazy(() =>
  import('./CustomRoomModal').then((m) => ({ default: m.CustomRoomModal })),
);
const ClanModal = lazy(() =>
  import('./ClanModal').then((m) => ({ default: m.ClanModal })),
);
const DailyCheckinModal = lazy(() =>
  import('./DailyCheckinModal').then((m) => ({ default: m.DailyCheckinModal })),
);
const LobbyLeaderboardModal = lazy(() =>
  import('./LobbyLeaderboardModal').then((m) => ({ default: m.LobbyLeaderboardModal })),
);
const MailboxCodiguinModal = lazy(() =>
  import('./MailboxCodiguinModal').then((m) => ({ default: m.MailboxCodiguinModal })),
);
const SquadTeamModal = lazy(() =>
  import('./SquadTeamModal').then((m) => ({ default: m.SquadTeamModal })),
);
const FreeFire2026Shop = lazy(() =>
  import('./FreeFire2026Shop').then((m) => ({ default: m.FreeFire2026Shop })),
);
const SorteRoyale2026Modal = lazy(() =>
  import('./SorteRoyale2026Modal').then((m) => ({ default: m.SorteRoyale2026Modal })),
);
const LobbyVaultAndEventsModal = lazy(() =>
  import('./LobbyVaultAndEventsModal').then((m) => ({ default: m.LobbyVaultAndEventsModal })),
);
import { ShopItemThumb } from './ShopItemThumb';
import { SHOP_ART } from '../game/shopItemImages';
import {
  loadShopWalletExtras,
  loadVaultPresets,
  saveShopWalletExtras,
  type ShopTransactionRequest,
} from '../game/ff2026ShopSystem';

interface LobbyOverlayProps {
  loadout: LoadoutConfig;
  inventory: PlayerInventory;
  friends: FriendItem[];
  squadIds: string[];
  squadLeaderId?: string | null;
  localPlayerId?: string;
  onlinePlayers?: OnlinePlayerSummary[];
  onlinePlayersCount?: number;
  pendingRequestsCount?: number;
  unreadNotificationsCount?: number;
  mpConnected?: boolean;
  mpLatencyMs?: number | null;
  mpJitterMs?: number;
  mpStabilityPct?: number;
  mpFallbackHttp?: boolean;
  lobbyFps?: number;
  onOpenNotifications?: () => void;
  onCopyInviteLink?: () => void;
  onUpdateLoadout: (next: LoadoutConfig) => void;
  onBuyItem: (key: string) => { ok: boolean; message: string };
  onShopTransaction?: (req: ShopTransactionRequest) => { ok: boolean; message: string; duplicateCount?: number };
  onBuyPremiumPass: () => { ok: boolean; message: string };
  onCreditRecharge?: (reward: RechargeCreditReward) => void;
  onGrantLobbyReward?: (reward: LobbyRewardGrant) => { ok: boolean; message: string };
  onJoinByTeamCode?: (code: string) => { ok: boolean; message: string };
  partnershipPass?: PartnershipPassState;
  onBuyPartnershipPass?: () => { ok: boolean; message: string };
  onClaimPartnershipTier?: (tier: number) => { ok: boolean; message: string };
  onDimasRoyaleSpin?: (spinCount: 1 | 11) => DimasRoyaleSpinResult;
  onOpenFriends: () => void;
  onKickSquadMember: (id: string) => void;
  onStartMatch: () => void;
  onStartTraining?: () => void;
  onLaunchCustomRoom?: (rules: CustomRoomRules, mapId: MapId, format: GameFormat) => void;
  onTriggerHeroPose?: () => void;
  onPreviewEvoWeapon?: (skinIndex: number | null, evoLevel: number) => void;
  onPreviewHero?: (heroIdx: number | null) => void;
  onClearPreview?: () => void;
  onLobbyCameraModeChange?: (mode: LobbyCameraMode) => void;
  onAdjustLobbyZoom?: (delta: number) => void;
  onRotateLobbyHero?: (deltaRad: number) => void;
  onResetLobbyCamera?: () => void;
  onSetLobbyChristmasMode?: (enabled: boolean) => void;
  onCaptureLobbyPhoto?: () => string | null;
  onOpenWebsite?: () => void;
  onPlayEmote?: (id: EmoteId) => void;
  onStopEmote?: () => void;
  onLobbyNameplateMount?: (el: HTMLDivElement | null) => void;
  serverAppVersion?: string | null;
  onForceUpdate?: () => void;
  onManualCloudSync?: () => Promise<void>;
  lobbyMusicTrack?: LobbyMusicTrackInfo;
  onSelectLobbyMusicFile?: (file: File) => void;
  onResetLobbyMusic?: () => void;
  lobbyVoice?: VoiceStateHud | null;
  onToggleMic?: () => void;
  onCycleVoiceMode?: () => void;
  onToggleVoiceChannel?: () => void;
  onToggleMuteVoicePeer?: (id: string) => void;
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
  { format: 'training', label: 'ILHA DE TREINO', shortMeta: 'Alvos 15m–120m · Munição ∞' },
];

const REALISTIC_WEAPON_SKIN_INDICES = [8, 9, 10, 11, 12, 32, 33, 34, 35, 36, 37, 38, 39];

const LOBBY_CHRISTMAS_ART_URL = '/assets/aistudio/Lobby_Natalina_do_MiniHeroPro_ab042254.png';
const EDON_DEV_BANNER_URL = '/assets/aistudio/Jogo_em_Desenvolvimento__EDON_Festivo_300d98aa.png';

const AMBIENT_SNOWFLAKES = [
  { left: '6%', size: 5, dur: '9.5s', delay: '0s', drift: '28px' },
  { left: '16%', size: 3.5, dur: '12.2s', delay: '-3.1s', drift: '-22px' },
  { left: '28%', size: 4.5, dur: '10.6s', delay: '-6.4s', drift: '32px' },
  { left: '41%', size: 3, dur: '13.4s', delay: '-1.8s', drift: '-18px' },
  { left: '54%', size: 5.5, dur: '8.9s', delay: '-4.9s', drift: '26px' },
  { left: '67%', size: 4, dur: '11.4s', delay: '-7.2s', drift: '-28px' },
  { left: '79%', size: 5, dur: '9.8s', delay: '-2.5s', drift: '22px' },
  { left: '91%', size: 3.5, dur: '12.6s', delay: '-5.6s', drift: '-24px' },
];

const AnimatedChristmasLogo: React.FC<{ variant?: 'hero' | 'compact' }> = React.memo(({ variant = 'hero' }) => {
  const isHero = variant === 'hero';
  return (
    <div
      className={
        isHero
          ? 'mhp-xmas-logo-float relative select-none pointer-events-none w-[142px] sm:w-[196px] lg:w-[258px] aspect-[16/9]'
          : 'mhp-xmas-logo-float relative select-none pointer-events-none w-[86px] sm:w-[108px] aspect-[16/9] shrink-0'
      }
      aria-label="Mini Hero Pro Edição Natal"
    >
      {/* Feathered 8K Christmas MINIHEROPRO Logo framed seamlessly from top-left crest of official lobby art */}
      <div
        className="relative w-full h-full overflow-hidden rounded-xl"
        style={{
          WebkitMaskImage:
            'radial-gradient(ellipse 88% 82% at 48% 48%, #000 58%, rgba(0,0,0,0.68) 78%, transparent 100%)',
          maskImage:
            'radial-gradient(ellipse 88% 82% at 48% 48%, #000 58%, rgba(0,0,0,0.68) 78%, transparent 100%)',
        }}
      >
        <img
          src={LOBBY_CHRISTMAS_ART_URL}
          alt="Mini Hero Pro Natal"
          draggable={false}
          className="w-full h-full object-cover object-left-top scale-[2.32] origin-top-left select-none"
        />
        {/* Sweeping specular glossy sheen */}
        <div
          aria-hidden="true"
          className="mhp-xmas-logo-sheen absolute inset-y-0 left-0 w-[42%] pointer-events-none"
        />
      </div>

      {/* Real-time 8K optical twinkling star flares around the crown & Santa hat */}
      <span
        aria-hidden="true"
        className="mhp-xmas-star-twinkle absolute top-[6%] left-[44%] w-2.5 h-2.5 rounded-full bg-amber-200 shadow-[0_0_10px_2px_rgba(254,240,138,0.95)]"
        style={{ animationDelay: '0s' }}
      />
      <span
        aria-hidden="true"
        className="mhp-xmas-star-twinkle absolute top-[18%] right-[12%] w-2 h-2 rounded-full bg-red-300 shadow-[0_0_9px_2px_rgba(248,113,113,0.9)]"
        style={{ animationDelay: '0.75s' }}
      />
      {isHero && (
        <span
          aria-hidden="true"
          className="mhp-xmas-star-twinkle absolute bottom-[20%] left-[12%] w-2 h-2 rounded-full bg-sky-100 shadow-[0_0_10px_2px_rgba(186,230,253,0.95)]"
          style={{ animationDelay: '1.35s' }}
        />
      )}
    </div>
  );
});

export const LobbyOverlay: React.FC<LobbyOverlayProps> = React.memo(({
  loadout,
  inventory,
  friends,
  squadIds,
  squadLeaderId: _squadLeaderId,
  localPlayerId: _localPlayerId,
  onlinePlayers = [],
  onlinePlayersCount = 1,
  pendingRequestsCount = 0,
  unreadNotificationsCount = 0,
  mpConnected = false,
  mpLatencyMs = null,
  mpJitterMs = 0,
  mpStabilityPct = 100,
  mpFallbackHttp = false,
  lobbyFps = 60,
  onOpenNotifications,
  onCopyInviteLink,
  onUpdateLoadout,
  onBuyItem,
  onShopTransaction,
  onBuyPremiumPass,
  onCreditRecharge,
  onGrantLobbyReward,
  onJoinByTeamCode,
  partnershipPass,
  onBuyPartnershipPass,
  onClaimPartnershipTier,
  onDimasRoyaleSpin,
  onOpenFriends,
  onKickSquadMember,
  onStartMatch,
  onStartTraining,
  onLaunchCustomRoom,
  onTriggerHeroPose,
  onPreviewEvoWeapon,
  onPreviewHero,
  onClearPreview,
  onLobbyCameraModeChange,
  onAdjustLobbyZoom,
  onRotateLobbyHero,
  onResetLobbyCamera,
  onSetLobbyChristmasMode,
  onCaptureLobbyPhoto,
  onOpenWebsite: _onOpenWebsite,
  onPlayEmote,
  onStopEmote,
  onLobbyNameplateMount,
  serverAppVersion,
  onForceUpdate,
  onManualCloudSync,
  lobbyMusicTrack,
  onSelectLobbyMusicFile,
  onResetLobbyMusic,
  lobbyVoice,
  onToggleMic,
  onCycleVoiceMode,
  onToggleVoiceChannel,
  onToggleMuteVoicePeer,
  onUiClick,
}) => {
  const musicFileInputRef = useRef<HTMLInputElement | null>(null);
  const [lobbyVoicePopoverOpen, setLobbyVoicePopoverOpen] = useState(false);
  const {
    user: fbUser,
    signingIn: fbSigningIn,
    syncStatus: fbSyncStatus,
    leaderboard: cloudLeaderboard,
    cloudMatches,
    signInWithGoogle,
  } = useFirebase();
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [customRoomOpen, setCustomRoomOpen] = useState(false);
  const [clanModalOpen, setClanModalOpen] = useState(false);
  const [dailyCheckinOpen, setDailyCheckinOpen] = useState(false);
  const [checkinState, setCheckinState] = useState(() => loadDailyCheckinState());
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [mailboxOpen, setMailboxOpen] = useState(false);
  const [mailboxInitialTab, setMailboxInitialTab] = useState<'mail' | 'codiguin'>('mail');
  const [mailboxState, setMailboxState] = useState(() => loadLobbyMailboxState());
  const [squadTeamOpen, setSquadTeamOpen] = useState(false);
  const [localSquadReady, setLocalSquadReady] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [christmasSceneEnabled, setChristmasSceneEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<LobbyTab>('lobby');
  const [passSubTab, setPassSubTab] = useState<'elite' | 'partnership'>('elite');
  const [shopSection, setShopSection] = useState<
    'heroes' | 'emotes' | 'evo_weapons' | 'realistic_weapons' | 'parachutes' | 'avatars' | 'banners'
  >('heroes');
  const [emoteWheelOpen, setEmoteWheelOpen] = useState(false);
  const [brokenEmoteImgs, setBrokenEmoteImgs] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [evoPreviewLevel, setEvoPreviewLevel] = useState<number>(7);
  const [settingsSubTab, setSettingsSubTab] = useState<'general' | 'controls' | 'hud'>('general');
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [modeDrawerOpen, setModeDrawerOpen] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [rankEmblemFailed, setRankEmblemFailed] = useState(false);
  const [brokenEventBanners, setBrokenEventBanners] = useState<Record<string, boolean>>({});
  const [newsModalOpen, setNewsModalOpen] = useState(false);
  const [activeNewsIdx, setActiveNewsIdx] = useState(0);
  const [brokenNewsImgs, setBrokenNewsImgs] = useState<Record<string, boolean>>({});
  const [rechargeModalOpen, setRechargeModalOpen] = useState(false);
  const [rechargeCategory, setRechargeCategory] = useState<RechargeCategory>('diamonds');
  const [dimasRoyaleOpen, setDimasRoyaleOpen] = useState(false);
  const [sorteRoyaleOpen, setSorteRoyaleOpen] = useState(false);
  const [shopInitialCategory, setShopInitialCategory] = useState<FF2026ShopCategory>('featured');
  const [vaultEventsModal, setVaultEventsModal] = useState<{ open: boolean; mode: 'vault' | 'events' }>({
    open: false,
    mode: 'vault',
  });
  const [brokenRoyaleLogo, setBrokenRoyaleLogo] = useState(false);
  const [brokenHeroPortraits, setBrokenHeroPortraits] = useState<Record<number, boolean>>({});
  const shopCatalogRef = useRef<HTMLDivElement | null>(null);

  const openShop2026 = (cat: FF2026ShopCategory = 'featured') => {
    onUiClick();
    setModeDrawerOpen(false);
    setShopInitialCategory(cat);
    setActiveTab('shop');
  };

  const handleShopTxFallback = (req: ShopTransactionRequest): { ok: boolean; message: string; duplicateCount?: number } => {
    if (onShopTransaction) return onShopTransaction(req);
    if (req.unlockKeys && req.unlockKeys.length === 1) {
      return onBuyItem(req.unlockKeys[0]);
    }
    return { ok: false, message: 'Transação indisponível no momento.' };
  };

  const applyQuickPreset = (slot: 1 | 2 | 3) => {
    onUiClick();
    const presets = loadVaultPresets(loadout);
    const chosen = presets.find((p) => p.slot === slot);
    if (!chosen) return;
    onUpdateLoadout({
      ...loadout,
      hr: chosen.hr,
      pri: chosen.pri,
      ws: chosen.ws,
      parachuteSkin: chosen.parachuteSkin,
      bn: chosen.bn,
      avatarId: chosen.avatarId,
      modularOutfit: chosen.modularOutfit,
    });
    onTriggerHeroPose?.();
    showToast(`Preset ${slot} (${chosen.name}) equipado!`);
  };
  const dailyCanClaim = canClaimDailyCheckinToday(checkinState);
  const unclaimedMailCount = countUnclaimedLobbyMail(mailboxState);
  const hasPendingServerUpdate = Boolean(serverAppVersion && serverAppVersion !== APP_VERSION);
  const [updateNotifState, setUpdateNotifState] = useState<UpdateNotificationState>(() =>
    getUpdateNotificationState(),
  );
  useEffect(() => subscribeUpdateNotificationState(setUpdateNotifState), []);
  const royaleState = getActiveDimasRoyaleState(nowMs);
  const hasRoyaleLegendaryEquipped = Boolean(WEAPON_SKINS[loadout.ws]?.isRoyaleLegendary);

  const openRechargeModal = (cat: RechargeCategory = 'diamonds') => {
    onUiClick();
    setModeDrawerOpen(false);
    setRechargeCategory(cat);
    setRechargeModalOpen(true);
  };

  const lobbyNewsItems = [
    {
      id: 'edon_dev' as const,
      tabLabel: 'EDON · Dev',
      kicker: 'PROJETO OFICIAL · EM DESENVOLVIMENTO',
      title: 'Jogo Sendo Desenvolvido por EDON',
      summary:
        'Mini Hero Pro está sendo desenvolvido continuamente por EDON com foco em gráficos 8K realistas, clima natalino vivo, combate fluido e novidades constantes para a comunidade.',
      highlights: [
        'Desenvolvimento oficial por EDON com atualizações frequentes e otimização de FPS',
        'Lobby natalino realista com neve 3D, árvores piscando e novos modos de jogo',
        'Novas armas, mapas, skins exclusivas e eventos especiais chegando em breve',
      ],
      ctaLabel: 'Explorar Loja 2026',
      image: EDON_DEV_BANNER_URL,
      logoImg: undefined,
      imageAlt: 'Jogo sendo desenvolvido por EDON — Banner Oficial Natalino',
      fallbackGradient: 'from-red-950 via-amber-950 to-slate-950',
      accentText: 'text-amber-300',
      accentBorder: 'border-red-400/80',
      ctaStyle: 'bg-gradient-to-r from-red-500 via-amber-400 to-yellow-300 hover:from-red-400 hover:to-yellow-200 text-slate-950',
    },
    {
      id: 'royale' as const,
      tabLabel: `Dimas Royale · ${royaleState.daysLeft}d`,
      kicker: `DIMAS ROYALE · TEMPORADA ${royaleState.activeSeason.seasonNumber} · ROTAÇÃO 30 DIAS`,
      title: `${royaleState.activeSeason.title} — Fogo Real`,
      summary: `${royaleState.activeSeason.tagline} Equipada com chamas 3D vivas, efeito de tiro ígneo, animação de morte em fogo e símbolo de caveira dourada brilhando ao lado do seu Nick. Troca automática para ${royaleState.nextSeason.title} ao fim dos 30 dias.`,
      highlights: [
        `Arma Lendária com Fogo Real 3D: ${royaleState.activeSeason.title}`,
        'Efeito de tiro com labaredas + animação de morte 3D com caveira dourada',
        `Símbolo de Caveira Dourada brilhando ao lado do seu Nick no abate · Restam ${royaleState.daysLeft} dias`,
      ],
      ctaLabel: 'Abrir Dimas Royale',
      image: royaleState.activeSeason.bannerImg,
      logoImg: royaleState.activeSeason.logoImg,
      imageAlt: `${royaleState.activeSeason.title} envolta em chamas reais no Dimas Royale`,
      fallbackGradient: 'from-amber-950 via-orange-950 to-slate-950',
      accentText: 'text-amber-300',
      accentBorder: 'border-amber-400/80',
      ctaStyle: 'bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950',
    },
    {
      id: 'update' as const,
      tabLabel: hasPendingServerUpdate ? 'Nova Atualização!' : `Atualização ${LATEST_GAME_UPDATE.version}`,
      kicker: hasPendingServerUpdate
        ? `NOVA VERSÃO ${serverAppVersion} DISPONÍVEL NO SERVIDOR`
        : `${LATEST_GAME_UPDATE.kicker} · ${LATEST_GAME_UPDATE.version}`,
      title: hasPendingServerUpdate
        ? `Atualização ${serverAppVersion} Pronta — Clique para Aplicar`
        : LATEST_GAME_UPDATE.title,
      summary: hasPendingServerUpdate
        ? `Uma nova versão (${serverAppVersion}) foi publicada no servidor enquanto você jogava na ${APP_VERSION}. Clique em Atualizar Agora para aplicar todas as melhorias instantaneamente.`
        : LATEST_GAME_UPDATE.summary,
      highlights: LATEST_GAME_UPDATE.highlights,
      ctaLabel: hasPendingServerUpdate ? `Atualizar p/ ${serverAppVersion}` : 'Ver 30 Avatares & Banners',
      image: lobbyNewsUpdateImg,
      logoImg: undefined,
      imageAlt: 'Novidades da última atualização oficial com casas, morros, favelas, veículos de guerra e heróis 3D',
      fallbackGradient: 'from-sky-900 via-teal-900 to-slate-950',
      accentText: hasPendingServerUpdate ? 'text-amber-300' : 'text-sky-300',
      accentBorder: hasPendingServerUpdate ? 'border-amber-400/75' : 'border-sky-400/50',
      ctaStyle: hasPendingServerUpdate
        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
        : 'bg-sky-400 hover:bg-sky-300 text-slate-950',
    },
    {
      id: 'pass' as const,
      tabLabel: 'Passe Elite',
      kicker: 'PASSE TÁTICO · TEMPORADA ELITE',
      title: 'Recompensas & Nome Vermelho Brilhando',
      summary:
        'Suba até o Nível 30 do Passe Elite para desbloquear skins táticas exclusivas, bônus de diamantes, drops especiais de parceria e destaque vermelho luminoso no seu nome dentro da partida.',
      highlights: [
        '30 patamares com roupas táticas, skins de armas e paraquedas raros',
        'Nome vermelho brilhando na partida e no lobby para assinantes Elite',
        'Passe de Parceria 30 dias com recompensas exclusivas da temporada',
      ],
      ctaLabel: 'Abrir Passe Elite',
      image: lobbyNewsPassImg,
      logoImg: undefined,
      imageAlt: 'Operador de elite com armadura preta e vermelha ao lado de caixa tática e drone no hangar',
      fallbackGradient: 'from-rose-950 via-red-950 to-slate-950',
      accentText: 'text-amber-300',
      accentBorder: 'border-amber-400/55',
      ctaStyle: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
    },
    {
      id: 'outfits' as const,
      tabLabel: 'Heróis 3D',
      kicker: 'LOJA DE HERÓIS · MODELOS 3D COMPLETOS',
      title: 'Nova Striker, Marcus Cyber & Wrench Shadow',
      summary:
        '3 heróis exclusivos com roupas e equipamentos 3D modelados chegaram à Loja de Dimas junto com 30 avatares animados e 30 banners animados de guerra.',
      highlights: [
        'Heróis 3D reais com roupas completas: Nova Striker, Marcus Cyber e Wrench Shadow',
        '30 Avatares Animados com molduras de energia e 30 Banners Animados na Loja',
        'Pré-visualização 3D em tempo real no Hangar antes de equipar',
      ],
      ctaLabel: 'Ver Heróis na Loja',
      image: lobbyNewsOutfitsImg,
      logoImg: undefined,
      imageAlt: 'Três heróis com novas roupas táticas de combate em destaque no hangar militar',
      fallbackGradient: 'from-amber-950 via-slate-900 to-slate-950',
      accentText: 'text-emerald-300',
      accentBorder: 'border-emerald-400/50',
      ctaStyle: 'bg-emerald-400 hover:bg-emerald-300 text-slate-950',
    },
  ];

  const activeNewsItem = lobbyNewsItems[activeNewsIdx] || lobbyNewsItems[0];

  useEffect(() => {
    if (hasPendingServerUpdate) {
      setActiveNewsIdx(2);
    }
  }, [hasPendingServerUpdate]);

  useEffect(() => {
    if (activeTab !== 'lobby' || newsModalOpen || dimasRoyaleOpen) return;
    const id = window.setInterval(() => {
      setActiveNewsIdx((prev) => (prev + 1) % lobbyNewsItems.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [activeTab, newsModalOpen, dimasRoyaleOpen, lobbyNewsItems.length]);

  const handleNewsCta = (id: 'edon_dev' | 'royale' | 'update' | 'pass' | 'outfits') => {
    onUiClick();
    setNewsModalOpen(false);
    setModeDrawerOpen(false);
    if (id === 'edon_dev') {
      openShop2026('featured');
    } else if (id === 'royale') {
      setDimasRoyaleOpen(true);
    } else if (id === 'update') {
      if (hasPendingServerUpdate && onForceUpdate) {
        onForceUpdate();
        return;
      }
      setShopSection('avatars');
      setActiveTab('shop');
    } else if (id === 'pass') {
      setPassSubTab('elite');
      setActiveTab('pass');
    } else {
      setShopSection('heroes');
      setActiveTab('shop');
    }
  };

  useEffect(() => {
    if (activeTab !== 'pass' && activeTab !== 'lobby') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'armory') {
      onLobbyCameraModeChange?.('lobby');
    }
  }, [activeTab, onLobbyCameraModeChange]);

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
  const onlineFriendsCount = friends.filter((f) => f.status === 'online').length;
  const squadFriends = squadIds
    .map((id) => friends.find((f) => f.id === id || f.playerId === id))
    .filter((f): f is FriendItem => Boolean(f));
  const isClashMode = isClashFormat(loadout.gameFormat) || isClashMapId(loadout.mapId);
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
    const brMap: MapId =
      loadout.mapId === 'a_ilha' || loadout.mapId === 'ilha_tropical'
        ? loadout.mapId
        : 'a_ilha';
    update({
      gameFormat: nextMode.format,
      mapId: nextMode.format === 'br' ? brMap : loadout.mapId || 'a_ilha',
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

  const activeHeroName = loadout.customGlbId
    ? `${loadout.customGlbName || 'Mod Personagem'} · MOD 3D`
    : loadout.hr
      ? HEROES[loadout.hr - 1]?.n || 'Operador'
      : 'Operador Tático';

  // Allow exiting Photo Mode cleanly with Escape key
  useEffect(() => {
    if (!photoMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPhotoMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [photoMode]);

  const handleClaimDailyToday = (dayDef: DailyCheckinDayDef) => {
    if (!canClaimDailyCheckinToday(checkinState)) return;
    const nextClaimedDays = checkinState.claimedDays >= 7 ? 1 : checkinState.claimedDays + 1;
    const nextState = {
      claimedDays: nextClaimedDays,
      lastClaimDateKey: getTodayDateKey(),
      totalClaimedCount: checkinState.totalClaimedCount + 1,
    };
    setCheckinState(nextState);
    saveDailyCheckinState(nextState);
    const res = onGrantLobbyReward?.({
      coins: dayDef.coins,
      diamonds: dayDef.diamonds,
      xp: dayDef.xp,
      unlockItemKey: dayDef.unlockItemKey,
      unlockItemLabel: dayDef.unlockItemLabel,
      sourceLabel: `Check-in Dia ${dayDef.day}`,
    });
    showToast(res?.message || `Dia ${dayDef.day} resgatado!`);
  };

  const handleClaimMailItem = (mail: LobbyMailItem) => {
    if (mailboxState.claimedMailIds.includes(mail.id)) return;
    const nextState = {
      ...mailboxState,
      claimedMailIds: [...mailboxState.claimedMailIds, mail.id],
    };
    setMailboxState(nextState);
    saveLobbyMailboxState(nextState);
    const res = onGrantLobbyReward?.({
      coins: mail.coins,
      diamonds: mail.diamonds,
      xp: mail.xp,
      unlockItemKey: mail.unlockItemKey,
      unlockItemLabel: mail.unlockItemLabel,
      sourceLabel: mail.title,
    });
    showToast(res?.message || 'Presente resgatado!');
  };

  const handleClaimAllMail = () => {
    const claimedSet = new Set(mailboxState.claimedMailIds);
    const pending = OFFICIAL_MAILBOX_ITEMS.filter((m) => !claimedSet.has(m.id));
    if (pending.length === 0) return;
    const totalCoins = pending.reduce((sum, m) => sum + m.coins, 0);
    const totalDiamonds = pending.reduce((sum, m) => sum + m.diamonds, 0);
    const totalXp = pending.reduce((sum, m) => sum + m.xp, 0);
    const nextState = {
      ...mailboxState,
      claimedMailIds: Array.from(new Set([...mailboxState.claimedMailIds, ...pending.map((m) => m.id)])),
    };
    setMailboxState(nextState);
    saveLobbyMailboxState(nextState);
    const res = onGrantLobbyReward?.({
      coins: totalCoins,
      diamonds: totalDiamonds,
      xp: totalXp,
      sourceLabel: `Correio (${pending.length} presentes)`,
    });
    showToast(res?.message || 'Todos os presentes foram resgatados!');
  };

  const handleRedeemCodiguin = (def: CodiguinDef): { ok: boolean; message: string } => {
    if (mailboxState.redeemedCodes.includes(def.code)) {
      return { ok: false, message: `Código ${def.code} já utilizado nesta conta.` };
    }
    const nextState = {
      ...mailboxState,
      redeemedCodes: [...mailboxState.redeemedCodes, def.code],
    };
    setMailboxState(nextState);
    saveLobbyMailboxState(nextState);
    const res = onGrantLobbyReward?.({
      coins: def.coins,
      diamonds: def.diamonds,
      xp: def.xp,
      unlockItemKey: def.unlockItemKey,
      unlockItemLabel: def.unlockItemLabel,
      sourceLabel: `Codiguin ${def.code}`,
    });
    const msg = res?.message || `Codiguin ${def.code} resgatado com sucesso!`;
    showToast(msg);
    return { ok: true, message: msg };
  };

  const handleToggleChristmasScene = () => {
    const next = !christmasSceneEnabled;
    setChristmasSceneEnabled(next);
    onSetLobbyChristmasMode?.(next);
    showToast(next ? 'Clima de Natal 3D ativado no Hangar!' : 'Clima de Natal 3D desativado.');
  };

  const handleCapturePhoto = () => {
    const dataUrl = onCaptureLobbyPhoto?.();
    if (!dataUrl) {
      showToast('Não foi possível capturar a imagem 3D agora.');
      return;
    }
    try {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `mini-hero-pro-${(displayNick || 'heroi').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('Foto do seu personagem salva em PNG!');
    } catch {
      showToast('Captura gerada com sucesso.');
    }
  };

  const hideLobbyHud = activeTab === 'lobby' && photoMode;

  return (
    <div className="fixed inset-0 z-20 w-full max-w-full overflow-hidden pointer-events-none flex flex-col justify-between pt-[var(--sat)] pb-[var(--sab)] pl-[var(--sal)] pr-[var(--sar)]">
      {/* Full-Lobby Christmas Backdrop Atmosphere on Non-3D Secondary Tabs (Perfil, Passe, Eventos, Carreira, Config) */}
      {christmasSceneEnabled && activeTab !== 'lobby' && activeTab !== 'armory' && activeTab !== 'shop' && (
        <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
          <img
            src={LOBBY_CHRISTMAS_ART_URL}
            alt=""
            className="w-full h-full object-cover object-center opacity-32 scale-105 blur-[3px] select-none"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#070f20]/82 via-[#091428]/76 to-[#060b16]/90" />
        </div>
      )}

      {/* Subtle Hardware-Accelerated Falling Snow Overlay across all Lobby Tabs */}
      {christmasSceneEnabled && !hideLobbyHud && (
        <div aria-hidden="true" className="fixed inset-0 z-[15] pointer-events-none overflow-hidden">
          {AMBIENT_SNOWFLAKES.map((f, idx) => (
            <span
              key={idx}
              className="mhp-xmas-ambient-flake absolute -top-3 rounded-full bg-white/85 shadow-[0_0_8px_rgba(224,242,254,0.9)]"
              style={
                {
                  left: f.left,
                  width: `${f.size}px`,
                  height: `${f.size}px`,
                  '--flake-dur': f.dur,
                  '--flake-delay': f.delay,
                  '--flake-drift': f.drift,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* The MINIHEROPRO Christmas billboard now stands cleanly in the 3D background on twin posts */}

      {/* Crisp 60FPS Projected Native HTML Lobby Nameplates (Zero WebGL Blur) */}
      {activeTab === 'lobby' && !hideLobbyHud && (
        <div
          ref={onLobbyNameplateMount}
          className="fixed inset-0 z-10 pointer-events-none overflow-hidden"
          style={{ opacity: 0 }}
        >
          <div
            data-lobby-slot="self"
            className="fixed top-0 left-0 will-change-transform select-none"
            style={{ opacity: 0 }}
          >
            <div
              className={`flex flex-col items-center px-3 py-1 rounded-lg border shadow-[0_6px_20px_rgba(0,0,0,0.65)] ${
                loadout.vf
                  ? 'bg-[#0b0f1a]/95 border-amber-400/75'
                  : 'bg-[#0a1322]/94 border-sky-400/55'
              }`}
            >
              <div className="flex items-center gap-1.5 leading-none">
                {loadout.vf && <VerifiedVBadge size="xs" />}
                {hasRoyaleLegendaryEquipped && <GoldenSkullBadgeSvg className="w-3.5 h-3.5 shrink-0" />}
                <span className="font-display text-[13px] font-extrabold tracking-wide text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] whitespace-nowrap">
                  {loadout.nick || 'Operador'}
                </span>
              </div>
              <span className="text-[9px] font-bold uppercase tracking-[1.2px] text-amber-300/90 mt-0.5 leading-none whitespace-nowrap">
                {activeHeroName}
                {localSquadReady ? ' · PRONTO' : ''}
              </span>
            </div>
          </div>

          {squadFriends.slice(0, 3).map((ally, idx) => (
            <div
              key={ally.id}
              data-lobby-slot={`squad_${idx}`}
              className="fixed top-0 left-0 will-change-transform select-none"
              style={{ opacity: 0 }}
            >
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#081524]/94 border border-sky-400/60 shadow-[0_4px_14px_rgba(0,0,0,0.6)]">
                {ally.verified && <VerifiedVBadge size="xs" />}
                <span className="font-display text-xs font-extrabold tracking-wide text-sky-100 whitespace-nowrap">
                  {ally.nick}
                </span>
                <span className="text-[9px] font-bold uppercase tracking-wider text-sky-400">
                  SQ{idx + 2}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Top Bar: Clean Hangar HUD on 'lobby', hidden in Split-Screen 3D Shop, Navigation Strip on sub-tabs */}
      {hideLobbyHud || activeTab === 'shop' ? null : activeTab === 'lobby' ? (
        <header className="relative z-20 w-full max-w-full min-w-0 flex items-center justify-between gap-1.5 sm:gap-2 px-1.5 sm:px-3 lg:px-5 pt-1.5 sm:pt-2.5 lg:pt-3.5 hud-contain">
          {/* Top Left: Compact Avatar + Banner Profile Card + Quick Recharge (+) */}
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 min-w-0 shrink">
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setModeDrawerOpen(false);
                setActiveTab('profile');
              }}
              className="group relative overflow-hidden rounded-[8px] sm:rounded-[10px] border border-white/20 hover:border-amber-400/75 text-left transition-all cursor-pointer shadow-lg min-w-0 shrink"
            >
              <BannerPlate
                bannerIndex={loadout.bn}
                className="flex items-center gap-1.5 sm:gap-2 px-1.5 sm:px-2.5 py-1 sm:py-1.5"
              >
                <AnimatedAvatar
                  avatarId={loadout.avatarId}
                  className="w-7 h-7 sm:w-8 sm:h-8 lg:w-10 lg:h-10 shadow shrink-0"
                  roundedClass="rounded-md sm:rounded-lg"
                />
                <div className="min-w-0 drop-shadow">
                  <div className="flex items-center gap-1">
                    {loadout.vf && <VerifiedVBadge size="xs" />}
                    {inventory.vipPlan && (
                      <span className="hidden sm:inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-purple-600 text-white text-[8px] font-black uppercase leading-none">
                        <Crown className="w-2.5 h-2.5" />
                        VIP
                      </span>
                    )}
                    {inventory.prem && (
                      <ElitePassEmblemSvg className="w-3.5 h-3.5 shrink-0" />
                    )}
                    {hasRoyaleLegendaryEquipped && (
                      <GoldenSkullBadgeSvg className="w-3.5 h-3.5 shrink-0 golden-skull-glow" />
                    )}
                    <span
                      className={`font-display text-[11px] sm:text-xs lg:text-sm font-extrabold tracking-wide truncate max-w-[68px] sm:max-w-[110px] lg:max-w-[155px] ${
                        hasRoyaleLegendaryEquipped
                          ? 'royale-gold-nick'
                          : inventory.prem
                            ? 'elite-pass-name'
                            : 'text-white'
                      }`}
                    >
                      {displayNick}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[9px] sm:text-[10px] font-mono-num text-slate-100 leading-tight mt-0.5">
                    <span className="text-amber-300 font-extrabold drop-shadow">NV.{passLevel}</span>
                    <span className="hidden md:inline text-[10px] font-semibold text-slate-200/85 truncate max-w-[96px]">
                      {rankInfo.fullLabel}
                    </span>
                  </div>
                </div>
              </BannerPlate>
            </button>

            {/* Moedas (Dinheiro) & Diamantes (Dimas) compacto e sempre dentro da tela */}
            <div className="h-8 sm:h-9 lg:h-10 flex items-center rounded-[8px] sm:rounded-[10px] bg-[#0b111d]/92 border border-white/15 shadow-[0_6px_18px_rgba(0,0,0,0.45)] overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => openRechargeModal('coins')}
                title="Saldo de Dinheiro (Moedas) — Clique para recarregar"
                className="h-full px-1.5 sm:px-2 flex items-center gap-1 text-[10px] sm:text-xs font-mono-num font-extrabold text-amber-200 hover:bg-amber-400/12 transition-colors cursor-pointer"
              >
                <Coins className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400 shrink-0" />
                <span>{inventory.g.toLocaleString('pt-BR')}</span>
              </button>
              <div className="w-px h-4 bg-white/15 shrink-0" />
              <button
                type="button"
                onClick={() => openRechargeModal('diamonds')}
                title="Saldo de Diamantes (Dimas) — Clique para comprar dimas"
                className="h-full px-1.5 sm:px-2 flex items-center gap-1 text-[10px] sm:text-xs font-mono-num font-extrabold text-sky-200 hover:bg-sky-400/12 transition-colors cursor-pointer"
              >
                <Diamond className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-400 shrink-0" />
                <span>{inventory.d.toLocaleString('pt-BR')}</span>
              </button>
              <button
                type="button"
                onClick={() => openRechargeModal('diamonds')}
                title="Comprar Diamantes (Dimas), Moedas ou Planos VIP (PIX / Cartão / Boleto)"
                className="h-full px-1.5 sm:px-2 bg-gradient-to-b from-sky-400 to-blue-600 hover:from-sky-300 hover:to-blue-500 border-l border-sky-200/40 text-slate-950 font-black text-xs flex items-center gap-0.5 cursor-pointer transition-transform active:scale-95"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <Gem className="w-3 h-3 hidden lg:block" />
              </button>
            </div>
          </div>

          {/* Top Center (Desktop XL): Sleek Mode Carousel & Cinematic Map Selector Trigger */}
          <div className="hidden xl:flex pointer-events-auto relative flex-col items-center gap-1 shrink min-w-0">
            <div className="flex items-center gap-2 bg-[#0c1322]/94 border border-white/14 rounded-xl px-2 py-1 shadow-xl">
              <button
                type="button"
                aria-label="Modo anterior"
                onClick={() => cycleHangarMode(-1)}
                className="w-7 h-7 rounded-md bg-white/6 hover:bg-amber-400/20 text-slate-100 hover:text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(true);
                }}
                className="text-center min-w-[180px] px-2 cursor-pointer group"
                title="Abrir seleção cinemática de modos e mapas"
              >
                <div className="text-[10px] uppercase tracking-[1.2px] text-slate-400 font-semibold leading-none flex items-center justify-center gap-1">
                  <Compass className="w-3 h-3 text-amber-400" />
                  <span>{getMapMeta(loadout.mapId).name}</span>
                </div>
                <div className="font-display text-sm font-extrabold text-slate-50 group-hover:text-amber-300 tracking-wide mt-0.5 truncate transition-colors">
                  {activeModeDef.label}
                </div>
              </button>
              <button
                type="button"
                aria-label="Próximo modo"
                onClick={() => cycleHangarMode(1)}
                className="w-7 h-7 rounded-md bg-white/6 hover:bg-amber-400/20 text-slate-100 hover:text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Clean Segmented Classic / Ranked + Quick BR Island Switch */}
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-0.5 bg-[#0b111e]/94 border border-white/12 rounded-lg p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => update({ matchMode: 'classic' })}
                  className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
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
                  className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                    loadout.matchMode === 'ranked'
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  RANKEADA · {rankInfo.fullLabel}
                </button>
              </div>

              {!isClashMode && (
                <div className="inline-flex items-center gap-0.5 bg-[#0b111e]/94 border border-white/10 rounded-lg p-0.5 text-[10px] font-bold">
                  {MAP_LIST.map((mp) => {
                    const isActiveMap = loadout.mapId === mp.id;
                    return (
                      <button
                        key={mp.id}
                        type="button"
                        onClick={() => update({ gameFormat: 'br', mapId: mp.id })}
                        className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          isActiveMap
                            ? mp.id === 'a_ilha'
                              ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60'
                              : mp.id === 'novo_recomeco'
                                ? 'bg-sky-500/25 text-sky-200 border border-sky-400/60'
                                : mp.id === 'ilha_tropical'
                                  ? 'bg-teal-500/25 text-teal-200 border border-teal-400/60'
                                  : 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        {mp.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Top Right: Compact Hangar Utility Icons — Notifications, Graphics & Config ALWAYS Visible Inside Viewport */}
          <div className="pointer-events-auto flex items-center justify-end gap-1 sm:gap-1.5 min-w-0 shrink-0">
            {(() => {
              const netReachable = mpConnected || (mpFallbackHttp && typeof mpLatencyMs === 'number');
              const gfxLabel = ['BAIXO', 'MÉDIO', 'ALTO', 'ULTRA'][loadout.q] ?? 'ALTO';
              const targetGoal = loadout.targetFps ?? 120;
              const lobbyFrameMs = (1000 / Math.max(1, lobbyFps)).toFixed(1);
              const fpsTone =
                lobbyFps >= (targetGoal >= 120 ? 85 : 55)
                  ? 'text-emerald-300'
                  : lobbyFps >= (targetGoal >= 120 ? 52 : 42)
                    ? 'text-sky-300'
                    : lobbyFps >= 32
                      ? 'text-amber-300'
                      : 'text-rose-300';
              const pingTone = !netReachable
                ? typeof mpLatencyMs === 'number'
                  ? 'text-amber-300'
                  : 'text-rose-300'
                : typeof mpLatencyMs === 'number'
                  ? mpLatencyMs <= 55
                    ? 'text-emerald-300'
                    : mpLatencyMs <= 110
                      ? 'text-sky-300'
                      : mpLatencyMs <= 175
                        ? 'text-amber-300'
                        : 'text-rose-300'
                  : 'text-emerald-300';
              const pingLabel =
                typeof mpLatencyMs === 'number'
                  ? `${mpLatencyMs}ms`
                  : mpConnected
                    ? 'OK'
                    : 'RECON';
              return (
                <div
                  title={`Unreal Engine 5.9 · ${lobbyFps} FPS (${lobbyFrameMs}ms · ${gfxLabel}) · ${
                    netReachable
                      ? `Servidor Ultra-Low Latency · ${onlinePlayersCount} jogadores${
                          typeof mpLatencyMs === 'number'
                            ? ` · Ping ${mpLatencyMs}ms (±${mpJitterMs}ms · ${mpStabilityPct}% estável)`
                            : ''
                        }${mpFallbackHttp ? ' · Rota HTTP Ativa' : ''}`
                      : 'Reconectando automaticamente ao servidor...'
                  }`}
                  className="flex items-center gap-1.5 h-8 lg:h-9 px-2 rounded-lg bg-[#080e1a]/92 border border-white/15 font-mono-num text-[10px] font-bold select-none shrink-0"
                >
                  <span className="hidden lg:inline text-[8.5px] font-display font-bold tracking-wider text-amber-300/95">
                    UE 5.9
                  </span>
                  <span className="hidden lg:inline h-3 w-px bg-white/15" />
                  <span className={`inline-flex items-center gap-0.5 ${fpsTone}`}>
                    <span>{lobbyFps}</span>
                    <span className="text-[8.5px] opacity-80">FPS</span>
                    <span className="hidden sm:inline text-[8.5px] text-slate-300/80 ml-1">{lobbyFrameMs}ms</span>
                    <span className="hidden xl:inline text-[8px] px-1 py-0.2 rounded bg-white/8 text-slate-200/90 ml-0.5 tracking-wider">
                      {gfxLabel}
                    </span>
                  </span>
                  <span className="h-3 w-px bg-white/15" />
                  <span className={`inline-flex items-center gap-1 ${pingTone}`}>
                    <NetworkSignalBarsSvg pingMs={mpLatencyMs ?? null} connected={netReachable} className="w-3.5 h-3 shrink-0" />
                    <span>{pingLabel}</span>
                    {netReachable && typeof mpLatencyMs === 'number' && (
                      <span className="hidden xl:inline text-[8.5px] opacity-75">±{mpJitterMs}</span>
                    )}
                  </span>
                </div>
              );
            })()}

            {/* Google Auth & Cloud Sync Account Control */}
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setCloudModalOpen(true);
              }}
              title={
                fbUser
                  ? `Conta Google: ${fbUser.displayName || fbUser.email || 'Conectada'} · Progresso salvo na nuvem`
                  : 'Entrar com Google para salvar seu progresso na nuvem'
              }
              className={`h-7 sm:h-8 lg:h-9 rounded-lg border flex items-center justify-center gap-1 px-1.5 sm:px-2 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
                fbUser
                  ? 'bg-[#0b1628]/92 hover:bg-[#13233d] border-sky-400/50 text-sky-100'
                  : 'bg-white/95 hover:bg-white border-white text-slate-900 shadow-md'
              }`}
            >
              {fbUser ? (
                <>
                  {fbUser.photoURL ? (
                    <img
                      src={fbUser.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 sm:w-5 sm:h-5 rounded-full object-cover border border-sky-300/70 shrink-0"
                    />
                  ) : (
                    <Cloud className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300 shrink-0" />
                  )}
                  <span className="hidden lg:inline max-w-[78px] truncate">
                    {fbUser.displayName?.split(' ')[0] || 'Nuvem'}
                  </span>
                  {fbSyncStatus === 'syncing' ? (
                    <Loader2 className="w-2.5 h-2.5 text-sky-300 animate-spin shrink-0" />
                  ) : (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        fbSyncStatus === 'error' ? 'bg-rose-400' : 'bg-emerald-400'
                      }`}
                    />
                  )}
                </>
              ) : (
                <>
                  {fbSigningIn ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-700 shrink-0" />
                  ) : (
                    <GoogleLogoSvg className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="hidden lg:inline whitespace-nowrap">Entrar</span>
                </>
              )}
            </button>

            {/* Daily 7-Day Check-in Button */}
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setDailyCheckinOpen(true);
              }}
              title="Check-in Diário (7 Dias de Recompensas)"
              className="relative w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 hover:border-amber-400/60 text-amber-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <CalendarCheck2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {dailyCanClaim && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-3.5 px-0.5 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-mono-num font-black flex items-center justify-center leading-none">
                  1
                </span>
              )}
            </button>

            {/* Global Leaderboard Button */}
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setLeaderboardOpen(true);
              }}
              title="Placar Global (Ranking de Patentes, Vitórias e Abates)"
              className="hidden sm:flex w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 hover:border-amber-400/60 text-amber-300 items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            {/* Mailbox & Codiguin Button */}
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setMailboxInitialTab('mail');
                setMailboxOpen(true);
              }}
              title="Correio Oficial & Resgate de Codiguin"
              className="relative w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 hover:border-amber-400/60 text-sky-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Gift className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {unclaimedMailCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-3.5 px-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-mono-num font-black flex items-center justify-center leading-none">
                  {unclaimedMailCount}
                </span>
              )}
            </button>

            {/* Photo / Clean Lobby Mode Button */}
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setEmoteWheelOpen(false);
                setModeDrawerOpen(false);
                setPhotoMode(true);
              }}
              title="Modo Foto / Lobby Limpo (Ocultar menus e girar 360°)"
              className="hidden md:flex w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 hover:border-sky-400/60 text-slate-200 hover:text-sky-200 items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            {/* Notifications Button (ALWAYS VISIBLE) */}
            {onOpenNotifications && (
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  onOpenNotifications();
                }}
                title="Notificações do Jogo"
                className="relative w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 hover:border-amber-400/50 text-amber-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[14px] h-3.5 px-0.5 rounded-full bg-rose-600 text-white text-[9px] font-mono-num font-bold flex items-center justify-center leading-none">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>
            )}

            {/* Set do Natalzão · MC Fejuca Lobby Music Bar */}
            <div className="codm-panel-in flex items-center gap-1 h-7 sm:h-8 lg:h-9 px-1.5 sm:px-2 rounded-lg bg-[#0f141e]/90 border border-amber-400/35 shadow-[0_0_12px_rgba(250,204,21,0.14)] shrink-0">
              <button
                type="button"
                data-codm-sfx="tab"
                onClick={() => {
                  const nextMu = !loadout.mu;
                  update({ mu: nextMu, sd: nextMu ? true : loadout.sd });
                }}
                title={
                  loadout.mu && loadout.sd
                    ? `Pausar música do lobby: ${lobbyMusicTrack?.title ?? 'Set do Natalzão'}`
                    : `Tocar música do lobby: ${lobbyMusicTrack?.title ?? 'Set do Natalzão · MC Fejuca'}`
                }
                className="codm-btn flex items-center gap-1.5 min-w-0 cursor-pointer"
              >
                {loadout.mu && loadout.sd ? (
                  <span className="flex items-end gap-[2px] h-3.5 w-3.5 justify-center shrink-0" aria-hidden="true">
                    <span className="codm-eq-bar w-[2.5px] h-full bg-amber-400 rounded-[1px]" style={{ animationDelay: '0ms' }} />
                    <span className="codm-eq-bar w-[2.5px] h-full bg-yellow-300 rounded-[1px]" style={{ animationDelay: '160ms' }} />
                    <span className="codm-eq-bar w-[2.5px] h-full bg-amber-500 rounded-[1px]" style={{ animationDelay: '310ms' }} />
                  </span>
                ) : (
                  <Music2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span className="hidden md:flex flex-col items-start leading-none max-w-[116px] lg:max-w-[144px] text-left">
                  <span className="text-[9.5px] font-display font-bold uppercase tracking-wider text-amber-300 truncate w-full">
                    {lobbyMusicTrack?.title ?? 'Set do Natalzão'}
                  </span>
                  <span className="text-[8px] font-semibold text-slate-300/90 truncate w-full mt-0.5">
                    {lobbyMusicTrack?.artist ?? 'MC Fejuca · Funk Natal'}
                  </span>
                </span>
              </button>
              {onSelectLobbyMusicFile && (
                <>
                  <input
                    ref={musicFileInputRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        onSelectLobbyMusicFile(file);
                        if (!loadout.mu || !loadout.sd) {
                          update({ mu: true, sd: true });
                        }
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    data-codm-sfx="click"
                    onClick={() => musicFileInputRef.current?.click()}
                    title="Carregar MP3 do celular/PC para tocar no Lobby"
                    className="codm-btn w-5 h-5 sm:w-6 sm:h-6 rounded bg-white/5 hover:bg-amber-400/20 text-slate-300 hover:text-amber-300 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Upload className="w-3 h-3" />
                  </button>
                  {lobbyMusicTrack?.isCustom && onResetLobbyMusic && (
                    <button
                      type="button"
                      data-codm-sfx="back"
                      onClick={onResetLobbyMusic}
                      title="Voltar para o beat Set do Natalzão (MC Fejuca)"
                      className="codm-btn w-5 h-5 sm:w-6 sm:h-6 rounded bg-white/5 hover:bg-rose-500/25 text-slate-300 hover:text-rose-300 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Global Lobby Voice Chat / Microphone Control */}
            {onToggleMic && (
              <div className="relative flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-codm-sfx="click"
                  onClick={() => {
                    onUiClick();
                    onToggleMic();
                  }}
                  title={
                    lobbyVoice?.micEnabled
                      ? 'Microfone Ligado (clique para silenciar)'
                      : 'Ligar Microfone para falar com todos no Lobby e na Partida'
                  }
                  className={`codm-btn h-7 sm:h-8 lg:h-9 px-1.5 sm:px-2 rounded-lg border flex items-center gap-1 text-[10px] font-bold transition-colors cursor-pointer ${
                    lobbyVoice?.micEnabled
                      ? lobbyVoice.speaking
                        ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                        : 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
                      : 'bg-[#0f141e]/90 border-white/15 hover:border-amber-400/50 text-slate-300 hover:text-white'
                  }`}
                >
                  {lobbyVoice?.micEnabled ? (
                    <Mic className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <MicOff className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="hidden sm:inline font-display uppercase tracking-wider text-[9.5px]">
                    {lobbyVoice?.micEnabled ? 'VOZ ON' : 'MIC'}
                  </span>
                </button>
                <button
                  type="button"
                  data-codm-sfx="tab"
                  onClick={() => {
                    onUiClick();
                    setLobbyVoicePopoverOpen((v) => !v);
                  }}
                  title="Configurar Microfone & Canal de Voz"
                  className={`codm-btn h-7 sm:h-8 lg:h-9 px-1.5 rounded-lg border flex items-center gap-1 text-[9.5px] font-bold cursor-pointer ${
                    lobbyVoicePopoverOpen
                      ? 'bg-amber-400/20 border-amber-400/70 text-amber-200'
                      : 'bg-[#0f141e]/90 border-white/15 hover:border-amber-400/50 text-slate-300 hover:text-white'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono-num text-[9px]">
                    {lobbyVoice ? lobbyVoice.connectedPeersCount : 0}
                  </span>
                </button>

                {lobbyVoicePopoverOpen && (
                  <div className="codm-panel-in absolute top-10 right-0 z-50 w-[238px] rounded-lg bg-[#0b1220]/98 border border-amber-400/40 p-2.5 space-y-2 shadow-2xl">
                    <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                      <span className="font-display text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Microfone Global
                      </span>
                      <button
                        type="button"
                        onClick={() => setLobbyVoicePopoverOpen(false)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                        aria-label="Fechar controle de microfone"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={onToggleMic}
                        className={`h-7 px-1.5 rounded border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                          lobbyVoice?.micEnabled
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                            : 'bg-slate-900 border-white/15 text-slate-300'
                        }`}
                      >
                        {lobbyVoice?.micEnabled ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                        <span>{lobbyVoice?.micMode === 'off' ? 'Off' : lobbyVoice?.micMode === 'ptt' ? 'PTT' : 'Aberto'}</span>
                      </button>
                      {onCycleVoiceMode && (
                        <button
                          type="button"
                          onClick={onCycleVoiceMode}
                          className="h-7 px-1.5 rounded bg-slate-900 border border-white/15 text-[10px] font-semibold text-slate-200 cursor-pointer"
                        >
                          Modo
                        </button>
                      )}
                      {onToggleVoiceChannel && (
                        <button
                          type="button"
                          onClick={onToggleVoiceChannel}
                          className={`h-7 px-1.5 rounded border text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                            lobbyVoice?.voiceChannel === 'squad'
                              ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                              : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                          }`}
                        >
                          <Radio className="w-3 h-3" />
                          <span>{lobbyVoice?.voiceChannel === 'squad' ? 'Squad' : 'Todos'}</span>
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[9.5px] text-slate-300">
                      <div className="flex-1 h-1.5 bg-black/75 rounded overflow-hidden">
                        <div
                          className={`h-full transition-all duration-75 ${lobbyVoice?.speaking ? 'bg-emerald-400' : 'bg-amber-300'}`}
                          style={{ width: `${Math.round((lobbyVoice?.micLevel ?? 0) * 100)}%` }}
                        />
                      </div>
                      <span className="font-mono-num shrink-0">
                        {lobbyVoice?.micPermission === 'denied'
                          ? 'Permita o mic'
                          : lobbyVoice?.wsConnected
                            ? `${lobbyVoice.connectedPeersCount} na voz${lobbyVoice.relayActive ? ' · Relay' : ''}`
                            : 'Conectando…'}
                      </span>
                    </div>
                    {lobbyVoice && lobbyVoice.nearbySpeakers.length > 0 && (
                      <div className="pt-1 border-t border-white/10 space-y-1 max-h-28 overflow-y-auto">
                        {lobbyVoice.nearbySpeakers.map((sp) => (
                          <div key={sp.peerId} className="flex items-center justify-between gap-2 text-[10px]">
                            <span
                              className={`truncate font-semibold ${
                                sp.muted ? 'text-slate-500 line-through' : sp.speaking ? 'text-emerald-300' : 'text-slate-200'
                              }`}
                            >
                              {sp.isSquad ? '★ ' : ''}
                              {sp.nick}
                            </span>
                            {onToggleMuteVoicePeer && (
                              <button
                                type="button"
                                onClick={() => onToggleMuteVoicePeer(sp.peerId)}
                                className="p-0.5 text-slate-300 hover:text-white cursor-pointer"
                              >
                                {sp.muted ? <VolumeX className="w-3 h-3 text-rose-400" /> : <Volume2 className="w-3 h-3" />}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Graphics & FPS Button (ALWAYS VISIBLE) */}
            <button
              type="button"
              data-codm-sfx="tab"
              onClick={() => {
                onUiClick();
                setGraphicsOpen(true);
              }}
              title="Gráficos & FPS"
              className="codm-btn w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 hover:border-amber-400/50 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            {/* Settings / Config Button (ALWAYS VISIBLE) */}
            <button
              type="button"
              data-codm-sfx="tab"
              onClick={() => {
                onUiClick();
                setModeDrawerOpen(false);
                setActiveTab('settings');
              }}
              title="Configurações & Controles"
              className="codm-btn w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 hover:border-amber-400/50 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={() => update({ sd: !loadout.sd })}
              title={loadout.sd ? 'Silenciar áudio' : 'Ativar áudio'}
              className="codm-btn hidden sm:flex w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-lg bg-[#0f141e]/88 hover:bg-[#192336] border border-white/15 text-slate-200 hover:text-white items-center justify-center cursor-pointer shrink-0"
            >
              {loadout.sd ? <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />}
            </button>
          </div>
        </header>
      ) : (
        <header className="codm-panel-in relative z-20 pointer-events-auto w-full min-w-0 flex items-center justify-between gap-2 lg:gap-4 px-3 sm:px-5 py-2 bg-[#0a111c]/95 border-b border-amber-400/20 shadow-[0_6px_24px_rgba(0,0,0,0.5)]">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-codm-sfx="back"
              onClick={() => {
                onUiClick();
                onClearPreview?.();
                setActiveTab('lobby');
                onTriggerHeroPose?.();
              }}
              className="codm-btn flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-400/18 hover:bg-amber-400/30 border border-amber-400/50 text-amber-200 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar ao Lobby</span>
            </button>
            <div className="hidden sm:flex items-center">
              <AnimatedChristmasLogo variant="compact" />
            </div>
          </div>

          <nav className="flex-1 min-w-0 flex items-center justify-start xl:justify-center gap-1 sm:gap-1.5 overflow-x-auto game-scroll">
            {NAV_TABS.filter((t) => t.id !== 'lobby').map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-codm-sfx="tab"
                  onClick={() => {
                    onUiClick();
                    setActiveTab(t.id);
                  }}
                  className={`codm-btn px-3 py-1.5 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-slate-950 shadow-[0_0_12px_rgba(250,204,21,0.35)]'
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
      <div className="relative flex-1 min-h-0 flex items-center justify-between px-1.5 sm:px-3 lg:px-5 py-1 sm:py-1.5 overflow-hidden">
        {/* HANGAR LOBBY HUD (Unobstructed 3D Hangar Center, Flex-Aligned Rails Never Collide with Header/Footer) */}
        {activeTab === 'lobby' && !hideLobbyHud && (
          <>
            {/* Left Vertical Hangar Navigation Stack with Artwork Thumbnails */}
            <aside className="pointer-events-auto flex flex-col gap-1 sm:gap-1.5 max-h-full overflow-y-auto game-scroll w-[114px] sm:w-[138px] lg:w-[164px] z-10 hud-contain">
              <button
                type="button"
                onClick={() => openShop2026('featured')}
                className="group relative w-full text-left pl-1 pr-1.5 py-1 sm:py-1.5 [@media(max-height:480px)]:py-0.5 rounded-lg bg-gradient-to-r from-amber-500/25 via-orange-500/18 to-[#0f141e]/92 hover:from-amber-500/35 border border-amber-400/75 text-amber-100 font-display text-[9px] sm:text-[10px] lg:text-[11px] font-black tracking-wider transition-all cursor-pointer flex items-center justify-between gap-1 shadow-[0_0_16px_rgba(245,158,11,0.2)] shrink-0"
              >
                <div className="flex items-center gap-1 min-w-0">
                  <ShopItemThumb
                    src={SHOP_ART.lobbyShop}
                    alt="Loja Oficial"
                    className="w-5 h-5 sm:w-6 sm:h-6 rounded-md border border-amber-300/75"
                  />
                  <span className="truncate">LOJA 2026</span>
                </div>
                <span className="px-1 py-0.5 rounded bg-amber-400 text-slate-950 text-[7px] sm:text-[8px] font-black leading-none shrink-0">
                  NEW
                </span>
              </button>

              <button
                type="button"
                onClick={() => openShop2026('mystery')}
                className="group relative w-full text-left pl-1 pr-1.5 py-1 sm:py-1.5 [@media(max-height:480px)]:py-0.5 rounded-lg bg-gradient-to-r from-rose-950/90 via-fuchsia-950/82 to-[#0f141e]/92 hover:from-rose-900/90 border border-rose-400/65 text-rose-100 font-display text-[9px] sm:text-[10px] lg:text-[11px] font-black tracking-wider transition-all cursor-pointer flex items-center justify-between gap-1 shrink-0"
              >
                <div className="flex items-center gap-1 min-w-0">
                  <ShopItemThumb
                    src={SHOP_ART.lobbyMystery}
                    alt="Loja Misteriosa"
                    className="w-5 h-5 sm:w-6 sm:h-6 rounded-md border border-rose-300/70"
                  />
                  <span className="truncate">MISTERIOSA</span>
                </div>
                <span className="px-1 py-0.5 rounded bg-rose-500 text-white text-[7px] sm:text-[8px] font-black leading-none shrink-0">
                  -90%
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(false);
                  setSorteRoyaleOpen(true);
                }}
                className="w-full text-left pl-1 pr-1.5 py-1 sm:py-1.5 [@media(max-height:480px)]:py-0.5 rounded-lg bg-gradient-to-r from-sky-950/88 to-[#0f141e]/92 hover:from-sky-900/88 border border-sky-400/55 text-sky-100 font-display text-[9px] sm:text-[10px] lg:text-[11px] font-extrabold tracking-wider transition-colors cursor-pointer flex items-center justify-between gap-1 shrink-0"
              >
                <div className="flex items-center gap-1 min-w-0">
                  <ShopItemThumb
                    src={SHOP_ART.lobbySorteRoyale}
                    alt="Sorte Royale"
                    className="w-5 h-5 sm:w-6 sm:h-6 rounded-md border border-sky-300/65"
                  />
                  <span className="truncate">SORTE ROYALE</span>
                </div>
                <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(false);
                  setVaultEventsModal({ open: true, mode: 'vault' });
                }}
                className="w-full text-left pl-1 pr-1.5 py-1 sm:py-1.5 [@media(max-height:480px)]:py-0.5 rounded-lg bg-[#0f141e]/88 hover:bg-[#1a2234]/94 border border-white/14 hover:border-amber-400/50 text-slate-200 hover:text-amber-200 font-display text-[9px] sm:text-[10px] lg:text-[11px] font-bold tracking-wider transition-colors cursor-pointer flex items-center justify-between gap-1 shrink-0"
              >
                <div className="flex items-center gap-1 min-w-0">
                  <ShopItemThumb
                    src={SHOP_ART.lobbyVault}
                    alt="Cofre e Presets"
                    className="w-5 h-5 sm:w-6 sm:h-6 rounded-md border border-white/20"
                  />
                  <span className="truncate">COFRE</span>
                </div>
                <span className="text-[8px] font-mono-num text-amber-300/90 font-bold shrink-0">1·2·3</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(false);
                  setActiveTab('armory');
                }}
                className="w-full text-left pl-1 pr-1.5 py-1 sm:py-1.5 [@media(max-height:480px)]:py-0.5 rounded-lg bg-[#0f141e]/88 hover:bg-[#1a2234]/94 border border-white/14 hover:border-amber-400/50 text-slate-200 hover:text-amber-200 font-display text-[9px] sm:text-[10px] lg:text-[11px] font-bold tracking-wider transition-colors cursor-pointer flex items-center gap-1 shrink-0"
              >
                <ShopItemThumb
                  src={SHOP_ART.lobbyArmory}
                  alt="Armas e Heróis"
                  className="w-5 h-5 sm:w-6 sm:h-6 rounded-md border border-white/20"
                />
                <span className="truncate">ARMAS &amp; HERÓIS</span>
              </button>

              {/* DIMAS ROYALE Lobby Rail Entry */}
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setModeDrawerOpen(false);
                  setDimasRoyaleOpen(true);
                }}
                className="group relative w-full text-left pl-1 pr-1.5 py-1 sm:py-1.5 [@media(max-height:480px)]:py-0.5 rounded-lg bg-gradient-to-r from-amber-950/92 via-orange-950/88 to-[#121622]/92 hover:from-amber-900/95 hover:to-orange-900/90 border border-amber-400/80 shadow-[0_0_16px_rgba(245,158,11,0.28)] transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
              >
                <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-md overflow-hidden border border-amber-300/80 bg-slate-950 shrink-0">
                  {!brokenRoyaleLogo ? (
                    <img
                      src={royaleState.activeSeason.logoImg}
                      alt="Logo Dimas Royale"
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenRoyaleLogo(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Flame className="w-3.5 h-3.5 text-amber-300 m-auto mt-0.5" />
                  )}
                </div>
                <div className="min-w-0 leading-none">
                  <div className="font-display text-[9px] sm:text-[10px] lg:text-[11px] font-black tracking-wider text-amber-200 group-hover:text-yellow-100 truncate">
                    DIMAS ROYALE
                  </div>
                  <div className="text-[8px] font-mono-num font-bold text-orange-300 mt-0.5 truncate">
                    {royaleState.daysLeft}d · Fogo Real
                  </div>
                </div>
              </button>
            </aside>

            {/* Right Compact Quick-Action Rail with Artwork + Live Lobby News Card */}
            <aside className="pointer-events-auto flex flex-col items-end gap-1 sm:gap-1.5 max-h-full overflow-y-auto game-scroll w-[124px] sm:w-[156px] lg:w-[202px] z-10 hud-contain">
              <div className="flex flex-col gap-1 sm:gap-1.5 w-[116px] sm:w-[140px] lg:w-[162px] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setModeDrawerOpen(false);
                    onOpenFriends();
                  }}
                  className="relative w-full pl-1 pr-2 py-1 sm:py-1.5 [@media(max-height:480px)]:py-0.5 rounded-lg bg-[#0f141e]/88 hover:bg-[#1a2234]/94 border border-white/14 hover:border-sky-400/60 text-slate-100 font-display text-[9px] sm:text-[10px] lg:text-[11px] font-bold tracking-wider flex items-center justify-between gap-1 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1 min-w-0">
                    <ShopItemThumb
                      src={SHOP_ART.lobbyFriends}
                      alt="Amigos e Squad"
                      className="w-5 h-5 sm:w-6 sm:h-6 rounded-md border border-sky-400/40"
                    />
                    <span className="truncate">AMIGOS</span>
                  </div>
                  <span className="font-mono-num text-[10px] text-emerald-300 font-bold shrink-0">
                    {onlineFriendsCount}
                  </span>
                  {pendingRequestsCount > 0 && (
                    <span className="absolute -top-1 -right-1 px-1 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-mono-num font-bold leading-none">
                      +{pendingRequestsCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setModeDrawerOpen(false);
                    setVaultEventsModal({ open: true, mode: 'events' });
                  }}
                  className="relative w-full pl-1 pr-2 py-1 sm:py-1.5 [@media(max-height:480px)]:py-0.5 rounded-lg bg-gradient-to-r from-emerald-950/90 to-[#0f141e]/92 hover:from-emerald-900/85 border border-emerald-400/55 text-emerald-100 font-display text-[9px] sm:text-[10px] lg:text-[11px] font-extrabold tracking-wider flex items-center justify-between gap-1 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1 min-w-0">
                    <ShopItemThumb
                      src={SHOP_ART.lobbyEvents}
                      alt="Eventos 2026"
                      className="w-5 h-5 sm:w-6 sm:h-6 rounded-md border border-emerald-400/50"
                    />
                    <span className="truncate">EVENTOS</span>
                  </div>
                  <Gift className="w-3 h-3 text-amber-300 shrink-0" />
                  {dailyCanClaim && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-[#070b14]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setModeDrawerOpen(false);
                    setActiveTab('pass');
                  }}
                  className="w-full pl-1 pr-2 py-1 sm:py-1.5 [@media(max-height:480px)]:py-0.5 rounded-lg bg-[#0f141e]/88 hover:bg-[#1a2234]/94 border border-amber-400/35 hover:border-amber-400 text-amber-300 font-display text-[9px] sm:text-[10px] lg:text-[11px] font-bold tracking-wider flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <ShopItemThumb
                    src={SHOP_ART.lobbyPass}
                    alt="Passe Elite"
                    className="w-5 h-5 sm:w-6 sm:h-6 rounded-md border border-amber-400/50"
                  />
                  <span className="truncate">PASSE ELITE</span>
                </button>
              </div>

              {/* Persistent Hangar News & Updates Preview Card (collapses thumbnail on short landscape viewports so it NEVER overlaps START) */}
              <div
                className={`w-full rounded-xl overflow-hidden bg-[#0c121e]/92 border shadow-xl ${
                  hasPendingServerUpdate ? 'border-amber-400/80 ring-1 ring-amber-400/40' : 'border-white/16'
                }`}
              >
                <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-white/10 [@media(max-height:540px)]:border-b-0 bg-[#080d16]/90">
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      setModeDrawerOpen(false);
                      setNewsModalOpen(true);
                    }}
                    className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-display font-extrabold tracking-wider text-amber-300 hover:text-amber-200 cursor-pointer min-w-0"
                  >
                    <img
                      src={EDON_DEV_BANNER_URL}
                      alt="EDON"
                      className="w-5 h-3.5 rounded-[3px] object-cover border border-amber-400/60 shrink-0"
                    />
                    <span className="truncate">{hasPendingServerUpdate ? 'ATUALIZAÇÃO' : `ANÚNCIOS · ${APP_VERSION}`}</span>
                  </button>
                  <div className="flex items-center gap-1">
                    {lobbyNewsItems.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onUiClick();
                          setActiveNewsIdx(idx);
                        }}
                        aria-label={`Ver destaque ${item.tabLabel}`}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          idx === activeNewsIdx ? 'w-4 bg-amber-400' : 'w-1.5 bg-white/25 hover:bg-white/50'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setModeDrawerOpen(false);
                    if (activeNewsItem.id === 'royale') {
                      setDimasRoyaleOpen(true);
                    } else {
                      setNewsModalOpen(true);
                    }
                  }}
                  className="group relative block w-full aspect-[16/9] overflow-hidden text-left cursor-pointer bg-slate-950"
                >
                  {!brokenNewsImgs[activeNewsItem.id] ? (
                    <img
                      src={activeNewsItem.image}
                      alt={activeNewsItem.imageAlt}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenNewsImgs((prev) => ({ ...prev, [activeNewsItem.id]: true }))
                      }
                      className="w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
                    />
                  ) : (
                    <div className={`w-full h-full bg-gradient-to-br ${activeNewsItem.fallbackGradient}`} />
                  )}
                  <div
                    className={`absolute inset-0 bg-gradient-to-t ${
                      activeNewsItem.id === 'edon_dev'
                        ? 'from-[#060a12]/72 via-transparent to-transparent'
                        : 'from-[#060a12] via-[#060a12]/48 to-transparent'
                    }`}
                  />
                  {activeNewsItem.logoImg && !brokenRoyaleLogo && (
                    <div className="absolute top-1.5 right-1.5 w-8 h-8 rounded-lg overflow-hidden border border-amber-400/85 bg-slate-950 shadow-[0_0_12px_rgba(245,158,11,0.65)]">
                      <img
                        src={activeNewsItem.logoImg}
                        alt="Logo oficial da arma do Dimas Royale"
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenRoyaleLogo(true)}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  {activeNewsItem.id !== 'edon_dev' && (
                    <div className="absolute inset-x-0 bottom-0 p-2 sm:p-2.5">
                      <div className={`text-[9px] font-extrabold uppercase tracking-wider truncate ${activeNewsItem.accentText}`}>
                        {activeNewsItem.tabLabel}
                      </div>
                      <div className="font-display text-[11px] sm:text-xs font-extrabold text-white leading-tight line-clamp-2 mt-0.5">
                        {activeNewsItem.title}
                      </div>
                    </div>
                  )}
                </button>
                {hasPendingServerUpdate && onForceUpdate && (
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onForceUpdate();
                    }}
                    className="w-full py-1.5 px-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    Aplicar Atualização {serverAppVersion} Agora
                  </button>
                )}
              </div>
            </aside>
          </>
        )}

        {/* SPLIT-SCREEN 3D ARMORY & HERO SHOWCASE (Layout 4: Unobstructed Left 3D Hangar + Right Translucent Drawer) */}
        {activeTab === 'armory' && (
          <div className="absolute inset-0 pointer-events-none">
            <Suspense fallback={null}>
              <SplitScreenArmory
                loadout={loadout}
                inventory={inventory}
                onUpdateLoadout={update}
                onOpenShopSection={(sec) => {
                  setShopSection(sec);
                  const mapped: FF2026ShopCategory =
                    sec === 'heroes'
                      ? 'heroes'
                      : sec === 'evo_weapons' || sec === 'realistic_weapons'
                      ? 'weapons'
                      : 'collection';
                  setShopInitialCategory(mapped);
                  setActiveTab('shop');
                }}
                onCameraModeChange={onLobbyCameraModeChange}
                onTriggerHeroPose={onTriggerHeroPose}
                onPreviewEvoWeapon={onPreviewEvoWeapon}
                onPreviewHero={onPreviewHero}
                onClearPreview={onClearPreview}
                onUiClick={onUiClick}
              />
            </Suspense>
          </div>
        )}

        {/* SPLIT-SCREEN 3D FREE FIRE 2026 SHOP (Unobstructed 3D Center + Left Category Rail + Right Interactive Showcase) */}
        {activeTab === 'shop' && (
          <Suspense fallback={null}>
            <FreeFire2026Shop
              initialCategory={shopInitialCategory}
              loadout={loadout}
              inventory={inventory}
              friends={friends}
              onClose={() => {
                onClearPreview?.();
                onLobbyCameraModeChange?.('lobby');
                setActiveTab('lobby');
                onTriggerHeroPose?.();
              }}
              onUpdateLoadout={update}
              onShopTransaction={handleShopTxFallback}
              onOpenRecharge={() => openRechargeModal('diamonds')}
              onOpenSorteRoyale={() => {
                onClearPreview?.();
                setSorteRoyaleOpen(true);
              }}
              onPreviewHero={onPreviewHero}
              onPreviewEvoWeapon={onPreviewEvoWeapon}
              onClearPreview={onClearPreview}
              onCameraModeChange={onLobbyCameraModeChange}
              onRotateLobbyHero={onRotateLobbyHero}
              onAdjustLobbyZoom={onAdjustLobbyZoom}
              onUiClick={onUiClick}
            />
          </Suspense>
        )}

        {/* Drawer Panel for Other Non-Lobby Tabs */}
        {activeTab !== 'lobby' && activeTab !== 'armory' && activeTab !== 'shop' && (
          <section className="pointer-events-auto mx-auto my-auto w-full max-w-4xl max-h-[calc(100dvh-86px)] bg-[#0b1320]/96 border border-white/15 rounded-xl flex flex-col overflow-hidden overscroll-contain shadow-2xl hud-contain">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <h2 className="font-display text-lg font-bold text-white tracking-wide flex items-center gap-2">
                {activeTab === 'profile' && <><User className="w-5 h-5 text-sky-400" /> Perfil do Jogador</>}
                {activeTab === 'pass' && <><Crown className="w-5 h-5 text-red-400" /> Passe Elite &amp; Parceria 30 Dias (Nível {passLevel}/30)</>}
                {activeTab === 'challenges' && <><Sparkles className="w-5 h-5 text-sky-400" /> Desafios Diários</>}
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
                  onUpdateLoadout={update}
                  onStartMatch={onStartMatch}
                  onUiClick={onUiClick}
                />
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

              {/* Legacy Shop drawer branch replaced by Split-Screen FreeFire2026Shop */}
              {false && (
                <div className="space-y-4">
                  {/* 3 Thematic Event Banners Showcase (Heróis de Guerra · Edição Limitada · Passe Tático) */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Banner 1: Heróis de Guerra */}
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setShopSection('heroes');
                        onPreviewHero?.(7);
                        shopCatalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      }}
                      className={`group relative aspect-[16/9] w-full rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                        shopSection === 'heroes'
                          ? 'border-amber-400 shadow-[0_10px_28px_rgba(251,191,36,0.22)]'
                          : 'border-white/15 hover:border-amber-400/70'
                      }`}
                    >
                      {!brokenEventBanners.heroes ? (
                        <img
                          src={storeEventHeroesWarImg}
                          alt="Evento Heróis de Guerra — Operadores táticos de elite"
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenEventBanners((prev) => ({ ...prev, heroes: true }))}
                          className="absolute inset-0 w-full h-full object-cover object-[24%_center] scale-[1.1] origin-left group-hover:scale-[1.14] transition-transform duration-500"
                        />
                      ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-amber-950 via-slate-900 to-slate-950 flex items-center justify-end pr-6">
                          <Shield className="w-16 h-16 text-amber-400/30" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/50 to-slate-950/15" />
                      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/35 to-transparent" />
                      <div className="relative z-10 h-full p-3.5 sm:p-4 flex flex-col justify-between">
                        <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300">
                          Evento de Combate · {HEROES.length} Heróis 3D
                        </div>
                        <div className="space-y-1">
                          <h3 className="font-display text-lg sm:text-xl font-extrabold text-white leading-tight tracking-wide">
                            Heróis de Guerra
                          </h3>
                          <p className="text-[11px] sm:text-xs text-slate-200/90 line-clamp-1">
                            Esquadrão de elite com habilidades táticas exclusivas
                          </p>
                          <div className="pt-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-amber-300 group-hover:text-amber-200">
                            <span>Ver Heróis</span>
                            <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                          </div>
                        </div>
                      </div>
                    </button>

                    {/* Banner 2: Edição Limitada */}
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setShopSection('evo_weapons');
                        setEvoPreviewLevel(7);
                        const firstEvo = WEAPON_SKINS.findIndex((s) => s.isEvo);
                        if (firstEvo >= 0) onPreviewEvoWeapon?.(firstEvo, 7);
                        shopCatalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      }}
                      className={`group relative aspect-[16/9] w-full rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                        shopSection === 'evo_weapons' || shopSection === 'realistic_weapons'
                          ? 'border-amber-400 shadow-[0_10px_28px_rgba(251,191,36,0.22)]'
                          : 'border-white/15 hover:border-amber-400/70'
                      }`}
                    >
                      {!brokenEventBanners.limited ? (
                        <img
                          src={storeEventLimitedEdImg}
                          alt="Evento Edição Limitada — Arsenal exclusivo ouro e obsidiana"
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenEventBanners((prev) => ({ ...prev, limited: true }))}
                          className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-yellow-950 via-slate-900 to-slate-950 flex items-center justify-end pr-6">
                          <Sparkles className="w-16 h-16 text-amber-300/30" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/50 to-slate-950/15" />
                      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/35 to-transparent" />
                      <div className="relative z-10 h-full p-3.5 sm:p-4 flex flex-col justify-between">
                        <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-200">
                          Cofre Exclusivo · Evo HDR Nv.7
                        </div>
                        <div className="space-y-1">
                          <h3 className="font-display text-lg sm:text-xl font-extrabold text-white leading-tight tracking-wide">
                            Edição Limitada
                          </h3>
                          <p className="text-[11px] sm:text-xs text-slate-200/90 line-clamp-1">
                            Skins evolutivas em obsidiana e ouro escovado
                          </p>
                          <div className="pt-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-amber-300 group-hover:text-amber-200">
                            <span>Explorar Cofre</span>
                            <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                          </div>
                        </div>
                      </div>
                    </button>

                    {/* Banner 3: Passe Tático */}
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        onClearPreview?.();
                        setPassSubTab('elite');
                        setActiveTab('pass');
                      }}
                      className="group relative aspect-[16/9] w-full rounded-xl overflow-hidden border border-white/15 hover:border-sky-400/80 text-left transition-all cursor-pointer"
                    >
                      {!brokenEventBanners.pass ? (
                        <img
                          src={storeEventTacticalPassImg}
                          alt="Evento Passe Tático — Suprimentos e recompensas de temporada"
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenEventBanners((prev) => ({ ...prev, pass: true }))}
                          className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-sky-950 via-slate-900 to-slate-950 flex items-center justify-end pr-6">
                          <Crown className="w-16 h-16 text-sky-400/30" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/50 to-slate-950/15" />
                      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/35 to-transparent" />
                      <div className="relative z-10 h-full p-3.5 sm:p-4 flex flex-col justify-between">
                        <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-300">
                          Temporada Ativa · Nível {passLevel}
                        </div>
                        <div className="space-y-1">
                          <h3 className="font-display text-lg sm:text-xl font-extrabold text-white leading-tight tracking-wide">
                            Passe Tático
                          </h3>
                          <p className="text-[11px] sm:text-xs text-slate-200/90 line-clamp-1">
                            Drops táticos, skins sazonais e nome em destaque
                          </p>
                          <div className="pt-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-sky-300 group-hover:text-sky-200">
                            <span>Abrir Passe</span>
                            <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                          </div>
                        </div>
                      </div>
                    </button>
                  </div>

                  <div
                    ref={shopCatalogRef}
                    className="rounded-xl border border-sky-400/35 bg-gradient-to-br from-[#0e192a] via-[#111827] to-[#0a1220] p-4 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <GameOfficialLogo />
                        <h3 className="font-display text-lg font-bold text-white pt-1">
                          {shopSection === 'heroes'
                            ? `${HEROES.length} Heróis Reais em 3D (GLB) com Roupas & Texturas HDRP`
                            : shopSection === 'emotes'
                              ? `Emotes, Danças & Animações 3D (${EMOTES.length})`
                              : shopSection === 'evo_weapons'
                                ? 'Arsenal Evolutivo HDR · Skins Evo (Nv.1 → Nv.7)'
                                : shopSection === 'realistic_weapons'
                                  ? 'Arsenal Militar Realista · Logos Reais de Fabricantes'
                                  : shopSection === 'avatars'
                                    ? `${PROFILE_AVATARS.length} Avatares Animados · Molduras de Energia em Movimento`
                                    : shopSection === 'banners'
                                      ? `${BANNERS.length} Banners Animados · Efeitos Cinemáticos de Guerra`
                                      : 'Paraquedas Táticos Reais · 7 Células Ram-Air'}
                        </h3>
                        <p className="text-xs text-slate-300">
                          {shopSection === 'heroes'
                            ? 'Todos os heróis em modelo 3D GLB com roupas modeladas e retrato realista.'
                            : shopSection === 'emotes'
                              ? 'Danças e animações 3D completas para usar no Lobby e nas Partidas Online com seus amigos. Clique para testar ao vivo no Hangar!'
                              : shopSection === 'evo_weapons'
                                ? 'Armas evolutivas com cristais 3D, anéis de plasma, logos oficiais e Bloom HDR que evoluem na partida.'
                                : shopSection === 'realistic_weapons'
                                  ? 'Pinturas militares reais com insígnias de fabricantes (Colt, HK, Kalashnikov, FN, Barrett, AI).'
                                  : shopSection === 'avatars'
                                    ? '30 avatares colecionáveis com aura giratória, brilho diagonal e animação viva para o seu perfil e lobby.'
                                    : shopSection === 'banners'
                                      ? '30 banners animados exclusivos com fogo, relâmpagos, plasma e temas de guerra para destacar seu perfil.'
                                      : '13 paraquedas táticos reais com velame curvo de 7 células em nylon ripstop e insígnias militares.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-3 text-xs font-mono-num font-bold bg-slate-950/90 border border-white/10 px-3 py-1.5 rounded-md">
                          <span className="flex items-center gap-1 text-amber-300">
                            <Coins className="w-3.5 h-3.5" /> {inventory.g.toLocaleString('pt-BR')}
                          </span>
                          <span className="text-white/20">|</span>
                          <span className="flex items-center gap-1 text-sky-300">
                            <Diamond className="w-3.5 h-3.5" /> {inventory.d.toLocaleString('pt-BR')}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openRechargeModal('diamonds')}
                          className="px-3 py-1.5 rounded-md bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer whitespace-nowrap flex items-center gap-1.5 shadow"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Recarregar Dimas (PIX / Cartão)
                        </button>
                        <button
                          type="button"
                          onClick={() => openRechargeModal('plans')}
                          className="px-3 py-1.5 rounded-md bg-purple-600 hover:bg-purple-500 text-white text-xs font-black uppercase tracking-wider cursor-pointer whitespace-nowrap flex items-center gap-1"
                        >
                          <Crown className="w-3.5 h-3.5" />
                          Planos VIP
                        </button>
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
                            setShopSection('emotes');
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1 ${
                            shopSection === 'emotes'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-950/85 border border-fuchsia-400/45 text-fuchsia-200 hover:text-white'
                          }`}
                        >
                          <Smile className="w-3.5 h-3.5" />
                          <span>Emotes & Danças ({EMOTES.length})</span>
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
                        <button
                          type="button"
                          onClick={() => {
                            onUiClick();
                            setShopSection('avatars');
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                            shopSection === 'avatars'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-950/85 border border-fuchsia-400/40 text-fuchsia-200 hover:text-white'
                          }`}
                        >
                          Avatares Animados ({PROFILE_AVATARS.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUiClick();
                            setShopSection('banners');
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                            shopSection === 'banners'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-950/85 border border-rose-400/40 text-rose-200 hover:text-white'
                          }`}
                        >
                          Banners Animados ({BANNERS.length})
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

                    {/* Section 1: All Textured 3D GLB Heroes with Photorealistic Portraits (New Diamond Heroes Featured First) */}
                    {shopSection === 'heroes' && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                        {HEROES.map((h, i) => ({ h, i }))
                          .sort((a, b) => {
                            const aRank = a.h.skeletonHero ? 3 : a.i >= 16 ? 1 : 0;
                            const bRank = b.h.skeletonHero ? 3 : b.i >= 16 ? 1 : 0;
                            if (aRank !== bRank) return bRank - aRank;
                            return a.i - b.i;
                          })
                          .map(({ h, i }) => {
                            const heroIdx = i + 1;
                            const key = `hr${heroIdx}`;
                            const price = SHOP_CATALOG[key];
                            const isStarter = heroIdx === 1;
                            const isNewHero = heroIdx >= 17 || Boolean(h.skeletonHero);
                            const owned = isStarter || inventory.own.includes(key);
                            const equipped = !loadout.customGlbId && (loadout.hr || 1) === heroIdx;
                            const isEliteTier = heroIdx >= 7;
                            const portraitSrc = getHeroPortrait(i);
                            const isGoldPrice = price?.[1] === 'g';
                            return (
                              <div
                                key={key}
                                className={`group relative overflow-hidden rounded-xl border flex flex-col transition-all ${
                                  equipped
                                    ? 'bg-slate-950/95 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.28)]'
                                    : isNewHero && !owned
                                      ? 'bg-slate-950/95 border-rose-400/70 shadow-[0_0_22px_rgba(244,63,94,0.22)] hover:border-amber-300'
                                      : owned
                                        ? 'bg-slate-950/90 border-emerald-400/45'
                                        : isEliteTier
                                          ? 'bg-slate-950/90 border-sky-400/40 hover:border-amber-400/75'
                                          : 'bg-slate-950/90 border-white/15 hover:border-amber-400/75'
                                }`}
                              >
                                {/* Real Photorealistic Hero Portrait */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUiClick();
                                    onPreviewHero?.(heroIdx);
                                    showToast(`Prévia 3D GLB HDR: ${h.n}`);
                                  }}
                                  title="Clique para inspecionar o modelo 3D GLB no Hangar"
                                  className="relative aspect-[4/4] w-full overflow-hidden bg-slate-900 cursor-pointer"
                                >
                                  {!brokenHeroPortraits[i] ? (
                                    <img
                                      src={portraitSrc}
                                      alt={h.n || 'Herói 3D GLB'}
                                      referrerPolicy="no-referrer"
                                      onError={() => setBrokenHeroPortraits((prev) => ({ ...prev, [i]: true }))}
                                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center bg-slate-900">
                                      <CharacterAvatarSvg look={h} baseIndex={loadout.sel} className="w-16 h-24" />
                                    </div>
                                  )}
                                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/25 to-transparent" />
                                  <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[9px] font-black uppercase tracking-wider">
                                    {isNewHero ? (
                                      <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white shadow">
                                        NOVO
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded bg-slate-950/85 border border-sky-400/45 text-sky-300">
                                        GLB 3D
                                      </span>
                                    )}
                                    <span className="px-1.5 py-0.5 rounded bg-slate-950/85 border border-amber-400/45 text-amber-300">
                                      {isStarter ? 'INICIAL' : h.arm ? `+${h.arm} ARM` : h.spd ? 'ÁGIL' : 'ELITE'}
                                    </span>
                                  </div>
                                  <div className="absolute bottom-2 left-2.5 right-2.5 text-left">
                                    <div className="font-display text-sm font-black text-white leading-tight truncate drop-shadow">
                                      {h.n}
                                    </div>
                                    <div className="text-[10px] font-bold text-amber-300 truncate">
                                      {h.subtitle || 'Herói 3D GLB'}
                                    </div>
                                  </div>
                                </button>

                                <div className="p-2.5 flex-1 flex flex-col gap-2">
                                  <div className="text-[10px] text-slate-300 line-clamp-2 leading-relaxed">
                                    {h.ab}
                                  </div>
                                  {owned ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClearPreview?.();
                                        update({ hr: heroIdx, ou: 0, an: 0, customGlbId: null, customGlbName: undefined });
                                        showToast(`${h.n} equipado!`);
                                      }}
                                      className={`mt-auto w-full py-1.5 rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-1 ${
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
                                        } else if (res.message.includes('Saldo insuficiente')) {
                                          openRechargeModal(isGoldPrice ? 'coins' : 'diamonds');
                                        }
                                        showToast(res.message);
                                      }}
                                      className={`mt-auto w-full py-1.5 rounded-lg text-slate-950 text-xs font-black font-mono-num cursor-pointer flex items-center justify-center gap-1 ${
                                        isGoldPrice
                                          ? 'bg-amber-400 hover:bg-amber-300'
                                          : 'bg-sky-400 hover:bg-sky-300'
                                      }`}
                                    >
                                      {isGoldPrice ? (
                                        <Coins className="w-3.5 h-3.5" />
                                      ) : (
                                        <Diamond className="w-3.5 h-3.5" />
                                      )}
                                      <span>{price[0]}</span>
                                    </button>
                                  ) : null}
                                </div>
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
                              <div className="relative z-10 flex items-center justify-between gap-1">
                                <WeaponBrandLogo weaponId={WEAPONS[loadout.pri]?.n || ws.n} size="sm" />
                                <span className="text-[9px] font-mono-num font-black uppercase shrink-0" style={{ color: accentHex }}>
                                  {ws.effectLabel || 'EVO Nv.7'}
                                </span>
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

                    {/* Section 3: Realistic Military Weapon Skins */}
                    {shopSection === 'realistic_weapons' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                        {REALISTIC_WEAPON_SKIN_INDICES.map((skinIdx) => {
                          const ws = WEAPON_SKINS[skinIdx];
                          if (!ws) return null;
                          const key = `ws${skinIdx}`;
                          const price = SHOP_CATALOG[key];
                          const owned = inventory.own.includes(key);
                          const equipped = loadout.ws === skinIdx;
                          return (
                            <div
                              key={key}
                              className={`relative rounded-lg border p-3 flex flex-col gap-2.5 transition-colors ${
                                equipped
                                  ? 'bg-slate-950/95 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.2)]'
                                  : 'bg-slate-950/90 border-white/15 hover:border-emerald-400/65'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <WeaponBrandLogo weaponId={ws.n} size="sm" />
                                <span className="text-[9px] font-mono-num font-bold uppercase text-emerald-300 shrink-0">
                                  REAL
                                </span>
                              </div>
                              <div className="h-16 rounded-md bg-slate-900/80 border border-white/10 flex items-center justify-center">
                                <WeaponSvg weaponIndex={loadout.pri} skinIndex={skinIdx} className="w-28 h-10" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">{ws.n}</div>
                                <div className="text-[10px] text-slate-300 truncate">{ws.sub}</div>
                              </div>
                              {owned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClearPreview?.();
                                    update({ ws: skinIdx });
                                    showToast(`${ws.n} equipada no arsenal!`);
                                  }}
                                  className={`mt-auto w-full py-1.5 rounded text-xs font-bold cursor-pointer flex items-center justify-center gap-1 ${
                                    equipped
                                      ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-300'
                                      : 'bg-slate-800 hover:bg-slate-700 text-white border border-white/15'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{equipped ? 'Equipada' : 'Equipar'}</span>
                                </button>
                              ) : price ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUiClick();
                                    const res = onBuyItem(key);
                                    if (res.ok) update({ ws: skinIdx });
                                    showToast(res.message);
                                  }}
                                  className={`mt-auto w-full py-1.5 rounded text-slate-950 text-xs font-bold font-mono-num cursor-pointer flex items-center justify-center gap-1 ${
                                    price[1] === 'd'
                                      ? 'bg-sky-400 hover:bg-sky-300'
                                      : 'bg-amber-400 hover:bg-amber-300'
                                  }`}
                                >
                                  {price[1] === 'd' ? <Diamond className="w-3.5 h-3.5" /> : <Coins className="w-3.5 h-3.5" />}
                                  <span>{price[0]}</span>
                                </button>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Section 4: Tactical Ram-Air Parachutes */}
                    {shopSection === 'parachutes' && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                        {PARACHUTE_SKINS.map((ps, pIdx) => {
                          if (pIdx === 0) return null;
                          const key = `ps${pIdx}`;
                          const price = SHOP_CATALOG[key];
                          const owned = inventory.own.includes(key);
                          const equipped = loadout.parachuteSkin === pIdx;
                          return (
                            <div
                              key={key}
                              className={`relative rounded-lg border p-3 flex flex-col items-center text-center gap-2 transition-colors ${
                                equipped
                                  ? 'bg-slate-950/95 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.2)]'
                                  : 'bg-slate-950/90 border-white/15 hover:border-sky-400/65'
                              }`}
                            >
                              <div className="h-14 flex items-center justify-center">
                                <ParachuteSvg skinIndex={pIdx} className="w-20 h-14" />
                              </div>
                              <div className="min-w-0 w-full">
                                <div className="text-xs font-bold text-white truncate">{ps.n}</div>
                                <div className="text-[10px] text-slate-300 truncate">Velame Ram-Air · 7 Células</div>
                              </div>
                              {owned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClearPreview?.();
                                    update({ parachuteSkin: pIdx });
                                    showToast(`Paraquedas ${ps.n} equipado!`);
                                  }}
                                  className={`mt-auto w-full py-1.5 rounded text-xs font-bold cursor-pointer flex items-center justify-center gap-1 ${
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
                                    if (res.ok) update({ parachuteSkin: pIdx });
                                    showToast(res.message);
                                  }}
                                  className={`mt-auto w-full py-1.5 rounded text-slate-950 text-xs font-bold font-mono-num cursor-pointer flex items-center justify-center gap-1 ${
                                    price[1] === 'd'
                                      ? 'bg-sky-400 hover:bg-sky-300'
                                      : 'bg-amber-400 hover:bg-amber-300'
                                  }`}
                                >
                                  {price[1] === 'd' ? <Diamond className="w-3.5 h-3.5" /> : <Coins className="w-3.5 h-3.5" />}
                                  <span>{price[0]}</span>
                                </button>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Section 5: 30 Animated Profile Avatars */}
                    {shopSection === 'avatars' && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                        {PROFILE_AVATARS.map((av) => {
                          const key = `av${av.id}`;
                          const price = SHOP_CATALOG[key];
                          const owned = av.id === 0 || inventory.own.includes(key);
                          const equipped = (loadout.avatarId ?? 0) === av.id;
                          return (
                            <div
                              key={key}
                              className={`relative rounded-xl border p-3 flex flex-col items-center text-center gap-2 transition-colors ${
                                equipped
                                  ? 'bg-slate-950/95 border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.25)]'
                                  : 'bg-slate-950/90 border-white/15 hover:border-fuchsia-400/65'
                              }`}
                            >
                              <AnimatedAvatar
                                avatar={av}
                                className="w-20 h-20"
                                roundedClass="rounded-xl"
                                showRarityTag
                              />
                              <div className="min-w-0 w-full">
                                <div className="text-xs font-bold text-white truncate">{av.name}</div>
                                <div className="text-[10px] text-slate-300 truncate">{av.title}</div>
                              </div>
                              {owned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClearPreview?.();
                                    update({ avatarId: av.id });
                                    showToast(`Avatar animado ${av.name} equipado!`);
                                  }}
                                  className={`mt-auto w-full py-1.5 rounded text-xs font-bold cursor-pointer flex items-center justify-center gap-1 ${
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
                                    if (res.ok) update({ avatarId: av.id });
                                    showToast(res.message);
                                  }}
                                  className={`mt-auto w-full py-1.5 rounded text-slate-950 text-xs font-bold font-mono-num cursor-pointer flex items-center justify-center gap-1 ${
                                    price[1] === 'd'
                                      ? 'bg-sky-400 hover:bg-sky-300'
                                      : 'bg-amber-400 hover:bg-amber-300'
                                  }`}
                                >
                                  {price[1] === 'd' ? <Diamond className="w-3.5 h-3.5" /> : <Coins className="w-3.5 h-3.5" />}
                                  <span>{price[0]}</span>
                                </button>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Section 6: 30 Animated Banners */}
                    {shopSection === 'banners' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {BANNERS.map((bn, bIdx) => {
                          const key = `bn${bIdx}`;
                          const price = SHOP_CATALOG[key];
                          const owned = bIdx === 0 || inventory.own.includes(key);
                          const equipped = loadout.bn === bIdx;
                          return (
                            <div
                              key={key}
                              className={`relative rounded-xl border p-2.5 flex flex-col gap-2 transition-colors ${
                                equipped
                                  ? 'bg-slate-950/95 border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.25)]'
                                  : 'bg-slate-950/90 border-white/15 hover:border-rose-400/65'
                              }`}
                            >
                              <BannerPlate
                                bannerIndex={bIdx}
                                className="w-full h-14 rounded-lg border border-white/20 px-3"
                              >
                                <div className="flex items-center justify-between w-full gap-2">
                                  <span className="font-display text-xs font-extrabold text-white drop-shadow truncate">
                                    {bn.n}
                                  </span>
                                  <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/55 border border-white/20 text-amber-200 shrink-0">
                                    ANIMADO
                                  </span>
                                </div>
                              </BannerPlate>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-slate-300 truncate">
                                  Banner #{bIdx + 1} · {bn.n}
                                </span>
                                {owned ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClearPreview?.();
                                      update({ bn: bIdx });
                                      showToast(`Banner animado ${bn.n} equipado!`);
                                    }}
                                    className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer flex items-center gap-1 shrink-0 ${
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
                                      if (res.ok) update({ bn: bIdx });
                                      showToast(res.message);
                                    }}
                                    className={`px-3 py-1.5 rounded text-slate-950 text-xs font-bold font-mono-num cursor-pointer flex items-center gap-1 shrink-0 ${
                                      price[1] === 'd'
                                        ? 'bg-sky-400 hover:bg-sky-300'
                                        : 'bg-amber-400 hover:bg-amber-300'
                                    }`}
                                  >
                                    {price[1] === 'd' ? <Diamond className="w-3.5 h-3.5" /> : <Coins className="w-3.5 h-3.5" />}
                                    <span>{price[0]}</span>
                                  </button>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {/* Section 7: Emotes, Danças & Animações 3D com Imagens */}
                    {shopSection === 'emotes' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {EMOTES.map((em) => {
                          const owned = isEmoteOwned(em, inventory.own);
                          const price = SHOP_CATALOG[em.shopKey];
                          const rarityStyle =
                            em.rarity === 'Lendário'
                              ? 'bg-amber-400/20 border-amber-400/65 text-amber-200'
                              : em.rarity === 'Épico'
                                ? 'bg-fuchsia-500/20 border-fuchsia-400/60 text-fuchsia-200'
                                : 'bg-sky-500/20 border-sky-400/55 text-sky-200';
                          return (
                            <div
                              key={em.id}
                              className="group relative rounded-xl border border-white/15 hover:border-amber-400/70 bg-slate-950/92 overflow-hidden flex flex-col transition-all shadow-lg"
                            >
                              <div className="relative aspect-[4/3] w-full bg-[#090f1d] overflow-hidden">
                                {!brokenEmoteImgs[em.id] ? (
                                  <img
                                    src={em.image}
                                    alt={em.name}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setBrokenEmoteImgs((prev) => ({ ...prev, [em.id]: true }))
                                    }
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                  />
                                ) : (
                                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-slate-950 gap-1.5">
                                    <Smile className="w-9 h-9 text-amber-300" />
                                    <span className="font-display text-xs font-bold text-white">{em.name}</span>
                                  </div>
                                )}
                                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />
                                <div className="absolute top-2 left-2 flex items-center gap-1.5">
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider border ${rarityStyle}`}
                                  >
                                    {em.rarity}
                                  </span>
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-950/85 border border-white/15 text-slate-200">
                                    {em.category}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUiClick();
                                    setActiveTab('lobby');
                                    onPlayEmote?.(em.id);
                                    showToast(`Prévia 3D: ${em.name}`);
                                  }}
                                  className="absolute bottom-2 right-2 px-2.5 py-1 rounded-md bg-slate-950/90 hover:bg-amber-400 text-amber-200 hover:text-slate-950 border border-amber-400/50 text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
                                  title="Testar animação 3D no Hangar"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Ver 3D</span>
                                </button>
                              </div>

                              <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                                <div>
                                  <div className="flex items-center justify-between gap-2">
                                    <h4 className="font-display text-sm font-extrabold text-white truncate">
                                      {em.name}
                                    </h4>
                                    <span className="text-[10px] font-mono-num text-slate-400 shrink-0">
                                      {em.durationSec.toFixed(1)}s
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                                    {em.description}
                                  </p>
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                                  {owned ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onUiClick();
                                        setActiveTab('lobby');
                                        onPlayEmote?.(em.id);
                                        showToast(`Executando ${em.name}!`);
                                      }}
                                      className="w-full py-1.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/60 text-emerald-200 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Adquirido · Dançar no Lobby</span>
                                    </button>
                                  ) : price ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onUiClick();
                                        const res = onBuyItem(em.shopKey);
                                        if (res.ok) {
                                          onPlayEmote?.(em.id);
                                        }
                                        showToast(res.message);
                                      }}
                                      className={`w-full py-1.5 rounded-md text-slate-950 text-xs font-black font-mono-num flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95 ${
                                        price[1] === 'd'
                                          ? 'bg-sky-400 hover:bg-sky-300'
                                          : 'bg-amber-400 hover:bg-amber-300'
                                      }`}
                                    >
                                      {price[1] === 'd' ? (
                                        <Diamond className="w-3.5 h-3.5" />
                                      ) : (
                                        <Coins className="w-3.5 h-3.5" />
                                      )}
                                      <span>Comprar · {price[0].toLocaleString('pt-BR')}</span>
                                    </button>
                                  ) : null}
                                </div>
                              </div>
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

                  {/* Cloud Global Ranking & Match History (Firestore) */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="bg-slate-950/85 border border-sky-400/25 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Trophy className="w-4 h-4 text-amber-400" />
                          <h3 className="font-display text-sm font-extrabold text-white">
                            Ranking Global (Nuvem)
                          </h3>
                        </div>
                        {!fbUser && (
                          <button
                            type="button"
                            onClick={() => void signInWithGoogle()}
                            className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-100 text-slate-900 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                          >
                            <GoogleLogoSvg className="w-3.5 h-3.5" />
                            Entrar com Google
                          </button>
                        )}
                      </div>
                      {!fbUser ? (
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Entre com sua conta Google para ver o ranking global sincronizado em tempo real e salvar sua patente na nuvem.
                        </p>
                      ) : cloudLeaderboard.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          Nenhum jogador registrado ainda. Jogue ou clique em sincronizar para aparecer no ranking!
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                          {cloudLeaderboard.slice(0, 15).map((entry, idx) => {
                            const isMe = fbUser.uid === entry.uid;
                            const tier = resolveRankTier(entry.rankedPoints);
                            return (
                              <div
                                key={entry.uid}
                                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs ${
                                  isMe
                                    ? 'bg-amber-500/15 border-amber-400/50 text-white'
                                    : 'bg-slate-900/75 border-white/8 text-slate-200'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`w-5 text-center font-mono-num font-black ${
                                      idx === 0
                                        ? 'text-amber-300'
                                        : idx === 1
                                          ? 'text-slate-200'
                                          : idx === 2
                                            ? 'text-orange-300'
                                            : 'text-slate-500'
                                    }`}
                                  >
                                    #{idx + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="font-bold truncate">
                                      {entry.nick} {isMe && <span className="text-amber-300">(Você)</span>}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      NV.{entry.level} · {entry.wins} Booyahs · {entry.kills} Abates
                                    </div>
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="font-mono-num font-extrabold" style={{ color: tier.color }}>
                                    {entry.rankedPoints} RP
                                  </div>
                                  <div className="text-[10px] text-slate-400">{tier.fullLabel}</div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="bg-slate-950/85 border border-white/12 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Cloud className="w-4 h-4 text-sky-400" />
                          <h3 className="font-display text-sm font-extrabold text-white">
                            Histórico Salvo na Nuvem
                          </h3>
                        </div>
                        {fbUser && (
                          <span className="text-[10px] font-mono-num text-emerald-300 font-bold">
                            {cloudMatches.length} partidas
                          </span>
                        )}
                      </div>
                      {!fbUser ? (
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Conecte sua conta Google para registrar permanentemente cada partida finalizada no Firestore.
                        </p>
                      ) : cloudMatches.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          Finalize uma partida conectado com Google para registrar seu histórico aqui.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                          {cloudMatches.slice(0, 12).map((m) => (
                            <div
                              key={m.id}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900/75 border border-white/8 text-xs"
                            >
                              <div>
                                <div className="flex items-center gap-2 font-bold text-white">
                                  <span className={m.victory ? 'text-amber-300' : 'text-slate-200'}>
                                    {m.victory ? 'BOOYAH! #1' : `#${m.placement}/${m.totalPlayers}`}
                                  </span>
                                  <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-white/8 text-slate-300">
                                    {m.mode} · {m.matchMode === 'ranked' ? 'Rank' : 'Clássica'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  {m.kills} abates · {m.headshots} HS · {m.damageDealt} dano
                                </div>
                              </div>
                              <div className="text-right font-mono-num shrink-0">
                                {m.matchMode === 'ranked' && (
                                  <div
                                    className={`text-xs font-extrabold ${
                                      m.rankedDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                                    }`}
                                  >
                                    {m.rankedDelta >= 0 ? `+${m.rankedDelta}` : m.rankedDelta} RP
                                  </div>
                                )}
                                <div className="text-[10px] text-slate-500">
                                  {Math.floor(m.survivalSeconds / 60)}m{String(m.survivalSeconds % 60).padStart(2, '0')}s
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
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

                      <div className="pt-3 border-t border-white/10">
                        <div className="text-xs font-semibold text-slate-400 mb-2">
                          Notificações de Atualizações do Jogo
                        </div>
                        <div className="rounded-lg bg-slate-950/80 border border-white/10 p-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                                updateNotifState.permission === 'granted' && updateNotifState.enabled
                                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                                  : updateNotifState.permission === 'denied'
                                    ? 'bg-rose-500/15 border-rose-400/45 text-rose-300'
                                    : 'bg-amber-400/15 border-amber-400/45 text-amber-300'
                              }`}
                            >
                              {updateNotifState.permission === 'denied' ||
                              (updateNotifState.permission === 'granted' && !updateNotifState.enabled) ? (
                                <BellOff className="w-4 h-4" />
                              ) : (
                                <BellRing className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white">
                                Avisos no dispositivo quando houver atualização
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {updateNotifState.permission === 'granted' && updateNotifState.enabled
                                  ? 'Ativadas — você será notificado sempre que saírem novas versões, armas e mapas.'
                                  : updateNotifState.permission === 'granted'
                                    ? 'Pausadas — clique em Reativar para voltar a receber notificações.'
                                    : updateNotifState.permission === 'denied'
                                      ? 'Bloqueadas no navegador/celular — libere nas configurações do app.'
                                      : updateNotifState.iosRequiresInstall
                                        ? 'No iPhone/iPad, instale na Tela de Início para receber avisos do sistema.'
                                        : 'Clique em Permitir para receber notificações automáticas de atualizações.'}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 ml-auto">
                            {updateNotifState.permission === 'granted' ? (
                              <>
                                {updateNotifState.enabled && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      onUiClick();
                                      const sent = await sendTestUpdateNotification();
                                      showToast(
                                        sent
                                          ? 'Notificação de teste enviada!'
                                          : 'Não foi possível enviar o teste.',
                                      );
                                    }}
                                    className="px-3 py-1.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-sky-200 text-xs font-semibold cursor-pointer"
                                  >
                                    Testar Aviso
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUiClick();
                                    const next = setGameNotificationsEnabled(!updateNotifState.enabled);
                                    showToast(
                                      next.enabled
                                        ? 'Notificações de atualizações ativadas!'
                                        : 'Notificações de atualizações pausadas.',
                                    );
                                  }}
                                  className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                                    updateNotifState.enabled
                                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                      : 'bg-slate-900 border-white/15 text-slate-300'
                                  }`}
                                >
                                  {updateNotifState.enabled ? 'Ativadas: Sim' : 'Reativar'}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={async () => {
                                  onUiClick();
                                  const res = await requestGameNotificationsPermission();
                                  showToast(res.message);
                                }}
                                className="px-3.5 py-1.5 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer transition-colors"
                              >
                                {updateNotifState.permission === 'denied'
                                  ? 'Verificar Acesso'
                                  : 'Permitir Notificações'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="bg-slate-950/70 border border-white/10 rounded-lg p-3.5 text-xs text-slate-300 leading-relaxed">
                        <strong className="text-white block mb-1">Resumo dos Controles no PC:</strong>
                        WASD mover · Shift correr · Espaço pular / abrir paraquedas · {formatKeyLabel(loadout.keybinds.crouch)} agachar · Clique esquerdo atirar · Botão direito / {formatKeyLabel(loadout.keybinds.ads)} mirar · {formatKeyLabel(loadout.keybinds.reload)} recarregar · 1/2/3 trocar arma · {formatKeyLabel(loadout.keybinds.iceWall)} parede de gelo · {formatKeyLabel(loadout.keybinds.grenade)} granada · {formatKeyLabel(loadout.keybinds.smokeGrenade)} fumaça · {formatKeyLabel(loadout.keybinds.medkit)} kit médico · {formatKeyLabel(loadout.keybinds.ping)} marcar inimigo (ping) · {formatKeyLabel(loadout.keybinds.interact)} interagir · {formatKeyLabel(loadout.keybinds.camera)} trocar câmera · X zoom · N silenciador (após loot) · {formatKeyLabel(loadout.keybinds.map)} expandir mapa · Esc pausar.
                      </div>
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
                    <Suspense fallback={null}>
                      <HudCustomizer
                        loadout={loadout}
                        onUpdateLoadout={onUpdateLoadout}
                        onUiClick={onUiClick}
                      />
                    </Suspense>
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Lobby Toast Feedback (e.g., Map Selected from News Panel) */}
      {activeTab === 'lobby' && feedbackMsg && (
        <div className="pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-20 sm:bottom-24 z-20 px-4 py-2 rounded-lg bg-[#0b1320]/96 border border-amber-400/50 text-amber-200 text-xs sm:text-sm font-bold shadow-xl">
          {feedbackMsg}
        </div>
      )}

      {/* Bottom Hangar Action Bar (Lobby Tab Only) */}
      {activeTab === 'lobby' && !hideLobbyHud && (
        <footer className="relative z-10 w-full max-w-full min-w-0 flex items-end justify-between gap-1.5 sm:gap-2.5 px-1.5 sm:px-3 lg:px-5 pb-1.5 sm:pb-2.5 lg:pb-4 hud-contain">
          {/* Bottom Left: Single-Row Compact Action Strip on Mobile, Wraps Cleanly on Large Desktop */}
          <div className="pointer-events-auto relative max-w-[66%] min-w-0">
            {emoteWheelOpen && (
              <div className="absolute bottom-10 sm:bottom-11 left-0 z-30 w-[min(86vw,320px)] rounded-xl bg-[#090f1c]/96 border border-fuchsia-400/45 p-2.5 shadow-2xl">
                <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
                  <span className="font-display text-xs font-extrabold uppercase tracking-wider text-fuchsia-200">
                    Emotes & Danças 3D
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setEmoteWheelOpen(false);
                        setActiveTab('shop');
                        setShopSection('emotes');
                      }}
                      className="px-2 py-0.5 rounded bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/50 text-[10px] font-bold text-amber-200 cursor-pointer"
                    >
                      Loja
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        onStopEmote?.();
                        setEmoteWheelOpen(false);
                      }}
                      className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Fechar emotes"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {EMOTES.map((em) => {
                    const owned = isEmoteOwned(em, inventory.own);
                    return (
                      <button
                        key={em.id}
                        type="button"
                        onClick={() => {
                          onUiClick();
                          if (owned) {
                            onPlayEmote?.(em.id);
                            setEmoteWheelOpen(false);
                            showToast(`Emote: ${em.name}`);
                          } else {
                            setEmoteWheelOpen(false);
                            setActiveTab('shop');
                            setShopSection('emotes');
                            showToast(`Desbloqueie ${em.name} na Loja de Emotes!`);
                          }
                        }}
                        className={`relative rounded-lg overflow-hidden border text-left transition-all cursor-pointer group ${
                          owned
                            ? 'border-white/15 hover:border-amber-400 bg-slate-900'
                            : 'border-white/10 opacity-70 hover:opacity-100 bg-slate-950'
                        }`}
                      >
                        <div className="aspect-[4/3] w-full bg-slate-900 relative overflow-hidden">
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
                              <Smile className="w-5 h-5 text-amber-300" />
                            </div>
                          )}
                          {!owned && (
                            <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                              <Lock className="w-4 h-4 text-amber-300" />
                            </div>
                          )}
                        </div>
                        <div className="px-1.5 py-1 bg-[#0b1220]">
                          <div className="text-[10px] font-extrabold text-white truncate leading-tight">
                            {em.shortName}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center gap-1 sm:gap-1.5 max-w-full min-w-0 overflow-x-auto lg:overflow-visible lg:flex-wrap game-scroll">
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setEmoteWheelOpen((prev) => !prev);
                }}
                className={`h-7 sm:h-8 px-2 sm:px-3 rounded-lg border text-[10px] sm:text-[11px] font-extrabold transition-colors cursor-pointer flex items-center gap-1 shadow-lg whitespace-nowrap shrink-0 ${
                  emoteWheelOpen
                    ? 'bg-amber-400 border-amber-200 text-slate-950'
                    : 'bg-[#0f141e]/94 hover:bg-[#192336] border-fuchsia-400/50 text-fuchsia-200 hover:text-white'
                }`}
                title="Executar emotes, danças e animações 3D no Lobby"
              >
                <Smile className="w-3.5 h-3.5 shrink-0" />
                <span>Emotes</span>
              </button>

              <div className="inline-flex items-center gap-0.5 sm:gap-1 rounded-lg bg-[#0f141e]/94 border border-white/14 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onTriggerHeroPose?.();
                  }}
                  className="px-2 py-1 rounded-md hover:bg-[#192336] text-slate-300 hover:text-amber-200 text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  title="Arraste o personagem para girar em 360° ou toque para pose"
                >
                  360° · Pose
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onAdjustLobbyZoom?.(-0.35);
                  }}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-md hover:bg-[#192336] text-sky-300 flex items-center justify-center cursor-pointer transition-colors"
                  title="Aproximar câmera na arma/herói"
                  aria-label="Zoom +"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onAdjustLobbyZoom?.(0.35);
                  }}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-md hover:bg-[#192336] text-sky-300 flex items-center justify-center cursor-pointer transition-colors"
                  title="Afastar câmera do hangar"
                  aria-label="Zoom -"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    handleToggleChristmasScene();
                  }}
                  className={`w-6 h-6 sm:w-7 sm:h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                    christmasSceneEnabled
                      ? 'bg-sky-500/25 text-sky-200'
                      : 'hover:bg-[#192336] text-slate-400'
                  }`}
                  title={christmasSceneEnabled ? 'Clima de Natal 3D Ativo (toque para desligar)' : 'Ativar Clima de Natal 3D'}
                  aria-label="Clima de Natal 3D"
                >
                  <Snowflake className="w-3.5 h-3.5" />
                </button>
                <div className="w-px h-4 bg-white/12 mx-0.5" />
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    const nextWx = ((loadout.wx ?? 0) + 1) % WEATHER_PRESETS.length;
                    onUpdateLoadout({ ...loadout, wx: nextWx });
                  }}
                  className="h-6 sm:h-7 px-1.5 sm:px-2 rounded-md bg-[#131d2e] hover:bg-[#1b2942] border border-sky-400/25 text-[10px] font-bold text-sky-200 flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  title="Trocar Clima 3D ao vivo (Dia MAX · Pôr do Sol · Tempestade · Neblina · Neve)"
                >
                  <span>
                    {loadout.wx === 1 ? '🌅' : loadout.wx === 2 ? '⛈' : loadout.wx === 3 ? '🌫' : loadout.wx === 4 ? '❄' : '☀'}
                  </span>
                  <span className="hidden md:inline">{WEATHER_PRESETS[loadout.wx] ?? 'Dia MAX'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onUpdateLoadout({ ...loadout, maxGraphics: !(loadout.maxGraphics !== false) });
                  }}
                  className={`h-6 sm:h-7 px-1.5 sm:px-2 rounded-md border text-[10px] font-black tracking-wide flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    loadout.maxGraphics !== false
                      ? 'bg-amber-500/25 border-amber-400/70 text-amber-200 hover:bg-amber-500/35'
                      : 'bg-slate-900/80 border-white/12 text-slate-400 hover:text-slate-200'
                  }`}
                  title="Alternar Gráficos Ultra MAX (HDR, nitidez RCAS, iluminação e contraste)"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>MAX</span>
                </button>
                <div className="hidden xl:block w-px h-4 bg-white/12 mx-0.5" />
                <div
                  className="hidden xl:flex items-center gap-0.5"
                  title="Trocar rapidamente entre seus 3 Presets salvos no Cofre"
                >
                  {([1, 2, 3] as const).map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => applyQuickPreset(slot)}
                      className="h-7 px-1.5 rounded-md bg-[#111929] hover:bg-amber-400/20 border border-white/10 hover:border-amber-400/60 text-[10px] font-mono-num font-black text-slate-300 hover:text-amber-200 cursor-pointer transition-colors"
                    >
                      P{slot}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setSquadTeamOpen(true);
                }}
                className={`h-7 sm:h-8 inline-flex items-center gap-1 px-2 sm:px-2.5 rounded-lg border text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  localSquadReady
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30'
                    : 'bg-[#0f141e]/94 hover:bg-[#192336] border-sky-400/40 text-sky-200'
                }`}
                title="Painel do Esquadrão · Marcar Pronto & Código de Equipe"
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Equipe ({1 + squadFriends.length}/4){localSquadReady ? ' · OK' : ''}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setMailboxInitialTab('codiguin');
                  setMailboxOpen(true);
                }}
                className="hidden md:inline-flex h-7 sm:h-8 items-center gap-1 px-2 sm:px-2.5 rounded-lg bg-[#0f141e]/94 hover:bg-[#192336] border border-amber-400/35 hover:border-amber-400 text-amber-300 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Resgatar Codiguin promocional no Lobby"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Codiguin</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  onOpenFriends();
                }}
                className="hidden lg:inline-flex h-8 items-center gap-1 px-2.5 rounded-lg bg-[#0f141e]/94 hover:bg-[#192336] border border-white/14 hover:border-sky-400/50 text-sky-300 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
                  className="hidden xl:inline-flex h-8 items-center gap-1 px-2.5 rounded-lg bg-[#0f141e]/94 hover:bg-[#192336] border border-white/14 hover:border-emerald-400/50 text-emerald-300 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Copiar link público para jogar online na mesma partida"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Link Copiado!' : 'Link Público'}</span>
                </button>
              )}

              {onStartTraining && (
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onStartTraining();
                  }}
                  className="h-7 sm:h-8 inline-flex items-center gap-1 px-2 sm:px-2.5 rounded-lg bg-[#0f141e]/94 hover:bg-[#192336] border border-emerald-400/35 hover:border-emerald-400 text-emerald-300 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Entrar direto na Ilha de Treinamento Livre (Alvos 15m–120m + Munição Infinita)"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Treino</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setCustomRoomOpen(true);
                }}
                className="h-7 sm:h-8 inline-flex items-center gap-1 px-2 sm:px-2.5 rounded-lg bg-[#0f141e]/94 hover:bg-[#192336] border border-amber-400/35 hover:border-amber-400 text-amber-300 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Criar ou entrar em Salas Personalizadas (X1, Gel Infinito, Só Capa)"
              >
                <Swords className="w-3.5 h-3.5" />
                <span>Sala X1</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setClanModalOpen(true);
                }}
                className="h-7 sm:h-8 inline-flex items-center gap-1 px-2 sm:px-2.5 rounded-lg bg-[#0f141e]/94 hover:bg-[#192336] border border-indigo-400/35 hover:border-indigo-400 text-indigo-200 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Clãs e Guildas com TAG e chat privado"
              >
                <Shield className="w-3.5 h-3.5 text-indigo-300" />
                <span>{loadout.clanTag ? `[${loadout.clanTag}]` : 'Clã'}</span>
              </button>

              <div className="shrink-0">
                <LobbyGlobalChat
                  playerId={_localPlayerId || 'MHP-PLAYER'}
                  playerNick={loadout.clanTag ? `[${loadout.clanTag}] ${displayNick}` : displayNick}
                  playerLevel={passLevel}
                  playerRankPoints={currentRp}
                  playerVerified={Boolean(loadout.vf)}
                  playerElitePass={Boolean(inventory.prem)}
                  onUiClick={onUiClick}
                />
              </div>
            </div>
          </div>

          {/* Bottom Right: Solo/Duo/Squad Selector + Compact Mobile Mode Selector + Glowing Amber START Focal Anchor */}
          <div className="codm-slide-right pointer-events-auto flex flex-col items-end gap-1 shrink-0">
            {!isClashFormat(loadout.gameFormat) && (
              <div className="flex items-center gap-1 bg-[#09101d]/94 border border-white/15 rounded-lg p-0.5 shadow-lg">
                {(['solo', 'duo', 'squad'] as BrTeamSize[]).map((sz) => {
                  const active = (loadout.brTeamSize || 'squad') === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      data-codm-sfx="tab"
                      onClick={() => {
                        onUiClick();
                        update({ brTeamSize: sz });
                      }}
                      className={`codm-btn px-2 sm:px-2.5 py-0.5 sm:py-1 rounded text-[9px] sm:text-[10px] font-display font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${
                        active
                          ? 'bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950 shadow'
                          : 'text-slate-300 hover:text-white hover:bg-white/8'
                      }`}
                    >
                      {sz === 'solo' ? 'SOLO' : sz === 'duo' ? 'DUO' : 'SQUAD'}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              data-codm-sfx="tab"
              onClick={() => {
                onUiClick();
                setModeDrawerOpen(true);
              }}
              className="codm-btn xl:hidden flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-[#0b1220]/95 border border-white/16 hover:border-amber-400/60 text-left shadow-lg cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <div className="min-w-0 leading-tight">
                <div className="text-[8px] sm:text-[9px] font-bold uppercase tracking-wider text-slate-400 truncate max-w-[115px]">
                  {getMapMeta(loadout.mapId).name} · Modo
                </div>
                <div className="font-display text-[10px] sm:text-xs font-extrabold text-white truncate max-w-[115px]">
                  {activeModeDef.label}
                </div>
              </div>
              <ChevronRight className="w-3 h-3 text-amber-300 shrink-0" />
            </button>

            <button
              type="button"
              data-codm-sfx="start"
              onClick={() => {
                setModeDrawerOpen(false);
                onStartMatch();
              }}
              className="codm-btn codm-play-pulse shrink-0 px-5 sm:px-9 lg:px-12 py-1.5 sm:py-2.5 rounded-[10px] bg-gradient-to-b from-[#fbbf24] to-[#ea580c] border-2 border-[#fde68a] text-white font-display font-black tracking-[1.5px] sm:tracking-[2px] hover:scale-[1.03] cursor-pointer flex flex-col items-center leading-none"
            >
              <span className="text-base sm:text-xl lg:text-2xl">START</span>
              <span className="text-[8px] sm:text-[9px] font-bold tracking-[1.2px] text-amber-100/95 mt-0.5 uppercase">
                {!isClashFormat(loadout.gameFormat)
                  ? `${(loadout.brTeamSize || 'squad').toUpperCase()} · `
                  : ''}
                {loadout.matchMode === 'ranked' ? 'RANKEADA' : 'CLÁSSICA'} · {modeTotalPlayers}P
              </span>
            </button>
          </div>
        </footer>
      )}

      {/* CINEMATIC WIDESCREEN MODE & MAP SELECTOR MODAL (Layout 5) */}
      {modeDrawerOpen && activeTab === 'lobby' && (
        <Suspense fallback={null}>
          <CinematicModeSelectorModal
            loadout={loadout}
            rankLabel={rankInfo.fullLabel}
            onlinePlayersCount={onlinePlayersCount}
            mpConnected={mpConnected}
            mpLatencyMs={mpLatencyMs}
            onUpdateLoadout={update}
            onStartMatch={onStartMatch}
            onClose={() => setModeDrawerOpen(false)}
            onUiClick={onUiClick}
          />
        </Suspense>
      )}

      {/* Lobby News & Updates Showcase Modal */}
      {newsModalOpen && activeTab === 'lobby' && (
        <div
          className="fixed inset-0 z-30 pointer-events-auto bg-black/78 flex items-center justify-center p-3 sm:p-5"
          onClick={() => setNewsModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[90dvh] bg-[#0b1320]/98 border border-white/16 rounded-xl flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header + Category Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-white/10 bg-[#080e19]">
              <div className="flex items-center gap-2">
                <Newspaper className="w-4 h-4 text-amber-400 shrink-0" />
                <h2 className="font-display text-sm sm:text-base font-extrabold text-white tracking-wider uppercase">
                  Central de Novidades · v{APP_VERSION}
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                {lobbyNewsItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      setActiveNewsIdx(idx);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-bold tracking-wide transition-colors cursor-pointer ${
                      idx === activeNewsIdx
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/6 hover:bg-white/12 text-slate-300'
                    }`}
                  >
                    {item.tabLabel}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setNewsModalOpen(false);
                  }}
                  className="ml-1 p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Fechar novidades"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="overflow-y-auto game-scroll p-4 sm:p-5 space-y-4">
              {/* Featured 16:9 In-Game Artwork Banner */}
              <div className="relative rounded-xl overflow-hidden border border-white/14 bg-slate-950 aspect-[16/9]">
                {!brokenNewsImgs[activeNewsItem.id] ? (
                  <img
                    src={activeNewsItem.image}
                    alt={activeNewsItem.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setBrokenNewsImgs((prev) => ({ ...prev, [activeNewsItem.id]: true }))
                    }
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className={`w-full h-full bg-gradient-to-br ${activeNewsItem.fallbackGradient}`} />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#060a12] via-[#060a12]/45 to-transparent" />

                {/* Prev / Next Arrows */}
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setActiveNewsIdx((prev) => (prev + lobbyNewsItems.length - 1) % lobbyNewsItems.length);
                  }}
                  aria-label="Novidade anterior"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-[#080d16]/85 hover:bg-[#131d30] border border-white/18 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setActiveNewsIdx((prev) => (prev + 1) % lobbyNewsItems.length);
                  }}
                  aria-label="Próxima novidade"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-[#080d16]/85 hover:bg-[#131d30] border border-white/18 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-end gap-3">
                  {activeNewsItem.logoImg && !brokenRoyaleLogo && (
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border-2 border-amber-400/85 bg-slate-950 shrink-0 shadow-[0_0_20px_rgba(245,158,11,0.55)]">
                      <img
                        src={activeNewsItem.logoImg}
                        alt="Logo oficial da arma do Dimas Royale"
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenRoyaleLogo(true)}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className={`text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.14em] ${activeNewsItem.accentText}`}>
                      {activeNewsItem.kicker}
                    </div>
                    <h3 className="font-display text-lg sm:text-2xl font-black text-white tracking-wide mt-0.5">
                      {activeNewsItem.title}
                    </h3>
                  </div>
                </div>
              </div>

              {/* Description + Patch Highlights + Primary Action */}
              <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-end">
                <div className="space-y-2.5">
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {activeNewsItem.summary}
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-200">
                    {activeNewsItem.highlights.map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => handleNewsCta(activeNewsItem.id)}
                  className={`shrink-0 px-5 py-2.5 rounded-lg font-display text-xs sm:text-sm font-black uppercase tracking-wider transition-colors cursor-pointer shadow-lg ${activeNewsItem.ctaStyle}`}
                >
                  {activeNewsItem.ctaLabel}
                </button>
              </div>

              {/* Visual Switcher Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5 pt-2 border-t border-white/10">
                {lobbyNewsItems.map((item, idx) => {
                  const selected = idx === activeNewsIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setActiveNewsIdx(idx);
                      }}
                      className={`group relative rounded-lg overflow-hidden border text-left transition-all cursor-pointer aspect-[16/9] bg-slate-950 ${
                        selected
                          ? `${item.accentBorder} ring-1 ring-amber-400/70`
                          : 'border-white/12 opacity-75 hover:opacity-100'
                      }`}
                    >
                      {!brokenNewsImgs[item.id] ? (
                        <img
                          src={item.image}
                          alt={item.imageAlt}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenNewsImgs((prev) => ({ ...prev, [item.id]: true }))
                          }
                          className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className={`w-full h-full bg-gradient-to-br ${item.fallbackGradient}`} />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#060a12] via-[#060a12]/45 to-transparent" />
                      <div className="absolute inset-x-0 bottom-0 p-1.5 sm:p-2">
                        <div className="text-[9px] sm:text-[10px] font-display font-extrabold text-white truncate">
                          {item.tabLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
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
      {/* Dimas Royale Modal (Free Fire Luck Royale with 30-Day Automatic Legendary Rotation) */}
      {dimasRoyaleOpen && (
        <Suspense fallback={null}>
          <DimasRoyaleModal
            loadout={loadout}
            inventory={inventory}
            onSpin={(count) =>
              onDimasRoyaleSpin
                ? onDimasRoyaleSpin(count)
                : { ok: false, message: 'Dimas Royale indisponível no momento.' }
            }
            onEquipSkin={(weaponIndex, skinIndex) => {
              update({ pri: weaponIndex, ws: skinIndex });
              showToast(`Arma Lendária equipada: ${WEAPON_SKINS[skinIndex]?.n || 'Dimas Royale'}!`);
            }}
            onOpenRecharge={() => {
              setDimasRoyaleOpen(false);
              openRechargeModal('diamonds');
            }}
            onPreviewWeapon3D={onPreviewEvoWeapon}
            onLobbyCameraModeChange={onLobbyCameraModeChange}
            onClose={() => setDimasRoyaleOpen(false)}
            onUiClick={onUiClick}
          />
        </Suspense>
      )}

      {/* Diamond, Coins & VIP Plans Brazilian Checkout Modal (only mounted when open!) */}
      {rechargeModalOpen && (
        <div className="pointer-events-auto">
          <Suspense fallback={null}>
            <DiamondStoreModal
              open={rechargeModalOpen}
              initialCategory={rechargeCategory}
              playerId={_localPlayerId || 'MHP-PLAYER'}
              playerNick={displayNick}
              currentDiamonds={inventory.d}
              currentCoins={inventory.g}
              activeVipPlan={inventory.vipPlan ?? null}
              onClose={() => setRechargeModalOpen(false)}
              onCreditPurchase={(reward) => {
                onCreditRecharge?.(reward);
                if (reward.diamonds > 0) {
                  const extras = loadShopWalletExtras();
                  saveShopWalletExtras({
                    ...extras,
                    cumulativeRechargeDiamonds: extras.cumulativeRechargeDiamonds + reward.diamonds,
                  });
                }
                showToast(
                  `Recarga creditada! +${reward.diamonds.toLocaleString('pt-BR')} Dimas${
                    reward.coins > 0 ? ` +${reward.coins.toLocaleString('pt-BR')} Moedas` : ''
                  }`,
                );
              }}
              onUiClick={onUiClick}
            />
          </Suspense>
        </div>
      )}

      {/* Sorte Royale Hub (Ouro Royale, Arma Royale, Escolha Royale) */}
      {sorteRoyaleOpen && (
        <Suspense fallback={null}>
          <SorteRoyale2026Modal
            open={sorteRoyaleOpen}
            inventory={inventory}
            onClose={() => setSorteRoyaleOpen(false)}
            onOpenDimasRoyale={() => {
              setSorteRoyaleOpen(false);
              setActiveTab('lobby');
              setDimasRoyaleOpen(true);
            }}
            onShopTransaction={handleShopTxFallback}
            onUiClick={onUiClick}
          />
        </Suspense>
      )}

      {/* Cofre & Presets 1/2/3 + Central de Eventos 2026 */}
      {vaultEventsModal.open && (
        <Suspense fallback={null}>
          <LobbyVaultAndEventsModal
            open={vaultEventsModal.open}
            initialMode={vaultEventsModal.mode}
            loadout={loadout}
            inventory={inventory}
            onClose={() => setVaultEventsModal((prev) => ({ ...prev, open: false }))}
            onUpdateLoadout={update}
            onShopTransaction={handleShopTxFallback}
            onOpenDailyCheckin={() => {
              setVaultEventsModal((prev) => ({ ...prev, open: false }));
              setDailyCheckinOpen(true);
            }}
            onOpenRecharge={() => {
              setVaultEventsModal((prev) => ({ ...prev, open: false }));
              openRechargeModal('diamonds');
            }}
            onPlayEmote={onPlayEmote}
            onTriggerHeroPose={onTriggerHeroPose}
            onUiClick={onUiClick}
          />
        </Suspense>
      )}

      {cloudModalOpen && (
        <CloudAccountModal
          open={cloudModalOpen}
          localPlayerId={_localPlayerId || 'MHP-PLAYER'}
          onClose={() => setCloudModalOpen(false)}
          onManualSync={async () => {
            if (onManualCloudSync) await onManualCloudSync();
          }}
        />
      )}

      {customRoomOpen && (
        <Suspense fallback={null}>
          <CustomRoomModal
            open={customRoomOpen}
            onClose={() => setCustomRoomOpen(false)}
            playerId={_localPlayerId || 'MHP-PLAYER'}
            playerNick={displayNick}
            onLaunchCustomRoom={(rules, mapId, format) => {
              if (onLaunchCustomRoom) {
                onLaunchCustomRoom(rules, mapId, format);
              } else {
                update({ mapId, gameFormat: format });
                onStartMatch();
              }
            }}
            onUiClick={onUiClick}
          />
        </Suspense>
      )}

      {clanModalOpen && (
        <Suspense fallback={null}>
          <ClanModal
            open={clanModalOpen}
            onClose={() => setClanModalOpen(false)}
            playerNick={displayNick}
            rankedPoints={currentRp}
            currentClanId={loadout.clanId ?? undefined}
            onClanChanged={(clanInfo) => {
              update({
                clanId: clanInfo.clanId,
                clanTag: clanInfo.clanTag,
                clanName: clanInfo.clanName,
              });
            }}
            onOpenCloudAuth={() => setCloudModalOpen(true)}
            onUiClick={onUiClick}
          />
        </Suspense>
      )}

      {dailyCheckinOpen && (
        <Suspense fallback={null}>
          <DailyCheckinModal
            checkinState={checkinState}
            onClaimToday={handleClaimDailyToday}
            onClose={() => setDailyCheckinOpen(false)}
            onUiClick={onUiClick}
          />
        </Suspense>
      )}

      {leaderboardOpen && (
        <Suspense fallback={null}>
          <LobbyLeaderboardModal
            localPlayerId={_localPlayerId || 'MHP-PLAYER'}
            localNick={displayNick}
            localLevel={passLevel}
            localRp={currentRp}
            localWins={inventory.st.w}
            localKills={inventory.st.k}
            localMatches={inventory.st.p}
            localVerified={Boolean(loadout.vf)}
            onlinePlayers={onlinePlayers}
            onOpenCloudLogin={() => setCloudModalOpen(true)}
            onClose={() => setLeaderboardOpen(false)}
            onUiClick={onUiClick}
          />
        </Suspense>
      )}

      {mailboxOpen && (
        <Suspense fallback={null}>
          <MailboxCodiguinModal
            mailboxState={mailboxState}
            initialTab={mailboxInitialTab}
            onClaimMail={handleClaimMailItem}
            onClaimAllMail={handleClaimAllMail}
            onRedeemCodiguin={handleRedeemCodiguin}
            onClose={() => setMailboxOpen(false)}
            onUiClick={onUiClick}
          />
        </Suspense>
      )}

      {squadTeamOpen && (
        <Suspense fallback={null}>
          <SquadTeamModal
            localPlayerId={_localPlayerId || 'MHP-PLAYER'}
            localNick={displayNick}
            localLevel={passLevel}
            localHeroLabel={activeHeroName}
            localReady={localSquadReady}
            squadFriends={squadFriends}
            squadLeaderId={_squadLeaderId ?? null}
            onToggleLocalReady={() => {
              const nextReady = !localSquadReady;
              setLocalSquadReady(nextReady);
              if (nextReady) {
                onTriggerHeroPose?.();
                showToast('Você está PRONTO para a partida!');
              }
            }}
            onJoinByTeamCode={(code) =>
              onJoinByTeamCode
                ? onJoinByTeamCode(code)
                : { ok: false, message: 'Conexão multiplayer indisponível no momento.' }
            }
            onKickSquadMember={onKickSquadMember}
            onOpenFriends={onOpenFriends}
            onCopyInviteLink={onCopyInviteLink}
            onClose={() => setSquadTeamOpen(false)}
            onUiClick={onUiClick}
          />
        </Suspense>
      )}

      {hideLobbyHud && (
        <LobbyPhotoModeDock
          christmasEnabled={christmasSceneEnabled}
          onRotateLeft={() => onRotateLobbyHero?.(-0.65)}
          onRotateRight={() => onRotateLobbyHero?.(0.65)}
          onZoomIn={() => onAdjustLobbyZoom?.(-0.35)}
          onZoomOut={() => onAdjustLobbyZoom?.(0.35)}
          onResetCamera={() => {
            onResetLobbyCamera?.();
            onTriggerHeroPose?.();
          }}
          onTriggerPose={() => onTriggerHeroPose?.()}
          onToggleChristmas={handleToggleChristmasScene}
          onCapturePhoto={handleCapturePhoto}
          onExitPhotoMode={() => setPhotoMode(false)}
          onUiClick={onUiClick}
        />
      )}
    </div>
  );
});
LobbyOverlay.displayName = 'LobbyOverlay';
