import * as THREE from 'three';
import { ARMOR_TIERS, MODES } from '../data/modes';
import {
  APEX_M_YAW,
  EVA8_PELLET_OFFSETS,
  MASTIFF_PELLET_OFFSETS,
  MOZAMBIQUE_PELLET_OFFSETS,
  PK_PELLET_OFFSETS,
  TRIPLE_TAKE_PELLET_OFFSETS,
  apexFovToVerticalDeg,
  getWeaponOrFallback,
} from '../data/weapons';
import type {
  AimAssistConfig,
  ArmorTier,
  DamagePopup,
  DummyFireMode,
  LiveHudState,
  ModeId,
  MovementState,
  SessionResult,
  SuperglideFeedbackStatus,
  UserSettings,
  WeaponDefinition,
  WeaponId,
} from '../types/game';
import { disposeObject3D } from './core/disposal';
import { damp, wrapAngleRad } from './core/math';
import { advanceFireCooldown } from './core/weaponTiming';
import { buildArenaScene, type WorldBox } from './scene/arenaBuilder';
import { EffectsPool } from './scene/effectsPool';
import {
  TargetAssetPool,
  type TargetBehavior,
  type TargetEntity,
} from './scene/targetFactory';
import {
  buildWeaponViewmodel,
  isAkimboWeapon,
  isHeatWeapon,
} from './scene/viewmodelBuilder';
import { SoundEngine } from './soundEngine';

const DEG2RAD = Math.PI / 180;
const STAND_EYE_HEIGHT = 1.65;
const CROUCH_EYE_HEIGHT = 0.94;
const SLIDE_EYE_HEIGHT = 0.82;
const PLAYER_RADIUS = 0.38;

// Apex Legends / Source Engine movement constants (scaled ~40 HU = 1m)
const APEX_COMBAT_STRAFE_SPEED = 4.45; // ~173 HU/s weapon-out strafe
const APEX_SPRINT_SPEED = 6.65; // ~260 HU/s weapon-out auto-sprint
const APEX_CROUCH_SPEED = 2.45; // ~96 HU/s crouched strafe
const APEX_SLIDE_PEAK_SPEED = 9.8; // ~390 HU/s slide burst
const APEX_GROUND_FRICTION = 4.6;
const APEX_STOP_SPEED = 2.15;
const APEX_GROUND_ACCEL = 9.5;
const APEX_AIR_WISH_CAP = 1.2; // crisp Source air-strafe cap
const APEX_AIR_ACCEL = 105.0; // smooth Source air-strafe curve
const APEX_AIR_MAX_HORIZ_SPEED = 14.5; // allow 13.4 m/s superglide + tap-strafe without throttling
const APEX_JUMP_VEL = 7.15; // ~0.76s Apex jump airtime
const APEX_SLIDE_JUMP_VEL = 7.55; // ~0.80s slide-jump airtime
const APEX_GRAVITY = 18.8;
const APEX_LURCH_WINDOW = 0.5; // post-jump tap-strafe & lurch window
const APEX_BHOP_BUFFER = 0.14; // landing jump buffer for b-hop

// Superglide & mantle constants (real-Apex 1-frame Jump-first difficulty)
const APEX_SUPERGLIDE_SPEED_PERFECT = 13.4;
const APEX_SUPERGLIDE_SPEED_GOOD = 12.2;
const APEX_SUPERGLIDE_JUMP_VEL = 5.15;
const APEX_MANTLE_WINDOW_START = 0.89;
const APEX_MANTLE_PERFECT_START = 0.92;
const APEX_POST_MANTLE_WINDOW = 0.032;
const APEX_POST_MANTLE_LATE = 0.24;
const APEX_SUPERGLIDE_PERFECT_MS = 14;
const APEX_SUPERGLIDE_GOOD_MS = 30;
const APEX_SUPERGLIDE_CHORD_MAX_MS = 32;

// Wall-Bounce (wall jump) constants
const APEX_WALLBOUNCE_VEL_Y = 8.45;
const APEX_FATIGUE_WB_VEL_Y = 7.35;
const APEX_WALL_CLING_MAX = 0.24;
const APEX_WALL_COYOTE_MAX = 0.15;
const APEX_WALL_JUMP_BUFFER = 0.12;

// Wall-Climb (Apex vertical wall scaling) constants
const APEX_DIRECT_MANTLE_MAX_DH = 1.65;
const APEX_CLIMB_TO_MANTLE_DH = 1.35;
const APEX_WALL_CLIMB_MAX_TIME = 1.05;
const APEX_WALL_CLIMB_SPEED_TOP = 3.7;
const APEX_WALL_CLIMB_SPEED_MIN = 0.75;
const APEX_WALL_CLIMB_STRAFE_SPEED = 1.45;
const APEX_WALL_CLIMB_STEP_INTERVAL = 0.24;

export interface AimEngineCallbacks {
  onHudUpdate: (state: LiveHudState) => void;
  onSessionComplete: (result: SessionResult) => void;
  onPointerLockChange: (locked: boolean) => void;
  onWeaponChange: (weaponId: WeaponId) => void;
  onEngineError?: (message: string) => void;
}

export class AimEngine {
  private container: HTMLElement;
  private modeId: ModeId;
  private weapons: WeaponDefinition[];
  private weaponId: WeaponId;
  private armorTier: ArmorTier;
  private settings: UserSettings;
  private callbacks: AimEngineCallbacks;
  private sound = new SoundEngine();

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private raycaster = new THREE.Raycaster();

  // Player Source-Engine movement, crouch, slide, tap-strafe & b-hop state
  private playerPos = new THREE.Vector3(0, STAND_EYE_HEIGHT, 7);
  private playerVel = new THREE.Vector3();
  private jumpOffsetY = 0;
  private yaw = 0;
  private pitch = 0;
  private cameraRoll = 0;
  private isGrounded = true;
  private isCrouchHoldActive = false;
  private isCrouchToggled = false;
  private isSliding = false;
  private slideTimer = 0;
  private slideCooldown = 0;
  private lurchElapsed = 99;
  private bhopBufferTimer = 0;
  private tapStrafeFeedbackTimer = 0;
  private lastYawDelta = 0;
  private lastDirPress: {
    kind: 'fwd' | 'back' | 'left' | 'right';
    timeMs: number;
  } | null = null;
  private currentEyeHeight = STAND_EYE_HEIGHT;
  private crouchBlend = 0;
  private movementState: MovementState = 'stand';
  private activeInputs = new Set<string>();

  // Climbable world geometry & Superglide / Mantle state
  private worldBoxes: WorldBox[] = [];
  private boxMeshes: THREE.Mesh[] = [];
  private isMantling = false;
  private mantleBox: WorldBox | null = null;
  private mantleStartPos = new THREE.Vector3();
  private mantleEndPos = new THREE.Vector3();
  private mantleElapsed = 0;
  private mantleDuration = 0.35;
  private mantleCooldown = 0;
  private postMantleGlideTimer = 0;
  private postMantleLateTimer = 0;
  private lastJumpPressMs = 0;
  private lastCrouchPressMs = 0;
  private pendingSuperglideJumpMs = 0;
  private pendingSuperglideCrouchMs = 0;
  private superglideAttemptedThisMantle = false;
  private superglideBoostTimer = 0;
  private superglideFovKick = 0;
  private superglideCrouchAirTimer = 0;
  private superglideAttempts = 0;
  private superglideSuccesses = 0;
  private superglideStreak = 0;
  private superglideBestStreak = 0;
  private superglideLastStatus: SuperglideFeedbackStatus = 'none';
  private superglideLastDeltaMs: number | null = null;
  private superglideFeedbackTimer = 0;
  private superglideJumpWasCoreWindow = false;
  private lastJumpOnlyMissMs = 0;

  // Wall-Cling & Wall-Bounce state
  private isWallClinging = false;
  private wallClingTimer = 0;
  private wallCoyoteTimer = 0;
  private wallJumpBufferTimer = 0;
  private wallBounceCooldown = 0;
  private wallBounceBoostTimer = 0;
  private wallNormalX = 0;
  private wallNormalZ = 0;
  private wallApproachVelX = 0;
  private wallApproachVelZ = 0;
  private wasSlideJumpAir = false;
  private wallBouncedThisAir = false;
  private lastGroundJumpMs = 0;
  private isJumpFatiguedAir = false;
  private wallBounces = 0;

  // Wall-Climb state
  private isWallClimbing = false;
  private wallClimbBox: WorldBox | null = null;
  private wallClimbNormalX = 0;
  private wallClimbNormalZ = 0;
  private wallClimbStamina = 1;
  private wallClimbElapsed = 0;
  private wallClimbStepTimer = 0;
  private wallClimbExhaustedThisAir = false;

  // Weapon, burst & Nemesis ramp-up state
  private ammo = 27;
  private isReloading = false;
  private reloadTimer = 0;
  private fireCooldown = 0;
  private burstRemaining = 0;
  private burstQueued = false;
  private nemesisCharge = 0;
  private timeSinceNemesisBurst = 10;
  private heatLevel = 0;
  private isOverheated = false;
  private heatCoolDelay = 0;
  private isMouseDown = false;
  private shotQueued = false;
  private isAds = false;
  private adsBlend = 0;
  private chokeProgress = 0;
  private recoilShotIndex = 0;
  private timeSinceLastShot = 1;
  private pendingRecoilRecoveryPitch = 0;

  // Apex Recoil Smoothing tracker
  private yawSamples: { t: number; deg: number }[] = [];
  private smoothedYawSpeed = 0;
  private currentSmoothingFactor = 0;

  // Viewmodel
  private viewmodelGroup: THREE.Group;
  private muzzleLight: THREE.PointLight;
  private muzzleFlashTimer = 0;
  private vmRecoilZ = 0;
  private vmRecoilPitch = 0;
  private vmSwayTime = 0;

  // Entities & visuals (pooled GPU resources)
  private targets: TargetEntity[] = [];
  private nextTargetId = 1;
  private targetAssets = new TargetAssetPool();
  private effectsPool!: EffectsPool;
  private recoilWallMesh: THREE.Mesh | null = null;
  private liftBeamMesh: THREE.Mesh | null = null;

  // Session metrics
  private sessionActive = false;
  private sessionEnded = false;
  private elapsedSec = 0;
  private score = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private headshots = 0;
  private totalDamage = 0;
  private kills = 0;
  private oneClips = 0;
  private ttkListMs: number[] = [];
  private smoothingTriggeredShots = 0;
  private totalPrimaryShots = 0;

  // HUD ephemerals
  private isPointerLocked = false;
  private hitMarker: LiveHudState['hitMarker'] = null;
  private hitMarkerTimer = 0;
  private nextHitId = 1;
  private bannerMessage: string | null = null;
  private bannerTone: LiveHudState['bannerTone'] = 'info';
  private bannerTimer = 0;
  private damagePopups: (DamagePopup & { age: number; targetId: number })[] = [];
  private nextPopupId = 1;
  private stackingDamage = new Map<
    number,
    { total: number; lastTime: number; isHead: boolean; color: string; popupId: number }
  >();

  // Enemy combat & shooting dummy state
  private dummyFireMode: DummyFireMode;
  private losRaycaster = new THREE.Raycaster();

  private playerShield = 100;
  private playerMaxShield = 100;
  private playerHealth = 100;
  private playerMaxHealth = 100;
  private playerRegenDelay = 0;
  private playerIsRegenerating = false;
  private playerDeaths = 0;
  private playerDamageTaken = 0;
  private playerInvulnTimer = 1.2;
  private playerRespawnTimer = 0;
  private damageFlashTimer = 0;
  private damageFlashKind: 'shield' | 'flesh' | 'crack' = 'shield';
  private damageIndicatorAngleDeg = 0;
  private damageIndicatorTimer = 0;
  private damageIndicatorIsShield = true;

  // Aim Assist state (rotational tracking + aim slowdown, OFF = raw MnK)
  private aimAssist: AimAssistConfig;
  private aimAssistTargetId: number | null = null;
  private aimAssistPrevYaw = 0;
  private aimAssistPrevPitch = 0;
  private aimAssistActiveFactor = 0;
  private lastMouseMoveMs = 0;

  // Loop, lifecycle & idle power-saving state
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private lastFrameTime = performance.now();
  private hudEmitAccum = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private needsRender = true;
  private contextLost = false;
  private disposed = false;

