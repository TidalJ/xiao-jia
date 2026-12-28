/* Fruit and vegetables: the single products, the big stepped stand (the hero of the shop) and the round island for the big fruit.
   three.js only. Colours from the kit's palette, every shape is built here, nothing floats: the piles were settled by a small
   solver offline and are kept as numbers further down. */
import * as THREE from "three";
import { fold, lazy, run, type V3, type Good, C, mat, put, rbox, cyl } from "./bits";
import { piece, type ColorName, type Finish, type Piece } from "../shared/kit";

/* ------------------------------------------------------------------ shapes */
const cache = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = cache.get(k);
  if (!g) cache.set(k, (g = f()));
  return g;
};
const TAU = Math.PI * 2;

function mesh(pos: number[], idx: number[], flat = false) {
  let g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  if (flat) g = g.toNonIndexed();
  g.computeVertexNormals();
  return g;
}
/** Smooth closed skin over rings of points (bottom to top, turning from +x to +z). A ring of one point closes an end. */
function skin(rings: V3[][], flat = false) {
  const pos: number[] = [], idx: number[] = [], at: number[] = [];
  for (const r of rings) { at.push(pos.length / 3); for (const p of r) pos.push(...p); }
  for (let i = 0; i + 1 < rings.length; i++) {
    const A = rings[i]!.length, B = rings[i + 1]!.length, a = at[i]!, b = at[i + 1]!, n = Math.max(A, B);
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      if (A === 1 && B > 1) idx.push(a, b + j, b + k);
      else if (B === 1 && A > 1) idx.push(a + j, b, a + k);
      else if (A > 1) idx.push(a + j, b + j, a + k, a + k, b + j, b + k);
    }
  }
  return mesh(pos, idx, flat);
}
/** Turned body, pts = [radius, y] from the bottom up; `mod` bends single points: [radius factor, y offset]. */
type Mod = (a: number, i: number) => [number, number];
const turned = (key: string, pts: [number, number][], seg: number, mod?: Mod, flat = false, twist = 0) => memo(`t:${key}|${seg}`, () =>
  skin(pts.map(([r, y], i) => r === 0 ? [[0, y, 0] as V3] : Array.from({ length: seg }, (_, j): V3 => {
    const a = ((j + twist * i) / seg) * TAU, [f, dy] = mod ? mod(a, i) : [1, 0];
    return [Math.cos(a) * r * f, y + dy, Math.sin(a) * r * f];
  })), flat));
/** Body along a bent line. Radius 0 closes an end. `mod` changes the radius around the body. */
const bent = (key: string, line: V3[], rad: number[], seg: number, mod?: (a: number, i: number) => number, flat = false) => memo(`b:${key}|${seg}`, () => {
  const P = line.map((p) => new THREE.Vector3(...p)), T = P.map((_, i) => P[Math.min(i + 1, P.length - 1)]!.clone().sub(P[Math.max(i - 1, 0)]!).normalize());
  const N = new THREE.Vector3(1, 0, 0);
  if (Math.abs(T[0]!.x) > 0.85) N.set(0, 0, 1);
  return skin(P.map((p, i) => {
    const t = T[i]!, r = rad[i]!;
    N.addScaledVector(t, -N.dot(t)).normalize();
    if (r === 0) return [[p.x, p.y, p.z] as V3];
    const n = N.clone(), b = N.clone().cross(t);
    return Array.from({ length: seg }, (_, j): V3 => {
      const a = (j / seg) * TAU, f = r * (mod ? mod(a, i) : 1), c = Math.cos(a) * f, s = Math.sin(a) * f;
      return [p.x + n.x * c + b.x * s, p.y + n.y * c + b.y * s, p.z + n.z * c + b.z * s];
    });
  }), flat);
});
/** Leaf with a folded middle, both sides visible, root at the origin, growing along +Z and drooping. `n` sections: 1 for tiny ones. */
const blade = (len: number, wid: number, droop = 0.3, n = 2, fold = 0.25, wave = 0) => memo(`l:${[len, wid, droop, n, fold, wave]}`, () => {
  const pos: number[] = [], idx: number[] = [], L = n * 3 + 2;
  for (const side of [0, 1]) {
    const o = side * L, e = side ? -0.0015 : 0;
    const tri = (a: number, b: number, c: number) => side ? idx.push(o + a, o + c, o + b) : idx.push(o + a, o + b, o + c);
    const y = (k: number) => len * (0.16 * Math.sin(k * Math.PI) - droop * k * k) + e;
    pos.push(0, e, 0);
    for (let i = 1; i <= n; i++) {
      const k = i / (n + 0.75), w = (wid / 2) * (n === 1 ? 1 : i === 1 ? 1 : 0.78), up = w * fold, q = wave * (i % 2 ? 1 : -1);
      pos.push(-w, y(k) + up + q, len * k, 0, y(k), len * k, w, y(k) + up - q, len * k);
    }
    pos.push(0, y(1), len);
    tri(0, 1, 2); tri(0, 2, 3);
    for (let i = 0; i < n - 1; i++) { const a = 1 + i * 3, b = a + 3; tri(a, b, a + 1); tri(a + 1, b, b + 1); tri(a + 1, b + 1, a + 2); tri(a + 2, b + 1, b + 2); }
    const a = 1 + (n - 1) * 3; tri(a, L - 1, a + 1); tri(a + 1, L - 1, a + 2);
  }
  return mesh(pos, idx);
});
/** Green cap of `n` sepals: a small disc, then tips that bend down over the fruit. Seen from above only. */
const star = (n: number, r: number, inner: number, drop: number, dip = drop * 0.2) => memo(`s:${[n, r, inner, drop, dip]}`, () => {
  const pos = [0, 0.003, 0], idx: number[] = [];
  for (let j = 0; j < n * 2; j++) {
    const a = (j / (n * 2)) * TAU, q = j % 2 ? inner : r;
    pos.push(Math.cos(a) * q, j % 2 ? -dip : -drop, Math.sin(a) * q);
  }
  for (let j = 0; j < n; j++) { const a = 1 + j * 2, l = 1 + ((j * 2 + n * 2 - 1) % (n * 2)), b = a + 1; idx.push(0, b, l, l, b, a); }
  return mesh(pos, idx);
});
/** Square or diamond pillow tiles over a turned body: four faces round a raised middle. For corn and pineapple. */
const pillows = (key: string, prof: [number, number][], n: number, lift: number, diamond: boolean, from = 0, to = n) => memo(`p:${key}`, () => {
  const pos: number[] = [], idx: number[] = [], half = diamond ? 0.5 : 0;
  const P = (i: number, j: number): V3 => { const [r, y] = prof[i]!, a = ((j + (i % 2) * half) / n) * TAU; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  const tile = (c: V3[]) => {
    const m: V3 = [0, 0, 0];
    for (const p of c) { m[0] += p[0] / 4; m[1] += p[1] / 4; m[2] += p[2] / 4; }
    const h = Math.hypot(m[0], m[2]) || 1, k = 1 + lift / h, b = pos.length / 3;
    pos.push(m[0] * k, m[1] + (diamond ? lift * 0.25 : 0), m[2] * k); for (const p of c) pos.push(...p);
    for (let e = 0; e < 4; e++) idx.push(b, b + 1 + e, b + 1 + ((e + 1) % 4));
  };
  if (diamond) for (let i = 1; i < prof.length - 1; i++) for (let j = 0; j < n; j++) { const o = i % 2; tile([P(i, j), P(i + 1, j + o), P(i, j + 1), P(i - 1, j + o)]); }
  else for (let i = 0; i < prof.length - 1; i++) for (let j = from; j < to; j++) tile([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]);
  return mesh(pos, idx);
});
/** Leaf that hugs a ball of radius r (centre height cy): a round patch whose upper rim leans away and may ripple. */
function petal(g: THREE.Group, o: { r: number; cy: number; turn: number; size: [number, number]; up: number; lean: number; curl: number; wave?: number; n?: number; c: ColorName; rib?: ColorName; ribUp?: number; back?: boolean; scale?: number }) {
  const { r, cy, size, up, lean, curl, wave = 0, n = 10, back = true, ribUp = 0 } = o;
  const at = (x: number, y: number, lift = 0): V3 => {
    // x, y in -1..1 on the leaf; y = 1 is the free tip
    const el = up + y * size[1], az = x * size[0] / Math.max(0.55, Math.cos(el * 0.8)), k = Math.max(0, (y + 0.55) / 1.55), R = r + 0.004 + lean * k + curl * k * k * k + Math.abs(x) ** 3 * curl * 0.5 * k + lift;
    return [Math.sin(az) * Math.cos(el) * R, cy + Math.sin(el) * R, Math.cos(az) * Math.cos(el) * R];
  };
  put(g, memo(`petal${[r, cy, size, up, lean, curl, wave, n, back]}`, () => {
    const pos: number[] = [], idx: number[] = [], L = 1 + n * 2;
    for (const s of back ? [0, 1] : [0]) {
      const o2 = s * L, e = s ? -0.004 : 0;
      pos.push(...at(0, -0.1, e));
      for (const k of [0.58, 1]) for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, y = -Math.cos(a) * k, w = k === 1 && y > -0.6 ? wave * (i % 2 ? 1 : -1) : 0;
        pos.push(...at(Math.sin(a) * k * (1 - Math.max(0, -y) * 0.3), y - 0.1 * (1 - k), e + w));
      }
      const T = (a: number, b: number, c: number) => s ? idx.push(o2 + a, o2 + c, o2 + b) : idx.push(o2 + a, o2 + b, o2 + c);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; T(0, 1 + i, 1 + j); T(1 + i, 1 + n + i, 1 + j); T(1 + j, 1 + n + i, 1 + n + j); }
    }
    return mesh(pos, idx);
  }), M(o.c), { rot: [0, o.turn, 0] });
  if (o.rib) put(g, memo(`prib${[r, cy, size, up, lean, curl, ribUp]}`, () => {
    const pos: number[] = [], idx: number[] = [], K = 3;
    for (let j = 0; j <= K; j++) { const y = -0.8 + (j / K) * 1.6, w = 0.13 * (1 - (j / K) * 0.9); pos.push(...at(-w, y, 0.0015 + ribUp), ...at(0, y, 0.009 + ribUp), ...at(w, y, 0.0015 + ribUp)); }
    for (let j = 0; j < K; j++) { const a = j * 3, d = a + 3; idx.push(a, a + 1, d, a + 1, d + 1, d, a + 1, a + 2, d + 1, a + 2, d + 2, d + 1); }
    return mesh(pos, idx);
  }), M(o.rib), { rot: [0, o.turn, 0], shadow: false });
}
const M = (c: ColorName, f: Finish = "satin") => mat(c, f);
const G = (f: (g: THREE.Group) => void) => { const g = new THREE.Group(); f(g); return g; };

/* ------------------------------------------------------------------ products. q = 1: single product, q = 0: light version for the piles */
type Q = 0 | 1;
const stem = (g: THREE.Group, y: number, h: number, r: number, c: ColorName = "walnut", lean = 0.35, n = 4) =>
  put(g, bent(`stem${[y, h, r, lean]}`, [[0, y, 0], [h * lean, y + h * 0.94, 0], [h * lean * 1.15, y + h, 0]], [r * 0.8, r * 1.25, 0], n), M(c, "matte"), { shadow: false });

