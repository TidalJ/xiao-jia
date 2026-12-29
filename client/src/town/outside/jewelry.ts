import * as THREE from "three";
import { lathe, torus } from "../../parts/shared/kit";
import { board, hip, rnd, SATIN } from "../kit";
import { Bricks, type Finish, type Paint } from "../mesh";
import type { Outside, Site } from "../types";
import { arc, bar, bead, behind, bow, doorHole, doors, lamp, openFront, pane, plate, post, pot, stick, threeWalls, type P3 } from "./clothing";

/* The jeweller: plum walls with gold lines, arched windows and a big cut stone over the name. */

const PI = Math.PI;
export interface Arched { x: number; y: number; z: number; w: number; /** straight part, the half circle comes on top */ h: number; frame?: Paint;
  glass?: Paint; lit?: number; sill?: Paint; /** how far the sill stands out */ out?: number }
/** Window with a round top on a wall that looks to the street. */
export function arched(b: Bricks, o: Arched): void {
  const { x, y, z, w, h, frame = "porcelain", glass = "#a9cfe0", lit = 0.7, sill = frame, out = 0.2 } = o, r = w / 2, t = y + h,
    g: Finish = { rough: 0.12, pane: lit };
  b.face(([[x - r, y], [x + r, y], ...arc(x, t, r, r, 10)] as const).map(([p, q]): P3 => [p, q, z + 0.02]), glass, g);
  b.face([[x - r * 0.62, y + h * 0.3, z + 0.03], [x - r * 0.34, y + h * 0.3, z + 0.03], [x + r * 0.42, t + r * 0.42, z + 0.03],
      [x + r * 0.14, t + r * 0.42, z + 0.03]], "#d6ebf2", g);
  bow(b, x, t, r - 0.03, r - 0.03, z, z + 0.09, 0.11, 10, frame, SATIN, 0, PI, false);
  for (const k of [-1, 1]) bar(b, 0.11, h, 0.09, [x + k * (r + 0.025), y + h / 2, z + 0.045], frame, SATIN);
  bar(b, w, 0.05, 0.05, [x, t, z + 0.036], frame, SATIN); bar(b, 0.05, h + r, 0.05, [x, y + (h + r) / 2, z + 0.034], frame, SATIN);
  bar(b, w + 0.3, 0.09, out, [x, y - 0.03, z + out / 2], sill, SATIN);
}
/** Cut stone standing on its tip at y; flat facets. */
export function gem(b: Bricks, x: number, y: number, z: number, r: number, colours: readonly Paint[], glow = 0.25, n = 8): void {
  const f: Finish = { rough: 0.15, glow }, at = (i: number, q: number, h: number): P3 => {
    const a = (i * 2 * PI) / n; return [x + Math.cos(a) * q, y + h, z + Math.sin(a) * q]; };
  const facet = (p: P3, q: P3, t: P3, c: Paint) => { const u = new THREE.Vector3(...p),
    v = new THREE.Vector3(...q).sub(u).cross(new THREE.Vector3(...t).sub(u));
    const out = v.dot(new THREE.Vector3((p[0] + q[0] + t[0]) / 3 - x, (p[1] + q[1] + t[1]) / 3 - y - r * 0.8, (p[2] + q[2] + t[2]) / 3 - z)) > 0;
    b.face(out ? [p, q, t] : [p, t, q], c, f); };
  const c = (i: number) => colours[Math.floor(rnd(i) * colours.length)]!, G = r * 0.95, T = r * 1.4;
  for (let i = 0; i < n; i++) {
    facet(at(i, r, G), at(i + 1, r, G), [x, y, z], c(i * 3)); facet(at(i, r, G), at(i + 1, r, G), at(i + 0.5, r * 0.6, T), c(i * 3 + 1));
    facet(at(i + 0.5, r * 0.6, T), at(i + 1.5, r * 0.6, T), at(i + 1, r, G), c(i * 3 + 2));
    facet(at(i + 0.5, r * 0.6, T), at(i + 1.5, r * 0.6, T), [x, y + T + 0.01, z], "#ffffff");
  }
}
/** Four-pointed glint. */
const glint = (b: Bricks, x: number, y: number, z: number, r: number, c: Paint = "#fff6d8") => {
  const q = r * 0.16; b.face([[x - q, y, z], [x, y - r, z], [x + q, y, z], [x, y + r, z]], c, { glow: 0.9 });
  b.face([[x - r, y, z + 0.01], [x, y - q, z + 0.01], [x + r, y, z + 0.01], [x, y + q, z + 0.01]], c, { glow: 0.9 }); };

