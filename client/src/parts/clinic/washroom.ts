/* Clinic toilets 廁所: toilet stall, wash counter, paper bin, hand dryer, sign, mop set, wet floor sign.
   Porcelain + sky, oak accents. three.js only. */
import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { C, mat, mergeStatic, piece, put, type Piece } from "../shared/kit";
import { fit, caps, cyl, lathe, rbox, sph, torus } from "./fit";

type V3 = [number, number, number];
const PI = Math.PI;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => { const k = clamp01(x); return k * k * (3 - 2 * k); };
const memo = new Map<string, THREE.BufferGeometry>();
const once = (k: string, make: () => THREE.BufferGeometry) => { let g = memo.get(k); if (!g) memo.set(k, (g = make())); return g; };

const white = () => mat("porcelain", "gloss");
const sky = () => mat("sky", "satin");
const oak = () => mat("oak", "satin");
const steel = () => mat("steel", "metal");
const rubber = () => mat("charcoal", "satin");

/* ---------- shape helpers ---------- */

/** One horizontal slice of a lofted body: half width, back z, front z, z of the widest line, squareness of the back / front half (1 = round, 0.2 = square). */
interface Ring { y: number; w: number; b: number; f: number; c?: number; eb?: number; ef?: number; /** starts a hard edge: no faces to the slice before */ cut?: boolean }
const pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v) < 1e-6 ? 0 : Math.abs(v), e);
/** Body through slices, outside from bottom to top, then (for a hollow) inside from top to bottom. */
function loft(rings: Ring[], seg = 24, capStart = false, capEnd = true): THREE.BufferGeometry {
  if (rings.every((r) => (r.eb ?? 1) > 0.8 && (r.ef ?? 1) > 0.8)) seg = fit(Math.max(...rings.map((r) => Math.max(r.w, (r.f - r.b) / 2))), seg);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  rings.forEach((r, i) => {
    const c = r.c ?? (r.b + r.f) / 2, eb = r.eb ?? 1, ef = r.ef ?? 1;
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * PI * 2, s = Math.sin(a), k = Math.cos(a), e = k < 0 ? eb : ef;
      pos.push(r.w * pw(s, e), r.y, c + (k < 0 ? c - r.b : r.f - c) * pw(k, e)); uv.push(j / seg, i / rings.length);
    }
  });
  for (let i = 0; i + 1 < rings.length; i++) {
    if (rings[i + 1]!.cut) continue;
    for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg), u = a + seg, v = b + seg; idx.push(a, b, u, b, v, u); }
  }
  const cap = (i: number, up: boolean) => {
    const r = rings[i]!, m = pos.length / 3; pos.push(0, r.y, r.c ?? (r.b + r.f) / 2); uv.push(0.5, 0.5);
    for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg); if (up) idx.push(a, b, m); else idx.push(b, a, m); }
  };
  if (capStart) cap(0, false);
  if (capEnd) cap(rings.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Tube bent round corners with real arcs: straight runs cost nothing, ends are rounded. */
function bent(pts: V3[], bend: number, r: number, o: { rs?: number; bs?: number; closed?: boolean } = {}): THREE.BufferGeometry {
  const rs = fit(r, o.rs ?? 8), bs = fit(bend, o.bs ?? 5, PI / 2), P = pts.map((p) => new THREE.Vector3(...p)), n = P.length, path: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const p = P[i]!;
    if (!o.closed && (i === 0 || i === n - 1)) { path.push(p.clone()); continue; }
    const q0 = P[(i - 1 + n) % n]!, q1 = P[(i + 1) % n]!, u = p.clone().sub(q0), v = q1.clone().sub(p), lu = u.length(), lv = v.length(); u.normalize(); v.normalize();
    const th = u.angleTo(v); if (th < 0.02) { path.push(p.clone()); continue; }
    const d = Math.min(bend * Math.tan(th / 2), lu * 0.495, lv * 0.495), R = d / Math.tan(th / 2);
    const A = p.clone().addScaledVector(u, -d), O = p.clone().add(v.clone().sub(u).normalize().multiplyScalar(R / Math.cos(th / 2))), e0 = A.clone().sub(O).normalize();
    for (let k = 0; k <= bs; k++) { const a = (k / bs) * th; path.push(O.clone().addScaledVector(e0, R * Math.cos(a)).addScaledVector(u, R * Math.sin(a))); }
  }
  const m = path.length, tan = path.map((p, i) => {
    const a = o.closed ? path[(i - 1 + m) % m]! : path[Math.max(0, i - 1)]!, b = o.closed ? path[(i + 1) % m]! : path[Math.min(m - 1, i + 1)]!;
    const s = p.clone().sub(a), t = b.clone().sub(p); if (s.lengthSq() > 0) s.normalize(); if (t.lengthSq() > 0) t.normalize(); return s.add(t).normalize();
  });
  let N = new THREE.Vector3(0, 1, 0); if (Math.abs(tan[0]!.y) > 0.9) N.set(1, 0, 0);
  N.addScaledVector(tan[0]!, -N.dot(tan[0]!)).normalize();
  const pos: number[] = [], uv: number[] = [], idx: number[] = []; let rows = 0;
  const row = (c: THREE.Vector3, t: THREE.Vector3, rad: number) => { const B = t.clone().cross(N); for (let j = 0; j < rs; j++) { const a = (j / rs) * PI * 2, q = c.clone().addScaledVector(N, Math.cos(a) * rad).addScaledVector(B, Math.sin(a) * rad); pos.push(q.x, q.y, q.z); uv.push(j / rs, rows * 0.1); } rows++; };
  path.forEach((p, i) => {
    const t = tan[i]!; if (i) N.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(tan[i - 1]!, t));
    N.addScaledVector(t, -N.dot(t)).normalize();
    if (i === 0 && !o.closed) { row(p.clone().addScaledVector(t, -r * 0.5), t, r * 0.5); }
    row(p, t, r);
    if (i === m - 1 && !o.closed) { row(p.clone().addScaledVector(t, r * 0.5), t, r * 0.5); }
  });
  const last = o.closed ? rows : rows - 1;
  for (let i = 0; i < last; i++) for (let j = 0; j < rs; j++) { const a = i * rs + j, b = i * rs + ((j + 1) % rs), i1 = ((i + 1) % rows) * rs, u = i1 + j, v = i1 + ((j + 1) % rs); idx.push(a, b, u, b, v, u); }
  if (!o.closed) for (const [i, up] of [[0, false], [rows - 1, true]] as const) for (let j = 1; j + 1 < rs; j++) { const q = i * rs; if (up) idx.push(q, q + j, q + j + 1); else idx.push(q, q + j + 1, q + j); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const plain = (w: number, h: number, d: number, ..._r: number[]) => once(`bx${[w, h, d]}`, () => new THREE.BoxGeometry(w, h, d));
function roundRect(w: number, h: number, R: number): THREE.Shape {
  const s = new THREE.Shape(), x = w / 2, y = h / 2, r = Math.min(R, x, y);
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, PI / 2, PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, PI, PI * 1.5, false);
  return s;
}
/** Thick plate with a soft edge, centred, facing +Z. */
function slab(shape: THREE.Shape, d: number, bevel: number, cs = 5, bs = 2): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth: d - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: bs, curveSegments: cs });
  g.translate(0, 0, -(d - bevel * 2) / 2);
  // creased normals round the edge, but the big faces stay perfectly flat and the bevel runs into them
  const q = toCreasedNormals(g, 0.95), p = q.attributes.position!, n = q.attributes.normal!;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i)) > d / 2 - 1e-5) n.setXYZ(i, 0, 0, Math.sign(p.getZ(i)));
  return q;
}
/** Upright panel that follows a line on the floor ; its top may drop towards the end. */
function wallSweep(path: { x: number; z: number; y: number }[], y0: number, t: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], n = path.length;
  const N = path.map((_, i) => { const a = path[Math.max(0, i - 1)]!, b = path[Math.min(n - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.z - a.z) / l, -(b.x - a.x) / l] as const; });
  const strip = (f: (i: number) => [V3, V3, V3], flip: boolean) => { const s0 = pos.length / 3; for (let i = 0; i < n; i++) { const [p, q, m] = f(i); pos.push(...p, ...q); nor.push(...m, ...m); uv.push(i / n, 0, i / n, 1); if (i) { const a = s0 + (i - 1) * 2; if (flip) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } };
  for (const s of [1, -1]) {
    const h = (t / 2) * s, b = 0.012;
    strip((i) => { const p = path[i]!, m = N[i]!; return [[p.x + m[0] * h, y0 + b, p.z + m[1] * h], [p.x + m[0] * h, Math.max(y0 + b, p.y), p.z + m[1] * h], [m[0] * s, 0, m[1] * s]]; }, s > 0);
    strip((i) => { const p = path[i]!, m = N[i]!, c = h - b * s; return [[p.x + m[0] * c, y0, p.z + m[1] * c], [p.x + m[0] * h, y0 + b, p.z + m[1] * h], [m[0] * s * 0.7, -0.7, m[1] * s * 0.7]]; }, s > 0);
  }
  strip((i) => { const p = path[i]!, m = N[i]!, c = t / 2 - 0.012; return [[p.x - m[0] * c, y0, p.z - m[1] * c], [p.x + m[0] * c, y0, p.z + m[1] * c], [0, -1, 0]]; }, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
const plate = (w: number, h: number, d: number, R: number, bevel = 0.012, cs = 3, bs = 2) => once(`pl${[w, h, d, R, bevel, cs, bs]}`, () => slab(roundRect(w, h, R), d, bevel, fit(R, cs, PI / 2), fit(bevel, bs, PI / 2)));

const FONT = "'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
/** Picture on its own flat plane, see-through where nothing is drawn. */
function decal(w: number, h: number, pw2: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void): THREE.Mesh {
  const cv = document.createElement("canvas"); cv.width = pw2; cv.height = Math.round((pw2 * h) / w);
  draw(cv.getContext("2d")!, cv.width, cv.height);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }));
}

