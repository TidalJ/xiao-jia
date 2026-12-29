// @ts-nocheck -- a few names are left unused; runs as is
/* The ground around the house: a floating garden island, path, fence, gate and the few things that stand in the garden.
   Only three.js, ../shared/kit and ../master-suite/shapes. No textures, no outside models.
   Heights: the island is in house coordinates (house floors y = 0, lawn y = LAWN_Y). Everything else has its own ground at y = 0:
   put it at y = LAWN_Y. Island, path, stepping stones and fence take and use house coordinates in x and z. */
import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { C, caps, cyl, lathe, mat, mergeStatic, piece, put, rbox, sph, torus, type Anchor, type ColorName, type Piece } from "../shared/kit";
import { loft, pipe, plate, roundRect, rrShape, slab, squircle, type Outline } from "../master-suite/shapes";

type P2 = [number, number];
type P3 = [number, number, number];
const TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
export const LAWN_Y = -0.06;
/** House plan: [x0, z0, x1, z1] of the house and its balcony. */
export const HOUSE: [number, number, number, number][] = [[-16.5, -8.8, 16.5, 11.5], [-16.5, -12.2, 6, -8.8]];
const DOOR: P2 = [5.85, 11.5];

/* ---------- colours: mixed from the palette, carried by the vertices ---------- */
const mix = (a: ColorName | THREE.Color, b: ColorName | THREE.Color, k: number) => (a instanceof THREE.Color ? a.clone() : new THREE.Color(C[a])).lerp(b instanceof THREE.Color ? b : new THREE.Color(C[b]), k);
let vcMat: THREE.MeshStandardMaterial | undefined;
/** White palette material that takes its colour from the vertices (lawn, soil, path bed). */
export const groundMat = () => { if (!vcMat) { vcMat = mat("leaf").clone(); vcMat.color.set("#ffffff"); vcMat.vertexColors = true; vcMat.name = "garden-ground"; } return vcMat; };
const GRASS = { lo: mix("leaf", "leafDark", 0.2), mid: mix("leaf", "sage", 0.12), hi: mix(mix("leaf", "sage", 0.12), "butter", 0.14), rim: mix("leaf", "leafDark", 0.8), lip: mix("leaf", "butter", 0.13) };

/** Extruded plates have flat facets on their curves: this makes them round. */
const round = (g: THREE.BufferGeometry, angle = 0.75) => toCreasedNormals(g, angle);
/** Small deterministic random numbers, so the garden looks the same every time. */
const random = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/* ---------- outline of the island ---------- */
export interface IslandOpts { house?: [number, number, number, number][]; side?: number; back?: number; front?: number; depth?: number }
interface Rim { pts: P2[]; nor: P2[]; c: P2 }
function rim(o: IslandOpts, n: number): Rim {
  const H = o.house ?? HOUSE, x0 = Math.min(...H.map((r) => r[0])), z0 = Math.min(...H.map((r) => r[1])), x1 = Math.max(...H.map((r) => r[2])), z1 = Math.max(...H.map((r) => r[3]));
  const s = o.side ?? 7, zA = z0 - (o.back ?? 6), zB = z1 + (o.front ?? 9), c: P2 = [(x0 + x1) / 2, (zA + zB) / 2], a = (x1 - x0) / 2 + s, b = (zB - zA) / 2, e = 3.3;
  const at = (t: number): P2 => {
    const u = Math.cos(t), v = Math.sin(t), r = Math.pow(Math.pow(Math.abs(u) / a, e) + Math.pow(Math.abs(v) / b, e), -1 / e) * (1 + 0.022 * Math.sin(2 * t + 0.5) + 0.02 * Math.sin(3 * t + 2.1) + 0.016 * Math.sin(5 * t + 0.4) + 0.006 * Math.sin(9 * t + 1));
    return [c[0] + u * r, c[1] + v * r];
  };
  // even steps along the edge
  const M = 2400, run = [0]; let p = at(0); for (let i = 1; i <= M; i++) { const q = at((i / M) * TAU); run.push(run[i - 1]! + Math.hypot(q[0] - p[0], q[1] - p[1])); p = q; }
  const pts: P2[] = [], nor: P2[] = []; let j = 0;
  for (let i = 0; i < n; i++) { const L = (i / n) * run[M]!; while (run[j + 1]! < L) j++; const t = ((j + (L - run[j]!) / (run[j + 1]! - run[j]!)) / M) * TAU, q = at(t), f = at(t - 0.004), g = at(t + 0.004), l = Math.hypot(g[0] - f[0], g[1] - f[1]); pts.push(q); nor.push([(g[1] - f[1]) / l, -(g[0] - f[0]) / l]); }
  return { pts, nor, c };
}
/** Points along the island's edge, `inset` inwards, from angle a0 to a1 in degrees (0 = east, 90 = south, 180 = west): for fences and hedges. */
export function edgeLine(inset: number, a0: number, a1: number, step = 1.6, o: IslandOpts = {}): P2[] {
  const r = rim(o, 900), out: P2[] = []; let last: P2 | undefined;
  const ang = (p: P2) => { let d = (Math.atan2(p[1] - r.c[1], p[0] - r.c[0]) * 180) / Math.PI; while (d < a0) d += 360; return d; };
  const all = r.pts.map((p, i): [number, P2] => { const q: P2 = [p[0] - r.nor[i]![0] * inset, p[1] - r.nor[i]![1] * inset]; return [ang(q), q]; }).filter(([a]) => a <= a1).sort((a, b) => a[0] - b[0]);
  for (const [, q] of all) if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) >= step) { out.push(q); last = q; }
  if (a1 - a0 >= 360 && out.length) out.push(out[0]!); // all the way round
  return out;
}
/** Distance from a point to the island's edge, positive on the island. */
export function edgeDistance(x: number, z: number, o: IslandOpts = {}): number {
  const r = rim(o, 400); let m = 1e9, s = 1; r.pts.forEach((p, i) => { const d = Math.hypot(x - p[0], z - p[1]); if (d < m) { m = d; s = (p[0] - x) * r.nor[i]![0] + (p[1] - z) * r.nor[i]![1] >= 0 ? 1 : -1; } }); return m * s;
}
const houseDist = (H: [number, number, number, number][], x: number, z: number) => Math.min(...H.map(([a, b, c, d]) => { const u = Math.abs(x - (a + c) / 2) - (c - a) / 2, v = Math.abs(z - (b + d) / 2) - (d - b) / 2; return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0); }));

