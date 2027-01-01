/* Dining: table, chairs, the full set for 對坐吃飯, a place setting. Tableware shapes here are reused by food.ts. */
import * as THREE from "three";
import { mat, put, lathe, sph, cyl, piece, SIZE, type Anchor, type ColorName, type Piece } from "./lite";
import { mergeStatic } from "./bake";
import { smooth, tube } from "./soft";

type P3 = [number, number, number];
const cache = new Map<string, THREE.BufferGeometry>();
export const memo = (k: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  let g = cache.get(k);
  if (!g) cache.set(k, (g = make()));
  return g;
};

/** Low-triangle soft block: a rounded rectangle (w x d, corner r) swept through rings of [inset, y] from bottom to top.
    Normals follow the profile, so a few rings read as a rounded edge. Caps are flat unless the last ring closes to the middle. */
export const loft = (w: number, d: number, r: number, rings: [number, number][], nc = 3, capTop = true, capBottom = true) =>
  memo(`lo${[w, d, r, nc, capTop, capBottom]}|${rings}`, () => {
    const out: [number, number, number, number][] = [], q = Math.min(r, w / 2.001, d / 2.001);
    const cs: [number, number, number][] = [[w / 2 - q, d / 2 - q, 0], [-w / 2 + q, d / 2 - q, 1], [-w / 2 + q, -d / 2 + q, 2], [w / 2 - q, -d / 2 + q, 3]];
    for (const [cx, cz, i] of cs) for (let j = 0; j <= nc; j++) { const a = (i + j / nc) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); out.push([cx + c * q, cz + s * q, c, s]); }
    const n = out.length, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    const tan = rings.map((_, i) => { // profile normal: average of the neighbouring segments
      let a = 0, b = 0;
      const add = (p: [number, number], s: [number, number]) => { const dx = -(s[0] - p[0]), dy = s[1] - p[1], l = Math.hypot(dx, dy) || 1; a += dy / l; b += -dx / l; };
      if (i > 0) add(rings[i - 1]!, rings[i]!);
      if (i < rings.length - 1) add(rings[i]!, rings[i + 1]!);
      if (i === 0 && capBottom && rings.length > 2) { a = 0; b = -1; }
      if (i === rings.length - 1 && capTop && rings.length > 2) { a = 0; b = 1; }
      const l = Math.hypot(a, b) || 1; return [a / l, b / l] as const;
    });
    rings.forEach(([ins, y], i) => { const [h, v] = tan[i]!, sx = (w / 2 - ins) / (w / 2), sz = (d / 2 - ins) / (d / 2); for (const [x, z, nx, nz] of out) { pos.push(x * sx, y, z * sz); nor.push(nx * h, v, nz * h); uv.push(x / w + 0.5, z / d + 0.5); } });
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, e = b + n; idx.push(a, c, b, b, c, e); }
    const cap = (i: number, up: boolean) => {
      const base = pos.length / 3, y = rings[i]![1];
      for (let j = 0; j < n; j++) { const k = i * n + j; pos.push(pos[k * 3]!, y, pos[k * 3 + 2]!); nor.push(0, up ? 1 : -1, 0); uv.push(uv[k * 2]!, uv[k * 2 + 1]!); }
      for (let j = 1; j < n - 1; j++) up ? idx.push(base, base + j + 1, base + j) : idx.push(base, base + j, base + j + 1);
    };
    if (capTop) cap(rings.length - 1, true);
    if (capBottom) cap(0, false);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  });

