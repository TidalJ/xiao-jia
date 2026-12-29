/* The supermarket's building shell: floor, walls, entrance, lamps, signs, flower cart, big plant.
   Hall inside: x -10..10, z -7.5..7.5, floor top at y = 0, entrance in the front wall (+Z) centred at x = 1.4.
   three.js only; colours and materials from the shared kit. */
import * as THREE from "three";
import { SIZE, caps, lathe, piece, torus, type ColorName, type Piece } from "../shared/kit";
import { fold, run, mat, put, rbox, cyl, sph, slab, rod, rng, type Good, type V3 } from "./bits";
import { block } from "./cart";

/* ------------------------------------------------ plan ------------------------------------------------ */
export const HALL = { x0: -10, x1: 10, z0: -7.5, z1: 7.5, wall: 0.22, doorX: 1.4, doorW: 2.4, /** front edge of the pavement */ porch: 9.45 } as const;
/** Where buildEntrance() goes: its origin is the middle of the opening, in the centre plane of the front wall. */
export const ENTRANCE_AT: V3 = [HALL.doorX, 0, HALL.z1 + HALL.wall / 2];
/** The three areas along the back wall: centre, niche width, colour. Put areaSign() at [x, 0, -7.5]. */
export const BAYS = { drinks: { x: -7.2, w: 4.9, color: "sky" }, meat: { x: -0.4, w: 5.6, color: "blush" }, bakery: { x: 6.8, w: 4.7, color: "butter" } } as const satisfies Record<string, { x: number; w: number; color: ColorName }>;
/** Quiet outlined zones in the floor: [centre x, centre z, width, depth, colour]. */
export const ZONES: [number, number, number, number, ColorName][] = [
  [-6.2, -0.85, 7.0, 3.5, "sage"], [-0.4, -4.25, 6.6, 3.0, "sky"], [6.8, -5.6, 5.4, 3.0, "butter"], [6.55, 2.6, 5.5, 3.6, "blush"],
];

const FLOOR: ColorName = "linen";

/* ------------------------------------------------ geometry helpers ------------------------------------------------ */
type P2 = [number, number];
const store = new Map<string, THREE.BufferGeometry>();
const once = (k: string, f: () => THREE.BufferGeometry) => { let g = store.get(k); if (!g) store.set(k, (g = f())); return g; };
function build(pos: number[], idx: number[], nor?: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}
/** Outline of a rounded rectangle, counter-clockwise, centred. */
function outline(w: number, h: number, r: number, cs = 3): P2[] {
  const out: P2[] = [], q = Math.min(r, w / 2, h / 2);
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]] as const)
    for (let i = 0; i <= cs; i++) { const a = ((a0 + (90 * i) / cs) * Math.PI) / 180; out.push([sx * (w / 2 - q) + Math.cos(a) * q, sy * (h / 2 - q) + Math.sin(a) * q]); }
  return out;
}
/** Flat rounded tile lying in the floor, facing up. */
const tile = (w: number, d: number, r: number, cs = 3) => once(`tile${[w, d, r, cs]}`, () => {
  const o = outline(w, d, r, cs), idx: number[] = [];
  for (let i = 1; i < o.length - 1; i++) idx.push(0, i, i + 1);
  return build(o.flatMap(([x, y]) => [x, 0, -y]), idx, o.flatMap(() => [0, 1, 0]));
});
/** Flat rounded frame lying in the floor (thin colour band). */
const band = (w: number, d: number, r: number, t: number, cs = 7) => once(`band${[w, d, r, t, cs]}`, () => {
  const a = outline(w, d, r, cs), b = outline(w - t * 2, d - t * 2, Math.max(0.01, r - t), cs), n = a.length, idx: number[] = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, j, n + i, j, n + j, n + i); }
  return build([...a, ...b].flatMap(([x, y]) => [x, 0, -y]), idx, [...a, ...b].flatMap(() => [0, 1, 0]));
});
/** Light round pipe through points. bend rounds the corners; bend 0 = a ring at every point (already smooth lines). */
function pipe(parent: THREE.Object3D, pts: V3[], r: number, m: THREE.Material, bend = 0, rs = 6, bs = 3) {
  const P = pts.map((p) => new THREE.Vector3(...p)), C: THREE.Vector3[] = [P[0]!];
  for (let i = 1; i < P.length - 1; i++) {
    const c = P[i]!; if (!bend) { C.push(c); continue; }
    const cut = (q: THREE.Vector3) => { const v = q.clone().sub(c), l = v.length(); return c.clone().addScaledVector(v.normalize(), Math.min(bend, l * 0.48)); };
    const a = cut(P[i - 1]!), b = cut(P[i + 1]!);
    for (let j = 0; j <= bs; j++) { const u = j / bs; C.push(a.clone().multiplyScalar((1 - u) ** 2).addScaledVector(c, 2 * u * (1 - u)).addScaledVector(b, u * u)); }
  }
  C.push(P[P.length - 1]!);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], N = new THREE.Vector3(), t = new THREE.Vector3(), B = new THREE.Vector3(), v = new THREE.Vector3();
  C.forEach((c, i) => {
    t.copy(C[Math.min(C.length - 1, i + 1)]!).sub(C[Math.max(0, i - 1)]!).normalize();
    if (!i) N.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0);
    N.addScaledVector(t, -N.dot(t)).normalize(); B.crossVectors(t, N);
    for (let j = 0; j < rs; j++) { const a = (j / rs) * Math.PI * 2; v.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); nor.push(v.x, v.y, v.z); pos.push(c.x + v.x * r, c.y + v.y * r, c.z + v.z * r); }
  });
  for (let i = 0; i < C.length - 1; i++) for (let j = 0; j < rs; j++) { const a = i * rs + j, b = i * rs + ((j + 1) % rs), c = a + rs, d = b + rs; idx.push(a, b, c, b, d, c); }
  return put(parent, build(pos, idx, nor), m);
}
/** Small box whose narrow chamfers shade like rounded edges (44 triangles). */
const bar = (w: number, h: number, d: number, b = 0.012) => once(`bar${[w, h, d, b]}`, () => {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], H: V3 = [w / 2, h / 2, d / 2], q = Math.min(b, w / 2.1, h / 2.1, d / 2.1), id = new Map<string, number>(), S = [-1, 1];
  for (const x of S) for (const y of S) for (const z of S) for (let ax = 0; ax < 3; ax++) { const sg: V3 = [x, y, z]; id.set(`${x}${y}${z}${ax}`, pos.length / 3); sg.forEach((v, i) => { pos.push(v * (H[i]! - (i === ax ? 0 : q))); nor.push(i === ax ? v : 0); }); }
  const at = (s: number[], ax: number) => id.get(`${s[0]}${s[1]}${s[2]}${ax}`)!, V = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (a: number, b2: number, c: number) => { const A = V(a), n = V(b2).sub(A).cross(V(c).sub(A)); if (n.dot(V(a).add(V(b2)).add(V(c))) >= 0) idx.push(a, b2, c); else idx.push(a, c, b2); };
  const sgn = (ax: number, a: number, u: number, bv: number, v: number, cv: number) => { const s = [0, 0, 0]; s[ax] = a; s[u] = bv; s[v] = cv; return s; };
  for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, v = (ax + 2) % 3; for (const s of S) { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => at(sgn(ax, s, u, i!, v, j!), ax)); tri(c[0]!, c[1]!, c[2]!); tri(c[0]!, c[2]!, c[3]!); }
    for (const i of S) for (const j of S) { const a = sgn(ax, -1, u, i, v, j), e = sgn(ax, 1, u, i, v, j); tri(at(a, u), at(e, u), at(e, v)); tri(at(a, u), at(e, v), at(a, v)); } }
  for (const x of S) for (const y of S) for (const z of S) tri(at([x, y, z], 0), at([x, y, z], 1), at([x, y, z], 2));
  return build(pos, idx, nor);
});
/** Soft arch (flat foot, round shoulders): points from the right foot over the top to the left foot. */
function arch(w: number, h: number, n = 26, p = 2.5): P2[] {
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (Math.PI * i) / n, c = Math.cos(a), s = Math.sin(a);
    out.push([(w / 2) * Math.sign(c) * Math.abs(c) ** (2 / p), i === 0 || i === n ? 0 : h * s ** (2 / p)]);
  }
  return out;
}

