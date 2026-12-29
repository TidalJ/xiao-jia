// @ts-nocheck -- written without noUncheckedIndexedAccess; runs as is
/* Beach gear for 小團 & 小鼠's beach place: parasol, the couple's towel spot, lounger, side table,
   sandcastle, beach ball, flamingo swim ring, cooler. three.js only, colours and finishes from ../shared/kit.
   Everything is modelled with `skin()` (a grid of points with area-weighted normals): a narrow bevel next to a large
   face then shades like a rounded edge at a fraction of RoundedBoxGeometry's triangles. */
import * as THREE from "three";
import { cyl, mat, mergeStatic, piece, put } from "../shared/kit";
import type { Anchor, ColorName, Piece, PoseName } from "../shared/kit";

type P3 = [number, number, number];
type P2 = [number, number];
const { PI, sin, cos, abs, min, max, pow, sqrt } = Math;
const TAU = PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** the deeper tone that goes with a soft colour: trims, valances, pillows */
const DEEP: Partial<Record<ColorName, ColorName>> = {
  blush: "rose", rose: "terracotta", sky: "denim", butter: "apricot", sage: "pine", lilac: "denim", apricot: "terracotta", cream: "linen", linen: "sand", porcelain: "linen",
};
const deep = (c: ColorName): ColorName => DEEP[c] ?? c;

/* ------------------------------------------------------------------ geometry helpers */

/** Triangles over shared points with area-weighted normals. poles: groups of equal points that share one normal. */
function solid(pts: P3[], tris: number[], poles: number[][] = []): THREE.BufferGeometry {
  const pos = new Float32Array(pts.length * 3), nor = new Float32Array(pts.length * 3), idx: number[] = [];
  pts.forEach((p, i) => pos.set(p, i * 3));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < tris.length; i += 3) {
    const t = [tris[i], tris[i + 1], tris[i + 2]];
    a.fromArray(pos, t[0] * 3); b.fromArray(pos, t[1] * 3).sub(a); c.fromArray(pos, t[2] * 3).sub(a); b.cross(c);
    if (b.lengthSq() < 1e-14) continue;
    idx.push(...t);
    for (const v of t) { nor[v * 3] += b.x; nor[v * 3 + 1] += b.y; nor[v * 3 + 2] += b.z; }
  }
  for (const g of poles) { a.set(0, 0, 0); for (const i of g) a.add(b.fromArray(nor, i * 3)); for (const i of g) a.toArray(nor, i * 3); }
  for (let i = 0; i < pts.length; i++) { a.fromArray(nor, i * 3); (a.lengthSq() < 1e-16 ? a.set(0, 1, 0) : a.normalize()).toArray(nor, i * 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(pts.length * 2), 2));
  g.setIndex(idx);
  return g;
}
/** Surface through rows of points. Normal = row direction x column direction. wrap closes the columns.
    A row collapsed to one point makes a pole. */
function skin(rows: P3[][], wrap = false): THREE.BufferGeometry {
  const n = rows[0].length, cols = wrap ? n : n - 1, tris: number[] = [], poles: number[][] = [];
  rows.forEach((r, i) => {
    if (r.every((p) => abs(p[0] - r[0][0]) + abs(p[1] - r[0][1]) + abs(p[2] - r[0][2]) < 1e-6)) poles.push(r.map((_, j) => i * n + j));
    if (i < rows.length - 1) for (let j = 0; j < cols; j++) { const k = (j + 1) % n, a = i * n + j, b = a + n, c = (i + 1) * n + k, d = i * n + k; tris.push(a, b, c, a, c, d); }
  });
  return solid(rows.flat(), tris, poles);
}

/** Turned shape, [radius, y] from bottom to top. */
const turn = (pts: P2[], seg = 14, wob?: (a: number, r: number) => number) =>
  skin(pts.map(([r, y]) => Array.from({ length: seg }, (_, j): P3 => { const a = (j / seg) * TAU, q = r + (wob && r > 0 ? wob(a, r) : 0); return [cos(a) * q, y, sin(a) * q]; })), true);

/** Rounded rectangle, points run from +X towards +Z. */
function rrect(w: number, d: number, r: number, seg = 2): P2[] {
  const q = min(r, w / 2 - 1e-4, d / 2 - 1e-4), out: P2[] = [];
  for (let c = 0; c < 4; c++) {
    const cx = (c === 0 || c === 1 ? 1 : -1) * (w / 2 - q), cz = (c === 1 || c === 2 ? 1 : -1) * (d / 2 - q);
    for (let i = 0; i <= seg; i++) { const a = -PI / 2 + (c + i / seg) * (PI / 2); out.push([cx + cos(a) * q, cz + sin(a) * q]); }
  }
  return out;
}
/** Stack of rounded rectangles [w, d, corner radius, y], bottom to top. cap: close below / above. */
function loft(rings: [number, number, number, number][], seg = 2, capLow = true, capTop = true): THREE.BufferGeometry {
  const rows = rings.map(([w, d, r, y]) => rrect(w, d, r, seg).map(([x, z]): P3 => [x, y, z]));
  const n = rows[0].length, dot = (y: number) => Array.from({ length: n }, (): P3 => [0, y, 0]);
  if (capLow) rows.unshift(dot(rings[0][3]));
  if (capTop) rows.push(dot(rings[rings.length - 1][3]));
  return skin(rows, true);
}
/** Cushion: rounded slab with a crowned top, centred on x / z, bottom at y 0. */
const pad = (w: number, h: number, d: number, r = 0.06, crown = 0.015, seg = 2) =>
  loft([[w - 0.07, d - 0.07, r * 0.7, 0], [w, d, r, h * 0.32], [w, d, r, h * 0.62], [w - 0.055, d - 0.055, r * 0.8, h * 0.95], [w * 0.55, d * 0.62, r * 0.6, h + crown * 0.8]], seg);

/** Box with chamfered edges that shade round (44 triangles; 30 without the bottom). taper: size of the top against the bottom. */
function cbox(w: number, h: number, d: number, r = 0.012, o: { taper?: number; bottom?: boolean } = {}): THREE.BufferGeometry {
  const H = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [], idx: number[] = [], taper = o.taper ?? 1, bottom = o.bottom ?? true;
  const id = (c: number, ax: number) => c * 3 + ax, sg = (c: number, ax: number) => (c & (1 << ax) ? 1 : -1);
  for (let c = 0; c < 8; c++) for (let ax = 0; ax < 3; ax++) {
    const p = [0, 1, 2].map((q) => sg(c, q) * (H[q] - (q === ax ? 0 : r))), k = lerp(1, taper, (p[1] + H[1]) / h);
    pos.push(p[0] * k, p[1], p[2] * k); nor.push(...[0, 1, 2].map((q) => (q === ax ? sg(c, ax) : 0)));
  }
  const V = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (a: number, b: number, c: number) => { const A = V(a), n = V(b).sub(A).cross(V(c).sub(A)), m = A.add(V(b)).add(V(c)); if (n.dot(m) < 0) idx.push(a, c, b); else idx.push(a, b, c); };
  const quad = (a: number, b: number, c: number, e: number) => { tri(a, b, c); tri(a, c, e); };
  for (let ax = 0; ax < 3; ax++) {
    const u = 1 << ((ax + 1) % 3), v = 1 << ((ax + 2) % 3), s = 1 << ax;
    for (const f of [0, s]) if (bottom || ax !== 1 || f) quad(id(f, ax), id(f | u, ax), id(f | u | v, ax), id(f | v, ax));
    const A = (ax + 1) % 3, B = (ax + 2) % 3;
    for (const e of [0, u, v, u | v]) { if (!bottom && ((A === 1 && !(e & u)) || (B === 1 && !(e & v)))) continue; quad(id(e, A), id(e | s, A), id(e | s, B), id(e, B)); }
  }
  for (let c = 0; c < 8; c++) if (bottom || c & 2) tri(id(c, 0), id(c, 1), id(c, 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(48), 2)); g.setIndex(idx);
  return g;
}

