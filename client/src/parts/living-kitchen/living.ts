/* 客廳: everything in the living room except the sofa. Fronts face +Z, origin at the floor centre. */
import * as THREE from "three";
import { mat, put, rbox, cyl, sph, caps, torus, lathe, piece, SIZE, type ColorName, type Piece } from "./lite";
import { mergeStatic } from "./bake";
import { cushion, leg, piping, profile, screenPlane, slab, smooth, tube, ease } from "./soft";
import { steam } from "./fx";

type P3 = [number, number, number];
const TAU = Math.PI * 2;
const store = new Map<string, THREE.BufferGeometry>();
const once = (k: string, make: () => THREE.BufferGeometry) => {
  let g = store.get(k);
  if (!g) store.set(k, (g = make()));
  return g;
};

/* ------------------------------ shape helpers ------------------------------ */

/** Surface from a function of u, v in 0..1. flip turns the faces round. */
function surf(key: string, f: (u: number, v: number) => P3, nu: number, nv: number, flip = false) {
  return once(`sf${key}|${[nu, nv, flip]}`, () => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...f(i / nu, j / nv)); uv.push(i / nu, j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return smooth(g);
  });
}
/** Small bevelled box, 44 triangles, shaded as if rounded. For books, boxes, pages. */
function bev(w: number, h: number, d: number, b = 0.008) {
  return once(`bv${[w, h, d, b]}`, () => {
    const H = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [], idx: number[] = [];
    const id = (sx: number, sy: number, sz: number, ax: number) => (((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3) + ax;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (let ax = 0; ax < 3; ax++) {
      const s = [sx, sy, sz];
      for (let k = 0; k < 3; k++) { pos.push(s[k]! * (H[k]! - (k === ax ? 0 : b))); nor.push(k === ax ? s[k]! : 0); }
    }
    const V = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const tri = (a: number, c: number, e: number) => {
      const A = V(a), n = V(c).sub(A).cross(V(e).sub(A)), mid = A.add(V(c)).add(V(e));
      if (n.dot(mid) < 0) idx.push(a, e, c); else idx.push(a, c, e);
    };
    const quad = (a: number, c: number, e: number, f: number) => { tri(a, c, e); tri(c, f, e); };
    for (const s of [-1, 1]) {
      quad(id(s, -1, -1, 0), id(s, 1, -1, 0), id(s, -1, 1, 0), id(s, 1, 1, 0));
      quad(id(-1, s, -1, 1), id(1, s, -1, 1), id(-1, s, 1, 1), id(1, s, 1, 1));
      quad(id(-1, -1, s, 2), id(1, -1, s, 2), id(-1, 1, s, 2), id(1, 1, s, 2));
      for (const q of [-1, 1]) {
        quad(id(s, q, -1, 0), id(s, q, 1, 0), id(s, q, -1, 1), id(s, q, 1, 1));
        quad(id(s, -1, q, 0), id(s, 1, q, 0), id(s, -1, q, 2), id(s, 1, q, 2));
        quad(id(-1, s, q, 1), id(1, s, q, 1), id(-1, s, q, 2), id(1, s, q, 2));
        for (const r of [-1, 1]) tri(id(s, q, r, 0), id(s, q, r, 1), id(s, q, r, 2));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.setIndex(idx);
    return g;
  });
}
const roundRect = (s: THREE.Shape | THREE.Path, w: number, h: number, r: number) => {
  const a = w / 2, b = h / 2;
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0, false); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2, false);
  s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5, false);
};
/** Open frame (rounded outside and inside), standing in XY, `depth` along Z, centred. */
const frame = (w: number, h: number, t: number, depth: number, r = 0.06, bevel = 0.01, ri = Math.max(r - t, 0.012), cs = 2) =>
  profile(`fr${[w, h, t, r, ri]}`, (s) => { roundRect(s, w, h, r); const p = new THREE.Path(); roundRect(p, w - 2 * t, h - 2 * t, ri); s.holes.push(p); }, depth, bevel, cs);
/** Plain box for parts whose edges never show. */
const bx = (w: number, h: number, d: number) => once(`bx${[w, h, d]}`, () => new THREE.BoxGeometry(w, h, d));
/** Reeded front: n soft half-round ribs side by side, standing in XY and facing +Z. */
const reeds = (w: number, h: number, n: number, r = 0.012) =>
  once(`rd${[w, h, n, r]}`, () => {
    const c = 5, g = new THREE.PlaneGeometry(w, h, n * c, 1), p = g.attributes.position as THREE.BufferAttribute, q = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) / w + 0.5) * n, f = u - Math.floor(u + 1e-6), a = Math.min(Math.max(f, 0), 1) * Math.PI;
      p.setZ(i, r * Math.sin(a)); q.setXYZ(i, -Math.cos(a) * 0.8, 0, 0.35 + Math.sin(a) * 0.65);
    }
    return g;
  });
/** Drum with soft vertical flutes, base at y = 0. */
const flutes = (rb: number, rt: number, h: number, n: number, deep = 0.012) =>
  surf(`fl${[rb, rt, h, n, deep]}`, (u, v) => {
    const a = u * TAU, r = rb + (rt - rb) * v - deep * (1 - Math.abs(Math.sin(a * n * 0.5)));
    return [Math.sin(a) * r, v * h, Math.cos(a) * r];
  }, n * 4, 1);