const PLUM: Paint = "#86608c", DEEP: Paint = "#65466f", PALE: Paint = "#f4e9f1", GOLD: Paint = "#e8bd62", GILT: Finish = { rough: 0.4, metal: 0.15 },
  STONE: readonly Paint[] = ["#f9d3ea", "#cfe6fa", "#e9c4f0", "#ffffff", "#f3b9db"];
/** Neck of a shop doll with a necklace. */
const bust = (b: Bricks, x: number, y: number, z: number, c: Paint) => {
  b.put(lathe([[0.15, 0], [0.06, 0.1], [0.19, 0.42], [0.07, 0.53], [0.06, 0.66], [0.01, 0.68]], 9), Bricks.at([x, y, z], [0, 0, 0], [1, 1, 0.7]),
    PALE); b.put(torus(0.125, 0.022, 3, 10), Bricks.at([x, y + 0.42, z + 0.05], [PI / 2 - 0.75, 0, 0]), GOLD, GILT);
  gem(b, x, y + 0.22, z + 0.13, 0.08, [c], 0.4, 5); };
const ring = (b: Bricks, x: number, y: number, z: number, c: Paint) => { post(b, 0.3, 0.1, 0.22, x, y, z, "#fffaf6", SATIN);
  b.put(torus(0.12, 0.028, 4, 12), Bricks.at([x, y + 0.21, z]), GOLD, GILT); gem(b, x, y + 0.31, z, 0.12, [c, "#ffffff"], 0.4, 6); };
/** Loose stone on a cushion. */
const loose = (b: Bricks, x: number, y: number, z: number, c: Paint) => { bead(b, 1, [x, y + 0.05, z], DEEP, SATIN, [0.2, 0.08, 0.14]);
  gem(b, x, y + 0.08, z, 0.17, [c, c, "#ffffff"], 0.35, 7); };

