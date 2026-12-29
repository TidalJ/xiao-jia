/* Supporting pieces of the gym: water station, towel shelf, lobby bench, lockers, two plants, wall sign, wall clock.
   Front = +Z. Floor pieces: origin at the floor centre. Wall pieces: origin at the middle of the bottom edge, back at z = 0. */
import * as THREE from "three";
import { put, cyl, sph, lathe, torus, mat, mergeStatic, piece, type Piece, type ColorName } from "../shared/kit";

type P3 = [number, number, number];
type Pt = { x: number; y: number; nx: number; ny: number };
const TAU = Math.PI * 2, HALF = Math.PI / 2;

/* ---------- small modelling helpers ---------- */
/** Raw triangles with normals. uv is filled with zeros so that mergeStatic can merge it with the kit's shapes. */
class Mesher {
  p: number[] = []; n: number[] = []; i: number[] = [];
  v(x: number, y: number, z: number, nx = 0, ny = 0, nz = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); return this.p.length / 3 - 1; }
  tri(a: number, b: number, c: number) { this.i.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.i.push(a, b, c, a, c, d); }
  /** joins two closed rings of the same length, both counter-clockwise seen from the end of b */
  band(a: number[], b: number[]) { for (let k = 0; k < a.length; k++) { const m = (k + 1) % a.length; this.quad(a[k]!, a[m]!, b[m]!, b[k]!); } }
  done(smooth = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((this.p.length / 3) * 2), 2));
    g.setIndex(this.i);
    if (smooth) g.computeVertexNormals();
    return g;
  }
}
/** Rounded rectangle, counter-clockwise; r = one radius or [top left, top right, bottom right, bottom left] */
function rrect(w: number, h: number, r: number | [number, number, number, number], nc = 3): Pt[] {
  const [tl, tr, br, bl] = typeof r === "number" ? [r, r, r, r] : r, out: Pt[] = [];
  ([[1, -1, br, -HALF], [1, 1, tr, 0], [-1, 1, tl, HALF], [-1, -1, bl, Math.PI]] as const).forEach(([sx, sy, q, a0]) => {
    for (let k = 0; k <= nc; k++) { const a = a0 + (HALF * k) / nc, nx = Math.cos(a), ny = Math.sin(a); out.push({ x: sx * (w / 2 - q) + nx * q, y: sy * (h / 2 - q) + ny * q, nx, ny }); }
  });
  return out;
}
/** Outline around two circles: r1 at the origin, r2 at `dist` above it. A drop, a sole, a clock hand. */
function drop(r1: number, r2: number, dist: number, n1 = 10, n2 = 4): Pt[] {
  const b = Math.asin((r1 - r2) / dist), out: Pt[] = [];
  for (let k = 0; k <= n2; k++) { const a = b + ((Math.PI - 2 * b) * k) / n2, nx = Math.cos(a), ny = Math.sin(a); out.push({ x: nx * r2, y: dist + ny * r2, nx, ny }); }
  for (let k = 0; k <= n1; k++) { const a = Math.PI - b + ((Math.PI + 2 * b) * k) / n1, nx = Math.cos(a), ny = Math.sin(a); out.push({ x: nx * r1, y: ny * r1, nx, ny }); }
  return out;
}
interface SlabOpt { /** bevel */ b?: number; nb?: number; /** bevel steps at the back */ nk?: number; /** "none" = open back (never seen), "flat", "round" */ back?: "none" | "flat" | "round"; /** cushion swell of the front face */ crown?: number }
/** Solid from an outline, centred on z = 0, front face at +d/2, true round bevels with exact normals (soft light, few triangles). */
function slab(o: Pt[], d: number, { b = 0.012, nb = 2, nk = nb, back = "round", crown = 0 }: SlabOpt = {}) {
  const m = new Mesher(), end = crown ? 0.86 : 1;
  const ring = (inset: number, z: number, c: number, s: number) => o.map((q) => m.v(q.x - q.nx * inset, q.y - q.ny * inset, z, q.nx * c, q.ny * c, s));
  const cap = (r: number[], z: number, s: number) => { let cx = 0, cy = 0; for (const q of o) { cx += q.x / o.length; cy += q.y / o.length; } const c = m.v(cx, cy, z, 0, 0, s); r.forEach((a, k) => (s > 0 ? m.tri(c, a, r[(k + 1) % r.length]!) : m.tri(c, r[(k + 1) % r.length]!, a))); };
  const bev = (k: number, of = nb) => { const a = ((HALF * k) / of) * (of === nb ? end : 1); return [b * (1 - Math.cos(a)), b * Math.sin(a), Math.cos(a), Math.sin(a)] as const; };
  let prev: number[];
  if (back === "round") {
    const f = bev(nk, nk); prev = ring(f[0], -d / 2 + b - f[1], f[2], -f[3]); cap(prev, -d / 2, -1);
    for (let k = nk - 1; k >= 0; k--) { const e = bev(k, nk), r = ring(e[0], -d / 2 + b - e[1], e[2], -e[3]); m.band(prev, r); prev = r; }
  } else {
    if (back === "flat") { const r = o.map((q) => m.v(q.x, q.y, -d / 2, 0, 0, -1)); cap(r, -d / 2, -1); }
    prev = ring(0, -d / 2, 1, 0);
  }
  for (let k = 0; k <= nb; k++) { const e = bev(k), r = ring(e[0], d / 2 - b + e[1], e[2], e[3]); m.band(prev, r); prev = r; }
  cap(prev, d / 2 + crown, 1);
  return m.done();
}
/** A flat mark laid on a surface (vents, laces, the opening of a shoe). */
function mark(o: Pt[]) { const m = new Mesher(), f = o.map((q) => m.v(q.x, q.y, 0, 0, 0, 1)); for (let k = 1; k + 1 < f.length; k++) m.tri(f[0]!, f[k]!, f[k + 1]!); return m.done(); }
/** Flat-topped plate without bevels, z = 0 to h, open at the back: small marks and hidden plinths. */
function plate(o: Pt[], h: number) {
  const m = new Mesher(), a = o.map((q) => m.v(q.x, q.y, 0, q.nx, q.ny, 0)), b = o.map((q) => m.v(q.x, q.y, h, q.nx, q.ny, 0)), f = o.map((q) => m.v(q.x, q.y, h, 0, 0, 1));
  m.band(a, b); for (let k = 1; k + 1 < f.length; k++) m.tri(f[0]!, f[k]!, f[k + 1]!);
  return m.done();
}
/** The same solid lying down: outline in plan (x, z), thickness along y, top face up. */
const flat: P3 = [-HALF, 0, 0];
/** Skin over closed rings of points (all counter-clockwise seen from the last ring), smooth normals. */
function loft(rings: P3[][], capA = true, capB = true) {
  const m = new Mesher(), ids = rings.map((r) => r.map((q) => m.v(...q)));
  for (let k = 0; k + 1 < ids.length; k++) m.band(ids[k]!, ids[k + 1]!);
  const cap = (r: P3[], id: number[], f: boolean) => { const c = m.v(...(r.reduce((a, q) => [a[0] + q[0] / r.length, a[1] + q[1] / r.length, a[2] + q[2] / r.length], [0, 0, 0]) as P3)); id.forEach((a, k) => (f ? m.tri(c, a, id[(k + 1) % id.length]!) : m.tri(c, id[(k + 1) % id.length]!, a))); };
  if (capA) cap(rings[0]!, ids[0]!, false);
  if (capB) cap(rings.at(-1)!, ids.at(-1)!, true);
  return m.done(true);
}
const V = (q: P3) => new THREE.Vector3(...q);
const tube = (pts: P3[], r: number, seg = 10, rs = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V), false, "centripetal"), seg, r, rs, false);
const group = (parent: THREE.Object3D, name: string, at: P3 = [0, 0, 0], rot: P3 = [0, 0, 0]) => { const g = new THREE.Group(); g.name = name; g.position.set(...at); g.rotation.set(...rot); parent.add(g); return g; };
const point = (parent: THREE.Object3D, name: string, at: P3) => { const o = new THREE.Object3D(); o.name = name; o.position.set(...at); parent.add(o); };
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Rolled towel lying along z, front end with a soft spiral. r = radius, l = length. Centred. */
function towelRoll(r: number, l: number, turns = 1.8, start = 0.6) {
  const m = new Mesher(), n = 13, b = r * 0.34, z = l / 2, per = 9;
  const ring = (rr: number, zz: number, c: number, s: number) => Array.from({ length: n }, (_, k) => { const a = (TAU * k) / n; return m.v(Math.cos(a) * rr, Math.sin(a) * rr, zz, Math.cos(a) * c, Math.sin(a) * c, s); });
  const A = ring(r * 0.93, -z, 0.8, -0.6), B = ring(r, z - b, 1, 0), D = ring(r * 0.9, z - b * 0.35, 0.6, 0.8), back = m.v(0, 0, -z, 0, 0, -1);
  A.forEach((q, k) => m.tri(back, A[(k + 1) % n]!, q)); m.band(A, B); m.band(B, D);
  const core = ring(r * 0.88, z - b * 0.75, 0.2, 0.98), mid = m.v(0, 0, z - b * 0.75, 0, 0, 1); core.forEach((q, k) => m.tri(mid, q, core[(k + 1) % n]!));
  // the end: a spiral lap from the rim to the core, each lap swelling forward like a folded edge
  const seg = Math.round(turns * per), R = r * 0.92, lap = R / (turns + 0.4), inside = (k: number) => Math.max(0, R - lap * (0.4 + k / per)); let last: number[] | null = null;
  for (let k = 0; k <= seg; k++) {
    const a = start + (k / per) * TAU, ro = k <= per ? R : inside(k - per), ri = inside(k), rm = ro * 0.52 + ri * 0.48, c = Math.cos(a), s = Math.sin(a), low = z - b * 0.62;
    const row = [m.v(c * ro, s * ro, k <= per ? z - b * 0.4 : low, c * 0.8, s * 0.8, 0.6), m.v(c * rm, s * rm, z, 0, 0, 1), m.v(c * ri, s * ri, low, -c * 0.8, -s * 0.8, 0.6)];
    if (last) { m.quad(last[0]!, row[0]!, row[1]!, last[1]!); m.quad(last[1]!, row[1]!, row[2]!, last[2]!); }
    last = row;
  }
  return m.done();
}

