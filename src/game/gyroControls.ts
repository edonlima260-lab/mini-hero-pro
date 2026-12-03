export type GyroMode = 'off' | 'scope_only' | 'always';

export interface GyroSettings {
  mode: GyroMode;
  sensitivity: number; // 0.2 .. 3.0
  invertY: boolean;
}

type OrientationPermissionApi = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

export class GyroController {
  private active = false;
  private permissionState: 'unknown' | 'granted' | 'denied' | 'unsupported' = 'unknown';
  private lastAlpha: number | null = null;
  private lastBeta: number | null = null;
  private lastGamma: number | null = null;
  private accumYawRad = 0;
  private accumPitchRad = 0;

  private boundListener = (ev: DeviceOrientationEvent) => this.handleOrientation(ev);

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
  }

  public getPermissionState(): 'unknown' | 'granted' | 'denied' | 'unsupported' {
    if (!this.isSupported()) return 'unsupported';
    return this.permissionState;
  }

  public async requestPermission(): Promise<boolean> {
    if (!this.isSupported()) {
      this.permissionState = 'unsupported';
      return false;
    }
    const api = window.DeviceOrientationEvent as OrientationPermissionApi;
    if (typeof api.requestPermission === 'function') {
      try {
        const res = await api.requestPermission();
        this.permissionState = res === 'granted' ? 'granted' : 'denied';
        return res === 'granted';
      } catch {
        this.permissionState = 'denied';
        return false;
      }
    }
    this.permissionState = 'granted';
    return true;
  }

  public start(): void {
    if (this.active || !this.isSupported()) return;
    this.active = true;
    this.lastAlpha = null;
    this.lastBeta = null;
    this.lastGamma = null;
    window.addEventListener('deviceorientation', this.boundListener, true);
  }

  public stop(): void {
    if (!this.active) return;
    this.active = false;
    this.lastAlpha = null;
    this.lastBeta = null;
    this.lastGamma = null;
    this.accumYawRad = 0;
    this.accumPitchRad = 0;
    window.removeEventListener('deviceorientation', this.boundListener, true);
  }

  public dispose(): void {
    this.stop();
  }

  private handleOrientation(ev: DeviceOrientationEvent): void {
    const { alpha, beta, gamma } = ev;
    if (alpha === null || beta === null || gamma === null) return;
    if (this.lastAlpha === null || this.lastBeta === null || this.lastGamma === null) {
      this.lastAlpha = alpha;
      this.lastBeta = beta;
      this.lastGamma = gamma;
      return;
    }

    let dAlpha = alpha - this.lastAlpha;
    if (dAlpha > 180) dAlpha -= 360;
    if (dAlpha < -180) dAlpha += 360;

    const dBeta = beta - this.lastBeta;
    const dGamma = gamma - this.lastGamma;

    this.lastAlpha = alpha;
    this.lastBeta = beta;
    this.lastGamma = gamma;

    // Adapt axes cleanly to landscape vs portrait orientation
    const isLandscape = window.innerWidth > window.innerHeight;
    const yawDeg = isLandscape ? dAlpha : dAlpha;
    const pitchDeg = isLandscape ? dGamma : dBeta;

    // Guard against sudden sensor spikes
    if (Math.abs(yawDeg) > 30 || Math.abs(pitchDeg) > 30) return;

    this.accumYawRad += (yawDeg * Math.PI) / 180;
    this.accumPitchRad += (pitchDeg * Math.PI) / 180;
  }

  public consumeDeltas(settings: GyroSettings, isScopedOrAds: boolean): { dyaw: number; dpitch: number } {
    const rawYaw = this.accumYawRad;
    const rawPitch = this.accumPitchRad;
    this.accumYawRad = 0;
    this.accumPitchRad = 0;

    if (settings.mode === 'off') return { dyaw: 0, dpitch: 0 };
    if (settings.mode === 'scope_only' && !isScopedOrAds) return { dyaw: 0, dpitch: 0 };

    const sens = Math.max(0.2, Math.min(3.0, settings.sensitivity));
    const ySign = settings.invertY ? -1 : 1;
    return {
      dyaw: rawYaw * sens * 0.9,
      dpitch: rawPitch * sens * 0.72 * ySign,
    };
  }
}
