export type ChatRegionChannel = 'BR' | 'LATAM' | 'NA' | 'EU' | 'GLOBAL';

export interface ChatChannelMeta {
  id: ChatRegionChannel;
  label: string;
  shortLabel: string;
  flag: string;
  description: string;
}

export const CHAT_CHANNELS: ChatChannelMeta[] = [
  { id: 'BR', label: 'Brasil', shortLabel: 'BR', flag: '🇧🇷', description: 'Canal regional Brasil (PT-BR)' },
  { id: 'LATAM', label: 'América Latina', shortLabel: 'LATAM', flag: '🌎', description: 'Canal América Latina (ES)' },
  { id: 'NA', label: 'América do Norte', shortLabel: 'NA', flag: '🇺🇸', description: 'North America channel (EN)' },
  { id: 'EU', label: 'Europa', shortLabel: 'EU', flag: '🇪🇺', description: 'Europe regional channel' },
  { id: 'GLOBAL', label: 'Global', shortLabel: 'GLOBAL', flag: '🌐', description: 'Chat mundial aberto a todas as regiões' },
];

export const VALID_CHAT_CHANNELS: readonly ChatRegionChannel[] = ['BR', 'LATAM', 'NA', 'EU', 'GLOBAL'];

const CHANNEL_STORAGE_KEY = 'mhp_chat_region_channel_v1';
const FILTER_MODE_STORAGE_KEY = 'mhp_chat_filter_strict_v1';

export function isValidChatChannel(value: unknown): value is ChatRegionChannel {
  return typeof value === 'string' && (VALID_CHAT_CHANNELS as readonly string[]).includes(value);
}

/**
 * Automatically detects the player's best regional chat channel from browser timezone & language.
 */
export function detectPlayerRegionChannel(): ChatRegionChannel {
  if (typeof window === 'undefined') return 'BR';
  try {
    const saved = localStorage.getItem(CHANNEL_STORAGE_KEY);
    if (isValidChatChannel(saved)) return saved;
  } catch {
    // ignore storage restriction
  }

  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    tz = '';
  }
  const lang = (typeof navigator !== 'undefined' ? navigator.language || '' : '').toLowerCase();

  const brTimezones = [
    'America/Sao_Paulo',
    'America/Fortaleza',
    'America/Recife',
    'America/Bahia',
    'America/Belem',
    'America/Manaus',
    'America/Cuiaba',
    'America/Porto_Velho',
    'America/Boa_Vista',
    'America/Campo_Grande',
    'America/Maceio',
    'America/Araguaina',
    'America/Rio_Branco',
    'America/Noronha',
    'America/Santarem',
  ];
  if (brTimezones.includes(tz) || lang.startsWith('pt-br') || lang === 'pt') {
    return 'BR';
  }
  if (
    tz.startsWith('America/Argentina') ||
    tz.startsWith('America/Bogota') ||
    tz.startsWith('America/Lima') ||
    tz.startsWith('America/Santiago') ||
    tz.startsWith('America/Mexico') ||
    tz.startsWith('America/Caracas') ||
    tz.startsWith('America/Montevideo') ||
    tz.startsWith('America/Asuncion') ||
    tz.startsWith('America/La_Paz') ||
    tz.startsWith('America/Guayaquil') ||
    lang.startsWith('es')
  ) {
    return 'LATAM';
  }
  if (tz.startsWith('Europe/') || tz.startsWith('Atlantic/Lisbon') || tz === 'UTC') {
    return 'EU';
  }
  if (tz.startsWith('America/') || tz.startsWith('US/') || tz.startsWith('Canada/')) {
    return 'NA';
  }
  return 'GLOBAL';
}

export function savePreferredChatChannel(channel: ChatRegionChannel): void {
  try {
    localStorage.setItem(CHANNEL_STORAGE_KEY, channel);
  } catch {
    // ignore storage errors
  }
}

