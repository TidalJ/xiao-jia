/* House plants with real leaf shapes, for the bigger rooms. Everything is made here from the kit palette; no CC0 models.
   Every builder takes the pot colour as its first argument (a name from C), so one plant can suit several rooms.
     buildArecaPalm, buildFiddleLeafFig, buildSnakePlant, buildBirdOfParadise, buildOlive      floor plants
     buildPeaceLily                                                                            floor or surface
     buildPothosHanging      mount "wall": origin = bracket plate on the wall (z = 0), everything hangs below it
     buildSucculentTrio, buildStringOfPearls, buildOrchid                                      mount "surface"
     buildPlantStand         oak stand with three round shelves, already filled
   animate(k, t) on areca, fiddle leaf, bird of paradise, olive and the hanging pothos: child "mv-crown" sways a little,
   k = amount 0..1, t = seconds (two sines, no allocation). Plants at different spots sway out of step by themselves.
   Leaves reach over the footprint at the front and the sides; at the back they stay inside it, so a plant can stand at a wall. */
import * as THREE from "three";
import { mat, mergeStatic, piece, put, type ColorName, type Piece } from "../shared/kit";
import { leg, lerp, rrect, slab, smooth, type P2, type P3 } from "./soft";

const PI = Math.PI, TAU = PI * 2, GOLD = 2.39996;
type V3 = THREE.Vector3;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
/** Small deterministic noise, so that every build looks the same. */
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const polar = (a: number, r: number, y: number) => V(Math.sin(a) * r, y, Math.cos(a) * r);

/* ---------- turned shapes and pots ---------- */
/** Surface of revolution, [radius, y] from bottom to top, without wasted triangles at the axis. mod(j, ring) scales the radius. */
function turn(rings: P2[], seg = 20, mod?: (j: number, ring: number) => number, crease = 50): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], start: number[] = [];
  rings.forEach(([r, y], i) => { start.push(pos.length / 3); for (let j = 0; j < (r === 0 ? 1 : seg); j++) { const a = (j / seg) * TAU, q = r * (mod ? mod(j, i) : 1); pos.push(Math.sin(a) * q, y, Math.cos(a) * q); } });
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < seg; j++) {
    const q = (j + 1) % seg, a0 = rings[i - 1]![0] === 0, b0 = rings[i]![0] === 0, A = start[i - 1]!, B = start[i]!;
    if (!a0) idx.push(A + j, A + q, B + (b0 ? 0 : j));
    if (!b0) idx.push(A + (a0 ? 0 : q), B + q, B + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx);
  return smooth(g, crease);
}
/** Open pot: outside wall as given, then a rounded lip of thickness `wall`, then down inside by `drop`. No hidden bottom. */
const pot = (outer: P2[], wall: number, drop: number, seg = 20, mod?: (j: number, ring: number) => number, crease = 50) => {
  const [r, y] = outer[outer.length - 1]!, small = wall < 0.012;
  return turn([...outer, ...(small ? [[r - wall * 0.45, y + wall * 0.35]] : [[r - wall * 0.25, y + wall * 0.32], [r - wall * 0.8, y + wall * 0.26]]) as P2[], [r - wall, y - drop]], seg, mod, crease);
};
const fill = (g: THREE.Object3D, m: THREE.Material, r: number, y: number, dome = 0.012, seg = 12) => put(g, turn([[r, y], [0, y + dome]], seg), m, { shadow: false });

/** Open round stem through points, tapering from r0 to r1. */
function stem(pts: V3[], r0: number, r1 = r0, rad = 3, n = 5): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts), pos: number[] = [], nor: number[] = [], idx: number[] = [], P: V3[] = [];
  for (let i = 0; i <= n; i++) P.push(pts.length === 2 ? pts[0]!.clone().lerp(pts[1]!, i / n) : c.getPoint(i / n));
  let s = V(0, 0, 0), b = V(0, 0, 0), last = V(0, 0, 0);
  P.forEach((p, i) => {
    const t = P[Math.min(n, i + 1)]!.clone().sub(P[Math.max(0, i - 1)]!).normalize();
    if (!i) { s = V(0, 0, 1).cross(t); if (s.lengthSq() < 0.01) s = V(1, 0, 0).cross(t); s.normalize(); b = t.clone().cross(s); }
    else { const q = new THREE.Quaternion().setFromUnitVectors(last, t); s.applyQuaternion(q); b.applyQuaternion(q); }
    last = t; const r = lerp(r0, r1, i / n);
    for (let j = 0; j < rad; j++) { const a = (j / rad) * TAU, d = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a)); nor.push(d.x, d.y, d.z); pos.push(p.x + d.x * r, p.y + d.y * r, p.z + d.z * r); }
  });
  for (let i = 0; i < n; i++) for (let j = 0; j < rad; j++) { const a = i * rad + j, e = i * rad + ((j + 1) % rad); idx.push(a, e, a + rad, e, e + rad, a + rad); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx);
  return g;
}

