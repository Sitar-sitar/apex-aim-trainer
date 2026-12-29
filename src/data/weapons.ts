import rawCatalog from './weapons.json';
import type {
  RecoilStep,
  SpreadPattern,
  WeaponArchetype,
  WeaponCatalogFile,
  WeaponDefinition,
  WeaponId,
} from '../types/game';

/** Source Engine / Apex Legends standard yaw constant (degrees per mouse count) */
export const APEX_M_YAW = 0.022;

/** Calculate exact cm/360° for Apex Legends MnK sensitivity + DPI */
export function calcCmPer360(apexSens: number, mouseDpi: number): number {
  const safeSens = Math.max(0.05, apexSens);
  const safeDpi = Math.max(50, mouseDpi);
  return (360 / (APEX_M_YAW * safeSens * safeDpi)) * 2.54;
}

/**
 * Convert Apex Legends 4:3 horizontal FOV slider (70-110) into
 * Three.js vertical FOV (degrees).
 */
export function apexFovToVerticalDeg(apexFov: number): number {
  const clamped = Math.min(110, Math.max(70, apexFov));
  const rad43 = (clamped * Math.PI) / 180;
  const vRad = 2 * Math.atan(Math.tan(rad43 / 2) * (3 / 4));
  return (vRad * 180) / Math.PI;
}

