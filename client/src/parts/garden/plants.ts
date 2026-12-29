/* Garden plants round the house: trees, bushes, hedges, flowers, grass, mushrooms, stones.

   Every function takes placements and returns one THREE.Group of InstancedMeshes, so hundreds of plants cost a few draw calls.
   How it is made: each kind is built once as one vertex-coloured mesh. Leaf clouds are soft uneven puffs of different size; the
   parts that lie inside another puff are cut away. Colour is baked per point: sunny top, dark underside, darker folds.
   Instance colours tint only the points marked in `aTint` (leaves, petals), never bark, stems or flower centres.
   Wind: `aSway` holds how far a point may move; the vertex shader does the rest, for the picture and for its shadow.
   group.userData.update(t) sets one shared time, so calling it on any one plant group is enough.
   mergeStatic() from the kit must not run over these groups (it drops vertex colours and instances). */
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { C, type ColorName } from "../shared/kit";

/** x, z on the ground; s = size (1 = normal); ry = turn; c = colour variant. ry and small differences are filled in when left out. */
export type Spot = { x: number; z: number; s?: number; ry?: number; c?: number };
export type TreeKind = "round" | "pine" | "blossom" | "birch";
export type FlowerKind = "daisy" | "tulip" | "lavender" | "poppy";
export type PlantGroup = THREE.Group & { userData: { update: (t: number) => void } };

type V3 = [number, number, number];
type Paint = (x: number, y: number, z: number, nx: number, ny: number, nz: number, open: number) => THREE.Color;

/* ------------------------------------------------------------- helpers ---- */
const TAU = Math.PI * 2;
const rng = (seed: number) => { let s = (seed * 2654435761 + 1013904223) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = THREE.MathUtils.lerp;
const pal = (n: ColorName) => new THREE.Color(C[n]);
const blend = (a: ColorName, b: ColorName, k: number) => pal(a).lerp(pal(b), k);
const v3 = (p: V3) => new THREE.Vector3(...p);
type Tones = { dark: THREE.Color; mid: THREE.Color; light: THREE.Color };
const ramp = (t: Tones, v: number) => (v < 0.5 ? t.dark.clone().lerp(t.mid, clamp(v * 2)) : t.mid.clone().lerp(t.light, clamp(v * 2 - 1)));

/* ---------------------------------------------------------------- wind ---- */
const wind = { uGardenTime: { value: 0 } };
const update = (t: number): void => { wind.uGardenTime.value = t; };
/* Leaf clumps, worked out per pixel instead of with triangles: space is filled with round cells (two shifted grids, bent a
   little so that no pattern shows). Each cell shades like a small ball and darkens towards its edge. aLeaf = cells per unit. */
const CELL = /* glsl */ `
vec4 leafCell(vec3 q) {
  q += 0.22 * sin(q.yzx * 2.3 + vec3(0.0, 1.7, 3.1)) + 0.12 * sin(q.zxy * 4.1);
  vec3 a = q - floor(q + 0.5), b = q - floor(q) - 0.5;
  float la = length(a), lb = length(b);
  return vec4(mix(b, a, smoothstep(-0.09, 0.09, lb - la)), min(la, lb));
}`;
const LEAF_POS = /* glsl */ `#include <project_vertex>
#ifdef USE_INSTANCING
  vLeaf = vec4((modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz, aLeaf);
#else
  vLeaf = vec4((modelMatrix * vec4(position, 1.0)).xyz, aLeaf);
#endif`;
const LEAF_PARS = /* glsl */ `
varying vec4 vLeaf;
vec4 leafClump() {
  if (vLeaf.w < 0.1) return vec4(0.0, 0.0, 0.0, 1.0);
  vec4 d = leafCell(vLeaf.xyz * vLeaf.w);
  return vec4(d.xyz * 1.1, mix(1.06, 0.84, smoothstep(0.2, 0.55, d.w)));
}`;
/* aSway: x = how far the point leans with the gusts, y = own flutter, both in units */
const WIND = /* glsl */ `
attribute vec2 aSway;
attribute float aLeaf;
uniform float uGardenTime;
vec3 gardenWind(vec3 p, mat4 m) {
  float place = dot(m[3].xz, vec2(0.37, 0.53)), t = uGardenTime;
  vec3 dir = normalize(transpose(mat3(m)) * vec3(0.86, 0.0, 0.51) + vec3(1e-5));
  float gust = 0.45 + 0.38 * sin(t * 0.9 - place) + 0.17 * sin(t * 2.1 - place * 2.7);
  float own = sin(t * 2.4 + dot(p, vec3(2.3, 1.7, 2.9)) + place * 5.0);
  vec3 o = dir * (aSway.x * gust + aSway.y * own * 0.6) + vec3(0.0, aSway.y * own * 0.55 - aSway.x * gust * 0.08, 0.0);
  // the leaf clumps also swell the outline a little
  if (aLeaf > 0.1) o += normal * (0.11 / aLeaf) * (0.45 - smoothstep(0.2, 0.55, leafCell((m * vec4(p, 1.0)).xyz * aLeaf).w));
  return o;
}`;
const bend = (s: THREE.WebGLProgramParametersWithUniforms): void => {
  Object.assign(s.uniforms, wind);
  s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${CELL}\n${WIND}`).replace("#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
#ifdef USE_INSTANCING
  transformed += gardenWind(position, modelMatrix * instanceMatrix);
#else
  transformed += gardenWind(position, modelMatrix);
#endif`);
};
function plantMaterial(thin: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.9, metalness: 0, side: thin ? THREE.DoubleSide : THREE.FrontSide });
  m.name = thin ? "garden|thin" : "garden|solid";
  m.onBeforeCompile = (s) => {
    bend(s);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aTint;\nvarying vec4 vLeaf;")
      .replace("#include <project_vertex>", LEAF_POS)
      .replace("#include <color_vertex>", "#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n  vColor.rgb = color.rgb * mix(vec3(1.0), instanceColor.rgb, aTint);\n#endif");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${CELL}\n${LEAF_PARS}`)
      .replace("#include <color_fragment>", "#include <color_fragment>\n  vec4 clump = leafClump();\n  diffuseColor.rgb *= clump.w;");
    // blades and petals are lit like the lawn under them, from both sides alike
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>\n${thin ? "  normal = normalize(vNormal);\n" : ""}  normal = normalize(normal + (viewMatrix * vec4(clump.xyz, 0.0)).xyz);`);
  };
  m.customProgramCacheKey = () => `garden-1-${thin}`;
  return m;
}
/** shared by everything in this file */
export const plantMat = plantMaterial(false);
/** petals, blades: drawn from both sides */
export const thinMat = plantMaterial(true);
const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
depthMat.onBeforeCompile = bend;
depthMat.customProgramCacheKey = () => "garden-depth-1";

