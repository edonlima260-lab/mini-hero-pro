export type GamePhase = 'website' | 'loading' | 'intro_drop' | 'lobby' | 'matchmaking' | 'playing' | 'match_ending' | 'ended' | 'returning';
export type LobbyTab = 'lobby' | 'profile' | 'pass' | 'challenges' | 'armory' | 'shop' | 'career' | 'settings';
export type CameraMode = 0 | 1 | 2; // 0 = 1st person, 1 = Over-the-shoulder, 2 = Wide / Vehicle
export type MatchMode = 'classic' | 'ranked';
export type ClashMapId =
  | 'cs_ilha'
  | 'cs_favela'
  | 'cs_cidade'
  | 'cs_floresta'
  | 'cs_arena';
export type MapId = 'a_ilha' | 'bermuda' | 'ilha_tropical' | 'novo_recomeco' | ClashMapId;
export type GameFormat = 'br' | 'clash1v1' | 'clash2v2' | 'clash4v4' | 'training';
export type BrTeamSize = 'solo' | 'duo' | 'squad';
export type VoiceChannelMode = 'all' | 'proximity' | 'squad';
export type ClashRoundPhase = 'buy' | 'combat' | 'round_end';
export type EmoteId = 'booyah' | 'samba' | 'moonwalk' | 'pushup' | 'salute' | 'dab';
export type GyroMode = 'off' | 'scope_only' | 'always';

export interface ScopeSensitivityMap {
  redDot: number;
  scope2x: number;
  scope4x: number;
  scope8x: number;
}

export interface CustomRoomRules {
  roomCode: string;
  roomName: string;
  hostNick: string;
  mapId: MapId;
  gameFormat: GameFormat;
  maxHp: 100 | 200 | 500;
  infiniteAmmo: boolean;
  infiniteGloo: boolean;
  headshotOnly?: boolean;
  dynamicDayNight?: boolean;
}

export interface KillcamRecap {
  killerNick: string;
  killerHero: string;
  weaponName: string;
  distanceM: number;
  isHeadshot: boolean;
  killerHpRemaining: number;
  damageFatal: number;
}

export interface DownedHudState {
  isDowned: boolean;
  bleedoutPct: number;
  beingRevivedBy: string | null;
  reviveProgressPct: number;
  nearbyDownedAllyNick: string | null;
  revivingAllyPct: number;
}

export interface TrainingRangeHudState {
  active: boolean;
  shotsFired: number;
  hits: number;
  headshots: number;
  targetsKnocked: number;
  dps: number;
  accuracyPct: number;
  lastHitDistanceM: number;
}

export interface MapPoiDef {
  name: string;
  x: number;
  z: number;
  major?: boolean;
}

export type HudModuleId =
  | 'topBar'
  | 'minimap'
  | 'status'
  | 'weapons'
  | 'squad'
  | 'voice'
  | 'killFeed'
  | 'actions'
  | 'joystick'
  | 'touchRight'
  | 'touchFireLeft'
  | 'touchUtils'
  | 'btnMedkit'
  | 'btnGrenade'
  | 'btnSmoke'
  | 'btnIceWall'
  | 'btnJump'
  | 'btnCrouch'
  | 'btnAds'
  | 'btnReload'
  | 'btnSwitch'
  | 'prompt';

export type HudPresetId = 'stark' | 'freefire' | 'claw4' | 'minimal';

export type HudThemeId = 'stark_crimson' | 'shield_cyber' | 'wakanda_vibranium' | 'stealth_obsidian' | 'codm_ops';
export type HudPanelStyle = 'chamfer' | 'rounded' | 'minimal';
export type CrosshairStyle = 'classic' | 'tactical' | 'dot' | 'circle';
export type TouchButtonShape = 'round' | 'hex' | 'square';
export type HudIconPack = 'vanguard' | 'stark_hud' | 'minimal_pro';