  // Scratch vectors to avoid per-frame GC allocations in hot loops
  private _tmpRgt = new THREE.Vector3();
  private _tmpUp = new THREE.Vector3();
  private _tmpV1 = new THREE.Vector3();
  private _tmpV2 = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    modeId: ModeId,
    weapons: WeaponDefinition[],
    weaponId: WeaponId,
    armorTier: ArmorTier,
    dummyFireMode: DummyFireMode,
    aimAssist: AimAssistConfig,
    settings: UserSettings,
    callbacks: AimEngineCallbacks
  ) {
    this.container = container;
    this.modeId = modeId;
    this.weapons = weapons;
    const initialWeapon = getWeaponOrFallback(weapons, weaponId);
    this.weaponId = initialWeapon.id;
    this.armorTier = armorTier;
    this.dummyFireMode = dummyFireMode;
    this.aimAssist = {
      enabled: Boolean(aimAssist.enabled),
      strength: Math.max(0.1, Math.min(1.0, aimAssist.strength || 0.3)),
    };
    this.settings = { ...settings, keybinds: { ...settings.keybinds } };
    this.callbacks = callbacks;
    this.sound.setVolume(settings.soundVolume);
    this.ammo = initialWeapon.magSize;

    // Renderer (guarded against WebGL unavailability)
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      this.disposed = true;
      this.targetAssets.dispose();
      this.sound.dispose();
      const msg =
        'WebGL 3D レンダラーを初期化できませんでした。ブラウザのハードウェアアクセラレーションが有効か確認してください。';
      this.callbacks.onEngineError?.(msg);
      throw err instanceof Error ? err : new Error(msg);
    }

    const initW = Math.max(1, container.clientWidth);
    const initH = Math.max(1, container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(initW, initH);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0f17);
    this.scene.fog = new THREE.Fog(0x0b0f17, 36, 78);

    const vFov = apexFovToVerticalDeg(this.settings.fov);
    const aspect = initW / initH;
    this.playerPos.copy(this.getSpawnPos());
    this.camera = new THREE.PerspectiveCamera(vFov, aspect, 0.08, 120);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.copy(this.playerPos);
    this.scene.add(this.camera);

    // Pooled GPU effects (tracers, decals, enemy projectiles)
    this.effectsPool = new EffectsPool(this.scene);

    // Viewmodel attached to camera
    this.viewmodelGroup = new THREE.Group();
    this.camera.add(this.viewmodelGroup);
    this.muzzleLight = new THREE.PointLight(0xffb454, 0, 5);
    this.muzzleLight.position.set(0.18, -0.14, -0.85);
    this.camera.add(this.muzzleLight);
    buildWeaponViewmodel(this.viewmodelGroup, initialWeapon);

    // Build Arena & Targets
    const arena = buildArenaScene(this.scene, this.modeId);
    this.worldBoxes = arena.worldBoxes;
    this.boxMeshes = arena.boxMeshes;
    this.recoilWallMesh = arena.recoilWallMesh;
    this.liftBeamMesh = arena.liftBeamMesh;
    this.spawnModeTargets();

    // Bind listeners
    this.bindEvents();
    this.renderer.render(this.scene, this.camera);
    this.needsRender = false;
    this.emitHud();

    // Start render loop
    this.lastFrameTime = performance.now();
    this.tick(this.lastFrameTime);
  }

  private getActiveWeapon(): WeaponDefinition {
    return getWeaponOrFallback(this.weapons, this.weaponId);
  }

  private isCrouchingEffective(): boolean {
    return this.isCrouchHoldActive || this.isCrouchToggled;
  }

  private isCodeBound(code: string): boolean {
    const kb = this.settings.keybinds;
    return (
      code === kb.moveForward ||
      code === kb.tapStrafe ||
      code === kb.moveBackward ||
      code === kb.moveLeft ||
      code === kb.moveRight ||
      code === kb.jump ||
      code === kb.jumpAlt ||
      code === kb.crouchHold ||
      code === kb.crouchToggle ||
      code === kb.reload ||
      code === kb.weaponNext ||
      code === kb.weaponPrev ||
      code === kb.clearWall
    );
  }

  public setWeapons(nextWeapons: WeaponDefinition[]) {
    this.weapons = nextWeapons;
    const active = this.getActiveWeapon();
    this.weaponId = active.id;
    this.ammo = Math.min(this.ammo, active.magSize);
    buildWeaponViewmodel(this.viewmodelGroup, active);
    this.needsRender = true;
    this.emitHud();
  }

  public requestLock() {
    if (this.disposed || this.sessionEnded || this.contextLost) return;
    const canvas = this.renderer.domElement;
    try {
      const maybePromise = (
        canvas as HTMLCanvasElement & {
          requestPointerLock: (opts?: {
            unadjustedMovement?: boolean;
          }) => Promise<void> | void;
        }
      ).requestPointerLock({ unadjustedMovement: true });
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          try {
            canvas.requestPointerLock();
          } catch {
            // Ignore secondary pointer lock rejection
          }
        });
      }
    } catch {
      try {
        canvas.requestPointerLock();
      } catch {
        // Ignore pointer lock failure
      }
    }
  }

  public updateSettings(next: UserSettings) {
    this.settings = { ...next, keybinds: { ...next.keybinds } };
    this.sound.setVolume(next.soundVolume);
    this.updateCameraFov();
    this.needsRender = true;
    this.emitHud();
  }

  public setArmorTier(tier: ArmorTier) {
    this.armorTier = tier;
    const cfg = ARMOR_TIERS[tier];
    for (const t of this.targets) {
      t.maxShield = cfg.shieldHp;
      t.shield = cfg.shieldHp;
      t.maxHealth = cfg.healthHp;
      t.health = cfg.healthHp;
      t.armorMat.color.setHex(cfg.threeColor);
      t.armorMat.emissive.setHex(cfg.threeColor);
      t.armorMat.emissiveIntensity = 0.25;
      const shieldMat = t.shieldFill.material as THREE.MeshBasicMaterial;
      shieldMat.color.setHex(cfg.threeColor);
      this.updateTargetBars(t);
    }
    this.showBanner(`アーマー変更: ${cfg.label}`, 'info');
    this.needsRender = true;
    this.emitHud();
  }

  public setDummyFireMode(mode: DummyFireMode) {
    if (this.dummyFireMode === mode) return;
    const prev = this.dummyFireMode;
    this.dummyFireMode = mode;
    this.syncTargetArmaments();
    if (mode === 'off') {
      this.effectsPool.clearEnemyProjectiles();
      this.playerIsRegenerating = false;
      this.damageFlashTimer = 0;
      this.damageIndicatorTimer = 0;
    } else if (prev === 'off') {
      this.playerShield = this.playerMaxShield;
      this.playerHealth = this.playerMaxHealth;
      this.playerRegenDelay = 0;
      this.playerIsRegenerating = false;
      this.playerRespawnTimer = 0;
      this.playerInvulnTimer = 1.0;
    }
    const label =
      mode === 'off' ? 'OFF' : mode === 'normal' ? 'NORMAL' : 'HARD';
    this.showBanner(`ダミー反撃: ${label}`, mode === 'off' ? 'info' : 'crack');
    this.needsRender = true;
    this.emitHud();
  }

  public setAimAssist(next: AimAssistConfig) {
    const enabled = Boolean(next.enabled);
    const strength = Math.max(0.1, Math.min(1.0, Number(next.strength) || 0.3));
    const roundedNext = Math.round(strength * 100);
    const roundedCur = Math.round(this.aimAssist.strength * 100);
    if (this.aimAssist.enabled === enabled && roundedCur === roundedNext) {
      return;
    }
    this.aimAssist = { enabled, strength };
    if (!enabled) {
      this.aimAssistTargetId = null;
      this.aimAssistActiveFactor = 0;
    }
    this.showBanner(
      enabled
        ? `エイムアシスト: ON (${strength.toFixed(2)})`
        : 'エイムアシスト: OFF',
      enabled ? 'crack' : 'info'
    );
    this.needsRender = true;
    this.emitHud();
  }

  private shouldTargetShoot(behavior: TargetBehavior): boolean {
    if (this.dummyFireMode === 'off') return false;
    if (this.modeId === 'firing_range') {
      return (
        behavior === 'combat_shooter' ||
        (this.dummyFireMode === 'hard' && behavior === 'close_strafe')
      );
    }
    if (this.modeId === 'movement_gym') {
      return behavior === 'combat_shooter';
    }
    return true;
  }

  private syncTargetArmaments() {
    for (const t of this.targets) {
      const armed = this.shouldTargetShoot(t.behavior);
      t.canShoot = armed;
      t.weaponGroup.visible = armed;
      if (!armed) {
        t.fireState = 'cooldown';
        t.fireTimer = 1.0 + Math.random() * 0.7;
        t.burstShotsLeft = 0;
        t.muzzleFlash = 0;
        t.muzzleMesh.visible = false;
      }
      const isCrimson =
        t.behavior === 'combat_shooter' || (armed && this.dummyFireMode !== 'off');
      t.visorMat.color.setHex(isCrimson ? 0xf43f5e : 0xfef08a);
      t.visorMat.emissive.setHex(isCrimson ? 0xe11d48 : 0xfacc15);
      t.visorMat.emissiveIntensity = isCrimson ? 0.95 : 0.8;
    }
  }

  public setWeapon(weaponId: WeaponId) {
    const next = getWeaponOrFallback(this.weapons, weaponId);
    if (this.weaponId === next.id) return;
    this.weaponId = next.id;
    this.ammo = next.magSize;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.14;
    this.burstRemaining = 0;
    this.burstQueued = false;
    this.nemesisCharge = 0;
    this.heatLevel = 0;
    this.isOverheated = false;
    this.heatCoolDelay = 0;
    this.recoilShotIndex = 0;
    this.chokeProgress = 0;
    buildWeaponViewmodel(this.viewmodelGroup, next);
    this.callbacks.onWeaponChange(next.id);
    this.needsRender = true;
    this.emitHud();
  }

  private cycleWeapon(delta: 1 | -1) {
    if (this.weapons.length === 0) return;
    const idx = this.weapons.findIndex((w) => w.id === this.weaponId);
    const safeIdx = idx >= 0 ? idx : 0;
    const nextIdx = (safeIdx + delta + this.weapons.length) % this.weapons.length;
    this.setWeapon(this.weapons[nextIdx].id);
  }

  public clearRecoilWall() {
    this.effectsPool.clearWallDecals();
    this.showBanner('リコイル確認壁をクリアしました', 'info');
    this.needsRender = true;
    this.emitHud();
  }

  public finishFiringRangeAndReport() {
    if (this.sessionEnded) return;
    this.finishSession();
  }

  public resetSession() {
    this.sessionEnded = false;
    this.sessionActive = false;
    this.elapsedSec = 0;
    this.score = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.headshots = 0;
    this.totalDamage = 0;
    this.kills = 0;
    this.oneClips = 0;
    this.ttkListMs = [];
    this.smoothingTriggeredShots = 0;
    this.totalPrimaryShots = 0;

    // Weapon & recoil state (full reset including previously leaked fields)
    this.ammo = this.getActiveWeapon().magSize;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.burstRemaining = 0;
    this.burstQueued = false;
    this.nemesisCharge = 0;
    this.timeSinceNemesisBurst = 10;
    this.heatLevel = 0;
    this.isOverheated = false;
    this.heatCoolDelay = 0;
    this.isMouseDown = false;
    this.shotQueued = false;
    this.isAds = false;
    this.adsBlend = 0;
    this.chokeProgress = 0;
    this.recoilShotIndex = 0;
    this.timeSinceLastShot = 1;
    this.pendingRecoilRecoveryPitch = 0;
    this.yawSamples = [];
    this.smoothedYawSpeed = 0;
    this.currentSmoothingFactor = 0;
    this.muzzleLight.intensity = 0;
    this.muzzleFlashTimer = 0;
    this.vmRecoilZ = 0;
    this.vmRecoilPitch = 0;
    this.vmSwayTime = 0;

    // Player movement & camera state
    this.playerPos.copy(this.getSpawnPos());
    this.playerVel.set(0, 0, 0);
    this.jumpOffsetY = 0;
    this.isGrounded = true;
    this.isCrouchHoldActive = false;
    this.isCrouchToggled = false;
    this.isSliding = false;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.lurchElapsed = 99;
    this.bhopBufferTimer = 0;
    this.tapStrafeFeedbackTimer = 0;
    this.lastYawDelta = 0;
    this.lastDirPress = null;
    this.activeInputs.clear();
    this.isMantling = false;
    this.mantleBox = null;
    this.mantleElapsed = 0;
    this.mantleCooldown = 0;
    this.postMantleGlideTimer = 0;
    this.postMantleLateTimer = 0;
    this.lastJumpPressMs = 0;
    this.lastCrouchPressMs = 0;
    this.pendingSuperglideJumpMs = 0;
    this.pendingSuperglideCrouchMs = 0;
    this.superglideAttemptedThisMantle = false;
    this.superglideBoostTimer = 0;
    this.superglideFovKick = 0;
    this.superglideCrouchAirTimer = 0;
    this.superglideAttempts = 0;
    this.superglideSuccesses = 0;
    this.superglideStreak = 0;
    this.superglideBestStreak = 0;
    this.superglideLastStatus = 'none';
    this.superglideLastDeltaMs = null;
    this.superglideFeedbackTimer = 0;
    this.superglideJumpWasCoreWindow = false;
    this.lastJumpOnlyMissMs = 0;
    this.isWallClinging = false;
    this.wallClingTimer = 0;
    this.wallCoyoteTimer = 0;
    this.wallJumpBufferTimer = 0;
    this.wallBounceCooldown = 0;
    this.wallBounceBoostTimer = 0;
    this.wallNormalX = 0;
    this.wallNormalZ = 0;
    this.wallApproachVelX = 0;
    this.wallApproachVelZ = 0;
    this.wasSlideJumpAir = false;
    this.wallBouncedThisAir = false;
    this.lastGroundJumpMs = 0;
    this.isJumpFatiguedAir = false;
    this.wallBounces = 0;
    this.isWallClimbing = false;
    this.wallClimbBox = null;
    this.wallClimbNormalX = 0;
    this.wallClimbNormalZ = 0;
    this.wallClimbStamina = 1;
    this.wallClimbElapsed = 0;
    this.wallClimbStepTimer = 0;
    this.wallClimbExhaustedThisAir = false;
    this.currentEyeHeight = STAND_EYE_HEIGHT;
    this.crouchBlend = 0;
    this.cameraRoll = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.movementState = 'stand';
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(0, 0, 0);
    this.updateCameraFov();

    // Combat, AA & HUD ephemeral state
    this.playerShield = this.playerMaxShield;
    this.playerHealth = this.playerMaxHealth;
    this.playerRegenDelay = 0;
    this.playerIsRegenerating = false;
    this.playerDeaths = 0;
    this.playerDamageTaken = 0;
    this.playerInvulnTimer = 1.2;
    this.playerRespawnTimer = 0;
    this.damageFlashTimer = 0;
    this.damageIndicatorTimer = 0;
    this.aimAssistTargetId = null;
    this.aimAssistActiveFactor = 0;
    this.lastMouseMoveMs = 0;
    this.hitMarker = null;
    this.hitMarkerTimer = 0;
    this.bannerMessage = null;
    this.bannerTimer = 0;
    this.damagePopups = [];
    this.stackingDamage.clear();

    // Clear all pooled scene visuals
    this.effectsPool.clearEnemyProjectiles();
    this.effectsPool.clearTracers();
    this.effectsPool.clearWallDecals();

    this.clearTargets();
    this.spawnModeTargets();
    this.needsRender = true;
    this.emitHud();
  }

  private getSpawnPos(): THREE.Vector3 {
    if (this.modeId === 'movement_gym') {
      return new THREE.Vector3(0, STAND_EYE_HEIGHT, 11.5);
    }
    return new THREE.Vector3(0, STAND_EYE_HEIGHT, 7);
  }

  private getArenaBounds() {
    if (this.modeId === 'movement_gym') {
      return { minX: -19.5, maxX: 19.5, minZ: -19.5, maxZ: 15.5 };
    }
    return { minX: -10.5, maxX: 10.5, minZ: -1.0, maxZ: 11.5 };
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unbindEvents();
    if (document.pointerLockElement === this.renderer.domElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore pointer lock exit errors during teardown
      }
    }
    this.clearTargets();
    this.effectsPool.dispose();
    this.targetAssets.dispose();
    disposeObject3D(this.scene, { includeShared: true });
    this.scene.clear();
    this.sound.dispose();
    this.renderer.dispose();
    this.container.innerHTML = '';
  }

  private clearTargets() {
    for (const t of this.targets) {
      this.scene.remove(t.group);
      this.targetAssets.disposeTargetEntity(t);
    }
    this.targets = [];
  }

  private spawnModeTargets() {
    if (this.modeId === 'close_strafe') {
      this.createTarget('close_strafe', 0, -5.0);
    } else if (this.modeId === 'mid_tracking') {
      this.createTarget('mid_tracking', 0, -20.5);
    } else if (this.modeId === 'flick_switch') {
      this.createTarget('flick_switch', -7.5, -12.0);
      this.createTarget('flick_switch', 0, -16.5);
      this.createTarget('flick_switch', 7.5, -11.0);
    } else if (this.modeId === 'aerial_arc') {
      this.createTarget('aerial_arc', 0, -13.0);
    } else if (this.modeId === 'movement_gym') {
      this.createTarget('combat_shooter', 0, -16.8);
      this.createTarget('static', 15.8, -9.5);
    } else {
      this.createTarget('close_strafe', -3.5, -5.0);
      this.createTarget('mid_tracking', 1.5, -19.5);
      this.createTarget('aerial_arc', 9.0, -13.0);
      this.createTarget('static', -7.8, -9.5);
      this.createTarget('combat_shooter', 4.8, -9.5);
    }
  }

  private createTarget(
    behavior: TargetBehavior,
    x: number,
    z: number
  ): TargetEntity {
    const entity = this.targetAssets.createTargetEntity({
      id: this.nextTargetId++,
      behavior,
      x,
      z,
      armorTier: this.armorTier,
      dummyFireMode: this.dummyFireMode,
      canShoot: this.shouldTargetShoot(behavior),
      playerPos: this.playerPos,
    });
    this.scene.add(entity.group);
    this.targets.push(entity);
    return entity;
  }

  private respawnTarget(t: TargetEntity) {
    const armorCfg = ARMOR_TIERS[this.armorTier];
    t.shield = armorCfg.shieldHp;
    t.maxShield = armorCfg.shieldHp;
    t.health = armorCfg.healthHp;
    t.maxHealth = armorCfg.healthHp;
    t.firstHitTimeMs = null;
    t.reloadedDuringKill = false;
    t.hitFlash = 0;
    t.armorMat.color.setHex(armorCfg.threeColor);
    t.armorMat.emissive.setHex(armorCfg.threeColor);
    t.armorMat.emissiveIntensity = 0.28;

    if (t.behavior === 'close_strafe') {
      if (this.modeId === 'movement_gym') {
        const z = -16.2 - Math.random() * 1.6;
        t.pos.set((Math.random() - 0.5) * 10, 0, z);
        t.baseZ = z;
      } else {
        const z = -4.5 - Math.random() * 2.5;
        t.pos.set((Math.random() - 0.5) * 8, 0, z);
        t.baseZ = z;
      }
      t.vel.set(0, 0, 0);
      t.strafeDir = Math.random() < 0.5 ? -1 : 1;
      t.dirTimer = 0.4 + Math.random() * 0.55;
      t.microStrafeCount = 0;
    } else if (t.behavior === 'combat_shooter') {
      if (this.modeId === 'movement_gym') {
        const z = -17.4 + Math.random() * 1.4;
        t.pos.set((Math.random() - 0.5) * 11, 0, z);
        t.baseZ = z;
      } else {
        const z = -10.8 + Math.random() * 2.4;
        t.pos.set(2.0 + Math.random() * 5.6, 0, z);
        t.baseZ = z;
      }
      t.vel.set(0, 0, 0);
      t.strafeDir = Math.random() < 0.5 ? -1 : 1;
      t.dirTimer = 0.45 + Math.random() * 0.55;
      t.microStrafeCount = 0;
    } else if (t.behavior === 'mid_tracking') {
      const z = -18 - Math.random() * 6;
      t.pos.set((Math.random() - 0.5) * 14, 0, z);
      t.baseZ = z;
      t.vel.set(0, 0, 0);
      t.strafeDir = Math.random() < 0.5 ? -1 : 1;
      t.dirTimer = 1.1 + Math.random() * 1.2;
    } else if (t.behavior === 'flick_switch') {
      let rx = 0;
      let rz = -12;
      for (let attempt = 0; attempt < 12; attempt++) {
        rx = (Math.random() - 0.5) * 22;
        rz = -7.5 - Math.random() * 13;
        const tooClose = this.targets.some(
          (o) => o.id !== t.id && Math.hypot(o.pos.x - rx, o.pos.z - rz) < 4.0
        );
        if (!tooClose) break;
      }
      t.pos.set(rx, 0, rz);
      t.anchorX = rx;
      t.baseZ = rz;
      t.vel.set(0, 0, 0);
    } else if (t.behavior === 'aerial_arc') {
      t.aerialPhase = t.aerialPhase === 'pad' ? 'lift' : 'pad';
      if (t.aerialPhase === 'pad') {
        const side = Math.random() < 0.5 ? -7.5 : 7.5;
        t.pos.set(side, 0, -12);
        t.vel.set(-side * 0.95, 11.2, 0);
      } else {
        t.pos.set(0, 0.1, -13);
        t.vel.set(0, 5.4, 0);
        t.liftHoverTimer = 0;
      }
    }
    t.fireState = 'cooldown';
    t.fireTimer = 0.9 + Math.random() * 0.65;
    t.burstShotsLeft = 0;
    t.shotIntervalTimer = 0;
    t.muzzleFlash = 0;
    t.muzzleMesh.visible = false;
    t.aimPos.copy(this.playerPos);
    if (this.aimAssistTargetId === t.id) {
      this.aimAssistTargetId = null;
      this.aimAssistActiveFactor = 0;
    }
    t.group.position.copy(t.pos);
    this.updateTargetBars(t);
  }

  private updateTargetBars(t: TargetEntity) {
    const shieldRatio = t.maxShield > 0 ? Math.max(0, t.shield / t.maxShield) : 0;
    const hpRatio = t.maxHealth > 0 ? Math.max(0, t.health / t.maxHealth) : 0;

    t.shieldFill.scale.x = Math.max(0.0001, shieldRatio);
    t.shieldFill.position.x = -(1 - shieldRatio) * 0.43;
    t.shieldFill.visible = shieldRatio > 0.001;

    t.healthFill.scale.x = Math.max(0.0001, hpRatio);
    t.healthFill.position.x = -(1 - hpRatio) * 0.43;
  }

  private updateCameraFov() {
    const baseV = apexFovToVerticalDeg(this.settings.fov);
    const zoom = this.getActiveWeapon().adsZoom;
    const adsV = baseV / zoom;
    this.camera.fov =
      baseV +
      (adsV - baseV) * this.adsBlend +
      this.superglideFovKick * (1 - this.adsBlend);
    this.camera.updateProjectionMatrix();
  }

  private showBanner(msg: string, tone: LiveHudState['bannerTone']) {
    this.bannerMessage = msg;
    this.bannerTone = tone;
    this.bannerTimer = 1.25;
  }

  // --- Unified Input Dispatch (Keyboard + Mouse Side Buttons + Scroll Wheel) ---
  private triggerJump() {
    if (this.isGrounded) {
      const nowMs = performance.now();
      const wasSlide = this.isSliding;
      this.isSliding = false;
      // Jumping clears toggle crouch (hold crouch stays active for b-hop!)
      this.isCrouchToggled = false;
      this.wasSlideJumpAir = wasSlide;
      this.isJumpFatiguedAir =
        !wasSlide &&
        this.lastGroundJumpMs > 0 &&
        nowMs - this.lastGroundJumpMs <= 2000;
      this.lastGroundJumpMs = nowMs;
      this.wallBouncedThisAir = false;
      this.wallClimbStamina = 1;
      this.wallClimbElapsed = 0;
      this.wallClimbExhaustedThisAir = false;
      this.playerVel.y = wasSlide ? APEX_SLIDE_JUMP_VEL : APEX_JUMP_VEL;
      this.isGrounded = false;
      this.lurchElapsed = 0;
      this.bhopBufferTimer = 0;
      this.wallJumpBufferTimer = 0;

      // If a directional strafe key was pressed right before jump (<= 65ms), carry its lurch onto takeoff
      if (this.lastDirPress && nowMs - this.lastDirPress.timeMs <= 65) {
        const kind = this.lastDirPress.kind;
        this.lastDirPress = null;
        this.applyApexLurch(kind, false, 1);
      }
    } else if (
      !this.wallBouncedThisAir &&
      (this.isWallClimbing || this.isWallClinging || this.wallCoyoteTimer > 0) &&
      this.wallBounceCooldown <= 0
    ) {
      this.executeWallBounce();
    } else {
      // Buffer jump right before landing (B-hop) or wall contact (Wall Bounce)
      this.bhopBufferTimer = APEX_BHOP_BUFFER;
      if (!this.wallBouncedThisAir) {
        this.wallJumpBufferTimer = APEX_WALL_JUMP_BUFFER;
      }
    }
  }

  private triggerSlideIfEligible() {
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (
      this.isGrounded &&
      !this.isSliding &&
      this.slideCooldown <= 0 &&
      horizSpeed >= 5.1
    ) {
      this.isSliding = true;
      this.slideTimer = 0.82;
      this.slideCooldown = 1.75;
      const boostDir = new THREE.Vector3(this.playerVel.x, 0, this.playerVel.z).normalize();
      this.playerVel.x = boostDir.x * APEX_SLIDE_PEAK_SPEED;
      this.playerVel.z = boostDir.z * APEX_SLIDE_PEAK_SPEED;
    }
  }

  /**
   * Authentic Apex Legends Tap-Strafe & Lurch mechanic:
   * Within 0.50s after jumping, each WheelUp tap-strafe tick or fresh directional tap
   * rotates horizontal momentum via signed XZ angular lurch (never collapses at 180°),
   * preserving 96-99% speed for crisp 90-180° tap-strafes and Ras-strafes.
   */
  private applyApexLurch(
    dirKind: 'fwd' | 'back' | 'left' | 'right',
    isWheelTap = false,
    wheelTicks = 1
  ): boolean {
    if (
      this.isGrounded ||
      this.isMantling ||
      this.isWallClimbing ||
      this.lurchElapsed > APEX_LURCH_WINDOW
    ) {
      return false;
    }

    const kb = this.settings.keybinds;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const rgt = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const lurchDir = new THREE.Vector3();

    if (dirKind === 'fwd') {
      lurchDir.add(fwd);
      // Include held A/D during tap-strafe wheel ticks for silky 90-180° curved whips
      if (this.activeInputs.has(kb.moveLeft)) lurchDir.addScaledVector(rgt, -0.65);
      if (this.activeInputs.has(kb.moveRight)) lurchDir.addScaledVector(rgt, 0.65);
    } else if (dirKind === 'back') {
      lurchDir.sub(fwd);
      if (this.activeInputs.has(kb.moveLeft)) lurchDir.addScaledVector(rgt, -0.5);
      if (this.activeInputs.has(kb.moveRight)) lurchDir.addScaledVector(rgt, 0.5);
    } else if (dirKind === 'left') {
      lurchDir.sub(rgt);
      if (this.activeInputs.has(kb.moveForward)) lurchDir.addScaledVector(fwd, 0.45);
      if (this.activeInputs.has(kb.moveBackward)) lurchDir.addScaledVector(fwd, -0.45);
    } else if (dirKind === 'right') {
      lurchDir.add(rgt);
      if (this.activeInputs.has(kb.moveForward)) lurchDir.addScaledVector(fwd, 0.45);
      if (this.activeInputs.has(kb.moveBackward)) lurchDir.addScaledVector(fwd, -0.45);
    }
    if (lurchDir.lengthSq() === 0) return false;
    lurchDir.normalize();

    const iterations = Math.max(1, Math.min(4, wheelTicks));
    let applied = false;

    for (let i = 0; i < iterations; i++) {
      const currentSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);

      if (currentSpeed < 1.2) {
        const launchSpeed = Math.max(4.6, currentSpeed + 3.2);
        this.playerVel.x = lurchDir.x * launchSpeed;
        this.playerVel.z = lurchDir.z * launchSpeed;
        applied = true;
        continue;
      }

      const curAngle = Math.atan2(this.playerVel.x, this.playerVel.z);
      const targetAngle = Math.atan2(lurchDir.x, lurchDir.z);
      let angleDiff = targetAngle - curAngle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      // Resolve ~180° opposite input smoothly using held A/D or mouse turn direction
      // (+1 = turning left, -1 = turning right in XZ atan2 convention)
      if (Math.abs(Math.abs(angleDiff) - Math.PI) < 0.14) {
        const turnSign = this.activeInputs.has(kb.moveLeft)
          ? 1
          : this.activeInputs.has(kb.moveRight)
            ? -1
            : Math.abs(this.lastYawDelta) > 0.0005
              ? Math.sign(this.lastYawDelta)
              : 1;
        angleDiff = turnSign * Math.PI;
      }

      const decay = Math.max(
        0.32,
        1 - (this.lurchElapsed / APEX_LURCH_WINDOW) * 0.68
      );
      const maxStep = (isWheelTap ? 0.44 : 1.05) * decay;
      const step = Math.sign(angleDiff) * Math.min(Math.abs(angleDiff), maxStep);
      const newAngle = curAngle + step;

      // Real Apex tap-strafes preserve ~99% speed per wheel tick (~96.5% on keyboard lurch)
      const preservedSpeed = Math.max(
        APEX_COMBAT_STRAFE_SPEED,
        currentSpeed * (isWheelTap ? 0.992 : 0.965)
      );
      this.playerVel.x = Math.sin(newAngle) * preservedSpeed;
      this.playerVel.z = Math.cos(newAngle) * preservedSpeed;

      if (Math.abs(step) > 0.035 || isWheelTap) {
        applied = true;
      }
    }

    if (applied) {
      this.tapStrafeFeedbackTimer = 0.34;
    }
    return applied;
  }

  // --- WorldBox Support, Collision, Mantle & Superglide ---
  private getSupportHeight(x: number, z: number, feetY: number): number {
    let supportY = 0;
    for (const box of this.worldBoxes) {
      if (
        x + PLAYER_RADIUS > box.minX &&
        x - PLAYER_RADIUS < box.maxX &&
        z + PLAYER_RADIUS > box.minZ &&
        z - PLAYER_RADIUS < box.maxZ &&
        feetY >= box.topY - 0.18
      ) {
        if (box.topY > supportY) supportY = box.topY;
      }
    }
    return supportY;
  }

  private resolveBoxCollisions(): {
    box: WorldBox;
    normalX: number;
    normalZ: number;
  } | null {
    let touchedWall: {
      box: WorldBox;
      normalX: number;
      normalZ: number;
    } | null = null;

    for (const box of this.worldBoxes) {
      if (this.jumpOffsetY >= box.topY - 0.16) continue;

      const overlapLeft = this.playerPos.x + PLAYER_RADIUS - box.minX;
      const overlapRight = box.maxX - (this.playerPos.x - PLAYER_RADIUS);
      const overlapFront = this.playerPos.z + PLAYER_RADIUS - box.minZ;
      const overlapBack = box.maxZ - (this.playerPos.z - PLAYER_RADIUS);

      if (
        overlapLeft > 0 &&
        overlapRight > 0 &&
        overlapFront > 0 &&
        overlapBack > 0
      ) {
        const minOverlap = Math.min(
          overlapLeft,
          overlapRight,
          overlapFront,
          overlapBack
        );
        let nx = 0;
        let nz = 0;
        if (minOverlap === overlapLeft) {
          this.playerPos.x = box.minX - PLAYER_RADIUS;
          this.playerVel.x = Math.min(0, this.playerVel.x);
          nx = -1;
        } else if (minOverlap === overlapRight) {
          this.playerPos.x = box.maxX + PLAYER_RADIUS;
          this.playerVel.x = Math.max(0, this.playerVel.x);
          nx = 1;
        } else if (minOverlap === overlapFront) {
          this.playerPos.z = box.minZ - PLAYER_RADIUS;
          this.playerVel.z = Math.min(0, this.playerVel.z);
          nz = -1;
        } else {
          this.playerPos.z = box.maxZ + PLAYER_RADIUS;
          this.playerVel.z = Math.max(0, this.playerVel.z);
          nz = 1;
        }
        if (!touchedWall || box.climbable) {
          touchedWall = { box, normalX: nx, normalZ: nz };
        }
      }
    }
    return touchedWall;
  }

  private startMantle(box: WorldBox, normalX: number, normalZ: number) {
    this.isMantling = true;
    this.mantleBox = box;
    this.mantleStartPos.set(
      this.playerPos.x,
      this.jumpOffsetY,
      this.playerPos.z
    );

    const rawEndX = this.playerPos.x - normalX * (PLAYER_RADIUS + 0.26);
    const rawEndZ = this.playerPos.z - normalZ * (PLAYER_RADIUS + 0.26);
    const endX = Math.max(box.minX + 0.18, Math.min(box.maxX - 0.18, rawEndX));
    const endZ = Math.max(box.minZ + 0.18, Math.min(box.maxZ - 0.18, rawEndZ));
    this.mantleEndPos.set(endX, box.topY, endZ);

    const climbHeight = Math.max(0.1, box.topY - this.jumpOffsetY);
    this.mantleDuration = Math.max(0.24, Math.min(0.62, 0.18 + climbHeight * 0.21));
    this.mantleElapsed = 0;

    // Reset input chord timers so the jump that started climbing never triggers false early superglide
    this.lastJumpPressMs = 0;
    this.lastCrouchPressMs = 0;
    this.pendingSuperglideJumpMs = 0;
    this.pendingSuperglideCrouchMs = 0;
    this.superglideAttemptedThisMantle = false;
    this.superglideJumpWasCoreWindow = false;
    this.lastJumpOnlyMissMs = 0;
    this.postMantleGlideTimer = 0;
    this.postMantleLateTimer = 0;
    this.isWallClinging = false;
    this.wallClingTimer = 0;
    this.wallCoyoteTimer = 0;
    this.wallJumpBufferTimer = 0;
    this.isWallClimbing = false;
    this.wallClimbBox = null;
    this.wallClimbElapsed = 0;
    this.wallClimbStepTimer = 0;

    this.isSliding = false;
    this.isCrouchToggled = false;
    this.playerVel.set(0, 0, 0);
    this.sound.playMantle();
  }

  private startWallClimb(
    box: WorldBox,
    normalX: number,
    normalZ: number,
    approachVelX: number,
    approachVelZ: number
  ) {
    this.isWallClimbing = true;
    this.wallClimbBox = box;
    this.wallClimbNormalX = normalX;
    this.wallClimbNormalZ = normalZ;
    this.wallNormalX = normalX;
    this.wallNormalZ = normalZ;
    this.wallApproachVelX = approachVelX;
    this.wallApproachVelZ = approachVelZ;
    this.wallClimbElapsed = 0;
    this.wallCoyoteTimer = APEX_WALL_COYOTE_MAX;
    this.isWallClinging = false;
    this.wallClingTimer = 0;
    this.wallJumpBufferTimer = 0;
    this.isSliding = false;
    this.isCrouchToggled = false;
    this.sound.playWallClimbStep(this.wallClimbStamina);
    this.wallClimbStepTimer = APEX_WALL_CLIMB_STEP_INTERVAL;
  }

  private executeWallBounce() {
    if (this.wallBouncedThisAir) return;
    const kb = this.settings.keybinds;
    const nx = this.wallNormalX;
    const nz = this.wallNormalZ;
    const tx = -nz;
    const tz = nx;

    const climbedLong = this.isWallClimbing && this.wallClimbElapsed > 0.26;
    const incomingSpeed = Math.hypot(
      this.wallApproachVelX,
      this.wallApproachVelZ
    );
    const isFull =
      !climbedLong &&
      (this.wasSlideJumpAir ||
        (incomingSpeed >= 5.2 && !this.isJumpFatiguedAir));

    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const rgt = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    let forwardInput = 0;
    let rightInput = 0;
    if (this.activeInputs.has(kb.moveForward)) forwardInput += 1;
    if (this.activeInputs.has(kb.moveBackward)) forwardInput -= 1;
    if (this.activeInputs.has(kb.moveRight)) rightInput += 1;
    if (this.activeInputs.has(kb.moveLeft)) rightInput -= 1;

    const wishDir = new THREE.Vector3();
    if (forwardInput !== 0 || rightInput !== 0) {
      wishDir
        .addScaledVector(fwd, forwardInput)
        .addScaledVector(rgt, rightInput)
        .normalize();
    }

    const tangentWish = wishDir.x * tx + wishDir.z * tz;
    const intoWallWish = wishDir.x * -nx + wishDir.z * -nz;
    const vParallel = this.wallApproachVelX * tx + this.wallApproachVelZ * tz;

    const outSpeed = (isFull ? 7.2 : 5.6) + (intoWallWish <= 0.35 ? 0.6 : 0);
    const tangentSpeed = Math.max(
      -7.8,
      Math.min(7.8, vParallel * 0.85 + tangentWish * 2.4)
    );

    let vx = nx * outSpeed + tx * tangentSpeed;
    let vz = nz * outSpeed + tz * tangentSpeed;
    const mag = Math.hypot(vx, vz);
    const minSpeed = isFull ? 9.2 : 7.4;
    const maxSpeed = 11.8;
    const clampedMag = Math.max(minSpeed, Math.min(maxSpeed, mag || minSpeed));
    if (mag > 0.001) {
      vx = (vx / mag) * clampedMag;
      vz = (vz / mag) * clampedMag;
    } else {
      vx = nx * clampedMag;
      vz = nz * clampedMag;
    }

    this.playerVel.set(
      vx,
      isFull ? APEX_WALLBOUNCE_VEL_Y : APEX_FATIGUE_WB_VEL_Y,
      vz
    );
    this.playerPos.x += nx * 0.08;
    this.playerPos.z += nz * 0.08;

    this.lurchElapsed = 0; // enable immediate Wall-Bounce -> Tap-Strafe chaining!
    this.isWallClimbing = false;
    this.wallClimbBox = null;
    this.wallClimbElapsed = 0;
    this.wallClimbStepTimer = 0;
    this.wallClimbStamina = 0;
    this.wallClimbExhaustedThisAir = true;
    this.isWallClinging = false;
    this.wallClingTimer = 0;
    this.wallCoyoteTimer = 0;
    this.wallJumpBufferTimer = 0;
    this.wallBounceCooldown = 0.24;
    this.wallBounceBoostTimer = 0.55;
    this.wallBouncedThisAir = true;
    this.wallBounces++;
    this.superglideFovKick = Math.max(
      this.superglideFovKick,
      isFull ? 4.5 : 2.8
    );

    this.sound.playWallBounce(isFull);
    this.showBanner(
      isFull ? 'WALL BOUNCE!' : 'FATIGUE WALL BOUNCE',
      'crack'
    );
  }

  private isInSuperglideWindow(): boolean {
    const inLateMantle =
      this.isMantling &&
      this.mantleDuration > 0 &&
      this.mantleElapsed / this.mantleDuration >= APEX_MANTLE_WINDOW_START;
    return inLateMantle || this.postMantleGlideTimer > 0;
  }

  private isMantleEarlyZone(): boolean {
    if (!this.isMantling || this.mantleDuration <= 0) return false;
    const progress = this.mantleElapsed / this.mantleDuration;
    return progress >= 0.32 && progress < APEX_MANTLE_WINDOW_START;
  }

  private recordSuperglideMiss(
    status: Exclude<SuperglideFeedbackStatus, 'none' | 'perfect' | 'good'>,
    deltaMs: number | null
  ) {
    this.superglideAttempts++;
    this.superglideStreak = 0;
    this.superglideAttemptedThisMantle = true;
    this.superglideLastStatus = status;
    this.superglideLastDeltaMs = deltaMs;
    this.superglideFeedbackTimer = 1.9;
  }

  private executeSuperglide(deltaMs: number) {
    const isPerfect =
      deltaMs >= 0 &&
      deltaMs <= APEX_SUPERGLIDE_PERFECT_MS &&
      this.superglideJumpWasCoreWindow;
    const kb = this.settings.keybinds;

    // Snap cleanly onto top lip so player clears the ledge in ANY launch direction (W/A/S/D)
    if (this.isMantling) {
      this.playerPos.x = this.mantleEndPos.x;
      this.playerPos.z = this.mantleEndPos.z;
    }
    this.jumpOffsetY = Math.max(
      this.jumpOffsetY,
      (this.mantleBox?.topY ?? this.jumpOffsetY) + 0.05
    );

    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const rgt = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    let forwardInput = 0;
    let rightInput = 0;
    if (this.activeInputs.has(kb.moveForward)) forwardInput += 1;
    if (this.activeInputs.has(kb.moveBackward)) forwardInput -= 1;
    if (this.activeInputs.has(kb.moveRight)) rightInput += 1;
    if (this.activeInputs.has(kb.moveLeft)) rightInput -= 1;

    const launchDir = new THREE.Vector3();
    if (forwardInput !== 0 || rightInput !== 0) {
      launchDir
        .addScaledVector(fwd, forwardInput)
        .addScaledVector(rgt, rightInput)
        .normalize();
    } else {
      launchDir.copy(fwd);
    }

    const speed = isPerfect
      ? APEX_SUPERGLIDE_SPEED_PERFECT
      : APEX_SUPERGLIDE_SPEED_GOOD;
    this.playerVel.x = launchDir.x * speed;
    this.playerVel.z = launchDir.z * speed;
    this.playerVel.y = APEX_SUPERGLIDE_JUMP_VEL;

    this.isMantling = false;
    this.mantleBox = null;
    this.postMantleGlideTimer = 0;
    this.postMantleLateTimer = 0;
    this.isGrounded = false;
    this.isSliding = false;
    this.isCrouchToggled = false;
    this.wallBouncedThisAir = false;
    this.isJumpFatiguedAir = false;
    this.isWallClimbing = false;
    this.wallClimbBox = null;
    this.wallClimbStamina = 1;
    this.wallClimbElapsed = 0;
    this.wallClimbStepTimer = 0;
    this.wallClimbExhaustedThisAir = false;
    this.lurchElapsed = 0; // allows immediate Superglide -> Tap-Strafe chaining!
    this.mantleCooldown = 0.28;
    this.superglideBoostTimer = 0.65;
    this.superglideFovKick = isPerfect ? 7.5 : 5.0;
    this.superglideCrouchAirTimer = 0.45;
    this.superglideAttemptedThisMantle = true;
    this.superglideJumpWasCoreWindow = false;
    this.lastJumpOnlyMissMs = 0;

    const roundedDelta = Math.round(deltaMs);
    this.superglideAttempts++;
    this.superglideSuccesses++;
    this.superglideStreak++;
    if (this.superglideStreak > this.superglideBestStreak) {
      this.superglideBestStreak = this.superglideStreak;
    }
    this.superglideLastStatus = isPerfect ? 'perfect' : 'good';
    this.superglideLastDeltaMs = roundedDelta;
    this.superglideFeedbackTimer = 1.9;

    const sign = roundedDelta >= 0 ? `+${roundedDelta}` : `${roundedDelta}`;
    this.sound.playSuperglide(isPerfect);
    this.showBanner(
      isPerfect
        ? `PERFECT SUPERGLIDE! (${sign}ms)`
        : `SUPERGLIDE! (${sign}ms)`,
      'oneclip'
    );
  }

  private handleSuperglideCrouchInput(isHold: boolean): boolean {
    const nowMs = performance.now();
    if (
      this.pendingSuperglideJumpMs > 0 &&
      !this.superglideAttemptedThisMantle
    ) {
      const deltaMs = nowMs - this.pendingSuperglideJumpMs;
      if (deltaMs >= 0 && deltaMs <= APEX_SUPERGLIDE_GOOD_MS) {
        this.pendingSuperglideJumpMs = 0;
        this.lastCrouchPressMs = nowMs;
        this.executeSuperglide(deltaMs);
        if (isHold) this.isCrouchHoldActive = true;
        return true;
      } else if (deltaMs > APEX_SUPERGLIDE_GOOD_MS && deltaMs <= 140) {
        this.pendingSuperglideJumpMs = 0;
        this.lastCrouchPressMs = nowMs;
        this.recordSuperglideMiss('crouch_late', Math.round(deltaMs));
        if (isHold) this.isCrouchHoldActive = true;
        return true;
      }
    }
    if (
      this.lastJumpOnlyMissMs > 0 &&
      nowMs - this.lastJumpOnlyMissMs <= 140 &&
      this.superglideLastStatus === 'jump_only'
    ) {
      // Upgrade recent jump_only miss in-place without double-incrementing attempts
      this.superglideLastStatus = 'crouch_late';
      this.superglideLastDeltaMs = Math.round(nowMs - this.lastJumpOnlyMissMs);
      this.superglideFeedbackTimer = 1.9;
      this.lastJumpOnlyMissMs = 0;
      this.lastCrouchPressMs = nowMs;
      return false;
    }
    this.lastCrouchPressMs = nowMs;
    if (this.isInSuperglideWindow() && !this.superglideAttemptedThisMantle) {
      this.pendingSuperglideCrouchMs = nowMs;
      if (isHold) this.isCrouchHoldActive = true;
      return true;
    }
    if (this.isMantleEarlyZone() && !this.superglideAttemptedThisMantle) {
      if (this.lastJumpPressMs > 0 && nowMs - this.lastJumpPressMs <= 65) {
        this.recordSuperglideMiss('early', null);
      }
      if (isHold) this.isCrouchHoldActive = true;
      return true;
    }
    if (this.postMantleLateTimer > 0 && !this.superglideAttemptedThisMantle) {
      if (this.lastJumpPressMs > 0 && nowMs - this.lastJumpPressMs <= 65) {
        this.recordSuperglideMiss('late', null);
      } else if (
        this.lastJumpPressMs > 0 &&
        nowMs - this.lastJumpPressMs <= 165
      ) {
        this.recordSuperglideMiss(
          'crouch_late',
          Math.round(nowMs - this.lastJumpPressMs)
        );
      }
    }
    return false;
  }

  private handleInputPress(
    code: string,
    isRepeat: boolean,
    isWheel = false,
    wheelTicks = 1
  ) {
    const kb = this.settings.keybinds;
    let didTapStrafe = false;

    // Air lurch / Tap-strafe on fresh directional press or scroll tick
    if (!isRepeat) {
      if (code === kb.tapStrafe) {
        didTapStrafe = this.applyApexLurch('fwd', isWheel, wheelTicks);
      } else if (code === kb.moveForward) {
        this.lastDirPress = { kind: 'fwd', timeMs: performance.now() };
        this.applyApexLurch('fwd', false, 1);
      } else if (code === kb.moveBackward) {
        this.lastDirPress = { kind: 'back', timeMs: performance.now() };
        this.applyApexLurch('back', false, 1);
      } else if (code === kb.moveLeft) {
        this.lastDirPress = { kind: 'left', timeMs: performance.now() };
        this.applyApexLurch('left', false, 1);
      } else if (code === kb.moveRight) {
        this.lastDirPress = { kind: 'right', timeMs: performance.now() };
        this.applyApexLurch('right', false, 1);
      }
    }

    if (code === kb.jump || code === kb.jumpAlt) {
      if (!isRepeat) {
        const nowMs = performance.now();
        if (
          this.pendingSuperglideCrouchMs > 0 &&
          !this.superglideAttemptedThisMantle &&
          nowMs - this.pendingSuperglideCrouchMs <= 65
        ) {
          // Real Apex requires Jump BEFORE or same-ms as Crouch; Crouch-first fails as crouch_early!
          const deltaMs = Math.round(this.pendingSuperglideCrouchMs - nowMs);
          this.pendingSuperglideCrouchMs = 0;
          this.lastJumpPressMs = nowMs;
          this.recordSuperglideMiss('crouch_early', deltaMs);
          if (this.isMantling) {
            this.playerPos.x = this.mantleEndPos.x;
            this.playerPos.z = this.mantleEndPos.z;
            this.jumpOffsetY = this.mantleEndPos.y;
            this.isMantling = false;
            this.mantleBox = null;
            this.isGrounded = true;
          }
          this.triggerJump();
        } else {
          this.lastJumpPressMs = nowMs;
          if (
            this.isInSuperglideWindow() &&
            !this.superglideAttemptedThisMantle
          ) {
            this.pendingSuperglideJumpMs = nowMs;
            this.superglideJumpWasCoreWindow =
              (this.isMantling &&
                this.mantleDuration > 0 &&
                this.mantleElapsed / this.mantleDuration >=
                  APEX_MANTLE_PERFECT_START) ||
              this.postMantleGlideTimer >= 0.006;
          } else if (
            this.isMantleEarlyZone() &&
            !this.superglideAttemptedThisMantle
          ) {
            if (
              this.lastCrouchPressMs > 0 &&
              nowMs - this.lastCrouchPressMs <= 65
            ) {
              this.recordSuperglideMiss('early', null);
            }
          } else if (this.isMantling) {
            // Ignore jump presses during early clamber climb
          } else {
            if (
              this.postMantleLateTimer > 0 &&
              !this.superglideAttemptedThisMantle &&
              this.lastCrouchPressMs > 0 &&
              nowMs - this.lastCrouchPressMs <= 65
            ) {
              this.recordSuperglideMiss('late', null);
            }
            this.triggerJump();
          }
        }
      }
    }
    if (code === kb.crouchHold && !isWheel) {
      if (!isRepeat) {
        if (!this.handleSuperglideCrouchInput(true)) {
          this.triggerSlideIfEligible();
          this.isCrouchHoldActive = true;
        }
      }
    }
    if (code === kb.crouchToggle && !isWheel) {
      if (!isRepeat) {
        if (!this.handleSuperglideCrouchInput(false)) {
          if (this.isCrouchToggled) {
            this.isCrouchToggled = false;
            if (!this.isCrouchHoldActive) this.isSliding = false;
          } else {
            this.triggerSlideIfEligible();
            this.isCrouchToggled = true;
          }
        }
      }
    }
    if (code === kb.reload && !isRepeat) {
      this.startReload();
    }
    // Suppress accidental weapon cycling during active tap-strafe scroll ticks
    if (code === kb.weaponNext && !isRepeat && !didTapStrafe) {
      this.cycleWeapon(1);
    }
    if (code === kb.weaponPrev && !isRepeat && !didTapStrafe) {
      this.cycleWeapon(-1);
    }
    if (code === kb.clearWall && !isRepeat && this.modeId === 'firing_range') {
      this.clearRecoilWall();
    }
  }

  private handleInputRelease(code: string) {
    const kb = this.settings.keybinds;
    if (code === kb.crouchHold) {
      this.isCrouchHoldActive = false;
      if (!this.isCrouchToggled) {
        this.isSliding = false;
      }
    }
  }

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.needsRender = true;
  };

  private releaseAllTransientInputs() {
    this.isMouseDown = false;
    this.shotQueued = false;
    this.burstQueued = false;
    this.isAds = false;
    this.isCrouchHoldActive = false;
    this.isCrouchToggled = false;
    this.isSliding = false;
    this.isMantling = false;
    this.mantleBox = null;
    this.postMantleGlideTimer = 0;
    this.postMantleLateTimer = 0;
    this.lastJumpPressMs = 0;
    this.lastCrouchPressMs = 0;
    this.pendingSuperglideJumpMs = 0;
    this.pendingSuperglideCrouchMs = 0;
    this.superglideBoostTimer = 0;
    this.superglideFovKick = 0;
    this.superglideCrouchAirTimer = 0;
    this.superglideJumpWasCoreWindow = false;
    this.lastJumpOnlyMissMs = 0;
    this.isWallClinging = false;
    this.wallClingTimer = 0;
    this.wallCoyoteTimer = 0;
    this.wallJumpBufferTimer = 0;
    this.wallBounceCooldown = 0;
    this.wallBounceBoostTimer = 0;
    this.wasSlideJumpAir = false;
    this.wallBouncedThisAir = false;
    this.lastGroundJumpMs = 0;
    this.isJumpFatiguedAir = false;
    this.isWallClimbing = false;
    this.wallClimbBox = null;
    this.wallClimbNormalX = 0;
    this.wallClimbNormalZ = 0;
    this.wallClimbStamina = 1;
    this.wallClimbElapsed = 0;
    this.wallClimbStepTimer = 0;
    this.wallClimbExhaustedThisAir = false;
    this.tapStrafeFeedbackTimer = 0;
    this.damageFlashTimer = 0;
    this.damageIndicatorTimer = 0;
    this.aimAssistTargetId = null;
    this.aimAssistActiveFactor = 0;
    this.lastMouseMoveMs = 0;
    this.effectsPool.clearEnemyProjectiles();
    this.lastYawDelta = 0;
    this.lastDirPress = null;
    this.activeInputs.clear();
    this.needsRender = true;
  }

  private onWindowBlur = () => {
    if (this.disposed) return;
    this.releaseAllTransientInputs();
    this.emitHud();
  };

  private onVisibilityChange = () => {
    if (this.disposed) return;
    if (document.hidden) {
      this.releaseAllTransientInputs();
      this.emitHud();
    } else {
      this.lastFrameTime = performance.now();
      this.needsRender = true;
    }
  };

  private onPointerLockError = () => {
    if (this.disposed) return;
    this.showBanner('視点ロックに失敗しました。もう一度クリックしてください', 'info');
    this.emitHud();
  };

  private onWebGLContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.releaseAllTransientInputs();
    if (document.pointerLockElement === this.renderer.domElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
    this.callbacks.onEngineError?.(
      'グラフィックスコンテキスト（WebGL）が一時的に失われました。復帰を待機中か、ページを再読み込みしてください。'
    );
  };

  private onWebGLContextRestored = () => {
    if (this.disposed) return;
    this.contextLost = false;
    this.lastFrameTime = performance.now();
    this.needsRender = true;
    this.callbacks.onEngineError?.('');
    this.emitHud();
  };

  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.isPointerLocked = locked;
    if (!locked) {
      this.releaseAllTransientInputs();
    } else {
      this.lastFrameTime = performance.now();
      this.needsRender = true;
      if (!this.sessionActive && !this.sessionEnded) {
        this.sessionActive = true;
      }
    }
    this.callbacks.onPointerLockChange(locked);
    this.emitHud();
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.isPointerLocked || this.sessionEnded) return;
    const mx = Math.max(-450, Math.min(450, e.movementX));
    const my = Math.max(-450, Math.min(450, e.movementY));
    const now = performance.now();
    this.lastMouseMoveMs = now;

    const weapon = this.getActiveWeapon();
    const adsScale = this.isAds
      ? this.settings.adsMultiplier / Math.pow(weapon.adsZoom, 0.72)
      : 1;
    let aaMult = 1;
    if (this.aimAssist.enabled && this.aimAssistActiveFactor > 0) {
      const flickEase = Math.abs(mx) > 45 ? 0.5 : 1;
      const slowdown = Math.min(
        0.55,
        this.aimAssist.strength * 0.58 * this.aimAssistActiveFactor * flickEase
      );
      aaMult = 1 - slowdown;
    }
    const degPerCount = this.settings.apexSens * APEX_M_YAW * adsScale * aaMult;
    const radPerCount = degPerCount * DEG2RAD;

    const deltaYaw = -mx * radPerCount;
    this.yaw += deltaYaw;
    if (Math.abs(deltaYaw) > 0.0001) {
      this.lastYawDelta = deltaYaw;
    }
    this.pitch -= my * radPerCount;
    const maxPitch = Math.PI / 2 - 0.04;
    this.pitch = Math.max(-maxPitch, Math.min(maxPitch, this.pitch));

    const absYawDeg = Math.abs(mx * degPerCount);
    if (absYawDeg > 0) {
      this.yawSamples.push({ t: now, deg: absYawDeg });
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.isPointerLocked || this.sessionEnded) return;
    if (e.button === 0) {
      this.isMouseDown = true;
      this.shotQueued = true;
      if (this.getActiveWeapon().burstCount > 1) {
        this.burstQueued = true;
      }
    } else if (e.button === 2) {
      if (this.settings.adsMode === 'toggle') {
        this.isAds = !this.isAds;
      } else {
        this.isAds = true;
      }
    } else if (e.button === 1 || e.button === 3 || e.button === 4) {
      e.preventDefault();
      const code = `Mouse${e.button}`;
      const wasDown = this.activeInputs.has(code);
      this.activeInputs.add(code);
      this.handleInputPress(code, wasDown, false);
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.isMouseDown = false;
    } else if (e.button === 2 && this.settings.adsMode === 'hold') {
      this.isAds = false;
    } else if (e.button === 1 || e.button === 3 || e.button === 4) {
      const code = `Mouse${e.button}`;
      this.activeInputs.delete(code);
      this.handleInputRelease(code);
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.isPointerLocked || this.sessionEnded) return;
    e.preventDefault();
    if (Math.abs(e.deltaY) < 0.5) return;
    const code = e.deltaY < 0 ? 'WheelUp' : 'WheelDown';
    const wheelTicks = Math.max(
      1,
      Math.min(4, Math.round(Math.abs(e.deltaY) / 75))
    );
    this.handleInputPress(code, false, true, wheelTicks);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.isPointerLocked || this.sessionEnded) return;
    const code = e.code;

    if (
      this.isCodeBound(code) ||
      code === 'Space' ||
      code === 'Tab' ||
      /^Digit[0-9]$/.test(code)
    ) {
      e.preventDefault();
    }

    const wasDown = this.activeInputs.has(code);
    this.activeInputs.add(code);

    // Direct 1-0 weapon slot selection (only if digit isn't rebound to another action)
    if (!this.isCodeBound(code)) {
      if (/^Digit[1-9]$/.test(code)) {
        const slot = Number(code.slice(5)) - 1;
        if (slot >= 0 && slot < this.weapons.length) {
          this.setWeapon(this.weapons[slot].id);
        }
        return;
      }
      if (code === 'Digit0' && this.weapons.length >= 10) {
        this.setWeapon(this.weapons[9].id);
        return;
      }
    }

    this.handleInputPress(code, wasDown || e.repeat, false);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const code = e.code;
    this.activeInputs.delete(code);
    this.handleInputRelease(code);
  };

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
    document.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('webglcontextlost', this.onWebGLContextLost);
    canvas.addEventListener('webglcontextrestored', this.onWebGLContextRestored);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    document.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onWebGLContextLost);
    canvas.removeEventListener(
      'webglcontextrestored',
      this.onWebGLContextRestored
    );
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  private startReload() {
    const weapon = this.getActiveWeapon();
    if (isHeatWeapon(weapon)) return;
    if (this.isReloading || this.ammo >= weapon.magSize) return;
    this.isReloading = true;
    this.reloadTimer = weapon.reloadSec;
    this.burstRemaining = 0;
    this.burstQueued = false;
    this.recoilShotIndex = 0;
    this.sound.playReload();
    for (const t of this.targets) {
      if (t.firstHitTimeMs !== null) {
        t.reloadedDuringKill = true;
      }
    }
  }

  private fireShot(isFinalBurstRound = false, isContinuous = false) {
    const weapon = this.getActiveWeapon();
    const isHeat = isHeatWeapon(weapon);
    if (this.isReloading || this.isOverheated) return;
    if (!isHeat && this.ammo <= 0) {
      this.startReload();
      return;
    }

    if (isHeat) {
      this.heatLevel = Math.min(1, this.heatLevel + 1 / Math.max(1, weapon.magSize));
      this.heatCoolDelay = 0.3;
      this.ammo =
        this.heatLevel >= 0.999
          ? 0
          : Math.max(1, Math.round((1 - this.heatLevel) * weapon.magSize));
    } else {
      this.ammo--;
    }
    if (weapon.burstCount > 1 && isFinalBurstRound) {
      if (weapon.hasRampUp) {
        this.nemesisCharge = Math.min(1, this.nemesisCharge + 0.165);
        this.timeSinceNemesisBurst = 0;
      }
      const rampFactor = weapon.hasRampUp
        ? 1 - this.nemesisCharge * 0.52
        : 1;
      this.fireCooldown = advanceFireCooldown(
        this.fireCooldown,
        Math.max(0.08, weapon.burstDelaySec * rampFactor),
        isContinuous
      );
    } else if (weapon.hasRampUp && weapon.burstCount === 1) {
      // Full-auto spin-up (e.g. Devotion LMG): starts ~44% RPM and ramps to 100% RPM
      this.nemesisCharge = Math.min(1, this.nemesisCharge + 0.085);
      this.timeSinceNemesisBurst = 0;
      const spinMult = 1 + (1 - this.nemesisCharge) * 1.25;
      this.fireCooldown = advanceFireCooldown(
        this.fireCooldown,
        (60 / weapon.rpm) * spinMult,
        isContinuous
      );
    } else {
      this.fireCooldown = advanceFireCooldown(
        this.fireCooldown,
        60 / weapon.rpm,
        isContinuous
      );
    }

    this.timeSinceLastShot = 0;
    this.totalPrimaryShots++;
    this.sound.playShot(weapon.archetype, weapon.id);

    const smoothingActive =
      this.settings.recoilEnabled &&
      this.settings.recoilSmoothingEnabled &&
      this.currentSmoothingFactor >= 0.35;
    if (smoothingActive) {
      this.smoothingTriggeredShots++;
    }

    this.muzzleLight.intensity = 2.6;
    this.muzzleFlashTimer = 0.04;
    this.vmRecoilZ = Math.min(0.11, this.vmRecoilZ + (weapon.isAuto ? 0.032 : 0.075));
    this.vmRecoilPitch = Math.min(
      0.16,
      this.vmRecoilPitch + (weapon.isAuto ? 0.03 : 0.095)
    );

    let spreadDeg = this.isAds ? weapon.adsSpreadDeg : weapon.hipSpreadDeg;
    if (!this.isAds && this.isCrouchingEffective() && this.isGrounded) {
      spreadDeg *= 0.65;
    }
    if (weapon.hasChoke && this.isAds) {
      const chokeTighten = weapon.archetype === 'marksman' ? 0.92 : 0.72;
      spreadDeg = weapon.adsSpreadDeg * (1 - this.chokeProgress * chokeTighten);
    }
    if (!this.isGrounded) {
      spreadDeg += 1.35;
    }

    const targetMeshes: THREE.Object3D[] = [];
    for (const t of this.targets) {
      targetMeshes.push(...t.bodyRoot.children);
    }
    if (this.recoilWallMesh) {
      targetMeshes.push(this.recoilWallMesh);
    }
    if (this.boxMeshes.length > 0) {
      targetMeshes.push(...this.boxMeshes);
    }

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(
      this.camera.quaternion
    );
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(
      this.camera.quaternion
    );
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
      this.camera.quaternion
    );

    const isAkimbo = isAkimboWeapon(weapon);
    const muzzleX = isAkimbo
      ? this.totalPrimaryShots % 2 === 0
        ? -0.2
        : 0.2
      : this.isAds
        ? 0.02
        : 0.22;
    const muzzleOrigin = new THREE.Vector3(
      muzzleX,
      -0.16,
      -0.55
    ).applyMatrix4(this.camera.matrixWorld);

    let anyHead = false;
    let anyShield = false;
    let anyFlesh = false;
    let anyKill = false;
    const totalPelletDmgByTarget = new Map<
      number,
      { dmg: number; isHead: boolean; point: THREE.Vector3 }
    >();

    const pellets = weapon.pellets;
    for (let p = 0; p < pellets; p++) {
      this.shotsFired++;
      let dxDeg = 0;
      let dyDeg = 0;
      if (weapon.spreadPattern === 'star' && pellets > 1) {
        const [ox, oy] = PK_PELLET_OFFSETS[p % PK_PELLET_OFFSETS.length];
        dxDeg = ox * spreadDeg + (Math.random() - 0.5) * 0.16;
        dyDeg = oy * spreadDeg + (Math.random() - 0.5) * 0.16;
      } else if (weapon.spreadPattern === 'horizontal' && pellets > 1) {
        const table =
          pellets === 3 ? TRIPLE_TAKE_PELLET_OFFSETS : MASTIFF_PELLET_OFFSETS;
        const [ox, oy] = table[p % table.length];
        dxDeg = ox * spreadDeg + (Math.random() - 0.5) * 0.1;
        dyDeg = oy * (spreadDeg * 0.25) + (Math.random() - 0.5) * 0.08;
      } else if (weapon.spreadPattern === 'triangle' && pellets > 1) {
        const [ox, oy] =
          MOZAMBIQUE_PELLET_OFFSETS[p % MOZAMBIQUE_PELLET_OFFSETS.length];
        dxDeg = ox * spreadDeg + (Math.random() - 0.5) * 0.1;
        dyDeg = oy * spreadDeg + (Math.random() - 0.5) * 0.1;
      } else if (weapon.spreadPattern === 'figure8' && pellets > 1) {
        const [ox, oy] = EVA8_PELLET_OFFSETS[p % EVA8_PELLET_OFFSETS.length];
        dxDeg = ox * spreadDeg + (Math.random() - 0.5) * 0.16;
        dyDeg = oy * spreadDeg + (Math.random() - 0.5) * 0.16;
      } else {
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random()) * spreadDeg;
        dxDeg = Math.cos(angle) * radius;
        dyDeg = Math.sin(angle) * radius;
      }

      const dir = forward
        .clone()
        .addScaledVector(right, Math.tan(dxDeg * DEG2RAD))
        .addScaledVector(up, Math.tan(dyDeg * DEG2RAD))
        .normalize();

      this.raycaster.set(this.camera.position, dir);
      const hits = this.raycaster.intersectObjects(targetMeshes, false);

      let endPoint = this.camera.position.clone().addScaledVector(dir, 55);

      if (hits.length > 0) {
        const hit = hits[0];
        endPoint = hit.point.clone();

        if (hit.object.userData?.isRecoilWall) {
          this.effectsPool.placeWallDecal(hit.point, smoothingActive);
        } else if (hit.object.userData?.targetId) {
          const targetId = hit.object.userData.targetId as number;
          const isHead = Boolean(hit.object.userData.isHead);
          const target = this.targets.find((t) => t.id === targetId);
          if (target) {
            this.shotsHit++;
            if (isHead) {
              this.headshots++;
              anyHead = true;
            }
            const dmg = isHead ? weapon.headDamage : weapon.bodyDamage;
            const prev = totalPelletDmgByTarget.get(targetId);
            if (prev) {
              prev.dmg += dmg;
              prev.isHead = prev.isHead || isHead;
            } else {
              totalPelletDmgByTarget.set(targetId, {
                dmg,
                isHead,
                point: hit.point.clone(),
              });
            }
          }
        }
      }

      if (pellets === 1 || p % 2 === 0) {
        this.effectsPool.spawnTracer(
          muzzleOrigin,
          endPoint,
          smoothingActive ? 0x00f5d4 : 0xfbbf24
        );
      }
    }

    for (const [targetId, info] of totalPelletDmgByTarget.entries()) {
      const target = this.targets.find((t) => t.id === targetId);
      if (!target) continue;

      const nowMs = performance.now();
      if (target.firstHitTimeMs === null) {
        target.firstHitTimeMs = nowMs;
      }

      this.totalDamage += info.dmg;
      target.hitFlash = 0.1;

      const hadShield = target.shield > 0;
      let crackedNow = false;
      let dmgRemaining = info.dmg;

      if (target.shield > 0) {
        anyShield = true;
        if (dmgRemaining >= target.shield) {
          dmgRemaining -= target.shield;
          target.shield = 0;
          crackedNow = true;
          target.armorMat.color.setHex(0x475569);
          target.armorMat.emissive.setHex(0xf97316);
          target.armorMat.emissiveIntensity = 0.12;
        } else {
          target.shield -= dmgRemaining;
          dmgRemaining = 0;
        }
      }

      if (dmgRemaining > 0) {
        anyFlesh = true;
        target.health = Math.max(0, target.health - dmgRemaining);
      }

      const armorColor = hadShield
        ? ARMOR_TIERS[this.armorTier].colorHex
        : '#fb923c';
      const popupColor = info.isHead ? '#fde047' : armorColor;

      if (this.settings.showDamageNumbers) {
        this.spawnDamagePopup(
          target.id,
          info.point,
          info.dmg,
          info.isHead,
          popupColor,
          crackedNow
        );
      }

      if (crackedNow) {
        this.sound.playShieldCrack();
        this.showBanner('ARMOR CRACKED!', 'crack');
      }

      this.score += info.dmg * (info.isHead ? 1.5 : 1.0);

      if (target.health <= 0) {
        anyKill = true;
        this.kills++;
        const isOneClip = !target.reloadedDuringKill;
        if (isOneClip) {
          this.oneClips++;
          this.score += 180;
          this.showBanner('ONE CLIP!', 'oneclip');
        } else {
          this.score += 100;
          this.showBanner('TARGET ELIMINATED', 'kill');
        }
        if (target.firstHitTimeMs !== null) {
          this.ttkListMs.push(Math.max(50, nowMs - target.firstHitTimeMs));
        }
        if (target.canShoot && this.dummyFireMode !== 'off') {
          this.playerShield = Math.min(
            this.playerMaxShield,
            this.playerShield + 50
          );
        }
        this.sound.playKill(isOneClip);
        this.respawnTarget(target);
      } else {
        this.updateTargetBars(target);
      }
    }

    if (anyKill) {
      this.hitMarker = { id: this.nextHitId++, kind: 'kill', color: '#f43f5e' };
      this.hitMarkerTimer = 0.18;
    } else if (anyHead) {
      this.sound.playHit('head');
      this.hitMarker = { id: this.nextHitId++, kind: 'head', color: '#fde047' };
      this.hitMarkerTimer = 0.15;
    } else if (anyShield) {
      this.sound.playHit('shield');
      this.hitMarker = {
        id: this.nextHitId++,
        kind: 'shield',
        color: ARMOR_TIERS[this.armorTier].colorHex,
      };
      this.hitMarkerTimer = 0.14;
    } else if (anyFlesh) {
      this.sound.playHit('flesh');
      this.hitMarker = { id: this.nextHitId++, kind: 'flesh', color: '#fb923c' };
      this.hitMarkerTimer = 0.14;
    }

    if (this.settings.recoilEnabled && weapon.recoilPattern.length > 0) {
      const idx = Math.min(
        this.recoilShotIndex,
        weapon.recoilPattern.length - 1
      );
      const step = weapon.recoilPattern[idx];
      const reduction = this.settings.recoilSmoothingEnabled
        ? this.currentSmoothingFactor * weapon.smoothingMaxReduction
        : 0;
      const mult = 1 - reduction;

      const kickPitch = step.dy * mult * DEG2RAD;
      const kickYaw = step.dx * mult * DEG2RAD;

      this.pitch = Math.min(Math.PI / 2 - 0.04, this.pitch + kickPitch);
      this.yaw -= kickYaw;

      if (!weapon.isAuto) {
        this.pendingRecoilRecoveryPitch += kickPitch * 0.72;
      }
    }

    this.recoilShotIndex++;
    if (weapon.hasChoke) {
      this.chokeProgress = 0;
    }

    if (isHeat) {
      if (this.heatLevel >= 0.999 || this.ammo <= 0) {
        this.heatLevel = 1;
        this.ammo = 0;
        this.isOverheated = true;
        this.isReloading = true;
        this.reloadTimer = weapon.reloadSec;
        this.burstRemaining = 0;
        this.burstQueued = false;
        this.recoilShotIndex = 0;
        this.sound.playOverheat();
        this.showBanner('OVERHEAT! レンズ交換中', 'kill');
        for (const t of this.targets) {
          if (t.firstHitTimeMs !== null) {
            t.reloadedDuringKill = true;
          }
        }
      }
    } else if (this.ammo === 0) {
      this.burstRemaining = 0;
      this.startReload();
    }
  }

  private spawnDamagePopup(
    targetId: number,
    worldPos: THREE.Vector3,
    dmg: number,
    isHead: boolean,
    color: string,
    shieldCrack: boolean
  ) {
    const projected = worldPos.clone().project(this.camera);
    if (projected.z > 1) return;
    const x = ((projected.x + 1) / 2) * 100;
    const y = ((-projected.y + 1) / 2) * 100;

    const now = performance.now();
    if (this.settings.damageNumberMode === 'stacking') {
      const existing = this.stackingDamage.get(targetId);
      if (existing && now - existing.lastTime < 1050) {
        existing.total += dmg;
        existing.lastTime = now;
        existing.isHead = isHead;
        existing.color = color;
        const found = this.damagePopups.find((p) => p.id === existing.popupId);
        if (found) {
          found.value = existing.total;
          found.x = x;
          found.y = y - 2.5;
          found.isHeadshot = isHead;
          found.color = color;
          found.shieldCrack = found.shieldCrack || shieldCrack;
          found.age = 0;
          return;
        }
      }
      const id = this.nextPopupId++;
      this.stackingDamage.set(targetId, {
        total: dmg,
        lastTime: now,
        isHead,
        color,
        popupId: id,
      });
      this.damagePopups.push({
        id,
        targetId,
        x,
        y: y - 2.5,
        value: dmg,
        isHeadshot: isHead,
        color,
        shieldCrack,
        age: 0,
      });
    } else {
      const jitterX = (Math.random() - 0.5) * 2.8;
      const jitterY = (Math.random() - 0.5) * 2.0;
      this.damagePopups.push({
        id: this.nextPopupId++,
        targetId,
        x: x + jitterX,
        y: y - 2 + jitterY,
        value: dmg,
        isHeadshot: isHead,
        color,
        shieldCrack,
        age: 0,
      });
    }

    if (this.damagePopups.length > 16) {
      this.damagePopups.shift();
    }
  }

  private tick = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.tick);

    if (this.contextLost) {
      this.lastFrameTime = now;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    const active = this.isPointerLocked && !this.sessionEnded;

    if (active) {
      this.fpsFrames++;
      this.fpsAccum += dt;
      if (this.fpsAccum >= 0.4) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }

      this.updateSmoothingTracker(now, dt);
      this.updatePlayerMovement(dt);
      this.updateWeaponState(dt);
      this.updateTargets(dt);
      this.updateAimAssist(dt, now);
      this.updateEnemyCombat(dt);
      this.updateSessionTimer(dt);
      this.updateVisuals(dt);
      this.renderer.render(this.scene, this.camera);
      this.needsRender = false;

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.032) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
      return;
    }

    // Paused / unlocked idle mode: finish fading tracers/popups, then render only on dirty changes
    const hasActiveVisuals = this.updateVisuals(dt);
    if (hasActiveVisuals || this.needsRender) {
      this.renderer.render(this.scene, this.camera);
      this.needsRender = false;
      if (hasActiveVisuals) {
        this.hudEmitAccum += dt;
        if (this.hudEmitAccum >= 0.064) {
          this.hudEmitAccum = 0;
          this.emitHud();
        }
      }
    }
  };

  private updateSmoothingTracker(now: number, dt: number) {
    const windowMs = 60;
    while (
      this.yawSamples.length > 0 &&
      now - this.yawSamples[0].t > windowMs
    ) {
      this.yawSamples.shift();
    }
    let totalDeg = 0;
    for (const s of this.yawSamples) totalDeg += s.deg;
    const instantSpeed = totalDeg / (windowMs / 1000);

    this.smoothedYawSpeed = damp(this.smoothedYawSpeed, instantSpeed, 22, dt);

    const weapon = this.getActiveWeapon();
    const span = Math.max(
      0.5,
      weapon.smoothingFullDegPerSec - weapon.smoothingMinDegPerSec
    );
    const raw =
      (this.smoothedYawSpeed - weapon.smoothingMinDegPerSec) / span;
    this.currentSmoothingFactor = Math.max(0, Math.min(1, raw));
  }

  /**
   * Authentic Source Engine / Apex Legends movement physics:
   * - Ground friction (sv_friction + stopSpeed) + directional accelerate
   * - Auto-sprint forward when not ADS/firing/crouching; combat strafe speed otherwise
   * - Slide burst + Slide-Jump + Bunny-Hop momentum preservation
   * - True Source air-strafing (low airWishCap, high sv_airaccelerate)
   * - WorldBox collision, Mantle clambering & millisecond-accurate Superglide launch
   */
  private updatePlayerMovement(dt: number) {
    const weapon = this.getActiveWeapon();
    const kb = this.settings.keybinds;
    const crouching = this.isCrouchingEffective();

    let forwardInput = 0;
    let rightInput = 0;
    if (this.activeInputs.has(kb.moveForward)) forwardInput += 1;
    if (this.activeInputs.has(kb.moveBackward)) forwardInput -= 1;
    if (this.activeInputs.has(kb.moveRight)) rightInput += 1;
    if (this.activeInputs.has(kb.moveLeft)) rightInput -= 1;

    if (this.slideCooldown > 0) {
      this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    }
    if (this.bhopBufferTimer > 0) {
      this.bhopBufferTimer = Math.max(0, this.bhopBufferTimer - dt);
    }
    if (this.tapStrafeFeedbackTimer > 0) {
      this.tapStrafeFeedbackTimer = Math.max(0, this.tapStrafeFeedbackTimer - dt);
    }
    if (this.mantleCooldown > 0) {
      this.mantleCooldown = Math.max(0, this.mantleCooldown - dt);
    }
    if (this.postMantleGlideTimer > 0) {
      this.postMantleGlideTimer = Math.max(0, this.postMantleGlideTimer - dt);
    }
    if (this.postMantleLateTimer > 0) {
      this.postMantleLateTimer = Math.max(0, this.postMantleLateTimer - dt);
      if (this.postMantleLateTimer === 0 && !this.isMantling) {
        this.mantleBox = null;
      }
    }
    if (this.superglideBoostTimer > 0) {
      this.superglideBoostTimer = Math.max(0, this.superglideBoostTimer - dt);
    }
    if (this.superglideCrouchAirTimer > 0) {
      this.superglideCrouchAirTimer = Math.max(
        0,
        this.superglideCrouchAirTimer - dt
      );
    }
    if (this.superglideFeedbackTimer > 0) {
      this.superglideFeedbackTimer = Math.max(
        0,
        this.superglideFeedbackTimer - dt
      );
    }
    if (this.superglideFovKick > 0) {
      this.superglideFovKick = Math.max(0, this.superglideFovKick - 16 * dt);
    }
    if (this.wallBounceCooldown > 0) {
      this.wallBounceCooldown = Math.max(0, this.wallBounceCooldown - dt);
    }
    if (this.wallBounceBoostTimer > 0) {
      this.wallBounceBoostTimer = Math.max(0, this.wallBounceBoostTimer - dt);
    }
    if (this.wallJumpBufferTimer > 0) {
      this.wallJumpBufferTimer = Math.max(0, this.wallJumpBufferTimer - dt);
    }
    if (this.wallCoyoteTimer > 0) {
      this.wallCoyoteTimer = Math.max(0, this.wallCoyoteTimer - dt);
    }
    if (!this.isGrounded && !this.isMantling && !this.isWallClimbing) {
      this.lurchElapsed += dt;
    }

    // Expire pending Superglide chord windows cleanly (strict real-Apex 32ms chord)
    const nowMs = performance.now();
    if (
      this.pendingSuperglideJumpMs > 0 &&
      nowMs - this.pendingSuperglideJumpMs > APEX_SUPERGLIDE_CHORD_MAX_MS
    ) {
      const jumpMs = this.pendingSuperglideJumpMs;
      this.pendingSuperglideJumpMs = 0;
      if (!this.superglideAttemptedThisMantle) {
        this.lastJumpOnlyMissMs = jumpMs;
        this.recordSuperglideMiss('jump_only', null);
      }
      if (this.isMantling) {
        this.playerPos.x = this.mantleEndPos.x;
        this.playerPos.z = this.mantleEndPos.z;
        this.jumpOffsetY = this.mantleEndPos.y;
        this.isMantling = false;
        this.mantleBox = null;
        this.isGrounded = true;
      }
      this.triggerJump();
    }
    if (
      this.pendingSuperglideCrouchMs > 0 &&
      nowMs - this.pendingSuperglideCrouchMs > 55
    ) {
      this.pendingSuperglideCrouchMs = 0;
      if (!this.superglideAttemptedThisMantle) {
        this.recordSuperglideMiss('crouch_only', null);
      }
    }

    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const rgt = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wishDir = new THREE.Vector3();
    if (forwardInput !== 0 || rightInput !== 0) {
      wishDir
        .addScaledVector(fwd, forwardInput)
        .addScaledVector(rgt, rightInput)
        .normalize();
    }

    // Handle active Mantle (clamber) animation
    if (this.isMantling) {
      if (forwardInput < 0) {
        this.isMantling = false;
        this.mantleBox = null;
        this.isGrounded = false;
        this.mantleCooldown = 0.2;
        this.playerVel.y = -0.5;
      } else {
        this.mantleElapsed += dt;
        const progress = Math.min(
          1,
          this.mantleElapsed / Math.max(0.05, this.mantleDuration)
        );
        const yT = 1 - Math.pow(1 - progress, 2.2);
        const xzT =
          progress < 0.55 ? 0 : Math.pow((progress - 0.55) / 0.45, 1.4);

        this.playerPos.x =
          this.mantleStartPos.x +
          (this.mantleEndPos.x - this.mantleStartPos.x) * xzT;
        this.playerPos.z =
          this.mantleStartPos.z +
          (this.mantleEndPos.z - this.mantleStartPos.z) * xzT;
        this.jumpOffsetY =
          this.mantleStartPos.y +
          (this.mantleEndPos.y - this.mantleStartPos.y) * yT;

        const mantlePitchBob = Math.sin(progress * Math.PI) * 0.045;

        if (progress >= 1) {
          this.playerPos.x = this.mantleEndPos.x;
          this.playerPos.z = this.mantleEndPos.z;
          this.jumpOffsetY = this.mantleEndPos.y;
          this.isMantling = false;
          this.isGrounded = true;
          this.wallBouncedThisAir = false;
          this.isJumpFatiguedAir = false;
          this.wallClimbStamina = 1;
          this.wallClimbElapsed = 0;
          this.wallClimbStepTimer = 0;
          this.wallClimbExhaustedThisAir = false;
          this.postMantleGlideTimer = APEX_POST_MANTLE_WINDOW;
          this.postMantleLateTimer = APEX_POST_MANTLE_LATE;
        }

        this.currentEyeHeight +=
          (STAND_EYE_HEIGHT - this.currentEyeHeight) * Math.min(1, 22 * dt);
        this.crouchBlend += (0 - this.crouchBlend) * Math.min(1, 18 * dt);
        this.playerPos.y = this.currentEyeHeight + this.jumpOffsetY;
        this.cameraRoll += (0 - this.cameraRoll) * Math.min(1, 14 * dt);

        this.movementState = 'mantle';
        this.camera.position.copy(this.playerPos);
        this.camera.rotation.y = this.yaw;
        this.camera.rotation.x = this.pitch - mantlePitchBob;
        this.camera.rotation.z = this.cameraRoll;
        return;
      }
    }

    // Handle active Wall-Climb (Apex vertical scaling with stamina decay & sideways drift)
    if (this.isWallClimbing && this.wallClimbBox) {
      const box = this.wallClimbBox;
      const nx = this.wallClimbNormalX;
      const nz = this.wallClimbNormalZ;
      const tx = -nz;
      const tz = nx;
      const facingDot = fwd.x * -nx + fwd.z * -nz;

      if (forwardInput <= 0 || facingDot < 0.22 || this.wallClimbStamina <= 0) {
        this.isWallClimbing = false;
        this.wallClimbBox = null;
        this.wallClimbExhaustedThisAir = true;
        this.wallClimbStamina = 0;
        this.wallClimbElapsed = 0;
        this.wallClimbStepTimer = 0;
        this.isGrounded = false;
        this.mantleCooldown = Math.max(this.mantleCooldown, 0.12);
        if (!this.wallBouncedThisAir) {
          this.wallNormalX = nx;
          this.wallNormalZ = nz;
          this.wallCoyoteTimer = APEX_WALL_COYOTE_MAX;
        }
        const push = forwardInput < 0 ? 1.6 : 0.45;
        this.playerVel.x = nx * push;
        this.playerVel.z = nz * push;
        this.playerVel.y = Math.min(this.playerVel.y, 0.35);
      } else {
        this.wallClimbElapsed += dt;
        this.wallClimbStamina = Math.max(
          0,
          this.wallClimbStamina - dt / APEX_WALL_CLIMB_MAX_TIME
        );
        const climbSpeed =
          APEX_WALL_CLIMB_SPEED_MIN +
          (APEX_WALL_CLIMB_SPEED_TOP - APEX_WALL_CLIMB_SPEED_MIN) *
            Math.pow(this.wallClimbStamina, 0.75);
        this.jumpOffsetY += climbSpeed * dt;
        this.playerVel.y = climbSpeed;

        const sideSpeed =
          (wishDir.x * tx + wishDir.z * tz) * APEX_WALL_CLIMB_STRAFE_SPEED;
        this.playerPos.x += tx * sideSpeed * dt;
        this.playerPos.z += tz * sideSpeed * dt;
        this.playerVel.x = tx * sideSpeed;
        this.playerVel.z = tz * sideSpeed;

        const bounds = this.getArenaBounds();
        this.playerPos.x = Math.max(
          bounds.minX,
          Math.min(bounds.maxX, this.playerPos.x)
        );
        this.playerPos.z = Math.max(
          bounds.minZ,
          Math.min(bounds.maxZ, this.playerPos.z)
        );
        this.resolveBoxCollisions();

        const stillOnFace =
          Math.abs(nx) > 0.5
            ? this.playerPos.z + PLAYER_RADIUS > box.minZ + 0.05 &&
              this.playerPos.z - PLAYER_RADIUS < box.maxZ - 0.05 &&
              Math.abs(
                (nx < 0 ? box.minX - PLAYER_RADIUS : box.maxX + PLAYER_RADIUS) -
                  this.playerPos.x
              ) < 0.25
            : this.playerPos.x + PLAYER_RADIUS > box.minX + 0.05 &&
              this.playerPos.x - PLAYER_RADIUS < box.maxX - 0.05 &&
              Math.abs(
                (nz < 0 ? box.minZ - PLAYER_RADIUS : box.maxZ + PLAYER_RADIUS) -
                  this.playerPos.z
              ) < 0.25;

        if (!stillOnFace) {
          this.isWallClimbing = false;
          this.wallClimbBox = null;
          this.wallClimbExhaustedThisAir = true;
          this.wallClimbStamina = 0;
          this.wallClimbElapsed = 0;
          this.wallClimbStepTimer = 0;
          this.playerVel.y = Math.min(this.playerVel.y, 1.5);
        } else {
          if (nx < -0.5) {
            this.playerPos.x = box.minX - PLAYER_RADIUS;
          } else if (nx > 0.5) {
            this.playerPos.x = box.maxX + PLAYER_RADIUS;
          } else if (nz < -0.5) {
            this.playerPos.z = box.minZ - PLAYER_RADIUS;
          } else {
            this.playerPos.z = box.maxZ + PLAYER_RADIUS;
          }
          this.wallNormalX = nx;
          this.wallNormalZ = nz;
          this.wallCoyoteTimer = APEX_WALL_COYOTE_MAX;

          this.wallClimbStepTimer -= dt;
          if (this.wallClimbStepTimer <= 0) {
            this.sound.playWallClimbStep(this.wallClimbStamina);
            this.wallClimbStepTimer = APEX_WALL_CLIMB_STEP_INTERVAL;
          }

          if (
            box.climbable &&
            box.topY - this.jumpOffsetY <= APEX_CLIMB_TO_MANTLE_DH
          ) {
            this.startMantle(box, nx, nz);
            this.movementState = 'mantle';
            this.playerPos.y = this.currentEyeHeight + this.jumpOffsetY;
            this.camera.position.copy(this.playerPos);
            this.camera.rotation.y = this.yaw;
            this.camera.rotation.x = this.pitch;
            this.camera.rotation.z = this.cameraRoll;
            return;
          }

          if (this.jumpOffsetY >= box.topY - 0.18) {
            this.isWallClimbing = false;
            this.wallClimbBox = null;
            this.wallClimbExhaustedThisAir = true;
            this.wallClimbStamina = 0;
            this.wallClimbElapsed = 0;
            this.wallClimbStepTimer = 0;
            this.playerVel.y = Math.min(this.playerVel.y, 1.5);
          } else {
            this.currentEyeHeight +=
              (STAND_EYE_HEIGHT - this.currentEyeHeight) * Math.min(1, 20 * dt);
            this.crouchBlend += (0 - this.crouchBlend) * Math.min(1, 18 * dt);
            this.playerPos.y = this.currentEyeHeight + this.jumpOffsetY;
            const climbPitchBob = Math.sin(this.wallClimbElapsed * 13.0) * 0.018;
            const targetClimbRoll = Math.cos(this.wallClimbElapsed * 6.5) * 0.022;
            this.cameraRoll +=
              (targetClimbRoll - this.cameraRoll) * Math.min(1, 14 * dt);

            this.movementState = 'wallclimb';
            this.camera.position.copy(this.playerPos);
            this.camera.rotation.y = this.yaw;
            this.camera.rotation.x = this.pitch + climbPitchBob;
            this.camera.rotation.z = this.cameraRoll;
            return;
          }
        }
      }
    }

    if (this.isGrounded) {
      if (this.isSliding) {
        this.slideTimer -= dt;
        // Authentic low-friction slide decay + subtle directional steering
        const friction = Math.exp(-1.95 * dt);
        this.playerVel.x *= friction;
        this.playerVel.z *= friction;
        if (rightInput !== 0) {
          this.playerVel.addScaledVector(rgt, rightInput * 4.2 * dt);
        }
        const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (this.slideTimer <= 0 || horizSpeed < 3.1 || !crouching) {
          this.isSliding = false;
        }
      } else {
        // Step 1: Source Engine ground friction
        const curSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (curSpeed > 0.001) {
          const control = Math.max(curSpeed, APEX_STOP_SPEED);
          const drop = control * APEX_GROUND_FRICTION * dt;
          const nextSpeed = Math.max(0, curSpeed - drop);
          const ratio = nextSpeed / curSpeed;
          this.playerVel.x *= ratio;
          this.playerVel.z *= ratio;
        }

        // Step 2: Apex wish speed (auto-sprint forward when not firing/ADS/crouching)
        const recentlyFired = this.timeSinceLastShot < 0.28 || this.isMouseDown;
        let wishSpeed = APEX_COMBAT_STRAFE_SPEED;
        if (crouching) {
          wishSpeed = APEX_CROUCH_SPEED;
        } else if (this.isAds) {
          wishSpeed = APEX_COMBAT_STRAFE_SPEED * weapon.adsStrafeMult;
        } else if (forwardInput > 0 && !recentlyFired && !this.isReloading) {
          wishSpeed = APEX_SPRINT_SPEED;
        }

        // Step 3: Source Engine directional ground acceleration
        if (wishDir.lengthSq() > 0) {
          const currentProj =
            this.playerVel.x * wishDir.x + this.playerVel.z * wishDir.z;
          const addSpeed = wishSpeed - currentProj;
          if (addSpeed > 0) {
            const accelSpeed = Math.min(
              addSpeed,
              APEX_GROUND_ACCEL * wishSpeed * dt
            );
            this.playerVel.x += wishDir.x * accelSpeed;
            this.playerVel.z += wishDir.z * accelSpeed;
          }
        }
      }
    } else {
      // Source Engine Air-Strafe + responsive mid-air steering for jump/tap-strafing
      if (wishDir.lengthSq() > 0) {
        const currentProj =
          this.playerVel.x * wishDir.x + this.playerVel.z * wishDir.z;
        const addSpeed = APEX_AIR_WISH_CAP - currentProj;
        if (addSpeed > 0) {
          const accelSpeed = Math.min(
            addSpeed,
            APEX_AIR_ACCEL * APEX_AIR_WISH_CAP * dt
          );
          this.playerVel.x += wishDir.x * accelSpeed;
          this.playerVel.z += wishDir.z * accelSpeed;
        }

        const curHoriz = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (curHoriz < APEX_COMBAT_STRAFE_SPEED) {
          // Ensure jump-strafes from slow/standing or post-reversal never stall in mid-air
          const lowAdd = Math.max(0, APEX_COMBAT_STRAFE_SPEED - currentProj);
          const lowAccel = Math.min(lowAdd, 10.5 * dt);
          this.playerVel.x += wishDir.x * lowAccel;
          this.playerVel.z += wishDir.z * lowAccel;
        } else {
          // Smooth directional steering toward held A/D/W/S while preserving speed
          const curAngle = Math.atan2(this.playerVel.x, this.playerVel.z);
          const targetAngle = Math.atan2(wishDir.x, wishDir.z);
          let diff = targetAngle - curAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const steerStep =
            Math.sign(diff) * Math.min(Math.abs(diff), 1.85 * dt);
          const nextAngle = curAngle + steerStep;
          this.playerVel.x = Math.sin(nextAngle) * curHoriz;
          this.playerVel.z = Math.cos(nextAngle) * curHoriz;
        }
      }
      const horiz = Math.hypot(this.playerVel.x, this.playerVel.z);
      if (horiz > APEX_AIR_MAX_HORIZ_SPEED) {
        const s = APEX_AIR_MAX_HORIZ_SPEED / horiz;
        this.playerVel.x *= s;
        this.playerVel.z *= s;
      }
    }

    // Apply horizontal displacement
    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;

    // Keep player inside active arena bounds
    const bounds = this.getArenaBounds();
    if (this.playerPos.x < bounds.minX) {
      this.playerPos.x = bounds.minX;
      this.playerVel.x = Math.max(0, this.playerVel.x);
    } else if (this.playerPos.x > bounds.maxX) {
      this.playerPos.x = bounds.maxX;
      this.playerVel.x = Math.min(0, this.playerVel.x);
    }
    if (this.playerPos.z < bounds.minZ) {
      this.playerPos.z = bounds.minZ;
      this.playerVel.z = Math.max(0, this.playerVel.z);
    } else if (this.playerPos.z > bounds.maxZ) {
      this.playerPos.z = bounds.maxZ;
      this.playerVel.z = Math.min(0, this.playerVel.z);
    }

    // Save pre-collision approach velocity for accurate Wall-Bounce deflection & Full/Fatigue check
    const preWallVelX = this.playerVel.x;
    const preWallVelZ = this.playerVel.z;

    // Resolve solid WorldBox collisions
    const touchedWall = this.resolveBoxCollisions();

    // Check surface support beneath feet (walking off box edges)
    const supportY = this.getSupportHeight(
      this.playerPos.x,
      this.playerPos.z,
      this.jumpOffsetY
    );
    if (this.isGrounded && this.jumpOffsetY > supportY + 0.05) {
      this.isGrounded = false;
    }

    // Vertical jump / gravity physics + automatic mantle / wall-cling detection
    if (!this.isGrounded) {
      let triggeredMantle = false;
      if (
        touchedWall &&
        touchedWall.box.climbable &&
        this.mantleCooldown <= 0 &&
        forwardInput > 0
      ) {
        const dot =
          wishDir.x * -touchedWall.normalX + wishDir.z * -touchedWall.normalZ;
        const feetY = this.jumpOffsetY;
        const deltaH = touchedWall.box.topY - feetY;
        if (
          dot > 0.35 &&
          feetY < touchedWall.box.topY - 0.1 &&
          deltaH <= APEX_DIRECT_MANTLE_MAX_DH &&
          this.playerVel.y > -8.5
        ) {
          this.startMantle(
            touchedWall.box,
            touchedWall.normalX,
            touchedWall.normalZ
          );
          triggeredMantle = true;
          this.movementState = 'mantle';
          this.playerPos.y = this.currentEyeHeight + this.jumpOffsetY;
          this.camera.position.copy(this.playerPos);
          this.camera.rotation.y = this.yaw;
          this.camera.rotation.x = this.pitch;
          this.camera.rotation.z = this.cameraRoll;
          return;
        }
      }

      if (!triggeredMantle) {
        let handledWallBounce = false;
        const onBounceWall =
          !this.wallBouncedThisAir &&
          touchedWall &&
          touchedWall.box.wallBounceable &&
          this.wallBounceCooldown <= 0 &&
          this.jumpOffsetY < touchedWall.box.topY - 0.45;

        // Priority 2: Buffered Wall Bounce stays instant over starting a climb
        if (onBounceWall && touchedWall && this.wallJumpBufferTimer > 0) {
          this.wallApproachVelX = preWallVelX;
          this.wallApproachVelZ = preWallVelZ;
          this.wallNormalX = touchedWall.normalX;
          this.wallNormalZ = touchedWall.normalZ;
          this.executeWallBounce();
          handledWallBounce = true;
        }

        // Priority 3: Wall Climb initiation on tall surfaces when holding forward & facing wall
        if (
          !handledWallBounce &&
          touchedWall &&
          (touchedWall.box.climbable || touchedWall.box.wallBounceable) &&
          !this.wallBouncedThisAir &&
          !this.wallClimbExhaustedThisAir &&
          this.wallClimbStamina > 0.05 &&
          this.wallBounceCooldown <= 0 &&
          this.mantleCooldown <= 0 &&
          forwardInput > 0
        ) {
          const dot =
            wishDir.x * -touchedWall.normalX + wishDir.z * -touchedWall.normalZ;
          const facingDot =
            fwd.x * -touchedWall.normalX + fwd.z * -touchedWall.normalZ;
          if (
            dot > 0.35 &&
            facingDot > 0.35 &&
            this.jumpOffsetY < touchedWall.box.topY - 0.35 &&
            this.playerVel.y <= 4.6 &&
            this.playerVel.y > -9.0
          ) {
            this.startWallClimb(
              touchedWall.box,
              touchedWall.normalX,
              touchedWall.normalZ,
              preWallVelX,
              preWallVelZ
            );
            this.movementState = 'wallclimb';
            this.playerPos.y = this.currentEyeHeight + this.jumpOffsetY;
            this.camera.position.copy(this.playerPos);
            this.camera.rotation.y = this.yaw;
            this.camera.rotation.x = this.pitch;
            this.camera.rotation.z = this.cameraRoll;
            return;
          }
        }

        // Priority 4: Classic Wall Cling (when W is released or climb not engaged)
        if (!handledWallBounce) {
          if (onBounceWall && touchedWall) {
            if (!this.isWallClinging) {
              this.wallApproachVelX = preWallVelX;
              this.wallApproachVelZ = preWallVelZ;
              this.wallClingTimer = APEX_WALL_CLING_MAX;
            }
            this.isWallClinging = true;
            this.wallNormalX = touchedWall.normalX;
            this.wallNormalZ = touchedWall.normalZ;
            this.wallCoyoteTimer = APEX_WALL_COYOTE_MAX;
            this.playerVel.y = Math.max(this.playerVel.y, -1.6);

            if (this.wallJumpBufferTimer > 0) {
              this.executeWallBounce();
            }
          } else if (this.isWallClinging) {
            if (!touchedWall) {
              this.isWallClinging = false;
            } else {
              this.wallClingTimer -= dt;
              if (this.wallClingTimer <= 0) {
                this.isWallClinging = false;
              }
            }
          }
        }
      }

      this.playerVel.y -= APEX_GRAVITY * dt;
      this.jumpOffsetY += this.playerVel.y * dt;
      if (this.jumpOffsetY <= supportY && this.playerVel.y <= 0) {
        this.jumpOffsetY = supportY;
        this.playerVel.y = 0;
        this.isGrounded = true;
        this.superglideBoostTimer = 0;
        this.superglideCrouchAirTimer = 0;
        this.isWallClinging = false;
        this.wallClingTimer = 0;
        this.wallCoyoteTimer = 0;
        this.wallBounceBoostTimer = 0;
        this.wasSlideJumpAir = false;
        this.wallBouncedThisAir = false;
        this.isJumpFatiguedAir = false;
        this.isWallClimbing = false;
        this.wallClimbBox = null;
        this.wallClimbStamina = 1;
        this.wallClimbElapsed = 0;
        this.wallClimbStepTimer = 0;
        this.wallClimbExhaustedThisAir = false;

        const landingSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
        // Bunny-Hop execution: jump buffered on landing preserves horizontal speed!
        if (this.bhopBufferTimer > 0) {
          this.bhopBufferTimer = 0;
          this.isGrounded = false;
          this.isJumpFatiguedAir = true;
          this.lastGroundJumpMs = nowMs;
          this.lurchElapsed = 0;
          this.playerVel.y = APEX_JUMP_VEL;
          if (landingSpeed > APEX_COMBAT_STRAFE_SPEED) {
            this.playerVel.x *= 0.95;
            this.playerVel.z *= 0.95;
          }
        } else if (
          crouching &&
          this.slideCooldown <= 0 &&
          landingSpeed >= 5.2
        ) {
          // Landing while holding crouch at speed chains smoothly into a slide
          this.isSliding = true;
          this.slideTimer = 0.68;
          this.slideCooldown = 1.65;
        }
      }
    }

    // Instant, snappy grounded eye-height transition for crouch-spam, slide & superglide air-crouch
    const visualCrouch = crouching || this.superglideCrouchAirTimer > 0;
    const targetEye = this.isSliding
      ? SLIDE_EYE_HEIGHT
      : visualCrouch
        ? CROUCH_EYE_HEIGHT
        : STAND_EYE_HEIGHT;
    this.currentEyeHeight +=
      (targetEye - this.currentEyeHeight) * Math.min(1, 26 * dt);
    this.crouchBlend +=
      ((visualCrouch || this.isSliding ? 1 : 0) - this.crouchBlend) *
      Math.min(1, 22 * dt);

    this.playerPos.y = this.currentEyeHeight + this.jumpOffsetY;

    // Subtle velocity-driven lateral roll for authentic strafe, slide, superglide, wall-cling & tap-strafe feel
    const lateralSpeed = this.playerVel.x * rgt.x + this.playerVel.z * rgt.z;
    const normLat = Math.max(-1, Math.min(1, lateralSpeed / 5.5));
    const targetRoll = this.isSliding
      ? -0.036 * (rightInput === 0 ? Math.sign(normLat || 1) : rightInput)
      : this.isWallClinging
        ? (this.wallNormalX * rgt.x + this.wallNormalZ * rgt.z) * 0.045
        : this.superglideBoostTimer > 0 && !this.isGrounded
          ? -0.03 * normLat
          : this.tapStrafeFeedbackTimer > 0 && !this.isGrounded
            ? -0.028 * normLat
            : -0.015 * normLat;
    this.cameraRoll += (targetRoll - this.cameraRoll) * Math.min(1, 14 * dt);

    this.movementState = this.isMantling
      ? 'mantle'
      : this.isWallClimbing
        ? 'wallclimb'
        : !this.isGrounded
          ? this.superglideBoostTimer > 0
            ? 'superglide'
            : this.wallBounceBoostTimer > 0
              ? 'wallbounce'
              : this.isWallClinging
                ? 'wallcling'
                : this.tapStrafeFeedbackTimer > 0
                  ? 'lurch'
                  : 'air'
          : this.isSliding
            ? 'slide'
            : crouching
              ? 'crouch'
              : 'stand';

    this.camera.position.copy(this.playerPos);
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = this.cameraRoll;
  }

  private updateWeaponState(dt: number) {
    const weapon = this.getActiveWeapon();
    const holstered = this.isWallClimbing || this.isMantling;

    const adsTarget = this.isAds && !this.isReloading && !holstered ? 1 : 0;
    this.adsBlend = damp(this.adsBlend, adsTarget, 18, dt);
    this.updateCameraFov();

    if (
      weapon.hasChoke &&
      this.isAds &&
      !this.isReloading &&
      !holstered &&
      this.fireCooldown <= 0
    ) {
      this.chokeProgress = Math.min(1, this.chokeProgress + dt / 1.15);
    } else {
      this.chokeProgress = Math.max(0, this.chokeProgress - dt * 2.5);
    }

    this.timeSinceNemesisBurst += dt;
    const rampDecayDelay =
      weapon.hasRampUp && weapon.burstCount === 1 ? 0.35 : 5.0;
    const rampDecayRate =
      weapon.hasRampUp && weapon.burstCount === 1 ? 0.85 : 0.15;
    if (this.timeSinceNemesisBurst > rampDecayDelay && this.nemesisCharge > 0) {
      this.nemesisCharge = Math.max(
        0,
        this.nemesisCharge - rampDecayRate * dt
      );
    }

    if (isHeatWeapon(weapon)) {
      if (this.isOverheated) {
        this.reloadTimer -= dt;
        this.heatLevel = Math.max(
          0,
          this.reloadTimer / Math.max(0.1, weapon.reloadSec)
        );
        if (this.reloadTimer <= 0) {
          this.isOverheated = false;
          this.isReloading = false;
          this.reloadTimer = 0;
          this.heatLevel = 0;
          this.ammo = weapon.magSize;
          this.recoilShotIndex = 0;
        }
      } else if (this.heatCoolDelay > 0) {
        this.heatCoolDelay = Math.max(0, this.heatCoolDelay - dt);
      } else if (this.heatLevel > 0) {
        this.heatLevel = Math.max(0, this.heatLevel - dt / 1.15);
        this.ammo =
          this.heatLevel <= 0.001
            ? weapon.magSize
            : Math.min(
                weapon.magSize,
                Math.max(1, Math.round((1 - this.heatLevel) * weapon.magSize))
              );
      }
    } else if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.ammo = weapon.magSize;
        this.recoilShotIndex = 0;
      }
    }

    if (this.fireCooldown > 0) {
      this.fireCooldown -= dt;
    }
    this.timeSinceLastShot += dt;

    if (this.timeSinceLastShot > (weapon.burstCount > 1 ? 0.45 : 0.24)) {
      this.recoilShotIndex = 0;
    }

    if (this.pendingRecoilRecoveryPitch > 0.0001) {
      const nextPending = damp(this.pendingRecoilRecoveryPitch, 0, 11, dt);
      const rec = this.pendingRecoilRecoveryPitch - nextPending;
      this.pitch = Math.max(-Math.PI / 2 + 0.04, this.pitch - rec);
      this.pendingRecoilRecoveryPitch = nextPending;
    }

    if (holstered) {
      this.shotQueued = false;
      this.burstQueued = false;
      this.burstRemaining = 0;
    }

    let shotsThisTick = 0;
    while (
      !this.isReloading &&
      !this.isOverheated &&
      !holstered &&
      this.fireCooldown <= 0 &&
      shotsThisTick < 2
    ) {
      if (weapon.burstCount > 1) {
        if (this.burstRemaining > 0) {
          this.burstRemaining--;
          const isFinal = this.burstRemaining === 0 || this.ammo <= 1;
          this.fireShot(isFinal, true);
          shotsThisTick++;
        } else if ((weapon.isAuto && this.isMouseDown) || this.burstQueued) {
          const isContinuous = weapon.isAuto && this.isMouseDown && !this.burstQueued;
          this.burstQueued = false;
          const count = Math.min(weapon.burstCount, this.ammo);
          if (count > 0) {
            this.burstRemaining = count - 1;
            const isFinal = this.burstRemaining === 0;
            this.fireShot(isFinal, isContinuous);
            shotsThisTick++;
          } else {
            this.startReload();
            break;
          }
        } else {
          break;
        }
      } else if (weapon.isAuto && this.isMouseDown) {
        const isContinuous = !this.shotQueued;
        this.shotQueued = false;
        this.fireShot(false, isContinuous);
        shotsThisTick++;
      } else if (!weapon.isAuto && this.shotQueued) {
        this.shotQueued = false;
        this.fireShot(false, false);
        shotsThisTick++;
        break;
      } else {
        break;
      }
    }
    if (!this.isMouseDown) {
      this.shotQueued = false;
    }
  }

  /**
   * Source-style dummy strafe physics with realistic Apex 1v1 inertia,
   * bias-strafes + rapid micro-strafes, subtle Z-axis diagonal weaving,
   * and crouch-speed coupling.
   */
  private updateTargets(dt: number) {
    const isHard = this.dummyFireMode === 'hard';
    const crouching = this.isCrouchingEffective();
    const desiredAim = new THREE.Vector3(
      this.playerPos.x,
      this.jumpOffsetY + (crouching || this.isSliding ? 0.72 : 1.18),
      this.playerPos.z
    );
    const anotherFlickShooterActive =
      this.modeId === 'flick_switch' &&
      this.targets.some((o) => o.fireState === 'windup' || o.fireState === 'burst');

    for (const t of this.targets) {
      if (t.behavior === 'close_strafe' || t.behavior === 'combat_shooter') {
        t.dirTimer -= dt;
        if (t.dirTimer <= 0) {
          t.strafeDir = -t.strafeDir;
          if (t.microStrafeCount > 0) {
            // Short unpredictable micro-strafes (0.20-0.34s)
            t.microStrafeCount--;
            t.strafeSpeed = 4.3 + Math.random() * 0.9;
            t.dirTimer = 0.2 + Math.random() * 0.14;
          } else if (Math.random() < 0.35) {
            // Trigger 2-3 rapid micro-strafes
            t.microStrafeCount = 1 + Math.floor(Math.random() * 2);
            t.strafeSpeed = 4.4 + Math.random() * 0.8;
            t.dirTimer = 0.22 + Math.random() * 0.12;
          } else {
            // Longer bias-strafe leg (0.55-1.15s) like real Apex mirror/anti-mirror fights
            t.strafeSpeed = 4.2 + Math.random() * 1.1;
            t.dirTimer = 0.55 + Math.random() * 0.6;
          }
          if (Math.random() < 0.4) {
            t.zWeaveDir = -t.zWeaveDir;
          }
        }
        if (t.behavior === 'combat_shooter') {
          const minX = this.modeId === 'movement_gym' ? -6.0 : 1.5;
          const maxX = this.modeId === 'movement_gym' ? 6.0 : 8.2;
          if (t.pos.x < minX) t.strafeDir = 1;
          if (t.pos.x > maxX) t.strafeDir = -1;
        } else {
          if (t.pos.x < -7.5) t.strafeDir = 1;
          if (t.pos.x > 7.5) t.strafeDir = -1;
        }
        if (t.pos.z < t.baseZ - 1.3) t.zWeaveDir = 1;
        if (t.pos.z > t.baseZ + 1.3) t.zWeaveDir = -1;

        // Crouch spam with realistic Apex crouch-walk speed reduction (~60%)
        t.crouchTimer -= dt;
        if (t.crouchTimer <= 0) {
          t.isCrouching = !t.isCrouching;
          t.crouchTimer = t.isCrouching
            ? 0.2 + Math.random() * 0.3
            : 0.6 + Math.random() * 1.15;
        }
        t.crouchAmount +=
          ((t.isCrouching ? 1 : 0) - t.crouchAmount) * Math.min(1, 18 * dt);
        t.bodyRoot.scale.y = 1 - t.crouchAmount * 0.28;

        // Source-style friction + accel for realistic reversal inertia
        const effectiveSpeed = t.strafeSpeed * (1 - t.crouchAmount * 0.38);
        const wishVx = t.strafeDir * effectiveSpeed;
        const wishVz = t.zWeaveDir * (effectiveSpeed * 0.24);
        const accel = 11.5 * dt;
        t.vel.x += (wishVx - t.vel.x) * Math.min(1, accel);
        t.vel.z += (wishVz - t.vel.z) * Math.min(1, accel * 0.7);
        t.pos.x += t.vel.x * dt;
        t.pos.z += t.vel.z * dt;
      } else if (t.behavior === 'mid_tracking') {
        t.dirTimer -= dt;
        if (t.dirTimer <= 0) {
          t.strafeDir = -t.strafeDir;
          t.strafeSpeed = 4.6 + Math.random() * 1.9;
          t.dirTimer = 1.0 + Math.random() * 1.4;
          if (Math.random() < 0.5) t.zWeaveDir = -t.zWeaveDir;
        }
        if (t.pos.x < -12.5) t.strafeDir = 1;
        if (t.pos.x > 12.5) t.strafeDir = -1;
        if (t.pos.z < t.baseZ - 1.5) t.zWeaveDir = 1;
        if (t.pos.z > t.baseZ + 1.5) t.zWeaveDir = -1;

        const targetVx = t.strafeDir * t.strafeSpeed;
        const targetVz = t.zWeaveDir * 0.9;
        t.vel.x += (targetVx - t.vel.x) * Math.min(1, 9.5 * dt);
        t.vel.z += (targetVz - t.vel.z) * Math.min(1, 6 * dt);
        t.pos.x += t.vel.x * dt;
        t.pos.z += t.vel.z * dt;
      } else if (t.behavior === 'flick_switch') {
        t.dirTimer -= dt;
        if (t.dirTimer <= 0) {
          t.strafeDir = -t.strafeDir;
          t.dirTimer = 0.7 + Math.random() * 1.1;
        }
        if (t.pos.x < t.anchorX - 2.6) t.strafeDir = 1;
        if (t.pos.x > t.anchorX + 2.6) t.strafeDir = -1;
        t.vel.x += (t.strafeDir * t.strafeSpeed - t.vel.x) * Math.min(1, 9 * dt);
        t.pos.x += t.vel.x * dt;
      } else if (t.behavior === 'aerial_arc') {
        if (t.aerialPhase === 'pad') {
          t.vel.y -= 12.2 * dt;
          t.pos.addScaledVector(t.vel, dt);
          if (t.pos.y <= 0) {
            t.pos.y = 0;
            t.aerialPhase = Math.random() < 0.6 ? 'pad' : 'lift';
            if (t.aerialPhase === 'pad') {
              const goRight = t.pos.x < 0;
              const destX = goRight ? 7.5 : -7.5;
              const flightTime = 1.85;
              t.vel.set(
                (destX - t.pos.x) / flightTime,
                11.3,
                (-10 - Math.random() * 5 - t.pos.z) / flightTime
              );
            } else {
              t.pos.set(0, 0.1, -13);
              t.vel.set(0, 5.2, 0);
              t.liftHoverTimer = 0;
            }
          }
        } else {
          if (t.pos.y < 6.4 && t.liftHoverTimer <= 0) {
            t.pos.y += 5.1 * dt;
            t.pos.x = Math.sin(performance.now() * 0.004) * 1.4;
          } else {
            t.liftHoverTimer += dt;
            if (t.liftHoverTimer < 1.35) {
              t.pos.x += Math.cos(performance.now() * 0.0055) * 4.2 * dt;
              t.pos.y = 6.4 + Math.sin(performance.now() * 0.008) * 0.25;
            } else {
              t.vel.y -= 13.5 * dt;
              t.pos.y += t.vel.y * dt;
              if (t.pos.y <= 0) {
                t.pos.y = 0;
                t.aerialPhase = 'pad';
                const startX = Math.random() < 0.5 ? -7.5 : 7.5;
                t.pos.set(startX, 0, -12);
                t.vel.set(-startX * 0.85, 11.2, 0);
              }
            }
          }
        }
      }

      if (t.hitFlash > 0) {
        t.hitFlash = Math.max(0, t.hitFlash - dt);
        t.coreMat.emissive.setHex(0xffffff);
        t.coreMat.emissiveIntensity = t.hitFlash * 4.5;
      } else {
        t.coreMat.emissiveIntensity = 0;
      }

      t.group.position.copy(t.pos);
      t.group.lookAt(this.playerPos.x, t.pos.y, this.playerPos.z);
      t.hpBarGroup.lookAt(this.camera.position);

      // Armed dummy shooting AI (with reaction lag, cover LOS, telegraph windup & dodgeable bolts)
      if (t.canShoot && this.dummyFireMode !== 'off' && this.playerRespawnTimer <= 0) {
        t.group.updateMatrixWorld(true);
        const muzzlePos = new THREE.Vector3();
        t.muzzleMesh.getWorldPosition(muzzlePos);

        const lagAlpha = Math.min(1, dt * (isHard ? 6.8 : 4.6));
        t.aimPos.lerp(desiredAim, lagAlpha);

        const toPlayer = desiredAim.clone().sub(muzzlePos);
        const distToPlayer = toPlayer.length();
        let hasLos = distToPlayer > 0.6;
        if (hasLos && this.boxMeshes.length > 0) {
          this.losRaycaster.set(muzzlePos, toPlayer.normalize());
          this.losRaycaster.far = distToPlayer;
          hasLos =
            this.losRaycaster.intersectObjects(this.boxMeshes, false).length === 0;
        }

        if (t.muzzleFlash > 0) {
          t.muzzleFlash = Math.max(0, t.muzzleFlash - dt);
        }

        if (!hasLos) {
          if (t.fireState === 'windup' || t.fireState === 'burst') {
            t.fireState = 'cooldown';
            t.fireTimer = Math.max(t.fireTimer, 0.35);
            t.burstShotsLeft = 0;
          } else {
            t.fireTimer = Math.max(0.15, t.fireTimer - dt * 0.4);
          }
          t.muzzleMesh.visible = t.muzzleFlash > 0;
        } else if (t.fireState === 'cooldown') {
          t.fireTimer -= dt;
          if (
            t.fireTimer <= 0 &&
            !(this.modeId === 'flick_switch' && anotherFlickShooterActive)
          ) {
            t.fireState = 'windup';
            t.fireTimer = isHard ? 0.18 : 0.28;
          }
          t.muzzleMesh.visible = t.muzzleFlash > 0;
        } else if (t.fireState === 'windup') {
          t.fireTimer -= dt;
          const pulse = 0.9 + 0.5 * Math.sin(performance.now() * 0.045);
          t.muzzleMesh.visible = true;
          t.muzzleMat.color.setHex(0xfbbf24);
          t.muzzleMesh.scale.setScalar(pulse);
          if (t.fireTimer <= 0) {
            t.fireState = 'burst';
            t.burstShotsLeft = isHard
              ? 9 + Math.floor(Math.random() * 4)
              : 6 + Math.floor(Math.random() * 3);
            t.shotIntervalTimer = 0;
          }
        } else {
          t.shotIntervalTimer -= dt;
          if (t.shotIntervalTimer <= 0 && t.burstShotsLeft > 0) {
            this.spawnEnemyProjectile(t, muzzlePos, isHard);
            this.sound.playEnemyShot(distToPlayer);
            t.muzzleFlash = 0.055;
            t.muzzleMat.color.setHex(0xff6b4a);
            t.muzzleMesh.scale.setScalar(1.35);
            t.burstShotsLeft--;
            t.shotIntervalTimer = isHard ? 0.095 : 0.135;
          }
          t.muzzleMesh.visible = t.muzzleFlash > 0;
          if (t.burstShotsLeft <= 0) {
            t.fireState = 'cooldown';
            t.fireTimer = isHard
              ? 0.8 + Math.random() * 0.45
              : 1.45 + Math.random() * 0.7;
          }
        }
      } else {
        t.muzzleFlash = 0;
        t.muzzleMesh.visible = false;
      }
    }
  }

  private updateAimAssist(dt: number, now: number) {
    if (
      !this.aimAssist.enabled ||
      this.isMantling ||
      this.isWallClimbing ||
      this.playerRespawnTimer > 0
    ) {
      this.aimAssistTargetId = null;
      this.aimAssistActiveFactor = 0;
      return;
    }

    const kb = this.settings.keybinds;
    const isMovingInput =
      this.activeInputs.has(kb.moveForward) ||
      this.activeInputs.has(kb.moveBackward) ||
      this.activeInputs.has(kb.moveLeft) ||
      this.activeInputs.has(kb.moveRight);
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const isActive =
      isMovingInput ||
      horizSpeed > 0.35 ||
      now - this.lastMouseMoveMs <= 260 ||
      this.isMouseDown ||
      this.isAds;

    let best: {
      id: number;
      angDeg: number;
      bubbleDeg: number;
      dist: number;
      targetYaw: number;
      targetPitch: number;
      errYaw: number;
      errPitch: number;
    } | null = null;

    for (const t of this.targets) {
      const aimY = t.pos.y + 1.24 * (1 - t.crouchAmount * 0.24);
      const dx = t.pos.x - this.playerPos.x;
      const dy = aimY - this.playerPos.y;
      const dz = t.pos.z - this.playerPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1.8 || dist > 40.0) continue;

      const horizDist = Math.hypot(dx, dz);
      const targetYaw = Math.atan2(-dx, -dz);
      const targetPitch = Math.atan2(dy, Math.max(0.001, horizDist));
      const errYaw = wrapAngleRad(targetYaw - this.yaw);
      const errPitch = targetPitch - this.pitch;
      const angDeg = Math.hypot(errYaw, errPitch) * (180 / Math.PI);

      const bubbleBase = 4.8 + 4.0 * Math.max(0, Math.min(1, (14 - dist) / 11));
      const stickyBonus = t.id === this.aimAssistTargetId ? 0.6 : 0;
      const bubbleDeg = bubbleBase + stickyBonus;
      if (angDeg > bubbleDeg) continue;

      // Cover LOS check against solid boxes & walls
      if (this.boxMeshes.length > 0) {
        this._tmpV1.set(dx, dy, dz).normalize();
        this.losRaycaster.set(this.playerPos, this._tmpV1);
        this.losRaycaster.far = Math.max(0.1, dist - 0.1);
        if (this.losRaycaster.intersectObjects(this.boxMeshes, false).length > 0) {
          continue;
        }
      }

      if (!best || angDeg < best.angDeg) {
        best = {
          id: t.id,
          angDeg,
          bubbleDeg,
          dist,
          targetYaw,
          targetPitch,
          errYaw,
          errPitch,
        };
      }
    }

    if (!best) {
      this.aimAssistTargetId = null;
      this.aimAssistActiveFactor = 0;
      return;
    }

    const falloff = Math.max(0, Math.min(1, 1 - best.angDeg / best.bubbleDeg));
    const distFactor =
      best.dist <= 20 ? 1 : Math.max(0.4, 1 - ((best.dist - 20) / 20) * 0.6);
    this.aimAssistActiveFactor = Math.max(0.15, falloff) * distFactor;

    const prevId = this.aimAssistTargetId;
    this.aimAssistTargetId = best.id;

    if (isActive) {
      const s = this.aimAssist.strength;
      // 1. Rotational tracking (compensates frame-to-frame target angular motion)
      if (prevId === best.id) {
        const dTargetYaw = wrapAngleRad(
          best.targetYaw - this.aimAssistPrevYaw
        );
        const dTargetPitch = best.targetPitch - this.aimAssistPrevPitch;
        if (Math.abs(dTargetYaw) < 0.35 && Math.abs(dTargetPitch) < 0.35) {
          const rotScale = s * (0.4 + 0.6 * falloff) * distFactor;
          this.yaw += dTargetYaw * rotScale;
          this.pitch += dTargetPitch * rotScale * 0.85;
        }
      }

      // 2. Gentle torso center-pull with anti-fight scaling for crisp target switching
      const recentMouse = now - this.lastMouseMoveMs <= 80;
      const fightingPull =
        recentMouse &&
        Math.abs(this.lastYawDelta) > 0.004 &&
        Math.sign(this.lastYawDelta) !== Math.sign(best.errYaw);
      const antiFight = fightingPull ? 0.15 : 1;
      const pullRate = s * (1.8 + 4.0 * falloff) * distFactor * antiFight;
      const pullWeight = 1 - Math.exp(-pullRate * dt);
      this.yaw += best.errYaw * pullWeight;
      this.pitch += best.errPitch * pullWeight * 0.72;

      const maxPitch = Math.PI / 2 - 0.04;
      this.pitch = Math.max(-maxPitch, Math.min(maxPitch, this.pitch));
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
    }

    this.aimAssistPrevYaw = best.targetYaw;
    this.aimAssistPrevPitch = best.targetPitch;
  }

  private spawnEnemyProjectile(
    target: TargetEntity,
    origin: THREE.Vector3,
    isHard: boolean
  ) {
    this._tmpV1.copy(target.aimPos).sub(origin);
    if (this._tmpV1.lengthSq() < 0.0001) return;
    this._tmpV1.normalize();

    this._tmpUp.set(0, 1, 0);
    this._tmpRgt.crossVectors(this._tmpV1, this._tmpUp);
    if (this._tmpRgt.lengthSq() < 0.0001) this._tmpRgt.set(1, 0, 0);
    this._tmpRgt.normalize();
    this._tmpV2.crossVectors(this._tmpRgt, this._tmpV1).normalize();

    const spreadDeg = isHard ? 1.3 : 2.4;
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * spreadDeg;
    this._tmpV1
      .addScaledVector(this._tmpRgt, Math.tan(Math.cos(angle) * radius * DEG2RAD))
      .addScaledVector(this._tmpV2, Math.tan(Math.sin(angle) * radius * DEG2RAD))
      .normalize();

    const speed = isHard ? 58 : 42;
    this.effectsPool.spawnEnemyProjectile(
      origin,
      this._tmpV1,
      speed,
      isHard ? 16 : 12,
      target.pos
    );
  }

  private updateEnemyCombat(dt: number) {
    if (this.playerInvulnTimer > 0) {
      this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
    }
    if (this.playerRespawnTimer > 0) {
      this.playerRespawnTimer = Math.max(0, this.playerRespawnTimer - dt);
    }
    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    }
    if (this.damageIndicatorTimer > 0) {
      this.damageIndicatorTimer = Math.max(0, this.damageIndicatorTimer - dt);
    }

    if (this.dummyFireMode !== 'off' && this.playerRespawnTimer <= 0) {
      this.playerRegenDelay = Math.max(0, this.playerRegenDelay - dt);
      if (
        this.playerRegenDelay <= 0 &&
        (this.playerHealth < this.playerMaxHealth ||
          this.playerShield < this.playerMaxShield)
      ) {
        this.playerIsRegenerating = true;
        if (this.playerHealth < this.playerMaxHealth) {
          this.playerHealth = Math.min(
            this.playerMaxHealth,
            this.playerHealth + 45 * dt
          );
        } else {
          this.playerShield = Math.min(
            this.playerMaxShield,
            this.playerShield + 55 * dt
          );
        }
      } else {
        this.playerIsRegenerating = false;
      }
    } else {
      this.playerIsRegenerating = false;
    }

    const crouching = this.isCrouchingEffective();
    const topY = this.jumpOffsetY + (crouching || this.isSliding ? 1.15 : 1.72);
    const botY = this.jumpOffsetY + 0.05;

    const projectiles = this.effectsPool.getEnemyProjectiles();
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p.active) continue;

      p.prevPos.copy(p.pos);
      p.pos.addScaledVector(p.vel, dt);
      p.life -= dt;
      p.mesh.position.copy(p.pos);

      // Cover raycast against solid world boxes & walls
      this._tmpV1.copy(p.pos).sub(p.prevPos);
      const segLen = this._tmpV1.length();
      if (segLen > 0.001 && this.boxMeshes.length > 0) {
        this._tmpV1.divideScalar(segLen);
        this.losRaycaster.set(p.prevPos, this._tmpV1);
        this.losRaycaster.far = segLen;
        if (this.losRaycaster.intersectObjects(this.boxMeshes, false).length > 0) {
          this.effectsPool.deactivateProjectile(p);
          continue;
        }
      }

      // Dodgeable player capsule check
      if (this.playerInvulnTimer <= 0 && this.playerRespawnTimer <= 0) {
        const segDx = p.pos.x - p.prevPos.x;
        const segDz = p.pos.z - p.prevPos.z;
        const segLenSq = segDx * segDx + segDz * segDz;
        const tProj =
          segLenSq > 0.00001
            ? Math.max(
                0,
                Math.min(
                  1,
                  ((this.playerPos.x - p.prevPos.x) * segDx +
                    (this.playerPos.z - p.prevPos.z) * segDz) /
                    segLenSq
                )
              )
            : 0;
        const closestX = p.prevPos.x + segDx * tProj;
        const closestZ = p.prevPos.z + segDz * tProj;
        const closestY = p.prevPos.y + (p.pos.y - p.prevPos.y) * tProj;
        const horizDist = Math.hypot(
          this.playerPos.x - closestX,
          this.playerPos.z - closestZ
        );
        if (horizDist <= 0.36 && closestY >= botY && closestY <= topY) {
          this.applyPlayerDamage(p.damage, p.sourcePos);
          this.effectsPool.deactivateProjectile(p);
          continue;
        }
      }

      if (p.life <= 0 || p.pos.y < 0.02) {
        this.effectsPool.deactivateProjectile(p);
      }
    }
  }

  private applyPlayerDamage(dmg: number, sourcePos: THREE.Vector3) {
    let rem = dmg;
    const hadShield = this.playerShield > 0;
    let shieldBroke = false;

    if (this.playerShield > 0) {
      if (rem >= this.playerShield) {
        rem -= this.playerShield;
        this.playerShield = 0;
        shieldBroke = true;
      } else {
        this.playerShield -= rem;
        rem = 0;
      }
    }
    if (rem > 0) {
      this.playerHealth = Math.max(0, this.playerHealth - rem);
    }

    this.playerDamageTaken += dmg;
    this.playerRegenDelay = 3.0;
    this.playerIsRegenerating = false;

    // Relative shooter angle: 0° front, +90° right, -90° left, 180° behind
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rgtX = Math.cos(this.yaw);
    const rgtZ = -Math.sin(this.yaw);
    const toSrcX = sourcePos.x - this.playerPos.x;
    const toSrcZ = sourcePos.z - this.playerPos.z;
    const fDot = toSrcX * fwdX + toSrcZ * fwdZ;
    const rDot = toSrcX * rgtX + toSrcZ * rgtZ;
    this.damageIndicatorAngleDeg = Math.atan2(rDot, fDot) * (180 / Math.PI);
    this.damageIndicatorTimer = 0.78;
    this.damageIndicatorIsShield = hadShield && !shieldBroke;

    this.damageFlashTimer = shieldBroke ? 0.42 : 0.26;
    this.damageFlashKind = shieldBroke
      ? 'crack'
      : hadShield
        ? 'shield'
        : 'flesh';

    // Subtle tactile camera flinch
    this.pitch = Math.min(Math.PI / 2 - 0.04, this.pitch + 0.011);
    this.cameraRoll += (Math.random() < 0.5 ? -1 : 1) * 0.016;

    const knocked = this.playerHealth <= 0;
    if (knocked) {
      this.playerDeaths++;
      this.playerRespawnTimer = 1.15;
      this.playerInvulnTimer = 2.6;
      this.playerShield = this.playerMaxShield;
      this.playerHealth = this.playerMaxHealth;
      this.effectsPool.clearEnemyProjectiles();
      for (const t of this.targets) {
        t.fireState = 'cooldown';
        t.fireTimer = Math.max(t.fireTimer, 1.4);
        t.burstShotsLeft = 0;
        t.muzzleMesh.visible = false;
      }
      this.showBanner('KNOCKED! — リスポーン中...', 'kill');
    }

    this.sound.playIncomingHit(hadShield && !shieldBroke, shieldBroke, knocked);
  }

  private updateVisuals(dt: number): boolean {
    const moveSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    this.vmSwayTime += dt * (moveSpeed > 0.6 ? 9.5 : 2.2);
    const swayAmt = this.isAds ? 0.0018 : 0.0075;
    const sx = Math.cos(this.vmSwayTime) * swayAmt;
    const sy = Math.abs(Math.sin(this.vmSwayTime)) * swayAmt;

    this.vmRecoilZ *= Math.exp(-18 * dt);
    this.vmRecoilPitch *= Math.exp(-16 * dt);

    const activeWeapon = this.getActiveWeapon();
    const isAkimbo = isAkimboWeapon(activeWeapon);
    const isBocek = activeWeapon.id === 'bocek_marksman';
    const isSniper = activeWeapon.archetype === 'sniper';

    if (isBocek) {
      this._tmpV1.set(
        0.28 - this.crouchBlend * 0.02,
        -0.23 - this.crouchBlend * 0.02,
        -0.48
      );
      this._tmpV2.set(0.18, -0.2, -0.46 + this.chokeProgress * 0.03);
    } else {
      this._tmpV1.set(
        (isAkimbo ? 0.22 : 0.24) - this.crouchBlend * 0.03,
        -0.22 - this.crouchBlend * 0.025,
        -0.46
      );
      if (isAkimbo) {
        this._tmpV2.set(0.22, -0.18, -0.4);
      } else if (isSniper) {
        this._tmpV2.set(0.0, -0.165, -0.34);
      } else {
        this._tmpV2.set(0.0, -0.145, -0.34);
      }
    }
    const climbHide = this.isWallClimbing ? 0.16 : this.isMantling ? 0.12 : 0;
    this._tmpV1.lerp(this._tmpV2, this.adsBlend);
    this._tmpV1.x += sx;
    this._tmpV1.y += sy - (this.isReloading ? 0.14 : 0) - climbHide;
    this._tmpV1.z += this.vmRecoilZ;
    this.viewmodelGroup.position.copy(this._tmpV1);
    const bocekCantZ = isBocek ? -(0.24 - this.adsBlend * 0.08) : 0;
    this.viewmodelGroup.rotation.set(
      this.vmRecoilPitch -
        (this.isReloading ? 0.55 : 0) -
        (this.isWallClimbing ? 0.42 : this.isMantling ? 0.28 : 0),
      0,
      bocekCantZ +
        (this.isReloading ? 0.45 : 0) +
        (1 - this.adsBlend) * this.crouchBlend * (this.isSliding ? 0.24 : 0.14)
    );

    let hasActiveVisuals = false;

    if (this.muzzleFlashTimer > 0) {
      hasActiveVisuals = true;
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleLight.intensity = 0;
      }
    }

    if (this.effectsPool.updateTracers(dt)) {
      hasActiveVisuals = true;
    }

    if (this.hitMarkerTimer > 0) {
      hasActiveVisuals = true;
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) {
        this.hitMarker = null;
      }
    }
    if (this.bannerTimer > 0) {
      hasActiveVisuals = true;
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerMessage = null;
      }
    }

    if (this.damagePopups.length > 0) {
      hasActiveVisuals = true;
      for (let i = this.damagePopups.length - 1; i >= 0; i--) {
        this.damagePopups[i].age += dt;
        if (this.damagePopups[i].age > 0.7) {
          this.damagePopups.splice(i, 1);
        }
      }
    }

    if (this.liftBeamMesh && this.isPointerLocked) {
      const mat = this.liftBeamMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.08 + Math.sin(performance.now() * 0.005) * 0.04;
    }

    return hasActiveVisuals;
  }

  private updateSessionTimer(dt: number) {
    if (!this.sessionActive) return;
    this.elapsedSec += dt;
    const mode = MODES[this.modeId];
    if (mode.durationSec > 0 && this.elapsedSec >= mode.durationSec) {
      this.finishSession();
    }
  }

  private finishSession() {
    this.sessionEnded = true;
    this.isMouseDown = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }

    const durationSec = Math.max(1, Math.round(this.elapsedSec));
    const accuracy =
      this.shotsFired > 0 ? (this.shotsHit / this.shotsFired) * 100 : 0;
    const headshotRate =
      this.shotsHit > 0 ? (this.headshots / this.shotsHit) * 100 : 0;
    const dps = this.totalDamage / durationSec;
    const avgTtkMs =
      this.ttkListMs.length > 0
        ? this.ttkListMs.reduce((a, b) => a + b, 0) / this.ttkListMs.length
        : 0;
    const oneClipRate =
      this.kills > 0 ? (this.oneClips / this.kills) * 100 : 0;
    const smoothingActivePct =
      this.totalPrimaryShots > 0
        ? (this.smoothingTriggeredShots / this.totalPrimaryShots) * 100
        : 0;

    const result: SessionResult = {
      modeId: this.modeId,
      weaponId: this.weaponId,
      armorTier: this.armorTier,
      recoilEnabled: this.settings.recoilEnabled,
      recoilSmoothingEnabled: this.settings.recoilSmoothingEnabled,
      score: Math.round(this.score),
      accuracy: Number(accuracy.toFixed(1)),
      headshotRate: Number(headshotRate.toFixed(1)),
      dps: Number(dps.toFixed(1)),
      avgTtkMs: Math.round(avgTtkMs),
      kills: this.kills,
      oneClips: this.oneClips,
      oneClipRate: Number(oneClipRate.toFixed(1)),
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      headshots: this.headshots,
      totalDamage: this.totalDamage,
      durationSec,
      smoothingActivePct: Number(smoothingActivePct.toFixed(1)),
    };

    this.callbacks.onSessionComplete(result);
  }

  private emitHud() {
    const mode = MODES[this.modeId];
    const weapon = this.getActiveWeapon();
    const kb = this.settings.keybinds;
    const crouching = this.isCrouchingEffective();
    const accuracy =
      this.shotsFired > 0 ? (this.shotsHit / this.shotsFired) * 100 : 0;
    const headshotRate =
      this.shotsHit > 0 ? (this.headshots / this.shotsHit) * 100 : 0;
    const dps = this.elapsedSec > 0.5 ? this.totalDamage / this.elapsedSec : 0;

    const moveSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    let dynSpread = 0;
    if (this.settings.crosshairDynamic) {
      const hipFactor = 1 - this.adsBlend;
      const crouchTighten = crouching && this.isGrounded ? 0.65 : 1.0;
      dynSpread =
        hipFactor *
          crouchTighten *
          (weapon.hipSpreadDeg * 4 + moveSpeed * 1.2) +
        (this.timeSinceLastShot < 0.14 ? 5 : 0);
    }

    this.callbacks.onHudUpdate({
      timeRemaining:
        mode.durationSec > 0
          ? Math.max(0, mode.durationSec - this.elapsedSec)
          : 0,
      elapsedSec: this.elapsedSec,
      score: Math.round(this.score),
      ammo: this.ammo,
      magSize: weapon.magSize,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading
        ? 1 - Math.max(0, this.reloadTimer / weapon.reloadSec)
        : 0,
      isHeatWeapon: isHeatWeapon(weapon),
      heatLevel: this.heatLevel,
      isOverheated: this.isOverheated,
      isAds: this.isAds,
      isCrouching: crouching,
      movementState: this.movementState,
      moveSpeedMps: Number(moveSpeed.toFixed(1)),
      activeKeys: {
        w: this.activeInputs.has(kb.moveForward),
        a: this.activeInputs.has(kb.moveLeft),
        s: this.activeInputs.has(kb.moveBackward),
        d: this.activeInputs.has(kb.moveRight),
        crouch: crouching || this.isSliding,
        jump: !this.isGrounded,
        tapStrafe: this.tapStrafeFeedbackTimer > 0,
      },
      nemesisCharge: this.nemesisCharge,
      weaponId: weapon.id,
      accuracy,
      headshotRate,
      kills: this.kills,
      oneClips: this.oneClips,
      dps,
      fps: this.currentFps,
      smoothingFactor: this.currentSmoothingFactor,
      yawSpeedDegPerSec: this.smoothedYawSpeed,
      recoilShotIndex: this.recoilShotIndex,
      chokeProgress: this.chokeProgress,
      dynamicSpreadPx: Math.round(dynSpread),
      isPointerLocked: this.isPointerLocked,
      bannerMessage: this.bannerMessage,
      bannerTone: this.bannerTone,
      hitMarker: this.hitMarker,
      damagePopups: this.damagePopups.map(({ age: _age, targetId: _tid, ...p }) => p),
      superglide: {
        isMantling: this.isMantling,
        mantleProgress:
          this.isMantling && this.mantleDuration > 0
            ? Math.min(1, this.mantleElapsed / this.mantleDuration)
            : this.postMantleGlideTimer > 0
              ? 1
              : 0,
        inWindow: this.isInSuperglideWindow() && !this.superglideAttemptedThisMantle,
        attempts: this.superglideAttempts,
        successes: this.superglideSuccesses,
        streak: this.superglideStreak,
        bestStreak: this.superglideBestStreak,
        lastStatus: this.superglideLastStatus,
        lastDeltaMs: this.superglideLastDeltaMs,
        feedbackTimer: this.superglideFeedbackTimer,
      },
      wallBounces: this.wallBounces,
      wallClimbStamina: this.wallClimbStamina,
      playerCombat: {
        enabled: this.dummyFireMode !== 'off',
        fireMode: this.dummyFireMode,
        shield: Math.round(this.playerShield),
        maxShield: this.playerMaxShield,
        health: Math.round(this.playerHealth),
        maxHealth: this.playerMaxHealth,
        deaths: this.playerDeaths,
        damageTaken: Math.round(this.playerDamageTaken),
        isRegenerating: this.playerIsRegenerating,
        isKnocked: this.playerRespawnTimer > 0,
        damageFlash: Math.min(1, this.damageFlashTimer / 0.32),
        damageFlashKind: this.damageFlashKind,
        damageIndicator:
          this.damageIndicatorTimer > 0
            ? {
                angleDeg: this.damageIndicatorAngleDeg,
                alpha: Math.min(1, this.damageIndicatorTimer / 0.45),
                isShield: this.damageIndicatorIsShield,
              }
            : null,
      },
      aimAssist: {
        enabled: this.aimAssist.enabled,
        strength: this.aimAssist.strength,
        locked: this.aimAssist.enabled && this.aimAssistActiveFactor > 0,
      },
    });
  }
}
