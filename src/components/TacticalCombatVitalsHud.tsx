import React, { useEffect, useRef, useState } from 'react';
import { Eye, HeartPulse, Shield, ShieldAlert, ShieldOff } from 'lucide-react';
import type { CameraMode } from '../game/types';
import { BallisticVestHudSvg, BiometricHealthCrestSvg } from './GameEventLogos';

interface TacticalCombatVitalsHudProps {
  hp: number;
  maxHp?: number;
  armor: number;
  armorMax?: number;
  vestTier?: 0 | 1 | 2 | 3 | 4;
  vestDurabilityPct?: number;
  healing?: number;
  cameraMode: CameraMode;
  compact?: boolean;
  onCycleCamera?: () => void;
  onUseMedkit?: () => void;
  medkits?: number;
}

const VEST_TIER_NAMES: Record<0 | 1 | 2 | 3 | 4, { short: string; full: string }> = {
  0: { short: 'SEM', full: 'SEM COLETE' },
  1: { short: 'NV.1', full: 'COLETE NV.1 · LEVE' },
  2: { short: 'NV.2', full: 'COLETE NV.2 · TÁTICO' },
  3: { short: 'NV.3', full: 'COLETE NV.3 · PESADO' },
  4: { short: 'NV.4', full: 'COLETE NV.4 · BLINDADO' },
};

