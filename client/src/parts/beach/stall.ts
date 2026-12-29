/* Beach stall, surf rack, signpost and entrance gate. All shapes are built here, no outside models. */
import * as THREE from "three";
import { C, cyl, lathe as latheRaw, mat, mergeStatic, piece, put, type ColorName, type Piece } from "../shared/kit";
import { riverStone } from "./campfire";

type V2 = [number, number];
type V3 = [number, number, number];

/* ------------------------------------------------------------------ geometry helpers */
/** Indexed geometry with the attributes mergeStatic expects. Without `nor` the normals are smoothed over shared corners. */
function mk(pos: number[], idx: number[], nor?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}

/** Box with one soft bevel: 44 triangles, shaded as if the edges were round. */
function chamf(w: number, h: number, d: number, r = 0.02): THREE.BufferGeometry {
  const H: V3 = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const b = Math.min(r, H[0] * 0.98, H[1] * 0.98, H[2] * 0.98);
  const id = (axis: number, sx: number, sy: number, sz: number) => axis * 8 + (sx > 0 ? 1 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 4 : 0);
  for (let a = 0; a < 3; a++) for (let i = 0; i < 8; i++) {
    const s: V3 = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
    for (let c = 0; c < 3; c++) { pos.push(s[c]! * (H[c]! - (c === a ? 0 : b))); nor.push(c === a ? s[c]! : 0); }
  }
  const P = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (a: number, b2: number, c: number) => {
    const A = P(a), n = P(b2).sub(A).cross(P(c).sub(A)), m = P(a).add(P(b2)).add(P(c));
    if (n.dot(m) > 0) idx.push(a, b2, c); else idx.push(a, c, b2);
  };
  const quad = (a: number, b2: number, c: number, d2: number) => { tri(a, b2, c); tri(a, c, d2); };
  const S = [-1, 1];
  for (const s of S) {
    quad(id(0, s, -1, -1), id(0, s, 1, -1), id(0, s, 1, 1), id(0, s, -1, 1));
    quad(id(1, -1, s, -1), id(1, 1, s, -1), id(1, 1, s, 1), id(1, -1, s, 1));
    quad(id(2, -1, -1, s), id(2, 1, -1, s), id(2, 1, 1, s), id(2, -1, 1, s));
    for (const t of S) {
      quad(id(0, s, t, -1), id(0, s, t, 1), id(1, s, t, 1), id(1, s, t, -1));
      quad(id(0, s, -1, t), id(0, s, 1, t), id(2, s, 1, t), id(2, s, -1, t));
      quad(id(1, -1, s, t), id(1, 1, s, t), id(2, 1, s, t), id(2, -1, s, t));
      for (const u of S) tri(id(0, s, t, u), id(1, s, t, u), id(2, s, t, u));
    }
  }
  return mk(pos, idx, nor);
}

const turned = new Map<string, THREE.BufferGeometry>();
/** Turned shape without the empty triangles at the poles. */
function lathe(pts: V2[], seg: number): THREE.BufferGeometry {
  const key = `${pts}|${seg}`; let g = turned.get(key);
  if (!g) {
    g = latheRaw(pts, seg).clone(); const P = g.getAttribute("position"), I = Array.from(g.index!.array), keep: number[] = [];
    const same = (a: number, b: number) => Math.abs(P.getX(a) - P.getX(b)) + Math.abs(P.getY(a) - P.getY(b)) + Math.abs(P.getZ(a) - P.getZ(b)) < 1e-6;
    for (let i = 0; i < I.length; i += 3) { const a = I[i]!, b = I[i + 1]!, c = I[i + 2]!; if (!same(a, b) && !same(b, c) && !same(a, c)) keep.push(a, b, c); }
    g.setIndex(keep); turned.set(key, g);
  }
  return g;
}

/** Tube along a path with a radius per point; rounded ends. */
function tube(path: V3[], r: number | number[], seg = 8, capA = true, capB = true, flute = 1, closed = false): THREE.BufferGeometry {
  const P = path.map((p) => new THREE.Vector3(...p)), n = P.length, rad = (i: number) => (typeof r === "number" ? r : r[i]!);
  const pos: number[] = [], idx: number[] = [];
  const T = P.map((_, i) => (closed ? P[(i + 1) % n]! : P[Math.min(i + 1, n - 1)]!).clone().sub(closed ? P[(i + n - 1) % n]! : P[Math.max(i - 1, 0)]!).normalize());
  let N = Math.abs(T[0]!.y) > 0.8 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    N = N.clone().addScaledVector(T[i]!, -N.dot(T[i]!)).normalize();
    const B = T[i]!.clone().cross(N);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2, R = rad(i) * (j % 2 ? flute : 1);
      const q = P[i]!.clone().addScaledVector(N, Math.cos(a) * R).addScaledVector(B, Math.sin(a) * R);
      pos.push(q.x, q.y, q.z);
    }
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < seg; j++) {
    const o = ((i + 1) % n) * seg, a = i * seg + j, b = i * seg + ((j + 1) % seg), c = o + ((j + 1) % seg), d = o + j;
    idx.push(a, b, c, a, c, d);
  }
  const cap = (i: number, s: number) => {
    const c = P[i]!.clone().addScaledVector(T[i]!, s * rad(i) * 0.28), k = pos.length / 3; pos.push(c.x, c.y, c.z);
    for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg); if (s > 0) idx.push(a, b, k); else idx.push(b, a, k); }
  };
  if (capA) cap(0, -1);
  if (capB) cap(n - 1, 1);
  return mk(pos, idx);
}

/** Flat shape with thickness and a soft front edge (and back edge if wanted). Outline counter-clockwise seen from +Z.
    "none" leaves the back open, "pillow" rounds straight from the face to the open back,
    "lens" is a pillow with the back closed. */