/** Round bar along points; r per point or one for all. Ends closed with a soft cap. flat < 1 squashes it along the up side. */
function bar(pts: P3[], r: number | number[], sides = 6, o: { caps?: boolean; flat?: number } = {}): THREE.BufferGeometry {
  const v = pts.map((p) => new THREE.Vector3(...p)), rows: P3[][] = [], x = new THREE.Vector3(), y = new THREE.Vector3(), t = new THREE.Vector3(), q = new THREE.Vector3();
  const tan = (i: number) => t.copy(v[min(i + 1, v.length - 1)]).sub(v[max(i - 1, 0)]).normalize();
  tan(0); y.set(0, 1, 0); if (abs(t.y) > 0.9) y.set(0, 0, 1);
  const dot = (p: THREE.Vector3) => Array.from({ length: sides }, (): P3 => [p.x, p.y, p.z]);
  v.forEach((p, i) => {
    tan(i); x.crossVectors(y, t).normalize(); y.crossVectors(t, x).normalize();
    const R = typeof r === "number" ? r : r[i];
    const ring = (k: number, off: number) => Array.from({ length: sides }, (_, j): P3 => { const a = (j / sides) * TAU + PI / sides; q.copy(p).addScaledVector(x, cos(a) * R * k).addScaledVector(y, sin(a) * R * k * (o.flat ?? 1)).addScaledVector(t, off); return [q.x, q.y, q.z]; });
    if (i === 0 && (o.caps ?? true)) { q.copy(p).addScaledVector(t, -R * 0.45); rows.push(dot(q.clone())); }
    rows.push(ring(1, 0));
    if (i === v.length - 1 && (o.caps ?? true)) { q.copy(p).addScaledVector(t, R * 0.45); rows.push(dot(q.clone())); }
  });
  return skin(rows.map((r2) => [...r2].reverse()), true);
}
/** Smooth curve through points, resampled. */
const curve = (pts: P3[], n: number): P3[] => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))).getSpacedPoints(n).map((p) => [p.x, p.y, p.z]);
/** Ball with few triangles; squash per axis via put()'s scale. */
const ball = (r: number, seg = 10, rows = 6) => turn(Array.from({ length: rows + 1 }, (_, i): P2 => { const a = -PI / 2 + (i / rows) * PI; return [i === 0 || i === rows ? 0 : cos(a) * r, sin(a) * r]; }), seg);

/** Lump of sand with four soft sides and a flat top, bottom open (10 triangles). */
const nub = (w: number, h: number, d: number, k = 0.8) => solid([1, k].flatMap((q, i) => [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, z]): P3 => [(x * w * q) / 2, i * h, (z * d * q) / 2])),
  [...[0, 1, 2, 3].flatMap((j) => { const e = (j + 1) % 4; return [j, j + 4, e + 4, j, e + 4, e]; }), 4, 7, 6, 4, 6, 5]);
/** Flat plump heart in the x / y plane, tip at the origin. */
const heart = (r: number, t: number, n = 14) => {
  const ring = (k: number, z: number) => Array.from({ length: n }, (_, j): P3 => { const a = (j / n) * TAU, x = 16 * pow(abs(sin(a)), 3) * Math.sign(sin(a)), y = 13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a); return [(x * r * k) / 16, ((y + 2) * k + 15) * (r / 16), z]; });
  return skin([ring(0, -t), ring(0.72, -t * 0.8), ring(1, 0), ring(0.72, t * 0.8), ring(0, t)], true);
};

const floorPose = "floor" as PoseName, crouchPose = "crouch" as PoseName;

/* ------------------------------------------------------------------ parasol */

export interface ParasolOptions { /** main gores and trim */ a?: ColorName; /** gores in between */ b?: ColorName; /** lean of the canopy at the joint towards +X, radians */ tilt?: number; /** height of the canopy's top above the sand */ h?: number }

const GORES = 8, CANOPY_R = 1.13, CANOPY_H = 0.4;
/** Point on the canopy: gore angle a0, u across the gore 0..1, s from the hub 0 to the rim 1. y = 0 at the rim's height. */
function canopyPoint(a0: number, u: number, s: number, drop: number): P3 {
  const puff = pow(sin(PI * u), 0.7), a = a0 + (u * TAU) / GORES;
  const chord = cos(PI / GORES) / cos((u - 0.5) * (TAU / GORES)); // straight line between two ribs
  const r = CANOPY_R * s * lerp(chord, 1, 0.6) + puff * 0.012 * s;
  const y = CANOPY_H * (0.84 * (1 - s * s) + 0.16 * (1 - s)) + puff * 0.085 * pow(s, 0.8) * (1 - 0.5 * s);
  return [cos(a) * (r - drop * 0.5), y - drop, sin(a) * (r - drop * 0.5)];
}
function canopy(a: ColorName, b: ColorName): THREE.Group {
  const g = new THREE.Group(), T = 0.022, S = [0, 0.18, 0.44, 0.7, 0.88, 1], step = TAU / GORES;
  const U4 = [0, 0.17, 0.5, 0.83, 1], U8 = [0, 0.09, 0.25, 0.41, 0.5, 0.59, 0.75, 0.91, 1];
  const len = (u: number) => 0.06 + 0.085 * pow(abs(sin(TAU * u)), 0.62);
  for (let i = 0; i < GORES; i++) {
    const a0 = i * step + step / 2, top = mat(i % 2 ? b : a, "fabric"), skirt = mat(i % 2 ? a : b, "fabric");
    const rim = (u: number, d: number, out: number, k: number): P3 => { const p = canopyPoint(a0, u, 1, k), l = Math.hypot(p[0], p[2]); return [p[0] * (1 + out / l), p[1] - d, p[2] * (1 + out / l)]; };
    put(g, skin(S.map((s) => U4.map((u) => canopyPoint(a0, u, s, 0))).reverse()), top);
    put(g, skin([0, 0.45, 1].map((s) => U4.map((u) => canopyPoint(a0, u, s, T)))), top);
    // valance in the other colour: comes out from under the rim and hangs in two scallops, closed below and inside
    const hem = U4.map((u) => rim(u, 0.001, -0.004, 0)), under = (u: number): P3 => { const j = min(3, U4.findIndex((q, i4) => i4 < 4 && u <= U4[i4 + 1])), f = (u - U4[j]) / (U4[j + 1] - U4[j]); return [0, 1, 2].map((q) => lerp(hem[j][q], hem[j + 1][q], f)) as P3; };
    put(g, skin([U8.map((u) => rim(u, len(u), 0.002, 0)), U8.map((u) => rim(u, len(u) - 0.008, 0.028, 0)), U8.map(under)]), skirt);
    put(g, skin([U8.map(under).map((q): P3 => [q[0] * 0.985, q[1] - 0.006, q[2] * 0.985]), U8.map((u) => rim(u, len(u), 0.002, 0))]), skirt);
  }
  return g;
}

