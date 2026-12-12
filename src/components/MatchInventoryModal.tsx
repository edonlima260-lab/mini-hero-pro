import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  Backpack,
  Check,
  Crosshair,
  Flame,
  Heart,
  Layers,
  MapPin,
  Package,
  Radio,
  Shield,
  Snowflake,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  AMMO_CALIBERS,
  AMMO_TYPES,
  AmmoCaliber,
  BACKPACK_CONFIGS,
  HOLO_SCOPES,
  MAG_TIERS,
  STOCK_TIERS,
  WEAPONS,
  WEAPON_SKINS,
  canWeaponUseSilencer,
  formatKeyLabel,
  getWeaponCaliber,
} from '../game/constants';
import type { HoloScopeType, HudSnapshot, LoadoutConfig, NearbyGroundLootHud } from '../game/types';
import { WeaponSvg } from './WeaponIcons';
import weaponHk416AsvalUrl from '../assets/images/weapon_hk416_asval_1797022613015.jpg';
import weaponM249LmgUrl from '../assets/images/weapon_m249_lmg_1797022613655.jpg';
import weaponCheytacSvdUrl from '../assets/images/weapon_cheytac_svd_1797022615280.jpg';
import weaponP90BenelliUrl from '../assets/images/weapon_p90_benelli_1797022620383.jpg';
import dropDroneUrl from '../assets/images/drop_item_drone_1794675886463.jpg';
import dropArmorUrl from '../assets/images/drop_item_armor_1794675886666.jpg';
import attachHoloUrl from '../assets/images/attach_holo_red_1794925563411.jpg';
import attachStockUrl from '../assets/images/attach_stock_t3_1794925566178.jpg';
import attachMagUrl from '../assets/images/attach_mag_drum_1794925566098.jpg';
import attachSilencerUrl from '../assets/images/weapon_socom_suppressor_1797022615721.jpg';
import supplyMedkitUrl from '../assets/images/hud_medkit_badge_1794784311725.jpg';
import supplyGearUrl from '../assets/images/hud_gear_badge_1794784311698.jpg';
import supplyShieldUrl from '../assets/images/hud_shield_emblem_1794784310940.jpg';

