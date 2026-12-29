import * as THREE from "three";
import { cyl, sph } from "../../parts/shared/kit";
import { METAL, rnd, SATIN } from "../kit";
import { Bricks, type Finish, type Paint } from "../mesh";
import type { Outside, Site } from "../types";

/* The house of the two: cream walls, sage shutters, brick-red roofs and a porch with roses. It stands around the real house like a sleeve. */

type P3 = readonly [number, number, number];
const PI = Math.PI, CUBE = new THREE.BoxGeometry(1, 1, 1);
const DEEP = new THREE.Color("#3f7a4c");

/* ---- small shapes with few triangles, also for the park and the beach ---- */
/** Plain box around its middle, 12 triangles. */
export const bx = (b: Bricks, w: number, h: number, d: number, at: P3, colour: Paint, f: Finish = {}, rot?: P3) => b.put(CUBE,
  Bricks.at(at, rot, [w, h, d]), colour, f);
/** Lump of leaves, darker underneath: 36 triangles, `fine` 56. */
export const leafy = (b: Bricks, r: number, at: P3, colour: Paint, scale: P3 = [1, 0.9, 1], fine = false, deep = DEEP) =>
  b.put(fine ? sph(1, 7, 5) : sph(1, 6, 4), Bricks.at(at, [0, at[0] * 3, 0], [r * scale[0], r * scale[1], r * scale[2]]), colour, { rough: 0.95 },
    (c, _x, y) => c.lerp(deep, Math.min(0.75, Math.max(0, 0.3 - y * 0.5))));
/** Blossom, 10 triangles. */
export const dot = (b: Bricks, r: number, at: P3, colour: Paint, f: Finish = { rough: 0.75 }) => b.put(sph(1, 5, 2),
  Bricks.at(at, [0, at[0] * 5, 0], [r, r * 0.8, r]), colour, f);
export const FLOWERS = ["blush", "butter", "porcelain", "rose", "lilac", "apricot"] as const;

const WALL: Paint = "#fbf0dd", TRIM: Paint = "porcelain", ROOF: Paint = "#c47a66", ROOF2: Paint = "#bc6f5b", SHUT: Paint = "#86a897", BEAM: Paint = "#b98458";
const H = 2.42, X = 16.63, N = -8.93, S = 11.63;

interface Pane { x: number; y: number; z: number; w: number; h: number; ry?: number; lit?: number; bars?: number; cross?: boolean; shut?: boolean;
  box?: boolean }