/* -------------------------------------------------------- mesh builder ---- */
type Sway = (x: number, y: number, z: number) => [number, number];
class Bag {
  p: number[] = []; n: number[] = []; c: number[] = []; t: number[] = []; l: number[] = []; w: number[] = []; i: number[] = [];
  sway: Sway;
  /** leaf clumps per unit for the points that follow, 0 = plain */ leaf = 0;
  constructor(sway: Sway) { this.sway = sway; }
  v(x: number, y: number, z: number, n: V3, c: THREE.Color, tint = 0, w?: [number, number]): number {
    this.p.push(x, y, z); this.n.push(...n); this.c.push(c.r, c.g, c.b); this.t.push(tint); this.l.push(this.leaf); this.w.push(...(w ?? this.sway(x, y, z)));
    return this.p.length / 3 - 1;
  }
  tri(...k: number[]) { this.i.push(...k); }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute("position", f(this.p, 3)); g.setAttribute("normal", f(this.n, 3)); g.setAttribute("color", f(this.c, 3));
    g.setAttribute("aTint", f(this.t, 1)); g.setAttribute("aLeaf", f(this.l, 1)); g.setAttribute("aSway", f(this.w, 2)); g.setIndex(this.i);
    return g;
  }
}
const built = new Map<string, THREE.BufferGeometry>();
const once = (k: string, make: () => THREE.BufferGeometry) => { let g = built.get(k); if (!g) built.set(k, (g = make())); return g; };
const balls = new Map<number, { p: V3[]; i: number[] }>();
/** even ball of 20 (d + 1)² triangles */
function ball(d: number) {
  let b = balls.get(d);
  if (!b) {
    const g = new THREE.IcosahedronGeometry(1, d); g.deleteAttribute("normal"); g.deleteAttribute("uv");
    const m = mergeVertices(g, 1e-4), a = m.attributes.position!;
    balls.set(d, (b = { p: Array.from({ length: a.count }, (_, k) => new THREE.Vector3().fromBufferAttribute(a, k).normalize().toArray() as V3), i: [...m.index!.array] }));
  }
  return b;
}

/** One leaf cloud: centre, radii, roundness of its underside (1 = ball, 0.6 = flat), lumps. */
interface Puff { c: V3; r: V3; d: number; under?: number; lump?: number; /** number of bulges */ n?: number; seed?: number; rot?: number }
type Shape = (nx: number, ny: number, nz: number) => [number, number, number, number];
/** the cloud's surface in a direction: x, y, z and how far out the bulge is (0 = valley, 1 = crest) */
function puffShape(b: Puff): Shape {
  const rnd = rng(b.seed ?? Math.round(b.c[0] * 31 + b.c[1] * 57 + b.c[2] * 91 + 7)), amp = b.lump ?? 0.2, under = b.under ?? 0.72, N = b.n ?? 9, spin = rnd() * TAU, wide = 3.4 / Math.sqrt(N);
  const caps = Array.from({ length: N }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / N, a = spin + i * 2.39996 + (rnd() - 0.5) * 0.6, h = Math.sqrt(1 - y * y); return [Math.cos(a) * h, y, Math.sin(a) * h, wide * (0.92 + rnd() * 0.22)] as const; });
  return (nx, ny, nz) => {
    // round bulges side by side, melted together in the valleys
    let sum = 0; for (const [x, y, z, w] of caps) { const d = Math.acos(clamp(nx * x + ny * y + nz * z, -1, 1)) / w; sum += Math.exp(-7 * d * d); }
    const crest = clamp(1 + Math.log(sum + 1e-6) / 7, 0, 1.15), q = 1 + amp * (crest - 0.8), yk = lerp(under, 1, smooth(-0.7, 0.45, ny));
    return [b.c[0] + b.r[0] * nx * q, b.c[1] + b.r[1] * ny * q * yk, b.c[2] + b.r[2] * nz * q, crest];
  };
}
/** rough signed distance to a puff, below 0 inside */
const within = (b: Puff, x: number, y: number, z: number) => {
  const py = y - b.c[1], ry = b.r[1] * (py < 0 ? lerp(b.under ?? 0.72, 1, 0.3) : 1);
  return (Math.hypot((x - b.c[0]) / b.r[0], py / ry, (z - b.c[2]) / b.r[2]) - 1) * Math.min(b.r[0], ry, b.r[2]);
};
/** Leaf clouds, cut where they enter each other. `fold` = how far the shade of a neighbour reaches. */
function puffs(bag: Bag, list: Puff[], paint: Paint, tint = 1, fold = 0.32, floor = -1e9) {
  const e = 0.06, a = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), up = new THREE.Vector3();
  list.forEach((b, bi) => {
    const s = puffShape(b), { p, i } = ball(b.d), others = list.filter((_, k) => k !== bi), id: number[] = [], hid: boolean[] = [];
    const at = (d: THREE.Vector3, o: THREE.Vector3, k: number) => { const q = d.clone().addScaledVector(o, k).normalize(); const [x, y, z] = s(q.x, q.y, q.z); return new THREE.Vector3(x, y, z); };
    for (const n of p) {
      a.set(...n); up.set(0, Math.abs(a.y) > 0.9 ? 0 : 1, Math.abs(a.y) > 0.9 ? 1 : 0); t1.crossVectors(up, a).normalize(); t2.crossVectors(a, t1);
      const u = at(a, t1, e).sub(at(a, t1, -e)), w = at(a, t2, e).sub(at(a, t2, -e)), q = u.cross(w).normalize(), [x, y, z, crest] = s(...n);
      let near = 1e3, open = lerp(0.62, 1, smooth(0.62, 0.98, crest));
      for (const o of others) { const d = within(o, x, y, z); near = Math.min(near, d); open *= lerp(1, smooth(-0.05, fold, d), clamp(o.r[0] / b.r[0], 0.45, 1)); }
      hid.push(near < -0.07 || y < floor); id.push(bag.v(x, y, z, [q.x, q.y, q.z], paint(x, y, z, q.x, q.y, q.z, open), tint));
    }
    for (let k = 0; k < i.length; k += 3) { const [x, y, z] = [i[k]!, i[k + 1]!, i[k + 2]!]; if (!(hid[x] && hid[y] && hid[z])) bag.tri(id[x]!, id[y]!, id[z]!); }
  });
}
/** Skin over a surface at(u, v), u once round, v along `rows` from the top down the outside: skirts, caps, cups. close = that end of the rows is one point. */
function skin(bag: Bag, at: (a: number, v: number) => V3, seg: number, rows: number[], paint: Paint, tint = 1, closeA = false, closeB = false) {
  const e = 0.02, P3 = (a: number, v: number) => v3(at(a, v)), ids: number[][] = [], lo = rows[0]!, hi = rows[rows.length - 1]!;
  rows.forEach((v, r) => {
    const row: number[] = [], one = (closeA && r === 0) || (closeB && r === rows.length - 1);
    for (let j = 0; j < (one ? 1 : seg); j++) {
      const a = (j / seg) * TAU, [x, y, z] = at(a, v), n = new THREE.Vector3();
      if (one) { n.set(0, v === lo ? at(0, hi)[1] < y ? 1 : -1 : at(0, lo)[1] < y ? 1 : -1, 0); }
      else n.crossVectors(P3(a, Math.min(v + e, hi)).sub(P3(a, Math.max(v - e, lo))), P3(a + 0.03, v).sub(P3(a - 0.03, v))).normalize().multiplyScalar(-1);
      row.push(bag.v(x, y, z, [n.x, n.y, n.z], paint(x, y, z, n.x, n.y, n.z, 1), tint));
    }
    ids.push(row);
  });
  for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < seg; j++) {
    const A = ids[r]!, B = ids[r + 1]!, k = (j + 1) % seg;
    if (A.length === 1) bag.tri(A[0]!, B[k]!, B[j]!); else if (B.length === 1) bag.tri(A[j]!, A[k]!, B[0]!); else bag.tri(A[j]!, A[k]!, B[j]!, A[k]!, B[k]!, B[j]!);
  }
}
/** smooth line through [radius, y] points, v = point number */
const profile = (pts: [number, number][]) => { const c = new THREE.CatmullRomCurve3(pts.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, "catmullrom", 0.5), o = new THREE.Vector3(); return (v: number): [number, number] => { c.getPoint(clamp(v / (pts.length - 1)), o); return [o.x, o.y]; }; };
type Frame = { o: THREE.Vector3; x: THREE.Vector3; y: THREE.Vector3; z: THREE.Vector3 };
/** little frame at a point whose up is `n`, turned by `spin` */
function frame(o: V3, n: V3, spin = 0): Frame {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v3(n).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin));
  return { o: v3(o), x: new THREE.Vector3(1, 0, 0).applyQuaternion(q), y: new THREE.Vector3(0, 1, 0).applyQuaternion(q), z: new THREE.Vector3(0, 0, 1).applyQuaternion(q) };
}
const inside = (f: Frame, x: number, y: number, z: number) => f.o.clone().addScaledVector(f.x, x).addScaledVector(f.y, y).addScaledVector(f.z, z);
/** Open flower lying in a frame: `petals` rounded petals of length r (3 triangles each) and a middle (4). */
function bloom(bag: Bag, f: Frame, r: number, petals: number, col: THREE.Color, mid: THREE.Color | null, tint = 1, cup = 0.16, w?: [number, number]) {
  const put = (a: number, k: number, y: number, c: THREE.Color, t: number, lift = 0.45) => {
    const p = inside(f, Math.cos(a) * r * k, y * r, Math.sin(a) * r * k), n = f.y.clone().addScaledVector(f.x, Math.cos(a) * lift).addScaledVector(f.z, Math.sin(a) * lift).normalize();
    return bag.v(p.x, p.y, p.z, [n.x, n.y, n.z], c, t, w);
  };
  const deep = col.clone().multiplyScalar(0.82), g = TAU / petals;
  for (let i = 0; i < petals; i++) {
    const a = i * g, A = put(a, 0.08, 0.02, deep, tint), B = put(a - g * 0.45, 0.66, cup, col, tint), D = put(a + g * 0.45, 0.66, cup, col, tint), F = put(a - g * 0.24, 1, cup * 1.15, col, tint), G = put(a + g * 0.24, 1, cup * 1.15, col, tint);
    bag.tri(A, D, B, B, D, F, D, G, F);
  }
  if (mid) { const R = Array.from({ length: 6 }, (_, i) => put((i / 6) * TAU, 0.29, 0.17, mid, 0, 0.7)); for (let i = 1; i < 5; i++) bag.tri(R[0]!, R[i + 1]!, R[i]!); }
}
/** Flowers sitting on leaf clouds, spread evenly over what the sun reaches. */
function sprinkle(bag: Bag, list: Puff[], count: number, r: number, petals: number, col: THREE.Color, mid: THREE.Color | null, tint: number, seed = 3) {
  const rnd = rng(seed), pts: { p: V3; n: V3 }[] = [];
  list.forEach((b, bi) => { const s = puffShape(b), rest = list.filter((_, k) => k !== bi); for (let i = 0; i < 60; i++) { const y = 0.95 - 1.1 * rnd(), a = rnd() * TAU, h = Math.sqrt(1 - y * y), n: V3 = [Math.cos(a) * h, y, Math.sin(a) * h], [px, py, pz] = s(...n); if (!rest.some((o) => within(o, px, py, pz) < r)) pts.push({ p: [px, py, pz], n }); } });
  const got: typeof pts = []; // farthest point first: no two sit together
  while (got.length < count && pts.length) { let best = pts[0]!, bd = -1; for (const q of pts) { const d = got.length ? Math.min(...got.map((g) => Math.hypot(g.p[0] - q.p[0], g.p[1] - q.p[1], g.p[2] - q.p[2]))) : q.p[1]; if (d > bd) { bd = d; best = q; } } got.push(best); }
  got.forEach(({ p, n }) => bloom(bag, frame([p[0] + n[0] * r * 0.25, p[1] + n[1] * r * 0.25, p[2] + n[2] * r * 0.25], n, rnd() * TAU), r * (0.85 + rnd() * 0.3), petals, col, mid, tint));
}
/** Tapered round limb through points with a radius at each point: [x, y, z, r]. */
function limb(bag: Bag, pts: [number, number, number, number][], steps: number, sides: number, paint: Paint, lobes = 0) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), rows: number[][] = [], n = pts.length - 1;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps, c = curve.getPoint(f), t = curve.getTangent(f), k = Math.min(n - 1, Math.floor(f * n)), r = lerp(pts[k]![3], pts[k + 1]![3], smooth(0, 1, f * n - k)), row: number[] = [];
    const X = new THREE.Vector3(1, 0, 0).addScaledVector(t, -t.x).normalize(), Z = new THREE.Vector3().crossVectors(X, t).normalize();
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU, q = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(Z, Math.sin(a)), rr = r * (1 + (lobes && i === 0 ? 0.16 * Math.cos(a * lobes) : 0));
      const x = c.x + q.x * rr, y = c.y + q.y * rr, z = c.z + q.z * rr; row.push(bag.v(x, i === 0 && lobes ? -0.05 : y, z, [q.x, q.y, q.z], paint(x, y, z, q.x, q.y, q.z, 1)));
    }
    rows.push(row);
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < sides; j++) { const a = rows[i]![j]!, b = rows[i]![(j + 1) % sides]!, c = rows[i + 1]![j]!, d = rows[i + 1]![(j + 1) % sides]!; bag.tri(a, c, b, b, c, d); }
}

