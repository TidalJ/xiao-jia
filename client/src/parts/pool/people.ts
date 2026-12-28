// @ts-nocheck -- written without noUncheckedIndexedAccess; runs as is
/* The people of the pool: swimmers and the lifeguard. Vinyl toy figures, 1.41 tall, one skinned body each,
   so knees and elbows bend without seams and a whole person costs a handful of draw calls.
   Geometry is built once per look and shared; every figure only owns its bones. */
import { finish } from "./dims";
import * as THREE from "three";
import { mat, type ColorName } from "../shared/kit";
import { BODY, emptyPose, limbEuler, reach, swimPose, type Limb, type Stroke, type SwimPose } from "./swim";

export type FigurePose = Stroke | "sit" | "stand";
export interface PoolFigure {
  /** Water strokes: origin on the water surface over the hips, +Z = swimming direction. sit / stand: origin on the floor under the hips / feet. */
  root: THREE.Group;
  setStroke(s: FigurePose): void;
  /** every frame. turn = lanePath().turn while turning at the wall */ update(t: number, turn?: number): void;
  /** palms, world: [left, right] */ hands(out: [THREE.Vector3, THREE.Vector3]): void;
  /** point between the toes, world */ feet(out: THREE.Vector3): void;
  /** head on top of the pose: + left, + up. For the guard it replaces the scanning; look(NaN, 0) gives it back. */ look(yaw: number, pitch: number): void;
  /** this frame's motion, for splashes; only meaningful in the water */ readonly pose: SwimPose;
}
export type SkinTone = "light" | "tan" | "brown";
export interface SwimmerOptions { suit: ColorName; cap: ColorName; hair?: ColorName; skin?: SkinTone; kind?: "trunks" | "onepiece"; goggles?: boolean; /** 0..1, own place in the stroke */ phase?: number }

/* ---- skin: the only colours that are not in the palette ---- */
const SKIN: Record<SkinTone, THREE.MeshStandardMaterial> = {} as never;
for (const [k, c] of [["light", "#ffd9b8"], ["tan", "#e8b48c"], ["brown", "#b07a55"]] as const) {
  SKIN[k] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, vertexColors: true }); SKIN[k].name = `skin|${k}`;
}

/* ---- bones ---- */
const enum B { hips, chest, head, lids, gog, gogMid, whistle, armL, elbL, foreL, handL, armR, elbR, foreR, handR, legL, kneL, shinL, footL, legR, kneR, shinR, footR, count }
const ARM = [B.armL, B.armR], LEG = [B.legL, B.legR];
const NECK = 1.03, HEAD: V = [0, 1.206, 0.004], EYE_Y = 1.186;
type V = [number, number, number];
type W = [number, number][];
const jointAt: { parent: number; at: V }[] = [];
{
  const J = (i: number, parent: number, at: V) => (jointAt[i] = { parent, at });
  J(B.hips, -1, [0, BODY.hip, 0]); J(B.chest, B.hips, [0, BODY.waist, 0]); J(B.head, B.chest, [0, NECK, -0.005]); J(B.lids, B.head, [0, EYE_Y, 0]); J(B.gog, B.head, HEAD); J(B.gogMid, B.head, HEAD); J(B.whistle, B.chest, [0, 0.86, 0.12]);
  for (let s = 0; s < 2; s++) {
    const k = s ? -1 : 1, a = ARM[s], l = LEG[s], x = k * BODY.shoulderX, h = k * BODY.hipX;
    J(a, B.chest, [x, BODY.shoulder, 0]); J(a + 1, a, [x, BODY.shoulder - BODY.upper, 0]); J(a + 2, a, [x, BODY.shoulder - BODY.upper, 0]); J(a + 3, a + 2, [x, BODY.shoulder - BODY.upper - BODY.fore, 0]);
    J(l, B.hips, [h, BODY.hip, 0]); J(l + 1, l, [h, BODY.hip - BODY.thigh, 0]); J(l + 2, l, [h, BODY.hip - BODY.thigh, 0]); J(l + 3, l + 2, [h, BODY.ankle, 0]);
  }
}

