/* The kit's shapes with as many segments as their size deserves: a knob of 1 cm doesn't need the roundness of a table. Same names, same arguments. */
import * as THREE from "three";
import * as kit from "../shared/kit";
export * from "../shared/kit";
const step = (v: number, ...t: [number, number][]) => { for (const [lim, n] of t) if (v < lim) return n; return Infinity; };
const boxes = new Map<string, THREE.BufferGeometry>();
/** Box with one slanted strip per edge and rounded shading: 44 triangles, where a rounded box with one step has 108. For radii up to about 1.5 cm. */
function chamfer(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const key = `${[w, h, d, r]}`, old = boxes.get(key); if (old) return old;
  const c = r * 0.62, H = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [], idx: number[] = [];
  // vertex of corner (signs) on the face of axis a: at full size along a, pulled in by c along the others
  const at = (s: number[], a: number) => (s[0]! > 0 ? 1 : 0) * 12 + (s[1]! > 0 ? 1 : 0) * 6 + (s[2]! > 0 ? 1 : 0) * 3 + a;
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let a = 0; a < 3; a++) {
    const s = [x, y, z]; for (let i = 0; i < 3; i++) { pos.push(s[i]! * (i === a ? H[i]! : H[i]! - c)); nor.push(i === a ? s[i]! : 0); }
  }
  const tri = (i: number, j: number, k: number) => { // outwards, whatever the order
    const P = (n: number) => new THREE.Vector3(pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]), A = P(i), B = P(j), C = P(k);
    B.clone().sub(A).cross(C.clone().sub(A)).dot(A.add(B).add(C)) < 0 ? idx.push(i, k, j) : idx.push(i, j, k);
  };
  const quad = (a: number, b: number, c2: number, e: number) => { tri(a, b, c2); tri(a, c2, e); };
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, e = (a + 2) % 3, S = (u: number, v: number, n: number) => { const s = [0, 0, 0]; s[b] = u; s[e] = v; s[a] = n; return s; };
    for (const n of [-1, 1]) quad(at(S(-1, -1, n), a), at(S(1, -1, n), a), at(S(1, 1, n), a), at(S(-1, 1, n), a)); // faces
    for (const u of [-1, 1]) for (const v of [-1, 1]) quad(at(S(u, v, -1), b), at(S(u, v, 1), b), at(S(u, v, 1), e), at(S(u, v, -1), e)); // edges along a
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(at([x, y, z], 0), at([x, y, z], 1), at([x, y, z], 2)); // corners
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(48), 2)); g.setIndex(idx);
  boxes.set(key, g); return g;
}
export const rbox: typeof kit.rbox = (w, h, d, r = 0.03, seg = 2) => {
  const q = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  if (q < 0.0046) { const k = `p${[w, h, d]}`; let g = boxes.get(k); if (!g) boxes.set(k, (g = new THREE.BoxGeometry(w, h, d))); return g as ReturnType<typeof kit.rbox>; } // 4 mm edges don't show
  return q < 0.013 ? (chamfer(w, h, d, q) as ReturnType<typeof kit.rbox>) : kit.rbox(w, h, d, r, Math.min(seg, step(q, [0.022, 1], [0.045, 2])));
};
export const cyl: typeof kit.cyl = (rt, rb, h, seg = 18, open = false) => kit.cyl(rt, rb, h, Math.min(seg, step(Math.max(rt, rb), [0.008, 6], [0.016, 8], [0.035, 12], [0.09, 16])), open);
export const sph: typeof kit.sph = (r, w = 18, h = 12) => { const m = step(r, [0.009, 5], [0.018, 7], [0.035, 10], [0.07, 14]); return kit.sph(r, Math.min(w, m), Math.min(h, Math.max(3, Math.ceil(m * 0.6)))); };
const domes = new Map<string, THREE.BufferGeometry>();
/** Ball without the bottom it rests on: all its triangles go where they are seen. */
export const ball = (r: number, w: number, h: number, part = 0.8) => { const k = `${[r, w, h, part]}`; let g = domes.get(k); if (!g) domes.set(k, (g = new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, Math.PI * part))); return g; };
export const caps: typeof kit.caps = (r, len, c = 5, seg = 12) => kit.caps(r, len, Math.min(c, step(r, [0.012, 2], [0.03, 3])), Math.min(seg, step(r, [0.008, 6], [0.016, 8], [0.035, 10])));
export const torus: typeof kit.torus = (r, t, rs = 8, ts = 24, arc = Math.PI * 2) => kit.torus(r, t, Math.min(rs, step(t, [0.005, 4], [0.012, 5], [0.025, 7])), Math.max(4, Math.ceil(Math.min(ts, step(r, [0.02, 12], [0.05, 16], [0.12, 22]) ))), arc);
export const lathe: typeof kit.lathe = (pts, seg = 22) => kit.lathe(pts, Math.min(seg, step(Math.max(...pts.map((p) => p[0])), [0.012, 8], [0.03, 10], [0.05, 14], [0.09, 16], [0.16, 22])));
/** Points of a rounded corner: as many as its radius needs. */
export const cornerSteps = (r: number, max = 6) => Math.min(max, step(r, [0.012, 1], [0.022, 2], [0.034, 3], [0.07, 4], [0.12, 5]));
