import * as THREE from "three";
import { lathe, torus } from "../parts/shared/kit";
import { Bricks, type Finish, type Paint } from "./mesh";
import type { Site } from "./types";

/* ------------------------------------------------------------------ */
/* Walls, roofs, windows, doors and small things for the outsides.     */
/* Everything stands in the place's own axes, floor at 0, street +z.    */
/* ------------------------------------------------------------------ */

type P3 = readonly [number, number, number];
const PI = Math.PI;
/** Steady "random" number 0..1. */
export const rnd = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
export const SATIN: Finish = { rough: 0.5 };
export const GLOSS: Finish = { rough: 0.2 };
export const METAL: Finish = { rough: 0.35, metal: 0.6 };

export interface Wall { x1: number; z1: number; x2: number; z2: number; /** top */ h: number; y?: number; color: Paint;
  /** hole in the front wall */ door?: { x: number; w: number; h: number }; /** lower band all round */ base?: { h: number; color: Paint;
    out?: number }; t?: number }
/** Four walls, open at the door. */
export function walls(b: Bricks, o: Wall): void {
  const { x1, z1, x2, z2, h, color, door, t = 0.22, y = 0 } = o, w = x2 - x1, d = z2 - z1, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  b.block(w, h - y, t, cx, y, z1 + t / 2, color);
  b.block(t, h - y, d - 0.02, x1 + t / 2, y, cz, color);
  b.block(t, h - y, d - 0.02, x2 - t / 2, y, cz, color);
  const front = (a: number, c: number, y0: number, y1: number, tt = t, zz = z2 - t / 2, col = color) => {
    if (c - a > 0.02) b.block(c - a, y1 - y0, tt, (a + c) / 2, y0, zz, col); };
  if (door) {
    const a = door.x - door.w / 2, c = door.x + door.w / 2;
    front(x1, a, y, h); front(c, x2, y, h); front(a - 0.02, c + 0.02, door.h, h);
    // the light inside, seen through the open door
    b.face([[a, 0, z2 - 0.9], [c, 0, z2 - 0.9], [c, door.h, z2 - 0.9], [a, door.h, z2 - 0.9]], "#e9cfa6", { pane: 0.8 });
    b.floor(a, z2 - 0.9, c, z2, 0.004, "sand");
  } else front(x1, x2, y, h);
  if (o.base) {
    const { h: bh, color: bc, out = 0.05 } = o.base, k = out;
    b.block(w + 2 * k, bh, 0.12, cx, y, z1 + 0.06 - k, bc); b.block(0.12, bh, d + 2 * k, x1 + 0.06 - k, y, cz, bc);
    b.block(0.12, bh, d + 2 * k, x2 - 0.06 + k, y, cz, bc);
    if (door) { front(x1 - k, door.x - door.w / 2 - 0.12, y, y + bh, 0.12, z2 - 0.06 + k, bc);
      front(door.x + door.w / 2 + 0.12, x2 + k, y, y + bh, 0.12, z2 - 0.06 + k, bc); } else front(x1 - k, x2 + k, y, y + bh, 0.12, z2 - 0.06 + k, bc);
  }
}

export interface Win { x: number; /** lower edge */ y: number; z: number; w: number; h: number; ry?: number; frame?: Paint; glass?: Paint;
  /** 0..1 light in the evening */ lit?: number; bars?: [number, number]; sill?: Paint | null; shutters?: Paint; box?: boolean; arch?: boolean }
