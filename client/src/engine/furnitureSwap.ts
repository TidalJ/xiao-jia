/* ------------------------------------------------------------------ */
/* Zero-code Furniture GLB Hot-Swapper: mounts real PBR .glb models    */
/* registered in FURNITURE_MODELS onto HomeBuild items, auto-fitting   */
/* them to each piece's exact bounds while keeping taps & spots intact.*/
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import type { HomeBuild, HomeItem } from "../furnish";
import { FURNITURE_MODELS, type FurnitureAsset } from "./assetManifest";
import { loadGlb } from "./glbLoader";

function fitModelToItem(model: THREE.Group, item: HomeItem, spec: FurnitureAsset): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = `glb-${item.id}`;
  wrapper.position.set(0, spec.yOffset ?? 0, 0);
  wrapper.rotation.y = THREE.MathUtils.degToRad(spec.yawDeg ?? 0);

  const srcBox = new THREE.Box3().setFromObject(model);
  const srcSize = srcBox.getSize(new THREE.Vector3());
  const srcCenter = srcBox.getCenter(new THREE.Vector3());

  const dstSize = item.bounds.getSize(new THREE.Vector3());
  const dstWorldCenter = item.bounds.getCenter(new THREE.Vector3());
  item.piece.updateMatrixWorld(true);
  const localCenter = item.piece.worldToLocal(dstWorldCenter.clone());
  const localMin = item.piece.worldToLocal(new THREE.Vector3(dstWorldCenter.x, item.bounds.min.y, dstWorldCenter.z));

  const ratioX = srcSize.x > 1e-4 && dstSize.x > 1e-4 ? dstSize.x / srcSize.x : 1;
  const ratioY = srcSize.y > 1e-4 && dstSize.y > 1e-4 ? dstSize.y / srcSize.y : 1;
  const ratioZ = srcSize.z > 1e-4 && dstSize.z > 1e-4 ? dstSize.z / srcSize.z : 1;
  const s = Math.min(ratioX, ratioY, ratioZ) * (spec.scale ?? 1);

  model.scale.setScalar(s);
  model.position.set(
    localCenter.x - srcCenter.x * s,
    localMin.y - srcBox.min.y * s,
    localCenter.z - srcCenter.z * s,
  );
  model.traverse((obj) => { obj.raycast = () => undefined; });
  wrapper.add(model);
  return wrapper;
}

/** Lazily loads and mounts any GLB furniture registered in FURNITURE_MODELS. */
export function applyFurnitureManifest(
  home: HomeBuild,
  maxAnisotropy = 4,
  onMounted?: (group: THREE.Group) => void,
): void {
  const entries = Object.entries(FURNITURE_MODELS);
  if (!entries.length) return;
  for (const [id, spec] of entries) {
    if (!spec) continue;
    const item = home.items[id];
    if (!item) continue;
    void loadGlb(spec.url, { maxAnisotropy })
      .then((model) => {
        item.piece.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) m.visible = false;
        });
        const mounted = fitModelToItem(model, item, spec);
        item.piece.add(mounted);
        item.piece.updateMatrixWorld(true);
        onMounted?.(mounted);
      })
      .catch((err: unknown) => console.warn("furnitureSwap", id, err));
  }
}
