import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Coins,
  Diamond,
  Flame,
  Gift,
  Package,
  RotateCcw,
  RotateCw,
  Sparkles,
  Tag,
  Ticket,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BANNERS,
  HEROES,
  PARACHUTE_SKINS,
  SHOP_CATALOG,
  WEAPON_SKINS,
  itemDisplayName,
} from '../game/constants';
import { PROFILE_AVATARS } from '../game/heroPortraits';
import {
  FF2026_BUNDLES,
  MYSTERY_SHOP_ITEMS,
  RARITY_META,
  SHARD_EXCHANGE_CATALOG,
  describeShopItemMeta,
  getCountdownToMidnight,
  getDailyDeals,
  getItemRarity,
  getWeaponSkinAttributes,
  loadMysteryShopState,
  loadShopWalletExtras,
  rollMysteryDiscount,
  saveMysteryShopState,
  saveShopWalletExtras,
  type MysteryShopState,
  type ShopBundleDef,
  type ShopTransactionRequest,
  type ShopWalletExtras,
} from '../game/ff2026ShopSystem';
import { EMOTES } from '../game/emotes';
import { SHOP_ART, getShopItemVisual } from '../game/shopItemImages';
import type { FriendItem, LoadoutConfig, LobbyCameraMode, PlayerInventory } from '../game/types';
import { ShopItemThumb } from './ShopItemThumb';

export type FF2026ShopCategory =
  | 'featured'
  | 'daily'
  | 'mystery'
  | 'bundles'
  | 'heroes'
  | 'weapons'
  | 'collection'
  | 'shards'
  | 'gifts';

interface FreeFire2026ShopProps {
  initialCategory?: FF2026ShopCategory;
  loadout: LoadoutConfig;
  inventory: PlayerInventory;
  friends: FriendItem[];
  onClose: () => void;
  onUpdateLoadout: (next: LoadoutConfig) => void;
  onShopTransaction: (req: ShopTransactionRequest) => { ok: boolean; message: string; duplicateCount?: number };
  onOpenRecharge: () => void;
  onOpenSorteRoyale: () => void;
  onPreviewHero?: (heroIdx: number | null) => void;
  onPreviewEvoWeapon?: (skinIndex: number | null, evoLevel: number) => void;
  onClearPreview?: () => void;
  onCameraModeChange?: (mode: LobbyCameraMode) => void;
  onRotateLobbyHero?: (deltaRad: number) => void;
  onAdjustLobbyZoom?: (delta: number) => void;
  onUiClick: () => void;
}

const CATEGORIES: { id: FF2026ShopCategory; label: string; img: string; badge?: string }[] = [
  { id: 'featured', label: 'Novidades', img: SHOP_ART.lobbyShop, badge: '2026' },
  { id: 'daily', label: 'Oferta Diária', img: SHOP_ART.dailyLogin, badge: '-50%' },
  { id: 'mystery', label: 'Loja Misteriosa', img: SHOP_ART.mysteryBanner, badge: '90%' },
  { id: 'bundles', label: 'Pacotes Combo', img: SHOP_ART.bundlesShowcase, badge: 'KIT' },
  { id: 'heroes', label: 'Personagens', img: getShopItemVisual('hr4').image },
  { id: 'weapons', label: 'Arsenal Evo', img: SHOP_ART.royaleArma },
  { id: 'collection', label: 'Coleção', img: SHOP_ART.parachuteDefault },
  { id: 'shards', label: 'Estilhaços', img: SHOP_ART.shardsVault },
  { id: 'gifts', label: 'Presentear', img: SHOP_ART.lobbyEvents },
];

