/* ------------------------------------------------------------------ */
/* Runtime PBR Micro-Surface Upgrade for Existing Procedural Furniture: */
/* attaches woven bouclé fabric normal/roughness maps and warm wood    */
/* grain normal maps onto home furniture materials so sofas, beds,     */
/* rugs, and cabinets catch sunlight & lamplight realistically even    */
/* before custom Colab .glb assets are swapped in.                     */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import type { HomeBuild } from "../furnish";
import { pbrMaps } from "./pbrMaps";

let fabricNorm: THREE.DataTexture | null = null;
let fabricRough: THREE.DataTexture | null = null;

function getFabricMaps(): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  if (fabricNorm && fabricRough) return { normalMap: fabricNorm, roughnessMap: fabricRough };
  const size = 128;
  const norm = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const warp = Math.sin((x / size) * Math.PI * 32);
      const weft = Math.sin((y / size) * Math.PI * 32);
      const weave = warp * weft;
      const nx = Math.max(-1, Math.min(1, warp * 0.35));
      const ny = Math.max(-1, Math.min(1, weft * 0.35));
      norm[i] = Math.round((nx * 0.5 + 0.5) * 255);
      norm[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      norm[i + 2] = 240;
      norm[i + 3] = 255;
      const rv = Math.round(218 + weave * 22);
      rough[i] = rough[i + 1] = rough[i + 2] = rv;
      rough[i + 3] = 255;
    }
  }
  const make = (buf: Uint8Array) => {
    const t = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    t.needsUpdate = true;
    return t;
  };
  fabricNorm = make(norm);
  fabricRough = make(rough);
  return { normalMap: fabricNorm, roughnessMap: fabricRough };
}

const FABRIC_NAMES = /fabric|velvet|linen|rug|bed|sofa|cloth|cushion|curtain|sage|blush|rose|cream/i;
const WOOD_NAMES = /oak|walnut|wood|teak|cedar|pine|table|cabinet|shelf/i;

function enhanceMaterial(m: THREE.MeshStandardMaterial): void {
  if (m.userData.pbrUpgraded || m.normalMap || m.transparent || m.opacity < 0.99) return;
  if (m.emissiveIntensity > 0.25 || m.metalness > 0.45) return;
  const name = m.name || "";
  if (FABRIC_NAMES.test(name) || (m.roughness >= 0.82 && m.metalness === 0)) {
    const fab = getFabricMaps();
    m.normalMap = fab.normalMap;
    m.normalScale.set(0.32, 0.32);
    if (!m.roughnessMap) m.roughnessMap = fab.roughnessMap;
    m.userData.pbrUpgraded = true;
    m.needsUpdate = true;
    return;
  }
  if (WOOD_NAMES.test(name) || (m.roughness >= 0.45 && m.roughness < 0.82 && m.metalness < 0.15)) {
    const wood = pbrMaps("wood");
    m.normalMap = wood.normalMap;
    m.normalScale.set(0.24, 0.24);
    m.userData.pbrUpgraded = true;
    m.needsUpdate = true;
  }
}

/** Upgrades standard home furniture materials in-place with woven cloth & wood PBR normal maps. */
export function applyPbrFurnitureUpgrade(home: HomeBuild): void {
  const seen = new Set<THREE.Material>();
  home.group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      if (mat instanceof THREE.MeshStandardMaterial) enhanceMaterial(mat);
    }
  });
}
