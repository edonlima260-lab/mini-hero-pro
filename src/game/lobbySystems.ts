export interface LobbyRewardGrant {
  coins?: number;
  diamonds?: number;
  xp?: number;
  unlockItemKey?: string;
  unlockItemLabel?: string;
  sourceLabel: string;
}

export interface DailyCheckinDayDef {
  day: number;
  title: string;
  subtitle: string;
  coins: number;
  diamonds: number;
  xp: number;
  unlockItemKey?: string;
  unlockItemLabel?: string;
  grandPrize?: boolean;
}

export interface DailyCheckinState {
  claimedDays: number; // 0..7 in current 7-day cycle
  lastClaimDateKey: string | null; // YYYY-MM-DD
  totalClaimedCount: number;
}

export interface LobbyMailItem {
  id: string;
  sender: string;
  title: string;
  body: string;
  dateLabel: string;
  coins: number;
  diamonds: number;
  xp: number;
  unlockItemKey?: string;
  unlockItemLabel?: string;
}

export interface CodiguinDef {
  code: string;
  title: string;
  coins: number;
  diamonds: number;
  xp: number;
  unlockItemKey?: string;
  unlockItemLabel?: string;
}

export interface LobbyMailboxState {
  claimedMailIds: string[];
  redeemedCodes: string[];
}

const DAILY_STORAGE_KEY = 'mhp_lobby_daily_checkin_v1';
const MAILBOX_STORAGE_KEY = 'mhp_lobby_mailbox_v1';

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DAILY_CHECKIN_DAYS: DailyCheckinDayDef[] = [
  {
    day: 1,
    title: '800 Ouro',
    subtitle: 'Boas-vindas do Dia 1',
    coins: 800,
    diamonds: 0,
    xp: 60,
  },
  {
    day: 2,
    title: '150 Dimas',
    subtitle: 'Bônus de Login',
    coins: 300,
    diamonds: 150,
    xp: 80,
  },
  {
    day: 3,
    title: '1.500 Ouro',
    subtitle: 'Reforço Tático + XP',
    coins: 1500,
    diamonds: 50,
    xp: 120,
  },
  {
    day: 4,
    title: '250 Dimas',
    subtitle: 'Suprimento Aéreo',
    coins: 500,
    diamonds: 250,
    xp: 140,
  },
  {
    day: 5,
    title: 'Skin Ouro Real',
    subtitle: 'Acabamento Dourado + 1.200 Ouro',
    coins: 1200,
    diamonds: 100,
    xp: 180,
    unlockItemKey: 'ws1',
    unlockItemLabel: 'Skin Ouro Real',
  },
  {
    day: 6,
    title: '400 Dimas',
    subtitle: 'Pré-Final de Semana',
    coins: 1000,
    diamonds: 400,
    xp: 240,
  },
  {
    day: 7,
    title: 'Prêmio Máximo',
    subtitle: '650 Dimas + Skin Rubi Carmesim + 400 XP',
    coins: 2000,
    diamonds: 650,
    xp: 400,
    unlockItemKey: 'ws3',
    unlockItemLabel: 'Skin Rubi Carmesim',
    grandPrize: true,
  },
];

export const OFFICIAL_MAILBOX_ITEMS: LobbyMailItem[] = [
  {
    id: 'mail_natal_2026',
    sender: 'Equipe Mini Hero Pro',
    title: 'Presente Especial de Natal 2026',
    body: 'Obrigado por jogar o Especial de Natal! Resgate seu pacote festivo com diamantes, ouro e XP para o Passe de Elite.',
    dateLabel: 'Evento Natal',
    coins: 1500,
    diamonds: 350,
    xp: 200,
  },
  {
    id: 'mail_perf_boost_v10',
    sender: 'Central de Operações',
    title: 'Pacote de Otimização & Novos Rios',
    body: 'Comemorando os novos rios navegáveis, ladeiras nos mapas e melhorias de desempenho em todas as partidas.',
    dateLabel: 'Atualização Oficial',
    coins: 1200,
    diamonds: 200,
    xp: 150,
  },
  {
    id: 'mail_beta_pioneer',
    sender: 'Comando Beta',
    title: 'Kit Pioneiro de Esquadrão',
    body: 'Convide amigos com o novo Código de Equipe no lobby e domine o Placar Global!',
    dateLabel: 'Beta Aberto',
    coins: 1000,
    diamonds: 150,
    xp: 100,
  },
];