/* ------------------------------------------------ one continuous wall line ------------------------------------------------ */
/** A stop on the wall's centre line: place, walking direction, height of the top there, slope, and the round of a wall end. */
interface Stop { x: number; z: number; tx: number; tz: number; h: number; s: number; end: number }
const T = HALL.wall, CAP = 0.055, LOW = SIZE.wallCutH - CAP, FULL = SIZE.wallFullH - CAP, RC = 0.36, RISE = 0.42;
const WX = HALL.x1 + T / 2, WZ = HALL.z1 + T / 2;
/** The back wall's top line rises in three soft waves, one above each area. */
const crest = (x: number) => { let h = 0; for (const b of Object.values(BAYS)) { const u = Math.abs(x - b.x) / (b.w / 2 + 0.12); if (u < 1) h += RISE * Math.cos((Math.PI / 2) * u) ** 2; } return h; };
const smooth = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * k * (k * (k * 6 - 15) + 10); };
/** From the door round the whole hall and back to the door. rich = with the changing height. */
function wallLine(rich: boolean): Stop[] {
  const out: Stop[] = [], add = (x: number, z: number, tx: number, tz: number, h: number, end = 0) => { out.push({ x, z, tx, tz, h, s: 0, end }); };
  const jambL = HALL.doorX - HALL.doorW / 2 - 0.12, jambR = HALL.doorX + HALL.doorW / 2 + 0.12, nose = 0.15;
  for (const a of [90, 62, 32, 0]) { const r = (a * Math.PI) / 180; add(jambL - nose + Math.sin(r) * nose, WZ, -1, 0, LOW, r); }
  const corner = (cx: number, cz: number, from: number, h: number) => {
    for (let i = 0; i <= 5; i++) { const a = from + (Math.PI / 2) * (i / 5); add(cx + Math.cos(a) * RC, cz + Math.sin(a) * RC, -Math.sin(a), Math.cos(a), h); }
  };
  const side = (z: number) => LOW + (FULL - LOW) * smooth((-5.75 - z) / 1.25);
  corner(-WX + RC, WZ - RC, Math.PI / 2, LOW);
  if (rich) for (let i = 0; i <= 11; i++) { const z = -5.75 - 1.25 * (i / 11); add(-WX, z, 0, -1, side(z)); }
  corner(-WX + RC, -WZ + RC, Math.PI, rich ? FULL : LOW);
  if (rich) for (const b of Object.values(BAYS)) { const W = b.w / 2 + 0.12; for (let i = 0; i <= 11; i++) { const x = b.x - W + (W * 2 * i) / 11; add(x, -WZ, 1, 0, FULL + crest(x)); } }
  corner(WX - RC, -WZ + RC, -Math.PI / 2, rich ? FULL : LOW);
  if (rich) for (let i = 11; i >= 0; i--) { const z = -5.75 - 1.25 * (i / 11); add(WX, z, 0, 1, side(z)); }
  corner(WX - RC, WZ - RC, 0, LOW);
  for (const a of [0, 32, 62, 90]) { const r = (a * Math.PI) / 180; add(jambR + nose - Math.sin(r) * nose, WZ, -1, 0, LOW, -r); }
  for (let i = 1; i < out.length - 1; i++) {
    const a = out[i - 1]!, b = out[i + 1]!, l = Math.hypot(b.x - a.x, b.z - a.z);
    if (l > 1e-6) out[i]!.s = (b.h - a.h) / l;
  }
  return out;
}
/** Draws a cross section along the wall. Points are [outwards, height]; up on the inside, down on the outside.
    lean: heights count from the wall's top and tilt with its slope (cap). */
function sweep(line: Stop[], sec: (p: Stop) => P2[], closed = false, lean = false) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], n = sec(line[0]!).length;
  for (const p of line) {
    const pts = sec(p), nx = p.tz, nz = -p.tx, L = lean ? Math.hypot(1, p.s) : 1, ux = lean ? (-p.s * p.tx) / L : 0, uy = 1 / L, uz = lean ? (-p.s * p.tz) / L : 0, y0 = lean ? p.h : 0;
    const ce = Math.cos(p.end), se = Math.sin(p.end);
    for (let j = 0; j < n; j++) {
      const [o, v] = pts[j]!, w = o * ce;
      pos.push(p.x + nx * w + ux * v, y0 + uy * v, p.z + nz * w + uz * v);
      const a = pts[closed ? (j + n - 1) % n : Math.max(0, j - 1)]!, b = pts[closed ? (j + 1) % n : Math.min(n - 1, j + 1)]!, c = pts[j]!;
      let du = 0, dv = 0;
      for (const [q, r] of [[a, c], [c, b]] as const) { const l = Math.hypot(r[0] - q[0], r[1] - q[1]); if (l > 1e-9) { du += (r[0] - q[0]) / l; dv += (r[1] - q[1]) / l; } }
      const l = Math.hypot(du, dv) || 1, no = -dv / l, nu = du / l; // left of the walking direction in the section = outside of the body
      const N = new THREE.Vector3((nx * ce) * no - p.tx * se * Math.abs(no), 0, (nz * ce) * no - p.tz * se * Math.abs(no)).add(new THREE.Vector3(ux, uy, uz).multiplyScalar(nu)).normalize();
      nor.push(N.x, N.y, N.z);
    }
  }
  for (let i = 0; i < line.length - 1; i++) for (let j = 0; j < (closed ? n : n - 1); j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n;
    idx.push(a, c, b, b, c, d);
  }
  return build(pos, idx, nor);
}
/** The same upward line of points on the inside and, mirrored, on the outside. */
function bothFaces(g: THREE.Object3D, line: Stop[], pts: P2[], m: THREE.Material) {
  put(g, sweep(line, () => pts.map(([o, y]) => [-o, y])), m);
  put(g, sweep(line, () => [...pts].reverse()), m);
}

/* ------------------------------------------------ 1 floor ------------------------------------------------ */
export function buildFloor(zones = ZONES): THREE.Group {
  const g = new THREE.Group(); g.name = "market-floor";
  const W = 21.3, z0 = -8.15, D = HALL.porch - z0, zc = z0 + D / 2, top = -0.006;
  // three soft layers: stone plate, thin shadow gap, warm wooden base
  put(g, slab(W, 0.12, D, 0.6, 0.035, 5), mat("sand"), { at: [0, top - 0.12, zc] });
  put(g, slab(W - 0.24, 0.06, D - 0.24, 0.5, 0.005, 4), mat("walnut"), { at: [0, top - 0.17, zc] });
  put(g, slab(W, 0.2, D, 0.6, 0.07, 5), mat("oak", "satin"), { at: [0, top - 0.36, zc] });
  // hall tiles, about 2 units apart, with hairline joints
  put(g, tile(20.4, 15.3, 0.3, 3), mat("sand"), { at: [0, -0.003, 0], shadow: false });
  const nx = 10, nz = 8, tx = 20 / nx, tz = 15 / nz, gap = 0.026, big = tile(tx - gap, tz - gap, 0.05, 2);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) put(g, big, mat((i + j) % 2 ? FLOOR : "cream", "satin"), { at: [-10 + tx * (i + 0.5), 0, -7.5 + tz * (j + 0.5)], shadow: false });
  // a small rounded stone in every crossing of the joints
  const gem = tile(0.17, 0.17, 0.03, 1);
  for (let i = 1; i < nx; i++) for (let j = 1; j < nz; j++) put(g, gem, mat("sage", "satin"), { at: [-10 + tx * i, 0.002, -7.5 + tz * j], rot: [0, Math.PI / 4, 0], shadow: false });
  // pavement in front of the shop: two rows of large pavers, set off by half
  const pz = 7.76, pd = (HALL.porch - 0.12 - pz) / 2, pw = 2.1, edge = 10.5;
  for (let r = 0; r < 2; r++) for (let i = 0; i <= 10; i++) {
    const a = Math.max(-edge, -edge + (i - r / 2) * pw), b = Math.min(edge, -edge + (i + 1 - r / 2) * pw); if (b - a < 0.2) continue;
    put(g, tile(+(b - a - 0.045).toFixed(3), pd - 0.045, 0.09, 2), mat((i * 3 + r * 4) % 5 === 0 ? "cream" : "linen"), { at: [(a + b) / 2, 0, pz + pd * (r + 0.5)], shadow: false });
  }
  put(g, tile(HALL.doorW, 0.3, 0.03, 1), mat("oak", "satin"), { at: [HALL.doorX, 0.003, HALL.z1 + 0.11], shadow: false });
  for (const [x, z, w, d, c] of zones) {
    put(g, band(w, d, 0.6, 0.13), mat(c), { at: [x, 0.004, z], shadow: false });
    put(g, band(w - 0.4, d - 0.4, 0.4, 0.035, 6), mat(c), { at: [x, 0.004, z], shadow: false });
  }
  return fold(g);
}

