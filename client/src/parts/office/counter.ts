/* Office pantry: the built-in kitchen run. Base cabinets, worktop with a hole for the sink, tiles, shelf, wall cabinets.
   No label of its own; the machines stand on it at COUNTER_SLOTS (x), worktop top at y = 0.78. */
import * as THREE from "three";
import { mat, put, rbox, lathe, caps, sph, piece, type ColorName, type Piece } from "./lod";
import { ease, finish, own, pad, rnd, slab, tube, weld } from "./util";
import { bits, bow, box, cabFront, facing, loft, mug, type Row } from "./counter-bits";

/** x of everything that stands on (or drops into) the worktop. */
export const COUNTER_SLOTS = { coffee: -1.85, kettle: -1.1, tea: -0.45, sink: 0.55, microwave: 1.95 } as const;
type P3 = [number, number, number];
const WALL = -0.34, FRONT = 0.291; // wall plane, back of the cabinet fronts
const c_ = (c: ColorName) => mat(c, "satin");

/** Storage jar: glass body with a shoulder, coloured lid with a knob; `fill` draws what is in it. */
function jar(parent: THREE.Object3D, x: number, y: number, z: number, lid: ColorName, h: number, fill: (g: THREE.Group) => void) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); const r = 0.08;
  fill(g);
  put(g, lathe([[r * 0.8, 0.002], [r, 0.014], [r, h - 0.03], [r * 0.86, h - 0.004]], 14), mat("glass", "glass"), { shadow: false });
  put(g, lathe([[r * 0.84, h - 0.008], [r * 1.0, h - 0.002], [r * 1.0, h + 0.022], [r * 0.86, h + 0.032], [0, h + 0.034]], 14), c_(lid));
  put(g, sph(0.019, 7, 5), c_("oak"), { at: [0, h + 0.044, 0] });
}

/** Woven basket: ribbed walls, thick rim, a leather loop. */
function basket(parent: THREE.Object3D, at: P3, w: number, h: number, d: number) {
  const g = new THREE.Group(); g.position.set(...at); parent.add(g); const ribs = 4, rows: Row[] = [[w * 0.86, d * 0.84, 0.05, 0.002]];
  for (let i = 0; i < ribs; i++) { const u = i / ribs, s = 0.9 + u * 0.08, y = 0.008 + u * (h - 0.04), q = (h - 0.04) / ribs; rows.push([w * s - 0.014, d * s - 0.014, 0.055, y + q * 0.02], [w * s + 0.004, d * s + 0.004, 0.06, y + q * 0.45]); }
  rows.push([w * 0.96, d * 0.96, 0.055, h - 0.03], [w, d, 0.065, h - 0.02], [w - 0.012, d - 0.012, 0.06, h], [w - 0.036, d - 0.036, 0.05, h - 0.006], [w - 0.05, d - 0.05, 0.05, h * 0.6]);
  put(g, loft(rows, 2, false, true), c_("linen"));
  put(g, tube([[-0.045, h - 0.045, d / 2 - 0.006], [-0.04, h - 0.09, d / 2 + 0.012], [0.04, h - 0.09, d / 2 + 0.012], [0.045, h - 0.045, d / 2 - 0.006]], 0.009, 8, 4), c_("walnut"));
  return g;
}

