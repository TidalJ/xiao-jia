/* Checkout with a running belt, till, lane lamp and packing shelf, the shop's paper bags and the coin for its sign. three.js only. */
import * as THREE from "three";
import { piece, caps, type Piece } from "../shared/kit";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { fold, run, mat, put, cyl, ball, leaf, type V3, type Good } from "./bits";
import { pipe, loft, block, heart, memo, type Ring } from "./cart";

/** Thin raised patch with a chamfered edge (screen marks, notes, tags): few triangles, no underside. */
const chip = (w: number, h: number, d: number, r: number, n = 1, inset = 0.35) => memo(`chip${[w, h, d, r, n, inset]}`, () => {
  const i = h * inset;
  return toCreasedNormals(loft([{ w, d, r, y: 0 }, { w: w - i * 2, d: d - i * 2, r: Math.max(0.002, r - i), y: h }], n, false, true), 0.62);
});
/** Round button or coin, soft at the edge, no underside. */
const stud = (r: number, h: number, sides = 8, top = 0.8, edge = false) => memo(`stud${[r, h, sides, top, edge]}`, () => {
  const pos: number[] = [], idx: number[] = [], rings: [number, number][] = edge ? [[r, 0], [r * 0.97, h * 0.7], [r * top, h]] : [[r, 0], [r * top, h]], R = rings.length - 1;
  for (const [q, y] of rings) for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; pos.push(Math.cos(a) * q, y, -Math.sin(a) * q); }
  for (let k = 0; k < R; k++) for (let i = 0; i < sides; i++) { const a = k * sides + i, b = k * sides + ((i + 1) % sides); idx.push(a, b, b + sides, a, b + sides, a + sides); }
  for (let i = 1; i < sides - 1; i++) idx.push(sides * R, sides * R + i, sides * R + i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
});

/* ------------------------------------------------ paper bag ------------------------------------------------ */
const BAG_H = 0.37;
/** Kraft bag with a turned-over top, side folds, rope handles and a heart. Origin at the centre of its underside, front to +Z.
    full = a baguette and greens look out. About 0.3 x 0.4 x 0.2; userData.floor = height of the bottom inside. */
export function paperBag(full: boolean): THREE.Group {
  const g = new THREE.Group(), kraft = mat("sand"), red = mat("terracotta", "satin");
  const cuffY = BAG_H - 0.065, W = 0.272, D = 0.17;
  const ring = (y: number, out: number, fold: number): Ring => { const u = y / BAG_H; return { w: W + 0.022 * u + out * 2, d: D + 0.026 * u + out * 2, r: 0.018, y, fold: fold * u }; };
  const inY = full ? 0.27 : 0.03, F = full ? 0.014 : 0.034; // a full bag pushes its side folds out
  put(g, loft([
    { ...ring(0, -0.012, 0) }, ring(0.012, 0, 0), ring(0.12, 0.002, F * 0.6), ring(cuffY, 0, F), ring(cuffY + 0.001, 0.011, F), ring(cuffY + 0.008, 0.013, F),
    ring(BAG_H - 0.006, 0.013, F * 0.9), ring(BAG_H, 0.006, F * 0.9), ring(BAG_H - 0.006, 0, F * 0.9), ring(inY, -0.006, F * 0.6),
  ], 2), kraft);
  put(g, heart(0.105, 0.016), red, { at: [0, 0.155, D / 2 + 0.007], rot: [-0.035, 0, 0] });
  for (const s of [1, -1]) {
    const z = s * (D / 2 + 0.024), up = BAG_H + 0.085;
    pipe(g, [[-0.066, BAG_H - 0.035, z], [-0.062, up, z + s * 0.012], [0.062, up, z + s * 0.012], [0.066, BAG_H - 0.035, z]], 0.0075, red, { bend: 0.07, rs: 4, steps: 4 });
    for (const x of [-0.066, 0.066]) put(g, cyl(0.013, 0.013, 0.014, 6), red, { at: [x, BAG_H - 0.034, z + s * 0.001], rot: [Math.PI / 2, 0, 0], shadow: false });
  }
  if (full) {
    const loaf = (at: V3, rot: V3, len: number) => {
      const b = new THREE.Group(); b.position.set(...at); b.rotation.set(...rot); g.add(b);
      put(b, caps(0.037, len, 3, 7), mat("honey", "satin"), { at: [0, len / 2, 0], scale: [1, 1, 0.88] });
      for (let i = 0; i < 3; i++) put(b, chip(0.014, 0.008, 0.052, 0.006), mat("porcelain", "satin"), { at: [0, len * (0.55 + i * 0.2), 0.0285], rot: [Math.PI / 2, 0.75, 0], shadow: false });
    };
    loaf([-0.035, 0.2, -0.032], [-0.06, 0.2, 0.17], 0.33); loaf([-0.078, 0.2, 0.03], [0.05, -0.1, 0.06], 0.24);
    // leek greens: a fan of upright leaves
    for (const [i, a] of [-0.6, 0.05, 0.7].entries()) put(g, leaf(0.225 - Math.abs(a) * 0.05, 0.078, 0.16), mat("leaf", "satin"), { at: [0.05 + a * 0.03, 0.27, -0.03 + (i % 2) * 0.03], rot: [-1.38 + (i % 2) * 0.12, a * 0.75, 0] });
    ball(g, [0.086, 0.325, 0.042], 0.052, "butter", [1.1, 0.92, 0.95], "satin", 10, 7);
    ball(g, [0.012, 0.32, 0.044], 0.047, "terracotta", [1, 0.94, 1], "satin", 10, 7);
  }
  fold(g);
  g.name = full ? "paper-bag-full" : "paper-bag"; g.userData.floor = inY; g.userData.height = BAG_H;
  return g;
}

