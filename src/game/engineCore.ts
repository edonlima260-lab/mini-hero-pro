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

export type DeviceHardwareTier = 'ultra_light' | 'mobile_mid' | 'mobile_high' | 'pc_mid' | 'pc_ultra';

export interface DeviceHardwareProfile {
  platform: 'android' | 'ios' | 'pc';
  isMobile: boolean;
  isEntryMobile: boolean;
  tier: DeviceHardwareTier;
  gpuRenderer: string;
  cores: number;
  memoryGb: number;
  recommendedFps: 60 | 90 | 120 | 144;
  tierLabel: string;
}

let cachedHardwareProfile: DeviceHardwareProfile | null = null;

/**
 * Multi-signal hardware & GPU classifier for Android, iOS and PC.
 * Detects low-end mobile GPUs (Mali-G52/G57/T-series, Adreno 5xx/610-619, PowerVR, A10-A13)
 * vs mid/flagship mobile & discrete desktop GPUs without allocating persistent WebGL contexts.
 */
export function detectDeviceHardwareProfile(existingGpuName?: string): DeviceHardwareProfile {
  if (cachedHardwareProfile && !existingGpuName) return cachedHardwareProfile;

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isAndroid = /Android/i.test(ua);
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  const isCoarse = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer:coarse)').matches);
  const isMobile = isAndroid || isIos || isCoarse;
  const platform: 'android' | 'ios' | 'pc' = isAndroid ? 'android' : isIos ? 'ios' : 'pc';

  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || (isMobile ? 4 : 8) : 8;
  const memoryGb =
    typeof navigator !== 'undefined'
      ? ((navigator as unknown as { deviceMemory?: number }).deviceMemory || (isIos ? 4 : isMobile ? 4 : 8))
      : 8;

  let gpuRenderer = existingGpuName || '';
  if (!gpuRenderer && typeof document !== 'undefined') {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        gpuRenderer = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      gpuRenderer = '';
    }
  }

  const weakMobileGpuRe =
    /Mali-G31|Mali-G51|Mali-G52|Mali-G57|Mali-T|Adreno\s*\(TM\)\s*(3|4|5|610|612|616|618|619|620)|PowerVR|IMG|VideoCore|Vivante|Tegra\s*3|SwiftShader|llvmpipe/i;
  const flagshipMobileGpuRe =
    /Adreno\s*\(TM\)\s*(7\d\d|660|650|8\d\d)|Immortalis|Xclipse|Mali-G710|Mali-G715|Mali-G720|Apple\s*M[1-9]|Apple\s*A1[5-9]|Apple\s*GPU/i;
  const desktopUltraGpuRe =
    /RTX|GTX\s*1[6-9]|GTX\s*10[78]|Radeon\s*RX\s*[6789]|Apple\s*M[1-9]|Arc\s*A[57]/i;

  let tier: DeviceHardwareTier;
  if (isMobile) {
    const isWeakGpu = weakMobileGpuRe.test(gpuRenderer);
    const isFlagshipGpu = flagshipMobileGpuRe.test(gpuRenderer);
    if (isWeakGpu || memoryGb <= 4 || cores <= 4) {
      tier = 'ultra_light';
    } else if (isFlagshipGpu && cores >= 6 && memoryGb >= 6) {
      tier = 'mobile_high';
    } else if (isIos && cores >= 6) {
      tier = 'mobile_high';
    } else {
      tier = 'mobile_mid';
    }
  } else {
    if (desktopUltraGpuRe.test(gpuRenderer) || (cores >= 8 && memoryGb >= 8 && !/Intel.*(HD|UHD)\s*(4|5|6)/i.test(gpuRenderer))) {
      tier = 'pc_ultra';
    } else {
      tier = 'pc_mid';
    }
  }

  const isEntryMobile = tier === 'ultra_light';
  const recommendedFps: 60 | 90 | 120 | 144 =
    tier === 'pc_ultra' ? 144 : tier === 'ultra_light' ? 60 : 120;
  const tierLabel =
    tier === 'ultra_light'
      ? `${isIos ? 'iOS' : 'Android'} Ultra-Leve`
      : tier === 'mobile_mid'
        ? `${isIos ? 'iOS' : 'Android'} Turbo`
        : tier === 'mobile_high'
          ? `${isIos ? 'iOS' : 'Android'} Pro 120Hz`
          : tier === 'pc_ultra'
            ? 'PC Ultra 144Hz'
            : 'PC Turbo 120Hz';

  const profile: DeviceHardwareProfile = {
    platform,
    isMobile,
    isEntryMobile,
    tier,
    gpuRenderer,
    cores,
    memoryGb,
    recommendedFps,
    tierLabel,
  };
  if (!existingGpuName) {
    cachedHardwareProfile = profile;
  }
  return profile;
}

