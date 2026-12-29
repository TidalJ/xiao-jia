import * as THREE from "three";
import { sph } from "../../parts/shared/kit";
import { doubleDoor, board, METAL, rnd, SATIN, walls } from "../kit";
import { Bricks, type Finish, type Paint } from "../mesh";
import type { Outside } from "../types";

/* The IT company: a low modern office with a long band of windows, a wooden porch and a garden on the roof. */

type P3 = readonly [number, number, number];

/* ---- small things the clinic and the gym use too ---- */
/** A point on a wall's face: u to the right seen from outside, v up, `out` away from the wall. */
export type At = (u: number, v: number, out: number) => P3;
export const wallAt = (x: number, z: number, ry = 0): At => { const c = Math.cos(ry), s = Math.sin(ry);
  return (u, v, out) => [x + u * c + out * s, v, z - u * s + out * c]; };
/** Plain box on a wall without its back, 10 triangles; 6 without its ends. */
export function slab(b: Bricks, at: At, u1: number, v1: number, u2: number, v2: number, o0: number, o1: number, c: Paint, f: Finish = SATIN,
  ends = true): void {
  b.face([at(u1, v1, o1), at(u2, v1, o1), at(u2, v2, o1), at(u1, v2, o1)], c, f);
  b.face([at(u2, v1, o1), at(u2, v1, o0), at(u2, v2, o0), at(u2, v2, o1)], c, f);
  b.face([at(u1, v1, o0), at(u1, v1, o1), at(u1, v2, o1), at(u1, v2, o0)], c, f);
  if (!ends) return;
  b.face([at(u1, v2, o1), at(u2, v2, o1), at(u2, v2, o0), at(u1, v2, o0)], c, f);
  b.face([at(u1, v1, o0), at(u2, v1, o0), at(u2, v1, o1), at(u1, v1, o1)], c, f);
}
export const flatOn = (b: Bricks, at: At, pts: readonly (readonly [number, number])[], out: number, c: Paint,
  f: Finish = SATIN) => b.face(pts.map(([u, v]) => at(u, v, out)), c, f);
/** Round flat plate on a wall. */
export const disc = (b: Bricks, at: At, u: number, v: number, r: number, out: number, c: Paint, f: Finish = SATIN, n = 12) => flatOn(b, at,
  Array.from({ length: n }, (_, i): [number, number] => [u + r * Math.cos((i * 2 * Math.PI) / n), v + r * Math.sin((i * 2 * Math.PI) / n)]), out, c, f);
/** Box with sharp edges for small and far things, `at` its middle, 12 triangles. */
export const crate = (b: Bricks, w: number, h: number, d: number, at: P3, c: Paint, f: Finish = SATIN,
  rot?: P3) => b.put(new THREE.BoxGeometry(w, h, d), Bricks.at(at, rot), c, f);
