import React, { useState } from 'react';
import { Check, Coins, Crown, Diamond, Flame, RotateCcw, Sparkles, Target, X } from 'lucide-react';
import {
  ARMA_ROYALE_PRIZES,
  FADED_WHEEL_COSTS,
  FADED_WHEEL_PRIZES,
  OURO_ROYALE_PRIZES,
  RARITY_META,
  loadShopWalletExtras,
  loadSorteRoyaleState,
  saveShopWalletExtras,
  saveSorteRoyaleState,
  type RoyalePrizeDef,
  type ShopTransactionRequest,
  type SorteRoyaleState,
} from '../game/ff2026ShopSystem';
import type { PlayerInventory } from '../game/types';

type RoyaleMachineTab = 'ouro' | 'arma' | 'escolha';

interface SorteRoyale2026ModalProps {
  open: boolean;
  inventory: PlayerInventory;
  onClose: () => void;
  onOpenDimasRoyale: () => void;
  onShopTransaction: (req: ShopTransactionRequest) => { ok: boolean; message: string; duplicateCount?: number };
  onUiClick: () => void;
}

export const SorteRoyale2026Modal: React.FC<SorteRoyale2026ModalProps> = ({
  open,
  inventory,
  onClose,
  onOpenDimasRoyale,
  onShopTransaction,
  onUiClick,
}) => {
  const [tab, setTab] = useState<RoyaleMachineTab>('ouro');
  const [state, setState] = useState<SorteRoyaleState>(() => loadSorteRoyaleState());
  const [spinning, setSpinning] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState<number>(-1);
  const [results, setResults] = useState<RoyalePrizeDef[]>([]);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  if (!open) return null;

  const updateState = (next: SorteRoyaleState) => {
    setState(next);
    saveSorteRoyaleState(next);
  };

  const awardPrizes = (won: RoyalePrizeDef[], costCoins: number, costDiamonds: number, label: string) => {
    const unlockKeys = won.map((w) => w.unlockKey).filter((k): k is string => Boolean(k));
    const rewardCoins = won.reduce((acc, w) => acc + (w.coins ?? 0), 0);
    const rewardDiamonds = won.reduce((acc, w) => acc + (w.diamonds ?? 0), 0);
    let extraShards = won.reduce((acc, w) => acc + (w.shards ?? 0), 0);
    const extraCoupons = won.reduce((acc, w) => acc + (w.coupon50 ?? 0), 0);

    const res = onShopTransaction({
      costCoins,
      costDiamonds,
      rewardCoins,
      rewardDiamonds,
      unlockKeys,
      label,
    });
    if (!res.ok) {
      setBannerMsg(res.message);
      return false;
    }

    if ((res.duplicateCount ?? 0) > 0) {
      extraShards += (res.duplicateCount ?? 0) * 15;
    }
    if (extraShards > 0 || extraCoupons > 0) {
      const extras = loadShopWalletExtras();
      saveShopWalletExtras({
        ...extras,
        shards: extras.shards + extraShards,
        coupons50: extras.coupons50 + extraCoupons,
      });
    }
    return true;
  };

  const runStandardRoyaleSpin = (machine: 'ouro' | 'arma', count: 1 | 10) => {
    if (spinning) return;
    onUiClick();
    const isOuro = machine === 'ouro';
    const costCoins = isOuro ? (count === 1 ? 300 : 2700) : 0;
    const costDiamonds = isOuro ? 0 : count === 1 ? 45 : 400;
    if (isOuro && inventory.g < costCoins) {
      setBannerMsg(`Ouro insuficiente! Precisa de ${costCoins.toLocaleString('pt-BR')} Ouro.`);
      return;
    }
    if (!isOuro && inventory.d < costDiamonds) {
      setBannerMsg(`Diamantes insuficientes! Precisa de ${costDiamonds} Dimas.`);
      return;
    }

    const prizes = isOuro ? OURO_ROYALE_PRIZES : ARMA_ROYALE_PRIZES;
    const pityMax = isOuro ? 20 : 15;
    let curPity = isOuro ? state.ouroPity : state.armaPity;

    setSpinning(true);
    setBannerMsg(null);
    let step = 0;
    const interval = window.setInterval(() => {
      setHighlightIdx(step % prizes.length);
      step++;
      if (step >= 16) {
        window.clearInterval(interval);
        const won: RoyalePrizeDef[] = [];
        for (let i = 0; i < count; i++) {
          curPity++;
          const hitGrand = curPity >= pityMax || Math.random() < (isOuro ? 0.06 : 0.08);
          if (hitGrand) {
            curPity = 0;
            won.push(prizes[0]);
          } else {
            const idx = 1 + Math.floor(Math.random() * (prizes.length - 1));
            won.push(prizes[idx]);
          }
        }
        const ok = awardPrizes(
          won,
          costCoins,
          costDiamonds,
          `${isOuro ? 'Ouro Royale' : 'Arma Royale'} (${count}x) concluído!`,
        );
        if (ok) {
          const nextState: SorteRoyaleState = isOuro
            ? { ...state, ouroPity: curPity }
            : { ...state, armaPity: curPity };
          updateState(nextState);
          setResults(won);
          const best = won.find((w) => w.grandPrize) ?? won[0];
          setHighlightIdx(prizes.findIndex((p) => p.id === best.id));
          setBannerMsg(
            best.grandPrize
              ? `🏆 GRANDE PRÊMIO: ${best.label}!`
              : `🎉 Você ganhou: ${best.label}${count > 1 ? ` + ${count - 1} prêmios!` : ''}`,
          );
        }
        setSpinning(false);
      }
    }, 65);
  };

  const toggleFadedRemove = (id: string) => {
    if (spinning || state.fadedWonIds.length > 0) return;
    const prize = FADED_WHEEL_PRIZES.find((p) => p.id === id);
    if (prize?.grandPrize) {
      setBannerMsg('O Grande Prêmio Mítico não pode ser removido!');
      return;
    }
    onUiClick();
    const exists = state.fadedRemovedIds.includes(id);
    if (exists) {
      updateState({ ...state, fadedRemovedIds: state.fadedRemovedIds.filter((x) => x !== id) });
    } else if (state.fadedRemovedIds.length < 2) {
      updateState({ ...state, fadedRemovedIds: [...state.fadedRemovedIds, id] });
    }
  };

  const spinFadedWheel = () => {
    if (spinning) return;
    if (state.fadedRemovedIds.length < 2) {
      setBannerMsg('Selecione 2 prêmios abaixo para eliminar da roda antes de girar!');
      return;
    }
    const remaining = FADED_WHEEL_PRIZES.filter(
      (p) => !state.fadedRemovedIds.includes(p.id) && !state.fadedWonIds.includes(p.id),
    );
    if (remaining.length === 0) {
      setBannerMsg('Você já zerou todos os prêmios desta Escolha Royale!');
      return;
    }
    const spinIndex = Math.min(FADED_WHEEL_COSTS.length - 1, state.fadedWonIds.length);
    const costDiamonds = FADED_WHEEL_COSTS[spinIndex];
    if (inventory.d < costDiamonds) {
      setBannerMsg(`Diamantes insuficientes (precisa de ${costDiamonds} Dimas).`);
      return;
    }

    onUiClick();
    setSpinning(true);
    setBannerMsg(null);
    let step = 0;
    const timer = window.setInterval(() => {
      const candidate = remaining[step % remaining.length];
      setHighlightIdx(FADED_WHEEL_PRIZES.findIndex((p) => p.id === candidate.id));
      step++;
      if (step >= 18) {
        window.clearInterval(timer);
        const nonGrand = remaining.filter((p) => !p.grandPrize);
        const picked =
          nonGrand.length === 0 || (remaining.length <= 2 && Math.random() < 0.55) || Math.random() < 0.14
            ? remaining[0]
            : nonGrand[Math.floor(Math.random() * nonGrand.length)];
        const ok = awardPrizes([picked], 0, costDiamonds, `Escolha Royale: ${picked.label}`);
        if (ok) {
          updateState({ ...state, fadedWonIds: [...state.fadedWonIds, picked.id] });
          setResults([picked]);
          setHighlightIdx(FADED_WHEEL_PRIZES.findIndex((p) => p.id === picked.id));
          setBannerMsg(`🎯 Escolha Royale: você ganhou ${picked.label}!`);
        }
        setSpinning(false);
      }
    }, 70);
  };

  const resetFadedWheel = () => {
    onUiClick();
    updateState({ ...state, fadedRemovedIds: [], fadedWonIds: [] });
    setResults([]);
    setBannerMsg('Escolha Royale reiniciada! Elimine 2 prêmios para começar.');
  };

  const activePrizes = tab === 'ouro' ? OURO_ROYALE_PRIZES : tab === 'arma' ? ARMA_ROYALE_PRIZES : FADED_WHEEL_PRIZES;
  const fadedNextCost =
    state.fadedWonIds.length < FADED_WHEEL_COSTS.length ? FADED_WHEEL_COSTS[state.fadedWonIds.length] : null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/88 flex items-center justify-center p-3 sm:p-5 select-none">
      <div className="w-full max-w-4xl max-h-[92dvh] rounded-2xl bg-[#09111f] border border-amber-400/40 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-gradient-to-r from-amber-950/60 via-slate-950 to-slate-950 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Crown className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-black text-white tracking-wider">
                SORTE ROYALE · FREE FIRE 2026
              </h2>
              <p className="text-[11px] text-amber-200/80">
                Ouro Royale · Arma Royale · Escolha Royale · Dimas Royale
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-900 border border-white/12 text-xs font-mono-num font-bold">
              <span className="text-amber-300 flex items-center gap-1">
                <Coins className="w-3.5 h-3.5" />
                {inventory.g.toLocaleString('pt-BR')}
              </span>
              <span className="text-white/20">|</span>
              <span className="text-sky-300 flex items-center gap-1">
                <Diamond className="w-3.5 h-3.5" />
                {inventory.d.toLocaleString('pt-BR')}
              </span>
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
        </div>

        {/* Machine Tabs */}
        <div className="px-4 py-2.5 border-b border-white/10 bg-slate-950/75 flex flex-wrap items-center gap-2">
          {(
            [
              ['ouro', '🪙 Ouro Royale', 'Gaste Ouro'],
              ['arma', '🔫 Arma Royale', 'Skins Evo'],
              ['escolha', '🎯 Escolha Royale', 'Elimine 2'],
            ] as const
          ).map(([id, label, sub]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                onUiClick();
                setTab(id);
                setResults([]);
                setHighlightIdx(-1);
                setBannerMsg(null);
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-display font-bold cursor-pointer transition-all flex items-center gap-1.5 ${
                tab === id
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                  : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <span>{label}</span>
              <span className="text-[9px] text-amber-300/90 font-sans">· {sub}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              onUiClick();
              onClose();
              onOpenDimasRoyale();
            }}
            className="ml-auto px-3 py-1.5 rounded-lg bg-gradient-to-r from-orange-600/35 to-rose-600/35 border border-orange-400/70 text-amber-200 text-xs font-display font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5 text-orange-300" />
            <span>Dimas Royale (Fogo Real)</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto game-scroll p-4 space-y-4">
          {bannerMsg && (
            <div className="px-3.5 py-2 rounded-lg bg-amber-500/20 border border-amber-400/60 text-amber-100 text-xs font-bold">
              {bannerMsg}
            </div>
          )}

          {/* Pity / Faded Wheel Status Strip */}
          {tab !== 'escolha' ? (
            <div className="rounded-xl p-3 bg-slate-900/90 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs font-black text-white">
                  {tab === 'ouro'
                    ? 'Barra de Sorte Garantida (Ouro Royale)'
                    : 'Barra de Sorte Garantida (Arma Royale)'}
                </div>
                <div className="text-[11px] text-slate-300">
                  Itens repetidos viram automaticamente <strong className="text-purple-300">+15 Estilhaços Míticos</strong>!
                </div>
              </div>
              <div className="w-full sm:w-56">
                <div className="flex justify-between text-[11px] font-mono-num font-bold text-amber-300 mb-1">
                  <span>SORTE</span>
                  <span>
                    {tab === 'ouro' ? `${state.ouroPity}/20` : `${state.armaPity}/15`}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all"
                    style={{
                      width: `${Math.min(100, ((tab === 'ouro' ? state.ouroPity : state.armaPity) / (tab === 'ouro' ? 20 : 15)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl p-3 bg-rose-950/40 border border-rose-400/40 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-rose-100">
                <Target className="w-4 h-4 text-rose-300 shrink-0" />
                <span>
                  {state.fadedRemovedIds.length < 2
                    ? `Toque em ${2 - state.fadedRemovedIds.length} prêmio(s) indesejado(s) para eliminar antes de girar!`
                    : `2 prêmios eliminados · ${8 - state.fadedWonIds.length} prêmios restantes (sem repetições!)`}
                </span>
              </div>
              {state.fadedWonIds.length >= 8 && (
                <button
                  type="button"
                  onClick={resetFadedWheel}
                  className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reiniciar Roda</span>
                </button>
              )}
            </div>
          )}

          {/* Prize Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {activePrizes.map((prize, idx) => {
              const rarity = RARITY_META[prize.rarity];
              const isRemoved = tab === 'escolha' && state.fadedRemovedIds.includes(prize.id);
              const isWon = tab === 'escolha' && state.fadedWonIds.includes(prize.id);
              const isHighlighted = highlightIdx === idx;
              return (
                <button
                  key={prize.id}
                  type="button"
                  onClick={() => tab === 'escolha' && toggleFadedRemove(prize.id)}
                  className={`relative rounded-xl p-3 border text-left transition-all ${rarity.border} ${rarity.bg} ${
                    isHighlighted ? 'ring-2 ring-amber-300 scale-[1.03] brightness-125' : ''
                  } ${isRemoved ? 'opacity-30 grayscale line-through' : ''} ${
                    isWon ? 'opacity-55 border-emerald-400' : ''
                  } ${tab === 'escolha' && state.fadedWonIds.length === 0 && !prize.grandPrize ? 'cursor-pointer hover:brightness-110' : 'cursor-default'}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-[8px] font-black uppercase ${rarity.text}`}>
                      {prize.grandPrize ? '★ GRANDE PRÊMIO' : rarity.label}
                    </span>
                    {isWon && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="font-display text-xs font-bold text-white mt-1.5 leading-snug">
                    {prize.label}
                  </div>
                  {isRemoved && (
                    <span className="mt-1 inline-block text-[9px] font-black text-rose-300">ELIMINADO</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Last Spin Result Reveal */}
          {results.length > 0 && (
            <div className="rounded-xl p-3 bg-slate-950/90 border border-amber-400/50 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                <Sparkles className="w-4 h-4" />
                <span>Recompensas do Giro ({results.length})</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {results.map((r, i) => (
                  <span
                    key={`${r.id}_${i}`}
                    className={`px-2 py-1 rounded-md border text-[11px] font-bold ${RARITY_META[r.rarity].border} ${RARITY_META[r.rarity].bg} text-white`}
                  >
                    {r.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Spin Bar */}
        <div className="px-4 py-3 border-t border-white/10 bg-slate-950/95 flex flex-wrap items-center justify-end gap-2.5">
          {tab === 'ouro' && (
            <>
              <button
                type="button"
                disabled={spinning}
                onClick={() => runStandardRoyaleSpin('ouro', 1)}
                className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400 text-amber-200 font-display text-xs font-black tracking-wider cursor-pointer disabled:opacity-50"
              >
                GIRAR 1x · 🪙 300
              </button>
              <button
                type="button"
                disabled={spinning}
                onClick={() => runStandardRoyaleSpin('ouro', 10)}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:brightness-110 text-slate-950 font-display text-xs font-black tracking-wider cursor-pointer disabled:opacity-50"
              >
                GIRAR 10x · 🪙 2.700
              </button>
            </>
          )}
          {tab === 'arma' && (
            <>
              <button
                type="button"
                disabled={spinning}
                onClick={() => runStandardRoyaleSpin('arma', 1)}
                className="px-4 py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400 text-sky-200 font-display text-xs font-black tracking-wider cursor-pointer disabled:opacity-50"
              >
                GIRAR 1x · 💎 45
              </button>
              <button
                type="button"
                disabled={spinning}
                onClick={() => runStandardRoyaleSpin('arma', 10)}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-indigo-400 hover:brightness-110 text-slate-950 font-display text-xs font-black tracking-wider cursor-pointer disabled:opacity-50"
              >
                GIRAR 10x · 💎 400
              </button>
            </>
          )}
          {tab === 'escolha' && (
            <button
              type="button"
              disabled={spinning || state.fadedRemovedIds.length < 2 || fadedNextCost === null}
              onClick={spinFadedWheel}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:brightness-110 text-white font-display text-xs font-black tracking-wider cursor-pointer disabled:opacity-45"
            >
              {fadedNextCost === null
                ? 'RODA CONCLUÍDA!'
                : state.fadedRemovedIds.length < 2
                  ? 'ELIMINE 2 PRÊMIOS ACIMA'
                  : `GIRAR ESCOLHA ROYALE · 💎 ${fadedNextCost}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
