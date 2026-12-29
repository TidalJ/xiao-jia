/* Small helpers every supermarket file shares. three.js only; colours and materials come from the shared kit. */
import * as THREE from "three";
import { C, mat, mergeStatic, put, rbox, cyl, sph, type ColorName, type Finish } from "../shared/kit";

export type V3 = [number, number, number];
/** A single product: origin at the centre of its underside, front towards +Z, so it can be set on any surface. */
export type Good = () => THREE.Group;

/** buildPlace() switches this on while it makes the pieces: they then skip their own merging, since the whole shop is merged once. */
export const lazy = { on: false };
/** mergeStatic for the pieces of the shop. */
export const fold = <T extends THREE.Group>(g: T): T => (lazy.on ? g : (mergeStatic(g) as T));
/** Runs a maker that works in slices to its end. */
export function run<T>(g: Generator<unknown, T>): T { let r = g.next(); while (!r.done) r = g.next(); return r.value; }

const cache = new Map<string, THREE.BufferGeometry>();
const memo = <T extends THREE.BufferGeometry>(k: string, f: () => T): T => {
  let g = cache.get(k) as T | undefined;
  if (!g) cache.set(k, (g = f()));
  return g;
};

/** Seeded random, so the shop looks the same every time. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Straight rod between two points. */
export function rod(parent: THREE.Object3D, a: V3, b: V3, r: number, m: THREE.Material, seg = 8, shadow = true) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
  const mesh = put(parent, cyl(r, r, +len.toFixed(4), seg), m, { shadow });
  mesh.position.copy(A).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return mesh;
}

/** Bent tube through points with rounded corners (bend = corner radius). Good for cart frames, rails, handles. */
export function tube(parent: THREE.Object3D, pts: V3[], r: number, m: THREE.Material, bend = 0.06, closed = false, rs = 8) {
  const P = pts.map((p) => new THREE.Vector3(...p)), path = new THREE.CurvePath<THREE.Vector3>(), n = P.length;
  const at = (i: number) => P[(i + n) % n]!;
  const cut = (i: number, to: number) => {
    const c = at(i), v = at(to).clone().sub(c), l = v.length();
    return c.clone().addScaledVector(v.normalize(), Math.min(bend, l * 0.48));
  };
  let segs = 0;
  if (closed) {
    for (let i = 0; i < n; i++) {
      path.add(new THREE.QuadraticBezierCurve3(cut(i, i - 1), at(i).clone(), cut(i, i + 1)));
      path.add(new THREE.LineCurve3(cut(i, i + 1), cut(i + 1, i))); segs += 5;
    }
  } else {
    let from = at(0).clone();
    for (let i = 1; i < n - 1; i++) {
      const a = cut(i, i - 1), b = cut(i, i + 1);
      path.add(new THREE.LineCurve3(from, a)); path.add(new THREE.QuadraticBezierCurve3(a, at(i).clone(), b)); from = b; segs += 6;
    }
    path.add(new THREE.LineCurve3(from, at(n - 1).clone())); segs += 2;
  }
  return put(parent, new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, Math.max(8, segs * 3), r, rs, closed), m);
}

/** Slab with a rounded outline seen from above (corner = plan radius) and soft top and bottom edges. Centred in x/z, bottom at y = 0. */
export const slab = (w: number, h: number, d: number, corner = 0.12, edge = 0.02, cs = 5) =>
  memo(`slab${[w, h, d, corner, edge, cs]}`, () => {
    const e = Math.min(edge, h / 2.01), W = w / 2 - e, D = d / 2 - e, r = Math.max(0.001, Math.min(corner - e, W, D));
    const s = new THREE.Shape();
    s.moveTo(-W + r, -D); s.lineTo(W - r, -D); s.absarc(W - r, -D + r, r, -Math.PI / 2, 0, false);
    s.lineTo(W, D - r); s.absarc(W - r, D - r, r, 0, Math.PI / 2, false);
    s.lineTo(-W + r, D); s.absarc(-W + r, D - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(-W, -D + r); s.absarc(-W + r, -D + r, r, Math.PI, Math.PI * 1.5, false);
    const g = new THREE.ExtrudeGeometry(s, { depth: h - e * 2, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 2, curveSegments: cs });
    g.translate(0, 0, e); g.rotateX(-Math.PI / 2);
    return g;
  });

/** Side profile pushed out along x: profile = [z, y] points, centred on x. For curved glass, tilted cases, scoops. */
export const profile = (pts: [number, number][], w: number, edge = 0.012) =>
  memo(`prof${pts}|${w}|${edge}`, () => {
    const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: w - edge * 2, bevelEnabled: edge > 0, bevelThickness: edge, bevelSize: edge, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -(w - edge * 2) / 2); g.rotateY(-Math.PI / 2); g.scale(1, 1, 1);
    return g;
  });