function slab(pts: V2[], t: number, bevel = 0.012, back: "round" | "flat" | "none" | "pillow" | "lens" = "flat"): THREE.BufferGeometry {
  const n = pts.length, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const out = pts.map((p, i): V2 => {
    const a = pts[(i + n - 1) % n]!, b = pts[(i + 1) % n]!, e = (u: V2, v: V2): V2 => { const x = v[0] - u[0], y = v[1] - u[1], l = Math.hypot(x, y) || 1; return [y / l, -x / l]; };
    const u = e(a, p), v = e(p, b), x = u[0] + v[0], y = u[1] + v[1], l = Math.hypot(x, y) || 1; return [x / l, y / l];
  });
  const ring = (inset: number, z: number, nz: number) => { const s = pos.length / 3; pts.forEach((p, i) => { const o = out[i]!; pos.push(p[0] - o[0] * inset, p[1] - o[1] * inset, z); if (nz) nor.push(0, 0, nz); else nor.push(o[0], o[1], 0); }); return s; };
  const join = (a: number, b: number) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(a + i, b + i, b + j, a + i, b + j, a + j); } };
  const soft = back === "pillow" || back === "lens", F = ring(bevel, t / 2, 1), S = ring(0, soft ? -t / 2 : t / 2 - bevel, 0);
  const faces = THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(...p)), []);
  for (const f of faces) idx.push(F + f[0]!, F + f[1]!, F + f[2]!);
  join(F, S);
  if (soft) {
    if (back === "lens") { const B = ring(0, -t / 2, -1); for (const f of faces) idx.push(B + f[0]!, B + f[2]!, B + f[1]!); }
    return mk(pos, idx, nor);
  }
  const S2 = ring(0, back === "round" ? -t / 2 + bevel : -t / 2, 0); join(S, S2);
  if (back !== "none") {
    const B = ring(back === "round" ? bevel : 0, -t / 2, -1);
    if (back === "round") join(S2, B);
    for (const f of faces) idx.push(B + f[0]!, B + f[2]!, B + f[1]!);
  }
  return mk(pos, idx, nor);
}
/** Rounds the corners of a polygon: r per corner or one for all, k points per corner. */
function soften(pts: V2[], r: number | number[], k = 3): V2[] {
  const out: V2[] = [], n = pts.length;
  pts.forEach((p, i) => {
    const R = typeof r === "number" ? r : r[i]!;
    if (R <= 0) { out.push(p); return; }
    const to = (q: V2): V2 => { const x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y), m = Math.min(R, l * 0.49) / l; return [p[0] + x * m, p[1] + y * m]; };
    const a = to(pts[(i + n - 1) % n]!), b = to(pts[(i + 1) % n]!);
    for (let j = 0; j < k; j++) { const u = j / (k - 1), v = 1 - u; out.push([v * v * a[0] + 2 * u * v * p[0] + u * u * b[0], v * v * a[1] + 2 * u * v * p[1] + u * u * b[1]]); }
  });
  return out;
}
const oval = (a: number, b: number, n: number, e = 1): V2[] => Array.from({ length: n }, (_, i) => sup(a, b, e, (i / n) * Math.PI * 2));
const sup = (a: number, b: number, e: number, th: number): V2 => { const c = Math.cos(th), s = Math.sin(th); return [a * Math.sign(c) * Math.abs(c) ** e, b * Math.sign(s) * Math.abs(s) ** e]; };
const seeded = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A few turns of rope around a bar along Y. */
function coil(r: number, turns: number, pitch: number, thick: number, per = 9, seg = 5): THREE.BufferGeometry {
  const n = Math.round(turns * per), p: V3[] = [];
  for (let i = 0; i <= n; i++) { const a = (i / per) * Math.PI * 2; p.push([Math.cos(a) * r, (i / n - 0.5) * turns * pitch, Math.sin(a) * r]); }
  return tube(p, thick, seg);
}

/** Points on a floor curve by distance along it, with the outward direction. */
function floorCurve(pts: V2[]) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  const len = L[L.length - 1]!;
  const at = (s: number): V2 => { const q = Math.min(Math.max(s, 0), len); let i = 1; while (i < L.length - 1 && L[i]! < q) i++; const u = (q - L[i - 1]!) / (L[i]! - L[i - 1]!); return [mix(pts[i - 1]![0], pts[i]![0], u), mix(pts[i - 1]![1], pts[i]![1], u)]; };
  /** x along the curve, y up, z outwards */
  const place = (s: number, y: number, d: number): { p: V3; n: V3 } => { const c = at(s), a = at(s - 0.06), b = at(s + 0.06), tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l; return { p: [c[0] + nx * d, y, c[1] + nz * d], n: [nx, 0, nz] }; };
  /** bends a flat shape (x sideways, z outwards) onto the curve around distance s0 */
  const wrap = (g: THREE.BufferGeometry, s0: number, d: number) => {
    const o = g.clone(), P = o.getAttribute("position"), N = o.getAttribute("normal");
    for (let i = 0; i < P.count; i++) {
      const q = place(s0 + P.getX(i), P.getY(i), d + P.getZ(i)); const nx = N.getX(i), nz = N.getZ(i), ny = N.getY(i);
      P.setXYZ(i, ...q.p); N.setXYZ(i, q.n[2] * nx + q.n[0] * nz, ny, -q.n[0] * nx + q.n[2] * nz);
    }
    return o;
  };
  return { len, place, wrap };
}

