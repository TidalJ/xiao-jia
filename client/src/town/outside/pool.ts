import { torus } from "../../parts/shared/kit";
import { board, METAL, rnd, SATIN } from "../kit";
import { Bricks, type Finish, type Paint } from "../mesh";
import type { Outside, Site } from "../types";
import { arc, bar, behind, bow, doorHole, doors, lamp, openFront, pane, plate, post, pot, stick, threeWalls, type P3 } from "./clothing";
import { arched } from "./jewelry";

/* The swimming hall: a half-round glass roof with white ribs between two low wings, waves painted along the wall. */

const PI = Math.PI, BLUE: Paint = "#5fa9d3", PALE: Paint = "#a5d5ea", WHITE: Paint = "#fbfdfd", DEEP: Paint = "#3d86ba";
/** Painted water on a wall that looks to the street: blue up to a wavy line. */
function water(b: Bricks, x1: number, x2: number, z: number, y: number, amp: number, long: number, shift: number, c: Paint): void {
  const n = Math.max(2, Math.round((x2 - x1) / (long / 6))), Y = (x: number) => y + Math.sin((x / long) * 2 * PI + shift) * amp;
  for (let i = 0; i < n; i++) { const a = x1 + ((x2 - x1) * i) / n, d = x1 + ((x2 - x1) * (i + 1)) / n;
    b.face([[a, 0, z], [d, 0, z], [d, Y(d), z], [a, Y(a), z]], c, { rough: 0.5 }); }
}
/** Life buoy, four bands. */
function buoy(b: Bricks, x: number, y: number, z: number, r: number, t: number): void {
  for (let i = 0; i < 8; i++) b.put(torus(r, i % 2 ? t * 1.06 : t, 6, i % 2 ? 2 : 4, PI * (i % 2 ? 0.17 : 0.33)),
    Bricks.at([x, y, z], [0, 0, (Math.floor(i / 2) * PI) / 2 + (i % 2 ? PI * 0.33 : 0)]), i % 2 ? WHITE : "#ee7f62", SATIN);
}