/* ---------- 1. toilet stall ---------- */

function toilet(g: THREE.Group, z0: number) {
  const T = new THREE.Group(); T.position.z = z0; g.add(T);
  // bowl, foot and rear deck in one skin, hollow inside
  put(T, once("wc-bowl", () => loft([
    { y: 0, w: 0.15, b: -0.36, f: 0.155, c: -0.08, eb: 0.35, ef: 0.85 },
    { y: 0.032, w: 0.155, b: -0.365, f: 0.165, c: -0.08, eb: 0.35, ef: 0.85 },
    { y: 0.058, w: 0.142, b: -0.36, f: 0.15, c: -0.08, eb: 0.35, ef: 0.88 },
    { y: 0.13, w: 0.135, b: -0.36, f: 0.15, c: -0.06, eb: 0.35, ef: 0.92 },
    { y: 0.2, w: 0.152, b: -0.362, f: 0.21, c: -0.02, eb: 0.35, ef: 0.96 },
    { y: 0.265, w: 0.184, b: -0.366, f: 0.288, c: 0.02 }, { y: 0.33, w: 0.215, b: -0.37, f: 0.355, c: 0.04 },
    { y: 0.368, w: 0.228, b: -0.374, f: 0.378, c: 0.05 }, { y: 0.386, w: 0.227, b: -0.374, f: 0.377, c: 0.05 }, { y: 0.394, w: 0.214, b: -0.366, f: 0.364, c: 0.05 },
    { y: 0.394, w: 0.165, b: -0.085, f: 0.318, c: 0.09 }, { y: 0.38, w: 0.15, b: -0.07, f: 0.302, c: 0.09 },
    { y: 0.31, w: 0.143, b: -0.05, f: 0.285, c: 0.1 }, { y: 0.24, w: 0.115, b: -0.01, f: 0.235, c: 0.1 }, { y: 0.21, w: 0.07, b: 0.04, f: 0.16, c: 0.1 },
  ].map((r) => ({ eb: 0.42, ef: 1, ...r })), 20)), white());
  // cistern: wider at the top, crisp lid with an overhang
  put(T, once("wc-tank", () => loft([
    { y: 0.385, w: 0.15, b: -0.37, f: -0.215 }, { y: 0.4, w: 0.172, b: -0.384, f: -0.2 }, { y: 0.43, w: 0.182, b: -0.388, f: -0.193 },
    { y: 0.745, w: 0.205, b: -0.39, f: -0.186 }, { y: 0.757, w: 0.196, b: -0.382, f: -0.196 },
  ].map((r) => ({ eb: 0.3, ef: 0.42, ...r })), 20)), white());
  put(T, once("wc-tanklid", () => loft([
    { y: 0.76, w: 0.205, b: -0.386, f: -0.19 }, { y: 0.765, w: 0.217, b: -0.39, f: -0.175 }, { y: 0.79, w: 0.217, b: -0.39, f: -0.175 },
    { y: 0.803, w: 0.206, b: -0.38, f: -0.186 }, { y: 0.809, w: 0.17, b: -0.35, f: -0.215 },
  ].map((r) => ({ eb: 0.3, ef: 0.42, ...r })), 20, true)), white());
  put(T, torus(0.046, 0.009, 5, 12), steel(), { at: [0, 0.811, -0.283], rot: [PI / 2, 0, 0] });
  // seat ring on the rim
  put(T, once("wc-seat", () => loft([
    { y: 0.3985, w: 0.226, b: -0.128, f: 0.376 }, { y: 0.405, w: 0.238, b: -0.136, f: 0.39 }, { y: 0.414, w: 0.238, b: -0.136, f: 0.39 },
    { y: 0.421, w: 0.225, b: -0.128, f: 0.376 }, { y: 0.42, w: 0.165, b: -0.08, f: 0.31 }, { y: 0.413, w: 0.148, b: -0.068, f: 0.296 }, { y: 0.4, w: 0.148, b: -0.068, f: 0.296 },
  ].map((r) => ({ c: 0.08, eb: 0.5, ef: 1, ...r })), 22, false, false)), oak());
  for (const x of [-0.085, 0.085]) put(T, cyl(0.017, 0.017, 0.05, 8), steel(), { at: [x, 0.432, -0.147], rot: [0, 0, PI / 2] });

  const button = new THREE.Group(); button.name = "mv-button"; button.position.set(0, 0.811, -0.283); T.add(button);
  put(button, lathe([[0.038, -0.004], [0.038, 0.008], [0.03, 0.013], [0, 0.014]], 12), steel());

  const lid = new THREE.Group(); lid.name = "mv-lid"; lid.position.set(0, 0.432, -0.138); T.add(lid);
  put(lid, once("wc-lid", () => loft([
    { y: -0.002, w: 0.222, b: 0.018, f: 0.515 }, { y: 0.004, w: 0.24, b: 0.004, f: 0.532 }, { y: 0.016, w: 0.241, b: 0.003, f: 0.533 }, { y: 0.027, w: 0.23, b: 0.012, f: 0.522 },
    { y: 0.033, w: 0.2, b: 0.035, f: 0.485 }, { y: 0.036, w: 0.11, b: 0.1, f: 0.38 },
  ].map((r) => ({ c: 0.22, eb: 0.5, ef: 1, ...r })), 22, true)), oak());

  const swirl = new THREE.Group(); swirl.name = "mv-swirl"; swirl.position.set(0, 0.286, 0.105); T.add(swirl);
  const wm = mat("water", "gloss").clone(); wm.name = "wc-water"; wm.transparent = true; wm.opacity = 0.9;
  // the pool itself doesn't turn (it is egg-shaped), only the arms do
  put(swirl, once("wc-pool", () => loft([{ y: 0, w: 0.136, b: -0.144, f: 0.165, c: -0.005, eb: 0.42, ef: 1 }], 26)), wm, { shadow: false });
  const arms = new THREE.Group(); arms.name = "mv-arms"; arms.position.y = 0.006; swirl.add(arms);
  put(arms, once("wc-arms", () => {
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], n = 14;
    for (let m = 0; m < 3; m++) for (let i = 0; i <= n; i++) {
      const u = i / n, a = (m / 3) * PI * 2 + u * 3.6, r = 0.016 + u * 0.106, h = 0.015 * Math.sin(PI * Math.min(1, u * 0.92 + 0.08));
      for (const s of [-1, 1]) { pos.push(Math.cos(a) * (r + s * h), 0, -Math.sin(a) * (r + s * h)); nor.push(0, 1, 0); uv.push(u, s); }
      if (i < n) { const q = pos.length / 3 - 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); b.setIndex(idx); return b;
  }), white(), { shadow: false });
  return { button, lid, swirl, arms, wm };
}

