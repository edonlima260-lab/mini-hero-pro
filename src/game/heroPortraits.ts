import cyberReconImg from '../assets/images/hero_portrait_cyber_recon_1795877087814.jpg';
import titanMechImg from '../assets/images/hero_portrait_titan_mech_1795877087526.jpg';
import shadowOpsImg from '../assets/images/hero_portrait_shadow_ops_1795877088302.jpg';
import wolfCommandoImg from '../assets/images/hero_portrait_wolf_commando_1795877088013.jpg';
import bioHazardImg from '../assets/images/hero_portrait_bio_hazard_1795877088474.jpg';
import executiveAgentImg from '../assets/images/hero_portrait_executive_agent_1795877087980.jpg';
import crimsonCaptainImg from '../assets/images/hero_portrait_crimson_captain_1795877106848.jpg';
import ghillieSniperImg from '../assets/images/hero_portrait_ghillie_sniper_1795877107198.jpg';
import operadorTaticoImg from '../assets/images/hero_operador_tatico_1796389285246.jpg';
import soldadoEliteImg from '../assets/images/hero_soldado_elite_1796389286749.jpg';
import guerreiroVeteranoImg from '../assets/images/hero_guerreiro_veterano_1796389287071.jpg';
import sentinelaScifiImg from '../assets/images/hero_sentinela_scifi_1796389287554.jpg';
import sentinelaRealImg from '../assets/images/hero_sentinela_real_1796389592282.jpg';

export type AvatarAnimFx =
  | 'cyber'
  | 'fire'
  | 'thunder'
  | 'gold'
  | 'emerald'
  | 'crimson'
  | 'void'
  | 'ice'
  | 'toxic'
  | 'prism';

export interface ProfileAvatarOption {
  id: number;
  name: string;
  title: string;
  accent: string;
  image: string;
  fx: AvatarAnimFx;
  rarity: 'Raro' | 'Épico' | 'Lendário' | 'Mítico';
  filter?: string;
}

const NOVA_IMG = '/assets/aistudio/IMG_0071_1e76968f.jpeg';
const MARCUS_IMG = '/assets/aistudio/IMG_0040_3092a324.jpeg';
const WRENCH_IMG = '/assets/aistudio/IMG_0039_28763528.jpeg';