/* ---------------------------------------------------------- instancing ---- */
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), K = new THREE.Color();
const hash = (s: Spot, k: number) => rng(Math.round(s.x * 131 + 7e3) * 73 + Math.round(s.z * 131 + 7e3) * 179 + k * 977)();
interface Plant { geo: THREE.BufferGeometry; thin?: boolean; shadow?: boolean; tints: THREE.Color[]; /** how much hue and light differ between neighbours */ vary?: number; /** height differs, leans */ loose?: number; /** number of the first tint */ first?: number }
function plantGroup(name: string, spots: Spot[], plants: Plant[], pick: (s: Spot, i: number) => number = () => 0): PlantGroup {
  const g = new THREE.Group(); g.name = name;
  plants.forEach((pl, k) => {
    const mine = spots.filter((s, i) => pick(s, i) === k); if (!mine.length) return;
    const m = new THREE.InstancedMesh(pl.geo, pl.thin ? thinMat : plantMat, mine.length), loose = pl.loose ?? 1, vary = pl.vary ?? 1;
    mine.forEach((s, i) => {
      const size = s.s ?? lerp(1 - 0.09 * loose, 1 + 0.09 * loose, hash(s, 1));
      Q.setFromEuler(E.set((hash(s, 5) - 0.5) * 0.07 * loose, s.ry ?? hash(s, 2) * TAU, (hash(s, 6) - 0.5) * 0.07 * loose, "YXZ"));
      m.setMatrixAt(i, M.compose(P.set(s.x, 0, s.z), Q, S.set(size, size * lerp(1 - 0.06 * loose, 1 + 0.06 * loose, hash(s, 3)), size)));
      K.copy(pl.tints[(s.c === undefined ? Math.floor(hash(s, 4) * pl.tints.length) : Math.max(0, s.c - (pl.first ?? 0))) % pl.tints.length]!);
      const l = 1 + (hash(s, 7) - 0.5) * 0.12 * vary, h = (hash(s, 8) - 0.5) * 0.1 * vary; K.setRGB(K.r * l * (1 + h), K.g * l, K.b * l * (1 - h));
      m.setColorAt(i, K);
    });
    m.instanceMatrix.needsUpdate = true; m.castShadow = pl.shadow ?? true; m.receiveShadow = true; m.customDepthMaterial = depthMat;
    m.computeBoundingSphere(); m.name = `${name}-${k}`; g.add(m);
  });
  g.userData.update = update;
  return g as PlantGroup;
}
const rgb = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b);
const WHITE = rgb(1, 1, 1);
/** tints for greens: as painted, warm and light, cool, deep */
const GREENS = [WHITE, rgb(1.16, 1.06, 0.82), rgb(0.82, 0.96, 1.02), rgb(0.88, 0.9, 0.86)];