/* ---------- 1. water station ---------- */
/** Slim water dispenser with a big blue bottle. animate: k = pouring (lever down, stream, bubbles rise). */
export function buildWaterStation(): Piece {
  const g = new THREE.Group(), x0 = -0.035, shell = mat("porcelain", "satin"), dark = mat("charcoal"), blue = mat("water", "gloss"), accent = mat("denim", "satin"), warm = mat("apricot", "satin");
  put(g, plate(rrect(0.3, 0.3, 0.1, 3), 0.03), dark, { at: [x0, 0, 0], rot: flat });
  put(g, slab(rrect(0.38, 0.38, 0.12, 4), 0.43, { nk: 1, b: 0.035 }), shell, { at: [x0, 0.239, 0], rot: flat });                 // cabinet
  put(g, plate(rrect(0.32, 0.22, 0.09, 4), 0.26), accent, { at: [x0, 0.42, -0.065], rot: flat });                                 // waist
  put(g, slab(rrect(0.38, 0.38, 0.12, 4), 0.16, { nk: 1, b: 0.04 }), shell, { at: [x0, 0.715, 0], rot: flat });                   // head
  put(g, slab(drop(0.05, 0.009, 0.085, 9, 2), 0.03, { back: "none", b: 0.012 }), accent, { at: [x0, 0.21, 0.19] });               // emblem
  put(g, slab(rrect(0.23, 0.14, 0.05, 2), 0.024, { back: "none", b: 0.008, nb: 1 }), dark, { at: [x0, 0.466, 0.095], rot: flat }); // drip tray
  // bottle: neck down in a collar, two ribs, water inside
  const by = 0.795;
  put(g, lathe([[0.125, -0.012], [0.12, 0.012], [0.1, 0.026], [0.07, 0.03]], 16), dark, { at: [x0, by, 0] });
  const bottle: [number, number][] = [[0.062, 0], [0.066, 0.03], [0.13, 0.066], [0.168, 0.105], [0.172, 0.15], [0.158, 0.17], [0.172, 0.19], [0.172, 0.236], [0.158, 0.256], [0.172, 0.276], [0.168, 0.322], [0.135, 0.352], [0.0001, 0.36]];
  put(g, lathe(bottle, 17), mat("water", "glass"), { at: [x0, by, 0], shadow: false });
  const level = 0.306;
  put(g, lathe([[0.056, 0.03], [0.119, 0.074], [0.157, 0.112], [0.16, 0.15], [0.147, 0.17], [0.16, 0.19], [0.16, 0.236], [0.147, 0.256], [0.16, 0.276], [0.158, level], [0.0001, level]], 14), blue, { at: [x0, by, 0] });
  // two taps with coloured paddles
  const lever: THREE.Group[] = [];
  ([-1, 1] as const).forEach((s) => {
    const x = x0 + s * 0.066;
    put(g, lathe([[0.013, -0.062], [0.02, -0.05], [0.032, 0.01]], 8), dark, { at: [x, 0.635, 0.095] });
    const lv = group(g, s < 0 ? "lever" : "mv-lever", [x, 0.64, 0.135], [-0.35, 0, 0]);
    put(lv, slab(rrect(0.066, 0.1, 0.03, 2), 0.028, { b: 0.012, nb: 1 }), s < 0 ? warm : accent, { at: [0, -0.035, 0] });
    lever.push(lv);
  });
  // a cup under the tap, and the cup column at the side
  put(g, lathe([[0.022, 0], [0.034, 0.066], [0.029, 0.066], [0.022, 0.03], [0, 0.03]], 10), shell, { at: [x0 + 0.066, 0.478, 0.1] });
  const cups: [number, number][] = [[0.0001, 0], [0.027, 0.001], [0.037, 0.066]];
  for (let k = 0; k < 3; k++) cups.push([0.044, 0.07 + k * 0.055], [0.037, 0.094 + k * 0.055]);
  cups.push([0.041, 0.236], [0.032, 0.254], [0.0001, 0.26]);
  const cx = 0.2, cz = -0.03;
  put(g, lathe(cups, 10), shell, { at: [cx, 0.45, cz] });
  for (const y of [0.5, 0.655]) put(g, lathe([[0.04, 0], [0.05, 0.006], [0.05, 0.022], [0.04, 0.028]], 12), warm, { at: [cx, y, cz] });
  const stream = group(g, "mv-stream", [x0 + 0.066, 0.578, 0.097]);
  put(stream, cyl(0.007, 0.006, 0.07, 6, true), blue, { at: [0, -0.035, 0] }); stream.visible = false;
  const bub = [0, 1, 2].map((k) => { const o = group(g, `mv-bubble-${k}`); put(o, sph(0.017 - k * 0.003, 7, 4), mat("porcelain", "satin"), { shadow: false }); return o; });
  point(lever[1]!, "pt-hand-r", [0, -0.045, 0.05]);
  mergeStatic(g);
  let phase = 0.3, last: number | null = null;
  const pose = (k: number) => {
    lever[1]!.rotation.x = -0.35 + 0.45 * k; stream.visible = k > 0.35; stream.scale.y = clamp((k - 0.35) / 0.4, 0.05);
    bub.forEach((o, j) => { const f = (phase + j * 0.37) % 1, a = 0.35 + (j - 1) * 0.75, y = 0.12 + f * (level - 0.13); o.position.set(x0 + Math.sin(a) * 0.156, by + y, Math.cos(a) * 0.156); o.scale.setScalar(Math.sin(Math.PI * clamp(f * 1.02)) * (0.55 + 0.45 * k) + 0.001); });
  };
  pose(0);
  return piece("water-station", g, { label: "飲水機", footprint: [0.5, 0.46], height: 1.15, anchors: [{ name: "use", at: [x0, 0, 0.5], facing: Math.PI, pose: "stand", approach: [x0, 0.78] }] },
    (k, t) => { phase += (0.03 + k * 0.6) * clamp(t - (last ?? t), 0, 0.1); last = t; pose(k); });
}

