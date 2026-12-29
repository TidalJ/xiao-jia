/* Wall and floor dressing of the office. Labels: only the rules board (茶水間公約). Everything that moves runs with t; only the pendant lamp uses k (0 = day, 1 = lit). */
import * as THREE from "three";
import { mat, put, cyl, sph, torus, rbox, lathe, piece, type ColorName, type Piece } from "./lod";
import { css, ease, finish, FONT, mover, own, pad, rnd, rrect, sheet, slab, tube, upright, weld } from "./util";
import { skin } from "./tallkit";

type P3 = [number, number, number];
type Ctx = CanvasRenderingContext2D;

/** Flat ring: rounded rectangle with a rounded rectangle cut out, soft edges, outline in XY, back at z = 0. */
function frame(w: number, h: number, r: number, bar: number, depth: number, bevel = 0.008, curve = 6): THREE.BufferGeometry {
  const b = bevel; return skin(w, h, [[0, 0], [0, depth - b], [b * 0.3, depth - b * 0.3], [b, depth], [bar - b, depth], [bar - b * 0.3, depth - b * 0.3], [bar, depth - b], [bar, 0]], { r, n: curve });
}
/** Standing plate: outline in XY, back at z = 0. */
const plate = (w: number, h: number, d: number, corner: number, edge = 0.01, o = {}) => { const g = upright(pad(w, h, d, corner, edge, o)); g.translate(0, 0, d / 2); return g; };

