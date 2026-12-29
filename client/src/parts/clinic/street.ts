// @ts-nocheck -- a few names are left unused; runs as is
/* Clinic, outside: police car, street lamp, street tree, bench, clinic totem, bollard, bike rack, letter box.
   Everything is built in code from the shared palette. The police car's front leads towards +X. */
import * as THREE from "three";
import { C, mat, mergeStatic, piece, put, type Piece } from "../shared/kit";
import { fit, caps, cyl, lathe, sph, torus } from "./fit";

type V2 = [number, number];
type P3 = [number, number, number];
const { PI, sin, cos, abs, sign, sqrt, asin, atan2 } = Math;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const FONT = "'PingFang TC','Noto Sans TC','Microsoft JhengHei','WenQuanYi Zen Hei',sans-serif";

/* ------------------------------------------------------------------ geometry helpers */

/** Small indexed mesh builder: smooth normals weighted by area, so big flat panels stay flat. */
class Build {
  p: number[] = []; i: number[] = [];
  v(x: number, y: number, z: number) { this.p.push(x, y, z); return this.p.length / 3 - 1; }
  tri(a: number, b: number, c: number) { this.i.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number, flip = false) { if (flip) this.i.push(a, c, b, a, d, c); else this.i.push(a, b, c, a, c, d); }
  geo(bend?: (v: THREE.Vector3) => void) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((this.p.length / 3) * 2), 2));
    g.setIndex(this.i);
    if (bend) deform(g, bend);
    g.computeVertexNormals();
    return g;
  }
}
function deform<T extends THREE.BufferGeometry>(g: T, f: (v: THREE.Vector3) => void): T {
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); f(v); p.setXYZ(k, v.x, v.y, v.z); }
  p.needsUpdate = true;
  return g;
}
/** Smooth normals with a crease angle. Every flat patch counts with its whole area, so flat faces stay flat right up to their bevel. */
function soft(src: THREE.BufferGeometry, deg = 42): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  const p = g.attributes.position as THREE.BufferAttribute, n = p.count, limit = cos((deg * PI) / 180);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const unit: THREE.Vector3[] = [], patch: string[] = [], area = new Map<string, number>(), at = new Map<string, number[]>(), keys: string[] = [];
  for (let t = 0; t < n / 3; t++) {
    a.fromBufferAttribute(p, t * 3); b.fromBufferAttribute(p, t * 3 + 1); c.fromBufferAttribute(p, t * 3 + 2);
    const f = b.clone().sub(a).cross(c.clone().sub(a)), size = f.length(), u = f.normalize();
    const id = [u.x * 60, u.y * 60, u.z * 60, u.dot(a) * 400].map((q) => Math.round(q) + 0).join();
    unit.push(u); patch.push(id); area.set(id, (area.get(id) ?? 0) + size);
    for (const q of [a, b, c]) { const k = `${Math.round(q.x * 4e3)},${Math.round(q.y * 4e3)},${Math.round(q.z * 4e3)}`; keys.push(k); const l = at.get(k); if (l) l.push(t); else at.set(k, [t]); }
  }
  const out = new Float32Array(n * 3), s = new THREE.Vector3();
  for (let k = 0; k < n; k++) {
    const own = unit[(k / 3) | 0]!, seen = new Set<string>(); s.set(0, 0, 0);
    for (const t of at.get(keys[k]!)!) if (!seen.has(patch[t]!) && unit[t]!.dot(own) > limit) { seen.add(patch[t]!); s.addScaledVector(unit[t]!, area.get(patch[t]!)!); }
    s.normalize().toArray(out, k * 3);
  }
  g.setAttribute("normal", new THREE.BufferAttribute(out, 3));
  return g;
}
const isCCW = (pts: V2[]) => pts.reduce((s, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]!; return s + x * v - u * y; }, 0) > 0;
const ccw = (pts: V2[]) => (isCCW(pts) ? pts : [...pts].reverse());
/** Outward corner directions (mitred) of a counter-clockwise outline. */
function miters(pts: V2[]): V2[] {
  const n = pts.length;
  return pts.map((_, i) => {
    const [ax, ay] = pts[(i + n - 1) % n]!, [bx, by] = pts[i]!, [cx, cy] = pts[(i + 1) % n]!;
    const l1 = Math.hypot(bx - ax, by - ay) || 1, l2 = Math.hypot(cx - bx, cy - by) || 1;
    const n1: V2 = [(by - ay) / l1, -(bx - ax) / l1], n2: V2 = [(cy - by) / l2, -(cx - bx) / l2];
    let mx = n1[0] + n2[0], my = n1[1] + n2[1]; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l;
    const k = Math.min(1.5, 1 / Math.max(0.3, mx * n1[0] + my * n1[1]));
    return [mx * k, my * k];
  });
}
const inset = (pts: V2[], d: number): V2[] => { const m = miters(pts); return pts.map(([x, y], i) => [x - m[i]![0] * d, y - m[i]![1] * d]); };
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, most: number, n = fit(r, most, ((a1 - a0) * PI) / 180)): V2[] =>
  Array.from({ length: n + 1 }, (_, k) => { const a = ((a0 + ((a1 - a0) * k) / n) * PI) / 180; return [cx + r * cos(a), cy + r * sin(a)]; });
/** Rounded rectangle outline, centred, one radius per corner allowed: [top right, top left, bottom left, bottom right]. */
function rr(w: number, h: number, r: number | [number, number, number, number], n = 4): V2[] {
  const q = typeof r === "number" ? [r, r, r, r] : r, x = w / 2, y = h / 2;
  return [...arc(x - q[0]!, y - q[0]!, q[0]!, 0, 90, n), ...arc(-x + q[1]!, y - q[1]!, q[1]!, 90, 180, n), ...arc(-x + q[2]!, -y + q[2]!, q[2]!, 180, 270, n), ...arc(x - q[3]!, -y + q[3]!, q[3]!, 270, 360, n)];
}
/** Sharp outline to rounded outline: every corner gets radius r, or the radius given for it. */
function round(pts: V2[], r: number | number[], n = 2): V2[] {
  const out: V2[] = [], N = pts.length;
  pts.forEach((b, i) => {
    const a = pts[(i + N - 1) % N]!, c = pts[(i + 1) % N]!, la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const d = Math.min(typeof r === "number" ? r : r[i]!, la * 0.49, lc * 0.49);
    if (d < 1e-4) { out.push(b); return; }
    const p: V2 = [b[0] + ((a[0] - b[0]) / la) * d, b[1] + ((a[1] - b[1]) / la) * d], q: V2 = [b[0] + ((c[0] - b[0]) / lc) * d, b[1] + ((c[1] - b[1]) / lc) * d];
    for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; out.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]); }
  });
  return out;
}
const shape = (pts: V2[], holes: V2[][] = []) => {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  return s;
};
/** Outline to solid, bevelled inwards, centred in z, total thickness d. */
function ext(pts: V2[], d: number, bevel = 0.012, seg = 1, holes: V2[][] = [], deg = 42) {
  const g = new THREE.ExtrudeGeometry(shape(pts, holes), { depth: Math.max(0.0005, d - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 1 });
  g.translate(0, 0, -d / 2 + bevel);
  return soft(g, deg);
}
/** Outline to a raised pad: open at the back (z = 0), bevelled front at z = d. For parts that sit on something. */
function pad(outline: V2[], d: number, bevel = 0.012, seg = 1, deg = 50) {
  const pts = ccw(outline), m = miters(pts), b = new Build(), N = pts.length;
  const ring = (z: number, off: number) => pts.map(([x, y], i) => b.v(x - m[i]![0] * off, y - m[i]![1] * off, z));
  const rings = [ring(0, 0)];
  for (let k = 0; k <= seg; k++) { const a = (k / seg) * PI / 2; rings.push(ring(d - bevel + bevel * sin(a), bevel * (1 - cos(a)))); }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; b.quad(rings[r]![i]!, rings[r]![j]!, rings[r + 1]![j]!, rings[r + 1]![i]!); }
  const top = rings[rings.length - 1]!;
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(inset(pts, bevel).map((q) => new THREE.Vector2(...q)), [])) b.tri(top[i!]!, top[j!]!, top[k!]!);
  return soft(b.geo(), deg);
}
/** Curve through 2D points, sampled. */
const curve2 = (pts: V2[], n: number, tension = 0.5): V2[] =>
  new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "catmullrom", tension).getPoints(n).map((v) => [v.x, v.y]);
