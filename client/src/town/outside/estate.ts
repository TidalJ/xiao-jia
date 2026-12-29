import { board, gable, SATIN } from "../kit";
import type { Bricks, Paint } from "../mesh";
import type { Outside, Site } from "../types";
import { arc, bar, bead, behind, doorHole, doors, lamp, openFront, pane, plate, post, pot, shopFrame, stick, threeWalls, type Hole, type P3 } from "./clothing";

/* The estate agency: a house that sells houses. Timber frame, brown roof with a gable over the door, small models in the window. */

const PI = Math.PI;
const WALL: Paint = "#f8ead0", WOOD: Paint = "#8a5a3c", TILE: Paint = "#97664a", TILE2: Paint = "#a87557";
/** Small model house, front to the street; y = its ground. */
function model(b: Bricks, x: number, y: number, z: number, w: number, wall: Paint, roof: Paint, tall = 0.42): void {
  const h = w * tall, d = w * 0.7, t = y + 0.04;
  post(b, w * 1.35, 0.05, d * 1.35, x, y - 0.005, z, "#8fbb78", {}); post(b, w, h, d, x, t, z, wall, {});
  plate(b, [[x - w * 0.62, t + h - 0.01], [x + w * 0.62, t + h - 0.01], [x, t + h + w * 0.46]], z - d * 0.6, z + d * 0.6, roof);
  b.face([[x - w * 0.42, t + h + 0.01, z + d * 0.6 + 0.004], [x + w * 0.42, t + h + 0.01, z + d * 0.6 + 0.004],
      [x, t + h + w * 0.33, z + d * 0.6 + 0.004]], wall);
  bar(b, w * 0.18, h * 0.62, 0.02, [x, t + h * 0.31, z + d / 2 + 0.004], "walnut", {});
  for (const k of [-1, 1]) bar(b, w * 0.18, h * 0.34, 0.02, [x + k * w * 0.31, t + h * 0.56, z + d / 2 + 0.004], "#ffe6ae", { glow: 0.7 });
  post(b, w * 0.12, w * 0.24, w * 0.12, x + w * 0.3, t + h + w * 0.18, z - d * 0.1, "terracotta", {});
  b.ball(w * 0.13, [x - w * 0.58, y + w * 0.14, z + d * 0.42], "leaf", {}, 1, 7);
}
/** Beam on a wall at z that looks to the street, between two points. */
const beam = (b: Bricks, x1: number, y1: number, x2: number, y2: number, z: number, w = 0.15) => bar(b, Math.hypot(x2 - x1, y2 - y1), w, 0.08,
  [(x1 + x2) / 2, (y1 + y2) / 2, z + 0.02], WOOD, SATIN, [0, 0, Math.atan2(y2 - y1, x2 - x1)]);