export const outside: Outside = (s: Site) => {
  const { b, entry: e } = s, X = 9.88, M = 6.6, Z1 = -7.86, Z = 7.84, H = 2.95, h = 2, W = 2.5;
  const RX = M - 0.05, RY = 3.22, Y = H + 0.06, N = 16, BAYS = 6, za = Z1 + 0.2, zb = Z - 0.25;
  /* hall and wings */
  threeWalls(b, -M, Z1, M, Z, H, WHITE); openFront(b, -M, M, Z, H, WHITE, [doorHole(e.x, e.w, h)]);
  for (const k of [-1, 1]) {
    const a = Math.min(k * X, k * (M - 0.1)), d = Math.max(k * X, k * (M - 0.1)), cx = (a + d) / 2;
    post(b, d - a, W, Z - Z1 - 0.5, cx, 0, (Z1 + Z) / 2, "#eef7fa"); b.floor(a, Z1 + 0.3, d, Z - 0.3, W + 0.05, "#dbe6e8");
    for (const [w, l, x, z] of [[d - a + 0.1, 0.24, cx, Z - 0.32], [d - a + 0.1, 0.24, cx, Z1 + 0.32],
        [0.24, Z - Z1 - 0.4, k * (X - 0.07), 0]] as const) { post(b, w, 0.26, l, x, W, z, "#eef7fa");
      post(b, w + 0.08, 0.09, l + 0.08, x, W + 0.24, z, BLUE, SATIN); }
    const f = Z - 0.25; water(b, a + 0.04, d - 0.04, f + 0.012, 0.62, 0.09, 1.7, 1.2, PALE); water(b, a + 0.04, d - 0.04, f + 0.024, 0.42, 0.09, 1.7, 3, BLUE);
    // round window
    const x = k * 8.3; b.put(torus(0.6, 0.085, 5, 18), Bricks.at([x, 1.55, f + 0.03]), BLUE, SATIN);
    b.face(arc(x, 1.55, 0.6, 0.6, 17, 0, PI * 1.89).map(([p, q]): P3 => [p, q, f + 0.03]), "#a9cfe0", { rough: 0.12, pane: k > 0 ? 0.9 : 0.5 });
    bar(b, 1.14, 0.05, 0.05, [x, 1.55, f + 0.04], WHITE, SATIN); bar(b, 0.05, 1.14, 0.05, [x, 1.55, f + 0.042], WHITE, SATIN);
    // sun panels for the warm water, a skylight
    for (let i = 0; i < 3; i++) { const z = 1.2 - i * 2.3;
      bar(b, 1.9, 0.06, 1.35, [cx + k * 0.05, W + 0.42, z], "#3f6c9c", { rough: 0.25 }, [0.42, 0, 0]);
      for (const q of [-0.32, 0.32]) bar(b, 0.03, 0.065, 1.33, [cx + k * 0.05 + q, W + 0.423, z], "#8fb4d2", SATIN, [0.42, 0, 0]);
      bar(b, 1.8, 0.5, 0.05, [cx + k * 0.05, W + 0.32, z - 0.5], "steel", {}); }
    post(b, 1.6, 0.24, 1.6, cx + k * 0.05, W + 0.04, 4.6, WHITE, SATIN);
    bar(b, 1.36, 0.06, 1.36, [cx + k * 0.05, W + 0.29, 4.6], "#bfe3ee", { rough: 0.12, pane: 0.6 });
    for (const z of [-3.6, 2.6]) pane(b, { x: k * X, y: 1.1, z, w: 2.2, h: 0.8, ry: (k * PI) / 2, frame: BLUE, lit: z > 0 ? 0.7 : 0.2, sill: WHITE });
  }
  /* glass barrel with its ribs */
  const p = arc(0, Y, RX, RY, N);
  for (let j = 0; j < BAYS; j++) for (let i = 0; i < N; i++) {
    const z0 = za + ((zb - za) * j) / BAYS, z1 = za + ((zb - za) * (j + 1)) / BAYS, [a, d] = [p[i]!, p[i + 1]!], g = rnd(i * 13 + j * 7 + 3),
      f: Finish = { rough: 0.15, pane: 0.34 + 0.16 * g };
    b.face([[a[0], a[1], z1], [a[0], a[1], z0], [d[0], d[1], z0], [d[0], d[1], z1]], g < 0.33 ? "#a8d8ea" : g < 0.7 ? "#b4deed" : "#c2e6f1", f);
  }
  for (let j = 1; j < BAYS; j++) { const z = za + ((zb - za) * j) / BAYS; bow(b, 0, Y, RX - 0.03, RY - 0.03, z - 0.08, z + 0.08, 0.13, N, WHITE); }
  for (const i of [2, 4, 6, 8, 10, 12, 14]) stick(b, [p[i]![0], p[i]![1] + 0.02, za], [p[i]![0], p[i]![1] + 0.02, zb], i === 8 ? 0.1 : 0.055, WHITE, SATIN, 6);
  /* both round ends */
  const end = (z0: number, z1: number) => plate(b, [...arc(0, Y, RX - 0.02, RY - 0.02, N)], z0, z1, "#b9e1ef", { rough: 0.12, pane: 0.62 });
  end(zb - 0.1, zb); bow(b, 0, Y, RX - 0.22, RY - 0.22, zb - 0.12, Z + 0.06, 0.36, N, WHITE); end(za, za + 0.1);
  bow(b, 0, Y, RX - 0.22, RY - 0.22, Z1 - 0.04, za + 0.12, 0.36, N, WHITE);
  for (const z of [zb + 0.03, za - 0.03]) { bow(b, 0, Y, 3.5, 1.72, z - 0.05, z + 0.05, 0.1, 12, WHITE);
    for (const a of [0.16, 0.33, 0.5, 0.67, 0.84]) stick(b, [Math.cos(a * PI) * 3.55, Y + Math.sin(a * PI) * 1.76, z],
      [Math.cos(a * PI) * (RX - 0.2), Y + Math.sin(a * PI) * (RY - 0.2), z], 0.05, WHITE, SATIN, 6);
    post(b, 2 * M + 0.14, 0.22, 0.42, 0, H - 0.06, z > 0 ? Z - 0.14 : Z1 + 0.14, WHITE, SATIN); }
  /* front of the hall: waves, tall windows */
  for (const [a, d] of [[-M, -1.05], [1.05, M]] as const) { water(b, a, d, Z + 0.012, 0.66, 0.09, 1.7, 0, PALE);
    water(b, a, d, Z + 0.024, 0.45, 0.09, 1.7, 2, BLUE); water(b, a, d, Z + 0.036, 0.22, 0.05, 1.1, 0.6, DEEP);
    bar(b, d - a, 0.07, 0.05, [(a + d) / 2, 2.72, Z + 0.02], BLUE, SATIN); }
  for (const [i, x] of [-5.2, -2.75, 2.75, 5.2].entries()) arched(b, { x, y: 0.84, z: Z, w: 1.75, h: 0.76, frame: BLUE, glass: "#bfe4ef",
      lit: [0.75, 1, 0.9, 0.6][i], sill: WHITE });
  /* name with a wave, buoy above it */
  board(s, "游泳池", { x: 0, y: 3.7, z: Z + 0.06, w: 4.8, h: 1.1, bg: "#3f8fc6", fg: "#ffffff", frame: WHITE, draw: (g, w, q) => {
        for (const [c, y, k] of [["#6db6de", 0.8, 0], ["#a9dcf0", 0.89, 1.6]] as const) {
        g.fillStyle = c; g.beginPath(); g.moveTo(-4, q + 4); for (let x = -4; x <= w + 4; x += 6) g.lineTo(x, q * (y + 0.045 * Math.sin(x / 17 + k)));
        g.lineTo(w + 4, q + 4); g.fill(); } } });
  for (const k of [-1, 1]) post(b, 0.12, 0.2, 0.12, k * 1.5, H + 0.05, Z + 0.06, WHITE, SATIN); buoy(b, 0, 5.12, Z + 0.02, 0.56, 0.17);
  /* canopy on two poles, door, flowers */
  const c: P3 = [e.x, 2.36, Z + 0.42]; bar(b, 2.7, 0.14, 0.9, c, BLUE, SATIN); bar(b, 2.8, 0.05, 1.0, [c[0], 2.45, c[2]], WHITE, SATIN);
  for (const k of [-1, 1]) stick(b, [k * 1.2, 2.43, Z + 0.85], [k * 1.2, 2.88, Z + 0.02], 0.025, "steel", METAL, 6);
  doors(s, { x: e.x, z: Z, w: e.w, h, color: BLUE, frame: WHITE, solid: 0.2 });
  for (const k of [-1, 1]) { for (const [x, w] of [[1.62, 0.5], [3.98, 0.62]] as const) {
      pot(b, k * x, Z + 0.26, { w, kind: x < 2 ? "ball" : "flowers", pot: x < 2 ? BLUE : WHITE }); s.solid(k * x, Z + 0.26, w, 0.46);
      } lamp(s, k * 1.42, 1.92, Z, DEEP); }
  s.light(0, Z + 0.8, 2);
  /* back */
  behind(b, Z1, H, -4.6, 6.2, 5, DEEP); for (const x of [-1.6, 1.4]) pane(b, { x, y: 1.2, z: Z1, w: 2, h: 1, ry: PI, frame: BLUE,
      lit: x < 0 ? 0.8 : 0.4 }); for (const k of [-1, 1]) pane(b, { x: k * 8.3, y: 1.4, z: Z1 + 0.25, w: 1.4, h: 0.6, ry: PI, frame: BLUE,
      lit: k > 0 ? 0.5 : 0.05 });
};
