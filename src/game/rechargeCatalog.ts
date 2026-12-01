export type RechargeCategory = 'diamonds' | 'coins' | 'plans';
export type PaymentMethod = 'pix' | 'card' | 'bank' | 'boleto';
export type VipPlanTier = 'weekly' | 'monthly' | 'pro';

export interface RechargeProduct {
  id: string;
  category: RechargeCategory;
  name: string;
  subtitle: string;
  priceBrl: number;
  diamonds: number;
  bonusDiamonds?: number;
  coins: number;
  grantElitePass?: boolean;
  vipPlan?: VipPlanTier;
  vipDays?: number;
  dailyDiamonds?: number;
  highlightTag?: string;
  accent: string;
  perks?: string[];
}

export interface BrazilianBankOption {
  id: string;
  code: string;
  name: string;
  shortName: string;
  color: string;
  textColor: string;
  supportsPix: boolean;
  supportsTed: boolean;
}

// Registered PIX key (CPF) for Mini Hero Pro store checkout
export const STORE_PIX_KEY = '70581140214';
export const STORE_MERCHANT_NAME = 'MINI HERO PRO GAMES';
export const STORE_MERCHANT_CITY = 'SAO PAULO';

export const RECHARGE_CATALOG: RechargeProduct[] = [
  // === DIAMANTES (DIMAS) ===
  {
    id: 'dimas_100',
    category: 'diamonds',
    name: '100 Diamantes',
    subtitle: 'Pacote Inicial Rápido',
    priceBrl: 4.99,
    diamonds: 100,
    bonusDiamonds: 10,
    coins: 500,
    accent: '#38bdf8',
  },
  {
    id: 'dimas_310',
    category: 'diamonds',
    name: '310 Diamantes',
    subtitle: 'Recarga Tática Popular',
    priceBrl: 14.90,
    diamonds: 310,
    bonusDiamonds: 35,
    coins: 1500,
    highlightTag: 'POPULAR',
    accent: '#0ea5e9',
  },
  {
    id: 'dimas_520',
    category: 'diamonds',
    name: '520 Diamantes',
    subtitle: 'Ideal para Passe Elite',
    priceBrl: 23.90,
    diamonds: 520,
    bonusDiamonds: 65,
    coins: 3000,
    highlightTag: '+12% BÔNUS',
    accent: '#2563eb',
  },
  {
    id: 'dimas_1060',
    category: 'diamonds',
    name: '1.060 Diamantes',
    subtitle: 'Pacote Operador Pro',
    priceBrl: 47.90,
    diamonds: 1060,
    bonusDiamonds: 160,
    coins: 6500,
    highlightTag: 'MAIS VENDIDO',
    accent: '#6366f1',
  },
  {
    id: 'dimas_2180',
    category: 'diamonds',
    name: '2.180 Diamantes',
    subtitle: 'Arsenal Lendário Completo',
    priceBrl: 94.90,
    diamonds: 2180,
    bonusDiamonds: 380,
    coins: 14000,
    highlightTag: '+17% BÔNUS',
    accent: '#a855f7',
  },
  {
    id: 'dimas_5600',
    category: 'diamonds',
    name: '5.600 Diamantes',
    subtitle: 'Cofre Supremo de Guerra',
    priceBrl: 229.90,
    diamonds: 5600,
    bonusDiamonds: 1200,
    coins: 35000,
    highlightTag: 'MELHOR VALOR',
    accent: '#f59e0b',
  },

  // === MOEDAS (DINHEIRO DO JOGO) ===
  {
    id: 'coins_5000',
    category: 'coins',
    name: '5.000 Moedas',
    subtitle: 'Suprimento de Campo',
    priceBrl: 6.90,
    diamonds: 25,
    coins: 5000,
    accent: '#fbbf24',
  },
  {
    id: 'coins_15000',
    category: 'coins',
    name: '15.000 Moedas',
    subtitle: 'Caixa de Ouro Tático',
    priceBrl: 16.90,
    diamonds: 75,
    coins: 15000,
    highlightTag: '+75 DIMAS',
    accent: '#f59e0b',
  },
  {
    id: 'coins_40000',
    category: 'coins',
    name: '40.000 Moedas',
    subtitle: 'Reserva Estratégica',
    priceBrl: 38.90,
    diamonds: 200,
    coins: 40000,
    highlightTag: 'POPULAR',
    accent: '#d97706',
  },
  {
    id: 'coins_100000',
    category: 'coins',
    name: '100.000 Moedas',
    subtitle: 'Tesouro de Comandante',
    priceBrl: 79.90,
    diamonds: 520,
    coins: 100000,
    highlightTag: '+520 DIMAS',
    accent: '#eab308',
  },

  // === PLANOS VIP & ASSINATURAS ===
  {
    id: 'plan_weekly',
    category: 'plans',
    name: 'Assinatura Semanal VIP',
    subtitle: '7 dias de recompensas diárias',
    priceBrl: 9.90,
    diamonds: 450,
    coins: 5000,
    vipPlan: 'weekly',
    vipDays: 7,
    dailyDiamonds: 60,
    highlightTag: '7 DIAS',
    accent: '#38bdf8',
    perks: [
      '450 Diamantes liberados na hora',
      '5.000 Moedas extras no saldo',
      'Insígnia VIP Semanal no Lobby',
      'Bônus +20% XP em Ranqueadas',
    ],
  },
  {
    id: 'plan_monthly',
    category: 'plans',
    name: 'Assinatura Mensal Elite',
    subtitle: '30 dias + Passe Elite incluso',
    priceBrl: 34.90,
    diamonds: 2100,
    coins: 20000,
    grantElitePass: true,
    vipPlan: 'monthly',
    vipDays: 30,
    dailyDiamonds: 70,
    highlightTag: 'RECOMENDADO',
    accent: '#f59e0b',
    perks: [
      '2.100 Diamantes instantâneos',
      'Passe Elite Temporada 1 desbloqueado',
      '20.000 Moedas para skins e armas',
      'Insígnia VIP Ouro no Perfil & Lobby',
    ],
  },
  {
    id: 'plan_pro_supremo',
    category: 'plans',
    name: 'Plano Pro Supremo',
    subtitle: '90 dias de status Máximo',
    priceBrl: 89.90,
    diamonds: 5800,
    coins: 60000,
    grantElitePass: true,
    vipPlan: 'pro',
    vipDays: 90,
    dailyDiamonds: 100,
    highlightTag: 'VIP SUPREMO',
    accent: '#a855f7',
    perks: [
      '5.800 Diamantes instantâneos',
      'Passe Elite + 60.000 Moedas',
      'Tag VIP Supremo exclusiva no Perfil',
      'Prioridade em eventos & drops',
    ],
  },
];