/* ---------- leaves ---------- */
/** Raw upper side of a leaf: triangles and normals. It grows along +Z from the origin, its face looks to +Y. */
interface Raw { p: V3[]; n: V3[] }
interface Shape {
  /** total bend over the length, radians, down positive */ arch?: number; /** 1 = even bend, 2+ = bends near the tip */ pow?: number;
  /** how far the halves fold up at the midrib */ fold?: number; /** wavy edge, share of the half width */ wave?: number; waves?: number; /** turn around the midrib, root to tip */ twist?: number;
}
type Sta = readonly (readonly [number, number])[];
/** Midrib of a blade: place, tangent and up at share u of the length. */
function rib(L: number, s: Shape) {
  const N = 32, P: V3[] = [V(0, 0, 0)], th = (u: number) => (s.arch ?? 0) * Math.pow(u, s.pow ?? 1);
  for (let i = 0; i < N; i++) { const a = th((i + 0.5) / N); P.push(P[i]!.clone().add(V(0, -Math.sin(a) * L / N, Math.cos(a) * L / N))); }
  return (u: number) => { const f = Math.min(N - 1e-6, u * N), i = Math.floor(f), a = th(u); return { p: P[i]!.clone().lerp(P[i + 1]!, f - i), t: V(0, -Math.sin(a), Math.cos(a)), up: V(0, Math.cos(a), Math.sin(a)) }; };
}
/** Leaf blade. sta = [share of the length, half width 0..1] from root to tip; crisp midrib, smooth halves. `from`..`to` cut out a band of the half width (for edges in another colour). */
function blade(sta: Sta, L: number, W: number, s: Shape = {}, from = 0, to = 1): Raw {
  const at = rib(L, s), out: Raw = { p: [], n: [] };
  for (const k of [1, -1]) {
    const row = (f: number) => sta.map(([u, w], i) => {
      const { p, t, up } = at(u), q = (s.twist ?? 0) * u, sd = V(1, 0, 0).applyAxisAngle(t, q), u2 = up.applyAxisAngle(t, q), h = w * f * W / 2, fo = s.fold ?? 0;
      return p.addScaledVector(sd, k * h * Math.cos(fo)).addScaledVector(u2, h * Math.sin(fo) + (s.wave ?? 0) * h * Math.sin(u * TAU * (s.waves ?? 2) + (k > 0 ? 0 : 1.3) + i * 0.01) * f);
    });
    const A = row(from), B = row(to), n = sta.length, vs = [...A, ...B], ns = vs.map(() => V(0, 0, 0)), tri: number[][] = [];
    const face = (a: number, b: number, c: number) => {
      const f = vs[b]!.clone().sub(vs[a]!).cross(vs[c]!.clone().sub(vs[a]!)); if (f.lengthSq() < 1e-14) return;
      const T = k > 0 ? [a, b, c] : [a, c, b]; if (k < 0) f.negate(); tri.push(T); for (const i of T) ns[i]!.add(f);
    };
    for (let i = 0; i < n - 1; i++) { face(i, i + 1, n + i); face(i + 1, n + i + 1, n + i); }
    ns.forEach((v) => v.normalize());
    for (const T of tri) for (const i of T) { out.p.push(vs[i]!); out.n.push(ns[i]!); }
  }
  return out;
}
/** Collects leaves of one colour. Normals lean away from `heart` by `soft`, so that a crown reads as one round shape. */
class Bag {
  p: number[] = []; n: number[] = [];
  constructor(public heart?: V3, public soft = 0.35) {}
  private side(p: V3, n: V3) { const m = n.clone(); if (this.heart) m.multiplyScalar(1 - this.soft).addScaledVector(p.clone().sub(this.heart).normalize(), this.soft).normalize(); this.p.push(p.x, p.y, p.z); this.n.push(m.x, m.y, m.z); }
  /** Two-sided by default; `under` takes the underside in another colour, null leaves it out. */
  add(r: Raw, m?: THREE.Matrix4, under: Bag | null = this) {
    const p = m ? r.p.map((v) => v.clone().applyMatrix4(m)) : r.p, n = m ? r.n.map((v) => v.clone().transformDirection(m)) : r.n;
    for (let i = 0; i < p.length; i += 3) { for (const j of [0, 1, 2]) this.side(p[i + j]!, n[i + j]!); if (under) for (const j of [0, 2, 1]) under.side(p[i + j]!, n[i + j]!.clone().negate()); }
  }
  put(g: THREE.Object3D, m: THREE.Material) {
    if (!this.p.length) return;
    const q = new THREE.BufferGeometry();
    q.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); q.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((this.p.length / 3) * 2), 2));
    put(g, q, m);
  }
}
const eul = new THREE.Euler(0, 0, 0, "YXZ");
/** Matrix for a leaf at p: heading yaw (0 = +Z), raised by el, rolled around its midrib. */
const grow = (p: V3, yaw: number, el: number, size = 1, roll = 0) => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(eul.set(-el, yaw, roll)), V(size, size, size));
/** Matrix from a growing direction and the side the leaf's face looks to. */
const aim = (p: V3, dir: V3, face: V3, size = 1) => { const z = dir.clone().normalize(), x = face.clone().cross(z).normalize(), y = z.clone().cross(x); return new THREE.Matrix4().makeBasis(x, y, z).scale(V(size, size, size)).setPosition(p); };

/** The part that sways: pivot at height y. */
function crown(g: THREE.Group, y: number) { const c = new THREE.Group(); c.name = "mv-crown"; c.position.y = y; g.add(c); const inner = new THREE.Group(); inner.position.y = -y; c.add(inner); return { c, inner }; }
const sway = (g: THREE.Group, c: THREE.Group, amp: number) => (k: number, t: number) => { const f = g.position.x * 1.7 + g.position.z * 2.3; c.rotation.z = k * amp * (Math.sin(t * 0.8 + f) + 0.35 * Math.sin(t * 2.1 + f * 2)); c.rotation.x = k * amp * 0.7 * Math.sin(t * 0.63 + 1.3 + f); };
const info = (w: number, d: number, height: number, mount: "floor" | "surface" | "wall" = "floor") => ({ footprint: [w, d] as [number, number], height, anchors: [], mount });

