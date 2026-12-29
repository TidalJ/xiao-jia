/* 休閒室 sale corner: only the Sihoo M57 椅子 is still for sale (the Sony 電視+移動支架 and
   LG 34吋顯示器 sold and were taken away; their builders below are no longer placed),
   with a small blank price tag on a string — no price shown — and the plain desk chair
   of the guest room (same base and castors).
   No CC0 models. The game keeps its own "待售" label sprites; the paper tag has no text.
   - the sale pieces: animate(k, t) lets the tag "mv-tag" sway a little with t (k is not used).
   - buildDeskChair: "mv-swivel" is everything above the gas lift. animate(k) turns it by 0.6 rad at k = 1;
     userData.parts.swivel(angle) sets any angle, for example toward the person who sits down. */
import * as THREE from "three";
import { cyl, mat, mergeStatic, piece, put, rbox, sph, type ColorName, type Piece } from "../shared/kit";
import { disc, lerp, rprofile, rrect, slab, sweep, tube, type P2, type P3 } from "./soft";
import { pad } from "./leisure";

const PI = Math.PI, TAU = PI * 2, UP = new THREE.Vector3(0, 1, 0), V = (p: P3) => new THREE.Vector3(...p);

/** Blank paper tag on a red string. The pivot is the knot at `at`; the tag hangs `len` below it. */
function priceTag(g: THREE.Group, at: P3, len = 0.09, yaw = 0, size = 1): THREE.Group {
  const o = new THREE.Group(); o.name = "mv-tag"; o.position.set(...at); o.rotation.y = yaw; o.scale.setScalar(size); g.add(o); len /= size;
  const w = 0.092, h = 0.13, c = 0.026, s = new THREE.Shape();
  s.moveTo(-w / 2, -h); s.lineTo(w / 2, -h); s.lineTo(w / 2, -c); s.lineTo(w / 2 - c, 0); s.lineTo(-w / 2 + c, 0); s.lineTo(-w / 2, -c); s.closePath();
  s.holes.push(new THREE.Path(new THREE.EllipseCurve(0, -0.022, 0.0085, 0.0085, 0, TAU, true).getPoints(8)));
  put(o, new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: false }), mat("cream", "satin"), { at: [0, -len, -0.0025], rot: [0, 0, 0.09] });
  put(o, new THREE.TorusGeometry(0.0125, 0.004, 4, 10), mat("rose"), { at: [0.002, -len - 0.022, 0], scale: [1, 1, 1.4], shadow: false });
  put(o, tube([[-0.004, 0.004, 0], [-0.011, -len * 0.55, 0.002], [0.002, -len - 0.016, 0.005], [0.013, -len * 0.5, -0.002], [0.004, 0.004, 0]], 0.0028, { seg: 10, radial: 3 }), mat("rose"), { shadow: false });
  put(o, sph(0.0065, 5, 4), mat("rose"), { shadow: false });
  mergeStatic(o); return o;
}
const sway = (tag: THREE.Group, ph: number) => (_k: number, t: number) => { tag.rotation.z = Math.sin(t * 1.25 + ph) * 0.07 + Math.sin(t * 0.53 + ph) * 0.03; };

/** Twin-wheel castor, floor at y = 0, stem up to 2.6 r. */
function castor(g: THREE.Object3D, x: number, z: number, r: number, yaw: number, wheel: THREE.Material, hood: THREE.Material) {
  const o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = yaw; g.add(o);
  for (const s of [-1, 1]) put(o, cyl(r, r, r * 0.55, 12), wheel, { at: [s * r * 0.42, r, 0], rot: [0, 0, PI / 2] });
  put(o, new THREE.CylinderGeometry(r * 1.14, r * 1.14, r * 0.5, 6, 1, false, 0, PI), hood, { at: [0, r, 0], rot: [0, 0, PI / 2] });
  put(o, cyl(r * 0.3, r * 0.3, r * 1.4, 6, true), hood, { at: [0, r * 2.3, 0] });
}

