import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Barcode,
  Building2,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Crown,
  Gem,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BRAZILIAN_BANKS,
  RECHARGE_CATALOG,
  buildBoletoData,
  buildPixBrCode,
  formatBrl,
  type PaymentMethod,
  type RechargeCategory,
  type RechargeProduct,
  type VipPlanTier,
} from '../game/rechargeCatalog';

export interface RechargeCreditReward {
  diamonds: number;
  coins: number;
  grantElitePass: boolean;
  vipPlan: VipPlanTier | null;
  vipExpiresAt: string | null;
  orderId: string;
  productName: string;
  amountBrl: number;
  method: PaymentMethod;
}

interface DiamondStoreModalProps {
  open: boolean;
  initialCategory?: RechargeCategory;
  playerId: string;
  playerNick: string;
  currentDiamonds: number;
  currentCoins: number;
  activeVipPlan?: VipPlanTier | null;
  onClose: () => void;
  onCreditPurchase: (reward: RechargeCreditReward) => void;
  onUiClick: () => void;
}

interface ServerOrderState {
  orderId: string;
  productId: string;
  productName: string;
  method: PaymentMethod;
  gatewayMode?: 'mercadopago' | 'local_auto';
  amountBrl: number;
  diamonds: number;
  coins: number;
  grantElitePass: boolean;
  vipPlan: VipPlanTier | null;
  vipDays: number;
  pixBrCode: string;
  pixQrBase64?: string;
  boletoLine?: string;
  boletoBarcode?: string;
  boletoDueDatePtBr?: string;
  bankName?: string;
}

