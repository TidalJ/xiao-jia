import * as THREE from "three";
import { lathe, sph } from "../../parts/shared/kit";
import { board, doubleDoor, METAL, rnd, SATIN, walls } from "../kit";
import { Bricks, type Finish, type Paint } from "../mesh";
import type { Outside, Site } from "../types";
import { airBox, crate, disc, dot, flatOn, flatRoof, foot, greens, panes, pipe, reveal, slab, wallAt, type At } from "./it";
import type { Entry } from "../plan";

/* The gym: a hall with a round lilac roof, a giant dumbbell over the door and a climbing wall next to it. */

type P3 = readonly [number, number, number];
const WALL = "#e9e3f3", BASE = "#7f97c2", BLUE = "#5f83b4", PALE = "porcelain", WARM = "apricot";
const X1 = -6.74, Z1 = -6.54, Z2 = 6.6, XM = 4.8, X2 = 6.74, H = 2.36, CROWN = 4.32;
const CX = (X1 + XM) / 2, HALF = (XM - X1) / 2, R = (HALF * HALF + (CROWN - H) ** 2) / (2 * (CROWN - H)), CY = CROWN - R, A = Math.asin(HALF / R);
/** Height of the round roof over x. */
const arch = (x: number, less = 0) => CY + Math.sqrt((R - less) ** 2 - (x - CX) ** 2);

/** Bent beam: between two radii and two angles (0 = straight up), from z0 to z1; `face` 1 = open at the back, -1 = open in front. */
function bow(b: Bricks, r0: number, r1: number, a0: number, a1: number, z0: number, z1: number, n: number, c: Paint, f: Finish = SATIN, face = 0): void {
  const p = (a: number, r: number, z: number): P3 => [CX + r * Math.sin(a), CY + r * Math.cos(a), z];
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, d = a0 + ((a1 - a0) * (i + 1)) / n;
    if (face >= 0) b.face([p(a, r0, z1), p(d, r0, z1), p(d, r1, z1), p(a, r1, z1)], c, f);
    if (face <= 0) b.face([p(d, r0, z0), p(a, r0, z0), p(a, r1, z0), p(d, r1, z0)], c, f);
    b.face([p(a, r1, z1), p(d, r1, z1), p(d, r1, z0), p(a, r1, z0)], c, f); b.face([p(a, r0, z0), p(d, r0, z0), p(d, r0, z1), p(a, r0, z1)], c, f);
  }
}
/** Smooth piece of the round roof. */
const shell = (b: Bricks, r: number, a0: number, a1: number, z0: number, z1: number, seg: number, c: Paint, f: Finish = { rough: 0.6 }) =>
  b.put(new THREE.CylinderGeometry(r, r, z1 - z0, seg, 1, true, a0, a1 - a0), Bricks.at([CX, CY, (z0 + z1) / 2], [-Math.PI / 2, 0, 0]), c, f);
/** Dumbbell lying along x. */
function dumbbell(b: Bricks, x: number, y: number, z: number, w: number, r: number): void {
  const plate = (cx: number, q: number, t: number, c: Paint) => b.put(lathe([[0, 0], [q * 0.86, 0], [q, t * 0.3], [q, t * 0.7], [q * 0.86, t], [0, t]],
      12), Bricks.at([cx + t / 2, y, z], [0, 0, Math.PI / 2]), c, SATIN);
  b.rod(r * 0.2, w, [x, y, z], "steel", METAL, [0, 0, Math.PI / 2], r * 0.2, 12);
  for (const k of [-1, 1]) { plate(x + k * w * 0.29, r, w * 0.085, BLUE); plate(x + k * w * 0.385, r * 0.84, w * 0.075, WARM);
    plate(x + k * w * 0.465, r * 0.6, w * 0.06, "lilac"); }
}