/* ---------- 2. towel shelf ---------- */
export function buildTowelShelf(): Piece {
  const g = new THREE.Group(), sx = -0.17, W = 0.76, oak = mat("oak", "satin"), rope = mat("linen", "fabric");
  for (const s of [-1, 1]) {
    put(g, slab(rrect(0.4, 0.68, [0.16, 0.16, 0.05, 0.05], 4), 0.052, { b: 0.018, nb: 1 }), oak, { at: [sx + s * (W / 2 - 0.026), 0.385, 0], rot: [0, HALF, 0] });
    for (const z of [-0.12, 0.12]) put(g, cyl(0.026, 0.022, 0.05, 8, true), mat("charcoal"), { at: [sx + s * (W / 2 - 0.026), 0.025, z] });
  }
  for (const y of [0.15, 0.455]) put(g, slab(rrect(W - 0.09, 0.37, 0.02, 1), 0.036, { b: 0.012, nb: 1 }), oak, { at: [sx, y, 0], rot: flat });
  put(g, slab(rrect(W - 0.09, 0.05, 0.02, 1), 0.026, { b: 0.01, nb: 1 }), oak, { at: [sx, 0.655, -0.17] });
  const R = 0.096, roll = towelRoll(R, 0.33), row = (n: number, y: number, cs: ColorName[], z = 0.02) => cs.forEach((c, k) => put(g, roll, mat(c, "fabric"), { at: [sx + (k - (n - 1) / 2) * R * 2.06, y, z], rot: [0, 0, k * 1.9 + y * 5] }));
  row(3, 0.168 + R, ["sky", "sky", "sky"]);
  row(3, 0.473 + R, ["cream", "cream", "cream"]);
  row(2, 0.473 + R + R * 1.72, ["apricot", "apricot"], 0.01);
  // basket for used towels
  const bx = 0.385;
  const coil: [number, number][] = [[0.0001, 0.001], [0.118, 0.001]];
  for (let k = 0; k < 5; k++) { const r = 0.128 + 0.03 * Math.sin((k / 4) * 2.3); coil.push([r + 0.007, 0.03 + k * 0.058], [r - 0.004, 0.058 + k * 0.058]); }
  coil.push([0.138, 0.285], [0.134, 0.2], [0.0001, 0.19]);
  put(g, lathe(coil, 15), rope, { at: [bx, 0, 0] });
  for (const s of [-1, 1]) put(g, torus(0.034, 0.011, 4, 7, Math.PI), oak, { at: [bx + s * 0.146, 0.27, 0], rot: [0, HALF, s * -0.12] });
  // a used towel hanging over the rim
  const path: [number, number, number, number][] = [[0.0, 0.2, 0.085, 0.03], [0.03, 0.29, 0.085, 0.045], [0.1, 0.322, 0.078, 0.042], [0.158, 0.312, 0.074, 0.034], [0.184, 0.255, 0.078, 0.026], [0.188, 0.175, 0.086, 0.022], [0.186, 0.15, 0.084, 0.012]];
  put(g, loft(path.map(([z, y, w, th], k) => { const A = path[Math.max(0, k - 1)]!, B = path[Math.min(path.length - 1, k + 1)]!, l = Math.hypot(B[0] - A[0], B[1] - A[1]), nz = -(B[1] - A[1]) / l, ny = (B[0] - A[0]) / l;
    return ([[1, 0], [0.8, 1], [0.27, 0.72], [-0.27, 1.05], [-0.8, 0.95], [-1, 0], [-0.7, -0.9], [0.7, -0.9]] as const).map(([a, b]) => [bx - 0.012 - a * w, y + ny * b * th * 0.5, z + nz * -b * th * -0.5] as P3); })), mat("sky", "fabric"));
  mergeStatic(g);
  return piece("towel-shelf", g, { label: "毛巾架", footprint: [1.1, 0.42], height: 0.85, anchors: [
    { name: "use", at: [sx, 0, 0.48], facing: Math.PI, pose: "stand", approach: [sx, 0.74] }, { name: "basket", at: [bx, 0, 0.48], facing: Math.PI, pose: "stand", approach: [bx, 0.74] }] });
}

