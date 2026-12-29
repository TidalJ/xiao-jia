/* Larger pieces for the guest bath: sage tiles, brass, oak, white. Decoration, no game action behind them.
   buildTowelLadder   oak ladder leaning on the wall behind (-Z), two towels, a basket with rolled towels on the floor.
   buildLinenCabinet  arched cabinet: "mv-door" (glass, hinge on the left), k opens it.
   buildBathStool     round stool with a towel, soap and a bottle.
   buildFreeBath(water = true)  egg-shaped two-tone tub on brass feet, broad head end at -X (raised), floor tap behind it, board with book and
                      candle over the feet. One person fits (pose "spa", hands on the rim). "mv-water" is the surface with foam (left out
                      when water = false). animate(k, t): the water laps; k = tap running ("mv-stream"). Anchor "spa": the bather looks along +X.
   buildPartition(width = 1.6)  runs along X, same look from both sides: tiled foot, oak cap, fluted glass. The rounded end is at +X,
                      the straight end at -X goes against a wall (turn the piece by a quarter to divide a room).
   buildTilePanel(width = 2.4, height = 1.1)  wall cladding, back at z = 0, origin at its lower edge. */
import * as THREE from "three";
import { cyl, mat, mergeStatic, piece, put, type Piece } from "../shared/kit";
import { archPts, cbox, coils, dot, drape, FLAT, folded, form, geom, knob, loft, PI, post, reeds, rnd, roll, TAU, turned, V, type DrapeOpts } from "./fillers-kit";
import { clamp01, lerp, pipe, rprofile, rrect, slab, sweep, tube, type P2, type P3, atRest } from "./soft";

const oak = () => mat("oak", "satin"), brass = () => mat("brass", "metal"), por = () => mat("porcelain", "gloss"), linen = () => mat("linen", "fabric"), sageCloth = () => mat("sage", "fabric");

/* ------------------------------------------------------------------ towel ladder */
export function buildTowelLadder(): Piece {
  const g = new THREE.Group(), L = 1.5, lean = 0.222, z0 = 0.17, xs = 0.215;
  const lad = new THREE.Group(); lad.position.set(-0.15, 0.004, z0); lad.rotation.x = -lean; g.add(lad);
  const rail = rprofile(0.036, 0.046, 0.016, 1);
  for (const s of [-1, 1]) put(lad, sweep(rail, [0, 0.02, 0.5, L - 0.02, L].map((y) => V(s * (xs + 0.012 * (1 - y / L)), y, 0)), (u) => (u < 0.1 || u > 0.9 ? 0.72 : 1), V(0, 0, 1)), oak());
  const rungs = [0.26, 0.54, 0.82, 1.1, 1.37];
  for (const y of rungs) put(lad, cyl(0.0135, 0.0135, xs * 2 - 0.01, 8, true), oak(), { at: [0, y, 0], rot: [0, 0, PI / 2] });
  // big towel over the second rung from the top, a smaller one lower down; the fronts lie on the rungs, the backs hang straight
  const big: DrapeOpts = { r: 0.014, lb: -lean, wave: 0.005, waves: 3, nx: 6, nz: 11 }, small: DrapeOpts = { ...big, phase: 2.4 };
  put(lad, drape(0.35, 0.5, 0.4, big), linen(), { at: [0, rungs[3]!, 0] });
  for (const o of [[0.375, 0.415], [0.43, 0.445]] as P2[]) put(lad, drape(0.35, 0.5, 0.4, { ...big, only: o }), sageCloth(), { at: [0, rungs[3]!, 0], shadow: false });
  put(lad, drape(0.27, 0.33, 0.26, small), sageCloth(), { at: [0.045, rungs[1]!, 0] });
  put(lad, drape(0.27, 0.33, 0.26, { ...small, only: [0.24, 0.265] }), linen(), { at: [0.045, rungs[1]!, 0], shadow: false });
  // basket with three rolled towels
  const b = new THREE.Group(); b.position.set(0.275, 0, 0.03); g.add(b);
  put(b, coils(0.29, 0.29, 0.145, 0.19, 5, 0.03, 3), oak());
  [[0, -0.055, 0.052, 0.1], [2.1, 0.06, 0.05, -0.14], [4.2, 0.05, 0.048, 0.12]].forEach(([a, , r, t], i) => put(b, roll(r!, 0.24, 10), i === 1 ? sageCloth() : linen(), { at: [Math.sin(a!) * 0.062, 0.17, Math.cos(a!) * 0.062 + r!], rot: [-PI / 2 + t! * 0.6, 0, 0] }));
  mergeStatic(g);
  return piece("towelLadder", g, { footprint: [0.84, 0.4], height: 1.47, anchors: [] });
}

