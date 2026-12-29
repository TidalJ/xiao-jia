import * as THREE from "three";
import { rnd, SATIN } from "./kit";
import { Bricks, type Paint } from "./mesh";
import { bx, dot, FLOWERS, leafy } from "./outside/home";
import { ALLEY_X, FOOT, GRASS_Y, PAVE_Y, PLACE_ORIGIN, PLACES, ROAD_Y } from "./plan";
import type { Rect } from "../plan";

/* Trees, bushes, lamps, benches, parked cars: what stands in the streets and on the meadows around. */

const PI = Math.PI;
const GREEN: readonly Paint[] = ["#7db56a", "#8cbf6e", "#74ad68", "#6aa562", "#94c47a"], PINK: readonly Paint[] = ["#f1b9c0", "#f6cdd0", "#eaa6b2"],
  FIR: readonly Paint[] = ["#4f8a66", "#5a9670", "#477d5d"];
const PINE = new THREE.Color("#2f6048"), ROSE = new THREE.Color("#c86f82");

export interface Plot { b: Bricks; obstacles: Rect[]; lights: [number, number, number][] }

const trunk = (b: Bricks, x: number, z: number, h: number, r: number, y: number) => b.rod(r, h, [x, y + h / 2 - 0.03, z], "walnut", {}, undefined, r * 0.62, 6);
export function tree(b: Bricks, x: number, z: number, s: number, kind: "round" | "tall" | "pink", n: number, y = GRASS_Y): void {
  const set = kind === "pink" ? PINK : kind === "tall" ? FIR : GREEN, deep = kind === "pink" ? ROSE : kind === "tall" ? PINE : undefined;
  const put = (i: number, dx: number, h: number, dz: number, r: number, sy = 0.92) => leafy(b, r * s, [x + dx * s, y + h * s, z + dz * s],
    set[(i + n) % set.length]!, [1, sy, 1], true, deep);
  const a = rnd(n) * 6, c = Math.cos(a), q = Math.sin(a), turn = (i: number, dx: number, h: number, dz: number, r: number, sy?: number) => put(i,
    dx * c + dz * q, h, dz * c - dx * q, r, sy);
  if (kind === "tall") { trunk(b, x, z, 0.6 * s, 0.13 * s, y); put(0, 0, 0.85, 0, 0.56, 1.05); put(1, 0.04, 1.5, 0.02, 0.49, 1.1);
    put(2, -0.03, 2.1, 0, 0.36, 1.25); return; }
  trunk(b, x, z, 1.5 * s, 0.16 * s, y);
  turn(0, 0, 1.95, 0, 0.82); turn(1, 0.6, 1.62, 0.22, 0.52); turn(2, -0.55, 1.68, 0.22, 0.55); turn(3, 0.1, 2.5, -0.1, 0.5);
}
const bush = (b: Bricks, x: number, z: number, r: number, n: number, bloom = false) => {
  leafy(b, r, [x, GRASS_Y + r * 0.6, z], GREEN[n % 5]!, [1, 0.85, 1], true);
  leafy(b, r * 0.66, [x + r * 0.8, GRASS_Y + r * 0.42, z + r * 0.2], GREEN[(n + 1) % 5]!);
  if (bloom) for (let i = 0; i < 5; i++) dot(b, 0.075, [x + Math.cos(i * 2.4) * r * 0.75, GRASS_Y + r * (0.95 + 0.3 * rnd(i + n)),
      z + Math.sin(i * 2.4) * r * 0.7], FLOWERS[n % 6]!);
};
function lamp(p: Plot, x: number, z: number): void {
  const { b } = p, y = PAVE_Y, post: Paint = "pine";
  b.rod(0.13, 0.14, [x, y + 0.07, z], post, SATIN, undefined, 0.08, 7); b.rod(0.05, 2.1, [x, y + 1.1, z], post, SATIN, undefined, 0.035, 5);
  bx(b, 0.3, 0.035, 0.035, [x, y + 1.95, z], post, SATIN); b.rod(0.06, 0.08, [x, y + 2.16, z], post, SATIN, undefined, 0.13, 7);
  b.ball(0.16, [x, y + 2.33, z], "glowWarm", { rough: 0.6, glow: 1 }, 1, 7); b.rod(0.2, 0.09, [x, y + 2.5, z], post, SATIN, undefined, 0.05, 8);
  p.obstacles.push([x - 0.1, z - 0.1, x + 0.1, z + 0.1]); p.lights.push([x, z, 3]);
}
/** Seat along x, looking to `s` (1 = south). */
function bench(p: Plot, x: number, z: number, s: 1 | -1): void {
  const { b } = p, y = PAVE_Y;
  for (let i = 0; i < 3; i++) { bx(b, 1.35, 0.04, 0.12, [x, y + 0.42, z + s * i * 0.14], "honey", SATIN);
    if (i < 2) bx(b, 1.35, 0.12, 0.035, [x, y + 0.56 + i * 0.16, z - s * (0.12 + i * 0.02)], "honey", SATIN, [-0.15 * s, 0, 0]); }
  for (const k of [-1, 1]) { bx(b, 0.05, 0.4, 0.34, [x + k * 0.58, y + 0.2, z + s * 0.12], "pine", SATIN);
    bx(b, 0.05, 0.46, 0.05, [x + k * 0.58, y + 0.62, z - s * 0.16], "pine", SATIN); }
  p.obstacles.push(s > 0 ? [x - 0.7, z - 0.25, x + 0.7, z + 0.42] : [x - 0.7, z - 0.42, x + 0.7, z + 0.25]);
}
function bin(p: Plot, x: number, z: number): void {
  p.b.rod(0.17, 0.5, [x, PAVE_Y + 0.25, z], "sage", SATIN, undefined, 0.2, 9).rod(0.22, 0.05, [x, PAVE_Y + 0.52, z], "pine", SATIN, undefined, 0.2, 9);
  p.obstacles.push([x - 0.2, z - 0.2, x + 0.2, z + 0.2]); }