/* ---------- 茶水間公約 ---------- */
/** Text as if written by hand: each sign sits, turns and grows a little differently. */
function hand(c: Ctx, text: string, x: number, y: number, size: number, color: string, seed: number, gap = 1.06) {
  c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "middle"; [...text].forEach((ch, i) => {
    const s = size * (0.96 + rnd(i, seed) * 0.1); c.save(); c.translate(x + (i + 0.5) * size * gap, y + (rnd(i, seed + 2) - 0.5) * size * 0.1); c.rotate((rnd(i, seed + 5) - 0.5) * 0.09); c.font = `700 ${s}px ${FONT}`; c.fillText(ch, 0, 0); c.restore();
  });
}
/** Chalk line that is not quite straight. */
function chalk(c: Ctx, pts: [number, number][], w: number, color: string) { c.strokeStyle = color; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
const wobble = (x0: number, x1: number, y: number, a: number, s: number, n = 14): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y + (rnd(i, s) - 0.5) * a] as [number, number]);
/** The four rule pictures, drawn in a box of 1 x 1 around (0, 0). */
const icons: ((c: Ctx) => void)[] = [
  (c) => { // mug with steam
    c.fillStyle = css("apricot"); c.beginPath(); c.roundRect(-0.36, -0.12, 0.54, 0.52, [0.04, 0.04, 0.2, 0.2]); c.fill(); c.strokeStyle = css("apricot"); c.lineWidth = 0.09; c.beginPath(); c.arc(0.19, 0.11, 0.14, -Math.PI / 2, Math.PI / 2); c.stroke();
    c.strokeStyle = css("cream"); c.lineWidth = 0.06; c.lineCap = "round"; for (const x of [-0.22, -0.04]) { c.beginPath(); c.moveTo(x, -0.2); c.bezierCurveTo(x + 0.1, -0.28, x - 0.08, -0.36, x + 0.03, -0.46); c.stroke(); }
  },
  (c) => { // fridge
    c.fillStyle = css("sky"); c.beginPath(); c.roundRect(-0.28, -0.46, 0.56, 0.9, 0.1); c.fill(); c.strokeStyle = css("ink"); c.globalAlpha = 0.55; c.lineWidth = 0.045; c.lineCap = "round"; c.beginPath(); c.moveTo(-0.28, -0.12); c.lineTo(0.28, -0.12); c.moveTo(-0.16, -0.32); c.lineTo(-0.16, -0.23); c.moveTo(-0.16, 0.0); c.lineTo(-0.16, 0.16); c.stroke(); c.globalAlpha = 1;
  },
  (c) => { // three arrows in a ring
    c.strokeStyle = c.fillStyle = css("sage"); c.lineWidth = 0.13; c.lineCap = "butt"; for (let i = 0; i < 3; i++) { c.save(); c.rotate((i * Math.PI * 2) / 3); c.beginPath(); c.arc(0, 0, 0.31, -0.35, 1.05); c.stroke(); c.beginPath(); c.moveTo(0.31 * Math.cos(1.62), 0.31 * Math.sin(1.62)); c.lineTo(0.16 * Math.cos(1.0), 0.16 * Math.sin(1.0)); c.lineTo(0.48 * Math.cos(1.05), 0.48 * Math.sin(1.05)); c.fill(); c.restore(); }
  },
  (c) => { // two coffee beans
    for (const [x, y, a, s] of [[-0.16, 0.1, -0.5, 1], [0.2, -0.14, 0.6, 0.86]] as const) { c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); c.fillStyle = css("honey"); c.beginPath(); c.ellipse(0, 0, 0.2, 0.3, 0, 0, 7); c.fill(); c.strokeStyle = css("ink"); c.lineWidth = 0.05; c.lineCap = "round"; c.beginPath(); c.moveTo(0.02, -0.24); c.bezierCurveTo(-0.12, -0.08, 0.12, 0.08, -0.02, 0.24); c.stroke(); c.restore(); }
  },
];
export function buildRulesBoard(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), W = 1.15, H = 0.8, y = 0.95 + H / 2;
  put(g, frame(W, H, 0.055, 0.052, 0.045, 0.01), oak, { at: [0, y, 0.002] }); put(g, plate(W - 0.06, H - 0.06, 0.02, 0.03, 0.004, { n: 2 }), mat("pine"), { at: [0, y, 0.002] });
  const w = W - 0.1, h = H - 0.1;
  sheet(g, w, h, 1024, (c, X, Y) => {
    c.fillStyle = css("pine"); c.fillRect(0, 0, X, Y); c.fillStyle = css("ink"); c.globalAlpha = 0.52; c.fillRect(0, 0, X, Y);
    // wiped chalk: a few very soft clouds
    for (const [x, y, r] of [[0.75, 0.3, 0.5], [0.2, 0.9, 0.45]] as const) { const q = c.createRadialGradient(X * x, Y * y, 0, X * x, Y * y, X * r); q.addColorStop(0, css("cream")); q.addColorStop(1, `${css("cream")}00`); c.globalAlpha = 0.07; c.fillStyle = q; c.fillRect(0, 0, X, Y); } c.globalAlpha = 1;
    const ts = X * 0.092, tx = X * 0.055; hand(c, "茶水間公約", tx, Y * 0.135, ts, css("cream"), 3); chalk(c, wobble(tx + 6, tx + ts * 5.2, Y * 0.232, 5, 9), 7, css("butter"));
    const text = ["用完請洗杯子", "冰箱寫名字", "垃圾要分類", "咖啡豆見底請補"], s = X * 0.066;
    text.forEach((t, i) => { const yy = Y * (0.35 + i * 0.167); c.save(); c.translate(X * 0.098, yy); c.scale(X * 0.085, X * 0.085); icons[i]!(c); c.restore(); hand(c, t, X * 0.165, yy, s, css("cream"), 11 + i * 7); });
  }, false, [0, y, 0.0265], [0, 0, 0], 0.012);
  // photo and note held by magnets, right side
  const card = (cw: number, ch: number, x: number, yy: number, a: number, m: ColorName, z: number) => { const o = new THREE.Group(); o.position.set(x, yy, z); o.rotation.z = a; g.add(o); put(o, plate(cw, ch, 0.006, 0.006, 0.002, { n: 1, edgeSeg: 1 }), mat(m)); return o; };
  const magnet = (x: number, yy: number, m: ColorName, z: number) => put(g, lathe([[0.0235, 0], [0.0235, 0.007], [0.021, 0.014], [0.013, 0.0185], [0.0001, 0.02]], 16), mat(m, "gloss"), { at: [x, yy, z], rot: [Math.PI / 2, 0, 0] });
  const photo = card(0.235, 0.265, 0.385, y + 0.165, -0.07, "cream", 0.0295);
  sheet(photo, 0.2, 0.185, 384, (c, X, Y) => { // the team as two smiling mugs under a warm sky
    c.fillStyle = css("sky"); c.fillRect(0, 0, X, Y); c.fillStyle = css("butter"); c.beginPath(); c.arc(X * 0.78, Y * 0.26, X * 0.1, 0, 7); c.fill(); c.fillStyle = css("sage"); c.beginPath(); c.ellipse(X * 0.3, Y * 1.08, X * 0.6, Y * 0.36, 0, 0, 7); c.fill(); c.fillStyle = css("leaf"); c.beginPath(); c.ellipse(X * 0.85, Y * 1.12, X * 0.5, Y * 0.36, 0, 0, 7); c.fill();
    for (const [x, m, q] of [[0.34, "blush", 1], [0.6, "cream", 0.88]] as const) { const r = X * 0.13 * q; c.fillStyle = css(m); c.beginPath(); c.arc(X * x, Y * 0.62, r, 0, 7); c.fill(); c.beginPath(); c.roundRect(X * x - r * 0.95, Y * 0.72, r * 1.9, Y * 0.3, r * 0.7); c.fill(); c.fillStyle = css("ink"); for (const e of [-0.36, 0.36]) { c.beginPath(); c.arc(X * x + e * r, Y * 0.61, r * 0.11, 0, 7); c.fill(); } c.strokeStyle = css("ink"); c.lineWidth = r * 0.12; c.lineCap = "round"; c.beginPath(); c.arc(X * x, Y * 0.63, r * 0.3, 0.3, Math.PI - 0.3); c.stroke(); }
  }, false, [0, 0.022, 0.0075]);
  const note = card(0.17, 0.17, 0.405, y - 0.125, 0.09, "butter", 0.0295); for (const [i, l] of [0.11, 0.09, 0.055].entries()) put(note, rbox(l, 0.009, 0.003, 0.001, 1), mat("charcoal"), { at: [-0.058 + l / 2, 0.028 - i * 0.034, 0.0085], shadow: false });
  magnet(0.392, y + 0.278, "rose", 0.036); magnet(0.398, y - 0.058, "denim", 0.036);
  // chalk rail with an eraser and two pieces of chalk
  put(g, rbox(0.72, 0.014, 0.062, 0.005), oak, { at: [0, 0.952, 0.074] }); put(g, rbox(0.72, 0.02, 0.012, 0.004), oak, { at: [0, 0.962, 0.101] });
  put(g, pad(0.12, 0.04, 0.018, 0.008, 0.004, { n: 2, edgeSeg: 1 }), mat("charcoal", "fabric"), { at: [-0.2, 0.9685, 0.069] }); put(g, pad(0.124, 0.042, 0.016, 0.01, 0.005, { n: 2, edgeSeg: 2 }), oak, { at: [-0.2, 0.986, 0.069] });
  put(g, cyl(0.0075, 0.0075, 0.075, 10), mat("cream"), { at: [0.12, 0.967, 0.07], rot: [0, 0.25, Math.PI / 2] }); put(g, cyl(0.0075, 0.0075, 0.05, 10), mat("apricot"), { at: [0.2, 0.967, 0.075], rot: [0, -0.3, Math.PI / 2] });
  finish(g);
  return piece("rules-board", g, { label: "茶水間公約", footprint: [0, 0], height: 1.75, anchors: [], mount: "wall" });
}