/* ---------- 1 areca palm ---------- */
export function buildArecaPalm(potColor: ColorName = "sand"): Piece {
  const g = new THREE.Group(), H = 0.33;
  // soft fabric planter: rounded foot, a wide cuff folded over the rim
  put(g, turn([[0.15, 0], [0.18, 0.02], [0.206, 0.12], [0.204, H - 0.1]], 18), mat(potColor, "fabric"));
  put(g, turn([[0.202, H - 0.106], [0.219, H - 0.1], [0.221, H - 0.012], [0.21, H], [0.194, H - 0.004], [0.186, H - 0.05]], 18), mat("cream", "fabric"));
  fill(g, mat("soil"), 0.19, H - 0.05);
  const { c, inner } = crown(g, H - 0.05), heart = V(0, 0.7, 0), dark = new Bag(heart, 0.45), light = new Bag(heart, 0.45), green = mat("leaf", "satin");
  // canes, each with its own fronds: [cane, heading, elevation, length, bend, young?]
  const canes = [polar(0.2, 0.02, 0.66), polar(2.0, 0.08, 0.56), polar(-2.0, 0.09, 0.52), polar(0.1, 0.11, 0.47)];
  canes.forEach((top, i) => put(inner, stem([polar(Math.atan2(top.x, top.z), i ? 0.06 : 0.015, H - 0.05), top], 0.016, 0.011, 4, 1), green));
  const F: [number, number, number, number, number, number][] = [
    [0, 0.6, 1.52, 1.02, 0.5, 1], [0, 1.9, 1.46, 0.92, 1.05, 1], [0, -1.3, 1.48, 0.94, 1.1, 1], [0, 3.1, 1.5, 0.9, 0.6, 0],
    [1, 1.3, 1.4, 0.76, 1.7, 0], [1, 2.4, 1.44, 0.76, 0.95, 0], [2, -1.7, 1.4, 0.76, 1.7, 0], [2, -2.65, 1.46, 0.74, 0.85, 0],
    [3, 0.5, 1.28, 0.82, 1.65, 0], [3, -0.6, 1.33, 0.8, 1.65, 1],
  ];
  F.forEach(([q, yaw, el, L, arch, y], i) => frond(inner, green, y ? light : dark, canes[q]!, yaw, el, L, arch, i));
  dark.put(inner, mat("leafDark", "satin")); light.put(inner, green);
  mergeStatic(c); mergeStatic(g);
  return piece("arecaPalm", g, info(0.76, 0.76, 1.7), sway(g, c, 0.012));
}
/** One feathered frond: a bent rib with a comb of drooping leaflets. */
function frond(g: THREE.Object3D, ribMat: THREE.Material, bag: Bag, p: V3, yaw: number, el: number, L: number, arch: number, seed: number) {
  const m = grow(p, yaw, el, 1, (rnd(seed + 3) - 0.5) * 0.4), at = rib(L, { arch, pow: 1.35 }), world = (u: number) => { const q = at(u); return { p: q.p.applyMatrix4(m), t: q.t.transformDirection(m), up: q.up.transformDirection(m) }; };
  put(g, stem([0, 0.33, 0.66, 0.98].map((u) => world(u).p), 0.0085, 0.003, 3, 4), ribMat);
  const pairs = 8;
  for (let i = 0; i <= pairs; i++) {
    const v = i / pairs, u = lerp(0.3, 0.985, v), { p: q, t, up } = world(u), sd = t.clone().cross(up).negate(), l = L * 0.32 * (0.62 + 0.38 * Math.sin(PI * Math.min(1, v * 1.15 + 0.12))) * lerp(1, 0.72, v), open = lerp(0.55, 1.12, v);
    for (const k of i === pairs ? [0.3, -0.3] : [1, -1]) {
      const dir = sd.clone().multiplyScalar(k * Math.cos(open)).addScaledVector(t, Math.sin(open)).addScaledVector(up, 0.24).normalize(), w = l * 0.13;
      const wv = t.clone().addScaledVector(dir, -t.dot(dir)).normalize().multiplyScalar(w), M = q.clone().addScaledVector(dir, l * 0.42), T = q.clone().addScaledVector(dir, l); T.y -= l * 0.26;
      const A = M.clone().add(wv), B = M.clone().sub(wv), R = q, f1 = A.clone().sub(R).cross(B.clone().sub(R)).normalize(), f2 = T.clone().sub(A).cross(B.clone().sub(A)).normalize();
      if (f1.dot(up) < 0) f1.negate(); if (f2.dot(up) < 0) f2.negate();
      const nn = f1.clone().add(f2).normalize(), ok = A.clone().sub(R).cross(B.clone().sub(R)).dot(up) > 0;
      bag.add(ok ? { p: [R, A, B, A, T, B], n: [f1, nn, nn, nn, f2, nn] } : { p: [R, B, A, A, B, T], n: [f1, nn, nn, nn, nn, f2] });
    }
  }
}

/* ---------- 2 fiddle leaf fig ---------- */
const VIOLIN: Sta = [[0, 0], [0.1, 0.5], [0.33, 0.56], [0.66, 1], [0.92, 0.66], [1, 0]];
export function buildFiddleLeafFig(potColor: ColorName = "cream"): Piece {
  const g = new THREE.Group(), y0 = 0.03, H = 0.33;
  put(g, turn([[0.196, 0], [0.206, 0.012], [0.198, y0], [0.15, y0]], 24), mat("oak", "satin"));
  put(g, pot([[0.155, y0], [0.18, H - 0.045]], 0.0001, 0, 30, (j) => (j % 2 ? 0.945 : 1), 20), mat(potColor, "satin")); // pleated body, plain rim
  put(g, turn([[0.168, H - 0.047], [0.182, H - 0.044], [0.182, H], [0.178, H + 0.005], [0.166, H + 0.004], [0.163, H - 0.04]], 22), mat(potColor, "satin"));
  fill(g, mat("soil"), 0.162, H - 0.03);
  const { c, inner } = crown(g, H - 0.03), wood = mat("soil"), heart = V(0, 1.05, 0), dark = new Bag(heart, 0.25), light = new Bag(heart, 0.25);
  const S: { p: V3[]; n: number; from: number; a: number; s: number }[] = [
    { p: [V(0.01, H - 0.04, 0), V(-0.025, 0.55, 0.01), V(0.02, 0.85, 0.015), V(0.035, 1.12, 0), V(0.03, 1.36, 0)], n: 16, from: 0.48, a: 0.3, s: 1 },
    { p: [V(0.0, 0.7, 0.012), V(-0.07, 0.82, 0.04), V(-0.11, 0.98, 0.055), V(-0.115, 1.12, 0.06)], n: 8, from: 0.45, a: 3.6, s: 0.88 },
  ];
  const lf = [blade(VIOLIN, 0.29, 0.225, { arch: 1.15, fold: 0.16, wave: 0.12, waves: 1.6 }), blade(VIOLIN, 0.25, 0.18, { arch: 0.35, fold: 0.34, wave: 0.08, waves: 1.6 })];
  S.forEach((st, q) => {
    put(inner, stem(st.p, q ? 0.011 : 0.017, q ? 0.008 : 0.009, 5, 5), wood);
    const cv = new THREE.CatmullRomCurve3(st.p);
    for (let i = 0; i < st.n; i++) {
      const u = i / (st.n - 1), p = cv.getPoint(lerp(st.from, 1, u)), yaw = st.a + i * GOLD + (rnd(i + q * 30) - 0.5) * 0.3, el = lerp(0.3, 1.22, Math.pow(u, 1.7)) + Math.max(0, -Math.cos(yaw)) * 0.3, s = st.s * lerp(1.02, 0.84, u * u);
      const root = p.clone().add(V(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)).multiplyScalar(0.022));
      (u > 0.68 ? light : dark).add(lf[u > 0.75 ? 1 : 0]!, grow(root, yaw, el, s, (rnd(i * 3 + q) - 0.5) * 0.9));
    }
  });
  dark.put(inner, mat("leafDark", "satin")); light.put(inner, mat("leaf", "satin"));
  mergeStatic(c); mergeStatic(g);
  return piece("fiddleLeafFig", g, info(0.56, 0.56, 1.6), sway(g, c, 0.01));
}

