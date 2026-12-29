// @ts-nocheck -- written without noUncheckedIndexedAccess; runs as is
/* Swimming pool: things made of rails, timber and rope.
   Lifeguard chair (hero), rescue post, starting blocks, pool ladder, steps handrail.
   The small shape tools at the top (sweep, pad, shell, …) are shared with facade.ts. */
import * as THREE from "three";
import { lathe, mat, mergeStatic, piece, put, sph, torus } from "../shared/kit";
import type { Piece } from "../shared/kit";

/* ------------------------------------------------ shape tools ------------------------------------------------ */
type V = THREE.Vector3;
export const v3 = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);
/** closed outline with its own shading normals: flat sides stay flat, corners shade round */
export type Profile = { x: number; y: number; nx: number; ny: number }[];

/** Rounded rectangle outline. seg = quads per corner; 1 is enough for timber, 2 to 3 for soft bodies. */
export function rrect(w: number, h: number, r: number, seg = 1): Profile {
  const q = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4), out: Profile = [];
  const cs: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  cs.forEach(([sx, sy], c) => {
    for (let i = 0; i <= seg; i++) {
      const a = (c + i / seg) * (Math.PI / 2), nx = Math.cos(a), ny = Math.sin(a);
      out.push({ x: sx * (w / 2 - q) + nx * q, y: sy * (h / 2 - q) + ny * q, nx, ny });
    }
  });
  return out;
}
export function round(r: number, n = 8): Profile {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, nx = Math.cos(a), ny = Math.sin(a); return { x: nx * r, y: ny * r, nx, ny }; });
}

function build(pos: number[], nor: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  return g;
}