/* ---------- wall clock ---------- */
export function buildWallClock(): Piece {
  const g = new THREE.Group(), y = 1.62, R = 0.21, c = new THREE.Group(); c.position.set(0, y, 0.002); g.add(c);
  const turn = (pts: [number, number][], m: THREE.Material, seg = 40) => put(c, lathe(pts, seg, 0.001), m, { rot: [Math.PI / 2, 0, 0] });
  // oak body with a rounded rim, a cove, then a gently domed cream face
  turn([[0.0001, 0], [R - 0.022, 0], [R - 0.006, 0.006], [R, 0.022], [R - 0.004, 0.042], [R - 0.014, 0.05], [R - 0.024, 0.047], [R - 0.029, 0.038], [R - 0.03, 0.026]], mat("oak", "satin"));
  turn([[R - 0.028, 0.026], [R * 0.6, 0.029], [0.0001, 0.031]], mat("cream"));
  const dark = mat("charcoal", "satin");
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, r = R - (i % 3 ? 0.052 : 0.062), at: P3 = [Math.sin(a) * r, Math.cos(a) * r, 0.0255];
    if (i % 3) put(c, lathe([[0.0062, 0], [0.0062, 0.003], [0.0045, 0.0055], [0.0001, 0.0062]], 10), mat("stone"), { at, rot: [Math.PI / 2, 0, 0], shadow: false }); else put(c, plate(0.0145, 0.036, 0.008, 0.007, 0.003, { n: 2, edgeSeg: 2 }), dark, { at, rot: [0, 0, -a], shadow: false });
  }
  // hands: each its own mover, pivot in the middle
  const hand_ = (name: string, len: number, tail: number, w: number, z: number, m: THREE.Material) => { const h = mover(c, name, [0, 0, z]); put(h, plate(w, len + tail, 0.005, w / 2.05, 0.002, { n: 3, edgeSeg: 1 }), m, { at: [0, (len - tail) / 2, 0] }); return h; };
  const hh = hand_("hour", 0.092, 0.024, 0.0165, 0.0335, dark), mm = hand_("minute", 0.138, 0.028, 0.012, 0.0405, dark), ss = hand_("second", 0.148, 0.045, 0.0052, 0.0475, mat("terracotta", "satin"));
  put(ss, cyl(0.013, 0.013, 0.006, 16), mat("terracotta", "satin"), { at: [0, 0, 0.003], rot: [Math.PI / 2, 0, 0] }); put(ss, cyl(0.0095, 0.0095, 0.002, 12), mat("terracotta", "satin"), { at: [0, -0.042, 0.0045], rot: [Math.PI / 2, 0, 0] }); put(c, cyl(0.006, 0.006, 0.026, 12), mat("brass", "metal"), { at: [0, 0, 0.0435], rot: [Math.PI / 2, 0, 0] });
  const show = () => { const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60, q = -Math.PI * 2; ss.rotation.z = (q * s) / 60; mm.rotation.z = (q * m) / 60; hh.rotation.z = (q * h) / 12; };
  show(); finish(g);
  return piece("wall-clock", g, { footprint: [0, 0], height: y + R, anchors: [], mount: "wall" }, show);
}

