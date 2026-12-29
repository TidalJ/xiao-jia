/* Four more pieces: a climbing path for libie, and three things for the bath with the free-standing tub.
   buildCatSteps(width = 2.4, up = 1)  wall piece: two felt-topped shelves, a hanging bridge, a long shelf with a cat-eared den. It climbs
                      towards +X (up = -1: towards -X). More width goes into the bridge and the first shelves; least 2.1. "mv-toy" is the
                      felt ball; animate(k, t): k = how much it swings.
   buildBathBench(width = 1.2)  slatted oak bench, towel and soap at +X, the rest is free: anchor "seat".
   buildRobeHooks()   wall piece: oak rail with a ledge, four brass hooks, a denim and a blush bathrobe.
   buildStonePath(length = 2.0, width = 0.62)  flat mat of packed pebbles along X; people walk over it.
   Wall pieces: back at z = 0, origin at the middle of the lowest edge, hanging things included. */
import * as THREE from "three";
import { cyl, mat, mergeStatic, piece, put, sph, type Piece } from "../shared/kit";
import { cbox, form, geom, loft, PI, post, rnd, TAU, turned, V } from "./fillers-kit";
import { atRest, clamp01, lerp, smooth, tube, type P2, type P3 } from "./soft";

const oak = () => mat("oak", "satin"), brass = () => mat("brass", "metal"), cream = () => mat("cream", "fabric"), sage = () => mat("sage", "fabric");

/* ------------------------------------------------------------------ shapes */
type R4 = [number, number, number, number];
/** Flat body with its own radius at each corner [front right, front left, back left, back right], centred on x and z;
    rows = [inset, y] from bottom to top, k = steps per corner. */
function plate(w: number, d: number, r: R4, rows: P2[], k: R4 = [3, 3, 1, 1], cap: [boolean, boolean] = [true, true], deg = 60): THREE.BufferGeometry {
  const q = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
  return loft(rows.map(([i, y]) => q.flatMap(([sx, sz], n) => {
    const R = Math.max(0.002, r[n]! - i);
    return Array.from({ length: k[n]! + 1 }, (_, j) => { const a = ((n + j / k[n]!) * PI) / 2; return [sx * (w / 2 - i - R) + Math.cos(a) * R, y, sz * (d / 2 - i - R) + Math.sin(a) * R] as P3; });
  })), cap, deg);
}
/** Flat strip along a line in the XY plane, facing +Z. */
function strip(line: P2[], w: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  line.forEach(([x, y], i) => { const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * w / 2, ny = ((b[0] - a[0]) / l) * w / 2; pos.push(x + nx, y + ny, 0, x - nx, y - ny, 0); if (i) { const p = i * 2; idx.push(p - 2, p - 1, p, p - 1, p + 1, p); } });
  return geom(pos, undefined, idx);
}