function apple(q: Q, c: ColorName = "terracotta") {
  return G((g) => {
    const bump: Mod = (a, i) => [1 + 0.025 * Math.cos(a * 5) * (i < 2 ? 1.6 : 0.5), i === 0 ? 0.004 * Math.cos(a * 5) : 0];
    put(g, q ? turned("apple", [[0.026, 0.003], [0.05, 0.016], [0.066, 0.06], [0.062, 0.096], [0.042, 0.119], [0.018, 0.118], [0, 0.102]], 15, bump)
      : turned("apple", [[0.036, 0.004], [0.066, 0.056], [0.058, 0.102], [0.024, 0.12], [0, 0.104]], 8), M(c));
    stem(g, 0.1, 0.05, 0.0065, "walnut", 0.35, q ? 5 : 3);
    put(g, blade(0.062, 0.036, 0.1, q ? 2 : 1), M("leaf"), { at: [0.004, 0.123, 0], rot: [-0.25, 1.1, 0], shadow: false });
  });
}
function orange(q: Q) {
  return G((g) => {
    put(g, q ? turned("orange", [[0.022, 0.002], [0.05, 0.018], [0.0655, 0.052], [0.0625, 0.086], [0.042, 0.112], [0.016, 0.122], [0, 0.117]], 14)
      : turned("orange", [[0.036, 0.008], [0.066, 0.056], [0.05, 0.106], [0.018, 0.123], [0, 0.118]], 8), M("apricot"));
    put(g, star(q ? 5 : 4, 0.024, 0.011, 0.001), M("leafDark"), { at: [0, 0.122, 0], shadow: false });
    if (q) { stem(g, 0.118, 0.014, 0.006, "leafDark", 0.1); }
  });
}
function tomato(q: Q) {
  return G((g) => {
    const lobes: Mod = (a, i) => [1 + (i > 1 ? 0.045 : 0.02) * Math.cos(a * 6), 0];
    put(g, q ? turned("tomato", [[0.03, 0.002], [0.056, 0.014], [0.072, 0.045], [0.068, 0.08], [0.044, 0.104], [0.018, 0.106], [0, 0.095]], 18, lobes)
      : turned("tomato", [[0.04, 0.004], [0.072, 0.046], [0.06, 0.09], [0.024, 0.107], [0, 0.098]], 8), M("terracotta"));
    put(g, star(5, 0.054, 0.015, 0.012, -0.001), M("leafDark"), { at: [0, 0.1125, 0], rot: [0, 0.3, 0], shadow: false });
    stem(g, 0.108, 0.03, 0.0065, "leafDark", 0.4, q ? 5 : 3);
  });
}
function potato(q: Q) {
  return G((g) => {
    const lump: Mod = (a, i) => [(1 + 0.07 * Math.cos(a * 2 + 0.6 + i * 0.5) + 0.04 * Math.sin(a * 3 + i)) * (Math.abs(Math.cos(a)) * 0.34 + 0.78), 0.004 * Math.sin(a * 2 + i)];
    put(g, q ? turned("potato", [[0, 0], [0.042, 0.004], [0.071, 0.028], [0.077, 0.06], [0.06, 0.09], [0.032, 0.104], [0, 0.107]], 13, lump)
      : turned("potato", [[0.05, 0.006], [0.077, 0.045], [0.06, 0.088], [0, 0.106]], 8, lump), M("honey", "matte"));
    const eyes: V3[] = q ? [[0.03, 0.101, 0.018], [-0.042, 0.092, 0.02], [0.012, 0.075, 0.062], [0.055, 0.07, 0.038]] : [[0.026, 0.1, 0.014], [-0.04, 0.09, 0.018]];
    for (const [i, p] of eyes.entries()) {
      const n = new THREE.Vector3(p[0] * 0.8, p[1] - 0.045, p[2] * 1.1).normalize();
      const m = put(g, turned("eye", [[0.0085, 0], [0, 0.002]], 5), M("walnut", "matte"), { at: p, shadow: false });
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); m.scale.set(1.3, 1, 0.75); m.name = `eye${i}`;
    }
  });
}
function onion(q: Q) {
  return G((g) => {
    const rib: Mod = (a, i) => [1 + (i > 0 && i < 5 ? 0.028 : 0) * Math.cos(a * 8), 0];
    put(g, q ? turned("onion", [[0.012, 0.004], [0.042, 0.012], [0.066, 0.048], [0.056, 0.084], [0.028, 0.107], [0.011, 0.122]], 16, rib)
      : turned("onion", [[0.034, 0.008], [0.066, 0.05], [0.05, 0.09], [0.012, 0.12]], 8), M("rose"));
    put(g, bent("oneck", [[0, 0.112, 0], [0.002, 0.13, 0], [0.008, 0.156, 0], [0.009, 0.158, 0]], [0.018, 0.01, 0.0125, 0], q ? 7 : 5), M("sand", "matte"));
    put(g, turned("tuft", [[0, 0], [0.013, 0.001], [0.018, 0.009]], 5), M("sand", "matte"), { shadow: false });
  });
}
function mushroom(q: Q) {
  return G((g) => {
    // three together: two lie on their sides so that the pale stems show, a small one stands
    const one = (x: number, y: number, z: number, k: number, lean: number, turn: number) => {
      const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.set(lean, turn, 0, "YXZ"); o.scale.setScalar(k); g.add(o);
      put(o, turned("mstem", q ? [[0, 0], [0.026, 0.002], [0.022, 0.03], [0.025, 0.058]] : [[0, -0.003], [0.027, 0], [0.023, 0.05]], q ? 8 : 6), M("cream"));
      put(o, turned("mgill", [[0.052, 0.047], [0.024, 0.053]], q ? 10 : 7), M("sand", "matte"), { shadow: false });
      put(o, q ? turned("mcap", [[0.052, 0.047], [0.063, 0.049], [0.063, 0.064], [0.045, 0.093], [0, 0.107]], 12) : turned("mcap", [[0.053, 0.046], [0.063, 0.056], [0.046, 0.092], [0, 0.107]], 8), M("linen"));
    };
    if (!q) { one(0, 0, 0, 1.12, 0, 0); return; }
    one(-0.03, 0.043, 0.012, 1.08, -1.2, 0.5); one(0.064, 0.038, 0.026, 0.95, -1.25, -0.75); one(0.026, 0, -0.074, 0.8, 0.16, 0.3);
  });
}
function cabbage(q: Q) {
  return G((g) => {
    put(g, turned("cabbage", q ? [[0.05, 0.006], [0.093, 0.045], [0.104, 0.098], [0.086, 0.15], [0.048, 0.184], [0, 0.196]] : [[0.08, 0.03], [0.104, 0.092], [0.078, 0.16], [0, 0.196]], q ? 12 : 8), M("sage"));
    // two big leaves folded over the head, then the loose outer leaves
    petal(g, { r: 0.103, cy: 0.096, turn: 0.5, size: [1.0, 0.8], up: 0.62, lean: 0.004, curl: 0.007, n: q ? 10 : 8, c: "sage", rib: "cream", back: false });
    if (q) petal(g, { r: 0.1, cy: 0.096, turn: 3.4, size: [1.0, 0.8], up: 0.62, lean: 0.004, curl: 0.006, n: 9, c: "sage", back: false });
    const n = q ? 5 : 4;
    for (let i = 0; i < n; i++) petal(g, { r: 0.106, cy: 0.1, turn: (i / n) * TAU + 0.35, size: [0.82, 0.86], up: -0.17 + (i % 2) * 0.1, lean: 0.01, curl: 0.022, n: q ? 9 : 7, c: "leaf", rib: "sage", back: q === 1 });
  });
}
function lettuce(q: Q) {
  return G((g) => {
    // loose rosette: ruffled leaves open wide outside, closer inside, a pale heart
    put(g, turned("lbase", [[0.03, 0], [0.04, 0.01], [0.055, 0.05]], 7), M("cream"));
    const n = q ? 5 : 4;
    for (let i = 0; i < n; i++) petal(g, { r: 0.07, cy: 0.085, turn: (i / n) * TAU, size: [0.98, 0.95], up: -0.35, lean: 0.045, curl: 0.045, wave: 0.009, n: q ? 12 : 9, c: "leaf" });
    for (let i = 0; i < 3; i++) petal(g, { r: 0.05, cy: 0.1, turn: (i / 3) * TAU + 0.6, size: [1.0, 0.95], up: 0.0, lean: 0.026, curl: 0.022, wave: 0.007, n: 9, c: i ? "leaf" : "sage", back: q === 1 });
    put(g, turned("lheart", [[0.05, 0.09], [0.047, 0.135], [0.02, 0.165], [0, 0.166]], 7, (a, i) => [1 + 0.12 * Math.sin(a * 3 + i), 0.006 * Math.sin(a * 2 + i)]), M("butter"));
  });
}
function broccoli(q: Q) {
  return G((g) => {
    put(g, turned("bstem", q ? [[0, 0], [0.032, 0.002], [0.034, 0.02], [0.031, 0.06], [0.055, 0.105]] : [[0.033, 0], [0.031, 0.055], [0.055, 0.1]], q ? 9 : 6), M("sage"));
    const lump = (r: number, k: number) => turned(`blump${[r, k]}`, q ? [[r * 0.62, -r * 0.72], [r, -r * 0.1], [r * 0.8, r * 0.52], [0, r * 0.86]] : [[r * 0.9, -r * 0.5], [r * 0.86, r * 0.42], [0, r * 0.86]], q ? 9 : 7,
      (a, i) => [1 + 0.08 * Math.sin(a * 4 + i * 2 + k), 0.05 * r * Math.sin(a * 3 + k)]);
    const n = q ? 6 : 5;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.2, r = 0.05 + (i % 2) * 0.004; put(g, lump(r, i % 3), M("leafDark"), { at: [Math.cos(a) * 0.062, 0.115 + (i % 2) * 0.01, Math.sin(a) * 0.062], rot: [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45] }); }
    put(g, lump(0.062, 1), M("leafDark"), { at: [0, 0.15, 0] });
  });
}
const frond = (len: number, wid: number, back = false) => memo(`frond${[len, wid, back]}`, () => {
  // feathery carrot top: toothed outline round a middle line, both sides
  const n = 4, pos: number[] = [], idx: number[] = [];
  for (const s of back ? [0, 1] : [0]) {
    const o = pos.length / 3; pos.push(0, -s * 0.001, 0);
    const y = (k: number) => len * (0.34 * Math.sin(k * 2.4) - 0.18 * k * k) - s * 0.001;
    for (let i = 1; i <= n; i++) { const k = i / (n + 0.2), w = wid * 0.5 * Math.sin(0.5 + k * 2.1); pos.push(-w, y(k) - w * 0.25, len * (k + 0.1), 0, y(k - 0.07), len * (k - 0.07), w, y(k) - w * 0.25, len * (k + 0.1)); }
    pos.push(0, y(1.1), len * 1.12);
    const T = (a: number, b: number, c: number) => s ? idx.push(o + a, o + c, o + b) : idx.push(o + a, o + b, o + c);
    for (let i = 0; i < n; i++) { const p = i ? 2 + (i - 1) * 3 : 0, c = 2 + i * 3, nx = i + 1 < n ? c + 3 : n * 3 + 1; void p; T(c, c - 1, nx); T(c, nx, c + 1); }
    T(0, 1, 2); T(0, 2, 3);
  }
  return mesh(pos, idx);
});
function carrot(q: Q) {
  return G((g) => {
    // lying with the tip towards +Z, the green at the back
    const z = [-0.142, -0.138, -0.115, -0.05, 0.03, 0.1, 0.15], r = [0, 0.028, 0.046, 0.042, 0.031, 0.018, 0], Y = [0.046, 0.046, 0.046, 0.042, 0.031, 0.019, 0.012];
    const pick = q ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 4, 6];
    put(g, bent("carrot", pick.map((i) => [0, Y[i]!, z[i]!] as V3), pick.map((i) => r[i]!), q ? 10 : 7, (a, i) => q && i > 1 && i < 6 ? 1 + 0.035 * Math.sin(a * 3 + i * 2.1) : 1), M("apricot"));
    if (q) for (const [zz, rr, a] of [[-0.075, 0.0435, 0.5], [-0.02, 0.0385, -0.45], [0.045, 0.028, 0.25]] as const)
      put(g, turned("cmark", [[0.004, 0], [0, 0.0028]], 4), M("honey"), { at: [Math.sin(a) * rr, 0.044 - (zz + 0.075) * 0.11 + Math.cos(a) * rr, zz], rot: [0.08, 0, -a], scale: [2.6, 1, 0.7], shadow: false });
    const f = q ? [[0, 0.13, 0.062, 0.55], [0.6, 0.105, 0.05, 0.3], [-0.62, 0.11, 0.05, 0.35]] : [[0.3, 0.125, 0.07, 0.5], [-0.42, 0.115, 0.06, 0.3]];
    for (const [a, l, w, up] of f as [number, number, number, number][]) put(g, frond(l, w, true), M("leaf"), { at: [0, 0.042, -0.132], rot: [-up * 0.3, Math.PI + a, 0], shadow: q === 1 });
  });
}
function corn(q: Q) {
  return G((g) => {
    // rows of plump kernels on a cob that lies on two peeled husk leaves, tip towards +Z
    const N = q ? 8 : 6, prof = Array.from({ length: N + 1 }, (_, i): [number, number] => { const k = i / N; return [0.05 * Math.sqrt(Math.max(0.03, 1 - Math.max(0, (k - 0.35) / 0.68) ** 2.4)), -0.085 + k * 0.23]; });
    put(g, pillows(`corn${q}`, prof, q ? 10 : 8, 0.0075, false, q ? 4 : 3, q ? 11 : 9), M("brass"), { at: [0, 0.055, 0], rot: [Math.PI / 2, 0, 0] });
    put(g, turned("cornin", [[0.045, -0.08], [0.048, 0], [0.036, 0.1], [0.012, 0.143], [0, 0.149]], 7), M("brass"), { at: [0, 0.055, 0], rot: [Math.PI / 2, 0, 0] });
    const husk = memo(`husk${q}`, () => {
      const K = q ? 4 : 3, pos: number[] = [], idx: number[] = [];
      for (const s of [0, 1]) {
        const o = pos.length / 3;
        for (let j = 0; j < K; j++) {
          const v = j / K, w = 1.0 * Math.sin(0.75 + v * 2.0), rr = 0.056 + 0.05 * v * v * v - s * 0.003, zz = -0.142 + v * 0.17, q2 = v ? 1 : 0.55;
          for (const u of [-1, 0, 1]) { const a = u * w; pos.push(Math.sin(a) * rr * q2, Math.cos(a) * rr * q2 + (u ? 0.006 * v : 0), zz); }
        }
        pos.push(0, 0.125 - s * 0.003, 0.062);
        const T = (a: number, b: number, c: number) => s ? idx.push(o + a, o + c, o + b) : idx.push(o + a, o + b, o + c);
        for (let j = 0; j < K - 1; j++) { const a = j * 3, d = a + 3; T(a, d, a + 1); T(a + 1, d, d + 1); T(a + 1, d + 1, a + 2); T(a + 2, d + 1, d + 2); }
        const a = (K - 1) * 3; T(a, K * 3, a + 1); T(a + 1, K * 3, a + 2);
      }
      return mesh(pos, idx);
    });
    for (const a of [1.45, -1.45]) put(g, husk, M("leaf"), { at: [0, 0.055, 0], rot: [0, 0, a] });
    put(g, husk, M("leaf"), { at: [0, 0.055, 0], scale: [0.9, 1, 0.55], rot: [0, 0, 0.1] }).position.z = -0.064;
    put(g, bent("cstalk", [[0, 0.05, -0.185], [0, 0.053, -0.18], [0, 0.055, -0.13]], [0, 0.017, 0.032], 6), M("leafDark", "matte"));
  });
}
function eggplant(q: Q) {
  return G((g) => {
    const L: V3[] = q ? [[0.012, 0.06, 0.142], [0.01, 0.06, 0.128], [0.006, 0.061, 0.092], [0, 0.06, 0.04], [-0.003, 0.053, -0.02], [0, 0.047, -0.07], [0.006, 0.045, -0.105]] : [[0.012, 0.06, 0.142], [0.009, 0.06, 0.112], [0, 0.06, 0.045], [-0.002, 0.05, -0.03], [0.006, 0.045, -0.1]];
    // line runs from the tip (+Z) to the neck, so it is built backwards
    put(g, bent("eggplant", L.slice().reverse(), (q ? [0, 0.032, 0.055, 0.06, 0.05, 0.039, 0.031] : [0, 0.046, 0.06, 0.047, 0.031]).slice().reverse(), q ? 12 : 8), M("charcoal", "gloss"));
    put(g, star(5, 0.05, 0.034, 0.062, 0.018), M("leaf"), { at: [0.0065, 0.0455, -0.118], rot: [-Math.PI / 2, 0.1, 0] });
    put(g, bent("estem", [[0.007, 0.045, -0.1], [0.008, 0.049, -0.128], [0.018, 0.06, -0.156], [0.0185, 0.0605, -0.157]], [0.018, 0.0115, 0.0145, 0], 5), M("leaf"));
  });
}
function banana(q: Q) {
  return G((g) => {
    // a hand lying on its fingertips: the fingers fan out from the crown at the back
    const n = q ? 5 : 4, S = q ? 5 : 4;
    const line = Array.from({ length: S + 1 }, (_, i): V3 => { const k = i / S, a = -0.35 + k * 1.72; return [0, 0.128 - (1 - Math.cos(a)) * 0.128, -0.03 + Math.sin(a) * 0.2 + k * 0.025]; });
    const finger = bent("banana", line, q ? [0.0135, 0.025, 0.032, 0.032, 0.024, 0.0095] : [0.0135, 0.028, 0.034, 0.028, 0.0095], q ? 6 : 5, (a) => 1 + 0.05 * Math.cos(a * 5)), end = line[S]!, before = line[S - 1]!;
    const dir = new THREE.Vector3(...end).sub(new THREE.Vector3(...before)).normalize();
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 2 - 1, f = new THREE.Group();
      f.rotation.set(0, u * 0.66, u * -0.12); f.position.set(u * 0.026, Math.abs(u) * -0.005, 0.02 - Math.abs(u) * 0.012); f.scale.setScalar(1 - Math.abs(u) * 0.05); g.add(f);
      put(f, finger, M("brass"));
      const tip = put(f, turned("btip", [[0.0098, -0.002], [0, 0.009]], 5), M("walnut", "matte"), { at: end, shadow: false });
      tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    }
    put(g, bent("bcrown", [[0, 0.112, -0.05], [0, 0.128, -0.078], [0, 0.15, -0.115]], [0.034, 0.024, 0.019], 6), M("brass"), { scale: [1.15, 1, 1], shadow: true });
    put(g, turned("bcut", [[0.0195, 0], [0, 0.006]], 6), M("walnut", "matte"), { at: [0, 0.149, -0.114], rot: [-1.0, 0, 0], shadow: false });
  });
}
const berry = (r: number, q: Q) => turned(`berry${r}`, q ? [[r * 0.72, -r * 0.7], [r, 0], [r * 0.72, r * 0.7], [0, r]] : [[r * 0.85, -r * 0.5], [r * 0.9, r * 0.42], [0, r]], q ? 7 : 6);
function grapes(q: Q) {
  return G((g) => {
    const R = q ? 0.034 : 0.037;
    const at: V3[] = q ? [[-0.062, 0.034, -0.052], [0, 0.034, -0.06], [0.062, 0.034, -0.05], [-0.034, 0.034, 0.006], [0.034, 0.034, 0.008], [0, 0.034, 0.066], [-0.034, 0.082, -0.036], [0.032, 0.084, -0.038], [0, 0.082, 0.018], [0.002, 0.044, 0.118]]
      : [[-0.064, 0.037, -0.05], [0.064, 0.037, -0.048], [-0.042, 0.037, 0.018], [0.042, 0.037, 0.02], [0, 0.037, 0.074], [-0.034, 0.082, -0.04], [0.034, 0.084, -0.042], [0, 0.08, 0.02], [0.002, 0.042, 0.128]];
    for (const [i, p] of at.entries()) put(g, berry(R, q), M("lilac"), { at: p, scale: 0.94 + (i % 3) * 0.05, rot: [0, i, 0] });
    put(g, bent("gstem", [[0, 0.075, -0.06], [0, 0.11, -0.09], [0.012, 0.125, -0.125]], [0.008, 0.007, 0.009], 4), M("honey", "matte"), { shadow: false });
    put(g, blade(0.095, 0.085, 0.25, 2, 0.3), M("leaf"), { at: [0, 0.108, -0.085], rot: [0, 2.2, 0], shadow: false });
  });
}