/* ---------- 3 snake plant ---------- */
export function buildSnakePlant(potColor: ColorName = "blush"): Piece {
  const g = new THREE.Group(), y0 = 0.075, H = 0.285;
  put(g, pot([[0.085, y0 - 0.012], [0.12, y0], [0.162, y0 + 0.05], [0.178, y0 + 0.12], [0.176, H]], 0.018, 0.04, 22), mat(potColor));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + PI; put(g, leg(y0 + 0.02, 0.02, 0.013, Math.sin(a) * 0.022, Math.cos(a) * 0.022, 8), mat("oak", "satin"), { at: [Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1] }); }
  fill(g, mat("soil"), 0.16, H - 0.03);
  const mid = new Bag(), edge = new Bag(), sword: Sta = [[0, 0.62], [0.3, 0.92], [0.62, 1], [0.86, 0.66], [1, 0]];
  for (let i = 0; i < 13; i++) {
    const k = Math.sqrt((i + 0.3) / 13), yaw = i * GOLD + 0.5, L = lerp(0.56, 0.3, k) * (0.9 + rnd(i) * 0.22), W = 0.062 + rnd(i + 5) * 0.012, s: Shape = { arch: lerp(-0.12, 0.05, rnd(i + 2)), fold: 0.42, twist: (rnd(i + 8) - 0.5) * 1.1 };
    // the hollow side looks to the middle of the pot
    const m = grow(polar(yaw, k * 0.115, H - 0.03), yaw + PI, PI - lerp(1.5, 1.24, k), 1, (rnd(i + 4) - 0.5) * 0.7);
    mid.add(blade(sword, L, W, s, 0, 0.72), m); edge.add(blade(sword, L, W, s, 0.72, 1), m);
  }
  mid.put(g, mat("leafDark", "satin")); edge.put(g, mat("leaf", "satin"));
  mergeStatic(g);
  return piece("snakePlant", g, info(0.4, 0.4, 0.8));
}

/* ---------- 4 bird of paradise ---------- */
const PADDLE: Sta = [[0, 0.12], [0.1, 0.72], [0.34, 1], [0.7, 0.82], [0.9, 0.4], [1, 0]];
/** The same with a wind slit in the edge. */
const PADDLE_SLIT: Sta = [[0, 0.12], [0.1, 0.72], [0.36, 1], [0.44, 0.97], [0.47, 0.42], [0.5, 0.94], [0.7, 0.8], [0.9, 0.4], [1, 0]];
export function buildBirdOfParadise(potColor: ColorName = "porcelain"): Piece {
  const g = new THREE.Group(), H = 0.32;
  put(g, turn([[0.13, 0], [0.13, 0.03]], 20), mat("soil")); // shadow gap
  put(g, pot([[0.14, 0.026], [0.168, 0.036], [0.184, 0.066], [0.184, H - 0.004]], 0.022, 0.045, 24), mat(potColor, "satin"));
  fill(g, mat("soil"), 0.164, H - 0.035);
  const { c, inner } = crown(g, H - 0.035), heart = V(0, 0.8, 0), dark = new Bag(heart, 0.2), light = new Bag(heart, 0.2), green = mat("leaf", "satin");
  const lf = [blade(PADDLE, 0.44, 0.215, { arch: 0.75, fold: 0.3, pow: 1.3 }), blade(PADDLE_SLIT, 0.44, 0.225, { arch: 0.8, fold: 0.26, pow: 1.3 }), blade(PADDLE, 0.4, 0.13, { arch: 0.15, fold: 0.75 })];
  // [heading, reach of the stalk, height of the stalk, blade, size, blade elevation]
  const L: [number, number, number, number, number, number][] = [
    [0.75, 0.2, 0.64, 1, 0.95, 0.6], [1.7, 0.18, 0.76, 0, 1, 0.8], [2.75, 0.1, 0.84, 0, 0.95, 1.18], [-2.55, 0.1, 0.92, 1, 1, 1.2], [-1.6, 0.19, 0.72, 1, 1, 0.7], [-0.3, 0.19, 0.6, 0, 0.9, 0.62],
    [1.15, 0.11, 0.98, 0, 1.06, 1.05], [-2.1, 0.07, 1.06, 1, 1.06, 1.25], [0.2, 0.02, 1.07, 2, 1.02, 1.45],
  ];
  L.forEach(([a, r, y, b, s, el], i) => {
    const top = polar(a, r, y), foot = polar(a, 0.035, H - 0.05);
    put(inner, stem([foot, polar(a, r * 0.4, lerp(H, y, 0.5)), top], 0.013, 0.0065, 4, 3), green);
    (i > 5 ? light : dark).add(lf[b]!, grow(top, a, el, s, (rnd(i) - 0.5) * 0.5));
  });
  // the flower: a level beak, seen from its side, with a fan of apricot sepals standing on it
  const a = -1.25, top = V(-0.03, 1.13, 0.25), fwd = polar(a, 1, 0), petal = new Bag();
  put(inner, stem([polar(0.1, 0.05, H - 0.05), V(0.01, 0.7, 0.15), top], 0.01, 0.0095, 4, 4), green);
  put(inner, stem([[-0.015, -0.014], [0.05, 0.016], [0.13, 0.03], [0.23, 0.034]].map(([d, y]) => top.clone().addScaledVector(fwd, d!).add(V(0, y!, 0))), 0.021, 0.001, 5, 3), mat("leafDark", "satin"));
  const sep = blade([[0, 0.3], [0.4, 1], [1, 0]], 0.21, 0.074, { arch: -0.2, fold: 0.4 });
  [[0.015, 1.62, 0.1], [0.04, 1.27, -0.12], [0.065, 0.95, 0.12], [0.09, 0.66, -0.05]].forEach(([d, e, y], i) => petal.add(sep, grow(top.clone().addScaledVector(fwd, d!).add(V(0, 0.018, 0)), a + y!, e!, 1 - i * 0.08, i % 2 ? 1.2 : -1.2)));
  petal.put(inner, mat("apricot", "satin")); dark.put(inner, mat("leafDark", "satin")); light.put(inner, green);
  mergeStatic(c); mergeStatic(g);
  return piece("birdOfParadise", g, info(0.66, 0.66, 1.5), sway(g, c, 0.011));
}

