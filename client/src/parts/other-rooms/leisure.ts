/* 休閒室 leisure room: two floor seats, round rug, 休閒室書櫃, topiary side table, reading lamp, and three house plants.
   All shapes are made here from the kit palette; no CC0 models.
   - buildBookshelf: animate(k) slides the one book "mv-book" 0.2 toward the room.
   - buildReadingLamp: animate(k) lights the shade and bulb (own material instances). userData.lightAt = [x, y, z]
     is where the game may hang one warm point light.
   - everything else is still. */
import * as THREE from "three";
import { C, cyl, mat, mergeStatic, piece, put, rbox, sph, torus, type ColorName, type Piece } from "../shared/kit";
import { clamp01, disc, leg, lerp, rprofile, rrect, slab, sweep, tube, type P2, type P3 } from "./soft";

const PI = Math.PI, TAU = PI * 2;

/* ---------- shape helpers of this file (sale.ts uses pad and polar too) ---------- */

/** Surface of revolution whose rim may change with the angle: rings = [radius, y] from bottom to top,
    mod(ang, ring) gives [radius factor, y offset]. Smooth all over. */
export function polar(rings: P2[], seg: number, mod: (a: number, i: number) => P2 = () => [1, 0]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], start: number[] = [];
  rings.forEach(([r, y], i) => {
    start.push(pos.length / 3);
    const n = r === 0 ? 1 : seg;
    for (let j = 0; j < n; j++) { const a = (j / seg) * TAU, [k, dy] = r === 0 ? [0, mod(0, i)[1]] : mod(a, i); pos.push(Math.sin(a) * r * k, y + dy, Math.cos(a) * r * k); uv.push(j / seg, i / rings.length); }
  });
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < seg; j++) {
    const q = (j + 1) % seg, a0 = rings[i - 1]![0] === 0, b0 = rings[i]![0] === 0, A = start[i - 1]!, B = start[i]!;
    if (!a0) idx.push(A + j, A + q, B + (b0 ? 0 : j));
    if (!b0) idx.push(A + (a0 ? 0 : q), B + q, B + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

/** Upholstered pad over any surface f(u, v), with (u, v) inside a squircle of exponent e (2 = ellipse, 4+ = rounded square).
    th(rho) = thickness on the front [and back] side; it closes to a soft rim at rho = 1. Front = direction of f_u x f_v.
    faces: [1] or [-1] builds only the front or only the back, for skins that lie on something. */
export function pad(f: (u: number, v: number) => P3, th: (rho: number, u: number, v: number) => P2, side = 32, rings = [0.4, 0.72, 0.9, 0.975, 1], e = 4, faces: (1 | -1)[] = [1, -1]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], V = (p: P3) => new THREE.Vector3(...p), h = 1e-3;
  const at = (rho: number, a: number, s: number) => {
    const c = Math.cos(a), d = Math.sin(a), k = rho / Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(d), e), 1 / e), u = c * k, v = d * k;
    const p = V(f(u, v)), n = V(f(u + h, v)).sub(V(f(u - h, v))).cross(V(f(u, v + h)).sub(V(f(u, v - h)))).normalize(), [t0, t1] = th(rho, u, v);
    p.addScaledVector(n, s > 0 ? t0 : -t1); pos.push(p.x, p.y, p.z); uv.push(u / 2 + 0.5, v / 2 + 0.5); return pos.length / 3 - 1;
  };
  let rim: number[] = [];
  for (const s of faces) {
    const c0 = at(0, 0, s); let prev: number[] = [];
    rings.forEach((rho, r) => {
      const last = r === rings.length - 1, cur = last && s < 0 && rim.length ? rim : Array.from({ length: side }, (_, i) => at(rho, (i / side) * TAU, s));
      if (last && s > 0) rim = cur;
      for (let i = 0; i < side; i++) {
        const j = (i + 1) % side, a = cur[i]!, b = cur[j]!;
        if (!r) idx.push(...(s > 0 ? [c0, a, b] : [c0, b, a]));
        else { const p = prev[i]!, q = prev[j]!; idx.push(...(s > 0 ? [p, a, q, q, a, b] : [p, q, a, q, b, a])); }
      }
      prev = cur;
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

/* ---------- leaves ---------- */
interface LeafShape { /** droop over the length, radians */ arch: number; /** how far the halves fold up, radians */ fold: number; /** edges curl back down */ curl?: number; /** wavy edge */ wave?: number; stalk?: number }
type Tri2 = [P2, P2, P2];
/** Leaf from flat triangles (x across, z along the midrib, 0..L), bent along its length, folded at the midrib with a crisp crease. Two-sided. */
function leafGeo(tris: Tri2[], L: number, s: LeafShape): THREE.BufferGeometry {
  const R = L / Math.max(1e-3, s.arch);
  const surf = (x: number, z: number, sd: number): THREE.Vector3 => {
    const th = Math.max(0, z) / R, ax = Math.abs(x) * (Math.sign(x) === sd ? 1 : -1);
    const up = ax * Math.sin(s.fold) - (s.curl ?? 0) * ax * ax / L + (s.wave ?? 0) * Math.sin((z / L) * 15) * ax, out = sd * ax * Math.cos(s.fold);
    return new THREE.Vector3(out, -R * (1 - Math.cos(th)) + up * Math.cos(th), R * Math.sin(th) + up * Math.sin(th) + Math.min(0, z));
  };
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], h = L * 0.004;
  for (const t of tris) {
    const sd = Math.sign(t[0][0] + t[1][0] + t[2][0]) || 1;
    const p = t.map(([x, z]) => surf(x, z, sd)), n = t.map(([x, z]) => surf(x, z + h, sd).sub(surf(x, z - h, sd)).cross(surf(x + h, z, sd).sub(surf(x - h, z, sd))).normalize());
    const flip = p[1]!.clone().sub(p[0]!).cross(p[2]!.clone().sub(p[0]!)).dot(n[0]!) < 0;
    for (const top of [true, false]) for (const i of top !== flip ? [0, 1, 2] : [0, 2, 1]) {
      const q = p[i]!, m = n[i]!, k = top ? 1 : -1; pos.push(q.x, q.y - (top ? 0 : 0.0015), q.z); nor.push(m.x * k, m.y * k, m.z * k); uv.push(t[i]![0], t[i]![1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
/** Whole leaf: half width w(u) at u = 0..1 along the midrib. */
function blade(L: number, W: number, s: LeafShape, n = 5, w: (u: number) => number = (u) => Math.pow(Math.sin(PI * Math.pow(u, 0.82)), 0.72)): THREE.BufferGeometry {
  const t: Tri2[] = [], x = (i: number) => (i === 0 || i === n ? 0 : w(i / n) * W / 2), z = (i: number) => (i / n) * L;
  for (const k of [-1, 1]) for (let i = 0; i < n; i++) {
    if (x(i) > 0) t.push([[0, z(i)], [k * x(i), z(i)], [0, z(i + 1)]]);
    if (x(i + 1) > 0) t.push([[0, z(i + 1)], [k * x(i), z(i)], [k * x(i + 1), z(i + 1)]]);
  }
  if (s.stalk) t.push([[-0.004, 0], [0.004, 0], [0.003, -s.stalk]], [[-0.004, 0], [0.003, -s.stalk], [-0.003, -s.stalk]]);
  return leafGeo(t, L, s);
}
/** Heart outline, stalk joins in the notch. */
const heart = (u: number) => Math.pow(Math.sin(PI * Math.pow(u, 0.55)), 0.8);
/** Monstera leaf: a narrow whole blade along the midrib with four free fingers a side, deep gaps between them. */
function monstera(L: number, W: number, s: LeafShape): THREE.BufferGeometry {
  const t: Tri2[] = [];
  for (const k of [-1, 1]) {
    const P = (x: number, z: number): P2 => [k * x * W, z * L], O = (z: number): P2 => [0, z * L];
    // root x, root z, direction (degrees from straight out toward the tip), length, half width at root and near the end, end on the midrib
    const F = [[0.17, 0.05, -10, 0.34, 0.085, 0.082, 0.2], [0.17, 0.26, 10, 0.37, 0.08, 0.08, 0.4], [0.145, 0.46, 29, 0.35, 0.072, 0.07, 0.58], [0.1, 0.645, 48, 0.28, 0.06, 0.055, 0.76]] as const;
    let z0 = 0, prev: P2 | null = null;
    for (const [x, z, deg, len, hb, hm, z1] of F) {
      const c = Math.cos((deg * PI) / 180), q = Math.sin((deg * PI) / 180), at = (l: number, h: number) => P(x + c * l - q * h, z + q * l + c * h);
      const A = at(0, -hb), B = at(0, hb), D = at(len * 0.74, -hm), E = at(len * 0.8, hm * 0.95), T = at(len, hm * 0.1);
      t.push([A, D, B], [B, D, E], [E, D, T], [O(z0), A, O(z1)], [O(z1), A, B]);
      if (prev) t.push([O(z0), prev, A]);
      else t.push([O(0), P(0.09, -0.14), A], [P(0.09, -0.14), P(0.27, -0.185), A], [P(0.27, -0.185), P(0.38, -0.12), A]);
      z0 = z1; prev = B;
    }
    t.push([O(z0), prev!, P(0.075, 0.87)], [O(z0), P(0.075, 0.87), O(1)]);
  }
  return leafGeo(t, L, s);
}
/** Put a leaf at p, pointing to heading `yaw` (0 = +Z) and raised by `el` radians above level, rolled by `roll`. */
function leafAt(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, p: P3, yaw: number, el: number, size = 1, roll = 0) {
  const o = put(g, geo, m, { at: p, scale: size }); o.rotation.order = "YXZ"; o.rotation.set(-el, yaw, roll); return o;
}
/** Small deterministic noise so that every build looks the same. */
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
/** Open pot: outside wall, rim with thickness, inside down to the soil. */
const pot = (pts: P2[], wall: number, inside: number, seg = 24) => {
  const [rt, yt] = pts[pts.length - 1]!;
  return new THREE.LatheGeometry([[0, pts[0]![1]], ...pts, [rt - wall * 0.3, yt + wall * 0.35], [rt - wall * 0.75, yt + wall * 0.3], [rt - wall, yt - wall * 0.1], [rt - wall - 0.004, yt - inside]].map(([x, y]) => new THREE.Vector2(x, y)), seg);
};
const plain = (label: string | undefined, w: number, d: number, height: number) => ({ ...(label ? { label } : {}), footprint: [w, d] as [number, number], height, anchors: [] });

/** sweep() along a level path with its own size [side, up] at every point; smooth, tips closed by a point. */
function sweepAt(prof: P2[], path: THREE.Vector3[], size: P2[]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = prof.length, m = path.length;
  path.forEach((p, i) => { const t = path[Math.min(m - 1, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!).setY(0).normalize(), sd = new THREE.Vector3(t.z, 0, -t.x), [w, h] = size[i]!; for (const [x, y] of prof) { pos.push(p.x + sd.x * x * w, p.y + y * h, p.z + sd.z * x * w); uv.push(i / m, 0); } });
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); idx.push(a, b, a + n, b, b + n, a + n); }
  for (const e of [0, m - 1]) { const c = pos.length / 3, p = path[e]!; pos.push(p.x, p.y, p.z); uv.push(0, 0); for (let j = 0; j < n; j++) { const a = e * n + j, b = e * n + ((j + 1) % n); e ? idx.push(c, a, b) : idx.push(c, b, a); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/* ---------- floor seats ---------- */
function floorSeat(who: "Tuan" | "Shu", color: ColorName): Piece {
  const g = new THREE.Group(), cloth = mat(color, "fabric"), trim = mat("cream", "fabric");
  // pouf: ten puffed panels, seams pulled in
  const per = 5, n = 9, puff = (a: number) => Math.pow(Math.abs(Math.sin((a / TAU) * n * PI)), 0.6);
  put(g, polar([[0, 0], [0.33, 0], [0.4, 0.03], [0.425, 0.095], [0.41, 0.16], [0.35, 0.2], [0, 0.205]], n * per, (a, i) => [i > 1 && i < 6 ? 0.925 + 0.075 * puff(a) : 1, 0]), cloth);
  // shell back: channelled, high behind, melting into the seat at the sides; the tips get extra rings so that they stay round
  const A = 1.9, ch = 7, foot = 0.13, rise = (u: number) => 0.135 + 0.265 * Math.pow(Math.sin(PI * u), 0.8);
  const us = [0, 0.004, 0.014, 0.03, 0.052, 0.085]; for (let i = 1; i < ch - 1; i++) for (const f of [0, 0.14, 0.38, 0.62, 0.86]) us.push((i + f) / ch);
  us.push((ch - 1) / ch, ...[0.085, 0.052, 0.03, 0.014, 0.004, 0].map((v) => 1 - v));
  const rip = (u: number) => (u < 1 / ch || u > 1 - 1 / ch ? Math.pow(Math.min(1, Math.abs(Math.sin(PI * u * ch)) + (Math.min(u, 1 - u) < 0.5 / ch ? 1 : 0)), 0.5) : Math.pow(Math.abs(Math.sin(PI * u * ch)), 0.5));
  const end = (u: number) => { const d = Math.min(u, 1 - u) / 0.085; return d >= 1 ? 1 : Math.max(0.03, Math.sqrt(1 - (1 - d) ** 2)); };
  const top = (u: number) => (rise(u) - 0.016 * (1 - rip(u))) * end(u);
  const path = us.map((u) => { const a = PI - A + 2 * A * u, k = 0.345 * (1 + 0.12 * Math.sin(PI * u)); return new THREE.Vector3(Math.sin(a) * k, foot + rise(u) * 0.5 - 0.02 * (1 - end(u)), Math.cos(a) * k); });
  const prof: P2[] = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU, c = Math.cos(a), q = Math.sin(a); return [Math.sign(c) * Math.pow(Math.abs(c), 0.8) * 0.074, Math.sign(q) * Math.pow(Math.abs(q), 0.7) * 0.5]; });
  put(g, sweepAt(prof, path, us.map((u) => [end(u) * (0.72 + 0.28 * rip(u)), top(u)])), cloth);
  // loose round seat cushion with piping and a button
  put(g, polar([[0, 0.17], [0.27, 0.17], [0.302, 0.2], [0.3, 0.232], [0.262, 0.256], [0.16, 0.266], [0.05, 0.26], [0, 0.25]], 26), cloth, { at: [0, 0, 0.055] });
  put(g, torus(0.301, 0.0075, 4, 36), trim, { at: [0, 0.217, 0.055], rot: [PI / 2, 0, 0], shadow: false });
  put(g, sph(0.022, 8, 5), trim, { at: [0, 0.254, 0.055], scale: [1, 0.45, 1], shadow: false });
  if (who === "Shu") for (const s of [-1, 1]) { // little mouse ears on the back
    const a = PI + s * 0.62, e = new THREE.Group(); e.position.set(Math.sin(a) * 0.38, 0.535, Math.cos(a) * 0.38); e.rotation.set(-0.12, s * 0.5, -s * 0.24); g.add(e);
    put(e, sph(0.088, 16, 8), cloth, { scale: [1, 1, 0.36] }); put(e, new THREE.SphereGeometry(0.06, 18, 3, 0, TAU, 0, PI / 2).rotateX(PI / 2), trim, { at: [0, -0.002, 0.018], scale: [1, 1, 0.32], shadow: false });
  } else { // leather carrying loop
    put(g, sweep(rprofile(0.036, 0.009, 0.004, 1), Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * PI * 1.1 - PI * 0.05; return new THREE.Vector3(-Math.cos(a) * 0.075, 0.485 + Math.sin(a) * 0.1, -0.385 - Math.sin(a) * 0.012); }), undefined, new THREE.Vector3(0, 0, -1)), mat("honey", "satin"));
  }
  mergeStatic(g);
  return piece(`floorSeat${who}`, g, { footprint: [0.86, 0.86], height: who === "Shu" ? 0.62 : 0.59, anchors: [{ name: "sit", at: [0, 0.262, 0.07], facing: 0, pose: "sit", approach: [0, 0.8] }] });
}
export const buildFloorSeatTuan = (): Piece => floorSeat("Tuan", "denim");
export const buildFloorSeatShu = (): Piece => floorSeat("Shu", "blush");

/* ---------- rug ---------- */
export function buildLeisureRug(): Piece {
  const g = new THREE.Group(), n = 28, seg = n * 5, cream = mat("cream", "fabric"), accent = mat("sage", "fabric"), sand = mat("sand", "fabric");
  const scallop = (a: number) => Math.pow(Math.abs(Math.sin((a / TAU) * n * PI)), 0.55);
  put(g, polar([[1.352, 0.001], [1.345, 0.01], [1.325, 0.016], [1.18, 0.017]], seg, (a, i) => [i < 3 ? 0.945 + 0.055 * scallop(a) : 1, 0]), accent, { shadow: false });
  put(g, polar([[1.225, 0.012], [1.215, 0.019], [1.195, 0.021], [0, 0.021]], 72), cream, { shadow: false });
  // running stitch round the edge, and a quiet inner ring that marks libie's place
  const dash = 48;
  for (let i = 0; i < dash; i++) { const a = (i / dash) * TAU; put(g, flatDash(0.085, 0.02), accent, { at: [Math.sin(a) * 1.1, 0.0215, Math.cos(a) * 1.1], rot: [0, a, 0], shadow: false }); }
  put(g, new THREE.RingGeometry(0.56, 0.6, 56), sand, { at: [0, 0.0225, 0], rot: [-PI / 2, 0, 0], shadow: false });
  mergeStatic(g);
  return piece("leisureRug", g, { footprint: [0, 0], height: 0.023, mount: "floor", anchors: [{ name: "cat-nest", at: [0, 0.022, 0], facing: 0, pose: "sleep", approach: [0, 0.7] }] });
}
const flatDash = (() => { let g: THREE.BufferGeometry | null = null; return (w: number, d: number) => (g ??= new THREE.ShapeGeometry(rrect(w, d, d / 2), 1).rotateX(-PI / 2)); })();

/* ---------- bookshelf ---------- */
/** Upright book, spine towards +Z, standing on y = 0. The page block shows as a pale top. */
function book(g: THREE.Object3D, x: number, y: number, w: number, h: number, d: number, color: ColorName, o: { z?: number; tilt?: number; band?: ColorName } = {}) {
  const b = new THREE.Group(); b.position.set(x, y, o.z ?? 0); b.rotation.z = o.tilt ?? 0; g.add(b);
  const s = new THREE.Shape(), r = Math.min(0.012, w * 0.4); // top view, spine towards -y so that it ends up at +Z
  s.moveTo(-w / 2, d / 2); s.lineTo(-w / 2, -d / 2 + r * 0.8); s.quadraticCurveTo(-w / 2, -d / 2, 0, -d / 2 - r * 0.25); s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r * 0.8); s.lineTo(w / 2, d / 2); s.closePath();
  put(b, new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 2 }), mat(color, "fabric"), { rot: [-PI / 2, 0, 0] });
  put(b, new THREE.PlaneGeometry(w - 0.014, d - 0.016), mat("linen", "fabric"), { at: [0, h + 0.0006, -0.007], rot: [-PI / 2, 0, 0], shadow: false });
  if (o.band) for (const q of [0.74, 0.8]) put(b, new THREE.BoxGeometry(w * 0.78, 0.007, 0.004), mat(o.band, "fabric"), { at: [0, h * q, d / 2 + 0.0015], shadow: false });
  return b;
}
export function buildBookshelf(): Piece {
  const g = new THREE.Group(), W = 1.7, D = 0.34, y0 = 0.15, y1 = 1.24, T = 0.038, oak = mat("oak", "satin"), back = mat("linen", "fabric");
  const frame = rrect(W, y1 - y0, 0.13), inner = rrect(W - 2 * T, y1 - y0 - 2 * T, 0.13 - T);
  frame.holes.push(new THREE.Path(inner.getPoints(3)));
  put(g, slab(frame, D, 0.014, 3), oak, { at: [0, (y0 + y1) / 2, 0] });
  put(g, new THREE.ShapeGeometry(rrect(W - T, y1 - y0 - T, 0.11), 3), back, { at: [0, (y0 + y1) / 2, -D / 2 + 0.022], shadow: false });
  put(g, new THREE.ShapeGeometry(rrect(W - T, y1 - y0 - T, 0.11), 2), oak, { at: [0, (y0 + y1) / 2, -D / 2 + 0.018], rot: [0, PI, 0], shadow: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, leg(y0 + 0.02, 0.026, 0.016, sx * 0.05, sz * 0.02, 9), oak, { at: [sx * (W / 2 - 0.2), 0, sz * (D / 2 - 0.055)] });
  // two shelves, dividers out of line with each other
  const sh = 0.024, iw = W - 2 * T + 0.004, dz = -0.008, dd = D - 0.04, s1 = 0.55, s2 = 0.9, f0 = y0 + T, top = y1 - T;
  for (const y of [s1, s2]) put(g, rbox(iw, sh, dd, 0.007, 1), oak, { at: [0, y, dz] });
  const div = (x: number, a: number, b: number) => put(g, rbox(sh, b - a, dd, 0.007, 1), oak, { at: [x, (a + b) / 2, dz] });
  div(-0.2, f0, s1 - sh / 2); div(0.26, s1 + sh / 2, s2 - sh / 2); div(-0.34, s2 + sh / 2, top);
  const L1 = s1 + sh / 2, L2 = s2 + sh / 2;
  const row = (x: number, y: number, list: [number, number, number, ColorName, ColorName?][]) => { let p = x; for (const [w, h, d, c, band] of list) { p += w / 2; book(g, p, y, w, h, d, c, { z: 0.06 - (0.2 - d) / 2 - 0.02, ...(band ? { band } : {}) }); p += w / 2 + 0.0025; } return p; };
  // lower left: a soft storage basket
  put(g, basket(0.42, 0.2, 0.25), mat("denim", "fabric"), { at: [-0.5, f0, 0.005] });
  for (const s of [-1, 1]) put(g, tube([[-0.05, 0, 0], [-0.035, -0.036, 0.012], [0.035, -0.036, 0.012], [0.05, 0, 0]], 0.007, { seg: 6, radial: 4 }), oak, { at: [-0.5 + 0, f0 + 0.18, 0.005 + s * 0.128], rot: [0, s > 0 ? 0 : PI, 0], shadow: false });
  // lower right: tall books, one leaning
  let e = row(-0.165, f0, [[0.05, 0.27, 0.21, "terracotta", "linen"], [0.036, 0.25, 0.2, "linen"], [0.044, 0.285, 0.22, "denim", "butter"], [0.03, 0.24, 0.19, "sage"], [0.052, 0.265, 0.21, "denim"]]);
  book(g, e + 0.056, f0 + 0.004, 0.036, 0.25, 0.2, "butter", { z: 0.03, tilt: 0.27 });
  // lower right corner: round vase
  put(g, new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.084, 0.03], [0.092, 0.07], [0.07, 0.115], [0.03, 0.14], [0.026, 0.165], [0.036, 0.18], [0.028, 0.178], [0.018, 0.15]].map(([x, y]) => new THREE.Vector2(x, y)), 16), back, { at: [0.58, f0, 0.02] });
  // middle left: books with the one that slides out, then a flat pile with a small plant
  e = row(-0.79, L1, [[0.04, 0.24, 0.2, "sage"], [0.052, 0.27, 0.21, "terracotta"]]);
  const mv = new THREE.Group(); mv.name = "mv-book"; mv.position.set(e + 0.0255, L1, 0.035); g.add(mv);
  book(mv, 0, 0, 0.046, 0.255, 0.2, "butter", { band: "terracotta" }); mergeStatic(mv);
  row(e + 0.054, L1, [[0.034, 0.23, 0.19, "denim"], [0.044, 0.25, 0.2, "linen"], [0.03, 0.265, 0.2, "sage"]]);
  const pile = new THREE.Group(); pile.position.set(-0.06, L1, 0.02); g.add(pile);
  ([["denim", 0.036, 0.26, 0.05], ["linen", 0.03, 0.235, -0.09], ["terracotta", 0.028, 0.215, 0.03]] as const).reduce((y, [c, h, w, r]) => { const b = new THREE.Group(); b.position.y = y + h / 2; b.rotation.set(0, r, 0); pile.add(b); const q = book(b, 0, 0, h, w, 0.18, c); q.rotation.z = PI / 2; q.position.x = w / 2; return y + h; }, 0);
  succulent(g, [-0.06, L1 + 0.094, 0.02], 0.058);
  // middle right: a leaning picture
  const pic = new THREE.Group(); pic.position.set(0.54, L1 + 0.003, -0.05); pic.rotation.x = -0.13; g.add(pic);
  const fr = rrect(0.27, 0.23, 0.02); fr.holes.push(new THREE.Path(rrect(0.225, 0.185, 0.008).getPoints(1)));
  put(pic, slab(fr, 0.024, 0.006, 1, 1), oak, { at: [0, 0.115, 0] }); put(pic, new THREE.PlaneGeometry(0.235, 0.195), back, { at: [0, 0.115, 0.001], shadow: false });
  const hill = new THREE.Shape(); hill.moveTo(-0.075, -0.045); hill.lineTo(0.075, -0.045); hill.quadraticCurveTo(0.06, 0.012, 0.03, 0.005); hill.quadraticCurveTo(-0.02, -0.03, -0.05, -0.005); hill.quadraticCurveTo(-0.07, 0, -0.075, -0.045);
  put(pic, new THREE.ShapeGeometry(hill, 5), mat("sage", "fabric"), { at: [0, 0.108, 0.003], shadow: false }); put(pic, new THREE.CircleGeometry(0.019, 14), mat("terracotta", "fabric"), { at: [0.03, 0.148, 0.0032], shadow: false });
  // upper left: a lidded box; upper right: books kept short, the rest stays empty
  put(g, disc(0.085, 0.13, 0.02, 18, 0.085, 2), mat("sage", "fabric"), { at: [-0.62, L2 + 0.065, 0.01] }); put(g, disc(0.09, 0.03, 0.012, 18, 0.09, 2), oak, { at: [-0.62, L2 + 0.145, 0.01] }); put(g, sph(0.016, 8, 6), oak, { at: [-0.62, L2 + 0.17, 0.01] });
  e = row(-0.305, L2, [[0.044, 0.22, 0.19, "denim", "linen"], [0.036, 0.24, 0.2, "butter"], [0.03, 0.21, 0.18, "linen"], [0.05, 0.235, 0.2, "sage"]]);
  book(g, e + 0.05, L2 + 0.003, 0.034, 0.215, 0.19, "terracotta", { z: 0.03, tilt: 0.25 });
  mergeStatic(g);
  const bz = mv.position.z;
  return piece("bookshelf", g, { label: "休閒室書櫃", footprint: [W, 0.36], height: y1, anchors: [{ name: "use", at: [-0.62, 0, 0.56], facing: PI, pose: "stand", approach: [-0.62, 0.62] }] },
    (k) => { const q = clamp01(k), s = q * q * (3 - 2 * q); mv.position.z = bz + 0.2 * s; mv.rotation.x = 0.06 * s; });
}
/** Soft fabric bin with a rolled rim. */
function basket(w: number, h: number, d: number) {
  const sec = (k: number, y: number): THREE.Vector3[] => rprofile(w * k, d * k, 0.05, 2).map(([x, z]) => new THREE.Vector3(x, y, -z));
  const rows = [sec(0.88, 0.004), sec(0.95, 0.02), sec(1.0, h * 0.75), sec(1.02, h * 0.8), sec(1.03, h * 0.93), sec(1.0, h), sec(0.95, h * 0.97), sec(0.92, h * 0.35)], n = rows[0]!.length, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  rows.forEach((r, i) => r.forEach((p, j) => { pos.push(p.x, p.y, p.z); uv.push(j / n, i / 8); }));
  for (let i = 1; i < rows.length; i++) for (let j = 0; j < n; j++) { const q = (j + 1) % n, a = (i - 1) * n + j, b = (i - 1) * n + q, c = i * n + j, e = i * n + q; idx.push(a, b, c, b, e, c); }
  const c = pos.length / 3, l = (rows.length - 1) * n; pos.push(0, h * 0.35, 0); uv.push(0.5, 0.5); for (let j = 0; j < n; j++) idx.push(c, l + j, l + ((j + 1) % n));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Rosette plant in a tiny bowl (sage, so that it shares the shelf's colours). */
function succulent(g: THREE.Object3D, at: P3, r: number) {
  const o = new THREE.Group(); o.position.set(...at); g.add(o);
  put(o, new THREE.LatheGeometry([[0, 0], [r * 0.6, 0], [r * 0.95, r * 0.5], [r, r * 0.95], [r * 0.86, r * 0.95], [0, r * 0.8]].map(([x, y]) => new THREE.Vector2(x, y)), 14), mat("linen", "fabric"));
  const lf = blade(r * 1.25, r * 0.75, { arch: -0.7, fold: 0.35 }, 3, (u) => Math.sin(PI * Math.pow(u, 1.25)));
  for (let i = 0; i < 13; i++) leafAt(o, lf, mat("sage", "fabric"), [0, r * 0.85, 0], i * 2.4, lerp(0.15, 1.25, i / 12), lerp(1, 0.6, i / 12));
}

/* ---------- side table with topiary ---------- */
export function buildSideTable(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), cream = mat("cream", "satin"), H = 0.5;
  // tray top with a raised lip
  put(g, new THREE.LatheGeometry([[0, H - 0.028], [0.225, H - 0.028], [0.262, H - 0.014], [0.272, H + 0.012], [0.268, H + 0.02], [0.26, H + 0.018], [0.25, H + 0.002], [0, H]].map(([x, y]) => new THREE.Vector2(x, y)), 32), oak);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; put(g, leg(H - 0.02, 0.021, 0.013, Math.sin(a) * 0.1, Math.cos(a) * 0.1, 8), oak, { at: [Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15] }); }
  put(g, torus(0.19, 0.008, 5, 28), oak, { at: [0, 0.2, 0], rot: [PI / 2, 0, 0] });
  // fluted pot
  const fl = 12;
  put(g, polar([[0, 0], [0.062, 0], [0.07, 0.006], [0.088, 0.125], [0.092, 0.13], [0.092, 0.143], [0.08, 0.145], [0.076, 0.12]], fl * 3, (a, i) => [i > 1 && i < 4 ? 0.95 + 0.05 * Math.pow(Math.abs(Math.sin((a / TAU) * fl * PI)), 0.6) : 1, 0]), cream, { at: [0, H, 0] });
  put(g, new THREE.CircleGeometry(0.078, 18), mat("soil"), { at: [0, H + 0.122, 0], rot: [-PI / 2, 0, 0], shadow: false });
  put(g, tube([[0, H + 0.11, 0], [0.006, H + 0.17, 0.003], [-0.003, H + 0.25, 0]], 0.0105, { seg: 5, radial: 7 }), mat("honey", "satin"));
  // clipped ball: a dark core with small leaves lying close, like box hedge
  const R = 0.15, cy = H + 0.35; topiary(g, [0, cy, 0], R);
  const lf = blade(0.04, 0.024, { arch: 0.5, fold: 0.2 }, 3); // two clippings on the tray
  leafAt(g, lf, mat("leaf"), [0.15, H + 0.006, 0.13], 0.7, 0.1); leafAt(g, lf, mat("leafDark"), [0.185, H + 0.006, 0.06], 2.2, 0.08);
  mergeStatic(g);
  return piece("sideTable", g, plain(undefined, 0.56, 0.56, 1.02));
}
function topiary(g: THREE.Object3D, c: P3, R: number, n = 180) {
  put(g, new THREE.IcosahedronGeometry(R * 0.94, 2), mat("leafDark"), { at: c });
  const gd = new THREE.Group(); gd.position.set(...c); g.add(gd);
  const lf = leafGeo([[[-0.02, 0.022], [0, 0], [0, 0.052]], [[0.02, 0.022], [0, 0], [0, 0.052]]], 0.052, { arch: 0.45, fold: 0.13 }), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const m = put(gd, lf, mat(rnd(i) > 0.42 ? "leaf" : "leafDark"), { scale: 1.05 + rnd(i + 50) * 0.35, shadow: false });
    m.quaternion.setFromUnitVectors(up, d).multiply(new THREE.Quaternion().setFromAxisAngle(up, rnd(i + 9) * TAU)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.26));
    m.position.copy(d).multiplyScalar(R * 0.93);
  }
}