/** A flat bar that follows a centre line: gives the outline, with round ends. Width may change along the way. */
function stroke(line: V2[], width: number | ((t: number) => number), round = 3): V2[] {
  const w = typeof width === "number" ? () => width : width, n = line.length, L: V2[] = [], R: V2[] = [];
  const dir = (i: number): V2 => { const a = line[Math.max(0, i - 1)]!, b = line[Math.min(n - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  line.forEach(([x, y], i) => { const [dx, dy] = dir(i), h = w(i / (n - 1)) / 2; L.push([x - dy * h, y + dx * h]); R.push([x + dy * h, y - dx * h]); });
  const cap = (i: number, s: number): V2[] => { const [dx, dy] = dir(i), h = w(i / (n - 1)) / 2, a = atan2(dy, dx) * 180 / PI, c = line[i]!; return round ? arc(c[0], c[1], h, a - 90 * s, a + 90 * s, round * 2).slice(1, -1) : []; };
  const end = cap(n - 1, 1), start = cap(0, 1).map(([x, y]): V2 => [2 * line[0]![0] - x, 2 * line[0]![1] - y]);
  return ccw([...R, ...end, ...L.reverse(), ...start]);
}
/** Round bar along 3D points; radius may change along it. */
function tube(pts: P3[], r: number | ((t: number) => number), n = 12, rs = 7, closed = false, tension = 0.5) {
  rs = fit(typeof r === "number" ? r : Math.max(r(0), r(0.5), r(1)), rs);
  const c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), closed, "catmullrom", tension);
  const g = new THREE.TubeGeometry(c, n, 1, rs, closed), p = g.attributes.position as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute;
  const f = typeof r === "number" ? () => r : r;
  for (let i = 0; i <= n; i++) { const o = c.getPointAt(closed && i === n ? 0 : i / n), rad = f(i / n); for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; p.setXYZ(k, o.x + nor.getX(k) * rad, o.y + nor.getY(k) * rad, o.z + nor.getZ(k) * rad); } }
  return g;
}
/** A path that goes exactly through the given points, so straight runs cost nothing and bends get all the segments. */
class Path3 extends THREE.Curve<THREE.Vector3> {
  constructor(private q: THREE.Vector3[]) { super(); }
  override getPointAt(u: number) { return this.q[Math.round(u * (this.q.length - 1))]!.clone(); }
  override getTangentAt(u: number) { const n = this.q.length - 1, i = Math.round(u * n); return this.q[Math.min(n, i + 1)]!.clone().sub(this.q[Math.max(0, i - 1)]!).normalize(); }
}
const tint = (g: THREE.BufferGeometry, u: number, v: number) => { const uv = g.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < uv.count; k++) uv.setXY(k, u, v); return g; };

/* ------------------------------------------------------------------ 1. police car */

const W = 0.78, BZ = 0.13, BY = 0.11, BELT = 0.825;               // body half width, side rounding (z and y), belt line
const DF = 0.586, DR = -0.426, DB = 0.272;                         // door opening: front, rear, bottom
const AX = 1.12, AY = 0.33, AR = 0.372, FLOOR = 0.21;              // wheel arches
const CW = 0.665, CBZ = 0.1, CBY = 0.085, WIN = 0.49;              // cabin half width, rounding, half width of the windscreen
const TH = [0, 30, 60, 90].map((d) => (d * PI) / 180);

/** The corners of the nose and the tail are pulled back, so the car is round when seen from above. */
const bodyBend = (v: THREE.Vector3) => { v.x -= sign(v.x) * 0.15 * Math.pow(Math.min(1, abs(v.z) / W), 2.6) * smooth(1.5, 1.8, abs(v.x)); };
/** The cabin leans in towards the roof; both screens bulge. */
const cabBend = (v: THREE.Vector3) => {
  const q = Math.min(1, abs(v.z) / (CW - 0.05));   // 1 on the whole side wall, so flat panes stay flat
  v.x += (smooth(0.1, 0.5, v.x) * 0.07 - smooth(0.7, 1.0, -v.x) * 0.06) * (1 - q * q);
  v.y += 0.014 * (1 - q * q) * smooth(1.15, 1.3, v.y);
  v.z *= 1 - 0.3 * Math.max(0, v.y - 0.8);
};

interface CarSkin { skin: THREE.BufferGeometry; under: THREE.BufferGeometry; nose: (y: number, z: number, s?: 1 | -1) => number; plan: (s: 1 | -1) => V2[] }
function carBody(): CarSkin {
  const d = (asin((AY - FLOOR) / (AR + 0.045)) * 180) / PI;
  type K = "arch" | "low" | "top";
  const arch = (x: number) => arc(x, AY, AR + 0.045, 180 + d, -d, 6).map(([u, v]): V2 => [u, Math.min(v, 0.7)]);   // edge hidden behind the lip
  const pts: { p: V2; b: number; k: K }[] = [];
  const add = (l: V2[], b: number, k: K) => l.forEach((p) => pts.push({ p, b, k }));
  add([[-1.62, FLOOR]], 0, "low");
  add(arch(-AX), 0, "arch");
  add(arch(AX), 0, "arch");
  add([[1.62, FLOOR]], 0, "low");
  add([[1.76, 0.29], [1.795, 0.38], [1.805, 0.5], [1.785, 0.62], [1.725, 0.72], [1.6, 0.783], [1.35, 0.82], [0.77, BELT], [DF, BELT], [DR, BELT], [-1.22, BELT],
    [-1.5, 0.82], [-1.66, 0.787], [-1.757, 0.707], [-1.795, 0.59], [-1.8, 0.46], [-1.76, 0.29]], BY, "top");
  const n = pts.length, m = miters(pts.map((q) => q.p));
  const rows: { z: number; f: number }[] = [];
  const inner = [0.6, 0.33];
  for (const t of [...TH].reverse()) rows.push({ z: -(W - BZ + BZ * sin(t)), f: 1 - cos(t) });
  for (const z of [...inner.map((z) => -z), 0, ...[...inner].reverse()]) rows.push({ z, f: 0 });
  for (const t of TH) rows.push({ z: W - BZ + BZ * sin(t), f: 1 - cos(t) });
  const pos = (i: number, r: number): P3 => { const q = pts[i]!, w = rows[r]!; return [q.p[0] - m[i]![0] * q.b * w.f, q.p[1] - m[i]![1] * q.b * w.f, w.z]; };
  const skin = new Build(), under = new Build(), R = rows.length;
  const id = pts.map((_, i) => rows.map((__, r) => skin.v(...pos(i, r))));
  pts.forEach((a, i) => {
    const j = (i + 1) % n, b = pts[j]!, low = a.k !== "top" || b.k !== "top";
    const mid = (a.p[0] + b.p[0]) / 2, cabin = !low && mid < 0.77 && mid > -1.22, door = cabin && mid < DF && mid > DR;
    for (let r = 0; r < R - 1; r++) {
      const bevel = r < 3 || r >= R - 4;
      if (low && (!bevel || (a.b === 0 && b.b === 0))) continue;
      if (door || (cabin && r > 3 && r < R - 5)) continue;
      skin.quad(id[i]![r]!, id[j]![r]!, id[j]![r + 1]!, id[i]![r + 1]!);
    }
    if (low) { const q = [pos(i, 0), pos(j, 0), pos(j, R - 1), pos(i, R - 1)].map(([x, y, z]): P3 => [x, y, z * 0.95]).map((v) => under.v(...v)); under.quad(q[0]!, q[1]!, q[2]!, q[3]!); }
  });
  // flat sides, open where the door is
  for (const s of [1, -1] as const) {
    const r = s > 0 ? R - 1 : 0, ring: { q: V2; v: number }[] = [];
    pts.forEach((c, i) => {
      const [x, y, z] = pos(i, r); ring.push({ q: [x, y], v: id[i]![r]! });
      if (c.p[0] === DF && c.k === "top") ring.push({ q: [DF, DB], v: skin.v(DF, DB, z) }, { q: [DR, DB], v: skin.v(DR, DB, z) });
    });
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring.map((e) => new THREE.Vector2(...e.q)), [])) { const [A, B, D] = [ring[a!]!.v, ring[b!]!.v, ring[c!]!.v]; if (s > 0) skin.tri(A, B, D); else skin.tri(A, D, B); }
  }
  const nose = (y: number, z: number, s: 1 | -1 = 1) => {
    const side = pts.filter((q) => q.k === "top" && q.p[0] * s > 1.5).map((q) => q.p).sort((a, b) => a[1] - b[1]);
    let x = side[0]![0];
    for (let k = 0; k < side.length - 1; k++) if (y >= side[k]![1] && y <= side[k + 1]![1]) x = lerp(side[k]![0], side[k + 1]![0], (y - side[k]![1]) / (side[k + 1]![1] - side[k]![1]));
    const v = new THREE.Vector3(x, y, z); bodyBend(v); return v.x;
  };
  const plan = (s: 1 | -1): V2[] => {
    const i = pts.findIndex((q) => q.k === "top" && q.p[0] * s > 1.77 && q.p[1] < 0.47);
    return rows.map((_, r) => { const v = new THREE.Vector3(...pos(i, r)); bodyBend(v); return [v.x, v.z]; });
  };
  return { skin: skin.geo(bodyBend), under: under.geo(bodyBend), nose, plan };
}