/* ---------- 3. lobby bench ---------- */
/** Trainer, toe towards +z, sole on y = 0, 0.24 long. */
function trainer(parent: THREE.Object3D, at: P3, yaw: number, side: number, upper: ColorName) {
  const s = group(parent, "shoe", at, [0, yaw, 0]);
  put(s, slab(drop(0.05, 0.04, 0.145, 6, 5), 0.034, { b: 0.011, nb: 1, back: "none" }), mat("porcelain", "satin"), { at: [0, 0.017, 0.065], rot: [-HALF, 0, 0] });
  // [z, half width, top] from heel to toe; the ring is an arch over the sole
  const st: [number, number, number][] = [[-0.112, 0.022, 0.085], [-0.1, 0.036, 0.112], [-0.055, 0.041, 0.094], [-0.012, 0.043, 0.118], [0.035, 0.046, 0.088], [0.078, 0.046, 0.066], [0.108, 0.032, 0.05]];
  const arch = [[1, 0], [0.98, 0.42], [0.74, 0.86], [0.28, 1], [-0.28, 1], [-0.74, 0.86], [-0.98, 0.42], [-1, 0]] as const;
  put(s, loft(st.map(([z, w, h]) => arch.map(([ax, ay]) => [ax * w + side * 0.004 * clamp(z * 10), 0.026 + ay * (h - 0.026), z] as P3))), mat(upper, "fabric"));
  put(s, sph(1, 8, 3), mat("charcoal", "fabric"), { at: [0, 0.098, -0.058], scale: [0.028, 0.012, 0.036], rot: [-0.1, 0, 0] });
  for (const [z, y] of [[0.014, 0.108], [0.04, 0.09]] as const) put(s, plate(rrect(0.056, 0.014, 0.0069, 1), 0.007), mat("porcelain", "satin"), { at: [0, y, z], rot: [-HALF + 0.6, 0, 0] });
}
export function buildLobbyBench(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin");
  const cushion = slab(rrect(0.625, 0.44, 0.1, 4), 0.12, { b: 0.052, nb: 3, nk: 1, crown: 0.008 });
  for (const s of [-1, 1]) put(g, cushion, mat("denim", "fabric"), { at: [s * 0.3185, 0.334, 0], rot: flat });
  put(g, slab(rrect(1.2, 0.36, 0.07, 3), 0.05, { b: 0.016, nb: 1 }), oak, { at: [0, 0.258, 0], rot: flat });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const l = group(g, "leg", [sx * 0.52, 0, sz * 0.135], [sz * -0.09, 0, sx * 0.13]);
    put(l, lathe([[0.016, 0], [0.02, 0.012], [0.035, 0.24]], 9), oak, { at: [sx * 0.03, 0.002, 0] });
  }
  // duffel bag: body along x, contrast ends, two webbing bands that run on into the handles
  const b = group(g, "bag", [-0.2, 0.004, 0.09], [0, 0.12, 0]), N = 12;
  const sec = (x: number, k: number): P3[] => Array.from({ length: N }, (_, j) => { const a = -(TAU * j) / N + 0.26, c = Math.cos(a), s = Math.sin(a), y = s < 0 ? -Math.pow(-s, 0.6) : s; return [x, 0.098 + y * 0.096 * (s < 0 ? Math.min(1, k * 1.02) : k), c * 0.108 * k] as P3; });
  put(b, loft([sec(-0.17, 1), sec(-0.08, 1.04), sec(0.08, 1.04), sec(0.17, 1)], false, false), mat("apricot", "fabric"));
  for (const s of [-1, 1]) {
    const rs = [sec(s * 0.168, 1.03), sec(s * 0.198, 0.98), sec(s * 0.214, 0.82)]; put(b, loft(s > 0 ? rs : rs.reverse(), s < 0, s > 0), mat("charcoal", "fabric"));
    put(b, loft([sec(s * 0.085 - 0.018, 1.0), sec(s * 0.085 - 0.016, 1.095), sec(s * 0.085 + 0.016, 1.095), sec(s * 0.085 + 0.018, 1.0)], false, false), mat("charcoal", "fabric"));
    put(b, tube([[-0.085, 0.165, s * 0.082], [-0.075, 0.21, s * 0.07], [0, 0.226, s * 0.05], [0.075, 0.21, s * 0.07], [0.085, 0.165, s * 0.082]], 0.011, 8, 4), mat("charcoal", "fabric"));
  }
  trainer(g, [0.24, 0, 0.115], 0.22, 1, "rose"); trainer(g, [0.365, 0, 0.095], 0.05, -1, "rose");
  mergeStatic(g);
  return piece("lobby-bench", g, { label: "換鞋凳", footprint: [1.3, 0.46], height: 0.4, anchors: [
    { name: "seat-left", at: [-0.32, 0.4, 0.02], facing: 0, pose: "sit", approach: [-0.32, 0.6] }, { name: "seat-right", at: [0.32, 0.4, 0.02], facing: 0, pose: "sit", approach: [0.32, 0.6] }] });
}

