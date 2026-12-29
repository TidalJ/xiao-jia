import * as THREE from "three";
import { cyl, lathe, sph, torus } from "../../parts/shared/kit";
import { awning, board, hip, METAL, SATIN } from "../kit";
import { Bricks, type Finish, type Paint } from "../mesh";
import type { Outside, Site } from "../types";

/* The boutique: blush walls, a steep rose roof with two dormers, dressed dolls behind the glass.
   The first half holds a few builders that jewelry, estate and pool use as well. */

export type P3 = readonly [number, number, number];
export type P2 = readonly [number, number];
const PI = Math.PI;

/** Points on an ellipse, counter-clockwise from angle a0 to a1. */
export const arc = (x: number, y: number, rx: number, ry: number, n: number, a0 = 0, a1 = PI): P2[] => Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });
/** An upright plate: outline counter-clockwise seen from the street, without dents. */
export function plate(b: Bricks, pts: readonly P2[], z0: number, z1: number, c: Paint, f: Finish = {}): void {
  b.face(pts.map(([x, y]): P3 => [x, y, z1]), c, f); b.face([...pts].reverse().map(([x, y]): P3 => [x, y, z0]), c, f);
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!; b.face([[p[0], p[1], z1], [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1]], c, f); });
}
/** A bent beam along an ellipse around (x, y): `t` thick towards the outside, from z0 to z1; `back` = its north side is seen. */
export function bow(b: Bricks, x: number, y: number, rx: number, ry: number, z0: number, z1: number, t: number, n: number, c: Paint, f: Finish = SATIN,
  a0 = 0, a1 = PI, back = true): void {
  const q = arc(x, y, rx, ry, n, a0, a1), Q = arc(x, y, rx + t, ry + t, n, a0, a1);
  for (let i = 0; i < n; i++) {
    const [a, d, A, D] = [q[i]!, q[i + 1]!, Q[i]!, Q[i + 1]!];
    b.face([[a[0], a[1], z1], [A[0], A[1], z1], [D[0], D[1], z1], [d[0], d[1], z1]], c, f);
    if (back) b.face([[d[0], d[1], z0], [D[0], D[1], z0], [A[0], A[1], z0], [a[0], a[1], z0]], c, f);
    b.face([[A[0], A[1], z1], [A[0], A[1], z0], [D[0], D[1], z0], [D[0], D[1], z1]], c, f);
    b.face([[d[0], d[1], z1], [d[0], d[1], z0], [a[0], a[1], z0], [a[0], a[1], z1]], c, f);
  }
}
const plain = new THREE.BoxGeometry(1, 1, 1);
/** Box with sharp edges for everything thin or far away, 12 triangles; `at` is its middle. */
export const bar = (b: Bricks, w: number, h: number, d: number, at: P3, c: Paint, f: Finish = {}, rot?: P3) => b.put(plain,
  Bricks.at(at, rot, [w, h, d]), c, f);
/** The same standing on the height y. */
export const post = (b: Bricks, w: number, h: number, d: number, x: number, y: number, z: number, c: Paint, f: Finish = {}) => bar(b, w, h, d,
  [x, y + h / 2, z], c, f);
/** Small ball. */
export const bead = (b: Bricks, r: number, at: P3, c: Paint, f: Finish = {}, scale: P3 | number = 1, seg = 7) => b.put(sph(r, seg, seg - 2),
  Bricks.at(at, [0, 0, 0], scale), c, f);
/** Little row of flowers, w wide. */
export function flowers(b: Bricks, x: number, y: number, z: number, w: number, n = 5): void {
  bead(b, 1, [x, y, z], "leafDark", {}, [w * 0.54, 0.12, 0.13], 8);
  for (let i = 0; i < n; i++) bead(b, 0.055, [x - w * 0.42 + (w * 0.84 * i) / (n - 1), y + 0.09, z + (i % 2 ? 0.075 : 0.02)],
    (["blush", "butter", "porcelain", "rose", "lilac"] as const)[i % 5]!, {}, 1, 5);
}
export interface Pane { x: number; /** lower edge */ y: number; z: number; w: number; h: number; ry?: number; frame?: Paint; glass?: Paint;
  lit?: number; sill?: Paint; shutters?: Paint; box?: boolean }
