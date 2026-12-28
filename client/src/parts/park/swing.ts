/* The garden swing: two seats side by side under a scalloped canopy. Hero piece of the park.
   Helpers used by the seesaw as well are exported from here. Geometry only from three.js and the shared kit. */
import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { atOnce } from "./types";
import { put, mat, cyl, torus, lathe, piece, mergeStatic, type Piece } from "../shared/kit";
import { stick } from "./seats";

type V3 = [number, number, number];
const UP = new THREE.Vector3(0, 1, 0);

/** Lay a shape that stands on y = 0 (a turned leg, a rope) from point a to point b. */
export function along(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, a: V3, b: V3): THREE.Mesh {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A).normalize();
  const mesh = put(parent, g, m, { at: a });
  mesh.quaternion.setFromUnitVectors(UP, d);
  return mesh;
}
export const dist = (a: V3, b: V3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

/** Turned timber: soft rounded ends, a gentle swell in the lower third, thinner at the top. */
export function turned(len: number, rb: number, rt: number, seg = 11): THREE.BufferGeometry {
  const e = Math.min(rb, rt) * 0.55;
  return lathe([[0, 0], [rb - e * 0.7, 0], [rb, e], [rb * 1.03, len * 0.22], [(rb + rt) / 2, len * 0.6], [rt, len - e], [rt - e * 0.7, len], [0, len]], seg);
}
/** A straight rope between two points, open ended. */
export function rope(parent: THREE.Object3D, m: THREE.Material, a: V3, b: V3, r = 0.021): THREE.Mesh {
  const len = dist(a, b);
  return along(parent, cyl(r, r, len, 6, true).clone().translate(0, len / 2, 0), m, a, b);
}
/** Flat outline with rounded edges, thickness along +Y, centred on y. */
export function slab(shape: THREE.Shape, thick: number, bevel: number, curve = 10, bseg = 3): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(thick - 2 * bevel, 0.001), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: bseg, curveSegments: curve });
  g.translate(0, 0, -(thick - 2 * bevel) / 2).rotateX(-Math.PI / 2);
  return toCreasedNormals(g, 0.75);
}
/** Plump cushion with square-ish corners: a super-ellipsoid, origin at its underside. */
export function cushion(w: number, h: number, d: number, sq = 0.42, seg = 20, rings = 6): THREE.BufferGeometry {
  const pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const g = new THREE.SphereGeometry(1, seg, rings), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), r = Math.hypot(p.getX(i), p.getZ(i)), a = Math.atan2(p.getZ(i), p.getX(i)), rr = Math.pow(r, 0.55);
    p.setXYZ(i, pw(Math.cos(a), sq) * rr * w / 2, pw(y, 0.8) * h / 2 + h / 2, pw(Math.sin(a), sq) * rr * d / 2);
  }
  g.computeVertexNormals();
  return g;
}

/* ---------- light helpers: round where it shows, nothing where it doesn't ---------- */
/** Drops the zero-area triangles that lathes leave on their axis. */
export function trim(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone(), p = g.attributes.position!, keep: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); if (b.cross(c).lengthSq() > 1e-14) keep.push(i, i + 1, i + 2); }
  const o = new THREE.BufferGeometry();
  for (const n of ["position", "normal", "uv"]) { const q = g.attributes[n]!, k = q.itemSize, v = new Float32Array(keep.length * k); keep.forEach((j, i) => { for (let m = 0; m < k; m++) v[i * k + m] = q.array[j * k + m]!; }); o.setAttribute(n, new THREE.BufferAttribute(v, k)); }
  return o;
}
/** Turned shape without waste on the axis. */
export const spun = (pts: [number, number][], seg: number) => trim(lathe(pts, seg));
/** Small ball in 20 triangles, shaded round: buds, knots, pegs, knobs. */
export function bead(r: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 0), p = g.attributes.position!, n = g.attributes.normal!, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
/** Collects triangles with their own normals. */
class Tris {
  p: number[] = []; n: number[] = [];
  add(a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3) { this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc); }
  quad(a: V3, b: V3, c: V3, d: V3, na: V3, nb: V3, nc: V3, nd: V3) { this.add(a, b, c, na, nb, nc); this.add(a, c, d, na, nc, nd); }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((this.p.length / 3) * 2), 2)); return g; }
}
/** Flat panel with a rounded edge made by one bevel and smooth normals; the faces stay perfectly flat. Outline in x, y, front +Z, centred on z.
    back: "round" rounds the back edge too, "flat" closes it, "none" leaves it open. */
