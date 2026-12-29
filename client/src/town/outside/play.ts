import * as THREE from "three";
import { METAL, rnd, SATIN } from "../kit";
import { Bricks, type Paint } from "../mesh";
import type { Outside, Site } from "../types";
import { bx, dot, FLOWERS, leafy } from "./home";

/* The park from the street: gate, hedges, trees, the path and what one plays with, each with a few triangles. */

type P3 = readonly [number, number, number];
const PI = Math.PI, GRASS = -0.16;
const GREEN: readonly Paint[] = ["#7db56a", "#8cbf6e", "#74ad68", "#6aa562"], PINE = new THREE.Color("#2f6048"), ROSE = new THREE.Color("#c86f82");

/** Way of even width through the points; y runs from `y0` at the first to `y1`. Rim, top and the edge down to the grass. */
function way(b: Bricks, pts: readonly (readonly [number, number])[], width: number, y0: number, y1: number, n: number): (t: number, side: number,
  lift: number) => P3 {
  const line = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const P = (t: number, side: number, lift: number): P3 => { const p = line.getPointAt(t), d = line.getTangentAt(t);
    return [p.x - d.z * side, y0 + (y1 - y0) * Math.min(1, t * 2.6) + lift, p.z + d.x * side]; };
  const w = width / 2;
  for (let i = 0; i < n; i++) {
    const u = i / n, v = (i + 1) / n, quad = (s1: number, s2: number, l: number,
      c: Paint) => b.face([P(u, s2, l), P(v, s2, l), P(v, s1, l), P(u, s1, l)], c, { rough: 0.95 });
    quad(-w + 0.1, w - 0.1, 0, "#e6cfa6"); quad(-w, -w + 0.1, 0.012, "linen"); quad(w - 0.1, w, 0.012, "linen");
    for (const s of [-1, 1]) { const a = P(u, s * w, 0.012), c = P(v, s * w, 0.012),
      e: P3[] = [[a[0], GRASS - 0.02, a[2]], [c[0], GRASS - 0.02, c[2]], c, a]; b.face(s > 0 ? e : e.reverse(), "linen"); }
  }
  return P;
}
/** Flat round-cornered field on the grass with a light rim. */
function pad(b: Bricks, x: number, z: number, w: number, d: number, r: number, y: number, colour: Paint): void {
  const ring = (m: number, yy: number): P3[] => ([[1, 1, 0], [1, -1, 1], [-1, -1, 2],
      [-1, 1, 3]] as const).flatMap(([sx, sz, q]) => Array.from({ length: 4 }, (_, i): P3 => {
        const a = ((1 - q - i / 3) * PI) / 2; return [x + sx * (w / 2 - r) + Math.cos(a) * (r - m), yy, z + sz * (d / 2 - r) + Math.sin(a) * (r - m)]; }));
  b.face(ring(0, y - 0.015), "cream", { rough: 0.95 }); b.face(ring(0.14, y), colour, { rough: 0.95 });
}
const trunk = (b: Bricks, x: number, z: number, h: number, r: number) => b.rod(r, h, [x, GRASS + h / 2 - 0.03, z], "walnut", {}, undefined, r * 0.62, 6);
export function tree(b: Bricks, x: number, z: number, s: number, kind: "round" | "tall" | "blossom", n: number): void {
  const c = (i: number): Paint => (kind === "blossom" ? (["#f1b9c0", "#f6cdd0", "#eaa6b2"] as const)[(i + n) % 3]! : kind === "tall" ? (["#4f8a66",
        "#5a9670"] as const)[(i + n) % 2]! : GREEN[(i + n) % 4]!), deep = kind === "blossom" ? ROSE : kind === "tall" ? PINE : undefined;
  const put = (i: number, dx: number, y: number, dz: number, r: number, sy = 0.92) => leafy(b, r * s, [x + dx * s, GRASS + y * s, z + dz * s], c(i),
    [1, sy, 1], true, deep);
  if (kind === "tall") { trunk(b, x, z, 0.6 * s, 0.13 * s); put(0, 0, 0.85, 0, 0.56, 1.05); put(1, 0.04, 1.45, 0.02, 0.5, 1.1);
    put(2, -0.03, 2.05, 0, 0.4, 1.15); put(3, 0, 2.55, 0, 0.26, 1.35); return; }
  trunk(b, x, z, 1.5 * s, 0.17 * s);
  put(0, 0, 1.95, 0, 0.82); put(1, 0.6, 1.62, 0.22, 0.52); put(2, -0.58, 1.68, 0.18, 0.55); put(3, 0.05, 1.6, 0.55, 0.5); put(4, 0.12, 2.5, -0.1, 0.52);
}
export function bed(b: Bricks, x: number, z: number, w: number, d: number, seed: number): void {
  pad(b, x, z, w, d, d * 0.46, GRASS + 0.09, "soil");
  const n = Math.round(w / 0.36);
  for (let i = 0; i < n; i++) { const u = x - w / 2 + 0.25 + ((w - 0.5) * i) / (n - 1), v = z + (i % 2 ? 0.14 : -0.14);
    leafy(b, 0.17, [u, GRASS + 0.18, v], GREEN[(i + seed) % 4]!); for (let k = 0; k < 2;
      k++) dot(b, 0.075, [u - 0.06 + k * 0.13, GRASS + 0.33 + (k ? 0.04 : 0), v + 0.05], FLOWERS[(seed + (i >> 1)) % 6]!); }
}
export function bench(b: Bricks, x: number, z: number): void {
  const y = GRASS;
  for (let i = 0; i < 3; i++) bx(b, 1.35, 0.04, 0.12, [x, y + 0.42, z + i * 0.14], "honey", SATIN);
  for (let i = 0; i < 3; i++) bx(b, 1.35, 0.11, 0.035, [x, y + 0.54 + i * 0.14, z - 0.12 - i * 0.02], "honey", SATIN, [-0.15, 0, 0]);
  for (const k of [-1, 1]) { bx(b, 0.05, 0.4, 0.34, [x + k * 0.58, y + 0.2, z + 0.12], "walnut", SATIN);
    bx(b, 0.05, 0.5, 0.05, [x + k * 0.58, y + 0.64, z - 0.17], "walnut", SATIN); }
}
/** Two striped slopes, ridge along x. */
function tent(b: Bricks, x: number, z: number, w: number, d: number, y: number, h: number, c1: Paint, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = x - w / 2 + (w * i) / n, c = a + w / n, col = i % 2 ? "porcelain" : c1;
    b.face([[a, y, z + d / 2], [c, y, z + d / 2], [c, y + h, z], [a, y + h, z]], col);
    b.face([[c, y, z - d / 2], [a, y, z - d / 2], [a, y + h, z], [c, y + h, z]], col);
    b.face([[a, y - 0.13, z + d / 2 + 0.005], [c, y - 0.13, z + d / 2 + 0.005], [c, y, z + d / 2 + 0.005], [a, y, z + d / 2 + 0.005]], col);
  }
}