/** Small round pedal bin, shared by the stall and the big one. h = body height, r = body radius. */
function pedalBin(g: THREE.Group | THREE.Object3D, r: number, h: number, body: THREE.Material, top: THREE.Material): THREE.Group {
  const s = r / 0.15, n = r > 0.12 ? 24 : 14, box = r > 0.12 ? rbox : plain;
  put(g, lathe([[r * 0.9, 0], [r * 0.95, 0.012 * s], [r * 0.95, 0.035 * s], [r * 0.9, 0.042 * s]], n), steel());
  put(g, lathe([[r * 0.87, 0.036 * s], [r * 0.93, 0.05 * s], [r * 1.0, h * 0.5], [r * 1.0, h], [r * 0.93, h], [r * 0.88, h * 0.62], [0, h * 0.62]], n), body);
  put(g, torus(r * 0.98, 0.012 * s, 5, n), steel(), { at: [0, h - 0.004, 0], rot: [PI / 2, 0, 0] });
  // pedal: bent wire arms and a rounded foot plate
  put(g, box(r * 0.62, 0.022 * s, r * 0.34, 0.01 * s, 1), steel(), { at: [0, 0.036 * s, r * 1.14], rot: [0.2, 0, 0] });
  put(g, plain(r * 0.24, 0.018 * s, r * 0.5), steel(), { at: [0, 0.03 * s, r * 0.95] });
  // hinge block at the back
  put(g, plain(r * 0.5, 0.045 * s, 0.03 * s), steel(), { at: [0, h, -r * 1.0] });
  const lid = new THREE.Group(); lid.name = "mv-lid"; lid.position.set(0, h + 0.008 * s, -r * 0.98); g.add(lid);
  put(lid, lathe([[r * 0.8, 0.002], [r * 0.99, 0.002], [r * 1.02, 0.014 * s], [r * 1.0, 0.03 * s], [r * 0.88, 0.062 * s], [r * 0.6, 0.088 * s], [r * 0.25, 0.1 * s], [0, 0.102 * s]], n), top, { at: [0, 0, r * 0.98] });
  put(lid, once(`disc${r}`, () => new THREE.CircleGeometry(r * 0.8, n)), top, { at: [0, 0.002, r * 0.98], rot: [PI / 2, 0, 0] });
  return lid;
}

