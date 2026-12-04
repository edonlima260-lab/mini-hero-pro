import React, { useState } from 'react';
import { CheckCircle2, Coins, Diamond, Gift, KeyRound, Mail, Sparkles, X } from 'lucide-react';
import {
  ACTIVE_CODIGUINS,
  OFFICIAL_MAILBOX_ITEMS,
  type CodiguinDef,
  type LobbyMailItem,
  type LobbyMailboxState,
  findCodiguinByCode,
  normalizeCodiguinInput,
} from '../game/lobbySystems';

interface MailboxCodiguinModalProps {
  mailboxState: LobbyMailboxState;
  initialTab?: 'mail' | 'codiguin';
  onClaimMail: (item: LobbyMailItem) => void;
  onClaimAllMail: () => void;
  onRedeemCodiguin: (def: CodiguinDef) => { ok: boolean; message: string };
  onClose: () => void;
  onUiClick: () => void;
}

export const MailboxCodiguinModal: React.FC<MailboxCodiguinModalProps> = ({
  mailboxState,
  initialTab = 'mail',
  onClaimMail,
  onClaimAllMail,
  onRedeemCodiguin,
  onClose,
  onUiClick,
}) => {
  const [tab, setTab] = useState<'mail' | 'codiguin'>(initialTab);
  const [codeInput, setCodeInput] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const claimedSet = new Set(mailboxState.claimedMailIds);
  const redeemedSet = new Set(mailboxState.redeemedCodes);
  const unclaimedCount = OFFICIAL_MAILBOX_ITEMS.filter((m) => !claimedSet.has(m.id)).length;

  const handleSubmitCode = (e: React.FormEvent) => {
    e.preventDefault();
    onUiClick();
    const cleaned = normalizeCodiguinInput(codeInput);
    if (!cleaned) {
      setStatusMsg({ ok: false, text: 'Digite um Codiguin válido para resgatar.' });
      return;
    }
    if (redeemedSet.has(cleaned)) {
      setStatusMsg({ ok: false, text: `O código ${cleaned} já foi resgatado nesta conta.` });
      return;
    }
    const found = findCodiguinByCode(cleaned);
    if (!found) {
      setStatusMsg({
        ok: false,
        text: `Código "${cleaned}" inválido ou expirado. Experimente o código do evento: NATAL2026.`,
      });
      return;
    }
    const res = onRedeemCodiguin(found);
    setStatusMsg({ ok: res.ok, text: res.message });
    if (res.ok) {
      setCodeInput('');
    }
  };

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/90 flex items-center justify-center p-3 sm:p-5 pointer-events-auto">
      <div className="w-full max-w-2xl rounded-2xl bg-[#0b1322] border border-amber-400/40 shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100 flex flex-col max-h-[90dvh]">
        {/* Header */}
        <header className="px-5 py-4 bg-[#101b30] border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/18 border border-amber-300/45 flex items-center justify-center text-amber-300 shrink-0">
              {tab === 'mail' ? <Mail className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-black text-white truncate">
                Correio Oficial &amp; Codiguin
              </h2>
              <div className="text-xs text-slate-400 font-mono-num">
                {unclaimedCount > 0
                  ? `${unclaimedCount} presentes aguardando resgate`
                  : 'Todos os presentes do correio resgatados'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080e1a] border border-white/10">
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setTab('mail');
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  tab === 'mail' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Correio ({unclaimedCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setTab('codiguin');
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  tab === 'codiguin' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Resgatar Codiguin
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onUiClick();
                onClose();
              }}
              className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer transition-colors shrink-0"
              aria-label="Fechar Correio e Codiguin"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto game-scroll flex-1 space-y-3">
          {tab === 'mail' ? (
            <>
              {OFFICIAL_MAILBOX_ITEMS.map((mail) => {
                const isClaimed = claimedSet.has(mail.id);
                return (
                  <div
                    key={mail.id}
                    className={`rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isClaimed
                        ? 'bg-[#0c1424] border-white/8 opacity-75'
                        : 'bg-[#101c33] border-amber-400/35'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-[11px] text-slate-400 flex items-center gap-2">
                        <span className="font-semibold text-amber-300">{mail.sender}</span>
                        <span aria-hidden="true">·</span>
                        <span>{mail.dateLabel}</span>
                      </div>
                      <h3 className="font-display text-sm sm:text-base font-extrabold text-white">
                        {mail.title}
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed">{mail.body}</p>
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-mono-num font-bold">
                        {mail.diamonds > 0 && (
                          <span className="inline-flex items-center gap-1 text-sky-300">
                            <Diamond className="w-3.5 h-3.5" />+{mail.diamonds} Dimas
                          </span>
                        )}
                        {mail.coins > 0 && (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <Coins className="w-3.5 h-3.5" />+{mail.coins} Ouro
                          </span>
                        )}
                        {mail.xp > 0 && <span className="text-emerald-300">+{mail.xp} XP</span>}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isClaimed}
                      onClick={() => {
                        onUiClick();
                        onClaimMail(mail);
                      }}
                      className={`h-10 px-4 rounded-xl text-xs font-display font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                        isClaimed
                          ? 'bg-emerald-950/50 border border-emerald-400/30 text-emerald-300 cursor-default'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                      }`}
                    >
                      {isClaimed ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Resgatado</span>
                        </>
                      ) : (
                        <>
                          <Gift className="w-4 h-4" />
                          <span>Resgatar</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleSubmitCode} className="space-y-3">
                <label className="block text-xs font-semibold text-slate-300">
                  Digite seu código promocional (Codiguin) oficial:
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="Ex: NATAL2026"
                    maxLength={24}
                    className="flex-1 h-12 px-4 rounded-xl bg-[#070d18] border border-white/15 focus:border-amber-400 focus:outline-none font-mono-num text-sm sm:text-base font-bold tracking-widest text-white placeholder:text-slate-500 uppercase"
                  />
                  <button
                    type="submit"
                    className="h-12 px-6 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-display text-xs sm:text-sm font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Resgatar Código</span>
                  </button>
                </div>
              </form>

              {statusMsg && (
                <div
                  className={`rounded-xl px-4 py-3 border text-xs sm:text-sm font-semibold ${
                    statusMsg.ok
                      ? 'bg-emerald-950/50 border-emerald-400/40 text-emerald-200'
                      : 'bg-rose-950/50 border-rose-400/40 text-rose-200'
                  }`}
                >
                  {statusMsg.text}
                </div>
              )}

              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <div className="text-xs font-bold text-slate-300">
                  Códigos Ativos da Temporada (toque para preencher):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ACTIVE_CODIGUINS.map((c) => {
                    const used = redeemedSet.has(c.code);
                    return (
                      <button
                        key={c.code}
                        type="button"
                        disabled={used}
                        onClick={() => {
                          onUiClick();
                          setCodeInput(c.code);
                          setStatusMsg(null);
                        }}
                        className={`text-left rounded-xl p-3 border transition-colors ${
                          used
                            ? 'bg-[#0b1220] border-white/8 opacity-60 cursor-default'
                            : 'bg-[#0f1a2e] hover:bg-[#162440] border-white/12 hover:border-amber-400/50 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num text-xs font-black tracking-wider text-amber-300">
                            {c.code}
                          </span>
                          <span className={`text-[11px] font-bold ${used ? 'text-emerald-400' : 'text-sky-300'}`}>
                            {used ? 'Já resgatado' : 'Usar código'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-300 mt-1">
                          {c.title} · +{c.diamonds} Dimas · +{c.coins} Ouro
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {tab === 'mail' && unclaimedCount > 0 && (
          <footer className="px-5 py-3.5 bg-[#0e1728] border-t border-white/10 flex items-center justify-between gap-3 shrink-0">
            <span className="text-xs text-slate-300">
              Resgate todos os presentes pendentes de uma vez.
            </span>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onClaimAllMail();
              }}
              className="h-10 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs font-black uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap"
            >
              Resgatar Tudo ({unclaimedCount})
            </button>
          </footer>
        )}
      </div>
    </div>
  );
};
