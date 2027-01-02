import { DEFAULT_SETTINGS } from '../data/modes';
import {
  DEFAULT_WEAPON_LIST,
  mergeWeaponsWithOverrides,
  sanitizeWeaponDefinition,
} from '../data/weapons';
import { sanitizeSettings } from './firebase';
import type {
  AimAssistConfig,
  UserSettings,
  WeaponDefinition,
} from '../types/game';

export const STORAGE_KEYS = {
  SETTINGS: 'apex_aim_lab_settings_v1',
  CUSTOM_WEAPONS: 'apex_aim_lab_custom_weapons_v1',
  AIM_ASSIST: 'apex_aim_lab_aim_assist_v1',
  AIM_ASSIST_VISIBLE: 'apex_aim_lab_aim_assist_visible_v1',
} as const;

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore quota or private-browsing storage errors
  }
}

function safeRemoveItem(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function loadLocalSettings(): UserSettings {
  const raw = safeGetItem(STORAGE_KEYS.SETTINGS);
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<UserSettings> & {
      crouchKey?: string;
    };
    return sanitizeSettings(parsed);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveLocalSettings(settings: UserSettings): void {
  safeSetItem(STORAGE_KEYS.SETTINGS, JSON.stringify(sanitizeSettings(settings)));
}

export function loadLocalWeapons(): WeaponDefinition[] {
  const raw = safeGetItem(STORAGE_KEYS.CUSTOM_WEAPONS);
  if (!raw) return DEFAULT_WEAPON_LIST;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_WEAPON_LIST;
    const overrides = parsed
      .slice(0, 60)
      .map((item) =>
        sanitizeWeaponDefinition({
          ...(item as Partial<WeaponDefinition>),
          isCustom: true,
        })
      );
    return mergeWeaponsWithOverrides(overrides);
  } catch {
    return DEFAULT_WEAPON_LIST;
  }
}

export function saveLocalCustomWeapons(weapons: WeaponDefinition[]): void {
  const customOnly = weapons.filter((w) => w.isCustom);
  if (customOnly.length === 0) {
    safeRemoveItem(STORAGE_KEYS.CUSTOM_WEAPONS);
    return;
  }
  safeSetItem(STORAGE_KEYS.CUSTOM_WEAPONS, JSON.stringify(customOnly));
}

export function loadLocalAimAssist(): AimAssistConfig {
  const raw = safeGetItem(STORAGE_KEYS.AIM_ASSIST);
  if (!raw) return { enabled: false, strength: 0.3 };
  try {
    const parsed = JSON.parse(raw) as Partial<AimAssistConfig>;
    const strength =
      typeof parsed.strength === 'number' && Number.isFinite(parsed.strength)
        ? Math.max(0.1, Math.min(1.0, Math.round(parsed.strength * 20) / 20))
        : 0.3;
    return { enabled: Boolean(parsed.enabled), strength };
  } catch {
    return { enabled: false, strength: 0.3 };
  }
}

export function saveLocalAimAssist(config: AimAssistConfig): void {
  safeSetItem(STORAGE_KEYS.AIM_ASSIST, JSON.stringify(config));
}

export function loadLocalAimAssistVisible(): boolean {
  const raw = safeGetItem(STORAGE_KEYS.AIM_ASSIST_VISIBLE);
  if (raw === null) return true;
  return raw !== 'false';
}

export function saveLocalAimAssistVisible(visible: boolean): void {
  safeSetItem(STORAGE_KEYS.AIM_ASSIST_VISIBLE, String(visible));
}

export function clearAllLocalStorage(): void {
  safeRemoveItem(STORAGE_KEYS.SETTINGS);
  safeRemoveItem(STORAGE_KEYS.CUSTOM_WEAPONS);
  safeRemoveItem(STORAGE_KEYS.AIM_ASSIST);
  safeRemoveItem(STORAGE_KEYS.AIM_ASSIST_VISIBLE);
}
