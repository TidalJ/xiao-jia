/* The yoga corner of the gym: mats, the instructor's round mat, gym balls, the basket with rolled mats, props, the speaker. */
import * as THREE from "three";
import { cyl, mat, mergeStatic, piece, put, torus, type ColorName, type Piece } from "../shared/kit";

/* ---- small modelling helpers (geometry with its own smooth normals, so that few triangles look round) ---- */
type V = [number, number, number];
const TAU = Math.PI * 2;
const cache = new Map<string, THREE.BufferGeometry>();
const keep = (k: string, make: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, (g = make())); return g; };
/** Collects quads and triangles; each face is turned so that it looks the way its normals point. */
class Skin {
  private p: number[] = []; private n: number[] = [];
  tri(a: V, b: V, c: V, na: V, nb: V = na, nc: V = na) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as V, w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as V;
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]] as V;
    if (Math.hypot(...f) < 1e-12) return;
    const ok = f[0] * (na[0] + nb[0] + nc[0]) + f[1] * (na[1] + nb[1] + nc[1]) + f[2] * (na[2] + nb[2] + nc[2]) >= 0;
    this.p.push(...a, ...(ok ? b : c), ...(ok ? c : b)); this.n.push(...na, ...(ok ? nb : nc), ...(ok ? nc : nb));
  }
  quad(a: V, b: V, c: V, d: V, na: V, nb: V = na, nc: V = na, nd: V = na) { this.tri(a, b, c, na, nb, nc); this.tri(a, c, d, na, nc, nd); }
  /** band between two lines of points */
  band(a: V[], b: V[], na: V[], nb: V[] = na, closed = false) {
    const m = a.length;
    for (let i = 0; i < (closed ? m : m - 1); i++) { const j = (i + 1) % m; this.quad(a[i]!, a[j]!, b[j]!, b[i]!, na[i]!, na[j]!, nb[j]!, nb[i]!); }
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((this.p.length / 3) * 2), 2)); g.normalizeNormals();
    return g;
  }
}
const UP: V = [0, 1, 0];
/** outline of a rounded rectangle in the floor plane, counter-clockwise from above, with the outward direction of each point */
function outline(x0: number, x1: number, z0: number, z1: number, r: number, seg = 5): { p: [number, number]; o: [number, number] }[] {
  const out: { p: [number, number]; o: [number, number] }[] = [];
  ([[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]] as const).forEach(([cx, cz, q]) => {
    for (let i = 0; i <= seg; i++) { const a = ((q + i / seg) * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); out.push({ p: [cx + r * c, cz + r * s], o: [c, s] }); }
  });
  return out;
}
/** flat ring lying on a surface, between two outlines with the same number of points */
const flatRing = (a: [number, number][], b: [number, number][], y: number) => { const s = new Skin(), n = a.map(() => UP); s.band(a.map(([x, z]) => [x, y, z]), b.map(([x, z]) => [x, y, z]), n, n, true); return s.done(); };
/** Turned part from bands of [radius, y, normal out, normal up]: every band is smooth in itself, creases lie between bands. */
function turned(bands: [number, number, number, number][][], seg: number) {
  const s = new Skin();
  for (const b of bands) for (let i = 0; i < b.length - 1; i++) {
    const row = (q: [number, number, number, number]) => ({ p: Array.from({ length: seg }, (_, k): V => { const a = (k / seg) * TAU; return [Math.sin(a) * q[0], q[1], Math.cos(a) * q[0]]; }), n: Array.from({ length: seg }, (_, k): V => { const a = (k / seg) * TAU; return [Math.sin(a) * q[2], q[3], Math.cos(a) * q[2]]; }) });
    const A = row(b[i]!), B = row(b[i + 1]!); s.band(A.p, B.p, A.n, B.n, true);
  }
  return s.done();
}
/** arc of a profile circle: centre (r, y), radius, from angle a to b (0 = outwards, 90 = up), as one smooth band */
const bead = (r: number, y: number, q: number, a: number, b: number, n: number): [number, number, number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => { const t = ((a + ((b - a) * i) / n) * Math.PI) / 180; return [r + Math.cos(t) * q, y + Math.sin(t) * q, Math.cos(t), Math.sin(t)]; });
/** profile (flat shape in x, y) pushed along Z, centred, with a round bevel */
function extruded(key: string, shape: () => THREE.Shape, depth: number, bevel: number, bevelSeg = 2, curve = 5) {
  return keep(`ex${key}|${depth}|${bevel}|${bevelSeg}|${curve}`, () => new THREE.ExtrudeGeometry(shape(), { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: bevelSeg, curveSegments: curve }).translate(0, 0, -(depth - 2 * bevel) / 2));
}
function rrect(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false); s.absarc(x - r, -y + r, r, Math.PI * 1.5, TAU, false);
  return s;
}