/* ---------- pendant lamp ---------- */
export function buildPendantLamp(color: ColorName = "pine"): Piece {
  const g = new THREE.Group(), y0 = 1.72, brass = mat("brass", "metal"), swing = mover(g, "lamp", [0, 2.6, 0]), d = y0 - 2.6; // everything hangs from the ceiling cup, so a breath of air turns the whole lamp
  put(g, lathe([[0.0001, 2.572], [0.012, 2.572], [0.036, 2.584], [0.046, 2.6], [0.0001, 2.602]], 20), brass, { shadow: false });
  put(swing, cyl(0.0055, 0.0055, 0.53, 8), mat("charcoal"), { at: [0, -0.28, 0], shadow: false });
  // bell: round shoulder, soft waist, small flare; outer skin, rolled rim, cream inside. The top is open under a small floating cap: from above, a ring of light shows that the lamp is on
  const fine = (pts: [number, number][], n: number) => new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getPoints(n).map((p): [number, number] => [Math.max(0.0001, p.x), p.y]);
  const shade = own(color, "satin", { emissive: new THREE.Color(css(color)), emissiveIntensity: 0 }), inner = own("cream", "satin", { emissive: new THREE.Color(css("glowWarm")), emissiveIntensity: 0.08 });
  put(swing, lathe(fine([[0.23, 0], [0.216, 0.02], [0.191, 0.066], [0.174, 0.112], [0.158, 0.16], [0.138, 0.203], [0.115, 0.228], [0.096, 0.24], [0.089, 0.238]], 10), 34), shade, { at: [0, d, 0] });
  put(swing, lathe([[0.0885, 0.236], [0.105, 0.222], [0.125, 0.195], [0.148, 0.154], [0.164, 0.107], [0.181, 0.062], [0.205, 0.016], [0.215, -0.001], [0.2225, -0.0045], [0.229, -0.002], [0.23, 0]], 34), inner, { at: [0, d, 0] });
  put(swing, lathe([[0.02, 0.254], [0.058, 0.254], [0.063, 0.258], [0.061, 0.264], [0.05, 0.274], [0.036, 0.281], [0.02, 0.283]], 26), shade, { at: [0, d, 0] });
  const bulb = own("glowWarm", "glow", { emissiveIntensity: 0.12 }); put(swing, lathe([[0.0001, 0.222], [0.089, 0.222], [0.0885, 0.229], [0.06, 0.243], [0.0001, 0.247]], 26), bulb, { at: [0, d, 0], shadow: false });
  // turned oak neck with a brass collar
  put(swing, lathe([[0.034, 0.28], [0.04, 0.284], [0.04, 0.292], [0.034, 0.296]], 20), brass, { at: [0, d, 0] }); put(swing, lathe([[0.031, 0.294], [0.033, 0.308], [0.029, 0.332], [0.018, 0.355], [0.008, 0.362], [0.0055, 0.368]], 18), mat("oak", "satin"), { at: [0, d, 0] });
  put(swing, cyl(0.021, 0.024, 0.08, 14), brass, { at: [0, d + 0.19, 0], shadow: false });
  put(swing, lathe([[0.0001, -0.052], [0.026, -0.046], [0.045, -0.026], [0.05, 0.0], [0.042, 0.028], [0.026, 0.052], [0.019, 0.072]], 20), bulb, { at: [0, d + 0.088, 0], shadow: false });
  finish(g);
  return piece("pendant-lamp", g, { footprint: [0, 0], height: 2.6, anchors: [] }, (k, t) => {
    const e = ease(Math.min(1, Math.max(0, k))); inner.emissiveIntensity = 0.08 + e * 0.75; shade.emissiveIntensity = e * 0.3; bulb.emissiveIntensity = 0.12 + e * 0.9;
    swing.rotation.set(Math.sin(t * 0.9) * 0.006, 0, Math.sin(t * 0.7 + 1) * 0.008);
  });
}