/** Tents, slide, seesaw and benches. */
function playThings(b: Bricks, G: number): void {

  /* swing, slide, seesaw, snack cart: their striped roofs are what one sees */
  tent(b, 5.7, -1.15, 3.6, 1.5, G + 2.35, 0.42, "apricot", 7);
  for (const k of [-1, 1]) { for (const q of [-1, 1]) bx(b, 0.1, 2.5, 0.1, [5.7 + k * 1.6, G + 1.2, -1.15 + q * 0.42], "honey", SATIN,
      [-q * 0.14, 0, 0]); bx(b, 0.62, 0.06, 0.34, [5.7 + k * 0.62, G + 0.5, -1.15], "oak", SATIN);
    for (const q of [-1, 1]) bx(b, 0.025, 1.85, 0.025, [5.7 + k * 0.62 + q * 0.28, G + 1.45, -1.15], "linen"); }
  bx(b, 3.3, 0.1, 0.1, [5.7, G + 2.4, -1.15], "honey", SATIN);
  tent(b, -6.4, 2.6, 1.4, 1.4, G + 2.05, 0.6, "apricot", 5); bx(b, 1.15, 0.1, 1.15, [-6.4, G + 1.05, 2.6], "oak", SATIN);
  for (const k of [-1, 1]) { for (const q of [-1, 1]) bx(b, 0.1, 2.1, 0.1, [-6.4 + k * 0.54, G + 1.05, 2.6 + q * 0.54], "honey", SATIN);
    bx(b, 2.5, 0.16, 0.06, [-4.72, G + 0.68, 2.6 + k * 0.32], "#8fbfd2", SATIN, [0, 0, -0.38]); }
  bx(b, 2.5, 0.05, 0.62, [-4.72, G + 0.62, 2.6], "sky", SATIN, [0, 0, -0.38]);
  bx(b, 2.7, 0.1, 0.24, [4.95, G + 0.5, 4.2], "apricot", SATIN, [0, 0, 0.12]); b.rod(0.24, 0.46, [4.95, G + 0.23, 4.2], "honey", SATIN, undefined, 0.08, 6);
  tent(b, 2.6, -5.75, 1.7, 1.1, G + 1.75, 0.3, "rose", 7); bx(b, 1.4, 0.75, 0.75, [2.6, G + 0.62, -5.75], "cream", SATIN);
  bx(b, 1.44, 0.2, 0.79, [2.6, G + 0.42, -5.75], "rose", SATIN);
  for (const k of [-1, 1]) for (const q of [-1, 1]) bx(b, 0.05, 1.0, 0.05, [2.6 + k * 0.7, G + 1.35, -5.75 + q * 0.4], "honey", SATIN);
}