/* --------------------------------------------------------------- trees ---- */
const GREEN: Tones = { dark: blend("leafDark", "pine", 0.25).multiplyScalar(0.72), mid: blend("leafDark", "leaf", 0.6), light: blend("leaf", "butter", 0.2).multiplyScalar(1.12) };
const PINE: Tones = { dark: blend("leafDark", "pine", 0.5).multiplyScalar(0.5), mid: blend("pine", "leafDark", 0.55).multiplyScalar(0.82), light: blend("pine", "leaf", 0.6).lerp(pal("butter"), 0.1) };
const PINK: Tones = { dark: blend("rose", "lilac", 0.3).multiplyScalar(0.86), mid: blend("blush", "rose", 0.28), light: blend("blush", "cream", 0.5) };
const LIME: Tones = { dark: blend("leaf", "leafDark", 0.6).multiplyScalar(0.9), mid: blend("leaf", "butter", 0.18), light: blend("leaf", "butter", 0.46).multiplyScalar(1.12) };
/** gradient: sunny top, dark underside, darker where clouds meet */
const leafy = (t: Tones, y0: number, y1: number, own = 0.5): Paint => (_x, y, _z, _nx, ny, _nz, open) => {
  const sun = 0.5 + 0.5 * ny, high = clamp((y - y0) / (y1 - y0));
  return ramp(t, clamp(own * sun * sun + (1.02 - own) * high + 0.02) * (0.38 + 0.62 * open));
};
const bark = (dark: THREE.Color, light: THREE.Color, top: number): Paint => (_x, y, _z, nx, ny) =>
  dark.clone().lerp(light, clamp(0.55 + 0.25 * ny + 0.2 * nx + 0.3 * smooth(0, 0.4, y) - 0.95 * smooth(top * 0.55, top, y)));
const WOOD = () => bark(blend("walnut", "soil", 0.6), blend("honey", "walnut", 0.35), 1.7);
const treeSway = (h: number, lean: number, flutter: number): Sway => (_x, y) => { const k = clamp(y / h, 0, 1.2); return [lean * Math.pow(k, 1.7), flutter * smooth(0.3, 0.7, k)]; };

const roundTree = (v: number) => once(`round${v}`, () => {
  const bag = new Bag(treeSway(3.2, 0.11, 0.012));
  const list: Puff[] = v === 0
    ? [{ c: [0.2, 2.34, -0.05], r: [1.04, 0.88, 0.98], d: 3 }, { c: [-0.82, 1.92, 0.18], r: [0.72, 0.6, 0.7], d: 2 }, { c: [0.86, 1.78, 0.42], r: [0.62, 0.5, 0.6], d: 2 }]
    : [{ c: [-0.12, 2.3, 0.02], r: [0.96, 0.9, 0.96], d: 3 }, { c: [0.84, 2.02, -0.2], r: [0.76, 0.64, 0.74], d: 2 }, { c: [-0.66, 1.72, 0.5], r: [0.58, 0.46, 0.56], d: 2 }];
  const pt = leafy(GREEN, 1.35, 3.3);
  bag.leaf = 1.45; puffs(bag, list, pt); bag.leaf = 0;
  const k = v ? -1 : 1;
  limb(bag, [[-0.1 * k, 0, 0, 0.27], [-0.05 * k, 0.32, 0, 0.155], [0.06 * k, 0.95, 0.02, 0.125], [0.12 * k, 1.75, 0, 0.1]], 4, 7, WOOD(), 3);
  limb(bag, [[0.02 * k, 0.95, 0.02, 0.08], [-0.3 * k, 1.3, 0.1, 0.07], [-0.62 * k, 1.7, 0.18, 0.055]], 2, 4, WOOD());
  return bag.build();
});

const pineTree = () => once("pine", () => {
  const bag = new Bag(treeSway(3.6, 0.09, 0.006)), L = 6, seg = 24;
  const line = profile([[0, 1.02], [0.1, 0.95], [0.29, 0.68], [0.6, 0.33], [0.92, 0.08], [0.985, -0.05], [0.8, -0.1], [0.3, 0.04]]);
  // three skirts of soft boughs, each a little off centre
  const tiers = [{ x: 0, z: 0, y: 0.68, h: 1.35, r: 1.14, tilt: 0.02, spin: 0 }, { x: 0.05, z: 0.01, y: 1.5, h: 1.25, r: 0.9, tilt: -0.05, spin: 0.5 }, { x: 0.12, z: 0, y: 2.3, h: 1.28, r: 0.64, tilt: -0.09, spin: 0.2 }];
  bag.leaf = 1.9;
  tiers.forEach((t, k) => {
    const puff = (a: number) => Math.pow(Math.abs(Math.sin((a * L) / 2)), 0.85);
    const at = (a: number, v: number): V3 => {
      const [r, y] = line(v), out = Math.pow(clamp(v / 4.4), 1.4) * (1 - 0.6 * smooth(5.6, 7, v)), sc = puff(a) - 0.55, rr = r * t.r * (1 + 0.17 * out * sc), x = Math.cos(a + t.spin) * rr, z = Math.sin(a + t.spin) * rr, yy = y * t.h - (0.13 * sc + 0.03 * Math.sin(a * 2 + k)) * out * t.h;
      return [t.x + x - yy * t.tilt, t.y + yy + x * t.tilt, t.z + z];
    };
    const paint: Paint = (x, y, z, _nx, ny) => { const u = clamp((y - t.y) / t.h), sc = puff(Math.atan2(z - t.z, x - t.x) - t.spin); return ramp(PINE, ny < -0.25 ? 0 : clamp(0.24 + 0.5 * sc * (1 - u) + 0.2 * ny + k * 0.07 - (k < 2 ? 0.45 * smooth(0.3, 0.62, u) : -0.25 * u))); };
    skin(bag, at, seg, k === 2 ? [0, 1, 2, 3, 4.4, 5.3, 7] : [2, 3, 4.4, 5.3, 7], paint, 1, k === 2);
  });
  bag.leaf = 0;
  limb(bag, [[0, 0, 0, 0.25], [0, 0.3, 0, 0.16], [0, 0.95, 0, 0.13]], 2, 7, bark(blend("walnut", "soil", 0.7), blend("honey", "walnut", 0.6), 0.95), 3);
  return bag.build();
});
const blossomTree = () => once("blossom", () => {
  const bag = new Bag(treeSway(2.8, 0.1, 0.012)), rnd = rng(8);
  const list: Puff[] = [{ c: [0.12, 2.06, -0.08], r: [0.94, 0.7, 0.88], d: 3 }, { c: [-0.84, 1.74, 0.16], r: [0.64, 0.5, 0.6], d: 2 }, { c: [0.8, 1.62, 0.34], r: [0.52, 0.42, 0.5], d: 1, lump: 0.06 }];
  bag.leaf = 1.7; puffs(bag, list, leafy(PINK, 1.2, 2.75)); bag.leaf = 0;
  sprinkle(bag, list, 4, 0.15, 5, pal("porcelain"), pal("butter"), 0, 4);
  const wood = bark(blend("walnut", "soil", 0.75), blend("walnut", "honey", 0.3), 1.6);
  limb(bag, [[0.06, 0, 0, 0.24], [0.0, 0.3, 0, 0.14], [-0.14, 0.72, 0.03, 0.115], [-0.6, 1.5, 0.12, 0.07]], 4, 6, wood, 3);
  limb(bag, [[-0.1, 0.62, 0.02, 0.09], [0.16, 1.0, 0.04, 0.085], [0.32, 1.6, 0.06, 0.07]], 2, 4, wood);
  // petals on the grass
  for (let i = 0; i < 6; i++) { const a = i * 2.4 + rnd(), r = 0.55 + rnd() * 0.85, f = frame([Math.cos(a) * r, 0.022, Math.sin(a) * r + 0.15], [rnd() * 0.2 - 0.1, 1, rnd() * 0.2 - 0.1], rnd() * TAU), c = i % 3 ? PINK.mid : PINK.light, q = (x: number, z: number) => { const p = inside(f, x, 0, z); return bag.v(p.x, p.y, p.z, [0, 1, 0], c, 1, [0, 0]); }; const A = q(-0.07, 0), B = q(0.01, 0.05), D = q(0.075, 0), E2 = q(0.01, -0.05); bag.tri(A, B, D, A, D, E2); }
  return bag.build();
});
const birchTree = () => once("birch", () => {
  const bag = new Bag(treeSway(3.4, 0.16, 0.02));
  const list: Puff[] = [{ c: [0.1, 2.8, -0.08], r: [0.66, 0.6, 0.64], d: 2, under: 0.9 }, { c: [-0.46, 2.3, 0.16], r: [0.62, 0.54, 0.58], d: 2, under: 0.85 }, { c: [0.54, 2.12, 0.02], r: [0.58, 0.5, 0.56], d: 2, under: 0.85 }, { c: [0.06, 1.82, 0.4], r: [0.4, 0.34, 0.38], d: 1, lump: 0.05, under: 0.9 }];
  bag.leaf = 2.1; puffs(bag, list, leafy(LIME, 1.7, 3.3)); bag.leaf = 0;
  const pale: Paint = (_x, y, _z, nx, ny) => blend("sand", "stone", 0.6).lerp(pal("cream"), clamp(0.5 + 0.3 * nx + 0.2 * ny + 0.3 * smooth(0, 0.3, y) - 0.5 * smooth(1.6, 2.5, y)));
  limb(bag, [[0.04, 0, 0, 0.13], [0.02, 0.5, 0, 0.085], [0.0, 1.5, 0, 0.07], [0.12, 2.8, -0.04, 0.045]], 4, 5, pale);
  limb(bag, [[0.1, 0, 0.05, 0.1], [0.2, 0.6, 0.06, 0.07], [0.42, 1.4, 0.08, 0.058], [0.62, 2.1, 0.1, 0.04]], 3, 4, pale);
  limb(bag, [[0.0, 1.05, 0, 0.055], [-0.22, 1.5, 0.06, 0.05], [-0.42, 2.0, 0.1, 0.04]], 1, 4, pale);
  // dark marks in the bark, a third of the way round
  const ink = blend("charcoal", "soil", 0.4);
  for (const [x, y, z, r, a] of [[0.03, 0.42, 0, 0.094, 0.5], [0.01, 0.8, 0, 0.084, 1.9], [0, 1.2, 0, 0.078, 0.9], [0.005, 1.55, 0, 0.074, 2.2], [0.24, 0.74, 0.065, 0.072, 0.7], [0.36, 1.18, 0.075, 0.066, 1.6]] as const) {
    const q = (d: number, dy: number, k: number) => bag.v(x + Math.cos(a + d) * r * k, y + dy, z + Math.sin(a + d) * r * k, [Math.cos(a + d), 0, Math.sin(a + d)], ink);
    const A = q(-0.75, 0, 0.98), B = q(0, 0.024, 1.05), D = q(0.75, 0.008, 0.98), F = q(0, -0.024, 1.05); bag.tri(A, B, F, B, D, F);
  }
  return bag.build();
});

