import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crosshair,
  Eye,
  Layers,
  Link2,
  Lock,
  Palette,
  RotateCcw,
  RotateCw,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  User,
  VolumeX,
} from 'lucide-react';
import {
  BANNERS,
  BASE_CHARACTERS,
  CEO_EMAIL,
  DEFAULT_MODULAR_OUTFIT,
  HEROES,
  PARACHUTE_SKINS,
  WEAPONS,
  WEAPON_SKINS,
  clearCeoVerification,
  getWeaponCaliber,
  verifyCeoIdentity,
} from '../game/constants';
import {
  deleteCustomGlbMod,
  importCustomGlbFile,
  importCustomModelFromUrl,
  listCustomGlbMods,
  type CustomGlbModMeta,
} from '../game/customGlbImporter';
import { PROFILE_AVATARS, getHeroPortrait } from '../game/heroPortraits';
import {
  MODULAR_BACKGEAR_OPTIONS,
  MODULAR_HEADGEAR_OPTIONS,
  MODULAR_OUTFIT_TINTS,
  MODULAR_VEST_OPTIONS,
} from '../game/modularGear';
import type { LoadoutConfig, LobbyCameraMode, ModularOutfitConfig, PlayerInventory } from '../game/types';
import { AnimatedAvatar } from './AnimatedAvatar';
import { BannerPlate } from './BannerPlate';
import { VerifiedVBadge } from './VerifiedVBadge';
import { CharacterAvatarSvg, ParachuteSvg, WeaponSvg } from './WeaponIcons';
import { WeaponBrandLogo } from './WeaponLogos';

interface SplitScreenArmoryProps {
  loadout: LoadoutConfig;
  inventory: PlayerInventory;
  onUpdateLoadout: (patch: Partial<LoadoutConfig>) => void;
  onOpenShopSection: (section: 'heroes' | 'evo_weapons' | 'realistic_weapons' | 'parachutes' | 'avatars' | 'banners') => void;
  onCameraModeChange?: (mode: LobbyCameraMode) => void;
  onTriggerHeroPose?: () => void;
  onPreviewEvoWeapon?: (skinIndex: number | null, evoLevel: number) => void;
  onPreviewHero?: (heroIdx: number | null) => void;
  onClearPreview?: () => void;
  onUiClick: () => void;
}

type ArmorySection = 'weapons' | 'skins' | 'heroes' | 'gear' | 'identity';

const SECONDARY_WEAPON_IDS = [4, 5, 10, 12, 14];
const PRIMARY_WEAPON_IDS = WEAPONS.map((w) => w.id).filter((id) => !SECONDARY_WEAPON_IDS.includes(id));

const RIG_TYPE_LABELS: Record<CustomGlbModMeta['rigType'], string> = {
  mixamo: 'Mixamo Rig',
  rpm: 'Ready Player Me',
  vrm: 'VRM Humanoide',
  unreal: 'Unreal Rig',
  biped: 'Biped 3D',
  mhp: 'Rig Nativo',
  generic: 'Rig Humanoide',
  static: 'Malha 3D Animada',
};

function computeWeaponBars(weaponIndex: number) {
  const w = WEAPONS[weaponIndex] || WEAPONS[0];
  const rawDamage = w.dmg * Math.max(1, w.pel * 0.72);
  const damage = Math.min(100, Math.round((rawDamage / 145) * 100));
  const fireRate = Math.min(100, Math.round((0.05 / Math.max(0.045, w.rate)) * 100));
  const range = Math.min(100, Math.round((w.rng / 275) * 100));
  const accuracy = Math.min(100, Math.max(18, Math.round((1 - Math.min(0.05, w.sp) / 0.055) * 100)));
  const mag = Math.min(100, Math.round((w.mag / 36) * 100));
  return { damage, fireRate, range, accuracy, mag };
}