/* ------------------------------------------------------------------ cat steps */
/** Soft ear, standing on y = 0, w wide, h high, broad side towards +Z (same shape as on the scratching tree). */
const ear = (w: number, h: number, seg: number) => turned([[0.5, 0], [0.48, 0.28], [0.34, 0.68], [0.14, 0.95]], seg, [false, true], 100).clone().scale(w, h, w * 0.5);
export function buildCatSteps(width = 2.4, up: 1 | -1 = 1): Piece {
  const g = new THREE.Group(), W = Math.max(2.1, width), D = 0.32, T = 0.038, P = 0.036, extra = W - 2.4;
  const X = (x: number) => up * x;
  /** shelf from x0 to x1, y = upper face of the oak; pad from x0 to p1; round = front corner radius at the start and at the end */
  const shelf = (x0: number, x1: number, y: number, p1: number, pad: THREE.Material, round: P2 = [0.13, 0.13]) => {
    const w = x1 - x0, rr: R4 = up > 0 ? [round[1], round[0], 0.02, 0.02] : [round[0], round[1], 0.02, 0.02], pw = p1 - x0 - 0.05, pr = (r: number) => Math.max(0.03, r - 0.025);
    put(g, plate(w, D, rr, [[0.012, -T], [0, -T + 0.012], [0, -0.011], [0.011, 0]]), oak(), { at: [X((x0 + x1) / 2), y, D / 2] });
    const e = p1 < x1 ? 0.045 : pr(round[1]);
    put(g, plate(pw, D - 0.05, up > 0 ? [e, pr(round[0]), 0.03, 0.03] : [pr(round[0]), e, 0.03, 0.03], [[0.004, 0], [0, P * 0.5], [0.009, P * 0.86], [0.034, P]], [3, 3, 1, 1], [false, true], 80), pad, { at: [X(x0 + 0.025 + pw / 2), y - 0.001, D / 2] });
    for (const bx of [x0 + 0.1, x1 - 0.1]) { // curved bracket below
      const o: P2[] = [[0, 0], [0, -0.094], [0.026, -0.094], [0.045, -0.062], [0.1, -0.03], [0.22, -0.016], [0.22, 0]];
      put(g, loft([-0.015, 0.015].map((x) => o.map(([z, y2]) => [x, y2, z] as P3)), [true, true], 40), oak(), { at: [X(bx), y - T + 0.004, 0] });
    }
  };
  const yA = 0.128, yB = 0.318, yC = 0.462, a0 = -W / 2, sw = 0.46 + extra * 0.25, gap = 0.07 + extra * 0.1, b0 = a0 + sw + gap, b1 = b0 + sw, c1 = W / 2, c0 = c1 - 0.94;
  shelf(a0, a0 + sw, yA, a0 + sw, cream()); shelf(b0, b1, yB, b1, cream(), [0.13, 0.05]);
  const denX = c1 - 0.325; shelf(c0, c1, yC, denX - 0.3, cream(), [0.05, 0.13]);

  // hanging bridge: slats threaded on two ropes
  const sagAt = (u: number) => lerp(yB - 0.014, yC - 0.014, u) - 0.052 * Math.sin(PI * u), bx = (u: number) => X(lerp(b1, c0, u)), L = c0 - b1, n = Math.max(4, Math.round(L / 0.088));
  for (const z of [0.065, 0.255]) {
    put(g, tube([-0.06, 0.12, 0.35, 0.62, 0.86, 1.06].map((u) => [bx(u), sagAt(clamp01(u)) + (u < 0 || u > 1 ? 0.004 : 0), z] as P3), 0.0095, { seg: 7, radial: 5 }), mat("sand", "fabric"));
  }
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, a = Math.atan2(sagAt(u + 0.02) - sagAt(u - 0.02), 0.04 * L); put(g, cbox((L / n) * 0.76, 0.026, D - 0.045, 0.009), oak(), { at: [bx(u), sagAt(u), D / 2], rot: [0, 0, up * a] }); }

  // the den: a rounded box with a padded round door and cat ears
  const den = new THREE.Group(), dd = 0.29, dw = 0.6, dh = 0.44, hy = 0.222, hr = 0.172, ring = 20; den.position.set(X(denX), yC, 0); g.add(den);
  const out = (i: number): P2[] => ([[1, 1, 0.17, 5], [-1, 1, 0.17, 5], [-1, -1, 0.07, 2], [1, -1, 0.07, 2]] as const).flatMap(([sx, sy, r, k], n) => Array.from({ length: k + 1 }, (_, j) => {
    const a = ((n + j / k) * PI) / 2, x = sx * (dw / 2 - r) + Math.cos(a) * (r - i), y = dh / 2 + sy * (dh / 2 - r) + Math.sin(a) * (r - i);
    return [x * (1 + 0.05 * Math.sin((y / dh) * PI)), y + (sy > 0 ? 0.012 * Math.cos((x / dw) * PI) : 0)] as P2; // cheeks and crown swell a little
  }));
  put(den, loft(([[0, 0], [0, dd - 0.035], [0.012, dd - 0.01], [0.036, dd]] as P2[]).map(([i, z]) => out(i).map(([x, y]) => [x, y, z] as P3)), [false, false], 60), oak());
  const fs = new THREE.Shape(out(0.0358).map((p) => new THREE.Vector2(...p)));
  fs.holes.push(new THREE.Path(Array.from({ length: ring }, (_, i) => new THREE.Vector2(Math.sin((i / ring) * TAU) * hr, hy + Math.cos((i / ring) * TAU) * hr))));
  put(den, new THREE.ShapeGeometry(fs, 1), oak(), { at: [0, 0, dd] });
  const rim = [1.1, 0.8, 0.5, 0.2, -0.12].map((q) => q * PI).map((a) => Array.from({ length: ring }, (_, i) => { const q = (i / ring) * TAU, R = hr + 0.002 + Math.cos(a) * 0.029; return [Math.sin(q) * R, hy + Math.cos(q) * R, dd - 0.002 + Math.max(-0.006, Math.sin(a) * 0.034)] as P3; }));
  put(den, loft(rim, [false, false], 100), sage());
  put(den, new THREE.CylinderGeometry(hr, hr, dd - 0.01, 14, 1, true).rotateX(PI / 2).scale(-1, 1, 1), cream(), { at: [0, hy, dd / 2], shadow: false });
  put(den, new THREE.CircleGeometry(hr, 14), cream(), { at: [0, hy, 0.008], shadow: false });
  put(den, form(0.31, 0.27, 0.09, [[0, 0.01], [0.012, 0.045], [0.08, 0.06]], 2, [false, true], 90), sage(), { at: [0, hy - hr + 0.006, 0.145], shadow: false });
  for (const s of [-1, 1]) for (const [w, h, m, dz] of [[0.17, 0.125, sage(), 0], [0.105, 0.085, cream(), 0.03]] as const)
    put(den, ear(w, h, dz ? 6 : 8), m, { at: [s * (dz ? 0.186 : 0.19), dz ? 0.417 : 0.4, 0.205 + dz], rot: [-0.08, -s * 0.2, -s * 0.36] });

  // felt ball below the long shelf
  const toy = new THREE.Group(); toy.name = "mv-toy"; toy.position.set(X(c0 + 0.2), yC - T + 0.002, 0.19); g.add(toy);
  put(toy, cyl(0.0035, 0.0035, 0.14, 4, true), cream(), { at: [0, -0.07, 0], shadow: false });
  put(toy, sph(0.043, 9, 6), sage(), { at: [0, -0.18, 0] });
  mergeStatic(toy); mergeStatic(g);
  return atRest(piece("catSteps", g, { footprint: [0, 0], height: yC + 0.52, anchors: [], mount: "wall" }, (k, t) => { toy.rotation.z = Math.sin(t * 2.3) * (0.03 + 0.17 * k); toy.rotation.x = Math.cos(t * 1.9) * (0.02 + 0.09 * k); }));
}