/* ------------------------------------------------------------------ linen cabinet */
const shapeOf = (p: THREE.Vector2[], dy = 0) => new THREE.Shape(p.map((v) => new THREE.Vector2(v.x, v.y + dy)));
const holeOf = (p: THREE.Vector2[], dy = 0) => new THREE.Path(p.map((v) => new THREE.Vector2(v.x, v.y + dy)).reverse());
export function buildLinenCabinet(): Piece {
  const g = new THREE.Group(), W = 0.7, D = 0.4, H = 1.6, y0 = 0.09, t = 0.032, rise = 0.3, gy = 0.53, sage = sageCloth(), lin = linen();
  const top = H - y0, iw = W - 2 * t, outline = shapeOf(archPts(W, top, rise, 12));
  outline.holes.push(holeOf(archPts(iw, top - t - (gy - y0), rise - t * 0.6, 10), gy - y0)); // glass part
  outline.holes.push(new THREE.Path(rrect(iw, gy - y0 - 2 * t, 0.012).getPoints(1).reverse().map((v) => new THREE.Vector2(v.x, v.y + (gy - y0) / 2))));
  const Zb = -D / 2, zf = D / 2 - 0.03;
  put(g, slab(outline, D - 0.03, 0.014, 1, 1), oak(), { at: [0, y0, (Zb + zf) / 2] });
  put(g, slab(shapeOf(archPts(W - 0.03, top - 0.015, rise, 10), 0.008), 0.012, 0, 1, 1), lin, { at: [0, y0, Zb + 0.012] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, post(y0 + 0.012, 0.027, 0.019, sx * 0.014, sz * 0.014), oak(), { at: [sx * (W / 2 - 0.075), 0, sz * (D / 2 - 0.075)] });
  const s1 = 0.86, s2 = 1.17;
  for (const y of [s1, s2]) put(g, cbox(iw, 0.018, D - 0.08, 0.004), oak(), { at: [0, y, -0.005] });
  // towels: two piles below, rolls on the middle shelf, bottles in the arch
  const f0 = gy + 0.001, pz = 0.0;
  put(g, folded(0.26, 0.174, 0.25, 3), lin, { at: [-0.15, f0, pz] }); put(g, folded(0.25, 0.058, 0.24, 1), sage, { at: [-0.15, f0 + 0.175, pz] });
  put(g, folded(0.26, 0.116, 0.25, 2), sage, { at: [0.15, f0, pz] }); put(g, folded(0.25, 0.058, 0.24, 1), lin, { at: [0.15, f0 + 0.117, pz] });
  const r0 = s1 + 0.01;
  [[-0.225, 0], [-0.095, 0], [-0.16, 1], [0.03, 0]].forEach(([x, r], i) => put(g, roll(0.063, 0.25, 9), i % 2 ? sage : lin, { at: [x!, r0 + r! * 0.1, 0.01 + rnd(i) * 0.02] }));
  put(g, coils(0.19, 0.22, 0.04, 0.13, 3, 0.012, 1), oak(), { at: [0.185, r0, 0.01] });
  put(g, folded(0.14, 0.06, 0.17, 1), lin, { at: [0.185, r0 + 0.095, 0.01] });
  const b0 = s2 + 0.01;
  const bottle = (x: number, z: number, r: number, h: number, m: THREE.Material) => { put(g, turned([[r, 0.0], [r, h * 0.72], [r * 0.75, h * 0.86], [r * 0.36, h * 0.92], [r * 0.36, h]], 10, [false, true], 50), m, { at: [x, b0, z] }); put(g, cyl(r * 0.44, r * 0.44, 0.025, 8), brass(), { at: [x, b0 + h + 0.01, z] }); };
  bottle(-0.2, 0.02, 0.036, 0.15, sage); bottle(-0.105, -0.01, 0.03, 0.2, lin); bottle(-0.03, 0.05, 0.032, 0.1, sage);
  put(g, turned([[0.05, 0], [0.066, 0.02], [0.066, 0.07], [0.05, 0.09], [0.054, 0.1]], 12, [false, true], 60), lin, { at: [0.13, b0, 0.01] });
  put(g, turned([[0.056, 0.1], [0.056, 0.112], [0.012, 0.118], [0.016, 0.135], [0.008, 0.142]], 12, [false, true], 60), oak(), { at: [0.13, b0, 0.01] });
  // two reeded drawers, like the vanity
  const dh = (gy - y0 - 2 * t + 0.012) / 2;
  for (const i of [0, 1]) {
    const cy = y0 + t - 0.009 + dh / 2 + i * (dh + 0.006);
    put(g, cbox(iw + 0.022, dh, 0.016, 0.006), oak(), { at: [0, cy, zf + 0.008] });
    put(g, reeds(iw - 0.02, dh - 0.036, 14, 0.012, 3), oak(), { at: [0, cy - (dh - 0.036) / 2, zf + 0.0145] });
    put(g, knob(), brass(), { at: [0, cy, zf + 0.022] });
  }
  // glass door
  const door = new THREE.Group(), hx = -iw / 2 - 0.011, dw = iw + 0.022, dH = top - t - (gy - y0) + 0.014, bar = 0.044; door.name = "mv-door"; door.position.set(hx, gy - 0.004, zf + 0.002); g.add(door);
  const fr = shapeOf(archPts(dw, dH + 0.006, rise - t * 0.6, 12)); fr.holes.push(holeOf(archPts(dw - 2 * bar, dH - 2 * bar + 0.004, rise - t * 0.6 - bar * 0.6, 10), bar));
  put(door, slab(fr, 0.024, 0.007, 1, 1), oak(), { at: [dw / 2, 0, 0.012] });
  put(door, new THREE.ShapeGeometry(shapeOf(archPts(dw - 2 * bar + 0.01, dH - 2 * bar + 0.01, rise - t * 0.6 - bar * 0.6, 10), bar - 0.003)), mat("glass", "glass"), { at: [dw / 2, 0, 0.012], shadow: false });
  put(door, new THREE.ShapeGeometry(shapeOf(archPts(dw - 2 * bar + 0.01, dH - 2 * bar + 0.01, rise - t * 0.6 - bar * 0.6, 10), bar - 0.003)), mat("glass", "glass"), { at: [dw / 2, 0, 0.0105], rot: [0, PI, 0], shadow: false });
  const lean = (x: number, w: number, y1: number, y2: number, l: number) => new THREE.Shape([V(x, y1, 0), V(x + w, y1, 0), V(x + w + l, y2, 0), V(x + l, y2, 0)].map((v) => new THREE.Vector2(v.x, v.y)));
  for (const s of [lean(0.12, 0.09, 0.2, 0.86, 0.17), lean(0.245, 0.025, 0.2, 0.86, 0.17)]) put(door, new THREE.ShapeGeometry(s), mat("glass", "glass"), { at: [0, 0, 0.0135], shadow: false });
  put(door, knob(), brass(), { at: [dw - bar / 2, 0.36, 0.024] });
  mergeStatic(door); mergeStatic(g);
  return piece("linenCabinet", g, { footprint: [W, D], height: H, anchors: [{ name: "use", at: [0.08, 0, 0.6], facing: PI, pose: "stand", approach: [0.08, 0.66] }] }, (k) => { door.rotation.y = -clamp01(k) * 1.95; });
}

/* ------------------------------------------------------------------ stool */
export function buildBathStool(): Piece {
  const g = new THREE.Group(), H = 0.42, R = 0.18;
  put(g, turned([[R - 0.03, H - 0.05], [R - 0.004, H - 0.036], [R, H - 0.022], [R - 0.002, H - 0.008], [R - 0.014, H], [R - 0.05, H - 0.006]], 22, [true, true], 60), oak());
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + PI / 6; put(g, post(H - 0.035, 0.022, 0.015, 0.055, 0), oak(), { at: [Math.sin(a) * 0.105, 0, Math.cos(a) * 0.105], rot: [0, a - PI / 2, 0] }); }
  put(g, tube(Array.from({ length: 12 }, (_, i) => [Math.sin((i / 12) * TAU) * 0.139, 0.17, Math.cos((i / 12) * TAU) * 0.139] as P3), 0.0085, { seg: 18, radial: 5, closed: true }), oak());
  const y = H - 0.005;
  put(g, folded(0.19, 0.075, 0.17, 2), sageCloth(), { at: [-0.045, y, -0.045], rot: [0, 0.35, 0] });
  put(g, turned([[0.034, 0], [0.036, 0.1], [0.024, 0.116], [0.012, 0.121], [0.012, 0.13]], 10, [false, true], 50), linen(), { at: [0.105, y, -0.06] });
  put(g, pipe([[0.105, y + 0.125, -0.06], [0.105, y + 0.158, -0.06], [0.085, y + 0.154, -0.025]], 0.0055, 0.012, 5, 2), brass());
  // soap in a shell dish
  put(g, form(0.12, 0.085, 0.042, [[0.016, 0], [0.0, 0.016], [0.004, 0.018], [0.02, 0.007]], 3), linen(), { at: [0.05, y, 0.095], rot: [0, 0.25, 0] });
  put(g, form(0.07, 0.045, 0.02, [[0.004, 0.006], [0, 0.014], [0.003, 0.024], [0.012, 0.028]], 2), sageCloth(), { at: [0.05, y, 0.095], rot: [0, 0.4, 0] });
  mergeStatic(g);
  return piece("bathStool", g, { footprint: [0.4, 0.4], height: 0.58, anchors: [] });
}