export interface HudCustomStyle {
  theme: HudThemeId;
  accentColor: string;
  panelStyle: HudPanelStyle;
  globalScale: number;
  globalOpacity: number;
  crosshairStyle: CrosshairStyle;
  crosshairColor: string;
  crosshairSize: number;
  minimapShape: 'square' | 'circle';
  joystickMode: 'floating' | 'fixed';
  buttonShape: TouchButtonShape;
  iconPack?: HudIconPack;
  showWeaponSlotsMobile: boolean;
}

export interface HudModuleTransform {
  xPct: number;
  yPct: number;
  scale: number;
  opacity: number;
  visible: boolean;
}

export type HudLayoutMap = Record<HudModuleId, HudModuleTransform>;

export type SavedHudSlotId = 'slot1' | 'slot2' | 'slot3';

export interface SavedHudSlot {
  id: SavedHudSlotId;
  name: string;
  updatedAt: number;
  layout: HudLayoutMap;
  custom: HudCustomStyle;
  touchHud?: boolean;
}

export interface RankTierInfo {
  id: string;
  name: string;
  division: 'III' | 'II' | 'I' | '';
  fullLabel: string;
  minRp: number;
  nextRp: number;
  progressPct: number;
  color: string;
  accent: string;
  badgeTier: 'low' | 'mid' | 'high' | 'challenger';
}

export interface CharacterLook {
  n: string;
  s: number; // skin
  t: number; // torso
  p: number; // pants
  h: number; // hair/helmet
  boot?: number;
  armor?: number;
  helm?: number;
  camo?: number[];
  cape?: number;
  emb?: number;
  mask?: number;
  glow?: number;
  spike?: number;
  band?: number;
  eyes?: number;
  scarf?: number;
  skirt?: number;
  ribbon?: number;
  long?: number;
  katana?: number;
  bun?: number;
  pads?: number;
  ears?: number;
  arm?: number;
  spd?: number;
  ice?: number;
  regen?: number;
  ab?: string;
  nvg?: number;
  headset?: number;
  ghillie?: boolean;
  flightMask?: boolean;
  glbModel?: string;
  glbTint?: { armorHex?: number; clothHex?: number; accentHex?: number };
  customHeroStyle?:
    | 'nova_striker'
    | 'marcus_cyber'
    | 'wrench_shadow'
    | 'panico_ghostface'
    | 'codm_ghost'
    | 'codm_price'
    | 'codm_krueger'
    | 'codm_spectre';
  disableShadowCast?: boolean;
  playerNick?: string;
  verified?: boolean;
  accentHex?: string;
  subtitle?: string;
  shieldBack?: boolean;
  hammer?: boolean;
  arcReactor?: boolean;
  claws?: boolean;
  bow?: boolean;
  webPattern?: boolean;
  chaosAura?: boolean;
  hulkScale?: number;
  tiara?: boolean;
  eyeAmulet?: boolean;
  metallic?: boolean;
  shoulderArmor?: boolean;
  eyepiece?: boolean;
  widowBite?: boolean;
  faceplate?: boolean;
  ghillieCloak?: boolean;
  ghillieLeaves?: boolean;
  ghillieFull?: boolean;
  ghillieDesert?: boolean;
  usArmy?: 'ranger' | 'delta' | 'marine';
  nanoSpy?: boolean;
  utilityUniform?: boolean;
  goldCrown?: boolean;
  wavyBlonde?: boolean;
  cartoonBean?: boolean;
  skeletonHero?: boolean;
  modularOutfit?: ModularOutfitConfig;
  customGlbId?: string | null;
  customGlbName?: string;
}

export type ModularHeadgearId = 'none' | 'nvg_helmet' | 'balaclava' | 'beret' | 'pilot_visor' | 'ghillie_hood';
export type ModularVestId = 'none' | 'plate_carrier' | 'heavy_juggernaut' | 'ghillie_mantle' | 'flight_harness';
export type ModularBackGearId = 'none' | 'tactical_pack' | 'tactical_cape' | 'radio_pack';

