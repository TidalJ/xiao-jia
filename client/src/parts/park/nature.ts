/* Plants of the park: big tree, three small trees, bush, hedge, flower bed, grass tufts, meadow daisies.

   How it is made: leaf clouds are uneven round puffs, cut where they enter each other. Trunks, and the slim tree, are soft
   distance fields turned into one smooth mesh. Every point is coloured once from its height, its slope and how deep it
   lies in a fold: sunny top, shaded underside, darker seams, without textures or extra lights. Shapes are built once
   per kind and seed and shared by all copies.

   Material: everything here shares ONE own material, `plantMat` (vertex colours, mixed only from the palette C).
   shared/kit's mergeStatic() drops vertex colours, so these meshes always sit in a child named "mv-…", which it skips.
   To join many still plants into one draw call use mergePlants() from this file. */
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { C, piece, type ColorName, type Piece } from "../shared/kit";
import { atOnce } from "./types";

type V3 = [number, number, number];
type Field = (x: number, y: number, z: number) => number;
type Paint = (x: number, y: number, z: number, nx: number, ny: number, nz: number, open: number) => THREE.Color;

export const plantMat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, metalness: 0, name: "plant" });

/* ---------- small helpers ---------- */
/** Math.hypot without its overflow care: much faster in inner loops. */
const len3 = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c);
const rng = (seed: number) => { let s = (seed * 2654435761 + 1013904223) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const pal = (n: ColorName) => new THREE.Color(C[n]);
const blend = (a: ColorName, b: ColorName, k: number) => pal(a).lerp(pal(b), k);
const tmp = new THREE.Color();
/** three stop ramp */
const ramp = (dark: THREE.Color, mid: THREE.Color, light: THREE.Color, v: number) => (v < 0.5 ? tmp.copy(dark).lerp(mid, v * 2) : tmp.copy(mid).lerp(light, v * 2 - 1));

/** Collects painted triangles from many shapes into one mesh. */
class Bag {
  p: number[] = []; n: number[] = []; c: number[] = []; i: number[] = []; /** how open a point lies, 0 in a fold, 1 free */ o: number[] = [];
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, paint: THREE.Color | ((p: THREE.Vector3, local: THREE.Vector3) => THREE.Color), up = 0) {
    const pos = g.attributes.position!, nor = g.attributes.normal!, base = this.p.length / 3, nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3(), l = new THREE.Vector3(), q = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      l.fromBufferAttribute(pos, k); v.copy(l).applyMatrix4(m); q.fromBufferAttribute(nor, k).applyMatrix3(nm).normalize(); if (up) { q.y += up; q.normalize(); }
      const c = paint instanceof THREE.Color ? paint : paint(v, l);
      this.p.push(v.x, v.y, v.z); this.n.push(q.x, q.y, q.z); this.c.push(c.r, c.g, c.b); this.o.push(0);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k)); else for (let k = 0; k < pos.count; k++) this.i.push(base + k);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    return g;
  }
}
const at = (x: number, y: number, z: number, s: number | V3 = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
/** turn +Y onto a direction, spun by `spin` */
const onto = (p: V3, dir: V3, s: number, spin = 0) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin)), new THREE.Vector3(s, s, s));

/* ---------- soft shapes ---------- */
interface Puff { c: V3; r: V3 }
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const ellipsoid = (x: number, y: number, z: number, b: Puff) => {
  const [rx, ry, rz] = b.r, px = x - b.c[0], py = y - b.c[1], pz = z - b.c[2];
  const k0 = len3(px / rx, py / ry, pz / rz), k1 = len3(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
const puffField = (puffs: Puff[], k: number): Field => (x, y, z) => { let d = 1e3; for (const b of puffs) d = smin(d, ellipsoid(x, y, z, b), k); return d; };
const solid = (puffs: Puff[]): Field => (x, y, z) => { let d = 1e3; for (const b of puffs) d = Math.min(d, ellipsoid(x, y, z, b)); return d; };
/** tapered limb from a (radius ra) to b (radius rb) */
interface Limb { a: V3; b: V3; ra: number; rb: number }
const limb = (x: number, y: number, z: number, l: Limb) => {
  const bx = l.b[0] - l.a[0], by = l.b[1] - l.a[1], bz = l.b[2] - l.a[2], px = x - l.a[0], py = y - l.a[1], pz = z - l.a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return len3(px - bx * h, py - by * h, pz - bz * h) - (l.ra + (l.rb - l.ra) * h);
};
const limbField = (ls: Limb[], k: number): Field => (x, y, z) => { let d = 1e3; for (const l of ls) d = smin(d, limb(x, y, z, l), k); return d; };
const limbsAlong = (pts: V3[], radii: number[]): Limb[] => pts.slice(1).map((b, i) => ({ a: pts[i]!, b, ra: radii[i]!, rb: radii[i + 1]! }));

/** Surface net of a field: smooth, even triangles, normals from the field, colours from `paint`. */
function skin(bag: Bag, f: Field, lo: V3, hi: V3, cell: number, paint: Paint, folds = 0.5, floor = -1e9, inside?: Field) {
  const n = lo.map((a, i) => Math.ceil((hi[i]! - a) / cell) + 1) as V3, [nx, ny, nz] = n, val = new Float32Array(nx * ny * nz), id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // blocks of 4 x 4 x 4 points: far from the surface one look at the middle is enough (same result, a fraction of the time)
  const B = 4, far = cell * (B + 1) * 0.87 * 1.25;
  for (let c = 0; c < nz; c += B) for (let b = 0; b < ny; b += B) for (let a = 0; a < nx; a += B) {
    const m = (B - 1) / 2, d = f(lo[0] + (a + m) * cell, lo[1] + (b + m) * cell, lo[2] + (c + m) * cell), skip = Math.abs(d) > far;
    for (let k = c; k < Math.min(nz, c + B); k++) for (let j = b; j < Math.min(ny, b + B); j++) for (let i = a; i < Math.min(nx, a + B); i++) val[id(i, j, k)] = skip ? d : f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  }
  const hid: boolean[] = [], vert = new Int32Array(val.length).fill(-1), base = bag.p.length / 3, P: number[] = [];
  const e = cell * 0.35, grad = (x: number, y: number, z: number): V3 => { const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = len3(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l]; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, m = 0;
    const edge = (ai: number, aj: number, ak: number, bi: number, bj: number, bk: number) => { const a = val[id(i + ai, j + aj, k + ak)]!, b = val[id(i + bi, j + bj, k + bk)]!; if (a < 0 === b < 0) return; const t = a / (a - b); sx += ai + (bi - ai) * t; sy += aj + (bj - aj) * t; sz += ak + (bk - ak) * t; m++; };
    for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) { edge(0, u, v, 1, u, v); edge(u, 0, v, u, 1, v); edge(u, v, 0, u, v, 1); }
    if (!m) continue;
    let x = lo[0] + (i + sx / m) * cell, y = lo[1] + (j + sy / m) * cell, z = lo[2] + (k + sz / m) * cell;
    for (let s = 0; s < 2; s++) { const g = grad(x, y, z), d = clamp(f(x, y, z), -cell * 0.4, cell * 0.4); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    const g = grad(x, y, z);
    let shut = 0; for (const [h, w] of [[0.3, 0.45], [0.65, 0.35], [1.2, 0.2]] as const) shut += w * clamp(1 - f(x + g[0] * h * folds, y + g[1] * h * folds, z + g[2] * h * folds) / (h * folds));
    const c = paint(x, y, z, g[0], g[1], g[2], 1 - shut);
    vert[id(i, j, k)] = P.length / 3; hid.push(!!inside && inside(x, y, z) < -0.06); P.push(x, y, z); bag.p.push(x, y, z); bag.n.push(...g); bag.c.push(c.r, c.g, c.b); bag.o.push(1 - shut);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0 || (hid[a] && hid[b] && hid[c] && hid[d])) return;
    if (Math.max(P[a * 3 + 1]!, P[b * 3 + 1]!, P[c * 3 + 1]!, P[d * 3 + 1]!) < floor) return;
    const len = (u: number, v: number) => len3(P[u * 3]! - P[v * 3]!, P[u * 3 + 1]! - P[v * 3 + 1]!, P[u * 3 + 2]! - P[v * 3 + 2]!);
    const t = len(a, c) < len(b, d) ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
    if (flip) t.reverse(); for (const v of t) bag.i.push(base + v);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = val[id(i, j, k)]! < 0;
    if (a !== val[id(i + 1, j, k)]! < 0) quad(vert[id(i, j - 1, k - 1)]!, vert[id(i, j, k - 1)]!, vert[id(i, j, k)]!, vert[id(i, j - 1, k)]!, !a);
    if (a !== val[id(i, j + 1, k)]! < 0) quad(vert[id(i - 1, j, k - 1)]!, vert[id(i - 1, j, k)]!, vert[id(i, j, k)]!, vert[id(i, j, k - 1)]!, !a);
    if (a !== val[id(i, j, k + 1)]! < 0) quad(vert[id(i - 1, j - 1, k)]!, vert[id(i, j - 1, k)]!, vert[id(i, j, k)]!, vert[id(i - 1, j, k)]!, !a);
  }
}
const bounds = (puffs: Puff[], pad: number): [V3, V3] => { const lo: V3 = [1e3, 1e3, 1e3], hi: V3 = [-1e3, -1e3, -1e3]; for (const b of puffs) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i]!, b.c[i]! - b.r[i]! - pad); hi[i] = Math.max(hi[i]!, b.c[i]! + b.r[i]! + pad); } return [lo, hi]; };

