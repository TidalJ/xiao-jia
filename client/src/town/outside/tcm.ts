import * as THREE from "three";
import { FOOT } from "../plan";
import { board, SATIN, walls } from "../kit";
import { Bricks, type Finish, type Paint } from "../mesh";
import type { Outside } from "../types";
import { airBox, dome, footing, glassDoor, pane, relief, spot, type Face } from "./market";

/* The house of Chinese medicine: cream walls between dark posts, two green tiled roofs with corners that turn up, a gate with a golden board. */

type P3 = readonly [number, number, number];
const PI = Math.PI;
const WOOD: Paint = "#6e4630", GREEN: Paint = "#4c937a", ROLL: Paint = "#79bda0", EDGE: Paint = "#2f6b58", GOLD: Paint = "#e3b75c";
const TILE: Finish = { rough: 0.42 };

/** Half round bar along some points, `n` faces wide. */
function bar(b: Bricks, pts: readonly P3[], r: number, n: number, colour: Paint, f: Finish = TILE): void {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], V = (p: P3) => new THREE.Vector3(...p);
  pts.forEach((p, i) => {
    const dir = V(pts[Math.min(i + 1, pts.length - 1)]!).sub(V(pts[Math.max(i - 1, 0)]!)).normalize(),
      side = dir.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), up = side.clone().cross(dir);
    for (let k = 0; k <= n; k++) { const a = (k / n) * PI, q = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      pos.push(p[0] + q.x * r, p[1] + q.y * r, p[2] + q.z * r); q.addScaledVector(up, 0.35).normalize(); nor.push(q.x, q.y, q.z); }
    if (i) for (let k = 0; k < n; k++) { const c = i * (n + 1) + k, a = c - n - 1; idx.push(a, a + 1, c + 1, a, c + 1, c); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  b.put(g, new THREE.Matrix4(), colour, f);
}

interface Tiled { /** eaves */ x1: number; z1: number; x2: number; z2: number;
  /** where the slopes end above: a smaller rectangle or a line */ ix1: number; iz1: number; ix2: number; iz2: number; y: number; h: number;
  /** how much the corners turn up, over which length */ up: number; reach: number;
  /** distance of the rolls: front, sides, back */ gap: readonly [number, number, number]; steps?: number;
  /** wall below, for the soffit */ wall: readonly [number, number, number, number] }
/** Four slopes that hang through a little, with rolls of tiles and round ends. */
function tiled(b: Bricks, o: Tiled): void {
  const { y, h, up, reach, steps = 3 } = o;
  for (let k = 0; k < 4; k++) {
    // along the eave (a, to the right seen from outside) and outwards (o)
    const [A1, A2, B1, B2, O, I, W1, W2, WO] = k === 0 ? [o.x1, o.x2, o.ix1, o.ix2, o.z2, o.iz2, o.wall[0], o.wall[2], o.wall[3]] : k === 1 ? [-o.z2,
      -o.z1, -o.iz2, -o.iz1, o.x2, o.ix2, -o.wall[3], -o.wall[1], o.wall[2]]
      : k === 2 ? [-o.x2, -o.x1, -o.ix2, -o.ix1, -o.z1, -o.iz1, -o.wall[2], -o.wall[0], -o.wall[1]] : [o.z1, o.z2, o.iz1, o.iz2, -o.x1, -o.ix1,
        o.wall[1], o.wall[3], -o.wall[0]];
    const world = (a: number, q: number, yy: number): P3 => k === 0 ? [a, yy, q] : k === 1 ? [q, yy, -a] : k === 2 ? [-a, yy, -q] : [-q, yy, a];
    const at = (a: number, v: number, lift = 0): P3 => {
      const L = A1 + (B1 - A1) * v, R = A2 + (B2 - A2) * v, l1 = up * (1 - v) ** 2 * Math.max(0, 1 - (a - L) / reach) ** 2,
        l2 = up * (1 - v) ** 2 * Math.max(0, 1 - (R - a) / reach) ** 2;
      return world(a - 0.3 * l1 + 0.3 * l2, O + (I - O) * v + 0.3 * (l1 + l2), y + h * (0.55 * v + 0.45 * v * v) + l1 + l2 + lift);
    };
    const n = k % 2 ? 6 : k ? 8 : 12, pos: number[] = [], idx: number[] = [], U = (i: number) => { const t = i / n; return t - Math.sin(4 * PI * t) * 0.03; };
    for (let j = 0; j <= steps; j++) for (let i = 0; i <= n; i++) { const v = j / steps, L = A1 + (B1 - A1) * v, R = A2 + (B2 - A2) * v;
      pos.push(...at(L + (R - L) * U(i), v)); if (j && i) { const c = j * (n + 1) + i, a = c - n - 1; idx.push(a - 1, a, c, a - 1, c, c - 1); } }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    b.put(g, new THREE.Matrix4(), GREEN, TILE, (c, _x, yy) => { c.multiplyScalar(1.06 - 0.22 * ((yy - y) / h)); });
    // edge and the wood below
    for (let i = 0; i < n; i++) {
      const u1 = A1 + (A2 - A1) * U(i), u2 = A1 + (A2 - A1) * U(i + 1), p = at(u1, 0), q = at(u2, 0), p2 = at(u1, 0, -0.13), q2 = at(u2, 0, -0.13);
      b.face([p2, q2, q, p], EDGE, TILE);
      const c = (a: number) => Math.min(W2, Math.max(W1, a));
      b.face([world(c(u1), WO - 0.02, y - 0.02), world(c(u2), WO - 0.02, y - 0.02), q2, p2], WOOD);
    }
    const gap = o.gap[k === 0 ? 0 : k === 2 ? 2 : 1], m = Math.max(2, Math.round((A2 - A1 - 0.3) / gap)), sg = k === 2 ? Math.max(1, steps - 1) : steps;
    for (let i = 0; i <= m; i++) {
      const a = A1 + 0.15 + ((A2 - A1 - 0.3) * i) / m, v = Math.min(1, B1 > A1 ? (a - A1) / (B1 - A1) : 1, A2 > B2 ? (A2 - a) / (A2 - B2) : 1),
        s = v < 0.35 ? 1 : v < 0.7 ? Math.min(2, sg) : sg;
      bar(b, Array.from({ length: s + 1 }, (_, j) => at(a, (v * j) / s, 0.005)), 0.085, 2, ROLL);
      if (k === 2) continue;
      const [ex, ey, ez] = at(a, 0, 0.0), d = 0.015, r = 0.1;
      b.face(Array.from({ length: 6 }, (_, j): P3 => { const t = (j / 6) * PI * 2, cu = Math.cos(t) * r, w = world(cu, d, 0);
            return [ex + w[0], ey + Math.sin(t) * r, ez + w[2]]; }), GOLD, SATIN);
    }
    // ridge down to the corner on the right
    bar(b, Array.from({ length: 5 }, (_, j) => at(A2 + (B2 - A2) * (j / 4), j / 4, 0.05)), 0.15, 3, EDGE);
    const [tx, ty, tz] = at(A2, 0, 0.12); dome(b, 0.14, [tx, ty - 0.03, tz], GOLD, SATIN, 1.2);
  }
}
/** The top ridge with ends that curl up. */
function ridge(b: Bricks, x1: number, x2: number, y: number, z: number, r: number, curl: number): void {
  bar(b, Array.from({ length: 13 }, (_, i): P3 => { const t = (i / 12) * 2 - 1;
        return [x1 + ((x2 - x1) * i) / 12, y + 0.06 + curl * Math.abs(t) ** 5, z]; }), r, 4, EDGE);
  b.box(x2 - x1 - 0.1, 0.16, r * 1.2, [(x1 + x2) / 2, y + 0.02, z], ROLL, TILE, 0.03);
  for (const x of [x1, x2]) dome(b, r * 1.15, [x, y + curl + 0.04, z], GOLD, SATIN, 1.3, 2);
}
const inlay = (b: Bricks, w: Face, u: number, v: number, a: number, h: number, lit: number) => {
  const c = Math.cos(w.ry ?? 0), s = Math.sin(w.ry ?? 0), p = (x: number, y: number): P3 => [w.x + x * c + 0.064 * s, y, w.z - x * s + 0.064 * c];
  b.face([p(u - a, v - h), p(u + a, v - h), p(u + a, v + h), p(u - a, v + h)], "#f3e3bd", { rough: 0.12, pane: lit }); };
/** Window with a wooden grid. */
function lattice(b: Bricks, w: Face, u: number, v: number, wd: number, h: number, lit: number): void {
  pane(b, w, u, v, wd, h, { lit, frame: WOOD, glass: "#f3e3bd", bars: [1, 1], sill: WOOD, deep: 0.1, shine: false });
  const t = 0.022, a = u - wd / 2, line = (p: number, q: number, r: number, s: number) => relief(b, w, p, q, r, s, 0, 0.05, WOOD);
  for (const k of [0.25, 0.75]) { line(a + wd * k - t, v, a + wd * k + t, v + h); line(a, v + h * k - t, a + wd, v + h * k + t); }
  line(a + wd * 0.36, v + h * 0.34, a + wd * 0.64, v + h * 0.66);
  inlay(b, w, u, v + h / 2, wd * 0.14 - 0.045, h * 0.16 - 0.045, lit);
}
function lantern(b: Bricks, x: number, y: number, z: number, r: number): void {
  b.ball(r, [x, y, z], "#e8603c", { rough: 0.6, glow: 0.8 }, [1, 0.84, 1], 8);
  dome(b, r * 0.5, [x, y + r * 0.74, z], GOLD, SATIN, 0.5); relief(b, { x, z }, -0.012, y + r, 0.012, y + r + 0.4, 0, 0.02, WOOD);
  b.rod(0.05, 0.2, [x, y - r - 0.06, z], "#d1452f", {}, undefined, 0.02, 5);
}

export const outside: Outside = (s) => {
  const { b, entry: e } = s, [x1, z1, x2, z2] = FOOT.tcm, H = 2.62, w: Face = { x: 0, z: z2 };

  /* walls, posts, beams, a stone step along the front */
  walls(b, { x1, z1, x2, z2, h: H, y: -0.16, color: "#f6ead2", door: { x: e.x, w: e.w, h: 1.95 } });
  footing(b, FOOT.tcm, -0.16, 0.42, "#b9a68b", e);
  b.block(x2 - x1 - 0.1, 0.13, z2 - z1 - 0.1, 0, -0.16, 0, "stone");
  relief(b, { x: 0, z: z2 - 0.02 }, x1 - 0.1, -0.18, x2 + 0.1, -0.026, 0, 0.26, "#d9cbb0", {});
  for (const u of [-8.1, -5.3, -2.5, 0.1, 2.5, 5.75, 8.1]) { relief(b, w, u - 0.11, 0, u + 0.11, H, 0, 0.1, WOOD);
    relief(b, w, u - 0.17, -0.02, u + 0.17, 0.16, 0, 0.17, "#a5967f"); }
  relief(b, w, x1, 2.2, x2, 2.36, 0, 0.08, WOOD);

  /* windows, the round one with bamboo */
  lattice(b, w, -6.7, 0.75, 1.5, 1.15, 0.7); lattice(b, w, -1.2, 0.75, 1.5, 1.15, 0.85); lattice(b, w, 1.3, 0.75, 1.4, 1.15, 0.5);
  lattice(b, w, 6.93, 0.75, 1.4, 1.15, 0.75);
  const mx = 4.12, my = 1.3, mr = 0.82, gz = z2 + 0.02;
  spot(b, [mx, my, 0.02], mr, "#f6e6bf", { rough: 0.3, pane: 0.9 }, 20, w);
  b.put(new THREE.TorusGeometry(mr + 0.04, 0.085, 4, 20), Bricks.at([mx, my, gz + 0.02]), WOOD, SATIN);
  for (const [u, lean, len] of [[-0.3, 0.05, 1.2], [0.02, -0.04, 1.5], [0.36, 0.06, 1.1]] as const) {
    const yb = my - Math.sqrt(mr * mr - u * u) + 0.03, t = 0.03, z = gz + 0.014;
    b.face([[mx + u - t, yb, z], [mx + u + t, yb, z], [mx + u + lean + t, yb + len, z], [mx + u + lean - t, yb + len, z]], "#6d9a55");
    for (let i = 0; i < 5; i++) { const k = i % 2 ? 1 : -1, v = 0.35 + i * 0.16, px = mx + u + lean * v, py = yb + len * v, l = 0.24;
      if (Math.hypot(px + k * l - mx, py - 0.08 - my) > mr - 0.02) continue;
      const q: P3[] = [[px, py, z + 0.012], [px + k * l * 0.5, py - 0.09, z + 0.012], [px + k * l, py - 0.1, z + 0.012],
        [px + k * l * 0.55, py + 0.02, z + 0.012]]; b.face(k > 0 ? q : q.reverse(), i % 3 ? "leaf" : "leafDark"); }
  }

  /* lower roof all round, a lit band, the upper roof */
  const v = 0.27, ux = 5.5, uz1 = -3.1, uz2 = 3.3;
  tiled(b, { x1: x1 - v, z1: z1 - v, x2: x2 + v, z2: z2 + v, ix1: -ux, iz1: uz1, ix2: ux, iz2: uz2, y: H, h: 0.62, up: 0.42, reach: 2.4,
      gap: [0.56, 0.74, 1.3], steps: 2, wall: [x1, z1, x2, z2] });
  b.block(ux * 2 + 0.06, 0.62, uz2 - uz1 + 0.06, 0, 2.9, (uz1 + uz2) / 2, "#f6ead2", {}, 0.02);
  const band: Face = { x: 0, z: uz2 + 0.03 };
  for (let i = 0; i < 7; i++) { const u = -4.62 + i * 1.54; relief(b, band, u - 0.85, 3.2, u - 0.69, 3.5, 0, 0.05, WOOD);
    b.face([[u - 0.6, 3.27, band.z + 0.014], [u + 0.6, 3.27, band.z + 0.014], [u + 0.6, 3.45, band.z + 0.014], [u - 0.6, 3.45, band.z + 0.014]],
      "#f3e3bd", { pane: 0.4 + ((i * 3) % 4) * 0.15 }); }
  relief(b, band, 4.62 + 0.69, 3.2, 4.62 + 0.85, 3.5, 0, 0.05, WOOD);
  const mid = (uz1 + uz2) / 2;
  tiled(b, { x1: -ux - 0.62, z1: uz1 - 0.62, x2: ux + 0.62, z2: uz2 + 0.62, ix1: -4, iz1: mid, ix2: 4, iz2: mid, y: 3.44, h: 0.8, up: 0.3, reach: 2,
      gap: [0.56, 0.74, 1.3], wall: [-ux, uz1, ux, uz2] });
  ridge(b, -4.1, 4.1, 4.2, mid, 0.13, 0.13);

  /* the gate: two posts, a board, a small roof, lanterns */
  const gx = e.x, half = 1.22;
  for (const k of [-1, 1]) {
    const x = gx + k * half;
    b.rod(0.11, 3.0, [x, 1.5, z2 + 0.26], "#a8452f", SATIN, undefined, 0.1, 8); b.rod(0.17, 0.2, [x, 0.08, z2 + 0.26], "#a5967f", {}, undefined, 0.14, 8);
    s.solid(x, z2 + 0.24, 0.34, 0.34);
    lantern(b, gx + k * 1.68, 1.98, z2 + 0.2, 0.22);
    s.light(gx + k * 1.6, z2 + 0.7, 1.7);
  }
  b.block(half * 2 + 0.9, 0.13, 0.14, gx, 2.12, z2 + 0.26, WOOD, SATIN); b.block(half * 2 + 0.3, 0.82, 1.0, gx, 2.4, z2 - 0.16, "#8d5638", {}, 0.02);
  board(s, "中醫院", { x: gx, y: 2.58, z: z2 + 0.66, w: 2.4, h: 0.68, bg: "#24473b", fg: "#f3cf73", line: "#d9a94e", frame: GOLD });
  b.block(half * 2 + 0.4, 0.12, 0.7, gx, 3.0, z2 + 0.3, WOOD, SATIN);
  const g1 = z2 - 1.25, g2 = z2 + 0.82;
  tiled(b, { x1: gx - 1.9, z1: g1, x2: gx + 1.9, z2: g2, ix1: gx - 1.05, iz1: (g1 + g2) / 2, ix2: gx + 1.05, iz2: (g1 + g2) / 2, y: 3.12, h: 0.52,
      up: 0.26, reach: 1.1, gap: [0.48, 0.7, 1.2], steps: 2, wall: [gx - half, g1 + 0.4, gx + half, z2 + 0.6] });
  ridge(b, gx - 1.1, gx + 1.1, 3.62, (g1 + g2) / 2, 0.1, 0.1);
  glassDoor(s, { x: gx, z: z2, w: e.w, h: 1.95, color: "#a8452f", frame: WOOD, glass: "#f3e3bd", lit: 0.8, solid: 0.45 });
  b.floor(gx - 0.6, z2 + 0.03, gx + 0.6, z2 + 0.29, -0.008, "#8e4a35");

  /* a gourd, trays of drying herbs, pots */
  dome(b, 0.2, [0.1, 1.5, z2 + 0.1], GOLD, SATIN, 0.9, 2, true); dome(b, 0.13, [0.1, 1.77, z2 + 0.1], GOLD, SATIN, 0.9, 2, true);
  b.rod(0.03, 0.12, [0.1, 1.94, z2 + 0.15], WOOD, {}, undefined, 0.02, 5);
  for (const [x, c] of [[-0.05, "#b5653f"], [2.62, "#9fb36a"]] as const) { b.rod(0.19, 0.34, [x, 0.17, z2 + 0.2], "#8a6a4c", {}, undefined, 0.24, 8);
    dome(b, 0.22, [x, 0.33, z2 + 0.2], c, {}, 0.7); s.solid(x, z2 + 0.2, 0.46, 0.4); }
  for (const x of [6.35, 7.5]) { b.rod(0.17, 0.3, [x, 0.15, z2 + 0.2], "#4d7f86", SATIN, undefined, 0.2, 8);
    dome(b, 0.24, [x, 0.4, z2 + 0.2], x < 7 ? "leaf" : "leafDark", {}, 1.3); s.solid(x, z2 + 0.2, 0.44, 0.4); }

  /* sides and back */
  for (const side of [{ x: x2, z: 0, ry: PI / 2 }, { x: x1, z: 0, ry: -PI / 2 }]) {
    lattice(b, side, 0, 0.8, 1.7, 1.05, side.x > 0 ? 0.6 : 0.3);
    for (const u of [-5.6, -2, 2, 5.6]) relief(b, side, u - 0.1, 0, u + 0.1, H, 0, 0.08, WOOD); relief(b, side, z1, 2.2, z2, 2.36, 0, 0.06, WOOD); }
  const back: Face = { x: 0, z: z1, ry: PI };
  for (const u of [-8.1, -2.7, 2.7, 8.1]) relief(b, back, u - 0.1, 0, u + 0.1, H, 0, 0.08, WOOD);
  for (const [i, u] of [-5.4, 5.4].entries()) pane(b, back, u, 0.95, 1.3, 0.9, { lit: [0.6, 0.2][i], frame: WOOD, glass: "#e9dcb8", sill: WOOD, shine: false });
  relief(b, back, -0.5, 0, 0.5, 1.95, 0, 0.06, "#8d5638"); airBox(b, -2, 0, z1 - 0.3, 0.9, 0.5, 0.6);
};