/** Side windows seen from the side: the door's window frame, and the quarter window behind it. */
const doorSharp: V2[] = [[DF, 0.8], [0.545, 0.87], [0.235, 1.195], [DR, 1.2], [DR, 0.8]];
const doorTop = round(doorSharp, [0, 0, 0.09, 0.045, 0], 2);
const quarter = round([[-0.525, 0.876], [-0.525, 1.18], [-0.775, 1.174], [-1.0, 0.876]], [0.035, 0.04, 0.09, 0.04], 2);

function carCabin() {
  const line: V2[] = [[0.815, 0.79], [0.765, 0.84], [0.57, 1.03], [0.4, 1.19], [0.32, 1.25], [0.2, 1.285], [-0.1, 1.302], [-0.45, 1.302], [-0.7, 1.285], [-0.84, 1.25], [-0.93, 1.19], [-1.1, 1.0], [-1.23, 0.845], [-1.27, 0.79]];
  const front = [1, 3], back = [10, 12], n = line.length;
  const m = miters(line);
  m[0] = m[1]!; m[n - 1] = m[n - 2]!;
  const at = (i: number, z: number, f: number, off: number): P3 => [line[i]![0] - m[i]![0] * (CBY * f + off), line[i]![1] - (i === 0 || i === n - 1 ? 0 : m[i]![1]) * (CBY * f + off), z];
  const open = (i: number, z0: number, z1: number) => ((i >= front[0]! && i < front[1]!) || (i >= back[0]! && i < back[1]!)) && abs(z0 + z1) / 2 < WIN;
  const side = (f: number, off: number): V2[] => line.map((_, i) => { const p = at(i, 0, f, off); return [p[0], p[1]]; });
  const notch = [...doorTop].reverse(), withDoor = (ring: V2[]): V2[] => [...ring, ...notch];
  // outer shell
  const skin = new Build();
  const rows: { z: number; f: number }[] = [];
  for (const t of [...TH].reverse()) rows.push({ z: -(CW - CBZ + CBZ * sin(t)), f: 1 - cos(t) });
  for (const z of [-WIN, 0, WIN]) rows.push({ z, f: 0 });
  for (const t of TH) rows.push({ z: CW - CBZ + CBZ * sin(t), f: 1 - cos(t) });
  const id = line.map((_, i) => rows.map((r) => skin.v(...at(i, r.z, r.f, 0))));
  for (let i = 0; i < n - 1; i++) for (let r = 0; r < rows.length - 1; r++) if (!open(i, rows[r]!.z, rows[r + 1]!.z)) skin.quad(id[i]![r]!, id[i + 1]![r]!, id[i + 1]![r + 1]!, id[i]![r + 1]!);
  for (const s of [1, -1] as const) {
    const ring = withDoor(side(1, 0)), all = [...ring, ...quarter], base = line.map((_, i) => id[i]![s > 0 ? rows.length - 1 : 0]!);
    const v = all.map(([x, y], k) => (k < n ? base[k]! : skin.v(x, y, s * CW)));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring.map((q) => new THREE.Vector2(...q)), [quarter.map((q) => new THREE.Vector2(...q))])) if (s > 0) skin.tri(v[a!]!, v[b!]!, v[c!]!); else skin.tri(v[a!]!, v[c!]!, v[b!]!);
  }
  // inner lining, seen through the windows, and the edges of the window openings
  const T = 0.035, lin = new Build(), lr = [-(CW - T), -WIN, 0, WIN, CW - T];
  const li = line.map((_, i) => lr.map((z) => lin.v(...at(i, z, abs(z) > WIN ? 0.5 : 0, T))));
  for (let i = 0; i < n - 1; i++) if (!open(i, 0, 0)) lin.quad(li[i]![0]!, li[i + 1]![0]!, li[i + 1]![4]!, li[i]![4]!, true); else for (const r of [0, 3]) lin.quad(li[i]![r]!, li[i + 1]![r]!, li[i + 1]![r + 1]!, li[i]![r + 1]!, true);
  const rim = new Build();
  const loop = (outer: P3[], inn: P3[], flip: boolean, closed = true) => { const o = outer.map((p) => rim.v(...p)), q = inn.map((p) => rim.v(...p)); for (let k = 0; k < o.length - (closed ? 0 : 1); k++) { const l = (k + 1) % o.length; rim.quad(o[k]!, o[l]!, q[l]!, q[k]!, flip); } };
  for (const s of [1, -1] as const) {
    const ring = withDoor(side(0.5, T)), all = [...ring, ...quarter], v = all.map(([x, y]) => lin.v(x, y, s * (CW - T)));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring.map((q) => new THREE.Vector2(...q)), [quarter.map((q) => new THREE.Vector2(...q))])) if (s < 0) lin.tri(v[a!]!, v[b!]!, v[c!]!); else lin.tri(v[a!]!, v[c!]!, v[b!]!);
    const q3 = (l: V2[], z: number) => l.map(([x, y]): P3 => [x, y, z]);
    loop(q3(quarter, s * CW), q3(quarter, s * (CW - T)), (s > 0) === isCCW(quarter));
    loop(q3(notch, s * CW), q3(notch, s * (CW - T)), s < 0, false);
  }
  const glass = new Build();
  for (const [a, b] of [front, back] as [number, number][]) {
    const idx = Array.from({ length: b - a + 1 }, (_, k) => a + k);
    const path = (off: number): P3[] => [...idx.map((i) => at(i, -WIN, 0, off)), ...idx.slice().reverse().map((i) => at(i, WIN, 0, off))];
    loop(path(0), path(T), false);
    const zs = [-WIN, 0, WIN], gi = idx.map((i) => zs.map((z) => glass.v(...at(i, z, 0, 0.014))));
    for (let i = 0; i < idx.length - 1; i++) for (let r = 0; r < 2; r++) glass.quad(gi[i]![r]!, gi[i + 1]![r]!, gi[i + 1]![r + 1]!, gi[i]![r + 1]!);
  }
  for (const s of [1, -1] as const) pane(glass, quarter, s * (CW - 0.014), s);
  return { skin: skin.geo(cabBend), lining: lin.geo(cabBend), rim: rim.geo(cabBend), glass: glass.geo(cabBend) };
}
function pane(b: Build, pts: V2[], z: number, s: number) {
  const l = ccw(pts), v = l.map(([x, y]) => b.v(x, y, z));
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(l.map((q) => new THREE.Vector2(...q)), [])) if (s > 0) b.tri(v[i!]!, v[j!]!, v[k!]!); else b.tri(v[i!]!, v[k!]!, v[j!]!);
}