/** A leaf cloud: a core with round puffs of mixed size spread over its upper side and rim. */
function cloud(rnd: () => number, c: V3, r: V3, count: number, puff = 0.5): Puff[] {
  const out: Puff[] = [{ c, r: [r[0] * 0.9, r[1] * 0.9, r[2] * 0.9] }], spin = rnd() * 6.28, m = (r[0] + r[1] + r[2]) / 3;
  for (let i = 0; i < count; i++) { // even spiral from the top down to a little below the rim
    const y = 0.92 - (1.18 * i) / Math.max(1, count - 1), a = spin + i * 2.39996 + (rnd() - 0.5) * 0.3, h = Math.sqrt(Math.max(0, 1 - y * y)), s = puff * (i % 3 === 2 ? 0.84 : i % 3 === 1 ? 1.0 : 1.2) * (0.95 + rnd() * 0.1), k = 1.18 - s;
    out.push({ c: [c[0] + Math.cos(a) * h * r[0] * k, c[1] + y * r[1] * k, c[2] + Math.sin(a) * h * r[2] * k], r: [m * s, m * s * 0.9, m * s] });
  }
  return out;
}
const GREEN = (): Tones => ({ dark: blend("leafDark", "pine", 0.1), mid: blend("leafDark", "leaf", 0.62), light: blend("leaf", "butter", 0.16) });
/** smooth tapered branch through the points; starts and ends inside other shapes */
function branch(bag: Bag, pts: V3[], r0: number, r1: number, paint: Paint, steps = 6, sides = 8) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), base = bag.p.length / 3, fr = curve.computeFrenetFrames(steps, false), v = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) { curve.getPoint(i / steps, v); const w = r0 + (r1 - r0) * (i / steps); for (let j = 0; j < sides; j++) { const a = (j / sides) * Math.PI * 2, n = fr.normals[i]!.clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i]!, Math.sin(a)), c = paint(v.x, v.y, v.z, n.x, n.y, n.z, 1); bag.p.push(v.x + n.x * w, v.y + n.y * w, v.z + n.z * w); bag.n.push(n.x, n.y, n.z); bag.c.push(c.r, c.g, c.b); bag.o.push(1); } }
  for (let i = 0; i < steps; i++) for (let j = 0; j < sides; j++) { const a = base + i * sides + j, b = base + i * sides + ((j + 1) % sides); bag.i.push(a, b, a + sides, b, b + sides, a + sides); }
}
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
interface Tones { dark: THREE.Color; mid: THREE.Color; light: THREE.Color }
const leafPaint = (t: Tones, y0: number, y1: number): Paint => (_x, y, _z, _nx, ny, _nz, open) => {
  const sun = 0.5 + 0.5 * ny, high = clamp((y - y0) / (y1 - y0));
  return ramp(t.dark, t.mid, t.light, clamp((0.04 + 0.6 * sun * sun + 0.42 * high) * (0.3 + 0.7 * smooth(0.1, 0.85, open)))).clone();
};
const woodPaint = (dark: THREE.Color, light: THREE.Color, top: number): Paint => (_x, y, _z, _nx, ny, _nz, open) =>
  dark.clone().lerp(light, clamp(0.25 + 0.3 * ny + 0.5 * smooth(0, 0.5, y) - 0.55 * smooth(top * 0.75, top * 1.15, y)) * (0.5 + 0.5 * open));

