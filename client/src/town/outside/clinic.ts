import { cyl } from "../../parts/shared/kit";
import { board, doubleDoor, gable, hip, SATIN, walls } from "../kit";
import { Bricks, type Paint } from "../mesh";
import type { Outside } from "../types";
import { airBox, crate, disc, dot, flatOn, foot, greens, panes, pipe, reveal, slab, wallAt, type At } from "./it";

/* The clinic: white and sage, a low tiled roof, flowers under the windows and a gable with a rounded cross over the wide door. */

type P3 = readonly [number, number, number];
const WALL = "#fbf9f4", SAGE = "#9dbb9a", DEEP = "#7fa283", TILE = "#a5c3a0", TILE2 = "#97b793", RED = "#e4838b", WOOD = "#d9b07c";
const X1 = -11.94, X2 = 11.94, Z1 = -10.74, Z2 = 3.9, H = 2.5, RISE = 1.95;

/** Rounded cross on a white disc. */
function cross(b: Bricks, x: number, y: number, z: number, r: number, ry = 0, thick = false): void {
  const at = wallAt(x, z, ry), f = { rough: 0.5, glow: 0.4 };
  if (thick) b.rod(r * 1.16, 0.07, at(0, y, 0.03), DEEP, SATIN, [Math.PI / 2, 0, -ry], r * 1.16, 20); else disc(b, at, 0, y, r * 1.18, 0.02, DEEP, SATIN, 16);
  const o = thick ? 0.075 : 0.032; disc(b, at, 0, y, r, o, "porcelain", { rough: 0.5, glow: 0.3 }, 18);
  if (thick) { b.box(r * 1.3, r * 0.46, 0.06, at(0, y, o + 0.02), RED, f, 0.05, [0, ry, 0]);
    b.box(r * 0.46, r * 1.3, 0.072, at(0, y, o + 0.02), RED, f, 0.05, [0, ry, 0]); }
  else { slab(b, at, -r * 0.65, y - r * 0.23, r * 0.65, y + r * 0.23, o, o + 0.03, RED, f);
    slab(b, at, -r * 0.23, y - r * 0.65, r * 0.23, y + r * 0.65, o, o + 0.041, RED, f); }
}
/** Window with curtains and, in front, a box of flowers. */
function friendly(b: Bricks, at: At, u: number, y: number, w: number, h: number, lit: number, k: number, flowers = true): void {
  panes(b, at, { u1: u - w / 2, u2: u + w / 2, y, h, n: 2, lit: () => lit, frame: SAGE, sill: flowers ? null : SAGE, t: 0.09 });
  const c: Paint = (["#f6e3cf", "#f3d3d1", "#d9e7d3"] as const)[k % 3]!, f = { pane: lit * 0.75 };
  for (const q of [-1, 1]) { const p: [number, number][] = [[u + q * w * 0.5, y], [u + q * w * 0.5, y + h], [u + q * w * 0.16, y + h],
      [u + q * w * 0.36, y + h * 0.42]]; flatOn(b, at, q < 0 ? p.reverse() : p, 0.06, c, f); }
  slab(b, at, u - w / 2, y + h * 0.9, u + w / 2, y + h, 0.02, 0.07, c, f);
  if (!flowers) return;
  const [x, , z] = at(u, 0, 0.17);
  greens(b, x, z, w + 0.1, { y: y - 0.36, d: 0.28, th: 0.24, h: 0.12, trough: WOOD,
      flowers: k % 2 ? ["rose", "porcelain", "butter"] : ["blush", "lilac", "porcelain"], seed: k });
}

/** Lamp with a little hat. */
function lamp(b: Bricks, at: At, u: number, v: number): void {
  slab(b, at, u - 0.07, v - 0.1, u + 0.07, v + 0.12, 0, 0.05, DEEP); slab(b, at, u - 0.015, v + 0.07, u + 0.015, v + 0.1, 0.05, 0.2, DEEP);
  dot(b, 0.09, at(u, v - 0.02, 0.2), "glowWarm", { glow: 1 }, 6); b.put(cyl(0.03, 0.15, 0.1, 8), Bricks.at(at(u, v + 0.07, 0.2)), DEEP, SATIN);
}