/* ------------------------------------------------ coin ------------------------------------------------ */
const star = (R: number, t: number) => memo(`star${R}|${t}`, () => {
  const s = new THREE.Shape(), P: THREE.Vector2[] = [];
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? R * 0.56 : R; P.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
  const k = 0.3, on = (a: THREE.Vector2, b: THREE.Vector2) => a.clone().lerp(b, k);
  P.forEach((p, i) => { const q = P[(i + 9) % 10]!, n = P[(i + 1) % 10]!, a = on(p, q), b = on(p, n); if (i === 0) s.moveTo(a.x, a.y); else s.lineTo(a.x, a.y); s.quadraticCurveTo(p.x, p.y, b.x, b.y); });
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: t * 0.5, bevelEnabled: true, bevelThickness: t * 0.5, bevelSize: t * 0.5, bevelSegments: 1, curveSegments: 3 });
  return toCreasedNormals(g, 0.7);
});
/** Raised coin for a round sign, 0.4 wide, 0.055 thick, centred at the origin, front to +Z. */
export const iconCoin: Good = () => {
  const g = new THREE.Group(), gold = mat("butter", "satin"), rim: Ring[] = [];
  for (const [r, y] of [[0.188, -0.0275], [0.2, -0.018], [0.2, 0.014], [0.193, 0.0245], [0.18, 0.0275], [0.167, 0.0225], [0.163, 0.008]] as const) rim.push({ w: r * 2, d: r * 2, r, y });
  put(g, loft(rim, 7), mat("brass", "satin"), { rot: [Math.PI / 2, 0, 0] });
  put(g, cyl(0.165, 0.165, 0.02, 32), gold, { rot: [Math.PI / 2, 0, 0], at: [0, 0, 0] });
  put(g, star(0.102, 0.014), mat("brass", "satin"), { at: [0, -0.004, 0.0105] });
  return g;
};

/* ------------------------------------------------ checkout ------------------------------------------------ */
const TOP = 0.78, BELT = 0.76, PACK = 0.665, ZC = 0.045, BAG_X = 1.36;
/** Where products travel, in the checkout's own space: heights are the surfaces they stand on. */
export const beltPath: { from: V3; to: V3; scan: V3; bag: V3 } = {
  from: [-1.7, BELT + 0.004, ZC], to: [-0.3, BELT + 0.004, ZC], scan: [0.1, TOP + 0.012, ZC], bag: [BAG_X, PACK + 0.03, ZC],
};
/** Speed of the belt while it runs, units a second, so products can move with it. */
export const beltSpeed = 0.32;

/** Slab with a rounded outline and a rounded opening through it. Offsets of the opening from the slab's centre: hx, hz. */
const framed = (w: number, h: number, d: number, corner: number, hw: number, hd: number, hc: number, hx: number, hz: number) => {
  const e = 0.022, out = (i: number, y: number): Ring => ({ w: w - i * 2, d: d - i * 2, r: corner - i, y }), inn = (i: number, y: number): Ring => ({ w: hw + i * 2, d: hd + i * 2, r: hc + i, y, x: hx, z: hz });
  return loft([out(0, 0), out(0, h - e), out(e * 0.3, h - e * 0.3), out(e, h), inn(0.01, h), inn(0, h - 0.01), inn(0, h - 0.09)], 6, true, false);
};