export interface SweepOpts {
  /** direction the outline's y points to at the start */ up?: V;
  /** rounding of both ends, 0 = open ends that disappear in another part */ cap?: number;
  /** false: only the far end is rounded, the near end sits inside another part */ both?: boolean;
  /** steps of that rounding */ capSeg?: number;
  /** the path is a loop (don't repeat the first point) */ closed?: boolean;
  /** size of the outline along the path, t = 0..1 */ size?: (t: number) => [number, number];
}
/** Push a profile along a path: timber, tubes, slats, ropes, rims. */
export function sweep(path: V[], prof: Profile, o: SweepOpts = {}): THREE.BufferGeometry {
  const n = path.length, m = prof.length, closed = !!o.closed, cap = o.cap ?? 0, cs = o.capSeg ?? 1;
  const T: V[] = path.map((p, i) => {
    const a = closed ? path[(i + n - 1) % n] : path[Math.max(0, i - 1)], b = closed ? path[(i + 1) % n] : path[Math.min(n - 1, i + 1)];
    const d0 = p.clone().sub(a), d1 = b.clone().sub(p);
    if (d0.lengthSq() < 1e-12) return d1.normalize(); if (d1.lengthSq() < 1e-12) return d0.normalize();
    return d0.normalize().add(d1.normalize()).normalize();
  });
  const len: number[] = [0]; for (let i = 1; i < n; i++) len.push(len[i - 1] + path[i].distanceTo(path[i - 1]));
  let up = (o.up ?? v3(0, 1, 0)).clone();
  if (Math.abs(up.clone().normalize().dot(T[0])) > 0.97) up = v3(0, 0, 1).addScaledVector(T[0], -T[0].z);
  const pos: number[] = [], nor: number[] = [], idx: number[] = []; let rings = 0;
  const ring = (c: V, t: V, X: V, Y: V, inset: number, mix: number, s: [number, number]) => {
    for (const q of prof) {
      const px = q.x * s[0] - q.nx * inset, py = q.y * s[1] - q.ny * inset;
      pos.push(c.x + X.x * px + Y.x * py, c.y + X.y * px + Y.y * py, c.z + X.z * px + Y.z * py);
      const k = Math.sqrt(Math.max(0, 1 - mix * mix)), nn = v3(0, 0, 0).addScaledVector(X, q.nx * k).addScaledVector(Y, q.ny * k).addScaledVector(t, mix).normalize();
      nor.push(nn.x, nn.y, nn.z);
    }
    rings++;
  };
  const face = (c: V, t: V, r: number, flip: boolean) => {
    const base = pos.length / 3, from = r * m;
    for (let j = 0; j < m; j++) { pos.push(pos[(from + j) * 3], pos[(from + j) * 3 + 1], pos[(from + j) * 3 + 2]); nor.push(t.x * (flip ? -1 : 1), t.y * (flip ? -1 : 1), t.z * (flip ? -1 : 1)); }
    for (let j = 1; j < m - 1; j++) flip ? idx.push(base, base + j + 1, base + j) : idx.push(base, base + j, base + j + 1);
  };
  const ends: (() => void)[] = [];
  for (let i = 0; i < n; i++) {
    const t = T[i], X = new THREE.Vector3().crossVectors(up, t).normalize(), Y = new THREE.Vector3().crossVectors(t, X); up = Y.clone();
    const s = o.size ? o.size(closed ? i / n : len[i] / len[n - 1]) : ([1, 1] as [number, number]);
    if (!closed && cap > 0 && i === 0 && o.both !== false) { const r0 = rings; for (let c = 0; c < cs; c++) { const a = (c / cs) * (Math.PI / 2); ring(path[0].clone().addScaledVector(t, cap * (1 - Math.cos(a)) * (cs > 1 ? 1 : 0)), t, X, Y, cap * (1 - Math.sin(a)), -Math.cos(a), s); } ring(path[0].clone().addScaledVector(t, cap), t, X, Y, 0, 0, s); ends.push(() => face(path[0], t, r0, true)); }
    else if (!closed && cap > 0 && i === n - 1) { ring(path[i].clone().addScaledVector(t, -cap), t, X, Y, 0, 0, s); for (let c = cs - 1; c >= 0; c--) { const a = (c / cs) * (Math.PI / 2); ring(path[i].clone().addScaledVector(t, -cap * (1 - Math.cos(a)) * (cs > 1 ? 1 : 0)), t, X, Y, cap * (1 - Math.sin(a)), Math.cos(a), s); } const r1 = rings - 1; ends.push(() => face(path[i], t, r1, false)); }
    else ring(path[i], t, X, Y, 0, 0, s);
  }
  for (let r = 0; r < (closed ? rings : rings - 1); r++) for (let j = 0; j < m; j++) {
    const a = r * m + j, b = r * m + ((j + 1) % m), q = ((r + 1) % rings) * m, c = q + j, d = q + ((j + 1) % m);
    idx.push(a, b, c, b, d, c);
  }
  ends.forEach((f) => f());
  return build(pos, nor, idx);
}
/** Polyline with rounded bends: straight runs cost one segment, bends `seg`. */
export function bend(pts: V[], r: number | number[], segs: number | number[] = 5): V[] {
  const out: V[] = [pts[0].clone()];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i].clone().sub(pts[i - 1]), b = pts[i + 1].clone().sub(pts[i]), la = a.length(), lb = b.length(); a.normalize(); b.normalize();
    const seg = Array.isArray(segs) ? segs[i - 1] : segs, half = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1)) / 2, want = (Array.isArray(r) ? r[i - 1] : r) * Math.tan(half), k = Math.min(want, la * 0.49, lb * 0.49);
    if (k < 1e-5) { out.push(pts[i].clone()); continue; }
    const p0 = pts[i].clone().addScaledVector(a, -k), p2 = pts[i].clone().addScaledVector(b, k), R = k / Math.tan(half);
    const c = pts[i].clone().add(b.clone().sub(a).normalize().multiplyScalar(R / Math.cos(half))), u = p0.clone().sub(c), w = a.clone();
    for (let s = 0; s <= seg; s++) { const g = (s / seg) * half * 2; out.push(s === seg ? p2 : c.clone().addScaledVector(u, Math.cos(g)).addScaledVector(w, R * Math.sin(g))); }
  }
  out.push(pts[pts.length - 1].clone());
  return out;
}
export const arc = (c: [number, number], r: number, a0: number, a1: number, n: number, z = 0, ry = r): V[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return v3(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * ry, z); });

/** Soft cushion or slab lying flat, bottom at y = 0, domed top. */
export function pad(w: number, d: number, h: number, r: number, edge = h * 0.45, dome = 0.012, seg = 3, bottom = true): THREE.BufferGeometry {
  const p = rrect(w, d, r, seg), m = p.length, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const rows: [number, number, number][] = [[edge * 0.8, 0, -1], [0, edge * 0.7, -0.1], [0, h - edge, 0.05], [edge * 0.3, h - edge * 0.3, 0.7], [edge, h, 0.97]];
  for (const [ins, y, ny] of rows) for (const q of p) { const k = Math.sqrt(1 - ny * ny); pos.push(q.x - q.nx * ins, y, -(q.y - q.ny * ins)); nor.push(q.nx * k, ny, -q.ny * k); }
  for (const q of p) { pos.push((q.x - q.nx * edge) * 0.5, h + dome * 0.8, -(q.y - q.ny * edge) * 0.5); nor.push(0, 1, 0); }
  pos.push(0, h + dome, 0); nor.push(0, 1, 0);
  const R = rows.length + 1;
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + ((j + 1) % m); idx.push(a, b, a + m, b, b + m, a + m); }
  for (let j = 0; j < m; j++) idx.push((R - 1) * m + j, (R - 1) * m + ((j + 1) % m), R * m);
  if (bottom) for (let j = 1; j < m - 1; j++) idx.push(0, j + 1, j);
  return build(pos, nor, idx);
}