/** Two slanted light streaks inside a w x h glass, so that a dark screen reads as glass. x = start, list = widths. */
function sheen(w: number, h: number, x: number, widths: number[]): THREE.Shape[] {
  const k = 0.42 * h; let a = x * w; void w;
  return widths.map((d) => { const s = new THREE.Shape(); s.moveTo(a, -h / 2); s.lineTo(a + d, -h / 2); s.lineTo(a + d + k, h / 2); s.lineTo(a + k, h / 2); s.closePath(); a += d + 0.03; return s; });
}

/* ---------- TV on a rolling stand ---------- */
export function buildSaleTv(): Piece {
  const g = new THREE.Group(), body = mat("charcoal", "satin"), frame = mat("cream", "satin"), oak = mat("oak", "satin");
  const W = 1.15, H = 0.655, cy = 1.25 - H / 2, z = 0.03;
  put(g, slab(rrect(W, H, 0.022), 0.03, 0.008, 3), body, { at: [0, cy, z] });
  put(g, new THREE.ShapeGeometry(rrect(W - 0.026, H - 0.034, 0.012), 3), mat("screenOff", "gloss"), { at: [0, cy + 0.005, z + 0.0156], shadow: false });
  put(g, new THREE.ShapeGeometry(sheen(W - 0.026, H - 0.034, -0.3, [0.13, 0.05])), mat("ink", "satin"), { at: [0, cy + 0.005, z + 0.0162], shadow: false });
  put(g, rbox(0.74, 0.36, 0.045, 0.02, 1), body, { at: [0, cy - 0.06, z - 0.03] });
  // stand: two slim posts, a yoke behind the TV, a wide base with long feet
  const pz = -0.06;
  for (const s of [-1, 1]) {
    put(g, cyl(0.0155, 0.0155, 0.98, 12), frame, { at: [s * 0.085, 0.575, pz] });
    put(g, sph(0.0155, 10, 5), frame, { at: [s * 0.085, 1.065, pz] });
    put(g, sweep(rprofile(0.05, 0.034, 0.015, 2), [V([s * 0.37, 0.089, -0.27]), V([s * 0.37, 0.089, 0.27])], undefined, UP), frame);
    for (const e of [-1, 1]) { put(g, sph(0.025, 10, 6), frame, { at: [s * 0.37, 0.089, e * 0.27], scale: [1, 0.68, 0.8] }); castor(g, s * 0.37, e * 0.245, 0.029, s * e * 0.35, body, body); }
    put(g, rbox(0.03, 0.27, 0.014, 0.005, 1), body, { at: [s * 0.15, cy - 0.04, pz + 0.022] });
  }
  put(g, sweep(rprofile(0.06, 0.036, 0.015, 2), [V([-0.37, 0.089, pz]), V([0.37, 0.089, pz])], undefined, UP), frame);
  for (const y of [cy + 0.05, cy - 0.12]) put(g, rbox(0.36, 0.034, 0.016, 0.006, 1), body, { at: [0, y, pz + 0.012] });
  // oak shelf with a raised back edge, the remote waits on it
  put(g, slab(rrect(0.56, 0.27, 0.045), 0.022, 0.008, 3), oak, { at: [0, 0.36, pz + 0.075], rot: [-PI / 2, 0, 0] });
  put(g, rbox(0.24, 0.03, 0.05, 0.01, 1), frame, { at: [0, 0.337, pz] });
  put(g, rbox(0.036, 0.013, 0.125, 0.006, 1), body, { at: [0.13, 0.378, 0.03], rot: [0, 0.45, 0] });
  mergeStatic(g);
  const tag = priceTag(g, [0.44, 1.232, z + 0.024], 0.085);
  return piece("saleTv", g, { label: "電視+移動支架", footprint: [W, 0.6], height: 1.25, anchors: [{ name: "look", at: [0, 0, 0.75], facing: PI, pose: "stand", approach: [0, 0.75] }] }, sway(tag, 0));
}