/** round 3.2 high, pine 3.6, blossom 2.8, birch 3.4 at s = 1. c: 0 as painted, 1 warm, 2 cool, 3 deep. */
export function trees(spots: Spot[], kind: TreeKind): PlantGroup {
  const name = `trees-${kind}`;
  if (kind === "pine") return plantGroup(name, spots, [{ geo: pineTree(), tints: GREENS }]);
  if (kind === "blossom") return plantGroup(name, spots, [{ geo: blossomTree(), tints: [WHITE, rgb(1.04, 1.05, 1.06), rgb(1.0, 0.9, 1.08), rgb(1.05, 0.94, 0.9)], vary: 0.6 }]);
  if (kind === "birch") return plantGroup(name, spots, [{ geo: birchTree(), tints: [WHITE, rgb(1.12, 0.98, 0.8), rgb(0.9, 1, 0.95), rgb(0.86, 0.94, 0.86)] }]);
  return plantGroup(name, spots, [{ geo: roundTree(0), tints: GREENS }, { geo: roundTree(1), tints: GREENS }], (_, i) => i % 2);
}

/* -------------------------------------------------- bushes and hedges ---- */
const bushSway: Sway = (_x, y) => [0.035 * smooth(0, 0.7, y), 0.008 * smooth(0.1, 0.5, y)];
const bush = (v: number, flowers: boolean) => once(`bush${v}${flowers}`, () => {
  const bag = new Bag(bushSway);
  const list: Puff[] = v === 0
    ? [{ c: [0.06, 0.34, -0.04], r: [0.46, 0.4, 0.44], d: 2 }, { c: [-0.42, 0.22, 0.08], r: [0.34, 0.28, 0.33], d: 2 }, { c: [0.42, 0.2, 0.16], r: [0.3, 0.25, 0.3], d: 1, lump: 0.08 }, { c: [0.02, 0.17, 0.38], r: [0.27, 0.21, 0.24], d: 1, lump: 0.08 }]
    : [{ c: [-0.14, 0.3, -0.02], r: [0.42, 0.34, 0.4], d: 2 }, { c: [0.32, 0.24, 0.04], r: [0.38, 0.29, 0.36], d: 2 }, { c: [-0.5, 0.17, 0.16], r: [0.27, 0.21, 0.26], d: 1, lump: 0.08 }];
  bag.leaf = 2.7; puffs(bag, list, leafy(flowers ? { ...GREEN, mid: blend("leafDark", "leaf", 0.4) } : GREEN, 0, 0.72), flowers ? 0 : 1, 0.16, -0.02); bag.leaf = 0;
  if (flowers) sprinkle(bag, list, 9, 0.095, 5, pal("porcelain"), pal("butter"), 1, 6 + v);
  return bag.build();
});
/** petal colours: porcelain, blush, rose, butter, lilac, apricot */
const PETALS = [pal("porcelain"), blend("blush", "cream", 0.15), pal("rose"), pal("butter"), pal("lilac"), pal("apricot")];
/** Low bushes, 0.6 to 0.8 high, 1.3 to 1.5 wide at s = 1. c: 0 to 3 greens, 4 to 9 with flowers in white, blush, rose, butter, lilac, apricot. Left out: a mix. */
export function bushes(spots: Spot[]): PlantGroup {
  const all = spots.map((s) => ({ ...s, c: s.c ?? Math.floor(hash(s, 9) * 8) })), kind = (s: Spot, i: number) => (s.c! > 3 ? 2 : 0) + (i % 2);
  return plantGroup("bushes", all, [0, 1, 2, 3].map((k) => ({ geo: bush(k % 2, k > 1), thin: k > 1, tints: k > 1 ? PETALS : GREENS, vary: k > 1 ? 0.3 : 1, first: k > 1 ? 4 : 0 })), kind);
}
/** One soft hedge from a to b, h high and about 0.8 h + 0.05 wide, ends included. No gaps at any length. `c` as in trees. */
export function hedge(from: [number, number], to: [number, number], h = 0.7, c = 0): PlantGroup { return hedges([{ from, to }], h, c); }
/** Several hedge runs in one draw call; runs that share a corner grow into each other. */
export function hedges(runs: { from: [number, number]; to: [number, number] }[], h = 0.7, c = 0): PlantGroup {
  const bag = new Bag((_x, y) => [0.022 * smooth(0, h, y), 0.005 * smooth(0.1, h, y)]), w = h * 0.4 + 0.025, paint = leafy({ ...GREEN, light: GREEN.mid.clone().lerp(GREEN.light, 0.8) }, 0, h * 1.05, 0.42), tint = GREENS[c % GREENS.length]!, tinted: Paint = (...a) => paint(...a).multiply(tint);
  bag.leaf = 2.5;
  // half section from the ground at one side over the top to the other side
  const cross = profile([[-0.9, -0.02], [-1.04, 0.3], [-0.98, 0.72], [-0.6, 0.98], [0, 1.03], [0.6, 0.98], [0.98, 0.72], [1.04, 0.3], [0.9, -0.02]]), n = 9;
  for (const { from, to } of runs) {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1e-3, ux = (to[0] - from[0]) / len, uz = (to[1] - from[1]) / len, body = Math.max(len - w * 1.2, 0.02), m = Math.max(1, Math.round(body / 0.2)), ends = [0, 0.3, 0.62, 0.88], rows: number[][] = [];
    // stations along the run: a rounded end, the body, a rounded end. f = size of the section there
    const st: { d: number; f: number }[] = [];
    for (const q of ends) st.push({ d: w * 0.6 * (q - 1), f: Math.sqrt(1 - (1 - q) * (1 - q)) });
    for (let i = 0; i <= m; i++) st.push({ d: (body * i) / m, f: 1 });
    for (const q of [...ends].reverse()) st.push({ d: body + w * 0.6 * (1 - q), f: Math.sqrt(1 - (1 - q) * (1 - q)) });
    const at = (d: number, f: number, v: number): THREE.Vector3 => {
      const [cx, cy] = cross(v), x0 = from[0] + ux * (d + w * 0.6), z0 = from[1] + uz * (d + w * 0.6), wob = 1 + 0.05 * Math.sin((x0 + z0) * 2.1) + 0.035 * Math.sin((x0 - z0) * 4.7 + v), ff = f, hh = lerp(0.72, 1, f);
      return new THREE.Vector3(x0 - uz * cx * w * ff * wob, cy * h * hh * (1 + 0.04 * Math.sin((x0 * 1.3 - z0) * 2.7)), z0 + ux * cx * w * ff * wob);
    };
    st.forEach(({ d, f }, si) => {
      const a = st[Math.max(0, si - 1)]!, b = st[Math.min(st.length - 1, si + 1)]!, row: number[] = [];
      for (let j = 0; j < n; j++) {
        const p = at(d, f, j), du = at(b.d, b.f, j).sub(at(a.d, a.f, j)), dv = at(d, f, Math.min(n - 1, j + 0.2)).sub(at(d, f, Math.max(0, j - 0.2))), q = f ? dv.cross(du).normalize() : new THREE.Vector3(si ? ux : -ux, 0.25, si ? uz : -uz).normalize();
        row.push(bag.v(p.x, p.y, p.z, [q.x, q.y, q.z], tinted(p.x, p.y, p.z, q.x, q.y, q.z, 1)));
      }
      rows.push(row);
    });
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const [A, B, D, F] = [rows[i]![j]!, rows[i + 1]![j]!, rows[i]![j + 1]!, rows[i + 1]![j + 1]!]; bag.tri(A, D, B, B, D, F); }
  }
  const g = new THREE.Group(), mesh = new THREE.Mesh(bag.build(), plantMat); g.name = "hedge";
  mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depthMat; g.add(mesh); g.userData.update = update;
  return g as PlantGroup;
}