/* ---------- plants ---------- */
/** Rubber plant: three stems with big glossy curved leaves, cream pot in an oak stand. */
export function buildFloorPlantA(): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), dark = mat("leafDark", "satin"), light = mat("leaf", "satin");
  const pb = 0.12, ph = 0.27; // pot bottom, height
  put(g, pot([[0.12, pb], [0.14, pb + 0.014], [0.176, pb + ph - 0.01], [0.178, pb + ph]], 0.016, 0.045, 22), mat("cream", "satin"));
  put(g, new THREE.CircleGeometry(0.162, 16), mat("soil"), { at: [0, pb + ph - 0.04, 0], rot: [-PI / 2, 0, 0], shadow: false });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; put(g, leg(0.3, 0.015, 0.012, Math.sin(a) * 0.014, Math.cos(a) * 0.014, 7), wood, { at: [Math.sin(a) * 0.19, 0, Math.cos(a) * 0.19] }); }
  for (const a of [PI / 4, -PI / 4]) put(g, new THREE.BoxGeometry(0.38, 0.026, 0.022), wood, { at: [0, 0.106, 0], rot: [0, a, 0] });
  const oval = (u: number) => Math.pow(Math.sin(PI * Math.pow(u, 0.9)), 0.58), y0 = pb + ph - 0.05;
  const lf = [blade(0.31, 0.19, { arch: 0.8, fold: 0.24, curl: 0.45, stalk: 0.045 }, 6, oval), blade(0.27, 0.15, { arch: 0.45, fold: 0.36, curl: 0.35, stalk: 0.045 }, 5, oval)];
  const stems: { p: P3[]; n: number; s: number; a: number }[] = [
    { p: [[0.02, y0, -0.02], [0.035, y0 + 0.28, -0.045], [0.01, y0 + 0.55, -0.03], [0.02, y0 + 0.75, -0.01]], n: 10, s: 1, a: 0.5 },
    { p: [[-0.05, y0, 0.03], [-0.115, y0 + 0.17, 0.05], [-0.15, y0 + 0.34, 0.07], [-0.15, y0 + 0.46, 0.08]], n: 6, s: 0.86, a: 3.9 },
    { p: [[0.05, y0, 0.04], [0.11, y0 + 0.1, 0.09], [0.14, y0 + 0.2, 0.12], [0.145, y0 + 0.27, 0.13]], n: 5, s: 0.74, a: 0.9 },
  ];
  stems.forEach((st, q) => {
    put(g, tube(st.p, 0.011 * (0.7 + 0.3 * st.s), { seg: 6, radial: 5 }), wood);
    const c = new THREE.CatmullRomCurve3(st.p.map((p) => new THREE.Vector3(...p)));
    for (let i = 0; i < st.n; i++) {
      const u = i / (st.n - 1), p = c.getPoint(0.3 + 0.7 * u), yaw = st.a + i * 2.4 + rnd(i + q * 20) * 0.25, el = lerp(0.3, 1.12, Math.pow(u, 1.5)), out = 0.04 * st.s;
      leafAt(g, lf[u > 0.7 ? 1 : 0]!, u > 0.85 ? light : dark, [p.x + Math.sin(yaw) * out * Math.cos(el), p.y + out * Math.sin(el), p.z + Math.cos(yaw) * out * Math.cos(el)], yaw, el, st.s * lerp(1.02, 0.86, u * u), (rnd(i * 3 + q) - 0.5) * 0.45);
    }
    // rosy sheath of the next leaf
    const e = st.p[st.p.length - 1]!; put(g, new THREE.ConeGeometry(0.012 * st.s, 0.15 * st.s, 6), mat("rose", "satin"), { at: [e[0], e[1] + 0.07 * st.s, e[2]] });
  });
  mergeStatic(g);
  return piece("floorPlantRubber", g, plain(undefined, 0.5, 0.5, 1.31));
}