/* ---- 1. yoga mat ---- */
/** the second colour of a mat: its back and its border line */
const PAIR: Partial<Record<ColorName, ColorName>> = { sage: "pine", lilac: "blush", rose: "blush", sky: "denim", butter: "apricot", blush: "rose", apricot: "butter", denim: "sky" };
export const MAT = { w: 0.7, l: 1.66, top: 0.022 } as const;

function matGeo(curl: boolean) {
  const top = MAT.top, mid = 0.0105, w = MAT.w / 2, front = MAT.l / 2, R = 0.05, zc = -MAT.l / 2 + 0.0434, back = curl ? zc : -MAT.l / 2;
  const face = new Skin(), under = new Skin(), all = outline(-w, w, back, front, 0.055, 5);
  // flat part: round corners in front, and behind when nothing curls
  const line = curl ? [{ p: [w, back] as [number, number], o: [1, 0] as [number, number] }, ...all.slice(0, 12), { p: [-w, back] as [number, number], o: [-1, 0] as [number, number] }] : all;
  const at = (y: number) => line.map(({ p }): V => [p[0], y, p[1]]), out = (u: number) => line.map(({ o }): V => [o[0], u, o[1]]);
  const T = at(top); for (let i = 1; i < T.length - 1; i++) face.tri(T[0]!, T[i]!, T[i + 1]!, UP);
  face.band(T, at(mid), out(0.9), out(0), !curl); under.band(at(mid), at(0), out(0), out(-0.3), !curl);
  if (curl) {
    // the end still wants to roll up: a spiral that gets thinner towards its tip
    const n = 21, turns = 1.34, pitch = 0.0265;
    const ring = Array.from({ length: n + 1 }, (_, i) => {
      const f = (i / n) * turns, a = f * TAU, ro = R - pitch * f, th = top - 0.0095 * Math.min(1, f * 1.6), d: V = [0, -Math.cos(a), -Math.sin(a)];
      const q = (r: number, x: number): V => [x, R + d[1] * r, zc + d[2] * r];
      return { d, q, ro, ri: ro - th, rm: ro - th * (mid / top) };
    });
    for (let i = 0; i < n; i++) {
      const a = ring[i]!, b = ring[i + 1]!, inA: V = [0, -a.d[1], -a.d[2]], inB: V = [0, -b.d[1], -b.d[2]];
      face.quad(a.q(a.ri, w), b.q(b.ri, w), b.q(b.ri, -w), a.q(a.ri, -w), inA, inB, inB, inA);
      under.quad(a.q(a.ro, w), b.q(b.ro, w), b.q(b.ro, -w), a.q(a.ro, -w), a.d, b.d, b.d, a.d);
      for (const s of [1, -1]) {
        const side: V = [s, 0, 0];
        face.quad(a.q(a.ri, s * w), b.q(b.ri, s * w), b.q(b.rm, s * w), a.q(a.rm, s * w), side);
        under.quad(a.q(a.rm, s * w), b.q(b.rm, s * w), b.q(b.ro, s * w), a.q(a.ro, s * w), side);
      }
    }
    const e = ring[n]!, tip: V = [0, e.d[2], -e.d[1]];
    face.quad(e.q(e.ri, w), e.q(e.ri, -w), e.q(e.ro, -w), e.q(e.ro, w), tip);
  }
  // border line, a hair above the surface
  const zb = curl ? zc + 0.075 : back + 0.045, inset = (d: number, r: number) => outline(-w + d, w - d, zb + (d - 0.045), front - d, r, 4).map((q) => q.p);
  return { face: face.done(), under: under.done(), line: flatRing(inset(0.045, 0.034), inset(0.057, 0.022), top + 0.0008) };
}
/** Yoga mat, long side along Z. Two layers: the back colour shows on the curl, on the edge and in the border line. */
export function buildYogaMat(color: ColorName = "sage", curl = true): Piece {
  const g = new THREE.Group(), geo = (k: "face" | "under" | "line") => keep(`mat${curl}${k}`, () => matGeo(curl)[k]);
  const a = mat(color, "matte"), b = mat(PAIR[color] ?? "cream", "matte");
  put(g, geo("face"), a, { shadow: curl }); put(g, geo("under"), b, { shadow: curl }); put(g, geo("line"), b, { shadow: false });
  return piece("yoga-mat", mergeStatic(g), {
    label: "瑜伽區", footprint: [0, 0], height: curl ? 0.1 : MAT.top,
    anchors: [{ name: "use", at: [0, MAT.top, 0.1], facing: 0, pose: "sit", approach: [0.62, 0.1] }],
  });
}