/* ---------- little shapes ---------- */
const small = new Map<string, THREE.BufferGeometry>();
const once = (k: string, make: () => THREE.BufferGeometry) => { let g = small.get(k); if (!g) small.set(k, (g = make())); return g; };
/** open flower, face up, radius 1: rounded petals that dip to the middle. 3 triangles a petal. */
const bloomGeo = (petals: number) => once(`bloom${petals}`, () => {
  const p: number[] = [0, 0.1, 0], n: number[] = [0, 1, 0], ix: number[] = [], m = petals * 3;
  for (let i = 0; i < m; i++) { const a = ((Math.floor(i / 3) + [0, 0.27, 0.73][i % 3]!) / petals) * Math.PI * 2, r = [0.38, 1, 1][i % 3]!, y = [0.08, 0.25, 0.25][i % 3]!; p.push(Math.cos(a) * r, y, Math.sin(a) * r); const q = new THREE.Vector3(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize(); n.push(q.x, q.y, q.z); }
  for (let i = 0; i < m; i++) ix.push(0, 1 + ((i + 1) % m), 1 + i);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
});
const dotGeo = () => once("dot", () => new THREE.ConeGeometry(1, 0.8, 5, 1, true).translate(0, 0.4, 0));
const berryGeo = () => once("berry", () => new THREE.SphereGeometry(1, 9, 5));
function bloom(bag: Bag, p: V3, dir: V3, r: number, petal: THREE.Color, heart: THREE.Color, petals = 5, spin = 0) {
  const inner = petal.clone().lerp(heart, 0.35);
  bag.add(bloomGeo(petals), onto(p, dir, r, spin), (_v, l) => (len3(l.x, l.z) < 0.1 ? inner : petal), 0.4);
  const d = new THREE.Vector3(...dir).normalize(); bag.add(dotGeo(), onto([p[0] + d.x * r * 0.08, p[1] + d.y * r * 0.08, p[2] + d.z * r * 0.08], dir, r * 0.3), heart, 0.3);
}
/** evenly spread points on an already skinned leaf volume */
function spread(bag: Bag, rnd: () => number, count: number, gap: number, ok: (p: V3, n: V3) => boolean): { p: V3; n: V3; c: THREE.Color }[] {
  const total = bag.p.length / 3, out: { p: V3; n: V3; c: THREE.Color }[] = [];
  for (let tries = 0; tries < 6000 && out.length < count; tries++) { const at0 = Math.floor(rnd() * total), i = at0 * 3; if (bag.o[at0]! < 0.55) continue; const p: V3 = [bag.p[i]!, bag.p[i + 1]!, bag.p[i + 2]!], n: V3 = [bag.n[i]!, bag.n[i + 1]!, bag.n[i + 2]!]; if (ok(p, n) && out.every((q) => len3(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]) > gap)) out.push({ p, n, c: new THREE.Color(bag.c[i]!, bag.c[i + 1]!, bag.c[i + 2]!) }); }
  return out;
}

/** Young shoots on a finished skin: small rosettes of folded leaves, two triangles a leaf, lit like the surface below and a shade deeper. */
function shoots(bag: Bag, rnd: () => number, count: number, gap: number, size: number, tip: THREE.Color, ok: (p: V3, n: V3) => boolean) {
  const T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), P = new THREE.Vector3(), q = new THREE.Vector3(), e = new THREE.Vector3(0.31, 0.2, 0.93);
  for (const o of spread(bag, rnd, count, gap, ok)) { const m = 4 + Math.floor(rnd() * 2), turn = rnd() * 6.28; N.set(...o.n); const ax = new THREE.Vector3().crossVectors(e, N).normalize(), ay = new THREE.Vector3().crossVectors(N, ax);
    for (let i = 0; i < m; i++) { const a = turn + (i / m) * 6.283, s = size * (0.85 + rnd() * 0.35), base = bag.p.length / 3; T.copy(ax).multiplyScalar(Math.cos(a)).addScaledVector(ay, Math.sin(a)); S.crossVectors(T, N).normalize(); P.set(...o.p).addScaledVector(N, -0.004);
      for (const [along, side, out, k] of [[0, 0, 0, 0.1], [0.55, 0.3, 0.3, 0.6], [1, 0, 0.42, 1], [0.55, -0.3, 0.3, 0.6]] as const) { q.copy(P).addScaledVector(T, along * s).addScaledVector(S, side * s).addScaledVector(N, out * s); bag.p.push(q.x, q.y, q.z); q.copy(N).addScaledVector(T, -0.3).addScaledVector(S, side * 1.2); q.normalize(); bag.n.push(q.x, q.y, q.z); tmp.copy(o.c).lerp(tip, k * 0.75); bag.c.push(tmp.r, tmp.g, tmp.b); bag.o.push(0); }
      bag.i.push(base, base + 1, base + 2, base, base + 2, base + 3); } }
}
/** clouds melted into one skin; `k` = how soft the seams are, `folds` = how wide their shade is */
function crownSkin(bag: Bag, puffs: Puff[], paint: Paint, cell: number, k: number, folds: number) { const [lo, hi] = bounds(puffs, cell * 1.5); skin(bag, puffField(puffs, k), lo, hi, cell, paint, folds); }

const ico = (d: number) => once(`ico${d}`, () => { const g = mergeVertices(new THREE.IcosahedronGeometry(1, d).deleteAttribute("uv").deleteAttribute("normal")); return g; });
/** Leaf clouds with crisp, round puffs: every puff is its own slightly uneven ball, what lies inside its neighbours is cut away,
    and the colour deepens towards the seams. `soft` bends the normals towards the whole cloud, so it still shades as one body. */
