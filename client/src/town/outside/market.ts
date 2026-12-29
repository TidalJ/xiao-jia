import * as THREE from "three";
import { FOOT } from "../plan";
import { METAL, SATIN, walls } from "../kit";
import { Bricks, type Finish, type Paint } from "../mesh";
import type { Rect } from "../../plan";
import type { Outside, Site } from "../types";
import type { Entry } from "../plan";

/* The supermarket: cream walls, striped awnings, a wavy front board with a basket of fruit on it. */

type P3 = readonly [number, number, number];
const PI = Math.PI;

/* ---- light-weight shapes, also used by the houses next door ---- */

/** A wall to put things on: u runs to the right along it, v is the height, d stands out from it. */
export interface Face { x: number; z: number; ry?: number }
const on = ({ x, z, ry = 0 }: Face) => { const c = Math.cos(ry), s = Math.sin(ry);
  return (u: number, v: number, d: number): P3 => [x + u * c + d * s, v, z - u * s + d * c]; };
/** Box on a wall without its back and its lower side, which nobody sees from above: 8 triangles. */
export function relief(b: Bricks, w: Face, u1: number, v1: number, u2: number, v2: number, d0: number, d1: number, colour: Paint, f: Finish = SATIN): void {
  const p = on(w);
  b.face([p(u1, v1, d1), p(u2, v1, d1), p(u2, v2, d1), p(u1, v2, d1)], colour, f);
  b.face([p(u1, v2, d1), p(u2, v2, d1), p(u2, v2, d0), p(u1, v2, d0)], colour, f);
  b.face([p(u2, v1, d1), p(u2, v1, d0), p(u2, v2, d0), p(u2, v2, d1)], colour, f);
  b.face([p(u1, v1, d0), p(u1, v1, d1), p(u1, v2, d1), p(u1, v2, d0)], colour, f);
}
/** Window: middle u, lower edge v. */
export function pane(b: Bricks, w: Face, u: number, v: number, wd: number, h: number,
  o: { lit?: number; frame?: Paint; glass?: Paint; bars?: readonly [number, number]; sill?: Paint | null; deep?: number; shine?: boolean } = {}): void {
  const { lit = 0.6, frame = "porcelain", glass = "#a9cfe0", bars = [2, 1], sill = "porcelain", deep = 0.09, shine = true } = o, p = on(w),
    a = u - wd / 2, c = u + wd / 2, t = 0.08, g: Finish = { rough: 0.12, pane: lit };
  b.face([p(a, v, 0.014), p(c, v, 0.014), p(c, v + h, 0.014), p(a, v + h, 0.014)], glass, g);
  if (shine) { const q = Math.min(wd, h); b.face([p(a + q * 0.12, v + h * 0.12, 0.026), p(a + q * 0.3, v + h * 0.12, 0.026),
        p(a + q * 0.62, v + h * 0.88, 0.026), p(a + q * 0.44, v + h * 0.88, 0.026)], "#cfe6ee", g); }
  relief(b, w, a - t, v - t, a, v + h + t, 0, deep, frame); relief(b, w, c, v - t, c + t, v + h + t, 0, deep, frame);
  relief(b, w, a, v - t, c, v, 0, deep, frame); relief(b, w, a, v + h, c, v + h + t, 0, deep, frame);
  for (let i = 1; i < bars[0]; i++) { const m = a + (wd * i) / bars[0]; relief(b, w, m - 0.025, v, m + 0.025, v + h, 0, deep * 0.7, frame); }
  for (let i = 1; i < bars[1]; i++) { const m = v + (h * i) / bars[1]; relief(b, w, a, m - 0.025, c, m + 0.025, 0, deep * 0.66, frame); }
  if (sill) relief(b, w, a - t - 0.05, v - t - 0.07, c + t + 0.05, v - t + 0.01, 0, deep + 0.09, sill);
}
/** Flat shape with a thickness, standing upright and facing the street; `at` is the middle of its back. */
export function cutout(b: Bricks, shape: THREE.Shape, t: number, at: P3, colour: Paint, f: Finish = SATIN, seg = 5, rot?: P3): void {
  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: seg });
  b.put(g, Bricks.at(at, rot), colour, f);
}
export function pill(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape(), a = w / 2, c = h / 2;
  s.moveTo(-a + r, -c); s.lineTo(a - r, -c); s.absarc(a - r, -c + r, r, -PI / 2, 0, false); s.lineTo(a, c - r); s.absarc(a - r, c - r, r, 0, PI / 2, false);
  s.lineTo(-a + r, c); s.absarc(-a + r, c - r, r, PI / 2, PI, false); s.lineTo(-a, -c + r); s.absarc(-a + r, -c + r, r, PI, PI * 1.5, false);
  return s;
}
/** Round flat patch, looking up or along the wall `w`. */
export function spot(b: Bricks, at: P3, r: number, colour: Paint, f: Finish = {}, n = 16, w?: Face): void {
  const p = w && on(w);
  b.face(Array.from({ length: n }, (_, i): P3 => { const a = (i / n) * PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
        return p ? p(at[0] + c, at[1] + s, at[2]) : [at[0] + c, at[1], at[2] - s]; }), colour, f);
}
const halves = [[5, 1], [6, 2], [8, 2]].map(([n, m]) => new THREE.SphereGeometry(1, n, m, 0, PI * 2, 0, PI * 0.55));
/** Half ball: fruit, bushes, lamps. `fine` 0..2: 5, 18 or 24 triangles; `front` lets it look at the street. */
export const dome = (b: Bricks, r: number, at: P3, colour: Paint, f: Finish = SATIN, tall = 1, fine: 0 | 1 | 2 = 1,
  front = false): Bricks => b.put(halves[fine]!, Bricks.at(at, front ? [PI / 2, 0, 0] : [0, 0, 0], [r, r * tall, r]), colour, f);