export const TacticalCombatVitalsHud: React.FC<TacticalCombatVitalsHudProps> = ({
  hp,
  maxHp = 100,
  armor,
  armorMax = 100,
  vestTier,
  vestDurabilityPct,
  healing = 0,
  cameraMode,
  compact = false,
  onCycleCamera,
  onUseMedkit,
  medkits = 0,
}) => {
  const safeMaxHp = Math.max(1, Math.round(maxHp));
  const safeHp = Math.max(0, Math.min(safeMaxHp, Math.round(hp)));
  const hpPct = Math.max(0, Math.min(100, Math.round((safeHp / safeMaxHp) * 100)));

  const safeArmorMax = Math.max(1, Math.round(armorMax));
  const safeArmor = Math.max(0, Math.min(safeArmorMax, Math.round(armor)));
  const computedDurabilityPct =
    typeof vestDurabilityPct === 'number'
      ? Math.max(0, Math.min(100, Math.round(vestDurabilityPct)))
      : safeArmor <= 0
        ? 0
        : Math.max(1, Math.min(100, Math.round((safeArmor / safeArmorMax) * 100)));

  const resolvedTier: 0 | 1 | 2 | 3 | 4 =
    typeof vestTier === 'number'
      ? vestTier
      : safeArmor >= 75
        ? 4
        : safeArmor >= 50
          ? 3
          : safeArmor >= 25
            ? 2
            : safeArmor > 0
              ? 1
              : 0;

  // Smooth trailing damage indicators for both HP and Colete durability
  const [hpTrailPct, setHpTrailPct] = useState(hpPct);
  const prevHpPctRef = useRef(hpPct);
  const [armorTrailPct, setArmorTrailPct] = useState(computedDurabilityPct);
  const prevArmorPctRef = useRef(computedDurabilityPct);
  const [armorHitFlash, setArmorHitFlash] = useState(false);

  useEffect(() => {
    if (hpPct < prevHpPctRef.current) {
      const prev = prevHpPctRef.current;
      prevHpPctRef.current = hpPct;
      setHpTrailPct((cur) => Math.max(cur, prev));
      const t = window.setTimeout(() => setHpTrailPct(hpPct), 380);
      return () => window.clearTimeout(t);
    }
    prevHpPctRef.current = hpPct;
    setHpTrailPct(hpPct);
  }, [hpPct]);

  useEffect(() => {
    if (computedDurabilityPct < prevArmorPctRef.current) {
      const prev = prevArmorPctRef.current;
      prevArmorPctRef.current = computedDurabilityPct;
      setArmorTrailPct((cur) => Math.max(cur, prev));
      setArmorHitFlash(true);
      const t1 = window.setTimeout(() => setArmorHitFlash(false), 260);
      const t2 = window.setTimeout(() => setArmorTrailPct(computedDurabilityPct), 380);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }
    prevArmorPctRef.current = computedDurabilityPct;
    setArmorTrailPct(computedDurabilityPct);
  }, [computedDurabilityPct]);

  const isFirstPerson = cameraMode === 0;
  const viewModeLabel = isFirstPerson ? '1ª PESSOA' : cameraMode === 2 ? '3ª AMPLA' : '3ª PESSOA';

  const isLowHp = hpPct <= 30;
  const isMidHp = hpPct > 30 && hpPct <= 60;
  const hpStateLabel = isLowHp ? 'CRÍTICO' : isMidHp ? 'ATENÇÃO' : 'ÍNTEGRO';
  const hpStateTextClass = isLowHp
    ? 'text-rose-400'
    : isMidHp
      ? 'text-amber-300'
      : 'text-emerald-300';
  const hpBarGradient = isLowHp
    ? 'linear-gradient(90deg, #991b1b 0%, #e11d48 58%, #fb7185 100%)'
    : isMidHp
      ? 'linear-gradient(90deg, #b45309 0%, #f59e0b 60%, #fcd34d 100%)'
      : 'linear-gradient(90deg, #059669 0%, #10b981 55%, #34d399 100%)';

  const isArmorBroken = safeArmor <= 0;
  const isArmorCritical = !isArmorBroken && computedDurabilityPct <= 25;
  const isArmorDamaged = !isArmorBroken && computedDurabilityPct > 25 && computedDurabilityPct <= 60;
  const armorConditionLabel = isArmorBroken
    ? 'QUEBRADO'
    : isArmorCritical
      ? 'CRÍTICO'
      : isArmorDamaged
        ? 'DANIFICADO'
        : computedDurabilityPct < 90
          ? 'DESGASTADO'
          : 'ÍNTEGRO';

  const armorAccentClass = isArmorBroken
    ? 'text-slate-500'
    : isArmorCritical
      ? 'text-orange-300'
      : isArmorDamaged
        ? 'text-amber-300'
        : resolvedTier >= 4
          ? 'text-sky-300'
          : 'text-cyan-300';

  const armorBarGradient = isArmorBroken
    ? 'linear-gradient(90deg, #334155, #475569)'
    : isArmorCritical
      ? 'linear-gradient(90deg, #c2410c 0%, #f97316 65%, #fdba74 100%)'
      : isArmorDamaged
        ? 'linear-gradient(90deg, #b45309 0%, #f59e0b 65%, #fde047 100%)'
        : 'linear-gradient(90deg, #0369a1 0%, #0ea5e9 55%, #38bdf8 100%)';

  // Count how many of the 4 ceramic plates still hold integrity
  const activePlates = isArmorBroken ? 0 : Math.ceil(computedDurabilityPct / 25);

  return (
    <div
      className={`relative rounded bg-[#070d19]/95 border transition-colors ${
        isLowHp
          ? 'border-rose-500/80 shadow-[0_0_16px_rgba(244,63,94,0.28)]'
          : armorHitFlash
            ? 'border-sky-400/85 shadow-[0_0_14px_rgba(56,189,248,0.3)]'
            : isFirstPerson
              ? 'border-sky-400/35'
              : 'border-amber-400/25'
      } ${compact ? 'p-1.5 space-y-1' : 'p-2 space-y-1.5'}`}
    >
      {/* FPP Tactical Helmet Visor Corner Reticle Accents */}
      {isFirstPerson && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-sky-400/80 rounded-tl-[2px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-sky-400/80 rounded-tr-[2px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-sky-400/80 rounded-bl-[2px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-sky-400/80 rounded-br-[2px]"
          />
        </>
      )}

      {/* Top Tactical Mode Header: Perspective Toggle (1ª / 3ª Pessoa) + Quick Heal Action */}
      <div className="flex items-center justify-between gap-2 text-[9px] font-mono-num leading-none">
        {onCycleCamera ? (
          <button
            type="button"
            data-hud-interactive="true"
            onClick={onCycleCamera}
            className={`pointer-events-auto inline-flex items-center gap-1 font-bold tracking-wider uppercase cursor-pointer transition-colors ${
              isFirstPerson ? 'text-sky-300 hover:text-sky-200' : 'text-amber-300 hover:text-amber-200'
            }`}
            title="Alternar visão 1ª / 3ª Pessoa [V]"
          >
            <Eye className="w-3 h-3 shrink-0" />
            <span>HUD TÁTICO · {viewModeLabel}</span>
          </button>
        ) : (
          <span
            className={`inline-flex items-center gap-1 font-bold tracking-wider uppercase ${
              isFirstPerson ? 'text-sky-300' : 'text-amber-300'
            }`}
          >
            <Eye className="w-3 h-3 shrink-0" />
            <span>HUD TÁTICO · {viewModeLabel}</span>
          </span>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          {!compact && isLowHp && medkits > 0 && onUseMedkit && (
            <button
              type="button"
              data-hud-interactive="true"
              onClick={onUseMedkit}
              className="pointer-events-auto px-1.5 py-0.5 rounded bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/60 text-emerald-200 font-bold text-[8px] uppercase tracking-wider cursor-pointer"
              title="Usar Kit Médico agora"
            >
              + CURAR ({medkits})
            </button>
          )}
          <span className={`font-bold uppercase tracking-wider ${hpStateTextClass}`}>
            {hpStateLabel}
          </span>
        </div>
      </div>

      {/* Main Individual Bars Grid: Vest Schematic + Stacked Colete & HP Modules */}
      <div className={`grid ${compact ? 'grid-cols-[36px_minmax(0,1fr)] gap-1.5' : 'grid-cols-[46px_minmax(0,1fr)] gap-2'} items-center`}>
        {/* Left: Ballistic Vest Durability Schematic & Plate Count */}
        <div
          className={`flex flex-col items-center justify-center rounded bg-[#0c1527] border ${
            isArmorBroken
              ? 'border-slate-700/70'
              : isArmorCritical
                ? 'border-orange-400/60'
                : 'border-sky-400/30'
          } ${compact ? 'py-0.5 px-0.5' : 'py-1 px-1'}`}
          title={`${VEST_TIER_NAMES[resolvedTier].full} — Durabilidade ${computedDurabilityPct}% (${activePlates}/4 placas)`}
        >
          <BallisticVestHudSvg armor={computedDurabilityPct} className={compact ? 'w-7 h-7' : 'w-9 h-9'} />
          <span className={`font-mono-num text-[8px] font-extrabold tracking-wider leading-none mt-0.5 ${armorAccentClass}`}>
            {VEST_TIER_NAMES[resolvedTier].short}
          </span>
          {!compact && (
            <span className="font-mono-num text-[7px] text-slate-400 leading-none mt-0.5 tabular-nums">
              {activePlates}/4 PL
            </span>
          )}
        </div>

        {/* Right: Individual Colete Durability Module + Individual HP Bar Module */}
        <div className="min-w-0 space-y-1.5">
          {/* 1. INDIVIDUAL COLETE (ARMOR) BAR + DURABILITY INDICATORS */}
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-1 text-[9px] font-mono-num leading-none">
              <span className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider truncate ${armorAccentClass}`}>
                {isArmorBroken ? (
                  <ShieldOff className="w-3 h-3 shrink-0 text-slate-500" />
                ) : isArmorCritical ? (
                  <ShieldAlert className="w-3 h-3 shrink-0 text-orange-400" />
                ) : (
                  <Shield className="w-3 h-3 shrink-0" />
                )}
                <span className="truncate">
                  {compact ? `COLETE ${VEST_TIER_NAMES[resolvedTier].short}` : VEST_TIER_NAMES[resolvedTier].full}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0 tabular-nums font-extrabold">
                <span className={`text-[8px] uppercase ${armorAccentClass}`}>{armorConditionLabel}</span>
                <span className="text-white/30">·</span>
                <span className={isArmorBroken ? 'text-slate-500' : 'text-cyan-200'}>
                  {computedDurabilityPct}%
                </span>
              </span>
            </div>

            {/* Primary Colete Durability Bar with Hit Damage Trail */}
            <div className="relative h-2 rounded-[2px] bg-slate-950 border border-white/15 overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-amber-300/75 transition-all duration-500 ease-out"
                style={{ width: `${armorTrailPct}%` }}
              />
              <div
                className="relative h-full transition-all duration-150"
                style={{ width: `${computedDurabilityPct}%`, background: armorBarGradient }}
              />
            </div>

            {/* 4 Individual Ceramic Plate Durability Cells (P1..P4) */}
            <div className="grid grid-cols-4 gap-1 h-1.5">
              {[0, 1, 2, 3].map((plateIdx) => {
                const segFill = Math.max(
                  0,
                  Math.min(100, ((computedDurabilityPct - plateIdx * 25) / 25) * 100),
                );
                const plateDamaged = segFill > 0 && segFill < 100;
                const segBg =
                  segFill <= 0
                    ? 'transparent'
                    : isArmorCritical
                      ? 'linear-gradient(90deg, #c2410c, #fb923c)'
                      : isArmorDamaged
                        ? 'linear-gradient(90deg, #d97706, #fbbf24)'
                        : 'linear-gradient(90deg, #0284c7, #38bdf8)';
                return (
                  <div
                    key={plateIdx}
                    className={`relative h-full rounded-[1px] bg-slate-950 border overflow-hidden ${
                      plateDamaged
                        ? 'border-amber-400/55'
                        : segFill > 0
                          ? 'border-sky-400/35'
                          : 'border-white/10'
                    }`}
                    title={`Placa ${plateIdx + 1}: ${Math.round(segFill)}%`}
                  >
                    <div
                      className="h-full transition-all duration-150"
                      style={{ width: `${segFill}%`, background: segBg }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. INDIVIDUAL HP BAR WITH TRAUMA TRAIL & MEDKIT HEAL PROGRESS */}
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-1 leading-none">
              <span className="inline-flex items-center gap-1 text-[9px] font-mono-num font-bold uppercase tracking-wider">
                {compact ? (
                  <HeartPulse className={`w-3 h-3 shrink-0 ${hpStateTextClass}`} />
                ) : (
                  <BiometricHealthCrestSvg hp={hpPct} className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className={hpStateTextClass}>HP · SAÚDE</span>
                {healing > 0 && (
                  <span className="text-[8px] text-emerald-300 font-bold">
                    CURANDO {Math.round(healing * 100)}%
                  </span>
                )}
              </span>
              <span className="font-mono-num text-[11px] font-extrabold text-white tabular-nums">
                {safeHp}
                <span className="text-[9px] font-semibold text-slate-400">/{safeMaxHp}</span>
              </span>
            </div>

            <div className="relative h-3 rounded-[2px] bg-slate-950 border border-white/15 overflow-hidden">
              {/* Crimson Trauma Damage Trail */}
              <div
                className="absolute inset-y-0 left-0 bg-rose-500/85 transition-all duration-500 ease-out"
                style={{ width: `${hpTrailPct}%` }}
              />
              {/* Live Health Fill */}
              <div
                className="relative h-full transition-all duration-150"
                style={{ width: `${hpPct}%`, background: hpBarGradient }}
              />
              {/* Medkit Active Heal Preview Bar */}
              {healing > 0 && (
                <div
                  className="absolute inset-y-0 left-0 bg-emerald-300/35 transition-all duration-150 pointer-events-none"
                  style={{ width: `${Math.min(100, hpPct + Math.round(healing * 45))}%` }}
                />
              )}
              {/* Calibrated 10-Unit Tactical Scale Ticks */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(to right, transparent, transparent 10%, rgba(5,10,18,0.62) 10%, rgba(5,10,18,0.62) calc(10% + 1px))',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