/* ------------------------------------------------------------------ thatch */
interface Skirt { n: number; /** rows of points down a bundle */ rows: number[]; eave: V3; top: V3; thick: number; pick: (i: number, r: number) => ColorName }
/** One ring of straw bundles. eave / top = [half width, half depth, height]. */
function thatchRing(root: THREE.Group, s: Skirt, seed: number) {
  const r = seeded(seed), e = 0.72, fine = 360, L = [0];
  const E = (th: number) => sup(s.eave[0], s.eave[1], e, th), T = (th: number) => sup(s.top[0], s.top[1], e, th);
  for (let i = 1; i <= fine; i++) { const a = E(((i - 1) / fine) * 2 * Math.PI), b = E((i / fine) * 2 * Math.PI); L.push(L[i - 1]! + Math.hypot(a[0] - b[0], a[1] - b[1])); }
  const thAt = (d: number) => { const q = (((d % 1) + 1) % 1) * L[fine]!; let i = 1; while (L[i]! < q) i++; return ((i - 1 + (q - L[i - 1]!) / (L[i]! - L[i - 1]!)) / fine) * 2 * Math.PI; };
  const by = new Map<ColorName, { pos: number[]; nor: number[]; idx: number[] }>();
  // cross-section: two soft strands side by side
  const Q: V2[] = [[-1, 0], [-0.6, 1], [0, 0.36], [0.6, 1], [1, 0]];
  const U = s.rows, puff = (u: number) => 0.6 + 0.5 * Math.sin(Math.min(u * 1.25, 1) * Math.PI / 2);
  for (let i = 0; i < s.n; i++) {
    const c = (i + 0.5) / s.n, half = 0.5 / s.n, th = thAt(c + (r() - 0.5) * 0.12 / s.n);
    const e0 = E(thAt(c - half)), e1 = E(thAt(c + half)), t0 = T(thAt(c - half)), t1 = T(thAt(c + half)), ec = E(th), tc = T(th);
    const lift = (r() - 0.5) * 0.02, drop = r() * 0.05;
    const at = (u: number): THREE.Vector3 => { const v = 1 - u, y = s.eave[2] + (s.top[2] - s.eave[2]) * (v > 0 ? v ** 1.3 : v * 0.6); return new THREE.Vector3(mix(tc[0], ec[0], u), y, mix(tc[1], ec[1], u)); };
    const name = s.pick(i, r()), buf = by.get(name) ?? { pos: [], nor: [], idx: [] }; by.set(name, buf);
    const pos: number[] = [], idx: number[] = [];
    const frame = (u: number) => {
      const tau = new THREE.Vector3(mix(t1[0] - t0[0], e1[0] - e0[0], u), 0, mix(t1[1] - t0[1], e1[1] - e0[1], u)), w = tau.length() * 0.56; tau.normalize();
      const D = at(Math.min(u + 0.05, 1.05)).sub(at(u - 0.05)).normalize(); return { tau, w, D, N: tau.clone().cross(D).normalize() };
    };
    U.forEach((u) => { const f = frame(u), p = at(u); for (const [q, h] of Q) { const v = p.clone().addScaledVector(f.tau, q * f.w).addScaledVector(f.N, h * s.thick * puff(u) + lift); pos.push(v.x, v.y, v.z); } });
    const f = frame(1), p = at(1), tip = [0, 0.075, 0.02, 0.06, 0].map((x) => x + (r() - 0.35) * 0.05 + drop);
    Q.forEach(([q, h], j) => { const v = p.clone().addScaledVector(f.tau, q * f.w * 0.93).addScaledVector(f.N, h * s.thick * 0.62 + lift).addScaledVector(f.D, tip[j]!); v.y -= tip[j]! * 0.25; pos.push(v.x, v.y, v.z); });
    for (let k = 0; k < U.length; k++) for (let j = 0; j < 4; j++) { const a = k * 5 + j; idx.push(a, a + 1, a + 6, a, a + 6, a + 5); }
    const g = mk(pos, idx), nr = Array.from(g.getAttribute("normal").array as Float32Array);
    // cut underside with its own normals, so the edge reads as thick
    const last = U.length * 5, base = pos.length / 3, back = at(0.8).addScaledVector(frame(0.8).N, -0.01), dn = f.D.clone().addScaledVector(f.N, -0.6).normalize();
    for (let j = 0; j < 5; j++) { pos.push(pos[(last + j) * 3]!, pos[(last + j) * 3 + 1]!, pos[(last + j) * 3 + 2]!); nr.push(dn.x, dn.y, dn.z); }
    pos.push(back.x, back.y, back.z); nr.push(dn.x, dn.y, dn.z);
    for (let j = 0; j < 4; j++) idx.push(base + j, base + j + 1, base + 5);
    const o = buf.pos.length / 3; buf.pos.push(...pos); buf.nor.push(...nr); buf.idx.push(...idx.map((x) => x + o));
  }
  for (const [c, b] of by) put(root, mk(b.pos, b.idx, b.nor), mat(c));
}

/* ------------------------------------------------------------------ small things */
/** Keeps the triangles that face +Z, for things set into a board. */
function frontHalf(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.clone(), P = g.getAttribute("position"), I = Array.from(g.index!.array), keep: number[] = [];
  for (let i = 0; i < I.length; i += 3) if (P.getZ(I[i]!) + P.getZ(I[i + 1]!) + P.getZ(I[i + 2]!) > -0.06) keep.push(I[i]!, I[i + 1]!, I[i + 2]!);
  g.setIndex(keep); return g;
}
/** Coconut with a cut top, straw and paper umbrella. Stands on y = 0, 0.2 high without the straw.
    With a tilt it is a half relief that shows its opening, for the signboard. */
export function coconut(husk: ColorName, umbrella: ColorName | null, straw: ColorName, seg = 10, tilt = 0): THREE.Group {
  const g = new THREE.Group(), top = new THREE.Group(); top.rotation.x = tilt; g.add(top);
  const shell = lathe([...(tilt ? [[0, 0]] as V2[] : []), [0.055, tilt ? 0.004 : 0], [0.106, 0.036], [0.125, 0.092], [0.111, 0.15], [0.074, 0.19]], seg), flesh = lathe([[0.074, 0.19], [0.052, 0.198], [0, 0.176]], seg);
  const set = (q: THREE.BufferGeometry) => (tilt ? frontHalf(q.clone().rotateX(tilt)) : q);
  put(g, set(shell), mat(husk));
  put(g, set(flesh), mat("cream"));
  put(top, tube([[0.02, 0.15, 0.01], [0.05, 0.29, 0.015], [0.11, 0.32, 0.02]], 0.012, 5, false, true), mat(straw));
  if (umbrella) {
    const u = new THREE.Group(); u.position.set(-0.035, 0.17, 0.02); u.rotation.set(0.25, 0, 0.42);
    put(u, cyl(0.006, 0.006, 0.17, 4, true), mat("cream"), { at: [0, 0.085, 0] });
    put(u, lathe([[0.082, 0.125], [0.086, 0.13], [0.045, 0.158], [0, 0.178]], 8), mat(umbrella));
    put(u, lathe([[0, 0.166], [0.082, 0.125]], 8), mat(umbrella));
    top.add(u);
  }
  return g;
}
/** Tiny souvenir lighthouse, 0.2 high. */
function miniLight(stripe: ColorName, roof: ColorName): THREE.Group {
  const g = new THREE.Group(), n = 7;
  put(g, lathe([[0.046, 0], [0.041, 0.045]], n), mat("cream"));
  put(g, lathe([[0.041, 0.045], [0.036, 0.09]], n), mat(stripe));
  put(g, lathe([[0.036, 0.09], [0.032, 0.13], [0.046, 0.138], [0.024, 0.145]], n), mat("cream"));
  put(g, lathe([[0.024, 0.145], [0.024, 0.17], [0.036, 0.172], [0, 0.205]], n), mat(roof));
  return g;
}

