import React, { useEffect, useRef, useState } from 'react';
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
import { SHOP_ART, getShopItemVisual } from '../game/shopItemImages';
import type { PlayerInventory } from '../game/types';
import { ShopItemThumb } from './ShopItemThumb';

type RoyaleMachineTab = 'ouro' | 'arma' | 'escolha';

interface SorteRoyale2026ModalProps {
  open: boolean;
  inventory: PlayerInventory;
  onClose: () => void;
  onOpenDimasRoyale: () => void;
  onShopTransaction: (req: ShopTransactionRequest) => { ok: boolean; message: string; duplicateCount?: number };
  onUiClick: () => void;
}

function resolvePrizeVisual(prize: RoyalePrizeDef) {
  if (prize.unlockKey) return getShopItemVisual(prize.unlockKey);
  if (prize.diamonds) return getShopItemVisual(undefined, 'diamonds');
  if (prize.shards) return getShopItemVisual(undefined, 'shards');
  if (prize.coupon50) return getShopItemVisual(undefined, 'coupon');
  return getShopItemVisual(undefined, 'coins');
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
  const stateRef = useRef<SorteRoyaleState>(state);
  stateRef.current = state;

  const [spinning, setSpinning] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState<number>(-1);
  const [results, setResults] = useState<RoyalePrizeDef[]>([]);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  const clearSpinTimer = () => {
    if (spinTimerRef.current !== null) {
      window.clearInterval(spinTimerRef.current);
      spinTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (open) {
      const fresh = loadSorteRoyaleState();
      // Sanitize removed/won IDs against current FADED_WHEEL_PRIZES so stale localStorage never locks the wheel
      const validIds = new Set(FADED_WHEEL_PRIZES.map((p) => p.id));
      const cleanRemoved = fresh.fadedRemovedIds.filter((id) => validIds.has(id) && id !== 'fw_grand').slice(0, 2);
      const cleanWon = fresh.fadedWonIds.filter((id) => validIds.has(id) && !cleanRemoved.includes(id));
      const sanitized: SorteRoyaleState = {
        ...fresh,
        fadedRemovedIds: cleanRemoved,
        fadedWonIds: cleanWon,
      };
      setState(sanitized);
      stateRef.current = sanitized;
      setSpinning(false);
      setHighlightIdx(-1);
      setBannerMsg(null);
    } else {
      clearSpinTimer();
      setSpinning(false);
    }
    return () => {
      clearSpinTimer();
    };
  }, [open]);

  if (!open) return null;

  const updateState = (next: SorteRoyaleState) => {
    stateRef.current = next;
    setState(next);
    saveSorteRoyaleState(next);
  };

  const switchTab = (nextTab: RoyaleMachineTab) => {
    if (spinning) return;
    clearSpinTimer();
    onUiClick();
    setTab(nextTab);
    setResults([]);
    setHighlightIdx(-1);
    setBannerMsg(null);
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
    let curPity = isOuro ? stateRef.current.ouroPity : stateRef.current.armaPity;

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
    if (!ok) return;

    const nextState: SorteRoyaleState = isOuro
      ? { ...stateRef.current, ouroPity: curPity }
      : { ...stateRef.current, armaPity: curPity };
    updateState(nextState);

    const best = won.find((w) => w.grandPrize) ?? won[0];
    const targetIdx = Math.max(
      0,
      prizes.findIndex((p) => p.id === best.id),
    );

    clearSpinTimer();
    setSpinning(true);
    setResults([]);
    setBannerMsg(null);

    let step = 0;
    const totalSteps = 14 + targetIdx;
    spinTimerRef.current = window.setInterval(() => {
      setHighlightIdx(step % prizes.length);
      step++;
      if (step > totalSteps) {
        clearSpinTimer();
        setHighlightIdx(targetIdx);
        setResults(won);
        setBannerMsg(
          best.grandPrize
            ? `GRANDE PRÊMIO CONQUISTADO: ${best.label}!`
            : `Você ganhou: ${best.label}${count > 1 ? ` + ${count - 1} prêmios!` : ''}`,
        );
        setSpinning(false);
      }
    }, 55);
  };

  const toggleFadedRemove = (id: string) => {
    if (spinning) return;
    if (stateRef.current.fadedWonIds.length > 0) {
      setBannerMsg('Os prêmios já foram travados após o 1º giro. Use "Reiniciar Roda" para escolher novamente.');
      return;
    }
    const prize = FADED_WHEEL_PRIZES.find((p) => p.id === id);
    if (prize?.grandPrize) {
      setBannerMsg('O Grande Prêmio Mítico não pode ser eliminado!');
      return;
    }
    onUiClick();
    const cur = stateRef.current;
    const exists = cur.fadedRemovedIds.includes(id);
    if (exists) {
      updateState({ ...cur, fadedRemovedIds: cur.fadedRemovedIds.filter((x) => x !== id) });
      setBannerMsg(null);
    } else if (cur.fadedRemovedIds.length < 2) {
      const nextRemoved = [...cur.fadedRemovedIds, id];
      updateState({ ...cur, fadedRemovedIds: nextRemoved });
      setBannerMsg(
        nextRemoved.length === 2
          ? '2 prêmios eliminados! Agora gire a Escolha Royale abaixo.'
          : 'Elimine mais 1 prêmio para liberar o giro.',
      );
    } else {
      setBannerMsg('Você já eliminou 2 prêmios. Toque em um prêmio eliminado para trocar ou clique em Girar.');
    }
  };

  const spinFadedWheel = () => {
    if (spinning) return;
    const cur = stateRef.current;
    if (cur.fadedRemovedIds.length < 2) {
      setBannerMsg('Toque em 2 prêmios abaixo para eliminar da roda antes de girar!');
      return;
    }
    const remaining = FADED_WHEEL_PRIZES.filter(
      (p) => !cur.fadedRemovedIds.includes(p.id) && !cur.fadedWonIds.includes(p.id),
    );
    if (remaining.length === 0) {
      setBannerMsg('Você já conquistou todos os prêmios desta Escolha Royale! Clique em Reiniciar Roda.');
      return;
    }
    const spinIndex = Math.min(FADED_WHEEL_COSTS.length - 1, cur.fadedWonIds.length);
    const costDiamonds = FADED_WHEEL_COSTS[spinIndex];
    if (inventory.d < costDiamonds) {
      setBannerMsg(`Diamantes insuficientes (precisa de ${costDiamonds} Dimas).`);
      return;
    }

    const grandRemaining = remaining.find((p) => p.grandPrize);
    const nonGrand = remaining.filter((p) => !p.grandPrize);
    const hitGrand =
      Boolean(grandRemaining) &&
      (nonGrand.length === 0 || (remaining.length <= 2 && Math.random() < 0.6) || Math.random() < 0.16);
    const picked =
      hitGrand && grandRemaining
        ? grandRemaining
        : nonGrand[Math.floor(Math.random() * nonGrand.length)] || remaining[0];

    const ok = awardPrizes([picked], 0, costDiamonds, `Escolha Royale: ${picked.label}`);
    if (!ok) return;

    onUiClick();
    updateState({ ...cur, fadedWonIds: [...cur.fadedWonIds, picked.id] });

    const targetIdx = FADED_WHEEL_PRIZES.findIndex((p) => p.id === picked.id);
    clearSpinTimer();
    setSpinning(true);
    setResults([]);
    setBannerMsg(null);

    let step = 0;
    spinTimerRef.current = window.setInterval(() => {
      const candidate = remaining[step % remaining.length];
      setHighlightIdx(FADED_WHEEL_PRIZES.findIndex((p) => p.id === candidate.id));
      step++;
      if (step >= 16) {
        clearSpinTimer();
        setHighlightIdx(targetIdx);
        setResults([picked]);
        setBannerMsg(`Escolha Royale: você ganhou ${picked.label}!`);
        setSpinning(false);
      }
    }, 60);
  };

  const resetFadedWheel = () => {
    if (spinning) return;
    onUiClick();
    updateState({ ...stateRef.current, fadedRemovedIds: [], fadedWonIds: [] });
    setResults([]);
    setHighlightIdx(-1);
    setBannerMsg('Escolha Royale reiniciada! Elimine 2 prêmios para girar novamente.');
  };

  const activePrizes = tab === 'ouro' ? OURO_ROYALE_PRIZES : tab === 'arma' ? ARMA_ROYALE_PRIZES : FADED_WHEEL_PRIZES;
  const activeGrand = activePrizes[0];
  const activeGrandVisual = resolvePrizeVisual(activeGrand);
  const heroBannerImg =
    tab === 'ouro' ? SHOP_ART.royaleOuro : tab === 'arma' ? SHOP_ART.royaleArma : SHOP_ART.royaleEscolha;
  const remainingFadedCount = FADED_WHEEL_PRIZES.filter(
    (p) => !state.fadedRemovedIds.includes(p.id) && !state.fadedWonIds.includes(p.id),
  ).length;
  const fadedNextCost =
    remainingFadedCount > 0 && state.fadedWonIds.length < FADED_WHEEL_COSTS.length
      ? FADED_WHEEL_COSTS[state.fadedWonIds.length]
      : null;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-[60] bg-slate-950/90 flex items-center justify-center p-2.5 sm:p-5 select-none"
      onClick={() => {
        if (!spinning) {
          onUiClick();
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] rounded-2xl bg-[#09111f] border border-amber-400/40 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/10 bg-gradient-to-r from-amber-950/60 via-slate-950 to-slate-950 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShopItemThumb
              src={SHOP_ART.royaleOuro}
              alt="Sorte Royale Mini Hero Pro"
              className="w-10 h-10 rounded-lg border border-amber-400/60 shadow-md"
            />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-black text-white tracking-wider truncate">
                SORTE ROYALE · MINI HERO PRO
              </h2>
              <p className="text-[11px] text-amber-200/85 truncate">
                Ouro Royale · Arma Royale · Escolha Royale · Dimas Royale
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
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
              disabled={spinning}
              onClick={() => {
                onUiClick();
                onClose();
              }}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer disabled:opacity-40"
              aria-label="Fechar Sorte Royale"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Machine Tabs with Thumbnails */}
        <div className="px-4 py-2.5 border-b border-white/10 bg-slate-950/80 flex flex-wrap items-center gap-2">
          {(
            [
              ['ouro', 'Ouro Royale', 'Gaste Ouro', SHOP_ART.royaleOuro],
              ['arma', 'Arma Royale', 'Skins Evo', SHOP_ART.royaleArma],
              ['escolha', 'Escolha Royale', 'Elimine 2', SHOP_ART.royaleEscolha],
            ] as const
          ).map(([id, label, sub, img]) => (
            <button
              key={id}
              type="button"
              disabled={spinning}
              onClick={() => switchTab(id)}
              className={`pr-3 pl-1.5 py-1.5 rounded-lg border text-xs font-display font-bold cursor-pointer transition-all flex items-center gap-2 disabled:opacity-50 ${
                tab === id
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100 shadow-[0_0_14px_rgba(245,158,11,0.2)]'
                  : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <ShopItemThumb src={img} alt={label} className="w-7 h-7 rounded-md border border-white/20" />
              <div className="text-left leading-tight">
                <div className="whitespace-nowrap">{label}</div>
                <div className="text-[9px] text-amber-300/90 font-sans font-semibold">{sub}</div>
              </div>
            </button>
          ))}

          <button
            type="button"
            disabled={spinning}
            onClick={() => {
              onUiClick();
              onClose();
              onOpenDimasRoyale();
            }}
            className="ml-auto pr-3 pl-1.5 py-1.5 rounded-lg bg-gradient-to-r from-orange-600/35 to-rose-600/35 border border-orange-400/70 hover:brightness-110 text-amber-200 text-xs font-display font-black flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <ShopItemThumb
              src={SHOP_ART.royaleDimasLogo}
              alt="Dimas Royale"
              className="w-7 h-7 rounded-md border border-amber-300/70"
            />
            <span className="flex items-center gap-1 whitespace-nowrap">
              <Flame className="w-3.5 h-3.5 text-orange-300" />
              Dimas Royale
            </span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto game-scroll p-4 space-y-3.5">
          {/* Machine Hero Showcase Banner */}
          <div className="relative rounded-xl overflow-hidden border border-white/15 bg-slate-950 h-32 sm:h-36">
            <img
              src={heroBannerImg}
              alt={`Banner ${tab}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#060b14]/95 via-[#060b14]/65 to-[#060b14]/30" />
            <div className="absolute inset-0 p-3.5 sm:p-4 flex items-center justify-between gap-3">
              <div className="min-w-0 max-w-md">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-amber-300">
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {tab === 'ouro'
                      ? 'Roleta Clássica de Ouro'
                      : tab === 'arma'
                        ? 'Arsenal Evolutivo HDR'
                        : 'Roda Sem Repetições · Escolha Royale'}
                  </span>
                </div>
                <h3 className="font-display text-base sm:text-xl font-black text-white truncate mt-0.5">
                  Grande Prêmio: {activeGrand.label}
                </h3>
                <p className="text-[11px] text-slate-200/90 mt-0.5 line-clamp-2">
                  {tab === 'escolha'
                    ? 'Elimine 2 prêmios que você não quer e gire com garantia de zero repetição até zerar a roda.'
                    : 'Cada giro enche a Barra de Sorte Garantida. Itens repetidos viram +15 Estilhaços Míticos automaticamente.'}
                </p>
              </div>
              <ShopItemThumb
                src={activeGrandVisual.image}
                alt={activeGrand.label}
                filter={activeGrandVisual.filter}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl border-2 border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.45)]"
              />
            </div>
          </div>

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
                  Grande prêmio garantido ao completar a barra · Repetidos rendem{' '}
                  <strong className="text-purple-300">+15 Estilhaços</strong>
                </div>
              </div>
              <div className="w-full sm:w-56">
                <div className="flex justify-between text-[11px] font-mono-num font-bold text-amber-300 mb-1">
                  <span>SORTE</span>
                  <span>{tab === 'ouro' ? `${state.ouroPity}/20` : `${state.armaPity}/15`}</span>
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
                    ? `Toque em ${2 - state.fadedRemovedIds.length} prêmio(s) indesejado(s) abaixo para eliminar antes de girar!`
                    : `2 eliminados · ${remainingFadedCount} prêmios restantes (sem repetições)`}
                </span>
              </div>
              {(state.fadedWonIds.length > 0 || state.fadedRemovedIds.length > 0) && (
                <button
                  type="button"
                  disabled={spinning}
                  onClick={resetFadedWheel}
                  className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-white flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{state.fadedWonIds.length > 0 ? 'Reiniciar Roda' : 'Limpar Seleção'}</span>
                </button>
              )}
            </div>
          )}

          {/* Prize Grid — EVERY PRIZE CARD WITH REAL IMAGE */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {activePrizes.map((prize, idx) => {
              const rarity = RARITY_META[prize.rarity];
              const visual = resolvePrizeVisual(prize);
              const isRemoved = tab === 'escolha' && state.fadedRemovedIds.includes(prize.id);
              const isWon = tab === 'escolha' && state.fadedWonIds.includes(prize.id);
              const alreadyOwned = Boolean(prize.unlockKey && inventory.own.includes(prize.unlockKey));
              const isHighlighted = highlightIdx === idx;
              const canToggleRemove = tab === 'escolha' && state.fadedWonIds.length === 0 && !prize.grandPrize;

              return (
                <button
                  key={prize.id}
                  type="button"
                  onClick={() => tab === 'escolha' && toggleFadedRemove(prize.id)}
                  className={`group relative rounded-xl overflow-hidden border text-left transition-all flex flex-col ${rarity.border} ${rarity.bg} ${
                    isHighlighted ? 'ring-2 ring-amber-300 scale-[1.03] brightness-125 z-10' : ''
                  } ${isRemoved ? 'opacity-35 grayscale' : ''} ${
                    isWon ? 'opacity-65 border-emerald-400' : ''
                  } ${canToggleRemove ? 'cursor-pointer hover:brightness-110' : 'cursor-default'}`}
                >
                  <div className="relative w-full aspect-[4/3] bg-slate-950 overflow-hidden">
                    <ShopItemThumb
                      src={visual.image}
                      alt={visual.alt}
                      filter={visual.filter}
                      className="w-full h-full rounded-none"
                      imgClassName="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-200"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#070d18] via-transparent to-black/35" />
                    <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1">
                      <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-950/85 ${rarity.text}`}>
                        {prize.grandPrize ? '★ GRANDE PRÊMIO' : rarity.label}
                      </span>
                      {(isWon || alreadyOwned) && !isRemoved && (
                        <span className="w-4 h-4 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    {isRemoved && (
                      <div className="absolute inset-0 bg-rose-950/65 flex items-center justify-center">
                        <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black tracking-wider">
                          ELIMINADO
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="p-2 flex-1 flex flex-col justify-between">
                    <div className={`font-display text-[11px] font-bold text-white leading-snug line-clamp-2 ${isRemoved ? 'line-through text-slate-400' : ''}`}>
                      {prize.label}
                    </div>
                    {canToggleRemove && !isRemoved && (
                      <div className="text-[9px] text-rose-300/90 mt-1 font-semibold">Toque para eliminar</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Last Spin Result Reveal with Images */}
          {results.length > 0 && (
            <div className="rounded-xl p-3 bg-slate-950/95 border border-amber-400/55 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                <Sparkles className="w-4 h-4" />
                <span>Recompensas do Giro ({results.length})</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                {results.map((r, i) => {
                  const rv = resolvePrizeVisual(r);
                  return (
                    <div
                      key={`${r.id}_${i}`}
                      className={`p-1.5 rounded-lg border flex items-center gap-2 ${RARITY_META[r.rarity].border} ${RARITY_META[r.rarity].bg}`}
                    >
                      <ShopItemThumb
                        src={rv.image}
                        alt={r.label}
                        filter={rv.filter}
                        className="w-9 h-9 rounded-md border border-white/15"
                      />
                      <span className="text-[11px] font-bold text-white leading-tight line-clamp-2">{r.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Spin Bar */}
        <div className="px-4 py-3 border-t border-white/10 bg-slate-950/95 flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-[11px] text-slate-400 hidden sm:block">
            {spinning ? 'Girando roleta...' : 'Prêmios creditados automaticamente no seu Cofre.'}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2.5 ml-auto">
            {tab === 'ouro' && (
              <>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => runStandardRoyaleSpin('ouro', 1)}
                  className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400 text-amber-200 font-display text-xs font-black tracking-wider cursor-pointer disabled:opacity-50"
                >
                  GIRAR 1x · 300 Ouro
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => runStandardRoyaleSpin('ouro', 10)}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:brightness-110 text-slate-950 font-display text-xs font-black tracking-wider cursor-pointer disabled:opacity-50"
                >
                  GIRAR 10x · 2.700 Ouro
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
                  GIRAR 1x · 45 Dimas
                </button>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => runStandardRoyaleSpin('arma', 10)}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-indigo-400 hover:brightness-110 text-slate-950 font-display text-xs font-black tracking-wider cursor-pointer disabled:opacity-50"
                >
                  GIRAR 10x · 400 Dimas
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
                  ? 'RODA CONCLUÍDA'
                  : state.fadedRemovedIds.length < 2
                    ? `ELIMINE ${2 - state.fadedRemovedIds.length} PRÊMIO(S) ACIMA`
                    : `GIRAR ESCOLHA ROYALE · ${fadedNextCost} Dimas`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