function clouds(bag: Bag, groups: Puff[][], paint: Paint, fine: number, folds: number, soft = 0.4, seed = 1, clip?: (p: THREE.Vector3) => void, face?: (p: THREE.Vector3, out: THREE.Vector3) => void, all: Puff[] = groups.flat()) {
  for (const group of groups) {
    const mid = group[0]!;
    for (const b of group) {
      const others = all.filter((o) => o !== b && len3(o.c[0] - b.c[0], o.c[1] - b.c[1], o.c[2] - b.c[2]) < Math.max(...o.r) + Math.max(...b.r) + folds * 2.5), g = ico(b.r[0] > fine ? 2 : 1), pos = g.attributes.position!, base = bag.p.length / 3, hid: number[] = [];
      const s1 = Math.sin(b.c[0] * 9 + seed) * 3, s2 = Math.cos(b.c[2] * 7 + seed) * 3;
      for (let i = 0; i < pos.count; i++) {
        const ux = pos.getX(i), uy = pos.getY(i), uz = pos.getZ(i), w = 1 + 0.035 * Math.sin(ux * 2.6 + s1) * Math.cos(uz * 2.9 + s2) + 0.02 * Math.sin(uy * 4 + s2), q = new THREE.Vector3(b.c[0] + ux * b.r[0] * w, b.c[1] + uy * b.r[1] * w, b.c[2] + uz * b.r[2] * w); clip?.(q); const { x, y, z } = q;
        let near = 1e3, occ = 0; for (const o of others) near = Math.min(near, ellipsoid(x, y, z, o));
        const n = new THREE.Vector3(ux / b.r[0], uy / b.r[1], uz / b.r[2]).normalize(), m = new THREE.Vector3((x - mid.c[0]) / mid.r[0], (y - mid.c[1]) / mid.r[1], (z - mid.c[2]) / mid.r[2]).normalize(); face?.(q, m);
        for (const h of [0.5, 1.2]) { let d = 1e3; for (const o of others) d = Math.min(d, ellipsoid(x + n.x * h * folds, y + n.y * h * folds, z + n.z * h * folds, o)); occ += 0.5 * clamp(1 - d / (h * folds)); }
        n.lerp(m, soft).normalize(); const c = paint(x, y, z, n.x, n.y, n.z, clamp(1 - 0.55 * occ - 0.45 * (1 - smooth(0, folds * 0.8, near))));
        hid.push(near); bag.o.push(near > 0.03 ? 1 : 0); bag.p.push(x, y, z); bag.n.push(n.x, n.y, n.z); bag.c.push(c.r, c.g, c.b);
      }
      const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const q = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (Math.max(...q.map((v) => bag.p[(base + v) * 3 + 1]!)) > 0 && Math.max(...q.map((v) => hid[v]!)) > -0.026) bag.i.push(...q.map((v) => v + base)); }
    }
  }
}

/* ---------- building blocks for pieces ---------- */
const built = new Map<string, Record<string, THREE.BufferGeometry>>();
function cached(key: string, make: () => Record<string, Bag>) { let g = built.get(key); if (!g) { g = Object.fromEntries(Object.entries(make()).map(([k, b]) => [k, b.geometry()])); built.set(key, g); } return g; }
function part(root: THREE.Group, name: string, g: THREE.BufferGeometry, y = 0) {
  const o = new THREE.Group(); o.name = name; o.position.y = y;
  const m = new THREE.Mesh(g, plantMat); m.position.y = -y; m.castShadow = m.receiveShadow = true; o.add(m); root.add(o);
  return o;
}
/** Very slight movement of every crown below `root`. `phase` keeps neighbours from moving as one. */
export function sway(root: THREE.Object3D, t: number, phase = 0) {
  root.traverse((o) => { if (o.name === "mv-crown") { const a = o.userData.amp ?? 0.012; o.rotation.z = Math.sin(t * 0.9 + phase) * a; o.rotation.x = Math.sin(t * 0.63 + phase * 1.7 + 1) * a * 0.75; } });
}
/** A few longer blades where a trunk or hedge meets the lawn, so that it stands in the grass and not on it. */
function footGrass(bag: Bag, rnd: () => number, spots: [number, number][], h = 0.17) {
  const root = blend("leaf", "leafDark", 0.25), tip = blend("leaf", "butter", 0.4);
  for (const [x, z] of spots) for (let i = 0; i < 3; i++) { const a = i * 2.1 + rnd() * 1.4; bag.add(bladeGeo(0.11, 0.55), at(x + Math.sin(a) * 0.03, 0, z + Math.cos(a) * 0.03, [0.17, h * (0.7 + rnd() * 0.5), 0.16], 0.1, a, 0), (_v, l) => tmp.copy(root).lerp(tip, l.y), 0.9); }
}
const ringSpots = (rnd: () => number, n: number, r: number): [number, number][] => Array.from({ length: n }, (_, i) => { const a = ((i + rnd() * 0.7) / n) * 6.283, q = r * (0.9 + rnd() * 0.35); return [Math.cos(a) * q, Math.sin(a) * q]; });
function tree(name: string, g: Record<string, THREE.BufferGeometry>, pivot: number, foot: number, height: number, amp: number, phase: number): Piece {
  const root = new THREE.Group(); part(root, "mv-wood", g.wood!); part(root, "mv-crown", g.crown!, pivot).userData.amp = amp;
  return piece(name, root, { footprint: [foot, foot], height, anchors: [] }, (_k, t) => sway(root, t, phase));
}
/** Joins all still plants (bushes, hedges, beds; crowns stay free to sway) below `root` into one mesh in "mv-plants". */
export function mergePlants(root: THREE.Group) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), gs: THREE.BufferGeometry[] = [], drop: THREE.Object3D[] = [];
  root.traverse((o) => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.material === plantMat && o.parent?.name !== "mv-crown") { gs.push(o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld))); drop.push(o); } });
  const g = gs.length ? mergeGeometries(gs, false) : null; if (!g) return root;
  drop.forEach((o) => o.removeFromParent()); part(root, "mv-plants", g); return root;
}