/* ------------------------------------------------ greenery and small ledge things ------------------------------------------------ */
/** Bumpy leaf ball: the soft core of bushes and bouquets. */
const core = (r: number, seed: number, detail = 1) => once(`core${[r, seed, detail]}`, () => {
  const src = new THREE.IcosahedronGeometry(1, detail), p = src.attributes.position!, R = rng(seed), key = new Map<string, number>(), pos: number[] = [], idx: number[] = [], nor: number[] = [], v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k = `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`; let q = key.get(k);
    if (q === undefined) { const l = r * (0.96 + 0.07 * R()); q = pos.length / 3; pos.push(v.x * l, v.y * l, v.z * l); nor.push(v.x, v.y, v.z); key.set(k, q); }
    idx.push(q);
  }
  return build(pos, idx, nor);
});
/** A coat of plump leaves round a ball, shaded like one soft volume. */
const coat = (r: number, seed: number, n = 40, size = 0.56) => once(`coat${[r, seed, n, size]}`, () => {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], R = rng(seed), O = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const y = 1 - (1.72 * (i + 0.5)) / n, a = i * 2.39996 + R() * 0.7, c = Math.sqrt(Math.max(0, 1 - y * y));
    O.set(Math.cos(a) * c, y, Math.sin(a) * c);
    d.set(R() - 0.5, -0.55 + (y > 0.75 ? R() : 0), R() - 0.5).addScaledVector(O, -d.dot(O)); d.addScaledVector(O, -d.dot(O)).normalize(); s.crossVectors(d, O).normalize();
    const L = r * size * (0.9 + R() * 0.3), W = L * 0.36, b = pos.length / 3;
    for (const [u, w, ro] of [[-0.35, 0, 0.95], [0, -1, 1.0], [0, 1, 1.0], [0.45, -0.8, 1.02], [0.45, 0.8, 1.02], [0.95, 0, 1.015], [0.22, 0, 1.07]] as const) {
      const tu = u * L, tw = w * W; q.copy(O).multiplyScalar(Math.sqrt(Math.max(0.01, (ro * r) ** 2 - tu * tu - tw * tw))).addScaledVector(d, tu).addScaledVector(s, tw); pos.push(q.x, q.y, q.z);
      m.copy(q).normalize().addScaledVector(s, w * 0.3).addScaledVector(d, u * 0.55).normalize(); nor.push(m.x, m.y, m.z);
    }
    for (const [i0, i1] of [[0, 1], [1, 3], [3, 5], [5, 4], [4, 2], [2, 0]] as const) idx.push(b + 6, b + i1, b + i0);
  }
  return build(pos, idx, nor);
});
function bush(p: THREE.Object3D, at: V3, r: number, seed: number, leafC: ColorName, coreC: ColorName, n = 40) {
  put(p, core(r, seed, 1), mat(coreC), { at }); put(p, coat(r, seed, n), mat(leafC), { at });
}
/** Pointed leaf with a soft crease, both sides, root at the origin, growing along +Z and bending down. */
const blade = (len: number, wid: number, droop = 0.35, fold = 0.18, nu = 6, nv = 4) => once(`blade${[len, wid, droop, fold, nu, nv]}`, () => {
  const pos: number[] = [], idx: number[] = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= nu; i++) { const u = i / nu, w = (wid / 2) * Math.max(0.04, Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05) ** 0.74)) ** 0.7 * (i === nu ? 0 : 1), a = droop * u * 1.6; for (let j = 0; j <= nv; j++) { const s = j / (nv / 2) - 1; pos.push(s * w, -(1 - Math.cos(a)) * len * 0.62 + Math.abs(s) * w * fold * 2 - (side < 0 ? 0.004 : 0), u * len * (1 - droop * 0.12 * u)); } }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  }
  return build(pos, idx);
});
/** Flower head made of round petals, facing +Y. */
const blossom = (r: number, petals = 5, dish = 0.25, under = false) => once(`blossom${[r, petals, dish, under]}`, () => {
  const n = petals * 4, pos = [0, 0, 0], idx: number[] = [];
  for (let i = 0; i < n; i++) { const e = [0, 0.16, 0.5, 0.84][i % 4]!, a = ((Math.floor(i / 4) + e) / petals) * Math.PI * 2, k = [0.52, 0.86, 1, 0.86][i % 4]!; pos.push(Math.cos(a) * r * k, dish * r * k, Math.sin(a) * r * k); idx.push(0, 1 + ((i + 1) % n), 1 + i); }
  if (under) { const b = n + 1; pos.push(...pos.slice(0, (n + 1) * 3).map((v, i) => (i % 3 === 1 ? v - 0.003 : v))); for (let i = 0; i < n; i++) idx.push(b, b + 1 + i, b + 1 + ((i + 1) % n)); }
  return build(pos, idx);
});
function ledgePlant(p: THREE.Object3D, at: V3, pot: ColorName, seed: number, kind: "trail" | "tuft") {
  const g = new THREE.Group(), R = rng(seed); g.position.set(...at); p.add(g);
  put(g, lathe([[0.068, 0], [0.09, 0.115], [0.103, 0.12], [0.1, 0.152], [0.078, 0.145]], 10), mat(pot));
  put(g, core(0.082, seed, 0), mat("leafDark"), { at: [0, 0.15, 0], shadow: false });
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + R(), up = kind === "tuft" ? 0.45 + 0.65 * R() : 0.05 + R() * 0.6;
    const h = new THREE.Group(); h.position.set(Math.cos(a) * 0.02, 0.145, Math.sin(a) * 0.02); h.rotation.set(0, a, 0); g.add(h);
    put(h, blade(kind === "tuft" ? 0.23 : 0.19, 0.1, kind === "tuft" ? 0.5 : 0.95, 0.2, 3, 2), mat(i % 3 ? "leaf" : "leafDark"), { rot: [-up, 0, 0] });
  }
}
function jar(p: THREE.Object3D, at: V3, fill: ColorName, lid: ColorName, s = 1) {
  const g = new THREE.Group(); g.position.set(...at); g.scale.setScalar(s); p.add(g);
  put(g, lathe([[0.074, 0], [0.083, 0.02], [0.083, 0.135], [0.06, 0.17]], 10), mat(fill, "satin"));
  put(g, lathe([[0.073, 0.168], [0.073, 0.202], [0.058, 0.212], [0, 0.213]], 10), mat(lid, "satin"));
  put(g, cyl(0.085, 0.085, 0.06, 10, true), mat("cream"), { at: [0, 0.075, 0], shadow: false });
}
function crate(p: THREE.Object3D, at: V3, w: number, fill: [ColorName, V3][]) {
  const g = new THREE.Group(), d = 0.21, o = mat("honey"); g.position.set(...at); p.add(g);
  for (const y of [0.045, 0.125]) put(g, bar(w, 0.066, 0.018, 0.008), o, { at: [0, y, d / 2 - 0.009] });
  for (const s of [-1, 1]) put(g, bar(0.018, 0.15, d - 0.02, 0.008), o, { at: [s * (w / 2 - 0.012), 0.083, 0] });
  put(g, bar(w - 0.02, 0.09, d - 0.03, 0.008), mat("walnut"), { at: [0, 0.05, -0.01], shadow: false });
  const n = fill.length; fill.forEach(([c, sc], i) => put(g, sph(0.072, 8, 6), mat(c, "satin"), { at: [((i - (n - 1) / 2) * (w - 0.15)) / Math.max(1, n - 1), 0.14 + (i % 2) * 0.02, i % 2 ? -0.02 : 0.02], scale: sc }));
}