/* ---------- company sign ---------- */
/** Round-ended strokes of even weight, as in a rounded typeface; coordinates in a 1 x 1 box, y up. */
const GLYPH: Record<string, [number, number][][]> = {
  I: [[[0.5, 0.06], [0.5, 0.94]]],
  T: [[[0.1, 0.92], [0.9, 0.92]], [[0.5, 0.92], [0.5, 0.06]]],
  公: [[[0.4, 0.95], [0.33, 0.78], [0.2, 0.61], [0.05, 0.5]], [[0.6, 0.95], [0.67, 0.78], [0.8, 0.61], [0.95, 0.5]], [[0.47, 0.52], [0.36, 0.3], [0.22, 0.08]], [[0.22, 0.08], [0.5, 0.1], [0.76, 0.15]], [[0.64, 0.33], [0.74, 0.2], [0.84, 0.05]]],
  司: [[[0.1, 0.92], [0.9, 0.92], [0.9, 0.05], [0.7, 0.06]], [[0.1, 0.69], [0.66, 0.69]], [[0.16, 0.46], [0.6, 0.46], [0.6, 0.14], [0.16, 0.14], [0.16, 0.46], [0.3, 0.46]]],
  "<": [[[0.75, 0.86], [0.2, 0.5], [0.75, 0.14]]], "/": [[[0.7, 0.98], [0.3, 0.02]]], ">": [[[0.25, 0.86], [0.8, 0.5], [0.25, 0.14]]],
};
/** Raised strokes: a soft half-round bar along each line, round corners and round ends, open at the back (it sits on a plate). z = the plate's face. */
function strokes(parent: THREE.Object3D, ch: string, x: number, y: number, w: number, h: number, r: number, z: number, m: THREE.Material) {
  const prof = [[1, 0], [0.78, 0.72], [0, 1], [-0.78, 0.72], [-1, 0]] as const, H = r * 0.95;
  for (const line of GLYPH[ch]!) {
    const raw = line.map(([a, b]) => new THREE.Vector2(x + a * w, y + b * h)), pts = [raw[0]!];
    for (let i = 1; i < raw.length - 1; i++) { const p = raw[i]!, a = raw[i - 1]!.clone().sub(p), b = raw[i + 1]!.clone().sub(p), q = Math.min(r * 1.9, a.length() * 0.45, b.length() * 0.45), p0 = p.clone().addScaledVector(a.normalize(), q), p1 = p.clone().addScaledVector(b.normalize(), q); for (const u of [0, 0.33, 0.67, 1]) pts.push(p0.clone().multiplyScalar((1 - u) ** 2).addScaledVector(p, 2 * u * (1 - u)).addScaledVector(p1, u * u)); }
    pts.push(raw.at(-1)!);
    const pos: number[] = [], idx: number[] = [], P = prof.length, v = (c: THREE.Vector2, d: THREE.Vector2, a: number, b: number) => { pos.push(c.x + d.x * a * r, c.y + d.y * a * r, b * H - 0.002); return pos.length / 3 - 1; };
    const tan = pts.map((_, i) => pts[Math.min(pts.length - 1, i + 1)]!.clone().sub(pts[Math.max(0, i - 1)]!).normalize()), side = (t: THREE.Vector2) => new THREE.Vector2(t.y, -t.x);
    pts.forEach((p, i) => prof.forEach(([a, b]) => v(p, side(tan[i]!), a, b)));
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < P - 1; j++) { const a = i * P + j, b = a + 1, c = a + P, d = c + 1; idx.push(a, c, b, b, c, d); }
    for (const end of [0, 1]) { // half dome
      const c = pts[end ? pts.length - 1 : 0]!, t = tan[end ? pts.length - 1 : 0]!, n = side(t), N = 4, rows: number[][] = []; for (let i = 0; i <= N; i++) { const f = (i / N) * Math.PI, d = n.clone().multiplyScalar(Math.cos(f)).addScaledVector(t, end ? Math.sin(f) : -Math.sin(f)); rows.push(prof.slice(0, 3).map(([a, b]) => v(c, d, a, b))); }
      for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const a = rows[i]![j]!, b = rows[i]![j + 1]!, e = rows[i + 1]![j]!, f = rows[i + 1]![j + 1]!; if (end) idx.push(a, e, b, b, e, f); else idx.push(a, b, e, b, f, e); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); put(parent, weld(g), m, { at: [0, 0, z] });
  }
}
export function buildCompanySign(): Piece {
  const g = new THREE.Group(), W = 1.5, H = 0.5, s = new THREE.Group(); s.position.set(0, 1.6, 0); g.add(s);
  // oak pill on two hidden spacers, a pine face set into it
  for (const x of [-0.5, 0.5]) put(s, cyl(0.03, 0.03, 0.02, 12), mat("charcoal"), { at: [x, 0, 0.01], rot: [Math.PI / 2, 0, 0], shadow: false });
  put(s, plate(W, H, 0.045, 0.16, 0.014, { n: 8, edgeSeg: 2 }), mat("oak", "satin"), { at: [0, 0, 0.018] }); put(s, plate(W - 0.07, H - 0.07, 0.014, 0.128, 0.006, { n: 8, edgeSeg: 2 }), mat("pine", "satin"), { at: [0, 0, 0.057] });
  const z = 0.071, cream = mat("cream", "satin");
  // badge with </>
  put(s, plate(0.285, 0.285, 0.018, 0.08, 0.007, { n: 6, edgeSeg: 2 }), mat("butter", "satin"), { at: [-0.525, 0, 0.066] }); const dk = mat("charcoal", "satin");
  strokes(s, "<", -0.645, -0.07, 0.09, 0.14, 0.0125, 0.084, dk); strokes(s, "/", -0.562, -0.075, 0.075, 0.15, 0.0125, 0.084, dk); strokes(s, ">", -0.495, -0.07, 0.09, 0.14, 0.0125, 0.084, dk);
  // IT 公司, even round strokes
  const ls = 0.25, yb = -ls / 2, r = 0.0195; strokes(s, "I", -0.36, yb, 0.1, ls, r, z, cream); strokes(s, "T", -0.255, yb, 0.2, ls, r, z, cream); strokes(s, "公", 0.015, yb - 0.005, 0.25, ls + 0.01, r * 0.92, z, cream); strokes(s, "司", 0.305, yb - 0.005, 0.25, ls + 0.01, r * 0.92, z, cream);
  // a text cursor that blinks softly behind the name
  const glow = own("apricot", "glow", { emissiveIntensity: 0.9 }); const cur = put(s, plate(0.034, ls + 0.01, 0.02, 0.012, 0.006, { n: 2, edgeSeg: 2 }), glow, { at: [0.622, 0, 0.066] }); cur.name = "cursor";
  finish(g);
  return piece("company-sign", g, { footprint: [0, 0], height: 1.85, anchors: [], mount: "wall" }, (_k, t) => { const u = (t * 0.8) % 1, on = u < 0.5 ? ease(Math.min(1, u / 0.12)) : 1 - ease(Math.min(1, (u - 0.5) / 0.18)); glow.emissiveIntensity = 0.12 + on * 0.95; });
}