function pane(b: Bricks, o: Pane): void {
  const { x, y, z, w, h, ry = 0, lit = 0.6, bars = 2 } = o, c = Math.cos(ry), s = Math.sin(ry),
    at = (dx: number, dy: number, dz: number): P3 => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c], R: P3 = [0, ry, 0], q = Math.min(w, h) * 0.5,
    glass: Finish = { rough: 0.12, pane: lit };
  b.face([at(-w / 2, 0, 0.05), at(w / 2, 0, 0.05), at(w / 2, h, 0.05), at(-w / 2, h, 0.05)], "#a9cfe0", glass);
  b.face([at(-q * 0.7, h * 0.2, 0.062), at(-q * 0.35, h * 0.2, 0.062), at(q * 0.35, h * 0.85, 0.062), at(0, h * 0.85, 0.062)], "#cfe6ee", glass);
  for (const k of [-1, 1]) bx(b, 0.08, h + 0.08, 0.12, at((k * w) / 2, h / 2, 0.04), TRIM, SATIN, R);
  bx(b, w + 0.24, 0.1, 0.16, at(0, h + 0.03, 0.05), TRIM, SATIN, R); bx(b, w + 0.24, 0.07, 0.22, at(0, -0.03, 0.08), TRIM, SATIN, R);
  for (let i = 1; i < bars; i++) bx(b, 0.045, h, 0.03, at(-w / 2 + (w * i) / bars, h / 2, 0.065), TRIM, SATIN, R);
  if (o.cross) bx(b, w, 0.045, 0.03, at(0, h * 0.62, 0.066), TRIM, SATIN, R);
  if (o.shut) for (const k of [-1, 1]) {
    const u = k * (w / 2 + 0.25);
    bx(b, 0.36, h + 0.06, 0.05, at(u, h / 2, 0.03), SHUT, {}, R);
    for (let i = 0; i < 4; i++) { const v = h * (0.16 + i * 0.22), p = 0.13;
      b.face([at(u - p, v, 0.066), at(u + p, v, 0.066), at(u + p, v + h * 0.1, 0.066), at(u - p, v + h * 0.1, 0.066)], "#749786"); }
  }
  if (o.box) {
    bx(b, w * 0.94, 0.17, 0.22, at(0, -0.14, 0.17), "terracotta", {}, R);
    const n = Math.round(w / 0.3);
    for (let i = 0; i < n; i++) { const u = -w * 0.4 + (w * 0.8 * i) / (n - 1); leafy(b, 0.14, at(u, -0.01, 0.18), i % 2 ? "leaf" : "#7db56a");
      dot(b, 0.06, at(u - 0.05, 0.08, 0.26), FLOWERS[(i + Math.round(x)) & 3]!);
      dot(b, 0.055, at(u + 0.08, 0.1, 0.19), FLOWERS[(i + Math.round(x)) & 3]!); }
  }
}
/** Round window with a cross. */
function round(b: Bricks, r: number, x: number, y: number, z: number, ry: number, lit: number): void {
  const c = Math.cos(ry), s = Math.sin(ry), at = (dx: number, dy: number, dz: number): P3 => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c],
    ring = (q: number, dz: number) => Array.from({ length: 14 }, (_, i) => at(Math.cos((i / 7) * PI) * q, Math.sin((i / 7) * PI) * q, dz));
  b.put(new THREE.CylinderGeometry(r + 0.09, r + 0.09, 0.1, 14, 1), Bricks.at(at(0, 0, 0.02), [PI / 2, 0, ry]), TRIM, SATIN);
  b.face(ring(r, 0.082), "#a9cfe0", { rough: 0.12, pane: lit });
  bx(b, r * 2, 0.045, 0.02, at(0, 0, 0.096), TRIM, SATIN, [0, ry, 0]); bx(b, 0.045, r * 2, 0.02, at(0, 0, 0.096), TRIM, SATIN, [0, ry, 0]);
}

/** Opening with a flat arch on top, middle of its lower edge at 0. */
function arch(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - r); s.absellipse(0, h - r, w / 2, r, 0, PI, false, 0); s.lineTo(-w / 2, 0);
  return s;
}
const thick = (s: THREE.Shape, depth: number) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 7 });

function frontDoor(s: Site, x: number): void {
  const { b } = s, frame = new THREE.Shape([new THREE.Vector2(-0.9, 0), new THREE.Vector2(0.9, 0), new THREE.Vector2(0.9, 2.04),
      new THREE.Vector2(-0.9, 2.04)]);
  frame.holes.push(new THREE.Path(arch(1.44, 1.87, 0.42).getPoints(8)));
  b.put(thick(frame, 0.14), Bricks.at([x, 0, S - 0.02]), TRIM, SATIN);
  bx(b, 1.96, 0.09, 0.2, [x, 2.06, S + 0.08], TRIM, SATIN);
  s.hinge(x - 0.75, S + 0.03, 1.45);
  const z = S + 0.055, y = 1.12, red: Paint = "terracotta";
  b.put(thick(arch(1.42, 1.82, 0.4), 0.05), Bricks.at([x, 0.03, S + 0.005]), red, SATIN);
  b.put(new THREE.ShapeGeometry(arch(1.12, 0.58, 0.44), 7), Bricks.at([x, y, z + 0.012]), "#ffe3b0", { rough: 0.2, pane: 0.9 });
  for (const a of [45, 90, 135]) { const t = (a * PI) / 180, l = a === 90 ? 0.44 : 0.48;
    bx(b, 0.035, l, 0.02, [x + Math.cos(t) * (0.12 + l / 2), y + Math.sin(t) * (0.12 + l / 2), z + 0.022], red, SATIN, [0, 0, t - PI / 2]); }
  b.put(new THREE.CircleGeometry(0.15, 8, 0, PI), Bricks.at([x, y, z + 0.042]), red, SATIN);
  bx(b, 1.2, 0.06, 0.03, [x, y - 0.02, z + 0.018], red, SATIN);
  for (const k of [-1, 1]) { bx(b, 0.52, 0.64, 0.016, [x + k * 0.31, 0.5, z + 0.006], "#b4573b", SATIN);
    bx(b, 0.44, 0.56, 0.03, [x + k * 0.31, 0.5, z + 0.008], "#d47a5b", SATIN); }
  bx(b, 0.3, 0.085, 0.03, [x, 0.96, z + 0.01], "brass", METAL);
  b.rod(0.022, 0.42, [x + 0.6, 0.84, z + 0.06], "brass", METAL, undefined, 0.022, 6);
  for (const q of [-1, 1]) bx(b, 0.03, 0.03, 0.06, [x + 0.6, 0.84 + q * 0.15, z + 0.03], "brass", METAL);
  s.done();
}