/* ------------------------------------------------ 2 walls ------------------------------------------------ */
const RAIL = 0.66, NICHE = { y: 0.73, h: 1.5, deep: 0.13 };
export function buildWalls(): THREE.Group { return run(wallSlices()); }
/** The same in slices. */
export function* wallSlices(): Generator<void, THREE.Group> {
  const g = new THREE.Group(); g.name = "market-walls";
  const rich = wallLine(true), low = wallLine(false), wall = mat("cream"), wood = mat("oak", "satin"), wain = mat("sage");
  // upper wall: outside all round; inside everywhere but the straight back, which has niches cut into it
  const back0 = -WX + RC, back1 = WX - RC, mid = rich.findIndex((p) => p.tx > 0.999), last = rich.length - 1 - [...rich].reverse().findIndex((p) => p.tx > 0.999);
  put(g, sweep(rich, (p) => [[T / 2, p.h], [T / 2, 0]]), wall);
  for (const part of [rich.slice(0, mid + 1), rich.slice(last)]) put(g, sweep(part, (p) => [[-T / 2, 0], [-T / 2, p.h]]), wall);
  const face = new THREE.Shape(); face.moveTo(back0, 0); face.lineTo(back1, 0);
  for (const p of rich.slice(mid, last + 1).reverse()) face.lineTo(p.x, p.h);
  face.closePath();
  for (const b of Object.values(BAYS)) {
    const pts = arch(b.w, NICHE.h, 22), n = pts.length, pos: number[] = [], nor: number[] = [], idx: number[] = [], fan: number[] = [], at: V3 = [b.x, NICHE.y, HALL.z0];
    const hole = new THREE.Path(); [...pts].reverse().forEach(([x, y], i) => (i ? hole.lineTo(b.x + x, NICHE.y + y) : hole.moveTo(b.x + x, NICHE.y + y))); hole.closePath(); face.holes.push(hole);
    pts.forEach(([x, y], i) => { const a = pts[Math.max(0, i - 1)]!, c = pts[Math.min(n - 1, i + 1)]!, dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy); for (const z of [0, -NICHE.deep]) { pos.push(x, y, z); nor.push(-dy / l, dx / l, 0); } });
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    for (let i = 1; i < n - 1; i++) fan.push(0, i, i + 1);
    put(g, build(pos, idx, nor), wall, { at });
    put(g, build(pts.flatMap(([x, y]) => [x, y, 0]), fan, pts.flatMap(() => [0, 0, 1])), mat(b.color), { at: [b.x, NICHE.y, HALL.z0 - NICHE.deep] });
    pipe(g, pts.map(([x, y]): V3 => [b.x + x, NICHE.y + y, HALL.z0 + 0.004]), 0.034, wood, 0, 5);
  }
  put(g, new THREE.ShapeGeometry(face), wall, { at: [0, 0, HALL.z0] });
  yield;
  // wainscot, rail, skirting: one line round the whole hall
  bothFaces(g, low, [[T / 2 + 0.022, 0.06], [T / 2 + 0.022, RAIL]], wain);
  bothFaces(g, low, [[T / 2 + 0.02, RAIL - 0.012], [T / 2 + 0.052, RAIL], [T / 2 + 0.05, RAIL + 0.036], [T / 2 - 0.002, RAIL + 0.05]], wood);
  bothFaces(g, low, [[T / 2 + 0.05, 0], [T / 2 + 0.05, 0.09], [T / 2 + 0.02, 0.11]], mat("linen"));
  // wooden cap that follows the top line
  put(g, sweep(rich, () => [[-0.135, -0.036], [-0.154, 0.004], [-0.105, 0.05], [0.105, 0.05], [0.154, 0.004], [0.135, -0.036]], true, true), wood);
  yield;
  // fine painted panels on the wainscot
  const panel = (w: number, x: number, z: number, turn: number) => { const q = new THREE.Group(); q.position.set(x, 0.385, z); q.rotation.y = turn; g.add(q); put(q, band(w, 0.36, 0.08, 0.02, 2), mat("linen"), { rot: [Math.PI / 2, 0, 0], shadow: false }); }, o = T / 2 + 0.026;
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) panel(2.5, s * (WX - o), -5.7 + i * 2.85, (-s * Math.PI) / 2);
  for (const x of [-8.4, -5.6, 6.35, 8.9]) panel(x > 8 ? 1.6 : 2.4, x, WZ + o, 0);
  for (const [x, w] of [[-3.98, 1.0], [-1.95, 2.5], [1.15, 2.5], [3.42, 1.4]] as const) panel(w, x, HALL.z0 + 0.026, 0);
  yield;
  // a ledge in the open niche over the meat counter, with things on them; the middle stays free for the round area sign
  const top = 1.5, zl = HALL.z0 + 0.03;
  for (const b of [BAYS.meat]) {
    const w = b.w - 0.5;
    put(g, bar(w, 0.05, 0.3, 0.018), wood, { at: [b.x, top - 0.025, zl] });
  }
  const m = BAYS.meat.x, one: V3 = [1, 1, 1];
  ledgePlant(g, [m - 1.9, top, zl], "terracotta", 3, "trail"); jar(g, [m - 1.5, top, zl], "apricot", "walnut", 1.15); jar(g, [m - 1.25, top, zl + 0.02], "sage", "walnut", 0.9);
  jar(g, [m + 0.8, top, zl], "butter", "walnut", 1.25); crate(g, [m + 1.22, top, zl], 0.42, [["terracotta", one], ["butter", one], ["terracotta", one]]); ledgePlant(g, [m + 1.86, top, zl], "cream", 9, "tuft");
  // two flat pilasters between the bays (they carry the wall lamps)
  for (const x of [-3.98, 3.42]) { put(g, bar(0.32, 1.34, 0.09, 0.025), mat("linen"), { at: [x, 1.38, HALL.z0 + 0.02] }); put(g, bar(0.42, 0.07, 0.15, 0.022), wood, { at: [x, 2.05, HALL.z0 + 0.04] }); }
  yield;
  // planters on the pavement, both sides of the entrance
  planter(g, [-0.93, 0, 8.005], 1.72, 21); planter(g, [3.73, 0, 8.005], 1.72, 44);
  yield;
  bench(g, [-2.95, 0, 7.985]); for (const [x, sd] of [[-4.45, 5], [6.55, 8]] as const) topiary(g, [x, 0, 8.0], sd);
  butcherRail(g);
  return fold(g);
}
/** Long rounded trough with leafy clipped bushes and a few flowers. */
function planter(p: THREE.Object3D, at: V3, w: number, seed: number) {
  const g = new THREE.Group(), R = rng(seed); g.position.set(...at); p.add(g);
  put(g, bar(w - 0.16, 0.05, 0.32, 0.01), mat("walnut"), { at: [0, 0.025, 0] });
  put(g, block(w, 0.32, 0.41, 0.14, 0.02, 3), mat("cream"), { at: [0, 0.04, 0] });
  put(g, block(w + 0.05, 0.06, 0.455, 0.16, 0.022, 3, "soft"), mat("oak", "satin"), { at: [0, 0.35, 0] });
  put(g, tile(w - 0.07, 0.35, 0.12, 2), mat("soil"), { at: [0, 0.412, 0], shadow: false });
  for (let i = 0; i < 3; i++) { const r = i === 1 ? 0.245 : 0.21; bush(g, [(i - 1) * 0.53, 0.38 + r * 0.76, 0], r, seed + i, i === 1 ? "leaf" : "leafDark", i === 1 ? "leaf" : "leafDark", i === 1 ? 34 : 28); }
  for (const [x, z] of [[-0.28, 0.14], [0.28, 0.13], [-0.75, 0.11], [0.75, 0.1]] as const) {
    const h = 0.47 + R() * 0.07, f = new THREE.Group(); f.position.set(x, h, z); f.rotation.set(0.35, R(), 0); g.add(f);
    put(f, blossom(0.085, 5, 0.3), mat("porcelain")); put(f, sph(0.027, 6, 3), mat("butter"), { at: [0, 0.012, 0], shadow: false });
  }
}