/* ================================================================== the stall */
/** Coconut and souvenir stall. animate(k, t): lanterns glow with k and sway with t. */
export function buildStall(): Piece { const g = stallSteps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same in small steps. */
export function* stallSteps(): Generator<void, Piece> {
  const g = new THREE.Group();
  const wood = mat("walnut"), cream = mat("cream"), blush = mat("rose"), paint = mat("pine");

  /* posts: bamboo, slightly bowed, joints as soft rings */
  for (const sx of [-1, 1]) for (const sz of [1, -1]) {
    const x = 1.06 * sx, z = sz > 0 ? 0.42 : -0.56, R = 0.066, p: V3[] = [], rr: number[] = [];
    const ring = (y: number, k: number) => { const u = y / 1.8; p.push([x + sx * 0.055 * Math.sin(u * Math.PI) - sx * 0.05 * u, y, z + sz * 0.03 * Math.sin(u * Math.PI)]); rr.push(R * k * (1.06 - 0.12 * u)); };
    ring(-0.03, 1.12);
    for (const y of sz > 0 ? [0.98, 1.32] : [0.72]) { ring(y - 0.022, 1); ring(y, 1.24); ring(y + 0.022, 1); }
    ring(sz > 0 ? 1.72 : 1.68, 1);
    put(g, tube(p, rr, 8, false, false), wood);
  }
  /* beams under the roof */
  for (const [z, y] of [[0.43, 1.6], [-0.57, 1.6]] as V2[]) put(g, tube([[-1.24, y, z], [1.24, y, z]], 0.046, 6, false, false), wood);

  yield;
  /* roof: three skirts of straw, dark inside, ridge roll with ties */
  thatchRing(g, { n: 22, rows: [0, 0.8], eave: [1.42, 0.93, 1.6], top: [1.0, 0.5, 1.87], thick: 0.12, pick: () => "oak" }, 5);
  thatchRing(g, { n: 17, rows: [0, 0.8], eave: [1.16, 0.67, 1.88], top: [0.8, 0.26, 2.14], thick: 0.12, pick: () => "butter" }, 11);
  thatchRing(g, { n: 13, rows: [0, 0.85], eave: [0.89, 0.38, 2.16], top: [0.62, 0.05, 2.45], thick: 0.11, pick: () => "oak" }, 23);
  {
    const n = 16, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i < n; i++) { const th = (i / n) * Math.PI * 2, a = sup(1.4, 0.9, 0.72, th), b = sup(0.6, 0.12, 0.72, th); pos.push(a[0], 1.61, a[1], b[0], 2.15, b[1]); }
    for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, b + 1, a + 1, a, b, b + 1); }
    put(g, mk(pos, idx), wood);
  }
  {
    const X = [-0.88, -0.7, -0.4, 0.4, 0.7, 0.88];
    put(g, tube(X.map((x): V3 => [x, 2.455 + 0.15 * Math.abs(x / 0.88) ** 3, 0]), X.map((x) => 0.122 - 0.036 * Math.abs(x / 0.88) ** 2), 12, true, true, 0.86), mat("butter"));
    for (const x of [-0.42, 0.42]) put(g, tube([[x - 0.035, 2.47, 0], [x, 2.47, 0], [x + 0.035, 2.47, 0]], [0.118, 0.138, 0.118], 10, false, false), blush);
  }

  yield;
  /* counter: bamboo canes on a curved front, thick top, scalloped cloth */
  const A = 1.2, B = 0.5, z0 = 0.2, eC = 0.55, front: V2[] = [];
  for (let i = 0; i <= 80; i++) { const q = sup(A, B, eC, Math.PI - (i / 80) * Math.PI); front.push([q[0], z0 + Math.max(q[1], 0)]); }
  const cv = floorCurve(front), canes = 24, cw = cv.len / canes;
  {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], R = cw * 0.54, F = [-1.35, -0.5, 0.5, 1.35];
    for (let i = 0; i < canes; i++) {
      const s = (i + 0.5) * cw, o = pos.length / 3;
      for (const y of [-0.03, 0.72]) for (const a of F) {
        const { n } = cv.place(s, y, 0), q = cv.place(s, y, Math.cos(a) * R * 0.8), sn = Math.sin(a), cs = Math.cos(a);
        pos.push(q.p[0] + n[2] * sn * R, y, q.p[2] - n[0] * sn * R); nor.push(n[0] * cs + n[2] * sn, 0, n[2] * cs - n[0] * sn);
      }
      for (let j = 0; j < 3; j++) idx.push(o + j, o + j + 1, o + j + 5, o + j, o + j + 5, o + j + 4);
    }
    put(g, mk(pos, idx, nor), paint);
  }
  put(g, chamf(2.5, 0.74, 0.06, 0.02), paint, { at: [0, 0.35, 0.18] });
  {
    const top: V2[] = [];
    for (let i = 0; i <= 20; i++) { const q = sup(A + 0.115, B + 0.115, eC + 0.06, (i / 20) * Math.PI); top.push([q[0], -(z0 + Math.max(q[1], 0))]); }
    top.push([-A - 0.115, -0.12], [A + 0.115, -0.12]); top.reverse();
    put(g, slab(top, 0.075, 0.026, "none"), mat("oak"), { at: [0, 0.7425, 0], rot: [-Math.PI / 2, 0, 0] });
  }
  {
    const n = 13, w = cv.len / n, h = 0.21, one = slab([[-w / 2, 0], [-w / 2, -h * 0.5], [-w * 0.38, -h * 0.82], [-w * 0.15, -h], [w * 0.15, -h], [w * 0.38, -h * 0.82], [w / 2, -h * 0.5], [w / 2, 0]], 0.042, 0.016, "pillow");
    one.translate(0, 0.715, 0);
    for (let i = 0; i < n; i++) put(g, cv.wrap(one, (i + 0.5) * w, 0.075), i % 2 ? cream : blush);
  }

  yield;
  /* on the counter */
  const topY = 0.78;
  const c1 = coconut("pine", "rose", "cream", 12); c1.position.set(-0.13, topY, 0.5); c1.rotation.y = 0.3;
  const c2 = coconut("walnut", null, "rose", 12); c2.position.set(0.17, topY, 0.42); c2.rotation.y = -0.5; c2.scale.setScalar(0.94);
  g.add(c1, c2);
  { // oranges
    const b = new THREE.Group(); b.position.set(0.74, topY, 0.42);
    put(b, lathe([[0.075, 0], [0.168, 0.092], [0.15, 0.1], [0.08, 0.05]], 12), paint);
    for (const [x, y, z] of [[-0.075, 0.105, 0.04], [0.075, 0.105, 0.045], [0, 0.105, -0.08], [0, 0.19, 0.005]] as V3[]) put(b, lathe([[0.05, -0.045], [0.068, 0], [0.05, 0.046], [0, 0.064]], 9), mat("apricot"), { at: [x, y, z] });
    g.add(b);
  }
  { // little lighthouses on a stepped stand
    const s = new THREE.Group(); s.position.set(-0.74, topY, 0.42); s.rotation.y = 0.15;
    put(s, chamf(0.42, 0.04, 0.2, 0.012), wood, { at: [0, 0.02, 0] });
    [[-0.125, 1], [0.005, 1.35], [0.135, 1]].forEach(([x, k]) => { const l = miniLight("rose", "rose"); l.position.set(x!, 0.04, 0); l.scale.setScalar(k!); s.add(l); });
    g.add(s);
  }

  /* back shelf on the left, the right half stays open for the keeper */
  put(g, chamf(1.2, 0.05, 0.26, 0.018), wood, { at: [-0.52, 1.06, -0.55] });
  put(g, tube([[0.02, -0.03, -0.55], [0.0, 1.62, -0.55]], 0.036, 7, false, false), wood);
  put(g, chamf(0.3, 0.07, 0.2, 0.03), blush, { at: [-0.78, 1.12, -0.55] });
  put(g, chamf(0.28, 0.07, 0.19, 0.03), cream, { at: [-0.78, 1.19, -0.55], rot: [0, 0.08, 0] });
  for (const [x, k, c] of [[-0.42, 1.1, "pine"], [-0.2, 0.9, "apricot"]] as [number, number, ColorName][]) {
    put(g, lathe([[0.058, 0], [0.06, 0.12], [0.024, 0.175], [0.022, 0.21]], 7), mat(c), { at: [x, 1.085, -0.55], scale: k });
    put(g, lathe([[0.028, 0.205], [0.028, 0.24], [0, 0.245]], 7), cream, { at: [x, 1.085, -0.55], scale: k });
  }

  yield;
  /* signboard on the front of the roof */
  {
    const s = new THREE.Group(); s.position.set(0, 1.85, 0.92); s.rotation.set(-0.7, 0, 0.035);
    put(s, slab(oval(0.53, 0.265, 28, 0.74), 0.06, 0.018, "none"), wood);
    put(s, slab(oval(0.475, 0.212, 28, 0.74), 0.03, 0.012, "pillow"), cream, { at: [0, 0, 0.034] });
    const c = coconut("walnut", "rose", "rose", 14, 0.75); c.position.set(0, -0.125, -0.012); c.scale.set(1.4, 1.4, 0.8); s.add(c);
    for (const sx of [-1, 1]) for (const [a, l] of [[0.35, 0.3], [1.0, 0.24]] as V2[]) {
      const pts: V2[] = [[0, -0.02], [l * 0.45, -0.045], [l, 0], [l * 0.45, 0.045], [0, 0.02]];
      put(s, slab(pts, 0.02, 0.006, "pillow"), paint, { at: [sx * 0.06, -0.06, 0.056], rot: [0, 0, sx > 0 ? a : Math.PI - a] });
    }
    g.add(s);
  }
  mergeStatic(g);

  yield;
  /* lanterns: own paper material, each swings from its string */
  const paper = new THREE.MeshStandardMaterial({ color: C.apricot, roughness: 0.85, emissive: new THREE.Color(C.apricot), emissiveIntensity: 0, name: "stall-lantern" });
  const swing: THREE.Group[] = [];
  for (const [x, y, z, k] of [[-1.2, 1.63, 0.68, 1], [-0.93, 1.64, 0.8, 0.8], [1.17, 1.63, 0.7, 1.05]] as [number, number, number, number][]) {
    const l = new THREE.Group(), s = 0.1 + (1 - k) * 0.35;
    put(l, cyl(0.007, 0.007, s, 4, true), wood, { at: [0, -s / 2, 0] });
    const b = new THREE.Group(); b.position.y = -s; b.scale.setScalar(k);
    put(b, lathe([[0, 0.015], [0.045, 0.01], [0.05, -0.015]].reverse() as V2[], 7), wood);
    put(b, lathe([[0.05, -0.215], [0.092, -0.192], [0.118, -0.142], [0.118, -0.088], [0.092, -0.038], [0.05, -0.015]], 11), paper);
    put(b, lathe([[0, -0.24], [0.045, -0.235], [0.05, -0.21]], 7), wood);
    l.add(b); mergeStatic(l); l.name = `mv-lantern-${swing.length}`; l.position.set(x, y, z); g.add(l); swing.push(l);
  }
  return piece("beach-stall", g, {
    label: "椰子小摊", footprint: [2.64, 1.64], height: 2.72,
    anchors: [
      { name: "customer-left", at: [-0.45, 0, 1.13], facing: Math.PI, pose: "stand", approach: [-0.45, 1.6] },
      { name: "customer-right", at: [0.45, 0, 1.13], facing: Math.PI, pose: "stand", approach: [0.45, 1.6] },
      { name: "keeper", at: [0.42, 0, -0.2], facing: 0, pose: "stand", approach: [0.54, -1.15] },
    ],
  }, (k, t) => {
    paper.emissiveIntensity = k * (1.0 + 0.05 * Math.sin(t * 2.3));
    for (let i = 0; i < swing.length; i++) { const l = swing[i]!; l.rotation.z = 0.05 * Math.sin(t * 1.2 + i * 1.7); l.rotation.x = 0.03 * Math.sin(t * 0.9 + i * 2.1); }
  });
}