/* ---------- 4. lockers ---------- */
/** 4 x 2 cubbies in a rounded cabinet. One door stands ajar; animate k opens it wide. */
export function buildLockers(): Piece {
  const g = new THREE.Group(), W = 1.35, H = 1.16, y0 = 0.09, D = 0.37, t = 0.042, rT = 0.14, rB = 0.075, zF = 0.175;
  const cy = y0 + H / 2, shell = mat("porcelain", "satin"), dark = mat("charcoal"), nc = 4;
  // hollow frame: outer skin, soft front lip, inner lip
  {
    const m = new Mesher(), O = rrect(W, H, [rT, rT, rB, rB], nc), I = rrect(W - 2 * t, H - 2 * t, [rT - t, rT - t, rB - t, rB - t], nc), b = 0.022;
    const ring = (o: Pt[], inset: number, z: number, c: number, s: number) => o.map((q) => m.v(q.x - q.nx * inset, q.y - q.ny * inset, z, q.nx * c, q.ny * c, s));
    let p = ring(O, 0, zF - D, 1, 0);
    for (const a of [0, HALF / 2, HALF]) { const r = ring(O, b * (1 - Math.cos(a)), zF - b + b * Math.sin(a), Math.cos(a), Math.sin(a)); m.band(p, r); p = r; }
    const i0 = ring(I, -0.008, zF, 0, 1), i1 = ring(I, 0, zF - 0.008, -1, 0), i2 = ring(I, 0, zF - 0.05, -1, 0);
    m.band(p, i0); m.band(i0, i1); m.band(i1, i2);
    put(g, m.done(), shell, { at: [0, cy, 0] });
  }
  put(g, plate(rrect(W, H, [rT, rT, rB, rB], nc), 0.001), shell, { at: [0, cy, zF - D + 0.001], rot: [0, Math.PI, 0] });
  // plinth and feet
  put(g, plate(rrect(W - 0.2, D - 0.1, 0.05, 2), 0.07), dark, { at: [0, 0.03, zF - D / 2 - 0.005], rot: flat });
  for (const sx of [-1, 1]) for (const z of [-0.125, 0.115]) put(g, lathe([[0.026, 0], [0.033, 0.014], [0.044, 0.1]], 8), mat("oak", "satin"), { at: [sx * (W / 2 - 0.13), 0, z] });
  // cells and doors
  const cw = (W - 2 * t) / 4, ch = (H - 2 * t) / 2, gap = 0.011, open = 6; // column 2 of the top row
  const doorR = (c: number, r: number): [number, number, number, number] => { const q = 0.032, T = rT - t - gap / 2; return [c === 0 && r === 1 ? T : q, c === 3 && r === 1 ? T : q, c === 3 && r === 0 ? q : q, q]; };
  const knob = lathe([[0.014, 0.004], [0.027, 0.018], [0.02, 0.034], [0.0001, 0.038]], 8);
  const vent = mark(rrect(0.1, 0.016, 0.0079, 2));
  let swing!: THREE.Group;
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
    const x = -W / 2 + t + cw * (c + 0.5), y = y0 + t + ch * (r + 0.5), isOpen = r * 4 + c === open - 1, col: ColorName = r ? "sky" : "apricot";
    let p: THREE.Object3D = g, ox = x, oy = y, oz = zF - 0.008;
    if (isOpen) {
      swing = group(g, "mv-door", [x - cw / 2 + gap / 2 + 0.012, y, zF - 0.02]); p = swing; ox = cw / 2 - gap / 2 - 0.012; oy = 0; oz = 0.012;
      const m = new Mesher(), w2 = cw / 2, h2 = ch / 2, a = -0.02, z0 = -D + 0.03; // inside of the cubby: five faces that look inwards
      const face = (q: P3[], n: P3) => { const id = q.map((e) => m.v(e[0], e[1], e[2], ...n)); m.quad(id[0]!, id[1]!, id[2]!, id[3]!); };
      face([[-w2, -h2, z0], [w2, -h2, z0], [w2, h2, z0], [-w2, h2, z0]], [0, 0, 1]); face([[-w2, -h2, a], [w2, -h2, a], [w2, -h2, z0], [-w2, -h2, z0]], [0, 1, 0]);
      face([[-w2, -h2, a], [-w2, -h2, z0], [-w2, h2, z0], [-w2, h2, a]], [1, 0, 0]); face([[w2, -h2, z0], [w2, -h2, a], [w2, h2, a], [w2, h2, z0]], [-1, 0, 0]); face([[-w2, h2, z0], [w2, h2, z0], [w2, h2, a], [-w2, h2, a]], [0, -1, 0]);
      put(g, m.done(), mat("linen"), { at: [x, y, zF] });
      put(g, slab(rrect(0.2, 0.2, 0.05, 2), 0.055, { b: 0.02, nb: 1 }), mat("sky", "satin"), { at: [x, y - ch / 2 + 0.03, 0.02], rot: flat });
      put(g, slab(rrect(0.19, 0.19, 0.05, 2), 0.05, { b: 0.02, nb: 1 }), mat("apricot", "satin"), { at: [x, y - ch / 2 + 0.082, 0.02], rot: flat });
    } else put(g, new THREE.PlaneGeometry(cw + 0.001, ch + 0.001), dark, { at: [x, y, zF - 0.026] });
    put(p, slab(rrect(cw - gap, ch - gap, doorR(c, r), 2), 0.034, { b: 0.012, back: isOpen ? "round" : "none" }), mat(col, "satin"), { at: [ox, oy, oz] });
    for (const k of [0, 1]) put(p, vent, dark, { at: [ox, oy + ch / 2 - 0.085 - k * 0.032, oz + 0.0195] });
    put(p, knob, mat("oak", "satin"), { at: [ox + cw / 2 - 0.05, oy - 0.02, oz + 0.016], rot: [HALF, 0, 0] });
    if (isOpen) point(p, "pt-hand-l", [ox + cw / 2 - 0.05, oy - 0.02, oz + 0.05]);
  }
  mergeStatic(swing); mergeStatic(g);
  const pose = (k: number) => { swing.rotation.y = -(0.8 + 1.15 * k * k * (3 - 2 * k)); };
  pose(0);
  const ax = -W / 2 + t + cw * 1.5;
  return piece("lockers", g, { label: "儲物櫃", footprint: [1.35, 0.42], height: 1.25, anchors: [{ name: "use", at: [ax + 0.26, 0, 0.66], facing: Math.PI, pose: "stand", approach: [ax + 0.26, 0.9] }] }, (k) => pose(clamp(k)));
}