const leafMats = new Map<ColorName, THREE.MeshStandardMaterial>();
/** Leaves are single sheets, so their material shows both sides. */
function leafMat(c: ColorName) {
  let m = leafMats.get(c);
  if (!m) { m = mat(c, "satin").clone(); m.side = THREE.DoubleSide; m.name = `leaf-${c}`; leafMats.set(c, m); }
  return m;
}
/** A leaf growing along +Z from its stalk, top up: folded on the midrib and arching down. */
function leaf(len: number, wid: number, o: { shape?: "round" | "point" | "split"; fold?: number; bend?: number; rows?: number } = {}) {
  const { shape = "round", fold = 0.3, bend = 0.7, rows = shape === "split" ? 25 : 7 } = o;
  return once(`lf${[len, wid, shape, fold, bend, rows]}`, () => {
    const pos: number[] = [], idx: number[] = [], uv: number[] = [], cols = [-1, -0.55, 0, 0.55, 1];
    const width = (t: number) => {
      if (shape === "point") return Math.sin(Math.PI * Math.pow(t, 0.72)) ** 0.85;
      if (shape === "round") return Math.sin(Math.PI * Math.pow(Math.min(t * 0.985 + 0.015, 1), 0.85)) ** 0.62;
      return Math.sin(Math.PI * Math.pow(Math.min(t * 0.96 + 0.035, 1), 0.6)) ** 0.62;
    };
    for (let i = 0; i <= rows; i++) {
      const t = i / rows, w0 = width(t) * wid * 0.5, notch = shape === "split" && i > 4 && i < rows - 3 ? [0.98, 0.3, 0.98, 1.05, 1.05][i % 5]! : 1;
      const back = shape === "split" ? -0.13 * len * Math.max(0, 1 - t * 4) : 0; // heart lobes behind the stalk
      for (const c of cols) {
        const w = w0 * c * (Math.abs(c) > 0.9 ? notch : Math.abs(c) > 0.5 ? (notch + 1) / 2 : 1), sweep = shape === "split" ? Math.abs(c) * w0 * 0.22 : 0;
        const s = t * len + (Math.abs(c) > 0.1 ? back * Math.abs(c) + sweep : 0), a = (s / len) * bend;
        const y = -((1 - Math.cos(a)) / bend) * len + Math.abs(w) * fold - (w * w * fold * 1.5) / wid;
        pos.push(w, y, (Math.sin(a) / bend) * len); uv.push(c * 0.5 + 0.5, t);
      }
    }
    const n = cols.length;
    for (let i = 0; i < rows; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  });
}
/** Lamp shade that glows by itself; every lamp gets its own material. */
function glowMat(color: ColorName = "cream") {
  const m = mat(color, "matte").clone(); m.name = `lamp-${color}`; m.emissive = new THREE.Color("#ffc27a"); m.emissiveIntensity = 0; m.side = THREE.DoubleSide;
  return m;
}

/* ------------------------------ small things reused ------------------------------ */

const potProfile = (r: number, h: number): [number, number][] => [[0, 0], [r * 0.7, 0], [r * 0.78, h * 0.03], [r * 0.93, h * 0.6], [r * 0.98, h * 0.86], [r * 1.04, h * 0.9], [r * 1.06, h * 0.97], [r * 1.02, h], [r * 0.93, h * 0.985], [r * 0.9, h * 0.88], [0, h * 0.88]];
function pot(g: THREE.Object3D, r: number, h: number, c: ColorName, at: P3, saucer = true) {
  const y = at[1] + (saucer ? 0.014 : 0);
  if (saucer) put(g, lathe([[0, 0], [r * 0.95, 0], [r * 1.08, 0.016], [r * 1.04, 0.022], [r * 0.9, 0.012], [0, 0.012]], 20), mat(c, "satin"), { at });
  put(g, lathe(potProfile(r, h), 20), mat(c, "satin"), { at: [at[0], y, at[2]] });
  put(g, lathe([[0, 0.012], [r * 0.5, 0.01], [r * 0.93, 0]].reverse() as [number, number][], 16), mat("soil"), { at: [at[0], y + h * 0.885, at[2]], shadow: false });
  return y + h * 0.89;
}
/** Rosette succulent for shelves and tables. */
function succulent(g: THREE.Object3D, at: P3, k = 1, c: ColorName = "cream") {
  const y = pot(g, 0.062 * k, 0.085 * k, c, at, false);
  const rings: [number, number, number, number][] = [[7, 0.056, 0.42, 0.98], [6, 0.044, 0.78, 0.86], [4, 0.03, 1.15, 0.7]];
  rings.forEach(([n, len, up, s], j) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + j * 0.5, h = new THREE.Group();
      h.position.set(at[0], y + 0.006 * k + j * 0.007 * k, at[2]); h.rotation.set(0, a, 0); g.add(h);
      put(h, sph(1, 7, 5), mat("leaf", "satin"), { at: [0, Math.sin(up) * len * 0.62 * k, Math.cos(up) * len * 0.62 * k], rot: [-up, 0, 0], scale: [0.019 * k * s, 0.0085 * k, len * 0.6 * k] });
    }
  });
}
/** Row of standing books from x0 to x1; returns nothing, spines face +Z. */
function books(g: THREE.Object3D, x0: number, y: number, z: number, list: [w: number, h: number, c: ColorName, lean?: number][], d = 0.17) {
  let x = x0;
  for (const [w, h, c, lean = 0] of list) {
    const b = new THREE.Group(); b.position.set(x + (lean > 0 ? 0 : w), y, z); b.rotation.z = -lean; g.add(b);
    const cx = lean > 0 ? w / 2 : -w / 2;
    put(b, bev(w, h, d, 0.007), mat(c, "satin"), { at: [cx, h / 2, 0] });
    put(b, bx(w * 0.66, 0.01, d - 0.012), mat("cream", "satin"), { at: [cx, h - 0.0044, -0.003], shadow: false });
    put(b, bx(w + 0.0025, 0.014, 0.02), mat(c === "cream" ? "terracotta" : "cream", "satin"), { at: [cx, h * 0.76, d / 2 - 0.0085], shadow: false });
    x += w * Math.cos(lean) + Math.abs(Math.sin(lean)) * h + 0.004;
  }
}
/** A lying book. */
function flatBook(g: THREE.Object3D, w: number, t: number, d: number, c: ColorName, at: P3, ry = 0) {
  const b = new THREE.Group(); b.position.set(...at); b.rotation.y = ry; g.add(b);
  put(b, bev(w, 0.009, d, 0.004), mat(c, "satin"), { at: [0, 0.0045, 0] }); put(b, bev(w, 0.009, d, 0.004), mat(c, "satin"), { at: [0, t - 0.0045, 0] });
  put(b, bev(0.01, t, d, 0.004), mat(c, "satin"), { at: [-w / 2 + 0.005, t / 2, 0] }); put(b, bx(w - 0.018, t - 0.014, d - 0.016), mat("cream", "satin"), { at: [0, t / 2, 0], shadow: false });
}
/** Cup with handle and drink. */
function cup(g: THREE.Object3D, at: P3, c: ColorName, ry = 0, drink: ColorName = "honey") {
  const q = new THREE.Group(); q.position.set(...at); q.rotation.y = ry; g.add(q);
  put(q, lathe([[0, 0], [0.026, 0], [0.034, 0.006], [0.041, 0.032], [0.042, 0.062], [0.0395, 0.066], [0.037, 0.062], [0.036, 0.05], [0, 0.05]], 18), mat(c, "satin"));
  put(q, cyl(0.0362, 0.0362, 0.002, 16), mat(drink, "satin"), { at: [0, 0.0515, 0], shadow: false });
  put(q, torus(0.018, 0.0055, 6, 12, Math.PI * 1.1), mat(c, "satin"), { at: [0.0395, 0.034, 0], rot: [0, 0, -Math.PI * 0.55] });
}

/* ------------------------------ 客廳電視 ------------------------------ */

