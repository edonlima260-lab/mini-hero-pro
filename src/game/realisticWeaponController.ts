import * as THREE from 'three';

export interface RealisticWeaponControllerOptions {
  hipPosition?: THREE.Vector3;
  adsPosition?: THREE.Vector3;
  /**
   * When true, binds standalone window mouse/keyboard listeners (LMB fire, RMB ADS, R reload, F inspect, Shift sprint).
   * Leave false when driven by GameEngine so gameplay ammo, pause, keybinds, and mobile touch controls stay authoritative.
   */
  bindInputs?: boolean;
}

export interface RealisticWeaponFrameContext {
  dYaw?: number;
  dPitch?: number;
  /** Normalized reload progress [0..1] when reloading, or 0 when not reloading */
  reloadProgress?: number;
  /** Tactical slide intensity [0..1] for CODM dramatic sideways weapon cant */
  sliding?: number;
  /** Crouched stance stabilization */
  crouching?: boolean;
  /** Reciprocating bolt-carrier impulse [0..1] on gunfire */
  boltKick?: number;
  airOffset?: number;
  landDip?: number;
  lootDip?: number;
  equipDrop?: number;
}

export type ProceduralWeaponAnimName = 'reload' | 'inspect' | 'draw';

/**
 * Realistic FPS/TPS Weapon Animation Controller (Call of Duty Mobile / Modern Warfare style):
 * - Razor-crisp Hip <-> ADS reflex optic alignment
 * - Breathing idle sway (tightened while aiming or crouched)
 * - Camera look inertia sway
 * - Walk / Sprint figure-8 bobbing + diagonal tactical sprint cant + dramatic CODM slide cant
 * - Spring-damped gunfire recoil (kickback Z, rise Y, barrel pitch X, horizontal roll/yaw jitter)
 * - Reciprocating bolt-carrier & multi-stage tactical magazine swap choreography
 * - Zero per-frame heap allocations (no GC spikes)
 */
export class RealisticWeaponController {
  public readonly camera: THREE.Camera;
  public readonly weapon: THREE.Object3D;

  // Base positions (calibrated to Mini Hero Pro viewModel by default, overridable via options)
  public readonly hipPosition: THREE.Vector3;
  public readonly adsPosition: THREE.Vector3;
  public readonly currentPosition: THREE.Vector3;

  // Player movement & stance states
  public isAiming = false;
  public isMoving = false;
  public isSprinting = false;

  // Recoil spring channels
  public readonly recoilOffset = new THREE.Vector3(0, 0, 0);
  public readonly recoilRotation = new THREE.Euler(0, 0, 0);

  // Procedural animation clocks
  public swayTimer = 0;
  public bobTimer = 0;

  // Optional GLTF/GLB embedded skeletal animations (reload, inspect, draw)
  public mixer: THREE.AnimationMixer | null = null;
  public actions: Record<string, THREE.AnimationAction> = {};

  // Reusable zero-allocation math helpers
  private readonly zeroVec = new THREE.Vector3(0, 0, 0);
  private lookSwayX = 0;
  private lookSwayY = 0;
  private adsBlend = 0;
  private sprintBlend = 0;
  private slideBlend = 0;
  private crouchBlend = 0;
  private internalBoltPulse = 0;
  private baseMagY = -0.155;
  private baseBoltZ = -0.03;
  private baseChargeZ = 0.22;

  // Procedural one-shot animation state (for procedural weapons without GLB clips)
  private inspectTimer = 0;
  private inspectDuration = 2.35;
  private drawTimer = 0;
  private drawDuration = 0.34;
  private standaloneReloadTimer = 0;
  private standaloneReloadDuration = 1.65;

  // Optional standalone listeners cleanup
  private readonly boundHandlers: Array<() => void> = [];

