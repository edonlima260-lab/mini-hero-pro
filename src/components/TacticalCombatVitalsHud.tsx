import React, { useEffect, useRef, useState } from 'react';
import { HeartPulse, Shield, ShieldAlert, ShieldOff } from 'lucide-react';
import type { CameraMode } from '../game/types';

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

const VEST_SHORT: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: '0',
  1: 'NV1',
  2: 'NV2',
  3: 'NV3',
  4: 'NV4',
};

/**
 * Call of Duty: Mobile Battle Royale Vitals Strip
 * Iconic stacked Cyan Kinetic Armor Plates (4 segments) over Crisp White HP Bar.
 */
export const TacticalCombatVitalsHud: React.FC<TacticalCombatVitalsHudProps> = ({
  hp,
  maxHp = 100,
  armor,
  armorMax = 100,
  vestTier,
  vestDurabilityPct,
  healing = 0,
  compact = false,
  onUseMedkit,
  medkits = 0,
}) => {
  const safeMaxHp = Math.max(1, Math.round(maxHp));
  const safeHp = Math.max(0, Math.min(safeMaxHp, Math.round(hp)));
  const hpPct = Math.max(0, Math.min(100, Math.round((safeHp / safeMaxHp) * 100)));

  const safeArmorMax = Math.max(1, Math.round(armorMax));
  const safeArmor = Math.max(0, Math.min(safeArmorMax, Math.round(armor)));
  const armorPct =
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

  const [hpTrailPct, setHpTrailPct] = useState(hpPct);
  const prevHpRef = useRef(hpPct);
  const [armorHitFlash, setArmorHitFlash] = useState(false);
  const prevArmorRef = useRef(armorPct);

  useEffect(() => {
    if (hpPct < prevHpRef.current) {
      const prev = prevHpRef.current;
      prevHpRef.current = hpPct;
      setHpTrailPct((cur) => Math.max(cur, prev));
      const t = window.setTimeout(() => setHpTrailPct(hpPct), 360);
      return () => window.clearTimeout(t);
    }
    prevHpRef.current = hpPct;
    setHpTrailPct(hpPct);
  }, [hpPct]);

  useEffect(() => {
    if (armorPct < prevArmorRef.current) {
      prevArmorRef.current = armorPct;
      setArmorHitFlash(true);
      const t = window.setTimeout(() => setArmorHitFlash(false), 240);
      return () => window.clearTimeout(t);
    }
    prevArmorRef.current = armorPct;
  }, [armorPct]);

  const isLowHp = hpPct <= 30;
  const isMidHp = hpPct > 30 && hpPct <= 60;
  const isArmorBroken = safeArmor <= 0;
  const isArmorCritical = !isArmorBroken && armorPct <= 25;

  const hpFillColor = isLowHp
    ? 'linear-gradient(90deg, #dc2626 0%, #ef4444 65%, #fca5a5 100%)'
    : isMidHp
      ? 'linear-gradient(90deg, #f59e0b 0%, #fde047 100%)'
      : 'linear-gradient(90deg, #e2e8f0 0%, #ffffff 100%)';

  return (
    <div
      className={`w-full select-none transition-colors ${compact ? 'space-y-1' : 'space-y-1.5'} ${
        armorHitFlash ? 'drop-shadow-[0_0_8px_rgba(56,189,248,0.65)]' : ''
      }`}
    >
      {/* Row 1: CODM Kinetic Armor Plates (4 Segmented Cyan/Blue Plates) */}
      <div className="flex items-center gap-1.5">
        <div
          className={`flex items-center gap-0.5 shrink-0 font-mono-num text-[9px] font-bold leading-none ${
            isArmorBroken
              ? 'text-slate-500'
              : isArmorCritical
                ? 'text-amber-300'
                : 'text-sky-300'
          }`}
          title={`Colete ${VEST_SHORT[resolvedTier]} · ${armorPct}%`}
        >
          {isArmorBroken ? (
            <ShieldOff className="w-3 h-3 shrink-0" />
          ) : isArmorCritical ? (
            <ShieldAlert className="w-3 h-3 shrink-0" />
          ) : (
            <Shield className="w-3 h-3 shrink-0" />
          )}
          <span className="w-5 text-left tabular-nums">{VEST_SHORT[resolvedTier]}</span>
        </div>

        <div className="flex-1 grid grid-cols-4 gap-1 h-[6px]">
          {[0, 1, 2, 3].map((idx) => {
            const fill = Math.max(0, Math.min(100, ((armorPct - idx * 25) / 25) * 100));
            const plateBg =
              fill <= 0
                ? 'transparent'
                : isArmorCritical
                  ? 'linear-gradient(90deg, #ea580c, #fb923c)'
                  : 'linear-gradient(90deg, #0284c7, #38bdf8 60%, #7dd3fc)';
            return (
              <div
                key={idx}
                className="relative h-full bg-black/65 border border-white/20 skew-x-[-14deg] overflow-hidden"
              >
                <div
                  className="h-full transition-all duration-150"
                  style={{ width: `${fill}%`, background: plateBg }}
                />
              </div>
            );
          })}
        </div>

        <span
          className={`font-mono-num text-[10px] font-bold w-8 text-right tabular-nums leading-none drop-shadow-[0_1px_2px_#000] ${
            isArmorBroken ? 'text-slate-500' : 'text-sky-200'
          }`}
        >
          {armorPct}
        </span>
      </div>

      {/* Row 2: CODM Pure White Tactical HP Bar with Crimson Trauma Trail */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center justify-center w-6 shrink-0">
          <HeartPulse
            className={`w-3.5 h-3.5 drop-shadow-[0_1px_2px_#000] ${
              isLowHp ? 'text-rose-400' : 'text-white'
            }`}
          />
        </div>

        <div
          className={`relative flex-1 ${compact ? 'h-[8px]' : 'h-[10px]'} bg-black/70 border skew-x-[-14deg] overflow-hidden ${
            isLowHp ? 'border-rose-400/80' : 'border-white/25'
          }`}
        >
          {/* Damage Trauma Trail */}
          <div
            className="absolute inset-y-0 left-0 bg-rose-500/90 transition-all duration-300 ease-out"
            style={{ width: `${hpTrailPct}%` }}
          />
          {/* Live Health Fill */}
          <div
            className="relative h-full transition-all duration-150"
            style={{ width: `${hpPct}%`, background: hpFillColor }}
          />
          {/* Active Medkit Heal Preview */}
          {healing > 0 && (
            <div
              className="absolute inset-y-0 left-0 bg-emerald-400/50 transition-all duration-150 pointer-events-none"
              style={{ width: `${Math.min(100, hpPct + Math.round(healing * 45))}%` }}
            />
          )}
        </div>

        <span
          className={`font-mono-num text-[11px] font-extrabold w-8 text-right tabular-nums leading-none drop-shadow-[0_1px_3px_#000] ${
            isLowHp ? 'text-rose-300' : 'text-white'
          }`}
        >
          {safeHp}
        </span>
      </div>

      {/* Contextual Low-HP Quick Heal / Healing Progress Line */}
      {(healing > 0 || (!compact && isLowHp && medkits > 0 && onUseMedkit)) && (
        <div className="flex items-center justify-between gap-2 pl-7 pr-1 leading-none">
          {healing > 0 ? (
            <span className="font-mono-num text-[9px] font-bold uppercase tracking-wider text-emerald-300 drop-shadow-[0_1px_2px_#000]">
              Curando · {Math.round(healing * 100)}%
            </span>
          ) : (
            <span className="font-mono-num text-[9px] font-bold uppercase tracking-wider text-rose-300 drop-shadow-[0_1px_2px_#000]">
              Saúde Crítica
            </span>
          )}
          {!compact && isLowHp && medkits > 0 && onUseMedkit && healing <= 0 && (
            <button
              type="button"
              data-hud-interactive="true"
              onClick={onUseMedkit}
              className="pointer-events-auto px-2 py-0.5 rounded-sm bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono-num font-extrabold text-[9px] uppercase tracking-wider cursor-pointer shadow"
            >
              + Curar ({medkits})
            </button>
          )}
        </div>
      )}
    </div>
  );
};