/** 客廳電視: low media cabinet 1.9 x 0.42 x 0.42 with a 1.5 wide TV on it. userData.screens.tv is the picture plane (1.44 x 0.81, UV 0..1). */
export function buildTvStand(o: { /** false = the same low cabinet as a sideboard */ tv?: boolean } = {}): Piece {
  const withTv = o.tv ?? true;
  const g = new THREE.Group(), oak = mat("oak", "satin"), honey = mat("honey", "satin"), dark = mat("charcoal", "satin"), cream = mat("cream", "satin"), led = mat("glowWarm", "glow").clone();
  led.name = "tv-led"; led.emissiveIntensity = 0.15;
  const W = 1.9, D = 0.42, lg = 0.12, H = 0.42, bh = H - lg, cy = lg + bh / 2, t = 0.036;
  put(g, frame(W, bh, t, D, 0.085, 0.012, 0.05, 4), oak, { at: [0, cy, 0] });
  put(g, rbox(W - 0.06, bh - 0.05, 0.02, 0.008, 1), honey, { at: [0, cy, -D / 2 + 0.03] });
  const bay = 0.52, dw = (W - 2 * t - bay - 0.06) / 2, ih = bh - 2 * t;
  for (const s of [-1, 1]) put(g, rbox(0.03, ih + 0.01, D - 0.075, 0.01, 1), oak, { at: [s * (bay / 2 + 0.015), cy, 0.008] });
  // legs, splayed
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, leg(lg + 0.015, 0.032, 0.019), honey, { at: [sx * (W / 2 - 0.2), lg + 0.012, sz * (D / 2 - 0.085)], rot: [-sz * 0.12, 0, sx * 0.16] });
  // open bay: game box, pad, two books
  put(g, bev(0.27, 0.052, 0.2, 0.014), dark, { at: [-0.075, lg + t + 0.03, 0.02] });
  put(g, bev(0.2, 0.005, 0.004, 0.001), led, { at: [-0.075, lg + t + 0.03, 0.122], shadow: false });
  put(g, cushion(0.115, 0.026, 0.062, 0.013, 0.004, 2), cream, { at: [-0.075, lg + t + 0.07, 0.05], rot: [0, 0.25, 0] });
  for (const s of [-1, 1]) put(g, caps(0.014, 0.03, 3, 8), cream, { at: [-0.075 + s * 0.05, lg + t + 0.066, 0.076 - s * 0.012], rot: [Math.PI / 2 - 0.15, 0, -s * 0.35 - 0.25] });
  books(g, 0.1, lg + t, 0.0, [[0.036, 0.18, "terracotta"], [0.028, 0.165, "cream"], [0.034, 0.185, "terracotta", 0.17]], 0.15);
  // things kept behind the doors
  for (const s of [-1, 1]) { put(g, bev(0.3, 0.11, 0.22, 0.02), cream, { at: [s * (bay / 2 + 0.24), lg + t + 0.055, -0.03] }); put(g, bev(0.13, 0.15, 0.2, 0.012), honey, { at: [s * (bay / 2 + 0.48), lg + t + 0.075, -0.03] }); }
  // reeded doors on hinges at the outer ends
  const doors: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const h = new THREE.Group(); h.name = `mv-door-${s < 0 ? "left" : "right"}`; h.position.set(s * (bay / 2 + 0.03 + dw - 0.004), cy, D / 2 - 0.03);
    const p = new THREE.Group(); p.position.x = -s * (dw / 2 - 0.006); h.add(p);
    put(p, rbox(dw - 0.012, ih - 0.012, 0.018, 0.008, 1), oak, { at: [0, 0, -0.003] });
    put(p, reeds(dw - 0.036, ih - 0.034, 17, 0.013), oak, { at: [0, 0, 0.0055] });
    put(p, frame(dw - 0.012, ih - 0.012, 0.014, 0.02, 0.02, 0.004), oak, { at: [0, 0, 0.013] });
    put(p, sph(0.015, 12, 8), honey, { at: [-s * (dw / 2 - 0.045), 0.0, 0.034] });
    mergeStatic(h); g.add(h); doors.push(h);
  }
  // television
  const tw = 1.5, th = 0.875, ty = H + 0.075 + th / 2, tz = -0.03;
  if (withTv) {
  put(g, slab(0.52, 0.22, 0.016, 0.1, 0.006, 4), dark, { at: [0, H + 0.016, tz - 0.005] });
  put(g, rbox(0.2, 0.09, 0.03, 0.012, 1), dark, { at: [0, H + 0.055, tz - 0.03] });
  put(g, rbox(tw, th, 0.022, 0.011, 2), dark, { at: [0, ty, tz - 0.006] });
  put(g, cushion(tw * 0.62, th * 0.5, 0.04, 0.02, 0.012, 1), dark, { at: [0, ty - 0.1, tz - 0.03] });
  put(g, frame(tw, th, 0.028, 0.02, 0.026, 0.005, 0.01), dark, { at: [0, ty, tz + 0.01] });
  put(g, bev(0.034, 0.006, 0.004, 0.001), led, { at: [0, ty - th / 2 + 0.014, tz + 0.021], shadow: false });
  // speaker
  put(g, cushion(0.12, 0.2, 0.12, 0.04, 0.004, 2), cream, { at: [0.855, H + 0.1, 0.05] });
  put(g, torus(0.036, 0.0045, 6, 20), honey, { at: [0.855, H + 0.065, 0.1125] }); put(g, sph(0.033, 14, 8), dark, { at: [0.855, H + 0.065, 0.106], scale: [1, 1, 0.3] });
  put(g, sph(0.017, 12, 6), dark, { at: [0.855, H + 0.145, 0.11], scale: [1, 1, 0.3] });
  }
  mergeStatic(g);
  const screen = screenPlane(tw - 0.054, th - 0.054, "tv-screen"); screen.position.set(0, ty, tz + 0.0125); if (withTv) g.add(screen);
  const door = (k: number) => doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * ease(k) * 1.75; });
  const p = piece(withTv ? "tv-stand" : "sideboard", g, {
    label: withTv ? "客廳電視" : undefined, footprint: [W, D], height: withTv ? ty + th / 2 : H,
    anchors: [{ name: "use", at: [0, 0, D / 2 + 0.42], facing: Math.PI, pose: "stand", approach: [0, D / 2 + 0.42] }],
  }, (k) => { led.emissiveIntensity = 0.15 + k * 1.6; });
  p.userData.screens = { tv: screen }; p.userData.acts = { 客廳電視: p.userData.animate, 電視櫃門: door };
  return p;
}

/* ------------------------------ 茶几 ------------------------------ */

