/* Food and cookware for the seven cooking steps: raw, chopped, in the pan or pot, served, eaten, dirty dishes. */
import * as THREE from "three";
import { C, mat, put, lathe, cyl, sph, torus, piece, type ColorName, type Finish, type Piece } from "./lite";
import { mergeStatic } from "./bake";
import { ease, profile, smooth, tube } from "./soft";
import { steam } from "./fx";
import { bowlGeo, bowlIn, chopsticks, loft, memo, plateFloor, plateGeo } from "./dining";

type P3 = [number, number, number];
type G = THREE.Object3D;
export type DishId = "tomato-egg" | "braised-pork" | "veg" | "noodles" | "milk-bread" | "generic";
const NAMES: Record<string, DishId> = { "番茄炒蛋": "tomato-egg", "紅燒肉": "braised-pork", "清炒時蔬": "veg", "湯麵": "noodles", "牛奶麵包": "milk-bread" };
/** Accepts the game's dish id ("tomato-egg", "recipe-…") or its name; anything unknown is "generic". */
export const dishId = (s: string): DishId => (["tomato-egg", "braised-pork", "veg", "noodles", "milk-bread"].includes(s) ? (s as DishId) : NAMES[s.replace(/^recipe-/, "")] ?? "generic");

/* ---------- materials: each food tone goes from raw to cooked ---------- */
const TONES = {
  skin: ["sand", "walnut", "gloss"], fat: ["cream", "honey", "gloss"], meat: ["rose", "terracotta", "gloss"],
  beef: ["rose", "walnut", "satin"],
  egg: ["butter", "butter", "satin"], yolk: ["butter", "brass", "satin"], white: ["porcelain", "porcelain", "satin"], tomato: ["terracotta", "terracotta", "gloss"], flesh: ["rose", "rose", "satin"],
  green: ["leafDark", "leafDark", "satin"], light: ["leaf", "leaf", "satin"], stem: ["cream", "cream", "satin"], carrot: ["apricot", "apricot", "satin"],
  ham: ["blush", "blush", "satin"], noodle: ["cream", "butter", "satin"], ginger: ["sand", "sand", "satin"], sauce: ["honey", "walnut", "gloss"], broth: ["water", "honey", "gloss"],
} as const satisfies Record<string, readonly [ColorName, ColorName, Finish]>;
type Tone = keyof typeof TONES;
type Pal = (t: Tone) => THREE.Material;
/** The palette has no true red, and a tomato without it reads as an orange: the only two colours of our own. */
const reds: Partial<Record<Tone, THREE.MeshStandardMaterial>> = {};
const red = (t: Tone) => (reds[t] ??= new THREE.MeshStandardMaterial({ color: t === "tomato" ? "#cf4b35" : "#e58268", roughness: t === "tomato" ? 0.24 : 0.5, name: `food-${t}` }));
const RAW: Pal = (t) => (t === "tomato" || t === "flesh" ? red(t) : mat(TONES[t][0], TONES[t][2]));
const COOKED: Pal = (t) => (t === "tomato" || t === "flesh" ? red(t) : mat(TONES[t][1], TONES[t][2]));
/** Own materials that slide from raw to cooked. */
function cooking(): Pal & { set: (c: number) => void } {
  const ms = new Map<Tone, THREE.MeshStandardMaterial>();
  let now = 0;
  const paint = (t: Tone, m: THREE.MeshStandardMaterial) => m.color.set(C[TONES[t][0]]).lerp(new THREE.Color(C[TONES[t][1]]), now);
  const f = ((t: Tone) => {
    if (TONES[t][0] === TONES[t][1]) return COOKED(t);
    let m = ms.get(t);
    if (!m) { m = mat(TONES[t][1], TONES[t][2]).clone(); m.name = `cook-${t}`; paint(t, m); ms.set(t, m); }
    return m;
  }) as Pal & { set: (c: number) => void };
  f.set = (c) => { if (Math.abs(c - now) > 0.004) { now = c; ms.forEach((m, t) => paint(t, m)); } };
  return f;
}

/* ---------- small shapes ---------- */
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** Lumpy organic ball. */
const blob = (seed: number, rx: number, ry: number, rz: number, amp = 0.16, w = 8, h = 6) =>
  memo(`bl${[seed, rx, ry, rz, amp, w, h]}`, () => {
    const g = new THREE.SphereGeometry(1, w, h), p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 1 + amp * (Math.sin(x * 2.7 + seed * 1.9) + Math.sin(y * 3.1 + seed * 2.7) + Math.sin(z * 2.9 + seed * 3.7)) * 0.6;
      p.setXYZ(i, x * q * rx, y * q * ry, z * q * rz);
    }
    return smooth(g);
  });
/** Tomato wedge: [skin, flesh]. Rests on one cut face, skin towards +X, the other cut face looking up. */
const wedge = (r: number, arc = 1.05): [THREE.BufferGeometry, THREE.BufferGeometry] => [
  memo(`ws${[r, arc]}`, () => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], n = 7, m = 4;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = -Math.PI / 2 + (i / n) * Math.PI, f = (j / m) * arc, x = Math.cos(a) * Math.cos(f), y = Math.cos(a) * Math.sin(f), z = Math.sin(a); pos.push(x * r - r * 0.5, y * r, z * r * 1.04); nor.push(x, y, z); uv.push(j / m, i / n); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = i * (m + 1) + j, c = q + m + 1; idx.push(q, q + 1, c, q + 1, c + 1, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }),
  memo(`wf${[r, arc]}`, () => {
    const pos: number[] = [], idx: number[] = [], n = 7;
    for (const f of [0, arc]) {
      const b = pos.length / 3; pos.push(-r * 0.5, 0, 0);
      for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI, c = Math.cos(a) * r; pos.push(Math.cos(f) * c - r * 0.5, Math.sin(f) * c, Math.sin(a) * r * 1.04); }
      for (let i = 1; i <= n; i++) f > 0 ? idx.push(b, b + i + 1, b + i) : idx.push(b, b + i, b + i + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }),
];
/** Turned shape with soft lobes: garlic, tomato. */
const lobed = (pts: [number, number][], seg: number, n: number, amp: number) =>
  memo(`lb${pts}|${[seg, n, amp]}`, () => {
    const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 - amp + amp * Math.abs(Math.sin((Math.atan2(z, x) * n) / 2)); p.setX(i, x * k); p.setZ(i, z * k); }
    return smooth(g);
  });
/** Leaf blade lying along +Z from the origin, curling up at the tip, wavy edge, two-sided. */
const leaf = (len: number, w: number, curl = 0.35, wave = 0.12, seed = 0) =>
  memo(`lf${[len, w, curl, wave, seed]}`, () => {
    const pos: number[] = [], idx: number[] = [], uv: number[] = [], nx = 3, nz = 6;
    for (const top of [1, -1]) {
      const b = pos.length / 3;
      for (let i = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) {
        const v = (1 - Math.cos((i / nz) * Math.PI)) / 2, u = (j / nx) * 2 - 1, half = (w / 2) * Math.pow(Math.sin(Math.PI * Math.min(0.09 + v * 0.91, 0.997)), 0.55) * (0.55 + 0.5 * v);
        pos.push(u * half, curl * len * v * v + Math.abs(u) * w * 0.16 + Math.sin(v * 7 + u * 1.6 + seed) * wave * 0.7 * w * u * u + top * 0.0012, v * len); uv.push(j / nx, v);
      }
      for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const a = b + i * (nx + 1) + j, c = a + nx + 1; top > 0 ? idx.push(a, c, a + 1, a + 1, c, c + 1) : idx.push(a, a + 1, c, a + 1, c + 1, c); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  });
/** Soft scrambled-egg mass: a low heap with folds. */
const scramble = (r: number, h: number, seed = 0, w = 20, m = 8) =>
  memo(`sc${[r, h, seed, w, m]}`, () => {
    const g = new THREE.SphereGeometry(1, w, m, 0, Math.PI * 2, 0, Math.PI * 0.6), p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), q = Math.hypot(x, z);
      const f = Math.abs(Math.sin(x * 4.6 + seed) * Math.cos(z * 5.2 - seed)) + 0.6 * Math.abs(Math.sin(z * 7.1 + x * 3 + seed * 2));
      const e = 1 + q * (0.09 * Math.sin(a * 5 + seed) + 0.06 * Math.sin(a * 9 - seed * 2));
      p.setXYZ(i, x * r * e, Math.max(y, -0.05) * h * (0.62 + 0.5 * f) , z * r * e);
    }
    return smooth(g);
  });