export const BRAZILIAN_BANKS: BrazilianBankOption[] = [
  { id: 'nubank', code: '260', name: 'Nubank', shortName: 'NU', color: '#820AD1', textColor: '#ffffff', supportsPix: true, supportsTed: true },
  { id: 'itau', code: '341', name: 'Itaú Unibanco', shortName: 'ITAÚ', color: '#EC7000', textColor: '#ffffff', supportsPix: true, supportsTed: true },
  { id: 'bradesco', code: '237', name: 'Bradesco', shortName: 'BRAD', color: '#CC092F', textColor: '#ffffff', supportsPix: true, supportsTed: true },
  { id: 'bb', code: '001', name: 'Banco do Brasil', shortName: 'BB', color: '#F7D117', textColor: '#0038A8', supportsPix: true, supportsTed: true },
  { id: 'caixa', code: '104', name: 'Caixa Econômica', shortName: 'CAIXA', color: '#005CA9', textColor: '#ffffff', supportsPix: true, supportsTed: true },
  { id: 'santander', code: '033', name: 'Santander', shortName: 'SANT', color: '#EC0000', textColor: '#ffffff', supportsPix: true, supportsTed: true },
  { id: 'inter', code: '077', name: 'Banco Inter', shortName: 'INTER', color: '#FF7A00', textColor: '#ffffff', supportsPix: true, supportsTed: true },
  { id: 'c6', code: '336', name: 'C6 Bank', shortName: 'C6', color: '#18181B', textColor: '#ffffff', supportsPix: true, supportsTed: true },
  { id: 'picpay', code: '380', name: 'PicPay', shortName: 'PIC', color: '#11C76F', textColor: '#ffffff', supportsPix: true, supportsTed: false },
  { id: 'mercadopago', code: '323', name: 'Mercado Pago', shortName: 'MP', color: '#009EE3', textColor: '#ffffff', supportsPix: true, supportsTed: false },
  { id: 'pagbank', code: '290', name: 'PagBank', shortName: 'PAG', color: '#00A868', textColor: '#ffffff', supportsPix: true, supportsTed: true },
  { id: 'sicredi', code: '748', name: 'Sicredi', shortName: 'SICR', color: '#3FA110', textColor: '#ffffff', supportsPix: true, supportsTed: true },
  { id: 'sicoob', code: '756', name: 'Sicoob', shortName: 'SICO', color: '#003641', textColor: '#7DB61C', supportsPix: true, supportsTed: true },
  { id: 'btg', code: '208', name: 'BTG Pactual', shortName: 'BTG', color: '#001E62', textColor: '#ffffff', supportsPix: true, supportsTed: true },
];