export function buildParasol(o: ParasolOptions = {}): Piece {
  const a = o.a ?? "rose", b = o.b ?? "cream", tilt = o.tilt ?? 0.16, h = o.h ?? 2.1;
  const root = new THREE.Group(), wood = mat("honey", "satin"), trim = mat(a, "fabric"), joint = h * 0.6;
  // sand mound, a little uneven
  put(root, turn([[0.34, -0.004], [0.26, 0.035], [0.14, 0.105], [0.035, 0.125]], 13, (t, r) => 0.07 * r * sin(2 * t + 1) + 0.03 * r * sin(5 * t)), mat("sand"));
  put(root, turn([[0.036, 0.05], [0.034, joint]], 9), wood);
  put(root, turn([[0.034, joint - 0.1], [0.055, joint - 0.085], [0.052, joint + 0.02], [0.026, joint + 0.05]], 9), trim);
  const lean = new THREE.Group(); lean.position.y = joint; lean.rotation.z = -tilt; root.add(lean);
  const up = h - joint;
  put(lean, turn([[0.028, -0.01], [0.026, up]], 8), wood);
  const top = new THREE.Group(); top.name = "mv-canopy"; top.position.y = up - CANOPY_H;
  const body = canopy(a, b);
  // ribs, runner on the pole and its stretchers
  for (let i = 0; i < GORES; i++) {
    const t = (i + 0.5) * (TAU / GORES);
    put(body, bar([0.03, 0.55, 1].map((s): P3 => canopyPoint(t, 0, s, 0.034)), 0.012, 3, { caps: false }), wood);
    put(body, bar([[cos(t) * 0.03, CANOPY_H - 0.38, sin(t) * 0.03], canopyPoint(t, 0, 0.5, 0.04)], 0.009, 3, { caps: false }), wood);
  }
  put(body, turn([[0.026, CANOPY_H - 0.42], [0.05, CANOPY_H - 0.4], [0.05, CANOPY_H - 0.36], [0.026, CANOPY_H - 0.34]], 6), trim);
  // cap and a little heart on top
  put(body, turn([[0.085, CANOPY_H - 0.018], [0.06, CANOPY_H + 0.016], [0, CANOPY_H + 0.034]], 10), trim);
  put(body, heart(0.085, 0.04), trim, { at: [0, CANOPY_H + 0.012, 0], rot: [0, 0.35, 0] });
  mergeStatic(body); while (body.children.length) top.add(body.children[0]);
  lean.add(top);
  mergeStatic(root);
  return piece("parasol", root, { footprint: [0.66, 0.66], height: h + 0.15, anchors: [] }, (_k, t) => {
    top.rotation.z = 0.014 * sin(t * 1.15) + 0.006 * sin(t * 2.7); top.rotation.x = 0.012 * sin(t * 0.9 + 1); const q = 1 + 0.008 * sin(t * 1.6); top.scale.set(2 - q, q, 2 - q);
  });
}

/* ------------------------------------------------------------------ towels, basket, flip-flops */

const TW = 0.75, TL = 1.6, TT = 0.03;
/** Surface of a towel: x across, z along; soft waves only near the edge, one corner turned up. */
function towelPoint(x: number, z: number, corner: P2, seed: number): P3 {
  const ex = pow(abs(x) / (TW / 2), 5), ez = pow(abs(z) / (TL / 2), 12), e = min(1, ex + ez);
  const px = x + 0.016 * sin(z * 5.2 + seed) * ex, pz = z + 0.016 * sin(x * 9 + seed) * ez;
  const d = max(0, (px * corner[0] + pz * corner[1]) / Math.SQRT2 - (TW / 2 + TL / 2) / Math.SQRT2 + 0.24);
  return [px - corner[0] * d * d * 0.5, 0.024 * e * (0.5 + 0.5 * sin(z * 8.5 + seed * 2 + x * 5)) + 1.5 * d * d, pz - corner[1] * d * d * 0.5];
}
function towel(c1: ColorName, c2: ColorName, edge: ColorName, corner: P2, seed: number): THREE.Group {
  const g = new THREE.Group(), xs = [-0.5, -0.45, -0.17, 0.17, 0.45, 0.5].map((q) => q * TW), E = xs.length - 1;
  // bands along the length: deep hems, broad stripes; each a little plump, so the seams catch the light
  const plan: [ColorName, number][] = [[edge, 0.09], [c2, 0.05], [c1, 0.22], [c2, 0.22], [c1, 0.22], [c2, 0.22], [c1, 0.22], [c2, 0.05], [edge, 0.09]];
  const sum = plan.reduce((s, p) => s + p[1], 0); let z = -TL / 2;
  const row = (q: number, lift: number): P3[] => {
    const p = xs.map((x) => towelPoint(x, q, corner, seed));
    return [...p.map((v, j): P3 => (j === 0 || j === E ? [v[0], v[1] + max(0.004, TT * 0.45 + min(0, lift + 0.007)), v[2]] : [v[0], v[1] + TT + lift, v[2]])), [p[E][0] - 0.008, p[E][1] - 0.002, p[E][2]], [p[0][0] + 0.008, p[0][1] - 0.002, p[0][2]]];
  };
  plan.forEach(([c, len], i) => {
    const L = (len / sum) * TL, z0 = z, z1 = z + L; z = z1;
    const rows = L > 0.1 || c === edge ? [row(z0, -0.007), row(z0 + L * 0.2, 0.001), row(z1 - L * 0.2, 0.001), row(z1, -0.007)] : [row(z0, -0.007), row(z1, -0.007)];
    // hem ends roll down
    if (i === 0) rows.unshift(row(z0, -0.024)); if (i === plan.length - 1) rows.push(row(z1, -0.024));
    put(g, skin(rows, true), mat(c, "fabric"));
  });
  // fringe: chunky flat tassels under both hems
  const N = 8;
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / N - 0.5) * (TW - 0.02), p = towelPoint(x, (s * TL) / 2, corner, seed), l = 0.07 + 0.012 * sin(i * 2.4 + seed), w = 0.031, y = p[1] - 0.002;
    const e = p[0] + 0.012 * sin(i * 1.7 + seed), far = p[2] + s * l, near = p[2] - s * 0.012;
    const rows: P3[][] = [[near, 0.8, 0.018], [lerp(near, far, 0.65), 1.1, 0.024], [far, 0.8, 0.004]].map(([zz, k, t], q) => [[lerp(p[0], e, q / 2) - w * k, y, zz], [lerp(p[0], e, q / 2), y + t, zz], [lerp(p[0], e, q / 2) + w * k, y, zz]]);
    put(g, skin(s > 0 ? rows : rows.reverse()), mat(edge === "rose" ? c1 : c2, "fabric"), { shadow: false });
  }
  return g;
}