/** Low bench under the front wall: thick soft seat on two rounded feet, a folded throw at one end. */
function bench(p: THREE.Object3D, at: V3) {
  const g = new THREE.Group(), wood = mat("oak", "satin"); g.position.set(...at); p.add(g);
  for (const z of [-0.1, 0.1]) put(g, block(1.7, 0.066, 0.185, 0.085, 0.024, 3, "soft"), wood, { at: [0, 0.4, z] });
  for (const s of [-1, 1]) { put(g, bar(0.1, 0.38, 0.28, 0.025), mat("pine", "satin"), { at: [s * 0.62, 0.21, 0] }); put(g, bar(0.17, 0.04, 0.35, 0.014), mat("pine", "satin"), { at: [s * 0.62, 0.02, 0] }); }
  put(g, bar(1.14, 0.05, 0.05, 0.016), mat("pine", "satin"), { at: [0, 0.2, 0] });
  for (const [x, c] of [[0.52, "blush"], [0.03, "butter"]] as const) put(g, block(0.44, 0.066, 0.37, 0.09, 0.03, 3, "soft"), mat(c, "fabric"), { at: [x, 0.464, 0] });
}
/** Two clipped balls on a stem in a round pot. */
function topiary(p: THREE.Object3D, at: V3, seed: number) {
  const g = new THREE.Group(); g.position.set(...at); p.add(g);
  put(g, lathe([[0.115, 0], [0.13, 0.012], [0.172, 0.27], [0.19, 0.28], [0.19, 0.325], [0.176, 0.336], [0.155, 0.3]], 14), mat("terracotta"));
  put(g, cyl(0.158, 0.158, 0.02, 14), mat("soil"), { at: [0, 0.3, 0], shadow: false }); put(g, cyl(0.018, 0.022, 0.7, 7, true), mat("honey"), { at: [0, 0.6, 0] });
  bush(g, [0, 0.55, 0], 0.215, seed, "leafDark", "leafDark", 28); bush(g, [0, 0.89, 0], 0.15, seed + 1, "leafDark", "leafDark", 20);
}
/** Under the butcher's ledge: glazed tiles on the wall, a brass rail and what hangs from it. */
function butcherRail(p: THREE.Object3D) {
  const g = new THREE.Group(), zb = HALL.z0 - NICHE.deep + 0.006, y = 1.415, zr = HALL.z0 + 0.105, br = mat("brass", "metal"), cx = BAYS.meat.x; g.position.set(cx, 0, 0); p.add(g);
  const tw = 0.325, th = 0.165; for (let r = 0; r < 4; r++) for (let i = 0; i < 17 - (r % 2); i++) { const x = (i - (16 - (r % 2)) / 2) * tw; if (Math.abs(x) < 2.72 - r * 0.045) put(g, tile(tw - 0.02, th - 0.02, 0.025, 1), mat("porcelain", "gloss"), { at: [x, 0.83 + r * th, zb], rot: [Math.PI / 2, 0, 0], shadow: false }); }
  put(g, cyl(0.013, 0.013, 4.3, 7), br, { at: [0, y, zr], rot: [0, 0, Math.PI / 2] });
  for (const x of [-2.13, -0.71, 0.71, 2.13]) { put(g, sph(0.024, 6, 4), br, { at: [x, y, zr] }); put(g, cyl(0.009, 0.009, 0.07, 5, true), br, { at: [x, y + 0.035, zr], shadow: false }); }
  const hook = (x: number) => { const h = new THREE.Group(); h.position.set(x, y - 0.055, zr + 0.004); g.add(h); put(h, torus(0.02, 0.0055, 3, 6), br, { at: [0, 0.052, 0], rot: [0, Math.PI / 2, 0], shadow: false }); put(h, cyl(0.0055, 0.0055, 0.045, 4, true), br, { at: [0, 0.012, 0], shadow: false }); return h; };
  // copper pans, big to small
  for (const [x, r] of [[-1.92, 0.125], [-1.58, 0.105], [-1.28, 0.085]] as const) {
    const h = hook(x), len = 0.17; put(h, bar(0.03, len, 0.014, 0.006), mat("walnut", "satin"), { at: [0, -len / 2, 0] });
    put(h, lathe([[0, 0.012], [r * 0.82, 0.012], [r, 0.052], [r + 0.008, 0.054], [r + 0.004, 0.044], [r * 0.86, 0], [0, 0]], 14), mat("brass", "satin"), { at: [0, -len - r + 0.012, 0.012], rot: [-Math.PI / 2, 0, 0] });
  }
  // strings of sausages
  for (const [x, n, w, d] of [[-0.42, 6, 0.44, 0.26], [0.42, 6, 0.44, 0.26]] as const) {
    hook(x - w / 2); hook(x + w / 2); const P = (u: number): P2 => [x + (u - 0.5) * w, y - 0.07 - d * (1 - (2 * u - 1) ** 2)];
    for (let i = 0; i < n; i++) { const a = P(i / n), b = P((i + 1) / n), l = Math.hypot(b[0] - a[0], b[1] - a[1]); put(g, caps(0.031, l - 0.052, 2, 6), mat("terracotta", "satin"), { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, zr + 0.012 + (i % 2) * 0.006], rot: [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2] }); }
  }
  // two hams with a string collar
  for (const [x, k] of [[1.2, 1], [1.56, 0.88]] as const) {
    const h = hook(x), m = new THREE.Group(); m.scale.setScalar(k); h.add(m);
    put(m, lathe([[0, -0.37], [0.05, -0.36], [0.094, -0.31], [0.105, -0.24], [0.083, -0.15], [0.04, -0.075], [0.03, -0.045]], 12), mat("rose", "satin"), { scale: [1, 1, 0.8] });
    put(m, lathe([[0.0305, -0.05], [0.026, -0.02], [0.032, 0.005], [0.018, 0.018], [0, 0.018]], 8), mat("cream", "satin")); for (const [r, yy] of [[0.1, -0.2], [0.106, -0.27]] as const) put(m, torus(r, 0.006, 3, 10), mat("cream"), { at: [0, yy, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.82, 1], shadow: false });
  }
  // board for serving
  const b = hook(1.93); put(b, once("servBoard", () => { const s = new THREE.Shape(outline(0.21, 0.27, 0.06, 3).map(([x, yy]) => new THREE.Vector2(x, yy))); return new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 }); }), mat("honey", "satin"), { at: [0, -0.21, -0.004] }); put(b, bar(0.045, 0.1, 0.02, 0.008), mat("honey", "satin"), { at: [0, -0.04, 0.003] });
}

