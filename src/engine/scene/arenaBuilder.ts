import * as THREE from 'three';
import type { ModeId } from '../../types/game';

export interface WorldBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  climbable: boolean;
  wallBounceable: boolean;
}

export interface ArenaBuildResult {
  worldBoxes: WorldBox[];
  boxMeshes: THREE.Mesh[];
  recoilWallMesh: THREE.Mesh | null;
  liftBeamMesh: THREE.Mesh | null;
}

export function buildArenaScene(
  scene: THREE.Scene,
  modeId: ModeId
): ArenaBuildResult {
  const worldBoxes: WorldBox[] = [];
  const boxMeshes: THREE.Mesh[] = [];
  let recoilWallMesh: THREE.Mesh | null = null;
  let liftBeamMesh: THREE.Mesh | null = null;

  const addClimbableBox = (
    id: string,
    cx: number,
    cz: number,
    width: number,
    height: number,
    depth: number,
    trimHex: number,
    climbable = true,
    wallBounceable = true
  ) => {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: climbable ? 0x1e293b : 0x162032,
      roughness: 0.78,
      metalness: 0.22,
    });
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      bodyMat
    );
    mesh.position.set(cx, height / 2, cz);
    mesh.userData = { isWorldBox: true, boxId: id };
    scene.add(mesh);
    boxMeshes.push(mesh);

    const topPad = new THREE.Mesh(
      new THREE.PlaneGeometry(width - 0.14, depth - 0.14),
      new THREE.MeshBasicMaterial({
        color: trimHex,
        transparent: true,
        opacity: climbable ? 0.12 : 0.06,
      })
    );
    topPad.rotation.x = -Math.PI / 2;
    topPad.position.set(cx, height + 0.012, cz);
    scene.add(topPad);

    const trimMat = new THREE.MeshBasicMaterial({
      color: trimHex,
      transparent: true,
      opacity: climbable ? 0.9 : 0.55,
    });
    const t = 0.075;
    const edgeY = height + 0.016;
    const north = new THREE.Mesh(new THREE.PlaneGeometry(width, t), trimMat);
    north.rotation.x = -Math.PI / 2;
    north.position.set(cx, edgeY, cz - depth / 2 + t / 2);
    const south = new THREE.Mesh(new THREE.PlaneGeometry(width, t), trimMat);
    south.rotation.x = -Math.PI / 2;
    south.position.set(cx, edgeY, cz + depth / 2 - t / 2);
    const west = new THREE.Mesh(new THREE.PlaneGeometry(t, depth), trimMat);
    west.rotation.x = -Math.PI / 2;
    west.position.set(cx - width / 2 + t / 2, edgeY, cz);
    const east = new THREE.Mesh(new THREE.PlaneGeometry(t, depth), trimMat);
    east.rotation.x = -Math.PI / 2;
    east.position.set(cx + width / 2 - t / 2, edgeY, cz);
    scene.add(north, south, west, east);

    if (wallBounceable && height >= 2.6) {
      const wbBand = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.02, 0.1, depth + 0.02),
        new THREE.MeshBasicMaterial({
          color: trimHex,
          transparent: true,
          opacity: 0.75,
        })
      );
      wbBand.position.set(cx, Math.min(1.65, height - 0.35), cz);
      scene.add(wbBand);
    }

    worldBoxes.push({
      id,
      minX: cx - width / 2,
      maxX: cx + width / 2,
      minZ: cz - depth / 2,
      maxZ: cz + depth / 2,
      topY: height,
      climbable,
      wallBounceable,
    });
  };

  const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x161b26, 0.95);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
  keyLight.position.set(12, 24, 14);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
  rimLight.position.set(-16, 12, -24);
  scene.add(rimLight);

  const floorGeo = new THREE.PlaneGeometry(76, 92);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x131924,
    roughness: 0.88,
    metalness: 0.12,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const grid = new THREE.GridHelper(76, 38, 0x2a3b52, 0x1b2434);
  grid.position.y = 0.01;
  scene.add(grid);

  const distMarkers = [
    { z: -3, color: 0xf43f5e },
    { z: -8, color: 0x38bdf8 },
    { z: -18, color: 0x00f5d4 },
    { z: -28, color: 0xa855f7 },
  ];
  for (const m of distMarkers) {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 0.12),
      new THREE.MeshBasicMaterial({
        color: m.color,
        transparent: true,
        opacity: 0.45,
      })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.02, m.z);
    scene.add(strip);
  }

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x18202e,
    roughness: 0.92,
    metalness: 0.08,
  });

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(56, 16, 1), wallMat);
  backWall.position.set(0, 8, -36);
  scene.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(1, 14, 56), wallMat);
  leftWall.position.set(-22, 7, -10);
  scene.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(1, 14, 56), wallMat);
  rightWall.position.set(22, 7, -10);
  scene.add(rightWall);

  const accentBar = new THREE.Mesh(
    new THREE.PlaneGeometry(54, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x26354a })
  );
  accentBar.position.set(0, 1.7, -35.4);
  scene.add(accentBar);

  const upperAccent = new THREE.Mesh(
    new THREE.PlaneGeometry(54, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x1e2c40 })
  );
  upperAccent.position.set(0, 5.2, -35.4);
  scene.add(upperAccent);

  if (modeId !== 'movement_gym') {
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.75,
      metalness: 0.2,
    });
    const pillarGeo = new THREE.BoxGeometry(1.1, 1.25, 1.1);
    [-11.8, 11.8].forEach((px) => {
      const box = new THREE.Mesh(pillarGeo, pillarMat);
      box.position.set(px, 0.625, 5.2);
      scene.add(box);
    });

    const boxEdgeMat = new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      transparent: true,
      opacity: 0.35,
    });
    const frontEdge = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 0.08),
      boxEdgeMat
    );
    frontEdge.rotation.x = -Math.PI / 2;
    frontEdge.position.set(0, 0.025, -1.5);
    scene.add(frontEdge);
  }

  if (modeId === 'movement_gym') {
    addClimbableBox('sg_low', -5.0, 4.5, 3.0, 1.1, 2.4, 0x00f5d4, true);
    addClimbableBox('sg_mid', 0.0, 4.5, 3.0, 1.55, 2.4, 0xf59e0b, true);
    addClimbableBox('sg_high', 5.0, 4.5, 3.0, 2.15, 2.4, 0xf43f5e, true);

    [
      { z: -1.7, color: 0x00f5d4 },
      { z: -6.7, color: 0xf59e0b },
      { z: -11.7, color: 0xf43f5e },
    ].forEach((m) => {
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(15.0, 0.14),
        new THREE.MeshBasicMaterial({
          color: m.color,
          transparent: true,
          opacity: 0.55,
        })
      );
      line.rotation.x = -Math.PI / 2;
      line.position.set(0, 0.028, m.z);
      scene.add(line);
    });

    addClimbableBox('gap_step', -13.0, 7.6, 2.6, 0.85, 1.8, 0x38bdf8, true);
    addClimbableBox('gap_takeoff', -13.0, 4.2, 4.0, 1.5, 1.6, 0x00f5d4, true);
    addClimbableBox('gap_landing', -13.0, -2.8, 4.5, 1.45, 3.6, 0x22c55e, true);

    const gapCaution = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 4.3),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      })
    );
    gapCaution.rotation.x = -Math.PI / 2;
    gapCaution.position.set(-13.0, 0.03, 1.2);
    scene.add(gapCaution);

    addClimbableBox('ts_launch', 12.0, 6.8, 2.8, 1.45, 2.2, 0x00f5d4, true);
    addClimbableBox('ts_pillar_1', 12.0, 1.0, 2.0, 3.6, 2.0, 0xa855f7, true, true);
    addClimbableBox('ts_pillar_2', 12.0, -6.0, 2.0, 3.6, 2.0, 0xa855f7, true, true);

    addClimbableBox('wb_wall_right', 17.2, 1.5, 0.8, 3.6, 8.0, 0xc084fc, true, true);
    addClimbableBox('wb_wall_left', -17.8, 2.0, 0.8, 3.6, 7.5, 0xc084fc, true, true);
    addClimbableBox('wb_wall_back', 11.5, -12.0, 6.0, 3.4, 0.8, 0xc084fc, true, true);

    addClimbableBox('climb_deck_mid', -13.0, -10.2, 5.0, 3.4, 3.0, 0x38bdf8, true, true);
    addClimbableBox('climb_deck_high', -13.0, -13.2, 5.0, 4.4, 3.0, 0x22d3ee, true, true);

    addClimbableBox('chain_left', -4.5, -8.5, 2.8, 1.25, 2.2, 0x38bdf8, true);
    addClimbableBox('chain_mid', 0.5, -12.2, 2.8, 1.55, 2.2, 0xf59e0b, true);
    addClimbableBox('chain_right', 5.5, -8.5, 2.8, 1.25, 2.2, 0x38bdf8, true);
  }

  if (modeId === 'firing_range') {
    addClimbableBox('fr_sg_crate', 7.4, 4.6, 2.2, 1.25, 2.0, 0xf59e0b, true);
    addClimbableBox('fr_wb_wall', 9.8, 1.2, 0.8, 3.4, 4.6, 0xc084fc, true, true);

    const rwGeo = new THREE.BoxGeometry(0.4, 5.6, 8.5);
    const rwMat = new THREE.MeshStandardMaterial({
      color: 0x222c3c,
      roughness: 0.85,
      metalness: 0.1,
    });
    const rw = new THREE.Mesh(rwGeo, rwMat);
    rw.position.set(-12.5, 2.8, -5.5);
    rw.userData = { isRecoilWall: true };
    scene.add(rw);
    recoilWallMesh = rw;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.38, 24),
      new THREE.MeshBasicMaterial({
        color: 0x00f5d4,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.y = Math.PI / 2;
    ring.position.set(-12.28, 1.85, -5.5);
    scene.add(ring);

    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(0.06, 12),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    dot.rotation.y = Math.PI / 2;
    dot.position.set(-12.27, 1.85, -5.5);
    scene.add(dot);
  }

  if (modeId === 'aerial_arc') {
    const padMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
    });
    const padGeo = new THREE.RingGeometry(0.65, 1.05, 24);
    [-7.5, 7.5].forEach((px) => {
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(px, 0.04, -12);
      scene.add(pad);
    });

    const liftGeo = new THREE.CylinderGeometry(1.15, 1.35, 8.2, 20, 1, true);
    const liftMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    liftBeamMesh = new THREE.Mesh(liftGeo, liftMat);
    liftBeamMesh.position.set(0, 4.1, -13);
    scene.add(liftBeamMesh);
  }

  return {
    worldBoxes,
    boxMeshes,
    recoilWallMesh,
    liftBeamMesh,
  };
}