function gypsophila(g: THREE.Object3D, at: P3) {
  // vase: small neck, round belly
  put(g, lathe([[0, 0], [0.048, 0], [0.056, 0.006], [0.074, 0.05], [0.07, 0.1], [0.045, 0.145], [0.034, 0.17], [0.036, 0.192], [0.043, 0.2], [0.037, 0.2], [0.03, 0.185], [0, 0.18]], 24), mat("sage", "satin"), { at });
  const bud = once("bud", () => smooth(new THREE.IcosahedronGeometry(1, 0))), stem = mat("leaf", "satin"), white = mat("porcelain", "satin");
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, q = Math.sqrt((i + 0.4) / n), out = q * 0.17, top = 0.44 - q * q * 0.13 + (i % 3) * 0.018;
    const ex = at[0] + Math.cos(a) * out, ez = at[2] + Math.sin(a) * out, mx = at[0] + Math.cos(a) * out * 0.35, mz = at[2] + Math.sin(a) * out * 0.35;
    put(g, tube([[at[0] + Math.cos(a) * 0.012, at[1] + 0.17, at[2] + Math.sin(a) * 0.012], [mx, at[1] + 0.27, mz], [ex, at[1] + top, ez]], 0.0024, 4, 3), stem, { shadow: false });
    for (let j = 0; j < 7; j++) {
      const b = j * 2.4 + i, r = 0.022 + 0.04 * Math.sqrt(j / 7), h = at[1] + top + 0.03 - j * 0.0075 + Math.sin(i * 3 + j * 5) * 0.012, x = ex + Math.cos(b) * r, z = ez + Math.sin(b) * r;
      if (j % 2 === 0) put(g, tube([[ex - Math.cos(a) * 0.012, at[1] + top - 0.045, ez - Math.sin(a) * 0.012], [(ex + x) / 2, h - 0.028, (ez + z) / 2], [x, h, z]], 0.0016, 2, 3), stem, { shadow: false });
      put(g, bud, white, { at: [x, h, z], rot: [i, j, 0], scale: 0.0125 + ((i + j * 2) % 3) * 0.003 });
    }
  }
}
/** Round coffee table, 1.1 across and 0.34 high, on a fluted drum; 滿天星 vase, tray with two cups, book. */
export function buildCoffeeTable(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), honey = mat("honey", "satin"), R = 0.55, H = 0.34;
  put(g, lathe([[0, 0], [R - 0.05, 0], [R - 0.016, 0.01], [R, 0.032], [R - 0.004, 0.052], [R - 0.02, 0.064], [R - 0.045, 0.067], [0, 0.067]], 56), oak, { at: [0, H - 0.067, 0] });
  put(g, flutes(0.395, 0.41, H - 0.067 - 0.03, 38, 0.016), honey, { at: [0, 0.03, 0] });
  put(g, lathe([[0, 0], [0.39, 0], [0.408, 0.012], [0.402, 0.034], [0, 0.034]], 44), honey);
  gypsophila(g, [-0.17, H, -0.16]);
  // tray
  const tx = 0.17, tz = 0.12, tr = new THREE.Group(); tr.position.set(tx, H, tz); tr.rotation.y = 0.35; g.add(tr);
  put(tr, slab(0.36, 0.22, 0.012, 0.1, 0.004, 4), honey, { at: [0, 0.012, 0], shadow: false });
  put(tr, piping(0.352, 0.212, 0.096, 0.009, 6), honey, { at: [0, 0.018, 0] });
  cup(tr, [-0.075, 0.0125, 0.012], "cream", 2.5); cup(tr, [0.075, 0.0125, -0.015], "blush", 0.4);
  flatBook(g, 0.2, 0.026, 0.145, "terracotta", [-0.2, H, 0.24], -0.35); flatBook(g, 0.175, 0.022, 0.13, "sage", [-0.195, H + 0.026, 0.235], -0.12);
  mergeStatic(g);
  return piece("coffee-table", g, { footprint: [R * 2, R * 2], height: 0.83, anchors: [] });
}

/* ------------------------------ rugs ------------------------------ */

const flatRing = (ro: number, ri: number, h: number) => lathe([[ri, 0], [ri + 0.004, h], [ro - 0.004, h], [ro, 0]].reverse() as [number, number][], 64);
/** Round rug with a sage ring. r = radius. */
export function buildRugRound(r = 1.3, ring: ColorName = "sage"): Piece {
  const g = new THREE.Group(), h = 0.024;
  put(g, lathe([[0, 0], [r - 0.006, 0], [r, h * 0.45], [r - 0.006, h * 0.85], [r - 0.02, h], [0, h]], 72), mat("cream", "fabric"), { shadow: false });
  put(g, flatRing(r * 0.9, r * 0.835, 0.005), mat(ring, "fabric"), { at: [0, h - 0.001, 0], shadow: false });
  put(g, flatRing(r * 0.8, r * 0.785, 0.004), mat(ring, "fabric"), { at: [0, h - 0.001, 0], shadow: false });
  mergeStatic(g);
  return piece("rug-round", g, { footprint: [0, 0], height: h, anchors: [] });
}
/** Rectangular rug with a border and tassels on the short ends. */
export function buildRugRect(w = 2.6, d = 1.8, border: ColorName = "blush"): Piece {
  const g = new THREE.Group(), h = 0.024, cr = mat("cream", "fabric");
  put(g, slab(w, d, h, 0.09, 0.01, 4), cr, { at: [0, h, 0], shadow: false });
  put(g, frame(w - 0.2, d - 0.2, 0.06, 0.01, 0.07, 0.003, 0.03), mat(border, "fabric"), { at: [0, h - 0.001, 0], rot: [-Math.PI / 2, 0, 0], shadow: false });
  put(g, frame(w - 0.37, d - 0.37, 0.014, 0.008, 0.03, 0.002, 0.018), mat(border, "fabric"), { at: [0, h - 0.0005, 0], rot: [-Math.PI / 2, 0, 0], shadow: false });
  const n = Math.max(6, Math.round(d / 0.13));
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const z = (i / (n - 1) - 0.5) * (d - 0.2);
    put(g, bev(0.02, 0.018, 0.02, 0.006), mat(border, "fabric"), { at: [s * (w / 2 + 0.006), 0.012, z], shadow: false });
    put(g, cyl(0.007, 0.019, 0.062, 6), cr, { at: [s * (w / 2 + 0.043), 0.0115, z], rot: [0, 0, s * (Math.PI / 2)], scale: [0.62, 1, 1], shadow: false });
  }
  mergeStatic(g);
  return piece("rug-rect", g, { footprint: [0, 0], height: h, anchors: [] });
}

/* ------------------------------ plants ------------------------------ */

/** One stalk with a leaf at its end. a = direction, up = stalk height, out = reach, tip = how far the leaf hangs. */
function stalk(g: THREE.Object3D, base: P3, a: number, up: number, out: number, leafG: THREE.BufferGeometry, tip: number, m: ColorName, r = 0.0075, roll = 0) {
  const x = base[0] + Math.sin(a) * out, z = base[2] + Math.cos(a) * out, y = base[1] + up;
  put(g, tube([[base[0] + Math.sin(a) * 0.02, base[1] - 0.01, base[2] + Math.cos(a) * 0.02], [base[0] + Math.sin(a) * out * 0.42, base[1] + up * 0.62, base[2] + Math.cos(a) * out * 0.42], [x, y, z]], r, 5, 5), leafMat("leaf"));
  const q = new THREE.Group(); q.position.set(x, y, z); q.rotation.set(0, a, 0); g.add(q);
  const w = new THREE.Group(); w.rotation.set(tip, 0, roll); q.add(w);
  put(w, leafG, leafMat(m));
}
/** Monstera, 1.27 high, in a cream pot on a wooden stand. */
export function buildPlantTall(): Piece {
  const g = new THREE.Group(), honey = mat("honey", "satin");
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; put(g, leg(0.25, 0.017, 0.013, 8), honey, { at: [Math.cos(a) * 0.185, 0.25, Math.sin(a) * 0.185] }); }
  for (const a of [Math.PI / 4, -Math.PI / 4]) put(g, rbox(0.36, 0.022, 0.024, 0.008, 1), honey, { at: [0, 0.1, 0], rot: [0, a, 0] });
  const y = pot(g, 0.165, 0.27, "cream", [0, 0.112, 0], false);
  const big = leaf(0.44, 0.43, { shape: "split", bend: 0.95, fold: 0.16 }), mid = leaf(0.36, 0.35, { shape: "split", bend: 0.95, fold: 0.18 }), baby = leaf(0.24, 0.2, { shape: "round", bend: 0.6, fold: 0.35 });
  const L: [number, number, number, THREE.BufferGeometry, number, ColorName][] = [
    [0.35, 0.6, 0.13, big, 0.3, "leafDark"], [1.7, 0.49, 0.2, big, 0.28, "leaf"], [3.1, 0.68, 0.11, big, 0.12, "leafDark"], [4.5, 0.52, 0.19, big, 0.3, "leaf"],
    [5.6, 0.34, 0.24, mid, 0.42, "leafDark"], [1.05, 0.27, 0.25, mid, 0.42, "leafDark"], [2.45, 0.33, 0.24, mid, 0.35, "leafDark"], [5.2, 0.74, 0.05, baby, -0.55, "leaf"],
  ];
  for (const [a, up, out, lf, tip, c] of L) stalk(g, [0, y, 0], a, up + 0.1, out, lf, tip, c);
  mergeStatic(g);
  return piece("plant-tall", g, { footprint: [0.42, 0.42], height: 1.27, anchors: [] });
}
/** Low bushy plant, 0.58 high, terracotta pot with saucer. */
export function buildPlantBushy(): Piece {
  const g = new THREE.Group(), y = pot(g, 0.15, 0.22, "terracotta", [0, 0, 0]);
  const A = leaf(0.27, 0.13, { shape: "point", bend: 1.25, fold: 0.35, rows: 6 }), B = leaf(0.23, 0.115, { shape: "point", bend: 1.0, fold: 0.4, rows: 5 });
  const ring = (n: number, up: number, out: number, lf: THREE.BufferGeometry, tip: number, off: number) => { for (let i = 0; i < n; i++) stalk(g, [0, y, 0], (i / n) * TAU + off + Math.sin(i * 7) * 0.12, up + Math.sin(i * 4.1) * 0.02, out, lf, tip + Math.sin(i * 2.3) * 0.1, i % 3 === 1 ? "leaf" : "leafDark", 0.005, Math.sin(i * 3) * 0.15); };
  ring(7, 0.08, 0.11, A, -0.1, 0); ring(5, 0.17, 0.085, A, -0.5, 0.4); ring(4, 0.24, 0.04, B, -0.95, 0.9);
  mergeStatic(g);
  return piece("plant-bushy", g, { footprint: [0.34, 0.34], height: 0.58, anchors: [] });
}
/** Little rosette plant for a table or shelf. */
export function buildPlantSmall(potColor: ColorName = "cream"): Piece {
  const g = new THREE.Group();
  succulent(g, [0, 0, 0], 1.25, potColor);
  mergeStatic(g);
  return piece("plant-small", g, { footprint: [0.17, 0.17], height: 0.16, anchors: [], mount: "surface" });
}