export interface StallOpts { /** leave the left partition away when a neighbour stall already stands there */ left?: boolean }
export function buildToiletStall(o: StallOpts = {}): Piece {
  const g = new THREE.Group(), W = 1.75, D = 2, top = 1.09, gap = 0.12, t = 0.05, hh = top - gap, zF = 0.95, xS = W / 2 - 0.052, door = 0.8;
  const wc = toilet(g, -0.585);

  // partitions: one sky panel per side that runs round the front corner, under a bent steel rail that goes over the top and down beside the door
  const cy = gap + hh / 2, xD = door / 2 + 0.03, R = 0.1, sides = o.left === false ? [1] : [-1, 1];
  const foot = (x: number, z: number) => put(g, lathe([[0.042, 0], [0.042, 0.012], [0.02, 0.026], [0.018, gap + 0.02]], 10), steel(), { at: [x, 0, z] });
  for (const s of [-1, 1]) {
    const full = sides.includes(s);
    put(g, once(`panel${s}${full}`, () => {
      const p: { x: number; z: number; y: number }[] = [];
      if (full) { p.push({ x: xS, z: -D / 2 + 0.005, y: top }); for (let i = 0; i <= 5; i++) { const a = (i / 5) * PI / 2; p.push({ x: xS - R + R * Math.cos(a), z: zF - R + R * Math.sin(a), y: top }); } } else p.push({ x: xS + 0.192, z: zF, y: top }); // runs into the neighbour's front panel, flush with it
      for (let i = 0; i <= 5; i++) { const a = (i / 5) * PI / 2; p.push({ x: xD + R - R * Math.sin(a), z: zF, y: top - R + R * Math.cos(a) }); }
      return wallSweep(p.map((q) => ({ ...q, x: s * q.x })), gap, t);
    }), sky());
    const rail: V3[] = full ? [[s * xS, top, -D / 2 + 0.03], [s * xS, top, zF], [s * xD, top, zF], [s * xD, gap - 0.005, zF]] : [[s * (xS + 0.19), top, zF], [s * xD, top, zF], [s * xD, gap - 0.005, zF]];
    put(g, once(`rail${s}${full}`, () => bent(rail, R, 0.032, { rs: 7, bs: 4 })), steel());
    foot(s * (xD + 0.045), zF);
    if (full) { foot(s * (xS - 0.055), zF - 0.045); foot(s * xS, -0.8); foot(s * xS, 0.1); put(g, cyl(0.052, 0.052, 0.02, 12), steel(), { at: [s * xS, top, -D / 2 + 0.012], rot: [PI / 2, 0, 0] }); }
  }

  // door, hinge on the left, opens towards +Z
  const dr = new THREE.Group(); dr.name = "mv-door"; dr.position.set(-door / 2 + 0.014, 0, zF + 0.012); g.add(dr);
  const dw = door - 0.028, dx = dw / 2;
  put(dr, plate(dw, hh + 0.015, 0.044, 0.1, 0.016, 3, 2), white(), { at: [dx, cy, -0.012] });
  for (const zz of [0.014, -0.038]) put(dr, plate(dw - 0.2, hh - 0.22, 0.008, 0.06, 0.003, 2, 1), sky(), { at: [dx, cy, zz] });
  for (const y of [gap + 0.2, top - 0.22]) put(dr, caps(0.017, 0.07, 2, 8), steel(), { at: [-0.002, y, 0.012] });
  for (const s of [1, -1]) {
    put(dr, cyl(0.013, 0.013, 0.05, 8), steel(), { at: [dw - 0.05, 0.62, -0.012 + s * 0.04], rot: [PI / 2, 0, 0] });
    put(dr, sph(0.036, 10, 7), oak(), { at: [dw - 0.05, 0.62, -0.012 + s * 0.072], scale: [1, 1, 0.75] });
    put(dr, cyl(0.036, 0.036, 0.012, 12), steel(), { at: [dw - 0.05, 0.75, -0.012 + s * 0.024], rot: [PI / 2, 0, 0] });
  }
  const occM = mat("sage", "satin").clone(); occM.name = "wc-occupied";
  const occ = new THREE.Group(); occ.name = "mv-occ"; dr.add(occ);
  put(occ, sph(0.027, 10, 5), occM, { at: [dw - 0.05, 0.75, 0.018], scale: [1, 1, 0.4] });
  mergeStatic(dr); mergeStatic(occ);

  // grab rails: wall flange, forward, round the corner and down to the floor, with an oak grip
  for (const s of [-1, 1]) {
    const x = s * 0.41;
    put(g, once(`grab${s}`, () => bent([[x, 0.64, -0.985], [x, 0.64, -0.23], [x, 0.012, -0.23]], 0.13, 0.021, { rs: 7, bs: 5 })), steel());
    put(g, cyl(0.05, 0.05, 0.018, 12), steel(), { at: [x, 0.64, -0.988], rot: [PI / 2, 0, 0] });
    put(g, lathe([[0.05, 0], [0.05, 0.01], [0.021, 0.028]], 12), steel(), { at: [x, 0, -0.23] });
    put(g, caps(0.031, 0.27, 2, 10), oak(), { at: [x, 0.64, -0.56], rot: [PI / 2, 0, 0] });
  }

  // paper holder on the right partition
  const px = xS - t / 2;
  put(g, plate(0.2, 0.17, 0.02, 0.05, 0.006, 2, 1), oak(), { at: [px - 0.008, 0.62, -0.3], rot: [0, -PI / 2, 0] });
  put(g, once("holder", () => bent([[px - 0.01, 0.655, -0.375], [px - 0.09, 0.655, -0.375], [px - 0.09, 0.61, -0.375], [px - 0.09, 0.61, -0.215]], 0.02, 0.008, { rs: 5, bs: 2 })), steel());
  put(g, lathe([[0.02, -0.055], [0.058, -0.055], [0.064, -0.049], [0.064, 0.049], [0.058, 0.055], [0.02, 0.055], [0.02, -0.055]], 14), mat("cream", "fabric"), { at: [px - 0.09, 0.602, -0.295], rot: [PI / 2, 0, 0] });
  put(g, plain(0.006, 0.11, 0.104), mat("cream", "fabric"), { at: [px - 0.152, 0.55, -0.295], rot: [0, 0, 0.04] });

  // little bin in the back corner
  const bin = new THREE.Group(); bin.position.set(-0.635, 0, -0.76); g.add(bin);
  const bl = pedalBin(bin, 0.1, 0.23, white(), steel()); bl.name = "bin-lid"; bl.rotation.set(0, 0, 0);

  for (const m of [wc.button, wc.lid, wc.swirl, wc.arms]) mergeStatic(m);
  mergeStatic(g);

  const animate = (k: number, time: number) => {
    const open = ease(k / 0.25), on = k > 0.3, f = ease((k - 0.3) / 0.15);
    wc.lid.rotation.x = -open * 1.6;
    wc.button.position.y = 0.811 - 0.008 * ease((k - 0.24) / 0.06) * (1 - ease((k - 0.5) / 0.2));
    wc.arms.visible = on; wc.arms.rotation.y = on ? -time * 6.5 : 0; wc.arms.scale.setScalar(0.35 + 0.65 * f);
    wc.swirl.position.y = 0.286 + (on ? f * (0.018 + 0.004 * Math.sin(time * 9)) : 0); wc.swirl.scale.set(1 + 0.04 * f, 1, 1 + 0.04 * f);
  };
  const p = piece("clinic-toilet-stall", g, {
    label: "診所廁所", footprint: [W, D], height: 1.13,
    anchors: [
      { name: "sit", at: [0, 0.42, -0.5], facing: 0, pose: "sit", approach: [0, D / 2 + 0.45] },
      { name: "use", at: [0, 0, 0.12], facing: PI, pose: "stand", approach: [0, D / 2 + 0.45] },
    ],
  }, animate);
  /** 0 shut, 1 open 95 degrees outwards */
  p.userData.setDoor = (k: number) => { dr.rotation.y = -ease(k) * (95 * PI) / 180; };
  /** disc on the door: rose = occupied, sage = free */
  p.userData.setOccupied = (on: boolean) => { occM.color.set(on ? C.rose : C.sage); };
  animate(0, 0);
  return p;
}

/* ---------- 2. wash counter ---------- */