/** A tub with a clipped tree on the pavement. */
function tub(p: Plot, x: number, z: number, n: number): void {
  const { b } = p, y = PAVE_Y;
  b.block(0.5, 0.4, 0.5, x, y, z, n % 2 ? "terracotta" : "linen", {}, 0.06); b.rod(0.03, 0.5, [x, y + 0.6, z], "honey", {}, undefined, 0.03, 6);
  leafy(b, 0.36, [x, y + 1.05, z], GREEN[n % 5]!, [1, 0.95, 1], true);
  p.obstacles.push([x - 0.25, z - 0.25, x + 0.25, z + 0.25]);
}
/** Little rounded car along x, nose to `s`. */
function car(p: Plot, x: number, z: number, s: 1 | -1, colour: Paint, roof: Paint = "porcelain"): void {
  const { b } = p, y = ROAD_Y, X = (dx: number) => x + s * dx;
  b.block(2.3, 0.44, 1.1, x, y + 0.2, z, colour, { rough: 0.35 }, 0.17);
  b.block(1.3, 0.46, 0.98, X(-0.12), y + 0.6, z, "#a9cfe0", { rough: 0.15, pane: 0.1 }, 0.16);
  b.block(1.12, 0.12, 0.94, X(-0.12), y + 1, z, roof, { rough: 0.35 }, 0.06);
  for (const k of [-1, 1]) { bx(b, 0.07, 0.44, 0.03, [X(-0.1), y + 0.82, z + k * 0.485], colour, SATIN);
    for (const q of [-0.68, 0.7]) { b.rod(0.24, 0.2, [X(q), y + 0.24, z + k * 0.48], "charcoal", {}, [PI / 2, 0, 0], 0.24, 9);
      b.rod(0.12, 0.03, [X(q), y + 0.24, z + k * 0.59], "porcelain", SATIN, [PI / 2, 0, 0], 0.12, 6);
      } b.ball(0.085, [X(1.13), y + 0.46, z + k * 0.34], "butter", { glow: 0.5 }, [0.5, 1, 1], 6);
    bx(b, 0.04, 0.1, 0.16, [X(-1.14), y + 0.48, z + k * 0.38], "rose", { glow: 0.3 }); }
  for (const e of [1.1, -1.1]) bx(b, 0.12, 0.1, 0.94, [X(e), y + 0.27, z], "steel", SATIN);
}
/** Shelter with a round sign. */
function stop(p: Plot, x: number, z: number): void {
  const { b } = p, y = PAVE_Y;
  for (const [dx, dz] of [[-1.1, 0], [1.1, 0], [-1.1, 0.7], [1.1, 0.7]] as const) bx(b, 0.06, 1.95, 0.06, [x + dx, y + 0.97, z + dz], "pine", SATIN);
  b.block(2.6, 0.1, 1.15, x, y + 1.95, z + 0.35, "sage", {}, 0.045); b.block(2.1, 1.2, 0.03, x, y + 0.45, z, "#cfe6ec", { rough: 0.15, pane: 0.35 }, 0.01);
  for (let i = 0; i < 2; i++) bx(b, 1.7, 0.04, 0.13, [x, y + 0.42, z + 0.16 + i * 0.15], "honey", SATIN);
  for (const k of [-1, 1]) bx(b, 0.05, 0.4, 0.26, [x + k * 0.7, y + 0.2, z + 0.24], "pine", SATIN);
  b.rod(0.03, 2.2, [x + 1.65, y + 1.1, z + 0.6], "steel", SATIN, undefined, 0.03, 7).rod(0.24, 0.04, [x + 1.65, y + 2.2, z + 0.6], "terracotta", SATIN,
    [PI / 2, 0, 0], 0.24, 14).rod(0.16, 0.05, [x + 1.65, y + 2.2, z + 0.6], "porcelain", SATIN, [PI / 2, 0, 0], 0.16, 12);
  p.obstacles.push([x - 1.2, z - 0.1, x + 1.2, z + 0.75], [x + 1.55, z + 0.5, x + 1.75, z + 0.7]);
}

