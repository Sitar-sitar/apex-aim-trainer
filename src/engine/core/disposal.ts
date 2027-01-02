import * as THREE from 'three';

/**
 * Mark a geometry or material as shared so recursive scene/object disposal
 * does not prematurely free pooled or reused GPU resources.
 */
export function markSharedResource<T extends { userData: Record<string, unknown> }>(
  resource: T
): T {
  resource.userData.sharedResource = true;
  return resource;
}

function isShared(obj: { userData?: Record<string, unknown> } | null | undefined): boolean {
  return Boolean(obj?.userData?.sharedResource);
}

/**
 * Recursively dispose all non-shared BufferGeometries, Materials, and Textures
 * under a Three.js Object3D subtree.
 */
export function disposeObject3D(
  root: THREE.Object3D,
  options: { includeShared?: boolean } = {}
): void {
  const includeShared = Boolean(options.includeShared);
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();

  root.traverse((obj) => {
    const meshLike = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };

    if (
      meshLike.geometry &&
      !disposedGeometries.has(meshLike.geometry) &&
      (includeShared || !isShared(meshLike.geometry))
    ) {
      disposedGeometries.add(meshLike.geometry);
      meshLike.geometry.dispose();
    }

    if (meshLike.material) {
      const mats = Array.isArray(meshLike.material)
        ? meshLike.material
        : [meshLike.material];
      for (const mat of mats) {
        if (!mat || disposedMaterials.has(mat)) continue;
        if (!includeShared && isShared(mat)) continue;
        disposedMaterials.add(mat);
        for (const value of Object.values(mat)) {
          if (value && typeof value === 'object' && 'isTexture' in value) {
            (value as THREE.Texture).dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}