/** Band around the foot of the walls, open at the door. */
export function footing(b: Bricks, [x1, z1, x2, z2]: Rect, y1: number, y2: number, colour: Paint, door: { x: number; w: number }, out = 0.05): void {
  const f: Face = { x: 0, z: z2 }, cz = (z1 + z2) / 2, l = (z2 - z1) / 2;
  relief(b, f, x1 - out, y1, door.x - door.w / 2 - 0.12, y2, 0, out, colour); relief(b, f, door.x + door.w / 2 + 0.12, y1, x2 + out, y2, 0, out, colour);
  relief(b, { x: 0, z: z1, ry: PI }, -x2 - out, y1, -x1 + out, y2, 0, out, colour);
  relief(b, { x: x2, z: cz, ry: PI / 2 }, -l, y1, l, y2, 0, out, colour); relief(b, { x: x1, z: cz, ry: -PI / 2 }, -l, y1, l, y2, 0, out, colour);
}
/** Big characters with air between them, for `draw` of a sign: size and middle as parts of its height, distance as a part of its width. */
export const letters = (rows: readonly (readonly [text: string, size: number, y: number, step: number])[],
  colour: string) => (g: CanvasRenderingContext2D, w: number, h: number): void => {
  g.fillStyle = colour; g.textAlign = "center"; g.textBaseline = "middle";
  for (const [t, size, y, d] of rows) { g.font = `700 ${Math.round(h * size)}px "PingFang TC","PingFang SC","Microsoft JhengHei","Noto Sans TC","WenQuanYi Zen Hei",sans-serif`; [...t].forEach((c, i) => g.fillText(c, w * (0.5 + (i - (t.length - 1) / 2) * d), h * y)); }
};
/** Two glass leaves in a frame that slide aside or turn inwards; the leaves of the kit with fewer triangles. */
export function glassDoor(s: Site, o: { x: number; z: number; w: number; h: number; color: Paint; frame: Paint; glass?: Paint; handle?: Paint;
    solid?: number; lit?: number; slide?: boolean }): void {
  const { b } = s, { x, z, w, h, color, frame, glass = "#b9d9e4", handle = "brass", solid = 0.3, lit = 0.85, slide = false } = o, m = w / 2, f: Face = { x, z };
  for (const k of [-1, 1]) relief(b, f, k * (m + 0.07) - 0.07, 0, k * (m + 0.07) + 0.07, h, -0.24, 0.07, frame);
  relief(b, f, -m - 0.14, h, m + 0.14, h + 0.14, -0.24, 0.07, frame);
  const q = z - 0.9, side = "#e3d3b8"; // the sides of the way in
  b.face([[x - m, 0, z - 0.2], [x - m, 0, q], [x - m, h, q], [x - m, h, z - 0.2]], side);
  b.face([[x + m, 0, q], [x + m, 0, z - 0.2], [x + m, h, z - 0.2], [x + m, h, q]], side);
  b.face([[x - m, h, q], [x + m, h, q], [x + m, h, z - 0.2], [x - m, h, z - 0.2]], side);
  for (const k of [-1, 1] as const) {
    if (slide) s.slide(k * (m - 0.08)); else s.hinge(x + k * m, z - 0.14, -k * 1.45);
    const l = m / 2 - 0.01, t = 0.09;
    for (const ry of slide ? [0] : [0, PI]) {
      const g: Face = { x: x + (k * m) / 2, z: z - 0.14, ry }, p = on(g), q = ry ? -k : k;
      relief(b, g, -l, 0.015, -l + t, h - 0.02, 0, 0.03, color); relief(b, g, l - t, 0.015, l, h - 0.02, 0, 0.03, color);
      relief(b, g, -l + t, 0.015, l - t, h * solid, 0, 0.027, color); relief(b, g, -l + t, h - 0.13, l - t, h - 0.02, 0, 0.027, color);
      b.face([p(-l + t, h * solid, 0.012), p(l - t, h * solid, 0.012), p(l - t, h - 0.13, 0.012), p(-l + t, h - 0.13, 0.012)], glass,
        { rough: 0.12, pane: lit });
      relief(b, g, -q * (l - 0.08) - 0.02, h * 0.38, -q * (l - 0.08) + 0.02, h * 0.62, 0.03, 0.075, handle, METAL);
    }
    s.done();
  }
}
/** Striped cloth, 6 triangles a stripe. */
function cloth(b: Bricks, x: number, y: number, z: number, w: number, out: number, drop: number, n: number, c1: Paint): void {
  const t = w / n, yo = y - drop, f: Finish = { rough: 0.95 };
  for (let i = 0; i < n; i++) {
    const a = x - w / 2 + i * t, c = a + t, col = i % 2 ? "porcelain" : c1;
    b.face([[a, yo, z + out], [c, yo, z + out], [c, y, z], [a, y, z]], col, f);
    b.face([[a, yo, z + out], [a, yo - 0.12, z + out], [a + t * 0.28, yo - 0.2, z + out], [c - t * 0.28, yo - 0.2, z + out], [c, yo - 0.12, z + out],
        [c, yo, z + out]], col, f);
  }
  b.face([[x + w / 2, yo - 0.02, z + out], [x - w / 2, yo - 0.02, z + out], [x - w / 2, y - 0.02, z], [x + w / 2, y - 0.02, z]], "linen", f);
  b.face([[x + w / 2, yo, z], [x + w / 2, y, z], [x + w / 2, yo, z + out]], c1, f);
  b.face([[x - w / 2, yo, z], [x - w / 2, yo, z + out], [x - w / 2, y, z]], c1, f);
}
/** Grey box with a round fan on it. */
export function airBox(b: Bricks, x: number, y: number, z: number, w = 1.3, d = 1, h = 0.7): void {
  b.block(w, h, d, x, y, z, "#e9ebe8", SATIN, 0.06);
  const r = Math.min(w, d) * 0.36;
  spot(b, [x, y + h + 0.012, z], r + 0.06, "steel", METAL, 14); spot(b, [x, y + h + 0.024, z], r, "#6d747a", {}, 14);
  for (let i = 0; i < 3; i++) { const a = (i * PI) / 3 + 0.3, c = Math.cos(a), s = Math.sin(a), q = 0.05;
    b.face([[x - c * r - s * q, y + h + 0.036, z - s * r + c * q], [x + c * r - s * q, y + h + 0.036, z + s * r + c * q],
        [x + c * r + s * q, y + h + 0.036, z + s * r - c * q], [x - c * r + s * q, y + h + 0.036, z - s * r - c * q]], "#aeb6ba", METAL); }
  for (let i = 0; i < 3; i++) relief(b, { x, z: z + d / 2 }, -w * 0.36, y + h * (0.25 + i * 0.2), w * 0.36, y + h * (0.25 + i * 0.2) + 0.05, 0, 0.015, "steel");
}