/* ---- a small mesh writer: grids of points with bone weights, smooth normals inside each part ---- */
interface Pt { p: V; w: W; c?: V }
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const step = (a: number, b: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const bell = (v: number, c: number, w: number) => Math.exp(-(((v - c) / w) ** 2));
const on = (b: number): W => [[b, 1]];
const mixW = (a: number, b: number, k: number): W => (k <= 0 ? on(a) : k >= 1 ? on(b) : [[a, 1 - k], [b, k]]);
/** Where two parts meet, both take the surface and shading of one smooth body, so no crease shows. */
type Melt = (p: THREE.Vector3, n: THREE.Vector3) => void;
type Dist = (x: number, y: number, z: number) => number;
const slope = (f: Dist, p: THREE.Vector3, o: THREE.Vector3) => { const e = 0.002; return o.set(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize(); };
function meltInto(own: Dist, other: Dist, r: number, fill = 1): Melt {
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  return (p, n) => {
    const h = 0.5 + (0.5 * (own(p.x, p.y, p.z) - other(p.x, p.y, p.z))) / r; if (h <= 0) return;
    const k = Math.min(1, h); a.copy(n); slope(other, p, b); n.lerp(b, k).normalize(); if (n.lengthSq() < 0.5) n.copy(a);
    if (h < 1) p.addScaledVector(n, r * fill * k * (1 - k));
  };
}
class Writer {
  pos: number[] = []; nor: number[] = []; col: number[] = []; si: number[] = []; sw: number[] = []; idx = new Map<number, number[]>();
  /** rows of points; `loop` joins the last column to the first */
  grid(slot: number, rows: Pt[][], loop = true, melt?: Melt) {
    const base = this.pos.length / 3, n = rows[0].length, flat = rows.flat(), tri: number[] = [];
    const key = (q: Pt) => q.p.map((v) => Math.round(v * 2e4)).join();
    const same = (a: number, b: number) => key(flat[a]) === key(flat[b]);
    for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < (loop ? n : n - 1); i++) {
      const a = r * n + i, b = r * n + ((i + 1) % n), c = a + n, d = b + n;
      if (!same(a, b)) tri.push(a, b, d); if (!same(c, d)) tri.push(a, d, c);
    }
    const acc = new Map<string, THREE.Vector3>(), P = flat.map((q) => new THREE.Vector3(...q.p)), e = new THREE.Vector3(), f = new THREE.Vector3();
    for (let i = 0; i < tri.length; i += 3) {
      e.subVectors(P[tri[i + 1]], P[tri[i]]); f.subVectors(P[tri[i + 2]], P[tri[i]]); e.cross(f);
      for (let j = 0; j < 3; j++) { const k = key(flat[tri[i + j]]); const v = acc.get(k) ?? new THREE.Vector3(); v.add(e); acc.set(k, v); }
    }
    const mid = P.reduce((m, v) => m.add(v), new THREE.Vector3()).divideScalar(P.length);
    let out = 0; flat.forEach((q, i) => { const v = acc.get(key(q)); if (v) { out += v.dot(e.copy(P[i]).sub(mid)); } });
    const s = out < 0 ? -1 : 1, list = this.idx.get(slot) ?? []; this.idx.set(slot, list);
    for (let i = 0; i < tri.length; i += 3) list.push(base + tri[i], base + tri[i + (s < 0 ? 2 : 1)], base + tri[i + (s < 0 ? 1 : 2)]);
    flat.forEach((q) => {
      const v = (acc.get(key(q)) ?? new THREE.Vector3(0, 1, 0)).clone().normalize().multiplyScalar(s);
      const at = new THREE.Vector3(...q.p); melt?.(at, v);
      this.pos.push(at.x, at.y, at.z); this.nor.push(v.x, v.y, v.z); this.col.push(...(q.c ?? [1, 1, 1]));
      const w = [...q.w].slice(0, 4), sum = w.reduce((a, x) => a + x[1], 0);
      for (let i = 0; i < 4; i++) { this.si.push(w[i]?.[0] ?? 0); this.sw.push((w[i]?.[1] ?? 0) / sum); }
    });
  }
  /** ellipsoid, optionally turned */
  ball(slot: number, at: V, r: V, bone: number, seg = 8, rows = 5, rot?: THREE.Euler, c?: V) {
    const v = new THREE.Vector3(), g: Pt[][] = [];
    for (let j = 0; j <= rows; j++) { const a = (j / rows) * Math.PI, row: Pt[] = []; for (let i = 0; i < seg; i++) { const b = (i / seg) * Math.PI * 2; v.set(r[0] * Math.sin(a) * Math.cos(b), r[1] * Math.cos(a), r[2] * Math.sin(a) * Math.sin(b)); if (rot) v.applyEuler(rot); row.push({ p: [v.x + at[0], v.y + at[1], v.z + at[2]], w: on(bone), c }); } g.push(row); }
    this.grid(slot, g);
  }
  /** round tube through points, ends closed */
  tube(slot: number, path: V[], r: number | ((k: number) => number), weight: (k: number) => W, seg = 6, c?: V, closed = false) {
    const pts = path.map((p) => new THREE.Vector3(...p)), n = pts.length, g: Pt[][] = [], up = new THREE.Vector3(), d = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      d.subVectors(pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)]).normalize();
      if (i === 0) { up.set(0, 0, 1); if (Math.abs(d.z) > 0.8) up.set(0, 1, 0); }
      x.crossVectors(up, d).normalize(); y.crossVectors(d, x); up.copy(y);
      const k = i / (n - 1), rad = typeof r === "number" ? r : r(k);
      const ring = (q: number, off: number): Pt[] => Array.from({ length: seg }, (_, j) => { const a = (j / seg) * Math.PI * 2, u = Math.cos(a) * q, v = Math.sin(a) * q; return { p: [pts[i].x + x.x * u + y.x * v + d.x * off, pts[i].y + x.y * u + y.y * v + d.y * off, pts[i].z + x.z * u + y.z * v + d.z * off] as V, w: weight(k), c }; });
      if (!closed && i === 0) g.push(ring(0, -rad * 0.8));
      g.push(ring(rad, 0));
      if (!closed && i === n - 1) g.push(ring(0, rad * 0.8));
    }
    if (closed) g.push(g[0].map((q) => ({ ...q })));
    this.grid(slot, g);
  }
  build(slots: number[]): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), all: number[] = [];
    slots.forEach((s, m) => { const l = this.idx.get(s) ?? []; g.addGroup(all.length, l.length, m); all.push(...l); });
    const map = new Map<number, number>(), order: number[] = [], index = all.map((i) => { let k = map.get(i); if (k === undefined) { map.set(i, (k = order.length)); order.push(i); } return k; });
    const pick = (a: number[], n: number) => order.flatMap((i) => a.slice(i * n, i * n + n));
    g.setAttribute("position", new THREE.Float32BufferAttribute(pick(this.pos, 3), 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pick(this.nor, 3), 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(pick(this.col, 3), 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(pick(this.si, 4), 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(pick(this.sw, 4), 4));
    g.setIndex(index); return g;
  }
}

/* ---- shapes ---- */
/** torso rings: height, half width, half depth, middle in z, squareness (2 = ellipse) */
const TORSO = [
  [0.566, 0.030, 0.034, 0.0, 2], [0.574, 0.078, 0.066, 0.0, 2.1], [0.60, 0.118, 0.090, -0.002, 2.2], [0.64, 0.139, 0.104, -0.004, 2.3], [0.69, 0.142, 0.110, 0.002, 2.2], [0.745, 0.134, 0.111, 0.009, 2.1],
  [0.80, 0.130, 0.104, 0.007, 2.1], [0.85, 0.137, 0.100, 0.003, 2.2], [0.895, 0.144, 0.096, 0.0, 2.3], [0.935, 0.140, 0.085, -0.003, 2.2], [0.965, 0.112, 0.072, -0.006, 2.1], [0.988, 0.080, 0.062, -0.007, 2], [1.015, 0.061, 0.056, -0.006, 2], [1.055, 0.052, 0.05, -0.004, 2],
];
/** point on the torso; s runs over the ring table, a = 0 front, + to the left */
function torso(s: number, a: number, grow = 0): V {
  const n = TORSO.length, i = Math.max(0, Math.min(n - 2, Math.floor(s))), k = Math.max(0, Math.min(1, s - i));
  const q = (d: number) => { const p = TORSO[Math.max(0, i - 1)][d], b = TORSO[i][d], c = TORSO[i + 1][d], e = TORSO[Math.min(n - 1, i + 2)][d]; return b + 0.5 * k * (c - p + k * (2 * p - 5 * b + 4 * c - e + k * (3 * (b - c) + e - p))); };
  const x = Math.sin(a), z = Math.cos(a), e = q(4), r = 1 / (Math.abs(x) ** e + Math.abs(z) ** e) ** (1 / e);
  const belly = 0.012 * bell(q(0), 0.735, 0.075) * Math.max(0, z) ** 2, spine = 0.007 * bell(q(0), 0.86, 0.1) * bell(x, 0, 0.3) * (z < 0 ? 1 : 0);
  const seat = 0.016 * bell(q(0), 0.632, 0.05) * Math.max(0, -z) * (1 - 0.75 * bell(x, 0, 0.22));
  const yo = grow > 0 && s < 1 ? -grow * (1 - s) : 0;
  return [x * r * (q(1) + grow), q(0) + yo, z * r * (q(2) + grow) + q(3) + belly - seat + spine];
}
const torsoRow = (y: number) => { let i = 0; while (i < TORSO.length - 2 && TORSO[i + 1][0] < y) i++; return i + Math.max(0, Math.min(1, (y - TORSO[i][0]) / (TORSO[i + 1][0] - TORSO[i][0]))); };
const torsoW = (y: number): W => mixW(B.hips, B.chest, step(0.70, 0.86, y));

type Skin = (s: number, a: number) => V;
const bare: Skin = (s, a) => torso(s, a);
/** rough distance to a torso-like surface; the shoulders slope, so sideways distance counts less up there */
const loftDist = (f: Skin): Dist => (x, y, z) => { const q = f(torsoRow(y), Math.atan2(x, z)); return (Math.hypot(x, z) - Math.hypot(q[0], q[2])) * (y > 0.935 ? 0.7 : 1); };
const armR = (d: number, grow: number) => grow + (d < 0.075 ? lerp(0.0535, 0.0495, Math.max(0, d) / 0.075) : lerp(0.0495, 0.043, Math.min(1, (d - 0.075) / 0.1)));
const armDist = (k: number, grow: number): Dist => (x, y, z) => { const d = BODY.shoulder - y, dx = x - k * BODY.shoulderX; return d < 0 ? Math.hypot(dx, d, z) - armR(0, grow) : Math.hypot(dx, z) - armR(d, grow); };

/** the head as a surface: az 0 = nose, + to the left; el = up. Wider cheeks, flatter face, full back of the head */
function head(az: number, el: number, grow = 0): V {
  const dy = Math.sin(el), h = Math.cos(el), dx = Math.sin(az) * h, dz = Math.cos(az) * h;
  const f = 1 / (h ** 2.4 + Math.abs(dy) ** 2.4) ** (1 / 2.4), full = dy < 0 ? f : lerp(1, f, 0.45); // a fuller jaw than a ball
  let x = dx * 0.190 * full, y = dy * (dy < 0 ? 0.186 : 0.187) * full, z = dz * (dz > 0 ? 0.180 : 0.192) * full;
  x *= 1 + 0.05 * bell(dy, -0.36, 0.34) - 0.02 * Math.max(0, dy); z += 0.008 * bell(dy, -0.42, 0.3) * Math.max(0, dz) - 0.010 * Math.max(0, dz) ** 6 * bell(dy, 0.02, 0.4);
  const g = 1 + grow / 0.19; return [HEAD[0] + x * g, HEAD[1] + y * g, HEAD[2] + z * g];
}
const RAD = Math.PI / 180, TAU = Math.PI * 2;
const rim = (az: number) => (6 + 22 * Math.cos(az) + 3 * Math.cos(2 * az)) * RAD; // edge of the cap: high on the forehead, low in the neck, over the ear tips
const BLUSH: V = [1, 0.74, 0.70];
const tint = (k: number): V => [1, lerp(1, BLUSH[1], k), lerp(1, BLUSH[2], k)];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ringOf = (n: number, f: (a: number) => Pt) => Array.from({ length: n }, (_, i) => f((i / n) * TAU));
const headRing = (n: number, el: (a: number) => number, grow: number | ((a: number) => number), w: (a: number) => W = () => on(B.head)) => ringOf(n, (a) => ({ p: head(a, el(a), typeof grow === "number" ? grow : grow(a)), w: w(a) }));

const S = { skin: 0, suit: 1, cap: 2, ink: 3, white: 4, trim: 5, lens: 6, hair: 7 } as const;
interface Look { kind: "trunks" | "onepiece" | "guard"; goggles: boolean; hair: boolean }
const shapes = new Map<string, { body: THREE.BufferGeometry; bits: THREE.BufferGeometry }>();

type Shape = { body: THREE.BufferGeometry; bits: THREE.BufferGeometry };
const sculpt = (o: Look): Shape => finish(sculptSteps(o));
function* sculptSteps(o: Look): Generator<void, Shape> {
  const id = `${o.kind}|${o.goggles}|${o.hair}`; const ready = shapes.get(id); if (ready) return ready;
  const w = new Writer(), guard = o.kind === "guard", HS = 20;

  /* head: skin up to just under the cap */
  w.grid(S.skin, [-90, -74, -58, -42, -26, -10, 90].map((e) => ringOf(HS, (a) => {
    const el = Math.min(e * RAD, rim(a) + 4 * RAD), cheek = bell(Math.abs(wrap(a)), 0.66, 0.24) * bell(el, -0.38, 0.2);
    return { p: head(a, el), w: on(B.head), c: tint(cheek * 0.95) };
  })));
  yield;
  if (!guard) { // cap: a shell with a rolled edge and a raised seam over the middle
    const up = (k: number) => (a: number) => lerp(rim(a) + 5 * RAD, Math.PI / 2, k);
    w.grid(S.cap, [headRing(HS, (a) => rim(a) - 2 * RAD, -0.002), headRing(HS, (a) => rim(a) - 2.4 * RAD, 0.0095), headRing(HS, (a) => rim(a) + 1.5 * RAD, 0.0145), ...[0, 0.27, 0.53, 0.78, 1].map((k) => headRing(HS, up(k), 0.0105))]);
    const ridge: Pt[][] = [], from = rim(0) + 4 * RAD, to = Math.PI - rim(Math.PI) - 4 * RAD;
    for (let i = 0; i <= 11; i++) { const e = lerp(from, to, i / 11), back = e > Math.PI / 2, el = back ? Math.PI - e : e, az = back ? Math.PI : 0, f = i % 11 ? 1 : 0.1, c = head(az, el, 0.008), t = head(az, el, 0.009 + 0.0085 * f); ridge.push([-1, 0, 1].map((x) => ({ p: x ? [x * 0.0115 * f, c[1], c[2]] : [0, t[1], t[2]], w: on(B.head) }))); }
    w.grid(S.cap, ridge, false);
  }
  for (const k of [1, -1]) { // ears, eyes with a glint, brows
    w.ball(S.skin, head(k * 95 * RAD, -8 * RAD, 0.006), [0.017, 0.036, 0.027], B.head, 8, 4, new THREE.Euler(0.12, k * 0.35, k * -0.1), tint(0.35));
    const az = k * 21.5 * RAD, q = new THREE.Euler(0.06, az, 0), br = (d: number, e: number) => head(k * d * RAD, e * RAD, 0.001);
    w.ball(S.ink, head(az, -6 * RAD, -0.004), [0.0185, 0.0265, 0.0115], B.lids, 8, 4, q);
    w.ball(S.white, head(az - 2.2 * RAD, -2.7 * RAD, 0.0062), [0.0064, 0.0068, 0.004], B.lids, 5, 2, q);
    w.tube(o.hair || guard ? S.hair : S.ink, [br(14.5, 10), br(21.5, 12), br(29, 10.5)], (u) => 0.0062 - 0.002 * u, () => on(B.head), 4);
  }
  w.ball(S.skin, head(0, -14 * RAD, 0.004), [0.017, 0.0145, 0.014], B.head, 7, 4, undefined, tint(0.32));
  w.tube(S.ink, [-13, -6.5, 0, 6.5, 13].map((d) => head(d * RAD, (-28 + 4.4 * (d / 13) ** 2) * RAD, 0.0005)), (u) => 0.0042 * (0.65 + 1.4 * u * (1 - u)), () => on(B.head), 4);

  yield;
  if (o.goggles) {
    // over the eyes in the water, pushed up on land: the front swings up, the back of the strap stays, the sides follow half way
    const E = -5 * RAD, sw = (a: number): W => { const v = Math.abs(wrap(a)) / RAD; return v < 75 ? mixW(B.gog, B.gogMid, step(32, 75, v)) : mixW(B.gogMid, B.head, step(75, 140, v)); };
    const strap = (row: number, g: number) => headRing(18, (a) => E + (5 * (1 - Math.cos(a)) + row * (4 - 2.6 * Math.max(0, Math.cos(a)) ** 6)) * RAD, g, sw);
    w.grid(S.trim, [strap(-1, 0.010), strap(-0.35, 0.0185), strap(0.35, 0.0185), strap(1, 0.010)]);
    for (const k of [1, -1]) {
      const az = k * 21.5 * RAD, n = new THREE.Vector3(Math.sin(az), Math.sin(E) * 0.6, Math.cos(az)).normalize(), c = new THREE.Vector3(...head(az, E, 0.004)), x = new THREE.Vector3(0, 1, 0).cross(n).normalize(), y = new THREE.Vector3().crossVectors(n, x);
      const disc = (r: number, up: number): Pt[] => ringOf(11, (a) => { const u = Math.cos(a) * r * 1.16, v = Math.sin(a) * r * (1 - 0.08 * Math.cos(a) * k); return { p: [c.x + x.x * u + y.x * v + n.x * up, c.y + x.y * u + y.y * v + n.y * up, c.z + x.z * u + y.z * v + n.z * up], w: on(B.gog) }; });
      w.grid(S.trim, [disc(0.047, -0.010), disc(0.047, 0.013), disc(0.038, 0.0165)]);
      w.grid(S.lens, [disc(0.0395, 0.0135), disc(0.024, 0.0205), disc(0, 0.0225)]);
    }
    w.tube(S.trim, [head(-8 * RAD, E, 0.010), head(0, E + 1.5 * RAD, 0.015), head(8 * RAD, E, 0.010)], 0.0065, () => on(B.gog), 4);
  }

  yield;
  /* torso skin: only what the suit leaves bare */
  const bareFrom = o.kind === "trunks" ? 5 : o.kind === "onepiece" ? 6 : 9.6, rowsT: number[] = [], anyArm = (grow: number): Dist => { const l = armDist(1, grow), r = armDist(-1, grow); return (x, y, z) => (x > 0 ? l : r)(x, y, z); };
  for (let s = bareFrom; s < TORSO.length; s++) rowsT.push(s);
  w.grid(S.skin, rowsT.map((s) => ringOf(16, (a) => {
    const p = torso(s, a), pec = o.kind === "trunks" && p[2] > 0 ? 0.5 * bell(Math.abs(p[0]), 0.066, 0.018) * bell(p[1], 0.905, 0.02) : 0;
    return { p, w: torsoW(p[1]), c: tint(pec) };
  })), true, guard ? undefined : meltInto(loftDist(bare), anyArm(0), 0.045, o.kind === "onepiece" ? 0 : 1));

  yield;
  /* arms with mitten hands, legs, feet */
  for (const i of [0, 1] as const) {
    const k = i ? -1 : 1, a = ARM[i], l = LEG[i], ax = k * BODY.shoulderX, sy = BODY.shoulder, elbow = BODY.upper, wrist = elbow + BODY.fore, lx = k * BODY.hipX, knee = BODY.thigh, ank = knee + BODY.shin;
    const armW = (d: number): W => d > wrist - 0.012 ? mixW(a + 2, a + 3, step(wrist - 0.012, wrist + 0.02, d)) : d < elbow ? mixW(a, a + 1, step(elbow - 0.042, elbow, d)) : mixW(a + 1, a + 2, step(elbow, elbow + 0.042, d));
    // distance down the arm, half width across the body, half width front to back, shift inwards
    const arm: number[][] = [[-0.0535, 0, 0], [-0.043, 0.032, 0.032], [-0.021, 0.049, 0.049], [0.008, 0.0535, 0.054], [0.08, 0.049, 0.0505], [elbow - 0.024, 0.041, 0.043], [elbow, 0.040, 0.042], [elbow + 0.024, 0.0405, 0.0425], [0.30, 0.039, 0.0405], [wrist, 0.0275, 0.031],
      [wrist + 0.035, 0.0275, 0.040, 0.002], [wrist + 0.07, 0.0255, 0.041, 0.004], [wrist + 0.098, 0.0185, 0.031, 0.008], [wrist + 0.11, 0, 0, 0.010]];
    w.grid(S.skin, arm.slice(guard ? 3 : 0).map(([d, rx, rz, sx = 0]) => ringOf(9, (q) => ({ p: [ax - k * sx + Math.cos(q) * rx, sy - d, Math.sin(q) * rz], w: armW(d), c: tint(0.3 * bell(d, wrist + 0.1, 0.03) + 0.22 * bell(d, elbow, 0.03) * (Math.sin(q) < 0 ? 1 : 0)) }))), true, guard ? undefined : meltInto(armDist(k, 0), loftDist(bare), 0.045));
    w.tube(S.skin, [[ax - k * 0.004, sy - wrist - 0.018, 0.026], [ax - k * 0.012, sy - wrist - 0.050, 0.050]], (u) => 0.0145 - 0.003 * u, () => on(a + 3), 6);

    yield;
    const legW = (d: number): W => d < knee ? mixW(l, l + 1, step(knee - 0.055, knee, d)) : mixW(l + 1, l + 2, step(knee, knee + 0.055, d));
    const leg: number[][] = [[-0.058, 0.058, 0.058], [0.0, 0.082, 0.083], [0.075, 0.076, 0.080, 0.002], [0.16, 0.066, 0.069, 0.003], [knee - 0.03, 0.057, 0.0605, 0.002], [knee, 0.0555, 0.0595, 0.002], [knee + 0.03, 0.055, 0.058, -0.001], [0.37, 0.0545, 0.058, -0.006], [0.44, 0.049, 0.052, -0.007], [0.52, 0.0395, 0.042, -0.004], [ank, 0.037, 0.0395, 0.0], [ank + 0.026, 0.026, 0.028], [ank + 0.037, 0, 0]];
    const legDist: Dist = (x, y, z) => Math.hypot(x - lx, z + 0.002, Math.max(0, BODY.ankle - y)) - lerp(0.038, 0.05, Math.max(0, Math.min(1, (y - 0.09) / 0.1)));
    const footDist: Dist = (x, y, z) => { const u = (x - lx) / 0.044, v = (y - 0.030) / 0.036, t = (z - 0.036) / 0.086, a0 = Math.hypot(u, v, t), a1 = Math.hypot(u / 0.044, v / 0.036, t / 0.086) || 1; return (a0 * (a0 - 1)) / a1; };
    w.grid(S.skin, leg.slice(o.kind === "onepiece" ? 0 : 2).map(([d, rx, rz, sz = 0]) => ringOf(10, (q) => ({ p: [lx + Math.cos(q) * rx, BODY.hip - d, Math.sin(q) * rz + sz], w: legW(d), c: tint(0.28 * bell(d, knee, 0.035) * Math.max(0, Math.sin(q))) }))), true, meltInto(legDist, footDist, 0.022));
    yield;
    // foot: heel to toe, flat sole
    const foot: number[][] = [[-0.046, 0, 0, 0.03], [-0.036, 0.026, 0.024, 0.03], [-0.008, 0.038, 0.036, 0.036], [0.03, 0.0395, 0.035, 0.035], [0.07, 0.0445, 0.027, 0.0275], [0.105, 0.042, 0.021, 0.0225], [0.124, 0.028, 0.0145, 0.0205], [0.131, 0, 0, 0.019]];
    w.grid(S.skin, foot.map(([z, rx, ry, y]) => ringOf(8, (q) => { const u = Math.cos(q), v = Math.sin(q); return { p: [lx + k * 0.05 * Math.max(0, z) + u * rx, Math.max(0.002, y + v * ry), z - 0.004 * u * k * (z > 0.05 ? 3 : 0)], w: on(l + 3), c: tint(0.3 * step(0.07, 0.12, z)) }; })), true, meltInto(footDist, legDist, 0.022));
  }

  yield; if (o.kind === "onepiece") swimsuit(w); else shorts(w, guard);
  if (guard) { yield; dressGuard(w); }
  yield;
  const r = { body: w.build([S.skin, S.suit, S.cap]), bits: w.build([S.ink, S.white, S.trim, S.lens, S.hair]) };
  shapes.set(id, r); return r;
}

/** one-piece: scooped neck, low back; the lower edge runs around both legs, so the leg lines are real edges */
function swimsuit(w: Writer) {
  const G = 0.0075, N = 24, yw = 0.735, R = 0.0885, sw = torsoRow(yw);
  const top = (a: number) => { const v = Math.abs(wrap(a)), b = Math.max(0, -Math.cos(a)); return torsoRow(0.866 + 0.014 * Math.max(0, Math.cos(a)) - 0.060 * b * b + 0.050 * bell(v, 0.785, 0.33) + 0.050 * bell(v, 2.356, 0.36)); };
  const upper = (k: number, g: number) => ringOf(N, (a) => { const p = torso(lerp(sw, top(a), k), a, g); return { p, w: torsoW(p[1]) }; });
  /** k = 0 on the leg opening (a circle round the hip joint), 1 at the waist ring */
  const lower = (k: number, r: number) => ringOf(N, (a) => {
    const v = Math.abs(wrap(a)), side = Math.sign(Math.round(wrap(a) * 100)) || 1, mid = v < 0.01 || v > Math.PI - 0.01, psi = 2 * v - Math.PI / 2, up = Math.sin(psi) * r;
    const c: V = [mid ? 0 : side * (BODY.hipX + 0.62 * up), BODY.hip + 0.785 * up, Math.cos(psi) * r], q = torso(sw, a, G), p: V = [lerp(c[0], q[0], k), lerp(c[1], q[1], k), lerp(c[2], q[2], k)];
    const on2 = torso(torsoRow(p[1]), Math.atan2(p[0], p[2]), G), have = Math.hypot(p[0], p[2]) || 1e-5, f = lerp(1, Math.max(1, Math.hypot(on2[0], on2[2]) / have), step(0, 0.5, k));
    return { p: [p[0] * f, p[1], p[2] * f], w: torsoW(p[1]) };
  });
  w.grid(S.suit, [lower(0, R - 0.010), lower(0, R + 0.001), lower(0.1, R + 0.001), lower(0.3, R), lower(0.55, R), lower(0.8, R), ...[0, 0.25, 0.5, 0.75].map((k) => upper(k, G)), upper(1, G + 0.001), upper(1.012, -0.003)]);
  for (const i of [0, 1] as const) {
    const k = i ? -1 : 1;
    // flat strap lying on the shoulder
    const lay = ([[0.785, 0.890], [0.80, 0.925], [0.90, 0.953], [1.18, 0.972], [1.6, 0.979], [2.02, 0.972], [2.27, 0.953], [2.35, 0.92], [2.356, 0.87]] as const).map(([a, y]) => { const s = torsoRow(y), c = new THREE.Vector3(...torso(s, k * a, 0.003)), t = new THREE.Vector3(...torso(s, k * a, 0.011)); return { c, n: t.sub(c) }; });
    w.grid(S.suit, lay.map(({ c, n }, j) => {
      const d = new THREE.Vector3().subVectors(lay[Math.min(lay.length - 1, j + 1)].c, lay[Math.max(0, j - 1)].c), x = new THREE.Vector3().crossVectors(d, n).normalize().multiplyScalar(0.0135);
      return [[-1, 0], [-0.7, 0.9], [0.7, 0.9], [1, 0]].map(([e, h]) => ({ p: [c.x + x.x * e + n.x * h, c.y + x.y * e + n.y * h, c.z + x.z * e + n.z * h] as V, w: on(B.chest) }));
    }), false);
  }
}

/** loose shorts: hips, soft waistband, two legs that turn with the thighs */
function shorts(w: Writer, guard: boolean) {
  const g = 0.0105, y1 = guard ? 0.735 : 0.722, s1 = torsoRow(y1);
  const hip: Skin = (s, a) => { const p = torso(s, a, g); p[2] *= lerp(0.80, 1, step(0.59, 0.69, p[1])); return p; };
  const row = (s: number, more = 0) => ringOf(16, (a) => { const p = more ? torso(s, a, g + more) : hip(s, a); return { p: [p[0], p[1] - 0.010 * Math.max(0, Math.cos(a)) * step(0.60, 0.70, p[1]), p[2]], w: torsoW(p[1]) }; });
  const legs: Dist = (x, y, z) => { const d = BODY.hip - y, dx = Math.abs(x) - BODY.hipX - 0.004; return (d < 0 ? Math.hypot(dx, d, z * 0.95) : Math.hypot(dx, z * 0.95)) - 0.093; };
  w.grid(S.suit, guard ? [row(1.2), row(2), row(3), row(4), row(5)] : [row(1.2), row(2), row(3), row(4), row(s1 - 0.36), row(s1 - 0.26, 0.0055), row(s1 - 0.02, 0.0065), row(s1 + 0.05, -0.012)], true, meltInto(loftDist(hip), legs, 0.03));
  for (const i of [0, 1] as const) {
    const k = i ? -1 : 1, lx = k * (BODY.hipX + 0.004);
    w.grid(S.suit, [[-0.066, 0.066, 0.068], [-0.03, 0.088, 0.092], [0.03, 0.0935, 0.099], [0.140, 0.097, 0.102], [0.147, 0.092, 0.097], [0.138, 0.076, 0.080]].map(([d, rx, rz]) => ringOf(11, (q) => ({ p: [lx + Math.cos(q) * rx, BODY.hip - d, Math.sin(q) * rz], w: on(LEG[i]) }))), true, meltInto(legs, loftDist(hip), 0.03));
    if (!guard) { const at = (x: number, y: number): V => [k * x, y, torso(torsoRow(y + 0.01), 0, 0.017)[2]]; w.tube(S.white, [at(0.004, 0.701), at(0.013, 0.682), at(0.018, 0.660)], 0.0048, () => on(B.hips), 4); }
  }
}

/** tee (slot cap), hair, visor (trim), whistle on a cord */
function dressGuard(w: Writer) {
  // short hair under the hat, a little longer at the neck, a swept fringe
  const line = (a: number) => (8 + 21 * Math.cos(a) + 5 * Math.cos(2 * a) + 5 * Math.sin(a * 2 + 0.5) * Math.max(0, Math.cos(a))) * RAD, lock = (a: number) => 0.0175 + 0.004 * Math.cos(6 * a + 0.8);
  w.grid(S.hair, [headRing(24, (a) => line(a) - 3 * RAD, -0.002), headRing(24, (a) => line(a) - 4 * RAD, 0.011), headRing(24, (a) => line(a) + 1 * RAD, lock), headRing(24, (a) => Math.max(line(a) + 6 * RAD, 26 * RAD), 0.014)]);
  // tee: loose, over the waistband
  const tee: Skin = (s, a) => { const y = torso(s, a)[1]; return torso(s, a, lerp(0.024, 0.0105, step(0.74, 0.90, y))); };
  const ring = (y: number, more = 0) => ringOf(16, (a) => { const s = torsoRow(y), p = more ? torso(s, a, 0.024 + more) : tee(s, a); return { p, w: torsoW(p[1]) }; });
  const sleeve = (k: number): Dist => armDist(k, 0.0125), both: Dist = (x, y, z) => sleeve(x > 0 ? 1 : -1)(x, y, z);
  w.grid(S.cap, [ring(0.706, -0.014), ring(0.698, -0.002), ring(0.715), ring(0.78), ring(0.85), ring(0.90), ring(0.935), ring(0.962), ring(0.982), ring(0.996), ring(0.996, -0.026)], true, meltInto(loftDist(tee), both, 0.045));
  for (const i of [0, 1] as const) {
    const k = i ? -1 : 1, x = k * BODY.shoulderX;
    w.grid(S.cap, [[-0.066, 0], [-0.052, 0.041], [-0.025, 0.061], [0.01, 0.066], [0.125, 0.066], [0.134, 0.062], [0.126, 0.05]].map(([d, r]) => ringOf(10, (q) => ({ p: [x + Math.cos(q) * r, BODY.shoulder - d, Math.sin(q) * r], w: on(ARM[i]) }))), true, meltInto(sleeve(k), loftDist(tee), 0.045));
  }
  // bucket hat, tilted back a little: soft crown, ribbon, sloping brim
  const tilt = -0.3, hat = (y: number, r: number, brim = 0) => ringOf(20, (a) => { const c = Math.cos(a), out = r + brim * (1 - 0.32 * Math.max(0, c)), Y = y - brim * (0.62 - 0.30 * Math.max(0, c)), z = c * out; return { p: [HEAD[0] + Math.sin(a) * out, HEAD[1] - 0.006 + Y * Math.cos(tilt) - z * Math.sin(tilt), HEAD[2] + Y * Math.sin(tilt) + z * Math.cos(tilt)], w: on(B.head) }; });
  w.grid(S.trim, [hat(0.078, 0.196), hat(0.074, 0.203, 0.062), hat(0.079, 0.206, 0.066), hat(0.084, 0.205, 0.060), hat(0.088, 0.206), hat(0.150, 0.197), hat(0.190, 0.176), hat(0.211, 0.132), hat(0.218, 0.06), hat(0.219, 0)]);
  w.grid(S.white, [hat(0.089, 0.200), hat(0.092, 0.2115), hat(0.124, 0.2065), hat(0.127, 0.195)]);
  // whistle on a cord: the lowest part of the cord follows the whistle's own bone
  const cord: V[] = [], n = 14;
  for (let i = 0; i < n; i++) { const u = (i / n) * TAU, f = (1 + Math.cos(u)) / 2, y = lerp(0.996, 0.862, f ** 1.5), s = torso(torsoRow(y), Math.atan2(Math.sin(u) * lerp(1, 0.25, f), Math.cos(u)), 0.016); cord.push([s[0], y, s[2] + 0.004 * f]); }
  w.tube(S.lens, cord, 0.0045, (k) => { const u = k * ((n - 1) / n) * TAU; return mixW(B.chest, B.whistle, Math.max(0, Math.cos(u)) ** 2); }, 4, undefined, true);
  const z = cord[0][2] + 0.012;
  w.ball(S.lens, [-0.006, 0.848, z], [0.017, 0.017, 0.012], B.whistle, 8, 4); w.tube(S.lens, [[0, 0.858, z], [0.03, 0.860, z]], 0.0075, () => on(B.whistle), 5);
}

/* ---- the living figure ---- */
interface Rig { root: THREE.Group; bones: THREE.Bone[]; rest: THREE.Vector3[] }
function makeRig(look: Look, body: THREE.Material[], bits: THREE.Material[], name: string): Rig {
  const shape = sculpt(look), root = new THREE.Group(), bones: THREE.Bone[] = [], rest: THREE.Vector3[] = [];
  root.name = name; // "mv-": never merged into the building
  for (let i = 0; i < B.count; i++) {
    const { parent, at } = jointAt[i], b = new THREE.Bone(), p = parent < 0 ? [0, 0, 0] : jointAt[parent].at;
    b.position.set(at[0] - p[0], at[1] - p[1], at[2] - p[2]); b.name = `b${i}`;
    if (i >= B.armL && ((i - B.armL) % 4 === 0)) b.rotation.order = "XZY";
    (parent < 0 ? root : bones[parent]).add(b); bones.push(b); rest.push(b.position.clone());
  }
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  for (const [g, m, cast] of [[shape.body, body, true], [shape.bits, bits, false]] as const) {
    const mesh = new THREE.SkinnedMesh(g, m as THREE.Material[]); mesh.castShadow = cast; mesh.receiveShadow = true; mesh.name = "mv-figure";
    mesh.bind(skeleton, new THREE.Matrix4()); mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.5); // roomy, so no pose is ever culled
    root.add(mesh);
  }
  return { root, bones, rest };
}