export interface ModularOutfitConfig {
  headgear: ModularHeadgearId;
  vest: ModularVestId;
  gear: ModularBackGearId;
  outfitTint: string;
}

export type WeaponSkinFinish =
  | 'matte'
  | 'gold'
  | 'neon'
  | 'ruby'
  | 'camo'
  | 'ice'
  | 'chrome'
  | 'carbon'
  | 'wood'
  | 'fde'
  | 'energy'
  | 'vibranium'
  | 'plasma'
  | 'titanium'
  | 'damascus'
  | 'uru'
  | 'fire'
  | 'diamond'
  | 'dragon'
  | 'dark_matter'
  | 'codm_damascus'
  | 'mythic_demon'
  | 'mythic_morningstar'
  | 'mythic_cyber';

export type WeaponSkinEffectType =
  | 'fire_flame'
  | 'royale_inferno'
  | 'dragon_fire'
  | 'dragon_lights'
  | 'diamond_sparkle'
  | 'crimson_lightning'
  | 'frost_crystals'
  | 'plasma_orbit'
  | 'gold_ember'
  | 'vibranium_pulse'
  | 'dark_matter_vortex'
  | 'mythic_demon_core'
  | 'mythic_morningstar_halo'
  | 'mythic_cyber_pulse';

export interface WeaponSkinDef {
  n: string;
  c: number;
  mt: number;
  em: number;
  finish?: WeaponSkinFinish;
  sub?: string;
  isGlowing?: boolean;
  glowColor?: number;
  pulseSpeed?: number;
  effectType?: WeaponSkinEffectType;
  trailColor?: number;
  muzzleColor?: number;
  effectLabel?: string;
  isEvo?: boolean;
  evoMaxLevel?: number;
  isRoyaleLegendary?: boolean;
  royaleSeason?: number;
  deathEffect?: 'inferno_skull' | 'phoenix_fire' | 'solar_reaper';
}

export interface ParachuteSkinDef {
  n: string;
  c: number;
  accent: number;
  pattern:
    | 'solid'
    | 'bat'
    | 'camo'
    | 'stripe'
    | 'brigade'
    | 'eagle'
    | 'digital'
    | 'shark'
    | 'phoenix'
    | 'carbon'
    | 'arctic'
    | 'lightning';
  sub: string;
}

export interface WeaponDef {
  id: number;
  n: string;
  at: string;
  rate: number;
  dmg: number;
  mag: number;
  pel: number;
  sp: number;
  rng: number;
  auto: boolean;
  rl: number;
  zoom: number;
  slot: 0 | 1 | 2;
  color: number;
}

export type GraphicsPreset = 'ultra_light' | 'ultra_fps' | 'ultra_4k_120' | 'performance' | 'balanced' | 'quality' | 'custom';
export type ParticleDensityLevel = 0 | 1 | 2 | 3;

export type KeybindAction =
  | 'iceWall'
  | 'medkit'
  | 'grenade'
  | 'interact'
  | 'reload'
  | 'crouch'
  | 'ads'
  | 'camera'
  | 'map'
  | 'ping'
  | 'voicePtt'
  | 'drone'
  | 'smokeGrenade';

export type KeybindMap = Record<KeybindAction, string>;