/** Halved baby greens along +Z: pale root end at the origin, leaves out to z = 0.17. */
function bokChoy(g: G, pal: Pal, q = 0, full = true) {
  put(g, blob(1, 0.023, 0.019, 0.05, 0.05, 8, 6), pal("stem"), { at: [0, 0.019, 0.038] });
  for (const sx of [-1, 1]) put(g, blob(2, 0.01, 0.013, 0.046, 0.04, 6, 4), pal("stem"), { at: [sx * 0.018, 0.021, 0.056], rot: [0, sx * 0.24, 0] });
  put(g, leaf(0.12, 0.066, 0.1, 0.14, q), pal("green"), { at: [0, 0.024, 0.055] });
  for (const sx of full ? [-1, 1] : [q % 2 ? 1 : -1]) put(g, leaf(0.105, 0.055, 0.18, 0.16, q + sx), pal(sx > 0 ? "light" : "green"), { at: [sx * 0.014, 0.025, 0.058], rot: [0, sx * 0.4, -sx * 0.22] });
}
/** Cube-ish block of layered pork: skin, fat, meat, fat, meat. */
function porkCube(g: G, pal: Pal, at: P3, rot: P3, s = 0.05, len = 1) {
  const o = new THREE.Group(); o.position.set(...at); o.rotation.set(...rot); g.add(o);
  const w = s * len, L = (a: number, b: number, t: Tone, cap: 0 | 1 | 2) => {
    const y0 = (a - 0.5) * s, y1 = (b - 0.5) * s, e = s * 0.09;
    const rings: [number, number][] = cap === 1 ? [[e, y0], [0, y0 + e], [0, y1]] : cap === 2 ? [[0, y0], [0, y1 - e], [e, y1]] : [[-s * 0.012, y0], [-s * 0.012, y1]];
    put(o, loft(w, s, s * 0.16, rings, 1, cap === 2, cap === 1), pal(t));
  };
  L(0, 0.36, "meat", 1); L(0.36, 0.5, "fat", 0); L(0.5, 0.66, "meat", 0); L(0.66, 0.86, "fat", 0); L(0.86, 1, "skin", 2);
}
/** Chopped scallion scattered in a circle. */
function scallionBits(g: G, pal: Pal, y: (x: number, z: number) => number, R: number, n: number, seed = 0) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed, q = R * Math.sqrt((i + 0.6) / n), x = Math.cos(a) * q, z = Math.sin(a) * q;
    put(g, cyl(0.0065, 0.0065, 0.009, 6), pal(i % 3 ? "green" : "light"), { at: [x, y(x, z) + 0.003, z], rot: [hash(i + seed) * 1.6 - 0.8, 0, hash(i * 3 + seed) * 1.6 - 0.8], shadow: false });
  }
}
const disc = (r: number, h: number, seg = 10) => lathe([[0, 0], [r * 0.93, 0], [r, h * 0.5], [r * 0.93, h], [0, h]], seg);
/** Rice mound with a grainy surface, base radius r at y = 0. */
function rice(g: G, at: P3, r: number, h: number) {
  const m = memo(`ri${[r, h]}`, () => {
    const q = new THREE.SphereGeometry(1, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2), p = q.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), b = 1 + 0.045 * Math.sin(x * 11 + z * 5) * Math.sin(z * 12 - y * 7) * Math.min(1, y * 4); p.setXYZ(i, x * r * b, y * h * b, z * r * b); }
    return smooth(q);
  });
  put(g, m, mat("porcelain", "matte"), { at });
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, t = 0.25 + 1.0 * Math.sqrt(i / 11), y = Math.cos(t), q = Math.sin(t);
    put(g, sph(0.0058, 4, 3), mat("porcelain", "matte"), { at: [at[0] + Math.cos(a) * q * r, at[1] + y * h, at[2] + Math.sin(a) * q * r], scale: [0.7, 0.7, 1.7], rot: [hash(i) * 2, hash(i + 9) * 6, 0], shadow: false });
  }
}