/* ---------- the landmark tree ---------- */
/** The big tree in steps of a few hundredths of a second; the last value is the piece. */
export function* growBigTree(): Generator<void, Piece> {
  const FORK = 1.5;
  if (!built.has("big")) {
    const rnd = rng(11), wood = new Bag(), crown = new Bag();
    // clouds: [x, y, z, radius, flatness, puffs]; gaps are left between them so the limbs show
    const spots: [number, number, number, number, number, number][] = [
      [0.05, 3.74, -0.12, 0.98, 0.8, 11], [-1.16, 3.0, 0.3, 0.8, 0.76, 8], [1.2, 3.1, 0.12, 0.8, 0.78, 8],
      [0.2, 2.8, 1.14, 0.7, 0.74, 8], [-0.3, 3.0, -1.16, 0.74, 0.76, 7], [1.5, 2.2, -0.62, 0.42, 0.8, 5],
    ];
    const puffs = spots.map(([x, y, z, r, f, n]) => cloud(rnd, [x, y, z], [r, r * f, r], n, 0.5));
    for (let i = 0; i < puffs.length; i += 2) { clouds(crown, puffs.slice(i, i + 2), leafPaint(GREEN(), 2.1, 4.5), 0.33, 0.26, 0.42, 1, undefined, undefined, puffs.flat()); yield; }
    const top: V3 = [0.04, FORK, 0], limbs = limbsAlong([[0, -0.05, 0], [-0.03, 0.5, 0.02], [0.05, 1.05, -0.02], top], [0.27, 0.215, 0.19, 0.19]);
    for (let i = 0; i < 6; i++) { const a = 0.35 + (i / 6) * 6.283 + (rnd() - 0.5) * 0.3, l = 0.4 + rnd() * 0.08; limbs.push(...limbsAlong([[Math.cos(a) * 0.1, 0.42, Math.sin(a) * 0.1], [Math.cos(a) * 0.25, 0.13, Math.sin(a) * 0.25], [Math.cos(a + 0.12) * l, -0.02, Math.sin(a + 0.12) * l]], [0.13, 0.105, 0.05])); }
    const bark = woodPaint(pal("walnut"), pal("honey"), 2.1);
    spots.forEach(([x, y, z, r], i) => { // each branch: a melted stub at the fork, then a clean round limb
      const low = i === 5, from: V3 = low ? [0.05, 1.12, 0] : top, end: V3 = [x * 0.94, y - r * 0.35, z * 0.94], mid = mix(from, end, 0.5); mid[1] -= low ? 0.12 : -0.04; const w = low ? 0.105 : 0.145;
      limbs.push(...limbsAlong([from, mix(from, mid, 0.62)], [w * 1.12, w * 0.55])); branch(wood, [from, mid, end], w, w * 0.52, bark);
    });
    skin(wood, limbField(limbs, 0.13), [-0.8, -0.25, -0.8], [0.9, 2.3, 0.8], 0.125, bark, 0.3, 0); yield;
    const fruit = pal("apricot"), shade = blend("apricot", "terracotta", 0.6);
    for (const q of spread(crown, rnd, 10, 0.85, (p, n) => n[1] > -0.1 && n[1] < 0.8 && p[1] > 2.2 && len3(p[0], p[2]) > 0.7)) crown.add(berryGeo(), at(q.p[0] + q.n[0] * 0.035, q.p[1] + q.n[1] * 0.035 - 0.02, q.p[2] + q.n[2] * 0.035, 0.1), (_v, l) => tmp.copy(shade).lerp(fruit, smooth(-0.9, 0.4, l.y)));
    footGrass(wood, rnd, ringSpots(rnd, 12, 0.5), 0.2);
    cached("big", () => ({ wood, crown }));
  }
  return tree("park-big-tree", built.get("big")!, FORK, 0.9, 4.85, 0.009, 0);
}
export function buildBigTree(): Piece { return atOnce(growBigTree()); }

/* ---------- three small species ---------- */
export type TreeKind = "round" | "tall" | "blossom";
export function buildTree(kind: TreeKind, seed = 1): Piece { return atOnce(growTree(kind, seed)); }
/** The same in short steps. */
export function* growTree(kind: TreeKind, seed = 1): Generator<void, Piece> {
  const spec = { round: { pivot: 1.05, foot: 0.5, h: 2.95 }, tall: { pivot: 0.45, foot: 0.45, h: 3.15 }, blossom: { pivot: 1.0, foot: 0.5, h: 2.95 } }[kind];
  const key = `${kind}${seed}`;
  if (!built.has(key)) {
    const rnd = rng(seed * 31 + kind.length), wood = new Bag(), crown = new Bag(), j = (a: number) => (rnd() - 0.5) * 2 * a;
    let puffs: Puff[] = [], limbs: Limb[] = [], tones: Tones, groups: Puff[][] = [], arms: V3[][] = [], y0 = 1.1, y1 = 2.7, bark: [ColorName, ColorName] = ["walnut", "honey"];
    const roots = (r: number, w: number) => { for (let i = 0; i < 4; i++) { const a = 0.6 + i * 1.571 + j(0.25); limbs.push(...limbsAlong([[0, 0.28, 0], [Math.cos(a) * r, -0.02, Math.sin(a) * r]], [w, w * 0.45])); } };
    if (kind === "round") {
      groups = [cloud(rnd, [j(0.05), 1.9, j(0.05)], [0.88, 0.8, 0.88], 13, 0.54)];
      limbs = limbsAlong([[0, -0.05, 0], [j(0.04), 0.6, j(0.04)], [0, 1.3, 0]], [0.14, 0.1, 0.095]); limbs.push({ a: [0, 0.8, 0], b: [0.13, 1.0, 0.04], ra: 0.075, rb: 0.035 }); arms.push([[0, 0.8, 0], [0.24, 1.1, 0.07], [0.46, 1.45, 0.12]]);
      roots(0.2, 0.09); tones = { dark: pal("leafDark"), mid: blend("leafDark", "leaf", 0.8), light: blend("leaf", "butter", 0.3) };
    } else if (kind === "tall") {
      const lean = j(0.03), wide = (u: number) => 0.45 * Math.pow(Math.sin(Math.PI * Math.pow(0.1 + u * 0.88, 0.72)), 0.85);
      for (let i = 0; i < 7; i++) { const u = i / 6, w = Math.max(0.085, wide(u) * 0.86); puffs.push({ c: [lean * u, 0.62 + u * 2.25, 0], r: [w, 0.4 - u * 0.22, w] }); }
      for (let row = 0; row < 7; row++) for (let q = 0; q < 4; q++) { const u = (row + (q % 2) * 0.5 + 0.2) / 7.6, w = wide(u), a = q * 1.571 + row * 0.72 + seed; puffs.push({ c: [Math.cos(a) * w * 0.52 + lean * u, 0.6 + u * 2.35, Math.sin(a) * w * 0.52], r: [w * 0.62, 0.34 - u * 0.08, w * 0.62] }); }
      limbs = limbsAlong([[0, -0.05, 0], [0, 0.75, 0]], [0.13, 0.095]); roots(0.18, 0.08); y0 = 0.3; y1 = 3.4;
      tones = { dark: pal("leafDark"), mid: blend("leafDark", "pine", 0.75), light: blend("pine", "sage", 0.7) };
    } else {
      const turn = j(0.5), spot = (a: number, r: number, y: number): V3 => [Math.cos(a + turn) * r, y, Math.sin(a + turn) * r];
      const cs: [V3, number, number, number][] = [[spot(0, 0.02, 2.22), 0.62, 0.76, 7], [spot(0.4, 0.8, 1.8), 0.46, 0.76, 4], [spot(2.5, 0.76, 1.94), 0.48, 0.76, 4], [spot(4.5, 0.74, 1.7), 0.45, 0.76, 4]];
      groups = cs.map(([c, r, f, n]) => cloud(rnd, c, [r, r * f, r], n, 0.5));
      const top: V3 = [0.06, 0.95, 0]; limbs = limbsAlong([[0, -0.05, 0], [-0.05, 0.45, 0.02], top], [0.14, 0.105, 0.1]);
      for (const [c] of cs) { const mid: V3 = [c[0] * 0.55, 0.95 + (c[1] - 0.95) * 0.4, c[2] * 0.55]; limbs.push(...limbsAlong([top, mix(top, mid, 0.6)], [0.095, 0.045])); arms.push([top, mid, [c[0], c[1] - 0.12, c[2]]]); }
      roots(0.2, 0.09); y0 = 1.35; y1 = 2.6; bark = ["walnut", "walnut"];
      tones = { dark: blend("rose", "lilac", 0.2), mid: blend("blush", "rose", 0.42), light: blend("blush", "cream", 0.12) };
    }
    if (kind === "tall") crownSkin(crown, puffs, leafPaint(tones, y0, y1), 0.128, 0.045, 0.24);
    else clouds(crown, groups, leafPaint(tones, y0, y1), kind === "blossom" ? 0.4 : 0.3, 0.2, 0.4, seed);
    if (kind === "blossom") for (const q of spread(crown, rnd, 11, 0.4, (_p, n) => n[1] > -0.05)) bloom(crown, q.p, [q.n[0], q.n[1] + 0.2, q.n[2]], 0.1, pal("porcelain"), blend("rose", "butter", 0.3), 5, rnd() * 6);
    yield;
    const rind = woodPaint(pal(bark[0]), pal(bark[1]), 1.4); for (const a of arms) branch(wood, a, 0.078, 0.046, rind, 4, 6);
    skin(wood, limbField(limbs, 0.08), [-0.6, -0.2, -0.6], [0.6, 1.7, 0.6], kind === "blossom" ? 0.115 : 0.098, rind, 0.25, 0, solid([...puffs, ...groups.flat()]));
    footGrass(wood, rnd, ringSpots(rnd, 6, 0.24));
    cached(key, () => ({ wood, crown }));
  }
  return tree(`park-tree-${kind}`, built.get(key)!, spec.pivot, spec.foot, spec.h, 0.014, seed * 1.9 + kind.length);
}

