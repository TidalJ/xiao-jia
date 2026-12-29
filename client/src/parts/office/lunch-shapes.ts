/* Shapes shared by the pantry's eating corner (lunch.ts, water.ts, bins.ts). */
import * as THREE from "three";
import { quarter } from "./lod";

type P3 = [number, number, number];
/** One ring of a loft: a rounded rectangle w x d with corner radius r at height y, shifted by x, z. */
export interface Ring { w: number; d: number; r: number; y: number; x?: number; z?: number }
/** Skin over a stack of rounded rectangles: trays, bento boxes, bins, tissue boxes. A row listed twice gives a crisp edge.
    Rings run along the OUTSIDE from bottom to top, then down the inside. `n` = steps per corner. */
export function loft(rings: Ring[], n = 4, capStart = true, capEnd = true): THREE.BufferGeometry {
  n = quarter(Math.max(...rings.map((q) => q.r)), n);
  const pos: number[] = [], idx: number[] = [], M = 4 * (n + 1);
  for (const { w, d, r, y, x = 0, z = 0 } of rings) {
    const q = Math.max(0.0004, Math.min(r, w / 2 - 1e-4, d / 2 - 1e-4)), hx = w / 2 - q, hz = d / 2 - q;
    [[hx, hz], [-hx, hz], [-hx, -hz], [hx, -hz]].forEach(([cx, cz], i) => { for (let j = 0; j <= n; j++) { const a = (i + j / n) * (Math.PI / 2); pos.push(x + cx! + Math.cos(a) * q, y, z + cz! + Math.sin(a) * q); } });
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < M; i++) {
    const a = r * M + i, b = r * M + ((i + 1) % M), c = a + M, e = b + M; idx.push(a, c, b, b, c, e);
  }
  const cap = (r: number, flip: boolean) => { const g = rings[r]!, m = pos.length / 3; pos.push(g.x ?? 0, g.y, g.z ?? 0); for (let i = 0; i < M; i++) { const a = r * M + i, b = r * M + ((i + 1) % M); if (flip) idx.push(m, a, b); else idx.push(m, b, a); } };
  if (capStart) cap(0, true);
  if (capEnd) cap(rings.length - 1, false);
  return done(pos, idx);
}
export function done(pos: number[], idx: number[], nor?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx);
  if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}