/* ---------- wall shelf ---------- */
export function buildWallShelf(): Piece {
  const g = new THREE.Group(), y = 1.35, D = 0.21, oak = mat("oak", "satin"), brass = mat("brass", "metal"), top = y;
  put(g, pad(1.2, D, 0.034, 0.05, 0.012, { n: 5, edgeSeg: 3 }), oak, { at: [0, y - 0.017, D / 2 + 0.002] });
  for (const x of [-0.4, 0.4]) { put(g, tube([[x, y - 0.17, 0.01], [x, y - 0.05, 0.01], [x, y - 0.037, 0.016], [x, y - 0.037, 0.17]], 0.0075, 9, 6), brass); put(g, tube([[x, y - 0.155, 0.012], [x, y - 0.085, 0.05], [x, y - 0.042, 0.135]], 0.006, 6, 6), brass); }
  // books: cover, page block, two bands on the spine; the last one leans against the others
  const flat = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), book = (x: number, w: number, h: number, d: number, m: ColorName, band: ColorName, lean = 0, z = 0.105) => {
    const o = new THREE.Group(), px = lean ? w / 2 : 0; o.position.set(x, top + 0.001, z); o.rotation.z = lean; g.add(o); put(o, pad(w, d, h, 0.007, 0.004, { n: 2, edgeSeg: 1 }), mat(m), { at: [px, h / 2, 0] });
    put(o, flat(w - 0.012, 0.004, d - 0.02), mat("cream"), { at: [px, h + 0.0012, -0.002], shadow: false }); put(o, flat(w * 0.62, 0.012, 0.004), mat(band), { at: [px, h * 0.8, d / 2 + 0.001], shadow: false }); put(o, flat(w * 0.62, 0.006, 0.004), mat(band), { at: [px, h * 0.72, d / 2 + 0.001], shadow: false });
  };
  book(-0.5, 0.044, 0.225, 0.15, "denim", "cream"); book(-0.453, 0.036, 0.2, 0.145, "apricot", "cream"); book(-0.41, 0.046, 0.235, 0.155, "pine", "cream"); book(-0.368, 0.034, 0.205, 0.145, "cream", "denim"); book(-0.2885, 0.04, 0.215, 0.15, "sky", "cream", 0.285);
  // trophy: pine foot, brass cup with two handles and a star
  const gold = mat("brass", "metal"), T = new THREE.Group(); T.position.set(-0.08, top + 0.001, 0.105); g.add(T); put(T, pad(0.09, 0.09, 0.03, 0.02, 0.006, { n: 3, edgeSeg: 2 }), mat("pine"), { at: [0, 0.015, 0] });
  put(T, lathe([[0.032, 0.03], [0.03, 0.038], [0.013, 0.048], [0.01, 0.068], [0.03, 0.084], [0.047, 0.11], [0.053, 0.166], [0.056, 0.172], [0.052, 0.176], [0.046, 0.14], [0.0001, 0.1]], 18), gold);
  for (const q of [-1, 1]) put(T, tube([[q * 0.05, 0.158, 0], [q * 0.078, 0.158, 0], [q * 0.082, 0.128, 0], [q * 0.06, 0.106, 0], [q * 0.042, 0.106, 0]], 0.0055, 9, 6), gold);
  const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? 0.011 : 0.023; if (i) star.lineTo(Math.cos(a) * q, Math.sin(a) * q); else star.moveTo(Math.cos(a) * q, Math.sin(a) * q); } put(T, slab(star, 0.008, 0.002, 1, 1), mat("cream"), { at: [0, 0.137, 0.0535], shadow: false });
  // round award: a globe of soft blue on an oak ring, land as low caps
  const G = new THREE.Group(); G.position.set(0.155, top + 0.001, 0.105); g.add(G); put(G, lathe([[0.0001, 0], [0.043, 0], [0.047, 0.006], [0.043, 0.018], [0.02, 0.026], [0.012, 0.036], [0.0001, 0.036]], 20), oak);
  put(G, torus(0.073, 0.0045, 5, 16, Math.PI * 1.12), brass, { at: [0, 0.108, 0], rot: [0, 0, -Math.PI * 0.62] }); const ball = mover(G, "globe", [0, 0.108, 0]); ball.rotation.z = -0.35; put(ball, sph(0.06, 18, 11), mat("sky"));
  for (const [a, b, s, e] of [[0.2, 0.35, 0.034, 1.5], [0.75, -0.35, 0.026, 0.8], [2.2, 0.4, 0.036, 0.75], [2.9, -0.2, 0.022, 1.2], [4.1, 0.25, 0.034, 1.4], [4.6, -0.45, 0.022, 0.8], [5.4, 0.55, 0.02, 1]] as const) { const m = put(ball, blob(s, s * e, 0.0615, Math.round(a * 10)), mat("leaf", "satin"), { shadow: false }); m.rotation.set(-b, a, 0, "YXZ"); }
  // plant whose vines fall over the front edge
  const px = 0.43; put(g, lathe([[0.0001, 0], [0.042, 0], [0.047, 0.006], [0.064, 0.086], [0.0665, 0.094], [0.061, 0.099], [0.053, 0.076]], 18), mat("denim"), { at: [px, top + 0.001, 0.1] }); put(g, lathe([[0.055, 0.078], [0.0001, 0.086]], 14), mat("leafDark", "satin"), { at: [px, top + 0.001, 0.1], shadow: false });
  const vines = mover(g, "vines", [px, top + 0.1, 0.1]), leafG = tinyLeaf(), green = [mat("leaf", "satin"), mat("leafDark", "satin")] as const, v = new THREE.Vector3(), tan = new THREE.Vector3();
  const runs: P3[][] = [[[0, -0.015, 0], [0.02, 0.035, 0.05], [0.04, 0.0, 0.105], [0.05, -0.12, 0.135], [0.035, -0.27, 0.13], [0.05, -0.36, 0.135]], [[0, -0.015, 0], [-0.03, 0.035, 0.045], [-0.06, 0.0, 0.1], [-0.075, -0.11, 0.13], [-0.06, -0.21, 0.13]], [[0, -0.015, 0], [0.05, 0.04, 0.01], [0.1, 0.01, 0.03], [0.13, -0.05, 0.06]], [[0, -0.015, 0], [-0.02, 0.06, -0.01], [-0.04, 0.1, 0.0]], [[0, -0.015, 0], [0.03, 0.055, -0.02], [0.05, 0.09, -0.02]]];
  runs.forEach((p, q) => { const cv = new THREE.CatmullRomCurve3(p.map((a) => new THREE.Vector3(...a)), false, "centripetal"), n = Math.round(cv.getLength() * 19) + 2; put(vines, new THREE.TubeGeometry(cv, 7, 0.0035, 3), green[1]);
    for (let i = 0; i < n; i++) { const u = 0.28 + (0.72 * (i + 0.7)) / n, sd = i % 2 ? 1 : -1, j = rnd(i, q + 3); cv.getPointAt(Math.min(1, u), v); cv.getTangentAt(Math.min(1, u), tan); const hang = Math.max(0, -tan.y), dir = new THREE.Vector3(sd * (0.95 - 0.35 * hang), 0.25 - hang * 0.95, 0.35), up = new THREE.Vector3(sd * 0.2, 1 - 0.7 * hang, 0.4 + 0.7 * hang), l = 0.066 + j * 0.018 - u * 0.016;
      const Z = dir.normalize(), X = new THREE.Vector3().crossVectors(up, Z).normalize(), Y = new THREE.Vector3().crossVectors(Z, X), m = put(vines, leafG, green[(i + q) % 3 === 1 ? 1 : 0]); m.position.copy(v); m.position.z += 0.004 + 0.004 * (i % 3); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); m.scale.setScalar(l); } });
  finish(g);
  return piece("wall-shelf", g, { footprint: [0, 0], height: 1.62, anchors: [], mount: "wall" }, (_k, t) => { vines.rotation.z = Math.sin(t * 0.8) * 0.014; vines.rotation.x = Math.max(0, Math.sin(t * 0.55)) * -0.01; ball.rotation.y = t * 0.12; });
}
/** Heart leaf with a crease, lying along +Z, 1 long, closed. */
function tinyLeaf(): THREE.BufferGeometry {
  const pos: number[] = [], rim: [number, number][] = [[0.2, -0.17], [0.42, -0.02], [0.38, 0.32], [0, 1]], y = (x: number, z: number) => 0.45 * x - 0.35 * x * x - 0.15 * z * z;
  for (const s of [-1, 1]) for (const low of [0, 1]) { const r = rim.map(([x, z]) => [s * x, y(x, z), z] as P3), a: P3 = [0, -low * 0.03, 0], b: P3 = [0, y(0, 0.4) - low * 0.04, 0.4]; for (const [p, q, t] of [[a, r[1]!, r[0]!], [a, b, r[1]!], [b, r[2]!, r[1]!], [b, r[3]!, r[2]!]] as [P3, P3, P3][]) pos.push(...((s > 0) !== (low === 1) ? [...p, ...q, ...t] : [...p, ...t, ...q])); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.computeVertexNormals(); return g;
}
/** Land on a globe: an uneven round patch that hugs a sphere of radius R, facing +Z. */
function blob(w: number, h: number, R: number, seed: number): THREE.BufferGeometry {
  const pos: number[] = [0, 0, R + 0.0015], idx: number[] = [], N = 9; for (const [q, l] of [[0.6, 0.0012], [1, -0.003]] as const) for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, r = q * (0.82 + rnd(i, seed) * 0.36), v = new THREE.Vector3(Math.cos(a) * w * r, Math.sin(a) * h * r, 0); v.z = Math.sqrt(Math.max(0, R * R - v.x * v.x - v.y * v.y)); v.setLength(R + l); pos.push(v.x, v.y, v.z); }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; idx.push(0, 1 + i, 1 + j, 1 + i, 1 + N + i, 1 + N + j, 1 + i, 1 + N + j, 1 + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); return g;
}