/** Tiny ball, 8 triangles with n = 4, 36 with n = 6. */
export const dot = (b: Bricks, r: number, at: P3, c: Paint, f: Finish = {}, n = 4) => b.put(sph(r, n, n > 4 ? 4 : 2), Bricks.at(at), c, f);
/** Sides of the way in, so that nobody looks past the light behind an open door. */
export function reveal(b: Bricks, x: number, w: number, z: number, h: number, c: Paint = "#e3cda8"): void {
  for (const k of [-1, 1]) { const u = x + (k * w) / 2, p: P3[] = [[u, 0, z - 0.9], [u, 0, z - 0.2], [u, h, z - 0.2], [u, h, z - 0.9]];
    b.face(k < 0 ? p.reverse() : p, c, { pane: 0.6 }); }
}
/** Lower band round a house, open at the door. */
export function foot(b: Bricks, x1: number, z1: number, x2: number, z2: number, h: number, c: Paint, door: { x: number; w: number }): void {
  const k = 0.05, f: Finish = {}, front = wallAt(0, z2);
  slab(b, front, x1 - k, 0, door.x - door.w / 2 - 0.12, h, 0, k, c, f); slab(b, front, door.x + door.w / 2 + 0.12, 0, x2 + k, h, 0, k, c, f);
  slab(b, wallAt(0, z1, Math.PI), -x2 - k, 0, k - x1, h, 0, k, c, f);
  slab(b, wallAt(x1, 0, -Math.PI / 2), z1, 0, z2, h, 0, k, c, f); slab(b, wallAt(x2, 0, Math.PI / 2), -z2, 0, -z1, h, 0, k, c, f);
}
/** Flat roof with a raised edge. */
export function flatRoof(b: Bricks, x1: number, z1: number, x2: number, z2: number, y: number, edge: number, c: Paint, top: Paint, cap: Paint): void {
  const t = 0.24, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  b.floor(x1 + 0.1, z1 + 0.1, x2 - 0.1, z2 - 0.1, y + 0.05, top);
  for (const [w, d, x, z] of [[x2 - x1, t, cx, z2 - t / 2], [x2 - x1, t, cx, z1 + t / 2], [t, z2 - z1 - 0.02, x1 + t / 2, cz],
      [t, z2 - z1 - 0.02, x2 - t / 2, cz]] as const) { crate(b, w, edge, d, [x, y - 0.04 + edge / 2, z], c, {});
    b.block(w + 0.08, 0.08, d + 0.08, x, y + edge - 0.05, z, cap, SATIN); }
}
/** Clipped piece of hedge: straight sides, round shoulders. */
export function loaf(b: Bricks, w: number, h: number, d: number, x: number, y: number, z: number, c: Paint): void {
  const e = Math.min(w, h, d) * 0.28, g = new THREE.BufferGeometry(), ix: number[] = [];
  g.setAttribute("position", new THREE.Float32BufferAttribute([[0, 0], [h - e, 0],
        [h, e]].flatMap(([v, i]) => [[-1, 1], [1, 1], [1, -1], [-1, -1]].flatMap(([p, q]) => [p! * (w / 2 - i!), v!, q! * (d / 2 - i!)])), 3));
  for (const r of [0, 4]) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; ix.push(r + i, r + j, r + 4 + j, r + i, r + 4 + j, r + 4 + i); }
  g.setIndex([...ix, 8, 9, 10, 8, 10, 11]); g.computeVertexNormals();
  b.put(g, Bricks.at([x, y, z]), c);
}
export interface Panes { u1: number; u2: number; y: number; h: number; n: number; lit: (i: number) => number; frame?: Paint; glass?: Paint;
  sill?: Paint | null; /** share of the pane a blind covers */ blind?: (i: number) => number; blindColour?: Paint; t?: number }
