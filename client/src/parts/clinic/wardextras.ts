/* 病床房 extras: nurse station and stool, treatment trolley, privacy curtain, bedside cabinet,
   visitor stool, coat hooks, laundry cart. Origin = floor centre, front faces +Z. */
import * as THREE from "three";
import { C, mat, mergeStatic, piece, put, type Piece } from "../shared/kit";
import { fit } from "./fit";

/* ------------------------------------------------------------------ shape tools */
type P2 = [number, number];
type P3 = [number, number, number];
interface LoopPt { x: number; z: number; nx: number; nz: number }
const { PI, sin, cos, hypot } = Math;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { const k = clamp01(t); return k * k * (3 - 2 * k); };

class Mb {
  p: number[] = []; n: number[] = []; i: number[] = [];
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number) { this.p.push(x, y, z); this.n.push(nx, ny, nz); return this.p.length / 3 - 1; }
  q(a: number, b: number, c: number, d: number) { this.i.push(a, b, c, a, c, d); }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((this.p.length / 3) * 2), 2));
    g.setIndex(this.i);
    return g;
  }
}
/** Closed outline in the floor plane, any winding; long edges keep flat normals, short arc edges get round ones. */
function mkLoop(pts: P2[]): LoopPt[] {
  let area = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!; area += p[0] * q[1] - q[0] * p[1]; });
  const s = area < 0 ? [...pts].reverse() : pts, m = s.length;
  return s.map((p, i) => {
    let nx = 0, nz = 0;
    for (const [a, b] of [[s[(i + m - 1) % m]!, p], [p, s[(i + 1) % m]!]] as const) { const dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz); nx += dz * l; nz -= dx * l; }
    const l = hypot(nx, nz) || 1;
    return { x: p[0], z: p[1], nx: nx / l, nz: nz / l };
  });
}
/** Circle (or oval) of radius 0: the profile offsets are then the radii. */
const circ = (seg: number, sx = 1, sz = 1): LoopPt[] => Array.from({ length: seg }, (_, i) => { const a = (i / seg) * PI * 2; return { x: 0, z: 0, nx: cos(a) * sx, nz: sin(a) * sz }; });
/** Rounded rectangle; r may be one radius or four: (+x+z), (-x+z), (-x-z), (+x-z). */
function rr(w: number, d: number, r: number | [number, number, number, number], most = 4, cx = 0, cz = 0): P2[] {
  const rs = typeof r === "number" ? [r, r, r, r] : r, out: P2[] = [];
  ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).forEach(([sx, sz], c) => {
    const q = rs[c]!, seg = fit(q, most, PI / 2);
    for (let i = 0; i <= seg; i++) { const a = (c + i / seg) * PI / 2; out.push([cx + sx * (w / 2 - q) + q * cos(a), cz + sz * (d / 2 - q) + q * sin(a)]); }
  });
  return out;
}
/** Runs a profile [offset, y] around an outline, like a lathe for any plan. Profile goes from bottom outside, up, over to the inside. */
function sweep(loop: LoopPt[], prof: P2[], cap0 = true, cap1 = true): THREE.BufferGeometry {
  const b = new Mb(), m = loop.length, segs = prof.slice(1).map((q, j) => { const p = prof[j]!, dx = q[0] - p[0], dy = q[1] - p[1], l = hypot(dx, dy) || 1e-6; return { x: dy / l, y: -dx / l, w: l * l }; });
  const ends = [cap0 ? { x: 0, y: -1, w: 1e3 } : null, cap1 ? { x: 0, y: 1, w: 1e3 } : null];
  const nor = (s: { x: number; y: number; w: number }, t: { x: number; y: number; w: number } | null | undefined) => {
    if (!t || s.x * t.x + s.y * t.y < 0.3) return [s.x, s.y];
    const x = s.x * s.w + t.x * t.w, y = s.y * s.w + t.y * t.w, l = hypot(x, y) || 1; return [x / l, y / l];
  };
  segs.forEach((s, j) => {
    const na = nor(s, j ? segs[j - 1] : ends[0]), nb = nor(s, j < segs.length - 1 ? segs[j + 1] : ends[1]), base = b.p.length / 3;
    for (const [k, nn] of [[j, na], [j + 1, nb]] as const) for (const q of loop) { const l = hypot(q.nx, q.nz) || 1; b.v(q.x + q.nx * prof[k]![0], prof[k]![1], q.z + q.nz * prof[k]![0], (q.nx / l) * nn[0]!, nn[1]!, (q.nz / l) * nn[0]!); }
    for (let i = 0; i < m; i++) { const i2 = (i + 1) % m; b.q(base + i, base + m + i, base + m + i2, base + i2); }
  });
  [cap0, cap1].forEach((on, e) => {
    if (!on) return;
    const [o, y] = prof[e ? prof.length - 1 : 0]!, c = loop.map((q) => new THREE.Vector2(q.x + q.nx * o, q.z + q.nz * o)), base = b.p.length / 3;
    c.forEach((q) => b.v(q.x, y, q.y, 0, e ? 1 : -1, 0));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(c, []) as [number, number, number][]) { if (e) b.i.push(base + i, base + k, base + j); else b.i.push(base + i, base + j, base + k); }
  });
  return b.geo();
}
/** Profile of a slab with a soft edge. */
const edge = (h: number, r: number, y = 0): P2[] => [[-r, y], [0, y + r], [0, y + h - r], [-r, y + h]];
const slab = (pts: P2[], h: number, r: number, y = 0) => sweep(mkLoop(pts), edge(h, r, y));
/** Turned shape from [radius, y] points, with crisp flats and soft edges. */
const turn = (prof: P2[], seg = 16, cap0 = true, cap1 = true) => sweep(circ(fit(Math.max(...prof.map((p) => p[0])), seg)), prof, cap0, cap1);
/** Plate that stands upright: outline in x and up, back at z = 0, front at z = depth. */
const face = (pts: P2[], depth: number, r: number) => slab(pts.map(([x, u]) => [x, -u] as P2), depth, r).rotateX(PI / 2);
/** Like slab / face, for things that lie on another surface: no hidden side. */
const pad = (pts: P2[], h: number, r: number, y = 0) => sweep(mkLoop(pts), [[0, y], [0, y + h - r], [-r, y + h]], false);
const plate = (pts: P2[], depth: number, r: number) => pad(pts.map(([x, u]) => [x, -u] as P2), depth, r).rotateX(PI / 2);
/** Thin raised picture (heart, cross, sheet of paper) with a sloping edge. */
const decal = (pts: P2[], h: number, r = h * 0.6) => sweep(mkLoop(pts.map(([x, u]) => [x, -u] as P2)), [[0, 0], [-r, h]], false).rotateX(PI / 2);
/** Low-cost box with a round-looking edge (44 triangles). */
const bevs = new Map<string, THREE.BufferGeometry>();
function bev(w: number, h: number, d: number, r = 0.01): THREE.BufferGeometry {
  const key = [w, h, d, r].join(), hit = bevs.get(key);
  if (hit) return hit;
  const b = new Mb(), H = [w / 2, h / 2, d / 2], id = new Map<string, number>(), sg = [-1, 1];
  const e = Math.min(r, w / 2.05, h / 2.05, d / 2.05);
  for (const x of sg) for (const y of sg) for (const z of sg) for (let a = 0; a < 3; a++) {
    const s = [x, y, z], p = s.map((q, k) => q * (H[k]! - (k === a ? 0 : e))), n = s.map((q, k) => (k === a ? q : 0));
    id.set([x, y, z, a].join(), b.v(p[0]!, p[1]!, p[2]!, n[0]!, n[1]!, n[2]!));
  }
  const tri = (i: number, j: number, k: number) => {
    const V = (q: number) => new THREE.Vector3(b.p[q * 3], b.p[q * 3 + 1], b.p[q * 3 + 2]), A = V(i), B = V(j), D = V(k);
    const nn = B.clone().sub(A).cross(D.clone().sub(A));
    if (nn.x * (b.n[i * 3]! + b.n[j * 3]! + b.n[k * 3]!) + nn.y * (b.n[i * 3 + 1]! + b.n[j * 3 + 1]! + b.n[k * 3 + 1]!) + nn.z * (b.n[i * 3 + 2]! + b.n[j * 3 + 2]! + b.n[k * 3 + 2]!) < 0) b.i.push(i, k, j); else b.i.push(i, j, k);
  };
  const quad = (p: number, q: number, s: number, t: number) => { tri(p, q, s); tri(p, s, t); };
  const at = (s: number[], a: number) => id.get([...s, a].join())!;
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    const S = (sa: number, su: number, sv: number) => { const s = [0, 0, 0]; s[a] = sa; s[u] = su; s[v] = sv; return s; };
    for (const s of sg) quad(at(S(s, -1, -1), a), at(S(s, 1, -1), a), at(S(s, 1, 1), a), at(S(s, -1, 1), a));
    for (const su of sg) for (const sv of sg) quad(at(S(-1, su, sv), u), at(S(1, su, sv), u), at(S(1, su, sv), v), at(S(-1, su, sv), v));
  }
  for (const x of sg) for (const y of sg) for (const z of sg) tri(at([x, y, z], 0), at([x, y, z], 1), at([x, y, z], 2));
  const g = b.geo(); bevs.set(key, g); return g;
}
/** Rounds the corners of a line; straight runs stay one segment long. */
function fillet(pts: P3[], r: number, seg = 4, closed = false): P3[] {
  const V = pts.map((p) => new THREE.Vector3(...p)), out: P3[] = [], m = V.length;
  V.forEach((c, i) => {
    if (!closed && (i === 0 || i === m - 1)) { out.push([c.x, c.y, c.z]); return; }
    const a = V[(i + m - 1) % m]!, b = V[(i + 1) % m]!, da = a.clone().sub(c), db = b.clone().sub(c), k = Math.min(r, da.length() / 2.01, db.length() / 2.01);
    const p = c.clone().add(da.setLength(k)), q = c.clone().add(db.setLength(k));
    for (let s = 0; s <= seg; s++) { const t = s / seg; out.push([0, 1, 2].map((ax) => (1 - t) ** 2 * p.getComponent(ax) + 2 * t * (1 - t) * c.getComponent(ax) + t * t * q.getComponent(ax)) as P3); }
  });
  return out;
}
/** Smooth line through a few points. */
const S = (pts: P3[], n = 15) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))).getPoints(n).map((p) => [p.x, p.y, p.z] as P3);
/** Bent tube along points; r may change along the way. */
function tube(pts: P3[], r: number | ((t: number) => number), rad = 8, closed = false, caps = true): THREE.BufferGeometry {
  rad = fit(typeof r === "number" ? r : Math.max(r(0), r(0.5), r(1)), rad);
  const V = pts.map((p) => new THREE.Vector3(...p)), m = V.length, b = new Mb();
  const T = V.map((_, i) => { const a = closed ? V[(i + m - 1) % m]! : V[Math.max(0, i - 1)]!, c = closed ? V[(i + 1) % m]! : V[Math.min(m - 1, i + 1)]!; const d1 = V[i]!.clone().sub(a), d2 = c.clone().sub(V[i]!); if (d1.lengthSq() > 0) d1.normalize(); if (d2.lengthSq() > 0) d2.normalize(); return d1.add(d2).normalize(); });
  let u = new THREE.Vector3(0, 1, 0); if (Math.abs(T[0]!.y) > 0.9) u.set(1, 0, 0);
  const R = (i: number) => (typeof r === "number" ? r : r(i / (m - 1)));
  V.forEach((c, i) => {
    u = u.clone().addScaledVector(T[i]!, -u.dot(T[i]!)).normalize(); const w = T[i]!.clone().cross(u);
    for (let j = 0; j < rad; j++) { const a = (j / rad) * PI * 2, n = u.clone().multiplyScalar(cos(a)).addScaledVector(w, sin(a)); b.v(c.x + n.x * R(i), c.y + n.y * R(i), c.z + n.z * R(i), n.x, n.y, n.z); }
  });
  for (let i = 0; i < (closed ? m : m - 1); i++) for (let j = 0; j < rad; j++) { const i2 = (i + 1) % m, j2 = (j + 1) % rad; b.q(i * rad + j, i * rad + j2, i2 * rad + j2, i2 * rad + j); }
  if (!closed && caps) for (const e of [0, m - 1]) {
    const t = T[e]!.clone().multiplyScalar(e ? 1 : -1), base = b.p.length / 3;
    for (let j = 0; j < rad; j++) b.v(b.p[(e * rad + j) * 3]!, b.p[(e * rad + j) * 3 + 1]!, b.p[(e * rad + j) * 3 + 2]!, t.x, t.y, t.z);
    for (let j = 1; j < rad - 1; j++) if (e) b.i.push(base, base + j, base + j + 1); else b.i.push(base, base + j + 1, base + j);
  }
  return b.geo();
}
/** Free surface f(u, v) with smooth normals; u may be closed. Outside = (d/du) x (d/dv), or the other way with flip. */
function grid(nu: number, nv: number, f: (u: number, v: number) => P3, closeU = false, flip = false): THREE.BufferGeometry {
  const b = new Mb(), w = closeU ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < w; i++) b.v(...f(i / nu, j / nv), 0, 1, 0);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const i2 = (i + 1) % w, A = j * w + i, B = j * w + i2, D = B + w, E = A + w; if (flip) b.q(A, E, D, B); else b.q(A, B, D, E); }
  const g = b.geo(); g.computeVertexNormals(); return g;
}
/** Ribbon with thickness along an open 2D line, as an outline with round ends. */
function ribbon(path: P2[], t: number, capSeg = 3): P2[] {
  const m = path.length, N = path.map((_, i) => { const a = path[Math.max(0, i - 1)]!, c = path[Math.min(m - 1, i + 1)]!, l = hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / l, -(c[0] - a[0]) / l] as P2; });
  const out: P2[] = path.map((p, i) => [p[0] + N[i]![0] * t / 2, p[1] + N[i]![1] * t / 2]);
  const cap = (i: number, sgn: number) => { for (let k = 1; k < capSeg; k++) { const a = (k / capSeg) * PI, n = N[i]!; const tx = -n[1], tz = n[0]; out.push([path[i]![0] + (sgn * n[0] * cos(a) + sgn * tx * sin(a)) * t / 2, path[i]![1] + (sgn * n[1] * cos(a) + sgn * tz * sin(a)) * t / 2]); } };
  cap(m - 1, 1);
  for (let i = m - 1; i >= 0; i--) out.push([path[i]![0] - N[i]![0] * t / 2, path[i]![1] - N[i]![1] * t / 2]);
  cap(0, -1);
  return out;
}
const heart = (s: number, m = 20): P2[] => Array.from({ length: m }, (_, i) => { const t = ((i + 0.0) / m) * PI * 2; return [(16 * sin(t) ** 3) * s / 32, (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t) + 2.5) * s / 32]; });
const cross = (s: number, a: number, r: number): P2[] => fillet(([[a, a], [a, s], [-a, s], [-a, a], [-s, a], [-s, -a], [-a, -a], [-a, -s], [a, -s], [a, -a], [s, -a], [s, a]] as P2[]).map(([x, y]) => [x, y, 0] as P3), r, 2, true).map(([x, y]) => [x, y]);
const disc = (r: number, most = 20, cx = 0, cy = 0, seg = fit(r, most)): P2[] => Array.from({ length: seg }, (_, i) => [cx + r * cos((i / seg) * PI * 2), cy + r * sin((i / seg) * PI * 2)]);
const group = (parent: THREE.Object3D, at: P3 = [0, 0, 0], ry = 0, name = "") => { const g = new THREE.Group(); g.position.set(...at); g.rotation.y = ry; g.name = name; parent.add(g); return g; };

