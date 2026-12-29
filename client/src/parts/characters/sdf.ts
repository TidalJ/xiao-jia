/* Soft shapes from code: signed distance fields turned into smooth, light meshes.
   A shape is a function (x, y, z) => distance (negative inside). Shapes melt together with `blend`,
   and `mesh()` turns the result into triangles with exact smooth normals and baked soft shading. */
import * as THREE from "three";

export type V3 = [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;

/* ---- shapes ---- */
export const ball = (c: V3, r: number): Sdf => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
/** ellipsoid, optionally turned by euler angles */
export const egg = (c: V3, r: V3, rot?: V3): Sdf => {
  const m = rot ? inv(rot) : null;
  return (x, y, z) => {
    let px = x - c[0], py = y - c[1], pz = z - c[2];
    if (m) [px, py, pz] = [m[0]! * px + m[1]! * py + m[2]! * pz, m[3]! * px + m[4]! * py + m[5]! * pz, m[6]! * px + m[7]! * py + m[8]! * pz];
    const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
    if (k0 < 1e-6) return -Math.min(r[0], r[1], r[2]);
    const k1 = Math.hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
    return (k0 * (k0 - 1)) / k1;
  };
};
const inv = (e: V3) => {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...e)).transpose().elements;
  return [m[0]!, m[4]!, m[8]!, m[1]!, m[5]!, m[9]!, m[2]!, m[6]!, m[10]!];
};
/** capsule from a to b whose radius goes from ra to rb */
export const limb = (a: V3, b: V3, ra: number, rb = ra): Sdf => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], bb = bx * bx + by * by + bz * bz || 1e-9;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    let h = (px * bx + py * by + pz * bz) / bb;
    h = h < 0 ? 0 : h > 1 ? 1 : h;
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
  };
};
/** a smooth curved tube through points, each with its own radius: hair locks, tails, sleeves */
export const strand = (pts: V3[], rs: number[], n = 9): Sdf => {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "centripetal"), L = pts.length - 1;
  const q: V3[] = [], r: number[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, v = c.getPoint(t), f = t * L, a = Math.min(L - 1, Math.floor(f)), u = f - a; q.push([v.x, v.y, v.z]); r.push(rs[a]! + (rs[a + 1]! - rs[a]!) * u * u * (3 - 2 * u)); }
  const segs = q.slice(1).map((p, i) => limb(q[i]!, p, r[i]!, r[i + 1]!));
  const cx = q.reduce((a, v) => a + v[0], 0) / q.length, cy = q.reduce((a, v) => a + v[1], 0) / q.length, cz = q.reduce((a, v) => a + v[2], 0) / q.length;
  const R = Math.max(...q.map((v, i) => Math.hypot(v[0] - cx, v[1] - cy, v[2] - cz) + r[i]!));
  return (x, y, z) => { const far = Math.hypot(x - cx, y - cy, z - cz) - R; if (far > 0.08) return far; let d = Infinity; for (const s of segs) { const e = s(x, y, z); if (e < d) d = e; } return d; };
};
export const box = (c: V3, h: V3, r = 0.02, rot?: V3): Sdf => {
  const m = rot ? inv(rot) : null;
  return (x, y, z) => {
    let px = x - c[0], py = y - c[1], pz = z - c[2];
    if (m) [px, py, pz] = [m[0]! * px + m[1]! * py + m[2]! * pz, m[3]! * px + m[4]! * py + m[5]! * pz, m[6]! * px + m[7]! * py + m[8]! * pz];
    const qx = Math.abs(px) - h[0] + r, qy = Math.abs(py) - h[1] + r, qz = Math.abs(pz) - h[2] + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
};
/** ring around an axis given by euler rotation of the Y axis; rx, rz radii allow ovals */
export const ring = (c: V3, rx: number, rz: number, t: number, rot: V3 = [0, 0, 0]): Sdf => {
  const m = inv(rot), s = Math.min(rx, rz);
  return (x, y, z) => {
    const ax = x - c[0], ay = y - c[1], az = z - c[2];
    const px = m[0]! * ax + m[1]! * ay + m[2]! * az, py = m[3]! * ax + m[4]! * ay + m[5]! * az, pz = m[6]! * ax + m[7]! * ay + m[8]! * az;
    const q = (Math.hypot(px / rx, pz / rz) - 1) * s;
    return Math.hypot(q, py) - t;
  };
};
/** half space: keeps the side the normal points away from. dist(p) = dot(p - c, n) */
export const half = (c: V3, n: V3): Sdf => {
  const l = Math.hypot(...n), a = n[0] / l, b = n[1] / l, d = n[2] / l;
  return (x, y, z) => (x - c[0]) * a + (y - c[1]) * b + (z - c[2]) * d;
};
/** endless prism along Z (front patches) whose XY outline is a polygon, corners rounded by r */
export const outline = (pts: [number, number][], r = 0.004): Sdf => (x, y) => {
  let d = Infinity, s = 1;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i]!, [bx, by] = pts[j]!;
    const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
    const h = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-9)));
    d = Math.min(d, (wx - ex * h) ** 2 + (wy - ey * h) ** 2);
    const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d) - r;
};