/** Thin curved cloth with a real thickness. f gives the outer face; the outside is dF/du x dF/dv. */
export function shell(nu: number, nv: number, f: (u: number, v: number) => V, thick: number, edges = "v1", inside = true): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], P: V[][] = [], N: V[][] = [], e = 1e-3;
  for (let j = 0; j <= nv; j++) { P.push([]); N.push([]); for (let i = 0; i <= nu; i++) {
    const u = i / nu, w = j / nv, uu = THREE.MathUtils.clamp(u, e, 1 - e), ww = THREE.MathUtils.clamp(w, e, 1 - e);
    P[j].push(f(u, w)); const du = f(uu + e, ww).sub(f(uu - e, ww)), dv = f(uu, ww + e).sub(f(uu, ww - e)); N[j].push(du.cross(dv).normalize());
  } }
  const side = (s: number) => { const base = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = P[j][i].clone().addScaledVector(N[j][i], s < 0 ? -thick : 0), q = N[j][i]; pos.push(p.x, p.y, p.z); nor.push(q.x * s, q.y * s, q.z * s); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; const t = s > 0 ? [[a, b, c], [b, d, c]] : [[a, c, b], [b, c, d]];
      for (const k of t) { const A = v3(pos[k[0] * 3], pos[k[0] * 3 + 1], pos[k[0] * 3 + 2]), B = v3(pos[k[1] * 3], pos[k[1] * 3 + 1], pos[k[1] * 3 + 2]), D = v3(pos[k[2] * 3], pos[k[2] * 3 + 1], pos[k[2] * 3 + 2]); if (B.sub(A).cross(D.sub(A)).lengthSq() > 1e-14) idx.push(...k); } } };
  side(1); if (inside) side(-1);
  const rim = (line: [number, number][], out: (j: number, i: number) => V, flip: boolean) => { const base = pos.length / 3;
    for (const [j, i] of line) { const p = P[j][i], q = p.clone().addScaledVector(N[j][i], -thick), o = out(j, i); pos.push(p.x, p.y, p.z, q.x, q.y, q.z); nor.push(o.x, o.y, o.z, o.x, o.y, o.z); }
    for (let k = 0; k < line.length - 1; k++) { const a = base + k * 2; flip ? idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } };
  const I = [...Array(nu + 1).keys()], J = [...Array(nv + 1).keys()];
  if (edges.includes("v1")) rim(I.map((i) => [nv, i]), (_, i) => P[nv][i].clone().sub(P[nv - 1][i]).normalize(), false);
  if (edges.includes("v0")) rim(I.map((i) => [0, i]), (_, i) => P[0][i].clone().sub(P[1][i]).normalize(), true);
  if (edges.includes("u0")) rim(J.map((j) => [j, 0]), (j) => P[j][0].clone().sub(P[j][1]).normalize(), false);
  if (edges.includes("u1")) rim(J.map((j) => [j, nu]), (j) => P[j][nu].clone().sub(P[j][nu - 1]).normalize(), true);
  return build(pos, nor, idx);
}

/** Straight timber between two points. */
export const bar = (a: V, b: V, w: number, h: number, o: { r?: number; cap?: number; both?: boolean; up?: V } = {}) => sweep([a, b], rrect(w, h, o.r ?? Math.min(w, h) * 0.32), { up: o.up, cap: o.cap ?? 0, both: o.both });
/** Turned foot plate of a steel post. */
export const flange = (r: number) => lathe([[r, 0], [r, 0.008], [r * 0.82, 0.022], [r * 0.5, 0.03], [0, 0.03]], 12);