/* ---- 2. the instructor's round mat ---- */
export function buildInstructorMat(): Piece {
  const g = new THREE.Group(), R = 0.75, top = 0.024, N = 48;
  const circle = (r: number, n = N) => Array.from({ length: n }, (_, i): [number, number] => [Math.sin((i / n) * TAU) * r, Math.cos((i / n) * TAU) * r]);
  put(g, keep("round", () => turned([[[0, top, 0, 1], [R - 0.012, top, 0, 1], [R, top - 0.008, 1, 0.5], [R, 0, 1, -0.2]]], N)), mat("lilac"), { shadow: false });
  put(g, keep("round-line", () => flatRing(circle(R - 0.055), circle(R - 0.069), top + 0.0008)), mat("cream"), { shadow: false });
  // open lotus: two rows of eight petals
  const petals = (n: number, r0: number, r1: number, w: number, off: number, y: number) => keep(`petal${[n, r0, r1, w, off]}`, () => {
    const s = new Skin(), k = 7;
    for (let i = 0; i < n; i++) {
      const a = ((i + off) / n) * TAU, c = Math.cos(a), q = Math.sin(a), at = (x: number, z: number): V => [x * c + z * q, y, -x * q + z * c];
      const half = Array.from({ length: k + 1 }, (_, j) => { const f = j / k; return [Math.pow(Math.sin(Math.PI * Math.pow(f, 0.86)), 0.85) * w * (1 - 0.2 * f), r0 + (r1 - r0) * f] as const; });
      for (let j = 0; j < k; j++) { const u = half[j]!, v = half[j + 1]!; s.quad(at(u[0], u[1]), at(v[0], v[1]), at(-v[0], v[1]), at(-u[0], u[1]), UP); }
    }
    return s.done();
  });
  put(g, petals(8, 0.24, 0.63, 0.12, 0.5, top + 0.0008), mat("cream"), { shadow: false });
  put(g, petals(8, 0.13, 0.55, 0.138, 0, top + 0.0016), mat("blush"), { shadow: false });
  return piece("instructor-mat", mergeStatic(g), {
    label: "瑜伽區", footprint: [0, 0], height: top,
    anchors: [{ name: "lead", at: [0, top, 0], facing: 0, pose: "stand", approach: [1.08, 0] }],
  });
}

