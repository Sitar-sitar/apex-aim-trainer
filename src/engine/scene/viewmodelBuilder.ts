import * as THREE from 'three';
import type { WeaponDefinition } from '../../types/game';
import { disposeObject3D } from '../core/disposal';

export function isAkimboWeapon(weapon: WeaponDefinition): boolean {
  return weapon.id.includes('akimbo') || weapon.id === 'mozambique_shotgun';
}

export function isHeatWeapon(weapon: WeaponDefinition): boolean {
  return weapon.id === 'lstar_lmg';
}

/**
 * Rebuild the first-person weapon viewmodel into `viewmodelGroup`,
 * reliably disposing all previous geometries and materials to prevent VRAM leaks.
 */
export function buildWeaponViewmodel(
  viewmodelGroup: THREE.Group,
  weapon: WeaponDefinition
): void {
  if (viewmodelGroup.children.length > 0) {
    disposeObject3D(viewmodelGroup);
    viewmodelGroup.clear();
  }

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e2532,
    roughness: 0.45,
    metalness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(weapon.accentColor),
    emissive: new THREE.Color(weapon.accentColor),
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.85,
  });

  const isAkimbo = isAkimboWeapon(weapon);

  if (weapon.id === 'bocek_marksman') {
    const riser = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.16, 0.03),
      bodyMat
    );
    const limbGeo = new THREE.BoxGeometry(0.014, 0.14, 0.022);
    const upperLimb = new THREE.Mesh(limbGeo, barrelMat);
    upperLimb.position.set(0, 0.13, 0.035);
    upperLimb.rotation.x = 0.42;
    const lowerLimb = new THREE.Mesh(limbGeo, barrelMat);
    lowerLimb.position.set(0, -0.13, 0.035);
    lowerLimb.rotation.x = -0.42;
    const camGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12);
    const upperCam = new THREE.Mesh(camGeo, accentMat);
    upperCam.rotation.z = Math.PI / 2;
    upperCam.position.set(0, 0.19, 0.065);
    const lowerCam = new THREE.Mesh(camGeo, accentMat);
    lowerCam.rotation.z = Math.PI / 2;
    lowerCam.position.set(0, -0.19, 0.065);
    const arrow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0035, 0.0035, 0.42, 8),
      accentMat
    );
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(-0.016, -0.01, -0.15);
    const sightRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.016, 0.0022, 8, 20),
      accentMat
    );
    sightRing.position.set(-0.018, 0.025, -0.02);
    viewmodelGroup.add(
      riser,
      upperLimb,
      lowerLimb,
      upperCam,
      lowerCam,
      arrow,
      sightRing
    );
  } else if (weapon.archetype === 'smg') {
    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.085, 0.38),
      bodyMat
    );
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.22, 10),
      barrelMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.012, -0.26);
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.018, 0.28),
      accentMat
    );
    rail.position.set(0, 0.048, -0.02);
    const mag = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.14, 0.042),
      barrelMat
    );
    mag.position.set(0, -0.09, -0.06);
    mag.rotation.x = 0.18;
    viewmodelGroup.add(receiver, barrel, rail, mag);
  } else if (weapon.archetype === 'ar') {
    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.088, 0.48),
      bodyMat
    );
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.015, 0.32, 10),
      barrelMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.015, -0.34);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.016, 0.34),
      accentMat
    );
    stripe.position.set(0, 0.025, -0.04);
    const sightFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.034, 0.05),
      barrelMat
    );
    sightFrame.position.set(0, 0.062, 0.02);
    viewmodelGroup.add(receiver, barrel, stripe, sightFrame);
  } else if (weapon.archetype === 'lmg') {
    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.105, 0.52),
      bodyMat
    );
    const shroud = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.058, 0.32),
      barrelMat
    );
    shroud.position.set(0, 0.015, -0.36);
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.02, 0.42, 10),
      barrelMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.015, -0.44);
    const ammoBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.115, 0.14),
      barrelMat
    );
    ammoBox.position.set(-0.02, -0.085, -0.06);
    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.078, 0.018, 0.42),
      accentMat
    );
    topRail.position.set(0, 0.058, -0.04);
    viewmodelGroup.add(receiver, shroud, barrel, ammoBox, topRail);
  } else if (weapon.archetype === 'marksman') {
    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.058, 0.082, 0.52),
      bodyMat
    );
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.014, 0.44, 10),
      barrelMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.016, -0.42);
    const opticTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.022, 0.16, 12),
      barrelMat
    );
    opticTube.rotation.x = Math.PI / 2;
    opticTube.position.set(0, 0.068, -0.02);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.062, 0.014, 0.36),
      accentMat
    );
    stripe.position.set(0, 0.02, -0.08);
    viewmodelGroup.add(receiver, barrel, opticTube, stripe);
  } else if (weapon.archetype === 'sniper') {
    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.064, 0.09, 0.56),
      bodyMat
    );
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.017, 0.58, 10),
      barrelMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.018, -0.52);
    const muzzleBrake = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.036, 0.07),
      accentMat
    );
    muzzleBrake.position.set(0, 0.018, -0.82);
    const scopeTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.024, 0.24, 12),
      barrelMat
    );
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.082, -0.05);
    const scopeAccent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.024, 12),
      accentMat
    );
    scopeAccent.rotation.x = Math.PI / 2;
    scopeAccent.position.set(0, 0.082, -0.16);
    viewmodelGroup.add(
      receiver,
      barrel,
      muzzleBrake,
      scopeTube,
      scopeAccent
    );
  } else if (weapon.archetype === 'pistol') {
    const slideGeo = new THREE.BoxGeometry(0.056, 0.075, 0.32);
    const cylGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.08, 12);
    const sightGeo = new THREE.BoxGeometry(0.02, 0.022, 0.24);
    const buildOnePistol = () => {
      const g = new THREE.Group();
      const slide = new THREE.Mesh(slideGeo, bodyMat);
      const cyl = new THREE.Mesh(cylGeo, barrelMat);
      cyl.rotation.x = Math.PI / 2;
      cyl.position.set(0, -0.01, -0.04);
      const sight = new THREE.Mesh(sightGeo, accentMat);
      sight.position.set(0, 0.045, -0.02);
      g.add(slide, cyl, sight);
      return g;
    };
    const rightGun = buildOnePistol();
    viewmodelGroup.add(rightGun);
    if (isAkimbo) {
      const leftGun = buildOnePistol();
      leftGun.position.set(-0.44, 0, 0);
      viewmodelGroup.add(leftGun);
    }
  } else {
    const frameGeo = new THREE.BoxGeometry(
      isAkimbo ? 0.062 : 0.082,
      isAkimbo ? 0.08 : 0.098,
      isAkimbo ? 0.34 : 0.46
    );
    const twinBarrelGeo = new THREE.BoxGeometry(
      isAkimbo ? 0.052 : 0.068,
      0.036,
      isAkimbo ? 0.2 : 0.32
    );
    const energySideGeo = new THREE.BoxGeometry(
      isAkimbo ? 0.068 : 0.088,
      0.018,
      isAkimbo ? 0.22 : 0.32
    );
    const buildOneShotgun = () => {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(frameGeo, bodyMat);
      const twinBarrel = new THREE.Mesh(twinBarrelGeo, barrelMat);
      twinBarrel.position.set(0, 0.022, isAkimbo ? -0.22 : -0.32);
      const energySide = new THREE.Mesh(energySideGeo, accentMat);
      energySide.position.set(0, 0.01, -0.06);
      g.add(frame, twinBarrel, energySide);
      return g;
    };
    const rightSg = buildOneShotgun();
    viewmodelGroup.add(rightSg);
    if (isAkimbo) {
      const leftSg = buildOneShotgun();
      leftSg.position.set(-0.44, 0, 0);
      viewmodelGroup.add(leftSg);
    }
  }

  viewmodelGroup.position.set(0.24, -0.22, -0.45);
}