/** Castor with a bent fork, trailing wheel. y = where its stem meets the frame. */
function castor(g: THREE.Object3D, x: number, z: number, y: number, r = 0.032, yaw = 0, wheel = mat("charcoal", "satin"), fork = mat("steel", "metal")) {
  const c = group(g, [x, 0, z], yaw), w = r * 0.8, top = Math.min(y - 0.004, r * 2.35);
  put(c, sweep(circ(11), [[r * 0.86, -w / 2], [r, 0], [r * 0.86, w / 2]]), wheel, { at: [0, r, -r * 0.45], rot: [0, 0, PI / 2] });
  const a = w / 2 + r * 0.24;
  put(c, sweep(mkLoop(ribbon([[-a, -r * 0.95], [-a, -top + r * 0.12], [a, -top + r * 0.12], [a, -r * 0.95]], r * 0.24, 1)), [[0, -r * 0.28], [0, r * 0.28]]).rotateX(PI / 2), fork, { at: [0, 0, -r * 0.22] });
  if (y > top + 0.002) put(c, turn([[r * 0.36, top - 0.006], [r * 0.36, y]], 7, false, false), fork);
}
/** Folded towel: a strip that really folds back on itself. Folds look towards +Z and -Z. */
function towel(w: number, d: number, layers = 3, t = 0.018): THREE.BufferGeometry {
  const p: P2[] = [], gap = t * 1.12;
  for (let i = 0; i < layers; i++) {
    const s = i % 2 ? -1 : 1, y = t / 2 + i * gap;
    p.push([-s * d / 2, y], [s * d / 2, y]);
    if (i < layers - 1) for (const a of [-0.5, 0, 0.5]) p.push([s * (d / 2 + cos(a * PI / 1.6) * gap * 0.5), y + gap / 2 + sin(a * PI / 1.6) * gap * 0.5]);
  }
  // outline lives in (z, up); stand it up and turn it so that the strip's width runs along x
  return sweep(mkLoop(ribbon(p, t, 2).map(([z, y]) => [z, -y])), [[0, -w / 2], [0, w / 2]]).rotateX(PI / 2).rotateY(-PI / 2);
}