/* ---------- 5 olive tree ---------- */
export function buildOlive(potColor: ColorName = "terracotta"): Piece {
  const g = new THREE.Group(), H = 0.29;
  // round-bellied clay pot with a thick lip
  put(g, pot([[0.106, 0], [0.162, 0.09], [0.168, 0.158], [0.138, 0.24], [0.156, 0.262], [0.158, H - 0.008]], 0.026, 0.035, 20), mat(potColor));
  fill(g, mat("soil"), 0.134, H - 0.03);
  const { c, inner } = crown(g, H - 0.03), bark = mat("soil"), heart = V(0, 0.92, 0), a1 = new Bag(heart, 0.5), a2 = new Bag(heart, 0.5);
  const leaf: Raw = (() => { const A = V(-0.02, 0.003, 0.042), B = V(0.02, 0.003, 0.042), T = V(0, -0.008, 0.1), n = V(0, 1, 0), m = V(0, 0.98, 0.17).normalize(); return { p: [V(0, 0, 0), A, B, A, T, B].map((v) => v), n: [n, n, n, n, m, n] }; })();
  const trunk = [V(0.015, H - 0.04, 0), V(-0.02, 0.4, 0.01), V(0.012, 0.52, 0.0), V(0.0, 0.66, -0.005)];
  put(inner, stem(trunk, 0.024, 0.014, 6, 5), bark);
  let n = 0;
  const twig = (pts: V3[], r: number, from: number, pairs: number, size: number) => {
    put(inner, stem(pts, r, 0.0025, 3, 2), bark); const cv = new THREE.CatmullRomCurve3(pts);
    for (let i = 0; i <= pairs; i++) {
      const u = lerp(from, 1, i / pairs), p = cv.getPoint(u), t = cv.getTangent(u), s0 = t.clone().cross(UP).normalize().applyAxisAngle(t, i * 1.35 + n);
      for (const k of i === pairs ? [0] : [1, -1]) {
        const dir = s0.clone().multiplyScalar(k * 0.85).addScaledVector(t, 0.62).add(V(0, 0.12, 0)), m = aim(p, dir, V((rnd(n + 9) - 0.5) * 1.3, 1, (rnd(n + 17) - 0.5) * 1.3 + 0.25), size * (0.85 + rnd(n) * 0.35));
        (rnd(n + 40) > 0.36 ? a1 : a2).add(leaf, m); n++;
      }
    }
  };
  // [heading, start on the trunk, reach, height]
  const B: [number, number, number, number][] = [[0.3, 0.7, 0.25, 0.86], [1.5, 0.82, 0.28, 0.98], [2.65, 0.75, 0.22, 0.94], [-2.5, 0.9, 0.2, 1.12], [-1.45, 0.72, 0.28, 0.92], [-0.55, 0.92, 0.19, 1.14], [0.9, 1, 0.09, 1.27]];
  const tc = new THREE.CatmullRomCurve3(trunk);
  B.forEach(([a, u, r, y], i) => {
    const s = tc.getPoint(u), e = polar(a, r, y), mid = s.clone().lerp(e, 0.5).add(V(0, 0.045, 0));
    twig([s, mid, e], 0.0085, 0.5, 4, 1);
    for (const k of [-1, 1]) { const q = s.clone().lerp(e, 0.45).add(V(0, 0.042, 0)), f = polar(a + k * lerp(0.55, 0.8, rnd(i + k)), r * lerp(0.78, 0.98, rnd(i * 2 + k + 7)), lerp(y, 0.97, 0.3) + k * 0.075); twig([q, q.clone().lerp(f, 0.5).add(V(0, 0.022, 0)), f], 0.005, 0.25, 4, 1); }
  });
  a1.put(inner, mat("sage")); a2.put(inner, mat("pine"));
  mergeStatic(c); mergeStatic(g);
  return piece("oliveTree", g, info(0.56, 0.56, 1.35), sway(g, c, 0.014));
}

/* ---------- 6 hanging pothos ---------- */
const HEART: Sta = [[0, 0], [0.13, 0.94], [0.52, 0.82], [1, 0]];
export function buildPothosHanging(potColor: ColorName = "cream"): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), cord = mat("linen", "fabric"), Z = 0.23;
  put(g, slab(rrect(0.055, 0.15, 0.027), 0.02, 0.006, 3, 1), oak, { at: [0, 0, 0.01] });
  put(g, stem([V(0, 0.04, 0.015), V(0, 0.052, Z + 0.035)], 0.0115, 0.0095, 7, 1), oak);
  put(g, turn([[0, -0.015], [0.0135, -0.007], [0.0135, 0.007], [0, 0.015]], 8), oak, { at: [0, 0.0525, Z + 0.042] });
  put(g, stem([V(0, -0.05, 0.015), V(0, 0.042, Z * 0.52)], 0.008, 0.008, 6, 1), oak);
  const { c, inner } = crown(g, 0.05); c.position.z = Z;
  const R = 0.108, y1 = -0.2, y0 = -0.335; // rim and foot of the pot
  put(inner, stem([V(0, 0.066, 0), V(0, -0.02, 0)], 0.0045, 0.0045, 4, 1), cord);
  put(inner, turn([[0.006, -0.05], [0.015, -0.04], [0.015, -0.022], [0.006, -0.012]], 8), oak);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + PI; put(inner, stem([polar(a, 0.006, -0.04), polar(a, R + 0.004, y1), polar(a, R + 0.004, y1 - 0.04), polar(a, 0.055, y0 - 0.002), polar(a, 0.004, y0 - 0.02)].map((v) => v), 0.0035, 0.0035, 3, 5), cord); }
  put(inner, turn([[0.012, y0 - 0.075], [0.008, y0 - 0.04], [0.011, y0 - 0.028], [0.004, y0 - 0.012]], 7), cord);
  put(inner, turn([[0, y0 - 0.002], [0.052, y0], [0.09, y0 + 0.03], [R, y0 + 0.08], [R, y1], [R - 0.006, y1 + 0.004], [R - 0.012, y1 - 0.02]], 18), mat(potColor, "satin"));
  const heart = V(0, -0.24, 0), dark = new Bag(heart, 0.35), light = new Bag(heart, 0.35), vine = mat("leaf", "satin"), lf = blade(HEART, 0.088, 0.082, { arch: 0.6, fold: 0.26 });
  // [heading, lowest point, sideways drift]
  const vines: P3[] = [[0.3, -0.73, 0.35], [1.45, -0.6, 0.3], [-0.8, -0.62, -0.3], [-1.85, -0.71, 0.3], [2.9, -0.5, 0.2]];
  let n = 0;
  vines.forEach(([a, low, dr], q) => {
    const P = (r: number, y: number, d: number) => polar(a + dr * d, r, y), pts = [P(0.045, y1 - 0.01, 0), P(0.095, y1 + 0.03, 0.08), P(0.134, y1 - 0.02, 0.2), P(0.13, lerp(y1, low, 0.5), 0.65), P(0.14, low, 1)];
    put(inner, stem(pts, 0.0038, 0.0028, 3, 6), vine); const cv = new THREE.CatmullRomCurve3(pts), cnt = Math.round((y1 - low) * 14) + 1;
    for (let i = 0; i < cnt; i++, n++) { const u = lerp(0.28, 1, i / (cnt - 1)), s = i % 2 ? 1 : -1, end = i === cnt - 1; ((n * 7) % 5 < 2 || end ? light : dark).add(lf, grow(cv.getPoint(u), a + dr * u + (end ? 0 : s * lerp(0.85, 0.6, u)), lerp(0.1, -0.95, Math.min(1, u * 1.3)) - rnd(n) * 0.15, lerp(1.12, 0.78, u), s * -0.25)); }
    void q;
  });
  for (let i = 0; i < 9; i++) { const a = i * GOLD + 0.4, k = Math.sqrt((i + 0.4) / 9); (i % 3 ? dark : light).add(lf, grow(polar(a, 0.055 * k, y1 + 0.03 - k * 0.012), a, lerp(1.05, 0.25, k), lerp(0.95, 1.2, k), 0.15)); }
  dark.put(inner, mat("leafDark", "satin")); light.put(inner, vine);
  mergeStatic(c); mergeStatic(g);
  return piece("pothosHanging", g, info(0, 0, 0.88, "wall"), (k, t) => { c.rotation.z = k * 0.02 * Math.sin(t * 0.9 + g.position.x * 2); c.rotation.x = k * 0.012 * Math.sin(t * 0.7 + 1); });
}