/* ---------- 5. plants ---------- */
interface LeafOpt { /** length */ L: number; /** full width */ W: number; /** tilt of the base from upright, and how far the tip bends on */ tilt: number; bend: number; /** lift of the two halves around the midrib */ fold?: number; /** cuts between the ribs, like a monstera */ split?: boolean; /** bare stalk at the base, part of L */ stalk?: number }
const OVAL: [number, number][] = [[0, 0.07], [0.1, 0.48], [0.25, 0.84], [0.45, 1], [0.65, 0.92], [0.82, 0.64], [0.93, 0.33], [1, 0]];
const HEART: [number, number][] = [[0, 0.8], [0.18, 1], [0.4, 0.98], [0.62, 0.8], [0.82, 0.5], [1, 0]];
/** One leaf blade: base at the origin, starts upright and bends towards +z. Two skins (top and underside), a crease along the midrib. */
function leaf({ L, W, tilt, bend, fold = 0.32, split = false, stalk = 0 }: LeafOpt) {
  const prof = split ? HEART : OVAL, fine = 24, spine: { p: [number, number]; a: number }[] = [];
  let y = 0, z = 0; for (let k = 0; k <= fine; k++) { const u = k / fine, a = tilt + bend * u * u; spine.push({ p: [y, z], a }); y += (Math.cos(a) * L) / fine; z += (Math.sin(a) * L) / fine; }
  const at = (u: number) => { const f = clamp(u) * fine, i = Math.min(fine - 1, Math.floor(f)), k = f - i, A = spine[i]!, B = spine[i + 1]!; return { y: A.p[0] + (B.p[0] - A.p[0]) * k, z: A.p[1] + (B.p[1] - A.p[1]) * k, a: A.a + (B.a - A.a) * k }; };
  const U = (u: number) => stalk + (1 - stalk) * u;
  // point of the blade at u (0..1 along) and w (signed distance from the midrib)
  const P = (u: number, w: number, side: number): P3 => { const s = at(U(u)), n = Math.abs(w), up = n * Math.sin(fold) - (n * n / W) * 0.55 - side * 0.0016; return [w * Math.cos(fold * 0.8), s.y + Math.sin(s.a) * up, s.z - Math.cos(s.a) * up]; };
  const g: THREE.BufferGeometry[] = [];
  for (const h of [1, -1]) for (const under of [0, 1]) {
    const q = new Mesher(), add = (a: number, b: number, c: number) => (h > 0 === !under ? q.tri(a, c, b) : q.tri(a, b, c)), id = (u: number, w: number) => q.v(...P(u, h * w, under));
    if (!split) {
      let c0 = id(0, 0), e0 = id(0, prof[0]![1] * W / 2);
      for (const [u, w] of prof.slice(1)) { const c1 = id(u, 0); if (w > 0) { const e1 = id(u, (w * W) / 2); add(c0, e0, e1); add(c0, e1, c1); e0 = e1; } else add(c0, e0, c1); c0 = c1; }
    } else {
      // four ribs swept towards the tip: each finger is a soft-ended strip, the cuts reach well past half way
      const cuts = [0, 0.27, 0.52, 0.76], w = (u: number) => { let i = 0; while (i < prof.length - 2 && prof[i + 1]![0] < u) i++; const A = prof[i]!, B = prof[i + 1]!; return (A[1] + (B[1] - A[1]) * clamp((u - A[0]) / (B[0] - A[0]))) * W / 2; };
      for (let k = 0; k < 4; k++) {
        const a = cuts[k]!, b = cuts[k + 1] ?? 1, c0 = id(a, 0), c1 = id(b, 0), i0 = id(a, w(a) * 0.36);
        if (k === 3) { const e = id(a + 0.09, w(a) * 0.86), f = id(a + 0.17, w(a) * 0.62); add(c0, i0, e); add(c0, e, f); add(c0, f, c1); continue; }
        const sw = 0.04 + 0.035 * k, i1 = id(b, w(b) * 0.36), mid = (a + b) / 2, o0 = id(a + 0.035 + sw, w(mid) * 0.86), o1 = id(mid + sw, w(mid)), o2 = id(b - 0.035 + sw, w(mid) * 0.9), o3 = id(b - 0.012 + sw * 0.4, w(mid) * 0.62);
        add(c0, i0, i1); add(c0, i1, c1); add(i0, o0, o1); add(i0, o1, o2); add(i0, o2, o3); add(i0, o3, i1);
        if (k === 0) { const l0 = id(-0.1, w(0) * 0.22), l1 = id(-0.13, w(0) * 0.55), l2 = id(-0.05, w(0) * 0.9); add(c0, l0, i0); add(l0, l1, i0); add(l1, l2, i0); add(l2, o0, i0); } // heart lobes behind the stalk
      }
    }
    g.push(q.done(true));
  }
  return g;
}
const leafMesh = (parent: THREE.Object3D, o: LeafOpt, c: ColorName, at: P3, yaw: number, roll = 0) => { const l = group(parent, "leaf", at, [0, yaw, 0]); const i = group(l, "roll", [0, 0, 0], [0, 0, roll]); for (const q of leaf(o)) put(i, q, mat(c, "satin")); };