/* ------------------------------------------------ rescue things ------------------------------------------------ */
/** Life ring in the xy plane, looking along +Z. Four bound bands and a loose rope in four swags. */
function lifeRing(g: THREE.Object3D, R: number, r: number, fine = false): void {
  const red = mat("terracotta", "satin"), white = mat("cream", "matte"), sides = fine ? 8 : 7;
  put(g, torus(R, r, sides, fine ? 25 : 24), red);
  for (let i = 0; i < 4; i++) {
    const a = 45 + i * 90, half = 12;
    put(g, sweep(arc([0, 0], R, a - half, a + half, 1), round(r * 1.14, sides), { cap: r * 0.15, up: v3(0, 0, 1) }), white);
    const p0 = a + 4, p1 = a + 86, n = 5, rope: V[] = [];
    for (let k = 0; k <= n; k++) { const t = k / n, th = ((p0 + (p1 - p0) * t) * Math.PI) / 180, rr = R + r * 1.1 + Math.sin(Math.PI * t) * r * 0.5 - (k === 0 || k === n ? r * 0.35 : 0); rope.push(v3(Math.cos(th) * rr, Math.sin(th) * rr, 0)); }
    put(g, sweep(rope, round(r * 0.2, 4), { up: v3(0, 0, 1) }), white);
  }
}

/** Torpedo buoy, axis along y, nose down, about 0.52 long. */
function rescueCan(g: THREE.Object3D): void {
  const red = mat("terracotta", "satin"), white = mat("cream", "matte");
  put(g, lathe([[0, -0.27], [0.045, -0.25], [0.074, -0.18], [0.084, -0.07], [0.084, 0.1], [0.07, 0.19], [0.038, 0.23], [0, 0.235]], 11), red);
  for (const y of [-0.1, 0.12]) put(g, lathe([[0.082, -0.022], [0.089, 0], [0.082, 0.022]], 11), white, { at: [0, y, 0] });
  for (const s of [-1, 1]) put(g, sweep(bend([v3(0, 0.07, s * 0.07), v3(0, 0.07, s * 0.128), v3(0, -0.05, s * 0.128), v3(0, -0.05, s * 0.07)], 0.035, 2), round(0.014, 5), { up: v3(1, 0, 0) }), red);
}

