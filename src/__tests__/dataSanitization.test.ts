import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WEAPON_LIST,
  apexFovTo16x9HorizontalDeg,
  apexFovToVerticalDeg,
  calcCmPer360,
  sanitizeWeaponDefinition,
  sanitizeWeaponSlug,
} from '../data/weapons';
import {
  parseRecoilPattern,
  sanitizeSettings,
  serializeRecoilPattern,
} from '../lib/firebase';

// Exact regex from firestore.rules isValidRecoilPattern
const FIRESTORE_RECOIL_REGEX =
  /^-?([0-4]([.][0-9]{1,3})?|5([.]0{1,3})?),-?([0-4]([.][0-9]{1,3})?|5([.]0{1,3})?)(;-?([0-4]([.][0-9]{1,3})?|5([.]0{1,3})?),-?([0-4]([.][0-9]{1,3})?|5([.]0{1,3})?)){0,59}$/;

const FIRESTORE_SLUG_REGEX = /^[a-z0-9_-]{2,40}$/;

describe('Data sanitization and firestore.rules schema compatibility', () => {
  it('sanitizes all built-in weapons to match Firestore rules constraints', () => {
    expect(DEFAULT_WEAPON_LIST.length).toBeGreaterThan(20);
    for (const w of DEFAULT_WEAPON_LIST) {
      expect(FIRESTORE_SLUG_REGEX.test(w.id)).toBe(true);
      expect(w.headDamage).toBeGreaterThanOrEqual(w.bodyDamage);
      expect(w.smoothingFullDegPerSec).toBeGreaterThanOrEqual(
        w.smoothingMinDegPerSec + 0.5
      );
      const serialized = serializeRecoilPattern(w.recoilPattern);
      expect(serialized.length).toBeGreaterThanOrEqual(3);
      expect(serialized.length).toBeLessThanOrEqual(960);
      expect(FIRESTORE_RECOIL_REGEX.test(serialized)).toBe(true);
    }
  });

  it('handles extreme and malformed recoil patterns safely', () => {
    const serialized = serializeRecoilPattern([
      { dx: -999, dy: 999 },
      { dx: -0, dy: Number.NaN },
      { dx: 1.23456, dy: -4.9999 },
    ]);
    expect(FIRESTORE_RECOIL_REGEX.test(serialized)).toBe(true);
    expect(serialized).not.toContain('-0');

    const parsed = parseRecoilPattern(serialized);
    expect(parsed.length).toBe(3);
    expect(parsed[0]).toEqual({ dx: -5, dy: 5 });
  });

  it('sanitizes corrupted user settings into valid bounded ranges', () => {
    const clean = sanitizeSettings({
      apexSens: Number.NaN,
      adsMultiplier: 999,
      mouseDpi: -100,
      fov: 999,
      crosshairColor: 'not-a-hex',
      crosshairSize: 500,
      soundVolume: -5,
    });

    expect(clean.apexSens).toBeGreaterThanOrEqual(0.1);
    expect(clean.adsMultiplier).toBeLessThanOrEqual(3.0);
    expect(clean.mouseDpi).toBeGreaterThanOrEqual(100);
    expect(clean.fov).toBe(110);
    expect(clean.crosshairColor).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(clean.crosshairSize).toBeLessThanOrEqual(24);
    expect(clean.soundVolume).toBe(0);
  });

  it('sanitizes weapon slugs and custom definitions safely', () => {
    expect(sanitizeWeaponSlug('  R-99!! SMG  ')).toBe('r-99_smg');
    const custom = sanitizeWeaponDefinition({
      id: '!!!',
      name: '',
      rpm: 99999,
      bodyDamage: 50,
      headDamage: 10, // lower than bodyDamage -> must clamp up to bodyDamage
      recoilPattern: [],
    });
    expect(FIRESTORE_SLUG_REGEX.test(custom.id)).toBe(true);
    expect(custom.rpm).toBe(1800);
    expect(custom.headDamage).toBe(50);
    expect(custom.recoilPattern.length).toBe(1);
  });

  it('preserves Apex sensitivity and FOV math accurately', () => {
    // 1.5 sens @ 800 DPI -> 360 / (0.022 * 1.5 * 800) * 2.54 = 34.636... cm
    const cm = calcCmPer360(1.5, 800);
    expect(cm).toBeCloseTo(34.636, 2);

    // 110 Apex 4:3 FOV -> ~93.7° vertical, ~123.3° 16:9 horizontal
    const vFov = apexFovToVerticalDeg(110);
    const hFov = apexFovTo16x9HorizontalDeg(110);
    expect(vFov).toBeGreaterThan(90);
    expect(hFov).toBeGreaterThan(120);
  });
});
