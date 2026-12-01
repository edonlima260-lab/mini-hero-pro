import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Coins,
  Crown,
  Diamond,
  Eye,
  Flame,
  Plus,
  RotateCw,
  Skull,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import {
  DIMAS_ROYALE_COST_SINGLE,
  DIMAS_ROYALE_COST_TEN,
  DIMAS_ROYALE_PITY_MAX,
  DimasRoyaleProgress,
  DimasRoyaleSpinReward,
  getActiveDimasRoyaleState,
} from '../game/dimasRoyale';
import { WEAPON_SKINS } from '../game/constants';
import { LoadoutConfig, PlayerInventory } from '../game/types';
import { GoldenSkullBadgeSvg } from './GameEventLogos';
import { WeaponSvg } from './WeaponIcons';

export interface DimasRoyaleSpinResult {
  ok: boolean;
  message: string;
  rewards?: DimasRoyaleSpinReward[];
  nextProgress?: DimasRoyaleProgress;
}

interface DimasRoyaleModalProps {
  loadout: LoadoutConfig;
  inventory: PlayerInventory;
  onSpin: (spinCount: 1 | 11) => DimasRoyaleSpinResult;
  onEquipSkin: (weaponIndex: number, skinIndex: number) => void;
  onOpenRecharge: () => void;
  onPreviewWeapon3D?: (skinIndex: number | null, evoLevel: number) => void;
  onLobbyCameraModeChange?: (mode: 'lobby' | 'armory_hero' | 'armory_weapon') => void;
  onClose: () => void;
  onUiClick: () => void;
}