/* ------------------------------------------------ lifeguard chair ------------------------------------------------ */
export function buildGuardChair(): Piece {
  const g = new THREE.Group();
  const white = mat("porcelain", "satin"), wood = mat("oak", "satin"), steel = mat("steel", "metal"), soft = mat("apricot", "fabric"), cream = mat("cream", "matte"), red = mat("terracotta", "satin");
  const X = v3(1, 0, 0), Z = v3(0, 0, 1);
  // side frames: two bent timbers each. The front leg runs on into the arm, the rear leg into the back.
  const KY = 1.2, xAt = (y: number) => 0.36 + 0.185 * (1 - y / KY), fz = (y: number) => 0.5 - 0.25 * (y / KY), rz = (y: number) => -0.57 + 0.305 * (y / KY);
  const leg = rrect(0.112, 0.074, 0.024), taper = (t: number): [number, number] => [1.08 - 0.2 * t, 1.05 - 0.1 * t];
  for (const s of [-1, 1]) {
    put(g, sweep(bend([v3(s * xAt(0.02), 0.02, fz(0.02)), v3(s * 0.36, KY, fz(KY)), v3(s * 0.36, 1.585, 0.2), v3(s * 0.36, 1.6, -0.33)], [0.5, 0.11], [2, 4]), leg, { up: X, size: taper }), white);
    put(g, sweep(bend([v3(s * xAt(0.02), 0.02, rz(0.02)), v3(s * 0.36, KY, rz(KY)), v3(s * 0.36, 1.95, -0.4)], 0.6, 3), leg, { up: X, cap: 0.02, both: false, size: taper }), white);
    for (const z of [fz(0), rz(0)]) put(g, sweep([v3(s * xAt(0), 0, z), v3(s * xAt(0), 0.056, z)], rrect(0.146, 0.106, 0.036), { cap: 0.014, both: false, up: X }), white);
    // arm pad
    put(g, sweep([v3(s * 0.36, 1.652, -0.33), v3(s * 0.36, 1.652, 0.245)], rrect(0.112, 0.036, 0.015), { cap: 0.014, both: false, size: (t) => [0.78 + 0.22 * t, 1] }), wood);
    // rails: the upper one carries the foot platform
    put(g, bar(v3(s * 0.345, 0.888, rz(0.888) + 0.01), v3(s * 0.345, 0.888, 0.6), 0.046, 0.07, { cap: 0.014, both: false }), white);
    put(g, bar(v3(s * xAt(0.34), 0.34, rz(0.34)), v3(s * xAt(0.34), 0.34, fz(0.34)), 0.046, 0.066), white);
    put(g, bar(v3(s * 0.345, 1.185, rz(KY)), v3(s * 0.345, 1.185, fz(KY)), 0.046, 0.07), white);
  }
  // back X brace, low back rail
  for (const s of [-1, 1]) put(g, bar(v3(-s * xAt(0.2), 0.2, rz(0.2) - 0.012 * s), v3(s * xAt(0.83), 0.83, rz(0.83) - 0.012 * s), 0.058, 0.03, { up: Z }), white);
  put(g, bar(v3(-xAt(0.888), 0.888, rz(0.888)), v3(xAt(0.888), 0.888, rz(0.888)), 0.05, 0.07), white);
  put(g, bar(v3(-0.36, 1.185, fz(KY)), v3(0.36, 1.185, fz(KY)), 0.05, 0.07), white);
  put(g, bar(v3(-0.36, 1.185, rz(KY)), v3(0.36, 1.185, rz(KY)), 0.05, 0.07), white);
  // seat slats with a longer nose slat, cushion
  for (const z of [-0.2, -0.108, -0.016, 0.076, 0.168]) put(g, bar(v3(-0.33, 1.236, z), v3(0.33, 1.236, z), 0.078, 0.032), wood);
  put(g, bar(v3(-0.42, 1.236, 0.318), v3(0.42, 1.236, 0.318), 0.078, 0.036, { cap: 0.014 }), wood);
  put(g, bar(v3(-0.33, 1.236, 0.25), v3(0.33, 1.236, 0.25), 0.05, 0.032), wood);
  put(g, pad(0.58, 0.5, 0.088, 0.1, 0.036, 0.012, 3, false), soft, { at: [0, 1.25, 0.03] });
  // back: three slats bent around the guard, the top one with a crown
  const slat = (y: number, h: number, crown: number, z: number) => { const n = 5, p: V[] = []; for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1; p.push(v3(u * 0.35, y + crown * 0.5 * (1 - u * u), z - 0.075 * (1 - u * u))); } return sweep(p, rrect(0.034, h, 0.014), { size: (t) => [1, 1 + (crown / h) * (1 - (t * 2 - 1) ** 2)] }); };
  put(g, slat(1.46, 0.095, 0, -0.31), wood); put(g, slat(1.61, 0.095, 0, -0.337), wood); put(g, slat(1.8, 0.14, 0.09, -0.372), wood);
  // foot platform and ladder
  for (const z of [0.385, 0.478, 0.571]) put(g, bar(v3(-0.4, 0.932, z), v3(0.4, 0.932, z), 0.082, 0.036, { cap: 0.014 }), wood);
  const lz = (y: number) => 0.62 - 0.05 * (y / 0.91);
  for (const s of [-1, 1]) {
    put(g, bar(v3(s * 0.235, 0, lz(0)), v3(s * 0.235, 0.915, lz(0.915)), 0.07, 0.046, { up: X }), white);
    put(g, sweep(bend([v3(s * 0.24, 0.33, 0.605), v3(s * 0.292, 0.33, 0.632), v3(s * 0.302, 1.43, 0.638), v3(s * 0.36, 1.43, 0.225)], [0.04, 0.15], [2, 4]), round(0.018, 6), { up: X }), steel);
  }
  for (const y of [0.17, 0.355, 0.54, 0.725]) put(g, bar(v3(-0.225, y, lz(y)), v3(0.225, y, lz(y)), 0.078, 0.042, { r: 0.019 }), wood);
  // parasol on a bent pole behind the back; it leans back so the guard stays in view
  put(g, sweep(bend([v3(0, 0.86, -0.378), v3(0, 1.2, -0.475), v3(0, 2.33, -0.5), v3(0, 2.49, -0.28)], [0.4, 0.13], [2, 3]), round(0.022, 7), { up: X }), steel);
  put(g, bar(v3(0, 1.84, -0.44), v3(0, 1.84, -0.52), 0.07, 0.05, { cap: 0.012, both: false, up: v3(0, 1, 0) }), white);
  const top = new THREE.Group(); top.position.set(0, 2.35, -0.265); top.rotation.x = -0.24; g.add(top);
  const N = 8, R = 0.48, H = 0.19;
  const dome = (i: number) => (u: number, v: number) => { const a = ((i + u) / N) * Math.PI * 2, puff = Math.sin(Math.PI * u) * 0.022 * v, r = R * Math.sin(v * 1.35) / Math.sin(1.35) + puff * 0.6; return v3(Math.cos(a) * r, H * (Math.cos(v * 1.35) - Math.cos(1.35)) / (1 - Math.cos(1.35)) + puff, -Math.sin(a) * r); };
  for (let i = 0; i < N; i++) {
    const m = i % 2 ? cream : soft, d = dome(i);
    put(top, shell(4, 4, (u, w) => d(u, 1 - w), 0.012, "", false), m);
    put(top, shell(2, 2, (u, w) => d(1 - u, 1 - w).add(v3(0, -0.016, 0)), 0.012, "", false), m);
    put(top, shell(4, 1, (u, w) => { const p = d(1 - u, 1); p.y -= w * (0.04 + 0.062 * Math.sin(Math.PI * u) ** 0.8); p.x *= 1 + w * 0.012; p.z *= 1 + w * 0.012; return p; }, 0.012, "v1"), m);
  }
  // mast with a small pennant on the crown
  put(top, lathe([[0.05, -0.014], [0.046, 0.004], [0.016, 0.016], [0.011, 0.03], [0.011, 0.158], [0.018, 0.162], [0, 0.178]], 5), wood, { at: [0, H, 0] });
  put(top, shell(5, 2, (u, w) => v3(0.004 + u * 0.2, H + 0.15 - 0.05 * u - w * 0.1 * (1 - u * 0.96), Math.sin(u * 5.2) * 0.02 * u), 0.012, "v1"), red);
  // rescue ring on the right, torpedo buoy on the left
  const ring = new THREE.Group(); ring.position.set(0.54, 0.74, -0.06); ring.rotation.set(0, Math.PI / 2, 0.15); g.add(ring);
  lifeRing(ring, 0.2, 0.062);
  put(g, bar(v3(0.36, 0.888, -0.06), v3(0.6, 0.905, -0.06), 0.03, 0.03, { cap: 0.01, both: false }), wood);
  const can = new THREE.Group(); can.position.set(-0.55, 0.62, -0.05); can.rotation.z = -0.15; g.add(can); rescueCan(can);
  put(can, sweep([v3(0, 0.2, 0.03), v3(0, 0.29, 0.022), v3(0, 0.315, 0), v3(0, 0.29, -0.022), v3(0, 0.2, -0.03)], round(0.009, 4), { up: X }), cream);
  put(g, bar(v3(-0.36, 0.888, -0.05), v3(-0.61, 0.905, -0.05), 0.03, 0.03, { cap: 0.01, both: false }), wood);
  mergeStatic(g);
  return piece("guard-chair", g, { label: "救生員", footprint: [1.25, 1.35], height: 2.7, anchors: [{ name: "guard", at: [0, 1.35, 0.03], facing: 0, pose: "sit", approach: [0, 1.0] }] });
}