export function soft(shape: THREE.Shape, thick: number, bevel: number, curve = 5, back: "round" | "flat" | "none" = "flat"): THREE.BufferGeometry {
  const q = shape.extractPoints(curve), t = new Tris(), zf = thick / 2, zb = -thick / 2, U: V3 = [0, 0, 1], D: V3 = [0, 0, -1];
  const clean = (l: THREE.Vector2[], cw: boolean) => { const o = l.filter((v, i) => v.distanceTo(l[(i + 1) % l.length]!) > 1e-5); return THREE.ShapeUtils.isClockWise(o) === cw ? o : o.reverse(); };
  const loops = [clean(q.shape, false), ...q.holes.map((h) => clean(h, true))], inner: THREE.Vector2[][] = [];
  for (const l of loops) {
    const N = l.length, en = l.map((a, i) => { const b = l[(i + 1) % N]!, k = Math.hypot(b.x - a.x, b.y - a.y); return new THREE.Vector2((b.y - a.y) / k, -(b.x - a.x) / k); });
    const vn = l.map((_, i) => { const a = en[(i + N - 1) % N]!, b = en[i]!, m = a.clone().add(b).normalize(); return { m, w: 1 / Math.max(0.55, m.dot(b)), smooth: a.dot(b) > 0.62 }; });
    const inn = l.map((a, i) => a.clone().addScaledVector(vn[i]!.m, -bevel * vn[i]!.w)); inner.push(inn);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, a = l[i]!, b = l[j]!, ia = inn[i]!, ib = inn[j]!, e = en[i]!, A = vn[i]!.smooth ? vn[i]!.m : e, B = vn[j]!.smooth ? vn[j]!.m : e;
      const na: V3 = [A.x, A.y, 0], nb: V3 = [B.x, B.y, 0], z1 = zf - bevel, z0 = back === "round" ? zb + bevel : zb;
      t.quad([a.x, a.y, z0], [b.x, b.y, z0], [b.x, b.y, z1], [a.x, a.y, z1], na, nb, nb, na);
      t.quad([a.x, a.y, z1], [b.x, b.y, z1], [ib.x, ib.y, zf], [ia.x, ia.y, zf], na, nb, U, U);
      if (back === "round") t.quad([ia.x, ia.y, zb], [ib.x, ib.y, zb], [b.x, b.y, z0], [a.x, a.y, z0], D, D, nb, na);
    }
  }
  const cap = (ls: THREE.Vector2[][], z: number, n: V3) => { const all = ls.flat(); for (const f of THREE.ShapeUtils.triangulateShape(ls[0]!, ls.slice(1))) { const [a, b, c] = (n[2] > 0 ? f : [f[0]!, f[2]!, f[1]!]).map((i) => all[i!]!) as [THREE.Vector2, THREE.Vector2, THREE.Vector2]; t.add([a.x, a.y, z], [b.x, b.y, z], [c.x, c.y, z], n, n, n); } };
  cap(inner, zf, U); if (back !== "none") cap(back === "round" ? inner : loops, zb, D);
  return t.geometry();
}
/** Same, lying flat: outline in x, z seen from above, rounded edge on top. */
export const softSlab = (shape: THREE.Shape, thick: number, bevel: number, curve = 5, back: "round" | "flat" | "none" = "flat") => soft(shape, thick, bevel, curve, back).rotateX(-Math.PI / 2);
export function roundRect(w: number, h: number, r: number, along = 0): THREE.Shape {
  const s = new THREE.Shape(), x = w / 2, y = h / 2, line = (x0: number, x1: number, yy: number) => { for (let i = 1; i <= along; i++) s.lineTo(x0 + ((x1 - x0) * i) / (along + 1), yy); s.lineTo(x1, yy); };
  s.moveTo(-x + r, -y); line(-x + r, x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); line(x - r, -x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}
/** Seat pad: rounded-square plan, full sides, a domed top. Origin at its underside. `squeeze` lets the piping follow the same outline. */
export function pad(w: number, h: number, d: number, seg = 20): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], e = 0.52, pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const rings: [number, number][] = [[0.93, 0], [1, 0.36], [0.95, 0.72], [0.66, 0.95]];
  for (const [k, y] of rings) for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push((pw(Math.cos(a)) * k * w) / 2, y * h, (pw(Math.sin(a)) * k * d) / 2); }
  pos.push(0, h, 0);
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) { const a = r * seg + i, b = r * seg + ((i + 1) % seg), c = a + seg, f = b + seg; idx.push(a, c, b, b, c, f); }
  for (let i = 0, o = (rings.length - 1) * seg; i < seg; i++) idx.push(o + i, rings.length * seg, o + ((i + 1) % seg));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** The piped seam that goes round a pad. */
