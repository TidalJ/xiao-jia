/* Soft shapes shared by the living-room and kitchen pieces: puffy cushions, piping, bent tubes, tapered legs. */
import * as THREE from "three";
import { cornerSteps, rbox } from "./lite";

const cache = new Map<string, THREE.BufferGeometry>();
const once = <T extends THREE.BufferGeometry>(k: string, make: () => T): T => {
  let g = cache.get(k) as T | undefined;
  if (!g) cache.set(k, (g = make()));
  return g;
};
type P3 = [number, number, number];

/** A stuffed cushion, centred: a rounded box whose big faces swell. puff = how far the middle rises (units). */
export const cushion = (w: number, h: number, d: number, r = 0.07, puff = 0.03, seg = 4) =>
  once(`cu${[w, h, d, r, puff, seg]}`, () => {
    const R = Math.min(r, w / 2.02, h / 2.02, d / 2.02);
    // grid with extra lines at the corner radius, so few triangles still read as soft
    const g = new THREE.BoxGeometry(1, 1, 1, seg + 4, seg + 2, seg + 4);
    const p = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3(), c = new THREE.Vector3(), half = new THREE.Vector3(w / 2, h / 2, d / 2);
    const spread = (u: number, H: number, n: number) => { // u in -1..1 on a grid of n: outer 2 cells sit inside the radius
      const s = Math.sign(u), a = Math.abs(u), step = 2 / n, edge = 1 - 2 * step;
      const flat = H - R;
      return s * (edge > 0 && a <= edge ? (a / edge) * flat : flat + ((a - Math.max(edge, 0)) / (1 - Math.max(edge, 0))) * R);
    };
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).multiplyScalar(2);
      v.set(spread(v.x, half.x, seg + 4), spread(v.y, half.y, seg + 2), spread(v.z, half.z, seg + 4));
      c.set(THREE.MathUtils.clamp(v.x, -half.x + R, half.x - R), THREE.MathUtils.clamp(v.y, -half.y + R, half.y - R), THREE.MathUtils.clamp(v.z, -half.z + R, half.z - R));
      const off = v.clone().sub(c);
      if (off.lengthSq() > 1e-12) off.setLength(R);
      v.copy(c).add(off);
      const fx = 1 - (v.x / half.x) ** 2, fy = 1 - (v.y / half.y) ** 2, fz = 1 - (v.z / half.z) ** 2;
      const k = puff;
      v.x += Math.sign(v.x) * k * 0.45 * Math.max(fy, 0) * Math.max(fz, 0) * Math.min(1, Math.abs(v.x) / half.x) ** 2;
      v.y += Math.sign(v.y) * k * Math.sqrt(Math.max(fx, 0) * Math.max(fz, 0)) * Math.min(1, Math.abs(v.y) / half.y) ** 2;
      v.z += Math.sign(v.z) * k * 0.45 * Math.max(fx, 0) * Math.max(fy, 0) * Math.min(1, Math.abs(v.z) / half.z) ** 2;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    return smooth(g);
  });

/** Throw pillow standing up, centred, facing +Z: fat in the middle, pinched corners. */
export const pillow = (w = 0.34, h = 0.34, t = 0.15, seg = 8) =>
  once(`pi${[w, h, t, seg]}`, () => {
    const g = new THREE.BoxGeometry(2, 2, 2, seg, seg, 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const ex = 1 - x * x, ey = 1 - y * y;
      const pinch = 1 - 0.09 * (ex * (y * y) + ey * (x * x)); // sides pull in between the corners
      const fat = Math.pow(Math.max(ex, 0) * Math.max(ey, 0), 0.38);
      const edge = 0.10; // seam thickness left at the rim
      p.setXYZ(i, (x * w * 0.5) * (Math.abs(x) > 0.99 ? pinch : 1 - (1 - pinch) * Math.abs(x)), (y * h * 0.5) * (1 - (1 - pinch) * Math.abs(y)), z * t * 0.5 * (edge + (1 - edge) * fat));
    }
    return smooth(g);
  });

/** Recompute normals across shared positions so box seams disappear. */
export function smooth<T extends THREE.BufferGeometry>(g: T): T {
  g.computeVertexNormals();
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  const m = new Map<string, THREE.Vector3>(), key = (i: number) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  const t = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const k = key(i), a = m.get(k) ?? new THREE.Vector3(); a.add(t.fromBufferAttribute(n, i)); m.set(k, a); }
  for (let i = 0; i < p.count; i++) { t.copy(m.get(key(i))!).normalize(); n.setXYZ(i, t.x, t.y, t.z); }
  return g;
}