/* ---- 3. gym ball in its ring ---- */
export function buildExerciseBall(color: ColorName = "rose", r = 0.33): Piece {
  const g = new THREE.Group(), ringR = r * 0.62, tube = 0.034, feet = 0.022, yt = feet + tube, y = yt + Math.sqrt((r + tube) ** 2 - ringR ** 2);
  const ball = keep(`ball${r}`, () => {
    // plain sphere rings; pairs of rings with tilted normals draw a soft groove without extra triangles
    const at = (deg: number, tilt = 0): [number, number, number, number] => { const a = (deg * Math.PI) / 180, b = a + tilt; return [Math.cos(a) * r, Math.sin(a) * r, Math.cos(b), Math.sin(b)]; };
    const rows = [at(-90), at(-74)], grooves = 9, span = 58;
    for (let i = 0; i < grooves; i++) { const c = -span + (2 * span * i) / (grooves - 1); rows.push(at(c - 1.7, 0.42), at(c + 1.7, -0.42)); }
    rows.push(at(69), at(80), at(90));
    return turned([rows], 26);
  });
  const b = new THREE.Group(); b.position.y = y; b.rotation.set(0.62, 0, -0.3); g.add(b);
  put(b, ball, mat(color, "satin"));
  put(b, keep(`valve${r}`, () => turned([[[0.03, r - 0.004, 1, 0.4], [0.026, r + 0.005, 0.4, 1], [0.013, r + 0.005, -0.4, 1], [0, r - 0.001, 0, 1]]], 10)), mat("cream", "satin"), { shadow: false });
  put(g, keep(`cradle${r}`, () => turned([bead(ringR, yt, tube, -110, 130, 5)], 24)), mat("porcelain", "satin"));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 3; put(g, cyl(0.036, 0.03, 0.04, 8), mat("charcoal"), { at: [Math.sin(a) * ringR, 0.02, Math.cos(a) * ringR] }); }
  return piece("exercise-ball", mergeStatic(g), { footprint: [r * 2, r * 2], height: y + r, anchors: [] });
}

/* ---- 4. basket with rolled mats ---- */
/** A rolled mat standing on its end: the outer turn with its loose edge, and the spiral on top. */
function rollGeo(R: number, len: number, seg = 14) {
  const wall = new Skin(), strip = new Skin(), core = new Skin(), turns = 2.4, pitch = 0.0255, th = 0.0155;
  const at = (f: number) => { const a = f * TAU, ro = R - pitch * f; return { c: Math.cos(a), s: Math.sin(a), ro, ri: Math.max(0.002, ro - th) }; };
  const P = (o: { c: number; s: number }, r: number, y: number): V => [o.c * r, y, o.s * r];
  for (let i = 0; i < seg; i++) { // outer turn
    const a = at(i / seg), b = at((i + 1) / seg), na: V = [a.c, 0, a.s], nb: V = [b.c, 0, b.s];
    wall.quad(P(a, a.ro, 0), P(b, b.ro, 0), P(b, b.ro, len), P(a, a.ro, len), na, nb, nb, na);
  }
  const e = at(0), f = at(1); wall.quad(P(e, e.ro, 0), P(e, e.ro, len), P(f, f.ro, len), P(f, f.ro, 0), [0, 0, -1]); // the loose edge
  const n = Math.round(turns * 12);
  for (let i = 0; i < n; i++) { const a = at((i / n) * turns), b = at(((i + 1) / n) * turns); strip.quad(P(a, a.ro, len), P(b, b.ro, len), P(b, b.ri, len), P(a, a.ri, len), UP); }
  const m = 10; for (let i = 0; i < m; i++) { const a = at(i / m), b = at((i + 1) / m); core.tri([0, len - 0.006, 0], P(a, a.ro - 0.004, len - 0.006), P(b, b.ro - 0.004, len - 0.006), UP); }
  return { wall: wall.done(), strip: strip.done(), core: core.done() };
}
export function buildMatStand(): Piece {
  const g = new THREE.Group(), rope = mat("linen", "fabric"), N = 24;
  // rope basket: four fat coils and a rim, opening a little towards the top
  put(g, keep("basket", () => {
    const h = 0.037, coil = (i: number) => [0.222 + 0.0055 * i - (i === 0 ? 0.008 : 0), 0.037 + i * h * 1.8] as const, bands: [number, number, number, number][][] = [];
    for (let i = 0; i < 4; i++) { const [r, y] = coil(i); bands.push(bead(r, y, h, -72, 72, 3)); }
    const [rt, yt] = coil(4); bands.push(bead(rt, yt, h, -72, 180, 6)); bands.push([[rt - h, yt, -1, 0.1], [0.2, 0.05, -1, 0.1], [0, 0.05, 0, 1]]);
    return turned(bands, N);
  }), rope);
  for (const s of [1, -1]) put(g, torus(0.056, 0.0165, 5, 9, Math.PI), rope, { at: [s * 0.245, 0.33, 0], rot: [0, Math.PI / 2, 0] });
  // [colour, length, lean outwards]
  ([["lilac", 0.68, 0.08], ["butter", 0.6, 0.1], ["sage", 0.74, 0.07], ["rose", 0.64, 0.09], ["sky", 0.7, 0.08]] as const).forEach(([c, len, lean], i) => {
    const a = (i / 5) * TAU + 0.3, o = new THREE.Group(), geo = (k: "wall" | "strip" | "core") => keep(`roll${len}${k}`, () => rollGeo(0.0775, len)[k]);
    o.position.set(Math.sin(a) * (0.131 - lean * 0.28), 0.052, Math.cos(a) * (0.131 - lean * 0.28)); o.rotation.set(Math.cos(a) * lean, 0, -Math.sin(a) * lean); g.add(o);
    const inner = new THREE.Group(); inner.rotation.y = a + 2 + i; o.add(inner);
    put(inner, geo("wall"), mat(c)); put(inner, geo("strip"), mat(c)); put(inner, geo("core"), rope, { shadow: false });
  });
  return piece("mat-stand", mergeStatic(g), { footprint: [0.56, 0.56], height: 0.79, anchors: [] });
}