/** What stands under and between the houses. `at` picks the third of the town (west, middle, east), so that what is off screen costs nothing. */
export function* plantTown(at: (x: number) => Plot): Generator<void, void> {
  const P = (x: number) => at(x);
  /* a foundation under every house that has no ground of its own */
  for (const id of PLACES) {
    if (id === "pool" || id === "travel" || id === "play" || id === "clinic" || id === "market" || id === "garden") continue;
    const [ox, oz] = PLACE_ORIGIN[id], [a, c, d, e] = FOOT[id];
    P(ox).b.block(d - a + 0.3, 0.12, e - c + 0.3, ox + (a + d) / 2, GRASS_Y - 0.02, oz + (c + e) / 2, "linen", {}, 0.03);
    // from the grass up to the pavement in front
    const front = oz + e, edge = front < 30 ? 16.5 : front < 45 ? 38.72 : 58.6;
    if (edge - front > 0.05) P(ox).b.block(d - a, 0.12, edge - front + 0.1, ox + (a + d) / 2, PAVE_Y - 0.125, front + (edge - front) / 2, "#dfcdae", {}, 0.01);
  }
  yield;
  /* lamps along the pavements, on the side of the road */
  for (const x of [-60, -46, -28, -14, 0, 11, 25, 42, 57]) lamp(P(x), x, 18.4);
  for (const x of [-60, -47, -30, -13, 1.6, 16.4, 28.6, 44, 58, 69]) lamp(P(x), x, x === 16.4 || x === 28.6 ? 45.95 : 40.82);
  for (const x of [-28, -12, 2.2, 9.6, 21, 38]) lamp(P(x), x, 60.5);
  for (const z of [29, 35.5, 50, 55.5]) lamp(P(0), z % 2 ? ALLEY_X - 1.42 : ALLEY_X + 1.42, z);
  yield;
  /* the near things of a street */
  bench(P(-20), -20, 22.9, -1); bench(P(16), 16, 22.9, -1); bench(P(-10), -10.5, 46.9, -1); bench(P(24), 24, 46.9, -1); bench(P(48), 48, 22.9, -1);
  bin(P(-18.6), -18.6, 23); bin(P(17.6), 17.6, 23); bin(P(-9), -9, 46.95);
  for (const [i, x] of [-31, -24, -4, 11, 21, 30, 38, 58].entries()) tub(P(x), x, 23.08, i);
  for (const [i, x] of [-29, -19, 0, 10.5, 30, 38, 45].entries()) tub(P(x), x, 46.98, i + 1);
  stop(P(-12), -14.5, 22.55); stop(P(34), 36.5, 46.45);
  car(P(-22), -24, 21.12, -1, "sky"); car(P(27), 27.5, 19.4, 1, "butter"); car(P(50), 52, 21.12, -1, "blush");
  car(P(-17), -17, 44.95, -1, "terracotta"); car(P(-4), -5.5, 44.95, -1, "sage"); car(P(-20), -20, 61.45, 1, "lilac");
  car(P(30), 28, 63.35, -1, "apricot"); car(P(47), 44, 41.8, 1, "#f4f1ea", "sky");
  yield;
  /* narrow strips of grass between houses and pavements */
  for (const [i, [x, z, k]] of ([[-31.2, 25, "round"], [-26, 25.1, "pink"], [-20.6, 25.1, "round"], [-17.2, 25, "tall"], [-13.5, 24.6, "tall"],
        [34, 24.5, "round"], [38.5, 24.4, "pink"], [43.5, 24.5, "round"], [47.4, 24.6, "tall"], [-33, 49.4, "tall"], [-9.9, 49.3, "round"],
        [3.6, 49.4, "tall"], [8, 49.4, "tall"], [21.8, 49.5, "round"], [22.1, 57, "pink"], [-10.1, 57, "tall"], [44.8, 49.5, "pink"],
        [44.9, 56, "round"], [47.6, 36.5, "round"], [47.5, 31, "pink"], [-33.2, 37, "round"], [-33.2, 30, "tall"], [23.8, -4, "round"],
        [23.9, 6, "pink"], [45.9, 9, "tall"], [45.9, 1, "round"]] as const).entries()) tree(P(x).b, x, z, 0.92 + rnd(i) * 0.25, k, i);
  for (const [i, [x, z]] of ([[-29, 24.6], [-23.4, 24.5], [36.2, 24.4], [41, 24.4], [45.6, 24.5], [-14.4, 31], [-14.3, 36], [32.6, 27], [32.5, 34],
        [-10.2, 53], [22, 53.4], [44.6, 53], [23.7, 12], [45.8, 13.6], [4, 25.2], [7.8, 25]] as const).entries()) bush(P(x).b, x, z,
    0.42 + rnd(i) * 0.16, i, i % 3 === 0);
  yield;
  /* groves on the meadows around the town */
  const grove = (x: number, z: number, w: number, d: number, n: number, seed: number, kinds: readonly ("round" | "tall" | "pink")[]) => {
    for (let i = 0; i < n; i++) {
      const u = x + (((i * 0.618 + rnd(seed)) % 1) - 0.5) * w, v = z + (((i + 0.5) / n) - 0.5) * d + (rnd(seed + i * 3) - 0.5) * 1.6;
      tree(P(u).b, u, v, 1 + rnd(seed + i) * 0.55, kinds[i % kinds.length]!, i + seed);
      if (i % 3 === 0) bush(P(u).b, u + 1.7, v + 0.7, 0.5 + rnd(i) * 0.2, i + seed, i % 2 === 0);
    }
  };
  grove(-56, 54, 20, 9, 9, 1, ["round", "tall", "round", "pink"]); yield;
  grove(64, 55, 13, 11, 8, 9, ["round", "tall", "pink", "round"]); yield;
  grove(43, -9, 38, 10, 9, 20, ["tall", "round", "round", "pink"]); grove(-28, -9.5, 13, 8, 5, 33, ["round", "tall"]); yield;
  grove(2, 71, 100, 7, 15, 41, ["round", "pink", "tall", "round"]);
}