/* ------------------------------------------------ 3 entrance ------------------------------------------------ */
/** Raised picture of a shopping basket (front to +Z, origin under its middle). */
export const basketIcon: Good = () => {
  const g = new THREE.Group(), s = new THREE.Shape(([[-0.1, 0], [0.1, 0], [0.135, 0.15], [-0.135, 0.15]] as P2[]).map(([x, y]) => new THREE.Vector2(x, y)));
  put(g, new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 2 }), mat("cream", "satin"), { at: [0, 0.014, 0] });
  put(g, rbox(0.33, 0.036, 0.07, 0.016, 1), mat("butter", "satin"), { at: [0, 0.165, 0.015] });
  put(g, torus(0.105, 0.013, 5, 12, Math.PI), mat("butter", "satin"), { at: [0, 0.175, 0.015] });
  for (const x of [-0.062, 0, 0.062]) put(g, caps(0.011, 0.075, 1, 6), mat("terracotta"), { at: [x, 0.08, 0.045], rot: [0, 0, -x * 1.6] });
  return g;
};
function disc(g: THREE.Object3D, r: number, color: ColorName, icon: Good, both = false) {
  put(g, once(`rim${r}`, () => { const l = new THREE.LatheGeometry([[r - 0.075, -0.028], [r - 0.012, -0.028], [r, -0.008], [r - 0.004, 0.02], [r - 0.026, 0.036], [r - 0.05, 0.026], [r - 0.056, -0.004]].map(([x, y]) => new THREE.Vector2(x, y)), 32); l.rotateX(Math.PI / 2); return l; }), mat("porcelain", "satin"));
  put(g, cyl(r - 0.045, r - 0.045, 0.05, 28), mat(color, "satin"), { rot: [Math.PI / 2, 0, 0], at: [0, 0, -0.012] });
  emblem(g, r, icon); if (both) { const q = new THREE.Group(); q.position.z = -0.037; q.rotation.y = Math.PI; g.add(q); emblem(q, r, icon); }
}
/** The product becomes a raised picture: centred, sized to the disc, flat ones tipped up so you see their face. */
function emblem(g: THREE.Object3D, r: number, icon: Good) {
  const i = icon(), tip = new THREE.Group(), h = new THREE.Group(), b = new THREE.Box3().setFromObject(i), s = b.getSize(new THREE.Vector3());
  if (s.y < s.z * 0.55) i.rotation.x = 1.05;
  tip.add(i); b.setFromObject(tip); b.getSize(s); i.position.sub(b.getCenter(new THREE.Vector3()));
  const k = (r * 1.42) / Math.max(0.001, Math.hypot(s.x, s.y) * 0.62 + Math.max(s.x, s.y) * 0.5), flat = Math.min(1, 0.14 / Math.max(0.001, s.z * k));
  h.add(tip); h.scale.set(k, k, k * flat); h.position.set(0, 0.012, 0.004 + (s.z * k * flat) / 2); g.add(h);
}
/** Lantern posts beside the entrance, in the entrance's own space (the lamps sit on them). */
const LANTERN = { x: 2.52, y: 1.8, z: -0.03 };
export function buildEntrance(): Piece { return run(entranceSlices()); }
/** The same in slices. */
export function* entranceSlices(): Generator<void, Piece> {
  const g = new THREE.Group(), frame = mat("pine", "satin"), brass = mat("brass", "metal"), half = HALL.doorW / 2, H = 1.9, pw = 0.12;
  // portal: slim, round shoulders
  const o = new THREE.Shape(), W = half + pw, r = 0.28;
  o.moveTo(-W, 0); o.lineTo(-W, H - r); o.absarc(-W + r, H - r, r, Math.PI, Math.PI / 2, true); o.lineTo(W - r, H); o.absarc(W - r, H - r, r, Math.PI / 2, 0, true); o.lineTo(W, 0);
  o.lineTo(half, 0); o.lineTo(half, H - r); o.absarc(half - r + pw, H - r, r - pw, 0, Math.PI / 2, false); o.lineTo(-half + r - pw, H - pw); o.absarc(-half + r - pw, H - r, r - pw, Math.PI / 2, Math.PI, false); o.lineTo(-half, 0);
  const e = 0.022; put(g, new THREE.ExtrudeGeometry(o, { depth: 0.2 - e * 2, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: 5 }), frame, { at: [0, 0, -0.1 + e] });
  for (const s of [-1, 1]) put(g, bar(pw + 0.04, 0.08, 0.25, 0.02), brass, { at: [s * (half + pw / 2), 0.04, 0] });
  // sliding rail inside, held by two lantern posts on the low walls
  const zr = -0.212, y1 = 1.75, cap = SIZE.wallCutH;
  put(g, cyl(0.021, 0.021, LANTERN.x * 2, 8), brass, { at: [0, y1, zr], rot: [0, 0, Math.PI / 2] });
  for (const s of [-1, 1]) {
    put(g, sph(0.034, 8, 6), brass, { at: [s * LANTERN.x, y1, zr] });
    put(g, lathe([[0.075, 0], [0.078, 0.02], [0.05, 0.034], [0.028, 0.07], [0.026, 0.72], [0.03, 0.75], [0, 0.755]], 10), frame, { at: [s * LANTERN.x, cap - 0.012, LANTERN.z] });
    put(g, bar(0.03, 0.036, 0.2, 0.01), brass, { at: [s * LANTERN.x, y1, (zr + LANTERN.z) / 2] });
    put(g, bar(0.04, 0.05, 0.14, 0.012), frame, { at: [s * (half + pw / 2), y1, -0.15] });
  }
  yield;
  // two leaves
  const lw = half - 0.012, lh = 1.6, leaves: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group(); l.name = s < 0 ? "mv-door-left" : "mv-door-right"; l.position.set((s * half) / 2, 0, zr); g.add(l); leaves.push(l);
    const v2 = (q: P2[]) => q.map(([x, y]) => new THREE.Vector2(x, y)), iw = lw - 0.11, ih = lh - 0.11, q = new THREE.Shape(v2(outline(lw, lh, 0.13, 4))); q.holes.push(new THREE.Path(v2(outline(iw, ih, 0.085, 4).reverse())));
    put(l, new THREE.ExtrudeGeometry(q, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelOffset: -0.01, bevelSegments: 1 }), frame, { at: [0, 0.035 + lh / 2, -0.012] });
    put(l, bar(iw + 0.02, ih + 0.02, 0.014, 0.004), mat("glass", "glass"), { at: [0, 0.035 + lh / 2, 0], shadow: false });
    for (const f of [-1, 1]) { const x = -s * (lw / 2 - 0.14), z = f * 0.052; put(l, caps(0.02, 0.46, 2, 7), brass, { at: [x, 0.95, z] }); for (const y of [0.78, 1.12]) put(l, cyl(0.012, 0.012, 0.05, 6), brass, { at: [x, y, z / 2], rot: [Math.PI / 2, 0, 0] }); }
    for (const x of [-0.36, 0.36]) put(l, bar(0.06, 0.13, 0.03, 0.01), brass, { at: [x, 1.69, 0] });
    fold(l);
  }
  yield;
  // small scalloped awning on the outside
  const n = 9, aw = 2.74, w = aw / n, y0 = 1.92, prof: P2[] = [[0.08, y0], [0.19, y0 - 0.025], [0.31, y0 - 0.085], [0.42, y0 - 0.18]], th = 0.026;
  const loop: P2[] = [...prof, ...[...prof].reverse().map(([z, y]): P2 => [z - th * 0.6, y - th])];
  const strip = once("awning", () => {
    const pos: number[] = [], idx: number[] = [], N = loop.length;
    for (let j = 0; j < N; j++) { const a = loop[j]!, b = loop[(j + 1) % N]!, q = pos.length / 3; for (const [z, y] of [a, b]) for (const x of [-w / 2, w / 2]) pos.push(x, y, z); idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { const q = pos.length / 3; for (const [z, y] of [loop[j]!, loop[j + 1]!, loop[N - 2 - j]!, loop[N - 1 - j]!]) pos.push((s * w) / 2, y, z); if (s > 0) idx.push(q, q + 2, q + 1, q, q + 3, q + 2); else idx.push(q, q + 1, q + 2, q, q + 2, q + 3); }
    return build(pos, idx);
  });
  const lip = once("scallop", () => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0.02); s.lineTo(-w / 2, -0.03); for (let i = 1; i < 10; i++) { const a = Math.PI + (Math.PI * i) / 10; s.lineTo((Math.cos(a) * w) / 2, -0.03 + Math.sin(a) * 0.09); } s.lineTo(w / 2, -0.03); s.lineTo(w / 2, 0.02); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: false }); });
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w, m = mat(i % 2 ? "cream" : "terracotta"); put(g, strip, m, { at: [x, 0, 0] }); put(g, lip, m, { at: [x, y0 - 0.19, 0.405] }); }
  yield;
  // round sign on the head of the portal
  const sg = new THREE.Group(); sg.position.set(0, 2.15, 0.06); sg.rotation.x = -0.2; g.add(sg); disc(sg, 0.27, "pine", basketIcon, true);
  put(g, bar(0.14, 0.16, 0.05, 0.015), frame, { at: [0, 1.93, 0.0] });
  // door mat with a soft border
  put(g, slab(1.9, 0.022, 0.84, 0.18, 0.009, 4), mat("sand", "fabric"), { at: [0, 0.001, 0.95], shadow: false });
  put(g, tile(1.72, 0.66, 0.12, 4), mat("pine", "fabric"), { at: [0, 0.0265, 0.95], shadow: false });
  put(g, band(1.56, 0.5, 0.08, 0.026, 4), mat("cream", "fabric"), { at: [0, 0.03, 0.95], shadow: false });
  fold(g);
  const post = half + pw / 2;
  g.userData.solids = [[-post, 0, pw, 0.2], [post, 0, pw, 0.2]];
  return piece("entrance", g, { label: "入口", footprint: [0, 0], height: 2.42, anchors: [
    { name: "outside", at: [0, 0, 0.95], facing: Math.PI, pose: "stand", approach: [0, 0.95] }, { name: "inside", at: [0, 0, -0.95], facing: Math.PI, pose: "stand", approach: [0, -0.95] },
  ] }, (k) => { const q = smooth(k) * half; leaves[0]!.position.x = -half / 2 - q; leaves[1]!.position.x = half / 2 + q; });
}

/* ------------------------------------------------ 4 lamps ------------------------------------------------ */
/** Soft shine of the lamps. It lives in the lamps' own group, reads how bright the bulbs burn (the place turns them up at night)
    and fades itself: hardly there by day, a warm halo and a pool of light on the wall by night. The only materials outside mat(),
    since a glow needs a soft edge. */
function shine(bulbs: THREE.Group, at: V3[], pools: [V3, number, number][]) {
  const warm = mat("glowWarm", "glow"), first = bulbs.children.find((o) => o instanceof THREE.Mesh) as THREE.Mesh;
  const night = () => Math.min(1, Math.max(0, ((first.material as THREE.MeshStandardMaterial).emissiveIntensity - 1.15) / 1));
  const hm = new THREE.PointsMaterial({ color: warm.color, size: 1.25, transparent: true, depthWrite: false, toneMapped: false });
  hm.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("gl_PointSize = size;", "gl_PointSize = size * projectionMatrix[1][1];");
    s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\nfloat q = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); diffuseColor.a *= q * q * q;");
  };
  const dots = new THREE.BufferGeometry(); dots.setAttribute("position", new THREE.Float32BufferAttribute(at.flat(), 3));
  const h = new THREE.Points(dots, hm); h.name = "shine"; h.onBeforeRender = () => { hm.opacity = 0.06 + 0.72 * night(); }; bulbs.add(h);
  const pos: number[] = [], col: number[] = [], idx: number[] = [], n = 14, c = warm.color;
  for (const [[x, y, z], rx, ry] of pools) {
    const b = pos.length / 3; pos.push(x, y, z); col.push(c.r, c.g, c.b, 1);
    [[0.34, 0.68], [0.68, 0.22], [1, 0]].forEach(([q, a], k) => { for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; pos.push(x + Math.cos(t) * rx * q!, y + Math.sin(t) * ry * q!, z); col.push(c.r, c.g, c.b, a!); const j = (i + 1) % n, p = b + 1 + k * n; if (!k) idx.push(b, p + i, p + j); else idx.push(p - n + i, p + i, p + j, p - n + i, p + j, p - n + j); } });
  }
  const pg = build(pos, idx); pg.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  const pm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }), w = new THREE.Mesh(pg, pm);
  w.name = "shine-wall"; w.onBeforeRender = () => { pm.opacity = 0.03 + 0.4 * night(); }; bulbs.add(w);
}
export function buildPendants(): THREE.Group {
  const g = new THREE.Group(), bulbs = new THREE.Group(), br = mat("brass", "metal"), z0 = HALL.z0; g.name = "market-pendants"; bulbs.name = "mv-lamps"; g.add(bulbs);
  let n = 0; const all: V3[] = [], pools: [V3, number, number][] = [];
  const globe = (at: V3, r: number, up: 1 | -1) => { // up 1: hangs from its cap; -1: stands in it
    all.push(at);
    const b = put(bulbs, sph(r, 10, 7), mat("glowWarm", "glow"), { at, shadow: false, name: `lamp-${++n}` }); b.receiveShadow = false;
    put(g, lathe([[r * 0.6, -0.044], [r * 0.78, -0.042], [r * 0.66, -0.008], [0.032, 0.03], [0, 0.034]], 10), br, { at: [at[0], at[1] + up * (r + 0.004), at[2]], rot: [up > 0 ? 0 : Math.PI, 0, 0] });
  };
  // goosenecks: two above each bay; the ones over the counter reach out further
  for (const [b, dx, reach] of [[BAYS.drinks, 1.85, 0.7], [BAYS.meat, 2.3, 1.4], [BAYS.bakery, 1.85, 0.7]] as const) for (const s of [-1, 1]) {
    const x = b.x + s * dx, y = 2.03, t = 2.56, z = z0 + reach;
    put(g, lathe([[0.062, 0], [0.058, 0.018], [0.024, 0.03], [0, 0.03]], 12), br, { at: [x, y, z0], rot: [Math.PI / 2, 0, 0] });
    pipe(g, [[x, y, z0], [x, y, z0 + 0.13], [x, t, z0 + 0.2], [x, t, z], [x, t - 0.17, z]], 0.017, br, 0.13, 6, 3);
    globe([x, t - 0.3, z], 0.125, 1); pools.push([[x, t - 0.52, z0 + 0.016], 0.62 + reach * 0.24, 0.7 + reach * 0.16]);
  }
  // wall lamps on the pilasters
  for (const x of [-3.98, 3.42]) { put(g, bar(0.11, 0.2, 0.03, 0.012), br, { at: [x, 1.5, z0 + 0.078] }); pipe(g, [[x, 1.46, z0 + 0.07], [x, 1.46, z0 + 0.21], [x, 1.58, z0 + 0.21]], 0.014, br, 0.07, 6, 3); globe([x, 1.7, z0 + 0.21], 0.12, -1); pools.push([[x, 1.66, z0 + 0.074], 0.72, 0.62]); }
  // lanterns on the two posts beside the entrance
  for (const s of [-1, 1]) globe([ENTRANCE_AT[0] + s * LANTERN.x, LANTERN.y + 0.12, ENTRANCE_AT[2] + LANTERN.z], 0.11, -1);
  shine(bulbs, all, pools);
  return fold(g);
}