/* ------------------------------------------------------------------ 1. nurse station */
function heartPath(x: CanvasRenderingContext2D, cx: number, cy: number, s: number, fill: string) {
  x.fillStyle = fill; x.beginPath(); heart(s, 40).forEach(([a, b], i) => (i ? x.lineTo(cx + a, cy - b) : x.moveTo(cx + a, cy - b))); x.closePath(); x.fill();
}
function bedListTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = 320;
  const x = cv.getContext("2d")!, font = "'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
  const box = (a: number, b: number, w: number, h: number, r: number, f: string) => { x.fillStyle = f; x.beginPath(); x.roundRect(a, b, w, h, r); x.fill(); };
  x.fillStyle = C.cream; x.fillRect(0, 0, 512, 320);
  box(0, 0, 512, 62, 0, C.pine);
  heartPath(x, 44, 32, 34, C.blush);
  x.fillStyle = C.porcelain; x.font = `700 32px ${font}`; x.textBaseline = "middle"; x.fillText("病床一覽", 76, 33);
  const bed = (y: number, n: string, col: string, dark: string, full: number) => {
    box(22, y, 468, 108, 26, C.porcelain);
    // bed seen from the side: head board, mattress, pillow, sleeper's round head, blanket
    box(46, y + 24, 14, 66, 7, C.oak); box(182, y + 46, 12, 44, 6, C.oak); box(52, y + 66, 136, 12, 6, C.oak);
    box(62, y + 48, 40, 20, 10, C.linen); box(92, y + 42, 90, 26, 13, col); heartPath(x, 137, y + 54, 17, C.porcelain);
    x.fillStyle = C.blush; x.beginPath(); x.arc(82, y + 40, 14, 0, PI * 2); x.fill();
    x.fillStyle = C.charcoal; x.font = `700 38px ${font}`; x.fillText(n, 222, y + 56);
    for (let i = 0; i < 3; i++) heartPath(x, 346 + i * 50, y + 54, 40, i < full ? dark : C.linen);
  };
  bed(76, "一床", C.sky, C.rose, 3); bed(198, "二床", C.sage, C.rose, 2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** Line of the station's front: two short sides, two big corners, the front. off = distance outwards. */
function deskLine(X: number, Z: number, R: number, zEnd: number, off: number, ribs = 0, depth = 0): P2[] {
  const s1 = Z - R - zEnd, arc = (PI / 2) * R, s2 = 2 * (X - R), L = 2 * s1 + 2 * arc + s2;
  const at = (s: number, o: number): P2 => {
    if (s < s1) return [-X - o, zEnd + s];
    if (s < s1 + arc) { const a = PI - (s - s1) / R; return [-(X - R) + cos(a) * (R + o), Z - R + sin(a) * (R + o)]; }
    if (s < s1 + arc + s2) return [-(X - R) + s - s1 - arc, Z + o];
    if (s < s1 + 2 * arc + s2) { const a = PI / 2 - (s - s1 - arc - s2) / R; return [X - R + cos(a) * (R + o), Z - R + sin(a) * (R + o)]; }
    return [X + o, zEnd + L - s];
  };
  if (ribs) return Array.from({ length: ribs * 3 + 1 }, (_, i) => at((i / 3 / ribs) * L * 0.99999, off + depth * (i % 3 ? 0 : -1)));
  const ss = [0]; for (let i = 0; i <= 7; i++) ss.push(s1 + (i / 7) * arc); for (let i = 0; i <= 7; i++) ss.push(s1 + arc + s2 + (i / 7) * arc); ss.push(L);
  return ss.map((s) => at(s, off));
}
/** Closed outline between an outer and an inner line, with round ends. */
function band(outer: P2[], inner: P2[]): P2[] {
  const end = (a: P2, b: P2): P2[] => { const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, r = Math.abs(a[0] - b[0]) / 2, s = Math.sign(a[0] - b[0]); return [1, 2, 3, 4, 5].map((k) => [cx + s * r * cos((k / 6) * PI), cz - r * sin((k / 6) * PI)]); };
  return [...outer, ...end(outer[outer.length - 1]!, inner[inner.length - 1]!), ...[...inner].reverse(), ...end(inner[0]!, outer[0]!)];
}
const lampOff = new THREE.Color(C.linen), lampOn = new THREE.Color(C.glowWarm);

export function buildNurseStation(): Piece {
  const g = new THREE.Group();
  const oak = mat("oak", "satin"), por = mat("porcelain", "satin"), sage = mat("sage", "satin"), sky = mat("sky", "satin"), rose = mat("rose", "satin"), leaf = mat("leaf");
  const X = 0.815, Z = 0.345, R = 0.27, zE = 0.02;
  // front: oak plinth set back, reeded sage wall round the corners, porcelain ledge
  put(g, sweep(mkLoop(band(deskLine(X, Z, R, zE, -0.03), deskLine(X, Z, R, zE, -0.075))), [[0, 0], [0, 0.12]], false, false), oak);
  put(g, sweep(mkLoop(band(deskLine(X, Z, R, zE, 0.004, 34, 0.015), deskLine(X, Z, R, zE, -0.085))), [[0, 0.07], [0, 0.915]], false, false), sage);
  put(g, sweep(mkLoop(band(deskLine(X, Z, R, zE, 0.03), deskLine(X, Z, R, zE, -0.145))), [[-0.012, 0.905], [0, 0.918], [0, 0.94], [-0.007, 0.951], [-0.022, 0.955]]), por);
  // desk top
  put(g, sweep(mkLoop(rr(1.6, 0.655, [0.2, 0.2, 0.2, 0.2], 5, 0, -0.0475)), [[-0.014, 0.594], [0, 0.608], [0, 0.626], [-0.006, 0.636], [-0.018, 0.64]]), oak);
  // two pedestals, drawers and a door towards the nurse
  for (const s of [-1, 1]) {
    put(g, sweep(mkLoop(rr(0.36, 0.5, 0.05, 2)), [[0, 0], [0, 0.12]], false, false), oak, { at: [s * 0.565, 0, -0.03] });
    put(g, sweep(mkLoop(rr(0.42, 0.56, 0.055, 4)), [[0, 0.072], [0, 0.598]], false, false), por, { at: [s * 0.565, 0, -0.045] });
    const f = group(g, [s * 0.565, 0, -0.3245], PI);
    if (s > 0) [0.105, 0.27, 0.435].forEach((y) => { put(f, plate(rr(0.35, 0.15, 0.022, 2, 0, y + 0.075), 0.018, 0.006), sage); put(f, bev(0.1, 0.018, 0.018, 0.008), oak, { at: [0, y + 0.1, 0.026] }); });
    else { put(f, plate(rr(0.35, 0.48, 0.03, 3, 0, 0.345), 0.018, 0.006), sage); put(f, bev(0.018, 0.1, 0.018, 0.008), oak, { at: [-0.135, 0.43, 0.026] }); }
  }
  // badge on the front: a white mouse head with a red cross
  const bd = group(g, [0, 0.5, 0.337]);
  for (const s of [-1, 1]) { put(bd, plate(disc(0.076, 18, s * 0.118, 0.128), 0.024, 0.008), por); put(bd, decal(disc(0.047, 16, s * 0.118, 0.128), 0.006), rose, { at: [0, 0, 0.0235] }); }
  put(bd, plate(disc(0.14, 28), 0.036, 0.012), por);
  put(bd, decal(cross(0.076, 0.027, 0.012), 0.009), rose, { at: [0, 0, 0.0355] });
  // monitor, turned to the seat
  const mo = group(g, [-0.27, 0.64, 0.02], 2.78);
  put(mo, turn([[0.088, 0], [0.088, 0.008], [0.08, 0.017], [0.02, 0.022]], 16, false), por);
  put(mo, bev(0.045, 0.14, 0.022, 0.008), por, { at: [0, 0.08, -0.024], rot: [0.12, 0, 0] });
  put(mo, face(rr(0.42, 0.275, 0.04, 3, 0, 0.215), 0.034, 0.011), por, { at: [0, 0, -0.017] });
  put(mo, decal(heart(0.085, 18), 0.007), rose, { at: [0, 0.215, -0.0165], rot: [0, PI, 0] });
  const sc = group(mo, [0, 0.215, 0.0195], 0, "mv-screen"), scm = new THREE.MeshBasicMaterial({ map: bedListTexture(), toneMapped: false });
  put(sc, new THREE.PlaneGeometry(0.375, 0.234), scm, { shadow: false });
  // rack with three patient folders
  const rk = group(g, [-0.615, 0.64, -0.06], 0.3);
  put(rk, pad(rr(0.25, 0.17, 0.03, 2), 0.022, 0.007), por);
  ([[rose, -0.07], [sky, 0], [sage, 0.07]] as const).forEach(([m, dx], i) => {
    const f = group(rk, [0, 0.02, 0.048 - i * 0.05]); f.rotation.x = -0.1;
    put(f, new THREE.BoxGeometry(0.23, 0.18, 0.009), m, { at: [0, 0.09, 0.0125] });
    put(f, new THREE.BoxGeometry(0.21, 0.185, 0.01), por, { at: [0, 0.098, 0.003] });
    put(f, new THREE.BoxGeometry(0.23, 0.195, 0.007), m, { at: [0, 0.0975, -0.006] });
    put(f, new THREE.BoxGeometry(0.07, 0.03, 0.007), m, { at: [dx, 0.206, -0.006] });
  });
  // clipboard with a heart, pencil beside it
  const cb = group(g, [0.05, 0.6405, -0.2], PI + 0.16);
  put(cb, pad(rr(0.19, 0.25, 0.022, 2), 0.01, 0.003), sky);
  put(cb, new THREE.BoxGeometry(0.165, 0.005, 0.205), por, { at: [0, 0.0115, 0.012] });
  put(cb, bev(0.085, 0.018, 0.028, 0.007), oak, { at: [0, 0.017, -0.105] });
  put(cb, decal(heart(0.055, 14), 0.004).rotateX(-PI / 2), rose, { at: [-0.04, 0.0135, -0.04] });
  for (const [w, z] of [[0.06, -0.045], [0.13, 0.0], [0.13, 0.03], [0.09, 0.06]] as const) put(cb, new THREE.PlaneGeometry(w, 0.008).rotateX(-PI / 2), sky, { at: [w === 0.06 ? 0.035 : (w - 0.13) / 2, 0.0165, z], shadow: false });
  put(g, tube([[-0.1, 0.65, -0.27], [-0.085, 0.65, -0.14]], 0.0075, 6), rose);
  put(g, turn([[0.0075, 0], [0.001, 0.018]], 6, false, false), oak, { at: [-0.1, 0.65, -0.27], rot: [-PI / 2, 0, 0.115] });
  // mouse mug
  const mu = group(g, [0.27, 0.64, -0.17], PI - 0.35);
  put(mu, turn([[0.045, 0], [0.051, 0.012], [0.052, 0.09], [0.046, 0.096], [0.043, 0.075]], 16, false, false), por);
  put(mu, turn([[0.0435, 0.076], [0, 0.0765]], 12, false, false), oak);
  put(mu, tube(Array.from({ length: 7 }, (_, i) => { const a = -PI / 2 + (i / 6) * PI; return [0.046 + cos(a) * 0.036, 0.048 + sin(a) * 0.028, 0] as P3; }), 0.009, 6, false, false), por);
  for (const s of [-1, 1]) { const e = group(mu, [s * 0.041, 0.112, 0.012]); e.rotation.z = -s * 0.3; put(e, face(disc(0.03, 11), 0.014, 0.005), por, { at: [0, 0, -0.007] }); put(e, decal(disc(0.018, 9), 0.004), rose, { at: [0, 0, 0.0065] }); }
  put(mu, new THREE.IcosahedronGeometry(0.0105, 0), rose, { at: [0, 0.05, 0.055] });
  // lamp: sage bell on a bent stem
  const la = group(g, [0.61, 0.64, -0.03]);
  put(la, turn([[0.07, 0], [0.07, 0.009], [0.06, 0.02], [0.012, 0.026]], 18, false), sage);
  put(la, tube(fillet([[0, 0.02, 0], [0, 0.375, 0], [-0.12, 0.375, -0.09], [-0.12, 0.33, -0.09]], 0.11, 5), 0.0105, 7, false, false), sage);
  const sh = group(la, [-0.12, 0.235, -0.09]);
  const lm = mat("glowWarm", "glow").clone(); lm.color.copy(lampOff);
  const shade = group(sh, [0, 0, 0], 0, "mv-lamp"); // the whole shade glows, so it reads from above too
  put(shade, turn([[0, 0.09], [0.056, 0.07], [0.087, 0.0], [0.093, 0.0], [0.088, 0.036], [0.058, 0.084], [0.0, 0.106]].map(([r, y]) => [r!, y!] as P2), 18, false, false), lm);
  put(sh, turn([[0.017, 0.098], [0.017, 0.112], [0.011, 0.118]], 10, false, true), sage);
  // light on the desk top: warm in the middle, fading to nothing
  const pm = new THREE.MeshBasicMaterial({ color: C.glowWarm, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const pg = new THREE.RingGeometry(0, 0.2, 20, 2).rotateX(-PI / 2), pp = pg.attributes.position!;
  pg.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: pp.count * 3 }, (_, i) => { const j = Math.floor(i / 3); return 1 - smooth(hypot(pp.getX(j), pp.getZ(j)) / 0.2); }), 3));
  const pool = group(g, [0.49, 0.6432, -0.12], 0, "mv-lamp-pool"); put(pool, pg, pm, { shadow: false }).receiveShadow = false;
  // tiny plant on the ledge
  const pl = group(g, [0.752, 0.9545, 0.03]);
  put(pl, turn([[0.032, 0], [0.041, 0.038], [0.036, 0.042], [0, 0.036]], 14, false, false), rose);
  for (let i = 0; i < 6; i++) { const a = (i / 5) * PI * 2 + 0.3, c = i === 5; put(pl, new THREE.SphereGeometry(0.021, 6, 4), leaf, { at: c ? [0, 0.066, 0] : [cos(a) * 0.024, 0.052, sin(a) * 0.024], rot: [0, -a, c ? 0 : -0.55], scale: c ? [0.8, 1.45, 0.8] : [0.8, 1.35, 0.8] }); }
  mergeStatic(g); mergeStatic(sc); mergeStatic(shade);
  const animate = (k: number) => {
    const q = clamp01(k);
    lm.color.lerpColors(lampOff, lampOn, q); lm.emissiveIntensity = 0.62 * q; pm.opacity = 0.3 * q; pool.visible = q > 0.01; scm.color.setScalar(0.72 + 0.28 * q);
  };
  animate(0);
  return piece("clinic-nurse-station", g, {
    label: "護士站", footprint: [1.7, 0.75], height: 1.0,
    anchors: [
      { name: "seat", at: [0, 0.42, -0.72], facing: 0, pose: "sit", approach: [0.62, -0.86] },
      { name: "visitor", at: [0, 0, 0.72], facing: PI, pose: "stand", approach: [0, 0.95] },
    ],
  }, animate);
}