/* ---- the market ---- */

const RED: Paint = "terracotta", CAP: Paint = "#e0a870", ROOF: Paint = "#dcae95";
const FRUIT: readonly Paint[] = ["#e2574c", "#f0953f", "#f2c94c", "#8fbf5f", "#a884c9", "#ef8fa0"];
const step = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

/** What one sees from the other streets. */
function sidesAndBack(x2: number, x1: number, b: Bricks, back: Face, z1: number, H: number): void {

  /* sides and back */
  for (const side of [{ x: x2, z: 0, ry: PI / 2 }, { x: x1, z: 0, ry: -PI / 2 }]) {
    for (const u of [-4.2, 4.2]) pane(b, side, u, 1.2, 2.2, 1.05, { lit: u > 0 ? 0.7 : 0.35, bars: [3, 1], frame: CAP, sill: null, shine: false });
    spot(b, [0, 2, 0.02], 0.85, "#f0953f", {}, 20, side); spot(b, [0, 2, 0.032], 0.74, "#ffe3b8", {}, 20, side);
    for (let i = 0; i < 6; i++) { const p = on(side), a = (i * PI) / 3 + 0.2, q2 = a + PI / 3 - 0.16, r = 0.64;
      b.face([p(Math.cos(a + 0.45) * 0.1, 2 + Math.sin(a + 0.45) * 0.1, 0.044), p(Math.cos(a) * r, 2 + Math.sin(a) * r, 0.044),
        p(Math.cos((a + q2) / 2) * r * 1.04, 2 + Math.sin((a + q2) / 2) * r * 1.04, 0.044), p(Math.cos(q2) * r, 2 + Math.sin(q2) * r, 0.044)],
        "#f6a94f"); } }
  for (const u of [-7.4, 2.6]) pane(b, back, u, 1.5, 2.2, 0.85, { lit: u > 0 ? 0.4 : 0.1, bars: [3, 1], frame: CAP, sill: null, shine: false });
  relief(b, back, -4.2, 0.02, -0.8, 2.3, 0, 0.05, "steel"); for (let i = 0; i < 4;
    i++) relief(b, back, -4.1, 0.14 + i * 0.54, -0.9, 0.58 + i * 0.54, 0.05, 0.08, "#dfe3e4");
  relief(b, back, 6.4, 0, 7.4, 2, 0, 0.06, "pine"); b.block(0.9, 0.7, 0.36, -8.9, 0.1, z1 - 0.2, "#e9ebe8", SATIN);
  for (const x of [x1 + 0.5, x2 - 0.5]) b.rod(0.06, H - 0.1, [x, H / 2, z1 - 0.07], "sage", SATIN, undefined, 0.06, 6);
}

