import * as THREE from 'three';
import { ARMOR_TIERS } from '../../data/modes';
import type { ArmorTier, DummyFireMode } from '../../types/game';
import { disposeObject3D, markSharedResource } from '../core/disposal';

export type TargetBehavior =
  | 'close_strafe'
  | 'mid_tracking'
  | 'flick_switch'
  | 'aerial_arc'
  | 'combat_shooter'
  | 'static';

export interface TargetEntity {
  id: number;
  behavior: TargetBehavior;
  group: THREE.Group;
  bodyRoot: THREE.Group;
  headMesh: THREE.Mesh;
  armorMeshes: THREE.Mesh[];
  armorMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
  hpBarGroup: THREE.Group;
  shieldFill: THREE.Mesh;
  healthFill: THREE.Mesh;
  weaponGroup: THREE.Group;
  muzzleMesh: THREE.Mesh;
  muzzleMat: THREE.MeshBasicMaterial;
  shield: number;
  maxShield: number;
  health: number;
  maxHealth: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  baseZ: number;
  anchorX: number;
  strafeDir: number;
  zWeaveDir: number;
  strafeSpeed: number;
  dirTimer: number;
  microStrafeCount: number;
  crouchTimer: number;
  isCrouching: boolean;
  crouchAmount: number;
  hitFlash: number;
  firstHitTimeMs: number | null;
  reloadedDuringKill: boolean;
  aerialPhase: 'pad' | 'lift';
  aerialTimer: number;
  liftHoverTimer: number;
  canShoot: boolean;
  fireState: 'cooldown' | 'windup' | 'burst';
  fireTimer: number;
  burstShotsLeft: number;
  shotIntervalTimer: number;
  muzzleFlash: number;
  aimPos: THREE.Vector3;
}

/**
 * Shared target geometries and static materials owned by one AimEngine instance.
 * Eliminates per-target geometry duplication and ensures clean GPU disposal.
 */
export class TargetAssetPool {
  public readonly legGeo = markSharedResource(
    new THREE.CylinderGeometry(0.11, 0.095, 0.82, 10)
  );
  public readonly torsoGeo = markSharedResource(
    new THREE.BoxGeometry(0.52, 0.68, 0.28)
  );
  public readonly chestPlateGeo = markSharedResource(
    new THREE.BoxGeometry(0.56, 0.44, 0.32)
  );
  public readonly armGeo = markSharedResource(
    new THREE.BoxGeometry(0.15, 0.58, 0.16)
  );
  public readonly headGeo = markSharedResource(
    new THREE.SphereGeometry(0.185, 16, 14)
  );
  public readonly gunReceiverGeo = markSharedResource(
    new THREE.BoxGeometry(0.08, 0.11, 0.56)
  );
  public readonly gunBarrelGeo = markSharedResource(
    new THREE.CylinderGeometry(0.018, 0.02, 0.24, 8)
  );
  public readonly gunRailGeo = markSharedResource(
    new THREE.BoxGeometry(0.09, 0.028, 0.42)
  );
  public readonly muzzleGeo = markSharedResource(
    new THREE.SphereGeometry(0.075, 10, 8)
  );
  public readonly barBgGeo = markSharedResource(
    new THREE.PlaneGeometry(0.92, 0.14)
  );
  public readonly shieldFillGeo = markSharedResource(
    new THREE.PlaneGeometry(0.86, 0.05)
  );
  public readonly healthFillGeo = markSharedResource(
    new THREE.PlaneGeometry(0.86, 0.045)
  );

