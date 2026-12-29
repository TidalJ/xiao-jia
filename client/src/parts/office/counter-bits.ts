/* Shapes shared by the built-in part of the office pantry (counter, sink, microwave). */
import * as THREE from "three";
import { mat, put, lathe, quarter, sph, type ColorName } from "./lod";
import { tube } from "./util";

/** One cross-section of a loft: a rounded rectangle w (x) by d (z) with corner radius r at height y. `hard` = crisp edge here. n = 0 gives plain corners. */
export type Row = [w: number, d: number, r: number, y: number, x?: number, z?: number, hard?: boolean];
/** One smooth skin through rounded rectangles, like a lathe for boxy things: basins, trays, baskets, lunch boxes, hollow bodies.
    Walk the profile bottom > outside > rim > inside > bottom; the outside of the walk is the visible side. */
export function loft(rows: Row[], n = 4, capStart = false, capEnd = false): THREE.BufferGeometry {
  if (n) n = quarter(Math.max(...rows.map((q) => q[2])), n);
  const pos: number[] = [], idx: number[] = [], M = 4 * (n + 1), N = Math.max(n, 1);
  const ring = ([w, d, r, y, x = 0, z = 0]: Row) => {
    const hx = w / 2, hz = d / 2, q = Math.max(0.0004, Math.min(r, hx - 1e-4, hz - 1e-4)), s = pos.length / 3;
    ([[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const).forEach(([sx, sz, i]) => {
      if (!n) { pos.push(x + sx * hx, y, z + sz * hz); return; }
      for (let j = 0; j <= n; j++) { const a = (i + j / N) * (Math.PI / 2); pos.push(x + sx * (hx - q) + Math.cos(a) * q, y, z + sz * (hz - q) + Math.sin(a) * q); }
    });
    return s;
  };
  let prev = -1;
  rows.forEach((row, k) => {
    if (k === 0 && capStart) { const c = pos.length / 3; pos.push(row[4] ?? 0, row[3], row[5] ?? 0); const s = ring(row); for (let i = 0; i < M; i++) idx.push(c, s + i, s + ((i + 1) % M)); prev = s; if (row[6]) prev = ring(row); return; }
    const s = ring(row);
    if (prev >= 0) for (let i = 0; i < M; i++) { const j = (i + 1) % M; idx.push(prev + i, s + i, prev + j, prev + j, s + i, s + j); }
    prev = row[6] ? ring(row) : s;
  });
  if (capEnd && !n) idx.push(prev, prev + 3, prev + 1, prev + 1, prev + 3, prev + 2);
  else if (capEnd) { const l = rows[rows.length - 1]!, c = pos.length / 3; pos.push(l[4] ?? 0, l[3], l[5] ?? 0); for (let i = 0; i < M; i++) idx.push(prev + i, c, prev + ((i + 1) % M)); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Turn a loft so that its y axis looks along +Z (row d = height, row z = minus the height offset). */
export const facing = (g: THREE.BufferGeometry) => { g.rotateX(Math.PI / 2); return g; };

/** Cabinet front seen from +Z only: soft edges, optional recessed panel. Back lies at z = 0. */
export function cabFront(w: number, h: number, t = 0.022, panel = 0): THREE.BufferGeometry {
  const e = 0.009, r = 0.018, rows: Row[] = [[w, h, r, 0], [w, h, r, t - e], [w - e * 0.6, h - e * 0.6, r, t - e * 0.3], [w - e * 2, h - e * 2, r - 0.004, t]];
  if (panel) rows.push([w - panel * 2, h - panel * 2, 0.022, t, 0, 0, true], [w - panel * 2 - 0.016, h - panel * 2 - 0.016, 0.016, t - 0.009, 0, 0, true]);
  return facing(loft(rows, 2, false, true));
}
/** Plain box for parts that are hidden or thinner than 0.03. */
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** Bow handle: a bar that bends back into the front at both ends. Lies along x, sticks out along +Z. */
export const bow = (len: number, out = 0.034, r = 0.0085) => tube([[-len / 2, 0, -0.004], [-len / 2 + 0.002, 0, out * 0.7], [-len / 2 + 0.022, 0, out], [len / 2 - 0.022, 0, out], [len / 2 - 0.002, 0, out * 0.7], [len / 2, 0, -0.004]], r, 9, 5);

/** Mug with a wall, a lip and a real handle. Origin at the foot; handle towards +x, turned by `turn`. */
export function mug(parent: THREE.Object3D, color: ColorName, at: [number, number, number], r = 0.05, h = 0.09, turn = 0, rot: [number, number, number] = [0, 0, 0], fine = false): THREE.Group {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.set(rot[0], rot[1] + turn, rot[2]); parent.add(g); const m = mat(color, fine ? "gloss" : "satin");
  put(g, lathe(fine ? [[0, 0.003], [r * 0.66, 0.003], [r * 0.74, 0], [r * 0.93, 0.01], [r, h * 0.4], [r, h - 0.003], [r - 0.005, h], [r - 0.01, h - 0.004], [r - 0.012, 0.014], [0, 0.012]] : [[r * 0.74, 0.001], [r * 0.95, 0.012], [r, h], [r - 0.01, h], [r - 0.013, 0.014], [0, 0.012]], fine ? 16 : 12), m);
  put(g, tube([[r - 0.007, h * 0.82, 0], [r + h * 0.26, h * 0.8, 0], [r + h * 0.36, h * 0.52, 0], [r + h * 0.2, h * 0.24, 0], [r - 0.007, h * 0.2, 0]], h * 0.075, fine ? 10 : 7, fine ? 6 : 4), m);
  return g;
}
/** Plate: foot, wide rim, a coloured ring. Lies flat, origin at the foot. */
export function plate(parent: THREE.Object3D, m: THREE.Material, ring: THREE.Material | null, at: [number, number, number], r = 0.11, rot: [number, number, number] = [0, 0, 0], seg = 18): THREE.Group {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.set(...rot); parent.add(g);
  put(g, lathe([[r * 0.56, 0.001], [r * 0.7, 0.006], [r * 0.985, 0.017], [r, 0.021], [r * 0.97, 0.023], [r * 0.66, 0.0115], [r * 0.58, 0.009], [0, 0.009]], seg), m);
  if (ring) put(g, lathe([[r * 0.93, 0.0208], [r * 0.915, 0.0228], [r * 0.78, 0.0172], [r * 0.765, 0.015]], seg), ring);
  return g;
}
/** A few loose ellipsoids: beans, almonds, broccoli. */
export function bits(parent: THREE.Object3D, m: THREE.Material, pts: [number, number, number][], size: [number, number, number], w = 7, h = 5) {
  pts.forEach((p, i) => put(parent, sph(1, w, h), m, { at: p, scale: size, rot: [i * 1.3, i * 2.1, i * 0.7] }));
}
