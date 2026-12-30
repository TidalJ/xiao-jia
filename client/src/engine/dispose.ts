/* ------------------------------------------------------------------ */
/* Safe GPU resource disposal for dynamically swapped 3D places and    */
/* props, preventing mobile WebGL OOM after visiting many locations.   */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

const TEXTURE_SLOTS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "aoMap",
  "emissiveMap",
  "alphaMap",
  "bumpMap",
] as const;

/** Disposes geometries, materials, and non-shared textures under `root`. */
export function disposeTree(
  root: THREE.Object3D,
  keepMaterials?: ReadonlySet<THREE.Material>,
  keepTextures?: ReadonlySet<THREE.Texture>,
): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geos.add(mesh.geometry);
    if (!mesh.material) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of list) {
      if (keepMaterials?.has(mat)) continue;
      mats.add(mat);
      const std = mat as unknown as Record<string, unknown>;
      for (const slot of TEXTURE_SLOTS) {
        const tex = std[slot];
        if (tex && (tex as THREE.Texture).isTexture && !keepTextures?.has(tex as THREE.Texture)) {
          texs.add(tex as THREE.Texture);
        }
      }
    }
  });

  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
  for (const t of texs) t.dispose();
}
