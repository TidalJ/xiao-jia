/* ------------------------------------------------------------------ */
/* Procedural PBR Normal & Roughness map generator for wood planks,    */
/* furniture grain, and ceramic tiles so materials react realistically */
/* to sunlight and lamps without bundling heavy bitmap textures.       */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

export type PbrSurface = "plank" | "tile" | "wood";

export interface PbrPair {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

const cache = new Map<PbrSurface, PbrPair>();

function heightAt(kind: PbrSurface, u: number, v: number): number {
  if (kind === "tile") {
    const gx = Math.min(u * 4 % 1, 1 - (u * 4 % 1));
    const gy = Math.min(v * 4 % 1, 1 - (v * 4 % 1));
    return gx < 0.03 || gy < 0.03 ? 0.15 : 0.92;
  }
  if (kind === "plank") {
    const row = Math.floor(v * 8);
    const rv = (v * 8) % 1;
    const seamY = rv < 0.035 || rv > 0.965 ? 0.2 : 0.88;
    const joint = ((row * 0.37) % 0.7) + 0.15;
    const seamX = Math.abs(u - joint) < 0.008 ? 0.2 : 1;
    const grain = Math.sin(v * 90 + Math.sin(u * 12 + row) * 2.5) * 0.04;
    return Math.min(seamY, seamX) + grain;
  }
  return 0.82 + Math.sin(v * 70 + Math.sin(u * 10) * 2) * 0.06;
}

function makeTexture(data: Uint8Array, size: number, repeats: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.setScalar(repeats);
  tex.needsUpdate = true;
  return tex;
}

/** Returns a cached tangent-space normalMap + roughnessMap pair for `kind`. */
export function pbrMaps(kind: PbrSurface, size = 128): PbrPair {
  const hit = cache.get(kind);
  if (hit) return hit;

  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) h[y * size + x] = heightAt(kind, x / size, y / size);
  }
  const norm = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const strength = kind === "tile" ? 2.4 : 1.6;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const l = h[y * size + ((x - 1 + size) % size)]!;
      const r = h[y * size + ((x + 1) % size)]!;
      const d = h[((y - 1 + size) % size) * size + x]!;
      const u = h[((y + 1) % size) * size + x]!;
      const dx = (l - r) * strength;
      const dy = (d - u) * strength;
      const len = Math.hypot(dx, dy, 1);
      norm[i * 4] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      norm[i * 4 + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      norm[i * 4 + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      norm[i * 4 + 3] = 255;

      const groove = h[i]! < 0.4;
      const rv = kind === "tile" ? (groove ? 235 : 72) : groove ? 240 : 148;
      rough[i * 4] = rough[i * 4 + 1] = rough[i * 4 + 2] = rv;
      rough[i * 4 + 3] = 255;
    }
  }
  const rep = kind === "wood" ? 1 / 1.3 : kind === "plank" ? 1 / 3.2 : 1 / 3.6;
  const pair: PbrPair = { normalMap: makeTexture(norm, size, rep), roughnessMap: makeTexture(rough, size, rep) };
  cache.set(kind, pair);
  return pair;
}
