import emoteBooyahImg from '../assets/images/emote_booyah_dance_1796150289271.jpg';
import emoteSambaImg from '../assets/images/emote_samba_groove_1796150290695.jpg';
import emoteMoonwalkImg from '../assets/images/emote_moonwalk_spin_1796150291576.jpg';
import emotePushupImg from '../assets/images/emote_tactical_pushup_1796150292136.jpg';
import emoteSaluteImg from '../assets/images/emote_elite_salute_1796150293845.jpg';
import emoteDabImg from '../assets/images/emote_dab_supremo_1796150293498.jpg';
import type { EmoteId } from './types';

export interface EmoteDef {
  id: EmoteId;
  shopKey: string;
  name: string;
  shortName: string;
  category: 'Dança' | 'Ação' | 'Lendário';
  rarity: 'Comum' | 'Épico' | 'Lendário' | 'Mítico';
  description: string;
  image: string;
  accentHex: string;
  accentNum: number;
  durationSec: number;
  starter?: boolean;
}

export const EMOTES: EmoteDef[] = [
  {
    id: 'booyah',
    shopKey: 'em1',
    name: 'Dança do Booyah',
    shortName: 'Booyah',
    category: 'Dança',
    rarity: 'Épico',
    description: 'Celebração energética com braços ao alto, giro 360° e faíscas douradas de vitória.',
    image: emoteBooyahImg,
    accentHex: '#f59e0b',
    accentNum: 0xf59e0b,
    durationSec: 4.6,
    starter: true,
  },
  {
    id: 'samba',
    shopKey: 'em2',
    name: 'Passinho do Samba',
    shortName: 'Samba',
    category: 'Dança',
    rarity: 'Épico',
    description: 'Ginga brasileira rápida nos pés com ombros no ritmo e rastro dourado-esmeralda.',
    image: emoteSambaImg,
    accentHex: '#10b981',
    accentNum: 0x10b981,
    durationSec: 5.0,
  },
  {
    id: 'moonwalk',
    shopKey: 'em3',
    name: 'Moonwalk Lendário',
    shortName: 'Moonwalk',
    category: 'Lendário',
    rarity: 'Lendário',
    description: 'Deslize suave estilo popstar com inclinação, toque no chapéu e giro travado.',
    image: emoteMoonwalkImg,
    accentHex: '#38bdf8',
    accentNum: 0x38bdf8,
    durationSec: 5.2,
  },
  {
    id: 'pushup',
    shopKey: 'em4',
    name: 'Flexão Tática',
    shortName: 'Flexão',
    category: 'Ação',
    rarity: 'Épico',
    description: 'Agachamento explosivo, impacto no chão com poeira e flexão dupla de comando.',
    image: emotePushupImg,
    accentHex: '#fb923c',
    accentNum: 0xfb923c,
    durationSec: 4.5,
  },
  {
    id: 'salute',
    shopKey: 'em5',
    name: 'Saudação de Elite',
    shortName: 'Saudação',
    category: 'Ação',
    rarity: 'Lendário',
    description: 'Postura militar impecável, batida dupla no peito e continência dourada oficial.',
    image: emoteSaluteImg,
    accentHex: '#eab308',
    accentNum: 0xeab308,
    durationSec: 3.8,
  },
  {
    id: 'dab',
    shopKey: 'em6',
    name: 'Dab & Onda Suprema',
    shortName: 'Dab Supremo',
    category: 'Lendário',
    rarity: 'Mítico',
    description: 'Onda fluida nos braços seguida de Dab explosivo com onda de energia carmesim.',
    image: emoteDabImg,
    accentHex: '#f43f5e',
    accentNum: 0xf43f5e,
    durationSec: 4.4,
  },
];

export const EMOTE_BY_ID: Record<EmoteId, EmoteDef> = EMOTES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<EmoteId, EmoteDef>,
);

export function getEmoteDef(id: EmoteId | string | null | undefined): EmoteDef | null {
  if (!id) return null;
  return (EMOTE_BY_ID as Record<string, EmoteDef | undefined>)[id] ?? null;
}

export function isEmoteOwned(emote: EmoteDef, ownedKeys: string[]): boolean {
  return Boolean(emote.starter) || ownedKeys.includes(emote.shopKey);
}