/* ------------------------------------------------ rescue post ------------------------------------------------ */
export function buildRescuePost(): Piece {
  const g = new THREE.Group();
  const white = mat("porcelain", "satin"), wood = mat("oak", "satin"), steel = mat("steel", "metal"), red = mat("terracotta", "satin");
  // weighted foot, tapering post, turned cap
  put(g, pad(0.4, 0.4, 0.075, 0.13, 0.03, 0.006, 3, false), white);
  put(g, lathe([[0.125, 0], [0.13, 0.018], [0.116, 0.036], [0.06, 0.042]], 14), wood, { at: [0, 0.074, 0] });
  put(g, sweep([v3(0, 0.1, 0), v3(0, 1.235, 0)], rrect(0.13, 0.11, 0.038, 2), { up: v3(0, 0, 1), cap: 0.016, both: false, size: (t) => [1.08 - 0.16 * t, 1.08 - 0.16 * t] }), white);
  put(g, lathe([[0.04, 0], [0.034, 0.024], [0.054, 0.052], [0.06, 0.08], [0.045, 0.111], [0, 0.126]], 11), red, { at: [0, 1.228, 0] });
  // life ring resting on a wooden saddle
  put(g, sweep([v3(-0.12, 0.977, 0.075), v3(0, 0.992, 0.075), v3(0.12, 0.977, 0.075)], rrect(0.1, 0.034, 0.014), { cap: 0.013 }), wood);
  const ring = new THREE.Group(); ring.position.set(0, 0.83, 0.122); ring.rotation.x = -0.06; g.add(ring); lifeRing(ring, 0.2, 0.058, true);
  // rescue hook: a pole with a wide crook turned outwards, held by two clips
  const cx = 0.225, cy = 1.16, cr = 0.09;
  put(g, sweep([v3(cx - cr, 0.09, -0.07), ...arc([cx, cy], cr, 180, -50, 8, -0.07)], round(0.0155, 6), { up: v3(0, 0, 1) }), steel);
  put(g, sph(0.026, 8, 5), red, { at: [cx + Math.cos(-0.873) * cr, cy + Math.sin(-0.873) * cr, -0.07] });
  for (const y of [0.36, 1.0]) put(g, bar(v3(0.04, y, -0.05), v3(0.162, y, -0.066), 0.056, 0.04, { cap: 0.012, both: false, up: v3(0, 1, 0) }), wood);
  mergeStatic(g);
  return piece("rescue-post", g, { footprint: [0.4, 0.4], height: 1.35, anchors: [] });
}