/** A row of panes in one frame. */
export function panes(b: Bricks, at: At, o: Panes): void {
  const { u1, u2, y, h, n, lit, frame = "porcelain", glass = "#a9cfe0", sill = "porcelain", t = 0.07 } = o, w = (u2 - u1) / n;
  for (let i = 0; i < n; i++) {
    const a = u1 + i * w, c = a + w, L = lit(i), f: Finish = { rough: 0.12, pane: L }, q = Math.min(w, h) * 0.5, m = (a + c) / 2, k = o.blind?.(i) ?? 0;
    flatOn(b, at, [[a, y], [c, y], [c, y + h], [a, y + h]], 0.015, glass, f);
    flatOn(b, at, [[m - q * 0.7, y + h * 0.16], [m - q * 0.3, y + h * 0.16], [m + q * 0.5, y + h * 0.86], [m + q * 0.1, y + h * 0.86]], 0.027, "#cfe6ee", f);
    flatOn(b, at, [[a, y + h * (1 - Math.max(0.08, k))], [c, y + h * (1 - Math.max(0.08, k))], [c, y + h], [a, y + h]], 0.05,
      k ? o.blindColour ?? "linen" : "#86b0c6", { rough: 0.7, pane: L * 0.8 });
    if (i) slab(b, at, a - 0.03, y, a + 0.03, y + h, 0, 0.075, frame, SATIN, false);
  }
  slab(b, at, u1 - t, y - t, u2 + t, y, 0, 0.1, frame); slab(b, at, u1 - t, y + h, u2 + t, y + h + t, 0, 0.1, frame);
  slab(b, at, u1 - t, y, u1, y + h, 0, 0.1, frame, SATIN, false); slab(b, at, u2, y, u2 + t, y + h, 0, 0.1, frame, SATIN, false);
  if (sill) slab(b, at, u1 - t - 0.06, y - t - 0.06, u2 + t + 0.06, y - t + 0.01, 0, 0.2, sill);
}
/** Air box on legs or on brackets; (x, z) its middle, `ry` where its fan looks. */
export function airBox(b: Bricks, x: number, y: number, z: number, ry = 0, w = 0.95): void {
  const at = wallAt(x, z, ry);
  crate(b, w, 0.7, 0.36, [x, y + 0.4, z], "#eceff0", SATIN, [0, ry, 0]); crate(b, w * 0.7, 0.08, 0.3, [x, y + 0.03, z], "steel", SATIN, [0, ry, 0]);
  disc(b, at, -w * 0.15, y + 0.4, 0.25, 0.192, "#5d6b77", SATIN, 14);
  for (const k of [-1, 0, 1]) flatOn(b, at, [[-w * 0.15 - 0.23, y + 0.385 + k * 0.12], [-w * 0.15 + 0.23, y + 0.385 + k * 0.12],
      [-w * 0.15 + 0.23, y + 0.415 + k * 0.12], [-w * 0.15 - 0.23, y + 0.415 + k * 0.12]], 0.204, "steel");
}
/** Rain pipe down a wall. */
export function pipe(b: Bricks, at: At, u: number, h: number, c: Paint = "steel"): void {
  b.rod(0.05, h, at(u, h / 2, 0.09), c, METAL, undefined, 0.05, 6); slab(b, at, u - 0.12, h - 0.16, u + 0.12, h, 0, 0.2, c);
  for (const v of [0.6, h * 0.65]) slab(b, at, u - 0.08, v, u + 0.08, v + 0.05, 0, 0.155, c);
}
/** Clipped green on a trough, with a few flowers. `flowers` null = only green. */
export function greens(b: Bricks, x: number, z: number, w: number, o: { y?: number; d?: number; h?: number; trough?: Paint; th?: number;
    flowers?: readonly Paint[] | null; seed?: number } = {}): void {
  const { y = 0, d = 0.32, h = 0.26, trough = "oak", th = 0.3, flowers = ["blush", "butter", "porcelain"], seed = 1 } = o,
    n = Math.max(1, Math.round(w / 1.1)), s = w / n;
  crate(b, w, th, d, [x, y + th / 2, z], trough);
  for (let i = 0; i < n; i++) loaf(b, s - 0.03, h + 0.04 + 0.1 * rnd(i + seed), d - 0.05, x - w / 2 + (i + 0.5) * s, y + th - 0.03, z,
    i % 2 ? "leaf" : "#7fb56b");
  if (flowers) for (let i = 0; i < n * 2; i++) dot(b, 0.07, [x - w / 2 + ((i + 0.3 + 0.4 * rnd(i * 5 + seed)) * w) / (n * 2),
      y + th + h + 0.03 + 0.04 * rnd(i * 3 + seed), z + (rnd(i + seed) - 0.35) * d * 0.7], flowers[i % flowers.length]!);
}
/** Little tree in the shape of balls on a stem. */
export function ballTree(b: Bricks, x: number, y: number, z: number, h: number, r = 0.4): void {
  b.rod(0.045, h, [x, y + h / 2, z], "honey", {}, undefined, 0.035, 6);
  b.ball(r, [x, y + h, z], "leaf", {}, [1, 0.85, 1], 8); b.ball(r * 0.7, [x + r * 0.5, y + h + r * 0.25, z + r * 0.35], "#7fb56b", {}, 1, 6);
}

/* ---- the office ---- */
const WALL = "#d2dee7", BASE = "#8ea7bb", WOOD = "#cf9f66", DARK = "#4f6a84", LIGHT = "#eef3f5";
const X1 = -8.94, X2 = 8.94, Z1 = -6.14, Z2 = 6.2, H = 2.95, TOP = H + 0.05;