/** Plain weave on a tapered wall: every cell is a flat quad whose normals bulge like a strand, level and upright strands in turn. */
function weave(low: P2[], top: P2[], h: number, courses: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], n = low.length;
  const at = (i: number, j: number) => { const v = i / courses, a = low[j % n], b = top[j % n]; return new THREE.Vector3(lerp(a[0], b[0], v), v * h, lerp(a[1], b[1], v)); };
  for (let i = 0; i < courses; i++) for (let j = 0; j < n; j++) {
    const p = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], up = p[1].clone().sub(p[0]).normalize(), side = p[3].clone().sub(p[0]).normalize(), out = up.clone().cross(side).normalize(), k = pos.length / 3, level = (i + j) % 2 === 0;
    p.forEach((q, c) => { const v = c === 1 || c === 2 ? 1 : -1, u = c > 1 ? 1 : -1; pos.push(q.x, q.y, q.z); const m = out.clone().addScaledVector(up, (level ? 0.95 : -0.12) * v).addScaledVector(side, (level ? -0.12 : 0.95) * u).normalize(); nor.push(m.x, m.y, m.z); });
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx);
  return g;
}
/** n points at equal steps along a rounded rectangle */
function evenRect(w: number, d: number, r: number, n: number): P2[] {
  const p = rrect(w, d, r, 4), L = p.map((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); }), sum = L.reduce((x, y) => x + y, 0);
  return Array.from({ length: n }, (_, j) => { let s = ((j + 0.5) / n) * sum, i = 0; while (s > L[i]) s -= L[i++]; const a = p[i], b = p[(i + 1) % p.length], f = s / L[i]; return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; });
}

function basket(): THREE.Group {
  const g = new THREE.Group(), cane = mat("honey", "satin"), cloth = mat("rose", "fabric"), W = 0.46, D = 0.32, H = 0.235;
  put(g, weave(evenRect(W * 0.86, D * 0.84, 0.09, 22), evenRect(W, D, 0.1, 22), H, 5), cane);
  // lining, seen through the gap under the lids
  put(g, loft([[W - 0.04, D - 0.04, 0.08, H + 0.012]], 1, false, true), cloth);
  put(g, loft([[W + 0.01, D + 0.01, 0.1, H - 0.02], [W + 0.045, D + 0.045, 0.11, H + 0.004], [W + 0.02, D + 0.02, 0.1, H + 0.026], [W - 0.06, D - 0.06, 0.08, H + 0.026]], 2, false, false), cane);
  // two lids, one lifted over the cloth
  for (const s of [-1, 1]) {
    const l = new THREE.Group(); l.position.set(s * 0.012, H + 0.026, 0); l.rotation.z = s > 0 ? 0.32 : 0;
    put(l, loft([[0.22, D + 0.02, 0.05, 0], [0.235, D + 0.035, 0.055, 0.016], [0.2, D, 0.05, 0.036]], 1), cane, { at: [s * 0.12, 0, 0] });
    g.add(l);
  }
  const drape = (z: number, o: number): P3[] => [[0.04, H + 0.03, z], [0.15, H + 0.058 + o, z * 1.02], [0.236, H + 0.05 + o, z], [0.284 + o * 0.5, H - 0.005, z * 0.92 + 0.01], [0.282 + o, H - 0.135 + abs(z) * 0.4, z * 0.78 + 0.008]];
  put(g, skin([-0.14, -0.07, 0, 0.07, 0.14].map((z, i) => drape(z, i % 2 ? 0.012 : 0))), cloth);
  put(g, bar(curve([[0, H * 0.7, -D / 2 - 0.026], [0, H + 0.1, -D / 2 - 0.01], [0, H + 0.225, 0], [0, H + 0.1, D / 2 + 0.01], [0, H * 0.7, D / 2 + 0.026]], 8), 0.019, 5), cane);
  return g;
}

function flipFlop(s: number, sole: ColorName, strap: ColorName): THREE.Group {
  const g = new THREE.Group(), n = 12, L = 0.27;
  const out = (k: number, y: number) => Array.from({ length: n }, (_, j): P3 => { const a = (j / n) * TAU, z = sin(a) * L * 0.5, w = 0.054 + 0.012 * sin(a) - 0.007 * cos(2 * a + PI) * (sin(a) < 0.3 ? 1 : 0); return [cos(a) * w * k + s * 0.008 * sin(a), y, z * lerp(1, k, 0.5)]; });
  put(g, skin([out(1, 0), out(1.03, 0.018), out(0.9, 0.034), out(0, 0.03).map((p): P3 => [0, p[1], 0])], true), mat(sole, "fabric"));
  const toe: P3 = [-s * 0.012, 0.032, 0.066];
  for (const q of [-1, 1]) put(g, bar([toe, [q * 0.032, 0.068, 0.03], [q * 0.054, 0.032, -0.026]], [0.01, 0.015, 0.013], 4, { caps: false }), mat(strap, "fabric"));
  return g;
}

/** `shade`: the parasol stands behind the head ends, or on the left of the towels so that a camera on the right sees the couple. */
export function buildTowelSpot(o: { shade?: "behind" | "left" } = {}): Piece {
  const left = o.shade === "left";
  const root = new THREE.Group(), dz = 0.52, X = 0.45; // everything is shifted by dz so the footprint is centred
  for (const s of [-1, 1]) {
    const t = s < 0 ? towel("blush", "cream", "rose", [-1, 1], 0.4) : towel("sky", "cream", "sky", [1, 1], 2.1);
    t.position.set(s * X, 0.002, dz); t.rotation.y = s * -0.018; root.add(t);
  }
  const par = buildParasol({ tilt: 0.2, h: 2.05 }); if (left) { par.position.set(-1.42, 0, dz - 0.75); par.rotation.y = -0.25; } else { par.position.set(0, 0, dz - 1.2); par.rotation.y = -0.95; } root.add(par);
  const b = basket(); b.position.set(1.12, 0, dz - 0.5); b.rotation.y = -0.4; root.add(b);
  for (const s of [-1, 1]) { const f = flipFlop(s, "rose", "cream"); f.position.set((left ? 1.08 : -1.06) + s * 0.08, 0, dz + 0.36 + s * 0.04); f.rotation.y = 0.3 + s * 0.12; root.add(f); }
  mergeStatic(root);
  const y = TT, z = dz + 0.12, front = 1.72, anchors: Anchor[] = [];
  (["tuan", "shu"] as const).forEach((who, i) => {
    const x = i ? X : -X;
    anchors.push({ name: `sit-${who}`, at: [x, y, z], facing: 0, pose: floorPose, approach: [x, front] }, { name: `lie-${who}`, at: [x, y, z], facing: 0, pose: "sleep", approach: [x, front] });
  });
  const breeze = par.userData.animate!;
  return piece("towel-spot", root, { footprint: [2.8, 2.9], height: 2.2, anchors }, breeze);
}

/* ------------------------------------------------------------------ lounger, side table */

