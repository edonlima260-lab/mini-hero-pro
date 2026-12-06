import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Camera,
  Crosshair,
  Fuel,
  Heart,
  LogOut,
  Megaphone,
  Shield,
  Zap,
} from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface VehicleHudProps {
  hud: HudSnapshot;
  interactKeyLabel: string;
  showTouchControls: boolean;
  accent: string;
  onDriveInput: (steer: number, throttle: number, boost: boolean) => void;
  onVehicleBoost?: (active: boolean) => void;
  onVehicleHorn?: () => void;
  onExitVehicle: () => void;
  onCycleCamera: () => void;
  onTouchJump: (active: boolean) => void;
  onToggleCrouch: () => void;
  onTouchFire: (active: boolean) => void;
}

export const VehicleHud: React.FC<VehicleHudProps> = ({
  hud,
  interactKeyLabel,
  showTouchControls,
  accent,
  onDriveInput,
  onVehicleBoost,
  onVehicleHorn,
  onExitVehicle,
  onCycleCamera,
  onTouchJump,
  onToggleCrouch,
  onTouchFire,
}) => {
  const isMoto = hud.vehicleType === 'moto';
  const isHeli = hud.vehicleType === 'heli';

  const maxKmh = Math.max(40, hud.vehicleMaxSpeedKmh || (isHeli ? 145 : isMoto ? 148 : 112));
  const speedKmh = Math.max(0, Math.round(hud.vehicleSpeedKmh));
  const speedRatio = Math.max(0, Math.min(1, speedKmh / maxKmh));
  const fuelPct = Math.max(0, Math.min(100, Math.round(hud.vehicleFuelPct)));
  const nitroPct = Math.max(0, Math.min(100, Math.round(hud.vehicleNitroPct ?? 100)));
  const vehHpPct = Math.max(0, Math.min(100, Math.round(hud.vehicleHpPct ?? 100)));
  const rpmPct = Math.max(0, Math.min(100, Math.round(hud.vehicleRpmPct ?? speedRatio * 100)));
  const gearLabel = hud.vehicleGear || (speedKmh > 2 ? '1' : 'N');

  const isLowFuel = fuelPct > 0 && fuelPct < 20;
  const isEmptyFuel = fuelPct <= 0;
  const isCriticalVehHp = vehHpPct <= 30;

  const speedColor = isEmptyFuel
    ? '#ef4444'
    : hud.vehicleBoosting
      ? '#38bdf8'
      : speedRatio > 0.8
        ? '#f59e0b'
        : isMoto
          ? '#fb923c'
          : accent;
  const fuelColor = isEmptyFuel || isLowFuel ? '#ef4444' : fuelPct < 45 ? '#fbbf24' : '#10b981';
  const hpColor = vehHpPct <= 30 ? '#ef4444' : vehHpPct <= 60 ? '#f59e0b' : '#22c55e';
  const playerHpPct = Math.max(0, Math.min(100, Math.round((hud.hp / Math.max(1, hud.maxHp ?? 100)) * 100)));

  // Steering control mode: 'wheel' (Volante) or 'arrows' (Setas)
  const [steerMode, setSteerMode] = useState<'wheel' | 'arrows'>('wheel');
  const [steerVisual, setSteerVisual] = useState(0); // -1 .. +1
  const [gasActive, setGasActive] = useState(false);
  const [brakeActive, setBrakeActive] = useState(false);
  const [boostActive, setBoostActive] = useState(false);
  const [heliClimbActive, setHeliClimbActive] = useState(false);
  const [heliFireActive, setHeliFireActive] = useState(false);

  // Unified live multi-touch driving state
  const driveRef = useRef({
    steer: 0,
    gas: false,
    brake: false,
    boost: false,
    wheelPtrId: null as number | null,
    wheelCenterX: 0,
    wheelCenterY: 0,
    wheelStartX: 0,
    leftPtrId: null as number | null,
    rightPtrId: null as number | null,
  });

  const emitDrive = useCallback(() => {
    const d = driveRef.current;
    // mz < 0 accelerates forward, mz > 0 brakes/reverses
    const throttle = d.brake ? 1 : d.gas || d.boost ? -1 : 0;
    onDriveInput(d.steer, throttle, d.boost);
  }, [onDriveInput]);

  // Cleanly release driving inputs on unmount (exiting vehicle)
  useEffect(() => {
    return () => {
      onDriveInput(0, 0, false);
      onVehicleBoost?.(false);
      onTouchJump(false);
      onTouchFire(false);
    };
  }, [onDriveInput, onVehicleBoost, onTouchJump, onTouchFire]);

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (driveRef.current.wheelPtrId !== null) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore unsupported capture
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    driveRef.current.wheelPtrId = e.pointerId;
    driveRef.current.wheelCenterX = cx;
    driveRef.current.wheelCenterY = cy;
    driveRef.current.wheelStartX = e.clientX;

    // Immediate responsive tap on left/right side of wheel
    const dxFromCenter = e.clientX - cx;
    const norm = Math.max(-1, Math.min(1, dxFromCenter / (rect.width * 0.42)));
    const nextSteer = Math.abs(norm) > 0.14 ? norm : 0;
    driveRef.current.steer = nextSteer;
    setSteerVisual(nextSteer);
    emitDrive();
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== driveRef.current.wheelPtrId) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = driveRef.current.wheelCenterX;
    // Blend horizontal pull from wheel center for natural one-thumb steering
    const dx = e.clientX - cx;
    const radius = Math.max(44, rect.width * 0.46);
    const raw = Math.max(-1, Math.min(1, dx / radius));
    const nextSteer = Math.abs(raw) < 0.06 ? 0 : raw;
    driveRef.current.steer = nextSteer;
    setSteerVisual(nextSteer);
    emitDrive();
  };

  const releaseWheel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== driveRef.current.wheelPtrId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    driveRef.current.wheelPtrId = null;
    driveRef.current.steer = 0;
    setSteerVisual(0);
    emitDrive();
  };

  const setArrowSteer = (dir: -1 | 1, pressed: boolean, pointerId: number) => {
    const d = driveRef.current;
    if (dir === -1) {
      d.leftPtrId = pressed ? pointerId : d.leftPtrId === pointerId ? null : d.leftPtrId;
    } else {
      d.rightPtrId = pressed ? pointerId : d.rightPtrId === pointerId ? null : d.rightPtrId;
    }
    const next = (d.rightPtrId !== null ? 1 : 0) - (d.leftPtrId !== null ? 1 : 0);
    d.steer = next;
    setSteerVisual(next);
    emitDrive();
  };

  const setGas = (active: boolean) => {
    driveRef.current.gas = active;
    setGasActive(active);
    emitDrive();
  };

  const setBrake = (active: boolean) => {
    driveRef.current.brake = active;
    setBrakeActive(active);
    emitDrive();
  };

  const setBoost = (active: boolean) => {
    driveRef.current.boost = active;
    setBoostActive(active);
    onVehicleBoost?.(active);
    emitDrive();
  };

  const wheelAngleDeg = Math.round(steerVisual * 115);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* ====================================================================
          1. COMPACT CENTER COCKPIT INSTRUMENT CLUSTER (Bottom-Center)
          ==================================================================== */}
      <div className="fixed bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 px-2 max-w-[92vw]">
        {(isLowFuel || isEmptyFuel || isCriticalVehHp) && (
          <div
            className={`px-2.5 py-0.5 rounded border flex items-center gap-1.5 text-[10px] font-display font-bold tracking-wide whitespace-nowrap shadow-md ${
              isEmptyFuel || isCriticalVehHp
                ? 'bg-red-950/90 border-red-400/80 text-red-100'
                : 'bg-amber-950/90 border-amber-400/80 text-amber-100'
            }`}
          >
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span>
              {isCriticalVehHp
                ? `Chassi crítico (${vehHpPct}%) — Saia do veículo`
                : isEmptyFuel
                  ? 'Tanque vazio — Reabasteça'
                  : `Combustível baixo (${fuelPct}%)`}
            </span>
          </div>
        )}

        <div
          data-hud-interactive="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto relative overflow-hidden rounded-xl bg-[#070b12]/94 border px-2.5 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
          style={{
            borderColor: isCriticalVehHp
              ? 'rgba(239,68,68,0.8)'
              : hud.vehicleBoosting
                ? 'rgba(56,189,248,0.85)'
                : 'rgba(255,255,255,0.14)',
          }}
        >
          {/* Ultra-thin live RPM / Speed bar across top edge */}
          <div className="absolute inset-x-0 top-0 h-[2.5px] bg-white/10">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${Math.max(4, rpmPct)}%`,
                backgroundColor: speedColor,
                boxShadow: hud.vehicleBoosting ? '0 0 8px #38bdf8' : undefined,
              }}
            />
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 pt-0.5">
            {/* Compact Speed + Gear Readout */}
            <div className="flex items-baseline gap-1.5 pr-2 border-r border-white/12 shrink-0">
              <span
                className="font-mono-num tabular-nums text-xl sm:text-2xl font-extrabold leading-none tracking-tight"
                style={{ color: hud.vehicleBoosting ? '#7dd3fc' : '#ffffff' }}
              >
                {speedKmh}
              </span>
              <div className="flex flex-col leading-none">
                <span className="text-[8px] font-bold tracking-wider text-slate-400">KM/H</span>
                <span
                  className="font-mono-num text-[10px] font-extrabold mt-0.5"
                  style={{ color: isHeli ? '#38bdf8' : '#fbbf24' }}
                >
                  {isHeli ? `${hud.altitude}m` : `M${gearLabel}`}
                </span>
              </div>
            </div>

            {/* Compact Telemetry Micro-Gauges (Chassi, Combustível, Nitro, HP) */}
            <div className="grid grid-cols-3 gap-x-2.5 gap-y-1 min-w-[126px] sm:min-w-[152px]">
              {/* Chassi */}
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between text-[9px] font-mono-num tabular-nums text-slate-300 leading-none">
                  <Shield className="w-2.5 h-2.5 shrink-0" style={{ color: hpColor }} />
                  <span className="font-bold">{vehHpPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className="h-full transition-[width] duration-150"
                    style={{ width: `${vehHpPct}%`, backgroundColor: hpColor }}
                  />
                </div>
              </div>

              {/* Combustível */}
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between text-[9px] font-mono-num tabular-nums text-slate-300 leading-none">
                  <Fuel className="w-2.5 h-2.5 shrink-0" style={{ color: fuelColor }} />
                  <span className="font-bold">{fuelPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className="h-full transition-[width] duration-150"
                    style={{ width: `${fuelPct}%`, backgroundColor: fuelColor }}
                  />
                </div>
              </div>

              {/* Nitro (or Player HP for Heli) */}
              {isHeli ? (
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between text-[9px] font-mono-num tabular-nums text-emerald-300 leading-none">
                    <Heart className="w-2.5 h-2.5 shrink-0 text-emerald-400" />
                    <span className="font-bold">{playerHpPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-[width] duration-150"
                      style={{ width: `${playerHpPct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between text-[9px] font-mono-num tabular-nums text-sky-300 leading-none">
                    <Zap className="w-2.5 h-2.5 shrink-0 text-sky-400" />
                    <span className="font-bold">{nitroPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className="h-full transition-[width] duration-100"
                      style={{
                        width: `${nitroPct}%`,
                        backgroundColor: hud.vehicleBoosting ? '#38bdf8' : '#0284c7',
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Slim Driver HP strip across bottom when driving car/moto */}
              {!isHeli && (
                <div className="col-span-3 flex items-center gap-1.5 pt-0.5">
                  <Heart className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                  <div className="flex-1 h-1 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className="h-full transition-[width] duration-150"
                      style={{
                        width: `${playerHpPct}%`,
                        backgroundColor: playerHpPct < 30 ? '#ef4444' : '#10b981',
                      }}
                    />
                  </div>
                  <span className="font-mono-num tabular-nums text-[8.5px] font-bold text-slate-300 leading-none">
                    {Math.round(hud.hp)}
                  </span>
                </div>
              )}
            </div>

            {/* Compact Cockpit Action Buttons (Camera, Horn, Exit) */}
            <div className="flex items-center gap-1 pl-2 border-l border-white/12 shrink-0">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onCycleCamera();
                }}
                className="w-9 h-9 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-white/15 text-slate-200 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                title="Alternar Câmera"
                aria-label="Alternar Câmera"
              >
                <Camera className="w-4 h-4" />
              </button>

              {!isHeli && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onVehicleHorn?.();
                  }}
                  className="w-9 h-9 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-amber-400/40 text-amber-300 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                  title="Buzina [H]"
                  aria-label="Buzina"
                >
                  <Megaphone className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onExitVehicle();
                }}
                className="h-9 px-2.5 rounded-lg bg-red-600/90 hover:bg-red-500 border border-red-300/60 text-white font-display font-bold text-[11px] flex items-center gap-1 active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
                title={`Sair do Veículo [${interactKeyLabel}]`}
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ====================================================================
          2. LEFT VEHICLE STEERING CONTROLS — INTERACTIVE VOLANTE / SETAS
          ==================================================================== */}
      {showTouchControls && (
        <div
          data-hud-interactive="true"
          className="pointer-events-auto fixed left-3 sm:left-5 bottom-3 sm:bottom-5 z-30 flex flex-col items-start gap-1.5"
        >
          {/* Compact Steer Style Switch (Volante | Setas) */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              driveRef.current.steer = 0;
              setSteerVisual(0);
              emitDrive();
              setSteerMode((prev) => (prev === 'wheel' ? 'arrows' : 'wheel'));
            }}
            className="px-2 py-0.5 rounded-md bg-[#070b12]/80 border border-white/15 text-[10px] font-bold text-slate-300 hover:text-white tracking-wide cursor-pointer"
          >
            {steerMode === 'wheel' ? 'Volante · Trocar p/ Setas' : 'Setas · Trocar p/ Volante'}
          </button>

          {steerMode === 'wheel' ? (
            /* REAL INTERACTIVE ROTATING STEERING WHEEL (VOLANTE) */
            <div
              onPointerDown={handleWheelPointerDown}
              onPointerMove={handleWheelPointerMove}
              onPointerUp={releaseWheel}
              onPointerCancel={releaseWheel}
              className="touch-none relative w-[124px] h-[124px] sm:w-[138px] sm:h-[138px] rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing"
              aria-label="Volante de direção"
            >
              {/* Subtle ambient steering base ring + active left/right turn indicator */}
              <div
                className="absolute inset-0 rounded-full bg-[#070c14]/78 border transition-colors duration-100"
                style={{
                  borderColor:
                    Math.abs(steerVisual) > 0.12 ? 'rgba(251,191,36,0.7)' : 'rgba(255,255,255,0.16)',
                  boxShadow:
                    Math.abs(steerVisual) > 0.12
                      ? '0 0 22px rgba(251,191,36,0.22)'
                      : '0 8px 24px rgba(0,0,0,0.45)',
                }}
              />

              {/* Rotating Tactile Sport Steering Wheel SVG */}
              <svg
                viewBox="0 0 120 120"
                className="relative w-[110px] h-[110px] sm:w-[122px] sm:h-[122px] will-change-transform drop-shadow-[0_4px_10px_rgba(0,0,0,0.7)]"
                style={{
                  transform: `rotate(${wheelAngleDeg}deg)`,
                  transition: driveRef.current.wheelPtrId === null ? 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
                }}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="rimMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#334155" />
                    <stop offset="50%" stopColor="#0f172a" />
                    <stop offset="100%" stopColor="#1e293b" />
                  </linearGradient>
                  <linearGradient id="spokeSteel" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#94a3b8" />
                    <stop offset="100%" stopColor="#334155" />
                  </linearGradient>
                </defs>

                {/* Outer leather grip rim */}
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="url(#rimMetal)"
                  strokeWidth="12"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="1.2"
                />
                {/* Grip thumb bolsters left & right */}
                <path
                  d="M 15 44 A 48 48 0 0 0 15 76"
                  fill="none"
                  stroke="#475569"
                  strokeWidth="13.5"
                  strokeLinecap="round"
                />
                <path
                  d="M 105 44 A 48 48 0 0 1 105 76"
                  fill="none"
                  stroke="#475569"
                  strokeWidth="13.5"
                  strokeLinecap="round"
                />

                {/* Top 12-o'clock racing alignment band */}
                <path
                  d="M 55 12 A 48 48 0 0 1 65 12"
                  fill="none"
                  stroke={isMoto ? '#fb923c' : '#ef4444'}
                  strokeWidth="12.5"
                  strokeLinecap="butt"
                />

                {/* 3 metallic spokes */}
                <path d="M 17 58 L 46 58 L 46 65 L 17 65 Z" fill="url(#spokeSteel)" />
                <path d="M 74 58 L 103 58 L 103 65 L 74 65 Z" fill="url(#spokeSteel)" />
                <path d="M 55 72 L 65 72 L 63 103 L 57 103 Z" fill="url(#spokeSteel)" />

                {/* Center horn boss */}
                <circle cx="60" cy="61" r="16" fill="#0b111c" stroke="#64748b" strokeWidth="2.2" />
                <circle cx="60" cy="61" r="10.5" fill="none" stroke="rgba(251,191,36,0.55)" strokeWidth="1.2" />
                <text
                  x="60"
                  y="64.5"
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="8.5"
                  fontWeight="800"
                  fontFamily="sans-serif"
                >
                  {isHeli ? 'HELI' : isMoto ? 'MOTO' : 'V8'}
                </text>
              </svg>

              {/* Subtle L/R edge chevrons */}
              <span
                className={`pointer-events-none absolute left-1.5 text-[10px] font-extrabold transition-opacity ${
                  steerVisual < -0.15 ? 'text-amber-300 opacity-100' : 'text-white/35 opacity-75'
                }`}
              >
                ◀
              </span>
              <span
                className={`pointer-events-none absolute right-1.5 text-[10px] font-extrabold transition-opacity ${
                  steerVisual > 0.15 ? 'text-amber-300 opacity-100' : 'text-white/35 opacity-75'
                }`}
              >
                ▶
              </span>
            </div>
          ) : (
            /* ALTERNATIVE LEFT / RIGHT STEERING ARROWS */
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  setArrowSteer(-1, true, e.pointerId);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setArrowSteer(-1, false, e.pointerId);
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  setArrowSteer(-1, false, e.pointerId);
                }}
                className={`touch-none w-16 h-16 rounded-2xl border-2 font-display text-xl font-black flex items-center justify-center transition-transform active:scale-95 ${
                  steerVisual < -0.1
                    ? 'bg-amber-400/90 border-white text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.6)]'
                    : 'bg-[#080e18]/85 border-white/25 text-white'
                }`}
                aria-label="Virar à esquerda"
              >
                ◀
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  setArrowSteer(1, true, e.pointerId);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setArrowSteer(1, false, e.pointerId);
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  setArrowSteer(1, false, e.pointerId);
                }}
                className={`touch-none w-16 h-16 rounded-2xl border-2 font-display text-xl font-black flex items-center justify-center transition-transform active:scale-95 ${
                  steerVisual > 0.1
                    ? 'bg-amber-400/90 border-white text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.6)]'
                    : 'bg-[#080e18]/85 border-white/25 text-white'
                }`}
                aria-label="Virar à direita"
              >
                ▶
              </button>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          3. RIGHT VEHICLE PEDALS & FLIGHT CONTROLS (Gas, Brake/Rev, Nitro / Heli)
          ==================================================================== */}
      {showTouchControls && (
        <div
          data-hud-interactive="true"
          className="pointer-events-auto fixed right-3 sm:right-5 bottom-3 sm:bottom-5 z-30 flex flex-col items-end gap-2"
        >
          {isHeli ? (
            /* HELICOPTER FLIGHT CONTROLS: Subir, Descer, Canhão, Avançar / Ré */
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setHeliFireActive(true);
                    onTouchFire(true);
                  }}
                  onPointerUp={() => {
                    setHeliFireActive(false);
                    onTouchFire(false);
                  }}
                  onPointerCancel={() => {
                    setHeliFireActive(false);
                    onTouchFire(false);
                  }}
                  className={`touch-none w-12 h-12 rounded-xl border-2 flex flex-col items-center justify-center active:scale-95 transition-transform ${
                    heliFireActive
                      ? 'bg-red-500 border-white text-white shadow-[0_0_16px_rgba(239,68,68,0.7)]'
                      : 'bg-[#080e18]/85 border-red-400/70 text-red-300'
                  }`}
                  title="Canhão do Helicóptero"
                >
                  <Crosshair className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setHeliClimbActive(true);
                    onTouchJump(true);
                  }}
                  onPointerUp={() => {
                    setHeliClimbActive(false);
                    onTouchJump(false);
                  }}
                  onPointerCancel={() => {
                    setHeliClimbActive(false);
                    onTouchJump(false);
                  }}
                  className={`touch-none w-12 h-12 rounded-xl border-2 flex flex-col items-center justify-center active:scale-95 transition-transform ${
                    heliClimbActive
                      ? 'bg-sky-400 border-white text-slate-950'
                      : 'bg-[#080e18]/85 border-sky-400/70 text-sky-200'
                  }`}
                  title="Subir Altitude"
                >
                  <ArrowUp className="w-5 h-5" />
                  <span className="text-[8px] font-bold leading-none">SUBIR</span>
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onToggleCrouch();
                  }}
                  className={`touch-none w-12 h-12 rounded-xl border-2 flex flex-col items-center justify-center active:scale-95 transition-transform ${
                    hud.crouching
                      ? 'bg-amber-400 border-white text-slate-950'
                      : 'bg-[#080e18]/85 border-amber-400/70 text-amber-200'
                  }`}
                  title="Descer Altitude"
                >
                  <ArrowDown className="w-5 h-5" />
                  <span className="text-[8px] font-bold leading-none">DESCER</span>
                </button>
              </div>

              <div className="flex items-end gap-2">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setBrake(true);
                  }}
                  onPointerUp={() => setBrake(false)}
                  onPointerCancel={() => setBrake(false)}
                  className={`touch-none w-14 h-14 rounded-xl border-2 flex flex-col items-center justify-center active:scale-95 transition-transform ${
                    brakeActive
                      ? 'bg-rose-500 border-white text-white'
                      : 'bg-[#080e18]/85 border-rose-400/60 text-rose-200'
                  }`}
                >
                  <span className="text-[11px] font-display font-extrabold">RÉ</span>
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setGas(true);
                  }}
                  onPointerUp={() => setGas(false)}
                  onPointerCancel={() => setGas(false)}
                  className={`touch-none w-16 h-20 rounded-xl border-2 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform ${
                    gasActive
                      ? 'bg-emerald-400 border-white text-slate-950 shadow-[0_0_18px_rgba(52,211,153,0.65)]'
                      : 'bg-[#080e18]/85 border-emerald-400/70 text-emerald-200'
                  }`}
                >
                  <ArrowUp className="w-5 h-5" />
                  <span className="text-[10px] font-display font-extrabold">VOAR</span>
                </button>
              </div>
            </>
          ) : (
            /* CAR & MOTO DRIVING PEDALS: NITRO, FREIO/RÉ & ACELERADOR */
            <>
              {/* Drive-By Shoot + Turbo / Nitro Row above pedals */}
              <div className="flex items-center gap-2">
                {hud.weaponIndex >= 0 && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      setHeliFireActive(true);
                      onTouchFire(true);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      setHeliFireActive(false);
                      onTouchFire(false);
                    }}
                    onPointerCancel={(e) => {
                      e.stopPropagation();
                      setHeliFireActive(false);
                      onTouchFire(false);
                    }}
                    className={`touch-none w-14 h-12 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform ${
                      heliFireActive || hud.vehicleLeanOut
                        ? 'bg-red-500 border-white text-white shadow-[0_0_20px_rgba(239,68,68,0.8)]'
                        : 'bg-[#080e18]/90 border-red-400/75 text-red-300'
                    }`}
                    title="Tiro em Movimento (Drive-By)"
                  >
                    <Crosshair className="w-4 h-4" />
                    <span className="text-[8.5px] font-display font-extrabold tracking-wide leading-none">
                      ATIRAR
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    setBoost(true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    setBoost(false);
                  }}
                  onPointerCancel={(e) => {
                    e.stopPropagation();
                    setBoost(false);
                  }}
                  className={`touch-none w-14 h-12 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform ${
                    boostActive || hud.vehicleBoosting
                      ? 'bg-sky-400 border-white text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.8)]'
                      : 'bg-[#080e18]/90 border-sky-400/70 text-sky-200'
                  }`}
                  title="Turbo / Nitro [SHIFT]"
                >
                  <Zap className="w-4 h-4 fill-current" />
                  <span className="text-[9px] font-display font-extrabold tracking-wide leading-none">
                    NITRO
                  </span>
                </button>
              </div>

              {/* Metallic Brake / Reverse + Accelerator Pedals */}
              <div className="flex items-end gap-2.5">
                {/* Brake / Reverse Pedal */}
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    setBrake(true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    setBrake(false);
                  }}
                  onPointerCancel={(e) => {
                    e.stopPropagation();
                    setBrake(false);
                  }}
                  className={`touch-none w-[58px] h-[54px] rounded-xl border-2 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform ${
                    brakeActive
                      ? 'bg-rose-500 border-white text-white shadow-[0_0_18px_rgba(244,63,94,0.75)]'
                      : 'bg-[#090e18]/88 border-rose-400/65 text-rose-200'
                  }`}
                  aria-label="Freio e Ré"
                >
                  <div className="flex flex-col gap-0.5 w-7 opacity-75">
                    <div className="h-[2px] rounded-full bg-current" />
                    <div className="h-[2px] rounded-full bg-current" />
                    <div className="h-[2px] rounded-full bg-current" />
                  </div>
                  <span className="text-[9px] font-display font-extrabold tracking-wider leading-none">
                    FREIO
                  </span>
                </button>

                {/* Tall Ribbed Accelerator (Gas) Pedal */}
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    setGas(true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    setGas(false);
                  }}
                  onPointerCancel={(e) => {
                    e.stopPropagation();
                    setGas(false);
                  }}
                  className={`touch-none w-[58px] h-[84px] rounded-xl border-2 flex flex-col items-center justify-between py-2 active:scale-95 transition-transform ${
                    gasActive
                      ? 'bg-emerald-400 border-white text-slate-950 shadow-[0_0_20px_rgba(52,211,153,0.75)]'
                      : 'bg-[#090e18]/88 border-emerald-400/70 text-emerald-200'
                  }`}
                  aria-label="Acelerar"
                >
                  <ArrowUp className="w-4 h-4 shrink-0" />
                  <div className="flex flex-col gap-1 w-6 opacity-75">
                    <div className="h-[2px] rounded-full bg-current" />
                    <div className="h-[2px] rounded-full bg-current" />
                    <div className="h-[2px] rounded-full bg-current" />
                    <div className="h-[2px] rounded-full bg-current" />
                  </div>
                  <span className="text-[9px] font-display font-extrabold tracking-wider leading-none">
                    GÁS
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