/* the big fruit */
const MEL = [0.17, 0.132, 0.132] as const; // half sizes of a melon: long axis x
/** Whole melon: one skin cut into gores, every third one a soft-edged dark stripe. Long axis along x. */
const gores = (dark: boolean) => memo(`gores${dark}`, () => {
  const n = 7, K = 8, w = [0.2, 0.2, 0.34, 0.24, 0.38, 0.24, 0.34, 0.2, 0.2], pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const P = (i: number, a: number) => { const t = (i / K) * Math.PI, c = Math.sin(t); pos.push(-Math.cos(t) * MEL[0], Math.cos(a) * c * MEL[1], Math.sin(a) * c * MEL[2]); const v = new THREE.Vector3(-Math.cos(t) / MEL[0], (Math.cos(a) * c) / MEL[1], (Math.sin(a) * c) / MEL[2]).normalize(); nor.push(v.x, v.y, v.z); };
  for (let s = 0; s < n; s++) {
    const mid = ((s + 0.5) / n) * TAU, step = TAU / n, cols = dark ? 2 : 3, b = pos.length / 3;
    for (let i = 0; i <= K; i++) for (let c = 0; c < cols; c++) {
      const h = w[i]! * step * 0.5 + 0.03, sway = 0.05 * Math.sin(i * 2.3), lo = dark ? mid - h : mid + h, hi = dark ? mid + h : mid + step - h;
      P(i, lo + ((hi - lo) * c) / (cols - 1) + sway);
    }
    for (let i = 0; i < K; i++) for (let c = 0; c < cols - 1; c++) { const a = b + i * cols + c, d = a + cols; if (i) idx.push(a, a + 1, d); if (i < K - 1) idx.push(a + 1, d + 1, d); }
  }
  const g = mesh(pos, idx); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return g;
});
function watermelon() {
  return G((g) => {
    put(g, gores(false), M("leaf"), { at: [0, MEL[1], 0] });
    put(g, gores(true), M("leafDark"), { at: [0, MEL[1], 0] });
    const st = stem(g, 0, 0.036, 0.0085, "honey"); st.position.set(-MEL[0] + 0.006, MEL[1], 0); st.rotation.z = Math.PI / 2;
  });
}
/** Cut melon: `half` = opening half angle; two flat red faces meet in an edge on top, the skin lies on the ground. */
function melonCut(half: number, seg: number, seeds: number, light = false) {
  const K = 12;
  return G((g) => {
    const b = new THREE.Group(); b.position.y = MEL[1]; g.add(b);
    const P = (t: number, a: number, k = 1): V3 => [-Math.cos(t) * MEL[0] * k, -Math.sin(t) * Math.cos(a) * MEL[1] * k, Math.sin(t) * Math.sin(a) * MEL[2] * k];
    const rind = memo(`rind${[half, seg]}`, () => {
      const pos: number[] = [], idx: number[] = [], W = seg + 1;
      for (let i = 0; i <= K; i++) for (let j = 0; j <= seg; j++) pos.push(...P((i / K) * Math.PI, -half + (j / seg) * half * 2));
      for (let i = 0; i < K; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, d = a + W; if (i) idx.push(a, a + 1, d); if (i < K - 1) idx.push(a + 1, d + 1, d); }
      return mesh(pos, idx);
    });
    put(b, rind, M("leaf"));
    for (const s of [-1, 1]) {
      const band = (k0: number, k1: number) => memo(`cut${[half, s, k0, k1]}`, () => {
        const pos: number[] = [], idx: number[] = [];
        for (let i = 0; i <= K; i++) pos.push(...P((i / K) * Math.PI, half * s, k0), ...P((i / K) * Math.PI, half * s, k1));
        for (let i = 0; i < K; i++) { const a = i * 2; const T = (x: number, y: number, z: number) => s < 0 ? idx.push(x, y, z) : idx.push(x, z, y); if (k0 > 0) T(a, a + 2, a + 1); T(a + 1, a + 2, a + 3); }
        return mesh(pos, idx, true);
      });
      put(b, band(0.955, 1), M("leafDark"), { shadow: false }); put(b, band(0.85, 0.955), M("cream"), { shadow: false }); put(b, band(0, 0.85), M("rose"), { shadow: false });
      const n = new THREE.Vector3(0, Math.sin(half), Math.cos(half) * s);
      for (let i = 0; i < seeds; i++) {
        const t = Math.PI * (0.14 + (0.72 * (i + 0.5)) / seeds), p = P(t, half * s, i % 2 ? 0.62 : 0.45);
        const m = put(b, light ? turned("seed0", [[0.0095, 0], [0, 0.0045]], 5) : turned("seed", [[0.0085, 0], [0.006, 0.003], [0, 0.004]], 5), M("charcoal"), { at: [p[0], p[1], p[2]], shadow: false });
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); m.scale.set(0.8, 1, 1.3);
      }
    }
  });
}
const melonSlice = () => melonCut(0.72, 5, 6);
/** Real ribs: every lobe is a round pillow between two deep creases that run from the stem to the base. */
function pumpkin(lobes = 7, tall = 1, c: ColorName = "apricot") {
  return G((g) => {
    const H = 0.205 * tall, seg = lobes * 4;
    const pts: [number, number][] = [[0.07, 0.003], [0.152, 0.04], [0.171, 0.105], [0.143, 0.168], [0.085, 0.203], [0.034, 0.194], [0, 0.17]];
    put(g, turned(`pumpkin${lobes}|${tall}`, pts.map(([r, y]) => [r, (y / 0.205) * H] as [number, number]), seg, (a, i) => {
      const c = Math.abs(Math.sin((a * lobes) / 2)), d = i === 0 || i === 5 ? 0.1 : 0.165; // 0 in the crease, 1 on the back of the lobe
      return [1 - d * (1 - Math.pow(c, 0.65)), (i > 2 && i < 6 ? 0.013 : i < 1 ? -0.002 : 0) * c];
    }), M(c));
    put(g, bent(`pstem${tall}`, [[0, H * 0.82, 0], [0, H * 0.95, 0], [0.008, H + 0.03, 0], [0.034, H + 0.062, 0.004], [0.037, H + 0.064, 0.004]], [0.046, 0.026, 0.018, 0.021, 0], 6, (a, i) => i < 3 ? 1 + 0.12 * Math.cos(a * 3) : 1), M("leafDark", "matte"));
  });
}
function pineapple() {
  return G((g) => {
    const prof: [number, number][] = [[0.052, 0.004], [0.079, 0.03], [0.094, 0.07], [0.1, 0.112], [0.096, 0.154], [0.08, 0.193], [0.05, 0.224], [0.02, 0.236]];
    put(g, pillows("pine", prof, 9, 0.016, true), M("brass"));
    put(g, turned("pinefoot", [[0, 0.002], [0.052, 0.004], [0.076, 0.03]], 9), M("honey"));
    for (const [k, r0, len, up, w] of [[6, 0.03, 0.13, 0.7, 0.054], [6, 0.018, 0.16, 1.08, 0.052], [3, 0.006, 0.17, 1.42, 0.046]] as const)
      for (let i = 0; i < k; i++) { const a = (i / k) * TAU + up * 2; put(g, blade(len, w, up > 1.3 ? 0.05 : 0.24, up < 1 ? 2 : 1, 0.45), M(up > 1 ? "leaf" : "leafDark"), { at: [Math.sin(a) * r0, 0.224, Math.cos(a) * r0], rot: [-up, a, 0], shadow: up > 1 }).rotation.order = "YXZ"; }
  });
}

