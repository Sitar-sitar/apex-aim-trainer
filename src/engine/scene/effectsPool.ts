import * as THREE from 'three';
import { markSharedResource } from '../core/disposal';

interface PooledTracer {
  line: THREE.Line;
  positions: Float32Array;
  mat: THREE.LineBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
}

export interface PooledEnemyProjectile {
  mesh: THREE.Mesh;
  active: boolean;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  life: number;
  sourcePos: THREE.Vector3;
}

const MAX_TRACERS = 48;
const MAX_WALL_DECALS = 140;
const MAX_ENEMY_PROJECTILES = 48;

/**
 * Fixed-capacity GPU object pools for tracers, wall decals, and enemy projectiles.
 * Eliminates per-shot BufferGeometry / Material allocations during gameplay.
 */
export class EffectsPool {
  private scene: THREE.Scene;

  private tracers: PooledTracer[] = [];
  private nextTracerCursor = 0;

  private decalGeo: THREE.CircleGeometry;
  private decalMatRaw: THREE.MeshBasicMaterial;
  private decalMatSmooth: THREE.MeshBasicMaterial;
  private wallDecals: THREE.Mesh[] = [];
  private nextDecalCursor = 0;

  private enemyBoltGeo: THREE.CylinderGeometry;
  private enemyBoltMat: THREE.MeshBasicMaterial;
  private enemyProjectiles: PooledEnemyProjectile[] = [];
  private nextProjectileCursor = 0;

  private _tmpLookTarget = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Pre-allocate tracer pool
    for (let i = 0; i < MAX_TRACERS; i++) {
      const positions = new Float32Array(6);
      const geo = markSharedResource(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = markSharedResource(
        new THREE.LineBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.72,
        })
      );
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.scene.add(line);
      this.tracers.push({
        line,
        positions,
        mat,
        active: false,
        life: 0,
        maxLife: 0.055,
      });
    }

    // Shared decal resources + pre-allocated ring buffer
    this.decalGeo = markSharedResource(new THREE.CircleGeometry(0.055, 10));
    this.decalMatRaw = markSharedResource(
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    this.decalMatSmooth = markSharedResource(
      new THREE.MeshBasicMaterial({ color: 0x00f5d4 })
    );
    for (let i = 0; i < MAX_WALL_DECALS; i++) {
      const mesh = new THREE.Mesh(this.decalGeo, this.decalMatRaw);
      mesh.rotation.y = Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.wallDecals.push(mesh);
    }

    // Shared enemy bolt resources + pre-allocated pool
    this.enemyBoltGeo = markSharedResource(
      new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6)
    );
    this.enemyBoltGeo.rotateX(Math.PI / 2);
    this.enemyBoltMat = markSharedResource(
      new THREE.MeshBasicMaterial({ color: 0xff4d4d })
    );
    for (let i = 0; i < MAX_ENEMY_PROJECTILES; i++) {
      const mesh = new THREE.Mesh(this.enemyBoltGeo, this.enemyBoltMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.enemyProjectiles.push({
        mesh,
        active: false,
        pos: new THREE.Vector3(),
        prevPos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        damage: 12,
        life: 0,
        sourcePos: new THREE.Vector3(),
      });
    }
  }

  public spawnTracer(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex: number
  ): void {
    let slot = this.tracers.find((t) => !t.active);
    if (!slot) {
      slot = this.tracers[this.nextTracerCursor];
      this.nextTracerCursor = (this.nextTracerCursor + 1) % MAX_TRACERS;
    }
    slot.positions[0] = start.x;
    slot.positions[1] = start.y;
    slot.positions[2] = start.z;
    slot.positions[3] = end.x;
    slot.positions[4] = end.y;
    slot.positions[5] = end.z;
    const posAttr = slot.line.geometry.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.72;
    slot.life = 0.055;
    slot.maxLife = 0.055;
    slot.active = true;
    slot.line.visible = true;
  }

  public updateTracers(dt: number): boolean {
    let anyActive = false;
    for (const tr of this.tracers) {
      if (!tr.active) continue;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.active = false;
        tr.line.visible = false;
      } else {
        tr.mat.opacity = (tr.life / tr.maxLife) * 0.72;
        anyActive = true;
      }
    }
    return anyActive;
  }

  public clearTracers(): void {
    for (const tr of this.tracers) {
      tr.active = false;
      tr.life = 0;
      tr.line.visible = false;
    }
  }

  public placeWallDecal(point: THREE.Vector3, wasSmoothed: boolean): void {
    const mesh = this.wallDecals[this.nextDecalCursor];
    this.nextDecalCursor = (this.nextDecalCursor + 1) % MAX_WALL_DECALS;
    mesh.material = wasSmoothed ? this.decalMatSmooth : this.decalMatRaw;
    mesh.position.set(point.x + 0.015, point.y, point.z);
    mesh.visible = true;
  }

  public clearWallDecals(): void {
    for (const mesh of this.wallDecals) {
      mesh.visible = false;
    }
    this.nextDecalCursor = 0;
  }

  public spawnEnemyProjectile(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    speed: number,
    damage: number,
    sourcePos: THREE.Vector3
  ): void {
    let slot = this.enemyProjectiles.find((p) => !p.active);
    if (!slot) {
      slot = this.enemyProjectiles[this.nextProjectileCursor];
      this.nextProjectileCursor =
        (this.nextProjectileCursor + 1) % MAX_ENEMY_PROJECTILES;
    }
    slot.active = true;
    slot.pos.copy(origin);
    slot.prevPos.copy(origin);
    slot.vel.copy(dir).multiplyScalar(speed);
    slot.damage = damage;
    slot.life = 1.8;
    slot.sourcePos.copy(sourcePos);

    slot.mesh.position.copy(origin);
    this._tmpLookTarget.copy(origin).add(dir);
    slot.mesh.lookAt(this._tmpLookTarget);
    slot.mesh.visible = true;
  }

  public getEnemyProjectiles(): PooledEnemyProjectile[] {
    return this.enemyProjectiles;
  }

  public deactivateProjectile(p: PooledEnemyProjectile): void {
    p.active = false;
    p.life = 0;
    p.mesh.visible = false;
  }

  public clearEnemyProjectiles(): void {
    for (const p of this.enemyProjectiles) {
      p.active = false;
      p.life = 0;
      p.mesh.visible = false;
    }
  }

  public dispose(): void {
    for (const tr of this.tracers) {
      this.scene.remove(tr.line);
      tr.line.geometry.dispose();
      tr.mat.dispose();
    }
    this.tracers = [];

    for (const mesh of this.wallDecals) {
      this.scene.remove(mesh);
    }
    this.wallDecals = [];
    this.decalGeo.dispose();
    this.decalMatRaw.dispose();
    this.decalMatSmooth.dispose();

    for (const p of this.enemyProjectiles) {
      this.scene.remove(p.mesh);
    }
    this.enemyProjectiles = [];
    this.enemyBoltGeo.dispose();
    this.enemyBoltMat.dispose();
  }
}