/* ---------- 1. the island ---------- */
class Mesh3 { pos: number[] = []; nor: number[] = []; col: number[] = [];
  tri(P: P3[], N: P3[], K: THREE.Color[]) { for (let i = 0; i < 3; i++) { this.pos.push(...P[i]!); this.nor.push(...N[i]!); this.col.push(K[i]!.r, K[i]!.g, K[i]!.b); } }
  /** adds a finished shape in one colour; its underside gets a little darker */
  add(src: THREE.BufferGeometry, m: THREE.Matrix4, c: THREE.Color, low = 0) { const g = (src.index ? src.toNonIndexed() : src.clone()).applyMatrix4(m), p = g.getAttribute("position"), n = g.getAttribute("normal"), d = new THREE.Color(); for (let i = 0; i < p.count; i++) { this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); d.copy(c).multiplyScalar(1 - low * clamp(0.5 - n.getY(i), 0, 1)); this.col.push(d.r, d.g, d.b); } }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3)); return g; } }
const groundMesh = (m: Mesh3, name: string, cast = false) => { const o = new THREE.Mesh(m.geo(), groundMat()); o.name = name; o.receiveShadow = true; o.castShadow = cast; return o; };
const col = (c: ColorName) => new THREE.Color(C[c]), IDENT = new THREE.Matrix4();
/** Rings of the same length joined into a closed band with smooth normals. */
function band(out: Mesh3, rings: P3[][], color: (r: number, i: number, p: P3) => THREE.Color, flatFirst = false) {
  const n = rings[0]!.length, g = new THREE.BufferGeometry(), idx: number[] = [];
  g.setAttribute("position", new THREE.Float32BufferAttribute(rings.flat(2), 3));
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n); idx.push(a, b, a + n, b, b + n, a + n); }
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.getAttribute("normal"), K = rings.map((R, r) => R.map((p, i) => color(r, i, p)));
  const nn = (k: number): P3 => (flatFirst && k < n ? [0, 1, 0] : [N.getX(k), N.getY(k), N.getZ(k)]);
  for (let k = 0; k < idx.length; k += 3) { const t = [idx[k]!, idx[k + 1]!, idx[k + 2]!]; out.tri(t.map((v) => rings[(v / n) | 0]![v % n]!), t.map(nn), t.map((v) => K[(v / n) | 0]![v % n]!)); }
}
export function buildIsland(o: IslandOpts = {}): Piece {
  const g = new THREE.Group(), H = o.house ?? HOUSE, D = o.depth ?? 4.2, N = 208, half = N / 2, R = rim(o, N), out = new Mesh3(), Y = LAWN_Y, FLAT = 1.05;
  const off = (i: number, d: number, y: number): P3 => [R.pts[i]![0] + R.nor[i]![0] * d, y, R.pts[i]![1] + R.nor[i]![1] * d];
  /* lawn: rings from under the house out to the start of the lip */
  const patch = (x: number, z: number) => Math.sin(x * 0.21 + 1.3 * Math.sin(z * 0.17 + 0.6)) * Math.cos(z * 0.24 - 0.8 * Math.sin(x * 0.13)) * 0.5 + 0.5;
  const shade = (x: number, z: number, light: boolean) => {
    const c = GRASS.mid.clone().lerp(GRASS.hi, 0.12 + 0.5 * patch(x, z)); if (!light) c.lerp(GRASS.lo, 0.42);
    return c.lerp(GRASS.rim, 0.8 * (1 - smooth(houseDist(H, x, z), 0.02, 0.8)));
  };
  const rows: P2[][] = []; const reach = [-0.5, 0.04, 0.42, 0.85];
  const ray = (i: number, d: number): P2 => { const [x, z] = off(i, -FLAT, 0).filter((_, k) => k !== 1) as P2; let a = 0, b = 1; for (let k = 0; k < 18; k++) { const m = (a + b) / 2; if (houseDist(H, R.c[0] + (x - R.c[0]) * m, R.c[1] + (z - R.c[1]) * m) < d) a = m; else b = m; } return [R.c[0] + (x - R.c[0]) * a, R.c[1] + (z - R.c[1]) * a]; };
  for (const d of reach) rows.push(Array.from({ length: half }, (_, i) => ray(i * 2, d)));
  const inner = rows[rows.length - 1]!, edge = Array.from({ length: N }, (_, i): P2 => { const p = off(i, -FLAT, 0); return [p[0], p[2]]; });
  for (const f of [0.5]) rows.push(inner.map((p, i): P2 => [p[0] + (edge[i * 2]![0] - p[0]) * f, p[1] + (edge[i * 2]![1] - p[1]) * f]));
  const UP: P3[] = [[0, 1, 0], [0, 1, 0], [0, 1, 0]], WIDE = 2.4, sx = Math.cos(0.5), sz = Math.sin(0.5), line = (p: P2) => (p[0] * sx + p[1] * sz) / WIDE;
  // mown stripes: every triangle is cut exactly along the stripe borders, so their edges stay clean with few triangles
  const flat = (t: P2[]) => { const lo = Math.floor(Math.min(...t.map(line)) + 1e-6), hi = Math.ceil(Math.max(...t.map(line)) - 1e-6);
    for (let s = lo; s < hi; s++) { let poly = t; for (const [lim, dir] of [[s, 1], [s + 1, -1]] as const) { const q: P2[] = []; poly.forEach((p, i) => { const n = poly[(i + 1) % poly.length]!, a = (line(p) - lim) * dir, b = (line(n) - lim) * dir; if (a >= 0) q.push(p); if (a * b < 0) { const k = a / (a - b); q.push([p[0] + (n[0] - p[0]) * k, p[1] + (n[1] - p[1]) * k]); } }); poly = q; }
      for (let i = 1; i < poly.length - 1; i++) { const v = [poly[0]!, poly[i]!, poly[i + 1]!]; out.tri(v.map((p): P3 => [p[0], Y, p[1]]), UP, v.map((p) => shade(p[0], p[1], s % 2 === 0))); } } };
  const c0: P2 = R.c; rows[0]!.forEach((p, i) => { const q = rows[0]![(i + 1) % half]!; out.tri([[c0[0], Y, c0[1]], [q[0], Y, q[1]], [p[0], Y, p[1]]], UP, [GRASS.rim, GRASS.rim, GRASS.rim]); });
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < half; i++) { const j = (i + 1) % half, a = rows[r]![i]!, b = rows[r]![j]!, c = rows[r + 1]![i]!, d = rows[r + 1]![j]!; flat([a, b, c]); flat([b, d, c]); }
  const last = rows[rows.length - 1]!; for (let i = 0; i < half; i++) { const j = (i + 1) % half, a = last[i]!, b = last[j]!, e0 = edge[i * 2]!, e1 = edge[i * 2 + 1]!, e2 = edge[(i * 2 + 2) % N]!; flat([a, e1, e0]); flat([a, b, e1]); flat([b, e2, e1]); }
  /* thick turf lip with soft drips */
  const rnd = random(77), drip = new Float32Array(N); let k = 0;
  while (k < N - 4) { const w = 4 + Math.floor(rnd() * 5), h = 0.14 + Math.pow(rnd(), 1.5) * 0.98; for (let i = 0; i < w && k + i < N; i++) drip[k + i] = Math.pow(Math.sin(((i + 0.5) / w) * Math.PI), 0.7) * h; k += w + (rnd() < 0.35 ? 1 : 0); }
  const lip: [number, number, number][] = [[-FLAT, 0, 0], [-0.5, -0.035, 0], [-0.13, -0.16, 0], [0.06, -0.38, 0.1], [0.06, -0.62, 0.62], [-0.06, -0.76, 0.98], [-0.36, -0.74, 0.96]];
  band(out, lip.map(([d, y, f]) => Array.from({ length: N }, (_, i) => off(i, d + drip[i]! * (f > 0 && f < 0.97 ? 0.16 : 0), Y + y - drip[i]! * f))), (r, i, p) => {
    const c = r === 0 ? GRASS.lip.clone().lerp(GRASS.hi, 0.35 * patch(p[0], p[2])) : GRASS.lip.clone(); if (r >= 4) c.lerp(GRASS.lo, r === 4 ? 0.35 : r === 5 ? 0.75 : 1); return r === 6 ? c.lerp(GRASS.rim, 0.7) : c; }, true);
  /* soil and rock: three rounded layers that taper downwards */
  const B = 78, S = rim(o, B), soil: [number, number, number][][] = [ // [inset, depth, wobble]
    [[-1.3, 0.06, 0], [-0.26, 0.13, 0.5], [-0.16, 0.3, 1], [-0.42, 0.45, 1], [-1.9, 0.5, 0.3]],
    [[-1.9, 0.4, 0], [-0.72, 0.48, 0.8], [-0.66, 0.6, 1], [-1.15, 0.73, 1], [-2.9, 0.775, 0.4]],
    [[-2.9, 0.66, 0], [-1.5, 0.75, 0.8], [-1.75, 0.86, 1], [-3.0, 0.96, 1], [-7, 1, 0.4]]];
  const lobes = [[13, 0.4, 0.6], [10, 1.9, 1.15], [8, 0.9, 1.7]] as const, tone = [mix("honey", "soil", 0.42), mix("honey", "soil", 0.8), mix(mix("stone", "charcoal", 0.6), "sage", 0.15)], dark = mix("soil", "charcoal", 0.45);
  const rings = soil.map((layer, L) => layer.map(([d, y, w], r) => Array.from({ length: B }, (_, i): P3 => { const [n, ph, dep] = lobes[L]!, t = (i / B) * TAU, a = t * n * 0.5 + ph + 0.5 * Math.sin(t * 2 + L), e = d + w * dep * (Math.pow(Math.abs(Math.sin(a)), 0.6) - 0.75);
    // the layers are not level: they rise and fall slowly round the island
    const yy = L === 2 && r === 4 ? y : y + (r > 0 || L ? 0.035 * Math.sin(t * 5 + 1.3) + 0.03 * Math.sin(t * 3 + 0.5) : 0) * (L === 0 && r < 3 ? 0 : 1);
    return [S.pts[i]![0] + S.nor[i]![0] * e, Y - D * yy, S.pts[i]![1] + S.nor[i]![1] * e]; })));
  rings.forEach((part, L) => band(out, part, (r) => { const c = tone[L]!.clone(); if (r === 0) c.lerp(dark, 0.8); if (r === 1) c.lerp(dark, 0.35); if (r === 2) c.lerp(new THREE.Color(L === 2 ? C.stone : C.honey), 0.18); if (r > 2) c.lerp(dark, r === 3 ? 0.15 : 0.65); return c; }));
  const low = rings[2]![4]!; low.forEach((p, i) => { const q = low[(i + 1) % B]!; out.tri([p, q, [S.c[0], Y - D, S.c[1]]], [[0, -1, 0], [0, -1, 0], [0, -1, 0]], [dark, dark, dark]); });
  g.add(groundMesh(out, "mv-island"));
  /* rounded rocks set in the soil */
  const spots: [number, number, number][] = [], M = 8; // edge position, depth, size: small groups with room between them
  for (let i = 0; i < M; i++) { const u = ((i + 0.15 + rnd() * 0.6) / M) * B, y = 0.3 + rnd() * 0.32, z = 0.62 + rnd() * 0.3; spots.push([u, y, z]); if (i % 3 !== 1) spots.push([u + 1.0 + rnd() * 0.3, y + 0.05 + rnd() * 0.06, z * 0.55]); }
  const pebble = new THREE.SphereGeometry(1, 11, 7), rocks = new THREE.InstancedMesh(pebble, mat("stone"), spots.length), q = new THREE.Object3D(); rocks.name = "mv-rocks"; rocks.receiveShadow = true;
  spots.forEach(([u, y, s], n) => { const i = Math.floor(u) % B, d = -0.35 - 2.6 * Math.max(0, y - 0.36) - s * 0.25; q.position.set(S.pts[i]![0] + S.nor[i]![0] * d, Y - D * y, S.pts[i]![1] + S.nor[i]![1] * d); q.rotation.set(0.2, Math.atan2(S.nor[i]![0], S.nor[i]![1]), (n % 3) * 0.22 - 0.2); q.scale.set(s * 1.3, s * 0.8, s * 0.75); q.updateMatrix(); rocks.setMatrixAt(n, q.matrix); rocks.setColorAt(n, new THREE.Color("#ffffff").lerp(new THREE.Color(C.sand), 0.25 + 0.4 * ((n * 7) % 5) / 5)); });
  rocks.computeBoundingSphere(); g.add(rocks);
  return piece("garden-island", g, { footprint: [0, 0], height: 0, anchors: [] });
}

