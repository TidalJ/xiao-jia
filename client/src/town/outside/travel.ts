import * as THREE from "three";
import { lathe } from "../../parts/shared/kit";
import { METAL, rnd, SATIN } from "../kit";
import { Bricks, type Paint } from "../mesh";
import type { Outside } from "../types";
import { bx, dot } from "./home";

/* The beach from the street: sand down to the waterline, the gate, planks, palms, a parasol and the lighthouse. The sea belongs to the town. */

type P3 = readonly [number, number, number];
const PI = Math.PI, TOP = -0.03, DRY = "#ead2a0", ROCK: readonly Paint[] = ["#a9a39b", "#98928c", "#b7b0a6"];
const bump = (v: number) => { const q = Math.min(1, Math.abs(v)); return (1 - q * q) ** 1.5; };
/** Where the dry sand ends: a slow curve, and a round headland under the lighthouse. */
const shore = (x: number) => -2.6 - 0.1 * x + 0.55 * Math.sin(x * 0.55 + 0.4) - 5 * bump((x - 5.7) / 3.2);
const front = (x: number) => { const q = Math.abs(x) - 5.8; return q <= 0 ? 9.85 : 6.65 + Math.sqrt(Math.max(0, 3.2 * 3.2 - q * q)); };

function sand(b: Bricks): void {
  const half = [0, 1.5, 3, 3.6, 4.2, 5, 5.8, 6.6, 7.4, 8.1, 8.55, 8.85, 9], xs = [...half.slice(1).reverse().map((v) => -v), ...half];
  /** Distance from the edge of the dry sand (negative = down into the water) and height there. */
  const rows = [[3, TOP], [1.7, TOP - 0.01], [0.9, -0.06], [0.3, -0.1], [-0.15, -0.17], [-0.6, -0.31], [-1.1, -0.5]] as const, pos: number[] = [],
    idx: number[] = [], R = rows.length + 2;
  for (const x of xs) {
    const f = front(x), e = shore(x), mid = Math.max(e + 3.2, 1.2);
    pos.push(x, TOP, f, x, TOP, (f + mid) / 2);
    for (const [d, y] of rows) pos.push(x, y, d === 3 ? mid : Math.max(-9.95, e + d));
  }
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j, c = a + R; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const wet = new THREE.Color("#c79c6e");
  b.put(g, new THREE.Matrix4(), DRY, { rough: 0.95 }, (c, _x, y) => { c.lerp(wet, Math.min(1, Math.max(0, (-0.045 - y) / 0.05))); });
  // the edge towards the street and the neighbours
  const rim: [number, number][] = [[-9, shore(-9)], ...xs.map((x): [number, number] => [x, front(x)]), [9, shore(9)]];
  for (let i = 0; i < rim.length - 1; i++) { const [x1, z1] = rim[i]!, [x2, z2] = rim[i + 1]!;
    b.face([[x1, -0.45, z1], [x2, -0.45, z2], [x2, TOP, z2], [x1, TOP, z1]], "#d3b483", { rough: 0.95 }); }
}
function palm(b: Bricks, x: number, z: number, h: number, lean: number, dir: number, seed: number): void {
  const at = (t: number): P3 => [x + Math.cos(dir) * lean * t * t, TOP - 0.1 + h * t, z + Math.sin(dir) * lean * t * t], n = 6, up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const p = new THREE.Vector3(...at(i / n)), q = new THREE.Vector3(...at((i + 1) / n)), r = 0.2 - 0.016 * i;
    b.put(TRUNK, new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5),
        new THREE.Quaternion().setFromUnitVectors(up, q.clone().sub(p).normalize()), new THREE.Vector3(r, p.distanceTo(q) * 1.04, r)),
      i % 2 ? "#a8784f" : "#966843");
  }
  const [cx, cy, cz] = at(1);
  for (let i = 0; i < 3; i++) dot(b, 0.13, [cx + Math.cos(i * 2.1) * 0.15, cy - 0.08, cz + Math.sin(i * 2.1) * 0.15], "walnut");
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + rnd(seed) * 2, L = (1.6 + rnd(seed + i) * 0.3) * (h > 3 ? 1.1 : 0.92), rise = i % 2 ? 0.62 : 0.3,
      drop = 0.85 + rnd(seed + i * 3) * 0.35, m = 7, c = Math.cos(a), s = Math.sin(a), col: Paint = i % 2 ? "#5fa45a" : "#4f9450";
    const mid = (t: number): P3 => [cx + c * L * t, cy + 0.06 + rise * t * 2 - (rise + drop) * t * t, cz + s * L * t],
      edge = (t: number, k: number, w: number): P3 => { const p = mid(t);
      return [p[0] - s * k * w + c * 0.06, p[1] - w * 0.42, p[2] + c * k * w + s * 0.06]; };
    const wide = (j: number) => (j === 0 ? 0.05 : j === m ? 0.02 : 0.36 * Math.sin(PI * (0.2 + (0.74 * j) / m)) * (j % 2 ? 1 : 0.74));
    for (let j = 0; j < m; j++) for (const k of [-1, 1]) {
      const q: P3[] = [mid(j / m), edge(j / m, k, wide(j)), edge((j + 1) / m, k, wide(j + 1)), mid((j + 1) / m)], top = k > 0 ? [...q].reverse() : q;
      b.face(top, col, { rough: 0.7 }); if (j > 1) b.face([...top].reverse(), "#3f7a45", { rough: 0.8 });
    }
  }
}
const TRUNK = new THREE.CylinderGeometry(0.82, 1, 1, 6, 1, true);
function parasol(b: Bricks, x: number, z: number, c1: Paint): void {
  const n = 10, r = 1.35, y = 1.85, h = 0.55, p = (i: number, q: number, yy: number): P3 => [x + Math.cos((i / n) * PI * 2) * q + (yy - 1) * 0.1, yy,
    z + Math.sin((i / n) * PI * 2) * q];
  b.rod(0.035, 2.4, [x + 0.02, 1.15, z], "porcelain", SATIN, [0, 0, -0.1], 0.035, 5);
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? "porcelain" : c1;
    b.face([p(i + 1, r, y), p(i, r, y), p(i, r * 0.5, y + h * 0.68), p(i + 1, r * 0.5, y + h * 0.68)], c);
    b.face([p(i + 1, r * 0.5, y + h * 0.68), p(i, r * 0.5, y + h * 0.68), p(i, 0, y + h)], c);
    b.face([p(i + 1, r, y - 0.14), p(i, r, y - 0.14), p(i, r, y), p(i + 1, r, y)], c); b.face([p(i, r, y), p(i + 1, r, y), p(i, 0, y + h - 0.02)], "#f0dcd8");
  }
  dot(b, 0.07, [x + (y + h - 1) * 0.1, y + h + 0.03, z], "brass", METAL);
}
function lounger(b: Bricks, x: number, z: number, ry: number, c1: Paint): void {
  const c = Math.cos(ry), s = Math.sin(ry), at = (dx: number, y: number, dz: number): P3 => [x + dx * c + dz * s, TOP + y, z - dx * s + dz * c];
  bx(b, 0.66, 0.06, 1.25, at(0, 0.3, 0.3), "honey", SATIN, [0, ry, 0]);
  for (let i = 0; i < 4; i++) bx(b, 0.58, 0.07, 0.3, at(0, 0.36, 0.77 - i * 0.3), i % 2 ? "porcelain" : c1, {}, [0, ry, 0]);
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(...at(0, 0.34, -0.3)),
    back = (y: number, z2: number, w: number, h: number, d: number, col: Paint) => b.put(CUBE,
    m.clone().multiply(new THREE.Matrix4().makeRotationX(-0.95)).multiply(Bricks.at([0, y, z2], [0, 0, 0], [w, h, d])), col);
  back(0.38, -0.04, 0.66, 0.78, 0.05, "honey"); back(0.2, 0.02, 0.58, 0.36, 0.07, "porcelain"); back(0.56, 0.02, 0.58, 0.36, 0.07, c1);
  back(0.6, 0.09, 0.42, 0.2, 0.1, "cream");
  for (const k of [-1, 1]) for (const q of [-0.2, 0.8]) bx(b, 0.06, 0.3, 0.06, at(k * 0.27, 0.14, q), "honey", SATIN, [0, ry, 0]);
}
const CUBE = new THREE.BoxGeometry(1, 1, 1);
const STONE = new THREE.IcosahedronGeometry(1, 0);
const rock = (b: Bricks, x: number, z: number, r: number, h: number, n: number, y = -0.2) => b.put(STONE,
  Bricks.at([x, y + h * 0.35, z], [n, n * 2.1, n * 0.7], [r, h, r * 0.9]), ROCK[n % 3]!, { rough: 0.95 });