/* ------------------------------------------------------------------ 2. nurse stool */
export function buildNurseStool(): Piece {
  const g = new THREE.Group(), steel = mat("steel", "metal"), blush = mat("blush", "fabric"), por = mat("porcelain", "satin");
  // five-star base: one soft star, sloping down to the tips
  const star: P2[] = [];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + PI / 2, tip = 0.178; for (const [r, d] of [[0.052, -0.6], [0.09, -0.24], [tip, -0.085], [tip + 0.012, 0], [tip, 0.085], [0.09, 0.24], [0.052, 0.6]] as const) star.push([cos(a + d) * r, sin(a + d) * r]); }
  const sg = sweep(mkLoop(star), [[0, 0.085], [0, 0.1], [-0.011, 0.111]]), pos = sg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) - Math.max(0, hypot(pos.getX(i), pos.getZ(i)) - 0.05) * 0.16);
  put(g, sg, steel);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + PI / 2; castor(g, cos(a) * 0.178, sin(a) * 0.178, 0.072, 0.027, 0.6 + i * 1.1); }
  put(g, turn([[0.05, 0.1], [0.046, 0.125], [0.031, 0.135], [0.031, 0.205], [0.018, 0.212], [0.018, 0.29]], 13, false, false), steel);
  put(g, turn([[0.03, 0.272], [0.14, 0.289], [0.168, 0.298], [0.16, 0.309]], 20, false, false), por);
  // height lever
  put(g, tube(fillet([[0.02, 0.285, 0], [0.12, 0.282, 0.0], [0.165, 0.262, 0.0]], 0.03, 2), 0.0075, 6), steel);
  // plump cushion: lower half, piping, a tall soft dome pulled in by a button
  put(g, turn([[0.158, 0.305], [0.186, 0.314], [0.202, 0.334], [0.199, 0.344]], 24, false, false), blush);
  put(g, new THREE.TorusGeometry(0.202, 0.0085, 4, 24).rotateX(PI / 2), por, { at: [0, 0.342, 0] });
  put(g, turn([[0.2, 0.341], [0.209, 0.362], [0.205, 0.386], [0.186, 0.407], [0.15, 0.4215], [0.1, 0.4265], [0.02, 0.4055]], 24, false, false), blush);
  put(g, turn([[0.026, 0.402], [0.025, 0.411], [0.014, 0.417]], 10, false, true), por);
  mergeStatic(g);
  return piece("clinic-nurse-stool", g, { footprint: [0.46, 0.46], height: 0.42, anchors: [{ name: "seat", at: [0, 0.42, 0], facing: 0, pose: "sit", approach: [0.6, 0] }] });
}