export const DimasRoyaleModal: React.FC<DimasRoyaleModalProps> = ({
  loadout,
  inventory,
  onSpin,
  onEquipSkin,
  onOpenRecharge,
  onPreviewWeapon3D,
  onLobbyCameraModeChange,
  onClose,
  onUiClick,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [view3D, setView3D] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState<number>(-1);
  const [lastRewards, setLastRewards] = useState<DimasRoyaleSpinReward[] | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [brokenBanner, setBrokenBanner] = useState(false);
  const [brokenLogo, setBrokenLogo] = useState(false);
  const [brokenNextBanner, setBrokenNextBanner] = useState(false);
  const spinTimerRef = useRef<number | null>(null);

  const royaleState = useMemo(() => getActiveDimasRoyaleState(nowMs), [nowMs]);
  const { activeSeason, nextSeason, formattedCountdown, pool, progress } = royaleState;

  const ownSet = useMemo(() => new Set(inventory.own), [inventory.own]);
  const ownsGrandPrize = ownSet.has(activeSeason.skinKey);
  const isGrandEquipped = loadout.ws === activeSeason.skinIndex;
  const luckPct = Math.min(100, Math.round((progress.luck / DIMAS_ROYALE_PITY_MAX) * 100));

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    // Showcase the featured blazing weapon in the 3D Hangar immediately
    onPreviewWeapon3D?.(activeSeason.skinIndex, 7);
    onLobbyCameraModeChange?.(view3D ? 'armory_weapon' : 'lobby');
  }, [activeSeason.skinIndex, view3D, onPreviewWeapon3D, onLobbyCameraModeChange]);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
      onPreviewWeapon3D?.(null, 1);
      onLobbyCameraModeChange?.('lobby');
    };
  }, [onPreviewWeapon3D, onLobbyCameraModeChange]);

  const triggerSpin = (spinCount: 1 | 11) => {
    if (spinning) return;
    onUiClick();
    setStatusMsg(null);

    const cost = spinCount === 11 ? DIMAS_ROYALE_COST_TEN : DIMAS_ROYALE_COST_SINGLE;
    if (inventory.d < cost) {
      setStatusMsg(`Diamantes insuficientes! Você precisa de ${cost} Dimas (saldo: ${inventory.d}).`);
      return;
    }

    const res = onSpin(spinCount);
    if (!res.ok || !res.rewards) {
      setStatusMsg(res.message);
      return;
    }

    setSpinning(true);
    setLastRewards(null);

    // Free Fire-style roulette slot highlight sweep before revealing prizes
    const bestReward = res.rewards.find((r) => r.isGrandPrize) || res.rewards[0];
    const targetPoolIdx = Math.max(
      0,
      pool.findIndex((p) => p.id === bestReward.prize.id),
    );
    const totalSteps = 14 + targetPoolIdx;
    let step = 0;

    const tick = () => {
      setHighlightIdx(step % pool.length);
      step += 1;
      if (step <= totalSteps) {
        const delay = step > totalSteps - 5 ? 115 + (step - (totalSteps - 5)) * 38 : 55;
        spinTimerRef.current = window.setTimeout(tick, delay);
      } else {
        setSpinning(false);
        setHighlightIdx(targetPoolIdx);
        setLastRewards(res.rewards || null);
        setNowMs(Date.now());
      }
    };
    tick();
  };

  const wonGrandInBatch = Boolean(lastRewards?.some((r) => r.isGrandPrize));

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col transition-colors duration-300 ${
        view3D ? 'bg-slate-950/28 pointer-events-none' : 'bg-[#060910]/94 backdrop-blur-md pointer-events-auto'
      }`}
    >
      {/* Top Bar — Free Fire Sorte Royale Header */}
      <header className="pointer-events-auto shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-[#080d17]/95 border-b border-amber-400/30 shadow-lg">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg overflow-hidden border border-amber-400/70 bg-slate-950 shrink-0 shadow-[0_0_16px_rgba(245,158,11,0.45)]">
            {!brokenLogo ? (
              <img
                src={activeSeason.logoImg}
                alt={`Logo oficial ${activeSeason.title}`}
                referrerPolicy="no-referrer"
                onError={() => setBrokenLogo(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-amber-950/60">
                <GoldenSkullBadgeSvg className="w-7 h-7" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm sm:text-lg font-black tracking-wider uppercase text-amber-300 truncate">
                DIMAS ROYALE
              </h2>
              <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-[0.16em] text-orange-300">
                Temp. {activeSeason.seasonNumber} · Rotação 30 Dias
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono-num text-amber-200/90">
              <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Troca automática em {formattedCountdown}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onUiClick();
              setView3D((v) => !v);
            }}
            className={`px-2.5 sm:px-3 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              view3D
                ? 'bg-amber-400 text-slate-950 border-amber-300'
                : 'bg-slate-900/90 hover:bg-slate-800 text-amber-200 border-amber-400/40'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{view3D ? 'Voltar ao Royale' : 'Ver Arma 3D'}</span>
            <span className="sm:hidden">{view3D ? 'Royale' : '3D'}</span>
          </button>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900/95 border border-white/15 text-xs font-mono-num font-bold">
            <Coins className="w-3.5 h-3.5 text-amber-300" />
            <span className="text-amber-200 hidden sm:inline">{inventory.g.toLocaleString('pt-BR')}</span>
            <span className="text-white/20 hidden sm:inline">|</span>
            <Diamond className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-sky-200">{inventory.d.toLocaleString('pt-BR')}</span>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onOpenRecharge();
              }}
              aria-label="Recarregar Dimas"
              className="ml-0.5 w-5 h-5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onUiClick();
              onClose();
            }}
            aria-label="Fechar Dimas Royale"
            className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-rose-600/80 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Responsive Body */}
      {view3D ? (
        <div className="flex-1 flex flex-col justify-between p-4 pointer-events-none">
          <div className="pointer-events-auto self-start max-w-sm rounded-xl bg-[#080d17]/88 border border-amber-400/50 p-3 shadow-xl">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
              Prévia Real 3D · Fogo Vivo
            </div>
            <div className="font-display text-base font-black text-white mt-0.5">{activeSeason.title}</div>
            <p className="text-[11px] text-slate-300 mt-1">
              Arraste na tela para girar a arma em 3D e ver as chamas reais no cano.
            </p>
          </div>

          <div className="pointer-events-auto self-center flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setView3D(false);
              }}
              className="px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs font-black uppercase tracking-wider shadow-lg cursor-pointer"
            >
              Voltar aos Giros
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto game-scroll p-3 sm:p-5">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[1.22fr_1fr] gap-4 items-start">
            {/* LEFT COLUMN: Featured Blazing Weapon Showcase + Effects + 30-Day Next Rotation */}
            <div className="space-y-3.5">
              {/* Hero 16:9 Blazing Weapon Showcase */}
              <div className="relative rounded-2xl overflow-hidden border border-amber-400/55 bg-slate-950 shadow-[0_18px_46px_rgba(0,0,0,0.65)]">
                <div className="relative aspect-[16/9] w-full overflow-hidden">
                  {!brokenBanner ? (
                    <img
                      src={activeSeason.bannerImg}
                      alt={`${activeSeason.title} envolta em chamas reais no Dimas Royale`}
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenBanner(true)}
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-amber-950 via-orange-950 to-slate-950 flex items-center justify-center">
                      <WeaponSvg
                        weaponIndex={activeSeason.weaponIndex}
                        skinIndex={activeSeason.skinIndex}
                        className="w-64 h-24"
                      />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#060910] via-[#060910]/25 to-transparent" />

                  {/* Official Weapon Crest Logo Overlay */}
                  <div className="absolute top-3 left-3 flex items-center gap-2.5">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border-2 border-amber-400/85 bg-slate-950 shadow-[0_0_24px_rgba(245,158,11,0.55)]">
                      {!brokenLogo ? (
                        <img
                          src={activeSeason.logoImg}
                          alt="Emblema oficial da arma lendária"
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenLogo(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <GoldenSkullBadgeSvg className="w-9 h-9 golden-skull-glow" />
                        </div>
                      )}
                    </div>
                    <div className="px-2.5 py-1 rounded-lg bg-[#080d17]/88 border border-amber-400/45">
                      <div className="text-[9px] font-black uppercase tracking-[0.18em] text-amber-300">
                        Prêmio Principal
                      </div>
                      <div className="text-xs font-bold text-white">{activeSeason.weaponLabel} · Fogo Real</div>
                    </div>
                  </div>

                  {/* Owned / Equipped Indicator */}
                  {ownsGrandPrize && (
                    <div className="absolute top-3 right-3 px-3 py-1 rounded-lg bg-emerald-500/25 border border-emerald-400 text-emerald-200 text-[11px] font-black uppercase tracking-wider flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      {isGrandEquipped ? 'Equipada' : 'Desbloqueada'}
                    </div>
                  )}

                  {/* Bottom Title Overlay */}
                  <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-[0.2em] text-orange-300">
                        {activeSeason.subtitle}
                      </div>
                      <h3 className="font-display text-xl sm:text-2xl font-black text-white tracking-wide">
                        {activeSeason.title}
                      </h3>
                      <p className="text-xs text-slate-200/90 mt-0.5 max-w-md">{activeSeason.tagline}</p>
                    </div>
                    {ownsGrandPrize && !isGrandEquipped && (
                      <button
                        type="button"
                        onClick={() => {
                          onUiClick();
                          onEquipSkin(activeSeason.weaponIndex, activeSeason.skinIndex);
                        }}
                        className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display text-xs font-black uppercase tracking-wider cursor-pointer shadow-lg"
                      >
                        Equipar Agora
                      </button>
                    )}
                  </div>
                </div>

                {/* Legendary Effects Strip (Fire, Shots, Death Anim, Golden Skull Nick) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/10 border-t border-white/10">
                  <div className="bg-[#0b101b] p-2.5 flex items-start gap-2">
                    <Flame className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-wider text-orange-300">Fogo Real 3D</div>
                      <div className="text-[10px] text-slate-300 leading-tight mt-0.5">Chamas vivas ao redor da arma</div>
                    </div>
                  </div>
                  <div className="bg-[#0b101b] p-2.5 flex items-start gap-2">
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">Efeito de Tiro</div>
                      <div className="text-[10px] text-slate-300 leading-tight mt-0.5">Rajada ígnea + impacto de brasas</div>
                    </div>
                  </div>
                  <div className="bg-[#0b101b] p-2.5 flex items-start gap-2">
                    <Swords className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-wider text-rose-300">Animação de Morte</div>
                      <div className="text-[10px] text-slate-300 leading-tight mt-0.5">Pilar de fogo + caveira 3D no abate</div>
                    </div>
                  </div>
                  <div className="bg-[#0b101b] p-2.5 flex items-start gap-2">
                    <GoldenSkullBadgeSvg className="w-4 h-4 shrink-0 mt-0.5 golden-skull-glow" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-wider text-yellow-300">Caveira no Nick</div>
                      <div className="text-[10px] text-slate-300 leading-tight mt-0.5">Símbolo dourado brilhando no abate</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Kill Feed Preview + 30-Day Next Season Auto-Rotation Teaser */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Kill Feed Preview demonstrating Glowing Golden Skull beside Player Nick */}
                <div className="rounded-xl bg-[#0b111e]/95 border border-amber-400/35 p-3 space-y-2">
                  <div className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-300">
                    Prévia do Abate na Partida
                  </div>
                  <div
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold shadow-[0_0_16px_rgba(245,158,11,0.35)]"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(69,26,3,0.95) 0%, rgba(120,53,15,0.88) 48%, rgba(15,23,42,0.94) 100%)',
                      border: '1px solid rgba(251, 191, 36, 0.72)',
                    }}
                  >
                    <GoldenSkullBadgeSvg className="w-5 h-5 shrink-0 golden-skull-glow" />
                    <span className="royale-gold-nick truncate max-w-[105px]">
                      {loadout.nick || 'MiniHero'}
                    </span>
                    <GoldenSkullBadgeSvg className="w-3.5 h-3.5 shrink-0 golden-skull-glow" />
                    <WeaponSvg
                      weaponIndex={activeSeason.weaponIndex}
                      skinIndex={activeSeason.skinIndex}
                      className="w-9 h-4 shrink-0"
                    />
                    <span className="text-slate-200 truncate">Inimigo</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    Ao eliminar um inimigo com esta arma, seu Nick brilha em ouro com a caveira dourada e uma explosão de fogo sobe sobre o adversário.
                  </p>
                </div>

                {/* 30-Day Automatic Next Legendary Skin Rotation Card */}
                <div className="rounded-xl bg-[#0b111e]/95 border border-white/14 p-2.5 flex items-center gap-3">
                  <div className="w-24 aspect-[16/10] rounded-lg overflow-hidden border border-orange-400/45 bg-slate-950 shrink-0">
                    {!brokenNextBanner ? (
                      <img
                        src={nextSeason.bannerImg}
                        alt={`Próxima skin lendária: ${nextSeason.title}`}
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenNextBanner(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-red-950 to-slate-950 flex items-center justify-center">
                        <Flame className="w-5 h-5 text-orange-400" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9px] font-black uppercase tracking-[0.16em] text-orange-300">
                      Próxima em 30 Dias (Auto)
                    </div>
                    <div className="font-display text-xs sm:text-sm font-black text-white truncate mt-0.5">
                      {nextSeason.title}
                    </div>
                    <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                      Ao finalizar o contador, a nova arma lendária entra automaticamente no Dimas Royale.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Free Fire Roulette Prize Grid + Sorte Meter + 1x / 10+1 Spin CTAs */}
            <div className="rounded-2xl bg-[#0a101c]/95 border border-amber-400/35 p-3.5 sm:p-4 space-y-3.5 shadow-2xl">
              {/* Sorte / Pity Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Crown className="w-4 h-4 text-amber-400" />
                    Sorte Lendária
                  </span>
                  <span className="font-mono-num font-black text-white">
                    {progress.luck} / {DIMAS_ROYALE_PITY_MAX}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-900 border border-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-200 transition-all duration-300"
                    style={{ width: `${luckPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>Garantia 100%: {activeSeason.title}</span>
                  <span className="font-mono-num">Giros totais: {progress.totalSpins}</span>
                </div>
              </div>

              {/* 9-Slot Prize Pool Grid (Free Fire Luck Royale Grid) */}
              <div className="grid grid-cols-3 gap-2">
                {pool.map((item, idx) => {
                  const isHighlighted = highlightIdx === idx;
                  const isOwned = Boolean(item.itemKey && ownSet.has(item.itemKey));
                  const tierBorder =
                    item.tier === 'legendary'
                      ? 'border-amber-400 bg-gradient-to-b from-amber-500/24 via-orange-950/55 to-slate-950'
                      : item.tier === 'epic'
                        ? 'border-orange-400/50 bg-gradient-to-b from-orange-500/16 to-slate-950'
                        : item.tier === 'rare'
                          ? 'border-sky-400/40 bg-gradient-to-b from-sky-500/12 to-slate-950'
                          : 'border-white/12 bg-slate-950/90';

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.kind === 'skin' && item.skinIndex !== undefined) {
                          onUiClick();
                          onPreviewWeapon3D?.(item.skinIndex, 7);
                        }
                      }}
                      className={`relative rounded-xl border p-2 flex flex-col items-center justify-between min-h-[82px] text-center transition-all cursor-pointer ${tierBorder} ${
                        isHighlighted
                          ? 'ring-2 ring-yellow-300 scale-[1.04] shadow-[0_0_22px_rgba(251,191,36,0.75)] z-10'
                          : 'hover:border-amber-300/75'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between text-[8px] font-black uppercase tracking-wider">
                        <span
                          className={
                            item.tier === 'legendary'
                              ? 'text-amber-300'
                              : item.tier === 'epic'
                                ? 'text-orange-300'
                                : item.tier === 'rare'
                                  ? 'text-sky-300'
                                  : 'text-slate-400'
                          }
                        >
                          {item.tier === 'legendary'
                            ? 'LENDÁRIA'
                            : item.tier === 'epic'
                              ? 'ÉPICA'
                              : item.tier === 'rare'
                                ? 'RARA'
                                : 'BÔNUS'}
                        </span>
                        {isOwned && <Check className="w-3 h-3 text-emerald-400 shrink-0" />}
                      </div>

                      <div className="my-1 flex items-center justify-center">
                        {item.kind === 'skin' && item.skinIndex !== undefined ? (
                          <WeaponSvg
                            weaponIndex={item.weaponIndex ?? 2}
                            skinIndex={item.skinIndex}
                            className="w-16 h-6"
                          />
                        ) : item.kind === 'diamonds' ? (
                          <div className="flex items-center gap-1 text-sky-300 font-mono-num font-black text-sm">
                            <Diamond className="w-4 h-4" />+{item.amount}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-amber-300 font-mono-num font-black text-sm">
                            <Coins className="w-4 h-4" />+{item.amount}
                          </div>
                        )}
                      </div>

                      <div className="text-[10px] font-bold text-slate-100 leading-tight line-clamp-2 w-full">
                        {item.label}
                      </div>
                    </button>
                  );
                })}
              </div>

              {statusMsg && (
                <div className="px-3 py-2 rounded-lg bg-rose-950/75 border border-rose-400/50 text-rose-200 text-xs font-semibold flex items-center justify-between gap-2">
                  <span>{statusMsg}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onOpenRecharge();
                    }}
                    className="px-2.5 py-1 rounded bg-sky-400 hover:bg-sky-300 text-slate-950 text-[10px] font-black uppercase cursor-pointer shrink-0"
                  >
                    + Dimas
                  </button>
                </div>
              )}

              {/* Free Fire-Style Spin Buttons: 1 Giro & 10+1 Giros */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => triggerSpin(1)}
                  className="py-3 px-3 rounded-xl bg-gradient-to-b from-sky-400 to-sky-600 hover:from-sky-300 hover:to-sky-500 disabled:opacity-55 text-slate-950 font-display font-black uppercase tracking-wider shadow-lg transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5"
                >
                  <span className="text-xs sm:text-sm flex items-center gap-1.5">
                    <RotateCw className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />
                    1 GIRO
                  </span>
                  <span className="text-[11px] font-mono-num font-extrabold flex items-center gap-1 text-slate-900">
                    <Diamond className="w-3.5 h-3.5" />
                    {DIMAS_ROYALE_COST_SINGLE} Dimas
                  </span>
                </button>

                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => triggerSpin(11)}
                  className="relative py-3 px-3 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 hover:from-yellow-200 hover:to-orange-400 disabled:opacity-55 text-slate-950 font-display font-black uppercase tracking-wider shadow-[0_6px_24px_rgba(245,158,11,0.45)] transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5"
                >
                  <span className="absolute -top-2 right-2 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black tracking-wider">
                    +1 GRÁTIS
                  </span>
                  <span className="text-xs sm:text-sm flex items-center gap-1.5">
                    <Flame className="w-4 h-4" />
                    10+1 GIROS
                  </span>
                  <span className="text-[11px] font-mono-num font-extrabold flex items-center gap-1 text-slate-950">
                    <Diamond className="w-3.5 h-3.5" />
                    {DIMAS_ROYALE_COST_TEN} Dimas
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Prize Reveal Overlay after Spin */}
      {lastRewards && (
        <div className="fixed inset-0 z-60 bg-[#050810]/88 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto">
          <div
            className={`w-full max-w-xl rounded-2xl border p-4 sm:p-5 space-y-4 shadow-2xl ${
              wonGrandInBatch
                ? 'bg-gradient-to-b from-amber-950/95 via-[#160d06] to-[#080c15] border-amber-400 shadow-[0_0_48px_rgba(245,158,11,0.55)]'
                : 'bg-[#0b111e] border-white/20'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                {wonGrandInBatch ? (
                  <GoldenSkullBadgeSvg className="w-9 h-9 golden-skull-glow shrink-0" />
                ) : (
                  <Sparkles className="w-6 h-6 text-amber-300 shrink-0" />
                )}
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
                    {wonGrandInBatch ? 'GRANDE PRÊMIO LENDÁRIO!' : 'RECOMPENSAS DO GIRO'}
                  </div>
                  <h3 className="font-display text-lg sm:text-xl font-black text-white">
                    {wonGrandInBatch ? activeSeason.title : `${lastRewards.length} prêmio${lastRewards.length > 1 ? 's' : ''} recebido${lastRewards.length > 1 ? 's' : ''}`}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setLastRewards(null);
                }}
                className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-white/10 text-slate-300 flex items-center justify-center cursor-pointer"
                aria-label="Fechar resultado"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`grid gap-2 max-h-[46vh] overflow-y-auto game-scroll pr-1 ${
                lastRewards.length === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3'
              }`}
            >
              {lastRewards.map((rw, idx) => (
                <div
                  key={`${rw.prize.id}_${idx}`}
                  className={`rounded-xl border p-2.5 flex flex-col items-center justify-center text-center gap-1.5 ${
                    rw.isGrandPrize
                      ? 'border-amber-400 bg-amber-500/20 shadow-[0_0_20px_rgba(251,191,36,0.35)]'
                      : rw.prize.tier === 'epic'
                        ? 'border-orange-400/50 bg-orange-950/35'
                        : 'border-white/12 bg-slate-950/85'
                  }`}
                >
                  {rw.prize.kind === 'skin' && rw.prize.skinIndex !== undefined ? (
                    <WeaponSvg
                      weaponIndex={rw.prize.weaponIndex ?? 2}
                      skinIndex={rw.prize.skinIndex}
                      className={lastRewards.length === 1 ? 'w-32 h-12' : 'w-20 h-8'}
                    />
                  ) : rw.prize.kind === 'diamonds' ? (
                    <div className="flex items-center gap-1 text-sky-300 font-mono-num font-black text-base">
                      <Diamond className="w-4 h-4" />+{rw.prize.amount}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 text-amber-300 font-mono-num font-black text-base">
                      <Coins className="w-4 h-4" />+{rw.prize.amount}
                    </div>
                  )}
                  <div className="text-xs font-bold text-white leading-tight">{rw.prize.label}</div>
                  {rw.isDuplicate && (
                    <div className="text-[10px] font-mono-num font-bold text-sky-300">
                      Repetida → +{rw.convertedDiamonds > 0 ? `${rw.convertedDiamonds} Dimas` : `${rw.convertedCoins} Ouro`}
                    </div>
                  )}
                  {rw.prize.kind === 'skin' && !rw.isDuplicate && rw.prize.skinIndex !== undefined && (
                    <span className="text-[10px] font-black uppercase text-emerald-300">
                      {WEAPON_SKINS[rw.prize.skinIndex]?.isRoyaleLegendary ? 'Fogo Real + Caveira Dourada' : 'Nova Skin!'}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-white/10">
              {wonGrandInBatch && (
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onEquipSkin(activeSeason.weaponIndex, activeSeason.skinIndex);
                    setLastRewards(null);
                  }}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-300 to-orange-400 hover:from-yellow-200 hover:to-orange-300 text-slate-950 font-display text-xs font-black uppercase tracking-wider cursor-pointer shadow-lg flex items-center gap-1.5"
                >
                  <Skull className="w-4 h-4" />
                  Equipar Arma Lendária
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setLastRewards(null);
                }}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Continuar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