/* ---- 5. blocks, bolster, folded blanket ---- */
/** Folded cloth seen from the side: a serpentine of `n` layers, pushed along X. */
function folded(w: number, d: number, th: number, n: number, x0 = -w / 2, x1 = w / 2, grow = 0) {
  const s = new Skin(), path: { p: [number, number]; o: [number, number] }[] = [], gap = th * 1.1, L = d / 2 - gap / 2 - th / 2;
  for (let i = 0; i < n; i++) {
    const y = th / 2 + i * gap, dir = i % 2 ? -1 : 1;
    path.push({ p: [-dir * L, y], o: [0, dir] }, { p: [dir * L, y], o: [0, dir] });
    if (i < n - 1) for (let k = 1; k < 5; k++) { const a = (k / 5) * Math.PI; path.push({ p: [dir * (L + Math.sin(a) * (gap / 2)), y + gap / 2 - Math.cos(a) * (gap / 2)], o: [-dir * Math.sin(a) * 1, dir * Math.cos(a)] }); }
  }
  const h = th / 2 + grow;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i]!, b = path[i + 1]!, q = (o: typeof a, k: number, x: number): V => [x, o.p[1] + o.o[1] * k, o.p[0] + o.o[0] * k], N = (o: typeof a, k: number): V => [0, o.o[1] * k, o.o[0] * k];
    for (const k of [1, -1]) s.quad(q(a, h * k, x0), q(b, h * k, x0), q(b, h * k, x1), q(a, h * k, x1), N(a, k), N(b, k), N(b, k), N(a, k));
    if (!grow) for (const [x, e] of [[x0, -1], [x1, 1]] as const) s.quad(q(a, h, x), q(b, h, x), q(b, -h, x), q(a, -h, x), [e, 0, 0]);
  }
  for (const [o, e] of [[path[0]!, -1], [path[path.length - 1]!, n % 2 ? 1 : -1]] as const) s.quad([x0, o.p[1] - h, o.p[0]], [x1, o.p[1] - h, o.p[0]], [x1, o.p[1] + h, o.p[0]], [x0, o.p[1] + h, o.p[0]], [0, 0, e]);
  return s.done();
}
export function buildYogaProps(): Piece {
  const g = new THREE.Group();
  // foam block: profile with a finger groove on both long sides, soft ends
  const block = extruded("block", () => {
    const s = new THREE.Shape(), x = 0.082, y = 0.05, r = 0.016, a = 0.024, q = 0.013;
    s.moveTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false); s.lineTo(x, -a); s.quadraticCurveTo(x - 2 * q, 0, x, a); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
    s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-x, a); s.quadraticCurveTo(-x + 2 * q, 0, -x, -a); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  }, 0.24, 0.012, 1, 3);
  put(g, block, mat("sage"), { at: [-0.3, 0.051, 0.12], rot: [0, Math.PI / 2, 0] });
  put(g, block, mat("apricot"), { at: [-0.29, 0.152, 0.116], rot: [0, Math.PI / 2 + 0.2, 0] });
  // bolster: a full round cushion with piping at both ends
  const L = 0.4, R = 0.108, body: [number, number, number, number][] = [[R - 0.012, -L, 1, -0.3], [R, -L * 0.6, 1, -0.04], [R + 0.002, 0, 1, 0], [R, L * 0.6, 1, 0.04], [R - 0.012, L, 1, 0.3]];
  const cap = (s: number): [number, number, number, number][] => [[R - 0.012, s * L, 0.5, s], [R * 0.6, s * (L + 0.016), 0.2, s], [0, s * (L + 0.01), 0, s]];
  const b = new THREE.Group(); b.position.set(0.0, R + 0.002, -0.115); b.rotation.set(0, 0.0, Math.PI / 2); g.add(b);
  put(b, keep("bolster", () => turned([body, cap(1), cap(-1)], 18)), mat("lilac", "fabric"));
  put(b, keep("piping", () => turned([1, -1].flatMap((s) => [bead(R - 0.008, s * L, 0.012, -90, 150, 4).map(([x, y, u, v]): [number, number, number, number] => [x, s > 0 ? y : -y - 2 * L + 0, u, s * v]), [[0.017, s * (L + 0.008), 1, 0], [0.015, s * (L + 0.018), 0.5, s], [0, s * (L + 0.019), 0, s]] as [number, number, number, number][]]), 18)), mat("cream", "fabric"));
  // folded blanket with two stripes
  const lay = { at: [0.2, 0.001, 0.12] as [number, number, number], rot: [0, -0.07, 0] as [number, number, number] };
  put(g, keep("blanket", () => folded(0.36, 0.2, 0.031, 4)), mat("cream", "fabric"), lay);
  for (const [i, x] of [0.085, 0.125].entries()) put(g, keep(`blanket-s${i}`, () => folded(0.36, 0.2, 0.031, 4, x, x + 0.022, 0.0012)), mat("apricot"), { ...lay, shadow: false });
  return piece("yoga-props", mergeStatic(g), { footprint: [0.9, 0.48], height: 0.22, anchors: [] });
}