/** The same curve, but with its even steps moved to where it bends: a straight run needs only its two ends. turn = radians per step. */
class Bends extends THREE.Curve<THREE.Vector3> {
  u: number[] = [0]; n: number;
  constructor(public c: THREE.Curve<THREE.Vector3>, max: number, turn: number) {
    super();
    const N = max * 3, a = c.getTangentAt(0), b = new THREE.Vector3(); let sum = 0, bent = false;
    const mark = (i: number) => { if (i / N - this.u[this.u.length - 1]! > 0.2 / N) this.u.push(i / N); sum = 0; };
    for (let i = 1; i < N; i++) {
      c.getTangentAt(i / N, b); const q = a.angleTo(b), now = q > turn * 0.04; a.copy(b);
      if (now !== bent) { mark(i - 1); bent = now; } // a straight run starts or ends here
      sum += q; if (sum >= turn) mark(i);
    }
    if (1 - this.u[this.u.length - 1]! < 0.5 / max && this.u.length > 1) this.u.pop();
    this.u.push(1); this.n = this.u.length - 1;
  }
  private at(t: number) { const k = Math.min(this.n, Math.max(0, t * this.n)), i = Math.min(this.n - 1, Math.floor(k + 1e-6)); return this.u[i]! + (this.u[i + 1]! - this.u[i]!) * Math.min(1, Math.max(0, k - i)); }
  override getPoint(t: number, o?: THREE.Vector3) { return this.c.getPointAt(this.at(t), o); }
  override getPointAt(t: number, o?: THREE.Vector3) { return this.c.getPointAt(this.at(t), o); }
  override getTangentAt(t: number, o?: THREE.Vector3) { return this.c.getTangentAt(this.at(t), o); }
}
/** Tube along points (smooth curve). For handles, faucets, piping, lamp arms, cords. */
export const tube = (pts: P3[], r = 0.012, seg = 24, rs0 = 7, closed = false) => {
  const rs = Math.min(rs0, r < 0.005 ? 4 : r < 0.009 ? 5 : r < 0.014 ? 6 : 8);
  return once(`tu${pts}|${[r, seg, rs, closed]}`, () => { const c = new Bends(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), closed, "catmullrom", 0.35), seg, r < 0.01 ? 0.33 : 0.22); return new THREE.TubeGeometry(c, c.n, r, rs, closed); });
};

/** Piping / rim: a thin tube round a rounded rectangle lying flat (XZ), centred. */
export const piping = (w: number, d: number, r: number, t = 0.008, rs = 5) =>
  once(`pp${[w, d, r, t, rs]}`, () => {
    const path = new THREE.CurvePath<THREE.Vector3>(), a = w / 2 - r, b = d / 2 - r;
    const V = (x: number, z: number) => new THREE.Vector3(x, 0, z);
    const line = (x1: number, z1: number, x2: number, z2: number) => path.add(new THREE.LineCurve3(V(x1, z1), V(x2, z2)));
    const arc = (cx: number, cz: number, s: number) => path.add(new THREE.QuadraticBezierCurve3(V(cx + Math.cos(s) * r, cz + Math.sin(s) * r), V(cx + (Math.cos(s) + Math.cos(s + Math.PI / 2)) * r, cz + (Math.sin(s) + Math.sin(s + Math.PI / 2)) * r), V(cx + Math.cos(s + Math.PI / 2) * r, cz + Math.sin(s + Math.PI / 2) * r)));
    line(-a, -d / 2, a, -d / 2); arc(a, -b, -Math.PI / 2); line(w / 2, -b, w / 2, b); arc(a, b, 0);
    line(a, d / 2, -a, d / 2); arc(-a, b, Math.PI / 2); line(-w / 2, b, -w / 2, -b); arc(-a, -b, Math.PI);
    const c = new Bends(path as unknown as THREE.Curve<THREE.Vector3>, 60, 0.4); return new THREE.TubeGeometry(c, c.n, t, 4, true);
  });

/** Tapered leg, top at y = 0, foot at y = -h. */
export const leg = (h: number, top = 0.028, foot = 0.017, seg = 12) =>
  once(`le${[h, top, foot, seg]}`, () => {
    const g = new THREE.LatheGeometry([[top, 0], [top * 0.98, -h * 0.25], [foot * 1.05, -h * 0.93], [foot * 0.85, -h]].map(([x, y]) => new THREE.Vector2(x!, y!)).reverse(), seg);
    return g;
  });

/** Flat rounded plate from a 2D outline, lying in XZ with its top at y = 0. */
export const slab = (w: number, d: number, h: number, r: number, bevel = 0.012, cs = 6) =>
  once(`sl${[w, d, h, r, bevel, cs]}`, () => {
    const b = Math.min(bevel, h / 2.2), W = w - 2 * b, D = d - 2 * b, q = Math.max(Math.min(r - b, W / 2 - 1e-3, D / 2 - 1e-3), 0.001), s = new THREE.Shape();
    s.moveTo(-W / 2 + q, -D / 2); s.lineTo(W / 2 - q, -D / 2); s.absarc(W / 2 - q, -D / 2 + q, q, -Math.PI / 2, 0, false);
    s.lineTo(W / 2, D / 2 - q); s.absarc(W / 2 - q, D / 2 - q, q, 0, Math.PI / 2, false);
    s.lineTo(-W / 2 + q, D / 2); s.absarc(-W / 2 + q, D / 2 - q, q, Math.PI / 2, Math.PI, false);
    s.lineTo(-W / 2, -D / 2 + q); s.absarc(-W / 2 + q, -D / 2 + q, q, Math.PI, Math.PI * 1.5, false);
    const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: b < 0.0085 ? 1 : 2, curveSegments: Math.min(cs, cornerSteps(r)) });
    g.rotateX(-Math.PI / 2); g.computeBoundingBox(); g.translate(0, -g.boundingBox!.max.y, 0);
    return g;
  });

/** Any 2D outline pushed out along Z, centred on Z, with a soft edge. */
export const profile = (key: string, draw: (s: THREE.Shape) => void, depth: number, bevel = 0.012, cs = 8) =>
  once(`pf${key}|${[depth, bevel, cs]}`, () => {
    const s = new THREE.Shape(); draw(s);
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(depth - 2 * bevel, 1e-3), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: bevel < 0.0085 ? 1 : 2, curveSegments: cs });
    g.translate(0, 0, -Math.max(depth - 2 * bevel, 1e-3) / 2);
    return g;
  });

/** Flat picture plane with 0..1 UVs, facing +Z; its material is set by the game (canvas texture). */
export function screenPlane(w: number, h: number, name: string, color = "#23262e"): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  m.name = name; m.castShadow = false;
  return m;
}
export const box = rbox;
/** 0..1 ease used by doors and lids. */
export const ease = (k: number) => k * k * (3 - 2 * k);