/* ---------- finished food, heaped inside a circle of radius R, floor at y = 0 ---------- */
type Lay = (g: G, pal: Pal, R: number) => void;
const heap = (R: number, h: number) => (x: number, z: number) => h * Math.max(0, 1 - (x * x + z * z) / (R * R)) ** 0.7;
const FOOD: Record<DishId, Lay> = {
  "tomato-egg": (g, pal, R) => {
    const k = R / 0.11, y = heap(R * 1.12, R * 0.4);
    put(g, scramble(R * 0.86, R * 0.36, 1), pal("yolk"));
    for (const [x, z, s, ry] of [[0.05, 0.0, 1.2, 0.3], [0.45, 0.38, 1.05, 1.4], [-0.46, 0.32, 1.15, 2.4], [-0.1, -0.52, 1.2, 0.9]] as const)
      put(g, scramble(0.036 * k * s, 0.028 * k, ry * 3, 14, 7), pal("egg"), { at: [x * R, y(x * R, z * R) * 0.74, z * R], rot: [z * 0.5, ry, -x * 0.5], scale: [1.15, 1, 0.85] });
    const [sk, fl] = wedge(0.032 * k, 1.15);
    for (const [x, z, ry, t] of [[0.62, -0.08, 0.1, -0.25], [-0.02, 0.62, -1.5, -0.2], [-0.16, 0.0, 2.6, 0.1], [-0.76, -0.08, 3.0, -0.25], [-0.02, -0.7, 1.4, -0.2], [0.3, 0.12, -0.7, 0.0]] as const)
      for (const [q, m] of [[sk, "tomato"], [fl, "flesh"]] as const) put(g, q, pal(m), { at: [x * R, y(x * R, z * R) * 0.72 + 0.009 * k, z * R], rot: [0, ry, t] });
    scallionBits(g, pal, (x, z) => y(x, z) * 0.95 + 0.006 * k, R * 0.6, 9, 1);
  },
  "braised-pork": (g, pal, R) => {
    const s = R * 0.41;
    put(g, loft(R * 1.9, R * 1.9, R * 0.95, [[0, 0], [0.002, 0.006], [0.01, 0.009]], 4, true, false), pal("sauce"), { shadow: false });
    const P: [number, number, number, number][] = [[-0.46, -0.44, 0, 0.3], [0.05, -0.56, 0, -0.2], [0.54, -0.32, 0, 0.5], [-0.58, 0.1, 0, -0.35], [0.0, -0.02, 0, 0.15], [0.56, 0.2, 0, -0.1], [-0.3, 0.56, 0, 0.2], [0.24, 0.55, 0, -0.45], [-0.24, -0.16, 1, 0.75], [0.26, 0.12, 1, 0.1]];
    P.forEach(([x, z, up, ry], i) => porkCube(g, pal, [x * R, s * 0.5 + 0.004 + up * s * 0.93, z * R], [(hash(i) - 0.5) * 0.24, ry, (hash(i + 4) - 0.5) * 0.24], s));
    scallionBits(g, pal, (x, z) => s * (Math.hypot(x, z) < R * 0.3 ? 2 : 1.05), R * 0.5, 6, 2);
  },
  veg: (g, pal, R) => { // glossy greens tossed into a low heap, all more or less one way, garlic and carrot between them
    const k = R / 0.105, L: [number, number, number, number, number][] = [[-0.42, -0.5, 0.0, 0.12, 0], [0.04, -0.56, 0.0, -0.06, 0], [0.46, -0.46, 0.0, -0.22, 0], [-0.24, 0.6, 0.12, 3.3, 0], [0.26, 0.58, 0.13, 2.95, 0], [-0.24, -0.44, 0.27, 0.22, 1], [0.24, -0.4, 0.29, -0.2, 1], [0.0, 0.52, 0.36, 3.2, 1], [0.02, -0.42, 0.5, 0.05, 2]];
    L.forEach(([x, z, y, ry], i) => { const o = new THREE.Group(); o.position.set(x * R, y * R, z * R); o.rotation.set(-0.08 + 0.06 * hash(i), ry, (hash(i + 3) - 0.5) * 0.5, "YXZ"); o.scale.set(0.95 * k, 0.95 * k, 0.8 * k); g.add(o); bokChoy(o, pal, i, i > 4); });
    for (const [x, z, y, r] of [[0.42, 0.06, 0.5, 0.4], [-0.44, 0.0, 0.46, 1.2], [0.1, 0.5, 0.52, -0.5]] as const) put(g, disc(R * 0.14, R * 0.045, 12), pal("carrot"), { at: [x * R, y * R, z * R], rot: [0.35, r, 0.3] });
    for (const [x, z, y, r] of [[0.14, 0.0, 0.72, 0.3], [-0.16, 0.2, 0.66, -0.4], [0.32, -0.24, 0.58, 1], [-0.3, -0.24, 0.56, 2]] as const) put(g, loft(R * 0.17, R * 0.11, R * 0.05, [[0.001, 0], [0, 0.003], [0.001, 0.006]], 2), mat("butter", "satin"), { at: [x * R, y * R, z * R], rot: [0.2, r, 0.15], shadow: false });
  },
  noodles: (g, pal, R) => {
    put(g, disc(R * 0.99, 0.006, 24), pal("broth"), { at: [0, R * 0.3, 0], shadow: false });
    for (let i = 0; i < 8; i++) { // loops of noodle, folded over each other
      const a = i * 0.72, r = R * (0.34 + 0.4 * hash(i + 2)), cx = Math.cos(a) * R * 0.2, cz = Math.sin(a) * R * 0.2, pts: P3[] = [];
      for (let j = 0; j < 7; j++) { const b = a + (j / 7) * Math.PI * 2; pts.push([cx + Math.cos(b) * r, R * 0.31 + R * 0.05 * (1 + Math.sin(b * 2 + i)) + i * R * 0.006, cz + Math.sin(b) * r * 0.86]); }
      put(g, tube(pts, R * 0.036, 15, 4, true), pal("noodle"), { shadow: i > 5 });
    }
    friedEgg(g, pal, [R * 0.3, R * 0.43, R * 0.22], R * 0.43);
    for (let i = 0; i < 3; i++) hamSlice(g, pal, [-R * 0.42 + i * R * 0.1, R * 0.47 + i * R * 0.03, R * 0.42 - i * R * 0.22], [0.35, 0.5, -0.3 + i * 0.06], R * 0.27);
    for (const [ry, x] of [[2.5, 0.1], [3.1, -0.14]] as const) { put(g, leaf(R * 0.62, R * 0.42, 0.1, 0.2, x * 10), pal("green"), { at: [x * R, R * 0.43, -R * 0.2], rot: [0.02, ry, 0] }); put(g, blob(2, R * 0.08, R * 0.06, R * 0.2, 0.05, 6, 4), pal("stem"), { at: [x * R, R * 0.45, -R * 0.16], rot: [0, ry, 0] }); }
    scallionBits(g, pal, () => R * 0.5, R * 0.5, 9, 4);
  },
  "milk-bread": (g, pal, R) => {
    /* Breakfast on the plate: two slices of bread with golden crusts
       and a glass of milk beside them, so the table matches the
       牛奶麵包 label instead of a stir-fry heap. */
    for (const [x, z, ry] of [[-0.34, 0.1, 0.35], [0.05, -0.28, -0.2]] as const) {
      const o = new THREE.Group();
      o.position.set(x * R, R * 0.1, z * R);
      o.rotation.y = ry;
      g.add(o);
      put(o, blob(7, R * 0.52, R * 0.16, R * 0.42, 0.05, 12, 8), mat("honey", "satin"), { at: [0, 0, 0] });
      put(o, blob(8, R * 0.44, R * 0.15, R * 0.35, 0.05, 12, 8), mat("cream", "matte"), { at: [0, R * 0.07, 0] });
    }
    const glass = new THREE.Group();
    glass.position.set(R * 0.62, 0, R * 0.48);
    g.add(glass);
    put(glass, cyl(R * 0.3, R * 0.24, R * 0.78, 16, true), mat("porcelain", "gloss"), { at: [0, R * 0.39, 0] });
    put(glass, disc(R * 0.28, R * 0.05, 16), pal("white"), { at: [0, R * 0.74, 0], shadow: false });
    put(glass, torus(R * 0.3, R * 0.025, 3, 16), mat("sky", "gloss"), { at: [0, R * 0.78, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  },
  generic: (g, pal, R) => {
    const y = heap(R * 1.1, R * 0.4);
    for (let i = 0; i < 8; i++) { const a = i * 2.4, q = R * 0.72 * Math.sqrt((i + 0.4) / 8), x = Math.cos(a) * q, z = Math.sin(a) * q; put(g, blob(i % 3 + 6, R * 0.27, R * 0.08, R * 0.16, 0.14, 10, 6), pal("beef"), { at: [x, y(x, z) * 0.7 + R * 0.09, z], rot: [z * 3, i * 1.9, -x * 3] }); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4, q = R * (i % 2 ? 0.34 : 0.68), x = Math.cos(a) * q, z = Math.sin(a) * q; put(g, disc(R * 0.19, R * 0.055, 12), pal("carrot"), { at: [x, y(x, z) * 0.85 + R * 0.12, z], rot: [z * 5, 0, -x * 5] }); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.95, q = R * (i % 2 ? 0.2 : 0.5), x = Math.cos(a) * q, z = Math.sin(a) * q; put(g, leaf(R * 0.46, R * 0.34, 0.1, 0.22, i), pal(i % 2 ? "light" : "green"), { at: [x, y(x, z) * 0.85 + R * 0.15, z], rot: [0.1, a + 0.6, 0.15] }); }
    scallionBits(g, pal, (x, z) => y(x, z) + R * 0.16, R * 0.5, 6, 3);
  },
};
function friedEgg(g: G, pal: Pal, at: P3, r: number) {
  const w = memo(`fe${r}`, () => {
    const q = new THREE.LatheGeometry([[r, -r * 0.05], [r * 1.02, 0], [r * 0.94, r * 0.09], [r * 0.6, r * 0.13], [0, r * 0.15]].map(([x, y]) => new THREE.Vector2(x!, y!)), 16), p = q.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.09 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5); p.setX(i, x * k); p.setZ(i, z * k); }
    return smooth(q);
  });
  put(g, w, pal("white"), { at });
  put(g, sph(r * 0.4, 10, 6), mat("apricot", "gloss"), { at: [at[0] + r * 0.06, at[1] + r * 0.13, at[2]], scale: [1, 0.55, 1], shadow: false });
}
function hamSlice(g: G, pal: Pal, at: P3, rot: P3, r: number) {
  put(g, disc(r, r * 0.13, 12), pal("ham"), { at, rot });
  put(g, torus(r * 0.99, r * 0.07, 3, 12), mat("rose", "satin"), { at: [at[0] - Math.sin(rot[2]) * r * 0.065, at[1] + r * 0.065, at[2] + Math.sin(rot[0]) * r * 0.065], rot: [rot[0] + Math.PI / 2, 0, 0], shadow: false }).rotation.set(rot[0], rot[1], rot[2], "XYZ");
  const ring = g.children[g.children.length - 1]!; ring.rotateX(Math.PI / 2);
}

/* ---------- single ingredients ---------- */
export type Ingredient = "tomato" | "egg" | "scallion" | "carrot" | "pork" | "ginger" | "greens" | "garlic" | "noodles" | "ham";
/** raw: the whole thing, lying along X, floor at y = 0. */
const WHOLE: Record<Ingredient, (g: G) => void> = {
  tomato: (g) => {
    put(g, lobed([[0, 0.006], [0.022, 0.001], [0.041, 0.014], [0.048, 0.034], [0.044, 0.056], [0.028, 0.071], [0.011, 0.07], [0, 0.065]], 20, 5, 0.05), RAW("tomato"));
    for (let i = 0; i < 5; i++) put(g, leaf(0.03, 0.013, 0.15, 0, 0), RAW("green"), { at: [0, 0.069, 0], rot: [0.12, i * 1.257, 0], shadow: false });
    put(g, cyl(0.0025, 0.0035, 0.018, 5), RAW("green"), { at: [0.001, 0.077, 0], rot: [0, 0, -0.25], shadow: false });
  },
  egg: (g) => { for (const [x, z, ry] of [[-0.03, 0.006, 0.5], [0.032, -0.008, 2.2]] as const) put(g, lathe([[0, -0.034], [0.011, -0.0325], [0.02, -0.0265], [0.0258, -0.0165], [0.0272, -0.005], [0.0256, 0.009], [0.0208, 0.0225], [0.0135, 0.0325], [0.006, 0.0375], [0, 0.0385]], 18), mat(x < 0 ? "sand" : "cream", "satin"), { at: [x, 0.0265, z], rot: [Math.PI / 2, 0, ry] }); },
  scallion: (g) => {
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.013, q = (hash(i) - 0.5) * 0.02;
      put(g, tube([[-0.14 + q, 0.008, z], [-0.06, 0.009, z * 1.1]], 0.0062, 2, 6), RAW("stem"));
      put(g, tube([[-0.065, 0.009, z * 1.1], [0.03, 0.012, z * 1.5], [0.15 + q, 0.02 + (i % 2) * 0.01, z * 2.2]], 0.006, 5, 6), RAW(i % 2 ? "green" : "light"));
    }
    put(g, torus(0.026, 0.004, 4, 14), mat("apricot", "satin"), { at: [-0.035, 0.0095, 0], rot: [0, Math.PI / 2, 0], scale: [1.1, 0.38, 1], shadow: false });
  },
  carrot: (g) => {
    put(g, lathe([[0, -0.11], [0.006, -0.104], [0.013, -0.06], [0.0205, 0.0], [0.026, 0.06], [0.0245, 0.08], [0.012, 0.087], [0, 0.085]], 12), RAW("carrot"), { at: [0, 0.0255, 0], rot: [0, 0, Math.PI / 2 + 0.05] });
    for (const [ry, l] of [[-1.35, 0.07], [-1.75, 0.075], [-2.1, 0.06]] as const) put(g, leaf(l, 0.03, 0.3, 0.2, ry), RAW("green"), { at: [-0.082, 0.028, 0], rot: [-0.2, ry, 0] });
  },
  pork: (g) => porkCube(g, RAW, [0, 0.0345, 0], [0, 0, 0], 0.066, 2.6),
  ginger: (g) => { put(g, blob(3, 0.042, 0.018, 0.022, 0.16, 9, 6), RAW("ginger"), { at: [0, 0.018, 0] }); put(g, blob(4, 0.02, 0.014, 0.017, 0.14, 7, 5), RAW("ginger"), { at: [0.03, 0.017, 0.022], rot: [0, 0.7, 0] }); put(g, blob(6, 0.018, 0.013, 0.014, 0.14, 7, 5), RAW("ginger"), { at: [-0.022, 0.016, -0.02], rot: [0, -0.6, 0] }); },
  greens: (g) => {
    for (const [z, k, q] of [[-0.027, 0.96, 0], [0.028, 0.88, 0.2]] as const) { const o = new THREE.Group(); o.position.set(-0.075, 0, z); o.rotation.y = Math.PI / 2 + (z > 0 ? -0.06 : 0.06); o.scale.setScalar(k); g.add(o); bokChoy(o, RAW, q); }
  },
  garlic: (g) => {
    put(g, lobed([[0, 0], [0.014, 0.001], [0.027, 0.011], [0.0285, 0.022], [0.019, 0.036], [0.0065, 0.047], [0.0045, 0.062], [0, 0.063]], 24, 7, 0.13), RAW("white"));
    put(g, blob(1, 0.01, 0.0095, 0.018, 0.06, 7, 5), RAW("white"), { at: [0.042, 0.0095, 0.012], rot: [0, 0.6, 0] });
  },
  noodles: (g) => { // a dried bundle tied in the middle
    for (let i = 0; i < 15; i++) { const a = i * 2.4, q = 0.021 * Math.sqrt(i / 15), y = 0.021 + Math.sin(a) * q * 0.9; put(g, cyl(0.0042, 0.0042, 0.21 + hash(i) * 0.012, 5), RAW("noodle"), { at: [hash(i + 3) * 0.006, y, Math.cos(a) * q], rot: [0, 0, Math.PI / 2], shadow: i < 6 }); }
    put(g, cyl(0.0255, 0.0255, 0.03, 14, true), mat("terracotta", "matte"), { at: [0, 0.021, 0], rot: [0, 0, Math.PI / 2], scale: [0.95, 1, 1] });
  },
  ham: (g) => {
    put(g, lathe([[0, -0.075], [0.02, -0.074], [0.033, -0.066], [0.036, -0.05], [0.036, 0.062], [0.034, 0.064], [0, 0.064]], 14), RAW("ham"), { at: [0, 0.036, 0], rot: [0, 0, -Math.PI / 2] });
    for (const x of [-0.045, -0.005, 0.035]) put(g, torus(0.0362, 0.002, 4, 14), mat("cream", "satin"), { at: [x, 0.036, 0], rot: [0, Math.PI / 2, 0], shadow: false });
  },
};
/** chopped: pieces in a tidy row along X, first piece at -X. Returned one by one so they can appear in turn. */
const PIECES: Record<Ingredient, { n: number; make: (g: G, i: number, n: number) => void }> = {
  tomato: { n: 6, make: (g, i) => { const [a, b] = wedge(0.043, 1.1), at: P3 = [-0.07 + Math.floor(i / 2) * 0.058, 0.0004, i % 2 ? 0.03 : -0.03], rot: P3 = [0, [0.3, -0.5, 0.9, 0.2, -0.3, 0.7][i]! + (i % 2 ? -1.3 : 1.3), 0]; put(g, a, RAW("tomato"), { at, rot }); put(g, b, RAW("flesh"), { at, rot }); } },
  egg: { n: 1, make: (g) => { bowlWith(g, [0, 0, 0], 0.062, 0.05, "sky", (o) => { put(o, disc(0.05, 0.004, 18), mat("butter", "gloss"), { at: [0, 0.029, 0], shadow: false }); put(o, torus(0.022, 0.003, 4, 14, 4.6), mat("cream", "gloss"), { at: [0.002, 0.0335, 0.002], rot: [Math.PI / 2, 0, 0], shadow: false }); for (const [x, z] of [[-0.03, 0.012], [0.03, -0.018], [0.012, 0.034]] as const) put(o, sph(0.005, 6, 4), mat("cream", "gloss"), { at: [x, 0.033, z], scale: [1, 0.5, 1], shadow: false }); }); } },
  scallion: { n: 16, make: (g, i, n) => put(g, cyl(0.0075, 0.0075, 0.011, 7), RAW(i < 4 ? "stem" : i % 3 ? "green" : "light"), { at: [-0.12 + (i / n) * 0.25, 0.0075, Math.sin(i * 2.6) * 0.017], rot: [Math.PI / 2 * (i % 2), i, i % 2 ? 0.6 : 0], shadow: false }) },
  carrot: { n: 9, make: (g, i) => { const r = 0.0135 + i * 0.0014, q = new THREE.Group(); q.position.set(-0.075 + i * 0.0165, r * 0.62, (i % 2 ? 1 : -1) * 0.0012); q.rotation.set(0, 0, 0.72); g.add(q); put(q, disc(r, 0.007, 14), RAW("carrot"), {}); put(q, disc(r * 0.46, 0.0076, 8), mat("butter", "satin"), { shadow: false }); } },
  pork: { n: 6, make: (g, i) => porkCube(g, RAW, [-0.075 + Math.floor(i / 2) * 0.066, 0.0225, i % 2 ? 0.026 : -0.026], [0, (hash(i) - 0.5) * 0.5, 0], 0.043) },
  ginger: { n: 5, make: (g, i) => put(g, loft(0.04 - (i % 2) * 0.006, 0.028, 0.013, [[0.001, 0], [0, 0.002], [0.0015, 0.0048]], 2), RAW("ginger"), { at: [-0.045 + i * 0.021, 0.004 + i * 0.0015, (i % 2) * 0.006], rot: [0, 0.3 + i * 0.2, 0.2] }) },
  greens: { n: 10, make: (g, i) => i < 5 ? put(g, loft(0.026, 0.018, 0.008, [[0.004, 0], [0, 0.004], [0.001, 0.011], [0.006, 0.014]], 2), RAW("stem"), { at: [-0.1 + i * 0.02, 0, (i % 2 ? 1 : -1) * 0.014], rot: [0, i * 0.8, 0] }) : put(g, leaf(0.062, 0.052, 0.3, 0.1, i), RAW(i % 2 ? "light" : "green"), { at: [0.005 + (i - 5) * 0.024, 0.003 + (i % 2) * 0.006, i % 2 ? 0.03 : -0.03], rot: [-0.05, i % 2 ? 2.9 : 0.25, i % 2 ? 0.2 : -0.2] }) },
  garlic: { n: 6, make: (g, i) => put(g, loft(0.026, 0.017, 0.008, [[0.001, 0], [0, 0.002], [0.001, 0.0042]], 2), RAW("white"), { at: [-0.045 + i * 0.017, 0.003 + (i % 2) * 0.002, (i % 2 ? 0.012 : -0.008)], rot: [0.05, i * 0.9, 0.12], shadow: false }) },
  noodles: { n: 1, make: (g) => { for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 0.036 + 0.02 * hash(i), pts: P3[] = []; for (let j = 0; j < 7; j++) { const b = a + (j / 7) * Math.PI * 2; pts.push([Math.cos(a) * 0.014 + Math.cos(b) * r, 0.007 + i * 0.0035 + 0.004 * Math.sin(b * 2 + i), Math.sin(a) * 0.014 + Math.sin(b) * r]); } put(g, tube(pts, 0.0048, 14, 5, true), RAW("noodle"), { shadow: i > 5 }); } } },
  ham: { n: 6, make: (g, i) => hamSlice(g, RAW, [-0.07 + i * 0.026, 0.012, 0], [0, 0, 0.72], 0.033) },
};
function bowlWith(g: G, at: P3, r: number, h: number, c: ColorName, fill: (o: THREE.Group) => void) {
  put(g, bowlGeo(r, h, 18), mat(c, "satin"), { at });
  const o = new THREE.Group(); o.position.set(...at); g.add(o); fill(o); return o;
}
/** One ingredient, whole or cut. mount "surface". */
export function buildIngredient(name: Ingredient, state: "raw" | "chopped" = "raw"): Piece {
  const g = new THREE.Group();
  if (state === "raw") WHOLE[name](g); else for (let i = 0; i < PIECES[name].n; i++) PIECES[name].make(g, i, PIECES[name].n);
  mergeStatic(g);
  const b = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
  return piece(`food-${name}-${state}`, g, { footprint: [b.x, b.z], height: b.y, anchors: [], mount: "surface" });
}