/** Paint for the car: lettering, number plate and small colour fields, on one lit material. */
function carPaint() {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const x = c.getContext("2d")!;
  x.fillStyle = C.denim; x.fillRect(0, 0, 512, 184);
  x.fillStyle = C.porcelain; x.textAlign = "center"; x.textBaseline = "middle"; x.font = `800 150px ${FONT}`;
  x.fillText("警", 152, 96); x.fillText("察", 360, 96);
  [C.butter, C.rose, C.glowWarm, C.apricot, C.steel].forEach((k, i) => { x.fillStyle = k; x.fillRect(i * 56, 192, 56, 64); });
  x.fillStyle = C.porcelain; x.fillRect(288, 184, 224, 72); x.strokeStyle = C.denim; x.lineWidth = 6; x.beginPath(); x.roundRect(297, 193, 206, 54, 12); x.stroke();
  x.fillStyle = C.denim; x.font = `800 38px ${FONT}`; x.fillText("小家·110", 400, 221);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.25, metalness: 0, name: "car-paint" });
}
const PAINT = { butter: 28, red: 84, lamp: 140, orange: 196, steel: 252 } as const;
const paint = (g: THREE.BufferGeometry, k: keyof typeof PAINT) => tint(g.clone(), PAINT[k] / 512, 1 - 224 / 256);
/** Plane that shows a part of the paint sheet (pixels). */
function decal(w: number, h: number, [x, y, dx, dy]: [number, number, number, number]) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv as THREE.BufferAttribute;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (x + uv.getX(k) * dx) / 512, 1 - (y + (1 - uv.getY(k)) * dy) / 256);
  return g;
}

