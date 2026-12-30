/* ------------------------------------------------------------------ */
/* Lazy PBR GLB asset loader with Meshopt decoding and in-memory       */
/* caching. Preserves Normal, Roughness, Metalness and AO textures.   */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { disposeTree } from "./dispose";

let sharedLoader: GLTFLoader | null = null;
const cache = new Map<string, Promise<GLTF>>();

function loader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    sharedLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return sharedLoader;
}

export interface LoadGlbOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
  maxAnisotropy?: number;
}

/** Loads a compressed .glb once, caches it, and returns an independent clone ready for the scene. */
export async function loadGlb(url: string, opts: LoadGlbOptions = {}): Promise<THREE.Group> {
  const { castShadow = true, receiveShadow = true, maxAnisotropy = 4 } = opts;
  let pending = cache.get(url);
  if (!pending) {
    pending = loader().loadAsync(url);
    cache.set(url, pending);
  }
  const gltf = await pending;
  const clone = gltf.scene.clone(true);
  clone.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      if (std.map) std.map.anisotropy = maxAnisotropy;
      if (std.normalMap) std.normalMap.anisotropy = maxAnisotropy;
      if (std.roughnessMap) std.roughnessMap.anisotropy = maxAnisotropy;
    }
  });
  return clone;
}

/** Evicts and disposes a cached GLB template when no longer needed. */
export async function evictGlb(url: string): Promise<void> {
  const pending = cache.get(url);
  if (!pending) return;
  cache.delete(url);
  try {
    const gltf = await pending;
    disposeTree(gltf.scene);
  } catch {
    // Ignore failed loads on eviction.
  }
}