/** Curved chair back: a lozenge-ended panel bent so its ends come forward (+Z). Centred, h tall, t thick. */
const bentBack = (w: number, h: number, t: number, bend: number, n = 9, m = 8) =>
  memo(`bb${[w, h, t, bend, n, m]}`, () => {
    const pos: number[] = [], idx: number[] = [], uv: number[] = [];
    for (let i = 0; i <= n; i++) {
      const u = -Math.cos((i / n) * Math.PI), e = Math.pow(Math.max(1 - Math.abs(u) ** 3.2, 0), 1 / 3.2), hh = (h / 2) * (0.18 + 0.82 * e) * (e > 0.02 ? 1 : 0.05), tt = (t / 2) * (0.35 + 0.65 * e) * (e > 0.02 ? 1 : 0.05);
      const x = u * w / 2, z = bend * u * u;
      for (let j = 0; j < m; j++) { const a = (j / m) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(x, Math.sign(s) * Math.abs(s) ** 0.45 * hh + 0.02 * (1 - u * u), z + Math.sign(c) * Math.abs(c) ** 0.7 * tt); uv.push(i / n, j / m); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, e = b + m; idx.push(a, c, b, b, c, e); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return smooth(g);
  });

/** Slim turned leg, top at y = 0, three rings only. */
const slimLeg = (h: number, top: number, foot: number, seg = 8) => lathe([[foot * 0.7, -h], [foot, -h + 0.008], [top, -h * 0.12], [top * 0.9, 0]], seg);

/* ---------- tableware (shared with food.ts) ---------- */
export const plateGeo = (r: number, h = 0.022, seg = 24) => lathe([[0, 0.002], [r * 0.56, 0], [r * 0.985, h * 0.84], [r, h], [r * 0.972, h * 1.05], [r * 0.62, h * 0.46], [0, h * 0.4]], seg);
/** inside floor of plateGeo */ export const plateFloor = (h = 0.022) => h * 0.42;
export const bowlGeo = (r: number, h: number, seg = 20) => lathe([[0, 0.003], [r * 0.45, 0], [r * 0.52, h * 0.1], [r * 0.84, h * 0.42], [r, h * 0.98], [r * 0.965, h], [r * 0.88, h * 0.68], [r * 0.64, h * 0.32], [0, h * 0.15]], seg);
/** Radius of the inside of bowlGeo at height fraction f. */
export const bowlIn = (r: number, f: number) => r * (f > 0.72 ? 0.9 + (f - 0.72) * 0.25 : f > 0.36 ? 0.7 + ((f - 0.36) / 0.36) * 0.2 : 0.4 + ((Math.max(f, 0.17) - 0.17) / 0.19) * 0.3);
/** A pair of chopsticks lying along Z, tips at -Z, 0.24 long. */
export function chopsticks(parent: THREE.Object3D, at: P3, ry = 0, rest = true, wood: ColorName = "walnut") {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.y = ry; parent.add(g);
  const y = rest ? 0.02 : 0.005;
  for (const s of [-1, 1]) put(g, cyl(0.0032, 0.0056, 0.24, 6), mat(wood, "satin"), { at: [s * 0.009, y, 0.02], rot: [-Math.PI / 2 - (rest ? 0.07 : 0), 0, s * 0.012], shadow: false });
  if (rest) put(g, loft(0.05, 0.018, 0.008, [[0.003, 0], [0, 0.004], [0.001, 0.01], [0.004, 0.0135]], 1), mat("porcelain", "gloss"), { at: [0, 0, -0.06], shadow: false });
  return g;
}
export function cup(parent: THREE.Object3D, at: P3, c: ColorName = "sage", fill: ColorName | null = "honey") {
  put(parent, lathe([[0, 0.003], [0.024, 0], [0.031, 0.012], [0.036, 0.06], [0.0365, 0.066], [0.033, 0.064], [0.029, 0.014], [0, 0.012]], 16), mat(c, "satin"), { at });
  if (fill) put(parent, new THREE.CircleGeometry(0.0318, 14).rotateX(-Math.PI / 2), mat(fill, "gloss"), { at: [at[0], at[1] + 0.052, at[2]], shadow: false });
}

/* ---------- furniture ---------- */
export const TABLE = { w: 1.42, d: 0.92, h: SIZE.tableH } as const;
function table(g: THREE.Group) {
  const { w, d, h } = TABLE, oak = mat("oak", "satin"), leg = mat("honey", "satin"), t = 0.052;
  // top: crisp soft upper edge, long undercut below so it looks thick but light
  put(g, loft(w, d, 0.27, [[0.075, h - t], [0.03, h - t * 0.78], [0.006, h - t * 0.5], [0, h - t * 0.32], [0.004, h - 0.006], [0.013, h]], 7), oak);
  put(g, loft(w - 0.36, d - 0.34, 0.12, [[0.012, h - t - 0.034], [0, h - t - 0.022], [0, h - t + 0.004]], 3, false), leg);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const m = put(g, slimLeg(h - t + 0.01, 0.036, 0.019, 10), leg, { at: [sx * (w / 2 - 0.24), h - t + 0.006, sz * (d / 2 - 0.2)] });
    m.rotation.set(-sz * 0.13, 0, sx * 0.15);
    m.scale.y = 1.012;
  }
}
/** Table alone: 1.42 x 0.92, top at 0.64. */
export function buildDiningTable(): Piece {
  const g = new THREE.Group(); table(g); mergeStatic(g);
  return piece("dining-table", g, { label: "餐桌", footprint: [TABLE.w, TABLE.d], height: TABLE.h, anchors: [] });
}

function chair(g: THREE.Object3D, c: ColorName, at: P3 = [0, 0, 0], ry = 0): THREE.Group {
  const o = new THREE.Group(); o.position.set(...at); o.rotation.y = ry; g.add(o);
  const oak = mat("oak", "satin"), wood = mat("honey", "satin");
  put(o, loft(0.43, 0.38, 0.13, [[0.03, 0.322], [0.006, 0.332], [0, 0.345], [0.004, 0.357], [0.014, 0.361]], 3), oak, { at: [0, 0, -0.015] });
  put(o, loft(0.375, 0.325, 0.11, [[0.01, 0.358], [0, 0.372], [0.006, 0.386], [0.03, 0.396], [0.1, 0.402]], 4, true, false), mat(c, "fabric"), { at: [0, 0, -0.015] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const m = put(o, slimLeg(0.332, 0.023, 0.0135, 6), wood, { at: [sx * 0.15, 0.33, sz * 0.14] });
    m.rotation.set(-sz * 0.15, 0, sx * 0.12); m.scale.y = 1.01;
  }
  for (const sx of [-1, 1]) put(o, tube([[sx * 0.135, 0.335, -0.155], [sx * 0.142, 0.5, -0.183], [sx * 0.15, 0.7, -0.217]], 0.0135, 4, 5), wood);
  put(o, bentBack(0.46, 0.19, 0.034, 0.075), oak, { at: [0, 0.655, -0.236], rot: [-0.16, 0, 0] });
  return o;
}
/** Chair: 0.46 x 0.5, seat at 0.40, back at 0.76. Front is +Z. */
export function buildDiningChair(color: ColorName = "butter"): Piece {
  const g = new THREE.Group(); chair(g, color); mergeStatic(g);
  return piece("dining-chair", g, { label: "餐椅", footprint: [0.46, 0.5], height: 0.77, anchors: [{ name: "seat", at: [0, SIZE.seatH, 0.01], facing: 0, pose: "sit", approach: [0, 0.6] }] });
}

/** 對坐吃飯: table, four chairs, runner, fruit bowl. The fruit bowl is `userData.centre` ("mv-centre"): hide it when food is served. */
export function buildDiningSet(o: { chairs?: [ColorName, ColorName, ColorName, ColorName] } = {}): Piece {
  const g = new THREE.Group(), cols = o.chairs ?? ["denim", "blush", "sage", "sage"];
  table(g);
  const cz = TABLE.d / 2 + 0.15, cx = TABLE.w / 2 + 0.13, S = SIZE.seatH;
  // mv- chairs stay movable: pulled out to sit, pushed in after standing
  const chairGroups = [
    chair(g, cols[0], [0, 0, -cz], 0), chair(g, cols[1], [0, 0, cz], Math.PI),
    chair(g, cols[2], [-cx, 0, 0], Math.PI / 2), chair(g, cols[3], [cx, 0, 0], -Math.PI / 2),
  ];
  chairGroups.forEach((c, i) => { c.name = `mv-chair-${i}`; });
  // linen runner with a sage band near each end
  const y = TABLE.h;
  put(g, loft(1.14, 0.3, 0.025, [[0, y - 0.002], [0.001, y + 0.004], [0.004, y + 0.0055]], 2, true, false), mat("linen", "fabric"), { shadow: false });
  for (const s of [-1, 1]) for (const [x, w] of [[0.5, 0.028], [0.458, 0.01]] as const) put(g, loft(w, 0.3, 0.003, [[0, y], [0.0005, y + 0.0066]], 1, true, false), mat("sage", "fabric"), { at: [s * x, 0, 0], shadow: false });
  // fruit bowl
  const c = new THREE.Group(); c.name = "mv-centre"; c.position.y = y + 0.005;
  put(c, lathe([[0, 0], [0.062, 0], [0.066, 0.012], [0.118, 0.048], [0.137, 0.078], [0.131, 0.08], [0.108, 0.053], [0.05, 0.024], [0, 0.022]], 18), mat("honey", "satin"));
  const fruit = (col: ColorName, x: number, yy: number, z: number, r: number, sy = 0.94, stem = true) => {
    put(c, sph(r, 10, 7), mat(col, col === "sage" ? "fabric" : "satin"), { at: [x, yy, z], scale: [1, sy, 1], rot: [x * 3, 0, z * 3] });
    if (stem) put(c, cyl(0.0022, 0.003, 0.02, 4), mat("honey", "satin"), { at: [x + z * 0.1, yy + r * sy + 0.004, z], shadow: false });
  };
  fruit("apricot", -0.05, 0.07, 0.032, 0.043, 0.94, false); fruit("terracotta", 0.046, 0.072, 0.038, 0.043); fruit("sage", 0.006, 0.072, -0.052, 0.042, 1.12); fruit("apricot", 0.004, 0.122, 0.004, 0.04, 0.94, false);
  put(c, sph(0.02, 6, 4), mat("sage", "fabric"), { at: [0.024, 0.162, 0.006], scale: [1.1, 0.16, 0.55], rot: [0, 0.4, 0.25], shadow: false });
  mergeStatic(c); g.add(c);
  mergeStatic(g);
  const W = TABLE.w + 0.76, D = TABLE.d + 0.8, ax = W / 2 + 0.28, az = D / 2 + 0.28;
  const a = (name: string, x: number, z: number, facing: number, approach: [number, number]): Anchor => ({ name, at: [x, S, z], facing, pose: "sit", approach });
  const p = piece("dining-set", g, {
    label: "餐桌", footprint: [W, D], height: 0.77,
    anchors: [a("seat-tuan", 0, -cz + 0.01, 0, [0, -az]), a("seat-shu", 0, cz - 0.01, Math.PI, [0, az]), a("seat-west", -cx + 0.01, 0, Math.PI / 2, [-ax, 0]), a("seat-east", cx - 0.01, 0, -Math.PI / 2, [ax, 0])],
  });
  p.userData.centre = c; p.userData.tableTop = [0, y + 0.0055, 0]; p.userData.chairGroups = chairGroups;
  return p;
}

/** One place at the table: plate, rice bowl, chopsticks on a rest, tea cup. The eater sits at +Z. 0.4 x 0.26. */
export function buildPlaceSetting(color: ColorName = "sage"): Piece {
  const g = new THREE.Group(), por = mat("porcelain", "gloss");
  put(g, loft(0.42, 0.29, 0.04, [[0, 0], [0.002, 0.004]], 3, true, false), mat("linen", "fabric"), { shadow: false });
  put(g, plateGeo(0.105, 0.02), por, { at: [0, 0.004, 0.02] });
  put(g, bowlGeo(0.058, 0.055, 20), mat(color, "satin"), { at: [0, 0.012, 0.02] });
  chopsticks(g, [0.15, 0.004, 0.02]);
  cup(g, [-0.145, 0.004, -0.07], color);
  mergeStatic(g);
  return piece("place-setting", g, { footprint: [0.42, 0.29], height: 0.075, anchors: [], mount: "surface" });
}