/* ------------------------------------------------------------------ free-standing bath */
/* Cut to both characters in the pose "spa" (every skin point over 15 s, normal and heaviest weight), measured from the seat: elbows reach
   0.387 to the side at 0.24 to 0.36 height, hands 0.428 with their underside at 0.36, knees 0.32 high, toes 0.49 ahead, back 0.19 and
   hair 0.36 behind (hair from 0.40 up). So: inner edge 0.392 to the side, level rim at 0.359 under the hands, water at 0.265. */
const BATH = { n: 34, /* seat of the bather */ x: -0.265, y: 0.19, z: 0.02, /* widest line, behind the hands */ wide: -0.05, rim: 0.359, rise: 0.09, water: 0.265 };
/** the crest of the rim over the seat: level under hands and board, higher behind the head */
const bathRim = (u: number) => { const k = clamp01((-0.02 - u) / 0.38); return BATH.rim + BATH.rise * k * k * (3 - 2 * k); };
/** Egg-shaped ring, broad at the shoulders: reach to the head end, to the foot end, to the side; height over the seat, or offset from the rim. */
const bathRing = (() => {
  const at = (w: number, h: number, f: number, b: number): P2 => { const c = Math.cos(w), s = Math.sin(w), e = 2.22, k = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e); return [c * k * (c < 0 ? h : f), s * k * b]; };
  // directions in even steps of way along the rim plus turn, so that the ends are as smooth as the long sides
  const M = 720, q = Array.from({ length: M + 2 }, (_, i) => at((i / M) * TAU, 0.375, 1.01, 0.435)), head = (i: number) => Math.atan2(q[i + 1]![1] - q[i]![1], q[i + 1]![0] - q[i]![0]), len = [0];
  for (let i = 0; i < M; i++) { const d = Math.abs(head(i + 1 > M ? 1 : i + 1 === M ? 0 : i + 1) - head(i)); len.push(len[i]! + Math.hypot(q[i + 1]![0] - q[i]![0], q[i + 1]![1] - q[i]![1]) + 0.22 * Math.min(d, TAU - d)); }
  const dirs = Array.from({ length: BATH.n }, (_, i) => { const l = (i / BATH.n) * len[M]!; let j = 0; while (len[j + 1]! < l) j++; return ((j + (l - len[j]!) / (len[j + 1]! - len[j]!)) / M) * TAU; });
  return (h: number, f: number, b: number, y: number | { rim: number }): P3[] => dirs.map((w) => { const [x, z] = at(w, h, f, b), u = x + BATH.wide; return [BATH.x + u, BATH.y + (typeof y === "number" ? y : bathRim(u) + y.rim), z]; });
})();
export function buildFreeBath(water = true): Piece {
  const g = new THREE.Group(), zc = BATH.z, inside = new THREE.Group(), X = (u: number) => BATH.x + u, Y = (v: number) => BATH.y + v; g.add(inside); inside.position.z = zc;
  const R = bathRing, mix = (p: P3[], q: P3[], k: number) => p.map((v, i) => v.map((n, j) => lerp(n, q[i]![j]!, k)) as P3);
  /** ring of the rolled rim, d outside its inner edge */
  const roll = (d: number, y: number) => R(0.33 + d, 0.96 + d, 0.392 + d, { rim: y });
  // outside
  const low = R(0.328, 0.972, 0.403, 0.16), lip = roll(0.046, -0.032);
  put(inside, loft([R(0.135, 0.69, 0.17, -0.058), R(0.21, 0.805, 0.265, -0.045), R(0.265, 0.885, 0.335, 0.002), R(0.303, 0.94, 0.38, 0.075), low, mix(low, lip, 0.5), lip], [true, false], 80), mat("sage", "gloss"));
  // rim and inside
  const edge = roll(-0.004, -0.04);
  put(inside, loft([roll(0.04, -0.036), roll(0.068, -0.035), roll(0.08, -0.02), roll(0.074, -0.006), roll(0.052, 0), roll(0.026, 0), roll(0.007, -0.011), edge,
    R(0.305, 0.935, 0.381, 0.24), R(0.265, 0.892, 0.353, 0.14), R(0.22, 0.83, 0.305, 0.05), R(0.165, 0.73, 0.225, -0.016)], [false, true], 80, true), por());
  put(inside, dot(0.028, 0.006, 0.002, 12), brass(), { at: [X(0.6), Y(-0.016), 0] });
  // turned brass feet, leaning out a little
  for (const [u, b] of [[-0.155, 0.225], [0.6, 0.21]] as P2[]) for (const s of [-1, 1]) put(inside, turned([[0.022, 0], [0.036, 0.014], [0.032, 0.042], [0.018, 0.06], [0.03, 0.102], [0.05, 0.176]], 9, [false, false], 70), brass(), { at: [X(u), 0.005, s * b], rot: [-s * 0.16, 0, Math.sign(u) * 0.14] });
  // floor tap behind the tub
  const tx = X(0.36), tz = zc - 0.482, ty = 0.69, out = 0.215;
  for (const s of [-1, 1]) {
    put(g, dot(0.03, 0.012, 0.004, 10), brass(), { at: [tx + s * 0.075, 0, tz] });
    put(g, cyl(0.0115, 0.0115, ty, 8, true), brass(), { at: [tx + s * 0.075, ty / 2, tz] });
    put(g, cyl(0.017, 0.017, 0.05, 8), brass(), { at: [tx + s * 0.12, ty, tz], rot: [0, 0, PI / 2] });
    for (const r of [0, PI / 2]) put(g, cbox(0.012, 0.075, 0.012, 0.005), brass(), { at: [tx + s * 0.153, ty, tz], rot: [r + 0.4, 0, 0] });
  }
  put(g, cyl(0.02, 0.02, 0.2, 10), brass(), { at: [tx, ty, tz], rot: [0, 0, PI / 2] });
  put(g, tube([[tx, ty, tz], [tx, ty + 0.1, tz], [tx, ty + 0.172, tz + 0.055], [tx, ty + 0.172, tz + out - 0.055], [tx, ty + 0.11, tz + out - 0.005], [tx, ty + 0.08, tz + out]], 0.0135, { seg: 12, radial: 6 }), brass());
  // board with an open book and a candle, over the feet
  const tray = new THREE.Group(); tray.position.set(X(0.62), Y(BATH.rim + 0.001), zc); g.add(tray);
  put(tray, slab(rrect(0.2, 0.82, 0.045), 0.02, 0.006, 2, 1), oak(), { at: [0, 0.01, 0], rot: FLAT });
  for (const s of [-1, 1]) put(tray, cbox(0.15, 0.022, 0.018, 0.004), oak(), { at: [0, -0.01, s * 0.27] });
  put(tray, openBook(0.17, 0.125), por(), { at: [0, 0.0265, 0.1], rot: [0, PI / 2 + 0.12, 0], shadow: false });
  put(tray, cbox(0.182, 0.007, 0.135, 0.003), mat("sage", "gloss"), { at: [0, 0.0235, 0.1], rot: [0, PI / 2 + 0.12, 0] });
  put(tray, turned([[0.046, 0], [0.056, 0.012], [0.05, 0.014], [0.036, 0.006]], 12, [false, true], 60), brass(), { at: [0, 0.02, -0.14] });
  put(tray, turned([[0.028, 0.004], [0.028, 0.082], [0.022, 0.088], [0.01, 0.083]], 10, [false, true], 50), por(), { at: [0, 0.02, -0.14] });
  put(tray, turned([[0.002, 0.082], [0.0085, 0.098], [0.006, 0.112], [0.001, 0.128]], 6, [false, true], 80), brass(), { at: [0, 0.02, -0.14], shadow: false });
  // water with foam, stream
  let wg: THREE.Group | null = null; const wl = Y(BATH.water);
  if (water) {
    wg = new THREE.Group(); wg.name = "mv-water"; wg.position.set(0, wl, zc); g.add(wg);
    const o = R(0.319, 0.947, 0.391, 0); put(wg, new THREE.ShapeGeometry(new THREE.Shape(o.map(([x, , z]) => new THREE.Vector2(x, -z)))), mat("water", "gloss"), { rot: FLAT, shadow: false });
    // [ahead of the seat, to the side, radius]: along the wall beside the legs, at the foot end, one behind the shoulder
    const bub: [number, number, number][] = [[0.27, 0.29, 0.07], [0.35, 0.262, 0.055], [0.33, 0.31, 0.045], [0.19, 0.315, 0.05], [0.24, 0.232, 0.04], [0.79, 0.03, 0.07], [0.815, -0.055, 0.05], [0.745, -0.06, 0.042], [0.2, -0.325, 0.045], [0.265, -0.33, 0.036]];
    for (const [x, z, r] of bub) put(wg, turned([[r, -0.004], [r * 0.86, r * 0.45], [r * 0.4, r * 0.8]], 9, [false, true], 90), por(), { at: [X(x), 0, z], shadow: false });
    mergeStatic(wg);
  }
  const st = new THREE.Group(); st.name = "mv-stream"; st.position.set(tx, ty + 0.085, tz + out); g.add(st);
  const fall = ty + 0.085 - (water ? wl : Y(-0.016)); put(st, cyl(0.008, 0.0065, fall, 7, true), mat("water", "gloss"), { at: [0, -fall / 2, 0], shadow: false }); st.visible = false;
  mergeStatic(g);
  return atRest(piece("freeBath", g, {
    footprint: [1.46, 1.0], height: 0.88,
    anchors: [{ name: "spa", at: [BATH.x, BATH.y, zc], facing: PI / 2, pose: "spa", approach: [-0.2, 0.84] }],
  }, (k, t) => {
    st.visible = k > 0.02; st.scale.set(k * (1 + 0.06 * Math.sin(t * 21)), 1, k);
    if (wg) { wg.position.y = wl + 0.003 * Math.sin(t * 1.1); wg.rotation.x = 0.006 * Math.sin(t * 0.9); wg.rotation.z = 0.004 * Math.sin(t * 0.7 + 1); }
  }));
}
/** Two pages swelling from the spine; spine along Z, lying flat. */
function openBook(w: number, d: number): THREE.BufferGeometry {
  const xs = [-1, -0.75, -0.4, -0.12, 0, 0.12, 0.4, 0.75, 1], pos: number[] = [], idx: number[] = [];
  xs.forEach((u) => { const a = Math.abs(u), y = 0.004 + 0.016 * Math.pow(Math.sin(Math.min(1, a * 1.15 + 0.02) * PI * 0.72), 0.8); for (const s of [-1, 1]) pos.push((u * w) / 2, y, (s * d) / 2); });
  for (let i = 0; i < xs.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return geom(pos, undefined, idx);
}

/* ------------------------------------------------------------------ tiles */
/** One glazed tile standing 6 mm proud, leaning a hair so that each catches the light differently. No back. Centre at z = 0. */
function tile(w: number, h: number, i: number, d = 0.007): THREE.BufferGeometry {
  const b = 0.004, ax = (rnd(i, 1) - 0.5) * 0.07, ay = (rnd(i, 2) - 0.5) * 0.09, f = (x: number, y: number, z: number): P3 => [x, y, z + y * ax * 0.4 + x * ay];
  const o: P3[] = [f(-w / 2, -h / 2, 0), f(w / 2, -h / 2, 0), f(w / 2, h / 2, 0), f(-w / 2, h / 2, 0)], q: P3[] = [f(-w / 2 + b, -h / 2 + b, d), f(w / 2 - b, -h / 2 + b, d), f(w / 2 - b, h / 2 - b, d), f(-w / 2 + b, h / 2 - b, d)];
  const n = V(-ay, -ax * 0.4, 1).normalize(), pos: number[] = [], nor: number[] = [], side: P3[] = [[0, -1, 0.35], [1, 0, 0.35], [0, 1, 0.35], [-1, 0, 0.35]];
  const add = (p: P3[], m: THREE.Vector3[]) => [0, 1, 2, 0, 2, 3].forEach((k) => { pos.push(...p[k]!); nor.push(m[k]!.x, m[k]!.y, m[k]!.z); });
  add(q, [n, n, n, n]);
  for (let k = 0; k < 4; k++) { const l = (k + 1) % 4, s = V(...side[k]!).normalize(); add([o[k]!, o[l]!, q[l]!, q[k]!], [s, s, n, n]); }
  return geom(pos, nor);
}
/** Field of upright tiles, w × h, lower edge at y = 0, centred on x, back at z = 0. */
function tiles(parent: THREE.Object3D, w: number, h: number, cols: number, rows: number, m: THREE.Material, seed = 0, gap = 0.008) {
  const tw = w / cols, th = h / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) put(parent, tile(tw - gap, th - gap, i * 31 + j * 7 + seed), m, { at: [-w / 2 + (i + 0.5) * tw, (j + 0.5) * th, 0], shadow: false });
}
/** Bar along X with a half-round front (bullnose), back at z = 0. */
const nose = (w: number, h: number, d: number, k = 5) => {
  const r = Math.min(h / 2, d), s: P2[] = [[0, -h / 2]]; for (let i = 0; i <= k; i++) { const a = -PI / 2 + (i / k) * PI; s.push([d - r + Math.cos(a) * r, Math.sin(a) * (h / 2)]); } s.push([0, h / 2]);
  return loft([-w / 2, w / 2].map((x) => s.map(([z, y]) => [x, y, z] as P3)), [true, true], 50);
};
export function buildTilePanel(width = 2.4, height = 1.1): Piece {
  const g = new THREE.Group(), base = 0.07, cap = 0.045, cols = Math.max(1, Math.round(width / 0.115)), field = height - base - cap - 0.004, rows = Math.max(1, Math.round(field / 0.245));
  put(g, cbox(width, height - 0.01, 0.014, 0.003, "b"), por(), { at: [0, (height - 0.01) / 2, 0.007], shadow: false });
  tiles(g, width - 0.004, field, cols, rows, mat("sage", "gloss"), 0); g.children.slice(1).forEach((c) => c.position.add(V(0, base + 0.002, 0.0135)));
  put(g, nose(width, cap, 0.034), mat("sage", "gloss"), { at: [0, height - cap / 2, 0] });
  put(g, nose(width, base, 0.024, 3), por(), { at: [0, base / 2, 0] });
  mergeStatic(g);
  return piece("tilePanel", g, { footprint: [0, 0], height, anchors: [], mount: "wall" });
}