export const ACTIVE_CODIGUINS: CodiguinDef[] = [
  {
    code: 'NATAL2026',
    title: 'Pacote Especial de Natal',
    coins: 1500,
    diamonds: 500,
    xp: 250,
  },
  {
    code: 'MINIHERO2026',
    title: 'Recompensa Oficial Mini Hero Pro',
    coins: 1200,
    diamonds: 350,
    xp: 200,
  },
  {
    code: 'BETAPRO',
    title: 'Kit Jogador Beta Pro',
    coins: 2000,
    diamonds: 300,
    xp: 150,
  },
  {
    code: 'BOOYAHVIP',
    title: 'Bônus Vitória Booyah',
    coins: 1000,
    diamonds: 400,
    xp: 180,
  },
  {
    code: 'ESQUADRAO',
    title: 'Reforço de Esquadrão',
    coins: 2500,
    diamonds: 200,
    xp: 160,
  },
];

export function loadDailyCheckinState(): DailyCheckinState {
  try {
    const raw = localStorage.getItem(DAILY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DailyCheckinState>;
      const claimedDays =
        typeof parsed.claimedDays === 'number' && Number.isFinite(parsed.claimedDays)
          ? Math.max(0, Math.min(7, Math.floor(parsed.claimedDays)))
          : 0;
      const lastClaimDateKey =
        typeof parsed.lastClaimDateKey === 'string' && parsed.lastClaimDateKey.trim()
          ? parsed.lastClaimDateKey.trim()
          : null;
      const totalClaimedCount =
        typeof parsed.totalClaimedCount === 'number' && Number.isFinite(parsed.totalClaimedCount)
          ? Math.max(0, Math.floor(parsed.totalClaimedCount))
          : claimedDays;
      return { claimedDays, lastClaimDateKey, totalClaimedCount };
    }
  } catch {
    // ignore storage restrictions
  }
  return { claimedDays: 0, lastClaimDateKey: null, totalClaimedCount: 0 };
}

export function saveDailyCheckinState(next: DailyCheckinState): void {
  try {
    localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage restrictions
  }
}

export function canClaimDailyCheckinToday(state: DailyCheckinState): boolean {
  return state.lastClaimDateKey !== getTodayDateKey();
}

export function getNextDailyCheckinIndex(state: DailyCheckinState): number {
  if (state.claimedDays >= 7 && canClaimDailyCheckinToday(state)) {
    return 0; // Start new 7-day cycle on a new day
  }
  return Math.max(0, Math.min(6, state.claimedDays));
}

export function loadLobbyMailboxState(): LobbyMailboxState {
  try {
    const raw = localStorage.getItem(MAILBOX_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LobbyMailboxState>;
      return {
        claimedMailIds: Array.isArray(parsed.claimedMailIds)
          ? parsed.claimedMailIds.filter((v): v is string => typeof v === 'string')
          : [],
        redeemedCodes: Array.isArray(parsed.redeemedCodes)
          ? parsed.redeemedCodes.filter((v): v is string => typeof v === 'string')
          : [],
      };
    }
  } catch {
    // ignore storage restrictions
  }
  return { claimedMailIds: [], redeemedCodes: [] };
}

export function saveLobbyMailboxState(next: LobbyMailboxState): void {
  try {
    localStorage.setItem(MAILBOX_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage restrictions
  }
}

export function normalizeCodiguinInput(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

export function findCodiguinByCode(rawInput: string): CodiguinDef | null {
  const norm = normalizeCodiguinInput(rawInput);
  if (!norm) return null;
  return ACTIVE_CODIGUINS.find((c) => c.code === norm) || null;
}

export function countUnclaimedLobbyMail(state: LobbyMailboxState): number {
  const claimed = new Set(state.claimedMailIds);
  return OFFICIAL_MAILBOX_ITEMS.filter((item) => !claimed.has(item.id)).length;
}