/** Single products in real shop size: origin at the centre of the underside, front to +Z. */
export const goodsProduce: Record<string, Good> = {
  apple: () => apple(1), appleGreen: () => apple(1, "leaf"), orange: () => orange(1), banana: () => banana(1), grapes: () => grapes(1), carrot: () => carrot(1), broccoli: () => broccoli(1), cabbage: () => cabbage(1),
  watermelon: () => watermelon(), melonSlice, tomato: () => tomato(1), corn: () => corn(1), eggplant: () => eggplant(1), mushroom: () => mushroom(1), pumpkin: () => pumpkin(), pineapple, lettuce: () => lettuce(1), potato: () => potato(1), onion: () => onion(1),
};
/* light versions for the piles: about 40 faces for a round fruit, open underneath, with true ball normals so that they still look smooth */
// (every ring is turned half a step against the next one, which makes a coarse body look round)
const orb = (key: string, pts: [number, number][], seg: number, cy: number, mod?: Mod) => memo(`o:${key}`, () => {
  const g = turned(`o:${key}`, pts, seg, mod, false, 0.5).clone(), p = g.attributes.position!, n = g.attributes.normal!, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i) - cy, p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
});
/** Pale veins drawn on a ball: each path is [up, turn] in radians, thick at its start. */
const veins = (key: string, r: number, cy: number, paths: { w: number; p: [number, number][] }[]) => memo(`veins:${key}`, () => {
  const pos: number[] = [], idx: number[] = [];
  for (const { w, p } of paths) {
    const P = p.map(([e, a]) => new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)));
    P.forEach((v, i) => {
      const side = P[Math.min(i + 1, P.length - 1)]!.clone().sub(P[Math.max(i - 1, 0)]!).cross(v).normalize(), h = (w / 2) * (1 - (0.8 * i) / (P.length - 1)), b = pos.length / 3;
      for (const q of [-h, h]) pos.push(v.x * r + side.x * q, cy + v.y * r + side.y * q, v.z * r + side.z * q);
      if (i) idx.push(b - 2, b - 1, b, b, b - 1, b + 1);
    });
  }
  return mesh(pos, idx);
});
/** Vine leaf with five soft points, flat, stalk end at the origin, growing along +Z. */
const vine = (r: number) => memo(`vine${r}`, () => {
  const o: P2[] = [[0, 0.12], [-0.62, -0.12], [-0.6, 0.42], [-1, 0.72], [-0.52, 1.05], [-0.42, 1.5], [0, 1.85], [0.42, 1.5], [0.52, 1.05], [1, 0.72], [0.6, 0.42], [0.62, -0.12]], pos = [0, 0.1 * r, 0.75 * r], idx: number[] = [];
  for (const [x, z] of o) pos.push(x * r * 0.92, -0.16 * r * (x * x + (z - 0.7) ** 2), z * r);
  for (let i = 0; i < o.length; i++) idx.push(0, 1 + i, 1 + ((i + 1) % o.length));
  return mesh(pos, idx);
});
/** Pointed leaf or stalk from very few faces. */
const flake = (len: number, wid: number) => memo(`flake${[len, wid]}`, () => mesh([0, 0, 0, -wid / 2, wid * 0.22, len * 0.5, 0, wid * 0.05, len * 0.55, wid / 2, wid * 0.22, len * 0.5, 0, -wid * 0.1, len], [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]));
const spike = (r: number, h: number, n = 3, lean = 0.3) => memo(`spike${[r, h, n, lean]}`, () => skin([Array.from({ length: n }, (_, j): V3 => { const a = (j / n) * TAU; return [Math.cos(a) * r, 0, Math.sin(a) * r]; }), [[h * lean, h, 0]]]));
const liteApple = (c: ColorName) => G((g) => {
  put(g, orb("apple", [[0.05, 0.012], [0.0685, 0.052], [0.061, 0.089], [0.034, 0.117], [0, 0.106]], 7, 0.06), M(c));
  put(g, spike(0.0095, 0.042, 3, 0.45), M("walnut", "matte"), { at: [0, 0.105, 0], shadow: false });
  put(g, flake(0.07, 0.044), M(c === "leaf" ? "leafDark" : "leaf"), { at: [0.004, 0.118, 0], rot: [-0.12, 1.1, 0], shadow: false });
});
const sepal = (r: number) => memo(`sepal${r}`, () => mesh([-r, -0.001, 0, 0, 0.002, r, r, -0.001, 0, 0, 0.002, -r], [0, 1, 2, 0, 2, 3]));
const lite: Record<string, Good> = {
  apple: () => liteApple("terracotta"), appleGreen: () => liteApple("leaf"),
  orange: () => G((g) => {
    put(g, orb("orange", [[0.05, 0.014], [0.0675, 0.054], [0.057, 0.094], [0.027, 0.12], [0, 0.124]], 7, 0.062), M("apricot"));
    put(g, star(4, 0.021, 0.009, 0.001), M("leafDark"), { at: [0, 0.1255, 0], shadow: false });
  }),
  tomato: () => G((g) => {
    put(g, orb("tomato", [[0.055, 0.01], [0.0735, 0.044], [0.064, 0.078], [0.034, 0.102], [0, 0.099]], 7, 0.05), M("terracotta"));
    put(g, star(5, 0.054, 0.015, 0.014, 0), M("leafDark"), { at: [0, 0.1075, 0], shadow: false });
    put(g, spike(0.009, 0.03, 3, 0.4), M("leafDark"), { at: [0, 0.106, 0], shadow: false });
  }),
  onion: () => G((g) => {
    put(g, orb("onion", [[0.045, 0.012], [0.068, 0.048], [0.056, 0.084], [0.026, 0.112], [0.012, 0.13]], 7, 0.052), M("rose"));
    put(g, bent("oneck0", [[0, 0.118, 0], [0.007, 0.152, 0]], [0.0135, 0.0105], 4), M("sand", "matte"));
    put(g, sepal(0.011), M("sand", "matte"), { at: [0.007, 0.1515, 0], shadow: false });
  }),
  potato: () => G((g) => {
    put(g, orb("potato", [[0.056, 0.01], [0.081, 0.042], [0.067, 0.079], [0.034, 0.102], [0, 0.107]], 7, 0.05, (a, i) => [(1 + 0.05 * Math.sin(a * 3 + i)) * (Math.abs(Math.cos(a)) * 0.3 + 0.8), 0]), M("honey", "matte"));
    for (const [x, y, z] of [[0.03, 0.1055, 0.014], [-0.036, 0.1045, -0.004]] as const) put(g, sepal(0.009), M("walnut", "matte"), { at: [x, y, z], rot: [0.1, 0.4, -x * 9], shadow: false });
  }),
  mushroom: () => G((g) => {
    put(g, orb("mcap", [[0.063, 0.048], [0.054, 0.084], [0.027, 0.106], [0, 0.112]], 7, 0.04), M("linen"));
    put(g, turned("mgill0", [[0, 0.052], [0.062, 0.0485]], 7), M("sand", "matte"), { shadow: false });
    put(g, turned("mstem0", [[0, -0.004], [0.027, 0], [0.023, 0.052]], 5), M("cream"));
  }),
  cabbage: () => G((g) => {
    put(g, orb("cabbage", [[0.104, 0.085], [0.093, 0.14], [0.055, 0.181], [0, 0.196]], 8, 0.092), M("sage"));
    // a leaf folded over the head shows its veins; the outer leaves hug it
    put(g, veins("cab", 0.1055, 0.093, [{ w: 0.026, p: [[0.35, 0], [0.8, 0], [1.25, 0], [1.45, 2.6], [1.1, 3.1]] }, { w: 0.013, p: [[0.72, 0.04], [0.85, 0.7], [0.72, 1.1]] }, { w: 0.013, p: [[0.72, -0.04], [0.85, -0.7], [0.72, -1.1]] }, { w: 0.012, p: [[1.18, 0.1], [1.15, 1.4], [0.95, 1.8]] }, { w: 0.012, p: [[1.18, -0.1], [1.15, -1.4], [0.95, -1.8]] }]), M("cream"), { shadow: false });
    for (let i = 0; i < 4; i++) petal(g, { r: 0.106, cy: 0.1, turn: (i / 4) * TAU + 0.78, size: [0.98, 0.95], up: -0.12 + (i % 2) * 0.14, lean: 0.006, curl: 0.016, n: 8, c: "leaf", back: false });
  }),
  lettuce: () => lettuce(0),
  broccoli: () => G((g) => {
    put(g, turned("bstem0", [[0.032, 0], [0.052, 0.1]], 5), M("sage"));
    const lump = orb("blump", [[0.054, -0.026], [0.05, 0.022], [0, 0.05]], 6, 0, (a) => [1 + 0.06 * Math.sin(a * 3), 0]);
    put(g, turned("bcore", [[0.082, 0.1], [0, 0.135]], 5), M("leafDark"));
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.2; put(g, lump, M("leafDark"), { at: [Math.cos(a) * 0.063, 0.112 + (i % 2) * 0.012, Math.sin(a) * 0.063], rot: [Math.sin(a) * 0.6, i, -Math.cos(a) * 0.6] }); }
    put(g, lump, M("leafDark"), { at: [0, 0.148, 0], scale: 1.15 });
  }),
  carrot: () => G((g) => {
    put(g, bent("carrot0", [[0, 0.047, -0.146], [0, 0.046, -0.115], [0, 0.034, 0.01], [0, 0.012, 0.15]], [0.024, 0.046, 0.034, 0], 6), M("apricot"));
    for (const [a, l, w, up] of [[0.32, 0.13, 0.08, 0.6], [-0.4, 0.12, 0.07, 0.35]] as const) put(g, frond(l, w), M("leaf"), { at: [0, 0.05, -0.132], rot: [-up * 0.3, Math.PI + a, 0], shadow: false });
  }),
  corn: () => G((g) => {
    const prof: [number, number][] = [[0.05, -0.085], [0.053, -0.035], [0.052, 0.015], [0.044, 0.065], [0.028, 0.11], [0.006, 0.144]];
    put(g, pillows("corn0", prof, 8, 0.0085, false, 3, 9), M("brass"), { at: [0, 0.055, 0], rot: [Math.PI / 2, 0, 0] });
    const husk = memo("husk0", () => mesh([-0.03, 0.045, -0.15, 0.03, 0.045, -0.15, -0.054, 0.04, -0.055, 0.0, 0.066, -0.06, 0.054, 0.04, -0.055, 0, 0.118, 0.055, 0, 0.0, 0], [0, 2, 3, 0, 3, 1, 1, 3, 4, 2, 5, 3, 3, 5, 4]));
    const inner = memo("husk1", () => { const h = husk.clone(), ix = h.index!.array as Uint16Array, r: number[] = []; for (let i = 0; i < ix.length; i += 3) r.push(ix[i]!, ix[i + 2]!, ix[i + 1]!); const p = h.attributes.position!; return mesh(Array.from(p.array).map((v, i) => i % 3 === 1 ? v - 0.002 : v), r.slice(9)); });
    for (const a of [1.35, -1.35, 0]) { put(g, husk, M("leaf"), { at: [0, 0.055, a ? 0 : -0.03], rot: [0, 0, a], scale: a ? 1 : [1, 1, 0.75] }); if (a) put(g, inner, M("leaf"), { at: [0, 0.055, 0], rot: [0, 0, a], shadow: false }); }
    put(g, bent("cstalk0", [[0, 0.05, -0.185], [0, 0.055, -0.14]], [0.015, 0.04], 5), M("leafDark", "matte"));
  }),
  eggplant: () => G((g) => {
    put(g, bent("eggplant0", [[0.006, 0.045, -0.1], [-0.002, 0.05, -0.035], [0, 0.06, 0.045], [0.009, 0.06, 0.112], [0.012, 0.06, 0.142]], [0.031, 0.047, 0.061, 0.045, 0], 7), M("charcoal", "gloss"));
    put(g, star(5, 0.052, 0.036, 0.062, 0.016), M("leaf"), { at: [0.0065, 0.0455, -0.116], rot: [-Math.PI / 2, 0.1, 0], shadow: false });
    put(g, bent("estem0", [[0.007, 0.045, -0.11], [0.022, 0.062, -0.158]], [0.015, 0.014], 4), M("leaf"));
  }),
  banana: () => G((g) => {
    const line: V3[] = [0.02, 0.42, 0.76, 1].map((k) => { const a = -0.35 + k * 1.72; return [0, 0.128 - (1 - Math.cos(a)) * 0.128, -0.03 + Math.sin(a) * 0.2 + k * 0.025]; });
    const finger = bent("banana0", line, [0.016, 0.035, 0.032, 0.011], 5), end = line[3]!, dir = new THREE.Vector3(...end).sub(new THREE.Vector3(...line[2]!)).normalize();
    for (let i = 0; i < 4; i++) {
      const u = (i / 3) * 2 - 1, f = new THREE.Group();
      f.rotation.set(0, u * 0.66, u * -0.12); f.position.set(u * 0.026, Math.abs(u) * -0.005, 0.02 - Math.abs(u) * 0.012); f.scale.setScalar(1 - Math.abs(u) * 0.05); g.add(f);
      put(f, finger, M("brass"));
      put(f, spike(0.0115, 0.01, 4, 0), M("walnut", "matte"), { at: end, shadow: false }).quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    }
    put(g, bent("bcrown0", [[0, 0.114, -0.045], [0, 0.128, -0.078], [0, 0.15, -0.115]], [0.038, 0.026, 0.02], 5), M("brass"), { shadow: false });
    put(g, spike(0.02, 0.006, 5, 0), M("walnut", "matte"), { at: [0, 0.149, -0.114], rot: [-1.0, 0, 0], shadow: false });
  }),
  grapes: () => G((g) => {
    const b = orb("berry", [[0.035, -0.0155], [0.0295, 0.0215], [0, 0.0365]], 7, 0);
    for (const [i, p] of ([[-0.066, 0.036, -0.046], [0.066, 0.036, -0.044], [-0.04, 0.038, 0.022], [0.042, 0.038, 0.024], [0, 0.036, 0.08], [-0.036, 0.084, -0.036], [0.036, 0.086, -0.038], [0, 0.082, 0.022], [0.002, 0.04, 0.135]] as V3[]).entries()) put(g, b, M("lilac"), { at: p, scale: 0.98 + (i % 3) * 0.05, rot: [-0.08, i, 0] });
    put(g, bent("gstem0", [[0, 0.08, -0.07], [0.004, 0.108, -0.1], [0.02, 0.116, -0.128]], [0.007, 0.008, 0.009], 3), M("walnut", "matte"), { shadow: false });
    put(g, vine(0.062), M("leaf"), { at: [0.012, 0.118, -0.112], rot: [0.12, 0.75, 0], shadow: false });
  }),
};
/** Light versions, used where many lie together. */
export const pileProduce = lite;

/* ------------------------------------------------------------------ joinery */
type P2 = [number, number];
/** Polygon with its corners rounded off (`seg` points more per corner). */
const round = (pts: P2[], r: number | number[], seg = 2): P2[] => pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length]!, b = pts[(i + 1) % pts.length]!, rr = typeof r === "number" ? r : r[i]!;
  if (rr <= 0) return [p];
  const to = (q: P2): P2 => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(rr, d * 0.49) / d; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }, A = to(a), B = to(b);
  return Array.from({ length: seg + 1 }, (_, j): P2 => { const t = j / seg, u = 1 - t; return [u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]; });
});
/** Board with a soft edge: outline (counter-clockwise) in the plane of the board, `t` thick, centred. axis = the way it is thick. */
const plate = (key: string, line: P2[], t: number, e: number, axis: "x" | "z", back = true) => memo(`plate:${key}`, () => {
  const n = line.length, ins = line.map((p, i): P2 => {
    const a = line[(i + n - 1) % n]!, b = line[(i + 1) % n]!, d1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, d2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
    let nx = -(p[1] - a[1]) / d1 - (b[1] - p[1]) / d2, ny = (p[0] - a[0]) / d1 + (b[0] - p[0]) / d2; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    return [p[0] + nx * e, p[1] + ny * e];
  });
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const v = (p: P2, w: number, no: V3) => { if (axis === "z") { pos.push(p[0], p[1], w); nor.push(...no); } else { pos.push(w, p[1], p[0]); nor.push(no[2], no[1], no[0]); } return pos.length / 3 - 1; };
  const tri = (a: number, b: number, c: number) => axis === "z" ? idx.push(a, b, c) : idx.push(a, c, b);
  const out = line.map((p, i): P2 => { const q = ins[i]!; return [(p[0] - q[0]) / e, (p[1] - q[1]) / e]; });
  const ring = (L: P2[], w: number, z: number) => L.map((p, i) => { const o = out[i]!, k = Math.sqrt(1 - z * z); return v(p, w, [o[0] * k, o[1] * k, z]); });
  const rings = [ring(ins, -t / 2, -0.92), ring(line, -t / 2 + e, -0.25), ring(line, t / 2 - e, 0.25), ring(ins, t / 2, 0.92)];
  for (let r = back ? 0 : 1; r < 3; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = rings[r]!, B = rings[r + 1]!; tri(A[i]!, A[j]!, B[i]!); tri(A[j]!, B[j]!, B[i]!); }
  const faces = THREE.ShapeUtils.triangulateShape(ins.map((p) => new THREE.Vector2(...p)), []);
  for (const s of back ? [1, -1] : [1]) { const c = ins.map((p) => v(p, (s * t) / 2, [0, 0, s])); for (const [a, b, d] of faces as [number, number, number][]) s > 0 ? tri(c[a]!, c[b]!, c[d]!) : tri(c[a]!, c[d]!, c[b]!); }
  const g = mesh(pos, idx); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return g;
});
/** Moulding: an open or closed line pushed out along x ("x": points are [z, y]) or along y ("y": points are [x, z]). Centred on the length. */
const strip = (key: string, line: P2[], len: number, axis: "x" | "y", flat = false) => memo(`strip:${key}`, () => {
  const pos: number[] = [], idx: number[] = [];
  for (const s of [-0.5, 0.5]) for (const p of line) axis === "x" ? pos.push(s * len, p[1], p[0]) : pos.push(p[0], s * len, p[1]);
  for (let i = 0; i + 1 < line.length; i++) idx.push(i, i + 1, i + line.length, i + 1, i + line.length + 1, i + line.length);
  return mesh(pos, idx, flat);
});
/** Upright boards side by side, each with rounded long edges. Front only, face at z = 0. */
const boards = (w: number, h: number, n: number) => strip(`boards${[w, h, n]}`, Array.from({ length: n }, (_, i): P2[] => { const a = -w / 2 + (i * w) / n, b = a + w / n; return [[a + 0.004, -0.014], [a + 0.016, 0], [b - 0.016, 0], [b - 0.004, -0.014]]; }).flat(), h, "y");

