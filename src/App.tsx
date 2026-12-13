import { Component, ErrorInfo, ReactNode, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppUpdatePromptModal } from './components/AppUpdatePromptModal';
import { ChristmasLoadingVideo } from './components/ChristmasLoadingVideo';
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './components/ChristmasSunsetBackdrop';
import { CodmLoadingEmblem } from './components/CodmLoadingEmblem';
import { IntroDropOverlay } from './components/IntroDropOverlay';
import { LoadScreen } from './components/LoadScreen';
import { LobbyOverlay } from './components/LobbyOverlay';
import type { RechargeCreditReward } from './components/DiamondStoreModal';
import { LobbyVideoLoadScreen } from './components/LobbyVideoLoadScreen';
import { MatchHud } from './components/MatchHud';
import { ReturnLoadScreen } from './components/ReturnLoadScreen';
import { isClientVersionOutdated } from './components/UpdateBanner';
import type { CodmUiSfxVariant, LobbyMusicTrackInfo } from './game/audio';

const BetaSitePage = lazy(() => import('./components/BetaSitePage').then((m) => ({ default: m.BetaSitePage })));
const FriendsPanel = lazy(() => import('./components/FriendsPanel').then((m) => ({ default: m.FriendsPanel })));
const MatchSummaryModal = lazy(() => import('./components/MatchSummaryModal').then((m) => ({ default: m.MatchSummaryModal })));
const NotificationCenter = lazy(() => import('./components/NotificationCenter').then((m) => ({ default: m.NotificationCenter })));
import { useFirebase } from './contexts/FirebaseContext';
import {
  type AppUpdateState,
  consumePostUpdateLaunch,
  getAppUpdateState,
  notifyServerVersionDetected,
  reopenAppUpdatePrompt,
  subscribeAppUpdateState,
} from './game/pwaUpdater';
import type { LobbyRewardGrant } from './game/lobbySystems';
import type { ShopTransactionRequest } from './game/ff2026ShopSystem';
import {
  APP_VERSION,
  BASE_CHARACTERS,
  GAME_SLUG,
  HUD_PRESET_LAYOUTS,
  PASS_FREE,
  PASS_PREMIUM,
  SHOP_CATALOG,
  WEAPON_SKINS,
  WEEKLY_MISSIONS,
  buildLookSummary,
  buildShareInviteUrl,
  createDefaultWeeklyProgress,
  getFormatDisplayLabel,
  getIsoWeekKey,
  getMapMeta,
  getModeTotalPlayers,
  getOrCreatePlayerId,
  getPassLevel,
  isCeoVerified,
  isClashFormat,
  isClashMapId,
  itemDisplayName,
  loadSavedFriends,
  loadSavedInventory,
  loadSavedLoadout,
  mergeHudLayout,
  normalizeMapId,
  parsePassReward,
  resolveRankTier,
  saveFriends,
  saveInventory,
  saveLoadout,
} from './game/constants';
import { GameEngine, IntroDropHudState } from './game/engine';
import {
  enterFullscreen,
  installPermanentFullscreen,
  isFullscreenApiSupported,
  isTouchOrMobileDevice,
  setAutoLandscapeStageEnabled,
  subscribeDomFullscreen,
} from './game/fullscreen';
import { MultiplayerClient } from './game/multiplayer';
import {
  DIMAS_ROYALE_COST_SINGLE,
  DIMAS_ROYALE_COST_TEN,
  rollDimasRoyaleSpins,
} from './game/dimasRoyale';
import type { DimasRoyaleSpinResult } from './components/DimasRoyaleModal';
import {
  PartnershipPassState,
  getPartnershipById,
  loadOrRotatePartnershipPass,
  savePartnershipPassState,
} from './game/partnershipPass';
import {
  AppNotificationItem,
  DamageNumberItem,
  EmoteId,
  FriendItem,
  GameFormat,
  GameNotificationItem,
  GamePhase,
  HudPresetId,
  HudSnapshot,
  IncomingFriendRequest,
  IncomingSquadInvite,
  KillFeedItem,
  LoadoutConfig,
  MapId,
  MatchHistoryEntry,
  MatchMode,
  MatchSummary,
  OnlineMatchRoomInfo,
  OnlinePlayerSummary,
  PlayerInventory,
  SquadMatchLaunchEvent,
  VoiceStateHud,
  WeeklyMissionProgress,
} from './game/types';