export const PROFILE_AVATARS: ProfileAvatarOption[] = [
  { id: 0, name: 'Cyber Recon', title: 'Vanguarda Tática', accent: '#38bdf8', image: cyberReconImg, fx: 'cyber', rarity: 'Raro' },
  { id: 1, name: 'Titã Mech', title: 'Blindado Pesado', accent: '#60a5fa', image: titanMechImg, fx: 'thunder', rarity: 'Raro' },
  { id: 2, name: 'Sombra Ops', title: 'Força Delta Noturna', accent: '#a855f7', image: shadowOpsImg, fx: 'void', rarity: 'Raro' },
  { id: 3, name: 'Lobo Ranger', title: 'Assalto US Army', accent: '#f59e0b', image: wolfCommandoImg, fx: 'gold', rarity: 'Raro' },
  { id: 4, name: 'Agente Tóxico', title: 'Contenção Bio', accent: '#84cc16', image: bioHazardImg, fx: 'toxic', rarity: 'Épico' },
  { id: 5, name: 'Agente Executivo', title: 'Operações Especiais', accent: '#f8fafc', image: executiveAgentImg, fx: 'ice', rarity: 'Épico' },
  { id: 6, name: 'Capitã Rubi', title: 'Frota Estelar', accent: '#fb7185', image: crimsonCaptainImg, fx: 'crimson', rarity: 'Épico' },
  { id: 7, name: 'Sniper Ghillie', title: 'Atirador de Elite', accent: '#4ade80', image: ghillieSniperImg, fx: 'emerald', rarity: 'Épico' },
  { id: 8, name: 'Nova Striker', title: 'Herói Cinético Carmesim', accent: '#f43f5e', image: NOVA_IMG, fx: 'crimson', rarity: 'Mítico' },
  { id: 9, name: 'Marcus Cyber', title: 'Operador Hacker Urbano', accent: '#38bdf8', image: MARCUS_IMG, fx: 'cyber', rarity: 'Mítico' },
  { id: 10, name: 'Wrench Shadow', title: 'Rebelde Digital Mascarado', accent: '#ef4444', image: WRENCH_IMG, fx: 'fire', rarity: 'Mítico' },
  { id: 11, name: 'Fênix Carmesim', title: 'Chama de Batalha', accent: '#f97316', image: crimsonCaptainImg, fx: 'fire', rarity: 'Lendário', filter: 'saturate(1.35) contrast(1.08) hue-rotate(-14deg)' },
  { id: 12, name: 'Tempestade Cyber', title: 'Sobrecarga Elétrica', accent: '#22d3ee', image: cyberReconImg, fx: 'thunder', rarity: 'Lendário', filter: 'saturate(1.4) contrast(1.12) hue-rotate(24deg)' },
  { id: 13, name: 'Titã Dourado', title: 'Armadura Imperial', accent: '#fbbf24', image: titanMechImg, fx: 'gold', rarity: 'Lendário', filter: 'saturate(1.45) sepia(0.38) contrast(1.1)' },
  { id: 14, name: 'Espectro Neon', title: 'Fantasma da Favela', accent: '#c084fc', image: shadowOpsImg, fx: 'void', rarity: 'Épico', filter: 'saturate(1.45) hue-rotate(48deg) contrast(1.12)' },
  { id: 15, name: 'Lobo Ártico', title: 'Tropa Polar Elite', accent: '#67e8f9', image: wolfCommandoImg, fx: 'ice', rarity: 'Épico', filter: 'saturate(1.15) hue-rotate(155deg) brightness(1.08)' },
  { id: 16, name: 'Veneno Alfa', title: 'Mutação Radioativa', accent: '#a3e635', image: bioHazardImg, fx: 'toxic', rarity: 'Lendário', filter: 'saturate(1.55) contrast(1.12) hue-rotate(-10deg)' },
  { id: 17, name: 'Agente Ônix', title: 'Sombra Executiva', accent: '#f43f5e', image: executiveAgentImg, fx: 'crimson', rarity: 'Épico', filter: 'contrast(1.22) saturate(1.25) brightness(0.92)' },
  { id: 18, name: 'Ghillie Selva Pro', title: 'Emboscada Letal', accent: '#10b981', image: ghillieSniperImg, fx: 'emerald', rarity: 'Épico', filter: 'saturate(1.4) contrast(1.1)' },
  { id: 19, name: 'Nova Overdrive', title: 'Pulso Prisma Supremo', accent: '#ec4899', image: NOVA_IMG, fx: 'prism', rarity: 'Mítico', filter: 'saturate(1.38) contrast(1.1) hue-rotate(18deg)' },
  { id: 20, name: 'Marcus DedSec Gold', title: 'Hacker Lendário', accent: '#fbbf24', image: MARCUS_IMG, fx: 'gold', rarity: 'Mítico', filter: 'saturate(1.3) sepia(0.28) contrast(1.12)' },
  { id: 21, name: 'Wrench Inferno', title: 'Caos Anarquia', accent: '#f97316', image: WRENCH_IMG, fx: 'fire', rarity: 'Mítico', filter: 'saturate(1.45) contrast(1.16) hue-rotate(-12deg)' },
  { id: 22, name: 'Valquíria Solar', title: 'Guardiã do Sol', accent: '#fde047', image: crimsonCaptainImg, fx: 'gold', rarity: 'Lendário', filter: 'saturate(1.4) sepia(0.26) brightness(1.06)' },
  { id: 23, name: 'Mecha Gelo Zero', title: 'Blindagem Criogênica', accent: '#38bdf8', image: titanMechImg, fx: 'ice', rarity: 'Lendário', filter: 'saturate(1.35) hue-rotate(15deg) brightness(1.1)' },
  { id: 24, name: 'Delta Plasma', title: 'Comando Galáctico', accent: '#818cf8', image: shadowOpsImg, fx: 'prism', rarity: 'Lendário', filter: 'saturate(1.5) hue-rotate(-32deg) contrast(1.12)' },
  { id: 25, name: 'Lobo Fúria', title: 'Cão de Guerra', accent: '#ef4444', image: wolfCommandoImg, fx: 'fire', rarity: 'Lendário', filter: 'saturate(1.45) hue-rotate(-25deg) contrast(1.12)' },
  { id: 26, name: 'Bio Quântico', title: 'Núcleo Radioativo', accent: '#22d3ee', image: bioHazardImg, fx: 'cyber', rarity: 'Lendário', filter: 'saturate(1.4) hue-rotate(95deg) contrast(1.1)' },
  { id: 27, name: 'Sniper Deserto', title: 'Olho de Falcão', accent: '#f59e0b', image: ghillieSniperImg, fx: 'gold', rarity: 'Épico', filter: 'sepia(0.42) saturate(1.35) contrast(1.08)' },
  { id: 28, name: 'Nova Sombra', title: 'Energia Sombria', accent: '#a855f7', image: NOVA_IMG, fx: 'void', rarity: 'Mítico', filter: 'saturate(1.35) hue-rotate(225deg) contrast(1.12)' },
  { id: 29, name: 'Wrench Prisma', title: 'Edição Suprema VIP', accent: '#38bdf8', image: WRENCH_IMG, fx: 'prism', rarity: 'Mítico', filter: 'saturate(1.5) hue-rotate(165deg) contrast(1.14)' },
  { id: 30, name: 'Operador Tático', title: 'Forças Especiais Multicam', accent: '#84cc16', image: operadorTaticoImg, fx: 'gold', rarity: 'Mítico' },
  { id: 31, name: 'Soldado de Elite', title: 'Tier 1 NVG Panorâmico', accent: '#38bdf8', image: soldadoEliteImg, fx: 'cyber', rarity: 'Mítico' },
  { id: 32, name: 'Guerreiro Veterano', title: 'Armadura de Aço & Couro', accent: '#f59e0b', image: guerreiroVeteranoImg, fx: 'fire', rarity: 'Lendário' },
  { id: 33, name: 'Sentinela Sci-Fi', title: 'Exoesqueleto Titânio Neon', accent: '#22d3ee', image: sentinelaRealImg, fx: 'prism', rarity: 'Mítico' },
];