/** Wooden bin with a thick rolled rim and a scooped front, so that the fruit shows and spills. Front face at z = 0, going back. */
const BIN = { d: 0.42, h: 0.135, t: 0.034, dip: 0.03 } as const;
const bin = (w: number) => memo(`bin${w}`, () => {
  const { d, h, t, dip } = BIN, R = 0.05;
  const ring = (ins: number, y: number, rim: number): V3[] => {
    const X = w / 2 - ins, Z = d / 2 - ins, r = Math.max(0.02, R - ins * 0.7), o: V3[] = [], z0 = d / 2;
    o.push([X, y, Z - r - z0], [X - r, y, Z - z0], [(X - r) * 0.55, y - dip * 0.55 * rim, Z - z0], [0, y - dip * rim, Z - z0], [-(X - r) * 0.55, y - dip * 0.55 * rim, Z - z0], [-X + r, y, Z - z0]);
    o.push([-X, y, Z - r - z0], [-X, y, -Z + r - z0], [-X + r, y, -Z - z0], [X - r, y, -Z - z0], [X, y, -Z + r - z0]);
    return o;
  };
  return skin([ring(0.002, 0, 0), ring(0, h - 0.014, 1), ring(0.009, h, 1), ring(t - 0.004, h - 0.004, 1), ring(t, 0.05, 0)]);
});
/** Height of what lies under the visible goods: a rounded mound, higher towards the back. Bin space: z from 0 (front) to -d. */
export const heapY = ({ w, heap: [lo, hi] }: { w: number; heap: Heap }, x: number, z: number) => {
  const { d, t } = BIN, u = Math.min(1, Math.abs(x) / (w / 2 - t)), v = Math.max(-1, Math.min(1, (z + d / 2) / (d / 2 - t))), k = v + 0.12;
  return lo + (hi - lo) * (1 - u ** 4) * (1 - Math.min(1, (k * k) / (k > 0 ? 1.25 : 0.78)));
};
/** The mound with knobs (or furrows for long goods), so that a gap reads as more of the same goods in the shade. */
const heap = (b: { w: number; heap: Heap }) => memo(`heap${[b.w, b.heap]}`, () => {
  const { d, t } = BIN, X = b.w / 2 - t, Z = d / 2 - t, pos: number[] = [], nor: number[] = [], idx: number[] = [], [, , size, amp] = b.heap, rows = size > 0, nx = Math.round((X * 2) / Math.abs(size)) * 2, nz = rows ? 4 : 2;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = ((i / nx) * 2 - 1) * X, z = ((j / nz) * 2 - 1) * Z - d / 2, knob = rows ? (i + j) % 2 : i % 2;
    pos.push(x, heapY(b, x, z) + amp * (knob ? 0.5 : -0.5), z);
    if (knob) nor.push(0, 0.78, -0.62); else nor.push(0, -0.25, -0.97); // turned away from the light: all of it lies in the shade of the goods, the hollows most
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, c = a + nx + 1; if ((i + j) % 2 && rows) idx.push(a, c, c + 1, a, c + 1, a + 1); else idx.push(a, c, a + 1, a + 1, c, c + 1); }
  const g = mesh(pos, idx); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return g;
});
/** Price card in the look of bits.priceTag at an eighth of its triangles. Lies on a sloped rail: back at z = 0. */
function tag(parent: THREE.Object3D, at: V3, tilt: number, c: ColorName) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.x = tilt; parent.add(g);
  const card = (w: number, h: number, t: number, c1: number) => memo(`card${[w, h, t]}`, () => {
    const L: P2[] = [[-w / 2 + c1, -h / 2], [w / 2 - c1, -h / 2], [w / 2, -h / 2 + c1], [w / 2, h / 2 - c1], [w / 2 - c1, h / 2], [-w / 2 + c1, h / 2], [-w / 2, h / 2 - c1], [-w / 2, -h / 2 + c1]], pos: number[] = [], idx: number[] = [], n = c1 ? 8 : 4, P = c1 ? L : ([L[0]!, L[1]!, L[4]!, L[5]!] as P2[]);
    for (const z of [0, t, t]) for (const p of P) pos.push(p[0] * (z ? 0.97 : 1), p[1] * (z ? 0.95 : 1), z);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, j, n + i, j, n + j, n + i); }
    for (let i = 1; i < n - 1; i++) idx.push(2 * n, 2 * n + i, 2 * n + i + 1);
    return mesh(pos, idx);
  });
  put(g, card(0.2, 0.1, 0.014, 0.012), M("porcelain"), { shadow: false });
  put(g, card(0.056, 0.104, 0.0175, 0), M(c), { at: [-0.07, 0, 0], shadow: false });
  const bar = (w: number, h: number) => memo(`bar${[w, h]}`, () => mesh([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], [0, 1, 2, 0, 2, 3]));
  put(g, bar(0.078, 0.02), M("charcoal"), { at: [0.03, 0.015, 0.0148], shadow: false });
  put(g, bar(0.046, 0.011), M("stone"), { at: [0.014, -0.021, 0.0148], shadow: false });
}
/** One bit per face of a finished piece: 1 = some camera above the floor can see it. Baked offline from 150 directions. */
const SEEN: Record<"stand" | "island", { sum: number; bits: string }> = {
  stand: { sum: 175338.15, bits: "/P/////////////////////3//8899wPACP///f///z//88QM////////P//3/hz///7/3/8///fHXH///v///j//28HM///8////H/+zyr////z///8//8PIP////P///y9/19hf/3/8////Pv/TwAz/P////////8PEDP//////////88AM/////////3/jxQx/v////////+PHzP//////////0/dMf///////w/8/////4f///////Pvv///v/j//////8D/////////////////37///vP8Pz8/Pz8/Pz8////P/8f/z+7/////AOB//wD/////////////////////ApgjyGPg3nn8gP/w//8H/PTf//sP/of9Af8Hf/yf//efAJ/m8f8/AEbwf///AzjAf/BDXIAf/C+/IMA+8C/+wQ/w4A94ACRwHv75Bwf+3N//D/r8////3xf4////P/j+////fwCe//f//u7+///////n/5+Z/f/f3/bt27N9+b9/BKAD7PCZnT+w+2dGBuzuH9n9s7t/ZoBv2/99//f///6f/+Gf/3mf//mf//mf//nHf/79Yx7/mcd/5vGfefxnHvyZh3/m4Z954Gce/pmHf+bhn3n4Zx7+ief///////8fMzd+//////37HzMw/uz+/+99/w/8wP//v/+AX/77f3+QH//f//87wP/6f//Bf/z///sH/uH///8XENt/++cPcAL68N8fwMJ//J8/AKD//J//AT/x9//+6Iv9MT/+gQ/U///7+7//////FwRad37uq/v8////X//7////v6r+/////333//////A//v///8X9/////+///////98d/PNP/t+/4Bv/+/9/gD//9///oA/+9///AR/w////A3rw////BwV+h///D/zgPv/vH3TR/v9/P/AC/N//EMAf+Xf//wPo6/3//wXA9aP/x/+AP//n///8z////+///P///1/R//////+/+/////9//P/////r//////9x/////////////////////x/mb/9fYZ7+////H/h/APh/AP//IOD/HvhvAPn/APz/APn3Avx/APD/APB+APg/APn/AAt8AOB/IPu/BvAN4P///P//H0D/AMBNIP+f7P//B/n/AuB/IP//6P//J3v+Jv//5Pv/P///p/v/////7///H+j/4///JP//5///Buj/4///BMCAAAAIwIAADAjAgCAcC8aBfvz53////f/f///879////3/3/9/eP7l54fff37++JHBh4cHXx76+/nr/6/n/35+efjv56+fF57xH/5n/v0P+Oc//v8HP/z///8/+K/+/99/0f//////4L/+//9/wEd8+X//4An6w3/80Rnt+3/+g3/wL//3H/jH//7/P/Cv////Hx/QF////wP+//P/f0AP//n///////////3+//////+//////3f9/////78r/v///x/8///////s7//g////L/z/////////9sW3Lr71vz6L//3/j+Bb///////v/wG+9f9t////f7zPz/3O/////38MzPj//x//9/9/QcT//38AxP//fwCA/59/QcH//39Axf3/f0HE//9/QMXx/39Bxf//f0HE//9/QMX9/3/gwAYGfPjhBxv8oPlAmJ//////////+////3/+/////3/+5////////////38AAhAYwAMABgODhcAD4AHAwf8RePB/Cg+AB8ADYIbxwPwBPAAgB0QAEgAFABjABTj7//9/dwBgviCkAAw/+MwPn6j+QIAeQ/gBEH/wGR8+Vf0BAPjA8AMubiAzL3yo8gMA+wXgB3DwwWd++ET3BwD+K8APQNyDz/zwCepPAMAHgBzwAAOaeeEDnB8A+AYMP8DjAz6Dw4eqPwDwXwBuAAcefOaHD3B/cOC/O/yAzx/4zA6fqv7AwH93+MGff/CZHT7V/cGB/+7wAz7/4DM+fKr6AwD58eEHf/7BZ3b4VPfH+X////////////////v/X8//////9///////////////X0X+P/7///////8f9P///////////////////////78p8v/77/7///8f8zn+7//9/v//H/iBHwN+4MeBP/hx4Id+DPiHHw/+4c+BH/z54Q/+Pv6nv59/+O/nH/z76Z/7fvyHP5//+e/nf/773fGX+////wP88T/+7wFU/s///w9+4H/2zx/QB////z/g4v79319wff9////gu/j//v+Bd/F3//8P+C////8XfNf//v8P/vv////f9///////+P//////Xfn/////4///////x///////7+7/////f/f///////7/////P/f/v//////+f/Fh/f/v//8H8NNf//98wNP9///v/wF8+f///3/8//////9/9P//////f8Bl/++P/XGAwf3///9/AfV3///+T8E//////3+A1/3///9/8Mf/////f8Bl/93//3/w//////9//OP/////f/H//////3/x//////9/UP///////0P///////9R/f//////3X3eWXjd+ecfZ99h399/3/n33/f/f/d////5/+f////3l/92AQAAAPAHDAV/5v/tGQK+3wAAAAAAAID+z3+M3/////9v/Pv4559//vnx/7//8f////75///////////n4X+//7//q/+///7////hhR944OCAHnDgAQAcfgB+/hkcYAEGDlT4AQcJfsCBg+/Hn+GBOwDg4IEfcJDgBxw4eH/4GR54AQAORugBBx1+wIGH/+efwYF/fuDljx8Q+OEHFH74eYABXPHjB1/++QGHH37AwYH/x5/hhX948OWfH3D44QccPnh+/Ble+IcHX/75AZc/fsDhh//nn8GVf37w5Y8fcPnjFxx+OH7+GXewGwD4XwD4TxD7n3///18AuwGA/wXg/h9b+x+3/1+wOwDw/wH7/wX7/x3//x8AGwCh/wAF7gQHEAC33xkAGwCw/wGA/wQATwAzvxEAAQCgfQBgBgEA8B+z+18AuwGg/x8g/38A+18z/18QEYH7/5///////1///18QEwHw/x/7/1///3/3/18QGQDx/wH//wH//x///10QEQGw/z/7/3///3///18QEQH4/xv7/x///1///1+xu5H7/z///3///0X//x+c/////3b///+Bf8Af+OEB/8A/wAER/oN/gAcD/AP/AAYA+Af+B+6A8B38Azw8wB/oA9iTwv/wP/T/wX/4H/4HCP/DP/CfF/6D/+F/L/wH/8B/H/gH/uH/vvA//I//feAf+Af++8L/+B/9/3Pn0H0M//h4yfsrHgnh/7/+//8//voHSJb4uO9nHB8/uPPndzz++b+///f/Q/9QyBtX97wM5+sPd/78js9//P57/v//4N8Z+PP/PlznfOjnT4+f6/D/3/////9//asnZv7HV/OS4f+88fd7Pv///////f+/f//nz/n4fvgD9JfH/37P5/9///+P///17//8eT/fD3+G/vP43+/5/P///////7/+/Z9/5+/74c/6Tx7/+z2f//////P//9e///P//30///n+zf8/v//z///////////3cM74v+/3P1/q+f/vtz/+//f////////+z391/////yf+v/4f/+H/cDf+////7////x/8g///x//9/wf8vH8v4IH9/4EXcPBf/N7ff/j///+D/8b/D/wfeX7gw//vDbzCzwfwAQ//v////x/+/////////////////////8///f////////////////9/9/9vv/re////////////////////////////AdL/////////////////////////////////////////////////////Pw==" },
  island: { sum: 48734.29, bits: "/////////wAAAAAAAAAAAP///////////////////////wAAAAAAAAAAAP///////////////////////wAAAAAAAAAAAAAAAAAAAAAAAAAAAP////////////////////////////////////////////////////////////////////////8///z/////////P//8////////////////////////////////////////////////GNABAF3V1R3cRf//////4///////////////////////9///ff8QAAAERRAHwPPD/g8ADwAAAAAAADC8P4D/AMADAAAAAAAAAAAAAAABBQAqBv7////////////////n/9//n///////////////////////////////+////0Hh////B4X///8fAP7//38A+P///wHg////B4T///8fAP6//3/4H/D//xVx+B/0B/xhfpj//4f/YX74/7/5b/6Df+YD+L/2f9of9tf/aX/4H/7/H/j3/////v//////////////////D+D////////////wH9j//////////78D+SD+3///////+f/5//n/+f/5//n/+f/5//m/+f/5//m/+L/5v/n/+f/5//j////////////////////////HAbJfA+YRfsghh+NzjPHHP7zxwvsvhPd5gB8G3PHH/////8+PAP8L/P///////wdQAFjy//////////8LDQDAgP/+///44dj/H/SX/f9/9F//997Rf/D/////Gf4H4Of//x+A/+Dn//8X/v///9f/efA//j/8//3//eP98f3/+f/9/7v//wFg8f/////9lwMAAIDg4+fv///nAQD+/////////w846H9m4P///////////////////////w0A+v9n/v////////////////////+6/3cEAOB/5qf//////////////////////////////////9///////////9//33/m8Z958FcAX1cBVAH95v//////////////////////////////////d6ebH1RBVRERBYD///////////////////////////////////9/d7q5QRUUAHwQfPz///7f//////////////////////////////+XYwe7/////////////////////////////////////////////////1/9/////////////9/////////v//////fn/v/////+/////9/f/////7///////////////z/+/////3/f5f/////++P//////5/////////////////////////////////////////+P////////////P/z/P/3///////////////////s///sfw/gPP4AAgAIAwP///zPw////////////////////////v52fHwAgqooCwPz////h8///////////////////////P5+bHQAAAAAAAPz//s/ww/n/////////////////////v5udH6iCoKoAAADA/v////z8//z//////////////////////////////7/c/LPL//////v/0QIzT+4MEP3/317//////////////zM3/QMAACAAhN3L8P//////////////////+f8BAAANwAAAoE8A/////////+///P3////////////////////////////////P///f/////////////////////////////////+/8/////////////////////////////wM=" },
};
/** Leaves out the faces that lie inside the piles. If a shape was changed after baking, everything stays. */
function prune(g: THREE.Group, { sum, bits }: { sum: number; bits: string }) {
  const ms = g.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh); let s = 0, n = 0;
  for (const m of ms) { const a = m.geometry.attributes.position!.array; n += a.length / 9; for (let i = 0; i < a.length; i++) s += Math.abs(a[i]!); }
  if (Math.abs(s - sum) > 0.1 || Math.ceil(n / 8) !== (bits.length / 4) * 3 - (bits.match(/=*$/)?.[0].length ?? 0)) return;
  const on = atob(bits); let f = 0;
  for (const m of ms) {
    const c = m.geometry.attributes.position!.count / 3, keep: number[] = [];
    for (let i = 0; i < c; i++, f++) if (on.charCodeAt(f >> 3) & (1 << (f & 7))) keep.push(i);
    const o = new THREE.BufferGeometry();
    for (const k of ["position", "normal", "uv"]) { const a = m.geometry.attributes[k]!, w = a.itemSize * 3, d = new Float32Array(keep.length * w); keep.forEach((i, j) => d.set((a.array as Float32Array).subarray(i * w, i * w + w), j * w)); o.setAttribute(k, new THREE.BufferAttribute(d, a.itemSize)); }
    m.geometry = o;
  }
}