export function piping(w: number, d: number, r: number, seg = 20): THREE.BufferGeometry {
  const pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.52);
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2; return new THREE.Vector3((pw(Math.cos(a)) * w) / 2, 0, (pw(Math.sin(a)) * d) / 2); }), true), seg, r, 3, true);
}
/** Laid rope of length `len` on +Y: four strands that wind round each other, seen through their flat sides. */
export function laid(len: number, r: number, lay = 0.075): THREE.BufferGeometry {
  const rows = Math.max(2, Math.round(len / lay)), pos: number[] = [], at = (i: number, j: number) => { const a = (j / 4) * Math.PI * 2 + i * 0.95; return [Math.cos(a) * r, (i / rows) * len, Math.sin(a) * r]; };
  for (let i = 0; i < rows; i++) for (let j = 0; j < 4; j++) { const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j); pos.push(...a, ...d, ...b, ...b, ...d, ...c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.computeVertexNormals();
  return g;
}
/** One length of an awning in a single piece of cloth: over the arch, round the edge and down into a scallop on both sides.
    arch(z) is the height, `puff` lifts (or sags, below 0) the middle between two seams, `flap` is the straight bit and `drop` the round bit. */
export function awningPanel(o: { w: number; half: number; arch: (z: number) => number; puff: number; flap: number; drop: number; rows?: number; cols?: number; thick?: number }): THREE.BufferGeometry {
  const t = new Tris(), rows = o.rows ?? 6, K = o.cols ?? 6, th = o.thick ?? 0.018, hw = o.w / 2, xs = [-hw, 0, hw], N = new THREE.Vector3();
  const zAt = (i: number) => Math.sin(((i / rows) * 2 - 1) * Math.PI * 0.42) / Math.sin(Math.PI * 0.42) * o.half, y = (z: number, k: number) => o.arch(z) + (k ? 0 : o.puff);
  const nor = (i: number, c: number): V3 => { const z = zAt(i), e = 0.02, s = (o.arch(Math.min(o.half, z + e)) - o.arch(Math.max(-o.half, z - e))) / (Math.min(o.half, z + e) - Math.max(-o.half, z - e)); N.set((c * o.puff * 1.5) / hw, 1, -s).normalize(); if (i === 0 || i === rows) N.add(new THREE.Vector3(0, 0, i ? 0.9 : -0.9)).normalize(); return [N.x, N.y, N.z]; };
  const P = (i: number, c: number): V3 => [xs[c + 1]!, y(zAt(i), c), zAt(i)];
  for (let i = 0; i < rows; i++) for (const c of [-1, 0]) t.quad(P(i, c), P(i + 1, c), P(i + 1, c + 1), P(i, c + 1), nor(i, c), nor(i + 1, c), nor(i + 1, c + 1), nor(i, c + 1));
  for (const f of [1, -1]) {
    const i0 = f > 0 ? rows : 0, e = y(o.half, 1), top = (j: number): V3 => { const u = (j / K) * 2 - 1; return [u * hw, e + o.puff * (1 - Math.abs(u)), f * o.half]; };
    const low = (j: number): V3 => { const a = Math.PI * (1 - j / K); return [Math.cos(a) * hw, e - o.flap - Math.sin(a) * o.drop, f * (o.half + 0.028)]; }, inn = (v: V3): V3 => [v[0], v[1], v[2] - f * th];
    const nt = (j: number): V3 => { const u = (j / K) * 2 - 1, a = nor(i0, 0), b = nor(i0, Math.sign(u)); return N.set(...a).lerp(new THREE.Vector3(...b), Math.abs(u)).normalize().toArray() as V3; }, no: V3 = [0, 0.12, f * 0.99], ni: V3 = [0, 0, -f], nd: V3 = [0, -1, 0];
    for (let j = 0; j < K; j++) { const [a, b] = f > 0 ? [j, j + 1] : [j + 1, j];
      t.quad(low(a), low(b), top(b), top(a), no, no, nt(b), nt(a)); t.quad(inn(low(b)), inn(low(a)), inn(top(a)), inn(top(b)), ni, ni, ni, ni); t.quad(inn(low(a)), inn(low(b)), low(b), low(a), nd, nd, nd, nd); }
  }
  return t.geometry();
}
/** The underside of a whole awning in one sheet, with a hem that closes both ends. */
export function awningLining(o: { w: number; half: number; arch: (z: number) => number; puff: number; rows?: number; thick?: number }): THREE.BufferGeometry {
  const t = new Tris(), n = o.rows ?? 6, th = o.thick ?? 0.018, x = o.w / 2, z = (i: number) => Math.sin(((i / n) * 2 - 1) * Math.PI * 0.42) / Math.sin(Math.PI * 0.42) * o.half, D: V3 = [0, -1, 0];
  for (let i = 0; i < n; i++) { const a = z(i), b = z(i + 1), ya = o.arch(a), yb = o.arch(b), low = Math.min(0, o.puff);
    t.quad([-x, ya - th + low, a], [x, ya - th + low, a], [x, yb - th + low, b], [-x, yb - th + low, b], D, D, D, D);
    for (const s of [1, -1]) { const S: V3 = [s, 0, 0], q: V3[] = [[s * x, ya - th * 1.6, a], [s * x, ya, a], [s * x, yb, b], [s * x, yb - th * 1.6, b]]; if (s < 0) q.reverse(); t.quad(q[0]!, q[1]!, q[2]!, q[3]!, S, S, S, S); } }
  return t.geometry();
}

const BEAM_Y = 2.12, PIVOT_Y = 1.985, SEAT_Y = 0.45, SEAT_X = 0.7, ROPE_X = 0.385, FRAME_X = 1.5;
const CAN = { half: 0.47, top: 2.56, drop: 0.24, w: 3.42, n: 9 };
/** How far it goes (radians): the back rail stays clear of the rider's back. */
const HIGH = 0.44, PACE = 2.45;
const arch = (z: number) => CAN.top - CAN.drop * Math.pow(Math.abs(z) / CAN.half, 1.9);
/** A straight dowel, open where it ends inside something else. */
const dowel = (len: number, rb: number, rt: number, seg = 8) => cyl(rt, rb, len, seg, true).clone().translate(0, len / 2, 0);
const ring = (r: number, t: number, seg = 10, rad = 4) => torus(r, t, rad, seg);

function canopy(g: THREE.Group) {
  const pw = CAN.w / CAN.n, cloth = mat("apricot", "fabric"), cream = mat("cream"), o = { half: CAN.half, arch: (z: number) => arch(z) + 0.011, puff: 0.026 };
  const panel = awningPanel({ ...o, w: pw, flap: 0.03, drop: 0.135, rows: 6, cols: 8 });
  for (let i = 0; i < CAN.n; i++) put(g, panel, i % 2 ? cream : cloth, { at: [-CAN.w / 2 + pw * (i + 0.5), 0, 0] });
  put(g, awningLining({ ...o, w: CAN.w }), cloth);
  // arched end ribs that carry the cloth
  const honey = mat("honey", "satin");
  const pts = Array.from({ length: 9 }, (_, i) => { const z = (-1 + i / 4) * (CAN.half - 0.02); return new THREE.Vector3(0, arch(z) - 0.034, z); });
  const rib = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.024, 5);
  for (const x of [-1, 1]) {
    put(g, rib, honey, { at: [x * FRAME_X, 0, 0] });
    put(g, bead(0.036), honey, { at: [x * FRAME_X, arch(CAN.half) - 0.03, CAN.half - 0.02] });
  }
}

