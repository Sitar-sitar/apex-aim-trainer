export type ModeId =
  | 'close_strafe'
  | 'mid_tracking'
  | 'flick_switch'
  | 'aerial_arc'
  | 'firing_range'
  | 'movement_gym';

/** Dynamic weapon slug identifier (^[a-z0-9_-]{2,40}$) */
export type WeaponId = string;

export type WeaponArchetype =
  | 'smg'
  | 'ar'
  | 'lmg'
  | 'marksman'
  | 'sniper'
  | 'shotgun'
  | 'pistol';
export type SpreadPattern =
  | 'cone'
  | 'star'
  | 'horizontal'
  | 'triangle'
  | 'figure8';

export interface RecoilStep {
  dx: number;
  dy: number;
}

export type ArmorTier = 'white' | 'blue' | 'purple' | 'red';
export type DummyFireMode = 'off' | 'normal' | 'hard';

export interface AimAssistConfig {
  enabled: boolean;
  strength: number; // 0.1..1.0 (e.g. 0.3 PC, 0.4 legacy PC, 0.6 console)
}

export type AdsMode = 'hold' | 'toggle';
export type DamageNumberMode = 'stacking' | 'floating';
export type MovementState =
  | 'stand'
  | 'crouch'
  | 'slide'
  | 'air'
  | 'lurch'
  | 'mantle'
  | 'superglide'
  | 'wallcling'
  | 'wallclimb'
  | 'wallbounce';

export type SuperglideFeedbackStatus =
  | 'none'
  | 'perfect'
  | 'good'
  | 'early'
  | 'late'
  | 'crouch_late'
  | 'crouch_early'
  | 'jump_only'
  | 'crouch_only';

export interface SuperglideHudState {
  isMantling: boolean;
  mantleProgress: number; // 0..1
  inWindow: boolean;
  attempts: number;
  successes: number;
  streak: number;
  bestStreak: number;
  lastStatus: SuperglideFeedbackStatus;
  lastDeltaMs: number | null;
  feedbackTimer: number;
}

export type KeybindAction =
  | 'moveForward'
  | 'tapStrafe'
  | 'moveBackward'
  | 'moveLeft'
  | 'moveRight'
  | 'jump'
  | 'jumpAlt'
  | 'crouchHold'
  | 'crouchToggle'
  | 'reload'
  | 'weaponNext'
  | 'weaponPrev'
  | 'clearWall';

export type Keybinds = Record<KeybindAction, string>;

export interface UserSettings {
  apexSens: number;
  adsMultiplier: number;
  mouseDpi: number;
  fov: number;
  adsMode: AdsMode;
  keybinds: Keybinds;
  recoilEnabled: boolean;
  recoilSmoothingEnabled: boolean;
  soundVolume: number;
  showDamageNumbers: boolean;
  damageNumberMode: DamageNumberMode;
  showRecoilGraph: boolean;
  crosshairColor: string;
  crosshairSize: number;
  crosshairThickness: number;
  crosshairGap: number;
  crosshairDot: boolean;
  crosshairDynamic: boolean;
}

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  category: string;
  inspiredBy: string;
  description: string;
  archetype: WeaponArchetype;
  spreadPattern: SpreadPattern;
  rpm: number;
  magSize: number;
  reloadSec: number;
  bodyDamage: number;
  headDamage: number;
  pellets: number;
  burstCount: number;
  burstDelaySec: number;
  hasRampUp: boolean;
  adsZoom: number;
  adsStrafeMult: number;
  hipSpreadDeg: number;
  adsSpreadDeg: number;
  isAuto: boolean;
  hasChoke: boolean;
  /** Per-shot { dx, dy } recoil steps in degrees */
  recoilPattern: RecoilStep[];
  /** Angular yaw speed threshold (deg/s) where Apex recoil smoothing begins */
  smoothingMinDegPerSec: number;
  /** Angular yaw speed (deg/s) for maximum recoil smoothing reduction */
  smoothingFullDegPerSec: number;
  /** Maximum recoil suppression ratio (e.g. 0.88 = 88% reduction) */
  smoothingMaxReduction: number;
  accentColor: string;
  /** Runtime flag indicating user-modified or custom weapon */
  isCustom?: boolean;
}

export interface WeaponCatalogFile {
  patchVersion: string;
  updatedAt: string;
  weapons: WeaponDefinition[];
}

export interface ModeDefinition {
  id: ModeId;
  name: string;
  shortName: string;
  subtitle: string;
  description: string;
  durationSec: number;
  recommendedWeapon: WeaponId;
  engagementRange: string;
  focusTag: string;
  accent: string;
}

export interface ArmorConfig {
  tier: ArmorTier;
  label: string;
  shieldHp: number;
  healthHp: number;
  totalHp: number;
  colorHex: string;
  threeColor: number;
}

export interface DamagePopup {
  id: number;
  x: number;
  y: number;
  value: number;
  isHeadshot: boolean;
  color: string;
  shieldCrack?: boolean;
}

export interface PlayerCombatHudState {
  enabled: boolean;
  fireMode: DummyFireMode;
  shield: number;
  maxShield: number;
  health: number;
  maxHealth: number;
  deaths: number;
  damageTaken: number;
  isRegenerating: boolean;
  isKnocked: boolean;
  damageFlash: number; // 0..1
  damageFlashKind: 'shield' | 'flesh' | 'crack';
  damageIndicator: {
    angleDeg: number;
    alpha: number;
    isShield: boolean;
  } | null;
}

export interface LiveHudState {
  timeRemaining: number;
  elapsedSec: number;
  score: number;
  ammo: number;
  magSize: number;
  isReloading: boolean;
  reloadProgress: number;
  isHeatWeapon: boolean;
  heatLevel: number; // 0..1 for L-STAR thermal meter
  isOverheated: boolean;
  isAds: boolean;
  isCrouching: boolean;
  movementState: MovementState;
  moveSpeedMps: number;
  activeKeys: {
    w: boolean;
    a: boolean;
    s: boolean;
    d: boolean;
    crouch: boolean;
    jump: boolean;
    tapStrafe: boolean;
  };
  nemesisCharge: number;
  weaponId: WeaponId;
  accuracy: number;
  headshotRate: number;
  kills: number;
  oneClips: number;
  dps: number;
  fps: number;
  smoothingFactor: number;
  yawSpeedDegPerSec: number;
  recoilShotIndex: number;
  chokeProgress: number;
  dynamicSpreadPx: number;
  isPointerLocked: boolean;
  bannerMessage: string | null;
  bannerTone: 'crack' | 'kill' | 'oneclip' | 'info';
  hitMarker: {
    id: number;
    kind: 'shield' | 'flesh' | 'head' | 'kill';
    color: string;
  } | null;
  damagePopups: DamagePopup[];
  superglide: SuperglideHudState;
  wallBounces: number;
  wallClimbStamina: number;
  playerCombat: PlayerCombatHudState;
  aimAssist: {
    enabled: boolean;
    strength: number;
    locked: boolean;
  };
}

export interface SessionResult {
  modeId: ModeId;
  weaponId: WeaponId;
  armorTier: ArmorTier;
  recoilEnabled: boolean;
  recoilSmoothingEnabled: boolean;
  score: number;
  accuracy: number;
  headshotRate: number;
  dps: number;
  avgTtkMs: number;
  kills: number;
  oneClips: number;
  oneClipRate: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  totalDamage: number;
  durationSec: number;
  smoothingActivePct: number;
}

export interface StoredTrainingSession extends SessionResult {
  id: string;
  ownerId: string;
  createdAtMs: number;
}