/* ------------------------------------------------------------------ the stand */
const TILT = 0.3, W = 4.7;
/** front edge of each step: [y, z] */
export const STEPS: P2[] = [[0.4, 0.735], [0.7, 0.285], [1.0, -0.165]];
/** [height at the walls, height in the middle, size of the knobs (negative: furrows), their height] */
export type Heap = [number, number, number, number];
export interface Bin { good: string; step: number; x: number; w: number; turn: number; fill: ColorName; tag: ColorName; heap: Heap }
const row = (step: number, list: [string, number, number, ColorName, ColorName, Heap][]): Bin[] => {
  const free = W - 0.2 - list.reduce((a, b) => a + b[1], 0), gap = free / (list.length + 1); let x = -(W - 0.2) / 2;
  return list.map(([good, w, turn, fill, tagC, h]) => { x += gap + w / 2; const b: Bin = { good, step, x: +x.toFixed(3), w, turn, fill, tag: tagC, heap: h }; x += w / 2; return b; });
};
export const BINS: Bin[] = [
  ...row(0, [["potato", 0.8, 0.02, "honey", "honey", [0.07, 0.125, 0.17, 0.03]], ["apple", 0.84, -0.02, "terracotta", "terracotta", [0.075, 0.13, 0.15, 0.03]], ["cabbage", 0.98, 0.012, "leaf", "leafDark", [0.05, 0.1, 0.2, 0.03]], ["carrot", 0.88, -0.015, "apricot", "apricot", [0.085, 0.135, -0.09, 0.012]], ["onion", 0.74, 0.025, "rose", "rose", [0.075, 0.13, 0.15, 0.03]]]),
  ...row(1, [["broccoli", 1.0, -0.015, "leafDark", "leafDark", [0.05, 0.1, 0.16, 0.035]], ["banana", 1.1, 0.012, "brass", "brass", [0.06, 0.1, -0.07, 0.012]], ["eggplant", 1.06, -0.012, "charcoal", "lilac", [0.07, 0.12, -0.12, 0.014]], ["mushroom", 0.88, 0.02, "sand", "sand", [0.075, 0.13, 0.15, 0.03]]]),
  ...row(2, [["tomato", 0.8, 0.02, "terracotta", "terracotta", [0.075, 0.13, 0.16, 0.03]], ["appleGreen", 0.8, -0.015, "leaf", "leaf", [0.075, 0.13, 0.15, 0.03]], ["orange", 0.8, 0.015, "apricot", "apricot", [0.075, 0.13, 0.15, 0.03]], ["grapes", 0.92, -0.02, "lilac", "lilac", [0.065, 0.11, 0.15, 0.025]], ["corn", 0.92, 0.02, "brass", "brass", [0.07, 0.12, -0.11, 0.014]]]),
];
/** x, y, z, turn, tilt x, tilt z, size of every product in its bin: settled so that each one touches what it lies on. */
const PILES: number[][] = [
  [-.315, .097, -.345, 5.886, .015, -.3, 1.221, .315, .095, -.331, 5.843, .378, .229, 1.225, -.315, .113, -.044, 3.655, .4, .3, 1.248, .315, .113, -.044, 2.551, .4, -.3, 1.176, .242, .117, -.187, 6.189, -.212, .203, 1.189, -.242, .106, -.195, 3.085, .178, -.029, 1.201, .144, .099, -.044, 5.828, -.253, .3, 1.319, -.144, .108, -.33, 5.894, -.285, -.27, 1.295, .12, .095, -.339, 2.982, -.154, -.159, 1.225, -.144, .101, -.043, 1.999, .366, -.248, 1.193, .073, .126, -.181, 3.563, .399, -.296, 1.287, -.088, .169, -.183, 1.788, -.158, -.108, 1.244, -.001, .13, -.011, 1.974, .086, .3, 1.237, .023, .191, -.335, 1.869, -.3, -.142, 1.306, .14, .209, -.136, 3.508, .04, .005, 1.23, -.18, .196, -.089, 4.948, .301, .072, 1.198, -.282, .225, -.025, 4.722, .318, -.3, 1.259],
  [.343, .122, -.043, 2.734, .6, -.4, 1.203, .35, .099, -.339, 5.462, .489, .05, 1.17, -.335, .124, -.04, 2.759, .6, -.268, 1.156, -.332, .092, -.339, 5.138, -.02, -.26, 1.163, .309, .189, -.195, 3.77, .6, -.399, 1.136, -.298, .164, -.188, 2.524, .595, .4, 1.191, .181, .102, -.339, 5.255, .144, -.027, 1.129, -.175, .11, -.041, 3.368, .6, .38, 1.147, .167, .109, -.04, 2.891, .587, -.328, 1.195, -.174, .102, -.332, .303, .001, -.001, 1.125, .154, .177, -.197, 4.978, .6, .393, 1.175, -.142, .15, -.193, 1.34, .6, -.4, 1.129, -.021, .098, -.041, 2.596, .485, -.076, 1.186, -.003, .225, -.159, 1.567, -.066, .204, 1.151, .005, .103, -.339, 1.926, -.025, .079, 1.126, -.105, .179, -.006, 6.027, .415, -.298, 1.141, -.07, .224, -.358, 4.741, .247, -.399, 1.177, .085, .172, 0, 5.025, .23, -.331, 1.129, .23, .155, 0, .337, .445, -.054, 1.12, .092, .226, -.322, 2.992, .408, -.088, 1.176, -.249, .165, 0, 2.295, -.141, .289, 1.189, .371, .226, -.005, 2.67, -.001, .062, 1.146],
  [-.361, .071, -.291, .845, -.054, -.007, 1.069, -.12, .087, -.304, 2.487, -.043, .006, 1.117, .135, .086, -.302, 3.933, .013, -.001, 1.08, .358, .077, -.284, 1.12, .153, .15, 1.086, -.332, .132, -.11, 1.694, .5, .3, 1.073, -.098, .133, -.07, 1.527, .5, .284, 1.105, .137, .129, -.092, 1.809, .471, .248, 1.08, .372, .243, -.07, .023, .36, -.151, 1.118, .017, .266, -.187, 4.802, .01, .221, 1.055, .269, .267, -.38, 4.825, .001, -.176, 1.042],
  [-.374, .098, -.217, -.12, -.084, 0, 1.119, -.279, .125, -.225, -.116, -.199, 0, 1.083, -.16, .127, -.226, .059, -.118, 0, 1.155, -.037, .129, -.232, -.058, -.152, 0, 1.088, .061, .128, -.229, -.119, -.128, 0, 1.138, .178, .127, -.227, -.058, -.124, 0, 1.135, .283, .121, -.218, -.12, -.163, 0, 1.133, .374, .106, -.195, -.12, .154, 0, 1.177, -.35, .144, -.095, -.046, .172, 0, 1.168, -.22, .14, -.123, .04, .298, 0, 1.111, -.101, .14, -.134, -.028, .297, 0, 1.081, .003, .148, -.095, .003, .3, 0, 1.062, .107, .136, -.095, -.12, .3, 0, 1.062, .221, .145, -.127, -.12, .299, 0, 1.152, .34, .15, -.095, .12, .257, 0, 1.089, -.034, .187, -.034, .3, .3, 0, 1.054],
  [-.295, .102, -.34, .743, .413, -.069, 1.196, .294, .106, -.356, .956, .049, .6, 1.146, -.294, .117, -.146, 1.243, .699, .6, 1.182, .294, .118, -.159, .434, .685, .6, 1.151, .31, .155, -.024, 5.704, .59, -.552, 1.207, -.259, .215, -.024, 4.99, .7, -.6, 1.173, -.212, .145, -.242, .159, .686, -.433, 1.146, .204, .132, -.232, 4.202, .237, -.356, 1.144, .165, .114, -.106, 6.147, .58, .473, 1.131, -.152, .203, -.129, 1.128, .7, .6, 1.181, .142, .134, -.34, 5.252, .7, .358, 1.163, -.063, .196, 0, .832, .7, -.253, 1.2, .071, .146, -.213, 4.509, .53, -.599, 1.15, -.063, .233, -.25, 5.513, .509, -.295, 1.196, .092, .213, 0, .055, .574, -.594, 1.135, .325, .184, -.219, 4.102, .021, -.002, 1.176, .182, .229, -.137, .837, .502, .098, 1.178, -.325, .176, -.211, 2.923, -.026, -.019, 1.124, .181, .223, -.316, 3.754, -.004, .377, 1.14, -.203, .24, -.408, .095, .434, .46, 1.163],
  [-.404, .064, -.34, .688, .599, .373, 1.012, -.176, .081, -.34, .007, .593, .266, 1.012, .001, .078, -.34, .572, .6, -.4, 1.02, .212, .076, -.34, 1.9, .6, .4, 1.017, .417, .104, -.28, .826, .6, .398, .997, -.372, .065, -.08, 1.317, .6, -.4, .991, -.134, .067, -.08, 1.955, .6, .274, 1.041, .105, .07, -.08, 2.327, .6, .4, 1.072, .361, .087, -.08, .02, .295, .001, 1.013, -.211, .129, -.033, 1.545, .034, .261, 1.074, -.405, .114, -.061, 1.667, -.3, .4, 1.029, -.057, .133, -.236, 1.493, .089, .028, .988],
  [-.349, .038, -.265, .076, -.115, .072, 1.143, -.083, .031, -.205, .037, -.2, -.126, 1.178, .153, .051, -.205, .15, -.199, -.149, 1.181, .42, .091, -.209, -.149, -.198, -.149, 1.16, -.39, .085, -.148, -.004, .026, -.049, 1.178, -.111, .106, -.141, -.026, -.123, -.15, 1.172, .117, .13, -.147, .142, -.142, -.076, 1.164, .379, .155, -.148, .088, -.085, -.15, 1.188, -.349, .163, -.271, -.246, -.2, -.15, 1.168],
  [-.433, .079, -.21, .092, .066, .198, 1.072, -.326, .101, -.21, .034, .157, -.027, 1.096, -.203, .109, -.21, .112, .198, .05, 1.142, -.067, .111, -.21, -.045, .198, -.057, 1.065, .072, .11, -.21, -.018, .202, .021, 1.102, .211, .109, -.21, .105, .193, 0, 1.066, .339, .099, -.21, .12, .162, -.3, 1.146, .466, .117, -.24, .116, -.052, -.108, 1.104, -.405, .162, -.08, -.081, .35, -.248, 1.101, -.259, .175, -.08, .12, .35, .155, 1.126, -.105, .179, -.08, .017, .35, .3, 1.133, .105, .186, -.08, -.001, .35, -.3, 1.091, .275, .163, -.08, .044, .35, -.3, 1.149, .405, .183, -.08, .119, .35, -.21, 1.147, -.012, .175, -.084, .049, .35, -.139, 1.134, .243, .199, -.269, -.3, -.25, .001, 1.057],
  [-.381, .081, -.358, -.337, .26, -.484, 1.319, .381, .083, -.358, .036, .384, .497, 1.17, -.381, .089, -.148, -.286, .488, -.5, 1.314, .381, .089, -.155, .281, .5, .5, 1.259, .361, .134, -.023, .851, .5, .5, 1.181, -.297, .156, -.037, -.856, -1.27, -.36, 1.318, -.308, .117, -.253, -1.386, -.506, -.5, 1.254, .278, .125, -.255, .319, -.809, .475, 1.284, .242, .107, -.108, 1.5, -.786, .395, 1.142, -.219, .216, -.146, -1.437, -1.838, .204, 1.133, -.229, .103, -.342, -1.204, -.713, -.283, 1.176, .223, .246, -.342, -.81, -1.385, -.337, 1.222, -.148, .118, -.037, -1.277, -.921, -.131, 1.271, -.143, .143, -.252, -1.235, -.931, -.089, 1.279, .14, .136, -.239, .282, -.849, .491, 1.318, .132, .118, -.023, .733, -1.069, .324, 1.18, -.075, .164, -.145, -1.494, -1.288, -.115, 1.219, -.079, .216, -.348, 1.49, -.735, -.204, 1.316, .074, .163, -.142, -1.142, -.545, -.139, 1.16, -.006, .159, -.023, 1.121, .5, .493, 1.137, .002, .198, -.251, -.808, .152, -.162, 1.218, .231, .153, -.149, .702, .05, -.297, 1.285, .132, .123, -.007, -.012, .47, -.291, 1.209, .376, .126, -.255, .882, .415, -.01, 1.219, -.036, .215, -.075, .326, -.463, .324, 1.312, -.335, .142, -.008, 1.101, .023, .027, 1.282, .248, .189, -.006, -.08, .01, -.021, 1.247],
  [.322, .119, -.052, 2.816, .55, -.35, 1.132, .322, .102, -.348, 5.53, .484, -.05, 1.112, -.321, .123, -.049, 2.424, .55, -.299, 1.139, -.32, .098, -.338, .77, .334, -.025, 1.12, .261, .133, -.201, 4.306, .55, -.125, 1.135, -.258, .131, -.195, 2.005, .502, .059, 1.158, -.159, .107, -.338, 4.651, -.002, -.086, 1.11, .155, .116, -.041, 2.763, .55, -.35, 1.174, .156, .109, -.338, 4.9, .147, -.075, 1.177, -.15, .107, -.053, 2.488, .541, .006, 1.083, .091, .139, -.187, 4.409, .544, .001, 1.136, -.089, .142, -.206, 4.41, -.047, .18, 1.121, -.003, .108, -.338, 1.912, .037, .088, 1.086, .004, .113, -.029, 6.076, -.008, .002, 1.163, -.086, .162, -.42, 2.624, .383, -.069, 1.172, -.072, .223, -.095, 1.305, .004, -.033, 1.145, -.197, .157, 0, 5.115, .496, -.182, 1.173, .068, .174, -.42, 2.428, .366, -.242, 1.161, .053, .23, -.303, 5.925, -.055, -.151, 1.111, .241, .198, 0, 3.437, .106, -.062, 1.114],
  [-.324, .095, -.339, .319, .322, -.208, 1.185, -.323, .124, -.04, 3.594, .6, .4, 1.196, .32, .123, -.04, 2.615, .6, -.4, 1.145, .322, .099, -.348, 5.469, .471, -.072, 1.206, -.322, .197, -.186, 4.369, .569, .223, 1.186, .302, .197, -.183, 4.693, .6, .264, 1.203, -.167, .106, -.349, .261, .302, -.136, 1.129, -.167, .111, -.04, 2.213, .599, -.353, 1.207, .161, .104, -.34, 3.995, .043, -.193, 1.153, .154, .11, -.04, 2.996, .588, -.396, 1.173, -.165, .175, -.195, 4.943, .541, .339, 1.129, .146, .186, -.196, 5.051, .6, .355, 1.189, .009, .107, -.35, 4.023, -.033, -.322, 1.204, -.01, .108, -.03, 4.939, -.01, -.04, 1.173, -.008, .156, -.199, 4.26, .515, -.396, 1.184, -.078, .169, -.42, 3.761, .375, .14, 1.176, .091, .166, -.42, 3.748, .46, .057, 1.134, .238, .164, -.418, 2.745, .304, -.191, 1.212, .24, .164, 0, 4.716, .23, -.304, 1.195, -.216, .172, 0, 5.918, .447, .067, 1.127, -.129, .231, .019, 2.129, .466, .161, 1.167],
  [-.322, .091, -.324, .552, .179, -.209, 1.236, -.316, .116, -.041, 3.007, .8, .005, 1.153, .312, .088, -.33, 4.645, .119, -.097, 1.178, .318, .11, -.044, 2.857, .796, -.425, 1.141, .252, .133, -.188, 4.234, .681, -.038, 1.212, -.243, .138, -.179, 1.604, .798, .023, 1.168, -.164, .103, -.324, 2.007, .271, .029, 1.214, -.158, .13, -.041, 2.298, .8, .354, 1.222, .15, .112, -.044, 4.043, .796, .017, 1.196, .147, .106, -.347, .521, .015, .409, 1.142, .073, .131, -.199, 4.37, .476, -.001, 1.191, -.07, .222, -.19, 2.79, .545, -.386, 1.224, -.01, .144, -.354, 3.481, .48, .196, 1.17, .007, .175, -.025, .694, .738, .334, 1.152, .225, .13, 0, 6.067, .282, -.002, 1.213, .247, .142, -.42, 5.334, .171, .443, 1.174, -.222, .175, -.031, 6.148, .729, -.004, 1.227, .332, .17, -.217, 3.02, -.114, .336, 1.153, -.309, .191, -.199, 4.057, .144, -.034, 1.195, .352, .196, -.004, 4.095, -.024, .031, 1.146],
  [-.325, .083, -.271, -.239, -.059, .2, 1.155, -.105, .096, -.29, .014, -.199, .004, 1.118, .122, .096, -.283, .073, -.2, -.023, 1.14, .325, .088, -.27, .299, .095, -.2, 1.191, -.35, .129, -.1, .173, .005, -.131, 1.179, -.107, .12, -.1, -.042, .191, -.075, 1.17, .123, .13, -.1, -.24, .312, .007, 1.1, .35, .129, -.1, -.005, -.001, .2, 1.196, .039, .19, -.322, -.297, .064, .199, 1.111, -.24, .198, -.25, .029, .079, -.171, 1.121],
  [-.363, .083, -.21, -.022, .042, .196, 1.066, -.263, .103, -.218, -.026, .019, .003, 1.06, -.146, .11, -.21, -.017, .047, .05, 1.024, .02, .11, -.21, .045, .047, -.003, 1.064, .146, .11, -.232, .013, -.039, -.008, 1.066, .271, .104, -.21, -.109, .022, -.397, 1.026, .397, .118, -.221, -.094, .065, -.086, 1.061, -.338, .167, -.09, -.105, .3, -.029, 1.078, -.196, .179, -.09, -.001, .3, .25, 1.027, -.02, .182, -.09, .12, .3, .4, 1.052, .196, .169, -.09, -.119, .298, -.385, 1.046, .332, .18, -.09, -.026, .3, .067, 1.022, .095, .17, -.068, .044, .3, .135, 1.047, -.094, .197, -.335, -.3, -.2, .039, 1.035],
];