export function buildCounter(): Piece {
  const g = new THREE.Group();
  const glaze = mat("cream", "gloss"), front = c_("pine"), body = c_("charcoal"), oak = c_("oak"), brass = mat("brass", "metal"), linen = c_("linen"), wallFront = c_("sage");

  /* ---- base cabinets ---- */
  for (const s of [-1, 1]) put(g, rbox(0.024, 0.733, 0.642, 0.007, 1), front, { at: [s * 2.488, 0.3675, -0.008] }); // end panels down to the floor
  put(g, box(4.95, 0.094, 0.5), body, { at: [0, 0.048, -0.01] }); // recessed toe kick
  const X = [-2.474, -1.8, -0.93, 0.07, 1.03, 1.6, 2.474] as const, y0 = 0.1, y1 = 0.728;
  const carcass = (a: number, b: number, hi: number) => put(g, box(b - a, hi - 0.092, FRONT - 0.006 - WALL - 0.01), body, { at: [(a + b) / 2, (hi + 0.092) / 2, (FRONT - 0.006 + WALL + 0.01) / 2] });
  carcass(X[0], X[2], 0.74); carcass(X[4], X[6], 0.74); carcass(X[3], X[4], 0.55); // low under the basin
  put(g, box(X[4] - X[3], 0.186, 0.024), body, { at: [(X[3] + X[4]) / 2, 0.646, FRONT - 0.018] });
  const face = (a: number, b: number, lo: number, hi: number, panel = 0) => put(g, cabFront(b - a - 0.009, hi - lo, 0.022, panel), front, { at: [(a + b) / 2, (lo + hi) / 2, FRONT] });
  const pull = (x: number, y: number, len: number, up = false) => put(g, bow(len), brass, { at: [x, y, FRONT + 0.021], rot: [0, 0, up ? Math.PI / 2 : 0] });
  const drawers = (i: number, cuts: number[]) => { const a = X[i]!, b = X[i + 1]!; for (let k = 0; k < cuts.length - 1; k++) { face(a, b, cuts[k]! + (k ? 0.0045 : 0), cuts[k + 1]! - (k < cuts.length - 2 ? 0.0045 : 0)); pull((a + b) / 2, cuts[k + 1]! - 0.062, 0.26); } };
  const doors = (i: number) => { const a = X[i]!, b = X[i + 1]!, m = (a + b) / 2; face(a, m, y0, y1, 0.062); face(m, b, y0, y1, 0.062); pull(m - 0.036, y1 - 0.15, 0.17, true); pull(m + 0.036, y1 - 0.15, 0.17, true); };
  drawers(0, [y0, 0.33, 0.555, y1]); doors(1); doors(3); drawers(5, [y0, 0.42, y1]);
  // single door with a tea towel over its rail
  face(X[4], X[5], y0, y1, 0.062); const tx = (X[4] + X[5]) / 2, ry = 0.655, rz = FRONT + 0.058;
  put(g, bow(0.36, 0.038, 0.009), brass, { at: [tx, ry, FRONT + 0.021] });
  const hang = (r: number, f: number, b: number): [number, number][] => [[r, -f], [r * 1.25, -f * 0.55], [r, -0.01], [r * 0.7, r * 0.75], [0, r], [-r * 0.7, r * 0.75], [-r, -0.01], [-r * 0.8, -b]];
  const cloth = new THREE.Shape(); [...hang(0.021, 0.3, 0.2), ...hang(0.0115, 0.299, 0.199).reverse()].forEach(([z, y], i) => (i ? cloth.lineTo(z, y) : cloth.moveTo(z, y)));
  put(g, weld(slab(cloth, 0.21, 0.003, 4, 1)), linen, { at: [tx + 0.03, ry, rz], rot: [0, -Math.PI / 2, 0] });
  for (const [y, h] of [[0.402, 0.026], [0.438, 0.011]] as const) put(g, pad(0.214, 0.013, h, 0.003, 0.003, { n: 1, edgeSeg: 1 }), c_("apricot"), { at: [tx + 0.03, y, rz + 0.0195] });

  /* ---- open niche: oak lining, a shelf, baskets, trays, bowls ---- */
  const nx = (X[2] + X[3]) / 2, nw = X[3] - X[2] - 0.009, nh = y1 - y0, ny = (y0 + y1) / 2;
  const hollow = (w: number, h: number, back: number, frontZ: number, th: number): Row[] => [[w, h, 0.014, back], [w, h, 0.014, frontZ - 0.006], [w - 0.008, h - 0.008, 0.012, frontZ], [w - th * 2 + 0.006, h - th * 2 + 0.006, 0.014, frontZ], [w - th * 2, h - th * 2, 0.014, frontZ - 0.006], [w - th * 2, h - th * 2, 0.014, back + 0.02, 0, 0, true]];
  put(g, facing(loft(hollow(nw, nh, -0.31, FRONT + 0.022, 0.026), 2, false, true)), oak, { at: [nx, ny, 0] });
  put(g, rbox(nw - 0.053, 0.022, 0.55, 0.006, 1), oak, { at: [nx, 0.44, 0.005] });
  const fl = y0 + 0.0262;
  const bk = basket(g, [nx - 0.232, fl, 0.075], 0.42, 0.235, 0.4), bk2 = basket(g, [nx + 0.232, fl, 0.075], 0.42, 0.235, 0.4);
  (["apricot", "sky", "butter"] as const).forEach((c, i) => put(bk, caps(0.052, 0.2, 2, 8), c_(c), { at: [(i - 1) * 0.112, 0.21 + (i % 2) * 0.012, 0.02], rot: [Math.PI / 2, 0, 0] }));
  bits(bk2, c_("apricot"), [[-0.11, 0.21, 0.09], [0.01, 0.205, 0.1], [0.12, 0.21, -0.02]], [0.056, 0.054, 0.056], 8, 6);
  bits(bk2, c_("rose"), [[0.115, 0.21, 0.095], [-0.05, 0.215, -0.02]], [0.053, 0.05, 0.053], 8, 6);
  const sh = 0.4512; // top of the niche shelf
  (["sage", "linen", "apricot"] as const).forEach((c, i) => put(g, loft([[0.32, 0.27, 0.05, 0.001], [0.36, 0.31, 0.06, 0.02], [0.352, 0.302, 0.057, 0.024], [0.312, 0.262, 0.045, 0.008]], 3, false, true), c_(c), { at: [nx - 0.24 + (i % 2) * 0.008, sh + i * 0.0165, 0.1], rot: [0, (i - 1) * 0.03, 0] }));
  const bowls = (x: number, y: number, z: number, n: number, c: ColorName, r = 0.092) => { const pts: [number, number][] = [[r * 0.5, 0.001], [r * 0.56, 0.008]]; for (let i = 0; i < n; i++) pts.push([r * (i ? 0.93 : 0.95), 0.041 + i * 0.02], [r, 0.054 + i * 0.02]); const t = 0.054 + (n - 1) * 0.02; pts.push([r * 0.94, t], [r * 0.55, t - 0.04], [0, t - 0.044]); put(g, lathe(pts, 18), c === "cream" ? glaze : c_(c), { at: [x, y, z] }); };
  bowls(nx + 0.12, sh, 0.13, 2, "cream"); mug(g, "rose", [nx + 0.33, sh, 0.15], 0.047, 0.08, 0.6);

  /* ---- worktop with a soft nosing and the hole for the sink ---- */
  const S = COUNTER_SLOTS.sink;
  put(g, loft([[4.97, 0.65, 0.01, 0.735], [4.988, 0.668, 0.018, 0.738], [5, 0.68, 0.022, 0.75], [5, 0.68, 0.022, 0.765], [4.991, 0.671, 0.02, 0.776], [4.972, 0.652, 0.015, 0.78], [0.668, 0.428, 0.074, 0.78, S], [0.66, 0.42, 0.07, 0.774, S], [0.66, 0.42, 0.07, 0.736, S]], 3), oak);

  /* ---- tiles: big, soft, hand-set, three rows up to the wall cabinets ---- */
  put(g, box(5.0, 0.59, 0.014), c_("sand"), { at: [0, 1.069, WALL + 0.007] });
  const cols = 26, px = 5.0 / cols, py = 0.1915, tw = px - 0.01, th = py - 0.01;
  const tile = facing(loft([[tw, th, 0, 0.002], [tw - 0.013, th - 0.013, 0, 0.0085]], 0, false, true));
  for (let r = 0; r < 3; r++) for (let c = 0; c < cols; c++) put(g, tile, glaze, { at: [-2.5 + (c + 0.5) * px, 0.7845 + (r + 0.5) * py, WALL + 0.0125], rot: [(rnd(c, r + 2) - 0.5) * 0.022, (rnd(r, c + 9) - 0.5) * 0.022, 0] });
  put(g, rbox(1.985, 0.03, 0.03, 0.01, 1), glaze, { at: [-1.505, 1.376, WALL + 0.016] });

  /* ---- open shelf on brackets, left ---- */
  const sy = 1.462, sz = -0.21;
  put(g, pad(1.72, 0.256, 0.038, 0.03, 0.013, { n: 3 }), oak, { at: [-1.56, sy, sz] });
  for (const x of [-2.32, -1.44, -0.8]) {
    put(g, tube([[x, 1.27, WALL + 0.028], [x, 1.42, WALL + 0.024], [x, 1.436, WALL + 0.04], [x, 1.437, -0.115]], 0.009, 10, 5), brass);
    put(g, tube([[x, 1.3, WALL + 0.03], [x, 1.37, WALL + 0.09], [x, 1.432, -0.15]], 0.007, 5, 4), brass);
  }
  const st = sy + 0.0192;
  const heap = (n: number, r: number, y: number, s = 1): P3[] => Array.from({ length: n }, (_, i) => { const a = i * 2.4 + s, q = i === 0 ? 0 : r * (0.62 + 0.38 * rnd(i, s)); return [Math.cos(a) * q, y + rnd(i, s + 3) * 0.012 + (i === 0 ? 0.012 : 0), Math.sin(a) * q]; });
  const level = (j: THREE.Group, c: ColorName, h: number, f: "satin" | "gloss" = "satin") => put(j, lathe([[0.062, 0.006], [0.072, 0.016], [0.072, h], [0, h + 0.012]], 12), mat(c, f)); // what the jar is filled with
  jar(g, -2.27, st, sz, "rose", 0.185, (j) => { level(j, "walnut", 0.128); bits(j, c_("walnut"), heap(6, 0.05, 0.136), [0.023, 0.015, 0.016], 6, 4); });
  jar(g, -2.045, st, sz, "butter", 0.165, (j) => { level(j, "cream", 0.1, "gloss"); heap(8, 0.046, 0.114, 2).forEach((p, i) => put(j, box(0.029, 0.029, 0.029), glaze, { at: p, rot: [i, i * 1.7, i * 0.4] })); });
  jar(g, -1.82, st, sz, "sage", 0.2, (j) => { for (let i = 0; i < 6; i++) put(j, lathe([[0.054, 0], [0.061, 0.012], [0.05, 0.024], [0, 0.026]], 9), oak, { at: [(rnd(i, 4) - 0.5) * 0.018, 0.008 + i * 0.027, (rnd(i, 6) - 0.5) * 0.018], rot: [0, i, 0] }); bits(j, c_("walnut"), [[0.022, 0.169, 0.022], [-0.025, 0.169, 0.012], [0.0, 0.169, -0.028]], [0.009, 0.007, 0.009], 5, 3); });
  jar(g, -1.595, st, sz, "sky", 0.175, (j) => { level(j, "apricot", 0.11); bits(j, c_("apricot"), heap(7, 0.048, 0.122, 4), [0.03, 0.014, 0.018], 6, 4); });
  // mugs in two little stacks
  mug(g, "sky", [-1.27, st, sz + 0.01], 0.056, 0.086, -0.5); mug(g, "rose", [-1.27, st + 0.0865, sz + 0.01], 0.054, 0.084, 0.5);
  mug(g, "butter", [-1.05, st, sz + 0.02], 0.056, 0.086, 0.25);

  /* ---- wall cabinets, right ---- */
  const W = [-0.5, 0.466, 1.434, 2.4] as const, w0 = 1.36, w1 = 1.92, wm = (w0 + w1) / 2;
  for (const i of [0, 2] as const) {
    const a = W[i], b = W[i + 1]!, m = (a + b) / 2;
    put(g, rbox(b - a, w1 - w0, 0.316, 0.014, 1), wallFront, { at: [m, wm, WALL + 0.158] });
    for (const s of [-1, 1]) { const w = (b - a) / 2 - 0.012; put(g, cabFront(w, w1 - w0 - 0.014, 0.022, 0.056), wallFront, { at: [m + s * (w / 2 + 0.0045), wm, -0.021] }); put(g, lathe([[0.007, 0], [0.008, 0.014], [0.018, 0.022], [0.015, 0.034], [0, 0.035]], 8), brass, { at: [m + s * 0.036, w0 + 0.085, 0], rot: [Math.PI / 2, 0, 0] }); }
  }
  const oa = W[1], ob = W[2], om = (oa + ob) / 2, b0 = w0 + 0.0262;
  put(g, facing(loft(hollow(ob - oa - 0.004, w1 - w0, WALL + 0.004, 0, 0.026), 2, false, true)), oak, { at: [om, wm, 0] });
  put(g, rbox(ob - oa - 0.056, 0.02, 0.25, 0.006, 1), oak, { at: [om, 1.66, -0.185] });
  bowls(om - 0.28, b0, -0.14, 3, "sky", 0.102);
  const pile: [number, number][] = [[0.06, 0.001]]; for (let i = 0; i < 3; i++) pile.push([0.09, 0.004 + i * 0.018], [0.119, 0.014 + i * 0.018], [0.118, 0.019 + i * 0.018]); pile.push([0.084, 0.044], [0, 0.043]);
  put(g, lathe(pile, 18), glaze, { at: [om + 0.02, b0, -0.15] });
  const tp: P3 = [om + 0.29, b0, -0.15]; // round teapot
  put(g, lathe([[0.042, 0.001], [0.066, 0.02], [0.078, 0.055], [0.068, 0.088], [0.04, 0.104], [0.042, 0.108], [0.02, 0.119], [0.008, 0.122], [0.014, 0.134], [0, 0.141]], 16), c_("apricot"), { at: tp });
  put(g, tube([[-0.066, 0.04, 0], [-0.1, 0.062, 0], [-0.118, 0.1, 0], [-0.13, 0.106, 0]], 0.011, 6, 6), c_("apricot"), { at: tp });
  put(g, tube([[0.06, 0.092, 0], [0.108, 0.095, 0], [0.118, 0.058, 0], [0.07, 0.03, 0]], 0.0075, 9, 5), c_("apricot"), { at: tp });
  mug(g, "butter", [om - 0.3, 1.6705, -0.17], 0.052, 0.082, 0.4); mug(g, "rose", [om - 0.1, 1.6705, -0.17], 0.052, 0.082, 0.4); mug(g, "linen", [om + 0.1, 1.6705, -0.17], 0.052, 0.082, 0.4);

  /* ---- a plant on top, its shoots hanging over the edge ---- */
  const pot: P3 = [2.08, w1 + 0.0005, -0.17];
  put(g, lathe([[0.05, 0.001], [0.06, 0.008], [0.076, 0.1], [0.084, 0.105], [0.084, 0.126], [0.07, 0.126], [0.068, 0.108], [0, 0.112]], 14), c_("apricot"), { at: pot });
  const leaf = (x: number, y: number, z: number, l: number, rx: number, ry2: number) => put(g, sph(1, 6, 4), c_("leaf"), { at: [x, y, z], scale: [l * 0.6, l * 0.24, l], rot: [rx, ry2, 0] });
  for (let i = 0; i < 14; i++) { const a = i * 2.4, u = i / 13, q = 0.012 + 0.074 * u; leaf(pot[0] + Math.sin(a) * q, pot[1] + 0.205 - u * u * 0.075, pot[2] + Math.cos(a) * q, 0.054 + u * 0.01, -0.9 + u * 1.35, a); }

  /* ---- warm light strip under the wall cabinets, and the soft wash it throws on the tiles ---- */
  const strip = own("glowWarm", "glow", { emissiveIntensity: 0.7 });
  put(g, box(2.72, 0.014, 0.03), strip, { at: [0.95, w0 - 0.004, -0.09], shadow: false });
  finish(g);
  const glowMat = own("glowWarm", "glow", { transparent: true, opacity: 0.2, depthWrite: false, vertexColors: true, emissiveIntensity: 0.55 });
  const nxs = 14, nys = 5, wash = new THREE.PlaneGeometry(2.86, 0.57, nxs, nys), rgba = new Float32Array((nxs + 1) * (nys + 1) * 4), wp = wash.attributes.position!;
  for (let i = 0; i < wp.count; i++) { const u = Math.abs(wp.getX(i)) / 1.43, v = wp.getY(i) / 0.57 + 0.5; rgba.set([1, 1, 1, Math.min(1, (1 - u) * 5) * v ** 1.7], i * 4); } // bright on top, fading down and to the sides
  wash.setAttribute("color", new THREE.BufferAttribute(rgba, 4));
  const w = put(g, wash, glowMat, { at: [0.95, 1.074, WALL + 0.0245], shadow: false }); w.receiveShadow = false;
  return piece("office-counter", g, { footprint: [5.0, 0.68], height: 2.15, anchors: [] },
    (k) => { const e = ease(Math.min(1, Math.max(0, k))); strip.emissiveIntensity = 0.7 + e * 0.9; glowMat.opacity = 0.22 + e * 0.6; });
}