/* ------------------------------------------------------------------ 3. treatment trolley */
export function buildNurseTrolley(): Piece {
  const g = new THREE.Group();
  const steel = mat("steel", "metal"), por = mat("porcelain", "satin"), sky = mat("sky", "satin"), butter = mat("butter", "satin"), glass = mat("glass", "glass");
  // two bent U frames; the one on the right rises and leans out as the push bar
  put(g, tube(fillet([[-0.345, 0.075, 0.185], [-0.345, 0.815, 0.185], [-0.345, 0.815, -0.185], [-0.345, 0.075, -0.185]], 0.07, 3), 0.014, 6, false, false), steel);
  put(g, tube(fillet([[0.335, 0.075, 0.185], [0.335, 0.79, 0.185], [0.382, 0.93, 0.185], [0.382, 0.93, -0.185], [0.335, 0.79, -0.185], [0.335, 0.075, -0.185]], 0.07, 3), 0.014, 6, false, false), steel);
  put(g, tube([[0.382, 0.93, 0.1], [0.382, 0.93, 0.092], [0.382, 0.93, -0.092], [0.382, 0.93, -0.1]], (t) => (t === 0 || t === 1 ? 0.016 : 0.022), 9), sky);
  for (const [x, z, a] of [[-0.345, 0.185, 0.5], [-0.345, -0.185, 0.2], [0.335, 0.185, 0.8], [0.335, -0.185, 0.35]] as const) castor(g, x, z, 0.09, 0.036, a);
  // trays with a raised, rounded rim
  const tray = (y: number, h: number) => put(g, sweep(mkLoop(rr(0.65, 0.42, 0.075, 3)), [[-0.018, y], [0, y + 0.02], [0, y + h - 0.006], [-0.009, y + h], [-0.018, y + h - 0.006], [-0.03, y + 0.02]]), por);
  tray(0.685, 0.062); tray(0.17, 0.062);
  // drawer block under the top tray
  for (const s of [-1, 1]) put(g, new THREE.BoxGeometry(0.02, 0.185, 0.37), por, { at: [s * 0.285, 0.597, -0.005] });
  put(g, bev(0.59, 0.02, 0.37, 0.007), por, { at: [0, 0.507, -0.005] }); put(g, new THREE.BoxGeometry(0.56, 0.17, 0.018), por, { at: [0, 0.6, -0.18] });
  const dr = group(g, [0, 0.597, 0.18], 0, "mv-drawer");
  put(dr, face(rr(0.545, 0.166, 0.03, 3, 0, 0.004), 0.02, 0.007), sky);
  put(dr, decal(cross(0.036, 0.0125, 0.006), 0.006), por, { at: [0, -0.024, 0.0195] });
  put(dr, tube(fillet([[-0.11, 0.045, 0.012], [-0.11, 0.045, 0.045], [0.11, 0.045, 0.045], [0.11, 0.045, 0.012]], 0.02, 2), 0.008, 6, false, false), steel);
  for (const s of [-1, 1]) put(dr, new THREE.BoxGeometry(0.01, 0.085, 0.33), por, { at: [s * 0.255, -0.022, -0.163] });
  put(dr, new THREE.BoxGeometry(0.51, 0.008, 0.33), por, { at: [0, -0.062, -0.163] }); put(dr, new THREE.BoxGeometry(0.51, 0.085, 0.01), por, { at: [0, -0.022, -0.323] });
  put(dr, new THREE.BoxGeometry(0.13, 0.04, 0.2), sky, { at: [-0.16, -0.036, -0.13] }); put(dr, bev(0.13, 0.05, 0.16, 0.016), por, { at: [0.0, -0.032, -0.12] }); put(dr, new THREE.BoxGeometry(0.13, 0.04, 0.2), sky, { at: [0.16, -0.036, -0.13] });
  // on top: three cotton jars, sharps box, kidney dish with syringe, bandage rolls
  const T = 0.7055;
  [-0.2, -0.08, 0.04].forEach((x) => {
    const j = group(g, [x, T, -0.1]);
    put(j, turn([[0.03, 0.004], [0.042, 0.03], [0.034, 0.062], [0, 0.076]], 7, false, false), por);
    put(j, turn([[0.044, 0], [0.049, 0.008], [0.049, 0.085]], 12, false, false), glass, { shadow: false });
    put(j, turn([[0.053, 0.084], [0.053, 0.1], [0.042, 0.108]], 12, false, true), sky); put(j, turn([[0.008, 0.106], [0.015, 0.121], [0.008, 0.13]], 6, false, true), sky);
  });
  const sb = group(g, [0.2, T, -0.09], -0.12);
  put(sb, sweep(mkLoop(rr(0.13, 0.1, 0.022, 3)), [[-0.012, 0], [0, 0.1]], false, false), butter);
  put(sb, pad(rr(0.142, 0.112, 0.026, 3), 0.024, 0.008, 0.098), por); put(sb, pad(rr(0.07, 0.034, 0.016, 2), 0.008, 0.003, 0.121), butter);
  put(sb, decal(cross(0.026, 0.009, 0.004), 0.005), por, { at: [0, 0.052, 0.0435], rot: [0.12, 0, 0] });
  // kidney dish: outline is a bent bean
  const kd = group(g, [-0.13, T, 0.085], 0.08), bean = mkLoop(Array.from({ length: 20 }, (_, i) => { const t = (i / 20) * PI * 2, r = 0.062 * (1 - 0.12 * cos(2 * t)); const x = cos(t) * 0.115, z = sin(t) * r; return [x, z - 0.05 * cos((x / 0.115) * PI * 0.5) + 0.03] as P2; }));
  put(kd, sweep(bean, [[-0.016, 0], [-0.003, 0.035], [0.007, 0.038], [0.004, 0.043], [-0.006, 0.038], [-0.02, 0.007]], false, true), steel);
  const sy = group(kd, [0.0, 0.03, 0.002], 0.12); sy.rotation.z = 0.1;
  const along = (p: P2[], s = 10) => turn(p, s).rotateZ(-PI / 2);
  put(sy, along([[0.0155, -0.05], [0.0155, 0.042], [0.006, 0.05]], 9), por); put(sy, along([[0.023, -0.056], [0.023, -0.049]], 8), sky);
  put(sy, along([[0.006, -0.09], [0.006, -0.05]], 5), sky); put(sy, along([[0.016, -0.096], [0.016, -0.088]], 8), sky); put(sy, along([[0.0095, 0.048], [0.008, 0.096]], 7), butter);
  // bandage rolls, 2 below and 1 on top
  const roll = turn([[0.028, -0.031], [0.034, -0.024], [0.034, 0.024], [0.028, 0.031]], 11, true, true).rotateX(PI / 2);
  for (const [x, y] of [[0.115, 0.034], [0.185, 0.034], [0.15, 0.0945]] as const) { put(g, roll, por, { at: [x, T + y, 0.1] }); put(g, new THREE.CircleGeometry(0.012, 10), sky, { at: [x, T + y, 0.1315] }); }
  // folded towels below
  const tw = towel(0.24, 0.24, 3, 0.021);
  const L = 0.1905;
  put(g, tw, sky, { at: [-0.14, L, 0] }); put(g, tw, por, { at: [-0.14, L + 0.07, 0] }); put(g, tw, sky, { at: [0.15, L, 0] });
  mergeStatic(g); mergeStatic(dr);
  return piece("clinic-nurse-trolley", g, {
    label: "打針換藥車", footprint: [0.8, 0.5], height: 0.95,
    anchors: [{ name: "use", at: [0, 0, 0.66], facing: PI, pose: "stand", approach: [0, 0.8] }],
  }, (k) => { dr.position.z = 0.18 + 0.22 * smooth(k); });
}