function frame(g: THREE.Group) {
  const oak = mat("oak", "satin"), honey = mat("honey", "satin"), cream = mat("cream"), brass = mat("brass", "metal");
  // crossbeam with a rounded swell and end caps
  const L = 3.3;
  put(g, spun([[0.05, -L / 2], [0.078, -L / 2 + 0.03], [0.088, 0], [0.078, L / 2 - 0.03], [0.05, L / 2]], 12), honey, { at: [0, BEAM_Y, 0], rot: [0, 0, Math.PI / 2] });
  const boot = spun([[0.1, 0], [0.098, 0.138], [0.07, 0.158]], 11), foot0 = spun([[0.152, 0], [0.142, 0.03], [0.088, 0.042]], 13);
  const hub = spun([[0.06, -0.085], [0.12, -0.085], [0.142, -0.058], [0.142, 0.058], [0.12, 0.085], [0.06, 0.085]], 12), cap = spun([[0.053, -0.004], [0.04, 0.02], [0, 0.028]], 10);
  for (const s of [-1, 1]) {
    const x = s * FRAME_X;
    put(g, hub, cream, { at: [x, BEAM_Y, 0], rot: [0, 0, Math.PI / 2] });                       // the drum where both legs meet the beam
    put(g, ring(0.096, 0.013, 12, 3), brass, { at: [x + s * 0.086, BEAM_Y, 0], rot: [0, Math.PI / 2, 0], shadow: false });
    put(g, cap, brass, { at: [s * (L / 2), BEAM_Y, 0], rot: [0, 0, -s * Math.PI / 2], shadow: false });
    along(g, dowel(CAN.top - BEAM_Y - 0.12, 0.045, 0.034), honey, [x, BEAM_Y + 0.1, 0], [x, CAN.top, 0]); // king post up to the canopy
    for (const f of [-1, 1]) {
      const top: V3 = [x, BEAM_Y - 0.02, f * 0.05], foot: V3 = [x + s * 0.1, 0.03, f * 0.86], len = dist(top, foot);
      along(g, spun([[0.079, 0.1], [0.081, len * 0.22], [0.07, len * 0.6], [0.058, len - 0.03]], 10), oak, foot, top);
      along(g, boot, cream, foot, top); put(g, foot0, cream, { at: [foot[0], 0, foot[2]] });     // cream boot on the leg, round pad on the lawn
      const at = (k: number): V3 => [foot[0] + (top[0] - foot[0]) * k, foot[1] + (top[1] - foot[1]) * k, foot[2] + (top[2] - foot[2]) * k];
      along(g, ring(0.082, 0.0125, 11, 3).clone().rotateX(Math.PI / 2), brass, at(0.083), top).castShadow = false;
    }
    // cross brace between the two legs of one A, pegged with brass
    const k = 0.36, y = 0.03 + (BEAM_Y - 0.05) * k, z = 0.86 + (0.05 - 0.86) * k, bx = x + s * 0.1 * (1 - k);
    put(g, stick(0.07, 0.1, z * 2 + 0.2, 0.026), honey, { at: [bx, y, 0] });
    for (const f of [-1, 1]) put(g, bead(0.023), brass, { at: [bx + s * 0.034, y, f * z], scale: [0.6, 1, 1], shadow: false });
  }
  // eye bolts under the beam
  for (const s of [-1, 1]) for (const r of [-1, 1]) {
    const x = s * SEAT_X + r * ROPE_X;
    put(g, cyl(0.096, 0.096, 0.03, 10, true), brass, { at: [x, BEAM_Y, 0], rot: [0, 0, Math.PI / 2], shadow: false });
    put(g, cyl(0.016, 0.02, 0.03, 5, true), brass, { at: [x, BEAM_Y - 0.1, 0], shadow: false });
  }
}

