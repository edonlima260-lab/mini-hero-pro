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
  airOffset?: number;
  landDip?: number;
  lootDip?: number;
  equipDrop?: number;
}

export type ProceduralWeaponAnimName = 'reload' | 'inspect' | 'draw';

/**
 * Realistic FPS/TPS Weapon Animation Controller (Call of Duty / Battlefield style):
 * - Smooth Hip <-> ADS aiming transition
 * - Breathing idle sway (tightened while aiming)
 * - Camera look inertia sway
 * - Walk / Sprint figure-8 bobbing + diagonal tactical sprint cant
 * - Spring-damped gunfire recoil (kickback Z, rise Y, barrel pitch X, horizontal roll/yaw jitter)
 * - GLTF/GLB skeletal animation support (AnimationMixer) + rich procedural fallbacks for 'reload', 'inspect', and 'draw'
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

    this.hipPosition = (options.hipPosition ?? new THREE.Vector3(0.25, -0.22, -0.45)).clone();
    this.adsPosition = (options.adsPosition ?? new THREE.Vector3(0.0, -0.14, -0.32)).clone();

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
   * Triggers physical gunfire kickback (Z push, Y rise, X barrel climb, subtle horizontal roll/yaw jitter).
   */
  public triggerFireRecoil(intensity = 1): void {
    const k = THREE.MathUtils.clamp(intensity, 0.35, 2.2);
    this.inspectTimer = 0;
    this.recoilOffset.z = Math.min(0.12, this.recoilOffset.z + 0.052 * k);
    this.recoilOffset.y = Math.min(0.036, this.recoilOffset.y + 0.014 * k);
    this.recoilRotation.x = Math.min(0.2, this.recoilRotation.x + 0.072 * k);
    this.recoilRotation.z = THREE.MathUtils.clamp(
      this.recoilRotation.z + (Math.random() - 0.5) * 0.055 * k,
      -0.09,
      0.09,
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

    // Cancel inspection immediately if player aims, sprints, or reloads
    const extReload = ctx?.reloadProgress ?? 0;
    if (this.isAiming || this.isSprinting || extReload > 0.001) {
      this.inspectTimer = 0;
    }

    // Frame-rate independent smoothing factors
    const posLerp = 1 - Math.exp(-13 * dt);
    const recoilLerp = 1 - Math.exp(-16 * dt);
    const rotLerp = 1 - Math.exp(-14 * dt);

    // 1. Smooth Hip <-> ADS transition
    this.adsBlend = THREE.MathUtils.damp(this.adsBlend, this.isAiming ? 1 : 0, 15, dt);
    this.sprintBlend = THREE.MathUtils.damp(
      this.sprintBlend,
      this.isMoving && this.isSprinting && !this.isAiming ? 1 : 0,
      11,
      dt,
    );
    const targetPos = this.isAiming ? this.adsPosition : this.hipPosition;
    this.currentPosition.lerp(targetPos, posLerp);

    // 2. Breathing Idle Sway (firmer when aiming down sights)
    this.swayTimer += dt * 1.5;
    const swayFactor = THREE.MathUtils.lerp(0.004, 0.001, this.adsBlend);
    const idleX = Math.cos(this.swayTimer) * swayFactor;
    const idleY = Math.sin(this.swayTimer * 2) * swayFactor;

    // 2b. Camera rotation inertia sway
    const lookScale = 1 - this.adsBlend * 0.74;
    const targetLookX = THREE.MathUtils.clamp((ctx?.dYaw ?? 0) * 1.1, -0.038, 0.038) * lookScale;
    const targetLookY = THREE.MathUtils.clamp((ctx?.dPitch ?? 0) * 0.9, -0.03, 0.03) * lookScale;
    this.lookSwayX = THREE.MathUtils.damp(this.lookSwayX, targetLookX, 12, dt);
    this.lookSwayY = THREE.MathUtils.damp(this.lookSwayY, targetLookY, 12, dt);

    // 3. Walk / Sprint Weapon Bobbing + Diagonal Sprint Cant (Call of Duty / Battlefield style)
    let bobX = 0;
    let bobY = 0;
    if (this.isMoving) {
      const speed = this.isSprinting ? 13.5 : 9.2;
      const intensity = this.isAiming ? 0.003 : this.isSprinting ? 0.024 : 0.012;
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

    // 4. Reload animation curve (synced to live GameEngine reloadProgress or standalone timer)
    let reloadDrop = 0;
    let reloadTiltZ = 0;
    let reloadPitchX = 0;
    let rp = extReload;
    if (rp <= 0 && this.standaloneReloadTimer > 0) {
      this.standaloneReloadTimer = Math.max(0, this.standaloneReloadTimer - dt);
      rp = 1 - this.standaloneReloadTimer / this.standaloneReloadDuration;
    } else if (rp > 0) {
      this.standaloneReloadTimer = 0;
    }
    if (rp > 0.001 && rp < 0.999) {
      const rWave = Math.sin(rp * Math.PI);
      reloadDrop = rWave * 0.16;
      reloadTiltZ = -rWave * 0.44;
      reloadPitchX = -Math.sin(rp * Math.PI * 2) * 0.22;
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

    // 7. Spring-damped recoil recovery (zero GC allocation)
    this.recoilOffset.lerp(this.zeroVec, recoilLerp);
    this.recoilRotation.x = THREE.MathUtils.lerp(this.recoilRotation.x, 0, recoilLerp);
    this.recoilRotation.y = THREE.MathUtils.lerp(this.recoilRotation.y, 0, recoilLerp);
    this.recoilRotation.z = THREE.MathUtils.lerp(this.recoilRotation.z, 0, recoilLerp);

    const airOffset = ctx?.airOffset ?? 0;
    const landDip = ctx?.landDip ?? 0;
    const lootDip = ctx?.lootDip ?? 0;

    // 8. Apply final position and damped rotation to the 3D weapon object
    this.weapon.position.set(
      this.currentPosition.x + idleX + bobX - this.lookSwayX * 0.85 + inspectX + this.recoilOffset.x,
      this.currentPosition.y +
        idleY -
        bobY +
        this.lookSwayY * 0.75 +
        inspectY +
        airOffset -
        landDip -
        lootDip -
        reloadDrop -
        drawDrop +
        this.recoilOffset.y,
      this.currentPosition.z + sprintPushZ + inspectZ + this.recoilOffset.z,
    );

    const targetRotX =
      sprintRotX +
      this.recoilRotation.x +
      reloadPitchX +
      inspectRx -
      drawDrop * 2.2 -
      lootDip * 2.1 -
      this.lookSwayY * 1.35;
    const targetRotY = sprintRotY + this.recoilRotation.y + inspectRy + this.lookSwayX * 1.75;
    const targetRotZ = sprintRotZ + this.recoilRotation.z + reloadTiltZ + inspectRz - this.lookSwayX * 0.85;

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