/* ---------- 34 inch curved monitor on its box ---------- */
export function buildSaleMonitor(): Piece {
  const g = new THREE.Group(), card = mat("sand"), dark = mat("ink", "satin"), steel = mat("steel", "metal"), tape = mat("cream", "satin");
  const BW = 0.58, BH = 0.28, BD = 0.34, top = BH;
  // cardboard box: body, the long top flaps a hair open under the tape, hand holes, "this way up" arrows
  put(g, rbox(BW, BH - 0.006, BD, 0.012, 1), card, { at: [0, (BH - 0.006) / 2, 0] });
  for (const s of [-1, 1]) put(g, rbox(BW + 0.004, 0.007, BD / 2 - 0.004, 0.003, 1), card, { at: [0, BH - 0.0035, s * BD / 4], rot: [s * 0.012, 0, 0] });
  put(g, new THREE.BoxGeometry(BW + 0.007, 0.003, 0.055), tape, { at: [0, BH + 0.001, 0], shadow: false });
  for (const s of [-1, 1]) {
    put(g, new THREE.BoxGeometry(0.003, 0.075, 0.055), tape, { at: [s * (BW / 2 + 0.002), BH - 0.036, 0], shadow: false });
    put(g, new THREE.ShapeGeometry(rrect(0.095, 0.032, 0.016), 3), dark, { at: [s * (BW / 2 + 0.0008), BH * 0.5, 0], rot: [0, s * PI / 2, 0], shadow: false });
    const a = new THREE.Shape(); ([[-0.008, 0], [0.008, 0], [0.008, 0.034], [0.021, 0.034], [0, 0.06], [-0.021, 0.034], [-0.008, 0.034]] as P2[]).forEach(([x, y], i) => (i ? a.lineTo(x, y) : a.moveTo(x, y)));
    put(g, new THREE.ShapeGeometry(a), dark, { at: [0.2 + s * 0.026, 0.055, BD / 2 + 0.0008], shadow: false });
  }
  put(g, new THREE.PlaneGeometry(0.095, 0.006), dark, { at: [0.2, 0.044, BD / 2 + 0.0008], shadow: false });
  // crescent foot and neck
  const fa = [0, 0.012, 0.035, 0.07, ...Array.from({ length: 15 }, (_, i) => 0.12 + (0.76 * i) / 14), 0.93, 0.965, 0.988, 1];
  const foot = fa.map((u) => { const a = PI * lerp(0.3, 1.7, u); return new THREE.Vector3(Math.sin(a) * 0.15, top + 0.0115, 0.03 + Math.cos(a) * 0.15); });
  let fi = 0; put(g, sweep(rprofile(0.03, 0.017, 0.007, 2), foot, () => { const u = fa[fi++]!, d = Math.min(u, 1 - u) / 0.035; return [d >= 1 ? 1 : Math.max(0.12, Math.sqrt(1 - (1 - d) ** 2)), 1]; }, UP), steel);
  put(g, sweep(rprofile(0.055, 0.02, 0.009, 2), [V([0, top + 0.016, -0.117]), V([0, top + 0.06, -0.118]), V([0, top + 0.14, -0.106]), V([0, top + 0.21, -0.085])], undefined, new THREE.Vector3(0, 0, 1)), steel);
  // panel: one arc, sides come forward
  const R = 0.82, A = 0.36 / R, n = 14, mz = -0.035, my = top + 0.235, h = 0.32, arc = (r: number, a0: number) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(-a0, a0, i / n); return new THREE.Vector3(Math.sin(a) * r, 0, R - Math.cos(a) * r); });
  const m = new THREE.Group(); m.position.set(0, my, mz); m.rotation.x = -0.05; g.add(m);
  put(m, sweep(rprofile(0.024, h, 0.009, 2), arc(R + 0.012, A), undefined, UP), dark);
  put(m, sweep(rprofile(0.03, 0.17, 0.014, 2), arc(R + 0.032, A * 0.55), (u) => [Math.min(1, 0.4 + Math.min(u, 1 - u) * 6), 1], UP), dark);
  put(m, cyl(0.045, 0.05, 0.03, 18), steel, { at: [0, -0.02, -0.055], rot: [PI / 2, 0, 0] });
  const pts = arc(R - 0.0006, A * 0.975), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  pts.forEach((p, i) => { for (const s of [0, 1]) { pos.push(p.x, s ? h / 2 - 0.009 : -h / 2 + 0.018, p.z); nor.push(-p.x / R, 0, (R - p.z) / R); uv.push(i / n, s); } if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); });
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); sg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(idx);
  put(m, sg, mat("screenOff", "gloss"), { shadow: false });
  // sheen follows the curve: four narrow quads
  const sh = new THREE.ShapeGeometry(sheen(0.7, h - 0.027, -0.3, [0.075, 0.03])), sp = sh.attributes.position!, sn = sh.attributes.normal!;
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), q = Math.asin(x / R); sp.setXYZ(i, x, sp.getY(i) + 0.0045, R - Math.cos(q) * R + 0.0014); sn.setXYZ(i, -x / R, 0, Math.cos(q)); }
  put(m, sh, dark, { shadow: false });
  mergeStatic(g);
  const tag = priceTag(g, [0.3, my + h / 2 - 0.004, mz + 0.066], 0.06, -0.36, 0.82);
  return piece("saleMonitor", g, { label: "LG 34吋顯示器", footprint: [0.72, 0.4], height: 0.69, anchors: [{ name: "look", at: [0, 0, 0.62], facing: PI, pose: "stand", approach: [0, 0.62] }] }, sway(tag, 1.7));
}