  constructor(
    camera: THREE.Camera,
    weaponMesh: THREE.Object3D,
    options: RealisticWeaponControllerOptions = {},
  ) {
    this.camera = camera;
    this.weapon = weaponMesh;

    this.hipPosition = (options.hipPosition ?? new THREE.Vector3(0.24, -0.215, -0.46)).clone();
    this.adsPosition = (options.adsPosition ?? new THREE.Vector3(0.0, -0.148, -0.34)).clone();

    this.currentPosition = this.hipPosition.clone();
    this.weapon.position.copy(this.hipPosition);

    if (options.bindInputs) {
      this._bindInputs();
    }
  }

  /**
   * Configures skeletal animations imported from a GLTF/GLB weapon asset.
   */
  public setupGLTFAnimations(gltf: { animations?: THREE.AnimationClip[] }): void {
    if (!gltf.animations || gltf.animations.length === 0) return;
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.weapon);
    }
    this.mixer = new THREE.AnimationMixer(this.weapon);
    this.actions = {};
    gltf.animations.forEach((clip) => {
      if (!this.mixer) return;
      this.actions[clip.name.toLowerCase()] = this.mixer.clipAction(clip);
    });
  }

  /**
   * Plays a named weapon animation ('reload', 'inspect', 'draw') using GLTF clips if present,
   * or smoothly activates the matching procedural animation curve.
   */
  public playAnimation(name: string, loopOnce = true): void {
    const key = name.toLowerCase();
    const action = this.actions[key];
    if (action) {
      action.reset();
      if (loopOnce) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      action.fadeIn(0.15).play();
    }

    if (key === 'inspect') {
      this.inspectTimer = this.inspectDuration;
    } else if (key === 'draw') {
      this.inspectTimer = 0;
      this.drawTimer = this.drawDuration;
    } else if (key === 'reload') {
      this.inspectTimer = 0;
      this.standaloneReloadTimer = this.standaloneReloadDuration;
    }
  }

  public cancelInspect(): void {
    this.inspectTimer = 0;
  }

  public isInspecting(): boolean {
    return this.inspectTimer > 0.001;
  }

  /**
   * Triggers physical gunfire kickback (Z push, Y rise, X barrel climb, subtle horizontal roll/yaw jitter + bolt blowback).
   */
  public triggerFireRecoil(intensity = 1): void {
    const k = THREE.MathUtils.clamp(intensity, 0.35, 2.2);
    this.inspectTimer = 0;
    this.internalBoltPulse = 1.0;
    this.recoilOffset.z = Math.min(0.125, this.recoilOffset.z + 0.054 * k);
    this.recoilOffset.y = Math.min(0.038, this.recoilOffset.y + 0.015 * k);
    this.recoilRotation.x = Math.min(0.21, this.recoilRotation.x + 0.074 * k);
    this.recoilRotation.z = THREE.MathUtils.clamp(
      this.recoilRotation.z + (Math.random() - 0.5) * 0.056 * k,
      -0.095,
      0.095,
    );
    this.recoilRotation.y = THREE.MathUtils.clamp(
      this.recoilRotation.y + (Math.random() - 0.5) * 0.032 * k,
      -0.06,
      0.06,
    );
  }

  /**
   * Advances all procedural & GLTF weapon animations for the current frame.
   */
  public update(deltaTime: number, ctx?: RealisticWeaponFrameContext): void {
    const dt = Math.min(0.05, Math.max(0.0001, deltaTime));
    if (this.mixer) this.mixer.update(dt);

    // Cancel inspection immediately if player aims, sprints, slides, or reloads
    const extReload = ctx?.reloadProgress ?? 0;
    const targetSlide = THREE.MathUtils.clamp(ctx?.sliding ?? 0, 0, 1);
    if (this.isAiming || this.isSprinting || targetSlide > 0.05 || extReload > 0.001) {
      this.inspectTimer = 0;
    }

    // Frame-rate independent CODM-crisp smoothing factors
    const posLerp = 1 - Math.exp(-16 * dt);
    const recoilLerp = 1 - Math.exp(-18 * dt);
    const rotLerp = 1 - Math.exp(-15 * dt);

    // 1. Smooth Hip <-> ADS, Sprint, Crouch, and CODM Tactical Slide blends
    this.adsBlend = THREE.MathUtils.damp(this.adsBlend, this.isAiming ? 1 : 0, 18, dt);
    this.slideBlend = THREE.MathUtils.damp(this.slideBlend, targetSlide, 14, dt);
    this.crouchBlend = THREE.MathUtils.damp(
      this.crouchBlend,
      ctx?.crouching && !this.isAiming && targetSlide < 0.05 ? 1 : 0,
      10,
      dt,
    );
    this.sprintBlend = THREE.MathUtils.damp(
      this.sprintBlend,
      this.isMoving && this.isSprinting && !this.isAiming && targetSlide < 0.05 ? 1 : 0,
      12,
      dt,
    );
    const targetPos = this.isAiming ? this.adsPosition : this.hipPosition;
    this.currentPosition.lerp(targetPos, posLerp);

    // 2. Breathing Idle Sway (firmer when aiming down sights or crouched)
    this.swayTimer += dt * 1.5;
    const swayFactor = THREE.MathUtils.lerp(0.0038, 0.0008, this.adsBlend) * (1 - this.crouchBlend * 0.25);
    const idleX = Math.cos(this.swayTimer) * swayFactor;
    const idleY = Math.sin(this.swayTimer * 2) * swayFactor;

    // 2b. Camera rotation inertia sway
    const lookScale = 1 - this.adsBlend * 0.78;
    const targetLookX = THREE.MathUtils.clamp((ctx?.dYaw ?? 0) * 1.12, -0.038, 0.038) * lookScale;
    const targetLookY = THREE.MathUtils.clamp((ctx?.dPitch ?? 0) * 0.92, -0.03, 0.03) * lookScale;
    this.lookSwayX = THREE.MathUtils.damp(this.lookSwayX, targetLookX, 13, dt);
    this.lookSwayY = THREE.MathUtils.damp(this.lookSwayY, targetLookY, 13, dt);

    // 3. Walk / Sprint Weapon Bobbing + Diagonal Sprint Cant + CODM Tactical Slide Cant
    let bobX = 0;
    let bobY = 0;
    if (this.isMoving && this.slideBlend < 0.15) {
      const speed = this.isSprinting ? 13.8 : 9.2;
      const intensity = this.isAiming ? 0.0024 : this.isSprinting ? 0.024 : 0.011;
      this.bobTimer += dt * speed;
      bobX = Math.cos(this.bobTimer * 0.5) * intensity;
      bobY = Math.abs(Math.sin(this.bobTimer)) * intensity;
    } else {
      this.bobTimer = 0;
    }

    const sprintRotZ = -0.38 * this.sprintBlend;
    const sprintRotX = -0.18 * this.sprintBlend;
    const sprintRotY = 0.34 * this.sprintBlend;
    const sprintPushZ = 0.05 * this.sprintBlend;

    // CODM Dramatic Tactical Slide Stance (canted ~32° sideways, pulled inward & slightly low)
    const slideOffX = -0.068 * this.slideBlend * (1 - this.adsBlend * 0.7);
    const slideOffY = -0.048 * this.slideBlend * (1 - this.adsBlend * 0.75);
    const slideOffZ = 0.038 * this.slideBlend;
    const slideRotZ = 0.56 * this.slideBlend * (1 - this.adsBlend * 0.65);
    const slideRotX = 0.08 * this.slideBlend;
    const slideRotY = -0.14 * this.slideBlend * (1 - this.adsBlend * 0.7);

    // Subtle Crouched Tactical Ready Cant
    const crouchRotZ = 0.075 * this.crouchBlend;
    const crouchOffY = -0.012 * this.crouchBlend;

    // 4. Multi-Stage Tactical Reload Animation (Mag Drop -> Insert Slap -> Bolt Rack)
    let reloadDrop = 0;
    let reloadTiltZ = 0;
    let reloadPitchX = 0;
    let reloadYawY = 0;
    let magDropOffset = 0;
    let reloadBoltPull = 0;
    let rp = extReload;
    if (rp <= 0 && this.standaloneReloadTimer > 0) {
      this.standaloneReloadTimer = Math.max(0, this.standaloneReloadTimer - dt);
      rp = 1 - this.standaloneReloadTimer / this.standaloneReloadDuration;
    } else if (rp > 0) {
      this.standaloneReloadTimer = 0;
    }
    if (rp > 0.001 && rp < 0.999) {
      const rWave = Math.sin(rp * Math.PI);
      reloadDrop = rWave * 0.135;
      reloadTiltZ = -rWave * 0.52;
      reloadYawY = rWave * 0.24;
      // Phase 1 (0.12..0.46): magazine drops out; Phase 2 (0.46..0.76): fresh mag slams home
      if (rp > 0.12 && rp < 0.76) {
        const magPhase = (rp - 0.12) / 0.64;
        magDropOffset = Math.sin(magPhase * Math.PI) * 0.24;
      }
      // Phase 2 slap impulse at rp ~0.72..0.82
      if (rp > 0.68 && rp < 0.82) {
        const slap = Math.sin(((rp - 0.68) / 0.14) * Math.PI);
        reloadPitchX += slap * 0.12;
        reloadDrop -= slap * 0.025;
      }
      // Phase 3 (0.80..0.96): bolt carrier rack & settle
      if (rp > 0.80 && rp < 0.96) {
        reloadBoltPull = Math.sin(((rp - 0.80) / 0.16) * Math.PI);
        reloadPitchX -= reloadBoltPull * 0.09;
      }
    }

    // 5. Cinematic Weapon Inspect animation (smooth 2-sided showcase tilt & return)
    let inspectX = 0;
    let inspectY = 0;
    let inspectZ = 0;
    let inspectRx = 0;
    let inspectRy = 0;
    let inspectRz = 0;
    if (this.inspectTimer > 0) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
      const p = 1 - this.inspectTimer / this.inspectDuration;
      const env = Math.sin(p * Math.PI);
      const sideFlip = Math.sin(p * Math.PI * 2);
      inspectX = -0.095 * env;
      inspectY = 0.032 * env + Math.sin(p * Math.PI * 3) * 0.008 * env;
      inspectZ = 0.075 * env;
      inspectRx = 0.14 * env + sideFlip * 0.08;
      inspectRy = 0.62 * env + sideFlip * 0.22;
      inspectRz = 0.42 * env - sideFlip * 0.28;
    }

    // 6. Crisp Weapon Draw / Equip raise
    let drawDrop = ctx?.equipDrop ?? 0;
    if (this.drawTimer > 0) {
      this.drawTimer = Math.max(0, this.drawTimer - dt);
      const dp = this.drawTimer / this.drawDuration;
      drawDrop = Math.max(drawDrop, dp * dp * 0.28);
    }

    // 7. Spring-damped recoil recovery + reciprocating bolt carrier decay (zero GC allocation)
    this.internalBoltPulse = Math.max(0, this.internalBoltPulse - dt * 15);
    const boltKick = Math.max(this.internalBoltPulse, ctx?.boltKick ?? 0, reloadBoltPull);

    this.recoilOffset.lerp(this.zeroVec, recoilLerp);
    this.recoilRotation.x = THREE.MathUtils.lerp(this.recoilRotation.x, 0, recoilLerp);
    this.recoilRotation.y = THREE.MathUtils.lerp(this.recoilRotation.y, 0, recoilLerp);
    this.recoilRotation.z = THREE.MathUtils.lerp(this.recoilRotation.z, 0, recoilLerp);

    // Animate internal gun sub-parts (bolt carrier reciprocation & detachable mag drop) if present
    const gunRef = (this.weapon as { gun?: { parts?: Record<string, THREE.Mesh> } }).gun;
    if (gunRef?.parts) {
      const { boltPlate, chargingHandle, mag, umpMag } = gunRef.parts;
      if (boltPlate) {
        boltPlate.position.z = this.baseBoltZ + boltKick * 0.075;
      }
      if (chargingHandle) {
        chargingHandle.position.z = this.baseChargeZ + reloadBoltPull * 0.072;
      }
      if (mag && mag.visible && rp > 0.001 && rp < 0.999) {
        mag.position.y = this.baseMagY - magDropOffset;
      } else if (mag && mag.visible && Math.abs(mag.position.y - this.baseMagY) > 0.002 && mag.scale.y > 0.4) {
        mag.position.y = THREE.MathUtils.damp(mag.position.y, this.baseMagY, 18, dt);
      }
      if (umpMag && umpMag.visible && rp > 0.001 && rp < 0.999) {
        umpMag.position.y = this.baseMagY - magDropOffset;
      } else if (umpMag && umpMag.visible && Math.abs(umpMag.position.y - this.baseMagY) > 0.002) {
        umpMag.position.y = THREE.MathUtils.damp(umpMag.position.y, this.baseMagY, 18, dt);
      }
    }

    const airOffset = ctx?.airOffset ?? 0;
    const landDip = ctx?.landDip ?? 0;
    const lootDip = ctx?.lootDip ?? 0;

    // 8. Apply final position and damped rotation to the 3D weapon object
    this.weapon.position.set(
      this.currentPosition.x + idleX + bobX + slideOffX - this.lookSwayX * 0.85 + inspectX + this.recoilOffset.x,
      this.currentPosition.y +
        idleY -
        bobY +
        slideOffY +
        crouchOffY +
        this.lookSwayY * 0.75 +
        inspectY +
        airOffset -
        landDip -
        lootDip -
        reloadDrop -
        drawDrop +
        this.recoilOffset.y,
      this.currentPosition.z + sprintPushZ + slideOffZ + inspectZ + this.recoilOffset.z,
    );

    const targetRotX =
      sprintRotX +
      slideRotX +
      this.recoilRotation.x +
      reloadPitchX +
      inspectRx -
      drawDrop * 2.2 -
      lootDip * 2.1 -
      this.lookSwayY * 1.35;
    const targetRotY = sprintRotY + slideRotY + reloadYawY + this.recoilRotation.y + inspectRy + this.lookSwayX * 1.75;
    const targetRotZ =
      sprintRotZ + slideRotZ + crouchRotZ + this.recoilRotation.z + reloadTiltZ + inspectRz - this.lookSwayX * 0.85;

    this.weapon.rotation.x = THREE.MathUtils.lerp(this.weapon.rotation.x, targetRotX, rotLerp);
    this.weapon.rotation.y = THREE.MathUtils.lerp(this.weapon.rotation.y, targetRotY, rotLerp);
    this.weapon.rotation.z = THREE.MathUtils.lerp(this.weapon.rotation.z, targetRotZ, rotLerp);
  }

  public dispose(): void {
    for (const unbind of this.boundHandlers) unbind();
    this.boundHandlers.length = 0;
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.weapon);
      this.mixer = null;
    }
    this.actions = {};
  }

  private _bindInputs(): void {
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 0) this.triggerFireRecoil();
      if (e.button === 2) this.isAiming = true;
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) this.isAiming = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyR') this.playAnimation('reload');
      if (e.code === 'KeyF') this.playAnimation('inspect');
      if (e.code === 'ShiftLeft') this.isSprinting = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft') this.isSprinting = false;
    };

    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    this.boundHandlers.push(
      () => window.removeEventListener('mousedown', onMouseDown),
      () => window.removeEventListener('mouseup', onMouseUp),
      () => window.removeEventListener('keydown', onKeyDown),
      () => window.removeEventListener('keyup', onKeyUp),
    );
  }
}