/* ------------------------------------------------- flowers and grass ---- */
const STEM = { lo: blend("leafDark", "leaf", 0.35), hi: blend("leaf", "butter", 0.18) };
const herb = (h: number): Sway => (_x, y) => { const k = clamp(y / h, 0, 1.2); return [0.045 * k * k, 0.006 * k]; };
/** curved blade: 2 quads and a tip (5 triangles), or 1 quad and a tip (3) */
function blade(bag: Bag, o: V3, dir: number, len: number, wide: number, out: number, quads: 1 | 2, lo: THREE.Color, hi: THREE.Color, tint = 0) {
  const dx = Math.cos(dir), dz = Math.sin(dir), row = (u: number, k: number) => { const r = out * len * u * u, y = len * u * (1 - 0.35 * out * u * u), x = o[0] + dx * r, z = o[2] + dz * r, c = lo.clone().lerp(hi, smooth(0, 1, u)), n: V3 = v3([dx * 0.14, 1, dz * 0.14]).normalize().toArray(); return k ? [bag.v(x - dz * wide * k, o[1] + y, z + dx * wide * k, n, c, tint), bag.v(x + dz * wide * k, o[1] + y, z - dx * wide * k, n, c, tint)] : [bag.v(x, o[1] + y, z, n, c, tint)]; };
  const R = quads === 2 ? [row(0, 0.6), row(0.42, 1), row(0.78, 0.68), row(1, 0)] : [row(0, 0.55), row(0.55, 1), row(1, 0)];
  for (let i = 0; i < R.length - 1; i++) { const [a, b] = R[i]!, [c, d] = R[i + 1]!; if (d === undefined) bag.tri(a!, b!, c!); else bag.tri(a!, b!, c!, b!, d, c!); }
}
/** flat stem from the ground to p (2 triangles) */
function stem(bag: Bag, a: V3, b: V3, w = 0.011) {
  const n: V3 = [0, 1, 0], v = (p: V3, s: number, c: THREE.Color) => bag.v(p[0] + s * w * 0.8, p[1], p[2] - s * w * 0.6, n, c), A = v(a, -1, STEM.lo), B = v(a, 1, STEM.lo), D = v(b, -1, STEM.hi), F = v(b, 1, STEM.hi);
  bag.tri(A, B, D, B, F, D);
}
/** heads of a clump: one in the middle, the rest round it, each leaning outwards */
const heads = (count: number, spread: number, h: number, seed: number) => { const r = rng(seed); return Array.from({ length: count }, (_, i) => { const a = (i / (count - 1)) * TAU + (r() - 0.5) * 0.5, k = i === 0 ? 0.12 : 0.85 + r() * 0.3; return { x: Math.cos(a) * spread * k, z: Math.sin(a) * spread * k, a, y: h * (i === 0 ? 1 : 0.72 + r() * 0.2), out: i === 0 ? 0.1 : 1, r: r() }; }); };
const clump = (kind: FlowerKind) => once(`flower-${kind}`, () => {
  const high = { daisy: 0.32, tulip: 0.42, lavender: 0.45, poppy: 0.38 }[kind], bag = new Bag(herb(high)), rnd = rng(12);
  const ring = (count: number, len: number, w: number, out: number, quads: 1 | 2, r0 = 0.04) => { for (let i = 0; i < count; i++) { const a = ((i + 0.5) / count) * TAU + (rnd() - 0.5) * 0.4; blade(bag, [Math.cos(a) * r0, 0, Math.sin(a) * r0], a, len * (0.85 + rnd() * 0.3), w, out, quads, STEM.lo, STEM.hi); } };
  if (kind === "daisy") {
    for (const f of heads(6, 0.18, high, 4)) { const o: V3 = [f.x, f.y, f.z]; stem(bag, [f.x * 0.25, 0, f.z * 0.25], o); bloom(bag, frame(o, [Math.cos(f.a) * 0.45 * f.out, 1, Math.sin(f.a) * 0.45 * f.out], f.r * TAU), 0.1, 5, rgb(0.97, 0.97, 0.97), blend("butter", "apricot", 0.45), 1, 0.12); }
    ring(8, 0.2, 0.034, 0.85, 1);
  }
  if (kind === "poppy") {
    for (const f of heads(5, 0.17, high, 9)) {
      const n: V3 = [Math.cos(f.a) * 0.5 * f.out, 1, Math.sin(f.a) * 0.5 * f.out], F = frame([f.x, f.y - 0.02, f.z], n, f.r * TAU), G = 8, white = rgb(1, 1, 1), deep = rgb(0.72, 0.66, 0.68); stem(bag, [f.x * 0.25, 0, f.z * 0.25], [f.x, f.y - 0.02, f.z]);
      const v = (a: number, r: number, y: number, c: THREE.Color, t: number) => { const p = inside(F, Math.cos(a) * r, y, Math.sin(a) * r), m = F.y.clone().addScaledVector(F.x, -Math.cos(a) * 0.45).addScaledVector(F.z, -Math.sin(a) * 0.45).normalize(); return bag.v(p.x, p.y, p.z, [m.x, m.y, m.z], c, t); };
      const O = v(0, 0, 0, deep, 1), A = Array.from({ length: G }, (_, i) => v((i / G) * TAU, i % 2 ? 0.072 : 0.082, i % 2 ? 0.03 : 0.018, white.clone().multiplyScalar(0.93), 1)), B = Array.from({ length: G }, (_, i) => v((i / G) * TAU, i % 2 ? 0.098 : 0.118, i % 2 ? 0.092 : 0.066, white, 1));
      for (let i = 0; i < G; i++) { const k = (i + 1) % G; bag.tri(O, A[k]!, A[i]!, A[i]!, A[k]!, B[i]!, A[k]!, B[k]!, B[i]!); }
      const R = Array.from({ length: 6 }, (_, i) => v((i / 6) * TAU, 0.034, 0.034, pal("ink"), 0)); for (let i = 1; i < 5; i++) bag.tri(R[0]!, R[i + 1]!, R[i]!);
    }
    ring(2, 0.2, 0.034, 0.9, 1);
  }
  if (kind === "tulip") {
    for (const f of heads(5, 0.15, high - 0.13, 2)) {
      const n: V3 = [Math.cos(f.a) * 0.22 * f.out, 1, Math.sin(f.a) * 0.22 * f.out], F = frame([f.x, f.y, f.z], n, f.r * TAU), G = 6; stem(bag, [f.x * 0.35, 0, f.z * 0.35], [f.x, f.y + 0.01, f.z], 0.013);
      const v = (a: number, r: number, y: number, l: number, up: number) => { const p = inside(F, Math.cos(a) * r, y, Math.sin(a) * r), m = F.y.clone().multiplyScalar(up).addScaledVector(F.x, Math.cos(a)).addScaledVector(F.z, Math.sin(a)).normalize(); return bag.v(p.x, p.y, p.z, [m.x, m.y, m.z], rgb(l, l * 0.99, l * 0.98), 1); };
      const O = v(0, 0, 0, 0.7, -1), A = Array.from({ length: G }, (_, i) => v((i / G) * TAU, 0.066, 0.042, 0.86, 0.3)), B = Array.from({ length: G }, (_, i) => v((i / G) * TAU, i % 2 ? 0.05 : 0.062, i % 2 ? 0.1 : 0.145, i % 2 ? 0.9 : 1.04, 0.9)), H = v(0, 0, 0.075, 0.66, 3);
      for (let i = 0; i < G; i++) { const k = (i + 1) % G; bag.tri(O, A[i]!, A[k]!, A[i]!, B[i]!, A[k]!, A[k]!, B[i]!, B[k]!); if (i % 2) bag.tri(H, B[k]!, B[(i + 5) % G]!); }
    }
    ring(4, 0.27, 0.04, 0.45, 1, 0.06);
  }
  if (kind === "lavender") {
    const bot = rgb(0.68, 0.62, 0.76), top = rgb(1.04, 1.03, 1.05);
    for (const f of heads(5, 0.13, 0.22, 7)) {
      const n: V3 = [Math.cos(f.a) * 0.3 * f.out, 1, Math.sin(f.a) * 0.3 * f.out], F = frame([f.x, f.y, f.z], n, f.r * TAU), G = 4; stem(bag, [f.x * 0.3, 0, f.z * 0.3], [f.x, f.y + 0.01, f.z]);
      const v = (a: number, r: number, y: number, up: number) => { const p = inside(F, Math.cos(a) * r, y, Math.sin(a) * r), m = F.y.clone().multiplyScalar(up).addScaledVector(F.x, Math.cos(a)).addScaledVector(F.z, Math.sin(a)).normalize(); return bag.v(p.x, p.y, p.z, [m.x, m.y, m.z], bot.clone().lerp(top, clamp(y / 0.2 + (up > 0.5 ? 0.15 : -0.1))), 1); };
      const rows = [[0.04, 0.045, 0.3], [0.027, 0.105, 0.9], [0.037, 0.135, 0.5]].map(([r, y, u], k) => Array.from({ length: G }, (_, i) => v(((i + k * 0.5) / G) * TAU, r!, y!, u!))), O = v(0, 0, -0.01, -1), T = v(0, 0, 0.25, 4);
      for (let i = 0; i < G; i++) { const k = (i + 1) % G; bag.tri(O, rows[0]![i]!, rows[0]![k]!, T, rows[2]![k]!, rows[2]![i]!); for (let q = 0; q < 2; q++) { const A = rows[q]!, B = rows[q + 1]!; bag.tri(A[i]!, B[i]!, A[k]!, A[k]!, B[i]!, B[k]!); } }
    }
    ring(9, 0.2, 0.02, 0.6, 1);
  }
  return bag.build();
});
/** Clumps about 0.5 wide. c: daisy white, butter, blush; tulip rose, butter, blush, lilac, apricot; lavender lilac, deep lilac; poppy apricot red, rose, apricot, blush. */
export function flowers(spots: Spot[], kind: FlowerKind): PlantGroup {
  const tints: Record<FlowerKind, THREE.Color[]> = {
    daisy: [pal("porcelain"), pal("butter"), blend("blush", "rose", 0.35)], tulip: [pal("rose"), pal("butter"), pal("blush"), pal("lilac"), pal("apricot")],
    lavender: [blend("lilac", "denim", 0.18).multiplyScalar(0.92), blend("lilac", "rose", 0.2)], poppy: [blend("terracotta", "rose", 0.3), pal("rose"), pal("apricot"), pal("blush")] };
  return plantGroup(`flowers-${kind}`, spots, [{ geo: clump(kind), thin: true, tints: tints[kind], vary: 0.25 }]);
}
const tuft = () => once("tuft", () => {
  const bag = new Bag((_x, y) => { const k = clamp(y / 0.2); return [0.05 * k * k, 0]; }), rnd = rng(21);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + rnd() * 0.6; blade(bag, [Math.cos(a) * 0.028, 0, Math.sin(a) * 0.028], a, i % 3 === 0 ? 0.2 : 0.13 + rnd() * 0.05, 0.019, 0.35 + rnd() * 0.6, 2, blend("leaf", "leafDark", 0.4), blend("leaf", "butter", 0.3).multiplyScalar(1.08), 1); }
  return bag.build();
});
/** Tufts of 6 curved blades, up to 0.2 high. */
export function grassTufts(spots: Spot[]): PlantGroup { return plantGroup("grass", spots, [{ geo: tuft(), thin: true, shadow: false, tints: [WHITE, rgb(1.1, 1.05, 0.85), rgb(0.86, 0.95, 0.9)] }]); }