/** Pots, lawn and trees on the roof. */
function roofGreen(b: Bricks): void {
  // green round the deck and beds in front of the room
  greens(b, 5, 5.45, 6.2, { y: TOP, trough: LIGHT, d: 0.5, h: 0.3, seed: 2 }); greens(b, 3.4, -5.45, 8.8, { y: TOP, trough: LIGHT, d: 0.5, h: 0.32, seed: 7 });
  b.block(6.5, 0.1, 4.6, -5, TOP - 0.02, 3.05, "#9cc27f", {}, 0.05);
  for (let i = 0; i < 5; i++) b.face(Array.from({ length: 9 }, (_, k): P3 => [-7.5 + i * 1.12 + 0.36 * Math.cos((k * Math.PI) / 4.5), TOP + 0.095,
        1.3 + 0.16 * Math.sin(i * 2) - 0.32 * Math.sin((k * Math.PI) / 4.5)]), "#efe8da");
  for (const [x, z, c] of [[-6.9, 3.6, "blush"], [-4.4, 3.6, "butter"]] as const) greens(b, x, z, 1.9,
    { y: TOP + 0.05, d: 0.8, th: 0.26, h: 0.18, flowers: [c, "porcelain"], seed: x });
  ballTree(b, -2.5, TOP, 4.2, 0.8, 0.52); ballTree(b, -7.6, TOP, 4.75, 0.55, 0.36);
  // round windows in the roof, air boxes and two strings of lamps
  for (const [z, l] of [[4.1, 0.8], [2.3, 0.4], [0.5, 0.85]] as const) { crate(b, 1.05, 0.16, 1.05, [0.2, TOP + 0.06, z], LIGHT);
    b.put(new THREE.SphereGeometry(0.44, 9, 3, 0, Math.PI * 2, 0, Math.PI / 2), Bricks.at([0.2, TOP + 0.142, z], undefined, [1, 0.42, 1]), "#a9cfe0",
      { rough: 0.12, pane: l }); }
  airBox(b, 0.2, TOP, -3.6, 0); airBox(b, 1.4, TOP, -3.6, 0); crate(b, 2.6, 0.06, 0.9, [0.8, TOP + 0.005, -3.6], "stone");
  for (const [z, zz] of [[-0.3, 4.9], [-4.9, -5.1]] as const) {
    b.rod(0.035, 1.35, [8.4, TOP + 0.66, zz], DARK, SATIN, undefined, 0.035, 6);
    const p = (t: number): P3 => [-1.5 + 9.9 * t, 4.12 + 0.2 * t - 0.9 * t * (1 - t) * (z > -1 ? 0.6 : 1), z + (zz - z) * t];
    for (let i = 0; i < 9; i++) { const a = p(i / 9), c = p((i + 1) / 9), m: P3 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2],
      l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      crate(b, l, 0.018, 0.018, m, DARK, {}, [0, -Math.atan2(c[2] - a[2], c[0] - a[0]), Math.asin((c[1] - a[1]) / l)]);
      if (i) dot(b, 0.085, [a[0], a[1] - 0.08, a[2]], "glowWarm", { glow: 1 }); }
  }
}

/** Deck with a parasol on the roof. */
function terrace(b: Bricks): void {
  // wooden deck with a parasol
  const dx = 5, dz = 1.7; crate(b, 6.4, 0.07, 6.2, [dx, TOP + 0.025, dz], "#dcb27c", {});
  for (let i = 1; i < 13; i++) b.floor(dx - 3.18, dz - 3.1 + i * 0.477 - 0.014, dx + 3.18, dz - 3.1 + i * 0.477 + 0.014, TOP + 0.071, "honey");
  const cx = 5.6, cz = 2.1, py = TOP + 0.06, rim = (i: number, y: number, r: number): P3 => [cx + r * Math.cos((i * Math.PI) / 5), y,
    cz - r * Math.sin((i * Math.PI) / 5)];
  for (let i = 0; i < 10; i++) { const c = i % 2 ? "porcelain" : "#6f97bd"; b.face([rim(i, 4.1, 1.35), rim(i + 1, 4.1, 1.35), [cx, 4.5, cz]], c);
    b.face([rim(i + 1, 4.09, 1.35), rim(i, 4.09, 1.35), [cx, 4.46, cz]], c);
    b.face([rim(i, 3.99, 1.35), rim(i + 1, 3.99, 1.35), rim(i + 1, 4.1, 1.35), rim(i, 4.1, 1.35)], c); }
  b.rod(0.03, 1.45, [cx, py + 0.72, cz], "porcelain", SATIN, undefined, 0.03, 6); dot(b, 0.07, [cx, 4.49, cz], "butter");
  b.rod(0.5, 0.05, [cx, py + 0.5, cz], "porcelain", SATIN, undefined, 0.5, 10);
  for (const [x, z, c] of [[4.55, 2.6, "apricot"], [6.7, 2.5, "butter"], [5.3, 3.3, "sage"], [3, 0.4, "#6f97bd"]] as const) b.ball(0.33,
    [x, py + 0.17, z], c, {}, [1, 0.72, 1], 7);
}