export const outside: Outside = (s: Site) => {
  const { b, entry: e } = s, X = 10.4, Z = 4.88, H = 2.62, h = 2;
  const show: Hole = { x1: -8.75, x2: -3.65, y1: 0.7, y2: 2.02, deep: 0.8, back: "#fbe8c6", floor: "honey" };
  threeWalls(b, -X, -Z, X, Z, H, WALL); openFront(b, -X, X, Z, H, WALL, [show, doorHole(e.x, e.w, h)]);
  /* stone foot and timber */
  for (const [a, d] of [[-X - 0.06, -1.16], [1.16, X + 0.06]] as const) post(b, d - a, 0.42, 0.13, (a + d) / 2, 0, Z, "#cbb79c", {});
  for (const k of [-1, 1]) post(b, 0.13, 0.42, 2 * Z, k * X, 0, 0, "#cbb79c", {});
  for (const x of [-10.28, -9.05, -3.35, -2.45, 2.45, 3.35, 6.1, 7.9, 10.28]) beam(b, x, 0.42, x, H, Z, 0.17);
  beam(b, -X, 0.48, -1.2, 0.48, Z + 0.004); beam(b, 1.2, 0.48, X, 0.48, Z + 0.004); beam(b, -X, 2.24, X, 2.24, Z + 0.006, 0.14);
  for (const [x1, x2] of [[-10.2, -9.12], [10.2, 9.55], [-2.52, -3.28], [2.52, 3.28]] as const) beam(b, x1, 0.55, x2, 2.18, Z - 0.004, 0.12);
  /* the window full of houses */
  shopFrame(b, show, Z, WOOD, 2, "honey");
  post(b, 4.9, 0.2, 0.32, -6.2, 0.7, Z - 0.6, "#f4e0bd", {});
  for (const [x, wall, roof] of [[-8.1, "cream", "terracotta"], [-7.0, "#dfe9ee", "denim"], [-5.75, "cream", "pine"],
      [-4.45, "#f8dcd8", "rose"]] as const) model(b, x, 0.71, Z - 0.22, 0.62, wall, roof);
  for (const [x, wall, roof] of [[-7.55, "#f3e2bd", "walnut"], [-6.35, "porcelain", "apricot"], [-5.1, "#e6dff0", "lilac"]] as const) model(b, x, 0.91,
    Z - 0.6, 0.6, wall, roof, 0.6);
  /* on the right: windows and pictures of homes */
  pane(b, { x: 4.72, y: 0.86, z: Z, w: 1.35, h: 1.1, frame: "porcelain", lit: 0.9, shutters: "pine", box: true });
  pane(b, { x: 8.95, y: 0.86, z: Z, w: 1.2, h: 1.1, frame: "porcelain", lit: 0.45, sill: "porcelain", box: true });
  bar(b, 1.5, 1.42, 0.06, [7, 1.4, Z + 0.03], "honey", SATIN);
  const card = (x: number, y: number, q: number, w: number, v: number, c: Paint) => b.face([[x - w / 2, y - v / 2, Z + 0.06 + q],
      [x + w / 2, y - v / 2, Z + 0.06 + q], [x + w / 2, y + v / 2, Z + 0.06 + q], [x - w / 2, y + v / 2, Z + 0.06 + q]], c, { glow: 0.25 });
  for (let i = 0; i < 6; i++) {
    const x = 6.55 + (i % 3) * 0.45, y = i < 3 ? 1.74 : 1.08, c = (["terracotta", "denim", "pine", "rose", "walnut", "lilac"] as const)[i]!;
    card(x, y, 0.012, 0.39, 0.58, "porcelain"); card(x, y + 0.09, 0.022, 0.32, 0.3, "#cfe6ec"); card(x, y + 0.03, 0.032, 0.17, 0.13, "cream");
    card(x, y - 0.13, 0.022, 0.28, 0.035, "stone"); card(x - 0.04, y - 0.2, 0.022, 0.2, 0.035, c);
    b.face([[x - 0.12, y + 0.09, Z + 0.1], [x + 0.12, y + 0.09, Z + 0.1], [x, y + 0.2, Z + 0.1]], c, { glow: 0.25 });
  }
  /* big roof, gable over the door, two dormers, chimney */
  gable(b, { x1: -X, z1: -Z, x2: X, z2: Z, y: H, h: 2.15, over: 0.45, color: TILE, color2: TILE2, gable: WALL, trim: "#6f4630", rows: 9 });
  const w = 2.75, y = 2.84, front = Z + 0.14;
  post(b, 2 * w + 0.1, 0.2, 0.34, 0, H + 0.02, Z + 0.04, WOOD, SATIN);
  gable(b, { x1: -w, z1: 0.75, x2: w, z2: front, y, h: 1.72, ridge: "z", over: 0.34, color: TILE2, color2: "#b58265", gable: WALL, trim: "#6f4630", rows: 7 });
  for (const k of [-1, 1]) { beam(b, k * 2.2, y + 0.08, k * 1.0, y + 1.0, front - 0.03, 0.12); post(b, 0.2, 0.62, 0.2, k * 2.45, 2.12, Z + 0.12, WOOD, SATIN); }
  for (const x of [-6.6, 6.6]) {
    post(b, 1.36, 1.1, 2.4, x, 2.85, 2.25, WALL);
    gable(b, { x1: x - 0.68, z1: 0.9, x2: x + 0.68, z2: 3.46, y: 3.94, h: 0.56, ridge: "z", over: 0.2, color: TILE2, color2: "#b58265", gable: WALL,
        trim: "#6f4630", rows: 3 });
    pane(b, { x, y: 3.24, z: 3.45, w: 0.8, h: 0.62, frame: "porcelain", lit: x < 0 ? 0.8 : 0.15 });
  }
  post(b, 0.78, 1.15, 0.7, 9, 3.85, -0.9, "#c07a62"); post(b, 0.94, 0.1, 0.86, 9, 4.96, -0.9, "#cbb79c");
  for (const k of [-1, 1]) b.rod(0.09, 0.14, [9 + k * 0.17, 5.1, -0.9], "terracotta", {}, undefined, 0.08, 8);
  /* name over the door, a key and a heart above it */
  board(s, "地產商", { x: 0, y: 2.98, z: front + 0.02, w: 3.1, h: 0.68, bg: "#fffaf0", fg: "#6a4028", line: "#c9a06a", frame: WOOD });
  const kz = front + 0.05; plate(b, arc(0, 3.76, 0.34, 0.34, 16, 0, PI * 1.88), kz - 0.05, kz + 0.01, "porcelain", SATIN);
  plate(b, [[-0.17, 3.6], [0.17, 3.6], [0.17, 3.76], [-0.17, 3.76]], kz, kz + 0.05, "terracotta");
  plate(b, [[-0.25, 3.76], [0.25, 3.76], [0, 3.98]], kz, kz + 0.07, "terracotta");
  b.face(arc(0, 3.68, 0.05, 0.05, 8, 0, 2 * PI * 0.875).map(([p, q]): P3 => [p, q, kz + 0.06]), "#ffe6ae", { glow: 0.6 });
  doors(s, { x: e.x, z: Z, w: e.w, h, color: "pine", frame: WOOD, solid: 0.35 });
  /* post with a hanging board, pots, lamps */
  const px = -3.0, pz = Z + 0.33; post(b, 0.13, 2.02, 0.13, px, 0, pz, WOOD, SATIN); bar(b, 1.25, 0.1, 0.1, [px + 0.5, 1.86, pz], WOOD, SATIN);
  bead(b, 0.09, [px, 2.07, pz], "honey", SATIN, 1);
  for (const k of [-0.32, 0.32]) stick(b, [px + 0.6 + k, 1.7, pz], [px + 0.6 + k, 1.84, pz], 0.014, "charcoal", SATIN, 5);
  board(s, "好房出售", { x: px + 0.6, y: 1.46, z: pz - 0.05, w: 0.92, h: 0.36, bg: "#4f7f6c", fg: "#fff6df", line: "#e6d3a2", frame: "#e6d3a2" });
  s.solid(px, pz, 0.2, 0.2);
  for (const k of [-1, 1]) { pot(b, k * 1.72, Z + 0.28, { w: 0.5, kind: k > 0 ? "ball" : "flowers" }); s.solid(k * 1.72, Z + 0.28, 0.52, 0.46);
    lamp(s, k * 1.5, 1.92, Z, "charcoal"); }
  s.light(-6.2, Z + 0.5, 2.2);
  /* sides and back */
  for (const k of [-1, 1]) {
    for (const z of [-4.7, 0, 4.7]) bar(b, 0.08, H - 0.42, 0.17, [k * (X + 0.02), (H + 0.42) / 2, z], WOOD, SATIN);
    for (const y1 of [0.5, 2.56]) bar(b, 0.08, 0.16, 2 * Z, [k * (X + 0.024), y1, 0], WOOD, SATIN);
    for (const z of [-2.4, 2.4]) pane(b, { x: k * X, y: 0.95, z, w: 1.3, h: 1.1, ry: (k * PI) / 2, lit: z * k > 0 ? 0.75 : 0.1 });
    b.rod(0.34, 0.06, [k * (X + 0.01), 3.5, 0], "porcelain", SATIN, [0, 0, PI / 2], 0.34, 16);
    b.rod(0.26, 0.06, [k * (X + 0.03), 3.5, 0], "#a9cfe0", { rough: 0.12, pane: 0.5 }, [0, 0, PI / 2], 0.26, 16);
  }
  behind(b, -Z, H - 0.1, 5.4, 10.2, 2.9, "pine"); bar(b, 2 * X, 0.14, 0.08, [0, 2.36, -Z - 0.02], WOOD, SATIN);
  for (const x of [-7.4, -4.2, -1, 8]) pane(b, { x, y: 1, z: -Z, w: 1.2, h: 0.95, ry: PI, lit: x < -5 || x > 7 ? 0.65 : 0.1 });
};