const WEAPON_ARTWORK: Partial<Record<number, string>> = {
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

function getNearbyLootImage(item: NearbyGroundLootHud): string | undefined {
  if (item.source === 'weapon' && typeof item.weaponIndex === 'number') {
    return WEAPON_ARTWORK[item.weaponIndex];
  }
  if (item.source === 'consumable') {
    if (item.itemKind === 'medkit') return supplyMedkitUrl;
    if (item.itemKind === 'frag') return supplyGearUrl;
    if (item.itemKind === 'smoke') return supplyGearUrl;
    if (item.itemKind === 'ice_wall') return supplyShieldUrl;
    if (item.itemKind === 'silencer') return attachSilencerUrl;
  }
  if (item.source === 'attachment') {
    if (item.attachCategory === 'scope') return attachHoloUrl;
    if (item.attachCategory === 'stock') return attachStockUrl;
    if (item.attachCategory === 'mag') return attachMagUrl;
  }
  if (item.source === 'backpack') return dropArmorUrl;
  if (item.source === 'drone') return dropDroneUrl;
  return undefined;
}

export interface MatchInventoryModalProps {
  hud: HudSnapshot;
  loadout: LoadoutConfig;
  onClose: () => void;
  onSwitchWeapon: (weaponIndex: number) => void;
  onDropWeapon: (slotIdx: number) => void;
  onEquipScope: (variant: HoloScopeType) => void;
  onToggleSilencer: () => void;
  onDropAttachment: (kind: 'scope' | 'silencer' | 'stock' | 'mag') => void;
  onDropSupply: (
    kind: 'medkit' | 'frag' | 'smoke' | 'ice_wall' | 'drone' | 'ammo',
    ammoCaliber?: AmmoCaliber,
    amount?: number,
  ) => void;
  onPickupNearbyLoot?: (uid: string) => void;
  onUseMedkit: () => void;
  onDeployIceWall: () => void;
  onThrowGrenade: () => void;
  onThrowSmokeGrenade: () => void;
  onToggleDrone: () => void;
}

type MobileColTab = 'ground' | 'backpack' | 'weapons';

export const MatchInventoryModal: React.FC<MatchInventoryModalProps> = React.memo(
  ({
    hud,
    loadout,
    onClose,
    onSwitchWeapon,
    onDropWeapon,
    onEquipScope,
    onToggleSilencer,
    onDropAttachment,
    onDropSupply,
    onPickupNearbyLoot,
    onUseMedkit,
    onDeployIceWall,
    onThrowGrenade,
    onThrowSmokeGrenade,
    onToggleDrone,
  }) => {
    const [mobileTab, setMobileTab] = useState<MobileColTab>('backpack');

    useEffect(() => {
      const onKey = (e: KeyboardEvent) => {
        if (e.code === 'Escape' || e.code === 'Tab' || e.code === 'KeyB') {
          e.preventDefault();
          onClose();
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const bpConfig = BACKPACK_CONFIGS[hud.backpackLevel] ?? BACKPACK_CONFIGS[0];
    const unlockedScopes = (hud.unlockedScopes ?? [0]) as HoloScopeType[];
    const activeWeaponCanUseSilencer = hud.weaponIndex >= 0 && canWeaponUseSilencer(hud.weaponIndex);
    const nearbyLoot = hud.nearbyLoot ?? [];

    const totalAmmoCount = AMMO_CALIBERS.reduce((sum, cal) => sum + (hud.ammoByCaliber?.[cal] ?? 0), 0);
    const maxTotalAmmo = bpConfig.maxAmmoPerCaliber * 4;
    const capacityPct = Math.min(100, Math.round((totalAmmoCount / Math.max(1, maxTotalAmmo)) * 100));
    const armorPct = Math.max(0, Math.min(100, Math.round(hud.armor)));
    const hpPct = Math.max(0, Math.min(100, Math.round(hud.hp)));

    const slotMeta = [
      { idx: 0, label: 'PRIMÁRIA', keyHint: '1' },
      { idx: 1, label: 'SECUNDÁRIA', keyHint: '2' },
      { idx: 2, label: 'SNIPER / EXTRA', keyHint: '3' },
    ];

    const consumables = [
      {
        id: 'medkit' as const,
        name: 'Kit Médico',
        sub: '+55 HP',
        count: hud.medkits,
        max: bpConfig.maxMedkits,
        img: supplyMedkitUrl,
        accent: 'border-emerald-400/35 text-emerald-300',
        useLabel: 'Curar',
        canUse: hud.medkits > 0 && hud.hp < 99,
        onUse: () => {
          onUseMedkit();
          onClose();
        },
        icon: Heart,
      },
      {
        id: 'ice_wall' as const,
        name: 'Parede de Gelo',
        sub: 'Cobertura',
        count: hud.iceWalls,
        max: bpConfig.maxIceWalls,
        img: supplyShieldUrl,
        accent: 'border-cyan-400/35 text-cyan-300',
        useLabel: 'Ativar',
        canUse: hud.iceWalls > 0,
        onUse: () => {
          onDeployIceWall();
          onClose();
        },
        icon: Snowflake,
      },
      {
        id: 'frag' as const,
        name: 'Granada M67',
        sub: 'Explosiva',
        count: hud.grenades,
        max: bpConfig.maxGrenades,
        img: supplyGearUrl,
        accent: 'border-orange-400/35 text-orange-300',
        useLabel: 'Lançar',
        canUse: hud.grenades > 0,
        onUse: () => {
          onThrowGrenade();
          onClose();
        },
        icon: Flame,
      },
      {
        id: 'smoke' as const,
        name: 'Fumaça M18',
        sub: 'Cortina 14s',
        count: hud.smokeGrenades,
        max: bpConfig.maxSmokes,
        img: supplyGearUrl,
        accent: 'border-slate-400/35 text-slate-200',
        useLabel: 'Lançar',
        canUse: hud.smokeGrenades > 0,
        onUse: () => {
          onThrowSmokeGrenade();
          onClose();
        },
        icon: Wind,
      },
      {
        id: 'drone' as const,
        name: 'Drone Recon',
        sub: 'Radar 15s',
        count: hud.drones,
        max: bpConfig.maxDrones,
        img: dropDroneUrl,
        accent: 'border-sky-400/35 text-sky-300',
        useLabel: 'Voar',
        canUse: hud.drones > 0 && !hud.droneActive,
        onUse: () => {
          onToggleDrone();
          onClose();
        },
        icon: Radio,
      },
    ];

    return (
      <div
        className="fixed inset-0 z-50 pointer-events-auto bg-[#040812]/80 flex items-center justify-center p-2 sm:p-4 select-none"
        onClick={onClose}
      >
        <div
          className="w-full max-w-[1160px] max-h-[91dvh] bg-[#080f1d]/96 border border-white/15 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.72)] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Compact Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 bg-[#050a14]/75">
            <div className="flex items-center gap-2.5 min-w-0">
              <Backpack className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-extrabold tracking-wider text-white uppercase leading-none">
                  Inventário Rápido · {bpConfig.name}
                </h2>
                <div className="text-[11px] font-mono-num text-slate-400 mt-0.5 truncate">
                  HP {hpPct}% · Colete {armorPct}% · Carga {capacityPct}% · Chão ({nearbyLoot.length})
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden md:inline text-[10px] font-mono-num text-slate-400">
                [{formatKeyLabel('Tab')}] ou [ESC] para fechar
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/16 border border-white/12 text-xs font-bold text-slate-100 flex items-center gap-1 cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Fechar</span>
              </button>
            </div>
          </div>

          {/* Mobile 3-Column Tab Switcher (< lg only) */}
          <div className="grid grid-cols-3 gap-1 p-2 border-b border-white/10 bg-[#060c18]/80 lg:hidden">
            {(
              [
                { id: 'ground', label: `Chão (${nearbyLoot.length})` },
                { id: 'backpack', label: 'Mochila' },
                { id: 'weapons', label: 'Armas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileTab(tab.id)}
                className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mobileTab === tab.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/5 text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* 3-COLUMN TRANSLUCENT BATTLE ROYALE GRID */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[265px_minmax(0,1fr)_325px] divide-y lg:divide-y-0 lg:divide-x divide-white/10 overflow-hidden">
            {/* COLUMN 1: CHÃO / LOOT PRÓXIMO */}
            <section
              className={`min-h-0 flex flex-col overflow-hidden bg-[#060b16]/55 ${
                mobileTab === 'ground' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between">
                <span className="text-[11px] font-display font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  Chão · Próximo
                </span>
                <span className="text-[10px] font-mono-num text-slate-400">
                  {nearbyLoot.length} {nearbyLoot.length === 1 ? 'item' : 'itens'}
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto game-scroll p-2.5 space-y-2">
                {nearbyLoot.length === 0 ? (
                  <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center px-4 py-8 text-slate-400 space-y-2">
                    <Package className="w-7 h-7 text-slate-600" />
                    <div className="text-xs font-semibold text-slate-300">Nenhum item no chão por perto</div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Aproxime-se de armas, caixas de munição ou suprimentos (até 8m) para coletar com 1 clique.
                    </p>
                  </div>
                ) : (
                  nearbyLoot.map((item) => {
                    const art = getNearbyLootImage(item);
                    return (
                      <div
                        key={item.uid}
                        className="rounded-xl bg-[#0c1424]/82 border border-white/12 hover:border-sky-400/50 p-2 flex items-center gap-2.5 transition-colors"
                      >
                        <div className="w-12 h-10 rounded-lg bg-slate-950/90 border border-white/10 flex items-center justify-center overflow-hidden shrink-0 p-1">
                          {art ? (
                            <img
                              src={art}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain"
                            />
                          ) : item.source === 'weapon' && typeof item.weaponIndex === 'number' ? (
                            <WeaponSvg
                              weaponIndex={item.weaponIndex}
                              skinIndex={item.skinIndex ?? 0}
                              className="w-10 h-6"
                            />
                          ) : (
                            <Package className="w-4 h-4 text-amber-300" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-white truncate">{item.name}</span>
                            <span className="text-[10px] font-mono-num text-sky-300 shrink-0">
                              {item.distM.toFixed(1)}m
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">{item.detail}</div>
                        </div>
                        {onPickupNearbyLoot && (
                          <button
                            type="button"
                            onClick={() => onPickupNearbyLoot(item.uid)}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-400 text-sky-200 hover:text-slate-950 border border-sky-400/45 text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                            title={`Coletar ${item.name}`}
                          >
                            <ArrowDownToLine className="w-3 h-3" />
                            <span>Pegar</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* COLUMN 2: COLETE, MOCHILA, SUPRIMENTOS & MUNIÇÕES */}
            <section
              className={`min-h-0 flex flex-col overflow-hidden ${
                mobileTab === 'backpack' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
                <span className="text-[11px] font-display font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  Equipamentos &amp; Mochila
                </span>
                <span className="text-[10px] font-mono-num text-slate-400">
                  {loadout.nick || hud.playerName}
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto game-scroll p-3.5 space-y-4">
                {/* Armor + Backpack Compact Status Row */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#0c1424]/82 border border-white/10 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-cyan-300 uppercase">Colete Balístico</span>
                      <span className="font-mono-num font-bold text-white">{armorPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden border border-white/10">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 to-sky-300"
                        style={{ width: `${armorPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0c1424]/82 border border-white/10 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-amber-300 uppercase truncate">{bpConfig.shortName}</span>
                      <span className="font-mono-num font-bold text-white">{capacityPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden border border-white/10">
                      <div
                        className="h-full bg-gradient-to-r from-amber-500 to-amber-300"
                        style={{ width: `${capacityPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Tactical Consumables Grid */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Suprimentos Táticos (Usar ou Descartar)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {consumables.map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-xl bg-[#0c1424]/84 border p-2.5 flex items-center gap-2.5 ${
                          item.count > 0 ? item.accent : 'border-white/8 opacity-55'
                        }`}
                      >
                        <div className="w-11 h-11 rounded-lg bg-slate-950/90 border border-white/10 flex items-center justify-center p-1 shrink-0">
                          <img
                            src={item.img}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-white truncate">{item.name}</span>
                            <span className="font-mono-num text-[11px] font-extrabold text-amber-300">
                              {item.count}/{item.max}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400">{item.sub}</div>
                          <div className="flex items-center gap-1.5 mt-1.5">
                            <button
                              type="button"
                              disabled={!item.canUse}
                              onClick={item.onUse}
                              className="flex-1 py-1 rounded-md bg-amber-400/20 hover:bg-amber-400 text-amber-200 hover:text-slate-950 disabled:opacity-35 disabled:cursor-not-allowed border border-amber-400/40 text-[10px] font-bold cursor-pointer transition-colors"
                            >
                              {item.useLabel}
                            </button>
                            <button
                              type="button"
                              disabled={item.count <= 0}
                              onClick={() => onDropSupply(item.id)}
                              title={`Descartar 1x ${item.name}`}
                              className="px-2 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/35 disabled:opacity-30 disabled:cursor-not-allowed border border-rose-400/35 text-rose-200 text-[10px] font-bold cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Ammo Reserve Calibers */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Munição por Calibre
                    </span>
                    <span className="text-[10px] font-mono-num text-slate-400">
                      Máx {bpConfig.maxAmmoPerCaliber}/cal
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {AMMO_CALIBERS.map((cal) => {
                      const qty = hud.ammoByCaliber?.[cal] ?? 0;
                      const info = AMMO_TYPES[cal];
                      const fillPct = Math.min(100, Math.round((qty / Math.max(1, bpConfig.maxAmmoPerCaliber)) * 100));
                      return (
                        <div
                          key={cal}
                          className={`rounded-lg bg-[#0c1424]/80 border border-white/10 px-2.5 py-2 space-y-1.5 ${
                            qty === 0 ? 'opacity-50' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono-num font-bold text-white">{cal}</span>
                            <span className="text-[10px] text-slate-400 truncate flex-1">{info.weaponsLabel}</span>
                            <span className="font-mono-num font-extrabold text-amber-300">{qty}</span>
                          </div>
                          <div className="h-1 rounded-full bg-slate-950 overflow-hidden">
                            <div
                              className="h-full bg-amber-400"
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                          {qty > 0 && (
                            <div className="flex items-center justify-end gap-1.5 pt-0.5">
                              <button
                                type="button"
                                onClick={() => onDropSupply('ammo', cal, Math.max(1, Math.floor(qty / 2)))}
                                className="px-2 py-0.5 rounded bg-white/8 hover:bg-white/16 text-[10px] font-mono-num font-bold text-slate-200 cursor-pointer"
                              >
                                -50%
                              </button>
                              <button
                                type="button"
                                onClick={() => onDropSupply('ammo', cal, qty)}
                                className="px-2 py-0.5 rounded bg-rose-500/18 hover:bg-rose-500/35 text-[10px] font-bold text-rose-200 cursor-pointer"
                              >
                                Descartar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* COLUMN 3: ARMAS EQUIPADAS & ACESSÓRIOS */}
            <section
              className={`min-h-0 flex flex-col overflow-hidden bg-[#060b16]/55 ${
                mobileTab === 'weapons' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between">
                <span className="text-[11px] font-display font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Crosshair className="w-3.5 h-3.5" />
                  Armas &amp; Acessórios
                </span>
                <span className="text-[10px] font-mono-num text-slate-400">3 Slots</span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto game-scroll p-3 space-y-3">
                {/* 3 Weapon Slots */}
                <div className="space-y-2">
                  {slotMeta.map((slot) => {
                    const wIdx = hud.loadoutSlots[slot.idx];
                    const hasWeapon = wIdx >= 0 && Boolean(WEAPONS[wIdx]);
                    const weapon = hasWeapon ? WEAPONS[wIdx] : null;
                    const isEquipped = hasWeapon && hud.weaponIndex === wIdx;
                    const skinIdx = hasWeapon ? hud.weaponSlotSkins?.[wIdx] ?? 0 : 0;
                    const skinName = WEAPON_SKINS[skinIdx]?.n || 'Padrão';
                    const cal = hasWeapon ? getWeaponCaliber(wIdx) : '';
                    const magAmmo = hasWeapon ? hud.ammo[wIdx] ?? 0 : 0;
                    const reserveAmmo = hasWeapon ? hud.ammoByCaliber?.[cal as AmmoCaliber] ?? hud.reserve[wIdx] ?? 0 : 0;
                    const art = hasWeapon ? WEAPON_ARTWORK[wIdx] : undefined;

                    return (
                      <div
                        key={slot.idx}
                        className={`rounded-xl border p-2.5 transition-colors ${
                          isEquipped
                            ? 'bg-amber-400/14 border-amber-400/75'
                            : 'bg-[#0c1424]/82 border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num text-slate-400 mb-1.5">
                          <span className="font-bold text-slate-300">
                            [{slot.keyHint}] {slot.label}
                          </span>
                          {hasWeapon && (
                            <span className="text-amber-300 font-bold">
                              {magAmmo} / {reserveAmmo} · {cal}
                            </span>
                          )}
                        </div>

                        {hasWeapon && weapon ? (
                          <div className="flex items-center gap-2.5">
                            <div className="w-20 h-12 rounded-lg bg-slate-950/90 border border-white/10 flex items-center justify-center p-1 shrink-0">
                              {art ? (
                                <img
                                  src={art}
                                  alt={weapon.n}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <WeaponSvg weaponIndex={wIdx} skinIndex={skinIdx} className="w-16 h-8" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-display text-sm font-extrabold text-white truncate">
                                {weapon.n}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                Dano {weapon.dmg} · {skinName}
                              </div>
                              <div className="flex items-center gap-1.5 mt-1.5">
                                <button
                                  type="button"
                                  disabled={isEquipped}
                                  onClick={() => onSwitchWeapon(wIdx)}
                                  className={`flex-1 py-1 rounded-md text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                                    isEquipped
                                      ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40 cursor-default'
                                      : 'bg-sky-500/20 hover:bg-sky-400 text-sky-200 hover:text-slate-950 border border-sky-400/40'
                                  }`}
                                >
                                  {isEquipped ? (
                                    <>
                                      <Check className="w-3 h-3" /> Equipada
                                    </>
                                  ) : (
                                    'Equipar'
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDropWeapon(slot.idx)}
                                  title={`Descartar ${weapon.n} no chão`}
                                  className="px-2 py-1 rounded-md bg-rose-500/18 hover:bg-rose-500/35 border border-rose-400/35 text-rose-200 text-[10px] font-bold cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="h-11 rounded-lg border border-dashed border-white/10 flex items-center justify-center text-[11px] text-slate-500">
                            Slot vazio — colete no chão à esquerda
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Attachments 2x2 Tactical Dock */}
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-sky-300" />
                    Acessórios da Arma
                  </div>

                  {/* Scope selector */}
                  <div className="rounded-xl bg-[#0c1424]/82 border border-white/10 p-2.5 space-y-2">
                    <div className="flex items-center gap-2">
                      <img
                        src={attachHoloUrl}
                        alt="Mira tática"
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 object-contain rounded bg-slate-950 p-1 border border-white/10 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white">Mira: {hud.scopeLabel}</div>
                        <div className="text-[10px] text-slate-400">Troque instantaneamente abaixo</div>
                      </div>
                      {hud.scopeVariant > 0 && (
                        <button
                          type="button"
                          onClick={() => onDropAttachment('scope')}
                          title="Descartar mira"
                          className="p-1.5 rounded bg-rose-500/18 hover:bg-rose-500/35 border border-rose-400/35 text-rose-200 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {unlockedScopes.map((sv) => (
                        <button
                          key={sv}
                          type="button"
                          onClick={() => onEquipScope(sv)}
                          className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                            hud.scopeVariant === sv
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-slate-950 border-white/12 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          {HOLO_SCOPES[sv]?.shortLabel || `Mira ${sv}`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Silencer / Stock / Mag Compact Rows */}
                  <div className="grid grid-cols-1 gap-1.5">
                    <div className="rounded-xl bg-[#0c1424]/82 border border-white/10 p-2 flex items-center gap-2">
                      <img
                        src={attachSilencerUrl}
                        alt="Supressor SOCOM QDC"
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 object-cover rounded bg-slate-950 border border-white/10 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white">Supressor SOCOM QDC</div>
                        <div className="text-[10px] text-slate-400">
                          {hud.hasSilencer ? (hud.silencer ? 'Ativo' : 'Guardado') : 'Não equipado'}
                        </div>
                      </div>
                      {hud.hasSilencer && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!activeWeaponCanUseSilencer}
                            onClick={onToggleSilencer}
                            className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-400 text-sky-200 hover:text-slate-950 disabled:opacity-40 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            {hud.silencer ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                            <span>{hud.silencer ? 'Off' : 'On'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDropAttachment('silencer')}
                            className="p-1.5 rounded bg-rose-500/18 hover:bg-rose-500/35 text-rose-200 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="rounded-xl bg-[#0c1424]/82 border border-white/10 p-2 flex items-center gap-2">
                        <img
                          src={attachStockUrl}
                          alt="Coronha"
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 object-contain rounded bg-slate-950 p-0.5 border border-white/10 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-white truncate">
                            {STOCK_TIERS[hud.stockLevel]?.shortLabel || 'Base'}
                          </div>
                          <div className="text-[9px] text-slate-400">Coronha</div>
                        </div>
                        {hud.stockLevel > 0 && (
                          <button
                            type="button"
                            onClick={() => onDropAttachment('stock')}
                            className="p-1 rounded bg-rose-500/18 hover:bg-rose-500/35 text-rose-200 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div className="rounded-xl bg-[#0c1424]/82 border border-white/10 p-2 flex items-center gap-2">
                        <img
                          src={attachMagUrl}
                          alt="Carregador"
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 object-contain rounded bg-slate-950 p-0.5 border border-white/10 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-white truncate">
                            {MAG_TIERS[hud.magLevel]?.shortLabel || 'Padrão'}
                          </div>
                          <div className="text-[9px] text-slate-400">Pente</div>
                        </div>
                        {hud.magLevel > 0 && (
                          <button
                            type="button"
                            onClick={() => onDropAttachment('mag')}
                            className="p-1 rounded bg-rose-500/18 hover:bg-rose-500/35 text-rose-200 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  },
);

MatchInventoryModal.displayName = 'MatchInventoryModal';