export interface LoadoutConfig {
  sel: number;
  pri: number;
  sec: number;
  ws: number;
  ou: number;
  parachuteSkin: number;
  tm: number;
  wx: number;
  dynamicWeather: boolean;
  hr: number;
  nick: string;
  avatarId?: number;
  bn: number;
  an: number;
  vf: boolean;
  sil: boolean;
  sc: 0 | 1 | 2;
  mu: boolean;
  sh: boolean;
  vd: 0 | 1 | 2;
  hs: 0 | 1 | 2;
  bo: 0 | 1 | 2;
  fp: boolean;
  vb: boolean;
  sd: boolean;
  q: 0 | 1 | 2 | 3;
  targetFps: 60 | 90 | 120 | 144;
  dynamicRes: boolean;
  grassDensity: 0 | 1 | 2;
  gfxPreset: GraphicsPreset;
  particleDensity: ParticleDensityLevel;
  unityPostProcess?: boolean;
  unityBloom?: boolean;
  unityReflections?: boolean;
  maxGraphics?: boolean;
  sens: number;
  sensFirstPerson: number;
  sensThirdPerson: number;
  scopeSens?: ScopeSensitivityMap;
  gyroMode?: GyroMode;
  gyroSens?: number;
  gyroInvertY?: boolean;
  aimAssistStrength?: number; // 0..100
  dynamicTimeOfDay?: boolean;
  autoFpsOptimize?: boolean;
  clanId?: string | null;
  clanTag?: string;
  clanName?: string;
  keybinds: KeybindMap;
  touchHud: boolean;
  gameFormat: GameFormat;
  matchMode: MatchMode;
  brTeamSize?: BrTeamSize;
  autoFillTeam?: boolean;
  mapId: MapId;
  hudLayout: HudLayoutMap;
  hudCustom?: HudCustomStyle;
  savedHudSlots?: Partial<Record<SavedHudSlotId, SavedHudSlot>>;
  activeHudSlotId?: SavedHudSlotId | null;
  modularOutfit?: ModularOutfitConfig;
  customGlbId?: string | null;
  customGlbName?: string;
  equippedEmotes?: EmoteId[];
}

export interface ChallengeProgress {
  k: number;
  p: number;
  t: number;
  d: string;
}

export interface MatchHistoryEntry {
  id: string;
  dateIso: string;
  kills: number;
  headshots: number;
  damageDealt: number;
  placement: number;
  totalPlayers: number;
  victory: boolean;
  survivalSeconds: number;
  squadSize: number;
  kdAtMatch: number;
  winRateAtMatch: number;
}

export interface WeeklyMissionProgress {
  weekKey: string;
  kills: number;
  wins: number;
  matches: number;
  damage: number;
  headshots: number;
  claimed: [boolean, boolean, boolean, boolean];
}

export interface PlayerInventory {
  g: number;
  d: number;
  own: string[];
  xp: number;
  prem: boolean;
  vipPlan?: 'weekly' | 'monthly' | 'pro' | null;
  vipExpiresAt?: string | null;
  ordersCount?: number;
  likes: number;
  likedIds?: string[];
  bonus5kGranted?: boolean;
  ch: ChallengeProgress;
  cl: [boolean, boolean, boolean];
  weekly: WeeklyMissionProgress;
  history: MatchHistoryEntry[];
  rankedPoints: number;
  bestRankedPoints: number;
  st: {
    p: number;
    k: number;
    w: number;
    hs: number;
    dmg: number;
  };
}

export interface KillFeedItem {
  id: number;
  killer: string;
  victim: string;
  weaponIndex: number | null;
  isMe: boolean;
  isHeadshot: boolean;
  killerElitePass?: boolean;
  victimElitePass?: boolean;
  killerVerified?: boolean;
  victimVerified?: boolean;
  killerGoldenSkull?: boolean;
  killerRoyaleLegendary?: boolean;
  killerSkinName?: string;
}

export type GameNotificationKind =
  | 'kill'
  | 'loot'
  | 'drop'
  | 'zone'
  | 'like'
  | 'system'
  | 'squad'
  | 'friend'
  | 'match'
  | 'rank';

export interface GameNotificationItem {
  id: number;
  kind: GameNotificationKind;
  title: string;
  detail?: string;
  accent?: 'red' | 'amber' | 'cyan' | 'emerald' | 'pink';
  createdAt: number;
}

export interface AppNotificationItem {
  id: string;
  kind: 'squad' | 'friend' | 'match' | 'rank' | 'like' | 'system';
  title: string;
  detail: string;
  accent: 'red' | 'amber' | 'cyan' | 'emerald' | 'pink';
  createdAt: number;
  read: boolean;
  actionLabel?: string;
  secondaryActionLabel?: string;
  meta?: {
    playerId?: string;
    squadId?: string;
    mapId?: MapId;
    matchMode?: MatchMode;
    gameFormat?: GameFormat;
    openUpdate?: boolean;
  };
}

