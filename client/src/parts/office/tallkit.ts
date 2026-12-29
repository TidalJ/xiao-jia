/* Shapes shared by the two tall pantry pieces (fridge.ts, snacks.ts): lofted shells, and small food that reads by its outline. */
import * as THREE from "three";
import { mat, put, cyl, lathe, quarter, sleeve as label, sph, type ColorName, type Finish } from "./lod";
import { ease } from "./util";

type P3 = [number, number, number];
/** One ring of a shell: how far it lies inside the outline, and its z. crease = hard edge at this ring. round = corner radius of this ring (default: what is left of the outline's radius); use it to keep domed fronts free of mitre lines. */
export type Row = [inset: number, z: number, crease?: boolean, round?: number];
export interface SkinOpts {
  /** corner radius, or one per corner: top right, top left, bottom left, bottom right */ r?: number | [number, number, number, number];
  /** segments per corner */ n?: number; /** close the first / last ring with a flat fan */ cap0?: boolean; cap1?: boolean; /** join the last ring to the first (door frames) */ loop?: boolean;
  /** keep only some of the outline: corner index 0..3 (tr, tl, bl, br) and whether it is the straight run after that corner */ pick?: (corner: number, straight: boolean) => boolean;
}
/** Smooth shell around a rounded rectangle in XY. Rows run from the back over the outside to the front and on into the inside, so that every face looks outwards. */
export function skin(w: number, h: number, rows: Row[], o: SkinOpts = {}): THREE.BufferGeometry {
  const rr = Array.isArray(o.r) ? o.r : [o.r ?? 0.05, o.r ?? 0.05, o.r ?? 0.05, o.r ?? 0.05], n = quarter(Math.max(...rr, ...rows.map((q) => q[3] ?? 0)), o.n ?? 5), M = 4 * (n + 1);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], up: number[] = [], down: number[] = [];
  const ring = (inset: number, z: number, round = 0) => {
    const start = pos.length / 3, hx = w / 2 - inset, hy = h / 2 - inset;
    for (let c = 0; c < 4; c++) {
      const q = Math.min(Math.max(rr[c]! - inset, round, 0.0006), hx, hy), sx = c === 0 || c === 3 ? 1 : -1, sy = c < 2 ? 1 : -1;
      for (let j = 0; j <= n; j++) { const a = (c + j / n) * (Math.PI / 2), x = sx * (hx - q) + Math.cos(a) * q, y = sy * (hy - q) + Math.sin(a) * q; pos.push(x, y, z); uv.push(x / w + 0.5, y / h + 0.5); }
    }
    return start;
  };
  for (const [i, z, crease, round] of rows) { const a = ring(i, z, round); up.push(a); down.push(crease ? ring(i, z, round) : a); }
  const want = (i: number) => !o.pick || o.pick(Math.floor(i / (n + 1)), i % (n + 1) === n);
  const band = (p: number, q: number) => { for (let i = 0; i < M; i++) { if (!want(i)) continue; const j = (i + 1) % M; idx.push(p + i, p + j, q + i, p + j, q + j, q + i); } };
  for (let r = 0; r < rows.length - 1; r++) band(down[r]!, up[r + 1]!);
  if (o.loop) band(down[rows.length - 1]!, up[0]!);
  const fan = (s: number, z: number, flip: boolean) => { const c = pos.length / 3; pos.push(0, 0, z); uv.push(0.5, 0.5); for (let i = 0; i < M; i++) { const j = (i + 1) % M; if (flip) idx.push(c, s + j, s + i); else idx.push(c, s + i, s + j); } };
  if (o.cap0) fan(up[0]!, rows[0]![1], true);
  if (o.cap1) { const l = rows.length - 1; fan(down[l]!, rows[l]![1], false); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}
/** Quarter round between two rows. "z" leaves along z first, "in" leaves along the inset first. The end points are included. */
export function arc(from: [number, number], to: [number, number], first: "z" | "in", seg = 3): Row[] {
  const out: Row[] = []; for (let i = 0; i <= seg; i++) { const a = (i / seg) * (Math.PI / 2), s = Math.sin(a), c = 1 - Math.cos(a), di = to[0] - from[0], dz = to[1] - from[1]; out.push(first === "z" ? [from[0] + di * c, from[1] + dz * s] : [from[0] + di * s, from[1] + dz * c]); } return out;
}
/** Lay a skin flat: its z becomes the height, its front edge (−y) looks along +Z. */
export const lay = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
const cache = new Map<string, THREE.BufferGeometry>();
export const once = <T extends THREE.BufferGeometry>(k: string, make: () => T): T => { let g = cache.get(k); if (!g) cache.set(k, (g = make())); return g as T; };