/* ---------- 2. paths ---------- */
/** Corner points in plan (x to z order) -> outline with round corners. */
function softPoly(P: P2[], r: number, key: string, per = 3): Outline {
  const n = P.length, pts: P2[] = [];
  for (let i = 0; i < n; i++) { const p = P[i]!, a = P[(i + n - 1) % n]!, b = P[(i + 1) % n]!, la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), ra = Math.min(r, la * 0.48) / la, rb = Math.min(r, lb * 0.48) / lb;
    const A: P2 = [p[0] + (a[0] - p[0]) * ra, p[1] + (a[1] - p[1]) * ra], B: P2 = [p[0] + (b[0] - p[0]) * rb, p[1] + (b[1] - p[1]) * rb];
    for (let j = 0; j < per; j++) { const t = j / (per - 1), u = 1 - t; pts.push([A[0] * u * u + 2 * p[0] * u * t + B[0] * t * t, A[1] * u * u + 2 * p[1] * u * t + B[1] * t * t]); } }
  const m = pts.length, nor = pts.map((_, i): P2 => { const a = pts[(i + m - 1) % m]!, b = pts[(i + 1) % m]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  return { pts, nor, key };
}
/** One flat stone, sunk a little into the ground, soft upper edge. */
const flagstone = (o: Outline, h: number) => loft(o, [[0.012, -0.03], [0, h - 0.028], [-0.03, h]], { capB: true });
const STONES: ColorName[] = ["linen", "cream", "linen", "stone", "linen", "cream"];
interface Line { p: (s: number) => P2; n: (s: number) => P2; len: number }
function curve(points: P2[]): Line {
  const c = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal"); c.arcLengthDivisions = 300; const len = c.getLength();
  return { len, p: (s) => { const v = c.getPointAt(clamp(s / len, 0, 1)); return [v.x, v.z]; }, n: (s) => { const v = c.getTangentAt(clamp(s / len, 0, 1)), l = Math.hypot(v.x, v.z); return [-v.z / l, v.x / l]; } };
}
const bedColor = mix("leaf", "leafDark", 0.72);
function flatFan(out: Mesh3, pts: P2[], y: number, c: P2) { pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!; out.tri([[c[0], y, c[1]], [q[0], y, q[1]], [p[0], y, p[1]]], [[0, 1, 0], [0, 1, 0], [0, 1, 0]], [bedColor, bedColor, bedColor]); }); }
/** The garden gate stands here in the default garden: x, z, turn. */
export const GATE: { at: P2; ry: number } = (() => { const l = edgeLine(1.35, 60, 110, 0.05); let b = 0; l.forEach((p, i) => { if (Math.abs(p[0] - 4.25) < Math.abs(l[b]![0] - 4.25)) b = i; }); const a = l[b - 8]!, c = l[b + 8]!; return { at: l[b]!, ry: Math.atan2(-(a[1] - c[1]), a[0] - c[0]) }; })();
export interface PathOpts { points?: P2[]; width?: number; /** centre and radius of the round forecourt, null for none */ court?: [number, number, number] | null }
export function buildPath(o: PathOpts = {}): Piece {
  const court = o.court === undefined ? ([DOOR[0], DOOR[1] + 1.85, 1.75] as [number, number, number]) : o.court, W = o.width ?? 1.5, rnd = random(41);
  const gx = GATE.at[0], gz = GATE.at[1], sn = Math.sin(GATE.ry), cs = Math.cos(GATE.ry);
  const pts = o.points ?? ([[DOOR[0], DOOR[1] + 2.85], [DOOR[0] - 0.12, DOOR[1] + 4.1], [gx + 0.5, gz - 2.0], [gx - sn * 0.7, gz - cs * 0.7], [gx + sn * 0.55, gz + cs * 0.55]] as P2[]);
  const g = new THREE.Group(), L = curve(pts), bed = new Mesh3(), H = 0.05, gap = 0.055; let n = 0, tone = 0;
  const stone = (P: P2[], r: number) => bed.add(flagstone(softPoly(P, r, `gs${n++}${P[0]}${P[2]}`), H + rnd() * 0.012), IDENT, col(STONES[tone++ % STONES.length]!));
  // bed of dark turf under the stones; shows in the joints and as a darker edge
  const side = (s: number, v: number): P2 => { const p = L.p(s), q = L.n(s); return [p[0] + q[0] * v, p[1] + q[1] * v]; }, E = W / 2 + 0.1, steps = Math.ceil(L.len / 0.16), left: P2[] = [], right: P2[] = [];
  for (let i = 0; i <= steps; i++) { const s = (i / steps) * L.len, u = clamp((s - L.len + 0.3) / 0.3, 0, 1), w = E + 0.025 * Math.sin(s * 3.1) - 0.3 * (1 - Math.sqrt(1 - u * u)); left.push(side(s, w)); right.push(side(s, -w)); }
  for (let i = 0; i < steps; i++) { const v = ([left[i]!, left[i + 1]!, right[i]!, right[i + 1]!] as P2[]).map((p): P3 => [p[0], 0.014, p[1]]), u: P3[] = [[0, 1, 0], [0, 1, 0], [0, 1, 0]], k = [bedColor, bedColor, bedColor]; bed.tri([v[0]!, v[1]!, v[2]!], u, k); bed.tri([v[1]!, v[3]!, v[2]!], u, k); }
  // rows of one or two rounded slabs, never two joints in one line
  const R0 = !o.points && court ? court[2] : 0; let s = R0 ? DOOR[1] - 0 + 1.85 + R0 + gap - (DOOR[1] + 2.85) : 0.06, row = 0;
  while (s < L.len - 0.25) {
    let e = Math.min(L.len - 0.02, s + 0.5 + rnd() * 0.16); if (L.len - e < 0.4) e = L.len - 0.02;
    const single = row % 4 === 2, cut = single ? null : (row % 2 ? 0.08 + rnd() * 0.1 : -0.18 + rnd() * 0.1) * W, sk = (rnd() - 0.5) * 0.07;
    const first = row === 0 && R0 > 0, f = (v: number) => (v / W) * 2 * sk, near = (v: number) => (first ? s - R0 + Math.sqrt(R0 * R0 - v * v) : s + gap / 2 + f(v));
    const quad = (a: number, b: number) => { stone([side(near(a), a), side(near(b), b), side(e - gap / 2 + f(b), b), side(e - gap / 2 + f(a), a)], 0.15); };
    const j = () => (rnd() - 0.5) * 0.07; if (cut === null) quad(W / 2 + j(), -W / 2 + j()); else { quad(W / 2 + j(), cut + gap / 2); quad(cut - gap / 2, -W / 2 + j()); } s = e; row++;
  }
  if (court) { const [cx, cz, R] = court, at = (a: number, r: number): P2 => [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
    flatFan(bed, Array.from({ length: 40 }, (_, i) => at((i / 40) * TAU, R + 0.1)), 0.018, [cx, cz]);
    const ring = (r0: number, r1: number, m: number, ph: number) => { for (let i = 0; i < m; i++) { const a = ((i + 0.0) / m) * TAU + ph, b = a + TAU / m, ga = gap / 2 / r0, gb = gap / 2 / r1, mid = (a + b) / 2; if (cz + Math.sin(mid) * r1 < DOOR[1] + 0.3 && Math.abs(cx - DOOR[0]) < 0.5) continue; stone([at(a + ga, r0), at(a + gb, r1), at(a + gb + (b - a - 2 * gb) / 3, r1 * 1.0), at(b - gb - (b - a - 2 * gb) / 3, r1 * 1.0), at(b - gb, r1), at(b - ga, r0), at(mid, r0 * 1.0)], 0.13); } };
    ring(1.12, R, 11, 0.3); ring(0.52, 1.07, 7, 0.1); bed.add(flagstone(squircle(0.92, 0.92, 2, 14), H + 0.006), new THREE.Matrix4().makeTranslation(cx, 0, cz), col("cream")); }
  g.add(groundMesh(bed, "mv-path"));
  return piece("garden-path", g, { footprint: [0, 0], height: H, anchors: [] });
}
/** Single round stones in the lawn, one step apart. */
export function buildSteppingStones(points: P2[], o: { size?: number; space?: number } = {}): Piece {
  const g = new THREE.Group(), L = curve(points), size = o.size ?? 0.62, n = Math.max(2, Math.round(L.len / (o.space ?? 0.78))), rnd = random(19), bed = new Mesh3();
  for (let i = 0; i <= n; i++) { const s = (i / n) * L.len, p = L.p(s), q = L.n(s), v = (i % 2 ? 1 : -1) * 0.07, w = size * (0.94 + rnd() * 0.2), d = size * (0.8 + rnd() * 0.14), a = Math.atan2(q[0], q[1]) + (rnd() - 0.5) * 0.5, x = p[0] + q[0] * v, z = p[1] + q[1] * v, out = squircle(w, d, 2.3, 14, (rnd() - 0.5) * 0.5);
    bed.add(flagstone(out, 0.05), new THREE.Matrix4().makeRotationY(a).setPosition(x, 0, z), col(STONES[i % STONES.length]!));
    flatFan(bed, out.pts.map(([u, t], k): P2 => { const e = 0.075, uu = u + out.nor[k]![0] * e, tt = t + out.nor[k]![1] * e; return [x + uu * Math.cos(a) + tt * Math.sin(a), z - uu * Math.sin(a) + tt * Math.cos(a)]; }), 0.014, [x, z]); }
  g.add(groundMesh(bed, "mv-stones"));
  return piece("garden-stepping-stones", g, { footprint: [0, 0], height: 0.05, anchors: [] });
}

/* ---------- 3. fence and gate ---------- */
/** One picket: a soft little board with a round top, thickest in the middle. Origin at its foot. */
function picketGeo(w: number, h: number, t: number): THREE.BufferGeometry {
  const a = w / 2, O: P2[] = [[-a, 0], [a, 0], [a, h - a * 0.95], [a * 0.72, h - a * 0.28], [0, h], [-a * 0.72, h - a * 0.28], [-a, h - a * 0.95]], n = O.length, pos: number[] = [], idx: number[] = [], e = 0.024;
  for (const [z, k] of [[t / 2, 1], [0, 0], [-t / 2, 1]] as const) for (const [x, y] of O) pos.push(x * (1 - (k * e) / a), y < 0.01 ? y : y - k * e * 0.7, z);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, i + n, j, j, i + n, j + n, i + n, i + 2 * n, j + n, j + n, i + 2 * n, j + 2 * n); }
  for (const [i, j, k] of [[0, 1, 2], [0, 2, 6], [6, 2, 3], [6, 3, 5], [5, 3, 4]] as const) { idx.push(i, j, k, i + 2 * n, k + 2 * n, j + 2 * n); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const postGeo = (h: number, r: number, seg = 8) => lathe([[r, 0], [r, h - r * 2.3], [r * 0.72, h - r * 2.0], [r * 1.22, h - r * 1.35], [r * 1.2, h - r * 0.75], [r * 0.7, h - r * 0.15], [0, h]], seg);
export interface FenceOpts { points: P2[]; /** leave a gap of `gateW` here */ gate?: P2; gateW?: number; color?: ColorName; h?: number }
/** Picket fence along a line in house coordinates. With points in the order of edgeLine() the pickets face outwards. userData.segments = [x0, z0, x1, z1][] for walking. */
export function buildFence(o: FenceOpts): Piece {
  const g = new THREE.Group(), h = o.h ?? 0.7, m = mat(o.color ?? "cream"), gw = (o.gateW ?? 1.5) / 2 + 0.02, runs: P2[][] = [[]];
  // split at the gate
  if (o.gate) { const G = o.gate; let cur = runs[0]!; o.points.forEach((p, i) => { const d = Math.hypot(p[0] - G[0], p[1] - G[1]), q = o.points[i - 1]; if (q) { const dq = Math.hypot(q[0] - G[0], q[1] - G[1]), L = Math.hypot(p[0] - q[0], p[1] - q[1]), u: P2 = [(p[0] - q[0]) / L, (p[1] - q[1]) / L], t = (G[0] - q[0]) * u[0] + (G[1] - q[1]) * u[1], off = Math.hypot(q[0] + u[0] * t - G[0], q[1] + u[1] * t - G[1]);
      if (off < gw) { const c = Math.sqrt(gw * gw - off * off); if (dq > gw && t - c > 0 && t - c < L) cur.push([q[0] + u[0] * (t - c), q[1] + u[1] * (t - c)]); if (d > gw && t + c > 0 && t + c < L) { cur = [[q[0] + u[0] * (t + c), q[1] + u[1] * (t + c)]]; runs.push(cur); } } }
      if (d > gw) cur.push(p); }); } else runs[0] = o.points.slice();
  const posts: P2[] = [], segs: [number, number, number, number][] = [], ob = new THREE.Object3D(), pk: THREE.Matrix4[] = [], rl: THREE.Matrix4[] = [], push = (l: THREE.Matrix4[]) => { ob.updateMatrix(); l.push(ob.matrix.clone()); };
  for (const run of runs) { if (run.length < 2) continue;
    run.forEach((p, i) => { const end = (i === 0 || i === run.length - 1) && o.gate && Math.hypot(p[0] - o.gate[0], p[1] - o.gate[1]) < gw + 0.1; if (!end) posts.push(p); if (!i) return;
      const q = run[i - 1]!, dx = p[0] - q[0], dz = p[1] - q[1], L = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), nx = dz / L, nz = -dx / L; segs.push([q[0], q[1], p[0], p[1]]);
      const n = Math.max(1, Math.round((L - 0.2) / 0.25)), gap = L / (n + 1);
      for (let k = 1; k <= n; k++) { const s = k * gap; ob.position.set(q[0] + (dx / L) * s + nx * 0.035, 0.05, q[1] + (dz / L) * s + nz * 0.035); ob.rotation.set(0, ry, 0); ob.scale.set(1, 1 + 0.1 * Math.sin((s / L) * Math.PI), 1); push(pk); }
      for (const y of [0.2, 0.45]) { ob.position.set((p[0] + q[0]) / 2 - nx * 0.02, y * (h / 0.7), (p[1] + q[1]) / 2 - nz * 0.02); ob.rotation.set(0, ry, 0); ob.scale.set(L, 1, 1); push(rl); } }); }
  const inst = (name: string, geo: THREE.BufferGeometry, M: THREE.Matrix4[]) => { const i = new THREE.InstancedMesh(geo, m, M.length); M.forEach((x, k) => i.setMatrixAt(k, x)); i.name = name; i.castShadow = i.receiveShadow = true; i.computeBoundingSphere(); g.add(i); };
  const bar = new THREE.CylinderGeometry(0.036, 0.036, 1, 6, 1, true); bar.rotateZ(Math.PI / 2); bar.scale(1, 1, 0.7);
  inst("mv-pickets", picketGeo(0.165, h - 0.13, 0.066), pk); inst("mv-rails", bar, rl);
  inst("mv-posts", postGeo(h + 0.1, 0.078), posts.map(([x, z]) => new THREE.Matrix4().makeTranslation(x, 0, z)));
  g.userData.segments = segs;
  return piece("garden-fence", g, { footprint: [0, 0], height: h + 0.1, anchors: [] });
}
/** Garden gate, `w` between the post centres. Front (+Z) looks out of the garden, the leaf swings inwards. userData.solids = [x, z, w, d][] of the posts. */
export function buildGate(o: { w?: number; color?: ColorName } = {}): Piece {
  const g = new THREE.Group(), W = o.w ?? 1.5, c = mat(o.color ?? "cream"), brass = mat("brass", "metal"), r = 0.105, H = 1.06;
  for (const s of [-1, 1]) { put(g, postGeo(H, r, 12), c, { at: [(s * W) / 2, 0, 0] }); put(g, lathe([[0.15, 0], [0.15, 0.05], [0.115, 0.09]], 14), c, { at: [(s * W) / 2, 0, 0] }); }
  const leaf = new THREE.Group(), x0 = r + 0.03, x1 = W - r - 0.045, mid = (x0 + x1) / 2, half = (x1 - x0) / 2, top = (x: number) => 0.6 + 0.27 * Math.sqrt(Math.max(0, 1 - Math.pow((x - mid) / half, 2) * 0.96)); leaf.name = "mv-leaf"; leaf.position.set(-W / 2, 0, 0);
  const arc: P3[] = Array.from({ length: 9 }, (_, i) => { const x = mid - half * Math.cos((i / 8) * Math.PI); return [x, top(x), 0]; });
  put(leaf, pipe([[x0, 0.1, 0], [x0, 0.35, 0], ...arc, [x1, 0.35, 0], [x1, 0.1, 0]], 0.042, 22, 7), c);
  put(leaf, pipe([[x0, 0.16, 0], [x1, 0.16, 0]], 0.036, 2, 7), c); put(leaf, pipe([[x0, 0.46, 0], [x1, 0.46, 0]], 0.036, 2, 7), c);
  const n = 5; for (let i = 1; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / (n + 1); put(leaf, picketGeo(0.13, top(x) - 0.07, 0.055), c, { at: [x, 0.09, 0.03] }); }
  for (const y of [0.24, 0.52]) put(leaf, cyl(0.03, 0.03, 0.1, 8), brass, { at: [x0 - 0.045, y, 0.03] });
  put(leaf, sph(0.045, 9, 6), brass, { at: [x1 - 0.005, 0.56, 0.055] }); put(leaf, rbox(0.12, 0.035, 0.03, 0.012, 1), brass, { at: [x1 + 0.02, 0.5, 0.045] });
  mergeStatic(leaf); g.add(leaf); mergeStatic(g);
  g.userData.solids = [[-W / 2, 0, 0.3, 0.3], [W / 2, 0, 0.3, 0.3]]; g.userData.swingArea = [-W / 2, -W + 0.1, W / 2, 0];
  return piece("garden-gate", g, { footprint: [0, 0], height: H, anchors: [] }, (k) => { leaf.rotation.y = k * 1.65; });
}