/* ---------- small plants, usable inside other pieces ---------- */
/** Echeveria rosette, radius r, sitting at height y. */
function rosette(bag: Bag, at: V3, r: number, n = 15) {
  const lf = blade([[0, 0.5], [0.62, 1], [1, 0]], r, r * 0.66, { arch: -0.75, fold: 0.3 });
  for (let i = 0; i < n; i++) { const u = i / (n - 1), a = i * GOLD; bag.add(lf, grow(at.clone().add(polar(a, r * 0.06, u * r * 0.16)), a, lerp(0.12, 1.3, Math.pow(u, 1.2)), lerp(1, 0.52, u))); }
}
const ICO = new THREE.IcosahedronGeometry(1, 0).attributes.position!;
/** Pearl: a small icosahedron shaded like a ball; faces turned away from `out` are left away (lower `cut` keeps more). */
function bead(bag: Bag, c: V3, r: number, out: V3, cut = -1.35) {
  const raw: Raw = { p: [], n: [] };
  for (let i = 0; i < 60; i += 3) {
    const t = [0, 1, 2].map((j) => V(ICO.getX(i + j), ICO.getY(i + j), ICO.getZ(i + j))); if (t[0]!.clone().add(t[1]!).add(t[2]!).dot(out) < cut) continue;
    for (const p of t) { raw.p.push(p.clone().multiplyScalar(r).add(c)); raw.n.push(p); }
  }
  bag.add(raw, undefined, null);
}
/** String of pearls in a footed cup; the strands stop above the ground, or hang `over` below it at the front. */
function pearls(g: THREE.Object3D, cup: THREE.Material, green: THREE.Material, o: { over?: number; strands?: number } = {}) {
  const H = 0.165, R = 0.066, bag = new Bag(), n = o.strands ?? 8;
  put(g, turn([[0.046, 0], [0.042, 0.009], [0.016, 0.022], [0.017, 0.046], [0.056, 0.086], [R, H], [R - 0.01, H - 0.006]], 13), cup);
  put(g, turn([[R - 0.008, H - 0.008], [0, H + 0.012]], 8), green);
  for (let i = 0; i < 12; i++) { const a = i * GOLD + 0.3, k = Math.sqrt((i + 0.3) / 12); bead(bag, polar(a, k * 0.053, H + 0.02 - k * k * 0.012), 0.0152, UP, -0.1); }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.2 + (rnd(i) - 0.5) * 0.3, front = Math.cos(a) > 0.3 && !!o.over, low = front ? -o.over! * lerp(0.55, 1, rnd(i + 3)) : lerp(0.016, 0.085, rnd(i * 2 + 5)), out = R + 0.013;
    const pts = [polar(a, R - 0.016, H + 0.006), polar(a, R + 0.004, H + 0.008), polar(a, out, H - 0.016), polar(a, out + 0.003, lerp(H, low, 0.6)), polar(a, out, low)];
    put(g, stem(pts, 0.0018, 0.0018, 3, 2), green, { shadow: false });
    const cnt = Math.max(3, Math.round((H - low) / 0.027)), cv = new THREE.CatmullRomCurve3(pts);
    for (let j = 0; j < cnt; j++) { const p = cv.getPoint(lerp(0.2, 1, j / (cnt - 1))), s = (j + i) % 2 ? 1 : -1; p.x += Math.cos(a) * s * 0.0045; p.z -= Math.sin(a) * s * 0.0045; bead(bag, p, lerp(0.0142, 0.0105, j / cnt), V(Math.sin(a) * 0.6, 0.8, Math.cos(a) * 0.6)); }
  }
  bag.put(g, green);
}
/** Moth orchid: strap leaves, one arched spray with five flowers and two buds. */
function orchid(g: THREE.Object3D, m: { pot: THREE.Material; leaf: THREE.Material; petal: THREE.Material; lip: THREE.Material }) {
  const H = 0.115;
  put(g, pot([[0.04, 0], [0.046, 0.008], [0.062, H]], 0.009, 0.02, 16), m.pot);
  fill(g, m.leaf, 0.055, H - 0.014, 0.014, 9);
  const lv = new Bag(), strap = blade([[0, 0.5], [0.35, 0.95], [0.75, 1], [0.95, 0.5], [1, 0]], 0.17, 0.06, { arch: 1.15, fold: 0.3 });
  [[1.2, 0.62, 1], [-1.75, 0.55, 1.02], [2.6, 0.9, 0.72], [-0.3, 0.72, 0.8], [0.4, 1.2, 0.5]].forEach(([a, e, s], i) => lv.add(strap, grow(polar(a!, 0.012, H - 0.004 + i * 0.002), a!, e!, s!)));
  // the spray rises at the left and bows to the right and front
  const path = [V(-0.01, H - 0.01, -0.005), V(-0.045, 0.24, -0.012), V(-0.03, 0.385, 0), V(0.045, 0.46, 0.018), V(0.13, 0.445, 0.035), V(0.185, 0.385, 0.045)], cv = new THREE.CatmullRomCurve3(path);
  put(g, stem(path, 0.0045, 0.0022, 3, 9), m.leaf);
  const pt = new Bag(V(0, -0.6, -0.5), 0.45), lp = new Bag();
  const round = blade([[0, 0.1], [0.42, 1], [0.84, 0.78], [1, 0]], 0.044, 0.054, { arch: -0.2, fold: 0.12 }), sepal = blade([[0, 0.35], [0.55, 1], [1, 0]], 0.04, 0.03, { arch: -0.15, fold: 0.15 }), lip = blade([[0, 0.5], [0.6, 1], [1, 0]], 0.025, 0.021, { arch: 0.9, fold: 0.6 });
  [0.37, 0.52, 0.66, 0.79, 0.9].forEach((u, i) => {
    const s = i % 2 ? 1 : -1, face = V(0.28 + s * 0.4, 0.12 - i * 0.04, 1).normalize(), c = cv.getPoint(u).add(V(s * 0.006, -0.022 + s * 0.016, 0.022)), size = lerp(1.06, 0.9, i / 4);
    const up = UP.clone().addScaledVector(face, -UP.dot(face)).normalize(), r = up.clone().cross(face), d = (t: number) => up.clone().multiplyScalar(Math.cos(t)).addScaledVector(r, Math.sin(t));
    put(g, stem([cv.getPoint(u - 0.015), c], 0.0018, 0.0018, 3, 1), m.leaf, { shadow: false });
    for (const t of [0, 2.2, -2.2]) pt.add(sepal, aim(c.clone().addScaledVector(face, -0.002), d(t), face, size)); for (const t of [1.32, -1.32]) pt.add(round, aim(c.clone().addScaledVector(face, 0.002), d(t), face, size));
    lp.add(lip, aim(c.clone().addScaledVector(face, 0.005), d(PI).addScaledVector(face, 0.75), face, size), null);
  });
  for (const [u, s] of [[0.95, 0.011], [1, 0.008]] as P2[]) { const p = cv.getPoint(u); p.y -= 0.008; put(g, turn([[0, -s * 1.3], [s * 0.85, -s * 0.3], [s * 0.7, s * 0.6], [0, s * 1.3]], 6), m.leaf, { at: [p.x, p.y, p.z] }); }
  lv.put(g, m.leaf); pt.put(g, m.petal); lp.put(g, m.lip);
}