/* ---- 6. speaker ---- */
export function buildSpeaker(): Piece {
  const g = new THREE.Group(), y0 = 0.09, H = 0.4, W = 0.27, D = 0.23, cy = y0 + H / 2, zf = D / 2;
  put(g, extruded("spk", () => rrect(W, H, 0.075), D, 0.034, 3, 4), mat("porcelain", "satin"), { at: [0, cy, 0] });
  put(g, extruded("spk-f", () => rrect(W - 0.05, H - 0.05, 0.055), 0.016, 0.005, 1, 4), mat("charcoal", "fabric"), { at: [0, cy, zf + 0.002] });
  const cone = (r: number, seg: number) => keep(`cone${r}`, () => turned([bead(r - 0.013, 0, 0.013, 0, 170, 3), [[r - 0.024, 0.002, -0.5, 1], [r * 0.42, -0.018, -0.5, 1]], [[r * 0.44, -0.016, 0.8, 0.6], [r * 0.3, 0.004, 0.5, 1], [0, 0.01, 0, 1]]], seg));
  // the big cone sits in its own group and beats softly while music plays
  const woofer = new THREE.Group(); woofer.name = "mv-woofer"; woofer.position.set(0, cy - 0.075, zf + 0.0125); g.add(woofer);
  put(woofer, cone(0.082, 20), mat("apricot", "satin"), { rot: [Math.PI / 2, 0, 0], shadow: false });
  put(g, cone(0.045, 14), mat("cream", "satin"), { at: [0, cy + 0.095, zf + 0.012], rot: [Math.PI / 2, 0, 0] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, cyl(0.021, 0.014, 0.1, 8), mat("oak", "satin"), { at: [x * 0.085, 0.0525, z * 0.068], rot: [z * -0.16, 0, x * 0.16] });
  return piece("speaker", mergeStatic(g), { footprint: [0.28, 0.28], height: y0 + H, anchors: [] }, (k, t) => {
    const beat = Math.pow(0.5 + 0.5 * Math.sin(t * 5.2), 3) * k; // slow yoga tempo, about 50 beats a minute
    woofer.scale.set(1 + 0.045 * beat, 1 + 0.045 * beat, 1 + 0.5 * beat);
  });
}