export const FreeFire2026Shop: React.FC<FreeFire2026ShopProps> = ({
  initialCategory = 'featured',
  loadout,
  inventory,
  friends,
  onClose,
  onUpdateLoadout,
  onShopTransaction,
  onOpenRecharge,
  onOpenSorteRoyale,
  onPreviewHero,
  onPreviewEvoWeapon,
  onClearPreview,
  onCameraModeChange,
  onRotateLobbyHero,
  onAdjustLobbyZoom,
  onUiClick,
}) => {
  const [category, setCategory] = useState<FF2026ShopCategory>(initialCategory);
  const [selectedKey, setSelectedKey] = useState<string>('hr4');
  const [selectedBundle, setSelectedBundle] = useState<ShopBundleDef | null>(null);
  const [evoPreviewLvl, setEvoPreviewLvl] = useState<number>(7);
  const [collectionSub, setCollectionSub] = useState<'parachutes' | 'banners' | 'avatars' | 'emotes'>('parachutes');
  const [activeCoupon, setActiveCoupon] = useState<0 | 50 | 100>(0);
  const [walletExtras, setWalletExtras] = useState<ShopWalletExtras>(() => loadShopWalletExtras());
  const [mysteryState, setMysteryState] = useState<MysteryShopState>(() => loadMysteryShopState());
  const [spinningMystery, setSpinningMystery] = useState(false);
  const [mysteryRollPreview, setMysteryRollPreview] = useState<number>(80);
  const [countdown, setCountdown] = useState<string>(() => getCountdownToMidnight());
  const [giftFriendId, setGiftFriendId] = useState<string>(friends[0]?.id || 'squad_friend_1');
  const [giftFriendCustomName, setGiftFriendCustomName] = useState<string>(friends[0]?.nick || 'Parceiro do Squad');
  const [toast, setToast] = useState<string | null>(null);
  const mysteryTimerRef = useRef<number | null>(null);

  const dailyDeals = useMemo(() => getDailyDeals(), []);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    onCameraModeChange?.('armory_hero');
    return () => {
      if (mysteryTimerRef.current !== null) {
        window.clearInterval(mysteryTimerRef.current);
        mysteryTimerRef.current = null;
      }
      onClearPreview?.();
      onCameraModeChange?.('lobby');
    };
  }, [onCameraModeChange, onClearPreview]);

  useEffect(() => {
    const id = window.setInterval(() => setCountdown(getCountdownToMidnight()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const showShopToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const previewItem3D = (key: string) => {
    setSelectedBundle(null);
    setSelectedKey(key);
    const meta = describeShopItemMeta(key);
    if (meta.heroIdx) {
      onCameraModeChange?.('armory_hero');
      onPreviewHero?.(meta.heroIdx);
    } else if (typeof meta.weaponSkinIdx === 'number') {
      onCameraModeChange?.('armory_weapon');
      onPreviewEvoWeapon?.(meta.weaponSkinIdx, evoPreviewLvl);
    } else {
      onCameraModeChange?.('armory_hero');
    }
  };

  const previewBundle3D = (bundle: ShopBundleDef) => {
    setSelectedBundle(bundle);
    setSelectedKey(bundle.itemKeys[0] || 'hr4');
    onCameraModeChange?.('armory_hero');
    onPreviewHero?.(bundle.heroIdx);
    onPreviewEvoWeapon?.(bundle.weaponSkinIdx, 7);
  };

  const handleEquipKey = (key: string) => {
    const prefix = key.slice(0, 2);
    const idx = Number(key.slice(2));
    if (prefix === 'hr') {
      onUpdateLoadout({ ...loadout, hr: idx, customGlbId: null, customGlbName: undefined });
      showShopToast(`${itemDisplayName(key)} equipado no Lobby!`);
    } else if (prefix === 'ws') {
      onUpdateLoadout({ ...loadout, ws: idx });
      showShopToast(`${itemDisplayName(key)} equipada!`);
    } else if (prefix === 'ps') {
      onUpdateLoadout({ ...loadout, parachuteSkin: idx });
      showShopToast(`${itemDisplayName(key)} equipado!`);
    } else if (prefix === 'bn') {
      onUpdateLoadout({ ...loadout, bn: idx });
      showShopToast(`${itemDisplayName(key)} equipado no perfil!`);
    } else if (prefix === 'av') {
      onUpdateLoadout({ ...loadout, avatarId: idx });
      showShopToast(`${itemDisplayName(key)} equipado no perfil!`);
    } else {
      showShopToast(`${itemDisplayName(key)} pronto no Cofre!`);
    }
  };

  const consumeCouponIfUsed = (used: 0 | 50 | 100) => {
    if (used === 0) return;
    const next: ShopWalletExtras = {
      ...walletExtras,
      coupons50: used === 50 ? Math.max(0, walletExtras.coupons50 - 1) : walletExtras.coupons50,
      coupons100: used === 100 ? Math.max(0, walletExtras.coupons100 - 1) : walletExtras.coupons100,
    };
    setWalletExtras(next);
    saveShopWalletExtras(next);
    setActiveCoupon(0);
  };

  const handleBuyCatalogKey = (
    key: string,
    overridePrice?: number,
    overrideCurrency?: 'g' | 'd',
    isMystery = false,
  ) => {
    onUiClick();
    if (inventory.own.includes(key)) {
      handleEquipKey(key);
      return;
    }
    const baseEntry = SHOP_CATALOG[key];
    const baseCost = overridePrice ?? baseEntry?.[0] ?? 120;
    const cur = overrideCurrency ?? baseEntry?.[1] ?? 'd';
    const couponDiscount = cur === 'd' && activeCoupon > 0 && baseCost > activeCoupon ? activeCoupon : 0;
    const finalCost = Math.max(1, baseCost - couponDiscount);

    const res = onShopTransaction({
      costCoins: cur === 'g' ? finalCost : 0,
      costDiamonds: cur === 'd' ? finalCost : 0,
      unlockKeys: [key],
      label: `${itemDisplayName(key)} adquirido com sucesso!`,
    });
    if (!res.ok) {
      showShopToast(res.message);
      return;
    }
    if (couponDiscount > 0) consumeCouponIfUsed(activeCoupon);
    if (isMystery) {
      const nextMyst: MysteryShopState = {
        ...mysteryState,
        purchasedKeys: Array.from(new Set([...mysteryState.purchasedKeys, key])),
      };
      setMysteryState(nextMyst);
      saveMysteryShopState(nextMyst);
    }
    handleEquipKey(key);
  };

  const handleBuyBundle = (bundle: ShopBundleDef) => {
    onUiClick();
    const unowned = bundle.itemKeys.filter((k) => !inventory.own.includes(k));
    if (unowned.length === 0) {
      onUpdateLoadout({ ...loadout, hr: bundle.heroIdx, ws: bundle.weaponSkinIdx });
      showShopToast(`${bundle.name} já completo · visual equipado!`);
      return;
    }
    const couponDiscount = activeCoupon > 0 && bundle.bundleDiamonds > activeCoupon ? activeCoupon : 0;
    const finalCost = Math.max(25, bundle.bundleDiamonds - couponDiscount);
    const res = onShopTransaction({
      costDiamonds: finalCost,
      unlockKeys: bundle.itemKeys,
      label: `${bundle.name} desbloqueado (+${unowned.length} itens)!`,
    });
    if (!res.ok) {
      showShopToast(res.message);
      return;
    }
    if (couponDiscount > 0) consumeCouponIfUsed(activeCoupon);
    onUpdateLoadout({ ...loadout, hr: bundle.heroIdx, ws: bundle.weaponSkinIdx });
    showShopToast(res.message);
  };

  const handleSpinMysteryShop = () => {
    if (spinningMystery || mysteryState.discountPct !== null) return;
    onUiClick();
    setSpinningMystery(true);
    const values = [65, 75, 80, 85, 90, 75, 85, 90];
    let step = 0;
    if (mysteryTimerRef.current !== null) window.clearInterval(mysteryTimerRef.current);
    mysteryTimerRef.current = window.setInterval(() => {
      setMysteryRollPreview(values[step % values.length]);
      step++;
      if (step >= 18) {
        if (mysteryTimerRef.current !== null) {
          window.clearInterval(mysteryTimerRef.current);
          mysteryTimerRef.current = null;
        }
        const finalPct = rollMysteryDiscount();
        const next: MysteryShopState = { ...mysteryState, discountPct: finalPct };
        setMysteryRollPreview(finalPct);
        setMysteryState(next);
        saveMysteryShopState(next);
        setSpinningMystery(false);
        showShopToast(`Você tirou ${finalPct}% OFF na Loja Misteriosa de hoje!`);
      }
    }, 70);
  };

  const handleShardExchange = (key: string, shardCost: number) => {
    onUiClick();
    if (inventory.own.includes(key)) {
      handleEquipKey(key);
      return;
    }
    if (walletExtras.shards < shardCost) {
      showShopToast(`Estilhaços insuficientes (${walletExtras.shards}/${shardCost}). Gire no Sorte Royale para ganhar mais!`);
      return;
    }
    const res = onShopTransaction({
      unlockKeys: [key],
      label: `${itemDisplayName(key)} trocado por ${shardCost} Estilhaços!`,
    });
    if (!res.ok) {
      showShopToast(res.message);
      return;
    }
    const nextExtras: ShopWalletExtras = {
      ...walletExtras,
      shards: walletExtras.shards - shardCost,
    };
    setWalletExtras(nextExtras);
    saveShopWalletExtras(nextExtras);
    handleEquipKey(key);
  };

  const handleSendGift = (key: string) => {
    onUiClick();
    const targetName =
      friends.find((f) => f.id === giftFriendId)?.nick || giftFriendCustomName.trim() || 'Amigo do Squad';
    const baseEntry = SHOP_CATALOG[key];
    const cost = baseEntry?.[1] === 'd' ? baseEntry[0] : 90;
    const res = onShopTransaction({
      costDiamonds: cost,
      rewardXp: 120,
      label: `Presente "${itemDisplayName(key)}" enviado para ${targetName}! (+120 XP)`,
    });
    if (!res.ok) {
      showShopToast(res.message);
      return;
    }
    const nextExtras: ShopWalletExtras = {
      ...walletExtras,
      shards: walletExtras.shards + 10,
      giftedHistory: [
        {
          friendName: targetName,
          itemLabel: itemDisplayName(key),
          sentAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        },
        ...walletExtras.giftedHistory,
      ].slice(0, 12),
    };
    setWalletExtras(nextExtras);
    saveShopWalletExtras(nextExtras);
    showShopToast(`${res.message} · +10 Estilhaços bônus!`);
  };

  const selectedMeta = describeShopItemMeta(selectedKey);
  const selectedRarity = selectedBundle ? RARITY_META[selectedBundle.rarity] : getItemRarity(selectedKey);
  const selectedVisual = selectedBundle
    ? getShopItemVisual(undefined, 'bundle', selectedBundle.heroIdx)
    : getShopItemVisual(selectedKey);
  const selectedWeaponAttrs =
    typeof selectedMeta.weaponSkinIdx === 'number' ? getWeaponSkinAttributes(selectedMeta.weaponSkinIdx) : [];
  const selectedSkinObj =
    typeof selectedMeta.weaponSkinIdx === 'number' ? WEAPON_SKINS[selectedMeta.weaponSkinIdx] : null;
  const selectedOwned = selectedBundle
    ? selectedBundle.itemKeys.every((k) => inventory.own.includes(k))
    : inventory.own.includes(selectedKey);

  const heroKeys = useMemo(
    () => HEROES.map((_, idx) => `hr${idx + 1}`).filter((k) => Boolean(SHOP_CATALOG[k]) || k === 'hr1'),
    [],
  );

  const weaponKeys = useMemo(
    () => WEAPON_SKINS.map((_, idx) => `ws${idx}`).filter((k) => Boolean(SHOP_CATALOG[k])),
    [],
  );

  const collectionKeys = useMemo(() => {
    if (collectionSub === 'parachutes') {
      return PARACHUTE_SKINS.map((_, idx) => `ps${idx}`).filter((k) => Boolean(SHOP_CATALOG[k]));
    }
    if (collectionSub === 'banners') {
      return BANNERS.map((_, idx) => `bn${idx}`).filter((k) => Boolean(SHOP_CATALOG[k]));
    }
    if (collectionSub === 'avatars') {
      return PROFILE_AVATARS.map((_, idx) => `av${idx}`).filter((k) => Boolean(SHOP_CATALOG[k]));
    }
    return EMOTES.map((_, idx) => `em${idx + 1}`).filter((k) => Boolean(SHOP_CATALOG[k]));
  }, [collectionSub]);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-2.5 sm:p-4 select-none">
      {/* Top Bar: Shop Title + Wallet + Shards/Coupons + Close */}
      <header className="pointer-events-auto flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#09101d]/92 border border-white/14 shadow-2xl">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShopItemThumb
            src={SHOP_ART.lobbyShop}
            alt="Loja Oficial Mini Hero Pro"
            className="w-9 h-9 rounded-lg border border-amber-400/70 shadow-lg"
          />
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-black tracking-wider text-white truncate">
              LOJA OFICIAL · MINI HERO PRO
            </h2>
            <p className="text-[10px] text-amber-300/90 font-semibold hidden sm:block">
              Palco 3D Interativo · Prove no Herói antes de comprar
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap justify-end">
          <div
            className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-950/75 border border-purple-400/40 text-[11px] font-mono-num font-bold text-purple-200"
            title="Estilhaços Míticos"
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-300" />
            <span>{walletExtras.shards} Estilhaços</span>
          </div>
          <div
            className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-950/70 border border-emerald-400/35 text-[11px] font-mono-num font-bold text-emerald-200"
            title="Cupons de Desconto"
          >
            <Ticket className="w-3.5 h-3.5 text-emerald-300" />
            <span>{walletExtras.coupons50 + walletExtras.coupons100} Cupons</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/90 border border-white/12 text-xs font-mono-num font-bold">
            <Coins className="w-3.5 h-3.5 text-amber-300" />
            <span className="text-amber-200">{inventory.g.toLocaleString('pt-BR')}</span>
            <span className="text-white/20 mx-0.5">|</span>
            <Diamond className="w-3.5 h-3.5 text-sky-300" />
            <span className="text-sky-200">{inventory.d.toLocaleString('pt-BR')}</span>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onOpenRecharge();
              }}
              className="ml-1 px-1.5 py-0.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-[10px] font-black cursor-pointer"
              title="Recarregar Diamantes"
            >
              +
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              onUiClick();
              onClose();
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-bold text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Voltar</span>
          </button>
        </div>
      </header>

      {toast && (
        <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-black tracking-wide shadow-2xl border border-amber-200">
          {toast}
        </div>
      )}

      {/* Split-Screen Body: Left Categories with Images | Center 3D Stage | Right Visual Catalog */}
      <div className="flex-1 min-h-0 flex items-stretch justify-between gap-2.5 py-2.5 overflow-hidden">
        {/* Left Vertical Category Rail with Thumbnails */}
        <aside className="pointer-events-auto w-[132px] sm:w-[178px] shrink-0 rounded-xl bg-[#09101d]/92 border border-white/12 p-2 flex flex-col gap-1 overflow-y-auto game-scroll shadow-xl">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onUiClick();
                  setCategory(cat.id);
                  if (cat.id === 'weapons') {
                    previewItem3D(weaponKeys[0] || 'ws16');
                  } else if (cat.id === 'heroes') {
                    previewItem3D(heroKeys[1] || 'hr4');
                  } else if (cat.id === 'bundles') {
                    previewBundle3D(FF2026_BUNDLES[0]);
                  }
                }}
                className={`w-full pl-1.5 pr-2 py-1.5 rounded-lg border text-left flex items-center justify-between gap-1.5 text-[11px] sm:text-xs font-display font-bold tracking-wide transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-amber-500/30 to-orange-500/15 border-amber-400 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.2)]'
                    : 'bg-slate-950/60 border-white/8 text-slate-300 hover:bg-slate-900/90 hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <ShopItemThumb
                    src={cat.img}
                    alt={cat.label}
                    className="w-6 h-6 rounded border border-white/15"
                  />
                  <span className="truncate">{cat.label}</span>
                </div>
                {cat.badge && (
                  <span
                    className={`px-1 py-0.5 rounded text-[8px] font-mono-num font-black shrink-0 ${
                      cat.id === 'mystery'
                        ? 'bg-rose-500/30 text-rose-200 border border-rose-400/50'
                        : 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                    }`}
                  >
                    {cat.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="mt-auto pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onOpenSorteRoyale();
              }}
              className="w-full p-1.5 rounded-lg bg-gradient-to-r from-amber-500/25 to-rose-500/25 border border-amber-400/60 hover:border-amber-300 text-amber-200 text-[11px] font-display font-extrabold tracking-wider flex items-center gap-2 cursor-pointer"
            >
              <ShopItemThumb
                src={SHOP_ART.lobbySorteRoyale}
                alt="Sorte Royale"
                className="w-7 h-7 rounded-md border border-amber-300/60"
              />
              <span className="flex items-center gap-1 truncate">
                <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                SORTE ROYALE
              </span>
            </button>
          </div>
        </aside>

        {/* Center Unobstructed 3D Interactive Stage */}
        <div className="pointer-events-none flex-1 min-w-0 hidden md:flex flex-col justify-between items-center py-1 px-2">
          {/* Top Stage Controls */}
          <div className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#09101d]/86 border border-white/14 shadow-lg">
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onRotateLobbyHero?.(-0.55);
              }}
              className="w-7 h-7 rounded-md bg-slate-900 hover:bg-slate-800 text-sky-300 flex items-center justify-center cursor-pointer"
              title="Girar 3D para esquerda"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onRotateLobbyHero?.(0.55);
              }}
              className="w-7 h-7 rounded-md bg-slate-900 hover:bg-slate-800 text-sky-300 flex items-center justify-center cursor-pointer"
              title="Girar 3D para direita"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onAdjustLobbyZoom?.(-0.35);
              }}
              className="w-7 h-7 rounded-md bg-slate-900 hover:bg-slate-800 text-amber-300 flex items-center justify-center cursor-pointer"
              title="Zoom +"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onAdjustLobbyZoom?.(0.35);
              }}
              className="w-7 h-7 rounded-md bg-slate-900 hover:bg-slate-800 text-amber-300 flex items-center justify-center cursor-pointer"
              title="Zoom -"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-white/15 mx-0.5" />
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onCameraModeChange?.('armory_hero');
              }}
              className="px-2 py-1 rounded-md bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-[10px] font-bold text-sky-200 cursor-pointer"
            >
              Provar no Herói
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onCameraModeChange?.('armory_weapon');
              }}
              className="px-2 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[10px] font-bold text-amber-200 cursor-pointer"
            >
              Focar Arma 3D
            </button>
          </div>

          {/* Bottom Stage Inspector Strip with Thumbnail */}
          <div className="pointer-events-auto w-full max-w-md rounded-xl bg-[#09101d]/92 border border-white/15 px-3.5 py-2.5 shadow-2xl space-y-2">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShopItemThumb
                  src={selectedVisual.image}
                  alt={selectedVisual.alt}
                  filter={selectedVisual.filter}
                  className={`w-12 h-12 rounded-lg border ${selectedRarity.border}`}
                  imgClassName="w-full h-full object-cover object-top"
                />
                <div className="min-w-0">
                  <span
                    className={`inline-block text-[9px] font-black tracking-wider uppercase ${selectedRarity.text}`}
                  >
                    {selectedRarity.label}
                  </span>
                  <h3 className="font-display text-sm font-black text-white truncate">
                    {selectedBundle ? selectedBundle.name : selectedMeta.name}
                  </h3>
                  <p className="text-[11px] text-slate-300 truncate">
                    {selectedBundle ? selectedBundle.tagline : selectedMeta.subtitle}
                  </p>
                </div>
              </div>
              {selectedOwned && (
                <span className="px-2 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-black text-emerald-200 shrink-0">
                  NO COFRE
                </span>
              )}
            </div>

            {selectedWeaponAttrs.length > 0 && (
              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/10">
                {selectedWeaponAttrs.map((attr) => (
                  <div key={attr.label}>
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="text-slate-300">{attr.label}</span>
                      <span className="text-emerald-300 font-mono-num">{attr.delta}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden mt-0.5">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${attr.value}%`, backgroundColor: selectedRarity.barColor }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedSkinObj?.isEvo && typeof selectedMeta.weaponSkinIdx === 'number' && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                <span className="text-[10px] font-bold text-amber-300 uppercase">Prévia Evo HDR</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5, 6, 7].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setEvoPreviewLvl(lvl);
                        onPreviewEvoWeapon?.(selectedMeta.weaponSkinIdx!, lvl);
                      }}
                      className={`w-5 h-5 rounded text-[10px] font-mono-num font-black cursor-pointer ${
                        evoPreviewLvl === lvl
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Catalog & Checkout Drawer */}
        <section className="pointer-events-auto flex-1 md:flex-none md:w-[385px] lg:w-[430px] rounded-xl bg-[#09101d]/94 border border-white/14 flex flex-col overflow-hidden shadow-2xl">
          {/* Coupon Selector Strip */}
          <div className="px-3 py-2 border-b border-white/10 bg-slate-950/75 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
              <Tag className="w-3.5 h-3.5 text-amber-400" />
              <span>Cupom de Desconto:</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setActiveCoupon(activeCoupon === 50 ? 0 : walletExtras.coupons50 > 0 ? 50 : 0);
                }}
                disabled={walletExtras.coupons50 <= 0}
                className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer disabled:opacity-40 ${
                  activeCoupon === 50
                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-200'
                    : 'bg-slate-900 border-white/12 text-slate-300'
                }`}
              >
                -50 Dimas ({walletExtras.coupons50})
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setActiveCoupon(activeCoupon === 100 ? 0 : walletExtras.coupons100 > 0 ? 100 : 0);
                }}
                disabled={walletExtras.coupons100 <= 0}
                className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer disabled:opacity-40 ${
                  activeCoupon === 100
                    ? 'bg-amber-500/30 border-amber-400 text-amber-200'
                    : 'bg-slate-900 border-white/12 text-slate-300'
                }`}
              >
                -100 Dimas ({walletExtras.coupons100})
              </button>
            </div>
          </div>

          {/* Scrollable Catalog Content */}
          <div className="flex-1 min-h-0 overflow-y-auto game-scroll p-3 space-y-3">
            {/* NOVIDADES */}
            {category === 'featured' && (
              <>
                <div className="relative rounded-xl overflow-hidden border border-amber-400/65 bg-slate-950">
                  <img
                    src={SHOP_ART.mysteryBanner}
                    alt="Destaque Loja Misteriosa"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#070b14] via-[#070b14]/75 to-[#070b14]/35" />
                  <div className="relative p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                        DESTAQUE TEMPORADA 2026
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[9px] font-black">
                        ATÉ 90% OFF
                      </span>
                    </div>
                    <h3 className="font-display text-base font-black text-white">Loja Misteriosa Aberta!</h3>
                    <p className="text-xs text-slate-200">
                      Gire a roleta de desconto pessoal para liberar Heróis 3D e Skins Evo HDR com até 90% de desconto.
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onUiClick();
                          setCategory('mystery');
                        }}
                        className="flex-1 py-2 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-display text-xs font-black tracking-wider cursor-pointer"
                      >
                        ABRIR LOJA MISTERIOSA
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUiClick();
                          setCategory('bundles');
                          previewBundle3D(FF2026_BUNDLES[0]);
                        }}
                        className="px-3 py-2 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-white/25 text-xs font-bold text-white cursor-pointer"
                      >
                        Pacotes
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-display font-black uppercase tracking-wider text-amber-300">
                    Pacotes Combo em Alta
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      setCategory('bundles');
                    }}
                    className="text-[11px] font-bold text-sky-300 hover:underline cursor-pointer"
                  >
                    Ver todos
                  </button>
                </div>

                <div className="space-y-2.5">
                  {FF2026_BUNDLES.slice(0, 3).map((b) => {
                    const rarity = RARITY_META[b.rarity];
                    const ownedAll = b.itemKeys.every((k) => inventory.own.includes(k));
                    const savePct = Math.round(((b.originalDiamonds - b.bundleDiamonds) / b.originalDiamonds) * 100);
                    const heroVis = getShopItemVisual(`hr${b.heroIdx}`);
                    const wpnVis = getShopItemVisual(`ws${b.weaponSkinIdx}`);
                    return (
                      <div
                        key={b.id}
                        onClick={() => previewBundle3D(b)}
                        className={`rounded-xl p-2.5 border transition-all cursor-pointer ${rarity.border} ${rarity.bg} hover:brightness-110`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="relative shrink-0">
                            <ShopItemThumb
                              src={heroVis.image}
                              alt={b.name}
                              className="w-16 h-16 rounded-lg border border-white/20"
                              imgClassName="w-full h-full object-cover object-top"
                            />
                            <ShopItemThumb
                              src={wpnVis.image}
                              alt="Arma do Pacote"
                              filter={wpnVis.filter}
                              className="w-7 h-7 rounded-md border border-amber-300/80 absolute -bottom-1 -right-1 shadow-md"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className={`text-[9px] font-black uppercase ${rarity.text}`}>{rarity.label}</span>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[10px] font-black shrink-0">
                                -{savePct}%
                              </span>
                            </div>
                            <div className="font-display text-sm font-black text-white truncate">{b.name}</div>
                            <div className="text-[11px] text-slate-300 line-clamp-1">{b.tagline}</div>
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-mono-num">
                                <span className="line-through text-slate-400 text-[11px]">{b.originalDiamonds}</span>
                                <span className="text-sky-300 font-black">{b.bundleDiamonds} Dimas</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleBuyBundle(b);
                                }}
                                className="px-3 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black cursor-pointer"
                              >
                                {ownedAll ? 'Equipar Kit' : 'Comprar Kit'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* OFERTA DIÁRIA */}
            {category === 'daily' && (
              <>
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-400/40">
                  <div className="flex items-center gap-1.5 text-xs font-black text-amber-200">
                    <Clock className="w-4 h-4 text-amber-300" />
                    <span>Renova em {countdown}</span>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-300">Até 50% OFF</span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {dailyDeals.map((deal) => {
                    const meta = describeShopItemMeta(deal.key);
                    const rarity = getItemRarity(deal.key);
                    const vis = getShopItemVisual(deal.key);
                    const owned = inventory.own.includes(deal.key);
                    return (
                      <div
                        key={deal.key}
                        onClick={() => previewItem3D(deal.key)}
                        className={`rounded-xl p-2.5 border cursor-pointer transition-all flex items-center gap-2.5 ${rarity.border} ${rarity.bg} ${
                          selectedKey === deal.key ? 'ring-2 ring-amber-300' : ''
                        }`}
                      >
                        <ShopItemThumb
                          src={vis.image}
                          alt={vis.alt}
                          filter={vis.filter}
                          className="w-16 h-16 rounded-lg border border-white/15"
                          imgClassName="w-full h-full object-cover object-top"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`text-[9px] font-black ${rarity.text}`}>{rarity.label}</span>
                              <span className="text-[9px] text-slate-400 truncate">· {meta.categoryLabel}</span>
                            </div>
                            <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-black shrink-0">
                              -{deal.discountPct}%
                            </span>
                          </div>
                          <div className="font-display text-sm font-bold text-white truncate">{meta.name}</div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <div className="text-xs font-mono-num">
                              <span className="line-through text-slate-400 mr-1.5">{deal.originalPrice}</span>
                              <span className={deal.currency === 'd' ? 'text-sky-300 font-black' : 'text-amber-300 font-black'}>
                                {deal.salePrice} {deal.currency === 'd' ? 'Dimas' : 'Ouro'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleBuyCatalogKey(deal.key, deal.salePrice, deal.currency);
                              }}
                              className={`px-3 py-1 rounded-md text-[11px] font-black cursor-pointer ${
                                owned ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50' : 'bg-amber-400 text-slate-950'
                              }`}
                            >
                              {owned ? 'Equipar' : 'Comprar'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* LOJA MISTERIOSA (UP TO 90% OFF) */}
            {category === 'mystery' && (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden border border-rose-400/60 bg-slate-950 text-center">
                  <img
                    src={SHOP_ART.mysteryBanner}
                    alt="Loja Misteriosa"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover opacity-55"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-[#1a0614]/80 via-[#0e0717]/82 to-[#090d18]/95" />
                  <div className="relative p-4 space-y-2.5">
                    <div className="text-[10px] font-black uppercase tracking-[0.18em] text-rose-300">
                      LOJA MISTERIOSA · DESCONTO PESSOAL
                    </div>
                    {mysteryState.discountPct === null ? (
                      <>
                        <div className="font-mono-num text-4xl font-black text-amber-300 drop-shadow">
                          {spinningMystery ? `${mysteryRollPreview}% OFF` : '? % OFF'}
                        </div>
                        <p className="text-xs text-slate-200">
                          Gire a roleta gratuita de hoje e descubra seu desconto exclusivo de até 90%.
                        </p>
                        <button
                          type="button"
                          onClick={handleSpinMysteryShop}
                          disabled={spinningMystery}
                          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 text-slate-950 font-display text-sm font-black tracking-wider cursor-pointer disabled:opacity-70"
                        >
                          {spinningMystery ? 'GIRANDO ROLETA...' : 'GIRAR DESCONTO GRÁTIS!'}
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="font-mono-num text-3xl font-black text-emerald-300">
                          {mysteryState.discountPct}% OFF DESBLOQUEADO!
                        </div>
                        <p className="text-[11px] text-slate-300">
                          Válido hoje ({countdown}) em todos os itens VIP abaixo.
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {mysteryState.discountPct !== null && (
                  <div className="grid grid-cols-1 gap-2">
                    {MYSTERY_SHOP_ITEMS.map((key) => {
                      const entry = SHOP_CATALOG[key];
                      const baseCost = entry?.[0] ?? 180;
                      const cur = entry?.[1] ?? 'd';
                      const salePrice = Math.max(5, Math.round((baseCost * (100 - mysteryState.discountPct!)) / 100));
                      const meta = describeShopItemMeta(key);
                      const rarity = getItemRarity(key);
                      const vis = getShopItemVisual(key);
                      const owned = inventory.own.includes(key);
                      return (
                        <div
                          key={key}
                          onClick={() => previewItem3D(key)}
                          className={`rounded-xl p-2.5 border cursor-pointer flex items-center gap-2.5 ${rarity.border} ${rarity.bg} ${
                            selectedKey === key ? 'ring-2 ring-rose-300' : ''
                          }`}
                        >
                          <ShopItemThumb
                            src={vis.image}
                            alt={vis.alt}
                            filter={vis.filter}
                            className="w-16 h-16 rounded-lg border border-white/15"
                            imgClassName="w-full h-full object-cover object-top"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className={`text-[9px] font-black ${rarity.text}`}>{rarity.label}</span>
                              <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-black">
                                -{mysteryState.discountPct}%
                              </span>
                            </div>
                            <div className="font-display text-sm font-bold text-white truncate">{meta.name}</div>
                            <div className="mt-1.5 flex items-center justify-between">
                              <div className="text-xs font-mono-num">
                                <span className="line-through text-slate-400 mr-1.5">{baseCost}</span>
                                <span className="text-emerald-300 font-black">
                                  {salePrice} {cur === 'd' ? 'Dimas' : 'Ouro'}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleBuyCatalogKey(key, salePrice, cur, true);
                                }}
                                className={`px-3 py-1 rounded-md text-[11px] font-black cursor-pointer ${
                                  owned ? 'bg-emerald-500/25 text-emerald-200' : 'bg-rose-500 hover:bg-rose-400 text-white'
                                }`}
                              >
                                {owned ? 'Equipar' : 'Resgatar'}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* PACOTES COMBO */}
            {category === 'bundles' && (
              <div className="space-y-2.5">
                {FF2026_BUNDLES.map((b) => {
                  const rarity = RARITY_META[b.rarity];
                  const ownedAll = b.itemKeys.every((k) => inventory.own.includes(k));
                  const savePct = Math.round(((b.originalDiamonds - b.bundleDiamonds) / b.originalDiamonds) * 100);
                  const heroVis = getShopItemVisual(`hr${b.heroIdx}`);
                  const wpnVis = getShopItemVisual(`ws${b.weaponSkinIdx}`);
                  return (
                    <div
                      key={b.id}
                      onClick={() => previewBundle3D(b)}
                      className={`rounded-xl p-3 border cursor-pointer transition-all ${rarity.border} ${rarity.bg} ${
                        selectedBundle?.id === b.id ? 'ring-2 ring-amber-300' : ''
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="relative shrink-0">
                          <ShopItemThumb
                            src={heroVis.image}
                            alt={b.name}
                            className="w-16 h-16 rounded-lg border border-white/20"
                            imgClassName="w-full h-full object-cover object-top"
                          />
                          <ShopItemThumb
                            src={wpnVis.image}
                            alt="Skin do Pacote"
                            filter={wpnVis.filter}
                            className="w-7 h-7 rounded-md border border-amber-300/80 absolute -bottom-1 -right-1 shadow-md"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Package className="w-3.5 h-3.5 text-amber-300" />
                              <span className={`text-[9px] font-black ${rarity.text}`}>{rarity.label}</span>
                            </div>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[10px] font-black shrink-0">
                              -{savePct}%
                            </span>
                          </div>
                          <div className="font-display text-sm font-black text-white mt-0.5 truncate">{b.name}</div>
                          <div className="text-[11px] text-slate-300 line-clamp-2">{b.tagline}</div>
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {b.itemKeys.map((k) => {
                          const kv = getShopItemVisual(k);
                          return (
                            <span
                              key={k}
                              className={`pl-1 pr-1.5 py-0.5 rounded text-[9px] font-semibold border flex items-center gap-1 ${
                                inventory.own.includes(k)
                                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                                  : 'bg-slate-950/70 border-white/10 text-slate-300'
                              }`}
                            >
                              <ShopItemThumb
                                src={kv.image}
                                alt={kv.alt}
                                filter={kv.filter}
                                className="w-4 h-4 rounded-sm"
                              />
                              <span>{itemDisplayName(k)}</span>
                            </span>
                          );
                        })}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="text-xs font-mono-num">
                          <span className="line-through text-slate-400 mr-1.5">{b.originalDiamonds}</span>
                          <span className="text-sky-300 font-black">{b.bundleDiamonds} Dimas</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleBuyBundle(b);
                          }}
                          className="px-3 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black cursor-pointer"
                        >
                          {ownedAll ? 'Equipar Kit' : 'Comprar Combo'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* PERSONAGENS 3D — WITH REAL HERO PORTRAITS */}
            {category === 'heroes' && (
              <div className="grid grid-cols-2 gap-2.5">
                {heroKeys.map((key) => {
                  const meta = describeShopItemMeta(key);
                  const rarity = getItemRarity(key);
                  const vis = getShopItemVisual(key);
                  const price = SHOP_CATALOG[key];
                  const owned = inventory.own.includes(key) || key === 'hr1';
                  const equipped = loadout.hr === meta.heroIdx;
                  return (
                    <div
                      key={key}
                      onClick={() => previewItem3D(key)}
                      className={`group rounded-xl overflow-hidden border cursor-pointer transition-all flex flex-col justify-between ${rarity.border} ${rarity.bg} ${
                        selectedKey === key ? 'ring-2 ring-amber-300' : ''
                      }`}
                    >
                      <div className="relative aspect-[4/3] bg-slate-950 overflow-hidden">
                        <ShopItemThumb
                          src={vis.image}
                          alt={meta.name}
                          className="w-full h-full rounded-none"
                          imgClassName="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-200"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#070d18] via-transparent to-black/30" />
                        <span className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 text-[8px] font-black ${rarity.text}`}>
                          {rarity.label}
                        </span>
                        {equipped && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <div className="p-2 flex flex-col justify-between gap-2 flex-1">
                        <div>
                          <div className="font-display text-xs font-black text-white truncate">{meta.name}</div>
                          <div className="text-[10px] text-slate-300 line-clamp-1">{meta.subtitle}</div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleBuyCatalogKey(key);
                          }}
                          className={`w-full py-1 rounded-md text-[10px] font-black cursor-pointer ${
                            equipped
                              ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200'
                              : owned
                                ? 'bg-sky-500/25 border border-sky-400/50 text-sky-200'
                                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          }`}
                        >
                          {equipped
                            ? 'Equipado'
                            : owned
                              ? 'Equipar'
                              : `${price?.[0] ?? 150} ${price?.[1] === 'd' ? 'Dimas' : 'Ouro'}`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ARSENAL EVO & SKINS — WITH WEAPON IMAGES */}
            {category === 'weapons' && (
              <div className="space-y-2">
                {weaponKeys.map((key) => {
                  const meta = describeShopItemMeta(key);
                  const rarity = getItemRarity(key);
                  const vis = getShopItemVisual(key);
                  const price = SHOP_CATALOG[key];
                  const owned = inventory.own.includes(key);
                  const equipped = loadout.ws === meta.weaponSkinIdx;
                  const attrs =
                    typeof meta.weaponSkinIdx === 'number' ? getWeaponSkinAttributes(meta.weaponSkinIdx) : [];
                  return (
                    <div
                      key={key}
                      onClick={() => previewItem3D(key)}
                      className={`rounded-xl p-2 border cursor-pointer transition-all flex items-center gap-2.5 ${rarity.border} ${rarity.bg} ${
                        selectedKey === key ? 'ring-2 ring-amber-300' : ''
                      }`}
                    >
                      <ShopItemThumb
                        src={vis.image}
                        alt={meta.name}
                        filter={vis.filter}
                        className="w-16 h-14 rounded-lg border border-white/15"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className={`text-[9px] font-black ${rarity.text}`}>{rarity.label}</span>
                            <div className="font-display text-xs font-black text-white truncate">{meta.name}</div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBuyCatalogKey(key);
                            }}
                            className={`px-2.5 py-1 rounded-md text-[10px] font-black shrink-0 cursor-pointer ${
                              equipped
                                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                                : owned
                                  ? 'bg-sky-500/25 text-sky-200 border border-sky-400/50'
                                  : 'bg-amber-400 text-slate-950'
                            }`}
                          >
                            {equipped
                              ? 'Equipada'
                              : owned
                                ? 'Equipar'
                                : `${price?.[0] ?? 120} ${price?.[1] === 'd' ? 'Dimas' : 'Ouro'}`}
                          </button>
                        </div>
                        {attrs.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {attrs.map((a) => (
                              <span
                                key={a.label}
                                className="px-1.5 py-0.5 rounded bg-slate-950/70 border border-white/10 text-[9px] font-bold text-emerald-300"
                              >
                                {a.label} {a.delta}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* COLEÇÃO — PARAQUEDAS, BANNERS, AVATARES, EMOTES WITH IMAGES */}
            {category === 'collection' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ['parachutes', 'Paraquedas'],
                      ['banners', 'Banners'],
                      ['avatars', 'Avatares'],
                      ['emotes', 'Emotes'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setCollectionSub(id);
                      }}
                      className={`py-1.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                        collectionSub === id
                          ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                          : 'bg-slate-950 border-white/10 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {collectionKeys.map((key) => {
                    const meta = describeShopItemMeta(key);
                    const rarity = getItemRarity(key);
                    const vis = getShopItemVisual(key);
                    const price = SHOP_CATALOG[key];
                    const owned = inventory.own.includes(key);
                    return (
                      <div
                        key={key}
                        onClick={() => previewItem3D(key)}
                        className={`group rounded-xl overflow-hidden border cursor-pointer flex flex-col justify-between ${rarity.border} ${rarity.bg} ${
                          selectedKey === key ? 'ring-2 ring-sky-300' : ''
                        }`}
                      >
                        <div className="relative aspect-[4/3] bg-slate-950 overflow-hidden">
                          <ShopItemThumb
                            src={vis.image}
                            alt={meta.name}
                            filter={vis.filter}
                            className="w-full h-full rounded-none"
                            imgClassName="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-200"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#070d18] via-transparent to-black/30" />
                          <span className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 text-[8px] font-black ${rarity.text}`}>
                            {rarity.label}
                          </span>
                        </div>
                        <div className="p-2 flex flex-col gap-2">
                          <div className="font-display text-xs font-bold text-white truncate">{meta.name}</div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBuyCatalogKey(key);
                            }}
                            className={`w-full py-1 rounded-md text-[10px] font-black cursor-pointer ${
                              owned ? 'bg-emerald-500/25 text-emerald-200' : 'bg-amber-400 text-slate-950'
                            }`}
                          >
                            {owned ? 'Equipar' : `${price?.[0] ?? 50} ${price?.[1] === 'd' ? 'Dimas' : 'Ouro'}`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TROCA POR ESTILHAÇOS — WITH IMAGES */}
            {category === 'shards' && (
              <div className="space-y-2.5">
                <div className="rounded-xl p-3 bg-purple-950/60 border border-purple-400/50 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ShopItemThumb
                      src={SHOP_ART.shardsVault}
                      alt="Estilhaços Míticos"
                      className="w-11 h-11 rounded-lg border border-purple-300/60"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-black text-purple-200">Seus Estilhaços Míticos</div>
                      <div className="text-[11px] text-slate-300">Ganhe no Sorte Royale ou enviando presentes</div>
                    </div>
                  </div>
                  <div className="font-mono-num text-xl font-black text-purple-200 shrink-0">{walletExtras.shards}</div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {SHARD_EXCHANGE_CATALOG.map((item) => {
                    const meta = describeShopItemMeta(item.key);
                    const rarity = RARITY_META[item.rarity];
                    const vis = getShopItemVisual(item.key);
                    const owned = inventory.own.includes(item.key);
                    return (
                      <div
                        key={item.key}
                        onClick={() => previewItem3D(item.key)}
                        className={`group rounded-xl overflow-hidden border cursor-pointer flex flex-col justify-between ${rarity.border} ${rarity.bg}`}
                      >
                        <div className="relative aspect-[4/3] bg-slate-950 overflow-hidden">
                          <ShopItemThumb
                            src={vis.image}
                            alt={meta.name}
                            filter={vis.filter}
                            className="w-full h-full rounded-none"
                            imgClassName="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-200"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#070d18] via-transparent to-black/30" />
                          <span className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 text-[8px] font-black ${rarity.text}`}>
                            {rarity.label}
                          </span>
                        </div>
                        <div className="p-2 flex flex-col gap-2">
                          <div className="font-display text-xs font-bold text-white truncate">{meta.name}</div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleShardExchange(item.key, item.shardCost);
                            }}
                            className={`w-full py-1 rounded-md text-[10px] font-black cursor-pointer ${
                              owned
                                ? 'bg-emerald-500/25 text-emerald-200'
                                : 'bg-purple-400 hover:bg-purple-300 text-slate-950'
                            }`}
                          >
                            {owned ? 'Equipar' : `${item.shardCost} Estilhaços`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ENVIAR PRESENTE — WITH ITEM IMAGES */}
            {category === 'gifts' && (
              <div className="space-y-3">
                <div className="rounded-xl p-3 bg-slate-950/90 border border-pink-400/40 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-pink-300">
                    <Gift className="w-4 h-4" />
                    <span>Enviar Presente para Amigo (+120 XP &amp; +10 Estilhaços)</span>
                  </div>
                  {friends.length > 0 ? (
                    <select
                      value={giftFriendId}
                      onChange={(e) => setGiftFriendId(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-white"
                    >
                      {friends.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.nick} ({f.status === 'online' ? 'Online' : f.status === 'ingame' ? 'Em Partida' : 'Offline'})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={giftFriendCustomName}
                      onChange={(e) => setGiftFriendCustomName(e.target.value)}
                      placeholder="Nick do amigo no esquadrão"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-white"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {['hr4', 'hr1', 'hr20', 'ws16', 'ws18', 'em1', 'ps8'].map((key) => {
                    const meta = describeShopItemMeta(key);
                    const rarity = getItemRarity(key);
                    const vis = getShopItemVisual(key);
                    const price = SHOP_CATALOG[key]?.[1] === 'd' ? SHOP_CATALOG[key][0] : 90;
                    return (
                      <div
                        key={key}
                        onClick={() => previewItem3D(key)}
                        className={`rounded-xl p-2 border cursor-pointer flex items-center justify-between gap-2.5 ${rarity.border} ${rarity.bg}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ShopItemThumb
                            src={vis.image}
                            alt={meta.name}
                            filter={vis.filter}
                            className="w-12 h-12 rounded-lg border border-white/15"
                            imgClassName="w-full h-full object-cover object-top"
                          />
                          <div className="min-w-0">
                            <span className={`text-[9px] font-black ${rarity.text}`}>{rarity.label}</span>
                            <div className="font-display text-xs font-bold text-white truncate">{meta.name}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSendGift(key);
                          }}
                          className="px-2.5 py-1.5 rounded-md bg-pink-500 hover:bg-pink-400 text-white text-[10px] font-black shrink-0 cursor-pointer"
                        >
                          Enviar · {price} Dimas
                        </button>
                      </div>
                    );
                  })}
                </div>

                {walletExtras.giftedHistory.length > 0 && (
                  <div className="rounded-lg p-2.5 bg-slate-950/75 border border-white/10 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Últimos presentes enviados</div>
                    {walletExtras.giftedHistory.slice(0, 4).map((g, idx) => (
                      <div key={idx} className="text-[11px] text-slate-300 flex justify-between">
                        <span className="truncate">
                          {g.itemLabel} → <strong className="text-pink-300">{g.friendName}</strong>
                        </span>
                        <span className="text-slate-500 font-mono-num">{g.sentAt}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