/** The glass room on the roof. */
function penthouse(b: Bricks): void {
  // the room up there, sun panels on it
  const px1 = -8, px2 = -1.6, pz1 = -5.2, pz2 = -0.3, pc = (px1 + px2) / 2, pm = (pz1 + pz2) / 2, ph = 1.12, up = wallAt(pc, pz2),
    dn = wallAt(pc, pz1, Math.PI), side = wallAt(px2, pm, Math.PI / 2);
  crate(b, px2 - px1, ph, pz2 - pz1, [pc, TOP - 0.02 + ph / 2, pm], LIGHT, {});
  panes(b, up, { u1: -2.9, u2: 1.9, y: TOP + 0.24, h: 0.68, n: 5, lit: (i) => [0.9, 0.9, 0.2, 0.8, 0.8][i]!, frame: DARK, sill: null });
  slab(b, up, 2.05, TOP + 0.03, 3.1, TOP + 1.06, 0, 0.06, WOOD);
  panes(b, dn, { u1: -2.9, u2: 1.4, y: TOP + 0.3, h: 0.62, n: 4, lit: (i) => [0.7, 0.15, 0.85, 0.85][i]!, frame: DARK, sill: null });
  slab(b, dn, 1.7, TOP + 0.03, 3.1, TOP + 1.06, 0, 0.06, WOOD);
  panes(b, side, { u1: -1.4, u2: 1.4, y: TOP + 0.1, h: 0.88, n: 3, lit: () => 0.9, frame: DARK, sill: null });
  b.block(px2 - px1 + 0.7, 0.13, pz2 - pz1 + 0.7, pc, TOP + ph - 0.03, pm, WOOD, SATIN, 0.04);
  crate(b, px2 - px1 + 0.5, 0.04, pz2 - pz1 + 0.5, [pc, TOP + ph + 0.11, pm], "#c5ced4", {});
  const ry = TOP + ph + 0.13;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = pc - 2 + i * 2, z = pm - 1.15 + j * 2.2, a = 0.13, w = 1.8, d = 1.5, R: P3 = [a, 0, 0],
      q = (u: number, v: number, l: number): P3 => [x + u, ry + 0.13 - v * Math.sin(a) + l, z + v * Math.cos(a)];
    crate(b, w, 0.05, d, [x, ry + 0.13, z], "steel", SATIN, R);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 2; r++) { const u = -w / 2 + 0.05 + (c * (w - 0.1)) / 4, v = -d / 2 + 0.05 + (r * (d - 0.1)) / 2;
      b.face([q(u + 0.02, v + (d - 0.1) / 2 - 0.02, 0.04), q(u + (w - 0.1) / 4 - 0.02, v + (d - 0.1) / 2 - 0.02, 0.04),
          q(u + (w - 0.1) / 4 - 0.02, v + 0.02, 0.04), q(u + 0.02, v + 0.02, 0.04)], (c + r) % 2 ? "#40618a" : "#4c70a0", { rough: 0.25 }); }
    crate(b, w * 0.8, 0.16, 0.06, [x, ry + 0.06, z - d * 0.36], "steel");
  }
}

