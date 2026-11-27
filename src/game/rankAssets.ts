import hudShieldEmblemImg from '../assets/images/hud_shield_emblem_1794784310940.jpg';
import hudBannerPlateImg from '../assets/images/hud_banner_plate_1794784310746.jpg';
import hudKillBadgeImg from '../assets/images/hud_kill_badge_1794784311352.jpg';
import hudMedkitBadgeImg from '../assets/images/hud_medkit_badge_1794784311725.jpg';
import hudGearBadgeImg from '../assets/images/hud_gear_badge_1794784311698.jpg';
import classicModeImg from '../assets/images/mode_classic_emblem_1794676388039.jpg';
import rankLowImg from '../assets/images/rank_tier_low_1794676388793.jpg';
import rankMidImg from '../assets/images/rank_tier_mid_1794676388527.jpg';
import rankHighImg from '../assets/images/rank_tier_high_1794676391010.jpg';
import { RankTierInfo } from './types';

export const HUD_SHIELD_EMBLEM_URL = hudShieldEmblemImg;
export const HUD_BANNER_PLATE_URL = hudBannerPlateImg;
export const HUD_KILL_BADGE_URL = hudKillBadgeImg;
export const HUD_MEDKIT_BADGE_URL = hudMedkitBadgeImg;
export const HUD_GEAR_BADGE_URL = hudGearBadgeImg;
export const HUD_TACTICAL_CREST_URL = hudShieldEmblemImg;
export const CLASSIC_MODE_EMBLEM_URL = classicModeImg;

export function getRankEmblemImage(tier: RankTierInfo['badgeTier']): string {
  if (tier === 'high' || tier === 'challenger') return rankHighImg;
  if (tier === 'mid') return rankMidImg;
  return rankLowImg;
}