/** A window on a wall: (x, z) on the wall's face, `ry` the way it looks (0 = street). */
export function win(b: Bricks, o: Win): void {
  const { x, y, z, w, h, ry = 0, frame = "porcelain", glass = "#a9cfe0", lit = 0.6, bars = [2, 1], sill = "porcelain" } = o;
  const c = Math.cos(ry), s = Math.sin(ry), at = (dx: number, dy: number, dz: number): P3 => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c],
    R: P3 = [0, ry, 0], f = 0.075;
  b.box(w, h, 0.03, at(0, h / 2, 0.012), glass, { rough: 0.12, pane: lit }, 0.004, R);
  // a light stripe across the pane
  const q = Math.min(w, h) * 0.5;
  b.face([at(-q * 0.62, h * 0.24, 0.031), at(-q * 0.3, h * 0.24, 0.031), at(q * 0.36, h * 0.8, 0.031), at(q * 0.04, h * 0.8, 0.031)], "#cfe6ee",
    { rough: 0.12, pane: lit });
  for (const k of [-1, 1]) b.box(f, h + f, 0.09, at((k * w) / 2, h / 2, 0.03), frame, SATIN, 0.015, R);
  for (const k of [0, 1]) b.box(w + f, f, 0.09, at(0, k * h, 0.03), frame, SATIN, 0.015, R);
  for (let i = 1; i < bars[0]; i++) b.box(0.045, h, 0.06, at(-w / 2 + (w * i) / bars[0], h / 2, 0.028), frame, SATIN, 0.01, R);
  for (let i = 1; i < bars[1]; i++) b.box(w, 0.045, 0.06, at(0, (h * i) / bars[1], 0.028), frame, SATIN, 0.01, R);
  if (o.arch) b.box(w + 0.24, 0.1, 0.12, at(0, h + 0.1, 0.05), frame, SATIN, 0.03, R);
  if (sill) b.box(w + 0.22, 0.07, 0.2, at(0, -0.06, 0.08), sill, SATIN, 0.02, R);
  if (o.shutters) for (const k of [-1, 1]) { b.box(0.3, h + 0.04, 0.05, at(k * (w / 2 + 0.21), h / 2, 0.03), o.shutters, {}, 0.02, R);
    for (let i = 0; i < 4; i++) b.box(0.22, 0.03, 0.02, at(k * (w / 2 + 0.21), h * (0.2 + i * 0.2), 0.06), o.shutters, SATIN, 0.008, R); }
  if (o.box) {
    b.box(w * 0.94, 0.16, 0.2, at(0, -0.14, 0.16), "terracotta", {}, 0.04, R);
    const n = Math.max(3, Math.round(w / 0.24));
    for (let i = 0; i < n; i++) { const u = -w * 0.4 + (w * 0.8 * i) / (n - 1);
      b.ball(0.095, at(u, 0, 0.17), i % 2 ? "leaf" : "leafDark", {}, [1, 0.8, 1], 7);
      b.ball(0.05, at(u + 0.03, 0.09, 0.2), (["blush", "butter", "porcelain", "rose"] as const)[i % 4]!, {}, 1, 6); }
  }
}

export interface Roof { x1: number; z1: number; x2: number; z2: number; /** height of the wall top */ y: number;
  /** how high the ridge is above it */ h: number; /** the ridge runs along */ ridge?: "x" | "z"; over?: number; color: Paint; color2?: Paint;
  /** wall colour of the triangles */ gable?: Paint; trim?: Paint; rows?: number }