export function buildPoliceCar(): Piece {
  const g = new THREE.Group();
  const white = mat("porcelain", "gloss"), blue = mat("denim", "gloss"), dark = mat("charcoal", "satin"), glass = mat("glass", "glass"), sign = carPaint();
  const body = carBody(), cab = carCabin();
  put(g, body.skin, white); put(g, body.under, dark);
  put(g, cab.skin, white); put(g, cab.lining, dark); put(g, cab.rim, dark); put(g, cab.glass, glass, { shadow: false });

  /* wheel arch lips and sill in one denim moulding per side */
  {
    const R2 = 0.462, deg = (h: number, r: number) => (asin((AY - h) / r) * 180) / PI, lo = deg(FLOOR, AR), lo2 = deg(FLOOR, R2), up = deg(DB - 0.008, R2);
    const line: V2[] = [...arc(-AX, AY, AR, 180 + lo - 4, -lo + 4, 11), [-AX + AR + 0.025, FLOOR], [AX - AR - 0.025, FLOOR], ...arc(AX, AY, AR, 180 + lo - 4, -lo + 4, 11), [AX + AR + 0.02, FLOOR], ...arc(AX, AY, R2, -lo2, 180 + up, 11), ...arc(-AX, AY, R2, -up, 180 + lo2, 11), [-AX - AR - 0.02, FLOOR]];
    const lip = pad(line, 0.104, 0.022).translate(0, 0, W - 0.07);
    put(g, lip, blue); put(g, lip, blue, { rot: [0, PI, 0] });
  }
  /* bumpers: a soft bar that follows the round nose and tail */
  for (const s of [1, -1] as const) {
    const p = body.plan(s); p[0] = [s * 1.56, -W]; p[p.length - 1] = [s * 1.56, W];
    const line: V2[] = [p[0]!, ...body.plan(s), p[p.length - 1]!];
    const cut: V2[] = [[-0.02, 0.2], [0.04, 0.207], [0.058, 0.25], [0.054, 0.345], [-0.03, 0.4]];
    const b = new Build();
    const id = line.map(([x, z], i) => {
      const a = line[Math.max(0, i - 1)]!, c = line[Math.min(line.length - 1, i + 1)]!, l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = ((c[1] - a[1]) / l) * s, nz = (-(c[0] - a[0]) / l) * s;
      return cut.map(([o, y]) => b.v(x + nx * o, y, z + nz * o));
    });
    for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < cut.length - 1; k++) b.quad(id[i]![k]!, id[i]![k + 1]!, id[i + 1]![k + 1]!, id[i + 1]![k]!, s < 0);
    for (const i of [0, line.length - 1]) for (let k = 1; k < cut.length - 1; k++) { const v = id[i]!; if ((i === 0) === (s > 0)) b.tri(v[0]!, v[k + 1]!, v[k]!); else b.tri(v[0]!, v[k]!, v[k + 1]!); }
    put(g, soft(b.geo(), 50), blue);
  }

  /* inside: tub, door frames, seats, dashboard, steering wheel */
  {
    const b = new Build(), q = (...p: P3[]) => { const v = p.map((e) => b.v(...e)); b.quad(v[0]!, v[1]!, v[2]!, v[3]!); };
    const x0 = -0.72, x1 = 0.72, y0 = DB + 0.004, y1 = 0.8, z = 0.64;
    q([x0, y0, z], [x1, y0, z], [x1, y0, -z], [x0, y0, -z]);
    q([x0, y0, z], [x0, y0, -z], [x0, y1, -z], [x0, y1, z]); q([x1, y0, -z], [x1, y0, z], [x1, y1, z], [x1, y1, -z]);
    q([-1.32, 0.818, z], [x0, 0.818, z], [x0, 0.818, -z], [-1.32, 0.818, -z]); q([x1 - 0.02, 0.818, z], [0.82, 0.818, z], [0.82, 0.818, -z], [x1 - 0.02, 0.818, -z]);
    for (const s of [1, -1]) {
      const f = (a: P3, c: P3, d: P3, e: P3) => (s > 0 ? q(a, c, d, e) : q(e, d, c, a));
      for (const [a, c] of [[x0, DR], [DF, x1]] as V2[]) f([a, y0, s * z], [a, y1, s * z], [c, y1, s * z], [c, y0, s * z]);
      f([DR, DB, s * W], [DF, DB, s * W], [DF, y0, s * z], [DR, y0, s * z]);
      f([DF, DB, s * W], [DF, 0.7, s * W], [DF, BELT, s * z], [DF, DB, s * z]);
      f([DR, DB, s * z], [DR, BELT, s * z], [DR, 0.7, s * W], [DR, DB, s * W]);
    }
    put(g, soft(b.geo(), 10), dark);
    const seat: V2[] = [[0.25, 0.3], [0.29, 0.42], [0.24, 0.475], [0.02, 0.455], [-0.05, 0.6], [-0.12, 0.98], [-0.17, 1.0], [-0.215, 0.96], [-0.16, 0.3]];
    for (const z of [0.31, -0.31]) put(g, ext(seat, 0.44, 0.035), blue, { at: [0, 0, z] });
    put(g, ext(seat, 1.14, 0.035), blue, { at: [-0.62, 0.02, 0] });
    put(g, ext([[0.74, 0.6], [0.74, 0.835], [0.6, 0.835], [0.53, 0.8], [0.52, 0.72], [0.58, 0.6]], 1.24, 0.02), dark);
    put(g, torus(0.125, 0.016, 4, 12), white, { at: [0.43, 0.8, -0.31], rot: [0, PI / 2, 0.4] });
    put(g, cyl(0.016, 0.02, 0.16, 6), white, { at: [0.49, 0.77, -0.31], rot: [0, 0, 1.15] });
  }

  /* doors: panel with rounded shoulder, window frame, glass, handle, mirror, lettering */
  const door = (s: 1 | -1) => {
    const d = new THREE.Group(), px = DF - 0.006, pz = s * (W + 0.004);
    d.position.set(px, 0, pz);
    const here = <T extends THREE.BufferGeometry>(q: T) => { q.translate(-px, 0, -pz); return q; };
    const e = 0.006, sect: V2[] = [[W + e, DB + 0.01]];
    for (const t of [...TH].reverse()) sect.push([W - BZ + (BZ + e) * sin(t), BELT - BY * (1 - cos(t)) + e * cos(t)]);
    sect.push([0.605, BELT + e], [0.605, 0.76], [0.69, 0.7], [0.7, DB + 0.01]);
    const len = DF - DR - 0.02, panel = ext(sect.map(([z, y]): V2 => [-s * z, y]), len, 0.01, 1);
    panel.rotateY(PI / 2); panel.translate((DF + DR) / 2, 0, 0);
    put(d, here(panel), blue);
    const sharp = inset(ccw(doorSharp.map(([x, y]): V2 => [x, y < 0.81 ? 0.812 : y])), 0.008), edge = round(sharp, [0, 0, 0.085, 0.04, 0], 2), hole = round(inset(sharp, 0.052), [0, 0, 0.07, 0.03, 0.02], 2);
    const frame = ext(edge, 0.036, 0.007, 1, [hole]); frame.translate(0, 0, s * (CW - 0.016)); deform(frame, cabBend);
    put(d, here(soft(frame)), white);
    const gl = new Build(); pane(gl, round(inset(sharp, 0.045), [0, 0, 0.07, 0.03, 0.02], 2), s * (CW - 0.018), s); put(d, here(gl.geo(cabBend)), glass, { shadow: false });
    put(d, here(decal(0.66, 0.66 * (172 / 512), [0, 6, 512, 172]).rotateY(s > 0 ? 0 : PI).translate(0.09, 0.475, s * (W + e + 0.004))), sign);
    put(d, here(pad(rr(0.14, 0.036, 0.0175, 2), 0.028, 0.01).rotateY(s > 0 ? 0 : PI).translate(DR + 0.125, 0.64, s * (W + e))), white);
    put(d, here(new THREE.SphereGeometry(1, 8, 5).scale(0.05, 0.062, 0.078).translate(0.5, 0.9, s * 0.775)), blue);
    put(d, here(new THREE.CylinderGeometry(0.016, 0.02, 0.1, 6).rotateX(PI / 2).translate(0.5, 0.855, s * 0.7)), dark);
    return d;
  };
  const dr = door(1); dr.name = "mv-door"; mergeStatic(dr); g.add(dr);
  g.add(door(-1));

  /* face: round lamps, grille, number plates, star; tail: lamps and boot handle */
  const ringG = lathe([[0.136, -0.04], [0.13, 0.026], [0.1, 0.03]], 18), lens = paint(new THREE.SphereGeometry(0.16, 18, 2, 0, PI * 2, 0, 0.72).translate(0, -0.095, 0), "lamp");
  for (const s of [1, -1]) {
    const y = 0.56, z = s * 0.525, a = new THREE.Group(); a.position.set(body.nose(y, z) - 0.012, y, z); a.rotation.set(0, -s * 0.2, -PI / 2 + 0.06);
    put(a, ringG, blue); put(a, lens, sign); g.add(a);
    const r = new THREE.Group(); r.position.set(body.nose(0.57, s * 0.55, -1) + 0.03, 0.57, s * 0.55); r.rotation.y = -PI / 2 + s * 0.28;
    put(r, paint(pad(rr(0.13, 0.22, 0.062, 3), 0.062, 0.022, 1, 70), "red"), sign); g.add(r);
  }
  const gx = body.nose(0.53, 0.2);
  put(g, pad(rr(0.6, 0.13, 0.062, 3), 0.045, 0.014), dark, { at: [gx - 0.016, 0.53, 0], rot: [0, PI / 2, 0] });
  for (const y of [0.507, 0.553]) put(g, new THREE.BoxGeometry(0.02, 0.014, 0.5), white, { at: [gx + 0.028, y, 0] });
  put(g, pad(rr(0.3, 0.05, 0.024, 2), 0.04, 0.014), blue, { at: [body.nose(0.6, 0.1, -1) + 0.008, 0.6, 0], rot: [0, -PI / 2, 0] });
  for (const s of [1, -1] as const) {
    const x = s * (Math.max(...body.plan(s).map((q) => abs(q[0]))) + 0.063);
    put(g, decal(0.32, 0.32 * (72 / 224), [288, 184, 224, 72]), sign, { at: [x, 0.294, 0], rot: [0, (s * PI) / 2, 0] });
  }
  const star: V2[] = Array.from({ length: 10 }, (_, k) => { const a = PI / 2 + (k * PI) / 5, r = k % 2 ? 0.066 : 0.128; return [r * cos(a), r * sin(a)]; });
  const badge = new THREE.Group(); badge.position.set(1.28, 0.806, 0); badge.rotation.z = -0.055; g.add(badge);
  put(badge, paint(pad(star, 0.034, 0.01, 1, 20), "butter"), sign, { rot: [-PI / 2, 0, -PI / 2] });

  /* wheels */
  const tyre = lathe([[0.328, -0.09], [0.332, 0.05], [0.288, 0.108], [0.2, 0.1]], 20);
  const cap = lathe([[0.212, 0.075], [0.188, 0.112]], 20), hub = new THREE.SphereGeometry(1, 10, 2, 0, PI * 2, 0, PI / 2).scale(0.066, 0.036, 0.066).translate(0, 0.11, 0);
  const wheels: THREE.Group[] = [];
  ([[AX, 1], [AX, -1], [-AX, 1], [-AX, -1]] as V2[]).forEach(([x, s], i) => {
    const w = new THREE.Group(); w.name = `mv-wheel-${i + 1}`; w.position.set(x, AY, s * 0.665);
    const o = new THREE.Group(); o.rotation.x = (s * PI) / 2; w.add(o);
    put(o, tyre, dark); put(o, cap, white); put(o, hub, blue);
    put(o, new THREE.CircleGeometry(0.188, 20), white, { at: [0, 0.112, 0], rot: [-PI / 2, 0, 0] });
    for (let k = 0; k < 5; k++) { const a = (k / 5) * PI * 2; put(o, new THREE.CircleGeometry(0.032, 7), dark, { at: [0.127 * cos(a), 0.1165, 0.127 * sin(a)], rot: [-PI / 2, 0, 0] }); }
    mergeStatic(w); g.add(w); wheels.push(w);
  });

  /* light bar */
  const LX = -0.2, LY = 1.316;
  put(g, pad(rr(0.98, 0.2, 0.09, 3), 0.07, 0.014), dark, { at: [LX, LY - 0.034, 0], rot: [-PI / 2, 0, PI / 2] });
  put(g, pad(rr(0.16, 0.13, 0.04, 1), 0.07, 0.02), white, { at: [LX, LY + 0.034, 0], rot: [-PI / 2, 0, PI / 2] });
  const red = mat("rose", "gloss").clone(), blu = mat("denim", "gloss").clone();
  red.color.set("#d8545c"); red.emissive.set("#ff2f3a"); blu.color.set("#4f86c6"); blu.emissive.set("#2f7dff");
  ([[red, 0.29, "mv-light-red"], [blu, -0.29, "mv-light-blue"]] as const).forEach(([m, z, name]) => {
    const l = new THREE.Group(); l.name = name; l.position.set(LX, LY + 0.034, z);
    put(l, new THREE.SphereGeometry(1, 14, 4, 0, PI * 2, 0, PI / 2).scale(0.085, 0.1, 0.17), m); g.add(l);
  });

  const setLights = (t: number, on: boolean) => {
    const p = Math.floor(t * 5) % 2;
    red.emissiveIntensity = on ? (p === 0 ? 2.2 : 0.12) : 0.06;
    blu.emissiveIntensity = on ? (p === 1 ? 2.2 : 0.12) : 0.06;
  };
  setLights(0, false);
  mergeStatic(g);
  const out = piece("police-car", g, {
    label: "警車", footprint: [3.7, 1.7], height: 1.45,
    anchors: [
      { name: "door", at: [-0.65, 0, 1.2], facing: PI, pose: "stand", approach: [-0.65, 1.35] },
      { name: "door-2", at: [-0.1, 0, -1.15], facing: 0, pose: "stand", approach: [-0.1, -1.35] },
    ],
  }, (k) => { dr.rotation.y = k * 1.15; });
  Object.assign(out.userData, { setLights, roll: (distance: number) => { for (const w of wheels) w.rotation.z = -distance / AY; } });
  return out;
}