/* ---- combining ---- */
export const min2 = (a: number, b: number, k: number) => {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const max2 = (a: number, b: number, k: number) => -min2(-a, -b, k);
/** join shapes, melting them over a distance k */
export const blend = (k: number, ...s: Sdf[]): Sdf => {
  if (s.length === 1) return s[0]!;
  return (x, y, z) => { let d = s[0]!(x, y, z); for (let i = 1; i < s.length; i++) d = min2(d, s[i]!(x, y, z), k); return d; };
};
/** keep only what is inside every shape, edges rounded by k */
export const both = (k: number, ...s: Sdf[]): Sdf => (x, y, z) => { let d = s[0]!(x, y, z); for (let i = 1; i < s.length; i++) d = max2(d, s[i]!(x, y, z), k); return d; };
/** a without b */
export const cut = (k: number, a: Sdf, ...b: Sdf[]): Sdf => (x, y, z) => { let d = a(x, y, z); for (const q of b) d = max2(d, -q(x, y, z), k); return d; };
/** thicker (r > 0) or thinner */
export const grow = (s: Sdf, r: number | ((x: number, y: number, z: number) => number)): Sdf =>
  typeof r === "number" ? (x, y, z) => s(x, y, z) - r : (x, y, z) => s(x, y, z) - r(x, y, z);
/** the same shape on both sides of x = 0 */
export const mirror = (s: Sdf): Sdf => (x, y, z) => s(Math.abs(x), y, z);
export const move = (s: Sdf, c: V3): Sdf => (x, y, z) => s(x - c[0], y - c[1], z - c[2]);
/** place a shape built around the origin with a matrix (rotation + translation) */
export const placed = (s: Sdf, m: THREE.Matrix4): Sdf => {
  const e = m.clone().invert().elements;
  return (x, y, z) => s(e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!);
};
export const ramp = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---- meshing ---- */
export type Paint = string | ((x: number, y: number, z: number, n: V3) => THREE.Color | string);
/** up to 4 [bone index, weight] pairs for a point of the resting body */
export type Skin = (x: number, y: number, z: number) => [number, number][];
export interface MeshOpts {
  sdf: Sdf;
  /** lower and upper corner of the volume to look at */ from: V3; to: V3;
  /** grid size in units: 0.03 for bodies, 0.018 for hair, 0.01 for small trims */ cell: number;
  paint: Paint;
  skin?: Skin;
  /** drops triangles that lie deeper than `hideDepth` inside this shape (body under a shirt) */
  hide?: Sdf; hideDepth?: number;
  /** what throws baked soft shading on this part; default: the part itself */
  occluder?: Sdf;
  /** 0 none … 1 strong, default 0.55 */ shade?: number;
}
export interface Part { pos: number[]; nor: number[]; col: number[]; si: number[]; sw: number[]; idx: number[] }

const tmpColor = new THREE.Color();
const SHADOW = new THREE.Color("#8a4a3a"); // soft shading leans warm, never grey

/* ---- the same sewing in short turns ----
   A turn stops after the first shape that ends late; the next turn goes through the recipe again and finds the shapes made so far.
   For recipes that always do the same: no chance, no notes kept on the way. */
const PAUSE = Symbol("pause"), TURN_MS = 6;
let turns: { made: Map<number, { part: Part; next: number }>; at: number; since: number } | null = null;
const copyOf = (p: Part): Part => ({ pos: p.pos.slice(), nor: p.nor.slice(), col: p.col.slice(), si: p.si.slice(), sw: p.sw.slice(), idx: p.idx.slice() });
/** A piece of work that a turn may end after. */
export function shape(make: () => Part): Part {
  const t = turns;
  if (!t) return make();
  const no = t.at++;
  const was = t.made.get(no);
  if (was) {
    t.at = was.next;
    return copyOf(was.part); // the recipe may change what it gets
  }
  const part = make();
  t.made.set(no, { part: copyOf(part), next: t.at });
  if (performance.now() - t.since > TURN_MS) throw PAUSE;
  return part;
}
export function* inTurns<T>(recipe: () => T): Generator<void, T> {
  const made = new Map<number, { part: Part; next: number }>();
  for (;;) {
    turns = { made, at: 0, since: performance.now() };
    try {
      return recipe();
    } catch (cause) {
      if (cause !== PAUSE) throw cause;
    } finally {
      turns = null;
    }
    yield;
  }
}

export const mesh = (o: MeshOpts): Part => shape(() => meshNow(o));
/** Copies the triangles that are left, each corner once, with colour and shade. */
function keepTriangles(tri: number[], map: Int32Array, out: Part, P: V3[], N: V3[], shade: number, occ: Sdf, o: MeshOpts): void {
  for (const i of tri) {
    if (map[i]! < 0) {
      map[i] = out.pos.length / 3;
      const p = P[i]!, n = N[i]!;
      out.pos.push(...p); out.nor.push(...n);
      let ao = 0;
      if (shade > 0) for (const [h, w] of [[0.015, 0.3], [0.04, 0.4], [0.085, 0.3]] as const) {
        ao += w * Math.max(0, 1 - Math.max(0, occ(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h)) / h);
      }
      const c = typeof o.paint === "string" ? o.paint : o.paint(p[0], p[1], p[2], n);
      tmpColor.set(c as THREE.ColorRepresentation);
      const s = Math.min(0.85, ao * shade);
      out.col.push(tmpColor.r * (1 - s + s * SHADOW.r), tmpColor.g * (1 - s + s * SHADOW.g), tmpColor.b * (1 - s + s * SHADOW.b));
      const w = (o.skin ? o.skin(p[0], p[1], p[2]) : [[0, 1]] as [number, number][]).filter((q) => q[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = w.reduce((a, b) => a + b[1], 0) || 1;
      for (let q = 0; q < 4; q++) { out.si.push(w[q]?.[0] ?? 0); out.sw.push((w[q]?.[1] ?? 0) / sum); }
    }
    out.idx.push(map[i]!);
  }
}

function meshNow(o: MeshOpts): Part {
  const { sdf, from, to, cell } = o;
  const nx = Math.max(2, Math.ceil((to[0] - from[0]) / cell) + 1), ny = Math.max(2, Math.ceil((to[1] - from[1]) / cell) + 1), nz = Math.max(2, Math.ceil((to[2] - from[2]) / cell) + 1);
  const g = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    g[id(i, j, k)] = sdf(from[0] + i * cell, from[1] + j * cell, from[2] + k * cell);
  const vid = new Int32Array(nx * ny * nz).fill(-1);
  const P: V3[] = [];
  const c8 = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0;
    for (let q = 0; q < 8; q++) { c8[q] = g[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]!; if (c8[q]! < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of EDGES) {
      const da = c8[a]!, db = c8[b]!;
      if (da < 0 === db < 0) continue;
      const t = da / (da - db);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
    }
    vid[id(i, j, k)] = P.length;
    P.push([from[0] + (i + sx / n) * cell, from[1] + (j + sy / n) * cell, from[2] + (k + sz / n) * cell]);
  }
  // pull every corner onto the true surface, take the normal from the field itself
  const e = Math.min(0.004, cell * 0.25);
  const N: V3[] = P.map((p) => {
    let gx = 0, gy = 0, gz = 0;
    for (let it = 0; it < 3; it++) {
      const d = sdf(p[0], p[1], p[2]);
      gx = (sdf(p[0] + e, p[1], p[2]) - sdf(p[0] - e, p[1], p[2])) / (2 * e);
      gy = (sdf(p[0], p[1] + e, p[2]) - sdf(p[0], p[1] - e, p[2])) / (2 * e);
      gz = (sdf(p[0], p[1], p[2] + e) - sdf(p[0], p[1], p[2] - e)) / (2 * e);
      const l2 = Math.max(gx * gx + gy * gy + gz * gz, 0.05), s = Math.max(-cell * 0.6, Math.min(cell * 0.6, d)) / l2;
      if (it < 2) { p[0] -= gx * s; p[1] -= gy * s; p[2] -= gz * s; }
    }
    const l = Math.hypot(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l];
  });
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const q = flip ? [a, d, c, b] : [a, b, c, d];
    // split along the shorter diagonal
    const s = (i: number, j: number) => (P[q[i]!]![0] - P[q[j]!]![0]) ** 2 + (P[q[i]!]![1] - P[q[j]!]![1]) ** 2 + (P[q[i]!]![2] - P[q[j]!]![2]) ** 2;
    if (s(0, 2) <= s(1, 3)) idx.push(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!); else idx.push(q[1]!, q[2]!, q[3]!, q[1]!, q[3]!, q[0]!);
  };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const d0 = g[id(i, j, k)]!, v = (a: number, b: number, c: number) => (a < 0 || b < 0 || c < 0 ? -1 : vid[id(a, b, c)]!);
    if (d0 < 0 !== g[id(i + 1, j, k)]! < 0) quad(v(i, j - 1, k - 1), v(i, j, k - 1), v(i, j, k), v(i, j - 1, k), d0 >= 0);
    if (d0 < 0 !== g[id(i, j + 1, k)]! < 0) quad(v(i - 1, j, k - 1), v(i - 1, j, k), v(i, j, k), v(i, j, k - 1), d0 >= 0);
    if (d0 < 0 !== g[id(i, j, k + 1)]! < 0) quad(v(i - 1, j - 1, k), v(i, j - 1, k), v(i, j, k), v(i - 1, j, k), d0 >= 0);
  }
  let tri = idx;
  if (o.hide) {
    const deep = P.map((p) => o.hide!(p[0], p[1], p[2]) < -(o.hideDepth ?? 0.012));
    tri = [];
    for (let i = 0; i < idx.length; i += 3) if (!(deep[idx[i]!] && deep[idx[i + 1]!] && deep[idx[i + 2]!])) tri.push(idx[i]!, idx[i + 1]!, idx[i + 2]!);
  }
  const map = new Int32Array(P.length).fill(-1);
  const out: Part = { pos: [], nor: [], col: [], si: [], sw: [], idx: [] };
  const occ = o.occluder ?? sdf, shade = o.shade ?? 0.55;
  keepTriangles(tri, map, out, P, N, shade, occ, o);
  return out;
}
const EDGES: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

/** one geometry from many parts; `skinned` adds the joint attributes */
export function join(parts: Part[], skinned: boolean): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos: number[] = [], nor: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [];
  for (const p of parts) {
    const base = pos.length / 3;
    for (const v of p.pos) pos.push(v); for (const v of p.nor) nor.push(v); for (const v of p.col) col.push(v);
    for (const v of p.si) si.push(v); for (const v of p.sw) sw.push(v); for (const v of p.idx) idx.push(v + base);
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  if (skinned) { g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4)); }
  g.setIndex(idx);
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
export const triangles = (parts: Part[]) => parts.reduce((a, p) => a + p.idx.length / 3, 0);

