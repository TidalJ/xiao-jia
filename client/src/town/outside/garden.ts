import { board, gable, rnd, SATIN, walls } from "../kit";
import type { Bricks } from "../mesh";
import type { Outside } from "../types";
import { crate } from "./it";
import { bed, bench, tree } from "./play";

/* The vegetable garden behind the home, seen from outside: fence with its gate, beds, tool shed, hen house, stall. */

const GRASS = -0.16;
/** Picket fence between two corners, along x or z. */
function fence(b: Bricks, x1: number, z1: number, x2: number, z2: number): void {
  const long = Math.max(x2 - x1, z2 - z1), along = x2 - x1 > z2 - z1, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, n = Math.round(long / 0.5);
  for (const y of [0.22, 0.52]) crate(b, along ? long : 0.05, 0.07, along ? 0.05 : long, [cx, y, cz], "honey");
  for (let i = 0; i <= n; i++) crate(b, 0.1, 0.92, 0.1, [along ? x1 + (i * long) / n : cx, 0.3, along ? cz : z1 + (i * long) / n], "oak");
}
/** Small wooden house with a gable to the front. */
function hut(b: Bricks, x: number, z: number, w: number, d: number, h: number, roof: "terracotta" | "pine"): void {
  const o = { x1: x - w / 2, z1: z - d / 2, x2: x + w / 2, z2: z + d / 2 };
  walls(b, { ...o, y: GRASS, h, color: "#c9a06a" });
  gable(b, { ...o, y: h, h: w * 0.3, ridge: "z", over: 0.22, color: roof, gable: "#c9a06a", rows: 4 });
  crate(b, w * 0.36, h * 0.72, 0.05, [x, h * 0.36, z + d / 2 + 0.03], "walnut");
}

export const outside: Outside = (s) => {
  const { b, entry: e } = s, g = e.w / 2 + 0.12;
  b.block(18.7, 0.14, 13.2, 0, GRASS - 0.02, 0, "#9cc27f", {}, 0.05);
  b.floor(e.x - 0.8, -1, e.x + 0.8, 7.6, -0.012, "#e6cfa6");
  fence(b, -9.2, -6.5, 9.2, -6.5); fence(b, -9.2, -6.5, -9.2, 6.5); fence(b, 9.2, -6.5, 9.2, 6.5);
  fence(b, -9.2, 6.5, e.x - g, 6.5); fence(b, e.x + g, 6.5, 9.2, 6.5);
  /* gate */
  for (const k of [-1, 1]) {
    crate(b, 0.14, 2.3, 0.14, [e.x + k * g, 1.05, 6.5], "oak");
    s.hinge(e.x + k * (g - 0.08), 6.5, -k * 1.45);
    for (const y of [0.25, 0.7]) crate(b, g - 0.1, 0.07, 0.05, [e.x + (k * g) / 2, y, 6.5], "honey", SATIN);
    for (let i = 0; i < 3; i++) crate(b, 0.1, 0.8, 0.06, [e.x + k * (0.12 + i * 0.3), 0.46, 6.5], "oak");
    s.done();
  }
  board(s, "後花園", { x: e.x, y: 2.1, z: 6.52, w: 1.9, h: 0.5, bg: "#fffaf0", fg: "#4c7a4f", frame: "oak" });
  /* what grows and stands in it */
  for (let i = 0; i < 9; i++) bed(b, -5.5 + (i % 3) * 3, -3.3 + Math.floor(i / 3) * 1.45, 2.3, 1, i + Math.round(rnd(i) * 3));
  hut(b, -7.9, -5.2, 2.2, 1.9, 2, "pine"); hut(b, 6.6, -4.1, 2.6, 1.9, 1.5, "terracotta");
  crate(b, 2.3, 0.78, 0.85, [6.3, 0.35, 3.4], "walnut"); crate(b, 2.5, 0.08, 1.3, [6.3, 1.85, 3.4], "sage", SATIN, [0.2, 0, 0]);
  for (const k of [-1, 1]) crate(b, 0.07, 1.9, 0.07, [6.3 + k * 1.1, 0.9, 3.4], "oak");
  tree(b, -8.2, 3.6, 1.1, "round", 1); tree(b, 8.4, 0.9, 0.9, "round", 2); bench(b, -3.4, 3.1);
  s.light(e.x, 7, 1.8);
};