/** The side nobody looks at: windows, a door, pipes. */
function backOfTheGym(b: Bricks, back: At, s: Site, e: Entry): void {
  /* back and sides */
  panes(b, back, { u1: 2.6, u2: 5.9, y: 1, h: 1.05, n: 4, lit: (i) => [0.7, 0.85, 0.15, 0.8][i]!, frame: BLUE });
  panes(b, back, { u1: -3.9, u2: -0.6, y: 1, h: 1.05, n: 4, lit: (i) => [0.2, 0.7, 0.85, 0.7][i]!, frame: BLUE });
  const dv = 1; slab(b, back, dv - 0.6, 0, dv + 0.6, 2.1, 0, 0.07, PALE); slab(b, back, dv - 0.5, 0.02, dv + 0.5, 2, 0.02, 0.09, BLUE);
  slab(b, back, dv - 0.5, 1.02, dv + 0.5, 1.12, 0.09, 0.105, WARM); dot(b, 0.05, back(dv - 0.38, 0.92, 0.13), "steel");
  crate(b, 1.3, 0.2, 0.5, [-dv, -0.04, Z1 - 0.27], "stone"); dot(b, 0.09, back(dv + 0.9, 1.85, 0.12), "glowWarm", { glow: 1 }, 6); s.light(-dv, Z1 - 0.6, 1.5);
  slab(b, back, -e.x - 1.15, 3.2, -e.x + 1.15, 3.3, 0, 0.1, "steel");
  for (const k of [-1, 1]) for (const [q, r] of [[0.95, 0.32], [1.18, 0.22]] as const) b.rod(r, 0.12, back(-e.x + k * q, 3.25, 0.1),
    q < 1 ? BLUE : WARM, SATIN, [0, 0, Math.PI / 2], r, 11); // small dumbbell
  pipe(b, back, 6.5, H - 0.1, PALE); pipe(b, back, -4.6, H - 0.1, PALE); airBox(b, 5.7, 0.02, Z1 - 0.1, Math.PI);
  greens(b, -4.25, Z1 - 0.22, 3.6, { trough: "lilac", th: 0.22, h: 0.3, flowers: null, seed: 8 });
}

/** The low hall beside it, with a climbing wall on its front. */
function climbingHall(b: Bricks, s: Site): void {
  /* the climbing wall */
  const AH = 3.1, az = Z2 - 0.12, climb = wallAt((XM + X2) / 2, az), aw = (X2 - XM) / 2;
  crate(b, X2 - XM, AH, az - Z1 - 0.1, [(XM + X2) / 2, AH / 2, (az + Z1 + 0.1) / 2], "#c9d8ea", {});
  flatRoof(b, XM - 0.03, Z1 + 0.07, X2 + 0.04, az + 0.04, AH, 0.26, "#c9d8ea", "#d8d2de", PALE);
  for (const [p, c] of [[[[-aw, 0.05], [aw, 0.05], [aw, 0.9], [-0.1, 1.3], [-aw, 0.8]], "#93b0d3"],
      [[[-aw, 0.8], [-0.1, 1.3], [-aw + 0.3, 2.4], [-aw, 2.2]], "#b8a6d6"], [[[-0.1, 1.3], [aw, 0.9], [aw, 2.35], [0.35, 2.1]], "#a9c4e2"],
      [[[-aw, 2.2], [-aw + 0.3, 2.4], [-0.1, 1.3], [0.35, 2.1], [aw, 2.35], [aw, 3.02], [-aw, 3.02]], "#9fb9db"]] as [[number, number][],
      Paint][]) if (p.length === 7) { flatOn(b, climb, [p[0]!, p[1]!, p[5]!, p[6]!].map((q, i) => (i === 2 ? [aw, 3.02] : q) as [number, number]),
      0.014, c); flatOn(b, climb, [p[1]!, p[2]!, p[3]!], 0.014, c); flatOn(b, climb, [p[1]!, p[3]!, p[4]!, p[5]!], 0.014, c);
    } else flatOn(b, climb, p, 0.014, c);
  const HOLD: Paint[] = ["rose", "butter", "leaf", WARM, "porcelain", "denim"];
  for (let i = 0; i < 18; i++) { const u = -0.72 + (i % 3) * 0.72 + (rnd(i) - 0.5) * 0.36,
    v = 0.4 + Math.floor(i / 3) * 0.45 + (rnd(i + 40) - 0.5) * 0.2;
    b.put(sph(0.12 + 0.035 * rnd(i + 9), 5, 3), Bricks.at(climb(u, v, 0.03), [0, 0, rnd(i + 5)], [1.15, 0.85, 0.8]),
      HOLD[Math.floor(rnd(i + 70) * 6)]!, SATIN); }
  b.block(1.8, 0.12, 0.4, (XM + X2) / 2, 0, az + 0.24, WARM, {}, 0.05); s.solid((XM + X2) / 2, az + 0.24, 1.8, 0.4);
  airBox(b, 5.8, AH + 0.05, 2.8, 0); airBox(b, 5.8, AH + 0.05, 1.7, 0); airBox(b, 5.8, AH + 0.05, -3.6, Math.PI);
  crate(b, 0.9, 0.24, 1.3, [5.8, AH + 0.14, -1], PALE); crate(b, 0.74, 0.04, 1.14, [5.8, AH + 0.27, -1], "#a9cfe0", { rough: 0.12, pane: 0.6 });
}