/* ----------------------------------------------- mushrooms and stones ---- */
const shroom = () => once("mushroom", () => {
  const bag = new Bag(() => [0, 0]), rnd = rng(5), leg: Paint = (_x, y, _z, _nx, ny) => blend("sand", "cream", clamp(0.3 + y * 6 + ny * 0.2));
  const capLine = profile([[0, 1], [0.55, 0.84], [0.95, 0.36], [0.98, 0.02], [0.6, -0.06], [0.16, 0.06]]);
  for (const { x, z, h, r, lean } of [{ x: 0, z: 0, h: 0.17, r: 0.125, lean: 0.12 }, { x: 0.15, z: 0.08, h: 0.1, r: 0.085, lean: 0.35 }, { x: -0.11, z: 0.11, h: 0.075, r: 0.066, lean: -0.3 }]) {
    const tx = x + lean * h * 0.6, k = r * 0.86;
    limb(bag, [[x, -0.01, z, r * 0.42], [x + (tx - x) * 0.3, h * 0.45, z, r * 0.28], [tx, h, z, r * 0.3]], 2, 6, leg);
    const F = frame([tx, h - 0.012, z], [lean * 0.8, 1, 0.12]);
    skin(bag, (a, v) => { const [q, y] = capLine(v), p = inside(F, Math.cos(a) * q * r, y * k, Math.sin(a) * q * r); return [p.x, p.y, p.z]; }, 10, [0, 1, 2, 3, 5], (_x, y, _z, _nx, ny) => { const l = lerp(0.74, 1.08, clamp((y - h) / k)); return ny < -0.35 ? rgb(0.9, 0.84, 0.76) : rgb(l, l, l); }, 1, true);
    // pale spots on the cap
    const spots = r > 0.1 ? 5 : 3, spin = rnd() * TAU;
    for (let i = 0; i < spots; i++) {
      const a = spin + i * 2.4, v = i === 0 ? 0.35 : 1.25, [q, y] = capLine(v), n = inside(F, Math.cos(a) * (i ? 0.8 : 0.35), i ? 0.75 : 1, Math.sin(a) * (i ? 0.8 : 0.35)).sub(F.o).normalize(), p = inside(F, Math.cos(a) * q * r, y * k, Math.sin(a) * q * r), D = frame([p.x + n.x * 0.004, p.y + n.y * 0.004, p.z + n.z * 0.004], [n.x, n.y, n.z]), R = r * (i ? 0.17 : 0.22), T = inside(D, 0, R * 0.35, 0), c = pal("cream"), mid = bag.v(T.x, T.y, T.z, [n.x, n.y, n.z], c);
      const rim = Array.from({ length: 6 }, (_, j) => { const e = inside(D, Math.cos((j / 6) * TAU) * R, 0, Math.sin((j / 6) * TAU) * R); return bag.v(e.x, e.y, e.z, [n.x, n.y, n.z], c); }); for (let j = 0; j < 6; j++) bag.tri(mid, rim[(j + 1) % 6]!, rim[j]!);
    }
  }
  return bag.build();
});
/** Groups of three, up to 0.28 high. c: 0 red, 1 rose, 2 apricot. */
export function mushrooms(spots: Spot[]): PlantGroup { return plantGroup("mushrooms", spots, [{ geo: shroom(), tints: [pal("terracotta"), pal("rose"), pal("apricot")], vary: 0.3 }]); }
const stone = (v: number) => once(`stone${v}`, () => {
  const bag = new Bag(() => [0, 0]), rock = (x: number, y: number, z: number, r: V3, d: number, seed: number): Puff => ({ c: [x, y, z], r, d, under: 1, lump: 0.1, n: 7, seed });
  const list = [[rock(0, 0.13, 0, [0.3, 0.19, 0.24], 2, 3)], [rock(-0.06, 0.16, 0, [0.24, 0.24, 0.22], 2, 8), rock(0.23, 0.07, 0.1, [0.15, 0.11, 0.13], 1, 9)], [rock(0, 0.08, 0, [0.34, 0.12, 0.26], 2, 14), rock(-0.3, 0.05, 0.16, [0.12, 0.09, 0.11], 1, 15)]][v]!;
  puffs(bag, list, (_x, y, _z, _nx, ny, _nz, open) => { const l = clamp(0.35 + 0.35 * ny + y * 1.2) * lerp(0.6, 1, open); return rgb(0.62 + 0.42 * l, 0.62 + 0.42 * l, 0.63 + 0.4 * l); }, 1, 0.08, -0.04);
  return bag.build();
});
/** Smooth stones about 0.6 wide in three shapes. c: 0 warm grey, 1 sand, 2 cool grey. */
export function stones(spots: Spot[]): PlantGroup { return plantGroup("stones", spots, [0, 1, 2].map((v) => ({ geo: stone(v), tints: [pal("stone"), blend("sand", "stone", 0.45), blend("stone", "steel", 0.6)], vary: 0.6, loose: 2.5 })), (_, i) => i % 3); }