/** Small roof on two posts, open in front so that the door shows. */
function porch(s: Site, x: number): void {
  const { b } = s, z1 = S, z2 = 12.76, half = 1.52, y = 2.17, top = 3.02, rows = 4;
  for (const k of [-1, 1]) {
    for (let i = 0; i < rows; i++) {
      const p = (v: number, lift: number, z: number): P3 => [x + k * half * (1 - v), y + (top - y) * v + lift, z], v0 = i / rows,
        v1 = Math.min(1, (i + 1.1) / rows), c = i % 2 ? ROOF2 : ROOF;
      const f = (q: P3[]) => b.face(k > 0 ? q : [...q].reverse(), c, { rough: 0.8 });
      f([p(v0, 0.09, z2), p(v0, 0.09, z1), p(v1, 0.03, z1), p(v1, 0.03, z2)]); f([p(v0, 0, z2), p(v0, 0, z1), p(v0, 0.09, z1), p(v0, 0.09, z2)]);
      f([p(v0, 0.09, z2), p(v1, 0.03, z2), p(v1, 0, z2), p(v0, 0, z2)]);
    }
    const under: P3[] = [[x + k * half, y - 0.01, z1], [x + k * half, y - 0.01, z2], [x, top - 0.01, z2], [x, top - 0.01, z1]];
    b.face(k > 0 ? under : under.reverse(), WALL);
    const len = Math.hypot(half, top - y) + 0.03, a = Math.atan2(top - y, half);
    bx(b, len, 0.15, 0.07, [x + (k * half) / 2, (y + top) / 2 - 0.02, z2 + 0.02], TRIM, SATIN, [0, 0, -k * a]);
    const px = x + k * 1.2, pz = 12.6;
    b.block(0.14, 2.2, 0.14, px, -0.02, pz, TRIM, SATIN, 0.02); bx(b, 0.22, 0.26, 0.22, [px, 0.11, pz], TRIM, SATIN);
    bx(b, 0.12, 0.12, pz - S, [px, 2.13, (pz + S) / 2], TRIM, SATIN); bx(b, 0.07, 0.42, 0.07, [px, 1.96, pz - 0.17], TRIM, SATIN, [PI / 4, 0, 0]);
    s.solid(px, pz, 0.24, 0.24);
    // a pot on either side
    const qx = x + k * 1.27, qz = S + 0.21;
    b.rod(0.12, 0.3, [qx, 0.06, qz], "terracotta", {}, undefined, 0.16, 9); leafy(b, 0.23, [qx, 0.42, qz], "#7db56a", [1, 1.05, 1], true);
    for (let i = 0; i < 6; i++) dot(b, 0.055, [qx + Math.cos(i * 1.05) * 0.18, 0.5 + (i % 3) * 0.07, qz + Math.sin(i * 1.05) * 0.18],
      i % 2 ? "blush" : "porcelain");
  }
  b.rod(0.09, z2 - z1 + 0.04, [x, top + 0.05, (z1 + z2) / 2 + 0.02], ROOF2, { rough: 0.8 }, [PI / 2, 0, 0], 0.09, 7);
  b.rod(0.012, 0.26, [x, 2.86, 12.3], "charcoal", SATIN, undefined, 0.012, 5); b.ball(0.1, [x, 2.68, 12.3], "glowWarm", { glow: 1 }, 1, 8);
  b.rod(0.12, 0.05, [x, 2.77, 12.3], "charcoal", SATIN, undefined, 0.04, 8);
  // the lamp beside the door
  const lx = x + 0.982; b.ball(0.115, [lx, 1.424, S + 0.075], "glowWarm", { glow: 1 }, 1, 9);
  b.rod(0.07, 0.05, [lx, 1.31, S + 0.07], "brass", METAL, undefined, 0.07, 8);
  bx(b, 0.32, 0.24, 0.03, [x - 1.1, 1.5, S + 0.015], "walnut", SATIN);
  s.sign("1", 0.27, 0.19, [x - 1.1, 1.5, S + 0.042], { bg: "#fffaf0", fg: "#a4553d" });
}