// Explicit mapping for all 29 heroes (HEROES[0..28]) to photorealistic UE5 portraits
const HERO_PORTRAIT_MAP: Record<number, string> = {
  0: cyberReconImg,        // Coelha Cyber
  1: titanMechImg,         // Titã Mech
  2: shadowOpsImg,         // Sombra Urbana
  3: wolfCommandoImg,      // Lobo Alfa
  4: titanMechImg,         // Android Chappie
  5: bioHazardImg,         // Agente Tóxico
  6: crimsonCaptainImg,    // Jenny Comandante
  7: crimsonCaptainImg,    // Jenny Frota Estelar
  8: crimsonCaptainImg,    // Jenny Corsária
  9: executiveAgentImg,    // Agente Terno Branco
  10: operadorTaticoImg,   // US Army Ranger
  11: soldadoEliteImg,     // US Delta Force
  12: wolfCommandoImg,     // US Marine Desert
  13: ghillieSniperImg,    // Sniper Ghillie Floresta
  14: ghillieSniperImg,    // Sniper Ghillie Deserto
  15: executiveAgentImg,   // Zé Paz
  16: NOVA_IMG,            // Nova Striker
  17: MARCUS_IMG,          // Marcus Cyber
  18: WRENCH_IMG,          // Wrench Shadow
  19: soldadoEliteImg,     // Capitão BOPE
  20: ghillieSniperImg,    // Espectro Ghillie
  21: crimsonCaptainImg,   // Valkíria Urbana
  22: guerreiroVeteranoImg,// Titã Vanguarda
  23: sentinelaScifiImg,   // Falcão Piloto
  // 24: Esqueleto Real (procedurally rendered skull portrait)
  25: operadorTaticoImg,   // Operador Tático (Opção 1)
  26: soldadoEliteImg,     // Soldado de Elite Tier 1 (Opção 2)
  27: guerreiroVeteranoImg,// Guerreiro Veterano
  28: sentinelaRealImg,    // Sentinela Sci-Fi (Foto Real UE5)
};

