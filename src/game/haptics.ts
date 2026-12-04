/**
 * Tactical Haptics Engine (Next-Gen 8.0)
 * Weapon-calibrated & combat-event tactile vibration waveforms for supported mobile/touch devices.
 * Strictly zero-GC, rate-limited to protect vibration motors during rapid SMG fire,
 * and safely no-ops on desktop / iOS Safari / when disabled in settings.
 */

export class TacticalHaptics {
  public enabled = true;
  private lastShotMs = 0;
  private lastEventMs = 0;

  private canVibrate(): boolean {
    return (
      this.enabled &&
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    );
  }

  private pulse(pattern: number | number[], minGapMs = 28): void {
    if (!this.canVibrate()) return;
    const now = performance.now();
    if (now - this.lastEventMs < minGapMs) return;
    this.lastEventMs = now;
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore blocked vibration before user gesture
    }
  }

  /**
   * Weapon-calibrated muzzle recoil tactile kick:
   * - SMGs / Pistols: ultra-crisp 8–11ms tap (rate-limited so rapid fire feels rhythmic, not mushy)
   * - Assault Rifles: punchy 14–18ms pulse
   * - Shotguns / Snipers / Hand Cannons: heavy 26–34ms mechanical thump
   */
  public weaponFire(weaponIndex: number, silenced = false): void {
    if (!this.canVibrate()) return;
    const now = performance.now();
    // Heavy class: M1887(5), AWM(6), SPAS-12(10), M82B(11), Double-Barrel(14), M24(15)
    const isHeavy =
      weaponIndex === 5 ||
      weaponIndex === 6 ||
      weaponIndex === 10 ||
      weaponIndex === 11 ||
      weaponIndex === 14 ||
      weaponIndex === 15;
    // Fast SMG class: MP5(3), Vector(9), UMP-45(13)
    const isSmg = weaponIndex === 3 || weaponIndex === 9 || weaponIndex === 13;
    // Hand cannons: Deagle(4), Revolver(12)
    const isCannon = weaponIndex === 4 || weaponIndex === 12;

    const minGap = isSmg ? 62 : isHeavy ? 85 : 52;
    if (now - this.lastShotMs < minGap) return;
    this.lastShotMs = now;

    const dur = isHeavy
      ? silenced ? 20 : 30
      : isCannon
        ? silenced ? 16 : 22
        : isSmg
          ? silenced ? 6 : 9
          : silenced ? 10 : 15;
    try {
      navigator.vibrate(dur);
    } catch {
      // ignore
    }
  }

  /** Crisp double-tap tactile confirmation when landing a headshot. */
  public headshot(): void {
    this.pulse([14, 22, 26], 40);
  }

  /** Heavy metallic shatter rumble when breaking enemy or player armor. */
  public armorBreak(): void {
    this.pulse([22, 18, 34], 55);
  }

  /** Rhythmic elimination confirmation burst. */
  public elimination(): void {
    this.pulse([16, 20, 20, 24, 34], 70);
  }

  /** Distance-scaled concussive blast shockwave. */
  public explosion(intensity: number): void {
    const k = Math.max(0.2, Math.min(1, intensity));
    const p1 = Math.round(24 + k * 34);
    const p2 = Math.round(18 + k * 28);
    this.pulse([p1, 22, p2, 24, Math.round(14 * k)], 90);
  }

  /** Incoming hit / damage rumble scaled by damage severity. */
  public incomingHit(damage: number): void {
    const dur = Math.round(Math.max(18, Math.min(58, 16 + damage * 0.75)));
    this.pulse(dur, 45);
  }

  /** Subtle movement cue for tactical slide / wall vaulting. */
  public movementAction(): void {
    this.pulse([10, 16, 12], 80);
  }
}