/** A sloping side as a function: u along the low edge a-a2, v up to the high edge d-d2, and how far above it. */
type Side = (u: number, v: number, lift: number) => P3;
function side(a: P3, a2: P3, d: P3, d2: P3): Side {
  const A = new THREE.Vector3(...a), A2 = new THREE.Vector3(...a2), D = new THREE.Vector3(...d), D2 = new THREE.Vector3(...d2),
    n = new THREE.Vector3().subVectors(A2, A).cross(new THREE.Vector3().subVectors(D, A)).normalize();
  return (u, v, lift) => { const p = A.clone().lerp(D, v).lerp(A2.clone().lerp(D2, v), u).addScaledVector(n, lift); return [p.x, p.y, p.z]; };
}
/** Rows of tiles on it. */
function tiles(b: Bricks, P: Side, rows: number): void {
  for (let i = 0; i < rows; i++) {
    const v0 = i / rows, v1 = Math.min(1, (i + 1.12) / rows), c = i % 2 ? ROOF2 : ROOF, t = 0.085, f = { rough: 0.8 };
    b.face([P(0, v0, t), P(1, v0, t), P(1, v1, 0.02), P(0, v1, 0.02)], c, f); b.face([P(0, v0, 0), P(1, v0, 0), P(1, v0, t), P(0, v0, t)], c, f);
    b.face([P(0, v0, 0), P(0, v0, t), P(0, v1, 0.02), P(0, v1, 0)], c, f); b.face([P(1, v0, t), P(1, v0, 0), P(1, v1, 0), P(1, v1, 0.02)], c, f);
  }
}
/** Single tiles in other tones on the same rows. */
function tones(b: Bricks, P: Side, rows: number, n: number, seed: number, free?: (x: number, z: number) => boolean): void {
  const [ax, , az] = P(0, 0, 0), [cx, , cz] = P(1, 0, 0), long = Math.hypot(cx - ax, cz - az);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(rnd(seed + i) * rows), w = (0.4 + rnd(i) * 0.5) / long, u = 0.01 + rnd(seed + i * 2.7) * (0.98 - w),
      v0 = (row + 0.03) / rows, v1 = (row + 0.98) / rows, q = P(u, v0, 0);
    if (free && !free(q[0], q[2])) continue;
    b.face([P(u, v0, 0.092), P(u + w, v0, 0.092), P(u + w, v1, 0.036), P(u, v1, 0.036)],
      (["#d08d78", "#b0634f", "#cc8570", "#b76a55"] as const)[i % 4]!, { rough: 0.8 });
  }
}
const ridge = (b: Bricks, p: P3, q: P3) => {
  const a = new THREE.Vector3(...p), c = new THREE.Vector3(...q), l = a.distanceTo(c), m = a.clone().add(c).multiplyScalar(0.5);
  b.put(cyl(0.09, 0.09, 1, 6), new THREE.Matrix4().compose(m.setY(m.y + 0.05),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.sub(a).normalize()), new THREE.Vector3(1, l, 1)), ROOF2, { rough: 0.8 });
};
interface Top { x1: number; z1: number; x2: number; z2: number; y: number; h: number; over: number; rows: number }
/** Two sides, and at the given `ends` a wall under them; an end that runs into another roof stays plain, its ridge reaching `nose` further. Gives back
    the two sides. */