/** Curved sheet through a side profile (open line, no thickness), for bent glass. pts = [z, y]. */
export const sheet = (pts: [number, number][], w: number, steps = 14) =>
  memo(`sheet${pts}|${w}|${steps}`, () => {
    const c = new THREE.CatmullRomCurve3(pts.map(([z, y]) => new THREE.Vector3(0, y, z)));
    const g = new THREE.PlaneGeometry(w, 1, 1, steps), p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) { const v = c.getPoint(Math.min(1, Math.max(0, p.getY(i) + 0.5))); p.setXYZ(i, p.getX(i), v.y, v.z); }
    g.computeVertexNormals();
    return g;
  });

/** Leaf blade: flat teardrop, bent downwards, root at the origin, growing along +Z. */
export const leaf = (len: number, wid: number, droop = 0.3) =>
  memo(`leaf${[len, wid, droop]}`, () => {
    const g = new THREE.SphereGeometry(0.5, 8, 6); g.scale(wid, wid * 0.16, len); g.translate(0, 0, len / 2);
    const p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) { const k = p.getZ(i) / len; p.setX(i, p.getX(i) * (1.25 - k * 0.7)); p.setY(i, p.getY(i) - droop * len * k * k); }
    g.computeVertexNormals();
    return g;
  });

/** Put a product somewhere, turned and scaled. */
export function set(parent: THREE.Object3D, g: Good, at: V3, turn = 0, scale = 1, tilt = 0) {
  const o = g(); o.position.set(...at); o.rotation.set(tilt, turn, 0); o.scale.setScalar(scale); parent.add(o);
  return o;
}

/** Shelf-edge price card: cream card in a coloured holder, front towards +Z. Origin at its back centre. */
export function priceTag(parent: THREE.Object3D, at: V3, color: ColorName = "terracotta", tilt = -0.25) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.x = tilt; parent.add(g);
  put(g, rbox(0.2, 0.1, 0.014, 0.007, 1), mat("porcelain"), { at: [0, 0, 0.007], shadow: false });
  put(g, rbox(0.055, 0.1, 0.018, 0.007, 1), mat(color), { at: [-0.0725, 0, 0.008], shadow: false });
  put(g, rbox(0.075, 0.018, 0.006, 0.003, 1), mat("charcoal"), { at: [0.03, 0.014, 0.0145], shadow: false });
  put(g, rbox(0.045, 0.01, 0.006, 0.003, 1), mat("stone"), { at: [0.015, -0.02, 0.0145], shadow: false });
  return g;
}

/** Round shop sign with a raised 3D picture on it (no lettering). Disc centre at the origin, front towards +Z. */
export function roundSign(color: ColorName, icon: Good, r = 0.34, iconScale = 1, finish: Finish = "satin") {
  const g = new THREE.Group();
  put(g, cyl(r, r, 0.06, 36), mat("cream", "satin"), { rot: [Math.PI / 2, 0, 0] });
  put(g, cyl(r * 0.86, r * 0.86, 0.075, 36), mat(color, finish), { rot: [Math.PI / 2, 0, 0], at: [0, 0, 0.004] });
  const i = icon(); i.scale.multiplyScalar(iconScale); i.position.z += 0.05; g.add(i);
  return g;
}

/** Ball used by many foods. */
export const ball = (p: THREE.Object3D, at: V3, r: number, c: ColorName, s: V3 = [1, 1, 1], f: Finish = "satin", w = 14, h = 10) =>
  put(p, sph(r, w, h), mat(c, f), { at, scale: s });
export { C, mat, put, rbox, cyl, sph };