/* ------------------------------------------------------------------ 2. street lamp */

export function buildStreetLamp(): Piece {
  const g = new THREE.Group(), post = mat("pine", "satin"), brass = mat("butter", "satin");
  put(g, lathe([[0.176, 0], [0.18, 0.035], [0.166, 0.06], [0.112, 0.085], [0.088, 0.13], [0.08, 0.3], [0.054, 0.365], [0.045, 0.42]], 20), post);
  put(g, cyl(0.034, 0.046, 1.5, 14), post, { at: [0, 1.16, 0] });
  put(g, lathe([[0.044, 0.4], [0.062, 0.412], [0.062, 0.438], [0.044, 0.45]], 14), brass);
  // cross bar with ball ends
  put(g, cyl(0.013, 0.013, 0.28, 8), post, { at: [0, 1.7, 0], rot: [0, 0, PI / 2] });
  for (const s of [1, -1]) put(g, sph(0.024, 8, 6), brass, { at: [s * 0.15, 1.7, 0] });
  // cup, globe, hat
  put(g, lathe([[0.034, 1.86], [0.056, 1.88], [0.036, 1.91], [0.05, 1.945], [0.108, 1.985], [0.12, 2.012], [0.086, 2.02]], 18), post);
  put(g, lathe([[0.1, 2.262], [0.172, 2.248], [0.181, 2.262], [0.17, 2.296], [0.13, 2.336], [0.075, 2.366], [0.036, 2.386], [0.028, 2.42]], 20), post);
  put(g, sph(0.036, 10, 7), brass, { at: [0, 2.453, 0], scale: [1, 1.25, 1] });
  const glow = mat("glowWarm", "glow").clone(); glow.roughness = 0.3;
  const globe = new THREE.Group(); globe.name = "mv-glow"; g.add(globe);
  put(globe, sph(0.15, 20, 11), glow, { at: [0, 2.135, 0], shadow: false });
  const off = new THREE.Color(C.cream), on = new THREE.Color(C.glowWarm);
  const animate = (k: number) => { glow.color.lerpColors(off, on, k); glow.emissiveIntensity = 1.35 * k; };
  animate(0); mergeStatic(g);
  return piece("street-lamp", g, { label: "路燈", footprint: [0.36, 0.36], height: 2.5, anchors: [] }, animate);
}

/* ------------------------------------------------------------------ 3. street tree */

/** Soft leaf clusters: displaced spheres; triangles buried inside a neighbour are left out. */
function crown(balls: { c: P3; r: number }[], detail = 3, ground = -9): THREE.BufferGeometry[] {
  const lump = (n: THREE.Vector3, i: number) => 1 + 0.055 * sin(n.x * 5.2 + i * 1.7) * cos(n.y * 4.6 + i) + 0.05 * sin(n.z * 6.1 + n.y * 3.3 + i * 2.3) + 0.03 * cos(n.x * 9 + n.z * 8 + i);
  return balls.map(({ c, r }, i) => {
    const src = new THREE.IcosahedronGeometry(1, detail), n = new THREE.Vector3();
    deform(src, (v) => { n.copy(v).normalize(); const q = r * lump(n, i); v.set(c[0] + n.x * q, c[1] + n.y * q * 0.94, c[2] + n.z * q); });
    const whole = soft(src, 180), p = whole.attributes.position!, nor = whole.attributes.normal!, keep: number[] = [];
    for (let t = 0; t < p.count; t += 3) {
      const hidden = [0, 1, 2].every((k) => balls.some((o, j) => j !== i && Math.hypot(p.getX(t + k) - o.c[0], (p.getY(t + k) - o.c[1]) / 0.94, p.getZ(t + k) - o.c[2]) < o.r * 0.88));
      if (!hidden && Math.max(p.getY(t), p.getY(t + 1), p.getY(t + 2)) > ground) keep.push(t, t + 1, t + 2);
    }
    const g = new THREE.BufferGeometry(), a = new Float32Array(keep.length * 3), b = new Float32Array(keep.length * 3);
    keep.forEach((k, q) => { a.set([p.getX(k), p.getY(k), p.getZ(k)], q * 3); b.set([nor.getX(k), nor.getY(k), nor.getZ(k)], q * 3); });
    g.setAttribute("position", new THREE.BufferAttribute(a, 3)); g.setAttribute("normal", new THREE.BufferAttribute(b, 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(keep.length * 2), 2));
    return g;
  });
}

export function buildStreetTree(): Piece {
  const g = new THREE.Group(), bark = mat("walnut"), light = mat("leaf"), deep = mat("leafDark"), stone = mat("stone");
  // kerb, soil, ground cover
  put(g, ext(rr(0.9, 0.9, 0.13, 3), 0.12, 0.028, 1, [rr(0.68, 0.68, 0.07, 2)], 60), stone, { at: [0, 0.06, 0], rot: [-PI / 2, 0, 0] });
  put(g, new THREE.ShapeGeometry(shape(rr(0.7, 0.7, 0.08, 1))), mat("soil"), { at: [0, 0.085, 0], rot: [-PI / 2, 0, 0] });
  crown([{ c: [0.2, 0.1, 0.17], r: 0.12 }, { c: [0.07, 0.09, 0.24], r: 0.085 }, { c: [-0.22, 0.095, -0.15], r: 0.1 }], 2, 0.08).forEach((q) => put(g, q, light));
  for (const [x, y, z] of [[0.17, 0.215, 0.2], [0.26, 0.19, 0.21], [0.06, 0.172, 0.27], [-0.21, 0.19, -0.11]] as P3[]) put(g, sph(0.026, 6, 4), mat("butter", "satin"), { at: [x, y, z], scale: [1, 0.7, 1] });
  // trunk and two branches
  const flare = (t: number) => 0.066 + 0.055 * Math.pow(1 - t, 7) - 0.02 * t;
  put(g, tube([[0, 0.05, 0], [0.025, 0.4, 0], [-0.035, 0.85, 0.015], [0.01, 1.25, 0], [0.02, 1.6, 0]], flare, 9, 9), bark);
  put(g, tube([[-0.03, 0.92, 0.01], [-0.1, 1.08, 0.03], [-0.25, 1.38, 0.05]], (t) => 0.038 - 0.014 * t, 3, 6), bark);
  put(g, tube([[-0.015, 1.06, 0], [0.09, 1.2, 0], [0.24, 1.42, 0.02]], (t) => 0.034 - 0.012 * t, 3, 6), bark);
  const balls: { c: P3; r: number }[] = [
    { c: [0.0, 1.72, 0.0], r: 0.4 }, { c: [0.1, 1.99, 0.03], r: 0.31 }, { c: [-0.2, 1.88, 0.06], r: 0.28 },
    { c: [-0.31, 1.56, 0.08], r: 0.29 }, { c: [0.32, 1.6, 0.05], r: 0.3 }, { c: [0.05, 1.5, 0.27], r: 0.27 }, { c: [-0.02, 1.58, -0.27], r: 0.3 },
  ];
  crown(balls).forEach((q, i) => put(g, q, i < 3 ? light : deep));
  mergeStatic(g);
  return piece("street-tree", g, { label: "行道樹", footprint: [0.9, 0.9], height: 2.3, anchors: [] });
}

/* ------------------------------------------------------------------ 4. bench */