function gable(b: Bricks, o: Top, along: "x" | "z", ends: readonly number[] = [1, -1], nose = 0): [Side, Side] {
  const { x1, z1, x2, z2, y, h, over, rows } = o, x = along === "x", half = (x ? z2 - z1 : x2 - x1) / 2, k = over * (h / half),
    m = x ? (z1 + z2) / 2 : (x1 + x2) / 2, e1 = (x ? x1 : z1) - over, e2 = (x ? x2 : z2) + over, top = y + h, e3 = e2 + nose;
  /** e: along the ridge, q: across it, -1..1 from edge to edge */
  const at = (e: number, q: number, yy: number): P3 => (x ? [e, yy, m + q * (half + over)] : [m + q * (half + over), yy, e]);
  const one = side(at(x ? e1 : e2, 1, y - k), at(x ? e2 : e1, 1, y - k), at(x ? e1 : e3, 0, top), at(x ? e2 : e1, 0, top)),
    two = side(at(x ? e2 : e1, -1, y - k), at(x ? e1 : e2, -1, y - k), at(x ? e2 : e1, 0, top), at(x ? e1 : e3, 0, top));
  tiles(b, one, rows); tiles(b, two, rows); ridge(b, at(e1 - 0.03, 0, top), at(e3 + 0.03, 0, top));
  const len = Math.hypot(half + over, h + k), ang = Math.atan2(h + k, half + over);
  for (const s of ends) {
    const w = (s > 0 ? e2 - over : e1 + over) - s * 0.02, p = (q: number, yy: number): P3 => (x ? [w, yy, m + q * half] : [m + q * half, yy, w]),
      tri = [p(-1, y), p(1, y), p(0, top - 0.05)];
    b.face((s > 0) === x ? [tri[1]!, tri[0]!, tri[2]!] : tri, WALL);
    for (const q of [1, -1]) { const c = at(s > 0 ? e2 : e1, q / 2, y + (h - k) / 2); if (x) bx(b, 0.07, 0.17, len, c, TRIM, SATIN, [q * ang, 0, 0]);
      else bx(b, len, 0.17, 0.07, c, TRIM, SATIN, [0, 0, -q * ang]); }
  }
  return [one, two];
}
/** Four sides, longer along x. Gives back the one towards the street. */
function hip(b: Bricks, o: Top): Side {
  const { y, over, rows } = o, x1 = o.x1 - over, x2 = o.x2 + over, z1 = o.z1 - over, z2 = o.z2 + over, r = (z2 - z1) / 2,
    p: P3 = [x1 + r, y + o.h, z1 + r], q: P3 = [x2 - r, y + o.h, z1 + r], A: P3 = [x1, y, z2], B: P3 = [x2, y, z2], C: P3 = [x2, y, z1],
    D: P3 = [x1, y, z1], front = side(A, B, p, q);
  for (const s of [front, side(C, D, q, p), side(B, C, q, q), side(D, A, p, p)]) tiles(b, s, rows);
  for (const [u, v] of [[p, q], [A, p], [B, q], [C, q], [D, p]] as const) ridge(b, u, v);
  bx(b, x2 - x1, 0.12, 0.08, [(x1 + x2) / 2, y - 0.03, z1], TRIM, SATIN); bx(b, 0.08, 0.12, z2 - z1, [x1, y - 0.03, (z1 + z2) / 2], TRIM, SATIN);
  return front;
}

/** Roof across the main one, its wall leaning out a little over the street. */
function crossGable(b: Bricks, x: number, half: number, h: number, z1: number): void {
  const z = S + 0.4;
  gable(b, { x1: x - half, z1, x2: x + half, z2: z, y: H, h, over: 0.35, rows: 6 }, "z", [1]);
  bx(b, half * 2, 0.27, 0.45, [x, H - 0.115, z - 0.2], BEAM, SATIN);
  for (const i of [-2, -1, 1, 2]) bx(b, 0.1, 0.14, 0.24, [x + (i * half) / 2.3, H - 0.3, S + 0.12], BEAM, SATIN);
  const hi = (u: number) => h * (1 - Math.abs(u) / half);
  for (const u of [-0.62, -0.3, 0.3, 0.62]) { const v = hi(u * half) - 0.12; bx(b, 0.09, v, 0.04, [x + u * half, H + v / 2, z - 0.005], BEAM, SATIN); }
  for (const k of [-1, 1]) { const w = half * 0.31;
    bx(b, 0.08, Math.hypot(w, h * 0.3), 0.036, [x + k * half * 0.46, H + h * 0.17, z - 0.007], BEAM, SATIN, [0, 0, k * Math.atan2(w, h * 0.3)]); }
}
function dormer(b: Bricks, x: number, z: number, lit: number): void {
  bx(b, 1.4, 1.1, 2, [x, 3.6, z - 1], WALL);
  gable(b, { x1: x - 0.7, z1: z - 2.4, x2: x + 0.7, z2: z + 0.03, y: 4.12, h: 0.5, over: 0.17, rows: 3 }, "z", [1]);
  pane(b, { x, y: 3.5, z, w: 0.86, h: 0.56, lit });
}
/** Climbing roses: a way up the wall and along the beam. */
function roses(b: Bricks, way: readonly P3[], n: number, seed: number): void {
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * (way.length - 1), k = Math.min(way.length - 2, Math.floor(t)), f = t - k, p = way[k]!, q = way[k + 1]!,
      j = (m: number) => (rnd(seed + i * 3 + m) - 0.5) * 0.3;
    const at: P3 = [p[0] + (q[0] - p[0]) * f + j(0) * 1.1 + (i % 2 ? 0.07 : -0.07), p[1] + (q[1] - p[1]) * f + j(1), p[2] + (q[2] - p[2]) * f],
      r = 0.18 + rnd(seed + i) * 0.09;
    leafy(b, r, at, ["leaf", "#7db56a", "#8cbf6e"][i % 3] as Paint, [1.1, 0.95, 0.7]);
    for (let m = 0; m < 2; m++) dot(b, 0.055 + 0.02 * m, [at[0] + j(m + 2), at[1] + j(m + 4) + 0.05, at[2] + r * 0.66], (i + m) % 3 ? "rose" : "blush");
  }
}