/* ---------- 7 succulent trio ---------- */
/** Long tray with half-round ends (straight part 2 * hx): rings = [radius, y], closed on top. */
function tray(hx: number, rings: P2[], k: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], n = 2 * k;
  for (const [r, y] of rings) for (let j = 0; j < n; j++) { const e = j < k ? 1 : -1, a = ((j % k) / (k - 1)) * PI + (j < k ? 0 : PI); pos.push(e * hx + Math.sin(a) * r, y, Math.cos(a) * r); }
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < n; j++) { const A = (i - 1) * n + j, B = (i - 1) * n + ((j + 1) % n); idx.push(A, B, A + n, B, B + n, A + n); }
  const c = pos.length / 3, l = (rings.length - 1) * n; pos.push(0, rings[rings.length - 1]![1], 0); for (let j = 0; j < n; j++) idx.push(c, l + j, l + ((j + 1) % n));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx);
  return smooth(g, 50);
}
/** One pot for each of the three who live here: mouse ears, a cactus with a hair bun, cat ears. */
export function buildSucculentTrio(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), sage = mat("sage"), blush = mat("blush"), denim = mat("denim"), ginger = mat("apricot");
  put(g, tray(0.125, [[0.069, 0], [0.075, 0.008], [0.072, 0.0145]], 9), oak);
  const spot = (x: number, z: number, m: THREE.Material, r: number, h: number) => { const o = new THREE.Group(); o.position.set(x, 0.0145, z); g.add(o); put(o, pot([[r * 0.72, 0], [r, h * 0.48], [r * 0.97, h]], 0.007, 0.012, 12), m); fill(o, oak, r * 0.88, h - 0.007, 0.004, 8); return o; };
  const a = spot(-0.125, 0.004, blush, 0.05, 0.066), b = spot(0, -0.012, denim, 0.054, 0.08), c = spot(0.127, 0.006, ginger, 0.05, 0.066);
  for (const s of [-1, 1]) {
    put(a, turn([[0, -0.007], [0.022, -0.003], [0.02, 0.005], [0, 0.0035]], 10), blush, { at: [s * 0.042, 0.082, 0.004], rot: [PI / 2, 0, -s * 0.1] });
    put(c, turn([[0.0245, 0], [0.0125, 0.026], [0, 0.043]], 5), ginger, { at: [s * 0.032, 0.0625, 0.006], rot: [0, 0, -s * 0.16], scale: [1, 1, 0.55] });
  }
  const bag = new Bag(); rosette(bag, V(0, 0.06, 0), 0.047, 14); bag.put(a, sage);
  // ribbed ball cactus with a bun and a blossom
  const ribs = (j: number) => (j % 2 ? 0.87 : 1), ball = (r: number): P2[] => [[r * 0.72, -r * 0.7], [r, -r * 0.02], [r * 0.74, r * 0.66], [0, r * 0.95]];
  put(b, turn(ball(0.046), 18, ribs, 48), sage, { at: [0, 0.108, 0] }); put(b, turn(ball(0.021), 12, ribs, 48), sage, { at: [0.002, 0.16, 0] });
  const fl = new Bag(); for (let i = 0; i < 5; i++) fl.add(blade([[0, 0.4], [0.6, 1], [1, 0]], 0.018, 0.015, { arch: -0.4 }), aim(V(0.025, 0.142, 0.027), V(Math.cos(i * TAU / 5), Math.sin(i * TAU / 5), 0).applyAxisAngle(V(1, 0, 0), -0.7).applyAxisAngle(UP, 0.7), V(0.5, 0.7, 0.5)), null); fl.put(b, blush);
  // little aloe: three-sided spikes
  for (let i = 0; i < 8; i++) { const u = i / 7, q = i * GOLD, L = lerp(0.058, 0.084, u), e = lerp(0.72, 1.5, u), d = V(Math.sin(q) * Math.cos(e), Math.sin(e), Math.cos(q) * Math.cos(e)), p = polar(q, 0.012 * (1 - u), 0.06); put(c, stem([p, p.clone().addScaledVector(d, L * 0.5).add(V(0, -0.002, 0)), p.clone().addScaledVector(d, L).add(V(0, 0.007, 0))], 0.012, 0.0006, 3, 2), sage); }
  mergeStatic(g);
  return piece("succulentTrio", g, info(0.4, 0.15, 0.2, "surface"));
}