/* ------------------------------------------------------------------ 4. curtain screen */
export function buildCurtainScreen(): Piece {
  const g = new THREE.Group(), steel = mat("steel", "metal"), por = mat("porcelain", "satin");
  const xP = 1.0, yT = 1.482, yR = 1.435;
  put(g, tube(fillet([[-xP, 0.11, 0], [-xP, yT, 0], [xP, yT, 0], [xP, 0.11, 0]], 0.13, 5), 0.0175, 7, false, false), steel);
  put(g, tube([[-xP, yR - 0.03, 0], [xP, yR - 0.03, 0]], 0.0095, 6, false, false), steel);
  for (const s of [-1, 1]) {
    // T-foot: a low arch, with a collar where the post stands in it
    put(g, tube([[s * xP, 0.086, -0.135], [s * xP, 0.1, -0.075], [s * xP, 0.1, 0.075], [s * xP, 0.086, 0.135]], 0.018, 7), steel);
    put(g, turn([[0.03, 0.095], [0.03, 0.152], [0.017, 0.162]], 11, false, false), por, { at: [s * xP, 0, 0] });
    put(g, turn([[0.017, 0], [0.026, 0.004], [0.026, 0.044], [0.017, 0.048]], 11, false, false), por, { at: [s * xP, yR - 0.055, 0] });
    for (const z of [-1, 1]) castor(g, s * xP, z * 0.115, 0.095, 0.03, s * 0.35 + z * 0.2);
  }
  // cloth: 8 soft folds between 9 rings, redrawn when it is pulled aside, so the folds get deeper instead of flat
  const cur = group(g, [0, 0, 0], 0, "mv-curtain"), RINGS = 9, x0 = -0.955, yTop = 1.352, yBot = 0.2, HEAD = 0.13;
  const dbl = (m: THREE.MeshStandardMaterial) => { const c = m.clone(); c.side = THREE.DoubleSide; return c; };
  const cloth = dbl(mat("sky", "fabric")), head = dbl(mat("porcelain", "fabric"));
  const len = (k: number) => lerp(1.91, 0.47, k);
  const at = (k: number) => (u: number, v: number): P3 => {
    const n = RINGS - 1, w = smooth(v * 2.2), f = u * n * PI * 2 + w * 0.45 * sin(u * 11 + 1) * (1 - k), L = len(k);
    const A = lerp(0.022, 0.056, w) * lerp(1, 1.38, k) * (1 + 0.16 * sin(u * 17 + 2) * w);
    return [x0 + u * L + sin(2 * f) * lerp(0.013, 0.002, k) * (0.4 + w) - 0.01 * w * sin(u * PI * 2) * (1 - k), lerp(yTop, yBot, v), A * cos(f) - 0.012 * (1 - w)];
  };
  const nu = 72;
  const parts = [
    { g: grid(nu, 1, (u, v) => at(0)(u, v * HEAD), false, true), v0: 0, v1: HEAD, nv: 1, m: head },
    { g: grid(nu, 2, (u, v) => at(0)(u, lerp(HEAD, 0.965, v)), false, true), v0: HEAD, v1: 0.965, nv: 2, m: cloth },
    { g: grid(nu, 1, (u, v) => at(0)(u, lerp(0.965, 1, v)), false, true), v0: 0.965, v1: 1, nv: 1, m: head },
  ];
  parts.forEach((p) => { const m = put(cur, p.g, p.m); m.frustumCulled = false; });
  const one = new THREE.TorusGeometry(0.026, 0.007, 3, 9).rotateY(PI / 2).toNonIndexed(), cnt = one.attributes.position!.count;
  const rb = new THREE.BufferGeometry(), rp = new Float32Array(cnt * 3 * RINGS), rn = new Float32Array(cnt * 3 * RINGS);
  for (let i = 0; i < RINGS; i++) { rp.set(one.attributes.position!.array, i * cnt * 3); rn.set(one.attributes.normal!.array, i * cnt * 3); }
  rb.setAttribute("position", new THREE.BufferAttribute(rp, 3)); rb.setAttribute("normal", new THREE.BufferAttribute(rn, 3)); rb.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(cnt * 2 * RINGS), 2));
  put(cur, rb, steel).frustumCulled = false;
  let last = -1;
  const draw = (k: number) => {
    if (Math.abs(k - last) < 0.002) return;
    last = k; const f = at(k);
    for (const p of parts) {
      const a = p.g.attributes.position as THREE.BufferAttribute;
      for (let j = 0, q = 0; j <= p.nv; j++) for (let i = 0; i <= nu; i++, q++) a.setXYZ(q, ...f(i / nu, lerp(p.v0, p.v1, j / p.nv)));
      a.needsUpdate = true; p.g.computeVertexNormals();
    }
    for (let r = 0; r < RINGS; r++) { const [x] = f(r / (RINGS - 1), 0); for (let i = 0; i < cnt; i++) { const q = (r * cnt + i) * 3; rp[q] = x + one.attributes.position!.getX(i); rp[q + 1] = yR - 0.05 + one.attributes.position!.getY(i); rp[q + 2] = one.attributes.position!.getZ(i); } }
    rb.attributes.position!.needsUpdate = true;
  };
  draw(0);
  mergeStatic(g);
  return piece("clinic-curtain-screen", g, {
    label: "隔簾", footprint: [2.1, 0.32], height: 1.5,
    anchors: [{ name: "use", at: [0.75, 0, 0.56], facing: PI, pose: "stand", approach: [0.75, 0.7] }],
  }, (k) => draw(smooth(k)));
}

/* ------------------------------------------------------------------ 5. bedside cabinet */
export function buildBedsideCabinet(): Piece {
  const g = new THREE.Group();
  const cream = mat("cream", "satin"), oak = mat("oak", "satin"), sky = mat("sky", "satin"), rose = mat("rose", "satin"), leaf = mat("leaf"), glass = mat("glass", "glass");
  // shell with round corners, open to the front; oak top that overhangs, oak base ring
  const W = 0.47, D = 0.4, r = 0.06, t = 0.024;
  const back = rr(W - t, D - t, r, 4), shell: P2[] = [[-(W - t) / 2, D / 2 - 0.014], ...back.slice(10), [(W - t) / 2, D / 2 - 0.014]];
  put(g, sweep(mkLoop(ribbon(shell, t, 4)), [[0, 0.09], [0, 0.58]], true, false), cream);
  put(g, pad(rr(W - 0.03, D - 0.03, [0.01, 0.01, r, r], 2), 0.02, 0.004, 0.092), cream);
  put(g, new THREE.BoxGeometry(W - 0.04, 0.026, D - 0.05), cream, { at: [0, 0.403, 0.002] });
  put(g, new THREE.BoxGeometry(W - 0.05, 0.014, D - 0.1), cream, { at: [0, 0.245, -0.024] });
  put(g, sweep(mkLoop(rr(W + 0.012, D + 0.016, [0.022, 0.022, r + 0.006, r + 0.006], 4)), [[0, 0.076], [0, 0.092], [-0.006, 0.098]], false, true), oak);
  put(g, sweep(mkLoop(rr(0.52, 0.45, 0.075, 5)), [[-0.016, 0.572], [0, 0.588], [0, 0.612], [-0.009, 0.621], [-0.026, 0.608]]), oak);
  for (const x of [-1, 1]) for (const z of [-1, 1]) castor(g, x * 0.18, z * 0.145, 0.082, 0.03, x * 0.5 + z * 0.3, oak, cream);
  // drawer and door, fronts with a gap all round
  const zF = D / 2 - 0.016, fw = W - 0.052;
  const dr = group(g, [0, 0.4915, zF], 0, "mv-drawer");
  put(dr, face(rr(fw, 0.151, 0.028, 3), 0.02, 0.007), sky);
  const knob = turn([[0.009, 0], [0.021, 0.018], [0.02, 0.028], [0.011, 0.033]], 11, false, true).rotateX(PI / 2);
  put(dr, knob, oak, { at: [0, 0, 0.019] });
  for (const s of [-1, 1]) put(dr, new THREE.BoxGeometry(0.01, 0.09, 0.3), cream, { at: [s * 0.185, -0.015, -0.148] });
  put(dr, new THREE.BoxGeometry(0.37, 0.008, 0.3), cream, { at: [0, -0.056, -0.148] }); put(dr, new THREE.BoxGeometry(0.37, 0.09, 0.01), cream, { at: [0, -0.015, -0.293] });
  put(dr, bev(0.12, 0.028, 0.17, 0.009), sky, { at: [-0.09, -0.038, -0.12] }); put(dr, bev(0.13, 0.04, 0.1, 0.014), oak, { at: [0.08, -0.032, -0.1] });
  const dw = group(g, [-fw / 2, 0.259, zF], 0, "mv-door");
  put(dw, face(rr(fw, 0.288, 0.028, 3, fw / 2, 0), 0.02, 0.007), sky);
  put(dw, decal(rr(fw - 0.1, 0.188, 0.024, 3, fw / 2, 0), 0.007), cream, { at: [0, 0, 0.0195] });
  put(dw, knob, oak, { at: [fw - 0.024, 0.04, 0.019], scale: [0.8, 0.8, 1] });
  // on top: three tulips, a glass of water, a card
  const y = 0.6072, va = group(g, [-0.13, y, -0.07]);
  put(va, turn([[0.04, 0], [0.056, 0.045], [0.05, 0.085], [0.029, 0.118], [0.036, 0.142], [0.023, 0.12]], 15, false, false), cream);
  put(va, turn([[0.0572, 0.05], [0.0535, 0.08]], 15, false, false), sky);
  const cup = grid(12, 5, (u, v) => {
    const a = u * PI * 2, k = Math.round(v * 5), lobe = Math.abs(cos(1.5 * a)), R = [0.004, 0.027, 0.032, 0.026, 0.016, 0.002][k]!, Y = [0, 0.008, 0.03, 0.062, 0.05, 0.03][k]!;
    const up = k === 3 ? lobe * 0.015 - 0.005 : 0, bulge = k > 0 && k < 4 ? 0.88 + 0.16 * lobe : 1;
    return [cos(a) * R * bulge, Y + up, sin(a) * R * bulge];
  }, true, true);
  for (const [tx, ty, tz, ry] of [[-0.05, 0.27, 0.02, 0.2], [0.03, 0.315, -0.02, 1.1], [0.062, 0.245, 0.045, 0.7]] as const) {
    const pts: P3[] = [0, 0.35, 0.7, 1].map((q) => [tx * q * q, lerp(0.1, ty, q), tz * q * q]);
    put(va, tube(pts, 0.006, 5, false, false), leaf); put(va, cup, rose, { at: [tx, ty - 0.003, tz], rot: [tz * 3, ry, -tx * 4] });
  }
  for (const [a, l, h] of [[2.6, 0.085, 0.2], [0.4, 0.07, 0.19]] as const) put(va, grid(5, 4, (u, v) => { const w = sin(PI * (0.12 + 0.88 * v)) * 0.017, s = u * PI * 2, o = l * v * v; return [cos(a) * (o + 0.004 * sin(s)) - sin(a) * w * cos(s), 0.115 + (h - 0.09) * Math.sin(v * 1.9) , sin(a) * (o + 0.004 * sin(s)) + cos(a) * w * cos(s)]; }, true, true), leaf);
  const gl = group(g, [0.155, y, -0.08]);
  put(gl, turn([[0.033, 0], [0.037, 0.1], [0.034, 0.1], [0.031, 0.01]], 13, false, false), glass, { shadow: false }); put(gl, turn([[0.029, 0.008], [0.0325, 0.066]], 12, false, true), sky);
  const cd = group(g, [0.07, y, 0.075], 0.22);
  const flap = (s: number) => { const f = group(cd, [0, 0, s * 0.03]); f.rotation.x = -s * 0.26; put(f, new THREE.BoxGeometry(0.13, 0.11, 0.004), cream, { at: [0, 0.055, 0] }); return f; };
  flap(-1); const fr = flap(1);
  put(fr, decal(heart(0.07, 20), 0.007), rose, { at: [0, 0.056, 0.0018] });
  mergeStatic(g); mergeStatic(dr); mergeStatic(dw);
  const p = piece("clinic-bedside-cabinet", g, {
    label: "床頭櫃", footprint: [0.52, 0.46], height: 0.62,
    anchors: [{ name: "use", at: [0, 0, 0.62], facing: PI, pose: "stand", approach: [0, 0.75] }],
  }, (k) => { dr.position.z = zF + 0.2 * smooth(k); });
  (p.userData as Record<string, unknown>).openDoor = (k: number) => { dw.rotation.y = -1.9 * smooth(k); };
  return p;
}

