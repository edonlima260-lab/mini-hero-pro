import React, { useEffect, useState } from 'react';
import { Calendar, Check, Crown, Diamond, Gift, Layers, Save, Sparkles, Ticket, X } from 'lucide-react';
import { HEROES, WEAPONS, WEAPON_SKINS } from '../game/constants';
import { EMOTES, isEmoteOwned } from '../game/emotes';
import {
  RECHARGE_MILESTONES,
  loadShopWalletExtras,
  loadVaultPresets,
  saveShopWalletExtras,
  saveVaultPresets,
  type ShopTransactionRequest,
  type ShopWalletExtras,
  type VaultOutfitPreset,
} from '../game/ff2026ShopSystem';
import { SHOP_ART, getShopItemVisual } from '../game/shopItemImages';
import type { EmoteId, LoadoutConfig, PlayerInventory } from '../game/types';
import { ShopItemThumb } from './ShopItemThumb';

interface LobbyVaultAndEventsModalProps {
  open: boolean;
  initialMode: 'vault' | 'events';
  loadout: LoadoutConfig;
  inventory: PlayerInventory;
  onClose: () => void;
  onUpdateLoadout: (next: LoadoutConfig) => void;
  onShopTransaction: (req: ShopTransactionRequest) => { ok: boolean; message: string };
  onOpenDailyCheckin: () => void;
  onOpenRecharge: () => void;
  onPlayEmote?: (id: EmoteId) => void;
  onTriggerHeroPose?: () => void;
  onUiClick: () => void;
}