/* ------------------------------------------------ starting block ------------------------------------------------ */
export type LaneNo = 1 | 2 | 3 | 4 | 5;
/** Chunky numeral 1 to 5 in the xy plane, one unit high, front towards +Z. */
function numeral(g: THREE.Object3D, n: LaneNo, h: number, m: THREE.Material, at: [number, number, number], rot: [number, number, number]): void {
  const o = new THREE.Group(); o.position.set(...at); o.rotation.set(...rot); g.add(o);
  const w = 0.21 * h, d = 0.024, p = (x: number, y: number) => v3(x * h, y * h, 0);
  const line = (pts: V[]) => put(o, sweep(pts, rrect(w, d * 2, d * 0.62), { up: v3(0, 0, 1), cap: d * 0.6 }), m);
  const c = (x: number, y: number, r: number, a: number, b: number, k: number) => arc([x * h, y * h], r * h, a, b, k);
  if (n === 1) { line([p(-0.2, 0.2), p(0.055, 0.4)]); line([p(0.04, 0.5), p(0.04, -0.5)]); }
  if (n === 2) { line([...c(0, 0.18, 0.22, 170, -28, 8), ...bend([p(0.17, 0.03), p(-0.22, -0.4)], 0.01)]); line([p(-0.3, -0.4), p(0.31, -0.4)]); }
  if (n === 3) { line(c(-0.02, 0.2, 0.2, 155, -95, 7)); line(c(-0.02, -0.18, 0.22, 95, -155, 7)); }
  if (n === 5) { line([p(0.28, 0.41), p(-0.24, 0.41)]); line([p(-0.2, 0.5), p(-0.22, -0.02)]); line([p(-0.3, 0.07), p(0.03, 0.07)]); line(c(-0.02, -0.17, 0.24, 80, -150, 8)); }
  if (n === 4) { line([p(0.1, 0.45), p(-0.27, -0.14)]); line([p(-0.34, -0.17), p(0.32, -0.17)]); line([p(0.11, 0.5), p(0.11, -0.5)]); }
}

/** Starting block for one lane. `read` turns the number on the pad around y: 0 = reads from the front (+Z) of the block;
    pass `-block.rotation.y` to make it read upright from the place's +Z side however the block is turned. */
export function buildStartBlock(n: LaneNo = 1, read = 0): Piece {
  const g = new THREE.Group();
  const white = mat("porcelain", "satin"), blue = mat("denim", "matte"), steel = mat("steel", "metal"), soft = mat("sky", "matte");
  // moulded pedestal: a wide foot, a waist, a flared neck
  const body = rrect(0.38, 0.4, 0.085, 3), rows: [number, number, number][] = [[0, 1.1, 1.1], [0.035, 1.1, 1.1], [0.07, 0.98, 1], [0.15, 0.84, 0.96], [0.24, 0.84, 0.95], [0.3, 0.92, 0.96], [0.335, 0.98, 0.97]];
  put(g, pedestal(body, rows), white);
  // sloping top
  const top = new THREE.Group(); top.position.set(0, 0.325, 0.005); top.rotation.x = 0.13; g.add(top);
  put(top, pad(0.42, 0.52, 0.065, 0.075, 0.026, 0), white);
  put(top, pad(0.37, 0.36, 0.022, 0.055, 0.012, 0), blue, { at: [0, 0.06, 0.06] });
  // raised heel rest at the back
  put(top, sweep([v3(-0.17, 0.085, -0.195), v3(0.17, 0.085, -0.195)], wedge(), { cap: 0.03, capSeg: 2, up: v3(0, 1, 0) }), soft);
  numeral(top, n, 0.27, white, [0, 0.084, 0.062], [-Math.PI / 2, 0, read]);
  numeral(g, n, 0.19, blue, [0, 0.19, -0.19], [0, Math.PI, 0]);
  // side handles
  for (const s of [-1, 1]) put(g, sweep(bend([v3(s * 0.18, 0.31, 0.17), v3(s * 0.236, 0.31, 0.17), v3(s * 0.236, 0.325, -0.1), v3(s * 0.18, 0.325, -0.1)], 0.035, 3), round(0.0135, 7), { up: v3(0, 1, 0) }), steel);
  mergeStatic(g);
  return piece(`start-block-${n}`, g, { footprint: [0.5, 0.55], height: 0.5, anchors: [{ name: "dive", at: [0, 0.405, 0.06], facing: 0, pose: "stand", approach: [0, -0.56] }] });
}
/** cross-section of the heel rest: a rounded ramp */
function wedge(): Profile {
  const pts: [number, number][] = [[0.05, -0.02], [0.05, 0.0], [-0.02, 0.058], [-0.045, 0.062], [-0.056, 0.045], [-0.056, -0.02]];
  return pts.map(([x, y], i) => { const a = pts[(i + 5) % 6], b = pts[(i + 1) % 6], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty); return { x: -x, y, nx: -ty / l, ny: -tx / l }; }).reverse();
}
/** Upright body from one outline scaled per level: rows = [y, scale x, scale z]. */
export function pedestal(prof: Profile, rows: [number, number, number][]): THREE.BufferGeometry {
  const m = prof.length, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  rows.forEach(([y, sx, sz], i) => {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)], dy = b[0] - a[0];
    for (const q of prof) { const slope = -((b[1] - a[1]) * q.x * q.nx + (b[2] - a[2]) * q.y * q.ny) / dy, nn = v3(q.nx, slope, -q.ny).normalize(); pos.push(q.x * sx, y, -q.y * sz); nor.push(nn.x, nn.y, nn.z); }
    if (i) for (let j = 0; j < m; j++) { const c = (i - 1) * m + j, d = (i - 1) * m + ((j + 1) % m); idx.push(c, d, c + m, d, d + m, c + m); }
  });
  return build(pos, nor, idx);
}

