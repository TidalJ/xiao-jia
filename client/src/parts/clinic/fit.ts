/* As many steps as a round edge needs and no more: a chord may lie at most SAG off the true curve, which is under a pixel from the nearest view.
   The kit's round shapes under the same names, so that the pieces only change their import. */
import * as K from "../shared/kit";
import * as THREE from "three";

const SAG = 0.0027, TURN = Math.PI * 2;
/** steps for an arc of radius r over `angle`, never more than `seg` */
export function fit(r: number, seg: number, angle = TURN): number {
  const a = Math.abs(angle), least = a > 6 ? 5 : 1; if (seg <= least) return seg;
  return Math.max(least, Math.min(seg, Math.ceil(a / (2 * Math.acos(1 - Math.min(0.75, SAG / Math.max(r, 1e-4)))))));
}
const widest = (p: readonly (readonly [number, number])[]) => p.reduce((m, q) => Math.max(m, q[0]), 0);
export const cyl = (rt: number, rb: number, h: number, seg = 18, open = false) => K.cyl(rt, rb, h, fit(Math.max(rt, rb), seg), open);
export const sph = (r: number, w = 18, h = 12) => K.sph(r, fit(r, w), Math.max(3, fit(r, h, Math.PI)));
export const caps = (r: number, len: number, c = 5, seg = 12) => K.caps(r, len, fit(r, c, Math.PI / 2), fit(r, seg));
export const torus = (r: number, t: number, rs = 8, ts = 24, arc = TURN) => K.torus(r, t, fit(t, rs), fit(r + t, ts, arc), arc);
export const lathe = (pts: [number, number][], seg = 22) => K.lathe(pts, fit(widest(pts), seg));
export const turns = (pts: readonly (readonly [number, number])[], seg: number) => fit(widest(pts), seg);

const boxes = new Map<string, THREE.BufferGeometry>();
/** box with a soft edge from 44 triangles: every face keeps its own normal and the band between two faces blends them */
function softBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const key = [w, h, d, r].join(); let g = boxes.get(key); if (g) return g;
  const half = [w / 2, h / 2, d / 2], e = Math.min(r, w / 2.05, h / 2.05, d / 2.05), S = [-1, 1], pos: number[] = [], nor: number[] = [], idx: number[] = [], id = new Map<string, number>();
  for (const x of S) for (const y of S) for (const z of S) for (let a = 0; a < 3; a++) { const s = [x, y, z]; id.set(`${s}${a}`, pos.length / 3); s.forEach((q, k) => { pos.push(q * (half[k]! - (k === a ? 0 : e))); nor.push(k === a ? q : 0); }); }
  const at = (s: number[], a: number) => id.get(`${s}${a}`)!, P = (i: number) => new THREE.Vector3().fromArray(pos, i * 3);
  const tri = (i: number, j: number, k: number) => { const A = P(i), n = P(j).sub(A).cross(P(k).sub(A)); let q = 0; for (const m of [i, j, k]) q += n.x * nor[m * 3]! + n.y * nor[m * 3 + 1]! + n.z * nor[m * 3 + 2]!; if (q < 0) idx.push(i, k, j); else idx.push(i, j, k); };
  const quad = (a: number, b: number, c: number, f: number) => { tri(a, b, c); tri(a, c, f); };
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3, C = (p: number, q: number, t: number) => { const s = [0, 0, 0]; s[a] = p; s[u] = q; s[v] = t; return s; };
    for (const s of S) quad(at(C(s, -1, -1), a), at(C(s, 1, -1), a), at(C(s, 1, 1), a), at(C(s, -1, 1), a));
    for (const p of S) for (const q of S) quad(at(C(-1, p, q), u), at(C(1, p, q), u), at(C(1, p, q), v), at(C(-1, p, q), v));
  }
  for (const x of S) for (const y of S) for (const z of S) tri(at([x, y, z], 0), at([x, y, z], 1), at([x, y, z], 2));
  g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); boxes.set(key, g); return g;
}
export const rbox = (w: number, h: number, d: number, r = 0.03, seg = 2): THREE.BufferGeometry => (seg < 2 || r <= 0.03 ? softBox(w, h, d, r) : K.rbox(w, h, d, r, fit(r, seg, Math.PI / 2)));