/* ------------------------------------------------------------- preview ---- */
export function _demo(kind: string): THREE.Group {
  const g = new THREE.Group(), R = kind === "garden" ? 12 : 5;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.12, 0.3, 64), new THREE.MeshStandardMaterial({ color: blend("leaf", "butter", 0.24), roughness: 0.95 }));
  disc.position.y = -0.15; disc.receiveShadow = true; g.add(disc);
  const tree = ["round", "pine", "blossom", "birch"].find((k) => k === kind) as TreeKind | undefined;
  if (tree) g.add(trees([{ x: -2, z: 0, s: 1, ry: 0, c: 0 }, { x: 2, z: -0.4, s: 1, ry: 0.8, c: 0 }, { x: 0.2, z: -3, c: 1 }, { x: -3.4, z: -2.2, c: 2 }, { x: 3.2, z: -2.9, c: 3 }], tree));
  const row = (n: number, z: number, step = 1): Spot[] => Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * step, z, c: i }));
  if (kind === "bush") { g.add(bushes(row(5, 0, 1.6)), bushes(row(5, -1.8, 1.6).map((s) => ({ ...s, c: s.c! + 5 }))), hedge([-3, 2], [2, 2]), hedges([{ from: [-3, -3.2], to: [3, -3.2] }, { from: [3, -3.2], to: [3.6, -1] }], 0.9, 2)); }
  if (kind === "flower") (["daisy", "tulip", "lavender", "poppy"] as const).forEach((k, i) => g.add(flowers(row(5, 1.4 - i * 0.9, 0.8), k)));
  if (kind === "small") g.add(grassTufts([...row(7, 1.4, 0.6), ...row(6, 1.1, 0.6)]), mushrooms(row(4, 0.4, 0.9)), stones(row(6, -0.6, 0.9)), stones(row(3, -1.6, 0.9).map((s) => ({ ...s, s: 1.8 }))));
  if (kind === "garden") {
    const rnd = rng(2), ringOf = (n: number, r0: number, r1: number, a0 = 0, a1 = TAU): Spot[] => Array.from({ length: n }, (_, i) => { const a = a0 + ((i + rnd() * 0.7) / n) * (a1 - a0), r = lerp(r0, r1, rnd()); return { x: Math.cos(a) * r, z: Math.sin(a) * r }; });
    const back = (n: number, o: number): Spot[] => ringOf(n, 8.5, 10.5, Math.PI + o, TAU + o);
    g.add(trees(back(5, 0.1), "round"), trees(back(4, 0.35), "pine"), trees([{ x: -7.5, z: 2.5 }, { x: 8.3, z: 0.4 }], "blossom"), trees([{ x: 8.2, z: 4.4 }, { x: -9, z: -1.2 }], "birch"));
    g.add(bushes(ringOf(14, 7, 10.8)), hedges([{ from: [-5, 6], to: [-1.2, 6] }, { from: [1.2, 6], to: [5, 6] }]), grassTufts(ringOf(140, 5.6, 11.5)), stones(ringOf(7, 7, 11)), mushrooms(ringOf(5, 8, 10.5)));
    (["daisy", "tulip", "lavender", "poppy"] as const).forEach((k, i) => g.add(flowers([-4.6, -3.4, -2.2, 2.2, 3.4, 4.6].map((x) => ({ x: x + (i % 2) * 0.55, z: 6.9 + (i >> 1) * 0.6 })), k), flowers(ringOf(5, 6.5, 10.5), k)));
    const house = new THREE.Mesh(new THREE.BoxGeometry(9, 1.05, 7), new THREE.MeshStandardMaterial({ color: C.cream })); house.position.set(0, 0.53, 0); house.castShadow = house.receiveShadow = true; g.add(house);
  }
  g.userData.animate = (_k: number, t: number) => update(t);
  return g;
}