/** Lights, stairs and machines on the roof. */
function roofThings(b: Bricks, R: number): void {
  // beds of vegetables, round lights, air boxes, the way up
  for (let i = 0; i < 3; i++) {
    const x = -7.6 + i * 2.7, z = 4.4;
    relief(b, { x, z: z - 0.475 }, -1.1, R, 1.1, R + 0.32, 0, 0.95, "oak");
    relief(b, { x, z: z - 0.475, ry: PI }, -1.1, R, 1.1, R + 0.32, 0, 0.001, "oak"); b.floor(x - 1.0, z - 0.4, x + 1.0, z + 0.4, R + 0.333, "soil");
    for (let j = 0; j < 4; j++) { const u = x - 0.75 + j * 0.5, v = z + (j % 2 ? 0.15 : -0.15);
      dome(b, 0.27, [u, R + 0.36, v], i === 1 ? "#a8c46c" : j % 2 ? "leaf" : "#7fb56b", {});
      if (i !== 1) for (const g of [0.1, -0.12]) dome(b, 0.09, [u + g, R + 0.54, v + 0.1], i ? "#f0953f" : "#e2574c", SATIN, 1.4, 0); }
  }
  for (const x of [4.6, 7.4]) { b.rod(0.82, 0.24, [x, R + 0.12, 4.3], "cream", {}, undefined, 0.82, 12);
    b.put(new THREE.SphereGeometry(0.7, 12, 2, 0, PI * 2, 0, PI / 2), Bricks.at([x, R + 0.24, 4.3], [0, 0, 0], [1, 0.6, 1]), "#bcdfe6",
      { rough: 0.12, pane: 0.75 }); }
  airBox(b, -7.6, R, -5.6, 1.7, 1.3, 0.85); airBox(b, -5.2, R, -5.6, 1.7, 1.3, 0.85);
  b.block(2.2, 1.7, 1.9, 7.6, R, -5.5, "cream", {}, 0.05); b.block(2.5, 0.16, 2.2, 7.6, R + 1.7, -5.5, RED, {}, 0.06);
  relief(b, { x: 7.6, z: -4.55 }, -0.4, R + 0.05, 0.4, R + 1.5, 0, 0.05, "pine");
  for (const x of [0.6, 1.6]) { b.rod(0.12, 0.6, [x, R + 0.3, -5.8], "steel", METAL, undefined, 0.12, 8);
    b.rod(0.22, 0.14, [x, R + 0.64, -5.8], "steel", METAL, undefined, 0.05, 8); }
}

