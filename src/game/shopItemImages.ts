import shopMysteryBannerImg from '../assets/images/shop_mystery_banner_1796386336838.jpg';
import royaleOuroBannerImg from '../assets/images/royale_ouro_banner_1796386338976.jpg';
import royaleEscolhaWheelImg from '../assets/images/royale_escolha_wheel_1796386340892.jpg';
import shopParachutePackImg from '../assets/images/shop_parachute_pack_1796386341107.jpg';
import shopRewardsVaultImg from '../assets/images/shop_rewards_vault_1796386340844.jpg';

// Brand-new photorealistic military arsenal & SOCOM suppressor renders
import weaponHk416AsvalImg from '../assets/images/weapon_hk416_asval_1797022613015.jpg';
import weaponM249LmgImg from '../assets/images/weapon_m249_lmg_1797022613655.jpg';
import weaponCheytacSvdImg from '../assets/images/weapon_cheytac_svd_1797022615280.jpg';
import weaponP90BenelliImg from '../assets/images/weapon_p90_benelli_1797022620383.jpg';
import weaponSocomSuppressorImg from '../assets/images/weapon_socom_suppressor_1797022615721.jpg';
import weaponMastercraftRoyaleImg from '../assets/images/weapon_mastercraft_royale_1797022617048.jpg';

import dimasRoyaleLogoImg from '../assets/images/dimas_royale_weapon_logo_1796096891154.jpg';
import dropArmorImg from '../assets/images/drop_item_armor_1794675886666.jpg';
import dropDroneImg from '../assets/images/drop_item_drone_1794675886463.jpg';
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
  lobbyArmory: weaponMastercraftRoyaleImg,
  lobbyFriends: loadscreenSquadImg,
  lobbyEvents: storeEventHeroesWarImg,
  lobbyPass: storeEventTacticalPassImg,
  royaleOuro: royaleOuroBannerImg,
  royaleArma: weaponMastercraftRoyaleImg,
  royaleEscolha: royaleEscolhaWheelImg,
  royaleDimas: weaponMastercraftRoyaleImg,
  royaleDimasLogo: dimasRoyaleLogoImg,
  mysteryBanner: shopMysteryBannerImg,
  parachuteDefault: shopParachutePackImg,
  rewardsVault: shopRewardsVaultImg,
  dailyLogin: lobbyNewsTacticalPassImg,
  bundlesShowcase: lobbyNewsNewOutfitsImg,
  rechargeBanner: storeEventHeroesWarImg,
  shardsVault: shopRewardsVaultImg,
  weaponAr: weaponHk416AsvalImg,
  weaponLmg: weaponM249LmgImg,
  weaponSniper: weaponCheytacSvdImg,
  weaponSmgShotgun: weaponP90BenelliImg,
  socomSuppressor: weaponSocomSuppressorImg,
  weaponMastercraft: weaponMastercraftRoyaleImg,
} as const;

const WEAPON_SKIN_GALLERY: string[] = [
  weaponHk416AsvalImg,
  weaponMastercraftRoyaleImg,
  weaponCheytacSvdImg,
  weaponM249LmgImg,
  weaponP90BenelliImg,
  weaponSocomSuppressorImg,
  attachHoloImg,
  attachMagImg,
  attachStockImg,
];

const WEAPON_SKIN_FILTERS: (string | undefined)[] = [
  undefined,
  'saturate(1.18) contrast(1.06)',
  'hue-rotate(14deg) saturate(1.15)',
  'hue-rotate(-14deg) contrast(1.08)',
  'hue-rotate(155deg) saturate(1.14)',
  'sepia(0.18) saturate(1.22)',
  'hue-rotate(210deg) saturate(1.16)',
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
      const lower = (skin?.n || '').toLowerCase();
      let image = WEAPON_SKIN_GALLERY[safeIdx % 5];
      let filter = WEAPON_SKIN_FILTERS[safeIdx % WEAPON_SKIN_FILTERS.length];
      if (skin?.finish === 'dark_matter') {
        image = lower.includes('cheytac') ? weaponCheytacSvdImg : weaponMastercraftRoyaleImg;
        filter = 'hue-rotate(248deg) saturate(1.55) contrast(1.14)';
      } else if (skin?.finish === 'mythic_demon') {
        image = weaponMastercraftRoyaleImg;
        filter = 'hue-rotate(-18deg) saturate(1.6) contrast(1.16)';
      } else if (skin?.finish === 'mythic_morningstar') {
        image = weaponHk416AsvalImg;
        filter = 'sepia(0.45) saturate(1.7) brightness(1.08) contrast(1.12)';
      } else if (skin?.finish === 'mythic_cyber') {
        image = weaponP90BenelliImg;
        filter = 'hue-rotate(175deg) saturate(1.65) contrast(1.14)';
      } else if (skin?.finish === 'codm_damascus') {
        image = weaponHk416AsvalImg;
        filter = 'hue-rotate(196deg) saturate(1.45) contrast(1.12)';
      } else if (skin?.finish === 'diamond' && safeIdx >= 49) {
        image = weaponMastercraftRoyaleImg;
        filter = 'sepia(0.28) saturate(1.35) brightness(1.18) contrast(1.08)';
      } else if (skin?.isRoyaleLegendary) {
        image = weaponMastercraftRoyaleImg;
        filter = safeIdx === 47 ? 'hue-rotate(-10deg) saturate(1.18)' : safeIdx === 48 ? 'saturate(1.12) contrast(1.06)' : undefined;
      } else if (lower.includes('m249') || lower.includes('pkm')) {
        image = weaponM249LmgImg;
        filter = skin?.isEvo ? 'saturate(1.22) contrast(1.08)' : undefined;
      } else if (lower.includes('cheytac') || lower.includes('barrett') || lower.includes('svd') || lower.includes('mk14')) {
        image = weaponCheytacSvdImg;
        filter = skin?.isEvo ? 'saturate(1.2) contrast(1.08)' : undefined;
      } else if (lower.includes('p90') || lower.includes('benelli') || lower.includes('aa-12') || lower.includes('ksg') || lower.includes('mp7')) {
        image = weaponP90BenelliImg;
        filter = skin?.isEvo ? 'saturate(1.2) contrast(1.06)' : undefined;
      } else if (lower.includes('hk416') || lower.includes('as val') || lower.includes('parafal') || lower.includes('mcx')) {
        image = weaponHk416AsvalImg;
        filter = skin?.isEvo ? 'saturate(1.2) contrast(1.08)' : undefined;
      } else if (skin?.isEvo) {
        image = weaponMastercraftRoyaleImg;
        filter = WEAPON_SKIN_FILTERS[safeIdx % WEAPON_SKIN_FILTERS.length];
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