let cachedSkeletonPortrait: string | null = null;
function getSkeletonHeroPortrait(): string {
  if (cachedSkeletonPortrait) return cachedSkeletonPortrait;
  if (typeof document === 'undefined') return shadowOpsImg;
  try {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return shadowOpsImg;

    // Dark hangar studio backdrop with cool cyan-silver spotlight
    const bg = ctx.createRadialGradient(128, 96, 18, 128, 128, 165);
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(0.55, '#0b1322');
    bg.addColorStop(1, '#04070d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle rim halo behind skull
    const halo = ctx.createRadialGradient(128, 102, 22, 128, 108, 108);
    halo.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    halo.addColorStop(0.6, 'rgba(226, 232, 240, 0.12)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 256, 256);

    // Skeletal shoulders & ribcage silhouette
    ctx.strokeStyle = '#e5dfd3';
    ctx.lineCap = 'round';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(64, 198);
    ctx.quadraticCurveTo(128, 178, 192, 198);
    ctx.stroke();

    // Spine column
    ctx.fillStyle = '#cfc8b8';
    for (let y = 162; y <= 240; y += 14) {
      ctx.beginPath();
      ctx.roundRect(118, y, 20, 10, 4);
      ctx.fill();
    }

    // Curved white ribcage arcs
    ctx.strokeStyle = '#ece6db';
    ctx.lineWidth = 7;
    for (let r = 0; r < 4; r++) {
      const ry = 200 + r * 14;
      const rw = 54 - r * 5;
      ctx.beginPath();
      ctx.moveTo(128 - rw, ry + 4);
      ctx.quadraticCurveTo(128 - rw * 0.45, ry - 6, 122, ry + 2);
      ctx.moveTo(128 + rw, ry + 4);
      ctx.quadraticCurveTo(128 + rw * 0.45, ry - 6, 134, ry + 2);
      ctx.stroke();
    }

    // Sternum
    ctx.fillStyle = '#f4efe6';
    ctx.beginPath();
    ctx.roundRect(122, 188, 12, 52, 5);
    ctx.fill();

    // Sculpted Bone-White Cranium & Cheekbones
    const skullGrad = ctx.createRadialGradient(114, 72, 12, 128, 96, 66);
    skullGrad.addColorStop(0, '#ffffff');
    skullGrad.addColorStop(0.58, '#e8e2d5');
    skullGrad.addColorStop(1, '#afa696');
    ctx.fillStyle = skullGrad;
    ctx.beginPath();
    ctx.ellipse(128, 86, 48, 52, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cheekbones & maxilla
    ctx.fillStyle = '#e5dfd2';
    ctx.beginPath();
    ctx.ellipse(94, 114, 16, 14, -0.25, 0, Math.PI * 2);
    ctx.ellipse(162, 114, 16, 14, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Lower jaw / mandible
    ctx.fillStyle = '#ddd6c7';
    ctx.beginPath();
    ctx.roundRect(98, 118, 60, 44, [10, 10, 22, 22]);
    ctx.fill();

    // Deep dark orbital eye sockets
    ctx.fillStyle = '#090d14';
    ctx.beginPath();
    ctx.ellipse(106, 98, 15, 13, -0.14, 0, Math.PI * 2);
    ctx.ellipse(150, 98, 15, 13, 0.14, 0, Math.PI * 2);
    ctx.fill();

    // Subtle icy spectral pinpoint glints inside eye sockets
    ctx.fillStyle = '#7dd3fc';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(106, 98, 3.2, 0, Math.PI * 2);
    ctx.arc(150, 98, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Nasal cavity
    ctx.fillStyle = '#0b0f17';
    ctx.beginPath();
    ctx.moveTo(128, 108);
    ctx.lineTo(120, 126);
    ctx.lineTo(136, 126);
    ctx.closePath();
    ctx.fill();

    // Clenched teeth grill
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(105, 135, 46, 16);
    ctx.fillStyle = '#f8f5ee';
    for (let t = 0; t < 6; t++) {
      ctx.fillRect(107 + t * 7.4, 136, 5.4, 6.5);
      ctx.fillRect(107 + t * 7.4, 144, 5.4, 6);
    }

    cachedSkeletonPortrait = c.toDataURL('image/png');
    return cachedSkeletonPortrait;
  } catch {
    return shadowOpsImg;
  }
}

export function getHeroPortrait(heroIndex: number): string {
  if (heroIndex === 24) return getSkeletonHeroPortrait();
  return HERO_PORTRAIT_MAP[heroIndex] || PROFILE_AVATARS[Math.abs(heroIndex) % PROFILE_AVATARS.length].image;
}

export function getProfileAvatar(avatarId?: number): ProfileAvatarOption {
  if (typeof avatarId === 'number' && avatarId >= 0 && avatarId < PROFILE_AVATARS.length) {
    return PROFILE_AVATARS[avatarId];
  }
  return PROFILE_AVATARS[0];
}