export const outside: Outside = (s) => {
  const { b, entry: e } = s, front = wallAt(0, Z2), back = wallAt(0, Z1, Math.PI), left = wallAt(X1, 0, -Math.PI / 2), right = wallAt(X2, 0, Math.PI / 2);
  walls(b, { x1: X1, z1: Z1, x2: XM, z2: Z2, h: H, color: WALL, door: { x: e.x, w: e.w, h: 2.1 } }); foot(b, X1, Z1, XM, Z2, 0.4, BASE, e);
  reveal(b, e.x, e.w, Z2, 2.1);
  /* the round tops of both fronts */
  const N = 22, top = Array.from({ length: N + 1 }, (_, i): [number, number] => { const x = XM - (2 * HALF * i) / N; return [x, arch(x, 0.03)]; });
  b.face(top.map(([x, y]): P3 => [x, y, Z2]), WALL); b.face([...top].reverse().map(([x, y]): P3 => [x, y, Z1]), WALL);
  b.block(XM - X1, 0.14, 0.1, CX, H - 0.07, Z2 + 0.02, PALE, SATIN); b.block(XM - X1, 0.14, 0.1, CX, H - 0.07, Z1 - 0.02, PALE, SATIN);
  /* roof: bent sheets, a row of windows along the top */
  const over = 0.05, zs = 8, zl = (Z2 - Z1 + 0.5) / zs;
  for (let i = 0; i < zs; i++) {
    const z = Z1 - 0.25 + i * zl;
    shell(b, R + 0.02, -A - over, A + over, z, z + zl, 16, i % 2 ? "#c3b3db" : "#b5a3d1");
    if (i) shell(b, R + 0.05, -A - over, A + over, z - 0.055, z + 0.055, 16, "#e0d6ef");
    if (i > 0 && i < zs - 1) for (const k of [-1, 1]) {
      shell(b, R + 0.075, k * 0.19 - 0.115, k * 0.19 + 0.115, z + 0.22, z + zl - 0.22, 4, PALE, SATIN);
      shell(b, R + 0.095, k * 0.19 - 0.1, k * 0.19 + 0.1, z + 0.32, z + zl - 0.32, 4, "#a9cfe0",
        { rough: 0.12, pane: [0.8, 0.5, 0.15, 0.7, 0.85, 0.3][(i + (k > 0 ? 2 : 0)) % 6]! }); }
  }
  for (const [z0, z1] of [[Z2 - 0.05, Z2 + 0.32], [Z1 - 0.32, Z1 + 0.05]] as const) bow(b, R - 0.13, R + 0.13, -A - over, A + over, z0, z1, 20, PALE,
    SATIN, Math.sign(z0));
  for (const q of [-A - over, A + over]) b.box(0.12, 0.14, Z2 - Z1 + 0.6, [CX + (R + 0.01) * Math.sin(q), CY + (R - 0.02) * Math.cos(q), 0.03], PALE,
    SATIN, 0.03, [0, 0, -q]);
  /* front: big windows, quarter-round ones above */
  const fr = { y: 0.56, h: 1.54, frame: BLUE, sill: PALE } as const;
  panes(b, front, { ...fr, u1: X1 + 0.42, u2: -2.98, n: 4, lit: (i) => [0.9, 0.85, 0.2, 0.9][i]! });
  panes(b, front, { ...fr, u1: 0.98, u2: XM - 0.36, n: 4, lit: (i) => [0.9, 0.95, 0.8, 0.15][i]! });
  const dim: Finish = { pane: 0.15 };
  disc(b, front, -5.9, 0.9, 0.3, 0.036, "rose", dim, 14); disc(b, front, -5.35, 0.84, 0.24, 0.044, "lilac", dim);
  disc(b, front, 1.4, 0.88, 0.29, 0.036, "lilac", dim, 14); // balls
  for (const u of [-4.4, 3.1]) { flatOn(b, front, [[u - 0.5, 0.6], [u + 0.45, 0.6], [u + 0.45, 0.72], [u - 0.5, 0.72]], 0.036, "#5a6476", dim);
    flatOn(b, front, [[u + 0.34, 0.72], [u + 0.42, 0.72], [u + 0.3, 1.5], [u + 0.22, 1.5]], 0.036, "#5a6476", dim);
    flatOn(b, front, [[u + 0.04, 1.46], [u + 0.36, 1.46], [u + 0.36, 1.58], [u + 0.04, 1.58]], 0.045, WARM, { pane: 0.6 }); } // treadmills
  for (const v of [0.86, 1.2]) { flatOn(b, front, [[1.95, v - 0.13], [2.45, v - 0.13], [2.45, v - 0.09], [1.95, v - 0.09]], 0.036, "#5a6476", dim);
    for (const q of [2.05, 2.2, 2.35]) disc(b, front, q, v, 0.08, 0.044, v > 1 ? "denim" : WARM, dim, 8); }
  for (const at of [front, back]) for (const k of [-1, 1]) {
    const u0 = at === front ? CX : -CX, n = 4, i0 = 1.95, i1 = 4.5, y0 = H + 0.24, ht = (d: number) => arch(CX + d, 0.42);
    for (let i = 0; i < n; i++) { const p = i0 + ((i1 - i0) * i) / n, q = i0 + ((i1 - i0) * (i + 1)) / n,
      f: Finish = { rough: 0.12, pane: [0.85, 0.7, 0.2, 0.8][(i + (k > 0 ? 1 : 0)) % 4]! }, m = (p + q) / 2,
      pts: [number, number][] = [[u0 + k * p, y0], [u0 + k * q, y0], [u0 + k * q, ht(q)], [u0 + k * m, ht(m)], [u0 + k * p, ht(p)]];
      flatOn(b, at, k > 0 ? pts : pts.reverse(), 0.02, i % 2 ? "#a9cfe0" : "#b6d8e6", f);
      if (i) slab(b, at, u0 + k * p - 0.03, y0, u0 + k * p + 0.03, ht(p), 0, 0.07, BLUE, SATIN, false); }
    slab(b, at, u0 + (k > 0 ? i0 : -i1) - 0.05, y0 - 0.06, u0 + (k > 0 ? i1 : -i0) + 0.05, y0 + 0.01, 0, 0.09, BLUE);
    slab(b, at, u0 + k * i0 - 0.04, y0, u0 + k * i0 + 0.04, ht(i0), 0, 0.09, BLUE);
    slab(b, at, u0 + k * i1 - 0.04, y0, u0 + k * i1 + 0.04, ht(i1), 0, 0.09, BLUE);
    const a0 = Math.asin(i0 / R) - 0.004, a1 = Math.asin(i1 / R) + 0.004, z = at === front ? Z2 : Z1;
    bow(b, R - 0.45, R - 0.38, k > 0 ? a0 : -a1, k > 0 ? a1 : -a0, at === front ? z : z - 0.09, at === front ? z + 0.09 : z, 5, BLUE);
  }
  board(s, e.label, { x: e.x, y: 3.58, z: Z2, w: 3.05, h: 0.6, bg: "#5f7fb4", fg: "#fffdf6", line: "#c9bbe2", frame: PALE });
  /* door, roof over it and the dumbbell */
  doubleDoor(s, { x: e.x, z: Z2, w: e.w, h: 2.1, color: BLUE, frame: BLUE, slide: true, solid: 0.08, handle: "steel", lit: 0.95 });
  for (const k of [-1, 1]) {
    b.block(0.26, 2.28, 0.36, e.x + k * 1.62, 0, Z2 + 0.18, "lilac", SATIN, 0.05);
    slab(b, front, e.x + k * 1.62 - 0.13, 0.9, e.x + k * 1.62 + 0.13, 1.02, 0.34, 0.372, WARM); s.solid(e.x + k * 1.62, Z2 + 0.2, 0.26, 0.36);
    b.rod(0.09, 0.03, [e.x + k * 0.75, 2.265, Z2 + 0.58], "glowWarm", { glow: 1 }, undefined, 0.09, 10);
    crate(b, 0.14, 0.42, 0.24, [e.x + k * 0.5, 2.62, Z2 + 0.5], "lilac");
  }
  b.block(3.9, 0.15, 0.95, e.x, 2.27, Z2 + 0.49, PALE, SATIN, 0.05); crate(b, 3.8, 0.055, 0.03, [e.x, 2.345, Z2 + 0.965], WARM);
  crate(b, 2.94, 0.15, 0.32, [e.x, -0.08, Z2 + 0.16], "#cdb995");
  dumbbell(b, e.x, 2.86, Z2 + 0.5, 3.6, 0.45);
  s.light(e.x, Z2 + 0.9, 2.4); s.light(3, Z2 + 0.8, 1.7);
  for (const [x, w, k] of [[-4.7, 3.4, 2], [2.7, 3.4, 5]] as const) {
    greens(b, x, Z2 + 0.22, w, { trough: "lilac", th: 0.2, h: 0.16, flowers: null, seed: k }); s.solid(x, Z2 + 0.22, w, 0.34); }
  climbingHall(b, s);
  backOfTheGym(b, back, s, e);
  for (const u of [-3.6, 0, 3.6]) { panes(b, left, { u1: u - 1.35, u2: u + 1.35, y: 0.75, h: 1.25, n: 3,
        lit: (i) => [0.85, 0.2, 0.75][(i + Math.round(u)) % 3 < 0 ? 0 : (i + Math.abs(Math.round(u))) % 3]!, frame: BLUE });
    panes(b, right, { u1: u - 0.9, u2: u + 0.9, y: 1.1, h: 1.1, n: 2, lit: (i) => [0.7, 0.2][i]!, frame: BLUE }); }
};