function extractFriendQuery(raw: string): string {
  const trimmed = raw.trim();
  const pidMatch = trimmed.match(/MHP-[A-Z0-9]{4,8}/i);
  if (pidMatch) return pidMatch[0].toUpperCase();
  return trimmed.replace(/^[@#]+/, '').trim();
}

function onlinePlayerToFriend(op: OnlinePlayerSummary, forcedStatus?: FriendItem['status']): FriendItem {
  return {
    id: op.playerId,
    playerId: op.playerId,
    isReal: true,
    nick: op.nick,
    level: op.level,
    status: forcedStatus ?? (op.status === 'ingame' ? 'ingame' : 'online'),
    sel: op.look.sel,
    hr: op.look.hr,
    ou: op.look.ou,
    an: op.look.an,
    bn: op.look.bn,
    pri: op.look.pri,
    ws: op.look.ws,
    hasElitePass: Boolean(op.look.hasElitePass),
    verified: Boolean(op.look.verified),
  };
}

class HudErrorBoundary extends Component<
  { children: ReactNode; onReset: () => void },
  { hasError: boolean }
> {
  public state = { hasError: false };

  public static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('HUD render error:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 bg-slate-950/92 flex flex-col items-center justify-center text-center p-6 gap-3">
          <div className="font-display text-xl font-bold text-amber-400">Erro ao exibir HUD da partida</div>
          <p className="text-sm text-slate-300 max-w-sm">
            Ocorreu uma falha temporária na interface de combate. Retorne ao lobby para continuar jogando.
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onReset();
            }}
            className="px-5 py-2.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm cursor-pointer"
          >
            Voltar ao Lobby
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);
  const inviteTimersRef = useRef<Record<string, number>>({});
  const matchmakingIntervalRef = useRef<number | null>(null);
  const matchmakingTimeoutRef = useRef<number | null>(null);
  const activeOnlineRoomRef = useRef<OnlineMatchRoomInfo | null>(null);
  const pendingJoinPromiseRef = useRef<Promise<OnlineMatchRoomInfo | null> | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const localPlayerId = useMemo(() => getOrCreatePlayerId(), []);

  const initialInviteParams = useMemo(() => {
    if (typeof window === 'undefined') {
      return { inviterId: null as string | null, mapId: null as LoadoutConfig['mapId'] | null, matchMode: null as LoadoutConfig['matchMode'] | null };
    }
    const params = new URLSearchParams(window.location.search);
    const rawConvite = (params.get('convite') || '').trim().toUpperCase();
    const inviterId =
      /^MHP-[A-Z0-9]{4,8}$/.test(rawConvite) && rawConvite !== localPlayerId ? rawConvite : null;
    const rawMap = params.get('mapa');
    const mapId: LoadoutConfig['mapId'] | null = rawMap ? normalizeMapId(rawMap) : null;
    const rawMode = params.get('modo');
    const matchMode: LoadoutConfig['matchMode'] | null =
      rawMode === 'classic' || rawMode === 'ranked' ? rawMode : null;
    return { inviterId, mapId, matchMode };
  }, [localPlayerId]);

  const [loadout, setLoadout] = useState<LoadoutConfig>(() => {
    const saved = loadSavedLoadout();
    if (
      (initialInviteParams.mapId && saved.mapId !== initialInviteParams.mapId) ||
      (initialInviteParams.matchMode && saved.matchMode !== initialInviteParams.matchMode)
    ) {
      const targetMap = initialInviteParams.mapId ?? saved.mapId;
      const merged: LoadoutConfig = {
        ...saved,
        mapId: targetMap,
        gameFormat: isClashMapId(targetMap) ? 'clash4v4' : 'br',
        matchMode: initialInviteParams.matchMode ?? saved.matchMode,
      };
      saveLoadout(merged);
      return merged;
    }
    return saved;
  });
  const [inventory, setInventory] = useState<PlayerInventory>(() => loadSavedInventory());
  const [partnershipPass, setPartnershipPass] = useState<PartnershipPassState>(
    () => loadOrRotatePartnershipPass().state,
  );
  const [friends, setFriends] = useState<FriendItem[]>(() => loadSavedFriends());
  const [squadIds, setSquadIds] = useState<string[]>([]);
  const [activeSquadId, setActiveSquadId] = useState<string | null>(null);
  const [squadLeaderId, setSquadLeaderId] = useState<string | null>(null);
  const [pendingInviteIds, setPendingInviteIds] = useState<string[]>([]);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [postUpdateLaunch] = useState(() => consumePostUpdateLaunch());
  const initialRoute = useMemo(() => {
    if (typeof window === 'undefined') {
      return { startPhase: 'loading' as GamePhase, initialGuide: null as 'android' | 'ios' | null };
    }
    const pathLower = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
    const params = new URLSearchParams(window.location.search);
    const wantsWebsite =
      params.get('site') === '1' ||
      pathLower === `/${GAME_SLUG}` ||
      pathLower === `/${GAME_SLUG}/android` ||
      pathLower === `/${GAME_SLUG}/ios` ||
      pathLower === '/beta';
    const guideParam = params.get('guide');
    const guide: 'android' | 'ios' | null =
      guideParam === 'android' || pathLower === `/${GAME_SLUG}/android`
        ? 'android'
        : guideParam === 'ios' || pathLower === `/${GAME_SLUG}/ios`
          ? 'ios'
          : null;
    // After the player permits an update, always start the game normally instead of returning to the landing page
    const shouldForceGameBoot = Boolean(postUpdateLaunch || initialInviteParams.inviterId);
    return {
      startPhase: (wantsWebsite && !shouldForceGameBoot ? 'website' : 'loading') as GamePhase,
      initialGuide: guide,
    };
  }, [initialInviteParams.inviterId, postUpdateLaunch]);
  const [phase, setPhase] = useState<GamePhase>(initialRoute.startPhase);
  const [christmasVideoDone, setChristmasVideoDone] = useState(false);
  const [introDropState, setIntroDropState] = useState<IntroDropHudState>({
    progress: 0,
    altitudeM: 4200,
    speedKmh: 680,
    stageLabel: 'Sobrevoo · Aeronave Tática',
  });
  const [matchmakingCount, setMatchmakingCount] = useState(1);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [killFeed, setKillFeed] = useState<KillFeedItem[]>([]);
  const [damageNumbers, setDamageNumbers] = useState<DamageNumberItem[]>([]);
  const [notifications, setNotifications] = useState<GameNotificationItem[]>([]);
  const [summary, setSummary] = useState<MatchSummary | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [engineInitError, setEngineInitError] = useState<string | null>(null);

  const [mpConnected, setMpConnected] = useState(false);
  const [mpLatencyMs, setMpLatencyMs] = useState<number | null>(null);
  const [mpJitterMs, setMpJitterMs] = useState(0);
  const [mpStabilityPct, setMpStabilityPct] = useState(100);
  const [mpFallbackHttp, setMpFallbackHttp] = useState(false);
  const [lobbyFps, setLobbyFps] = useState(60);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerSummary[]>([]);
  const [incomingFriendReqs, setIncomingFriendReqs] = useState<IncomingFriendRequest[]>([]);
  const [incomingSquadInvites, setIncomingSquadInvites] = useState<IncomingSquadInvite[]>([]);
  const [urlInviterId, setUrlInviterId] = useState<string | null>(initialInviteParams.inviterId);
  const [serverToast, setServerToast] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [realPlayersCount, setRealPlayersCount] = useState(1);
  const [appNotifications, setAppNotifications] = useState<AppNotificationItem[]>([]);
  const [notifInboxOpen, setNotifInboxOpen] = useState(false);
  const [pendingSquadLaunch, setPendingSquadLaunch] = useState<SquadMatchLaunchEvent | null>(null);
  const [lobbyMusicTrack, setLobbyMusicTrack] = useState<LobbyMusicTrackInfo>({
    title: 'Set do Natalzão (130 BPM)',
    artist: 'MC Fejuca · Funk Natalino',
    isCustom: false,
  });
  const [lobbyVoice, setLobbyVoice] = useState<VoiceStateHud | null>(null);

  const preferredRoomIdRef = useRef<string | null>(null);
  const prevOnlineFriendIdsRef = useRef<Set<string> | null>(null);
  const friendsRef = useRef<FriendItem[]>(friends);
  friendsRef.current = friends;
  const loadoutRef = useRef<LoadoutConfig>(loadout);
  loadoutRef.current = loadout;
  const initialBuildIdRef = useRef<string | null>(null);
  const initialServerEpochRef = useRef<number | null>(null);
  const pendingUpdateReloadRef = useRef(false);
  const restartTriggerRef = useRef<((payload: { buildId?: string; appVersion?: string; serverEpoch?: number; serverRestart?: boolean; countdownSec?: number }) => void) | null>(null);
  const inventoryRef = useRef<PlayerInventory>(inventory);
  inventoryRef.current = inventory;
  const partnershipPassRef = useRef<PartnershipPassState>(partnershipPass);
  partnershipPassRef.current = partnershipPass;
  const cloudHydratedUidRef = useRef<string | null>(null);
  const cloudSyncTimerRef = useRef<number | null>(null);
  const {
    user: fbUser,
    authReady: fbAuthReady,
    ensureAccountAndLoadSave,
    persistCloudState,
    logCompletedMatch,
  } = useFirebase();
  const logCompletedMatchRef = useRef(logCompletedMatch);
  logCompletedMatchRef.current = logCompletedMatch;
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const lobbyEnteredAtRef = useRef<number>(0);
  const pendingMpLatencyRef = useRef<number | null>(null);
  const pendingMpStatsRef = useRef<{ jitterMs: number; stabilityPct: number; fallbackHttp: boolean } | null>(null);
  const pendingOnlinePlayersRef = useRef<OnlinePlayerSummary[] | null>(null);
  const activeDamageRef = useRef<Array<{ item: DamageNumberItem; expiresAt: number }>>([]);
  const damageFlushTimerRef = useRef<number | null>(null);
  const damagePruneTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (phase === 'playing') return;
    if (pendingMpLatencyRef.current !== null) {
      setMpLatencyMs(pendingMpLatencyRef.current);
      pendingMpLatencyRef.current = null;
    }
    if (pendingMpStatsRef.current) {
      const s = pendingMpStatsRef.current;
      pendingMpStatsRef.current = null;
      setMpJitterMs(s.jitterMs);
      setMpStabilityPct(s.stabilityPct);
      setMpFallbackHttp(s.fallbackHttp);
    }
    if (pendingOnlinePlayersRef.current) {
      setOnlinePlayers(pendingOnlinePlayersRef.current);
      pendingOnlinePlayersRef.current = null;
    }
    if (activeDamageRef.current.length > 0) {
      activeDamageRef.current = [];
      setDamageNumbers([]);
    }
  }, [phase]);

  const handleManualCloudSync = useCallback(async () => {
    if (!fbUser) return;
    const ok = await persistCloudState({
      playerId: localPlayerId,
      loadout: loadoutRef.current,
      inventory: inventoryRef.current,
      partnershipPass: partnershipPassRef.current,
      friends: friendsRef.current,
      level: getPassLevel(inventoryRef.current.xp),
    });
    if (ok && phaseRef.current === 'lobby') {
      setServerToast('Progresso salvo na nuvem com sucesso!');
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setServerToast(null);
      }, 3000);
    }
  }, [fbUser, localPlayerId, persistCloudState]);

  // Hydrate cloud save when user signs in with Google (or upload local save on first login)
  useEffect(() => {
    if (!fbAuthReady) return;
    if (!fbUser) {
      cloudHydratedUidRef.current = null;
      return;
    }
    if (cloudHydratedUidRef.current === fbUser.uid) return;

    let cancelled = false;
    void (async () => {
      const cloudSave = await ensureAccountAndLoadSave(localPlayerId);
      if (cancelled) return;
      if (cloudSave) {
        const currentLoadout = loadoutRef.current;
        const cloudLoadout = cloudSave.loadout || {};
        const isMobileClient =
          typeof window !== 'undefined' &&
          (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
            /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));
        const mergedLoadout: LoadoutConfig = {
          ...currentLoadout,
          ...cloudLoadout,
          // Keep device-specific graphics & touch controls local to this device so a PC Ultra cloud save never forces Ultra on mobile!
          ...(isMobileClient
            ? {
                q: currentLoadout.q,
                vd: currentLoadout.vd,
                sh: currentLoadout.sh,
                particleDensity: currentLoadout.particleDensity,
                grassDensity: currentLoadout.grassDensity,
                targetFps: currentLoadout.targetFps,
                dynamicRes: currentLoadout.dynamicRes,
                autoFpsOptimize: currentLoadout.autoFpsOptimize,
                unityPostProcess: currentLoadout.unityPostProcess,
                unityBloom: currentLoadout.unityBloom,
                unityReflections: currentLoadout.unityReflections,
                maxGraphics: currentLoadout.maxGraphics,
                gfxPreset: currentLoadout.gfxPreset,
                touchHud: currentLoadout.touchHud,
              }
            : {}),
          hudLayout:
            cloudLoadout.hudCustom?.theme === 'codm_ops' && cloudLoadout.hudLayout
              ? mergeHudLayout(cloudLoadout.hudLayout)
              : currentLoadout.hudLayout,
          hudCustom:
            cloudLoadout.hudCustom?.theme === 'codm_ops'
              ? cloudLoadout.hudCustom
              : currentLoadout.hudCustom,
          savedHudSlots: cloudLoadout.savedHudSlots ?? currentLoadout.savedHudSlots,
          keybinds: { ...currentLoadout.keybinds, ...(cloudLoadout.keybinds || {}) },
          nick:
            (typeof cloudLoadout.nick === 'string' && cloudLoadout.nick.trim()) ||
            currentLoadout.nick ||
            fbUser.displayName?.slice(0, 20) ||
            'Operador',
        };
        saveLoadout(mergedLoadout);
        setLoadout(mergedLoadout);
        engineRef.current?.updateLoadout(mergedLoadout);

        const currentInv = inventoryRef.current;
        const cloudInv = cloudSave.inventory || {};
        const mergedOwn = Array.from(
          new Set([
            ...(Array.isArray(currentInv.own) ? currentInv.own : []),
            ...(Array.isArray(cloudInv.own) ? cloudInv.own : []),
          ]),
        );
        const mergedInv: PlayerInventory = {
          ...currentInv,
          ...cloudInv,
          own: mergedOwn,
          st: {
            ...currentInv.st,
            ...(cloudInv.st || {}),
          },
          ch: {
            ...currentInv.ch,
            ...(cloudInv.ch || {}),
          },
          weekly: {
            ...currentInv.weekly,
            ...(cloudInv.weekly || {}),
          },
          history: Array.isArray(cloudInv.history) && cloudInv.history.length > 0 ? cloudInv.history : currentInv.history,
        };
        saveInventory(mergedInv);
        setInventory(mergedInv);
        engineRef.current?.setRankedPoints(mergedInv.rankedPoints ?? 300);
        engineRef.current?.setHasElitePass(Boolean(mergedInv.prem));

        if (cloudSave.partnershipPass && typeof cloudSave.partnershipPass === 'object') {
          const mergedPass: PartnershipPassState = {
            ...partnershipPassRef.current,
            ...cloudSave.partnershipPass,
          };
          savePartnershipPassState(mergedPass);
          setPartnershipPass(mergedPass);
        }

        if (Array.isArray(cloudSave.friends) && cloudSave.friends.length > 0) {
          saveFriends(cloudSave.friends);
          setFriends(cloudSave.friends);
        }

        cloudHydratedUidRef.current = fbUser.uid;
      } else {
        // First time connecting this Google account: preserve local progress directly to Firestore
        const initialLoadout =
          !loadoutRef.current.nick.trim() && fbUser.displayName
            ? { ...loadoutRef.current, nick: fbUser.displayName.slice(0, 20) }
            : loadoutRef.current;
        if (initialLoadout !== loadoutRef.current) {
          saveLoadout(initialLoadout);
          setLoadout(initialLoadout);
          engineRef.current?.updateLoadout(initialLoadout);
        }
        cloudHydratedUidRef.current = fbUser.uid;
        await persistCloudState({
          playerId: localPlayerId,
          loadout: initialLoadout,
          inventory: inventoryRef.current,
          partnershipPass: partnershipPassRef.current,
          friends: friendsRef.current,
          level: getPassLevel(inventoryRef.current.xp),
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fbAuthReady, fbUser, localPlayerId, ensureAccountAndLoadSave, persistCloudState]);

  // Debounced auto-save to Firestore whenever persistent player state changes while signed in
  useEffect(() => {
    if (!fbAuthReady || !fbUser || cloudHydratedUidRef.current !== fbUser.uid) return;
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
    }
    cloudSyncTimerRef.current = window.setTimeout(() => {
      cloudSyncTimerRef.current = null;
      void persistCloudState({
        playerId: localPlayerId,
        loadout,
        inventory,
        partnershipPass,
        friends,
        level: getPassLevel(inventory.xp),
      });
    }, 1600);
    return () => {
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
    };
  }, [fbAuthReady, fbUser, localPlayerId, loadout, inventory, partnershipPass, friends, persistCloudState]);

  useEffect(() => {
    if (phase === 'lobby') {
      lobbyEnteredAtRef.current = Date.now();
      setServerToast(null);
    } else if (phase === 'loading' || phase === 'website') {
      setServerToast(null);
    }
  }, [phase]);

  const shareInviteUrl = useMemo(
    () => buildShareInviteUrl(localPlayerId, loadout.mapId, loadout.matchMode),
    [localPlayerId, loadout.mapId, loadout.matchMode],
  );

  const pushToast = useCallback((msg: string) => {
    // Suppress automatic notifications on entry / loading screens
    if (phaseRef.current !== 'lobby') return;
    setServerToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setServerToast((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  const pushAppNotification = useCallback(
    (item: Omit<AppNotificationItem, 'id' | 'createdAt' | 'read'>) => {
      const id = `an_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const entry: AppNotificationItem = {
        ...item,
        id,
        createdAt: Date.now(),
        read: false,
      };
      setAppNotifications((prev) => {
        const recentDup = prev.find(
          (p) =>
            p.title === entry.title &&
            p.detail === entry.detail &&
            entry.createdAt - p.createdAt < 4000,
        );
        if (recentDup) return prev;
        return [entry, ...prev].slice(0, 25);
      });
    },
    [],
  );

  const applySquadSyncedSettings = useCallback(
    (settings: { gameFormat?: GameFormat; mapId?: MapId; matchMode?: MatchMode }) => {
      if (!settings.mapId && !settings.gameFormat && !settings.matchMode) return;
      setLoadout((prev) => {
        const nextMap = settings.mapId ? normalizeMapId(settings.mapId) : prev.mapId;
        const nextFormat: GameFormat =
          settings.gameFormat ?? (isClashMapId(nextMap) ? 'clash4v4' : 'br');
        const nextMode: MatchMode = settings.matchMode ?? prev.matchMode;
        if (prev.mapId === nextMap && prev.gameFormat === nextFormat && prev.matchMode === nextMode) {
          return prev;
        }
        const updated: LoadoutConfig = {
          ...prev,
          mapId: nextMap,
          gameFormat: nextFormat,
          matchMode: nextMode,
          vf: isCeoVerified(),
        };
        saveLoadout(updated);
        engineRef.current?.updateLoadout(updated);
        return updated;
      });
    },
    [],
  );

  const squadFriends = useMemo(
    () =>
      squadIds
        .map((id) => friends.find((f) => f.id === id || f.playerId === id))
        .filter((f): f is FriendItem => Boolean(f)),
    [friends, squadIds],
  );
  const launchingMatchRef = useRef(false);

  useEffect(() => {
    engineRef.current?.setSquad(squadFriends);
  }, [squadFriends]);

  useEffect(() => {
    engineRef.current?.setRankedPoints(inventory.rankedPoints ?? 300);
  }, [inventory.rankedPoints]);

  useEffect(() => {
    engineRef.current?.setHasElitePass(Boolean(inventory.prem));
  }, [inventory.prem]);

  const pendingBuildIdRef = useRef<string | null>(null);

  const handleForceUpdate = useCallback((targetBuildId?: string, rawBuildId?: string) => {
    const stamp = targetBuildId || `ts_${Date.now()}`;
    try {
      sessionStorage.setItem('mhp_auto_applied_build', stamp);
      sessionStorage.setItem('mhp_auto_applied_ts', String(Date.now()));
      if (rawBuildId) {
        localStorage.setItem('mhp_boot_build_id', rawBuildId);
      }
    } catch {
      // ignore storage restrictions
    }
    const performReload = () => {
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.pathname = '/';
        nextUrl.searchParams.delete('site');
        nextUrl.searchParams.set('_v', `${stamp}_${Date.now()}`);
        const targetHref = nextUrl.toString();
        // Force iOS Safari / Instagram WebView / Android Chrome disk cache eviction before navigating
        const evictController = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const evictTimer = window.setTimeout(() => evictController?.abort(), 1100);
        fetch(nextUrl.pathname + nextUrl.search, {
          cache: 'reload',
          credentials: 'same-origin',
          signal: evictController?.signal,
        })
          .catch(() => {})
          .finally(() => {
            window.clearTimeout(evictTimer);
            window.location.replace(targetHref);
          });
      } catch {
        window.location.replace('/');
      }
    };

    const tasks: Promise<unknown>[] = [];
    if (typeof window !== 'undefined' && 'caches' in window) {
      tasks.push(
        window.caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
          .catch(() => {}),
      );
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      tasks.push(
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {}),
      );
    }
    void Promise.all(tasks).finally(performReload);
  }, []);

  const [serverAppVersion, setServerAppVersion] = useState<string | null>(null);
  const [autoUpdatingLabel, setAutoUpdatingLabel] = useState<string | null>(null);
  const [appUpdateState, setAppUpdateState] = useState<AppUpdateState>(() => getAppUpdateState());
  const [serverRestartCountdown, setServerRestartCountdown] = useState<{
    version: string;
    secondsLeft: number;
  } | null>(null);

  const notifiedUpdateKeyRef = useRef<string | null>(null);

  useEffect(() => {
    return subscribeAppUpdateState((next) => {
      setAppUpdateState(next);
      if (next.latestVersion) {
        setServerAppVersion(next.latestVersion);
      }
      if (next.updateAvailable) {
        const key = `${next.latestVersion || 'nova'}::${next.latestBuildId || 'sw'}`;
        if (notifiedUpdateKeyRef.current !== key) {
          notifiedUpdateKeyRef.current = key;
          const verLabel = next.latestVersion ? ` ${next.latestVersion}` : '';
          pushAppNotification({
            kind: 'system',
            accent: 'amber',
            title: `Atualização${verLabel} disponível!`,
            detail:
              next.manifest?.highlights?.[0] ||
              next.manifest?.releaseSummary ||
              'Novos arquivos e melhorias do jogo prontos para aplicar.',
            actionLabel: 'Atualizar Agora',
            meta: { openUpdate: true },
          });
        }
      }
    });
  }, [pushAppNotification]);

  // Instant SSE live-updates + WebSocket server:restart-update + /api/version polling.
  // Prompts players with the installed app or web client for permission before downloading & loading new files!
  useEffect(() => {
    let active = true;
    let sse: EventSource | null = null;

    const triggerServerUpdateReload = (data: {
      ok?: boolean;
      buildId?: string;
      appVersion?: string;
      serverEpoch?: number;
      serverRestart?: boolean;
      countdownSec?: number;
    }) => {
      if (!active) return;
      const nextVersion =
        typeof data.appVersion === 'string' && data.appVersion.trim() ? data.appVersion.trim() : null;
      if (nextVersion) {
        setServerAppVersion(nextVersion);
      }

      const nextEpoch = typeof data.serverEpoch === 'number' && Number.isFinite(data.serverEpoch) ? data.serverEpoch : null;
      if (nextEpoch !== null && initialServerEpochRef.current === null) {
        initialServerEpochRef.current = nextEpoch;
      }

      const buildId = typeof data.buildId === 'string' && data.buildId ? data.buildId : '';
      const clientOutdated = isClientVersionOutdated(APP_VERSION, nextVersion);
      if (!initialBuildIdRef.current && buildId) {
        initialBuildIdRef.current = buildId;
      }

      // Notify centralized PWA updater — opens the Permission & Asset Patch Loader modal when an update is ready
      notifyServerVersionDetected({
        appVersion: nextVersion,
        buildId: buildId || null,
        forcePrompt: clientOutdated,
      });

      if (!clientOutdated || !getAppUpdateState().updateAvailable) return;

      const label = nextVersion || 'nova versão';
      const inActiveMatch =
        phaseRef.current === 'playing' ||
        phaseRef.current === 'intro_drop' ||
        phaseRef.current === 'matchmaking';

      if (inActiveMatch) {
        pendingUpdateReloadRef.current = true;
        pendingBuildIdRef.current = buildId || null;
        return;
      }

      setAutoUpdatingLabel(label);
    };

    restartTriggerRef.current = triggerServerUpdateReload;

    const checkVersion = async () => {
      try {
        const res = await fetch(`/api/version?_t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          buildId?: string;
          appVersion?: string;
          serverEpoch?: number;
        };
        if (data?.ok) triggerServerUpdateReload(data);
      } catch {
        // ignore transient network failure while polling version
      }
    };

    void checkVersion();

    if (typeof EventSource !== 'undefined') {
      try {
        sse = new EventSource('/api/live-updates');
        const onSseEvent = (ev: MessageEvent) => {
          try {
            const parsed = JSON.parse(String(ev.data || '{}')) as {
              ok?: boolean;
              buildId?: string;
              appVersion?: string;
              serverEpoch?: number;
              serverRestart?: boolean;
              countdownSec?: number;
            };
            if (parsed?.ok) triggerServerUpdateReload(parsed);
          } catch {
            // ignore malformed SSE chunk
          }
        };
        sse.addEventListener('version', onSseEvent as EventListener);
        sse.addEventListener('update', onSseEvent as EventListener);
      } catch {
        sse = null;
      }
    }

    const timer = window.setInterval(() => {
      void checkVersion();
    }, 30_000);

    const onFocusOrVisible = () => {
      if (document.visibilityState !== 'hidden') {
        void checkVersion();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    window.addEventListener('pageshow', onFocusOrVisible);
    window.addEventListener('online', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      active = false;
      restartTriggerRef.current = null;
      sse?.close();
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVisible);
      window.removeEventListener('pageshow', onFocusOrVisible);
      window.removeEventListener('online', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, []);

  useEffect(() => {
    if (pendingUpdateReloadRef.current && phase !== 'playing' && phase !== 'intro_drop' && phase !== 'matchmaking') {
      pendingUpdateReloadRef.current = false;
      reopenAppUpdatePrompt();
    }
  }, [phase]);

  useEffect(() => {
    if (!postUpdateLaunch) return;
    setAutoUpdatingLabel(null);
    setServerToast(`Atualização ${postUpdateLaunch.version} aplicada! Jogo iniciado normalmente.`);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setServerToast(null);
    }, 3600);
  }, [postUpdateLaunch]);

  const clearMatchmakingTimers = useCallback(() => {
    if (matchmakingIntervalRef.current !== null) {
      window.clearInterval(matchmakingIntervalRef.current);
      matchmakingIntervalRef.current = null;
    }
    if (matchmakingTimeoutRef.current !== null) {
      window.clearTimeout(matchmakingTimeoutRef.current);
      matchmakingTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    setAutoLandscapeStageEnabled(phase !== 'website');
  }, [phase]);

  const [domFullscreen, setDomFullscreen] = useState(false);

  useEffect(() => {
    const teardownPermanentFullscreen = installPermanentFullscreen();
    const unsubscribeDomFs = subscribeDomFullscreen(setDomFullscreen);
    return () => {
      teardownPermanentFullscreen();
      unsubscribeDomFs();
      Object.values(inviteTimersRef.current).forEach((id) => window.clearTimeout(id));
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      clearMatchmakingTimers();
    };
  }, [clearMatchmakingTimers]);

  // Sample live engine FPS smoothly while in the Lobby (zero overhead during matches)
  useEffect(() => {
    if (phase !== 'lobby') return;
    const sample = () => {
      const val = engineRef.current?.getCurrentFps();
      if (typeof val === 'number' && val > 0) {
        setLobbyFps((prev) => (prev === val ? prev : val));
      }
    };
    sample();
    const id = window.setInterval(sample, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  // Multiplayer WebSocket Client (/ws/game)
  useEffect(() => {
    const mp = new MultiplayerClient(localPlayerId, {
      onConnectionChange: (connected) => {
        setMpConnected(connected);
        if (connected && phaseRef.current === 'playing' && !activeOnlineRoomRef.current && !pendingJoinPromiseRef.current) {
          const curLoadout = loadoutRef.current;
          const lateMap = normalizeMapId(curLoadout.mapId);
          const lateFormat: GameFormat =
            isClashFormat(curLoadout.gameFormat)
              ? curLoadout.gameFormat
              : isClashMapId(lateMap)
                ? 'clash4v4'
                : curLoadout.gameFormat;
          const lateJoin = mp
            .joinOnlineMatch({
              mapId: lateMap,
              gameFormat: lateFormat,
              matchMode: curLoadout.matchMode,
              squadId: null,
              squadMemberIds: [],
              nick: curLoadout.nick || BASE_CHARACTERS[curLoadout.sel]?.n || 'Jogador',
              look: buildLookSummary(curLoadout, false),
            })
            .then((room) => {
              if (room && phaseRef.current === 'playing') {
                activeOnlineRoomRef.current = room;
                setActiveRoomId(room.roomId);
                setRealPlayersCount(1 + room.players.length);
                engineRef.current?.attachOnlineRoom(room);
              }
              return room;
            })
            .finally(() => {
              if (pendingJoinPromiseRef.current === lateJoin) {
                pendingJoinPromiseRef.current = null;
              }
            });
          pendingJoinPromiseRef.current = lateJoin;
        }
      },
      onLatencyChange: (ms) => {
        if (phaseRef.current === 'playing') {
          pendingMpLatencyRef.current = ms;
          return;
        }
        setMpLatencyMs((prev) => {
          if (prev === ms) return prev;
          if (prev === null || ms === null) return ms;
          const prevTier = prev <= 75 ? 0 : prev <= 140 ? 1 : 2;
          const nextTier = ms <= 75 ? 0 : ms <= 140 ? 1 : 2;
          if (prevTier !== nextTier || Math.abs(ms - prev) >= 2) return ms;
          return prev;
        });
      },
      onNetworkStats: (stats) => {
        if (phaseRef.current === 'playing') {
          pendingMpStatsRef.current = {
            jitterMs: stats.jitterMs,
            stabilityPct: stats.stabilityPct,
            fallbackHttp: stats.fallbackHttp,
          };
          return;
        }
        setMpJitterMs((prev) => (Math.abs(prev - stats.jitterMs) >= 1 ? stats.jitterMs : prev));
        setMpStabilityPct((prev) => (Math.abs(prev - stats.stabilityPct) >= 2 ? stats.stabilityPct : prev));
        setMpFallbackHttp((prev) => (prev === stats.fallbackHttp ? prev : stats.fallbackHttp));
      },
      onOnlinePlayers: (list) => {
        if (phaseRef.current === 'playing') {
          pendingOnlinePlayersRef.current = list;
        } else {
          setOnlinePlayers(list);
        }
        const byId = new globalThis.Map<string, OnlinePlayerSummary>();
        const byNickLower = new globalThis.Map<string, OnlinePlayerSummary>();
        list.forEach((p) => {
          byId.set(p.playerId.toUpperCase(), p);
          byNickLower.set(p.nick.toLowerCase(), p);
        });

        // Notify when a real friend enters online / matchmaking
        const currentOnlineFriendIds = new Set<string>();
        const newlyOnline: OnlinePlayerSummary[] = [];
        for (const f of friendsRef.current) {
          if (!f.isReal) continue;
          const live =
            (f.playerId ? byId.get(f.playerId.toUpperCase()) : undefined) ||
            byNickLower.get(f.nick.toLowerCase());
          if (live && live.playerId !== localPlayerId && (live.status === 'lobby' || live.status === 'matchmaking')) {
            currentOnlineFriendIds.add(live.playerId);
            if (prevOnlineFriendIdsRef.current && !prevOnlineFriendIdsRef.current.has(live.playerId)) {
              newlyOnline.push(live);
            }
          }
        }
        prevOnlineFriendIdsRef.current = currentOnlineFriendIds;
        if (phaseRef.current === 'lobby' && Date.now() - lobbyEnteredAtRef.current > 6500) {
          newlyOnline.forEach((live) => {
            const activeFmt =
              isClashFormat(loadoutRef.current.gameFormat)
                ? loadoutRef.current.gameFormat
                : isClashMapId(loadoutRef.current.mapId)
                  ? 'clash4v4'
                  : 'br';
            pushAppNotification({
              kind: 'friend',
              title: `${live.nick} entrou online`,
              detail: `Disponível para ${getFormatDisplayLabel(activeFmt)} · Nv. ${live.level}`,
              accent: 'emerald',
              actionLabel: 'Chamar p/ Squad',
              meta: { playerId: live.playerId },
            });
          });
        }

        setFriends((prev) => {
          let changed = false;
          const next = prev.map((f) => {
            if (!f.isReal) return f;
            const live =
              (f.playerId ? byId.get(f.playerId.toUpperCase()) : undefined) ||
              byNickLower.get(f.nick.toLowerCase());
            const nextStatus: FriendItem['status'] = live
              ? live.status === 'ingame'
                ? 'ingame'
                : 'online'
              : 'offline';
            if (
              f.status !== nextStatus ||
              (live &&
                (f.playerId !== live.playerId ||
                  f.nick !== live.nick ||
                  f.level !== live.level ||
                  f.hr !== live.look.hr ||
                  f.ou !== live.look.ou ||
                  f.an !== live.look.an ||
                  f.sel !== live.look.sel ||
                  f.bn !== live.look.bn ||
                  f.pri !== live.look.pri ||
                  f.ws !== live.look.ws ||
                  Boolean(f.hasElitePass) !== Boolean(live.look.hasElitePass) ||
                  Boolean(f.verified) !== Boolean(live.look.verified)))
            ) {
              changed = true;
              return live
                ? {
                    ...f,
                    id: live.playerId,
                    playerId: live.playerId,
                    nick: live.nick,
                    level: live.level,
                    status: nextStatus,
                    sel: live.look.sel,
                    hr: live.look.hr,
                    ou: live.look.ou,
                    an: live.look.an,
                    bn: live.look.bn,
                    pri: live.look.pri,
                    ws: live.look.ws,
                    hasElitePass: Boolean(live.look.hasElitePass),
                    verified: Boolean(live.look.verified),
                  }
                : { ...f, status: 'offline' as const };
            }
            return f;
          });
          if (changed) saveFriends(next);
          return changed ? next : prev;
        });
      },
      onIncomingFriendRequest: (req) => {
        setIncomingFriendReqs((prev) =>
          prev.some((r) => r.fromPlayerId === req.fromPlayerId) ? prev : [...prev, req],
        );
        pushAppNotification({
          kind: 'friend',
          title: `Pedido de amizade · ${req.fromNick}`,
          detail: `ID ${req.fromPlayerId} · Nv. ${req.fromLevel}`,
          accent: 'emerald',
        });
        engineRef.current?.sound.uiClick();
      },
      onFriendAccepted: (player) => {
        setFriends((prev) => {
          const entry = onlinePlayerToFriend(player);
          const idx = prev.findIndex((f) => f.playerId === player.playerId || f.id === player.playerId);
          const next =
            idx >= 0
              ? prev.map((f, i) => (i === idx ? { ...f, ...entry } : f))
              : [entry, ...prev];
          saveFriends(next);
          return next;
        });
        pushToast(`${player.nick} agora está na sua lista de amigos!`);
        pushAppNotification({
          kind: 'friend',
          title: `${player.nick} aceitou sua amizade`,
          detail: `Chame para o Squad ou Contra Squad 4v4`,
          accent: 'emerald',
          actionLabel: 'Chamar p/ Squad',
          meta: { playerId: player.playerId },
        });
      },
      onIncomingSquadInvite: (inv) => {
        setIncomingSquadInvites((prev) =>
          prev.some((i) => i.squadId === inv.squadId && i.fromPlayerId === inv.fromPlayerId)
            ? prev
            : [...prev, inv],
        );
        const fmtLabel = getFormatDisplayLabel(inv.gameFormat);
        const mapName = inv.mapId ? getMapMeta(normalizeMapId(inv.mapId)).name : 'Bermuda';
        pushAppNotification({
          kind: 'squad',
          title: `${inv.fromNick} convidou para o Squad`,
          detail: `${fmtLabel} · ${mapName}`,
          accent: 'cyan',
        });
        engineRef.current?.sound.uiClick();
      },
      onSquadUpdated: (squadId, members, leaderId, settings) => {
        setActiveSquadId(squadId);
        setSquadLeaderId(squadId ? (leaderId ?? null) : null);
        if (!squadId) {
          setPendingSquadLaunch(null);
          preferredRoomIdRef.current = null;
        }
        const remotes = members.filter((m) => m.playerId !== localPlayerId);
        if (remotes.length > 0) {
          setFriends((prev) => {
            let next = [...prev];
            remotes.forEach((m) => {
              const entry = onlinePlayerToFriend(m);
              const idx = next.findIndex((f) => f.playerId === m.playerId || f.id === m.playerId);
              if (idx >= 0) {
                next[idx] = { ...next[idx], ...entry };
              } else {
                next = [entry, ...next];
              }
            });
            saveFriends(next);
            return next;
          });
        }
        setSquadIds(remotes.map((m) => m.playerId));
        setPendingInviteIds((prev) => prev.filter((id) => !remotes.some((r) => r.playerId === id)));
        if (settings && leaderId && leaderId !== localPlayerId) {
          applySquadSyncedSettings(settings);
        }
      },
      onSquadSettingsUpdated: (settings) => {
        if (settings.leaderId === localPlayerId) return;
        applySquadSyncedSettings(settings);
        const mapName = getMapMeta(normalizeMapId(settings.mapId)).name;
        const fmtLabel = getFormatDisplayLabel(settings.gameFormat);
        pushToast(`Líder alterou para ${fmtLabel} · ${mapName}`);
      },
      onSquadMatchLaunch: (ev) => {
        if (ev.leaderId === localPlayerId) return;
        applySquadSyncedSettings({
          gameFormat: ev.gameFormat,
          mapId: ev.mapId,
          matchMode: ev.matchMode,
        });
        preferredRoomIdRef.current = ev.roomId || null;
        setPendingSquadLaunch(ev);
        const mapName = getMapMeta(normalizeMapId(ev.mapId)).name;
        const fmtLabel = getFormatDisplayLabel(ev.gameFormat);
        pushAppNotification({
          kind: 'match',
          title: `${ev.leaderNick} iniciou a partida!`,
          detail: `${fmtLabel} · ${mapName} · Toque em Entrar Agora`,
          accent: 'amber',
        });
        engineRef.current?.sound.uiClick();
      },
      onPaymentCredited: (ev) => {
        creditRechargeRef.current?.(ev);
      },
      onServerRestartUpdate: (ev) => {
        restartTriggerRef.current?.({
          buildId: ev.buildId,
          appVersion: ev.appVersion,
          serverEpoch: ev.serverEpoch,
          serverRestart: true,
          countdownSec: ev.countdownSec ?? 3,
        });
      },
      onMatchPlayerJoined: (player) => {
        if (activeOnlineRoomRef.current) {
          const idx = activeOnlineRoomRef.current.players.findIndex((p) => p.playerId === player.playerId);
          if (idx >= 0) {
            activeOnlineRoomRef.current.players[idx] = player;
          } else {
            activeOnlineRoomRef.current.players.push(player);
          }
          setRealPlayersCount(1 + activeOnlineRoomRef.current.players.length);
        } else {
          setRealPlayersCount((c) => c + 1);
        }
        engineRef.current?.upsertRemotePlayer(player);
      },
      onMatchPlayerLeft: (pid) => {
        if (activeOnlineRoomRef.current) {
          activeOnlineRoomRef.current.players = activeOnlineRoomRef.current.players.filter(
            (p) => p.playerId !== pid,
          );
          setRealPlayersCount(1 + activeOnlineRoomRef.current.players.length);
        } else {
          setRealPlayersCount((c) => Math.max(1, c - 1));
        }
        engineRef.current?.removeRemotePlayer(pid);
      },
      onMatchState: (state) => {
        engineRef.current?.upsertRemotePlayer(state);
      },
      onMatchShoot: (ev) => {
        engineRef.current?.handleRemoteShoot(ev);
      },
      onMatchDamaged: (ev) => {
        engineRef.current?.handleRemoteDamaged(ev);
      },
      onMatchKill: (ev) => {
        engineRef.current?.handleRemoteKill(ev);
      },
      onMatchIceWall: (ev) => {
        engineRef.current?.handleRemoteIceWall(ev);
      },
      onMatchGrenade: (ev) => {
        engineRef.current?.handleRemoteGrenade(ev);
      },
      onMatchLikeReceived: (ev) => {
        setInventory((prev) => {
          const nextInv: PlayerInventory = {
            ...prev,
            likes: (prev.likes ?? 0) + 1,
          };
          saveInventory(nextInv);
          return nextInv;
        });
        engineRef.current?.receiveExternalLike(ev.fromNick, Boolean(ev.fromElitePass));
        pushToast(`${ev.fromNick} deu um Like 👍 para você!`);
        pushAppNotification({
          kind: 'like',
          title: `${ev.fromNick} curtiu você 👍`,
          detail: 'Você recebeu +1 Like no seu perfil',
          accent: 'pink',
        });
      },
      onToast: (message) => {
        pushToast(message);
      },
    });

    mpRef.current = mp;
    engineRef.current?.setMultiplayerClient(mp);

    const initialNick = loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'Jogador';
    mp.connect({
      nick: initialNick,
      level: getPassLevel(inventory.xp),
      status: 'lobby',
      mapId: loadout.mapId,
      matchMode: loadout.matchMode,
      look: buildLookSummary(loadout, inventory.prem),
    });

    return () => {
      engineRef.current?.setMultiplayerClient(null);
      mp.dispose();
      mpRef.current = null;
    };
    // Intentionally initialize multiplayer client once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applySquadSyncedSettings, localPlayerId, pushAppNotification, pushToast]);

  // Keep server presence synced with player's loadout, map, mode, pass status, and phase
  useEffect(() => {
    const status: 'lobby' | 'matchmaking' | 'ingame' =
      phase === 'matchmaking' ? 'matchmaking' : phase === 'playing' ? 'ingame' : 'lobby';
    mpRef.current?.updatePresence({
      nick: loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'Jogador',
      level: getPassLevel(inventory.xp),
      status,
      mapId: loadout.mapId,
      matchMode: loadout.matchMode,
      look: buildLookSummary(loadout, inventory.prem),
    });
  }, [loadout, phase, inventory.xp, inventory.prem]);

  const applyMatchRewards = useCallback((s: MatchSummary) => {
    setInventory((prev) => {
      const today = new Date().toISOString().slice(0, 10);
      const resetDay = prev.ch.d !== today;
      const ch = resetDay ? { k: 0, p: 0, t: 0, d: today } : { ...prev.ch };
      const cl: [boolean, boolean, boolean] = resetDay ? [false, false, false] : [...prev.cl];

      const currentWeek = getIsoWeekKey();
      const baseWeekly =
        prev.weekly && prev.weekly.weekKey === currentWeek
          ? prev.weekly
          : createDefaultWeeklyProgress(currentWeek);

      const weekly: WeeklyMissionProgress = {
        ...baseWeekly,
        kills: baseWeekly.kills + s.kills,
        wins: baseWeekly.wins + (s.victory ? 1 : 0),
        matches: baseWeekly.matches + 1,
        damage: baseWeekly.damage + s.damageDealt,
        headshots: baseWeekly.headshots + s.headshots,
        claimed: [...baseWeekly.claimed] as [boolean, boolean, boolean, boolean],
      };

      const prevLvl = getPassLevel(prev.xp);
      ch.k += s.kills;
      ch.p += 1;
      if (s.placement <= 10) ch.t = 1;

      let nextXp = prev.xp + s.xpEarned;
      let nextCoins = prev.g + s.coinsEarned;
      let nextDiamonds = prev.d + s.diamondsEarned;

      if (ch.k >= 20 && !cl[0]) {
        cl[0] = true;
        nextCoins += 300;
      }
      if (ch.p >= 3 && !cl[1]) {
        cl[1] = true;
        nextCoins += 200;
      }
      if (ch.t >= 1 && !cl[2]) {
        cl[2] = true;
        nextDiamonds += 5;
      }

      WEEKLY_MISSIONS.forEach((m) => {
        if (!weekly.claimed[m.index] && weekly[m.metric] >= m.target) {
          weekly.claimed[m.index] = true;
          nextCoins += m.coins;
          nextDiamonds += m.diamonds;
          nextXp += m.xp;
        }
      });

      const nextLvl = getPassLevel(nextXp);
      nextCoins += 50 * Math.max(0, nextLvl - prevLvl);

      const own = new Set(prev.own);
      const claimRewardKey = (key: string | undefined) => {
        if (!key) return;
        const parsed = parsePassReward(key);
        if (parsed.kind === 'coins') {
          nextCoins += parsed.amount;
        } else if (parsed.kind === 'diamonds') {
          nextDiamonds += parsed.amount;
        } else {
          own.add(parsed.itemKey);
        }
      };

      const startLvl = prev.st.p === 0 ? 1 : prevLvl + 1;
      for (let l = startLvl; l <= Math.min(30, nextLvl); l++) {
        claimRewardKey(PASS_FREE[l]);
        if (prev.prem) claimRewardKey(PASS_PREMIUM[l]);
      }

      const totalMatches = prev.st.p + 1;
      const totalKills = prev.st.k + s.kills;
      const totalWins = prev.st.w + (s.victory ? 1 : 0);
      const kdAtMatch = Number((totalKills / Math.max(1, totalMatches - totalWins)).toFixed(2));
      const winRateAtMatch = Number(((totalWins / Math.max(1, totalMatches)) * 100).toFixed(1));

      const entry: MatchHistoryEntry = {
        id: `m_${Date.now().toString(36)}`,
        dateIso: new Date().toISOString(),
        kills: s.kills,
        headshots: s.headshots,
        damageDealt: s.damageDealt,
        placement: s.placement,
        totalPlayers: s.totalPlayers,
        victory: s.victory,
        survivalSeconds: s.survivalSeconds,
        squadSize: s.squadSize,
        kdAtMatch,
        winRateAtMatch,
      };

      const history = [...(prev.history || []), entry].slice(-20);
      const prevRank = resolveRankTier(prev.rankedPoints ?? 300);
      const nextRankedPoints =
        s.matchMode === 'ranked'
          ? Math.max(0, (prev.rankedPoints ?? 300) + s.rpDelta)
          : (prev.rankedPoints ?? 300);
      const nextBestRankedPoints = Math.max(prev.bestRankedPoints ?? 300, nextRankedPoints);
      const newRank = resolveRankTier(nextRankedPoints);

      if (s.matchMode === 'ranked' && newRank.fullLabel !== prevRank.fullLabel && nextRankedPoints > (prev.rankedPoints ?? 300)) {
        window.setTimeout(() => {
          pushAppNotification({
            kind: 'rank',
            title: `Nova Patente: ${newRank.fullLabel}!`,
            detail: `${nextRankedPoints} RP acumulados na temporada`,
            accent: 'amber',
          });
        }, 0);
      }

      const nextInv: PlayerInventory = {
        ...prev,
        g: nextCoins,
        d: nextDiamonds,
        xp: nextXp,
        likes: (prev.likes ?? 0) + (s.likesReceived ?? 0),
        rankedPoints: nextRankedPoints,
        bestRankedPoints: nextBestRankedPoints,
        own: Array.from(own),
        ch,
        cl,
        weekly,
        history,
        st: {
          p: totalMatches,
          k: totalKills,
          w: totalWins,
          hs: prev.st.hs + s.headshots,
          dmg: prev.st.dmg + s.damageDealt,
        },
      };
      saveInventory(nextInv);
      return nextInv;
    });
  }, [pushAppNotification]);

  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return;

    let engine: GameEngine | null = null;
    try {
      engine = new GameEngine(container, loadout, {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onKillFeed: (item) => {
          setKillFeed((prev) => [...prev.slice(-4), item]);
          window.setTimeout(() => {
            setKillFeed((prev) => prev.filter((k) => k.id !== item.id));
          }, 5000);
        },
        onDamageNumber: (dmg) => {
          const nowMs = performance.now();
          const lifeMs = dmg.isHeadshot || dmg.kind === 'crit' || dmg.isLethal ? 960 : 840;
          const list = activeDamageRef.current;
          list.push({ item: dmg, expiresAt: nowMs + lifeMs });
          if (list.length > 24) list.splice(0, list.length - 24);
          if (damageFlushTimerRef.current === null) {
            damageFlushTimerRef.current = window.setTimeout(() => {
              damageFlushTimerRef.current = null;
              const t = performance.now();
              activeDamageRef.current = activeDamageRef.current.filter((entry) => entry.expiresAt > t);
              setDamageNumbers(activeDamageRef.current.map((entry) => entry.item));
            }, 48);
          }
          if (damagePruneTimerRef.current === null) {
            damagePruneTimerRef.current = window.setInterval(() => {
              const t = performance.now();
              const prevLen = activeDamageRef.current.length;
              if (prevLen === 0) {
                if (damagePruneTimerRef.current !== null) {
                  window.clearInterval(damagePruneTimerRef.current);
                  damagePruneTimerRef.current = null;
                }
                return;
              }
              const next = activeDamageRef.current.filter((entry) => entry.expiresAt > t);
              if (next.length !== prevLen) {
                activeDamageRef.current = next;
                setDamageNumbers(next.map((entry) => entry.item));
              }
              if (next.length === 0 && damagePruneTimerRef.current !== null) {
                window.clearInterval(damagePruneTimerRef.current);
                damagePruneTimerRef.current = null;
              }
            }, 220);
          }
        },
        onNotification: (item) => {
          setNotifications((prev) => [...prev.slice(-1), item]);
          const lifeMs = item.kind === 'loot' || item.kind === 'system' ? 1650 : 2400;
          window.setTimeout(() => {
            setNotifications((prev) => prev.filter((n) => n.id !== item.id));
          }, lifeMs);
        },
        onMatchEnd: (matchSummary) => {
          if (loadoutRef.current.gameFormat !== 'training') {
            applyMatchRewards(matchSummary);
            void logCompletedMatchRef.current({
              matchId: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              mapId: loadoutRef.current.mapId || 'bermuda',
              mode: loadoutRef.current.gameFormat || 'br',
              matchMode: matchSummary.matchMode === 'ranked' ? 'ranked' : 'classic',
              placement: matchSummary.placement,
              totalPlayers: matchSummary.totalPlayers,
              kills: matchSummary.kills,
              headshots: matchSummary.headshots,
              damageDealt: matchSummary.damageDealt,
              survivalSeconds: Math.round(matchSummary.survivalSeconds),
              victory: matchSummary.victory,
              rankedDelta: matchSummary.rpDelta ?? 0,
            });
          }
          engineRef.current?.sound.playCodmVictoryStinger(Boolean(matchSummary.victory));
          setSummary(matchSummary);
          setPhase('ended');
        },
        onContextLost: (lost) => setContextLost(lost),
        onIntroDropProgress: (dropHud) => setIntroDropState(dropHud),
        onIntroDropComplete: () => setPhase((cur) => (cur === 'intro_drop' ? 'lobby' : cur)),
      });

      engine.setRankedPoints(inventory.rankedPoints ?? 300);
      engine.setHasElitePass(Boolean(inventory.prem));
      engine.setMultiplayerClient(mpRef.current);
      // Keep all boot & entry loading screens 100% silent and pause hidden 3D draws until visible
      engine.sound.setLobbyMusic(false);
      engine.sound.setAmbience(false);
      engine.setRenderPaused(phase === 'website' || phase === 'loading');
      engineRef.current = engine;
      const unsubVoice = engine.subscribeVoice(setLobbyVoice);
      setEngineInitError(null);
      setEngineReady(true);
      return () => {
        unsubVoice();
        if (damageFlushTimerRef.current !== null) {
          window.clearTimeout(damageFlushTimerRef.current);
          damageFlushTimerRef.current = null;
        }
        if (damagePruneTimerRef.current !== null) {
          window.clearInterval(damagePruneTimerRef.current);
          damagePruneTimerRef.current = null;
        }
        engine?.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      console.error('[MiniHeroPro] Engine init failed:', err);
      setEngineInitError(err instanceof Error ? err.message : 'Falha ao inicializar motor 3D WebGL');
      setEngineReady(false);
    }
    return () => {
      if (damageFlushTimerRef.current !== null) {
        window.clearTimeout(damageFlushTimerRef.current);
        damageFlushTimerRef.current = null;
      }
      if (damagePruneTimerRef.current !== null) {
        window.clearInterval(damagePruneTimerRef.current);
        damagePruneTimerRef.current = null;
      }
      engine?.dispose();
      engineRef.current = null;
    };
    // Intentionally mount engine once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isLoadingOverlayActive =
    phase === 'loading' ||
    phase === 'matchmaking' ||
    phase === 'returning' ||
    (phase === 'playing' && (!hud || Boolean(hud.prematch?.boarding)));

  useEffect(() => {
    const eng = engineRef.current;
    if (eng) {
      // Pause hidden 3D scene rendering behind fullscreen loading screens & website so progress bars stay 60fps & zero-stutter
      eng.setRenderPaused(phase === 'website' || isLoadingOverlayActive);
      if (phase === 'website' || isLoadingOverlayActive) {
        // Strictly silent loading screens (zero music, zero ambient wind/chimes)
        eng.sound.setLobbyMusic(false);
        eng.sound.setAmbience(false);
      } else if (phase === 'lobby') {
        if (loadoutRef.current.mu && loadoutRef.current.sd) {
          eng.sound.setLobbyMusic(true);
        } else {
          eng.sound.setLobbyMusic(false);
        }
        const lobbyVoiceRoom = activeSquadId ? `lobby-sq-${activeSquadId}` : 'lobby-global-br';
        const nick = loadoutRef.current.nick || BASE_CHARACTERS[loadoutRef.current.sel]?.n || 'Jogador';
        eng.joinLobbyVoice(lobbyVoiceRoom, nick, activeSquadId || 'solo');
      }
    }
    if (typeof window !== 'undefined' && !window.location.search.includes('convite=')) {
      try {
        const url = new URL(window.location.href);
        if (phase === 'website') {
          if (url.pathname !== '/' || url.searchParams.get('site') !== '1') {
            url.pathname = '/';
            url.searchParams.set('site', '1');
            window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
          }
        } else if (phase === 'loading' || phase === 'lobby') {
          if (url.pathname !== '/' || url.searchParams.has('site') || url.searchParams.has('guide')) {
            url.pathname = '/';
            url.searchParams.delete('site');
            url.searchParams.delete('guide');
            window.history.replaceState({}, '', `${url.pathname}${url.search}`);
          }
        }
      } catch {
        // ignore URL edge cases
      }
    }
  }, [phase, christmasVideoDone, isLoadingOverlayActive]);

  // Global Call of Duty Mobile tactile click SFX across EVERY button/tab in the entire app
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onGlobalPointerDown = (ev: PointerEvent) => {
      if (!loadoutRef.current.sd) return;
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const btn = target.closest('button, [role="button"], [role="tab"]') as HTMLElement | null;
      if (!btn || btn.hasAttribute('disabled') || btn.getAttribute('aria-disabled') === 'true') return;
      // Skip fire/joystick combat controls during active gameplay so gunshots stay crisp
      if (btn.dataset.hudFire === 'true' || btn.dataset.codmSfx === 'none') return;

      let variant: CodmUiSfxVariant = 'click';
      const explicit = btn.dataset.codmSfx as CodmUiSfxVariant | undefined;
      if (explicit && ['click', 'confirm', 'back', 'tab', 'equip', 'start'].includes(explicit)) {
        variant = explicit;
      } else {
        const txt = (btn.textContent || btn.getAttribute('aria-label') || '').trim().toLowerCase();
        if (txt === 'start' || txt.startsWith('start') || txt.includes('jogar') || txt.includes('entrar agora')) {
          variant = 'start';
        } else if (
          txt.includes('voltar') ||
          txt.includes('fechar') ||
          txt.includes('cancelar') ||
          txt.includes('sair')
        ) {
          variant = 'back';
        } else if (txt.includes('equipar') || txt.includes('selecionar') || txt.includes('trocar')) {
          variant = 'equip';
        } else if (
          txt.includes('comprar') ||
          txt.includes('confirmar') ||
          txt.includes('resgatar') ||
          txt.includes('salvar') ||
          txt.includes('entrar') ||
          txt.includes('atualizar')
        ) {
          variant = 'confirm';
        } else if (btn.getAttribute('role') === 'tab' || btn.closest('nav')) {
          variant = 'tab';
        }
      }
      engineRef.current?.sound.uiClick(variant);
    };
    document.addEventListener('pointerdown', onGlobalPointerDown, true);
    return () => document.removeEventListener('pointerdown', onGlobalPointerDown, true);
  }, []);

  const handleSelectLobbyMusicFile = useCallback((file: File) => {
    const eng = engineRef.current;
    if (!eng) return;
    try {
      const objectUrl = URL.createObjectURL(file);
      eng.sound.setCustomLobbyTrack(objectUrl, file.name);
      setLobbyMusicTrack(eng.sound.getLobbyTrackInfo());
    } catch {
      // ignore invalid audio file
    }
  }, []);

  const handleResetLobbyMusic = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.sound.setCustomLobbyTrack(null);
    setLobbyMusicTrack(eng.sound.getLobbyTrackInfo());
  }, []);

  const handleUpdateLoadout = useCallback(
    (next: LoadoutConfig) => {
      const prev = loadoutRef.current;
      const sanitized: LoadoutConfig = { ...next, vf: isCeoVerified() };
      loadoutRef.current = sanitized;
      setLoadout(sanitized);
      saveLoadout(sanitized);
      engineRef.current?.updateLoadout(sanitized);

      if (
        activeSquadId &&
        (!squadLeaderId || squadLeaderId === localPlayerId) &&
        mpRef.current?.isConnected() &&
        (prev.gameFormat !== sanitized.gameFormat ||
          prev.mapId !== sanitized.mapId ||
          prev.matchMode !== sanitized.matchMode)
      ) {
        mpRef.current.syncSquadSettings({
          gameFormat: sanitized.gameFormat,
          mapId: sanitized.mapId,
          matchMode: sanitized.matchMode,
        });
      }
    },
    [activeSquadId, localPlayerId, squadLeaderId],
  );

  const handleApplyHudPreset = useCallback(
    (presetId: HudPresetId) => {
      const preset = HUD_PRESET_LAYOUTS[presetId];
      if (!preset) return;
      const next: LoadoutConfig = {
        ...loadout,
        hudLayout: mergeHudLayout(preset.layout),
      };
      setLoadout(next);
      saveLoadout(next);
      engineRef.current?.updateLoadout(next);
      pushToast(`HUD alterado: ${preset.label}`);
    },
    [loadout, pushToast],
  );

  const handleGiveLike = useCallback(
    (targetId: string, targetNick: string, isReal: boolean) => {
      if ((inventory.likedIds ?? []).includes(targetId)) {
        pushToast(`Você já deixou um Like 👍 para ${targetNick}!`);
        return;
      }
      if (isReal && mpRef.current?.isConnected()) {
        mpRef.current.sendLike(targetId);
      }
      setInventory((prev) => {
        const nextLiked = Array.from(new Set([...(prev.likedIds ?? []), targetId])).slice(-120);
        const nextInv: PlayerInventory = { ...prev, likedIds: nextLiked };
        saveInventory(nextInv);
        return nextInv;
      });
      setFriends((prev) => {
        let changed = false;
        const next = prev.map((f) => {
          if (f.id === targetId || f.playerId === targetId) {
            changed = true;
            return { ...f, likes: (f.likes ?? 0) + 1 };
          }
          return f;
        });
        if (changed) saveFriends(next);
        return changed ? next : prev;
      });
      pushToast(`Like 👍 enviado para ${targetNick}!`);
    },
    [inventory.likedIds, pushToast],
  );

  const handleSpectateLike = useCallback(() => {
    const res = engineRef.current?.giveSpectateLike();
    if (!res) return;
    if (res.targetIsReal && mpRef.current?.isConnected()) {
      mpRef.current.sendLike(res.targetId);
    }
    setFriends((prev) => {
      let changed = false;
      const next = prev.map((f) => {
        if (f.id === res.targetId || f.playerId === res.targetId) {
          changed = true;
          return { ...f, likes: (f.likes ?? 0) + 1 };
        }
        return f;
      });
      if (changed) saveFriends(next);
      return changed ? next : prev;
    });
  }, []);

  const handleBuyItem = useCallback(
    (key: string): { ok: boolean; message: string } => {
      const price = SHOP_CATALOG[key];
      if (!price) return { ok: false, message: 'Item indisponível.' };
      if (inventory.own.includes(key)) return { ok: false, message: 'Você já possui este item.' };
      const currencyKey = price[1];
      if (inventory[currencyKey] < price[0]) {
        return { ok: false, message: 'Saldo insuficiente — jogue partidas para ganhar moedas e diamantes.' };
      }

      const next: PlayerInventory = {
        ...inventory,
        [currencyKey]: inventory[currencyKey] - price[0],
        own: [...inventory.own, key],
      };
      setInventory(next);
      saveInventory(next);
      return { ok: true, message: `${itemDisplayName(key)} desbloqueado!` };
    },
    [inventory],
  );

  const handleBuyPremiumPass = useCallback((): { ok: boolean; message: string } => {
    if (inventory.prem) return { ok: false, message: 'Passe Tático Elite já ativo.' };
    if (inventory.d < 200) return { ok: false, message: 'Diamantes insuficientes (necessário 200).' };

    const lvl = getPassLevel(inventory.xp);
    const own = new Set(inventory.own);
    let bonusCoins = 0;
    let bonusDiamonds = 0;

    for (let l = 1; l <= Math.min(30, lvl); l++) {
      const freeKey = PASS_FREE[l];
      if (freeKey) {
        const parsedFree = parsePassReward(freeKey);
        if (parsedFree.kind === 'item') own.add(parsedFree.itemKey);
      }
      const premKey = PASS_PREMIUM[l];
      if (premKey) {
        const parsed = parsePassReward(premKey);
        if (parsed.kind === 'coins') bonusCoins += parsed.amount;
        else if (parsed.kind === 'diamonds') bonusDiamonds += parsed.amount;
        else own.add(parsed.itemKey);
      }
    }
    const next: PlayerInventory = {
      ...inventory,
      g: inventory.g + bonusCoins,
      d: inventory.d - 200 + bonusDiamonds,
      prem: true,
      own: Array.from(own),
    };
    setInventory(next);
    saveInventory(next);
    engineRef.current?.playPassPurchaseChime();
    return {
      ok: true,
      message: 'Passe Tático Elite ativado! Emblema Oficial + Nome Carmesim desbloqueados!',
    };
  }, [inventory]);

  const creditedOrdersRef = useRef<Set<string>>(
    (() => {
      try {
        const raw = window.localStorage.getItem('mhp_credited_orders_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return new Set<string>(parsed.slice(-120).map(String));
        }
      } catch {
        // ignore storage errors
      }
      return new Set<string>();
    })(),
  );
  const creditRechargeRef = useRef<((reward: RechargeCreditReward) => void) | null>(null);

  const handleCreditRecharge = useCallback(
    (reward: RechargeCreditReward) => {
      const orderKey = String(reward.orderId || '').trim().toUpperCase();
      if (orderKey && creditedOrdersRef.current.has(orderKey)) {
        return;
      }
      if (orderKey) {
        creditedOrdersRef.current.add(orderKey);
        try {
          window.localStorage.setItem(
            'mhp_credited_orders_v1',
            JSON.stringify(Array.from(creditedOrdersRef.current).slice(-120)),
          );
        } catch {
          // ignore storage errors
        }
        fetch('/api/payments/ack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: orderKey, playerId: localPlayerId }),
        }).catch(() => {});
      }

      setInventory((prev) => {
        const next: PlayerInventory = {
          ...prev,
          d: prev.d + Math.max(0, reward.diamonds || 0),
          g: prev.g + Math.max(0, reward.coins || 0),
          prem: prev.prem || Boolean(reward.grantElitePass),
          vipPlan: reward.vipPlan ?? prev.vipPlan ?? null,
          vipExpiresAt: reward.vipExpiresAt ?? prev.vipExpiresAt ?? null,
          ordersCount: (prev.ordersCount ?? 0) + 1,
        };
        saveInventory(next);
        return next;
      });
      engineRef.current?.playPassPurchaseChime();
      const summary = `+${reward.diamonds.toLocaleString('pt-BR')} Dimas${
        reward.coins > 0 ? ` +${reward.coins.toLocaleString('pt-BR')} Moedas` : ''
      }`;
      setServerToast(`Pagamento aprovado automaticamente (${orderKey || reward.orderId})! ${summary}`);
      pushAppNotification({
        kind: 'system',
        title: 'Diamantes Creditados na Hora!',
        detail: `${reward.productName} · ${summary}`,
        accent: 'emerald',
      });
    },
    [localPlayerId, pushAppNotification],
  );

  useEffect(() => {
    creditRechargeRef.current = handleCreditRecharge;
  }, [handleCreditRecharge]);

  // Recover any automatically paid orders when returning from a bank app or reopening the game
  useEffect(() => {
    let active = true;
    const syncPendingCredits = async () => {
      try {
        const res = await fetch(`/api/payments/pending-credits?playerId=${encodeURIComponent(localPlayerId)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { ok?: boolean; credits?: RechargeCreditReward[] };
        if (!active || !data?.ok || !Array.isArray(data.credits)) return;
        for (const reward of data.credits) {
          creditRechargeRef.current?.(reward);
        }
      } catch {
        // ignore transient network error
      }
    };
    void syncPendingCredits();
    const onVisible = () => {
      if (!document.hidden) {
        void syncPendingCredits();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [localPlayerId]);

  useEffect(() => {
    const checkRotation = () => {
      const { state, rotated } = loadOrRotatePartnershipPass();
      if (rotated) {
        setPartnershipPass(state);
        if (phaseRef.current === 'lobby' && Date.now() - lobbyEnteredAtRef.current > 6500) {
          const nextBrand = getPartnershipById(state.activeId);
          setServerToast(`Nova parceria aleatória de 30 dias ativa: ${nextBrand.brandName}!`);
        }
      }
    };
    const timer = window.setInterval(checkRotation, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleBuyPartnershipPass = useCallback((): { ok: boolean; message: string } => {
    const def = getPartnershipById(partnershipPass.activeId);
    if (partnershipPass.owned) {
      return { ok: false, message: `Passe ${def.brandName} já está ativo!` };
    }
    if (inventory.d < def.priceDiamonds) {
      return {
        ok: false,
        message: `Diamantes insuficientes (necessário ${def.priceDiamonds} Dimas).`,
      };
    }

    const ownSet = new Set(inventory.own);
    const claimedSet = new Set(partnershipPass.claimedTiers);
    let bonusCoins = 0;
    let bonusDiamonds = 0;

    for (const r of def.rewards) {
      if (inventory.xp >= r.xpRequired && !claimedSet.has(r.tier)) {
        claimedSet.add(r.tier);
        const parsed = parsePassReward(r.rewardKey);
        if (parsed.kind === 'coins') bonusCoins += parsed.amount;
        else if (parsed.kind === 'diamonds') bonusDiamonds += parsed.amount;
        else ownSet.add(parsed.itemKey);
      }
    }

    const nextInv: PlayerInventory = {
      ...inventory,
      g: inventory.g + bonusCoins,
      d: inventory.d - def.priceDiamonds + bonusDiamonds,
      own: Array.from(ownSet),
    };
    const nextPass: PartnershipPassState = {
      ...partnershipPass,
      owned: true,
      claimedTiers: Array.from(claimedSet).sort((a, b) => a - b),
    };
    setInventory(nextInv);
    saveInventory(nextInv);
    setPartnershipPass(nextPass);
    savePartnershipPassState(nextPass);
    engineRef.current?.playPassPurchaseChime();
    return {
      ok: true,
      message: `${def.passTitle} ativado! Recompensas de parceria desbloqueadas!`,
    };
  }, [inventory, partnershipPass]);

  const handleGrantLobbyReward = useCallback(
    (reward: LobbyRewardGrant): { ok: boolean; message: string } => {
      const prev = inventoryRef.current;
      const ownSet = new Set(prev.own);
      let bonusCoins = Math.max(0, Math.floor(reward.coins ?? 0));
      let bonusDiamonds = Math.max(0, Math.floor(reward.diamonds ?? 0));
      const bonusXp = Math.max(0, Math.floor(reward.xp ?? 0));
      let unlockedNewItem = false;

      if (reward.unlockItemKey) {
        if (ownSet.has(reward.unlockItemKey)) {
          // Convert duplicate exclusive reward into extra diamonds so player never loses value
          bonusDiamonds += 300;
        } else {
          ownSet.add(reward.unlockItemKey);
          unlockedNewItem = true;
        }
      }

      const nextInv: PlayerInventory = {
        ...prev,
        g: prev.g + bonusCoins,
        d: prev.d + bonusDiamonds,
        xp: prev.xp + bonusXp,
        own: Array.from(ownSet),
      };
      setInventory(nextInv);
      saveInventory(nextInv);
      engineRef.current?.playPassPurchaseChime();

      const parts: string[] = [];
      if (bonusDiamonds > 0) parts.push(`+${bonusDiamonds} Dimas`);
      if (bonusCoins > 0) parts.push(`+${bonusCoins} Ouro`);
      if (bonusXp > 0) parts.push(`+${bonusXp} XP`);
      if (unlockedNewItem && reward.unlockItemLabel) parts.push(reward.unlockItemLabel);
      return {
        ok: true,
        message: `${reward.sourceLabel}: ${parts.join(' · ') || 'Recompensa resgatada!'}`,
      };
    },
    [],
  );

  const handleShopTransaction = useCallback(
    (req: ShopTransactionRequest): { ok: boolean; message: string; duplicateCount?: number } => {
      const prev = inventoryRef.current;
      const costCoins = Math.max(0, Math.floor(req.costCoins ?? 0));
      const costDiamonds = Math.max(0, Math.floor(req.costDiamonds ?? 0));
      if (costCoins > 0 && prev.g < costCoins) {
        return { ok: false, message: `Ouro insuficiente (precisa de ${costCoins.toLocaleString('pt-BR')} Ouro).` };
      }
      if (costDiamonds > 0 && prev.d < costDiamonds) {
        return { ok: false, message: `Diamantes insuficientes (precisa de ${costDiamonds.toLocaleString('pt-BR')} Dimas).` };
      }

      const ownSet = new Set(prev.own);
      let duplicateCount = 0;
      const keys = req.unlockKeys ?? [];
      for (const k of keys) {
        if (!k) continue;
        if (ownSet.has(k)) duplicateCount++;
        else ownSet.add(k);
      }

      const rewardCoins = Math.max(0, Math.floor(req.rewardCoins ?? 0));
      const rewardDiamonds = Math.max(0, Math.floor(req.rewardDiamonds ?? 0));
      const rewardXp = Math.max(0, Math.floor(req.rewardXp ?? 0));

      const nextInv: PlayerInventory = {
        ...prev,
        g: prev.g - costCoins + rewardCoins,
        d: prev.d - costDiamonds + rewardDiamonds,
        xp: prev.xp + rewardXp,
        own: Array.from(ownSet),
      };
      inventoryRef.current = nextInv;
      setInventory(nextInv);
      saveInventory(nextInv);
      engineRef.current?.playPassPurchaseChime();
      return {
        ok: true,
        message: req.label,
        duplicateCount,
      };
    },
    [],
  );

  const handleClaimPartnershipTier = useCallback(
    (tierNum: number): { ok: boolean; message: string } => {
      const def = getPartnershipById(partnershipPass.activeId);
      const reward = def.rewards.find((r) => r.tier === tierNum);
      if (!reward) return { ok: false, message: 'Recompensa não encontrada.' };
      if (partnershipPass.claimedTiers.includes(tierNum)) {
        return { ok: false, message: 'Recompensa já resgatada.' };
      }
      if (inventory.xp < reward.xpRequired) {
        return {
          ok: false,
          message: `Necessário ${reward.xpRequired} XP de temporada (você tem ${inventory.xp} XP).`,
        };
      }
      if (reward.premiumOnly && !partnershipPass.owned) {
        return {
          ok: false,
          message: `Ative o Passe ${def.brandName} para resgatar esta recompensa exclusiva.`,
        };
      }

      const ownSet = new Set(inventory.own);
      let bonusCoins = 0;
      let bonusDiamonds = 0;
      const parsed = parsePassReward(reward.rewardKey);
      if (parsed.kind === 'coins') bonusCoins += parsed.amount;
      else if (parsed.kind === 'diamonds') bonusDiamonds += parsed.amount;
      else ownSet.add(parsed.itemKey);

      const nextInv: PlayerInventory = {
        ...inventory,
        g: inventory.g + bonusCoins,
        d: inventory.d + bonusDiamonds,
        own: Array.from(ownSet),
      };
      const nextPass: PartnershipPassState = {
        ...partnershipPass,
        claimedTiers: [...partnershipPass.claimedTiers, tierNum].sort((a, b) => a - b),
      };
      setInventory(nextInv);
      saveInventory(nextInv);
      setPartnershipPass(nextPass);
      savePartnershipPassState(nextPass);
      engineRef.current?.playPassPurchaseChime();
      return { ok: true, message: `Resgatado: ${reward.label}!` };
    },
    [inventory, partnershipPass],
  );

  const handleDimasRoyaleSpin = useCallback(
    (spinCount: 1 | 11): DimasRoyaleSpinResult => {
      const cost = spinCount === 11 ? DIMAS_ROYALE_COST_TEN : DIMAS_ROYALE_COST_SINGLE;
      if (inventory.d < cost) {
        return {
          ok: false,
          message: `Diamantes insuficientes (necessário ${cost} Dimas).`,
        };
      }

      const ownSet = new Set(inventory.own);
      const { rewards, nextProgress } = rollDimasRoyaleSpins(spinCount, ownSet);
      let bonusDiamonds = 0;
      let bonusCoins = 0;
      let wonLegendary = false;

      for (const rw of rewards) {
        if (rw.isGrandPrize) wonLegendary = true;
        if (rw.prize.kind === 'diamonds') {
          bonusDiamonds += rw.prize.amount ?? 0;
        } else if (rw.prize.kind === 'coins') {
          bonusCoins += rw.prize.amount ?? 0;
        } else if (rw.prize.kind === 'skin' && rw.prize.itemKey) {
          if (rw.isDuplicate) {
            bonusDiamonds += rw.convertedDiamonds;
            bonusCoins += rw.convertedCoins;
          } else {
            ownSet.add(rw.prize.itemKey);
          }
        }
      }

      const nextInv: PlayerInventory = {
        ...inventory,
        d: inventory.d - cost + bonusDiamonds,
        g: inventory.g + bonusCoins,
        own: Array.from(ownSet),
      };
      setInventory(nextInv);
      saveInventory(nextInv);
      if (wonLegendary) {
        engineRef.current?.playPassPurchaseChime();
      } else {
        engineRef.current?.sound.uiClick();
      }
      return {
        ok: true,
        message: wonLegendary
          ? 'PARABÉNS! Você conquistou a Skin Lendária de Fogo Real no Dimas Royale!'
          : `${spinCount === 11 ? '10+1 Giros' : '1 Giro'} concluído no Dimas Royale!`,
        rewards,
        nextProgress,
      };
    },
    [inventory],
  );

  const upsertRealFriend = useCallback((entry: FriendItem) => {
    setFriends((prev) => {
      const idx = prev.findIndex(
        (f) =>
          (entry.playerId && (f.playerId === entry.playerId || f.id === entry.playerId)) ||
          f.id === entry.id ||
          f.nick.toLowerCase() === entry.nick.toLowerCase(),
      );
      const next =
        idx >= 0
          ? prev.map((f, i) => (i === idx ? { ...f, ...entry } : f))
          : [entry, ...prev];
      saveFriends(next);
      return next;
    });
  }, []);

  const handleAddFriend = useCallback(
    async (nickOrIdRaw: string): Promise<{ ok: boolean; message: string }> => {
      const query = extractFriendQuery(nickOrIdRaw).slice(0, 24);
      if (query.length < 2) {
        return { ok: false, message: 'Digite pelo menos 2 caracteres (Nick, ID MHP-XXXX ou link).' };
      }

      const myNick = (loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'Jogador').toLowerCase();
      if (query.toLowerCase() === localPlayerId.toLowerCase() || query.toLowerCase() === myNick) {
        return { ok: false, message: 'Esse é o seu próprio ID/Apelido.' };
      }

      const existing = friends.find(
        (f) =>
          f.nick.toLowerCase() === query.toLowerCase() ||
          (f.playerId || '').toLowerCase() === query.toLowerCase() ||
          f.id.toLowerCase() === query.toLowerCase(),
      );
      if (existing && (existing.isReal || !onlinePlayers.some((p) => p.nick.toLowerCase() === query.toLowerCase()))) {
        return { ok: false, message: `${existing.nick} já está na sua lista de amigos.` };
      }

      const isPid = /^MHP-[A-Z0-9]{4,8}$/i.test(query);
      const cleanPid = isPid ? query.toUpperCase() : undefined;

      if (mpRef.current?.isConnected()) {
        const res = await mpRef.current.sendFriendRequest(query);
        if (!res.ok) {
          return { ok: false, message: res.message };
        }
        if (res.player) {
          upsertRealFriend(
            onlinePlayerToFriend(res.player, res.isOnline === false ? 'offline' : undefined),
          );
          return { ok: true, message: res.message };
        }
        if (res.isPlaceholder) {
          const label = res.placeholderQuery || (cleanPid ?? query.slice(0, 16));
          const placeholderPid = /^MHP-[A-Z0-9]{4,8}$/i.test(label) ? label.toUpperCase() : undefined;
          upsertRealFriend({
            id: placeholderPid || `fr_${Date.now().toString(36)}`,
            playerId: placeholderPid,
            isReal: true,
            nick: label,
            level: 1,
            status: 'offline',
            sel: Math.floor(Math.random() * BASE_CHARACTERS.length),
            hr: 0,
            ou: 0,
            an: 0,
            bn: 0,
            pri: 0,
            ws: 0,
          });
          return { ok: true, message: res.message };
        }
      }

      // Offline / reconectando fallback: salva imediatamente como amigo real pendente
      upsertRealFriend({
        id: cleanPid || `fr_${Date.now().toString(36)}`,
        playerId: cleanPid,
        isReal: true,
        nick: cleanPid || query.slice(0, 16),
        level: 1,
        status: 'offline',
        sel: Math.floor(Math.random() * BASE_CHARACTERS.length),
        hr: 0,
        ou: 0,
        an: 0,
        bn: 1,
        pri: 0,
        ws: 0,
      });
      return {
        ok: true,
        message: `${cleanPid || query.slice(0, 16)} adicionado à sua lista! Quando ficar online será sincronizado automaticamente.`,
      };
    },
    [friends, loadout.nick, loadout.sel, localPlayerId, onlinePlayers, upsertRealFriend],
  );

  const handleAddOnlinePlayer = useCallback(
    (op: OnlinePlayerSummary) => {
      upsertRealFriend(onlinePlayerToFriend(op));
      if (mpRef.current?.isConnected()) {
        void mpRef.current.sendFriendRequest(op.playerId).then((res) => {
          pushToast(res.ok ? res.message : `${op.nick} adicionado à sua lista de amigos!`);
        });
      } else {
        pushToast(`${op.nick} adicionado à sua lista de amigos!`);
      }
    },
    [pushToast, upsertRealFriend],
  );

  const handleRemoveFriend = useCallback((id: string) => {
    if (inviteTimersRef.current[id]) {
      window.clearTimeout(inviteTimersRef.current[id]);
      delete inviteTimersRef.current[id];
    }
    setPendingInviteIds((prev) => prev.filter((pid) => pid !== id));
    setSquadIds((prev) => prev.filter((sid) => sid !== id));
    setFriends((prev) => {
      const next = prev.filter((f) => f.id !== id && f.playerId !== id);
      saveFriends(next);
      return next;
    });
  }, []);

  const handleInviteFriend = useCallback(
    (id: string) => {
      const targetFriend = friends.find((f) => f.id === id || f.playerId === id);
      const isOnlineReal =
        Boolean(targetFriend?.isReal) || onlinePlayers.some((op) => op.playerId === id);

      if (isOnlineReal && mpRef.current?.isConnected()) {
        const realId = targetFriend?.playerId || id;
        setPendingInviteIds((prev) => (prev.includes(realId) ? prev : [...prev, realId]));
        mpRef.current.sendSquadInvite(realId, {
          gameFormat: loadoutRef.current.gameFormat,
          mapId: loadoutRef.current.mapId,
          matchMode: loadoutRef.current.matchMode,
        });
        return;
      }

      setPendingInviteIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      if (inviteTimersRef.current[id]) {
        window.clearTimeout(inviteTimersRef.current[id]);
      }
      inviteTimersRef.current[id] = window.setTimeout(() => {
        delete inviteTimersRef.current[id];
        setPendingInviteIds((prev) => prev.filter((pid) => pid !== id));
        setSquadIds((prev) => {
          if (prev.includes(id) || prev.length >= 3) return prev;
          return [...prev, id];
        });
      }, 650);
    },
    [friends, onlinePlayers],
  );

  const handleInviteOnlinePlayer = useCallback((op: OnlinePlayerSummary) => {
    if (!mpRef.current?.isConnected()) return;
    setPendingInviteIds((prev) => (prev.includes(op.playerId) ? prev : [...prev, op.playerId]));
    mpRef.current.sendSquadInvite(op.playerId, {
      gameFormat: loadoutRef.current.gameFormat,
      mapId: loadoutRef.current.mapId,
      matchMode: loadoutRef.current.matchMode,
    });
  }, []);

  const handleCancelInvite = useCallback((id: string) => {
    if (inviteTimersRef.current[id]) {
      window.clearTimeout(inviteTimersRef.current[id]);
      delete inviteTimersRef.current[id];
    }
    setPendingInviteIds((prev) => prev.filter((pid) => pid !== id));
  }, []);

  const handleJoinByTeamCode = useCallback(
    (rawCode: string): { ok: boolean; message: string } => {
      const cleaned = extractFriendQuery(rawCode).toUpperCase();
      if (!cleaned) {
        return { ok: false, message: 'Digite um código de equipe válido (ex: MHP-7A4K9).' };
      }
      if (cleaned === localPlayerId.toUpperCase()) {
        return { ok: false, message: 'Este já é o seu próprio código de equipe! Compartilhe com um amigo.' };
      }
      const matchedOnline = onlinePlayers.find(
        (op) =>
          op.playerId.toUpperCase() === cleaned ||
          op.nick.toUpperCase() === cleaned,
      );
      if (matchedOnline && mpRef.current?.isConnected()) {
        setPendingInviteIds((prev) =>
          prev.includes(matchedOnline.playerId) ? prev : [...prev, matchedOnline.playerId],
        );
        mpRef.current.sendSquadInvite(matchedOnline.playerId, {
          gameFormat: loadoutRef.current.gameFormat,
          mapId: loadoutRef.current.mapId,
          matchMode: loadoutRef.current.matchMode,
        });
        return {
          ok: true,
          message: `Convite de esquadrão enviado para ${matchedOnline.nick} (${matchedOnline.playerId})!`,
        };
      }
      const matchedFriend = friendsRef.current.find(
        (f) =>
          (f.playerId || '').toUpperCase() === cleaned ||
          f.id.toUpperCase() === cleaned ||
          f.nick.toUpperCase() === cleaned,
      );
      if (matchedFriend) {
        const targetId = matchedFriend.playerId || matchedFriend.id;
        if (matchedFriend.isReal && mpRef.current?.isConnected()) {
          mpRef.current.sendSquadInvite(targetId, {
            gameFormat: loadoutRef.current.gameFormat,
            mapId: loadoutRef.current.mapId,
            matchMode: loadoutRef.current.matchMode,
          });
          return { ok: true, message: `Convite online enviado para ${matchedFriend.nick}!` };
        }
        setSquadIds((prev) => (prev.includes(targetId) || prev.length >= 3 ? prev : [...prev, targetId]));
        return { ok: true, message: `${matchedFriend.nick} entrou no seu esquadrão!` };
      }
      if (mpRef.current?.isConnected() && /^MHP-[A-Z0-9]{4,8}$/.test(cleaned)) {
        mpRef.current.sendSquadInvite(cleaned, {
          gameFormat: loadoutRef.current.gameFormat,
          mapId: loadoutRef.current.mapId,
          matchMode: loadoutRef.current.matchMode,
        });
        void mpRef.current.sendFriendRequest(cleaned).catch(() => {});
        return {
          ok: true,
          message: `Solicitação de equipe enviada para o código ${cleaned}!`,
        };
      }
      return {
        ok: false,
        message: `Jogador "${cleaned}" não encontrado online agora. Verifique o código MHP-XXXX e tente novamente.`,
      };
    },
    [localPlayerId, onlinePlayers],
  );

  const handleKickSquadMember = useCallback(
    (id: string) => {
      if (activeSquadId && mpRef.current?.isConnected()) {
        mpRef.current.kickOrLeaveSquad(id);
      }
      setSquadIds((prev) => prev.filter((sid) => sid !== id));
    },
    [activeSquadId],
  );

  const handleRespondFriendRequest = useCallback(
    (fromPlayerId: string, accept: boolean) => {
      const req = incomingFriendReqs.find((r) => r.fromPlayerId === fromPlayerId);
      mpRef.current?.respondFriendRequest(fromPlayerId, accept);
      if (accept && req) {
        upsertRealFriend({
          id: req.fromPlayerId,
          playerId: req.fromPlayerId,
          isReal: true,
          nick: req.fromNick,
          level: req.fromLevel,
          status: onlinePlayers.some((p) => p.playerId === req.fromPlayerId) ? 'online' : 'offline',
          sel: req.fromLook.sel,
          hr: req.fromLook.hr,
          ou: req.fromLook.ou,
          an: req.fromLook.an,
          bn: req.fromLook.bn,
          pri: req.fromLook.pri,
          ws: req.fromLook.ws,
          hasElitePass: Boolean(req.fromLook.hasElitePass),
          verified: Boolean(req.fromLook.verified),
        });
        pushToast(`${req.fromNick} agora está na sua lista de amigos!`);
      }
      setIncomingFriendReqs((prev) => prev.filter((r) => r.fromPlayerId !== fromPlayerId));
    },
    [incomingFriendReqs, onlinePlayers, pushToast, upsertRealFriend],
  );

  const handleRespondSquadInvite = useCallback(
    (inv: IncomingSquadInvite, accept: boolean) => {
      mpRef.current?.respondSquadInvite(inv.squadId, inv.fromPlayerId, accept);
      if (accept && (inv.mapId || inv.gameFormat || inv.matchMode)) {
        applySquadSyncedSettings({
          gameFormat: inv.gameFormat,
          mapId: inv.mapId,
          matchMode: inv.matchMode,
        });
      }
      setIncomingSquadInvites((prev) =>
        prev.filter((i) => !(i.squadId === inv.squadId && i.fromPlayerId === inv.fromPlayerId)),
      );
    },
    [applySquadSyncedSettings],
  );

  const handleCopyInviteLink = useCallback(() => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareInviteUrl).catch(() => {});
    }
    pushToast('Link público copiado! Envie para qualquer pessoa jogar online com você.');
  }, [pushToast, shareInviteUrl]);

  const clearUrlInviteQuery = useCallback(() => {
    setUrlInviterId(null);
    if (typeof window !== 'undefined' && (window.location.search || window.location.pathname !== '/')) {
      window.history.replaceState({}, '', '/');
    }
  }, []);

  const handleAcceptUrlInvite = useCallback(() => {
    if (!urlInviterId) return;
    const targetId = urlInviterId;
    clearUrlInviteQuery();
    void handleAddFriend(targetId).then((res) => {
      pushToast(res.message);
    });
  }, [clearUrlInviteQuery, handleAddFriend, pushToast, urlInviterId]);

  const launchMatchNow = useCallback(() => {
    if (launchingMatchRef.current) return;
    launchingMatchRef.current = true;
    clearMatchmakingTimers();
    void (async () => {
      try {
        if (pendingJoinPromiseRef.current && !activeOnlineRoomRef.current) {
          await Promise.race([
            pendingJoinPromiseRef.current,
            new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
          ]);
        }
        if (phaseRef.current !== 'matchmaking') return;
        const eng = engineRef.current;
        if (!eng) {
          setPhase('lobby');
          pushToast('Motor 3D ainda inicializando. Aguarde um instante e tente novamente.');
          return;
        }
        eng.updateLoadout(loadoutRef.current);
        const ok = eng.startMatch(squadFriends, activeOnlineRoomRef.current);
        if (ok) {
          setPhase('playing');
        } else {
          setPhase('lobby');
          pushToast('Não foi possível iniciar a partida. Tente novamente.');
        }
      } finally {
        launchingMatchRef.current = false;
      }
    })();
  }, [clearMatchmakingTimers, pushToast, squadFriends]);

  const cancelMatchmaking = useCallback(() => {
    launchingMatchRef.current = false;
    clearMatchmakingTimers();
    pendingJoinPromiseRef.current = null;
    mpRef.current?.leaveOnlineMatch();
    activeOnlineRoomRef.current = null;
    setActiveRoomId(null);
    setRealPlayersCount(1);
    setPhase('lobby');
  }, [clearMatchmakingTimers]);

  const startMatchFlow = useCallback(
    (launchOverride?: {
      roomId?: string;
      mapId?: MapId;
      matchMode?: MatchMode;
      gameFormat?: GameFormat;
    }) => {
      const currentLoadout = loadoutRef.current;
      const effectiveMap = launchOverride?.mapId
        ? normalizeMapId(launchOverride.mapId)
        : currentLoadout.mapId;
      const effectiveFormat: GameFormat =
        launchOverride?.gameFormat ??
        (isClashFormat(currentLoadout.gameFormat)
          ? currentLoadout.gameFormat
          : isClashMapId(effectiveMap)
            ? 'clash4v4'
            : currentLoadout.gameFormat);
      const effectiveMode: MatchMode = launchOverride?.matchMode ?? currentLoadout.matchMode;
      const roomToUse =
        launchOverride?.roomId && typeof launchOverride.roomId === 'string'
          ? launchOverride.roomId
          : preferredRoomIdRef.current;

      if (
        effectiveMap !== currentLoadout.mapId ||
        effectiveFormat !== currentLoadout.gameFormat ||
        effectiveMode !== currentLoadout.matchMode
      ) {
        const synced: LoadoutConfig = {
          ...currentLoadout,
          mapId: effectiveMap,
          gameFormat: effectiveFormat,
          matchMode: effectiveMode,
          vf: isCeoVerified(),
        };
        loadoutRef.current = synced;
        setLoadout(synced);
        saveLoadout(synced);
        engineRef.current?.updateLoadout(synced);
      } else {
        engineRef.current?.updateLoadout(currentLoadout);
      }

      preferredRoomIdRef.current = null;
      setPendingSquadLaunch(null);

      clearMatchmakingTimers();
      activeOnlineRoomRef.current = null;
      setActiveRoomId(null);
      setRealPlayersCount(1);
      setFriendsOpen(false);
      setSummary(null);
      setHud(null);
      setKillFeed([]);
      setDamageNumbers([]);
      setNotifications([]);
      const startCount = 1 + squadFriends.length;
      setMatchmakingCount(startCount);
      setPhase('matchmaking');

      if (mpRef.current) {
        if (mpRef.current.isConnected() && activeSquadId && !roomToUse && (!squadLeaderId || squadLeaderId === localPlayerId)) {
          mpRef.current.launchSquadMatch({
            gameFormat: effectiveFormat,
            mapId: effectiveMap,
            matchMode: effectiveMode,
          });
        }
        const effectiveTeamSize = currentLoadout.brTeamSize || 'squad';
        const effectiveAutoFill = currentLoadout.autoFillTeam !== false;
        const joinPromise = mpRef.current
          .joinOnlineMatch({
            mapId: effectiveMap,
            gameFormat: effectiveFormat,
            matchMode: effectiveMode,
            teamSize: effectiveTeamSize,
            autoFill: effectiveAutoFill,
            squadId: activeSquadId,
            squadMemberIds: squadIds,
            preferredRoomId: roomToUse,
            nick: currentLoadout.nick || BASE_CHARACTERS[currentLoadout.sel]?.n || 'Jogador',
            look: buildLookSummary(currentLoadout, inventory.prem),
          })
          .then((room) => {
            if (room && (phaseRef.current === 'matchmaking' || phaseRef.current === 'playing')) {
              activeOnlineRoomRef.current = room;
              setActiveRoomId(room.roomId);
              setRealPlayersCount(1 + room.players.length);
              if (phaseRef.current === 'playing') {
                engineRef.current?.attachOnlineRoom(room);
              }
            }
            return room;
          })
          .finally(() => {
            if (pendingJoinPromiseRef.current === joinPromise) {
              pendingJoinPromiseRef.current = null;
            }
          });
        pendingJoinPromiseRef.current = joinPromise;
      }

      void enterFullscreen(true);

      const targetTotalPlayers = getModeTotalPlayers(effectiveFormat, effectiveMap);
      let count = startCount;
      // Deliberate, silky-smooth ~2.35s loading ramp so the first loading screen glides cleanly into the Pre-Match Lobby
      const totalSteps = 22;
      const remainingPlayers = Math.max(1, targetTotalPlayers - startCount);
      let stepIdx = 0;
      matchmakingIntervalRef.current = window.setInterval(() => {
        stepIdx += 1;
        const t = Math.min(1, stepIdx / totalSteps);
        const eased = 1 - Math.pow(1 - t, 2.2);
        count = stepIdx >= totalSteps
          ? targetTotalPlayers
          : Math.min(targetTotalPlayers, Math.max(count, startCount + Math.round(remainingPlayers * eased)));
        setMatchmakingCount(count);
        if (stepIdx >= totalSteps || count >= targetTotalPlayers) {
          if (matchmakingIntervalRef.current !== null) {
            window.clearInterval(matchmakingIntervalRef.current);
            matchmakingIntervalRef.current = null;
          }
          matchmakingTimeoutRef.current = window.setTimeout(() => {
            matchmakingTimeoutRef.current = null;
            if (launchingMatchRef.current) return;
            launchingMatchRef.current = true;
            void (async () => {
              try {
                if (pendingJoinPromiseRef.current && !activeOnlineRoomRef.current) {
                  await Promise.race([
                    pendingJoinPromiseRef.current,
                    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 650)),
                  ]);
                }
                if (phaseRef.current !== 'matchmaking') return;
                // Yield two paint frames so the 100% progress bar finishes smoothly before spawning the 3D Pre-Match Island
                await new Promise<void>((resolve) =>
                  window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())),
                );
                if (phaseRef.current !== 'matchmaking') return;
                const eng = engineRef.current;
                if (!eng) {
                  setPhase('lobby');
                  pushToast('Motor 3D indisponível no momento. Tente novamente.');
                  return;
                }
                const ok = eng.startMatch(squadFriends, activeOnlineRoomRef.current);
                if (ok) {
                  setPhase('playing');
                } else {
                  setPhase('lobby');
                  pushToast('Não foi possível iniciar a partida. Tente novamente.');
                }
              } finally {
                launchingMatchRef.current = false;
              }
            })();
          }, 260);
        }
      }, 96);
    },
    [activeSquadId, clearMatchmakingTimers, inventory.prem, localPlayerId, pushToast, squadFriends, squadIds, squadLeaderId],
  );

  const handleJoinSquadLaunch = useCallback(
    (ev: SquadMatchLaunchEvent) => {
      applySquadSyncedSettings({
        gameFormat: ev.gameFormat,
        mapId: ev.mapId,
        matchMode: ev.matchMode,
      });
      startMatchFlow({
        roomId: ev.roomId,
        mapId: ev.mapId,
        matchMode: ev.matchMode,
        gameFormat: ev.gameFormat,
      });
    },
    [applySquadSyncedSettings, startMatchFlow],
  );

  const handleReturnLobby = useCallback(() => {
    launchingMatchRef.current = false;
    clearMatchmakingTimers();
    mpRef.current?.leaveOnlineMatch();
    activeOnlineRoomRef.current = null;
    setActiveRoomId(null);
    setRealPlayersCount(1);
    setSummary(null);
    setHud(null);
    // Show the unified game loading screen immediately and yield two frames before match scene teardown so there is zero hitch
    setPhase('returning');
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        engineRef.current?.returnToLobby();
        engineRef.current?.setSquad(squadFriends);
      });
    });
  }, [clearMatchmakingTimers, squadFriends]);

  const handleFinishReturning = useCallback(() => {
    setPhase('lobby');
  }, []);

  const bindMinimap = useCallback((canvas: HTMLCanvasElement | null) => {
    engineRef.current?.setMinimapCanvas(canvas);
  }, []);

  const bindTeammateOverlay = useCallback((el: HTMLDivElement | null) => {
    engineRef.current?.setTeammateOverlay(el);
  }, []);

  const bindLobbyNameplateOverlay = useCallback((el: HTMLDivElement | null) => {
    engineRef.current?.setLobbyNameplateOverlayElement(el);
  }, []);

  const toggleExpandMap = useCallback((expanded: boolean) => {
    engineRef.current?.setExpandedMap(expanded);
  }, []);

  // Stable callback bundle so React.memo on LobbyOverlay & MatchHud avoids re-renders on parent state churn
  const engineActions = useMemo(
    () => ({
      uiClick: () => engineRef.current?.sound.uiClick(),
      triggerHeroPose: () => engineRef.current?.setLobbyState('hero_pose'),
      playEmote: (id: EmoteId) => engineRef.current?.playEmote(id),
      stopEmote: () => engineRef.current?.stopEmote(),
      previewEvoWeapon: (skinIdx: number | null, evoLevel: number) => engineRef.current?.setLobbyEvoPreview(skinIdx, evoLevel),
      previewHero: (heroIdx: number | null) => engineRef.current?.previewLobbyHero(heroIdx),
      clearPreview: () => engineRef.current?.clearLobbyPreviewOverrides(),
      interact: () => engineRef.current?.interact(),
      exitVehicle: () => engineRef.current?.exitVehicle(),
      reload: () => engineRef.current?.triggerReload(),
      switchWeapon: (w: number) => engineRef.current?.switchWeapon(w),
      cycleWeapon: () => engineRef.current?.cycleWeapon(),
      toggleAds: () => engineRef.current?.toggleAds(),
      toggleCrouch: () => engineRef.current?.toggleCrouch(),
      cycleCamera: () => engineRef.current?.cycleCamera(),
      throwGrenade: () => engineRef.current?.throwGrenade(),
      throwSmokeGrenade: () => engineRef.current?.throwSmokeGrenade(),
      toggleSilencer: () => engineRef.current?.toggleSilencer(),
      cycleScope: () => engineRef.current?.cycleHoloScope(),
      useMedkit: () => engineRef.current?.useMedkit(),
      deployIceWall: () => engineRef.current?.deployIceWall(),
      startIceWallPreview: () => engineRef.current?.startIceWallPreview(),
      confirmIceWallPreview: () => engineRef.current?.confirmIceWallPreview(),
      cancelIceWallPreview: () => engineRef.current?.cancelIceWallPreview(),
      toggleDrone: () => engineRef.current?.toggleReconDrone(),
      droneVertical: (dir: -1 | 0 | 1) => engineRef.current?.setDroneVertical(dir),
      pingEnemy: () => engineRef.current?.markEnemyPing(),
      pingMapPoint: (x: number, z: number) => engineRef.current?.markEnemyPingAt(x, z),
      toggleMic: () => engineRef.current?.toggleMic(),
      cycleVoiceMode: () => engineRef.current?.cycleVoiceMode(),
      toggleVoiceChannel: () => engineRef.current?.toggleVoiceChannel(),
      toggleMutePeer: (id: string) => engineRef.current?.toggleMuteSquadMember(id),
      pushToTalk: (active: boolean) => engineRef.current?.setPushToTalk(active),
      touchJoystick: (x: number, z: number, sprint: boolean) => engineRef.current?.setTouchJoystick(x, z, sprint),
      touchLook: (dx: number, dy: number) => engineRef.current?.addTouchLook(dx, dy),
      touchFire: (firing: boolean) => engineRef.current?.setTouchFire(firing),
      touchJump: (down: boolean) => engineRef.current?.setTouchJump(down),
      collectDropItem: (dropId: number, itemId: string) => engineRef.current?.collectDropItem(dropId, itemId),
      collectDropWeapons: (dropId: number) => engineRef.current?.collectAllDropWeapons(dropId),
      collectAllDrop: (dropId: number) => engineRef.current?.collectAllDropItems(dropId),
      closeDrop: () => engineRef.current?.closeDropInspector(),
      spectateNext: () => engineRef.current?.spectateNext(),
      spectatePrev: () => engineRef.current?.spectatePrev(),
      spectateFinish: () => engineRef.current?.finishSpectatingToSummary(),
      toggleClashShop: () => engineRef.current?.toggleClashShop(),
      buyClashItem: (itemId: string) => engineRef.current?.buyClashItem(itemId),
      skipClashBuy: () => engineRef.current?.skipClashBuyPhase(),
      buyVendingItem: (
        itemId:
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
          | 'bounty_contract',
      ) => engineRef.current?.buyVendingItem(itemId),
      closeVending: () => engineRef.current?.closeVendingMachine(),
      toggleSprint: () => engineRef.current?.toggleSprint(),
      peek: (dir: -1 | 0 | 1) => engineRef.current?.setPeek(dir),
      holdBreath: (active: boolean) => engineRef.current?.setHoldBreath(active),
      vehicleBoost: (active: boolean) => engineRef.current?.setVehicleBoost(active),
      vehicleHorn: () => engineRef.current?.honkVehicleHorn(),
      inventoryOpenChange: (open: boolean) => engineRef.current?.setInventoryOpen(open),
      dropWeapon: (slotIdx: number) => engineRef.current?.dropPlayerWeapon(slotIdx),
      equipScope: (variant: 0 | 1 | 2 | 3 | 4 | 5) => engineRef.current?.equipPlayerScope(variant),
      dropAttachment: (kind: 'scope' | 'silencer' | 'stock' | 'mag') =>
        engineRef.current?.dropPlayerAttachment(kind),
      dropSupply: (
        kind: 'medkit' | 'frag' | 'smoke' | 'ice_wall' | 'drone' | 'ammo',
        ammoCaliber?: '5.56mm' | '7.62mm' | '9mm' | '.50 AE' | '12 ga' | '.338',
        amount?: number,
      ) => engineRef.current?.dropPlayerSupply(kind, ammoCaliber, amount),
      pickupNearbyLoot: (uid: string) => engineRef.current?.pickupNearbyGroundLoot(uid),
      throwFlashbang: () => engineRef.current?.throwFlashbang(),
      throwMolotov: () => engineRef.current?.throwMolotov(),
      triggerSlide: () => engineRef.current?.triggerSlide(),
      switchTrainingWeapon: (weaponIndex: number) => engineRef.current?.switchTrainingWeapon(weaponIndex),
      setLobbyCameraMode: (mode: 'lobby' | 'armory_hero' | 'armory_weapon') =>
        engineRef.current?.setLobbyCameraMode(mode),
      adjustLobbyZoom: (delta: number) => engineRef.current?.adjustLobbyZoom(delta),
      rotateLobbyHero: (deltaRad: number) => engineRef.current?.rotateLobbyHero(deltaRad),
      resetLobbyCamera: () => engineRef.current?.resetLobbyCamera(),
      setLobbyChristmasMode: (enabled: boolean) => engineRef.current?.setLobbyChristmasMode(enabled),
      captureLobbyPhoto: () => engineRef.current?.captureLobbyPhotoDataUrl() ?? null,
      skipPrematchWait: () => engineRef.current?.skipPrematchWait(),
      completePrematchBoarding: () => engineRef.current?.completePrematchBoarding(),
      replayKillcam: () => engineRef.current?.replayKillcam(),
    }),
    [],
  );

  const handleOpenNotifications = useCallback(() => {
    setNotifInboxOpen(true);
    setAppNotifications((prev) => prev.map((n) => (n.read ? n : { ...n, read: true })));
  }, []);

  const handleOpenFriends = useCallback(() => setFriendsOpen(true), []);

  const handleOpenWebsite = useCallback(() => {
    engineRef.current?.sound.setLobbyMusic(false);
    setPhase('website');
  }, []);

  const handleStartMatchClick = useCallback(() => {
    engineRef.current?.setCustomRoomRules(null);
    if (loadoutRef.current.gameFormat === 'training') {
      const ok = engineRef.current?.startMatch([], null);
      if (ok) setPhase('playing');
      return;
    }
    startMatchFlow();
  }, [startMatchFlow]);

  const handleStartTraining = useCallback(() => {
    const nextLoadout = { ...loadoutRef.current, gameFormat: 'training' as const, mapId: 'a_ilha' as const };
    handleUpdateLoadout(nextLoadout);
    engineRef.current?.updateLoadout(nextLoadout);
    engineRef.current?.setCustomRoomRules(null);
    const ok = engineRef.current?.startMatch([], null);
    if (ok) setPhase('playing');
  }, [handleUpdateLoadout]);

  const handleLaunchCustomRoom = useCallback(
    (
      rules: import('./game/types').CustomRoomRules,
      mapId: import('./game/types').MapId,
      format: import('./game/types').GameFormat,
    ) => {
      const nextLoadout = { ...loadoutRef.current, mapId, gameFormat: format };
      handleUpdateLoadout(nextLoadout);
      engineRef.current?.updateLoadout(nextLoadout);
      engineRef.current?.setCustomRoomRules(rules);
      const ok = engineRef.current?.startMatch(squadFriends, null);
      if (ok) setPhase('playing');
    },
    [handleUpdateLoadout, squadFriends],
  );

  const handleForceUpdateClick = useCallback(() => {
    if (appUpdateState.updateAvailable) {
      reopenAppUpdatePrompt();
      return;
    }
    handleForceUpdate();
  }, [appUpdateState.updateAvailable, handleForceUpdate]);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.setPaused(!(hud?.paused ?? false));
  }, [hud?.paused]);

  const unreadNotificationsCount = useMemo(
    () =>
      appNotifications.filter((n) => !n.read).length +
      incomingFriendReqs.length +
      incomingSquadInvites.length +
      (pendingSquadLaunch ? 1 : 0),
    [appNotifications, incomingFriendReqs.length, incomingSquadInvites.length, pendingSquadLaunch],
  );

  return (
    <main id="mhp-landscape-stage" className="relative w-full h-[100dvh] min-h-[100dvh] overflow-hidden bg-[#080d14]">
      {/* Isolated WebGL Viewport (renders the 3D Animated Hangar in lobby & 3D arena in match) */}
      <div ref={canvasContainerRef} className="fixed inset-0 z-[1]" />

      {engineInitError && phase !== 'website' && (
        <div className="fixed inset-0 z-[110] bg-slate-950/96 flex flex-col items-center justify-center text-center p-6 gap-3">
          <div className="font-display text-xl font-bold text-amber-400">Erro ao iniciar motor 3D WebGL</div>
          <p className="text-sm text-slate-300 max-w-md">
            O navegador não conseguiu inicializar o contexto gráfico ({engineInitError}). Toque abaixo para recarregar o jogo.
          </p>
          <button
            type="button"
            onClick={() => handleForceUpdate()}
            className="px-5 py-2.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm cursor-pointer"
          >
            Recarregar Jogo
          </button>
        </div>
      )}

      {contextLost && (
        <div className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col items-center justify-center text-center p-6">
          <div className="font-display text-2xl font-bold text-amber-400 mb-2">Contexto gráfico reiniciando</div>
          <p className="text-sm text-slate-300 max-w-md">
            O driver WebGL foi interrompido temporariamente. Recarregue a página se a cena não retornar em alguns segundos.
          </p>
        </div>
      )}

      {/* Advanced Real-Time Notification Center & Lobby Inbox (Hidden on entry/loading screens) */}
      {phase === 'lobby' && (
        <Suspense fallback={null}>
          <NotificationCenter
            toastMessage={serverToast}
            onDismissToast={() => setServerToast(null)}
            urlInviterId={urlInviterId}
            onlinePlayers={onlinePlayers}
            incomingFriendReqs={incomingFriendReqs}
            incomingSquadInvites={incomingSquadInvites}
            pendingLaunch={pendingSquadLaunch}
            feedItems={appNotifications}
            inboxOpen={notifInboxOpen}
            onToggleInbox={(open) => {
              setNotifInboxOpen(open);
              if (open) {
                setAppNotifications((prev) => prev.map((n) => (n.read ? n : { ...n, read: true })));
              }
            }}
            onAcceptUrlInvite={handleAcceptUrlInvite}
            onDismissUrlInvite={clearUrlInviteQuery}
            onRespondFriendRequest={handleRespondFriendRequest}
            onRespondSquadInvite={handleRespondSquadInvite}
            onJoinSquadLaunch={handleJoinSquadLaunch}
            onDismissSquadLaunch={() => setPendingSquadLaunch(null)}
            onInviteFriendById={handleInviteFriend}
            onOpenUpdatePrompt={() => reopenAppUpdatePrompt()}
            onDismissFeedItem={(id) =>
              setAppNotifications((prev) => prev.filter((item) => item.id !== id))
            }
            onClearFeed={() => setAppNotifications([])}
            onUiClick={() => engineRef.current?.sound.uiClick()}
          />
        </Suspense>
      )}

      {phase === 'website' && (
        <Suspense fallback={null}>
          <BetaSitePage
            playerName={loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'Jogador'}
            onlinePlayersCount={Math.max(1, onlinePlayers.length)}
            engineReady={engineReady}
            initialGuide={initialRoute.initialGuide}
            serverAppVersion={serverAppVersion}
            autoUpdatingLabel={autoUpdatingLabel}
            onPlayWeb={() => {
              engineRef.current?.sound.uiClick();
              void enterFullscreen(true);
              setChristmasVideoDone(false);
              setPhase('loading');
            }}
            onForceUpdate={() => handleForceUpdate()}
          />
        </Suspense>
      )}

      {phase === 'loading' && !christmasVideoDone && (
        <ChristmasLoadingVideo
          engineReady={engineReady}
          paused={Boolean(appUpdateState.updateAvailable && appUpdateState.promptOpen)}
          onComplete={() => setChristmasVideoDone(true)}
        />
      )}

      {phase !== 'website' &&
        phase !== 'loading' &&
        !domFullscreen &&
        isTouchOrMobileDevice() &&
        isFullscreenApiSupported() && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void enterFullscreen(true);
            }}
            className="fixed left-1/2 -translate-x-1/2 top-[calc(var(--sat)+6px)] z-[130] px-2.5 py-1 rounded-md bg-slate-950/90 hover:bg-slate-900 border border-emerald-400/70 text-emerald-200 text-[10px] font-bold tracking-wide shadow-lg cursor-pointer pointer-events-auto"
          >
            Tela Cheia · Ocultar ícones do celular
          </button>
        )}

      <AppUpdatePromptModal
        updateState={appUpdateState}
        inActiveMatch={phase === 'playing' || phase === 'intro_drop' || phase === 'matchmaking'}
        onUpdateReadyToStart={() => {
          setAutoUpdatingLabel(null);
          if (phaseRef.current === 'website') {
            setChristmasVideoDone(false);
            setPhase('loading');
          }
          setServerToast('Atualização aplicada! Iniciando o jogo normalmente.');
          if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = window.setTimeout(() => {
            toastTimerRef.current = null;
            setServerToast(null);
          }, 3400);
        }}
      />

      {phase === 'loading' && christmasVideoDone && (
        <LoadScreen
          engineReady={engineReady}
          playerName={loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'Jogador'}
          playerId={localPlayerId}
          onlineCount={Math.max(1, onlinePlayers.length)}
          mpConnected={mpConnected}
          hasElitePass={inventory.prem}
          appUpdateState={appUpdateState}
          onApplyNickname={(nextNick) => {
            const cleaned = nextNick.trim().slice(0, 20);
            if (!cleaned) return;
            handleUpdateLoadout({ ...loadoutRef.current, nick: cleaned });
          }}
          onOpenWebsite={() => {
            engineRef.current?.sound.setLobbyMusic(false);
            setPhase('website');
          }}
          onEnterLobby={() => {
            engineRef.current?.sound.uiClick();
            engineRef.current?.sound.setLobbyMusic(false);
            void enterFullscreen(true);
            setIntroDropState({
              progress: 0,
              altitudeM: 4200,
              speedKmh: 680,
              stageLabel: 'Sobrevoo · Aeronave Tática',
            });
            setPhase('intro_drop');
            engineRef.current?.startIntroDrop();
          }}
        />
      )}

      {phase === 'intro_drop' && (
        <IntroDropOverlay
          playerName={loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'Jogador'}
          hasElitePass={inventory.prem}
          mapId={loadout.mapId}
          dropState={introDropState}
          onSkip={() => engineRef.current?.finishIntroDrop()}
        />
      )}

      {phase === 'lobby' && (
        <>
          <LobbyOverlay
            loadout={loadout}
            inventory={inventory}
            friends={friends}
            squadIds={squadIds}
            squadLeaderId={squadLeaderId}
            localPlayerId={localPlayerId}
            onlinePlayers={onlinePlayers}
            onlinePlayersCount={Math.max(1, onlinePlayers.length)}
            pendingRequestsCount={incomingFriendReqs.length + incomingSquadInvites.length}
            unreadNotificationsCount={unreadNotificationsCount}
            mpConnected={mpConnected}
            mpLatencyMs={mpLatencyMs}
            mpJitterMs={mpJitterMs}
            mpStabilityPct={mpStabilityPct}
            mpFallbackHttp={mpFallbackHttp}
            lobbyFps={lobbyFps}
            onOpenNotifications={handleOpenNotifications}
            onCopyInviteLink={handleCopyInviteLink}
            onUpdateLoadout={handleUpdateLoadout}
            onBuyItem={handleBuyItem}
            onShopTransaction={handleShopTransaction}
            onBuyPremiumPass={handleBuyPremiumPass}
            onCreditRecharge={handleCreditRecharge}
            onGrantLobbyReward={handleGrantLobbyReward}
            onJoinByTeamCode={handleJoinByTeamCode}
            partnershipPass={partnershipPass}
            onBuyPartnershipPass={handleBuyPartnershipPass}
            onClaimPartnershipTier={handleClaimPartnershipTier}
            onDimasRoyaleSpin={handleDimasRoyaleSpin}
            onOpenFriends={handleOpenFriends}
            onKickSquadMember={handleKickSquadMember}
            onStartMatch={handleStartMatchClick}
            onStartTraining={handleStartTraining}
            onLaunchCustomRoom={handleLaunchCustomRoom}
            onTriggerHeroPose={engineActions.triggerHeroPose}
            onPreviewEvoWeapon={engineActions.previewEvoWeapon}
            onPreviewHero={engineActions.previewHero}
            onClearPreview={engineActions.clearPreview}
            onLobbyCameraModeChange={engineActions.setLobbyCameraMode}
            onAdjustLobbyZoom={engineActions.adjustLobbyZoom}
            onRotateLobbyHero={engineActions.rotateLobbyHero}
            onResetLobbyCamera={engineActions.resetLobbyCamera}
            onSetLobbyChristmasMode={engineActions.setLobbyChristmasMode}
            onCaptureLobbyPhoto={engineActions.captureLobbyPhoto}
            onOpenWebsite={handleOpenWebsite}
            onPlayEmote={engineActions.playEmote}
            onStopEmote={engineActions.stopEmote}
            onLobbyNameplateMount={bindLobbyNameplateOverlay}
            serverAppVersion={serverAppVersion}
            onForceUpdate={handleForceUpdateClick}
            onManualCloudSync={handleManualCloudSync}
            lobbyMusicTrack={lobbyMusicTrack}
            onSelectLobbyMusicFile={handleSelectLobbyMusicFile}
            onResetLobbyMusic={handleResetLobbyMusic}
            lobbyVoice={lobbyVoice}
            onToggleMic={engineActions.toggleMic}
            onCycleVoiceMode={engineActions.cycleVoiceMode}
            onToggleVoiceChannel={engineActions.toggleVoiceChannel}
            onToggleMuteVoicePeer={engineActions.toggleMutePeer}
            onUiClick={engineActions.uiClick}
          />
          {friendsOpen && (
            <Suspense fallback={null}>
              <FriendsPanel
                friends={friends}
                onlinePlayers={onlinePlayers}
                incomingFriendReqs={incomingFriendReqs}
                incomingSquadInvites={incomingSquadInvites}
                localPlayerId={localPlayerId}
                squadLeaderId={squadLeaderId}
                activeGameFormat={loadout.gameFormat}
                activeMapId={loadout.mapId}
                mpConnected={mpConnected}
                squadIds={squadIds}
                pendingInviteIds={pendingInviteIds}
                playerNick={loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'Você'}
                playerVerified={Boolean(loadout.vf)}
                hasElitePass={inventory.prem}
                likedIds={inventory.likedIds ?? []}
                shareInviteUrl={shareInviteUrl}
                onCopyInviteLink={handleCopyInviteLink}
                onClose={() => setFriendsOpen(false)}
                onAddFriend={handleAddFriend}
                onAddOnlinePlayer={handleAddOnlinePlayer}
                onRespondFriendRequest={handleRespondFriendRequest}
                onRespondSquadInvite={handleRespondSquadInvite}
                onRemoveFriend={handleRemoveFriend}
                onInviteFriend={handleInviteFriend}
                onInviteOnlinePlayer={handleInviteOnlinePlayer}
                onCancelInvite={handleCancelInvite}
                onKickSquadMember={handleKickSquadMember}
                onGiveLike={handleGiveLike}
                onUiClick={() => engineRef.current?.sound.uiClick()}
              />
            </Suspense>
          )}
        </>
      )}

      {phase === 'matchmaking' && (
        <LobbyVideoLoadScreen
          mode="matchmaking"
          playerName={loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'Jogador'}
          hasElitePass={inventory.prem}
          squadCount={1 + squadFriends.length}
          playersReady={matchmakingCount}
          totalPlayers={getModeTotalPlayers(loadout.gameFormat, loadout.mapId)}
          realPlayersCount={realPlayersCount}
          roomId={activeRoomId || undefined}
          soundEnabled={loadout.sd}
          iceWallKey={loadout.keybinds.iceWall}
          onLaunchNow={launchMatchNow}
          onCancelMatchmaking={cancelMatchmaking}
        />
      )}

      {phase === 'playing' && hud && (
        <HudErrorBoundary onReset={handleReturnLobby}>
          <MatchHud
            hud={hud}
            loadout={loadout}
            rankedPoints={inventory.rankedPoints ?? 300}
            killFeed={killFeed}
            damageNumbers={damageNumbers}
            notifications={notifications}
            onUiClick={engineActions.uiClick}
            onBindMinimap={bindMinimap}
            onBindTeammateOverlay={bindTeammateOverlay}
            onToggleExpandMap={toggleExpandMap}
            onUpdateLoadout={handleUpdateLoadout}
            onApplyHudPreset={handleApplyHudPreset}
            onTogglePause={handleTogglePause}
            onQuitToLobby={handleReturnLobby}
            onInteract={engineActions.interact}
            onExitVehicle={engineActions.exitVehicle}
            onReload={engineActions.reload}
            onSwitchWeapon={engineActions.switchWeapon}
            onCycleWeapon={engineActions.cycleWeapon}
            onToggleAds={engineActions.toggleAds}
            onToggleCrouch={engineActions.toggleCrouch}
            onCycleCamera={engineActions.cycleCamera}
            onThrowGrenade={engineActions.throwGrenade}
            onThrowSmokeGrenade={engineActions.throwSmokeGrenade}
            onThrowFlashbang={engineActions.throwFlashbang}
            onThrowMolotov={engineActions.throwMolotov}
            onTriggerSlide={engineActions.triggerSlide}
            onSwitchTrainingWeapon={engineActions.switchTrainingWeapon}
            onToggleSilencer={engineActions.toggleSilencer}
            onCycleScope={engineActions.cycleScope}
            onUseMedkit={engineActions.useMedkit}
            onDeployIceWall={engineActions.deployIceWall}
            onStartIceWallPreview={engineActions.startIceWallPreview}
            onConfirmIceWallPreview={engineActions.confirmIceWallPreview}
            onCancelIceWallPreview={engineActions.cancelIceWallPreview}
            onToggleDrone={engineActions.toggleDrone}
            onDroneVertical={engineActions.droneVertical}
            onPingEnemy={engineActions.pingEnemy}
            onPingMapPoint={engineActions.pingMapPoint}
            onToggleMic={engineActions.toggleMic}
            onCycleVoiceMode={engineActions.cycleVoiceMode}
            onToggleVoiceChannel={engineActions.toggleVoiceChannel}
            onToggleMutePeer={engineActions.toggleMutePeer}
            onPushToTalk={engineActions.pushToTalk}
            onTouchJoystick={engineActions.touchJoystick}
            onTouchLook={engineActions.touchLook}
            onTouchFire={engineActions.touchFire}
            onTouchJump={engineActions.touchJump}
            onCollectDropItem={engineActions.collectDropItem}
            onCollectDropWeapons={engineActions.collectDropWeapons}
            onCollectAllDrop={engineActions.collectAllDrop}
            onCloseDrop={engineActions.closeDrop}
            onSpectateNext={engineActions.spectateNext}
            onSpectatePrev={engineActions.spectatePrev}
            onSpectateLike={handleSpectateLike}
            onSpectateFinish={engineActions.spectateFinish}
            onToggleClashShop={engineActions.toggleClashShop}
            onPeek={engineActions.peek}
            onHoldBreath={engineActions.holdBreath}
            onBuyClashItem={engineActions.buyClashItem}
            onSkipClashBuy={engineActions.skipClashBuy}
            onToggleSprint={engineActions.toggleSprint}
            onVehicleBoost={engineActions.vehicleBoost}
            onVehicleHorn={engineActions.vehicleHorn}
            onInventoryOpenChange={engineActions.inventoryOpenChange}
            onDropWeapon={engineActions.dropWeapon}
            onEquipScope={engineActions.equipScope}
            onDropAttachment={engineActions.dropAttachment}
            onDropSupply={engineActions.dropSupply}
            onPickupNearbyLoot={engineActions.pickupNearbyLoot}
            ownedItems={inventory.own}
            onPlayEmote={engineActions.playEmote}
            onBuyVendingItem={engineActions.buyVendingItem}
            onCloseVending={engineActions.closeVending}
            onSkipPrematchWait={engineActions.skipPrematchWait}
            onReplayKillcam={engineActions.replayKillcam}
          />
        </HudErrorBoundary>
      )}

      {phase === 'playing' && hud?.prematch?.boarding && (
        <ReturnLoadScreen
          variant="boarding"
          playerName={loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'Jogador'}
          hasElitePass={inventory.prem}
          matchMode={loadout.matchMode}
          mapId={loadout.mapId}
          onComplete={engineActions.completePrematchBoarding}
        />
      )}

      {phase === 'playing' && !hud && (
        <div className="fixed inset-0 z-40 bg-[#050a14] text-white flex flex-col justify-end overflow-hidden select-none">
          <ChristmasSunsetBackdrop
            intensity="full"
            showStringLights
            showGiftDrops
            scrimStrength="light"
          />
          <div className="relative z-10 mhp-safe-x mhp-safe-bottom pb-3 sm:px-6 sm:pb-4">
            <div className="max-w-sm sm:max-w-md mx-auto rounded-xl bg-[#070d1a]/92 border border-amber-400/40 px-3 py-2 flex items-center justify-between gap-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.68)]">
              <div className="flex-1 min-w-0">
                <ChristmasProgressBar
                  progress={78}
                  label="SINCRONIZANDO MAPA 3D…"
                  sublabel="Preparando terreno, casas e controles"
                  rightText="78%"
                />
              </div>
              <button
                type="button"
                onClick={handleReturnLobby}
                className="h-7 px-2.5 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-[10px] whitespace-nowrap shrink-0 cursor-pointer"
              >
                LOBBY
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === 'returning' && (
        <ReturnLoadScreen
          variant="returning"
          playerName={loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'Jogador'}
          hasElitePass={inventory.prem}
          matchMode={loadout.matchMode}
          mapId={loadout.mapId}
          onComplete={handleFinishReturning}
        />
      )}

      {phase === 'ended' && summary && (
        <Suspense fallback={null}>
          <MatchSummaryModal
            summary={summary}
            hasElitePass={inventory.prem}
            killerLiked={Boolean(summary.killerId && (inventory.likedIds ?? []).includes(summary.killerId))}
            onGiveKillerLike={handleGiveLike}
            onPlayAgain={() => startMatchFlow()}
            onReturnLobby={handleReturnLobby}
          />
        </Suspense>
      )}
      {serverRestartCountdown && (
        <div
          role="alert"
          aria-live="assertive"
          className="codm-modal-slam fixed top-4 left-1/2 -translate-x-1/2 z-[130] w-[min(92vw,460px)] px-4 py-3 rounded-xl bg-[#0b1322]/96 border-2 border-amber-400 shadow-2xl text-center space-y-1"
        >
          <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-display font-black text-amber-300 uppercase tracking-wide">
            <CodmLoadingEmblem size="xs" />
            <span>Servidor Reiniciando com Nova Atualização ({serverRestartCountdown.version})</span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-200 font-semibold">
            Aplicando atualização automática em{' '}
            <span className="font-mono-num text-amber-300 font-black text-sm">
              {serverRestartCountdown.secondsLeft}s
            </span>
            … Seu progresso foi salvo.
          </p>
        </div>
      )}
      {autoUpdatingLabel && !serverRestartCountdown && (
        <div
          role="status"
          aria-live="polite"
          className="codm-panel-in fixed bottom-4 left-1/2 -translate-x-1/2 z-[120] px-4 py-2.5 rounded-lg bg-[#0d1524]/95 border border-amber-400/60 shadow-2xl text-xs sm:text-sm font-display font-bold text-amber-200 flex items-center gap-2.5"
        >
          <CodmLoadingEmblem size="xs" />
          <span>Servidor atualizado · Carregando {autoUpdatingLabel}…</span>
        </div>
      )}
    </main>
  );
}