/* ------------------------------------------------------------------ bath bench */
/** Rolled towel along Z on y = 0; the spiral on its front is a strip in another colour. */
function towelRoll(parent: THREE.Object3D, r: number, len: number, m: THREE.Material, line: THREE.Material, at: P3, turn = 0) {
  const h = new THREE.Group(); h.position.set(...at); h.rotation.y = turn; parent.add(h);
  put(h, turned([[r * 0.8, -len / 2], [r, -len / 2 + 0.012], [r, len / 2 - 0.014], [r * 0.93, len / 2 - 0.003], [r * 0.75, len / 2]], 16, [false, true], 60).clone().rotateX(PI / 2), m, { at: [0, r, 0] });
  put(h, strip(Array.from({ length: 27 }, (_, i) => { const u = i / 26, a = -0.6 + u * TAU * 2.1, R = r * lerp(0.1, 0.8, u); return [Math.cos(a) * R, Math.sin(a) * R]; }), r * 0.1), line, { at: [0, r, len / 2 + 0.0015], shadow: false });
}
/** Thick towel folded twice, folds towards +Z, on y = 0: soft at every edge. */
function softFold(w: number, h: number, d: number): THREE.BufferGeometry {
  const r = h / 4, o: P2[] = []; // [z, y] of the section, folds in front
  for (const c of [r, 3 * r]) for (let j = 0; j <= 4; j++) { const a = lerp(c < h / 2 ? -1.45 : -1.05, c < h / 2 ? 1.05 : 1.45, j / 4); o.push([d / 2 - r + Math.cos(a) * r, c + Math.sin(a) * r]); }
  o.push([0, h + 0.003], [-d / 2 + 0.012, h - 0.004], [-d / 2, h * 0.72], [-d / 2 + 0.012, h / 2], [-d / 2, h * 0.28], [-d / 2 + 0.012, 0]);
  const at = (x: number, k: number) => o.map(([z, y]) => [x, lerp(y, h * (y > h / 2 ? 0.72 : 0.28), k), lerp(z, 0, k * 0.16)] as P3);
  return loft([at(-w / 2, 0.55), at(-w / 2 + 0.006, 0.18), at(-w / 2 + 0.02, 0), at(w / 2 - 0.02, 0), at(w / 2 - 0.006, 0.18), at(w / 2, 0.55)], [true, true], 65);
}
export function buildBathBench(width = 1.2): Piece {
  const g = new THREE.Group(), W = Math.max(0.9, width), D = 0.36, H = 0.42, T = 0.032, n = 5, sg = 0.013, sw = (D - sg * (n - 1)) / n;
  // seat: rounded slats; the outer two carry the round corners
  for (let i = 0; i < n; i++) {
    const first = i === 0, last = i === n - 1, big = sw * 0.85, sm = 0.016, r: R4 = [last ? big : sm, last ? big : sm, first ? big : sm, first ? big : sm], k: R4 = [last ? 3 : 1, last ? 3 : 1, first ? 3 : 1, first ? 3 : 1];
    put(g, plate(W, sw, r, [[0.008, 0], [0, 0.01], [0, T - 0.012], [0.004, T - 0.003], [0.013, T]], k, [true, true], 70), oak(), { at: [0, H - T, (i - (n - 1) / 2) * (sw + sg)] });
  }
  const lx = W / 2 - 0.13, h = H - T;
  for (const s of [-1, 1]) {
    put(g, cbox(0.05, 0.034, D - 0.05, 0.01), oak(), { at: [s * lx, h - 0.016, 0] });
    for (const z of [-1, 1]) put(g, post(h - 0.006, 0.0255, 0.0165, s * 0.035, z * 0.02, 10), oak(), { at: [s * lx, 0, z * 0.12] });
    put(g, cyl(0.0105, 0.0105, 0.27, 7, true), oak(), { at: [s * (lx + 0.024), 0.112, 0], rot: [PI / 2, 0, 0] });
  }
  for (let i = 0; i < 4; i++) put(g, cbox(2 * lx + 0.085, 0.018, 0.045, 0.007), oak(), { at: [0, 0.129, (i - 1.5) * 0.061] });
  const y1 = 0.137, linen = mat("linen", "fabric"), blush = mat("blush", "fabric");
  towelRoll(g, 0.066, 0.25, sage(), linen, [-lx + 0.12, y1, 0.0], 0.05); towelRoll(g, 0.062, 0.25, linen, sage(), [-lx + 0.255, y1, 0.005], -0.04);
  // towel and soap at the +X end
  const ex = W / 2 - 0.15;
  put(g, softFold(0.215, 0.092, 0.2), blush, { at: [ex, H, -0.055], rot: [0, -0.08, 0] });
  put(g, form(0.125, 0.082, 0.04, [[0.018, 0], [0, 0.015], [0.005, 0.017], [0.022, 0.007]], 2), mat("porcelain", "gloss"), { at: [ex - 0.005, H, 0.108], rot: [0, 0.12, 0] });
  put(g, form(0.072, 0.044, 0.02, [[0.004, 0.006], [0, 0.016], [0.004, 0.026], [0.014, 0.03]], 2, [false, true]), sage(), { at: [ex - 0.005, H, 0.108], rot: [0, 0.3, 0] });
  mergeStatic(g);
  const sx = -(0.27) / 2 - 0.005;
  return piece("bathBench", g, { footprint: [W, D], height: 0.51, anchors: [{ name: "seat", at: [sx, H, 0.03], facing: 0, pose: "sit", approach: [sx, 0.6] }] });
}