/* ------------------------------------------------------------------ 6. visitor stool */
export function buildVisitorStool(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), sage = mat("sage", "fabric"), cream = mat("cream", "fabric");
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + PI / 2, b = a + (PI * 2) / 3, c = cos(a), s = sin(a), y = 0.12, q = 0.171 - 0.0705 * (y / 0.33);
    put(g, tube([[c * 0.178, 0, s * 0.178], [c * 0.171, 0.03, s * 0.171], [c * 0.135, 0.17, s * 0.135], [c * 0.1, 0.33, s * 0.1]], (t) => [0.0135, 0.0175, 0.024, 0.023][Math.round(t * 3)]!, 10), oak);
    put(g, tube([[c * q, y, s * q], [cos(b) * q, y, sin(b) * q]], 0.0105, 7, false, false), oak);
  }
  put(g, turn([[0.13, 0.305], [0.172, 0.314], [0.186, 0.326], [0.186, 0.338], [0.176, 0.346]], 28, true, true), oak);
  // cushion with piping and a tie button
  put(g, turn([[0.158, 0.343], [0.182, 0.35], [0.19, 0.365]], 26, false, false), sage);
  put(g, new THREE.TorusGeometry(0.19, 0.007, 5, 26).rotateX(PI / 2), cream, { at: [0, 0.366, 0] });
  put(g, turn([[0.189, 0.365], [0.194, 0.383], [0.186, 0.402], [0.165, 0.416], [0.13, 0.4245], [0.09, 0.4265], [0.05, 0.421], [0.018, 0.408]], 26, false, false), sage);
  put(g, turn([[0.024, 0.405], [0.023, 0.413], [0.013, 0.418]], 10, false, true), cream);
  mergeStatic(g);
  return piece("clinic-visitor-stool", g, { footprint: [0.42, 0.42], height: 0.42, anchors: [{ name: "seat", at: [0, 0.42, 0], facing: 0, pose: "sit", approach: [0, 0.6] }] });
}