/** The arch with the name, roses on it. */
function gate(b: Bricks, G: number, s: Site): void {

  /* gate: two bent beams on four posts, slats across, blossom on the right shoulder */
  const gx = 1.13, gz = 8.75, dz = 0.22, top = (x: number) => 1.84 + 0.59 * (Math.sqrt(Math.max(0, 1 - (x / 1.62) ** 2)) - 0.545) / 0.455;
  for (const x of [-gx, gx]) for (const k of [-1, 1]) {
    b.rod(0.065, top(x) + 0.16, [x, (top(x) + G) / 2, gz + k * dz], "honey", SATIN, undefined, 0.052, 6);
    bx(b, 0.2, 0.26, 0.2, [x, G + 0.13, gz + k * dz], "cream", SATIN); }
  for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { const u = -1.38 + i * 0.46, v = u + 0.46, a = top(u), c = top(v);
    bx(b, Math.hypot(0.46, c - a) + 0.02, 0.12, 0.08, [(u + v) / 2, (a + c) / 2, gz + k * dz], "honey", SATIN, [0, 0, Math.atan2(c - a, 0.46)]); }
  for (let i = 0; i < 7; i++) { const x = -1.23 + i * 0.41;
    bx(b, 0.07, 0.06, 0.72, [x, top(x) + 0.09, gz], "oak", SATIN, [0, 0, Math.atan((top(x + 0.02) - top(x - 0.02)) / 0.04)]); }
  for (const x of [-gx, gx]) for (const y of [0.4, 0.95, 1.5]) bx(b, 0.04, 0.05, dz * 2, [x, y, gz], "oak", SATIN);
  bx(b, 1.86, 0.64, 0.07, [0, 2.1, gz + dz + 0.1], "walnut", SATIN);
  s.sign("公園", 1.72, 0.52, [0, 2.1, gz + dz + 0.147], { bg: "#fffaf0", fg: "#4c7a4f", line: "#e3a9ab" });
  const vine: readonly P3[] = [[1.16, 0.1, 0.25], [1.2, 0.6, 0.2], [1.16, 1.3, 0.24], [1.1, 2.05, 0.2], [0.98, 2.36, -0.1], [-1.2, 2.2, 0.05],
    [-1.14, 0.1, 0.25], [-0.92, 2.42, 0.05]];
  vine.forEach(([x, y, z], i) => { leafy(b, 0.17 + rnd(i) * 0.05, [x, y, gz + z], GREEN[i % 4]!);
      for (let k = 0; k < 2; k++) dot(b, 0.075, [x - 0.09 + k * 0.17, y + 0.08 + k * 0.05, gz + z + 0.14], (i + k) % 2 ? "blush" : "porcelain"); });
}