export function buildStreetBench(): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), iron = mat("pine", "satin");
  // slats: [z, y, depth, thickness, tilt]
  const slat = (z: number, y: number, d: number, t: number, tilt: number) => put(g, ext(rr(d, t, Math.min(d, t) * 0.36, 1), 1.5, 0.01, 1, [], 50).rotateY(PI / 2), wood, { at: [0, y, z], rot: [tilt, 0, 0] });
  slat(0.219, 0.366, 0.094, 0.04, 0.34); slat(0.111, 0.38, 0.098, 0.04, 0.03); slat(-0.001, 0.377, 0.098, 0.04, -0.05); slat(-0.112, 0.37, 0.098, 0.04, -0.08);
  slat(-0.184, 0.498, 0.04, 0.096, -0.16); slat(-0.202, 0.612, 0.04, 0.096, -0.16); slat(-0.221, 0.728, 0.04, 0.1, -0.16);
  // cast sides, drawn in side view (x = towards the front)
  const back = ext(stroke(curve2([[-0.235, 0.022], [-0.19, 0.18], [-0.168, 0.34], [-0.205, 0.52], [-0.246, 0.735]], 6), (t) => 0.058 - 0.022 * t, 2), 0.05, 0.012);
  const front = ext(stroke(curve2([[0.245, 0.022], [0.195, 0.16], [0.2, 0.33], [0.238, 0.48], [0.205, 0.575], [0.08, 0.596], [-0.21, 0.572]], 13), (t) => 0.056 - 0.012 * t, 2), 0.056, 0.012);
  const rail = ext(stroke(curve2([[-0.17, 0.33], [0.0, 0.34], [0.2, 0.33]], 2), 0.05, 0), 0.044, 0.01);
  const brace = ext(stroke(curve2([[-0.2, 0.15], [0.0, 0.215], [0.2, 0.15]], 5), 0.034, 0), 0.036, 0.008);
  for (const x of [-0.6, 0.6]) {
    for (const q of [back, front, rail, brace]) put(g, q, iron, { at: [x, 0, 0], rot: [0, -PI / 2, 0] });
    for (const z of [-0.232, 0.24]) put(g, pad(rr(0.075, 0.075, 0.024, 1), 0.026, 0.01).rotateX(-PI / 2), iron, { at: [x, 0, z] });
  }
  mergeStatic(g);
  return piece("street-bench", g, {
    label: "長椅", footprint: [1.5, 0.55], height: 0.78,
    anchors: [
      { name: "seat-1", at: [-0.33, 0.4, 0.05], facing: 0, pose: "sit", approach: [-0.33, 0.62] },
      { name: "seat-2", at: [0.33, 0.4, 0.05], facing: 0, pose: "sit", approach: [0.33, 0.62] },
    ],
  });
}

/* ------------------------------------------------------------------ 5. clinic totem */

export function buildClinicTotem(): Piece {
  const g = new THREE.Group(), white = mat("porcelain", "satin"), sage = mat("sage", "satin"), rose = mat("rose", "gloss");
  put(g, pad(rr(0.7, 0.3, 0.11, 4), 0.06, 0.018), mat("stone"), { rot: [-PI / 2, 0, 0] });
  // two shells with the lit seam between them; the top is a full arch
  const w = 0.58, y0 = 0.05, top = 1.885, r = w / 2, line = (d: number): V2[] => [[-r - d, y0], [r + d, y0], ...arc(0, top - r, r + d, 0, 180, 16)];
  for (const s of [0, PI]) put(g, pad(line(0), 0.098, 0.03, 2), white, { at: [0, 0, 0], rot: [0, s, 0] });
  const glow = mat("glowWarm", "glow").clone(), seam = new THREE.Group(); seam.name = "mv-glow"; g.add(seam);
  put(seam, ext(line(0.013), 0.05, 0.012), glow, { shadow: false });
  // sage foot with a soft hill line
  const hill = curve2([[-r - 0.022, 0.25], [-r + 0.02, 0.322], [-0.14, 0.34], [0.05, 0.272], [0.2, 0.232], [r - 0.018, 0.232], [r + 0.022, 0.18]], 16);
  put(g, ext([[-r - 0.022, y0], [r + 0.022, y0], ...hill.reverse()], 0.236, 0.036, 2), sage);
  // cross and lettering, front and back
  const c = document.createElement("canvas"); c.width = 256; c.height = 512;
  const x = c.getContext("2d")!;
  x.fillStyle = C.porcelain; x.fillRect(0, 0, 256, 512); x.fillStyle = x.strokeStyle = C.pine; x.lineWidth = 7; x.lineJoin = "round"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = `800 208px ${FONT}`;
  for (const [t, y] of [["診", 138], ["所", 372]] as const) { x.fillText(t, 128, y); x.strokeText(t, 128, y); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0, name: "totem-text" });
  const a = 0.056, b = 0.165, cross = round([[a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a], [-a, -b], [a, -b], [a, -a], [b, -a], [b, a]], [0.012, 0.03, 0.03, 0.012, 0.03, 0.03, 0.012, 0.03, 0.03, 0.012, 0.03, 0.03], 2);
  for (const s of [0, PI]) {
    const f = new THREE.Group(); f.rotation.y = s; g.add(f);
    put(f, pad(cross, 0.036, 0.014), rose, { at: [0, top - r - 0.005, 0.092] });
    put(f, new THREE.PlaneGeometry(0.4, 0.8), face, { at: [0, 0.89, 0.102], shadow: false });
  }
  const off = new THREE.Color(C.butter), on = new THREE.Color(C.glowWarm);
  const animate = (k: number) => { glow.color.lerpColors(off, on, k); glow.emissiveIntensity = 1.3 * k; };
  animate(0); mergeStatic(g);
  return piece("clinic-totem", g, { label: "診所招牌", footprint: [0.7, 0.3], height: 1.9, anchors: [] }, animate);
}

/* ------------------------------------------------------------------ 6. bollard, bike rack */

export function buildBollard(): Piece {
  const g = new THREE.Group(), up: P3 = [-PI / 2, 0, 0];
  put(g, pad(rr(0.2, 0.2, 0.06, 3), 0.045, 0.016), mat("stone"), { rot: up });
  put(g, pad(rr(0.142, 0.142, 0.045, 3), 0.42, 0.012), mat("pine", "satin"), { rot: up });
  put(g, pad(rr(0.152, 0.152, 0.049, 3), 0.075, 0.008), mat("porcelain", "satin"), { at: [0, 0.29, 0], rot: up });
  put(g, pad(rr(0.166, 0.166, 0.054, 3), 0.09, 0.034, 2), mat("pine", "satin"), { at: [0, 0.41, 0], rot: up });
  mergeStatic(g);
  return piece("bollard", g, { label: "路樁", footprint: [0.2, 0.2], height: 0.5, anchors: [] });
}