/** Part of the way: 0 before a, 1 after b. */
export const part = (k: number, a: number, b: number) => Math.min(1, Math.max(0, (k - a) / (b - a)));
/** Eased swing with a tiny overshoot at the end (about 3 per cent). */
export const swing = (u: number) => ease(u) + 1.1 * u ** 4 * (1 - u);

/* ---------- food and drink ---------- */
/** Open sleeve around a round body: a label. */
const sleeve = (p: THREE.Object3D, at: P3, r: number, y0: number, y1: number, m: THREE.Material, seg: number, r1 = r, body = r) => put(p, label(r + 0.0016, r1 + 0.0016, y1 - y0, body, seg), m, { at: [at[0], at[1] + (y0 + y1) / 2, at[2]], rot: [0, 0, 0], shadow: false });
/** Drink can: necked at both ends, steel lid with a tab. h about 0.125. */
export function can(p: THREE.Object3D, at: P3, color: ColorName, h = 0.125, r = 0.036, band?: ColorName, seg = 9) {
  put(p, lathe([[r, 0], [r, h - 0.014], [r * 0.85, h]], seg), mat(color, "satin"), { at });
  put(p, lathe([[r * 0.87, h - 0.001], [r * 0.8, h + 0.003], [0.0001, h - 0.002]], seg), mat("steel", "metal"), { at, shadow: false });
  if (band) sleeve(p, at, r, h * 0.28, h * 0.6, mat(band, "satin"), seg);
}
/** Bottle with a rounded shoulder, a neck, a cap, and a label band. */
export function bottle(p: THREE.Object3D, at: P3, m: THREE.Material, cap: ColorName, h: number, r: number, o: { label?: ColorName; neck?: number; neckH?: number; shoulder?: number; seg?: number } = {}) {
  const nr = o.neck ?? r * 0.36, nh = o.neckH ?? h * 0.2, sh = o.shoulder ?? h * 0.2, b = h - nh - sh, seg = o.seg ?? 10;
  put(p, lathe([[r, 0], [r, b], [r * 0.82, b + sh * 0.5], [nr, b + sh], [nr * 0.94, h]], seg), m, { at });
  put(p, lathe([[nr * 1.3, h - 0.018], [nr * 1.24, h + 0.01], [0.0001, h + 0.013]], 8), mat(cap, "satin"), { at, shadow: false });
  if (o.label) sleeve(p, at, r, b * 0.26, b * 0.84, mat(o.label, "satin"), seg);
}
/** Apple with a dimple and a stalk. */
export function apple(p: THREE.Object3D, at: P3, color: ColorName, r = 0.045, rot: P3 = [0, 0, 0]) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.set(...rot); p.add(g);
  put(g, lathe([[r * 0.42, 0], [r * 0.95, r * 0.62], [r * 0.95, r * 1.2], [r * 0.5, r * 1.76], [0.0001, r * 1.5]], 8), mat(color, "satin"));
  put(g, cyl(r * 0.05, r * 0.08, r * 0.6, 4, true), mat("walnut"), { at: [r * 0.04, r * 1.76, 0], rot: [0, 0, -0.25], shadow: false });
}
/** Pear, leaning if you turn it. */
export function pear(p: THREE.Object3D, at: P3, color: ColorName, r = 0.042, rot: P3 = [0, 0, 0]) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.set(...rot); p.add(g);
  put(g, lathe([[r * 0.45, 0], [r, r * 0.7], [r * 0.9, r * 1.25], [r * 0.5, r * 2.1], [0.0001, r * 2.64]], 8), mat(color, "satin"));
  put(g, cyl(r * 0.05, r * 0.08, r * 0.55, 4, true), mat("walnut"), { at: [r * 0.04, r * 2.8, 0], rot: [0, 0, -0.3], shadow: false });
}
/** Tapered cup (yoghurt, noodles) with a coloured band and a foil lid. tab = angle of the lid's pull tab. */
export function cup(p: THREE.Object3D, at: P3, body: ColorName, band: ColorName, lid: ColorName, h: number, rb: number, rt: number, seg = 9, tab?: number) {
  const R = (y: number) => rb + (rt - rb) * (y / h);
  put(p, lathe([[rb, 0], [R(h * 0.93), h * 0.93], [rt * 1.07, h]], seg), mat(body, "satin"), { at });
  sleeve(p, at, R(h * 0.2), h * 0.2, h * 0.74, mat(band, "satin"), seg, R(h * 0.74), rt * 1.07);
  put(p, lathe([[rt * 1.1, h - 0.002], [rt * 1.06, h + 0.005], [0.0001, h + 0.006]], seg), mat(lid, "satin"), { at, shadow: false });
  if (tab !== undefined) put(p, cyl(0.016, 0.016, 0.004, 6), mat(lid, "satin"), { at: [at[0] + Math.sin(tab) * rt * 1.14, at[1] + h + 0.001, at[2] + Math.cos(tab) * rt * 1.14], shadow: false });
}