function seat(cloth: THREE.Material): THREE.Group {
  const g = new THREE.Group(), honey = mat("honey", "satin"), cream = mat("cream"), brass = mat("brass", "metal");
  const y0 = SEAT_Y - PIVOT_Y, w = 0.9, bow = 0.05, py = y0 - 0.052; // y0: seat surface, seen from the pivot
  const cy = (x: number) => bow * Math.pow(Math.abs(x) / (w / 2), 2.2);
  // smiling plank with round corners and a soft edge all round
  const plank = softSlab(roundRect(w, 0.42, 0.1, 4), 0.055, 0.02, 3, "flat"), p = plank.attributes.position!, nn = plank.attributes.normal!, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = (cy(x + 0.01) - cy(x - 0.01)) / 0.02; p.setY(i, p.getY(i) + cy(x) - 0.0275); v.fromBufferAttribute(nn, i); v.x -= k * v.y; v.normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
  put(g, plank, honey, { at: [0, py, 0] });
  // plump pad with an apricot piped seam and one button
  put(g, pad(0.6, 0.086, 0.36, 16), cream, { at: [0, py - 0.004, 0.005] }); put(g, piping(0.608, 0.368, 0.0115, 18), cloth, { at: [0, py + 0.024, 0.005], shadow: false });
  put(g, bead(0.024), cloth, { at: [0, py + 0.08, 0.005], scale: [1, 0.45, 1], shadow: false });
  // low back: two stiles and a curved rail
  for (const x of [-1, 1]) along(g, dowel(0.27, 0.02, 0.017, 7), honey, [x * 0.27, py - 0.01, -0.165], [x * 0.285, py + 0.26, -0.215]);
  const arc = new THREE.CatmullRomCurve3([-0.37, -0.19, 0, 0.19, 0.37].map((x) => new THREE.Vector3(x, 0.02 * Math.cos((x / 0.36) * 1.5), -0.245 + 0.05 * (x / 0.36) ** 2)));
  const rail = new THREE.TubeGeometry(arc, 7, 0.03, 6), rp = rail.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rp.count; i++) { const x = Math.max(-0.36, Math.min(0.36, rp.getX(i))), c = 0.02 * Math.cos((x / 0.36) * 1.5); rp.setY(i, c + (rp.getY(i) - c) * 1.75); }
  rail.computeVertexNormals();
  put(g, rail, honey, { at: [0, py + 0.265, 0.012] });
  for (const x of [-1, 1]) put(g, bead(0.034), honey, { at: [x * 0.364, py + 0.267, -0.182], scale: [0.7, 1.75, 1] });
  // laid ropes: one down to a ring, then a pair to the front and back corners, knotted under the plank
  const upper = laid(1.09, 0.025, 0.092), pair = laid(dist([0, y0 + 0.4, 0.018], [0, py + 0.03, 0.15]), 0.0205, 0.092), grip = spun([[0.022, 0], [0.038, 0.018], [0.038, 0.182], [0.022, 0.2]], 8), ferrule = spun([[0.033, 0.002], [0.031, 0.052], [0.02, 0.056]], 7);
  for (const x of [-1, 1]) {
    const X = x * ROPE_X;
    put(g, ring(0.032, 0.0115, 8, 3), brass, { at: [X, -0.012, 0], shadow: false });
    put(g, upper, cream, { at: [X, y0 + 0.43, 0] });
    put(g, ferrule, brass, { at: [X, -0.085, 0], shadow: false }); put(g, ferrule, brass, { at: [X, y0 + 0.442, 0], shadow: false });
    put(g, ring(0.036, 0.013, 8, 3), brass, { at: [X, y0 + 0.41, 0], rot: [0, Math.PI / 2, 0], shadow: false });
    for (const z of [-0.15, 0.15]) {
      along(g, pair, cream, [X, py + cy(X), z], [X, y0 + 0.4, Math.sign(z) * 0.018]);
      put(g, spun([[0.034, 0.002], [0.02, 0.014]], 8), brass, { at: [X, py + cy(X) - 0.002, z], shadow: false });
      put(g, bead(0.034), cream, { at: [X, py - 0.025, z], shadow: false });
    }
    put(g, grip, cloth, { at: [X, y0 + 0.5, 0] }); // soft grip where the hands hold
  }
  return g;
}