/* ---------- rugs ---------- */
const DEEPER: Partial<Record<ColorName, ColorName>> = { sage: "pine", sky: "denim", denim: "charcoal", pine: "charcoal", blush: "rose", rose: "terracotta", butter: "apricot", apricot: "terracotta", linen: "sand", cream: "sand", sand: "honey", lilac: "denim" };
/** Rolled rug edge: a ring with a rounded crown, open below. */
function roll(w: number, d: number, r: number, bar: number, h: number, n = 5): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], prof: [number, number][] = [[0, 0], [bar * 0.22, h * 0.86], [bar * 0.5, h], [bar * 0.78, h * 0.86], [bar, 0]].slice(bar < 0.03 ? 1 : 0, bar < 0.03 ? 4 : 5) as [number, number][]; let M = 0;
  for (const [inset, y] of prof) { const x = w / 2 - inset, z = d / 2 - inset, q = Math.max(0.004, r - inset); M = 0; for (let k = 0; k < 4; k++) for (let j = 0; j <= n; j++) { const a = (k + j / n) * (Math.PI / 2), sx = k === 0 || k === 3 ? 1 : -1, sz = k < 2 ? 1 : -1; pos.push(sx * (x - q) + Math.cos(a) * q, y, sz * (z - q) + Math.sin(a) * q); M++; } }
  for (let p = 0; p < prof.length - 1; p++) for (let i = 0; i < M; i++) { const a = p * M + i, b = p * M + ((i + 1) % M), c = a + M, e = b + M; idx.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); return g;
}
/** Flat field of a rug: only its top. */
const field = (w: number, d: number, r: number) => { const g = new THREE.ShapeGeometry(rrect(w, d, r), 5); g.rotateX(-Math.PI / 2); return g; };
export function buildRug(w = 2.6, d = 1.8, color: ColorName = "sage"): Piece {
  const g = new THREE.Group(), r = Math.min(0.32, d * 0.2), fab = mat(color, "fabric"), light = mat("linen", "fabric"), deep = mat(DEEPER[color] ?? color, "fabric");
  // field, a rolled edge in a deeper tone, a raised light band and one fine line inside it
  put(g, field(w - 0.06, d - 0.06, r - 0.03), fab, { at: [0, 0.0122, 0], shadow: false });
  put(g, roll(w, d, r, 0.05, 0.02), deep, { shadow: false }); put(g, roll(w - 0.17, d - 0.17, r - 0.085, 0.085, 0.0095), light, { at: [0, 0.0085, 0], shadow: false }); put(g, roll(w - 0.42, d - 0.42, r - 0.21, 0.018, 0.006, 4), light, { at: [0, 0.0085, 0], shadow: false });
  finish(g);
  return piece("rug", g, { footprint: [0, 0], height: 0.02, anchors: [] });
}
export function buildDoorMat(): Piece {
  const g = new THREE.Group(), W = 1.2, D = 0.7;
  put(g, roll(W, D, 0.12, 0.05, 0.02), mat("denim", "fabric"), { shadow: false }); put(g, field(W - 0.06, D - 0.06, 0.09), mat("sand", "fabric"), { at: [0, 0.0122, 0], shadow: false });
  sheet(g, W - 0.108, D - 0.108, 1024, (c, X, Y) => {
    c.fillStyle = css("sand"); c.fillRect(0, 0, X, Y); c.fillStyle = c.strokeStyle = css("charcoal"); c.textAlign = "center"; c.textBaseline = "middle"; c.font = `800 ${Y * 0.45}px ${FONT}`; c.lineJoin = "round"; c.lineWidth = Y * 0.004; for (const [ch, x] of [["歡", 0.34], ["迎", 0.66]] as const) { c.fillText(ch, X * x, Y * 0.42); c.strokeText(ch, X * x, Y * 0.42); }
    c.lineWidth = Y * 0.035; c.lineCap = "round"; c.beginPath(); c.arc(X / 2, Y * 0.62, Y * 0.22, 0.55, Math.PI - 0.55); c.stroke(); c.fillStyle = css("rose"); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(X / 2 + s * Y * 0.33, Y * 0.76, Y * 0.055, Y * 0.036, 0, 0, 7); c.fill(); }
  }, false, [0, 0.0155, 0], [-Math.PI / 2, 0, 0], 0.066);
  finish(g);
  return piece("door-mat", g, { footprint: [0, 0], height: 0.02, anchors: [] });
}