export interface SquadSyncSettings {
  squadId: string;
  leaderId: string;
  gameFormat: GameFormat;
  mapId: MapId;
  matchMode: MatchMode;
}

export interface SquadMatchLaunchEvent {
  squadId: string;
  leaderId: string;
  leaderNick: string;
  gameFormat: GameFormat;
  mapId: MapId;
  matchMode: MatchMode;
  roomId?: string;
}

export interface SpectatorHudState {
  active: boolean;
  targetId: string;
  targetNick: string;
  targetHero: string;
  targetHp: number;
  targetArmor: number;
  targetKills: number;
  targetWeaponIndex: number;
  targetWeaponName: string;
  targetElitePass: boolean;
  targetIsBot: boolean;
  targetIsReal: boolean;
  likedTarget: boolean;
  totalTargets: number;
  spectatorIndex: number;
}

export type DamageHitKind = 'normal' | 'crit' | 'armor_break' | 'gloo' | 'incoming';

export interface DamageNumberItem {
  id: number;
  x: number;
  y: number;
  amount: number;
  isHeadshot: boolean;
  isIncoming: boolean;
  kind?: DamageHitKind;
  isLethal?: boolean;
  armorAbsorbed?: boolean;
  spreadX?: number;
  peakY?: number;
  driftY?: number;
  tiltDeg?: number;
  scalePeak?: number;
  distanceM?: number;
  comboIndex?: number;
}

export type FriendStatus = 'online' | 'offline' | 'ingame';

export interface PlayerLookSummary {
  sel: number;
  hr: number;
  ou: number;
  an: number;
  bn: number;
  pri: number;
  ws: number;
  hasElitePass?: boolean;
  verified?: boolean;
}

export interface OnlinePlayerSummary {
  playerId: string;
  nick: string;
  level: number;
  status: 'lobby' | 'matchmaking' | 'ingame';
  mapId?: MapId;
  matchMode?: MatchMode;
  squadId?: string | null;
  look: PlayerLookSummary;
  likes?: number;
}

export interface IncomingFriendRequest {
  fromPlayerId: string;
  fromNick: string;
  fromLevel: number;
  fromLook: PlayerLookSummary;
}

export interface IncomingSquadInvite {
  squadId: string;
  fromPlayerId: string;
  fromNick: string;
  fromLevel: number;
  fromLook: PlayerLookSummary;
  gameFormat?: GameFormat;
  mapId?: MapId;
  matchMode?: MatchMode;
}

export interface RemotePlayerState {
  playerId: string;
  nick: string;
  teamId: string;
  look: PlayerLookSummary;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  armor: number;
  alive: boolean;
  air: 0 | 1 | 2 | 3;
  w: number;
  cr: number;
  vehType: 'car' | 'moto' | 'heli' | null;
  silOn: boolean;
  kills: number;
  emote?: EmoteId | null;
}

export interface OnlineMatchRoomInfo {
  roomId: string;
  mapId: MapId;
  matchMode: MatchMode;
  teamSize?: BrTeamSize;
  planeAngle: number;
  planeOffset: number;
  zoneSeed: number;
  players: RemotePlayerState[];
  localTeamId: string;
}

export interface FriendItem {
  id: string;
  playerId?: string;
  isReal?: boolean;
  hasElitePass?: boolean;
  verified?: boolean;
  likes?: number;
  nick: string;
  level: number;
  status: FriendStatus;
  sel: number;
  hr: number;
  ou: number;
  an: number;
  bn: number;
  pri: number;
  ws: number;
}