/** Monstera in a coiled basket. */
export function buildFloorPlantB(): Piece {
  const g = new THREE.Group(), sand = mat("sand", "fabric"), cream = mat("cream", "fabric"), dark = mat("leafDark", "satin"), light = mat("leaf", "satin");
  // coiled basket: each coil is one soft ridge; the lower third is dipped in cream
  const H = 0.3, coils = 6, seg = 18, wall = (y: number) => 0.15 + 0.055 * Math.sin(PI * Math.min(1, (y / H) * 0.8 + 0.12));
  for (let i = 0; i < coils; i++) { const a = (i / coils) * H, b = ((i + 1) / coils) * H; put(g, polar([[wall(a) - 0.004, a], [wall((a + b) / 2) + 0.01, (a + b) / 2], [wall(b) - 0.004, b]], seg), i < 2 ? cream : sand); }
  put(g, polar([[wall(H) - 0.004, H], [wall(H) - 0.02, H + 0.002], [wall(H) - 0.024, H - 0.06]], seg), sand);
  put(g, new THREE.CircleGeometry(wall(H) - 0.02, 16), mat("soil"), { at: [0, H - 0.045, 0], rot: [-PI / 2, 0, 0], shadow: false });
  for (const s of [-1, 1]) put(g, tube([[s * 0.176, H - 0.03, -0.05], [s * 0.205, H + 0.04, -0.036], [s * 0.205, H + 0.04, 0.036], [s * 0.176, H - 0.03, 0.05]], 0.009, { seg: 7, radial: 4 }), sand);
  const big = monstera(0.33, 0.36, { arch: 0.7, fold: 0.16, curl: 0.45 }), young = blade(0.17, 0.14, { arch: 0.5, fold: 0.4 }, 4, heart);
  // [heading, reach, height, size, roll]
  const L: [number, number, number, number, number][] = [
    [0.35, 0.2, 0.6, 0.9, 0.1], [1.55, 0.22, 0.56, 0.9, -0.1], [2.75, 0.18, 0.72, 0.95, 0.12], [-0.85, 0.2, 0.72, 0.96, 0.06], [-1.95, 0.2, 0.6, 0.9, -0.12],
    [0.95, 0.12, 0.92, 1, 0.08], [-2.7, 0.1, 1.0, 0.95, 0], [-0.3, 0.07, 1.06, 0.88, -0.1],
  ];
  L.forEach(([a, r, y, s, roll], i) => {
    const x = Math.sin(a), z = Math.cos(a), e: P3 = [x * r, y, z * r];
    put(g, tube([[x * 0.03, H - 0.06, z * 0.03], [x * r * 0.42, lerp(H, y, 0.55), z * r * 0.42], [x * r * 0.86, y - 0.012, z * r * 0.86], e], 0.008, { seg: 5, radial: 3 }), light);
    leafAt(g, big, i > 5 ? light : dark, e, a, lerp(-0.02, 0.5, clamp01((y - 0.55) / 0.5)), s, roll);
  });
  put(g, tube([[0.01, H - 0.06, 0.02], [0.05, H + 0.2, 0.06], [0.07, H + 0.33, 0.09]], 0.006, { seg: 4, radial: 3 }), light); leafAt(g, young, light, [0.07, H + 0.33, 0.09], 0.7, 0.9);
  mergeStatic(g);
  return piece("floorPlantMonstera", g, plain(undefined, 0.5, 0.5, 1.12));
}