export const outside: Outside = (s: Site) => {
  const { b, entry: e } = s, X = 6.5, Z = 4.6, H = 2.8, h = 2;
  threeWalls(b, -X, -Z, X, Z, H, PLUM); openFront(b, -X, X, Z, H, PLUM, [doorHole(e.x, e.w, h)]);
  /* plinth, gold lines, pale pilasters */
  for (const [a, d] of [[-X - 0.06, -1.25], [1.25, X + 0.06]] as const) { const w = d - a, x = (a + d) / 2;
    post(b, w, 0.42, 0.12, x, 0, Z, DEEP, SATIN); bar(b, w, 0.05, 0.05, [x, 0.45, Z + 0.03], GOLD, GILT);
    bar(b, w, 0.05, 0.05, [x, 2.5, Z + 0.015], GOLD, GILT); }
  for (const k of [-1, 1]) {
    post(b, 0.12, 0.42, 2 * Z, k * X, 0, 0, DEEP, SATIN); for (const y of [0.45, 2.5]) bar(b, 0.05, 0.05, 2 * Z, [k * (X + 0.02), y, 0], GOLD, GILT);
    for (const x of [6.3, 1.74]) { post(b, 0.36, H - 0.4, 0.14, k * x, 0.4, Z + 0.03, PALE, SATIN);
      post(b, 0.46, 0.1, 0.2, k * x, 2.36, Z + 0.04, GOLD, GILT); post(b, 0.46, 0.1, 0.2, k * x, 0.38, Z + 0.04, GOLD, GILT); }
  }
  post(b, 2 * X + 0.3, 0.14, 2 * Z + 0.3, 0, H - 0.04, 0, PALE, SATIN);
  /* roof */
  hip(b, { x1: -X, z1: -Z, x2: X, z2: Z, y: H + 0.17, h: 1.55, over: 0.4, color: "#7469a3", color2: "#867bb4", trim: GOLD, rows: 8 });
  for (const k of [-1, 1]) { b.rod(0.05, 0.3, [k * 1.98, 4.68, 0], GOLD, GILT, undefined, 0.03, 8); bead(b, 0.1, [k * 1.98, 4.86, 0], GOLD, GILT, 1); }
  /* arched windows with the finest pieces */
  for (const [i, x] of [-5.05, -3, 3, 5.05].entries()) {
    arched(b, { x, y: 0.78, z: Z, w: 1.42, h: 0.75, frame: GOLD, glass: "#f3dcc6", lit: [0.95, 0.8, 0.9, 1][i], sill: PALE, out: 0.36 });
    if (i % 3) { ring(b, x - 0.42, 0.81, Z + 0.2, "#cfe6fa"); loose(b, x + 0.42, 0.81, Z + 0.2, i > 1 ? "#ef8fae" : "#7fcdb0");
      bust(b, x, 0.81, Z + 0.19, "#d8415f"); } else { bust(b, x - 0.32, 0.81, Z + 0.19, i ? "#5fae8a" : "#4f86c6");
      if (i) ring(b, x + 0.34, 0.81, Z + 0.2, "#f3b9db"); else loose(b, x + 0.34, 0.81, Z + 0.2, "#86b8ee"); }
    glint(b, x + 0.42, 1.98, Z + 0.1, 0.17);
  }
  /* the raised middle: name, stone, glints */
  const w = 2.2;
  plate(b, [[-w, H - 0.02], [w, H - 0.02], [w, 3.86], ...arc(0, 3.86, w * 0.78, 0.36, 12), [-w, 3.86]], 3.4, Z + 0.12, PLUM);
  bow(b, 0, 3.86, w * 0.78, 0.36, 3.35, Z + 0.18, 0.09, 12, GOLD, GILT);
  for (const k of [-1, 1]) { bar(b, 0.62, 0.09, 1.3, [k * (w - 0.23), 3.9, 4.12], GOLD, GILT);
    post(b, 0.16, 0.98, 0.14, k * (w - 0.06), H + 0.05, Z + 0.1, PALE, SATIN);
    b.rod(0.1, 0.12, [k * (w - 0.2), 3.99, Z - 0.02], GOLD, GILT, undefined, 0.06, 8); bead(b, 0.12, [k * (w - 0.2), 4.13, Z - 0.02], GOLD, GILT, 1); }
  board(s, "首飾店", { x: 0, y: 3.6, z: Z + 0.12, w: 3.4, h: 0.74, bg: "#533a60", fg: "#f3cd77", line: "#d9ad55", frame: GOLD });
  b.put(lathe([[0.34, 0], [0.24, 0.05], [0.1, 0.12], [0.26, 0.26]], 12), Bricks.at([0, 4.27, Z - 0.25]), GOLD, GILT); gem(b, 0, 4.33, Z - 0.25, 0.6, STONE);
  for (const [x, y, r] of [[0.8, 4.94, 0.22], [-0.84, 4.72, 0.17], [-0.6, 5.05, 0.11]] as const) glint(b, x, y, Z - 0.1, r);
  /* round canopy, door, trees in pots, carpet */
  bow(b, e.x, 2.2, 1.42, 0.36, Z, Z + 0.78, 0.08, 10, "#9a8cc6"); bow(b, e.x, 2.2, 1.44, 0.38, Z + 0.7, Z + 0.84, 0.1, 10, GOLD, GILT);
  plate(b, [[e.x - 1.42, 2.2], [e.x + 1.42, 2.2], ...arc(e.x, 2.2, 1.42, 0.36, 10).slice(1, -1)], Z + 0.6, Z + 0.74, PALE);
  gem(b, e.x, 2.27, Z + 0.78, 0.13, ["#cfe6fa", "#ffffff"]);
  doors(s, { x: e.x, z: Z, w: e.w, h, color: DEEP, frame: GOLD, glass: "#f3dcc6", solid: 0.22 });
  b.floor(e.x - 0.95, Z + 0.12, e.x + 0.95, Z + 0.52, 0.002, GOLD); b.floor(e.x - 0.88, Z + 0.12, e.x + 0.88, Z + 0.47, 0.012, "#b0435f");
  for (const k of [-1, 1]) { pot(b, k * 1.76, Z + 0.27, { w: 0.42, kind: "cone", pot: PALE }); s.solid(k * 1.76, Z + 0.27, 0.46, 0.46);
    lamp(s, k * 4.02, 1.86, Z, GOLD); }
  s.light(0, Z + 0.7, 1.9);
  /* sides and back */
  for (const k of [-1, 1]) { for (const z of [-2.2, 1.7]) pane(b, { x: k * X, y: 0.95, z, w: 1.2, h: 1.15, ry: (k * PI) / 2, frame: GOLD,
        glass: "#f3dcc6", lit: z > 0 ? 0.8 : 0.25, sill: PALE }); stick(b, [k * (X + 0.09), 0, -4.35], [k * (X + 0.09), H, -4.35], 0.05, "steel"); }
  behind(b, -Z, H, -3.3, -6.1, 0.4, DEEP);
  for (const x of [2.6, 4.9]) pane(b, { x, y: 1, z: -Z, w: 1.1, h: 0.95, ry: PI, frame: PALE, lit: x > 4 ? 0.6 : 0.05, sill: PALE });
};
