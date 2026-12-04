import React from 'react';
import { CalendarCheck2, CheckCircle2, Coins, Crown, Diamond, Gift, Sparkles, X } from 'lucide-react';
import {
  DAILY_CHECKIN_DAYS,
  type DailyCheckinDayDef,
  type DailyCheckinState,
  canClaimDailyCheckinToday,
  getNextDailyCheckinIndex,
} from '../game/lobbySystems';

interface DailyCheckinModalProps {
  checkinState: DailyCheckinState;
  onClaimToday: (dayDef: DailyCheckinDayDef) => void;
  onClose: () => void;
  onUiClick: () => void;
}

export const DailyCheckinModal: React.FC<DailyCheckinModalProps> = ({
  checkinState,
  onClaimToday,
  onClose,
  onUiClick,
}) => {
  const canClaim = canClaimDailyCheckinToday(checkinState);
  const effectiveClaimedDays = checkinState.claimedDays >= 7 && canClaim ? 0 : checkinState.claimedDays;
  const nextIndex = getNextDailyCheckinIndex(checkinState);
  const todayDef = DAILY_CHECKIN_DAYS[nextIndex];

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/90 flex items-center justify-center p-3 sm:p-5 pointer-events-auto">
      <div className="w-full max-w-2xl rounded-2xl bg-[#0b1322] border border-amber-400/40 shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100 flex flex-col max-h-[90dvh]">
        {/* Header */}
        <header className="px-5 py-4 bg-[#101b30] border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/18 border border-amber-300/45 flex items-center justify-center text-amber-300 shrink-0">
              <CalendarCheck2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-black text-white truncate">
                Check-in Diário · 7 Dias
              </h2>
              <div className="text-xs text-slate-400 flex items-center gap-2 font-mono-num">
                <span>Progresso: {effectiveClaimedDays}/7 dias</span>
                <span aria-hidden="true">·</span>
                <span>{canClaim ? 'Recompensa de hoje disponível' : 'Volte amanhã para o próximo prêmio'}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onUiClick();
              onClose();
            }}
            className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer transition-colors shrink-0"
            aria-label="Fechar Check-in Diário"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto game-scroll">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {DAILY_CHECKIN_DAYS.slice(0, 6).map((item, idx) => {
              const isClaimed = idx < effectiveClaimedDays;
              const isTodayTarget = canClaim && idx === nextIndex;
              return (
                <div
                  key={item.day}
                  className={`relative rounded-xl p-3 border transition-colors ${
                    isTodayTarget
                      ? 'bg-amber-500/15 border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.22)]'
                      : isClaimed
                        ? 'bg-emerald-950/35 border-emerald-400/35'
                        : 'bg-[#0f192d] border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className={isTodayTarget ? 'text-amber-300' : isClaimed ? 'text-emerald-300' : 'text-slate-400'}>
                      Dia {item.day}
                    </span>
                    {isClaimed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : isTodayTarget ? (
                      <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                    ) : null}
                  </div>

                  <div className="mt-2 font-display text-sm font-extrabold text-white">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    {item.subtitle}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-mono-num font-bold">
                    {item.coins > 0 && (
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Coins className="w-3.5 h-3.5" />+{item.coins}
                      </span>
                    )}
                    {item.diamonds > 0 && (
                      <span className="inline-flex items-center gap-1 text-sky-300">
                        <Diamond className="w-3.5 h-3.5" />+{item.diamonds}
                      </span>
                    )}
                    {item.xp > 0 && <span className="text-emerald-300">+{item.xp} XP</span>}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Day 7 Grand Prize Featured Row */}
          {(() => {
            const grand = DAILY_CHECKIN_DAYS[6];
            const isClaimed = effectiveClaimedDays >= 7;
            const isTodayTarget = canClaim && nextIndex === 6;
            return (
              <div
                className={`rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isTodayTarget
                    ? 'bg-gradient-to-r from-amber-950/90 via-[#1b1b2e] to-orange-950/85 border-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.28)]'
                    : isClaimed
                      ? 'bg-emerald-950/35 border-emerald-400/40'
                      : 'bg-gradient-to-r from-[#131e33] to-[#1a1830] border-amber-400/30'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-xl bg-amber-400/20 border border-amber-300/60 flex items-center justify-center text-amber-300 shrink-0">
                    <Crown className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-amber-300">
                      Dia 7 · Grande Prêmio Semanal
                    </div>
                    <div className="font-display text-base font-black text-white">
                      {grand.title} — {grand.unlockItemLabel}
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5 font-mono-num">
                      +{grand.diamonds} Dimas · +{grand.coins} Ouro · +{grand.xp} XP do Passe
                    </div>
                  </div>
                </div>
                {isClaimed && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Resgatado</span>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Footer CTA */}
        <footer className="px-5 py-3.5 bg-[#0e1728] border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-300">
            {canClaim ? (
              <>
                Prêmio de hoje: <strong className="text-amber-300">Dia {todayDef.day} · {todayDef.title}</strong>
              </>
            ) : (
              <span>Você já resgatou o bônus de hoje. Retorne amanhã para manter sua sequência!</span>
            )}
          </div>
          <button
            type="button"
            disabled={!canClaim}
            onClick={() => {
              onUiClick();
              if (canClaim) {
                onClaimToday(todayDef);
              }
            }}
            className={`h-11 px-6 rounded-xl font-display text-xs sm:text-sm font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 ${
              canClaim
                ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 hover:brightness-110 text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.4)] cursor-pointer'
                : 'bg-slate-800 text-slate-400 border border-white/10 cursor-not-allowed'
            }`}
          >
            <Gift className="w-4 h-4" />
            <span>{canClaim ? `Resgatar Dia ${todayDef.day}` : 'Resgatado Hoje'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
