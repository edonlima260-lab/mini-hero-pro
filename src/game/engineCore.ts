import * as THREE from 'three';

/**
 * Mini Hero Engine 6.0 — Unified Next-Gen 3D Simulation & Rendering Kernel
 * - Hardware-aware Mobile & Desktop GPU tier profiling (DPR, Shadow, LOD budgets)
 * - Texel-snapped directional shadow stabilization (eliminates shadow swimming)
 * - Frame-rate-independent second-order damped spring physics
 * - Physically calibrated time-of-day color temperature grading
 * - Procedural thunderstorm lightning flash envelope
 */

export interface EngineGpuProfile {
  isWebGL2: boolean;
  isSoftwareGl: boolean;
  isMobileGpu: boolean;
  maxTextureSize: number;
  maxAnisotropy: number;
  hardwareCores: number;
  deviceMemoryGb: number;
  recommendedMaxDpr: number;
  recommendedShadowSize: number;
  tier: 'ultra' | 'high' | 'balanced' | 'mobile' | 'software';
}

export function profileGpuEngine(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): EngineGpuProfile {
  const caps = renderer.capabilities;
  const maxTextureSize = caps.maxTextureSize || 4096;
  const maxAnisotropy = Math.min(16, caps.getMaxAnisotropy?.() || 4);
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const hardwareCores = typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
  const deviceMemoryGb =
    typeof (nav as (Navigator & { deviceMemory?: number }) | undefined)?.deviceMemory === 'number'
      ? (nav as Navigator & { deviceMemory?: number }).deviceMemory!
      : 4;
  const ua = nav?.userAgent || '';
  const isCoarse =
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer:coarse)').matches);
  const isMobileGpu = isCoarse || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const isWebGL2 = Boolean(caps.isWebGL2);

  let tier: EngineGpuProfile['tier'] = 'balanced';
  let recommendedMaxDpr = 1.5;
  let recommendedShadowSize = 1024;

  if (isSoftwareGl) {
    tier = 'software';
    recommendedMaxDpr = 1.0;
    recommendedShadowSize = 512;
  } else if (isMobileGpu) {
    const strongMobile = isWebGL2 && maxTextureSize >= 8192 && hardwareCores >= 6 && deviceMemoryGb >= 4;
    tier = strongMobile ? 'balanced' : 'mobile';
    recommendedMaxDpr = strongMobile ? 1.35 : 1.05;
    recommendedShadowSize = strongMobile ? 1024 : 512;
  } else if (isWebGL2 && maxTextureSize >= 8192 && hardwareCores >= 6) {
    tier = 'ultra';
    recommendedMaxDpr = 2.0;
    recommendedShadowSize = 2048;
  } else if (isWebGL2 && maxTextureSize >= 4096) {
    tier = 'high';
    recommendedMaxDpr = 1.65;
    recommendedShadowSize = 1024;
  }

  return {
    isWebGL2,
    isSoftwareGl,
    isMobileGpu,
    maxTextureSize,
    maxAnisotropy,
    hardwareCores,
    deviceMemoryGb,
    recommendedMaxDpr,
    recommendedShadowSize,
    tier,
  };
}

/**
 * Snaps directional sun shadow camera target to exact shadow-map world texel increments.
 * Eliminates shadow-edge crawling/shimmering on buildings, trees, and terrain during player motion.
 */
export function snapDirectionalShadowTexels(
  sunLight: THREE.DirectionalLight,
  focusX: number,
  focusZ: number,
  sunDirX: number,
  sunDirY: number,
  sunDirZ: number,
): void {
  const cam = sunLight.shadow.camera;
  const frustumWidth = Math.max(1, cam.right - cam.left);
  const mapWidth = Math.max(256, sunLight.shadow.mapSize.x || 1024);
  const texelWorld = frustumWidth / mapWidth;

  const snappedX = Math.round(focusX / texelWorld) * texelWorld;
  const snappedZ = Math.round(focusZ / texelWorld) * texelWorld;

  sunLight.target.position.set(snappedX, 0, snappedZ);
  sunLight.position.set(snappedX + sunDirX, sunDirY, snappedZ + sunDirZ);
  sunLight.target.updateMatrixWorld();
}

/**
 * Computes calibrated Filmic Color Temperature shift (-0.30 cool moonlight .. +0.34 golden hour)
 * based on 24h game clock and night factor.
 */