export interface SquadTeammateHud {
  id: string;
  nick: string;
  hp: number;
  alive: boolean;
  kills: number;
  distanceM: number;
  muted: boolean;
  speaking: boolean;
  hasElitePass?: boolean;
  verified?: boolean;
  slotNumber: number;
  colorHex: string;
  locationName: string;
  compassDir: string;
  statusLabel?: string;
  inVehicle?: boolean;
  airborne?: boolean;
  isRealFriend?: boolean;
  screenX: number;
  screenY: number;
  onScreen: boolean;
  edgeAngleDeg: number;
  nearCrosshair?: boolean;
}

export interface VoicePeerHud {
  peerId: string;
  nick: string;
  distanceM: number;
  speaking: boolean;
  muted: boolean;
  isSquad: boolean;
  gainPct: number;
}

export interface VoiceStateHud {
  micEnabled: boolean;
  micMode: 'open' | 'ptt' | 'off';
  voiceChannel: VoiceChannelMode;
  micLevel: number;
  speaking: boolean;
  pttActive: boolean;
  micPermission: 'prompt' | 'granted' | 'denied' | 'unsupported';
  wsConnected: boolean;
  relayActive?: boolean;
  roomId: string;
  connectedPeersCount: number;
  nearbySpeakers: VoicePeerHud[];
}

export type BackpackLevel = 0 | 1 | 2 | 3 | 4 | 5;
export type HoloScopeType = 0 | 1 | 2 | 3 | 4 | 5;
export type AttachmentTier = 0 | 1 | 2 | 3;

export interface ThermalTargetHud {
  id: string;
  x: number; // normalized 0..1 screen X
  y: number; // normalized 0..1 screen Y
  distM: number;
  kind: 'enemy' | 'zombie';
  hpPct: number;
  sizePx: number;
}

export interface DangerZoneHudState {
  enabled: boolean;
  warning: boolean;
  active: boolean;
  secondsToNext: number;
  secondsLeft: number;
  insidePlayer: boolean;
  sheltered: boolean;
}

export interface DropLootItemHud {
  id: string;
  kind: 'weapon' | 'armor' | 'drone' | 'attachment' | 'consumable' | 'ammo' | 'backpack' | 'ice_wall';
  itemVariant?: 'medkit' | 'frag' | 'smoke' | 'silencer';
  attachCategory?: 'scope' | 'stock' | 'mag' | 'silencer';
  attachTier?: AttachmentTier;
  scopeVariant?: HoloScopeType;
  name: string;
  detail: string;
  weaponIndex?: number;
  skinIndex?: number;
  ammoCaliber?: string;
  ammoAmount?: number;
  backpackLevel?: BackpackLevel;
  armorAmount?: number;
  medkits?: number;
  frags?: number;
  smokes?: number;
  iceWalls?: number;
  drones?: number;
  taken: boolean;
}

export interface DropInspectorHud {
  dropId: number;
  sourceType?: 'drop' | 'elite_death';
  ownerNick?: string;
  lootThemeLabel?: string;
  lootAccent?: string;
  smokeActive: boolean;
  itemsRemaining: number;
  weaponsRemaining: number;
  items: DropLootItemHud[];
}

export interface ClashHudState {
  active: boolean;
  round: number;
  maxRounds: number;
  winsA: number;
  winsB: number;
  phase: ClashRoundPhase;
  phaseSecondsLeft: number;
  cash: number;
  aliveA: number;
  aliveB: number;
  shopOpen: boolean;
  teamSize?: 1 | 2 | 4;
  modeLabel?: 'X1' | '2v2' | '4v4';
  arenaName?: string;
}

export interface VendingShopItemHud {
  id:
    | 'vest3'
    | 'medkit2'
    | 'gloo3'
    | 'ammo_pack'
    | 'frags2'
    | 'uav_drone'
    | 'adrenaline'
    | 'awm_drop'
    | 'revive_squad'
    | 'custom_drop'
    | 'bounty_contract';
  name: string;
  detail: string;
  cost: number;
  accent: string;
}

export interface WorldEventHud {
  active: boolean;
  kind: 'satellite' | 'convoy' | 'storm_surge';
  title: string;
  subtitle: string;
  x: number;
  z: number;
  distM: number;
  bearingDeg: number;
  timeLeftSec: number;
  hpPct?: number;
  collected?: boolean;
}

