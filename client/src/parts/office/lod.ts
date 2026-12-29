/* The shared kit with one difference: round shapes get only as many corners as their size needs. The outline stays within
   TOL of the true curve (about a pixel on a phone from the nearest view) and shading is smooth, so nothing looks different.
   Office files import the kit from here. */
import * as THREE from "three";
import * as K from "../shared/kit";
export * from "../shared/kit";

const TOL = 0.0026;
/** corners of a full circle of radius r */
export const round = (r: number, max: number, min = 5, tol = TOL) => Math.min(max, Math.max(min, Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - tol / Math.max(r, tol))))));
/** steps of a quarter circle */
export const quarter = (r: number, max: number, tol = TOL) => Math.min(max, Math.max(1, Math.ceil(Math.PI / 4 / Math.acos(Math.max(0, 1 - tol / Math.max(r, tol))))));

export const cyl = (rt: number, rb: number, h: number, seg = 18, open = false) => K.cyl(rt, rb, h, round(Math.max(rt, rb), seg), open);
export const sph = (r: number, w = 18, h = 12) => K.sph(r, round(r, w, 6), round(r, h * 2, 8) >> 1);
export const caps = (r: number, len: number, c = 5, seg = 12) => K.caps(r, len, quarter(r, c), round(r, seg));
export const torus = (r: number, t: number, rs = 8, ts = 24, arc = Math.PI * 2) => K.torus(r, t, round(t, rs, 4), Math.max(3, Math.min(ts, Math.ceil((round(r + t, 64) * arc) / (Math.PI * 2)))), arc);
/** Cups, knobs, plates: small things seen from close by, so their rims are a little rounder than the rest. */
const turns = (r: number, seg: number, tol?: number) => round(r, seg, 5, tol ?? (r < 0.012 ? TOL : Math.min(TOL, Math.max(0.0016, r * 0.028))));
export const lathe = (pts: [number, number][], seg = 22, tol?: number) => K.lathe(pts, turns(Math.max(...pts.map((p) => p[0])), seg, tol));
/** Label around a turned body: the same corners as the lathe with radius `r`, so that nothing pokes through. */
export const sleeve = (r0: number, r1: number, h: number, r: number, seg: number) => K.cyl(r1, r0, h, turns(r, seg), true);
const boxes = new Map<string, THREE.BufferGeometry>();
/** Rounded box. Thin rounding (up to 0.013) is one bevel whose light runs over it like over a curve: 44 triangles. */
export const rbox = (w: number, h: number, d: number, r = 0.03, seg = 2): THREE.BufferGeometry => {
  const thin = Math.min(w, h, d) <= 0.006 || r <= 0.004, [, mid, long] = [w, h, d].sort((a, b) => a - b) as [number, number, number]; if (!thin && r > 0.013) return long > mid * 4 && r <= 0.032 ? rail(w, h, d, r) : K.rbox(w, h, d, r, r <= 0.032 ? 1 : seg);
  const key = `${w},${h},${d},${thin ? 0 : r}`; let g = boxes.get(key); if (!g) boxes.set(key, (g = thin ? new THREE.BoxGeometry(w, h, d) : bevelled(w, h, d, Math.min(r, w / 2.01, h / 2.01, d / 2.01)))); return g;
};
/** Long bar: rounded along its length, plain at both ends, where it meets something else anyway. */
function rail(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const key = `rail${w},${h},${d},${r}`, old = boxes.get(key); if (old) return old;
  const size = [w, h, d], x = size.indexOf(Math.max(w, h, d)), y = (x + 1) % 3, z = (x + 2) % 3, a = size[y]! / 2, b = size[z]! / 2, q = Math.min(r, a / 1.005, b / 1.005), pos: number[] = [], nor: number[] = [], idx: number[] = [], M = 12;
  const add = (l: number, u: number, v: number, n: [number, number, number]) => { const p = [0, 0, 0], m = [0, 0, 0]; p[x] = l; p[y] = u; p[z] = v; m[x] = n[0]; m[y] = n[1]; m[z] = n[2]; pos.push(...p); nor.push(...m); };
  const ring: [number, number, number, number][] = []; for (let c = 0; c < 4; c++) for (let j = 0; j < 3; j++) { const f = (c + j / 2) * (Math.PI / 2), s = c === 0 || c === 3 ? 1 : -1, t = c < 2 ? 1 : -1; ring.push([s * (a - q) + Math.cos(f) * q, t * (b - q) + Math.sin(f) * q, Math.cos(f), Math.sin(f)]); }
  for (const s of [-1, 1]) for (const [u, v, n, m] of ring) add((s * size[x]!) / 2, u, v, [0, n, m]);
  for (const s of [-1, 1]) for (const [u, v] of ring) add((s * size[x]!) / 2, u, v, [s, 0, 0]);
  for (let i = 0; i < M; i++) { const j = (i + 1) % M; idx.push(i, j, M + i, j, M + j, M + i); }
  for (let i = 1; i < M - 1; i++) { idx.push(2 * M, 2 * M + i + 1, 2 * M + i); idx.push(3 * M, 3 * M + i, 3 * M + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(M * 8), 2)); g.setIndex(idx); boxes.set(key, g); return g;
}
function bevelled(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], half = [w / 2, h / 2, d / 2], id = (axis: number, side: number, a: number, b: number) => (axis * 2 + side) * 4 + a * 2 + b;
  for (let x = 0; x < 3; x++) for (const s of [-1, 1]) for (const a of [-1, 1]) for (const b of [-1, 1]) { // corner (a, b) of the face at side s of axis x
    const p = [0, 0, 0], n = [0, 0, 0], y = (x + 1) % 3, z = (x + 2) % 3; p[x] = s * half[x]!; p[y] = a * (half[y]! - r); p[z] = b * (half[z]! - r); n[x] = s; pos.push(...p); nor.push(...n);
  }
  const P = (i: number) => new THREE.Vector3().fromArray(pos, i * 3), tri = (a: number, b: number, c: number) => { const A = P(a), B = P(b).sub(A), Q = P(c).sub(A); if (B.cross(Q).dot(A.add(P(b)).add(P(c))) > 0) idx.push(a, b, c); else idx.push(a, c, b); };
  for (let x = 0; x < 3; x++) for (const s of [0, 1]) { tri(id(x, s, 0, 0), id(x, s, 0, 1), id(x, s, 1, 0)); tri(id(x, s, 1, 1), id(x, s, 0, 1), id(x, s, 1, 0));
    for (const t of [0, 1]) { const y = (x + 1) % 3, a0 = id(x, s, t, 0), a1 = id(x, s, t, 1), b0 = id(y, t, 0, s), b1 = id(y, t, 1, s); tri(a0, a1, b0); tri(b1, a1, b0); } } // edge along the third axis
  for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) tri(id(0, x, y, z), id(1, y, z, x), id(2, z, x, y));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); return g;
}
/** Leave out the faces that look along (x, y, z): what lies on or leans against something shows no back. */
export function less(g: THREE.BufferGeometry, x: number, y: number, z: number, limit = 0.3): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute, src = g.index?.array, out: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = src ? src.length : p.count, at = (i: number) => (src ? src[i]! : i);
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, at(i)); b.fromBufferAttribute(p, at(i + 1)).sub(a); c.fromBufferAttribute(p, at(i + 2)).sub(a); b.cross(c); if (b.x * x + b.y * y + b.z * z <= limit * b.length()) out.push(at(i), at(i + 1), at(i + 2)); }
  g.setIndex(out); return g;
}