export const LobbyVaultAndEventsModal: React.FC<LobbyVaultAndEventsModalProps> = ({
  open,
  initialMode,
  loadout,
  inventory,
  onClose,
  onUpdateLoadout,
  onShopTransaction,
  onOpenDailyCheckin,
  onOpenRecharge,
  onPlayEmote,
  onTriggerHeroPose,
  onUiClick,
}) => {
  const [mode, setMode] = useState<'vault' | 'events'>(initialMode);
  const [presets, setPresets] = useState<VaultOutfitPreset[]>(() => loadVaultPresets(loadout));
  const [walletExtras, setWalletExtras] = useState<ShopWalletExtras>(() => loadShopWalletExtras());
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setPresets(loadVaultPresets(loadout));
      setWalletExtras(loadShopWalletExtras());
    }
  }, [open, initialMode, loadout]);

  if (!open) return null;

  const notify = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback((prev) => (prev === msg ? null : prev)), 3000);
  };

  const handleSavePreset = (slot: 1 | 2 | 3) => {
    onUiClick();
    const next = presets.map((p) =>
      p.slot === slot
        ? {
            ...p,
            hr: loadout.hr,
            pri: loadout.pri,
            ws: loadout.ws,
            parachuteSkin: loadout.parachuteSkin,
            bn: loadout.bn,
            avatarId: loadout.avatarId ?? 0,
            modularOutfit: loadout.modularOutfit,
          }
        : p,
    );
    setPresets(next);
    saveVaultPresets(next);
    notify(`Combinação ${slot} salva com seu visual atual!`);
  };

  const handleApplyPreset = (preset: VaultOutfitPreset) => {
    onUiClick();
    onUpdateLoadout({
      ...loadout,
      hr: preset.hr,
      pri: preset.pri,
      ws: preset.ws,
      parachuteSkin: preset.parachuteSkin,
      bn: preset.bn,
      avatarId: preset.avatarId,
      modularOutfit: preset.modularOutfit,
      customGlbId: null,
      customGlbName: undefined,
    });
    onTriggerHeroPose?.();
    notify(`${preset.name} equipada no Lobby!`);
  };

  const rechargeProgressDiamonds = Math.max(
    walletExtras.cumulativeRechargeDiamonds,
    inventory.d,
    (inventory.ordersCount ?? 0) * 320,
  );

  const handleClaimRechargeMilestone = (milestoneId: number) => {
    onUiClick();
    const m = RECHARGE_MILESTONES.find((x) => x.id === milestoneId);
    if (!m) return;
    if (walletExtras.claimedRechargeMilestones.includes(milestoneId)) return;
    if (rechargeProgressDiamonds < m.targetDiamonds) {
      notify(`Faltam ${m.targetDiamonds - rechargeProgressDiamonds} Dimas para liberar esta meta!`);
      return;
    }
    const res = onShopTransaction({
      rewardCoins: m.coins ?? 0,
      unlockKeys: m.unlockKey ? [m.unlockKey] : [],
      label: `Meta de Recarga (${m.targetDiamonds} Dimas): ${m.title} resgatada!`,
    });
    if (!res.ok) return;
    const nextExtras: ShopWalletExtras = {
      ...walletExtras,
      shards: walletExtras.shards + (m.shards ?? 0),
      coupons100: walletExtras.coupons100 + (m.coupon100 ?? 0),
      claimedRechargeMilestones: [...walletExtras.claimedRechargeMilestones, milestoneId],
    };
    setWalletExtras(nextExtras);
    saveShopWalletExtras(nextExtras);
    notify(res.message);
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-[60] bg-slate-950/88 flex items-center justify-center p-3 sm:p-5 select-none"
      onClick={() => {
        onUiClick();
        onClose();
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] rounded-2xl bg-[#09111f] border border-sky-400/35 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setMode('vault');
              }}
              className={`pr-3 pl-1.5 py-1.5 rounded-lg border text-xs font-display font-black tracking-wider flex items-center gap-2 cursor-pointer ${
                mode === 'vault'
                  ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                  : 'bg-slate-900 border-white/10 text-slate-300'
              }`}
            >
              <ShopItemThumb src={SHOP_ART.lobbyVault} alt="Cofre" className="w-6 h-6 rounded" />
              <span className="flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                COFRE &amp; PRESETS
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setMode('events');
              }}
              className={`pr-3 pl-1.5 py-1.5 rounded-lg border text-xs font-display font-black tracking-wider flex items-center gap-2 cursor-pointer ${
                mode === 'events'
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                  : 'bg-slate-900 border-white/10 text-slate-300'
              }`}
            >
              <ShopItemThumb src={SHOP_ART.lobbyEvents} alt="Eventos" className="w-6 h-6 rounded" />
              <span className="flex items-center gap-1">
                <Gift className="w-3.5 h-3.5" />
                EVENTOS 2026
              </span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              onUiClick();
              onClose();
            }}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {feedback && (
          <div className="mx-4 mt-3 px-3 py-2 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-bold">
            {feedback}
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto game-scroll p-4 space-y-4">
          {mode === 'vault' && (
            <>
              <div>
                <h3 className="font-display text-sm font-black uppercase tracking-wider text-sky-300 mb-2">
                  Combinações Salvas (Presets 1 / 2 / 3)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {presets.map((p) => {
                    const heroName = HEROES[Math.max(0, p.hr - 1)]?.n || 'Herói';
                    const gunName = WEAPONS[p.pri]?.n || 'HK416A5';
                    const skinName = WEAPON_SKINS[p.ws]?.n || 'Padrão';
                    const heroVisual = getShopItemVisual(`hr${p.hr}`);
                    const skinVisual = getShopItemVisual(`ws${p.ws}`);
                    return (
                      <div
                        key={p.slot}
                        className="rounded-xl overflow-hidden bg-slate-950/90 border border-white/12 flex flex-col justify-between"
                      >
                        <div className="relative h-24 bg-slate-900 overflow-hidden">
                          <ShopItemThumb
                            src={heroVisual.image}
                            alt={heroName}
                            className="w-full h-full rounded-none"
                            imgClassName="w-full h-full object-cover object-top"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-slate-950/85 text-[10px] font-black uppercase text-amber-300">
                            PRESET #{p.slot}
                          </span>
                          <ShopItemThumb
                            src={skinVisual.image}
                            alt={skinName}
                            filter={skinVisual.filter}
                            className="absolute bottom-2 right-2 w-10 h-10 rounded-lg border border-sky-400/60 shadow-lg"
                          />
                        </div>
                        <div className="p-3 space-y-2.5">
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <div className="font-display text-sm font-bold text-white truncate">{heroName}</div>
                              <span className="text-[10px] text-sky-300 font-semibold shrink-0">{gunName}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">Skin: {skinName}</div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleApplyPreset(p)}
                              className="flex-1 py-1.5 rounded-md bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/50 text-sky-100 text-[11px] font-black cursor-pointer"
                            >
                              Equipar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSavePreset(p.slot)}
                              className="px-2 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              title="Salvar visual atual neste preset"
                            >
                              <Save className="w-3 h-3" />
                              <span>Salvar</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="font-display text-sm font-black uppercase tracking-wider text-amber-300 mb-2">
                  Emotes &amp; Poses de Entrada no Lobby
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {EMOTES.map((em) => {
                    const owned = isEmoteOwned(em, inventory.own);
                    return (
                      <button
                        key={em.id}
                        type="button"
                        disabled={!owned}
                        onClick={() => {
                          onUiClick();
                          onPlayEmote?.(em.id);
                          onClose();
                        }}
                        className={`p-2 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                          owned
                            ? 'bg-slate-900/90 border-amber-400/35 hover:border-amber-400 text-white cursor-pointer'
                            : 'bg-slate-950/60 border-white/8 text-slate-500 opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <ShopItemThumb
                          src={em.image}
                          alt={em.name}
                          className="w-12 h-12 rounded-lg border border-white/15"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{em.name}</div>
                          <div className="text-[10px] text-amber-300/90 mt-0.5">
                            {owned ? 'Acionar no Lobby' : 'Desbloqueie na Loja'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl p-3 bg-slate-950/80 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <ShopItemThumb
                    src={SHOP_ART.rewardsVault}
                    alt="Cofre de Recursos"
                    className="w-9 h-9 rounded-lg border border-purple-400/40"
                  />
                  <span className="text-slate-300">
                    Total no Cofre: <strong className="text-white">{inventory.own.length} itens exclusivos</strong>
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono-num font-bold">
                  <span className="text-purple-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> {walletExtras.shards} Estilhaços
                  </span>
                  <span className="text-emerald-300 flex items-center gap-1">
                    <Ticket className="w-3.5 h-3.5" /> {walletExtras.coupons50 + walletExtras.coupons100} Cupons
                  </span>
                </div>
              </div>
            </>
          )}

          {mode === 'events' && (
            <>
              {/* Login 7 Dias Banner with Image */}
              <div className="relative rounded-xl overflow-hidden border border-sky-400/50 bg-slate-950">
                <img
                  src={SHOP_ART.dailyLogin}
                  alt="Login Premiado 7 Dias"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-45"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#061022]/95 via-[#09162e]/85 to-[#061022]/70" />
                <div className="relative p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <ShopItemThumb
                      src={SHOP_ART.dailyLogin}
                      alt="Recompensa Diária"
                      className="w-14 h-14 rounded-xl border border-sky-300/60"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-sky-300">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>EVENTO DIÁRIO</span>
                      </div>
                      <h3 className="font-display text-base font-black text-white">Login Premiado 7 Dias</h3>
                      <p className="text-xs text-slate-200">
                        Entre todo dia para resgatar Ouro, Diamantes, Skin Ouro Real e o Grande Prêmio do Dia 7.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onClose();
                      onOpenDailyCheckin();
                    }}
                    className="px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display text-xs font-black tracking-wider shrink-0 cursor-pointer"
                  >
                    ABRIR LOGIN 7 DIAS
                  </button>
                </div>
              </div>

              {/* Recarga Acumulada */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Crown className="w-4 h-4" /> Recarga Acumulada 2026
                    </h3>
                    <p className="text-[11px] text-slate-300">
                      Progresso atual: <strong className="text-sky-300">{rechargeProgressDiamonds} Dimas</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onClose();
                      onOpenRecharge();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1 cursor-pointer"
                  >
                    <Diamond className="w-3.5 h-3.5" />
                    <span>Recarregar</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {RECHARGE_MILESTONES.map((m) => {
                    const claimed = walletExtras.claimedRechargeMilestones.includes(m.id);
                    const unlocked = rechargeProgressDiamonds >= m.targetDiamonds;
                    const vis = m.unlockKey
                      ? getShopItemVisual(m.unlockKey)
                      : getShopItemVisual(undefined, m.coupon100 ? 'coupon' : 'shards');
                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl p-3 border flex flex-col justify-between gap-2.5 ${
                          claimed
                            ? 'bg-emerald-950/35 border-emerald-400/40'
                            : unlocked
                              ? 'bg-amber-950/45 border-amber-400/70'
                              : 'bg-slate-950/85 border-white/10'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <ShopItemThumb
                            src={vis.image}
                            alt={m.title}
                            filter={vis.filter}
                            className="w-14 h-14 rounded-lg border border-white/15"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between text-[10px] font-mono-num font-bold">
                              <span className="text-sky-300">META {m.targetDiamonds} Dimas</span>
                              {claimed && (
                                <span className="text-emerald-300 flex items-center gap-0.5">
                                  <Check className="w-3 h-3" /> Resgatado
                                </span>
                              )}
                            </div>
                            <div className="font-display text-xs font-black text-white mt-0.5 leading-snug">
                              {m.title}
                            </div>
                            <div className="text-[11px] text-slate-300 line-clamp-2">{m.subtitle}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={claimed || !unlocked}
                          onClick={() => handleClaimRechargeMilestone(m.id)}
                          className={`w-full py-1.5 rounded-md text-[11px] font-black cursor-pointer disabled:opacity-50 ${
                            claimed
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : unlocked
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {claimed
                            ? 'Resgatado'
                            : unlocked
                              ? 'Resgatar Bônus Agora'
                              : `Faltam ${m.targetDiamonds - rechargeProgressDiamonds} Dimas`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