/* ---------- 8 string of pearls ---------- */
/** `over` > 0: the front strands hang that far below the shelf; put the origin 0.07 behind the shelf's front edge then. */
export function buildStringOfPearls(potColor: ColorName = "porcelain", over = 0): Piece {
  const g = new THREE.Group(); pearls(g, mat(potColor, "satin"), mat("leaf", "satin"), { over }); mergeStatic(g);
  return piece("stringOfPearls", g, info(0.17, 0.17, 0.21, "surface"));
}

/* ---------- 9 orchid ---------- */
export function buildOrchid(potColor: ColorName = "sage", petals: "porcelain" | "lilac" | "blush" = "porcelain"): Piece {
  const g = new THREE.Group();
  orchid(g, { pot: mat(potColor, "satin"), leaf: mat("leafDark", "satin"), petal: mat(petals), lip: mat(petals === "lilac" ? "porcelain" : "rose") }); mergeStatic(g);
  return piece("orchid", g, info(0.24, 0.2, 0.5, "surface"));
}

/* ---------- 10 peace lily ---------- */
const LANCE: Sta = [[0, 0.1], [0.16, 0.74], [0.42, 1], [0.76, 0.6], [1, 0]];
export function buildPeaceLily(potColor: ColorName = "denim"): Piece {
  const g = new THREE.Group(), H = 0.17, dark = new Bag(V(0, 0.2, 0), 0.25), white = new Bag(V(0, -0.6, -0.2), 0.45), green = mat("leaf", "satin");
  put(g, pot([[0.076, 0], [0.112, 0.066], [0.121, 0.12], [0.118, H]], 0.014, 0.03, 20), mat(potColor, "satin"));
  fill(g, mat("soil"), 0.106, H - 0.02);
  const lf = blade(LANCE, 0.24, 0.092, { arch: 1.0, fold: 0.3, wave: 0.12, waves: 1.5 });
  for (let i = 0; i < 18; i++) {
    const k = Math.sqrt((i + 0.5) / 18), a = i * GOLD, e = lerp(1.45, 0.85, k) + 0.42 * k * Math.max(0, -Math.cos(a)), l = lerp(0.2, 0.12, k), foot = polar(a, 0.03 * k + 0.01, H - 0.02), top = foot.clone().add(V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(l));
    put(g, stem([foot, top], 0.005, 0.003, 3, 1), green, { shadow: false });
    dark.add(lf, grow(top, a, e - 0.22, lerp(0.9, 1.02, rnd(i)), (rnd(i + 3) - 0.5) * 0.5));
  }
  const sp = blade([[0, 0.3], [0.25, 0.9], [0.5, 1], [0.8, 0.5], [1, 0]], 0.13, 0.092, { arch: -0.35, fold: 0.42, pow: 1.5 });
  ([[0.35, 0.09, 0.51, 1.05], [1.9, 0.09, 0.45, 0.9], [-1.0, 0.1, 0.47, 0.95], [-2.6, 0.05, 0.53, 0.9]] as [number, number, number, number][]).forEach(([a, r, y, s]) => {
    const top = polar(a, r, y), f = polar(a, 1, 0), face = polar(a * 0.55, 1, 0.45);
    put(g, stem([polar(a, 0.02, H - 0.02), polar(a, r * 0.45, lerp(H, y, 0.55)), top], 0.0045, 0.0032, 3, 3), green, { shadow: false });
    white.add(sp, aim(top, V(f.x * 0.35, 1, f.z * 0.35), face, s));
    const q = top.clone().addScaledVector(face, 0.016); put(g, stem([top.clone().add(V(0, 0.006, 0)), q.clone().add(V(0, 0.022, 0)), q.clone().add(V(0, 0.07, 0).addScaledVector(face, 0.012))], 0.0068, 0.005, 5, 2), green);
  });
  dark.put(g, mat("leafDark", "gloss")); white.put(g, mat("porcelain"));
  mergeStatic(g);
  return piece("peaceLily", g, info(0.46, 0.46, 0.65));
}

/* ---------- plant stand ---------- */
export function buildPlantStand(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), white = mat("porcelain", "satin"), sage = mat("sage"), dark = mat("leafDark", "satin"), blush = mat("blush");
  const T = 0.024, R = 0.155, off = 0.128, z0 = 0.03, shelves: [number, number][] = [[PI, 0.86], [PI / 3, 0.57], [-PI / 3, 0.29]]; // [heading, height]
  const C0 = V(0, 0, z0);
  put(g, stem([C0.clone().setY(0.1), C0.clone().setY(0.86 - T * 0.5)], 0.02, 0.017, 8, 1), oak);
  // three splayed feet growing out of the post
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; put(g, stem([polar(a, 0.004, 0.2).add(C0), polar(a, 0.05, 0.115).add(C0), polar(a, 0.13, 0.05).add(C0), polar(a, 0.215, 0.009).add(C0)], 0.018, 0.0105, 6, 4), oak); }
  const at: V3[] = shelves.map(([a, y]) => {
    const p = polar(a, off, y).add(C0);
    put(g, turn([[0, -T], [R - 0.01, -T], [R, -T * 0.45], [R - 0.004, 0.003], [R - 0.014, -0.004], [0, -0.004]], 22), oak, { at: [p.x, p.y, p.z] });
    put(g, stem([polar(a, 0.01, y - 0.12).add(C0), polar(a, 0.045, y - 0.05).add(C0), polar(a, 0.12, y - T).add(C0)], 0.011, 0.008, 5, 2), oak);
    return p;
  });
  const spot = (i: number, dx = 0, dz = 0, ry = 0, s = 1) => { const o = new THREE.Group(); o.position.copy(at[i]!).add(V(dx, -0.004, dz)); o.rotation.y = ry; o.scale.setScalar(s); g.add(o); return o; };
  orchid(spot(0, -0.02, 0, 0, 1), { pot: blush, leaf: dark, petal: white, lip: blush });
  pearls(spot(1, 0.03, 0.03, PI / 3, 1.1), white, sage, { strands: 6 });
  const low = spot(2, 0, 0, 0, 1); put(low, pot([[0.054, 0], [0.078, 0.046], [0.074, 0.085]], 0.009, 0.015, 16), blush);
  const bag = new Bag(); rosette(bag, V(0, 0.08, 0), 0.1, 15); bag.put(low, sage);
  mergeStatic(g);
  return piece("plantStand", g, info(0.56, 0.52, 1.34));
}