/** Window on a wall, light version. */
export function pane(b: Bricks, o: Pane): void {
  const { x, y, z, w, h, ry = 0, frame = "porcelain", glass = "#a9cfe0", lit = 0.6, sill = frame } = o, c = Math.cos(ry), s = Math.sin(ry),
    at = (u: number, v: number, q: number): P3 => [x + u * c + q * s, y + v, z - u * s + q * c], R: P3 = [0, ry, 0],
    g: Finish = { rough: 0.12, pane: lit }, k = Math.min(w, h) * 0.5;
  b.face([at(-w / 2, 0, 0.02), at(w / 2, 0, 0.02), at(w / 2, h, 0.02), at(-w / 2, h, 0.02)], glass, g);
  b.face([at(-k * 0.62, h * 0.24, 0.03), at(-k * 0.3, h * 0.24, 0.03), at(k * 0.36, h * 0.8, 0.03), at(k * 0.04, h * 0.8, 0.03)], "#cfe6ee", g);
  for (const q of [-1, 1]) bar(b, 0.08, h + 0.08, 0.09, at((q * w) / 2, h / 2, 0.045), frame, SATIN, R);
  bar(b, w, 0.08, 0.08, at(0, h, 0.04), frame, SATIN, R); bar(b, 0.045, h, 0.06, at(0, h / 2, 0.03), frame, SATIN, R);
  bar(b, w + 0.22, 0.09, 0.2, at(0, -0.03, 0.1), sill, SATIN, R);
  if (o.shutters) for (const q of [-1, 1]) { bar(b, 0.32, h + 0.06, 0.05, at(q * (w / 2 + 0.22), h / 2, 0.03), o.shutters, SATIN, R);
    for (const v of [0.28, 0.72]) bar(b, 0.2, h * 0.32, 0.02, at(q * (w / 2 + 0.22), h * v, 0.06), "#79a592", SATIN, R); }
  if (o.box) { bar(b, w * 0.94, 0.17, 0.2, at(0, -0.12, 0.17), "terracotta", {}, R); flowers(b, x, y + 0.01, z + 0.18, w * 0.9, w > 1 ? 5 : 3); }
}
/** Pot with a clipped ball, a cone or flowers next to a door. */
export function pot(b: Bricks, x: number, z: number, o: { w?: number; kind?: "ball" | "cone" | "flowers"; pot?: Paint } = {}): void {
  const { w = 0.46, kind = "ball", pot: c = "terracotta" } = o;
  post(b, w, 0.34, 0.42, x, 0, z, c); post(b, w + 0.06, 0.07, 0.46, x, 0.31, z, c, SATIN);
  if (kind === "flowers") return flowers(b, x, 0.42, z, w);
  if (kind === "cone") { for (let i = 0; i < 3; i++) b.rod(0.28 - i * 0.07, 0.42, [x, 0.6 + i * 0.3, z], i % 2 ? "leaf" : "leafDark", {}, undefined,
      0.13 - i * 0.05, 9); return; }
  b.rod(0.025, 0.34, [x, 0.54, z], "honey", {}, undefined, 0.025, 5); bead(b, 0.28, [x, 0.92, z], "leaf", {}, 1, 10);
}
/** Two glass leaves that turn inwards, in a frame; (x, z) middle on the wall's front. */
export function doors(s: Site, o: { x: number; z: number; w: number; h: number; color: Paint; frame: Paint; glass?: Paint; solid?: number }): void {
  const { b } = s, { x, z, w, h, color, frame, glass = "#b9d9e4", solid = 0.25 } = o, half = w / 2, zz = z - 0.14;
  for (const k of [-1, 1]) post(b, 0.14, h + 0.14, 0.3, x + k * (half + 0.07), 0, z - 0.09, frame, SATIN);
  post(b, w, 0.14, 0.29, x, h, z - 0.09, frame, SATIN);
  for (const k of [-1, 1]) {
    s.hinge(x + k * half, zz, -k * 1.45);
    const cx = x + (k * half) / 2, lw = half - 0.02;
    for (const q of [-1, 1]) post(b, 0.09, h - 0.03, 0.06, cx + q * (lw / 2 - 0.045), 0.015, zz, color, SATIN);
    post(b, lw - 0.18, h * solid, 0.05, cx, 0.02, zz, color, SATIN); post(b, lw - 0.18, 0.1, 0.05, cx, h - 0.12, zz, color, SATIN);
    post(b, lw - 0.18, h * (1 - solid) - 0.13, 0.02, cx, h * solid + 0.015, zz, glass, { rough: 0.12, pane: 0.85 });
    stick(b, [cx - k * (lw / 2 - 0.05), h * 0.34, zz + 0.08], [cx - k * (lw / 2 - 0.05), h * 0.58, zz + 0.08], 0.022, "brass", METAL, 6);
    s.done();
  }
}
/** Lamp on the wall, lit in the evening. */
export function lamp(s: Site, x: number, y: number, z: number, c: Paint = "charcoal"): void {
  bar(s.b, 0.12, 0.2, 0.05, [x, y, z + 0.025], c, SATIN); bar(s.b, 0.03, 0.03, 0.2, [x, y + 0.07, z + 0.12], c, SATIN);
  bead(s.b, 0.085, [x, y - 0.02, z + 0.2], "glowWarm", { glow: 1 }, 1, 8); s.b.rod(0.13, 0.08, [x, y + 0.06, z + 0.2], c, SATIN, undefined, 0.03, 9);
  s.light(x, z + 0.4, 1.5);
}
/** Round stick from p to q. */
export function stick(b: Bricks, p: P3, q: P3, r: number, c: Paint, f: Finish = SATIN, seg = 7): void {
  const a = new THREE.Vector3(...p), d = new THREE.Vector3(...q), l = a.distanceTo(d);
  b.put(cyl(r, r, 1, seg, true), new THREE.Matrix4().compose(a.clone().add(d).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.sub(a).normalize()), new THREE.Vector3(1, l, 1)), c, f);
}
/** Back and side walls. */
export function threeWalls(b: Bricks, x1: number, z1: number, x2: number, z2: number, h: number, c: Paint, t = 0.2): void {
  post(b, x2 - x1, h, t, (x1 + x2) / 2, 0, z1 + t / 2, c);
  for (const x of [x1 + t / 2, x2 - t / 2]) post(b, t, h, z2 - z1 - 0.03, x, 0, (z1 + z2) / 2, c);
}
export interface Hole { x1: number; x2: number; y1: number; y2: number; deep: number; back: Paint; floor?: Paint; lit?: number }
export const doorHole = (x: number, w: number, h: number): Hole => ({ x1: x - w / 2, x2: x + w / 2, y1: 0.004, y2: h, deep: 1.25, back: "#e9cfa6",
    floor: "sand", lit: 0.8 });
