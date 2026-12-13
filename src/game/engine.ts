import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FootstepSurface, NearbyVehicleAudioSnapshot, SoundEngine } from './audio';
import { TacticalPostShader } from './postFx';
import { DepthSSAOPass } from './ssaoPass';
import {
  WebGLFloatTextureSupport,
  buildUnityHdrpReflectionEnv,
  initWebGLFloatTextureSupport,
  unityCharacterWeatherUniforms,
} from './unityHdrpRig';
import { AtmosphericParticleMood, Ue5AtmosphericParticles, Ue5CoastalWildlife } from './ue5Atmosphere';
import {
  DeviceHardwareProfile,
  FramePacingGovernor,
  StormLightningState,
  computeTimeOfDayWarmth,
  detectDeviceHardwareProfile,
  snapDirectionalShadowTexels,
  stepStormLightning,
} from './engineCore';
import { TacticalHaptics } from './haptics';
import { AssetManager, AssetManagerStats, MatchCullLists } from './assetManager';
import { LobbyHangarStage } from './lobbyHangar';
import { SpawnIslandHandle, buildSpawnIsland } from './spawnIsland';
import { isIosDevice } from '../utils/mobileMedia';
import { clientToStagePoint, getLogicalViewportSize } from './fullscreen';
const CHRISTMAS_LOBBY_BG_URL = '/assets/aistudio/Lobby_Natalina_do_MiniHeroPro_ab042254.png';
import {
  AMMO_CALIBERS,
  AMMO_TYPES,
  AmmoCaliber,
  BACKPACK_CONFIGS,
  BANNERS,
  BASE_CHARACTERS,
  BOT_NAMES,
  CLASH_1V1_PLAYERS,
  CLASH_2V2_PLAYERS,
  CLASH_MATCH_PLAYERS,
  CLASH_SHOP_ITEMS,
  HEROES,
  HOLO_SCOPES,
  MAG_TIERS,
  PARACHUTE_SKINS,
  STOCK_TIERS,
  TACTICAL_LOOT_THEMES,
  TIME_PRESETS,
  TOTAL_MATCH_PLAYERS,
  VENDING_SHOP_ITEMS,
  WEAPONS,
  WEAPON_CURATED_SKINS,
  WEAPON_SKINS,
  WEATHER_PRESETS,
  calculateRankedDelta,
  canWeaponUseScope,
  canWeaponUseSilencer,
  formatKeyLabel,
  getClashTeamSize,
  getMapMeta,
  getWeaponCaliber,
  hexCss,
  isClashFormat,
  isClashMapId,
  isIntegrallySuppressedWeapon,
  isShotgunWeapon,
  isSidearmPistolWeapon,
  isSniperWeapon,
  normalizeMapId,
  resolveFriendLook,
  resolveLook,
  resolveLookSummary,
} from './constants';
import { drawFreeFireVShield, preloadHeroGlb } from './glbCharacters';
import {
  CharacterGroup,
  DropMeshGroup,
  GunGroup,
  PlaneMeshGroup,
  ReconDroneGroup,
  SmokeCloudGroup,
  TacticalLootBoxGroup,
  VehicleObject,
  ViewModelGroup,
  ZombieGroup,
  applyWeaponSkin,
  buildAmmoBoxMesh,
  buildBackpackPickupMesh,
  buildCharacter,
  buildDangerShellMesh,
  buildDangerTargetRingMesh,
  buildDronePickupMesh,
  buildFragGrenadePickupMesh,
  buildFuelCanPickupMesh,
  buildHoloScopePickupMesh,
  buildMagPickupMesh,
  buildMedkitPickupMesh,
  buildPlane,
  buildReconDroneMesh,
  buildSilencerPickupMesh,
  buildSmokeCloudGroup,
  buildSmokeGrenadePickupMesh,
  buildStockPickupMesh,
  buildSupplyDrop,
  buildTacticalLootBoxMesh,
  buildVehicle,
  buildViewModel,
  buildWeapon,
  buildZombie,
  buildParachuteRig,
  buildRealisticCanopyGeometry,
  getParachuteMaterial,
  setCharacterLod,
  setGunAttachments,
  setVehicleLod,
  updateWeaponGlow,
} from './models';
import {
  MultiplayerClient,
  MultiplayerDamagedEvent,
  MultiplayerGrenadeEvent,
  MultiplayerIceWallEvent,
  MultiplayerKillEvent,
  MultiplayerShootEvent,
} from './multiplayer';
import { ParticleSystem } from './particles';
import { RealismEffectsSystem } from './realismEffects';
import { ProximityVoiceManager } from './voice';
import { getEmoteDef } from './emotes';
import { CombatUpgradesManager, computeFlashbangBlindIntensity } from './combatUpgrades';
import { GyroController } from './gyroControls';
import { RealisticWeaponController } from './realisticWeaponController';
import { WorldEvent2027Manager } from './worldEvents2027';
import {
  AttachmentTier,
  BackpackLevel,
  CameraMode,
  CharacterLook,
  ClashHudState,
  ClashRoundPhase,
  CustomRoomRules,
  DamageNumberItem,
  DownedHudState,
  DropInspectorHud,
  DropLootItemHud,
  EmoteId,
  FriendItem,
  GameFormat,
  GameNotificationItem,
  GameNotificationKind,
  HoloScopeType,
  HudSnapshot,
  KillFeedItem,
  KillcamRecap,
  LoadoutConfig,
  LobbyCameraMode,
  MapId,
  MatchSummary,
  NearbyGroundLootHud,
  NearbyThreatCue,
  OnlineMatchRoomInfo,
  RemotePlayerState,
  VoiceChannelMode,
  VoiceStateHud,
  SpectatorHudState,
  SquadTeammateHud,
  ThermalTargetHud,
  VendingShopItemHud,
} from './types';
import { ColliderBox, DoorObj, VendingMachineDef, WorldData, buildWorld, disposeWorld } from './world';

// Shared zero-allocation tactical ping assets (eliminates GPU geometry/material leak on ping expiry)
const _sharedPingDiamondGeo = new THREE.OctahedronGeometry(0.42, 0);
const _sharedPingRingGeo = new THREE.RingGeometry(0.9, 1.35, 24);
const _sharedPingEnemyMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
const _sharedPingWarnMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
const _sharedPingEnemyRingMat = new THREE.MeshBasicMaterial({
  color: 0xef4444,
  transparent: true,
  opacity: 0.85,
  side: THREE.DoubleSide,
});
const _sharedPingWarnRingMat = new THREE.MeshBasicMaterial({
  color: 0xf59e0b,
  transparent: true,
  opacity: 0.85,
  side: THREE.DoubleSide,
});

interface Actor {
  g: CharacterGroup;
  bot: boolean;
  team: number;
  friendId?: string;
  botKills: number;
  marker?: THREE.Mesh;
  n: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  cd: number;
  dt: number;
  vy: number;
  veh: VehicleObject | null;
  zip: { a: [number, number, number]; b: [number, number, number]; t: number; len: number } | null;
  hid: boolean;
  hh: number;
  hit: number;
  w: number;
  am: number | number[];
  rs: number[];
  lo: [number, number, number];
  gr: number;
  smokeGr: number;
  flashGr?: number;
  molotovGr?: number;
  downed?: boolean;
  bleedHp?: number;
  flinchTimer?: number;
  flinchDirX?: number;
  flinchDirZ?: number;
  maxHp?: number;
  med: number;
  ar: number;
  ads: number;
  cr: number;
  rl: number;
  hl: number;
  fh: number;
  L: boolean;
  air: 0 | 1 | 2 | 3;
  ic: number;
  icd: number;
  spd: number;
  regen: number;
  ux: number;
  uz: number;
  apt: number;
  fgo: number;
  ls: number;
  zb: number;
  hb: number;
  pe: number;
  fs: number;
  kt: number;
  ks: number;
  kt2: number;
  kick: number;
  nw: GroundWeapon | null;
  nd: SupplyDrop | null;
  nDeathLoot?: DeathLootBox | null;
  nDoor?: DoorObj | null;
  backpackLevel: BackpackLevel;
  dir: number;
  strafeSign: number;
  strafeTimer: number;
  jumpTime: number;
  landTargetX: number;
  landTargetZ: number;
  cachedGroundY?: number;
  groundCacheTick?: number;
  ammoReserve: Record<AmmoCaliber, number>;
  canopy?: THREE.Object3D;
  parachuteOpenT?: number;
  landingRoll?: number;
  remoteId?: string;
  remoteTeamId?: string;
  targetX?: number;
  targetY?: number;
  targetZ?: number;
  targetYaw?: number;
  netVx?: number;
  netVy?: number;
  netVz?: number;
  netLastAt?: number;
  netInterval?: number;
  remoteAir?: 0 | 1 | 2 | 3;
  remoteCr?: number;
  remoteLookKey?: string;
  remoteHasElitePass?: boolean;
  remoteVerified?: boolean;
  remoteEmote?: EmoteId | null;
  remoteEmoteTime?: number;
  heroLabel?: string;
  lastAttacker?: Actor | null;
  nameSprite?: THREE.Sprite;
  cachedTarget?: Actor | null;
  cachedTargetDist?: number;
  wasAir?: boolean;
  landSquash?: number;
  lootAnim?: number;
  equipAnim?: number;
  avoidYaw?: number;
  avoidTimer?: number;
  botLootX?: number;
  botLootY?: number;
  botLootZ?: number;
  botLootKind?: 'weapon' | 'crate' | 'drop' | 'box' | null;
  unarmedTime?: number;
  cachedLos?: boolean;
  losTimer?: number;
  farStepAccum?: number;
  inFrustum?: boolean;
  walkPhase?: number;
  stuckTime?: number;
  doorEscapeX?: number;
  doorEscapeZ?: number;
  doorEscapeTimer?: number;
  lootIgnoreTimer?: number;
}

interface SupplyCrate {
  m: THREE.Mesh;
  x: number;
  z: number;
  t: number; // 0 med, 1 ammo+ice, 2 armor, 3 nade
}

interface GroundWeapon {
  g: THREE.Group;
  gun: GunGroup;
  x: number;
  z: number;
  y: number;
  w: number;
  skinIndex: number;
}

interface AmmoPickup {
  g: THREE.Group;
  x: number;
  z: number;
  y: number;
  caliber: AmmoCaliber;
  amount: number;
  pickupLockUntil?: number;
}

interface BackpackPickup {
  g: THREE.Group;
  x: number;
  z: number;
  y: number;
  level: 1 | 2 | 3 | 4 | 5;
}

interface DronePickup {
  g: THREE.Group;
  x: number;
  z: number;
  y: number;
  pickupLockUntil?: number;
}

type ConsumableKind = 'silencer' | 'medkit' | 'frag' | 'smoke' | 'ice_wall';

interface ConsumablePickup {
  g: THREE.Group;
  x: number;
  z: number;
  y: number;
  kind: ConsumableKind;
  pickupLockUntil?: number;
}

interface AttachmentPickup {
  g: THREE.Group;
  x: number;
  z: number;
  y: number;
  category: 'scope' | 'stock' | 'mag';
  value: 1 | 2 | 3 | 4 | 5;
  pickupLockUntil?: number;
}

interface ZombieEntity {
  id: string;
  g: ZombieGroup;
  variant: 0 | 1 | 2 | 3;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: number;
  attackCd: number;
  swipeAnim: number;
  roamDir: number;
  roamTimer: number;
  phase: number;
  hitFlash: number;
  hit: number;
}

interface FuelPickup {
  g: THREE.Group;
  x: number;
  z: number;
  y: number;
}

interface SmokeCloud {
  g: SmokeCloudGroup;
  x: number;
  y: number;
  z: number;
  ttl: number;
  maxTtl: number;
  radius: number;
}

interface ReconDroneState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  timeLeft: number;
  mesh: ReconDroneGroup;
  verticalDir: -1 | 0 | 1;
}

interface DroneMarkedEnemy {
  actor: Actor;
  mesh: THREE.Group;
  ttl: number;
}

interface SupplyDrop {
  id: number;
  g: DropMeshGroup;
  sm: THREE.Mesh;
  x: number;
  z: number;
  y: number;
  land: boolean;
  smokeActive: boolean;
  themeIdx: number;
  items: DropLootItemHud[];
}

interface DeathLootBox {
  id: number;
  g: TacticalLootBoxGroup;
  x: number;
  y: number;
  z: number;
  ownerNick: string;
  themeIdx: number;
  items: DropLootItemHud[];
}

interface DangerShell {
  g: THREE.Group;
  ring: THREE.Mesh;
  tx: number;
  ty: number;
  tz: number;
  y: number;
  ttl: number;
}

interface GrenadeObj {
  m: THREE.Mesh;
  v: THREE.Vector3;
  t: number;
  kind: 'frag' | 'smoke' | 'flash' | 'molotov';
}

interface TracerObj {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface GunfirePing {
  x: number;
  z: number;
  t: number;
}

interface EnemyPing {
  x: number;
  y: number;
  z: number;
  t: number;
  maxT: number;
  isEnemy: boolean;
  byAlly: boolean;
  mesh: THREE.Group;
}

export interface IntroDropHudState {
  progress: number;
  altitudeM: number;
  speedKmh: number;
  stageLabel: string;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onKillFeed: (item: KillFeedItem) => void;
  onDamageNumber: (dmg: DamageNumberItem) => void;
  onNotification?: (item: GameNotificationItem) => void;
  onMatchEnd: (summary: MatchSummary) => void;
  onContextLost: (lost: boolean) => void;
  onIntroDropProgress?: (state: IntroDropHudState) => void;
  onIntroDropComplete?: () => void;
}

const SKY_STOPS: [number, number, number, number, number, number, number][] = [
  [0, 0x060f1f, 0x0f213d, 0x1e385c, 0.16, 0.28, 0x10223e],
  [6, 0x3b588c, 0xe89b6a, 0xf8d9ad, 0.64, 0.60, 0xe2bc92],
  [12, 0x2d66b0, 0x7ab4e6, 0xd8ecfa, 1.0, 0.96, 0xc6dff2],
  [17, 0x355f99, 0xa2bed8, 0xf2dec0, 0.90, 0.86, 0xd9d2c4],
  [19, 0x23386b, 0xe07140, 0xf7b97c, 0.50, 0.54, 0xd99662],
  [21, 0x0a1632, 0x16294b, 0x263f68, 0.24, 0.34, 0x142645],
  [24, 0x060f1f, 0x0f213d, 0x1e385c, 0.16, 0.28, 0x10223e],
];

interface WeatherProfile {
  fogNear: number;
  fogFar: number;
  camFarScale: number;
  grayMix: number;
  tintHex: number;
  cloudCover: number;
  sunMult: number;
  hemiMult: number;
  rainAlpha: number;
  snowAlpha: number;
  snowCover: number;
  sunsetWarmth: number;
  aiSightScale: number;
}

const WEATHER_PROFILES: WeatherProfile[] = [
  // 0: Dia Tropical MAX (Vibrant crisp daylight)
  { fogNear: 78, fogFar: 320, camFarScale: 1.06, grayMix: 0, tintHex: 0x94a3b8, cloudCover: 0.34, sunMult: 1.08, hemiMult: 1.04, rainAlpha: 0, snowAlpha: 0, snowCover: 0, sunsetWarmth: 0, aiSightScale: 1.0 },
  // 1: Pôr do Sol MAX (Golden-coral cinematic sunset)
  { fogNear: 58, fogFar: 260, camFarScale: 1.0, grayMix: 0.34, tintHex: 0xf59e6c, cloudCover: 0.56, sunMult: 0.94, hemiMult: 0.92, rainAlpha: 0, snowAlpha: 0, snowCover: 0, sunsetWarmth: 1.0, aiSightScale: 0.94 },
  // 2: Tempestade (Heavy rain, lightning, glistening wet ground)
  { fogNear: 24, fogFar: 158, camFarScale: 0.78, grayMix: 0.76, tintHex: 0x6c7c8e, cloudCover: 0.94, sunMult: 0.34, hemiMult: 0.80, rainAlpha: 0.64, snowAlpha: 0, snowCover: 0, sunsetWarmth: 0, aiSightScale: 0.76 },
  // 3: Neblina Tática (Dense atmospheric mist & tension)
  { fogNear: 16, fogFar: 118, camFarScale: 0.72, grayMix: 0.64, tintHex: 0x9fb0c2, cloudCover: 0.82, sunMult: 0.52, hemiMult: 0.88, rainAlpha: 0, snowAlpha: 0, snowCover: 0, sunsetWarmth: 0, aiSightScale: 0.72 },
  // 4: Neve & Geada (GPU drifting snowflakes + frosted ground & hills)
  { fogNear: 32, fogFar: 190, camFarScale: 0.86, grayMix: 0.44, tintHex: 0xcbe0f5, cloudCover: 0.72, sunMult: 0.72, hemiMult: 0.98, rainAlpha: 0, snowAlpha: 0.78, snowCover: 0.74, sunsetWarmth: 0, aiSightScale: 0.85 },
];

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clampPitch = (v: number) => Math.max(-1.25, Math.min(1.25, v));

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _v6 = new THREE.Vector3();
const _vCamDir = new THREE.Vector3();
const _vCamRight = new THREE.Vector3();
const _vCamHead = new THREE.Vector3();
const _vCamDv = new THREE.Vector3();
const _fxPos = new THREE.Vector3();
const _c1 = new THREE.Color();
const _c2 = new THREE.Color();
const _c3 = new THREE.Color();
const _wxTint = new THREE.Color();
const _wxFog = new THREE.Color();
const _skyK1 = new THREE.Color();
const _skyK2 = new THREE.Color();
const _skyK3 = new THREE.Color();
const _vIntroCamPos = new THREE.Vector3();
const _vIntroLook = new THREE.Vector3();
const _vIntroUp = new THREE.Vector3(0, 1, 0);
const _vIntroDampPos = new THREE.Vector3();
const _vIntroDampLook = new THREE.Vector3();

const _vAirFx = new THREE.Vector3();
const _vAudioFwd = new THREE.Vector3();
const _vAudioUp = new THREE.Vector3(0, 1, 0);

interface WalkAnimCtx {
  dt?: number;
  air?: boolean;
  freefall?: boolean;
  parachuting?: boolean;
  divingFast?: boolean;
  parachuteSteerX?: number;
  parachuteSteerZ?: number;
  parachuteOpenT?: number;
  landingRoll?: number;
  vy?: number;
  crouching?: boolean;
  ads?: boolean;
  firing?: boolean;
  reloading?: boolean;
  reloadProgress?: number;
  healing?: boolean;
  looting?: number;
  equip?: number;
  landSquash?: number;
  sprint?: boolean;
  speedRatio?: number;
  moveForward?: number;
  moveStrafe?: number;
  turnRate?: number;
  pivoting?: number;
  pivotDir?: number;
  lobbyTime?: number;
  lobbyState?: 'entering' | 'idle' | 'hero_pose' | 'inspect' | 'squad_ready';
  lobbyStateTime?: number;
  lobbyPoseStyle?: 'vanguard' | 'heavy' | 'stealth' | 'predator' | 'cyber' | 'bio' | 'commander' | 'star' | 'corsair' | 'exec' | 'tactical';
  emoteId?: EmoteId | null;
  emoteTime?: number;
}

const _walkCtxPlayer: WalkAnimCtx = {};
const _walkCtxBot: WalkAnimCtx = {};
const _walkCtxRemote: WalkAnimCtx = {};
const _walkCtxIdle: WalkAnimCtx = {};
const _walkCtxLobbyHero: WalkAnimCtx = {};
const _walkCtxLobbySquad: WalkAnimCtx = {};
const MINIMAP_GRID_COLS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
const _glbAnimStateScratch: Parameters<NonNullable<CharacterGroup['glbController']>['update']>[0] = {
  dt: 0.016,
  moving: false,
  phase: 0,
  speedRatio: 0,
  moveForward: 0,
  moveStrafe: 0,
  turnRate: 0,
  pivoting: 0,
  pivotDir: 0,
  landSquash: 0,
  air: false,
  freefall: false,
  parachuting: false,
  divingFast: false,
  parachuteSteerX: 0,
  parachuteSteerZ: 0,
  parachuteOpenT: 1,
  landingRoll: 0,
  vy: 0,
  firing: false,
  reloading: false,
  reloadProgress: 0,
  ads: false,
  sprint: false,
  healing: false,
  looting: false,
  hasWeapon: false,
  inVehicle: false,
  crouched: false,
  inLobby: false,
  lobbyTime: undefined,
  lobbyState: undefined,
  lobbyStateTime: undefined,
  emoteId: null,
  emoteTime: 0,
};

const emptyAmmoReserve = (): Record<AmmoCaliber, number> => ({
  '5.56mm': 0,
  '7.62mm': 0,
  '9mm': 0,
  '.50 AE': 0,
  '12 ga': 0,
  '.338': 0,
});

const _vRay = new THREE.Vector3();
const _vPingOrig = new THREE.Vector3();
const _vPingDir = new THREE.Vector3();
const _vGlooDir = new THREE.Vector3();
const _vPingActor = new THREE.Vector3();
const _vGrenadeDir = new THREE.Vector3();
const _vGrenadeBoost = new THREE.Vector3(0, 4.5, 0);
const _vfxGunWorld = new THREE.Vector3();

// Shared lightweight GPU assets for pooled crates, realistic 7-cell ram-air canopies, ground rings, grenades, and tracers
const _sharedCanopyGeo = buildRealisticCanopyGeometry();
const _sharedAllyCanopyMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.56, side: THREE.DoubleSide });
const _sharedCrateGeo = new THREE.BoxGeometry(0.75, 0.75, 0.75);
const _sharedGwRingGeo = new THREE.RingGeometry(0.85, 1.05, 16);
const _sharedGwBeamGeo = new THREE.CylinderGeometry(0.45, 0.45, 2.8, 8, 1, true);
const _sharedTracerGeo = new THREE.CylinderGeometry(0.022, 0.008, 1, 6);
_sharedTracerGeo.rotateX(Math.PI / 2);
const _tracerUp = new THREE.Vector3(0, 1, 0);
const _tracerDir = new THREE.Vector3();
const _vMuzzleRight = new THREE.Vector3();
const _vEjectPos = new THREE.Vector3();
const _sharedTracerMat = new THREE.MeshBasicMaterial({
  color: 0xffee58,
  transparent: true,
  opacity: 0.92,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const _tracerMatMap = new Map<number, THREE.MeshBasicMaterial>([[0xffee58, _sharedTracerMat]]);
function getTracerMat(colorHex = 0xffee58): THREE.MeshBasicMaterial {
  let mat = _tracerMatMap.get(colorHex);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    _tracerMatMap.set(colorHex, mat);
  }
  return mat;
}
const _sharedGrenadeGeo = new THREE.SphereGeometry(0.18, 10, 8);
const _sharedGrenadeMat = new THREE.MeshStandardMaterial({ color: 0x2e3b2e, roughness: 0.5, metalness: 0.3 });
const _sharedSmokeGrenadeMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.5 });
const _sharedFlashGrenadeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x38bdf8, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.65 });
const _sharedMolotovMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xf97316, emissiveIntensity: 0.65, roughness: 0.25, metalness: 0.2 });
const _sharedExplodeGeo = new THREE.SphereGeometry(7, 10, 8);
const _sharedExplodeMat = new THREE.MeshBasicMaterial({ color: 0xff9800, transparent: true, opacity: 0.55 });

const SQUAD_SLOT_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#c084fc'] as const;
const SQUAD_SLOT_COLORS_HEX = [0x38bdf8, 0x34d399, 0xfbbf24, 0xc084fc] as const;

export class GameEngine {
  public sound = new SoundEngine();
  public voice = new ProximityVoiceManager();
  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private teammateOverlayEl: HTMLDivElement | null = null;
  private lobbyNameplateOverlayEl: HTMLDivElement | null = null;
  private readonly _lobbyProj = new THREE.Vector3();
  private readonly _lobbyCamSpace = new THREE.Vector3();
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private floatCaps: WebGLFloatTextureSupport;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private baseEnvIntensity = 0.62;
  private baseRimIntensity = 0.22;
  private composer: EffectComposer | null = null;
  private ssaoPass: DepthSSAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private tacticalPostPass: ShaderPass | null = null;
  private unityPbrEnv: THREE.Texture | null = null;
  private atmosphericParticles: Ue5AtmosphericParticles | null = null;
  private coastalWildlife: Ue5CoastalWildlife | null = null;
  private matchShadersPrewarmed = false;
  private lodUpdateAccum = 0;
  private decorUpdateAccum = 0;
  private lastLodCamX = 1e9;
  private lastLodCamZ = 1e9;
  private lastLodCamYaw = 1e9;
  private lastRoadWetness = -1;
  private sunDir = new THREE.Vector3(50, 90, 30);
  private camShake = 0;
  private chromaImpulse = 0;
  private impactPulse = 0;
  private shockwavePulse = 0;
  private adsDofBlend = 0;
  private readonly _shockScreen = new THREE.Vector2(0.5, 0.5);
  private readonly _shockProj = new THREE.Vector3();
  private readonly haptics = new TacticalHaptics();
  private readonly framePacing = new FramePacingGovernor();
  private currentRainAlpha = 0;
  private speedFocusBlend = 0;
  private lowHpBlend = 0;
  private thermalBlend = 0;
  private lowHpHeartTimer = 0;
  private lastWhizAt = 0;
  private spatialScratch = { pan: 0, dist: 0 };
  private zombies: ZombieEntity[] = [];
  private zombieIdCounter = 1;
  private zombieRespawnTimers: number[] = [];
  private thermalTargetsScratch: ThermalTargetHud[] = [];
  private readonly _thermalProj = new THREE.Vector3();
  private readonly _allyProj = new THREE.Vector3();
  private readonly _allyCamSpace = new THREE.Vector3();
  private readonly _allyScreenScratch = {
    screenX: 0.5,
    screenY: 0.5,
    onScreen: false,
    edgeAngleDeg: 0,
    nearCrosshair: false,
    scale: 1,
  };
  public readonly assetManager = new AssetManager();
  private assetActiveGlbScratch: string[] = [];
  private assetActiveSkinScratch: number[] = [];
  private cullListsScratch: MatchCullLists | null = null;
  private spawnIsland: SpawnIslandHandle | null = null;
  private renderPaused = false;
  private prematchActive = false;
  private prematchBoarding = false;
  private prematchTimer = 0;
  private prematchTotalSeconds = 60;
  private prematchLastBeepSec = -1;
  private prematchElapsed = 0;
  private prematchHiddenWorldObjs: THREE.Object3D[] = [];
  private world: WorldData;
  private vmPrevYaw = 0;
  private vmPrevPitch = 0;
  private weaponController!: RealisticWeaponController;
  private lobbyPreview: CharacterGroup | null = null;
  private lobbyHangar!: LobbyHangarStage;
  private savedMatchFog: THREE.FogExp2 | null = null;
  private lobbySquadGroup = new THREE.Group();
  private lobbySquad: FriendItem[] = [];
  private lobbySquadActors: CharacterGroup[] = [];
  private lobbySquadHasWeapons: boolean[] = [];
  private lobbyYaw = Math.PI - 0.24;
  private lobbyPrevYaw = Math.PI - 0.24;
  private lobbyYawVelocity = 0;
  private lobbyTurnRate = 0;
  private playerPrevYaw = 0;
  private playerBodyYaw = 0;
  private readonly playerBodyQuat = new THREE.Quaternion();
  private readonly _heroTargetQuat = new THREE.Quaternion();
  private readonly _heroFwdScratch = new THREE.Vector3();
  private readonly _heroRightScratch = new THREE.Vector3();
  private readonly _heroAxisY = new THREE.Vector3(0, 1, 0);
  private playerTurnRate = 0;
  private playerVelX = 0;
  private playerVelZ = 0;
  private playerPivotBlend = 0;
  private playerPivotDir = 0;
  private playerAnimFwd = 0;
  private playerAnimStrafe = 0;
  private playerAnimSpeed = 0;
  private playerAirSteerX = 0;
  private playerAirSteerZ = 0;
  private playerWindTrailTimer = 0;
  private indoorAcousticsTimer = 0;
  private playerPeakFallVy = 0;
  private playerSprintLean = 0;
  private burstShotCount = 0;
  private lastShotBurstAt = 0;
  private lateZoneTension = 0;

  private setHeroBodyYawImmediate(yaw: number): void {
    this.playerBodyYaw = yaw;
    this.playerBodyQuat.setFromAxisAngle(this._heroAxisY, yaw);
  }
  private lobbyDragging = false;
  private pointerLockUnsupported = false;
  private nearbyThreatsScratch: NearbyThreatCue[] = [];
  private lobbyDragX = 0;
  private lobbyState: 'entering' | 'idle' | 'hero_pose' | 'inspect' | 'squad_ready' = 'entering';
  private lobbyStateTime = 0;
  private lobbyEnterDuration = 1.55;
  private lobbyPoseDuration = 2.25;
  private lobbyTouchdownBurstDone = false;
  private lobbyEvoPreviewLevel = 7;
  private lobbyPreviewSkinOverride: number | null = null;
  private lobbyPreviewHeroOverride: number | null = null;
  private lobbyEmoteId: EmoteId | null = null;
  private lobbyEmoteTime = 0;
  private lobbyEmoteVfxTimer = 0;
  private matchEmoteId: EmoteId | null = null;
  private matchEmoteTime = 0;
  private matchEmotePrevCamMode: CameraMode | null = null;
  private readonly _sunProjWorld = new THREE.Vector3();
  private readonly _camFwdScratch = new THREE.Vector3();
  private viewModel: ViewModelGroup;
  private muzzleLight: THREE.PointLight;
  private vehicleSpotLight!: THREE.SpotLight;
  private vehicleSpotTarget!: THREE.Object3D;

  private loadout: LoadoutConfig;
  private inMatch = false;
  private introDropActive = false;
  private introDropTime = 0;
  private introDropDuration = 3.75;
  private introDropGroup: THREE.Group | null = null;
  private introDropPlane: PlaneMeshGroup | null = null;
  private introDropHero: CharacterGroup | null = null;
  private introDropCanopy: THREE.Mesh | null = null;
  private introDropWind: THREE.LineSegments | null = null;
  private introDropWindMat: THREE.LineBasicMaterial | null = null;
  private introDropUiTimer = 0;
  private paused = false;
  private expandedMap = false;

  // Match entities
  private dynamicObjs: THREE.Object3D[] = [];
  private actors: Actor[] = [];
  private player!: Actor;
  private crates: SupplyCrate[] = [];
  private groundWeapons: GroundWeapon[] = [];
  private ammoPickups: AmmoPickup[] = [];
  private backpackPickups: BackpackPickup[] = [];
  private dronePickups: DronePickup[] = [];
  private consumablePickups: ConsumablePickup[] = [];
  private attachmentPickups: AttachmentPickup[] = [];
  private fuelCanPickups: FuelPickup[] = [];
  private lowFuelBeeped = false;
  private autoSprint = false;
  private sprintingNow = false;
  private vehicleNitro = 100;
  private vehicleBoostHeld = false;
  private vehicleBoostingNow = false;
  private vehicleGearNum = 1;
  private vehicleGearLabel = 'N';
  private vehicleRpmPct = 15;
  private vehicleBoostSfxCd = 0;
  private smokeClouds: SmokeCloud[] = [];
  private playerHasSilencer = false;
  private playerSilencerActive = false;
  private playerScopeVariant: HoloScopeType = 0;
  private unlockedScopes: HoloScopeType[] = [0];
  private playerStockLevel: AttachmentTier = 0;
  private playerMagLevel: AttachmentTier = 0;
  private playerVestMax = 0;
  private drops: SupplyDrop[] = [];
  private deathLootBoxes: DeathLootBox[] = [];
  private dropIdCounter = 1;
  private deathLootIdCounter = 10000;
  private inspectingDrop: SupplyDrop | null = null;
  private inspectingDeathBox: DeathLootBox | null = null;
  private vehicles: VehicleObject[] = [];
  private vehicleIdleTimers = new Map<VehicleObject, number>();
  private readonly nearbyVehicleAudioPool: NearbyVehicleAudioSnapshot[] = [];
  private readonly nearbyVehicleAudioFrame: NearbyVehicleAudioSnapshot[] = [];
  private grenades: GrenadeObj[] = [];
  private particleSystem!: ParticleSystem;
  private realismFx!: RealismEffectsSystem;
  private combatUpgrades!: CombatUpgradesManager;
  private worldEvents2027!: WorldEvent2027Manager;
  private gyro = new GyroController();
  private activeCustomRules: CustomRoomRules | null = null;
  private trainingMode = false;
  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDirX = 0;
  private slideDirZ = 0;
  private vaultTimer = 0;
  private vaultStartY = 0;
  private vaultTargetY = 0;
  private vaultDirX = 0;
  private vaultDirZ = 0;
  private flashBlindAlpha = 0;
  private lastKillcamRecap: KillcamRecap | null = null;
  private killcamReplayTimer = 0;
  private killcamOrbitYaw = 0;
  private tacticalReloadActive = false;
  private vehicleLeanOut = false;
  private vehicleLeanBlend = 0;
  private bountyTargetActor: Actor | null = null;
  private bountyTimer = 0;
  private orbitalScanTimer = 0;
  private reviveProgress = 0;
  private reviverName: string | undefined = undefined;
  private dynamicDayTick = 0;
  private weaponHeat = 0;
  private barrelSmokeTimer = 0;
  private peekDir: -1 | 0 | 1 = 0;
  private peekBlend = 0;
  private breathStamina = 1.0;
  private breathHolding = false;
  private touchHoldBreath = false;
  private breathExhausted = false;
  private indoorReverbBlend = 0;
  private bodycamRoll = 0;
  private bodycamLandDip = 0;
  private fpBobPhase = 0;
  private fpSprintWeight = 0;
  private fpWalkWeight = 0;
  private fpBobOffsetX = 0;
  private fpBobOffsetY = 0;
  private tracers: TracerObj[] = [];
  private gunfirePings: GunfirePing[] = [];
  private enemyPings: EnemyPing[] = [];
  private droneMarks = new Map<Actor, DroneMarkedEnemy>();
  private droneState: ReconDroneState | null = null;
  private droneAlertCooldown = 0;
  private playerDrones = 0;
  private allyPingCooldown = 0;
  private lastAppliedGunState = '';
  private playerWeaponSkins: Record<number, number> = {};
  private dryFireCd = 0;
  private plane: { x: number; z: number; y: number; dx: number; dz: number; yaw: number; t: number } | null = null;
  private planeMesh: PlaneMeshGroup | null = null;
  private mpClient: MultiplayerClient | null = null;
  private activeRoomId: string | null = null;
  private localTeamId = 'solo';
  private lastMpStateAt = 0;

  // Match telemetry, Bermuda 5-min Danger Zone & Squad 4v4 State
  private zoneCenter = { x: 0, z: 0 };
  private zoneRadius = 980;
  private matchTime = 0;
  private dropTimer = 28;
  private nextDangerAt = 300;
  private dangerWarningLeft = 0;
  private dangerActiveLeft = 0;
  private dangerCenterX = 0;
  private dangerCenterZ = 0;
  private dangerRadius = 78;
  private dangerShellTimer = 0;
  private dangerBeacon: THREE.Mesh | null = null;
  private dangerShells: DangerShell[] = [];
  private clashActive = false;
  private clashFormat: 'clash1v1' | 'clash2v2' | 'clash4v4' = 'clash4v4';
  private clashTeamSize: 1 | 2 | 4 = 4;
  private clashArenaCenter = { x: 0, z: 0 };
  private clashArenaRadius = 88;
  private clashArenaName = 'Bermuda';
  private clashRound = 1;
  private clashMaxRounds = 7;
  private clashWinsA = 0;
  private clashWinsB = 0;
  private clashPhase: ClashRoundPhase = 'buy';
  private clashPhaseTimer = 0;
  private clashCash = 800;
  private clashShopOpen = false;
  private glooPreviewGroup: THREE.Group | null = null;
  private glooPreviewActive = false;
  private killBannerTimer = 0;
  private killBannerGoldenSkull = false;
  private killBannerSkinName = '';
  private kills = 0;
  private headshots = 0;
  private damageDealt = 0;
  private cameraMode: CameraMode = 1;
  private currentHour = 12;
  private currentNight = 0;
  private skyTick = 0;
  private skyCanvasTimer = 0;
  private weatherFrom = 0;
  private weatherTo = 0;
  private weatherBlend = 1;
  private weatherHoldTimer = 26;
  private weatherTransitioning = false;
  private weatherSyncTimer = 0;
  private weatherGustTimer = 0;
  private transientFlashes: { mesh: THREE.Mesh; ttl: number }[] = [];
  private currentAiSightScale = 1;
  private currentVisibilityPct = 100;
  private currentRenderDistMeters = 260;
  private currentWeatherLabel = 'Dia Tropical MAX';
  private matchTokens = 250;
  private vendingOpen = false;
  private activeVendingMachine: VendingMachineDef | null = null;
  private nearbyVendingMachine: VendingMachineDef | null = null;
  private jumpPadAirTimer = 0;
  private jumpPadCooldown = 0;
  private jumpPadVx = 0;
  private jumpPadVz = 0;
  private tokenSurvivalTick = 0;
  private muzzleFlashTimer = 0;
  private weaponVfxTimer = 0;
  private lobbyVfxTimer = 0;
  private hitMarker: 'none' | 'body' | 'armor' | 'head' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private codmMedal: { title: string; sub: string; accent: 'gold' | 'crimson' | 'cyan'; id: number } | null = null;
  private codmMedalTimer = 0;
  private codmMedalSeq = 1;
  private codmMultiKillCount = 0;
  private codmMultiKillWindow = 0;
  private damageFlash = 0;
  private damageDirRad: number | null = null;
  private damageDirTimer = 0;
  private bannerMessage = '';
  private bannerTimer = 0;
  private streakMessage = '';
  private streakTimer = 0;
  private feedCounter = 1;
  private dmgCounter = 1;
  private dmgBurstIndex = 0;
  private lastDmgSpawnAt = 0;
  private readonly _dmgProj = new THREE.Vector3();
  private notifCounter = 1;
  private lastHeadshotFlag = false;
  private hasElitePass = false;
  private spectating = false;
  private spectateTargetIdx = 0;
  private spectateYaw = 0.35;
  private spectatePitch = -0.22;
  private spectateLikedIds = new Set<string>();
  private pendingMatchSummary: MatchSummary | null = null;
  private spectateAutoFinishTimer = 0;
  private spectatorsCount = 0;
  private matchLikes = 0;
  private botLikeTimer = 14;

  // Input state
  private keys: Record<string, boolean> = {};
  private fireHeld = false;
  private joyX = 0;
  private joyZ = 0;
  private joyRun = false;

  // Frame loop & resolution scaling
  private rafId = 0;
  private timeoutId = 0;
  private glbPreloadTimer: number | null = null;
  private stormLightning: StormLightningState = { cooldown: 6.5, flash: 0, secondaryPending: false };
  private disposed = false;
  private lastTime = performance.now();
  private fpsCount = 0;
  private fpsAccum = 0;
  private currentFps = 120;
  private drs = 1;
  private drsLowCount = 0;
  private drsHighCount = 0;
  private drsCooldown = 0;
  private hudEmitTimer = 0;
  private hudDirty = false;
  private lastHudEmitAtMs = 0;
  private minimapTimer = 0;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private minimapCtxCanvas: HTMLCanvasElement | null = null;
  private shadowTick = 0;
  private workMsAccum = 0;
  private lastNightEmissive = -1;
  private lastHeadlightsOn: boolean | null = null;
  private originalBg: THREE.Texture | null = null;
  private rankedPoints = 300;
  private staticMapCanvas: HTMLCanvasElement | null = null;
  private lastShadowX = 1e9;
  private lastShadowZ = 1e9;
  private aiTick = 0;
  private isCoarse = false;
  private isEntryMobile = false;
  private isIos = false;
  private isAndroid = false;
  private hwProfile: DeviceHardwareProfile | null = null;
  private lodScale = 1;
  private lodLowCount = 0;
  private forceWorldLod = true;
  private perfAutoTier: 0 | 1 | 2 = 0;
  private landingGraceTimer = 0;
  private airVisMult = 1.0;
  private perfDropCount = 0;
  private perfRecoverCount = 0;
  private minimapVignetteGrad: CanvasGradient | null = null;
  private minimapVignetteSize = 0;
  private lastMpLookKey = '';
  private lastMpStateHash = '';
  private lastMpStateForceAt = 0;
  private resizeObserver: ResizeObserver | null = null;
  private cullParity = 0;
  private lastCullCamX = 1e9;
  private lastCullCamZ = 1e9;
  private lastCullCamYaw = 1e9;
  private lastComposerW = 0;
  private lastComposerH = 0;
  private lastComposerPr = 0;
  private viewportW = 1280;
  private viewportH = 720;

  constructor(container: HTMLElement, initialLoadout: LoadoutConfig, callbacks: EngineCallbacks) {
    this.container = container;
    this.loadout = { ...initialLoadout };
    this.currentFps = initialLoadout.targetFps || 120;
    this.callbacks = callbacks;
    this.sound.enabled = initialLoadout.sd;
    this.sound.musicEnabled = initialLoadout.mu;

    let probedGpuName = '';
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        probedGpuName = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(probedGpuName);
      } catch {
        return true;
      }
    })();

    const isCoarseInit = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer:coarse)').matches);
    this.hwProfile = detectDeviceHardwareProfile(probedGpuName);
    this.isCoarse = isCoarseInit;
    this.isIos = isIosDevice() || this.hwProfile.platform === 'ios';
    this.isAndroid = this.hwProfile.platform === 'android';
    this.isEntryMobile = this.hwProfile.isEntryMobile;
    this.lodScale = this.isEntryMobile ? 0.56 : this.hwProfile.tier === 'mobile_mid' ? 0.68 : this.hwProfile.isMobile ? 0.78 : 1.0;

    const isMobileInit = this.isCoarse || this.isAndroid || this.isIos;
    // Always keep highp precision on 1800m open-world maps (mediump overflows past 256m causing black blotches!)
    // and keep smooth hardware MSAA active so aircraft, roads & buildings render razor-sharp without jagged pixels.
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isEntryMobile,
      powerPreference: 'high-performance',
      precision: 'highp',
      alpha: false,
      depth: true,
      stencil: false,
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: false,
    });
    // Avoid synchronous gl.getShaderParameter stalls during gameplay shader compilation on mobile
    this.renderer.debug.checkShaderErrors = false;
    this.floatCaps = initWebGLFloatTextureSupport(this.renderer, isMobileInit);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.loadout.q >= 2 ? 1.22 : 1.16;
    const initShadows =
      !this.isSoftwareGl &&
      !this.isEntryMobile &&
      this.loadout.sh &&
      (isMobileInit ? this.loadout.q >= 2 : this.loadout.q >= 1);
    this.renderer.shadowMap.enabled = initShadows;
    // UE 5.9 Shadow Cache: disable per-frame autoUpdate so shadows only re-bake on player movement/cadence (-35% mobile GPU cost)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = initShadows;
    // Hardware bilinear PCFShadowMap on mobile (~65% faster than 9-tap PCFSoftShadowMap); soft shadows on Desktop
    this.renderer.shadowMap.type = isMobileInit ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    try {
      this.unityPbrEnv = buildUnityHdrpReflectionEnv(this.renderer, this.floatCaps);
      const useInitEnv = !this.isEntryMobile && this.loadout.q > 0 && (this.loadout.unityReflections ?? true);
      this.scene.environment = useInitEnv ? this.unityPbrEnv : null;
      this.scene.environmentIntensity = useInitEnv ? 1.32 : 0;
    } catch (envErr) {
      console.warn('[MiniHeroPro] PMREM env fallback:', envErr);
      this.unityPbrEnv = null;
    }

    this.camera = new THREE.PerspectiveCamera(70, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.36, 2400);
    this.scene.add(this.camera);

    // Unreal Engine 5.9 Lumen-Lite Photorealistic Sky + Warm Ground Bounce GI
    this.hemiLight = new THREE.HemisphereLight(0xd8eeff, 0x635b49, 0.96);
    this.scene.add(this.hemiLight);

    // UE 5.9 Golden Directional Sunlight with hardware-scaled texel-snapped shadow map
    this.sunLight = new THREE.DirectionalLight(0xfff2d8, 1.72);
    this.sunLight.castShadow = initShadows;
    const initShadowSize = isMobileInit ? (this.loadout.q >= 3 ? 768 : 512) : 2048;
    this.sunLight.shadow.mapSize.set(initShadowSize, initShadowSize);
    Object.assign(this.sunLight.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 8, far: 280 });
    this.sunLight.shadow.bias = -0.00028;
    this.sunLight.shadow.normalBias = 0.020;
    this.sunLight.shadow.radius = isMobileInit ? 1.4 : 3.0;
    this.scene.add(this.sunLight, this.sunLight.target);

    // UE 5.9 Cool Sky-Rim Backlight for crisp hero & weapon silhouette separation
    this.rimLight = new THREE.DirectionalLight(0x8fd2ff, 0.62);
    this.rimLight.position.set(-48, 28, -54);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);

    this.muzzleLight = new THREE.PointLight(0xffb74d, 0, 12);
    this.scene.add(this.muzzleLight);
    this.vehicleSpotLight = new THREE.SpotLight(0xfff4d2, 0, 62, Math.PI / 5.2, 0.48, 1.25);
    this.vehicleSpotLight.castShadow = false;
    this.vehicleSpotTarget = new THREE.Object3D();
    this.vehicleSpotLight.target = this.vehicleSpotTarget;
    this.scene.add(this.vehicleSpotLight, this.vehicleSpotTarget);
    this.particleSystem = new ParticleSystem(this.scene);
    this.atmosphericParticles = new Ue5AtmosphericParticles(this.scene, isMobileInit);
    this.coastalWildlife = new Ue5CoastalWildlife(this.scene, isMobileInit);
    this.realismFx = new RealismEffectsSystem(this.scene, this.isCoarse);
    this.combatUpgrades = new CombatUpgradesManager(this.scene);
    this.worldEvents2027 = new WorldEvent2027Manager(this.scene, {
      groundHeight: (x, z) => (this.world ? this.world.groundHeight(x, z) : 0),
      onBanner: (msg) => this.setBanner(msg),
      onSatelliteImpact: (x, y, z) => {
        this.camShake = Math.min(1, this.camShake + 0.55);
        this.sound.playThunder(120, 0);
        this.particleSystem.spawnBurst(_fxPos.set(x, y + 0.8, z), 0x38bdf8, 22, 14, this.loadout.particleDensity);
        this.particleSystem.spawnBurst(_fxPos.set(x, y + 0.8, z), 0xfacc15, 12, 10, this.loadout.particleDensity);
        this.realismFx.spawnBulletDecal(x, y + 0.05, z, 0, 1, 0, 3.6);
        this.setBanner('🛰 SATÉLITE EDON CAIU! Corra até o feixe azul para saque mítico + Scan Orbital!');
      },
      onSatelliteCollect: (x, y, z) => {
        const p = this.player;
        if (!p) return;
        const caps = this.getBackpackCaps();
        this.matchTokens += 350;
        p.ar = Math.max(p.ar, 120);
        p.ic = Math.min(caps.maxIceWalls, p.ic + 2);
        this.playerDrones = Math.min(caps.maxDrones, this.playerDrones + 1);
        this.orbitalScanTimer = 14;
        this.impactPulse = Math.max(this.impactPulse, 0.72);
        this.sound.tone(720, 0.14, 'triangle', 0.14);
        this.sound.tone(1080, 0.22, 'sine', 0.13);
        this.particleSystem.spawnBurst(_fxPos.set(x, y + 1.1, z), 0x38bdf8, 16, 7, this.loadout.particleDensity);
        this.setBanner('🛰 NÚCLEO ORBITAL COLETADO! +350🪙 · Colete 100% · +1 Drone · Scan Orbital 14s!');
        this.emitHud();
      },
      onConvoyDestroyed: (x, y, z) => {
        const p = this.player;
        this.camShake = Math.min(1, this.camShake + 0.6);
        this.sound.explosion(0.95);
        this.particleSystem.spawnBurst(_fxPos.set(x, y + 1.4, z), 0xff6b1a, 24, 15, this.loadout.particleDensity);
        this.particleSystem.spawnBurst(_fxPos.set(x, y + 1.4, z), 0xfacc15, 14, 11, this.loadout.particleDensity);
        if (p && p.hp > 0) {
          const caps = this.getBackpackCaps();
          this.matchTokens += 400;
          p.ar = Math.max(p.ar, 120);
          p.med = Math.min(caps.maxMedkits, p.med + 2);
          p.ic = Math.min(caps.maxIceWalls, p.ic + 2);
          this.spawnDropAt(x, z, 'COFRE DO COMBOIO');
          this.setBanner('💥 COMBOIO BLINDADO DESTRUÍDO! +400🪙 · Colete MAX · Cofre Lendário liberado!');
          this.emitHud();
        }
      },
      onStormSurgeToggle: (active) => {
        if (active) {
          this.weatherFrom = this.weatherBlend >= 0.5 ? this.weatherTo : this.weatherFrom;
          this.weatherTo = 2;
          this.weatherBlend = 0;
        } else if (this.inMatch && this.player && this.player.hp > 0) {
          this.matchTokens += 200;
          this.weatherFrom = 2;
          this.weatherTo = 0;
          this.weatherBlend = 0;
          this.setBanner('☀️ Tempestade Tática encerrada · +200🪙 Bônus de Sobrevivência!');
        }
      },
      onEmitSmoke: (x, y, z, hpRatio) => {
        this.realismFx.spawnVehicleDamageSmoke(x, y, z, hpRatio);
      },
    });
    if (this.loadout.gyroMode && this.loadout.gyroMode !== 'off') {
      this.gyro.start();
    }

    this.world = buildWorld(
      this.scene,
      this.floatCaps.maxAnisotropy,
      this.loadout.mapId || 'a_ilha',
      this.floatCaps.isWebGL2,
    );
    this.buildStaticMinimapCanvas();
    this.scene.background = this.world.skyTexture;
    // Volumetric exponential atmospheric haze (UE5 FogExp2 depth)
    const matchFog = new THREE.FogExp2(0xcfe6f5, 0.0036);
    this.savedMatchFog = matchFog;
    this.scene.fog = matchFog;
    this.lobbyHangar = new LobbyHangarStage(this.scene, {
      backgroundImageUrl: CHRISTMAS_LOBBY_BG_URL,
    });

    this.viewModel = buildViewModel();
    this.camera.add(this.viewModel);
    this.weaponController = new RealisticWeaponController(this.camera, this.viewModel, {
      hipPosition: new THREE.Vector3(0.21, -0.215, -0.58),
      adsPosition: new THREE.Vector3(0.0, -0.148, -0.44),
      bindInputs: false,
    });

    // UE5 Cinematic Post-Processing Pipeline (EffectComposer + RenderPass + UnrealBloomPass + TacticalPostShader + OutputPass)
    // Desktop runs full multi-pass UnrealBloomPass at efficient 0.36x bloom scale; Mobile stays on zero-copy hardware ACESFilmic for locked 120 FPS!
    if (!this.isSoftwareGl && !isMobileInit) {
      try {
        const initW = Math.max(1, container.clientWidth || window.innerWidth || 1280);
        const initH = Math.max(1, container.clientHeight || window.innerHeight || 720);
        const rtType: THREE.TextureDataType =
          this.floatCaps.colorBufferHalfFloat && this.floatCaps.oesTextureHalfFloat
            ? THREE.HalfFloatType
            : THREE.UnsignedByteType;
        const canUseDepthTex =
          this.floatCaps.isWebGL2 || Boolean(this.renderer.extensions.get('WEBGL_depth_texture'));
        const depthTex = canUseDepthTex
          ? new THREE.DepthTexture(initW, initH, THREE.UnsignedIntType)
          : null;
        if (depthTex) {
          depthTex.format = THREE.DepthFormat;
          depthTex.minFilter = THREE.NearestFilter;
          depthTex.magFilter = THREE.NearestFilter;
          depthTex.generateMipmaps = false;
        }
        const rt = new THREE.WebGLRenderTarget(initW, initH, {
          type: rtType,
          depthBuffer: true,
          stencilBuffer: false,
          depthTexture: depthTex ?? undefined,
          samples: !depthTex && this.floatCaps.isWebGL2 ? 4 : 0,
        });
        this.composer = new EffectComposer(this.renderer, rt);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        if (depthTex) {
          this.ssaoPass = new DepthSSAOPass(this.camera, initW, initH);
          this.composer.addPass(this.ssaoPass);
        }
        const bloomScale = 0.36;
        this.bloomPass = new UnrealBloomPass(
          new THREE.Vector2(Math.max(1, Math.floor(initW * bloomScale)), Math.max(1, Math.floor(initH * bloomScale))),
          0.38,
          0.48,
          0.84,
        );
        this.composer.addPass(this.bloomPass);
        this.tacticalPostPass = new ShaderPass(TacticalPostShader);
        this.tacticalPostPass.uniforms.uResolution.value.set(initW, initH);
        this.composer.addPass(this.tacticalPostPass);
        this.composer.addPass(new OutputPass());
      } catch (postErr) {
        console.warn('[MiniHeroPro] Post-processing fallback to direct render:', postErr);
        this.composer = null;
        this.ssaoPass = null;
        this.bloomPass = null;
        this.tacticalPostPass = null;
      }
    }

    this.handleResize();
    this.applyQuality();
    this.applyTimeAndWeather();
    // Preload player's equipped hero GLB plus compact shared pool of 5 sculpted humanoid GLBs for bots/allies
    const coreBotGlbs = [
      '/models/heroes/lobo_alfa.glb?v=human2026',
      '/models/heroes/swat_bope.glb?v=human2026',
      '/models/heroes/jenny_comandante.glb?v=human2026',
      '/models/heroes/sombra_urbana.glb?v=human2026',
      '/models/heroes/coelha_cyber.glb?v=human2026',
    ];
    if (this.loadout.customGlbId) {
      preloadHeroGlb(`custom-glb://${this.loadout.customGlbId}`).catch(() => {});
    } else {
      const activeHeroDef = HEROES[Math.max(0, Math.min(HEROES.length - 1, (this.loadout.hr || 1) - 1))];
      if (activeHeroDef?.glbModel) {
        preloadHeroGlb(activeHeroDef.glbModel).catch(() => {});
      }
    }
    if (!this.isSoftwareGl) {
      const poolLimit = this.isEntryMobile ? 3 : coreBotGlbs.length;
      for (let i = 0; i < poolLimit; i++) {
        preloadHeroGlb(coreBotGlbs[i]).catch(() => {});
      }
    }
    this.scene.add(this.lobbySquadGroup);
    this.rebuildLobbyPreview();
    this.setLobbyVisibility(true);

    this.bindEvents();
    if (!this.isSoftwareGl && !this.isCoarse && !this.isAndroid && !this.isIos) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch (compileErr) {
        console.warn('[MiniHeroPro] Shader pre-compile skipped:', compileErr);
      }
    }
    this.startLoop();
  }

  public setRenderPaused(paused: boolean): void {
    if (this.renderPaused === paused) return;
    this.renderPaused = paused;
    if (!paused) {
      this.lastTime = performance.now();
      this.fpsCount = 0;
      this.fpsAccum = 0;
      this.workMsAccum = 0;
    }
  }

  private rebuildWorld(mapId: MapId): void {
    if (this.world && this.world.mapId === mapId) return;
    if (this.world) {
      disposeWorld(this.scene, this.world);
    }
    this.world = buildWorld(this.scene, this.floatCaps.maxAnisotropy, mapId, this.floatCaps.isWebGL2);
    this.matchShadersPrewarmed = false;
    this.lastRoadWetness = -1;
    this.originalBg = this.world.skyTexture;
    this.buildStaticMinimapCanvas();
    this.applyQuality();
    this.applyTimeAndWeather();
    if (!this.inMatch) {
      this.world.worldGroup.userData._lv = true;
      this.world.worldGroup.visible = false;
    }
  }

  /** Pre-compile active scene WebGL programs once per world before combat begins to eliminate mid-match shader stutter. */
  private prewarmMatchShaders(): void {
    if (this.isSoftwareGl || this.matchShadersPrewarmed) return;
    this.matchShadersPrewarmed = true;
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      // Non-fatal on restricted WebGL drivers
    }
  }

  public setRankedPoints(rp: number): void {
    this.rankedPoints = Math.max(0, rp);
  }

  public setHasElitePass(active: boolean): void {
    this.hasElitePass = active;
    if (this.inMatch) {
      this.emitHud();
    }
  }

  public receiveExternalLike(fromNick: string, fromElitePass = false): void {
    if (!this.inMatch) return;
    this.matchLikes++;
    this.sound.tone(920, 0.12, 'triangle', 0.14);
    this.emitNotification('like', `👍 ${fromNick} curtiu você!`, fromElitePass ? 'Passe Tático Elite' : 'Você recebeu +1 Like na partida', 'pink');
    this.emitHud();
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    if (canvas !== this.minimapCtxCanvas) {
      this.minimapCtxCanvas = canvas;
      this.minimapCtx = canvas ? canvas.getContext('2d') : null;
    }
    if (canvas) {
      if (!this.staticMapCanvas) {
        this.buildStaticMinimapCanvas();
      }
      if (this.inMatch && !this.prematchActive) {
        this.minimapTimer = 0;
        this.renderMinimap();
      }
    }
  }

  public setTeammateOverlay(el: HTMLDivElement | null): void {
    this.teammateOverlayEl = el;
    if (el) this.syncTeammateOverlayDom();
  }

  public setLobbyNameplateOverlayElement(el: HTMLDivElement | null): void {
    this.lobbyNameplateOverlayEl = el;
    if (el && !this.inMatch) this.syncLobbyNameplatesDom();
  }

  public playEmote(emoteId: EmoteId): void {
    const def = getEmoteDef(emoteId);
    if (!def) return;
    if (!this.inMatch) {
      this.lobbyEmoteId = emoteId;
      this.lobbyEmoteTime = 0;
      this.lobbyEmoteVfxTimer = 0;
      this.sound.tone(520, 0.08, 'triangle', 0.12);
      this.sound.tone(740, 0.12, 'sine', 0.10);
      if (this.lobbyPreview) {
        const sparkHex = def.accentNum || 0xfbbf24;
        _vfxGunWorld.set(this.lobbyPreview.position.x, 0.32, this.lobbyPreview.position.z);
        this.particleSystem.spawnSkinEmber(_vfxGunWorld, sparkHex, 2);
      }
      return;
    }
    const p = this.player;
    if (!p || p.hp <= 0 || this.paused || this.spectating || this.droneState) return;
    if (p.air > 0 || p.veh || p.zip) return;
    if (this.cameraMode === 0 && this.matchEmotePrevCamMode === null) {
      this.matchEmotePrevCamMode = this.cameraMode;
      this.cameraMode = 1;
      if (this.viewModel) this.viewModel.visible = false;
      p.g.visible = true;
    }
    this.matchEmoteId = emoteId;
    this.matchEmoteTime = 0;
    p.ads = 0;
    p.cr = 0;
    p.hl = 0;
    this.sound.tone(540, 0.08, 'triangle', 0.11);
    this.sound.tone(780, 0.11, 'sine', 0.09);
    const sparkHex = def.accentNum || 0xfbbf24;
    _vfxGunWorld.set(p.x, p.y + 0.35, p.z);
    this.particleSystem.spawnSkinEmber(_vfxGunWorld, sparkHex, 2);
    this.sendLocalMultiplayerState(true);
    this.emitHud();
  }

  public stopEmote(): void {
    this.lobbyEmoteId = null;
    this.lobbyEmoteTime = 0;
    if (this.matchEmoteId !== null) {
      this.matchEmoteId = null;
      this.matchEmoteTime = 0;
      if (this.matchEmotePrevCamMode !== null) {
        this.cameraMode = this.matchEmotePrevCamMode;
        this.matchEmotePrevCamMode = null;
      }
      if (this.inMatch && this.player) {
        this.sendLocalMultiplayerState(true);
        this.emitHud();
      }
    }
  }

  public setExpandedMap(expanded: boolean): void {
    this.expandedMap = expanded;
    if (this.inMatch && !this.prematchActive && this.minimapCanvas) {
      if (!this.staticMapCanvas) {
        this.buildStaticMinimapCanvas();
      }
      this.minimapTimer = 0;
      this.renderMinimap();
    }
  }

  public setMultiplayerClient(client: MultiplayerClient | null): void {
    this.mpClient = client;
  }

  public setSquad(squad: FriendItem[]): void {
    this.lobbySquad = squad.slice(0, 3);
    if (!this.inMatch) {
      this.rebuildLobbySquad();
    }
  }

  public updateLoadout(next: LoadoutConfig): void {
    const prev = this.loadout;
    this.loadout = { ...next };
    this.sound.enabled = next.sd;
    this.sound.musicEnabled = next.mu;

    if (prev.mu !== next.mu || prev.sd !== next.sd) {
      this.sound.setLobbyMusic(!this.inMatch && next.mu && next.sd);
    }
    if (prev.gyroMode !== next.gyroMode) {
      if (next.gyroMode && next.gyroMode !== 'off') {
        this.gyro.start();
      } else {
        this.gyro.stop();
      }
    }

    const targetMap = normalizeMapId(next.mapId);
    if (prev.mapId !== targetMap && !this.inMatch) {
      this.rebuildWorld(targetMap);
    }

    const lookChanged =
      prev.sel !== next.sel ||
      prev.ou !== next.ou ||
      prev.hr !== next.hr ||
      prev.an !== next.an ||
      prev.pri !== next.pri ||
      prev.ws !== next.ws ||
      prev.nick !== next.nick ||
      prev.vf !== next.vf ||
      prev.customGlbId !== next.customGlbId ||
      prev.customGlbName !== next.customGlbName ||
      JSON.stringify(prev.modularOutfit ?? null) !== JSON.stringify(next.modularOutfit ?? null);

    if (lookChanged && !this.inMatch) {
      this.rebuildLobbyPreview();
      this.setLobbyState('hero_pose');
    }
    if (
      prev.q !== next.q ||
      prev.sh !== next.sh ||
      prev.vd !== next.vd ||
      prev.targetFps !== next.targetFps ||
      prev.dynamicRes !== next.dynamicRes ||
      prev.grassDensity !== next.grassDensity ||
      prev.unityPostProcess !== next.unityPostProcess ||
      prev.unityBloom !== next.unityBloom ||
      prev.unityReflections !== next.unityReflections
    ) {
      this.applyQuality();
    }
    if (
      prev.tm !== next.tm ||
      prev.wx !== next.wx ||
      prev.vd !== next.vd ||
      prev.dynamicWeather !== next.dynamicWeather ||
      prev.maxGraphics !== next.maxGraphics
    ) {
      this.applyTimeAndWeather();
    }
    if (this.inMatch && this.player && this.player.w >= 0) {
      const silOn = this.playerHasSilencer && this.playerSilencerActive && canWeaponUseSilencer(this.player.w);
      const activeWs = this.resolvePlayerWeaponSkin(this.player.w);
      applyWeaponSkin(this.player.g.gun, this.player.w, activeWs);
      setGunAttachments(this.player.g.gun, this.player.w, {
        scopeVariant: this.playerScopeVariant,
        stockLevel: this.playerStockLevel,
        magLevel: this.playerMagLevel,
        silencer: silOn,
      });
      applyWeaponSkin(this.viewModel.gun, this.player.w, activeWs);
      setGunAttachments(this.viewModel.gun, this.player.w, {
        scopeVariant: this.playerScopeVariant,
        stockLevel: this.playerStockLevel,
        magLevel: this.playerMagLevel,
        silencer: silOn,
      });
      this.lastAppliedGunState = '';
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.fireHeld = false;
      this.keys = {};
      this.voice.setPushToTalk(false);
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    }
    this.emitHud();
  }

  public toggleMic(): void {
    this.voice.toggleMic();
    this.emitHud();
  }

  public cycleVoiceMode(): void {
    this.voice.cycleMicMode();
    this.emitHud();
  }

  public toggleVoiceChannel(): void {
    this.voice.toggleVoiceChannel();
    this.emitHud();
  }

  public toggleMuteSquadMember(id: string): void {
    const muted = this.voice.toggleMutePeer(id);
    this.sound.uiClick();
    this.setBanner(muted ? '🔇 Jogador silenciado no chat de voz' : '🔊 Áudio do jogador reativado');
    this.emitHud();
  }

  public setPushToTalk(active: boolean): void {
    this.voice.setPushToTalk(active);
    this.emitHud();
  }

  public setVoiceChannel(channel: VoiceChannelMode): void {
    this.voice.setVoiceChannel(channel);
    this.emitHud();
  }

  public joinLobbyVoice(roomId: string, nick: string, teamId: string): void {
    if (this.inMatch) return;
    this.voice.joinLobby(roomId, nick, teamId);
  }

  public leaveVoice(): void {
    this.voice.leaveMatch();
  }

  public subscribeVoice(cb: (hud: VoiceStateHud) => void): () => void {
    return this.voice.subscribe(cb);
  }

  public getVoiceHud(): VoiceStateHud {
    return this.voice.getHudSnapshot();
  }

  public getWebGLCapabilities(): WebGLFloatTextureSupport {
    return this.floatCaps;
  }

  private getPixelRatioFloor(): number {
    // UE 5.9 TSR-Lite adaptive scale floor: silky-smooth 60-120 FPS on every Android, iOS & PC GPU
    if (this.isSoftwareGl) return 1.0;
    if (this.isEntryMobile) return 0.72;
    if (this.isCoarse || this.isAndroid || this.isIos) return 0.80;
    return 0.92;
  }

  private getPixelRatioBase(): number {
    if (this.isSoftwareGl) return 1;
    const isMobileGpu = this.isCoarse || this.isAndroid || this.isIos;
    const dpr = window.devicePixelRatio || 1;
    // Crisp, sharp HD Lobby rendering across Android, iOS & PC
    if (!this.inMatch && this.lobbyHangar?.isActive) {
      return Math.min(dpr, this.isEntryMobile ? 1.05 : isMobileGpu ? 1.18 : 1.50);
    }
    const isHighHz = (this.loadout.targetFps ?? 120) >= 90;
    const caps = this.isEntryMobile
      ? [0.92, 1.0, 1.08, 1.15]
      : isMobileGpu
        ? isHighHz
          ? [0.98, 1.08, 1.18, 1.26]
          : [1.0, 1.10, 1.22, 1.30]
        : isHighHz
          ? [1.0, 1.14, 1.28, 1.44]
          : [1.05, 1.20, 1.35, 1.52];
    return Math.min(dpr, caps[this.loadout.q] ?? 1.12);
  }

  private applyDynamicScale(): void {
    const isMobileGpu = this.isCoarse || this.isAndroid || this.isIos;
    const pr = Math.max(this.getPixelRatioFloor(), this.getPixelRatioBase() * this.drs);
    this.renderer.setPixelRatio(pr);
    const w = this.viewportW || this.container.clientWidth || window.innerWidth;
    const h = this.viewportH || this.container.clientHeight || window.innerHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    // Zero-copy hardware ACESFilmic on Mobile for locked high FPS; full EffectComposer + Bloom on Desktop (q >= 1)
    const qualityAllowsPost = !isMobileGpu && this.loadout.q >= 1;
    const composerActive =
      !this.isSoftwareGl &&
      Boolean(this.composer) &&
      (this.thermalBlend > 0.01 ||
        (this.perfAutoTier === 0 &&
          qualityAllowsPost &&
          (Boolean(this.loadout.unityPostProcess ?? true) || Boolean(this.loadout.unityBloom ?? true))));
    if (composerActive && this.composer) {
      const dimsChanged = this.lastComposerW !== w || this.lastComposerH !== h;
      const prChangedEnough = Math.abs(this.lastComposerPr - pr) > 0.14;
      if (dimsChanged || (prChangedEnough && this.landingGraceTimer <= 0)) {
        this.lastComposerW = w;
        this.lastComposerH = h;
        this.lastComposerPr = pr;
        this.composer.setPixelRatio(pr);
        this.composer.setSize(w, h);
        if (this.bloomPass) {
          const bloomScale = 0.36;
          this.bloomPass.resolution.set(Math.max(1, Math.floor(w * bloomScale)), Math.max(1, Math.floor(h * bloomScale)));
        }
      }
    }
    if (this.tacticalPostPass) {
      this.tacticalPostPass.uniforms.uResolution.value.set(Math.max(1, w * pr), Math.max(1, h * pr));
    }
  }

  private applyQuality(): void {
    const q = this.loadout.q;
    const isCoarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer:coarse)').matches;
    const isHighHz = (this.loadout.targetFps ?? 120) >= 120;
    if (this.loadout.dynamicRes === false) {
      this.drs = 1;
    }
    const isMobileGpu = isCoarse || this.isAndroid || this.isIos;
    this.camera.far = this.isEntryMobile
      ? [440, 620, 820][this.loadout.vd]
      : isMobileGpu
        ? [560, 780, 1040][this.loadout.vd]
        : [980, 1420, 1980][this.loadout.vd];
    this.renderer.setPixelRatio(Math.max(this.getPixelRatioFloor(), this.getPixelRatioBase() * this.drs));
    this.handleResize();
    // Ultra-fast hardware PCF shadows on Mobile High/Ultra (skipped on Entry Mobile for locked 60-120 FPS)
    this.sunLight.castShadow =
      !this.isSoftwareGl &&
      !this.isEntryMobile &&
      this.loadout.sh &&
      this.perfAutoTier < 2 &&
      (isMobileGpu ? q >= 2 : q >= 1);
    this.renderer.shadowMap.enabled = this.sunLight.castShadow;
    this.renderer.shadowMap.type = isMobileGpu ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = !this.sunLight.castShadow;
    this.sunLight.shadow.radius = isMobileGpu ? 1.4 : q >= 3 ? 3.0 : 2.6;
    const wantReflections = this.loadout.unityReflections ?? true;
    // Skip expensive per-fragment PMREM cubemap lookup on ultra-light / q === 0 phones (+30-40% fragment throughput)
    const useSceneEnv = wantReflections && this.perfAutoTier < 2 && q > 0 && !(this.isEntryMobile && q < 2);
    this.scene.environment = useSceneEnv ? this.unityPbrEnv : null;
    this.baseEnvIntensity = useSceneEnv
      ? q === 3
        ? 1.36
        : q === 2
          ? 1.20
          : 1.04
      : 0;
    this.baseRimIntensity = wantReflections ? (q >= 3 ? 0.72 : q >= 2 ? 0.58 : 0.48) : 0.36;
    // Hardware-free ACESFilmic exposure boost (replaces slow browser CSS canvas filter!)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = q >= 2 ? 1.24 : 1.18;
    const allowPost =
      !this.isSoftwareGl &&
      this.perfAutoTier === 0 &&
      !isMobileGpu &&
      q >= 1;
    if (this.ssaoPass) {
      this.ssaoPass.enabled =
        allowPost &&
        !isMobileGpu &&
        !isHighHz &&
        !this.lobbyHangar?.isActive &&
        q >= 3 &&
        Boolean(this.loadout.unityPostProcess ?? true);
      this.ssaoPass.sampleCount = 6;
      this.ssaoPass.intensity = 0.78;
      this.ssaoPass.radius = 1.56;
      this.ssaoPass.maxDistance = 140;
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = allowPost && Boolean(this.loadout.unityBloom ?? true);
      this.bloomPass.threshold = 0.84;
      this.bloomPass.strength = this.lobbyHangar?.isActive ? 0.34 : q >= 3 ? 0.40 : 0.32;
      this.bloomPass.radius = q >= 3 ? 0.50 : 0.42;
    }
    if (this.tacticalPostPass) {
      this.tacticalPostPass.enabled =
        allowPost && !this.lobbyHangar?.isActive && Boolean(this.loadout.unityPostProcess ?? true);
      this.tacticalPostPass.uniforms.uSharpness.value = q === 3 ? 0.48 : q === 2 ? 0.38 : 0.28;
      this.tacticalPostPass.uniforms.uSaturation.value = q === 3 ? 1.38 : q === 2 ? 1.34 : 1.28;
      this.tacticalPostPass.uniforms.uHdrBoost.value = q === 3 ? 1.18 : q === 2 ? 1.12 : 1.06;
    }
    if (this.sunLight.castShadow) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    const sBound = isMobileGpu ? [28, 38, 46][this.loadout.vd] : [46, 62, 74][this.loadout.vd];
    this.sunLight.shadow.camera.left = -sBound;
    this.sunLight.shadow.camera.right = sBound;
    this.sunLight.shadow.camera.top = sBound;
    this.sunLight.shadow.camera.bottom = -sBound;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    const ms = isMobileGpu ? (q >= 3 ? 768 : 512) : q >= 2 ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.x !== ms) {
      this.sunLight.shadow.mapSize.set(ms, ms);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    const maxAniso = this.floatCaps.maxAnisotropy;
    const targetAniso = this.isEntryMobile ? 1 : isMobileGpu ? (q >= 3 ? 4 : 2) : q >= 3 ? 16 : q === 2 ? 8 : 4;
    this.world.setTerrainAnisotropy(Math.min(targetAniso, maxAniso));
    this.updateSky(this.currentHour, true);
    this.forceWorldLod = true;
    if (this.inMatch && !this.prematchActive) {
      const ox = this.camera.position.x;
      const oz = this.camera.position.z;
      this.world.updateLod(
        ox,
        oz,
        this.getEffectiveWorldLodScale(),
        this.getEffectiveWorldVisDist(),
        this.loadout.grassDensity ?? 2,
        q,
        true,
        this.camera,
        this.getMobileCullTier(),
      );
    }
  }

  private syncPerfAutoTierHardware(): void {
    const q = this.loadout.q;
    const isMobileGpu = this.isCoarse || this.isAndroid || this.isIos;
    const wantShadows =
      !this.isSoftwareGl &&
      !this.isEntryMobile &&
      this.loadout.sh &&
      this.perfAutoTier < 2 &&
      (isMobileGpu ? q >= 2 : q >= 1);
    if (this.sunLight.castShadow !== wantShadows) {
      this.sunLight.castShadow = wantShadows;
      this.renderer.shadowMap.enabled = wantShadows;
      this.renderer.shadowMap.autoUpdate = false;
      if (wantShadows) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    const wantReflections = this.loadout.unityReflections ?? true;
    const useSceneEnv = wantReflections && this.perfAutoTier < 2 && q > 0 && !(this.isEntryMobile && q < 2);
    const targetEnv = useSceneEnv ? this.unityPbrEnv : null;
    if (this.scene.environment !== targetEnv) {
      this.scene.environment = targetEnv;
      this.scene.environmentIntensity = useSceneEnv ? this.baseEnvIntensity : 0;
    }
    if (this.perfAutoTier >= 1) {
      if (this.ssaoPass) this.ssaoPass.enabled = false;
      if (this.bloomPass) this.bloomPass.enabled = false;
      if (this.tacticalPostPass && this.thermalBlend <= 0.01) this.tacticalPostPass.enabled = false;
    }
  }

  private getMobileCullTier(): 0 | 1 | 2 {
    if (this.isEntryMobile || this.perfAutoTier >= 2 || this.loadout.q === 0) return 2;
    if (this.isAndroid || this.isIos || this.isCoarse || this.perfAutoTier === 1) return 1;
    return 0;
  }

  private getEffectiveWorldLodScale(): number {
    const qBias = this.loadout.q === 0 ? 0.68 : this.loadout.q === 1 ? 0.84 : this.loadout.q === 3 ? 1.08 : 1.0;
    return Math.max(0.42, Math.min(1.15, this.lodScale * qBias));
  }

  private getEffectiveWorldVisDist(): number {
    return Math.max(115, this.currentRenderDistMeters * 1.15 * this.airVisMult);
  }

  private applyTimeAndWeather(): void {
    this.currentHour = this.loadout.tm === 5 ? 9 : (TIME_PRESETS[this.loadout.tm] ?? TIME_PRESETS[0])[1];
    const rawWx = typeof this.loadout.wx === 'number' ? this.loadout.wx : 0;
    const startWx = rawWx >= 0 && rawWx < WEATHER_PROFILES.length ? rawWx : 0;
    this.weatherFrom = startWx;
    this.weatherTo = startWx;
    this.weatherBlend = 1;
    this.weatherTransitioning = false;
    this.weatherHoldTimer = 22 + Math.random() * 10;
    if (this.lobbyHangar) {
      this.lobbyHangar.setClimateMood(startWx, this.loadout.maxGraphics !== false);
      if (this.lobbyHangar.isActive && !this.inMatch) {
        this.scene.background = this.lobbyHangar.backgroundColor;
        this.scene.fog = this.lobbyHangar.fog;
      }
    }
    this.updateSky(this.currentHour, true);
  }

  private pickNextWeather(current: number): number {
    // Dynamic weather cycles across all 5 Free Fire MAX climates
    const pool = [0, 1, 2, 3, 4].filter((idx) => idx !== current);
    return pool[Math.floor(Math.random() * pool.length)] ?? 0;
  }

  private announceWeatherShift(nextIdx: number): void {
    if (nextIdx === 4) {
      this.setBanner('❄ Neve & Geada · Flocos caindo e terreno congelando!');
    } else if (nextIdx === 3) {
      this.setBanner('🌫 Neblina Tática · Visibilidade reduzida na ilha');
    } else if (nextIdx === 2) {
      this.setBanner('⛈ Tempestade MAX · Chuva intensa, raios e solo molhado!');
    } else if (nextIdx === 1) {
      this.setBanner('🌅 Pôr do Sol MAX · Luz dourada cinematográfica no horizonte');
    } else {
      this.setBanner('☀ Dia Tropical MAX · Céu cristalino e visibilidade máxima');
    }
  }

  private updateSky(h: number, forceCanvas = false): void {
    h = ((h % 24) + 24) % 24;
    let i = 0;
    while (SKY_STOPS[i + 1][0] <= h) i++;
    const a = SKY_STOPS[i];
    const b = SKY_STOPS[i + 1];
    const f = (h - a[0]) / (b[0] - a[0]);
    const lerpedCol = (k: number, target: THREE.Color) =>
      target.setHex(a[k]).lerp(_c3.setHex(b[k]), f);
    const lerpedNum = (k: number) => a[k] + (b[k] - a[k]) * f;

    const pFrom = WEATHER_PROFILES[this.weatherFrom] || WEATHER_PROFILES[0];
    const pTo = WEATHER_PROFILES[this.weatherTo] || pFrom;
    const tRaw = Math.max(0, Math.min(1, this.weatherBlend));
    const s = tRaw * tRaw * (3 - 2 * tRaw);
    const mixN = (v0: number, v1: number) => v0 + (v1 - v0) * s;

    const grayMix = mixN(pFrom.grayMix, pTo.grayMix);
    const cloudCover = mixN(pFrom.cloudCover, pTo.cloudCover);
    const sunMult = mixN(pFrom.sunMult, pTo.sunMult);
    const hemiMult = mixN(pFrom.hemiMult, pTo.hemiMult);
    const rainAlpha = mixN(pFrom.rainAlpha, pTo.rainAlpha);
    const snowAlpha = mixN(pFrom.snowAlpha, pTo.snowAlpha);
    const snowCover = mixN(pFrom.snowCover, pTo.snowCover);
    const sunsetWarmth = mixN(pFrom.sunsetWarmth, pTo.sunsetWarmth);
    this.currentRainAlpha = rainAlpha;
    const aiSightScale = mixN(pFrom.aiSightScale, pTo.aiSightScale);
    const camFarScale = mixN(pFrom.camFarScale, pTo.camFarScale);

    // Late safe-zone tension: subtle wind/atmosphere surge in final circles
    const lateCircleTension = this.inMatch && !this.clashActive ? Math.max(0, Math.min(1, (220 - this.zoneRadius) / 180)) : 0;
    this.lateZoneTension = lateCircleTension;
    const maxGfxOn = this.loadout.maxGraphics !== false;

    const dayLum = lerpedNum(5);
    _wxTint.setHex(pFrom.tintHex).lerp(_c3.setHex(pTo.tintHex), s).multiplyScalar(0.34 + 0.66 * dayLum);
    const mixW = (cc: THREE.Color) => (grayMix > 0.001 ? cc.lerp(_wxTint, grayMix) : cc);

    const k1 = mixW(lerpedCol(1, _skyK1));
    const k2 = mixW(lerpedCol(2, _skyK2));
    const k3 = mixW(lerpedCol(3, _skyK3));
    if (sunsetWarmth > 0.02) {
      k1.lerp(_c3.setHex(0x283668), sunsetWarmth * 0.55);
      k2.lerp(_c3.setHex(0xe87b4a), sunsetWarmth * 0.72);
      k3.lerp(_c3.setHex(0xffc07a), sunsetWarmth * 0.76);
    }

    this.world.skyUniforms.top.value.copy(k1);
    this.world.skyUniforms.mid.value.copy(k2);
    this.world.skyUniforms.bot.value.copy(k3);

    if (forceCanvas || this.skyCanvasTimer >= 1.0) {
      this.skyCanvasTimer = 0;
      const g = this.world.skyCanvas.getContext('2d')!;
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#' + k1.getHexString());
      gr.addColorStop(0.6, '#' + k2.getHexString());
      gr.addColorStop(1, '#' + k3.getHexString());
      g.fillStyle = gr;
      g.fillRect(0, 0, 2, 256);
      this.world.skyTexture.needsUpdate = true;
    }

    const gust = this.inMatch
      ? Math.sin(this.matchTime * 0.45) * 0.08 + Math.sin(this.matchTime * 1.13) * 0.04
      : 0;
    const vdScale = [0.72, 1.02, 1.48][this.loadout.vd];
    const fogNearBase = mixN(pFrom.fogNear, pTo.fogNear);
    const fogFarBase = mixN(pFrom.fogFar, pTo.fogFar) * (1 - lateCircleTension * 0.14);
    const gustMod = Math.max(0.76, 1 - gust * (fogNearBase < 20 ? 1.35 : 0.4));
    const computedFogFar = Math.max(24, fogFarBase * vdScale * gustMod);

    const fog = this.scene.fog;
    const applyMatchFog = fog instanceof THREE.FogExp2 && !this.lobbyHangar?.isActive;
    if (applyMatchFog) {
      fog.color.copy(mixW(lerpedCol(6, _wxFog)));
      if (sunsetWarmth > 0.02) {
        fog.color.lerp(_c3.setHex(0xee9c68), sunsetWarmth * 0.68);
      } else if (dayLum < 0.38) {
        // Keep nocturnal atmospheric depth crisp deep-blue instead of muddy grey-brown
        fog.color.lerp(_c3.setHex(0x132846), (0.38 - dayLum) * 1.15);
      }
    }

    const isMobileCam = this.isCoarse || this.isAndroid || this.isIos;
    const baseCamFar = isMobileCam ? [780, 1080, 1450][this.loadout.vd] : [1050, 1550, 2200][this.loadout.vd];
    let targetCamFar = baseCamFar;
    let targetCamNear = !this.inMatch ? 0.35 : this.effectiveMode() === 0 ? 0.22 : 0.42;
    if (this.inMatch && this.player?.air) {
      const airFarCap = isMobileCam ? 1750 : 2300;
      if (applyMatchFog) {
        // Ultra-clear airborne atmospheric scattering for crisp island & plane jump visibility
        fog.density = isMobileCam ? 0.00046 : 0.00038;
      }
      targetCamFar = airFarCap;
      targetCamNear = this.camera.position.y > 22 ? 2.0 : 0.65;
    } else {
      if (applyMatchFog) {
        // Volumetric exponential depth density calibrated to weather visibility & view distance
        const denseBoost = fogNearBase < 25 ? 1.65 : 1.0;
        const targetDensity = (1.28 * denseBoost) / Math.max(95, computedFogFar);
        fog.density = Math.max(0.00095, Math.min(0.0175, targetDensity));
      }
      if (this.inMatch) {
        targetCamFar = Math.min(isMobileCam ? 1480 : 2250, Math.max(computedFogFar + 100, baseCamFar * camFarScale));
      }
    }
    if (Math.abs(this.camera.far - targetCamFar) > 4 || Math.abs(this.camera.near - targetCamNear) > 0.04) {
      this.camera.far = targetCamFar;
      this.camera.near = targetCamNear;
      this.camera.updateProjectionMatrix();
    }

    this.currentAiSightScale = aiSightScale;
    this.currentVisibilityPct = Math.max(15, Math.min(100, Math.round(aiSightScale * 100)));
    this.currentRenderDistMeters = Math.round(computedFogFar);
    const activeIdx = s >= 0.5 ? this.weatherTo : this.weatherFrom;
    this.currentWeatherLabel = WEATHER_PRESETS[activeIdx] || 'Dia Tropical MAX';

    const day = lerpedNum(4);
    const effectiveH = sunsetWarmth > 0.02 ? THREE.MathUtils.lerp(h, 18.2, sunsetWarmth * 0.85) : h;
    const an = ((effectiveH - 6) / 12) * Math.PI;
    // UE5 Photorealistic Lighting: Warm golden directional sun + atmospheric sky/ground hemisphere bounce + cool rim
    this.hemiLight.color.copy(k2).lerp(_c3.setHex(0xe8f4ff), maxGfxOn ? 0.44 : 0.32);
    this.hemiLight.groundColor.setHex(snowCover > 0.2 ? 0x738699 : 0x5c5844).lerp(_c3.setHex(0x162640), Math.max(0, 1 - dayLum * 1.4));
    this.hemiLight.intensity = (0.30 + 0.64 * dayLum) * hemiMult * (maxGfxOn ? 1.12 : 1.02);
    this.sunLight.intensity = Math.max(0.32, Math.max(day, sunsetWarmth * 0.90) * (maxGfxOn ? 1.74 : 1.48) * sunMult);
    const envScale = (0.34 + 0.84 * dayLum) * (0.55 + 0.45 * hemiMult) * (maxGfxOn ? 1.16 : 1.02);
    this.scene.environmentIntensity = this.baseEnvIntensity * envScale;
    this.rimLight.intensity = this.baseRimIntensity * (0.44 + 0.72 * dayLum) * (maxGfxOn ? 1.32 : 1.10) * (1 + lateCircleTension * 0.22);
    const baseExp = (this.loadout.q >= 2 ? 1.2 : 1.14) * (maxGfxOn ? 1.02 : 1.0);
    const weatherExposureBoost = 1.0 + (1.0 - sunMult) * 0.10 + Math.max(0, 1 - dayLum) * 0.08;
    this.renderer.toneMappingExposure = Math.min(1.34, baseExp * weatherExposureBoost);
    _c1.setHex(0x9cb8f0).lerp(_c2.setHex(0xffedd0), Math.min(1, day * 1.6));
    if (sunsetWarmth > 0.02) {
      _c1.lerp(_c2.setHex(0xff8e47), sunsetWarmth * 0.84);
    } else if (snowCover > 0.1) {
      _c1.lerp(_c2.setHex(0xdceeff), snowCover * 0.45);
    }
    if (lateCircleTension > 0.15) {
      _c1.lerp(_c2.setHex(0xffb470), lateCircleTension * 0.34);
    }
    this.sunLight.color.copy(_c1);
    this.world.waterUniforms.uWaterSunColor.value.copy(_c1);
    this.sunDir.set(Math.cos(an) * 70, (28 + 62 * Math.max(0, Math.sin(an))) * (1 - sunsetWarmth * 0.52), 42);

    const night = Math.max(0, 1 - day * 2.5);
    this.currentNight = night;
    if (forceCanvas || Math.abs(night - this.lastNightEmissive) > 0.025) {
      this.lastNightEmissive = night;
      this.world.towerMaterials.forEach((m) => (m.emissiveIntensity = night * 0.42));
      this.world.towerLod1Materials.forEach((m) => (m.emissiveIntensity = night * 0.18));
    }
    const headlightsOn = night > 0.25 || rainAlpha > 0.28 || fogFarBase < 160;
    if (forceCanvas || headlightsOn !== this.lastHeadlightsOn) {
      this.lastHeadlightsOn = headlightsOn;
      this.updateVehicleLights(headlightsOn);
    }
    this.world.skyUniforms.cover.value = cloudCover;
    this.world.skyUniforms.night.value = night;
    this.world.skyUniforms.sd.value.set(Math.cos(an), Math.sin(an) * 0.9 + 0.05, 0.3).normalize();

    this.world.rainLines.visible = rainAlpha > 0.03;
    this.world.weatherUniforms.uRainOpacity.value = rainAlpha;
    this.world.snowPoints.visible = snowAlpha > 0.03;
    this.world.weatherUniforms.uSnowOpacity.value = snowAlpha;
    this.world.foliageUniforms.uWindStrength.value =
      1.0 + rainAlpha * 1.55 + snowAlpha * 0.65 + lateCircleTension * 0.75 + (cloudCover > 0.65 ? 0.35 : 0);
    unityCharacterWeatherUniforms.uRainWetness.value = rainAlpha;
    unityCharacterWeatherUniforms.uSnowCover.value = snowCover;
    unityCharacterWeatherUniforms.uMaxVibrancy.value = maxGfxOn ? 1.22 : 1.04;
  }

  private computeSpatialAudio(sx: number, sz: number): { pan: number; dist: number } {
    const p = this.player;
    if (!p) {
      this.spatialScratch.pan = 0;
      this.spatialScratch.dist = 0;
      return this.spatialScratch;
    }
    const dx = sx - p.x;
    const dz = sz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) {
      this.spatialScratch.pan = 0;
      this.spatialScratch.dist = 0;
      return this.spatialScratch;
    }
    const rx = Math.cos(p.yaw);
    const rz = -Math.sin(p.yaw);
    const pan = (dx * rx + dz * rz) / dist;
    this.spatialScratch.pan = Math.max(-0.95, Math.min(0.95, pan));
    this.spatialScratch.dist = dist;
    return this.spatialScratch;
  }

  /**
   * Computes acoustic wall occlusion (0 = open line of sight, 0.85 = blocked behind solid wall/structure)
   * using the world's fast 2D DDA spatial raycast.
   */
  private computeAudioOcclusion(sx: number, sy: number, sz: number): number {
    if (!this.world || !this.camera) return 0;
    const cx = this.camera.position.x;
    const cy = this.camera.position.y;
    const cz = this.camera.position.z;
    const dx = sx - cx;
    const dy = sy - cy;
    const dz = sz - cz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 2.2) return 0;
    const inv = 1 / dist;
    const hit = this.world.raycastWorldSegment(cx, cy, cz, dx * inv, dy * inv, dz * inv, dist - 0.65);
    if (!hit.hit) return 0;
    // Wooden doors/crates muffle slightly less than solid concrete/brick walls
    if (hit.box?.penetrable) return 0.45;
    return 0.85;
  }

  private estimateImpactNormal(
    px: number,
    py: number,
    pz: number,
    dir: THREE.Vector3,
    box?: ColliderBox,
  ): [number, number, number] {
    if (!box) return [0, 1, 0];
    const minY = box.minY ?? 0;
    const maxY = box[4];
    const dX1 = Math.abs(px - box[0]);
    const dX2 = Math.abs(px - box[2]);
    const dZ1 = Math.abs(pz - box[1]);
    const dZ2 = Math.abs(pz - box[3]);
    const dY2 = Math.abs(py - maxY);
    const dY1 = Math.abs(py - minY);
    const m = Math.min(dX1, dX2, dZ1, dZ2, dY2, dY1);
    if (m === dY2) return [0, 1, 0];
    if (m === dY1) return [0, -1, 0];
    if (m === dX1) return [-1, 0, 0];
    if (m === dX2) return [1, 0, 0];
    if (m === dZ1) return [0, 0, -1];
    if (m === dZ2) return [0, 0, 1];
    return [-dir.x, -dir.y, -dir.z];
  }

  /**
   * Checks gunfire against active world vehicles, applying hull damage, metallic clang, sparks, and explosion at 0 HP.
   */
  private hitVehicleAlongRay(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxT: number,
    dmg: number,
    ignoreVeh: VehicleObject | null,
  ): { hit: boolean; t: number; v: VehicleObject } | null {
    let bestT = maxT;
    let bestV: VehicleObject | null = null;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v === ignoreVeh || v.hp <= 0) continue;
      const vx = v.x;
      const vy = v.y + (v.car === 2 ? 1.55 : v.car === 1 ? 1.05 : 0.85);
      const vz = v.z;
      const rad = v.car === 2 ? 2.4 : v.car === 1 ? 1.85 : 1.15;
      const ocX = origin.x - vx;
      const ocY = origin.y - vy;
      const ocZ = origin.z - vz;
      const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
      const c = ocX * ocX + ocY * ocY + ocZ * ocZ - rad * rad;
      const disc = b * b - c;
      if (disc < 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t > 0.6 && t < bestT) {
        bestT = t;
        bestV = v;
      }
    }
    if (!bestV) return null;
    const hitX = origin.x + dir.x * bestT;
    const hitY = origin.y + dir.y * bestT;
    const hitZ = origin.z + dir.z * bestT;
    bestV.hp = Math.max(0, bestV.hp - dmg);
    const sp = this.computeSpatialAudio(hitX, hitZ);
    if (sp.dist < 110) {
      this.sound.playVehicleImpact(Math.max(0.12, 1 - sp.dist / 110) * 0.65, sp.pan);
    }
    this.realismFx.spawnBulletDecal(hitX, hitY, hitZ, -dir.x, -dir.y, -dir.z, 0.85);
    if (bestV.hp <= 0) {
      // Vehicle engine catastrophic explosion on 0 HP
      this.triggerExplosionShockwave(bestV.x, bestV.z, 1.15);
      _v5.set(bestV.x, bestV.y + 1.2, bestV.z);
      this.particleSystem.spawnBurst(_v5, 0xff6b1a, 24, 15, this.loadout.particleDensity);
      this.particleSystem.spawnBurst(_v5, 0xfacc15, 14, 11, this.loadout.particleDensity);
      this.realismFx.spawnVehicleDamageSmoke(bestV.x, bestV.y + 1.35, bestV.z, 1);
      this.realismFx.spawnVehicleDamageSmoke(bestV.x + 0.5, bestV.y + 1.5, bestV.z - 0.4, 1);
      if (this.player?.veh === bestV) {
        this.exitVehicle();
        this.hurtActor(this.player, 36, null);
      }
      bestV.fuel = 0;
      bestV.sp = 0;
    }
    return { hit: true, t: bestT, v: bestV };
  }

  /**
   * Gravity-driven long-range ballistic raycast (parabolic bullet drop beyond 36m calibrated by caliber).
   */
  private raycastBallisticShot(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    ignore: Actor,
    maxDist: number,
    weaponIdx: number,
  ): {
    p: THREE.Vector3;
    b?: ColliderBox;
    e?: Actor;
    z?: ZombieEntity;
    hs?: boolean;
  } {
    if (maxDist <= 42) {
      return this.raycastShot(origin, dir, ignore, maxDist);
    }
    // Calibrated ballistic drop coefficient (snipers shoot flattest; SMGs/pistols/shotguns drop faster)
    const dropPerMeter = isSniperWeapon(weaponIdx)
      ? 0.00018
      : isShotgunWeapon(weaponIdx) || isSidearmPistolWeapon(weaponIdx)
        ? 0.00072
        : 0.00038;

    const segLengths = [38, Math.min(72, Math.max(0, maxDist - 38)), Math.max(0, maxDist - 110)];
    let curX = origin.x;
    let curY = origin.y;
    let curZ = origin.z;
    let dX = dir.x;
    let dY = dir.y;
    let dZ = dir.z;
    let lastRes: { p: THREE.Vector3; b?: ColliderBox; e?: Actor; z?: ZombieEntity; hs?: boolean } = {
      p: _vRay.copy(origin),
    };

    for (let s = 0; s < segLengths.length; s++) {
      const segLen = segLengths[s];
      if (segLen <= 0.1) break;
      const segOrigin = _v1.set(curX, curY, curZ);
      const segDir = _v2.set(dX, dY, dZ).normalize();
      lastRes = this.raycastShot(segOrigin, segDir, ignore, segLen);
      const hitDist = Math.hypot(lastRes.p.x - curX, lastRes.p.y - curY, lastRes.p.z - curZ);
      if (lastRes.e || lastRes.z || lastRes.b || hitDist < segLen - 0.15) {
        return lastRes;
      }
      curX = lastRes.p.x;
      curY = lastRes.p.y;
      curZ = lastRes.p.z;
      // Apply downward gravitational velocity deflection for next long-range arc segment
      dY -= dropPerMeter * segLen;
    }
    return lastRes;
  }

  private checkBulletWhiz(ox: number, oy: number, oz: number, tx: number, ty: number, tz: number): void {
    const p = this.player;
    if (!p || p.hp <= 0 || this.matchTime - this.lastWhizAt < 0.16) return;
    const abx = tx - ox;
    const aby = ty - oy;
    const abz = tz - oz;
    const abLenSq = abx * abx + aby * aby + abz * abz;
    if (abLenSq < 9) return;
    const px = p.x;
    const py = p.y + 1.55;
    const pz = p.z;
    const t = ((px - ox) * abx + (py - oy) * aby + (pz - oz) * abz) / abLenSq;
    if (t < 0.04 || t > 0.99) return;
    const cx = ox + abx * t;
    const cy = oy + aby * t;
    const cz = oz + abz * t;
    const missDist = Math.hypot(cx - px, cy - py, cz - pz);
    if (missDist > 0.35 && missDist < 4.2) {
      this.lastWhizAt = this.matchTime;
      const rx = Math.cos(p.yaw);
      const rz = -Math.sin(p.yaw);
      const sidePan = Math.max(-0.95, Math.min(0.95, ((cx - px) * rx + (cz - pz) * rz) / Math.max(0.4, missDist)));
      const intensity = Math.max(0.35, 1 - missDist / 4.2);
      this.sound.playBulletWhiz(sidePan, intensity);
      this.chromaImpulse = Math.min(1, this.chromaImpulse + intensity * 0.18);
    }
  }

  private triggerExplosionShockwave(ex: number, ez: number, baseVol = 1): void {
    const sp = this.computeSpatialAudio(ex, ez);
    if (sp.dist < 260) {
      const atten = Math.pow(Math.max(0, 1 - sp.dist / 260), 1.25);
      const vol = Math.max(0.05, atten) * baseVol;
      this.sound.explosion(vol, sp.pan, sp.dist);
    }
    if (sp.dist < 38) {
      const shock = 1 - sp.dist / 38;
      this.camShake = Math.min(1, this.camShake + shock * 0.85);
      this.chromaImpulse = Math.min(1, this.chromaImpulse + shock * 0.65);
      this.shockwavePulse = Math.max(this.shockwavePulse, Math.min(1, shock * 1.15));
      const groundY = this.world.groundHeight(ex, ez) + 1.0;
      this._shockProj.set(ex, groundY, ez).project(this.camera);
      if (this._shockProj.z >= -1 && this._shockProj.z <= 1) {
        this._shockScreen.set(
          Math.max(0.05, Math.min(0.95, this._shockProj.x * 0.5 + 0.5)),
          Math.max(0.05, Math.min(0.95, this._shockProj.y * 0.5 + 0.5)),
        );
      } else {
        this._shockScreen.set(0.5, 0.5);
      }
      if (sp.dist < 28) {
        this.sound.triggerExplosionConcussion(shock);
      }
      this.haptics.enabled = Boolean(this.loadout.vb);
      this.haptics.explosion(shock);
    }
  }

  private disposeCharacterGroup(g?: CharacterGroup | null): void {
    if (!g) return;
    g.glbDisposed = true;
    if (g.glbController) {
      g.glbController.dispose();
      g.glbController = undefined;
    }
  }

  public getAssetManagerStats(): AssetManagerStats {
    return this.assetManager.getStats();
  }

  public getCurrentFps(): number {
    return this.currentFps;
  }

  private cullActiveMatchFrame(): void {
    if (!this.inMatch || !this.player) return;
    const p = this.player;
    const effLod = this.getEffectiveWorldLodScale();
    const effVisDist = this.getEffectiveWorldVisDist();
    const pickupVisDist = (this.isEntryMobile ? 74 : 98) * effLod;
    const crateVisDist = (this.isEntryMobile ? 88 : 115) * effLod;
    const ox = this.spectating || p.air > 0 || this.droneState ? this.camera.position.x : p.x;
    const oz = this.spectating || p.air > 0 || this.droneState ? this.camera.position.z : p.z;

    const isMobileCull = this.isCoarse || this.isAndroid || this.isIos;
    this.cullParity = (this.cullParity + 1) & (isMobileCull ? 3 : 1);
    const cullPickupsNow = this.cullParity === 0;
    const isAirborneHigh = Boolean(p.air > 0 && this.camera.position.y > 28);
    if (!cullPickupsNow && !p.air && this.cullListsScratch) {
      const cdx = this.camera.position.x - this.lastCullCamX;
      const cdz = this.camera.position.z - this.lastCullCamZ;
      const dyaw = Math.abs(this.player.yaw - this.lastCullCamYaw);
      const moveSkipSq = isMobileCull ? 12.0 : 5.0;
      const yawSkip = isMobileCull ? 0.08 : 0.055;
      if (cdx * cdx + cdz * cdz < moveSkipSq && dyaw < yawSkip) {
        return;
      }
    }
    this.lastCullCamX = this.camera.position.x;
    this.lastCullCamZ = this.camera.position.z;
    this.lastCullCamYaw = this.player.yaw;

    if (!this.cullListsScratch) {
      this.cullListsScratch = {
        camera: this.camera,
        originX: ox,
        originZ: oz,
        perfAutoTier: this.perfAutoTier,
        pickupVisDist,
        crateVisDist,
        worldVisDist: effVisDist,
        activeVehicle: p.veh,
        player: p,
        groundWeapons: this.groundWeapons,
        ammoPickups: this.ammoPickups,
        backpackPickups: this.backpackPickups,
        dronePickups: this.dronePickups,
        consumablePickups: this.consumablePickups,
        attachmentPickups: this.attachmentPickups,
        fuelCanPickups: this.fuelCanPickups,
        crates: this.crates,
        deathLootBoxes: this.deathLootBoxes,
        drops: this.drops,
        smokeClouds: this.smokeClouds,
        vehicles: this.vehicles,
        actors: this.actors,
        cullPickups: cullPickupsNow,
        isAirborneHigh,
      };
    } else {
      const c = this.cullListsScratch;
      c.originX = ox;
      c.originZ = oz;
      c.perfAutoTier = this.perfAutoTier;
      c.pickupVisDist = pickupVisDist;
      c.crateVisDist = crateVisDist;
      c.worldVisDist = effVisDist;
      c.activeVehicle = p.veh;
      c.player = p;
      c.groundWeapons = this.groundWeapons;
      c.ammoPickups = this.ammoPickups;
      c.backpackPickups = this.backpackPickups;
      c.dronePickups = this.dronePickups;
      c.consumablePickups = this.consumablePickups;
      c.attachmentPickups = this.attachmentPickups;
      c.fuelCanPickups = this.fuelCanPickups;
      c.crates = this.crates;
      c.deathLootBoxes = this.deathLootBoxes;
      c.drops = this.drops;
      c.smokeClouds = this.smokeClouds;
      c.vehicles = this.vehicles;
      c.actors = this.actors;
      c.cullPickups = cullPickupsNow;
      c.isAirborneHigh = isAirborneHigh;
    }

    this.assetManager.cullMatchEntities(this.cullListsScratch!);
  }

  private runAssetMemorySweep(dt: number, forceNow = false): void {
    const glbs = this.assetActiveGlbScratch;
    const skins = this.assetActiveSkinScratch;
    glbs.length = 0;
    skins.length = 0;

    // Always protect the player's equipped hero GLB + shared bot humanoid GLBs during matches
    const playerLook = resolveLook(this.loadout);
    if (playerLook.glbModel) glbs.push(playerLook.glbModel);
    if (this.inMatch) {
      for (let i = 0; i < HEROES.length; i++) {
        const url = HEROES[i]?.glbModel;
        if (url && !glbs.includes(url)) glbs.push(url);
      }
    }

    // Protect active lobby squad GLBs & skins when not in match
    if (!this.inMatch) {
      for (let i = 0; i < this.lobbySquad.length; i++) {
        const member = this.lobbySquad[i];
        const h = HEROES[Math.max(0, (member.hr ?? 1) - 1)];
        if (h?.glbModel) glbs.push(h.glbModel);
        if (typeof member.ws === 'number') skins.push(member.ws);
      }
    }

    // Protect equipped & match-active weapon skins
    skins.push(this.loadout.ws);
    for (const sIdx of Object.values(this.playerWeaponSkins)) {
      if (typeof sIdx === 'number') skins.push(sIdx);
    }

    const aggressive = this.perfAutoTier >= 1 || this.isEntryMobile;
    this.assetManager.tickMemorySweep(dt, glbs, skins, forceNow, aggressive);
  }

  private rebuildLobbyPreview(): void {
    if (this.lobbyPreview) {
      this.disposeCharacterGroup(this.lobbyPreview);
      this.scene.remove(this.lobbyPreview);
    }
    const previewHr = this.lobbyPreviewHeroOverride ?? this.loadout.hr;
    const previewWs = this.lobbyPreviewSkinOverride ?? this.loadout.ws;
    const lobbyGunIdx = Math.max(0, this.loadout.pri);
    const previewLoadout =
      this.lobbyPreviewHeroOverride !== null
        ? { ...this.loadout, hr: previewHr, customGlbId: null, customGlbName: undefined }
        : this.loadout;
    this.lobbyPreview = buildCharacter(resolveLook(previewLoadout));
    setGunAttachments(this.lobbyPreview.gun, lobbyGunIdx, {});
    applyWeaponSkin(this.lobbyPreview.gun, lobbyGunIdx, previewWs);
    if (this.lobbyPreview.leftArm) {
      this.lobbyPreview.leftArm.rotation.x = -0.78;
      this.lobbyPreview.leftArm.rotation.z = -0.24;
    }
    this.lobbyPreview.position.set(0.8, 0, 0);
    this.lobbyPreview.rotation.y = this.lobbyYaw;
    this.scene.add(this.lobbyPreview);
    if (this.sunLight.castShadow) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    const activeSkin = WEAPON_SKINS[previewWs];
    const heroDef = HEROES[Math.max(0, previewHr - 1)];
    const accentHex =
      activeSkin?.isEvo || activeSkin?.effectType
        ? activeSkin.glowColor ?? activeSkin.em ?? 0x38bdf8
        : heroDef?.glow ?? 0x38bdf8;
    this.lobbyHangar?.setAccentColor(accentHex);

    this.rebuildLobbySquad();
    if (this.inMatch) {
      this.lobbyPreview.visible = false;
      this.lobbySquadGroup.visible = false;
    }
  }

  public setLobbyEvoPreview(skinIndex: number | null, evoLevel = 7): void {
    this.lobbyEvoPreviewLevel = Math.max(1, Math.min(7, Math.round(evoLevel)));
    this.lobbyPreviewSkinOverride = skinIndex;
    if (!this.inMatch && this.lobbyPreview) {
      const ws = skinIndex ?? this.loadout.ws;
      const lobbyGunIdx = Math.max(0, this.loadout.pri);
      applyWeaponSkin(this.lobbyPreview.gun, lobbyGunIdx, ws);
      const skinDef = WEAPON_SKINS[ws];
      const accentHex = skinDef?.glowColor ?? skinDef?.em ?? 0x38bdf8;
      this.lobbyHangar?.setAccentColor(accentHex);
      this.setLobbyState('hero_pose');
      this.lobbyPreview.gun.getWorldPosition(_vfxGunWorld);
      this.particleSystem.spawnSkinFx(_vfxGunWorld, skinDef?.effectType, accentHex, 3);
      this.sound.tone(360 + this.lobbyEvoPreviewLevel * 65, 0.14, 'triangle', 0.14);
    }
  }

  public previewLobbyHero(heroIdx: number | null): void {
    const changed = this.lobbyPreviewHeroOverride !== heroIdx;
    this.lobbyPreviewHeroOverride = heroIdx;
    if (!this.inMatch && changed) {
      this.rebuildLobbyPreview();
      this.setLobbyState('entering');
    }
  }

  public clearLobbyPreviewOverrides(): void {
    const hadOverride = this.lobbyPreviewHeroOverride !== null || this.lobbyPreviewSkinOverride !== null;
    this.lobbyPreviewHeroOverride = null;
    this.lobbyPreviewSkinOverride = null;
    this.lobbyEvoPreviewLevel = 7;
    if (!this.inMatch && hadOverride) {
      this.rebuildLobbyPreview();
    }
  }

  private rebuildLobbySquad(): void {
    for (const actorMesh of this.lobbySquadActors) {
      this.disposeCharacterGroup(actorMesh);
    }
    while (this.lobbySquadGroup.children.length > 0) {
      this.lobbySquadGroup.remove(this.lobbySquadGroup.children[0]);
    }
    this.lobbySquadActors = [];
    this.lobbySquadHasWeapons = [];
    // Squad mates stand on the hangar deck flanking the hero and facing the +Z camera
    const slots: [number, number, number, number][] = [
      [-1.05, 0, -0.85, Math.PI - 0.12],
      [2.55, 0, -0.85, Math.PI - 0.36],
      [-2.45, 0, -1.65, Math.PI - 0.04],
    ];
    this.lobbySquad.slice(0, 3).forEach((friend, idx) => {
      const [sx, sy, sz, rotY] = slots[idx];
      const allyMesh = buildCharacter(resolveFriendLook(friend));
      applyWeaponSkin(allyMesh.gun, friend.pri, friend.ws);
      allyMesh.position.set(sx, sy, sz);
      allyMesh.rotation.y = rotY;
      this.lobbySquadActors.push(allyMesh);
      this.lobbySquadHasWeapons.push(friend.pri >= 0);
      this.lobbySquadGroup.add(allyMesh);
    });
    this.lobbySquadGroup.visible = !this.inMatch;
  }

  private resolveLobbyPoseStyle(): 'vanguard' | 'heavy' | 'stealth' | 'predator' | 'cyber' | 'bio' | 'commander' | 'star' | 'corsair' | 'exec' | 'tactical' {
    switch (this.lobbyPreviewHeroOverride ?? this.loadout.hr) {
      case 1:
        return 'vanguard';
      case 2:
        return 'heavy';
      case 3:
        return 'stealth';
      case 4:
        return 'predator';
      case 5:
        return 'cyber';
      case 6:
        return 'bio';
      case 7:
        return 'commander';
      case 8:
        return 'star';
      case 9:
        return 'corsair';
      case 10:
        return 'exec';
      default:
        return 'tactical';
    }
  }

  public setLobbyState(state: 'entering' | 'idle' | 'hero_pose' | 'inspect' | 'squad_ready'): void {
    this.lobbyState = state;
    this.lobbyStateTime = 0;
    this.lobbyTouchdownBurstDone = state !== 'entering';
    if (state === 'entering' && !this.lobbyDragging) {
      this.lobbyYaw = Math.PI - 0.24;
    }
  }

  private setLobbyVisibility(on: boolean): void {
    if (on) {
      if (!this.originalBg) this.originalBg = this.world.skyTexture;
      this.scene.children.forEach((o) => {
        if (
          o === this.lobbyPreview ||
          o === this.lobbyHangar?.group ||
          o === this.lobbySquadGroup ||
          o === this.camera ||
          o === this.vehicleSpotLight ||
          o === this.vehicleSpotTarget ||
          o.name === 'ParticleSystemRoot' ||
          (o as THREE.Light).isLight
        ) {
          return;
        }
        if (o.userData._lv === undefined) o.userData._lv = o.visible;
        o.visible = false;
      });
      if (this.lobbyPreview) this.lobbyPreview.visible = true;
      this.lobbySquadGroup.visible = true;
      this.lobbyHangar?.show();
      if (this.world?.zoneMesh) this.world.zoneMesh.visible = false;
      this.setLobbyState('entering');
      this.lobbyEmoteId = null;
      this.lobbyEmoteTime = 0;
      this.matchEmoteId = null;
      this.matchEmoteTime = 0;
      this.matchEmotePrevCamMode = null;
      this.scene.background = this.lobbyHangar.backgroundColor;
      this.scene.fog = this.lobbyHangar.fog;
      this.renderer.setClearColor(0x091324, 1);
      // Balanced realistic moonlit winter + 3-point studio portrait lighting (crisp facial depth without overexposure)
      this.scene.environmentIntensity = 1.05;
      this.hemiLight.color.setHex(0xbcd8f6);
      this.hemiLight.groundColor.setHex(0x2d3a4f);
      this.hemiLight.intensity = 0.82;
      this.sunLight.color.setHex(0xffe7c2);
      this.sunLight.intensity = 1.08;
      this.rimLight.color.setHex(0x7dd3fc);
      this.rimLight.intensity = 0.52;
      this.drs = 1;
      this.applyDynamicScale();
    } else {
      this.lobbyEmoteId = null;
      this.lobbyEmoteTime = 0;
      this.scene.children.forEach((o) => {
        if (o.userData._lv !== undefined) {
          o.visible = o.userData._lv;
          delete o.userData._lv;
        }
      });
      if (this.lobbyPreview) this.lobbyPreview.visible = false;
      this.lobbySquadGroup.visible = false;
      this.lobbyHangar?.hide();
      if (this.savedMatchFog) {
        this.scene.fog = this.savedMatchFog;
      }
      this.renderer.setClearColor(0x000000, 1);
      this.scene.background = this.originalBg || this.world.skyTexture;
      this.rimLight.position.set(-48, 26, -54);
      this.updateSky(this.currentHour, true);
      this.applyDynamicScale();
    }
  }

  public startIntroDrop(): void {
    if (this.inMatch) return;
    this.disposeIntroDropGroup();

    const reducedMotion =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

    this.introDropActive = true;
    this.introDropTime = 0;
    this.introDropDuration = reducedMotion ? 1.1 : 3.75;
    this.introDropUiTimer = 0;

    if (this.lobbyPreview) this.lobbyPreview.visible = false;
    this.lobbySquadGroup.visible = false;
    this.lobbyHangar?.hide();
    this.world.worldGroup.visible = false;

    if (!this.originalBg) this.originalBg = this.world.skyTexture;
    this.scene.add(this.world.skyDome);
    this.renderer.setClearColor(0x000000, 1);
    this.scene.background = this.originalBg || this.world.skyTexture;

    if (this.savedMatchFog) {
      this.scene.fog = this.savedMatchFog;
      this.savedMatchFog.color.setHex(0xb8dcf5);
      this.savedMatchFog.density = 0.00125;
    }

    this.buildIntroDropGroup();
    this.sound.playDropTransition(this.introDropDuration);

    // Initialize camera on Act I start pose without snapping from origin
    _vIntroDampPos.set(14, 118.5, 54);
    _vIntroDampLook.set(0, 114, 34);
    this.camera.position.copy(_vIntroDampPos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(_vIntroDampLook);
    this.camera.fov = 76;
    this.camera.far = 2200;
    this.camera.updateProjectionMatrix();

    this.callbacks.onIntroDropProgress?.({
      progress: 0,
      altitudeM: 4200,
      speedKmh: 680,
      stageLabel: 'Aeronave Tática em Altitude de Salto',
    });
  }

  public finishIntroDrop(): void {
    if (!this.introDropActive) return;
    this.introDropActive = false;
    this.disposeIntroDropGroup();

    if (this.world?.worldGroup) {
      this.world.worldGroup.add(this.world.skyDome);
    }

    this.camera.up.set(0, 1, 0);
    this.camera.fov = 70;
    this.camera.updateProjectionMatrix();

    if (!this.inMatch) {
      this.setLobbyVisibility(true);
      this.applyTimeAndWeather();
      this.sound.setLobbyMusic(true);
    }
    this.callbacks.onIntroDropComplete?.();
  }

  private buildIntroDropGroup(): void {
    const group = new THREE.Group();

    // Distant high-altitude cerulean ocean horizon disc far below clouds (no empty void)
    const oceanGeo = new THREE.CircleGeometry(1400, 48);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0f3b68,
      roughness: 0.35,
      metalness: 0.25,
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.set(0, -18, -120);
    group.add(ocean);

    // Volumetric two-layer InstancedMesh cloud deck (upper wisps + dense lower cloud sea)
    const cloudGeo = new THREE.IcosahedronGeometry(1, 2);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.92,
      metalness: 0.02,
    });
    const cloudCount = 150;
    const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < cloudCount; i++) {
      const upper = i < 45;
      const spreadX = upper ? 240 : 420;
      const spreadZ = upper ? 340 : 520;
      const cx = (Math.random() - 0.5) * spreadX * 2;
      const cz = -40 - Math.random() * spreadZ + 120;
      const cy = upper ? 84 + Math.random() * 26 : 18 + Math.random() * 28;
      const baseScale = upper ? 9 + Math.random() * 8 : 16 + Math.random() * 14;
      const varScale = 0.85 + Math.random() * 0.3; // +-15% variation
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(Math.random() * 0.4, Math.random() * Math.PI * 2, Math.random() * 0.4);
      dummy.scale.set(
        baseScale * varScale * (1.25 + Math.random() * 0.45),
        baseScale * varScale * (0.42 + Math.random() * 0.22),
        baseScale * varScale * (1.1 + Math.random() * 0.4),
      );
      dummy.updateMatrix();
      clouds.setMatrixAt(i, dummy.matrix);

      const shade = upper ? 0.92 + Math.random() * 0.08 : 0.78 + Math.random() * 0.2;
      tint.setRGB(shade, Math.min(1, shade + 0.02), Math.min(1, shade + 0.05));
      clouds.setColorAt(i, tint);
    }
    clouds.instanceMatrix.needsUpdate = true;
    if (clouds.instanceColor) clouds.instanceColor.needsUpdate = true;
    clouds.computeBoundingSphere();
    group.add(clouds);

    // Stealth Bat-Jet
    const jet = buildPlane();
    jet.position.set(0, 114, 42);
    jet.rotation.y = 0;
    group.add(jet);
    this.introDropPlane = jet;

    // Diving hero & parachute canopy for the drop moment
    const hero = buildCharacter(resolveLook(this.loadout));
    hero.position.set(0, 112.5, 42);
    hero.visible = false;
    const canopy = new THREE.Mesh(_sharedCanopyGeo, getParachuteMaterial(this.loadout.parachuteSkin));
    canopy.position.set(0, 2.7, 0);
    canopy.scale.set(0.05, 0.05, 0.05);
    canopy.visible = false;
    hero.add(canopy);
    group.add(hero);
    this.introDropHero = hero;
    this.introDropCanopy = canopy;

    // High-speed freefall wind streaks
    const streakCount = 72;
    const streakPos = new Float32Array(streakCount * 6);
    for (let i = 0; i < streakCount; i++) {
      const rx = (Math.random() - 0.5) * 26;
      const ry = (Math.random() - 0.5) * 26;
      const rz = (Math.random() - 0.5) * 26;
      const len = 3.2 + Math.random() * 4.5;
      streakPos.set([rx, ry, rz, rx, ry + len, rz], i * 6);
    }
    const windGeo = new THREE.BufferGeometry();
    windGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
    const windMat = new THREE.LineBasicMaterial({
      color: 0xe2f1ff,
      transparent: true,
      opacity: 0,
    });
    const windLines = new THREE.LineSegments(windGeo, windMat);
    windLines.frustumCulled = false;
    group.add(windLines);
    this.introDropWind = windLines;
    this.introDropWindMat = windMat;

    this.scene.add(group);
    this.introDropGroup = group;
  }

  private disposeIntroDropGroup(): void {
    if (!this.introDropGroup) return;
    this.disposeCharacterGroup(this.introDropHero);
    const sharedCanopyMat = this.introDropCanopy?.material;
    this.introDropGroup.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry && m.geometry !== _sharedCanopyGeo) {
        m.geometry.dispose();
      }
      const mat = m.material;
      if (Array.isArray(mat)) {
        mat.forEach((entry) => {
          if (entry !== sharedCanopyMat) entry.dispose();
        });
      } else if (mat && mat !== sharedCanopyMat) {
        mat.dispose();
      }
    });
    this.scene.remove(this.introDropGroup);
    this.introDropGroup = null;
    this.introDropPlane = null;
    this.introDropHero = null;
    this.introDropCanopy = null;
    this.introDropWind = null;
    this.introDropWindMat = null;
  }

  private stepIntroDrop(dt: number): void {
    this.introDropTime += dt;
    const dur = Math.max(0.5, this.introDropDuration);
    const u = Math.min(1, this.introDropTime / dur);
    const t = this.introDropTime;

    const jet = this.introDropPlane;
    const jetZ = 42 - t * 48;
    if (jet) {
      jet.position.set(Math.sin(t * 1.1) * 1.2, 114 + Math.sin(t * 1.8) * 0.45, jetZ);
      jet.rotation.z = Math.sin(t * 1.7) * 0.085;
      jet.props.forEach((p) => {
        p.rotation.z += dt * 48;
      });
    }

    // Hero jumps off the Bat-Jet rear ramp at u >= 0.25
    const hero = this.introDropHero;
    const canopy = this.introDropCanopy;
    let heroY = 112.5;
    let heroZ = jetZ + 2.5;
    let heroX = 0;

    if (u < 0.25) {
      if (hero) hero.visible = false;
    } else {
      const du = (u - 0.25) / 0.75; // 0..1 dive progress
      const smoothDive = du * du * (3 - 2 * du);
      heroX = Math.sin(du * Math.PI * 1.1) * 2.2;
      heroY = 112.5 - smoothDive * 86;
      heroZ = (42 - dur * 0.25 * 48) - du * 42;

      if (hero) {
        hero.visible = true;
        hero.position.set(heroX, heroY, heroZ);
        if (u < 0.65) {
          // Belly-down spread-eagle skydive pose
          hero.rotation.set(-1.42 + Math.sin(t * 6) * 0.04, Math.PI, Math.sin(t * 3.5) * 0.10);
          this.animateCharacterWalk(hero, false, t * 14, 0.75, false, false, { dt, air: true, freefall: true, vy: -30 });
          if (canopy) canopy.visible = false;
        } else {
          // Chute deploys smoothly
          const cu = Math.min(1, (u - 0.65) / 0.14);
          const cs = 1 - Math.pow(1 - cu, 3);
          hero.rotation.set(THREE.MathUtils.damp(hero.rotation.x, -0.14, 10, dt), Math.PI, 0);
          if (canopy) {
            canopy.visible = true;
            canopy.scale.set(cs, cs, cs);
          }
        }
      }
    }

    // 3-Act Smooth Camera Choreography
    let targetFov = 76;
    let bankRad = 0;
    if (u < 0.28) {
      // Act I: Wide distant cinematic sweep framing the ENTIRE UE5 transport aircraft (wingtip to wingtip)
      const a = u / 0.28;
      const sa = a * a * (3 - 2 * a);
      _vIntroCamPos.set(
        THREE.MathUtils.lerp(42.0, 16.5, sa),
        THREE.MathUtils.lerp(127.5, 121.0, sa),
        jetZ + THREE.MathUtils.lerp(44.0, 32.0, sa),
      );
      _vIntroLook.set(0, 114.6, jetZ - 1.5);
      targetFov = THREE.MathUtils.lerp(66, 72, sa);
      bankRad = -0.04 * (1 - sa);
    } else if (u < 0.70) {
      // Act II: Freefall dive from plane ramp through cloud layer
      const a = (u - 0.28) / 0.42;
      const sa = a * a * (3 - 2 * a);
      const spiralX = Math.sin(a * Math.PI * 1.15) * 3.6;
      _vIntroCamPos.set(
        heroX + spiralX * (1 - a * 0.35),
        heroY + THREE.MathUtils.lerp(3.2, 6.2, sa),
        heroZ + THREE.MathUtils.lerp(5.2, 7.6, sa),
      );
      _vIntroLook.set(heroX, heroY - THREE.MathUtils.lerp(2.5, 9.5, sa), heroZ - 14);
      targetFov = 81 + Math.sin(a * Math.PI) * 11;
      bankRad = Math.sin(a * Math.PI) * 0.14;
    } else {
      // Act III: Chute deploy & pull-up horizon sweep into map/lobby arrival
      const a = (u - 0.70) / 0.30;
      const sa = a * a * (3 - 2 * a);
      _vIntroCamPos.set(
        heroX,
        heroY + THREE.MathUtils.lerp(6.2, 2.8, sa),
        heroZ + THREE.MathUtils.lerp(7.6, 6.4, sa),
      );
      _vIntroLook.set(heroX, heroY + THREE.MathUtils.lerp(-9.5, 0.8, sa), heroZ - 26);
      targetFov = THREE.MathUtils.lerp(82, 70, sa);
      bankRad = THREE.MathUtils.lerp(0.06, 0, sa);
    }

    _vIntroDampPos.lerp(_vIntroCamPos, 1 - Math.exp(-9 * dt));
    _vIntroDampLook.lerp(_vIntroLook, 1 - Math.exp(-11 * dt));
    this.camera.position.copy(_vIntroDampPos);
    _vIntroUp.set(Math.sin(bankRad), Math.cos(bankRad), 0);
    this.camera.up.copy(_vIntroUp);
    this.camera.lookAt(_vIntroDampLook);

    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
      this.camera.updateProjectionMatrix();
    }

    // Wind streaks rushing past during dive
    if (this.introDropWind && this.introDropWindMat) {
      this.introDropWind.position.copy(this.camera.position);
      const windIntensity = u >= 0.24 && u <= 0.78 ? Math.sin(((u - 0.24) / 0.54) * Math.PI) : 0;
      this.introDropWindMat.opacity = windIntensity * 0.42;
      const posAttr = this.introDropWind.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const speedY = 54 * dt;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] += speedY;
        arr[i + 4] += speedY;
        if (arr[i + 1] > 14) {
          arr[i + 1] -= 28;
          arr[i + 4] -= 28;
        }
      }
      posAttr.needsUpdate = true;
    }

    this.introDropUiTimer += dt;
    if (this.introDropUiTimer >= 0.05 || u >= 1) {
      this.introDropUiTimer = 0;
      const altitudeM = Math.max(0, Math.round(4200 * Math.pow(1 - u, 1.18)));
      const speedKmh = u < 0.25 ? 680 : u < 0.65 ? Math.round(215 + Math.sin((u - 0.25) * 7) * 28) : Math.round(62 + (1 - u) * 140);
      const stageLabel =
        u < 0.26
          ? 'Sobrevoo · Aeronave Tática'
          : u < 0.65
            ? 'Salto em Queda Livre'
            : 'Abrindo Paraquedas · Chegando ao Lobby';
      this.callbacks.onIntroDropProgress?.({
        progress: u,
        altitudeM,
        speedKmh,
        stageLabel,
      });
    }

    this.world.updateLod(
      this.camera.position.x,
      this.camera.position.z,
      this.getEffectiveWorldLodScale(),
      600,
      this.loadout.grassDensity ?? 2,
      this.loadout.q,
      this.forceWorldLod,
      this.camera,
      this.getMobileCullTier(),
    );
    this.forceWorldLod = false;

    if (u >= 1) {
      this.finishIntroDrop();
    }
  }

  private updateVehicleLights(lightsOn: boolean): void {
    for (const v of this.vehicles) {
      if (v.lightsOn === lightsOn) continue;
      v.lightsOn = lightsOn;
      for (const m of v.headlightMats) m.emissiveIntensity = lightsOn ? 2.4 : 0;
      for (const m of v.taillightMats) m.emissiveIntensity = lightsOn ? 1.8 : 0.15;
      for (const b of v.headlightBeams) b.visible = lightsOn && v.lodLevel === 0;
    }
  }

  public startMatch(squad: FriendItem[] = this.lobbySquad, onlineRoom?: OnlineMatchRoomInfo | null): boolean {
    if (this.introDropActive) {
      this.introDropActive = false;
      this.disposeIntroDropGroup();
      if (this.world?.worldGroup) {
        this.world.worldGroup.add(this.world.skyDome);
      }
    }

    try {
      this.lobbySquad = squad.slice(0, 3);
      this.clearDynamic();
      this.setLobbyVisibility(false);
      this.sound.setLobbyMusic(false);
      this.sound.setAmbience(true);
      this.sound.playCodmMatchStart();

      this.activeRoomId = onlineRoom?.roomId || null;
      this.localTeamId =
        onlineRoom?.localTeamId ||
        (this.lobbySquad.length > 0
          ? `sq_${[this.loadout.nick || 'Eu', ...this.lobbySquad.map((f) => f.id)].sort().join('_')}`
          : 'solo');
      this.lastMpStateAt = 0;
      this.forceWorldLod = true;

      this.currentHour = this.loadout.tm === 5 ? 8 : (TIME_PRESETS[this.loadout.tm] ?? TIME_PRESETS[0])[1];
      this.applyTimeAndWeather();

      this.kills = 0;
      this.headshots = 0;
      this.damageDealt = 0;
      this.matchTime = 0;
      this.matchTokens = 250;
      this.vendingOpen = false;
      this.activeVendingMachine = null;
      this.nearbyVendingMachine = null;
      this.jumpPadAirTimer = 0;
      this.jumpPadCooldown = 0;
      this.jumpPadVx = 0;
      this.jumpPadVz = 0;
      this.tokenSurvivalTick = 0;
      this.dropTimer = 55;
      this.dropIdCounter = 1;
      this.deathLootIdCounter = 10000;
      this.inspectingDrop = null;
      this.inspectingDeathBox = null;
      this.nextDangerAt = 300;
      this.dangerWarningLeft = 0;
      this.dangerActiveLeft = 0;
      this.dangerShellTimer = 0;
      this.paused = false;
      this.fireHeld = false;
      this.hitMarker = 'none';
      this.damageFlash = 0;
      this.bannerMessage = '';
      this.spectating = false;
      this.spectateTargetIdx = 0;
      this.spectateYaw = 0.35;
      this.spectatePitch = -0.22;
      this.spectateLikedIds.clear();
      this.pendingMatchSummary = null;
      this.spectateAutoFinishTimer = 0;
      this.spectatorsCount = 0;
      this.matchLikes = 0;
      this.botLikeTimer = 14;
      const activeMapId = normalizeMapId(this.loadout.mapId);
      this.trainingMode = this.loadout.gameFormat === 'training';
      const isClash = !this.trainingMode && (isClashFormat(this.loadout.gameFormat) || isClashMapId(activeMapId));
      this.clashActive = isClash;
      this.slideTimer = 0;
      this.slideCooldown = 0;
      this.vaultTimer = 0;
      this.flashBlindAlpha = 0;
      this.lastKillcamRecap = null;
      this.reviveProgress = 0;
      this.reviverName = undefined;
      this.dynamicDayTick = 0;
      this.playerVestMax = 0;
      const customMaxHp = this.activeCustomRules?.maxHp ?? 100;
      if (this.loadout.gyroMode && this.loadout.gyroMode !== 'off') {
        this.gyro.start();
      } else {
        this.gyro.stop();
      }
      if (!this.trainingMode && (this.activeCustomRules?.dynamicDayNight ?? this.loadout.dynamicTimeOfDay !== false) && this.loadout.tm === 0) {
        this.currentHour = 15.8;
        this.applyTimeAndWeather();
      }
      this.clashFormat =
        this.loadout.gameFormat === 'clash1v1'
          ? 'clash1v1'
          : this.loadout.gameFormat === 'clash2v2'
            ? 'clash2v2'
            : 'clash4v4';
      this.clashTeamSize = getClashTeamSize(this.clashFormat);
      this.clashRound = 1;
      this.clashWinsA = 0;
      this.clashWinsB = 0;
      this.clashCash = this.clashFormat === 'clash1v1' ? 1200 : 800;
      this.clashShopOpen = false;
      this.clashPhase = 'buy';
      this.clashPhaseTimer = this.clashFormat === 'clash1v1' ? 8 : 12;
      this.killBannerTimer = 0;
      this.killBannerGoldenSkull = false;
      this.killBannerSkinName = '';
      this.cancelIceWallPreview();

      if (this.world.mapId !== activeMapId) {
        this.rebuildWorld(activeMapId);
      }
      this.world.worldGroup.visible = true;
      delete this.world.worldGroup.userData._lv;
      const half = this.world.halfSize;

    for (const door of this.world.doors) {
      door.open = false;
      door.anim = 0;
      door.collider.disabled = false;
      door.pivot.rotation.y = 0;
      door.pivot.updateMatrix();
      if (door.pivotRight) {
        door.pivotRight.rotation.y = 0;
        door.pivotRight.updateMatrix();
      }
    }
    this.world.resetAllGlassWindows();
    this.world.resetAllBreakableCrates();
    this.weaponHeat = 0;
    this.peekDir = 0;
    this.peekBlend = 0;
    this.breathStamina = 1.0;
    this.breathHolding = false;
    this.breathExhausted = false;
    this.streakMessage = '';
    this.gunfirePings = [];
    this.allyPingCooldown = 4;
    this.lastAppliedGunState = '';
    this.playerHasSilencer = this.trainingMode;
    this.playerSilencerActive = false;
    this.playerScopeVariant = isClash || this.trainingMode ? 1 : 0;
    this.unlockedScopes = isClash || this.trainingMode ? [0, 1, 2, 3, 4, 5] : [0];
    this.playerStockLevel = isClash || this.trainingMode ? 2 : 0;
    this.playerMagLevel = isClash || this.trainingMode ? 2 : 0;

    const playerLook = resolveLook(this.loadout);
    const hr = this.loadout.hr ? HEROES[this.loadout.hr - 1] : null;
    const isRankedMatch = this.loadout.matchMode === 'ranked';

    if (this.trainingMode) {
      this.plane = null;
      this.planeMesh = null;
      const px0 = 0;
      const pz0 = 42;
      const py0 = this.world.surfaceHeight(px0, pz0, 4);
      const pGroup = buildCharacter(playerLook);
      pGroup.position.set(px0, py0, pz0);
      pGroup.gun.visible = true;
      pGroup.visible = true;
      this.scene.add(pGroup);
      this.dynamicObjs.push(pGroup);

      const fullReserve = emptyAmmoReserve();
      for (const cal of AMMO_CALIBERS) fullReserve[cal] = 999;

      this.player = {
        g: pGroup,
        bot: false,
        team: 0,
        botKills: 0,
        heroLabel: hr?.n || '',
        n: this.loadout.nick || BASE_CHARACTERS[this.loadout.sel]?.n || 'Você',
        x: px0,
        y: py0,
        z: pz0,
        yaw: 0,
        pitch: 0,
        hp: customMaxHp,
        maxHp: customMaxHp,
        cd: 0,
        dt: 0,
        vy: 0,
        veh: null,
        zip: null,
        hid: false,
        hh: 2.1,
        hit: 0,
        w: -1,
        am: WEAPONS.map(() => 0),
        rs: WEAPONS.map(() => 0),
        lo: [-1, -1, -1],
        gr: 9,
        smokeGr: 9,
        flashGr: 9,
        molotovGr: 9,
        med: 9,
        ar: 100,
        ads: 0,
        cr: 0,
        rl: 0,
        hl: 0,
        fh: 0,
        L: false,
        air: 0,
        ic: 99,
        icd: -9,
        spd: hr?.spd || 1,
        regen: 10,
        ux: 0,
        uz: 0,
        apt: 0,
        fgo: 0,
        ls: -9,
        zb: 0,
        hb: 0,
        pe: 0,
        fs: 0,
        kt: -9,
        ks: 0,
        kt2: -99,
        kick: 0,
        nw: null,
        nd: null,
        nDeathLoot: null,
        nDoor: null,
        backpackLevel: 5,
        dir: 0,
        strafeSign: 1,
        strafeTimer: 1,
        jumpTime: 99,
        landTargetX: 0,
        landTargetZ: 0,
        ammoReserve: fullReserve,
        wasAir: false,
        landSquash: 0,
        lootAnim: 0,
        equipAnim: 0,
      };
      this.setHeroBodyYawImmediate(this.player.yaw);
      this.playerPrevYaw = this.player.yaw;
      this.player.g.quaternion.copy(this.playerBodyQuat);
      this.playerTurnRate = 0;
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this.playerPivotBlend = 0;
      this.playerPivotDir = 0;
      this.playerAnimFwd = 0;
      this.playerAnimStrafe = 0;
      this.playerAnimSpeed = 0;
      this.giveActorWeapon(this.player, 1, true);
      this.giveActorWeapon(this.player, 2, false);
      this.giveActorWeapon(this.player, 3, false);

      this.actors = [this.player];
      this.cameraMode = 1;
      this.zoneCenter = { x: 0, z: 0 };
      this.zoneRadius = half * 2;
      this.combatUpgrades.setupTrainingRange(px0, pz0, (tx, tz) => this.world.groundHeight(tx, tz));
      this.inMatch = true;
      this.prewarmMatchShaders();
      this.setBanner('🎯 Ilha de Treinamento Livre — Troque de arma a qualquer momento e treine seu capa!');
      this.emitHud();
      return true;
    }

    if (isClash) {
      this.plane = null;
      this.planeMesh = null;
      const arenaInfo = this.resolveClashRoundArena(1);
      const spawnA = arenaInfo.spawnA;
      const spawnB = arenaInfo.spawnB;

      const [px0, pyHint0, pz0] = spawnA[0];
      const py0 = this.world.surfaceHeight(px0, pz0, pyHint0 + 1.5);
      const pGroup = buildCharacter(playerLook);
      pGroup.position.set(px0, py0, pz0);
      pGroup.gun.visible = true;
      pGroup.visible = true;
      this.scene.add(pGroup);
      this.dynamicObjs.push(pGroup);

      this.player = {
        g: pGroup,
        bot: false,
        team: 0,
        botKills: 0,
        heroLabel: hr?.n || '',
        n: this.loadout.nick || BASE_CHARACTERS[this.loadout.sel]?.n || 'Você',
        x: px0,
        y: py0,
        z: pz0,
        yaw: this.localTeamId === 'clash_b' ? Math.PI : 0,
        pitch: 0,
        hp: customMaxHp,
        maxHp: customMaxHp,
        cd: 0,
        dt: 0,
        vy: 0,
        veh: null,
        zip: null,
        hid: false,
        hh: 2.1,
        hit: 0,
        w: -1,
        am: WEAPONS.map(() => 0),
        rs: WEAPONS.map(() => 0),
        lo: [-1, -1, -1],
        gr: 1,
        smokeGr: 1,
        flashGr: 2,
        molotovGr: 2,
        med: 1,
        ar: hr?.arm || 0,
        ads: 0,
        cr: 0,
        rl: 0,
        hl: 0,
        fh: 0,
        L: false,
        air: 0,
        ic: this.activeCustomRules?.infiniteGloo ? 99 : this.clashFormat === 'clash1v1' ? 5 : 1 + (hr?.ice || 0),
        icd: -9,
        spd: hr?.spd || 1,
        regen: hr?.regen || 0,
        ux: 0,
        uz: 0,
        apt: 0,
        fgo: 0,
        ls: -9,
        zb: 0,
        hb: 0,
        pe: 0,
        fs: 0,
        kt: -9,
        ks: 0,
        kt2: -99,
        kick: 0,
        nw: null,
        nd: null,
        nDeathLoot: null,
        nDoor: null,
        backpackLevel: 2,
        dir: 0,
        strafeSign: 1,
        strafeTimer: 1,
        jumpTime: 99,
        landTargetX: 0,
        landTargetZ: 0,
        ammoReserve: emptyAmmoReserve(),
        wasAir: false,
        landSquash: 0,
        lootAnim: 0,
        equipAnim: 0,
      };
      this.setHeroBodyYawImmediate(this.player.yaw);
      this.playerPrevYaw = this.player.yaw;
      this.player.g.quaternion.copy(this.playerBodyQuat);
      this.playerTurnRate = 0;
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this.playerPivotBlend = 0;
      this.playerPivotDir = 0;
      this.playerAnimFwd = 0;
      this.playerAnimStrafe = 0;
      this.playerAnimSpeed = 0;
      this.giveActorWeapon(this.player, 4, true);

      this.actors = [this.player];
      this.cameraMode = 1;

      const remotePlayers = onlineRoom?.players || [];
      for (const rp of remotePlayers) {
        this.upsertRemotePlayer(rp);
      }

      // Fill Team A up to clashTeamSize (2 for 2v2, 4 for 4v4)
      const teamTargetSize = this.clashTeamSize;
      const totalClashCap = teamTargetSize * 2;
      const shuffledNames = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
      let nameCursor = 0;
      const localNpcSquad = this.lobbySquad.filter(
        (f) => !f.isReal && !remotePlayers.some((rp) => rp.playerId === f.playerId),
      );
      let allySlot = 1;
      for (const friend of localNpcSquad) {
        if (this.actors.filter((a) => a.team === 0).length >= teamTargetSize) break;
        const [ax, ayHint, az] = spawnA[allySlot % spawnA.length];
        allySlot++;
        const ay = this.world.surfaceHeight(ax, az, ayHint + 1.5);
        const allyLook = resolveFriendLook(friend);
        const ag = buildCharacter(allyLook);
        ag.position.set(ax, ay, az);
        const markerSlotIdx = Math.max(0, allySlot - 2);
        const marker = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.16, 0),
          new THREE.MeshBasicMaterial({ color: SQUAD_SLOT_COLORS_HEX[markerSlotIdx % SQUAD_SLOT_COLORS_HEX.length] }),
        );
        marker.position.y = 2.42;
        ag.add(marker);
        this.scene.add(ag);
        this.dynamicObjs.push(ag);
        const fHero = friend.hr ? HEROES[friend.hr - 1] : null;
        this.actors.push({
          g: ag,
          bot: true,
          team: 0,
          friendId: friend.id,
          botKills: 0,
          heroLabel: fHero?.n || '',
          remoteHasElitePass: Boolean(friend.hasElitePass),
          remoteVerified: Boolean(friend.verified),
          marker,
          n: friend.nick,
          x: ax,
          y: ay,
          z: az,
          yaw: 0,
          pitch: 0,
          hp: 100,
          cd: rnd(0.2, 0.7),
          dt: rnd(0.5, 2.0),
          vy: 0,
          veh: null,
          zip: null,
          hid: false,
          hh: 2.1,
          hit: 0,
          w: 4,
          am: WEAPONS[4].mag,
          rs: [],
          lo: [-1, 4, -1],
          gr: 0,
          smokeGr: 0,
          med: 1,
          ar: fHero?.arm || 35,
          ads: 0,
          cr: 0,
          rl: 0,
          hl: 0,
          fh: 0,
          L: false,
          air: 0,
          ic: 1,
          icd: 0,
          spd: fHero?.spd || 1,
          regen: fHero?.regen || 0,
          ux: 0,
          uz: 0,
          apt: 0,
          fgo: 0,
          ls: -9,
          zb: 0,
          hb: 0,
          pe: 0,
          fs: 0,
          kt: 0,
          ks: 0,
          kt2: 0,
          kick: 0,
          nw: null,
          nd: null,
          nDeathLoot: null,
          nDoor: null,
          backpackLevel: 2,
          dir: 0,
          strafeSign: Math.random() < 0.5 ? 1 : -1,
          strafeTimer: rnd(0.8, 1.8),
          jumpTime: 99,
          landTargetX: 0,
          landTargetZ: 0,
          ammoReserve: emptyAmmoReserve(),
        });
      }
      while (this.actors.filter((a) => a.team === 0).length < teamTargetSize) {
        const [ax, ayHint, az] = spawnA[allySlot % spawnA.length];
        allySlot++;
        const ay = this.world.surfaceHeight(ax, az, ayHint + 1.5);
        const allyHero = HEROES[(Math.random() * HEROES.length) | 0];
        const allyLook: CharacterLook = {
          ...BASE_CHARACTERS[(Math.random() * 4) | 0],
          ...allyHero,
        };
        const ag = buildCharacter(allyLook);
        ag.position.set(ax, ay, az);
        const markerSlotIdx = Math.max(0, allySlot - 2);
        const marker = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.16, 0),
          new THREE.MeshBasicMaterial({ color: SQUAD_SLOT_COLORS_HEX[markerSlotIdx % SQUAD_SLOT_COLORS_HEX.length] }),
        );
        marker.position.y = 2.42;
        ag.add(marker);
        this.scene.add(ag);
        this.dynamicObjs.push(ag);
        this.actors.push({
          g: ag,
          bot: true,
          team: 0,
          botKills: 0,
          heroLabel: allyHero?.n || '',
          remoteHasElitePass: Math.random() < 0.25,
          marker,
          n: shuffledNames[nameCursor++ % shuffledNames.length],
          x: ax,
          y: ay,
          z: az,
          yaw: 0,
          pitch: 0,
          hp: 100,
          cd: rnd(0.2, 0.7),
          dt: rnd(0.5, 2.0),
          vy: 0,
          veh: null,
          zip: null,
          hid: false,
          hh: 2.1,
          hit: 0,
          w: 4,
          am: WEAPONS[4].mag,
          rs: [],
          lo: [-1, 4, -1],
          gr: 0,
          smokeGr: 0,
          med: 1,
          ar: allyHero?.arm || 30,
          ads: 0,
          cr: 0,
          rl: 0,
          hl: 0,
          fh: 0,
          L: false,
          air: 0,
          ic: 1,
          icd: 0,
          spd: allyHero?.spd || 1,
          regen: allyHero?.regen || 0,
          ux: 0,
          uz: 0,
          apt: 0,
          fgo: 0,
          ls: -9,
          zb: 0,
          hb: 0,
          pe: 0,
          fs: 0,
          kt: 0,
          ks: 0,
          kt2: 0,
          kick: 0,
          nw: null,
          nd: null,
          nDeathLoot: null,
          nDoor: null,
          backpackLevel: 2,
          dir: 0,
          strafeSign: Math.random() < 0.5 ? 1 : -1,
          strafeTimer: rnd(0.8, 1.8),
          jumpTime: 99,
          landTargetX: 0,
          landTargetZ: 0,
          ammoReserve: emptyAmmoReserve(),
        });
      }

      // Fill Team B (teamTargetSize enemy bots on team = 1)
      let enemySlot = 0;
      while (this.actors.filter((a) => a.team !== 0).length < teamTargetSize && this.actors.length < totalClashCap) {
        const [ex, eyHint, ez] = spawnB[enemySlot % spawnB.length];
        enemySlot++;
        const ey = this.world.surfaceHeight(ex, ez, eyHint + 1.5);
        const enemyHero = HEROES[(Math.random() * HEROES.length) | 0];
        const enemyLook: CharacterLook = {
          ...BASE_CHARACTERS[(Math.random() * 4) | 0],
          ...enemyHero,
        };
        const eg = buildCharacter(enemyLook);
        eg.position.set(ex, ey, ez);
        this.scene.add(eg);
        this.dynamicObjs.push(eg);
        this.actors.push({
          g: eg,
          bot: true,
          team: 1,
          botKills: 0,
          heroLabel: enemyHero?.n || '',
          remoteHasElitePass: Math.random() < 0.3,
          n: shuffledNames[nameCursor++ % shuffledNames.length],
          x: ex,
          y: ey,
          z: ez,
          yaw: Math.PI,
          pitch: 0,
          hp: 100,
          cd: rnd(0.2, 0.7),
          dt: rnd(0.5, 2.0),
          vy: 0,
          veh: null,
          zip: null,
          hid: false,
          hh: 2.1,
          hit: 0,
          w: 4,
          am: WEAPONS[4].mag,
          rs: [],
          lo: [-1, 4, -1],
          gr: 1,
          smokeGr: 0,
          med: 1,
          ar: 0,
          ads: 0,
          cr: 0,
          rl: 0,
          hl: 0,
          fh: 0,
          L: false,
          air: 0,
          ic: 1,
          icd: 0,
          spd: isRankedMatch ? rnd(1.04, 1.12) : 1,
          regen: enemyHero?.regen || 0,
          ux: 0,
          uz: 0,
          apt: 0,
          fgo: 0,
          ls: -9,
          zb: 0,
          hb: 0,
          pe: 0,
          fs: 0,
          kt: 0,
          ks: 0,
          kt2: 0,
          kick: 0,
          nw: null,
          nd: null,
          nDeathLoot: null,
          nDoor: null,
          backpackLevel: 2,
          dir: Math.PI,
          strafeSign: Math.random() < 0.5 ? 1 : -1,
          strafeTimer: rnd(0.6, 1.6),
          jumpTime: 99,
          landTargetX: 0,
          landTargetZ: 0,
          ammoReserve: emptyAmmoReserve(),
        });
      }

      this.zoneCenter = { x: arenaInfo.cx, z: arenaInfo.cz };
      this.zoneRadius = arenaInfo.radius;
      this.world.zoneMesh.scale.set(this.zoneRadius, 1, this.zoneRadius);
      this.world.zoneMesh.position.set(arenaInfo.cx, 45, arenaInfo.cz);
      this.world.zoneMesh.visible = true;
      this.lastShadowX = 1e9;
      this.lastShadowZ = 1e9;
      this.camera.fov = 70;
      this.camera.updateProjectionMatrix();
      this.inMatch = true;
      this.prewarmMatchShaders();
      try {
        const clashVoiceRoom =
          this.activeRoomId || `sala-global-${activeMapId}-${this.clashTeamSize === 2 ? 'clash2v2' : 'clash4v4'}-1`;
        this.voice.joinMatch(
          clashVoiceRoom,
          this.player.n,
          this.localTeamId,
          this.player.x,
          this.player.y,
          this.player.z,
          this.player.yaw,
        );
      } catch {
        // voice optional on restricted browsers
      }
      this.startClashRound(true);
      this.sendLocalMultiplayerState(true);
      this.emitHud();
      return true;
    }

    // High-altitude tactical aircraft trajectory so all 50 actors can glide far across the map
    const pa = typeof onlineRoom?.planeAngle === 'number' ? onlineRoom.planeAngle : rnd(0, 6.28);
    const dx = Math.cos(pa);
    const dz = Math.sin(pa);
    const off = typeof onlineRoom?.planeOffset === 'number' ? onlineRoom.planeOffset : rnd(-280, 280);
    this.planeMesh = buildPlane();
    this.scene.add(this.planeMesh);
    this.dynamicObjs.push(this.planeMesh);
    this.plane = {
      x: -dx * (half + 110) - dz * off,
      z: -dz * (half + 110) + dx * off,
      y: 310,
      dx,
      dz,
      yaw: Math.atan2(-dx, -dz),
      t: 0,
    };
    this.planeMesh.position.set(this.plane.x, this.plane.y, this.plane.z);
    this.planeMesh.rotation.y = this.plane.yaw;

    const pGroup = buildCharacter(playerLook);
    pGroup.position.set(this.plane.x, this.plane.y - 2, this.plane.z);
    pGroup.gun.visible = false;
    pGroup.visible = false;
    this.scene.add(pGroup);
    this.dynamicObjs.push(pGroup);

    this.player = {
      g: pGroup,
      bot: false,
      team: 0,
      botKills: 0,
      heroLabel: hr?.n || '',
      n: this.loadout.nick || BASE_CHARACTERS[this.loadout.sel]?.n || 'Você',
      x: this.plane.x,
      y: this.plane.y - 2,
      z: this.plane.z,
      yaw: this.plane.yaw,
      pitch: -0.26,
      hp: customMaxHp,
      maxHp: customMaxHp,
      cd: 0,
      dt: 0,
      vy: 0,
      veh: null,
      zip: null,
      hid: false,
      hh: 2.1,
      hit: 0,
      w: -1,
      am: WEAPONS.map(() => 0),
      rs: WEAPONS.map(() => 0),
      lo: [-1, -1, -1],
      gr: 1,
      smokeGr: 1,
      flashGr: 2,
      molotovGr: 2,
      med: 0,
      ar: hr?.arm || 0,
      ads: 0,
      cr: 0,
      rl: 0,
      hl: 0,
      fh: 0,
      L: false,
      air: 1,
      ic: this.activeCustomRules?.infiniteGloo ? 99 : 2 + (hr?.ice || 0),
      icd: -9,
      spd: hr?.spd || 1,
      regen: hr?.regen || 0,
      ux: 0,
      uz: 0,
      apt: 0,
      fgo: 0,
      ls: -9,
      zb: 0,
      hb: 0,
      pe: 0,
      fs: 0,
      kt: -9,
      ks: 0,
      kt2: -99,
      kick: 0,
      nw: null,
      nd: null,
      nDeathLoot: null,
      nDoor: null,
      backpackLevel: 0,
      dir: 0,
      strafeSign: 1,
      strafeTimer: 1,
      jumpTime: 36,
      landTargetX: 0,
      landTargetZ: 0,
      ammoReserve: emptyAmmoReserve(),
      wasAir: false,
      landSquash: 0,
      lootAnim: 0,
      equipAnim: 0,
    };
    this.setHeroBodyYawImmediate(this.player.yaw);
    this.playerPrevYaw = this.player.yaw;
    this.player.g.quaternion.copy(this.playerBodyQuat);
    this.playerTurnRate = 0;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerPivotBlend = 0;
    this.playerPivotDir = 0;
    this.playerAnimFwd = 0;
    this.playerAnimStrafe = 0;
    this.playerAnimSpeed = 0;

    this.playerAirSteerX = 0;
    this.playerAirSteerZ = 0;
    this.playerWindTrailTimer = 0;

    const pCanopy = buildParachuteRig(getParachuteMaterial(this.loadout.parachuteSkin));
    pCanopy.visible = false;
    this.player.g.add(pCanopy);
    this.player.canopy = pCanopy;

    this.actors = [this.player];
    this.cameraMode = 2;

    // Ground weapons + Caliber-Matched Ammo Boxes
    this.spawnGroundLoot();

    // Real Remote Players already present in the online room
    const remotePlayers = onlineRoom?.players || [];
    for (const rp of remotePlayers) {
      this.upsertRemotePlayer(rp);
    }

    // Allied NPC Squad Teammates (only for local offline/non-real squad entries)
    const localNpcSquad = this.lobbySquad.filter(
      (f) => !f.isReal && !remotePlayers.some((rp) => rp.playerId === f.playerId),
    );
    localNpcSquad.forEach((friend, idx) => {
      const allyLook = resolveFriendLook(friend);
      const ag = buildCharacter(allyLook);
      ag.position.set(this.plane!.x, this.plane!.y - 2, this.plane!.z);
      ag.gun.visible = false;
      ag.visible = false;

      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshBasicMaterial({ color: SQUAD_SLOT_COLORS_HEX[idx % SQUAD_SLOT_COLORS_HEX.length] }),
      );
      marker.position.y = 2.42;
      ag.add(marker);

      const allyCanopy = buildParachuteRig(_sharedAllyCanopyMat);
      allyCanopy.visible = false;
      ag.add(allyCanopy);

      this.scene.add(ag);
      this.dynamicObjs.push(ag);

      const fHero = friend.hr ? HEROES[friend.hr - 1] : null;
      this.actors.push({
        g: ag,
        bot: true,
        team: 0,
        friendId: friend.id,
        botKills: 0,
        heroLabel: fHero?.n || '',
        remoteHasElitePass: Boolean(friend.hasElitePass),
        remoteVerified: Boolean(friend.verified),
        marker,
        canopy: allyCanopy,
        n: friend.nick,
        x: this.plane!.x,
        y: this.plane!.y - 2,
        z: this.plane!.z,
        yaw: this.plane!.yaw,
        pitch: 0,
        hp: 100,
        cd: rnd(0.2, 0.8),
        dt: rnd(0.5, 2.5),
        vy: 0,
        veh: null,
        zip: null,
        hid: false,
        hh: 2.1,
        hit: 0,
        w: -1,
        am: 0,
        rs: [],
        lo: [-1, -1, -1],
        gr: 0,
        smokeGr: 0,
        med: 0,
        ar: fHero?.arm || 35,
        ads: 0,
        cr: 0,
        rl: 0,
        hl: 0,
        fh: 0,
        L: false,
        air: 1,
        ic: 0,
        icd: 0,
        spd: fHero?.spd || 1,
        regen: fHero?.regen || 0,
        ux: (idx - 1) * 8,
        uz: 0,
        apt: 0,
        fgo: 0,
        ls: -9,
        zb: 0,
        hb: 0,
        pe: 0,
        fs: 0,
        kt: 0,
        ks: 0,
        kt2: 0,
        kick: 0,
        nw: null,
        nd: null,
        nDeathLoot: null,
        nDoor: null,
        backpackLevel: 1,
        dir: rnd(0, 6.28),
        strafeSign: Math.random() < 0.5 ? 1 : -1,
        strafeTimer: rnd(1, 2.5),
        jumpTime: 18 + idx * 0.4,
        landTargetX: (idx - 1) * 18,
        landTargetZ: (idx % 2 ? 1 : -1) * 16,
        ammoReserve: emptyAmmoReserve(),
      });
    });

    // Enemy AI Bots (total 50 players) — drop from high-altitude aircraft & scatter to loot houses across the whole map
    const existingCount = this.actors.length;
    const enemyCount = Math.max(0, TOTAL_MATCH_PLAYERS - existingCount);
    const shuffledNames = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
    const houseTargets: { x: number; z: number }[] = [];
    for (let hi = 0; hi < this.world.houses.length; hi++) {
      const h = this.world.houses[hi];
      const isHouse = !h[4] || h[4] === 3;
      if (isHouse && h[2] - h[0] >= 10) {
        // Place landing spot right near the house front door / courtyard so bots enter & loot houses directly
        houseTargets.push({
          x: (h[0] + h[2]) * 0.5 + rnd(-4, 4),
          z: h[3] + 3.2 + rnd(-1.5, 3.5),
        });
      }
    }
    for (let pi = 0; pi < this.world.pois.length; pi++) {
      const poi = this.world.pois[pi];
      houseTargets.push({ x: poi.x + rnd(-22, 22), z: poi.z + rnd(-22, 22) });
    }
    for (let si = houseTargets.length - 1; si > 0; si--) {
      const j = (Math.random() * (si + 1)) | 0;
      const tmp = houseTargets[si];
      houseTargets[si] = houseTargets[j];
      houseTargets[j] = tmp;
    }

    const allowBotGlb = !this.isSoftwareGl;
    // Deal a shuffled full deck of ALL 29 HEROES so every bot wears its own authentic 3D hero skin & tint!
    const shuffledHeroes = HEROES.slice();
    for (let hi = shuffledHeroes.length - 1; hi > 0; hi--) {
      const hj = (Math.random() * (hi + 1)) | 0;
      const tmpH = shuffledHeroes[hi];
      shuffledHeroes[hi] = shuffledHeroes[hj];
      shuffledHeroes[hj] = tmpH;
    }
    const fallbackGlb = '/models/heroes/lobo_alfa.glb?v=human2026';
    for (let i = 0; i < enemyCount; i++) {
      const botHero = shuffledHeroes[i % shuffledHeroes.length];
      const botName = shuffledNames[i % shuffledNames.length] + (i >= shuffledNames.length ? ' II' : '');
      const useBotGlb = allowBotGlb ? (botHero?.glbModel || fallbackGlb) : undefined;
      const botLook: CharacterLook = {
        ...BASE_CHARACTERS[i % BASE_CHARACTERS.length],
        ...botHero,
        glbModel: useBotGlb,
        playerNick: botName,
        disableShadowCast: true,
      };
      const bg = buildCharacter(botLook);
      bg.position.set(this.plane.x, this.plane.y - 2, this.plane.z);
      bg.gun.visible = false;
      bg.visible = false;

      const botCanopy = buildParachuteRig(
        getParachuteMaterial(Math.floor(Math.random() * PARACHUTE_SKINS.length)),
      );
      botCanopy.visible = false;
      bg.add(botCanopy);

      this.scene.add(bg);
      this.dynamicObjs.push(bg);

      const ht = houseTargets.length > 0
        ? houseTargets[i % houseTargets.length]
        : { x: rnd(-half + 70, half - 70), z: rnd(-half + 70, half - 70) };
      const targetX = Math.max(18 - half, Math.min(half - 18, ht.x + rnd(-6, 6)));
      const targetZ = Math.max(18 - half, Math.min(half - 18, ht.z + rnd(-6, 6)));
      const projPlaneT = ((targetX - this.plane.x) * dx + (targetZ - this.plane.z) * dz) / 48;
      const jt = Math.max(1.2, Math.min(34, projPlaneT - 1.6 + rnd(-0.9, 0.9)));

      const botBp = (Math.random() < 0.25 ? 0 : 1 + Math.min(4, (Math.random() * 5) | 0)) as BackpackLevel;
      const botReserve = emptyAmmoReserve();
      botReserve['5.56mm'] = 30 + ((Math.random() * 60) | 0);
      botReserve['7.62mm'] = Math.random() < 0.5 ? 30 + ((Math.random() * 45) | 0) : 0;
      botReserve['9mm'] = Math.random() < 0.5 ? 35 + ((Math.random() * 40) | 0) : 0;
      botReserve['12 ga'] = Math.random() < 0.35 ? 12 : 0;
      botReserve['.338'] = Math.random() < 0.2 ? 10 : 0;
      this.actors.push({
        g: bg,
        bot: true,
        team: i + 1,
        botKills: 0,
        heroLabel: botHero?.n || '',
        remoteHasElitePass: Math.random() < 0.28,
        canopy: botCanopy,
        n: botName,
        x: this.plane.x,
        y: this.plane.y - 2,
        z: this.plane.z,
        yaw: this.plane.yaw,
        pitch: 0,
        hp: 100,
        cd: rnd(0.2, 1.2),
        dt: rnd(0.5, 3),
        vy: 0,
        veh: null,
        zip: null,
        hid: false,
        hh: 2.1,
        hit: 0,
        w: -1,
        am: 0,
        rs: [],
        lo: [-1, -1, -1],
        gr: Math.random() < 0.55 ? 1 + ((Math.random() * 2) | 0) : 0,
        smokeGr: Math.random() < 0.45 ? 1 : 0,
        med: 1 + ((Math.random() * 2) | 0),
        ar: isRankedMatch ? (Math.random() < 0.55 ? 45 : 20) : (Math.random() < 0.28 ? 35 : 0),
        ads: 0,
        cr: 0,
        rl: 0,
        hl: 0,
        fh: 0,
        L: false,
        air: 1,
        ic: Math.random() < 0.65 ? 1 + ((Math.random() * 2) | 0) : 0,
        icd: 0,
        spd: isRankedMatch ? rnd(1.03, 1.12) : 1,
        regen: 0,
        ux: 0,
        uz: 0,
        apt: 0,
        fgo: 0,
        ls: -9,
        zb: 0,
        hb: 0,
        pe: 0,
        fs: 0,
        kt: 0,
        ks: 0,
        kt2: 0,
        kick: 0,
        nw: null,
        nd: null,
        nDeathLoot: null,
        nDoor: null,
        backpackLevel: botBp,
        dir: rnd(0, 6.28),
        strafeSign: Math.random() < 0.5 ? 1 : -1,
        strafeTimer: rnd(1, 2.5),
        jumpTime: jt,
        landTargetX: targetX,
        landTargetZ: targetZ,
        ammoReserve: botReserve,
      });
    }

    // Vehicles: All Helicopters stationed at the Military Air Base + Army Cars & Motorcycles on roads
    const addVeh = (car: 0 | 1 | 2, x: number, z: number, yaw: number) => {
      const v = buildVehicle(car, x, z, yaw);
      v.y = this.world.groundHeight(x, z);
      v.g.position.y = v.y;
      this.scene.add(v.g);
      this.dynamicObjs.push(v.g);
      this.vehicles.push(v);
    };
    // Station all 4 Brazilian Army helicopters on the Air Base helipads
    this.world.airBase.helipads.forEach(([hx, hz], idx) => {
      addVeh(2, hx, hz, idx % 2 === 0 ? -Math.PI / 2 : -Math.PI / 2 + 0.15);
    });
    // 2 Brazilian Army patrol cars near the Air Base main gate (or dry road/POI on A Ilha)
    if (this.world.mapId === 'a_ilha' && this.world.aIlhaData) {
      const roadCars: [number, number, number][] = [];
      for (const rd of this.world.aIlhaData.roads) {
        for (let k = 8; k < rd.nodes.length - 8; k += 18) {
          const n = rd.nodes[k];
          const nx = rd.nodes[Math.min(rd.nodes.length - 1, k + 1)];
          if (!n.isBridge && n.y > this.world.waterLevel + 0.65 && this.world.isFreeGround(n.x, n.z, 2.8)) {
            const yaw = Math.atan2(nx.x - n.x, nx.z - n.z);
            roadCars.push([n.x, n.z, yaw]);
          }
        }
      }
      for (let i = 0; i < Math.min(14, roadCars.length); i++) {
        const pick = roadCars[Math.floor((i * roadCars.length) / Math.min(14, roadCars.length))];
        addVeh(1, pick[0], pick[1], pick[2]);
      }
      for (let i = 0; i < Math.min(8, roadCars.length); i++) {
        const idx = (Math.floor((i * roadCars.length) / Math.min(8, roadCars.length)) + 3) % roadCars.length;
        const pick = roadCars[idx];
        addVeh(0, pick[0] + 2.2, pick[1] + 2.2, pick[2]);
      }
    } else {
      addVeh(1, 174, -292, Math.PI);
      addVeh(1, 174, -268, 0);
      for (let i = 0; i < 12; i++) {
        let placed = false;
        for (let attempt = 0; attempt < 8 && !placed; attempt++) {
          const k = (rnd(-4, 4) | 0) * 56;
          const vx = rnd(-half + 35, half - 35);
          const vz = k + (i % 2 ? 2.8 : -2.8);
          if (this.world.isFreeGround(vx, vz, 2.8)) {
            addVeh(1, vx, vz, 1.57);
            placed = true;
          }
        }
      }
      for (let i = 0; i < 7; i++) {
        let placed = false;
        for (let attempt = 0; attempt < 8 && !placed; attempt++) {
          const k = (rnd(-4, 4) | 0) * 56;
          const vx = k + (i % 2 ? 2.8 : -2.8);
          const vz = rnd(-half + 35, half - 35);
          if (this.world.isFreeGround(vx, vz, 2.4)) {
            addVeh(0, vx, vz, 0);
            placed = true;
          }
        }
      }
    }
    this.updateVehicleLights(this.currentNight > 0.25);

    // Supply Crates (Medkits, Ammo+Ice, Armor, Grenades) placed STRICTLY inside houses, favelas, warehouses & on walkable lajes!
    const crateColors = [0x43a047, 0xfdd835, 0x1e88e5, 0x37474f];
    const crateMats = crateColors.map((col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.44, metalness: 0.24 }));
    const crateSpots: [number, number, number][] = [
      ...(this.world.indoorLootSpots || []),
      ...(this.world.lajeLootSpots || []),
    ];
    for (let i = crateSpots.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const tmp = crateSpots[i];
      crateSpots[i] = crateSpots[j];
      crateSpots[j] = tmp;
    }
    const crateCounts = [34, 34, 24, 18];
    let crateCursor = 0;
    crateCounts.forEach((count, t) => {
      for (let i = 0; i < count && crateSpots.length > 0; i++) {
        const spot = crateSpots[crateCursor % crateSpots.length];
        crateCursor++;
        const x = spot[0] + rnd(-1.15, 1.15);
        const y = spot[1] + 0.52;
        const z = spot[2] + rnd(-1.15, 1.15);
        const m = new THREE.Mesh(_sharedCrateGeo, crateMats[t]);
        m.position.set(x, y, z);
        m.castShadow = false;
        this.scene.add(m);
        this.dynamicObjs.push(m);
        this.crates.push({ m, x, z, t });
      }
    });

    if (typeof onlineRoom?.zoneSeed === 'number') {
      this.zoneCenter = {
        x: Math.sin(onlineRoom.zoneSeed) * 210,
        z: Math.cos(onlineRoom.zoneSeed * 1.37) * 210,
      };
    } else {
      this.zoneCenter = { x: rnd(-240, 240), z: rnd(-240, 240) };
    }
    if (this.world.mapId === 'a_ilha' && this.world.aIlhaData) {
      if (this.world.groundHeight(this.zoneCenter.x, this.zoneCenter.z) < this.world.waterLevel + 0.9) {
        const dryPois = this.world.aIlhaData.pois.filter(
          (pt) => pt.major && this.world.groundHeight(pt.wx, pt.wz) > this.world.waterLevel + 1.0,
        );
        if (dryPois.length > 0) {
          const seedIdx =
            typeof onlineRoom?.zoneSeed === 'number'
              ? Math.abs(Math.floor(onlineRoom.zoneSeed * 1000)) % dryPois.length
              : (Math.random() * dryPois.length) | 0;
          this.zoneCenter = { x: dryPois[seedIdx].wx, z: dryPois[seedIdx].wz };
        }
      }
    }
      this.zoneRadius = 980;
      this.world.zoneMesh.scale.set(this.zoneRadius, 1, this.zoneRadius);
      this.world.zoneMesh.position.set(this.zoneCenter.x, 45, this.zoneCenter.z);
      this.world.zoneMesh.visible = true;
      this.lastShadowX = 1e9;
      this.lastShadowZ = 1e9;
      this.camera.fov = 70;
      this.camera.updateProjectionMatrix();
      this.spawnMatchZombies(false);
      this.inMatch = true;
      this.prewarmMatchShaders();
      this.updateSky(this.currentHour, true);
      try {
        const brVoiceRoom = this.activeRoomId || `sala-global-${activeMapId}-br-1`;
        this.voice.joinMatch(
          brVoiceRoom,
          this.player.n,
          this.localTeamId,
          this.player.x,
          this.player.y,
          this.player.z,
          this.player.yaw,
        );
      } catch {
        // voice optional on restricted browsers
      }
      // Enter the 1-minute 3D Pre-Match Lobby Island with all players & giant EDON panels before boarding the plane!
      this.enterPrematchLobby();
      this.sendLocalMultiplayerState(true);
      const modeBanner = isRankedMatch ? '⚔️ RANKEADA · ' : '';
      const onlineBanner = this.activeRoomId ? `🌐 ${this.activeRoomId} · ` : '';
      this.setBanner(`${onlineBanner}${modeBanner}🏟️ Lobby Pré-Partida · Embarque na aeronave em 1 min!`);
      this.emitHud();
      return true;
    } catch (err) {
      console.error('startMatch failed:', err);
      this.inMatch = false;
      this.clearDynamic();
      this.setLobbyVisibility(true);
      return false;
    }
  }

  private disposeSpawnIsland(): void {
    if (this.spawnIsland) {
      this.scene.remove(this.spawnIsland.root);
      this.spawnIsland.dispose();
      this.spawnIsland = null;
    }
    if (this.world?.skyDome && this.world?.worldGroup && this.world.skyDome.parent !== this.world.worldGroup) {
      this.world.worldGroup.add(this.world.skyDome);
    }
    for (let i = 0; i < this.prematchHiddenWorldObjs.length; i++) {
      this.prematchHiddenWorldObjs[i].visible = true;
    }
    this.prematchHiddenWorldObjs = [];
  }

  private enterPrematchLobby(): void {
    this.disposeSpawnIsland();
    const mapName = getMapMeta(this.world.mapId).name;
    const modeLabel = this.loadout.matchMode === 'ranked' ? 'Rankeada' : 'Clássica';
    this.spawnIsland = buildSpawnIsland({
      mapName,
      modeLabel,
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
      totalPlayers: this.actors.length,
      totalSeconds: 60,
    });
    this.scene.add(this.spawnIsland.root);

    // Hide main world & ground entities during 60s pre-match so the Spawn Island runs at locked 60-120 FPS!
    this.world.worldGroup.visible = false;
    if (this.world.skyDome) {
      this.scene.add(this.world.skyDome);
    }
    const hideTemp = (obj: THREE.Object3D | null | undefined) => {
      if (obj && obj.visible) {
        obj.visible = false;
        this.prematchHiddenWorldObjs.push(obj);
      }
    };
    hideTemp(this.planeMesh);
    hideTemp(this.world.zoneMesh);
    for (const v of this.vehicles) hideTemp(v.g);
    for (const c of this.crates) hideTemp(c.m);
    for (const gw of this.groundWeapons) hideTemp(gw.g);
    for (const ap of this.ammoPickups) hideTemp(ap.g);
    for (const bp of this.backpackPickups) hideTemp(bp.g);
    for (const dp of this.dronePickups) hideTemp(dp.g);
    for (const cp of this.consumablePickups) hideTemp(cp.g);
    for (const at of this.attachmentPickups) hideTemp(at.g);
    for (const fc of this.fuelCanPickups) hideTemp(fc.g);
    for (const z of this.zombies) hideTemp(z.g);

    this.prematchActive = true;
    this.prematchBoarding = false;
    this.prematchTimer = 60;
    this.prematchTotalSeconds = 60;
    this.prematchLastBeepSec = 6;
    this.prematchElapsed = 0;

    // Place local player front-center facing the giant EDON Scoreboard & stage
    const p = this.player;
    p.air = 0;
    p.x = 0;
    p.z = 8.5;
    p.y = this.spawnIsland.surfaceHeight(p.x, p.z);
    p.yaw = 0;
    p.pitch = 0.06;
    p.vy = 0;
    p.cr = 0;
    p.L = false;
    p.g.visible = true;
    p.g.gun.visible = false;
    p.g.position.set(p.x, p.y, p.z);
    if (p.canopy) p.canopy.visible = false;
    this.setHeroBodyYawImmediate(0);
    p.g.quaternion.copy(this.playerBodyQuat);
    this.cameraMode = 2;

    // Place all other 49 players (squadmates nearby + bots/peers across the esplanade) facing the EDON scoreboard
    let squadSlot = 0;
    let crowdSlot = 0;
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a === p) continue;
      a.air = 0;
      a.vy = 0;
      a.cr = 0;
      a.L = false;
      a.g.visible = true;
      a.g.gun.visible = false;
      if (a.canopy) a.canopy.visible = false;

      if (a.team === 0) {
        const offsets = [
          [-2.4, 9.2],
          [2.4, 9.2],
          [0, 11.4],
        ];
        const off = offsets[squadSlot % offsets.length];
        squadSlot++;
        a.x = off[0];
        a.z = off[1];
        a.yaw = 0;
      } else {
        // Arrange across 3 natural concentric arcs facing the North Stage & EDON Scoreboard + a few on the scenic South Pier
        if (crowdSlot >= 42 && crowdSlot < 48) {
          const pierIdx = crowdSlot - 42;
          crowdSlot++;
          a.x = (pierIdx % 2 === 0 ? -1.8 : 1.8) + rnd(-0.4, 0.4);
          a.z = 38.0 + Math.floor(pierIdx / 2) * 4.2 + rnd(-0.6, 0.6);
          a.yaw = Math.atan2(a.x, a.z + 24);
        } else {
          const ring = Math.floor(crowdSlot / 16);
          const idxInRing = crowdSlot % 16;
          crowdSlot++;
          const frac = (idxInRing + 0.5) / 16;
          const arcAngle = -Math.PI * 0.44 + frac * Math.PI * 0.88;
          const rad = 11.2 + ring * 5.6 + ((crowdSlot * 37) % 10) * 0.22;
          const sx = Math.sin(arcAngle) * rad;
          const sz = -8.5 + Math.cos(arcAngle) * rad * 0.85;
          a.x = Math.max(-28, Math.min(28, sx));
          a.z = Math.max(-11.5, Math.min(27, sz));
          a.yaw = Math.atan2(a.x, a.z + 24);
        }
      }
      this.spawnIsland.clampInside(a);
      a.y = this.spawnIsland.surfaceHeight(a.x, a.z);
      a.g.position.set(a.x, a.y, a.z);
      a.g.rotation.set(0, a.yaw, 0);
      a.dir = a.yaw;
      a.dt = rnd(0.8, 3.2);
    }

    // Crisp sunlit coastal daylight during Pre-Match so PBR ground, reflective ocean & all 50 hero skins shine vividly!
    this.weatherFrom = 0;
    this.weatherTo = 0;
    this.weatherBlend = 1;
    this.weatherTransitioning = false;
    this.updateSky(10.4, true);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = 0.00195;
    }
    this.camera.near = 0.15;
    this.camera.far = 780;
    this.camera.updateProjectionMatrix();
  }

  public skipPrematchWait(): void {
    if (!this.inMatch || !this.prematchActive || this.prematchBoarding) return;
    this.beginPrematchBoarding();
  }

  private beginPrematchBoarding(): void {
    if (this.prematchBoarding) return;
    this.prematchBoarding = true;
    this.prematchTimer = 0;
    this.fireHeld = false;
    this.joyX = 0;
    this.joyZ = 0;
    this.joyRun = false;
    this.emitHud();
    // Wait 2 paint frames so the 2nd loading screen ("EMBARCANDO NA AERONAVE") is cleanly visible before swapping worlds
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        this.prepareMatchFromPrematch();
      });
    });
  }

  private prepareMatchFromPrematch(): void {
    if (!this.inMatch || !this.prematchActive || !this.spawnIsland) return;
    this.disposeSpawnIsland();
    this.world.worldGroup.visible = true;
    if (this.world.skyDome && this.world.skyDome.parent !== this.world.worldGroup) {
      this.world.worldGroup.add(this.world.skyDome);
    }
    if (this.planeMesh) this.planeMesh.visible = true;
    if (this.world.zoneMesh) this.world.zoneMesh.visible = true;

    const p = this.player;
    const pl = this.plane;
    if (pl) {
      pl.t = 0;
      if (this.planeMesh) {
        this.planeMesh.position.set(pl.x, pl.y, pl.z);
        this.planeMesh.rotation.y = pl.yaw;
      }
      for (let i = 0; i < this.actors.length; i++) {
        const a = this.actors[i];
        a.air = 1;
        a.x = pl.x;
        a.y = pl.y - 2;
        a.z = pl.z;
        a.yaw = pl.yaw;
        a.vy = 0;
        a.cr = 0;
        a.L = false;
        a.fgo = 0;
        a.hp = a.maxHp ?? 100;
        a.g.visible = false;
        a.g.gun.visible = false;
        a.g.position.set(a.x, a.y, a.z);
        if (a.canopy) a.canopy.visible = false;
      }
      p.pitch = -0.26;
      this.setHeroBodyYawImmediate(pl.yaw);
      p.g.quaternion.copy(this.playerBodyQuat);
    }
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.matchTime = 0;
    this.landingGraceTimer = 2.4;
    this.forceWorldLod = true;
    this.applyTimeAndWeather();

    // Pre-pack world LOD around the plane behind the 2nd loading screen so takeoff starts with 0 stutter!
    if (pl) {
      this.updateCamera(0.016);
      this.world.updateLod(
        pl.x,
        pl.z,
        this.getEffectiveWorldLodScale(),
        this.getEffectiveWorldVisDist(),
        this.loadout.grassDensity ?? 2,
        this.loadout.q,
        true,
        this.camera,
        this.getMobileCullTier(),
      );
      this.forceWorldLod = false;
    }
  }

  public completePrematchBoarding(): void {
    if (!this.inMatch || !this.prematchActive) return;
    if (this.spawnIsland) {
      this.prepareMatchFromPrematch();
    }
    this.prematchActive = false;
    this.prematchBoarding = false;
    this.forceWorldLod = true;
    if (!this.staticMapCanvas) {
      this.buildStaticMinimapCanvas();
    }
    if (this.minimapCanvas) {
      this.minimapTimer = 0;
      this.renderMinimap();
    }
    const ik = formatKeyLabel(this.loadout.keybinds.interact);
    const modeBanner = this.loadout.matchMode === 'ranked' ? '⚔️ RANKEADA · ' : '';
    const onlineBanner = this.activeRoomId ? `🌐 ${this.activeRoomId} · ` : '';
    this.setBanner(`${onlineBanner}${modeBanner}✈️ Aeronave Tática em rota! Toque ${ik} ou Espaço para saltar`);
    this.emitHud();
  }

  private stepPrematch(dt: number): void {
    if (this.prematchBoarding || !this.spawnIsland) return;
    const p = this.player;
    this.prematchElapsed += dt;
    this.prematchTimer = Math.max(0, this.prematchTimer - dt);

    const secCeil = Math.ceil(this.prematchTimer);
    if (secCeil <= 5 && secCeil >= 1 && secCeil !== this.prematchLastBeepSec) {
      this.prematchLastBeepSec = secCeil;
      this.sound.tone(secCeil === 1 ? 880 : 620, 0.08, 'triangle', 0.14);
    }

    this.spawnIsland.update(dt, this.prematchElapsed, this.prematchTimer, this.actors.length, this.actors.length);

    if (this.prematchTimer <= 0) {
      this.beginPrematchBoarding();
      return;
    }

    // Smooth responsive player movement on the Pre-Match Spawn Island (no combat damage, full freedom + jump pads + emotes)
    let mx = 0;
    let mz = 0;
    if (this.keys.w || this.keys.arrowup) mz -= 1;
    if (this.keys.s || this.keys.arrowdown) mz += 1;
    if (this.keys.a || this.keys.arrowleft) mx -= 1;
    if (this.keys.d || this.keys.arrowright) mx += 1;
    if (Math.abs(this.joyX) > 0.05 || Math.abs(this.joyZ) > 0.05) {
      mx = this.joyX;
      mz = this.joyZ;
    }
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    const hasInput = len > 0.08;
    const sprint = (Boolean(this.keys.shift) || this.joyRun || this.autoSprint) && hasInput && !p.cr;
    this.sprintingNow = sprint;

    if (hasInput && this.matchEmoteId) {
      this.matchEmoteId = null;
    }

    const fwdX = -Math.sin(p.yaw);
    const fwdZ = -Math.cos(p.yaw);
    const rightX = Math.cos(p.yaw);
    const rightZ = -Math.sin(p.yaw);
    const moveSpd = (p.cr ? 4.2 : sprint ? 9.4 : 6.6) * (p.spd || 1);
    const targetVx = (-fwdX * mz + rightX * mx) * moveSpd;
    const targetVz = (-fwdZ * mz + rightZ * mx) * moveSpd;
    const accel = hasInput ? 14 : 16;
    this.playerVelX = THREE.MathUtils.damp(this.playerVelX, targetVx, accel, dt);
    this.playerVelZ = THREE.MathUtils.damp(this.playerVelZ, targetVz, accel, dt);

    p.x += this.playerVelX * dt;
    p.z += this.playerVelZ * dt;
    this.spawnIsland.clampInside(p);

    const floorY = this.spawnIsland.surfaceHeight(p.x, p.z);
    if (this.keys[' '] && p.y <= floorY + 0.14) {
      p.cr = 0;
      p.vy = sprint ? 8.8 : 8.2;
      this.sound.playJump(sprint);
    }

    // Interactive Pre-Match Jump Pads for fun while waiting!
    if (p.y <= floorY + 0.35 && p.vy <= 0.5) {
      for (let ji = 0; ji < this.spawnIsland.jumpPads.length; ji++) {
        const jp = this.spawnIsland.jumpPads[ji];
        const jdx = p.x - jp.x;
        const jdz = p.z - jp.z;
        if (jdx * jdx + jdz * jdz < jp.radius * jp.radius) {
          p.vy = jp.launchVy;
          p.y = floorY + 0.25;
          p.cr = 0;
          this.sound.playParachuteWhoosh();
          break;
        }
      }
    }

    p.vy -= 25 * dt;
    p.y += p.vy * dt;
    if (p.y < floorY) {
      p.y = floorY;
      p.vy = 0;
    }
    const nowAir = p.y > floorY + 0.14;
    p.L = hasInput;
    p.g.visible = this.effectiveMode() !== 0;
    p.g.position.set(p.x, p.y, p.z);

    const targetBodyYaw = hasInput ? Math.atan2(-this.playerVelX, -this.playerVelZ) : p.yaw;
    this._heroTargetQuat.setFromAxisAngle(this._heroAxisY, targetBodyYaw);
    this.playerBodyQuat.slerp(this._heroTargetQuat, 1 - Math.exp(-(hasInput ? 12 : 7) * dt));
    this._heroFwdScratch.set(0, 0, -1).applyQuaternion(this.playerBodyQuat);
    this.playerBodyYaw = Math.atan2(-this._heroFwdScratch.x, -this._heroFwdScratch.z);
    p.g.quaternion.copy(this.playerBodyQuat);

    if (this.matchEmoteId) {
      this.matchEmoteTime += dt;
    }
    const speedMag = Math.hypot(this.playerVelX, this.playerVelZ);
    const preStrideRate = p.cr ? 5.85 : speedMag > 6.5 ? 3.55 : 4.25;
    p.walkPhase = (p.walkPhase ?? 0) + (hasInput && !nowAir ? speedMag * dt * preStrideRate : 0);
    _walkCtxPlayer.dt = dt;
    _walkCtxPlayer.air = nowAir;
    _walkCtxPlayer.freefall = false;
    _walkCtxPlayer.parachuting = false;
    _walkCtxPlayer.vy = p.vy;
    _walkCtxPlayer.crouching = Boolean(p.cr);
    _walkCtxPlayer.ads = false;
    _walkCtxPlayer.firing = false;
    _walkCtxPlayer.reloading = false;
    _walkCtxPlayer.healing = false;
    _walkCtxPlayer.sprint = sprint;
    _walkCtxPlayer.speedRatio = Math.min(1.52, speedMag / 7.8);
    _walkCtxPlayer.moveForward = hasInput ? 1 : 0;
    _walkCtxPlayer.moveStrafe = 0;
    _walkCtxPlayer.emoteId = this.matchEmoteId;
    _walkCtxPlayer.emoteTime = this.matchEmoteTime;
    this.animateCharacterWalk(p.g, hasInput && !nowAir, p.walkPhase, sprint ? 1.0 : 0.72, false, false, _walkCtxPlayer);

    // Lightweight lively Pre-Match Lobby crowd simulation (all other 49 players roaming, jumping & watching EDON board!)
    this.aiTick = (this.aiTick + 1) & 1023;
    const isMobileCrowd = this.isCoarse || this.isAndroid || this.isIos;
    for (let i = 0; i < this.actors.length; i++) {
      const e = this.actors[i];
      if (e === p) continue;

      if (e.remoteId) {
        e.x = THREE.MathUtils.damp(e.x, e.targetX ?? e.x, 12, dt);
        e.z = THREE.MathUtils.damp(e.z, e.targetZ ?? e.z, 12, dt);
        this.spawnIsland.clampInside(e);
        e.y = this.spawnIsland.surfaceHeight(e.x, e.z);
        e.g.position.set(e.x, e.y, e.z);
        continue;
      }

      const dpx = e.x - p.x;
      const dpz = e.z - p.z;
      const distSq = dpx * dpx + dpz * dpz;
      const stride = isMobileCrowd ? (distSq > 400 ? 4 : distSq > 144 ? 2 : 1) : (distSq > 625 ? 2 : 1);
      if (stride > 1 && (i + this.aiTick) % stride !== 0) continue;
      const bDt = Math.min(0.09, dt * stride);

      e.dt -= bDt;
      if (e.dt <= 0) {
        e.dt = rnd(1.4, 3.8);
        if (Math.random() < 0.45) {
          // Pause and admire the EDON Scoreboard
          e.L = false;
          e.dir = Math.atan2(e.x, e.z + 24);
        } else {
          // Jog playfully across the plaza
          e.L = true;
          e.dir = rnd(0, Math.PI * 2);
        }
        if (Math.random() < 0.24 && e.vy === 0) {
          e.vy = rnd(6.8, 8.6);
        }
      }

      if (e.L) {
        const bSpd = 4.2;
        e.x += -Math.sin(e.dir) * bSpd * bDt;
        e.z += -Math.cos(e.dir) * bSpd * bDt;
        this.spawnIsland.clampInside(e);
      }
      const bFloor = this.spawnIsland.surfaceHeight(e.x, e.z);
      e.vy -= 24 * bDt;
      e.y += e.vy * bDt;
      if (e.y < bFloor) {
        e.y = bFloor;
        e.vy = 0;
      }
      const bAir = e.y > bFloor + 0.14;
      e.yaw = this.turnTowardAngle(e.yaw, e.dir, 6.5 * bDt);
      e.g.position.set(e.x, e.y, e.z);
      e.g.rotation.set(0, e.yaw, 0);
      e.walkPhase = (e.walkPhase ?? i * 0.6) + (e.L && !bAir ? bDt * 9.5 : 0);
      _walkCtxBot.dt = bDt;
      _walkCtxBot.air = bAir;
      _walkCtxBot.vy = e.vy;
      _walkCtxBot.sprint = false;
      _walkCtxBot.speedRatio = e.L ? 0.72 : 0;
      _walkCtxBot.moveForward = e.L ? 1 : 0;
      this.animateCharacterWalk(e.g, e.L && !bAir, e.walkPhase, 0.72, false, false, _walkCtxBot);
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerMessage = '';
    }
  }

  public returnToLobby(): void {
    this.disposeSpawnIsland();
    this.prematchActive = false;
    this.prematchBoarding = false;
    this.inMatch = false;
    this.spectating = false;
    this.pendingMatchSummary = null;
    this.activeRoomId = null;
    this.paused = false;
    this.fireHeld = false;
    this.keys = {};
    this.viewModel.visible = false;
    if (this.world?.zoneMesh) {
      this.world.zoneMesh.visible = false;
    }
    this.mpClient?.leaveOnlineMatch();
    this.voice.leaveMatch();
    this.sound.setAmbience(false);
    this.sound.updateVehicleEngine(null);
    this.sound.clearNearbyVehicles();
    if (document.pointerLockElement) document.exitPointerLock();
    this.clearDynamic();
    this.perfAutoTier = 0;
    this.landingGraceTimer = 0;
    this.airVisMult = 1.0;
    this.perfDropCount = 0;
    this.perfRecoverCount = 0;
    this.lastMpLookKey = '';
    this.lastMpStateHash = '';
    this.applyQuality();
    this.setLobbyVisibility(true);
    this.rebuildLobbyPreview();
    this.runAssetMemorySweep(0, true);
    this.forceWorldLod = true;
    this.camera.fov = 70;
    this.camera.updateProjectionMatrix();
  }

  private clearDynamic(): void {
    this.disposeSpawnIsland();
    this.prematchActive = false;
    this.prematchBoarding = false;
    for (const actor of this.actors) {
      this.disposeCharacterGroup(actor.g);
    }
    this.disposeCharacterGroup(this.player?.g);
    for (const obj of this.dynamicObjs) {
      this.scene.remove(obj);
    }
    this.dynamicObjs = [];
    for (let i = this.world.dynamicColliders.length - 1; i >= 0; i--) {
      const c = this.world.dynamicColliders[i];
      if (c.ice && c.m) {
        this.scene.remove(c.m);
        this.world.removeDynamicCollider(c);
      }
    }
    for (const g of this.grenades) this.scene.remove(g.m);
    this.particleSystem.clear();
    this.realismFx?.clear();
    this.combatUpgrades?.clear();
    this.worldEvents2027?.reset();
    this.flashBlindAlpha = 0;
    this.slideTimer = 0;
    this.vaultTimer = 0;
    this.weaponHeat = 0;
    this.tacticalReloadActive = false;
    this.vehicleLeanOut = false;
    this.vehicleLeanBlend = 0;
    this.bountyTargetActor = null;
    this.bountyTimer = 0;
    this.orbitalScanTimer = 0;
    this.killcamReplayTimer = 0;
    this.peekDir = 0;
    this.peekBlend = 0;
    this.fpBobPhase = 0;
    this.fpSprintWeight = 0;
    this.fpWalkWeight = 0;
    this.fpBobOffsetX = 0;
    this.fpBobOffsetY = 0;
    for (const t of this.tracers) {
      this.scene.remove(t.mesh);
    }
    for (const fl of this.transientFlashes) {
      this.scene.remove(fl.mesh);
    }
    this.transientFlashes = [];
    for (const ep of this.enemyPings) {
      this.scene.remove(ep.mesh);
    }
    this.enemyPings = [];
    for (const dm of this.droneMarks.values()) {
      this.scene.remove(dm.mesh);
    }
    this.droneMarks.clear();
    if (this.droneState) {
      this.scene.remove(this.droneState.mesh);
      this.droneState = null;
    }
    this.droneAlertCooldown = 0;
    this.playerDrones = 0;
    this.allyPingCooldown = 0;
    for (const sc of this.smokeClouds) {
      this.scene.remove(sc.g);
      sc.g.mat.dispose();
    }
    if (this.dangerBeacon) {
      this.scene.remove(this.dangerBeacon);
      this.assetManager.disposeTransientObject(this.dangerBeacon);
      this.dangerBeacon = null;
    }
    for (const sh of this.dangerShells) {
      this.scene.remove(sh.g);
      this.scene.remove(sh.ring);
      this.assetManager.disposeTransientObject(sh.g);
      this.assetManager.disposeTransientObject(sh.ring);
    }
    this.dangerShells = [];
    this.smokeClouds = [];
    this.playerHasSilencer = false;
    this.playerSilencerActive = false;
    this.playerScopeVariant = 0;
    this.unlockedScopes = [0];
    this.playerStockLevel = 0;
    this.playerMagLevel = 0;
    this.grenades = [];
    this.tracers = [];
    this.crates = [];
    this.groundWeapons = [];
    this.ammoPickups = [];
    this.backpackPickups = [];
    this.dronePickups = [];
    this.consumablePickups = [];
    this.attachmentPickups = [];
    this.fuelCanPickups = [];
    this.lowFuelBeeped = false;
    this.drops = [];
    this.deathLootBoxes = [];
    this.inspectingDrop = null;
    this.inspectingDeathBox = null;
    this.vehicles = [];
    this.vehicleIdleTimers.clear();
    this.sound.clearNearbyVehicles();
    this.actors = [];
    for (const z of this.zombies) {
      this.scene.remove(z.g);
    }
    this.zombies = [];
    this.zombieRespawnTimers = [];
    this.thermalBlend = 0;
    this.playerWeaponSkins = {};
    this.vehicleSpotLight.intensity = 0;
    this.sound.updateSkydiveWind(false, 0, false);
    this.playerPeakFallVy = 0;
    this.playerSprintLean = 0;
    this.burstShotCount = 0;
  }

  private pickCuratedSkin(w: number, rareBias = false): number {
    const pool = WEAPON_CURATED_SKINS[w];
    if (!pool || pool.length === 0) return 0;
    if (rareBias && pool.length >= 2) {
      return pool[pool.length - 1 - ((Math.random() * Math.min(2, pool.length)) | 0)] || pool[0];
    }
    return pool[(Math.random() * pool.length) | 0] || 0;
  }

  private resolvePlayerWeaponSkin(w: number): number {
    if (this.loadout.ws > 0) return this.loadout.ws;
    return this.playerWeaponSkins[w] ?? 0;
  }

  private getBackpackCaps() {
    const bp = this.player ? this.player.backpackLevel : 0;
    return BACKPACK_CONFIGS[bp];
  }

  private syncPlayerReserve(actor: Actor): void {
    for (let i = 0; i < WEAPONS.length; i++) {
      actor.rs[i] = actor.ammoReserve[getWeaponCaliber(i)] || 0;
    }
  }

  private getEffectiveMagCap(weaponIndex: number): number {
    if (weaponIndex < 0 || !WEAPONS[weaponIndex]) return 0;
    const base = WEAPONS[weaponIndex].mag;
    const mult = MAG_TIERS[this.playerMagLevel]?.capMult ?? 1;
    return Math.max(base, Math.round(base * mult));
  }

  private getEffectiveReloadTime(weaponIndex: number): number {
    if (weaponIndex < 0 || !WEAPONS[weaponIndex]) return 1.5;
    const base = WEAPONS[weaponIndex].rl;
    const mult = MAG_TIERS[this.playerMagLevel]?.reloadMult ?? 1;
    return Math.max(0.55, base * mult);
  }

  public cycleHoloScope(): void {
    if (!this.inMatch || !this.player) return;
    if (this.unlockedScopes.length <= 1) {
      this.setBanner('🔭 Colete Miras Holográficas nas casas ou Drops para alternar!');
      return;
    }
    const idx = this.unlockedScopes.indexOf(this.playerScopeVariant);
    const next = this.unlockedScopes[(idx + 1) % this.unlockedScopes.length];
    this.playerScopeVariant = next;
    this.lastAppliedGunState = '';
    const cfg = HOLO_SCOPES[next];
    this.sound.tone(740, 0.06, 'triangle', 0.11);
    this.setBanner(`🔭 Mira equipada: ${cfg.name} (${cfg.zoomLabel})`);
    this.emitHud();
  }

  private equipAttachment(category: 'scope' | 'stock' | 'mag', value: number, sourceLabel?: string): boolean {
    if (category === 'scope') {
      const sv = Math.max(1, Math.min(5, value)) as HoloScopeType;
      const isNew = !this.unlockedScopes.includes(sv);
      if (isNew) {
        this.unlockedScopes.push(sv);
        this.unlockedScopes.sort((a, b) => a - b);
      }
      if (isNew || sv > this.playerScopeVariant) {
        this.playerScopeVariant = sv;
        this.lastAppliedGunState = '';
        const cfg = HOLO_SCOPES[sv];
        const prefix = cfg.isThermal ? '🔥' : '🔭';
        this.setBanner(
          `${prefix} ${cfg.name} (${cfg.zoomLabel})${sourceLabel ? ` · ${sourceLabel}` : ''} · [K] alterna`,
        );
        return true;
      }
      return false;
    }
    if (category === 'stock') {
      const st = Math.max(1, Math.min(3, value)) as AttachmentTier;
      if (st > this.playerStockLevel) {
        this.playerStockLevel = st;
        this.lastAppliedGunState = '';
        this.setBanner(`🔧 ${STOCK_TIERS[st].name} equipada! (-Recuo / +Precisão)`);
        return true;
      }
      return false;
    }
    const mg = Math.max(1, Math.min(3, value)) as AttachmentTier;
    if (mg > this.playerMagLevel) {
      this.playerMagLevel = mg;
      this.lastAppliedGunState = '';
      this.setBanner(`🔋 ${MAG_TIERS[mg].name} equipado! (+Munição / Recarga rápida)`);
      return true;
    }
    return false;
  }

  private spawnAmmoPickup(x: number, z: number, caliber: AmmoCaliber, floorMode: boolean | 'ground' | 'second' | 'laje' = false): void {
    const g = buildAmmoBoxMesh(caliber);
    const y =
      floorMode === 'laje' || floorMode === true
        ? this.world.surfaceHeight(x, z, 9999)
        : floorMode === 'second'
          ? this.world.surfaceHeight(x, z, this.world.groundHeight(x, z) + 5.2) + 0.08
          : this.world.groundHeight(x, z) + 0.12;
    g.position.set(x, y, z);
    this.scene.add(g);
    this.dynamicObjs.push(g);
    this.ammoPickups.push({
      g,
      x,
      z,
      y,
      caliber,
      amount: AMMO_TYPES[caliber].amount,
    });
  }

  private spawnBackpackPickup(x: number, z: number, level: 1 | 2 | 3 | 4 | 5, floorMode: boolean | 'ground' | 'second' | 'laje' = false): void {
    const g = buildBackpackPickupMesh(level);
    const y =
      floorMode === 'laje' || floorMode === true
        ? this.world.surfaceHeight(x, z, 9999)
        : floorMode === 'second'
          ? this.world.surfaceHeight(x, z, this.world.groundHeight(x, z) + 5.2) + 0.08
          : this.world.groundHeight(x, z) + 0.12;
    g.position.set(x, y, z);
    this.scene.add(g);
    this.dynamicObjs.push(g);
    this.backpackPickups.push({ g, x, z, y, level });
  }

  private spawnAttachmentPickup(
    x: number,
    z: number,
    category: 'scope' | 'stock' | 'mag',
    value: 1 | 2 | 3 | 4 | 5,
    floorMode: 'ground' | 'second' | 'laje' = 'ground',
  ): void {
    const g =
      category === 'scope'
        ? buildHoloScopePickupMesh(value as 1 | 2 | 3 | 4 | 5)
        : category === 'stock'
          ? buildStockPickupMesh(value as 1 | 2 | 3)
          : buildMagPickupMesh(value as 1 | 2 | 3);
    const y =
      floorMode === 'laje'
        ? this.world.surfaceHeight(x, z, 9999) + 0.08
        : floorMode === 'second'
          ? this.world.surfaceHeight(x, z, this.world.groundHeight(x, z) + 5.2) + 0.08
          : this.world.groundHeight(x, z) + 0.12;
    g.position.set(x, y, z);
    this.scene.add(g);
    this.dynamicObjs.push(g);
    this.attachmentPickups.push({ g, x, z, y, category, value });
  }

  private spawnGroundLoot(): void {
    const pw = () =>
      [0, 0, 1, 2, 2, 3, 4, 5, 6, 7, 7, 8, 9, 9, 10, 11, 12, 12, 13, 13, 14, 15, 16, 17][(Math.random() * 24) | 0];
    const mkd = (
      x: number,
      z: number,
      w: number,
      withAmmo = true,
      floorMode: boolean | 'ground' | 'second' | 'laje' = false,
      forcedSkin?: number,
    ) => {
      const g = new THREE.Group();
      const c = WEAPONS[w].color;
      const isHighTierSpot = floorMode === 'laje' || floorMode === true || floorMode === 'second';
      const skinIndex =
        typeof forcedSkin === 'number'
          ? forcedSkin
          : Math.random() < (isHighTierSpot ? 0.72 : 0.56)
            ? this.pickCuratedSkin(w, floorMode === 'laje' || floorMode === true)
            : 0;
      const gun = buildWeapon();
      gun.position.set(0, 0.9, 0);
      applyWeaponSkin(gun, w, skinIndex);
      gun.rotation.z = 0.2;
      g.add(gun);

      const rg = new THREE.Mesh(
        _sharedGwRingGeo,
        new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }),
      );
      rg.rotation.x = -Math.PI / 2;
      rg.position.y = 0.06;
      g.add(rg);

      const bm = new THREE.Mesh(
        _sharedGwBeamGeo,
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
      );
      bm.position.y = 1.4;
      g.add(bm);

      const y =
        floorMode === 'laje' || floorMode === true
          ? this.world.surfaceHeight(x, z, 9999)
          : floorMode === 'second'
            ? this.world.surfaceHeight(x, z, this.world.groundHeight(x, z) + 5.2) + 0.08
            : this.world.groundHeight(x, z) + 0.12;
      g.position.set(x, y, z);
      this.scene.add(g);
      this.dynamicObjs.push(g);
      this.groundWeapons.push({ g, gun, x, z, y, w, skinIndex });

      if (withAmmo) {
        const half = this.world.halfSize;
        const ax = Math.max(8 - half, Math.min(half - 8, x + rnd(-1.4, 1.4)));
        const az = Math.max(8 - half, Math.min(half - 8, z + rnd(-1.4, 1.4)));
        this.spawnAmmoPickup(ax, az, getWeaponCaliber(w), floorMode);
      }
    };

    const half = this.world.halfSize;
    for (const h of this.world.houses) {
      const isResHouse = !h[4] || h[4] === 3;
      const isTwoStory = h[4] === 3;
      if (!isResHouse || h[2] - h[0] < 12) continue;
      // 1st-floor interior loot
      if (Math.random() < 0.82) {
        mkd((h[0] + h[2]) / 2 + rnd(-3, 3), (h[1] + h[3]) / 2 + rnd(-2, 2), pw(), true, 'ground');
      }
      // 2nd-floor interior loot (weapons + attachments in all 2-story houses)
      if (isTwoStory) {
        if (Math.random() < 0.86) {
          mkd(
            (h[0] + h[2]) / 2 + rnd(-3.2, 3.2),
            (h[1] + h[3]) / 2 + rnd(-2.2, 2.2),
            [0, 1, 2, 3, 7, 8, 9, 10, 12, 13, 14, 16, 17][(Math.random() * 13) | 0],
            true,
            'second',
          );
        }
        const attCat = (['scope', 'stock', 'mag'] as const)[(Math.random() * 3) | 0];
        const attVal = attCat === 'scope' ? ([1, 2, 3, 4][(Math.random() * 4) | 0] as 1 | 2 | 3 | 4) : ([1, 2, 3][(Math.random() * 3) | 0] as 1 | 2 | 3);
        this.spawnAttachmentPickup((h[0] + h[2]) / 2 + rnd(-3, 3), (h[1] + h[3]) / 2 + rnd(-2, 2), attCat, attVal, 'second');
      }
      // Roof Laje bonus loot (high-tier guns & Nv.2-5 backpacks on house Lajes)
      if (Math.random() < 0.5) {
        const lx = (h[0] + h[2]) / 2 + rnd(-3.5, 2.0);
        const lz = (h[1] + h[3]) / 2 + rnd(-2.0, 2.5);
        mkd(lx, lz, [2, 3, 4, 6, 7, 8, 10, 11, 13, 14, 15, 16, 17][(Math.random() * 13) | 0], true, 'laje');
      }
    }

    // 100% BUILDING-ONLY FLOOR LOOT: All weapons, ammo, armor, backpacks, medkits, grenades, scopes, attachments, drones & fuel spawn strictly inside/on houses, favelas, warehouses, hospital, containers & piers!
    const spawnExactAmmoAt = (x: number, y: number, z: number, caliber: AmmoCaliber) => {
      const g = buildAmmoBoxMesh(caliber);
      g.position.set(x, y, z);
      this.scene.add(g);
      this.dynamicObjs.push(g);
      this.ammoPickups.push({ g, x, z, y, caliber, amount: AMMO_TYPES[caliber].amount });
    };

    const spawnExactBackpackAt = (x: number, y: number, z: number, level: 1 | 2 | 3 | 4 | 5) => {
      const g = buildBackpackPickupMesh(level);
      g.position.set(x, y, z);
      this.scene.add(g);
      this.dynamicObjs.push(g);
      this.backpackPickups.push({ g, x, z, y, level });
    };

    const spawnExactAttachmentAt = (
      x: number,
      y: number,
      z: number,
      category: 'scope' | 'stock' | 'mag',
      value: 1 | 2 | 3 | 4 | 5,
    ) => {
      const g =
        category === 'scope'
          ? buildHoloScopePickupMesh(value as 1 | 2 | 3 | 4 | 5)
          : category === 'stock'
            ? buildStockPickupMesh(value as 1 | 2 | 3)
            : buildMagPickupMesh(value as 1 | 2 | 3);
      g.position.set(x, y, z);
      this.scene.add(g);
      this.dynamicObjs.push(g);
      this.attachmentPickups.push({ g, x, z, y, category, value });
    };

    const spawnExactConsumableAt = (x: number, y: number, z: number, kind: ConsumableKind) => {
      const mesh =
        kind === 'silencer'
          ? buildSilencerPickupMesh()
          : kind === 'medkit'
            ? buildMedkitPickupMesh()
            : kind === 'frag'
              ? buildFragGrenadePickupMesh()
              : buildSmokeGrenadePickupMesh();
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.dynamicObjs.push(mesh);
      this.consumablePickups.push({ g: mesh, x, z, y, kind });
    };

    const spawnExactDroneAt = (x: number, y: number, z: number) => {
      const g = buildDronePickupMesh();
      g.position.set(x, y, z);
      this.scene.add(g);
      this.dynamicObjs.push(g);
      this.dronePickups.push({ g, x, z, y });
    };

    const spawnExactFuelCanAt = (x: number, y: number, z: number) => {
      const g = buildFuelCanPickupMesh();
      g.position.set(x, y, z);
      this.scene.add(g);
      this.dynamicObjs.push(g);
      this.fuelCanPickups.push({ g, x, z, y });
    };

    const spawnExactLootAt = (lx: number, ly: number, lz: number, highTier: boolean) => {
      const w = highTier
        ? [0, 2, 3, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17][(Math.random() * 14) | 0]
        : pw();
      const g = new THREE.Group();
      const c = WEAPONS[w].color;
      const skinIndex =
        Math.random() < (highTier ? 0.78 : 0.56) ? this.pickCuratedSkin(w, highTier) : 0;
      const gun = buildWeapon();
      gun.position.set(0, 0.9, 0);
      applyWeaponSkin(gun, w, skinIndex);
      gun.rotation.z = 0.2;
      g.add(gun);

      const rg = new THREE.Mesh(
        _sharedGwRingGeo,
        new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }),
      );
      rg.rotation.x = -Math.PI / 2;
      rg.position.y = 0.06;
      g.add(rg);

      const bm = new THREE.Mesh(
        _sharedGwBeamGeo,
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
      );
      bm.position.y = 1.4;
      g.add(bm);

      g.position.set(lx, ly, lz);
      this.scene.add(g);
      this.dynamicObjs.push(g);
      this.groundWeapons.push({ g, gun, x: lx, z: lz, y: ly, w, skinIndex });

      // Matching caliber ammo right beside the weapon at exact same room/laje elevation
      spawnExactAmmoAt(lx + rnd(-0.85, 0.85), ly + 0.04, lz + rnd(-0.85, 0.85), getWeaponCaliber(w));
    };

    const shuffleSpots = <T,>(arr: T[]): T[] => {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        const tmp = out[i];
        out[i] = out[j];
        out[j] = tmp;
      }
      return out;
    };

    const indoorSpots = shuffleSpots(this.world.indoorLootSpots || []);
    const lajeSpots = shuffleSpots(this.world.lajeLootSpots || []);
    const allBuildingSpots: { x: number; y: number; z: number; roof: boolean }[] = shuffleSpots([
      ...indoorSpots.map(([x, y, z]) => ({ x, y, z, roof: false })),
      ...lajeSpots.map(([x, y, z]) => ({ x, y, z, roof: true })),
    ]);

    // 1. Weapons + Matching Ammo inside EVERY house, favela, warehouse, hospital & walkable laje
    for (let i = 0; i < indoorSpots.length; i++) {
      const [ix, iy, iz] = indoorSpots[i];
      if (i % 4 !== 3) {
        spawnExactLootAt(ix, iy, iz, false);
      } else {
        spawnExactBackpackAt(ix, iy + 0.04, iz, (([1, 2, 2, 3] as const)[i % 4]));
      }
    }

    for (let i = 0; i < lajeSpots.length; i++) {
      const [lx, ly, lz] = lajeSpots[i];
      if (i % 3 !== 2) {
        spawnExactLootAt(lx, ly, lz, true);
      } else {
        spawnExactBackpackAt(lx, ly + 0.04, lz, (([3, 4, 5, 4] as const)[i % 4]));
      }
    }

    // 2. Extra caliber-matched ammo boxes strictly inside buildings & roofs
    const extraAmmoTarget = Math.min(68, Math.max(24, allBuildingSpots.length));
    for (let i = 0; i < extraAmmoTarget && allBuildingSpots.length > 0; i++) {
      const sp = allBuildingSpots[(i * 3) % allBuildingSpots.length];
      const caliber = AMMO_CALIBERS[i % AMMO_CALIBERS.length];
      spawnExactAmmoAt(sp.x + rnd(-1.25, 1.25), sp.y + 0.04, sp.z + rnd(-1.25, 1.25), caliber);
    }

    // 3. Collectible Backpacks Nv.1..5 strictly inside houses (1st & 2nd floor), favelas, warehouses & lajes
    let bpIdx = 0;
    for (const h of this.world.houses) {
      const isResHouse = !h[4] || h[4] === 3;
      if (!isResHouse || h[2] - h[0] < 12) continue;
      if (Math.random() < 0.62) {
        const floorPick = Math.random() < 0.35 ? 'laje' : h[4] === 3 && Math.random() < 0.55 ? 'second' : 'ground';
        const bx = (h[0] + h[2]) / 2 + rnd(-3.4, 2.2);
        const bz = (h[1] + h[3]) / 2 + rnd(-2.4, 2.4);
        const lvl = (floorPick === 'laje' ? [3, 4, 5, 4, 3] : floorPick === 'second' ? [2, 3, 3, 4, 2] : [1, 2, 2, 3, 1])[bpIdx++ % 5] as 1 | 2 | 3 | 4 | 5;
        this.spawnBackpackPickup(bx, bz, lvl, floorPick);
      }
    }
    const bpBuildingLevels: (1 | 2 | 3 | 4 | 5)[] = [1, 2, 2, 3, 3, 4, 4, 5];
    const extraBpTarget = Math.min(36, Math.max(12, Math.floor(allBuildingSpots.length * 0.45)));
    for (let i = 0; i < extraBpTarget && allBuildingSpots.length > 0; i++) {
      const sp = allBuildingSpots[(i * 5 + 1) % allBuildingSpots.length];
      const lvl = sp.roof
        ? ([3, 4, 5, 4] as const)[i % 4]
        : bpBuildingLevels[i % bpBuildingLevels.length];
      spawnExactBackpackAt(sp.x + rnd(-1.1, 1.1), sp.y + 0.04, sp.z + rnd(-1.1, 1.1), lvl);
    }

    // 4. Collectible Recon Drones strictly on building roofs/lajes & warehouses (zero open-field spawns)
    const droneSource = lajeSpots.length > 0 ? lajeSpots : indoorSpots;
    const droneTarget = Math.min(18, droneSource.length);
    for (let i = 0; i < droneTarget; i++) {
      const [dx, dy, dz] = droneSource[(i * 4) % droneSource.length];
      spawnExactDroneAt(dx + rnd(-0.9, 0.9), dy + 0.06, dz + rnd(-0.9, 0.9));
    }

    // 5. Lootable Silencers, Medkits, Frag Grenades & Smoke Grenades strictly inside houses & buildings
    let poiLootIdx = 0;
    for (const h of this.world.houses) {
      const isResHouse = !h[4] || h[4] === 3;
      if (!isResHouse || h[2] - h[0] < 12) continue;
      const cx = (h[0] + h[2]) / 2 + rnd(-3.2, 3.2);
      const cz = (h[1] + h[3]) / 2 + rnd(-2.2, 2.2);
      const order: ConsumableKind[] = ['medkit', 'frag', 'smoke', 'silencer'];
      const floorMode = h[4] === 3 && poiLootIdx % 2 === 0 ? 'second' : 'ground';
      const cy =
        floorMode === 'second'
          ? this.world.surfaceHeight(cx, cz, this.world.groundHeight(cx, cz) + 5.2) + 0.08
          : this.world.groundHeight(cx, cz) + 0.12;
      spawnExactConsumableAt(cx, cy, cz, order[poiLootIdx++ % order.length]);
    }

    const buildingConsumableSpecs: [ConsumableKind, number][] = [
      ['medkit', 42],
      ['frag', 30],
      ['smoke', 28],
      ['silencer', 26],
    ];
    let consCursor = 2;
    for (const [kind, target] of buildingConsumableSpecs) {
      for (let i = 0; i < target && allBuildingSpots.length > 0; i++) {
        const sp = allBuildingSpots[consCursor % allBuildingSpots.length];
        consCursor += 2;
        spawnExactConsumableAt(sp.x + rnd(-1.2, 1.2), sp.y + 0.05, sp.z + rnd(-1.2, 1.2), kind);
      }
    }

    // 6. Lootable Weapon Attachments (Holo 1x..3x + Thermal IR 4x & 8x, Stocks, Mags) strictly inside buildings & roofs
    const scopePool: (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 4, 5, 5];
    const tierPool: (1 | 2 | 3)[] = [1, 1, 2, 2, 3];
    for (const h of this.world.houses) {
      const isResHouse = !h[4] || h[4] === 3;
      if (!isResHouse || h[2] - h[0] < 12) continue;
      if (Math.random() < 0.78) {
        const bx = (h[0] + h[2]) / 2 + rnd(-3.0, 3.0);
        const bz = (h[1] + h[3]) / 2 + rnd(-2.0, 2.0);
        const cat = (['scope', 'scope', 'stock', 'mag'] as const)[(Math.random() * 4) | 0];
        const val = cat === 'scope' ? scopePool[(Math.random() * scopePool.length) | 0] : tierPool[(Math.random() * tierPool.length) | 0];
        this.spawnAttachmentPickup(bx, bz, cat, val, 'ground');
      }
    }
    const attachCounts: ['scope' | 'stock' | 'mag', number][] = [
      ['scope', 54],
      ['stock', 34],
      ['mag', 34],
    ];
    let attCursor = 3;
    for (const [cat, target] of attachCounts) {
      for (let i = 0; i < target && allBuildingSpots.length > 0; i++) {
        const sp = allBuildingSpots[attCursor % allBuildingSpots.length];
        attCursor += 2;
        const val =
          cat === 'scope'
            ? sp.roof
              ? ([3, 4, 5, 4, 5] as const)[i % 5]
              : scopePool[i % scopePool.length]
            : tierPool[i % tierPool.length];
        spawnExactAttachmentAt(sp.x + rnd(-1.15, 1.15), sp.y + 0.06, sp.z + rnd(-1.15, 1.15), cat, val);
      }
    }

    // Guaranteed Thermal Infrared 4x & 8x scopes on top roofs/lajes & hospital/warehouses (never in empty grass)
    const thermalRoofSource = lajeSpots.length > 0 ? lajeSpots : indoorSpots;
    for (let i = 0; i < Math.min(10, thermalRoofSource.length); i++) {
      const [tx, ty, tz] = thermalRoofSource[(i * 7 + 2) % thermalRoofSource.length];
      spawnExactAttachmentAt(tx + rnd(-0.8, 0.8), ty + 0.08, tz + rnd(-0.8, 0.8), 'scope', i % 2 === 0 ? 5 : 4);
    }

    // 7. Refuel Jerrycans strictly at AirBase Helipads & inside Warehouses/Buildings/Piers (zero open grass spawns)
    this.world.airBase.helipads.slice(0, 2).forEach(([hx, hz]) => {
      const fx = hx + 4.5;
      const fz = hz - 3.5;
      spawnExactFuelCanAt(fx, this.world.groundHeight(fx, fz) + 0.08, fz);
    });
    const fuelTarget = Math.min(14, allBuildingSpots.length);
    for (let i = 0; i < fuelTarget; i++) {
      const sp = allBuildingSpots[(i * 9 + 4) % allBuildingSpots.length];
      spawnExactFuelCanAt(sp.x + rnd(-1.0, 1.0), sp.y + 0.04, sp.z + rnd(-1.0, 1.0));
    }
    void half;
  }

  private giveActorWeapon(actor: Actor, weaponIndex: number, equipNow = true): void {
    const spec = WEAPONS[weaponIndex];
    if (!spec) return;
    const slot = spec.slot ?? 0;
    const cal = getWeaponCaliber(weaponIndex);
    actor.lo[slot] = weaponIndex;
    if (Array.isArray(actor.am)) {
      actor.am[weaponIndex] = spec.mag;
    } else {
      actor.am = spec.mag;
    }
    actor.ammoReserve[cal] = Math.max(actor.ammoReserve[cal] || 0, spec.mag * 4);
    if (actor === this.player) {
      this.syncPlayerReserve(actor);
    }
    if (equipNow || actor.w < 0) {
      actor.w = weaponIndex;
      const skinIdx =
        actor.team === 0
          ? this.resolvePlayerWeaponSkin(weaponIndex)
          : Math.random() < 0.78
            ? this.pickCuratedSkin(weaponIndex)
            : 0;
      applyWeaponSkin(actor.g.gun, weaponIndex, skinIdx);
      actor.g.gun.visible = true;
    }
  }

  private startClashRound(isFirstRound = false): void {
    const half = this.world.halfSize;
    for (const door of this.world.doors) {
      door.open = false;
      door.anim = 0;
      door.collider.disabled = false;
      door.pivot.rotation.y = 0;
      door.pivot.updateMatrix();
      if (door.pivotRight) {
        door.pivotRight.rotation.y = 0;
        door.pivotRight.updateMatrix();
      }
    }
    this.world.resetAllGlassWindows();
    this.world.resetAllBreakableCrates();
    this.realismFx?.clear();
    for (let i = this.world.dynamicColliders.length - 1; i >= 0; i--) {
      const c = this.world.dynamicColliders[i];
      if (c.ice && c.m) {
        this.scene.remove(c.m);
        this.world.removeDynamicCollider(c);
      }
    }
    for (const g of this.grenades) this.scene.remove(g.m);
    this.grenades = [];
    for (const sc of this.smokeClouds) {
      this.scene.remove(sc.g);
      sc.g.mat.dispose();
    }
    this.smokeClouds = [];
    for (const box of this.deathLootBoxes) this.scene.remove(box.g);
    this.deathLootBoxes = [];
    for (const z of this.zombies) this.scene.remove(z.g);
    this.zombies = [];
    this.zombieRespawnTimers = [];
    this.spawnMatchZombies(true);
    const arena = this.resolveClashRoundArena(this.clashRound);
    if (isFirstRound) {
      // Place Thermal IR 4x & 8x scopes in Clash arena flanks for instant tactical pickup
      const sLeft = this.findSafeClashPoint(arena.cx - 12, arena.cz);
      const sRight = this.findSafeClashPoint(arena.cx + 12, arena.cz);
      this.spawnAttachmentPickup(sLeft[0], sLeft[2], 'scope', 4, 'ground');
      this.spawnAttachmentPickup(sRight[0], sRight[2], 'scope', 5, 'ground');
    }

    if (this.world.buyBarriers) {
      for (const b of this.world.buyBarriers) b.disabled = false;
    }
    if (this.world.buyBarrierGroup) {
      this.world.buyBarrierGroup.visible = true;
    }

    this.clashArenaCenter = { x: arena.cx, z: arena.cz };
    this.clashArenaRadius = arena.radius;
    this.clashArenaName = arena.name;
    this.zoneCenter = { x: arena.cx, z: arena.cz };
    this.zoneRadius = arena.radius;
    this.clashPhase = 'buy';
    this.clashPhaseTimer = isFirstRound ? 12 : 10;
    this.clashShopOpen = isFirstRound;
    this.fireHeld = false;
    this.inspectingDrop = null;
    this.inspectingDeathBox = null;
    if (isFirstRound && document.pointerLockElement) {
      document.exitPointerLock();
    }

    this.spectating = false;
    this.pendingMatchSummary = null;
    this.spectateAutoFinishTimer = 0;

    const spawnA = arena.spawnA;
    const spawnB = arena.spawnB;

    const roundWeaponPool =
      this.clashRound === 1
        ? [4, 3, 4, 3]
        : this.clashRound <= 3
          ? [3, 9, 5, 1]
          : [0, 7, 2, 8];

    let idxA = 0;
    let idxB = 0;
    for (const a of this.actors) {
      const isTeamA = a.team === 0;
      const pt = isTeamA ? spawnA[idxA++ % spawnA.length] : spawnB[idxB++ % spawnB.length];
      const baseFacingYaw = this.localTeamId === 'clash_b' ? (isTeamA ? Math.PI : 0) : (isTeamA ? 0 : Math.PI);
      if (a.remoteId) {
        a.x = pt[0];
        a.z = pt[2];
        a.y = this.world.surfaceHeight(pt[0], pt[2], pt[1] + 1.5);
        a.targetX = a.x;
        a.targetY = a.y;
        a.targetZ = a.z;
        a.vy = 0;
        a.yaw = baseFacingYaw;
        a.targetYaw = a.yaw;
        a.pitch = 0;
        a.hp = 100;
        a.air = 0;
        a.remoteAir = 0;
        a.g.rotation.x = 0;
        a.g.scale.y = 1;
        a.g.position.set(a.x, a.y, a.z);
        a.g.rotation.y = a.yaw;
        a.g.visible = true;
        if (a.canopy) a.canopy.visible = false;
        continue;
      }
      a.x = pt[0];
      a.z = pt[2];
      a.y = this.world.surfaceHeight(pt[0], pt[2], pt[1] + 1.5);
      a.vy = 0;
      a.yaw = baseFacingYaw;
      a.pitch = 0;
      a.hp = 100;
      a.rl = 0;
      a.hl = 0;
      a.cr = 0;
      a.ads = 0;
      a.air = 0;
      a.hit = 0;
      a.avoidTimer = 0;
      a.cachedTarget = null;
      a.lastAttacker = null;
      a.g.rotation.x = 0;
      a.g.scale.y = 1;
      a.g.position.set(a.x, a.y, a.z);
      a.g.rotation.y = a.yaw;
      a.g.visible = a === this.player ? this.effectiveMode() > 0 : true;
      if (a.marker) a.marker.visible = isTeamA && a !== this.player;

      if (a.bot) {
        const wChoice = roundWeaponPool[(idxA + idxB + this.clashRound) % roundWeaponPool.length];
        this.giveActorWeapon(a, wChoice, true);
        a.ar = this.clashRound >= 3 ? 85 : this.clashRound === 2 ? 50 : 20;
        a.med = 1;
      } else {
        if (a.w < 0) this.giveActorWeapon(a, 4, true);
        else if (Array.isArray(a.am) && WEAPONS[a.w]) {
          a.am[a.w] = WEAPONS[a.w].mag;
          const cal = getWeaponCaliber(a.w);
          a.ammoReserve[cal] = Math.max(a.ammoReserve[cal], WEAPONS[a.w].mag * 4);
          this.syncPlayerReserve(a);
        }
        a.ic = Math.max(a.ic, this.clashTeamSize === 1 ? 5 : 1);
        this.viewModel.visible = this.effectiveMode() === 0 && a.w >= 0;
      }
    }

    this.cancelIceWallPreview();
    this.sendLocalMultiplayerState(true);
    this.sound.tone(540, 0.14, 'triangle', 0.12);
    const modeTag = this.clashTeamSize === 1 ? 'X1' : this.clashTeamSize === 2 ? '2v2' : '4v4';
    this.setBanner(`⚔️ ${modeTag} · ${arena.name} · Round ${this.clashRound}/7 · Loja [B]`);
  }

  private findSafeClashPoint(rawX: number, rawZ: number): [number, number, number] {
    const half = this.world.halfSize - 10;
    const clamp = (v: number) => Math.max(-half, Math.min(half, v));
    const probe = (px: number, pz: number): [number, number, number] | null => {
      const cx = clamp(px);
      const cz = clamp(pz);
      const gy = this.world.groundHeight(cx, cz);
      const tmp = { x: cx, y: gy, z: cz, hit: 0 };
      for (let k = 0; k < 3; k++) {
        tmp.hit = 0;
        this.pushOut(tmp, 1.35);
      }
      if (!tmp.hit) {
        const sy = this.world.surfaceHeight(tmp.x, tmp.z, gy + 1.5);
        if (sy - gy < 1.8) {
          return [tmp.x, sy, tmp.z];
        }
      }
      return null;
    };
    const direct = probe(rawX, rawZ);
    if (direct) return direct;
    for (let r = 3; r <= 18; r += 3) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const found = probe(rawX + Math.cos(ang) * r, rawZ + Math.sin(ang) * r);
        if (found) return found;
      }
    }
    const fx = clamp(rawX);
    const fz = clamp(rawZ);
    return [fx, this.world.groundHeight(fx, fz), fz];
  }

  private resolveClashRoundArena(round: number): {
    cx: number;
    cz: number;
    radius: number;
    name: string;
    spawnA: [number, number, number][];
    spawnB: [number, number, number][];
  } {
    if (this.world.mapId !== 'a_ilha' && this.world.mapId !== 'bermuda' && this.world.mapId !== 'ilha_tropical' && this.world.mapId !== 'novo_recomeco') {
      const half = this.world.halfSize;
      const baseA: [number, number, number][] =
        this.world.spawnA && this.world.spawnA.length >= 4
          ? this.world.spawnA
          : [
              [-10, 0, 58],
              [-3, 0, 60],
              [3, 0, 60],
              [10, 0, 58],
            ];
      const baseB: [number, number, number][] =
        this.world.spawnB && this.world.spawnB.length >= 4
          ? this.world.spawnB
          : [
              [-10, 0, -58],
              [-3, 0, -60],
              [3, 0, -60],
              [10, 0, -58],
            ];
      const swapSides = this.localTeamId === 'clash_b';
      return {
        cx: 0,
        cz: 0,
        radius: half + 40,
        name: getMapMeta(this.world.mapId).name,
        spawnA: swapSides ? baseB : baseA,
        spawnB: swapSides ? baseA : baseB,
      };
    }

    const LARGE_ARENAS: { name: string; x: number; z: number }[] =
      this.world.mapId === 'a_ilha' && this.world.aIlhaData
        ? this.world.aIlhaData.pois
            .filter((pt) => pt.major)
            .slice(0, 7)
            .map((pt) => ({ name: `${pt.name} · A Ilha`, x: pt.wx, z: pt.wz }))
        : this.world.mapId === 'novo_recomeco'
        ? [
            { name: 'Cidade Central · Novo Recomeço', x: 35, z: -15 },
            { name: 'Delegacia Central · Novo Recomeço', x: 222, z: 148 },
            { name: 'Favela do Morro · Novo Recomeço', x: -295, z: 25 },
            { name: 'Morro Norte · Novo Recomeço', x: 35, z: -355 },
            { name: 'Porto Sul · Novo Recomeço', x: 35, z: 425 },
            { name: 'Vila Leste · Novo Recomeço', x: 365, z: -25 },
          ]
        : this.world.mapId === 'ilha_tropical'
          ? [
              { name: 'Vila Oeste · Ilha Tropical', x: -185, z: 18 },
              { name: 'Vila Leste · Ilha Tropical', x: 185, z: 18 },
              { name: 'Porto Oeste · Ilha Tropical', x: -195, z: 225 },
              { name: 'Porto Leste · Ilha Tropical', x: 195, z: 225 },
              { name: 'Vila Norte · Ilha Tropical', x: -185, z: -185 },
              { name: 'Praia Sul · Ilha Tropical', x: 245, z: 485 },
            ]
          : [
              { name: 'Clock Tower · Bermuda', x: -135, z: 35 },
              { name: 'Peak · Bermuda', x: 75, z: -35 },
              { name: 'Bimasakti Strip · Bermuda', x: -18, z: 175 },
              { name: 'Pochinok · Bermuda', x: -145, z: 345 },
              { name: 'Factory · Bermuda', x: 115, z: 365 },
              { name: 'Mars Electric · Bermuda', x: -225, z: 515 },
              { name: 'Shipyard · Bermuda', x: 110, z: -535 },
            ];
    const picked = LARGE_ARENAS[(Math.max(1, round) - 1) % LARGE_ARENAS.length];
    const offsets =
      this.clashTeamSize === 1 ? [0] : this.clashTeamSize === 2 ? [-4.5, 4.5] : [-10.5, -3.5, 3.5, 10.5];
    const sideA = offsets.map((ox) => this.findSafeClashPoint(picked.x + ox, picked.z + (this.clashTeamSize === 1 ? 26 : 34)));
    const sideB = offsets.map((ox) => this.findSafeClashPoint(picked.x + ox, picked.z - (this.clashTeamSize === 1 ? 26 : 34)));
    const swapSides = this.localTeamId === 'clash_b';
    return {
      cx: picked.x,
      cz: picked.z,
      radius: this.clashTeamSize === 1 ? 60 : 86,
      name: picked.name,
      spawnA: swapSides ? sideB : sideA,
      spawnB: swapSides ? sideA : sideB,
    };
  }

  private beginClashCombat(): void {
    if (!this.clashActive || this.clashPhase !== 'buy') return;
    this.clashPhase = 'combat';
    this.clashPhaseTimer = 75;
    this.clashShopOpen = false;
    if (this.world.buyBarriers) {
      for (const b of this.world.buyBarriers) b.disabled = true;
    }
    if (this.world.buyBarrierGroup) {
      this.world.buyBarrierGroup.visible = false;
    }
    this.sound.tone(760, 0.16, 'triangle', 0.15);
    const modeTag = this.clashTeamSize === 1 ? 'X1' : this.clashTeamSize === 2 ? '2v2' : '4v4';
    this.setBanner(`🔥 VALENDO! ${modeTag} · ${this.clashArenaName} · Round ${this.clashRound}`);
    this.emitHud();
  }

  public toggleClashShop(): void {
    if (!this.inMatch || !this.clashActive) return;
    if (this.clashPhase !== 'buy') {
      this.setBanner('⏳ Loja 4v4 disponível apenas na Fase de Compra entre rounds');
      return;
    }
    this.clashShopOpen = !this.clashShopOpen;
    this.fireHeld = false;
    if (this.clashShopOpen && document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.sound.uiClick();
    this.emitHud();
  }

  public skipClashBuyPhase(): void {
    if (!this.inMatch || !this.clashActive || this.clashPhase !== 'buy') return;
    this.beginClashCombat();
  }

  public buyClashItem(itemId: string): { ok: boolean; message: string } {
    if (!this.inMatch || !this.clashActive || !this.player) {
      return { ok: false, message: 'Disponível apenas no modo Squad 4v4.' };
    }
    if (this.clashPhase !== 'buy') {
      return { ok: false, message: 'A Fase de Compra já encerrou neste round!' };
    }
    const item = CLASH_SHOP_ITEMS.find((it) => it.id === itemId);
    if (!item) return { ok: false, message: 'Item não encontrado.' };
    if (this.clashCash < item.price) {
      return { ok: false, message: `Saldo insuficiente ($${this.clashCash} / $${item.price}).` };
    }

    const p = this.player;
    const caps = this.getBackpackCaps();
    if (item.category === 'weapon' && typeof item.weaponIndex === 'number') {
      this.clashCash -= item.price;
      this.giveActorWeapon(p, item.weaponIndex, true);
      p.equipAnim = 0.28;
      this.lastAppliedGunState = '';
    } else if (item.armorAmount) {
      this.clashCash -= item.price;
      p.ar = Math.max(p.ar, item.armorAmount);
    } else if (item.iceWalls) {
      this.clashCash -= item.price;
      p.ic = Math.min(caps.maxIceWalls, p.ic + item.iceWalls);
    } else if (item.medkits) {
      this.clashCash -= item.price;
      p.med = Math.min(caps.maxMedkits, p.med + item.medkits);
    } else if (item.frags) {
      this.clashCash -= item.price;
      p.gr = Math.min(caps.maxGrenades, p.gr + item.frags);
    } else if (item.smokes) {
      this.clashCash -= item.price;
      p.smokeGr = Math.min(caps.maxSmokes, p.smokeGr + item.smokes);
    } else if (item.silencer) {
      this.clashCash -= item.price;
      this.playerHasSilencer = true;
      this.playerSilencerActive = true;
      this.lastAppliedGunState = '';
    } else if (item.drones) {
      this.clashCash -= item.price;
      this.playerDrones = Math.min(caps.maxDrones, this.playerDrones + item.drones);
    }

    this.sound.tone(860, 0.1, 'triangle', 0.13);
    this.setBanner(`🛒 Comprou ${item.name}!`);
    this.emitHud();
    return { ok: true, message: `${item.name} equipado!` };
  }

  private finishClashMatch(victory: boolean): void {
    const matchMode = this.loadout.matchMode;
    const rewardMult = matchMode === 'ranked' ? 1.25 : 1.0;
    const placement = victory ? 1 : 2;
    const coinsEarned = Math.round((this.kills * 45 + this.clashWinsA * 60 + (victory ? 260 : 75)) * rewardMult);
    const diamondsEarned = victory ? (matchMode === 'ranked' ? 10 : 6) : 1;
    const xpEarned = Math.round((this.kills * 35 + this.clashWinsA * 40 + (victory ? 190 : 60)) * rewardMult);
    const clashTotalPlayers =
      this.clashTeamSize === 1
        ? CLASH_1V1_PLAYERS
        : this.clashTeamSize === 2
          ? CLASH_2V2_PLAYERS
          : CLASH_MATCH_PLAYERS;
    const rpDelta =
      matchMode === 'ranked'
        ? calculateRankedDelta(placement, clashTotalPlayers, this.kills, this.rankedPoints, this.clashFormat)
        : 0;
    const newRankedPoints = Math.max(0, this.rankedPoints + rpDelta);
    const killer = this.player.lastAttacker;

    const summary: MatchSummary = {
      victory,
      placement,
      totalPlayers: clashTotalPlayers,
      kills: this.kills,
      headshots: this.headshots,
      damageDealt: Math.round(this.damageDealt),
      survivalSeconds: Math.round(this.matchTime),
      coinsEarned,
      diamondsEarned,
      xpEarned,
      squadSize: this.clashTeamSize,
      matchMode,
      rpDelta,
      newRankedPoints,
      likesReceived: this.matchLikes,
      killerId: killer ? killer.remoteId || killer.friendId || `bot_${killer.n}` : undefined,
      killerNick: killer ? killer.n : undefined,
      killerHero: killer?.heroLabel || undefined,
      killerIsReal: Boolean(killer?.remoteId),
      killerElitePass: Boolean(killer?.remoteHasElitePass),
    };

    this.inMatch = false;
    this.clashActive = false;
    this.clashShopOpen = false;
    this.activeRoomId = null;
    this.paused = false;
    this.fireHeld = false;
    this.viewModel.visible = false;
    this.mpClient?.leaveOnlineMatch();
    this.voice.leaveMatch();
    this.sound.setAmbience(false);
    this.sound.updateVehicleEngine(null);
    this.sound.clearNearbyVehicles();
    if (document.pointerLockElement) document.exitPointerLock();

    this.callbacks.onMatchEnd(summary);
  }

  private emitNotification(
    kind: GameNotificationKind,
    title: string,
    detail?: string,
    accent: GameNotificationItem['accent'] = 'amber',
  ): void {
    this.callbacks.onNotification?.({
      id: this.notifCounter++,
      kind,
      title,
      detail,
      accent,
      createdAt: Date.now(),
    });
  }

  private setBanner(msg: string): void {
    this.bannerMessage = msg;
    this.bannerTimer = 2.0;
    if (!msg) return;
    let kind: GameNotificationKind = 'system';
    let accent: GameNotificationItem['accent'] = 'cyan';
    if (msg.includes('eliminado') || msg.includes('ABATE')) {
      kind = 'kill';
      accent = 'red';
    } else if (msg.includes('DROP') || msg.includes('Drop')) {
      kind = 'drop';
      accent = 'amber';
    } else if (msg.includes('coletad') || msg.includes('Equipou') || msg.includes('Munição') || msg.includes('Supressor') || msg.includes('Silenciador')) {
      kind = 'loot';
      accent = 'emerald';
    } else if (msg.includes('Like') || msg.includes('curtiu')) {
      kind = 'like';
      accent = 'pink';
    } else if (msg.includes('Neblina') || msg.includes('Tempestade') || msg.includes('Zona')) {
      kind = 'zone';
      accent = 'amber';
    }
    this.emitNotification(kind, msg, undefined, accent);
  }

  private spawnParticles(pos: THREE.Vector3, color: number, count: number, speed: number): void {
    this.particleSystem.spawnBurst(pos, color, count, speed, this.loadout.particleDensity);
  }

  private spawnTracer(a: THREE.Vector3, b: THREE.Vector3, colorHex = 0xffee58): void {
    const dist = a.distanceTo(b);
    if (dist < 0.4) return;
    const mesh = new THREE.Mesh(_sharedTracerGeo, getTracerMat(colorHex));
    mesh.position.copy(a).lerp(b, 0.5);
    _tracerDir.subVectors(b, a).normalize();
    mesh.quaternion.setFromUnitVectors(
      _tracerUp.set(0, 0, 1),
      _tracerDir,
    );
    mesh.scale.set(1.65, 1.65, dist);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.095, maxLife: 0.095 });

    if (dist > 3.5 && this.tracers.length < 48) {
      const core = new THREE.Mesh(_sharedTracerGeo, getTracerMat(0xffffff));
      core.position.copy(mesh.position);
      core.quaternion.copy(mesh.quaternion);
      core.scale.set(0.7, 0.7, dist * 0.92);
      this.scene.add(core);
      this.tracers.push({ mesh: core, life: 0.06, maxLife: 0.06 });
    }
  }

  private pushOut(o: { x: number; y: number; z: number; hit: number }, r: number): void {
    this.world.pushOutCircle(o, r);
  }

  // Swept sub-stepped horizontal movement (0.18m max step — thinner than any wall!) to completely prevent wall, house, rock, and mountain tunneling
  private moveWithCollision(
    o: { x: number; y: number; z: number; hit: number },
    dx: number,
    dz: number,
    r: number,
  ): boolean {
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-5) {
      this.pushOut(o, r);
      return Boolean(o.hit);
    }
    const steps = Math.min(12, Math.max(1, Math.ceil(dist / 0.18)));
    const sx = dx / steps;
    const sz = dz / steps;
    let anyHit = false;
    for (let i = 0; i < steps; i++) {
      o.x += sx;
      o.z += sz;
      this.pushOut(o, r);
      if (o.hit) anyHit = true;
    }
    o.hit = anyHit ? 1 : 0;
    return anyHit;
  }

  // Smooth shortest-arc angular turn so bots & zombies never violently snap 180°
  private turnTowardAngle(current: number, target: number, maxStep: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) <= maxStep) return target;
    return current + Math.sign(diff) * maxStep;
  }

  private hasLineOfSight(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.15) return true;
    const inv = 1 / dist;
    const hit = this.world.raycastWorldSegment(ax, ay, az, dx * inv, dy * inv, dz * inv, dist - 0.08);
    return !hit.hit;
  }

  private openNearbyBotDoor(e: Actor, maxDistSq = 14.44): boolean {
    const doors = this.world.doors;
    for (let di = 0; di < doors.length; di++) {
      const dr = doors[di];
      if (dr.open || Math.abs(dr.y - e.y) > 2.6) continue;
      const ddx = dr.x - e.x;
      const ddz = dr.z - e.z;
      if (ddx * ddx + ddz * ddz < maxDistSq) {
        this.toggleDoor(dr, true);
        return true;
      }
    }
    return false;
  }

  private readonly botSteerOffsets = [0, 0.42, -0.42, 0.88, -0.88, 1.38, -1.38, 1.95, -1.95, Math.PI] as const;

  // Multi-angle fan steering with wall & steep-cliff guards so bots never walk blindly into house walls
  private findBestBotSteerYaw(e: Actor, desiredYaw: number): number {
    const sign = e.strafeSign >= 0 ? 1 : -1;
    const offsets = this.botSteerOffsets;
    for (let i = 0; i < offsets.length; i++) {
      const cand = desiredYaw + offsets[i] * sign;
      const sinC = Math.sin(cand);
      const cosC = Math.cos(cand);
      const p1x = e.x - sinC * 1.45;
      const p1z = e.z - cosC * 1.45;
      if (this.world.raycastColliders(p1x, e.y + 1.05, p1z)) continue;
      const h1 = this.world.surfaceHeight(p1x, p1z, e.y + 0.45);
      if (h1 > e.y + 1.12) continue;
      if (i < 7) {
        const p2x = e.x - sinC * 2.85;
        const p2z = e.z - cosC * 2.85;
        if (this.world.raycastColliders(p2x, e.y + 1.05, p2z)) continue;
      }
      return cand;
    }
    return desiredYaw + sign * 1.65;
  }

  // Actively steer bots out through real house doorways & resolve interior furniture/corner traps cleanly
  private triggerBotHouseEscape(e: Actor, desiredYaw: number, urgentSafe: boolean): void {
    this.openNearbyBotDoor(e, 18.5);
    const desFx = -Math.sin(desiredYaw);
    const desFz = -Math.cos(desiredYaw);
    let bestDoor: DoorObj | null = null;
    let bestScore = Infinity;
    const doors = this.world.doors;
    for (let di = 0; di < doors.length; di++) {
      const dr = doors[di];
      if (Math.abs(dr.y - e.y) > 2.8) continue;
      const dx = dr.x - e.x;
      const dz = dr.z - e.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 441 || dSq < 0.36) continue; // within 21m, not already standing dead-center
      const dist = Math.sqrt(dSq);
      const align = (dx * desFx + dz * desFz) / dist;
      const alignBonus = urgentSafe ? align * 6.5 : align * 3.5;
      const score = dist - alignBonus;
      if (score < bestScore) {
        bestScore = score;
        bestDoor = dr;
      }
    }

    if (bestDoor) {
      if (!bestDoor.open) {
        const ddx = bestDoor.x - e.x;
        const ddz = bestDoor.z - e.z;
        if (ddx * ddx + ddz * ddz < 25) {
          this.toggleDoor(bestDoor, true);
        }
      }
      const dx = bestDoor.x - e.x;
      const dz = bestDoor.z - e.z;
      const dist = Math.max(0.5, Math.hypot(dx, dz));
      const nx = dx / dist;
      const nz = dz / dist;
      // Place exit waypoint 2.1m past the doorway threshold so the bot walks completely outside/through
      e.doorEscapeX = bestDoor.x + nx * 2.1;
      e.doorEscapeZ = bestDoor.z + nz * 2.1;
      e.doorEscapeTimer = 2.6;
      e.avoidYaw = Math.atan2(-(e.doorEscapeX - e.x), -(e.doorEscapeZ - e.z));
      e.avoidTimer = 0.75;
    } else {
      const bestYaw = this.findBestBotSteerYaw(e, desiredYaw + e.strafeSign * 0.9);
      e.avoidYaw = bestYaw;
      e.avoidTimer = 0.75;
    }

    // Progressive unstuck: if wedged in a tight house corner/furniture for > 1.35s, drop unreachable loot & step into open space
    if ((e.stuckTime ?? 0) > 1.35) {
      if (e.botLootKind) {
        e.botLootKind = null;
        e.lootIgnoreTimer = 5.5;
      }
      e.strafeSign = -e.strafeSign;
      if ((e.stuckTime ?? 0) > 1.85) {
        const baseYaw =
          bestDoor !== null
            ? Math.atan2(-(bestDoor.x - e.x), -(bestDoor.z - e.z))
            : desiredYaw;
        for (let k = 0; k < 8; k++) {
          const ang = baseYaw + k * (Math.PI * 0.25);
          const tx = e.x - Math.sin(ang) * 2.1;
          const tz = e.z - Math.cos(ang) * 2.1;
          if (!this.world.raycastColliders(tx, e.y + 1.05, tz)) {
            const ty = this.world.surfaceHeight(tx, tz, e.y + 0.6);
            if (ty <= e.y + 1.1 && ty >= e.y - 4.0) {
              e.x = tx;
              e.z = tz;
              e.y = ty;
              this.pushOut(e, 0.62);
              e.stuckTime = 0;
              e.avoidYaw = ang;
              e.avoidTimer = 0.85;
              break;
            }
          }
        }
      }
    }
  }

  private getBotWeaponPower(wIdx: number): number {
    if (wIdx < 0 || wIdx >= WEAPONS.length) return -1;
    const w = WEAPONS[wIdx];
    return (w.auto ? 22 : 10) + w.dmg * Math.min(w.pel, 3) * 0.45 + w.rng * 0.22 + (w.mag >= 20 ? 12 : 0);
  }

  private breakGlassWindow(winId: number, hitPos: THREE.Vector3): void {
    const win = this.world.glassWindows[winId];
    if (!win || win.broken) return;
    this.world.setGlassWindowBroken(winId, true);
    this.particleSystem.spawnGlassShatter(hitPos, this.loadout.particleDensity);
    const sp = this.computeSpatialAudio(win.x, win.z);
    if (sp.dist < 95) {
      this.sound.playGlassBreak(Math.max(0.12, 1 - sp.dist / 95), sp.pan);
    }
  }

  private raycastShot(origin: THREE.Vector3, dir: THREE.Vector3, ignore: Actor, maxDist: number): {
    p: THREE.Vector3;
    b?: ColliderBox;
    e?: Actor;
    z?: ZombieEntity;
    hs?: boolean;
  } {
    // 1. Exact continuous world intersection (walls, closed doors, ice walls, floors/roofs, terrain)
    // Eliminates thin-wall tunneling and point-blank wall penetration completely.
    const worldHit = this.world.raycastWorldSegment(
      origin.x,
      origin.y,
      origin.z,
      dir.x,
      dir.y,
      dir.z,
      maxDist,
    );
    let bestT = worldHit.hit ? worldHit.t : maxDist;
    let hitBox: ColliderBox | undefined = worldHit.hit ? worldHit.box : undefined;
    let hitActor: Actor | undefined;
    let hitZombie: ZombieEntity | undefined;
    let hitHs = false;

    const ox0 = origin.x;
    const oy0 = origin.y;
    const oz0 = origin.z;
    const dx = dir.x;
    const dy = dir.y;
    const dz = dir.z;
    const aXZ = dx * dx + dz * dz;

    // 2. Analytic Ray-Cylinder intersection against living enemy actors strictly in [0.04, bestT]
    const actors = this.actors;
    const actorRadSq = 0.62 * 0.62;
    for (let j = 0; j < actors.length; j++) {
      const e = actors[j];
      if (e === ignore || e.team === ignore.team || e.hp <= 0) continue;
      const rx = ox0 - e.x;
      const rz = oz0 - e.z;
      let tCand = -1;
      if (aXZ > 1e-6) {
        const bXZ = rx * dx + rz * dz;
        const cXZ = rx * rx + rz * rz - actorRadSq;
        const disc = bXZ * bXZ - aXZ * cXZ;
        if (disc < 0) continue;
        const sq = Math.sqrt(disc);
        const t1 = (-bXZ - sq) / aXZ;
        const t2 = (-bXZ + sq) / aXZ;
        if (t2 < 0.04 || t1 > bestT) continue;
        tCand = t1 >= 0.04 ? t1 : Math.min(bestT, Math.max(0.04, (t1 + t2) * 0.5));
      } else {
        if (rx * rx + rz * rz > actorRadSq) continue;
        if (Math.abs(dy) < 1e-6) continue;
        const tTop = (e.y + e.hh - oy0) / dy;
        const tBot = (e.y - oy0) / dy;
        const tMin = Math.min(tTop, tBot);
        if (tMin >= 0.04 && tMin <= bestT) tCand = tMin;
      }
      if (tCand >= 0.04 && tCand < bestT) {
        const hitY = oy0 + dy * tCand;
        if (hitY >= e.y && hitY <= e.y + e.hh) {
          bestT = tCand;
          hitActor = e;
          hitZombie = undefined;
          hitBox = undefined;
          hitHs = hitY > e.y + Math.min(1.4, e.hh - 0.50);
        }
      }
    }

    // 3. Analytic Ray-Cylinder intersection against living zombies strictly in [0.04, bestT]
    const zombies = this.zombies;
    const zombieRadSq = 0.68 * 0.68;
    for (let zi = 0; zi < zombies.length; zi++) {
      const z = zombies[zi];
      if (z.hp <= 0) continue;
      const rx = ox0 - z.x;
      const rz = oz0 - z.z;
      let tCand = -1;
      if (aXZ > 1e-6) {
        const bXZ = rx * dx + rz * dz;
        const cXZ = rx * rx + rz * rz - zombieRadSq;
        const disc = bXZ * bXZ - aXZ * cXZ;
        if (disc < 0) continue;
        const sq = Math.sqrt(disc);
        const t1 = (-bXZ - sq) / aXZ;
        const t2 = (-bXZ + sq) / aXZ;
        if (t2 < 0.04 || t1 > bestT) continue;
        tCand = t1 >= 0.04 ? t1 : Math.min(bestT, Math.max(0.04, (t1 + t2) * 0.5));
      } else {
        if (rx * rx + rz * rz > zombieRadSq) continue;
        if (Math.abs(dy) < 1e-6) continue;
        const tTop = (z.y + 2.15 - oy0) / dy;
        const tBot = (z.y - oy0) / dy;
        const tMin = Math.min(tTop, tBot);
        if (tMin >= 0.04 && tMin <= bestT) tCand = tMin;
      }
      if (tCand >= 0.04 && tCand < bestT) {
        const hitY = oy0 + dy * tCand;
        if (hitY >= z.y && hitY <= z.y + 2.15) {
          bestT = tCand;
          hitZombie = z;
          hitActor = undefined;
          hitBox = undefined;
          hitHs = hitY > z.y + 1.48;
        }
      }
    }

    _vRay.set(ox0 + dx * bestT, oy0 + dy * bestT, oz0 + dz * bestT);
    return { p: _vRay, b: hitBox, e: hitActor, z: hitZombie, hs: hitHs };
  }

  private spawnOneZombie(x: number, z: number, variant: 0 | 1 | 2 | 3): void {
    const half = this.world.halfSize;
    const cx = Math.max(-half + 20, Math.min(half - 20, x));
    const cz = Math.max(-half + 20, Math.min(half - 20, z));
    const cy = this.world.groundHeight(cx, cz);
    const zg = buildZombie(variant);
    zg.position.set(cx, cy, cz);
    this.scene.add(zg);
    this.dynamicObjs.push(zg);

    const stats = [
      { hp: 120, spd: 4.3, dmg: 16 }, // 0: Militar Infectado
      { hp: 110, spd: 4.5, dmg: 18 }, // 1: Cientista Tóxico
      { hp: 180, spd: 3.6, dmg: 24 }, // 2: Mutante Blindado
      { hp: 95, spd: 5.7, dmg: 15 },  // 3: Corredor Sanguinário
    ][variant];

    this.zombies.push({
      id: `z_${this.zombieIdCounter++}`,
      g: zg,
      variant,
      x: cx,
      y: cy,
      z: cz,
      yaw: rnd(0, Math.PI * 2),
      hp: stats.hp,
      maxHp: stats.hp,
      speed: stats.spd,
      dmg: stats.dmg,
      attackCd: rnd(0.2, 0.8),
      swipeAnim: 0,
      roamDir: rnd(0, Math.PI * 2),
      roamTimer: rnd(1.5, 4.5),
      phase: rnd(0, Math.PI * 2),
      hitFlash: 0,
      hit: 0,
    });
  }

  private spawnMatchZombies(isClash: boolean): void {
    if (isClash) {
      // A Ilha, Bermuda, Ilha Tropical & Novo Recomeço 1v1/2v2/4v4 are pure competitive team arenas without stray zombies
      if (this.world.mapId === 'a_ilha' || this.world.mapId === 'bermuda' || this.world.mapId === 'ilha_tropical' || this.world.mapId === 'novo_recomeco') return;
      const clashSpots: [number, number][] = [
        [-22, -6],
        [22, 6],
        [-12, 16],
        [12, -16],
        [0, 20],
        [0, -20],
      ];
      clashSpots.forEach(([sx, sz], idx) => {
        this.spawnOneZombie(this.clashArenaCenter.x + sx, this.clashArenaCenter.z + sz, (idx % 4) as 0 | 1 | 2 | 3);
      });
      return;
    }

    const islandSpots: [number, number][] =
      this.world.mapId === 'a_ilha' && this.world.aIlhaData
        ? this.world.aIlhaData.pois
            .filter((pt) => this.world.groundHeight(pt.wx, pt.wz) > this.world.waterLevel + 0.8)
            .slice(0, 14)
            .map((pt) => [pt.wx, pt.wz] as [number, number])
        : this.world.mapId === 'novo_recomeco'
        ? [
            [-445, -215], // Bosque Noroeste
            [-320, -390], // Enseada Norte
            [35, -355],   // Morro Norte Fazendas
            [445, -235],  // Mirante Leste
            [365, -25],   // Vila Leste
            [222, 148],   // Delegacia Central
            [-285, 25],   // Favela do Morro
            [-450, 355],  // Farol Sudoeste
            [35, 425],    // Porto Sul
            [-225, 520],  // Praia Dourada Sul
            [495, 225],   // Praia Dourada Leste
            [35, -15],    // Cidade Central
          ]
        : this.world.mapId === 'ilha_tropical'
          ? [
              [-185, -185],
              [185, -185],
              [-185, 18],
              [185, 18],
              [-190, 225],
              [190, 225],
              [-320, -280],
              [320, -280],
              [-390, 80],
              [390, 80],
              [-240, 480],
              [240, 480],
              [-140, -350],
              [140, -350],
            ]
          : [
            [355, -245], // Floresta Densa
            [372, -318], // Cachoeira da Serra
            [340, -285], // Floresta Densa II
            [-430, -330], // Serra das Montanhas
            [-340, -285], // Graveyard
            [-285, -45], // Base Aérea Militar
            [-238, 220], // Hospital Central
            [-135, 38], // Clock Tower
            [78, -32], // Peak
            [-18, 170], // Bimasakti Strip
            [115, 355], // Factory
            [-145, 340], // Pochinok
            [-220, 505], // Mars Electric
            [485, -445], // Mill
            [330, 62], // Kotatua
            [-410, 360], // Montanha Sudoeste
            [210, -135], // Plantation
            [-480, -455], // Observatory
          ];
    islandSpots.forEach(([bx, bz], idx) => {
      const ox = bx + rnd(-18, 18);
      const oz = bz + rnd(-18, 18);
      this.spawnOneZombie(ox, oz, (idx % 4) as 0 | 1 | 2 | 3);
    });
  }

  private hurtZombie(z: ZombieEntity, dmg: number, by: Actor | null, isHeadshot: boolean): void {
    if (z.hp <= 0) return;
    const finalDmg = dmg * (isHeadshot ? 2.0 : 1.0);
    z.hp -= finalDmg;
    z.hitFlash = 0.16;

    if (by === this.player) {
      this.damageDealt += finalDmg;
      this.sound.hitMarker(isHeadshot);
      this.hitMarker = isHeadshot ? 'head' : 'body';
      this.hitMarkerTimer = 0.16;
      _v2.set(z.x, z.y + (isHeadshot ? 2.15 : 1.55), z.z);
      this.spawnFloatingDamage(_v2, finalDmg, isHeadshot, {
        kind: isHeadshot ? 'crit' : 'normal',
        isLethal: z.hp <= 0,
      });
      if (isHeadshot || z.hp <= 0) {
        this.impactPulse = Math.min(1, this.impactPulse + (isHeadshot ? 0.65 : 0.45));
      }
    }

    if (z.hp <= 0) {
      this.particleSystem.spawnImpactBurst(
        _v2.set(z.x, z.y + 1.2, z.z),
        true,
        true,
        this.loadout.particleDensity,
      );
      this.scene.remove(z.g);
      const idx = this.zombies.indexOf(z);
      if (idx >= 0) this.zombies.splice(idx, 1);

      if (by === this.player) {
        this.kills++;
        this.matchTokens += 150;
        if (isHeadshot) this.headshots++;
        this.sound.killStinger();
        this.setBanner(`☠ ${z.g.skinName} eliminado!${isHeadshot ? ' (HEADSHOT)' : ''}`);
      }
      if (by) {
        this.callbacks.onKillFeed({
          id: this.feedCounter++,
          killer: by === this.player ? this.player.n : by.n,
          victim: `☠ ${z.g.skinName}`,
          weaponIndex: by.w >= 0 ? by.w : null,
          isMe: by === this.player,
          isHeadshot,
          killerElitePass: by === this.player ? this.hasElitePass : Boolean(by.remoteHasElitePass),
          killerVerified: by === this.player ? Boolean(this.loadout.vf) : Boolean(by.remoteVerified),
        });
      }
      // Drop tactical loot when a zombie dies (45% chance of Thermal IR 4x/8x scope!)
      if (Math.random() < 0.45) {
        const tv: 4 | 5 = Math.random() < 0.45 ? 5 : 4;
        this.spawnAttachmentPickup(z.x, z.z, 'scope', tv, 'ground');
      } else {
        const mg = buildMedkitPickupMesh();
        const my = this.world.groundHeight(z.x, z.z) + 0.14;
        mg.position.set(z.x, my, z.z);
        this.scene.add(mg);
        this.dynamicObjs.push(mg);
        this.consumablePickups.push({ g: mg, x: z.x, z: z.z, y: my, kind: 'medkit' });
      }
      // In Bermuda, schedule a fresh wilderness zombie respawn after 16s
      if (!this.clashActive) {
        this.zombieRespawnTimers.push(16);
      }
    }
  }

  private stepZombies(dt: number): void {
    if (this.clashActive && this.clashPhase !== 'combat') return;

    // Handle wilderness zombie respawns in Bermuda
    if (!this.clashActive && this.zombieRespawnTimers.length > 0 && this.zombies.length < 18) {
      for (let ri = this.zombieRespawnTimers.length - 1; ri >= 0; ri--) {
        this.zombieRespawnTimers[ri] -= dt;
        if (this.zombieRespawnTimers[ri] <= 0) {
          this.zombieRespawnTimers.splice(ri, 1);
          const ang = rnd(0, Math.PI * 2);
          const rad = rnd(65, Math.min(240, this.zoneRadius * 0.72));
          const sx = this.zoneCenter.x + Math.cos(ang) * rad;
          const sz = this.zoneCenter.z + Math.sin(ang) * rad;
          this.spawnOneZombie(sx, sz, ((Math.random() * 4) | 0) as 0 | 1 | 2 | 3);
        }
      }
    }

    const p = this.player;
    const half = this.world.halfSize;
    const actors = this.actors;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      if (z.attackCd > 0) z.attackCd = Math.max(0, z.attackCd - dt);
      if (z.swipeAnim > 0) z.swipeAnim = Math.max(0, z.swipeAnim - dt * 2.4);
      if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - dt);

      const pdx = z.x - p.x;
      const pdz = z.z - p.z;
      const distPlayerSq = pdx * pdx + pdz * pdz;
      z.g.visible = distPlayerSq < 28900; // 170m visibility cull for locked FPS
      if (distPlayerSq > 48400) continue; // > 220m sleep

      // Detect closest living actor (Player OR AI Bot — zombies attack EVERYONE!)
      let target: Actor | null = null;
      let bestDistSq = 64 * 64;
      for (let ai = 0; ai < actors.length; ai++) {
        const a = actors[ai];
        if (a.hp <= 0 || a.air > 0 || a.veh) continue;
        const adx = a.x - z.x;
        const adz = a.z - z.z;
        const dSq = adx * adx + adz * adz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          target = a;
        }
      }

      let chasing = false;
      if (target) {
        chasing = true;
        const adx = target.x - z.x;
        const adz = target.z - z.z;
        const dist = Math.sqrt(bestDistSq);
        const desiredYaw = Math.atan2(-adx, -adz);
        z.yaw = this.turnTowardAngle(z.yaw, desiredYaw, dt * 7.5);

        if (dist > 1.75) {
          this.moveWithCollision(z, -Math.sin(z.yaw) * z.speed * dt, -Math.cos(z.yaw) * z.speed * dt, 0.55);
        } else {
          this.pushOut(z, 0.55);
        }
        if (dist < 2.2 && z.attackCd <= 0) {
          z.attackCd = z.variant === 3 ? 0.78 : 1.05;
          z.swipeAnim = 1.0;
          if (distPlayerSq < 1225) {
            this.sound.tone(92 + z.variant * 14, 0.22, 'sawtooth', Math.max(0.05, (1 - Math.sqrt(distPlayerSq) / 35) * 0.22));
          }
          // Apply real zombie claw damage to Player OR Bot
          if (target === p) {
            this.damageDirRad = -(Math.atan2(-(z.x - p.x), -(z.z - p.z)) - p.yaw);
            this.damageDirTimer = 0.75;
          }
          this.lastHeadshotFlag = false;
          this.hurtActor(target, z.dmg, null);
        }
      } else {
        z.roamTimer -= dt;
        if (z.roamTimer <= 0) {
          z.roamDir = rnd(0, Math.PI * 2);
          z.roamTimer = rnd(2.2, 5.2);
        }
        z.yaw = this.turnTowardAngle(z.yaw, z.roamDir, dt * 5.0);
        this.moveWithCollision(z, -Math.sin(z.yaw) * (z.speed * 0.36) * dt, -Math.cos(z.yaw) * (z.speed * 0.36) * dt, 0.55);
      }

      if (z.hit) {
        z.roamDir += 1.45;
      }
      z.x = Math.max(6 - half, Math.min(half - 6, z.x));
      z.z = Math.max(6 - half, Math.min(half - 6, z.z));
      const nextZy = this.world.surfaceHeight(z.x, z.z, z.y + 0.45);
      if (nextZy <= z.y + 1.15) z.y = nextZy;

      z.g.position.set(z.x, z.y, z.z);
      z.g.rotation.y = z.yaw;

      // Animate zombie shamble/sprint gait, hunched sway, head twitch & claw swipe!
      if (z.g.visible) {
        const rate = chasing ? z.speed * 1.9 : 3.4;
        z.phase += dt * rate;
        const s = Math.sin(z.phase);
        const c = Math.cos(z.phase);
        z.g.legs[0].rotation.x = s * (chasing ? 0.68 : 0.34);
        z.g.legs[1].rotation.x = -s * (chasing ? 0.68 : 0.34);
        z.g.upperBody.rotation.x = (chasing ? 0.28 : 0.16) + Math.abs(s) * 0.08;
        z.g.upperBody.rotation.z = c * (chasing ? 0.12 : 0.06);
        z.g.headGroup.rotation.z = Math.sin(z.phase * 0.5 + z.variant) * 0.22;
        z.g.headGroup.rotation.x = -0.18 + Math.sin(z.phase * 1.3) * 0.08;
        const swipe = Math.sin(z.swipeAnim * Math.PI);
        z.g.rightArm.rotation.x = -0.22 + c * 0.24 - swipe * 1.15;
        z.g.leftArm.rotation.x = -0.22 - c * 0.24 - swipe * 0.85;
      }
    }
  }

  private spawnFloatingDamage(
    worldPos: THREE.Vector3,
    amount: number,
    isHeadshot: boolean,
    opts?: {
      kind?: NonNullable<DamageNumberItem['kind']>;
      isLethal?: boolean;
      armorAbsorbed?: boolean;
    },
  ): void {
    const rounded = Math.round(amount);
    if (rounded < 1) return;
    this._dmgProj.copy(worldPos).project(this.camera);
    if (this._dmgProj.z > 1 || this._dmgProj.z < -1) return;

    const dist = this.camera.position.distanceTo(worldPos);
    const now = performance.now();
    if (now - this.lastDmgSpawnAt <= 360) {
      this.dmgBurstIndex = (this.dmgBurstIndex + 1) % 8;
    } else {
      this.dmgBurstIndex = 0;
    }
    this.lastDmgSpawnAt = now;

    const kind: NonNullable<DamageNumberItem['kind']> =
      opts?.kind ?? (isHeadshot ? 'crit' : 'normal');
    const isCrit = kind === 'crit' || isHeadshot;
    const isLethal = Boolean(opts?.isLethal);

    // Tactical alternating fan-out so rapid bursts spread cleanly in left/right ballistic arcs
    const laneSign = this.dmgBurstIndex % 2 === 0 ? 1 : -1;
    const laneTier = Math.floor(this.dmgBurstIndex / 2);
    const baseSpread = isCrit ? 16 + laneTier * 14 : 22 + laneTier * 16;
    const spreadX = laneSign * (baseSpread + rnd(-4, 9));
    const peakY = -(isCrit ? 76 + laneTier * 8 + rnd(0, 12) : 52 + laneTier * 7 + rnd(0, 10));
    const driftY = peakY + (isCrit ? 18 : 16);
    const tiltDeg = laneSign * (isCrit ? rnd(2.0, 5.2) : rnd(1.8, 6.2));
    const scalePeak = isLethal ? 1.56 : isCrit ? 1.46 : 1.24;

    const vw = this.viewportW || getLogicalViewportSize().width;
    const vh = this.viewportH || getLogicalViewportSize().height;
    const rawX = (this._dmgProj.x * 0.5 + 0.5) * vw + laneSign * (4 + laneTier * 3);
    const rawY = (-this._dmgProj.y * 0.5 + 0.5) * vh - (isCrit ? 14 : 4);
    const clampedX = Math.max(44, Math.min(vw - 44, rawX));
    const clampedY = Math.max(64, Math.min(vh - 72, rawY));

    this.callbacks.onDamageNumber({
      id: this.dmgCounter++,
      x: clampedX,
      y: clampedY,
      amount: rounded,
      isHeadshot,
      isIncoming: false,
      kind,
      isLethal,
      armorAbsorbed: opts?.armorAbsorbed,
      spreadX,
      peakY,
      driftY,
      tiltDeg,
      scalePeak,
      distanceM: Math.round(dist),
      comboIndex: this.dmgBurstIndex,
    });
  }

  private iceHit(
    b: ColliderBox | undefined,
    dmg: number,
    hitPoint?: THREE.Vector3,
    fromPlayer = false,
  ): void {
    if (!b || !b.ice || !b.m || b.hp === undefined) return;
    b.hp -= dmg;
    if (b.m.userData) {
      b.m.userData.hp = Math.max(0, b.hp);
    }
    if (fromPlayer && hitPoint) {
      this.spawnFloatingDamage(hitPoint, dmg, false, { kind: 'gloo', isLethal: b.hp <= 0 });
      this.sound.hitMarker(false);
      this.hitMarker = 'body';
      this.hitMarkerTimer = 0.12;
      this.spawnParticles(hitPoint, 0x38bdf8, 5, 4.5);
    }
    const mat = b.m.material as THREE.MeshStandardMaterial;
    const maxHp = this.clashActive ? 300 : 180;
    mat.opacity = 0.25 + 0.58 * Math.max(0, Math.min(1, b.hp / maxHp));
    if (b.hp <= 0) {
      this.spawnParticles(b.m.position, 0x00e5ff, 14, 7.5);
      this.scene.remove(b.m);
      this.world.removeDynamicCollider(b);
      this.sound.tone(500, 0.2, 'triangle', 0.14);
    }
  }

  private hurtActor(e: Actor, dmg: number, by: Actor | null, hitPoint?: THREE.Vector3): void {
    if (e.hp <= 0) return;
    if (this.trainingMode && e === this.player) {
      this.player.hp = Math.max(25, this.player.hp);
      return;
    }
    if (this.activeCustomRules?.headshotOnly && by && !this.lastHeadshotFlag && dmg >= 1) {
      if (by === this.player) {
        this.setBanner('🎯 Sala Só Capa — Apenas tiros na cabeça causam dano!');
      }
      return;
    }
    if (this.clashActive && this.clashPhase !== 'combat') return;
    if (e.team === 0 && this.player.air > 0) return;
    if (by && e !== by && e.team === by.team) return;
    if (e === this.player && dmg >= 2 && this.matchEmoteId) {
      this.stopEmote();
    }
    if (e !== this.player && by && dmg >= 1) {
      e.flinchTimer = 0.16;
      const fdx = e.x - by.x;
      const fdz = e.z - by.z;
      const flen = Math.max(0.01, Math.hypot(fdx, fdz));
      e.flinchDirX = fdx / flen;
      e.flinchDirZ = fdz / flen;
    }

    // Remote real human player targets are server-authoritative via match:hit
    if (e.remoteId) {
      if (by === this.player && dmg >= 1) {
        this.damageDealt += dmg;
        const isHead = this.lastHeadshotFlag;
        const armorAbsorbed = e.ar > 0 && !isHead;
        const willBreakArmor = armorAbsorbed && e.ar <= dmg * 0.65;
        const estEffective = armorAbsorbed ? Math.max(1, dmg - Math.min(e.ar, dmg * 0.65)) : dmg;
        const hitOpts = {
          kind: (isHead ? 'crit' : willBreakArmor ? 'armor_break' : 'normal') as NonNullable<DamageNumberItem['kind']>,
          isLethal: e.hp - estEffective <= 0,
          armorAbsorbed: armorAbsorbed && !willBreakArmor,
        };
        if (hitPoint) {
          this.spawnFloatingDamage(hitPoint, dmg, isHead, hitOpts);
        } else {
          _v2.set(e.x, (e.y || 0) + (isHead ? 1.85 : 1.35), e.z);
          this.spawnFloatingDamage(_v2, dmg, isHead, hitOpts);
        }
        if (hitOpts.isLethal) {
          this.hitMarker = 'kill';
          this.hitMarkerTimer = 0.28;
          this.sound.hitMarker(isHead, armorAbsorbed, true, willBreakArmor);
          this.sound.playCodmKillStinger(isHead, this.kills + 1);
          this.triggerCodmKillMedal(isHead);
        } else if (isHead) {
          this.hitMarker = 'head';
          this.hitMarkerTimer = 0.22;
        } else if (willBreakArmor || armorAbsorbed) {
          this.hitMarker = 'armor';
          this.hitMarkerTimer = willBreakArmor ? 0.22 : 0.16;
          if (willBreakArmor) {
            this.sound.hitMarker(false, true, false, true);
            this.setCodmMedal('COLETE QUEBRADO', 'ARMADURA ROMPIDA', 'cyan');
          }
        }
        if (isHead || hitOpts.isLethal) {
          this.impactPulse = Math.min(1, this.impactPulse + (isHead ? 0.65 : 0.48));
          this.haptics.enabled = Boolean(this.loadout.vb);
          if (isHead) {
            this.sound.playHeadshotConfirm();
            this.haptics.headshot();
          } else if (hitOpts.isLethal) {
            this.haptics.elimination();
          }
        }
        if (willBreakArmor) {
          this.haptics.enabled = Boolean(this.loadout.vb);
          this.haptics.armorBreak();
        }
        if (this.activeRoomId && this.mpClient?.isConnected()) {
          this.mpClient.sendHit(
            e.remoteId,
            dmg,
            isHead,
            this.player.w >= 0 ? this.player.w : null,
          );
        }
      }
      return;
    }

    let enemyHadArmor = false;
    let enemyArmorBroken = false;
    if (e !== this.player && dmg >= 1 && by && e.ar > 0) {
      enemyHadArmor = true;
      const absorbed = Math.min(e.ar, dmg * 0.55);
      e.ar -= absorbed;
      dmg = Math.max(1, dmg - absorbed);
      if (e.ar < 0.01) {
        e.ar = 0;
        enemyArmorBroken = true;
      }
    }

    if (by === this.player && e !== this.player && dmg >= 1) {
      this.damageDealt += dmg;
      const isHead = this.lastHeadshotFlag;
      const isLethal = e.hp - dmg <= 0;
      const hitOpts = {
        kind: (isHead ? 'crit' : enemyArmorBroken ? 'armor_break' : 'normal') as NonNullable<DamageNumberItem['kind']>,
        isLethal,
        armorAbsorbed: enemyHadArmor && !enemyArmorBroken && !isHead,
      };
      if (hitPoint) {
        this.spawnFloatingDamage(hitPoint, dmg, isHead, hitOpts);
      } else {
        _v2.set(e.x, (e.y || 0) + (isHead ? 1.85 : 1.35), e.z);
        this.spawnFloatingDamage(_v2, dmg, isHead, hitOpts);
      }
      if (isLethal) {
        this.hitMarker = 'kill';
        this.hitMarkerTimer = 0.28;
        this.sound.hitMarker(isHead, enemyHadArmor, true, enemyArmorBroken);
        this.sound.playCodmKillStinger(isHead, this.kills + 1);
        this.triggerCodmKillMedal(isHead);
      } else if (isHead) {
        this.hitMarker = 'head';
        this.hitMarkerTimer = 0.22;
      } else if (enemyArmorBroken || enemyHadArmor) {
        this.hitMarker = 'armor';
        this.hitMarkerTimer = enemyArmorBroken ? 0.22 : 0.16;
        if (enemyArmorBroken) {
          this.sound.hitMarker(false, true, false, true);
          this.setCodmMedal('COLETE QUEBRADO', 'ARMADURA ROMPIDA', 'cyan');
        }
      }
      if (isHead || isLethal) {
        this.impactPulse = Math.min(1, this.impactPulse + (isHead ? 0.65 : 0.48));
        this.haptics.enabled = Boolean(this.loadout.vb);
        if (isHead) {
          this.sound.playHeadshotConfirm();
          this.haptics.headshot();
        } else if (isLethal) {
          this.haptics.elimination();
        }
      }
      if (enemyArmorBroken) {
        this.sound.playArmorBreak();
        this.haptics.enabled = Boolean(this.loadout.vb);
        this.haptics.armorBreak();
      }
    } else if (e === this.player && by && dmg >= 1) {
      this.callbacks.onDamageNumber({
        id: this.dmgCounter++,
        x: (rnd(-0.14, 0.14) * 0.5 + 0.5) * (this.viewportW || getLogicalViewportSize().width),
        y: 0.62 * (this.viewportH || getLogicalViewportSize().height),
        amount: Math.round(dmg),
        isHeadshot: false,
        isIncoming: true,
        kind: 'incoming',
        spreadX: rnd(-34, 34),
        distanceM: Math.round(Math.hypot(by.x - e.x, by.z - e.z)),
      });
    }

    if (e === this.player && dmg >= 1) {
      const prevAr = this.player.ar;
      this.haptics.enabled = Boolean(this.loadout.vb);
      if (by && this.player.ar > 0) {
        const absorbed = Math.min(this.player.ar, dmg * 0.7);
        this.player.ar -= absorbed;
        dmg -= absorbed;
        if (prevAr > 0 && this.player.ar <= 0.01) {
          this.player.ar = 0;
          this.sound.playArmorBreak();
          this.haptics.armorBreak();
          this.chromaImpulse = Math.min(1, this.chromaImpulse + 0.55);
          this.camShake = Math.min(1, this.camShake + 0.35);
        } else {
          this.sound.tone(1600, 0.05, 'square', 0.08);
        }
      }
      this.player.hl = 0;
      if (this.droneState) {
        this.stopReconDrone('🛸 Dano recebido! Controle do drone encerrado');
      }
      this.sound.tone(130, 0.15, 'square', 0.15);
      this.haptics.incomingHit(dmg);
      if (by) {
        this.damageDirRad = -(Math.atan2(-(by.x - this.player.x), -(by.z - this.player.z)) - this.player.yaw);
        this.damageDirTimer = 0.7;
      }
      this.damageFlash = 0.55;
      this.camShake = Math.min(1, this.camShake + Math.min(0.45, dmg * 0.014));
      this.chromaImpulse = Math.min(1, this.chromaImpulse + Math.min(0.7, dmg * 0.018));
    }

    if (by && by !== e) {
      e.lastAttacker = by;
    }

    e.hp -= dmg;
    if (e.hp <= 0) {
      // Downed (Knocked) state for player if alive ally exists in Squad/Clash
      if (e === this.player && !e.downed && !this.trainingMode) {
        const hasAliveAlly = this.actors.some((a) => a !== this.player && a.team === 0 && a.hp > 0);
        if (hasAliveAlly) {
          e.downed = true;
          e.hp = 1;
          e.bleedHp = 100;
          e.ads = 0;
          e.cr = 1;
          this.reviveProgress = 0;
          this.reviverName = undefined;
          this.setBanner('🩸 Você foi derrubado! Rasteje para cobertura enquanto seu aliado te reanima!');
          this.sound.tone(180, 0.28, 'sawtooth', 0.18);
          return;
        }
      }
      if (e === this.player) {
        const distM = by ? Math.round(Math.hypot(by.x - e.x, by.z - e.z)) : 0;
        const killerWeaponIdx = by && by.w >= 0 ? by.w : null;
        this.lastKillcamRecap = {
          killerNick: by ? by.n : 'Zona Segura',
          killerHero: by ? by.heroLabel || by.n : 'Zona Segura',
          weaponName: killerWeaponIdx !== null ? WEAPONS[killerWeaponIdx]?.n || 'Fuzil' : 'Zona',
          distanceM: distM,
          isHeadshot: Boolean(this.lastHeadshotFlag),
          killerHpRemaining: by ? Math.max(0, Math.round(by.hp)) : 0,
          damageFatal: Math.round(dmg),
        };
      }
      const killerSkin =
        by === this.player && by.w >= 0 ? WEAPON_SKINS[this.resolvePlayerWeaponSkin(by.w)] : undefined;
      const isRoyaleLegendaryKill = Boolean(
        killerSkin?.isRoyaleLegendary ||
          killerSkin?.effectType === 'royale_inferno' ||
          killerSkin?.finish === 'fire',
      );

      this.callbacks.onKillFeed({
        id: this.feedCounter++,
        killer: by ? (by === this.player ? this.player.n : by.n) : 'Zona',
        victim: e === this.player ? this.player.n : e.n,
        weaponIndex: by && by.w >= 0 ? by.w : null,
        isMe: by === this.player,
        isHeadshot: by === this.player && this.lastHeadshotFlag,
        killerElitePass: by === this.player ? this.hasElitePass : Boolean(by?.remoteHasElitePass),
        victimElitePass: e === this.player ? this.hasElitePass : Boolean(e.remoteHasElitePass),
        killerVerified: by === this.player ? Boolean(this.loadout.vf) : Boolean(by?.remoteVerified),
        victimVerified: e === this.player ? Boolean(this.loadout.vf) : Boolean(e.remoteVerified),
        killerGoldenSkull: isRoyaleLegendaryKill,
        killerRoyaleLegendary: Boolean(killerSkin?.isRoyaleLegendary),
        killerSkinName: killerSkin?.n,
      });

      if (by && by !== e && by.bot) {
        by.botKills++;
      }

      if (by === this.player && e !== this.player) {
        this.kills++;
        this.matchTokens += 150;
        if (this.bountyTargetActor === e && this.bountyTimer > 0) {
          this.bountyTargetActor = null;
          this.bountyTimer = 0;
          this.matchTokens += 450;
          this.player.ar = Math.max(this.player.ar, 120);
          this.sound.tone(920, 0.16, 'triangle', 0.15);
          this.sound.tone(1240, 0.24, 'sine', 0.14);
          this.setBanner(`🎯 CONTRATO CAÇADOR CONCLUÍDO! ${e.n} abatido · +450🪙 + Colete 100%!`);
        }
        this.killBannerTimer = isRoyaleLegendaryKill ? 2.35 : 1.8;
        this.killBannerGoldenSkull = isRoyaleLegendaryKill;
        this.killBannerSkinName = isRoyaleLegendaryKill ? killerSkin?.n || '' : '';
        this.spectatorsCount = Math.min(8, this.spectatorsCount + (Math.random() < 0.72 ? 1 : 0));
        if (this.lastHeadshotFlag) this.headshots++;
        if (!this.bannerMessage.includes('CONTRATO CAÇADOR')) {
          this.setBanner(`☠ ${e.n} eliminado · ${this.kills} abate${this.kills > 1 ? 's' : ''}`);
        }
        this.sound.killStinger();
        if (isRoyaleLegendaryKill) {
          this.sound.tone(190, 0.28, 'sawtooth', 0.14);
          this.sound.tone(880, 0.22, 'triangle', 0.12);
          this.sound.tone(1320, 0.28, 'sine', 0.1);
        }
        this.player.ks = this.matchTime - this.player.kt2 < 6 ? this.player.ks + 1 : 1;
        this.player.kt2 = this.matchTime;
        const streakLabels = ['', '', 'DUPLO ABATE!', 'TRIPLO ABATE!', 'ABATE QUÁDRUPLO!', 'MASSACRE!'];
        const label = streakLabels[Math.min(5, this.player.ks)];
        if (label) {
          this.streakMessage = label;
          this.streakTimer = 1.9;
          this.sound.tone(600 + this.player.ks * 120, 0.25, 'triangle', 0.16);
        }
      }

      if (e !== this.player) {
        if (e.marker) e.marker.visible = false;
        if (e.canopy) e.canopy.visible = false;
        e.g.visible = false;
        const rdx = by ? e.x - by.x : Math.sin(e.yaw);
        const rdz = by ? e.z - by.z : Math.cos(e.yaw);
        const rLen = Math.max(0.01, Math.hypot(rdx, rdz));
        this.combatUpgrades.spawnRagdollCorpse(
          e.x,
          e.y,
          e.z,
          e.yaw,
          rdx / rLen,
          rdz / rLen,
          e.team === 0 ? 0x2563eb : 0x334155,
          0x1e293b,
        );
        this.spawnDeathLootFromActor(e);
      }

      this.particleSystem.spawnEliminationBurst(
        _fxPos.set(e.x, (e.y || 0) + 1.05, e.z),
        by === this.player && this.lastHeadshotFlag,
        this.loadout.particleDensity,
      );

      if (isRoyaleLegendaryKill && e !== this.player) {
        this.particleSystem.spawnLegendaryDeathAnimation(
          _fxPos.set(e.x, e.y || 0, e.z),
          e.y || 0,
          killerSkin?.glowColor ?? 0xff6a00,
          this.loadout.particleDensity,
        );
      }
    }
  }

  private spawnDeathLootFromActor(e: Actor): void {
    const items: DropLootItemHud[] = [];
    const seenWeapons = new Set<number>();
    const pushGun = (w: number) => {
      if (w < 0 || w >= WEAPONS.length || seenWeapons.has(w)) return;
      seenWeapons.add(w);
      const spec = WEAPONS[w];
      const cal = getWeaponCaliber(w);
      const sk = e.team === 0 ? this.loadout.ws : this.pickCuratedSkin(w);
      const skName = sk > 0 ? WEAPON_SKINS[sk]?.n : '';
      items.push({
        id: `dl_w_${w}`,
        kind: 'weapon',
        weaponIndex: w,
        skinIndex: sk,
        name: spec.n,
        detail: `${cal}${skName ? ` · Skin ${skName}` : ''} · Carregador ${spec.mag} mun.`,
        taken: false,
      });
    };

    if (e.w >= 0) pushGun(e.w);
    for (const slotW of e.lo) pushGun(slotW);
    if (seenWeapons.size === 0 && e.remoteId) {
      pushGun(2);
    }

    // Reserve ammo by caliber carried by the opponent
    for (const cal of AMMO_CALIBERS) {
      let amt = Math.round(e.ammoReserve?.[cal] || 0);
      if (amt <= 0 && e.w >= 0 && getWeaponCaliber(e.w) === cal) {
        amt = AMMO_TYPES[cal].amount;
      }
      if (amt > 0) {
        items.push({
          id: `dl_ammo_${cal}`,
          kind: 'ammo',
          ammoCaliber: cal,
          ammoAmount: amt,
          name: `Munição ${cal}`,
          detail: `${amt} projéteis · ${AMMO_TYPES[cal].weaponsLabel}`,
          taken: false,
        });
      }
    }

    if (e.backpackLevel > 0) {
      const bpCfg = BACKPACK_CONFIGS[e.backpackLevel];
      items.push({
        id: `dl_bp_${e.backpackLevel}`,
        kind: 'backpack',
        backpackLevel: e.backpackLevel,
        name: bpCfg.name,
        detail: `Cap: ${bpCfg.maxMedkits} kits · ${bpCfg.maxIceWalls} gelo · ${bpCfg.maxAmmoPerCaliber} mun/cal.`,
        taken: false,
      });
    }

    const armorVal = Math.max(30, Math.round(e.ar > 0 ? e.ar : 35));
    items.push({
      id: 'dl_armor',
      kind: 'armor',
      armorAmount: armorVal,
      name: armorVal >= 75 ? 'Colete Blindado Nv.3' : 'Colete Tático',
      detail: `+${armorVal} Blindagem de Combate`,
      taken: false,
    });

    if (e.ic > 0) {
      items.push({
        id: 'dl_ice',
        kind: 'ice_wall',
        iceWalls: e.ic,
        name: `Parede de Gelo (${e.ic}x)`,
        detail: `+${e.ic} barreira(s) tática(s) instantânea(s)`,
        taken: false,
      });
    }

    if (e.med > 0 || e.gr > 0 || e.smokeGr > 0) {
      items.push({
        id: 'dl_consumable',
        kind: 'consumable',
        medkits: e.med,
        frags: e.gr,
        smokes: e.smokeGr,
        name: 'Suprimentos & Granadas',
        detail: `${e.med} Kit(s) · ${e.gr} Explosiva(s) · ${e.smokeGr} Fumaça(s)`,
        taken: false,
      });
    }

    if (Math.random() < 0.24) {
      items.push({
        id: 'dl_silencer',
        kind: 'attachment',
        attachCategory: 'silencer',
        name: 'Supressor SOCOM QDC',
        detail: 'Supressor Titânio subsônico [N]',
        taken: false,
      });
    }
    const svDrop = ([1, 2, 3, 4][(Math.random() * 4) | 0]) as 1 | 2 | 3 | 4;
    if (Math.random() < 0.48) {
      items.push({
        id: `dl_scope_${svDrop}`,
        kind: 'attachment',
        attachCategory: 'scope',
        scopeVariant: svDrop,
        name: HOLO_SCOPES[svDrop].name,
        detail: `Mira Holográfica ${HOLO_SCOPES[svDrop].zoomLabel} · [K] alterna`,
        taken: false,
      });
    }
    const stDrop = ([1, 2, 3][(Math.random() * 3) | 0]) as 1 | 2 | 3;
    if (Math.random() < 0.42) {
      items.push({
        id: `dl_stock_${stDrop}`,
        kind: 'attachment',
        attachCategory: 'stock',
        attachTier: stDrop,
        name: STOCK_TIERS[stDrop].name,
        detail: `Estabilidade +${Math.round((1 - STOCK_TIERS[stDrop].recoilMult) * 100)}%`,
        taken: false,
      });
    }
    const mgDrop = ([1, 2, 3][(Math.random() * 3) | 0]) as 1 | 2 | 3;
    if (Math.random() < 0.42) {
      items.push({
        id: `dl_mag_${mgDrop}`,
        kind: 'attachment',
        attachCategory: 'mag',
        attachTier: mgDrop,
        name: MAG_TIERS[mgDrop].name,
        detail: `+${Math.round((MAG_TIERS[mgDrop].capMult - 1) * 100)}% Pente & Recarga rápida`,
        taken: false,
      });
    }
    if (Math.random() < 0.14) {
      items.push({
        id: 'dl_drone',
        kind: 'drone',
        drones: 1,
        name: 'Drone de Reconhecimento',
        detail: '+1 Drone Aéreo 15s',
        taken: false,
      });
    }

    let hash = 0;
    for (let i = 0; i < e.n.length; i++) hash = (hash * 31 + e.n.charCodeAt(i)) | 0;
    const themeIdx = Math.abs(hash) % TACTICAL_LOOT_THEMES.length;
    const g = buildTacticalLootBoxMesh(themeIdx);
    const y = this.world.surfaceHeight(e.x, e.z, e.y + 0.8);
    g.position.set(e.x, y, e.z);
    g.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(g);
    this.dynamicObjs.push(g);

    this.deathLootBoxes.push({
      id: this.deathLootIdCounter++,
      g,
      x: e.x,
      y,
      z: e.z,
      ownerNick: e.n,
      themeIdx,
      items,
    });
  }

  private toggleDoor(door: DoorObj, silent = false): void {
    door.open = !door.open;
    door.collider.disabled = door.open;
    if (!silent) {
      this.sound.playDoorToggle(door.open);
      this.setBanner(door.open ? '🚪 Porta aberta — entre para lotear' : '🚪 Porta fechada');
    }
  }

  private isActorSheltered(a: Actor): boolean {
    for (let i = 0; i < this.world.shelters.length; i++) {
      const s = this.world.shelters[i];
      if (
        a.x >= s.x1 &&
        a.x <= s.x2 &&
        a.z >= s.z1 &&
        a.z <= s.z2 &&
        a.y >= s.baseY - 0.5 &&
        a.y < s.roofY - 0.8
      ) {
        return true;
      }
    }
    return false;
  }

  private shootPlayer(): void {
    const p = this.player;
    if (p.w < 0) return;
    const w = WEAPONS[p.w];
    const amArr = p.am as number[];
    if (amArr[p.w] <= 0) {
      this.triggerReload();
      if (p.rl <= 0 && this.dryFireCd <= 0) {
        this.dryFireCd = 0.24;
        this.sound.playDryFire();
        this.setBanner('🔇 Sem munição!');
      }
      return;
    }
    p.cd = w.rate;
    p.kick = 1;
    const stockCfg = STOCK_TIERS[this.playerStockLevel] ?? STOCK_TIERS[0];
    const scopeCfg = HOLO_SCOPES[this.playerScopeVariant] ?? HOLO_SCOPES[0];
    // Realistic firearm recoil impulse calibrated by weapon class + Stock attachment
    const heavyKick = isSniperWeapon(p.w) ? 1.65 : isShotgunWeapon(p.w) ? 1.45 : isSidearmPistolWeapon(p.w) ? 0.85 : 1.0;
    this.weaponController.triggerFireRecoil(heavyKick * stockCfg.recoilMult);
    this.camShake = Math.min(1, this.camShake + (isSniperWeapon(p.w) ? 0.22 : isShotgunWeapon(p.w) ? 0.17 : 0.032) * stockCfg.recoilMult);
    if (isSniperWeapon(p.w) || isShotgunWeapon(p.w)) {
      this.chromaImpulse = Math.min(1, this.chromaImpulse + 0.22);
    }
    const silOn =
      isIntegrallySuppressedWeapon(p.w) ||
      (this.playerHasSilencer && this.playerSilencerActive && canWeaponUseSilencer(p.w));
    this.sound.gunshot(p.w, silOn, 1, 0, 0);
    this.haptics.enabled = Boolean(this.loadout.vb);
    this.haptics.weaponFire(p.w, silOn);
    if (!this.trainingMode && !this.activeCustomRules?.infiniteAmmo) {
      amArr[p.w]--;
    }
    if (this.trainingMode) {
      this.combatUpgrades.recordTrainingShot();
    }
    p.ls = this.matchTime;

    if (!silOn) {
      this.gunfirePings.push({ x: p.x, z: p.z, t: 2.0 });
    }

    const activeSkin = WEAPON_SKINS[this.resolvePlayerWeaponSkin(p.w)];
    const isRoyaleFireShot = Boolean(
      activeSkin?.isRoyaleLegendary ||
        activeSkin?.effectType === 'royale_inferno' ||
        activeSkin?.finish === 'fire',
    );
    const tracerHex = activeSkin?.trailColor ?? activeSkin?.glowColor ?? 0xffee58;
    const muzzleHex = activeSkin?.muzzleColor ?? activeSkin?.glowColor ?? 0xffcc44;

    // Muzzle flash star pulse + rotational jitter
    this.muzzleFlashTimer = isRoyaleFireShot ? 0.068 : 0.052;
    this.muzzleLight.color.setHex(muzzleHex);
    this.muzzleLight.position.set(p.x, p.y + 1.5, p.z);
    this.muzzleLight.intensity = silOn ? (isRoyaleFireShot ? 1.1 : 0.65) : isRoyaleFireShot ? 4.6 : 3.2;
    const flashScale = (isRoyaleFireShot ? 1.28 : 0.92) + Math.random() * 0.5;
    const flashSpin = Math.random() * Math.PI * 2;
    if (p.g.gun.muzzleFlash) {
      p.g.gun.muzzleFlash.visible = !silOn;
      p.g.gun.muzzleFlash.rotation.z = flashSpin;
      p.g.gun.muzzleFlash.scale.setScalar(flashScale);
    }
    if (this.viewModel.gun.muzzleFlash) {
      this.viewModel.gun.muzzleFlash.visible = !silOn;
      this.viewModel.gun.muzzleFlash.rotation.z = flashSpin;
      this.viewModel.gun.muzzleFlash.scale.setScalar(flashScale * 0.9);
    }

    const o = _v4.copy(this.camera.position);
    const d0 = _v5;
    this.camera.getWorldDirection(d0);
    const sp = w.sp * (p.ads ? 0.38 * scopeCfg.spreadMult : 1) * (p.cr ? 0.68 : 1) * stockCfg.spreadMult;
    const chestX = p.x;
    const chestY = p.y + (p.cr ? 0.96 : 1.46);
    const chestZ = p.z;
    const muzzleClip = this.world.raycastWorldSegment(chestX, chestY, chestZ, d0.x, d0.y, d0.z, 0.85);
    const muzzleDist = muzzleClip.hit ? Math.max(0.06, muzzleClip.t - 0.04) : 0.85;
    const muzzle = _v6.set(chestX, chestY, chestZ).addScaledVector(d0, muzzleDist);
    _vMuzzleRight.crossVectors(d0, _tracerUp.set(0, 1, 0)).normalize();
    _vEjectPos.copy(muzzle).addScaledVector(d0, -0.42).addScaledVector(_vMuzzleRight, 0.14);
    this.particleSystem.spawnGunshotVfx(
      muzzle,
      _vEjectPos,
      d0,
      _vMuzzleRight,
      muzzleHex,
      silOn,
      this.loadout.particleDensity,
    );
    // Physical bouncing brass shell casing + hot barrel heat buildup
    this.realismFx.spawnBrassShell(
      _vEjectPos.x,
      _vEjectPos.y,
      _vEjectPos.z,
      _vMuzzleRight.x,
      _vMuzzleRight.z,
      d0.x,
      d0.z,
      isShotgunWeapon(p.w),
      isSniperWeapon(p.w),
    );
    this.weaponHeat = Math.min(1, this.weaponHeat + (isSniperWeapon(p.w) ? 0.34 : isShotgunWeapon(p.w) ? 0.28 : 0.12));

    const camOffsetSq = (o.x - chestX) * (o.x - chestX) + (o.y - chestY) * (o.y - chestY) + (o.z - chestZ) * (o.z - chestZ);
    const canPenetrateWood = w.dmg >= 26 || isSniperWeapon(p.w) || isShotgunWeapon(p.w);

    for (let i = 0; i < w.pel; i++) {
      const d = _v3.copy(d0);
      d.x += rnd(-sp, sp);
      d.y += rnd(-sp, sp);
      d.z += rnd(-sp, sp);
      d.normalize();
      let dmgScale = 1.0;
      let res = this.raycastBallisticShot(o, d, p, w.rng, p.w);
      // Breakable glass windows shatter on impact and let the bullet pierce straight through!
      for (let gPass = 0; gPass < 2 && res.b && res.b.glassWindowId !== undefined; gPass++) {
        this.breakGlassWindow(res.b.glassWindowId, res.p);
        res = this.raycastBallisticShot(o, d, p, w.rng, p.w);
      }
      // In 3rd-person (or when camera is offset from character chest), verify physical bullet line
      // from player's chest/weapon to impact so bullets NEVER shoot through walls around corners.
      if (camOffsetSq > 0.09) {
        const bx = res.p.x - chestX;
        const by = res.p.y - chestY;
        const bz = res.p.z - chestZ;
        const bLen = Math.hypot(bx, by, bz);
        if (bLen > 0.12) {
          const invB = 1 / bLen;
          let wallBlock = this.world.raycastWorldSegment(
            chestX,
            chestY,
            chestZ,
            bx * invB,
            by * invB,
            bz * invB,
            bLen - 0.05,
          );
          for (let gPass = 0; gPass < 2 && wallBlock.hit && wallBlock.box?.glassWindowId !== undefined; gPass++) {
            _vRay.set(
              chestX + bx * invB * wallBlock.t,
              chestY + by * invB * wallBlock.t,
              chestZ + bz * invB * wallBlock.t,
            );
            this.breakGlassWindow(wallBlock.box.glassWindowId, _vRay);
            wallBlock = this.world.raycastWorldSegment(
              chestX,
              chestY,
              chestZ,
              bx * invB,
              by * invB,
              bz * invB,
              bLen - 0.05,
            );
          }
          if (wallBlock.hit) {
            res = {
              p: _vRay.set(
                chestX + bx * invB * wallBlock.t,
                chestY + by * invB * wallBlock.t,
                chestZ + bz * invB * wallBlock.t,
              ),
              b: wallBlock.box,
            };
          }
        }
      }

      // Destructible wooden cover crates & high-caliber wood/door bullet penetration!
      if (res.b && (res.b.woodCrateId !== undefined || res.b.penetrable)) {
        const entryX = res.p.x;
        const entryY = res.p.y;
        const entryZ = res.p.z;
        const [nx, ny, nz] = this.estimateImpactNormal(entryX, entryY, entryZ, d, res.b);
        this.realismFx.spawnBulletDecal(entryX, entryY, entryZ, nx, ny, nz, isSniperWeapon(p.w) ? 1.35 : 0.95);
        if (res.b.woodCrateId !== undefined) {
          const crRes = this.world.damageBreakableCrate(res.b.woodCrateId, w.dmg);
          if (crRes) {
            this.realismFx.spawnWoodSplinters(entryX, entryY, entryZ, crRes.brokenNow ? 12 : 4, crRes.brokenNow ? 4.8 : 2.6);
            const spAudio = this.computeSpatialAudio(crRes.x, crRes.z);
            if (spAudio.dist < 85) {
              this.sound.playWoodCrateBreak((crRes.brokenNow ? 0.78 : 0.34) * Math.max(0.15, 1 - spAudio.dist / 85), spAudio.pan);
            }
          }
        } else {
          this.realismFx.spawnWoodSplinters(entryX, entryY, entryZ, 4, 2.8);
        }
        // Penetrate thin wood doors/crates at reduced ballistic energy
        if (canPenetrateWood) {
          const prevDisabled = res.b.disabled;
          res.b.disabled = true;
          const penStart = _v1.set(entryX + d.x * 0.25, entryY + d.y * 0.25, entryZ + d.z * 0.25);
          const remDist = Math.max(8, w.rng - Math.hypot(entryX - o.x, entryY - o.y, entryZ - o.z));
          const penRes = this.raycastShot(penStart, d, p, remDist);
          res.b.disabled = prevDisabled;
          if (penRes.e || penRes.z || penRes.b) {
            res = penRes;
            dmgScale = isSniperWeapon(p.w) ? 0.72 : 0.58;
          }
        }
      }

      // Check vehicle chassis bullet impact along shot path
      const shotDist = Math.hypot(res.p.x - muzzle.x, res.p.y - muzzle.y, res.p.z - muzzle.z);
      let hitVehicleChassis = false;
      if (shotDist > 0.8 && !res.e && !res.z) {
        const vehHit = this.hitVehicleAlongRay(muzzle, d, shotDist, w.dmg * dmgScale, p.veh);
        if (vehHit) {
          hitVehicleChassis = true;
          res = {
            p: _vRay.set(muzzle.x + d.x * vehHit.t, muzzle.y + d.y * vehHit.t, muzzle.z + d.z * vehHit.t),
          };
          this.particleSystem.spawnImpactBurst(res.p, false, false, this.loadout.particleDensity, 'metal');
          this.realismFx.spawnSurfaceImpact(res.p.x, res.p.y, res.p.z, -d.x, -d.y, -d.z, 'metal');
          if (i === 0) {
            const spAudio = this.computeSpatialAudio(res.p.x, res.p.z);
            this.sound.playBulletImpact('metal', spAudio.pan, spAudio.dist);
          }
        }
      }

      this.spawnTracer(muzzle, res.p, tracerHex);
      if (i === 0 && isRoyaleFireShot) {
        this.particleSystem.spawnLegendaryShotVfx(
          muzzle,
          d0,
          res.p,
          activeSkin?.glowColor ?? 0xff6a00,
          this.loadout.particleDensity,
        );
      }
      if (i === 0 && this.activeRoomId) {
        this.mpClient?.sendShoot({
          ox: muzzle.x,
          oy: muzzle.y,
          oz: muzzle.z,
          tx: res.p.x,
          ty: res.p.y,
          tz: res.p.z,
          weaponIndex: p.w,
          silOn,
        });
      }
      // Se acertou uma Parede de Gelo: aplica dano, exibe número flutuante e bloqueia o tiro de atravessar!
      if (res.b?.ice) {
        const glooDmg = Math.max(25, Math.round(w.dmg * dmgScale * (w.id === 11 ? 2.6 : 1)));
        this.iceHit(res.b, glooDmg, res.p, true);
        continue;
      }
      this.lastHeadshotFlag = Boolean((res.e || res.z) && res.hs);
      if (res.e) {
        const targetArmored = res.e.ar > 0 && !res.hs;
        this.sound.hitMarker(Boolean(res.hs), targetArmored);
        this.hitMarker = res.hs ? 'head' : targetArmored ? 'armor' : 'body';
        this.hitMarkerTimer = res.hs ? 0.2 : 0.16;
        this.particleSystem.spawnImpactBurst(res.p, true, Boolean(res.hs), this.loadout.particleDensity);
        this.hurtActor(res.e, w.dmg * dmgScale * (res.hs ? 1.85 : 1), p, res.p);
      } else if (res.z) {
        this.particleSystem.spawnImpactBurst(res.p, true, Boolean(res.hs), this.loadout.particleDensity);
        this.hurtZombie(res.z, w.dmg * dmgScale, p, Boolean(res.hs));
      } else if (!hitVehicleChassis) {
        const convoyHit = this.worldEvents2027?.checkBulletHitConvoy(o, d, shotDist, w.dmg * dmgScale);
        if (convoyHit) {
          this.sound.playTargetSteelPing(convoyHit.destroyed);
          this.hitMarker = convoyHit.destroyed ? 'head' : 'body';
          this.hitMarkerTimer = 0.16;
          this.particleSystem.spawnImpactBurst(convoyHit.hitPoint, false, convoyHit.destroyed, this.loadout.particleDensity, 'metal');
          this.spawnFloatingDamage(convoyHit.hitPoint, Math.round(w.dmg * dmgScale), convoyHit.destroyed, {
            kind: convoyHit.destroyed ? 'crit' : 'armor_break',
            isLethal: convoyHit.destroyed,
          });
          continue;
        }
        const trainingHit = this.trainingMode
          ? this.combatUpgrades.checkTrainingTargetHit(o, d, w.rng, w.dmg * dmgScale)
          : null;
        if (trainingHit) {
          this.sound.playTargetSteelPing(trainingHit.headshot);
          this.hitMarker = trainingHit.headshot ? 'head' : 'body';
          this.hitMarkerTimer = 0.18;
          this.particleSystem.spawnImpactBurst(trainingHit.hitPoint, false, trainingHit.headshot, this.loadout.particleDensity, 'metal');
          this.spawnFloatingDamage(trainingHit.hitPoint, trainingHit.effectiveDamage, trainingHit.headshot, {
            kind: trainingHit.headshot ? 'crit' : 'normal',
            isLethal: trainingHit.knocked,
          });
        } else if (res.b || shotDist < w.rng - 0.5) {
          const hitSurf = res.b
            ? res.b.woodCrateId !== undefined || res.b.penetrable
              ? 'wood'
              : 'road'
            : this.detectSurfaceAt(res.p.x, res.p.y, res.p.z);
          const impactMat: 'metal' | 'concrete' | 'dirt' | 'wood' | 'water' | 'snow' =
            hitSurf === 'metal'
              ? 'metal'
              : hitSurf === 'wood'
                ? 'wood'
                : hitSurf === 'water'
                  ? 'water'
                  : hitSurf === 'snow'
                    ? 'snow'
                    : hitSurf === 'grass' || hitSurf === 'sand'
                      ? 'dirt'
                      : 'concrete';
          this.particleSystem.spawnImpactBurst(res.p, false, false, this.loadout.particleDensity, impactMat);
          const [nx, ny, nz] = this.estimateImpactNormal(res.p.x, res.p.y, res.p.z, d, res.b);
          if (i === 0) {
            this.realismFx.spawnSurfaceImpact(res.p.x, res.p.y, res.p.z, nx, ny, nz, hitSurf);
            const spAudio = this.computeSpatialAudio(res.p.x, res.p.z);
            this.sound.playBulletImpact(impactMat, spAudio.pan, spAudio.dist);
          }
          if (hitSurf !== 'water' && (i === 0 || i % 2 === 0)) {
            this.realismFx.spawnBulletDecal(res.p.x, res.p.y, res.p.z, nx, ny, nz, isSniperWeapon(p.w) ? 1.3 : 1.0);
          }
        }
      }
    }

    // Category-specific realistic recoil pattern (vertical rise + subtle horizontal sway + camera punch)
    if (this.matchTime - this.lastShotBurstAt < 0.38) {
      this.burstShotCount = Math.min(14, this.burstShotCount + 1);
    } else {
      this.burstShotCount = 1;
    }
    this.lastShotBurstAt = this.matchTime;
    const isSniper = isSniperWeapon(w.id);
    const isShotgun = isShotgunWeapon(w.id);
    const isHeavyAr = w.id === 2 || w.id === 8 || w.id === 17; // ParaFAL 7.62, M249 SAW, PKM Pecheneg
    const isSmg = w.id === 3 || w.id === 9 || w.id === 13; // MP7A1, FN P90, Scorpion EVO 3
    const adsStability = p.ads ? 0.72 : 1.0;
    const crouchStability = p.cr ? 0.74 : 1.0;
    const burstScale = 1 + Math.min(0.45, (this.burstShotCount - 1) * 0.045);
    const vKickBase = isSniper ? 0.036 : isShotgun ? 0.018 : isHeavyAr ? 0.0085 : isSmg ? 0.0038 : 0.0056;
    const hKickBase = isSniper ? 0.004 : isShotgun ? 0.007 : isHeavyAr ? 0.0046 : isSmg ? 0.0036 : 0.0024;
    const hSign = this.burstShotCount % 3 === 0 ? -1 : 1;
    const recoilScale = stockCfg.recoilMult * adsStability * crouchStability;
    p.pitch = clampPitch(p.pitch + vKickBase * burstScale * recoilScale);
    p.yaw += hSign * (0.45 + Math.random() * 0.55) * hKickBase * recoilScale;
    this.camShake = Math.min(
      1,
      this.camShake + (isSniper ? 0.24 : isShotgun ? 0.19 : isHeavyAr ? 0.065 : 0.042) * adsStability,
    );
    if (amArr[p.w] <= 0) this.triggerReload();
  }

  public triggerReload(): void {
    if (!this.inMatch || !this.player || this.player.w < 0) return;
    const p = this.player;
    const cal = getWeaponCaliber(p.w);
    const amArr = p.am as number[];
    const maxMag = this.getEffectiveMagCap(p.w);
    const hasChambered = amArr[p.w] > 0;
    if (p.rl > 0 || amArr[p.w] >= (hasChambered ? maxMag + 1 : maxMag) || p.ammoReserve[cal] <= 0) return;
    this.tacticalReloadActive = hasChambered;
    const baseReload = this.getEffectiveReloadTime(p.w);
    p.rl = hasChambered ? Math.max(0.55, baseReload * 0.72) : baseReload;
    p.ads = 0;
    this.weaponController.playAnimation('reload', true);
    this.sound.playReload({
      weaponIndex: p.w,
      reloadDuration: p.rl,
      isLocal: true,
    });
  }

  public inspectWeapon(): void {
    if (!this.inMatch || !this.player || this.player.w < 0 || this.player.veh || this.player.air > 0 || this.player.rl > 0) return;
    if (this.player.ads || this.fireHeld) return;
    this.weaponController.playAnimation('inspect', true);
    this.sound.uiClick();
  }

  public switchWeapon(weaponIndex: number): void {
    if (!this.inMatch || !this.player || weaponIndex < 0 || weaponIndex === this.player.w) return;
    if (!this.player.lo.includes(weaponIndex)) return;
    this.player.w = weaponIndex;
    this.player.rl = 0;
    this.player.ads = 0;
    this.player.equipAnim = 0.3;
    this.weaponController.playAnimation('draw', true);
    this.sound.playWeaponSwap(weaponIndex);
    const silOn = this.playerHasSilencer && this.playerSilencerActive && canWeaponUseSilencer(weaponIndex);
    applyWeaponSkin(this.player.g.gun, weaponIndex, this.resolvePlayerWeaponSkin(weaponIndex));
    setGunAttachments(this.player.g.gun, weaponIndex, {
      scopeVariant: this.playerScopeVariant,
      stockLevel: this.playerStockLevel,
      magLevel: this.playerMagLevel,
      silencer: silOn,
    });
    this.lastAppliedGunState = '';
  }

  public cycleWeapon(): void {
    if (!this.inMatch || !this.player) return;
    const equipped = this.player.lo.filter((id) => id >= 0);
    if (equipped.length === 0) return;
    const idx = equipped.indexOf(this.player.w);
    const next = equipped[(idx + 1) % equipped.length];
    this.switchWeapon(next);
  }

  public toggleAds(): void {
    if (!this.inMatch || !this.player || this.player.veh || this.player.w < 0) return;
    this.player.ads = this.player.ads ? 0 : 1;
  }

  public toggleCrouch(): void {
    if (!this.inMatch || !this.player || this.player.downed) return;
    const p = this.player;
    if (!p.cr && !p.veh && !p.zip && p.air === 0 && this.sprintingNow && this.slideCooldown <= 0) {
      this.triggerSlide();
      return;
    }
    p.cr = p.cr ? 0 : 1;
  }

  public triggerSlide(): void {
    if (!this.inMatch || !this.player || this.player.downed || this.player.veh || this.player.zip || this.player.air > 0) return;
    if (this.slideTimer > 0 || this.slideCooldown > 0) return;
    const p = this.player;
    const vx = this.playerVelX;
    const vz = this.playerVelZ;
    const vLen = Math.hypot(vx, vz);
    if (vLen > 1.5) {
      this.slideDirX = vx / vLen;
      this.slideDirZ = vz / vLen;
    } else {
      this.slideDirX = -Math.sin(p.yaw);
      this.slideDirZ = -Math.cos(p.yaw);
    }
    this.slideTimer = 0.62;
    this.slideCooldown = 1.25;
    p.cr = 1;
    this.sound.playSlide();
    this.sound.playCodmSlideWhoosh();
    this.haptics.enabled = Boolean(this.loadout.vb);
    this.haptics.movementAction();
    this.spawnParticles(_v2.set(p.x, p.y + 0.15, p.z), 0xcbd5e1, 9, 4.2);
    this.emitHud();
  }

  public setCustomRoomRules(rules: CustomRoomRules | null): void {
    this.activeCustomRules = rules;
  }

  public async requestGyroPermission(): Promise<boolean> {
    const ok = await this.gyro.requestPermission();
    if (ok && this.loadout.gyroMode && this.loadout.gyroMode !== 'off') {
      this.gyro.start();
    }
    return ok;
  }

  public switchTrainingWeapon(weaponIndex: number): void {
    if (!this.inMatch || !this.trainingMode || !this.player) return;
    if (weaponIndex < 0 || weaponIndex >= WEAPONS.length) return;
    const p = this.player;
    p.lo[0] = weaponIndex;
    const amArr = p.am as number[];
    amArr[weaponIndex] = this.getEffectiveMagCap(weaponIndex);
    const cal = getWeaponCaliber(weaponIndex);
    p.ammoReserve[cal] = 999;
    this.switchWeapon(weaponIndex);
    this.sound.uiClick();
    this.setBanner(`🎯 Arma equipada no Treino: ${WEAPONS[weaponIndex].n}`);
    this.emitHud();
  }

  public cycleCamera(): void {
    this.cameraMode = ((this.cameraMode + 1) % 3) as CameraMode;
  }

  public throwGrenade(): void {
    if (!this.inMatch || !this.player || this.player.downed || this.player.gr <= 0 || this.player.veh || this.player.zip) return;
    if (!this.trainingMode) this.player.gr--;
    this.camera.getWorldDirection(_vGrenadeDir);
    const m = new THREE.Mesh(_sharedGrenadeGeo, _sharedGrenadeMat);
    const sx = this.player.x;
    const sy = this.player.y + 1.5;
    const sz = this.player.z;
    m.position.set(sx, sy, sz);
    this.scene.add(m);
    const vel = new THREE.Vector3().copy(_vGrenadeDir).multiplyScalar(18).add(_vGrenadeBoost);
    this.grenades.push({ m, v: vel, t: 0, kind: 'frag' });
    this.mpClient?.sendGrenade({ kind: 'frag', x: sx, y: sy, z: sz, vx: vel.x, vy: vel.y, vz: vel.z });
    this.sound.playGrenadePin();
  }

  public throwSmokeGrenade(): void {
    if (!this.inMatch || !this.player || this.player.downed || this.player.smokeGr <= 0 || this.player.veh || this.player.zip) return;
    if (!this.trainingMode) this.player.smokeGr--;
    this.camera.getWorldDirection(_vGrenadeDir);
    const m = new THREE.Mesh(_sharedGrenadeGeo, _sharedSmokeGrenadeMat);
    const sx = this.player.x;
    const sy = this.player.y + 1.5;
    const sz = this.player.z;
    m.position.set(sx, sy, sz);
    this.scene.add(m);
    const vel = new THREE.Vector3().copy(_vGrenadeDir).multiplyScalar(17).add(_vGrenadeBoost);
    this.grenades.push({ m, v: vel, t: 0, kind: 'smoke' });
    this.mpClient?.sendGrenade({ kind: 'smoke', x: sx, y: sy, z: sz, vx: vel.x, vy: vel.y, vz: vel.z });
    this.sound.playGrenadePin();
  }

  public throwFlashbang(): void {
    if (!this.inMatch || !this.player || this.player.downed || (this.player.flashGr ?? 0) <= 0 || this.player.veh || this.player.zip) return;
    if (!this.trainingMode) this.player.flashGr = Math.max(0, (this.player.flashGr ?? 0) - 1);
    this.camera.getWorldDirection(_vGrenadeDir);
    const m = new THREE.Mesh(_sharedGrenadeGeo, _sharedFlashGrenadeMat);
    m.position.set(this.player.x, this.player.y + 1.5, this.player.z);
    this.scene.add(m);
    const vel = new THREE.Vector3().copy(_vGrenadeDir).multiplyScalar(19).add(_vGrenadeBoost);
    this.grenades.push({ m, v: vel, t: 0, kind: 'flash' });
    this.sound.playGrenadePin();
    this.emitHud();
  }

  public throwMolotov(): void {
    if (!this.inMatch || !this.player || this.player.downed || (this.player.molotovGr ?? 0) <= 0 || this.player.veh || this.player.zip) return;
    if (!this.trainingMode) this.player.molotovGr = Math.max(0, (this.player.molotovGr ?? 0) - 1);
    this.camera.getWorldDirection(_vGrenadeDir);
    const m = new THREE.Mesh(_sharedGrenadeGeo, _sharedMolotovMat);
    m.position.set(this.player.x, this.player.y + 1.5, this.player.z);
    this.scene.add(m);
    const vel = new THREE.Vector3().copy(_vGrenadeDir).multiplyScalar(16.5).add(_vGrenadeBoost);
    this.grenades.push({ m, v: vel, t: 0, kind: 'molotov' });
    this.sound.playGrenadeBounce();
    this.emitHud();
  }

  public toggleSilencer(): void {
    if (!this.inMatch || !this.player) return;
    if (!this.playerHasSilencer) {
      this.setBanner('Sem Supressor SOCOM! Colete um no mapa ou na Loja');
      return;
    }
    this.playerSilencerActive = !this.playerSilencerActive;
    this.lastAppliedGunState = '';
    this.sound.tone(this.playerSilencerActive ? 680 : 420, 0.07, 'triangle', 0.1);
    this.setBanner(`🔇 Supressor SOCOM QDC: ${this.playerSilencerActive ? 'EQUIPADO' : 'REMOVIDO'}`);
    this.emitHud();
  }

  public useMedkit(): void {
    if (!this.inMatch || !this.player) return;
    const p = this.player;
    if (p.med > 0 && p.hp < 100 && !p.hl && !p.veh) {
      p.hl = 2.0;
      this.sound.playMedkit();
    }
  }

  private ensureGlooPreviewMesh(): THREE.Group {
    if (this.glooPreviewGroup) return this.glooPreviewGroup;
    const grp = new THREE.Group();
    grp.name = 'glooGhostPreview';
    const wallGeo = new THREE.BoxGeometry(3.2, 2.4, 0.35);
    const wallMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const core = new THREE.Mesh(wallGeo, wallMat);
    const wire = new THREE.LineSegments(
      new THREE.EdgesGeometry(wallGeo),
      new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.92 }),
    );
    const baseGeo = new THREE.BoxGeometry(3.32, 0.08, 0.48);
    const baseMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    const baseBar = new THREE.Mesh(baseGeo, baseMat);
    baseBar.position.y = -1.16;
    grp.add(core, wire, baseBar);
    grp.visible = false;
    this.scene.add(grp);
    this.glooPreviewGroup = grp;
    return grp;
  }

  private computeGlooPlacement(): { cx: number; y0: number; cz: number; sx: number; sz: number; angleY: number } | null {
    if (!this.player) return null;
    const p = this.player;
    this.camera.getWorldDirection(_vGlooDir);
    _vGlooDir.y = 0;
    const lenSq = _vGlooDir.lengthSq();
    if (lenSq > 0.0001) {
      _vGlooDir.divideScalar(Math.sqrt(lenSq));
    } else {
      _vGlooDir.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    }
    const dist = 3.5;
    const cx = p.x + _vGlooDir.x * dist;
    const cz = p.z + _vGlooDir.z * dist;
    const al = Math.abs(_vGlooDir.x) > Math.abs(_vGlooDir.z);
    const sx = al ? 0.42 : 3.4;
    const sz = al ? 3.4 : 0.42;
    const y0 = this.world.groundHeight(cx, cz);
    const angleY = al ? Math.PI * 0.5 : 0;
    return { cx, y0, cz, sx, sz, angleY };
  }

  private updateGlooPreview(): void {
    if (!this.glooPreviewActive) {
      if (this.glooPreviewGroup) this.glooPreviewGroup.visible = false;
      return;
    }
    const p = this.player;
    if (!this.inMatch || this.paused || !p || p.hp <= 0 || p.veh || p.zip || p.ic <= 0) {
      this.cancelIceWallPreview();
      return;
    }
    const tr = this.computeGlooPlacement();
    if (!tr) return;
    const grp = this.ensureGlooPreviewMesh();
    grp.visible = true;
    grp.position.set(tr.cx, tr.y0 + 1.2, tr.cz);
    grp.rotation.set(0, tr.angleY, 0);
  }

  public startIceWallPreview(): void {
    if (!this.inMatch || this.paused || !this.player) return;
    const p = this.player;
    if (p.hp <= 0 || p.veh || p.zip || p.ic <= 0) return;
    this.glooPreviewActive = true;
    this.updateGlooPreview();
  }

  public confirmIceWallPreview(): void {
    const wasActive = this.glooPreviewActive;
    this.cancelIceWallPreview();
    if (wasActive) {
      this.deployIceWall();
    }
  }

  public cancelIceWallPreview(): void {
    this.glooPreviewActive = false;
    if (this.glooPreviewGroup) {
      this.glooPreviewGroup.visible = false;
    }
  }

  public deployIceWall(): void {
    if (!this.inMatch || !this.player) return;
    const p = this.player;
    if (p.veh || p.zip || p.ic <= 0 || this.matchTime - p.icd < 0.55) return;
    const tr = this.computeGlooPlacement();
    if (!tr) return;
    if (!this.trainingMode && !this.activeCustomRules?.infiniteGloo) {
      p.ic--;
    }
    p.icd = this.matchTime;
    this.cancelIceWallPreview();
    const { cx, y0, cz, sx, sz } = tr;
    const wallHeight = 2.55;
    const g = new THREE.BoxGeometry(sx, wallHeight, sz);
    const isX1Style = this.clashActive;
    const m = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        color: isX1Style ? 0x151d2a : 0x9ee7ff,
        transparent: true,
        opacity: isX1Style ? 0.92 : 0.72,
        roughness: isX1Style ? 0.28 : 0.08,
        metalness: isX1Style ? 0.58 : 0.3,
        emissive: isX1Style ? 0x0e4d6c : 0x2a6a8a,
        emissiveIntensity: 0.35,
      }),
    );
    m.castShadow = true;
    m.receiveShadow = true;
    m.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(g),
        new THREE.LineBasicMaterial({ color: isX1Style ? 0x38bdf8 : 0xffffff }),
      ),
    );
    m.position.set(cx, y0 + wallHeight * 0.5, cz);
    this.scene.add(m);
    const b: ColliderBox = Object.assign(
      [cx - sx / 2, cz - sz / 2, cx + sx / 2, cz + sz / 2, y0 + wallHeight] as [
        number,
        number,
        number,
        number,
        number,
      ],
      {
        ice: true,
        hp: isX1Style ? 300 : 180,
        m,
      },
    );
    m.userData = {
      isGlooWall: true,
      hp: b.hp,
      takeDamage: (dmg: number, hitPt?: THREE.Vector3) => this.iceHit(b, dmg, hitPt, true),
    };
    this.world.addDynamicCollider(b);
    this.mpClient?.sendIceWall({ cx, cz, y0, sx, sz });
    this.sound.playIceWallDeploy();
  }

  private deployBotIceWall(bot: Actor, threatYaw: number): void {
    if (bot.ic <= 0 || this.matchTime - bot.icd < 6.5) return;
    bot.ic--;
    bot.icd = this.matchTime;
    const fx = -Math.sin(threatYaw);
    const fz = -Math.cos(threatYaw);
    const cx = bot.x + fx * 3.1;
    const cz = bot.z + fz * 3.1;
    const al = Math.abs(fx) > Math.abs(fz);
    const sx = al ? 0.42 : 3.2;
    const sz = al ? 3.2 : 0.42;
    const y0 = this.world.groundHeight(cx, cz);
    const wallHeight = 2.45;
    const g = new THREE.BoxGeometry(sx, wallHeight, sz);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.72,
        roughness: 0.14,
        metalness: 0.25,
        emissive: 0x0e4d6c,
        emissiveIntensity: 0.3,
      }),
    );
    m.position.set(cx, y0 + wallHeight * 0.5, cz);
    this.scene.add(m);
    const b: ColliderBox = Object.assign(
      [cx - sx / 2, cz - sz / 2, cx + sx / 2, cz + sz / 2, y0 + wallHeight] as [number, number, number, number, number],
      { ice: true, hp: 150, m },
    );
    m.userData = {
      isGlooWall: true,
      hp: b.hp,
      takeDamage: (dmg: number, hitPt?: THREE.Vector3) => this.iceHit(b, dmg, hitPt, true),
    };
    this.world.addDynamicCollider(b);
    if (Math.hypot(bot.x - this.player.x, bot.z - this.player.z) < 55) {
      this.sound.playIceWallDeploy();
    }
  }

  public markEnemyPing(): void {
    if (!this.inMatch || !this.player || this.paused) return;
    const o = _vPingOrig.copy(this.camera.position);
    const dir = _vPingDir;
    this.camera.getWorldDirection(dir);

    // Check closest enemy near crosshair cone first
    let spotted: Actor | null = null;
    let bestScore = Infinity;
    const toActor = _vPingActor;
    for (const e of this.actors) {
      if (e.team === 0 || e.hp <= 0) continue;
      toActor.set(e.x - o.x, e.y + 1.1 - o.y, e.z - o.z);
      const dist = toActor.length();
      if (dist < 2 || dist > 250) continue;
      const dot = toActor.normalize().dot(dir);
      if (dot > 0.992 && dist < bestScore) {
        bestScore = dist;
        spotted = e;
      }
    }

    if (spotted) {
      this.placeEnemyPing(spotted.x, spotted.y, spotted.z, true, false, `Inimigo ${spotted.n}`);
      return;
    }

    const res = this.raycastShot(o, dir, this.player, 240);
    if (res.e) {
      this.placeEnemyPing(res.e.x, res.e.y, res.e.z, true, false, `Inimigo ${res.e.n}`);
    } else {
      const gy = this.world.groundHeight(res.p.x, res.p.z);
      this.placeEnemyPing(res.p.x, gy, res.p.z, false, false, 'Posição de perigo');
    }
  }

  public markEnemyPingAt(worldX: number, worldZ: number): void {
    if (!this.inMatch || !this.player || this.paused) return;
    const half = this.world.halfSize;
    const px = Math.max(5 - half, Math.min(half - 5, worldX));
    const pz = Math.max(5 - half, Math.min(half - 5, worldZ));

    let nearestEnemy: Actor | null = null;
    let bestDist = 18;
    for (const e of this.actors) {
      if (e.team === 0 || e.hp <= 0) continue;
      const d = Math.hypot(e.x - px, e.z - pz);
      if (d < bestDist) {
        bestDist = d;
        nearestEnemy = e;
      }
    }

    if (nearestEnemy) {
      this.placeEnemyPing(nearestEnemy.x, nearestEnemy.y, nearestEnemy.z, true, false, `Inimigo ${nearestEnemy.n}`);
    } else {
      const gy = this.world.groundHeight(px, pz);
      this.placeEnemyPing(px, gy, pz, false, false, 'Posição de perigo');
    }
  }

  private placeEnemyPing(
    x: number,
    y: number,
    z: number,
    isEnemy: boolean,
    byAlly: boolean,
    targetLabel: string,
  ): void {
    if (this.enemyPings.length >= 4) {
      const oldest = this.enemyPings.shift();
      if (oldest) this.scene.remove(oldest.mesh);
    }

    const mesh = new THREE.Group();
    const diamond = new THREE.Mesh(
      _sharedPingDiamondGeo,
      isEnemy ? _sharedPingEnemyMat : _sharedPingWarnMat,
    );
    diamond.position.y = 3.1;
    mesh.add(diamond);

    const ring = new THREE.Mesh(
      _sharedPingRingGeo,
      isEnemy ? _sharedPingEnemyRingMat : _sharedPingWarnRingMat,
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.16;
    mesh.add(ring);

    mesh.position.set(x, y, z);
    this.scene.add(mesh);

    this.enemyPings.push({
      x,
      y,
      z,
      t: 8.5,
      maxT: 8.5,
      isEnemy,
      byAlly,
      mesh,
    });

    const hasSquad = this.actors.some((a) => a.team === 0 && a !== this.player && a.hp > 0);
    if (byAlly) {
      this.sound.tacticalPing('squadAlert');
    } else {
      this.sound.tacticalPing('enemy');
      if (hasSquad) {
        window.setTimeout(() => {
          if (this.inMatch && !this.paused) {
            this.sound.tacticalPing('squadAlert');
          }
        }, 175);
      }
    }

    const dist = Math.round(Math.hypot(x - this.player.x, z - this.player.z));
    this.setBanner(
      `📍 ${targetLabel} (${dist}m)${hasSquad ? ' · Ping enviado ao esquadrão' : ''}`,
    );
  }

  public toggleReconDrone(): void {
    if (!this.inMatch || !this.player || this.paused) return;
    if (this.droneState) {
      this.stopReconDrone('🛸 Drone de Reconhecimento recolhido');
      return;
    }
    const p = this.player;
    if (this.playerDrones <= 0) {
      this.setBanner('Sem Drone de Reconhecimento · Colete um no mapa');
      return;
    }
    if (p.air || p.veh || p.zip || p.hp <= 0) {
      this.setBanner('Pouse no solo para lançar o Drone de Reconhecimento');
      return;
    }

    this.playerDrones--;
    p.ads = 0;
    p.rl = 0;
    p.hl = 0;
    this.fireHeld = false;

    const mesh = buildReconDroneMesh();
    const startY = Math.max(this.world.groundHeight(p.x, p.z) + 6.5, p.y + 8.0);
    mesh.position.set(p.x, startY, p.z);
    mesh.rotation.y = p.yaw;
    this.scene.add(mesh);

    this.droneState = {
      x: p.x,
      y: startY,
      z: p.z,
      yaw: p.yaw,
      pitch: -0.35,
      timeLeft: 15.0,
      mesh,
      verticalDir: 0,
    };

    this.sound.tacticalPing('squadAlert');
    this.setBanner('🛸 Drone ativo por 15s! Sobrevoe a área para marcar inimigos para o esquadrão');
  }

  public setDroneVertical(dir: -1 | 0 | 1): void {
    if (this.droneState) {
      this.droneState.verticalDir = dir;
    }
  }

  private stopReconDrone(reason?: string): void {
    if (!this.droneState) return;
    this.scene.remove(this.droneState.mesh);
    this.droneState = null;
    if (reason) this.setBanner(reason);
  }

  private createDroneEnemyMarker(): THREE.Group {
    const group = new THREE.Group();
    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    );
    diamond.position.y = 0.45;
    group.add(diamond);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.78, 18),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    );
    halo.rotation.x = -Math.PI / 2;
    group.add(halo);
    return group;
  }

  public exitVehicle(): void {
    if (!this.inMatch || !this.player) return;
    const p = this.player;
    const v = p.veh;
    if (!v) return;
    p.x = v.x + Math.cos(v.yaw) * 2.6;
    p.z = v.z - Math.sin(v.yaw) * 2.6;
    // Allow natural post-exit coasting & idling engine spindown for real 3D distance attenuation as player walks away
    v.sp = Math.max(-4.5, Math.min(8.5, v.sp * 0.55));
    if (v.fuel > 0) {
      this.vehicleIdleTimers.set(v, v.car === 2 ? 18 : 14);
    }
    p.veh = null;
    this.lowFuelBeeped = false;
    this.vehicleSpotLight.intensity = 0;
    this.sound.updateVehicleEngine(null);
    this.sound.playVehicleExit({ x: v.x, y: v.y + 0.9, z: v.z });
    this.cameraMode = 1;
    p.cr = 0;
    p.y = this.world.surfaceHeight(p.x, p.z, (v.y || 0) + 1.5);
    p.vy = 0;
    this.pushOut(p, 0.75);
    this.emitHud();
  }

  public interact(): void {
    if (!this.inMatch || !this.player) return;
    const p = this.player;
    if (p.air) {
      if (p.air === 1) this.jumpFromPlane();
      else if (p.air === 2 && this.matchTime - p.apt > 0.4) this.openPlayerParachute();
      return;
    }
    if (p.veh) {
      this.exitVehicle();
      return;
    }
    if (p.zip) {
      p.zip = null;
      return;
    }
    if (p.nDeathLoot) {
      if (this.inspectingDeathBox === p.nDeathLoot) {
        this.closeDropInspector();
      } else {
        this.openDeathLootInspector(p.nDeathLoot);
      }
      return;
    }
    if (p.nd) {
      if (this.inspectingDrop === p.nd) {
        this.closeDropInspector();
      } else {
        this.openDropInspector(p.nd);
      }
      return;
    }
    if (p.nw) {
      this.takeGroundWeapon(p.nw);
      return;
    }
    if (p.nDoor) {
      this.toggleDoor(p.nDoor);
      return;
    }
    const nv = this.vehicles.find((v) => Math.hypot(v.x - p.x, v.z - p.z) < 6);
    if (nv) {
      p.veh = nv;
      p.ads = 0;
      this.autoSprint = false;
      this.vehicleNitro = 100;
      this.vehicleBoostHeld = false;
      this.vehicleBoostingNow = false;
      this.lowFuelBeeped = nv.fuel < 20;
      this.vehicleIdleTimers.delete(nv);
      this.cameraMode = 2;
      this.sound.playVehicleStart(nv.car, { x: nv.x, y: nv.y + 0.9, z: nv.z });
      if (nv.fuel <= 0) {
        this.setBanner('⛽ Tanque vazio! Passe em um galão vermelho no mapa para abastecer');
      }
      return;
    }
    if (this.vendingOpen) {
      this.closeVendingMachine();
      return;
    }
    if (this.nearbyVendingMachine) {
      this.vendingOpen = true;
      this.activeVendingMachine = this.nearbyVendingMachine;
      this.fireHeld = false;
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          // ignore
        }
      }
      this.sound.uiClick();
      this.emitHud();
      return;
    }
    for (const z of this.world.ziplines) {
      for (const s of [0, 1]) {
        const a = s ? z.b : z.a;
        const b = s ? z.a : z.b;
        if (Math.hypot(a[0] - p.x, a[2] - p.z) < 4.5 && p.y < 3) {
          p.zip = { a, b, t: 0, len: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) };
          return;
        }
      }
    }
    // If nothing nearby to interact with on foot, trigger tactical weapon inspect animation!
    if (p.w >= 0 && !p.ads && p.rl <= 0) {
      this.inspectWeapon();
    }
  }

  public closeVendingMachine(): void {
    if (!this.vendingOpen) return;
    this.vendingOpen = false;
    this.activeVendingMachine = null;
    this.emitHud();
  }

  public buyVendingItem(itemId: VendingShopItemHud['id']): boolean {
    if (!this.inMatch || !this.player || !this.vendingOpen) return false;
    const item = VENDING_SHOP_ITEMS.find((it) => it.id === itemId);
    if (!item) return false;
    if (this.matchTokens < item.cost) {
      this.setBanner(`🪙 Moedas FF insuficientes (${this.matchTokens}/${item.cost})`);
      this.sound.tone(180, 0.14, 'sawtooth', 0.08);
      return false;
    }
    const p = this.player;
    const caps = this.getBackpackCaps();
    this.matchTokens -= item.cost;
    if (itemId === 'vest3') {
      p.ar = Math.max(p.ar, 120);
      this.setBanner('🛡 Colete Blindado Nv.3 equipado na Máquina de Venda!');
    } else if (itemId === 'medkit2') {
      p.med = Math.min(caps.maxMedkits, p.med + 2);
      this.setBanner('➕ +2 Kits Médicos Táticos comprados!');
    } else if (itemId === 'gloo3') {
      p.ic = Math.min(caps.maxIceWalls, p.ic + 3);
      this.setBanner('🧊 +3 Paredes de Gelo adicionadas!');
    } else if (itemId === 'ammo_pack') {
      const cal = p.w >= 0 ? getWeaponCaliber(p.w) : '5.56mm';
      p.ammoReserve[cal] = Math.min(caps.maxAmmoPerCaliber, (p.ammoReserve[cal] ?? 0) + 120);
      this.setBanner(`🔫 +120 munições (${cal}) compradas!`);
    } else if (itemId === 'frags2') {
      p.gr = Math.min(caps.maxGrenades, p.gr + 2);
      p.smokeGr = Math.min(caps.maxSmokes, p.smokeGr + 2);
      this.setBanner('💣 +2 Granadas + 2 Fumaças adicionadas!');
    } else if (itemId === 'uav_drone') {
      this.playerDrones = Math.min(caps.maxDrones, this.playerDrones + 1);
      this.setBanner('🛸 +1 Drone Scanner UAV pronto para lançamento!');
    } else if (itemId === 'adrenaline') {
      p.hp = 100;
      p.ar = Math.min(120, Math.max(p.ar + 40, 80));
      this.impactPulse = Math.max(this.impactPulse, 0.55);
      this.setBanner('⚡ Injeção Adrenalina MAX · HP 100% + Blindagem reforçada!');
    } else if (itemId === 'awm_drop') {
      const awmId = 6;
      const awmSlot = WEAPONS[awmId]?.slot ?? 2;
      p.lo[awmSlot] = awmId;
      (p.am as number[])[awmId] = WEAPONS[awmId]?.mag ?? 5;
      p.ammoReserve['.338'] = Math.min(caps.maxAmmoPerCaliber, (p.ammoReserve['.338'] ?? 0) + 25);
      this.switchWeapon(awmSlot);
      this.impactPulse = Math.max(this.impactPulse, 0.72);
      this.setBanner('🎯 Sniper CheyTac M200 Lendária + 25 munições .338 equipada!');
    } else if (itemId === 'revive_squad') {
      const deadAllies = this.actors.filter((a) => a !== p && a.team === 0 && a.hp <= 0);
      if (deadAllies.length > 0) {
        deadAllies.forEach((ally, idx) => {
          ally.hp = 100;
          ally.ar = 75;
          ally.downed = false;
          ally.air = 3;
          ally.x = p.x + Math.cos(idx * 2.1) * 10;
          ally.z = p.z + Math.sin(idx * 2.1) * 10;
          ally.y = this.world.groundHeight(ally.x, ally.z) + 42;
          ally.vy = -8;
          ally.g.visible = true;
          ally.g.position.set(ally.x, ally.y, ally.z);
          if (ally.canopy) ally.canopy.visible = true;
          if (ally.marker) ally.marker.visible = true;
        });
        this.setBanner(`🪂 ${deadAllies.length} aliado(s) reanimado(s) de paraquedas!`);
      } else {
        p.hp = p.maxHp ?? 100;
        p.ar = Math.max(p.ar, 120);
        p.med = Math.min(caps.maxMedkits, p.med + 1);
        this.setBanner('💚 Reforço Tático Completo · HP 100% + Colete MAX + 1 Kit Médico!');
      }
      this.sound.playReviveComplete();
    } else if (itemId === 'custom_drop') {
      const dropX = p.x + rnd(-9, 9);
      const dropZ = p.z + rnd(-9, 9);
      this.spawnDropAt(dropX, dropZ, 'DROP PERSONALIZADO EDON');
      this.closeVendingMachine();
    } else if (itemId === 'bounty_contract') {
      let bestTarget: Actor | null = null;
      let bestDistSq = Infinity;
      for (let i = 0; i < this.actors.length; i++) {
        const a = this.actors[i];
        if (a === p || a.team === 0 || a.hp <= 0 || a.air !== 0) continue;
        const dSq = (a.x - p.x) * (a.x - p.x) + (a.z - p.z) * (a.z - p.z);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestTarget = a;
        }
      }
      if (bestTarget) {
        this.bountyTargetActor = bestTarget;
        this.bountyTimer = 50;
        this.setBanner(`🎯 CONTRATO CAÇADOR ATIVO! Alvo: ${bestTarget.n} (${Math.round(Math.sqrt(bestDistSq))}m) · +450🪙`);
        this.closeVendingMachine();
      } else {
        this.matchTokens += item.cost;
        this.setBanner('Nenhum rival em solo disponível para Contrato Caçador.');
        return false;
      }
    }
    this.sound.tone(740, 0.09, 'triangle', 0.12);
    this.sound.tone(980, 0.14, 'triangle', 0.11);
    this.emitHud();
    return true;
  }

  private jumpFromPlane(): void {
    if (!this.plane) return;
    this.sound.playParachuteWhoosh();
    this.player.air = 2;
    this.player.vy = -8;
    this.player.ux = this.plane.dx * 34;
    this.player.uz = this.plane.dz * 34;
    this.player.apt = this.matchTime;
    this.player.parachuteOpenT = 0;
    this.player.landingRoll = 0;
    this.playerAirSteerX = 0;
    this.playerAirSteerZ = 0;
    this.player.g.rotation.order = 'YXZ';
    this.player.g.rotation.set(-1.26, this.player.yaw, 0);
  }

  private openPlayerParachute(): void {
    const p = this.player;
    if (!p || p.air !== 2) return;
    p.air = 3;
    p.parachuteOpenT = 0;
    p.vy = Math.max(p.vy, -14.5);
    if (p.canopy) {
      p.canopy.visible = true;
      p.canopy.scale.set(0.12, 0.12, 0.12);
      p.canopy.rotation.set(0, 0, 0);
    }
    this.sound.playParachuteWhoosh();
    this.sound.tone(240, 0.28, 'triangle', 0.15);
    this.camShake = Math.max(this.camShake, 0.26);
    this.bodycamLandDip = Math.max(this.bodycamLandDip, 0.22);
    this.emitHud();
  }

  private takeGroundWeapon(d: GroundWeapon): void {
    const w = d.w;
    const sl = WEAPONS[w]?.slot ?? 0;
    const cal = getWeaponCaliber(w);
    this.player.lo[sl] = w;
    (this.player.am as number[])[w] = WEAPONS[w].mag;
    this.player.ammoReserve[cal] += WEAPONS[w].mag;
    this.syncPlayerReserve(this.player);
    this.player.rl = 0;
    this.player.w = w;
    this.player.lootAnim = 0.44;
    this.player.equipAnim = 0.28;
    if (d.skinIndex > 0) {
      this.playerWeaponSkins[w] = d.skinIndex;
    }
    const resolvedSkin = this.resolvePlayerWeaponSkin(w);
    applyWeaponSkin(this.player.g.gun, w, resolvedSkin);
    setGunAttachments(this.player.g.gun, w, {
      scopeVariant: this.playerScopeVariant,
      stockLevel: this.playerStockLevel,
      magLevel: this.playerMagLevel,
      silencer: this.playerHasSilencer && this.playerSilencerActive && canWeaponUseSilencer(w),
    });
    this.lastAppliedGunState = '';
    this.scene.remove(d.g);
    const idx = this.groundWeapons.indexOf(d);
    if (idx >= 0) this.groundWeapons.splice(idx, 1);
    this.player.nw = null;
    this.sound.tone(900, 0.1, 'square', 0.12);
    this.setBanner(`Equipou ${WEAPONS[w].n} (${cal})`);
  }

  private spawnDrop(): void {
    const half = this.world.halfSize;
    let xx = 0;
    let zz = 0;
    for (let i = 0; i < 18; i++) {
      const a = rnd(0, 6.28);
      const rr = rnd(0, Math.max(60, this.zoneRadius * 0.58));
      xx = Math.max(40 - half, Math.min(half - 40, this.zoneCenter.x + Math.cos(a) * rr));
      zz = Math.max(40 - half, Math.min(half - 40, this.zoneCenter.z + Math.sin(a) * rr));
      if (this.world.isFreeGround(xx, zz, 4.5) && !this.world.inHill(xx, zz, 5)) break;
    }
    this.spawnDropAt(xx, zz);
  }

  private spawnDropAt(xx: number, zz: number, customLabel?: string): void {
    const half = this.world.halfSize;
    xx = Math.max(25 - half, Math.min(half - 25, xx));
    zz = Math.max(25 - half, Math.min(half - 25, zz));
    const themeIdx = (this.dropIdCounter - 1) % TACTICAL_LOOT_THEMES.length;
    const theme = TACTICAL_LOOT_THEMES[themeIdx] || TACTICAL_LOOT_THEMES[0];
    const g = buildSupplyDrop(themeIdx);
    g.position.set(xx, 160, zz);
    this.scene.add(g);
    this.dynamicObjs.push(g);

    const sm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 2.6, 80, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: theme.primaryHex,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    sm.position.set(xx, this.world.surfaceHeight(xx, zz, 9999) + 40, zz);
    this.scene.add(sm);
    this.dynamicObjs.push(sm);

    const dropPreset = this.dropIdCounter % 3;
    const bpLevel = ([4, 5, 3, 2, 1][(this.dropIdCounter - 1) % 5]) as 1 | 2 | 3 | 4 | 5;
    const rifleW = dropPreset === 1 ? 2 : dropPreset === 2 ? 16 : 8;
    const shotW = dropPreset === 2 ? 14 : 5;
    const sniperW = dropPreset === 1 ? 6 : dropPreset === 2 ? 15 : 11;
    const rifleSk = this.pickCuratedSkin(rifleW, true);
    const shotSk = this.pickCuratedSkin(shotW, true);
    const sniperSk = this.pickCuratedSkin(sniperW, true);
    const items: DropLootItemHud[] = [
      {
        id: `w_${rifleW}`,
        kind: 'weapon',
        weaponIndex: rifleW,
        skinIndex: rifleSk,
        name: WEAPONS[rifleW].n,
        detail: `${WEAPONS[rifleW].at} · ${WEAPON_SKINS[rifleSk]?.n || 'Tática'} · ${WEAPONS[rifleW].mag} mun.`,
        taken: false,
      },
      {
        id: `w_${shotW}`,
        kind: 'weapon',
        weaponIndex: shotW,
        skinIndex: shotSk,
        name: WEAPONS[shotW].n,
        detail: `12 ga · ${WEAPON_SKINS[shotSk]?.n || 'Clássica'} · ${WEAPONS[shotW].mag} mun.`,
        taken: false,
      },
      {
        id: `w_${sniperW}`,
        kind: 'weapon',
        weaponIndex: sniperW,
        skinIndex: sniperSk,
        name: WEAPONS[sniperW].n,
        detail: `.338 · ${WEAPON_SKINS[sniperSk]?.n || 'Elite'} · Sniper`,
        taken: false,
      },
      {
        id: `g_bp_${bpLevel}`,
        kind: 'backpack',
        backpackLevel: bpLevel,
        name: BACKPACK_CONFIGS[bpLevel].name,
        detail: `Cap: ${BACKPACK_CONFIGS[bpLevel].maxMedkits} kits · ${BACKPACK_CONFIGS[bpLevel].maxIceWalls} gelo · ${BACKPACK_CONFIGS[bpLevel].maxAmmoPerCaliber} mun.`,
        taken: false,
      },
      { id: 'g_armor', kind: 'armor', armorAmount: 100, iceWalls: 2, name: 'Colete Blindado Nv.3', detail: '100 Blindagem + 2 Paredes de Gelo', taken: false },
      { id: 'a_silencer', kind: 'attachment', attachCategory: 'silencer', name: 'Supressor SOCOM QDC', detail: 'Supressor Titânio subsônico + Oculta tiros no radar [N]', taken: false },
      {
        id: dropPreset ? 'a_thermal_8x' : 'a_thermal_4x',
        kind: 'attachment',
        attachCategory: 'scope',
        scopeVariant: dropPreset ? 5 : 4,
        name: HOLO_SCOPES[dropPreset ? 5 : 4].name,
        detail: `Infravermelho FLIR ${HOLO_SCOPES[dropPreset ? 5 : 4].zoomLabel} · [K] alterna`,
        taken: false,
      },
      {
        id: 'a_stock_3',
        kind: 'attachment',
        attachCategory: 'stock',
        attachTier: 3,
        name: STOCK_TIERS[3].name,
        detail: 'Reduz 45% recuo e dispersão máxima',
        taken: false,
      },
      {
        id: 'a_mag_3',
        kind: 'attachment',
        attachCategory: 'mag',
        attachTier: 3,
        name: MAG_TIERS[3].name,
        detail: '+75% Munição por pente & recarga -38%',
        taken: false,
      },
      { id: 'c_medkit', kind: 'consumable', itemVariant: 'medkit', medkits: 2, frags: 0, smokes: 0, name: 'Kit Médico Tático (2x)', detail: 'Recupera +50 HP cada uso', taken: false },
      { id: 'c_frag', kind: 'consumable', itemVariant: 'frag', medkits: 0, frags: 2, smokes: 0, name: 'Granada Explosiva (2x)', detail: 'Alto poder explosivo de área', taken: false },
      { id: 'c_smoke', kind: 'consumable', itemVariant: 'smoke', medkits: 0, frags: 0, smokes: 2, name: 'Granada de Fumaça (2x)', detail: 'Cortina tática de cobertura', taken: false },
      { id: 'g_drone', kind: 'drone', drones: 1, name: 'Drone de Reconhecimento', detail: '+1 Drone Aéreo 15s (Tempo real)', taken: false },
    ];

    this.drops.push({
      id: this.dropIdCounter++,
      g,
      sm,
      x: xx,
      z: zz,
      y: 160,
      land: false,
      smokeActive: true,
      themeIdx,
      items,
    });
    this.setBanner(`🪂 ${customLabel || `DROP ${theme.label}`} a caminho! Veja no mapa`);
    this.sound.tone(500, 0.3, 'triangle', 0.14);
  }

  private openDropInspector(d: SupplyDrop): void {
    this.inspectingDeathBox = null;
    this.inspectingDrop = d;
    d.g.lid.rotation.x = -0.82;
    this.fireHeld = false;
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.sound.tone(420, 0.14, 'triangle', 0.12);
    this.emitHud();
  }

  private openDeathLootInspector(box: DeathLootBox): void {
    this.inspectingDrop = null;
    this.inspectingDeathBox = box;
    box.g.lid.rotation.x = -0.85;
    this.fireHeld = false;
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.sound.tone(480, 0.14, 'triangle', 0.12);
    this.emitHud();
  }

  public closeDropInspector(): void {
    this.inspectingDrop = null;
    this.inspectingDeathBox = null;
    this.emitHud();
  }

  public setInventoryOpen(open: boolean): void {
    if (open) {
      this.fireHeld = false;
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    }
    this.sound.uiClick();
  }

  private getInventoryDropCoords(): { x: number; y: number; z: number } {
    const p = this.player;
    const angle = p.yaw + rnd(-0.42, 0.42);
    const dist = 2.45 + rnd(0, 0.45);
    const half = this.world.halfSize - 6;
    const x = Math.max(-half, Math.min(half, p.x - Math.sin(angle) * dist));
    const z = Math.max(-half, Math.min(half, p.z - Math.cos(angle) * dist));
    const y = this.world.surfaceHeight(x, z, p.y + 1.4) + 0.1;
    return { x, y, z };
  }

  private buildIceWallDropMesh(): THREE.Group {
    const g = new THREE.Group();
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.65,
        roughness: 0.18,
        metalness: 0.2,
      }),
    );
    crystal.position.y = 0.42;
    g.add(crystal);
    const ring = new THREE.Mesh(
      _sharedGwRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    ring.scale.setScalar(0.55);
    g.add(ring);
    return g;
  }

  public dropPlayerWeapon(slotIdx: number): void {
    if (!this.inMatch || !this.player || this.player.hp <= 0 || this.player.air > 0) return;
    if (slotIdx < 0 || slotIdx > 2) return;
    const p = this.player;
    const w = p.lo[slotIdx];
    if (w < 0) return;

    const skinIndex = this.resolvePlayerWeaponSkin(w);
    const pos = this.getInventoryDropCoords();

    const g = new THREE.Group();
    const c = WEAPONS[w].color;
    const gun = buildWeapon();
    gun.position.set(0, 0.9, 0);
    applyWeaponSkin(gun, w, skinIndex);
    gun.rotation.z = 0.2;
    g.add(gun);

    const rg = new THREE.Mesh(
      _sharedGwRingGeo,
      new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }),
    );
    rg.rotation.x = -Math.PI / 2;
    rg.position.y = 0.06;
    g.add(rg);

    const bm = new THREE.Mesh(
      _sharedGwBeamGeo,
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
    );
    bm.position.y = 1.4;
    g.add(bm);

    g.position.set(pos.x, pos.y, pos.z);
    this.scene.add(g);
    this.dynamicObjs.push(g);
    this.groundWeapons.push({ g, gun, x: pos.x, z: pos.z, y: pos.y, w, skinIndex });

    p.lo[slotIdx] = -1;
    if (p.w === w) {
      const fallback = p.lo.find((slotW) => slotW >= 0);
      p.w = typeof fallback === 'number' ? fallback : -1;
      p.rl = 0;
      p.ads = 0;
      this.lastAppliedGunState = '';
    }
    this.sound.tone(240, 0.08, 'triangle', 0.11);
    this.setBanner(`📦 Arma descartada: ${WEAPONS[w].n}`);
    this.emitHud();
  }

  public equipPlayerScope(variant: HoloScopeType): void {
    if (!this.inMatch || !this.player || this.player.hp <= 0) return;
    if (!this.unlockedScopes.includes(variant)) return;
    this.playerScopeVariant = variant;
    this.lastAppliedGunState = '';
    this.sound.tone(740, 0.06, 'triangle', 0.09);
    const cfg = HOLO_SCOPES[variant];
    this.setBanner(`🔭 Mira equipada: ${cfg.name} (${cfg.zoomLabel})`);
    this.emitHud();
  }

  public dropPlayerAttachment(kind: 'scope' | 'silencer' | 'stock' | 'mag'): void {
    if (!this.inMatch || !this.player || this.player.hp <= 0 || this.player.air > 0) return;
    const pos = this.getInventoryDropCoords();
    const lockUntil = this.matchTime + 2.4;

    if (kind === 'silencer') {
      if (!this.playerHasSilencer) return;
      this.playerHasSilencer = false;
      this.playerSilencerActive = false;
      this.lastAppliedGunState = '';
      const mesh = buildSilencerPickupMesh();
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);
      this.dynamicObjs.push(mesh);
      this.consumablePickups.push({ g: mesh, x: pos.x, z: pos.z, y: pos.y, kind: 'silencer', pickupLockUntil: lockUntil });
      this.sound.tone(220, 0.08, 'triangle', 0.1);
      this.setBanner('📦 Supressor SOCOM QDC descartado no chão');
      this.emitHud();
      return;
    }

    if (kind === 'scope') {
      const sv = this.playerScopeVariant;
      if (sv === 0) return;
      this.unlockedScopes = this.unlockedScopes.filter((s) => s !== sv);
      if (this.unlockedScopes.length === 0) this.unlockedScopes = [0];
      this.playerScopeVariant = this.unlockedScopes[this.unlockedScopes.length - 1] ?? 0;
      this.lastAppliedGunState = '';
      const mesh = buildHoloScopePickupMesh(sv as 1 | 2 | 3 | 4 | 5);
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);
      this.dynamicObjs.push(mesh);
      this.attachmentPickups.push({ g: mesh, x: pos.x, z: pos.z, y: pos.y, category: 'scope', value: sv as 1 | 2 | 3 | 4 | 5, pickupLockUntil: lockUntil });
      this.sound.tone(220, 0.08, 'triangle', 0.1);
      this.setBanner(`📦 ${HOLO_SCOPES[sv].name} descartada no chão`);
      this.emitHud();
      return;
    }

    if (kind === 'stock') {
      const st = this.playerStockLevel;
      if (st === 0) return;
      this.playerStockLevel = 0;
      this.lastAppliedGunState = '';
      const mesh = buildStockPickupMesh(st as 1 | 2 | 3);
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);
      this.dynamicObjs.push(mesh);
      this.attachmentPickups.push({ g: mesh, x: pos.x, z: pos.z, y: pos.y, category: 'stock', value: st as 1 | 2 | 3, pickupLockUntil: lockUntil });
      this.sound.tone(220, 0.08, 'triangle', 0.1);
      this.setBanner(`📦 ${STOCK_TIERS[st].name} descartada no chão`);
      this.emitHud();
      return;
    }

    if (kind === 'mag') {
      const mg = this.playerMagLevel;
      if (mg === 0) return;
      this.playerMagLevel = 0;
      this.lastAppliedGunState = '';
      const mesh = buildMagPickupMesh(mg as 1 | 2 | 3);
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);
      this.dynamicObjs.push(mesh);
      this.attachmentPickups.push({ g: mesh, x: pos.x, z: pos.z, y: pos.y, category: 'mag', value: mg as 1 | 2 | 3, pickupLockUntil: lockUntil });
      this.sound.tone(220, 0.08, 'triangle', 0.1);
      this.setBanner(`📦 ${MAG_TIERS[mg].name} descartado no chão`);
      this.emitHud();
    }
  }

  public dropPlayerSupply(
    kind: 'medkit' | 'frag' | 'smoke' | 'ice_wall' | 'drone' | 'ammo',
    ammoCaliber?: AmmoCaliber,
    amount?: number,
  ): void {
    if (!this.inMatch || !this.player || this.player.hp <= 0 || this.player.air > 0) return;
    const p = this.player;
    const pos = this.getInventoryDropCoords();
    const lockUntil = this.matchTime + 2.4;

    if (kind === 'medkit') {
      if (p.med <= 0) return;
      p.med--;
      const mesh = buildMedkitPickupMesh();
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);
      this.dynamicObjs.push(mesh);
      this.consumablePickups.push({ g: mesh, x: pos.x, z: pos.z, y: pos.y, kind: 'medkit', pickupLockUntil: lockUntil });
      this.sound.tone(230, 0.07, 'triangle', 0.09);
      this.setBanner('📦 Kit Médico descartado no chão');
      this.emitHud();
      return;
    }

    if (kind === 'frag') {
      if (p.gr <= 0) return;
      p.gr--;
      const mesh = buildFragGrenadePickupMesh();
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);
      this.dynamicObjs.push(mesh);
      this.consumablePickups.push({ g: mesh, x: pos.x, z: pos.z, y: pos.y, kind: 'frag', pickupLockUntil: lockUntil });
      this.sound.tone(230, 0.07, 'triangle', 0.09);
      this.setBanner('📦 Granada Explosiva descartada no chão');
      this.emitHud();
      return;
    }

    if (kind === 'smoke') {
      if (p.smokeGr <= 0) return;
      p.smokeGr--;
      const mesh = buildSmokeGrenadePickupMesh();
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);
      this.dynamicObjs.push(mesh);
      this.consumablePickups.push({ g: mesh, x: pos.x, z: pos.z, y: pos.y, kind: 'smoke', pickupLockUntil: lockUntil });
      this.sound.tone(230, 0.07, 'triangle', 0.09);
      this.setBanner('📦 Granada de Fumaça descartada no chão');
      this.emitHud();
      return;
    }

    if (kind === 'ice_wall') {
      if (p.ic <= 0) return;
      p.ic--;
      const mesh = this.buildIceWallDropMesh();
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);
      this.dynamicObjs.push(mesh);
      this.consumablePickups.push({ g: mesh, x: pos.x, z: pos.z, y: pos.y, kind: 'ice_wall', pickupLockUntil: lockUntil });
      this.sound.tone(280, 0.07, 'triangle', 0.09);
      this.setBanner('📦 Parede de Gelo descartada no chão');
      this.emitHud();
      return;
    }

    if (kind === 'drone') {
      if (this.playerDrones <= 0) return;
      this.playerDrones--;
      const mesh = buildDronePickupMesh();
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);
      this.dynamicObjs.push(mesh);
      this.dronePickups.push({ g: mesh, x: pos.x, z: pos.z, y: pos.y, pickupLockUntil: lockUntil });
      this.sound.tone(250, 0.07, 'triangle', 0.09);
      this.setBanner('📦 Drone Recon descartado no chão');
      this.emitHud();
      return;
    }

    if (kind === 'ammo' && ammoCaliber && ammoCaliber in p.ammoReserve) {
      const cur = p.ammoReserve[ammoCaliber] || 0;
      if (cur <= 0) return;
      const dropAmt = Math.max(1, Math.min(cur, amount ?? Math.ceil(cur / 2)));
      p.ammoReserve[ammoCaliber] = cur - dropAmt;
      this.syncPlayerReserve(p);
      const g = buildAmmoBoxMesh(ammoCaliber);
      g.position.set(pos.x, pos.y, pos.z);
      this.scene.add(g);
      this.dynamicObjs.push(g);
      this.ammoPickups.push({
        g,
        x: pos.x,
        z: pos.z,
        y: pos.y,
        caliber: ammoCaliber,
        amount: dropAmt,
        pickupLockUntil: lockUntil,
      });
      this.sound.tone(210, 0.07, 'triangle', 0.09);
      this.setBanner(`📦 Munição ${ammoCaliber} (-${dropAmt}) descartada`);
      this.emitHud();
    }
  }

  public setLobbyCameraMode(mode: LobbyCameraMode): void {
    this.lobbyHangar?.setCameraLayoutMode(mode);
  }

  public adjustLobbyZoom(delta: number): void {
    this.lobbyHangar?.adjustZoom(delta);
  }

  public rotateLobbyHero(deltaRad: number): void {
    this.lobbyYawVelocity += deltaRad * 4.5;
  }

  public resetLobbyCamera(): void {
    this.lobbyYaw = Math.PI - 0.24;
    this.lobbyYawVelocity = 0;
    this.lobbyHangar?.resetView();
    if (this.lobbyPreview) {
      this.lobbyPreview.rotation.y = this.lobbyYaw;
    }
  }

  public setLobbyChristmasMode(enabled: boolean): void {
    this.lobbyHangar?.setChristmasMode(enabled);
  }

  public captureLobbyPhotoDataUrl(): string | null {
    if (this.disposed) return null;
    try {
      this.renderer.render(this.scene, this.camera);
      return this.renderer.domElement.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  public pickupNearbyGroundLoot(uid: string): void {
    if (!this.inMatch || !this.player || this.player.hp <= 0 || this.player.air > 0 || this.player.veh) return;
    const p = this.player;
    const maxDistSq = 9.5 * 9.5;
    const [prefix, idxStr] = uid.split(':');
    const idx = Number(idxStr);
    if (!Number.isInteger(idx) || idx < 0) return;

    if (prefix === 'gw') {
      const gw = this.groundWeapons[idx];
      if (!gw) return;
      const dSq = (gw.x - p.x) * (gw.x - p.x) + (gw.z - p.z) * (gw.z - p.z);
      if (dSq > maxDistSq) return;
      this.takeGroundWeapon(gw);
      this.emitHud();
      return;
    }

    const caps = this.getBackpackCaps();
    if (prefix === 'cp') {
      const cp = this.consumablePickups[idx];
      if (!cp) return;
      const dSq = (cp.x - p.x) * (cp.x - p.x) + (cp.z - p.z) * (cp.z - p.z);
      if (dSq > maxDistSq) return;
      let collected = false;
      if (cp.kind === 'silencer' && !this.playerHasSilencer) {
        this.playerHasSilencer = true;
        this.playerSilencerActive = true;
        this.lastAppliedGunState = '';
        this.setBanner('🔇 Supressor SOCOM QDC coletado!');
        collected = true;
      } else if (cp.kind === 'medkit' && p.med < caps.maxMedkits) {
        p.med++;
        this.setBanner(`✚ Kit Médico coletado (${p.med})`);
        collected = true;
      } else if (cp.kind === 'frag' && p.gr < caps.maxGrenades) {
        p.gr++;
        this.setBanner(`💣 Granada M67 coletada (${p.gr})`);
        collected = true;
      } else if (cp.kind === 'smoke' && p.smokeGr < caps.maxSmokes) {
        p.smokeGr++;
        this.setBanner(`💨 Granada de Fumaça coletada (${p.smokeGr})`);
        collected = true;
      } else if (cp.kind === 'ice_wall' && p.ic < caps.maxIceWalls) {
        p.ic++;
        this.setBanner(`🧊 Parede de Gelo coletada (${p.ic})`);
        collected = true;
      } else {
        this.setBanner('Mochila cheia para este item');
      }
      if (collected) {
        p.lootAnim = 0.34;
        this.sound.playLootPickup('gear');
        this.scene.remove(cp.g);
        this.consumablePickups.splice(idx, 1);
      }
      this.emitHud();
      return;
    }

    if (prefix === 'ap') {
      const ap = this.ammoPickups[idx];
      if (!ap) return;
      const dSq = (ap.x - p.x) * (ap.x - p.x) + (ap.z - p.z) * (ap.z - p.z);
      if (dSq > maxDistSq) return;
      if (p.ammoReserve[ap.caliber] >= caps.maxAmmoPerCaliber) {
        this.setBanner(`Munição ${ap.caliber} no limite da mochila`);
        this.emitHud();
        return;
      }
      p.ammoReserve[ap.caliber] = Math.min(caps.maxAmmoPerCaliber, p.ammoReserve[ap.caliber] + ap.amount);
      p.lootAnim = 0.34;
      this.syncPlayerReserve(p);
      this.sound.playLootPickup('ammo');
      this.setBanner(`Munição ${ap.caliber} (+${ap.amount})`);
      this.scene.remove(ap.g);
      this.ammoPickups.splice(idx, 1);
      this.emitHud();
      return;
    }

    if (prefix === 'att') {
      const att = this.attachmentPickups[idx];
      if (!att) return;
      const dSq = (att.x - p.x) * (att.x - p.x) + (att.z - p.z) * (att.z - p.z);
      if (dSq > maxDistSq) return;
      const equipped = this.equipAttachment(att.category, att.value);
      if (equipped) {
        p.lootAnim = 0.36;
        this.sound.playLootPickup('weapon');
        this.scene.remove(att.g);
        this.attachmentPickups.splice(idx, 1);
      }
      this.emitHud();
      return;
    }

    if (prefix === 'bp') {
      const bp = this.backpackPickups[idx];
      if (!bp) return;
      const dSq = (bp.x - p.x) * (bp.x - p.x) + (bp.z - p.z) * (bp.z - p.z);
      if (dSq > maxDistSq) return;
      if (bp.level > p.backpackLevel) {
        p.backpackLevel = bp.level;
        p.lootAnim = 0.38;
        this.sound.playLootPickup('gear');
        this.setBanner(`🎒 ${BACKPACK_CONFIGS[bp.level].name} equipada!`);
        this.scene.remove(bp.g);
        this.backpackPickups.splice(idx, 1);
      }
      this.emitHud();
      return;
    }

    if (prefix === 'dp') {
      const dp = this.dronePickups[idx];
      if (!dp) return;
      const dSq = (dp.x - p.x) * (dp.x - p.x) + (dp.z - p.z) * (dp.z - p.z);
      if (dSq > maxDistSq) return;
      if (this.playerDrones < caps.maxDrones) {
        this.playerDrones++;
        p.lootAnim = 0.34;
        this.sound.playLootPickup('gear');
        this.setBanner(`🛸 Drone de Reconhecimento coletado (${this.playerDrones})`);
        this.scene.remove(dp.g);
        this.dronePickups.splice(idx, 1);
      }
      this.emitHud();
    }
  }

  private checkDropSmoke(d: SupplyDrop): void {
    const hasItemsLeft = d.items.some((it) => !it.taken);
    if (!hasItemsLeft && d.smokeActive) {
      d.smokeActive = false;
      d.sm.visible = false;
      d.g.beacon.visible = false;
      const groundY = this.world.surfaceHeight(d.x, d.z, 9999);
      this.particleSystem.spawnAirdropOpen(
        _fxPos.set(d.x, d.y, d.z),
        groundY,
        this.loadout.particleDensity,
      );
      const themeLabel = TACTICAL_LOOT_THEMES[d.themeIdx]?.label || 'Drop Tático';
      this.setBanner(`Todos os itens do ${themeLabel} coletados — fumaça apagada!`);
    }
  }

  private applyLootItem(item: DropLootItemHud, sourceLabel: string): void {
    if (item.taken) return;
    item.taken = true;
    this.player.lootAnim = 0.44;
    const caps = this.getBackpackCaps();

    if (item.kind === 'weapon' && typeof item.weaponIndex === 'number') {
      const w = item.weaponIndex;
      const sl = WEAPONS[w]?.slot ?? 0;
      const cal = getWeaponCaliber(w);
      this.player.lo[sl] = w;
      (this.player.am as number[])[w] = WEAPONS[w].mag;
      this.player.ammoReserve[cal] = Math.min(caps.maxAmmoPerCaliber, this.player.ammoReserve[cal] + WEAPONS[w].mag * 2);
      this.syncPlayerReserve(this.player);
      this.player.rl = 0;
      this.player.w = w;
      this.player.equipAnim = 0.28;
      if (typeof item.skinIndex === 'number' && item.skinIndex > 0) {
        this.playerWeaponSkins[w] = item.skinIndex;
      }
      applyWeaponSkin(this.player.g.gun, w, this.resolvePlayerWeaponSkin(w));
      this.lastAppliedGunState = '';
      this.sound.tone(760, 0.12, 'square', 0.12);
      this.setBanner(`Coletou ${item.name} (${sourceLabel})`);
    } else if (item.kind === 'ammo' && item.ammoCaliber && item.ammoAmount) {
      const ammoCal = item.ammoCaliber as keyof typeof this.player.ammoReserve;
      if (ammoCal in this.player.ammoReserve) {
        this.player.ammoReserve[ammoCal] = Math.min(
          caps.maxAmmoPerCaliber,
          this.player.ammoReserve[ammoCal] + item.ammoAmount,
        );
      }
      this.syncPlayerReserve(this.player);
      this.sound.tone(860, 0.08, 'triangle', 0.11);
      this.setBanner(`Coletou ${item.name} (+${item.ammoAmount})`);
    } else if (item.kind === 'backpack' && item.backpackLevel) {
      if (item.backpackLevel > this.player.backpackLevel) {
        this.player.backpackLevel = item.backpackLevel;
        this.sound.tone(920, 0.14, 'triangle', 0.14);
        this.setBanner(`🎒 ${BACKPACK_CONFIGS[item.backpackLevel].name} equipada!`);
      } else {
        this.setBanner(`Você já possui mochila Nv.${this.player.backpackLevel}`);
      }
    } else if (item.kind === 'ice_wall') {
      const addIce = item.iceWalls ?? 1;
      this.player.ic = Math.min(caps.maxIceWalls, this.player.ic + addIce);
      this.sound.tone(660, 0.12, 'triangle', 0.12);
      this.setBanner(`Coletou +${addIce} Parede(s) de Gelo`);
    } else if (item.kind === 'armor') {
      this.player.ar = Math.max(this.player.ar, item.armorAmount ?? 100);
      if (item.iceWalls) {
        this.player.ic = Math.min(caps.maxIceWalls, this.player.ic + item.iceWalls);
      }
      this.sound.tone(540, 0.15, 'triangle', 0.14);
      this.setBanner(`Coletou ${item.name}`);
    } else if (item.kind === 'attachment') {
      if (item.attachCategory === 'scope' && item.scopeVariant) {
        this.equipAttachment('scope', item.scopeVariant, sourceLabel);
        this.sound.tone(920, 0.12, 'triangle', 0.13);
      } else if (item.attachCategory === 'stock' && item.attachTier) {
        this.equipAttachment('stock', item.attachTier, sourceLabel);
        this.sound.tone(860, 0.12, 'triangle', 0.13);
      } else if (item.attachCategory === 'mag' && item.attachTier) {
        this.equipAttachment('mag', item.attachTier, sourceLabel);
        this.sound.tone(860, 0.12, 'triangle', 0.13);
      } else {
        this.playerHasSilencer = true;
        this.playerSilencerActive = true;
        this.lastAppliedGunState = '';
        this.sound.tone(880, 0.12, 'triangle', 0.13);
        this.setBanner('🔇 Supressor SOCOM QDC equipado! [N] para alternar');
      }
    } else if (item.kind === 'consumable') {
      this.player.med = Math.min(caps.maxMedkits, this.player.med + (item.medkits ?? 2));
      this.player.gr = Math.min(caps.maxGrenades, this.player.gr + (item.frags ?? 2));
      this.player.smokeGr = Math.min(caps.maxSmokes, this.player.smokeGr + (item.smokes ?? 2));
      this.sound.tone(620, 0.12, 'triangle', 0.12);
      this.setBanner('Coletou suprimentos médicos e granadas');
    } else if (item.kind === 'drone') {
      this.playerDrones = Math.min(caps.maxDrones, this.playerDrones + (item.drones ?? 1));
      this.sound.tone(860, 0.14, 'sine', 0.14);
      this.setBanner('Coletou Drone de Reconhecimento');
    }
  }

  private applyDropItem(d: SupplyDrop, item: DropLootItemHud): void {
    this.applyLootItem(item, 'Drop Tático');
    d.g.lid.rotation.x = -0.82;
    this.checkDropSmoke(d);
    this.emitHud();
  }

  public collectDropItem(dropId: number, itemId: string): void {
    const d = this.drops.find((q) => q.id === dropId);
    if (d) {
      const item = d.items.find((it) => it.id === itemId);
      if (item) this.applyDropItem(d, item);
      return;
    }
    const box = this.deathLootBoxes.find((b) => b.id === dropId);
    if (box) {
      const item = box.items.find((it) => it.id === itemId);
      if (item) {
        this.applyLootItem(item, `Loot ${box.ownerNick}`);
        box.g.lid.rotation.x = -0.85;
        this.emitHud();
      }
    }
  }

  public collectAllDropWeapons(dropId: number): void {
    const d = this.drops.find((q) => q.id === dropId);
    if (d) {
      for (const item of d.items) {
        if (item.kind === 'weapon' && !item.taken) {
          this.applyDropItem(d, item);
        }
      }
      this.emitHud();
      return;
    }
    const box = this.deathLootBoxes.find((b) => b.id === dropId);
    if (box) {
      for (const item of box.items) {
        if (item.kind === 'weapon' && !item.taken) {
          this.applyLootItem(item, `Loot ${box.ownerNick}`);
        }
      }
      box.g.lid.rotation.x = -0.85;
      this.emitHud();
    }
  }

  public collectAllDropItems(dropId: number): void {
    const d = this.drops.find((q) => q.id === dropId);
    if (d) {
      for (const item of d.items) {
        if (!item.taken) {
          this.applyDropItem(d, item);
        }
      }
      this.emitHud();
      return;
    }
    const box = this.deathLootBoxes.find((b) => b.id === dropId);
    if (box) {
      for (const item of box.items) {
        if (!item.taken) {
          this.applyLootItem(item, `Loot ${box.ownerNick}`);
        }
      }
      box.g.lid.rotation.x = -0.85;
      this.emitHud();
    }
  }

  public setTouchJoystick(x: number, z: number, sprint: boolean): void {
    this.joyX = x;
    this.joyZ = z;
    this.joyRun = sprint;
  }

  private getActiveLookSensitivity(): number {
    const base = this.effectiveMode() === 0 ? this.loadout.sensFirstPerson : this.loadout.sensThirdPerson;
    if (!this.player?.ads) return base;
    const ss = this.loadout.scopeSens;
    if (!ss) return base;
    const sv = this.playerScopeVariant;
    if (sv === 5 || this.loadout.sc === 2) return base * ss.scope8x;
    if (sv === 4 || this.loadout.sc === 1 || isSniperWeapon(this.player.w)) return base * ss.scope4x;
    if (sv === 2 || sv === 3) return base * ss.scope2x;
    return base * ss.redDot;
  }

  public addTouchLook(dx: number, dy: number): void {
    if (!this.inMatch || !this.player || this.paused) return;
    const k = 0.0055 * this.getActiveLookSensitivity() * (this.player.ads ? 0.5 : 1);
    if (this.spectating) {
      this.spectateYaw -= dx * k;
      this.spectatePitch = Math.max(-0.85, Math.min(0.45, this.spectatePitch - dy * k));
      return;
    }
    if (this.droneState) {
      this.droneState.yaw -= dx * k;
      this.droneState.pitch = clampPitch(this.droneState.pitch - dy * k);
      return;
    }
    this.player.yaw -= dx * k;
    this.player.pitch = clampPitch(this.player.pitch - dy * k);
  }

  private getSpectateCandidates(): Actor[] {
    return this.actors.filter((a) => a !== this.player && a.hp > 0);
  }

  private getSpectateTarget(): Actor | null {
    const candidates = this.getSpectateCandidates();
    if (candidates.length === 0) return null;
    if (this.spectateTargetIdx >= candidates.length || this.spectateTargetIdx < 0) {
      this.spectateTargetIdx = 0;
    }
    return candidates[this.spectateTargetIdx] || null;
  }

  public spectateNext(): void {
    if (!this.spectating) return;
    const candidates = this.getSpectateCandidates();
    if (candidates.length === 0) return;
    this.spectateTargetIdx = (this.spectateTargetIdx + 1) % candidates.length;
    this.sound.uiClick();
    this.emitHud();
  }

  public spectatePrev(): void {
    if (!this.spectating) return;
    const candidates = this.getSpectateCandidates();
    if (candidates.length === 0) return;
    this.spectateTargetIdx = (this.spectateTargetIdx - 1 + candidates.length) % candidates.length;
    this.sound.uiClick();
    this.emitHud();
  }

  public giveSpectateLike(): { targetId: string; targetNick: string; targetIsReal: boolean } | null {
    if (!this.spectating) return null;
    const target = this.getSpectateTarget();
    if (!target) return null;
    const tid = target.remoteId || target.friendId || `bot_${target.n}`;
    if (this.spectateLikedIds.has(tid)) return null;
    this.spectateLikedIds.add(tid);
    if (target.remoteId && this.mpClient?.isConnected()) {
      this.mpClient.sendLike(target.remoteId);
    }
    this.sound.tone(960, 0.12, 'triangle', 0.15);
    this.emitNotification('like', `👍 Like enviado para ${target.n}!`, target.remoteId ? 'Jogador notificado ao vivo' : 'Reconhecimento enviado', 'pink');
    this.emitHud();
    return { targetId: tid, targetNick: target.n, targetIsReal: Boolean(target.remoteId) };
  }

  public finishSpectatingToSummary(): void {
    if (!this.inMatch || !this.pendingMatchSummary) return;
    const summary: MatchSummary = {
      ...this.pendingMatchSummary,
      likesReceived: this.matchLikes,
    };
    this.pendingMatchSummary = null;
    this.spectating = false;
    this.inMatch = false;
    this.activeRoomId = null;
    this.paused = false;
    this.fireHeld = false;
    this.viewModel.visible = false;
    this.mpClient?.leaveOnlineMatch();
    this.voice.leaveMatch();
    this.sound.setAmbience(false);
    this.sound.updateVehicleEngine(null);
    this.sound.clearNearbyVehicles();
    if (document.pointerLockElement) document.exitPointerLock();
    this.callbacks.onMatchEnd(summary);
  }

  private enterSpectatorMode(summary: MatchSummary): void {
    this.pendingMatchSummary = summary;
    this.spectating = true;
    this.spectateAutoFinishTimer = 0;
    this.fireHeld = false;
    this.keys = {};
    this.player.g.visible = false;
    if (this.player.canopy) this.player.canopy.visible = false;
    this.viewModel.visible = false;
    this.inspectingDrop = null;
    if (this.droneState) this.stopReconDrone();
    if (document.pointerLockElement) document.exitPointerLock();

    const candidates = this.getSpectateCandidates();
    let initialIdx = 0;
    const killer = this.player.lastAttacker;
    if (killer && killer !== this.player && killer.hp > 0) {
      const kIdx = candidates.indexOf(killer);
      if (kIdx >= 0) initialIdx = kIdx;
    } else if (candidates.length > 0) {
      let bestDist = Infinity;
      candidates.forEach((c, idx) => {
        const d = Math.hypot(c.x - this.player.x, c.z - this.player.z);
        if (d < bestDist) {
          bestDist = d;
          initialIdx = idx;
        }
      });
    }
    this.spectateTargetIdx = initialIdx;
    const target = candidates[initialIdx];
    this.spectateYaw = target ? target.yaw : 0.35;
    this.spectatePitch = -0.24;
    this.killcamReplayTimer = 3.8;
    this.killcamOrbitYaw = this.spectateYaw - 0.85;
    this.emitNotification(
      'kill',
      `Você foi eliminado em #${summary.placement}`,
      target ? `Killcam ativa · Assistindo ${target.n} ao vivo!` : 'Assistindo a partida ao vivo',
      'red',
    );
    this.emitHud();
  }

  public replayKillcam(): void {
    if (!this.spectating || !this.lastKillcamRecap) return;
    this.killcamReplayTimer = 3.8;
    this.killcamOrbitYaw = this.spectateYaw - 0.9;
    this.sound.uiClick();
    this.emitHud();
  }

  public setTouchFire(firing: boolean): void {
    this.fireHeld = firing;
  }

  public setTouchJump(down: boolean): void {
    this.keys[' '] = down;
  }

  public toggleSprint(): void {
    if (!this.inMatch || !this.player || this.paused) return;
    this.autoSprint = !this.autoSprint;
    if (this.autoSprint && this.player.cr) {
      this.player.cr = 0;
    }
    this.sound.uiClick();
    this.emitHud();
  }

  public setVehicleBoost(active: boolean): void {
    this.vehicleBoostHeld = active;
  }

  public honkVehicleHorn(): void {
    if (!this.inMatch || !this.player?.veh || this.paused) return;
    const hv = this.player.veh;
    this.sound.playVehicleHorn(hv.car, { x: hv.x, y: hv.y + 1.0, z: hv.z });
  }

  public setPeek(dir: -1 | 0 | 1): void {
    if (!this.inMatch || !this.player || this.player.veh || this.player.air > 0) {
      this.peekDir = 0;
      return;
    }
    this.peekDir = this.peekDir === dir ? 0 : dir;
  }

  public setHoldBreath(active: boolean): void {
    this.touchHoldBreath = active;
  }

  public playPassPurchaseChime(): void {
    this.sound.playPassPurchaseChime();
  }

  private isScoped(): boolean {
    const p = this.player;
    if (!p || !p.ads || p.veh || !canWeaponUseScope(p.w)) return false;
    return isSniperWeapon(p.w) || this.playerScopeVariant === 4 || this.playerScopeVariant === 5 || this.loadout.sc > 0;
  }

  private effectiveMode(): CameraMode {
    return this.isScoped() ? 0 : this.cameraMode;
  }

  private stepMatch(dt: number): void {
    const p = this.player;
    this.matchTime += dt;
    this.skyCanvasTimer += dt;
    if (p.regen && p.hp > 0) p.hp = Math.min(p.maxHp ?? 100, p.hp + p.regen * dt);
    if (!this.clashActive && p.hp > 0 && !p.air) {
      this.tokenSurvivalTick += dt;
      if (this.tokenSurvivalTick >= 15) {
        this.tokenSurvivalTick = 0;
        this.matchTokens += 25;
      }
    }

    // Procedural dynamic weather cycle progression (throttled sky rebuilds to avoid per-frame CPU/GPU stalls)
    if (this.loadout.dynamicWeather) {
      if (this.weatherTransitioning) {
        this.weatherBlend = Math.min(1, this.weatherBlend + dt / 10);
        this.weatherSyncTimer += dt;
        if (this.weatherBlend >= 1) {
          this.weatherFrom = this.weatherTo;
          this.weatherTransitioning = false;
          this.weatherSyncTimer = 0;
          this.weatherHoldTimer = 28 + Math.random() * 14;
          this.updateSky(this.currentHour, true);
        } else if (this.weatherSyncTimer >= 0.16) {
          this.weatherSyncTimer = 0;
          this.updateSky(this.currentHour);
        }
      } else {
        this.weatherHoldTimer -= dt;
        if (this.weatherHoldTimer <= 0) {
          this.weatherTo = this.pickNextWeather(this.weatherFrom);
          this.weatherBlend = 0;
          this.weatherSyncTimer = 0;
          this.weatherTransitioning = true;
          this.announceWeatherShift(this.weatherTo);
        } else {
          this.weatherGustTimer += dt;
          if (this.weatherGustTimer >= 0.45) {
            this.weatherGustTimer = 0;
            this.updateSky(this.currentHour);
          }
        }
      }
    }

    // Decay transient feedback timers
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleLight.intensity = 0;
        if (p.g.gun.muzzleFlash) p.g.gun.muzzleFlash.visible = false;
        if (this.viewModel.gun.muzzleFlash) this.viewModel.gun.muzzleFlash.visible = false;
      }
    }
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }
    if (this.codmMedalTimer > 0) {
      this.codmMedalTimer = Math.max(0, this.codmMedalTimer - dt);
      if (this.codmMedalTimer <= 0) this.codmMedal = null;
    }
    if (this.codmMultiKillWindow > 0) {
      this.codmMultiKillWindow = Math.max(0, this.codmMultiKillWindow - dt);
      if (this.codmMultiKillWindow <= 0) this.codmMultiKillCount = 0;
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    if (this.damageDirTimer > 0) {
      this.damageDirTimer -= dt;
      if (this.damageDirTimer <= 0) this.damageDirRad = null;
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerMessage = '';
    }
    if (this.streakTimer > 0) {
      this.streakTimer -= dt;
      if (this.streakTimer <= 0) this.streakMessage = '';
    }
    if (this.killBannerTimer > 0) {
      this.killBannerTimer = Math.max(0, this.killBannerTimer - dt);
    }
    this.updateGlooPreview();
    for (let i = this.gunfirePings.length - 1; i >= 0; i--) {
      this.gunfirePings[i].t -= dt;
      if (this.gunfirePings[i].t <= 0) this.gunfirePings.splice(i, 1);
    }
    this.allyPingCooldown = Math.max(0, this.allyPingCooldown - dt);
    if (this.dryFireCd > 0) this.dryFireCd = Math.max(0, this.dryFireCd - dt);
    for (let i = this.enemyPings.length - 1; i >= 0; i--) {
      const ep = this.enemyPings[i];
      ep.t -= dt;
      if (ep.t <= 0) {
        this.scene.remove(ep.mesh);
        this.enemyPings.splice(i, 1);
        continue;
      }
      const diamond = ep.mesh.children[0];
      const ring = ep.mesh.children[1] as THREE.Mesh | undefined;
      if (diamond) {
        diamond.rotation.y += dt * 3.4;
        diamond.position.y = 3.1 + Math.sin(this.matchTime * 5) * 0.28;
      }
      if (ring) {
        const pulse = 1 + 0.35 * ((this.matchTime * 2.2) % 1);
        ring.scale.setScalar(pulse);
        (ring.material as THREE.MeshBasicMaterial).opacity = Math.min(0.85, (ep.t / ep.maxT) * 1.1);
      }
    }

    // Clash (X1 / 2v2 / 4v4) Round & Safe Zone Logic
    const half = this.world.halfSize;
    if (this.clashActive) {
      this.clashPhaseTimer -= dt;
      if (this.clashPhase === 'buy') {
        if (this.clashPhaseTimer <= 0) {
          this.beginClashCombat();
        }
      } else if (this.clashPhase === 'combat') {
        const combatElapsed = Math.max(0, 75 - this.clashPhaseTimer);
        const startR = this.clashArenaRadius;
        if (this.clashTeamSize === 1) {
          // X1 Safe Zone shrinks steadily from 60m down to 8m at 1.5m/s after 10s of combat
          if (combatElapsed > 10) {
            this.zoneRadius = Math.max(8, startR - (combatElapsed - 10) * 1.5);
          } else {
            this.zoneRadius = startR;
          }
        } else if (combatElapsed > 22) {
          this.zoneRadius = Math.max(12, startR - (combatElapsed - 22) * 1.9);
        } else {
          this.zoneRadius = startR;
        }

        let aliveA = 0;
        let aliveB = 0;
        for (let i = 0; i < this.actors.length; i++) {
          const a = this.actors[i];
          if (a.hp > 0) {
            if (a.team === 0) aliveA++;
            else aliveB++;
          }
        }
        if (aliveA === 0 || aliveB === 0 || this.clashPhaseTimer <= 0) {
          const teamAWon = aliveB === 0 || (this.clashPhaseTimer <= 0 && aliveA >= aliveB);
          if (teamAWon) this.clashWinsA++;
          else this.clashWinsB++;
          this.clashCash += teamAWon ? 1800 : 1300;
          this.clashPhase = 'round_end';
          this.clashPhaseTimer = 2.6;
          this.fireHeld = false;
          this.sound.tone(teamAWon ? 880 : 320, 0.28, 'triangle', 0.16);
          this.setBanner(
            teamAWon
              ? `🏆 ROUND ${this.clashRound} VENCIDO! (+$1.800)`
              : `❌ ROUND ${this.clashRound} PERDIDO (+$1.300)`,
          );
        }
      } else if (this.clashPhase === 'round_end') {
        if (this.clashPhaseTimer <= 0) {
          if (this.clashWinsA >= 4 || this.clashWinsB >= 4) {
            this.finishClashMatch(this.clashWinsA >= 4);
            return;
          }
          this.clashRound++;
          this.startClashRound(false);
        }
      }
    } else {
      // Safe Zone shrink (Battle Royale)
      this.zoneRadius = Math.max(18, 980 - this.matchTime * 2.4);
    }
    this.world.zoneMesh.scale.set(this.zoneRadius, 1, this.zoneRadius);
    this.world.zoneMesh.position.set(this.zoneCenter.x, 45, this.zoneCenter.z);
    if (!this.world.zoneMesh.visible) this.world.zoneMesh.visible = true;

    if (p.hp > 0 && this.spectatorsCount > 0) {
      this.botLikeTimer -= dt;
      if (this.botLikeTimer <= 0) {
        this.botLikeTimer = rnd(14, 24);
        const admirer = BOT_NAMES[(Math.random() * BOT_NAMES.length) | 0];
        this.receiveExternalLike(admirer, Math.random() < 0.35);
      }
    }

    let mx = 0;
    let mz = 0;
    let sprint = false;

    if (!this.spectating && p.hp > 0) {
      p.cd -= dt;
      const lookSens = this.getActiveLookSensitivity();
      if (this.keys.arrowleft) p.yaw += 2.2 * dt * lookSens;
      if (this.keys.arrowright) p.yaw -= 2.2 * dt * lookSens;
      if (this.keys.arrowup) p.pitch = clampPitch(p.pitch + 1.3 * dt);
      if (this.keys.arrowdown) p.pitch = clampPitch(p.pitch - 1.3 * dt);

      mx = (this.keys.d ? 1 : 0) - (this.keys.a ? 1 : 0);
      mz = (this.keys.s ? 1 : 0) - (this.keys.w ? 1 : 0);
      if (this.keys.s || p.cr || p.veh || p.ads) {
        this.autoSprint = false;
      }
      sprint = Boolean(this.keys.shift || this.autoSprint);

      if (Math.hypot(this.joyX, this.joyZ) > 0.08) {
        mx = this.joyX;
        mz = this.joyZ;
        if (this.joyZ > 0.35) this.autoSprint = false;
        sprint = Boolean(this.joyRun || this.autoSprint);
      } else if (this.autoSprint && !p.veh && !this.droneState && mz === 0) {
        mz = -1;
        sprint = true;
      }
      this.sprintingNow = Boolean(sprint && !p.cr && !p.ads && !p.veh && !p.air && (Math.hypot(mx, mz) > 0.08));

      if (p.rl > 0 && p.w >= 0) {
        p.rl -= dt;
        if (p.rl <= 0) {
          p.rl = 0;
          const cal = getWeaponCaliber(p.w);
          const amArr = p.am as number[];
          const avail = p.ammoReserve[cal] || 0;
          const maxMag = this.getEffectiveMagCap(p.w) + (this.tacticalReloadActive ? 1 : 0);
          const t = Math.min(Math.max(0, maxMag - amArr[p.w]), avail);
          amArr[p.w] += t;
          p.ammoReserve[cal] = avail - t;
          this.tacticalReloadActive = false;
          this.syncPlayerReserve(p);
        }
      }
      if (this.orbitalScanTimer > 0) {
        this.orbitalScanTimer = Math.max(0, this.orbitalScanTimer - dt);
      }
      if (this.bountyTimer > 0) {
        this.bountyTimer = Math.max(0, this.bountyTimer - dt);
        if (!this.bountyTargetActor || this.bountyTargetActor.hp <= 0 || this.bountyTimer <= 0) {
          if (this.bountyTargetActor && this.bountyTargetActor.hp <= 0) {
            this.matchTokens += 150;
            this.setBanner('🎯 Alvo do contrato foi eliminado por outro jogador · +150🪙 bônus!');
          } else if (this.bountyTimer <= 0 && this.bountyTargetActor) {
            this.setBanner('⏱ Contrato Caçador expirou.');
          }
          this.bountyTargetActor = null;
          this.bountyTimer = 0;
        }
      }
      if (!this.trainingMode && !this.clashActive && !this.prematchActive && p.hp > 0) {
        this.worldEvents2027?.update(
          dt,
          p.x,
          p.y,
          p.z,
          this.zoneCenter.x,
          this.zoneCenter.z,
          this.zoneRadius,
          p.air === 0,
        );
      }
      if (p.hl > 0) {
        p.hl -= dt;
        if (p.hl <= 0) {
          p.hl = 0;
          p.hp = Math.min(p.maxHp ?? 100, p.hp + 50);
          p.med--;
        }
      }
      if (!this.fireHeld) p.fh = 0;
    } else {
      this.fireHeld = false;
    }

    // Bat-Jet & Drops step
    if (this.plane && this.planeMesh) {
      this.plane.t += dt;
      this.plane.x += this.plane.dx * 48 * dt;
      this.plane.z += this.plane.dz * 48 * dt;
      this.planeMesh.position.set(this.plane.x, this.plane.y, this.plane.z);
      this.planeMesh.props.forEach((q) => (q.rotation.z += dt * 45));
      if (this.plane.t > 64) this.planeMesh.visible = false;
    }
    const effLod = this.getEffectiveWorldLodScale();
    const effVisDist = this.getEffectiveWorldVisDist();
    const effVisSq = effVisDist * effVisDist;
    const lodOriginX = this.spectating || p.air > 0 || this.droneState ? this.camera.position.x : p.x;
    const lodOriginZ = this.spectating || p.air > 0 || this.droneState ? this.camera.position.z : p.z;

    const pickupVisDist = (this.isEntryMobile ? 74 : 98) * effLod;
    const pickupVisSq = pickupVisDist * pickupVisDist;
    const gunDetailSq = (26 * effLod) * (26 * effLod);
    const crateVisDist = (this.isEntryMobile ? 88 : 115) * effLod;
    const crateVisSq = crateVisDist * crateVisDist;

    const spinAnimSq = 1296; // only spin visible pickups within 36m
    this.droneAlertCooldown = Math.max(0, this.droneAlertCooldown - dt);
    const animatePickupsNow = !this.isCoarse || (this.aiTick & 1) === 0;
    const pickupSpinDt = this.isCoarse ? dt * 2 : dt;
    // Skip all ground pickup proximity & spin scans while player is high in the plane/skydiving!
    if (!p.air) {
      for (let i = 0; i < this.groundWeapons.length; i++) {
        const gw = this.groundWeapons[i];
        if (!gw.g.visible) continue;
        const dx = gw.x - p.x;
        const dz = gw.z - p.z;
        const dSq = dx * dx + dz * dz;
        const showGun = dSq <= gunDetailSq;
        gw.gun.visible = showGun;
        if (animatePickupsNow && showGun && dSq < spinAnimSq) gw.gun.rotation.y += pickupSpinDt * 1.5;
        const beam = gw.g.children[2];
        if (beam) beam.visible = dSq < 4900;
      }
      for (let i = this.ammoPickups.length - 1; i >= 0; i--) {
        const ap = this.ammoPickups[i];
        const dx = ap.x - p.x;
        const dz = ap.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (animatePickupsNow && ap.g.visible && dSq < spinAnimSq) {
          ap.g.rotation.y += pickupSpinDt * 1.8;
        }
        if (!p.veh && dSq < 5.29 && Math.abs(ap.y - p.y) < 2.2 && (!ap.pickupLockUntil || this.matchTime >= ap.pickupLockUntil)) {
          const caps = this.getBackpackCaps();
          if (p.ammoReserve[ap.caliber] < caps.maxAmmoPerCaliber) {
            p.ammoReserve[ap.caliber] = Math.min(caps.maxAmmoPerCaliber, p.ammoReserve[ap.caliber] + ap.amount);
            p.lootAnim = 0.34;
            this.syncPlayerReserve(p);
            this.sound.playLootPickup('ammo');
            this.setBanner(`Munição ${ap.caliber} (+${ap.amount})`);
            this.scene.remove(ap.g);
            this.ammoPickups.splice(i, 1);
          }
        }
      }

      for (let i = this.backpackPickups.length - 1; i >= 0; i--) {
        const bp = this.backpackPickups[i];
        const dx = bp.x - p.x;
        const dz = bp.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (animatePickupsNow && bp.g.visible && dSq < spinAnimSq) {
          bp.g.rotation.y += pickupSpinDt * 1.65;
        }
        if (!p.veh && dSq < 5.29 && Math.abs(bp.y - p.y) < 2.2 && bp.level > p.backpackLevel) {
          p.backpackLevel = bp.level;
          p.lootAnim = 0.38;
          this.sound.playLootPickup('gear');
          this.setBanner(`${BACKPACK_CONFIGS[bp.level].name} equipada`);
          this.scene.remove(bp.g);
          this.backpackPickups.splice(i, 1);
        }
      }

      for (let i = this.dronePickups.length - 1; i >= 0; i--) {
        const dp = this.dronePickups[i];
        const dx = dp.x - p.x;
        const dz = dp.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (animatePickupsNow && dp.g.visible && dSq < spinAnimSq) {
          dp.g.rotation.y += pickupSpinDt * 2.1;
        }
        if (!p.veh && !this.droneState && dSq < 5.29 && Math.abs(dp.y - p.y) < 2.2 && (!dp.pickupLockUntil || this.matchTime >= dp.pickupLockUntil)) {
          const caps = this.getBackpackCaps();
          if (this.playerDrones < caps.maxDrones) {
            this.playerDrones++;
            p.lootAnim = 0.34;
            this.sound.playLootPickup('gear');
            this.setBanner(`Drone Recon coletado [${formatKeyLabel(this.loadout.keybinds.drone)}]`);
            this.scene.remove(dp.g);
            this.dronePickups.splice(i, 1);
          }
        }
      }

      for (let i = this.consumablePickups.length - 1; i >= 0; i--) {
        const cp = this.consumablePickups[i];
        const dx = cp.x - p.x;
        const dz = cp.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (animatePickupsNow && cp.g.visible && dSq < spinAnimSq) {
          cp.g.rotation.y += pickupSpinDt * 1.9;
        }
        if (!p.veh && dSq < 5.29 && Math.abs(cp.y - p.y) < 2.2 && (!cp.pickupLockUntil || this.matchTime >= cp.pickupLockUntil)) {
          const caps = this.getBackpackCaps();
          let collected = false;
          if (cp.kind === 'silencer' && !this.playerHasSilencer) {
            this.playerHasSilencer = true;
            this.playerSilencerActive = true;
            this.lastAppliedGunState = '';
            this.setBanner('Supressor SOCOM QDC coletado [N]');
            collected = true;
          } else if (cp.kind === 'medkit' && p.med < caps.maxMedkits) {
            p.med++;
            this.setBanner(`Kit Médico (${p.med})`);
            collected = true;
          } else if (cp.kind === 'frag' && p.gr < caps.maxGrenades) {
            p.gr++;
            this.setBanner(`Granada (${p.gr})`);
            collected = true;
          } else if (cp.kind === 'smoke' && p.smokeGr < caps.maxSmokes) {
            p.smokeGr++;
            this.setBanner(`Fumaça (${p.smokeGr})`);
            collected = true;
          } else if (cp.kind === 'ice_wall' && p.ic < caps.maxIceWalls) {
            p.ic++;
            this.setBanner(`Parede de Gelo (${p.ic})`);
            collected = true;
          }
          if (collected) {
            p.lootAnim = 0.34;
            this.sound.playLootPickup('gear');
            this.scene.remove(cp.g);
            this.consumablePickups.splice(i, 1);
          }
        }
      }

      for (let i = this.attachmentPickups.length - 1; i >= 0; i--) {
        const att = this.attachmentPickups[i];
        const dx = att.x - p.x;
        const dz = att.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (animatePickupsNow && att.g.visible && dSq < spinAnimSq) {
          att.g.rotation.y += pickupSpinDt * 1.85;
        }
        if (!p.veh && dSq < 5.29 && Math.abs(att.y - p.y) < 2.2 && (!att.pickupLockUntil || this.matchTime >= att.pickupLockUntil)) {
          const equipped = this.equipAttachment(att.category, att.value);
          if (equipped) {
            p.lootAnim = 0.36;
            this.sound.playLootPickup('weapon');
            this.scene.remove(att.g);
            this.attachmentPickups.splice(i, 1);
          }
        }
      }

      for (let i = this.fuelCanPickups.length - 1; i >= 0; i--) {
        const fc = this.fuelCanPickups[i];
        const dx = fc.x - p.x;
        const dz = fc.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (animatePickupsNow && fc.g.visible && dSq < spinAnimSq) {
          fc.g.rotation.y += pickupSpinDt * 1.4;
        }
        const radiusSq = p.veh ? 18.5 : 5.29;
        if (dSq < radiusSq && Math.abs(fc.y - p.y) < 3.2) {
          const targetVeh =
            p.veh ||
            this.vehicles.find((v) => v.fuel < 99 && Math.hypot(v.x - p.x, v.z - p.z) < 11);
          if (targetVeh && targetVeh.fuel < 99) {
            targetVeh.fuel = Math.min(targetVeh.maxFuel, targetVeh.fuel + 55);
            if (targetVeh.fuel >= 20) this.lowFuelBeeped = false;
            this.sound.tone(660, 0.12, 'triangle', 0.14);
            this.setBanner(`⛽ Veículo reabastecido! (${Math.round(targetVeh.fuel)}%)`);
            this.scene.remove(fc.g);
            this.fuelCanPickups.splice(i, 1);
          }
        }
      }
    }

    // Animate hinged double doors smoothly (only updates frozen matrices while actively swinging!)
    for (let i = 0; i < this.world.doors.length; i++) {
      const dr = this.world.doors[i];
      const targetAnim = dr.open ? 1 : 0;
      if (Math.abs(dr.anim - targetAnim) > 0.005) {
        dr.anim += (targetAnim - dr.anim) * Math.min(1, dt * 8.5);
        if (Math.abs(dr.anim - targetAnim) <= 0.005) dr.anim = targetAnim;
        dr.pivot.rotation.y = dr.anim * Math.PI * 0.52;
        dr.pivot.updateMatrix();
        if (dr.pivotRight) {
          dr.pivotRight.rotation.y = -dr.anim * Math.PI * 0.52;
          dr.pivotRight.updateMatrix();
        }
      }
    }

    // Animate Tactical Death Loot Chest crystals (preserves frustum culling)
    for (let i = 0; i < this.deathLootBoxes.length; i++) {
      const box = this.deathLootBoxes[i];
      if (!box.g.visible) continue;
      const dx = box.x - lodOriginX;
      const dz = box.z - lodOriginZ;
      const dSq = dx * dx + dz * dz;
      if (dSq > crateVisSq) {
        box.g.visible = false;
      } else if (dSq < 2500) {
        box.g.crystal.rotation.y += dt * 2.2;
        box.g.crystal.position.y = 1.24 + Math.sin(this.matchTime * 3.4 + box.id) * 0.08;
      }
    }

    // Battle Royale 5-Minute Danger Zone Bombardment Cycle (A Ilha, Bermuda, Ilha Tropical & Novo Recomeço)
    if (!this.clashActive && (this.world.mapId === 'a_ilha' || this.world.mapId === 'bermuda' || this.world.mapId === 'ilha_tropical' || this.world.mapId === 'novo_recomeco')) {
      if (this.dangerWarningLeft <= 0 && this.dangerActiveLeft <= 0 && this.matchTime >= this.nextDangerAt) {
        this.dangerWarningLeft = 7.0;
        this.dangerActiveLeft = 22.0;
        this.dangerShellTimer = 0.25;
        this.dangerRadius = 78;
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.random() * 48;
        this.dangerCenterX = Math.max(80 - half, Math.min(half - 80, p.x + Math.cos(angle) * dist));
        this.dangerCenterZ = Math.max(80 - half, Math.min(half - 80, p.z + Math.sin(angle) * dist));
        if (this.dangerBeacon) {
          this.scene.remove(this.dangerBeacon);
        }
        this.dangerBeacon = new THREE.Mesh(
          new THREE.CylinderGeometry(this.dangerRadius, this.dangerRadius, 65, 40, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xdc2626,
            transparent: true,
            opacity: 0.16,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        this.dangerBeacon.position.set(this.dangerCenterX, 32, this.dangerCenterZ);
        this.scene.add(this.dangerBeacon);
        this.sound.tone(420, 0.45, 'sawtooth', 0.14);
        this.emitNotification(
          'zone',
          '⚠️ ZONA DANGER EM BERMUDA!',
          'Bombardeio em 7s! Abrigue-se dentro das casas com laje',
          'red',
        );
      } else if (this.dangerWarningLeft > 0) {
        this.dangerWarningLeft = Math.max(0, this.dangerWarningLeft - dt);
        if (this.dangerBeacon) {
          (this.dangerBeacon.material as THREE.MeshBasicMaterial).opacity =
            0.12 + Math.abs(Math.sin(this.matchTime * 5)) * 0.12;
        }
      } else if (this.dangerActiveLeft > 0) {
        this.dangerActiveLeft -= dt;
        this.dangerShellTimer -= dt;
        if (this.dangerShellTimer <= 0) {
          this.dangerShellTimer = rnd(0.45, 0.88);
          const sa = Math.random() * Math.PI * 2;
          const sr = Math.sqrt(Math.random()) * (this.dangerRadius - 6);
          const tx = this.dangerCenterX + Math.cos(sa) * sr;
          const tz = this.dangerCenterZ + Math.sin(sa) * sr;
          const ty = this.world.surfaceHeight(tx, tz, 9999);
          const ring = buildDangerTargetRingMesh();
          ring.position.set(tx, ty + 0.12, tz);
          this.scene.add(ring);
          const shell = buildDangerShellMesh();
          shell.position.set(tx, ty + 88, tz);
          this.scene.add(shell);
          this.dangerShells.push({ g: shell, ring, tx, ty, tz, y: ty + 88, ttl: 1.15 });
        }
        if (this.dangerActiveLeft <= 0) {
          this.dangerActiveLeft = 0;
          this.nextDangerAt = this.matchTime + 300;
          if (this.dangerBeacon) {
            this.scene.remove(this.dangerBeacon);
            this.dangerBeacon = null;
          }
          this.emitNotification('zone', '✅ Zona Danger encerrada', 'Próxima Zona Danger em 5 minutos', 'emerald');
        }
      }

      for (let i = this.dangerShells.length - 1; i >= 0; i--) {
        const sh = this.dangerShells[i];
        sh.ttl -= dt;
        const prog = 1 - Math.max(0, sh.ttl) / 1.15;
        sh.y = sh.ty + 88 * (1 - prog);
        sh.g.position.set(sh.tx, sh.y, sh.tz);
        sh.ring.scale.setScalar(0.65 + prog * 0.45);
        if (sh.ttl <= 0) {
          const hitPos = _fxPos.set(sh.tx, sh.ty + 0.5, sh.tz);
          this.spawnParticles(hitPos, 0xff5722, 16, 12);
          this.triggerExplosionShockwave(sh.tx, sh.tz, 0.9);
          for (let ai = 0; ai < this.actors.length; ai++) {
            const act = this.actors[ai];
            if (act.hp <= 0 || act.air > 0) continue;
            if (this.isActorSheltered(act)) continue;
            const d = Math.hypot(act.x - sh.tx, act.z - sh.tz);
            if (d < 10.5) {
              this.lastHeadshotFlag = false;
              this.hurtActor(act, 62 * (1 - d / 10.5) + 10, null);
            }
          }
          const flash = new THREE.Mesh(_sharedExplodeGeo, _sharedExplodeMat);
          flash.position.set(sh.tx, sh.ty + 0.8, sh.tz);
          this.scene.add(flash);
          this.transientFlashes.push({ mesh: flash, ttl: 0.22 });
          this.scene.remove(sh.g);
          this.scene.remove(sh.ring);
          this.dangerShells.splice(i, 1);
        }
      }
    }
    for (let fi = this.transientFlashes.length - 1; fi >= 0; fi--) {
      const fl = this.transientFlashes[fi];
      fl.ttl -= dt;
      if (fl.ttl <= 0) {
        this.scene.remove(fl.mesh);
        this.transientFlashes.splice(fi, 1);
      }
    }

    // Low-HP heartbeat is handled cleanly by SoundEngine.playHeartbeat in startLoop (avoid duplicate sine beeps)
    if (!p.air && !p.veh && !p.zip && p.L) {
      const stepPeriod = p.cr ? 0.52 : sprint ? 0.27 : 0.39;
      if (this.matchTime - p.fs > stepPeriod) {
        p.fs = this.matchTime;
        const surf = this.detectSurfaceAt(p.x, p.y, p.z);
        this.sound.playFootstep({
          sprint: sprint && !p.cr,
          crouch: Boolean(p.cr),
          surface: surf,
          isLocal: true,
        });
        const isMobileStepFx = this.isCoarse || this.isAndroid || this.isIos;
        if (surf === 'water') {
          this.realismFx.spawnWaterSplash(p.x, p.y, p.z, sprint ? 1.0 : 0.68);
        } else {
          if (!isMobileStepFx && (surf === 'sand' || (surf === 'grass' && this.currentRainAlpha > 0.22))) {
            this.realismFx.spawnFootprint(p.x, p.y, p.z, p.yaw);
          }
          if (
            sprint &&
            !p.cr &&
            this.loadout.particleDensity > 0 &&
            (!isMobileStepFx || (Math.floor(this.matchTime * 4) & 1) === 0)
          ) {
            this.realismFx.spawnFootDust(p.x, p.y, p.z, this.playerVelX, this.playerVelZ, surf, 0.72);
          }
        }
      }
    }
    // Hot barrel gunsmoke wisps rising from muzzle after sustained gunfire
    if (this.weaponHeat > 0.005) {
      this.weaponHeat = Math.max(0, this.weaponHeat - dt * 0.24);
      if (this.weaponHeat > 0.26 && !p.veh && !p.air && p.w >= 0 && p.hp > 0) {
        this.barrelSmokeTimer -= dt;
        if (this.barrelSmokeTimer <= 0) {
          this.barrelSmokeTimer = 0.08 + (1 - this.weaponHeat) * 0.14;
          const fx = -Math.sin(p.yaw);
          const fz = -Math.cos(p.yaw);
          this.realismFx.spawnBarrelSmoke(
            p.x + fx * 0.78,
            p.y + (p.cr ? 0.98 : 1.44),
            p.z + fz * 0.78,
            this.world.weatherUniforms.uWindX.value,
          );
        }
      }
    }
    if (!this.clashActive) {
      this.dropTimer += dt;
      if (this.dropTimer > 90 && this.drops.length < 2) {
        this.dropTimer = 0;
        this.spawnDrop();
      }
    }
    for (const d of this.drops) {
      if (!d.land) {
        d.y -= 14 * dt;
        const gy = this.world.surfaceHeight(d.x, d.z, 9999);
        if (d.y <= gy) {
          d.y = gy;
          d.land = true;
          d.g.pc.visible = false;
          d.g.cords.forEach((c) => (c.visible = false));
        }
      }
      d.g.position.y = d.y;
    }
    if (!p.air && !p.veh) {
      let nwFound: GroundWeapon | null = null;
      let nwBestSq = 7.84;
      for (let i = 0; i < this.groundWeapons.length; i++) {
        const d = this.groundWeapons[i];
        if (Math.abs(d.y - p.y) > 2.2) continue;
        const dx = d.x - p.x;
        const dz = d.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < nwBestSq) {
          nwBestSq = dSq;
          nwFound = d;
        }
      }
      p.nw = nwFound;
      p.nd = this.drops.find((q) => {
        if (!q.land || Math.abs(q.y - p.y) > 2.4) return false;
        const dx = q.x - p.x;
        const dz = q.z - p.z;
        return dx * dx + dz * dz < 17.64;
      }) || null;

      let nDlFound: DeathLootBox | null = null;
      let nDlBestSq = 14.44;
      for (let i = 0; i < this.deathLootBoxes.length; i++) {
        const box = this.deathLootBoxes[i];
        if (Math.abs(box.y - p.y) > 2.2) continue;
        const dx = box.x - p.x;
        const dz = box.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < nDlBestSq) {
          nDlBestSq = dSq;
          nDlFound = box;
        }
      }
      p.nDeathLoot = nDlFound;

      let nDoorFound: DoorObj | null = null;
      let nDoorBestSq = 13.5;
      for (let i = 0; i < this.world.doors.length; i++) {
        const dr = this.world.doors[i];
        if (Math.abs(dr.y - p.y) > 2.4) continue;
        const dx = dr.x - p.x;
        const dz = dr.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < nDoorBestSq) {
          nDoorBestSq = dSq;
          nDoorFound = dr;
        }
      }
      p.nDoor = nDoorFound;

      // Auto-equip first weapon when walking over it unarmed
      if (p.w === -1 && p.nw && nwBestSq < 3.4225) {
        this.takeGroundWeapon(p.nw);
      }
    } else {
      p.nw = null;
      p.nd = null;
      p.nDeathLoot = null;
      p.nDoor = null;
    }
    if (this.inspectingDrop && (!p.nd || this.inspectingDrop !== p.nd || p.hp <= 0 || p.veh || p.air > 0)) {
      this.inspectingDrop = null;
    }
    if (this.inspectingDeathBox && (!p.nDeathLoot || this.inspectingDeathBox !== p.nDeathLoot || p.hp <= 0 || p.veh || p.air > 0)) {
      this.inspectingDeathBox = null;
    }

    if (this.spectating || p.hp <= 0) {
      p.g.visible = false;
      this.vehicleSpotLight.intensity = 0;
      this.inspectingDrop = null;
    } else if (this.droneState) {
      // Drone flight overrides player movement while operator stays stationary at launch site
      const d = this.droneState;
      d.timeLeft -= dt;

      const droneSens = this.loadout.sensThirdPerson;
      if (this.keys.arrowleft) d.yaw += 2.2 * dt * droneSens;
      if (this.keys.arrowright) d.yaw -= 2.2 * dt * droneSens;
      if (this.keys.arrowup) d.pitch = clampPitch(d.pitch + 1.3 * dt);
      if (this.keys.arrowdown) d.pitch = clampPitch(d.pitch - 1.3 * dt);

      const dSpeed = sprint ? 38 : 26;
      const df = [-Math.sin(d.yaw), -Math.cos(d.yaw)];
      const dr = [Math.cos(d.yaw), -Math.sin(d.yaw)];
      d.x += (-df[0] * mz + dr[0] * mx) * dSpeed * dt;
      d.z += (-df[1] * mz + dr[1] * mx) * dSpeed * dt;
      d.x = Math.max(8 - half, Math.min(half - 8, d.x));
      d.z = Math.max(8 - half, Math.min(half - 8, d.z));

      const crouchKey = this.loadout.keybinds.crouch;
      const climbInput =
        (this.keys[' '] ? 1 : 0) - (this.keys[crouchKey] ? 1 : 0) + d.verticalDir;
      const clampedClimb = Math.max(-1, Math.min(1, climbInput));
      const minAlt = this.world.groundHeight(d.x, d.z) + 3.5;
      d.y = Math.max(minAlt, Math.min(95, d.y + clampedClimb * 16 * dt));

      d.mesh.position.set(d.x, d.y, d.z);
      d.mesh.rotation.y = d.yaw;
      d.mesh.rotors.forEach((rt) => {
        rt.rotation.y += dt * 42;
      });

      // Real-time enemy recon scan within 115m radius
      let newlySpotted = 0;
      for (const e of this.actors) {
        if (e.team === 0 || e.hp <= 0 || e.air > 0) continue;
        if (Math.hypot(e.x - d.x, e.z - d.z) <= 115) {
          const existing = this.droneMarks.get(e);
          if (existing) {
            existing.ttl = 4.5;
          } else {
            const markerMesh = this.createDroneEnemyMarker();
            markerMesh.position.set(e.x, e.y + 2.55, e.z);
            this.scene.add(markerMesh);
            this.droneMarks.set(e, { actor: e, mesh: markerMesh, ttl: 4.5 });
            newlySpotted++;
          }
        }
      }

      if (newlySpotted > 0 && this.droneAlertCooldown <= 0) {
        this.droneAlertCooldown = 1.8;
        this.sound.tacticalPing('enemy');
        const hasSquad = this.actors.some((a) => a.team === 0 && a !== p && a.hp > 0);
        this.setBanner(
          `🛸 ${this.droneMarks.size} inimigo(s) marcado(s) em tempo real${hasSquad ? ' para o esquadrão' : ''}!`,
        );
      }

      p.L = false;
      p.g.visible = true;
      p.g.position.set(p.x, p.y, p.z);
      this.setHeroBodyYawImmediate(p.yaw);
      p.g.quaternion.copy(this.playerBodyQuat);
      this.animateCharacterWalk(p.g, false, this.matchTime * 10, 0.7, p.w >= 0, false, { dt, crouching: true });

      if (d.timeLeft <= 0 || p.hp <= 0) {
        this.stopReconDrone('🛸 Bateria do Drone esgotada (15s) · Retornando ao operador');
      }
    } else if (p.air) {
      if (!p.fgo) {
        p.fgo = 1;
        const isMobAir = this.isCoarse || this.isAndroid || this.isIos;
        const airFarCap = isMobAir ? 1520 : 2200;
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.density = isMobAir ? 0.00085 : 0.00062;
        }
        this.camera.near = 2.4;
        this.camera.far = airFarCap;
        this.camera.updateProjectionMatrix();
      }
      const airFwdX = -Math.sin(p.yaw);
      const airFwdZ = -Math.cos(p.yaw);
      const airRightX = Math.cos(p.yaw);
      const airRightZ = -Math.sin(p.yaw);
      if (p.air === 1 && this.plane) {
        p.x = this.plane.x;
        p.z = this.plane.z;
        p.y = this.plane.y - 2;
        p.g.visible = false;
        if (this.plane.t > 38 || (this.keys[' '] && this.plane.t > 0.8)) this.jumpFromPlane();
      } else {
        this.playerAirSteerX = THREE.MathUtils.damp(this.playerAirSteerX, mx, 8, dt);
        this.playerAirSteerZ = THREE.MathUtils.damp(this.playerAirSteerZ, mz, 8, dt);
        const steerX = this.playerAirSteerX;
        const steerZ = this.playerAirSteerZ;
        const divingFast = p.air === 2 && steerZ < -0.25;

        const sp = p.air === 2 ? (divingFast ? 46 : 38) : steerZ < -0.15 ? 21 : steerZ > 0.15 ? 11 : 16;
        const airDx = (-airFwdX * mz + airRightX * mx) * sp * dt + p.ux * dt;
        const airDz = (-airFwdZ * mz + airRightZ * mx) * sp * dt + p.uz * dt;
        const prevAirY = p.y;
        const groundBefore = this.world.groundHeight(p.x, p.z);
        // Solid airborne collision below 62m altitude prevents parachuting/skydiving sideways INSIDE buildings, towers, or mountains!
        if (p.y < groundBefore + 62) {
          this.moveWithCollision(p, airDx, airDz, 0.72);
        } else {
          p.x += airDx;
          p.z += airDz;
        }
        // Keep skydivers/parachutists inside safe playable island bounds (never drift into out-of-bounds ocean traps)
        const safeAirHalf = Math.max(20, half - 18);
        p.x = Math.max(-safeAirHalf, Math.min(safeAirHalf, p.x));
        p.z = Math.max(-safeAirHalf, Math.min(safeAirHalf, p.z));
        const driftDrag = p.air === 2 ? 0.32 : 1.45;
        p.ux *= Math.max(0, 1 - dt * driftDrag);
        p.uz *= Math.max(0, 1 - dt * driftDrag);

        const tv =
          p.air === 2
            ? divingFast
              ? -52
              : -28
            : steerZ < -0.15
              ? -9.2
              : steerZ > 0.15
                ? -5.2
                : -6.6;
        p.vy += (tv - p.vy) * Math.min(1, dt * (p.air === 2 ? 1.55 : 3.4));
        p.y += p.vy * dt;
        this.sound.updateSkydiveWind(true, Math.abs(p.vy) / 46, p.air === 3);

        const groundBelow = this.world.groundHeight(p.x, p.z);
        if (p.air === 2 && (p.y - groundBelow < 52 || (this.keys[' '] && this.matchTime - p.apt > 0.45))) {
          this.openPlayerParachute();
        }

        // Fast-dive wind trail streaks off shoulders & boots (authentic Free Fire dive feedback)
        if (p.air === 2 && this.loadout.particleDensity > 0) {
          this.playerWindTrailTimer -= dt;
          const trailInterval = divingFast ? 0.045 : 0.11;
          if (this.playerWindTrailTimer <= 0) {
            this.playerWindTrailTimer = trailInterval;
            _vAirFx.set(p.x + (Math.random() - 0.5) * 0.7, p.y + 0.6, p.z + (Math.random() - 0.5) * 0.7);
            this.particleSystem.spawnBurst(_vAirFx, divingFast ? 0xe0f2fe : 0xcbd5e1, divingFast ? 3 : 2, divingFast ? 5.5 : 2.8, this.loadout.particleDensity);
          }
        }

        p.g.visible = this.effectiveMode() > 0;
        p.g.rotation.order = 'YXZ';

        if (p.air === 3) {
          p.parachuteOpenT = (p.parachuteOpenT ?? 0) + dt;
          if (p.canopy) {
            p.canopy.visible = true;
            const openT = p.parachuteOpenT;
            let cScale = 1;
            if (openT < 0.28) {
              const u = openT / 0.28;
              cScale = 0.12 + (1.08 - 0.12) * (1 - (1 - u) * (1 - u) * (1 - u));
            } else if (openT < 0.46) {
              const u = (openT - 0.28) / 0.18;
              cScale = 1.08 - 0.08 * u;
            }
            p.canopy.scale.set(cScale, cScale, cScale);
            p.canopy.rotation.z = THREE.MathUtils.damp(p.canopy.rotation.z, -steerX * 0.16, 8, dt);
            p.canopy.rotation.x = THREE.MathUtils.damp(p.canopy.rotation.x, steerZ * 0.12, 8, dt);
          }
          const openSwing = p.parachuteOpenT < 1.0
            ? Math.sin(p.parachuteOpenT * 8.5) * Math.exp(-p.parachuteOpenT * 4.2) * 0.26
            : 0;
          const targetPitch = steerZ * 0.15 + openSwing;
          const targetRoll = -steerX * 0.32;
          p.g.rotation.x = THREE.MathUtils.damp(p.g.rotation.x, targetPitch, 9, dt);
          p.g.rotation.z = THREE.MathUtils.damp(p.g.rotation.z, targetRoll, 8, dt);
        } else {
          if (p.canopy) p.canopy.visible = false;
          const targetDivePitch = divingFast ? -1.48 : -1.24;
          const targetDiveRoll = -steerX * 0.46;
          p.g.rotation.x = THREE.MathUtils.damp(p.g.rotation.x, targetDivePitch, 8, dt);
          p.g.rotation.z = THREE.MathUtils.damp(p.g.rotation.z, targetDiveRoll, 8, dt);
        }

        if (p.g.visible) {
          _walkCtxPlayer.dt = dt;
          _walkCtxPlayer.air = true;
          _walkCtxPlayer.freefall = p.air === 2;
          _walkCtxPlayer.parachuting = p.air === 3;
          _walkCtxPlayer.divingFast = divingFast;
          _walkCtxPlayer.parachuteSteerX = steerX;
          _walkCtxPlayer.parachuteSteerZ = steerZ;
          _walkCtxPlayer.parachuteOpenT = p.parachuteOpenT ?? 1;
          _walkCtxPlayer.landingRoll = 0;
          _walkCtxPlayer.vy = p.vy;
          _walkCtxPlayer.crouching = false;
          _walkCtxPlayer.ads = false;
          _walkCtxPlayer.firing = false;
          _walkCtxPlayer.healing = false;
          _walkCtxPlayer.looting = 0;
          _walkCtxPlayer.equip = 0;
          _walkCtxPlayer.landSquash = 0;
          _walkCtxPlayer.sprint = false;
          _walkCtxPlayer.emoteId = null;
          _walkCtxPlayer.emoteTime = 0;
          this.animateCharacterWalk(p.g, false, this.matchTime * 11, 0.75, false, false, _walkCtxPlayer);
        }

        // Swept vertical touchdown check: prevents high-speed fall-through past roofs or upper floors
        const g0 = this.world.surfaceHeight(p.x, p.z, Math.max(prevAirY, p.y) + 1.45);
        if (p.y <= g0) {
          const safeLand = this.world.findSafeLandingSpot(p.x, p.z, Math.max(prevAirY, g0));
          p.x = safeLand.x;
          p.z = safeLand.z;
          p.y = safeLand.y;
          p.vy = 0;
          p.air = 0;
          p.wasAir = false;
          p.landSquash = 0.34;
          p.landingRoll = 0.55;
          p.parachuteOpenT = 0;
          this.playerAirSteerX = 0;
          this.playerAirSteerZ = 0;
          this.cameraMode = 1;
          p.g.rotation.set(0, p.yaw, 0);
          if (p.canopy) {
            p.canopy.visible = false;
            p.canopy.scale.set(1, 1, 1);
            p.canopy.rotation.set(0, 0, 0);
          }
          p.ux = p.uz = 0;
          p.fgo = 0;
          this.pushOut(p, 0.72);
          p.y = Math.max(this.world.groundHeight(p.x, p.z), this.world.surfaceHeight(p.x, p.z, p.y + 1.1));
          this.landingGraceTimer = 2.2;
          this.updateSky(this.currentHour, false);
          const landSurf = this.detectSurfaceAt(p.x, p.y, p.z);
          this.sound.updateSkydiveWind(false, 0, false);
          this.sound.playLanding(true, landSurf);
          this.bodycamLandDip = Math.max(this.bodycamLandDip, 0.26);
          this.camShake = Math.max(this.camShake, 0.2);
          if (landSurf === 'water') {
            this.realismFx.spawnWaterSplash(p.x, p.y, p.z, 1.8);
          } else if (this.loadout.particleDensity > 0) {
            this.realismFx.spawnFootDust(p.x, p.y, p.z, 0, 0, landSurf, 1.65);
          }
          if (this.loadout.particleDensity > 0) {
            _vAirFx.set(p.x, p.y + 0.15, p.z);
            this.particleSystem.spawnBurst(_vAirFx, 0xd6c7a9, 8, 3.8, this.loadout.particleDensity);
          }
          this.setBanner(p.w < 0 ? 'Aterrissou! Colete uma arma' : 'Aterrissou! Boa partida');
        }
      }
      p.x = Math.max(5 - half, Math.min(half - 5, p.x));
      p.z = Math.max(5 - half, Math.min(half - 5, p.z));
      if (this.clashActive && (this.world.mapId === 'a_ilha' || this.world.mapId === 'bermuda' || this.world.mapId === 'ilha_tropical' || this.world.mapId === 'novo_recomeco')) {
        // Keep player cleanly inside the active Bermuda 2v2/4v4 arena & behind spawn line during buy phase
        const maxBound = this.clashArenaRadius + 6;
        const dxA = p.x - this.clashArenaCenter.x;
        const dzA = p.z - this.clashArenaCenter.z;
        const distA = Math.hypot(dxA, dzA);
        if (distA > maxBound && distA > 0.01) {
          const s = maxBound / distA;
          p.x = this.clashArenaCenter.x + dxA * s;
          p.z = this.clashArenaCenter.z + dzA * s;
        }
        if (this.clashPhase === 'buy') {
          const minBuyZ = this.clashArenaCenter.z + 20;
          if (p.z < minBuyZ) p.z = minBuyZ;
          const maxBuyX = this.clashArenaCenter.x + 28;
          const minBuyX = this.clashArenaCenter.x - 28;
          p.x = Math.max(minBuyX, Math.min(maxBuyX, p.x));
        }
      }
      p.g.position.set(p.x, p.y, p.z);
      this.setHeroBodyYawImmediate(p.yaw);
      this.playerPrevYaw = p.yaw;
      if (p.air > 0) {
        p.g.rotation.order = 'YXZ';
        p.g.rotation.y = p.yaw;
      } else {
        p.g.quaternion.copy(this.playerBodyQuat);
      }
    } else if (p.veh) {
      const v = p.veh;
      const throttle = Math.abs(mz) > 0.05 || (v.car === 2 && (this.keys[' '] || p.cr || v.y > this.world.groundHeight(v.x, v.z) + 1.2));
      if (v.fuel > 0 && throttle) {
        const drainRate = v.car === 2 ? 2.1 : v.car === 1 ? 1.55 : 1.25;
        v.fuel = Math.max(0, v.fuel - dt * drainRate);
        if (v.fuel < 20 && v.fuel > 0 && !this.lowFuelBeeped) {
          this.lowFuelBeeped = true;
          this.sound.playLowFuelBeep();
          this.setBanner('⛽ Combustível baixo (<20%)! Procure um galão vermelho');
        }
        if (v.fuel <= 0) {
          this.sound.playLowFuelBeep();
          this.setBanner('⛽ Combustível esgotado! Saia do veículo');
        }
      }

      const rawDrive = v.fuel > 0 ? mz : 0;
      const driveInput =
        v.car !== 2 && v.fuel > 0 && this.vehicleBoostHeld && rawDrive <= 0.1 && rawDrive > -0.1
          ? -1
          : rawDrive;
      if (this.vehicleBoostSfxCd > 0) this.vehicleBoostSfxCd -= dt;
      const wantBoost =
        v.car !== 2 &&
        v.fuel > 0 &&
        driveInput < -0.05 &&
        (Boolean(this.keys.shift) || this.vehicleBoostHeld) &&
        this.vehicleNitro > 3;
      if (wantBoost) {
        if (!this.vehicleBoostingNow && this.vehicleBoostSfxCd <= 0) {
          this.sound.playNitroBoost({ x: v.x, y: v.y + 0.6, z: v.z });
          this.vehicleBoostSfxCd = 0.65;
        }
        this.vehicleBoostingNow = true;
        this.vehicleNitro = Math.max(0, this.vehicleNitro - dt * 26);
      } else {
        this.vehicleBoostingNow = false;
        this.vehicleNitro = Math.min(100, this.vehicleNitro + dt * 9.5);
      }

      const accelForce = v.car === 0 ? 22 : 18;
      const maxSpd = v.m * (this.vehicleBoostingNow ? 1.32 : 1.0);
      v.sp += (-driveInput * accelForce * (this.vehicleBoostingNow ? 1.62 : 1.0) - v.sp * (v.fuel > 0 ? 0.35 : 1.15)) * dt;
      v.sp = Math.max(-8.5, Math.min(maxSpd, v.sp));
      const steerFactor =
        v.car === 2
          ? 0.85
          : Math.abs(v.sp) > 0.35
            ? Math.sign(v.sp) * Math.max(0.32, Math.min(1.05, Math.abs(v.sp) / Math.max(5, v.m * 0.45))) * (v.car ? 1 : 1.32)
            : 0;
      v.yaw += -mx * dt * 1.75 * steerFactor;
      v.x += -Math.sin(v.yaw) * v.sp * dt;
      v.z += -Math.cos(v.yaw) * v.sp * dt;
      const pushV = { x: v.x, y: v.y, z: v.z, hit: 0 };
      this.pushOut(pushV, v.r);
      v.x = pushV.x;
      v.z = pushV.z;
      if (pushV.hit) {
        const impactSpd = Math.abs(v.sp);
        if (impactSpd > 4.5) {
          this.sound.playVehicleImpact(Math.min(0.65, impactSpd * 0.025), 0);
          this.camShake = Math.min(1, this.camShake + Math.min(0.32, impactSpd * 0.015));
          if (this.loadout.particleDensity > 0) {
            _vAirFx.set(v.x - Math.sin(v.yaw) * v.r, v.y + 0.75, v.z - Math.cos(v.yaw) * v.r);
            this.particleSystem.spawnImpactBurst(_vAirFx, false, false, this.loadout.particleDensity, 'metal');
          }
        }
        v.sp *= -0.3;
      }
      v.x = Math.max(5 - half, Math.min(half - 5, v.x));
      v.z = Math.max(5 - half, Math.min(half - 5, v.z));
      if (v.car === 2) {
        const gHeli = this.world.groundHeight(v.x, v.z);
        const climbStep = v.fuel > 0 ? ((this.keys[' '] ? 1 : 0) - (p.cr ? 1 : 0)) * 10 : -7.5;
        v.y = Math.max(gHeli, Math.min(115, v.y + climbStep * dt));
        if (v.rt && v.fuel > 0) v.rt.rotation.y += dt * 40;
        if (v.tr && v.fuel > 0) v.tr.rotation.x += dt * 60;
        if (this.fireHeld && p.cd <= 0) {
          const hd = _v4.set(-Math.sin(v.yaw), -0.08, -Math.cos(v.yaw));
          const ho = _v5.set(v.x, v.y + 1, v.z);
          const hr = this.raycastShot(ho, hd, p, 170);
          this.spawnTracer(ho, hr.p, 0xffaa00);
          this.iceHit(hr.b, 15);
          this.lastHeadshotFlag = false;
          if (hr.e) {
            this.hitMarker = 'body';
            this.hitMarkerTimer = 0.14;
            this.hurtActor(hr.e, 16, p);
          }
          p.cd = 0.085;
          this.sound.tone(150, 0.06, 'sawtooth', 0.09);
        }
        this.vehicleLeanOut = false;
      } else {
        // 2027 Drive-By Lean-Out Shooting from cars & sportbikes!
        const canLeanShoot = p.w >= 0 && !p.downed && (this.fireHeld || Boolean(p.ads));
        this.vehicleLeanOut = canLeanShoot;
        if (canLeanShoot && this.fireHeld && p.cd <= 0 && p.rl <= 0) {
          this.shootPlayer();
        }
        const rawVehY = this.world.surfaceHeight(v.x, v.z, v.y + 1.85);
        // Realistic shallow-water driving resistance & floor clearance in rivers/lakes
        const vehWaterDepth = rawVehY < this.world.waterLevel ? this.world.waterLevel - rawVehY : 0;
        if (vehWaterDepth > 0.15) {
          v.sp *= Math.max(0.55, 1 - dt * Math.min(2.2, vehWaterDepth * 1.1));
        }
        const targetVehY = Math.max(this.world.waterLevel - 0.75, rawVehY);
        if (targetVehY >= v.y - 0.65) {
          v.y = targetVehY;
        } else {
          v.y = Math.max(targetVehY, v.y - 16 * dt);
        }
        for (const w of v.wheels) {
          w.rotation.x -= v.sp * dt * 2.2;
        }
      }
      v.g.position.set(v.x, v.y, v.z);
      v.g.rotation.y = v.yaw;

      // Realistic vehicle suspension pitch/roll kinematics (cars lean outward, sportbikes lean inward, helis pitch into flight)
      const vehAccel = (v.sp - v.prevSp) / Math.max(dt, 0.008);
      v.prevSp = v.sp;
      const targetPitch =
        v.car === 2
          ? Math.max(-0.26, Math.min(0.24, -v.sp * 0.011))
          : Math.max(-0.11, Math.min(0.11, vehAccel * 0.0055 + (this.vehicleBoostingNow ? 0.045 : 0)));
      const speedTurnFrac = Math.min(1, Math.abs(v.sp) / Math.max(6, v.m * 0.65));
      const targetRoll =
        v.car === 0
          ? -mx * 0.42 * speedTurnFrac
          : v.car === 2
            ? -mx * 0.26
            : mx * 0.14 * speedTurnFrac;
      v.pitchTilt = THREE.MathUtils.damp(v.pitchTilt, targetPitch, 9.5, dt);
      v.rollTilt = THREE.MathUtils.damp(v.rollTilt, targetRoll, 9.0, dt);
      v.lod0Group.rotation.x = v.pitchTilt;
      v.lod0Group.rotation.z = v.rollTilt;
      v.lod1Group.rotation.x = v.pitchTilt;
      v.lod1Group.rotation.z = v.rollTilt;

      const vehSurf = v.car === 2 ? 'road' : this.detectSurfaceAt(v.x, v.y, v.z);
      // Vehicle tire tracks, off-road dust, wet road spray & water ripples
      if (v.car !== 2 && Math.abs(v.sp) > 1.8) {
        v.trackTimer -= dt;
        const hardCorner = Math.abs(mx) > 0.32 && Math.abs(v.sp) > 5.5;
        const hardBrake = vehAccel < -6.5 || (driveInput > 0.2 && v.sp > 3.0);
        const offRoad = vehSurf !== 'road';
        if (v.trackTimer <= 0) {
          v.trackTimer = Math.max(0.045, 0.14 - Math.min(0.09, Math.abs(v.sp) * 0.003));
          const rCos = Math.cos(v.yaw);
          const rSin = Math.sin(v.yaw);
          const backX = v.x + rSin * (v.car === 0 ? 0.9 : 1.55);
          const backZ = v.z + rCos * (v.car === 0 ? 0.9 : 1.55);
          const axleHalf = v.car === 0 ? 0 : 0.78;
          if (hardCorner || hardBrake || offRoad || this.vehicleBoostingNow) {
            if (v.car === 0) {
              this.realismFx.spawnTireTrack(backX, v.y, backZ, v.yaw, 0.65);
            } else {
              this.realismFx.spawnTireTrack(backX + rCos * axleHalf, v.y, backZ - rSin * axleHalf, v.yaw, 0.92);
              this.realismFx.spawnTireTrack(backX - rCos * axleHalf, v.y, backZ + rSin * axleHalf, v.yaw, 0.92);
            }
          }
          if (vehSurf === 'water') {
            this.realismFx.spawnWaterSplash(backX, v.y, backZ, Math.min(1.6, Math.abs(v.sp) * 0.1));
          } else if (offRoad || this.currentRainAlpha > 0.25 || hardBrake || this.vehicleBoostingNow) {
            this.realismFx.spawnTireSpray(
              backX,
              v.y,
              backZ,
              -rSin * v.sp,
              -rCos * v.sp,
              vehSurf,
              this.currentRainAlpha > 0.25,
            );
          }
        }
      }
      // Progressive hood damage smoke & embers when vehicle hull < 62% HP
      const vehHpRatio = v.hp / Math.max(1, v.maxHp);
      if (vehHpRatio < 0.62) {
        v.smokeTimer -= dt;
        if (v.smokeTimer <= 0) {
          v.smokeTimer = vehHpRatio < 0.32 ? 0.09 : 0.18;
          const hoodX = v.x - Math.sin(v.yaw) * (v.car === 0 ? 0.5 : 1.55);
          const hoodZ = v.z - Math.cos(v.yaw) * (v.car === 0 ? 0.5 : 1.55);
          this.realismFx.spawnVehicleDamageSmoke(hoodX, v.y + (v.car === 2 ? 1.5 : 1.1), hoodZ, vehHpRatio);
        }
      }
      // Push vehicle world footprint into GPU grass/bush flattening uniform
      this.world.foliageUniforms.uVehiclePos.value.set(v.x, v.y, v.z, v.car === 0 ? 2.4 : 3.6);

      // Compute realistic transmission Gear & RPM % for Moto (6-speed), Car (5-speed), or Heli
      const absSpd = Math.abs(v.sp);
      const maxGears = v.car === 0 ? 6 : 5;
      const spdNorm = Math.min(1.25, absSpd / Math.max(10, v.m));
      if (v.car === 2) {
        this.vehicleGearNum = 1;
        this.vehicleGearLabel = v.y > this.world.groundHeight(v.x, v.z) + 1.5 ? 'FLY' : 'IDL';
        this.vehicleRpmPct = Math.round(Math.min(100, 32 + spdNorm * 58));
      } else if (v.sp < -0.5) {
        this.vehicleGearNum = 1;
        this.vehicleGearLabel = 'R';
        this.vehicleRpmPct = Math.round(Math.min(92, 22 + (absSpd / 8.5) * 62));
      } else if (absSpd < 0.6 && Math.abs(driveInput) < 0.05) {
        this.vehicleGearNum = 1;
        this.vehicleGearLabel = 'N';
        this.vehicleRpmPct = 14;
      } else {
        const gFloat = spdNorm * (maxGears - 0.35);
        const gearIdx = Math.max(1, Math.min(maxGears, Math.floor(gFloat) + 1));
        const inGearFrac = gFloat - Math.floor(gFloat);
        this.vehicleGearNum = gearIdx;
        this.vehicleGearLabel = String(gearIdx);
        const rawRpm = gearIdx === maxGears ? 45 + Math.min(1, spdNorm / 1.2) * 53 : 28 + inGearFrac * 66;
        this.vehicleRpmPct = Math.round(Math.max(16, Math.min(100, rawRpm + (this.vehicleBoostingNow ? 12 : 0))));
      }

      // Dynamic headlight spotlight in night, sunset, storm, or fog weather
      const headlightsOn =
        this.currentNight > 0.22 ||
        this.currentRainAlpha > 0.18 ||
        this.weatherTo === 1 ||
        this.weatherTo === 2 ||
        this.weatherTo === 3;
      if (headlightsOn) {
        const fx = -Math.sin(v.yaw);
        const fz = -Math.cos(v.yaw);
        this.vehicleSpotLight.position.set(v.x + fx * 1.9, v.y + (v.car === 2 ? 1.5 : 1.15), v.z + fz * 1.9);
        this.vehicleSpotTarget.position.set(v.x + fx * 24, v.y + (v.car === 2 ? -2.2 : 0.2), v.z + fz * 24);
        this.vehicleSpotLight.intensity = this.currentNight > 0.22 ? 4.6 : 2.8;
      } else {
        this.vehicleSpotLight.intensity = 0;
      }

      this.sound.updateVehicleEngine({
        car: v.car,
        sp: v.sp,
        m: v.m,
        y: v.y,
        boost: this.vehicleBoostingNow,
        gear: this.vehicleGearNum,
        rpmPct: this.vehicleRpmPct,
        surface: vehSurf,
      });

      p.x = v.x;
      p.z = v.z;
      p.y = v.y;
      p.yaw = v.yaw;
      this.setHeroBodyYawImmediate(v.yaw);
      this.playerPrevYaw = v.yaw;
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this.playerPivotBlend = 0;
      this.playerPivotDir = 0;
      p.g.visible = this.effectiveMode() > 0;
      p.g.position.set(p.x, p.y + 0.4, p.z);
      p.g.quaternion.copy(this.playerBodyQuat);
      p.g.scale.y = 0.75;
      this.animateCharacterWalk(p.g, false, this.matchTime * 10, 0.7, p.w >= 0, true, { dt });
    } else {
      this.sound.updateSkydiveWind(false, 0, false);
      this.vehicleSpotLight.intensity = 0;
      this.vehicleBoostingNow = false;
      this.world.foliageUniforms.uVehiclePos.value.w = 0;
      if (p.landSquash && p.landSquash > 0) p.landSquash = Math.max(0, p.landSquash - dt);
      if (p.lootAnim && p.lootAnim > 0) p.lootAnim = Math.max(0, p.lootAnim - dt);
      if (p.equipAnim && p.equipAnim > 0) p.equipAnim = Math.max(0, p.equipAnim - dt);

      let nowAir = false;
      let playerMovedDist = 0;
      const fwdX = -Math.sin(p.yaw);
      const fwdZ = -Math.cos(p.yaw);
      const rightX = Math.cos(p.yaw);
      const rightZ = -Math.sin(p.yaw);
      const intentDx = -fwdX * mz + rightX * mx;
      const intentDz = -fwdZ * mz + rightZ * mx;
      const inputLen = Math.hypot(mx, mz);
      const stickMag = Math.min(1, inputLen);
      const hasInput = stickMag > 0.08;
      const intentMag = Math.hypot(intentDx, intentDz);
      const normDx = intentMag > 1e-4 ? intentDx / intentMag : 0;
      const normDz = intentMag > 1e-4 ? intentDz / intentMag : 0;

      // Quaternion Slerp hero rotation controller: smoothly aligns character body to the exact analog movement vector
      const isFiringNow = this.matchTime - p.ls <= 0.34;
      const isCombatAlign = this.effectiveMode() === 0 || Boolean(p.ads) || isFiringNow || Boolean(p.zip);
      if (this.effectiveMode() === 0) {
        this.setHeroBodyYawImmediate(p.yaw);
        this.playerPivotBlend = 0;
        this.playerPivotDir = 0;
      } else if (isCombatAlign) {
        this._heroTargetQuat.setFromAxisAngle(this._heroAxisY, p.yaw);
        const combatAlpha = 1 - Math.exp(-22 * dt);
        this.playerBodyQuat.slerp(this._heroTargetQuat, combatAlpha);
        this.playerPivotBlend = THREE.MathUtils.damp(this.playerPivotBlend, 0, 16, dt);
        this.playerPivotDir = THREE.MathUtils.damp(this.playerPivotDir, 0, 14, dt);
      } else if (hasInput) {
        const targetMoveYaw = Math.atan2(-normDx, -normDz);
        this._heroTargetQuat.setFromAxisAngle(this._heroAxisY, targetMoveYaw);
        const rotDiff = Math.atan2(
          Math.sin(targetMoveYaw - this.playerBodyYaw),
          Math.cos(targetMoveYaw - this.playerBodyYaw),
        );
        const angleErr = this.playerBodyQuat.angleTo(this._heroTargetQuat);
        const pivotTarget = THREE.MathUtils.smoothstep(angleErr, 0.56, 1.52);
        this.playerPivotBlend = THREE.MathUtils.damp(
          this.playerPivotBlend,
          pivotTarget,
          pivotTarget > this.playerPivotBlend ? 20 : 11,
          dt,
        );
        this.playerPivotDir = THREE.MathUtils.damp(
          this.playerPivotDir,
          pivotTarget > 0.05 ? Math.sign(rotDiff) * pivotTarget : 0,
          14,
          dt,
        );
        if (angleErr > 0.0005) {
          // Adaptive Quaternion Slerp with smooth angular-speed cap so sharp 180° analog reversals never snap
          const expAlpha = 1 - Math.exp(-11.5 * dt);
          const maxAngStep = (angleErr > 0.95 ? 9.8 : 13.2) * dt;
          const slerpT = Math.min(1, Math.min(expAlpha, maxAngStep / angleErr));
          this.playerBodyQuat.slerp(this._heroTargetQuat, slerpT);
        }
      } else {
        this.playerPivotBlend = THREE.MathUtils.damp(this.playerPivotBlend, 0, 12, dt);
        this.playerPivotDir = THREE.MathUtils.damp(this.playerPivotDir, 0, 12, dt);
      }

      // Extract exact forward/right basis & yaw directly from the slerped hero quaternion
      this._heroFwdScratch.set(0, 0, -1).applyQuaternion(this.playerBodyQuat);
      this._heroRightScratch.set(1, 0, 0).applyQuaternion(this.playerBodyQuat);
      const bodyFwdX = this._heroFwdScratch.x;
      const bodyFwdZ = this._heroFwdScratch.z;
      const bodyRightX = this._heroRightScratch.x;
      const bodyRightZ = this._heroRightScratch.z;
      this.playerBodyYaw = Math.atan2(-bodyFwdX, -bodyFwdZ);
      const postAlignCos = hasInput ? normDx * bodyFwdX + normDz * bodyFwdZ : 1;

      if (p.zip) {
        const z = p.zip;
        z.t += (dt * 23) / z.len;
        const t = Math.min(1, z.t);
        p.x = z.a[0] + (z.b[0] - z.a[0]) * t;
        p.z = z.a[2] + (z.b[2] - z.a[2]) * t;
        p.y = z.a[1] + (z.b[1] - z.a[1]) * t - 2.3;
        p.vy = 0;
        this.playerVelX = 0;
        this.playerVelZ = 0;
        if (z.t >= 1) p.zip = null;
      } else {
        // Cooldowns & flashbang decay
        if (this.slideCooldown > 0) this.slideCooldown = Math.max(0, this.slideCooldown - dt);
        if (this.flashBlindAlpha > 0) this.flashBlindAlpha = Math.max(0, this.flashBlindAlpha - dt * 0.42);

        // Gyroscope real device orientation aim input
        const gyroMode = this.loadout.gyroMode ?? 'off';
        const gDelta = this.gyro.consumeDeltas(
          {
            mode: gyroMode,
            sensitivity: this.loadout.gyroSens ?? 1.0,
            invertY: Boolean(this.loadout.gyroInvertY),
          },
          Boolean(p.ads),
        );
        if (Math.abs(gDelta.dyaw) > 1e-5 || Math.abs(gDelta.dpitch) > 1e-5) {
          const gScale = p.ads ? 0.55 : 1.0;
          p.yaw += gDelta.dyaw * gScale;
          p.pitch = clampPitch(p.pitch + gDelta.dpitch * gScale);
        }

        // Gentle Aim Assist pull when ADS or firing on mobile/controller-assisted play
        const assistPct = this.loadout.aimAssistStrength ?? 55;
        if (assistPct > 0 && (p.ads || this.fireHeld) && !p.downed && !p.veh && p.w >= 0) {
          const assistStrength = (assistPct / 100) * 0.14;
          let bestTarget: Actor | null = null;
          let bestAngle = 0.13; // ~7.5 degree cone
          for (let ai = 0; ai < this.actors.length; ai++) {
            const cand = this.actors[ai];
            if (cand === p || cand.team === p.team || cand.hp <= 0 || cand.air > 0) continue;
            const adx = cand.x - p.x;
            const adz = cand.z - p.z;
            const adist = Math.hypot(adx, adz);
            if (adist < 2 || adist > 75) continue;
            const targetYaw = Math.atan2(-adx, -adz);
            let dYaw = targetYaw - p.yaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            const absAng = Math.abs(dYaw);
            if (absAng < bestAngle) {
              bestAngle = absAng;
              bestTarget = cand;
            }
          }
          if (bestTarget) {
            const adx = bestTarget.x - p.x;
            const ady = bestTarget.y + 1.32 - (p.y + (p.cr ? 1.05 : 1.55));
            const adz = bestTarget.z - p.z;
            const hDist = Math.max(0.5, Math.hypot(adx, adz));
            const targetYaw = Math.atan2(-adx, -adz);
            let dYaw = targetYaw - p.yaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            const targetPitch = Math.atan2(ady, hDist);
            p.yaw += dYaw * Math.min(0.45, assistStrength * dt * 16);
            p.pitch = clampPitch(p.pitch + (targetPitch - p.pitch) * Math.min(0.35, assistStrength * dt * 12));
          }
        }

        // Downed (Knocked) bleed-out & automatic ally rescue
        if (p.downed) {
          p.cr = 1;
          p.ads = 0;
          let nearestAlly: Actor | null = null;
          let nearestAllyDist = Infinity;
          for (let ai = 0; ai < this.actors.length; ai++) {
            const ally = this.actors[ai];
            if (ally === p || ally.team !== 0 || ally.hp <= 0) continue;
            const d = Math.hypot(ally.x - p.x, ally.z - p.z);
            if (d < nearestAllyDist) {
              nearestAllyDist = d;
              nearestAlly = ally;
            }
          }
          if (nearestAlly && nearestAllyDist < 18) {
            // Ally moves toward downed player & revives automatically when close
            if (nearestAllyDist > 2.4 && nearestAlly.bot) {
              const rdx = (p.x - nearestAlly.x) / nearestAllyDist;
              const rdz = (p.z - nearestAlly.z) / nearestAllyDist;
              nearestAlly.x += rdx * 5.6 * dt;
              nearestAlly.z += rdz * 5.6 * dt;
              nearestAlly.y = this.world.surfaceHeight(nearestAlly.x, nearestAlly.z, nearestAlly.y);
            }
            if (nearestAllyDist <= 3.8) {
              this.reviverName = nearestAlly.n;
              this.reviveProgress = Math.min(1, this.reviveProgress + dt / 3.4);
              if (this.reviveProgress >= 1) {
                p.downed = false;
                p.hp = Math.round((p.maxHp ?? 100) * 0.45);
                p.bleedHp = 100;
                p.cr = 0;
                this.reviveProgress = 0;
                this.reviverName = undefined;
                this.sound.playReviveComplete();
                this.setBanner(`💚 ${nearestAlly.n} te reanimou! Volte ao combate!`);
              }
            }
          } else {
            this.reviverName = undefined;
            this.reviveProgress = Math.max(0, this.reviveProgress - dt * 0.4);
            p.bleedHp = Math.max(0, (p.bleedHp ?? 100) - dt * 4.8);
            if ((p.bleedHp ?? 0) <= 0) {
              p.downed = false;
              p.hp = 0;
            }
          }
        }

        const rawWaterDepth = this.world.getWaterDepth(p.x, p.z);
        const curSurfY = this.world.surfaceHeight(p.x, p.z, p.y);
        const onBridgeOrRoof = curSurfY > this.world.waterLevel + 0.12;
        const inDeepWater = !onBridgeOrRoof && rawWaterDepth > 1.05;
        const inShallowWater = !onBridgeOrRoof && rawWaterDepth > 0.12 && !inDeepWater;
        const waterSpeedMult = inDeepWater ? 0.72 : inShallowWater ? 0.86 : 1.0;

        const baseSp = p.downed
          ? 2.1
          : p.spd * (sprint && !p.cr ? 10.2 : 6.2) * (p.cr ? 0.55 : 1) * (p.ads ? 0.6 : 1) * waterSpeedMult;
        let targetVx = 0;
        let targetVz = 0;
        this.vehicleLeanOut = false;
        if (this.slideTimer > 0 && !p.downed) {
          // 2027 Slope-Boosted Tactical Slide: accelerates smoothly downhill with extended momentum & dust!
          const curH = this.world.groundHeight(p.x, p.z);
          const aheadSlideH = this.world.groundHeight(p.x + this.slideDirX * 1.6, p.z + this.slideDirZ * 1.6);
          const slopeDrop = Math.max(0, curH - aheadSlideH);
          const downhillBoost = slopeDrop > 0.12 ? Math.min(4.2, slopeDrop * 4.5) : 0;
          const decayRate = downhillBoost > 0.4 ? 0.62 : 1.0;
          this.slideTimer = Math.max(0, this.slideTimer - dt * decayRate);
          const slidePower = 8.6 + 5.8 * (this.slideTimer / 0.62) + downhillBoost;
          targetVx = this.slideDirX * slidePower;
          targetVz = this.slideDirZ * slidePower;
          if (downhillBoost > 0.6 && Math.random() < 0.35 && this.loadout.particleDensity > 0) {
            this.realismFx.spawnFootDust(p.x, p.y, p.z, targetVx * 0.4, targetVz * 0.4, this.detectSurfaceAt(p.x, p.y, p.z), 0.72);
          }
          if (this.slideTimer <= 0) {
            p.cr = 0;
          }
        } else if (hasInput) {
          if (isCombatAlign || p.downed) {
            targetVx = normDx * baseSp * stickMag;
            targetVz = normDz * baseSp * stickMag;
          } else {
            // Alignment gate: brake & let the hero smoothly finish turning before accelerating into the new run direction
            const alignDrive = 0.05 + 0.95 * THREE.MathUtils.smoothstep(postAlignCos, 0.2, 0.9);
            const dirBlend = THREE.MathUtils.smoothstep(postAlignCos, 0.35, 0.88);
            let driveX = bodyFwdX + (normDx - bodyFwdX) * dirBlend;
            let driveZ = bodyFwdZ + (normDz - bodyFwdZ) * dirBlend;
            const driveLen = Math.hypot(driveX, driveZ);
            if (driveLen > 1e-4) {
              driveX /= driveLen;
              driveZ /= driveLen;
            }
            const driveSpeed = baseSp * stickMag * alignDrive;
            targetVx = driveX * driveSpeed;
            targetVz = driveZ * driveSpeed;
          }
        }
        // Tactical Jump Pad (Catapulta) flight physics & automatic launch trigger
        if (this.jumpPadCooldown > 0) this.jumpPadCooldown = Math.max(0, this.jumpPadCooldown - dt);
        if (this.jumpPadAirTimer > 0) {
          this.jumpPadAirTimer = Math.max(0, this.jumpPadAirTimer - dt);
          this.playerVelX = THREE.MathUtils.damp(this.playerVelX, this.jumpPadVx, 2.2, dt);
          this.playerVelZ = THREE.MathUtils.damp(this.playerVelZ, this.jumpPadVz, 2.2, dt);
        } else {
          const velDamp = this.slideTimer > 0 ? 18 : !hasInput ? 16 : this.playerPivotBlend > 0.24 ? 19 : 13;
          this.playerVelX = THREE.MathUtils.damp(this.playerVelX, targetVx, velDamp, dt);
          this.playerVelZ = THREE.MathUtils.damp(this.playerVelZ, targetVz, velDamp, dt);
          // Trigger launch when stepping on any Tactical Jump Pad (Catapulta)
          if (this.jumpPadCooldown <= 0 && !p.downed && !p.air && this.world.jumpPads.length > 0) {
            for (let ji = 0; ji < this.world.jumpPads.length; ji++) {
              const jp = this.world.jumpPads[ji];
              const jdx = p.x - jp.x;
              const jdz = p.z - jp.z;
              if (jdx * jdx + jdz * jdz < 3.6 && Math.abs(p.y - jp.y) < 1.8) {
                this.jumpPadCooldown = 1.6;
                this.jumpPadAirTimer = 2.4;
                this.jumpPadVx = jp.dirX * jp.launchSpeed;
                this.jumpPadVz = jp.dirZ * jp.launchSpeed;
                this.playerVelX = this.jumpPadVx;
                this.playerVelZ = this.jumpPadVz;
                p.vy = jp.launchVy;
                p.y = jp.y + 0.55;
                p.cr = 0;
                this.slideTimer = 0;
                this.landingGraceTimer = Math.max(this.landingGraceTimer, 2.6);
                this.sound.playParachuteWhoosh();
                this.sound.tone(360, 0.22, 'triangle', 0.14);
                this.camShake = Math.max(this.camShake, 0.24);
                this.setBanner(`🚀 ${jp.label} ativada!`);
                break;
              }
            }
          }
        }

        const prevPx = p.x;
        const prevPy = p.y;
        const prevPz = p.z;
        const moveDx = this.playerVelX * dt;
        const moveDz = this.playerVelZ * dt;
        // Sub-step horizontal movement & push out BEFORE querying surfaceHeight so walls/mountains cannot be phased through
        if (this.vaultTimer > 0) {
          this.vaultTimer = Math.max(0, this.vaultTimer - dt);
          const vT = 1 - this.vaultTimer / 0.36;
          this.moveWithCollision(p, this.vaultDirX * 3.8 * dt, this.vaultDirZ * 3.8 * dt, 0.58);
          p.y = THREE.MathUtils.lerp(this.vaultStartY, this.vaultTargetY, vT) + Math.sin(vT * Math.PI) * 0.45;
          p.vy = 0;
        } else {
          this.moveWithCollision(p, moveDx, moveDz, 0.62);
        }
        // Swept vertical roof/floor capture when descending so high falls never phase through roofs or upper floors
        const sweepFeetY = p.vy <= 0 ? Math.max(prevPy, p.y) + 0.35 : p.y;
        let g0 = this.world.surfaceHeight(p.x, p.z, sweepFeetY);
        // Steep vertical cliff/wall step guard (stairs & hills rise gradually < 0.7m; sheer walls & cliffs stay blocked)
        if (this.vaultTimer <= 0 && p.vy <= 0.1 && g0 > p.y + 1.15) {
          p.x = prevPx;
          p.z = prevPz;
          g0 = this.world.surfaceHeight(p.x, p.z, sweepFeetY);
        }
        // In deep river/lake channels, float smoothly at chest/shoulder swim height (head cleanly above WATER_LEVEL)
        const swimFloorY = this.world.waterLevel - 1.05;
        const isSwimmingNow = g0 < swimFloorY;
        const effectiveFloorY = isSwimmingNow ? swimFloorY : g0;
        if (this.keys[' '] && p.y <= effectiveFloorY + 0.12 && !p.downed && this.vaultTimer <= 0) {
          // Automatic Vault / Mantle check for waist-high obstacles (0.55m - 1.85m ahead) with solid-wall clearance check
          const fX = -Math.sin(p.yaw);
          const fZ = -Math.cos(p.yaw);
          const aheadX = p.x + fX * 1.15;
          const aheadZ = p.z + fZ * 1.15;
          const aheadH = this.world.surfaceHeight(aheadX, aheadZ, p.y + 2.15);
          const stepDelta = aheadH - p.y;
          const vaultClear =
            !this.world.pointBlocked(aheadX, aheadH + 0.65, aheadZ, 0.48) &&
            !this.world.pointBlocked(aheadX, aheadH + 1.45, aheadZ, 0.44);
          if (stepDelta >= 0.48 && stepDelta <= 2.12 && vaultClear) {
            this.vaultTimer = 0.36;
            this.vaultStartY = p.y;
            this.vaultTargetY = aheadH + 0.05;
            this.vaultDirX = fX;
            this.vaultDirZ = fZ;
            p.cr = 0;
            this.slideTimer = 0;
            this.sound.playVault();
            this.haptics.enabled = Boolean(this.loadout.vb);
            this.haptics.movementAction();
          } else if (!p.cr || this.slideTimer > 0) {
            p.cr = 0;
            this.slideTimer = 0;
            p.vy = isSwimmingNow ? 5.6 : sprint ? 8.8 : 8.4;
            this.sound.playJump(sprint);
          }
        }
        if (this.vaultTimer <= 0) {
          if (isSwimmingNow && p.y <= swimFloorY + 0.06 && p.vy <= 0) {
            // Buoyant gentle swim bobbing at water surface
            const swimBob = Math.sin(this.matchTime * 4.2) * 0.045;
            p.y = THREE.MathUtils.damp(p.y, swimFloorY + swimBob, 10, dt);
            p.vy = 0;
          } else {
            p.vy -= (isSwimmingNow ? 16 : 25) * dt;
            if (p.vy < this.playerPeakFallVy) this.playerPeakFallVy = p.vy;
            p.y += p.vy * dt;
            // Re-check roof/floor after vertical integration so fast drops land solidly on rooftops
            const landFloorY = isSwimmingNow
              ? swimFloorY
              : Math.max(effectiveFloorY, this.world.surfaceHeight(p.x, p.z, Math.max(prevPy, p.y) + 0.35));
            if ((p.vy <= 0 && p.y < landFloorY + 0.4) || p.y < landFloorY) {
              p.y = landFloorY;
              p.vy = 0;
            }
          }
        }
        nowAir = !isSwimmingNow && p.y > effectiveFloorY + 0.14;
        if (p.wasAir && !nowAir) {
          this.jumpPadAirTimer = 0;
          const isHeavyFall = this.playerPeakFallVy < -10.5;
          this.playerPeakFallVy = 0;
          p.landSquash = isHeavyFall ? 0.36 : 0.28;
          this.bodycamLandDip = Math.max(this.bodycamLandDip, isHeavyFall ? 0.26 : 0.14);
          if (isHeavyFall) {
            this.camShake = Math.max(this.camShake, 0.22);
          }
          const surfL = this.detectSurfaceAt(p.x, p.y, p.z);
          this.sound.playLanding(isHeavyFall, surfL);
          if (surfL === 'water') {
            this.realismFx.spawnWaterSplash(p.x, this.world.waterLevel, p.z, isHeavyFall ? 1.7 : 1.35);
          } else if (this.loadout.particleDensity > 0) {
            this.realismFx.spawnFootDust(p.x, p.y, p.z, this.playerVelX, this.playerVelZ, surfL, isHeavyFall ? 1.55 : 0.85);
          }
        }
        if (!nowAir) this.playerPeakFallVy = 0;
        p.wasAir = nowAir;
        // Unconditional post-elevation solid wall pushOut & underground floor clamp (never phase through walls or fall under terrain!)
        this.pushOut(p, 0.62);
        if (!isSwimmingNow) {
          const minTerrainY = this.world.groundHeight(p.x, p.z);
          if (p.y < minTerrainY) {
            p.y = minTerrainY;
            p.vy = Math.max(0, p.vy);
          }
        }
        p.x = Math.max(5 - half, Math.min(half - 5, p.x));
        p.z = Math.max(5 - half, Math.min(half - 5, p.z));
        const actualDx = p.x - prevPx;
        const actualDz = p.z - prevPz;
        playerMovedDist = Math.hypot(actualDx, actualDz);
        if (p.hit && dt > 0.001) {
          this.playerVelX = THREE.MathUtils.damp(this.playerVelX, actualDx / dt, 18, dt);
          this.playerVelZ = THREE.MathUtils.damp(this.playerVelZ, actualDz / dt, 18, dt);
        }
        p.L = hasInput;
        if (
          this.fireHeld &&
          !p.downed &&
          !this.clashShopOpen &&
          (!this.clashActive || this.clashPhase === 'combat') &&
          p.w >= 0 &&
          p.cd <= 0 &&
          p.rl <= 0 &&
          p.hl <= 0 &&
          (WEAPONS[p.w].auto || !p.fh)
        ) {
          this.shootPlayer();
          p.fh = 1;
        }
      }
      p.hh = this.slideTimer > 0 ? 1.05 : p.downed ? 0.92 : p.cr ? 1.4 : 2.1;
      p.g.visible = this.effectiveMode() > 0;
      p.g.scale.y = p.cr ? (p.g.glbController ? 1 : 0.88) : 1;
      if (p.w >= 0) {
        const silOn = this.playerHasSilencer && this.playerSilencerActive && canWeaponUseSilencer(p.w);
        const activeWs = this.resolvePlayerWeaponSkin(p.w);
        const gunKey = `${p.w}:${activeWs}:${this.loadout.sc}:${silOn}:${this.playerScopeVariant}:${this.playerStockLevel}:${this.playerMagLevel}`;
        if (gunKey !== this.lastAppliedGunState) {
          this.lastAppliedGunState = gunKey;
          applyWeaponSkin(p.g.gun, p.w, activeWs);
          setGunAttachments(p.g.gun, p.w, {
            scopeVariant: this.playerScopeVariant,
            stockLevel: this.playerStockLevel,
            magLevel: this.playerMagLevel,
            silencer: silOn,
          });
        }
        const matchEvoLevel = Math.min(7, 1 + Math.floor(this.kills * 1.2));
        updateWeaponGlow(p.g.gun, this.matchTime, activeWs, matchEvoLevel);
        const wsDef = WEAPON_SKINS[activeWs];
        this.weaponVfxTimer -= dt;
        const evoInterval = Math.max(0.065, 0.16 - (matchEvoLevel - 1) * 0.015);
        if ((wsDef?.effectType || wsDef?.isEvo) && this.loadout.particleDensity > 0 && this.weaponVfxTimer <= 0) {
          this.weaponVfxTimer = evoInterval;
          const targetGun = this.viewModel.visible ? this.viewModel.gun : p.g.visible ? p.g.gun : null;
          if (targetGun) {
            targetGun.getWorldPosition(_vfxGunWorld);
            this.particleSystem.spawnSkinFx(
              _vfxGunWorld,
              wsDef.effectType,
              wsDef.glowColor ?? wsDef.em ?? 0x38bdf8,
              this.loadout.particleDensity,
            );
          }
        }
      } else {
        p.g.gun.visible = false;
      }

      p.g.position.set(p.x, p.y, p.z);
      p.g.quaternion.copy(this.playerBodyQuat);

      // Distance-driven & pivot-aware animation interpolation synced accurately to the analog vector
      const rawMoveForward = hasInput ? normDx * bodyFwdX + normDz * bodyFwdZ : 0;
      const rawMoveStrafe = hasInput ? normDx * bodyRightX + normDz * bodyRightZ : 0;
      const targetAnimFwd = !isCombatAlign
        ? Math.max(0, rawMoveForward) * (1 - this.playerPivotBlend * 0.85)
        : rawMoveForward;
      const targetAnimStrafe = !isCombatAlign
        ? rawMoveStrafe * (1 - this.playerPivotBlend * 0.7) * 0.45
        : rawMoveStrafe;
      this.playerAnimFwd = THREE.MathUtils.damp(this.playerAnimFwd, targetAnimFwd, 12, dt);
      this.playerAnimStrafe = THREE.MathUtils.damp(this.playerAnimStrafe, targetAnimStrafe, 12, dt);

      const actualSpeed = playerMovedDist / Math.max(dt, 0.001);
      const isPlayerMoving = !p.zip && ((hasInput && this.playerPivotBlend < 0.72) || actualSpeed > 0.45);
      const rawSpeedRatio = isPlayerMoving
        ? Math.max(0.22, Math.min(1.52, actualSpeed / 7.8))
        : 0;
      this.playerAnimSpeed = THREE.MathUtils.damp(this.playerAnimSpeed, rawSpeedRatio, 14, dt);
      const effectiveSprint = Boolean(sprint && !p.cr && !p.ads && this.playerPivotBlend < 0.32 && actualSpeed > 5.0);

      if (isPlayerMoving && !nowAir) {
        const phaseDir = isCombatAlign && this.playerAnimFwd < -0.3 ? -1 : 1;
        const pivotStrideScale = 1 - this.playerPivotBlend * 0.68;
        // 1:1 ground-locked physical stride cadence: crouch ~1.06m/cycle (5.9 rad/m), walk ~1.48m (4.25 rad/m), sprint ~1.80m (3.48 rad/m)
        const speedNorm = THREE.MathUtils.clamp((actualSpeed - 3.4) / 7.4, 0, 1);
        const phasePerMeter = p.cr
          ? 5.85
          : THREE.MathUtils.lerp(4.35, 3.48, speedNorm);
        const stepAdvance =
          (actualSpeed > 0.25 ? playerMovedDist * phasePerMeter : dt * 2.2) * pivotStrideScale;
        p.walkPhase = (p.walkPhase ?? 0) + stepAdvance * phaseDir;
      }
      const yawDelta = Math.atan2(
        Math.sin(this.playerBodyYaw - this.playerPrevYaw),
        Math.cos(this.playerBodyYaw - this.playerPrevYaw),
      );
      this.playerPrevYaw = this.playerBodyYaw;
      const rawTurnRate = Math.max(-5.5, Math.min(5.5, yawDelta / Math.max(dt, 0.004)));
      this.playerTurnRate = THREE.MathUtils.damp(this.playerTurnRate, rawTurnRate, 14, dt);
      const targetSprintLean =
        effectiveSprint && !nowAir ? Math.max(-0.14, Math.min(0.14, -this.playerTurnRate * 0.032)) : 0;
      this.playerSprintLean = THREE.MathUtils.damp(this.playerSprintLean, targetSprintLean, 10, dt);
      if (Math.abs(this.playerSprintLean) > 0.002) {
        p.g.rotateZ(this.playerSprintLean);
      }

      if (this.matchEmoteId) {
        const emDef = getEmoteDef(this.matchEmoteId);
        const cancelEmote =
          !emDef ||
          isPlayerMoving ||
          nowAir ||
          Boolean(p.zip) ||
          Boolean(p.veh) ||
          Boolean(p.cr) ||
          Boolean(p.ads) ||
          this.matchTime - p.ls < 0.22 ||
          p.hl > 0 ||
          (p.lootAnim || 0) > 0.01;
        if (cancelEmote) {
          this.stopEmote();
        } else {
          this.matchEmoteTime += dt;
          if (this.matchEmoteTime >= emDef.durationSec) {
            this.stopEmote();
          }
        }
      }

      if ((p.landingRoll || 0) > 0) {
        p.landingRoll = Math.max(0, (p.landingRoll || 0) - dt);
      }

      _walkCtxPlayer.dt = dt;
      _walkCtxPlayer.air = nowAir || Boolean(p.zip);
      _walkCtxPlayer.freefall = false;
      _walkCtxPlayer.parachuting = false;
      _walkCtxPlayer.divingFast = false;
      _walkCtxPlayer.parachuteSteerX = 0;
      _walkCtxPlayer.parachuteSteerZ = 0;
      _walkCtxPlayer.parachuteOpenT = 0;
      _walkCtxPlayer.landingRoll = p.landingRoll || 0;
      _walkCtxPlayer.vy = p.vy;
      _walkCtxPlayer.crouching = Boolean(p.cr);
      _walkCtxPlayer.ads = Boolean(p.ads);
      _walkCtxPlayer.firing = this.matchTime - p.ls < 0.22;
      _walkCtxPlayer.reloading = p.rl > 0 && p.w >= 0;
      _walkCtxPlayer.reloadProgress =
        p.rl > 0 && p.w >= 0 ? Math.min(1, Math.max(0, 1 - p.rl / Math.max(0.1, this.getEffectiveReloadTime(p.w)))) : 0;
      _walkCtxPlayer.healing = p.hl > 0;
      _walkCtxPlayer.looting = p.lootAnim || 0;
      _walkCtxPlayer.equip = p.equipAnim || 0;
      _walkCtxPlayer.landSquash = p.landSquash || 0;
      _walkCtxPlayer.sprint = effectiveSprint;
      _walkCtxPlayer.speedRatio = this.playerAnimSpeed;
      _walkCtxPlayer.moveForward = this.playerAnimFwd;
      _walkCtxPlayer.moveStrafe = this.playerAnimStrafe;
      _walkCtxPlayer.turnRate = this.playerTurnRate;
      _walkCtxPlayer.pivoting = this.playerPivotBlend;
      _walkCtxPlayer.pivotDir = this.playerPivotDir;
      _walkCtxPlayer.emoteId = this.matchEmoteId;
      _walkCtxPlayer.emoteTime = this.matchEmoteTime;
      this.animateCharacterWalk(
        p.g,
        isPlayerMoving,
        p.walkPhase ?? 0,
        effectiveSprint ? 0.88 : 0.72,
        p.w >= 0,
        false,
        _walkCtxPlayer,
      );
    }

    if (p.air || p.veh || this.matchTime - p.ls <= 1.2) {
      p.hid = false;
    } else if ((this.aiTick & 3) === 0) {
      let inBush = false;
      const bushes = this.world.bushes;
      for (let bi = 0; bi < bushes.length; bi++) {
        const b = bushes[bi];
        const bdx = p.x - b.x;
        const bdz = p.z - b.z;
        if (bdx * bdx + bdz * bdz < 7.84) {
          inBush = true;
          break;
        }
      }
      p.hid = inBush;
    }

    // Update live Drone Recon 3D enemy markers
    for (const [actor, dm] of this.droneMarks.entries()) {
      const stillScanned =
        Boolean(this.droneState) &&
        actor.hp > 0 &&
        actor.air === 0 &&
        Math.hypot(actor.x - this.droneState!.x, actor.z - this.droneState!.z) <= 115;
      if (!stillScanned) dm.ttl -= dt;
      if (actor.hp <= 0 || dm.ttl <= 0) {
        this.scene.remove(dm.mesh);
        this.droneMarks.delete(actor);
        continue;
      }
      dm.mesh.position.set(actor.x, actor.y + 2.55 + Math.sin(this.matchTime * 6) * 0.18, actor.z);
      dm.mesh.rotation.y += dt * 3.2;
    }

    // Vehicle Aggressive LOD, Post-Exit Coasting/Idle Spindown & 3D Spatial Audio Snapshots
    const vehLodDist = (this.isEntryMobile ? 42 : 56) * effLod;
    const vehLodSq = vehLodDist * vehLodDist;
    this.nearbyVehicleAudioFrame.length = 0;
    for (let vi = 0; vi < this.vehicles.length; vi++) {
      const v = this.vehicles[vi];
      if (v === p.veh) {
        v.g.visible = true;
        setVehicleLod(v, 0);
      } else {
        let idleLeft = this.vehicleIdleTimers.get(v) ?? 0;
        if (idleLeft > 0) {
          idleLeft = Math.max(0, idleLeft - dt);
          if (idleLeft <= 0 || v.fuel <= 0) {
            this.vehicleIdleTimers.delete(v);
            idleLeft = 0;
          } else {
            this.vehicleIdleTimers.set(v, idleLeft);
          }
        }
        // Smooth coasting physics for unmanned vehicles with residual velocity
        if (Math.abs(v.sp) > 0.08) {
          const drag = Math.exp(-dt * (v.car === 2 ? 1.1 : 2.3));
          v.sp *= drag;
          if (Math.abs(v.sp) < 0.08) v.sp = 0;
          const vxStep = -Math.sin(v.yaw) * v.sp;
          const vzStep = -Math.cos(v.yaw) * v.sp;
          v.x = Math.max(5 - half, Math.min(half - 5, v.x + vxStep * dt));
          v.z = Math.max(5 - half, Math.min(half - 5, v.z + vzStep * dt));
          if (v.car !== 2) {
            v.y = this.world.surfaceHeight(v.x, v.z, v.y + 1.5);
            for (let wi = 0; wi < v.wheels.length; wi++) {
              v.wheels[wi].rotation.x -= v.sp * dt * 2.2;
            }
          }
          v.g.position.set(v.x, v.y, v.z);
        }
        if (v.car === 2 && idleLeft > 0 && v.fuel > 0) {
          const gHeli = this.world.groundHeight(v.x, v.z);
          if (v.y > gHeli + 0.05) {
            v.y = Math.max(gHeli, v.y - 4.5 * dt);
            v.g.position.y = v.y;
          }
          const spinRatio = Math.min(1, idleLeft / 6);
          if (v.rt) v.rt.rotation.y += dt * (12 + 22 * spinRatio);
          if (v.tr) v.tr.rotation.x += dt * (20 + 30 * spinRatio);
        }

        const vdx = v.x - lodOriginX;
        const vdz = v.z - lodOriginZ;
        const vdSq = vdx * vdx + vdz * vdz;
        const vis = vdSq <= effVisSq;
        v.g.visible = vis;
        if (vis) {
          const targetVLod = vdSq <= vehLodSq ? 0 : 1;
          setVehicleLod(v, targetVLod);
          if (v.headlightBeams.length > 0) {
            const showBeam = v.lightsOn && targetVLod === 0 && vdSq < 3600;
            for (let bi = 0; bi < v.headlightBeams.length; bi++) {
              v.headlightBeams[bi].visible = showBeam;
            }
          }
          // Damp suspension back to neutral & emit progressive engine damage smoke when unmanned
          if (Math.abs(v.pitchTilt) > 0.002 || Math.abs(v.rollTilt) > 0.002) {
            v.pitchTilt = THREE.MathUtils.damp(v.pitchTilt, 0, 7, dt);
            v.rollTilt = THREE.MathUtils.damp(v.rollTilt, 0, 7, dt);
            v.lod0Group.rotation.x = v.pitchTilt;
            v.lod0Group.rotation.z = v.rollTilt;
            v.lod1Group.rotation.x = v.pitchTilt;
            v.lod1Group.rotation.z = v.rollTilt;
          }
          const hpR = v.hp / Math.max(1, v.maxHp);
          if (hpR < 0.62 && vdSq < 7225) {
            v.smokeTimer -= dt;
            if (v.smokeTimer <= 0) {
              v.smokeTimer = hpR < 0.32 ? 0.12 : 0.24;
              const hoodX = v.x - Math.sin(v.yaw) * (v.car === 0 ? 0.5 : 1.5);
              const hoodZ = v.z - Math.cos(v.yaw) * (v.car === 0 ? 0.5 : 1.5);
              this.realismFx.spawnVehicleDamageSmoke(hoodX, v.y + (v.car === 2 ? 1.5 : 1.1), hoodZ, hpR);
            }
          }
        }

        const audioActive = idleLeft > 0 || Math.abs(v.sp) > 0.35;
        if (audioActive && vdSq < 13225) {
          const slotIdx = this.nearbyVehicleAudioFrame.length;
          let snap = this.nearbyVehicleAudioPool[slotIdx];
          if (!snap) {
            snap = { id: '', car: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0, sp: 0, m: 24, active: true };
            this.nearbyVehicleAudioPool[slotIdx] = snap;
          }
          snap.id = `veh_${vi}`;
          snap.car = v.car;
          snap.x = v.x;
          snap.y = v.y + (v.car === 2 ? 1.4 : 0.85);
          snap.z = v.z;
          snap.vx = -Math.sin(v.yaw) * v.sp;
          snap.vz = -Math.cos(v.yaw) * v.sp;
          snap.sp = v.sp;
          snap.m = v.m;
          snap.active = true;
          this.nearbyVehicleAudioFrame.push(snap);
        }
      }
    }
    this.sound.updateNearbyVehicles(this.nearbyVehicleAudioFrame);

    setCharacterLod(p.g, 0);

    // AI Bots: Bat-Jet Parachute Drop -> Unarmed Weapon Looting -> Combat & Zone Damage
    this.aiTick = (this.aiTick + 1) & 1023;
    const isRankedMatch = this.loadout.matchMode === 'ranked';
    const zoneRadiusSq = this.zoneRadius * this.zoneRadius;
    const charLod1Dist = (this.isEntryMobile ? 28 : this.isCoarse ? 40 : 58) * effLod;
    const charLod1Sq = charLod1Dist * charLod1Dist;
    const charLod2Dist = (this.isEntryMobile ? 72 : this.isCoarse ? 92 : 132) * effLod;
    const charLod2Sq = charLod2Dist * charLod2Dist;
    const maxVisibleLod0Bots = this.isEntryMobile ? 5 : this.isCoarse || this.perfAutoTier >= 1 ? 7 : 11;
    let visibleLod0BotsUsed = 0;

    for (let ai = 0; ai < this.actors.length; ai++) {
      const e = this.actors[ai];
      const dxp = e.x - p.x;
      const dzp = e.z - p.z;
      const distPlayerSq = dxp * dxp + dzp * dzp;
      const dxc = e.x - lodOriginX;
      const dzc = e.z - lodOriginZ;
      const distCamSq = dxc * dxc + dzc * dzc;

      if (e.hp <= 0) {
        if (e !== p) {
          e.g.visible = distCamSq < 5625;
          if (e.g.visible) setCharacterLod(e.g, distCamSq <= charLod1Sq ? 0 : 2);
        }
        continue;
      }
      if (e.regen && e.hp > 0) e.hp = Math.min(100, e.hp + e.regen * dt);
      if (e.marker) e.marker.rotation.y += dt * 3;
      if (e.air === 0 && !e.remoteId) {
        const zdx = e.x - this.zoneCenter.x;
        const zdz = e.z - this.zoneCenter.z;
        if (zdx * zdx + zdz * zdz > zoneRadiusSq) {
          this.hurtActor(e, 4.5 * dt, null);
        }
      }
      if (e.remoteId) {
        // Predictive Dead-Reckoning Netcode Interpolation (velocity-extrapolated + jitter-damped)
        const baseTx = e.targetX ?? e.x;
        const baseTy = e.targetY ?? e.y;
        const baseTz = e.targetZ ?? e.z;
        const sincePkt =
          e.netLastAt !== undefined ? Math.max(0, Math.min(0.14, this.matchTime - e.netLastAt)) : 0;
        const velDecay = Math.exp(-sincePkt * 6.5);
        const tx = baseTx + (e.netVx ?? 0) * sincePkt * velDecay;
        const ty = baseTy + (e.netVy ?? 0) * sincePkt * velDecay;
        const tz = baseTz + (e.netVz ?? 0) * sincePkt * velDecay;
        const prevX = e.x;
        const prevZ = e.z;
        const errSq = (tx - e.x) * (tx - e.x) + (tz - e.z) * (tz - e.z);
        if (errSq > 324) {
          // Instant snap on teleports / respawn jumps (>18m)
          e.x = baseTx;
          e.y = baseTy;
          e.z = baseTz;
        } else {
          const smoothLambda = Math.max(10, Math.min(20, 1.35 / Math.max(0.055, e.netInterval ?? 0.08)));
          e.x = THREE.MathUtils.damp(e.x, tx, smoothLambda, dt);
          e.y = THREE.MathUtils.damp(e.y, ty, smoothLambda + 2, dt);
          e.z = THREE.MathUtils.damp(e.z, tz, smoothLambda, dt);
        }
        if (typeof e.targetYaw === 'number') {
          let diff = ((e.targetYaw - e.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          e.yaw += diff * (1 - Math.exp(-16 * dt));
        }
        const rDx = e.x - prevX;
        const rDz = e.z - prevZ;
        const moveDist = Math.hypot(rDx, rDz);
        const rAir = e.remoteAir ?? 0;
        const rSpeed = moveDist / Math.max(dt, 0.001);
        const rMoving = rAir === 0 && rSpeed > 0.42;
        const rFwdX = -Math.sin(e.yaw);
        const rFwdZ = -Math.cos(e.yaw);
        const rRightX = Math.cos(e.yaw);
        const rRightZ = -Math.sin(e.yaw);
        const rMoveFwd = rMoving && moveDist > 1e-5 ? (rDx * rFwdX + rDz * rFwdZ) / moveDist : 0;
        const rMoveStrafe = rMoving && moveDist > 1e-5 ? (rDx * rRightX + rDz * rRightZ) / moveDist : 0;
        if (rMoving) {
          const rStrideRate = rSpeed > 6.5 ? 3.55 : 4.25;
          e.walkPhase = (e.walkPhase ?? ai * 0.7) + moveDist * rStrideRate * (rMoveFwd < -0.25 ? -1 : 1);
          const remoteSprint = rSpeed > 6.4 && !e.remoteCr;
          const remotePeriod = e.remoteCr ? 0.52 : remoteSprint ? 0.29 : 0.40;
          if (distPlayerSq < 1764 && this.matchTime - e.fs > remotePeriod) {
            e.fs = this.matchTime;
            const rSurf = this.detectSurfaceAt(e.x, e.y, e.z);
            this.sound.playFootstep({
              sprint: remoteSprint,
              crouch: Boolean(e.remoteCr),
              surface: rSurf,
              position: { x: e.x, y: e.y, z: e.z },
              isLocal: false,
              occlusion: this.computeAudioOcclusion(e.x, e.y + 1.1, e.z),
            });
            if (rSurf === 'water') {
              this.realismFx.spawnWaterSplash(e.x, e.y, e.z, remoteSprint ? 1.0 : 0.68);
            }
          }
        }
        const prevRemoteAir = e.air;
        e.air = rAir;
        if (prevRemoteAir !== 3 && rAir === 3) {
          e.parachuteOpenT = 0;
        } else if (rAir === 3) {
          e.parachuteOpenT = (e.parachuteOpenT ?? 0) + dt;
        }
        e.g.visible = rAir !== 1 && distCamSq <= effVisSq * 1.4;
        if (e.canopy) {
          e.canopy.visible = rAir === 3;
          if (rAir === 3) {
            const ot = e.parachuteOpenT ?? 1;
            const cs = ot < 0.3 ? 0.16 + 0.84 * (ot / 0.3) : 1;
            e.canopy.scale.set(cs, cs, cs);
          }
        }
        e.g.rotation.order = 'YXZ';
        e.g.rotation.x = rAir === 2 ? -1.32 : rAir === 3 ? 0.04 : 0;
        e.g.rotation.z = 0;
        e.g.scale.y = e.remoteCr ? (e.g.glbController ? 1 : 0.88) : 1;
        e.g.position.set(e.x, e.y, e.z);
        e.g.rotation.y = e.yaw;
        if (e.g.visible) {
          if (e.remoteVerified && e.nameSprite?.userData?.redrawVerifiedBadge) {
            (e.nameSprite.userData.redrawVerifiedBadge as (t: number) => void)(this.matchTime);
          }
          const rLod: 0 | 1 | 2 = distCamSq <= charLod1Sq ? 0 : distCamSq <= charLod2Sq ? 1 : 2;
          setCharacterLod(e.g, rLod);
          if (rLod === 0 || (rLod === 1 && ((ai + this.aiTick) & 1) === 0)) {
            if (e.remoteEmote && !rMoving && rAir === 0) {
              e.remoteEmoteTime = (e.remoteEmoteTime ?? 0) + (rLod === 1 ? dt * 2 : dt);
            } else {
              e.remoteEmoteTime = 0;
            }
            _walkCtxRemote.dt = rLod === 1 ? dt * 2 : dt;
            _walkCtxRemote.air = rAir > 1;
            _walkCtxRemote.freefall = rAir === 2;
            _walkCtxRemote.parachuting = rAir === 3;
            _walkCtxRemote.divingFast = false;
            _walkCtxRemote.parachuteSteerX = 0;
            _walkCtxRemote.parachuteSteerZ = 0;
            _walkCtxRemote.parachuteOpenT = e.parachuteOpenT ?? 1;
            _walkCtxRemote.landingRoll = 0;
            _walkCtxRemote.vy = rAir === 2 ? -30 : -7;
            _walkCtxRemote.crouching = Boolean(e.remoteCr);
            _walkCtxRemote.firing = this.matchTime - (e.ls ?? -99) < 0.25;
            _walkCtxRemote.healing = e.hl > 0;
            _walkCtxRemote.looting = e.lootAnim || 0;
            _walkCtxRemote.sprint = rMoving && rSpeed > 7.4 && !e.remoteCr;
            _walkCtxRemote.speedRatio = rMoving ? Math.max(0.35, Math.min(1.25, rSpeed / 9.2)) : 0;
            _walkCtxRemote.moveForward = rMoveFwd;
            _walkCtxRemote.moveStrafe = rMoveStrafe;
            _walkCtxRemote.turnRate = 0;
            _walkCtxRemote.emoteId = !rMoving && rAir === 0 ? (e.remoteEmote ?? null) : null;
            _walkCtxRemote.emoteTime = e.remoteEmoteTime ?? 0;
            this.animateCharacterWalk(
              e.g,
              rMoving,
              e.walkPhase ?? ai * 0.7,
              _walkCtxRemote.sprint ? 0.84 : 0.72,
              rAir === 0 && e.w >= 0,
              false,
              _walkCtxRemote,
            );
          }
        }
        continue;
      }
      if (!e.bot) continue;

      // Bot airborne sequence inside aircraft -> Belly-down Skydive -> Parachute -> Land at different houses
      if (e.air > 0) {
        if (e.air === 1 && this.plane) {
          e.x = this.plane.x;
          e.z = this.plane.z;
          e.y = this.plane.y - 2;
          e.g.visible = false;
          const allyShouldFollow = e.team === 0 && p.air !== 1;
          if (allyShouldFollow || this.plane.t >= e.jumpTime) {
            e.air = 2;
            e.vy = -5;
            const destX = e.team === 0 ? p.x + e.landTargetX : e.landTargetX;
            const destZ = e.team === 0 ? p.z + e.landTargetZ : e.landTargetZ;
            const ddx = destX - e.x;
            const ddz = destZ - e.z;
            const dlen = Math.hypot(ddx, ddz) || 1;
            e.ux = (ddx / dlen) * 38;
            e.uz = (ddz / dlen) * 38;
            e.yaw = Math.atan2(-e.ux, -e.uz);
            e.g.visible = true;
            e.g.rotation.order = 'YXZ';
            e.g.rotation.set(-1.3, e.yaw, 0);
            e.parachuteOpenT = 0;
          }
        } else {
          // Throttle distant airborne bots (>150m from camera) to 30Hz & skip expensive surfaceHeight collider scans until near touchdown!
          let airDt = dt;
          if (distCamSq > 22500) {
            e.farStepAccum = (e.farStepAccum || 0) + dt;
            if (((ai + this.aiTick) & 1) !== 0) {
              continue;
            }
            airDt = Math.min(0.10, e.farStepAccum);
            e.farStepAccum = 0;
          } else {
            e.farStepAccum = 0;
          }

          const destX = e.team === 0 && p.air > 0 ? p.x + e.landTargetX : e.landTargetX;
          const destZ = e.team === 0 && p.air > 0 ? p.z + e.landTargetZ : e.landTargetZ;
          const tdx = destX - e.x;
          const tdz = destZ - e.z;
          const tdist = Math.hypot(tdx, tdz);
          const maxSteerSpeed = e.air === 2 ? 40 : 16;
          if (tdist > 3) {
            const desiredSpd = Math.min(maxSteerSpeed, tdist * 1.1);
            const steerX = (tdx / tdist) * desiredSpd;
            const steerZ = (tdz / tdist) * desiredSpd;
            e.ux += (steerX - e.ux) * Math.min(1, airDt * 2.4);
            e.uz += (steerZ - e.uz) * Math.min(1, airDt * 2.4);
          } else {
            e.ux *= 1 - airDt * 2.2;
            e.uz *= 1 - airDt * 2.2;
          }
          e.x += e.ux * airDt;
          e.z += e.uz * airDt;
          if (e.ux * e.ux + e.uz * e.uz > 4) {
            e.yaw = Math.atan2(-e.ux, -e.uz);
          }
          const tv = e.air === 2 ? -30 : -7.0;
          e.vy += (tv - e.vy) * Math.min(1, airDt * (e.air === 2 ? 1.3 : 2.6));
          e.y += e.vy * airDt;

          if (e.cachedGroundY === undefined || ((ai + this.aiTick) & 7) === 0) {
            e.cachedGroundY = this.world.groundHeight(e.x, e.z);
          }
          const botGround = e.cachedGroundY;
          if (e.air === 2 && e.y - botGround < 52) {
            e.air = 3;
            e.parachuteOpenT = 0;
          }
          e.g.visible = distCamSq <= effVisSq * 1.5;
          e.g.rotation.order = 'YXZ';
          if (e.air === 3) {
            e.parachuteOpenT = (e.parachuteOpenT ?? 0) + airDt;
          }
          if (e.canopy) {
            e.canopy.visible = e.air === 3;
            if (e.air === 3) {
              const botOt = e.parachuteOpenT ?? 1;
              const botCs = botOt < 0.32 ? 0.16 + 0.84 * (botOt / 0.32) : 1;
              e.canopy.scale.set(botCs, botCs, botCs);
            }
          }
          e.g.rotation.x = e.air === 2 ? -1.32 : THREE.MathUtils.damp(e.g.rotation.x, 0.04, 10, airDt);
          e.g.rotation.z = 0;
          if (e.g.visible) {
            let airLod: 0 | 1 | 2 = distCamSq <= charLod1Sq ? 0 : distCamSq <= charLod2Sq ? 1 : 2;
            const maxAirLod0 = this.isEntryMobile || this.isCoarse || this.perfAutoTier >= 1 ? 2 : 4;
            if (airLod === 0) {
              if (visibleLod0BotsUsed < maxAirLod0) {
                visibleLod0BotsUsed++;
              } else {
                airLod = 1;
              }
            }
            setCharacterLod(e.g, airLod);
            if (airLod === 0 || (airLod === 1 && ((ai + this.aiTick) & 3) === 0)) {
              _walkCtxBot.dt = airLod === 1 ? airDt * 4 : airDt;
              _walkCtxBot.air = true;
              _walkCtxBot.freefall = e.air === 2;
              _walkCtxBot.parachuting = e.air === 3;
              _walkCtxBot.divingFast = false;
              _walkCtxBot.parachuteSteerX = 0;
              _walkCtxBot.parachuteSteerZ = 0;
              _walkCtxBot.parachuteOpenT = e.parachuteOpenT ?? 1;
              _walkCtxBot.landingRoll = 0;
              _walkCtxBot.vy = e.vy;
              _walkCtxBot.ads = false;
              _walkCtxBot.looting = 0;
              _walkCtxBot.equip = 0;
              _walkCtxBot.sprint = false;
              this.animateCharacterWalk(e.g, false, this.matchTime * 11 + ai * 0.5, 0.75, false, false, _walkCtxBot);
            }
          }
          // Only query spatial building/roof surfaceHeight when within 16m of terrain (eliminates ~2,800 collider scans/sec during skydiving!)
          if (e.y - botGround < 16) {
            const gy = this.world.surfaceHeight(e.x, e.z, e.y + 1.2);
            if (e.y <= gy) {
              e.y = gy;
              e.vy = 0;
              e.air = 0;
              e.cachedGroundY = undefined;
              e.g.rotation.set(0, e.yaw, 0);
              if (e.canopy) {
                e.canopy.visible = false;
                e.canopy.scale.set(1, 1, 1);
              }
              this.pushOut(e, 0.6);
              e.y = this.world.surfaceHeight(e.x, e.z, e.y + 0.8);
            }
          }
        }
        e.x = Math.max(5 - half, Math.min(half - 5, e.x));
        e.z = Math.max(5 - half, Math.min(half - 5, e.z));
        e.g.position.set(e.x, e.y, e.z);
        e.g.rotation.order = 'YXZ';
        e.g.rotation.y = e.yaw;
        continue;
      }

      if (this.clashActive && this.clashPhase !== 'combat') {
        e.g.visible = distCamSq <= effVisSq;
        e.g.position.set(e.x, e.y, e.z);
        e.g.rotation.y = e.yaw;
        if (e.g.visible) {
          const cLod: 0 | 1 | 2 = distCamSq <= charLod1Sq ? 0 : distCamSq <= charLod2Sq ? 1 : 2;
          setCharacterLod(e.g, cLod);
          if (cLod < 2) {
            _walkCtxIdle.dt = dt;
            this.animateCharacterWalk(e.g, false, this.matchTime * 4, 0.7, e.w >= 0, false, _walkCtxIdle);
          }
        }
        continue;
      }

      // Distance visibility & 3-tier LOD for grounded bots (preserve frustum culling + cap simultaneous LOD0 rigs!)
      if (distCamSq > effVisSq) {
        e.g.visible = false;
      }
      let botLod: 0 | 1 | 2 = distCamSq <= charLod1Sq ? 0 : distCamSq <= charLod2Sq ? 1 : 2;
      if (e.g.visible && botLod === 0) {
        if (visibleLod0BotsUsed < maxVisibleLod0Bots) {
          visibleLod0BotsUsed++;
        } else {
          botLod = 1;
        }
      }
      if (e.g.visible) {
        setCharacterLod(e.g, botLod);
      }

      e.cd -= dt;
      e.dt -= dt;
      if (e.hl > 0) {
        e.hl -= dt;
        if (e.hl <= 0) {
          e.hl = 0;
          e.hp = Math.min(100, e.hp + 50);
          e.med = Math.max(0, e.med - 1);
        }
      }
      if (e.lootAnim && e.lootAnim > 0) e.lootAnim = Math.max(0, e.lootAnim - dt);
      if (e.equipAnim && e.equipAnim > 0) e.equipAnim = Math.max(0, e.equipAnim - dt);
      if (e.avoidTimer && e.avoidTimer > 0) e.avoidTimer = Math.max(0, e.avoidTimer - dt);
      if (e.doorEscapeTimer && e.doorEscapeTimer > 0) e.doorEscapeTimer = Math.max(0, e.doorEscapeTimer - dt);
      if (e.lootIgnoreTimer && e.lootIgnoreTimer > 0) e.lootIgnoreTimer = Math.max(0, e.lootIgnoreTimer - dt);
      e.strafeTimer -= dt;
      if (e.strafeTimer <= 0) {
        e.strafeSign = -e.strafeSign;
        e.strafeTimer = isRankedMatch ? rnd(0.55, 1.45) : rnd(0.8, 2.2);
      }

      const isVeryFarBot = distPlayerSq > 16900; // > 130m from player
      const mobileOrStress = this.isCoarse || this.isAndroid || this.isIos || this.perfAutoTier >= 1;
      let botDt = dt;
      if (isVeryFarBot && !this.clashActive) {
        e.farStepAccum = (e.farStepAccum || 0) + dt;
        const farMod = this.perfAutoTier >= 2 || this.isEntryMobile ? 4 : mobileOrStress ? 3 : 2;
        if ((ai + this.aiTick) % farMod !== 0) {
          continue;
        }
        botDt = Math.min(0.16, e.farStepAccum);
        e.farStepAccum = 0;
      } else {
        e.farStepAccum = 0;
      }

      const isFarBot = distPlayerSq > 8100;
      const runHeavyScan = isVeryFarBot
        ? (ai + this.aiTick) % (mobileOrStress ? 16 : 12) === 0
        : isFarBot
          ? (ai + this.aiTick) % (mobileOrStress ? 9 : 7) === 0
          : (ai + this.aiTick) % (mobileOrStress ? 5 : 4) === 0;

      // Full opportunistic map looting for ALL grounded bots (backpacks, consumables, crates, death boxes, drops, weapon upgrades)
      if (runHeavyScan) {
        for (let bi = this.backpackPickups.length - 1; bi >= 0; bi--) {
          const bp = this.backpackPickups[bi];
          if (bp.level > e.backpackLevel && Math.abs(bp.y - e.y) < 2.6) {
            const dx = bp.x - e.x;
            const dz = bp.z - e.z;
            if (dx * dx + dz * dz < 8.5) {
              e.backpackLevel = bp.level;
              e.lootAnim = 0.35;
              this.scene.remove(bp.g);
              this.backpackPickups.splice(bi, 1);
              break;
            }
          }
        }
        for (let ci = this.consumablePickups.length - 1; ci >= 0; ci--) {
          const cp = this.consumablePickups[ci];
          if (Math.abs(cp.y - e.y) < 2.6) {
            const dx = cp.x - e.x;
            const dz = cp.z - e.z;
            if (dx * dx + dz * dz < 8.0) {
              if (cp.kind === 'medkit') e.med = Math.min(6, e.med + 1);
              else if (cp.kind === 'frag') e.gr = Math.min(4, e.gr + 1);
              else if (cp.kind === 'smoke') e.smokeGr = Math.min(3, e.smokeGr + 1);
              e.lootAnim = 0.32;
              this.scene.remove(cp.g);
              this.consumablePickups.splice(ci, 1);
              break;
            }
          }
        }
        // Supply crates: armor, medkits, ammo/ice, nades
        for (let cri = this.crates.length - 1; cri >= 0; cri--) {
          const cr = this.crates[cri];
          const cdx = cr.x - e.x;
          const cdz = cr.z - e.z;
          if (cdx * cdx + cdz * cdz < 8.5) {
            if (cr.t === 0) e.med = Math.min(6, e.med + 2);
            else if (cr.t === 1) e.ic = Math.min(6, e.ic + 2);
            else if (cr.t === 2) e.ar = Math.min(100, e.ar + 75);
            else e.gr = Math.min(4, e.gr + 2);
            e.lootAnim = 0.36;
            this.scene.remove(cr.m);
            this.crates.splice(cri, 1);
            break;
          }
        }
        // Death loot boxes: upgrade weapon, refill armor & medkits
        for (let dbi = this.deathLootBoxes.length - 1; dbi >= 0; dbi--) {
          const db = this.deathLootBoxes[dbi];
          const bdx = db.x - e.x;
          const bdz = db.z - e.z;
          if (bdx * bdx + bdz * bdz < 10.5 && Math.abs(db.y - e.y) < 3.0) {
            let lootedAny = false;
            const curPow = this.getBotWeaponPower(e.w);
            for (let ii = db.items.length - 1; ii >= 0; ii--) {
              const it = db.items[ii];
              if (it.kind === 'weapon' && typeof it.weaponIndex === 'number') {
                if (e.w === -1 || this.getBotWeaponPower(it.weaponIndex) > curPow + 10) {
                  e.w = it.weaponIndex;
                  e.lo[0] = it.weaponIndex;
                  e.am = WEAPONS[it.weaponIndex].mag;
                  const bSkin = distPlayerSq <= 3025
                    ? (it.skinIndex && it.skinIndex > 0 ? it.skinIndex : (Math.random() < 0.72 ? this.pickCuratedSkin(it.weaponIndex) : 0))
                    : 0;
                  applyWeaponSkin(e.g.gun, it.weaponIndex, bSkin);
                  e.g.gun.visible = true;
                  e.equipAnim = 0.25;
                  db.items.splice(ii, 1);
                  lootedAny = true;
                }
              } else if (it.kind === 'armor' && e.ar < 95) {
                e.ar = Math.min(100, e.ar + (it.armorAmount ?? 60));
                db.items.splice(ii, 1);
                lootedAny = true;
              } else if (it.kind === 'consumable' && it.itemVariant === 'medkit' && e.med < 6) {
                e.med = Math.min(6, e.med + (it.medkits ?? 1));
                db.items.splice(ii, 1);
                lootedAny = true;
              } else if (it.kind === 'backpack' && it.backpackLevel && it.backpackLevel > e.backpackLevel) {
                e.backpackLevel = it.backpackLevel;
                db.items.splice(ii, 1);
                lootedAny = true;
              }
            }
            if (lootedAny) {
              e.lootAnim = 0.4;
              if (db.items.length === 0) {
                this.scene.remove(db.g);
                this.deathLootBoxes.splice(dbi, 1);
              }
              break;
            }
          }
        }
        // Landed Supply Drops: grab legendary drop weapons & armor
        for (let sdi = this.drops.length - 1; sdi >= 0; sdi--) {
          const dp = this.drops[sdi];
          if (!dp.land || dp.items.length === 0) continue;
          const sdx = dp.x - e.x;
          const sdz = dp.z - e.z;
          if (sdx * sdx + sdz * sdz < 11.5) {
            let lootedDrop = false;
            const curPow = this.getBotWeaponPower(e.w);
            for (let ii = dp.items.length - 1; ii >= 0; ii--) {
              const it = dp.items[ii];
              if (it.kind === 'weapon' && typeof it.weaponIndex === 'number') {
                if (e.w === -1 || this.getBotWeaponPower(it.weaponIndex) > curPow + 8) {
                  e.w = it.weaponIndex;
                  e.lo[0] = it.weaponIndex;
                  e.am = WEAPONS[it.weaponIndex].mag;
                  const bSkin = distPlayerSq <= 3025
                    ? (it.skinIndex && it.skinIndex > 0 ? it.skinIndex : this.pickCuratedSkin(it.weaponIndex))
                    : 0;
                  applyWeaponSkin(e.g.gun, it.weaponIndex, bSkin);
                  e.g.gun.visible = true;
                  e.equipAnim = 0.28;
                  dp.items.splice(ii, 1);
                  lootedDrop = true;
                }
              } else if (it.kind === 'armor' && e.ar < 100) {
                e.ar = Math.min(100, e.ar + (it.armorAmount ?? 100));
                dp.items.splice(ii, 1);
                lootedDrop = true;
              } else if (it.kind === 'consumable' && it.itemVariant === 'medkit' && e.med < 6) {
                e.med = Math.min(6, e.med + (it.medkits ?? 2));
                dp.items.splice(ii, 1);
                lootedDrop = true;
              }
            }
            if (lootedDrop) {
              e.lootAnim = 0.42;
              break;
            }
          }
        }
        // Armed bots upgrade weaker starter weapons when passing a stronger ground weapon
        if (e.w >= 0) {
          const curPow = this.getBotWeaponPower(e.w);
          for (let gi = this.groundWeapons.length - 1; gi >= 0; gi--) {
            const gw = this.groundWeapons[gi];
            if (this.getBotWeaponPower(gw.w) > curPow + 12 && Math.abs(gw.y - e.y) < 2.8) {
              const gdx = gw.x - e.x;
              const gdz = gw.z - e.z;
              if (gdx * gdx + gdz * gdz < 7.8) {
                e.w = gw.w;
                e.lo[0] = gw.w;
                e.am = WEAPONS[gw.w].mag;
                e.lootAnim = 0.36;
                e.equipAnim = 0.25;
                const botSkin = distPlayerSq <= 3025
                  ? (gw.skinIndex > 0 ? gw.skinIndex : (Math.random() < 0.72 ? this.pickCuratedSkin(gw.w) : 0))
                  : 0;
                applyWeaponSkin(e.g.gun, gw.w, botSkin);
                e.g.gun.visible = true;
                this.scene.remove(gw.g);
                this.groundWeapons.splice(gi, 1);
                break;
              }
            }
          }
        }
      }

      // Safe-zone awareness shared by BOTH unarmed and armed bots so nobody dies stuck outside the closing safe
      const botZoneDx = e.x - this.zoneCenter.x;
      const botZoneDz = e.z - this.zoneCenter.z;
      const botZoneDistSq = botZoneDx * botZoneDx + botZoneDz * botZoneDz;
      const safeRunMargin = Math.max(10, this.zoneRadius - (isRankedMatch && e.team !== 0 ? 34 : 26));
      const inStormNow = !this.clashActive && botZoneDistSq > (this.zoneRadius - 3) * (this.zoneRadius - 3);
      const mustSprintToSafe = !this.clashActive && botZoneDistSq > safeRunMargin * safeRunMargin;
      const safeLootLimit = Math.max(18, this.zoneRadius - 8);
      const safeLootLimitSq = safeLootLimit * safeLootLimit;

      // Unarmed bot: race into safe zone when closing, loot weapons across houses/map, and exit doors cleanly
      if (e.w === -1) {
        e.unarmedTime = (e.unarmedTime ?? 0) + dt;
        let nearestGw: GroundWeapon | null = null;
        let bestGwDistSq = mustSprintToSafe ? 324 : 90000; // When running to safe, only grab weapons right on the way (<18m)
        const canSeekLoot = !e.lootIgnoreTimer || e.lootIgnoreTimer <= 0;
        if ((runHeavyScan || !e.botLootKind) && canSeekLoot) {
          for (let gi = 0; gi < this.groundWeapons.length; gi++) {
            const gw = this.groundWeapons[gi];
            if (!this.clashActive && !mustSprintToSafe) {
              const gzx = gw.x - this.zoneCenter.x;
              const gzz = gw.z - this.zoneCenter.z;
              if (gzx * gzx + gzz * gzz > safeLootLimitSq) continue;
            }
            const gdx = gw.x - e.x;
            const gdz = gw.z - e.z;
            const gdSq = gdx * gdx + gdz * gdz + Math.abs(gw.y - e.y) * 32;
            if (gdSq < bestGwDistSq) {
              bestGwDistSq = gdSq;
              nearestGw = gw;
            }
          }
          if (nearestGw) {
            e.botLootX = nearestGw.x;
            e.botLootY = nearestGw.y;
            e.botLootZ = nearestGw.z;
            e.botLootKind = 'weapon';
          } else if (!mustSprintToSafe) {
            let foundBox = false;
            for (let dbi = 0; dbi < this.deathLootBoxes.length; dbi++) {
              const db = this.deathLootBoxes[dbi];
              if (!db.items.some((it) => it.kind === 'weapon')) continue;
              const dzx = db.x - this.zoneCenter.x;
              const dzz = db.z - this.zoneCenter.z;
              if (!this.clashActive && dzx * dzx + dzz * dzz > safeLootLimitSq) continue;
              const gdSq = (db.x - e.x) * (db.x - e.x) + (db.z - e.z) * (db.z - e.z);
              if (gdSq < bestGwDistSq) {
                bestGwDistSq = gdSq;
                e.botLootX = db.x;
                e.botLootY = db.y;
                e.botLootZ = db.z;
                e.botLootKind = 'box';
                foundBox = true;
              }
            }
            if (!foundBox) {
              for (let sdi = 0; sdi < this.drops.length; sdi++) {
                const dp = this.drops[sdi];
                if (!dp.land || !dp.items.some((it) => it.kind === 'weapon')) continue;
                const dzx = dp.x - this.zoneCenter.x;
                const dzz = dp.z - this.zoneCenter.z;
                if (!this.clashActive && dzx * dzx + dzz * dzz > safeLootLimitSq) continue;
                const gdSq = (dp.x - e.x) * (dp.x - e.x) + (dp.z - e.z) * (dp.z - e.z);
                if (gdSq < bestGwDistSq) {
                  bestGwDistSq = gdSq;
                  e.botLootX = dp.x;
                  e.botLootY = dp.y;
                  e.botLootZ = dp.z;
                  e.botLootKind = 'drop';
                  foundBox = true;
                }
              }
            }
            if (!foundBox) {
              e.botLootKind = null;
            }
          } else {
            e.botLootKind = null;
          }
        }

        if (nearestGw) {
          const horizSq = (nearestGw.x - e.x) * (nearestGw.x - e.x) + (nearestGw.z - e.z) * (nearestGw.z - e.z);
          if (horizSq < 8.4 && Math.abs(nearestGw.y - e.y) < 3.2) {
            const pickedW = nearestGw.w;
            e.w = pickedW;
            e.lo[0] = pickedW;
            e.am = WEAPONS[pickedW].mag;
            e.lootAnim = 0.42;
            e.equipAnim = 0.25;
            e.botLootKind = null;
            const botSkin = distPlayerSq <= 3025
              ? (nearestGw.skinIndex > 0 ? nearestGw.skinIndex : (Math.random() < 0.72 ? this.pickCuratedSkin(pickedW) : 0))
              : 0;
            applyWeaponSkin(e.g.gun, pickedW, botSkin);
            e.g.gun.visible = true;
            this.scene.remove(nearestGw.g);
            const gIdx = this.groundWeapons.indexOf(nearestGw);
            if (gIdx >= 0) this.groundWeapons.splice(gIdx, 1);
          }
        }

        // Scavenge safety fallback after 13s so bots reliably arm up and join gunfights
        if (e.w === -1 && (e.unarmedTime ?? 0) > 13) {
          const scavengePool = [0, 1, 2, 4, 5];
          const pickedW = scavengePool[Math.floor(Math.random() * scavengePool.length)] % WEAPONS.length;
          e.w = pickedW;
          e.lo[0] = pickedW;
          e.am = WEAPONS[pickedW].mag;
          e.equipAnim = 0.25;
          applyWeaponSkin(e.g.gun, pickedW, distPlayerSq <= 3025 && Math.random() < 0.65 ? this.pickCuratedSkin(pickedW) : 0);
          e.g.gun.visible = true;
          e.botLootKind = null;
        }

        let desiredLootYaw = e.yaw;
        if (mustSprintToSafe && !nearestGw) {
          desiredLootYaw = Math.atan2(-botZoneDx, -botZoneDz);
        } else if (e.botLootKind && typeof e.botLootX === 'number' && typeof e.botLootZ === 'number') {
          desiredLootYaw = Math.atan2(-(e.botLootX - e.x), -(e.botLootZ - e.z));
        } else {
          const distTargetSq = (e.landTargetX - e.x) * (e.landTargetX - e.x) + (e.landTargetZ - e.z) * (e.landTargetZ - e.z);
          if (distTargetSq > 225 && !mustSprintToSafe) {
            desiredLootYaw = Math.atan2(-(e.landTargetX - e.x), -(e.landTargetZ - e.z));
          } else {
            if (e.dt <= 0) {
              e.dir = Math.atan2(-botZoneDx, -botZoneDz) + rnd(-0.85, 0.85);
              e.dt = rnd(1.4, 2.8);
            }
            desiredLootYaw = e.dir;
          }
        }

        // Follow active house doorway escape waypoint until cleanly past the door
        if (e.doorEscapeTimer && e.doorEscapeTimer > 0 && typeof e.doorEscapeX === 'number' && typeof e.doorEscapeZ === 'number') {
          const exDx = e.doorEscapeX - e.x;
          const exDz = e.doorEscapeZ - e.z;
          if (exDx * exDx + exDz * exDz < 2.25) {
            e.doorEscapeTimer = 0;
          } else {
            desiredLootYaw = Math.atan2(-exDx, -exDz);
          }
        }

        let moveYaw =
          e.avoidTimer && e.avoidTimer > 0 && typeof e.avoidYaw === 'number'
            ? e.avoidYaw
            : desiredLootYaw;
        if ((!e.avoidTimer || e.avoidTimer <= 0) && (!e.doorEscapeTimer || e.doorEscapeTimer <= 0)) {
          const steered = this.findBestBotSteerYaw(e, desiredLootYaw);
          if (steered !== desiredLootYaw) {
            moveYaw = steered;
            e.avoidYaw = steered;
            e.avoidTimer = 0.45;
          }
        }
        const prevYawU = e.yaw;
        e.yaw = this.turnTowardAngle(e.yaw, moveYaw, botDt * 9.5);
        const yawDiffU = Math.atan2(Math.sin(e.yaw - prevYawU), Math.cos(e.yaw - prevYawU));
        const turnRateU = Math.max(-4.5, Math.min(4.5, yawDiffU / Math.max(botDt, 0.004)));

        if (runHeavyScan || (e.doorEscapeTimer ?? 0) > 0) {
          this.openNearbyBotDoor(e, 14.44);
        }

        const prevBx = e.x;
        const prevBz = e.z;
        const lootSpeed = mustSprintToSafe
          ? (inStormNow ? 8.35 : 7.75) * e.spd
          : e.team === 0
            ? 7.0 * e.spd
            : (isRankedMatch ? 7.1 * e.spd : 6.6);
        this.moveWithCollision(e, -Math.sin(e.yaw) * lootSpeed * botDt, -Math.cos(e.yaw) * lootSpeed * botDt, 0.62);
        const nextBy = this.world.surfaceHeight(e.x, e.z, e.y + 0.45);
        if (nextBy > e.y + 1.15) {
          e.x = prevBx;
          e.z = prevBz;
          e.hit = 1;
        }
        const movedDist = Math.hypot(e.x - prevBx, e.z - prevBz);
        if (e.hit || movedDist < lootSpeed * botDt * 0.28) {
          e.stuckTime = (e.stuckTime ?? 0) + botDt;
          this.triggerBotHouseEscape(e, desiredLootYaw, mustSprintToSafe);
          e.dt = 0;
        } else {
          e.stuckTime = Math.max(0, (e.stuckTime ?? 0) - botDt * 1.6);
        }
        e.x = Math.max(5 - half, Math.min(half - 5, e.x));
        e.z = Math.max(5 - half, Math.min(half - 5, e.z));
        const prevByBefore = e.y;
        const finalBy = Math.max(this.world.waterLevel - 1.05, this.world.surfaceHeight(e.x, e.z, e.y + 0.45));
        if (finalBy <= e.y + 1.15) {
          if (prevByBefore - finalBy > 0.55) {
            e.landSquash = 0.28;
          }
          e.y = Math.abs(finalBy - e.y) < 0.75 ? THREE.MathUtils.damp(e.y, finalBy, 22, botDt) : finalBy;
        }
        if ((e.landSquash ?? 0) > 0) {
          e.landSquash = Math.max(0, (e.landSquash ?? 0) - botDt);
        }
        const bSpeed = movedDist / Math.max(botDt, 0.001);
        const actuallyMoved = bSpeed > 0.38;
        if (actuallyMoved) {
          e.walkPhase = (e.walkPhase ?? ai * 0.7) + movedDist * (bSpeed > 6.0 ? 3.55 : 4.25);
        }
        e.L = actuallyMoved;
        e.g.position.set(e.x, e.y, e.z);
        e.g.rotation.y = e.yaw;
        if (e.g.visible && (e.inFrustum !== false || distCamSq < 324) && (botLod === 0 || (botLod === 1 && ((ai + this.aiTick) & 1) === 0))) {
          _walkCtxBot.dt = botLod === 1 ? botDt * 2 : botDt;
          _walkCtxBot.air = false;
          _walkCtxBot.freefall = false;
          _walkCtxBot.vy = 0;
          _walkCtxBot.crouching = e.hl > 0;
          _walkCtxBot.ads = false;
          _walkCtxBot.firing = false;
          _walkCtxBot.healing = e.hl > 0;
          _walkCtxBot.looting = e.lootAnim || 0;
          _walkCtxBot.equip = 0;
          _walkCtxBot.landSquash = e.landSquash || 0;
          _walkCtxBot.sprint = actuallyMoved && bSpeed > 5.4;
          _walkCtxBot.speedRatio = actuallyMoved ? Math.max(0.36, Math.min(1.22, bSpeed / 8.8)) : 0;
          _walkCtxBot.moveForward = actuallyMoved ? 1 : 0;
          _walkCtxBot.moveStrafe = 0;
          _walkCtxBot.turnRate = turnRateU;
          this.animateCharacterWalk(e.g, actuallyMoved, e.walkPhase ?? ai * 0.7, _walkCtxBot.sprint ? 0.84 : 0.72, false, false, _walkCtxBot);
        }
        if (actuallyMoved && distPlayerSq < 1156 && this.matchTime - e.fs > 0.36) {
          e.fs = this.matchTime;
          const bSurf = this.detectSurfaceAt(e.x, e.y, e.z);
          this.sound.playFootstep({
            sprint: bSpeed > 5.4,
            surface: bSurf,
            position: { x: e.x, y: e.y, z: e.z },
            isLocal: false,
            occlusion: distPlayerSq < 484 ? this.computeAudioOcclusion(e.x, e.y + 1.1, e.z) : 0,
          });
          if (bSurf === 'water') {
            this.realismFx.spawnWaterSplash(e.x, e.y, e.z, 0.85);
          }
        }
        continue;
      }

      // Armed bot: looting upgrades, opponent hunting, LOS-aware flanking & wall-proof combat
      const isRankedEnemy = isRankedMatch && e.team !== 0;
      const sightRange = Math.min(
        118,
        Math.max(62, WEAPONS[e.w].rng * 0.74) * this.currentAiSightScale * (isRankedEnemy ? 1.18 : 1.0),
      );
      const droneSightRange = Math.min(145, WEAPONS[e.w].rng * 0.95);
      let tg: Actor | null = null;
      let td = sightRange;

      if (runHeavyScan) {
        let bestScoreSq = sightRange * sightRange;
        let bestRealDistSq = sightRange * sightRange;
        let losBudget = isVeryFarBot ? 1 : isFarBot ? 2 : 4;
        for (let oi = 0; oi < this.actors.length; oi++) {
          const o = this.actors[oi];
          if (o !== e && o.team !== e.team && o.hp > 0 && o.air === 0) {
            const odx = o.x - e.x;
            const odz = o.z - e.z;
            const dSq = odx * odx + odz * odz;
            // Mathematically impossible to beat bestScoreSq even with visible LOS bonus -> skip raycast!
            if (dSq * 0.42 >= bestScoreSq) continue;
            const revealedByDrone = e.team === 0 && this.droneMarks.has(o);
            const effectiveLimitSq = revealedByDrone ? Math.max(bestScoreSq, droneSightRange * droneSightRange) : sightRange * sightRange;
            if (dSq >= effectiveLimitSq) continue;
            const concealedSmoke =
              !revealedByDrone &&
              dSq > 20.25 &&
              (this.isConcealedBySmoke(o.x, o.z) || this.isConcealedBySmoke(e.x, e.z));
            if (!concealedSmoke && (revealedByDrone || !(o === p && p.hid && dSq > 81))) {
              // Cap expensive 2D DDA + terrain raymarch checks per scan to prevent O(N^2) firefight freezes
              let visibleNow = false;
              if (losBudget > 0) {
                losBudget--;
                visibleNow = this.hasLineOfSight(e.x, e.y + 1.55, e.z, o.x, o.y + 1.18, o.z);
              }
              const scoreSq = visibleNow ? dSq * 0.42 : dSq * 1.45;
              if (scoreSq < bestScoreSq) {
                bestScoreSq = scoreSq;
                bestRealDistSq = dSq;
                tg = o;
              }
            }
          }
        }
        td = tg ? Math.sqrt(bestRealDistSq) : sightRange;
        e.cachedTarget = tg;
        e.cachedTargetDist = td;
      } else if (e.cachedTarget && e.cachedTarget.hp > 0 && e.cachedTarget.air === 0) {
        tg = e.cachedTarget;
        td = Math.hypot(tg.x - e.x, tg.z - e.z);
        if (td > droneSightRange) {
          tg = null;
          e.cachedTarget = null;
        }
      } else {
        e.cachedTarget = null;
      }

      // If no immediate enemy in sight and safely inside the zone, loot upgrades OR hunt rivals across the safe zone
      if (!tg && runHeavyScan) {
        let bestLootSq = 5625; // 75^2
        let foundLoot = false;
        const curPow = this.getBotWeaponPower(e.w);
        const needsGear =
          !mustSprintToSafe &&
          (!e.lootIgnoreTimer || e.lootIgnoreTimer <= 0) &&
          (e.ar < 55 || e.med < 2 || curPow < 68);
        if (needsGear) {
          for (let sdi = 0; sdi < this.drops.length; sdi++) {
            const dp = this.drops[sdi];
            if (!dp.land || dp.items.length === 0) continue;
            const lzx = dp.x - this.zoneCenter.x;
            const lzz = dp.z - this.zoneCenter.z;
            if (!this.clashActive && lzx * lzx + lzz * lzz > safeLootLimitSq) continue;
            const dSq = (dp.x - e.x) * (dp.x - e.x) + (dp.z - e.z) * (dp.z - e.z);
            if (dSq < bestLootSq) {
              bestLootSq = dSq;
              e.botLootX = dp.x;
              e.botLootY = dp.y;
              e.botLootZ = dp.z;
              e.botLootKind = 'drop';
              foundLoot = true;
            }
          }
          if (!foundLoot) {
            for (let dbi = 0; dbi < this.deathLootBoxes.length; dbi++) {
              const db = this.deathLootBoxes[dbi];
              if (db.items.length === 0) continue;
              const lzx = db.x - this.zoneCenter.x;
              const lzz = db.z - this.zoneCenter.z;
              if (!this.clashActive && lzx * lzx + lzz * lzz > safeLootLimitSq) continue;
              const dSq = (db.x - e.x) * (db.x - e.x) + (db.z - e.z) * (db.z - e.z);
              if (dSq < bestLootSq) {
                bestLootSq = dSq;
                e.botLootX = db.x;
                e.botLootY = db.y;
                e.botLootZ = db.z;
                e.botLootKind = 'box';
                foundLoot = true;
              }
            }
          }
          if (!foundLoot && (e.ar < 55 || e.med < 2)) {
            for (let cri = 0; cri < this.crates.length; cri++) {
              const cr = this.crates[cri];
              const lzx = cr.x - this.zoneCenter.x;
              const lzz = cr.z - this.zoneCenter.z;
              if (!this.clashActive && lzx * lzx + lzz * lzz > safeLootLimitSq) continue;
              const dSq = (cr.x - e.x) * (cr.x - e.x) + (cr.z - e.z) * (cr.z - e.z);
              if (dSq < bestLootSq) {
                bestLootSq = dSq;
                e.botLootX = cr.x;
                e.botLootY = e.y;
                e.botLootZ = cr.z;
                e.botLootKind = 'crate';
                foundLoot = true;
              }
            }
          }
          if (!foundLoot && curPow < 68) {
            for (let gi = 0; gi < this.groundWeapons.length; gi++) {
              const gw = this.groundWeapons[gi];
              if (this.getBotWeaponPower(gw.w) <= curPow + 12) continue;
              const lzx = gw.x - this.zoneCenter.x;
              const lzz = gw.z - this.zoneCenter.z;
              if (!this.clashActive && lzx * lzx + lzz * lzz > safeLootLimitSq) continue;
              const dSq = (gw.x - e.x) * (gw.x - e.x) + (gw.z - e.z) * (gw.z - e.z);
              if (dSq < bestLootSq) {
                bestLootSq = dSq;
                e.botLootX = gw.x;
                e.botLootY = gw.y;
                e.botLootZ = gw.z;
                e.botLootKind = 'weapon';
                foundLoot = true;
              }
            }
          }
        }
        if (!foundLoot) {
          e.botLootKind = null;
        }
      }

      if (e.dt <= 0) {
        // Actively rotate toward rivals INSIDE the safe zone so firefights happen constantly
        let huntX = this.zoneCenter.x + rnd(-this.zoneRadius * 0.42, this.zoneRadius * 0.42);
        let huntZ = this.zoneCenter.z + rnd(-this.zoneRadius * 0.42, this.zoneRadius * 0.42);
        let bestHuntSq = 78400; // 280^2
        for (let oi = 0; oi < this.actors.length; oi++) {
          const o = this.actors[oi];
          if (o === e || o.team === e.team || o.hp <= 0 || o.air !== 0) continue;
          const ozx = o.x - this.zoneCenter.x;
          const ozz = o.z - this.zoneCenter.z;
          if (!this.clashActive && ozx * ozx + ozz * ozz > safeLootLimitSq) continue;
          const hSq = (o.x - e.x) * (o.x - e.x) + (o.z - e.z) * (o.z - e.z);
          if (hSq < bestHuntSq) {
            bestHuntSq = hSq;
            huntX = o.x;
            huntZ = o.z;
          }
        }
        e.dir = Math.atan2(-(huntX - e.x), -(huntZ - e.z)) + rnd(-0.24, 0.24);
        e.dt = rnd(1.6, 3.2);
      }

      // Also check if a zombie is threatening this bot within 24m so bots fight back!
      let zombieTarget: ZombieEntity | null = null;
      let zombieDist = 24;
      if (this.zombies.length > 0 && (!tg || td > 20)) {
        let zBestSq = 24 * 24;
        for (let zi = 0; zi < this.zombies.length; zi++) {
          const zb = this.zombies[zi];
          if (zb.hp <= 0) continue;
          const zdx = zb.x - e.x;
          const zdz = zb.z - e.z;
          const zdSq = zdx * zdx + zdz * zdz;
          if (zdSq < zBestSq) {
            zBestSq = zdSq;
            zombieTarget = zb;
          }
        }
        if (zombieTarget) {
          zombieDist = Math.sqrt(zBestSq);
        }
      }

      const activeFireTarget = tg && (!zombieTarget || td <= zombieDist) ? tg : zombieTarget;
      const activeFireDist = tg && (!zombieTarget || td <= zombieDist) ? td : zombieDist;
      e.losTimer = (e.losTimer || 0) - botDt;
      let canSeeFireTarget = false;
      if (activeFireTarget) {
        if (e.losTimer <= 0 || runHeavyScan) {
          e.cachedLos = this.hasLineOfSight(
            e.x,
            e.y + 1.55,
            e.z,
            activeFireTarget.x,
            activeFireTarget.y + 1.18,
            activeFireTarget.z,
          );
          e.losTimer = isVeryFarBot ? 0.65 : isFarBot ? 0.35 : 0.16;
        }
        canSeeFireTarget = Boolean(e.cachedLos);
      } else {
        e.cachedLos = false;
        e.losTimer = 0;
      }

      let yw = e.dir;
      let aimYaw = yw;
      let mv = true;
      let strafe = 0;

      if (mustSprintToSafe) {
        // Always prioritize sprinting into the safe zone (never stop in the gas!) while firing on the move if an enemy is visible
        yw = Math.atan2(-botZoneDx, -botZoneDz);
        aimYaw = activeFireTarget
          ? Math.atan2(-(activeFireTarget.x - e.x), -(activeFireTarget.z - e.z))
          : yw;
        mv = true;
      } else if (activeFireTarget) {
        yw = Math.atan2(-(activeFireTarget.x - e.x), -(activeFireTarget.z - e.z));
        aimYaw = yw;
        if (tg && e.team === 0 && this.allyPingCooldown <= 0) {
          this.allyPingCooldown = 14;
          this.placeEnemyPing(tg.x, tg.y, tg.z, true, true, `${e.n} avistou ${tg.n}`);
        }
        if (!canSeeFireTarget) {
          // Target is behind a wall/cover: advance & flank around cover instead of firing into brick
          mv = true;
          strafe = e.strafeSign * 3.1;
        } else if (e.hp < 34 && (e.med > 0 || activeFireDist > 12)) {
          // Tactical Low-HP Evasive Disengage: retreat diagonally while zig-zagging toward cover
          yw = aimYaw + Math.PI + e.strafeSign * 0.58;
          mv = true;
          strafe = e.strafeSign * 3.9;
        } else if (isRankedEnemy) {
          if (activeFireDist < 12) mv = false;
          if (activeFireDist < 38) strafe = e.strafeSign * ((e.flinchTimer ?? 0) > 0 ? 4.2 : 3.5);
        } else if (activeFireDist < 16) {
          mv = false;
          strafe = e.strafeSign * 2.8;
        } else if (activeFireDist < 34) {
          strafe = e.strafeSign * 2.1;
        }
        // Reactive juke flip + 2027 Tactical AI Gloo Wall deployment when taking heavy fire in open ground!
        if ((e.flinchTimer ?? 0) > 0.14 && e.strafeTimer > 0.35) {
          e.strafeSign = -e.strafeSign;
          e.strafeTimer = rnd(0.32, 0.72);
        }
        if (
          canSeeFireTarget &&
          e.hp < 54 &&
          e.ic > 0 &&
          (e.flinchTimer ?? 0) > 0.06 &&
          activeFireDist > 8 &&
          activeFireDist < 62 &&
          this.matchTime - e.icd > 6.5
        ) {
          this.deployBotIceWall(e, aimYaw);
        }
      } else if (e.botLootKind && typeof e.botLootX === 'number' && typeof e.botLootZ === 'number') {
        yw = Math.atan2(-(e.botLootX - e.x), -(e.botLootZ - e.z));
        aimYaw = yw;
      } else if (e.team === 0 && p.hp > 0 && p.air === 0) {
        // Allied squadmates follow near the player when idle
        const pdx = p.x - e.x;
        const pdz = p.z - e.z;
        const pDistSq = pdx * pdx + pdz * pdz;
        if (pDistSq > 121) {
          yw = Math.atan2(-pdx, -pdz);
          aimYaw = yw;
        } else if (pDistSq < 36) {
          mv = false;
        }
      }

      // If escaping a house doorway, follow the doorway waypoint cleanly until outside
      if (e.doorEscapeTimer && e.doorEscapeTimer > 0 && typeof e.doorEscapeX === 'number' && typeof e.doorEscapeZ === 'number') {
        const exDx = e.doorEscapeX - e.x;
        const exDz = e.doorEscapeZ - e.z;
        if (exDx * exDx + exDz * exDz < 2.25) {
          e.doorEscapeTimer = 0;
        } else {
          yw = Math.atan2(-exDx, -exDz);
          mv = true;
        }
      }

      const prevYawA = e.yaw;
      const desiredMoveYaw =
        e.avoidTimer && e.avoidTimer > 0 && typeof e.avoidYaw === 'number'
          ? e.avoidYaw
          : yw;
      if (canSeeFireTarget && activeFireTarget) {
        e.yaw = this.turnTowardAngle(e.yaw, aimYaw, botDt * 13.5);
      } else if (!mv) {
        e.yaw = this.turnTowardAngle(e.yaw, desiredMoveYaw, botDt * 9.0);
      }

      // Wall-proof firing: bots ONLY fire when they have real line of sight (and never shoot airborne player)
      const targetAllowedToShoot = activeFireTarget !== null && !(activeFireTarget === p && p.air > 0);
      if (targetAllowedToShoot && canSeeFireTarget && e.cd <= 0 && e.hl <= 0) {
        const bw = WEAPONS[e.w];
        if ((e.am as number) <= 0) {
          e.am = bw.mag;
          e.cd = bw.rl * (isRankedEnemy ? 1.0 : 1.2);
          if (distPlayerSq < 784) {
            this.sound.playReload({
              weaponIndex: e.w,
              reloadDuration: e.cd,
              position: { x: e.x, y: e.y + 1.35, z: e.z },
              isLocal: false,
              occlusion: this.computeAudioOcclusion(e.x, e.y + 1.35, e.z),
            });
          }
        } else {
          const o = _v3.set(e.x, e.y + 1.56, e.z);
          const d = _v4.set(activeFireTarget.x, activeFireTarget.y + 1.18, activeFireTarget.z).sub(o).normalize();
          const sp = isRankedEnemy
            ? 0.013 + bw.sp * 1.9 + activeFireDist * 0.0008
            : 0.021 + bw.sp * 2.5 + activeFireDist * 0.0012;
          for (let k = 0; k < bw.pel; k++) {
            const dd = _v5.copy(d);
            dd.x += rnd(-sp, sp);
            dd.y += rnd(-sp, sp);
            dd.z += rnd(-sp, sp);
            let r = this.raycastShot(o, dd.normalize(), e, bw.rng);
            if (r.b && r.b.glassWindowId !== undefined) {
              this.breakGlassWindow(r.b.glassWindowId, r.p);
              r = this.raycastShot(o, dd, e, bw.rng);
            }
            if (activeFireDist < 55 && distPlayerSq < 14400 && k === 0) {
              this.spawnTracer(o, r.p);
              if (r.b || r.e || r.z) {
                this.particleSystem.spawnImpactBurst(
                  r.p,
                  Boolean(r.e || r.z),
                  false,
                  this.loadout.particleDensity >= 1 ? 1 : 0,
                );
              }
            }
            this.iceHit(r.b, bw.dmg * 0.36);
            this.lastHeadshotFlag = false;
            if (r.e) {
              // Realistic bot-vs-bot lethality while keeping incoming player damage balanced
              const dmgScale =
                r.e === p
                  ? (isRankedEnemy ? 0.35 : 0.30)
                  : (isRankedEnemy ? 0.66 : 0.58);
              const hsMult = r.hs && r.e !== p ? 1.35 : 1.0;
              this.hurtActor(r.e, bw.dmg * dmgScale * hsMult, e);
            } else if (r.z) {
              this.hurtZombie(r.z, bw.dmg * 0.65, e, Boolean(r.hs));
            } else if (k === 0 && distPlayerSq < 14400) {
              this.checkBulletWhiz(o.x, o.y, o.z, r.p.x, r.p.y, r.p.z);
            }
          }
          if (distPlayerSq < 27225) {
            const spAudio = this.computeSpatialAudio(e.x, e.z);
            const distVol = Math.pow(Math.max(0, 1 - spAudio.dist / 165), 1.3) * 0.78;
            if (distVol > 0.025) {
              const occ = distPlayerSq < 7225 ? this.computeAudioOcclusion(e.x, e.y + 1.5, e.z) : 0;
              this.sound.gunshot(e.w, false, distVol, spAudio.pan, spAudio.dist, occ);
            }
            if (spAudio.dist < 110) this.gunfirePings.push({ x: e.x, z: e.z, t: 1.8 });
          }
          (e.am as number)--;
          e.ls = this.matchTime;
          e.cd = bw.rate * (isRankedEnemy ? rnd(1.05, 1.75) : rnd(1.35, 2.25)) + (bw.auto ? 0 : 0.24);
        }
      }

      // Proactively open house doors & steer cleanly with multi-ray avoidance + doorway escape
      const prevAx = e.x;
      const prevAz = e.z;
      let stepDx = 0;
      let stepDz = 0;
      if (mv) {
        if (runHeavyScan || (e.doorEscapeTimer ?? 0) > 0) {
          this.openNearbyBotDoor(e, 14.44);
        }
        let navYaw = desiredMoveYaw;
        if ((!e.avoidTimer || e.avoidTimer <= 0) && (!e.doorEscapeTimer || e.doorEscapeTimer <= 0)) {
          const steered = this.findBestBotSteerYaw(e, desiredMoveYaw);
          if (steered !== desiredMoveYaw) {
            navYaw = steered;
            e.avoidYaw = steered;
            e.avoidTimer = 0.45;
          }
        }
        if (!canSeeFireTarget) {
          e.yaw = this.turnTowardAngle(e.yaw, navYaw, botDt * 9.5);
        }
        const moveSpeed = mustSprintToSafe
          ? (inStormNow ? 8.3 : 7.65) * e.spd
          : !activeFireTarget
            ? (e.team === 0 ? 6.6 * e.spd : (isRankedEnemy ? 6.5 * e.spd : 5.9))
            : e.team === 0
              ? 6.1 * e.spd
              : (isRankedEnemy ? 5.6 * e.spd : 5.1);
        stepDx += -Math.sin(navYaw) * moveSpeed * botDt;
        stepDz += -Math.cos(navYaw) * moveSpeed * botDt;
      }
      if (strafe !== 0 && !mustSprintToSafe) {
        stepDx += Math.cos(aimYaw) * strafe * botDt;
        stepDz += -Math.sin(aimYaw) * strafe * botDt;
      }
      this.moveWithCollision(e, stepDx, stepDz, 0.62);
      const nextAy = this.world.surfaceHeight(e.x, e.z, e.y + 0.45);
      if (nextAy > e.y + 1.15) {
        e.x = prevAx;
        e.z = prevAz;
        e.hit = 1;
      }
      const movedDistA = Math.hypot(e.x - prevAx, e.z - prevAz);
      const wantedMoveA = Math.hypot(stepDx, stepDz);
      if (e.hit || (wantedMoveA > 0.05 && movedDistA < wantedMoveA * 0.28)) {
        e.stuckTime = (e.stuckTime ?? 0) + botDt;
        this.triggerBotHouseEscape(e, yw, mustSprintToSafe);
        e.dt = Math.min(e.dt, 0.25);
      } else {
        e.stuckTime = Math.max(0, (e.stuckTime ?? 0) - botDt * 1.6);
      }
      e.x = Math.max(5 - half, Math.min(half - 5, e.x));
      e.z = Math.max(5 - half, Math.min(half - 5, e.z));
      if (this.clashActive && (this.world.mapId === 'a_ilha' || this.world.mapId === 'bermuda' || this.world.mapId === 'ilha_tropical' || this.world.mapId === 'novo_recomeco')) {
        const maxBotBound = this.clashArenaRadius + 4;
        const bdxA = e.x - this.clashArenaCenter.x;
        const bdzA = e.z - this.clashArenaCenter.z;
        const bDistA = Math.hypot(bdxA, bdzA);
        if (bDistA > maxBotBound && bDistA > 0.01) {
          const s = maxBotBound / bDistA;
          e.x = this.clashArenaCenter.x + bdxA * s;
          e.z = this.clashArenaCenter.z + bdzA * s;
        }
      }
      const prevAyBefore = e.y;
      const finalAy = Math.max(this.world.waterLevel - 1.05, this.world.surfaceHeight(e.x, e.z, e.y + 0.45));
      if (finalAy <= e.y + 1.15) {
        if (prevAyBefore - finalAy > 0.55) {
          e.landSquash = 0.28;
        }
        e.y = Math.abs(finalAy - e.y) < 0.75 ? THREE.MathUtils.damp(e.y, finalAy, 22, botDt) : finalAy;
      }
      if ((e.landSquash ?? 0) > 0) {
        e.landSquash = Math.max(0, (e.landSquash ?? 0) - botDt);
      }
      const bDxA = e.x - prevAx;
      const bDzA = e.z - prevAz;
      const bSpeedA = movedDistA / Math.max(botDt, 0.001);
      const actuallyMovedA = bSpeedA > 0.38;
      const bFwdX = -Math.sin(e.yaw);
      const bFwdZ = -Math.cos(e.yaw);
      const bRightX = Math.cos(e.yaw);
      const bRightZ = -Math.sin(e.yaw);
      const bMoveFwd = actuallyMovedA && movedDistA > 1e-5 ? (bDxA * bFwdX + bDzA * bFwdZ) / movedDistA : 0;
      const bMoveStrafe = actuallyMovedA && movedDistA > 1e-5 ? (bDxA * bRightX + bDzA * bRightZ) / movedDistA : 0;
      const botSprintA = Boolean(actuallyMovedA && mv && !canSeeFireTarget && bSpeedA > 4.9);
      const botTacticalCrouch = e.hl > 0 || (!actuallyMovedA && Boolean(canSeeFireTarget) && activeFireDist > 22 && e.hp < 72);
      if (actuallyMovedA) {
        const bPhaseDir = bMoveFwd < -0.25 ? -1 : 1;
        e.walkPhase = (e.walkPhase ?? ai * 0.7) + movedDistA * (botSprintA ? 3.55 : 4.25) * bPhaseDir;
      }
      let yawDiffA = ((e.yaw - prevYawA + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (yawDiffA < -Math.PI) yawDiffA += Math.PI * 2;
      const turnRateA = Math.max(-4.5, Math.min(4.5, yawDiffA / Math.max(botDt, 0.004)));
      e.L = actuallyMovedA;
      e.g.position.set(e.x, e.y, e.z);
      e.g.rotation.y = e.yaw;
      if ((!tg || !canSeeFireTarget) && e.hl <= 0 && e.med > 0 && e.hp < 58) {
        e.hl = 2.0;
      }
      const mobileAnimThrottle = this.isEntryMobile || this.isCoarse || this.perfAutoTier >= 1;
      const animTickStep =
        botLod === 0
          ? mobileAnimThrottle && distCamSq > 1600
            ? 2
            : 1
          : botLod === 1
            ? mobileAnimThrottle
              ? 4
              : 2
            : 0;
      if (
        animTickStep > 0 &&
        e.g.visible &&
        (e.inFrustum !== false || distCamSq < 324) &&
        (animTickStep === 1 || ((ai + this.aiTick) & (animTickStep - 1)) === 0)
      ) {
        _walkCtxBot.dt = botDt * animTickStep;
        _walkCtxBot.air = false;
        _walkCtxBot.freefall = false;
        _walkCtxBot.vy = 0;
        _walkCtxBot.crouching = botTacticalCrouch;
        _walkCtxBot.ads = Boolean(canSeeFireTarget && activeFireDist < 48);
        _walkCtxBot.firing = this.matchTime - (e.ls ?? -99) < 0.25;
        _walkCtxBot.healing = e.hl > 0;
        _walkCtxBot.looting = e.lootAnim || 0;
        _walkCtxBot.equip = e.equipAnim || 0;
        _walkCtxBot.landSquash = e.landSquash || 0;
        _walkCtxBot.sprint = botSprintA;
        _walkCtxBot.speedRatio = actuallyMovedA ? Math.max(0.35, Math.min(1.2, bSpeedA / 8.8)) : 0;
        _walkCtxBot.moveForward = bMoveFwd;
        _walkCtxBot.moveStrafe = bMoveStrafe;
        _walkCtxBot.turnRate = turnRateA;
        this.animateCharacterWalk(e.g, actuallyMovedA, e.walkPhase ?? ai * 0.7, botSprintA ? 0.84 : 0.72, true, false, _walkCtxBot);
      }
      if (actuallyMovedA && distPlayerSq < 1156 && this.matchTime - e.fs > (botTacticalCrouch ? 0.54 : botSprintA ? 0.34 : 0.44)) {
        e.fs = this.matchTime;
        const bSurfA = this.detectSurfaceAt(e.x, e.y, e.z);
        this.sound.playFootstep({
          sprint: botSprintA,
          crouch: botTacticalCrouch,
          surface: bSurfA,
          position: { x: e.x, y: e.y, z: e.z },
          isLocal: false,
          occlusion: distPlayerSq < 484 ? this.computeAudioOcclusion(e.x, e.y + 1.1, e.z) : 0,
        });
        if (bSurfA === 'water') {
          this.realismFx.spawnWaterSplash(e.x, e.y, e.z, botSprintA ? 1.0 : 0.7);
        }
      }
    }

    // Step 3D Zombies (roaming, chasing & attacking both Player and AI Bots)
    this.stepZombies(dt);

    // Grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      const gp = g.m.position;
      g.v.y -= 20 * dt;
      const ox = gp.x;
      const oz = gp.z;
      gp.addScaledVector(g.v, dt);
      g.t += dt;
      const gy = this.world.surfaceHeight(gp.x, gp.z, gp.y + 0.5) + 0.2;
      if (gp.y < gy) {
        if (Math.abs(g.v.y) > 2.4 && gp.distanceTo(p.g.position) < 28) {
          this.sound.playGrenadeBounce();
        }
        gp.y = gy;
        g.v.y *= -0.35;
        g.v.x *= 0.6;
        g.v.z *= 0.6;
      }
      if (this.world.pointBlocked(gp.x, gp.y, gp.z, 0)) {
        gp.x = ox;
        gp.z = oz;
        g.v.x *= -0.5;
        g.v.z *= -0.5;
      }
      const fuseTime = g.kind === 'molotov' ? 0.55 : g.kind === 'flash' ? 1.25 : g.kind === 'smoke' ? 1.55 : 2.0;
      const molotovImpact = g.kind === 'molotov' && gp.y <= gy + 0.08;
      if (g.t > fuseTime || molotovImpact) {
        if (g.kind === 'smoke') {
          this.sound.playSmokeDeploy();
          this.spawnParticles(gp, 0xe2e8f0, 14, 7);
          const cloudMesh = buildSmokeCloudGroup();
          const groundY = this.world.groundHeight(gp.x, gp.z);
          cloudMesh.position.set(gp.x, groundY, gp.z);
          cloudMesh.scale.setScalar(0.35);
          this.scene.add(cloudMesh);
          this.smokeClouds.push({
            g: cloudMesh,
            x: gp.x,
            y: groundY,
            z: gp.z,
            ttl: 13.0,
            maxTtl: 13.0,
            radius: 9.5,
          });
        } else if (g.kind === 'flash') {
          this.camera.getWorldDirection(_vGrenadeDir);
          const blind = computeFlashbangBlindIntensity(gp, this.camera.position, _vGrenadeDir);
          this.flashBlindAlpha = Math.max(this.flashBlindAlpha, blind);
          this.sound.playFlashbang(blind);
          this.spawnParticles(gp, 0xffffff, 18, 9);
          for (const e of this.actors) {
            if (e === p || e.hp <= 0) continue;
            const d = Math.hypot(e.x - gp.x, e.y + 1 - gp.y, e.z - gp.z);
            if (d < 16) {
              e.dt = Math.max(e.dt, 2.8);
              e.cd = Math.max(e.cd, 2.2);
            }
          }
        } else if (g.kind === 'molotov') {
          const groundY = this.world.groundHeight(gp.x, gp.z);
          this.sound.playMolotovShatter();
          this.spawnParticles(gp, 0xf97316, 16, 8);
          this.combatUpgrades.spawnMolotovZone(gp.x, groundY, gp.z, p.team, true);
        } else {
          this.triggerExplosionShockwave(gp.x, gp.z, 1.0);
          this.spawnParticles(gp, 0xff9800, 18, 12);
          for (const e of this.actors) {
            if (e !== p && e.team === p.team) continue;
            const d = Math.hypot(e.x - gp.x, e.y + 1 - gp.y, e.z - gp.z);
            if (d < 8.5) {
              this.lastHeadshotFlag = false;
              this.hurtActor(e, 78 * (1 - d / 8.5) + 12, p);
            }
          }
          for (let zi = this.zombies.length - 1; zi >= 0; zi--) {
            const zb = this.zombies[zi];
            const d = Math.hypot(zb.x - gp.x, zb.y + 1 - gp.y, zb.z - gp.z);
            if (d < 9.0) {
              this.hurtZombie(zb, 105 * (1 - d / 9.0) + 25, p, false);
            }
          }
          const flash = new THREE.Mesh(_sharedExplodeGeo, _sharedExplodeMat);
          flash.position.copy(gp);
          this.scene.add(flash);
          this.transientFlashes.push({ mesh: flash, ttl: 0.22 });
        }
        this.scene.remove(g.m);
        this.grenades.splice(i, 1);
      }
    }

    // Combat upgrades update: Molotov fire zones, Ragdoll physics, Training targets & directional enemy hit flinch
    this.combatUpgrades.update(
      dt,
      (x, z) => this.world.groundHeight(x, z),
      (fx, _fy, fz, radius, ownerIsPlayer, ownerTeam) => {
        for (const e of this.actors) {
          if (e.hp <= 0 || e.air > 0) continue;
          if (e !== p && e.team === ownerTeam) continue;
          const d = Math.hypot(e.x - fx, e.z - fz);
          if (d <= radius) {
            this.lastHeadshotFlag = false;
            this.hurtActor(e, 11, ownerIsPlayer ? this.player : null);
          }
        }
      },
    );
    for (let ai = 0; ai < this.actors.length; ai++) {
      const a = this.actors[ai];
      if (a !== p && a.hp > 0 && a.flinchTimer && a.flinchTimer > 0) {
        a.flinchTimer = Math.max(0, a.flinchTimer - dt);
        const kickAmt = (a.flinchTimer / 0.16) * 0.28;
        a.g.rotation.x = -kickAmt;
        if (a.flinchTimer <= 0) a.g.rotation.x = 0;
      }
    }

    // Smoke clouds expansion & dissipation
    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const sc = this.smokeClouds[i];
      sc.ttl -= dt;
      if (sc.ttl <= 0) {
        this.scene.remove(sc.g);
        sc.g.mat.dispose();
        this.smokeClouds.splice(i, 1);
        continue;
      }
      const elapsed = sc.maxTtl - sc.ttl;
      const expand = Math.min(1, 0.35 + elapsed * 1.1);
      sc.g.scale.setScalar(expand);
      sc.g.rotation.y += dt * 0.14;
      sc.g.mat.opacity = sc.ttl < 2.5 ? Math.max(0.05, (sc.ttl / 2.5) * 0.82) : 0.82;
    }

    // Particles, Physical Realism Effects & Tracers
    this.particleSystem.update(dt);
    this.realismFx.update(
      dt,
      (x, z, refY) => this.world.surfaceHeight(x, z, refY),
      (sx, sy, sz) => {
        const spA = this.computeSpatialAudio(sx, sz);
        if (spA.dist < 14) {
          this.sound.playShellBounce(this.detectSurfaceAt(sx, sy, sz), Math.max(0.03, (1 - spA.dist / 14) * 0.12), spA.pan);
        }
      },
    );
    this.realismFx.updateAmbientMotes(
      dt,
      p.x,
      p.y,
      p.z,
      this.world.weatherUniforms.uWindX.value,
      this.lateZoneTension,
      !p.air && this.loadout.particleDensity > 0,
    );
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        this.tracers.splice(i, 1);
      } else {
        const ratio = tr.life / tr.maxLife;
        tr.mesh.scale.x = 0.4 + ratio * 0.8;
        tr.mesh.scale.y = 0.4 + ratio * 0.8;
      }
    }

    // Crates pickup (preserve AssetManager frustum culling instead of overwriting visibility every frame!)
    for (let i = this.crates.length - 1; i >= 0; i--) {
      const k = this.crates[i];
      const dx = k.x - p.x;
      const dz = k.z - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > crateVisSq) {
        if (k.m.visible) k.m.visible = false;
      } else if (k.m.visible && dSq < 4624) {
        k.m.rotation.y += dt * 2;
      }
      if (!p.air && dSq < 4.0 && Math.abs(k.m.position.y - (p.y + 0.55)) < 2.1) {
        p.lootAnim = 0.34;
        if (k.t === 0) p.med = Math.min(6, p.med + 1);
        else if (k.t === 1) {
          let added = false;
          p.lo.forEach((id) => {
            if (id >= 0) {
              p.ammoReserve[getWeaponCaliber(id)] += WEAPONS[id].mag;
              added = true;
            }
          });
          if (!added) {
            p.ammoReserve['5.56mm'] += 30;
            p.ammoReserve['7.62mm'] += 30;
          }
          this.syncPlayerReserve(p);
          p.ic = Math.min(8, p.ic + 1);
        } else if (k.t === 2) p.ar = 100;
        else if (Math.random() < 0.5) p.gr = Math.min(5, p.gr + 1);
        else p.smokeGr = Math.min(5, p.smokeGr + 1);
        this.sound.tone(750, 0.08, 'triangle', 0.09);
        this.scene.remove(k.m);
        this.crates.splice(i, 1);
      }
    }

    if (this.sunLight.castShadow && this.perfAutoTier < 2 && !p.air) {
      const sdx = p.x - this.lastShadowX;
      const sdz = p.z - this.lastShadowZ;
      const moveSq = sdx * sdx + sdz * sdz;
      const moveThresholdSq = this.perfAutoTier >= 1 ? 324 : this.isCoarse ? 256 : 225;
      const minMoveFrames = this.perfAutoTier >= 1 ? 64 : this.isCoarse ? 48 : 40;
      const cadence = this.perfAutoTier >= 1 ? 156 : this.isCoarse ? 120 : (this.loadout.targetFps ?? 120) >= 120 ? 96 : 80;
      this.shadowTick++;
      if (moveSq > moveThresholdSq && this.shadowTick >= minMoveFrames) {
        this.shadowTick = 0;
        this.lastShadowX = p.x;
        this.lastShadowZ = p.z;
        snapDirectionalShadowTexels(
          this.sunLight,
          p.x,
          p.z,
          this.sunDir.x,
          this.sunDir.y,
          this.sunDir.z,
        );
        this.renderer.shadowMap.needsUpdate = true;
      } else if (this.shadowTick >= cadence) {
        this.shadowTick = 0;
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    this.voice.updateProximity(p.x, p.y, p.z, p.yaw, performance.now());
    this.sendLocalMultiplayerState(false);

    if (this.clashActive || this.trainingMode) return;

    // Zero-GC match end & Spectator Mode transition check (Battle Royale)
    let aliveCount = 0;
    let aliveEnemies = 0;
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a.hp > 0) {
        aliveCount++;
        if (a.team !== 0) aliveEnemies++;
      }
    }

    if (this.spectating) {
      const currentTarget = this.getSpectateTarget();
      if (!currentTarget || currentTarget.hp <= 0) {
        const candidates = this.getSpectateCandidates();
        if (candidates.length > 0) {
          const nextFromKiller = currentTarget?.lastAttacker && currentTarget.lastAttacker.hp > 0
            ? candidates.indexOf(currentTarget.lastAttacker)
            : -1;
          this.spectateTargetIdx = nextFromKiller >= 0 ? nextFromKiller : this.spectateTargetIdx % candidates.length;
        }
      }
      if (aliveEnemies === 0 || aliveCount <= 1) {
        this.spectateAutoFinishTimer += dt;
        if (this.spectateAutoFinishTimer >= 1.6) {
          this.finishSpectatingToSummary();
        }
      }
      return;
    }

    if (p.hp <= 0 || aliveEnemies === 0) {
      const victory = p.hp > 0 && aliveEnemies === 0;
      const placement = victory ? 1 : aliveCount + 1;
      const matchMode = this.loadout.matchMode;
      const rewardMult = matchMode === 'ranked' ? 1.25 : 1.0;
      const coinsEarned = Math.round((this.kills * 40 + (victory ? 300 : 60)) * rewardMult);
      const diamondsEarned = victory ? (matchMode === 'ranked' ? 8 : 5) : 0;
      const xpEarned = Math.round((this.kills * 30 + (victory ? 200 : 50)) * rewardMult);
      const rpDelta =
        matchMode === 'ranked'
          ? calculateRankedDelta(placement, this.actors.length, this.kills, this.rankedPoints, 'br')
          : 0;
      const newRankedPoints = Math.max(0, this.rankedPoints + rpDelta);
      const killer = p.lastAttacker;

      const summary: MatchSummary = {
        victory,
        placement,
        totalPlayers: this.actors.length,
        kills: this.kills,
        headshots: this.headshots,
        damageDealt: Math.round(this.damageDealt),
        survivalSeconds: Math.round(this.matchTime),
        coinsEarned,
        diamondsEarned,
        xpEarned,
        squadSize: 1 + this.lobbySquad.length,
        matchMode,
        rpDelta,
        newRankedPoints,
        likesReceived: this.matchLikes,
        killerId: killer ? killer.remoteId || killer.friendId || `bot_${killer.n}` : undefined,
        killerNick: killer ? killer.n : undefined,
        killerHero: killer?.heroLabel || undefined,
        killerIsReal: Boolean(killer?.remoteId),
        killerElitePass: Boolean(killer?.remoteHasElitePass),
      };

      // If eliminated and other players are still fighting, enter Live Spectator Mode!
      if (!victory && aliveEnemies > 0 && aliveCount > 0) {
        this.enterSpectatorMode(summary);
        return;
      }

      this.inMatch = false;
      this.activeRoomId = null;
      this.paused = false;
      this.fireHeld = false;
      this.viewModel.visible = false;
      this.mpClient?.leaveOnlineMatch();
      this.voice.leaveMatch();
      this.sound.setAmbience(false);
      this.sound.updateVehicleEngine(null);
      this.sound.clearNearbyVehicles();
      if (document.pointerLockElement) document.exitPointerLock();

      this.callbacks.onMatchEnd(summary);
    }
  }

  private createRemoteNameplate(nick: string, isAlly: boolean, verified = false): THREE.Sprite {
    // Power-of-2 high-DPI canvas with mipmaps & toneMapped:false so enemy nicks never blur or wash out
    const W = 512;
    const H = 128;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const label = nick.slice(0, 16);
    const tracePlate = (x: number, y: number, w: number, h: number, c: number) => {
      if (!ctx) return;
      ctx.beginPath();
      ctx.moveTo(x + c, y);
      ctx.lineTo(x + w - c, y);
      ctx.lineTo(x + w, y + c);
      ctx.lineTo(x + w, y + h - c);
      ctx.lineTo(x + w - c, y + h);
      ctx.lineTo(x + c, y + h);
      ctx.lineTo(x, y + h - c);
      ctx.lineTo(x, y + c);
      ctx.closePath();
    };
    const drawPlate = (shimmerPhase: number) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      const px = 14;
      const py = 16;
      const pw = W - 28;
      const ph = H - 32;
      const cham = 14;

      tracePlate(px, py, pw, ph, cham);
      ctx.fillStyle = verified
        ? 'rgba(10, 12, 19, 0.94)'
        : isAlly
          ? 'rgba(8, 22, 36, 0.92)'
          : 'rgba(28, 10, 14, 0.92)';
      ctx.fill();

      const bGrad = ctx.createLinearGradient(px, py, px + pw, py + ph);
      if (verified) {
        bGrad.addColorStop(0, '#f3d27a');
        bGrad.addColorStop(0.5, '#b88324');
        bGrad.addColorStop(1, '#fff0b8');
      } else if (isAlly) {
        bGrad.addColorStop(0, '#7dd3fc');
        bGrad.addColorStop(1, '#0284c7');
      } else {
        bGrad.addColorStop(0, '#fca5a5');
        bGrad.addColorStop(1, '#dc2626');
      }
      tracePlate(px, py, pw, ph, cham);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = bGrad;
      ctx.stroke();

      ctx.font = '800 42px "Plus Jakarta Sans", "Chakra Petch", system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
      const cy = H * 0.5 + 1;
      if (verified) {
        const tw = Math.min(360, ctx.measureText(label).width);
        const badgeR = 23;
        const totalW = tw + badgeR * 2 + 16;
        const startX = (W - totalW) * 0.5;
        drawFreeFireVShield(ctx, startX + badgeR, cy, badgeR, shimmerPhase);
        ctx.textAlign = 'left';
        ctx.strokeText(label, startX + badgeR * 2 + 16, cy, 360);
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(label, startX + badgeR * 2 + 16, cy, 360);
      } else {
        ctx.textAlign = 'center';
        ctx.strokeText(label, W * 0.5, cy, 430);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, W * 0.5, cy, 430);
      }
      ctx.restore();
    };
    drawPlate(0.35);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, this.floatCaps.maxAnisotropy);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.y = 2.58;
    sp.scale.set(verified ? 2.1 : 1.85, 0.46, 1);
    if (verified) {
      let lastTick = -1;
      sp.userData.redrawVerifiedBadge = (timeSec: number) => {
        if (timeSec - lastTick < 0.14) return;
        lastTick = timeSec;
        drawPlate((timeSec * 0.5) % 1);
        tex.needsUpdate = true;
      };
    }
    return sp;
  }

  private sendLocalMultiplayerState(force: boolean): void {
    if (!this.inMatch || !this.player || !this.activeRoomId || !this.mpClient?.isConnected()) return;
    const now = performance.now();
    const p = this.player;
    const isActiveMotion = p.air > 0 || p.veh !== null || Math.abs(p.ux) > 0.05 || Math.abs(p.uz) > 0.05 || this.matchTime - p.ls < 0.4;
    const minIntervalMs = isActiveMotion ? 66 : 150;
    if (!force && now - this.lastMpStateAt < minIntervalMs) return;

    const qx = Math.round(p.x * 100) / 100;
    const qy = Math.round(p.y * 100) / 100;
    const qz = Math.round(p.z * 100) / 100;
    const syncedYaw =
      this.effectiveMode() > 0 && !p.veh && !p.air && !p.ads && this.matchTime - p.ls > 0.34
        ? this.playerBodyYaw
        : p.yaw;
    const qYaw = Math.round(syncedYaw * 1000) / 1000;
    const qPitch = Math.round(p.pitch * 1000) / 1000;
    const qHp = Math.max(0, Math.round(p.hp));
    const qAr = Math.max(0, Math.round(p.ar));
    const vehType = p.veh ? (p.veh.car === 2 ? 'heli' : p.veh.car === 1 ? 'car' : 'moto') : null;
    const silOn = this.playerHasSilencer && this.playerSilencerActive;
    const stateHash = `${qx}|${qy}|${qz}|${qYaw}|${qPitch}|${qHp}|${qAr}|${p.air}|${p.w}|${p.cr}|${vehType || ''}|${silOn ? 1 : 0}|${this.kills}|${this.matchEmoteId || ''}`;
    if (!force && stateHash === this.lastMpStateHash && now - this.lastMpStateForceAt < 500) {
      return;
    }
    this.lastMpStateAt = now;
    this.lastMpStateForceAt = now;
    this.lastMpStateHash = stateHash;

    const lookKey = `${this.loadout.sel}:${this.loadout.hr}:${this.loadout.ou}:${this.loadout.an}:${this.loadout.bn}:${this.loadout.pri}:${this.loadout.ws}:${this.hasElitePass ? 1 : 0}:${this.loadout.vf ? 1 : 0}`;
    const sendLook = force || lookKey !== this.lastMpLookKey;
    if (sendLook) this.lastMpLookKey = lookKey;

    this.mpClient.sendState({
      ...(sendLook ? { nick: p.n } : {}),
      teamId: this.localTeamId,
      ...(sendLook
        ? {
            look: {
              sel: this.loadout.sel,
              hr: this.loadout.hr,
              ou: this.loadout.ou,
              an: this.loadout.an,
              bn: this.loadout.bn,
              pri: this.loadout.pri,
              ws: this.loadout.ws,
              hasElitePass: this.hasElitePass,
              verified: Boolean(this.loadout.vf),
            },
          }
        : {}),
      x: qx,
      y: qy,
      z: qz,
      yaw: qYaw,
      pitch: qPitch,
      hp: qHp,
      armor: qAr,
      alive: p.hp > 0,
      air: p.air,
      w: p.w,
      cr: p.cr,
      vehType,
      silOn,
      kills: this.kills,
      emote: this.matchEmoteId,
    });
  }

  public attachOnlineRoom(room: OnlineMatchRoomInfo): void {
    if (!this.inMatch || !this.player) return;
    const roomChanged = this.activeRoomId !== room.roomId || this.localTeamId !== room.localTeamId;
    this.activeRoomId = room.roomId;
    this.localTeamId = room.localTeamId;
    for (const rp of room.players) {
      this.upsertRemotePlayer(rp);
    }
    if (roomChanged) {
      try {
        this.voice.joinMatch(
          room.roomId,
          this.player.n,
          this.localTeamId,
          this.player.x,
          this.player.y,
          this.player.z,
          this.player.yaw,
        );
      } catch {
        // voice optional
      }
    }
    this.sendLocalMultiplayerState(true);
  }

  public upsertRemotePlayer(rp: RemotePlayerState): void {
    if (!this.inMatch || !this.player) return;
    const isAlly =
      this.localTeamId !== 'solo' &&
      !this.localTeamId.startsWith('solo_') &&
      rp.teamId === this.localTeamId;

    let actor = this.actors.find((a) => a.remoteId === rp.playerId);
    const hasLook = Boolean(rp.look && typeof rp.look === 'object');
    const safeLook = hasLook
      ? rp.look
      : { sel: 0, hr: 1, ou: 0, an: 0, bn: 0, pri: 0, ws: 0 };
    const lookKey = hasLook
      ? `${safeLook.sel}:${safeLook.hr}:${safeLook.ou}:${safeLook.an}:${safeLook.ws}:${Boolean(safeLook.verified)}:${rp.nick || ''}`
      : actor?.remoteLookKey || '0:1:0:0:0:false:';

    if (!actor) {
      // Keep match total capped (4 in 2v2, 8 in 4v4, 50 in BR) by replacing 1 bot (preferring same side in Clash)
      const cap = this.clashActive ? this.clashTeamSize * 2 : TOTAL_MATCH_PLAYERS;
      if (this.actors.length >= cap) {
        let replaceIdx = -1;
        let maxScore = -1;
        for (let i = 0; i < this.actors.length; i++) {
          const cand = this.actors[i];
          if (!cand.bot) continue;
          const sameSide = isAlly ? cand.team === 0 : cand.team !== 0;
          if (this.clashActive && !sameSide) continue;
          const dist = Math.hypot(cand.x - this.player.x, cand.z - this.player.z);
          const score = (cand.hp > 0 ? 1000 : 0) + dist;
          if (score > maxScore) {
            maxScore = score;
            replaceIdx = i;
          }
        }
        if (replaceIdx < 0) {
          replaceIdx = this.actors.findIndex((cand) => cand.bot && (isAlly ? cand.team === 0 : cand.team !== 0));
          if (replaceIdx < 0) replaceIdx = this.actors.findIndex((cand) => cand.bot);
        }
        if (replaceIdx >= 0) {
          const [removed] = this.actors.splice(replaceIdx, 1);
          this.disposeCharacterGroup(removed.g);
          this.scene.remove(removed.g);
        }
      }

      let spawnX = rp.x;
      let spawnY = rp.y;
      let spawnZ = rp.z;
      if (this.clashActive && (rp.air > 0 || rp.y > 40)) {
        const teamSideCount = this.actors.filter((a) => (isAlly ? a.team === 0 : a.team !== 0)).length;
        const arena = this.resolveClashRoundArena(this.clashRound);
        const pts = isAlly ? arena.spawnA : arena.spawnB;
        const pt = pts[teamSideCount % pts.length];
        spawnX = pt[0];
        spawnZ = pt[2];
        spawnY = this.world.surfaceHeight(spawnX, spawnZ, 9999);
      }

      const safeNick = rp.nick || 'Operador';
      const look = resolveLookSummary({ ...safeLook, nick: safeNick });
      const rg = buildCharacter(look);
      rg.position.set(spawnX, spawnY, spawnZ);
      rg.gun.visible = rp.w >= 0;
      if (rp.w >= 0) applyWeaponSkin(rg.gun, rp.w, safeLook.ws);

      const canopy = buildParachuteRig(
        isAlly ? _sharedAllyCanopyMat : getParachuteMaterial(0),
      );
      canopy.visible = !this.clashActive && rp.air === 3;
      rg.add(canopy);

      const nameSprite = this.createRemoteNameplate(safeNick, isAlly, Boolean(safeLook.verified));
      if (isAlly) nameSprite.visible = false;
      rg.add(nameSprite);

      this.scene.add(rg);
      this.dynamicObjs.push(rg);

      actor = {
        g: rg,
        bot: false,
        team: isAlly ? 0 : this.clashActive ? 1 : 900 + Math.floor(Math.random() * 10000),
        friendId: rp.playerId,
        remoteId: rp.playerId,
        remoteTeamId: rp.teamId,
        remoteLookKey: lookKey,
        remoteHasElitePass: Boolean(safeLook.hasElitePass),
        remoteVerified: Boolean(safeLook.verified),
        heroLabel: safeLook.hr ? HEROES[safeLook.hr - 1]?.n || '' : '',
        nameSprite,
        botKills: rp.kills || 0,
        canopy,
        n: safeNick,
        x: spawnX,
        y: spawnY,
        z: spawnZ,
        targetX: spawnX,
        targetY: spawnY,
        targetZ: spawnZ,
        yaw: rp.yaw,
        targetYaw: rp.yaw,
        pitch: rp.pitch,
        hp: rp.alive ? Math.max(1, rp.hp) : 0,
        cd: 0,
        dt: 0,
        vy: 0,
        veh: null,
        zip: null,
        hid: false,
        hh: rp.cr ? 1.4 : 2.1,
        hit: 0,
        w: rp.w,
        am: 0,
        rs: [],
        lo: [-1, -1, -1],
        gr: 0,
        smokeGr: 0,
        med: 0,
        ar: rp.armor,
        ads: 0,
        cr: rp.cr,
        remoteCr: rp.cr,
        remoteAir: rp.air,
        rl: 0,
        hl: 0,
        fh: 0,
        L: false,
        air: rp.air,
        ic: 0,
        icd: 0,
        spd: 1,
        regen: 0,
        ux: 0,
        uz: 0,
        apt: 0,
        fgo: 0,
        ls: -9,
        zb: 0,
        hb: 0,
        pe: 0,
        fs: 0,
        kt: 0,
        ks: 0,
        kt2: 0,
        kick: 0,
        nw: null,
        nd: null,
        nDeathLoot: null,
        nDoor: null,
        backpackLevel: 1,
        dir: 0,
        strafeSign: 1,
        strafeTimer: 1,
        jumpTime: 99,
        landTargetX: 0,
        landTargetZ: 0,
        ammoReserve: emptyAmmoReserve(),
      };
      this.actors.push(actor);
      this.setBanner(`👤 ${rp.nick} entrou na sala online`);
    } else {
      if (rp.nick) actor.n = rp.nick;
      actor.team = isAlly ? 0 : this.clashActive ? 1 : actor.team || 900;
      if (actor.nameSprite) actor.nameSprite.visible = !isAlly;
      const prevTx = actor.targetX ?? actor.x;
      const prevTy = actor.targetY ?? actor.y;
      const prevTz = actor.targetZ ?? actor.z;
      const pktDt =
        actor.netLastAt !== undefined ? Math.max(0.03, Math.min(0.45, this.matchTime - actor.netLastAt)) : 0.08;
      const jumpDist = Math.hypot(rp.x - prevTx, rp.z - prevTz);
      if (jumpDist > 18) {
        actor.netVx = 0;
        actor.netVy = 0;
        actor.netVz = 0;
      } else {
        const rawVx = Math.max(-28, Math.min(28, (rp.x - prevTx) / pktDt));
        const rawVy = Math.max(-35, Math.min(35, (rp.y - prevTy) / pktDt));
        const rawVz = Math.max(-28, Math.min(28, (rp.z - prevTz) / pktDt));
        actor.netVx = (actor.netVx ?? rawVx) * 0.35 + rawVx * 0.65;
        actor.netVy = (actor.netVy ?? rawVy) * 0.35 + rawVy * 0.65;
        actor.netVz = (actor.netVz ?? rawVz) * 0.35 + rawVz * 0.65;
      }
      actor.netInterval = (actor.netInterval ?? pktDt) * 0.7 + pktDt * 0.3;
      actor.netLastAt = this.matchTime;
      actor.targetX = rp.x;
      actor.targetY = rp.y;
      actor.targetZ = rp.z;
      actor.targetYaw = rp.yaw;
      actor.pitch = rp.pitch;
      actor.hp = rp.alive ? Math.max(1, rp.hp) : 0;
      actor.ar = rp.armor;
      actor.remoteAir = this.clashActive ? 0 : rp.air;
      actor.remoteCr = rp.cr;
      actor.hh = rp.cr ? 1.4 : 2.1;
      actor.botKills = rp.kills || 0;
      if (rp.emote !== undefined) {
        if (actor.remoteEmote !== rp.emote) {
          actor.remoteEmote = rp.emote ?? null;
          actor.remoteEmoteTime = 0;
        }
      }
      if (hasLook) {
        actor.remoteHasElitePass = Boolean(safeLook.hasElitePass);
        actor.remoteVerified = Boolean(safeLook.verified);
        actor.heroLabel = safeLook.hr ? HEROES[safeLook.hr - 1]?.n || '' : '';
      }
      if (actor.w !== rp.w || (hasLook && actor.remoteLookKey !== lookKey)) {
        actor.w = rp.w;
        if (hasLook) actor.remoteLookKey = lookKey;
        const cachedWs = hasLook ? safeLook.ws : Number((actor.remoteLookKey || '0:1:0:0:0').split(':')[4]) || 0;
        if (rp.w >= 0) {
          applyWeaponSkin(actor.g.gun, rp.w, cachedWs);
          actor.g.gun.parts.sil.visible = rp.silOn && canWeaponUseSilencer(rp.w);
          actor.g.gun.visible = true;
        } else {
          actor.g.gun.visible = false;
        }
      }
      if (!rp.alive) {
        actor.g.rotation.x = -1.5;
        if (actor.canopy) actor.canopy.visible = false;
      } else {
        actor.g.rotation.x = actor.remoteAir === 2 ? -1.3 : 0;
        actor.g.scale.y = rp.cr ? 0.75 : 1;
      }
    }
  }

  public removeRemotePlayer(playerId: string): void {
    const idx = this.actors.findIndex((a) => a.remoteId === playerId);
    if (idx < 0) return;
    const [removed] = this.actors.splice(idx, 1);
    this.disposeCharacterGroup(removed.g);
    this.scene.remove(removed.g);
  }

  public handleRemoteShoot(ev: MultiplayerShootEvent): void {
    if (!this.inMatch || !this.player) return;
    const shooter = this.actors.find((a) => a.remoteId === ev.playerId);
    if (shooter) shooter.ls = this.matchTime;
    this.spawnTracer(_v3.set(ev.ox, ev.oy, ev.oz), _v4.set(ev.tx, ev.ty, ev.tz));
    this.checkBulletWhiz(ev.ox, ev.oy, ev.oz, ev.tx, ev.ty, ev.tz);
    const spAudio = this.computeSpatialAudio(ev.ox, ev.oz);
    if (spAudio.dist < 250) {
      const distVol = Math.pow(Math.max(0, 1 - spAudio.dist / 250), 1.3) * 0.80;
      if (distVol > 0.015) {
        this.sound.gunshot(ev.weaponIndex, ev.silOn, distVol, spAudio.pan, spAudio.dist);
      }
      if (!ev.silOn && spAudio.dist < 120) {
        this.gunfirePings.push({ x: ev.ox, z: ev.oz, t: 2.0 });
      }
    }
  }

  public handleRemoteDamaged(ev: MultiplayerDamagedEvent): void {
    if (!this.inMatch || !this.player || this.player.hp <= 0) return;
    const prevAr = this.player.ar;
    this.player.hp = Math.max(0, ev.hp);
    this.player.ar = Math.max(0, ev.armor);
    this.haptics.enabled = Boolean(this.loadout.vb);
    if (prevAr > 0 && this.player.ar <= 0.01) {
      this.sound.playArmorBreak();
      this.haptics.armorBreak();
      this.chromaImpulse = Math.min(1, this.chromaImpulse + 0.55);
    }
    this.damageFlash = 0.58;
    this.camShake = Math.min(1, this.camShake + Math.min(0.45, ev.damage * 0.015));
    this.chromaImpulse = Math.min(1, this.chromaImpulse + Math.min(0.7, ev.damage * 0.02));
    this.sound.tone(130, 0.15, 'square', 0.15);
    this.haptics.incomingHit(ev.damage);
    this.callbacks.onDamageNumber({
      id: this.dmgCounter++,
      x: (rnd(-0.14, 0.14) * 0.5 + 0.5) * (this.viewportW || getLogicalViewportSize().width),
      y: 0.62 * (this.viewportH || getLogicalViewportSize().height),
      amount: Math.round(ev.damage),
      isHeadshot: ev.isHeadshot,
      isIncoming: true,
      kind: 'incoming',
      spreadX: rnd(-34, 34),
    });
    const shooter = this.actors.find((a) => a.remoteId === ev.attackerId);
    if (shooter) {
      this.player.lastAttacker = shooter;
      this.damageDirRad = -(Math.atan2(-(shooter.x - this.player.x), -(shooter.z - this.player.z)) - this.player.yaw);
      this.damageDirTimer = 0.7;
    }
  }

  public handleRemoteKill(ev: MultiplayerKillEvent): void {
    if (!this.inMatch || !this.player) return;
    const isMeKiller = ev.killerId === this.mpClient?.playerId;
    const isMeVictim = ev.victimId === this.mpClient?.playerId;
    const killerActor = this.actors.find((a) => a.remoteId === ev.killerId);
    const victimActor = this.actors.find((a) => a.remoteId === ev.victimId);
    if (isMeVictim && killerActor) {
      this.player.lastAttacker = killerActor;
    }

    const killerSkin =
      isMeKiller && this.player.w >= 0 ? WEAPON_SKINS[this.resolvePlayerWeaponSkin(this.player.w)] : undefined;
    const isRoyaleLegendaryKill = Boolean(
      killerSkin?.isRoyaleLegendary ||
        killerSkin?.effectType === 'royale_inferno' ||
        killerSkin?.finish === 'fire',
    );

    this.callbacks.onKillFeed({
      id: this.feedCounter++,
      killer: ev.killerNick,
      victim: ev.victimNick,
      weaponIndex: ev.weaponIndex,
      isMe: isMeKiller,
      isHeadshot: ev.isHeadshot,
      killerElitePass: isMeKiller ? this.hasElitePass : Boolean(killerActor?.remoteHasElitePass),
      victimElitePass: isMeVictim ? this.hasElitePass : Boolean(victimActor?.remoteHasElitePass),
      killerVerified: isMeKiller ? Boolean(this.loadout.vf) : Boolean(killerActor?.remoteVerified),
      victimVerified: isMeVictim ? Boolean(this.loadout.vf) : Boolean(victimActor?.remoteVerified),
      killerGoldenSkull: isRoyaleLegendaryKill,
      killerRoyaleLegendary: Boolean(killerSkin?.isRoyaleLegendary),
      killerSkinName: killerSkin?.n,
    });

    if (isMeKiller) {
      this.kills++;
      this.matchTokens += 150;
      this.killBannerTimer = isRoyaleLegendaryKill ? 2.35 : 1.8;
      this.killBannerGoldenSkull = isRoyaleLegendaryKill;
      this.killBannerSkinName = isRoyaleLegendaryKill ? killerSkin?.n || '' : '';
      this.spectatorsCount = Math.min(8, this.spectatorsCount + 1);
      if (ev.isHeadshot) {
        this.headshots++;
        this.sound.playHeadshotConfirm();
      }
      this.impactPulse = Math.min(1, this.impactPulse + (ev.isHeadshot ? 0.72 : 0.52));
      this.haptics.enabled = Boolean(this.loadout.vb);
      if (ev.isHeadshot) this.haptics.headshot();
      else this.haptics.elimination();
      this.setBanner(`☠ ${ev.victimNick} eliminado · ${this.kills} abate${this.kills > 1 ? 's' : ''}`);
      this.sound.killStinger();
      if (isRoyaleLegendaryKill) {
        this.sound.tone(190, 0.28, 'sawtooth', 0.14);
        this.sound.tone(880, 0.22, 'triangle', 0.12);
      }
    }

    if (isMeVictim) {
      this.player.hp = 0;
    } else {
      const victimActor = this.actors.find((a) => a.remoteId === ev.victimId);
      if (victimActor) {
        victimActor.hp = 0;
        victimActor.g.rotation.x = -1.5;
        victimActor.g.position.y += 0.3;
        if (victimActor.canopy) victimActor.canopy.visible = false;
        this.spawnDeathLootFromActor(victimActor);
        this.particleSystem.spawnEliminationBurst(
          _fxPos.set(victimActor.x, (victimActor.y || 0) + 1.05, victimActor.z),
          ev.isHeadshot,
          this.loadout.particleDensity,
        );
        if (isRoyaleLegendaryKill) {
          this.particleSystem.spawnLegendaryDeathAnimation(
            _fxPos.set(victimActor.x, victimActor.y || 0, victimActor.z),
            victimActor.y || 0,
            killerSkin?.glowColor ?? 0xff6a00,
            this.loadout.particleDensity,
          );
        }
      }
    }
  }

  public handleRemoteIceWall(ev: MultiplayerIceWallEvent): void {
    if (!this.inMatch) return;
    const isX1Style = this.clashActive;
    const wallHeight = 2.55;
    const g = new THREE.BoxGeometry(ev.sx, wallHeight, ev.sz);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        color: isX1Style ? 0x151d2a : 0x9ee7ff,
        transparent: true,
        opacity: isX1Style ? 0.92 : 0.72,
        roughness: isX1Style ? 0.28 : 0.08,
        metalness: isX1Style ? 0.58 : 0.3,
        emissive: isX1Style ? 0x0e4d6c : 0x2a6a8a,
        emissiveIntensity: 0.35,
      }),
    );
    m.castShadow = true;
    m.receiveShadow = true;
    m.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(g),
        new THREE.LineBasicMaterial({ color: isX1Style ? 0x38bdf8 : 0xffffff }),
      ),
    );
    m.position.set(ev.cx, ev.y0 + wallHeight * 0.5, ev.cz);
    this.scene.add(m);
    const b: ColliderBox = Object.assign(
      [ev.cx - ev.sx / 2, ev.cz - ev.sz / 2, ev.cx + ev.sx / 2, ev.cz + ev.sz / 2, ev.y0 + wallHeight] as [
        number,
        number,
        number,
        number,
        number,
      ],
      { ice: true, hp: isX1Style ? 300 : 180, m },
    );
    m.userData = {
      isGlooWall: true,
      hp: b.hp,
      takeDamage: (dmg: number, hitPt?: THREE.Vector3) => this.iceHit(b, dmg, hitPt, true),
    };
    this.world.addDynamicCollider(b);
  }

  public handleRemoteGrenade(ev: MultiplayerGrenadeEvent): void {
    if (!this.inMatch) return;
    const m = new THREE.Mesh(
      _sharedGrenadeGeo,
      ev.kind === 'smoke' ? _sharedSmokeGrenadeMat : _sharedGrenadeMat,
    );
    m.position.set(ev.x, ev.y, ev.z);
    this.scene.add(m);
    this.grenades.push({
      m,
      v: new THREE.Vector3(ev.vx, ev.vy, ev.vz),
      t: 0,
      kind: ev.kind,
    });
  }

  private updateCamera(dt: number): void {
    if (this.spectating) {
      const target = this.getSpectateTarget();
      if (target) {
        target.g.visible = true;
        if (this.killcamReplayTimer > 0) {
          this.killcamReplayTimer = Math.max(0, this.killcamReplayTimer - dt);
          this.killcamOrbitYaw += dt * 0.62;
        }
        const inKillcam = this.killcamReplayTimer > 0;
        const y = inKillcam ? this.killcamOrbitYaw : this.spectateYaw;
        const pch = inKillcam ? -0.14 : this.spectatePitch;
        const camDist = inKillcam ? 3.45 : 4.6;
        const d = _vCamDir.set(-Math.sin(y) * Math.cos(pch), Math.sin(pch), -Math.cos(y) * Math.cos(pch));
        const h = _vCamHead.set(target.x, target.y + (inKillcam ? 1.55 : 1.75), target.z);
        this.camera.position.copy(h).addScaledVector(d, -camDist);
        this.camera.position.y = Math.max(
          this.world.groundHeight(this.camera.position.x, this.camera.position.z) + 0.65,
          this.camera.position.y + (inKillcam ? 0.25 : 0.45),
        );
        this.camera.lookAt(h.x, h.y + (inKillcam ? 0.12 : 0.25), h.z);
      }
      const targetFov = this.killcamReplayTimer > 0 ? 58 : 72;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
        this.camera.updateProjectionMatrix();
      }
      this.viewModel.visible = false;
      return;
    }

    if (this.droneState) {
      const ds = this.droneState;
      const dd = _vCamDir.set(-Math.sin(ds.yaw) * Math.cos(ds.pitch), Math.sin(ds.pitch), -Math.cos(ds.yaw) * Math.cos(ds.pitch));
      // Place optical drone camera slightly ahead & below hull so props never block view
      this.camera.position.set(ds.x + dd.x * 0.45, ds.y - 0.25 + dd.y * 0.2, ds.z + dd.z * 0.45);
      this.camera.lookAt(ds.x + dd.x * 32, ds.y - 0.25 + dd.y * 32, ds.z + dd.z * 32);
      if (Math.abs(this.camera.fov - 78) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 78, 10, dt);
        this.camera.updateProjectionMatrix();
      }
      this.viewModel.visible = false;
      return;
    }

    const p = this.player;
    if (this.clashActive && p.hp <= 0) {
      const aliveAlly = this.actors.find((a) => a.team === 0 && a.hp > 0);
      const watchTarget = aliveAlly || p;
      const h = _vCamHead.set(watchTarget.x, watchTarget.y + 1.8, watchTarget.z);
      this.camera.position.set(h.x - Math.sin(this.matchTime * 0.4) * 5.2, h.y + 3.2, h.z - Math.cos(this.matchTime * 0.4) * 5.2);
      this.camera.lookAt(h.x, h.y, h.z);
      this.viewModel.visible = false;
      return;
    }
    const m = this.effectiveMode();
    const y = p.yaw;
    // Clamp vertical camera pitch cleanly per flight phase (UE5 Transport Plane / Skydive / Parachute / Ground)
    const pch =
      p.air === 1
        ? Math.max(-1.25, Math.min(0.42, p.pitch))
        : p.air === 2
          ? Math.max(-1.05, Math.min(0.45, p.pitch))
          : p.air === 3
            ? Math.max(-0.85, Math.min(0.55, p.pitch))
            : p.pitch;
    const d = _vCamDir.set(-Math.sin(y) * Math.cos(pch), Math.sin(pch), -Math.cos(y) * Math.cos(pch));
    const r = _vCamRight.set(Math.cos(y), 0, -Math.sin(y));
    const headYOffset =
      p.air === 3 ? 2.05 : p.air === 2 ? 1.15 : p.veh ? 1.85 : p.cr ? 1.15 : 1.65;
    const h = _vCamHead.set(p.x, p.y + headYOffset, p.z);

    // Tactical Peek (Left/Right lean) + Sniper Scope Breathing & Hold Breath + Bodycam micro-sway
    if (p.veh || p.air > 0 || p.hp <= 0) {
      this.peekDir = 0;
    }
    const targetPeek = this.peekDir;
    this.peekBlend = THREE.MathUtils.damp(this.peekBlend, targetPeek, 11.5, dt);
    const scopedNow = this.isScoped();
    const wantHoldBreath =
      scopedNow && (Boolean(this.keys.shift) || this.touchHoldBreath) && !this.breathExhausted && this.breathStamina > 0.04;
    if (wantHoldBreath && !this.breathHolding) {
      this.breathHolding = true;
      this.sound.playBreathHold(true);
    } else if (!wantHoldBreath && this.breathHolding) {
      this.breathHolding = false;
      this.sound.playBreathHold(false);
    }
    if (this.breathHolding) {
      this.breathStamina = Math.max(0, this.breathStamina - dt * 0.24);
      if (this.breathStamina <= 0.01) {
        this.breathExhausted = true;
        this.breathHolding = false;
        this.sound.playBreathHold(false);
      }
    } else {
      this.breathStamina = Math.min(1, this.breathStamina + dt * (this.breathExhausted ? 0.19 : 0.28));
      if (this.breathExhausted && this.breathStamina >= 0.42) {
        this.breathExhausted = false;
      }
    }
    if (Math.abs(this.peekBlend) > 0.01 && p.air === 0 && !p.veh) {
      const peekOff = this.peekBlend * 0.56;
      const pkX = h.x + r.x * peekOff;
      const pkY = h.y - Math.abs(this.peekBlend) * 0.07;
      const pkZ = h.z + r.z * peekOff;
      if (!this.world.pointBlocked(pkX, pkY, pkZ, 0.34)) {
        h.set(pkX, pkY, pkZ);
      }
    }
    this.bodycamLandDip = THREE.MathUtils.damp(this.bodycamLandDip, 0, 11, dt);
    const isSprintingOnFoot = Boolean(
      (this.sprintingNow || this.keys.shift || this.joyRun || this.autoSprint) &&
        p.L &&
        !p.cr &&
        !p.ads &&
        !p.veh &&
        p.air === 0 &&
        !p.downed &&
        this.slideTimer <= 0 &&
        this.vaultTimer <= 0,
    );
    const isMovingOnFoot = Boolean(
      p.air === 0 &&
        !p.veh &&
        p.L &&
        !p.ads &&
        !p.downed &&
        this.slideTimer <= 0 &&
        this.vaultTimer <= 0,
    );
    const fpSprintTarget = m === 0 && isSprintingOnFoot ? 1 : 0;
    this.fpSprintWeight = THREE.MathUtils.damp(this.fpSprintWeight, fpSprintTarget, 8.5, dt);
    this.fpWalkWeight = THREE.MathUtils.damp(this.fpWalkWeight, isMovingOnFoot ? 1 : 0, 9.0, dt);

    if (this.fpWalkWeight > 0.005 || this.fpSprintWeight > 0.005) {
      const cadence = THREE.MathUtils.lerp(5.0, 7.1, this.fpSprintWeight);
      this.fpBobPhase = (this.fpBobPhase + dt * cadence) % (Math.PI * 200);
    }

    const vertAmp =
      m === 0
        ? THREE.MathUtils.lerp(0.02, 0.064, this.fpSprintWeight) * this.fpWalkWeight
        : (isSprintingOnFoot ? 0.036 : 0.016) * this.fpWalkWeight;
    const targetBobY = Math.sin(this.fpBobPhase * 2) * vertAmp;
    const targetBobX = m === 0 ? Math.cos(this.fpBobPhase) * 0.044 * this.fpSprintWeight : 0;

    this.fpBobOffsetY = THREE.MathUtils.damp(this.fpBobOffsetY, targetBobY, 14, dt);
    this.fpBobOffsetX = THREE.MathUtils.damp(this.fpBobOffsetX, targetBobX, 14, dt);

    if (p.air === 0 && !p.veh) {
      h.y += this.fpBobOffsetY - this.bodycamLandDip;
      if (m === 0 && Math.abs(this.fpBobOffsetX) > 0.0002) {
        h.x += r.x * this.fpBobOffsetX;
        h.z += r.z * this.fpBobOffsetX;
      }
    }

    if (p.air === 1) {
      // Distant panoramic chase camera showing the ENTIRE 38m UE5 transport aircraft (wings, 4 engines, tail & ramp) + island below
      const planeDist = -62.0;
      const planeLift = 14.0;
      this.camera.position.copy(h).addScaledVector(d, planeDist);
      this.camera.position.y += planeLift;
    } else if (p.air === 2) {
      // Free Fire Skydive chase camera: crisp close behind-and-above framing showing hero arch + drop zone below
      this.camera.position.copy(h).addScaledVector(d, -5.4);
      this.camera.position.y += 1.65;
    } else if (p.air === 3) {
      // Free Fire Parachute chase camera: frames hanging hero cleanly below the 7-cell canopy & shroud cords
      this.camera.position.copy(h).addScaledVector(d, -6.5);
      this.camera.position.y += 0.85;
    } else if (m === 0) {
      this.camera.position.copy(h);
    } else if (m === 1) {
      this.camera.position.copy(h).addScaledVector(d, -3.2).addScaledVector(r, 0.9);
      this.camera.position.y += 0.3;
    } else {
      this.vehicleLeanBlend = THREE.MathUtils.damp(this.vehicleLeanBlend, this.vehicleLeanOut && p.veh ? 1 : 0, 10, dt);
      const leanSide = this.vehicleLeanBlend * 1.85;
      const chaseBack = THREE.MathUtils.lerp(-7.2, -3.8, this.vehicleLeanBlend);
      const chaseLift = THREE.MathUtils.lerp(1.6, 0.85, this.vehicleLeanBlend);
      this.camera.position.copy(h).addScaledVector(d, chaseBack).addScaledVector(r, leanSide);
      this.camera.position.y += chaseLift;
    }

    if (m > 0 && p.air !== 1) {
      const dv = _vCamDv.copy(this.camera.position).sub(h);
      const ln = dv.length();
      dv.normalize();
      let t = ln;
      const pad = 0.65;
      for (let i = 0.22; i < ln; i += 0.30) {
        const px = h.x + dv.x * i;
        const py = h.y + dv.y * i;
        const pz = h.z + dv.z * i;
        if (this.prematchActive && this.spawnIsland) {
          if (py < this.spawnIsland.surfaceHeight(px, pz) + 0.35) {
            t = Math.max(0, i - 0.32);
            break;
          }
        } else if (
          py < this.world.groundHeight(px, pz) + 0.35 ||
          this.world.pointBlocked(px, py, pz, pad)
        ) {
          t = Math.max(0, i - 0.32);
          break;
        }
      }
      this.camera.position.copy(h).addScaledVector(dv, t);
      const cx = this.camera.position.x;
      const cy = this.camera.position.y;
      const cz = this.camera.position.z;
      if (!this.prematchActive && this.world.pointBlocked(cx, cy, cz, 0.38)) {
        this.camera.position.copy(h);
      }
    }

    if (p.air !== 1) {
      const camFloorY =
        this.prematchActive && this.spawnIsland
          ? this.spawnIsland.surfaceHeight(this.camera.position.x, this.camera.position.z)
          : this.world.surfaceHeight(this.camera.position.x, this.camera.position.z, p.y + 1.4);
      this.camera.position.y = Math.max(camFloorY + 0.45, this.camera.position.y);
      const camDist = this.camera.position.distanceTo(h);
      p.g.visible = m > 0 && camDist > 0.92;
    }
    this.camShake = Math.max(0, this.camShake - dt * 3.1);
    this.chromaImpulse = Math.max(0, this.chromaImpulse - dt * 2.35);
    const traumaSq = this.camShake * this.camShake;
    const shakeX = traumaSq > 0.0005 ? Math.sin(this.matchTime * 61.3) * traumaSq * 0.42 : 0;
    const shakeY = traumaSq > 0.0005 ? Math.cos(this.matchTime * 73.7) * traumaSq * 0.36 : 0;

    // Scoped breathing sway (stabilizes ~88% while holding breath; heavier when exhausted)
    const breathAmp = scopedNow
      ? this.breathHolding
        ? 0.022
        : this.breathExhausted
          ? 0.28
          : p.cr
            ? 0.095
            : 0.165
      : 0;
    const swayLookX = breathAmp > 0 ? Math.sin(this.matchTime * (this.breathExhausted ? 3.2 : 1.35)) * breathAmp : 0;
    const swayLookY = breathAmp > 0 ? Math.cos(this.matchTime * (this.breathExhausted ? 4.4 : 2.15)) * breathAmp * 0.85 : 0;

    if (p.air === 1) {
      // Center the entire UE5 transport aircraft cleanly in the distant frame while keeping the island panorama visible below
      this.camera.lookAt(
        h.x + d.x * 16,
        h.y - 2.2 + d.y * 16,
        h.z + d.z * 16,
      );
    } else if (p.air === 2) {
      this.camera.lookAt(
        h.x + d.x * 26 + shakeX,
        h.y - 0.55 + d.y * 26 + shakeY,
        h.z + d.z * 26 + shakeX,
      );
    } else if (p.air === 3) {
      this.camera.lookAt(
        h.x + d.x * 28 + shakeX,
        h.y + 0.15 + d.y * 28 + shakeY,
        h.z + d.z * 28 + shakeX,
      );
    } else {
      const o = m === 1 ? 0.9 : 0;
      const fpSprintLookX = m === 0 && this.fpSprintWeight > 0.005 ? Math.cos(this.fpBobPhase) * 0.16 * this.fpSprintWeight : 0;
      const fpSprintLookY = m === 0 && this.fpSprintWeight > 0.005 ? Math.sin(this.fpBobPhase * 2 - 0.55) * 0.28 * this.fpSprintWeight : 0;
      this.camera.lookAt(
        h.x + d.x * 30 + r.x * (o + shakeX + swayLookX + fpSprintLookX),
        h.y + d.y * 30 + shakeY + swayLookY + fpSprintLookY,
        h.z + d.z * 30 + r.z * (o + shakeX + swayLookX + fpSprintLookX),
      );
    }
    const strafeVel = p.air === 0 && !p.veh ? this.playerVelX * r.x + this.playerVelZ * r.z : 0;
    const fpSprintRoll = m === 0 && this.fpSprintWeight > 0.005 ? Math.cos(this.fpBobPhase) * 0.022 * this.fpSprintWeight : 0;
    const slideIntensity = this.slideTimer > 0 ? Math.min(1, this.slideTimer / 0.42) : 0;
    const slideCamRoll = slideIntensity > 0 ? -0.056 * slideIntensity : 0;
    const targetBodyRoll =
      -this.peekBlend * 0.135 - Math.max(-0.026, Math.min(0.026, strafeVel * 0.0028)) + fpSprintRoll + slideCamRoll;
    this.bodycamRoll = THREE.MathUtils.damp(this.bodycamRoll, targetBodyRoll, 11, dt);
    if (Math.abs(this.bodycamRoll) > 0.0004 || traumaSq > 0.0005) {
      this.camera.rotation.z +=
        this.bodycamRoll + (traumaSq > 0.0005 ? Math.sin(this.matchTime * 53.1) * traumaSq * 0.032 : 0);
    }

    const isSprinting = isSprintingOnFoot;
    const holoScale = HOLO_SCOPES[this.playerScopeVariant]?.fovScale ?? 1.0;
    const isFastDiveFov = p.air === 2 && this.playerAirSteerZ < -0.25;
    const tf =
      p.ads && !p.veh && p.w >= 0
        ? this.playerScopeVariant === 5 && canWeaponUseScope(p.w)
          ? 12
          : this.playerScopeVariant === 4 && canWeaponUseScope(p.w)
            ? 22
            : this.loadout.sc > 0 && canWeaponUseScope(p.w)
              ? 2 * Math.atan(Math.tan(0.6109) / [1, 4, 8][this.loadout.sc]) * 57.3
              : WEAPONS[p.w].zoom * holoScale
        : p.air === 1
          ? 74
          : p.air === 2
            ? isFastDiveFov
              ? 84
              : 78
            : p.air === 3
              ? 74
              : p.veh && Math.abs(p.veh.sp) > 12
                ? 75 + Math.min(7, (Math.abs(p.veh.sp) - 12) * 0.25)
                : slideIntensity > 0.02
                  ? 70 + slideIntensity * 8.2
                  : isSprinting
                    ? 74.8
                    : 70;

    const targetNear =
      p.air && this.camera.position.y > 22
        ? 2.4
        : p.air
          ? 0.75
          : m === 0
            ? 0.22
            : 0.42;
    let projDirty = false;
    if (Math.abs(this.camera.near - targetNear) > 0.04) {
      this.camera.near = targetNear;
      projDirty = true;
    }
    if (Math.abs(this.camera.fov - tf) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, tf, 11, dt);
      projDirty = true;
    }
    if (projDirty) {
      this.camera.updateProjectionMatrix();
    }

    // Update 3rd-person firearm recoil snap on character model (GLB gunSocket sits at local origin)
    if (p.g?.gun && p.w >= 0) {
      p.g.gun.rotation.x = p.kick * 0.14 + this.weaponController.recoilRotation.x * 0.65;
      p.g.gun.rotation.z = this.weaponController.recoilRotation.z * 0.8;
      p.g.gun.position.z = p.g.glbController
        ? p.kick * 0.045 + this.weaponController.recoilOffset.z * 0.45
        : -0.45 + p.kick * 0.036 + this.weaponController.recoilOffset.z * 0.35;
    }

    // RealisticWeaponController 1st-Person ViewModel Animation (ADS, Idle Sway, Look Sway, Walk/Sprint Bob & Cant, Recoil Spring, Reload, Inspect & Draw)
    const vmOn = this.inMatch && m === 0 && !p.air && !p.veh && p.hp > 0 && p.w >= 0 && !this.isScoped();
    this.viewModel.visible = vmOn;
    if (vmOn) {
      const silOnVm = this.playerHasSilencer && this.playerSilencerActive && canWeaponUseSilencer(p.w);
      const activeWsVm = this.resolvePlayerWeaponSkin(p.w);
      const vmKey = `${p.w}:${activeWsVm}:${this.playerScopeVariant}:${this.playerStockLevel}:${this.playerMagLevel}:${silOnVm}`;
      const vmRec = this.viewModel as ViewModelGroup & { _attKey?: string };
      if (this.viewModel._w !== p.w || vmRec._attKey !== vmKey) {
        this.viewModel._w = p.w;
        vmRec._attKey = vmKey;
        applyWeaponSkin(this.viewModel.gun, p.w, activeWsVm);
        setGunAttachments(this.viewModel.gun, p.w, {
          scopeVariant: this.playerScopeVariant,
          stockLevel: this.playerStockLevel,
          magLevel: this.playerMagLevel,
          silencer: silOnVm,
        });
      }
      const vmEvoLevel = Math.min(7, 1 + Math.floor(this.kills * 1.2));
      updateWeaponGlow(this.viewModel.gun, this.matchTime, activeWsVm, vmEvoLevel);
      p.kick = Math.max(0, p.kick - dt * 8);

      // Angular velocity sway lag (damped inertia when turning camera)
      let dYaw = p.yaw - this.vmPrevYaw;
      if (dYaw > Math.PI) dYaw -= Math.PI * 2;
      if (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const dPitch = p.pitch - this.vmPrevPitch;
      this.vmPrevYaw = p.yaw;
      this.vmPrevPitch = p.pitch;

      const reloadProgress =
        p.rl > 0 && p.w >= 0 ? Math.min(1, Math.max(0, 1 - p.rl / this.getEffectiveReloadTime(p.w))) : 0;
      const airOffset =
        p.y > this.world.surfaceHeight(p.x, p.z, p.y) + 0.14
          ? Math.max(-0.06, Math.min(0.06, -p.vy * 0.006))
          : 0;

      if (this.viewModel.gun.parts.laserBeam) {
        const showLaser =
          Boolean(this.viewModel.gun.parts.peqBox?.visible) &&
          reloadProgress <= 0.01 &&
          !isSprintingOnFoot &&
          slideIntensity < 0.1;
        this.viewModel.gun.parts.laserBeam.visible = showLaser;
      }

      this.weaponController.isAiming = Boolean(p.ads);
      this.weaponController.isMoving = Boolean(p.L);
      this.weaponController.isSprinting = isSprintingOnFoot;
      this.weaponController.update(dt, {
        dYaw,
        dPitch,
        reloadProgress,
        sliding: slideIntensity,
        crouching: Boolean(p.cr),
        boltKick: p.kick,
        airOffset,
        landDip: (p.landSquash || 0) * 0.17,
        lootDip: (p.lootAnim || 0) * 0.23,
        equipDrop: (p.equipAnim || 0) * 0.38,
      });
    } else {
      if (this.viewModel.gun.parts.laserBeam) {
        this.viewModel.gun.parts.laserBeam.visible = false;
      }
      // Keep recoil recovery decaying smoothly even in 3rd-person view
      this.weaponController.isAiming = Boolean(p.ads);
      this.weaponController.isMoving = Boolean(p.L);
      this.weaponController.isSprinting = isSprintingOnFoot;
      this.weaponController.update(dt);
      this.vmPrevYaw = p.yaw;
      this.vmPrevPitch = p.pitch;
    }
  }

  private setCodmMedal(title: string, sub: string, accent: 'gold' | 'crimson' | 'cyan'): void {
    this.codmMedal = { title, sub, accent, id: this.codmMedalSeq++ };
    this.codmMedalTimer = 2.15;
  }

  private triggerCodmKillMedal(isHeadshot: boolean): void {
    this.codmMultiKillCount = this.codmMultiKillWindow > 0 ? this.codmMultiKillCount + 1 : 1;
    this.codmMultiKillWindow = 4.8;
    if (this.codmMultiKillCount >= 4) {
      this.setCodmMedal('IMPLACÁVEL', `${this.codmMultiKillCount}X SEQUÊNCIA LETAL`, 'crimson');
    } else if (this.codmMultiKillCount === 3) {
      this.setCodmMedal('TRIPLO ABATE', 'DOMÍNIO TÁTICO +300', 'crimson');
    } else if (this.codmMultiKillCount === 2) {
      this.setCodmMedal('DUPLO ABATE', 'ELIMINAÇÃO DUPLA +200', 'gold');
    } else if (isHeadshot) {
      this.setCodmMedal('TIRO NA CABEÇA', 'PRECISÃO CIRÚRGICA +150', 'gold');
    } else {
      this.setCodmMedal('ELIMINAÇÃO', 'ALVO NEUTRALIZADO +100', 'crimson');
    }
  }

  private isConcealedBySmoke(x: number, z: number): boolean {
    for (let i = 0; i < this.smokeClouds.length; i++) {
      const sc = this.smokeClouds[i];
      const dx = x - sc.x;
      const dz = z - sc.z;
      if (dx * dx + dz * dz <= sc.radius * sc.radius) return true;
    }
    return false;
  }

  private buildStaticMinimapCanvas(): void {
    const cs = 768;
    const canvas = document.createElement('canvas');
    canvas.width = cs;
    canvas.height = cs;
    const mc = canvas.getContext('2d');
    if (!mc) return;

    const half = this.world.halfSize;
    const fullSpan = 2 * half + 60;
    const k0 = cs / fullSpan;
    const X = (x: number) => (x + half + 30) * k0;
    const Y = (z: number) => (z + half + 30) * k0;
    const clash = isClashMapId(this.world.mapId);
    const margin = clash ? 2 : 20;

    // 1. Bathymetric deep ocean backdrop (organic archipelago raster for A Ilha, turquoise for Ilha Tropical, azure for Novo Recomeço)
    const isAIlhaMap = this.world.mapId === 'a_ilha' && Boolean(this.world.aIlhaData);
    const isTropicalMap = this.world.mapId === 'ilha_tropical';
    const isNovoRecomecoMap = this.world.mapId === 'novo_recomeco';
    const seaGrad = mc.createRadialGradient(cs * 0.5, cs * 0.5, cs * 0.25, cs * 0.5, cs * 0.5, cs * 0.72);
    if (isAIlhaMap) {
      seaGrad.addColorStop(0, '#1397c4');
      seaGrad.addColorStop(0.62, '#0a6c96');
      seaGrad.addColorStop(1, '#063d5e');
    } else if (isTropicalMap) {
      seaGrad.addColorStop(0, '#1ab4cf');
      seaGrad.addColorStop(0.65, '#0f86a8');
      seaGrad.addColorStop(1, '#085273');
    } else if (isNovoRecomecoMap) {
      seaGrad.addColorStop(0, '#1893c4');
      seaGrad.addColorStop(0.65, '#0d6896');
      seaGrad.addColorStop(1, '#074166');
    } else {
      seaGrad.addColorStop(0, '#1e6aa8');
      seaGrad.addColorStop(0.65, '#134e84');
      seaGrad.addColorStop(1, '#0b325c');
    }
    mc.fillStyle = seaGrad;
    mc.fillRect(0, 0, cs, cs);

    if (isAIlhaMap && this.world.aIlhaData) {
      // Photorealistic Organic Archipelago Heightfield + Coastal Shallows + Satellite Island + Hillshade
      const aData = this.world.aIlhaData;
      const rw = 200;
      const rh = 200;
      const rCanvas = document.createElement('canvas');
      rCanvas.width = rw;
      rCanvas.height = rh;
      const rCtx = rCanvas.getContext('2d');
      if (rCtx) {
        const img = rCtx.createImageData(rw, rh);
        const buf = img.data;
        const wl = aData.waterLevel;
        for (let py = 0; py < rh; py++) {
          const wz = (py / (rh - 1)) * fullSpan - half - 30;
          for (let px = 0; px < rw; px++) {
            const wx = (px / (rw - 1)) * fullSpan - half - 30;
            const idx4 = (py * rw + px) * 4;
            const h = aData.groundHeight(wx, wz);
            if (h < wl - 0.05) {
              // Ocean bathymetry (turquoise coastal shallows -> deep ocean blue)
              const shallow = Math.max(0, Math.min(1, (h - (wl - 2.6)) / 2.55));
              const foam = h > wl - 0.28 ? 1 : 0;
              if (foam) {
                buf[idx4] = 136;
                buf[idx4 + 1] = 224;
                buf[idx4 + 2] = 236;
                buf[idx4 + 3] = 210;
              } else {
                buf[idx4] = Math.round(9 + shallow * 38);
                buf[idx4 + 1] = Math.round(78 + shallow * 118);
                buf[idx4 + 2] = Math.round(122 + shallow * 98);
                buf[idx4 + 3] = Math.round(shallow * 215);
              }
            } else {
              // Directional topographic hillshade
              const hx2 = aData.groundHeight(wx + 5, wz);
              const hz2 = aData.groundHeight(wx, wz + 5);
              const shade = Math.max(0.76, Math.min(1.18, 1.0 - (hx2 - h) * 0.045 - (hz2 - h) * 0.045));
              const m = aData.getMoisture(wx, wz);
              let r = 82;
              let g = 142;
              let b = 68;
              if (h < wl + 1.25) {
                // Golden sandy beach perimeter
                r = 228;
                g = 207;
                b = 146;
              } else if (h > 15.5) {
                // Rocky highland ridge / mountain summit
                r = 134;
                g = 138;
                b = 128;
              } else if (h > 9.5) {
                // Mountain slopes & dense pine highland
                r = 64;
                g = 108;
                b = 58;
              } else {
                // Coastal emerald forest (serra moisture) vs sunny meadow (cidade/porto)
                r = Math.round(94 - m * 40);
                g = Math.round(150 - m * 24);
                b = Math.round(72 - m * 16);
              }
              buf[idx4] = Math.min(255, Math.round(r * shade));
              buf[idx4 + 1] = Math.min(255, Math.round(g * shade));
              buf[idx4 + 2] = Math.min(255, Math.round(b * shade));
              buf[idx4 + 3] = 255;
            }
          }
        }
        rCtx.putImageData(img, 0, 0);
        mc.save();
        mc.imageSmoothingEnabled = true;
        mc.drawImage(rCanvas, 0, 0, cs, cs);
        mc.restore();
      }

      // Draw all 6 Wooden Coastal Piers clearly on the minimap
      mc.save();
      mc.lineCap = 'round';
      for (const p of aData.piers) {
        const x1 = X(p.wx);
        const y1 = Y(p.wz);
        const x2 = X(p.wx + Math.cos(p.angle) * p.length);
        const y2 = Y(p.wz + Math.sin(p.angle) * p.length);
        mc.strokeStyle = 'rgba(20, 14, 8, 0.55)';
        mc.lineWidth = Math.max(4, 7.2 * k0);
        mc.beginPath();
        mc.moveTo(x1, y1);
        mc.lineTo(x2, y2);
        mc.stroke();
        mc.strokeStyle = '#c89b63';
        mc.lineWidth = Math.max(2.4, 5.2 * k0);
        mc.beginPath();
        mc.moveTo(x1, y1);
        mc.lineTo(x2, y2);
        mc.stroke();
      }

      // Draw the Grand Suspension Bridge (Main Island <-> Parte 4 · Ilha da Ponte)
      if (aData.mainBridge) {
        const mb = aData.mainBridge;
        const a0 = mb.nodes[mb.startIdx];
        const b0 = mb.nodes[mb.endIdx];
        mc.strokeStyle = 'rgba(15, 23, 42, 0.72)';
        mc.lineWidth = Math.max(6, (mb.width + 4) * k0);
        mc.beginPath();
        mc.moveTo(X(a0.x), Y(a0.z));
        mc.lineTo(X(b0.x), Y(b0.z));
        mc.stroke();
        mc.strokeStyle = '#e2e8f0';
        mc.lineWidth = Math.max(3.6, mb.width * k0);
        mc.beginPath();
        mc.moveTo(X(a0.x), Y(a0.z));
        mc.lineTo(X(b0.x), Y(b0.z));
        mc.stroke();
        // Twin pylon markers
        for (const pi of [mb.pylon1Idx, mb.pylon2Idx]) {
          const pn = mb.nodes[pi];
          mc.fillStyle = '#f97316';
          mc.beginPath();
          mc.arc(X(pn.x), Y(pn.z), Math.max(3, 5.5 * k0), 0, Math.PI * 2);
          mc.fill();
        }
      }
      mc.restore();
    } else {
      // Subtle coastal surf wave rings around island
      const ix = X(-half + margin);
      const iy = Y(-half + margin);
      const iw = (2 * half - margin * 2) * k0;
      const ih = (2 * half - margin * 2) * k0;
      mc.fillStyle = isTropicalMap ? '#42cce0' : isNovoRecomecoMap ? '#38b2d8' : '#3b8fc2';
      mc.fillRect(ix - 18, iy - 18, iw + 36, ih + 36);
      mc.fillStyle = isTropicalMap ? '#8ae5ee' : isNovoRecomecoMap ? '#7fd6ec' : '#6ec2de';
      mc.fillRect(ix - 9, iy - 9, iw + 18, ih + 18);

      // 2. Sandy shoreline perimeter
      mc.fillStyle = isTropicalMap || isNovoRecomecoMap ? '#ead59d' : '#d7bf86';
      mc.fillRect(ix - 5, iy - 5, iw + 10, ih + 10);

      // 3. Multi-tone biome terrain interior (tropical meadow + tactical soil variations)
      const landGrad = mc.createLinearGradient(ix, iy, ix + iw, iy + ih);
      if (this.world.mapId === 'cs_favela') {
        landGrad.addColorStop(0, '#9d825d');
        landGrad.addColorStop(0.5, '#86704e');
        landGrad.addColorStop(1, '#6f6548');
      } else if (this.world.mapId === 'cs_cidade') {
        landGrad.addColorStop(0, '#626d66');
        landGrad.addColorStop(0.5, '#59665e');
        landGrad.addColorStop(1, '#4f5d56');
      } else if (this.world.mapId === 'cs_floresta') {
        landGrad.addColorStop(0, '#3e6e39');
        landGrad.addColorStop(0.5, '#2f5c2f');
        landGrad.addColorStop(1, '#396736');
      } else if (isTropicalMap) {
        landGrad.addColorStop(0, '#448238');
        landGrad.addColorStop(0.5, '#559642');
        landGrad.addColorStop(1, '#66a34a');
      } else if (isNovoRecomecoMap) {
        landGrad.addColorStop(0, '#4a8539');
        landGrad.addColorStop(0.5, '#558f41');
        landGrad.addColorStop(1, '#639b48');
      } else {
        landGrad.addColorStop(0, '#5c9347');
        landGrad.addColorStop(0.5, '#4d823e');
        landGrad.addColorStop(1, '#65964a');
      }
      mc.fillStyle = landGrad;
      mc.fillRect(ix, iy, iw, ih);

      // Organic satellite micro-grain & scrubland patches (deterministic PRNG)
      const patCanvas = document.createElement('canvas');
      patCanvas.width = 96;
      patCanvas.height = 96;
      const pc = patCanvas.getContext('2d');
      if (pc) {
        let seed = 1337 + this.world.mapId.length * 97;
        const rnd = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        for (let i = 0; i < 240; i++) {
          const px = rnd() * 96;
          const py = rnd() * 96;
          const r = 0.8 + rnd() * 2.2;
          pc.fillStyle = rnd() > 0.5 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(12, 26, 14, 0.08)';
          pc.beginPath();
          pc.arc(px, py, r, 0, Math.PI * 2);
          pc.fill();
        }
        const grain = mc.createPattern(patCanvas, 'repeat');
        if (grain) {
          mc.fillStyle = grain;
          mc.fillRect(ix, iy, iw, ih);
        }
      }
    }

    // Northern mountain range ridge shading on Ilha Tropical minimap
    if (isTropicalMap) {
      const mtSpots: [number, number, number][] = [
        [0, -545, 78],
        [-165, -530, 72],
        [175, -528, 74],
        [-335, -510, 66],
        [340, -508, 68],
        [-495, -475, 58],
        [500, -470, 60],
      ];
      for (const [mx, mz, mr] of mtSpots) {
        const rx = X(mx);
        const rz = Y(mz);
        const rad = mr * k0;
        const mg = mc.createRadialGradient(rx - rad * 0.15, rz - rad * 0.15, 0, rx, rz, rad);
        mg.addColorStop(0, '#96a88c');
        mg.addColorStop(0.42, '#496e42');
        mg.addColorStop(0.82, '#2d5731');
        mg.addColorStop(1, 'rgba(45, 87, 49, 0)');
        mc.fillStyle = mg;
        mc.beginPath();
        mc.arc(rx, rz, rad, 0, Math.PI * 2);
        mc.fill();
      }
    }

    // Topographic soil & plateau shading rings
    for (const h of this.world.hills) {
      const hx = X(h[0]);
      const hz = Y(h[1]);
      const hr = h[2] * k0;
      const g = mc.createRadialGradient(hx, hz, 0, hx, hz, hr);
      g.addColorStop(0, 'rgba(182, 166, 114, 0.78)');
      g.addColorStop(0.52, 'rgba(130, 152, 82, 0.45)');
      g.addColorStop(0.88, 'rgba(84, 126, 62, 0.25)');
      g.addColorStop(1, 'rgba(77, 130, 62, 0)');
      mc.fillStyle = g;
      mc.beginPath();
      mc.arc(hx, hz, hr, 0, Math.PI * 2);
      mc.fill();

      mc.strokeStyle = 'rgba(24, 38, 22, 0.14)';
      mc.lineWidth = 1;
      for (const frac of [0.42, 0.72]) {
        mc.beginPath();
        mc.arc(hx, hz, hr * frac, 0, Math.PI * 2);
        mc.stroke();
      }
    }

    // 4. Inland lakes with sandy rim, shallow aqua ring, and deep center
    for (const lake of this.world.lakes) {
      mc.save();
      mc.translate(X(lake.x), Y(lake.z));
      mc.rotate(-lake.rot);
      mc.fillStyle = '#c8b37c';
      mc.beginPath();
      mc.ellipse(0, 0, (lake.rx + 4.5) * k0, (lake.rz + 4.5) * k0, 0, 0, Math.PI * 2);
      mc.fill();
      const lg = mc.createRadialGradient(0, 0, 0, 0, 0, Math.max(lake.rx, lake.rz) * k0);
      lg.addColorStop(0, '#074e66');
      lg.addColorStop(0.65, '#0e7894');
      lg.addColorStop(1, '#31a1b8');
      mc.fillStyle = lg;
      mc.beginPath();
      mc.ellipse(0, 0, lake.rx * k0, lake.rz * k0, 0, 0, Math.PI * 2);
      mc.fill();
      mc.restore();
    }

    // 4b. Wide Crystalline River cutting through the center of Ilha Tropical
    if (this.world.riverPath && this.world.riverPath.length >= 2) {
      mc.save();
      mc.lineCap = 'round';
      mc.lineJoin = 'round';
      const drawRiverStroke = (pad: number, color: string) => {
        mc.strokeStyle = color;
        for (let i = 0; i < this.world.riverPath!.length - 1; i++) {
          const a = this.world.riverPath![i];
          const b = this.world.riverPath![i + 1];
          mc.lineWidth = Math.max(3, (a.w + pad) * k0);
          mc.beginPath();
          mc.moveTo(X(a.x), Y(a.z));
          mc.lineTo(X(b.x), Y(b.z));
          mc.stroke();
        }
      };
      drawRiverStroke(14, '#e2ca90');  // sandy riverbanks
      drawRiverStroke(2, '#34c6db');   // shallow turquoise water edge
      drawRiverStroke(-10, '#1397b5'); // deep crystal river center
      mc.restore();
    }

    // 5. Realistic round foliage tree canopies with sun drop shadows
    const treeR = Math.max(2.6, 3.6 * k0);
    mc.fillStyle = 'rgba(10, 22, 12, 0.34)';
    for (const a of this.world.treePositions) {
      mc.beginPath();
      mc.arc(X(a[0]) + 1.6, Y(a[2]) + 1.8, treeR, 0, Math.PI * 2);
      mc.fill();
    }
    mc.fillStyle = '#255a2b';
    for (const a of this.world.treePositions) {
      mc.beginPath();
      mc.arc(X(a[0]), Y(a[2]), treeR, 0, Math.PI * 2);
      mc.fill();
    }
    mc.fillStyle = '#3f843a';
    for (const a of this.world.treePositions) {
      mc.beginPath();
      mc.arc(X(a[0]) - treeR * 0.2, Y(a[2]) - treeR * 0.22, treeR * 0.58, 0, Math.PI * 2);
      mc.fill();
    }

    // 6. Roads & Bridges (warm dirt roads on Ilha Tropical, curbed asphalt avenues on Bermuda)
    mc.lineCap = 'round';
    mc.lineJoin = 'round';
    const roadPasses: [number, string][] = isTropicalMap
      ? [
          [13.0, '#d2b27c'],
          [9.8, '#b4874e'],
          [6.8, '#9f723c'],
        ]
      : [
          [14.2, '#6c685e'],
          [10.4, '#272d35'],
          [8.2, '#3d4550'],
        ];
    for (const pass of roadPasses) {
      mc.strokeStyle = pass[1];
      mc.lineWidth = Math.max(2.2, pass[0] * k0);
      for (const seg of this.world.roadSegments) {
        mc.beginPath();
        mc.moveTo(X(seg.x1), Y(seg.z1));
        mc.lineTo(X(seg.x2), Y(seg.z2));
        mc.stroke();
      }
    }
    // Highlight elevated bridge decks & steel trusses
    mc.strokeStyle = '#94a3b8';
    mc.lineWidth = Math.max(3.0, 12.2 * k0);
    for (const seg of this.world.roadSegments) {
      if (!seg.bridge) continue;
      mc.beginPath();
      mc.moveTo(X(seg.x1), Y(seg.z1));
      mc.lineTo(X(seg.x2), Y(seg.z2));
      mc.stroke();
    }
    mc.strokeStyle = '#334155';
    mc.lineWidth = Math.max(2.2, 8.8 * k0);
    for (const seg of this.world.roadSegments) {
      if (!seg.bridge) continue;
      mc.beginPath();
      mc.moveTo(X(seg.x1), Y(seg.z1));
      mc.lineTo(X(seg.x2), Y(seg.z2));
      mc.stroke();
    }
    mc.save();
    mc.strokeStyle = 'rgba(241, 245, 249, 0.58)';
    mc.lineWidth = Math.max(0.8, 0.9 * k0);
    mc.setLineDash([5, 6]);
    for (const seg of this.world.roadSegments) {
      mc.beginPath();
      mc.moveTo(X(seg.x1), Y(seg.z1));
      mc.lineTo(X(seg.x2), Y(seg.z2));
      mc.stroke();
    }
    mc.restore();

    // Coastal wooden piers on Bermuda (A Ilha renders its 6 real coastal piers & 3-story pier villas above)
    if (!clash && !isAIlhaMap) {
      mc.fillStyle = '#8b6b4a';
      const pierDefs: [number, number, boolean][] = [
        [110, -half + 10, true],
        [-225, half - 10, true],
        [-half + 10, 215, false],
        [half - 10, 225, false],
      ];
      for (const [px, pz, ns] of pierDefs) {
        const pw = (ns ? 7.5 : 26) * k0;
        const pd = (ns ? 26 : 7.5) * k0;
        mc.fillRect(X(px) - pw / 2, Y(pz) - pd / 2, pw, pd);
      }
    }

    // 7. Air Base tarmac, yellow perimeter, runway dashes & 'H' helipads (renders BOTH airbases on A Ilha!)
    const airBaseList =
      isAIlhaMap && this.world.aIlhaData && this.world.aIlhaData.militaryBases.length > 0
        ? this.world.aIlhaData.militaryBases
        : this.world.airBase.w > 0
          ? [this.world.airBase]
          : [];
    for (const ab of airBaseList) {
      const abX = X(ab.x - ab.w / 2);
      const abY = Y(ab.z - ab.d / 2);
      const abW = ab.w * k0;
      const abD = ab.d * k0;
      mc.fillStyle = '#273244';
      mc.fillRect(abX, abY, abW, abD);
      mc.strokeStyle = '#eab308';
      mc.lineWidth = Math.max(1.5, 1.8 * k0);
      mc.strokeRect(abX, abY, abW, abD);
      mc.save();
      mc.strokeStyle = 'rgba(248, 250, 252, 0.65)';
      mc.lineWidth = Math.max(1.5, 2 * k0);
      mc.setLineDash([8, 7]);
      mc.beginPath();
      mc.moveTo(abX + 8, abY + abD * 0.5);
      mc.lineTo(abX + abW - 8, abY + abD * 0.5);
      mc.stroke();
      mc.restore();
      for (const [hx, hz] of ab.helipads) {
        const hr = Math.max(5.5, 6.8 * k0);
        const px = X(hx);
        const pz = Y(hz);
        mc.fillStyle = '#141d2b';
        mc.beginPath();
        mc.arc(px, pz, hr, 0, Math.PI * 2);
        mc.fill();
        mc.strokeStyle = '#facc15';
        mc.lineWidth = 1.6;
        mc.stroke();
        mc.fillStyle = '#facc15';
        mc.font = `bold ${Math.max(7, Math.round(hr * 1.15))}px sans-serif`;
        mc.textAlign = 'center';
        mc.textBaseline = 'middle';
        mc.fillText('H', px, pz + 0.5);
      }
    }

    // 8. Realistic shadowed architectural buildings (including 2-story houses with laje & sky towers)
    for (const h of this.world.houses) {
      const hx = X(h[0]);
      const hz = Y(h[1]);
      const w = Math.max(3, (h[2] - h[0]) * k0);
      const d = Math.max(3, (h[3] - h[1]) * k0);
      const isFlatConcrete = h[4] === 1 || h[4] === 2;
      const isTwoStory = h[4] === 3;
      mc.fillStyle = 'rgba(6, 11, 18, 0.45)';
      mc.fillRect(hx + 2.2, hz + 2.2, w, d);
      mc.fillStyle = isFlatConcrete ? '#9aa8b4' : isTwoStory ? '#c67d57' : '#be6f4e';
      mc.fillRect(hx, hz, w, d);
      mc.strokeStyle = isFlatConcrete ? '#475569' : '#5e2c1a';
      mc.lineWidth = 1;
      mc.strokeRect(hx, hz, w, d);
      if (!isFlatConcrete) {
        mc.strokeStyle = 'rgba(255, 214, 186, 0.45)';
        mc.lineWidth = 1;
        mc.beginPath();
        if (w >= d) {
          mc.moveTo(hx + 1.5, hz + d * 0.5);
          mc.lineTo(hx + w - 1.5, hz + d * 0.5);
        } else {
          mc.moveTo(hx + w * 0.5, hz + 1.5);
          mc.lineTo(hx + w * 0.5, hz + d - 1.5);
        }
        mc.stroke();
        if (isTwoStory && w > 4.5 && d > 4.5) {
          mc.fillStyle = 'rgba(226, 232, 240, 0.36)';
          mc.fillRect(hx + w * 0.16, hz + d * 0.82, w * 0.68, d * 0.18);
        }
      } else if (w > 6 && d > 6) {
        mc.fillStyle = '#6b7a88';
        mc.fillRect(hx + w * 0.22, hz + d * 0.22, w * 0.56, d * 0.56);
      }
    }

    // 9. Ziplines with pylon endpoints
    mc.save();
    mc.strokeStyle = '#38bdf8';
    mc.lineWidth = 2.4;
    mc.setLineDash([6, 4]);
    for (const z of this.world.ziplines) {
      mc.beginPath();
      mc.moveTo(X(z.a[0]), Y(z.a[2]));
      mc.lineTo(X(z.b[0]), Y(z.b[2]));
      mc.stroke();
    }
    mc.restore();
    mc.fillStyle = '#e0f2fe';
    for (const z of this.world.ziplines) {
      for (const pt of [z.a, z.b]) {
        mc.beginPath();
        mc.arc(X(pt[0]), Y(pt[2]), 3, 0, Math.PI * 2);
        mc.fill();
      }
    }

    // 10. Tactical Jump Pads (cyan rings) & FF Vending Machines (amber-blue squares)
    for (const jp of this.world.jumpPads) {
      mc.fillStyle = '#22d3ee';
      mc.beginPath();
      mc.arc(X(jp.x), Y(jp.z), 4.2, 0, Math.PI * 2);
      mc.fill();
      mc.strokeStyle = '#fbbf24';
      mc.lineWidth = 1.4;
      mc.stroke();
    }
    for (const vm of this.world.vendingMachines) {
      const vx = X(vm.x);
      const vy = Y(vm.z);
      mc.fillStyle = '#0ea5e9';
      mc.fillRect(vx - 4, vy - 4, 8, 8);
      mc.strokeStyle = '#fbbf24';
      mc.lineWidth = 1.5;
      mc.strokeRect(vx - 4, vy - 4, 8, 8);
    }

    this.staticMapCanvas = canvas;
  }

  private renderMinimap(): void {
    const canvas = this.minimapCanvas;
    if (!canvas) return;
    if (canvas !== this.minimapCtxCanvas) {
      this.minimapCtxCanvas = canvas;
      this.minimapCtx = canvas.getContext('2d');
    }
    const mc = this.minimapCtx;
    if (!mc) return;
    const p = this.player;
    const cs = canvas.width;
    const mb = this.expandedMap;
    const half = this.world.halfSize;
    const zoomSpan = isClashMapId(this.world.mapId)
      ? 2 * half + 18
      : this.clashActive
        ? 190
        : 260;
    const sp = mb ? 2 * half + 40 : zoomSpan;
    const k0 = cs / sp;
    const X = (x: number) => (mb ? x + half + 20 : x - p.x + zoomSpan * 0.5) * k0;
    const Y = (z: number) => (mb ? z + half + 20 : z - p.z + zoomSpan * 0.5) * k0;
    const rot = !mb;

    mc.imageSmoothingEnabled = true;
    mc.imageSmoothingQuality = this.isCoarse ? 'low' : 'medium';
    mc.fillStyle = '#0f3968';
    mc.fillRect(0, 0, cs, cs);
    mc.save();
    if (rot) {
      mc.translate(cs / 2, cs / 2);
      mc.rotate(p.yaw);
      mc.translate(-cs / 2, -cs / 2);
    }

    if (!this.staticMapCanvas) {
      this.buildStaticMinimapCanvas();
    }
    if (this.staticMapCanvas) {
      const fullSpan = 2 * half + 60;
      mc.drawImage(this.staticMapCanvas, X(-half - 30), Y(-half - 30), fullSpan * k0, fullSpan * k0);
    }

    // Draw tactical airplane flight path when airborne in aircraft
    if (p.air === 1 && this.plane) {
      const pDirX = -Math.sin(this.plane.yaw);
      const pDirZ = -Math.cos(this.plane.yaw);
      const spanDist = half * 1.45;
      mc.save();
      mc.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      mc.lineWidth = mb ? 2.4 : 1.8;
      mc.setLineDash([8, 6]);
      mc.beginPath();
      mc.moveTo(X(this.plane.x - pDirX * spanDist), Y(this.plane.z - pDirZ * spanDist));
      mc.lineTo(X(this.plane.x + pDirX * spanDist), Y(this.plane.z + pDirZ * spanDist));
      mc.stroke();
      mc.restore();
    }

    // Expanded Tactical Grid Overlay (A-F / 1-6)
    if (mb) {
      const step = cs / 6;
      mc.save();
      mc.strokeStyle = 'rgba(226, 232, 240, 0.16)';
      mc.lineWidth = 1;
      for (let g = 1; g < 6; g++) {
        mc.beginPath();
        mc.moveTo(g * step, 0);
        mc.lineTo(g * step, cs);
        mc.stroke();
        mc.beginPath();
        mc.moveTo(0, g * step);
        mc.lineTo(cs, g * step);
        mc.stroke();
      }
      mc.font = 'bold 11px monospace';
      mc.fillStyle = 'rgba(248, 250, 252, 0.65)';
      mc.textAlign = 'left';
      mc.textBaseline = 'top';
      for (let g = 0; g < 6; g++) {
        mc.fillText(MINIMAP_GRID_COLS[g], g * step + 5, 4);
        if (g > 0) mc.fillText(String(g + 1), 5, g * step + 4);
      }
      mc.restore();
    }

    mc.save();
    mc.fillStyle = 'rgba(239, 68, 68, 0.24)';
    mc.beginPath();
    mc.rect(-cs, -cs, cs * 3, cs * 3);
    mc.arc(X(this.zoneCenter.x), Y(this.zoneCenter.z), this.zoneRadius * k0, 0, 6.28, true);
    mc.fill('evenodd');
    mc.restore();

    mc.strokeStyle = '#ffffff';
    mc.lineWidth = mb ? 2.4 : 2;
    mc.beginPath();
    mc.arc(X(this.zoneCenter.x), Y(this.zoneCenter.z), this.zoneRadius * k0, 0, 6.28);
    mc.stroke();

    if ((this.world.mapId === 'a_ilha' || this.world.mapId === 'bermuda' || this.world.mapId === 'ilha_tropical' || this.world.mapId === 'novo_recomeco') && (this.dangerWarningLeft > 0 || this.dangerActiveLeft > 0)) {
      const dx = X(this.dangerCenterX);
      const dz = Y(this.dangerCenterZ);
      const dr = this.dangerRadius * k0;
      const pulse = 0.22 + Math.abs(Math.sin(this.matchTime * 5.2)) * 0.14;
      mc.save();
      mc.fillStyle = `rgba(220, 38, 38, ${pulse})`;
      mc.strokeStyle = '#ef4444';
      mc.lineWidth = 2.2;
      mc.beginPath();
      mc.arc(dx, dz, dr, 0, 6.28);
      mc.fill();
      mc.stroke();
      mc.fillStyle = '#fecaca';
      mc.font = 'bold 11px sans-serif';
      mc.textAlign = 'center';
      mc.textBaseline = 'middle';
      mc.fillText('DANGER', dx, dz);
      mc.restore();
    }

    for (let bi = 0; bi < this.deathLootBoxes.length; bi++) {
      const box = this.deathLootBoxes[bi];
      let hasLoot = false;
      for (let ii = 0; ii < box.items.length; ii++) {
        if (!box.items[ii].taken) {
          hasLoot = true;
          break;
        }
      }
      if (!hasLoot) continue;
      const theme = TACTICAL_LOOT_THEMES[box.themeIdx] || TACTICAL_LOOT_THEMES[0];
      mc.fillStyle = theme.cssPrimary;
      mc.strokeStyle = theme.cssAccent;
      mc.lineWidth = 1.4;
      mc.fillRect(X(box.x) - 3.5, Y(box.z) - 3.5, 7, 7);
      mc.strokeRect(X(box.x) - 3.5, Y(box.z) - 3.5, 7, 7);
    }

    for (const d of this.drops) {
      if (d.smokeActive) {
        mc.fillStyle = Math.sin(this.matchTime * 6) > 0 ? '#f59e0b' : '#fbbf24';
        mc.strokeStyle = '#111827';
      } else {
        mc.fillStyle = '#475569';
        mc.strokeStyle = '#eab308';
      }
      mc.lineWidth = 1.6;
      mc.fillRect(X(d.x) - 6, Y(d.z) - 6, 12, 12);
      mc.strokeRect(X(d.x) - 6, Y(d.z) - 6, 12, 12);
    }

    for (const v of this.vehicles) {
      mc.fillStyle = v.car === 2 ? '#38bdf8' : '#facc15';
      mc.strokeStyle = '#0f172a';
      mc.lineWidth = 1;
      mc.fillRect(X(v.x) - 3, Y(v.z) - 3, 6, 6);
      mc.strokeRect(X(v.x) - 3, Y(v.z) - 3, 6, 6);
    }

    // 2027 World Event & Tactical Bounty Contract + Orbital Radar Scan markers on minimap
    const activeEvt = this.worldEvents2027?.getHudState(p.x, p.z);
    if (activeEvt && activeEvt.kind !== 'storm_surge') {
      const ex = X(activeEvt.x);
      const ez = Y(activeEvt.z);
      const pulseR = 6 + Math.sin(this.matchTime * 6.5) * 2.4;
      mc.save();
      mc.strokeStyle = activeEvt.kind === 'satellite' ? '#38bdf8' : '#f59e0b';
      mc.fillStyle = activeEvt.kind === 'satellite' ? 'rgba(56,189,248,0.28)' : 'rgba(245,158,11,0.28)';
      mc.lineWidth = 2;
      mc.beginPath();
      mc.arc(ex, ez, pulseR, 0, Math.PI * 2);
      mc.fill();
      mc.stroke();
      mc.restore();
    }
    if (this.bountyTargetActor && this.bountyTargetActor.hp > 0 && this.bountyTimer > 0) {
      const bx = X(this.bountyTargetActor.x);
      const bz = Y(this.bountyTargetActor.z);
      const bR = 7.5 + Math.sin(this.matchTime * 8) * 2.2;
      mc.save();
      mc.strokeStyle = '#ef4444';
      mc.fillStyle = 'rgba(239,68,68,0.26)';
      mc.lineWidth = 2;
      mc.beginPath();
      mc.arc(bx, bz, bR, 0, Math.PI * 2);
      mc.fill();
      mc.stroke();
      mc.restore();
    }
    if (this.orbitalScanTimer > 0) {
      mc.save();
      mc.fillStyle = '#38bdf8';
      for (let oi = 0; oi < this.actors.length; oi++) {
        const oa = this.actors[oi];
        if (oa === p || oa.team === 0 || oa.hp <= 0) continue;
        if (Math.hypot(oa.x - p.x, oa.z - p.z) > 190) continue;
        mc.beginPath();
        mc.arc(X(oa.x), Y(oa.z), 3.4, 0, Math.PI * 2);
        mc.fill();
      }
      mc.restore();
    }

    // Allied squadmates on minimap (color-coded with slot numbers and friend names)
    let allyMapSlot = 0;
    for (const ally of this.actors) {
      if (ally.team !== 0 || ally === p) continue;
      const slotNum = allyMapSlot + 1;
      const slotColor = SQUAD_SLOT_COLORS[allyMapSlot % SQUAD_SLOT_COLORS.length];
      allyMapSlot++;
      const ax = X(ally.x);
      const az = Y(ally.z);

      if (ally.hp > 0) {
        const allyId = ally.friendId || ally.n;
        const speaking = this.voice.isPeerSpeaking(allyId) || this.voice.isPeerSpeaking(ally.n);
        const hurt = ally.hit > 0;
        const radius = mb ? 8.2 : 6.2;

        if (hurt || speaking) {
          mc.strokeStyle = hurt ? 'rgba(248, 113, 113, 0.9)' : 'rgba(52, 211, 153, 0.85)';
          mc.lineWidth = 2;
          mc.beginPath();
          mc.arc(ax, az, radius + 3.2, 0, 6.28);
          mc.stroke();
        }

        // Facing tick toward ally yaw
        mc.strokeStyle = slotColor;
        mc.lineWidth = mb ? 2.2 : 1.7;
        mc.beginPath();
        mc.moveTo(ax, az);
        mc.lineTo(ax - Math.sin(ally.yaw) * (radius + 4.5), az - Math.cos(ally.yaw) * (radius + 4.5));
        mc.stroke();

        // Numbered colored squad circle
        mc.fillStyle = slotColor;
        mc.strokeStyle = '#ffffff';
        mc.lineWidth = 1.6;
        mc.beginPath();
        mc.arc(ax, az, radius, 0, 6.28);
        mc.fill();
        mc.stroke();

        // Slot number inside circle
        mc.fillStyle = '#06101d';
        mc.font = mb ? '800 10px "JetBrains Mono", monospace' : '800 8.5px "JetBrains Mono", monospace';
        mc.textAlign = 'center';
        mc.textBaseline = 'middle';
        mc.fillText(String(slotNum), ax, az + 0.5);

        // Friend nick label cleanly haloed above marker
        const shortNick = ally.n.slice(0, mb ? 14 : 9);
        mc.font = mb ? '700 10.5px "Plus Jakarta Sans", sans-serif' : '700 8.5px "Plus Jakarta Sans", sans-serif';
        mc.textAlign = 'center';
        mc.textBaseline = 'bottom';
        mc.lineWidth = 3;
        mc.strokeStyle = 'rgba(6, 10, 18, 0.92)';
        mc.strokeText(shortNick, ax, az - radius - 2.5);
        mc.fillStyle = '#f8fafc';
        mc.fillText(shortNick, ax, az - radius - 2.5);
      } else {
        // Eliminated ally marker (subtle cross)
        mc.strokeStyle = 'rgba(148, 163, 184, 0.7)';
        mc.lineWidth = 1.8;
        const cr = mb ? 4.5 : 3.5;
        mc.beginPath();
        mc.moveTo(ax - cr, az - cr);
        mc.lineTo(ax + cr, az + cr);
        mc.moveTo(ax + cr, az - cr);
        mc.lineTo(ax - cr, az + cr);
        mc.stroke();
      }
    }
    mc.textAlign = 'start';
    mc.textBaseline = 'alphabetic';

    // Gunfire radar pings
    for (const gp of this.gunfirePings) {
      mc.strokeStyle = `rgba(239, 68, 68, ${Math.min(1, gp.t)})`;
      mc.lineWidth = 2;
      mc.beginPath();
      mc.arc(X(gp.x), Y(gp.z), 5 + (2 - gp.t) * 4, 0, 6.28);
      mc.stroke();
    }

    // Close-range enemy movement / footstep acoustic radar pulses (< 26m)
    for (let idx = 0; idx < this.actors.length; idx++) {
      const en = this.actors[idx];
      if (en.team === 0 || en.hp <= 0 || en.air || en.cr || !en.L) continue;
      if (Math.hypot(en.x - p.x, en.z - p.z) > 26) continue;
      const movePhase = (this.matchTime * 2.2 + idx * 0.27) % 1;
      mc.strokeStyle = `rgba(249, 115, 22, ${(1 - movePhase) * 0.72})`;
      mc.lineWidth = 1.6;
      mc.beginPath();
      mc.arc(X(en.x), Y(en.z), 3.2 + movePhase * 6.5, 0, 6.28);
      mc.stroke();
    }

    // Tactical Squad Enemy Pings
    for (const ep of this.enemyPings) {
      const px = X(ep.x);
      const pz = Y(ep.z);
      const ringProgress = (this.matchTime * 1.8) % 1;
      mc.strokeStyle = ep.isEnemy
        ? `rgba(239, 68, 68, ${1 - ringProgress * 0.7})`
        : `rgba(245, 158, 11, ${1 - ringProgress * 0.7})`;
      mc.lineWidth = 2;
      mc.beginPath();
      mc.arc(px, pz, 5 + ringProgress * 12, 0, 6.28);
      mc.stroke();

      mc.fillStyle = ep.isEnemy ? '#ef4444' : '#f59e0b';
      mc.strokeStyle = '#ffffff';
      mc.lineWidth = 1.5;
      mc.beginPath();
      mc.moveTo(px, pz - 6.5);
      mc.lineTo(px + 6.5, pz);
      mc.lineTo(px, pz + 6.5);
      mc.lineTo(px - 6.5, pz);
      mc.closePath();
      mc.fill();
      mc.stroke();
    }

    // Recon Drone position, 115m scan ring & live marked enemies
    if (this.droneState) {
      const dx = X(this.droneState.x);
      const dz = Y(this.droneState.z);
      mc.strokeStyle = 'rgba(34, 211, 238, 0.55)';
      mc.lineWidth = 1.5;
      mc.beginPath();
      mc.arc(dx, dz, 115 * k0, 0, 6.28);
      mc.stroke();

      mc.fillStyle = '#22d3ee';
      mc.strokeStyle = '#ffffff';
      mc.lineWidth = 1.5;
      mc.beginPath();
      mc.arc(dx, dz, 4.8, 0, 6.28);
      mc.fill();
      mc.stroke();
    }

    for (const [actor] of this.droneMarks.entries()) {
      if (actor.hp <= 0) continue;
      const ex = X(actor.x);
      const ez = Y(actor.z);
      mc.fillStyle = '#ef4444';
      mc.strokeStyle = '#22d3ee';
      mc.lineWidth = 1.6;
      mc.beginPath();
      mc.moveTo(ex, ez - 5.5);
      mc.lineTo(ex + 5.5, ez);
      mc.lineTo(ex, ez + 5.5);
      mc.lineTo(ex - 5.5, ez);
      mc.closePath();
      mc.fill();
      mc.stroke();
    }
    mc.restore();

    if (!mb) {
      if (!this.minimapVignetteGrad || this.minimapVignetteSize !== cs) {
        this.minimapVignetteSize = cs;
        const g2 = mc.createRadialGradient(cs / 2, cs / 2, cs * 0.36, cs / 2, cs / 2, cs * 0.54);
        g2.addColorStop(0, 'rgba(0,0,0,0)');
        g2.addColorStop(1, 'rgba(6,10,18,0.52)');
        this.minimapVignetteGrad = g2;
      }
      mc.fillStyle = this.minimapVignetteGrad;
      mc.fillRect(0, 0, cs, cs);
    }

    // Upright Named POI Labels (Free Fire Bermuda / Classic Island / Clash locations)
    const cosY = Math.cos(p.yaw);
    const sinY = Math.sin(p.yaw);
    mc.textAlign = 'center';
    mc.textBaseline = 'middle';
    for (const poi of this.world.pois) {
      let sx: number;
      let sy: number;
      if (mb) {
        sx = X(poi.x);
        sy = Y(poi.z);
      } else {
        if (Math.hypot(poi.x - p.x, poi.z - p.z) > 210) continue;
        const dx = (poi.x - p.x) * k0;
        const dy = (poi.z - p.z) * k0;
        sx = cs * 0.5 + dx * cosY - dy * sinY;
        sy = cs * 0.5 + dx * sinY + dy * cosY;
        if (sx < 22 || sx > cs - 22 || sy < 16 || sy > cs - 16) continue;
      }
      const fSize = mb ? (poi.major ? 14 : 11.5) : poi.major ? 11 : 9.5;
      mc.font = `bold ${fSize}px sans-serif`;
      mc.lineWidth = mb ? 4 : 3;
      mc.strokeStyle = 'rgba(8, 13, 22, 0.94)';
      mc.strokeText(poi.name, sx, sy);
      mc.fillStyle = poi.major ? '#fde68a' : '#f1f5f9';
      mc.fillText(poi.name, sx, sy);
    }

    mc.save();
    mc.translate(X(p.x), Y(p.z));
    if (!rot) mc.rotate(-p.yaw);
    mc.fillStyle = 'rgba(255,255,255,.26)';
    mc.beginPath();
    mc.moveTo(0, 0);
    mc.arc(0, 0, mb ? 42 : 38, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
    mc.closePath();
    mc.fill();
    mc.fillStyle = '#fff';
    mc.strokeStyle = '#000';
    mc.lineWidth = 1.4;
    mc.beginPath();
    mc.moveTo(0, -10);
    mc.lineTo(6.5, 8.5);
    mc.lineTo(-6.5, 8.5);
    mc.closePath();
    mc.fill();
    mc.stroke();
    mc.restore();

    if (!mb) {
      const nx = cs / 2 + (cs / 2 - 16) * Math.sin(p.yaw);
      const ny = cs / 2 - (cs / 2 - 16) * Math.cos(p.yaw);
      mc.fillStyle = '#dc2626';
      mc.strokeStyle = '#ffffff';
      mc.lineWidth = 1.4;
      mc.beginPath();
      mc.arc(nx, ny, 10, 0, 6.28);
      mc.fill();
      mc.stroke();
      mc.fillStyle = '#fff';
      mc.font = 'bold 12px sans-serif';
      mc.textAlign = 'center';
      mc.textBaseline = 'middle';
      mc.fillText('N', nx, ny + 0.5);
    } else {
      // Static North Compass Rose on Expanded Map
      const cx = cs - 26;
      const cy = 26;
      mc.fillStyle = 'rgba(15, 23, 42, 0.88)';
      mc.strokeStyle = 'rgba(251, 191, 36, 0.7)';
      mc.lineWidth = 1.5;
      mc.beginPath();
      mc.arc(cx, cy, 16, 0, 6.28);
      mc.fill();
      mc.stroke();
      mc.fillStyle = '#ef4444';
      mc.beginPath();
      mc.moveTo(cx, cy - 11);
      mc.lineTo(cx + 4.5, cy + 2);
      mc.lineTo(cx - 4.5, cy + 2);
      mc.closePath();
      mc.fill();
      mc.fillStyle = '#f8fafc';
      mc.font = 'bold 10px sans-serif';
      mc.textAlign = 'center';
      mc.textBaseline = 'middle';
      mc.fillText('N', cx, cy + 8);
    }
  }

  private animateCharacterWalk(
    g: CharacterGroup,
    moving: boolean,
    phase: number,
    amp: number,
    hasWeapon: boolean,
    onVehicle = false,
    ctx?: WalkAnimCtx,
  ): void {
    const dt = ctx?.dt ?? 0.016;
    if (g.glbController) {
      const lobbySt = ctx?.lobbyState;
      const inLobby = ctx?.lobbyTime !== undefined;
      const s = _glbAnimStateScratch;
      s.dt = dt;
      s.moving = inLobby ? false : moving;
      s.phase = phase;
      s.speedRatio = ctx?.speedRatio ?? (ctx?.sprint ? 1.0 : moving ? 0.72 : 0);
      s.moveForward = ctx?.moveForward ?? (moving ? 1 : 0);
      s.moveStrafe = ctx?.moveStrafe ?? 0;
      s.turnRate = ctx?.turnRate ?? 0;
      s.pivoting = ctx?.pivoting ?? 0;
      s.pivotDir = ctx?.pivotDir ?? 0;
      s.landSquash = ctx?.landSquash ?? 0;
      s.air = Boolean(ctx?.air || ctx?.freefall || ctx?.parachuting || (inLobby && lobbySt === 'entering' && (ctx?.lobbyStateTime ?? 0) < 0.62));
      s.freefall = Boolean(ctx?.freefall);
      s.parachuting = Boolean(ctx?.parachuting);
      s.divingFast = Boolean(ctx?.divingFast);
      s.parachuteSteerX = ctx?.parachuteSteerX ?? 0;
      s.parachuteSteerZ = ctx?.parachuteSteerZ ?? 0;
      s.parachuteOpenT = ctx?.parachuteOpenT ?? 1;
      s.landingRoll = ctx?.landingRoll ?? 0;
      s.vy = ctx?.vy ?? 0;
      s.firing = Boolean(ctx?.firing);
      s.reloading = Boolean(ctx?.reloading);
      s.reloadProgress = ctx?.reloadProgress ?? 0;
      s.ads = Boolean(ctx?.ads);
      s.sprint = Boolean(ctx?.sprint);
      s.healing = Boolean(ctx?.healing);
      s.looting = (ctx?.looting ?? 0) > 0.01;
      s.hasWeapon = hasWeapon;
      s.inVehicle = onVehicle;
      s.crouched = Boolean(ctx?.crouching);
      s.inLobby = inLobby;
      s.lobbyTime = ctx?.lobbyTime;
      s.lobbyState = lobbySt;
      s.lobbyStateTime = ctx?.lobbyStateTime;
      s.emoteId = ctx?.emoteId ?? null;
      s.emoteTime = ctx?.emoteTime ?? 0;
      g.glbController.update(s);
      // GLB rigged heroes are fully driven by glbController; skip 700 lines of hidden procedural bone math!
      return;
    }
    if (g.lodLevel === 2) {
      return;
    }
    if (g.lodLevel === 1) {
      if (g.lod1Gun) g.lod1Gun.visible = hasWeapon;
      if (g.lod1Legs) {
        let l1L = 0.06;
        let l1R = -0.05;
        if (onVehicle) {
          l1L = 1.05;
          l1R = 1.05;
        } else if (ctx?.freefall) {
          const flutter = Math.sin(phase * 1.4) * 0.09;
          l1L = -0.28 + flutter;
          l1R = -0.22 - flutter;
        } else if (ctx?.air) {
          l1L = 0.58;
          l1R = -0.35;
        } else if (moving) {
          const spdMult = Math.max(0.55, Math.min(1.22, ctx?.speedRatio ?? (ctx?.sprint ? 1.05 : 0.75)));
          const swing = Math.sin(phase) * amp * spdMult * (ctx?.crouching ? 0.62 : 1.04);
          l1L = swing;
          l1R = -swing;
        } else if (ctx?.crouching) {
          l1L = 0.42;
          l1R = 0.34;
        }
        g.lod1Legs[0].rotation.x = THREE.MathUtils.damp(g.lod1Legs[0].rotation.x, l1L, 14, dt);
        g.lod1Legs[1].rotation.x = THREE.MathUtils.damp(g.lod1Legs[1].rotation.x, l1R, 14, dt);
      }
      return;
    }
    const smooth = 16;

    if (onVehicle) {
      for (let i = 0; i < g.legs.length; i++) {
        g.legs[i].rotation.x = THREE.MathUtils.damp(g.legs[i].rotation.x, 1.05, smooth, dt);
        if (g.shins?.[i]) g.shins[i].rotation.x = THREE.MathUtils.damp(g.shins[i].rotation.x, -1.25, smooth, dt);
        if (g.feet?.[i]) g.feet[i].rotation.x = THREE.MathUtils.damp(g.feet[i].rotation.x, 0.2, smooth, dt);
      }
      if (g.upperBody) {
        g.upperBody.position.y = THREE.MathUtils.damp(g.upperBody.position.y, 0.86, smooth, dt);
        g.upperBody.rotation.set(
          THREE.MathUtils.damp(g.upperBody.rotation.x, -0.14, smooth, dt),
          THREE.MathUtils.damp(g.upperBody.rotation.y, 0, smooth, dt),
          THREE.MathUtils.damp(g.upperBody.rotation.z, 0, smooth, dt),
        );
      }
      if (g.headGroup) {
        g.headGroup.rotation.set(
          THREE.MathUtils.damp(g.headGroup.rotation.x, 0.1, smooth, dt),
          THREE.MathUtils.damp(g.headGroup.rotation.y, 0, smooth, dt),
          0,
        );
      }
      if (g.leftArm) {
        g.leftArm.rotation.set(
          THREE.MathUtils.damp(g.leftArm.rotation.x, 0.85, smooth, dt),
          THREE.MathUtils.damp(g.leftArm.rotation.y, -0.2, smooth, dt),
          THREE.MathUtils.damp(g.leftArm.rotation.z, -0.15, smooth, dt),
        );
      }
      if (g.rightArm) {
        g.rightArm.rotation.set(
          THREE.MathUtils.damp(g.rightArm.rotation.x, 0.15, smooth, dt),
          THREE.MathUtils.damp(g.rightArm.rotation.y, 0.15, smooth, dt),
          0,
        );
      }
      return;
    }

    const looting = Math.min(1, (ctx?.looting ?? 0) / 0.44);
    const equip = Math.min(1, (ctx?.equip ?? 0) / 0.3);
    const squash = Math.min(1, (ctx?.landSquash ?? 0) / 0.34);
    const crouching = Boolean(ctx?.crouching);
    const air = Boolean(ctx?.air);
    const vy = ctx?.vy ?? 0;
    const ads = Boolean(ctx?.ads);
    const firing = Boolean(ctx?.firing);
    const sprint = Boolean(ctx?.sprint);
    const lobbyTime = ctx?.lobbyTime;

    let ubY = 0.9;
    let ubRx = 0;
    let ubRy = 0;
    let ubRz = 0;
    let hdRx = 0;
    let hdRy = 0;
    let lLegRx = 0;
    let rLegRx = 0;
    let lShinRx = 0;
    let rShinRx = 0;
    let lFootRx = 0;
    let rFootRx = 0;
    let lArmRx = hasWeapon ? 0.92 : 0.06;
    let lArmRy = hasWeapon ? 0.34 : 0;
    let lArmRz = hasWeapon ? 0.24 : -0.06;
    let rArmRx = hasWeapon ? 0.08 : -0.18;
    let rArmRy = hasWeapon ? 0.46 : 0;
    let rArmRz = 0;
    let gunRx = 0;
    let gunRy = 0;
    let gunRz = 0;
    const activeEmote = !ctx?.freefall && !air && !onVehicle ? (ctx?.emoteId ?? null) : null;
    const emoteT = ctx?.emoteTime ?? 0;
    if (g.gun && !g.glbController) {
      g.gun.visible = hasWeapon && !activeEmote;
    }
    let useTwoHandLock = hasWeapon && !activeEmote && !ctx?.freefall && looting <= 0.01;

    if (activeEmote) {
      useTwoHandLock = false;
      if (activeEmote === 'booyah') {
        const beat = emoteT * 7.6;
        const hop = Math.abs(Math.sin(beat));
        const swing = Math.sin(beat * 0.5);
        ubY = 0.88 + hop * 0.12;
        ubRx = -0.06 + Math.sin(beat) * 0.08;
        ubRy = swing * 0.42;
        ubRz = swing * 0.14;
        hdRx = -0.08 + hop * 0.10;
        hdRy = -swing * 0.25;
        lLegRx = Math.max(0, Math.sin(beat)) * 0.42 - 0.08;
        rLegRx = Math.max(0, -Math.sin(beat)) * 0.42 - 0.08;
        lShinRx = -Math.max(0, Math.sin(beat)) * 0.65 - 0.12;
        rShinRx = -Math.max(0, -Math.sin(beat)) * 0.65 - 0.12;
        lArmRx = 2.45 + Math.sin(beat * 2) * 0.34;
        lArmRy = 0.22;
        lArmRz = -0.58 + swing * 0.28;
        rArmRx = 2.45 - Math.sin(beat * 2) * 0.34;
        rArmRy = -0.22;
        rArmRz = 0.58 + swing * 0.28;
      } else if (activeEmote === 'samba') {
        const beat = emoteT * 9.8;
        const s = Math.sin(beat);
        const c = Math.cos(beat);
        ubY = 0.87 + Math.abs(s) * 0.055;
        ubRx = -0.05;
        ubRy = s * 0.52;
        ubRz = c * 0.18;
        hdRx = 0.04;
        hdRy = -s * 0.34;
        lLegRx = s * 0.44 + 0.12;
        rLegRx = -s * 0.44 + 0.12;
        lShinRx = -0.28 - Math.max(0, s) * 0.52;
        rShinRx = -0.28 - Math.max(0, -s) * 0.52;
        lArmRx = 1.25 + c * 0.48;
        lArmRy = 0.32 + s * 0.28;
        lArmRz = -0.45;
        rArmRx = 1.25 - c * 0.48;
        rArmRy = -0.32 + s * 0.28;
        rArmRz = 0.45;
      } else if (activeEmote === 'moonwalk') {
        const beat = emoteT * 6.4;
        const spinP = emoteT > 1.85 && emoteT < 2.65 ? (emoteT - 1.85) / 0.8 : 0;
        const glide = Math.sin(beat);
        ubY = 0.86 + Math.abs(Math.cos(beat)) * 0.04;
        ubRx = -0.14;
        ubRy = spinP > 0 ? spinP * Math.PI * 2 : glide * 0.22;
        ubRz = glide * 0.09;
        hdRx = 0.14;
        hdRy = -glide * 0.18;
        lLegRx = glide * 0.54;
        rLegRx = -glide * 0.54;
        lShinRx = glide > 0 ? -0.68 * glide : -0.08;
        rShinRx = glide < 0 ? 0.68 * glide : -0.08;
        lFootRx = glide > 0 ? 0.38 : -0.16;
        rFootRx = glide < 0 ? 0.38 : -0.16;
        lArmRx = 0.65 - glide * 0.38;
        lArmRz = -0.24;
        rArmRx = 1.65 + glide * 0.22;
        rArmRy = -0.18;
        rArmRz = 0.28;
      } else if (activeEmote === 'pushup') {
        const rep = (1 - Math.cos(emoteT * 5.2)) * 0.5;
        ubY = 0.38 + rep * 0.16;
        ubRx = -1.26 + rep * 0.16;
        ubRy = 0;
        ubRz = 0;
        hdRx = 0.62 - rep * 0.1;
        lLegRx = -0.82;
        rLegRx = -0.82;
        lShinRx = -0.18;
        rShinRx = -0.18;
        lFootRx = 0.45;
        rFootRx = 0.45;
        lArmRx = 1.38 + rep * 0.42;
        lArmRy = 0.18;
        lArmRz = -0.32 - (1 - rep) * 0.22;
        rArmRx = 1.38 + rep * 0.42;
        rArmRy = -0.18;
        rArmRz = 0.32 + (1 - rep) * 0.22;
      } else if (activeEmote === 'salute') {
        const hold = Math.min(1, emoteT / 0.32);
        ubY = 0.91;
        ubRx = 0.04 * hold;
        ubRy = -0.06 * hold;
        hdRx = -0.06 * hold;
        hdRy = 0.05 * hold;
        lLegRx = 0.02;
        rLegRx = -0.02;
        lArmRx = 0.08;
        lArmRz = -0.06;
        rArmRx = 2.08 * hold;
        rArmRy = 0.52 * hold;
        rArmRz = 0.34 * hold;
      } else if (activeEmote === 'dab') {
        const snap = Math.min(1, emoteT / 0.22);
        const pulse = Math.sin(emoteT * 4.8) * 0.05;
        ubY = 0.85 - snap * 0.05;
        ubRx = -0.18 * snap;
        ubRy = -0.34 * snap;
        ubRz = 0.16 * snap;
        hdRx = 0.46 * snap;
        hdRy = 0.42 * snap;
        lLegRx = 0.24 * snap;
        rLegRx = -0.18 * snap;
        lShinRx = -0.34 * snap;
        rShinRx = -0.16 * snap;
        lArmRx = (1.88 + pulse) * snap;
        lArmRy = -0.86 * snap;
        lArmRz = 0.58 * snap;
        rArmRx = (2.18 + pulse) * snap;
        rArmRy = -0.18 * snap;
        rArmRz = 1.05 * snap;
      }
    } else if (ctx?.parachuting) {
      // Authentic Free Fire Parachute Hanging Glide: BOTH HANDS RAISED OVERHEAD gripping steering toggles
      const pSteerX = ctx?.parachuteSteerX ?? 0;
      const pSteerZ = ctx?.parachuteSteerZ ?? 0;
      const openT = ctx?.parachuteOpenT ?? 1;
      const openJerk = openT < 0.45 ? Math.sin((openT / 0.45) * Math.PI) : 0;
      const pullL = Math.max(0, -pSteerX) + (pSteerZ > 0.15 ? 0.35 : 0);
      const pullR = Math.max(0, pSteerX) + (pSteerZ > 0.15 ? 0.35 : 0);
      const sway = Math.sin(phase * 0.55) * 0.09;
      ubY = 0.91 + openJerk * 0.04;
      ubRx = -pSteerZ * 0.12 - openJerk * 0.18;
      ubRy = -pSteerX * 0.14;
      ubRz = -pSteerX * 0.16;
      hdRx = 0.22 - pSteerZ * 0.1;
      hdRy = -pSteerX * 0.22;
      lLegRx = 0.16 + sway + openJerk * 0.42;
      rLegRx = -0.10 - sway + openJerk * 0.24;
      lShinRx = -0.44 - Math.max(0, sway) * 0.4 - openJerk * 0.35;
      rShinRx = -0.34 - Math.max(0, -sway) * 0.4 - openJerk * 0.22;
      lFootRx = -0.14;
      rFootRx = -0.14;
      lArmRx = 2.74 - pullL * 0.42;
      lArmRy = 0.12;
      lArmRz = -0.18 - pullL * 0.08;
      rArmRx = 2.74 - pullR * 0.42;
      rArmRy = -0.12;
      rArmRz = 0.18 + pullR * 0.08;
      useTwoHandLock = false;
    } else if (ctx?.freefall) {
      // Authentic Free Fire Skydive: Spread-Eagle Glide vs Aerodynamic Bullet Fast-Dive
      const flutter = Math.sin(phase * (ctx?.divingFast ? 2.4 : 1.4)) * (ctx?.divingFast ? 0.045 : 0.085);
      const fSteerX = ctx?.parachuteSteerX ?? 0;
      if (ctx?.divingFast) {
        ubY = 0.91;
        ubRx = 0.12;
        ubRz = -fSteerX * 0.18 + flutter * 0.3;
        hdRx = 0.36;
        lLegRx = -0.14 + flutter;
        rLegRx = -0.12 - flutter;
        lShinRx = -0.18;
        rShinRx = -0.18;
        lFootRx = -0.24;
        rFootRx = -0.24;
        lArmRx = -0.62 + flutter;
        lArmRy = -0.12;
        lArmRz = -0.22;
        rArmRx = -0.62 - flutter;
        rArmRy = 0.12;
        rArmRz = 0.22;
      } else {
        ubY = 0.91;
        ubRx = 0.24;
        ubRz = -fSteerX * 0.22 + flutter * 0.45;
        hdRx = 0.52;
        lLegRx = -0.34 + flutter;
        rLegRx = -0.28 - flutter;
        lShinRx = -0.48;
        rShinRx = -0.44;
        lFootRx = -0.18;
        rFootRx = -0.18;
        lArmRx = -0.42 + flutter - fSteerX * 0.14;
        lArmRy = -0.18;
        lArmRz = -0.94;
        rArmRx = -0.42 - flutter + fSteerX * 0.14;
        rArmRy = 0.18;
        rArmRz = 0.94;
      }
      useTwoHandLock = false;
    } else if (air) {
      // Realistic human athletic jump arc with anatomically neutral feet (zero ankle inversion!)
      const rising = vy > 1.8;
      const apex = Math.abs(vy) <= 1.8;
      ubY = rising ? 0.94 : apex ? 0.92 : 0.90;
      ubRx = rising ? -0.15 : apex ? -0.19 : -0.24;
      ubRy = rising ? 0.06 : -0.04;
      ubRz = rising ? -0.04 : 0.03;
      hdRx = rising ? 0.10 : 0.18;
      lLegRx = rising ? 0.76 : apex ? 0.58 : 0.38;
      lShinRx = rising ? -1.04 : apex ? -0.84 : -0.54;
      lFootRx = THREE.MathUtils.clamp(-(lLegRx + lShinRx) * 0.45 - (rising ? 0.12 : 0.04), -0.32, 0.24);
      rLegRx = rising ? -0.24 : apex ? 0.14 : 0.24;
      rShinRx = rising ? -0.46 : apex ? -0.62 : -0.42;
      rFootRx = THREE.MathUtils.clamp(-(rLegRx + rShinRx) * 0.45 - (rising ? 0.10 : 0.04), -0.32, 0.24);
      if (hasWeapon) {
        rArmRx = rising ? 0.24 : 0.12;
        rArmRy = 0.52;
        gunRx = -0.08;
        gunRy = 0.12;
      } else {
        lArmRx = rising ? 0.80 : 0.40;
        lArmRz = rising ? -0.44 : -0.34;
        rArmRx = rising ? -0.40 : 0.36;
        rArmRz = rising ? 0.42 : 0.32;
      }
    } else if (moving) {
      // Human biomechanical gait cycle: swing-phase knee flexion, grounded stance knee, flat-sole roll & 1:1 speed sync
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const bounce2 = Math.cos(phase * 2);
      const spdScale = Math.max(0.45, Math.min(1.48, ctx?.speedRatio ?? (sprint ? 1.24 : 0.82)));
      const mFwd = ctx?.moveForward ?? 1;
      const mStrafe = ctx?.moveStrafe ?? 0;
      const walkingBack = mFwd < -0.25;
      const swingDir = walkingBack ? -1 : 1;
      const stride = amp * (0.58 + spdScale * 0.44) * (crouching ? 0.62 : sprint ? 1.18 : 0.96);

      lLegRx = (s >= 0 ? s * stride * 1.12 : s * stride * 0.88) + (crouching ? 0.48 : 0);
      rLegRx = (-s >= 0 ? -s * stride * 1.12 : -s * stride * 0.88) + (crouching ? 0.48 : 0);

      // Knee bends during SWING (c * swingDir > 0 for left, < 0 for right) and stays firm supporting weight during STANCE
      const lSwing = Math.max(0, c * swingDir);
      const rSwing = Math.max(0, -c * swingDir);
      const lToeOff = Math.max(0, -s * swingDir);
      const rToeOff = Math.max(0, s * swingDir);
      const lStance = Math.max(0, -c * swingDir);
      const rStance = Math.max(0, c * swingDir);

      const swingKneeAmp = (sprint ? 1.14 : 0.72) * (0.64 + Math.min(1.35, spdScale) * 0.36) * (crouching ? 0.58 : 1);
      const toeOffFold = (sprint ? 0.40 : 0.24) * (crouching ? 0.55 : 1);
      lShinRx = THREE.MathUtils.clamp(-(0.08 + lSwing * swingKneeAmp + lToeOff * toeOffFold + lStance * 0.08 + (crouching ? 0.82 : 0)), -1.42, -0.05);
      rShinRx = THREE.MathUtils.clamp(-(0.08 + rSwing * swingKneeAmp + rToeOff * toeOffFold + rStance * 0.08 + (crouching ? 0.82 : 0)), -1.42, -0.05);

      // Grounded boot pitch: flat on ground through stance & crouch, rolls off ball at toe-off, clears terrain during swing
      const lFlat = -(lLegRx + lShinRx);
      const rFlat = -(rLegRx + rShinRx);
      lFootRx = THREE.MathUtils.clamp(
        crouching ? lFlat : lStance * lFlat * 0.78 + lToeOff * 0.28 + lSwing * 0.16 - Math.max(0, s * swingDir) * 0.12,
        -0.40,
        0.52,
      );
      rFootRx = THREE.MathUtils.clamp(
        crouching ? rFlat : rStance * rFlat * 0.78 + rToeOff * 0.28 + rSwing * 0.16 - Math.max(0, -s * swingDir) * 0.12,
        -0.40,
        0.52,
      );

      const strideDrop = Math.abs(s) * stride * 0.045;
      ubY = (crouching ? 0.75 : 0.895) + bounce2 * (sprint ? 0.046 : 0.026) * spdScale - strideDrop - (sprint ? 0.024 : 0);
      ubRx = walkingBack ? 0.05 : sprint ? -0.26 : crouching ? -0.28 : -0.11;
      ubRy =
        -s * (hasWeapon ? (ads ? 0.04 : sprint ? 0.12 : 0.09) : sprint ? 0.22 : 0.15) +
        (hasWeapon ? -0.14 : 0) -
        mStrafe * 0.12;
      const turnBank = THREE.MathUtils.clamp((ctx?.turnRate ?? 0) * (sprint ? 0.08 : 0.045), -0.18, 0.18);
      ubRz = c * (sprint ? 0.045 : 0.028) - mStrafe * 0.1 - turnBank;
      hdRx = -ubRx * 0.82 + bounce2 * 0.018;
      hdRy = -ubRy * 0.78 + mStrafe * 0.08 + turnBank * 0.45;

      if (hasWeapon) {
        if (ads || firing) {
          // US Military Combat Aim / Firing Cheek-Weld: both hands locked, gunRy >= 0.08 so stock never clips chest
          const fireKick = firing ? 0.085 : 0;
          ubRx += firing ? 0.03 : 0;
          ubRy = -0.18;
          hdRy = 0.16;
          rArmRx = 0.18 + fireKick + s * 0.03;
          rArmRy = 0.24;
          rArmRz = -0.04;
          gunRx = fireKick * 0.35;
          gunRy = 0.08;
        } else if (sprint) {
          // US Military Two-Handed Tactical Sprint Carry clear in front of chest
          rArmRx = 0.18 + s * 0.12;
          rArmRy = 0.52 + s * 0.06;
          rArmRz = -0.06 + c * 0.045;
          gunRx = -0.12;
          gunRy = 0.16;
        } else {
          // US Military Patrol Combat Walk (both hands braced, zero torso clipping)
          rArmRx = 0.10 + s * 0.07;
          rArmRy = 0.36 + s * 0.03;
          gunRx = -0.08;
          gunRy = 0.08;
        }
      } else {
        const armSwing = (sprint ? 1.24 : 0.84) * spdScale;
        lArmRx = -s * amp * armSwing + (sprint ? 0.38 : 0.14);
        lArmRy = sprint ? -0.18 : -0.06;
        lArmRz = sprint ? -0.18 : -0.1;
        rArmRx = s * amp * armSwing + (sprint ? 0.26 : -0.06);
        rArmRy = sprint ? 0.18 : 0.06;
        rArmRz = sprint ? 0.18 : 0.1;
      }
    } else if (lobbyTime !== undefined) {
      // Authentic US Army War Drill & Heroic Lobby State Machine
      const st = ctx?.lobbyState ?? 'idle';
      const stTime = ctx?.lobbyStateTime ?? 0;
      const poseStyle = ctx?.lobbyPoseStyle ?? 'tactical';
      const breath = Math.sin(lobbyTime * 2.1);
      const sway = Math.sin(lobbyTime * 0.85);

      if (st === 'entering') {
        const p = Math.min(1, stTime / this.lobbyEnterDuration);
        if (p < 0.44) {
          const airP = p / 0.44;
          ubY = 0.92 + Math.sin(airP * Math.PI) * 0.08;
          ubRx = -0.28;
          ubRy = -0.12;
          hdRx = 0.16;
          lLegRx = 0.85;
          rLegRx = -0.25;
          lShinRx = -1.12;
          rShinRx = -0.68;
          rArmRx = 0.14;
          rArmRy = 0.36;
          gunRx = -0.10;
          gunRy = 0.34;
        } else if (p < 0.76) {
          const landP = (p - 0.44) / 0.32;
          const impact = Math.sin(landP * Math.PI);
          ubY = 0.74 + (1 - impact) * 0.12;
          ubRx = -0.26 * impact - 0.06;
          ubRy = -0.18;
          hdRx = 0.18 * impact;
          hdRy = 0.16;
          lLegRx = 0.62 * impact + 0.12;
          rLegRx = 0.24 * impact - 0.08;
          lShinRx = -0.95 * impact - 0.14;
          rShinRx = -0.55 * impact - 0.08;
          rArmRx = 0.10 + impact * 0.12;
          rArmRy = 0.38;
          gunRx = -0.10;
          gunRy = 0.34;
        } else {
          const riseP = (p - 0.76) / 0.24;
          const ease = 1 - Math.pow(1 - riseP, 3);
          ubY = THREE.MathUtils.lerp(0.76, 0.90, ease);
          ubRx = THREE.MathUtils.lerp(-0.18, -0.05, ease);
          ubRy = -0.20;
          hdRy = 0.18;
          lLegRx = THREE.MathUtils.lerp(0.32, 0.10, ease);
          rLegRx = THREE.MathUtils.lerp(0.08, -0.08, ease);
          lShinRx = THREE.MathUtils.lerp(-0.55, -0.12, ease);
          rShinRx = THREE.MathUtils.lerp(-0.28, -0.06, ease);
          rArmRx = -0.02 + breath * 0.02;
          rArmRy = 0.40;
          gunRx = -0.14;
          gunRy = 0.38;
        }
      } else if (hasWeapon) {
        // BOPE / SWAT Diagonal Tactical Guard Stance in Lobby with Smooth Subtle Breathing Animation
        const breathCycle = Math.sin(lobbyTime * 1.85);
        const breathSubtle = breathCycle * 0.5 + Math.sin(lobbyTime * 0.925) * 0.15;
        const heroSnapEnv =
          st === 'hero_pose' || st === 'squad_ready'
            ? Math.sin(Math.min(1, stTime / Math.max(0.8, this.lobbyPoseDuration * 0.85)) * Math.PI)
            : 0;

        // Athletic shoulder-width tactical stance with gentle chest rise/fall and natural weight transfer
        ubY = 0.896 + breathCycle * 0.009 - heroSnapEnv * 0.014;
        ubRx = -0.04 + breathCycle * 0.015 - heroSnapEnv * 0.04;
        ubRy = -0.18 - heroSnapEnv * 0.08 + sway * 0.025;
        ubRz = sway * 0.012;
        hdRx = 0.025 - breathCycle * 0.011 + heroSnapEnv * 0.035;
        hdRy = 0.18 + heroSnapEnv * 0.06 + Math.sin(lobbyTime * 0.58) * 0.075;
        lLegRx = 0.11 + heroSnapEnv * 0.06;
        rLegRx = -0.09 - heroSnapEnv * 0.04;
        lShinRx = -0.14 - heroSnapEnv * 0.08;
        rShinRx = -0.07;

        // Diagonal Low-Ready Guard Pose across ballistic plate carrier (barrel angled cleanly down-left,
        // buttstock clear of right torso, left gloved hand locked solidly onto vertical foregrip via 2-hand IK)
        const guardRArmRx = -0.11 + breathSubtle * 0.022;
        const guardRArmRy = 0.50;
        const guardRArmRz = -0.08;
        const guardGunRx = -0.25 + breathSubtle * 0.016;
        const guardGunRy = 0.46;
        const guardGunRz = -0.16;

        const readyRArmRx = 0.14;
        const readyRArmRy = 0.18;
        const readyGunRx = 0.02;
        const readyGunRy = 0.10;

        rArmRx = THREE.MathUtils.lerp(guardRArmRx, readyRArmRx, heroSnapEnv);
        rArmRy = THREE.MathUtils.lerp(guardRArmRy, readyRArmRy, heroSnapEnv);
        rArmRz = THREE.MathUtils.lerp(guardRArmRz, -0.05, heroSnapEnv);
        gunRx = THREE.MathUtils.lerp(guardGunRx, readyGunRx, heroSnapEnv);
        gunRy = THREE.MathUtils.lerp(guardGunRy, readyGunRy, heroSnapEnv);
        gunRz = THREE.MathUtils.lerp(guardGunRz, -0.02, heroSnapEnv);

        if (poseStyle === 'heavy') {
          ubY += 0.008;
        }
      } else {
        ubY = 0.9 + breath * 0.015;
        ubRx = -0.04 + breath * 0.018;
        ubRy = sway * 0.055;
        ubRz = sway * 0.018;
        hdRx = 0.03 - breath * 0.015;
        hdRy = Math.sin(lobbyTime * 0.72) * 0.14;
        lLegRx = 0.06;
        rLegRx = -0.05;
        lShinRx = -0.1;
        rShinRx = -0.04;
        lArmRx = 0.12 + breath * 0.03;
        lArmRz = -0.16;
        rArmRx = -0.15 - breath * 0.03;
        rArmRy = 0.08;
        rArmRz = 0.14;
      }
    } else {
      // Tactical in-match idle / crouching US Army brace
      const breath = Math.sin(phase * 0.22);
      ubY = (crouching ? 0.78 : 0.9) + breath * 0.01;
      ubRx = crouching ? -0.22 : -0.05;
      ubRy = hasWeapon ? (ads || firing ? -0.22 : -0.18) : 0;
      hdRx = crouching ? 0.18 : 0.03;
      hdRy = hasWeapon ? (ads || firing ? 0.20 : 0.16) : 0;
      lLegRx = crouching ? 0.62 : 0.08;
      rLegRx = crouching ? 0.48 : -0.07;
      lShinRx = crouching ? -1.12 : -0.12;
      rShinRx = crouching ? -0.96 : -0.06;
      lFootRx = THREE.MathUtils.clamp(-(lLegRx + lShinRx), -0.34, 0.52);
      rFootRx = THREE.MathUtils.clamp(-(rLegRx + rShinRx), -0.34, 0.52);
      if (hasWeapon) {
        if (ads || firing) {
          const fireKick = firing ? 0.095 : 0;
          rArmRx = 0.16 + fireKick;
          rArmRy = 0.16;
          gunRx = fireKick * 0.35;
          gunRy = 0.06;
        } else if (crouching) {
          rArmRx = 0.08 + breath * 0.012;
          rArmRy = 0.28;
          gunRx = -0.06;
          gunRy = 0.18;
        } else {
          rArmRx = -0.04 + breath * 0.015;
          rArmRy = 0.40;
          gunRx = -0.14;
          gunRy = 0.34;
        }
      }
    }

    // Additive overlays: Free Fire Tactical Landing Roll, Landing knee squash, Looting arm reach & crouch, Weapon equip snap
    const landRoll = Math.min(1, (ctx?.landingRoll ?? 0) / 0.55);
    if (landRoll > 0.01 && !air) {
      const rollEnv = Math.sin(landRoll * Math.PI);
      ubY -= rollEnv * 0.24;
      ubRx -= rollEnv * 0.44;
      ubRy += rollEnv * 0.22;
      lLegRx += rollEnv * 0.62;
      rLegRx += rollEnv * 0.36;
      lShinRx -= rollEnv * 0.96;
      rShinRx -= rollEnv * 0.72;
      if (!hasWeapon) {
        lArmRx = THREE.MathUtils.lerp(lArmRx, 1.15, rollEnv);
        rArmRx = THREE.MathUtils.lerp(rArmRx, 0.85, rollEnv);
        lArmRz = THREE.MathUtils.lerp(lArmRz, -0.45, rollEnv);
        rArmRz = THREE.MathUtils.lerp(rArmRz, 0.45, rollEnv);
      }
    } else if (squash > 0.01 && !air) {
      const sqWave = Math.sin(squash * Math.PI);
      ubY -= sqWave * 0.16;
      ubRx -= sqWave * 0.16;
      lLegRx += sqWave * 0.44;
      rLegRx += sqWave * 0.44;
      lShinRx -= sqWave * 0.76;
      rShinRx -= sqWave * 0.76;
      lFootRx += sqWave * 0.22;
      rFootRx += sqWave * 0.22;
    }

    if (looting > 0.01) {
      const reach = Math.sin(looting * Math.PI);
      ubY -= reach * 0.22;
      ubRx -= reach * 0.38;
      ubRy += reach * 0.26;
      hdRx += reach * 0.24;
      lLegRx += reach * 0.48;
      rLegRx += reach * 0.28;
      lShinRx -= reach * 0.82;
      rShinRx -= reach * 0.56;
      lArmRx = THREE.MathUtils.lerp(lArmRx, 1.35, reach);
      lArmRy = THREE.MathUtils.lerp(lArmRy, -0.18, reach);
      lArmRz = THREE.MathUtils.lerp(lArmRz, 0.08, reach);
      useTwoHandLock = false;
    }

    if (equip > 0.01 && hasWeapon) {
      const snap = Math.sin(equip * Math.PI);
      rArmRx += snap * 0.32;
      rArmRy += snap * 0.16;
    }

    // Additive turn-in-place, abrupt direction-reversal pivot plant & running turn banking
    const turnRate = ctx?.turnRate ?? 0;
    const pivot = Math.max(0, Math.min(1, ctx?.pivoting ?? 0));
    if ((!moving || pivot > 0.2) && !air && (Math.abs(turnRate) > 0.22 || pivot > 0.2)) {
      const turnLead = Math.max(-0.42, Math.min(0.42, turnRate * (0.11 + pivot * 0.05)));
      const pivotWave = Math.sin((lobbyTime ?? this.matchTime) * 7.2) * Math.min(1, Math.max(Math.abs(turnRate) * 0.28, pivot));
      ubY -= pivot * 0.055;
      ubRx -= pivot * 0.06;
      hdRy += turnLead * 0.72;
      ubRy += turnLead * (0.3 + pivot * 0.2);
      ubRz += -turnLead * 0.14;
      lLegRx += pivotWave * (0.1 + pivot * 0.09) + pivot * 0.16;
      rLegRx -= pivotWave * (0.1 + pivot * 0.09) - pivot * 0.14;
      lShinRx -= Math.max(0, pivotWave) * 0.14 + pivot * 0.28;
      rShinRx -= Math.max(0, -pivotWave) * 0.14 + pivot * 0.26;
    } else if (moving && !air && Math.abs(turnRate) > 0.2) {
      const runBank = Math.max(-0.16, Math.min(0.16, -turnRate * 0.048));
      ubRz += runBank;
      hdRy += Math.max(-0.28, Math.min(0.28, turnRate * 0.09));
    }

    const strafeSplay = moving && !air ? (ctx?.moveStrafe ?? 0) * 0.14 * Math.sin(phase) : 0;

    if (g.upperBody) {
      g.upperBody.position.y = THREE.MathUtils.damp(g.upperBody.position.y, ubY, smooth, dt);
      g.upperBody.rotation.x = THREE.MathUtils.damp(g.upperBody.rotation.x, ubRx, smooth, dt);
      g.upperBody.rotation.y = THREE.MathUtils.damp(g.upperBody.rotation.y, ubRy, smooth, dt);
      g.upperBody.rotation.z = THREE.MathUtils.damp(g.upperBody.rotation.z, ubRz, smooth, dt);
    }
    if (g.headGroup) {
      g.headGroup.rotation.x = THREE.MathUtils.damp(g.headGroup.rotation.x, hdRx, smooth, dt);
      g.headGroup.rotation.y = THREE.MathUtils.damp(g.headGroup.rotation.y, hdRy, smooth, dt);
    }
    if (g.legs[0]) {
      g.legs[0].rotation.x = THREE.MathUtils.damp(g.legs[0].rotation.x, lLegRx, smooth, dt);
      g.legs[0].rotation.z = THREE.MathUtils.damp(g.legs[0].rotation.z, strafeSplay, smooth, dt);
    }
    if (g.legs[1]) {
      g.legs[1].rotation.x = THREE.MathUtils.damp(g.legs[1].rotation.x, rLegRx, smooth, dt);
      g.legs[1].rotation.z = THREE.MathUtils.damp(g.legs[1].rotation.z, -strafeSplay, smooth, dt);
    }
    if (g.shins?.[0]) g.shins[0].rotation.x = THREE.MathUtils.damp(g.shins[0].rotation.x, lShinRx, smooth, dt);
    if (g.shins?.[1]) g.shins[1].rotation.x = THREE.MathUtils.damp(g.shins[1].rotation.x, rShinRx, smooth, dt);
    if (g.feet?.[0]) g.feet[0].rotation.x = THREE.MathUtils.damp(g.feet[0].rotation.x, lFootRx, smooth, dt);
    if (g.feet?.[1]) g.feet[1].rotation.x = THREE.MathUtils.damp(g.feet[1].rotation.x, rFootRx, smooth, dt);

    if (g.rightArm) {
      g.rightArm.rotation.x = THREE.MathUtils.damp(g.rightArm.rotation.x, rArmRx, smooth, dt);
      g.rightArm.rotation.y = THREE.MathUtils.damp(g.rightArm.rotation.y, rArmRy, smooth, dt);
      g.rightArm.rotation.z = THREE.MathUtils.damp(g.rightArm.rotation.z, rArmRz, smooth, dt);
    }
    if (g.gun && !g.glbController) {
      g.gun.rotation.x = THREE.MathUtils.damp(g.gun.rotation.x, gunRx, smooth, dt);
      g.gun.rotation.y = THREE.MathUtils.damp(g.gun.rotation.y, gunRy, smooth, dt);
      g.gun.rotation.z = THREE.MathUtils.damp(g.gun.rotation.z, gunRz, smooth, dt);
    }

    if (g.leftArm) {
      if (useTwoHandLock && g.rightArm && g.gun && !g.glbController) {
        // Exact analytical two-handed grip: orient leftArm so its 5-finger left hand physically holds the rifle barrel handguard!
        g.rightArm.updateMatrix();
        g.gun.updateMatrix();
        this._procGuardPt
          .set(0, -0.025, -0.26)
          .applyMatrix4(g.gun.matrix)
          .applyMatrix4(g.rightArm.matrix);
        this._procLeftDir.subVectors(this._procGuardPt, g.leftArm.position);
        if (this._procLeftDir.lengthSq() > 0.0001) {
          this._procLeftDir.normalize();
          this._procLeftQuat.setFromUnitVectors(this._procHandRestDir, this._procLeftDir);
          const alpha = 1 - Math.exp(-smooth * dt);
          g.leftArm.quaternion.slerp(this._procLeftQuat, alpha);
        }
      } else {
        g.leftArm.rotation.x = THREE.MathUtils.damp(g.leftArm.rotation.x, lArmRx, smooth, dt);
        g.leftArm.rotation.y = THREE.MathUtils.damp(g.leftArm.rotation.y, lArmRy, smooth, dt);
        g.leftArm.rotation.z = THREE.MathUtils.damp(g.leftArm.rotation.z, lArmRz, smooth, dt);
      }
    }
  }

  private readonly _procHandRestDir = new THREE.Vector3(0.02, -0.54, -0.17).normalize();
  private readonly _procGuardPt = new THREE.Vector3();
  private readonly _procLeftDir = new THREE.Vector3();
  private readonly _procLeftQuat = new THREE.Quaternion();

  private detectSurfaceAt(x: number, y: number, z: number): FootstepSurface {
    const groundY = this.world.groundHeight(x, z);
    if (y > Math.max(0, groundY) + 4.2) {
      return 'metal';
    }
    if (y > Math.max(this.world.waterLevel + 0.15, groundY) + 0.32) {
      return 'wood';
    }
    // Detects BOTH lakes and rivers across all maps using real carved underwater basin depth!
    if (groundY < this.world.waterLevel - 0.03) {
      return 'water';
    }
    const roads = this.world.roadSegments;
    for (let i = 0; i < roads.length; i++) {
      const seg = roads[i];
      const vx = seg.x2 - seg.x1;
      const vz = seg.z2 - seg.z1;
      const lenSq = vx * vx + vz * vz;
      if (lenSq < 0.01) continue;
      let t = ((x - seg.x1) * vx + (z - seg.z1) * vz) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const px = seg.x1 + t * vx;
      const pz = seg.z1 + t * vz;
      const halfW = seg.w * 0.56;
      const dx = x - px;
      const dz = z - pz;
      if (dx * dx + dz * dz <= halfW * halfW) {
        return seg.bridge ? 'wood' : 'road';
      }
    }
    const half = this.world.halfSize;
    if (Math.abs(x) > half - 26 || Math.abs(z) > half - 26) {
      return 'sand';
    }
    return 'grass';
  }

  private emitHud(force = false): void {
    if (!this.inMatch || !this.player) return;
    const nowMs = performance.now();
    const minBurstMs = this.isCoarse || this.isAndroid || this.isIos || this.perfAutoTier >= 1 ? 72 : 46;
    if (!force && nowMs - this.lastHudEmitAtMs < minBurstMs) {
      this.hudDirty = true;
      return;
    }
    this.hudDirty = false;
    this.lastHudEmitAtMs = nowMs;
    this.hudEmitTimer = 0;
    const p = this.player;
    let alive = 0;
    for (let i = 0; i < this.actors.length; i++) {
      if (this.actors[i].hp > 0) alive++;
    }
    const b = (((-p.yaw * 180) / Math.PI) % 360 + 360) % 360;
    const dz = this.zoneRadius - Math.hypot(p.x - this.zoneCenter.x, p.z - this.zoneCenter.z);
    const zt = Math.max(0, Math.floor((this.zoneRadius - 18) / 2.4));

    let nv: VehicleObject | undefined;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const vdx = v.x - p.x;
      const vdz = v.z - p.z;
      if (vdx * vdx + vdz * vdz < 36) {
        nv = v;
        break;
      }
    }
    let nz = false;
    if (p.y < 3) {
      for (let i = 0; i < this.world.ziplines.length; i++) {
        const z = this.world.ziplines[i];
        const ax = z.a[0] - p.x;
        const az = z.a[2] - p.z;
        const bx = z.b[0] - p.x;
        const bz = z.b[2] - p.z;
        if (ax * ax + az * az < 20.25 || bx * bx + bz * bz < 20.25) {
          nz = true;
          break;
        }
      }
    }

    let nearVm: VendingMachineDef | null = null;
    if (!p.air && !p.veh && !p.zip) {
      for (let i = 0; i < this.world.vendingMachines.length; i++) {
        const vm = this.world.vendingMachines[i];
        const dx = vm.x - p.x;
        const dz = vm.z - p.z;
        if (dx * dx + dz * dz < 20.25) {
          nearVm = vm;
          break;
        }
      }
    }
    this.nearbyVendingMachine = nearVm;
    if (this.vendingOpen && !nearVm) {
      this.vendingOpen = false;
      this.activeVendingMachine = null;
    }

    const ik = formatKeyLabel(this.loadout.keybinds.interact);
    const isTouchPrompt = Boolean(this.loadout.touchHud || this.isCoarse);
    let promptText = '';
    if (p.air === 1) promptText = isTouchPrompt ? 'Saltar da Aeronave' : `${ik} / Espaço: Saltar da Aeronave`;
    else if (p.air === 2) promptText = isTouchPrompt ? 'Abrir Paraquedas' : 'Espaço: Abrir paraquedas';
    else if (p.veh) promptText = isTouchPrompt ? `Sair · ${Math.abs(Math.round(p.veh.sp * 3.6))} km/h` : `${ik}: Sair · ${Math.abs(Math.round(p.veh.sp * 3.6))} km/h`;
    else if (p.zip) promptText = isTouchPrompt ? 'Soltar da tirolesa' : `${ik}: Soltar da tirolesa`;
    else if (p.nDeathLoot) {
      let iLeft = 0;
      for (let ii = 0; ii < p.nDeathLoot.items.length; ii++) {
        if (!p.nDeathLoot.items[ii].taken) iLeft++;
      }
      if (this.inspectingDeathBox === p.nDeathLoot) {
        promptText = `${ik}: Fechar Caixa Tática`;
      } else {
        promptText = `${ik}: Loot de ${p.nDeathLoot.ownerNick} (${iLeft} itens)`;
      }
    } else if (p.nd) {
      let iLeft = 0;
      for (let ii = 0; ii < p.nd.items.length; ii++) {
        if (!p.nd.items[ii].taken) iLeft++;
      }
      const themeLabel = TACTICAL_LOOT_THEMES[p.nd.themeIdx]?.label || 'Drop Tático';
      if (this.inspectingDrop === p.nd) {
        promptText = `${ik}: Fechar ${themeLabel}`;
      } else if (p.nd.smokeActive) {
        promptText = `${ik}: Abrir ${themeLabel} (${iLeft} itens · fumaça ativa)`;
      } else {
        promptText = `${ik}: Ver ${themeLabel} (Todos itens coletados · fumaça apagada)`;
      }
    }
    else if (p.nw) {
      const nwSkin = p.nw.skinIndex > 0 ? ` · ${WEAPON_SKINS[p.nw.skinIndex]?.n}` : '';
      promptText = `${ik}: Pegar ${WEAPONS[p.nw.w].n}${nwSkin} (${getWeaponCaliber(p.nw.w)})`;
    }
    else if (p.nDoor) promptText = `${ik}: ${p.nDoor.open ? 'Fechar Porta' : 'Abrir Porta'}`;
    else if (nv) promptText = `${ik}: Dirigir ${nv.car === 2 ? 'helicóptero' : nv.car === 1 ? 'carro' : 'moto'}`;
    else if (nearVm) promptText = `${ik}: ${this.vendingOpen ? 'Fechar Máquina de Venda' : `Máquina de Venda (${nearVm.locationName})`}`;
    else if (nz) promptText = `${ik}: Usar tirolesa`;
    else if (p.hid) promptText = 'Escondido no arbusto';

    const scoped = this.isScoped();
    const thermalActive = Boolean(scoped && (this.playerScopeVariant === 4 || this.playerScopeVariant === 5));
    const scopeZoomLabel = scoped
      ? this.playerScopeVariant === 5
        ? '8.0x IR'
        : this.playerScopeVariant === 4
          ? '4.0x IR'
          : (isSniperWeapon(p.w) ? ['6x', '4x', '8x'] : ['', '4x', '8x'])[this.loadout.sc]
      : p.ads && this.playerScopeVariant >= 1 && this.playerScopeVariant <= 3
        ? HOLO_SCOPES[this.playerScopeVariant].zoomLabel
        : '';

    // Project live FLIR Infrared Thermal Heat Signatures (enemies + zombies) onto screen when using 4x/8x Thermal Scope
    this.thermalTargetsScratch.length = 0;
    if (thermalActive && !this.spectating && !this.droneState) {
      const maxThermalRange = this.playerScopeVariant === 5 ? 360 : 250;
      const maxRangeSq = maxThermalRange * maxThermalRange;
      for (let i = 0; i < this.actors.length; i++) {
        const a = this.actors[i];
        if (a === p || a.team === p.team || a.hp <= 0 || a.air > 0) continue;
        const dx = a.x - p.x;
        const dz = a.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > maxRangeSq) continue;
        this._thermalProj.set(a.x, a.y + 1.15, a.z).project(this.camera);
        if (this._thermalProj.z >= -1 && this._thermalProj.z <= 1) {
          const sx = this._thermalProj.x * 0.5 + 0.5;
          const sy = -this._thermalProj.y * 0.5 + 0.5;
          if (sx >= 0.08 && sx <= 0.92 && sy >= 0.08 && sy <= 0.92) {
            const distM = Math.max(1, Math.round(Math.sqrt(dSq)));
            const zoomBoost = this.playerScopeVariant === 5 ? 1.55 : 1.05;
            this.thermalTargetsScratch.push({
              id: a.remoteId || a.n,
              x: sx,
              y: sy,
              distM,
              kind: 'enemy',
              hpPct: Math.max(0, Math.min(100, Math.round(a.hp))),
              sizePx: Math.max(18, Math.min(92, Math.round((820 / Math.max(10, distM)) * zoomBoost))),
            });
          }
        }
      }
      for (let zi = 0; zi < this.zombies.length; zi++) {
        const zb = this.zombies[zi];
        if (zb.hp <= 0) continue;
        const dx = zb.x - p.x;
        const dz = zb.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > maxRangeSq) continue;
        this._thermalProj.set(zb.x, zb.y + 1.1, zb.z).project(this.camera);
        if (this._thermalProj.z >= -1 && this._thermalProj.z <= 1) {
          const sx = this._thermalProj.x * 0.5 + 0.5;
          const sy = -this._thermalProj.y * 0.5 + 0.5;
          if (sx >= 0.08 && sx <= 0.92 && sy >= 0.08 && sy <= 0.92) {
            const distM = Math.max(1, Math.round(Math.sqrt(dSq)));
            const zoomBoost = this.playerScopeVariant === 5 ? 1.55 : 1.05;
            this.thermalTargetsScratch.push({
              id: zb.id,
              x: sx,
              y: sy,
              distM,
              kind: 'zombie',
              hpPct: Math.max(0, Math.min(100, Math.round((zb.hp / zb.maxHp) * 100))),
              sizePx: Math.max(18, Math.min(92, Math.round((780 / Math.max(10, distM)) * zoomBoost))),
            });
          }
        }
      }
    }
    const hr = this.loadout.hr ? HEROES[this.loadout.hr - 1] : null;

    const squadTeammates: SquadTeammateHud[] = [];
    let allyHudSlot = 0;
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a.team !== 0 || a === p) continue;
      const slotNumber = allyHudSlot + 1;
      const colorHex = SQUAD_SLOT_COLORS[allyHudSlot % SQUAD_SLOT_COLORS.length];
      allyHudSlot++;
      const id = a.friendId || a.n;
      const dx = a.x - p.x;
      const dz = a.z - p.z;
      const distanceM = Math.round(Math.hypot(dx, dz));
      const proj = a.hp > 0 && a.air !== 1 ? this.projectAllyToScreen(a) : null;
      const inVehicle = Boolean(a.veh);
      const airborne = a.air > 0;
      const statusLabel =
        a.hp <= 0
          ? 'Eliminado'
          : a.air === 1
            ? 'No avião'
            : a.air === 2 || a.air === 3
              ? 'Paraquedas'
              : inVehicle
                ? a.veh?.car === 2
                  ? 'Helicóptero'
                  : a.veh?.car === 1
                    ? 'Carro'
                    : 'Moto'
                : this.matchTime - a.ls < 1.8
                  ? 'Em combate'
                  : undefined;

      squadTeammates.push({
        id,
        nick: a.n,
        hp: Math.max(0, Math.round(a.hp)),
        alive: a.hp > 0,
        kills: a.botKills,
        distanceM,
        muted: this.voice.isPeerMuted(id) || this.voice.isPeerMuted(a.n),
        speaking: this.voice.isPeerSpeaking(id) || this.voice.isPeerSpeaking(a.n),
        hasElitePass: Boolean(a.remoteHasElitePass),
        verified: Boolean(a.remoteVerified),
        slotNumber,
        colorHex,
        locationName: this.resolveLocationName(a.x, a.z),
        compassDir: this.resolveCompassDir(dx, dz),
        statusLabel,
        inVehicle,
        airborne,
        isRealFriend: Boolean(a.remoteId),
        screenX: proj ? proj.screenX : 0.5,
        screenY: proj ? proj.screenY : 0.5,
        onScreen: proj ? proj.onScreen : false,
        edgeAngleDeg: proj ? proj.edgeAngleDeg : 0,
        nearCrosshair: proj ? proj.nearCrosshair : false,
      });
    }

    const spectateCandidates = this.spectating ? this.getSpectateCandidates() : [];
    const spectateActor = this.spectating ? this.getSpectateTarget() : null;
    const spectateTargetId = spectateActor
      ? spectateActor.remoteId || spectateActor.friendId || `bot_${spectateActor.n}`
      : '';
    const spectatorState: SpectatorHudState | null =
      this.spectating && spectateActor
        ? {
            active: true,
            targetId: spectateTargetId,
            targetNick: spectateActor.n,
            targetHero: spectateActor.heroLabel || 'Operador Tático',
            targetHp: Math.max(0, Math.round(spectateActor.hp)),
            targetArmor: Math.max(0, Math.round(spectateActor.ar)),
            targetKills: spectateActor.botKills || 0,
            targetWeaponIndex: spectateActor.w,
            targetWeaponName: spectateActor.w >= 0 ? WEAPONS[spectateActor.w]?.n || 'Armado' : 'Desarmado',
            targetElitePass: Boolean(spectateActor.remoteHasElitePass),
            targetIsBot: Boolean(spectateActor.bot),
            targetIsReal: Boolean(spectateActor.remoteId),
            likedTarget: this.spectateLikedIds.has(spectateTargetId),
            totalTargets: spectateCandidates.length,
            spectatorIndex: this.spectateTargetIdx,
          }
        : null;

    const isBrIsland = this.world.mapId === 'a_ilha' || this.world.mapId === 'bermuda' || this.world.mapId === 'ilha_tropical' || this.world.mapId === 'novo_recomeco';
    const dangerWarning = isBrIsland && this.dangerWarningLeft > 0;
    const dangerActive = isBrIsland && !dangerWarning && this.dangerActiveLeft > 0;
    const insideDanger =
      (dangerWarning || dangerActive) &&
      Math.hypot(p.x - this.dangerCenterX, p.z - this.dangerCenterZ) <= this.dangerRadius;

    const activeInspectedDrop: DropInspectorHud | null = this.inspectingDeathBox
      ? {
          dropId: this.inspectingDeathBox.id,
          sourceType: 'elite_death',
          ownerNick: this.inspectingDeathBox.ownerNick,
          lootThemeLabel: TACTICAL_LOOT_THEMES[this.inspectingDeathBox.themeIdx]?.label || 'VANGUARDA TÁTICA',
          lootAccent: TACTICAL_LOOT_THEMES[this.inspectingDeathBox.themeIdx]?.cssAccent || '#facc15',
          smokeActive: false,
          itemsRemaining: this.inspectingDeathBox.items.filter((it) => !it.taken).length,
          weaponsRemaining: this.inspectingDeathBox.items.filter((it) => it.kind === 'weapon' && !it.taken).length,
          items: this.inspectingDeathBox.items.map((it) => ({ ...it })),
        }
      : this.inspectingDrop
        ? {
            dropId: this.inspectingDrop.id,
            sourceType: 'drop',
            lootThemeLabel: TACTICAL_LOOT_THEMES[this.inspectingDrop.themeIdx]?.label || 'VANGUARDA TÁTICA',
            lootAccent: TACTICAL_LOOT_THEMES[this.inspectingDrop.themeIdx]?.cssAccent || '#facc15',
            smokeActive: this.inspectingDrop.smokeActive,
            itemsRemaining: this.inspectingDrop.items.filter((it) => !it.taken).length,
            weaponsRemaining: this.inspectingDrop.items.filter((it) => it.kind === 'weapon' && !it.taken).length,
            items: this.inspectingDrop.items.map((it) => ({ ...it })),
          }
        : null;

    const curArmor = Math.max(0, p.ar);
    if (curArmor > this.playerVestMax) {
      this.playerVestMax = curArmor >= 75 ? 100 : curArmor >= 50 ? 75 : curArmor >= 25 ? 50 : 25;
    } else if (curArmor <= 0) {
      this.playerVestMax = 0;
    }
    const effectiveArmorMax = this.playerVestMax > 0 ? this.playerVestMax : 100;
    const vestTier: 0 | 1 | 2 | 3 | 4 =
      curArmor <= 0
        ? 0
        : this.playerVestMax >= 100
          ? 4
          : this.playerVestMax >= 75
            ? 3
            : this.playerVestMax >= 50
              ? 2
              : 1;
    const vestDurabilityPct =
      curArmor <= 0 ? 0 : Math.max(1, Math.min(100, Math.round((curArmor / effectiveArmorMax) * 100)));

    this.callbacks.onHudUpdate({
      alive,
      total: this.actors.length,
      kills: this.kills,
      headshots: this.headshots,
      damageDealt: Math.round(this.damageDealt),
      hp: Math.max(0, p.hp),
      maxHp: p.maxHp ?? this.activeCustomRules?.maxHp ?? 100,
      armor: curArmor,
      armorMax: effectiveArmorMax,
      vestTier,
      vestDurabilityPct,
      backpackLevel: p.backpackLevel,
      backpackName: BACKPACK_CONFIGS[p.backpackLevel].name,
      weaponIndex: p.w,
      activeCaliber: p.w >= 0 ? getWeaponCaliber(p.w) : '',
      loadoutSlots: p.lo,
      ammo: [...(p.am as number[])],
      reserve: [...p.rs],
      ammoByCaliber: { ...p.ammoReserve },
      reloading: p.rl > 0 && p.w >= 0 ? 1 - p.rl / this.getEffectiveReloadTime(p.w) : 0,
      healing: p.hl > 0 ? 1 - p.hl / 2 : 0,
      grenades: p.gr,
      smokeGrenades: p.smokeGr,
      medkits: p.med,
      iceWalls: p.ic,
      drones: this.playerDrones,
      droneActive: Boolean(this.droneState),
      droneTimeLeft: this.droneState ? Math.max(0, Number(this.droneState.timeLeft.toFixed(1))) : 0,
      droneMarkedCount: this.droneMarks.size,
      droneAltitude: this.droneState
        ? Math.max(0, Math.round(this.droneState.y - this.world.groundHeight(this.droneState.x, this.droneState.z)))
        : 0,
      crouching: Boolean(p.cr),
      sprinting: this.sprintingNow,
      autoSprint: this.autoSprint,
      ads: Boolean(p.ads),
      scoped,
      scopeZoomLabel,
      peekDir: this.peekDir,
      breathPct: Math.round(this.breathStamina * 100),
      breathHolding: this.breathHolding,
      thermalActive,
      thermalTargets: this.thermalTargetsScratch.slice(),
      zombiesAlive: this.zombies.length,
      inVehicle: Boolean(p.veh),
      vehicleType: p.veh ? (p.veh.car === 2 ? 'heli' : p.veh.car === 1 ? 'car' : 'moto') : null,
      vehicleName: p.veh
        ? p.veh.car === 2
          ? 'Helicóptero Apache AH-64'
          : p.veh.car === 1
            ? 'Viatura Blindada V8 Turbo'
            : 'Superbike 1000cc Sport'
        : '',
      vehicleSpeedKmh: p.veh ? Math.abs(Math.round(p.veh.sp * 3.6)) : 0,
      vehicleMaxSpeedKmh: p.veh ? Math.round(p.veh.m * 3.6) : 100,
      vehicleFuelPct: p.veh ? Math.round((p.veh.fuel / p.veh.maxFuel) * 100) : 100,
      vehicleHpPct: p.veh ? Math.round((p.veh.hp / Math.max(1, p.veh.maxHp)) * 100) : 100,
      vehicleRpmPct: p.veh ? this.vehicleRpmPct : 0,
      vehicleGear: p.veh ? this.vehicleGearLabel : 'N',
      vehicleNitroPct: p.veh ? Math.round(this.vehicleNitro) : 100,
      vehicleBoosting: p.veh ? this.vehicleBoostingNow : false,
      onZipline: Boolean(p.zip),
      airState: p.air,
      altitude: Math.max(0, Math.round(p.y)),
      groundAltitude: Math.max(0, Math.round(p.y - this.world.groundHeight(p.x, p.z))),
      dropSpeedKmh: p.air > 1 ? Math.round(Math.hypot(p.ux, p.vy, p.uz) * 3.6) : 0,
      hiddenInBush: p.hid,
      bearingDeg: Math.floor(b),
      compassDir: ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(b / 45) % 8],
      hourText: `${String(Math.floor(this.currentHour)).padStart(2, '0')}h`,
      zoneDistance: Math.floor(dz),
      zoneSecondsLeft: zt,
      outsideZone: dz < 0,
      dangerZone: {
        enabled: isBrIsland,
        warning: dangerWarning,
        active: dangerActive,
        secondsToNext: Math.max(0, Math.ceil(this.nextDangerAt - this.matchTime)),
        secondsLeft: dangerWarning ? Math.ceil(this.dangerWarningLeft) : Math.ceil(this.dangerActiveLeft),
        insidePlayer: insideDanger,
        sheltered: this.isActorSheltered(p),
      },
      promptText,
      canInteract: Boolean(nv || nz || nearVm || p.veh || p.zip || p.air || p.nw || p.nd || p.nDeathLoot || p.nDoor),
      cameraMode: this.cameraMode,
      crosshairSpread: (p.L ? 8 : 0) + p.kick * 12 + (p.ads ? -4 : 0) + (p.cr ? -2 : 0),
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      damageDirectionRad: this.damageDirRad,
      nearbyThreats: (() => {
        const list = this.nearbyThreatsScratch;
        list.length = 0;
        for (let i = 0; i < this.actors.length; i++) {
          const a = this.actors[i];
          if (a === p || a.team === p.team || a.hp <= 0 || a.air > 0) continue;
          const dx = a.x - p.x;
          const dz = a.z - p.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 55) continue;
          const worldYaw = Math.atan2(-dx, -dz);
          const relRad = -(worldYaw - p.yaw);
          const firedRecently = this.matchTime - (a.ls ?? -99) < 2.2;
          const kind: NearbyThreatCue['kind'] = firedRecently
            ? 'gunshot'
            : a.veh
              ? 'vehicle'
              : dist < 28 && a.L
                ? 'sprint'
                : 'footstep';
          const intensity = Math.max(0.28, Math.min(1, 1 - dist / 55));
          list.push({
            id: a.remoteId || a.friendId || `e_${i}`,
            relRad,
            distM: Math.round(dist),
            kind,
            intensity,
          });
        }
        list.sort((a, b) => a.distM - b.distM);
        if (list.length > 5) list.length = 5;
        return list.map((item) => ({ ...item }));
      })(),
      nearestThreatDistM: this.nearbyThreatsScratch.length > 0 ? this.nearbyThreatsScratch[0].distM : null,
      bannerMessage: this.bannerMessage,
      streakMessage: this.streakMessage,
      codmMedal: this.codmMedalTimer > 0 ? this.codmMedal : null,
      killBannerActive: this.killBannerTimer > 0,
      killBannerGoldenSkull: this.killBannerTimer > 0 && this.killBannerGoldenSkull,
      killBannerSkinName: this.killBannerTimer > 0 ? this.killBannerSkinName : '',
      glooPreviewActive: this.glooPreviewActive,
      fps: this.currentFps,
      frameTimeMs: Math.round(this.framePacing.ewmaFrameMs * 10) / 10,
      fpsAvg: Math.max(1, Math.round(1000 / Math.max(4, this.framePacing.ewmaFrameMs))),
      fpsTarget: this.loadout.targetFps ?? 120,
      fpsStabilityPct: Math.max(60, Math.min(100, Math.round((1 - this.framePacing.stutterRatio * 2.4) * 100))),
      fpsQuality:
        this.currentFps >= ((this.loadout.targetFps ?? 120) >= 120 ? 85 : (this.loadout.targetFps ?? 120) >= 90 ? 72 : 55) &&
        this.framePacing.stutterRatio < 0.08
          ? 'ultra'
          : this.currentFps >= ((this.loadout.targetFps ?? 120) >= 120 ? 55 : 45)
            ? 'pro'
            : this.perfAutoTier > 0
              ? 'boost'
              : 'stable',
      graphicsTierLabel: ['BAIXO', 'MÉDIO', 'ALTO', 'ULTRA'][this.loadout.q] ?? 'ALTO',
      pingMs: this.mpClient?.latencyMs ?? undefined,
      pingJitterMs: this.mpClient?.jitterMs ?? 0,
      netQuality: this.mpClient
        ? this.mpClient.isConnected()
          ? this.mpClient.netQuality
          : this.mpClient.latencyMs !== null
            ? this.mpClient.netQuality
            : 'reconnecting'
        : undefined,
      netConnected: Boolean(this.mpClient && (this.mpClient.isConnected() || this.mpClient.latencyMs !== null)),
      netStabilityPct: this.mpClient?.packetStabilityPct ?? 100,
      renderResLabel: `${Math.round((this.viewportW || getLogicalViewportSize().width) * this.getPixelRatioBase() * this.drs)}px`,
      hasSilencer: this.playerHasSilencer,
      silencer: this.playerHasSilencer && this.playerSilencerActive,
      scopeLevel: this.loadout.sc,
      scopeVariant: this.playerScopeVariant,
      unlockedScopes: [...this.unlockedScopes],
      scopeLabel: HOLO_SCOPES[this.playerScopeVariant]?.shortLabel || 'Ferro',
      stockLevel: this.playerStockLevel,
      stockLabel: STOCK_TIERS[this.playerStockLevel]?.shortLabel || 'Base',
      magLevel: this.playerMagLevel,
      magLabel: MAG_TIERS[this.playerMagLevel]?.shortLabel || 'Pente Base',
      playerName: p.n,
      hasElitePass: this.hasElitePass,
      heroLabel: hr?.n || '',
      bannerBg: BANNERS[this.loadout.bn]?.bg || BANNERS[0].bg,
      bannerIndex: this.loadout.bn,
      verified: this.loadout.vf,
      weaponSkinColor: hexCss(WEAPON_SKINS[this.resolvePlayerWeaponSkin(p.w)]?.c || 0x222222),
      activeWeaponSkinGlow: Boolean(WEAPON_SKINS[this.resolvePlayerWeaponSkin(p.w)]?.isGlowing),
      activeWeaponSkinName: WEAPON_SKINS[this.resolvePlayerWeaponSkin(p.w)]?.n || 'Padrão',
      activeWeaponSkinIndex: this.resolvePlayerWeaponSkin(p.w),
      activeWeaponRoyaleLegendary: Boolean(WEAPON_SKINS[this.resolvePlayerWeaponSkin(p.w)]?.isRoyaleLegendary),
      weaponSlotSkins: {
        ...(p.lo[0] >= 0 ? { [p.lo[0]]: this.resolvePlayerWeaponSkin(p.lo[0]) } : {}),
        ...(p.lo[1] >= 0 ? { [p.lo[1]]: this.resolvePlayerWeaponSkin(p.lo[1]) } : {}),
        ...(p.lo[2] >= 0 ? { [p.lo[2]]: this.resolvePlayerWeaponSkin(p.lo[2]) } : {}),
      },
      paused: this.paused,
      pointerLocked: Boolean(document.pointerLockElement),
      activePingCount: this.enemyPings.length,
      weatherLabel: this.currentWeatherLabel,
      weatherIndex: this.weatherBlend >= 0.5 ? this.weatherTo : this.weatherFrom,
      visibilityPct: this.currentVisibilityPct,
      renderDistMeters: this.currentRenderDistMeters,
      squadTeammates,
      voice: this.voice.getHudSnapshot(),
      matchMode: this.loadout.matchMode,
      gameFormat: (this.trainingMode ? 'training' : this.clashActive ? this.clashFormat : 'br') as GameFormat,
      mapId: this.world.mapId,
      mapHalfSize: this.world.halfSize,
      roomId: this.activeRoomId || undefined,
      flashbangs: p.flashGr ?? 0,
      molotovs: p.molotovGr ?? 0,
      flashBlindAlpha: this.flashBlindAlpha,
      sliding: this.slideTimer > 0,
      vaulting: this.vaultTimer > 0,
      downed: p.downed
        ? {
            isDowned: true,
            bleedoutPct: Math.max(0, Math.round(p.bleedHp ?? 100)),
            beingRevivedBy: this.reviverName ?? null,
            reviveProgressPct: Math.round(this.reviveProgress * 100),
            nearbyDownedAllyNick: null,
            revivingAllyPct: 0,
          }
        : null,
      killcam: this.spectating ? this.lastKillcamRecap : null,
      training: this.trainingMode ? this.combatUpgrades.getTrainingMetrics() : null,
      customRoomCode: this.activeCustomRules?.roomCode,
      autoFpsScalePct: Math.round(this.drs * 100),
      realPlayersCount: 1 + this.actors.filter((a) => Boolean(a.remoteId) && a.hp > 0).length,
      spectatorsCount: this.spectatorsCount,
      matchLikes: this.matchLikes,
      activeEmoteId: this.matchEmoteId,
      matchTokens: this.matchTokens,
      vendingOpen: this.vendingOpen,
      vendingItems: this.vendingOpen ? VENDING_SHOP_ITEMS : undefined,
      vendingLocationName: this.activeVendingMachine?.locationName,
      jumpPadFlying: this.jumpPadAirTimer > 0.05,
      worldEvent: !this.prematchActive && !this.trainingMode && !this.clashActive
        ? this.worldEvents2027?.getHudState(p.x, p.z) ?? null
        : null,
      tacticalContract:
        this.bountyTargetActor && this.bountyTargetActor.hp > 0 && this.bountyTimer > 0
          ? {
              active: true,
              kind: 'bounty',
              title: 'Contrato Caçador',
              targetName: this.bountyTargetActor.n,
              distM: Math.round(Math.hypot(this.bountyTargetActor.x - p.x, this.bountyTargetActor.z - p.z)),
              timeLeftSec: Math.max(0, Math.ceil(this.bountyTimer)),
              rewardTokens: 450,
              x: this.bountyTargetActor.x,
              z: this.bountyTargetActor.z,
            }
          : null,
      tacticalReloadActive: p.rl > 0 && this.tacticalReloadActive,
      vehicleLeanOut: Boolean(p.veh && this.vehicleLeanOut),
      killcamReplayActive: Boolean(this.spectating && this.killcamReplayTimer > 0),
      spectator: spectatorState,
      clash: this.clashActive
        ? {
            active: true,
            round: this.clashRound,
            maxRounds: this.clashMaxRounds,
            winsA: this.clashWinsA,
            winsB: this.clashWinsB,
            aliveA: this.actors.filter((a) => a.team === 0 && a.hp > 0).length,
            aliveB: this.actors.filter((a) => a.team !== 0 && a.hp > 0).length,
            phase: this.clashPhase,
            phaseSecondsLeft: Math.max(0, Math.ceil(this.clashPhaseTimer)),
            cash: this.clashCash,
            shopOpen: this.clashShopOpen,
            teamSize: this.clashTeamSize,
            modeLabel: this.clashTeamSize === 1 ? 'X1' : this.clashTeamSize === 2 ? '2v2' : '4v4',
            arenaName: this.clashArenaName,
          }
        : undefined,
      nearbyLoot: (() => {
        if (p.hp <= 0 || p.air > 0 || p.veh) return [];
        const items: NearbyGroundLootHud[] = [];
        const radSq = 64; // 8m quick-loot scan radius
        for (let i = 0; i < this.groundWeapons.length; i++) {
          const gw = this.groundWeapons[i];
          const dx = gw.x - p.x;
          const dz = gw.z - p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > radSq || Math.abs(gw.y - p.y) > 3.2) continue;
          const wDef = WEAPONS[gw.w];
          if (!wDef) continue;
          const skinLabel = gw.skinIndex > 0 ? ` · ${WEAPON_SKINS[gw.skinIndex]?.n || ''}` : '';
          items.push({
            uid: `gw:${i}`,
            source: 'weapon',
            name: wDef.n,
            detail: `${getWeaponCaliber(gw.w)} · Dano ${wDef.dmg}${skinLabel}`,
            distM: Number(Math.sqrt(dSq).toFixed(1)),
            weaponIndex: gw.w,
            skinIndex: gw.skinIndex,
          });
        }
        for (let i = 0; i < this.consumablePickups.length; i++) {
          const cp = this.consumablePickups[i];
          const dx = cp.x - p.x;
          const dz = cp.z - p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > radSq || Math.abs(cp.y - p.y) > 3.2) continue;
          const labelMap: Record<typeof cp.kind, [string, string]> = {
            silencer: ['Supressor SOCOM QDC', 'Titânio · Disparo subsônico'],
            medkit: ['Kit Médico', 'Restaura +55 HP'],
            frag: ['Granada M67', 'Explosivo de fragmentação'],
            smoke: ['Granada de Fumaça', 'Cortina tática 14s'],
            ice_wall: ['Parede de Gelo', 'Cobertura instantânea'],
          };
          const [name, detail] = labelMap[cp.kind];
          items.push({
            uid: `cp:${i}`,
            source: 'consumable',
            name,
            detail,
            distM: Number(Math.sqrt(dSq).toFixed(1)),
            itemKind: cp.kind,
          });
        }
        for (let i = 0; i < this.attachmentPickups.length; i++) {
          const att = this.attachmentPickups[i];
          const dx = att.x - p.x;
          const dz = att.z - p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > radSq || Math.abs(att.y - p.y) > 3.2) continue;
          const name =
            att.category === 'scope'
              ? HOLO_SCOPES[att.value as HoloScopeType]?.shortLabel || `Mira Nv.${att.value}`
              : att.category === 'stock'
                ? STOCK_TIERS[att.value as AttachmentTier]?.shortLabel || `Coronha Nv.${att.value}`
                : MAG_TIERS[att.value as AttachmentTier]?.shortLabel || `Carregador Nv.${att.value}`;
          items.push({
            uid: `att:${i}`,
            source: 'attachment',
            name,
            detail: att.category === 'scope' ? 'Óptica tática' : att.category === 'stock' ? 'Redução de recuo' : 'Mais capacidade',
            distM: Number(Math.sqrt(dSq).toFixed(1)),
            attachCategory: att.category,
            attachValue: att.value,
          });
        }
        for (let i = 0; i < this.ammoPickups.length; i++) {
          const ap = this.ammoPickups[i];
          const dx = ap.x - p.x;
          const dz = ap.z - p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > radSq || Math.abs(ap.y - p.y) > 3.2) continue;
          items.push({
            uid: `ap:${i}`,
            source: 'ammo',
            name: `Munição ${ap.caliber}`,
            detail: `+${ap.amount} projéteis · ${AMMO_TYPES[ap.caliber].weaponsLabel}`,
            distM: Number(Math.sqrt(dSq).toFixed(1)),
            ammoCaliber: ap.caliber,
            amount: ap.amount,
          });
        }
        for (let i = 0; i < this.backpackPickups.length; i++) {
          const bp = this.backpackPickups[i];
          const dx = bp.x - p.x;
          const dz = bp.z - p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > radSq || Math.abs(bp.y - p.y) > 3.2) continue;
          items.push({
            uid: `bp:${i}`,
            source: 'backpack',
            name: BACKPACK_CONFIGS[bp.level].name,
            detail: 'Aumenta capacidade de carga',
            distM: Number(Math.sqrt(dSq).toFixed(1)),
            backpackLevel: bp.level,
          });
        }
        for (let i = 0; i < this.dronePickups.length; i++) {
          const dp = this.dronePickups[i];
          const dx = dp.x - p.x;
          const dz = dp.z - p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > radSq || Math.abs(dp.y - p.y) > 3.2) continue;
          items.push({
            uid: `dp:${i}`,
            source: 'drone',
            name: 'Drone Recon Tático',
            detail: 'Voo 15s · Marca inimigos no radar',
            distM: Number(Math.sqrt(dSq).toFixed(1)),
          });
        }
        items.sort((a, b) => a.distM - b.distM);
        return items.slice(0, 12);
      })(),
      currentLocationName: this.prematchActive ? 'Ilha de Embarque · EDON' : this.resolveLocationName(p.x, p.z),
      activeDrop: activeInspectedDrop,
      prematch: this.prematchActive
        ? {
            active: true,
            secondsLeft: Math.max(0, Math.ceil(this.prematchTimer)),
            totalSeconds: this.prematchTotalSeconds,
            playersReady: this.actors.length,
            totalPlayers: this.actors.length,
            boarding: this.prematchBoarding,
            mapName: getMapMeta(this.world.mapId).name,
            modeLabel: this.loadout.matchMode === 'ranked' ? 'Rankeada' : 'Clássica',
          }
        : null,
    });
  }

  private resolveLocationName(x: number, z: number): string {
    let bestName = getMapMeta(this.world.mapId).name;
    let bestDist = this.clashActive ? 90 : 175;
    for (let i = 0; i < this.world.pois.length; i++) {
      const poi = this.world.pois[i];
      const d = Math.hypot(poi.x - x, poi.z - z);
      if (d < bestDist) {
        bestDist = d;
        bestName = poi.name;
      }
    }
    return bestName;
  }

  private resolveCompassDir(dx: number, dz: number): string {
    if (Math.hypot(dx, dz) < 3) return 'Perto';
    const deg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
    const dirs = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
    return dirs[Math.round(deg / 45) % 8];
  }

  private projectAllyToScreen(a: Actor, out = this._allyScreenScratch): typeof this._allyScreenScratch {
    const headY = a.veh
      ? a.y + (a.veh.car === 2 ? 3.1 : 2.35)
      : a.air === 3
        ? a.y + 2.55
        : a.y + (a.cr ? 1.54 : 2.24);
    this._allyCamSpace.set(a.x, headY, a.z).applyMatrix4(this.camera.matrixWorldInverse);
    const inFront = this._allyCamSpace.z < -0.25;

    this._allyProj.set(a.x, headY, a.z).project(this.camera);
    const sx = this._allyProj.x * 0.5 + 0.5;
    const sy = -this._allyProj.y * 0.5 + 0.5;
    const onScreen = inFront && sx >= 0.035 && sx <= 0.965 && sy >= 0.055 && sy <= 0.925;

    if (onScreen) {
      out.screenX = sx;
      out.screenY = sy;
      out.onScreen = true;
      out.edgeAngleDeg = 0;
      const dist = this.player ? Math.hypot(a.x - this.player.x, a.z - this.player.z) : 20;
      out.scale = Math.max(0.76, Math.min(1.0, 1.04 - dist * 0.0022));
      const crossDist = Math.hypot(sx - 0.5, sy - 0.5);
      out.nearCrosshair = crossDist < (this.player?.ads ? 0.14 : 0.075);
      return out;
    }

    // Off-screen or behind camera: compute exact 360-deg direction in camera-local screen space
    let cx = this._allyCamSpace.x;
    let cy = -this._allyCamSpace.y;
    const mag = Math.hypot(cx, cy);
    if (mag < 0.001) {
      cx = 0;
      cy = 1;
    } else {
      cx /= mag;
      cy /= mag;
    }
    const rx = 0.43;
    const ry = 0.37;
    const tx = Math.abs(cx) > 1e-4 ? rx / Math.abs(cx) : 999;
    const ty = Math.abs(cy) > 1e-4 ? ry / Math.abs(cy) : 999;
    const t = Math.min(tx, ty);
    out.screenX = 0.5 + cx * t;
    out.screenY = 0.5 + cy * t;
    out.onScreen = false;
    out.edgeAngleDeg = Math.atan2(cy, cx) * (180 / Math.PI);
    out.scale = 1;
    out.nearCrosshair = false;
    return out;
  }

  private syncTeammateOverlayDom(): void {
    const root = this.teammateOverlayEl;
    const p = this.player;
    if (!root || !p || !this.inMatch || this.paused || this.spectating) return;
    const children = root.children;
    if (children.length === 0) return;

    // Use cached viewport dimensions (ZERO forced synchronous DOM layout reflow per frame!)
    const vw = this.viewportW;
    const vh = this.viewportH;
    if (!vw || !vh) return;

    for (let i = 0; i < children.length; i++) {
      const el = children[i] as HTMLElement;
      const allyId = el.dataset.allyId;
      if (!allyId) continue;

      let matched: Actor | null = null;
      for (let j = 0; j < this.actors.length; j++) {
        const a = this.actors[j];
        if (a.team === 0 && a !== p && (a.friendId || a.n) === allyId) {
          matched = a;
          break;
        }
      }

      if (!matched || matched.hp <= 0 || matched.air === 1) {
        if (el.style.opacity !== '0') el.style.opacity = '0';
        continue;
      }

      const proj = this.projectAllyToScreen(matched);
      const px = Math.round(proj.screenX * vw * 2) * 0.5;
      const py = Math.round(proj.screenY * vh * 2) * 0.5;
      const nextTransform = `translate3d(${px}px, ${py}px, 0)`;
      if (el.style.transform !== nextTransform) {
        el.style.transform = nextTransform;
      }

      const nextOpacity = proj.onScreen && proj.nearCrosshair ? '0.38' : '1';
      if (el.style.opacity !== nextOpacity) el.style.opacity = nextOpacity;

      const onEl = el.firstElementChild as HTMLElement | null;
      const offEl = onEl?.nextElementSibling as HTMLElement | null;
      if (onEl && offEl) {
        if (proj.onScreen) {
          if (onEl.style.display !== 'flex') onEl.style.display = 'flex';
          if (offEl.style.display !== 'none') offEl.style.display = 'none';
          const onT = `translate(-50%, -100%) scale(${proj.scale.toFixed(2)})`;
          if (onEl.style.transform !== onT) onEl.style.transform = onT;
        } else {
          if (onEl.style.display !== 'none') onEl.style.display = 'none';
          if (offEl.style.display !== 'flex') offEl.style.display = 'flex';
          const arrowEl = offEl.firstElementChild as HTMLElement | null;
          if (arrowEl) {
            const rotT = `rotate(${proj.edgeAngleDeg.toFixed(1)}deg)`;
            if (arrowEl.style.transform !== rotT) arrowEl.style.transform = rotT;
          }
        }
      }
    }
  }

  private syncLobbyNameplatesDom(): void {
    const root = this.lobbyNameplateOverlayEl;
    if (!root) return;
    if (this.inMatch || this.introDropActive) {
      if (root.style.opacity !== '0') root.style.opacity = '0';
      return;
    }
    if (root.style.opacity !== '1') root.style.opacity = '1';
    // Use cached viewport dimensions (ZERO forced synchronous DOM layout reflow per frame!)
    const vw = this.viewportW;
    const vh = this.viewportH;
    if (!vw || !vh) return;

    const children = root.children;
    for (let i = 0; i < children.length; i++) {
      const el = children[i] as HTMLElement;
      const slot = el.dataset.lobbySlot;
      let target: CharacterGroup | null = null;
      if (slot === 'self') {
        target = this.lobbyPreview;
      } else if (slot?.startsWith('squad_')) {
        const idx = Number(slot.slice(6));
        target = Number.isFinite(idx) ? (this.lobbySquadActors[idx] ?? null) : null;
      }
      if (!target || !target.visible) {
        if (el.style.opacity !== '0') el.style.opacity = '0';
        continue;
      }
      this._lobbyProj.set(target.position.x, target.position.y + 2.08, target.position.z);
      this._lobbyCamSpace.copy(this._lobbyProj).applyMatrix4(this.camera.matrixWorldInverse);
      if (this._lobbyCamSpace.z >= -0.25) {
        if (el.style.opacity !== '0') el.style.opacity = '0';
        continue;
      }
      this._lobbyProj.project(this.camera);
      const sx = Math.round((this._lobbyProj.x * 0.5 + 0.5) * vw * 2) * 0.5;
      const sy = Math.round((-this._lobbyProj.y * 0.5 + 0.5) * vh * 2) * 0.5;
      if (sx < -80 || sx > vw + 80 || sy < -60 || sy > vh + 60) {
        if (el.style.opacity !== '0') el.style.opacity = '0';
        continue;
      }
      const dist = Math.max(2.6, -this._lobbyCamSpace.z);
      const scale = slot === 'self' ? 1 : Math.max(0.76, Math.min(0.92, 4.4 / dist));
      const nextTransform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%) scale(${scale.toFixed(2)})`;
      if (el.style.transform !== nextTransform) {
        el.style.transform = nextTransform;
      }
      if (el.style.opacity !== '1') el.style.opacity = '1';
    }
  }

  private handleResize = (): void => {
    const logical = getLogicalViewportSize();
    const w = this.container.clientWidth || logical.width;
    const h = this.container.clientHeight || logical.height;
    if (!w || !h) return;
    this.viewportW = w;
    this.viewportH = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    if (this.composer && (this.lastComposerW !== w || this.lastComposerH !== h || Math.abs(this.lastComposerPr - pr) > 0.04)) {
      this.lastComposerW = w;
      this.lastComposerH = h;
      this.lastComposerPr = pr;
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      const bloomScale = 0.25;
      this.bloomPass.resolution.set(Math.max(1, Math.floor(w * bloomScale)), Math.max(1, Math.floor(h * bloomScale)));
    }
    if (this.tacticalPostPass) {
      this.tacticalPostPass.uniforms.uResolution.value.set(Math.max(1, w * pr), Math.max(1, h * pr));
    }
  };

  private onViewportChange = (): void => {
    this.handleResize();
    window.setTimeout(this.handleResize, 120);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.inMatch) return;
    const k = e.key.toLowerCase();
    if (k === 'escape' || k === 'p') {
      if ((this.inspectingDrop || this.inspectingDeathBox) && k === 'escape') {
        this.closeDropInspector();
        return;
      }
      if (this.clashShopOpen && k === 'escape') {
        this.clashShopOpen = false;
        this.emitHud();
        return;
      }
      if (!document.pointerLockElement) {
        this.setPaused(!this.paused);
      }
      return;
    }
    if (this.paused) return;

    if (!this.keys[k]) {
      const kb = this.loadout.keybinds;
      if (k === 'b' && this.clashActive) {
        this.toggleClashShop();
      } else if (this.player?.ads && !this.player.veh && k === 'q') {
        this.setPeek(-1);
      } else if (this.player?.ads && !this.player.veh && k === 'e') {
        this.setPeek(1);
      } else if ((k === '[' || k === 'arrowleft') && !this.player?.veh) {
        this.setPeek(-1);
      } else if ((k === ']' || k === 'arrowright') && !this.player?.veh) {
        this.setPeek(1);
      } else if (k === kb.reload) this.triggerReload();
      else if (k === kb.ads) this.toggleAds();
      else if (k === kb.crouch) this.toggleCrouch();
      else if (k === kb.grenade) this.throwGrenade();
      else if (k === kb.smokeGrenade) this.throwSmokeGrenade();
      else if (k === 'y') this.throwFlashbang();
      else if (k === 'u') this.throwMolotov();
      else if (k === kb.medkit) this.useMedkit();
      else if (k === kb.camera) this.cycleCamera();
      else if (k === kb.interact) this.interact();
      else if (k === kb.iceWall) this.startIceWallPreview();
      else if (k === kb.ping) this.markEnemyPing();
      else if (k === kb.drone) this.toggleReconDrone();
      else if (k === kb.voicePtt) this.voice.setPushToTalk(true);
      else if (k === '1') this.switchWeapon(this.player.lo[0]);
      else if (k === '2') this.switchWeapon(this.player.lo[1]);
      else if (k === '3') this.switchWeapon(this.player.lo[2]);
      else if (k === 'x') {
        this.loadout.sc = ((this.loadout.sc + 1) % 3) as 0 | 1 | 2;
      } else if (k === 'k') {
        this.cycleHoloScope();
      } else if (k === 'n') {
        this.toggleSilencer();
      } else if (k === 'capslock') {
        this.toggleSprint();
      } else if (k === 'i') {
        this.inspectWeapon();
      } else if (k === 'h' && this.player?.veh) {
        this.honkVehicleHorn();
      }
    }
    this.keys[k] = true;
    if (k === 'tab' || k.startsWith('arrow') || k === ' ') e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    this.keys[k] = false;
    if (k === this.loadout.keybinds.voicePtt) {
      this.voice.setPushToTalk(false);
    }
    if (k === this.loadout.keybinds.iceWall && this.glooPreviewActive) {
      this.confirmIceWallPreview();
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    const canvas = this.renderer.domElement;
    if (!this.inMatch) {
      if (e.target === canvas) {
        const pt = clientToStagePoint(e.clientX, e.clientY);
        this.lobbyDragging = true;
        this.lobbyDragX = pt.x;
      }
      return;
    }
    if (this.paused) return;
    if ((e.target as HTMLElement)?.closest('[data-hud-interactive="true"]')) return;

    if (e.pointerType === 'mouse') {
      if (e.button === 0) {
        if (this.spectating) return;
        if (!this.droneState) this.fireHeld = true;
        if (
          !this.pointerLockUnsupported &&
          !document.pointerLockElement &&
          canvas.isConnected &&
          document.visibilityState === 'visible' &&
          typeof canvas.requestPointerLock === 'function'
        ) {
          try {
            const maybePromise = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
            if (maybePromise && typeof maybePromise.catch === 'function') {
              void maybePromise.catch((err: unknown) => {
                const msg = err instanceof Error ? err.message : String(err ?? '');
                if (/root document|sandbox|not valid|not allowed|SecurityError/i.test(msg)) {
                  this.pointerLockUnsupported = true;
                }
              });
            }
          } catch {
            this.pointerLockUnsupported = true;
          }
        }
      } else if (e.button === 2 && !this.droneState && !this.spectating) {
        this.toggleAds();
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.inMatch) {
      const pt = clientToStagePoint(e.clientX, e.clientY);
      const vw = this.viewportW || getLogicalViewportSize().width;
      const vh = this.viewportH || getLogicalViewportSize().height;
      const nx = pt.x / Math.max(1, vw) - 0.5;
      const ny = -(pt.y / Math.max(1, vh) - 0.5);
      this.lobbyHangar?.setPointerNormalized(nx, ny);
      if (this.lobbyDragging) {
        const dx = pt.x - this.lobbyDragX;
        this.lobbyYaw += dx * 0.012;
        this.lobbyYawVelocity = Math.max(-14, Math.min(14, dx * 0.18));
        this.lobbyDragX = pt.x;
        if (this.lobbyPreview) this.lobbyPreview.rotation.y = this.lobbyYaw;
      }
      return;
    }
    if (this.paused || !this.player) return;
    if (e.pointerType === 'mouse') {
      if (this.spectating) {
        if ((e.buttons & 1) !== 0 || (e.buttons & 2) !== 0) {
          this.spectateYaw -= e.movementX * 0.004;
          this.spectatePitch = Math.max(-0.85, Math.min(0.45, this.spectatePitch - e.movementY * 0.004));
        }
        return;
      }
      if (document.pointerLockElement || (e.buttons & 2) !== 0 || (e.buttons & 1) !== 0) {
        const mult = this.player.ads ? 0.5 : 1;
        const sens = this.getActiveLookSensitivity();
        if (this.droneState) {
          this.droneState.yaw -= e.movementX * 0.0024 * sens;
          this.droneState.pitch = clampPitch(this.droneState.pitch - e.movementY * 0.0024 * sens);
        } else {
          this.player.yaw -= e.movementX * 0.0024 * sens * mult;
          this.player.pitch = clampPitch(this.player.pitch - e.movementY * 0.0024 * sens * mult);
        }
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.lobbyDragging = false;
    if (e.pointerType === 'mouse' && e.button === 0) {
      this.fireHeld = false;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.inMatch) return;
    if (e.target !== this.renderer.domElement) return;
    e.preventDefault();
    const step = Math.sign(e.deltaY) * 0.22;
    this.lobbyHangar?.adjustZoom(step);
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.inMatch) e.preventDefault();
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = (): void => {
    this.callbacks.onContextLost(false);
    if (!this.disposed) {
      const isMobileGpu = this.isCoarse || this.isAndroid || this.isIos;
      this.floatCaps = initWebGLFloatTextureSupport(this.renderer, isMobileGpu);
      try {
        this.unityPbrEnv?.dispose();
        this.unityPbrEnv = buildUnityHdrpReflectionEnv(this.renderer, this.floatCaps);
        this.scene.environment = (this.loadout.unityReflections ?? true) ? this.unityPbrEnv : null;
      } catch (envErr) {
        console.warn('[MiniHeroPro] PMREM env restore fallback:', envErr);
      }
      this.applyQuality();
      this.applyTimeAndWeather();
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.onViewportChange);
    document.addEventListener('fullscreenchange', this.onViewportChange);
    document.addEventListener('webkitfullscreenchange', this.onViewportChange);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.handleResize();
      });
      this.resizeObserver.observe(this.container);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.timeoutId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timeoutId = window.setTimeout(cb, 80);
      }
    };
    this.timeoutId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      if (this.renderPaused && !this.introDropActive) {
        this.lastTime = now;
        if (this.isSoftwareGl) {
          this.afterDraw(tick);
        } else {
          this.rafId = window.requestAnimationFrame(tick);
        }
        return;
      }
      const rawDt = Math.max(0.0001, (now - this.lastTime) / 1000);
      const dt = Math.min(0.05, rawDt);
      this.lastTime = now;

      const workStart = now;
      try {

      this.fpsCount++;
      this.fpsAccum += rawDt;
      if (this.fpsAccum >= 0.36) {
        const measuredFps = Math.round(this.fpsCount / this.fpsAccum);
        const avgWorkMs = this.workMsAccum / Math.max(1, this.fpsCount);
        this.currentFps = measuredFps;
        if (!this.isSoftwareGl) {
          const targetFpsGoal = this.loadout.targetFps ?? 120;
          const isHighHz = targetFpsGoal >= 90;
          const isMobileGpu = this.isCoarse || this.isAndroid || this.isIos;
          const severeLag =
            measuredFps < 38 || avgWorkMs > 15.0 || this.framePacing.isSevereStutter(targetFpsGoal);

          if (this.inMatch) {
            // Fast Multi-Tier GPU Pipeline Governor (zero shader recompile cost mid-match):
            // Tier 1: bypass multi-pass EffectComposer/Bloom/wildlife/particles; Tier 2: skip shadow updates & tighten culling/grass
            const tierDropNeeded = isMobileGpu
              ? measuredFps < 50 || avgWorkMs > 11.0
              : isHighHz
                ? measuredFps < Math.min(82, targetFpsGoal * 0.65) || avgWorkMs > 11.5
                : measuredFps < 52 || avgWorkMs > 13.5;
            const tierCanRecover = isMobileGpu
              ? measuredFps >= 58 && avgWorkMs < 6.8
              : isHighHz
                ? measuredFps >= Math.min(108, targetFpsGoal * 0.84) && avgWorkMs < 6.5
                : measuredFps >= 58 && avgWorkMs < 8.0;
            if (!severeLag && ((this.player?.air && measuredFps >= 42) || (this.landingGraceTimer > 0 && measuredFps >= 42))) {
              this.perfDropCount = 0;
              this.perfRecoverCount = 0;
            } else if (tierDropNeeded) {
              this.perfRecoverCount = 0;
              this.perfDropCount += severeLag ? 2 : 1;
              const dropThreshold = severeLag ? 1 : 2;
              if (this.perfAutoTier < 2 && this.perfDropCount >= dropThreshold) {
                this.perfDropCount = 0;
                this.perfAutoTier = (this.perfAutoTier + 1) as 0 | 1 | 2;
                this.syncPerfAutoTierHardware();
              }
            } else {
              this.perfDropCount = 0;
              if (tierCanRecover && this.perfAutoTier > 0) {
                if (++this.perfRecoverCount >= 12) {
                  this.perfRecoverCount = 0;
                  this.perfAutoTier = (this.perfAutoTier - 1) as 0 | 1 | 2;
                  this.syncPerfAutoTierHardware();
                }
              } else {
                this.perfRecoverCount = 0;
              }
            }

            // Adaptive LOD Governor across ALL graphics presets (Ultra-Leve / Baixo / Médio / Alto / Ultra)
            const lodDropNeeded = isHighHz
              ? (measuredFps < Math.min(96, targetFpsGoal * 0.80) && avgWorkMs > 7.2) || measuredFps < 52
              : measuredFps < 52;
            const lodCanRecover = isHighHz
              ? measuredFps >= Math.min(112, targetFpsGoal * 0.90) && avgWorkMs < 4.8
              : measuredFps >= 58 && avgWorkMs < 8.0;
            const minLod = this.isEntryMobile ? 0.38 : isMobileGpu ? 0.44 : 0.56;
            const baseMaxLod = this.isEntryMobile ? 0.62 : isMobileGpu ? 0.78 : 1.0;

            if (lodDropNeeded && this.lodScale > minLod) {
              if (++this.lodLowCount >= (severeLag ? 1 : 2)) {
                this.lodLowCount = 0;
                this.lodScale = Math.max(minLod, this.lodScale - (severeLag ? 0.14 : 0.08));
              }
            } else {
              this.lodLowCount = 0;
              if (lodCanRecover && this.lodScale < baseMaxLod) {
                this.lodScale = Math.min(baseMaxLod, this.lodScale + 0.03);
              }
            }
          }

          // True Adaptive Dynamic Resolution Scaling (DRS) with fast lag protection & smooth recovery
          if (this.drsCooldown > 0) {
            this.drsCooldown = Math.max(0, this.drsCooldown - this.fpsAccum);
          }
          if (this.loadout.dynamicRes === false && this.loadout.autoFpsOptimize === false) {
            if (this.drs !== 1) {
              this.drs = 1;
              this.applyDynamicScale();
            }
          } else if ((this.landingGraceTimer <= 0 || severeLag) && this.drsCooldown <= 0) {
            // Smooth adaptive HD resolution scaling under GPU stress (prevents 17 FPS drops on mobile!)
            const minDrs = !this.inMatch ? 0.88 : this.isEntryMobile ? 0.76 : isMobileGpu ? 0.82 : 0.86;
            const fpsFloor = isMobileGpu ? (isHighHz ? 55 : 48) : isHighHz ? 72 : 52;
            const dropNeeded = this.inMatch
              ? measuredFps < fpsFloor ||
                avgWorkMs > (isHighHz ? 11.5 : 15.5) ||
                this.framePacing.isUnderThermalStress(targetFpsGoal)
              : measuredFps < 44 || (isMobileGpu && avgWorkMs > 14.5);
            const canRecover =
              measuredFps >= (isMobileGpu ? 58 : Math.min(95, targetFpsGoal * 0.82)) &&
              avgWorkMs < 8.5 &&
              this.framePacing.hasHeadroom(Math.min(isMobileGpu ? 60 : targetFpsGoal, targetFpsGoal));

            if (dropNeeded && this.drs > minDrs) {
              this.drsHighCount = 0;
              if (++this.drsLowCount >= (severeLag ? 1 : 2)) {
                this.drsLowCount = 0;
                this.drsCooldown = severeLag ? 1.2 : isMobileGpu ? 1.8 : 2.5;
                this.drs = Math.max(minDrs, this.drs - (severeLag ? 0.11 : 0.07));
                this.applyDynamicScale();
              }
            } else {
              this.drsLowCount = 0;
              if (canRecover && this.drs < 1) {
                if (++this.drsHighCount >= 10) {
                  this.drsHighCount = 0;
                  this.drsCooldown = 4.5;
                  this.drs = Math.min(1, this.drs + 0.06);
                  this.applyDynamicScale();
                }
              } else {
                this.drsHighCount = 0;
              }
            }
          }
        }
        this.fpsCount = 0;
        this.fpsAccum = 0;
        this.workMsAccum = 0;
      }

      const dynamicDayEnabled =
        this.loadout.tm === 5 ||
        (!this.trainingMode && (this.activeCustomRules?.dynamicDayNight ?? this.loadout.dynamicTimeOfDay !== false));
      if (this.inMatch && !this.prematchActive && dynamicDayEnabled && !this.paused) {
        const rate = this.loadout.tm === 5 ? 24 / 480 : 0.016;
        this.currentHour = (this.currentHour + dt * rate) % 24;
        if ((this.skyTick += dt) > 1.2) {
          this.skyTick = 0;
          this.updateSky(this.currentHour);
          this.dynamicDayTick += 1;
          if (this.dynamicDayTick % 3 === 0) {
            this.updateVehicleLights(this.currentHour >= 18.4 || this.currentHour < 5.8);
          }
        }
      }

      // GPU-accelerated zero-upload rain & snow weather animation + dynamic thunderstorm sheet lightning
      if (this.world.rainLines.visible || this.world.snowPoints.visible) {
        this.world.weatherUniforms.uTime.value += dt;
        this.world.weatherUniforms.uWindX.value =
          0.22 + Math.sin(this.world.weatherUniforms.uTime.value * 0.42) * 0.14;
        if (this.world.rainLines.visible) {
          this.world.rainLines.position.set(this.camera.position.x, 0, this.camera.position.z);
        }
        if (this.world.snowPoints.visible) {
          this.world.snowPoints.position.set(this.camera.position.x, 0, this.camera.position.z);
        }
      }
      if (this.inMatch && !this.paused && this.currentRainAlpha > 0.35) {
        const bolt = stepStormLightning(this.stormLightning, this.currentRainAlpha, dt);
        this.world.skyUniforms.uLightning.value = bolt.intensity;
        if (bolt.justStruck) {
          // Authentic speed-of-sound delayed thunderstorm rolling across the sky
          this.sound.playThunder(190 + Math.random() * 720, (Math.random() - 0.5) * 1.4);
        }
      } else if (this.world.skyUniforms.uLightning.value > 0.001) {
        this.world.skyUniforms.uLightning.value = Math.max(0, this.world.skyUniforms.uLightning.value - dt * 5.0);
      }
      // Smooth indoor room acoustics detection (throttled to ~6Hz instead of every frame)
      if (this.inMatch && this.world) {
        this.indoorAcousticsTimer += dt;
        if (this.indoorAcousticsTimer >= 0.16) {
          const stepDt = this.indoorAcousticsTimer;
          this.indoorAcousticsTimer = 0;
          const camIndoors = this.world.isIndoors(this.camera.position.x, this.camera.position.y, this.camera.position.z);
          this.indoorReverbBlend = THREE.MathUtils.damp(this.indoorReverbBlend, camIndoors ? 1 : 0, 5.5, stepDt);
          this.sound.setEnvironmentAcoustics(this.indoorReverbBlend);
        }
      } else if (this.indoorReverbBlend > 0.01) {
        this.indoorReverbBlend = 0;
        this.indoorAcousticsTimer = 0;
        this.sound.setEnvironmentAcoustics(0);
      }

      if ((this.inMatch && !this.prematchActive) || this.introDropActive) {
        this.world.waterTexture.offset.x += dt * 0.02;
        this.world.waterTexture.offset.y += dt * 0.01;
        this.world.waterUniforms.uWaterTime.value += dt;
        this.world.waterUniforms.uWaterSunDir.value.copy(this.world.skyUniforms.sd.value);
        this.world.foliageUniforms.uFoliageTime.value += dt;
        if (this.player) {
          this.world.foliageUniforms.uPlayerPos.value.set(this.player.x, this.player.y, this.player.z);
        }
        this.decorUpdateAccum += dt;
        const decorCadence = this.isEntryMobile || this.perfAutoTier >= 1 ? 0.08 : this.isCoarse || this.isAndroid || this.isIos ? 0.055 : 0.033;
        if (this.loadout.q > 0 && this.perfAutoTier < 2 && this.decorUpdateAccum >= decorCadence) {
          this.decorUpdateAccum = 0;
          this.world.christmasDecor.update(
            this.world.foliageUniforms.uFoliageTime.value,
            this.currentNight,
            this.camera.position.x,
            this.camera.position.y,
            this.camera.position.z,
          );
        }
        this.world.skyUniforms.tm.value += dt;
        if (this.introDropActive) {
          const dropFog = this.scene.fog instanceof THREE.FogExp2 ? this.scene.fog : null;
          this.world.ue5Grass.update(
            this.camera.position.x,
            this.camera.position.z,
            this.loadout.grassDensity ?? 2,
            this.sunLight.color,
            this.currentNight,
            dropFog ? dropFog.color : this.world.skyUniforms.bot.value,
            dropFog ? dropFog.density : 0.00145,
          );
        }
      }

      if (this.landingGraceTimer > 0) {
        this.landingGraceTimer = Math.max(0, this.landingGraceTimer - dt);
      }
      const isMobAirVis = this.isCoarse || this.isAndroid || this.isIos;
      const targetAirVisMult = this.inMatch && this.player?.air ? (isMobAirVis ? 1.45 : 1.85) : 1.0;
      this.airVisMult = this.inMatch
        ? THREE.MathUtils.damp(this.airVisMult, targetAirVisMult, this.player?.air ? 8 : 3.2, dt)
        : 1.0;

      if (this.introDropActive) {
        this.stepIntroDrop(dt);
      } else if (this.inMatch) {
        if (!this.paused) {
          if (this.prematchActive) {
            this.stepPrematch(dt);
            if (this.inMatch) {
              this.updateCamera(dt);
              this.camera.getWorldDirection(_vAudioFwd);
              _vAudioUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
              this.sound.updateListener(
                this.camera.position.x,
                this.camera.position.y,
                this.camera.position.z,
                _vAudioFwd.x,
                _vAudioFwd.y,
                _vAudioFwd.z,
                _vAudioUp.x,
                _vAudioUp.y,
                _vAudioUp.z,
                dt,
              );
              if (this.world.worldGroup.visible) {
                this.world.foliageUniforms.uFoliageTime.value += dt;
                if (this.player) {
                  this.world.foliageUniforms.uPlayerPos.value.set(this.player.x, this.player.y, this.player.z);
                }
                const preFog = this.scene.fog instanceof THREE.FogExp2 ? this.scene.fog : null;
                this.world.ue5Grass.update(
                  this.player ? this.player.x : this.camera.position.x,
                  this.player ? this.player.z : this.camera.position.z,
                  this.loadout.grassDensity ?? 2,
                  this.sunLight.color,
                  this.currentNight,
                  preFog ? preFog.color : this.world.skyUniforms.bot.value,
                  preFog ? preFog.density : 0.00145,
                );
              }
            }
          } else {
            this.stepMatch(dt);
            if (this.inMatch) {
              for (let ci = 0; ci < this.world.campfires.length; ci++) {
                const cf = this.world.campfires[ci];
                if (cf.visible) cf.update(this.matchTime);
              }
              this.updateCamera(dt);
              this.camera.getWorldDirection(_vAudioFwd);
              _vAudioUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
              this.sound.updateListener(
                this.camera.position.x,
                this.camera.position.y,
                this.camera.position.z,
                _vAudioFwd.x,
                _vAudioFwd.y,
                _vAudioFwd.z,
                _vAudioUp.x,
                _vAudioUp.y,
                _vAudioUp.z,
                dt,
              );
              const pLod = this.player;
              const lodOriginX = this.spectating || !pLod || pLod.air > 0 || this.droneState ? this.camera.position.x : pLod.x;
              const lodOriginZ = this.spectating || !pLod || pLod.air > 0 || this.droneState ? this.camera.position.z : pLod.z;
              this.lodUpdateAccum += dt;
              const lodDx = lodOriginX - this.lastLodCamX;
              const lodDz = lodOriginZ - this.lastLodCamZ;
              const lodYawDelta = Math.abs(this.camera.rotation.y - this.lastLodCamYaw);
              const lodCadence = this.isEntryMobile || this.perfAutoTier >= 1 ? 0.058 : 0.032;
              if (
                this.forceWorldLod ||
                this.lodUpdateAccum >= lodCadence ||
                lodDx * lodDx + lodDz * lodDz > (this.isEntryMobile ? 2.5 : 1.25) ||
                lodYawDelta > (this.isEntryMobile ? 0.12 : 0.085)
              ) {
                this.lodUpdateAccum = 0;
                this.lastLodCamX = lodOriginX;
                this.lastLodCamZ = lodOriginZ;
                this.lastLodCamYaw = this.camera.rotation.y;
                this.world.updateLod(
                  lodOriginX,
                  lodOriginZ,
                  this.getEffectiveWorldLodScale(),
                  this.getEffectiveWorldVisDist(),
                  this.loadout.grassDensity ?? 2,
                  this.loadout.q,
                  this.forceWorldLod,
                  this.camera,
                  this.getMobileCullTier(),
                );
              }
              const matchFog = this.scene.fog instanceof THREE.FogExp2 ? this.scene.fog : null;
              // Skip rendering invisible sub-pixel ground grass while airborne, on ultra-light (q === 0), or under Tier 2 stress
              const highAirborne =
                Boolean(pLod && pLod.air > 0) &&
                (pLod!.air === 1 || pLod!.y - this.world.groundHeight(lodOriginX, lodOriginZ) > 48);
              const effectiveGrassDensity =
                highAirborne || this.loadout.q === 0 || (this.isEntryMobile && this.perfAutoTier >= 1)
                  ? 0
                  : this.perfAutoTier >= 2
                    ? 0
                    : this.perfAutoTier === 1
                      ? Math.min(1, this.loadout.grassDensity ?? 2)
                      : (this.loadout.grassDensity ?? 2);
              this.world.ue5Grass.update(
                lodOriginX,
                lodOriginZ,
                effectiveGrassDensity,
                this.sunLight.color,
                this.currentNight,
                matchFog ? matchFog.color : this.world.skyUniforms.bot.value,
                matchFog ? matchFog.density : 0.00145,
                this.forceWorldLod,
              );
              this.forceWorldLod = false;
              this.cullActiveMatchFrame();
              this.minimapTimer += dt;
              const minimapCadence = this.expandedMap
                ? 0.08
                : this.isCoarse || this.isAndroid || this.isIos || this.perfAutoTier >= 1
                  ? 0.22
                  : 0.16;
              if (this.minimapTimer >= minimapCadence) {
                this.minimapTimer = 0;
                this.renderMinimap();
              }
            }
          }
        }
        this.runAssetMemorySweep(dt);
        this.hudEmitTimer += dt;
        const isMobHud = this.isCoarse || this.isAndroid || this.isIos || this.perfAutoTier >= 1;
        const hudCadence = isMobHud ? 0.20 : 0.16;
        const burstCadenceMs = isMobHud ? 72 : 46;
        if (this.hudEmitTimer >= hudCadence || (this.hudDirty && now - this.lastHudEmitAtMs >= burstCadenceMs)) {
          this.hudEmitTimer = 0;
          this.emitHud(true);
        }
      } else {
        this.lobbyStateTime += dt;
        const poseStyle = this.resolveLobbyPoseStyle();
        if (this.lobbyState === 'entering' && this.lobbyStateTime >= this.lobbyEnterDuration) {
          this.lobbyState = 'hero_pose';
          this.lobbyStateTime = 0;
        } else if (this.lobbyState === 'hero_pose' && this.lobbyStateTime >= this.lobbyPoseDuration) {
          this.lobbyState = 'idle';
          this.lobbyStateTime = 0;
        }

        if (this.lobbyPreview) {
          if (!this.lobbyDragging) {
            if (Math.abs(this.lobbyYawVelocity) > 0.005) {
              this.lobbyYaw += this.lobbyYawVelocity * dt;
              this.lobbyYawVelocity *= Math.exp(-5.8 * dt);
            } else {
              this.lobbyYawVelocity = 0;
            }
            const gentleSway = Math.sin(now * 0.00075) * 0.055;
            this.lobbyPreview.rotation.y = this.lobbyYaw + gentleSway;
          }
          if (this.lobbyState === 'entering') {
            const ep = Math.min(1, this.lobbyStateTime / this.lobbyEnterDuration);
            const fallP = Math.min(1, ep / 0.45);
            const dropY = fallP < 1 ? Math.pow(1 - fallP, 2) * 3.1 : 0;
            const entryZ = fallP < 1 ? -1.4 * (1 - fallP) : 0;
            this.lobbyPreview.position.set(0.8, dropY, entryZ);
            if (ep >= 0.45 && !this.lobbyTouchdownBurstDone) {
              this.lobbyTouchdownBurstDone = true;
              const burstColor = HEROES[Math.max(0, this.loadout.hr - 1)]?.glow ?? 0x38bdf8;
              _vfxGunWorld.set(0.8, 0.35, 0);
              this.particleSystem.spawnSkinEmber(_vfxGunWorld, burstColor, 2);
              _vfxGunWorld.set(1.15, 0.32, 0.1);
              this.particleSystem.spawnSkinEmber(_vfxGunWorld, burstColor, 2);
              _vfxGunWorld.set(0.45, 0.32, 0.1);
              this.particleSystem.spawnSkinEmber(_vfxGunWorld, burstColor, 2);
              this.sound.tone(110, 0.14, 'triangle', 0.16);
            }
          } else {
            // Keep hero boots firmly planted on the hangar deck (y = 0, zero mid-air floating!)
            this.lobbyPreview.position.set(0.8, 0, 0);
          }

          if (this.lobbyEmoteId) {
            const emDef = getEmoteDef(this.lobbyEmoteId);
            this.lobbyEmoteTime += dt;
            this.lobbyEmoteVfxTimer -= dt;
            if (emDef && this.lobbyEmoteVfxTimer <= 0) {
              this.lobbyEmoteVfxTimer = 0.24;
              const sparkHex = emDef.accentNum || 0xfbbf24;
              _vfxGunWorld.set(
                this.lobbyPreview.position.x + (Math.random() - 0.5) * 0.65,
                0.28 + Math.random() * 0.9,
                this.lobbyPreview.position.z + (Math.random() - 0.5) * 0.55,
              );
              this.particleSystem.spawnSkinEmber(_vfxGunWorld, sparkHex, 1);
            }
            if (!emDef || this.lobbyEmoteTime >= emDef.durationSec) {
              this.lobbyEmoteId = null;
              this.lobbyEmoteTime = 0;
            }
          }

          const rawLobbyTurn = Math.max(-5, Math.min(5, (this.lobbyYaw - this.lobbyPrevYaw) / Math.max(dt, 0.004)));
          this.lobbyPrevYaw = this.lobbyYaw;
          this.lobbyTurnRate = THREE.MathUtils.damp(this.lobbyTurnRate, rawLobbyTurn, 10, dt);

          _walkCtxLobbyHero.dt = dt;
          _walkCtxLobbyHero.turnRate = this.lobbyTurnRate;
          _walkCtxLobbyHero.lobbyTime = now * 0.001;
          _walkCtxLobbyHero.lobbyState = this.lobbyState;
          _walkCtxLobbyHero.lobbyStateTime = this.lobbyStateTime;
          _walkCtxLobbyHero.lobbyPoseStyle = poseStyle;
          _walkCtxLobbyHero.emoteId = this.lobbyEmoteId;
          _walkCtxLobbyHero.emoteTime = this.lobbyEmoteTime;
          this.animateCharacterWalk(this.lobbyPreview, false, 0, 0.7, true, false, _walkCtxLobbyHero);
        }
        for (let i = 0; i < this.lobbySquadActors.length; i++) {
          _walkCtxLobbySquad.dt = dt;
          _walkCtxLobbySquad.lobbyTime = now * 0.001 + (i + 1) * 1.4;
          _walkCtxLobbySquad.lobbyState = this.lobbyState === 'entering' ? 'entering' : 'idle';
          _walkCtxLobbySquad.lobbyStateTime = Math.max(0, this.lobbyStateTime - (i + 1) * 0.12);
          _walkCtxLobbySquad.lobbyPoseStyle = 'tactical';
          this.animateCharacterWalk(
            this.lobbySquadActors[i],
            false,
            0,
            0.7,
            this.lobbySquadHasWeapons[i],
            false,
            _walkCtxLobbySquad,
          );
        }
        const activeLobbyWs = this.lobbyPreviewSkinOverride ?? this.loadout.ws;
        updateWeaponGlow(this.lobbyPreview?.gun, now * 0.001, activeLobbyWs, this.lobbyEvoPreviewLevel);
        const lobbySkin = WEAPON_SKINS[activeLobbyWs];
        this.lobbyVfxTimer -= dt;
        if ((lobbySkin?.effectType || lobbySkin?.isEvo) && this.lobbyPreview?.gun?.visible && this.lobbyVfxTimer <= 0) {
          this.lobbyVfxTimer = Math.max(0.085, 0.16 - (this.lobbyEvoPreviewLevel - 1) * 0.012);
          this.lobbyPreview.gun.getWorldPosition(_vfxGunWorld);
          this.particleSystem.spawnSkinFx(
            _vfxGunWorld,
            lobbySkin.effectType,
            lobbySkin.glowColor ?? lobbySkin.em ?? 0x38bdf8,
            this.loadout.particleDensity > 0 ? this.loadout.particleDensity : 1,
          );
        }
        this.particleSystem.update(dt);
        this.lobbyHangar?.update(now * 0.001, this.camera, this.lobbySquad.length, dt);
        // Align main key/rim lights with the tactical Hangar framing & refresh live soft operator shadows
        this.sunLight.position.set(14, 22, 16);
        this.sunLight.target.position.set(0.8, 1.15, 0);
        this.rimLight.position.set(-16, 12, -16);
        const shadowStride = this.isCoarse || this.isAndroid || this.isIos ? 18 : 8;
        if (this.sunLight.castShadow && !this.isEntryMobile && this.loadout.q > 1 && ++this.shadowTick % shadowStride === 0) {
          this.renderer.shadowMap.needsUpdate = true;
        }
        this.runAssetMemorySweep(dt);
      }

      if (this.inMatch || this.introDropActive) {
        this.world.skyDome.position.copy(this.camera.position);
      }

      const pNow = this.inMatch ? this.player : null;
      const inCombatLive = Boolean(this.inMatch && !this.paused && pNow && pNow.hp > 0);
      const targetLowHp = inCombatLive && pNow!.hp < 34 ? Math.max(0, Math.min(1, (34 - pNow!.hp) / 26)) : 0;
      const targetSpeedFocus = inCombatLive
        ? pNow!.air === 1
          ? 0.95
          : pNow!.veh && Math.abs(pNow!.veh.sp) > 14
            ? Math.min(0.85, (Math.abs(pNow!.veh.sp) - 14) / 20)
            : (this.keys.shift || this.joyRun) && pNow!.L && !pNow!.cr && !pNow!.ads
              ? 0.42
              : 0
        : 0;
      this.lowHpBlend = THREE.MathUtils.damp(this.lowHpBlend, targetLowHp, 5, dt);
      this.speedFocusBlend = THREE.MathUtils.damp(this.speedFocusBlend, targetSpeedFocus, 7, dt);

      if (inCombatLive && pNow!.hp < 30) {
        this.lowHpHeartTimer -= dt;
        if (this.lowHpHeartTimer <= 0) {
          this.lowHpHeartTimer = 0.72 + (pNow!.hp / 30) * 0.45;
          this.sound.playHeartbeat(Math.max(0.35, 1 - pNow!.hp / 30));
        }
      } else {
        this.lowHpHeartTimer = 0.15;
      }

      const targetThermal =
        inCombatLive && this.isScoped() && (this.playerScopeVariant === 4 || this.playerScopeVariant === 5) ? 1 : 0;
      this.thermalBlend = THREE.MathUtils.damp(this.thermalBlend, targetThermal, 14, dt);
      this.impactPulse = THREE.MathUtils.damp(this.impactPulse, 0, 11, dt);
      this.shockwavePulse = Math.max(0, this.shockwavePulse - dt * 1.95);
      const targetAdsDof = inCombatLive && pNow!.ads && !this.thermalBlend ? 0.72 : 0;
      this.adsDofBlend = THREE.MathUtils.damp(this.adsDofBlend, targetAdsDof, 12, dt);

      if (this.tacticalPostPass && this.tacticalPostPass.enabled) {
        const u = this.tacticalPostPass.uniforms;
        const maxGfxOn = this.loadout.maxGraphics !== false;
        const activeWx = this.weatherBlend >= 0.5 ? this.weatherTo : this.weatherFrom;
        u.uTime.value = now * 0.001;
        u.uChroma.value = inCombatLive ? this.chromaImpulse : 0;
        u.uSpeedFocus.value = this.speedFocusBlend;
        u.uLowHp.value = this.lowHpBlend;
        u.uThermal.value = this.thermalBlend;
        u.uImpactPulse.value = inCombatLive ? this.impactPulse : 0;
        u.uShockwave.value = inCombatLive ? this.shockwavePulse : 0;
        u.uShockCenter.value.copy(this._shockScreen);
        u.uAdsDof.value = inCombatLive && maxGfxOn ? this.adsDofBlend : 0;
        u.uRainLens.value = this.inMatch ? this.currentRainAlpha * (1 - this.indoorReverbBlend * 0.92) : 0;
        const climateWarmBias =
          activeWx === 1 ? 0.36 : activeWx === 0 ? 0.08 : activeWx === 4 ? -0.26 : activeWx === 2 ? -0.14 : -0.06;
        u.uWarmth.value = this.inMatch
          ? computeTimeOfDayWarmth(this.currentHour, this.currentNight) + climateWarmBias
          : 0.14 + climateWarmBias * 0.65;
        const climateSat =
          activeWx === 1 ? 1.40 : activeWx === 0 ? 1.36 : activeWx === 4 ? 1.26 : activeWx === 2 ? 1.20 : 1.18;
        u.uSaturation.value = maxGfxOn ? climateSat : Math.max(1.22, climateSat * 0.94);
        u.uHdrBoost.value = maxGfxOn ? (activeWx === 1 ? 1.30 : 1.22) : 1.08;
        u.uVignette.value = inCombatLive && pNow!.ads ? 0.34 : this.inMatch ? 0.21 : 0.14;
        const sharpBoost = maxGfxOn ? 0.10 : 0.0;
        if (!this.inMatch) {
          u.uSharpness.value = (this.loadout.q >= 3 ? 0.38 : 0.30) + sharpBoost;
        } else {
          u.uSharpness.value = (this.loadout.q === 3 ? 0.40 : this.loadout.q === 2 ? 0.32 : 0.22) + sharpBoost;
        }

        // Engine 6.0 HDRP Volumetric Sun Shafts projection (zero-GC)
        const sunVec = this.world.skyUniforms.sd.value;
        this.camera.getWorldDirection(this._camFwdScratch);
        const sunFacing = this._camFwdScratch.dot(sunVec);
        const isDaySky = sunVec.y > 0.02 && this.world.skyUniforms.night.value < 0.65;
        const weatherClear = Math.max(0.16, 1.0 - this.world.skyUniforms.cover.value * 0.80);
        if (this.inMatch && isDaySky && sunFacing > 0.05) {
          this._sunProjWorld.copy(this.camera.position).addScaledVector(sunVec, 420);
          this._sunProjWorld.project(this.camera);
          u.uSunScreenPos.value.set(this._sunProjWorld.x * 0.5 + 0.5, this._sunProjWorld.y * 0.5 + 0.5);
          const edgeFade = Math.max(0, 1 - Math.max(Math.abs(this._sunProjWorld.x), Math.abs(this._sunProjWorld.y)) * 0.68);
          const sunElevFactor = Math.min(1, sunVec.y * 2.4);
          const sunsetGlareBoost = activeWx === 1 ? 1.32 : maxGfxOn ? 1.15 : 0.92;
          u.uSunGlare.value = Math.min(1.25, Math.pow(Math.max(0, sunFacing), 1.65) * edgeFade * weatherClear * sunElevFactor * sunsetGlareBoost);
        } else {
          u.uSunGlare.value = 0;
        }
      }

      // Update cinematic airborne atmospheric particles (gated off on ultra-light / stressed mobile GPUs for max FPS)
      if (this.atmosphericParticles) {
        const showAtmo =
          this.inMatch &&
          !this.introDropActive &&
          !(this.player && this.player.air === 1) &&
          !this.isEntryMobile &&
          this.loadout.q > 0 &&
          this.loadout.particleDensity > 0 &&
          this.perfAutoTier === 0;
        this.atmosphericParticles.setVisible(showAtmo);
        if (showAtmo) {
          const activeWxNow = this.weatherBlend >= 0.5 ? this.weatherTo : this.weatherFrom;
          const mood: AtmosphericParticleMood =
            this.currentRainAlpha > 0.25
              ? 'rain_mist'
              : activeWxNow === 4
                ? 'snow_drift'
                : activeWxNow === 1 || this.lateZoneTension > 0.35
                  ? 'sunset_embers'
                  : 'sun_dust';
          this.atmosphericParticles.update(
            dt,
            this.camera.position.x,
            this.camera.position.y,
            this.camera.position.z,
            mood,
            this.loadout.q >= 2 ? 1.0 : 0.72,
          );
        }
      }

      // Coastal wildlife (gated off on ultra-light / stressed mobile GPUs for max FPS)
      if (this.coastalWildlife) {
        const showWildlife =
          (this.inMatch || this.introDropActive) &&
          !this.prematchActive &&
          !this.isEntryMobile &&
          this.loadout.q > 0 &&
          this.perfAutoTier === 0;
        this.coastalWildlife.setVisible(showWildlife);
        if (showWildlife) {
          this.coastalWildlife.update(dt);
        }
      }

      // GTA 6 Dynamic Rain-Slick Wet Asphalt Specular Reflections (zero-overhead thresholded update)
      if (this.inMatch && this.world?.roadMaterial) {
        const wetness = Math.max(0, Math.min(1, this.currentRainAlpha));
        if (Math.abs(wetness - this.lastRoadWetness) > 0.02) {
          this.lastRoadWetness = wetness;
          const roadMat = this.world.roadMaterial;
          roadMat.roughness = THREE.MathUtils.lerp(0.92, 0.22, wetness);
          roadMat.clearcoat = THREE.MathUtils.lerp(0.14, 0.84, wetness);
          roadMat.clearcoatRoughness = THREE.MathUtils.lerp(0.62, 0.10, wetness);
          roadMat.envMapIntensity = THREE.MathUtils.lerp(0.96, 1.78, wetness);
        }
      }

      // UE5 Post-Processing runtime gate: EffectComposer + RenderPass + UnrealBloomPass on Desktop; zero-copy hardware ACES on Mobile
      const is120Now = (this.loadout.targetFps ?? 120) >= 120;
      const isMobileNow = this.isCoarse || this.isAndroid || this.isIos;
      const inLobbyNow = Boolean(this.lobbyHangar?.isActive && !this.inMatch && !this.introDropActive);
      const postReady = !isMobileNow && this.loadout.q >= 1;
      if (this.ssaoPass) {
        const wantSsao =
          !inLobbyNow &&
          !is120Now &&
          !isMobileNow &&
          !this.isSoftwareGl &&
          this.perfAutoTier === 0 &&
          this.loadout.q >= 3 &&
          Boolean(this.loadout.unityPostProcess ?? true);
        if (this.ssaoPass.enabled !== wantSsao) {
          this.ssaoPass.enabled = wantSsao;
        }
      }
      if (this.bloomPass) {
        const wantBloom =
          !this.isSoftwareGl &&
          this.perfAutoTier === 0 &&
          postReady &&
          (!inLobbyNow || (!isMobileNow && this.loadout.q >= 2)) &&
          Boolean(this.loadout.unityBloom ?? true);
        if (this.bloomPass.enabled !== wantBloom) {
          this.bloomPass.enabled = wantBloom;
        }
      }
      if (this.tacticalPostPass && !this.thermalBlend) {
        const wantPost =
          !inLobbyNow &&
          !this.isSoftwareGl &&
          this.perfAutoTier === 0 &&
          postReady &&
          Boolean(this.loadout.unityPostProcess ?? true);
        if (this.tacticalPostPass.enabled !== wantPost) {
          this.tacticalPostPass.enabled = wantPost;
        }
      }

      // Unified Render Pipeline: zero-copy direct WebGL draw on Mobile (NO CSS canvas filter compositor pass!)
      const thermalNeedsComposer = this.thermalBlend > 0.01;
      const anyPostPassEnabled = Boolean(
        this.ssaoPass?.enabled || this.bloomPass?.enabled || this.tacticalPostPass?.enabled,
      );
      const useUnityComposer =
        !this.isSoftwareGl &&
        Boolean(this.composer) &&
        (thermalNeedsComposer || (this.perfAutoTier === 0 && anyPostPassEnabled));
      // Never apply CSS filter directly to a WebGL canvas — it forces a full-screen browser offscreen copy every frame (-15 to -30 FPS on mobile)!
      if (this.renderer.domElement.style.filter) {
        this.renderer.domElement.style.filter = '';
      }
      if (useUnityComposer) {
        if (this.tacticalPostPass && thermalNeedsComposer && !this.tacticalPostPass.enabled) {
          this.tacticalPostPass.enabled = true;
          this.tacticalPostPass.uniforms.uThermal.value = this.thermalBlend;
        }
        try {
          this.composer!.render();
        } catch (renderErr) {
          console.warn('[MiniHeroPro] Composer render fallback:', renderErr);
          this.composer = null;
          this.ssaoPass = null;
          this.renderer.render(this.scene, this.camera);
        }
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      this.syncTeammateOverlayDom();
      this.syncLobbyNameplatesDom();
      const frameWorkMs = performance.now() - workStart;
      this.workMsAccum += frameWorkMs;
      this.framePacing.sample(rawDt, frameWorkMs);
      } catch (frameErr) {
        console.error('[MiniHeroPro] Frame recovered:', frameErr);
      }

      if (this.disposed) return;
      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.rafId = window.requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.rafId = window.requestAnimationFrame(tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.timeoutId);
    if (this.glbPreloadTimer !== null) {
      window.clearTimeout(this.glbPreloadTimer);
      this.glbPreloadTimer = null;
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.onViewportChange);
    document.removeEventListener('fullscreenchange', this.onViewportChange);
    document.removeEventListener('webkitfullscreenchange', this.onViewportChange);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.disposeIntroDropGroup();
    if (this.glooPreviewGroup) {
      this.glooPreviewGroup.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          if (Array.isArray(mesh.material)) mesh.material.forEach((mm) => mm.dispose());
          else mesh.material.dispose();
        }
      });
      this.scene.remove(this.glooPreviewGroup);
      this.glooPreviewGroup = null;
    }
    if (this.lobbyPreview) {
      this.disposeCharacterGroup(this.lobbyPreview);
      this.scene.remove(this.lobbyPreview);
      this.lobbyPreview = null;
    }
    for (let i = 0; i < this.lobbySquadActors.length; i++) {
      this.disposeCharacterGroup(this.lobbySquadActors[i]);
    }
    while (this.lobbySquadGroup.children.length > 0) {
      this.lobbySquadGroup.remove(this.lobbySquadGroup.children[0]);
    }
    this.lobbySquadActors = [];
    this.lobbyHangar?.dispose(this.scene);
    this.particleSystem.dispose();
    if (this.atmosphericParticles) {
      this.atmosphericParticles.dispose(this.scene);
      this.atmosphericParticles = null;
    }
    if (this.coastalWildlife) {
      this.coastalWildlife.dispose(this.scene);
      this.coastalWildlife = null;
    }
    this.realismFx?.dispose();
    this.combatUpgrades?.dispose();
    this.worldEvents2027?.dispose();
    this.weaponController?.dispose();
    this.gyro.dispose();
    if (this.ssaoPass) {
      this.ssaoPass.dispose();
      this.ssaoPass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    if (this.unityPbrEnv) {
      this.unityPbrEnv.dispose();
      this.unityPbrEnv = null;
    }
    if (this.world) {
      disposeWorld(this.scene, this.world);
    }
    this.assetManager.disposeAllCaches();
    this.voice.dispose();
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