/** Trailing pothos in a terracotta pot on a three-legged stool. */
export function buildFloorPlantSmall(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), H = 0.36, dark = mat("leafDark", "satin"), light = mat("leaf", "satin");
  put(g, disc(0.15, 0.028, 0.011, 24, 0.15, 2), oak, { at: [0, H - 0.014, 0] });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.35; put(g, leg(H - 0.02, 0.018, 0.012, Math.sin(a) * 0.055, Math.cos(a) * 0.055, 8), oak, { at: [Math.sin(a) * 0.095, 0, Math.cos(a) * 0.095] }); }
  put(g, pot([[0.066, H], [0.07, H + 0.006], [0.089, H + 0.1], [0.101, H + 0.104], [0.104, H + 0.14]], 0.012, 0.03, 18), mat("terracotta"));
  put(g, new THREE.CircleGeometry(0.09, 16), mat("soil"), { at: [0, H + 0.122, 0], rot: [-PI / 2, 0, 0], shadow: false });
  const lf = blade(0.088, 0.078, { arch: 0.7, fold: 0.28, curl: 0.2 }, 3, heart), top = H + 0.145;
  // vines: [heading, how far down, side drift]
  ([[0.5, 0.36, 0.3], [1.75, 0.22, -0.3], [2.9, 0.3, 0.35], [-2.2, 0.17, -0.3], [-0.75, 0.27, 0.3]] as P3[]).forEach(([a, drop, drift], v) => {
    const P = (r: number, y: number, q: number): P3 => [Math.sin(a + drift * q) * r, y, Math.cos(a + drift * q) * r];
    const pts = [P(0.03, top - 0.03, 0), P(0.085, top + 0.035, 0.1), P(0.135, top - 0.01, 0.25), P(0.155, top - drop * 0.45, 0.6), P(0.165, top - drop, 1)];
    put(g, tube(pts, 0.0042, { seg: 9, radial: 3 }), light);
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = Math.round(3 + drop * 10);
    for (let i = 0; i < n; i++) { const u = lerp(0.3, 1, i / (n - 1)), p = c.getPoint(u), s = i % 2 ? 1 : -1, yaw = a + drift * u + s * lerp(0.75, 0.5, u); leafAt(g, lf, (i + v) % 3 ? dark : light, [p.x, p.y, p.z], yaw, u < 0.45 ? 0.25 : lerp(-0.35, -0.95, u), lerp(1.08, 0.72, u), s * -0.25); }
  });
  for (let i = 0; i < 8; i++) { const a = i * 2.4 + 0.4, r = 0.02 + (i % 4) * 0.014; leafAt(g, lf, i % 3 ? dark : light, [Math.sin(a) * r, top + 0.012 + rnd(i) * 0.03, Math.cos(a) * r], a, lerp(0.35, 1.05, i / 7), lerp(1.15, 0.9, i / 7), 0.15); }
  mergeStatic(g);
  return piece("floorPlantTrailing", g, plain(undefined, 0.38, 0.38, 0.6));
}