/** Lounger cushion: lengthwise stripes, each its own soft roll, rounded all round. x centred, z from 0 (hinge) to d, bottom at y 0. */
function stripedPad(g: THREE.Object3D, w: number, h: number, d: number, colors: ColorName[], at: P3, dir: 1 | -1): void {
  const n = colors.length, sw = w / n, R = 0.085;
  const edge: P2[] = [[0.02, 0], [0, 0.45], [0.018, 0.86], [0.06, 1]]; // [inset, share of the height] from the edge inwards
  const zs: P2[] = [[0, 0], [0.004, 0.62], [0.05, 1], ...[...edge].reverse().map(([q, k]): P2 => [d - q, k])];
  // square corners become round ones
  const round = (x: number, z: number): P2 => { const dx = max(0, abs(x) - w / 2 + R), dz = max(0, z - d + R), k = dx > 0 && dz > 0 ? max(dx, dz) / Math.hypot(dx, dz) : 1; return [Math.sign(x) * (abs(x) - dx + dx * k), (z - dz + dz * k) * dir]; };
  // where one edge is already low, the other follows its curve, so the foot of the corner doesn't stick out
  const inset = (k: number) => { const i = edge.findIndex((e, j) => j > 0 && k <= e[1] + 1e-6); return i < 0 ? 0.06 : lerp(edge[i - 1][0], edge[i][0], (k - edge[i - 1][1]) / (edge[i][1] - edge[i - 1][1])); };
  const rows = (xs: P2[]) => {
    const r = zs.map(([z, k]) => xs.map(([x, q]): P3 => { const [px, pz] = round(k < q ? Math.sign(x) * min(abs(x), w / 2 - inset(k)) : x, q < k && z > d / 2 ? min(z, d - inset(q)) : z); return [px, h * min(k, q), pz]; }));
    return dir > 0 ? r : r.reverse();
  };
  colors.forEach((c, i) => {
    const x0 = -w / 2 + i * sw, xs: P2[] = [[x0, 0.88], [x0 + sw / 2, 1.03], [x0 + sw, 0.88]];
    if (i === 0) xs.splice(0, 1, ...edge.slice(0, 3).map(([q, k]): P2 => [x0 + q, k]));
    if (i === n - 1) xs.splice(-1, 1, ...edge.slice(0, 3).reverse().map(([q, k]): P2 => [x0 + sw - q, k]));
    put(g, skin(rows(xs)), mat(c, "fabric"), { at });
  });
  const b = w / 2 - 0.03, z0 = 0.005 * dir, z1 = (d - 0.03) * dir, under: P3[] = [[-b, 0, z0], [b, 0, z0], [b, 0, z1], [-b, 0, z1]];
  put(g, solid(under, dir > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]), mat(colors[0], "fabric"), { at });
}

export function buildLounger(o: { color?: ColorName } = {}): Piece {
  const c = o.color ?? "denim", root = new THREE.Group(), wood = mat("honey", "satin"), slat = mat("oak", "satin"), light = mat("cream", "fabric"), accent = mat(c === "rose" || c === "blush" ? "sky" : "rose", "fabric");
  const PZ = -0.38, TH = (35 * PI) / 180, stripes: ColorName[] = [c, "cream", c, "cream", c];
  for (const s of [-1, 1]) {
    put(root, cbox(0.07, 0.1, 1.88, 0.024), wood, { at: [s * 0.287, 0.25, 0.01] });
    put(root, turn([[0.032, 0], [0.039, 0.012], [0.034, 0.215]], 8), wood, { at: [s * 0.291, 0, 0.8], rot: [-0.09, 0, -s * 0.03] });
    put(root, bar([[s * 0.285, 0.24, -0.66], [s * 0.285, 0.11, -0.72]], 0.036, 5, { caps: false }), wood);
    // wheel: tyre, sunk face, hub cap
    put(root, turn([[0, -0.026], [0.122, -0.03], [0.142, -0.01], [0.14, 0.018], [0.118, 0.032], [0.09, 0.016], [0, 0.018]], 13), slat, { at: [s * 0.353, 0.14, -0.72], rot: [0, 0, -s * PI / 2] });
    put(root, turn([[0.036, 0.012], [0.03, 0.034], [0, 0.038]], 6), accent, { at: [s * 0.353, 0.14, -0.72], rot: [0, 0, -s * PI / 2] });
  }
  for (const z of [0.79, 0.88]) put(root, cbox(0.54, 0.04, 0.07, 0.014), slat, { at: [0, 0.285, z] });
  stripedPad(root, 0.58, 0.108, 1.12, stripes, [0, 0.297, PZ + 0.005], 1);
  const back = new THREE.Group(); back.position.set(0, 0.3, PZ); back.rotation.x = TH; root.add(back);
  for (const s of [-1, 1]) put(back, cbox(0.05, 0.055, 0.62, 0.016), wood, { at: [s * 0.215, -0.012, -0.31] });
  for (let i = 0; i < 3; i++) put(back, cbox(0.56, 0.032, 0.11, 0.012), slat, { at: [0, 0.018, -0.16 - i * 0.2] });
  stripedPad(back, 0.58, 0.1, 0.62, stripes, [0, 0.034, -0.03], -1);
  // bolster, tied on with two bands
  put(back, bar([[-0.2, 0.17, -0.49], [-0.15, 0.176, -0.49], [0.15, 0.176, -0.49], [0.2, 0.17, -0.49]], [0.05, 0.066, 0.066, 0.05], 8, { flat: 0.8 }), light);
  for (const s of [-1, 1]) put(root, bar([[s * 0.2, 0.25, -0.62], [s * 0.2, 0.55, -0.72]], 0.018, 5, { caps: false }), wood);
  put(root, cyl(0.018, 0.018, 0.56, 6, true), wood, { at: [0, 0.25, -0.62], rot: [0, 0, PI / 2] });
  // towel folded in half on the foot slats
  const fold: P2[] = [[-0.085, 0.002], [0.07, 0.002], [0.088, 0.014], [0.088, 0.052], [0.07, 0.066], [-0.085, 0.066], [-0.092, 0.05], [-0.07, 0.034], [-0.092, 0.016]];
  const tw = [[-0.165, 0], [-0.165, 0.84], [-0.152, 1], [-0.07, 1], [0.0, 1], [0.152, 1], [0.165, 0.84], [0.165, 0]].map(([x, k]) => fold.map(([z, y]): P3 => (k ? [x, 0.034 + (y - 0.034) * k, z * lerp(1, k, 0.4)] : [x, 0.034, 0])));
  for (const [i, j, m] of [[0, 4, accent], [3, 5, light], [4, 8, accent]] as [number, number, THREE.Material][]) put(root, skin(tw.slice(i, j), true), m, { at: [0.03, 0.304, 0.835], rot: [0, PI + 0.06, 0] });
  mergeStatic(root);
  return piece("lounger", root, {
    footprint: [0.8, 1.92], height: 0.78, anchors: [
      { name: "lie", at: [0, 0.405, 0.38], facing: 0, pose: "sleep", approach: [0.76, 0.3] },
      { name: "sit", at: [0.13, 0.405, 0.42], facing: PI / 2, pose: "sit", approach: [0.76, 0.42] },
    ],
  });
}