/** One pointed leaf, folded along its middle, lying along +Z with its stalk at the origin. */
export function leafGeo(l: number, w: number): THREE.BufferGeometry {
  const q = [[0, 0, 0], [w * 0.4, 0.05 * l, l * 0.18], [w * 0.5, 0.08 * l, l * 0.45], [w * 0.26, 0.04 * l, l * 0.8], [0, -0.05 * l, l], [-w * 0.26, 0.04 * l, l * 0.8], [-w * 0.5, 0.08 * l, l * 0.45], [-w * 0.4, 0.05 * l, l * 0.18], [0, 0, l * 0.5]];
  const pos: number[] = [], idx: number[] = [], g = new THREE.BufferGeometry();
  // a second skin a hair below, facing down: no double-sided material needed
  for (const side of [0, 1]) { for (const v of q) pos.push(v[0]!, v[1]! - side * 0.004, v[2]!); for (let i = 0; i < 8; i++) { const a = i, b = (i + 1) % 8; if (side) idx.push(9 + a, 9 + b, 17); else idx.push(b, a, 8); } }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(36).fill(0), 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** The same leaf in four facets a side, for places with many of them. */
export function leafLite(l: number, w: number): THREE.BufferGeometry {
  const q = [[0, 0, 0], [w * 0.5, 0.06 * l, l * 0.36], [0, -0.05 * l, l], [-w * 0.5, 0.06 * l, l * 0.36], [0, 0, l * 0.42]], pos: number[] = [], nor: number[] = [], idx: number[] = [], g = new THREE.BufferGeometry();
  for (const s of [1, -1]) { q.forEach((v, i) => { pos.push(v[0]!, v[1]! - (s < 0 ? 0.004 : 0), v[2]!); const x = i === 1 ? -0.45 : i === 3 ? 0.45 : 0, z = i === 2 ? 0.3 : i === 0 ? -0.2 : 0, k = Math.hypot(x, 1, z); nor.push((s * x) / k, s / k, (s * z) / k); }); const o = s > 0 ? 0 : 5; for (let i = 0; i < 4; i++) s > 0 ? idx.push(o + ((i + 1) % 4), o + i, o + 4) : idx.push(o + i, o + ((i + 1) % 4), o + 4); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(20), 2)); g.setIndex(idx);
  return g;
}
/** Climbing jasmine: winds up a leg, round the hub and up the king post to the canopy. Stays clear of the ropes. */
function vine(g: THREE.Group, s: number) {
  const green = mat("leaf"), cream = mat("cream"), x0 = s * (FRAME_X + 0.1), pts: THREE.Vector3[] = [], leaf = leafLite(0.165, 0.15), turns = 3.1;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= 34; i++) {
    const k = i / 34, a = k * turns * Math.PI * 2 + 0.6, r = 0.092 - 0.012 * k, c = new THREE.Vector3(x0 + (s * FRAME_X - x0) * k, 0.12 + (BEAM_Y - 0.2) * k, 0.83 + (0.09 - 0.83) * k);
    const n = new THREE.Vector3(Math.cos(a), 0.2 * Math.sin(a), Math.sin(a)); pts.push(c.clone().addScaledVector(n, r)); out.push(n);
  }
  for (let i = 1; i <= 5; i++) { const k = i / 5, a = 1.2 + k * 5.2, n = new THREE.Vector3(s * 0.75, Math.sin(a), Math.cos(a)); pts.push(new THREE.Vector3(s * (FRAME_X - 0.13 - 0.1 * k), BEAM_Y, 0).addScaledVector(n, 0.1)); out.push(n); }
  for (let i = 1; i <= 7; i++) { const k = i / 7, a = 2.4 + k * 7, n = new THREE.Vector3(Math.cos(a), -0.1 - 0.5 * k, Math.sin(a)); pts.push(new THREE.Vector3(s * FRAME_X, BEAM_Y + 0.12 + 0.12 * k, 0).addScaledVector(n, 0.06 + 0.1 * (1 - k))); out.push(n); }
  put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.014, 3), green);
  pts.forEach((p, i) => {
    if (i < 3) return;
    const many = i > 28 ? 3 : i > 20 ? 2 : i % 3 === 0 ? 3 : i % 3 === 1 ? 1 : 0;      // thick at the top, airy tufts lower down
    for (let j = 0; j < many; j++) {
      const n = out[i]!.clone().add(new THREE.Vector3(rnd() - 0.5, i > 24 ? -0.3 - 0.3 * rnd() : rnd() * 0.7 - 0.15, rnd() - 0.5).multiplyScalar(1.3)).normalize();
      const m = put(g, leaf, green, { at: [p.x, p.y, p.z], scale: 0.75 + rnd() * 0.5 });
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); m.rotateZ((rnd() - 0.5) * 1.2);
    }
    if (i % 6 === 3) for (const [q, dy] of [[0, 0.03], [1, -0.02], [-1, -0.025]] as const) { // little three-ball blossoms
      const side = new THREE.Vector3(-out[i]!.z, 0, out[i]!.x).normalize(), c = p.clone().addScaledVector(out[i]!, 0.07).addScaledVector(side, q * 0.034);
      put(g, bead(0.038), cream, { at: [c.x, c.y + dy, c.z], shadow: false });
    }
  });
}