/** On the roof: chimneys and windows. */
function chimneyAndSkylights(b: Bricks): void {
  b.block(1.05, 1.1, 1.05, -5, 3.9, -4.015, TRIM, SATIN, 0.03);
  b.put(new THREE.ConeGeometry(0.98, 0.72, 4), Bricks.at([-5, 5.35, -4.015], [0, PI / 4, 0]), ROOF2, { rough: 0.8 });
  b.ball(0.08, [-5, 5.74, -4.015], "brass", METAL, 1, 7);
  for (const [dx, dz, ry] of [[0, 0.525, 0], [0.525, 0, PI / 2], [-0.525, 0, -PI / 2], [0, -0.525, PI]] as const) {
    const c2 = Math.cos(ry), s2 = Math.sin(ry), g = (u: number, y: number, q: number): P3 => [-5 + dx + u * c2 + q * s2, y,
      -4.015 + dz - u * s2 + q * c2]; for (let i = 0; i < 4;
      i++) b.face([g(-0.36, 4.5 + i * 0.1, 0.012), g(0.36, 4.5 + i * 0.1, 0.012), g(0.36, 4.56 + i * 0.1, 0.012), g(-0.36, 4.56 + i * 0.1, 0.012)],
      "#c5cfc6"); }
  const tilt = Math.atan2(2, 5.265);
  for (const [x, lit] of [[-11.4, 0.2], [0.4, 0.8]] as const) { const y = H - 0.06 + 2.4 * Math.tan(tilt);
    bx(b, 1.5, 0.14, 1.05, [x, y + 0.08, 1.25 - 2.4], TRIM, SATIN, [tilt, 0, 0]);
    bx(b, 1.32, 0.03, 0.87, [x, y + 0.16, 1.25 - 2.37], "#a9cfe0", { rough: 0.12, pane: lit }, [tilt, 0, 0]); }
  // chimney
  b.block(0.95, 1.6, 0.8, 9.3, 4.2, 5.6, "#d9a58c", {}, 0.03); b.block(1.12, 0.12, 0.97, 9.3, 5.74, 5.6, TRIM, SATIN);
  for (const k of [-1, 1]) b.rod(0.13, 0.26, [9.3 + k * 0.22, 5.97, 5.6], "terracotta", {}, undefined, 0.1, 8);
  for (const [dx, y] of [[-0.2, 5.5], [0.22, 5.3], [-0.05, 5.1]] as const) b.face([[9.3 + dx - 0.13, y, 6.012], [9.3 + dx + 0.13, y, 6.012],
      [9.3 + dx + 0.13, y + 0.09, 6.012], [9.3 + dx - 0.13, y + 0.09, 6.012]], "#c78e76");
}