/** tall glass with drink, straw and an orange slice; origin at its foot */
function drink(c: ColorName, straw: ColorName, turnY: number): THREE.Group {
  const g = new THREE.Group();
  put(g, turn([[0, 0.012], [0.032, 0.012], [0.043, 0.135], [0, 0.137]], 10), mat(c, "satin"));
  put(g, turn([[0, 0], [0.036, 0.002], [0.04, 0.01], [0.054, 0.176], [0.05, 0.18], [0.046, 0.172]], 12), mat("glass", "glass"), { shadow: false });
  put(g, bar([[-0.018, 0.02, 0.006], [0.014, 0.215, -0.008], [0.06, 0.24, -0.02]], 0.0075, 5), mat(straw, "satin"));
  const s = new THREE.Group(); s.position.set(-0.05, 0.178, 0.012); s.rotation.set(0.1, 0.35, 0.18);
  // rind, pith, flesh
  const on = { rot: [PI / 2, 0, 0] as P3 }, S = 12;
  put(s, turn([[0.039, -0.009], [0.046, -0.005], [0.046, 0.005], [0.039, 0.009]], S), mat("terracotta", "satin"), on);
  put(s, turn([[0.039, 0.009], [0.031, 0.009]], S), mat("cream", "satin"), on); put(s, turn([[0.031, -0.009], [0.039, -0.009]], S), mat("cream", "satin"), on);
  put(s, turn([[0.031, 0.009], [0, 0.013]], S), mat("terracotta", "satin"), on); put(s, turn([[0, -0.013], [0.031, -0.009]], S), mat("terracotta", "satin"), on);
  g.add(s); g.rotation.y = turnY;
  return g;
}

export function buildSideTable(): Piece {
  const root = new THREE.Group(), top = mat("oak", "satin"), leg = mat("honey", "satin"), R = 0.26, H = 0.42, N = 5, w = (2 * R) / N;
  // planks cut to a circle, each with its own rounded edge
  for (let i = 0; i < N; i++) {
    const x0 = -R + i * w + 0.004, x1 = x0 + w - 0.008, seg = i === 0 || i === N - 1 ? 4 : 2, mid = (x0 + x1) / 2;
    const ring = (k: number, y: number): P3[] => {
      const a0 = x0 + k, a1 = x1 - k, r = R - k, half = (s: number, p: number, q: number) => Array.from({ length: seg + 1 }, (_, j): P3 => { const x = lerp(p, q, j / seg); return [x, y, s * sqrt(max(0, r * r - x * x))]; });
      return [...half(1, a1, a0), ...half(-1, a0, a1)];
    };
    const dot = (y: number) => Array.from({ length: 2 * seg + 2 }, (): P3 => [mid, y, 0]);
    put(root, skin([dot(H - 0.036), ring(0.006, H - 0.036), ring(0, H - 0.026), ring(0, H - 0.008), ring(0.008, H), dot(H)], true), top);
  }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; put(root, bar([[cos(a) * 0.245, 0.008, sin(a) * 0.245], [cos(a) * 0.2, 0.2, sin(a) * 0.2], [cos(a) * 0.15, H - 0.034, sin(a) * 0.15]], [0.019, 0.028, 0.031], 7), leg); }
  put(root, turn([[0.17, H - 0.075], [0.185, H - 0.066], [0.185, H - 0.034]], 14), leg);
  const d1 = drink("terracotta", "rose", 0.3), d2 = drink("rose", "cream", 2.6); d1.position.set(-0.09, H, 0.055); d2.position.set(0.1, H, -0.05); root.add(d1, d2);
  mergeStatic(root);
  return piece("beach-side-table", root, { footprint: [0.56, 0.56], height: 0.67, anchors: [] });
}

/* ------------------------------------------------------------------ sandcastle */

/** Bucket-shaped tower with a flared rim and battlements; sits on y0. */
function tower(g: THREE.Object3D, m: THREE.Material, x: number, z: number, r: number, y0: number, y1: number, seg: number, n: number, foot = true): void {
  const t = r * 0.82, rim = t * 1.17, k = r / 0.12;
  put(g, turn([...(foot ? [[r * 1.14, y0 - 0.01] as P2] : []), [r, y0 + (foot ? 0.035 : 0)], [t, y1 - 0.045 * k], [rim, y1 - 0.03 * k], [rim, y1], [0, y1]], seg), m, { at: [x, 0, z] });
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU, q = rim - 0.021 * k; put(g, nub(0.05 * k, 0.05 * k, 0.04 * k), m, { at: [x + sin(a) * q, y1 - 0.004, z + cos(a) * q], rot: [0, a, 0] }); }
}
/** Scallop shell, back at z 0, hinge at the bottom. */
const shell = (r: number, ribs = 5) => {
  const n = ribs * 2, col = (k: number, d: number) => Array.from({ length: n + 1 }, (_, j): P3 => { const a = PI - 0.25 - (j / n) * (PI - 0.5), up = j % 2; return [cos(a) * r * k * (up ? 1.03 : 0.97), sin(a) * r * k * (up ? 1.03 : 0.97), d * (up ? 1 : 0.3)]; });
  return skin([col(0.1, r * 0.2), col(0.8, r * 0.5), col(1, 0)].reverse());
};