/* ---------- chairs ---------- */
/** Five-star base with castors and the gas lift up to height `top`. */
function starBase(g: THREE.Object3D, arm: THREE.Material, wheel: THREE.Material, lift: THREE.Material, top: number, r = 0.27) {
  put(g, disc(0.042, 0.05, 0.014, 16, 0.036, 2), arm, { at: [0, 0.112, 0] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + PI / 5, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), P = (k: number, y: number) => d.clone().multiplyScalar(r * k).setY(y);
    put(g, sweep(rprofile(0.046, 0.034, 0.014, 1), [P(0.08, 0.114), P(0.4, 0.108), P(0.8, 0.09), P(0.99, 0.08), P(1.05, 0.078)], (u) => (u > 0.99 ? 0.35 : lerp(1, 0.66, u)), UP), arm);
    castor(g, d.x * r * 0.97, d.z * r * 0.97, 0.027, a + 0.9 + i * 0.5, wheel, wheel);
  }
  put(g, cyl(0.0235, 0.027, 0.11, 14), wheel, { at: [0, 0.18, 0] });
  put(g, cyl(0.014, 0.014, top - 0.2, 12), lift, { at: [0, (top + 0.2) / 2, 0] });
}
const cushionTh = (t0: number, t1: number, e = 5) => (rho: number): P2 => { const k = Math.sqrt(Math.max(0, 1 - Math.pow(rho, e))); return [t0 * k, t1 * k]; };