export function computeTimeOfDayWarmth(hour: number, nightAmount: number): number {
  const h = ((hour % 24) + 24) % 24;
  // Golden sunrise (5:30 - 8:30) and sunset (16:30 - 19:30) warm glow
  const sunriseWarm = Math.exp(-Math.pow((h - 6.8) / 1.45, 2)) * 0.28;
  const sunsetWarm = Math.exp(-Math.pow((h - 17.8) / 1.45, 2)) * 0.34;
  const middayCrisp = 0.05 * (1 - nightAmount);
  const moonlightCool = -0.26 * Math.max(0, Math.min(1, nightAmount));
  return Math.max(-0.32, Math.min(0.36, sunriseWarm + sunsetWarm + middayCrisp + moonlightCool));
}

export interface StormLightningState {
  cooldown: number;
  flash: number;
  secondaryPending: boolean;
}

/**
 * Steps a natural double-pulse thunderstorm sheet lightning envelope when rain is heavy.
 * Returns normalized flash intensity (0..1) and sets justStruck=true when a new bolt initiates.
 */
export function stepStormLightning(
  state: StormLightningState,
  rainAlpha: number,
  dt: number,
): { intensity: number; justStruck: boolean } {
  const safeDt = Math.min(0.05, Math.max(0.0001, dt));
  let justStruck = false;

  if (rainAlpha < 0.38) {
    state.flash = Math.max(0, state.flash - safeDt * 6.0);
    state.secondaryPending = false;
    return { intensity: state.flash, justStruck: false };
  }

  state.cooldown -= safeDt;
  if (state.cooldown <= 0) {
    state.flash = 0.72 + Math.random() * 0.28;
    state.secondaryPending = Math.random() < 0.55;
    state.cooldown = 7.5 + Math.random() * 11.5;
    justStruck = true;
  } else {
    state.flash = Math.max(0, state.flash - safeDt * 4.8);
    if (state.secondaryPending && state.flash < 0.14 && state.flash > 0.01) {
      state.secondaryPending = false;
      state.flash = 0.58 + Math.random() * 0.22;
    }
  }

  return { intensity: state.flash * Math.min(1, rainAlpha * 1.4), justStruck };
}

export interface SpringState {
  value: number;
  velocity: number;
}

/**
 * Frame-rate independent semi-implicit damped harmonic spring step (zero allocations).
 */
export function stepDampedSpring(
  state: SpringState,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): number {
  const safeDt = Math.min(0.05, Math.max(0.0001, dt));
  const accel = (target - state.value) * stiffness - state.velocity * damping;
  state.velocity += accel * safeDt;
  state.value += state.velocity * safeDt;
  return state.value;
}

/**
 * Zero-allocation EWMA Frame-Pacing & Thermal Headroom Governor.
 * Tracks smoothed frame work time and stutter spikes so DRS & LOD scale cleanly
 * without oscillating on single-frame GC/shader hiccups.
 */
export class FramePacingGovernor {
  public ewmaFrameMs = 16.6;
  public ewmaWorkMs = 6.0;
  public stutterRatio = 0;

  public sample(dtSec: number, workMs: number): void {
    const frameMs = Math.min(85, Math.max(4, dtSec * 1000));
    const safeWork = Math.min(60, Math.max(0.5, workMs));
    this.ewmaFrameMs = this.ewmaFrameMs * 0.90 + frameMs * 0.10;
    this.ewmaWorkMs = this.ewmaWorkMs * 0.88 + safeWork * 0.12;
    const isSpike = frameMs > this.ewmaFrameMs * 1.55 && frameMs > 25;
    this.stutterRatio = this.stutterRatio * 0.94 + (isSpike ? 0.06 : 0);
  }

  public isUnderThermalStress(targetFps: number): boolean {
    const budgetMs = targetFps >= 90 ? 11.2 : 17.6;
    return this.ewmaFrameMs > budgetMs * 1.18 || this.stutterRatio > 0.16;
  }

  public hasHeadroom(targetFps: number): boolean {
    const budgetMs = targetFps >= 90 ? 10.0 : 16.2;
    return this.ewmaFrameMs < budgetMs * 0.92 && this.ewmaWorkMs < budgetMs * 0.48 && this.stutterRatio < 0.03;
  }

  public reset(): void {
    this.ewmaFrameMs = 16.6;
    this.ewmaWorkMs = 6.0;
    this.stutterRatio = 0;
  }
}