/** Side view pushed out along z: pts = [x, y], smooth where the outline is curved. */
const ridge = (pts: [number, number][], depth: number, edge = 0.012) => memo(`ridge${pts}|${depth}|${edge}`, () => {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - edge * 2, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelSegments: 2 });
  g.translate(0, 0, -(depth - edge * 2) / 2);
  return toCreasedNormals(g, 0.62);
});

/** Smooth slide between two heights with soft raised sides, along x. */
const slide = (x0: number, x1: number, y0: number, y1: number, d: number, foot: number) => memo(`slide${[x0, x1, y0, y1, d, foot]}`, () => {
  const side: [number, number][] = [[-d / 2, foot], [-d / 2, 0.012], [-d / 2 + 0.009, 0.021], [-d / 2 + 0.022, 0.017], [-d / 2 + 0.045, 0]], sec = [...side, ...side.map(([z, y]): [number, number] => [-z, y]).reverse()];
  const pos: number[] = [], idx: number[] = [], n = 8, k = sec.length;
  for (let i = 0; i <= n; i++) {
    const u = i / n, e = u * u * (3 - 2 * u), y = y0 + (y1 - y0) * e, lift = Math.min(1, u / 0.18, (1 - u) / 0.12);
    for (const [z, h] of sec) pos.push(x0 + (x1 - x0) * u, h === foot ? foot : y + h * lift, z);
    if (i) for (let j = 0; j < k - 1; j++) { const a = (i - 1) * k + j, b = i * k + j; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
});

/** Paper strip that curls over at the top, seen from both sides. */
const receipt = (w: number) => memo(`receipt${w}`, () => {
  const c = new THREE.CatmullRomCurve3([[0, 0], [-0.002, 0.045], [0.012, 0.085], [0.042, 0.092], [0.056, 0.066], [0.036, 0.05]].map(([z, y]) => new THREE.Vector3(0, y, z))), pos: number[] = [], idx: number[] = [], n = 11;
  for (const back of [0, 1]) for (let i = 0; i <= n; i++) {
    const p = c.getPoint(i / n), a = back * (n + 1) * 2 + i * 2;
    pos.push(-w / 2, p.y, p.z, w / 2, p.y, p.z);
    if (i < n) { if (back) idx.push(a, a + 3, a + 1, a, a + 2, a + 3); else idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
});

const FLAT: V3 = [Math.PI / 2, 0, 0], LIE: V3 = [0, 0, Math.PI / 2];
/** Upright rounded panel, its front face at z. */
const panel = (p: THREE.Object3D, w: number, h: number, t: number, c: number, m: THREE.Material, z: number, at: [number, number] = [0, 0], closed = false) =>
  put(p, block(w, t, h, c, Math.min(0.008, t * 0.45), 3, closed ? "soft" : "open"), m, { rot: FLAT, at: [at[0], at[1], z - t], shadow: closed });

/** Flat mark on an upright panel, its back at z. */
const mark = (p: THREE.Object3D, w: number, h: number, c: number, m: THREE.Material, z: number, at: [number, number], n = 2) => put(p, chip(w, 0.005, h, c, n), m, { rot: FLAT, at: [at[0], at[1], z], shadow: false });

/** What the cashier sees: drawers under the till, and an open shelf with bags and paper rolls in the long side. z = the counter's back. */
function cashierSide(g: THREE.Group, z: number, X: number) {
  const b = new THREE.Group(); b.rotation.y = Math.PI; b.position.z = z; g.add(b); // from here on +Z is towards the cashier, x is mirrored
  const cream = mat("porcelain", "satin"), brass = mat("brass", "metal"), kraft = mat("sand"), dz = 0.513 + z;
  for (const [y, h] of [[0.42, 0.19], [0.215, 0.17]] as const) {
    panel(b, 0.6, h, 0.022, 0.03, cream, dz + 0.02, [-X, y]);
    put(b, caps(0.0125, 0.13, 2, 6), brass, { at: [-X, y + 0.02, dz + 0.034], rot: LIE });
  }
  const f = new THREE.Group(); f.position.set(0.86, 0.33, 0); b.add(f);
  put(f, loft([{ w: 1.42, d: 0.4, r: 0.07, y: -0.01 }, { w: 1.42, d: 0.4, r: 0.07, y: 0.075 }, { w: 1.396, d: 0.376, r: 0.058, y: 0.09 }, { w: 1.344, d: 0.324, r: 0.045, y: 0.09 }, { w: 1.32, d: 0.3, r: 0.035, y: 0.076 }, { w: 1.32, d: 0.3, r: 0.035, y: 0.002 }], 3, false, false), mat("oak", "satin"), { rot: FLAT });
  put(f, chip(1.33, 0.004, 0.31, 0.035, 2), mat("honey"), { rot: FLAT, shadow: false });
  for (let i = 0; i < 7; i++) put(f, chip(0.26, 0.02, 0.062, 0.008, 1, 0.2), i % 3 === 2 ? cream : kraft, { at: [-0.49, -0.149 + i * 0.02, 0.04], rot: [0, (i % 2) * 0.03, 0] });
  for (let i = 0; i < 6; i++) put(f, chip(0.024, 0.19, 0.062, 0.006, 1, 0.1), i % 3 === 1 ? mat("terracotta", "satin") : kraft, { at: [-0.25 + i * 0.028, -0.149, 0.04], rot: [0, 0, i === 5 ? 0.14 : 0] });
  for (const [x, y] of [[0.14, -0.1], [0.25, -0.1], [0.195, -0.005], [0.43, -0.1], [0.54, -0.1]] as const) { put(f, cyl(0.05, 0.05, 0.07, 14), cream, { at: [x, y, 0.045], rot: FLAT }); put(f, cyl(0.017, 0.017, 0.074, 8), mat("walnut"), { at: [x, y, 0.045], rot: FLAT, shadow: false }); }
}

/** Cash register, cashier side towards -Z. Returns the sliding drawer. */
function register(g: THREE.Group, X: number, Z: number) {
  const red = mat("terracotta", "satin"), white = mat("porcelain", "satin"), dark = mat("charcoal", "satin"), steel = mat("steel", "metal"), gold = mat("butter", "satin"), green = mat("leaf", "satin");
  const r = new THREE.Group(); r.position.set(X, TOP, Z); g.add(r);
  put(r, block(0.43, 0.012, 0.33, 0.03, 0.004, 2), dark);
  put(r, block(0.46, 0.112, 0.36, 0.035, 0.012, 3, "flat"), white, { at: [0, 0.01, 0] });
  put(r, block(0.485, 0.022, 0.385, 0.045, 0.01, 3, "soft"), red, { at: [0, 0.118, 0] });
  // body: a soft hood towards the shopper, falling to the keys on the cashier's side
  const hood: [number, number][] = [[-0.13, 0], [0.15, 0], [0.152, 0.04], [0.142, 0.053], [0.03, 0.122], [0.012, 0.142], [-0.036, 0.212], [-0.054, 0.23], [-0.076, 0.238], [-0.106, 0.236], [-0.124, 0.222], [-0.13, 0.2]];
  put(r, ridge(hood, 0.4, 0.014), red, { at: [0, 0.139, 0.015], rot: [0, Math.PI / 2, 0] });
  put(r, heart(0.12, 0.018), white, { at: [0, 0.257, 0.163] });
  const keys = new THREE.Group(); keys.position.set(0, 0.241, -0.0835); keys.rotation.x = -Math.atan2(0.069, 0.112); r.add(keys);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) put(keys, stud(0.0195, 0.017), i === 3 ? (j === 0 ? gold : dark) : white, { at: [0.128 - i * 0.05 - (i === 3 ? 0.03 : 0), -0.003, -0.043 + j * 0.043], shadow: false });
  put(r, block(0.12, 0.012, 0.036, 0.012, 0.005, 1), dark, { at: [0.115, 0.374, 0.112] });
  put(r, receipt(0.088), white, { at: [0.115, 0.378, 0.105] });
  // shopper's display on a short neck, tipped up towards the camera
  put(r, cyl(0.016, 0.02, 0.09, 8, true), steel, { at: [-0.07, 0.42, 0.11] });
  const disp = new THREE.Group(); disp.position.set(-0.07, 0.5, 0.12); disp.rotation.x = -0.35; r.add(disp);
  panel(disp, 0.25, 0.115, 0.04, 0.045, white, 0.02, [0, 0], true); mark(disp, 0.212, 0.078, 0.028, mat("screenOff", "gloss"), 0.0195, [0, 0], 3);
  mark(disp, 0.055, 0.018, 0.0088, mat("glowWarm", "glow"), 0.0235, [-0.055, 0]); mark(disp, 0.085, 0.018, 0.0088, mat("glowWarm", "glow"), 0.0235, [0.034, 0]);
  // cashier's touch screen on an arm
  const arm = new THREE.Group(); arm.position.set(0.31, 0, 0.02); r.add(arm);
  put(arm, cyl(0.045, 0.052, 0.016, 12), dark); put(arm, cyl(0.013, 0.013, 0.26, 7, true), steel, { at: [0, 0.14, 0] });
  const scr = new THREE.Group(); scr.position.set(0, 0.33, -0.012); scr.rotation.set(-0.42, Math.PI + 0.3, 0, "YXZ"); arm.add(scr);
  panel(scr, 0.25, 0.175, 0.03, 0.03, white, 0.015, [0, 0], true); mark(scr, 0.218, 0.143, 0.016, mat("glowCool", "glow"), 0.0145, [0, 0], 2);
  put(scr, cyl(0.034, 0.034, 0.012, 10), dark, { rot: FLAT, at: [0, -0.02, -0.018] });
  for (const [x, y, w, m] of [[-0.05, 0.036, 0.075, red], [-0.045, 0.004, 0.085, dark], [-0.055, -0.028, 0.065, dark]] as const) mark(scr, w, 0.016, 0.0078, m, 0.018, [x, y]);
  mark(scr, 0.056, 0.056, 0.0278, green, 0.018, [0.06, -0.012], 3);
  // drawer, slides out towards the cashier
  const d = new THREE.Group(); d.name = "mv-drawer"; d.position.set(X, TOP + 0.064, Z); g.add(d);
  put(d, block(0.4, 0.074, 0.022, 0.009, 0.008, 1, "soft"), white, { at: [0, -0.037, -0.187] });
  put(d, block(0.11, 0.016, 0.02, 0.0095, 0.006, 2, "soft"), dark, { at: [0, 0.004, -0.2] });
  put(d, loft([{ w: 0.36, d: 0.3, r: 0.012, y: -0.036 }, { w: 0.36, d: 0.3, r: 0.012, y: 0.018 }, { w: 0.345, d: 0.285, r: 0.008, y: 0.018 }, { w: 0.345, d: 0.285, r: 0.008, y: -0.026 }], 1), dark, { at: [0, 0, -0.02] });
  for (let i = 0; i < 4; i++) {
    const x = -0.126 + i * 0.084;
    put(d, chip(0.068, 0.024, 0.14, 0.012, 1, 0.2), i % 2 ? gold : green, { at: [x, -0.024, 0.04] });
    put(d, stud(0.025, 0.02 + (i % 2) * 0.012, 10, 0.88), i % 2 ? steel : gold, { at: [x, -0.026, -0.105] });
  }
  fold(d);
  return d;
}

/** Round upright ribs all along a rounded rectangle: the fluted wood of the counter. skip leaves places free (x, z, outward normal). */
const flutes = (w: number, d: number, c: number, y0: number, y1: number, pitch: number, skip: (x: number, z: number, nz: number) => boolean) => memo(`flutes${[w, d, c, y0, y1, pitch]}`, () => {
  const a = w / 2 - c, b = d / 2 - c, q = (c * Math.PI) / 2, len = 4 * (a + b + q), n = Math.round(len / pitch), r = (len / n) * 0.47, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const at = (s: number): [number, number, number] => { // place and angle of the outward normal
    for (let k = 0; k < 4; k++) {
      const l = k % 2 ? 2 * a : 2 * b, t = (k * Math.PI) / 2, cx = k === 0 || k === 3 ? a : -a, cz = k < 2 ? -b : b, C = Math.cos(t), S = Math.sin(t);
      if (s <= l) return [(k === 0 || k === 3 ? a : -a) * (k % 2 ? 1 : 1) + C * c - (k === 1 ? s - 2 * a : k === 3 ? 2 * a - s : 0), (k === 0 || k === 1 ? (k === 0 ? b : -b) : k === 2 ? -b : b) - S * c - (k === 0 ? s : k === 2 ? -s : 0), t];
      s -= l; if (s <= q) { const u = t + (s / q) * (Math.PI / 2); return [cx + Math.cos(u) * c, cz - Math.sin(u) * c, u]; } s -= q;
    }
    return [a + c, b, 0];
  };
  for (let i = 0; i < n; i++) {
    const [x, z, t] = at((i + 0.5) * (len / n)), nx = Math.cos(t), nz = -Math.sin(t); if (skip(x, z, nz)) continue;
    const k = pos.length / 3;
    for (const y of [y0, y1]) for (let j = 0; j <= 3; j++) { const f = -Math.PI / 2 + (j / 3) * Math.PI, u = Math.sin(f), v = Math.cos(f); pos.push(x + nx * v * r * 0.6 + nz * u * r * -1, y, z + nz * v * r * 0.6 + nx * u * r); nor.push(nx * v - nz * u, 0, nz * v + nx * u); }
    for (let j = 0; j < 3; j++) { const p = k + j; idx.push(p, p + 4, p + 1, p + 1, p + 4, p + 5); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx);
  return g;
});

/** Hero checkout, long along x: belt, scanner, till, packing shelf. animate(k): k > 0 the belt runs, k > 0.8 the till opens. */
export function buildCheckout(): Piece { return run(checkoutSlices()); }
/** The same in slices. */
export function* checkoutSlices(): Generator<void, Piece> {
  const g = new THREE.Group();
  const white = mat("porcelain", "satin"), oak = mat("oak", "satin"), red = mat("terracotta", "satin"), dark = mat("charcoal", "satin"), steel = mat("steel", "metal"), gold = mat("butter", "satin"), kraft = mat("sand"), glow = mat("glowCool", "glow");
  const bz = 0.045, BD = 0.82, TX = 0.62, band = 0.545, base = 0.585;
  // one storey of the body: a skin without lids, since the next layer covers it
  const wall = (w: number, d: number, c: number, y0: number, y1: number, m: THREE.Material, at: [number, number], round: number, n: number) => {
    const rs: Ring[] = round > 0 ? [{ w: w - round * 1.4, d: d - round * 1.4, r: c - round * 0.7, y: y0 }, { w: w - round * 0.4, d: d - round * 0.4, r: c - round * 0.2, y: y0 + round * 0.3 }, { w, d, r: c, y: y0 + round }, { w, d, r: c, y: y1 }] : [{ w, d, r: c, y: y0 }, { w, d, r: c, y: y1 }];
    put(g, loft(rs, n, round > 0, false), m, { at: [at[0], 0, at[1]] });
  };
  const trim = (w: number, d: number, c: number, at: [number, number], n: number) => put(g, loft([0, 1, 2].map((i): Ring => { const a = (i - 1) * 1.25, o = 0.01 + Math.cos(a) * 0.02; return { w: w + o * 2, d: d + o * 2, r: c + o, y: (band + base) / 2 + Math.sin(a) * 0.022 }; }), n, false, false), red, { at: [at[0], 0, at[1]] });
  /* body: recessed kick, warm wood, coloured band; the till desk grows out towards the cashier */
  wall(3.74, BD - 0.12, 0.16, 0, 0.09, dark, [0, bz], 0, 4); wall(0.7, 0.36, 0.08, 0, 0.09, dark, [TX, -0.3], 0, 3);
  wall(3.83, BD, 0.21, 0.07, band + 0.02, oak, [0, bz], 0.035, 6); wall(0.8, 0.42, 0.11, 0.07, band + 0.02, oak, [TX, -0.303], 0.035, 4);
  trim(3.83, BD, 0.21, [0, bz], 6); trim(0.8, 0.42, 0.11, [TX, -0.303], 4);
  // fluted wood all round, but not behind the till desk and the shelf on the cashier's side
  put(g, flutes(3.83, BD, 0.21, 0.108, band, 0.088, (x, _z, nz) => nz < -0.9 && ((x > 0.16 && x < 1.08) || (x > -1.6 && x < -0.12))), oak, { at: [0, 0, bz] });
  put(g, loft([[-0.002, 0.082], [0.027, 0.09], [0.031, 0.104], [0.029, 0.126], [0.012, 0.136]].map(([o, y]): Ring => ({ w: 3.83 + o! * 2, d: BD + o! * 2, r: 0.21 + o!, y: y! })), 5, false, false), oak, { at: [0, 0, bz] });
  cashierSide(g, bz - BD / 2, TX);
  /* left top with the belt opening */
  const lx = -0.475, lw = 2.95, hole = { w: 1.62, d: 0.55, x: -0.99, z: ZC }, HW = hole.w / 2, HD = hole.d / 2;
  put(g, framed(lw, TOP - base, BD + 0.05, 0.225, hole.w, hole.d, 0.045, hole.x - lx, hole.z - bz), white, { at: [lx, base, bz] });
  put(g, block(0.85, TOP - base, 0.44, 0.13, 0.022, 4, "flat"), white, { at: [TX, base, -0.305] });
  yield;
  /* belt */
  put(g, block(hole.w - 0.05, 0.08, hole.d - 0.05, 0.02, 0.018, 1), dark, { at: [hole.x, BELT - 0.08, ZC] });
  for (const s of [1, -1]) pipe(g, [[hole.x + s * (HW - 0.012), BELT + 0.004, ZC - HD + 0.004], [hole.x + s * (HW - 0.012), BELT + 0.004, ZC + HD - 0.004]], 0.02, steel, { rs: 9 });
  pipe(g, [[hole.x - HW, TOP, ZC - HD], [hole.x + HW, TOP, ZC - HD], [hole.x + HW, TOP, ZC + HD], [hole.x - HW, TOP, ZC + HD]], 0.013, steel, { bend: 0.05, closed: true, rs: 6, steps: 2 });
  const B0 = hole.x - HW + 0.035, run = hole.w - 0.07, bars = 9;
  const bar = new THREE.InstancedMesh(memo("belt-bar", () => new THREE.CylinderGeometry(0.01, 0.01, hole.d - 0.07, 6).rotateX(Math.PI / 2).scale(1, 0.55, 1)), steel, bars);
  bar.name = "mv-belt"; bar.position.set(0, BELT, ZC); bar.receiveShadow = true; bar.frustumCulled = false; g.add(bar);
  const m4 = new THREE.Matrix4();
  const layBars = (off: number) => {
    for (let i = 0; i < bars; i++) {
      const u = (((i * run) / bars + off) % run + run) % run, grow = Math.min(1, u / 0.05, (run - u) / 0.05);
      bar.setMatrixAt(i, m4.makeScale(1, Math.max(0.02, grow), 0.7 + 0.3 * grow).setPosition(B0 + u, 0, 0));
    }
    bar.instanceMatrix.needsUpdate = true;
  };
  layBars(0.06);
  // two dividers wait behind the belt
  for (const [x, m] of [[-1.42, red], [-0.92, gold]] as const) put(g, caps(0.021, 0.36, 2, 7), m, { at: [x, TOP + 0.017, -0.31], rot: LIE });
  /* scanner: dark window with a soft frame of light around a bar code */
  const sx = beltPath.scan[0];
  put(g, block(0.38, 0.012, 0.44, 0.05, 0.005, 3), steel, { at: [sx, TOP - 0.002, ZC] });
  put(g, block(0.29, 0.006, 0.33, 0.035, 0.0025, 3), mat("screenOff", "gloss"), { at: [sx, TOP + 0.0085, ZC] });
  put(g, loft([{ w: 0.238, d: 0.278, r: 0.03, y: 0 }, { w: 0.234, d: 0.274, r: 0.028, y: 0.003 }, { w: 0.208, d: 0.248, r: 0.016, y: 0.003 }, { w: 0.206, d: 0.246, r: 0.015, y: 0 }], 2, false, false), glow, { at: [sx, TOP + 0.0137, ZC], shadow: false });
  for (const [x, w] of [[-0.062, 0.018], [-0.031, 0.009], [-0.004, 0.022], [0.029, 0.009], [0.057, 0.018]] as const) put(g, chip(w, 0.003, 0.14, 0.004), glow, { at: [sx + x, TOP + 0.0135, ZC], shadow: false });
  yield;
  /* packing end: a smooth slide down to a wooden shelf with a rail */
  put(g, block(1.45, PACK - base, BD + 0.02, 0.21, 0.022, 6, "flat"), oak, { at: [1.215, base, bz] });
  put(g, slide(0.962, 1.215, TOP + 0.004, PACK + 0.004, 0.58, 0.6), white, { at: [0, 0, ZC] });
  for (const u of [0.24, 0.44, 0.64, 0.84]) put(g, cyl(0.017, 0.017, 0.47, 8), steel, { at: [0.962 + 0.253 * u, TOP + 0.004 + (PACK - TOP) * u * u * (3 - 2 * u) + 0.004, ZC], rot: FLAT });
  pipe(g, [[1.02, 0.712, bz + 0.392], [1.9, 0.712, bz + 0.392], [1.9, 0.712, bz - 0.392], [1.02, 0.712, bz - 0.392]], 0.0165, steel, { bend: 0.2, rs: 7, steps: 5 });
  for (const [x, z] of [[1.12, 0.392], [1.62, 0.392], [1.12, -0.392], [1.62, -0.392]] as const) put(g, cyl(0.011, 0.011, 0.06, 5, true), steel, { at: [x, PACK + 0.02, bz + z] });
  yield;
  /* bags */
  const open = paperBag(false); open.position.set(BAG_X, PACK, ZC); g.add(open);
  const packed = paperBag(true); packed.position.set(1.71, PACK, 0.0); packed.rotation.y = -0.22; g.add(packed);
  for (let i = 0; i < 3; i++) put(g, chip(0.27, 0.0175, 0.17, 0.014, 1, 0.2), i % 2 ? white : kraft, { at: [1.36 + (i % 2) * 0.008, PACK + i * 0.0175, -0.245], rot: [0, (i % 3) * 0.05 - 0.04, 0] });
  /* shopper's side of the till: a wooden ledge with the card terminal and lollipops */
  const ez = 0.38;
  put(g, block(0.66, 0.026, 0.17, 0.08, 0.012, 4), oak, { at: [0.6, TOP - 0.004, ez] });
  const term = new THREE.Group(); term.position.set(0.5, TOP + 0.02, ez); g.add(term);
  put(term, cyl(0.036, 0.046, 0.016, 12), dark, { at: [0, 0.007, 0] }); put(term, cyl(0.0125, 0.0125, 0.13, 7, true), steel, { at: [0, 0.07, 0] });
  const pad = new THREE.Group(); pad.position.set(0, 0.155, 0.006); pad.rotation.x = 0.78; term.add(pad);
  put(pad, block(0.125, 0.036, 0.19, 0.03, 0.012, 2, "soft"), dark, { at: [0, -0.018, 0] });
  put(pad, block(0.092, 0.005, 0.062, 0.012, 0.002, 2), glow, { at: [0, 0.0165, -0.045], shadow: false });
  for (let i = 0; i < 6; i++) put(pad, stud(0.0125, 0.009), i === 5 ? mat("leaf", "satin") : white, { at: [-0.031 + (i % 3) * 0.031, 0.0165, 0.018 + Math.floor(i / 3) * 0.034], shadow: false });
  const lol = new THREE.Group(); lol.position.set(0.79, TOP + 0.02, ez); g.add(lol);
  put(lol, block(0.17, 0.05, 0.085, 0.032, 0.014, 3), white);
  for (const [x, z, h, c] of [[-0.055, -0.012, 0.125, "terracotta"], [0, 0.014, 0.1, "butter"], [0.055, -0.012, 0.14, "leaf"]] as const) {
    put(lol, cyl(0.0055, 0.0055, h, 5, true), white, { at: [x, 0.03 + h / 2, z] });
    ball(lol, [x, 0.045 + h, z], 0.033, c, [1, 1, 0.72], "satin", 8, 6);
  }
  /* bumper rail for trolleys on the shopper's side */
  pipe(g, [[-1.66, 0.19, 0.42], [-1.63, 0.19, 0.505], [1.63, 0.19, 0.505], [1.66, 0.19, 0.42]], 0.019, steel, { bend: 0.05, rs: 6, steps: 3 });
  for (const x of [-0.85, 0, 0.85]) put(g, cyl(0.013, 0.013, 0.07, 6, true), steel, { at: [x, 0.19, 0.475], rot: FLAT });
  yield;
  // shop badge on the front
  const front = bz + BD / 2;
  put(g, stud(0.128, 0.03, 24, 0.9, true), white, { at: [hole.x, 0.372, front + 0.021], rot: FLAT }); put(g, heart(0.14, 0.022), red, { at: [hole.x, 0.372, front + 0.054] });
  /* lane lamp */
  const lamp = new THREE.Group(); lamp.position.set(0.3, 0, -0.42); g.add(lamp);
  const disc = (y: number, pts: [number, number][], m: THREE.Material, shadow = true) => put(lamp, loft(pts.map(([r, h]): Ring => ({ w: r * 2, d: r * 2, r, y: h })), 4, pts.length > 2, pts.length > 2), m, { at: [0, y, 0], shadow });
  put(lamp, cyl(0.034, 0.042, 0.02, 12), dark, { at: [0, TOP + 0.008, 0] }); put(lamp, cyl(0.0165, 0.0165, 0.72, 9, true), steel, { at: [0, TOP + 0.36, 0] });
  disc(1.48, [[0.06, 0], [0.076, 0.014], [0.076, 0.034]], red); disc(1.51, [[0.071, 0], [0.071, 0.11]], mat("glowWarm", "glow"), false); disc(1.614, [[0.079, 0], [0.079, 0.018], [0.064, 0.044], [0.032, 0.056]], red);
  yield;
  const drawer = register(g, TX, -0.315), closed = drawer.position.z;
  fold(g);
  let off = 0.06, last = NaN;
  const stand = (name: string, x: number, z: number, facing: number) => ({ name, at: [x, 0, z] as V3, facing, pose: "stand" as const, approach: [x, z] as [number, number] });
  g.userData.beltPath = beltPath; g.userData.beltSpeed = beltSpeed; g.userData.bagMouthY = PACK + BAG_H;
  return piece("market-checkout", g, {
    label: "收銀付錢", footprint: [3.9, 1.05], height: 1.68,
    anchors: [stand("pay", 0.5, 0.925, Math.PI), stand("load", -1.05, 0.925, Math.PI), stand("pack", 1.5, 0.925, Math.PI), stand("staff", TX, -0.925, 0)],
  }, (k, t) => {
    const dt = Number.isNaN(last) ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t;
    if (k > 0) { off = (off + dt * beltSpeed) % run; layBars(off); }
    const o = Math.min(1, Math.max(0, (k - 0.8) / 0.2));
    drawer.position.z = closed - 0.21 * o * o * (3 - 2 * o);
  });
}