/* ------------------------------------------------ 5 signs ------------------------------------------------ */
/** Round sign on a slim brass arm. Origin on the wall's face at floor level: set it at [bay x, 0, -7.5]. Disc centre 1.95 up. */
export function areaSign(icon: Good, color: ColorName): THREE.Group {
  const g = new THREE.Group(), br = mat("brass", "metal"), d = new THREE.Group(); g.name = "area-sign";
  d.position.set(0, 1.95, 0.25); d.rotation.x = -0.22; g.add(d); disc(d, 0.32, color, icon);
  put(g, lathe([[0.056, 0], [0.052, 0.016], [0.022, 0.028], [0, 0.028]], 12), br, { at: [0, 2.38, 0], rot: [Math.PI / 2, 0, 0] });
  pipe(g, [[0, 2.38, 0], [0, 2.4, 0.17], [0, 2.23, 0.18]], 0.015, br, 0.09, 6, 3);
  return fold(g);
}
/** The same sign on a low rounded floor stand, 1.5 high, foot 0.36 across. */
export function floorSign(icon: Good, color: ColorName): THREE.Group {
  const g = new THREE.Group(), br = mat("brass", "metal"), d = new THREE.Group(); g.name = "floor-sign";
  put(g, lathe([[0.17, 0], [0.18, 0.012], [0.174, 0.036], [0.145, 0.05], [0.045, 0.062], [0.026, 0.09], [0, 0.092]], 22), mat("oak", "satin"));
  put(g, cyl(0.017, 0.017, 0.94, 8), br, { at: [0, 0.53, 0] });
  d.position.set(0, 1.22, 0.02); d.rotation.x = -0.22; g.add(d); disc(d, 0.28, color, icon);
  return fold(g);
}

/* ------------------------------------------------ 6 flower cart ------------------------------------------------ */
const tulip = () => once("tulip", () => {
  const pos: number[] = [], idx: number[] = [], rows: [number, number, number][] = [[0.012, 0, 0.8], [0.041, 0.017, 1], [0.046, 0.052, 0.82], [0.03, 0.094, 0]];
  for (let p = 0; p < 6; p++) { const inner = p % 2, b = pos.length / 3, a0 = (p * Math.PI) / 3;
    rows.forEach(([r, y, w]) => { for (const c of [-1, 0, 1]) { const a = a0 + c * w * 0.68, q = r * (inner ? 0.9 : 1) * (c ? 0.95 : 1.04); pos.push(Math.cos(a) * q, y * (inner ? 1.03 : 1), Math.sin(a) * q); } });
    for (let j = 0; j < 3; j++) for (let c = 0; c < 2; c++) { const k = b + j * 3 + c; idx.push(k, k + 3, k + 1); if (j < 2) idx.push(k + 1, k + 3, k + 4); } }
  // closed heart, so no gap shows between the petals
  const c = pos.length / 3; pos.push(0, 0.045, 0, 0, 0.004, 0); for (let i = 0; i < 6; i++) { const a = -(i * Math.PI) / 3; pos.push(Math.cos(a) * 0.037, 0.066, Math.sin(a) * 0.037); }
  for (let i = 0; i < 6; i++) { const p = c + 2 + i, q = c + 2 + ((i + 1) % 6); idx.push(c, p, q, c + 1, q, p); }
  return build(pos, idx);
});
type Bunch = "tulip" | "daisy" | "lavender" | "peony";
/** Metal bucket with a full, rounded bunch: leaves all round, heads on short stems in a dome. */
function bucket(p: THREE.Object3D, at: V3, kind: Bunch, c: ColorName, seed: number, n = 8) {
  const g = new THREE.Group(), R = rng(seed); g.position.set(...at); g.rotation.y = R() * 6; p.add(g);
  put(g, cyl(0.106, 0.084, 0.19, 11, true), mat("steel", "satin"), { at: [0, 0.095, 0] });
  put(g, lathe([[0.104, 0.184], [0.121, 0.196], [0.108, 0.212]], 11), mat("steel", "metal"));
  put(g, lathe([[0.092, 0.086], [0.102, 0.096], [0.095, 0.106]], 11), mat("steel", "metal"));
  const lav = kind === "lavender", tul = kind === "tulip"; put(g, core(0.1, seed, 0), mat("leafDark"), { at: [0, 0.2, 0], shadow: false });
  for (let i = 0; i < n; i++) {
    const u = (i + 0.3) / n, a = i * 2.39996 + R() * 0.2, lean = (0.08 + 1.05 * Math.sqrt(u)) * (lav ? 0.62 : tul ? 0.85 : 1), l = lav ? 0.12 + R() * 0.03 : tul ? 0.155 : 0.17;
    const s = new THREE.Group(), t = new THREE.Group(); s.position.set(0, 0.17, 0); s.rotation.y = a; t.rotation.x = lean; s.add(t); g.add(s);
    put(t, cyl(0.009, 0.009, l, 4, true), mat("leaf"), { at: [0, l / 2, 0], shadow: false });
    if (tul) put(t, tulip(), mat(c, "satin"), { at: [0, l - 0.01, 0], scale: 1.25 });
    else if (kind === "daisy") { put(t, blossom(0.085, 7, 0.2), mat(c), { at: [0, l, 0], rot: [0, R() * 3, 0] }); put(t, sph(0.03, 6, 3), mat("apricot"), { at: [0, l + 0.008, 0], scale: [1, 0.75, 1], shadow: false }); }
    else if (lav) put(t, lathe([[0.012, 0], [0.028, 0.02], [0.017, 0.045], [0.029, 0.066], [0.017, 0.093], [0.024, 0.112], [0, 0.165]], 6), mat(c), { at: [0, l, 0] });
    else { put(t, blossom(0.086, 6, 0.4), mat(c, "satin"), { at: [0, l - 0.01, 0], rot: [0, R() * 3, 0] }); put(t, blossom(0.06, 5, 0.8), mat("rose", "satin"), { at: [0, l + 0.002, 0], rot: [0, R() * 3, 0] }); put(t, sph(0.028, 6, 3), mat("butter", "satin"), { at: [0, l + 0.022, 0], shadow: false }); }
  }
  for (let i = 0; i < 5; i++) { const h = new THREE.Group(); h.position.set(0, 0.19, 0); h.rotation.y = i * 1.257 + 0.5; g.add(h); put(h, blade(lav ? 0.13 : 0.17, 0.085, 0.7, 0.15, 3, 2), mat(lav ? "sage" : i % 2 ? "leaf" : "leafDark"), { at: [0, 0, 0.055], rot: [-0.75, 0, 0] }); }
}
export function buildFlowerCart(): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), brass = mat("brass", "metal");
  // tray with a raised step at the back
  put(g, bar(1.04, 0.05, 0.52, 0.015), mat("honey"), { at: [-0.1, 0.365, 0] });
  for (const s of [-1, 1]) { put(g, bar(1.1, 0.14, 0.038, 0.014), wood, { at: [-0.1, 0.43, s * 0.27] }); put(g, bar(0.038, 0.14, 0.52, 0.014), wood, { at: [-0.1 + s * 0.532, 0.43, 0] }); }
  put(g, bar(1.02, 0.16, 0.24, 0.015), wood, { at: [-0.1, 0.46, -0.13] });
  // wheels
  for (const s of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(-0.3, 0.235, s * 0.316); g.add(w);
    put(w, torus(0.207, 0.027, 5, 18), mat("pine", "satin")); put(w, lathe([[0.046, -0.024], [0.046, 0.014], [0.032, 0.032], [0, 0.036]], 12), brass, { rot: [(s * Math.PI) / 2, 0, 0] });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.26; pipe(w, [[Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0], [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0]], 0.013, wood, 0, 5); }
  }
  put(g, cyl(0.016, 0.016, 0.62, 6), brass, { at: [-0.3, 0.235, 0], rot: [Math.PI / 2, 0, 0] });
  put(g, bar(0.08, 0.14, 0.44, 0.012), wood, { at: [-0.3, 0.29, 0] });
  // legs and handles
  for (const s of [-1, 1]) { rod(g, [0.3, 0.35, s * 0.2], [0.34, 0.012, s * 0.22], 0.022, wood, 8); pipe(g, [[0.2, 0.34, s * 0.235], [0.5, 0.35, s * 0.235], [0.67, 0.45, s * 0.235]], 0.02, wood, 0.12, 6); put(g, caps(0.027, 0.08, 2, 7), mat("pine", "satin"), { at: [0.632, 0.428, s * 0.235], rot: [0, 0, -1.04] }); }
  rod(g, [0.32, 0.14, -0.21], [0.32, 0.14, 0.21], 0.014, wood, 6);
  bucket(g, [-0.45, 0.39, 0.115], "daisy", "porcelain", 5, 8); bucket(g, [-0.1, 0.39, 0.115], "tulip", "rose", 8, 7); bucket(g, [0.25, 0.39, 0.115], "lavender", "lilac", 13, 9);
  bucket(g, [-0.29, 0.54, -0.13], "tulip", "butter", 17, 7); bucket(g, [0.08, 0.54, -0.13], "peony", "blush", 23, 7);
  fold(g);
  return piece("flower-cart", g, { label: "花車", footprint: [1.4, 0.7], height: 1.05, anchors: [{ name: "look", at: [0, 0, 0.72], facing: Math.PI, pose: "stand", approach: [0, 0.72] }] });
}