/* ---------------- lighter meshes ---------------- */
/** Removes corners where the surface is flat enough, down to about `keep` of the triangles. Kept corners stay exactly where they
    were, with their normals and joint weights; bends, colour borders and open edges keep their density. */
export const slim = (p: Part, keep: number): Part => shape(() => slimNow(p, keep));
function slimNow(p: Part, keep: number): Part {
  const n = p.pos.length / 3, F = p.idx.slice(), nf = F.length / 3, dead = new Uint8Array(nf), of: number[][] = Array.from({ length: n }, () => []), P = p.pos, N = p.nor;
  const Q = new Float64Array(n * 10), lock = new Uint8Array(n), ec = new Map<number, number>();
  const nrm = (a: number, b: number, c: number, out: number[]) => {
    const ux = P[b * 3]! - P[a * 3]!, uy = P[b * 3 + 1]! - P[a * 3 + 1]!, uz = P[b * 3 + 2]! - P[a * 3 + 2]!, vx = P[c * 3]! - P[a * 3]!, vy = P[c * 3 + 1]! - P[a * 3 + 1]!, vz = P[c * 3 + 2]! - P[a * 3 + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); out[0] = x / (l || 1); out[1] = y / (l || 1); out[2] = z / (l || 1); return l;
  };
  const m = [0, 0, 0], m2 = [0, 0, 0];
  for (let f = 0; f < nf; f++) {
    const a = F[f * 3]!, b = F[f * 3 + 1]!, c = F[f * 3 + 2]!; nrm(a, b, c, m);
    const d = -(m[0]! * P[a * 3]! + m[1]! * P[a * 3 + 1]! + m[2]! * P[a * 3 + 2]!), q = [m[0]! * m[0]!, m[0]! * m[1]!, m[0]! * m[2]!, m[0]! * d, m[1]! * m[1]!, m[1]! * m[2]!, m[1]! * d, m[2]! * m[2]!, m[2]! * d, d * d];
    for (const v of [a, b, c]) { of[v]!.push(f); for (let i = 0; i < 10; i++) Q[v * 10 + i]! += q[i]!; }
    for (const [u, v] of [[a, b], [b, c], [c, a]] as const) { const k = Math.min(u, v) * n + Math.max(u, v); ec.set(k, (ec.get(k) ?? 0) + 1); }
  }
  for (const [k, c] of ec) if (c !== 2) { lock[Math.floor(k / n)] = 1; lock[k % n] = 1; }
  const err = (a: number, b: number, v: number) => { let e = 0; const x = P[v * 3]!, y = P[v * 3 + 1]!, z = P[v * 3 + 2]!; for (const o of [a * 10, b * 10]) e += Q[o]! * x * x + 2 * Q[o + 1]! * x * y + 2 * Q[o + 2]! * x * z + 2 * Q[o + 3]! * x + Q[o + 4]! * y * y + 2 * Q[o + 5]! * y * z + 2 * Q[o + 6]! * y + Q[o + 7]! * z * z + 2 * Q[o + 8]! * z + Q[o + 9]!; return Math.max(0, e); };
  const differ = (a: number, b: number) => {
    let w = 0; for (let i = 0; i < 4; i++) { const j = p.si[a * 4 + i]!, q = p.sw[a * 4 + i]!; let r = 0; for (let k = 0; k < 4; k++) if (p.si[b * 4 + k] === j) r += p.sw[b * 4 + k]!; w += Math.abs(q - r); }
    const c = Math.abs(p.col[a * 3]! - p.col[b * 3]!) + Math.abs(p.col[a * 3 + 1]! - p.col[b * 3 + 1]!) + Math.abs(p.col[a * 3 + 2]! - p.col[b * 3 + 2]!); return w * w * 0.03 + c * c * 0.12;
  };
  let live = nf; const goal = nf * keep, touched = new Int32Array(n).fill(-1);
  for (let pass = 0; pass < 14 && live > goal; pass++) {
    const list: [number, number, number][] = [];
    for (let v = 0; v < n; v++) if (!lock[v] && of[v]!.length) {
      let best = Infinity, to = -1;
      for (const f of of[v]!) for (let i = 0; i < 3; i++) { const u = F[f * 3 + i]!; if (u === v) continue; const l2 = (P[u * 3]! - P[v * 3]!) ** 2 + (P[u * 3 + 1]! - P[v * 3 + 1]!) ** 2 + (P[u * 3 + 2]! - P[v * 3 + 2]!) ** 2, e = err(v, u, u) + l2 * (0.004 + differ(v, u)); if (e < best) { best = e; to = u; } }
      if (to >= 0) list.push([best, v, to]);
    }
    list.sort((a, b) => a[0] - b[0]);
    const cap = list[Math.floor(list.length * 0.45)]?.[0] ?? 0;
    for (const [e, v, u] of list) {
      if (live <= goal || e > cap) break; if (touched[v] === pass || touched[u] === pass) continue;
      const near = new Set<number>(); for (const f of of[u]!) for (let i = 0; i < 3; i++) near.add(F[f * 3 + i]!);
      const both2 = new Set<number>(); for (const f of of[v]!) for (let i = 0; i < 3; i++) { const q = F[f * 3 + i]!; if (q !== u && q !== v && near.has(q)) both2.add(q); }
      if (both2.size !== 2) continue;
      let ok = true;
      for (const f of of[v]!) { const t = [F[f * 3]!, F[f * 3 + 1]!, F[f * 3 + 2]!]; if (t.includes(u)) continue; nrm(t[0]!, t[1]!, t[2]!, m); const w = t.map((q) => (q === v ? u : q)), ar = nrm(w[0]!, w[1]!, w[2]!, m2), dot = m[0]! * m2[0]! + m[1]! * m2[1]! + m[2]! * m2[2]!; if (dot < 0.72 || ar < 1e-7 || Math.max(...[[0, 1], [1, 2], [2, 0]].map(([i, j]) => Math.hypot(P[w[i!]! * 3]! - P[w[j!]! * 3]!, P[w[i!]! * 3 + 1]! - P[w[j!]! * 3 + 1]!, P[w[i!]! * 3 + 2]! - P[w[j!]! * 3 + 2]!))) > 0.13) { ok = false; break; } for (const q of w) if (N[q * 3]! * m2[0]! + N[q * 3 + 1]! * m2[1]! + N[q * 3 + 2]! * m2[2]! < 0.35) { ok = false; break; } if (!ok) break; }
      if (!ok) continue;
      for (const f of of[v]!) { let has = false; for (let i = 0; i < 3; i++) if (F[f * 3 + i] === u) has = true; for (let i = 0; i < 3; i++) touched[F[f * 3 + i]!] = pass; if (has) { dead[f] = 1; live--; for (let i = 0; i < 3; i++) { const q = F[f * 3 + i]!; if (q !== v) of[q] = of[q]!.filter((g) => g !== f); } } else { for (let i = 0; i < 3; i++) if (F[f * 3 + i] === v) F[f * 3 + i] = u; of[u]!.push(f); } }
      of[v] = []; for (let i = 0; i < 10; i++) Q[u * 10 + i]! += Q[v * 10 + i]!; touched[u] = pass;
    }
  }
  const map = new Int32Array(n).fill(-1), out: Part = { pos: [], nor: [], col: [], si: [], sw: [], idx: [] };
  for (let f = 0; f < nf; f++) if (!dead[f]) for (let i = 0; i < 3; i++) {
    const v = F[f * 3 + i]!;
    if (map[v]! < 0) { map[v] = out.pos.length / 3; for (let q = 0; q < 3; q++) { out.pos.push(P[v * 3 + q]!); out.nor.push(N[v * 3 + q]!); out.col.push(p.col[v * 3 + q]!); } for (let q = 0; q < 4; q++) { out.si.push(p.si[v * 4 + q]!); out.sw.push(p.sw[v * 4 + q]!); } }
    out.idx.push(map[v]!);
  }
  return out;
}