export function loadChatStrictFilterPref(): boolean {
  try {
    const raw = localStorage.getItem(FILTER_MODE_STORAGE_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function saveChatStrictFilterPref(strict: boolean): void {
  try {
    localStorage.setItem(FILTER_MODE_STORAGE_KEY, strict ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

// ============================================================================
// FORBIDDEN WORDS, PHISHING & PROFANITY FILTER (PT-BR / ES / EN)
// ============================================================================

/** Severe slurs, hate speech, and phishing/scam phrases -> ALWAYS hard-blocked */
const HARD_BLOCK_PATTERNS: RegExp[] = [
  /\b(macac[oa]s?|pret[oa]\s+suj[oa]|nazist[as]?|hitler|suicid[aeio]|se\s*mat[ae]|estupr[ao])\b/i,
  /\b(nigg[ae3r]+|fagg?[o0]t|retard(ed)?|kys)\b/i,
  /(gerador\s+de\s+dimas|dimas\s+gratis|hack\s+gratis|aimbot\s+gratis|roubar\s+conta|vendo\s+conta|venda\s+de\s+conta|site\s+de\s+dimas)/i,
  /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|xyz|gg|br|site|online|top|click|ru|tk)\b)/i,
];

/** Moderate/profanity forbidden words -> censored with asterisks (or blocked in strict mode) */
const PROFANITY_WORDS: string[] = [
  // Portuguese
  'porra',
  'caralho',
  'krl',
  'crlh',
  'puta',
  'putaria',
  'puto',
  'fdp',
  'foda',
  'fodase',
  'foder',
  'fudido',
  'fuder',
  'arrombado',
  'arrombada',
  'desgraca',
  'desgracado',
  'cuzao',
  'cuzinho',
  'buceta',
  'boceta',
  'xoxota',
  'piroca',
  'pau no cu',
  'vai tomar no cu',
  'vtnc',
  'tnc',
  'vsf',
  'merda',
  'bosta',
  'viado',
  'veado',
  'bicha',
  'corno',
  'otario',
  'vagabundo',
  'vagabunda',
  'piranha',
  'prostituta',
  'filho da puta',
  'pqp',
  'cacete',
  'escroto',
  'imbecil',
  'idiota',
  'babaca',
  'lixo humano',
  // Spanish
  'mierda',
  'pendejo',
  'cabron',
  'chinga',
  'chingada',
  'verga',
  'culero',
  'maricon',
  'hijueputa',
  'conchetumare',
  'ctm',
  'boludo',
  'pelotudo',
  // English
  'fuck',
  'fucking',
  'fucker',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dick',
  'pussy',
  'cunt',
  'whore',
  'slut',
  'motherfucker',
  'stfu',
];

function normalizeForFilter(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/3/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/0/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/7/g, 't')
    .replace(/(.)\1{2,}/g, '$1$1');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const PROFANITY_REGEXES: { word: string; re: RegExp }[] = PROFANITY_WORDS.map((word) => {
  const flex = word
    .split('')
    .map((ch) => {
      if (ch === ' ') return '\\s+';
      if (ch === 'a') return '[aáàâãä@4]+';
      if (ch === 'e') return '[eéèêë3]+';
      if (ch === 'i') return '[iíìîï1!|]+';
      if (ch === 'o') return '[oóòôõö0]+';
      if (ch === 'u') return '[uúùûü]+';
      if (ch === 'c') return '[cç]+';
      if (ch === 's') return '[s$5]+';
      if (ch === 't') return '[t7]+';
      return `${escapeRegExp(ch)}+`;
    })
    .join('[\\W_]*');
  return { word, re: new RegExp(`(?<![a-zA-Z0-9])${flex}(?![a-zA-Z0-9])`, 'gi') };
});

export interface ChatFilterResult {
  ok: boolean;
  sanitizedText: string;
  censored: boolean;
  matchedCount: number;
  blockedReason?: string;
}

export const CHAT_MAX_LENGTH = 200;

/**
 * Validates, moderates, and sanitizes an outgoing lobby chat message.
 * - Blocks severe hate speech, slurs, phishing URLs, and scam messages.
 * - Censors profanity into '***' (or blocks if strictBlock = true).
 */
export function filterChatMessage(rawInput: string, strictBlock = false): ChatFilterResult {
  const collapsed = String(rawInput || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!collapsed) {
    return {
      ok: false,
      sanitizedText: '',
      censored: false,
      matchedCount: 0,
      blockedReason: 'Digite uma mensagem antes de enviar.',
    };
  }

  const clipped = collapsed.slice(0, CHAT_MAX_LENGTH);
  const normalized = normalizeForFilter(clipped);

  for (const pattern of HARD_BLOCK_PATTERNS) {
    if (pattern.test(normalized) || pattern.test(clipped)) {
      return {
        ok: false,
        sanitizedText: '',
        censored: true,
        matchedCount: 1,
        blockedReason: 'Mensagem bloqueada: links, golpes ou termos ofensivos graves não são permitidos.',
      };
    }
  }

  let sanitized = clipped;
  let matchedCount = 0;

  for (const { re } of PROFANITY_REGEXES) {
    re.lastIndex = 0;
    if (re.test(sanitized)) {
      re.lastIndex = 0;
      sanitized = sanitized.replace(re, (match) => {
        matchedCount += 1;
        return '*'.repeat(Math.max(3, Math.min(match.length, 6)));
      });
    }
  }

  if (matchedCount > 0 && strictBlock) {
    return {
      ok: false,
      sanitizedText: sanitized,
      censored: true,
      matchedCount,
      blockedReason: 'Mensagem bloqueada pelo filtro de palavras proibidas.',
    };
  }

  return {
    ok: true,
    sanitizedText: sanitized.slice(0, CHAT_MAX_LENGTH),
    censored: matchedCount > 0,
    matchedCount,
  };
}

/**
 * Applies client-side display censoring on incoming messages (defense-in-depth).
 */
export function censorDisplayText(text: string): string {
  let out = String(text || '').slice(0, CHAT_MAX_LENGTH);
  for (const { re } of PROFANITY_REGEXES) {
    re.lastIndex = 0;
    out = out.replace(re, (match) => '*'.repeat(Math.max(3, Math.min(match.length, 6))));
  }
  return out;
}