export interface TacticalContractHud {
  active: boolean;
  kind: 'bounty' | 'supply_run';
  title: string;
  targetName: string;
  distM: number;
  timeLeftSec: number;
  rewardTokens: number;
  x: number;
  z: number;
}

export interface NearbyThreatCue {
  id: string;
  relRad: number;
  distM: number;
  kind: 'gunshot' | 'vehicle' | 'sprint' | 'footstep';
  intensity: number;
}

export interface HudSnapshot {
  alive: number;
  total: number;
  kills: number;
  headshots: number;
  damageDealt: number;
  hp: number;
  maxHp?: number;
  armor: number;
  armorMax?: number;
  vestTier?: 0 | 1 | 2 | 3 | 4;
  vestDurabilityPct?: number;
  backpackLevel: BackpackLevel;
  backpackName: string;
  weaponIndex: number; // -1 when unarmed before looting
  activeCaliber: string;
  loadoutSlots: [number, number, number];
  ammo: number[];
  reserve: number[];
  ammoByCaliber?: Record<string, number>;
  reloading: number; // 0..1
  healing: number; // 0..1
  grenades: number;
  smokeGrenades: number;
  flashbangs?: number;
  molotovs?: number;
  flashBlindAlpha?: number;
  medkits: number;
  iceWalls: number;
  drones: number;
  droneActive: boolean;
  droneTimeLeft: number;
  droneMarkedCount: number;
  droneAltitude: number;
  crouching: boolean;
  sliding?: boolean;
  vaulting?: boolean;
  sprinting: boolean;
  autoSprint: boolean;
  ads: boolean;
  scoped: boolean;
  scopeZoomLabel: string;
  peekDir?: -1 | 0 | 1;
  breathPct?: number;
  breathHolding?: boolean;
  thermalActive: boolean;
  thermalTargets: ThermalTargetHud[];
  zombiesAlive: number;
  inVehicle: boolean;
  vehicleType: 'car' | 'moto' | 'heli' | null;
  vehicleName: string;
  vehicleSpeedKmh: number;
  vehicleMaxSpeedKmh: number;
  vehicleFuelPct: number;
  vehicleHpPct?: number;
  vehicleRpmPct: number;
  vehicleGear: string;
  vehicleNitroPct: number;
  vehicleBoosting: boolean;
  onZipline: boolean;
  airState: 0 | 1 | 2 | 3; // 0 ground, 1 plane, 2 skydive, 3 parachute
  altitude: number;
  groundAltitude?: number;
  dropSpeedKmh?: number;
  hiddenInBush: boolean;
  bearingDeg: number;
  compassDir: string;
  hourText: string;
  zoneDistance: number;
  zoneSecondsLeft: number;
  outsideZone: boolean;
  dangerZone: DangerZoneHudState;
  promptText: string;
  canInteract: boolean;
  cameraMode: CameraMode;
  crosshairSpread: number;
  hitMarker: 'none' | 'body' | 'armor' | 'head' | 'kill';
  damageFlash: number;
  damageDirectionRad: number | null;
  nearbyThreats: NearbyThreatCue[];
  nearestThreatDistM: number | null;
  bannerMessage: string;
  streakMessage: string;
  codmMedal?: { title: string; sub: string; accent: 'gold' | 'crimson' | 'cyan'; id: number } | null;
  killBannerActive?: boolean;
  killBannerGoldenSkull?: boolean;
  killBannerSkinName?: string;
  glooPreviewActive?: boolean;
  fps: number;
  frameTimeMs?: number;
  fpsAvg?: number;
  fpsTarget?: number;
  fpsStabilityPct?: number;
  fpsQuality?: 'ultra' | 'pro' | 'stable' | 'boost';
  graphicsTierLabel?: string;
  pingMs?: number;
  pingJitterMs?: number;
  netQuality?: 'ultra' | 'good' | 'fair' | 'poor' | 'reconnecting';
  netConnected?: boolean;
  netStabilityPct?: number;
  renderResLabel: string;
  hasSilencer: boolean;
  silencer: boolean;
  scopeLevel: 0 | 1 | 2;
  scopeVariant: HoloScopeType;
  unlockedScopes?: HoloScopeType[];
  scopeLabel: string;
  stockLevel: AttachmentTier;
  stockLabel: string;
  magLevel: AttachmentTier;
  magLabel: string;
  playerName: string;
  hasElitePass: boolean;
  heroLabel: string;
  bannerBg: string;
  bannerIndex: number;
  verified: boolean;
  weaponSkinColor: string;
  activeWeaponSkinGlow: boolean;
  activeWeaponSkinName: string;
  activeWeaponSkinIndex?: number;
  activeWeaponRoyaleLegendary?: boolean;
  weaponSlotSkins?: Record<number, number>;
  paused: boolean;
  pointerLocked: boolean;
  activePingCount: number;
  weatherLabel: string;
  weatherIndex: number;
  visibilityPct: number;
  renderDistMeters: number;
  squadTeammates: SquadTeammateHud[];
  voice: VoiceStateHud;
  activeDrop: DropInspectorHud | null;
  matchMode: MatchMode;
  gameFormat: GameFormat;
  mapId: MapId;
  mapHalfSize: number;
  currentLocationName: string;
  roomId?: string;
  realPlayersCount?: number;
  spectatorsCount: number;
  matchLikes: number;
  spectator: SpectatorHudState | null;
  downed?: DownedHudState | null;
  killcam?: KillcamRecap | null;
  training?: TrainingRangeHudState | null;
  customRoomCode?: string | null;
  autoFpsScalePct?: number;
  clash?: ClashHudState;
  nearbyLoot?: NearbyGroundLootHud[];
  activeEmoteId?: EmoteId | null;
  matchTokens?: number;
  vendingOpen?: boolean;
  vendingItems?: VendingShopItemHud[];
  vendingLocationName?: string;
  jumpPadFlying?: boolean;
  prematch?: PrematchHudState | null;
  worldEvent?: WorldEventHud | null;
  tacticalContract?: TacticalContractHud | null;
  tacticalReloadActive?: boolean;
  vehicleLeanOut?: boolean;
  killcamReplayActive?: boolean;
}