const limb = (swing: number, spread: number, twist: number, bend: number, end = 0): Limb => ({ swing, spread, twist, bend, end });
interface Extra { root: Rig; land(t: number, how: "sit" | "stand", p: LandPose): void; phase: number; gogUp?: boolean }
interface LandPose { y: number; pitch: number; roll: number; hipRoll: number; arch: number; yaw: number; pitchHead: number; tilt: number; arms: [Limb, Limb]; legs: [Limb, Limb]; whistle: number }
const HIP_ON_SEAT = 0.4 + 0.084;

function figure(x: Extra): PoolFigure {
  const { bones, rest, root } = x.root, pose = emptyPose();
  const land: LandPose = { y: 0, pitch: 0, roll: 0, hipRoll: 0, arch: 0, yaw: 0, pitchHead: 0, tilt: 0, arms: [limb(0, 0, 0, 0), limb(0, 0, 0, 0)], legs: [limb(0, 0, 0, 0), limb(0, 0, 0, 0)], whistle: 0 };
  let stroke: FigurePose = "stand", ly = NaN, lp = 0, now = 0, changed = -1e9, from: { q: THREE.Quaternion; p: THREE.Vector3 }[] | null = null;
  const E = new THREE.Euler(), wet = (s: FigurePose) => s !== "sit" && s !== "stand";
  const setLimb = (at: number, l: Limb, side: 0 | 1, arm: boolean) => {
    const b = bones[at]; E.set(...limbEuler(l, side)); b.rotation.copy(E);
    const k = arm ? -1 : 1; bones[at + 1].rotation.set((k * l.bend) / 2, 0, 0); bones[at + 2].rotation.set(k * l.bend, 0, 0);
    if (arm) {
      bones[at + 3].rotation.set(0, 0, (side ? 1 : -1) * l.end);
      // the collarbone: raised arms lift the shoulder and bring it in
      const up = Math.max(0, -Math.cos(l.swing) * Math.cos(l.spread)), r = rest[at]; b.position.set(r.x * (1 - 0.14 * up), r.y + 0.032 * up + 0.01 * Math.max(0, Math.sin(l.spread)), r.z + 0.014 * Math.sin(l.swing));
    } else bones[at + 3].rotation.set(l.end, 0, 0);
  };
  const f: PoolFigure = {
    root, pose,
    setStroke(s) {
      if (s === stroke) return;
      from = wet(s) === wet(stroke) ? bones.map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() })) : null; // melts from one stroke into the next
      changed = now; stroke = s;
    },
    update(t, turn = 0) {
      now = t; if (t < changed) changed = -1e9;
      const hips = bones[B.hips], chest = bones[B.chest], hd = bones[B.head];
      const addY = Number.isNaN(ly) ? 0 : ly, addP = Number.isNaN(ly) ? 0 : lp;
      if (stroke === "sit" || stroke === "stand") {
        x.land(t, stroke, land); const L = land;
        hips.position.set(0, L.y, 0); hips.rotation.set(L.pitch, L.hipRoll, L.tilt, "XYZ"); chest.rotation.set(-L.arch, L.roll - L.hipRoll, -L.tilt * 1.4, "XYZ");
        hd.rotation.set(-(Number.isNaN(ly) ? L.pitchHead : addP), Number.isNaN(ly) ? L.yaw : addY, L.tilt * 0.6, "YXZ");
        for (const i of [0, 1] as const) { setLimb(ARM[i], L.arms[i], i, true); setLimb(LEG[i], L.legs[i], i, false); }
        bones[B.whistle].position.copy(rest[B.whistle]); bones[B.whistle].rotation.y = 0; if (L.whistle > 0) blow(L.whistle);
      } else {
        swimPose(stroke, t, x.phase, turn, pose);
        hips.position.set(0, pose.lift, 0); hips.rotation.set(pose.pitch, pose.hipRoll, 0, "XYZ"); chest.rotation.set(-pose.arch, pose.roll - pose.hipRoll, 0, "XYZ");
        hd.rotation.set(-pose.headPitch - addP, pose.headYaw + addY, 0, "YXZ");
        for (const i of [0, 1] as const) { setLimb(ARM[i], pose.arms[i], i, true); setLimb(LEG[i], pose.legs[i], i, false); }
      }
      // blink, and goggles over the eyes only when the face is in the water
      const b = (t * 0.27 + x.phase * 3.1) % 1, shut = b < 0.035 ? Math.sin((b / 0.035) * Math.PI) : 0; bones[B.lids].scale.y = 1 - 0.92 * shut;
      const g = bones[B.gog], up = stroke === "free" || stroke === "breast" ? 0 : 1; const m = bones[B.gogMid]; g.rotation.x = -0.80 * up; m.rotation.x = -0.36 * up; g.scale.setScalar(1 + 0.045 * up);
      const k = (t - changed) / 0.6;
      if (from && k >= 0 && k < 1) { const e = k * k * (3 - 2 * k); bones.forEach((q, i) => { q.quaternion.slerpQuaternions(from![i].q, q.quaternion.clone(), e); q.position.lerpVectors(from![i].p, q.position.clone(), e); }); } else if (k >= 1) from = null;
    },
    hands(out) { root.updateWorldMatrix(true, true); for (const i of [0, 1] as const) out[i].set(0, -0.055, 0).applyMatrix4(bones[ARM[i] + 3].matrixWorld); },
    feet(out) { root.updateWorldMatrix(true, true); const a = V1.set(0, -0.04, 0.08).applyMatrix4(bones[B.footL].matrixWorld), b = V2.set(0, -0.04, 0.08).applyMatrix4(bones[B.footR].matrixWorld); out.addVectors(a, b).multiplyScalar(0.5); },
    look(yaw, pitch) { ly = yaw; lp = pitch; },
  };
  /** the whistle travels from the chest to the lips */
  function blow(k: number) { const w = bones[B.whistle], r = rest[B.whistle]; w.position.set(0.006 * k, lerp(r.y, 1.118 - BODY.waist, k), lerp(r.z, 0.206, k)); w.rotation.y = (k * Math.PI) / 2; }
  f.update(0); return f;
}
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3();