export function getRechargeProductById(productId: string): RechargeProduct | undefined {
  return RECHARGE_CATALOG.find((p) => p.id === productId);
}

export function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// EMVCo TLV helper
function emvField(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${id}${len}${value}`;
}

// CRC16-CCITT (0xFFFF, polynomial 0x1021) per Banco Central PIX EMV specification
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function sanitizeAsciiUpper(input: string, maxLen: number): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .trim()
    .toUpperCase()
    .slice(0, maxLen);
}

/**
 * Builds a valid Banco Central EMVCo PIX BR Code (Copia e Cola / QR payload)
 * pointing directly to the registered PIX key 70581140214.
 */
export function buildPixBrCode(params: {
  amountBrl: number;
  txid: string;
  description?: string;
}): string {
  const cleanTxid = params.txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || 'MINIHEROPRO';
  const cleanDesc = params.description ? sanitizeAsciiUpper(params.description, 32) : '';

  const gui = emvField('00', 'br.gov.bcb.pix');
  const key = emvField('01', STORE_PIX_KEY);
  const desc = cleanDesc ? emvField('02', cleanDesc) : '';
  const merchantAccountInfo = emvField('26', `${gui}${key}${desc}`);

  const payloadWithoutCrc =
    emvField('00', '01') +
    emvField('01', '12') + // dynamic-style single payment indicator
    merchantAccountInfo +
    emvField('52', '0000') +
    emvField('53', '986') + // BRL
    emvField('54', params.amountBrl.toFixed(2)) +
    emvField('58', 'BR') +
    emvField('59', sanitizeAsciiUpper(STORE_MERCHANT_NAME, 25)) +
    emvField('60', sanitizeAsciiUpper(STORE_MERCHANT_CITY, 15)) +
    emvField('62', emvField('05', cleanTxid)) +
    '6304';

  return `${payloadWithoutCrc}${crc16Ccitt(payloadWithoutCrc)}`;
}

/**
 * Builds a formatted 47-digit Brazilian Boleto Linha Digitável + 44-digit barcode numeric string.
 */
export function buildBoletoData(amountBrl: number, orderSeed: string): {
  linhaDigitavel: string;
  barcodeDigits: string;
  dueDateIso: string;
  dueDatePtBr: string;
} {
  const due = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const dueDateIso = due.toISOString().slice(0, 10);
  const dueDatePtBr = due.toLocaleDateString('pt-BR');

  // Deterministic numeric sequence derived from orderSeed
  let hashNum = 0;
  for (let i = 0; i < orderSeed.length; i++) {
    hashNum = (hashNum * 31 + orderSeed.charCodeAt(i)) % 1000000000;
  }
  const seq = String(Math.abs(hashNum)).padStart(10, '7');
  const cents = String(Math.round(amountBrl * 100)).padStart(10, '0');
  const factor = String(1000 + (Math.floor(due.getTime() / 86400000) % 8999)).padStart(4, '0');

  const field1 = `2379${seq.slice(0, 1)}.${seq.slice(1, 5)}4`;
  const field2 = `${seq.slice(0, 5)}.${seq.slice(5, 10)}8`;
  const field3 = `70581.${STORE_PIX_KEY.slice(5, 11)}2`;
  const dv = String((Number(seq[0]) + Number(cents[cents.length - 1]) + 3) % 9 + 1);
  const field5 = `${factor}${cents}`;

  const linhaDigitavel = `${field1} ${field2} ${field3} ${dv} ${field5}`;
  const barcodeDigits = `2379${dv}${factor}${cents}${seq}${STORE_PIX_KEY.slice(0, 15)}`.slice(0, 44).padEnd(44, '0');

  return { linhaDigitavel, barcodeDigits, dueDateIso, dueDatePtBr };
}