function lighthouse(b: Bricks, x: number, z: number): void {
  b.put(lathe([[0.001, 0.36], [1.5, 0.34], [1.62, 0.26], [1.72, -0.15]].reverse() as [number, number][], 14), Bricks.at([x, 0, z]), "#c9c0b2", { rough: 0.95 });
  b.put(lathe([[1.02, 0.3], [0.93, 0.8], [0.74, 2.6], [0.72, 2.95], [0.98, 3.1], [1.0, 3.2], [0.6, 3.21]], 14), Bricks.at([x, 0, z]), "porcelain", SATIN);
  b.put(lathe([[1.1, 0.33], [1.08, 0.5], [0.99, 0.52]], 14), Bricks.at([x, 0, z]), "terracotta", SATIN);
  b.put(lathe([[0.875, 1.5], [0.86, 1.82]], 14), Bricks.at([x, 0, z], [0, 0, 0], [1.012, 1, 1.012]), "terracotta", SATIN);
  b.put(lathe([[0.52, 3.2], [0.52, 3.85]], 10), Bricks.at([x, 0, z]), "#ffe0a0", { rough: 0.3, glow: 1 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2, c = Math.cos(a), s = Math.sin(a);
    if (i % 2) bx(b, 0.05, 0.66, 0.05, [x + c * 0.53, 3.53, z + s * 0.53], "porcelain", SATIN);
    bx(b, 0.035, 0.34, 0.035, [x + c * 0.94, 3.36, z + s * 0.94], "porcelain", SATIN); }
  b.put(new THREE.TorusGeometry(0.94, 0.025, 3, 14).rotateX(PI / 2), Bricks.at([x, 3.53, z]), "porcelain", SATIN);
  b.put(lathe([[0.74, 3.8], [0.72, 3.9], [0.5, 4.3], [0.2, 4.52], [0.001, 4.56]], 12), Bricks.at([x, 0, z]), "terracotta", SATIN);
  b.ball(0.09, [x, 4.64, z], "brass", METAL, 1, 6);
  // small house beside it, door and windows
  bx(b, 1.2, 1.1, 1.1, [x + 1.15, 0.8, z + 0.1], "porcelain");
  for (const k of [-1, 1]) bx(b, 1.45, 0.08, 0.95, [x + 1.22, 1.57, z + 0.1 + k * 0.36], "terracotta", SATIN, [k * 0.67, 0, 0]);
  b.face([[x + 1.76, 1.34, z + 0.65], [x + 1.76, 1.34, z - 0.45], [x + 1.76, 1.8, z + 0.1]], "porcelain");
  bx(b, 0.5, 0.42, 0.05, [x + 1.3, 0.92, z + 0.66], "porcelain", SATIN);
  bx(b, 0.4, 0.32, 0.05, [x + 1.3, 0.92, z + 0.672], "#a9cfe0", { rough: 0.12, pane: 0.9 });
  bx(b, 0.62, 1.12, 0.12, [x - 0.12, 0.86, z + 0.93], "porcelain", SATIN); bx(b, 0.48, 1.0, 0.12, [x - 0.12, 0.82, z + 0.95], "denim", SATIN);
  dot(b, 0.035, [x + 0.04, 0.8, z + 1.03], "brass", METAL);
  for (const [y, q] of [[2.2, 0.81], [1.3, 0.9]] as const) { if (y < 2) continue; bx(b, 0.34, 0.46, 0.06, [x, y, z + q], "porcelain", SATIN);
    bx(b, 0.24, 0.36, 0.06, [x, y, z + q + 0.012], "#a9cfe0", { rough: 0.12, pane: 0.9 }); }
  for (let i = 0; i < 3; i++) bx(b, 0.9 - i * 0.08, 0.14, 0.34, [x - 0.12, 0.02 + i * 0.13, z + 1.95 - i * 0.26], "stone");
  for (const [i, [dx, dz, r, h]] of ([[-1.75, 0.6, 0.55, 0.6], [-1.6, -0.7, 0.7, 0.8], [-0.5, -1.7, 0.8, 0.75], [0.9, -1.7, 0.75, 0.85],
        [1.95, -0.9, 0.7, 0.95], [2.05, 0.7, 0.5, 0.55], [1.2, 1.45, 0.45, 0.4], [-1.05, 1.55, 0.4, 0.38],
        [-2.2, -0.2, 0.45, 0.4]] as const).entries()) rock(b, x + dx, z + dz, r, h, i);
}

export const outside: Outside = (s) => {
  const { b } = s, gx = s.entry.x, gz = s.entry.z;
  sand(b);
  lighthouse(b, 5.7, -6.6);

  /* planks from the gate to the round deck */
  const path = new THREE.CatmullRomCurve3(([[gx, 10.2], [2.7, 7.4], [2.1, 4.8], [1, 2.8], [0.4, 1.3]] as const).map(([x, z]) => new THREE.Vector3(x, 0,
        z))), n = 25, wood = ["#cf9a63", "#c58f58", "#d8a670"] as const;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = path.getPointAt(t), d = path.getTangentAt(t);
    bx(b, 1.32 + rnd(i) * 0.1, 0.07, 0.33, [p.x, TOP - 0.004 + rnd(i + 4) * 0.012, p.z], wood[i % 3]!, SATIN, [0, Math.atan2(d.x, d.z), 0]); }
  for (let i = 0; i < 8; i++) { const u = -1.14 + i * 0.326, w = 2 * Math.sqrt(1.34 * 1.34 - Math.min(1.3, Math.abs(u) + 0.02) ** 2);
    bx(b, w, 0.1, 0.31, [0.4, TOP + 0.02, 0.2 + u], wood[(i * 2) % 3]!, SATIN); }
  // the heart of lights on the deck
  const heart = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => {
        const a = ((i + 0.5) / 16) * PI * 2; return new THREE.Vector3(0.4 + 0.058 * 16 * Math.sin(a) ** 3,
        1.13 + 0.062 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)), -0.55); }), true);
  b.put(new THREE.TubeGeometry(heart, 28, 0.04, 4, true), new THREE.Matrix4(), "#fff1d6", { glow: 0.7 });
  for (let i = 0; i < 5; i++) dot(b, 0.12, [-0.42 + i * 0.13, 1.85 - Math.abs(i - 2) * 0.09, -0.48], i % 2 ? "blush" : "rose");

  /* gate of driftwood: two posts, a beam, the sign on a board like a surfboard */
  for (const k of [-1, 1]) {
    const x = gx + k * 1.06;
    b.rod(0.11, 1.4, [x, 0.62, gz], "walnut", {}, [0.02, 0, k * 0.03], 0.09, 6);
    b.rod(0.092, 1.5, [x - k * 0.01, 1.95, gz], "#7f5337", {}, [-0.02, 0, -k * 0.05], 0.07, 6);
    for (let i = 0; i < 3; i++) rock(b, x + k * (0.04 + i * 0.1), gz + 0.16 - i * 0.15, 0.13, 0.12, i + 2, TOP);
    for (const y of [2.2, 2.32]) b.rod(0.11, 0.05, [x, y, gz + 0.02], "cream", {}, undefined, 0.11, 6);
  }
  b.rod(0.075, 2.7, [gx, 2.42, gz], "walnut", {}, [0, 0, PI / 2 + 0.02], 0.06, 6);
  b.put(new THREE.CylinderGeometry(1, 1, 1, 16), Bricks.at([gx, 2.2, gz + 0.14], [PI / 2, 0, 0], [1.42, 0.07, 0.4]), "denim", SATIN);
  b.put(new THREE.CylinderGeometry(1, 1, 1, 16), Bricks.at([gx, 2.2, gz + 0.146], [PI / 2, 0, 0], [1.34, 0.08, 0.34]), "cream", SATIN);
  s.sign("海邊", 1.42, 0.47, [gx, 2.2, gz + 0.196], { bg: "#fbf3e6", fg: "#3f6a94" });
  for (const k of [-1, 1]) { for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + PI / 2;
      bx(b, 0.06, 0.15, 0.03, [gx + k * 0.95 + Math.cos(a) * 0.075, 2.2 + Math.sin(a) * 0.075, gz + 0.2], "apricot", {}, [0, 0, a - PI / 2]);
      } b.ball(0.075, [gx + k * 0.6, 1.72, gz], "glowWarm", { glow: 1 }, 1, 6); bx(b, 0.015, 0.6, 0.015, [gx + k * 0.6, 2.06, gz], "charcoal"); }

  /* palms, parasols, loungers */
  palm(b, 7.9, 5.4, 4, 1.2, PI + 0.3, 1); palm(b, 8.1, -0.2, 3.3, 0.9, PI - 0.4, 2); palm(b, -8.1, 6.3, 3.6, 0.9, -0.2, 3);
  palm(b, -7.1, 7.9, 2.5, 0.4, -0.7, 4);
  parasol(b, -3.6, 1.9, "rose"); lounger(b, -4.75, 2.9, 0.35, "rose"); lounger(b, -2.75, 3, 0.2, "rose");
  parasol(b, 6.2, -1.6, "butter"); lounger(b, 4.9, -1.2, -1.9, "butter");

  /* bar with a straw roof, boards in a rack, camp fire, ball */
  const bar: P3 = [6.4, TOP, 2.9];
  bx(b, 1.9, 0.85, 0.5, [bar[0] - 0.1, 0.4, bar[2] + 0.45], "pine", SATIN); bx(b, 2.05, 0.08, 0.66, [bar[0] - 0.1, 0.86, bar[2] + 0.45], "oak", SATIN);
  for (const k of [-1, 1]) for (const q of [-1, 1]) bx(b, 0.08, 2, 0.08, [bar[0] - 0.1 + k * 0.95, 0.97, bar[2] + q * 0.65], "honey", SATIN);
  b.put(new THREE.ConeGeometry(1.75, 0.62, 4, 1), Bricks.at([bar[0] - 0.1, 2.2, bar[2]], [0, PI / 4, 0], [1.1, 1, 0.86]), "#dcb668");
  b.put(new THREE.ConeGeometry(1.1, 0.5, 4, 1), Bricks.at([bar[0] - 0.1, 2.5, bar[2]], [0, PI / 4, 0], [1.1, 1, 0.86]), "#e8c67c");
  bx(b, 1.9, 0.1, 0.12, [6.35, 0.5, 7], "walnut", SATIN, [0, -0.3, 0]);
  for (const [i, c] of (["rose", "denim", "butter"] as const).entries()) { const x = 5.75 + i * 0.58, z = 6.86 + i * 0.18;
    b.ball(1, [x, 0.78, z], c, SATIN, [0.24, 0.86, 0.05], 8); bx(b, 0.05, 1.4, 0.115, [x, 0.78, z], "porcelain", SATIN); }
  for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; rock(b, -4.7 + Math.cos(a) * 0.45, 6.6 + Math.sin(a) * 0.45, 0.14, 0.13, i, TOP); }
  b.rod(0.2, 0.42, [-4.7, 0.2, 6.6], "apricot", { glow: 0.8 }, undefined, 0.01, 6);
  b.rod(0.1, 0.3, [-4.62, 0.2, 6.68], "butter", { glow: 1 }, undefined, 0.01, 5);
  b.rod(0.16, 1, [-4.7, 0.13, 5.6], "honey", {}, [0, 0, PI / 2], 0.16, 7); b.ball(0.2, [-1.2, 0.16, 5.4], "porcelain", SATIN, 1, 8);
  b.ball(0.202, [-1.2, 0.16, 5.4], "rose", SATIN, [1.005, 0.45, 1.005], 8);

  // sand castle, towels, shells
  for (const [dx, dz, h] of [[0, 0, 0.5], [-0.3, 0.26, 0.32], [0.32, 0.24, 0.34], [0.02, 0.44, 0.24]] as const) {
    b.rod(0.17, h, [-6.6 + dx, TOP + h / 2, 3.6 + dz], "#e0bd84", { rough: 0.95 }, undefined, 0.13, 7);
    b.rod(0.14, 0.14, [-6.6 + dx, TOP + h + 0.07, 3.6 + dz], "#d6af75", { rough: 0.95 }, undefined, 0.01, 7); }
  for (const [x, z, a, c] of [[-1.2, 7.7, 0.3, "sky"], [-2.4, 7.9, 0.14, "blush"]] as const) for (let i = 0; i < 5; i++) {
    const u = -0.56 + i * 0.28; bx(b, 0.72, 0.03, 0.28, [x + u * Math.sin(a), TOP + 0.012, z + u * Math.cos(a)], i % 2 ? "porcelain" : c, {}, [0, a, 0]); }
  for (let i = 0; i < 9; i++) dot(b, 0.07, [-8 + i * 1.35 + rnd(i) * 0.6, TOP + 0.01, i % 2 ? 0.3 - rnd(i + 3) * 1.4 : 5 + rnd(i + 7) * 3.6],
    (["blush", "porcelain", "apricot"] as const)[i % 3]!);

  s.light(gx, 9.7, 1.8); s.light(-4.7, 6.6, 2); s.light(5.6, -4.6, 2.2);
};