export function buildBikeRack(): Piece {
  const g = new THREE.Group(), steel = mat("steel", "metal"), dark = mat("charcoal", "satin"), frame = mat("sage", "gloss"), tan = mat("honey", "satin");
  // rack: four hoops on two floor rails
  const hoopLine: V2[] = [[0.54, 0.03], ...arc(0.355, 0.235, 0.185, 0, 180, 12), [0.17, 0.03]];
  const hoop = new THREE.TubeGeometry(new Path3(hoopLine.map(([x, y]) => new THREE.Vector3(x, y, 0))), hoopLine.length - 1, 0.021, 6);
  for (const z of [-0.39, -0.13, 0.13, 0.39]) put(g, hoop, steel, { at: [0, 0, z] });
  for (const x of [0.17, 0.54]) put(g, ext(rr(0.075, 0.05, 0.018, 1), 0.9, 0.01), steel, { at: [x, 0.025, 0] });
  // bicycle: nose towards +X, front wheel between the middle hoops
  const R = 0.212, y = 0.24, xf = 0.355, xb = -0.355, b = new THREE.Group(); g.add(b);
  for (const x of [xf, xb]) {
    put(b, torus(R, 0.027, 6, 20), dark, { at: [x, y, 0] });
    put(b, torus(R - 0.025, 0.01, 3, 20), steel, { at: [x, y, 0] });
    for (let k = 0; k < 4; k++) put(b, new THREE.BoxGeometry(R * 1.8, 0.007, 0.007), steel, { at: [x, y, 0], rot: [0, 0, (k * PI) / 4 + 0.2] });
    put(b, cyl(0.022, 0.022, 0.09, 8), steel, { at: [x, y, 0], rot: [PI / 2, 0, 0] });
    const m = arc(0, 0, R + 0.045, x > 0 ? 35 : 20, x > 0 ? 165 : 185, 8);
    put(b, ext(stroke(m, 0.014, 0), 0.066, 0.005, 1, [], 60), frame, { at: [x, y, 0] });
  }
  const bar = (p: P3[], r: number, n = 6, m = frame, rs = 7) => put(b, tube(p, r, n, rs), m);
  bar([[0.232, 0.66, 0], [0.15, 0.47, 0], [0.03, 0.29, 0], [-0.07, 0.225, 0]], 0.025, 7);
  bar([[-0.07, 0.215, 0], [-0.115, 0.4, 0], [-0.155, 0.555, 0]], 0.021, 2);
  bar([[0.2, 0.57, 0], [0.08, 0.42, 0], [-0.112, 0.385, 0]], 0.017, 5, frame, 6);
  for (const z of [0.036, -0.036]) { bar([[-0.07, 0.225, z * 0.6], [-0.2, 0.225, z], [xb, y, z]], 0.012, 2, frame, 5); bar([[-0.125, 0.45, z * 0.6], [xb, y, z]], 0.011, 1, frame, 5); bar([[0.24, 0.6, z * 0.7], [0.285, 0.44, z], [xf, y, z]], 0.013, 4, steel, 5); }
  put(b, cyl(0.03, 0.03, 0.12, 9), frame, { at: [0.226, 0.63, 0], rot: [0, 0, 0.32] });
  bar([[0.212, 0.68, 0], [0.198, 0.735, 0]], 0.014, 1, steel);
  bar([[0.105, 0.745, -0.225], [0.17, 0.768, -0.15], [0.2, 0.738, 0], [0.17, 0.768, 0.15], [0.105, 0.745, 0.225]], 0.013, 10, steel, 5);
  for (const s of [1, -1]) put(b, caps(0.021, 0.07, 2, 7), tan, { at: [0.1, 0.743, s * 0.215], rot: [0.55 * s + PI / 2, 0, 0.75 * s] });
  put(b, cyl(0.012, 0.012, 0.09, 6), steel, { at: [-0.163, 0.585, 0], rot: [0, 0, 0.24] });
  put(b, ext(round([[0.1, 0.02], [0.02, 0.028], [-0.075, 0.07], [-0.105, 0.045], [-0.105, -0.045], [-0.075, -0.07], [0.02, -0.028], [0.1, -0.02]], 0.02, 1), 0.052, 0.018, 1, [], 60).rotateX(-PI / 2), tan, { at: [-0.17, 0.64, 0], rot: [0, 0, 0.06] });
  put(b, ext(stroke([[xb, y], [-0.07, 0.225]], (t) => 0.07 + 0.045 * t, 3), 0.016, 0.005), mat("porcelain", "satin"), { at: [0, 0, 0.05] });
  put(b, cyl(0.009, 0.009, 0.2, 6), steel, { at: [-0.07, 0.225, 0.0], rot: [PI / 2, 0, 0] });
  for (const s of [1, -1]) { bar([[-0.07, 0.225, s * 0.07], [-0.07 + s * 0.05, 0.225 - s * 0.075, s * 0.08]], 0.009, 1, steel, 5); put(b, new THREE.BoxGeometry(0.075, 0.022, 0.05), dark, { at: [-0.07 + s * 0.05, 0.225 - s * 0.075, s * 0.115] }); }
  // basket
  const bk = new THREE.Group(); bk.position.set(0.372, 0.572, 0); bk.rotation.z = -0.07; b.add(bk);
  const weave = (rows: V2[], floor: boolean) => {   // rows = [y, size], outside up and inside down
    const q = new Build(), rings = rows.map(([y, k]) => rr(0.2 * k, 0.29 * k + 0.012 * (k - 1), 0.06 * k, 3).reverse().map(([u, v]) => q.v(u, y, v)));
    for (let r = 0; r < rings.length - 1; r++) rings[r]!.forEach((_, i) => { const n = (i + 1) % rings[r]!.length; q.quad(rings[r]![i]!, rings[r]![n]!, rings[r + 1]![n]!, rings[r + 1]![i]!); });
    if (floor) for (const [ring, up] of [[rings[0]!, false], [rings[rings.length - 1]!, true]] as const) for (let i = 1; i < ring.length - 1; i++) if (up) q.tri(ring[0]!, ring[i]!, ring[i + 1]!); else q.tri(ring[0]!, ring[i + 1]!, ring[i]!);
    return soft(q.geo(), 50);
  };
  put(bk, weave([[0, 0.76], [0.145, 0.96], [0.145, 0.89], [0.012, 0.7]], true), mat("sand"));
  put(bk, weave([[0.13, 0.9], [0.126, 0.985], [0.14, 1.03], [0.156, 1.015], [0.158, 0.93], [0.138, 0.87]], false), tan);
  put(bk, weave([[0.058, 0.83], [0.06, 0.875], [0.082, 0.905], [0.086, 0.87]], false), tan);
  bar([[0.23, 0.6, 0], [0.3, 0.562, 0], [0.4, 0.566, 0]], 0.011, 3, steel, 5);
  mergeStatic(g);
  return piece("bike-rack", g, { label: "腳踏車架", footprint: [1.2, 0.9], height: 0.8, anchors: [{ name: "use", at: [-0.15, 0, 0.75], facing: PI, pose: "stand", approach: [-0.15, 0.85] }] });
}

/* ------------------------------------------------------------------ 7. letter box */

export function buildMailbox(): Piece {
  const g = new THREE.Group(), red = mat("rose", "gloss"), dark = mat("charcoal", "satin"), white = mat("porcelain", "satin");
  put(g, lathe([[0.16, 0], [0.165, 0.022], [0.15, 0.04], [0.075, 0.058], [0.052, 0.09], [0.046, 0.3], [0.06, 0.36], [0.13, 0.4]], 18), dark);
  // body: arch-topped, on a thin darker collar
  const w = 0.44, y0 = 0.4, top = 1.045, r = w / 2, arch = (d: number): V2[] => [...arc(-r + 0.07, y0 + 0.07, 0.07 - d, 180, 270, 3), ...arc(r - 0.07, y0 + 0.07, 0.07 - d, 270, 360, 3), ...arc(0, top - r, r - d, 0, 180, 16)];
  put(g, ext(arch(0), 0.33, 0.045, 2), red);
  put(g, ext(arch(-0.01).map(([x, y]): V2 => [x, Math.max(y, y0 + 0.004)]), 0.036, 0.01), white, { at: [0, 0, -0.02] });
  // slot under a small hood
  put(g, pad(rr(0.27, 0.05, 0.02, 2), 0.012, 0.004), dark, { at: [0, 0.845, 0.163] });
  put(g, ext([[0, 0], [0.036, -0.002], [0.04, 0.012], [0, 0.05]], 0.31, 0.008).rotateY(-PI / 2), red, { at: [0, 0.87, 0.158] });
  // door with an envelope and a keyhole
  put(g, pad(rr(0.33, 0.3, 0.045, 3), 0.02, 0.01), red, { at: [0, 0.615, 0.163] });
  put(g, pad(rr(0.2, 0.135, 0.02, 2), 0.014, 0.005), white, { at: [0, 0.645, 0.18] });
  put(g, pad(stroke([[-0.082, 0.045], [0, -0.012], [0.082, 0.045]], 0.017, 1), 0.007, 0.003), red, { at: [0, 0.645, 0.192] });
  put(g, cyl(0.018, 0.018, 0.012, 10), mat("butter", "satin"), { at: [0, 0.515, 0.186], rot: [PI / 2, 0, 0] });
  mergeStatic(g);
  return piece("mailbox", g, { label: "郵筒", footprint: [0.46, 0.4], height: 1.05, anchors: [{ name: "use", at: [0, 0, 0.58], facing: PI, pose: "stand", approach: [0, 0.68] }] });
}