/* ---------- bush and hedge ---------- */
export function buildBush(seed = 1, flowers?: "blush" | "butter" | "lilac"): Piece {
  const g = cached(`bush${seed}${flowers ?? ""}`, () => {
    const rnd = rng(seed * 17 + 3), b = new Bag(), tones: Tones = seed % 2 ? GREEN() : { dark: pal("leafDark"), mid: blend("leafDark", "pine", 0.85), light: pal("sage") };
    const side = rnd() < 0.5 ? -1 : 1, mounds: [number, number, number][] = [[0.03 * side, -0.02, 0.41], [-0.36 * side, 0.07, 0.3], [0.37 * side, 0.09, 0.26]];
    // few, broad lobes: a clipped shrub, not a bunch of balls
    const groups = mounds.map(([x, z, q]) => cloud(rnd, [x, q * 0.62, z], [q * 1.02, q * 1.02, q * 0.98], q > 0.35 ? 6 : 4, 0.66));
    clouds(b, groups, leafPaint(tones, -0.1, 0.74), 1, 0.15, 0.5, seed);
    const young = seed % 2 ? blend("leaf", "leafDark", 0.12) : blend("pine", "leafDark", 0.2), taken: V3[] = [];
    if (flowers) for (const q of spread(b, rnd, 9, 0.24, (p, n) => n[1] > 0.05 && p[1] > 0.2)) { taken.push(q.p); bloom(b, [q.p[0] + q.n[0] * 0.005, q.p[1] + q.n[1] * 0.005, q.p[2] + q.n[2] * 0.005], [q.n[0], q.n[1] + 0.35, q.n[2]], 0.076 + rnd() * 0.012, flowers === "blush" ? blend("blush", "rose", 0.35) : flowers === "lilac" ? blend("lilac", "denim", 0.15) : pal("butter"), pal(flowers === "butter" ? "terracotta" : "butter"), 5, rnd() * 6); }
    shoots(b, rnd, flowers ? 5 : 13, 0.2, 0.08, young, (p, n) => p[1] > 0.22 && n[1] > 0.1 && taken.every((o) => len3(o[0] - p[0], o[1] - p[1], o[2] - p[2]) > 0.13));
    return { plant: b };
  });
  const root = new THREE.Group(); part(root, "mv-plant", g.plant!);
  return piece("park-bush", root, { footprint: [1.35, 0.9], height: 0.75, anchors: [] });
}
export function buildHedge(length: number): Piece {
  const g = cached(`hedge${length}`, () => {
    const rnd = rng(Math.round(length * 100) + 7), b = new Bag(), hx = length / 2, n = Math.max(2, Math.round((length - 0.44) / 0.37) + 1), row: Puff[] = [], j = (a: number) => (rnd() - 0.5) * 2 * a;
    for (let i = 0; i < n; i++) { // a front, a back and a top line of broad lobes, shifted against each other
      const u = (k: number) => clamp(-hx + 0.22 + ((length - 0.44) * (i + k)) / (n - 1), -hx + 0.2, hx - 0.2), q = () => 0.228 + rnd() * 0.045;
      const f = q(), k = q(), t = q(); row.push({ c: [u(j(0.12)), 0.19 + j(0.05), 0.055], r: [f, f * 1.04, f * 0.88] }, { c: [u(0.5 + j(0.12)), 0.19 + j(0.05), -0.055], r: [k, k * 1.04, k * 0.88] }, { c: [u(0.3 + j(0.14)), 0.37 + j(0.025), j(0.03)], r: [t * 1.04, t * 0.95, t] });
    }
    // clipped by the gardener: the top, the long sides and the ends flatten out softly, and the light falls on it as on one body
    const press = (v: number, lim: number, k: number) => (v > lim * k ? lim * k + lim * (1 - k) * Math.tanh((v - lim * k) / (lim * (1 - k))) : v);
    clouds(b, row.map((q) => [q]), leafPaint(GREEN(), -0.05, 0.6), 1, 0.13, 0.42, 1, (q) => { q.y = press(q.y, 0.555, 0.74); q.z = Math.sign(q.z) * press(Math.abs(q.z), 0.23, 0.6); q.x = Math.sign(q.x) * press(Math.abs(q.x), hx, 1 - 0.13 / hx); },
      (q, m) => { const ex = Math.max(0, Math.abs(q.x) - hx + 0.17) / 0.17; m.set(Math.sign(q.x) * ex * ex, Math.pow(Math.max(0, (q.y - 0.2) / 0.32), 3) * 1.6, (q.z / 0.2) ** 3).normalize(); if (!m.lengthSq()) m.y = 1; });
    shoots(b, rnd, Math.round(length * 3), 0.26, 0.085, blend("leaf", "leafDark", 0.12), (p, q) => p[1] > 0.3 && q[1] > 0.05);
    footGrass(b, rnd, Array.from({ length: Math.round(length * 1.6) }, (_, i, ) => [-hx + 0.2 + rnd() * (length - 0.4), (i % 4 ? 1 : -1) * 0.245] as [number, number]), 0.14);
    return { plant: b };
  });
  const root = new THREE.Group(); part(root, "mv-plant", g.plant!);
  return piece("park-hedge", root, { footprint: [length, 0.45], height: 0.62, anchors: [] });
}

