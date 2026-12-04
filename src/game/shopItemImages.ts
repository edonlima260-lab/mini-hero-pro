import shopMysteryBannerImg from '../assets/images/shop_mystery_banner_1796386336838.jpg';
import royaleOuroBannerImg from '../assets/images/royale_ouro_banner_1796386338976.jpg';
import royaleArmaEvoImg from '../assets/images/royale_arma_evo_1796386340322.jpg';
import royaleEscolhaWheelImg from '../assets/images/royale_escolha_wheel_1796386340892.jpg';
import shopParachutePackImg from '../assets/images/shop_parachute_pack_1796386341107.jpg';
import shopRewardsVaultImg from '../assets/images/shop_rewards_vault_1796386340844.jpg';

import dimasRoyaleFireBannerImg from '../assets/images/dimas_royale_fire_weapon_banner_1796096890628.jpg';
import dimasRoyaleNextBannerImg from '../assets/images/dimas_royale_next_season_banner_1796096891985.jpg';
import dimasRoyaleLogoImg from '../assets/images/dimas_royale_weapon_logo_1796096891154.jpg';
import dropAk47Img from '../assets/images/drop_item_ak47_1794675884354.jpg';
import dropAwmImg from '../assets/images/drop_item_awm_1794675885860.jpg';
import dropM1887Img from '../assets/images/drop_item_m1887_1794675885102.jpg';
import dropArmorImg from '../assets/images/drop_item_armor_1794675886666.jpg';
import dropDroneImg from '../assets/images/drop_item_drone_1794675886463.jpg';
import loadscreenArsenalImg from '../assets/images/loadscreen_realistic_arsenal_1794673575133.jpg';
import loadscreenIslandDropImg from '../assets/images/loadscreen_island_drop_1794673141719.jpg';
import loadscreenBatjetDropImg from '../assets/images/loadscreen_batjet_drop_1794673573768.jpg';
import loadscreenAirdropImg from '../assets/images/loadscreen_airdrop_supply_1794673143054.jpg';
import loadscreenSquadImg from '../assets/images/loadscreen_squad_combat_1794673143371.jpg';
import storeEventLimitedImg from '../assets/images/store_event_limited_edition_1795875659708.jpg';
import storeEventHeroesWarImg from '../assets/images/store_event_heroes_war_1795875658966.jpg';
import storeEventTacticalPassImg from '../assets/images/store_event_tactical_pass_1795875660879.jpg';
import lobbyNewsTacticalPassImg from '../assets/images/lobby_news_tactical_pass_1795876485295.jpg';
import lobbyNewsNewOutfitsImg from '../assets/images/lobby_news_new_outfits_1795876484709.jpg';
import bannerDarkBatImg from '../assets/images/banner_dark_bat_1795099012012.jpg';
import bannerDragonImg from '../assets/images/banner_real_dragon_1795099013370.jpg';
import bannerFireImg from '../assets/images/banner_real_fire_1795099013681.jpg';
import bannerLightningImg from '../assets/images/banner_real_lightning_1795099013672.jpg';
import warBannerBarrageImg from '../assets/images/war_banner_barrage_1794925563421.jpg';
import warBannerChopperImg from '../assets/images/war_banner_chopper_1794925565683.jpg';
import warBannerSiegeImg from '../assets/images/war_banner_siege_1794925565691.jpg';
import warBannerSniperImg from '../assets/images/war_banner_sniper_1794925563306.jpg';
import warBannerTanksImg from '../assets/images/war_banner_tanks_1794925563963.jpg';
import attachSilencerImg from '../assets/images/attach_silencer_tactical_1796010056786.jpg';
import attachHoloImg from '../assets/images/attach_holo_red_1794925563411.jpg';
import attachMagImg from '../assets/images/attach_mag_drum_1794925566098.jpg';
import attachStockImg from '../assets/images/attach_stock_t3_1794925566178.jpg';

import { BANNERS, HEROES, PARACHUTE_SKINS, WEAPON_SKINS, itemDisplayName } from './constants';
import { EMOTES } from './emotes';
import { PROFILE_AVATARS, getHeroPortrait } from './heroPortraits';

export const SHOP_ART = {
  lobbyShop: storeEventLimitedImg,
  lobbyMystery: shopMysteryBannerImg,
  lobbySorteRoyale: royaleOuroBannerImg,
  lobbyVault: shopRewardsVaultImg,
  lobbyArmory: royaleArmaEvoImg,
  lobbyFriends: loadscreenSquadImg,
  lobbyEvents: storeEventHeroesWarImg,
  lobbyPass: storeEventTacticalPassImg,
  royaleOuro: royaleOuroBannerImg,
  royaleArma: royaleArmaEvoImg,
  royaleEscolha: royaleEscolhaWheelImg,
  royaleDimas: dimasRoyaleFireBannerImg,
  royaleDimasLogo: dimasRoyaleLogoImg,
  mysteryBanner: shopMysteryBannerImg,
  parachuteDefault: shopParachutePackImg,
  rewardsVault: shopRewardsVaultImg,
  dailyLogin: lobbyNewsTacticalPassImg,
  bundlesShowcase: lobbyNewsNewOutfitsImg,
  rechargeBanner: storeEventHeroesWarImg,
  shardsVault: shopRewardsVaultImg,
} as const;

const WEAPON_SKIN_GALLERY: string[] = [
  royaleArmaEvoImg,
  dimasRoyaleFireBannerImg,
  dimasRoyaleNextBannerImg,
  dropAk47Img,
  dropAwmImg,
  dropM1887Img,
  loadscreenArsenalImg,
  attachSilencerImg,
  attachHoloImg,
  attachMagImg,
  attachStockImg,
];