/** Top products of three piles that a shopper takes: [bin, number in its pile]. The stand leaves them out, the game puts them there. */
const TAKEN: [number, number][] = [[3, 13], [8, 24], [13, 8]];
const xyz = (v: THREE.Vector3): V3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
/** `at` in the stand's own space, `rot` = Euler XYZ, `scale` as in the pile. */
const lies = (i: number, n: number): Lying => {
  const b = BINS[i]!, [y, z] = STEPS[b.step]!, P = PILES[i]!, k = n * 7;
  const tilt = new THREE.Matrix4().makeRotationX(TILT).setPosition(b.x, y, z), turn = new THREE.Matrix4().makeRotationY(b.turn).setPosition(0, 0, -0.002 - Math.abs(b.turn) * b.w * 0.5);
  const trio = b.good === "mushroom"; // three in one hand: they lie flat across the neighbours
  const own = new THREE.Matrix4().makeRotationFromEuler(trio ? new THREE.Euler(0, 0.3, 0) : new THREE.Euler(P[k + 4]!, P[k + 3]!, P[k + 5]!, "YXZ")).setPosition(P[k]!, P[k + 1]! + (trio ? 0.03 : 0), P[k + 2]!);
  const m = tilt.multiply(turn).multiply(own), e = new THREE.Euler().setFromRotationMatrix(m);
  return { good: b.good, at: xyz(new THREE.Vector3().setFromMatrixPosition(m)), rot: [e.x, e.y, e.z], scale: trio ? 0.95 : P[k + 6]! };
};
interface Lying { good: string; at: V3; rot: V3; scale: number }
export const producePicks: Lying[] = TAKEN.map(([i, n]) => lies(i, n));
/** On top of the front bins: a second one lies over the same one of the pile, so the pile looks the same after it was taken. */
export const produceTop: Lying[] = ([[4, 13], [1, 13], [2, 8]] as const).map(([i, n]) => { const p = lies(i, n); return { ...p, at: [p.at[0], p.at[1] + 0.004, p.at[2]], scale: p.scale * 1.015 }; });

function awning(g: THREE.Group, n: number) {
  const w = (W - 0.06) / n;
  // one puffy cloth stripe: slope, rolled front edge, short flap with a round scallop
  const line: P2[] = [[-0.835, 1.9], [-0.72, 1.845], [-0.625, 1.755], [-0.6, 1.715], [-0.598, 1.64]];
  const cloth = memo("cloth", () => {
    const pos: number[] = [], idx: number[] = [], puff = [0.012, 0.014, 0.014, 0.012, 0.01];
    for (const [i, [z, y]] of line.entries()) for (const u of [-1, 0, 1]) { const p = u ? 0 : puff[i]!; pos.push((u * w) / 2, y + (i < 3 ? p : p * 0.3), z + (i > 1 ? p : p * 0.4)); }
    for (let i = 0; i + 1 < line.length; i++) for (let c = 0; c < 2; c++) { const a = i * 3 + c, d = a + 3; idx.push(a, d, a + 1, a + 1, d, d + 1); }
    const b = (line.length - 1) * 3, o = pos.length / 3, K = 6;
    for (let i = 1; i < K; i++) { const a = Math.PI + (i / K) * Math.PI; pos.push((Math.cos(a) * w) / 2, 1.64 + Math.sin(a) * w * 0.42, -0.596); }
    idx.push(b, o, b + 1); for (let i = 0; i < K - 2; i++) idx.push(b + 1, o + i, o + i + 1); idx.push(b + 1, o + K - 2, b + 2);
    // underside
    const q = pos.length / 3; for (const [z, y] of line) for (const u of [-1, 1]) pos.push((u * w) / 2, y - 0.012, z - 0.012);
    for (let i = 0; i + 1 < line.length; i++) { const a = q + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const r = pos.length / 3; for (let i = 0; i <= K; i++) { const a = Math.PI + (i / K) * Math.PI; pos.push((Math.cos(a) * w) / 2, 1.64 + Math.sin(a) * w * 0.42, -0.61); }
    for (let i = 1; i < K; i++) idx.push(r, r + i + 1, r + i);
    return mesh(pos, idx);
  });
  for (let i = 0; i < n; i++) put(g, cloth, M(i % 2 ? "cream" : "sage", "fabric"), { at: [-(W - 0.06) / 2 + (i + 0.5) * w, 0, 0] });
}

/** `whole` keeps the faces nobody can see (only for baking). */
export function buildProduceStand(whole = false): Piece { return run(standSlices(whole)); }
/** The same in slices. */
export function* standSlices(whole = false): Generator<void, Piece> {
  const g = new THREE.Group(), inner = W - 0.14, rise = Math.sin(TILT) * BIN.d, run = Math.cos(TILT) * BIN.d;
  // plinth: recessed dark kick, boarded body, stepped side cheeks with round shoulders
  put(g, strip("kick", [[0.64, 0], [0.64, 0.11], [0.735, 0.11]].reverse() as P2[], inner, "x", true), M("walnut"));
  put(g, boards(inner, 0.29, 15), M("oak"), { at: [0, 0.235, 0.735] });
  const cheek: P2[] = [[-0.665, 0], [0.8, 0]];
  const rad = [0.03, 0.05];
  for (const [y, z] of STEPS) { cheek.push([z + 0.075, y + 0.155], [z + 0.075 - 0.45, y + 0.155 + 0.45 * Math.tan(TILT)]); rad.push(0.085, 0.05); }
  cheek[cheek.length - 1] = [-0.665, STEPS[2]![0] + 0.155 + 0.575 * Math.tan(TILT)]; rad[rad.length - 1] = 0.08;
  for (const s of [-1, 1]) put(g, plate("cheek", round(cheek, rad, 2), 0.075, 0.018, "x"), M("honey"), { at: [s * (W / 2 - 0.0375), 0, 0] });
  // the steps the bins stand on, and the back
  const floor: P2[] = [];
  for (const [y, z] of STEPS) floor.push([z, y - 0.03], [z, y], [z - run, y + rise]);
  put(g, strip("steps", [...floor, [-0.6, 1.24], [-0.655, 1.24], [-0.655, 0]].reverse() as P2[], inner, "x", true), M("honey"));
  put(g, boards(inner, 1.12, 10), M("honey"), { at: [0, 0.64, -0.664], rot: [0, Math.PI, 0] });
  // ticket rails: sloped mouldings that the price cards lie on
  for (const [y, z] of STEPS) put(g, strip("rail", [[0, -0.055], [0.07, -0.055], [0.092, -0.048], [0.1, -0.03], [0.096, -0.014], [0.062, 0.055], [0.052, 0.066], [0.036, 0.068], [0, 0.06]].reverse() as P2[], inner, "x"), M("honey"), { at: [0, y, z] });
  for (const [i, b] of BINS.entries()) {
    if (i % 2 === 0) yield;
    const [y, z] = STEPS[b.step]!, t = new THREE.Group(); t.position.set(b.x, y, z); t.rotation.x = TILT; g.add(t);
    const c = new THREE.Group(); c.rotation.y = b.turn; c.position.z = -0.002 - Math.abs(b.turn) * b.w * 0.5; t.add(c);
    put(c, bin(b.w), M("oak"));
    put(c, heap(b), M(b.fill, "matte"), { shadow: false });
    tag(g, [b.x + (i % 3 - 1) * 0.05, y + 0.02, z + 0.081], -0.455, b.tag);
    const P = PILES[i] ?? [];
    for (let k = 0; k < P.length; k += 7) { if (TAKEN.some(([a, b]) => a === i && b * 7 === k)) continue; const o = pileProduce[b.good]!(); o.position.set(P[k]!, P[k + 1]!, P[k + 2]!); o.rotation.set(P[k + 4]!, P[k + 3]!, P[k + 5]!, "YXZ"); o.scale.setScalar(P[k + 6]!); c.add(o); }
  }
  yield;
  // slim posts, scalloped awning behind the top step, round apple sign
  for (const s of [-1, 1]) put(g, turned("post", [[0.03, 0], [0.03, 0.63]], 8), M("honey"), { at: [s * (W / 2 - 0.35), 1.17, -0.7] });
  awning(g, 13);
  const sign = new THREE.Group(); sign.position.set(0, 1.715, -0.575); sign.rotation.x = -0.12; g.add(sign);
  put(sign, turned("signdisc", [[0, -0.028], [0.215, -0.028], [0.235, 0], [0.22, 0.03], [0.192, 0.018]], 24), M("honey"), { rot: [Math.PI / 2, 0, 0] });
  put(sign, turned("signface", [[0.196, 0.018], [0, 0.018]], 24), M("cream"), { rot: [Math.PI / 2, 0, 0], shadow: false });
  // a plump apple in relief
  put(sign, memo("signapple", () => {
    const n = 26, pos = [0, -0.004, 0.062], idx: number[] = [];
    for (const [k, z] of [[0.55, 0.052], [0.86, 0.037], [1, 0.0185]] as const) for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.PI / 2, dip = (at: number, w: number) => Math.exp(-(((Math.atan2(Math.sin(a - at), Math.cos(a - at))) / w) ** 2)), r = k * 0.128 * (1 + 0.05 * Math.sin(a) - 0.24 * k * dip(Math.PI / 2, 0.34) - 0.1 * k * dip(-Math.PI / 2, 0.26));
      pos.push(Math.cos(a) * r * 1.04, Math.sin(a) * r - 0.012, z);
    }
    for (let i = 0; i < n; i++) { const q = (i + 1) % n; idx.push(0, 1 + i, 1 + q); for (const b of [1, 1 + n]) idx.push(b + i, b + n + i, b + q, b + q, b + n + i, b + n + q); }
    return mesh(pos, idx);
  }), M("terracotta"), { shadow: false });
  put(sign, bent("signstem", [[0, 0.072, 0.04], [0.004, 0.105, 0.042], [0.018, 0.145, 0.042], [0.0185, 0.146, 0.042]], [0.008, 0.0085, 0.0115, 0], 6), M("walnut", "matte"), { shadow: false });
  put(sign, blade(0.1, 0.055, 0.12, 2), M("leafDark"), { at: [0.008, 0.106, 0.046], rot: [0.95, 0, -1.15], shadow: false }).rotation.order = "ZYX";
  fold(g);
  if (!whole && !lazy.on) prune(g, SEEN.stand);
  return piece("produce-stand", g, {
    label: "蔬菜水果區", footprint: [W, 1.68], height: 1.95,
    anchors: ([["use-left", -0.6], ["use-right", 0.6]] as const).map(([name, x]) => ({ name, at: [x, 0, 1.23] as V3, facing: Math.PI, pose: "stand" as const, approach: [x, 1.23] as [number, number] })),
  });
}