/* ------------------------------ lamps ------------------------------ */

const lampOff = 0.05;
/** Tripod floor lamp, 1.55 high. animate(k): light on. userData.lightAt: where to put a point light. */
export function buildFloorLamp(): Piece {
  const g = new THREE.Group(), honey = mat("honey", "satin"), brass = mat("brass", "metal"), shade = glowMat("cream");
  const top: P3 = [0, 1.08, 0];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI, x = Math.sin(a) * 0.26, z = Math.cos(a) * 0.26;
    put(g, tube([[x, 0.012, z], [x * 0.55, 0.53, z * 0.55], [x * 0.12, top[1], z * 0.12]], 0.0165, 8, 9), honey);
    put(g, sph(0.019, 10, 7), brass, { at: [x, 0.017, z], scale: [1, 0.85, 1] });
  }
  put(g, torus(0.142, 0.007, 6, 28), brass, { at: [0, 0.54, 0], rot: [Math.PI / 2, 0, 0] });
  put(g, lathe([[0, 0], [0.04, 0], [0.05, 0.012], [0.046, 0.04], [0.02, 0.055], [0.014, 0.11], [0, 0.11]], 18), brass, { at: [0, top[1] - 0.03, 0] });
  put(g, sph(0.05, 14, 10), shade, { at: [0, 1.26, 0], shadow: false });
  // shade: soft drum, a little narrower on top, rolled rims
  put(g, lathe([[0.24, 0], [0.247, 0.006], [0.246, 0.03], [0.215, 0.27], [0.2, 0.33], [0.193, 0.336], [0.188, 0.33]], 36), shade, { at: [0, 1.13, 0], shadow: false });
  put(g, torus(0.245, 0.006, 6, 36), mat("sage", "fabric"), { at: [0, 1.142, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  put(g, torus(0.196, 0.006, 6, 32), mat("sage", "fabric"), { at: [0, 1.462, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  for (let i = 0; i < 3; i++) put(g, cyl(0.004, 0.004, 0.2, 5), brass, { at: [Math.sin(i * TAU / 3) * 0.1, 1.44, Math.cos(i * TAU / 3) * 0.1], rot: [Math.PI / 2, 0, -i * TAU / 3], shadow: false });
  mergeStatic(g);
  const p = piece("floor-lamp", g, { footprint: [0.5, 0.5], height: 1.47, anchors: [{ name: "use", at: [0, 0, 0.62], facing: Math.PI, pose: "stand", approach: [0, 0.62] }] }, (k) => { shade.emissiveIntensity = lampOff + k * 0.95; });
  p.userData.lightAt = [0, 1.27, 0]; p.userData.animate!(0, 0);
  return p;
}
/** Mushroom table lamp, 0.34 high. */
export function buildTableLamp(base: ColorName = "terracotta"): Piece {
  const g = new THREE.Group(), shade = glowMat("cream");
  put(g, lathe([[0, 0], [0.066, 0], [0.074, 0.008], [0.0745, 0.018], [0.068, 0.027], [0.054, 0.038], [0.043, 0.054], [0.036, 0.08], [0.033, 0.12], [0.034, 0.16], [0.038, 0.185], [0, 0.185]], 28), mat(base, "satin"));
  const dome: [number, number][] = [[0, 0.004], [0.1, 0.002], [0.13, 0]];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 0.5; dome.push([0.143 * Math.pow(Math.cos(a), 0.82), 0.012 + 0.132 * Math.sin(a)]); }
  put(g, lathe(dome, 36), shade, { at: [0, 0.18, 0] });
  put(g, sph(0.011, 10, 7), mat("brass", "metal"), { at: [0, 0.327, 0] });
  mergeStatic(g);
  const p = piece("table-lamp", g, { footprint: [0.29, 0.29], height: 0.34, anchors: [], mount: "surface" }, (k) => { shade.emissiveIntensity = lampOff + k * 1.0; });
  p.userData.lightAt = [0, 0.3, 0.02]; p.userData.animate!(0, 0);
  return p;
}

/* ------------------------------ shelf and side table ------------------------------ */

/** Open bookshelf, 1.0 wide, 1.27 high, 0.32 deep. */
export function buildBookshelf(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), honey = mat("honey", "satin"), cream = mat("cream", "satin");
  const W = 1.0, D = 0.32, lg = 0.1, H = 1.27, bh = H - lg, t = 0.036, y0 = lg + t;
  put(g, frame(W, bh, t, D, 0.09, 0.012, 0.055, 4), oak, { at: [0, lg + bh / 2, 0] });
  put(g, rbox(W - 0.05, bh - 0.05, 0.016, 0.006, 1), honey, { at: [0, lg + bh / 2, -D / 2 + 0.025] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, leg(lg + 0.012, 0.03, 0.02), honey, { at: [sx * (W / 2 - 0.14), lg + 0.01, sz * (D / 2 - 0.075)], rot: [-sz * 0.1, 0, sx * 0.12] });
  const ih = bh - 2 * t, gap = (ih - 2 * 0.03) / 3, S = [y0, y0 + gap + 0.03, y0 + 2 * (gap + 0.03)];
  for (const y of [S[1]!, S[2]!]) put(g, rbox(W - 2 * t + 0.01, 0.03, D - 0.045, 0.01, 1), oak, { at: [0, y - 0.015, 0.002] });
  // top: books and a succulent
  books(g, -0.44, S[2]!, 0.0, [[0.042, 0.27, "sage"], [0.034, 0.245, "cream"], [0.048, 0.285, "terracotta"], [0.036, 0.25, "sage"], [0.04, 0.265, "butter"], [0.034, 0.255, "cream", 0.24]]);
  succulent(g, [0.27, S[2]!, 0.03], 1.35, "cream");
  // middle: photo frame, lying books with a small vase
  put(g, frame(0.2, 0.25, 0.022, 0.022, 0.025, 0.005), oak, { at: [-0.26, S[1]! + 0.125, 0.0], rot: [-0.14, 0.18, 0] });
  const pic = new THREE.Group(); pic.position.set(-0.26, S[1]! + 0.125, 0); pic.rotation.set(-0.14, 0.18, 0); g.add(pic);
  put(pic, bx(0.17, 0.22, 0.006), cream, { at: [0, 0, -0.004], shadow: false }); catFace(pic, [0, -0.01, 0.001], 0.055, "sage", "butter");
  flatBook(g, 0.24, 0.036, 0.17, "terracotta", [0.05, S[1]!, 0.0], 0.05); flatBook(g, 0.22, 0.032, 0.16, "butter", [0.05, S[1]! + 0.036, 0.0], -0.06); flatBook(g, 0.19, 0.028, 0.15, "sage", [0.05, S[1]! + 0.068, 0.0], 0.1);
  put(g, lathe([[0, 0], [0.03, 0], [0.045, 0.03], [0.036, 0.07], [0.018, 0.095], [0.023, 0.112], [0.017, 0.11], [0, 0.1]], 18), cream, { at: [0.05, S[1]! + 0.096, 0] });
  books(g, 0.225, S[1]!, 0.0, [[0.038, 0.255, "cream"], [0.044, 0.28, "sage"], [0.034, 0.24, "terracotta"], [0.036, 0.265, "butter"]]);
  // bottom: basket and tall books
  basket(g, [-0.2, S[0]!, 0.005], 0.19, 0.125, 0.2);
  put(g, cushion(0.29, 0.07, 0.17, 0.034, 0.02, 2), mat("sage", "satin"), { at: [-0.2, S[0]! + 0.195, 0.005], rot: [0, 0, 0.06] });
  books(g, 0.09, S[0]!, 0.0, [[0.05, 0.3, "terracotta"], [0.044, 0.285, "cream"], [0.05, 0.305, "sage"], [0.04, 0.27, "butter"], [0.042, 0.29, "terracotta", 0.18]], 0.19);
  mergeStatic(g);
  return piece("bookshelf", g, { label: "客廳書架", footprint: [W, D], height: H, anchors: [{ name: "use", at: [0, 0, D / 2 + 0.36], facing: Math.PI, pose: "stand", approach: [0, D / 2 + 0.36] }] });
}
/** Oval woven basket: soft horizontal coils. */
function basket(g: THREE.Object3D, at: P3, rx: number, rz: number, h: number) {
  const n = 6;
  for (let i = 0; i < n; i++) { const s = 0.9 + 0.1 * Math.sin((i / (n - 1)) * 1.7); put(g, torus(1, 0.095, 4, 26), mat("honey", "satin"), { at: [at[0], at[1] + 0.018 + (i * (h - 0.036)) / (n - 1), at[2]], rot: [Math.PI / 2, 0, 0], scale: [rx * s * 0.92, rz * s * 0.88, (h / n) * 5.6] }); }
}
/** Small round side table, 0.44 across, 0.46 high. */
export function buildSideTable(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), honey = mat("honey", "satin"), H = 0.46, R = 0.22;
  put(g, lathe([[0, 0], [R - 0.03, 0], [R - 0.005, 0.012], [R, 0.03], [R - 0.004, 0.046], [R - 0.012, 0.05], [R - 0.02, 0.046], [R - 0.026, 0.038], [0, 0.038]], 40), oak, { at: [0, H - 0.05, 0] });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 3; put(g, tube([[Math.sin(a) * 0.115, H - 0.04, Math.cos(a) * 0.115], [Math.sin(a) * 0.145, 0.2, Math.cos(a) * 0.145], [Math.sin(a) * 0.185, 0.008, Math.cos(a) * 0.185]], 0.0145, 6, 8), honey); }
  put(g, lathe([[0, 0], [0.146, 0], [0.158, 0.008], [0.154, 0.02], [0, 0.02]], 30), oak, { at: [0, 0.17, 0] });
  mergeStatic(g);
  return piece("side-table", g, { footprint: [R * 2, R * 2], height: H, anchors: [] });
}

/* ------------------------------ 泡腳盆 ------------------------------ */

/** 泡腳盆: 0.62 across, rim at 0.26. Put it in front of a seat; the sitter's feet go in at y about 0.12. animate(k): steam. */
export function buildFootBasin(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), brass = mat("brass", "metal"), h = 0.25, rb = 0.262, rt = 0.302, n = 18;
  put(g, surf("staves", (u, v) => {
    const a = u * TAU, gr = 0.007 * Math.pow(Math.abs(Math.cos(a * n * 0.5)), 14), r = rb + (rt - rb) * v - gr;
    return [Math.sin(a) * r, 0.01 + v * (h - 0.01), Math.cos(a) * r];
  }, n * 6, 1), oak);
  put(g, lathe([[rt - 0.004, h - 0.006], [rt + 0.001, h + 0.004], [rt - 0.012, h + 0.011], [rt - 0.028, h + 0.005], [rt - 0.032, h - 0.02], [rb - 0.028, 0.03], [0, 0.03]], 48), oak);
  put(g, cyl(rb - 0.012, rb - 0.016, 0.014, 32), oak, { at: [0, 0.007, 0] });
  for (const [y, k] of [[0.058, 0.18], [0.182, 0.7]] as const) put(g, torus(rb + (rt - rb) * k + 0.002, 0.0085, 5, 36), brass, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.5] });
  // two ears to carry it by
  for (const s of [-1, 1]) put(g, profile("ear", (q) => { q.moveTo(-0.055, 0); q.lineTo(-0.05, 0.055); q.quadraticCurveTo(-0.044, 0.085, 0, 0.085); q.quadraticCurveTo(0.044, 0.085, 0.05, 0.055); q.lineTo(0.055, 0); q.closePath(); const o = new THREE.Path(); o.absellipse(0, 0.045, 0.026, 0.013, 0, TAU, true, 0); q.holes.push(o); }, 0.026, 0.007, 4), oak, { at: [s * (rt - 0.014), h - 0.016, 0], rot: [0, Math.PI / 2, 0] });
  put(g, cyl(0.279, 0.279, 0.004, 40), mat("water", "gloss"), { at: [0, 0.186, 0], shadow: false });
  for (const [a, r, c] of [[0.5, 0.15, "rose"], [1.5, 0.2, "rose"], [2.9, 0.12, "rose"], [4.1, 0.19, "rose"], [5.3, 0.16, "rose"]] as const) put(g, sph(1, 8, 5), mat(c, "satin"), { at: [Math.cos(a) * r, 0.19, Math.sin(a) * r], rot: [0.12, a * 2, 0.1], scale: [0.024, 0.004, 0.015], shadow: false });
  mergeStatic(g);
  const st = steam(g, [0, 0.21, 0], 5, 0.075, 0.42);
  const p = piece("foot-basin", g, { label: "泡腳盆", footprint: [0.62, 0.62], height: 0.31, anchors: [{ name: "feet", at: [0, 0.12, 0], facing: 0, pose: "sit", approach: [0.62, 0] }] }, (k, t) => st(k, t));
  p.userData.acts = { 泡腳盆: p.userData.animate };
  return p;
}