/* ================================================================== surfboards */
interface BoardLook { body: ColorName; line: ColorName; /** colour band: from, to (0 tail .. 1 nose), slant and colour */ band: [number, number, number, ColorName]; fins?: 1 | 3; /** nose curve, 1 = normal */ curve?: number }
const HALF: V2[] = [[0, 0.34], [0.03, 0.5], [0.1, 0.7], [0.22, 0.89], [0.36, 0.985], [0.5, 1], [0.64, 0.95], [0.76, 0.82], [0.86, 0.62], [0.94, 0.37], [0.985, 0.15], [1, 0.03]];
const halfAt = (v: number) => { // smooth curve through the table
  const q = Math.min(Math.max(v, 0), 1); let i = 1; while (i < HALF.length - 1 && HALF[i]![0] < q) i++;
  const a = HALF[i - 1]!, b = HALF[i]!, z = HALF[Math.max(i - 2, 0)]!, c = HALF[Math.min(i + 1, HALF.length - 1)]!, d = b[0] - a[0], u = (q - a[0]) / d;
  const m0 = ((b[1] - z[1]) / (b[0] - z[0])) * d, m1 = ((c[1] - a[1]) / (c[0] - a[0])) * d, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * m1;
};
/** A surfboard along +Y: tail at y = 0, deck towards +Z, nose curving to +Z. The graphic is part of the surface, not laid on top. */
function surfboard(L: number, W: number, look: BoardLook): THREE.Group {
  const g = new THREE.Group(), [b0, b1, slant, bandColor] = look.band;
  const V = [0, 0.03, 0.1, 0.23, 0.38, 0.54, 0.7, 0.8, 0.88, 0.94, 0.98, 1].filter((v) => Math.abs(v - b0) > 0.05 && Math.abs(v - b1) > 0.05).concat(b0, b1).sort((a, b) => a - b);
  // round the section from the deck over the right rail to the bottom and back
  const X: V2[] = [[0.055, 1], [0.8, 0.66], [1, -0.02], [0.78, -0.72], [-0.78, -0.72], [-1, -0.02], [-0.8, 0.66], [-0.055, 1]], n = X.length;
  const pos: number[] = [], idx: number[] = [], tone: ColorName[] = [];
  for (const v of V) for (const [x, z] of X) {
    const w = Math.min(Math.max(v + slant * x * Math.sin(Math.PI * v), 0), 1), th = 0.042 * (0.42 + 0.58 * Math.sin(Math.PI * Math.min(Math.max(w, 0.02), 0.98)) ** 0.6);
    const rock = w > 0.5 ? 0.17 * (look.curve ?? 1) * ((w - 0.5) * 2) ** 2.6 : 0.035 * ((0.5 - w) * 2) ** 2;
    pos.push(x * halfAt(w) * (W / 2), w * L, z * th + rock);
  }
  for (let i = 0; i < V.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = b + n, d = a + n; idx.push(a, b, c, a, c, d);
    const mid = (V[i]! + V[i + 1]!) / 2, t = j === n - 1 ? look.line : mid > b0 && mid < b1 ? bandColor : look.body; tone.push(t, t);
  }
  for (const [i, s] of [[0, -1], [V.length - 1, 1]] as V2[]) {
    let cx = 0, cy = 0, cz = 0; for (let j = 0; j < n; j++) { cx += pos[(i * n + j) * 3]! / n; cy += pos[(i * n + j) * 3 + 1]! / n; cz += pos[(i * n + j) * 3 + 2]! / n; }
    const k = pos.length / 3; pos.push(cx, cy + s * 0.012, cz);
    for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); if (s > 0) idx.push(a, b, k); else idx.push(b, a, k); tone.push(look.body); }
  }
  const whole = mk(pos, idx), nor = Array.from(whole.getAttribute("normal").array as Float32Array);
  for (const c of new Set(tone)) put(g, mk(pos, idx.filter((_, i) => tone[Math.floor(i / 3)] === c), nor), mat(c, "satin"));
  const fin = (x: number, y: number, k: number) => { // base along the board, tip away from the bottom, raked to the tail
    const f = put(g, slab([[-0.075, 0], [0.075, 0], [-0.03, 0.15], [-0.085, 0.17], [-0.1, 0.12]].map(([a, b]): V2 => [a! * k, b! * k]), 0.022, 0.007, "round"), mat(look.line, "satin"), { at: [x, y, 0.004] });
    f.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));
  };
  if (look.fins) fin(0, 0.19, 1);
  if (look.fins === 3) { fin(W * 0.24, 0.3, 0.72); fin(-W * 0.24, 0.3, 0.72); }
  return g;
}