/** Front wall at z with the door and the display windows cut into it, holes from left to right. */
export function openFront(b: Bricks, x1: number, x2: number, z: number, h: number, c: Paint, holes: readonly Hole[]): void {
  const q = (a: number, d: number, y: number, t: number) => { if (d - a > 0.01 && t - y > 0.01) b.face([[a, y, z], [d, y, z], [d, t, z], [a, t, z]], c); };
  let at = x1;
  for (const o of holes) {
    const { x1: a, x2: d, y1: y, y2: t } = o, k = z - o.deep;
    q(at, a, 0, h); q(a, d, 0, y); q(a, d, t, h); at = d;
    b.face([[a, y, k], [d, y, k], [d, t, k], [a, t, k]], o.back, { pane: o.lit ?? 0.9 });
    b.face([[a, y, z], [a, y, k], [a, t, k], [a, t, z]], c); b.face([[d, y, k], [d, y, z], [d, t, z], [d, t, k]], c);
    b.face([[a, t, k], [d, t, k], [d, t, z], [a, t, z]], c); b.floor(a, k, d, z, y, o.floor ?? "cream");
  }
  q(at, x2, 0, h);
}
/** Frame, sill and two slanted glints: what makes a hole a shop window. */
export function shopFrame(b: Bricks, o: Hole, z: number, c: Paint, bars = 1, sill: Paint = c): void {
  const { x1, x2, y1, y2 } = o, w = x2 - x1, cx = (x1 + x2) / 2, h = y2 - y1, cy = (y1 + y2) / 2;
  for (const x of [x1, x2]) bar(b, 0.1, h + 0.1, 0.12, [x, cy, z + 0.03], c, SATIN);
  bar(b, w + 0.1, 0.1, 0.12, [cx, y2, z + 0.03], c, SATIN); bar(b, w + 0.24, 0.1, 0.24, [cx, y1 - 0.03, z + 0.08], sill, SATIN);
  for (let i = 1; i <= bars; i++) bar(b, 0.05, h, 0.06, [x1 + (w * i) / (bars + 1), cy, z], c, SATIN);
  for (const [u, s] of [[0.03, 0.09], [0.075, 0.035]] as const) { const a = x1 + w * u + 0.06, t = y1 + h * 0.5;
    b.face([[a, t, z - 0.02], [a + s, t, z - 0.02], [a + s + h * 0.3, y2 - 0.08, z - 0.02], [a + h * 0.3, y2 - 0.08, z - 0.02]], "#f4fafc",
      { rough: 0.2, pane: 0.9 }); }
}
/** Back door, rain pipe and air box on the north wall at z. */
export function behind(b: Bricks, z: number, h: number, door: number, pipe: number, air: number, c: Paint): void {
  bar(b, 1.12, 2.02, 0.06, [door, 1.01, z - 0.02], "porcelain", SATIN); bar(b, 0.92, 1.88, 0.06, [door, 0.96, z - 0.05], c, SATIN);
  bar(b, 0.5, 0.45, 0.03, [door, 1.45, z - 0.08], "#a9cfe0", { rough: 0.12, pane: 0.3 });
  bar(b, 0.05, 0.16, 0.05, [door + 0.36, 0.95, z - 0.1], "brass", METAL);
  post(b, 1.2, 0.09, 0.4, door, -0.03, z - 0.2, "stone"); bar(b, 1.3, 0.07, 0.5, [door, 2.16, z - 0.22], c, SATIN, [-0.18, 0, 0]);
  stick(b, [pipe, 0, z - 0.08], [pipe, h, z - 0.08], 0.05, "steel"); for (const y of [0.5, h - 0.6]) bar(b, 0.16, 0.05, 0.12, [pipe, y, z - 0.06], "steel");
  bar(b, 0.95, 0.62, 0.34, [air, 1.75, z - 0.2], "#eef0ee"); b.put(torus(0.2, 0.025, 4, 12), Bricks.at([air - 0.13, 1.75, z - 0.375]), "stone");
  b.face(arc(air - 0.13, 1.75, -0.19, 0.19, 10, 0, PI * 1.8).map(([p, q]): P3 => [p, q, z - 0.376]), "charcoal");
}
/** One slope of tiles between the low edge a-a2 and the high edge d-d2. */
function tiles(b: Bricks, a: P3, a2: P3, d: P3, d2: P3, rows: number, c1: Paint, c2: Paint): void {
  const [A, A2, D, D2] = [a, a2, d, d2].map((p) => new THREE.Vector3(...p)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  const n = A2.clone().sub(A).cross(D.clone().sub(A)).normalize(), P = (u: number, v: number, l: number): P3 => {
    const p = A.clone().lerp(D, v).lerp(A2.clone().lerp(D2, v), u).addScaledVector(n, l); return [p.x, p.y, p.z]; };
  for (let i = 0; i < rows; i++) {
    const v = i / rows, w = Math.min(1, (i + 1.12) / rows), c = i % 2 ? c2 : c1;
    b.face([P(0, v, 0.08), P(1, v, 0.08), P(1, w, 0.02), P(0, w, 0.02)], c, { rough: 0.8 });
    b.face([P(0, v, 0), P(1, v, 0), P(1, v, 0.08), P(0, v, 0.08)], c, { rough: 0.8 });
  }
}

/** A doll without a face: a dress, or trousers and a jacket. */
function doll(b: Bricks, x: number, y: number, z: number, o: { top: Paint; skirt?: Paint; legs?: Paint; hat?: Paint; head?: boolean }): void {
  const skin: Paint = "#f1dcc8", put = (pts: [number, number][], seg: number, c: Paint, deep = 1) => b.put(lathe(pts, seg),
    Bricks.at([x, y, z], [0, 0, 0], [1, 1, deep]), c);
  put([[0.18, 0], [0.16, 0.03], [0.01, 0.035]], 9, "brass");
  if (o.legs) { for (const k of [-1, 1]) { b.put(cyl(0.07, 0.085, 0.6, 7, true), Bricks.at([x + k * 0.085, y + 0.33, z]), o.legs);
      stick(b, [x + k * 0.26, y + 0.6, z + 0.02], [x + k * 0.19, y + 0.99, z], 0.05, o.top, {}, 6);
      } put([[0.19, 0.56], [0.17, 0.72], [0.2, 0.95], [0.05, 1.08]], 9, o.top, 0.75); bar(b, 0.05, 0.3, 0.02, [x, y + 0.86, z + 0.145], "porcelain"); }
  else { stick(b, [x, y, z], [x, y + 0.3, z], 0.02, "brass", SATIN, 5);
    put([[0.37, 0.2], [0.33, 0.32], [0.19, 0.54], [0.11, 0.69]], 11, o.skirt ?? o.top); put([[0.125, 0.67], [0.165, 0.94], [0.05, 1.07]], 9, o.top, 0.8); }
  stick(b, [x, y + 1.05, z], [x, y + 1.18, z], 0.035, skin, {}, 5);
  if (o.head === false) bead(b, 0.045, [x, y + 1.19, z], "brass", METAL, 1, 6); else bead(b, 0.115, [x, y + 1.25, z], skin, {}, [0.9, 1.1, 0.9], 8);
  if (o.hat) b.put(lathe([[0.2, 0], [0.12, 0.03], [0.1, 0.11], [0.01, 0.13]], 10), Bricks.at([x, y + 1.3, z], [0.12, 0, 0.08]), o.hat);
}
const bag = (b: Bricks, x: number, y: number, z: number, c: Paint) => { post(b, 0.3, 0.22, 0.13, x, y, z, c, SATIN);
  b.put(torus(0.08, 0.016, 3, 6, PI), Bricks.at([x, y + 0.21, z]), "brass"); };

const WALL: Paint = "#f4d0ce", TRIM: Paint = "#fff3e6", ROSE: Paint = "#cf7a84", ROSE2: Paint = "#db8f97";
export const outside: Outside = (s: Site) => {
  const { b, entry: e } = s, X = 6.5, Z = 4.6, H = 2.9, h = 2;
  /* walls and what one sees through the glass */
  const left: Hole = { x1: -5.75, x2: -2.15, y1: 0.42, y2: 2.18, deep: 0.85, back: "#fbe6d8", floor: "#f7e7d5" }, right: Hole = { ...left, x1: 2.15, x2: 5.75 };
  threeWalls(b, -X, -Z, X, Z, H, WALL); openFront(b, -X, X, Z, H, WALL, [left, doorHole(e.x, e.w, h), right]);
  shopFrame(b, left, Z, TRIM, 1); shopFrame(b, right, Z, TRIM, 1);
  doll(b, -5.0, 0.42, 4.15, { top: "#f0b8c0", skirt: "#e58f9f", hat: "#fff3e6" }); doll(b, -4.3, 0.42, 4.05, { top: "#5f83a6", legs: "#efe3d0" });
  doll(b, -3.2, 0.42, 4.15, { top: "#f3d48a", skirt: "#f3d48a" }); bag(b, -2.55, 0.42, 4.3, "#c8694a");
  doll(b, 3.1, 0.42, 4.1, { top: "#d8415f", skirt: "#d8415f", head: false });
  b.put(lathe([[0.47, 0.18], [0.42, 0.3], [0.3, 0.45]], 12), Bricks.at([3.1, 0.42, 4.1]), "#e4607a");
  doll(b, 4.45, 0.42, 4.1, { top: "#9db59a", skirt: "#fbf3e6", hat: "#c08a55" }); doll(b, 5.2, 0.42, 4.15, { top: "#fbf3e6", legs: "#4a4e6e" });
  bag(b, 3.78, 0.42, 4.35, "#b9a8d0"); bag(b, 2.5, 0.42, 4.3, "#fff3e6");
  /* plinth, corners, band under the roof */
  for (const [a, d] of [[-X - 0.05, -1.25], [1.25, X + 0.05]] as const) post(b, d - a, 0.3, 0.1, (a + d) / 2, 0, Z + 0.01, ROSE2, SATIN);
  for (const k of [-1, 1]) { post(b, 0.1, 0.3, 2 * Z, k * (X + 0.01), 0, 0, ROSE2, SATIN);
    post(b, 0.34, H - 0.3, 0.12, k * (X - 0.14), 0.3, Z + 0.02, TRIM, SATIN); post(b, 0.22, H - 0.3, 0.1, k * 1.72, 0.3, Z + 0.02, TRIM, SATIN); }
  post(b, 2 * X + 0.42, 0.16, 2 * Z + 0.42, 0, H - 0.06, 0, TRIM, SATIN);
  /* steep roof below, a low one on top */
  const y = H + 0.1, y2 = 4.32, o: P2 = [X + 0.12, Z + 0.12], i: P2 = [X - 0.85, Z - 0.85];
  const low = ([kx, kz]: P2): P3 => [kx * o[0], y, kz * o[1]], up = ([kx, kz]: P2): P3 => [kx * i[0], y2, kz * i[1]];
  for (const [p, q] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]] as const) {
    tiles(b, low(p), low(q), up(p), up(q), 6, ROSE, ROSE2); stick(b, low(p), up(p), 0.085, TRIM); }
  hip(b, { x1: -i[0], z1: -i[1], x2: i[0], z2: i[1], y: y2 + 0.06, h: 0.62, over: 0.1, color: ROSE2, color2: "#e4a0a6", trim: TRIM, rows: 5 });
  /* dormers with a round top */
  for (const [x, k] of [[-4.3, 1], [4.3, 1], [0, -1]] as const) {
    const z = k * 4.42, w = 0.62;
    plate(b, [[x - w, y], [x + w, y], ...arc(x, 3.75, w, 0.5, 8)], Math.min(z, z - k * 1.1), Math.max(z, z - k * 1.1), TRIM);
    bow(b, x, 3.75, w, 0.5, Math.min(z + k * 0.12, z - k * 1.3), Math.max(z + k * 0.12, z - k * 1.3), 0.09, 8, ROSE);
    pane(b, { x, y: 3.16, z: z + k * 0.01, w: 0.72, h: 0.72, ry: k > 0 ? 0 : PI, frame: TRIM, lit: x > 0 ? 0.85 : 0.35, sill: ROSE2, box: k > 0 });
  }
  /* the raised middle with the name and a coat hanger */
  const top = arc(0, 3.82, 2.25, 0.46, 12);
  plate(b, [[-2.25, H - 0.02], [2.25, H - 0.02], ...top], 3.75, Z + 0.1, WALL); bow(b, 0, 3.82, 2.25, 0.46, 3.7, Z + 0.17, 0.09, 12, TRIM);
  for (const k of [-1, 1]) { post(b, 0.2, 0.95, 0.16, k * 2.2, H, Z + 0.09, TRIM, SATIN); bead(b, 0.13, [k * 2.22, 4.0, Z + 0.02], ROSE, SATIN, 1); }
  board(s, "衣服店", { x: 0, y: 3.5, z: Z + 0.1, w: 3.4, h: 0.76, bg: "#fff8f1", fg: "#b04c63", line: "#e7a9ae", frame: ROSE });
  const hz = Z - 0.1, hy = 4.42;
  stick(b, [-0.8, hy, hz], [0.8, hy, hz], 0.05, "honey"); for (const k of [-1, 1]) {
    stick(b, [k * 0.8, hy, hz], [0, hy + 0.36, hz], 0.065, "honey"); bead(b, 0.07, [k * 0.8, hy, hz], "honey", SATIN, 1); }
  stick(b, [0, hy + 0.34, hz], [0, hy + 0.48, hz], 0.03, "brass");
  b.put(torus(0.1, 0.03, 6, 12, PI * 1.35), Bricks.at([0, hy + 0.57, hz], [0, 0, -PI * 0.42]), "brass", { rough: 0.35, metal: 0.6 });
  /* cloth, door, small things in front */
  for (const k of [-1, 1]) awning(b, { x: k * 3.95, y: 2.76, z: Z + 0.01, w: 4, out: 0.46, drop: 0.2, c1: "#e58f9a", c2: "#fff6ee" });
  awning(b, { x: e.x, y: 2.8, z: Z + 0.09, w: 3, out: 0.8, drop: 0.34, c1: "#fff6ee", c2: "#e58f9a", stripes: 9 });
  doors(s, { x: e.x, z: Z, w: e.w, h, color: ROSE, frame: TRIM, solid: 0.25 });
  for (const k of [-1, 1]) { pot(b, k * 1.76, Z + 0.26, { w: 0.44, kind: "ball", pot: TRIM }); s.solid(k * 1.76, Z + 0.26, 0.5, 0.48);
    lamp(s, k * 1.72, 1.9, Z + 0.07, "brass"); }
  s.light(0, Z + 0.7, 1.8);
  /* sides and back */
  for (const k of [-1, 1]) for (const z of [-2.2, 1.6]) pane(b, { x: k * X, y: 0.95, z, w: 1.4, h: 1.1, ry: (k * PI) / 2, frame: TRIM,
      lit: z > 0 ? 0.7 : 0.2, sill: TRIM });
  behind(b, -Z, H, 3.4, 6.1, 0.2, ROSE); pane(b, { x: -3.2, y: 1, z: -Z, w: 1.9, h: 0.95, ry: PI, frame: TRIM, lit: 0.5 });
};