const WEAPON_SKIN_FILTERS: (string | undefined)[] = [
  undefined,
  'saturate(1.22) contrast(1.06)',
  'hue-rotate(18deg) saturate(1.2)',
  'hue-rotate(-16deg) contrast(1.08)',
  'hue-rotate(145deg) saturate(1.18)',
  'sepia(0.22) saturate(1.28)',
  'hue-rotate(220deg) saturate(1.2)',
];

const PARACHUTE_GALLERY: string[] = [
  shopParachutePackImg,
  loadscreenIslandDropImg,
  loadscreenBatjetDropImg,
  loadscreenAirdropImg,
];

const PARACHUTE_FILTERS: (string | undefined)[] = [
  undefined,
  'hue-rotate(24deg) saturate(1.18)',
  'hue-rotate(-28deg) saturate(1.24)',
  'hue-rotate(140deg) saturate(1.15)',
  'sepia(0.26) saturate(1.3)',
  'hue-rotate(250deg) saturate(1.22)',
];

const BANNER_GALLERY: string[] = [
  bannerFireImg,
  bannerDragonImg,
  bannerLightningImg,
  bannerDarkBatImg,
  warBannerBarrageImg,
  warBannerChopperImg,
  warBannerSiegeImg,
  warBannerSniperImg,
  warBannerTanksImg,
];

export interface ResolvedItemVisual {
  image: string;
  alt: string;
  filter?: string;
}

export function getShopItemVisual(
  key?: string,
  fallbackKind?: 'coins' | 'diamonds' | 'shards' | 'coupon' | 'bundle' | 'gear',
  heroIdxOverride?: number,
): ResolvedItemVisual {
  if (typeof heroIdxOverride === 'number' && heroIdxOverride >= 1) {
    const hero = HEROES[heroIdxOverride - 1];
    return {
      image: getHeroPortrait(heroIdxOverride - 1),
      alt: hero?.n || 'Operador 3D',
    };
  }

  if (key && key.length >= 3) {
    const prefix = key.slice(0, 2);
    const idx = Number(key.slice(2));
    const safeIdx = Number.isFinite(idx) && idx >= 0 ? idx : 0;

    if (prefix === 'hr') {
      const heroIndex = Math.max(0, safeIdx - 1);
      const hero = HEROES[heroIndex];
      return {
        image: getHeroPortrait(heroIndex),
        alt: hero?.n || itemDisplayName(key),
      };
    }

    if (prefix === 'av') {
      const av = PROFILE_AVATARS[safeIdx % PROFILE_AVATARS.length];
      return {
        image: av.image,
        alt: av.name,
        filter: av.filter,
      };
    }

    if (prefix === 'em') {
      const emote = EMOTES[Math.max(0, safeIdx - 1) % EMOTES.length];
      return {
        image: emote.image,
        alt: emote.name,
      };
    }

    if (prefix === 'ws') {
      const skin = WEAPON_SKINS[safeIdx];
      let image = WEAPON_SKIN_GALLERY[safeIdx % WEAPON_SKIN_GALLERY.length];
      let filter = WEAPON_SKIN_FILTERS[safeIdx % WEAPON_SKIN_FILTERS.length];
      if (skin?.isRoyaleLegendary) {
        image = safeIdx % 2 === 0 ? dimasRoyaleNextBannerImg : dimasRoyaleFireBannerImg;
        filter = undefined;
      } else if (skin?.isEvo) {
        image = safeIdx % 2 === 0 ? royaleArmaEvoImg : dropAwmImg;
        filter = safeIdx % 3 === 0 ? undefined : WEAPON_SKIN_FILTERS[safeIdx % WEAPON_SKIN_FILTERS.length];
      } else if (skin?.n?.toLowerCase().includes('awm') || skin?.n?.toLowerCase().includes('m82') || skin?.n?.toLowerCase().includes('m24')) {
        image = dropAwmImg;
      } else if (skin?.n?.toLowerCase().includes('m1887') || skin?.n?.toLowerCase().includes('spas')) {
        image = dropM1887Img;
      } else if (skin?.n?.toLowerCase().includes('ak')) {
        image = dropAk47Img;
      }
      return {
        image,
        alt: skin?.n || itemDisplayName(key),
        filter,
      };
    }

    if (prefix === 'ps') {
      const p = PARACHUTE_SKINS[safeIdx];
      return {
        image: PARACHUTE_GALLERY[safeIdx % PARACHUTE_GALLERY.length],
        alt: p?.n || itemDisplayName(key),
        filter: PARACHUTE_FILTERS[safeIdx % PARACHUTE_FILTERS.length],
      };
    }

    if (prefix === 'bn') {
      const b = BANNERS[safeIdx];
      return {
        image: BANNER_GALLERY[safeIdx % BANNER_GALLERY.length],
        alt: b?.n || itemDisplayName(key),
      };
    }
  }

  if (fallbackKind === 'coins') {
    return { image: royaleOuroBannerImg, alt: 'Moedas de Ouro' };
  }
  if (fallbackKind === 'diamonds') {
    return { image: shopRewardsVaultImg, alt: 'Diamantes' };
  }
  if (fallbackKind === 'shards') {
    return { image: shopRewardsVaultImg, alt: 'Estilhaços Míticos', filter: 'hue-rotate(25deg) saturate(1.25)' };
  }
  if (fallbackKind === 'coupon') {
    return { image: shopMysteryBannerImg, alt: 'Cupom de Desconto' };
  }
  if (fallbackKind === 'gear') {
    return { image: dropArmorImg, alt: 'Equipamento Tático' };
  }
  if (fallbackKind === 'bundle') {
    return { image: lobbyNewsNewOutfitsImg, alt: 'Pacote Combo' };
  }

  return { image: dropDroneImg, alt: 'Recompensa Especial' };
}