/* ---------- 4. letterbox, lamp post, bench, pond ---------- */
export function buildLetterbox(): Piece {
  const g = new THREE.Group(), red = mat("terracotta", "satin"), cream = mat("cream"), oak = mat("oak"), brass = mat("brass", "metal"), W = 0.36, D = 0.5, y = 0.6;
  put(g, lathe([[0.075, 0], [0.066, 0.1], [0.06, 0.58]], 12), oak); put(g, lathe([[0.15, 0], [0.145, 0.05], [0.09, 0.085], [0.07, 0.09]], 14), mat("stone"));
  put(g, rbox(0.3, 0.05, 0.42, 0.022, 1), oak, { at: [0, y - 0.015, 0] });
  put(g, pipe([[0, 0.36, 0.03], [0, 0.46, 0.09], [0, 0.57, 0.17]], 0.03, 6, 7), oak);
  put(g, round(plate(rrShape(W, 0.28, 0.06, 0.1), D, 0.035, 2, 5, "lb-body")), red, { at: [0, y + 0.01, -D / 2] });
  // thick front rim with a cream door let into it
  put(g, round(plate(rrShape(W + 0.035, 0.295, 0.065, 0.105), 0.07, 0.028, 2, 5, "lb-rim")), red, { at: [0, y + 0.002, D / 2 - 0.045] });
  put(g, round(plate(rrShape(W - 0.07, 0.215, 0.045, 0.085), 0.03, 0.013, 1, 5, "lb-door")), cream, { at: [0, y + 0.045, D / 2 + 0.012] });
  put(g, rbox(0.17, 0.034, 0.02, 0.01, 1), mat("charcoal"), { at: [0, y + 0.225, D / 2 + 0.036] }); put(g, sph(0.027, 8, 6), brass, { at: [0, y + 0.125, D / 2 + 0.055] });
  const flag = new THREE.Group(); flag.name = "mv-flag"; flag.position.set(W / 2 + 0.025, y + 0.15, 0.06);
  put(flag, cyl(0.032, 0.032, 0.035, 12), brass, { rot: [0, 0, Math.PI / 2] }); put(flag, rbox(0.024, 0.3, 0.04, 0.011, 1), mat("butter"), { at: [0.008, 0.14, 0] }); put(flag, rbox(0.026, 0.11, 0.17, 0.012, 1), mat("butter"), { at: [0.008, 0.255, -0.075] });
  mergeStatic(flag); g.add(flag); mergeStatic(g); flag.rotation.x = -Math.PI / 2;
  const anchors: Anchor[] = [{ name: "use", at: [0, 0, 0.66], facing: Math.PI, pose: "stand", approach: [0, 0.72] }];
  return piece("garden-letterbox", g, { footprint: [0.42, 0.56], height: 1.02, anchors }, (k) => { const e = k * k * (3 - 2 * k); flag.rotation.x = -(Math.PI / 2) * (1 - e) - 0.12 * Math.sin(e * Math.PI) * e; });
}