export function buildWashCounter(): Piece {
  const g = new THREE.Group(), W = 3, D = 0.62, top = 0.76, zb = -D / 2, xs = [-0.98, 0, 0.98];
  // oak worktop with soft corners
  put(g, plate(W, D, 0.06, 0.08, 0.019, 3, 2), oak(), { at: [0, top - 0.03, 0], rot: [-PI / 2, 0, 0] });
  put(g, rbox(W - 0.14, 0.08, 0.032, 0.015, 1), white(), { at: [0, top + 0.036, zb + 0.016] });
  // open frame: cheeks, apron, shelf and back run right through the middle cupboard, which stands on a recessed plinth
  for (const s of [-1, 1]) put(g, rbox(0.09, 0.7, D - 0.08, 0.044, 1), white(), { at: [s * 1.395, 0.35, -0.03] });
  put(g, plain(2.76, 0.12, 0.05), white(), { at: [0, 0.645, 0.18] });
  put(g, rbox(2.74, 0.05, D - 0.13, 0.022, 1), oak(), { at: [0, 0.17, -0.03] });
  put(g, plain(2.76, 0.52, 0.02), white(), { at: [0, 0.44, zb + 0.02] });
  put(g, plain(0.98, 0.1, D - 0.2), steel(), { at: [0, 0.05, -0.03] });
  put(g, rbox(1.06, 0.62, D - 0.08, 0.035, 1), white(), { at: [0, 0.39, -0.03] });
  for (const s of [-1, 1]) {
    put(g, plate(0.476, 0.54, 0.03, 0.05, 0.011, 2, 1), sky(), { at: [s * 0.244, 0.39, 0.254] });
    put(g, lathe([[0.012, 0], [0.012, 0.014], [0.027, 0.026], [0.024, 0.04], [0, 0.045]], 10), oak(), { at: [s * 0.055, 0.5, 0.268], rot: [PI / 2, 0, 0] });
  }
  // folded towels left, rolled towels right
  const fold = (x: number, i: number, w: number, m: THREE.Material, r: number) => put(g, rbox(w, 0.088, 0.31, 0.043, 1), m, { at: [x, 0.194 + 0.044 + i * 0.084, 0.02], rot: [0, r, 0] });
  fold(-1.12, 0, 0.35, white(), 0); fold(-1.12, 1, 0.34, sky(), 0.04); fold(-1.12, 2, 0.32, white(), -0.03); fold(-0.74, 0, 0.32, sky(), -0.03); fold(-0.74, 1, 0.3, white(), 0.04);
  const roll = (x: number, y: number, m: THREE.Material) => put(g, lathe([[0.086, -0.15], [0.086, 0.13], [0.07, 0.15], [0.05, 0.136], [0, 0.152]], 14), m, { at: [x, y, 0.03], rot: [PI / 2, 0, 0] });
  roll(0.76, 0.281, sky()); roll(0.934, 0.281, white()); roll(1.108, 0.281, sky()); roll(0.847, 0.431, white()); roll(1.021, 0.431, sky());

  // basins: thin-walled, really hollow
  const streams: THREE.Group[] = [];
  xs.forEach((x, i) => {
    put(g, lathe([[0.12, 0], [0.168, 0.02], [0.198, 0.075], [0.209, 0.122], [0.202, 0.131], [0.192, 0.126], [0.172, 0.066], [0.12, 0.024], [0, 0.015]], 24), white(), { at: [x, top + 0.001, 0.045], scale: [1.18, 1, 1] });
    put(g, lathe([[0.03, 0], [0.026, 0.008], [0, 0.009]], 10), steel(), { at: [x, top + 0.0175, 0.045] });
    // swan-neck tap with an oak-tipped lever
    put(g, lathe([[0.046, 0], [0.046, 0.014], [0.031, 0.03], [0.031, 0.165], [0.019, 0.18]], 10), steel(), { at: [x, top, -0.22] });
    put(g, once(`tap${x}`, () => bent([[x, top + 0.17, -0.22], [x, top + 0.325, -0.22], [x, top + 0.325, 0.02], [x, top + 0.22, 0.02]], 0.115, 0.021, { rs: 7, bs: 5 })), steel());
    put(g, cyl(0.026, 0.026, 0.03, 10), steel(), { at: [x, top + 0.222, 0.02] });
    put(g, cyl(0.012, 0.012, 0.07, 8, true), steel(), { at: [x + 0.052, top + 0.136, -0.22], rot: [0, 0, -1.2] });
    put(g, caps(0.02, 0.045, 2, 9), oak(), { at: [x + 0.108, top + 0.158, -0.22], rot: [0, 0, -1.2] });
    const st = new THREE.Group(); st.name = `mv-stream-${i + 1}`; st.position.set(x, top + 0.206, 0.02); g.add(st);
    put(st, lathe([[0.02, -0.176], [0.013, -0.15], [0.0125, 0]], 8), mat("water", "gloss"), { shadow: false });
    streams.push(st);
    const pool = new THREE.Group(); pool.name = `mv-pool-${i + 1}`; pool.position.set(x, top + 0.034, 0.045); g.add(pool);
    put(pool, once("wash-pool", () => new THREE.CircleGeometry(0.139, 24)), mat("water", "gloss"), { rot: [-PI / 2, 0, 0], scale: [1.18, 1, 1], shadow: false });
    for (const [ri, ro] of [[0.05, 0.062]] as const) put(pool, once(`ripple${ri}`, () => new THREE.RingGeometry(ri, ro, 20)), white(), { at: [0, 0.004, -0.025], rot: [-PI / 2, 0, 0], shadow: false });
    mergeStatic(st); mergeStatic(pool); st.userData.pool = pool;
  });
  // soap dispensers between the basins
  for (const x of [-0.49, 0.49]) {
    put(g, lathe([[0.044, 0], [0.051, 0.012], [0.051, 0.095], [0.04, 0.118], [0.018, 0.128], [0.018, 0.146]], 12), sky(), { at: [x, top, -0.1] });
    put(g, once(`pump${x}`, () => bent([[x, top + 0.14, -0.1], [x, top + 0.188, -0.1], [x, top + 0.188, -0.022], [x, top + 0.17, -0.016]], 0.014, 0.011, { rs: 6, bs: 2 })), steel());
  }
  // mirror: long soft rectangle in a slim oak frame, three highlights, warm bar above
  const my = 1.36, mw = 2.62, mh = 0.56, mr = 0.2, zm = zb + 0.026;
  put(g, once("mirror", () => new THREE.ShapeGeometry(roundRect(mw, mh, mr), 4)), mat("glowCool", "satin"), { at: [0, my, zm - 0.004], shadow: false });
  put(g, once("mirror-frame", () => bent([[-mw / 2, my - mh / 2, zm], [mw / 2, my - mh / 2, zm], [mw / 2, my + mh / 2, zm], [-mw / 2, my + mh / 2, zm]], mr, 0.026, { rs: 6, bs: 6, closed: true })), oak());
  const glint = (cx: number, w: number, h: number) => { const s = new THREE.Shape(), sl = 0.24, y = h / 2; s.moveTo(cx - sl - w, -y); s.lineTo(cx - sl, -y); s.lineTo(cx + sl, y); s.lineTo(cx + sl - w, y); s.closePath(); put(g, new THREE.ShapeGeometry(s), white(), { at: [0, my, zm + 0.002], shadow: false }); };
  glint(-0.62, 0.15, 0.53); glint(-0.4, 0.05, 0.53); glint(0.78, 0.11, 0.53);
  put(g, cyl(0.032, 0.032, 1.84, 12, true), mat("glowWarm", "glow"), { at: [0, 1.716, zb + 0.085], rot: [0, 0, PI / 2], shadow: false });
  for (const s of [-1, 1]) {
    put(g, lathe([[0, -0.03], [0.04, -0.03], [0.042, 0.02], [0.032, 0.036], [0, 0.038]], 12), oak(), { at: [s * 0.94, 1.716, zb + 0.085], rot: [0, 0, -s * PI / 2] });
    put(g, plain(0.05, 0.045, 0.08), oak(), { at: [s * 0.94, 1.71, zb + 0.042] });
  }
  mergeStatic(g);

  const animate = (k: number, t: number) => {
    streams.forEach((s, i) => {
      const f = ease(k * 1.6 - i * 0.12), pool = s.userData.pool as THREE.Group; s.visible = pool.visible = f > 0.02;
      const w = f * (1 + 0.1 * Math.sin(t * 17 + i * 2)); s.scale.set(Math.max(0.01, w), Math.max(0.01, f), Math.max(0.01, w));
      const q = 0.55 + 0.45 * f; pool.scale.set(q, 1, q); pool.position.y = top + 0.026 + 0.01 * f + 0.0015 * Math.sin(t * 8 + i);
    });
  };
  animate(0, 0);
  return piece("clinic-wash-counter", g, {
    label: "洗手台", footprint: [W, D], height: 1.75,
    anchors: xs.map((x, i) => ({ name: `use-${i + 1}`, at: [x, 0, D / 2 + 0.26] as V3, facing: PI, pose: "stand" as const, approach: [x, D / 2 + 0.45] as [number, number] })),
  }, animate);
}