/** Two-seat garden swing. Both riders look +Z. animate(k, t): k is how high it goes, 0 hangs still; userData.side = how much of it each seat takes. */
export function buildSwing(): Piece { return atOnce(growSwing()); }
/** The same in short steps. */
export function* growSwing(): Generator<void, Piece> {
  const g = new THREE.Group();
  frame(g); canopy(g); vine(g, -1);
  const mounts: Record<string, THREE.Object3D> = {}, sides: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const m = seat(mat("apricot", "fabric")), id = s < 0 ? "l" : "r";
    mergeStatic(m);
    m.name = `mv-swing-${id}`; m.position.set(s * SEAT_X, PIVOT_Y, 0);
    const o = new THREE.Object3D(); o.position.set(0, SEAT_Y - PIVOT_Y + 0.012, 0.01); m.add(o); mounts[`swing-${id}`] = o;
    g.add(m); sides.push(m);
  }
  yield;
  mergeStatic(g);
  g.userData.mounts = mounts;
  const side = (g.userData.side = [1, 1]) as number[];
  const seatAt = (s: number, name: string) => ({ name, at: [s * SEAT_X, SEAT_Y + 0.012, 0.01] as V3, facing: 0, pose: "sit" as const, approach: [s * SEAT_X, 1.8] as [number, number] });
  return piece("swing", g, { label: "鞦韆", footprint: [3.5, 3.0], height: 2.6, anchors: [seatAt(-1, "swing-l"), seatAt(1, "swing-r")] }, (k, t) => {
    sides[0]!.rotation.x = -HIGH * k * side[0]! * Math.sin(t * PACE);
    sides[1]!.rotation.x = -HIGH * k * side[1]! * Math.sin(t * PACE - 0.85);
  });
}