/* ------------------------------------------------ 7 big plant ------------------------------------------------ */
/** Broad oval leaf, softly cupped, bending along its whole length; both sides, root at the origin, growing along +Z. */
const paddle = (len: number, wid: number, droop: number, cup = 0.16) => once(`paddle${[len, wid, droop, cup]}`, () => {
  const U = [0, 0.04, 0.15, 0.32, 0.52, 0.71, 0.86, 0.95, 1], W = [0.1, 0.42, 0.78, 0.98, 1, 0.86, 0.6, 0.34, 0], pos: number[] = [], idx: number[] = [], n = U.length;
  for (const side of [1, -1]) {
    const base = pos.length / 3; let y = 0, z = 0;
    for (let i = 0; i < n; i++) {
      const u = U[i]!, a = droop * u; if (i) { const d = (u - U[i - 1]!) * len, m = droop * (u + U[i - 1]!) * 0.5; y -= Math.sin(m) * d; z += Math.cos(m) * d; }
      const w = (wid / 2) * W[i]!; for (const [q, h] of [[-1, 1], [0, 0], [1, 1]] as const) { const up = h * w * cup * 2; pos.push(q * w, y + Math.cos(a) * up - (side < 0 ? 0.005 : 0), z + Math.sin(a) * up); }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < 2; j++) { const a = base + i * 3 + j, b = a + 1, c = a + 3, d = c + 1; if (side > 0) idx.push(a, c, b); else idx.push(a, b, c); if (i < n - 2) { if (side > 0) idx.push(b, c, d); else idx.push(b, d, c); } }
  }
  return build(pos, idx);
});
/** Light middle rib that lies on a paddle leaf of the same measures. */
const rib = (len: number, droop: number) => once(`rib${[len, droop]}`, () => {
  const pos: number[] = [], idx: number[] = [], n = 5; let y = 0, z = 0;
  for (let i = 0; i <= n; i++) { const u = (i / n) * 0.9, a = droop * u; if (i) { const d = (0.9 / n) * len, m = droop * (u - 0.45 / n); y -= Math.sin(m) * d; z += Math.cos(m) * d; } const w = 0.0085 * (1 - (i / n) * 0.85); for (const q of [-1, 0, 1]) pos.push(q * w, y + Math.cos(a) * (q ? 0.0025 : 0.0085), z + Math.sin(a) * (q ? 0.0025 : 0.0085)); if (i) for (const j of [0, 1]) { const k = (i - 1) * 3 + j; idx.push(k, k + 3, k + 1, k + 1, k + 3, k + 4); } }
  return build(pos, idx);
});
export function buildPlant(): Piece {
  const g = new THREE.Group(), R = rng(4), wood = mat("oak", "satin");
  // turned pot in a wooden ring stand
  put(g, lathe([[0.14, 0.09], [0.17, 0.1], [0.236, 0.36], [0.256, 0.372], [0.256, 0.42], [0.238, 0.432], [0.214, 0.38]], 18), mat("cream", "satin"));
  put(g, lathe([[0.2, 0.232], [0.2195, 0.234], [0.2265, 0.276], [0.208, 0.278]], 18), mat("terracotta", "satin"), { shadow: false });
  put(g, cyl(0.216, 0.216, 0.02, 16), mat("soil"), { at: [0, 0.385, 0], shadow: false });
  put(g, torus(0.205, 0.02, 5, 18), wood, { at: [0, 0.185, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; rod(g, [Math.cos(a) * 0.216, 0.25, Math.sin(a) * 0.216], [Math.cos(a) * 0.25, 0.014, Math.sin(a) * 0.25], 0.02, wood, 7); }
  // a fountain of broad leaves on bowed stems: low and wide outside, steep in the middle
  const rings: [n: number, foot: number, lean: number, stem: number, len: number, wid: number, droop: number, c: ColorName][] =
    [[7, 0.11, 1.08, 0.2, 0.37, 0.275, 1.0, "leafDark"], [6, 0.08, 0.74, 0.34, 0.4, 0.29, 0.95, "leaf"], [5, 0.055, 0.42, 0.5, 0.39, 0.275, 0.9, "leafDark"], [3, 0.025, 0.16, 0.64, 0.33, 0.22, 0.75, "leaf"]];
  rings.forEach(([n, foot, lean, stem, len, wid, droop, c], t) => { for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + t * 0.52 + (R() - 0.5) * 0.24, le = lean + (R() - 0.5) * 0.12, st = stem * (0.93 + R() * 0.14), s = new THREE.Group(); s.rotation.y = a; g.add(s);
    // the stem leaves the soil steeply and bows out; the leaf goes on in the same direction
    const y0 = 0.385, z0 = foot, zt = z0 + Math.sin(le) * st, yt = y0 + Math.cos(le) * st, e = le + 0.28;
    pipe(s, [[0, y0, z0], [0, y0 + st * 0.5 * Math.cos(le * 0.55), z0 + st * 0.5 * Math.sin(le * 0.55)], [0, yt, zt]], 0.0125, mat("leaf"), 0, 4);
    const d = new THREE.Group(); d.position.set(0, yt - Math.cos(e) * 0.02, zt - Math.sin(e) * 0.02); d.rotation.set(-(Math.PI / 2 - e), 0, (R() - 0.5) * 0.5); s.add(d);
    put(d, paddle(len, wid, droop), mat(c, "satin")); put(d, rib(len, droop), mat(c === "leaf" ? "butter" : "leaf"), { shadow: false });
  } });
  fold(g);
  return piece("big-plant", g, { footprint: [0.6, 0.6], height: 1.3, anchors: [] });
}

/* ------------------------------------------------ all together ------------------------------------------------ */
export function buildShell(): THREE.Group {
  const g = new THREE.Group(), e = buildEntrance(); g.name = "market-shell"; e.position.set(...ENTRANCE_AT);
  g.add(buildFloor(), buildWalls(), e, buildPendants());
  return g;
}