/** The long glass roof in the middle. */
function glasshouse(R: number, b: Bricks): void {
  // a long glass roof in the middle
  const [gx, gz, gw, gd, gy, gh] = [-0.6, -0.9, 10.4, 1.75, R + 0.42, 0.95];
  b.block(gw + 0.24, 0.44, gd * 2 + 0.24, gx, R - 0.01, gz, "cream", {}, 0.05);
  for (let i = 0; i < 6; i++) {
    const a = gx - gw / 2 + (gw * i) / 6 + 0.06, c = a + gw / 6 - 0.12, y = gy + 0.02;
    b.face([[a, y, gz + gd], [c, y, gz + gd], [c, y + gh, gz], [a, y + gh, gz]], i % 2 ? "#a9d3de" : "#bcdfe6",
      { rough: 0.12, pane: 0.5 + ((i * 7) % 5) * 0.1 });
    b.face([[c, y, gz - gd], [a, y, gz - gd], [a, y + gh, gz], [c, y + gh, gz]], "#a9d3de", { rough: 0.12, pane: 0.6 });
  }
  for (let i = 0; i <= 6; i++) { const m = gx - gw / 2 + (gw * i) / 6, a = m - 0.07, c = m + 0.07, y = gy + 0.05;
    b.face([[a, y, gz + gd + 0.05], [c, y, gz + gd + 0.05], [c, y + gh, gz], [a, y + gh, gz]], "porcelain", SATIN);
    b.face([[c, y, gz - gd - 0.05], [a, y, gz - gd - 0.05], [a, y + gh, gz], [c, y + gh, gz]], "porcelain", SATIN); }
  b.box(gw + 0.2, 0.12, 0.2, [gx, gy + gh + 0.05, gz], "porcelain", SATIN, 0.04);
  for (const k of [-1, 1]) { const x = gx + (k * gw) / 2, t: P3[] = [[x, gy, gz + k * gd], [x, gy, gz - k * gd], [x, gy + gh, gz]]; b.face(t, "porcelain"); }
}

/** Light slabs in front of the shop. */
function pavement(b: Bricks, x1: number, z2: number, x2: number, e: Entry): void {

  /* paving in front of it */
  const zp = 9.45, py = -0.026;
  b.floor(x1 - 0.2, z2 - 0.05, x2 + 0.2, zp, py, "#efdcbd", { rough: 0.95 });
  for (const x of [x1 - 0.24, x2 + 0.24]) relief(b, { x, z: z2 - 0.05 }, -0.06, -0.2, 0.06, -0.01, 0, zp - z2 + 0.05, "#efe6d3");
  for (let i = 1; i < 15; i++) { const x = x1 - 0.2 + ((x2 - x1 + 0.4) * i) / 15; b.floor(x - 0.012, z2, x + 0.012, zp, py + 0.007, "#d6bd96"); }
  b.floor(x1 - 0.2, 8.6, x2 + 0.2, 8.624, py + 0.008, "#d6bd96");
  b.floor(e.x - 0.95, 8.0, e.x + 0.95, 8.95, py + 0.016, "pine"); b.floor(e.x - 0.85, 8.1, e.x + 0.85, 8.85, py + 0.026, "#7ea692");
}