export function buildSandcastle(): Piece {
  const root = new THREE.Group(), dry = mat("sand"), wet = mat("oak"), sea = mat("water", "gloss"), rose = mat("rose", "satin"), cream = mat("cream", "satin"), dark = mat("honey");
  const X = 0.08, Y = 0.075, castle = new THREE.Group(); castle.position.x = X; root.add(castle);
  const wob = (a: number, r: number) => r * (0.018 * sin(3 * a + 0.6) + 0.01 * sin(5 * a));
  // moat between an outer bank and the damp mound
  put(castle, turn([[0.655, -0.004], [0.595, 0.045], [0.53, 0.002]], 20, wob), wet);
  put(castle, turn([[0.55, 0.014], [0.45, 0.014]], 17, wob), sea);
  put(castle, turn([[0.485, 0], [0.4, Y], [0, Y]], 12, wob), wet);
  // four towers, the walls, the keep
  for (const s of [-1, 1]) {
    tower(castle, dry, s * 0.25, 0.22, 0.115, Y, 0.35, 9, 5);
    tower(castle, dry, s * 0.27, -0.2, 0.1, Y, 0.31, 8, 4, false);
    put(castle, cbox(0.08, 0.17, 0.3, 0.016, { bottom: false, taper: 0.92 }), dry, { at: [s * 0.27, Y + 0.08, 0.01] });
  }
  tower(castle, dry, 0, -0.1, 0.17, Y, 0.47, 12, 5);
  tower(castle, dry, 0, -0.1, 0.105, 0.47, 0.68, 9, 4, false);
  // gatehouse with a round-headed door, its arch and a shell
  put(castle, cbox(0.27, 0.235, 0.1, 0.02, { bottom: false, taper: 0.95 }), dry, { at: [0, Y + 0.113, 0.265] });
  for (const x of [-0.07, 0.07]) put(castle, nub(0.06, 0.045, 0.06), dry, { at: [x, Y + 0.227, 0.265] });
  const arch = (r: number, z: number): P3[] => [[r, Y, z], ...Array.from({ length: 7 }, (_, j): P3 => [cos((j / 6) * PI) * r, Y + 0.075 + sin((j / 6) * PI) * r, z]), [-r, Y, z]];
  put(castle, solid(arch(0.056, 0.321), Array.from({ length: 7 }, (_, j) => [0, j + 1, j + 2]).flat()), dark);
  put(castle, skin([arch(0.086, 0.312), arch(0.078, 0.336), arch(0.054, 0.32)]), wet);
  put(castle, shell(0.052), cream, { at: [0, Y + 0.172, 0.306], rot: [-0.05, 0, 0] });
  // lolly-stick bridge
  put(castle, nub(0.13, 0.016, 0.29, 0.95), dark, { at: [0, 0.052, 0.485], rot: [0.12, 0, 0] });
  // flag
  put(castle, cyl(0.009, 0.011, 0.28, 4, true), cream, { at: [0, 0.8, -0.1] });
  const flag = new THREE.Group(); flag.name = "mv-flag"; flag.position.set(X, 0.88, -0.1); root.add(flag);
  const N = 4, L = 0.24, fg = skin(Array.from({ length: N + 1 }, (_, i) => { const k = i / N, hh = lerp(0.066, 0.006, k); return [[k * L, -hh, 0.005], [k * L, hh, 0.005], [k * L, hh, -0.005], [k * L, -hh, -0.005]] as P3[]; }), true);
  put(flag, fg, rose);
  // bucket with damp sand, spade
  const pail = new THREE.Group(); pail.name = "mv-pail"; pail.position.set(-0.64, 0, 0.36); pail.rotation.set(0, 0.5, 0); root.add(pail);
  put(pail, turn([[0.076, 0], [0.104, 0.155], [0.118, 0.158], [0.118, 0.178], [0.1, 0.168]], 10), sea);
  put(pail, turn([[0.102, 0.165], [0, 0.2]], 10), wet);
  put(pail, bar(curve([[-0.114, 0.165, 0], [-0.085, 0.1, 0.105], [0, 0.075, 0.135], [0.085, 0.1, 0.105], [0.114, 0.165, 0]], 6), 0.0095, 3, { caps: false }), cream);
  const spade = new THREE.Group(); spade.name = "mv-spade"; spade.position.set(-0.6, 0, 0.58); spade.rotation.set(0.2, 0.45, 0.24); root.add(spade);
  const blade = [[0.03, -0.02], [0.062, 0.03], [0.06, 0.115], [0.014, 0.135]].map(([w, y]) => [[-w, y, 0.012], [0, y, -0.004], [w, y, 0.012], [w, y, 0], [0, y, -0.018], [-w, y, 0]] as P3[]);
  put(spade, skin(blade, true), rose);
  put(spade, bar([[0, 0.09, -0.006], [0, 0.3, 0]], 0.013, 5, { caps: false }), rose);
  put(spade, bar([[-0.042, 0.31, 0], [0.042, 0.31, 0]], 0.016, 5), rose);
  mergeStatic(root);
  const pos = fg.getAttribute("position") as THREE.BufferAttribute, nor = fg.getAttribute("normal") as THREE.BufferAttribute;
  const flutter = (_k: number, t: number) => {
    for (let i = 0; i <= N; i++) {
      const k = i / N, ph = t * 5.2 - k * 5, z = 0.034 * k * sin(ph), dz = 0.034 * (sin(ph) - 5 * k * cos(ph)) / L, l = 1 / Math.hypot(1, dz);
      for (let j = 0; j < 4; j++) { const f = j < 2 ? 1 : -1; pos.setZ(i * 4 + j, z + f * 0.005); nor.setXYZ(i * 4 + j, -dz * l * f, 0, l * f); }
    }
    pos.needsUpdate = nor.needsUpdate = true; flag.rotation.y = 0.35 + 0.16 * sin(t * 0.8);
  };
  flutter(0, 0);
  return piece("sandcastle", root, { footprint: [1.66, 1.4], height: 1, anchors: [{ name: "build", at: [1.02, 0, 0.12], facing: -PI / 2 - 0.12, pose: crouchPose, approach: [1.12, 0.22] }] }, flutter);
}

/* ------------------------------------------------------------------ ball, swim ring, cooler */

export function buildBeachBall(): Piece {
  const root = new THREE.Group(), g = new THREE.Group(), R = 0.21, cols: ColorName[] = ["rose", "cream", "denim", "cream", "butter", "cream"], V = 12;
  g.position.y = R; g.rotation.set(0.5, 0.35, -0.42); root.add(g);
  cols.forEach((c, i) => {
    const rows = Array.from({ length: V + 1 }, (_, v) => { const b = lerp(-PI / 2 + 0.16, PI / 2 - 0.16, v / V); return [0, 0.07, 0.28, 0.5, 0.72, 0.93, 1].map((u): P3 => { const a = ((i + u) / 6) * TAU, r = R * (u === 0 || u === 1 ? 0.982 : 1); return [cos(a) * cos(b) * r, sin(b) * r, sin(a) * cos(b) * r]; }); });
    put(g, skin(rows), mat(c, "satin"));
  });
  // end patches and the valve
  for (const s of [-1, 1]) put(g, turn([[0.047, R * 0.965], [0.045, R * 0.992], [0.022, R * 1.01], [0, R * 1.014]], 16), mat(s > 0 ? "rose" : "cream", "satin"), { rot: [s > 0 ? 0 : PI, 0, 0] });
  put(g, turn([[0.013, R * 0.99], [0.011, R * 1.06], [0, R * 1.065]], 7), mat("cream", "satin"));
  mergeStatic(root);
  return piece("beach-ball", root, { footprint: [0.42, 0.42], height: 0.42, anchors: [] });
}

/** Plump feather fan: a leaf with scalloped tips, lying in the x / y plane, root at the origin, tips towards +X. */
const plume = (L: number, W: number, t: number, tips = 3) => {
  const m = tips * 3 - 1, edge: P2[] = [[0, -W * 0.22], [L * 0.42, -W * 0.5], ...Array.from({ length: m }, (_, j): P2 => { const v = j / (m - 1) - 0.5, q = L * (1 - 0.7 * v * v) * (j % 3 === 2 ? 0.84 : 1); return [q * (1 - 0.12 * v), v * W]; }), [L * 0.42, W * 0.5], [0, W * 0.22]];
  const ring = (k: number, z: number) => edge.map(([x, y]): P3 => [lerp(L * 0.5, x, k), y * k, z]).reverse();
  return skin([ring(0, -t), ring(0.6, -t * 0.8), ring(1, 0), ring(0.6, t * 0.8), ring(0, t)], true);
};