/* ------------------------------ libie's nest ------------------------------ */

/** Libie's cream bear blanket nest, 0.92 x 0.86, 0.2 high, for the sofa chaise. */
export function buildCatNest(): Piece {
  const g = new THREE.Group(), cream = mat("cream", "fabric");
  const RX = 0.315, RZ = 0.285;
  // the ring: fat, uneven roll with soft creases
  const ringAt = (u: number, v: number, lift = 0): P3 => {
    const a = u * TAU, b = v * TAU, low = 0.88 + 0.12 * Math.cos(a + 2.6);
    const r = 0.098 * low * (1 + 0.05 * Math.sin(a * 5 + 1) + 0.035 * Math.sin(a * 9 + b * 2)) + lift, rad = Math.cos(b) * r;
    return [Math.sin(a) * (RX + rad), Math.max(0.092 * low + Math.sin(b) * r, 0.002), Math.cos(a) * (RZ + rad)];
  };
  put(g, surf("nest", (u, v) => ringAt(u, v), 44, 12), cream);
  // the mattress inside, dipped where the cat lies
  put(g, surf("nestpad", (u, v) => { const a = u * TAU, q = v; return [Math.sin(a) * RX * q, 0.062 + 0.03 * q * q + 0.004 * Math.sin(a * 6) * q, Math.cos(a) * RZ * q]; }, 32, 5, true), mat("linen", "fabric"));
  // blanket hem spreading out from under the ring
  put(g, surf("nesthem", (u, v) => {
    const a = u * TAU, sq = 1 + 0.1 * Math.pow(Math.sin(2 * a), 2), out = (0.34 + v * 0.105) * sq * (1 + 0.018 * Math.sin(a * 7) * v), y = 0.03 * (1 - v) * (1 - v) + 0.006 + 0.013 * v * (1 + Math.sin(a * 13 + Math.sin(a * 3)));
    return [Math.sin(a) * out * 0.97, y, Math.cos(a) * out * 0.905];
  }, 78, 4, true), cream, { shadow: false });
  const discs: { m: ColorName; u: number; v: number; dx: number; dy: number; r: number; lift: number }[] = [];
  // bears sewn on: flat discs that follow the roll
  const bear = (u: number, v: number, s: number, tilt: number) => {
    const c = Math.cos(tilt), n = Math.sin(tilt), at = (x: number, y: number, r: number, m: ColorName, lift: number) => discs.push({ m, u, v, dx: (x * c - y * n) * s, dy: (x * n + y * c) * s, r: r * s, lift });
    at(-0.026, 0.026, 0.0125, "honey", 0.003); at(0.026, 0.026, 0.0125, "honey", 0.003); at(0, 0, 0.036, "honey", 0.0045); at(0, -0.011, 0.0155, "cream", 0.0065);
    at(-0.013, 0.007, 0.0038, "walnut", 0.0072); at(0.013, 0.007, 0.0038, "walnut", 0.0072); at(0, -0.006, 0.0052, "walnut", 0.0085);
  };
  for (let i = 0; i < 9; i++) bear((i + 0.2 * Math.sin(i * 3)) / 9, 0.115 + (i % 2) * 0.085, 1.05 - (i % 3) * 0.08, Math.sin(i * 2.1) * 0.35);
  for (const [i, d] of discs.entries()) {
    const seg = d.r > 0.03 ? 14 : d.r > 0.01 ? 10 : 6, f = (p: number, q: number) => { const x = d.dx + Math.cos(p * TAU) * q * d.r, y = d.dy + Math.sin(p * TAU) * q * d.r; return ringAt(d.u + x / (TAU * 0.36), d.v + y / (TAU * 0.095), d.lift); };
    put(g, surf(`disc${i}`, (p, q) => f(p, q), seg, d.r > 0.03 ? 2 : 1, true), mat(d.m, d.m === "cream" ? "fabric" : "matte"), { shadow: false });
  }
  mergeStatic(g);
  return piece("cat-nest", g, { label: "libie 小窩", footprint: [0.92, 0.86], height: 0.2, mount: "surface", anchors: [{ name: "cat", at: [0, 0.075, 0], facing: 0, pose: "prone", approach: [0, 0.85] }] });
}