/** Three boards standing in a low bamboo rack. */
export function buildSurfRack(): Piece {
  const g = new THREE.Group(), wood = mat("walnut");
  for (const s of [-1, 1]) {
    put(g, chamf(0.12, 0.1, 0.72, 0.03), wood, { at: [s * 0.94, 0.05, 0] });
    put(g, tube([[s * 0.94, 0.06, -0.16], [s * 0.94, 1.0, -0.3]], [0.05, 0.042], 8, false), wood);
    put(g, tube([[s * 0.94, 0.06, 0.2], [s * 0.94, 0.42, 0.22]], [0.05, 0.042], 8, false), wood);
  }
  put(g, chamf(1.86, 0.06, 0.26, 0.02), wood, { at: [0, 0.07, 0.03] });
  put(g, tube([[-1.03, 0.9, -0.245], [1.03, 0.9, -0.245]], 0.036, 8), wood);
  put(g, tube([[-1.03, 0.34, 0.165], [1.03, 0.34, 0.165]], 0.036, 8), wood);
  const looks: [number, number, number, BoardLook][] = [
    [-0.61, 1.98, 0.035, { body: "rose", line: "cream", band: [0.3, 0.44, 0.1, "cream"], fins: 1 }],
    [0.0, 2.2, -0.02, { body: "cream", line: "denim", band: [0.5, 0.72, 0, "denim"], fins: 3 }],
    [0.62, 1.9, -0.04, { body: "butter", line: "terracotta", band: [0.62, 0.76, -0.12, "terracotta"], fins: 1 }],
  ];
  for (const [x, L, roll, look] of looks) { const b = surfboard(L, 0.54, look); b.position.set(x, 0.1, 0.06); b.rotation.set(-0.27, 0, roll); g.add(b); }
  mergeStatic(g);
  return piece("beach-surf-rack", g, { footprint: [2.1, 0.76], height: 2.28, anchors: [{ name: "look", at: [0, 0, 0.8], facing: Math.PI, pose: "stand", approach: [0, 1.1] }] });
}