export const outside: Outside = (s) => {
  const { b } = s, G = GRASS;
  /* ground */
  const main = way(b, [[0, 9.7], [0, 7.4], [0.35, 5], [0.45, 2.4], [0.7, -0.6], [1.1, -2.6], [2.4, -4.3]], 1.6, -0.032, G + 0.085, 12);
  const loopR = way(b, [[1, 2.1], [3, 1.9], [5.6, 1.5], [7.3, 1.95], [7.95, 3.7], [7.3, 5.6], [5, 6.35], [2.6, 6.2], [0.8, 5.5]], 1.1, G + 0.05,
    G + 0.05, 10), loopL = way(b, [[-0.3, 5.7], [-2, 6.3], [-4.2, 7.1], [-6.3, 7.05], [-7.55, 5.9], [-7.5, 4]], 1.1, G + 0.045, G + 0.045, 7);
  const stone = (p: P3, r: number, k: number) => b.face(Array.from({ length: 7 }, (_, i): P3 => {
        const a = (-i / 7) * PI * 2 + k; return [p[0] + Math.cos(a) * r * 1.2, p[1], p[2] + Math.sin(a) * r]; }), "#f1e2c4", { rough: 0.95 });
  for (let i = 0; i < 17; i++) stone(main(0.02 + i * 0.057, (i % 2 ? 0.34 : -0.32) + (rnd(i) - 0.5) * 0.16, 0.012), 0.2 + rnd(i + 9) * 0.07, i);
  for (let i = 0; i < 12; i++) { stone(loopR(0.06 + i * 0.078, i % 2 ? 0.2 : -0.2, 0.01), 0.17, i);
    if (i < 8) stone(loopL(0.12 + i * 0.11, i % 2 ? 0.2 : -0.2, 0.01), 0.17, i); }
  pad(b, -3.5, -4.15, 7.3, 5.7, 1.1, G + 0.06, "blush"); pad(b, 5.7, -1.15, 4.3, 3.5, 1.1, G + 0.055, "butter");
  pad(b, -5.4, 2.45, 5.6, 2.9, 1.1, G + 0.055, "sky"); pad(b, 4.95, 4.2, 3.7, 1.7, 0.8, G + 0.055, "sage");
  gate(b, G, s);

  /* hedges and flowers */
  for (const k of [-1, 1]) {
    bx(b, 5.9, 0.42, 0.4, [k * 5.05, G + 0.2, 8.95], "#5f9a58");
    for (let i = 0; i < 8; i++) leafy(b, 0.43, [k * (2.4 + i * 0.755), G + 0.36, 8.95], GREEN[i % 3]!, [1, 0.8, 0.85]);
    for (let i = 0; i < 3; i++) b.block(0.5, 0.55 + rnd(i + k) * 0.12, 5.4, k * 9.62, G, 5.6 - i * 5.55, GREEN[(i + k + 1) % 4]!, { rough: 0.95 }, 0.2);
  }
  for (let i = 0; i < 4; i++) b.block(4.6, 0.6 + rnd(i) * 0.12, 0.5, -7.08 + i * 4.72, G, -9.2, GREEN[i % 4]!, { rough: 0.95 }, 0.2);
  bed(b, -2.7, 7.75, 1.9, 0.85, 1); bed(b, 2.75, 7.75, 1.9, 0.85, 3); bed(b, 0.45, 2.1, 0.95, 0.95, 5);

  /* trees */
  tree(b, -8.5, -7.6, 1.12, "tall", 0); tree(b, 0.9, -8.4, 1.06, "tall", 1); tree(b, 3.7, -8.2, 1.02, "round", 0); tree(b, -8.7, -3.6, 0.95, "round", 1);
  tree(b, -8.7, 6.4, 1, "blossom", 0); tree(b, 8.7, 2.1, 0.98, "blossom", 1);
  // the big one at the back
  const bigX = 7.1, bigZ = -6.9;
  b.rod(0.34, 1.9, [bigX, G + 0.92, bigZ], "walnut", {}, undefined, 0.2, 7);
  for (const [dx, dz2, rx, rz] of [[-0.45, 0.1, 0.1, 0.62], [0.45, 0, 0, -0.62]] as const) b.rod(0.14, 1.2, [bigX + dx, G + 2.1, bigZ + dz2], "walnut",
    {}, [rx, 0, rz], 0.09, 5);
  for (const [i, [dx, y, dz2, r]] of ([[0, 3.75, -0.1, 1.05], [-1.15, 3.05, 0.25, 0.82], [1.15, 3.1, 0.1, 0.82], [0.15, 2.85, 1.05, 0.74],
        [-0.2, 3.05, -1.05, 0.78], [1.45, 2.45, -0.5, 0.48]] as const).entries()) leafy(b, r, [bigX + dx, G + y, bigZ + dz2], GREEN[i % 4]!,
    [1, 0.82, 1], true);
  for (let i = 0; i < 4; i++) dot(b, 0.1, [bigX - 1.3 + i * 0.85, G + 3 + rnd(i) * 0.5, bigZ + 0.95 + rnd(i + 5) * 0.4], "apricot");

  /* the open-air screen: stage, frame with a bent top, curtains, picture of the evening sea; plain boards behind */
  const sx = -3.6, sz = -7.9;
  bx(b, 5.1, 0.3, 1.5, [sx, G + 0.15, sz + 0.5], "oak", SATIN); bx(b, 4.9, 2.5, 0.12, [sx, G + 1.5, sz], "cream");
  for (const k of [-1, 1]) { bx(b, 0.2, 2.75, 0.24, [sx + k * 2.4, G + 1.45, sz], "honey", SATIN);
    b.ball(0.13, [sx + k * 2.4, G + 2.93, sz], "brass", METAL, 1, 7); bx(b, 0.34, 1.95, 0.1, [sx + k * 2.1, G + 1.4, sz + 0.12], "rose");
    bx(b, 0.09, 2.7, 0.09, [sx + k * 1.6, G + 1.2, sz - 0.45], "honey", SATIN, [0.28, 0, 0]); }
  for (const [k, w, y] of [[0, 1.8, 2.86], [-1, 1.65, 2.78], [1, 1.65, 2.78]] as const) bx(b, w, 0.26, 0.26, [sx + k * 1.62, G + y, sz], "honey",
    SATIN, [0, 0, -k * 0.09]);
  for (let i = 0; i < 9; i++) b.put(new THREE.CircleGeometry(0.235, 5, PI, PI), Bricks.at([sx - 1.88 + i * 0.47, G + 2.62, sz + 0.13]),
    i % 2 ? "blush" : "rose");
  for (const [i, c] of (["#4b3f6b", "#7a5a8c", "#c98a9b", "#5a5684"] as const).entries()) {
    const y = G + 2.45 - i * 0.46; b.face([[sx - 1.9, y - 0.46, sz + 0.08], [sx + 1.9, y - 0.46, sz + 0.08], [sx + 1.9, y, sz + 0.08],
        [sx - 1.9, y, sz + 0.08]], c, { rough: 0.6, glow: 0.4 }); }
  b.put(new THREE.CircleGeometry(0.2, 9, 0, PI), Bricks.at([sx + 0.6, G + 1.08, sz + 0.095]), "butter", { glow: 0.6 });
  for (const [x, z] of [[-3.5, -4.15], [-5.6, -2.35], [-1.4, -2.35]] as const) {
    bx(b, 1.3, 0.16, 0.46, [x, G + 0.42, z], "rose"); bx(b, 1.3, 0.5, 0.1, [x, G + 0.62, z + 0.26], "rose");
    for (const k of [-1, 1]) bx(b, 0.08, 0.56, 0.5, [x + k * 0.66, G + 0.3, z], "walnut", SATIN); }
  playThings(b, G);
  bench(b, 6.7, -4.8); bench(b, -5.3, 5.9);

  for (const [x, z] of [[1.65, 6.7], [-1.75, 3.6], [2.75, 0.7]] as const) { b.rod(0.035, 1.35, [x, G + 0.67, z], "cream", SATIN, undefined, 0.028, 5);
    b.ball(0.13, [x, G + 1.45, z], "glowWarm", { glow: 1 }, 1, 6); b.rod(0.18, 0.09, [x, G + 1.58, z], "pine", SATIN, undefined, 0.04, 6); }
  s.light(0, 9.2, 1.7); s.light(1.65, 6.7, 1.9); s.light(sx, -6, 2.4);
};