/**
 * Zero-allocation EWMA + 1%-Low Frame-Pacing & Thermal Headroom Governor.
 * Tracks per-frame durations, 1% low spikes, and CPU/GPU work budget across 60/90/120/144 FPS
 * so DRS, LOD, and culling lock smooth frame delivery without oscillation.
 */
export class FramePacingGovernor {
  public ewmaFrameMs = 16.6;
  public ewmaWorkMs = 6.0;
  public p99FrameMs = 16.6;
  public stutterRatio = 0;
  private readonly ring = new Float32Array(32);
  private ringIdx = 0;
  private ringCount = 0;

  public sample(dtSec: number, workMs: number): void {
    const frameMs = Math.min(85, Math.max(3.5, dtSec * 1000));
    const safeWork = Math.min(60, Math.max(0.4, workMs));
    this.ewmaFrameMs = this.ewmaFrameMs * 0.88 + frameMs * 0.12;
    this.ewmaWorkMs = this.ewmaWorkMs * 0.86 + safeWork * 0.14;

    this.ring[this.ringIdx] = frameMs;
    this.ringIdx = (this.ringIdx + 1) & 31;
    if (this.ringCount < 32) this.ringCount++;

    // Zero-allocation approximate 95-99th percentile (top-2 max of last 32 frames)
    let max1 = 0;
    let max2 = 0;
    for (let i = 0; i < this.ringCount; i++) {
      const v = this.ring[i];
      if (v >= max1) {
        max2 = max1;
        max1 = v;
      } else if (v > max2) {
        max2 = v;
      }
    }
    this.p99FrameMs = this.p99FrameMs * 0.80 + (max2 > 0 ? max2 : max1) * 0.20;

    const isSpike = frameMs > this.ewmaFrameMs * 1.48 && frameMs > 22;
    this.stutterRatio = this.stutterRatio * 0.93 + (isSpike ? 0.07 : 0);
  }

  public getTargetBudgetMs(targetFps: number): number {
    if (targetFps >= 144) return 7.4;
    if (targetFps >= 120) return 9.2;
    if (targetFps >= 90) return 11.8;
    return 17.2;
  }

  public isUnderThermalStress(targetFps: number): boolean {
    const budgetMs = this.getTargetBudgetMs(targetFps);
    return (
      this.ewmaFrameMs > budgetMs * 1.22 ||
      this.p99FrameMs > Math.max(24, budgetMs * 1.85) ||
      this.stutterRatio > 0.14
    );
  }

  public isSevereStutter(targetFps: number): boolean {
    const budgetMs = this.getTargetBudgetMs(targetFps);
    return this.ewmaFrameMs > Math.max(24, budgetMs * 1.65) || this.stutterRatio > 0.24;
  }

  public hasHeadroom(targetFps: number): boolean {
    const budgetMs = this.getTargetBudgetMs(targetFps);
    return (
      this.ewmaFrameMs < budgetMs * 0.94 &&
      this.ewmaWorkMs < budgetMs * 0.50 &&
      this.stutterRatio < 0.035
    );
  }

  public reset(): void {
    this.ewmaFrameMs = 16.6;
    this.ewmaWorkMs = 6.0;
    this.p99FrameMs = 16.6;
    this.stutterRatio = 0;
    this.ring.fill(0);
    this.ringIdx = 0;
    this.ringCount = 0;
  }
}