/* ---------- 3. paper bin ---------- */

export function buildPaperBin(): Piece {
  const g = new THREE.Group(), body = new THREE.Group(); body.position.z = -0.014; g.add(body);
  const lid = pedalBin(body, 0.155, 0.47, sky(), white());
  // porcelain band with a small sheet mark, crumpled paper inside
  put(body, lathe([[0.153, 0.27], [0.1595, 0.273], [0.1595, 0.335], [0.154, 0.338]], 24), white());
  for (const [x, z, r] of [[-0.048, 0.03, 0.066], [0.058, -0.02, 0.06]] as const) put(body, once(`ball${r}`, () => { const q = new THREE.IcosahedronGeometry(r, 1); const p = q.attributes.position!; for (let i = 0; i < p.count; i++) { const f = 1 + 0.16 * Math.sin(p.getX(i) * 190 + p.getY(i) * 130 + p.getZ(i) * 170); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } q.computeVertexNormals(); return q; }), mat("cream", "fabric"), { at: [x, 0.33 + r, z] });
  mergeStatic(lid); mergeStatic(g);
  const animate = (k: number) => { lid.rotation.x = -ease(k) * 1.35; };
  return piece("clinic-paper-bin", g, { label: "擦手紙垃圾桶", footprint: [0.38, 0.38], height: 0.58, anchors: [{ name: "use", at: [0, 0, 0.46], facing: PI, pose: "stand", approach: [0, 0.66] }] }, animate);
}

/* ---------- 4. hand dryer ---------- */