export interface ShellOpts {
  /** middle line from the front lip over the seat to the top of the back: [y, z] */ line: [number, number][];
  /** half width at 0..1 along the line */ half: (u: number) => number;
  /** how far the long edges curl towards the sitter at 0..1 along the line */ curl: (u: number) => number;
  /** corner radius at the front and at the top */ rFront: number; rTop: number;
  thick: number;
  /** open grip in the back: distance of its middle from the top edge, half length, half height */ grip?: [number, number, number];
  rows?: number; cols?: number;
}
/** A moulded seat: one bent skin with rounded corners, a round rim and an open grip. Normals come from the surface itself. */
export function seatShell(o: ShellOpts): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(o.line.map(([y, z]) => new THREE.Vector3(0, y, z)), false, "centripetal"); curve.arcLengthDivisions = 300;
  const L = curve.getLength(), cols = o.cols ?? 8, rows = o.rows ?? 8;
  const at = (s: number, v: number, half: number): THREE.Vector3 => {
    const wide = (v * half) / o.half(THREE.MathUtils.clamp(s / L, 0, 1)), arch = 0.03 * wide * wide * THREE.MathUtils.smoothstep(s / L, 0.72, 1), front = 0.02 * wide * wide * (1 - THREE.MathUtils.smoothstep(s / L, 0, 0.2)); // both ends are gently bowed
    const u = THREE.MathUtils.clamp((s - arch + front) / L, 0, 1), p = curve.getPointAt(u), tan = curve.getTangentAt(u), n = new THREE.Vector3(1, 0, 0).cross(tan).negate(); // up on the seat, forward on the back
    if (n.y + n.z < 0) n.negate();
    const x = v * half, full = Math.abs(x) / o.half(u); return p.addScaledVector(n, o.curl(u) * full ** 2.6).setX(x);
  };
  const halfAt = (s: number) => { const h = o.half(s / L), e = L - s; if (s < o.rFront) return h - o.rFront + Math.sqrt(Math.max(0, o.rFront ** 2 - (o.rFront - s) ** 2)); if (e < o.rTop) return h - o.rTop + Math.sqrt(Math.max(0, o.rTop ** 2 - (o.rTop - e) ** 2)); return h; };
  // rows: close together in the corners and around the grip
  const S: { s: number; g?: number }[] = [];
  for (const k of [0, 0.26, 0.6, 1]) S.push({ s: o.rFront * (1 - Math.cos((k * Math.PI) / 2)) });
  const gm = o.grip ? L - o.grip[0] : L, g0 = o.grip ? gm - o.grip[2] : L - o.rTop;
  for (let i = 1; i < rows; i++) S.push({ s: o.rFront + ((g0 - o.rFront) * i) / rows });
  if (o.grip) for (const a of [-1, -0.5, 0, 0.5, 1]) S.push({ s: gm + o.grip[2] * Math.sin((a * Math.PI) / 2), g: o.grip[1] + o.grip[2] * (Math.cos((a * Math.PI) / 2) - 1) });
  for (const k of [1, 0.75, 0.5, 0.25, 0]) { const s = L - o.rTop * (1 - Math.cos((k * Math.PI) / 2)); if (s > S[S.length - 1]!.s + 0.004) S.push({ s }); }
  const NR = S.length, hc = cols / 2, inner = 2; // the grip spans the middle 2 x inner columns
  const P: THREE.Vector3[] = [], N: THREE.Vector3[] = [], e = 0.004;
  for (const { s, g } of S) for (let j = 0; j <= cols; j++) {
    const half = halfAt(s), base = (j - hc) / hc, near = Math.abs(j - hc) <= inner;
    const gx = g ?? (o.grip ? o.grip[1] * 0.92 : 0), x = o.grip ? (near ? ((j - hc) / inner) * gx : Math.sign(base) * (gx + ((Math.abs(j - hc) - inner) / (hc - inner)) * (half - gx))) : base * half, v = x / half;
    P.push(at(s, v, half));
    const du = at(Math.min(L, s + e), x / o.half(Math.min(1, (s + e) / L)), o.half(Math.min(1, (s + e) / L))).sub(at(Math.max(0, s - e), x / o.half(Math.max(0, (s - e) / L)), o.half(Math.max(0, (s - e) / L))));
    const h1 = o.half(s / L), dv = at(s, (x + e) / h1, h1).sub(at(s, (x - e) / h1, h1)); N.push(du.cross(dv).normalize());
  }
  const id = (i: number, j: number) => i * (cols + 1) + j, open = (i: number, j: number) => S[i]!.g !== undefined && S[i + 1]?.g !== undefined && j >= hc - inner && j < hc + inner;
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], t = o.thick / 2, K = P.length;
  const push = (p: THREE.Vector3, n: THREE.Vector3) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); return pos.length / 3 - 1; };
  P.forEach((p, i) => push(p.clone().addScaledVector(N[i]!, t), N[i]!)); P.forEach((p, i) => push(p.clone().addScaledVector(N[i]!, -t), N[i]!.clone().negate()));
  const edges = new Map<string, [number, number]>();
  const edge = (a: number, b: number) => { if (edges.has(`${b},${a}`)) edges.delete(`${b},${a}`); else edges.set(`${a},${b}`, [a, b]); };
  for (let i = 0; i < NR - 1; i++) for (let j = 0; j < cols; j++) { if (open(i, j)) continue; const a = id(i, j), b = id(i, j + 1), c = id(i + 1, j), d = id(i + 1, j + 1); idx.push(a, b, c, b, d, c, K + a, K + c, K + b, K + b, K + c, K + d); edge(a, b); edge(b, d); edge(d, c); edge(c, a); }
  // the rim: outwards at every open edge
  const out = new Map<number, THREE.Vector3>();
  for (const [a, b] of edges.values()) { const w = P[b]!.clone().sub(P[a]!).cross(N[a]!).normalize(); for (const q of [a, b]) out.set(q, (out.get(q) ?? new THREE.Vector3()).add(w)); }
  const mid = new Map<number, number[]>();
  for (const [q, w] of out) { w.normalize(); mid.set(q, [0, 0.25, 0.5, 0.75, 1].map((f) => { const a = f * Math.PI, n = N[q]!.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)); return push(P[q]!.clone().addScaledVector(n, t), n); })); }
  for (const [a, b] of edges.values()) { const A = mid.get(a)!, B = mid.get(b)!; for (const [r, s] of [[0, 2], [2, 4]] as const) idx.push(A[r]!, A[s]!, B[r]!, B[r]!, A[s]!, B[s]!); }
  const g = done(pos, idx, nor);
  // make sure the faces look outwards, whatever the direction of the grid
  const f = new THREE.Vector3().crossVectors(P[id(1, 1)]!.clone().sub(P[id(0, 1)]!), P[id(0, 2)]!.clone().sub(P[id(0, 1)]!));
  if (new THREE.Vector3().crossVectors(P[id(0, 2)]!.clone().sub(P[id(0, 1)]!), P[id(1, 1)]!.clone().sub(P[id(0, 1)]!)).dot(N[id(0, 1)]!) < 0) { void f; const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const q = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, q); } }
  return g;
}
export type { P3 };