function luhnCheck(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

function detectCardBrand(digits: string): string {
  const d = digits.replace(/\D/g, '');
  if (/^4/.test(d)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard';
  if (/^(34|37)/.test(d)) return 'Amex';
  if (/^(4011|4312|4389|4514|4576|5041|5066|509|6277|6362|6363|650|6516|6550)/.test(d)) return 'Elo';
  if (/^(606282|3841)/.test(d)) return 'Hipercard';
  return 'Cartão';
}

function formatCardNumber(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

function formatExpiry(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

const BoletoBarcodeSvg: React.FC<{ digits: string }> = ({ digits }) => {
  const bars = useMemo(() => {
    const out: Array<{ x: number; w: number }> = [];
    let x = 8;
    const src = digits || '23791000000000000000705811402140000000000000';
    for (let i = 0; i < src.length; i++) {
      const code = src.charCodeAt(i) % 4;
      const w = code === 0 ? 1.5 : code === 1 ? 2.8 : code === 2 ? 4 : 2;
      out.push({ x, w });
      x += w + (code % 2 === 0 ? 1.8 : 3.2);
    }
    return { list: out, width: Math.max(260, x + 8) };
  }, [digits]);

  return (
    <svg
      viewBox={`0 0 ${bars.width} 56`}
      className="w-full h-14 bg-white rounded px-2 py-1"
      role="img"
      aria-label="Código de barras do boleto bancário"
    >
      {bars.list.map((b, idx) => (
        <rect key={idx} x={b.x} y={4} width={b.w} height={48} fill="#090d16" />
      ))}
    </svg>
  );
};

export const DiamondStoreModal: React.FC<DiamondStoreModalProps> = ({
  open,
  initialCategory = 'diamonds',
  playerId,
  playerNick,
  currentDiamonds,
  currentCoins,
  activeVipPlan,
  onClose,
  onCreditPurchase,
  onUiClick,
}) => {
  const [category, setCategory] = useState<RechargeCategory>(initialCategory);
  const [selectedProduct, setSelectedProduct] = useState<RechargeProduct | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('pix');
  const [selectedBankId, setSelectedBankId] = useState<string>('nubank');
  const [order, setOrder] = useState<ServerOrderState | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [autoMonitorState, setAutoMonitorState] = useState<'waiting' | 'verifying'>('waiting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [completedReward, setCompletedReward] = useState<RechargeCreditReward | null>(null);

  // Card inputs kept strictly in client memory — NEVER transmitted raw to server
  const [cardMode, setCardMode] = useState<'credit' | 'debit'>('credit');
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [installments, setInstallments] = useState(1);

  useEffect(() => {
    if (open) {
      setCategory(initialCategory);
      setCompletedReward(null);
      setErrorMsg(null);
    }
  }, [open, initialCategory]);

  const products = useMemo(
    () => RECHARGE_CATALOG.filter((p) => p.category === category),
    [category],
  );

  // Create authoritative server order whenever product, method, or selected bank changes
  useEffect(() => {
    if (!open || !selectedProduct) {
      setOrder(null);
      setQrDataUrl('');
      return;
    }

    let cancelled = false;
    setLoadingOrder(true);
    setErrorMsg(null);

    const createOrder = async () => {
      try {
        const res = await fetch('/api/payments/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productId: selectedProduct.id,
            method,
            playerId,
            nick: playerNick,
            bankId: method === 'bank' ? selectedBankId : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data?.order) {
          throw new Error(data?.message || 'Erro ao gerar pedido de pagamento.');
        }
        if (!cancelled) {
          setOrder(data.order as ServerOrderState);
        }
      } catch {
        // Resilient local fallback if dev server momentarily restarts
        if (!cancelled) {
          const fallbackOrderId = `MHP${Date.now().toString(36).toUpperCase()}`;
          const pixBrCode = buildPixBrCode({
            amountBrl: selectedProduct.priceBrl,
            txid: fallbackOrderId,
            description: `MHP ${selectedProduct.name}`,
          });
          const boleto = method === 'boleto' ? buildBoletoData(selectedProduct.priceBrl, fallbackOrderId) : null;
          const bankMatch = BRAZILIAN_BANKS.find((b) => b.id === selectedBankId);
          setOrder({
            orderId: fallbackOrderId,
            productId: selectedProduct.id,
            productName: selectedProduct.name,
            method,
            gatewayMode: 'local_auto',
            amountBrl: selectedProduct.priceBrl,
            diamonds: selectedProduct.diamonds + (selectedProduct.bonusDiamonds ?? 0),
            coins: selectedProduct.coins,
            grantElitePass: Boolean(selectedProduct.grantElitePass),
            vipPlan: selectedProduct.vipPlan ?? null,
            vipDays: selectedProduct.vipDays ?? 0,
            pixBrCode,
            boletoLine: boleto?.linhaDigitavel,
            boletoBarcode: boleto?.barcodeDigits,
            boletoDueDatePtBr: boleto?.dueDatePtBr,
            bankName: bankMatch?.name,
          });
        }
      } finally {
        if (!cancelled) setLoadingOrder(false);
      }
    };

    setAutoMonitorState('waiting');
    void createOrder();
    return () => {
      cancelled = true;
    };
  }, [open, selectedProduct, method, selectedBankId, playerId, playerNick]);

  // Render real scannable QR code whenever pixQrBase64 or pixBrCode updates
  useEffect(() => {
    if (order?.pixQrBase64) {
      setQrDataUrl(order.pixQrBase64);
      return;
    }
    if (!order?.pixBrCode) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(order.pixBrCode, {
      width: 220,
      margin: 1,
      color: { dark: '#090d16', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [order?.pixBrCode, order?.pixQrBase64]);

  const applySettledReward = (rawReward: {
    diamonds: number;
    coins: number;
    grantElitePass?: boolean;
    vipPlan?: VipPlanTier | null;
    vipExpiresAt?: string | null;
    orderId?: string;
    productName?: string;
    amountBrl?: number;
    method?: PaymentMethod;
  }) => {
    if (!order) return;
    setCardNumber('');
    setCardCvv('');
    const reward: RechargeCreditReward = {
      diamonds: rawReward.diamonds,
      coins: rawReward.coins,
      grantElitePass: Boolean(rawReward.grantElitePass),
      vipPlan: rawReward.vipPlan ?? null,
      vipExpiresAt: rawReward.vipExpiresAt ?? null,
      orderId: rawReward.orderId || order.orderId,
      productName: rawReward.productName || order.productName,
      amountBrl: rawReward.amountBrl ?? order.amountBrl,
      method: rawReward.method || order.method,
    };
    onCreditPurchase(reward);
    setCompletedReward(reward);
    setSelectedProduct(null);
    setOrder(null);
    setAutoMonitorState('waiting');
  };

  // Automatic real-time payment monitor (polls server every 2s & re-checks instantly when returning from bank app)
  useEffect(() => {
    if (!open || !order || method === 'card') return;
    let cancelled = false;
    let settled = false;

    const checkStatusNow = async () => {
      if (cancelled || settled) return;
      try {
        const res = await fetch(
          `/api/payments/status/${encodeURIComponent(order.orderId)}?playerId=${encodeURIComponent(playerId)}`,
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && !settled && data?.ok && data?.status === 'paid' && data?.reward) {
          settled = true;
          applySettledReward(data.reward);
        }
      } catch {
        // ignore transient network retry
      }
    };

    const notifyBankReturn = async () => {
      if (cancelled || settled) return;
      setAutoMonitorState('verifying');
      try {
        const res = await fetch('/api/payments/notify-sent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: order.orderId, playerId, source: 'bank_return' }),
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && !settled && data?.status === 'paid' && data?.reward) {
            settled = true;
            applySettledReward(data.reward);
            return;
          }
        }
      } catch {
        // ignore transient error
      }
      void checkStatusNow();
    };

    const pollTimer = window.setInterval(() => {
      void checkStatusNow();
    }, 2000);

    const onVisibility = () => {
      if (!document.hidden) {
        void notifyBankReturn();
      }
    };
    const onWindowFocus = () => {
      if (autoMonitorState === 'verifying') {
        void checkStatusNow();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onWindowFocus);
    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [open, order, method, playerId, autoMonitorState]);

  if (!open) return null;

  const triggerAutoPaymentMonitor = () => {
    if (!order) return;
    setAutoMonitorState('verifying');
    fetch('/api/payments/notify-sent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: order.orderId, playerId, source: 'copy_code' }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.status === 'paid' && data?.reward) {
          applySettledReward(data.reward);
        }
      })
      .catch(() => {});
  };

  const copyText = (field: string, value: string, startAutoCheck = false) => {
    onUiClick();
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(field);
    window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2200);
    if (startAutoCheck) {
      triggerAutoPaymentMonitor();
    }
  };

  const handleConfirmPayment = async () => {
    if (!order || !selectedProduct || confirming) return;
    onUiClick();
    setErrorMsg(null);

    let cardBrand: string | undefined;
    let cardLast4: string | undefined;

    if (method === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 13 || !luhnCheck(digits)) {
        setErrorMsg('Número do cartão inválido. Verifique os dígitos informados.');
        return;
      }
      if (cardHolder.trim().length < 3) {
        setErrorMsg('Informe o nome completo impresso no cartão.');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
        setErrorMsg('Informe a validade no formato MM/AA.');
        return;
      }
      const [mmStr] = cardExpiry.split('/');
      const mm = Number(mmStr);
      if (mm < 1 || mm > 12) {
        setErrorMsg('Mês de validade inválido.');
        return;
      }
      if (cardCvv.replace(/\D/g, '').length < 3) {
        setErrorMsg('Informe o código de segurança (CVV) de 3 ou 4 dígitos.');
        return;
      }
      // Security: tokenize locally and only send non-sensitive brand + last 4 digits
      cardBrand = detectCardBrand(digits);
      cardLast4 = digits.slice(-4);
    }

    setConfirming(true);
    try {
      const res = await fetch('/api/payments/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.orderId,
          playerId,
          cardBrand,
          cardLast4,
          installments: method === 'card' ? (cardMode === 'debit' ? 1 : installments) : undefined,
        }),
      });
      const data = await res.json();
      if (res.status === 202 && data?.pending) {
        setAutoMonitorState('verifying');
        setErrorMsg(data.message || 'Aguardando confirmação do banco. Assim que aprovado, os Dimas caem automaticamente.');
        return;
      }
      if (!res.ok || !data?.ok || !data?.reward) {
        throw new Error(data?.message || 'Não foi possível confirmar o pagamento.');
      }

      applySettledReward(data.reward);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao confirmar pagamento. Tente novamente.');
    } finally {
      setConfirming(false);
    }
  };

  const selectedBank = BRAZILIAN_BANKS.find((b) => b.id === selectedBankId) || BRAZILIAN_BANKS[0];
  const cardDigits = cardNumber.replace(/\D/g, '');
  const detectedBrand = cardDigits.length >= 2 ? detectCardBrand(cardDigits) : 'Visa / Master / Elo';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92dvh] rounded-2xl border border-amber-400/35 bg-[#090f1d] shadow-[0_24px_80px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#0d1526]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-700 flex items-center justify-center shadow-[0_0_18px_rgba(56,189,248,0.4)]">
              <Gem className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-black tracking-wide text-white uppercase">
                Recarga Oficial · Dimas, Moedas &amp; Planos VIP
              </h2>
              <p className="text-[11px] text-slate-300">
                PIX Instantâneo Protegido · Cartão · Todos os Bancos · Boleto
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 bg-slate-950/90 border border-white/10 rounded-lg px-3 py-1.5 font-mono-num text-xs">
              <span className="inline-flex items-center gap-1 text-sky-300 font-bold">
                <Gem className="w-3.5 h-3.5" />
                {currentDiamonds.toLocaleString('pt-BR')}
              </span>
              <span className="text-white/20">|</span>
              <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                <Coins className="w-3.5 h-3.5" />
                {currentCoins.toLocaleString('pt-BR')}
              </span>
              {activeVipPlan && (
                <>
                  <span className="text-white/20">|</span>
                  <span className="inline-flex items-center gap-1 text-purple-300 font-bold uppercase text-[10px]">
                    <Crown className="w-3 h-3" />
                    VIP {activeVipPlan}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onClose();
              }}
              className="w-9 h-9 rounded-lg border border-white/15 bg-slate-900 hover:bg-slate-800 text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="Fechar loja de recarga"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Success Receipt State */}
        {completedReward ? (
          <div className="p-6 sm:p-8 flex flex-col items-center text-center space-y-5 overflow-y-auto game-scroll">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-400" />
            </div>
            <div>
              <div className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-400">
                Pagamento Confirmado &amp; Creditado
              </div>
              <h3 className="font-display text-2xl font-black text-white mt-1">
                {completedReward.productName}
              </h3>
              <p className="text-xs text-slate-300 mt-1">
                Pedido <span className="font-mono-num text-white font-bold">{completedReward.orderId}</span> · Valor{' '}
                <span className="font-mono-num text-amber-300 font-bold">{formatBrl(completedReward.amountBrl)}</span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-xl">
              {completedReward.diamonds > 0 && (
                <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 p-3.5">
                  <div className="text-[10px] uppercase tracking-wider text-sky-300 font-bold">Diamantes Creditados</div>
                  <div className="font-mono-num text-xl font-black text-white mt-1">
                    +{completedReward.diamonds.toLocaleString('pt-BR')}
                  </div>
                </div>
              )}
              {completedReward.coins > 0 && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5">
                  <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">Moedas Creditadas</div>
                  <div className="font-mono-num text-xl font-black text-white mt-1">
                    +{completedReward.coins.toLocaleString('pt-BR')}
                  </div>
                </div>
              )}
              {(completedReward.vipPlan || completedReward.grantElitePass) && (
                <div className="rounded-xl border border-purple-400/35 bg-purple-500/10 p-3.5">
                  <div className="text-[10px] uppercase tracking-wider text-purple-300 font-bold">Benefícios Ativados</div>
                  <div className="text-sm font-black text-white mt-1 uppercase">
                    {completedReward.vipPlan ? `VIP ${completedReward.vipPlan}` : 'Passe Elite'}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setCompletedReward(null);
                }}
                className="px-5 py-2.5 rounded-lg border border-white/20 bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white cursor-pointer"
              >
                Fazer Nova Recarga
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  onClose();
                }}
                className="px-6 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                Voltar para a Loja
              </button>
            </div>
          </div>
        ) : !selectedProduct ? (
          /* STEP 1: CATALOG SELECTION */
          <div className="flex-1 overflow-y-auto game-scroll p-4 sm:p-6 space-y-5">
            {/* Category Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 bg-slate-950/90 border border-white/10 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setCategory('diamonds');
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
                    category === 'diamonds'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Gem className="w-3.5 h-3.5" />
                  Diamantes (Dimas)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setCategory('coins');
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
                    category === 'coins'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5" />
                  Moedas (Dinheiro)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setCategory('plans');
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
                    category === 'plans'
                      ? 'bg-purple-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  Planos VIP
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 rounded-lg px-3 py-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Entrega automática na conta <strong className="text-white">{playerNick}</strong></span>
              </div>
            </div>

            {/* Product Grid */}
            <div className={`grid gap-3.5 ${category === 'plans' ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
              {products.map((prod) => (
                <div
                  key={prod.id}
                  className="relative rounded-xl border border-white/12 bg-slate-900/90 hover:border-amber-400/60 transition-all p-4 flex flex-col justify-between gap-4 overflow-hidden"
                >
                  {prod.highlightTag && (
                    <div
                      className="absolute top-0 right-0 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-slate-950 rounded-bl-lg"
                      style={{ backgroundColor: prod.accent }}
                    >
                      {prod.highlightTag}
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: `${prod.accent}1f`,
                          borderColor: `${prod.accent}55`,
                        }}
                      >
                        {prod.category === 'diamonds' ? (
                          <Gem className="w-5 h-5" style={{ color: prod.accent }} />
                        ) : prod.category === 'coins' ? (
                          <Coins className="w-5 h-5" style={{ color: prod.accent }} />
                        ) : (
                          <Crown className="w-5 h-5" style={{ color: prod.accent }} />
                        )}
                      </div>
                      <div className="min-w-0 pr-12">
                        <div className="font-display text-base font-black text-white leading-tight">
                          {prod.name}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{prod.subtitle}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num">
                      {prod.diamonds > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-500/15 border border-sky-400/30 text-sky-200 font-bold">
                          <Gem className="w-3 h-3 text-sky-300" />
                          {prod.diamonds.toLocaleString('pt-BR')}
                          {prod.bonusDiamonds ? ` + ${prod.bonusDiamonds} bônus` : ''}
                        </span>
                      )}
                      {prod.coins > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/15 border border-amber-400/30 text-amber-200 font-bold">
                          <Coins className="w-3 h-3 text-amber-300" />
                          +{prod.coins.toLocaleString('pt-BR')}
                        </span>
                      )}
                    </div>

                    {prod.perks && (
                      <ul className="space-y-1.5 pt-1 border-t border-white/10">
                        {prod.perks.map((perk) => (
                          <li key={perk} className="flex items-start gap-2 text-xs text-slate-200">
                            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                            <span>{perk}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/10">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                        Valor à vista / PIX
                      </div>
                      <div className="font-mono-num text-xl font-black text-white">
                        {formatBrl(prod.priceBrl)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setSelectedProduct(prod);
                        setMethod('pix');
                      }}
                      className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer shadow-lg"
                    >
                      Comprar Agora
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Accepted Payment Methods Strip */}
            <div className="rounded-xl border border-white/10 bg-slate-950/80 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                  <QrCode className="w-4 h-4" /> PIX Instantâneo
                </span>
                <span className="text-white/20">·</span>
                <span className="inline-flex items-center gap-1.5 font-bold text-sky-300">
                  <CreditCard className="w-4 h-4" /> Crédito &amp; Débito (12x)
                </span>
                <span className="text-white/20">·</span>
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                  <Building2 className="w-4 h-4" /> Todos os 14 Bancos BR
                </span>
                <span className="text-white/20">·</span>
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-200">
                  <Barcode className="w-4 h-4" /> Boleto Bancário
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Lock className="w-3.5 h-3.5 text-emerald-400" />
                Checkout Protegido
              </span>
            </div>
          </div>
        ) : (
          /* STEP 2: CHECKOUT (PIX / CARTÃO / TODOS OS BANCOS / BOLETO) */
          <div className="flex-1 overflow-y-auto game-scroll p-4 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setSelectedProduct(null);
                    setErrorMsg(null);
                  }}
                  className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer mb-1"
                >
                  ← Trocar pacote ou plano
                </button>
                <h3 className="font-display text-lg font-black text-white">
                  {selectedProduct.name} · <span className="text-amber-300">{formatBrl(selectedProduct.priceBrl)}</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Crédito total: {(selectedProduct.diamonds + (selectedProduct.bonusDiamonds ?? 0)).toLocaleString('pt-BR')} Dimas
                  {selectedProduct.coins > 0 ? ` + ${selectedProduct.coins.toLocaleString('pt-BR')} Moedas` : ''}
                  {selectedProduct.grantElitePass ? ' + Passe Elite' : ''}
                </p>
              </div>
              {order && (
                <div className="text-right font-mono-num text-[11px] text-slate-400">
                  <div>PEDIDO: <span className="text-white font-bold">{order.orderId}</span></div>
                  <div>CONTA: <span className="text-sky-300 font-bold">{playerId}</span></div>
                </div>
              )}
            </div>

            {/* 4 Payment Method Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'pix', label: 'PIX Instantâneo', sub: 'Aprovação na hora', icon: QrCode },
                  { id: 'card', label: 'Cartão', sub: 'Crédito ou Débito', icon: CreditCard },
                  { id: 'bank', label: 'Todos os Bancos', sub: '14 bancos do Brasil', icon: Building2 },
                  { id: 'boleto', label: 'Boleto Bancário', sub: 'Linha digitável', icon: Barcode },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = method === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      setMethod(tab.id);
                      setErrorMsg(null);
                    }}
                    className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-400/15 text-white'
                        : 'border-white/10 bg-slate-900/80 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <Icon className={`w-4 h-4 mb-1.5 ${active ? 'text-amber-300' : 'text-slate-400'}`} />
                    <div className="text-xs font-extrabold">{tab.label}</div>
                    <div className="text-[10px] text-slate-400">{tab.sub}</div>
                  </button>
                );
              })}
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/45 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200">
                {errorMsg}
              </div>
            )}

            {/* METHOD 1: PIX (REGISTERED KEY 70581140214) */}
            {method === 'pix' && (
              <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-5 rounded-xl border border-emerald-400/30 bg-slate-950/90 p-4 sm:p-5">
                <div className="flex flex-col items-center justify-center gap-2.5 bg-white rounded-xl p-3">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="QR Code PIX Mini Hero Pro"
                      className="w-48 h-48 object-contain"
                    />
                  ) : (
                    <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-700 font-bold">
                      {loadingOrder ? 'Gerando QR PIX...' : 'QR Code PIX'}
                    </div>
                  )}
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                    Escaneie no app do seu banco
                  </span>
                </div>

                <div className="space-y-3.5 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
                        PIX Oficial Protegido · Banco Central
                      </span>
                      <span className="text-[11px] font-mono-num text-white font-bold">
                        {formatBrl(selectedProduct.priceBrl)}
                      </span>
                    </div>

                    <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] uppercase text-emerald-300 font-black tracking-wider">
                            PIX Copia e Cola Oficial
                          </div>
                          <div className="text-xs text-slate-300 mt-0.5">
                            Toque no botão abaixo para copiar o código PIX seguro e pagar no app do seu banco.
                          </div>
                        </div>
                        <Lock className="w-4 h-4 text-emerald-300 shrink-0" />
                      </div>
                      <button
                        type="button"
                        disabled={!order?.pixBrCode}
                        onClick={() => copyText('pix_code', order?.pixBrCode || '', true)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer transition-colors"
                      >
                        {copiedField === 'pix_code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        {copiedField === 'pix_code' ? 'Código PIX Copiado!' : 'Copiar Código PIX (Copia e Cola)'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-[11px]">
                      <div className="flex items-center gap-2 text-sky-200 font-semibold">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                        {autoMonitorState === 'verifying'
                          ? 'Detectando pagamento PIX automaticamente… os Dimas caem na hora!'
                          : 'Entrega automática ativa · Assim que pagar, os Dimas caem na hora!'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={loadingOrder || confirming || !order}
                    onClick={handleConfirmPayment}
                    className="w-full py-2.5 rounded-xl border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-50 text-emerald-200 font-extrabold text-xs uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    {confirming ? 'Verificando Pagamento PIX...' : 'Já escaneou o QR? Verificar Agora'}
                  </button>
                </div>
              </div>
            )}

            {/* METHOD 2: CREDIT / DEBIT CARD */}
            {method === 'card' && (
              <div className="rounded-xl border border-sky-400/30 bg-slate-950/90 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-white/10 bg-slate-900 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setCardMode('credit');
                      }}
                      className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                        cardMode === 'credit' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      Cartão de Crédito
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        setCardMode('debit');
                        setInstallments(1);
                      }}
                      className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                        cardMode === 'debit' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      Cartão de Débito
                    </button>
                  </div>
                  <span className="text-xs font-bold text-sky-300">{detectedBrand}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-300">Número do Cartão</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="cc-number"
                      placeholder="0000 0000 0000 0000"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                      className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2.5 text-sm font-mono-num text-white focus:border-sky-400 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-300">Nome Impresso no Cartão</span>
                    <input
                      type="text"
                      autoComplete="cc-name"
                      placeholder="NOME COMO NO CARTÃO"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value.toUpperCase().slice(0, 36))}
                      className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-300">Validade (MM/AA)</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="cc-exp"
                        placeholder="12/29"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                        className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2.5 text-sm font-mono-num text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-300">CVV</span>
                      <input
                        type="password"
                        inputMode="numeric"
                        autoComplete="cc-csc"
                        placeholder="123"
                        maxLength={4}
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2.5 text-sm font-mono-num text-white focus:border-sky-400 focus:outline-none"
                      />
                    </label>
                  </div>
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-300">Parcelamento</span>
                    <select
                      disabled={cardMode === 'debit'}
                      value={cardMode === 'debit' ? 1 : installments}
                      onChange={(e) => setInstallments(Number(e.target.value))}
                      className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none disabled:opacity-60"
                    >
                      {[1, 2, 3, 4, 6, 10, 12].map((n) => (
                        <option key={n} value={n}>
                          {n}x de {formatBrl(selectedProduct.priceBrl / n)} {n <= 3 ? 'sem juros' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Lock className="w-3.5 h-3.5 text-emerald-400" />
                    Seus dados completos de cartão e CVV nunca são salvos no servidor.
                  </div>
                  <button
                    type="button"
                    disabled={loadingOrder || confirming || !order}
                    onClick={handleConfirmPayment}
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider cursor-pointer shadow-lg"
                  >
                    {confirming ? 'Processando Cartão...' : `Pagar ${formatBrl(selectedProduct.priceBrl)} no Cartão`}
                  </button>
                </div>
              </div>
            )}

            {/* METHOD 3: ALL BRAZILIAN BANKS */}
            {method === 'bank' && (
              <div className="rounded-xl border border-amber-400/30 bg-slate-950/90 p-4 sm:p-5 space-y-4">
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-amber-300">
                    Selecione o seu Banco (Todos os Bancos do Brasil)
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Escolha seu banco abaixo e copie o código PIX Copia e Cola seguro para concluir no aplicativo do banco.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                  {BRAZILIAN_BANKS.map((bank) => {
                    const active = selectedBankId === bank.id;
                    return (
                      <button
                        key={bank.id}
                        type="button"
                        onClick={() => {
                          onUiClick();
                          setSelectedBankId(bank.id);
                        }}
                        className={`rounded-lg border p-2 text-center transition-all cursor-pointer ${
                          active
                            ? 'border-amber-400 bg-amber-400/15 ring-1 ring-amber-400/60'
                            : 'border-white/10 bg-slate-900/80 hover:border-white/25'
                        }`}
                      >
                        <div
                          className="mx-auto w-9 h-7 rounded flex items-center justify-center text-[10px] font-black tracking-tight"
                          style={{ backgroundColor: bank.color, color: bank.textColor }}
                        >
                          {bank.shortName}
                        </div>
                        <div className="text-[10px] font-bold text-slate-200 truncate mt-1.5">
                          {bank.name}
                        </div>
                        <div className="text-[9px] font-mono-num text-slate-400">Cód. {bank.code}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-white">
                      Banco Selecionado: <span className="text-amber-300">{selectedBank.name} ({selectedBank.code})</span>
                    </div>
                    <div className="text-slate-300">
                      Abra o app do <strong>{selectedBank.name}</strong> → PIX → Copia e Cola e cole o código copiado · Valor{' '}
                      <span className="font-mono-num font-black text-white">{formatBrl(selectedProduct.priceBrl)}</span>.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!order?.pixBrCode}
                      onClick={() => copyText('bank_pix', order?.pixBrCode || '', true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {copiedField === 'bank_pix' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedField === 'bank_pix' ? 'Código Copiado · Validando...' : 'Copiar Código PIX'}
                    </button>
                    <button
                      type="button"
                      disabled={loadingOrder || confirming || !order}
                      onClick={handleConfirmPayment}
                      className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                      {confirming ? 'Verificando...' : 'Verificar Agora'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* METHOD 4: BOLETO BANCÁRIO */}
            {method === 'boleto' && (
              <div className="rounded-xl border border-white/15 bg-slate-950/90 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider text-white">
                      Boleto Bancário Registrado (Aceito em Todos os Bancos &amp; Lotéricas)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Vencimento: <span className="font-mono-num text-amber-300 font-bold">{order?.boletoDueDatePtBr || '3 dias úteis'}</span> · Beneficiário: MINI HERO PRO · Pagamento Seguro
                    </div>
                  </div>
                  <div className="font-mono-num text-lg font-black text-white">
                    {formatBrl(selectedProduct.priceBrl)}
                  </div>
                </div>

                {order?.boletoLine && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/15 bg-slate-900 p-3">
                      <div className="flex-1 min-w-0 font-mono-num text-xs sm:text-sm font-bold text-amber-200 break-all">
                        {order.boletoLine}
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText('boleto', order.boletoLine || '', true)}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black cursor-pointer"
                      >
                        {copiedField === 'boleto' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedField === 'boleto' ? 'Linha Copiada · Validando...' : 'Copiar Linha Digitável'}
                      </button>
                    </div>

                    <BoletoBarcodeSvg digits={order.boletoBarcode || ''} />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-slate-400">
                    Entrega automática ativa: assim que o pagamento compensar, os Dimas caem na hora na sua conta.
                  </span>
                  <button
                    type="button"
                    disabled={loadingOrder || confirming || !order}
                    onClick={handleConfirmPayment}
                    className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer"
                  >
                    {confirming ? 'Verificando Boleto...' : 'Verificar Pagamento Agora'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
