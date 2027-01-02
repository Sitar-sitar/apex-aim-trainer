import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { disposeObject3D, markSharedResource } from '../engine/core/disposal';
import { damp, wrapAngleRad } from '../engine/core/math';
import { advanceFireCooldown } from '../engine/core/weaponTiming';

function simulateFullAutoShots(rpm: number, fps: number, durationSec: number): number {
  const dt = 1 / fps;
  const interval = 60 / rpm;
  let cooldown = 0;
  let shots = 0;
  let t = 0;
  let firstShot = true;

  while (t < durationSec) {
    if (cooldown > 0) cooldown -= dt;
    let shotsThisFrame = 0;
    while (cooldown <= 0 && shotsThisFrame < 2) {
      shots++;
      cooldown = advanceFireCooldown(cooldown, interval, !firstShot);
      firstShot = false;
      shotsThisFrame++;
    }
    t += dt;
  }
  return shots;
}

describe('Framerate-independent math and weapon timing', () => {
  it('damp() converges identically across 60fps and 240fps', () => {
    let v60 = 0;
    for (let i = 0; i < 60; i++) {
      v60 = damp(v60, 10, 12, 1 / 60);
    }
    let v240 = 0;
    for (let i = 0; i < 240; i++) {
      v240 = damp(v240, 10, 12, 1 / 240);
    }
    expect(v60).toBeCloseTo(v240, 5);
  });

  it('wrapAngleRad() normalizes arbitrary angles to [-PI, PI]', () => {
    expect(wrapAngleRad(0)).toBe(0);
    expect(wrapAngleRad(Math.PI * 3)).toBeCloseTo(Math.PI, 6);
    expect(wrapAngleRad(-Math.PI * 2.5)).toBeCloseTo(-Math.PI / 2, 6);
  });

  it('maintains consistent R-99 (1080 RPM) shot counts across 60Hz, 144Hz, and 240Hz', () => {
    // 1080 RPM = 18 shots/sec. Over 2.0s expect ~36-37 shots regardless of FPS.
    const shots60 = simulateFullAutoShots(1080, 60, 2.0);
    const shots144 = simulateFullAutoShots(1080, 144, 2.0);
    const shots240 = simulateFullAutoShots(1080, 240, 2.0);

    expect(Math.abs(shots60 - shots240)).toBeLessThanOrEqual(1);
    expect(Math.abs(shots144 - shots240)).toBeLessThanOrEqual(1);
    expect(shots60).toBeGreaterThanOrEqual(35);
    expect(shots60).toBeLessThanOrEqual(38);
  });
});

describe('Three.js recursive GPU disposal', () => {
  it('disposes owned geometries and materials while skipping shared resources by default', () => {
    const group = new THREE.Group();
    const ownedGeo = new THREE.BoxGeometry(1, 1, 1);
    const ownedMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const sharedGeo = markSharedResource(new THREE.BoxGeometry(1, 1, 1));
    const sharedMat = markSharedResource(new THREE.MeshBasicMaterial({ color: 0x000000 }));

    const ownedGeoSpy = vi.spyOn(ownedGeo, 'dispose');
    const ownedMatSpy = vi.spyOn(ownedMat, 'dispose');
    const sharedGeoSpy = vi.spyOn(sharedGeo, 'dispose');
    const sharedMatSpy = vi.spyOn(sharedMat, 'dispose');

    group.add(new THREE.Mesh(ownedGeo, ownedMat));
    group.add(new THREE.Mesh(sharedGeo, sharedMat));

    disposeObject3D(group);

    expect(ownedGeoSpy).toHaveBeenCalledTimes(1);
    expect(ownedMatSpy).toHaveBeenCalledTimes(1);
    expect(sharedGeoSpy).not.toHaveBeenCalled();
    expect(sharedMatSpy).not.toHaveBeenCalled();

    disposeObject3D(group, { includeShared: true });
    expect(sharedGeoSpy).toHaveBeenCalledTimes(1);
    expect(sharedMatSpy).toHaveBeenCalledTimes(1);
  });
});