/** One sloping side made of rows of tiles: from the low edge a-b up to the high edge c-d (all four corners given, a below d). */
function slope(b: Bricks, a: P3, a2: P3, d: P3, d2: P3, rows: number, c1: Paint, c2: Paint): void {
  const A = new THREE.Vector3(...a), A2 = new THREE.Vector3(...a2), D = new THREE.Vector3(...d), D2 = new THREE.Vector3(...d2);
  const n = new THREE.Vector3().subVectors(A2, A).cross(new THREE.Vector3().subVectors(D, A)).normalize();
  const P = (u: number, v: number, lift: number) => { const p = A.clone().lerp(D, v).lerp(A2.clone().lerp(D2, v), u).addScaledVector(n, lift);
    return [p.x, p.y, p.z] as P3; };
  for (let i = 0; i < rows; i++) {
    const v0 = i / rows, v1 = Math.min(1, (i + 1.12) / rows), c = i % 2 ? c2 : c1, t = 0.085;
    b.face([P(0, v0, t), P(1, v0, t), P(1, v1, 0.02), P(0, v1, 0.02)], c, { rough: 0.8 });
    b.face([P(0, v0, 0), P(1, v0, 0), P(1, v0, t), P(0, v0, t)], c, { rough: 0.8 });
    b.face([P(0, v0, 0), P(0, v0, t), P(0, v1, 0.02), P(0, v1, 0)], c, { rough: 0.8 });
    b.face([P(1, v0, t), P(1, v0, 0), P(1, v1, 0), P(1, v1, 0.02)], c, { rough: 0.8 });
  }
}
/** Two slopes and two triangles. */
export function gable(b: Bricks, o: Roof): void {
  const { x1, z1, x2, z2, y, h, ridge = "x", over = 0.45, color, color2 = color, gable: g = "cream", trim = "porcelain", rows = 7 } = o,
    k = over * (h / ((ridge === "x" ? z2 - z1 : x2 - x1) / 2));
  if (ridge === "x") {
    const m = (z1 + z2) / 2, xa = x1 - over, xb = x2 + over;
    slope(b, [xa, y - k, z2 + over], [xb, y - k, z2 + over], [xa, y + h, m], [xb, y + h, m], rows, color, color2);
    slope(b, [xb, y - k, z1 - over], [xa, y - k, z1 - over], [xb, y + h, m], [xa, y + h, m], rows, color, color2);
    b.face([[x2 - 0.02, y, z2], [x2 - 0.02, y, z1], [x2 - 0.02, y + h - 0.05, m]], g);
    b.face([[x1 + 0.02, y, z1], [x1 + 0.02, y, z2], [x1 + 0.02, y + h - 0.05, m]], g);
    b.rod(0.09, xb - xa + 0.06, [(xa + xb) / 2, y + h + 0.05, m], color2, { rough: 0.8 }, [0, 0, PI / 2], 0.09, 8);
    const len = Math.hypot(z2 - m + over, h + k), ang = Math.atan2(h + k, z2 - m + over);
    for (const x of [xa, xb]) for (const s of [1, -1]) b.box(0.07, 0.17, len, [x, y + (h - k) / 2, m + (s * (z2 - m + over)) / 2], trim, SATIN, 0.02,
      [s * ang, 0, 0]);
  } else {
    const m = (x1 + x2) / 2, za = z1 - over, zb = z2 + over;
    slope(b, [x2 + over, y - k, zb], [x2 + over, y - k, za], [m, y + h, zb], [m, y + h, za], rows, color, color2);
    slope(b, [x1 - over, y - k, za], [x1 - over, y - k, zb], [m, y + h, za], [m, y + h, zb], rows, color, color2);
    b.face([[x1, y, z2 - 0.02], [x2, y, z2 - 0.02], [m, y + h - 0.05, z2 - 0.02]], g);
    b.face([[x2, y, z1 + 0.02], [x1, y, z1 + 0.02], [m, y + h - 0.05, z1 + 0.02]], g);
    b.rod(0.09, zb - za + 0.06, [m, y + h + 0.05, (za + zb) / 2], color2, { rough: 0.8 }, [PI / 2, 0, 0], 0.09, 8);
    const len = Math.hypot(x2 - m + over, h + k), ang = Math.atan2(h + k, x2 - m + over);
    for (const z of [za, zb]) for (const s of [1, -1]) b.box(len, 0.17, 0.07, [m + (s * (x2 - m + over)) / 2, y + (h - k) / 2, z], trim, SATIN, 0.02,
      [0, 0, -s * ang]);
  }
}
/** Four slopes; the ridge runs along the longer side. */
export function hip(b: Bricks, o: Omit<Roof, "ridge" | "gable">): void {
  const { y, h, over = 0.5, color, color2 = color, rows = 7 } = o, x1 = o.x1 - over, x2 = o.x2 + over, z1 = o.z1 - over, z2 = o.z2 + over,
    wide = x2 - x1 >= z2 - z1, r = Math.min(x2 - x1, z2 - z1) / 2;
  const p: P3 = wide ? [x1 + r, y + h, (z1 + z2) / 2] : [(x1 + x2) / 2, y + h, z1 + r],
    q: P3 = wide ? [x2 - r, y + h, (z1 + z2) / 2] : [(x1 + x2) / 2, y + h, z2 - r];
  const A: P3 = [x1, y, z2], B: P3 = [x2, y, z2], C: P3 = [x2, y, z1], D: P3 = [x1, y, z1];
  if (wide) { slope(b, A, B, p, q, rows, color, color2); slope(b, C, D, q, p, rows, color, color2); slope(b, B, C, q, q, rows, color, color2);
    slope(b, D, A, p, p, rows, color, color2); }
  else { slope(b, A, B, q, q, rows, color, color2); slope(b, C, D, p, p, rows, color, color2); slope(b, B, C, q, p, rows, color, color2);
    slope(b, D, A, p, q, rows, color, color2); }
  const bar = (u: P3, v: P3) => { const a = new THREE.Vector3(...u), c = new THREE.Vector3(...v), l = a.distanceTo(c); if (l < 0.05) return;
    const m = new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.05, 0)),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.sub(a).normalize()), new THREE.Vector3(1, 1, 1));
    b.put(new THREE.CylinderGeometry(0.085, 0.085, l, 7), m, color2, { rough: 0.8 }); };
  bar(p, q); bar(A, wide ? p : q); bar(B, q); bar(C, wide ? q : p); bar(D, p);
  // the edge under the tiles
  for (const [u, v] of [[A, B], [B, C], [C, D], [D, A]] as const) b.box(Math.abs(v[0] - u[0]) + 0.05 || 0.1, 0.12, Math.abs(v[2] - u[2]) + 0.05 || 0.1,
    [(u[0] + v[0]) / 2, y - 0.04, (u[2] + v[2]) / 2], o.trim ?? "porcelain", SATIN, 0.03);
}
/** Flat roof with a raised edge. */
export function flat(b: Bricks, o: { x1: number; z1: number; x2: number; z2: number; y: number; edge?: number; color: Paint; top?: Paint;
    over?: number; cap?: Paint }): void {
  const { y, edge = 0.34, color, top = "stone", over = 0.08, cap = "porcelain" } = o, x1 = o.x1 - over, x2 = o.x2 + over, z1 = o.z1 - over,
    z2 = o.z2 + over, t = 0.24, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  b.floor(x1 + 0.1, z1 + 0.1, x2 - 0.1, z2 - 0.1, y + 0.05, top);
  for (const [w, d, x, z] of [[x2 - x1, t, cx, z2 - t / 2], [x2 - x1, t, cx, z1 + t / 2], [t, z2 - z1, x1 + t / 2, cz],
      [t, z2 - z1, x2 - t / 2, cz]] as const) {
    b.block(w, edge, d, x, y - 0.04, z, color); b.block(w + 0.08, 0.08, d + 0.08, x, y + edge - 0.05, z, cap, SATIN);
  }
}
/** Striped cloth over a door or a shop window; (x, z) middle of its back edge on the wall, y its top. */
export function awning(b: Bricks, o: { x: number; y: number; z: number; w: number; out?: number; drop?: number; c1: Paint; c2?: Paint;
    stripes?: number }): void {
  const { x, y, z, w, out = 0.95, drop = 0.42, c1, c2 = "porcelain", stripes = Math.max(3, Math.round(w / 0.34) | 1) } = o, s = w / stripes,
    f: Finish = { rough: 0.95 };
  for (let i = 0; i < stripes; i++) {
    const a = x - w / 2 + i * s, c = a + s, m = (a + c) / 2, col = i % 2 ? c2 : c1, yo = y - drop;
    b.face([[a, yo, z + out], [c, yo, z + out], [c, y, z], [a, y, z]], col, f);
    b.face([[c, yo - 0.02, z + out], [a, yo - 0.02, z + out], [a, y - 0.02, z], [c, y - 0.02, z]], col, f);
    // the scalloped edge
    const e: P3[] = [[a, yo, z + out], [a, yo - 0.13, z + out], [a + s * 0.22, yo - 0.19, z + out], [m, yo - 0.21, z + out],
      [c - s * 0.22, yo - 0.19, z + out], [c, yo - 0.13, z + out], [c, yo, z + out]];
    b.face(e, col, f); b.face([...e].reverse().map(([p, q, r]): P3 => [p, q, r - 0.01]), col, f);
  }
  for (const k of [-1, 1]) b.face(k > 0 ? [[x + w / 2, y, z], [x + w / 2, y - drop, z + out], [x + w / 2, y - drop, z]] : [[x - w / 2, y - drop, z],
      [x - w / 2, y - drop, z + out], [x - w / 2, y, z]], c1, f);
}
/** Two leaves that turn inwards, or slide aside: middle x on the wall's front face z. */
export function doubleDoor(s: Site, o: { x: number; z: number; w: number; h: number; color: Paint; glass?: Paint; slide?: boolean; frame?: Paint;
    lit?: number; handle?: Paint; /** solid lower part, 0..1 of the height */ solid?: number }): void {
  const { b } = s, { x, z, w, h, color, glass = "#b9d9e4", frame = "porcelain", lit = 0.85, handle = "brass", solid = 0.3 } = o, half = w / 2;
  for (const k of [-1, 1]) b.block(0.14, h + 0.12, 0.3, x + k * (half + 0.07), 0, z - 0.09, frame, SATIN);
  b.block(w + 0.28, 0.14, 0.3, x, h, z - 0.09, frame, SATIN);
  for (const k of [-1, 1] as const) {
    if (o.slide) s.slide(k * (half - 0.08)); else s.hinge(x + k * half, z - 0.14, -k * 1.45);
    const cx = x + (k * half) / 2, lw = half - 0.02, zz = z - 0.14;
    for (const q of [-1, 1]) b.block(0.09, h - 0.03, 0.06, cx + q * (lw / 2 - 0.045), 0.015, zz, color, SATIN, 0.012);
    for (const [y, hh] of [[0.015, h * solid], [h - 0.12, 0.1]] as const) b.block(lw, hh, 0.06, cx, y, zz, color, SATIN, 0.012);
    b.block(lw - 0.14, h * (1 - solid) - 0.1, 0.025, cx, h * solid, zz, glass, { rough: 0.12, pane: lit }, 0.004);
    b.rod(0.018, Math.min(0.5, h * 0.3), [cx - k * (lw / 2 - 0.1), h * 0.46, zz + 0.07], handle, METAL, undefined, 0.018, 8);
    s.done();
  }
}
/** A written board on the wall. */
export function board(s: Site, text: string, o: { x: number; y: number; z: number; w: number; h: number; bg: string; fg: string; line?: string;
    sub?: string; frame?: Paint; draw?: (g: CanvasRenderingContext2D, w: number, h: number) => void; ry?: number }): void {
  const { x, y, z, w, h, ry = 0 } = o, c = Math.cos(ry), q = Math.sin(ry);
  s.b.box(w + 0.16, h + 0.16, 0.12, [x + 0.06 * q, y, z + 0.06 * c], o.frame ?? "walnut", SATIN, 0.04, [0, ry, 0]);
  s.sign(text, w, h, [x + 0.126 * q, y, z + 0.126 * c], { bg: o.bg, fg: o.fg, line: o.line, sub: o.sub, draw: o.draw }, ry);
}
/** Lamp on the wall, lit in the evening. */
export function wallLamp(s: Site, x: number, y: number, z: number, color: Paint = "charcoal"): void {
  const { b } = s;
  b.box(0.12, 0.2, 0.05, [x, y, z + 0.025], color, SATIN, 0.02); b.rod(0.014, 0.16, [x, y + 0.06, z + 0.1], color, SATIN, [PI / 2, 0, 0]);
  b.ball(0.085, [x, y - 0.02, z + 0.2], "glowWarm", { glow: 1 });
  b.put(lathe([[0.13, 0], [0.1, 0.05], [0.02, 0.09]], 12), Bricks.at([x, y + 0.03, z + 0.2]), color, SATIN);
  s.light(x, z + 0.4, 1.5);
}
/** Box of flowers or a clipped ball next to a door. */
export function planter(b: Bricks, x: number, z: number, o: { w?: number; kind?: "ball" | "flowers" | "cone"; pot?: Paint; y?: number } = {}): void {
  const { w = 0.5, kind = "ball", pot = "terracotta", y = 0 } = o;
  b.block(w, 0.36, 0.44, x, y, z, pot, {}, 0.06); b.block(w - 0.1, 0.03, 0.34, x, y + 0.34, z, "soil", {}, 0.01);
  if (kind === "ball") { b.rod(0.025, 0.4, [x, y + 0.52, z], "honey"); b.ball(0.27, [x, y + 0.86, z], "leaf", {}, 1, 11);
    b.ball(0.2, [x + 0.1, y + 0.96, z + 0.07], "#7fb56b", {}, 1, 9); }
  else if (kind === "cone") { for (let i = 0; i < 4; i++) b.rod(0.27 - i * 0.055, 0.34, [x, y + 0.52 + i * 0.24, z], i % 2 ? "leaf" : "leafDark", {},
      undefined, 0.12 - i * 0.03, 10); }
  else { const n = Math.max(3, Math.round(w / 0.17)); for (let i = 0; i < n; i++) {
      const u = x - w / 2 + 0.1 + ((w - 0.2) * i) / (n - 1);
      b.ball(0.12, [u, y + 0.42, z + (i % 2 ? 0.07 : -0.07)], i % 2 ? "leaf" : "leafDark", {}, [1, 0.8, 1], 7);
      b.ball(0.055, [u, y + 0.54, z + (i % 2 ? 0.1 : -0.02)], (["blush", "butter", "porcelain", "rose", "lilac"] as const)[i % 5]!, {}, 1, 6); } }
}
/** Ring, for signs and clocks. */
export const ring = (b: Bricks, r: number, t: number, at: P3, color: Paint, f: Finish = SATIN) => b.put(torus(r, t, 6, 22), Bricks.at(at), color, f);