/* ------------------------------------------------------------------ 7. coat hooks (wall) */
export function buildCoatHooks(): Piece {
  const g = new THREE.Group();
  const oak = mat("oak", "satin"), coat = mat("porcelain", "fabric"), sky = mat("sky", "satin"), steel = mat("steel", "metal"), rose = mat("rose", "satin");
  put(g, plate(rr(1.0, 0.115, 0.055, 6, 0, 0.4425), 0.03, 0.011), oak);
  const px = [-0.345, -0.115, 0.115, 0.345], yP = 0.435;
  for (const x of px) { const h = group(g, [x, yP, 0.026]); h.rotation.x = -0.32; put(h, turn([[0.013, 0], [0.012, 0.05], [0.0225, 0.063], [0.014, 0.078]], 10, false, true).rotateX(PI / 2), oak); }
  // white coat: one closed body with real folds, hanging from its collar loop
  const cx = px[0]!, c = group(g, [cx, 0, 0.012]);
  const top = 0.418, hem = 0.022;
  const half = (v: number) => (v < 0.2 ? lerp(0.03, 0.104, sin((v / 0.2) * PI / 2)) : lerp(0.104, 0.136, (v - 0.2) / 0.8));
  put(c, grid(27, 6, (u, v0) => {
    const v = v0 ** 1.3, a = u * PI * 2, s = sin(a), front = Math.max(0, s), w = half(v), fold = 0.012 * smooth(v * 1.4) * cos(9 * a + 0.6) * (0.35 + 0.65 * front);
    const d = lerp(0.022, 0.05, smooth(v * 1.6));
    return [cos(a) * (w + fold * 0.5), lerp(top, hem, v), 0.05 + (s > 0 ? s * (d + fold) : s * 0.036)];
  }, true), coat);
  put(c, grid(27, 1, (u, v) => { const a = u * PI * 2, s = sin(a), front = Math.max(0, s), fold = 0.012 * cos(9 * a + 0.6) * (0.35 + 0.65 * front), q = 1 - v; return [cos(a) * (0.136 + fold * 0.5) * q, hem + 0.012 * v, 0.05 + (s > 0 ? s * (0.05 + fold) : s * 0.036) * q]; }, true), coat);
  // sleeves hang down in front of the sides
  for (const s of [-1, 1]) {
    const pts: P3[] = [[s * 0.07, 0.375, 0.052], [s * 0.112, 0.335, 0.062], [s * 0.137, 0.26, 0.07], [s * 0.147, 0.17, 0.076], [s * 0.143, 0.105, 0.082]];
    put(c, tube(S(pts, 7), (t) => (t < 0.3 ? lerp(0.022, 0.0345, smooth(t / 0.3)) : lerp(0.0345, 0.031, t)), 9, false, false), coat);
    put(c, tube([[s * 0.1432, 0.108, 0.0815], [s * 0.1425, 0.084, 0.0835]], 0.0365, 9), coat);
    put(c, turn([[0.0285, 0], [0, 0.0005]], 10, false, false), sky, { at: [s * 0.1425, 0.0835, 0.0835], rot: [PI, 0, 0] });
    // lapel
    const lp: P2[] = s < 0 ? [[-0.004, 0.232], [-0.05, 0.335], [-0.072, 0.342], [-0.052, 0.392], [-0.018, 0.405]] : [[0.004, 0.232], [0.018, 0.405], [0.052, 0.392], [0.072, 0.342], [0.05, 0.335]];
    const lg = group(c, [0, 0, 0.078]); lg.rotation.x = -0.1; lg.position.z = 0.114;
    put(lg, face(fillet(lp.map(([x, y]) => [x, y, 0] as P3), 0.007, 1, true).map(([x, y]) => [x, y] as P2), 0.012, 0.004), coat, { at: [0, 0, 0], rot: [0, s * 0.16, 0] });
  }
  put(c, face([[0, 0.262], [0.03, 0.4], [-0.03, 0.4]], 0.006, 0.001), sky, { at: [0, 0, 0.11], rot: [-0.1, 0, 0] });
  // collar band and hanging loop
  put(c, tube(fillet([[-0.05, 0.385, 0.088], [-0.04, 0.42, 0.045], [0.04, 0.42, 0.045], [0.05, 0.385, 0.088]], 0.03, 3), 0.0135, 6), coat);
  put(c, tube(fillet([[-0.018, 0.418, 0.045], [-0.012, 0.455, 0.05], [0.012, 0.455, 0.05], [0.018, 0.418, 0.045]], 0.012, 2), 0.0042, 4, false, false), sky);
  for (const y of [0.2, 0.14]) put(c, turn([[0.0095, 0], [0.0095, 0.005], [0.006, 0.008]], 10, false, true).rotateX(PI / 2), sky, { at: [0.012, y, 0.1] });
  const pk = group(c, [0.066, 0.128, 0.093]); pk.rotation.y = 0.42;
  put(pk, face(rr(0.062, 0.07, 0.012, 2, 0, 0), 0.01, 0.004), coat); put(pk, bev(0.066, 0.014, 0.014, 0.005), coat, { at: [0, 0.031, 0.006] });
  put(pk, bev(0.009, 0.034, 0.008, 0.003), rose, { at: [-0.014, 0.045, 0.002] }); put(pk, bev(0.009, 0.028, 0.008, 0.003), sky, { at: [0.002, 0.043, 0.002] });
  // stethoscope laid over the third peg: chest piece on one side, ear tubes on the other
  const sx = px[2]!, z = 0.066;
  put(g, tube(S([[sx - 0.062, 0.115, 0.03], [sx - 0.058, 0.2, 0.034], [sx - 0.045, 0.34, 0.05], [sx - 0.022, 0.438, z], [sx, 0.459, z], [sx + 0.022, 0.438, z], [sx + 0.045, 0.34, 0.05], [sx + 0.056, 0.245, 0.036]]), 0.01, 6, false, false), sky);
  put(g, turn([[0.012, -0.012], [0.012, 0.014]], 10), steel, { at: [sx + 0.057, 0.236, 0.035] });
  for (const s of [-1, 1]) {
    put(g, tube(S([[sx + 0.057 + s * 0.004, 0.23, 0.035], [sx + 0.057 + s * 0.034, 0.185, 0.032], [sx + 0.057 + s * 0.048, 0.12, 0.03], [sx + 0.057 + s * 0.036, 0.06, 0.03], [sx + 0.057 + s * 0.02, 0.04, 0.03]], 7), 0.0064, 5, false, false), steel);
    put(g, new THREE.SphereGeometry(0.0135, 7, 5), sky, { at: [sx + 0.057 + s * 0.018, 0.037, 0.03] });
  }
  put(g, turn([[0.012, -0.01], [0.012, 0.012]], 10), steel, { at: [sx - 0.062, 0.108, 0.03] });
  put(g, turn([[0.034, 0], [0.036, 0.012], [0.023, 0.022]], 16, false, true).rotateX(PI / 2), steel, { at: [sx - 0.062, 0.066, 0.018] });
  put(g, turn([[0.0225, 0], [0.018, 0.005]], 14, false, true).rotateX(PI / 2), rose, { at: [sx - 0.062, 0.066, 0.0395] });
  mergeStatic(g);
  return piece("clinic-coat-hooks", g, { label: "掛衣鉤", footprint: [0, 0], height: 0.5, anchors: [], mount: "wall" });
}

/* ------------------------------------------------------------------ 8. laundry cart */
export function buildLaundryCart(): Piece {
  const g = new THREE.Group();
  const steel = mat("steel", "metal"), linen = mat("linen", "fabric"), sage = mat("sage", "fabric"), sky = mat("sky", "fabric");
  const hw = 0.262, hd = 0.212, yB = 0.095, yT = 0.7;
  const ring = (y: number, w: number, d: number, r: number) => fillet([[w, y, d], [-w, y, d], [-w, y, -d], [w, y, -d]], r, 4, true);
  put(g, tube(ring(yB, 0.225, 0.18, 0.07), 0.014, 7, true), steel);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    put(g, tube([[x * 0.212, yB, z * 0.167], [x * 0.235, yT - 0.05, z * 0.185]], 0.0125, 7, false, false), steel);
    castor(g, x * 0.21, z * 0.165, 0.09, 0.034, x * 0.6 + z * 0.25);
  }
  // bag: folded over the ring, sags and bulges between the posts
  const se = (a: number, w: number, d: number, n: number): P2 => { const c = cos(a), s = sin(a); return [Math.sign(c) * Math.abs(c) ** (2 / n) * w, Math.sign(s) * Math.abs(s) ** (2 / n) * d]; };
  const prof: [number, number, number][] = [[0, 0.146, 2], [0.5, 0.15, 2.1], [0.82, 0.178, 2.2], [0.985, 0.235, 2.3], [1.06, 0.315, 2.45], [1.05, 0.4, 2.6], [0.99, 0.49, 2.9], [0.945, 0.57, 3.4], [0.95, 0.66, 4]];
  put(g, grid(48, prof.length - 1, (u, v) => {
    const [q, y, n] = prof[Math.round(v * (prof.length - 1))]!, a = u * PI * 2, [x, z] = se(a, hw * q, hd * q, n);
    // gathers under the cuff run out into a few soft creases lower down
    const e = 1 + 0.042 * sin(a * 12 + 0.9 * sin(a * 3)) * smooth((y - 0.24) * 3.6) + 0.03 * sin(a * 5 + y * 7) * smooth((0.5 - y) * 5);
    return [x * e, y - (q > 0 && q < 1 && y < 0.3 ? 0.014 * cos(a * 2) : 0), z * e];
  }, true, true), linen);
  // cuff over the hidden top ring; its lower edge hangs a little unevenly
  const loose = (b: THREE.BufferGeometry) => { const q = b.attributes.position as THREE.BufferAttribute; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + 0.007 * sin(Math.atan2(q.getZ(i), q.getX(i)) * 5 + 0.7) * clamp01((0.71 - q.getY(i)) * 9)); return b; };
  const top = mkLoop(rr(hw * 2, hd * 2, 0.085, 5));
  put(g, loose(sweep(top, [[0.004, 0.592], [0.019, 0.6], [0.02, 0.7], [0.011, 0.717], [-0.013, 0.716], [-0.021, 0.7], [-0.022, 0.62]], false, false)), linen);
  put(g, loose(sweep(top, [[0.018, 0.612], [0.0235, 0.617], [0.0235, 0.641], [0.018, 0.646]], false, false)), sage);
  // linen inside, towels peeking out
  put(g, grid(18, 3, (u, v) => { const a = u * PI * 2, r = 1 - v; const [x, z] = se(a, hw * 0.93 * r, hd * 0.93 * r, 3.2); return [x, 0.6 + 0.05 * smooth(v * 1.5) + 0.012 * sin(a * 3 + v * 4) * r, z]; }, true, true), linen);
  const tw = towel(0.27, 0.21, 3, 0.026);
  put(g, tw, sky, { at: [-0.075, 0.655, 0.02], rot: [0.06, 0.18, 0.1] });
  put(g, tw, sage, { at: [-0.062, 0.738, 0.018], rot: [0.05, 0.05, 0.06], scale: [0.94, 0.9, 0.94] });
  // one towel hangs over the edge
  const hang: P2[] = [[-0.13, 0.655], [-0.02, 0.695], [0.03, 0.722], [0.07, 0.736], [0.1, 0.728], [0.113, 0.7], [0.1155, 0.62], [0.114, 0.49]];
  const hg = sweep(mkLoop(ribbon(S(hang.map(([a, b]) => [a, b, 0] as P3), 13).map(([a, b]) => [a, b] as P2), 0.018, 3).map(([a, b]) => [a, -b])), [[0, -0.085], [0, 0.085]]).rotateX(PI / 2);
  put(g, hg, sky, { at: [0.18, 0.002, -0.03] });
  mergeStatic(g);
  return piece("clinic-laundry-cart", g, {
    label: "洗衣車", footprint: [0.6, 0.5], height: 0.8,
    anchors: [{ name: "use", at: [0, 0, 0.62], facing: PI, pose: "stand", approach: [0, 0.75] }],
  });
}