export function buildSwimRing(): Piece {
  const root = new THREE.Group(), float = new THREE.Group(), RR = 0.336, r = 0.139, Y = 0.05, pink = mat("blush", "satin"), bird = mat("rose", "satin"), cream = mat("cream", "satin"), ink = mat("ink", "satin");
  float.name = "mv-float"; root.add(float);
  const g = new THREE.Group();
  // eight plump segments, pinched at the seams
  for (let i = 0; i < 8; i++) {
    const rows = [0, 0.1, 0.5, 0.9, 1].map((u) => { const a = ((i - 0.5 + u) / 8) * TAU, q = r * (u === 0 || u === 1 ? 0.93 : 1); return Array.from({ length: 10 }, (_, j): P3 => { const b = ((j + 0.5) / 10) * TAU, R = RR + cos(b) * q; return [sin(a) * R, Y + sin(b) * q, cos(a) * R]; }); });
    put(g, skin(rows, true), i % 2 ? cream : pink);
  }
  // flamingo: neck and head are one tube that swells into the skull
  const path = curve([[0.125, 0.05, 0.36], [0.108, 0.13, 0.42], [0.088, 0.23, 0.455], [0.071, 0.34, 0.435], [0.06, 0.45, 0.375], [0.058, 0.54, 0.345], [0.07, 0.61, 0.358], [0.086, 0.655, 0.405], [0.083, 0.663, 0.46], [0.057, 0.652, 0.512]], 12);
  put(g, bar(path.map(([, y, z]): P3 => [0, Y + y, z]), path.map((q) => q[0]), 10, { caps: false }), bird);
  const beak: P3[] = [[0, Y + 0.654, 0.504], [0, Y + 0.64, 0.55], [0, Y + 0.605, 0.594]];
  put(g, bar(beak, [0.063, 0.047, 0.034], 8, { caps: false }), cream);
  put(g, bar([beak[2], [0, Y + 0.565, 0.605], [0, Y + 0.525, 0.594]], [0.034, 0.026, 0.01], 8), ink);
  for (const s of [-1, 1]) {
    put(g, ball(0.016, 7, 4), ink, { at: [s * 0.078, Y + 0.695, 0.45], scale: [0.55, 1.2, 1] });
    put(g, plume(0.27, 0.2, 0.026), bird, { at: [s * 0.42, Y + 0.075, 0.12], rot: [0, PI / 2 - s * 0.24, 0.42] });
  }
  const tail = new THREE.Group(); tail.position.set(0, Y + 0.08, -0.37); tail.rotation.x = 0.85; g.add(tail);
  put(tail, plume(0.2, 0.23, 0.028), bird).rotation.set(PI / 2, PI / 2, 0, "YXZ");
  mergeStatic(g); while (g.children.length) float.add(g.children[0]);
  return piece("swim-ring", root, { footprint: [0.96, 1.1], height: 0.8, anchors: [], mount: "surface" }, (_k, t) => {
    float.position.y = 0.012 * sin(t * 1.3); float.rotation.set(0.03 * sin(t * 1.1), 0.08 * sin(t * 0.31), 0.028 * sin(t * 0.9 + 1.2));
  });
}

export function buildCooler(): Piece {
  const root = new THREE.Group(), shellM = mat("denim", "satin"), cream = mat("cream", "satin"), rose = mat("rose", "satin"), ice = mat("glowCool", "gloss"), W = 0.56, D = 0.38, H = 0.31;
  put(root, loft([[W - 0.09, D - 0.09, 0.05, 0], [W - 0.05, D - 0.05, 0.07, 0.014], [W, D, 0.08, H - 0.045]], 3, true, false), shellM);
  // cream collar, folded inwards down to the ice
  put(root, loft([[W + 0.002, D + 0.002, 0.08, H - 0.05], [W + 0.026, D + 0.026, 0.09, H - 0.042], [W + 0.026, D + 0.026, 0.09, H - 0.008], [W + 0.008, D + 0.008, 0.08, H], [W - 0.05, D - 0.05, 0.06, H], [W - 0.06, D - 0.06, 0.055, H - 0.07]], 3, false, false), cream);
  put(root, loft([[W - 0.05, D - 0.05, 0.055, H - 0.05]], 1, false, true), ice);
  const cubes: [number, number, number, number][] = [[-0.19, 0.08, 0.3, 0.4], [-0.07, 0.1, 0.9, -0.3], [0.18, 0.09, 0.2, 0.3], [0.07, 0.115, 1.2, 0.2], [0.2, -0.08, 0.7, -0.35], [-0.2, -0.07, 1.4, 0.2]];
  for (const [x, z, ry, rx] of cubes) put(root, cbox(0.078, 0.07, 0.078, 0.012, { bottom: false }), ice, { at: [x, H - 0.03, z], rot: [rx, ry, 0.15] });
  // bottles, leaning a little
  const bottles: [number, number, number, number, Parameters<typeof mat>[0]][] = [[-0.1, -0.02, 0.12, 0.16, "apricot"], [0.02, -0.06, -0.06, -0.05, "leaf"], [0.12, 0.0, 0.1, -0.2, "apricot"]];
  for (const [x, z, rx, rz, c] of bottles) {
    const b = new THREE.Group(); b.position.set(x, H - 0.09, z); b.rotation.set(rx, 0, rz); root.add(b);
    put(b, turn([[0.04, 0], [0.04, 0.095], [0.017, 0.15], [0.015, 0.195]], 9), mat(c, "satin"));
    put(b, turn([[0.021, 0.187], [0.021, 0.208], [0.012, 0.214], [0, 0.214]], 8), rose);
  }
  // lid, open at the back hinge
  const lid = new THREE.Group(); lid.position.set(0, H + 0.004, -D / 2 - 0.008); lid.rotation.x = -1.12; root.add(lid);
  put(lid, loft([[W - 0.09, D - 0.09, 0.05, 0.016], [W - 0.07, D - 0.07, 0.06, 0], [W + 0.026, D + 0.026, 0.09, 0], [W + 0.03, D + 0.03, 0.09, 0.03], [W - 0.03, D - 0.03, 0.075, 0.062]], 3), cream, { at: [0, 0, D / 2 + 0.008] });
  for (const s of [-1, 1]) put(root, cbox(0.07, 0.04, 0.03, 0.01), shellM, { at: [s * 0.16, H - 0.002, -D / 2 - 0.02] });
  put(root, cbox(0.1, 0.075, 0.024, 0.01), rose, { at: [0, H - 0.028, D / 2 + 0.018] });
  // carrying handle, swung down to the front
  const hx = W / 2 + 0.028, piv: P3 = [0, H - 0.075, 0.02];
  put(root, bar(curve([[-hx, piv[1], piv[2]], [-hx, piv[1] - 0.05, 0.13], [-hx + 0.05, piv[1] - 0.085, 0.235], [0, piv[1] - 0.09, 0.245], [hx - 0.05, piv[1] - 0.085, 0.235], [hx, piv[1] - 0.05, 0.13], [hx, piv[1], piv[2]]], 14), 0.014, 6), rose);
  for (const s of [-1, 1]) put(root, turn([[0.032, 0], [0.026, 0.016], [0, 0.02]], 9), rose, { at: [s * (W / 2 + 0.006), piv[1], piv[2]], rot: [0, 0, -s * PI / 2] });
  mergeStatic(root);
  return piece("cooler", root, { footprint: [0.66, 0.56], height: 0.66, anchors: [] });
}