/** The basket of fruit above the name. */
function basket(z2: number, b: Bricks, e: Entry): void {
  const by = 5.2, bz = z2 - 0.2, oval: P3 = [1, 1, 0.62];
  b.put(new THREE.CylinderGeometry(0.92, 0.7, 0.56, 14), Bricks.at([e.x, by + 0.27, bz], [0, 0, 0], oval), "#c58f55", {}, (c, _x, y) => {
      c.multiplyScalar(0.92 + y * 0.35); });
  for (const y of [0.17, 0.35]) b.put(new THREE.CylinderGeometry(0.75 + y * 0.42, 0.74 + y * 0.42, 0.07, 14, 1, true),
    Bricks.at([e.x, by + y, bz], [0, 0, 0], oval), "#e3b77c");
  b.put(new THREE.CylinderGeometry(0.99, 0.97, 0.12, 14), Bricks.at([e.x, by + 0.56, bz], [0, 0, 0], oval), "#dca765");
  b.put(new THREE.TorusGeometry(0.9, 0.055, 5, 10, PI), Bricks.at([e.x, by + 0.6, bz], [0, 0, 0], [1, 0.66, 1]), "#dca765");
  for (const [x, y, z, r, c] of [[-0.5, 0.66, 0.1, 0.33, "#e2574c"], [0.08, 0.7, 0.18, 0.31, "#f0953f"], [0.58, 0.64, 0.08, 0.27, "#8fbf5f"],
      [-0.16, 0.78, -0.2, 0.32, "#f2c94c"], [0.36, 0.78, -0.18, 0.28, "#a884c9"]] as const) b.ball(r, [e.x + x, by + y, bz + z], c, SATIN, 1, 7);
  b.box(0.2, 0.05, 0.1, [e.x - 0.42, by + 1.0, bz + 0.12], "leaf", {}, 0.02, [0, 0.4, 0.4]);
}

/** The big name over the door. */
function signAbove(b: Bricks, e: Entry, zf: number, s: Site): void {

  /* the sign and the basket */
  const lit: Finish = { rough: 0.6, glow: 0.35 };
  cutout(b, pill(4.7, 1.34, 0.5), 0.07, [e.x, 4.0, zf], "porcelain", SATIN, 3);
  cutout(b, pill(4.5, 1.14, 0.42), 0.05, [e.x, 4.0, zf + 0.07], "#c8573f", lit, 3);
  s.sign("", 3.1, 1.02, [e.x, 4.0, zf + 0.135], { bg: "#c8573f", fg: "#fffaf0", draw: letters([["超市", 0.84, 0.53, 0.4]], "#fffaf0") });
  // over the seam between the written face and the plate
  for (const [dx, dy, p, q] of [[-1.55, 0, 0.04, 0.55], [1.55, 0, 0.04, 0.55], [0, 0.51, 1.5, 0.035], [0, -0.51, 1.5, 0.035]] as const) {
    const x = e.x + dx, y = 4.0 + dy, z = zf + 0.145;
    b.face([[x - p, y - q, z], [x + p, y - q, z], [x + p, y + q, z], [x - p, y + q, z]], "#c8573f", lit); }
  for (const k of [-1, 1]) { dome(b, 0.17, [e.x + k * 1.86, 3.97, zf + 0.12], k < 0 ? "#f2c94c" : "#8fbf5f", { rough: 0.5, glow: 0.2 }, 0.5, 2, true);
    b.box(0.13, 0.06, 0.04, [e.x + k * 1.86 + 0.05, 4.19, zf + 0.14], "leaf", { glow: 0.15 }, 0.01, [0, 0, 0.5]); }
}