/* ================================================================== signpost */
const flip = (p: V2[]): V2[] => p.map(([x, y]): V2 => [-x, y]).reverse();
/** Flat stones and a scallop shell gathered round the foot of a post. Stones: [x, z, half width, height, turn, tone, seed]; shell: [x, z, size, turn]. */
function postFoot(parent: THREE.Object3D, stones: [number, number, number, number, number, ColorName, number][], shell: [number, number, number, number], tint: ColorName) {
  for (const [x, z, w, h, turn, c, seed] of stones) put(parent, riverStone(seed, 0, 9), mat(c), { at: [x, -0.004, z], rot: [0, turn, 0], scale: [w, h, w * 0.78] });
  // scallop, dome up: five puffy ribs from the hinge to the rim, each shaded on its own, and two ears at the hinge
  const pos: number[] = [], idx: number[] = [], ribs = 5, open = 3.3;
  const P = (u: number, q: number, up: number) => { const a = (u / ribs - 0.5) * open, k = q * (1 + 0.12 * up); pos.push(Math.sin(a) * k * 1.04, (q < 0.5 ? 0.42 : q < 0.9 ? 0.4 : 0.02) + 0.09 * up, Math.cos(a) * k - 0.62 * (1 - q)); };
  for (let i = 0; i < ribs; i++) { const o = pos.length / 3; pos.push(0, 0.2, -0.78); for (const q of [0.6, 1]) { P(i, q, 0); P(i + 0.5, q, 1); P(i + 1, q, 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); for (const k of [1, 2]) idx.push(o + k, o + k + 3, o + k + 4, o + k, o + k + 4, o + k + 1); }
  for (const s of [-1, 1]) { const e = pos.length / 3; pos.push(0, 0.24, -0.9, s * 0.52, 0.06, -0.86, s * 0.5, 0.1, -0.52, 0, 0.3, -0.5); if (s > 0) idx.push(e, e + 2, e + 1, e, e + 3, e + 2); else idx.push(e, e + 1, e + 2, e, e + 2, e + 3); }
  put(parent, mk(pos, idx), mat(tint), { at: [shell[0], 0, shell[1]], rot: [0.16, shell[3], 0], scale: [shell[2], shell[2], shell[2]] });
}
/** Friendly signpost: lighthouse (right), sea (left), coconut stall (right). */
export function buildSignpost(): Piece {
  const g = new THREE.Group(), wood = mat("walnut"), cream = mat("cream");
  put(g, tube([[0.015, -0.06, 0], [0.02, 0.3, 0.012], [-0.022, 0.8, 0], [0.018, 1.35, -0.008], [-0.01, 1.92, 0]], [0.1, 0.082, 0.074, 0.07, 0.056], 10, false, true, 0.92), wood);
  put(g, tube([[0, 0.93, -0.02], [-0.13, 1.03, -0.05], [-0.17, 1.12, -0.05]], [0.04, 0.03, 0.02], 6, false), wood);
  put(g, coil(0.082, 3, 0.042, 0.02, 9, 5), cream, { at: [-0.008, 0.62, 0.004] });

  const shape = soften([[-0.32, -0.12], [0.33, -0.128], [0.5, 0], [0.33, 0.128], [-0.32, 0.12], [-0.25, 0]], [0.035, 0.03, 0.035, 0.03, 0.035, 0], 3);
  const plank = (y: number, c: ColorName, left: boolean, yaw: number, roll: number): THREE.Group => {
    const p = new THREE.Group(); p.position.set(0, y, 0); p.rotation.set(0, yaw, roll); g.add(p);
    const b = new THREE.Group(); b.position.set(left ? -0.06 : 0.06, 0, 0.095); p.add(b);
    put(b, slab(left ? flip(shape) : shape, 0.055, 0.016, "round"), mat(c));
    const icon = new THREE.Group(); icon.position.set(left ? -0.08 : 0.08, 0, 0.034); icon.scale.set(1.14, 1.14, 1); b.add(icon); return icon;
  };
  { // lighthouse
    const i = plank(1.66, "rose", false, 0.3, 0.07);
    const bar = (w0: number, w1: number, y0: number, y1: number, t: number, m: THREE.Material) => put(i, slab([[-w0, y0], [w0, y0], [w1, y1], [-w1, y1]], t, 0.005, "pillow"), m);
    bar(0.046, 0.027, -0.1, 0.03, 0.022, cream); bar(0.0412, 0.0353, -0.055, -0.015, 0.03, mat("denim"));
    bar(0.04, 0.04, 0.028, 0.043, 0.03, mat("denim")); bar(0.021, 0.021, 0.043, 0.07, 0.022, mat("butter"));
    put(i, slab([[-0.036, 0.066], [0.036, 0.066], [0, 0.104]], 0.028, 0.005, "pillow"), mat("denim"));
  }
  { // wave
    const i = plank(1.36, "denim", true, -0.24, 0.05);
    const w: V2[] = [[-0.15, -0.066], [0.14, -0.066], [0.125, -0.042], [0.082, -0.038], [0.046, -0.016], [0.034, 0.016], [0.048, 0.038], [0.072, 0.034], [0.094, 0.014], [0.092, 0.052], [0.058, 0.08], [0.008, 0.078], [-0.04, 0.045], [-0.08, -0.008]];
    put(i, slab(w, 0.024, 0.006, "pillow"), cream);
  }
  { // coconut half
    const i = plank(1.06, "butter", false, 0.12, -0.06);
    put(i, slab(oval(0.09, 0.082, 14).map(([x, y]): V2 => [x, y - 0.018]), 0.03, 0.012, "pillow"), wood);
    put(i, slab(oval(0.06, 0.03, 12), 0.02, 0.006, "pillow"), cream, { at: [0, 0.022, 0.012] });
    put(i, slab([[-0.008, 0], [0.008, 0], [0.042, 0.083], [0.028, 0.09]], 0.02, 0.004, "pillow"), mat("rose"), { at: [0.012, 0.018, 0.024] });
  }
  postFoot(g, [[0.17, 0.06, 0.1, 0.055, 1.2, "linen", 1], [0.05, 0.168, 0.088, 0.045, 0.2, "stone", 4], [-0.15, -0.08, 0.095, 0.06, 2.2, "stone", 3], [0.1, -0.15, 0.075, 0.045, 0.6, "linen", 2]], [-0.13, 0.155, 0.078, -0.55], "rose");
  mergeStatic(g);
  return piece("beach-signpost", g, { footprint: [0.46, 0.46], height: 1.96, anchors: [{ name: "look", at: [0, 0, 0.8], facing: Math.PI, pose: "stand", approach: [0, 1.1] }] });
}

/* ================================================================== entrance gate */
function starfish(r: number): THREE.BufferGeometry {
  const n = 30, pos: number[] = [], idx: number[] = [];
  const R = (a: number) => r * (0.4 + 0.6 * (0.5 + 0.5 * Math.cos(5 * a)) ** 1.25);
  for (const [k, z] of [[1, -0.004], [0.62, r * 0.22]] as V2[]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, q = R(a) * k; pos.push(-Math.sin(a) * q, Math.cos(a) * q, z); }
  pos.push(0, 0, r * 0.32);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, j, n + j, i, n + j, n + i, n + i, n + j, 2 * n); }
  return mk(pos, idx);
}
/** Entrance: two bent posts 2.0 apart, a surfboard as the sign, a short string of lights. Nothing stands between the posts:
    the solid parts are the two posts, x = -1.03 and 1.03, radius 0.12. animate(k): lights. */