export function buildPlantTall(): Piece {
  const g = new THREE.Group(), pot = mat("porcelain", "satin");
  put(g, lathe([[0.1, 0], [0.116, 0.012], [0.15, 0.13], [0.166, 0.25], [0.183, 0.259], [0.188, 0.29], [0.18, 0.316], [0.163, 0.314], [0.158, 0.285]], 20), pot);
  put(g, lathe([[0.16, 0.288], [0.09, 0.302], [0.0001, 0.306]], 14), mat("soil"));
  const gold = 2.39996;
  // three canes: [lean direction, reach, top, leaves, first azimuth]
  ([[0.5, 0.06, 1.1, 10, 0.9], [2.7, 0.1, 0.88, 7, 2.6], [4.7, 0.095, 0.7, 5, 4.6]] as const).forEach(([dir, reach, top, n, az0], c) => {
    const cane = (y: number): P3 => { const f = Math.max(0, (y - 0.29) / (top - 0.29)), r = 0.03 + reach * Math.pow(f, 0.8) - 0.03 * f * f; return [Math.sin(dir) * r, y, Math.cos(dir) * r]; };
    put(g, tube([0.28, 0.29 + (top - 0.29) * 0.35, 0.29 + (top - 0.29) * 0.7, top + 0.02].map(cane), 0.0125, 5, 5), mat("soil"));
    for (let k = 0; k < n; k++) {
      const f = k / (n - 1), y = 0.47 + (top - 0.47) * Math.pow(f, 0.85), s = (1 - 0.3 * f) * (1 - 0.05 * c), last = k === n - 1;
      leafMesh(g, { L: 0.335 * s, W: 0.225 * s, tilt: last ? 0.12 : 0.82 - 0.42 * f, bend: last ? 0.5 : 1.35 - 0.35 * f, stalk: 0.1, fold: 0.36 }, (k + c) % 3 === 0 || f > 0.8 ? "leaf" : "leafDark", cane(y), az0 + k * gold, (k % 2 ? 1 : -1) * 0.12);
    }
  });
  mergeStatic(g);
  return piece("plant-tall", g, { label: "綠植", footprint: [0.5, 0.5], height: 1.35, anchors: [] });
}

export function buildPlantLow(): Piece {
  const g = new THREE.Group();
  put(g, lathe([[0.084, 0], [0.098, 0.012], [0.128, 0.1], [0.132, 0.16], [0.144, 0.166], [0.148, 0.18], [0.146, 0.2], [0.137, 0.208], [0.126, 0.202], [0.123, 0.18]], 18), mat("apricot", "satin"));
  put(g, lathe([[0.125, 0.184], [0.07, 0.196], [0.0001, 0.2]], 12), mat("soil"));
  // [azimuth, reach, height, size, split]; the big leaves arch outwards, two young ones stand in the middle
  const L: [number, number, number, number, boolean][] = [[0.35, 0.1, 0.36, 1, true], [1.5, 0.11, 0.39, 0.95, true], [2.65, 0.09, 0.43, 0.95, true], [3.85, 0.1, 0.4, 0.95, true], [5.2, 0.11, 0.37, 1, true], [0.95, 0.05, 0.5, 0.82, true], [4.4, 0.05, 0.52, 0.78, true], [2.9, 0.02, 0.55, 0.5, false], [5.9, 0.09, 0.25, 0.55, false]];
  L.forEach(([a, r, h, s, split], k) => {
    const sx = Math.sin(a), sz = Math.cos(a), pt = (q: number, y: number) => new THREE.Vector3(sx * q, y, sz * q), r0 = 0.022;
    put(g, new THREE.TubeGeometry(new THREE.CubicBezierCurve3(pt(r0, 0.18), pt(r0 + r * 0.15, h * 0.75 + 0.05), pt(r * 0.5, h + 0.02), pt(r, h)), 8, 0.0085, 3, false), mat("leaf", "satin"));
    leafMesh(g, { L: 0.235 * s, W: (split ? 0.25 : 0.16) * s, tilt: split ? 1.2 : 0.7, bend: split ? 0.95 : 0.9, fold: 0.3, split }, split && k % 2 === 0 ? "leafDark" : "leaf", [sx * r, h, sz * r], a, k % 2 ? 0.12 : -0.12);
  });
  mergeStatic(g);
  return piece("plant-low", g, { label: "綠植", footprint: [0.5, 0.5], height: 0.6, anchors: [] });
}