const sin = Math.sin;
/** standing and sitting, for everyone; the guard adds its own work on top */
function restPose(t: number, how: "sit" | "stand", p: LandPose, ph: number) {
  const br = sin(t * 1.7 + ph * 6), sway = sin(t * 0.55 + ph * 9);
  p.whistle = 0; p.arch = 0.02 + 0.012 * br; p.hipRoll = 0; p.yaw = 0.32 * sin(t * 0.37 + ph * 11) * (0.6 + 0.4 * sin(t * 0.13)); p.pitchHead = 0.02 + 0.03 * sin(t * 0.5 + ph * 5);
  if (how === "stand") {
    p.y = BODY.hip - 0.004; p.pitch = 0; p.tilt = 0.025 * sway; p.roll = 0.04 * sway;
    for (const i of [0, 1] as const) { const s = i ? -1 : 1; Object.assign(p.legs[i], limb(0.02, 0.055 - s * p.tilt, 0.16, 0.03, 0.01)); Object.assign(p.arms[i], limb(0.07 + 0.03 * sway * s, 0.17 + 0.012 * br, -0.35, 0.34, 0.1)); }
  } else {
    p.y = HIP_ON_SEAT + 0.001; p.pitch = -0.03; p.tilt = 0; p.roll = 0.03 * sway;
    for (const i of [0, 1] as const) { const s = i ? -1 : 1, k = 0.05 * sin(t * 1.1 + i * 2.2 + ph * 4); Object.assign(p.legs[i], limb(1.43, 0.16, 0.1, 1.42 - k, 0.3)); reach([-0.035 + 0.004 * s, -0.224 + 0.003 * br, 0.16], [1, 0.1, -0.9], true, p.arms[i]); p.arms[i].end = 0.05; }
  }
}