export function buildHandDryer(): Piece {
  const g = new THREE.Group();
  put(g, rbox(0.34, 0.32, 0.03, 0.014, 1), steel(), { at: [0, 0.23, 0.015] });
  put(g, once("dryer", () => loft([
    { y: 0.05, w: 0.15, f: 0.13 }, { y: 0.056, w: 0.17, f: 0.152 }, { y: 0.08, w: 0.185, f: 0.172 }, { y: 0.16, w: 0.203, f: 0.196 }, { y: 0.24, w: 0.21, f: 0.202 },
    { y: 0.32, w: 0.206, f: 0.186 }, { y: 0.375, w: 0.19, f: 0.158 }, { y: 0.405, w: 0.162, f: 0.125 }, { y: 0.418, w: 0.12, f: 0.09 }, { y: 0.421, w: 0.06, f: 0.06 },
  ].map((r) => ({ b: 0.012, c: 0.05, eb: 0.25, ef: 0.62, ...r })), 26, true)), white());
  // sky chin, steel nozzle with a dark slot
  put(g, once("chin", () => loft([
    { y: 0.084, w: 0.187, f: 0.176 }, { y: 0.088, w: 0.193, f: 0.183 }, { y: 0.128, w: 0.203, f: 0.196 }, { y: 0.134, w: 0.199, f: 0.191 },
  ].map((r) => ({ b: 0.02, c: 0.05, eb: 0.25, ef: 0.62, ...r })), 26, false, false)), sky());
  put(g, once("nozzle", () => loft([
    { y: 0, w: 0.08, b: 0.055, f: 0.135 }, { y: 0.008, w: 0.088, b: 0.047, f: 0.143 }, { y: 0.03, w: 0.09, b: 0.045, f: 0.145 }, { y: 0.06, w: 0.1, b: 0.04, f: 0.15 },
  ].map((r) => ({ eb: 0.6, ef: 0.6, ...r })), 20, false, false)), steel());
  put(g, once("slot", () => loft([{ y: 0.006, w: 0.074, b: 0.06, f: 0.13, eb: 0.6, ef: 0.6 }], 20, true, false)), rubber());

  const light = new THREE.Group(); light.name = "mv-light"; light.position.set(0, 0.268, 0.199); light.rotation.x = -0.12; g.add(light);
  const lm = mat("sky", "satin").clone(); lm.name = "dryer-light"; lm.emissive = new THREE.Color(C.glowCool); lm.emissiveIntensity = 0;
  put(light, caps(0.017, 0.075, 4, 12), lm, { rot: [0, 0, PI / 2], scale: [1, 1, 0.5], shadow: false });

  const air = new THREE.Group(); air.name = "mv-air"; air.position.set(0, -0.01, 0.1); g.add(air);
  const am = new THREE.MeshBasicMaterial({ color: C.water, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }); am.name = "dryer-air";
  const waves = [-0.055, 0, 0.055].map((x, i) => {
    const s = new THREE.Group(); s.name = `mv-wave-${i + 1}`; s.position.x = x; air.add(s);
    const m = put(s, once("wave", () => {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = 16, L = 0.26;
      for (let j = 0; j <= n; j++) { const u = j / n, h = 0.013 * Math.pow(Math.sin(PI * (0.06 + u * 0.88)), 0.6), cx = 0.014 * Math.sin(u * PI * 2.4); pos.push(cx - h, -u * L, u * 0.05, cx + h, -u * L, u * 0.05); uv.push(0, u, 1, u); if (j < n) { const q = j * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
      const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); b.setIndex(idx); b.computeVertexNormals(); return b;
    }), am, { shadow: false }); m.receiveShadow = false;
    return s;
  });
  mergeStatic(light); mergeStatic(g);
  const animate = (k: number, t: number) => {
    const f = ease(k); lm.emissiveIntensity = f * 1.5; am.opacity = f * 0.75; air.visible = f > 0.02;
    waves.forEach((w, i) => { const u = (t * 1.3 + i * 0.37) % 1, s = Math.sin(PI * u); w.position.y = -u * 0.12; w.scale.set(0.4 + 0.6 * s, (0.5 + 0.5 * s) * Math.max(0.05, f), 1); });
  };
  animate(0, 0);
  return piece("clinic-hand-dryer", g, { label: "烘手機", footprint: [0, 0], height: 0.42, mount: "wall", anchors: [{ name: "use", at: [0, 0, 0.5], facing: PI, pose: "stand", approach: [0, 0.72] }] }, animate);
}

/* ---------- 5. sign ---------- */

export function buildWcSign(): Piece {
  const g = new THREE.Group();
  put(g, plate(0.6, 0.42, 0.034, 0.1, 0.012, 3, 2), sky(), { at: [0, 0.21, 0.017] });
  put(g, plate(0.545, 0.365, 0.016, 0.076, 0.006, 3, 1), white(), { at: [0, 0.21, 0.038] });
  // two round figures in relief, the word below
  const flat = 0.4, z = 0.046, y = 0.176, denim = mat("denim", "satin"), rose = mat("rose", "satin");
  const body = (x: number, m: THREE.Material, pts: [number, number][]) => { put(g, sph(0.041, 14, 8), m, { at: [x, y + 0.167, z], scale: [1, 1, flat] }); put(g, lathe(pts, 16), m, { at: [x, y, z], scale: [1, 1, flat] }); };
  body(-0.115, denim, [[0, 0], [0.03, 0.002], [0.041, 0.012], [0.047, 0.04], [0.053, 0.08], [0.049, 0.102], [0.034, 0.117], [0, 0.124]]);
  body(0.115, rose, [[0, 0], [0.066, 0.002], [0.076, 0.014], [0.07, 0.034], [0.045, 0.09], [0.028, 0.117], [0, 0.123]]);
  put(g, caps(0.007, 0.15, 2, 8), sky(), { at: [0, y + 0.1, z], scale: [1, 1, 0.7] });
  const txt = new THREE.Group(); txt.name = "mv-text"; txt.position.set(0, 0.101, 0.0505); g.add(txt);
  txt.add(decal(0.42, 0.13, 512, (c, W, H) => { c.fillStyle = C.ink; c.font = `700 ${H * 0.88}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("廁", W * 0.31, H * 0.53); c.fillText("所", W * 0.69, H * 0.53); }));
  mergeStatic(g);
  return piece("clinic-wc-sign", g, { label: "廁所", footprint: [0, 0], height: 0.42, mount: "wall", anchors: [] });
}

/* ---------- 6. mop set, wet floor sign ---------- */

export function buildMopSet(): Piece {
  const g = new THREE.Group();
  // bucket: soft rectangle, wider at the top, rolled rim, hollow
  put(g, once("bucket", () => loft([
    { y: 0.085, w: 0.145, b: -0.125, f: 0.125 }, { y: 0.095, w: 0.162, b: -0.14, f: 0.14 }, { y: 0.13, w: 0.17, b: -0.148, f: 0.148 }, { y: 0.375, w: 0.198, b: -0.17, f: 0.17 },
    { y: 0.38, w: 0.212, b: -0.184, f: 0.184 }, { y: 0.398, w: 0.216, b: -0.188, f: 0.188 }, { y: 0.41, w: 0.207, b: -0.179, f: 0.179 }, { y: 0.405, w: 0.188, b: -0.16, f: 0.16 }, { y: 0.24, w: 0.17, b: -0.146, f: 0.146 },
  ].map((r) => ({ eb: 0.45, ef: 0.45, ...r })), 24, true, false)), sky());
  put(g, once("mopwater", () => loft([{ y: 0.33, w: 0.182, b: -0.155, f: 0.155, eb: 0.45, ef: 0.45 }], 24)), mat("water", "gloss"), { shadow: false });
  put(g, plain(0.29, 0.03, 0.24), rubber(), { at: [0, 0.082, 0] });
  // castors with forks, turned a little each
  [[-0.14, -0.115, 0.5], [0.14, -0.115, -0.3], [-0.14, 0.115, 0.2], [0.14, 0.115, 0.7]].forEach(([x, z, r]) => {
    const c = new THREE.Group(); c.position.set(x!, 0, z!); c.rotation.y = r!; g.add(c);
    put(c, cyl(0.036, 0.036, 0.026, 12), rubber(), { at: [0, 0.036, -0.012], rot: [0, 0, PI / 2] });
    for (const s of [-1, 1]) put(c, plain(0.007, 0.052, 0.026), steel(), { at: [s * 0.02, 0.052, -0.008] });
    put(c, plain(0.047, 0.01, 0.036), steel(), { at: [0, 0.076, -0.003] });
  });
  // wringer: porcelain basket hooked over the left half, lever beside it
  put(g, once("basket", () => loft([
    { y: 0.32, w: 0.07, b: -0.075, f: 0.075 }, { y: 0.43, w: 0.105, b: -0.125, f: 0.125 }, { y: 0.436, w: 0.118, b: -0.138, f: 0.138 }, { y: 0.455, w: 0.118, b: -0.138, f: 0.138 }, { y: 0.462, w: 0.108, b: -0.128, f: 0.128 }, { y: 0.455, w: 0.098, b: -0.118, f: 0.118 }, { y: 0.35, w: 0.07, b: -0.08, f: 0.08 },
  ].map((r) => ({ eb: 0.55, ef: 0.55, ...r })), 20)), white(), { at: [-0.075, 0, 0] });
  for (const z of [-0.15, 0.15]) put(g, rbox(0.1, 0.05, 0.05, 0.018, 1), white(), { at: [-0.075, 0.42, z] });
  put(g, once("lever", () => bent([[-0.205, 0.41, 0.1], [-0.215, 0.44, 0.1], [-0.225, 0.72, 0.17]], 0.05, 0.012, { rs: 7, bs: 3 })), steel());
  put(g, caps(0.021, 0.07, 3, 10), oak(), { at: [-0.226, 0.735, 0.174], rot: [0.245, 0, 0.03] });
  put(g, cyl(0.03, 0.03, 0.026, 14), steel(), { at: [-0.2, 0.42, 0.1], rot: [0, 0, PI / 2] });
  // mop: lobed yarn head in the basket, collar, long oak handle leaning over the bucket
  const mop = new THREE.Group(); mop.position.set(-0.07, 0.4, 0); mop.rotation.set(-0.1, 0, -0.2); g.add(mop);
  put(mop, once("yarn", () => {
    const seg = 30, rows: [number, number][] = [[0.055, -0.05], [0.088, 0.0], [0.098, 0.05], [0.082, 0.095], [0.052, 0.125], [0.03, 0.14]], pos: number[] = [], uv: number[] = [], idx: number[] = [];
    rows.forEach(([r, y], i) => { for (let j = 0; j < seg; j++) { const a = (j / seg) * PI * 2, q = r * (1 + 0.13 * Math.abs(Math.sin(a * 5)) - 0.06); pos.push(Math.sin(a) * q, y, Math.cos(a) * q); uv.push(j / seg, i / 5); } });
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
    const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); b.setIndex(idx); b.computeVertexNormals(); return b;
  }), white());
  put(mop, lathe([[0.03, 0.125], [0.046, 0.13], [0.048, 0.15], [0.034, 0.175], [0.026, 0.215], [0.02, 0.222]], 12), sky());
  put(mop, cyl(0.02, 0.02, 0.6, 10, true), oak(), { at: [0, 0.5, 0] });
  put(mop, caps(0.0245, 0.05, 3, 10), sky(), { at: [0, 0.785, 0] });
  mergeStatic(g);
  return piece("clinic-mop-set", g, { label: "拖把桶", footprint: [0.5, 0.5], height: 1.2, anchors: [{ name: "use", at: [0, 0, 0.52], facing: PI, pose: "stand", approach: [0, 0.72] }] });
}

function slipIcon(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  // rounded warning triangle
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = "round"; c.strokeStyle = c.fillStyle = C.ink;
  c.lineWidth = s * 0.085; c.beginPath(); c.moveTo(0, -s * 0.44); c.lineTo(s * 0.5, s * 0.42); c.lineTo(-s * 0.5, s * 0.42); c.closePath(); c.fillStyle = C.porcelain; c.fill(); c.stroke();
  // slipping figure: head, back, arms up, legs kicked out, wet line
  c.fillStyle = C.ink; c.beginPath(); c.arc(-s * 0.075, -s * 0.1, s * 0.062, 0, 7); c.fill();
  c.lineWidth = s * 0.075; c.beginPath(); c.moveTo(-s * 0.075, s * 0.03); c.lineTo(-s * 0.02, s * 0.17); c.stroke();
  c.lineWidth = s * 0.05; c.beginPath(); c.moveTo(-s * 0.02, s * 0.18); c.lineTo(s * 0.11, s * 0.12); c.lineTo(s * 0.19, s * 0.2); c.moveTo(-s * 0.02, s * 0.18); c.lineTo(s * 0.06, s * 0.26); c.lineTo(s * 0.18, s * 0.28); c.stroke();
  c.lineWidth = s * 0.04; c.beginPath(); c.moveTo(-s * 0.07, s * 0.04); c.lineTo(s * 0.05, s * 0.0); c.moveTo(-s * 0.08, s * 0.05); c.lineTo(-s * 0.18, s * 0.1); c.stroke();
  c.strokeStyle = C.denim; c.lineWidth = s * 0.04; c.beginPath(); c.moveTo(-s * 0.27, s * 0.32); c.quadraticCurveTo(-s * 0.2, s * 0.28, -s * 0.13, s * 0.32); c.quadraticCurveTo(-s * 0.06, s * 0.36, s * 0.01, s * 0.32); c.stroke();
  c.restore();
}

export function buildWetFloorSign(): Piece {
  const g = new THREE.Group(), H = 0.592, tilt = 0.235, yTop = 0.5788;
  const leaf = once("wetleaf", () => {
    // tapered board, grip hole near the top, an arch between two feet
    const s = new THREE.Shape(), a = 0.2, b = 0.125, r = 0.05;
    s.moveTo(-a + 0.008, -H); s.lineTo(-a * 0.52, -H); s.quadraticCurveTo(-a * 0.44, -H + 0.055, -a * 0.2, -H + 0.055); s.lineTo(a * 0.2, -H + 0.055); s.quadraticCurveTo(a * 0.44, -H + 0.055, a * 0.52, -H); s.lineTo(a - 0.008, -H);
    s.quadraticCurveTo(a + 0.003, -H, a, -H + 0.018); s.lineTo(b + 0.004, -r); s.quadraticCurveTo(b, 0, b - r, 0); s.lineTo(-b + r, 0); s.quadraticCurveTo(-b, 0, -b - 0.004, -r); s.lineTo(-a, -H + 0.018); s.quadraticCurveTo(-a - 0.003, -H, -a + 0.008, -H);
    const h = new THREE.Path(), hy = -0.062, hw = 0.042, hr = 0.02; h.moveTo(-hw, hy + hr); h.absarc(-hw, hy, hr, PI / 2, PI * 1.5, false); h.lineTo(hw, hy - hr); h.absarc(hw, hy, hr, -PI / 2, PI / 2, false); h.lineTo(-hw, hy + hr); s.holes.push(h);
    return slab(s, 0.026, 0.008, 3, 1);
  });
  for (const s of [0, 1]) {
    const side = new THREE.Group(); side.rotation.y = s * PI; g.add(side);
    const p = new THREE.Group(); p.position.set(0, yTop, 0.022); p.rotation.x = -tilt; side.add(p);
    put(p, leaf, mat("butter", "satin"));
    const f = new THREE.Group(); f.name = "mv-face"; f.position.set(0, -0.295, 0.0172); p.add(f);
    f.add(decal(0.29, 0.34, 512, (c, W, Hh) => {
      slipIcon(c, W / 2, Hh * 0.33, W * 0.6);
      c.fillStyle = C.ink; c.font = `700 ${W * 0.235}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; [..."小心地滑"].forEach((q, i) => c.fillText(q, W * (0.135 + i * 0.243), Hh * 0.78));
    }));
  }
  // hinge knuckles and a slim strap that keeps the A open
  for (const x of [-0.075, 0.075]) put(g, caps(0.02, 0.045, 3, 8), rubber(), { at: [x, yTop + 0.002, 0], rot: [0, 0, PI / 2] });
  for (const x of [-0.12, 0.12]) put(g, cyl(0.006, 0.006, 0.16, 8), rubber(), { at: [x, 0.27, 0], rot: [PI / 2, 0, 0] });
  mergeStatic(g);
  return piece("clinic-wet-floor-sign", g, { label: "小心地滑", footprint: [0.4, 0.34], height: 0.6, anchors: [] });
}