/* ---------- flowers ---------- */
/** narrow curved leaf or blade standing on the ground, height 1, bending towards +Z; both sides closed */
const bladeGeo = (w: number, bend: number) => once(`blade${w}|${bend}`, () => {
  const rows = [[0, w * 0.7, 0], [0.45, w, bend * 0.25], [1, 0, bend]] as const, p: number[] = [], n: number[] = [], ix: number[] = [];
  for (const side of [1, -1]) { const s = p.length / 3; for (const [y, hw, z] of rows) for (const x of hw ? [-hw, hw] : [0]) { p.push(x, y, z); n.push(0, 0.55, side * 0.8); } const q = [0, 1, 3, 0, 3, 2, 2, 3, 4]; if (side < 0) q.reverse(); ix.push(...q.map((v) => v + s)); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
});
const stemGeo = () => once("stem", () => new THREE.CylinderGeometry(0.8, 1.15, 1, 3, 1, true).translate(0, 0.5, 0));
/** tulip cup, height 1: three soft lobes, slightly closed at the rim, a dark throat inside */
const tulipGeo = () => once("tulip", () => {
  const p: number[] = [0, 0, 0], ix: number[] = [], S = 6, rows: [number, number, number][] = [[0.36, 0.2, 0], [0.44, 0.55, 0.02], [0.37, 0.93, 0.1]];
  for (const [r, y, l] of rows) for (let i = 0; i < S; i++) { const a = (i / S) * Math.PI * 2, q = i % 2 ? -1 : 1; p.push(Math.cos(a) * r * (1 + l * q * 0.5), y + l * q, Math.sin(a) * r * (1 + l * q * 0.5)); }
  for (let i = 0; i < S; i++) { const j = (i + 1) % S; ix.push(0, 1 + i, 1 + j); for (let k = 0; k < 2; k++) { const a = 1 + k * S + i, b = 1 + k * S + j; ix.push(a, a + S, b, b, a + S, b + S); } }
  const m = p.length / 3; p.push(0, 0.62, 0); for (let i = 0; i < S; i++) ix.push(m, 1 + 2 * S + ((i + 1) % S), 1 + 2 * S + i); // throat
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
});
function tulip(b: Bag, x: number, z: number, y: number, h: number, c: THREE.Color, rnd: () => number) {
  const green = blend("leaf", "sage", 0.3), dark = pal("leafDark"), lx = (rnd() - 0.5) * 0.12, lz = (rnd() - 0.5) * 0.12, deep = c.clone().lerp(pal("terracotta"), 0.4), pale = c.clone().lerp(pal("cream"), 0.18);
  b.add(stemGeo(), at(x, y, z, [0.011, h, 0.011], lz, 0, -lx), green);
  b.add(tulipGeo(), at(x + lx * h, y + h - 0.01, z + lz * h, 0.155, lz, rnd() * 6, -lx), (_v, l) => tmp.copy(deep).lerp(pale, len3(l.x, l.z) < 0.01 ? 0 : smooth(0.05, 0.95, l.y)), 0.25);
  for (let i = 0; i < 2; i++) b.add(bladeGeo(0.13, 0.35), at(x, y, z, [0.2, h * 0.85, 0.24], 0, i * 2.8 + rnd() * 1.2, 0), (_v, l) => tmp.copy(dark).lerp(green, 0.3 + l.y * 0.7));
}
function daisy(b: Bag, x: number, z: number, y: number, h: number, c: THREE.Color, rnd: () => number) {
  const green = blend("leaf", "sage", 0.3), a = rnd() * 6.28, d: V3 = [Math.cos(a) * 0.22, 1, Math.sin(a) * 0.22 + 0.18];
  b.add(stemGeo(), at(x, y, z, [0.009, h, 0.009]), green); bloom(b, [x, y + h - 0.004, z], d, 0.095, c, pal("butter").lerp(pal("apricot"), 0.35), 7, a);
  for (let i = 0; i < 2; i++) b.add(bladeGeo(0.16, 0.6), at(x, y, z, [0.17, h * 0.55, 0.16], 0, a + i * 3.1, 0), (_v, l) => tmp.copy(pal("leafDark")).lerp(green, 0.3 + l.y * 0.7));
}
function lavender(b: Bag, x: number, z: number, y: number, h: number, rnd: () => number) {
  const green = pal("sage"), a = blend("lilac", "denim", 0.12), deep = blend("lilac", "denim", 0.7);
  for (let i = 0; i < 3; i++) { const q = i * 3.1 + rnd() * 0.9, tilt = i ? 0.2 : 0.03, hh = h * (i ? 0.78 + rnd() * 0.16 : 1); const m = at(x, y, z, 1, tilt, q, 0);
    b.add(stemGeo(), m.clone().multiply(at(0, 0, 0, [0.008, hh, 0.008])), green);
    b.add(once("spike", () => { const g = new THREE.BufferGeometry(), p: number[] = [], ix: number[] = [], S = 4, rows = [[0.24, -0.78], [0.38, -0.36], [0.27, 0.04], [0.2, 0.42]] as const; rows.forEach(([r, y], k) => { for (let i = 0; i < S; i++) { const a = ((i + (k % 2) * 0.5) / S) * Math.PI * 2; p.push(Math.cos(a) * r, y, Math.sin(a) * r); } }); const top = p.length / 3; p.push(0, 0.86, 0); for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < S; i++) { const j = (i + 1) % S, a = k * S + i, b = k * S + j, c = a + S, d = b + S; k % 2 ? ix.push(a, d, b, a, c, d) : ix.push(a, c, b, b, c, d); } for (let i = 0; i < S; i++) ix.push(top - S + i, top, top - S + ((i + 1) % S)); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }), m.clone().multiply(at(0, hh + 0.02, 0, [0.125, 0.115, 0.125])), (_v, l) => tmp.copy(deep).lerp(a, smooth(-0.7, 0.6, l.y)), 0.3); }
}
export function buildFlowerBed(w: number, d: number, seed = 1): Piece {
  const g = cached(`bed${w}|${d}|${seed}`, () => {
    const rnd = rng(seed * 53 + 5), b = new Bag(), R = Math.min(w, d) * 0.42, round = (x: number, z: number, inset: number) => { const qx = Math.max(Math.abs(x) - (w / 2 - R), 0), qz = Math.max(Math.abs(z) - (d / 2 - R), 0); return len3(qx, qz) - R + inset; };
    // edging: a soft rounded lip that follows the outline
    const N = Math.max(24, Math.round((w + d) * 9)), prof: [number, number, number, number][] = [[0, 0, 1, 0], [0.006, 0.076, 0.9, 0.55], [0.05, 0.106, 0, 1], [0.1, 0.05, -1, 0.35]], ring: V3[] = [];
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.62; ring.push([Math.sign(c) * Math.pow(Math.abs(c), e) * (w / 2), 0, Math.sign(s) * Math.pow(Math.abs(s), e) * (d / 2)]); }
    const base = b.p.length / 3, stone = blend("linen", "sand", 0.45), stoneD = blend("sand", "stone", 0.6), out = ring.map((_p, i) => { const q = ring[(i + 1) % N]!, r = ring[(i + N - 1) % N]!, tx = q[0] - r[0], tz = q[2] - r[2], l = len3(tx, tz); return [tz / l, -tx / l] as const; });
    for (const [inn, y, no, nu] of prof) for (let i = 0; i < N; i++) { const p = ring[i]!, o = out[i]!, l = len3(no, nu), c = tmp.copy(stoneD).lerp(stone, clamp(y * 10)); b.p.push(p[0] - o[0] * inn, y, p[2] - o[1] * inn); b.n.push((o[0] * no) / l, nu / l, (o[1] * no) / l); b.c.push(c.r, c.g, c.b); }
    for (let r = 0; r < prof.length - 1; r++) for (let i = 0; i < N; i++) { const a0 = base + r * N + i, a1 = base + r * N + ((i + 1) % N), b0 = a0 + N, b1 = a1 + N; b.i.push(a0, b0, a1, a1, b0, b1); }
    // soil: a low mound
    const soil = blend("soil", "ink", 0.25), soilL = blend("soil", "walnut", 0.2), s0 = b.p.length / 3; b.p.push(0, 0.1, 0); b.n.push(0, 1, 0); b.c.push(soilL.r, soilL.g, soilL.b);
    for (const [k, y] of [[0.62, 0.09], [1, 0.05]] as const) for (let i = 0; i < N; i++) { const p = ring[i]!, o = out[i]!; b.p.push((p[0] - o[0] * 0.09) * k, y, (p[2] - o[1] * 0.09) * k); b.n.push(o[0] * 0.12, 0.99, o[1] * 0.12); const c = k === 1 ? soil : soilL; b.c.push(c.r, c.g, c.b); }
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = s0 + 1 + i, a2 = s0 + 1 + j; b.i.push(s0, a2, a, a, a2, a + N, a2, a2 + N, a + N); }
    // flowers in drifts, one kind and colour a drift
    const kinds: ((x: number, z: number, y: number) => void)[] = [
      (x, z, y) => tulip(b, x, z, y, 0.3 + rnd() * 0.07, pal(seed % 2 ? "rose" : "apricot"), rnd),
      (x, z, y) => daisy(b, x, z, y, 0.17 + rnd() * 0.05, pal("porcelain"), rnd),
      (x, z, y) => lavender(b, x, z, y, 0.24 + rnd() * 0.05, rnd),
    ];
    const pts: [number, number][] = [], gap = 0.16; for (let t = 0; t < 3000; t++) { const x = (rnd() - 0.5) * w, z = (rnd() - 0.5) * d; if (round(x, z, 0.155) < 0 && pts.every((p) => len3(p[0] - x, p[1] - z) > gap)) pts.push([x, z]); }
    const flip = seed % 2 ? 1 : -1, long = w >= d;
    for (const [x, z] of pts) { const u = ((long ? x / w : z / d) * flip + 0.5) * 3 + Math.sin((long ? z / d : x / w) * 5 + seed) * 0.35, i = clamp(Math.floor(u), 0, 2); kinds[[1, 0, 2][i]!]!(x, z, 0.08); }
    return { plant: b };
  });
  const root = new THREE.Group(); part(root, "mv-plant", g.plant!);
  return piece("park-flowerbed", root, { footprint: [w, d], height: 0.55, anchors: [] });
}