/* ------------------------------ armchair, frames, floor cushion ------------------------------ */

/** Armchair in the sofa's style, 0.98 wide. */
export function buildArmchair(color: ColorName = "blush"): Piece {
  const g = new THREE.Group(), body = mat(color, "fabric"), honey = mat("honey", "satin"), W = 1.04, D = 0.84, z0 = -D / 2, seatH = SIZE.seatH, T = 0.1;
  // back and arms are one thick wrap: high behind, sloping down to round-ended arms
  const END = 2.2;
  const wrap = (u: number, v: number): P3 => {
    const cap = 0.09, k0 = (u - 0.5) * 2, k = Math.abs(k0), body2 = Math.min(k / (1 - cap), 1), q = Math.max(k - (1 - cap), 0) / cap; // q: 0..1 over the round end
    const a = Math.sign(k0) * body2 * END, round = Math.cos((q * Math.PI) / 2), push = Math.sin((q * Math.PI) / 2) * T * 0.9;
    const h = 0.8 - 0.25 * THREE.MathUtils.smoothstep(body2, 0.42, 0.86), lo = 0.1, b = v * TAU, px = Math.sin(b), py = Math.cos(b);
    const ex = Math.sign(px) * Math.pow(Math.abs(px), 0.7) * round, ey = Math.sign(py) * Math.pow(Math.abs(py), 0.45) * (0.8 + 0.2 * Math.sqrt(Math.max(round, 0)));
    const n = 3.2, ca = Math.cos(a), sa = Math.sin(a), sup = Math.pow(Math.pow(Math.abs(ca), n) + Math.pow(Math.abs(sa), n), -1 / n);
    const y = (h + lo) / 2 + (ey * (h - lo)) / 2, lean = Math.max(y - 0.35, 0) * 0.14 * (1 - THREE.MathUtils.smoothstep(body2, 0.3, 0.7));
    // outward direction of the squarish plan
    let nx = Math.sign(sa) * Math.pow(Math.abs(sa * sup), n - 1), nz = -Math.sign(ca) * Math.pow(Math.abs(ca * sup), n - 1); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    return [sa * sup * (W / 2 - T) + nx * ex * T, y, -ca * sup * (D / 2 - T) + nz * (ex * T + lean) + push];
  };
  put(g, surf("wrap", wrap, 44, 14), body);
  const sw = W - 4 * T + 0.03, sd = D - 0.22;
  put(g, rbox(sw, 0.17, D - 0.16, 0.05, 2), body, { at: [0, 0.18, 0.03] });
  put(g, cushion(sw - 0.01, seatH - 0.24, sd, 0.06, 0.025, 3), body, { at: [0, 0.24 + (seatH - 0.24) / 2, z0 + 0.2 + sd / 2] });
  put(g, piping(sw - 0.018, sd - 0.008, 0.05, 0.0078), mat("cream", "fabric"), { at: [0, seatH - 0.022, z0 + 0.2 + sd / 2], shadow: false });
  // a big soft back cushion fills the seat up to the back of a short person
  put(g, cushion(sw - 0.03, 0.4, 0.23, 0.1, 0.045, 3), mat(color === "cream" ? "sage" : "cream", "fabric"), { at: [0, seatH + 0.185, z0 + 0.385], rot: [-0.27, 0, 0] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, leg(0.13, 0.034, 0.02), honey, { at: [sx * (W / 2 - 0.17), 0.125, sz * (D / 2 - 0.17) - 0.03], rot: [-sz * 0.12, 0, sx * 0.12] });
  mergeStatic(g);
  return piece("armchair", g, { label: "單人沙發", footprint: [W, D], height: 0.82, anchors: [{ name: "seat", at: [0, seatH, D / 2 - 0.165], facing: 0, pose: "sit", approach: [0, D / 2 + 0.38] }] });
}
/** Flat cat face made of discs, r = half width. */
function catFace(g: THREE.Object3D, at: P3, r: number, c: ColorName, eye: ColorName) {
  const q = new THREE.Group(); q.position.set(...at); g.add(q);
  put(q, sph(1, 20, 6), mat(c, "satin"), { scale: [r, r * 0.86, r * 0.16], shadow: false });
  for (const s of [-1, 1]) {
    put(q, profile(`catear${r}`, (e) => { e.moveTo(-r * 0.3, 0); e.quadraticCurveTo(-r * 0.05, r * 0.5, r * 0.04, r * 0.52); e.quadraticCurveTo(r * 0.14, r * 0.5, r * 0.3, 0); e.closePath(); }, r * 0.1, r * 0.02, 3), mat(c, "satin"), { at: [s * r * 0.58, r * 0.45, 0], rot: [0, 0, -s * 0.42], shadow: false });
    put(q, sph(1, 8, 5), mat(eye, "satin"), { at: [s * r * 0.36, r * 0.05, r * 0.135], scale: [r * 0.1, r * 0.13, r * 0.05], shadow: false });
  }
  put(q, sph(1, 7, 5), mat("terracotta", "satin"), { at: [0, -r * 0.18, r * 0.155], scale: [r * 0.09, r * 0.06, r * 0.05], shadow: false });
}
/** Three framed pictures as one group; origin at the middle of the group, backs on the wall. Takes 1.2 x 0.68 of wall. */
export function buildWallFrames(): Piece {
  const g = new THREE.Group();
  const fr = (x: number, y: number, w: number, h: number, wood: ColorName, paper: ColorName) => {
    const q = new THREE.Group(); q.position.set(x, y, 0.018); g.add(q);
    put(q, frame(w, h, 0.03, 0.036, 0.035, 0.008), mat(wood, "satin")); put(q, bx(w - 0.035, h - 0.035, 0.012), mat(paper, "satin"), { at: [0, 0, -0.01], shadow: false });
    return q;
  };
  const disc = (q: THREE.Object3D, r: number, c: ColorName, at: P3) => put(q, cyl(r, r, 0.005, 28), mat(c, "satin"), { at, rot: [Math.PI / 2, 0, 0], shadow: false });
  // hills with a low sun
  const A = fr(-0.31, 0, 0.52, 0.66, "honey", "cream"); disc(A, 0.088, "terracotta", [0.06, 0.09, -0.002]);
  const hill = (key: string, y: number, amp: number, ph: number, z: number, c: ColorName) => put(A, profile(`hill${key}`, (s) => { s.moveTo(-0.228, -0.298); s.lineTo(0.228, -0.298); for (let i = 0; i <= 14; i++) { const u = 1 - i / 14; s.lineTo(-0.228 + u * 0.456, y + Math.sin(u * 4.2 + ph) * amp); } s.closePath(); }, 0.004, 0, 4), mat(c, "satin"), { at: [0, 0, z], shadow: false });
  hill("a", 0.0, 0.05, 0.4, 0.001, "butter"); hill("b", -0.09, 0.05, 2.4, 0.005, "blush"); hill("c", -0.19, 0.035, 4.4, 0.009, "sage");
  // libie
  const B = fr(0.18, 0.155, 0.36, 0.35, "oak", "blush"); catFace(B, [0, -0.025, 0.001], 0.1, "cream", "honey");
  // leaf sprig
  const D = fr(0.18, -0.195, 0.36, 0.27, "oak", "cream");
  put(D, tube([[-0.11, -0.05, 0], [0, -0.012, 0], [0.12, 0.05, 0]], 0.0035, 8, 4), mat("sage", "satin"), { shadow: false });
  for (let i = 0; i < 7; i++) { const u = (i + 0.6) / 7, x = -0.1 + u * 0.21, y = -0.046 + u * 0.09, s = i % 2 ? 1 : -1; put(D, sph(1, 10, 5), mat("sage", "satin"), { at: [x + (s > 0 ? -0.006 : 0.012), y + s * 0.03, 0], rot: [0, 0, 0.42 + s * 0.95], scale: [0.034, 0.014, 0.005], shadow: false }); }
  mergeStatic(g);
  return piece("wall-frames", g, { footprint: [0, 0], height: 0.66, anchors: [], mount: "wall" });
}
/** Round floor cushion, 0.62 across, 0.19 high. */
export function buildFloorCushion(color: ColorName = "butter"): Piece {
  const g = new THREE.Group(), R = 0.31, n = 10, m = mat(color, "fabric");
  put(g, surf(`pouf${R}`, (u, v) => {
    const a = u * TAU, b = (v - 0.5) * Math.PI, c = Math.pow(Math.cos(b), 0.5), s = Math.sign(Math.sin(b)) * Math.pow(Math.abs(Math.sin(b)), 0.85);
    const crease = Math.pow(Math.abs(Math.cos(a * n * 0.5)), 5), dip = Math.pow(1 - c, 3) * 0.028;
    return [Math.sin(a) * R * c * (1 - crease * 0.055), 0.095 + s * (0.095 - dip - crease * 0.011 * Math.sin(Math.min(c, 1) * Math.PI)), Math.cos(a) * R * c * (1 - crease * 0.055)];
  }, n * 6, 14), m);
  put(g, sph(0.024, 12, 8), mat("cream", "fabric"), { at: [0, 0.166, 0], scale: [1, 0.45, 1] });
  mergeStatic(g);
  return piece("floor-cushion", g, { footprint: [R * 2, R * 2], height: 0.19, anchors: [{ name: "seat", at: [0, 0.172, 0.12], facing: 0, pose: "sit", approach: [0, R + 0.3] }] });
}