/* ---------- crisp bags ---------- */
/** Half thickness of a filled bag at (x, y); y runs from 0 at the foot to h. */
export function bagZ(w: number, h: number, t: number, x: number, y: number): number {
  const s = h * 0.1, v = Math.min(1, Math.max(0, (y - s) / (h - 2 * s))), up = Math.sin(Math.PI * v), u = Math.min(1, Math.abs((2 * x) / (w * (1 - 0.07 * up))));
  if (v <= 0 || v >= 1) return 0.003;
  const end = Math.min(v, 1 - v), fold = Math.cos((x / w) * Math.PI * 7) * Math.exp(-end * 11) * 0.16 * up;
  return 0.003 + t * (Math.pow(up, 0.55) + fold) * Math.pow(1 - Math.pow(u, 2.7), 0.62) * (1 - 0.1 * v);
}
function sheetOf(w: number, h: number, nx: number, ys: number[], z: (x: number, y: number) => number, squeeze: boolean, back = false): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], s = h * 0.1;
  for (const y of ys) for (let i = 0; i <= nx; i++) { const v = Math.min(1, Math.max(0, (y - s) / (h - 2 * s))), hw = (w / 2) * (squeeze ? 1 - 0.07 * Math.sin(Math.PI * v) : 1), c = -Math.cos((i / nx) * Math.PI), x = hw * (0.55 * c + 0.45 * ((2 * i) / nx - 1)); pos.push(x, y, z(x, y)); uv.push(i / nx, y / h); }
  const M = nx + 1; for (let r = 0; r < ys.length - 1; r++) for (let i = 0; i < nx; i++) { const a = r * M + i, b = a + 1, c = a + M, d = c + 1; if (back) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Crimped seal with a zigzag edge: fine ribs and teeth. */
function sealGeo(w: number, sh: number, teeth: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], n = teeth * 2, v = (x: number, y: number, z: number) => { pos.push(x, y, z); uv.push(0, 0); };
  for (let i = 0; i < n; i++) { const x0 = -w / 2 + (w * i) / n, x1 = -w / 2 + (w * (i + 1)) / n, z0 = i % 2 ? 0.0055 : 0.0025, z1 = i % 2 ? 0.0025 : 0.0055, y0 = sh - (i % 2 ? 0 : 0.005), y1 = sh - (i % 2 ? 0.005 : 0); v(x0, 0, z0); v(x1, 0, z1); v(x0, y0, z0); v(x1, 0, z1); v(x1, y1, z1); v(x0, y0, z0); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
/** A flat shape laid over the bag's belly; `at(i)` gives the i-th outline point, counted anticlockwise, from the shape's centre. */
function decal(w: number, h: number, t: number, cy: number, n: number, at: (i: number) => [number, number]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], P = (x: number, y: number) => { pos.push(x, cy + y, bagZ(w, h, t, x, cy + y) + 0.003); uv.push(0, 0); };
  P(0, 0); for (const s of [0.55, 1]) for (let i = 0; i < n; i++) { const [x, y] = at(i); P(x * s, y * s); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + i, 1 + j, 1 + i, 1 + n + i, 1 + j, 1 + j, 1 + n + i, 1 + n + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export type Mark = "circle" | "star" | "wave" | "heart";
/** Puffy crisp bag standing on its lower seal: two colours, one mark. */
export function bag(p: THREE.Object3D, at: P3, main: ColorName, second: ColorName, mark: Mark, markColor: ColorName, w = 0.17, h = 0.25, t = 0.05, turn = 0, lean = -0.1) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.set(lean, turn, 0, "YXZ"); p.add(g);
  const s = h * 0.1, k = `${w},${h},${t}`, z = (x: number, y: number) => bagZ(w, h, t, x, y), split = h * 0.36, fab: Finish = "satin";
  const ys = (a: number, b: number, list: number[]) => [a, ...list.map((v) => s + (h - 2 * s) * v).filter((y) => y > a + 0.004 && y < b - 0.004), b], all = [0.08, 0.24, 0.55, 0.78, 0.93];
  put(g, once(`bagU${k}`, () => sheetOf(w, h, 6, ys(split, h - s, all), z, true)), mat(main, fab));
  put(g, once(`bagL${k}`, () => sheetOf(w, h, 6, ys(s, split, all), z, true)), mat(second, fab));
  put(g, once(`bagB${k}`, () => sheetOf(w, h, 2, ys(s, h - s, [0.24, 0.55, 0.93]), (x, y) => -z(x, y), true, true)), mat(main, fab));
  const seal = once(`bagS${w},${s}`, () => sealGeo(w, s, 7)); put(g, seal, mat(main, fab), { at: [0, h - s, 0] }); put(g, seal, mat(second, fab), { at: [0, s, 0], rot: [0, 0, Math.PI] });
  const cy = h * 0.6, r = w * 0.27;
  const polar = (n: number, q: (i: number) => number) => (i: number): [number, number] => { const a = (i / n) * Math.PI * 2 + Math.PI / 2; return [Math.cos(a) * q(i), Math.sin(a) * q(i)]; };
  if (mark === "circle") put(g, once(`dc${k}`, () => decal(w, h, t, cy, 14, polar(14, () => r))), mat(markColor, fab), { shadow: false });
  if (mark === "star") put(g, once(`ds${k}`, () => decal(w, h, t, cy, 10, polar(10, (i) => (i % 2 ? r * 0.58 : r * 1.2)))), mat(markColor, fab), { shadow: false });
  if (mark === "heart") put(g, once(`dh${k}`, () => decal(w, h, t, cy, 18, (i) => { const a = -(i / 18) * Math.PI * 2; return [(r / 15) * 16 * Math.sin(a) ** 3, (r / 15) * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 1.5)]; })), mat(markColor, fab), { shadow: false });
  if (mark === "wave") put(g, once(`dw${k}`, () => { const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = 12, hw = w * 0.4; for (let i = 0; i <= n; i++) { const x = -hw + (2 * hw * i) / n, c = cy + Math.sin((i / n) * Math.PI * 4) * h * 0.035; for (const o of [-1, 0, 1]) { const y = c + o * h * 0.055; pos.push(x, y, z(x, y) + 0.003); uv.push(0, 0); } } for (let i = 0; i < n; i++) for (const o of [0, 1]) { const a = i * 3 + o; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(idx); q.computeVertexNormals(); return q; }), mat(markColor, fab), { shadow: false });
  return g;
}
/** Flow-wrapped bar lying along x, broad side towards +Z: soft belly, flat crimped ends. */
export function bar(p: THREE.Object3D, at: P3, color: ColorName, rot: P3 = [0, 0, 0], l = 0.14, w = 0.052, t = 0.028) {
  const g = once(`bar${l},${w},${t}`, () => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], xs = [-0.5, -0.37, 0.37, 0.5], m = 6;
    xs.forEach((u, r) => { const flat = r === 0 || r === 3; for (let i = 0; i < m; i++) { const a = (i / m) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(u * l, c * (w / 2), flat ? -s * 0.002 : -s * (t / 2) * 1.15); uv.push(0, 0); } });
    for (let r = 0; r < xs.length - 1; r++) for (let i = 0; i < m; i++) { const a = r * m + i, b = r * m + ((i + 1) % m), c = a + m, d = b + m; idx.push(a, b, c, b, d, c); }
    const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(idx); q.computeVertexNormals(); return q;
  });
  put(p, g, mat(color, "satin"), { at, rot });
}
export const ball = (r: number, w = 8, h = 6) => sph(r, w, h);