/* ---------- meadow ---------- */
export function grassTufts(points: [number, number][], seed = 1): THREE.InstancedMesh {
  const g = cached("tuft", () => {
    const rnd = rng(5), b = new Bag(), root = blend("leaf", "leafDark", 0.25), tip = blend("leaf", "butter", 0.45);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + rnd() * 0.5, h = 0.1 + rnd() * 0.06; b.add(bladeGeo(0.11, 0.55), at(Math.sin(a) * 0.018, 0, Math.cos(a) * 0.018, [0.16, h, 0.15], 0.12, a, 0), (_v, l) => tmp.copy(root).lerp(tip, l.y), 0.9); }
    return { tuft: b };
  }).tuft!;
  const rnd = rng(seed + 90), m = new THREE.InstancedMesh(g, plantMat, points.length); m.name = "mv-grass"; m.receiveShadow = true; m.castShadow = false;
  points.forEach(([x, z], i) => m.setMatrixAt(i, at(x, 0, z, 0.85 + rnd() * 0.45, 0, rnd() * 6.28, 0))); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  return m;
}
export function daisies(points: [number, number][], seed = 1): THREE.Group {
  const g = cached("meadow", () => Object.fromEntries((["porcelain", "butter", "blush"] as const).map((c) => { const b = new Bag(); b.add(stemGeo(), at(0, 0, 0, [0.007, 0.085, 0.007]), pal("leaf")); bloom(b, [0, 0.083, 0], [0.12, 1, 0.2], 0.052, pal(c), pal(c === "butter" ? "apricot" : "butter"), 5); return [c, b]; })));
  const rnd = rng(seed + 40), root = new THREE.Group(); root.name = "mv-daisies"; const sets: Record<string, [number, number][]> = { porcelain: [], butter: [], blush: [] };
  for (const p of points) { const v = Math.sin(p[0] * 0.9 + seed) + Math.cos(p[1] * 1.1) + (rnd() - 0.5) * 0.6; sets[v > 0.7 ? "butter" : v < -0.8 ? "blush" : "porcelain"]!.push(p); }
  for (const [c, ps] of Object.entries(sets)) { if (!ps.length) continue; const m = new THREE.InstancedMesh(g[c]!, plantMat, ps.length); m.receiveShadow = true; ps.forEach(([x, z], i) => m.setMatrixAt(i, at(x, 0, z, 0.85 + rnd() * 0.5, 0, rnd() * 6.28, 0))); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); root.add(m); }
  return root;
}