  public readonly gunBodyMat = markSharedResource(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.45,
      metalness: 0.72,
    })
  );
  public readonly gunRailMat = markSharedResource(
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    })
  );
  public readonly barBgMat = markSharedResource(
    new THREE.MeshBasicMaterial({ color: 0x090d14, side: THREE.DoubleSide })
  );
  public readonly healthFillMat = markSharedResource(
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
  );

  public createTargetEntity(params: {
    id: number;
    behavior: TargetBehavior;
    x: number;
    z: number;
    armorTier: ArmorTier;
    dummyFireMode: DummyFireMode;
    canShoot: boolean;
    playerPos: THREE.Vector3;
  }): TargetEntity {
    const { id, behavior, x, z, armorTier, dummyFireMode, canShoot, playerPos } =
      params;
    const armorCfg = ARMOR_TIERS[armorTier];
    const isCrimson =
      behavior === 'combat_shooter' || (canShoot && dummyFireMode !== 'off');

    const group = new THREE.Group();
    const bodyRoot = new THREE.Group();
    group.add(bodyRoot);

    // Per-target mutable materials (disposed when target is cleared)
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x263144,
      roughness: 0.55,
      metalness: 0.35,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: armorCfg.threeColor,
      emissive: armorCfg.threeColor,
      emissiveIntensity: 0.28,
      roughness: 0.35,
      metalness: 0.45,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: isCrimson ? 0xf43f5e : 0xfef08a,
      emissive: isCrimson ? 0xe11d48 : 0xfacc15,
      emissiveIntensity: isCrimson ? 0.95 : 0.8,
      roughness: 0.2,
    });

    const armorMeshes: THREE.Mesh[] = [];

    const leftLeg = new THREE.Mesh(this.legGeo, coreMat);
    leftLeg.position.set(-0.15, 0.41, 0);
    leftLeg.userData = { targetId: id, isHead: false };
    const rightLeg = new THREE.Mesh(this.legGeo, coreMat);
    rightLeg.position.set(0.15, 0.41, 0);
    rightLeg.userData = { targetId: id, isHead: false };

    const torso = new THREE.Mesh(this.torsoGeo, coreMat);
    torso.position.set(0, 1.15, 0);
    torso.userData = { targetId: id, isHead: false };

    const chestPlate = new THREE.Mesh(this.chestPlateGeo, armorMat);
    chestPlate.position.set(0, 1.22, 0);
    chestPlate.userData = { targetId: id, isHead: false };
    armorMeshes.push(chestPlate);

    const leftArm = new THREE.Mesh(this.armGeo, armorMat);
    leftArm.position.set(-0.37, 1.16, 0);
    leftArm.userData = { targetId: id, isHead: false };
    const rightArm = new THREE.Mesh(this.armGeo, armorMat);
    rightArm.position.set(0.37, 1.16, 0);
    rightArm.userData = { targetId: id, isHead: false };
    armorMeshes.push(leftArm, rightArm);

    const headMesh = new THREE.Mesh(this.headGeo, visorMat);
    headMesh.position.set(0, 1.68, 0);
    headMesh.userData = { targetId: id, isHead: true };

    const weaponGroup = new THREE.Group();
    const receiver = new THREE.Mesh(this.gunReceiverGeo, this.gunBodyMat);
    receiver.position.set(0.3, 1.18, 0.3);
    const barrel = new THREE.Mesh(this.gunBarrelGeo, this.gunBodyMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0.3, 1.19, 0.64);
    const rail = new THREE.Mesh(this.gunRailGeo, this.gunRailMat);
    rail.position.set(0.3, 1.24, 0.3);
    const muzzleMat = new THREE.MeshBasicMaterial({ color: 0xff6b4a });
    const muzzleMesh = new THREE.Mesh(this.muzzleGeo, muzzleMat);
    muzzleMesh.position.set(0.3, 1.19, 0.78);
    muzzleMesh.visible = false;
    weaponGroup.add(receiver, barrel, rail, muzzleMesh);
    weaponGroup.visible = canShoot;

    bodyRoot.add(
      leftLeg,
      rightLeg,
      torso,
      chestPlate,
      leftArm,
      rightArm,
      headMesh,
      weaponGroup
    );

    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.set(0, 2.15, 0);

    const barBg = new THREE.Mesh(this.barBgGeo, this.barBgMat);
    const shieldFillMat = new THREE.MeshBasicMaterial({
      color: armorCfg.threeColor,
      side: THREE.DoubleSide,
    });
    const shieldFill = new THREE.Mesh(this.shieldFillGeo, shieldFillMat);
    shieldFill.position.set(0, 0.032, 0.004);

    const healthFill = new THREE.Mesh(this.healthFillGeo, this.healthFillMat);
    healthFill.position.set(0, -0.028, 0.004);

    hpBarGroup.add(barBg, shieldFill, healthFill);
    group.add(hpBarGroup);
    group.position.set(x, 0, z);

    return {
      id,
      behavior,
      group,
      bodyRoot,
      headMesh,
      armorMeshes,
      armorMat,
      coreMat,
      visorMat,
      hpBarGroup,
      shieldFill,
      healthFill,
      weaponGroup,
      muzzleMesh,
      muzzleMat,
      shield: armorCfg.shieldHp,
      maxShield: armorCfg.shieldHp,
      health: armorCfg.healthHp,
      maxHealth: armorCfg.healthHp,
      pos: new THREE.Vector3(x, 0, z),
      vel: new THREE.Vector3(),
      baseZ: z,
      anchorX: x,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      zWeaveDir: Math.random() < 0.5 ? -1 : 1,
      strafeSpeed:
        behavior === 'close_strafe'
          ? 4.6
          : behavior === 'combat_shooter'
            ? 4.4
            : behavior === 'mid_tracking'
              ? 5.2
              : behavior === 'flick_switch'
                ? 2.8
                : 0,
      dirTimer: 0.45 + Math.random() * 0.65,
      microStrafeCount: 0,
      crouchTimer: 0.7 + Math.random() * 1.1,
      isCrouching: false,
      crouchAmount: 0,
      hitFlash: 0,
      firstHitTimeMs: null,
      reloadedDuringKill: false,
      aerialPhase: 'pad',
      aerialTimer: 0.4,
      liftHoverTimer: 0,
      canShoot,
      fireState: 'cooldown',
      fireTimer: 1.1 + Math.random() * 0.9,
      burstShotsLeft: 0,
      shotIntervalTimer: 0,
      muzzleFlash: 0,
      aimPos: playerPos.clone(),
    };
  }

  public disposeTargetEntity(entity: TargetEntity): void {
    disposeObject3D(entity.group);
  }

  public dispose(): void {
    this.legGeo.dispose();
    this.torsoGeo.dispose();
    this.chestPlateGeo.dispose();
    this.armGeo.dispose();
    this.headGeo.dispose();
    this.gunReceiverGeo.dispose();
    this.gunBarrelGeo.dispose();
    this.gunRailGeo.dispose();
    this.muzzleGeo.dispose();
    this.barBgGeo.dispose();
    this.shieldFillGeo.dispose();
    this.healthFillGeo.dispose();

    this.gunBodyMat.dispose();
    this.gunRailMat.dispose();
    this.barBgMat.dispose();
    this.healthFillMat.dispose();
  }
}
