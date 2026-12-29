import * as THREE from "three";
import { FOOT } from "../plan";
import { board, METAL, SATIN } from "../kit";
import { Bricks, type Finish, type Paint } from "../mesh";
import type { Outside, Site } from "../types";
import { airBox, cutout, dome, glassDoor, letters, pane, relief, spot, type Face } from "./market";

/* The hospital: two low white wings and a taller light blue middle with round corners, a big cross, a landing place on the roof. */

type P3 = readonly [number, number, number];
type Box = readonly [x1: number, z1: number, x2: number, z2: number];
const PI = Math.PI;
const WHITE: Paint = "#f8fbfb", BLUE: Paint = "#cfe5ee", BAND: Paint = "#86c3d1", DEEP: Paint = "#5ba3b5", PINK: Paint = "#ea6a78";

/** Outline of a rectangle with round corners, counter-clockwise from above, first point front left. */
function outline([x1, z1, x2, z2]: Box, r: number, out = 0): { x: number; z: number; nx: number; nz: number }[] {
  const n = 4, list: { x: number; z: number; nx: number; nz: number }[] = [];
  for (const [cx, cz, a0] of [[x2 - r, z2 - r, PI / 2], [x2 - r, z1 + r, 0], [x1 + r, z1 + r, -PI / 2], [x1 + r, z2 - r, -PI]] as const)
    for (let i = 0; i <= n; i++) { const a = a0 - (i / n) * (PI / 2), nx = Math.cos(a), nz = Math.sin(a);
      list.push({ x: cx + nx * (r + out), z: cz + nz * (r + out), nx, nz }); }
  return [list.pop()!, ...list];
}
interface Gap { x: number; w: number; h: number }
/** Upright skin around such an outline; `inner` looks inwards; `gap` = a hole for the door in the front. */
function skin(b: Bricks, o: Box, r: number, out: number, y0: number, y1: number, colour: Paint, f: Finish = {}, inner = false, gap?: Gap): void {
  const pts = outline(o, r, out), pos: number[] = [], nor: number[] = [], idx: number[] = [];
  // the front runs from the first to the second point
  if (gap) { const q = pts[0]!; pts.splice(1, 0, { ...q, x: gap.x - gap.w / 2 }, { ...q, x: gap.x + gap.w / 2 }); }
  pts.push(pts[0]!);
  const k = inner ? -1 : 1;
  pts.forEach((p, i) => {
    pos.push(p.x, y0, p.z, p.x, y1, p.z); nor.push(k * p.nx, 0, k * p.nz, k * p.nx, 0, k * p.nz);
    if (!i || (gap && i === 2)) return;
    const a = i * 2 - 2; if (inner) idx.push(a, a + 3, a + 2, a, a + 1, a + 3); else idx.push(a, a + 2, a + 3, a, a + 3, a + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  b.put(g, new THREE.Matrix4(), colour, f);
  if (gap && gap.h < y1) { const a = gap.x - gap.w / 2, c = gap.x + gap.w / 2, z = o[3] + out, h = Math.max(gap.h, y0);
    b.face([[a, h, z], [c, h, z], [c, y1, z], [a, y1, z]], colour, f); }
}
const lid = (b: Bricks, o: Box, r: number, out: number, y: number, colour: Paint,
  f: Finish = {}) => b.face(outline(o, r, out).map((p): P3 => [p.x, y, p.z]), colour, f);
const rim = (b: Bricks, o: Box, r: number, a: number, c: number, y: number, colour: Paint, from = 0) => {
  const p = outline(o, r, a), q = outline(o, r, c);
  p.forEach((u, i) => { if (i < from) return; const j = (i + 1) % p.length, v = p[j]!, s = q[i]!, t = q[j]!;
      b.face([[u.x, y, u.z], [v.x, y, v.z], [t.x, y, t.z], [s.x, y, s.z]], colour, SATIN); }); };
/** A volume with a base, a raised edge and a flat roof. */
function volume(b: Bricks, o: Box, r: number, top: number, colour: Paint, roof: Paint, gap?: Gap): void {
  skin(b, o, r, 0, -0.16, top, colour, {}, false, gap);
  skin(b, o, r, 0.04, -0.16, 0.4, BAND, {}, false, gap && { ...gap, w: gap.w + 0.24, h: 9 }); rim(b, o, r, 0.04, -0.01, 0.4, BAND, gap ? 1 : 0);
  if (gap) for (const [p, q] of [[o[0] + r, gap.x - gap.w / 2 - 0.12], [gap.x + gap.w / 2 + 0.12, o[2] - r]] as const) b.floor(p, o[3] - 0.01, q,
    o[3] + 0.04, 0.4, BAND, SATIN);
  skin(b, o, r, 0.08, top - 0.05, top + 0.12, BAND, SATIN); rim(b, o, r, 0.08, -0.2, top + 0.12, BAND);
  skin(b, o, r, -0.2, top - 0.3, top + 0.12, WHITE, {}, true);
  lid(b, o, r, -0.19, top - 0.28, roof, { rough: 0.95 });
}
function heart(size: number): THREE.Shape {
  const s = new THREE.Shape(), k = size;
  s.moveTo(0, -0.5 * k); s.bezierCurveTo(-0.75 * k, 0, -0.5 * k, 0.55 * k, -0.24 * k, 0.5 * k);
  s.bezierCurveTo(-0.1 * k, 0.48 * k, 0, 0.36 * k, 0, 0.26 * k); s.bezierCurveTo(0, 0.36 * k, 0.1 * k, 0.48 * k, 0.24 * k, 0.5 * k);
  s.bezierCurveTo(0.5 * k, 0.55 * k, 0.75 * k, 0, 0, -0.5 * k);
  return s;
}
/** Cross with round ends: arm length a, half width t. */
function cross(a: number, t: number, r: number): THREE.Shape {
  const s = new THREE.Shape(), P: [number, number][] = [[t, -a], [t, -t], [a, -t], [a, t], [t, t], [t, a], [-t, a], [-t, t], [-a, t], [-a, -t],
    [-t, -t], [-t, -a]];
  P.forEach(([x, y], i) => {
    const [px, py] = P[(i + 11) % 12]!, [qx, qy] = P[(i + 1) % 12]!, l1 = Math.hypot(px - x, py - y), l2 = Math.hypot(qx - x, qy - y),
      k = i % 3 === 1 ? r * 0.35 : r;
    const p: [number, number] = [x + ((px - x) / l1) * k, y + ((py - y) / l1) * k], q: [number, number] = [x + ((qx - x) / l2) * k, y + ((qy - y) / l2) * k];
    if (i) s.lineTo(...p); else s.moveTo(...p);
    s.quadraticCurveTo(x, y, ...q);
  });
  s.closePath();
  return s;
}

/** On the low roofs: a green to rest on, machines. */
function roofGarden(low: number, b: Bricks): void {

  /* roofs of the wings: air boxes and pipes; a small terrace and sun panels */
  const rl = low - 0.28;
  airBox(b, -8.9, rl, -2.6, 1.5, 1.2, 0.75); airBox(b, -6.9, rl, -2.6, 1.5, 1.2, 0.75);
  b.floor(-9.6, -0.4, -5.6, 3.9, rl + 0.014, "#c7dde2");
  for (const [x, z] of [[-9, 0.6], [-6.2, 0.6]] as const) { b.rod(0.13, 0.5, [x, rl + 0.25, z], "steel", METAL, undefined, 0.13, 8);
    b.rod(0.23, 0.14, [x, rl + 0.54, z], "steel", METAL, undefined, 0.06, 8); }
  b.floor(4.3, 0.6, 9.8, 4.2, rl + 0.014, "#a9cf97"); b.floor(6.1, 1.4, 8, 3.4, rl + 0.028, "#f0e4cc");
  b.rod(0.035, 1.5, [7.05, rl + 0.75, 2.2], "porcelain", SATIN, undefined, 0.035, 6);
  const N = 12; for (let i = 0; i < N; i++) { const t = (i / N) * PI * 2, t2 = ((i + 1) / N) * PI * 2, r = 1.05, y = rl + 1.32;
    const p: P3 = [7.05 + Math.cos(t) * r, y, 2.2 - Math.sin(t) * r], u: P3 = [7.05 + Math.cos(t2) * r, y, 2.2 - Math.sin(t2) * r];
    b.face([p, u, [7.05, y + 0.42, 2.2]], i % 2 ? "porcelain" : PINK, { rough: 0.9 }); b.face([u, p, [7.05, y + 0.38, 2.2]], "#f3d3d3"); }
  b.block(1.3, 0.09, 0.4, 7.05, rl + 0.34, 2.95, "honey"); for (const k of [-0.5, 0.5]) b.block(0.1, 0.32, 0.34, 7.05 + k, rl + 0.02, 2.95, "honey", {}, 0.02);
  for (const [x, z] of [[4.9, 1.2], [9.2, 1.2], [4.9, 3.7], [9.2, 3.7]] as const) {
    b.rod(0.24, 0.34, [x, rl + 0.18, z], "terracotta", {}, undefined, 0.29, 8); dome(b, 0.36, [x, rl + 0.44, z], z > 2 ? "leaf" : "leafDark", {}, 1.15); }
  for (let i = 0; i < 3; i++) { const x = 5.1 + i * 1.95, z = -2.4, d = 0.85, y = rl + 0.18;
    b.face([[x - 0.88, y, z + d], [x + 0.88, y, z + d], [x + 0.88, y + 0.75, z - d], [x - 0.88, y + 0.75, z - d]], "#dfe6ea", METAL);
    for (let j = 0; j < 6; j++) { const u = x - 0.82 + (j % 3) * 0.555, t1 = j < 3 ? 0.03 : 0.52, t2 = t1 + 0.45,
      at = (t: number): readonly [number, number] => [y + 0.02 + 0.75 * t, z + d - 2 * d * t]; const [ya, za] = at(t1), [yb, zb] = at(t2);
      b.face([[u, ya, za], [u + 0.52, ya, za], [u + 0.52, yb, zb], [u, yb, zb]], "#4f7fae", { rough: 0.25 });
      } b.face([[x + 0.88, y, z + d], [x + 0.88, y, z - d], [x + 0.88, y + 0.75, z - d]], "steel");
    b.face([[x - 0.88, y, z - d], [x - 0.88, y, z + d], [x - 0.88, y + 0.75, z - d]], "steel");
    b.face([[x + 0.88, y, z - d], [x - 0.88, y, z - d], [x - 0.88, y + 0.75, z - d], [x + 0.88, y + 0.75, z - d]], "steel"); }
}

/** On the middle roof: where the helicopter lands. */
function helipad(b: Bricks, z2: number, s: Site, high: number): void {

  /* green along the wall */
  for (const [x, wd] of [[-5.6, 1.7], [-2.45, 3.2], [1.35, 3.2], [5.5, 3], [8.7, 2.7]] as const) {
    b.block(wd, 0.34, 0.32, x, -0.02, z2 + 0.2, "#7fb56b", {}, 0.1); s.solid(x, z2 + 0.2, wd, 0.4);
    for (let i = 0; i < 4; i++) dome(b, 0.07, [x - wd * 0.36 + i * wd * 0.24, 0.3, z2 + 0.18 + (i % 2) * 0.08],
      (["#f3bcc4", "porcelain", "butter"] as const)[i % 3]!, SATIN, 1.2, 0);
  }

  /* roof of the middle: a landing place with an H */
  const ry = high - 0.28, hx = -0.55, hz = 1.35, hr = 2.45;
  spot(b, [hx, ry + 0.02, hz], hr, "porcelain", {}, 32); spot(b, [hx, ry + 0.034, hz], hr - 0.17, "#7db4c4", {}, 32);
  spot(b, [hx, ry + 0.048, hz], hr - 0.5, "#94c5d2", {}, 32);
  const bar = (p: number, r: number, t: number, v: number) => b.floor(hx + p, hz + r, hx + t, hz + v, ry + 0.064, "porcelain");
  bar(-0.95, -1.15, -0.5, 1.15); bar(0.5, -1.15, 0.95, 1.15); bar(-0.5, -0.22, 0.5, 0.22);
  for (let i = 0; i < 8; i++) { const t = ((i + 0.5) * PI) / 4;
    dome(b, 0.09, [hx + Math.cos(t) * (hr + 0.2), ry + 0.02, hz + Math.sin(t) * (hr + 0.2)], "#ffd38a", { glow: 0.9 }, 1, 0); }
  b.block(2.4, 0.95, 1.3, hx - 1.9, ry, -2.85, WHITE, {}, 0.08); b.block(2.6, 0.12, 1.5, hx - 1.9, ry + 0.9, -2.85, BAND, SATIN, 0.05);
  relief(b, { x: hx - 1.9, z: -2.2 }, -0.35, ry + 0.02, 0.35, ry + 0.8, 0, 0.04, DEEP);
  airBox(b, hx + 1.4, ry, -2.9, 1.5, 1.1, 0.65);
}

export const outside: Outside = (s) => {
  const { b, entry: e } = s, [x1, z1, x2, z2] = FOOT.hospital, w: Face = { x: 0, z: z2 }, back: Face = { x: 0, z: z1, ry: PI };
  const L: Box = [x1, z1, -4.3, z2], M: Box = [-4.75, -4.2, 3.65, z2], R: Box = [3.2, z1, x2, z2], low = 3.0, high = 4.45, dh = 2;
  volume(b, L, 0.5, low, WHITE, "#dbe9ec", { x: e.x, w: e.w, h: dh });
  volume(b, M, 0.75, high, BLUE, "#e6eff0");
  volume(b, R, 0.5, low, WHITE, "#dbe9ec");
  relief(b, { x: 0, z: z2 - 0.02 }, x1 - 0.08, -0.18, x2 + 0.08, -0.026, 0, 0.39, "#dfe6e4", {});

  /* way in: light, canopy, doors */
  const a = e.x - e.w / 2, c = e.x + e.w / 2, zi = z2 - 0.9;
  b.face([[a, 0, zi], [c, 0, zi], [c, dh, zi], [a, dh, zi]], "#f3e6c8", { pane: 0.85 }); b.floor(a, zi, c, z2 + 0.03, -0.006, "#dfe9ea");
  glassDoor(s, { x: e.x, z: z2, w: e.w, h: dh, color: DEEP, slide: true, frame: "porcelain", handle: "porcelain", solid: 0.2, lit: 0.9 });
  const can: Box = [e.x - 1.6, z2 - 0.4, e.x + 1.6, z2 + 0.95];
  skin(b, can, 0.35, 0, 2.3, 2.46, DEEP, SATIN); skin(b, can, 0.35, -0.04, 2.46, 2.52, "porcelain", SATIN);
  lid(b, can, 0.35, -0.04, 2.52, "porcelain", SATIN); rim(b, can, 0.35, 0, -0.05, 2.46, DEEP);
  b.face([[can[0] + 0.1, 2.3, z2], [can[2] - 0.1, 2.3, z2], [can[2] - 0.1, 2.3, can[3] - 0.04], [can[0] + 0.1, 2.3, can[3] - 0.04]], "#fff3dc", { glow: 0.7 });
  cutout(b, heart(0.62), 0.09, [e.x, 2.8, z2 + 0.62], PINK, { rough: 0.5, glow: 0.4 }, 6);
  b.rod(0.03, 0.2, [e.x, 2.56, z2 + 0.66], "porcelain", SATIN, undefined, 0.03, 6);
  s.light(e.x, z2 + 0.6, 2.2);

  /* the cross and the sign */
  const cx = -2.95, cy = 3.28, q = z2 + 0.01;
  b.put(new THREE.CylinderGeometry(1.0, 1.0, 0.08, 26), Bricks.at([cx, cy, q + 0.04], [PI / 2, 0, 0]), DEEP, SATIN);
  b.put(new THREE.CylinderGeometry(0.91, 0.91, 0.06, 26), Bricks.at([cx, cy, q + 0.08], [PI / 2, 0, 0]), "porcelain", { rough: 0.5, glow: 0.25 });
  cutout(b, cross(0.68, 0.25, 0.15), 0.12, [cx, cy, q + 0.1], PINK, { rough: 0.45, glow: 0.5 }, 4);
  board(s, "", { x: 0.75, y: cy, z: z2, w: 4.3, h: 1.45, bg: "#fffdfb", fg: "#3c8b9d", line: "#a9d3dc",
      draw: letters([["醫院", 0.56, 0.4, 0.3], ["婦產科", 0.21, 0.8, 0.12]], "#3c8b9d"), frame: DEEP });

  /* windows with curtains */
  const CURT: readonly Paint[] = ["#f3bcc4", "#f6d9a0", "#bfe0c8", "#cfc3e6"];
  const room = (f: Face, u: number, v: number, wd: number, h: number, lit: number, k: number, sill = true) => {
    pane(b, f, u, v, wd, h, { lit, bars: [2, 1], deep: 0.08, sill: sill ? BAND : null });
    const y2 = v + h, c1 = CURT[k % 4]!; for (const m of [-1, 1]) { const p = u + (m * wd) / 2, r = p - m * wd * 0.17;
      relief(b, f, Math.min(p, r), v, Math.max(p, r), y2, 0.012, 0.034, c1, { rough: 0.9, glow: lit > 0.5 ? 0.25 : 0 }); }
  };
  [-3.35, -1.55, 0.45, 2.25].forEach((u, i) => room(w, u, 0.75, 1.25, 1.12, [0.8, 0.3, 0.9, 0.6][i]!, i));
  [4.65, 6.25, 7.85, 9.45].forEach((u, i) => room(w, u, 0.8, 1.1, 1.05, [0.7, 0.9, 0.2, 0.75][i]!, i + 1));
  room(w, -5.7, 0.8, 0.95, 1.05, 0.8, 2);
  for (const [p, r] of [[3.95, 9.95], [-6.1, -4.85]] as const) relief(b, w, p, 2.3, r, 2.5, 0, 0.025, BAND);
  relief(b, w, -3.95, 2.06, 2.85, 2.16, 0, 0.03, "porcelain");
  for (const side of [{ x: x2, z: 0, ry: PI / 2 }, { x: x1, z: 0, ry: -PI / 2 }]) {
    [-3.2, 0, 3.2].forEach((u, i) => room(side, u, 0.9, 1.3, 0.95, [0.6, 0.2, 0.8][i]!, i, false)); relief(b, side, -4.4, 2.3, 4.4, 2.5, 0, 0.025, BAND); }
  for (const f of [{ x: M[2], z: 0.4, ry: PI / 2 }, { x: M[0], z: 0.4, ry: -PI / 2 }]) for (const u of [-2, 1.6]) pane(b, f, u, 3.35, 1.7, 0.62,
    { lit: 0.6, sill: null, deep: 0.05 });
  [-9.2, -6.6, 5, 7, 9].forEach((u, i) => pane(b, back, u, 1, 1.2, 0.9, { lit: [0.7, 0.2, 0, 0.8, 0.5][i], sill: BAND, shine: false }));
  [-2, 0.6].forEach((u, i) => pane(b, { x: 0, z: M[1], ry: PI }, u, 3.25, 1.6, 0.7, { lit: i * 0.7, sill: null, shine: false }));
  helipad(b, z2, s, high);
  roofGarden(low, b);

  /* the plain side */
  const mb: Face = { ...back, z: M[1] }; relief(b, mb, 2.3, 0, 3.2, 2, 0, 0.06, DEEP); relief(b, mb, 2.1, 2.1, 3.4, 2.2, 0, 0.5, BAND);
  airBox(b, 1.2, 0, z1 + 0.35, 1, 0.55, 0.65);
  for (const x of [x1 + 0.7, x2 - 0.7]) b.rod(0.055, low - 0.1, [x, low / 2, z1 - 0.06], BAND, SATIN, undefined, 0.055, 6);
  s.light(0.4, z2 + 0.6, 2); s.light(7, z2 + 0.6, 1.8);
};