export const outside: Outside = (s) => {
  const { b, entry: e } = s, [x1, z1, x2, z2] = FOOT.market, H = 3.72, R = 3.3, w: Face = { x: 0, z: z2 }, back: Face = { x: 0, z: z1, ry: PI };

  /* walls, a wavy board on the front */
  walls(b, { x1, z1, x2, z2, h: H, y: -0.16, color: "cream", door: { x: e.x, w: e.w, h: 2.1 } });
  footing(b, FOOT.market, -0.16, 0.42, "sage", e);
  b.block(x2 - x1 - 0.1, 0.13, z2 - z1 - 0.1, 0, -0.16, (z1 + z2) / 2, "sand");
  const top = (x: number) => { const d = Math.abs(x - e.x);
    return 3.86 + 0.98 * step((3.75 - d) / 1.5) + 0.26 * Math.max(0, 1 - (d / 2.5) ** 2) + 0.2 * step(1 - Math.abs(Math.abs(x - 0.6) - 8.2) / 1.7); };
  const N = 40, zf = z2 + 0.05, zb = z2 - 0.28, X = (i: number) => x1 - 0.04 + ((x2 - x1 + 0.08) * i) / N;
  for (let i = 0; i < N; i++) {
    const a = X(i), c = X(i + 1), p = top(a), q = top(c), t = 0.13;
    b.face([[a, 3.2, zf], [c, 3.2, zf], [c, q, zf], [a, p, zf]], "cream"); b.face([[c, 3.2, zb], [a, 3.2, zb], [a, p, zb], [c, q, zb]], "cream");
    b.face([[a, p - 0.02, zf + 0.07], [c, q - 0.02, zf + 0.07], [c, q + t, zf + 0.05], [a, p + t, zf + 0.05]], CAP, SATIN);
    b.face([[a, p + t, zf + 0.05], [c, q + t, zf + 0.05], [c, q + t, zb - 0.05], [a, p + t, zb - 0.05]], CAP, SATIN);
    b.face([[c, q - 0.02, zb - 0.05], [a, p - 0.02, zb - 0.05], [a, p + t, zb - 0.05], [c, q + t, zb - 0.05]], CAP, SATIN);
  }
  for (const [x, k] of [[X(0), -1], [X(N), 1]] as const) b.block(0.1, top(x) + 0.12 - 3.2, 0.42, x + k * 0.03, 3.2, (zf + zb) / 2, CAP, SATIN);
  b.block(x2 - x1 + 0.16, 0.1, 0.14, 0, 3.13, z2 + 0.04, CAP, SATIN);
  for (const x of [x1 + 0.11, x2 - 0.11]) b.block(0.36, 0.11, z2 - z1 - 0.2, x, H - 0.01, (z1 + z2) / 2 - 0.1, CAP, SATIN);
  b.block(x2 - x1 + 0.14, 0.12, 0.36, 0, H - 0.01, z1 + 0.11, CAP, SATIN);
  signAbove(b, e, zf, s);
  basket(z2, b, e);

  /* shop windows with goods, awnings, crates */
  const shop = (u: number, wd: number, no: number) => {
    const y = 0.5, h = 1.66, warm: Finish = { rough: 0.6, glow: 0.22 };
    pane(b, w, u, y, wd, h, { lit: 0.85, bars: [1, 1], frame: CAP, glass: no % 2 ? "#c4dfe6" : "#cfe4dc", sill: null, deep: 0.17, shine: false });
    relief(b, w, u - wd / 2, y + 0.78, u + wd / 2, y + 0.84, 0, 0.15, "oak", warm);
    const n = 6;
    for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) {
      const v = y + row * 0.84 + 0.005, m = u - wd / 2 + (wd * (i + 0.5)) / n, k = (i + no * 2 + row * 3) % 4, c = FRUIT[(i * 5 + no + row * 2) % 6]!;
      // front and top are all one sees of them
      const thing = (p: number, q: number, y1: number, y2: number, d: number, col: Paint) => {
        b.face([[p, y1, z2 + d], [q, y1, z2 + d], [q, y2, z2 + d], [p, y2, z2 + d]], col, warm);
        b.face([[p, y2, z2 + d], [q, y2, z2 + d], [q, y2, z2 + 0.02], [p, y2, z2 + 0.02]], col, warm); };
      if (k === 0) { thing(m - 0.15, m + 0.15, v, v + 0.46, 0.12, c); spot(b, [m, v + 0.24, 0.133], 0.09, "porcelain", warm, 6, w); }
      else if (k === 1) { thing(m - 0.09, m + 0.09, v, v + 0.36, 0.12, c); thing(m - 0.04, m + 0.04, v + 0.36, v + 0.52, 0.1, "porcelain"); }
      else if (k === 2) { spot(b, [m - 0.05, v + 0.13, 0.12], 0.13, c, warm, 8, w);
        spot(b, [m + 0.12, v + 0.11, 0.105], 0.11, FRUIT[(i + 2) % 6]!, warm, 8, w);
        if (row === 0) spot(b, [m + 0.04, v + 0.32, 0.09], 0.12, c, warm, 8, w); }
      else { thing(m - 0.17, m + 0.17, v, v + 0.2, 0.13, c); thing(m - 0.13, m + 0.13, v + 0.2, v + 0.38, 0.12, FRUIT[(i + no + 1) % 6]!); }
    }
    cloth(b, u, 2.9, z2, wd + 0.46, 0.72, 0.46, 9, RED);
  };
  const crate = (x: number, no: number) => {
    const wd = 1.5, z = z2 + 0.07, f: Face = { x, z };
    relief(b, f, -wd / 2 + 0.05, -0.02, wd / 2 - 0.05, 0.16, 0, 0.28, "walnut"); relief(b, f, -wd / 2, 0.14, wd / 2, 0.42, 0, 0.32, "oak");
    for (const v of [0.2, 0.31]) relief(b, f, -wd / 2 - 0.02, v, wd / 2 + 0.02, v + 0.06, 0.3, 0.335, "honey");
    for (let i = 0; i < 8; i++) dome(b, 0.115, [x - 0.61 + i * 0.174, 0.42 + (i % 2) * 0.03, z + (i % 2 ? 0.09 : 0.21)],
      FRUIT[(no * 2 + (i > 3 ? 1 : 0)) % 6]!, SATIN, 1.1, 0);
    s.solid(x, z2 + 0.2, wd, 0.4);
  };
  [-8.45, -5.27, -2.09].forEach((u, i) => shop(u, 2.56, i)); [5, 8.35].forEach((u, i) => shop(u, 2.7, i + 3));
  [-8.45, -5.27, 5, 8.35].forEach(crate);
  for (const u of [-10.1, -6.86, -3.68, -0.42, 3.22, 6.68, 10.1]) { relief(b, w, u - 0.16, 0.4, u + 0.16, 3.13, 0, 0.06, "#f3e2c8"); }

  /* the door */
  glassDoor(s, { x: e.x, z: z2, w: e.w, h: 2.1, color: "pine", slide: true, frame: CAP, handle: "porcelain", solid: 0.22 });
  cloth(b, e.x, 3.1, z2, 3.3, 0.95, 0.55, 9, "pine");
  for (const k of [-1, 1]) {
    const x = e.x + k * 1.78;
    b.rod(0.15, 0.32, [x, 0.14, z2 + 0.2], RED, {}, undefined, 0.19, 8); dome(b, 0.24, [x, 0.38, z2 + 0.2], "leafDark", {}, 1.1, 2);
    dome(b, 0.19, [x, 0.6, z2 + 0.2], "leaf", {}, 1.3, 2);
    s.solid(x, z2 + 0.2, 0.4, 0.4);
  }
  pavement(b, x1, z2, x2, e);

  /* the roof */
  const f = 0.6, q = 0.09;
  b.floor(x1 + 0.2, z1 + 0.2, x2 - 0.2, z2 - 0.26, R, ROOF, { rough: 0.95 });
  for (const [a, c, d, g] of [[x1 + f, z1 + f, x2 - f, z1 + f + q], [x1 + f, z2 - f - q - 0.2, x2 - f, z2 - f - 0.2],
      [x1 + f, z1 + f, x1 + f + q, z2 - f - 0.2], [x2 - f - q, z1 + f, x2 - f, z2 - f - 0.2]] as const) b.floor(a, c, d, g,
    R + (d - a > 1 ? 0.012 : 0.02), "#f3d9c6");
  glasshouse(R, b);
  roofThings(b, R);
  sidesAndBack(x2, x1, b, back, z1, H);

  s.light(e.x, z2 + 0.9, 2.6); s.light(-6.8, z2 + 0.7, 2.2); s.light(6.7, z2 + 0.7, 2.2);
};