/* ---------- reading lamp ---------- */
export function buildReadingLamp(): Piece {
  const g = new THREE.Group(), brass = mat("brass", "metal"), bx = -0.2, sx = 0.2;
  put(g, disc(0.15, 0.04, 0.016, 28, 0.15, 2), mat("cream", "satin"), { at: [bx, 0.02, 0] }); put(g, disc(0.028, 0.034, 0.01, 14, 0.02, 2), brass, { at: [bx, 0.055, 0] });
  // one clean crook from the foot over to the shade
  const path = [new THREE.Vector3(bx, 0.05, 0), new THREE.Vector3(bx, 0.7, 0)];
  for (let i = 0; i <= 16; i++) { const a = (i / 16) * PI; path.push(new THREE.Vector3(-Math.cos(a) * 0.2, 1.33 - (i > 8 ? 0.02 * (i - 8) / 8 : 0) + Math.sin(a) * 0.215, 0)); }
  put(g, sweep(Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * TAU) * 0.0105, Math.sin((i / 8) * TAU) * 0.0105] as P2), path), brass);
  put(g, disc(0.032, 0.036, 0.01, 14, 0.02, 2), brass, { at: [sx, 1.302, 0] });
  // pleated shade: outside and inside are one skin, open below
  const shade = mat("cream", "fabric").clone(); shade.name = "lampShade"; shade.emissive = new THREE.Color(C.apricot);
  const bulb = mat("cream", "matte").clone(); bulb.name = "lampBulb"; bulb.emissive = new THREE.Color(C.glowWarm);
  const pl = 22, zig = (a: number) => Math.abs(((a / TAU) * pl) % 1 - 0.5) * 2, off = new THREE.Color(C.cream), on = new THREE.Color(C.glowWarm);
  put(g, polar([[0.03, -0.03], [0.155, -0.185], [0.17, -0.188], [0.158, -0.13], [0.123, -0.055], [0.07, -0.008], [0.02, 0.006], [0, 0.006]], pl * 2, (a, i) => [i === 0 || i > 5 ? 1 : lerp(0.945, 1.02, zig(a)), 0]), shade, { at: [sx, 1.295, 0] });
  put(g, sph(0.04, 12, 8), bulb, { at: [sx, 1.17, 0], shadow: false });
  // pull cord with a wooden bead: the bit you want to touch
  put(g, cyl(0.0025, 0.0025, 0.13, 4), brass, { at: [sx + 0.085, 1.06, 0.05], shadow: false }); put(g, sph(0.015, 10, 8), mat("honey", "satin"), { at: [sx + 0.085, 0.99, 0.05] });
  mergeStatic(g);
  const set = (k: number) => { const q = clamp01(k); shade.color.lerpColors(off, on, q); shade.emissiveIntensity = q * 0.42; bulb.emissiveIntensity = q * 1.6; };
  set(0); g.userData.lightAt = [sx, 1.08, 0];
  return piece("readingLamp", g, plain(undefined, 0.76, 0.36, 1.56), set);
}
