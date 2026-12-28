/* The eating corner of the office pantry: 午休餐桌 and its café chairs. */
import * as THREE from "three";
import { less, mat, put, rbox, cyl, sph, lathe, piece, type ColorName, type Piece } from "./lod";
import { anchor, css, ease, finish, FONT, leg, mover, own, pad, rnd, sheet, steam, tube } from "./util";
import { done, loft, seatShell, type Ring } from "./lunch-shapes";

/** Café chair: one moulded shell with an open grip, a thin seat pad, slim splayed oak legs. */
export function buildCafeChair(color: ColorName = "sage"): Piece {
  const g = new THREE.Group(), shell = mat(color, "satin"), oak = mat("oak", "satin"), dark = mat("charcoal", "satin");
  const bell = (u: number, m: number, w: number) => Math.exp(-(((u - m) / w) ** 2));
  put(g, seatShell({
    line: [[0.336, 0.238], [0.362, 0.215], [0.372, 0.14], [0.366, 0.03], [0.372, -0.07], [0.412, -0.142], [0.5, -0.178], [0.64, -0.2], [0.815, -0.232]],
    half: (u) => 0.196 + 0.028 * bell(u, 0.42, 0.26), curl: (u) => 0.012 + 0.05 * bell(u, 0.5, 0.2) + 0.022 * bell(u, 0.85, 0.2),
    rFront: 0.09, rTop: 0.12, thick: 0.02, grip: [0.085, 0.066, 0.017],
  }), shell);
  put(g, less(pad(0.33, 0.3, 0.03, 0.1, 0.013, { n: 5, edgeSeg: 2 }), 0, -1, 0, 0.9), mat("linen", "fabric"), { at: [0, 0.388, 0.045] });
  put(g, rbox(0.2, 0.014, 0.17, 0.006, 1), dark, { at: [0, 0.349, 0.04] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const a: [number, number, number] = [x * 0.112, 0.362, z > 0 ? 0.13 : -0.05], b: [number, number, number] = [x * 0.205, 0.0045, z > 0 ? 0.205 : -0.21];
    leg(g, oak, a, b, 0.02, 0.0115, 8);
    const m = (f: number): [number, number, number] => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    leg(g, dark, m(0), m(0.15), 0.024, 0.0222, 8);
  }
  finish(g);
  return piece("cafe-chair", g, { footprint: [0.46, 0.48], height: 0.83, anchors: [anchor("seat", "sit", [0, 0.4, 0.02], 0, [0, 0.62])] });
}

/* ---------- things on the table: each stands on y = 0 of its parent, front towards +Z ---------- */
const S = (c: ColorName) => mat(c, "satin");
const holder = (parent: THREE.Object3D, x: number, y: number, z: number, turn = 0) => { const h = new THREE.Group(); h.position.set(x, y, z); h.rotation.y = turn; parent.add(h); return h; };
/** Flat outline (x, y) given a thickness along z, centred, no bevel: slices, wedges, nori. */
const prism = (pts: [number, number][], d: number) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, -d / 2); return g; };
/** Small soft block without an underside. */
const bite = (w: number, d: number, h: number, r = 0.012, e = 0.006, n = 2) => loft([{ w, d, r, y: 0 }, { w, d, r, y: h - e }, { w: w - e * 1.4, d: d - e * 1.4, r: Math.max(0.002, r - e * 0.7), y: h }], n, false);
/** Two-sided curved leaf along +X from the origin. */
function leafGeo(l: number, w: number, bend = 0.25): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], rows: [number, number][] = [[0, 0.05], [0.33, 0.95], [0.72, 0.8], [1, 0.02]];
  rows.forEach(([u, k]) => { const y = -bend * l * u * u; pos.push(u * l, y + 0.12 * w * k, -w * k * 0.5, u * l, y, 0, u * l, y + 0.12 * w * k, w * k * 0.5); });
  for (let i = 0; i < rows.length - 1; i++) for (const j of [0, 1]) { const a = i * 3 + j, b = a + 1, c = a + 3, d = a + 4; idx.push(a, b, c, b, d, c); }
  const n = pos.length / 3; pos.push(...pos.map((v, i) => (i % 3 === 1 ? v - 0.0012 : v))); const m = idx.length; for (let i = 0; i < m; i += 3) idx.push(idx[i]! + n, idx[i + 2]! + n, idx[i + 1]! + n);
  return done(pos, idx);
}
function tomato(p: THREE.Object3D, x: number, y: number, z: number, r = 0.021): void {
  put(p, sph(r, 8, 5), S("terracotta"), { at: [x, y + r * 0.9, z], scale: [1, 0.92, 1] });
  const star = Array.from({ length: 10 }, (_, i): [number, number] => { const a = (i / 10) * Math.PI * 2, q = r * (i % 2 ? 0.28 : 0.82); return [Math.cos(a) * q, Math.sin(a) * q]; });
  put(p, new THREE.ShapeGeometry(new THREE.Shape(star.map(([u, v]) => new THREE.Vector2(u, v)))), S("leafDark"), { at: [x, y + r * 1.86, z], rot: [-Math.PI / 2, 0, x * 40], shadow: false });
}
function broccoli(p: THREE.Object3D, x: number, y: number, z: number, turn = 0, size = 1): void {
  const h = holder(p, x, y, z, turn); h.scale.setScalar(size); put(h, cyl(0.013, 0.01, 0.034, 6, true), S("leafDark"), { at: [0, 0.014, 0.014], rot: [0.7, 0, 0] });
  for (const [bx, by, bz, r] of [[-0.017, 0.034, 0.004, 0.021], [0.018, 0.034, 0.002, 0.02], [0, 0.043, -0.01, 0.024]] as const) put(h, sph(r, 7, 4), S("leafDark"), { at: [bx, by, bz] });
}
/** Sausage cut into a little octopus. */
function octopus(p: THREE.Object3D, x: number, y: number, z: number, turn: number): void {
  const h = holder(p, x, y, z, turn), red = S("terracotta");
  put(h, lathe([[0.0165, 0.012], [0.0185, 0.03], [0.016, 0.05], [0, 0.0595]], 8), red);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; leg(h, red, [Math.sin(a) * 0.011, 0.02, Math.cos(a) * 0.011], [Math.sin(a) * 0.027, 0.003, Math.cos(a) * 0.027], 0.0085, 0.005, 3); }
  for (const s of [-1, 1]) put(h, new THREE.OctahedronGeometry(0.0036), S("charcoal"), { at: [s * 0.0068, 0.041, 0.0168], shadow: false });
}
/** Rolled egg, cut side up with its swirl. */
function tamago(p: THREE.Object3D, x: number, y: number, z: number, turn = 0): void {
  const h = holder(p, x, y, z, turn), pos: number[] = [], idx: number[] = [], n = 11;
  for (let i = 0; i <= n; i++) { const a = (i / n) * 9.2, r = 0.0045 + 0.0135 * (i / n), c = Math.cos(a) * 1.25, d = -Math.sin(a), w = 0.0021; pos.push(c * (r - w), 0, d * (r - w), c * (r + w), 0, d * (r + w)); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
  const swirl = done(pos, idx);
  for (let i = 0; i < 3; i++) { const q = holder(h, i === 1 ? 0.003 : 0, 0, (i - 1) * 0.047, 0.06 * (i - 1)); q.rotation.x = 0.07 * (i - 1); put(q, bite(0.056, 0.044, 0.042, 0.017, 0.006), S("butter")); put(q, swirl, S("brass"), { at: [0, 0.0424, 0], shadow: false }); }
}
function sticks(p: THREE.Object3D, x: number, z: number, m: THREE.Material, rest: THREE.Material): void {
  const h = holder(p, x, 0, z, 0.03);
  put(h, bite(0.022, 0.052, 0.014, 0.008, 0.005), rest, { at: [-0.1, 0, 0] });
  for (const [dz, da] of [[-0.009, 0.012], [0.009, -0.012]] as const) put(h, cyl(0.0068, 0.0042, 0.27, 5), m, { at: [0.015, 0.0165, dz], rot: [0, da, -Math.PI / 2 - 0.045] });
}
/** Open lunch box: coloured shell, cream inside, a divider. */
function box(p: THREE.Object3D, color: ColorName, w: number, d: number, h: number, r: number, split: number): number {
  const t = 0.009, at = (inset: number, y: number): Ring => ({ w: w - inset * 2, d: d - inset * 2, r: Math.max(0.004, r - inset), y });
  put(p, loft([at(0.014, 0), at(0.002, 0.014), at(0, h - 0.004), at(0.003, h), at(t, h)], 4, false, false), S(color));
  put(p, loft([at(t, h), at(t + 0.002, 0.016)], 4, false), S(color));
  put(p, new THREE.BoxGeometry(0.006, h - 0.022, d - t * 2 - 0.002), S(color), { at: [split, 0.016 + (h - 0.022) / 2, 0] });
  return 0.016;
}
function mug(p: THREE.Object3D, x: number, z: number, color: ColorName, turn: number): void {
  const h = holder(p, x, 0, z, turn), m = S(color);
  put(h, lathe([[0.036, 0], [0.046, 0.012], [0.048, 0.09], [0.0445, 0.096], [0.041, 0.09], [0.0405, 0.07]], 16), m);
  put(h, tube([[0.043, 0.076, 0], [0.069, 0.078, 0], [0.076, 0.052, 0], [0.066, 0.028, 0], [0.043, 0.027, 0]], 0.0075, 8, 5), m);
  put(h, new THREE.CircleGeometry(0.042, 14), S("walnut"), { at: [0, 0.079, 0], rot: [-Math.PI / 2, 0, 0], shadow: false });
}

/** 午休餐桌: oak top with a walnut rim on two turned pedestals, laid for four. */
export function buildLunchTable(): Piece {
  const g = new THREE.Group(), W = 1.9, D = 1.0, R = 0.34, TOP = 0.64;
  const rim = (inset: number, y: number): Ring => ({ w: W - inset * 2, d: D - inset * 2, r: R - inset, y });
  put(g, loft([rim(0.05, 0.586), rim(0.01, 0.593), rim(0, 0.608), rim(0, 0.622), rim(0.007, 0.6335), rim(0.02, 0.635)], 8, true, false), S("walnut"));
  put(g, loft([rim(0.015, 0.63), rim(0.016, 0.6365), rim(0.021, TOP)], 8, false), S("oak"));
  for (const x of [-0.52, 0.52]) {
    put(g, lathe([[0.218, 0], [0.226, 0.014], [0.205, 0.034], [0.12, 0.056], [0.066, 0.1], [0.049, 0.18], [0.049, 0.3], [0.062, 0.42], [0.1, 0.52], [0.17, 0.59]], 16), S("pine"), { at: [x, 0, 0] });
    put(g, lathe([[0.046, 0.214], [0.063, 0.219], [0.067, 0.232], [0.063, 0.245], [0.046, 0.25]], 16), S("oak"), { at: [x, 0, 0] });
  }
  const t = holder(g, 0, TOP, 0), MAT = 0.0055;
  // four place mats keep the settings in order
  const seat = (sx: number, sz: number) => { const h = holder(t, sx * 0.45, 0, sz * 0.315, sz > 0 ? 0 : Math.PI); put(h, bite(0.56, 0.31, MAT, 0.07, 0.002, 3), mat("sage", "fabric"), { shadow: false }); return holder(h, 0, MAT, 0); };

  // front left: denim box with rice and plum, rolled egg, broccoli, salmon, tomato
  const a = seat(-1, 1), boxA = holder(a, -0.05, 0, -0.035), fa = box(boxA, "denim", 0.34, 0.215, 0.062, 0.05, -0.008);
  put(boxA, loft([{ w: 0.143, d: 0.182, r: 0.04, y: 0 }, { w: 0.143, d: 0.182, r: 0.04, y: 0.024 }, { w: 0.126, d: 0.164, r: 0.034, y: 0.035 }, { w: 0.07, d: 0.09, r: 0.03, y: 0.042 }], 3, false), S("porcelain"), { at: [-0.084, fa + 0.002, 0] });
  put(boxA, sph(0.021, 10, 6), S("rose"), { at: [-0.084, fa + 0.052, 0], scale: [1, 0.72, 1] });
  for (let i = 0; i < 9; i++) { const q = rnd(i, 2) * 6.28, k = 0.032 + rnd(i, 5) * 0.012; put(boxA, new THREE.TetrahedronGeometry(0.0036), S("charcoal"), { at: [-0.084 + Math.cos(q) * k, fa + 0.0432 - (k > 0.045 ? 0.0015 : 0), Math.sin(q) * k * 1.25], rot: [i, i * 2, 0], shadow: false }); }
  tamago(boxA, 0.045, fa, -0.026); broccoli(boxA, 0.112, fa + 0.004, -0.062, 0.4, 1.05); broccoli(boxA, 0.124, fa + 0.002, 0.002, -0.6, 0.9);
  const fish = holder(boxA, 0.054, fa + 0.012, 0.074, 0.06); fish.rotation.z = 0.06; put(fish, bite(0.1, 0.05, 0.028, 0.02, 0.01, 2), S("apricot")); for (let i = 0; i < 3; i++) put(fish, prism([[-0.0035, -0.022], [0.0015, -0.022], [0.008, 0], [0.0015, 0.022], [-0.0035, 0.022], [0.003, 0]], 0.002), S("porcelain"), { at: [-0.026 + i * 0.024, 0.0283, 0], rot: [-Math.PI / 2, 0, 0], shadow: false });
  tomato(boxA, 0.133, fa + 0.004, 0.062, 0.023);
  sticks(a, -0.03, 0.115, S("walnut"), S("porcelain")); mug(a, 0.205, -0.075, "denim", -0.7);

  // back right: rose box with two octopus sausages on rice, egg, broccoli, tomatoes
  const b = seat(1, -1), boxB = holder(b, -0.05, 0, -0.035), fb = box(boxB, "rose", 0.34, 0.215, 0.062, 0.05, 0.022);
  put(boxB, loft([{ w: 0.172, d: 0.182, r: 0.04, y: 0 }, { w: 0.172, d: 0.182, r: 0.04, y: 0.024 }, { w: 0.154, d: 0.164, r: 0.034, y: 0.035 }, { w: 0.09, d: 0.09, r: 0.03, y: 0.042 }], 3, false), S("porcelain"), { at: [-0.069, fb, 0], scale: [1, 0.9, 1] });
  octopus(boxB, -0.108, fb + 0.034, -0.042, Math.PI + 0.3); octopus(boxB, -0.046, fb + 0.035, 0, Math.PI - 0.3); octopus(boxB, -0.108, fb + 0.034, 0.044, Math.PI + 0.1);
  tamago(boxB, 0.058, fb, 0.025); broccoli(boxB, 0.124, fb + 0.004, 0.055, 2.6, 1.1); broccoli(boxB, 0.12, fb + 0.004, -0.008, 3.6, 1.05); tomato(boxB, 0.126, fb + 0.003, -0.066, 0.023); tomato(boxB, 0.074, fb + 0.003, -0.073, 0.021);
  sticks(b, -0.03, 0.115, S("walnut"), S("porcelain")); mug(mover(b, "mug", [0.205, 0, -0.075]), 0, 0, "rose", -0.5); // whoever drinks from it takes it off the table

  // front right: a plate of cut fruit and a phone
  const c = seat(1, 1), plate = holder(c, -0.06, 0, -0.01); dish(plate, 0.128);
  for (let i = 0; i < 3; i++) melon(plate, -0.004 + (i - 1) * -0.006, 0.0095, 0.012 - (i === 1 ? 0.006 : 0), 0.86 - i * 0.9);
  for (let i = 0; i < 3; i++) { const o = holder(plate, 0.052 - i * 0.05, 0.01, 0.054 + (i === 1 ? 0.018 : 0), 0.45 - i * 0.45); orange(o); }
  phone(c, 0.18, 0.005, -0.12);

  // back left: rice balls and an open bag of crisps
  const d = seat(-1, -1), small = holder(d, 0.055, 0, 0.0); dish(small, 0.112); riceBall(small, -0.03, 0.012, 0.024, Math.PI + 0.5); riceBall(small, 0.034, 0.012, -0.02, Math.PI - 0.25);
  crisps(d, -0.18, -0.03, Math.PI + 0.35);

  // the middle: tissues, a vase, water for everyone
  const tissue = tissues(t, -0.36, 0, 0.06), sprig = vase(t, 0, 0.0);
  const tray = holder(t, 0.36, 0, 0); put(tray, lathe([[0.122, 0], [0.134, 0.016], [0.129, 0.018], [0.123, 0.008], [0, 0.0075]], 22), S("walnut"));
  carafe(tray, -0.03, 0.0085, -0.045); glass(mover(d, "glass", [0.21, 0, -0.07]), 0, 0, 0, 0.05); glass(tray, -0.002, 0.0085, 0.07, 0.036);

  finish(g); sortGlass(g);
  // the puffs move one by one, so they join after merging
  const sA = steam(t, [-0.45 - 0.05 - 0.06, 0.09, 0.28], 3, 0.03, 0.24), sB = steam(t, [0.45 + 0.05 + 0.05, 0.09, -0.28], 3, 0.03, 0.24);
  for (const q of [sA, sB]) q.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry = sph(0.032, 8, 6); });
  const hip = D / 2 + 0.24, side = 1.02, an = (n: string, x: number, z: number) => anchor(n, "sit", [x, 0.4, z], z > 0 ? Math.PI : 0, [Math.sign(x) * side, Math.sign(z) * 0.78]);
  return piece("lunch-table", g, { label: "午休餐桌", footprint: [W, D], height: 0.92, anchors: [an("seat-back-left", -0.45, -hip), an("seat-back-right", 0.45, -hip), an("seat-front-left", -0.45, hip), an("seat-front-right", 0.45, hip)] },
    (k, time) => {
      sA.update(ease(k), time); sB.update(ease(k), time + 1.1);
      tissue.rotation.set(Math.sin(time * 1.7) * 0.07 * k, 0, Math.sin(time * 1.1 + 1) * 0.06 * k);
      sprig.rotation.set(Math.sin(time * 0.9) * 0.025 * k, 0, Math.sin(time * 0.7 + 2) * 0.035 * k);
    });
}
/** Water before glass, so that both stay visible through each other. */
export function sortGlass(g: THREE.Object3D): void {
  g.traverse((o) => { if (o instanceof THREE.Mesh) { const n = (o.material as THREE.Material).name; if (n.startsWith("glass")) { o.renderOrder = 3; o.castShadow = false; } else if (n.startsWith("water")) { o.renderOrder = 1; o.castShadow = false; } } });
}
const water = () => (wet ??= own("water", "gloss", { transparent: true, opacity: 0.75, depthWrite: false }));
let wet: THREE.MeshStandardMaterial | undefined;
function dish(p: THREE.Object3D, r: number): void { put(p, lathe([[r * 0.66, 0], [r, 0.0145], [r * 0.975, 0.018], [r * 0.7, 0.009], [0, 0.0085]], 18), S("porcelain")); }
/** A slice of watermelon lying on its side: the tip at the origin, the rind away from the eater. */
function melon(p: THREE.Object3D, x: number, y: number, z: number, turn: number): void {
  const h = holder(p, x, y, z, turn), n = 5, arc = (r: number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const q = Math.PI / 2 - 0.42 + (0.84 * i) / n; return [Math.cos(q) * r, Math.sin(q) * r]; });
  const lay = (g: THREE.BufferGeometry, y0: number, m: THREE.Material) => put(h, g, m, { at: [0, y0, 0], rot: [-Math.PI / 2, 0, 0] });
  lay(prism([[0, 0.012], ...arc(0.098)], 0.022), 0.011, S("rose")); lay(prism([...arc(0.104), ...arc(0.0975).reverse()], 0.0215), 0.011, S("porcelain")); lay(prism([...arc(0.111), ...arc(0.1035).reverse()], 0.023), 0.0115, S("leafDark"));
  for (const [sx, sz] of [[-0.012, -0.064], [0.014, -0.074], [0.001, -0.045]] as const) put(h, new THREE.OctahedronGeometry(0.0042), S("charcoal"), { at: [sx, 0.022, sz], scale: [0.7, 0.4, 1.2], shadow: false });
}
function orange(h: THREE.Object3D): void {
  const R = 0.034, arc = (r: number): [number, number][] => Array.from({ length: 8 }, (_, i) => { const q = (Math.PI * i) / 7; return [Math.cos(q) * r, Math.sin(q) * r]; });
  const m = holder(h, 0, 0.016, 0); m.rotation.x = -0.95;
  put(m, prism(arc(R), 0.016), S("apricot")); put(m, prism(arc(R * 0.86), 0.0185), S("porcelain"));
  for (let i = 0; i < 3; i++) { const q0 = (Math.PI / 3) * i + 0.1, q1 = q0 + Math.PI / 3 - 0.2, qm = (q0 + q1) / 2, o = 0.004; put(m, prism([[Math.cos(qm) * o, Math.sin(qm) * o + 0.001], [Math.cos(q0) * R * 0.76, Math.sin(q0) * R * 0.76], [Math.cos(qm) * R * 0.8, Math.sin(qm) * R * 0.8], [Math.cos(q1) * R * 0.76, Math.sin(q1) * R * 0.76]], 0.021), S("apricot")); }
}
function phone(p: THREE.Object3D, x: number, z: number, turn: number): void {
  const h = holder(p, x, 0, z, turn); put(h, bite(0.078, 0.158, 0.011, 0.016, 0.004, 3), S("charcoal"));
  sheet(h, 0.068, 0.146, 96, (k, w, hh) => {
    const bg = k.createLinearGradient(0, 0, w, hh); bg.addColorStop(0, css("denim")); bg.addColorStop(1, css("sky")); k.fillStyle = bg; k.fillRect(0, 0, w, hh);
    k.fillStyle = css("cream"); k.textAlign = "center"; k.font = `600 ${w * 0.3}px ${FONT}`; k.fillText("12:30", w / 2, hh * 0.27);
    for (const [i, c] of (["butter", "cream"] as const).entries()) { k.fillStyle = css(c); k.beginPath(); k.roundRect(w * 0.1, hh * (0.46 + i * 0.19), w * 0.8, hh * 0.14, 8); k.fill(); }
  }, true, [0, 0.0115, 0], [-Math.PI / 2, 0, 0], 0.011);
}
function riceBall(p: THREE.Object3D, x: number, y: number, z: number, turn: number): void {
  const h = holder(p, x, y, z, turn); h.rotation.order = "YXZ"; h.rotation.x = -0.12;
  const tri = (r: number, q: number) => { const s = new THREE.Shape(), c = [0, 1, 2].map((i) => { const a = Math.PI / 2 + (i * Math.PI * 2) / 3; return [Math.cos(a) * r, Math.sin(a) * r, a] as const; }); c.forEach(([cx, cy, a], i) => { if (i === 0) s.moveTo(cx + Math.cos(a - Math.PI / 3) * q, cy + Math.sin(a - Math.PI / 3) * q); s.absarc(cx, cy, q, a - Math.PI / 3, a + Math.PI / 3, false); }); s.closePath(); return s; };
  const e = new THREE.ExtrudeGeometry(tri(0.036, 0.0165), { depth: 0.018, bevelEnabled: true, bevelSize: 0.009, bevelThickness: 0.009, bevelSegments: 2, curveSegments: 3 }); e.translate(0, 0.043, -0.009); put(h, e, S("porcelain"));
  put(h, loft([{ w: 0.05, d: 0.0415, r: 0.006, y: -0.0008 }, { w: 0.05, d: 0.0415, r: 0.006, y: 0.038 }], 1, false), S("charcoal"));
}
function crisps(p: THREE.Object3D, x: number, z: number, turn: number): void {
  const h = holder(p, x, 0, z, turn), m = S("terracotta");
  put(h, loft([{ w: 0.118, d: 0.062, r: 0.03, y: 0 }, { w: 0.132, d: 0.08, r: 0.035, y: 0.02 }, { w: 0.136, d: 0.084, r: 0.036, y: 0.07 }, { w: 0.132, d: 0.07, r: 0.03, y: 0.12 }, { w: 0.142, d: 0.076, r: 0.03, y: 0.152 }, { w: 0.139, d: 0.073, r: 0.028, y: 0.152 }, { w: 0.126, d: 0.064, r: 0.026, y: 0.12 }], 3, false, false), m);
  put(h, new THREE.CircleGeometry(0.036, 14), S("porcelain"), { at: [0, 0.066, 0.0428], shadow: false }); put(h, crispGeo(0.024), S("butter"), { at: [0, 0.066, 0.0455], rot: [Math.PI / 2, 0.4, 0], shadow: false });
  for (const [cx, cy, cz, rx, ry, rz] of [[-0.032, 0.137, 0.004, 0.9, 0.3, 0.5], [0.028, 0.139, -0.008, 1.2, 0.9, -0.4], [0, 0.148, 0.012, 1.0, 1.8, 0.2], [0.004, 0.128, -0.004, 0.2, 0, 0], [-0.03, 0.127, -0.004, -0.2, 0, 0.3], [0.036, 0.127, 0.006, 0.1, 0, -0.3]] as const) put(h, crispGeo(0.03), S("butter"), { at: [cx, cy, cz], rot: [rx, ry, rz] });
  put(h, crispGeo(0.028), S("butter"), { at: [0.02, 0.007, 0.075], rot: [0, 0.5, 0] });
}
const crispGeo = (r: number) => { const pos: number[] = [0, 0, 0], idx: number[] = [], n = 8; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pos.push(Math.cos(a) * r, Math.cos(2 * a) * r * 0.22, Math.sin(a) * r * 0.78); idx.push(0, 1 + ((i + 1) % n), 1 + i); } const m = pos.length / 3; pos.push(...pos.map((v, i) => (i % 3 === 1 ? v - 0.002 : v))); for (let i = 0; i < n; i++) idx.push(m, m + 1 + i, m + 1 + ((i + 1) % n)); return done(pos, idx); };
function tissues(p: THREE.Object3D, x: number, z: number, turn: number): THREE.Group {
  const h = holder(p, x, 0, z, turn); put(h, loft([{ w: 0.207, d: 0.11, r: 0.024, y: 0 }, { w: 0.215, d: 0.118, r: 0.026, y: 0.006 }, { w: 0.215, d: 0.118, r: 0.026, y: 0.064 }, { w: 0.209, d: 0.112, r: 0.023, y: 0.0715 }, { w: 0.195, d: 0.098, r: 0.018, y: 0.074 }], 3, false), S("walnut"));
  put(h, loft([{ w: 0.13, d: 0.036, r: 0.018, y: 0.0735 }, { w: 0.128, d: 0.034, r: 0.017, y: 0.0755 }], 3, false), S("charcoal"), { shadow: false });
  const m = mover(h, "tissue", [0, 0.075, 0]), nx = 6, ny = 3;
  for (const [dz, tw, ht] of [[0.004, 0.3, 0.082], [-0.004, -0.35, 0.066]] as const) {
    const pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = (i / nx) * 2 - 1, v = j / ny, w = 0.034 + 0.034 * v ** 0.8, lean = dz * (1 + 5 * v * v); pos.push(u * w, ht * v * (1 - 0.42 * u * u * v + 0.1 * Math.sin(u * 5 + tw * 6) * v), lean + Math.sin(u * 3.4 + tw * 4) * 0.012 * (0.4 + v)); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const n = pos.length / 3, l = idx.length; pos.push(...pos.map((v, i) => (i % 3 === 2 ? v - 0.0015 : v))); for (let i = 0; i < l; i += 3) idx.push(idx[i]! + n, idx[i + 2]! + n, idx[i + 1]! + n);
    put(m, done(pos, idx), S("porcelain"));
  }
  return m;
}
function vase(p: THREE.Object3D, x: number, z: number): THREE.Group {
  const h = holder(p, x, 0, z); put(h, lathe([[0.034, 0], [0.05, 0.016], [0.054, 0.042], [0.042, 0.074], [0.019, 0.098], [0.0185, 0.112], [0.0245, 0.122], [0.0145, 0.112]], 16), S("porcelain"));
  const m = mover(h, "sprig", [0, 0.1, 0]), stem = S("leaf");
  for (const [tx, ty, tz, r] of [[-0.045, 0.158, 0.014, 0.021], [0.03, 0.19, -0.012, 0.0235], [0.056, 0.118, 0.03, 0.018]] as const) { put(m, tube([[0, 0, 0], [tx * 0.35, ty * 0.5, tz * 0.4], [tx, ty, tz]], 0.003, 4, 3), stem); put(m, sph(r, 8, 5), S("brass"), { at: [tx, ty + r * 0.6, tz] }); }
  for (const [tx, ty, tz] of [[-0.075, 0.105, -0.025], [-0.012, 0.15, 0.03], [0.075, 0.15, -0.03]] as const) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(tx * 0.3, ty * 0.55, tz * 0.3), new THREE.Vector3(tx, ty, tz)]); put(m, new THREE.TubeGeometry(c, 4, 0.0024, 3), stem);
    for (let i = 0; i < 5; i++) { const q = c.getPointAt(0.42 + i * 0.145), a = Math.atan2(-tz, tx) + (i === 4 ? 0 : i % 2 ? 1.2 : -1.2); put(m, leafGeo(0.046 - i * 0.003, 0.027), stem, { at: [q.x, q.y, q.z], rot: [0, a, i === 4 ? 0.7 : 0.35] }); }
  }
  return m;
}
let pane: THREE.MeshStandardMaterial | undefined;
/** Table glass: a little denser than the kit's, so that thin things stay readable from afar. */
const clear = () => (pane ??= own("glass", "glass", { opacity: 0.46 }));
function carafe(p: THREE.Object3D, x: number, y: number, z: number): void {
  const h = holder(p, x, y, z);
  put(h, lathe([[0.046, 0.0008], [0.057, 0.012], [0.059, 0.052], [0.049, 0.094], [0.03, 0.122], [0.0275, 0.146], [0.035, 0.166], [0.031, 0.167]], 16), clear());
  put(h, lathe([[0.046, 0.004], [0.0535, 0.014], [0.0555, 0.052], [0.045, 0.094], [0, 0.0945]], 14), water());
  put(h, lathe([[0.0305, 0.114], [0.0325, 0.119], [0.0305, 0.139], [0.0285, 0.143]], 14), S("oak")); put(h, sph(0.031, 10, 7), S("oak"), { at: [0, 0.181, 0] });
}
function glass(p: THREE.Object3D, x: number, y: number, z: number, fill: number): void {
  put(p, lathe([[0.027, 0.0008], [0.034, 0.078], [0.031, 0.078], [0.0285, 0.04]], 12), clear(), { at: [x, y, z] });
  put(p, lathe([[0.0252, 0.004], [0.0262 + fill * 0.06, fill], [0, fill]], 10), water(), { at: [x, y, z] });
}