/* ---------- 切菜區 ---------- */
const CHOP: Record<DishId, { board: Ingredient[]; bowls: Ingredient[] }> = {
  "tomato-egg": { board: ["scallion", "tomato"], bowls: ["egg", "scallion", "tomato"] },
  "braised-pork": { board: ["ginger", "pork"], bowls: ["scallion", "ginger", "garlic"] },
  veg: { board: ["garlic", "greens"], bowls: ["garlic", "carrot", "greens"] },
  noodles: { board: ["scallion", "ham"], bowls: ["egg", "scallion", "greens"] },
  "milk-bread": { board: ["ham"], bowls: ["egg"] },
  generic: { board: ["scallion", "carrot"], bowls: ["ginger", "carrot", "scallion"] },
};
/** 切菜區: board, knife, ingredients, prep bowls. 0.56 x 0.5, front (cook) at +Z.
    userData.setDish(id or name | null), userData.knife (hide it while a character holds one), userData.acts["切菜區"](k, t). */
export function buildChoppingStation(dish: string = "tomato-egg"): Piece {
  const g = new THREE.Group(), BZ = 0.055, BT = 0.036;
  // board with a hand hole and a juice groove
  const bw = 0.54, bd = 0.33;
  put(g, memo("board", () => {
    const b = profile("chopboard", (s) => {
      const r = 0.045, x = bw / 2, y = bd / 2;
      s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
      s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
      const h = new THREE.Path(), hx = -x + 0.042, hl = 0.036, hr = 0.0125; h.moveTo(hx - hr, -hl); h.absarc(hx, -hl, hr, Math.PI, 0, false); h.lineTo(hx + hr, hl); h.absarc(hx, hl, hr, 0, Math.PI, false); h.lineTo(hx - hr, -hl); s.holes.push(h);
    }, BT, 0.007, 5).clone(); b.rotateX(-Math.PI / 2); b.translate(0, BT / 2, 0); return b;
  }), mat("oak", "satin"), { at: [0, 0, BZ] });
  put(g, loft(0.426, 0.288, 0.036, [[0, BT - 0.001], [0, BT + 0.0006]], 4, true, false), mat("honey", "satin"), { at: [0.035, 0, BZ], shadow: false });
  put(g, loft(0.41, 0.272, 0.03, [[0, BT - 0.001], [0, BT + 0.0023]], 4, true, false), mat("oak", "satin"), { at: [0.035, 0, BZ], shadow: false });
  const bowls: P3[] = [[-0.175, 0, -0.185], [0, 0, -0.195], [0.175, 0, -0.185]];
  for (const b of bowls) put(g, bowlGeo(0.068, 0.052, 18), mat("porcelain", "gloss"), { at: b });
  mergeStatic(g);
  // knife: origin at the tip of the edge, blade along +X
  const knife = new THREE.Group(); knife.name = "mv-knife"; g.add(knife);
  const kb = new THREE.Group(); kb.name = "knife-body"; knife.add(kb);
  put(kb, profile("blade", (s) => { s.moveTo(0, 0.002); s.quadraticCurveTo(0.07, -0.004, 0.185, 0.0); s.lineTo(0.187, 0.046); s.lineTo(0.09, 0.047); s.quadraticCurveTo(0.03, 0.042, 0, 0.002); }, 0.005, 0.0015, 6), mat("steel", "metal"));
  put(kb, loft(0.115, 0.017, 0.008, [[0.004, 0], [0, 0.005], [0, 0.02], [0.004, 0.026]], 2), mat("walnut", "satin"), { at: [0.248, 0.022, 0] });
  put(kb, loft(0.012, 0.019, 0.004, [[0.001, 0], [0, 0.003], [0, 0.026], [0.001, 0.029]], 1), mat("brass", "metal"), { at: [0.192, 0.0205, 0] });
  for (const x of [0.225, 0.268]) put(kb, cyl(0.0036, 0.0036, 0.0185, 8), mat("brass", "metal"), { at: [x, 0.0355, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  mergeStatic(kb);
  // food
  type Lane = { whole: THREE.Group; wx: number; bits: THREE.Group[]; z: number; len: number };
  type Set = { root: THREE.Group; lanes: Lane[]; bowls: THREE.Group[] };
  const sets = new Map<DishId, Set>();
  let cur: Set | null = null, last: [number, number] = [0, 0];
  const make = (id: DishId): Set => {
    const root = new THREE.Group(); root.name = `mv-food-${id}`; g.add(root);
    const spec = CHOP[id], zs = [BZ - 0.092, BZ + 0.022];
    const lanes = spec.board.map((n, i): Lane => {
      const z = zs[i]!, whole = new THREE.Group(), inner = new THREE.Group(); WHOLE[n](inner); mergeStatic(inner);
      const b = new THREE.Box3().setFromObject(inner); inner.position.x = -b.max.x; whole.add(inner); // pivot on the right end: it is eaten up from the left
      whole.position.set(0.035 + b.max.x, BT + 0.002, z); root.add(whole);
      const P = PIECES[n], m = Math.min(P.n, 6), bits = Array.from({ length: m }, (_, c) => { const o = new THREE.Group(); for (let j = 0; j < P.n; j++) if (Math.floor((j * m) / P.n) === c) P.make(o, j, P.n); mergeStatic(o); o.position.set(0.035, BT + 0.002, z); o.visible = false; root.add(o); return o; });
      return { whole, wx: b.max.x, bits, z, len: b.max.x - b.min.x };
    });
    const bs = spec.bowls.map((n, i) => {
      const o = new THREE.Group(); o.position.set(...bowls[i]!); root.add(o);
      if (n === "egg") { put(o, disc(0.056, 0.004, 18), mat("butter", "gloss"), { at: [0, 0.03, 0], shadow: false }); put(o, torus(0.024, 0.003, 4, 14, 4.4), mat("cream", "gloss"), { at: [0, 0.0345, 0], rot: [Math.PI / 2, 0, 0.6], shadow: false }); }
      else if (n === "scallion") { put(o, blob(2, 0.053, 0.016, 0.053, 0.06, 12, 6), RAW("green"), { at: [0, 0.03, 0] }); scallionBits(o, RAW, (x, z) => 0.043 - (x * x + z * z) * 4, 0.045, 13, 5); }
      else if (n === "greens") for (let j = 0; j < 6; j++) put(o, leaf(0.056, 0.046, 0.3, 0.24, j), RAW(j % 2 ? "light" : "green"), { at: [Math.cos(j * 2.1) * 0.014, 0.022 + j * 0.003, Math.sin(j * 2.1) * 0.014], rot: [-0.2, j * 1.1, 0] });
      else { put(o, blob(1, 0.05, 0.014, 0.05, 0.05, 12, 6), n === "tomato" ? RAW("tomato") : n === "carrot" ? RAW("carrot") : n === "ginger" ? RAW("ginger") : RAW("stem"), { at: [0, 0.022, 0] });
        for (let j = 0; j < 7; j++) { const a = j * 2.4, q = 0.04 * Math.sqrt(j / 7), at: P3 = [Math.cos(a) * q, 0.036 - q * 0.12, Math.sin(a) * q], rot: P3 = [0.35 * Math.sin(a), j, 0.35 * Math.cos(a)];
          if (n === "tomato") { const [s, f] = wedge(0.024, 1.15), y: P3 = [at[0], 0.031, at[2]]; put(o, s, RAW("tomato"), { at: y, rot }); put(o, f, RAW("flesh"), { at: y, rot }); }
          else if (n === "carrot") put(o, disc(0.0175, 0.006, 10), RAW("carrot"), { at, rot });
          else put(o, loft(0.026, 0.018, 0.008, [[0.001, 0], [0, 0.002], [0.001, 0.0045]], 2), RAW(n === "ginger" ? "ginger" : "white"), { at, rot }); } }
      mergeStatic(o); return o;
    });
    return { root, lanes, bowls: bs };
  };
  const rest = { p: new THREE.Vector3(-0.1, BT + 0.004, BZ + 0.15), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)) };
  const qa = new THREE.Quaternion(), va = new THREE.Vector3();
  const act = (k: number, t: number) => {
    last = [k, t];
    let kx = 0.04, kz = BZ, busy = 0;
    cur?.lanes.forEach((L, i, all) => {
      const u = THREE.MathUtils.clamp(k * 1.02 * all.length - i, 0, 1), n = L.bits.length;
      L.whole.visible = u < 0.98; L.whole.scale.x = Math.max(1 - u, 0.02);
      L.bits.forEach((b, j) => { const v = THREE.MathUtils.clamp(u * (n + 1) - j, 0, 1); b.visible = v > 0.02; b.scale.setScalar(Math.max(0.3 + 0.7 * v, 0.01)); b.position.y = BT + 0.002; });
      if (u > 0 && (u < 1 || i === all.length - 1)) { kx = 0.035 + L.wx - L.len * (1 - u); kz = L.z; busy = 1; }
      cur!.bowls[i + 1]?.scale.setScalar(Math.max(THREE.MathUtils.clamp(u * 1.6 - 0.6, 0, 1), 0.001));
    });
    // knife: flat on the board at rest, then standing across the food, rocking on its tip
    const e = ease(Math.min(1, k * 8)) * (busy ? 1 : 0), rock = 0.16 + 0.2 * Math.abs(Math.sin(t * 7.5));
    qa.setFromEuler(new THREE.Euler(0, -Math.PI / 2 + 0.12, rock, "YXZ"));
    va.set(kx, BT + 0.004, kz - 0.085);
    knife.position.lerpVectors(rest.p, va, e); knife.position.y += Math.sin(e * Math.PI) * 0.05; knife.quaternion.slerpQuaternions(rest.q, qa, e);
  };
  const setDish = (d: string | null) => {
    if (cur) cur.root.visible = false;
    cur = null;
    if (d !== null) { const id = dishId(d); cur = sets.get(id) ?? make(id); sets.set(id, cur); cur.root.visible = true; }
    act(...last);
  };
  const p = piece("chopping-station", g, { label: "切菜區", footprint: [0.56, 0.5], height: 0.12, mount: "surface", anchors: [{ name: "use", at: [0, 0, 0.55], facing: Math.PI, pose: "stand", approach: [0, 0.55] }] }, act);
  Object.assign(p.userData, { setDish, knife, acts: { "切菜區": act } });
  setDish(dish);
  return p;
}

/* ---------- 煮飯區: pan and pot ---------- */
/** Food in a vessel: four clusters that toss in turn, colour sliding from raw to cooked. */
function vesselFood(g: THREE.Group, R: number, floor: number, toss: number) {
  const root = new THREE.Group(); root.name = "mv-food"; root.position.y = floor; root.visible = false; g.add(root);
  const pal = cooking(), sets = new Map<DishId, THREE.Group>();
  let cur: THREE.Group | null = null;
  const setDish = (d: string | null) => {
    if (cur) cur.visible = false;
    cur = null;
    if (d === null) return;
    const id = dishId(d);
    let s = sets.get(id);
    if (!s) {
      const all = new THREE.Group(); FOOD[id](all, pal, R); s = new THREE.Group(); s.name = `food-${id}`;
      const cl = Array.from({ length: 4 }, () => { const c = new THREE.Group(); s!.add(c); return c; });
      [...all.children].forEach((m, i) => cl[id === "noodles" ? (i < 10 ? 0 : 1 + (i % 3)) : i % 4]!.add(m));
      cl.forEach((c) => mergeStatic(c)); root.add(s); sets.set(id, s);
    }
    s.visible = true; cur = s;
  };
  const update = (k: number, t: number) => {
    root.visible = k > 0.02 && !!cur;
    if (!cur || !root.visible) return;
    const a = ease(Math.min(1, k * 2.5)); root.scale.set(0.6 + 0.4 * a, Math.max(a, 0.02), 0.6 + 0.4 * a);
    pal.set(ease(THREE.MathUtils.clamp((k - 0.25) / 0.7, 0, 1)));
    cur.children.forEach((c, i) => { const w = Math.max(0, Math.sin(t * 5 + i * 1.6)); c.position.y = w * w * toss; c.rotation.y = Math.sin(t * 1.7 + i * 2) * 0.1; c.rotation.x = Math.sin(t * 5 + i) * toss * 1.2; });
  };
  return { setDish, update };
}
/** Wok-style frying pan. Sits on a burner; origin at the centre of its base. Handle points to +X/+Z. */
export function buildPan(dish: string | null = "tomato-egg"): Piece {
  const g = new THREE.Group(), dark = mat("charcoal", "satin");
  put(g, lathe([[0, 0.002], [0.1, 0], [0.112, 0.004], [0.15, 0.03], [0.176, 0.062], [0.18, 0.066], [0.176, 0.069], [0.17, 0.062], [0.142, 0.032], [0.104, 0.011], [0, 0.009]], 28), dark);
  put(g, torus(0.1765, 0.0045, 4, 28), mat("steel", "metal"), { at: [0, 0.0665, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  const h = new THREE.Group(); h.rotation.y = -0.7; g.add(h);
  put(h, tube([[0.165, 0.05, 0], [0.2, 0.064, 0], [0.232, 0.076, 0]], 0.011, 5, 8), mat("steel", "metal"));
  put(h, lathe([[0, 0], [0.011, 0.001], [0.0135, 0.012], [0.0125, 0.05], [0.0155, 0.11], [0.0145, 0.128], [0, 0.135]], 10), mat("honey", "satin"), { at: [0.222, 0.0725, 0], rot: [0, 0, -Math.PI / 2 + 0.3] });
  mergeStatic(g);
  const food = vesselFood(g, 0.118, 0.012, 0.022), st = steam(g, [0, 0.09, 0], 4, 0.055, 0.4);
  const act = (k: number, t: number) => { food.update(k, t); st(Math.max(0, k * 1.4 - 0.4), t); };
  const p = piece("pan", g, { label: "煮飯區", footprint: [0.36, 0.36], height: 0.13, anchors: [], mount: "surface" }, act);
  Object.assign(p.userData, { setDish: food.setDish, acts: { "煮飯區": act } });
  food.setDish(dish); act(0, 0);
  return p;
}
/** Soup pot. The lid ("mv-lid", userData.lid) slides ajar and rattles while cooking, so the food shows. */
export function buildPot(dish: string | null = "noodles"): Piece {
  const g = new THREE.Group(), body = mat("cream", "gloss"), R = 0.15, H = 0.16;
  put(g, lathe([[0, 0.003], [R * 0.84, 0], [R * 0.95, 0.012], [R, 0.04], [R, H - 0.012], [R * 1.03, H], [R * 0.99, H + 0.002], [R * 0.94, H - 0.014], [R * 0.93, 0.03], [R * 0.8, 0.012], [0, 0.011]], 28), body);
  put(g, torus(R * 1.012, 0.0045, 4, 28), mat("brass", "metal"), { at: [0, H - 0.001, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  for (const s of [-1, 1]) put(g, tube([[s * R * 0.97, H * 0.72, -0.042], [s * (R + 0.032), H * 0.75, -0.032], [s * (R + 0.038), H * 0.76, 0], [s * (R + 0.032), H * 0.75, 0.032], [s * R * 0.97, H * 0.72, 0.042]], 0.0095, 12, 6), mat("honey", "satin"));
  mergeStatic(g);
  const lid = new THREE.Group(); lid.name = "mv-lid"; lid.position.y = H; g.add(lid);
  put(lid, lathe([[R * 0.9, 0.0], [R * 1.0, 0.001], [R * 1.01, 0.008], [R * 0.9, 0.022], [R * 0.55, 0.04], [R * 0.2, 0.047], [0, 0.048]], 28), body);
  put(lid, lathe([[0.008, 0.044], [0.009, 0.056], [0.021, 0.064], [0.0225, 0.074], [0.014, 0.082], [0, 0.083]], 14), mat("honey", "satin"));
  mergeStatic(lid);
  const food = vesselFood(g, R * 0.92, 0.055, 0.008), st = steam(g, [0.03, H + 0.03, 0.02], 5, 0.065, 0.45);
  const act = (k: number, t: number) => {
    food.update(k, t); st(Math.max(0, k * 1.4 - 0.4), t);
    const o = ease(Math.min(1, k * 2)), r = k > 0.6 ? Math.abs(Math.sin(t * 13)) * Math.max(0, Math.sin(t * 1.9)) : 0;
    lid.position.set(-0.115 * o, H + 0.012 * Math.sin(o * Math.PI) + 0.004 * o + r * 0.006, -0.085 * o); lid.rotation.set(-0.12 * o + r * 0.02, 0, 0.2 * o + r * 0.035);
  };
  const p = piece("pot", g, { label: "煮飯區", footprint: [0.38, 0.32], height: 0.24, anchors: [], mount: "surface" }, act);
  Object.assign(p.userData, { setDish: food.setDish, lid, acts: { "煮飯區": act } });
  food.setDish(dish); act(0, 0);
  return p;
}

/* ---------- served food ---------- */
const WARE: Record<DishId, { deep: boolean; r: number; c: ColorName }> = { "tomato-egg": { deep: false, r: 0.158, c: "porcelain" }, "braised-pork": { deep: false, r: 0.15, c: "denim" }, veg: { deep: false, r: 0.158, c: "porcelain" }, noodles: { deep: true, r: 0.135, c: "sky" }, generic: { deep: false, r: 0.155, c: "sky" }, "milk-bread": { deep: false, r: 0.16, c: "porcelain" } };
function dish(id: DishId, scale = 1): { ware: THREE.Group; food: THREE.Group } {
  const w = WARE[id], ware = new THREE.Group(), food = new THREE.Group(), r = w.r * scale;
  if (w.deep) { put(ware, bowlGeo(r, 0.095 * scale, 24), mat(w.c, "gloss")); FOOD[id](food, COOKED, bowlIn(r, 0.62) * 0.97); food.position.y = 0.036 * scale; }
  else {
    const h = 0.034 * scale; put(ware, plateGeo(r, h, 26), mat(w.c, "gloss")); FOOD[id](food, COOKED, r * 0.72); food.position.y = plateFloor(h) + 0.001;
    if (w.c === "porcelain") put(ware, torus(r * 0.985, 0.0032, 4, 26), mat("denim", "gloss"), { at: [0, h * 1.01, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.7], shadow: false });
  }
  return { ware, food };
}
/** A finished dish on its plate or bowl. id or dish name. acts.eat(k) lowers the amount, acts.steam(k, t). */
export function buildServedDish(id: string = "tomato-egg"): Piece {
  const g = new THREE.Group(), q = dishId(id), d = dish(q); g.add(d.ware); mergeStatic(g);
  d.food.name = "mv-food"; mergeStatic(d.food); g.add(d.food);
  /* Short rise: food puffs stay below the seated nameplates. */
  const st = steam(g, [0, 0.07, 0], 3, 0.04, 0.15), eat = (k: number) => eaten(d.food, k);
  const r = WARE[q].r * 2;
  const p = piece(`dish-${q}`, g, { footprint: [r, r], height: 0.12, anchors: [], mount: "surface" }, (k, t) => st(k, t));
  Object.assign(p.userData, { acts: { eat, steam: st }, food: d.food }); st(0, 0);
  return p;
}
const eaten = (o: THREE.Object3D, k: number) => { const s = 1 - 0.62 * k; o.scale.set(s, 1 - 0.72 * k, s); o.visible = k < 0.995; };

/** Everything that appears on the table for 上桌 / 吃飯. Origin on the table top; put it at the dining set's userData.tableTop and hide its centre bowl.
    小團 eats at -Z, 小鼠 at +Z. userData.setDish(id or name), acts.eat(k, t), acts.steam(k, t). */
export function buildServedTable(main: string = "tomato-egg"): Piece {
  const g = new THREE.Group();
  const bowls: THREE.Group[] = [], settings: THREE.Group[] = [];
  for (const [s, c] of [[-1, "denim"], [1, "blush"]] as const) { // one group a person, so that it can go while they hold bowl and chopsticks
    const q = new THREE.Group(); q.name = `mv-setting-${s < 0 ? "tuan" : "shu"}`; g.add(q); settings.push(q);
    put(q, bowlGeo(0.062, 0.058, 20), mat(c, "satin"), { at: [s * -0.02, 0, s * 0.315] });
    chopsticks(q, [s * 0.11, 0, s * 0.3], s > 0 ? 0 : Math.PI); mergeStatic(q);
    const o = new THREE.Group(); o.name = "mv-rice"; o.position.set(s * -0.02, 0.012, s * 0.315); rice(o, [0, 0.03, 0], 0.0545, 0.042); mergeStatic(o); bowls.push(o); q.add(o);
  }
  // two side dishes: cucumber-and-carrot salad, seared tofu
  const sides: THREE.Group[] = [];
  const side = (x: number, z: number, fill: (o: THREE.Group) => void) => {
    const grp = new THREE.Group(); grp.name = "mv-side-group"; g.add(grp); sides.push(grp);
    put(grp, plateGeo(0.098, 0.022, 20), mat("porcelain", "gloss"), { at: [x, 0, z] });
    const o = new THREE.Group(); o.name = "mv-side"; o.position.set(x, plateFloor(0.022) + 0.001, z); fill(o); mergeStatic(o); grp.add(o);
  };
  side(-0.3, 0.05, (o) => { for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.052 * Math.sqrt((i + 0.3) / 9); put(o, disc(0.02, 0.006, 9), COOKED(i % 3 === 0 ? "carrot" : "light"), { at: [Math.cos(a) * q, 0.004 + (9 - i) * 0.0021, Math.sin(a) * q], rot: [0.3 * Math.sin(a), 0, -0.3 * Math.cos(a)] }); } });
  side(0.3, -0.05, (o) => { for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.026; put(o, loft(0.05, 0.022, 0.006, [[0.002, 0], [0, 0.004], [0, 0.024], [0.003, 0.028]], 1), COOKED("egg"), { at: [x, 0.003, 0], rot: [0, Math.PI / 2, -0.35] }); } put(o, blob(3, 0.05, 0.004, 0.016, 0.1, 10, 4), COOKED("sauce"), { at: [0, 0.031, 0], shadow: false }); scallionBits(o, COOKED, () => 0.034, 0.035, 5, 2); });
  mergeStatic(g);
  /* Breakfast settings: a bread plate and a glass of milk each, shown
     instead of the rice bowls, chopsticks and side dishes. */
  const breakfastSettings = new THREE.Group();
  breakfastSettings.name = "mv-breakfast";
  for (const s of [-1, 1] as const) {
    put(breakfastSettings, plateGeo(0.105, 0.02, 20), mat("porcelain", "gloss"), { at: [s * -0.02, 0, s * 0.315] });
    put(breakfastSettings, blob(7, 0.062, 0.02, 0.05, 0.05, 12, 8), mat("honey", "satin"), { at: [s * -0.02, 0.028, s * 0.315] });
    put(breakfastSettings, blob(8, 0.052, 0.018, 0.042, 0.05, 12, 8), mat("cream", "matte"), { at: [s * -0.02, 0.04, s * 0.315] });
    put(breakfastSettings, cyl(0.034, 0.028, 0.09, 14, true), mat("porcelain", "gloss"), { at: [s * 0.16, 0.045, s * 0.3] });
    put(breakfastSettings, disc(0.032, 0.006, 14), COOKED("white"), { at: [s * 0.16, 0.082, s * 0.3], shadow: false });
  }
  mergeStatic(breakfastSettings);
  breakfastSettings.visible = false;
  g.add(breakfastSettings);
  const mains = new Map<DishId, { root: THREE.Group; food: THREE.Group }>();
  let cur: { root: THREE.Group; food: THREE.Group } | null = null, lk = 0;
  const st = steam(g, [0, 0.08, 0], 4, 0.05, 0.18);
  const eat = (k: number) => { lk = k; bowls.forEach((b) => { b.scale.set(1 - 0.2 * k, Math.max(1 - 0.85 * k, 0.05), 1 - 0.2 * k); b.position.y = 0.012 + 0.0 * k; }); sides.forEach((s) => { const food = s.children.find((c) => c.name === "mv-side"); if (food) eaten(food, k * 0.9); }); if (cur) eaten(cur.food, k); };
  const setDish = (d: string | null) => {
    const breakfast = d !== null && dishId(d) === "milk-bread";
    settings.forEach((q) => { q.visible = !breakfast; });
    sides.forEach((q) => { q.visible = !breakfast; });
    breakfastSettings.visible = breakfast;
    if (cur) cur.root.visible = false;
    cur = null;
    if (d !== null) {
      const id = dishId(d); let m = mains.get(id);
      if (!m) { const q = dish(id), root = new THREE.Group(); root.name = `mv-main-${id}`; mergeStatic(q.ware); mergeStatic(q.food); root.add(q.ware, q.food); g.add(root); m = { root, food: q.food }; mains.set(id, m); }
      m.root.visible = !breakfast; cur = m;
    }
    eat(lk);
  };
  const p = piece("served-table", g, { label: "上菜", footprint: [0.8, 0.76], height: 0.14, anchors: [], mount: "surface" }, (k, t) => st(k, t));
  Object.assign(p.userData, { setDish, settings: { tuan: settings[0], shu: settings[1] }, acts: { eat, steam: st } }); st(0, 0);
  setDish(main);
  return p;
}

/** Used plates and bowls, stacked, with chopsticks on top. 0.34 x 0.26. Show in or beside the sink for 收碗洗碗. */
export function buildDirtyDishes(): Piece {
  const g = new THREE.Group(), por = mat("porcelain", "gloss");
  [0.115, 0.112, 0.1].forEach((r, i) => put(g, plateGeo(r, 0.022, 22), por, { at: [-0.05 + (i - 1) * 0.006, i * 0.0135, (i % 2) * 0.006], rot: [i * 0.012, 0, i === 2 ? 0.03 : 0] }));
  put(g, blob(4, 0.034, 0.0035, 0.024, 0.2, 14, 4), COOKED("sauce"), { at: [-0.075, 0.042, 0.03], shadow: false });
  for (const [x, z, t] of [[-0.09, -0.02, "green"], [-0.02, 0.05, "egg"], [-0.045, 0.055, "green"]] as const) put(g, blob(2, 0.009, 0.004, 0.006, 0.2, 6, 4), COOKED(t), { at: [x, 0.043, z], shadow: false });
  put(g, bowlGeo(0.058, 0.055, 20), mat("denim", "satin"), { at: [-0.03, 0.04, -0.025], rot: [0.05, 0, -0.06] });
  put(g, bowlGeo(0.058, 0.055, 20), mat("blush", "satin"), { at: [0.115, 0, 0.04] });
  put(g, blob(1, 0.022, 0.003, 0.018, 0.2, 8, 4), por, { at: [0.12, 0.0115, 0.04], shadow: false });
  for (const s of [0, 1]) put(g, cyl(0.0034, 0.0056, 0.22, 6), mat("walnut", "satin"), { at: [0.05 - s * 0.008, 0.074 + s * 0.002, 0.0 + s * 0.012], rot: [Math.PI / 2 - 0.12, 0, 0.9 + s * 0.18], shadow: false });
  mergeStatic(g);
  return piece("dirty-dishes", g, { label: "洗碗", footprint: [0.34, 0.25], height: 0.1, anchors: [], mount: "surface" });
}

/** 調味料: soy sauce, oil, chilli, salt in an oak tray with a brass rail, and a crock of utensils. 0.46 x 0.13. */
export function buildSeasoning(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), brass = mat("brass", "metal"), lab = mat("cream", "satin");
  const T = -0.06; // tray centre x
  put(g, loft(0.32, 0.105, 0.02, [[0.004, 0], [0, 0.004], [0, 0.012], [0.004, 0.016]], 3), oak, { at: [T, 0, 0] });
  for (const s of [-1, 1]) put(g, loft(0.014, 0.1, 0.006, [[0.001, 0.01], [0, 0.014], [0, 0.066], [0.004, 0.072]], 2, true, false), oak, { at: [T + s * 0.148, 0, 0] });
  put(g, cyl(0.0036, 0.0036, 0.29, 7), brass, { at: [T, 0.053, 0.043], rot: [0, 0, Math.PI / 2], shadow: false });
  put(g, cyl(0.0036, 0.0036, 0.29, 7), brass, { at: [T, 0.053, -0.043], rot: [0, 0, Math.PI / 2], shadow: false });
  const y = 0.016, L = (pts: [number, number][], c: ColorName, f: Finish, x: number, seg = 12) => put(g, lathe(pts, seg), mat(c, f), { at: [x, y, 0] });
  // soy sauce: tall shoulders, red cap, wide label
  let x = T - 0.105;
  L([[0, 0], [0.026, 0.001], [0.029, 0.006], [0.029, 0.09], [0.024, 0.108], [0.0115, 0.122], [0.011, 0.142], [0, 0.142]], "ink", "gloss", x);
  L([[0.0132, 0.138], [0.0138, 0.142], [0.0138, 0.16], [0.011, 0.163], [0, 0.163]], "terracotta", "satin", x, 12);
  put(g, cyl(0.0302, 0.0302, 0.044, 14, true), lab, { at: [x, y + 0.056, 0], shadow: false });
  // oil: slender golden bottle with a cork
  x = T - 0.038;
  L([[0, 0], [0.02, 0.001], [0.0235, 0.006], [0.0235, 0.076], [0.019, 0.1], [0.0085, 0.128], [0.008, 0.164], [0.0098, 0.168], [0, 0.17]], "brass", "gloss", x);
  L([[0.0072, 0.166], [0.008, 0.184], [0.0065, 0.187], [0, 0.187]], "oak", "satin", x, 10);
  // chilli jar: squat, round, cream lid
  x = T + 0.033;
  L([[0, 0], [0.025, 0.001], [0.031, 0.012], [0.032, 0.036], [0.026, 0.055], [0.023, 0.058], [0, 0.058]], "terracotta", "gloss", x);
  L([[0.0265, 0.056], [0.0275, 0.059], [0.0275, 0.072], [0.024, 0.077], [0, 0.079]], "cream", "satin", x);
  // salt shaker: waisted, brass top
  x = T + 0.103;
  L([[0, 0], [0.024, 0.001], [0.0255, 0.008], [0.018, 0.045], [0.0185, 0.062], [0, 0.062]], "porcelain", "gloss", x);
  L([[0.0192, 0.06], [0.0195, 0.066], [0.016, 0.08], [0.008, 0.087], [0, 0.088]], "brass", "metal", x);
  // crock with spoon, slotted turner and whisk
  const cx = 0.168;
  put(g, lathe([[0, 0], [0.04, 0.001], [0.047, 0.01], [0.049, 0.06], [0.0455, 0.094], [0.0475, 0.103], [0.044, 0.104], [0.041, 0.092], [0.042, 0.03], [0, 0.028]], 18), mat("sage", "satin"), { at: [cx, 0, 0] });
  const tool = (dx: number, dz: number, rz: number, rx: number, head: (o: THREE.Group) => void, w = oak) => { const o = new THREE.Group(); o.position.set(cx + dx, 0.032, dz); o.rotation.set(rx, 0, rz); g.add(o); put(o, cyl(0.0042, 0.0052, 0.16, 7), w, { at: [0, 0.08, 0] }); head(o); };
  tool(-0.012, 0.012, 0.17, 0.08, (o) => put(o, sph(0.022, 10, 7), oak, { at: [0, 0.176, 0], scale: [0.82, 1.15, 0.36] }));
  tool(0.014, 0.006, -0.2, 0.06, (o) => put(o, loft(0.04, 0.054, 0.011, [[0.002, 0], [0, 0.002], [0, 0.005], [0.002, 0.007]], 2), oak, { at: [0, 0.18, -0.0035], rot: [Math.PI / 2, 0, 0] }));
  tool(0.002, -0.016, -0.02, -0.16, (o) => { for (let i = 0; i < 3; i++) put(o, torus(0.02, 0.0016, 3, 14), brass, { at: [0, 0.186, 0], rot: [0, i * 1.047, 0], scale: [0.85, 1.5, 1], shadow: false }); }, brass);
  mergeStatic(g);
  return piece("seasoning", g, { label: "調味料", footprint: [0.46, 0.12], height: 0.24, anchors: [], mount: "surface" });
}