export function buildSaleChair(): Piece {
  const g = new THREE.Group(), dark = mat("charcoal", "satin"), steel = mat("steel", "metal"), cloth = mat("stone", "fabric");
  starBase(g, steel, dark, steel, 0.33);
  // tilt mechanism with its lever
  put(g, rbox(0.17, 0.045, 0.2, 0.018, 1), dark, { at: [0, 0.338, -0.01] });
  put(g, tube([[0.07, 0.335, 0.03], [0.16, 0.332, 0.03], [0.2, 0.33, 0.03]], 0.006, { seg: 3, radial: 5 }), dark); put(g, new THREE.BoxGeometry(0.045, 0.01, 0.022), dark, { at: [0.215, 0.33, 0.03] });
  // seat: waterfall front edge, lightly dished
  const seat = (u: number, v: number): P3 => { const f = Math.max(0, -v - 0.45) / 0.55; return [u * lerp(0.232, 0.215, (v + 1) / 2), 0.391 - 0.03 * f * f + 0.008 * u * u + 0.006 * Math.max(0, v) ** 2, 0.025 - v * 0.215]; };
  put(g, pad(seat, cushionTh(0.031, 0, 7), 36, [0.5, 0.82, 0.94, 0.985, 1], 3.6, [1]), cloth);
  put(g, pad(seat, cushionTh(0, 0.034, 5), 36, [0.6, 0.9, 1], 3.6, [-1]), dark);
  // back: curved frame, a net of thin ribs, separate lumbar pad
  const cyB = 0.735, hB = 0.172, half = (v: number) => 0.205 + 0.018 * v - 0.012 * v * v;
  const back = (u: number, v: number): P3 => [u * half(v), cyB + v * hB, -0.232 - 0.042 * v - 0.016 * v * v + 0.052 * u * u];
  const e = 4.2, rim = (a: number): P2 => { const c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.abs(c) ** e + Math.abs(s) ** e, -1 / e); return [c * k, s * k]; };
  put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => V(back(...rim((i / 40) * TAU)))), true), 48, 0.0125, 5, true), dark);
  put(g, ribs(back, 18, e), dark);
  const lum = (u: number, v: number): P3 => [u * 0.165, 0.52 + v * 0.046, -0.214 - 0.012 * v * v + 0.05 * u * u + 0.012 * (1 - v * v)];
  put(g, pad(lum, cushionTh(0.017, 0.012, 6), 24, [0.55, 0.9, 1], 4.5), cloth);
  // spine, with a brace to both sides of the frame
  put(g, sweep(rprofile(0.05, 0.022, 0.009, 1), [[0, 0.335, -0.08], [0, 0.338, -0.2], [0, 0.365, -0.268], [0, 0.45, -0.283], [0, 0.6, -0.276], [0, 0.78, -0.292], [0, 0.93, -0.318], [0, 0.985, -0.322]].map((p) => V(p as P3)), (u) => [lerp(1.15, 0.6, u), 1]), dark);
  for (const s of [-1, 1]) put(g, sweep(rprofile(0.026, 0.016, 0.006, 1), [[s * 0.012, 0.6, -0.28], [s * 0.09, 0.665, -0.27], [s * 0.165, 0.7, -0.212], [s * 0.196, 0.712, -0.186]].map((p) => V(p as P3)), undefined, UP), dark);
  put(g, new THREE.BoxGeometry(0.08, 0.03, 0.03), dark, { at: [0, 0.52, -0.25] });
  // head rest
  const head = (u: number, v: number): P3 => [u * (0.128 - 0.012 * v), 0.99 + v * 0.052, -0.288 - 0.018 * v + 0.04 * u * u];
  put(g, pad(head, cushionTh(0.019, 0.014, 5), 24, [0.55, 0.9, 1], 3.4), cloth);
  // 3D armrests: bracket, sleeve, post, soft pad turned slightly in
  for (const s of [-1, 1]) {
    put(g, sweep(rprofile(0.05, 0.02, 0.008, 1), [[s * 0.06, 0.345, -0.03], [s * 0.21, 0.345, -0.03], [s * 0.262, 0.362, -0.03], [s * 0.276, 0.41, -0.03], [s * 0.277, 0.5, -0.03]].map((p) => V(p as P3))), dark);
    put(g, new THREE.BoxGeometry(0.018, 0.1, 0.036), steel, { at: [s * 0.277, 0.535, -0.03] });
    put(g, slab(rrect(0.074, 0.21, 0.034), 0.026, 0.01, 1, 2), dark, { at: [s * 0.27, 0.592, 0.0], rot: [-PI / 2, 0, s * 0.12] });
  }
  mergeStatic(g);
  const tag = priceTag(g, [0.281, 0.578, 0.082], 0.06, 0.35, 0.8);
  return piece("saleChair", g, { label: "Sihoo M57 椅子", footprint: [0.64, 0.62], height: 1.05, anchors: [{ name: "look", at: [0, 0, 0.72], facing: PI, pose: "stand", approach: [0, 0.72] }] }, sway(tag, 3.1));
}
/** Thin curved ribs across a surface f(u, v) inside a squircle: reads as office-chair mesh. Two-sided. */
function ribs(f: (u: number, v: number) => P3, n: number, e: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], seg = 6, fill = 0.54;
  const strip = (a: (s: number) => P2, b: (s: number) => P2) => {
    for (let i = 0; i < seg; i++) {
      const q = [a(i / seg), a((i + 1) / seg), b(i / seg), b((i + 1) / seg)].map((p) => ({ p: V(f(...p)), n: V(f(p[0] + 1e-3, p[1])).sub(V(f(p[0] - 1e-3, p[1]))).cross(V(f(p[0], p[1] + 1e-3)).sub(V(f(p[0], p[1] - 1e-3)))).normalize() }));
      for (const [s, order] of [[1, [0, 1, 2, 2, 1, 3]], [-1, [0, 2, 1, 2, 3, 1]]] as const) for (const j of order) { const o = q[j]!; pos.push(o.p.x, o.p.y, o.p.z); nor.push(o.n.x * s, o.n.y * s, o.n.z * s); uv.push(i / seg, 0); }
    }
  };
  for (let r = 0; r < n; r++) { const v0 = -1 + (2 * (r + 0.5 - fill / 2)) / n, v1 = v0 + (2 * fill) / n, w = (v: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v), e)), 1 / e); strip((s) => [lerp(-1, 1, s) * w(v0), v0], (s) => [lerp(-1, 1, s) * w(v1), v1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); return g;
}