/** extras.lamp(k): 0 off, 1 on: bulb, warm glass and a soft pool of light on the ground (no real light source; `lampTop` tells where one could go). */
export function buildLampPost(o: { color?: ColorName } = {}): Piece {
  const g = new THREE.Group(), m = mat(o.color ?? "charcoal", "satin"), brass = mat("brass", "metal"), glass = mat("glowWarm", "glass").clone(), bulb = mat("glowWarm", "glow").clone(), warm = mix("glowWarm", "apricot", 0.35);
  put(g, lathe([[0.19, 0], [0.19, 0.045], [0.165, 0.075], [0.12, 0.1], [0.1, 0.2], [0.062, 0.29], [0.055, 0.36], [0.048, 0.8], [0.045, 1.33], [0.06, 1.38], [0.12, 1.43], [0.155, 1.45], [0.155, 1.485], [0.13, 1.5], [0, 1.5]], 14), m);
  put(g, torus(0.058, 0.02, 6, 14), brass, { at: [0, 0.35, 0], rot: [Math.PI / 2, 0, 0] }); put(g, torus(0.05, 0.018, 6, 14), brass, { at: [0, 1.3, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; put(g, pipe([[Math.cos(a) * 0.135, 1.49, Math.sin(a) * 0.135], [Math.cos(a) * 0.185, 1.62, Math.sin(a) * 0.185], [Math.cos(a) * 0.172, 1.78, Math.sin(a) * 0.172]], 0.014, 6, 5), m); }
  put(g, lathe([[0.16, 1.755], [0.235, 1.765], [0.24, 1.79], [0.2, 1.83], [0.1, 1.885], [0.045, 1.91], [0.035, 1.94], [0, 1.945]], 16), m); put(g, sph(0.036, 10, 7), brass, { at: [0, 1.965, 0] });
  put(g, lathe([[0.12, 1.5], [0.168, 1.62], [0.16, 1.77]], 14), glass, { shadow: false }); put(g, caps(0.055, 0.09, 4, 10), bulb, { at: [0, 1.62, 0], shadow: false });
  mergeStatic(g);
  const R = 2.3, seg = 26, pos: number[] = [0, 0, 0], col: number[] = [1, 1, 1], idx: number[] = []; for (const [r, k] of [[0.3, 0.6], [0.62, 0.2], [1, 0]] as const) for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU; pos.push(Math.cos(a) * R * r, 0, Math.sin(a) * R * r); col.push(k, k, k); }
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; idx.push(0, 1 + j, 1 + i); for (let r = 0; r < 2; r++) { const a = 1 + r * seg + i, b = 1 + r * seg + j; idx.push(a, b, a + seg, b, b + seg, a + seg); } }
  const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); pg.setIndex(idx);
  const pm = new THREE.MeshBasicMaterial({ color: C.glowWarm, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }), pool = new THREE.Mesh(pg, pm); pool.name = "mv-pool"; pool.position.y = 0.078; pool.renderOrder = 2; g.add(pool);
  const lamp = (k: number) => { bulb.emissiveIntensity = 0.12 + k * 1.7; glass.emissive.copy(warm); glass.emissiveIntensity = k * 0.9; glass.opacity = 0.42 + 0.4 * k; pm.opacity = 0.3 * k; pool.visible = k > 0.01; };
  lamp(0); piece("garden-lamp", g, { footprint: [0.38, 0.38], height: 2.0, anchors: [] }); g.userData.extras = { lamp }; g.userData.lampTop = [0, 1.62, 0]; return g as unknown as Piece;
}