export const outside: Outside = (s) => {
  const { b } = s, door = s.entry.x, a = door - 0.77, c = door + 0.77, t = 0.034;
  /* walls: a thin skin just outside the real ones */
  const wall = (w: number, d: number, x: number, z: number, y0 = -0.02, y1 = H) => bx(b, w, y1 - y0, d, [x, (y0 + y1) / 2, z], WALL);
  wall(a + X, t, (a - X) / 2, S - t / 2); wall(X - c, t, (X + c) / 2, S - t / 2); wall(c - a + 0.02, t, door, S - t / 2 - 0.001, 1.94);
  wall(2 * X, t, 0, N + t / 2);
  for (const k of [-1, 1]) {
    wall(t, S - N - 0.01, k * (X - t / 2), (S + N) / 2);
    for (const z of [N, S]) bx(b, 0.26, H, 0.26, [k * (X - 0.07), H / 2 - 0.02, z + (z > 0 ? -0.07 : 0.07)], TRIM, SATIN);
    bx(b, 0.06, 0.12, S - 0.8, [k * (X + 0.005), H - 0.03, (S + 0.9) / 2], TRIM, SATIN);
    bx(b, 0.1, 0.36, S - N + 0.14, [k * (X + 0.028), 0.12, (S + N) / 2], "#dcc9ae");
  }
  bx(b, 2 * X + 0.14, 0.36, 0.1, [0, 0.12, N - 0.028], "#dcc9ae");
  bx(b, a - 0.14 + X, 0.36, 0.1, [(a - 0.14 - X) / 2, 0.12, S + 0.028], "#dcc9ae");
  bx(b, X - c - 0.14, 0.36, 0.1, [(X + c + 0.14) / 2, 0.12, S + 0.028], "#dcc9ae");
  for (const z of [S + 0.015, N - 0.015]) bx(b, 2 * X, 0.12, 0.06, [0, 2.2, z], TRIM, SATIN);

  /* roofs: the long one along the street, two behind it, two gables across, two dormers */
  const [street] = gable(b, { x1: -X, z1: 0.9, x2: X, z2: S, y: H, h: 2.75, over: 0.35, rows: 13 }, "x");
  const rear = hip(b, { x1: -X, z1: N, x2: 6.9, z2: 0.9, y: H - 0.06, h: 2, over: 0.35, rows: 12 });
  const [wingE, wingW] = gable(b, { x1: 6, z1: N, x2: X, z2: 0.6, y: H - 0.02, h: 2.1, over: 0.34, rows: 12 }, "z", [-1], 4.5);
  crossGable(b, -9.4, 3.9, 2.35, 6.9); crossGable(b, door, 3.1, 2, 7.6);
  dormer(b, -1.7, 9.8, 0.9); dormer(b, 12.6, 9.8, 0.25);
  for (const [p, q] of [[-X - 0.3, -13.7], [-5.1, 2.4], [9.3, X + 0.3]] as const) bx(b, q - p, 0.1, 0.1, [(p + q) / 2, 2.19, S + 0.36], TRIM, SATIN);
  round(b, 0.34, door, 3.62, S + 0.4, 0, 0.8);
  pane(b, { x: -9.4, y: 2.95, z: S + 0.38, w: 1.5, h: 0.82, lit: 0.85, bars: 3, box: true });
  for (const k of [-1, 1]) round(b, 0.36, k * (X - 0.02), 3.5, 6.265, (k * PI) / 2, 0.5);
  round(b, 0.36, 11.3, 3.3, N + 0.02, PI, 0.4);
  // loose tones on the big slopes, a little turret with a pointed roof, two roof lights
  tones(b, street, 13, 120, 5, (x, z) => Math.abs(x + 9.4) > 4.6 - (S - z) * 0.5 && Math.abs(x - door) > 3.8 - (S - z) * 0.5);
  tones(b, rear, 12, 60, 9); tones(b, wingE, 12, 30, 13); tones(b, wingW, 12, 26, 17, (x) => x > 8.2);
  chimneyAndSkylights(b);

  /* street side */
  frontDoor(s, door); porch(s, door);
  pane(b, { x: 0.7, y: 0.98, z: S, w: 2.2, h: 0.9, lit: 0.95, bars: 4, shut: true, box: true });
  pane(b, { x: -3.5, y: 0.92, z: S, w: 1.3, h: 0.98, lit: 0.3, cross: true, shut: true });
  pane(b, { x: -14.9, y: 0.92, z: S, w: 1.3, h: 0.98, lit: 0.5, cross: true, shut: true });
  pane(b, { x: 10.1, y: 0.92, z: S, w: 1.5, h: 0.98, lit: 0.75, cross: true, shut: true, box: true });
  pane(b, { x: 14, y: 0.92, z: S, w: 1.5, h: 0.98, lit: 0.1, cross: true, shut: true });
  // bay window under the west gable
  const bz = S + 0.29, bw = 3.6, bay = -9.4;
  b.block(bw, 0.28, 0.32, bay, 0.44, S + 0.14, TRIM, SATIN, 0.03); bx(b, bw + 0.14, 0.09, 0.38, [bay, 0.745, S + 0.17], TRIM, SATIN);
  bx(b, bw - 0.04, 1.14, 0.25, [bay, 1.34, S + 0.125], "#a9cfe0", { rough: 0.12, pane: 0.85 });
  for (let i = 0; i <= 5; i++) bx(b, i % 5 ? 0.055 : 0.11, 1.16, 0.08, [bay - bw / 2 + 0.055 + ((bw - 0.11) * i) / 5, 1.34, bz - 0.03], TRIM, SATIN);
  bx(b, bw, 0.05, 0.06, [bay, 1.56, bz - 0.032], TRIM, SATIN); bx(b, bw + 0.12, 0.1, 0.36, [bay, 1.95, S + 0.16], TRIM, SATIN);
  for (const i of [0.6, 1.9, 3.3, 4.4]) { const u = bay - bw / 2 + (bw * i) / 5;
    b.face([[u - 0.12, 0.9, S + 0.262], [u, 0.9, S + 0.262], [u + 0.22, 1.5, S + 0.262], [u + 0.1, 1.5, S + 0.262]], "#cfe6ee",
      { rough: 0.12, pane: 0.85 }); }
  roses(b, [[3.35, 0.15, S + 0.1], [3.2, 0.9, S + 0.1], [3.4, 1.7, S + 0.12], [3.9, 2.1, S + 0.2], [4.6, 2.2, S + 0.6]], 17, 3);
  roses(b, [[-13.6, 0.15, S + 0.1], [-13.5, 1.1, S + 0.1], [-13.1, 1.95, S + 0.16]], 9, 40);

  /* the other sides */
  const west = -PI / 2, east = PI / 2;
  pane(b, { x: -X, y: 0.98, z: 1.4, w: 1.1, h: 0.86, ry: west, lit: 0.6, shut: true });
  pane(b, { x: -X, y: 1.14, z: 7.4, w: 1.5, h: 0.72, ry: west, lit: 0.3 });
  pane(b, { x: -X, y: 0.95, z: -4.8, w: 1.6, h: 0.95, ry: west, lit: 0.7, shut: true });
  pane(b, { x: X, y: 0.98, z: 3.35, w: 1.7, h: 0.95, ry: east, lit: 0.7, shut: true });
  pane(b, { x: X, y: 1.14, z: 8.6, w: 1.3, h: 0.72, ry: east, lit: 0.2 });
  pane(b, { x: X, y: 0.95, z: -4.8, w: 1.6, h: 0.95, ry: east, lit: 0.4, shut: true });
  pane(b, { x: 10.65, y: 1, z: N, w: 2, h: 0.92, ry: PI, lit: 0.5, bars: 3, shut: true });
  for (const [x, w, n, lit] of [[-6.6, 2.4, 2, 0.6], [3, 3, 2, 0.9], [-12.4, 4.2, 4, 0.5], [-1.9, 3.6, 4, 0.8]] as const) pane(b,
    { x, y: 0.1, z: N, w, h: 1.9, ry: PI, lit, bars: n });
  b.rod(0.045, 2.2, [6.6, 1.1, N - 0.06], TRIM, SATIN, undefined, 0.045, 6); b.block(0.8, 0.62, 0.3, 14.6, 0.35, N - 0.17, "#e6e4de", SATIN, 0.04);
  b.put(new THREE.CircleGeometry(0.22, 10), Bricks.at([14.5, 0.66, N - 0.326], [0, PI, 0]), "#9aa0a4");
  // light pergola over the end of the balcony
  for (const x of [-0.4, 5.85]) bx(b, 0.12, 2.4, 0.12, [x, 1.2, -12.05], TRIM, SATIN);
  bx(b, 6.6, 0.13, 0.1, [2.72, 2.42, -12.05], TRIM, SATIN);
  for (let i = 0; i < 9; i++) bx(b, 0.07, 0.11, 3.2, [-0.3 + i * 0.76, 2.52, -10.75], BEAM, SATIN);

  s.light(door, 12.6, 1.9); s.light(0.7, 12.5, 1.7); s.light(-9.4, 12.6, 2);
};