/* ------------------------------------------------------------------ partition */
export function buildPartition(width = 1.6): Piece {
  const g = new THREE.Group(), h1 = 0.6, T = 0.1, H = 1.42, sage = mat("sage", "gloss"), x1 = width / 2, r = T / 2;
  // foot: a wall with one rounded end
  put(g, slab(rrect(width - 0.02, T - 0.004, [0.004, r, r, 0.004]), h1, 0, 4, 1), por(), { at: [-0.01, h1 / 2, 0], rot: FLAT });
  put(g, slab(rrect(width, T + 0.026, [0.004, r + 0.012, r + 0.012, 0.004]), 0.06, 0.008, 4, 1), por(), { at: [0, 0.03, 0], rot: FLAT });
  const fw = width - 0.064, cols = Math.max(1, Math.round(fw / 0.115)), fh = h1 - 0.066, cx = -x1 + fw / 2 + 0.003;
  for (const s of [0, 1]) { const f = new THREE.Group(); f.position.set(cx, 0.063, (s ? -1 : 1) * (T / 2 - 0.003)); f.rotation.y = s * PI; tiles(f, fw, fh, cols, 2, sage, s * 99); g.add(f); }
  // rounded end: two courses of curved tiles
  for (const j of [0, 1]) for (const i of [0, 1, 2]) put(g, curved(r - 0.003, fh / 2 - 0.008, -PI / 2 + (i / 3) * PI + 0.05, -PI / 2 + ((i + 1) / 3) * PI - 0.05), sage, { at: [x1 - 0.01 - r, 0.063 + (j + 0.5) * (fh / 2), 0], shadow: false });
  const cr = r + 0.03, sill = (i: number, y: number): P3[] => [[-x1 + i * 0.4, y, -(cr - i)], [-x1 + i * 0.4, y, cr - i], ...Array.from({ length: 11 }, (_, n) => { const a = PI / 2 - (n / 10) * PI; return [x1 + 0.012 - cr + Math.cos(a) * (cr - i), y, Math.sin(a) * (cr - i)] as P3; })];
  put(g, loft([sill(0.009, h1), sill(0, h1 + 0.009), sill(0, h1 + 0.023), sill(0.0035, h1 + 0.0305), sill(0.011, h1 + 0.034)], [true, true], 60), oak());
  // fluted glass in a slim brass line that bends over the free end
  const gy = h1 + 0.034, gx0 = -x1 + 0.02, gx1 = x1 - 0.07, gw = gx1 - gx0, gh = H - gy, bend = 0.2, gm = mat("glass", "glass");
  const topAt = (x: number) => { const d = Math.abs(x) - (gw / 2 - bend); return d <= 0 ? gh - 0.008 : gh - bend + Math.sqrt(Math.max(0, bend * bend - d * d)) - 0.008; };
  const n = Math.round(gw / 0.05);
  for (const s of [0, 1]) put(g, reeds(gw - 0.01, (x) => topAt(x), n, 0.012, 3), gm, { at: [(gx0 + gx1) / 2, gy, 0], rot: [0, s * PI, 0], shadow: false });
  put(g, pipe([[gx0, gy, 0], [gx0, H, 0], [gx1, H, 0], [gx1, gy - 0.004, 0]], 0.013, bend, 7, 7), brass());
  mergeStatic(g);
  return piece("partition", g, { footprint: [width + 0.02, 0.18], height: H + 0.013, anchors: [] });
}
/** Curved tile around the +X end of a wall; angles from +X towards -Z. */
function curved(R: number, h: number, a0: number, a1: number, k = 3): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], q = 0.007, ring = (rr: number, y: number, up: number, a: number) => { pos.push(Math.cos(a) * rr, y, -Math.sin(a) * rr); const m = V(Math.cos(a), up, -Math.sin(a)).normalize(); nor.push(m.x, m.y, m.z); };
  for (let i = 0; i <= k; i++) { const a = lerp(a0, a1, i / k); ring(R, -h / 2, -1, a); ring(R + q, -h / 2 + 0.004, 0, a); ring(R + q, h / 2 - 0.004, 0, a); ring(R, h / 2, 1, a); }
  for (let i = 0; i < k; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  return geom(pos, nor, idx);
}