/** Guest room desk chair: upholstered shell on an oak star base. */
export function buildDeskChair(color: ColorName = "sage"): Piece {
  const g = new THREE.Group(), cloth = mat(color, "fabric"), shell = mat("cream", "satin"), oak = mat("oak", "satin"), dark = mat("charcoal", "satin"), steel = mat("steel", "metal");
  starBase(g, oak, dark, steel, 0.33, 0.25);
  const top = new THREE.Group(); top.name = "mv-swivel"; g.add(top);
  put(top, disc(0.075, 0.03, 0.01, 18, 0.09, 2), dark, { at: [0, 0.342, 0] });
  // one surface runs from the front lip over the seat up to the back; the sides wrap round
  const line = new THREE.CatmullRomCurve3([[0, 0.372, 0.245], [0, 0.392, 0.17], [0, 0.384, 0.02], [0, 0.386, -0.09], [0, 0.44, -0.185], [0, 0.56, -0.225], [0, 0.7, -0.25], [0, 0.835, -0.285]].map((p) => V(p as P3)));
  const f = (u: number, v: number): P3 => {
    const s = (v + 1) / 2, p = line.getPoint(Math.min(1, Math.max(0, s))), q = line.getTangent(Math.min(0.999, Math.max(0.001, s))), n = new THREE.Vector3(0, q.z, -q.y).multiplyScalar(-1); // n points to the sitter
    const wrap = 0.09 * Math.exp(-(((s - 0.58) / 0.24) ** 2)) + 0.012, w = 0.232 + 0.03 * Math.exp(-(((s - 0.55) / 0.22) ** 2)) - 0.045 * Math.max(0, (s - 0.6) / 0.4) ** 1.5;
    const k = Math.pow(Math.abs(u), 2.6) * wrap; return [u * w, p.y + n.y * k, p.z + n.z * k];
  };
  const E = 3.2, side = 60;
  put(top, pad(f, (rho) => [0, 0.026 * Math.sqrt(Math.max(0, 1 - rho ** 7))], side, [0.35, 0.65, 0.88, 0.975, 1], E, [-1]), shell);
  put(top, pad(f, (rho) => [0.03 * Math.sqrt(Math.max(0, 1 - rho ** 7)), 0], side, [0.3, 0.55, 0.75, 0.9, 0.98, 1], E, [1]), cloth);
  // piping hides the seam between shell and cloth
  const rim = Array.from({ length: side }, (_, i) => { const a = (i / side) * TAU, c = Math.cos(a), d = Math.sin(a), k = Math.pow(Math.abs(c) ** E + Math.abs(d) ** E, -1 / E); return V(f(c * k, d * k)); });
  put(top, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), side, 0.0075, 5, true), shell);
  // four tufting buttons
  for (const [u, v] of [[-0.3, 0.42], [0.3, 0.42], [-0.3, 0.66], [0.3, 0.66]] as P2[]) { const [x, y, z] = f(u, v); put(top, sph(0.0105, 8, 5), shell, { at: [x, y + 0.004, z + 0.028], scale: [1, 1, 0.55], shadow: false }); }
  mergeStatic(top); mergeStatic(g);
  const p = piece("deskChair", g, { footprint: [0.56, 0.56], height: 0.85, anchors: [{ name: "sit", at: [0, 0.418, 0.08], facing: 0, pose: "sit", approach: [0.62, 0.1] }] }, (k) => { top.rotation.y = k * 0.6; });
  (g.userData as Record<string, unknown>).parts = { swivel: (a: number) => { top.rotation.y = a; } };
  return p;
}