/* ------------------------------------------------------------------ robe hooks */
/** Body of a robe from the neck down: [y, half width, half depth, folds, middle z]. */
const ROBE: [number, number, number, number, number][] = [[-0.024, 0.036, 0.01, 0, 0.046], [-0.048, 0.084, 0.024, 0, 0.055], [-0.088, 0.13, 0.04, 0, 0.06], [-0.17, 0.146, 0.047, 0, 0.056], [-0.27, 0.139, 0.047, 0.1, 0.054], [-0.365, 0.13, 0.044, 0.15, 0.052], [-0.5, 0.15, 0.05, 0.75, 0.053], [-0.787, 0.176, 0.058, 1, 0.056], [-0.8, 0.164, 0.044, 1, 0.056]];
const robeRow = (y: number) => { let i = 0; while (i < ROBE.length - 2 && ROBE[i + 1]![0] > y) i++; const a = ROBE[i]!, b = ROBE[i + 1]!, k = clamp01((y - a[0]) / (b[0] - a[0])); return a.map((v, j) => lerp(v, b[j]!, k)) as [number, number, number, number, number]; };
/** Front of the robe at (x, y), without the folds. */
const robeZ = (x: number, y: number) => { const [, w, d, , z] = robeRow(y); return z + d * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / w, 2.4)), 1 / 2.4); };
/** Middle line of the collar: [x, y] from the neck to the belt. */
const COLLAR: P2[] = [[0.036, -0.018], [0.057, -0.075], [0.053, -0.14], [0.023, -0.25], [-0.012, -0.36]];
/** Open tube: rings of n points along a path, no ends. */
function pipeOpen(path: THREE.Vector3[], n: number, r: (u: number) => P2, end = false): THREE.BufferGeometry {
  const m = path.length - 1, side = V(1, 0, 0);
  return loft(path.map((p, i) => { const t = path[Math.min(m, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!).normalize(), a = side.clone().addScaledVector(t, -side.dot(t)).normalize(), b = t.clone().cross(a), [x, z] = r(i / m); return Array.from({ length: n }, (_, j) => { const q = p.clone().addScaledVector(a, Math.cos((j / n) * TAU) * x).addScaledVector(b, Math.sin((j / n) * TAU) * z); return [q.x, q.y, q.z] as P3; }); }), [false, end], 75);
}
/** Flat ribbon lying on something: face, two edges, no back. `out` = the way it faces; w = half width along the path. */
function band(path: THREE.Vector3[], w: (u: number) => number, th: number, out: THREE.Vector3): THREE.BufferGeometry {
  const pos: number[] = [], m = path.length - 1;
  const R = path.map((p, i) => { const t = path[Math.min(m, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!).normalize(), s = t.clone().cross(out).normalize(), n = s.clone().cross(t).normalize(), h = w(i / m); return ([[-h, -th], [-h * 0.9, 0], [h * 0.9, 0], [h, -th]] as P2[]).map(([a, b]) => p.clone().addScaledVector(s, a).addScaledVector(n, b).toArray()); });
  for (let i = 0; i < m; i++) for (let j = 0; j < 3; j++) { const a = R[i]![j]!, b = R[i]![j + 1]!, c = R[i + 1]![j]!, d = R[i + 1]![j + 1]!; pos.push(...a, ...b, ...c, ...b, ...d, ...c); }
  return smooth(geom(pos), 60);
}
/** Bathrobe; origin on the wall behind its hook, hanging down 0.8. side = which front lies on top. */
function robe(m: THREE.Material, trim: THREE.Material, side: 1 | -1, seed: number): THREE.Group {
  const g = new THREE.Group(), N = 14, pos: number[] = [], idx: number[] = [], FRONT = V(0, 0, 1);
  const open = (y: number) => { if (y > COLLAR[0]![1]) return 0; let i = 0; while (i < COLLAR.length - 2 && COLLAR[i + 1]![1] > y) i++; const a = COLLAR[i]!, b = COLLAR[i + 1]!; return lerp(a[0], b[0], clamp01((y - a[1]) / (b[1] - a[1]))); };
  ROBE.forEach(([y, w, d, f, zc], r) => {
    for (let i = 0; i <= N; i++) {
      const a = lerp(-0.6, PI + 0.6, i / N), c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.abs(c) ** 2.4 + Math.abs(s) ** 2.4, -1 / 2.4), wv = f * (0.013 * Math.sin(i * 1.8 + seed) + 0.005 * Math.sin(i + seed * 2));
      const x = c * (k * w + wv * 0.5), inn = s > 0 && Math.abs(x) < open(y) ? 0.03 : 0; // hollow between the two halves of the collar
      pos.push(x, y, zc + s * k * d + (s > 0 ? wv : 0) - inn);
      if (r) { const o = r * (N + 1), p = o + i, n = o + ((i + 1) % (N + 1)), q = p - N - 1, t = n - N - 1; idx.push(p, q, n, n, q, t); } // closed at the back, so that it throws a whole shadow
    }
  });
  for (let i = 1, o = (ROBE.length - 1) * (N + 1); i < N; i++) idx.push(o, o + i, o + i + 1);
  put(g, smooth(geom(pos, undefined, idx), 80), m);
  // sleeves with turned-up cuffs
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(s * 0.082, -0.092, 0.05), V(s * 0.134, -0.132, 0.062), V(s * 0.155, -0.26, 0.068), V(s * 0.16, -0.43, 0.074)]);
    put(g, pipeOpen([0, 0.2, 0.42, 0.7, 0.98].map((u) => c.getPoint(u)), 8, (u) => (u < 0.2 ? [0.014, 0.018] : [0.031 + 0.003 * u, 0.036 + 0.004 * u])), m);
    put(g, pipeOpen([0.835, 0.855, 1].map((u) => c.getPoint(u)), 8, (u) => (u < 0.1 ? [0.036, 0.041] : [0.0415, 0.047]), true), trim);
  }
  // shawl collar: one band from the belt, round the neck, down the other side and along the front edge to the hem
  const on = ([x, y]: P2, o: number) => V(side * x, y, robeZ(x, y) + o), up = COLLAR.map(([x, y]) => [-x, y] as P2).reverse();
  put(g, band([...up.slice(0, -1).map((p, i) => on(p, 0.008 + i * 0.001)), V(side * -0.036, -0.018, 0.084), V(0, 0.006, 0.062), V(side * 0.036, -0.018, 0.084), ...COLLAR.slice(1).map((p) => on(p, 0.014)), on([-0.017, -0.5], 0.021), on([-0.019, -0.79], 0.022)], (u) => (u < 0.8 ? 0.0245 : 0.014), 0.012, FRONT), trim);
  // belt: band, knot, two ends
  const yb = -0.372, kx = 0.032, bz = robeZ(kx, yb);
  put(g, band(Array.from({ length: 8 }, (_, i) => { const a = lerp(-0.1, PI + 0.1, i / 7), c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.abs(c) ** 2.4 + Math.abs(s) ** 2.4, -1 / 2.4); return V(-c * k * 0.139, yb, 0.052 + s * k * 0.062); }), () => 0.0165, 0.01, FRONT), trim);
  put(g, cbox(0.04, 0.036, 0.026, 0.011, "k"), trim, { at: [side * kx, yb, bz + 0.022] });
  for (const [dx, l] of [[-0.018, 0.2], [0.03, 0.155]] as P2[]) put(g, band([V(side * kx, yb, bz + 0.026), V(side * (kx + dx * 0.75), yb - l * 0.45, robeZ(kx, yb - l * 0.45) + 0.03), V(side * (kx + dx), yb - l, robeZ(kx, yb - l) + 0.028)], (u) => 0.011 + 0.003 * u, 0.009, FRONT), trim);
  return g;
}
export function buildRobeHooks(): Piece {
  const g = new THREE.Group(), W = 1.0, y0 = 0.82, ry = y0 + 0.012; // y0 = middle of the rail
  put(g, plate(W, 0.1, [0.049, 0.049, 0.049, 0.049], [[0, 0], [0, 0.02], [0.009, 0.029]], [4, 4, 4, 4], [false, true], 50), oak(), { at: [0, y0, 0], rot: [PI / 2, 0, 0] });
  put(g, plate(W - 0.05, 0.1, [0.045, 0.045, 0.004, 0.004], [[0, 0], [0, 0.015], [0.009, 0.024]], [3, 3, 1, 1]), oak(), { at: [0, y0 + 0.05, 0.05] });
  const xs = [-0.32, -0.105, 0.105, 0.32];
  for (const x of xs) {
    put(g, turned([[0.022, 0], [0.018, 0.008]], 8, [false, true], 60), brass(), { at: [x, ry - 0.01, 0.028], rot: [PI / 2, 0, 0] });
    put(g, tube([[x, ry - 0.008, 0.032], [x, ry - 0.022, 0.056], [x, ry - 0.026, 0.077], [x, ry - 0.008, 0.094], [x, ry + 0.012, 0.099]], 0.0078, { seg: 4, radial: 5 }), brass());
    put(g, sph(0.014, 5, 3), brass(), { at: [x, ry + 0.018, 0.1] });
  }
  const a = robe(mat("denim", "fabric"), cream(), 1, 0.4), b = robe(mat("blush", "fabric"), cream(), -1, 2.1);
  a.position.set(xs[0]!, y0 - 0.02, 0); b.position.set(xs[3]!, y0 - 0.02, 0); g.add(a, b);
  mergeStatic(g);
  return piece("robeHooks", g, { footprint: [0, 0], height: y0 + 0.074, anchors: [], mount: "wall" });
}