/* ---------- 6. wall sign ---------- */
export function buildWallSign(): Piece {
  const g = new THREE.Group(), R = 0.46, cy = R;
  const w = group(g, "face", [0, cy, 0], [HALF, 0, 0]);
  put(w, lathe([[0.0001, 0], [R - 0.012, 0], [R, 0.022], [R - 0.016, 0.05], [R - 0.044, 0.05], [R - 0.051, 0.036]], 40), mat("cream", "satin"));
  put(w, lathe([[R - 0.05, 0.036], [R - 0.094, 0.036]], 40), mat("honey", "satin"));
  put(w, lathe([[R - 0.092, 0.036], [R - 0.098, 0.05], [0.0001, 0.05]], 40), mat("cream", "satin"));
  put(w, lathe([[R - 0.058, 0.036], [R - 0.062, 0.05], [R - 0.08, 0.05], [R - 0.084, 0.036]], 40), mat("glowWarm", "glow"), { shadow: false });
  // dumbbell along x, lying in the plate like a soft relief
  const d = group(g, "bell", [0, cy, 0.128], [0, 0, 0.42]); d.scale.set(1.14, 1.14, 0.54);
  const disc = (r: number, h: number, b: number): [number, number][] => [[0.0001, -h / 2], [r - b, -h / 2], [r - b * 0.2, -h / 2 + b * 0.45], [r, 0], [r - b * 0.2, h / 2 - b * 0.45], [r - b, h / 2], [0.0001, h / 2]];
  const ap = mat("apricot", "satin");
  for (const s of [-1, 1]) {
    put(d, lathe(disc(0.2, 0.115, 0.035), 20), ap, { at: [s * 0.215, 0, 0], rot: [0, 0, HALF] });
    put(d, lathe(disc(0.148, 0.095, 0.032), 16), ap, { at: [s * 0.332, 0, 0], rot: [0, 0, HALF] });
    put(d, lathe(disc(0.05, 0.08, 0.022), 10), mat("charcoal", "satin"), { at: [s * 0.41, 0, 0], rot: [0, 0, HALF] });
  }
  put(d, cyl(0.046, 0.046, 0.34, 14, true), mat("charcoal", "satin"), { rot: [0, 0, HALF] });
  mergeStatic(g);
  return piece("wall-sign", g, { label: "健身房", footprint: [0, 0], height: 0.92, anchors: [], mount: "wall" });
}

/* ---------- 7. wall clock ---------- */
/** Starts at ten past ten and runs in real time; `mv-hour` and `mv-minute` can also be set from the game's clock. */
export function buildWallClock(): Piece {
  const g = new THREE.Group(), R = 0.21, ink = mat("charcoal", "satin");
  const f = group(g, "face", [0, R, 0], [HALF, 0, 0]);
  put(f, lathe([[0.0001, 0], [R - 0.02, 0], [R - 0.004, 0.01], [R, 0.026], [R - 0.004, 0.044], [R - 0.018, 0.054], [R - 0.034, 0.05], [R - 0.04, 0.032]], 32), mat("apricot", "satin"));
  put(f, lathe([[R - 0.036, 0.03], [0.0001, 0.032]], 28), mat("porcelain", "satin"));
  for (let k = 0; k < 12; k++) { const a = (TAU * k) / 12, big = k % 3 === 0; put(g, plate(big ? rrect(0.017, 0.036, 0.0084, 3) : rrect(0.012, 0.012, 0.0059, 2), 0.004), ink, { at: [Math.sin(a) * 0.14, R + Math.cos(a) * 0.14, 0.031], rot: [0, 0, -a] }); }
  const hand = (name: string, z: number, r1: number, r2: number, len: number, tail: number, c: ColorName) => { const h = group(g, name, [0, R, z]); put(h, slab(drop(r1, r2, len, 6, 3), 0.008, { back: "none", b: 0.003, nb: 1 }), mat(c, "satin"), { at: [0, -tail, 0] }); return h; };
  const H = hand("mv-hour", 0.042, 0.0125, 0.0085, 0.092, 0, "charcoal"), M = hand("mv-minute", 0.05, 0.0105, 0.0065, 0.132, 0, "charcoal"), S = hand("mv-second", 0.057, 0.007, 0.0045, 0.17, 0.035, "apricot");
  put(S, lathe([[0.017, 0], [0.017, 0.008], [0.011, 0.014], [0.0001, 0.015]], 12), mat("apricot", "satin"), { rot: [HALF, 0, 0], at: [0, 0, -0.004] });
  mergeStatic(S); mergeStatic(g);
  const set = (t: number) => { const s = 10 * 3600 + 9 * 60 + 35 + t; S.rotation.z = -((s % 60) / 60) * TAU; M.rotation.z = -((s % 3600) / 3600) * TAU; H.rotation.z = -((s % 43200) / 43200) * TAU; };
  set(0);
  return piece("wall-clock", g, { label: "時鐘", footprint: [0, 0], height: 0.42, anchors: [], mount: "wall" }, (_k, t) => set(t));
}