/* ------------------------------------------------------------------ the island for the big fruit */
const IA = 1.15, IB = 0.9, JA = 0.52, JB = 0.38; // half sizes of the footprint and of the raised middle
/** `n` points (a multiple of four) spread evenly along a soft oval, each with its outward direction. Starts at +x, turns towards +z. */
const oval = (a: number, b: number, n: number) => {
  const e = 2.35, P = (t: number): P2 => { const c = Math.cos(t), s = Math.sin(t), r = (Math.abs(c / a) ** e + Math.abs(s / b) ** e) ** (-1 / e); return [c * r, s * r]; };
  const F = Array.from({ length: 181 }, (_, i) => P((i / 180) * Math.PI * 0.5)), len = [0]; for (let i = 1; i < F.length; i++) len.push(len[i - 1]! + Math.hypot(F[i]![0] - F[i - 1]![0], F[i]![1] - F[i - 1]![1]));
  const q = n / 4, quad = Array.from({ length: q }, (_, k) => { const L = (k / q) * len[180]!; let i = len.findIndex((v) => v >= L); if (i < 1) i = 1; const f = (L - len[i - 1]!) / (len[i]! - len[i - 1]!); return P(((i - 1 + f) / 180) * Math.PI * 0.5); });
  const turn: ((v: P2) => P2)[] = [(v) => v, (v) => [-v[0], v[1]], (v) => [-v[0], -v[1]], (v) => [v[0], -v[1]]];
  const all = turn.flatMap((f, k) => (k % 2 ? [[0, b] as P2, ...quad.slice(1).reverse()].map((v, i) => f(k % 2 && i === 0 ? [0, b] : v)) : quad.map(f)));
  return all.map((v): { p: P2; o: P2 } => { const x = Math.sign(v[0]) * Math.abs(v[0] / a) ** (e - 1) / a, z = Math.sign(v[1]) * Math.abs(v[1] / b) ** (e - 1) / b, l = Math.hypot(x, z); return { p: v, o: [x / l, z / l] }; });
};
/** Body over the oval: prof = [inset, y] from the bottom up. */
const tub = (key: string, a: number, b: number, n: number, prof: [number, number][], boards = false) => memo(`tub:${key}`, () => {
  // boards: a narrow seam, then the wide face of the board
  const L = boards ? oval(a, b, n * 8).filter((_, i) => i % 8 < 2 || i % 8 === 7) : oval(a, b, n);
  return skin(prof.map(([ins, y]) => L.map(({ p, o }, i): V3 => { const q = ins + (boards && i % 3 === 0 ? 0.017 : 0); return [p[0] - o[0] * q, y, p[1] - o[1] * q]; })));
});
/** Bedding height on the two levels. */
export const bedY = (x: number, z: number) => { const r = (Math.abs(x / JA) ** 2.35 + Math.abs(z / JB) ** 2.35) ** (1 / 2.35); return r < 0.95 ? 0.72 : 0.44 + 0.05 * Math.max(0, 1 - (r - 0.95) / 0.9); };
/** Knobbly leafy ground between two ovals (or up to the middle), mostly turned from the light: it is what one sees in the gaps. */
const ground = (key: string, [a, b]: P2, [a2, b2]: P2, n: number, rows: number) => memo(`ground:${key}`, () => {
  const A = oval(a, b, n), B = oval(a2, b2, n), nor: number[] = [];
  const g = skin(Array.from({ length: rows + 1 }, (_, j) => A.map(({ p }, i): V3 => { const k = j / rows, q = B[i]!.p, x = p[0] + (q[0] - p[0]) * k, z = p[1] + (q[1] - p[1]) * k, up = (i + j) % 2; nor.push(0, up ? 0.8 : -0.1, up ? -0.6 : -0.99); return [x, bedY(x, z) + (up ? 0.012 : -0.012), z]; })));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return g;
});
/** Broad crinkled leaf with a pale rib, root at the origin, growing along +Z and hanging down at the tip. */
function chard(g: THREE.Object3D, at: V3, turn: number, up: number, k: number, c: ColorName) {
  const o = new THREE.Group(); o.position.set(...at); o.rotation.set(-up, turn, 0, "YXZ"); o.scale.setScalar(k); g.add(o);
  const row: [number, number, number][] = [[0.02, 0, 0.012], [0.1, 0.075, 0.034], [0.2, 0.1, 0.04], [0.29, 0.07, 0.022]];
  put(o, memo("chard", () => {
    const pos: number[] = [], idx: number[] = [];
    row.forEach(([z, w, y], i) => { const q = i % 2 ? 0.014 : -0.004; pos.push(-w - 0.006, y + 0.012 + q, z, 0, y - 0.006, z, w + 0.006, y + 0.012 - q + 0.008, z); });
    pos.push(0, -0.012, 0.345);
    for (let i = 0; i + 1 < row.length; i++) { const a = i * 3, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); }
    idx.push(9, 12, 10, 10, 12, 11);
    return mesh(pos, idx);
  }), M(c), { shadow: false });
  put(o, memo("chardrib", () => mesh([-0.011, 0.012, 0, 0.011, 0.012, 0, -0.007, 0.036, 0.1, 0.007, 0.036, 0.1, -0.004, 0.042, 0.2, 0.004, 0.042, 0.2, 0, 0.022, 0.3], [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 4, 6, 5])), M("sage"), { shadow: false });
}
const stripy = () => G((g) => { for (const d of [false, true]) put(g, gores(d), M(d ? "sage" : "butter"), { at: [0, MEL[1], 0], scale: [0.8, 1, 1] }); const st = stem(g, 0, 0.034, 0.0085, "honey"); st.position.set(-MEL[0] * 0.8 + 0.006, MEL[1], 0); st.rotation.z = Math.PI / 2; });
const BIG: Record<string, Good> = {
  pumpkin: () => pumpkin(), squash: () => pumpkin(6, 0.86, "terracotta"), watermelon, half: () => melonCut(Math.PI / 2, 8, 9, true), wedge: () => melonCut(0.66, 4, 6, true), melon: stripy, pineapple, orange: lite.orange!, pale: () => pumpkin(8, 0.9, "linen"),
};
/** What lies on the island: kind, x, y, z, turn, tilt x, tilt z, size. Settled offline like the piles. */
const ISLE: [string, number, number, number, number, number, number, number][] = [
  ["half", -.001, .456, .603, .034, .531, .004, 1.3],
  ["pumpkin", -.418, .439, .562, .349, .101, .061, 1.3],
  ["pumpkin", .778, .434, .383, .933, .09, -.005, 1.3],
  ["wedge", .399, .437, .67, -.353, .1, -.005, 1.15],
  ["wedge", .399, .462, .471, -.124, .097, -.002, 1.15],
  ["watermelon", -.821, .437, .301, .865, .008, .047, 1.2],
  ["squash", -.952, .44, .01, -1.327, .108, -.01, .8],
  ["pale", -.796, .443, -.261, -1.929, .11, .027, 1.2],
  ["melon", .9, .438, .02, 1.253, .002, -.007, 1],
  ["watermelon", .82, .436, -.321, -.774, -.038, -.003, 1.2],
  ["squash", .449, .442, -.58, 2.62, .121, .001, 1],
  ["pumpkin", .082, .443, -.582, 3.097, .141, .011, 1.25],
  ["melon", -.27, .441, -.62, .208, -.061, -.003, .95],
  ["watermelon", -.586, .433, -.575, .395, -.042, .034, 1.1],
  ["pineapple", 0, .718, .03, .248, .081, -.005, 1.07],
  ["pineapple", -.27, .718, -.05, .753, 0, .092, 1.03],
  ["pineapple", .271, .718, -.05, 1.729, -.001, -.069, 1.03],
  ["orange", -.14, .723, .21, .346, .28, -.016, 1.25],
  ["orange", .13, .723, .22, 1.478, .263, 0, 1.25],
  ["orange", -.31, .721, .15, .324, .16, .013, 1.25],
  ["orange", .31, .721, .15, 1.32, .163, .004, 1.25],
  ["orange", .13, .721, -.219, 2.353, -.169, 0, 1.25],
  ["orange", -.14, .721, -.22, 2.289, -.159, -.016, 1.25],
  ["squash", -.721, .443, .564, .292, .158, -.008, .6],
  ["orange", -.224, .456, .773, .295, .254, -.008, 1.25],
  ["orange", -.203, .587, .677, .429, .397, .009, 1.25],
  ["orange", .995, .449, .179, .524, .252, -.035, 1.25],
  ["orange", .62, .443, .64, .434, .263, 0, 1.25],
  ["orange", -.785, .467, -.032, .522, .342, -.146, 1.25],
  ["orange", 1.054, .465, -.117, .457, -.008, -.009, 1.25],
  ["orange", .314, .447, -.753, .505, -.25, .016, 1.25],
  ["orange", -.401, .466, -.747, .314, -.354, -.026, 1.25],
  ["orange", -.645, .508, .051, 1.084, .21, .084, 1.25],
  ["orange", .62, .477, .03, 1.068, .258, -.01, 1.25],
  ["orange", .713, .466, -.093, 1.09, .165, -.058, 1.25],
  ["melon", -.525, .465, -.357, .861, .088, .012, .8],
  ["orange", .312, .513, -.424, 1.122, -.19, .081, 1.25],
  ["orange", .771, .477, .646, .324, .357, -.037, 1.25],
];

export function buildFruitIsland(whole = false): Piece { return run(islandSlices(whole)); }
/** The same in slices. */
export function* islandSlices(whole = false): Generator<void, Piece> {
  const g = new THREE.Group();
  // recessed kick, a tub of staves with two hoops, a thick soft rim
  put(g, tub("kick", IA, IB, 28, [[0.15, 0], [0.15, 0.1]]), M("walnut"));
  put(g, tub("staves", IA, IB, 28, [[0.15, 0.085], [0.1, 0.085], [0.045, 0.25], [0.055, 0.42]], true), M("oak"));
  for (const [y, q] of [[0.15, 0.077], [0.335, 0.049]] as const) put(g, tub(`hoop${y}`, IA, IB, 36, [[q + 0.024, y - 0.024], [q - 0.022, y - 0.021], [q - 0.022, y + 0.021], [q + 0.024, y + 0.024]]), M("walnut"), { shadow: false });
  put(g, tub("rim", IA, IB, 40, [[0.05, 0.396], [0.006, 0.408], [0, 0.44], [0.018, 0.468], [0.055, 0.474], [0.085, 0.455], [0.09, 0.42]]), M("honey"));
  put(g, ground("low", [IA - 0.068, IB - 0.068], [JA - 0.018, JB - 0.018], 40, 3), M("leafDark", "matte"), { shadow: false });
  // the raised middle
  put(g, tub("staves2", JA, JB, 16, [[0.02, 0.42], [0.012, 0.69]], true), M("oak"));
  put(g, tub("rim2", JA, JB, 28, [[0.02, 0.662], [-0.008, 0.675], [-0.008, 0.715], [0.022, 0.73], [0.05, 0.72], [0.055, 0.69]]), M("honey"));
  put(g, ground("high", [JA - 0.028, JB - 0.028], [0.004, 0.004], 20, 3), M("leafDark", "matte"), { shadow: false });
  yield;
  // big leaves: over the outer rim, against the middle (not where the cut melon lies), over the inner rim
  for (const [i, { p, o }] of oval(IA - 0.235, IB - 0.235, 28).entries()) if (p[1] < 0.4 || p[0] < 0.25 || p[0] > 0.55) chard(g, [p[0], 0.45 + (i % 3) * 0.006, p[1]], Math.atan2(o[0], o[1]) + ((i * 7) % 5 - 2) * 0.1, 0.14 + (i % 2) * 0.07, 0.68 + ((i * 5) % 4) * 0.04, i % 2 ? "leaf" : "leafDark");
  for (const [i, { p, o }] of oval(JA + 0.02, JB + 0.02, 16).entries()) if (p[1] < 0.3 || p[0] < -0.2) chard(g, [p[0], 0.475, p[1]], Math.atan2(o[0], o[1]) + ((i * 3) % 5 - 2) * 0.16, 0.12 + (i % 3) * 0.1, 0.74 + ((i * 5) % 4) * 0.05, i % 2 ? "leafDark" : "leaf");
  for (const [i, { p, o }] of oval(JA - 0.27, JB - 0.2, 12).entries()) chard(g, [p[0], 0.72 + (i % 2) * 0.008, p[1]], Math.atan2(o[0], o[1]) + ((i * 7) % 5 - 2) * 0.09, 0.12 + (i % 2) * 0.08, 0.72, i % 2 ? "leaf" : "leafDark");
  yield;
  // two price cards on the front rim
  for (const [x, turn, c] of [[-0.42, -0.14, "apricot"], [0.42, 0.14, "rose"]] as const) { const h = new THREE.Group(); h.position.set(x, 0.405, 0.884 - Math.abs(x) * 0.02); h.rotation.y = turn; g.add(h); tag(h, [0, 0, 0], -0.2, c); put(h, rbox(0.15, 0.076, 0.07, 0.014, 1), M("honey"), { at: [0, 0, -0.034], rot: [-0.2, 0, 0], shadow: false }); }
  let n = 0;
  for (const [k, x, y, z, yaw, tx, tz, s] of ISLE) { if (++n % 12 === 0) yield; const o = BIG[k]!(); o.position.set(x, y, z); o.rotation.set(tx, yaw, tz, "YXZ"); o.scale.setScalar(s); g.add(o); }
  fold(g);
  if (!whole && !lazy.on) prune(g, SEEN.island);
  return piece("fruit-island", g, {
    label: "蔬菜水果區", footprint: [2.3, 1.8], height: 1.15,
    anchors: ([["use-left", -0.5, 1], ["use-right", 0.5, 1], ["use-back", 0, -1]] as const).map(([name, x, d]) => ({ name, at: [x, 0, d * (IB + 0.38)] as V3, facing: d > 0 ? Math.PI : 0, pose: "stand" as const, approach: [x, d * (IB + 0.38)] as [number, number] })),
  });
}

export function buildProduceGoods(): Piece {
  const g = new THREE.Group(); let i = 0;
  put(g, rbox(7, 0.1, 4.6, 0.04, 1), M("cream"), { at: [0, 0.05, 0] });
  for (const [n, f] of Object.entries(goodsProduce)) { const o = f(); o.name = n; o.scale.setScalar(3); o.position.set(-2.8 + (i % 6) * 1.12, 0.1, -1.7 + Math.floor(i / 6) * 1.12); g.add(o); i++; }
  return piece("produce-goods", g, { footprint: [7, 4.6], height: 1.5, anchors: [] });
}
export function buildProducePileGoods(): Piece {
  const g = new THREE.Group(); let i = 0;
  put(g, rbox(7, 0.1, 4.6, 0.04, 1), M("cream"), { at: [0, 0.05, 0] });
  for (const [n, f] of Object.entries(pileProduce)) { const o = f(); o.name = n; o.scale.setScalar(3); o.position.set(-2.8 + (i % 6) * 1.12, 0.1, -1.7 + Math.floor(i / 6) * 1.12); g.add(o); i++; }
  return piece("produce-goods-lo", g, { footprint: [7, 4.6], height: 1.5, anchors: [] });
}
void cyl; void C;