/* ------------------------------------------------ steel in the water ------------------------------------------------ */
/** Pool ladder. Origin on the coping edge at deck level, +Z over the water. */
export function buildLadder(): Piece {
  const g = new THREE.Group(), steel = mat("steel", "metal"), tread = mat("porcelain", "satin"), dark = mat("denim", "matte");
  for (const s of [-1, 1]) {
    const x = s * 0.232;
    const path = [v3(x, 0, -0.3), ...arc([-0.1, 0.42], 0.2, 180, 0, 10).map((p) => v3(x, p.y, p.x)), v3(x, -0.9, 0.1), v3(x, -0.95, 0.06)];
    put(g, sweep(path, round(0.022, 9), { up: v3(1, 0, 0), cap: 0.012 }), steel);
    put(g, flange(0.058), steel, { at: [x, 0, -0.3] });
    put(g, sph(0.034, 10, 7), dark, { at: [x, -0.94, 0.045] });
  }
  for (const y of [-0.24, -0.5, -0.76]) {
    put(g, sweep([v3(-0.215, y, 0.1), v3(0.215, y, 0.1)], rrect(0.105, 0.036, 0.016, 2), { cap: 0.01 }), tread);
    for (const z of [0.075, 0.1, 0.125]) put(g, bar(v3(-0.17, y + 0.02, z), v3(0.17, y + 0.02, z), 0.011, 0.01), dark);
  }
  mergeStatic(g);
  return piece("pool-ladder", g, { footprint: [0.5, 0.36], height: 0.64, anchors: [] });
}

/** Handrail beside the pool steps. Origin on the deck at the pool edge; it walks down along +Z. */
export function buildHandrail(): Piece {
  const g = new THREE.Group(), steel = mat("steel", "metal"), X = v3(1, 0, 0);
  const A = v3(0, 0, -0.12), slope = -0.55 / 1.2;
  // one bent tube: up from the deck, a short level grip, down along the steps, back into the pool floor
  const at = (z: number) => 0.8 + slope * z;
  put(g, sweep(bend([A, v3(0, 0.8, -0.12), v3(0, 0.8, 0.02), v3(0, at(1.08), 1.08), v3(0, -0.6, 1.08)], [0.1, 0.25, 0.13], [5, 2, 5]), round(0.024, 9), { up: X }), steel);
  put(g, sweep([v3(0, 0.48, -0.12), v3(0, 0.48 + slope * 1.2, 1.08)], round(0.016, 7), { up: X }), steel);
  put(g, flange(0.062), steel, { at: [0, 0, -0.12] }); put(g, flange(0.062), steel, { at: [0, -0.6, 1.08] });
  mergeStatic(g);
  return piece("steps-handrail", g, { footprint: [0.12, 1.3], height: 0.83, anchors: [] });
}