export function buildBench(o: { frame?: ColorName } = {}): Piece {
  const g = new THREE.Group(), oak = mat("oak"), f = mat(o.frame ?? "honey"), X = 0.69;
  for (const s of [-1, 1]) { const x = s * X;
    put(g, pipe([[x, 0.02, -0.29], [x, 0.2, -0.235], [x, 0.38, -0.22], [x, 0.62, -0.275], [x, 0.86, -0.365]], 0.042, 9, 7, 0.036), f);
    put(g, pipe([[x, 0.02, 0.27], [x, 0.2, 0.225], [x, 0.4, 0.23], [x, 0.56, 0.285], [x, 0.645, 0.225], [x, 0.635, 0.08], [x, 0.585, -0.1], [x, 0.59, -0.27]], 0.042, 17, 7), f);
    put(g, pipe([[x, 0.325, -0.22], [x, 0.315, 0], [x, 0.325, 0.225]], 0.036, 3, 6), f); }
  // seat slats follow a soft hollow, the front one rolls over the edge
  const slat = (w: number, t: number) => slab(roundRect(1.52, w, 0.03, 2), t, 0.02, 0.012, 2);
  for (const [z, y, r] of [[-0.15, 0.34, 0.1], [-0.02, 0.334, 0.02], [0.11, 0.338, -0.05], [0.235, 0.326, 0.28]] as const) put(g, slat(0.115, 0.06), oak, { at: [0, y, z], rot: [r, 0, 0] });
  for (const [y, z, r] of [[0.53, -0.232, 0.2], [0.68, -0.272, 0.28], [0.83, -0.323, 0.35]] as const) put(g, slat(0.125, 0.055), oak, { at: [0, y, z], rot: [Math.PI / 2 - r, 0, 0] });
  mergeStatic(g);
  const seat = (name: string, x: number): Anchor => ({ name, at: [x, 0.4, 0.05], facing: 0, pose: "sit", approach: [x, 0.74] });
  return piece("garden-bench", g, { footprint: [1.52, 0.72], height: 0.92, anchors: [seat("seat-left", -0.34), seat("seat-right", 0.34)] });
}