/** Calculate true 16:9 horizontal FOV (degrees) for display in settings */
export function apexFovTo16x9HorizontalDeg(apexFov: number): number {
  const vRad = (apexFovToVerticalDeg(apexFov) * Math.PI) / 180;
  const hRad = 2 * Math.atan(Math.tan(vRad / 2) * (16 / 9));
  return (hRad * 180) / Math.PI;
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeWeaponSlug(raw: string): string {
  const slug = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return slug.length >= 2 ? slug : `custom_${Date.now().toString(36).slice(-5)}`;
}

export const WEAPON_ARCHETYPE_ORDER: WeaponArchetype[] = [
  'smg',
  'ar',
  'lmg',
  'marksman',
  'sniper',
  'shotgun',
  'pistol',
];

export const WEAPON_ARCHETYPE_META: Record<
  WeaponArchetype,
  { id: WeaponArchetype; shortLabel: string; label: string; editorLabel: string }
> = {
  smg: {
    id: 'smg',
    shortLabel: 'SMG',
    label: 'SMG',
    editorLabel: 'SMG (軽量・高速)',
  },
  ar: {
    id: 'ar',
    shortLabel: 'AR',
    label: 'AR',
    editorLabel: 'AR (中距離バランス)',
  },
  lmg: {
    id: 'lmg',
    shortLabel: 'LMG',
    label: 'LMG',
    editorLabel: 'LMG (大容量・制圧)',
  },
  marksman: {
    id: 'marksman',
    shortLabel: 'MRK',
    label: 'マークスマン',
    editorLabel: 'Marksman (中遠距離単発)',
  },
  sniper: {
    id: 'sniper',
    shortLabel: 'SNP',
    label: 'スナイパー',
    editorLabel: 'Sniper (遠距離高威力)',
  },
  shotgun: {
    id: 'shotgun',
    shortLabel: 'SG',
    label: 'ショットガン',
    editorLabel: 'Shotgun (散弾・チョーク)',
  },
  pistol: {
    id: 'pistol',
    shortLabel: 'PST',
    label: 'ピストル',
    editorLabel: 'Pistol (高機動・アキンボ)',
  },
};

export function sanitizeWeaponDefinition(
  input: Partial<WeaponDefinition> & { id?: string }
): WeaponDefinition {
  const validArchetypes: WeaponArchetype[] = WEAPON_ARCHETYPE_ORDER;
  const archetype: WeaponArchetype = validArchetypes.includes(
    input.archetype as WeaponArchetype
  )
    ? (input.archetype as WeaponArchetype)
    : 'ar';

  const validSpreads: SpreadPattern[] = [
    'cone',
    'star',
    'horizontal',
    'triangle',
    'figure8',
  ];
  const spreadPattern: SpreadPattern = validSpreads.includes(
    input.spreadPattern as SpreadPattern
  )
    ? (input.spreadPattern as SpreadPattern)
    : archetype === 'shotgun'
      ? 'star'
      : 'cone';

  const id = sanitizeWeaponSlug(input.id || input.name || 'custom_weapon');
  const hexOk =
    typeof input.accentColor === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(input.accentColor);

  const rawPattern = Array.isArray(input.recoilPattern)
    ? input.recoilPattern
    : [];
  const recoilPattern: RecoilStep[] =
    rawPattern.length > 0
      ? rawPattern.slice(0, 60).map((step) => ({
          dx: Number(clamp(Number(step?.dx ?? 0), -5, 5).toFixed(3)),
          dy: Number(clamp(Number(step?.dy ?? 0.3), -5, 5).toFixed(3)),
        }))
      : [{ dx: 0, dy: 0.35 }];

  const smoothingMin = Number(
    clamp(Number(input.smoothingMinDegPerSec ?? 3.5), 0.5, 25).toFixed(2)
  );
  let smoothingFull = Number(
    clamp(
      Number(input.smoothingFullDegPerSec ?? 8.5),
      smoothingMin + 0.5,
      40
    ).toFixed(2)
  );
  if (smoothingFull < smoothingMin + 0.5) {
    smoothingFull = Math.min(40, Number((smoothingFull + 0.01).toFixed(2)));
  }

  const burstCount = Math.round(clamp(Number(input.burstCount ?? 1), 1, 6));
  const burstDelaySec =
    burstCount > 1
      ? Number(clamp(Number(input.burstDelaySec ?? 0.28), 0.05, 1.5).toFixed(2))
      : 0;

  const bodyDamage = Math.round(clamp(Number(input.bodyDamage ?? 14), 1, 200));
  const headDamage = Math.max(
    bodyDamage,
    Math.round(clamp(Number(input.headDamage ?? 24), 1, 400))
  );

  return {
    id,
    name: String(input.name || 'Custom Weapon').trim().slice(0, 40) || 'Custom Weapon',
    category: String(input.category || 'カスタム').trim().slice(0, 30) || 'カスタム',
    inspiredBy: String(input.inspiredBy || 'カスタム設定').trim().slice(0, 40) || 'カスタム設定',
    description:
      String(input.description || 'カスタマイズされた武器データ').trim().slice(0, 240) ||
      'カスタマイズされた武器データ',
    archetype,
    spreadPattern,
    rpm: Math.round(clamp(Number(input.rpm ?? 720), 30, 1800)),
    magSize: Math.round(clamp(Number(input.magSize ?? 25), 1, 60)),
    reloadSec: Number(clamp(Number(input.reloadSec ?? 1.6), 0.3, 6.0).toFixed(2)),
    bodyDamage,
    headDamage,
    pellets: Math.round(clamp(Number(input.pellets ?? 1), 1, 16)),
    burstCount,
    burstDelaySec,
    hasRampUp: Boolean(input.hasRampUp ?? false),
    adsZoom: Number(clamp(Number(input.adsZoom ?? 1.25), 1.0, 4.0).toFixed(2)),
    adsStrafeMult: Number(
      clamp(Number(input.adsStrafeMult ?? 0.75), 0.25, 1.2).toFixed(2)
    ),
    hipSpreadDeg: Number(
      clamp(Number(input.hipSpreadDeg ?? 1.8), 0, 12).toFixed(2)
    ),
    adsSpreadDeg: Number(
      clamp(Number(input.adsSpreadDeg ?? 0.08), 0, 12).toFixed(2)
    ),
    isAuto: Boolean(input.isAuto ?? true),
    hasChoke: Boolean(input.hasChoke ?? false),
    recoilPattern,
    smoothingMinDegPerSec: smoothingMin,
    smoothingFullDegPerSec: smoothingFull,
    smoothingMaxReduction: Number(
      clamp(Number(input.smoothingMaxReduction ?? 0.85), 0, 0.98).toFixed(2)
    ),
    accentColor: hexOk ? (input.accentColor as string) : '#00f5d4',
    isCustom: Boolean(input.isCustom),
  };
}

const catalog = rawCatalog as WeaponCatalogFile;
export const WEAPON_PATCH_VERSION: string = catalog.patchVersion;
export const WEAPON_PATCH_UPDATED_AT: string = catalog.updatedAt;

export const DEFAULT_WEAPON_LIST: WeaponDefinition[] = catalog.weapons.map((w) =>
  sanitizeWeaponDefinition({ ...w, isCustom: false })
);

export const DEFAULT_WEAPON_IDS = new Set(DEFAULT_WEAPON_LIST.map((w) => w.id));

export function buildWeaponMap(
  weapons: WeaponDefinition[]
): Record<WeaponId, WeaponDefinition> {
  const map: Record<string, WeaponDefinition> = {};
  for (const w of weapons) {
    map[w.id] = w;
  }
  return map;
}

export function mergeWeaponsWithOverrides(
  overrides: WeaponDefinition[]
): WeaponDefinition[] {
  const overrideMap = new Map<string, WeaponDefinition>();
  for (const ov of overrides) {
    overrideMap.set(ov.id, { ...ov, isCustom: true });
  }

  const merged: WeaponDefinition[] = DEFAULT_WEAPON_LIST.map((base) => {
    const ov = overrideMap.get(base.id);
    if (ov) {
      overrideMap.delete(base.id);
      return ov;
    }
    return base;
  });

  for (const extra of overrideMap.values()) {
    merged.push(extra);
  }
  return merged;
}

export function getWeaponOrFallback(
  weapons: WeaponDefinition[],
  weaponId: WeaponId
): WeaponDefinition {
  return (
    weapons.find((w) => w.id === weaponId) ??
    weapons[0] ??
    DEFAULT_WEAPON_LIST[0]
  );
}

export function createNewWeaponTemplate(
  archetype: WeaponArchetype = 'ar'
): WeaponDefinition {
  const suffix = Date.now().toString(36).slice(-4);
  const base =
    DEFAULT_WEAPON_LIST.find((w) => w.archetype === archetype) ??
    DEFAULT_WEAPON_LIST[3];
  return sanitizeWeaponDefinition({
    ...base,
    id: `custom_${archetype}_${suffix}`,
    name: `Custom ${archetype.toUpperCase()}`,
    category: 'カスタム武器',
    inspiredBy: 'オリジナル設定',
    description: 'シーズン調整や独自リコイルに合わせて作成したカスタム武器。',
    isCustom: true,
  });
}

/** Star-shaped Peacekeeper pellet offsets (normalized -1..1) */
export const PK_PELLET_OFFSETS: [number, number][] = [
  [0, 0],
  [0, 0.95],
  [0.88, 0.28],
  [0.54, -0.78],
  [-0.54, -0.78],
  [-0.88, 0.28],
  [0.34, 0.42],
  [-0.34, 0.42],
  [0.44, -0.22],
  [-0.44, -0.22],
  [0, -0.45],
];

/** Horizontal Mastiff pellet offsets (8 pellets in classic horizontal line) */
export const MASTIFF_PELLET_OFFSETS: [number, number][] = [
  [-1.0, 0.02],
  [-0.71, -0.02],
  [-0.43, 0.01],
  [-0.14, 0.0],
  [0.14, 0.0],
  [0.43, -0.01],
  [0.71, 0.02],
  [1.0, -0.02],
];

/** Horizontal Triple Take pellet offsets (3 energy projectiles in a horizontal line) */
export const TRIPLE_TAKE_PELLET_OFFSETS: [number, number][] = [
  [-1.0, 0.0],
  [0.0, 0.0],
  [1.0, 0.0],
];

/** Triangular Mozambique pellet offsets (3 pellets: top + bottom-left + bottom-right) */
export const MOZAMBIQUE_PELLET_OFFSETS: [number, number][] = [
  [0.0, 0.62],
  [-0.58, -0.38],
  [0.58, -0.38],
];

/** Figure-8 EVA-8 Auto pellet offsets (8 pellets in iconic figure-8 shape) */
export const EVA8_PELLET_OFFSETS: [number, number][] = [
  [0.0, 0.88],
  [0.42, 0.56],
  [-0.42, 0.56],
  [0.0, 0.1],
  [0.48, -0.34],
  [-0.48, -0.34],
  [0.34, -0.82],
  [-0.34, -0.82],
];
