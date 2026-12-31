/* ------------------------------------------------------------------ */
/* Studio PBR Texture & Fine-Art Gallery Manager:                     */
/* Loads AI-generated WebP studio textures (herringbone oak parquet,  */
/* hand-woven bouclé rug, bouclé sofa fabric, washed French linen,    */
/* Italian terrazzo stone, and 3 Studio Ghibli watercolor paintings), */
/* bakes tangent-space Sobel normal maps on the fly, and applies them */
/* across the 3D home with zero extra geometry in parts/.             */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import type { HomeBuild, HomeItem } from "../furnish";
import oakUrl from "../assets/studio/herringbone_oak_floor.webp.txt";
import rugUrl from "../assets/studio/woven_cream_rug.webp.txt";
import artBotanicalUrl from "../assets/studio/botanical_wall_art.webp.txt";
import artCatUrl from "../assets/studio/libie_cat_portrait.webp.txt";
import artBayUrl from "../assets/studio/sunset_bay_painting.webp.txt";
import boucleUrl from "../assets/studio/boucle_sofa_fabric.webp.txt";
import terrazzoUrl from "../assets/studio/terrazzo_marble_top.webp.txt";
import linenUrl from "../assets/studio/sage_linen_bedding.webp.txt";
import zelligeUrl from "../assets/studio/kitchen_zellige_tile.webp.txt";

export type StudioTexId =
  | "oak" | "rug" | "boucle" | "terrazzo" | "linen" | "zellige"
  | "artBotanical" | "artCat" | "artBay";

const URLS: Record<StudioTexId, string> = {
  oak: oakUrl,
  rug: rugUrl,
  boucle: boucleUrl,
  terrazzo: terrazzoUrl,
  linen: linenUrl,
  zellige: zelligeUrl,
  artBotanical: artBotanicalUrl,
  artCat: artCatUrl,
  artBay: artBayUrl,
};

interface StudioTexPair {
  map: THREE.Texture;
  normalMap: THREE.DataTexture | null;
}

const cache = new Map<StudioTexId, StudioTexPair>();

/** Generates a lightweight Sobel tangent-space normal map from a decoded image. */
function bakeSobelNormal(img: HTMLImageElement, strength = 1.6): THREE.DataTexture | null {
  if (typeof document === "undefined") return null;
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, size, size);
  const src = ctx.getImageData(0, 0, size, size).data;
  const lum = (x: number, y: number) => {
    const px = ((x + size) % size + ((y + size) % size) * size) * 4;
    return (src[px]! * 0.299 + src[px + 1]! * 0.587 + src[px + 2]! * 0.114) / 255;
  };
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (lum(x + 1, y) - lum(x - 1, y)) * strength;
      const dy = (lum(x, y + 1) - lum(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      out[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Lazily decodes a bundled WebP studio texture (and optional Sobel normal map). */
export function getStudioTexture(
  id: StudioTexId,
  repeat: [number, number] = [1, 1],
  withNormal = true,
  anisotropy = 4,
): StudioTexPair {
  const existing = cache.get(id);
  if (existing) return existing;
  const map = new THREE.Texture();
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = repeat[0] > 1 || repeat[1] > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  map.repeat.set(repeat[0], repeat[1]);
  map.anisotropy = anisotropy;
  const pair: StudioTexPair = { map, normalMap: null };
  cache.set(id, pair);
  if (typeof Image !== "undefined") {
    const img = new Image();
    img.onload = () => {
      map.image = img;
      map.needsUpdate = true;
      if (withNormal) {
        const norm = bakeSobelNormal(img, id === "boucle" || id === "rug" ? 2.1 : 1.3);
        if (norm) {
          norm.repeat.set(repeat[0], repeat[1]);
          pair.normalMap = norm;
        }
      }
    };
    img.src = URLS[id];
  }
  return pair;
}

/** Mounts 3 studio watercolor gallery paintings into the living-room wall frames. */
function mountWallArt(item: HomeItem, aniso: number): void {
  const frames: readonly [StudioTexId, number, number, number, number][] = [
    ["artBotanical", -0.31, 0, 0.46, 0.60],
    ["artCat", 0.18, 0.155, 0.30, 0.29],
    ["artBay", 0.18, -0.195, 0.30, 0.21],
  ];
  for (const [texId, x, y, w, h] of frames) {
    const { map } = getStudioTexture(texId, [1, 1], false, aniso);
    const mat = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.72,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    plane.name = `studio-${texId}`;
    plane.position.set(x, y, 0.032);
    plane.receiveShadow = true;
    plane.raycast = () => undefined;
    item.piece.add(plane);
  }
  item.piece.updateMatrixWorld(true);
}

/** Mounts a flush hand-woven bouclé studio texture top onto rectangular area rugs. */
function mountWovenRug(item: HomeItem, aniso: number): void {
  const sz = item.bounds.getSize(new THREE.Vector3());
  const w = Math.max(0.5, sz.x - 0.16);
  const d = Math.max(0.5, sz.z - 0.16);
  const isRotated = Math.abs(Math.sin(item.ry)) > 0.5;
  const pw = isRotated ? d : w;
  const pd = isRotated ? w : d;
  const { map, normalMap } = getStudioTexture("rug", [1, 1], true, aniso);
  const mat = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), mat);
  mesh.name = `studio-rug-${item.id}`;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, Math.max(0.016, sz.y + 0.002), 0);
  mesh.receiveShadow = true;
  mesh.raycast = () => undefined;
  item.piece.add(mesh);
  item.piece.updateMatrixWorld(true);
}

/** Applies a studio PBR texture & normal map onto a furniture piece's primary surfaces. */
function drapeStudioPbr(item: HomeItem, texId: StudioTexId, repeat: [number, number], aniso: number): void {
  const pair = getStudioTexture(texId, repeat, true, aniso);
  item.piece.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial) || m.userData.studioPbr) continue;
      if (m.metalness > 0.35 || m.transparent || m.emissiveIntensity > 0.25) continue;
      m.map = pair.map;
      if (pair.normalMap) {
        m.normalMap = pair.normalMap;
        m.normalScale.set(0.38, 0.38);
      }
      m.userData.studioPbr = texId;
      m.needsUpdate = true;
    }
  });
}

/** Applies all studio-generated artwork & PBR surface assets to the 3D home. */
export function applyStudioAssets(home: HomeBuild, aniso = 4): void {
  const wallArt = home.items["wall-frames"];
  if (wallArt) mountWallArt(wallArt, aniso);

  for (const rugId of ["rug-living", "rug-master", "rug-dining", "guest-rug"]) {
    const rug = home.items[rugId];
    if (rug) mountWovenRug(rug, aniso);
  }

  for (const sofaId of ["sofa", "round-sofa", "read-chair", "guest-armchair"]) {
    const sofa = home.items[sofaId];
    if (sofa) drapeStudioPbr(sofa, "boucle", [3, 3], aniso);
  }
  for (const bedId of ["bed", "bed-guest"]) {
    const bed = home.items[bedId];
    if (bed) drapeStudioPbr(bed, "linen", [2, 2], aniso);
  }
  for (const stoneId of ["kitchen-island", "dining-table"]) {
    const stone = home.items[stoneId];
    if (stone) drapeStudioPbr(stone, "terrazzo", [2, 2], aniso);
  }
}