/* ------------------------------------------------------------------ stone path */
/** Flat pebble: n points on its outline r(i), domed top. */
function pebble(r: number[], h: number): THREE.BufferGeometry {
  const n = r.length, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const add = (R: number, y: number, a: number, up: number) => { pos.push(Math.cos(a) * R, y, Math.sin(a) * R); const m = V(Math.cos(a), up, Math.sin(a)).normalize(); nor.push(m.x, m.y, m.z); };
  r.forEach((R, i) => { const a = (i / n) * TAU; add(R, 0, a, 0.25); add(R * 0.8, h * 0.86, a, 1.6); });
  pos.push(0, h, 0); nor.push(0, 1, 0);
  for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, a + 1, b, b, a + 1, b + 1, a + 1, n * 2, b + 1); }
  return geom(pos, nor, idx);
}
export function buildStonePath(length = 2.0, width = 0.62): Piece {
  const g = new THREE.Group(), L = length, D = width, edge = 0.022, base = 0.009, gap = 0.007, X = L / 2 - edge, Z = D / 2 - edge, R = 0.13;
  put(g, plate(L, D, [R, R, R, R], [[0, 0], [0, base * 0.6], [0.004, base]], [4, 4, 4, 4], [false, true], 60), mat("linen", "fabric"), { shadow: false });
  // seeds, evened out so that the pebbles pack closely
  const count = Math.max(6, Math.min(46, Math.round((L * D) / 0.028))), cols = Math.max(1, Math.round(Math.sqrt((count * L) / D))), pts: P2[] = Array.from({ length: count }, (_, i) => [lerp(-X, X, (i + 0.5) / count) + (rnd(i, 1) - 0.5) * (L / cols), (rnd(i, 2) * 2 - 1) * Z]);
  const inside = ([x, z]: P2) => { const a = Math.abs(x) - (X - R + edge), b = Math.abs(z) - (Z - R + edge); return Math.abs(x) <= X && Math.abs(z) <= Z && (a < 0 || b < 0 || Math.hypot(a, b) < R - edge); };
  const grid: P2[] = []; for (let x = -X; x <= X; x += 0.024) for (let z = -Z; z <= Z; z += 0.024) if (inside([x, z])) grid.push([x, z]);
  for (let it = 0; it < 10; it++) {
    const sum = pts.map(() => [0, 0, 0]);
    for (const [x, z] of grid) { let b = 0, bd = 9; pts.forEach(([a, c], i) => { const d = (a - x) ** 2 + (c - z) ** 2; if (d < bd) { bd = d; b = i; } }); const s = sum[b]!; s[0]! += x; s[1]! += z; s[2]! += 1; }
    sum.forEach(([x, z, c], i) => { if (c) pts[i] = [x! / c, z! / c]; });
  }
  const tones = [mat("cream", "satin"), mat("sand", "satin"), mat("sage", "satin")], n = 11;
  pts.forEach(([x, z], i) => {
    // walls around this pebble: half way to each neighbour, and the edge of the mat
    const walls: P2[] = [[X - x, 0], [Z - z, PI / 2], [X + x, PI], [Z + z, -PI / 2]];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const cx = sx * (X - R + edge), cz = sz * (Z - R + edge), k = Math.SQRT1_2; walls.push([R - edge + ((cx - x) * sx + (cz - z) * sz) * k, Math.atan2(sz, sx)]); }
    pts.forEach(([a, c], j) => { const d = Math.hypot(a - x, c - z); if (j !== i && d < 0.5) walls.push([d / 2 - gap / 2, Math.atan2(c - z, a - x)]); });
    const raw = Array.from({ length: n }, (_, q) => { const a = (q / n) * TAU + i; return Math.pow(walls.reduce((s, [d, b]) => s + Math.pow(Math.max(0, Math.cos(a - b)) / Math.max(0.01, d), 5), 0), -1 / 5); }), r = raw.map((v, q) => v * 0.5 + (raw[(q + 1) % n]! + raw[(q + n - 1) % n]!) * 0.25);
    put(g, pebble(r, 0.017 + rnd(i, 5) * 0.003), tones[rnd(i, 7) < 0.45 ? 0 : rnd(i, 7) < 0.8 ? 1 : 2]!, { at: [x, base - 0.001, z], rot: [0, -i, 0] });
  });
  mergeStatic(g);
  return piece("stonePath", g, { footprint: [0, 0], height: 0.03, anchors: [] });
}