export const SplitScreenArmory: React.FC<SplitScreenArmoryProps> = ({
  loadout,
  inventory,
  onUpdateLoadout,
  onOpenShopSection,
  onCameraModeChange,
  onTriggerHeroPose,
  onPreviewEvoWeapon,
  onPreviewHero,
  onClearPreview,
  onUiClick,
}) => {
  const [section, setSection] = useState<ArmorySection>('weapons');
  const [cameraFocus, setCameraFocus] = useState<'armory_hero' | 'armory_weapon'>('armory_weapon');
  const [hoveredWeaponId, setHoveredWeaponId] = useState<number | null>(null);
  const [evoLevel, setEvoLevel] = useState<number>(7);
  const [ceoEmailInput, setCeoEmailInput] = useState('');
  const [ceoAuthFeedback, setCeoAuthFeedback] = useState<string | null>(null);
  const [brokenPortraits, setBrokenPortraits] = useState<Record<number, boolean>>({});
  const [customMods, setCustomMods] = useState<CustomGlbModMeta[]>([]);
  const [glbImporting, setGlbImporting] = useState(false);
  const [fbxUrlInput, setFbxUrlInput] = useState('');
  const [glbFeedback, setGlbFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const glbFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    onCameraModeChange?.(cameraFocus);
  }, [cameraFocus, onCameraModeChange]);

  useEffect(() => {
    let alive = true;
    void listCustomGlbMods().then((mods) => {
      if (alive) setCustomMods(mods);
    });
    return () => {
      alive = false;
    };
  }, []);

  const handleSectionSwitch = (next: ArmorySection) => {
    onUiClick();
    setSection(next);
    if (next === 'weapons' || next === 'skins') {
      setCameraFocus('armory_weapon');
    } else {
      setCameraFocus('armory_hero');
    }
  };

  const currentOutfit: ModularOutfitConfig = loadout.modularOutfit || DEFAULT_MODULAR_OUTFIT;

  const updateModularOutfit = (patch: Partial<ModularOutfitConfig>) => {
    onUiClick();
    setCameraFocus('armory_hero');
    onClearPreview?.();
    onUpdateLoadout({
      modularOutfit: {
        ...currentOutfit,
        ...patch,
      },
    });
    onTriggerHeroPose?.();
  };

  const handleGlbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setGlbImporting(true);
    setGlbFeedback(null);
    try {
      const meta = await importCustomGlbFile(file);
      const mods = await listCustomGlbMods();
      setCustomMods(mods);
      setCameraFocus('armory_hero');
      onClearPreview?.();
      onUpdateLoadout({
        customGlbId: meta.id,
        customGlbName: meta.name,
      });
      onTriggerHeroPose?.();
      const fmtTag = (meta.format || 'glb').toUpperCase();
      setGlbFeedback({
        kind: 'ok',
        text: `"${meta.name}" (${fmtTag}) importado (${RIG_TYPE_LABELS[meta.rigType]}, ${meta.boneCount} ossos, ${meta.animationCount} animações) com sombras, empunhadura de armas e permissão total no jogo.`,
      });
    } catch (err) {
      setGlbFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Falha ao importar o arquivo .FBX/.GLB.',
      });
    } finally {
      setGlbImporting(false);
    }
  };

  const handleModelUrlImport = async () => {
    const trimmed = fbxUrlInput.trim();
    if (!trimmed) {
      setGlbFeedback({
        kind: 'err',
        text: 'Cole o link direto (RAW) do seu arquivo .FBX ou .GLB.',
      });
      return;
    }
    onUiClick();
    setGlbImporting(true);
    setGlbFeedback(null);
    try {
      const meta = await importCustomModelFromUrl(trimmed);
      const mods = await listCustomGlbMods();
      setCustomMods(mods);
      setFbxUrlInput('');
      setCameraFocus('armory_hero');
      onClearPreview?.();
      onUpdateLoadout({
        customGlbId: meta.id,
        customGlbName: meta.name,
      });
      onTriggerHeroPose?.();
      const fmtTag = (meta.format || 'fbx').toUpperCase();
      setGlbFeedback({
        kind: 'ok',
        text: `"${meta.name}" (${fmtTag}) carregado pelo link (${RIG_TYPE_LABELS[meta.rigType]}, ${meta.boneCount} ossos, ${meta.animationCount} animações) e salvo offline no aparelho.`,
      });
    } catch (err) {
      setGlbFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar o FBX. Verifique o link ou CORS.',
      });
    } finally {
      setGlbImporting(false);
    }
  };

  const handleDeleteMod = async (mod: CustomGlbModMeta) => {
    onUiClick();
    await deleteCustomGlbMod(mod.id);
    const mods = await listCustomGlbMods();
    setCustomMods(mods);
    if (loadout.customGlbId === mod.id) {
      onUpdateLoadout({ customGlbId: null, customGlbName: undefined });
    }
    setGlbFeedback({ kind: 'ok', text: `Mod "${mod.name}" removido.` });
  };

  const equippedWeaponId = loadout.pri;
  const inspectedWeaponId = hoveredWeaponId ?? equippedWeaponId;
  const inspectedWeapon = WEAPONS[inspectedWeaponId] || WEAPONS[0];
  const equippedBars = useMemo(() => computeWeaponBars(equippedWeaponId), [equippedWeaponId]);
  const inspectedBars = useMemo(() => computeWeaponBars(inspectedWeaponId), [inspectedWeaponId]);
  const isComparing = hoveredWeaponId !== null && hoveredWeaponId !== equippedWeaponId;
  const activeSkin = WEAPON_SKINS[loadout.ws] || WEAPON_SKINS[0];
  const activeHero = loadout.hr > 0 ? HEROES[loadout.hr - 1] : null;
  const activeBaseChar = BASE_CHARACTERS[loadout.sel] || BASE_CHARACTERS[0];
  const activeCharacterLabel = loadout.customGlbId
    ? `${loadout.customGlbName || 'Mod 3D'} (3D)`
    : activeHero
      ? activeHero.n
      : activeBaseChar.n;

  const statRows: { label: string; key: keyof typeof equippedBars; unit?: string; raw?: string }[] = [
    { label: 'Dano', key: 'damage', raw: `${inspectedWeapon.dmg}${inspectedWeapon.pel > 1 ? `×${inspectedWeapon.pel}` : ''}` },
    { label: 'Cadência', key: 'fireRate', raw: `${Math.round(60 / Math.max(0.04, inspectedWeapon.rate))} rpm` },
    { label: 'Alcance', key: 'range', raw: `${inspectedWeapon.rng}m` },
    { label: 'Precisão', key: 'accuracy', raw: `${inspectedBars.accuracy}%` },
    { label: 'Carregador', key: 'mag', raw: `${inspectedWeapon.mag}` },
  ];

  return (
    <div className="w-full h-full flex flex-col lg:flex-row justify-end lg:justify-between overflow-hidden pointer-events-none">
      {/* LEFT ~58%: Unobstructed Interactive 3D Hangar Viewport Showcase */}
      <div className="relative flex-1 min-h-[34dvh] lg:min-h-0 flex flex-col justify-between p-3 sm:p-5 pointer-events-none">
        {/* Top-Left Camera Controls over 3D Viewport */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto inline-flex items-center gap-1 rounded-lg bg-[#080f1d]/92 border border-white/14 p-1 shadow-lg">
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setCameraFocus('armory_hero');
              }}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                cameraFocus === 'armory_hero'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Herói</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setCameraFocus('armory_weapon');
              }}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                cameraFocus === 'armory_weapon'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>Zoom Arma</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onTriggerHeroPose?.();
              }}
              title="Executar pose 3D no hangar"
              className="px-2.5 py-1.5 rounded-md text-[11px] font-bold text-sky-300 hover:text-white hover:bg-white/10 flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Pose</span>
            </button>
          </div>

          <div className="hidden sm:block text-[11px] font-mono-num text-slate-300/90 bg-[#080f1d]/90 border border-white/10 rounded-md px-2.5 py-1">
            Arraste no 3D para girar 360°
          </div>
        </div>

        {/* Bottom-Left Floating Telemetry & Comparative Weapon Stat Card */}
        <div className="hidden sm:flex flex-col gap-2 max-w-[360px] pointer-events-auto">
          <div className="rounded-xl bg-[#070d19]/94 border border-white/14 p-3.5 shadow-2xl space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono-num uppercase tracking-[0.14em] text-amber-300/90">
                  {activeCharacterLabel} · {getWeaponCaliber(inspectedWeaponId)}
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-display text-lg font-extrabold text-white tracking-wide leading-none">
                    {inspectedWeapon.n}
                  </span>
                  <WeaponBrandLogo weaponId={inspectedWeapon.n} size="sm" showDetails={false} />
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                  Skin: <span className="text-slate-200 font-semibold">{activeSkin.n}</span>
                  {isComparing && (
                    <span className="text-sky-300 font-semibold"> · Comparando c/ {WEAPONS[equippedWeaponId]?.n}</span>
                  )}
                </div>
              </div>
              <div className="w-24 h-10 rounded-lg bg-slate-950/75 border border-white/10 flex items-center justify-center p-1 shrink-0">
                <WeaponSvg weaponIndex={inspectedWeaponId} skinIndex={loadout.ws} className="w-20 h-7" />
              </div>
            </div>

            {/* Comparative Stat Bars */}
            <div className="space-y-1.5">
              {statRows.map((row) => {
                const baseVal = equippedBars[row.key];
                const curVal = inspectedBars[row.key];
                const delta = isComparing ? curVal - baseVal : 0;
                return (
                  <div key={row.key} className="grid grid-cols-[72px_1fr_54px] items-center gap-2 text-[11px]">
                    <span className="text-slate-400 font-semibold">{row.label}</span>
                    <div className="relative h-1.5 rounded-full bg-slate-900 overflow-hidden border border-white/8">
                      <div
                        className="absolute inset-y-0 left-0 bg-amber-400 transition-all duration-200"
                        style={{ width: `${Math.min(baseVal, curVal)}%` }}
                      />
                      {delta > 0 && (
                        <div
                          className="absolute inset-y-0 bg-emerald-400 transition-all duration-200"
                          style={{ left: `${baseVal}%`, width: `${delta}%` }}
                        />
                      )}
                      {delta < 0 && (
                        <div
                          className="absolute inset-y-0 bg-rose-500/85 transition-all duration-200"
                          style={{ left: `${curVal}%`, width: `${Math.abs(delta)}%` }}
                        />
                      )}
                    </div>
                    <span
                      className={`font-mono-num text-right text-[10px] font-bold tabular-nums ${
                        delta > 0 ? 'text-emerald-300' : delta < 0 ? 'text-rose-300' : 'text-slate-200'
                      }`}
                    >
                      {delta !== 0 ? `${delta > 0 ? '+' : ''}${delta}` : row.raw}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Evo HDR Level Test Strip when skin is Evo/Glowing */}
            {(activeSkin.isEvo || activeSkin.isGlowing) && onPreviewEvoWeapon && (
              <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  Nível Evo HDR
                </span>
                <div className="flex items-center gap-1">
                  {[1, 3, 5, 7].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setEvoLevel(lvl);
                        onPreviewEvoWeapon(loadout.ws, lvl);
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono-num font-bold cursor-pointer transition-colors ${
                        evoLevel === lvl
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-900 border border-white/12 text-slate-300 hover:text-white'
                      }`}
                    >
                      Nv.{lvl}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT ~40%: Sleek Translucent Armory Customization Drawer */}
      <aside className="pointer-events-auto w-full lg:w-[430px] xl:w-[470px] max-h-[60dvh] lg:max-h-full h-full bg-[#080f1d]/96 border-t lg:border-t-0 lg:border-l border-white/14 flex flex-col overflow-hidden shadow-2xl">
        {/* Drawer Segmented Sub-Tabs */}
        <div className="grid grid-cols-5 gap-1 p-2 border-b border-white/10 bg-[#060b16]/90 shrink-0">
          {(
            [
              { id: 'weapons', label: 'Armas', icon: Swords },
              { id: 'skins', label: 'Skins', icon: Palette },
              { id: 'heroes', label: 'Heróis', icon: Shield },
              { id: 'gear', label: 'Roupas', icon: Layers },
              { id: 'identity', label: 'Perfil', icon: User },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSectionSwitch(tab.id)}
                className={`py-2 px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Drawer Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto game-scroll p-3.5 sm:p-4 space-y-5 text-slate-200">
          {/* SUB-TAB 1: WEAPONS */}
          {section === 'weapons' && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Arma Primária (Hangar 3D)
                  </span>
                  <span className="text-[11px] font-mono-num text-slate-400">
                    {WEAPONS[loadout.pri]?.n}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PRIMARY_WEAPON_IDS.map((id) => {
                    const w = WEAPONS[id];
                    const active = loadout.pri === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onMouseEnter={() => setHoveredWeaponId(id)}
                        onMouseLeave={() => setHoveredWeaponId(null)}
                        onClick={() => {
                          onUiClick();
                          setCameraFocus('armory_weapon');
                          onUpdateLoadout({ pri: id });
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-amber-400/15 border-amber-400 text-white'
                            : 'bg-slate-950/75 border-white/10 hover:border-white/25 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-xs font-extrabold truncate">{w.n}</span>
                          {active && <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                        </div>
                        <div className="h-9 flex items-center justify-center my-1">
                          <WeaponSvg weaponIndex={id} skinIndex={loadout.ws} className="w-24 h-7" />
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400">
                          <span>{w.at}</span>
                          <span>DMG {w.dmg}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-300">
                    Arma Secundária
                  </span>
                  <span className="text-[11px] font-mono-num text-slate-400">
                    {WEAPONS[SECONDARY_WEAPON_IDS[loadout.sec] ?? SECONDARY_WEAPON_IDS[0]]?.n}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {SECONDARY_WEAPON_IDS.map((id, secIdx) => {
                    const w = WEAPONS[id];
                    const active = loadout.sec === secIdx;
                    return (
                      <button
                        key={id}
                        type="button"
                        onMouseEnter={() => setHoveredWeaponId(id)}
                        onMouseLeave={() => setHoveredWeaponId(null)}
                        onClick={() => {
                          onUiClick();
                          onUpdateLoadout({ sec: secIdx });
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-sky-500/18 border-sky-400 text-white'
                            : 'bg-slate-950/75 border-white/10 hover:border-white/25 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-xs font-extrabold truncate">{w.n}</span>
                          {active && <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                        </div>
                        <div className="h-8 flex items-center justify-center my-1">
                          <WeaponSvg weaponIndex={id} skinIndex={loadout.ws} className="w-20 h-6" />
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400">
                          <span>{w.at}</span>
                          <span>DMG {w.dmg}{w.pel > 1 ? `×${w.pel}` : ''}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Attachments Setup */}
              <div className="rounded-xl bg-slate-950/75 border border-white/10 p-3 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Acessórios Iniciais
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['Mira Ferro', 'Mira 4x', 'Mira 8x'] as const).map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        onUiClick();
                        onUpdateLoadout({ sc: idx as 0 | 1 | 2 });
                      }}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        loadout.sc === idx
                          ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                          : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onUpdateLoadout({ sil: !loadout.sil });
                  }}
                  className={`w-full py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-between cursor-pointer transition-colors ${
                    loadout.sil
                      ? 'bg-emerald-500/18 border-emerald-400/60 text-emerald-200'
                      : 'bg-slate-900 border-white/10 text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <VolumeX className="w-3.5 h-3.5" />
                    Supressor SOCOM QDC Inicial
                  </span>
                  <span className="font-mono-num text-[11px]">{loadout.sil ? 'ATIVADO' : 'DESLIGADO'}</span>
                </button>
              </div>
            </>
          )}

          {/* SUB-TAB 2: SKINS & PARACHUTES */}
          {section === 'skins' && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Pinturas &amp; Skins Evo 3D
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onOpenShopSection('evo_weapons');
                    }}
                    className="text-[11px] font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
                  >
                    Ver Loja →
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {WEAPON_SKINS.map((sk, idx) => {
                    const owned = idx === 0 || inventory.own.includes(`ws${idx}`);
                    const active = loadout.ws === idx;
                    return (
                      <button
                        key={sk.n}
                        type="button"
                        onClick={() => {
                          onUiClick();
                          setCameraFocus('armory_weapon');
                          if (owned) {
                            onClearPreview?.();
                            onUpdateLoadout({ ws: idx });
                          } else if (onPreviewEvoWeapon) {
                            onPreviewEvoWeapon(idx, evoLevel);
                          } else {
                            onOpenShopSection(sk.isEvo ? 'evo_weapons' : 'realistic_weapons');
                          }
                        }}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-amber-400/16 border-amber-400 text-white'
                            : 'bg-slate-950/75 border-white/10 hover:border-white/25 text-slate-200'
                        } ${!owned ? 'opacity-80' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold truncate">{sk.n}</span>
                          {!owned ? (
                            <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                          ) : active ? (
                            <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                          ) : null}
                        </div>
                        <div className="h-7 flex items-center justify-center my-1">
                          <WeaponSvg weaponIndex={loadout.pri} skinIndex={idx} className="w-20 h-6" />
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400">
                          <span>{sk.isEvo ? 'EVO HDR' : sk.isGlowing ? 'LUMINOSA' : 'TÁTICA'}</span>
                          <span>{owned ? 'Equipada' : 'Prévia 3D'}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-300">
                    Paraquedas
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onOpenShopSection('parachutes');
                    }}
                    className="text-[11px] font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
                  >
                    Loja →
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PARACHUTE_SKINS.map((ps, idx) => {
                    const owned = idx === 0 || inventory.own.includes(`ps${idx}`);
                    const active = (loadout.parachuteSkin || 0) === idx;
                    return (
                      <button
                        key={ps.n}
                        type="button"
                        onClick={() => {
                          onUiClick();
                          if (owned) {
                            onUpdateLoadout({ parachuteSkin: idx });
                          } else {
                            onOpenShopSection('parachutes');
                          }
                        }}
                        className={`flex items-center gap-2 p-2 rounded-xl border text-left cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-500/18 border-sky-400 text-white'
                            : 'bg-slate-950/75 border-white/10 hover:border-white/25 text-slate-300'
                        } ${!owned ? 'opacity-70' : ''}`}
                      >
                        <ParachuteSvg skinIndex={idx} className="w-10 h-7 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold truncate">{ps.n}</div>
                          <div className="text-[10px] text-slate-400">{owned ? (active ? 'Ativo' : 'Equipar') : 'Bloqueado'}</div>
                        </div>
                        {!owned && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* SUB-TAB 3: 3D HEROES */}
          {section === 'heroes' && (
            <>
              {loadout.customGlbId && (
                <div className="rounded-xl bg-sky-500/15 border border-sky-400/50 p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono-num uppercase tracking-wider text-sky-300">
                      Personagem 3D Custom Ativo (.FBX / .GLB)
                    </div>
                    <div className="text-xs font-bold text-white truncate">
                      {loadout.customGlbName || 'Personagem Customizado'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onUpdateLoadout({ customGlbId: null, customGlbName: undefined });
                      onTriggerHeroPose?.();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 border border-white/15 text-[11px] font-bold text-slate-200 hover:text-white cursor-pointer shrink-0"
                  >
                    Voltar p/ Herói
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => handleSectionSwitch('gear')}
                className="w-full py-2 px-3 rounded-xl bg-sky-500/16 hover:bg-sky-500/26 border border-sky-400/45 text-sky-100 text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Upload className="w-4 h-4 text-sky-300 shrink-0" />
                  <span className="truncate">Importar Personagem 3D (.FBX Mixamo / .GLB ou Link)</span>
                </span>
                <span className="text-[10px] font-mono-num uppercase text-sky-300 shrink-0">Abrir →</span>
              </button>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Heróis 3D GLB ({HEROES.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onOpenShopSection('heroes');
                    }}
                    className="text-[11px] font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
                  >
                    Desbloquear →
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {HEROES.map((hero, idx) => {
                    const heroId = idx + 1;
                    const isRealTactical = heroId >= 20;
                    const owned = heroId === 1 || isRealTactical || inventory.own.includes(`hr${heroId}`);
                    const active = !loadout.customGlbId && (loadout.hr || 1) === heroId;
                    const portrait = getHeroPortrait(idx);
                    return (
                      <button
                        key={hero.n}
                        type="button"
                        onClick={() => {
                          onUiClick();
                          setCameraFocus('armory_hero');
                          if (owned) {
                            onClearPreview?.();
                            onUpdateLoadout({ hr: heroId, customGlbId: null, customGlbName: undefined });
                            onTriggerHeroPose?.();
                          } else {
                            onPreviewHero?.(heroId);
                          }
                        }}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                          active
                            ? 'bg-amber-400/16 border-amber-400 text-white'
                            : isRealTactical
                              ? 'bg-emerald-950/35 border-emerald-400/35 hover:border-emerald-300 text-slate-100'
                              : 'bg-slate-950/75 border-white/10 hover:border-white/25 text-slate-200'
                        } ${!owned ? 'opacity-80' : ''}`}
                      >
                        <div className="w-11 h-12 rounded-lg overflow-hidden bg-slate-900 border border-white/12 flex items-center justify-center shrink-0">
                          {portrait && !brokenPortraits[heroId] ? (
                            <img
                              src={portrait}
                              alt={hero.n}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={() => setBrokenPortraits((prev) => ({ ...prev, [heroId]: true }))}
                              className="w-full h-full object-cover object-top"
                            />
                          ) : (
                            <CharacterAvatarSvg look={hero} baseIndex={loadout.sel} className="w-8 h-11" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-xs font-extrabold truncate">{hero.n}</span>
                            {!owned ? (
                              <Eye className="w-3 h-3 text-sky-300 shrink-0" />
                            ) : active ? (
                              <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            ) : null}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">
                            {hero.ab || 'Operador 3D'}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[9px] font-mono-num text-amber-300/85">
                              {owned ? (active ? 'EQUIPADO' : 'Disponível') : 'PRÉVIA 3D'}
                            </span>
                            {isRealTactical && (
                              <span className="text-[8px] font-mono-num font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-emerald-500/25 text-emerald-200 border border-emerald-400/40">
                                REAL 3D
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Operadores Base
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {BASE_CHARACTERS.map((char, idx) => {
                    const active = !loadout.customGlbId && loadout.hr === 0 && loadout.sel === idx;
                    return (
                      <button
                        key={char.n}
                        type="button"
                        onClick={() => {
                          onUiClick();
                          setCameraFocus('armory_hero');
                          onClearPreview?.();
                          onUpdateLoadout({ hr: 0, sel: idx, customGlbId: null, customGlbName: undefined });
                          onTriggerHeroPose?.();
                        }}
                        className={`p-2 rounded-xl border text-left flex items-center gap-2 cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-500/18 border-sky-400 text-white'
                            : 'bg-slate-950/75 border-white/10 hover:border-white/25 text-slate-300'
                        }`}
                      >
                        <CharacterAvatarSvg look={char} baseIndex={idx} className="w-7 h-10 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{char.n}</div>
                          <div className="text-[10px] text-slate-400 truncate">Operador Base</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* SUB-TAB 4: LAYERED 3D CLOTHING & CUSTOM .GLB MOD IMPORTER */}
          {section === 'gear' && (
            <div className="space-y-5">
              {/* Modular Layered 3D Tactical Gear */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      Roupas Táticas 3D em Camadas
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Equipamentos PBR acoplados aos ossos do herói
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateModularOutfit({ ...DEFAULT_MODULAR_OUTFIT })}
                    className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/12 text-[10px] font-bold text-slate-300 flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Limpar
                  </button>
                </div>

                {/* Headgear */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Cabeça / Capacete 3D
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MODULAR_HEADGEAR_OPTIONS.map((opt) => {
                      const active = currentOutfit.headgear === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateModularOutfit({ headgear: opt.id })}
                          className={`p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-amber-400/18 border-amber-400 text-white'
                              : 'bg-slate-950/75 border-white/10 hover:border-white/25 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold truncate">{opt.label}</span>
                            {active && <Check className="w-3 h-3 text-amber-300 shrink-0" />}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Vest / Armor */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Colete / Armadura 3D
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MODULAR_VEST_OPTIONS.map((opt) => {
                      const active = currentOutfit.vest === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateModularOutfit({ vest: opt.id })}
                          className={`p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-amber-400/18 border-amber-400 text-white'
                              : 'bg-slate-950/75 border-white/10 hover:border-white/25 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold truncate">{opt.label}</span>
                            {active && <Check className="w-3 h-3 text-amber-300 shrink-0" />}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Back Gear */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Mochila / Capa Tática
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MODULAR_BACKGEAR_OPTIONS.map((opt) => {
                      const active = currentOutfit.gear === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateModularOutfit({ gear: opt.id })}
                          className={`p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-amber-400/18 border-amber-400 text-white'
                              : 'bg-slate-950/75 border-white/10 hover:border-white/25 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold truncate">{opt.label}</span>
                            {active && <Check className="w-3 h-3 text-amber-300 shrink-0" />}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Tactical Tint Swatches */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Cor / Camuflagem do Kit
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {MODULAR_OUTFIT_TINTS.map((sw) => {
                      const active = currentOutfit.outfitTint.toLowerCase() === sw.id.toLowerCase();
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => updateModularOutfit({ outfitTint: sw.id })}
                          className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-amber-400/18 border-amber-400 text-white'
                              : 'bg-slate-950/75 border-white/10 hover:border-white/25 text-slate-300'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-sm border border-white/30 shrink-0"
                            style={{ backgroundColor: sw.id }}
                          />
                          <span className="text-[10px] font-bold truncate">{sw.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Custom .FBX / .GLB Character Importer (File Upload + Direct RAW URL) */}
              <div className="space-y-2.5 pt-3 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                      Importar Personagem 3D (.FBX / .GLB / .GLTF / .VRM)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Mixamo FBX (escala 0.01 automática), VRM, Unreal, Blender ou RPM · Animações, sombras e armas no jogo todo
                    </div>
                  </div>
                </div>

                <input
                  ref={glbFileInputRef}
                  type="file"
                  accept=".fbx,.glb,.gltf,.vrm"
                  onChange={handleGlbUpload}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={glbImporting}
                  onClick={() => {
                    onUiClick();
                    glbFileInputRef.current?.click();
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-100 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>{glbImporting ? 'Carregando personagem 3D e esqueleto...' : 'Enviar Arquivo (.FBX / .GLB / .GLTF / .VRM)'}</span>
                </button>

                {/* Direct RAW URL input (supports Mixamo/GitHub Raw/CDN .fbx & .glb links) */}
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="url"
                      value={fbxUrlInput}
                      onChange={(e) => setFbxUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !glbImporting) {
                          e.preventDefault();
                          void handleModelUrlImport();
                        }
                      }}
                      placeholder="Cole o link direto (RAW) do seu .FBX ou .GLB..."
                      className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-slate-950/85 border border-white/14 focus:border-sky-400/70 outline-none text-[11px] text-slate-100 placeholder:text-slate-500"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={glbImporting || !fbxUrlInput.trim()}
                    onClick={() => void handleModelUrlImport()}
                    className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                  >
                    Carregar Link
                  </button>
                </div>

                {glbFeedback && (
                  <div
                    className={`rounded-lg px-2.5 py-2 text-[11px] border ${
                      glbFeedback.kind === 'ok'
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                        : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                    }`}
                  >
                    {glbFeedback.text}
                  </div>
                )}

                {customMods.length > 0 ? (
                  <div className="space-y-1.5">
                    {customMods.map((mod) => {
                      const active = loadout.customGlbId === mod.id;
                      const kb = Math.max(1, Math.round(mod.fileSizeKb));
                      const fmtTag = (mod.format || 'glb').toUpperCase();
                      return (
                        <div
                          key={mod.id}
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-sky-500/18 border-sky-400 text-white'
                              : 'bg-slate-950/75 border-white/10 text-slate-200'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-bold truncate">{mod.name}</span>
                              <span className="px-1.5 py-0.5 rounded bg-sky-500/25 border border-sky-400/40 text-[9px] font-mono-num font-bold text-sky-200 shrink-0">
                                .{fmtTag}
                              </span>
                            </div>
                            <div className="text-[10px] font-mono-num text-slate-400">
                              {RIG_TYPE_LABELS[mod.rigType]} · {mod.boneCount} ossos · {mod.animationCount} anim · {kb} KB
                            </div>
                            <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-300 mt-0.5 truncate">
                              Permissão Total · Armas · Animações · Emotes · Veículos
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onUiClick();
                                setCameraFocus('armory_hero');
                                onClearPreview?.();
                                if (active) {
                                  onUpdateLoadout({ customGlbId: null, customGlbName: undefined });
                                } else {
                                  onUpdateLoadout({ customGlbId: mod.id, customGlbName: mod.name });
                                }
                                onTriggerHeroPose?.();
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                                active
                                  ? 'bg-slate-900 border border-white/20 text-slate-200 hover:text-white'
                                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                              }`}
                            >
                              {active ? 'Desativar' : 'Equipar'}
                            </button>
                            <button
                              type="button"
                              title="Excluir mod"
                              onClick={() => void handleDeleteMod(mod)}
                              className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/25 border border-white/12 text-slate-400 hover:text-rose-200 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-950/60 border border-dashed border-white/14 p-3 text-[11px] text-slate-400 leading-relaxed">
                    Nenhum personagem .FBX ou .GLB importado ainda. Envie seu arquivo .FBX do Mixamo/Blender ou cole o link direto (RAW) acima — o jogo ajusta a escala (cm → 1.78m), ativa sombras, roda as animações embutidas e equipa o personagem no lobby e nas partidas.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 4: IDENTITY, AVATARS & BANNERS */}
          {section === 'identity' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Apelido em Partida
                </label>
                <input
                  type="text"
                  maxLength={14}
                  value={loadout.nick}
                  placeholder="Seu nome"
                  onChange={(e) => onUpdateLoadout({ nick: e.target.value.slice(0, 14) })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-white text-sm focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Selo Verificado (Exclusivo CEO)
                </div>
                {loadout.vf ? (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-400/50">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-100 truncate">
                      <VerifiedVBadge size="sm" showLabel />
                      <span className="text-[11px] text-amber-200/80 truncate">({CEO_EMAIL})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearCeoVerification();
                        onUpdateLoadout({ vf: false });
                        setCeoAuthFeedback('Selo CEO desativado.');
                      }}
                      className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-white/15 text-[11px] font-semibold text-slate-200 cursor-pointer"
                    >
                      Sair
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex gap-1.5">
                      <input
                        type="email"
                        value={ceoEmailInput}
                        onChange={(e) => {
                          setCeoEmailInput(e.target.value);
                          if (ceoAuthFeedback) setCeoAuthFeedback(null);
                        }}
                        placeholder="E-mail oficial do CEO"
                        className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-white text-xs focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUiClick();
                          const ok = verifyCeoIdentity(ceoEmailInput);
                          if (ok) {
                            onUpdateLoadout({ vf: true });
                            setCeoEmailInput('');
                            setCeoAuthFeedback('Selo Verificado do CEO ativado.');
                          } else {
                            setCeoAuthFeedback('E-mail não autorizado para o selo.');
                          }
                        }}
                        className="px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
                      >
                        Validar
                      </button>
                    </div>
                    {ceoAuthFeedback && (
                      <div className="text-[11px] text-amber-300">{ceoAuthFeedback}</div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Avatares
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onOpenShopSection('avatars');
                    }}
                    className="text-[11px] font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
                  >
                    Ver Loja →
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {PROFILE_AVATARS.slice(0, 15).map((av) => {
                    const owned = av.id < 5 || inventory.own.includes(`av${av.id}`);
                    const active = (loadout.avatarId || 0) === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => {
                          onUiClick();
                          if (owned) {
                            onUpdateLoadout({ avatarId: av.id });
                          } else {
                            onOpenShopSection('avatars');
                          }
                        }}
                        title={av.name}
                        className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                          active ? 'border-amber-400' : 'border-white/12 hover:border-white/35'
                        } ${!owned ? 'opacity-55' : ''}`}
                      >
                        <AnimatedAvatar avatarId={av.id} className="w-full h-full" roundedClass="rounded-none" />
                        {!owned && (
                          <span className="absolute inset-0 bg-black/45 flex items-center justify-center">
                            <Lock className="w-3 h-3 text-amber-300" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Banners
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onOpenShopSection('banners');
                    }}
                    className="text-[11px] font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
                  >
                    Ver Loja →
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {BANNERS.slice(0, 12).map((b, idx) => {
                    const owned = idx === 0 || inventory.own.includes(`bn${idx}`);
                    const active = loadout.bn === idx;
                    return (
                      <button
                        key={b.n}
                        type="button"
                        onClick={() => {
                          onUiClick();
                          if (owned) {
                            onUpdateLoadout({ bn: idx });
                          } else {
                            onOpenShopSection('banners');
                          }
                        }}
                        className={`flex items-center gap-2 p-1.5 rounded-lg border text-left cursor-pointer transition-colors ${
                          active
                            ? 'bg-amber-400/15 border-amber-400 text-white'
                            : 'bg-slate-950/75 border-white/10 text-slate-300 hover:border-white/25'
                        } ${!owned ? 'opacity-65' : ''}`}
                      >
                        <BannerPlate bannerIndex={idx} className="w-10 h-4 rounded-sm border border-white/20 shrink-0" />
                        <span className="text-[11px] font-semibold truncate flex-1">{b.n}</span>
                        {!owned && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