export function buildEntranceGate(): Piece {
  const g = new THREE.Group(), wood = mat("walnut"), rope = mat("cream", "satin");
  for (const s of [-1, 1]) {
    const p: V3[] = [], r: number[] = [], H = s < 0 ? 2.74 : 2.64;
    for (let i = 0; i <= 6; i++) { const u = i / 6, y = mix(-0.06, H, u); p.push([s * (1.0 + 0.075 * Math.sin(u * Math.PI * 1.05) + (u > 0.8 ? (u - 0.8) * 0.25 : 0)), y, 0.02 * Math.sin(u * 5)]); r.push(mix(0.1, 0.062, u ** 0.8)); }
    put(g, tube(p, r, 8, false), wood);
  }
  postFoot(g, [[-1.155, 0.03, 0.095, 0.058, 1.45, "linen", 1], [-1.07, 0.142, 0.08, 0.045, 0.35, "stone", 4]], [-1.185, 0.175, 0.068, -0.55], "apricot");
  postFoot(g, [[1.15, 0.07, 0.1, 0.05, -1.2, "stone", 3], [1.13, -0.075, 0.07, 0.06, 0.5, "linen", 2]], [1.03, 0.185, 0.074, 0.3], "apricot");
  const L = 2.66, y0 = 2.31, b = surfboard(L, 0.52, { body: "denim", line: "cream", band: [0.36, 0.6, 0.06, "cream"], curve: 0.4 });
  b.position.set(-1.31, y0, 0.105); b.rotation.z = -Math.PI / 2 + 0.02; g.add(b);
  put(g, starfish(0.19), mat("apricot"), { at: [-0.04, y0 + 0.02, 0.142], rot: [0, 0, 0.3] });
  for (const s of [-1, 1]) for (const d of [-0.036, 0.036]) { // rope around post and board
    const x = s * 1.03 + d, h = halfAt((x + 1.31) / L) * 0.26 + 0.026, z0 = -0.09, z1 = s < 0 ? 0.175 : 0.2, yc = y0 + (x + 1.31) * 0.02;
    const p = Array.from({ length: 9 }, (_, i): V3 => { const q = sup(h, (z1 - z0) / 2, 0.62, ((i + 0.5) / 9) * Math.PI * 2); return [x, yc + q[0], (z0 + z1) / 2 + q[1]]; });
    put(g, tube(p, 0.021, 4, false, false, 1, true), rope);
  }
  for (const [a, l] of [[1.75, 0.36], [2.45, 0.42], [3.2, 0.34]] as V2[]) { // a few leaves tucked under the left rope
    const leaf = slab([[0, 0], [l * 0.35, -0.055], [l * 0.75, -0.036], [l, 0], [l * 0.75, 0.036], [l * 0.35, 0.055]], 0.026, 0.012, "lens"), P = leaf.getAttribute("position");
    for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) + 0.05 * Math.sin((P.getX(i) / l) * 2.6));
    put(g, leaf, mat("pine"), { at: [-1.0, y0 + 0.12, 0.17], rot: [0, 0, a] });
  }
  const bulb = new THREE.MeshStandardMaterial({ color: C.butter, roughness: 0.6, emissive: new THREE.Color(C.apricot), emissiveIntensity: 0, name: "gate-bulb" });
  // the cable hangs clear of the board; each bulb sits in a small dark socket
  const wire = mat("charcoal", "satin"), sag = (x: number) => 2.11 - 0.19 * (1 - (x / 1.0) ** 2);
  put(g, tube(Array.from({ length: 10 }, (_, i): V3 => { const x = (i / 4.5 - 1) * 1.0; return [x, sag(x), 0.03]; }), 0.011, 3, false, false), wire);
  for (let i = 0; i < 5; i++) {
    const x = -0.68 + i * 0.34, at: V3 = [x, sag(x), 0.03];
    put(g, lathe([[0.023, -0.05], [0.019, 0.004]], 6), wire, { at });
    put(g, lathe([[0, -0.142], [0.034, -0.128], [0.047, -0.092], [0.02, -0.044]], 7), bulb, { at, shadow: false });
  }
  mergeStatic(g);
  return piece("beach-gate", g, { footprint: [0, 0], height: 2.76, anchors: [{ name: "through", at: [0, 0, 0], facing: Math.PI, pose: "stand", approach: [0, 0.8] }] },
    (k, t) => { bulb.emissiveIntensity = k * (1.05 + 0.05 * Math.sin(t * 1.9)); });
}