export interface PrematchHudState {
  active: boolean;
  secondsLeft: number;
  totalSeconds: number;
  playersReady: number;
  totalPlayers: number;
  boarding: boolean;
  mapName: string;
  modeLabel: string;
}

export type LobbyCameraMode = 'lobby' | 'armory_hero' | 'armory_weapon';

export interface NearbyGroundLootHud {
  uid: string;
  source: 'weapon' | 'consumable' | 'ammo' | 'attachment' | 'backpack' | 'drone';
  name: string;
  detail: string;
  distM: number;
  weaponIndex?: number;
  skinIndex?: number;
  itemKind?: 'silencer' | 'medkit' | 'frag' | 'smoke' | 'ice_wall';
  ammoCaliber?: '5.56mm' | '7.62mm' | '9mm' | '.50 AE' | '12 ga' | '.338';
  amount?: number;
  attachCategory?: 'scope' | 'stock' | 'mag';
  attachValue?: number;
  backpackLevel?: BackpackLevel;
}

export interface MatchSummary {
  victory: boolean;
  placement: number;
  totalPlayers: number;
  kills: number;
  headshots: number;
  damageDealt: number;
  survivalSeconds: number;
  coinsEarned: number;
  diamondsEarned: number;
  xpEarned: number;
  squadSize: number;
  matchMode: MatchMode;
  rpDelta: number;
  newRankedPoints: number;
  likesReceived: number;
  killerId?: string;
  killerNick?: string;
  killerHero?: string;
  killerIsReal?: boolean;
  killerElitePass?: boolean;
}
