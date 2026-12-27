export type ModeId =
  | 'close_strafe'
  | 'mid_tracking'
  | 'flick_switch'
  | 'aerial_arc'
  | 'firing_range';

/** Dynamic weapon slug identifier (^[a-z0-9_-]{2,40}$) */
export type WeaponId = string;

export type WeaponArchetype = 'smg' | 'ar' | 'pistol' | 'shotgun';

export interface RecoilStep {
  dx: number;
  dy: number;
}

export type ArmorTier = 'white' | 'blue' | 'purple' | 'red';

export type AdsMode = 'hold' | 'toggle';
export type CrouchMode = 'hold' | 'toggle';
export type DamageNumberMode = 'stacking' | 'floating';

export interface UserSettings {
  apexSens: number;
  adsMultiplier: number;
  mouseDpi: number;
  fov: number;
  adsMode: AdsMode;
  crouchMode: CrouchMode;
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
  rpm: number;
  magSize: number;
  reloadSec: number;
  bodyDamage: number;
  headDamage: number;
  pellets: number;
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

export interface LiveHudState {
  timeRemaining: number;
  elapsedSec: number;
  score: number;
  ammo: number;
  magSize: number;
  isReloading: boolean;
  reloadProgress: number;
  isAds: boolean;
  isCrouching: boolean;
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