/** Garden pond. animate(k, t): only t is used: rings on the water, leaves and flower rock gently. */
export function buildPond(): Piece {
  const g = new THREE.Group(), rnd = random(63), blob = (a: number): P2 => { const r = 1 + 0.07 * Math.sin(2 * a + 0.7) + 0.06 * Math.sin(3 * a + 2.2); return [Math.cos(a) * 1.36 * r, Math.sin(a) * 0.87 * r]; };
  // stones round the edge: sizes differ, every one a little sunk
  const M = 700, run = [0]; for (let i = 1; i <= M; i++) { const p = blob(((i - 1) / M) * TAU), q = blob((i / M) * TAU); run.push(run[i - 1]! + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const bed = new Mesh3(), ob = new THREE.Object3D(), n = 17, wide = Array.from({ length: n }, () => 0.75 + rnd() * 0.6), sum = wide.reduce((a, b) => a + b, 0); let s = 0, j = 0;
  wide.forEach((w, i) => { const L = (w / sum) * run[M]!, c = s + L / 2; s += L; while (run[j]! < c) j++; const a = (j / M) * TAU, p = blob(a), q = blob(a + 0.02), ry = Math.atan2(-(q[1] - p[1]), q[0] - p[0]), h = 0.1 + rnd() * 0.05;
    ob.position.set(p[0], 0.045, p[1]); ob.rotation.set((rnd() - 0.5) * 0.3, ry, (rnd() - 0.5) * 0.24); ob.scale.set(L * 0.54, h, 0.2 + rnd() * 0.05); ob.updateMatrix(); bed.add(sph(1, 10, 6), ob.matrix, col((["stone", "linen", "stone", "sand", "stone"] as const)[(i * 3) % 5]!), 0.25); });
  flatFan(bed, Array.from({ length: 30 }, (_, i): P2 => { const p = blob((i / 30) * TAU), l = Math.hypot(p[0], p[1]); return [p[0] * (1 + 0.27 / l), p[1] * (1 + 0.27 / l)]; }), 0.014, [0, 0]); g.add(groundMesh(bed, "mv-rim", true));
  // water: light at the rim, deeper in the middle
  const wm = mat("water", "gloss").clone(); wm.color.set("#ffffff"); wm.vertexColors = true; wm.roughness = 0.3; const W = new Mesh3(), seg = 30, tones = [mix("water", "denim", 0.9), mix("water", "denim", 0.42), mix("water", "porcelain", 0.06)], rad = [0, 0.62, 1.02], U: P3[] = [[0, 1, 0], [0, 1, 0], [0, 1, 0]];
  const at = (r: number, i: number): P3 => { const p = blob((i / seg) * TAU); return [p[0] * rad[r]!, 0.06, p[1] * rad[r]!]; };
  for (let i = 0; i < seg; i++) { W.tri([at(0, 0), at(1, i + 1), at(1, i)], U, [tones[0]!, tones[1]!, tones[1]!]); W.tri([at(1, i), at(1, i + 1), at(2, i)], U, [tones[1]!, tones[1]!, tones[2]!]); W.tri([at(1, i + 1), at(2, i + 1), at(2, i)], U, [tones[1]!, tones[2]!, tones[2]!]); }
  const water = new THREE.Mesh(W.geo(), wm); water.name = "mv-water"; water.receiveShadow = true; g.add(water);
  const ringGeo = new THREE.RingGeometry(0.93, 1, 30); ringGeo.rotateX(-Math.PI / 2);
  const rings = [0, 0.5].map((ph, i) => { const m = mat("porcelain", "glass").clone(); m.opacity = 0; const r = new THREE.Mesh(ringGeo, m); r.name = `mv-ring${i}`; r.position.set(0.3, 0.074 + i * 0.004, 0.24); g.add(r); return { r, m, ph }; });
  const pad = (r: number) => { const sh = new THREE.Shape(); sh.moveTo(r * 0.12, 0); for (let i = 0; i <= 16; i++) { const a = 0.24 + (i / 16) * (TAU - 0.48); sh.lineTo(Math.cos(a) * r * (1 + 0.03 * Math.sin(a * 4)), Math.sin(a) * r); } sh.closePath(); return round(plate(sh, 0.036, 0.014, 1, 4, `pad${r}`), 0.6); };
  const floats = ([[-0.62, -0.12, 0.33, 0.6, true], [-0.12, -0.42, 0.24, 2.4, false]] as const).map(([x, z, r, ry, flower], i) => { const h = new THREE.Group(); h.name = `mv-lily${i}`; h.position.set(x, 0.062, z); put(h, pad(r), mat("leaf"), { rot: [-Math.PI / 2, 0, ry] });
    if (flower) { const petal = sph(1, 6, 5); for (const [cnt, len, tilt, y, w, ph, col] of [[8, 0.15, 0.42, 0.055, 0.06, 0, "blush"], [6, 0.125, 0.85, 0.075, 0.052, 0.3, "porcelain"]] as const) for (let p = 0; p < cnt; p++) { const a = (p / cnt) * TAU + ph, e = new THREE.Group(); e.rotation.y = a; put(e, petal, mat(col), { at: [0, y + Math.sin(tilt) * len * 0.62, 0.02 + Math.cos(tilt) * len * 0.72], rot: [-tilt, 0, 0], scale: [w, 0.02, len * 0.72] }); h.add(e); }
      put(h, sph(0.042, 10, 7), mat("butter"), { at: [0, 0.115, 0] }); }
    mergeStatic(h); g.add(h); return h; });
  const update = (_k: number, t: number) => { for (const { r, m, ph } of rings) { const u = (t * 0.14 + ph) % 1; r.scale.setScalar(0.08 + 0.52 * u); m.opacity = 0.6 * Math.sin(Math.PI * Math.sqrt(u)); }
    floats.forEach((h, i) => { h.rotation.set(0.025 * Math.sin(t * 0.9 + i * 2), 0.1 * Math.sin(t * 0.23 + i * 1.7), 0.025 * Math.cos(t * 0.8 + i)); h.position.y = 0.064 + 0.006 * Math.sin(t * 1.1 + i * 2); }); };
  update(0, 1.5); return piece("garden-pond", g, { footprint: [3.2, 2.2], height: 0.25, anchors: [] }, update);
}

/* ---------- a layout that works, for the lead and the preview ---------- */
/** Everything on the ground in the default garden; y of all of them is LAWN_Y (the island itself stands at 0). */
export const GROUND: { id: string; make: () => Piece; at: [number, number]; ry: number }[] = [
  { id: "path", make: () => buildPath(), at: [0, 0], ry: 0 },
  { id: "side-path", make: () => buildSteppingStones([[8.35, 13.75], [10, 13.45], [12.6, 13.3], [15.2, 13.9], [16.3, 14.5]]), at: [0, 0], ry: 0 },
  { id: "fence", make: () => buildFence({ points: edgeLine(1.35, 28, 152, 1.9), gate: GATE.at }), at: [0, 0], ry: 0 },
  { id: "gate", make: () => buildGate(), at: GATE.at, ry: GATE.ry },
  { id: "letterbox", make: () => buildLetterbox(), at: [6.95, 17.3], ry: -0.6 },
  { id: "lamp-door", make: () => buildLampPost(), at: [8.2, 12.6], ry: 0 },
  { id: "lamp-gate", make: () => buildLampPost(), at: [GATE.at[0] - 1.95, GATE.at[1] - 0.95], ry: 0 },
  { id: "bench", make: () => buildBench(), at: [17.4, 15.0], ry: -0.75 },
  { id: "pond", make: () => buildPond(), at: [12.4, 15.9], ry: 0.12 },
];

/* ---------- preview ---------- */
export function _demo(house = true): THREE.Group {
  const g = new THREE.Group(), y = LAWN_Y, all: THREE.Group[] = [], add = (p: THREE.Group, x = 0, z = 0, ry = 0, dy = y) => { p.position.set(x, dy, z); p.rotation.y = ry; g.add(p); all.push(p); return p; };
  add(buildIsland(), 0, 0, 0, 0); for (const p of GROUND) add(p.make(), p.at[0], p.at[1], p.ry);
  if (house) { const T = 0.16, w = (x: number, z: number, a: number, d: number) => put(g, rbox(a, 1.05, d, 0.05), mat("cream"), { at: [x, 0.525, z] });
    for (const [a, b, c, d] of HOUSE) put(g, new THREE.BoxGeometry(c - a, 0.12, d - b), mat("oak"), { at: [(a + c) / 2, -0.06, (b + d) / 2], shadow: false });
    w(-16.5, 1.35, T, 20.3); w(16.5, 1.35, T, 20.3); w((-16.5 + 5.1) / 2, 11.5, 21.6, T); w((6.6 + 16.5) / 2, 11.5, 9.9, T); w(11.25, -8.8, 10.5, T); w(-5.25, -8.8, 22.5, T); w(-4.5, 1.35, T, 20.3); w(6, -1.8, T, 14); w(11.2, 5.2, 10.4, T); w(-10.5, 3.4, 12, T);
    put(g, rbox(1.9, 0.08, 0.95, 0.03), mat("stone"), { at: [DOOR[0], 0.0, 11.95] }); }
  g.userData.extras = { lamp: (k: number) => all.forEach((p) => p.userData.extras?.lamp?.(k)) };
  piece("garden-demo", g, { footprint: [0, 0], height: 2, anchors: [] }, (k, t) => all.forEach((p) => p.userData.animate?.(k, t)));
  return g;
}
