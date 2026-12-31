/* ------------------------------------------------------------------ */
/* Shared 3D signage, cached finish materials, and pendant lamps       */
/* deduplicated across shops, babyshop, hospital, and estate places.   */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import { cyl, mat, put, rbox, sph } from "./kit";

const hexMats = new Map<string, THREE.MeshStandardMaterial>();

export function cachedFinishMat(
  hex: string,
  finish: "fabric" | "gloss" | "metal" = "fabric",
): THREE.MeshStandardMaterial {
  const key = `${hex}|${finish}`;
  let m = hexMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: finish === "fabric" ? 0.95 : finish === "gloss" ? 0.25 : 0.3,
      metalness: finish === "metal" ? 0.8 : 0,
    });
    hexMats.set(key, m);
  }
  return m;
}

export function makeSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 640, 160);
  g.strokeStyle = fg;
  g.lineWidth = 6;
  g.strokeRect(6, 6, 628, 148);
  g.fillStyle = fg;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `700 ${Math.min(84, 560 / Math.max(2, text.length))}px "PingFang TC","PingFang SC","Microsoft JhengHei",sans-serif`;
  g.fillText(text, 320, 84);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function mountSign(
  parent: THREE.Object3D,
  text: string,
  w: number,
  at: [number, number, number],
  ry = 0,
  bg = "#fff8ec",
  fg = "#433b31",
  frameMat: THREE.Material = mat("walnut", "satin"),
): THREE.Group {
  const board = new THREE.Group();
  board.position.set(...at);
  board.rotation.y = ry;
  parent.add(board);
  put(board, rbox(w + 0.08, w / 4 + 0.08, 0.045, 0.02), frameMat, { at: [0, 0, -0.012] });
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(w, w / 4),
    new THREE.MeshStandardMaterial({ map: makeSignTexture(text, bg, fg), roughness: 0.7 }),
  );
  face.position.z = 0.014;
  board.add(face);
  return board;
}

export function mountPendantLamp(parent: THREE.Object3D, x: number, z: number): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  parent.add(g);
  put(g, cyl(0.012, 0.012, 0.55, 6), mat("charcoal"), { at: [0, 2.05, 0], shadow: false });
  put(g, cyl(0.09, 0.24, 0.18, 16, true), mat("brass", "metal"), { at: [0, 1.74, 0] });
  put(g, sph(0.085, 12, 9), mat("glowWarm", "glow"), { at: [0, 1.66, 0], shadow: false });
}