export const outside: Outside = (s) => {
  const { b, entry: e } = s, front = wallAt(0, Z2), back = wallAt(0, Z1, Math.PI), left = wallAt(X1, 0, -Math.PI / 2), right = wallAt(X2, 0, Math.PI / 2);
  walls(b, { x1: X1, z1: Z1, x2: X2, z2: Z2, h: H, color: WALL, door: { x: e.x, w: e.w, h: 2.05 } }); foot(b, X1, Z1, X2, Z2, 0.4, BASE, e);
  reveal(b, e.x, e.w, Z2, 2.05);
  /* front: the long band, desks behind it */
  const band = { y: 0.86, h: 1.32, frame: LIGHT, sill: LIGHT, blind: (i: number) => [0, 0.3, 0, 0, 0.42, 0, 0.3, 0][i % 8]!, blindColour: "#e3ecf0" } as const;
  panes(b, front, { ...band, u1: -8.35, u2: -1, n: 8, lit: (i) => [0.9, 0.85, 0.15, 0.95, 0.6, 0.9, 0.1, 0.75][i]! });
  panes(b, front, { ...band, u1: 3.42, u2: 8.35, n: 5, lit: (i) => [0.8, 0.9, 0.2, 0.9, 0.7][i]! });
  for (const [u, k] of [[-7.6, 0], [-5.2, 0], [-4.2, 0], [-2.4, 1], [4.2, 1], [6.35, 0], [7.4, 0]] as const) {
    if (k) for (const [q, hh] of [[-0.16, 0.42], [0.02, 0.62], [0.17, 0.4]] as const) flatOn(b, front,
      [[u, 0.88], [u + q + 0.09, 0.88 + hh * 0.6], [u + q * 1.5, 0.88 + hh], [u + q - 0.09, 0.88 + hh * 0.6]], 0.036 + (q + 0.2) * 0.02,
      q > 0.1 ? "#7fb56b" : "leaf", { pane: 0.25 });
    else { flatOn(b, front, [[u - 0.27, 1.02], [u + 0.27, 1.02], [u + 0.27, 1.4], [u - 0.27, 1.4]], 0.034, "#56697c", { pane: 0.15 });
      flatOn(b, front, [[u - 0.23, 1.06], [u + 0.23, 1.06], [u + 0.23, 1.36], [u - 0.23, 1.36]], 0.045, "#d8f0fb", { pane: 1 });
      flatOn(b, front, [[u - 0.04, 0.87], [u + 0.04, 0.87], [u + 0.04, 1.02], [u - 0.04, 1.02]], 0.034, "#56697c", { pane: 0.15 }); }
  }
  for (const [x, w] of [[(X1 - 0.72) / 2, -0.72 - X1], [(3.12 + X2) / 2, X2 - 3.12]] as const) crate(b, w, 0.2, 0.08, [x, 2.58, Z2 + 0.03], WOOD);
  for (const [x, w, k] of [[-4.65, 7.3, 1], [5.85, 5, 9]] as const) { greens(b, x, Z2 + 0.22, w, { trough: WOOD, th: 0.34, h: 0.2, seed: k });
    s.solid(x, Z2 + 0.22, w, 0.36); }
  /* porch */
  doubleDoor(s, { x: e.x, z: Z2, w: e.w, h: 2.05, color: DARK, frame: DARK, slide: true, solid: 0.05, handle: "steel", lit: 0.95 });
  for (const k of [-1, 1]) {
    const u = e.x + k * 1.32;
    flatOn(b, front, [[u - 0.2, 0.12], [u + 0.2, 0.12], [u + 0.2, 2.22], [u - 0.2, 2.22]], 0.062, "#b9d9e4", { rough: 0.12, pane: 0.9 });
    slab(b, front, u - 0.2, 0.02, u + 0.2, 0.13, 0, 0.08, DARK);
    b.block(0.34, 2.34, 0.42, e.x + k * 1.72, 0, Z2 + 0.15, WOOD, SATIN, 0.05); s.solid(e.x + k * 1.72, Z2 + 0.2, 0.34, 0.36);
    for (const q of [-0.06, 0.06]) flatOn(b, front, [[e.x + k * 1.72 + q - 0.012, 0.04], [e.x + k * 1.72 + q + 0.012, 0.04],
        [e.x + k * 1.72 + q + 0.012, 2.3], [e.x + k * 1.72 + q - 0.012, 2.3]], 0.372, "honey");
    b.rod(0.09, 0.03, [e.x + k * 0.7, 2.325, Z2 + 0.6], "glowWarm", { glow: 1 }, undefined, 0.09, 10);
    crate(b, 0.06, 0.6, 0.06, [e.x + k * 1.3, 2.8, Z2 + 0.24], DARK);
  }
  b.block(4.1, 0.17, 1.04, e.x, 2.335, Z2 + 0.44, WOOD, SATIN, 0.04); crate(b, 4, 0.03, 0.92, [e.x, 2.515, Z2 + 0.43], LIGHT);
  crate(b, 2.7, 0.15, 0.5, [e.x, -0.08, Z2 + 0.25], "#cdb995");
  board(s, e.label, { x: e.x, y: 3.1, z: Z2 + 0.3, w: 3.5, h: 0.86, bg: "#4f7396", fg: "#fffdf6", line: "#a9cbe0", frame: LIGHT, draw: (g, w, h) => {
    g.strokeStyle = "#f3d48a"; g.lineWidth = h * 0.075; g.lineCap = g.lineJoin = "round";
    for (const [cx, d] of [[w * 0.115, 1], [w * 0.885, -1]] as const) { g.beginPath(); g.moveTo(cx + d * h * 0.1, h * 0.3);
      g.lineTo(cx - d * h * 0.12, h * 0.5); g.lineTo(cx + d * h * 0.1, h * 0.7); g.stroke(); }
  } });
  s.light(e.x, Z2 + 0.9, 2.3); s.light(-5, Z2 + 0.8, 1.6); s.light(6, Z2 + 0.8, 1.6);
  /* back and sides */
  panes(b, back, { u1: 2.6, u2: 7.6, y: 1.2, h: 0.95, n: 5, lit: (i) => [0.8, 0.2, 0.7, 0.85, 0.1][i]!, blind: (i) => (i === 1 ? 0.5 : 0),
      frame: LIGHT, sill: LIGHT });
  panes(b, back, { u1: -2.7, u2: -1.2, y: 1.2, h: 0.95, n: 2, lit: () => 0.85, frame: LIGHT, sill: LIGHT });
  panes(b, back, { u1: -8, u2: -4.7, y: 1.2, h: 0.95, n: 3, lit: (i) => [0.1, 0.6, 0.6][i]!, blind: (i) => (i ? 0.3 : 0.6), blindColour: "sky",
      frame: LIGHT, sill: LIGHT });
  slab(b, back, -0.02, 0, 1.18, 2.08, 0, 0.07, LIGHT); slab(b, back, 0.08, 0.02, 1.08, 1.98, 0.02, 0.09, WOOD);
  flatOn(b, back, [[0.3, 1.1], [0.86, 1.1], [0.86, 1.8], [0.3, 1.8]], 0.105, "#b9d9e4", { rough: 0.12, pane: 0.8 });
  dot(b, 0.05, back(0.2, 0.95, 0.13), "brass", METAL); crate(b, 1.7, 0.1, 0.62, [-0.58, 2.27, Z1 - 0.29], WOOD);
  crate(b, 1.3, 0.2, 0.5, [-0.58, -0.02, Z1 - 0.27], "stone");
  dot(b, 0.09, back(1.45, 1.9, 0.12), "glowWarm", { glow: 1 }, 6); s.light(-0.6, Z1 - 0.7, 1.5);
  airBox(b, 3.5, 0.02, Z1 - 0.25, Math.PI); for (const u of [-8.7, 8.7]) pipe(b, back, u, H - 0.1, LIGHT);
  greens(b, -5.1, Z1 - 0.22, 5, { trough: LIGHT, th: 0.28, h: 0.28, seed: 4 }); greens(b, 6.4, Z1 - 0.22, 3.4, { trough: LIGHT, th: 0.28, h: 0.28, seed: 5 });
  crate(b, 17.96, 0.14, 0.06, [0, 2.57, Z1 - 0.02], WOOD);
  for (const [at, k] of [[left, 0], [right, 1]] as const) for (const u of [-3.1, 3.1]) panes(b, at,
    { u1: u - 1.3, u2: u + 1.3, y: 0.86, h: 1.32, n: 2, lit: (i) => [0.85, 0.15, 0.7, 0.9][(i + k + (u > 0 ? 2 : 0)) % 4]!,
      blind: (i) => ((i + k) % 2 ? 0.35 : 0), blindColour: "#e3ecf0", frame: LIGHT, sill: LIGHT });

  /* roof */
  flatRoof(b, X1 - 0.06, Z1 - 0.06, X2 + 0.06, Z2 + 0.06, H, 0.3, WALL, "#c3cfd6", LIGHT);
  penthouse(b);
  terrace(b);
  roofGreen(b);
};