export const outside: Outside = (s) => {
  const { b, entry: e } = s, front = wallAt(0, Z2), back = wallAt(0, Z1, Math.PI), left = wallAt(X1, (Z1 + Z2) / 2, -Math.PI / 2),
    right = wallAt(X2, (Z1 + Z2) / 2, Math.PI / 2);
  walls(b, { x1: X1, z1: Z1, x2: X2, z2: Z2, h: H, color: WALL, door: { x: e.x, w: e.w, h: 2.1 } }); foot(b, X1, Z1, X2, Z2, 0.42, SAGE, e);
  reveal(b, e.x, e.w, Z2, 2.1);
  doubleDoor(s, { x: e.x, z: Z2, w: e.w, h: 2.1, color: SAGE, frame: DEEP, slide: true, solid: 0.22, handle: "steel", lit: 0.95 });
  /* front */
  [[-3.6, 0.9], [-0.9, 0.85], [1.8, 0.2], [4.5, 0.8], [7.2, 0.65], [9.9, 0.15]].forEach(([u, lit], i) => friendly(b, front, u!, 0.98, 1.65, 1.12, lit!, i));
  slab(b, front, X1, H - 0.2, X2, H - 0.06, 0, 0.05, SAGE);
  for (const k of [-1, 1]) {
    lamp(b, front, e.x + k * 2.12, 1.72); s.light(e.x + k * 2.12, Z2 + 0.6, 1.5);
    b.rod(0.1, 2.26, [e.x + k * 2.72, 1.13, Z2 + 0.27], WOOD, SATIN, undefined, 0.1, 7);
    crate(b, 0.28, 0.16, 0.24, [e.x + k * 2.72, 0.08, Z2 + 0.27], SAGE); s.solid(e.x + k * 2.72, Z2 + 0.25, 0.28, 0.3);
  }
  for (const [x, w] of [[-11.35, 0.62], [-4.95, 0.5]] as const) { crate(b, w, 0.36, 0.36, [x, 0.18, Z2 + 0.21], WOOD);
    b.rod(0.025, 0.4, [x, 0.5, Z2 + 0.21], "honey", {}, undefined, 0.025, 5); b.ball(0.27, [x, 0.84, Z2 + 0.21], "leaf", {}, [1, 1, 0.75], 8);
    dot(b, 0.19, [x + 0.1, 0.96, Z2 + 0.27], "#7fb56b", {}, 6); s.solid(x, Z2 + 0.2, w, 0.4); }
  // a bench to wait on
  crate(b, 1.7, 0.07, 0.3, [3.15, 0.435, Z2 + 0.2], WOOD); for (const k of [-1, 1]) crate(b, 0.08, 0.4, 0.26, [3.15 + k * 0.7, 0.2, Z2 + 0.2], DEEP);
  s.solid(3.15, Z2 + 0.2, 1.7, 0.36);
  /* roof */
  hip(b, { x1: X1, z1: Z1, x2: X2, z2: Z2, y: H, h: RISE, over: 0.5, color: TILE, color2: TILE2, rows: 9 });
  const deep = (Z2 - Z1) / 2 + 0.5, tilt = Math.atan2(RISE, deep), top = (z: number) => H + (RISE * (deep - Math.abs(z - (Z1 + Z2) / 2))) / deep;
  // the wing with the door, from the street to the back
  const gx = 2.95, gz = 4.5, gh = 1.88;
  gable(b, { x1: e.x - gx, x2: e.x + gx, z1: Z1 - 0.16, z2: gz, y: H, h: gh, ridge: "z", over: 0.35, color: TILE2, color2: TILE, gable: WALL,
      trim: "porcelain", rows: 6 });
  crate(b, gx * 2, 0.22, gz - Z2, [e.x, H - 0.09, (gz + Z2) / 2 - 0.01], SAGE);
  board(s, e.label, { x: e.x, y: H + 0.24, z: gz - 0.02, w: 3, h: 0.76, bg: "#fffdf8", fg: "#4a7a58", line: "#9dbb9a", frame: WOOD });
  cross(b, e.x, H + 1.17, gz - 0.02, 0.37, 0, true); cross(b, e.x, H + 0.95, Z1 - 0.14, 0.4, Math.PI);
  s.light(e.x, Z2 + 0.9, 2.6);
  // two little rooms under the roof
  for (const [x, lit] of [[0.45, 0.75], [5.5, 0.3]] as const) {
    const z = 2.9, y = top(z), wy = 3.4, w = 1.2;
    crate(b, w * 2, wy - y + 0.4, 2.4, [x, (wy + y - 0.4) / 2, z - 1.2], WALL);
    gable(b, { x1: x - w, x2: x + w, z1: -2.2, z2: z, y: wy, h: 0.8, ridge: "z", over: 0.2, color: TILE2, color2: TILE, gable: WALL, rows: 3 });
    panes(b, wallAt(x, z), { u1: -0.7, u2: 0.7, y: y + 0.13, h: 0.56, n: 2, lit: () => lit, frame: SAGE, sill: SAGE });
    cross(b, x, wy + 0.32, z - 0.02, 0.17);
  }
  // windows in the roof and air pipes
  const sky = (x: number, z: number, lit: number) => { const k = z > (Z1 + Z2) / 2 ? 1 : -1, y = top(z), R: P3 = [k * tilt, 0, 0];
    crate(b, 1.3, 0.12, 1.05, [x, y + 0.1, z], "porcelain", SATIN, R);
    crate(b, 1.12, 0.03, 0.87, [x, y + 0.165, z], "#a9cfe0", { rough: 0.12, pane: lit }, R); };
  sky(-2.6, 1.2, 0.6); sky(3, 0.6, 0.8); for (const [x, l] of [[-2.6, 0.7], [1.2, 0.2], [5, 0.8]] as const) sky(x, -7.3, l);
  { const x = 3.1, z = -5.4; b.rod(0.13, 0.42, [x, top(z) + 0.16, z], "steel", SATIN, undefined, 0.13, 7);
    b.rod(0.2, 0.08, [x, top(z) + 0.4, z], "porcelain", SATIN, undefined, 0.12, 7); }
  /* back and sides */
  [[-9.6, 0.7], [-6.4, 0.2], [-3.2, 0.85], [3.6, 0.8], [6.8, 0.1], [9.9, 0.6]].forEach(([u, lit], i) => friendly(b, back, u!, 1.12, 1.35, 0.95, lit!,
      i + 1, i % 2 === 1));
  const dv = -0.2; slab(b, back, dv - 0.62, 0, dv + 0.62, 2.12, 0, 0.07, DEEP); slab(b, back, dv - 0.52, 0.02, dv + 0.52, 2.02, 0.02, 0.09, SAGE);
  flatOn(b, back, [[dv - 0.3, 1.1], [dv + 0.3, 1.1], [dv + 0.3, 1.82], [dv - 0.3, 1.82]], 0.105, "#b9d9e4", { rough: 0.12, pane: 0.8 });
  dot(b, 0.05, back(dv - 0.4, 0.98, 0.13), "steel"); crate(b, 1.5, 0.2, 0.36, [-dv, -0.04, Z1 - 0.2], "stone");
  lamp(b, back, dv + 0.95, 1.85); s.light(0.2, Z1 - 0.5, 1.5);
  slab(b, back, -X2, H - 0.2, -X1, H - 0.06, 0, 0.05, SAGE);
  for (const u of [-11.6, 11.6]) { pipe(b, back, u, H - 0.08, "porcelain"); } pipe(b, front, 11.7, H - 0.08, "porcelain");
  airBox(b, -1.7, 0.02, Z1 - 0.2, Math.PI); airBox(b, -5.2, 0.02, Z1 - 0.2, Math.PI);
  greens(b, 7.6, Z1 - 0.2, 6.6, { trough: "#efe8da", th: 0.2, h: 0.36, flowers: null, seed: 6 });
  greens(b, -9.2, Z1 - 0.2, 4.6, { trough: "#efe8da", th: 0.2, h: 0.36, flowers: null, seed: 3 });
  for (const at of [left, right]) for (const [u, k] of [[-3.8, 0], [3.2, 1]] as const) friendly(b, at, u, 1, 1.8, 1.1, [0.8, 0.2][k]!, k, false);
};
