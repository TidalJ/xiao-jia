/* 公司零食櫃: bent-wood vitrine with two glass doors, the office snack bar. */
import * as THREE from "three";
import { mat, put, cyl, lathe, piece, type ColorName, type Piece } from "./lod";
import { anchor, finish, leg, mover, own, pad, rnd, css } from "./util";
import { arc, bag, ball, bar, bottle, can, cup, lay, once, part, skin, swing } from "./tallkit";

type P3 = [number, number, number];
const OPEN = 1.66;
const box = (w: number, h: number, d: number) => once(`bx${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));

/** Cookie: a thick round biscuit with chocolate chips; its flat face looks along +Y. */
function cookie(p: THREE.Object3D, at: P3, rot: P3, r = 0.044, chips = 4) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.set(...rot); p.add(g);
  put(g, lathe([[r, -0.006], [r * 0.9, 0.007], [0.0001, 0.01]], 12), mat("honey"));
  for (let i = 0; i < chips; i++) { const a = i * 2.4 + 0.5, q = r * (0.25 + 0.13 * i); put(g, once("chip", () => new THREE.ConeGeometry(0.0095, 0.007, 4, 1, true)), mat("walnut"), { at: [Math.cos(a) * q, 0.0085, Math.sin(a) * q], shadow: false }); }
}
/** Round glass jar with a turned oak lid. Gives back the lid's mover. */
function cookieJar(p: THREE.Object3D, at: P3, glass: THREE.Material, seed: number) {
  const g = new THREE.Group(); g.position.set(...at); p.add(g); const r = 0.094, h = 0.18;
  put(g, lathe([[r * 0.8, 0], [r, 0.022], [r, h * 0.78], [r * 0.78, h]], 14), glass, { shadow: false });
  // layers of cookies: some lie, some lean against the glass so that their faces show
  cookie(g, [0, 0.014, 0], [0, 0, 0], 0.07, 0);
  ([[0.034, 0.066, 0.045, 1.2, 0.3, 0.046], [-0.042, 0.062, 0.038, 1.15, -0.55, 0.045], [0.002, 0.122, 0.034, 0.95, -0.12, 0.047], [-0.04, 0.12, -0.02, 0.7, -0.9, 0.044], [0.046, 0.118, -0.02, 0.7, 1.1, 0.044]] as const).forEach(([x, y, z, tilt, turn, q], i) => { const c = new THREE.Group(); c.position.set(x, y, z); c.rotation.y = turn + (rnd(i, seed) - 0.5) * 0.4; g.add(c); cookie(c, [0, 0, 0], [tilt, 0, 0], q, i < 3 ? 4 : 2); });
  const lid = mover(p, `lid${seed}`, [at[0], at[1] + h, at[2]]);
  put(lid, lathe([[r * 0.72, -0.008], [r * 0.92, 0.002], [r * 0.92, 0.015], [r * 0.72, 0.024], [0.0001, 0.027]], 14), mat("oak", "satin")); put(lid, ball(0.019, 7, 5), mat("oak", "satin"), { at: [0, 0.038, 0] });
  return lid;
}
/** Nut dispenser: glass hopper on a turned stand, spout and a round knob. */
function dispenser(p: THREE.Object3D, at: P3, glass: THREE.Material) {
  const g = new THREE.Group(); g.position.set(...at); p.add(g); const red = mat("rose", "satin");
  put(g, lathe([[0.075, 0], [0.072, 0.012], [0.036, 0.036], [0.036, 0.066], [0.052, 0.088]], 12), red);
  put(g, lathe([[0.05, 0.084], [0.077, 0.115], [0.078, 0.222]], 14), glass, { shadow: false });
  put(g, lathe([[0.046, 0.088], [0.0705, 0.117], [0.0705, 0.17], [0.0001, 0.186]], 11), mat("honey"), { shadow: false });
  const almond = once("almond", () => { const q = new THREE.OctahedronGeometry(0.0145); q.setAttribute("normal", q.attributes.position!.clone()); q.normalizeNormals(); q.scale(0.85, 1.2, 0.7); return q; });
  for (let i = 0; i < 22; i++) { const wall = i < 15, a = wall ? -1.45 + (i % 5) * 0.72 + (i > 4 && i < 10 ? 0.36 : 0) : i * 2.4, q = wall ? 0.0705 : 0.012 + (i - 15) * 0.0048, y = wall ? 0.124 + Math.floor(i / 5) * 0.021 : 0.187 - (i - 15) * 0.0007; put(g, almond, mat(i % 3 === 0 ? "oak" : "walnut"), { at: [Math.sin(a) * q, y, Math.cos(a) * q], rot: [wall ? 0 : 1.3, a, rnd(i) * 3], shadow: false }); }
  put(g, lathe([[0.081, 0.22], [0.079, 0.232], [0.05, 0.25], [0.0001, 0.258]], 12), red); put(g, ball(0.016, 7, 4), mat("butter", "satin"), { at: [0, 0.266, 0] });
  put(g, cyl(0.018, 0.024, 0.042, 9, true), mat("steel", "metal"), { at: [0, 0.052, 0.046], rot: [-0.75, 0, 0] }); put(g, cyl(0.018, 0.018, 0.012, 8), mat("butter", "satin"), { at: [0, 0.068, 0.045], rot: [Math.PI / 2, 0, 0] });
}
/** Coiled basket. */
const basket = (p: THREE.Object3D, at: P3) => put(p, once("basket", () => lay(skin(0.215, 0.165, [[0.02, 0], [0.01, 0.012], [0.014, 0.027], [0.004, 0.04], [0.008, 0.054], [0, 0.068], [0.004, 0.078], [0.013, 0.076], [0.02, 0.03]], { r: 0.05, n: 3, cap1: true }))), mat("honey"), { at });
/** Pastry box with an open display front: carton, clear window, ring cakes. */
function pastryBox(p: THREE.Object3D, at: P3, turn: number, glass: THREE.Material, icing: ColorName[]) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.y = turn; p.add(g); const w = 0.36, d = 0.17, h = 0.115, m = mat("rose", "satin");
  // carton: floor, low front, back, and side walls cut on the slant
  put(g, box(w, 0.012, d), m, { at: [0, 0.006, 0] }); put(g, box(w - 0.004, 0.034, 0.006), m, { at: [0, 0.029, d / 2 - 0.004] }); put(g, box(w - 0.004, h - 0.012, 0.006), m, { at: [0, h / 2 + 0.005, -d / 2 + 0.004] });
  const side = once("pside", () => { const s = new THREE.Shape(); s.moveTo(-d / 2 + 0.002, 0.01); s.lineTo(d / 2 - 0.002, 0.01); s.lineTo(d / 2 - 0.002, 0.044); s.lineTo(d / 2 - 0.05, h); s.lineTo(-d / 2 + 0.002, h); s.closePath(); const q = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false }); q.rotateY(-Math.PI / 2); return q; });
  put(g, side, m, { at: [-w / 2 + 0.008, 0, 0] }); put(g, side, m, { at: [w / 2 - 0.002, 0, 0] });
  put(g, box(w - 0.004, 0.006, 0.075), m, { at: [0, h + 0.001, -d / 2 + 0.039] });
  put(g, box(w - 0.02, 0.003, 0.085), glass, { at: [0, h - 0.031, d / 2 - 0.028], rot: [0.98, 0, 0], shadow: false });
  icing.forEach((c, i) => {
    const q = new THREE.Group(); q.position.set((i - (icing.length - 1) / 2) * 0.108, 0.05, 0.004); q.rotation.set(0.75, 0.15 * (i - 1), 0); g.add(q);
    put(q, once("dough", () => lathe([[0.012, -0.014], [0.028, -0.0195], [0.044, -0.012], [0.0482, 0.004]], 11)), mat("oak"));
    put(q, once("icing", () => { const pts: [number, number][] = [[0.0505, 0.002], [0.044, 0.0155], [0.028, 0.0225], [0.013, 0.0145], [0.009, 0.0]]; return lathe(pts, 11); }), mat(c, "satin"), { shadow: false });
  });
}
/** Chocolate bars standing in a small tray, foil and chocolate showing. */
function chocolates(p: THREE.Object3D, at: P3, cs: ColorName[]) {
  const g = new THREE.Group(); g.position.set(...at); p.add(g); const n = cs.length;
  put(g, once("choctray", () => lay(skin(0.2, 0.15, [[0.004, 0], [0, 0.05], [0.007, 0.05], [0.012, 0.012]], { r: 0.02, n: 2, cap1: true }))), mat("cream", "satin"));
  cs.forEach((c, i) => {
    const q = new THREE.Group(); q.position.set(0, 0.013, -0.048 + i * (0.092 / (n - 1))); q.rotation.set(-0.2, (rnd(i, 4) - 0.5) * 0.1, 0); g.add(q); const x = (rnd(i, 9) - 0.5) * 0.02;
    put(q, box(0.145, 0.1, 0.0155), mat(c, "satin"), { at: [x, 0.05, 0] });
    if (i === n - 1) put(q, box(0.09, 0.03, 0.017), mat("cream", "satin"), { at: [x, 0.066, 0], shadow: false });
    put(q, box(0.136, 0.036, 0.011), mat("walnut", "satin"), { at: [x, 0.117, 0] });
    if (i > n - 3) for (const u of [-0.044, 0, 0.044]) put(q, box(0.036, 0.026, 0.015), mat("walnut", "satin"), { at: [x + u, 0.119, 0] });
  });
}

/** Slanted band of light across a pane of glass, w wide. */
const gleam = (w: number, h: number, rise: number) => once(`gleam${w},${h}`, () => { const q = new THREE.BufferGeometry(), x = w / 2; q.setAttribute("position", new THREE.Float32BufferAttribute([-x, -rise / 2, 0, x, rise / 2, 0, x, rise / 2 + h, 0, -x, -rise / 2, 0, x, rise / 2 + h, 0, -x, -rise / 2 + h, 0], 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(12), 2)); q.computeVertexNormals(); return q; });

export function buildSnackCabinet(lining: ColorName = "pine"): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), cream = mat("cream", "satin"), metal = mat("charcoal", "satin"), glass = own("glass", "glass", { opacity: 0.27 }), pane = own("glass", "glass", { opacity: 0.09 }), shine = own("porcelain", "matte", { transparent: true, opacity: 0.17, depthWrite: false });
  const inside = own(lining, "matte", { emissive: new THREE.Color(css(lining)).lerp(new THREE.Color(css("glowWarm")), 0.35), emissiveIntensity: 0.1 }), lamp = own("glowWarm", "glow", { emissiveIntensity: 0.8 });

  /* ---- shell: one bent board; oak over the top and under the foot, cream at the sides ---- */
  const y0 = 0.16, H = 1.7 - y0, yc = y0 + H / 2, R = 0.12, W = 1.2, back = -0.248, front = 0.186, wall = 0.042;
  const rows = [...arc([0.02, back], [0, back + 0.02], "in", 2), [0, front - 0.01]] as [number, number][];
  put(g, skin(W, H, rows, { r: R, n: 6, pick: (c, st) => !(st && (c === 1 || c === 3)) }), oak, { at: [0, yc, 0] });
  put(g, skin(W, H, rows, { r: R, n: 6, pick: (c, st) => st && (c === 1 || c === 3) }), cream, { at: [0, yc, 0] });
  put(g, skin(W, H, [[0, front - 0.01], [0.01, front], [wall, front], [wall, front - 0.004]], { r: R, n: 6 }), oak, { at: [0, yc, 0] });
  put(g, skin(W - 0.04, H - 0.04, [[0, back + 0.0005], [0.001, back]], { r: R - 0.02, n: 4, cap0: true }), cream, { at: [0, yc, 0] });
  put(g, skin(W - wall * 2, H - wall * 2, [[0, front - 0.0035], [0, back + 0.065], ...arc([0, back + 0.065], [0.04, back + 0.025], "z", 2).slice(1)], { r: R - wall, n: 4, cap1: true }), inside, { at: [0, yc, 0] });
  // legs on a rail
  for (const s of [-1, 1]) { put(g, box(0.09, 0.028, 0.36), oak, { at: [s * 0.43, y0 - 0.012, -0.03] }); for (const z of [-0.17, 0.11]) leg(g, oak, [s * 0.43, y0 - 0.012, z], [s * 0.49, 0.011, z + Math.sign(z + 0.03) * 0.035], 0.038, 0.022, 10); }
  // light under the top
  put(g, pad(0.94, 0.05, 0.016, 0.025, 0.006, { n: 1, edgeSeg: 1 }), lamp, { at: [0, 1.7 - wall - 0.0095, 0.1], shadow: false });
  // shelves
  const lv = [y0 + wall, 0.565, 0.925, 1.285] as const;
  for (const y of lv.slice(1)) put(g, pad(W - wall * 2 - 0.004, 0.365, 0.026, 0.012, 0.008, { n: 1, edgeSeg: 1 }), oak, { at: [0, y - 0.0135, -0.026] });

  /* ---- snacks, shelf by shelf; the middle stays free behind the door frames ---- */
  const e = 0.001, [s0, s1, s2, s3] = lv.map((y) => y + e) as [number, number, number, number];
  // top: crisps left, cookie jars right
  bag(g, [-0.45, s3, 0.0], "apricot", "butter", "circle", "cream", 0.17, 0.265, 0.062, 0.12); bag(g, [-0.29, s3, 0.05], "rose", "cream", "star", "butter", 0.17, 0.265, 0.062, -0.05); bag(g, [-0.135, s3, 0.0], "denim", "sky", "wave", "cream", 0.17, 0.265, 0.062, -0.14);
  const lidA = cookieJar(g, [0.2, s3, 0.02], glass, 1); cookieJar(g, [0.42, s3, 0.0], glass, 2);
  // third: nuts, a basket of fruit bars; pastries
  dispenser(g, [-0.44, s2, 0.03], glass);
  basket(g, [-0.21, s2, 0.03]);
  ([[-0.066, -0.02, "sky", 0.16], [0.0, -0.025, "rose", -0.05], [0.064, -0.02, "butter", -0.2], [-0.035, 0.026, "butter", 0.08], [0.034, 0.03, "denim", -0.12]] as [number, number, ColorName, number][]).forEach(([x, z, c, a]) => bar(g, [-0.21 + x, s2 + 0.09 + (z < 0 ? 0.012 : 0), 0.03 + z], c, [-0.12, 0, Math.PI / 2 + a]));
  pastryBox(g, [0.31, s2, 0.02], -0.06, glass, ["rose", "cream", "butter"]);
  // second: cans in rows, noodle cups
  (["rose", "butter", "sage", "sky"] as ColorName[]).forEach((c, i) => { for (const z of [0.075, -0.025]) can(g, [-0.47 + i * 0.108, s1, z], c, 0.142, 0.043, "cream", 9); });
  ([[0.16, 0.05, "apricot"], [0.3, 0.05, "sage"], [0.44, 0.05, "apricot"]] as const).forEach(([x, z, c], i) => cup(g, [x, s1, z], "cream", c, c, 0.118, 0.045, 0.06, 11, [0.5, -0.4, 0.2][i])); cup(g, [0.232, s1 + 0.1255, 0.045], "cream", "rose", "rose", 0.118, 0.045, 0.06, 11, 0.1);
  // bottom: big bags, chocolate, juice
  bag(g, [-0.43, s0, 0.01], "rose", "butter", "heart", "cream", 0.2, 0.29, 0.07, 0.1); bag(g, [-0.215, s0, 0.03], "sky", "cream", "star", "butter", 0.2, 0.29, 0.07, -0.08);
  chocolates(g, [0.19, s0, 0.03], ["rose", "sky", "butter", "rose"]);
  const juice = own("apricot", "gloss"); for (const [x, z] of [[0.36, 0.0], [0.47, 0.04]] as const) bottle(g, [x, s0, z], juice, "cream", 0.225, 0.045, { label: "butter", neck: 0.024, neckH: 0.03, shoulder: 0.055, seg: 10 });

  /* ---- doors: rounded oak frames ---- */
  const T = 0.018, dw = W / 2 - 0.003, doors: THREE.Group[] = [], f = 0.05;
  for (const s of [-1, 1]) {
    const d = mover(g, s < 0 ? "door-left" : "door-right", [s * (W / 2 - T), yc, front + 0.006 + T]); doors.push(d); const cx = -s * (dw / 2 - T);
    const ro = R, ri = 0.02, r4: [number, number, number, number] = s < 0 ? [ri, ro, ro, ri] : [ro, ri, ri, ro];
    put(d, skin(dw, H - 0.004, [[0, -T], [0, T - 0.012], [0.004, T - 0.0035], [0.013, T], [f - 0.01, T], [f, T - 0.009], [f, -T]], { r: r4, n: 5, loop: true }), oak, { at: [cx, 0, 0] });
    put(d, skin(dw - f * 2 + 0.008, H - 0.004 - f * 2 + 0.008, [[0, 0.0]], { r: r4.map((q) => Math.max(q - f + 0.004, 0.004)) as typeof r4, n: 5, cap1: true }), pane, { at: [cx, 0, -0.002], shadow: false });
    // two slanted gleams, so that the glass reads from afar
    for (const [y, h] of [[0.34, 0.13], [0.185, 0.045]] as const) put(d, gleam(dw - f * 2 - 0.0, h, 0.3), shine, { at: [cx, y, 0.002], shadow: false }).receiveShadow = false;
    const hx = -s * (dw - T - f / 2); put(d, cyl(0.0085, 0.0085, 0.3, 9), metal, { at: [hx, 0.02, T + 0.024] }); for (const o of [-0.1, 0.1]) put(d, cyl(0.006, 0.008, 0.024, 7, true), metal, { at: [hx, 0.02 + o, T + 0.0125], rot: [Math.PI / 2, 0, 0] });
  }
  finish(g);

  return piece("snack-cabinet", g, { label: "公司零食櫃", footprint: [1.2, 0.5], height: 1.7, anchors: [anchor("use", "stand", [0, 0, 0.84], Math.PI, [0, 1.15])] }, (k) => {
    const one = (g.userData as { one?: boolean }).one; // somebody pulls the right door only
    doors[0]!.rotation.y = one ? 0 : -OPEN * swing(part(k, 0, 0.8)); doors[1]!.rotation.y = OPEN * swing(one ? k : part(k, 0.2, 1));
    const u = swing(part(k, 0.62, 1)); lidA.position.y = s3 + 0.18 + 0.05 * u; lidA.rotation.z = -0.3 * u; lidA.position.x = 0.2 + 0.02 * u;
    lamp.emissiveIntensity = 0.8 + 0.5 * part(k, 0, 0.5); inside.emissiveIntensity = 0.1 + 0.2 * part(k, 0, 0.5);
  });
}