/** Makes the bodies ahead of time, a piece at a time: afterwards buildSwimmer() and buildGuardFigure() only add bones. */
export function* bodySteps(): Generator<void, void> {
  for (const o of [{ kind: "guard", goggles: false, hair: true }, { kind: "trunks", goggles: true, hair: true }, { kind: "onepiece", goggles: true, hair: true }] as const) { yield* sculptSteps(o); yield; }
}

/** A swimmer. Trunks or one-piece, cap in any palette colour. Starts in "stand". */
export function buildSwimmer(o: SwimmerOptions): PoolFigure {
  const kind = o.kind ?? "trunks", goggles = o.goggles ?? true, hair = mat(o.hair ?? "walnut", "satin"), suit = mat(o.suit, "satin"), phase = o.phase ?? 0;
  const rig = makeRig({ kind, goggles, hair: true }, [SKIN[o.skin ?? "light"], suit, mat(o.cap, "satin")], [mat("ink", "gloss"), mat("porcelain", "satin"), mat("charcoal", "satin"), mat("denim", "gloss"), hair], "mv-swimmer");
  return figure({ root: rig, phase, land: (t, how, p) => restPose(t, how, p, phase) });
}

const ease = (a: number, b: number, v: number) => step(a, b, v);
/** What the lifeguard answers to: turns the head there (radians from straight ahead) and lifts the arm. The caller eases the numbers. */
export interface GuardCue { /** 0 = watches the water */ heed: number; yaw: number; pitch: number; wave: number }
/** The lifeguard. "sit" for the tall chair (hips 0.40 above the feet), "stand" for the deck. Looks slowly over the water; every half minute a wave, once a minute the whistle. */
export function buildGuardFigure(cue: GuardCue = { heed: 0, yaw: 0, pitch: 0, wave: 0 }): PoolFigure {
  const rig = makeRig({ kind: "guard", goggles: false, hair: true }, [SKIN.tan, mat("terracotta"), mat("porcelain")], [mat("ink", "gloss"), mat("porcelain", "satin"), mat("terracotta", "satin"), mat("butter", "satin"), mat("walnut", "satin")], "mv-guard");
  const f = figure({
    root: rig, phase: 0.37,
    land(t, how, p) {
      restPose(t, how, p, 0.37);
      // left, rest, right, rest: like someone counting heads
      const c = (t / 11) % 1, sweep = -1 + 2 * (ease(0.06, 0.40, c) - ease(0.56, 0.90, c)), look = 0.72 * sweep;
      p.yaw = look + 0.05 * sin(t * 1.3); p.pitchHead = -0.2 + 0.05 * Math.cos(look * 2); p.roll = 0.14 * sweep; p.hipRoll = 0.02 * sweep;
      const m = t % 60, wave = Math.max(cue.wave, ease(24, 24.5, m) * (1 - ease(26.7, 27.3, m))), blow = ease(50, 50.6, m) * (1 - ease(51.9, 52.6, m));
      const to = (i: 0 | 1, q: Limb, k: number) => { const a = p.arms[i]; a.swing = lerp(a.swing, q.swing, k); a.spread = lerp(a.spread, q.spread, k); a.twist = lerp(a.twist, q.twist, k); a.bend = lerp(a.bend, q.bend, k); a.end = lerp(a.end, q.end, k); };
      if (wave > 0) { to(0, reach([0.21 + 0.07 * sin(t * 8.5), 0.27, 0.09], [0.75, -1, -0.1], true), wave); p.yaw = lerp(p.yaw, 0.25, wave); p.pitchHead += 0.12 * wave; }
      if (blow > 0) { to(1, reach([-0.083, 0.112, 0.222], [0.75, -1, 0.05], true), blow); p.yaw *= 1 - blow; p.roll *= 1 - blow; p.pitchHead *= 1 - blow; p.whistle = blow; p.arch += 0.06 * blow * ease(50.6, 50.9, m); }
      p.yaw = lerp(p.yaw, cue.yaw, cue.heed); p.pitchHead = lerp(p.pitchHead, cue.pitch, cue.heed);
    },
  });
  f.setStroke("sit"); return f;
}
