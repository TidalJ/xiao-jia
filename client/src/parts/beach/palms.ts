// @ts-nocheck -- written without noUncheckedIndexedAccess; runs as is
/* Palms, young palms and dune grass for the beach place.
   Everything green (and the trunk) is one vertex-coloured mesh per plant with one shared material, bent by the wind on
   the GPU. Call updatePalms(t, wind) once a frame, or let each piece's animate(k, t) do it: both only set uniforms. */
import * as THREE from "three";
import { C, piece, type ColorName, type Piece } from "../shared/kit";
import { nearFade } from "./bake";

/* ---------------------------------------------------------------- wind ---- */

/** Shared by the colour, depth and distance materials, so shadows move with the leaves. */
const wind = {
  uPalmTime: { value: 0 },
  uPalmWind: { value: 1 },
  /** where the wind blows to, world space, y stays 0 */ uPalmDir: { value: new THREE.Vector3(0.86, 0, 0.51) },
};

/** Moves every palm, young palm and grass clump. t in seconds; wind 0 = still, 1 = sea breeze (default), 2 = gusty. */
export function updatePalms(t: number, windStrength?: number): void {
  wind.uPalmTime.value = t;
  if (windStrength !== undefined) wind.uPalmWind.value = windStrength;
}

/* aSway = (x: how far this point follows the main bend, in units;  y: how far it bobs with its own frond, 0 at the
   crown, in units;  z: phase of its frond;  w: leaflet flutter, in units). */
const SWAY_PARS = /* glsl */ `
attribute vec4 aSway;
uniform float uPalmTime;
uniform float uPalmWind;
uniform vec3 uPalmDir;
vec3 palmSway(vec3 p, mat4 toWorld) {
  float place = dot(toWorld[3].xz, vec2(0.71, 1.13));
  vec3 dir = normalize(transpose(mat3(toWorld)) * uPalmDir + vec3(1e-5));
  float t = uPalmTime;
  float gust = 0.55 + 0.30 * sin(t * 0.83 + place) + 0.15 * sin(t * 1.97 + place * 2.3);
  float bob = sin(t * 1.55 + aSway.z + place) * 0.65 + sin(t * 2.63 + aSway.z * 1.7 + place) * 0.35;
  float flut = sin(t * 5.3 + aSway.z * 3.1 + dot(p, vec3(4.1, 3.3, 4.7))) * (0.4 + 0.6 * gust);
  vec3 o = dir * (aSway.x * gust + aSway.y * (0.75 * gust + 0.25 * bob));
  o.y += aSway.y * bob * 0.62 - aSway.x * gust * 0.10 + aSway.w * flut;
  o += vec3(dir.z, 0.0, -dir.x) * (aSway.y * 0.30 * sin(t * 1.21 + aSway.z * 2.0 + place));
  return o * uPalmWind;
}`;
const SWAY_MAIN = /* glsl */ `
#include <begin_vertex>
#ifdef USE_INSTANCING
  transformed += palmSway(position, modelMatrix * instanceMatrix);
#else
  transformed += palmSway(position, modelMatrix);
#endif`;

function patchVertex(shader: THREE.WebGLProgramParametersWithUniforms): void {
  Object.assign(shader.uniforms, wind);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${SWAY_PARS}`)
    .replace("#include <begin_vertex>", SWAY_MAIN);
}

interface PlantMats { color: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial; distance: THREE.MeshDistanceMaterial }
let plantMats: PlantMats | undefined;
function materials(): PlantMats {
  if (plantMats) return plantMats;
  const color = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  color.name = "palm|sway";
  color.onBeforeCompile = (s) => {
    patchVertex(s);
    // roughness per vertex: waxy leaves, dull bark, polished coconuts, all in one draw call
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aRough;\nvarying float vRough;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRough = aRough;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vRough;")
      .replace("#include <color_fragment>", `#include <color_fragment>\n${nearFade(2.6, 5.2)}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor *= vRough;");
  };
  color.customProgramCacheKey = () => "palm-sway-1";
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = patchVertex;
  depth.customProgramCacheKey = () => "palm-sway-depth-1";
  const distance = new THREE.MeshDistanceMaterial();
  distance.onBeforeCompile = patchVertex;
  distance.customProgramCacheKey = () => "palm-sway-distance-1";
  return (plantMats = { color, depth, distance });
}

/* ------------------------------------------------------- mesh builder ---- */

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const lerp = THREE.MathUtils.lerp;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const tint = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, new THREE.Color(v)])) as Record<ColorName, THREE.Color>;
/** Blend palette colours: mix("leafDark", ["leaf", .5], ["butter", .2]) */
const mix = (base: ColorName, ...more: [ColorName, number][]) => {
  const c = tint[base].clone();
  for (const [n, k] of more) c.lerp(tint[n], clamp01(k));
  return c;
};
function random(seed: number): () => number {
  let a = (seed * 7919 + 1013) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Sun and sky light together lift greens a lot: leaves are painted a little under their palette colour. */
const DEEP = 0.72;

interface Sway { bend: number; bob: number; phase: number; flutter: number }
const STILL: Sway = { bend: 0, bob: 0, phase: 0, flutter: 0 };

class Plant {
  private pos: number[] = []; private col: number[] = []; private sway: number[] = []; private rough: number[] = []; private idx: number[] = [];
  /** how far a point at this height follows the wind's main bend */
  bendAt: (p: THREE.Vector3) => number = () => 0;
  add(p: THREE.Vector3, c: THREE.Color, rough: number, s: Partial<Sway> = STILL): number {
    this.pos.push(p.x, p.y, p.z); this.col.push(c.r, c.g, c.b); this.rough.push(rough);
    this.sway.push(s.bend ?? this.bendAt(p), s.bob ?? 0, s.phase ?? 0, s.flutter ?? 0);
    return this.pos.length / 3 - 1;
  }
  tri(a: number, b: number, c: number, flip = false): void { if (flip) this.idx.push(a, c, b); else this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number, flip = false): void { this.tri(a, b, c, flip); this.tri(a, c, d, flip); }
  /** Rings of equal length joined into a skin; outside faces out when the rings run upwards and turn from +x to +z. */
  skin(rings: number[][]): void {
    for (let r = 0; r + 1 < rings.length; r++) {
      const a = rings[r], b = rings[r + 1], n = a.length;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(a[i], b[i], b[j], a[j]); }
    }
  }
  /** Low, soft ball. */
  ball(at: THREE.Vector3, r: THREE.Vector3, seg: number, rows: number, color: (n: THREE.Vector3) => THREE.Color, rough: number, s?: Partial<Sway>, tilt?: THREE.Quaternion): void {
    const rings: number[][] = [];
    const pt = (n: THREE.Vector3) => { const q = n.clone().multiply(r); if (tilt) q.applyQuaternion(tilt); return this.add(q.add(at), color(n), rough, s); };
    const bottom = pt(V(0, -1, 0));
    for (let j = 1; j < rows; j++) {
      const v = -Math.PI / 2 + (Math.PI * j) / rows, ring: number[] = [];
      for (let i = 0; i < seg; i++) { const u = ((i + (j % 2) * 0.5) / seg) * Math.PI * 2; ring.push(pt(V(Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)))); }
      rings.push(ring);
    }
    const top = pt(V(0, 1, 0)), first = rings[0], last = rings[rings.length - 1];
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; this.tri(bottom, first[i], first[j]); this.tri(top, last[j], last[i]); }
    this.skin(rings);
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aSway", new THREE.Float32BufferAttribute(this.sway, 4));
    g.setAttribute("aRough", new THREE.Float32BufferAttribute(this.rough, 1));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere(); g.boundingSphere!.radius += 0.35; // the wind must not push a leaf out of the culling sphere
    const m = materials(), mesh = new THREE.Mesh(g, m.color);
    mesh.customDepthMaterial = m.depth; mesh.customDistanceMaterial = m.distance;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

/* -------------------------------------------------------------- frond ---- */

interface FrondOpts {
  from: THREE.Vector3; /** compass direction, 0 = +Z */ az: number; /** angle at the crown, radians above level */ rise: number;
  /** how far it turns down on the way to the tip, radians */ arch: number; /** sideways sweep, radians */ curl: number; /** twist along its length */ roll: number;
  len: number; /** length of the longest leaflet */ wide: number; leaflets: number; /** 0 old and shaded .. 1 young and sunlit */ sun: number;
  phase: number; /** wind travel of the tip, units */ bob: number;
}
interface Frame { p: THREE.Vector3; t: THREE.Vector3; s: THREE.Vector3; u: THREE.Vector3 }

/** The midrib: rises, then arches over. Returned as a function of 0..1 along its length. */
function midrib(o: FrondOpts): (k: number) => Frame {
  const N = 28, pts: THREE.Vector3[] = [o.from.clone()];
  const dir = (k: number) => { const a = o.rise - o.arch * Math.pow(k, 1.25), h = o.az + o.curl * k * k; return V(Math.cos(a) * Math.sin(h), Math.sin(a), Math.cos(a) * Math.cos(h)); };
  for (let i = 0; i < N; i++) pts.push(pts[i].clone().addScaledVector(dir((i + 0.5) / N), o.len / N));
  return (k) => {
    const x = Math.max(0, k) * N, i = Math.min(N - 1, Math.floor(x)), p = pts[i].clone().lerp(pts[i + 1], x - i), t = dir(clamp01(k));
    const h = o.az + o.curl * k * k, s = V(Math.cos(h), 0, -Math.sin(h)), u = t.clone().cross(s);
    const q = new THREE.Quaternion().setFromAxisAngle(t, o.roll * k);
    return { p, t, s: s.applyQuaternion(q), u: u.applyQuaternion(q) };
  };
}

/** One arching frond: a raised midrib and broad, pillowed leaflets that share their inner half and part into notches. */
function frond(g: Plant, o: FrondOpts): void {
  const at = midrib(o), start = 0.13, end = 0.95, step = (end - start) / o.leaflets;
  const sway = (k: number, out: number): Partial<Sway> => ({ bob: o.bob * Math.pow(clamp01(k), 1.6), phase: o.phase, flutter: o.bob * 0.16 * out * out * (0.35 + k) });
  const shade = (k: number, out: number, ridge: number) =>
    mix("leafDark", ["leaf", -0.12 + 0.26 * o.sun + 0.20 * k + 0.50 * out + 0.10 * ridge], ["butter", (0.04 + 0.24 * o.sun) * out * out * (0.35 + 0.65 * k)]).multiplyScalar(DEEP);
  // undersides are painted lighter than they would be, as if some sun came through
  const under = (k: number, out: number) => mix("leafDark", ["leaf", 0.20 + 0.35 * k + 0.25 * out], ["butter", 0.10 * o.sun * out]).multiplyScalar(1.12);

  /** k0..k1: the stretch of midrib it grows from; side -1 / 1, 0 = the last one, straight on. */
  const leaflet = (k0: number, k1: number, side: number) => {
    const km = (k0 + k1) / 2, f = at(km), a = at(k0).p, b = at(k1).p;
    const env = Math.sin(Math.PI * Math.pow(clamp01(lerp(0.16, 0.95, (km - start) / (end - start))), 0.80));
    const L = o.wide * (0.30 + 0.70 * env) * (side ? 1 : 1.15);
    const fan = side ? lerp(1.22, 0.62, km) : 0, d = f.t.clone().multiplyScalar(Math.cos(fan)).addScaledVector(f.s, side * Math.sin(fan));
    const mid = a.clone().add(b).multiplyScalar(0.5), across = side ? b.clone().sub(a).multiplyScalar(0.5) : f.s.clone().multiplyScalar(o.wide * 0.19);
    // u: along the leaflet, w: width, h: how plump
    const rows: [number, number, number][] = side ? [[0, 1, 0.002], [0.45, 1.0, 0.044], [0.80, 0.66, 0.032]] : [[0, 0.7, 0.002], [0.4, 1.0, 0.044], [0.75, 0.62, 0.032]];
    const centre = (u: number) => mid.clone().addScaledVector(d, L * u * (1 - 0.06 * u))
      .addScaledVector(f.t, L * 0.13 * u * u * Math.abs(side)).addScaledVector(f.u, L * (0.20 * u - 0.60 * u * u) * Math.abs(side)).addScaledVector(UP, -L * 0.13 * u * u);
    const top: number[][] = [], bot: number[][] = [];
    for (const [u, w, h] of rows) {
      const c = centre(u), half = across.clone().multiplyScalar(w), s = sway(km, u);
      const e0 = c.clone().sub(half), e1 = c.clone().add(half), r = c.clone().addScaledVector(f.u, h * (0.8 + o.wide));
      top.push([g.add(e0, shade(km, u, 0), 0.72, s), g.add(r, shade(km, u, 1), 0.72, s), g.add(e1, shade(km, u, 0), 0.72, s)]);
      const low = under(km, u);
      bot.push([g.add(e0, low, 0.85, s), g.add(e1, low, 0.85, s)]);
    }
    const tip = centre(1), s = sway(km, 1), T = g.add(tip, shade(km, 1, 1), 0.72, s), B = g.add(tip, under(km, 1), 0.85, s);
    const flip = side < 1; // keeps the plump face up on both sides
    for (let i = 0; i + 1 < rows.length; i++) {
      const p = top[i], q = top[i + 1], m = bot[i], n = bot[i + 1];
      g.quad(p[0], p[1], q[1], q[0], flip); g.quad(p[1], p[2], q[2], q[1], flip);
      g.quad(m[0], n[0], n[1], m[1], flip);
    }
    const p = top[rows.length - 1], m = bot[rows.length - 1];
    g.tri(p[0], p[1], T, flip); g.tri(p[1], p[2], T, flip); g.tri(m[0], B, m[1], flip);
  };
  for (let i = 0; i < o.leaflets; i++) { const k = start + i * step; leaflet(k, k + step, 1); leaflet(k, k + step, -1); }
  leaflet(end - 0.03, end + 0.03, 0);

  // midrib: a round stalk where it leaves the crown, then a raised line that bends exactly where the leaflets do
  const rings: number[][] = [], K = [-0.03, 0.06, ...Array.from({ length: o.leaflets + 1 }, (_, i) => start + i * step)];
  for (const k of K) {
    const f = at(k), r = lerp(0.054, 0.010, Math.pow(clamp01(k * 1.05), 0.62)) * (o.wide / 0.42), s = sway(k, 0), low = f.p.clone().addScaledVector(f.u, -0.006);
    const c = mix("leaf", ["butter", 0.30 + 0.16 * o.sun], ["leafDark", 0.30 * (1 - o.sun)]).multiplyScalar(0.9);
    rings.push([
      g.add(low.clone().addScaledVector(f.s, r * 1.2), c, 0.7, s), g.add(f.p.clone().addScaledVector(f.u, r * 1.1 + 0.012), c, 0.7, s),
      g.add(low.clone().addScaledVector(f.s, -r * 1.2), c, 0.7, s), g.add(f.p.clone().addScaledVector(f.u, -r * 1.1), under(k, 0.5), 0.85, s)]);
  }
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < (i < 2 ? 4 : 2); j++) { const n = (j + 1) % 4; g.quad(rings[i][j], rings[i][n], rings[i + 1][n], rings[i + 1][j]); }
}

/* -------------------------------------------------------------- trunk ---- */

/** Overlapping, scalloped collars along a curve. Each one flares out over the foot of the next. */
function trunk(g: Plant, path: (k: number) => THREE.Vector3, radius: (k: number) => number, collars: number, lobes: number, rim = 0.040, dark = 0): void {
  const seg = lobes * 3, eps = 1e-3;
  /** scallop: how far the lobes of the rim stand up; turn: where they sit */
  const ring = (k: number, r: number, c: (lobe: number) => THREE.Color, scallop = 0, turn = 0) => {
    const p = path(k), t = UP.clone().lerp(path(k + eps).sub(path(k - eps)).normalize(), smooth(-0.02, 0.08, k)).normalize(), x = V(1, 0, 0).addScaledVector(t, -t.x).normalize(), z = x.clone().cross(t).normalize(), out: number[] = [];
    for (let i = 0; i < seg; i++) {
      const a = ((i + turn) / seg) * Math.PI * 2, lobe = i % 3 ? 1 : 0, rr = r * (scallop ? 0.95 + 0.08 * lobe : 1);
      out.push(g.add(p.clone().addScaledVector(x, Math.cos(a) * rr).addScaledVector(z, Math.sin(a) * rr).addScaledVector(t, scallop * (lobe - 0.67)), c(lobe), 0.92));
    }
    return out;
  };
  for (let i = 0; i < collars; i++) {
    const cut = (j: number) => Math.pow(j / collars, 0.9), k0 = cut(i), k1 = cut(i + 1), odd = (i + dark) % 2, turn = odd ? 1.5 : 0, r1 = radius(k1);
    const foot = mix("walnut", ["soil", odd ? 0.50 : 0.35]), belly = odd ? mix("walnut", ["honey", 0.25]) : mix("honey", ["walnut", 0.45]);
    const lip = (l: number) => (odd ? mix("walnut", ["honey", 0.35 + 0.35 * l]) : mix("honey", ["walnut", 0.25 - 0.25 * l], ["oak", 0.30 * l]));
    const rings = [ring(k0 - (i ? 0.004 : 0), radius(k0) * (i ? 0.88 : 1), () => (i ? foot : mix("walnut", ["honey", 0.15])), 0, turn)];
    if (!i) for (const q of [0.3, 0.65]) rings.push(ring(lerp(k0, k1, q), radius(lerp(k0, k1, q)), () => mix("walnut", ["honey", (0.35 + 0.4 * q) * (dark ? 0.4 : 1)]), 0, turn));
    // the rim is solid: its top slopes in to the next collar
    const up = rim * (r1 / 0.14);
    rings.push(ring(k1, r1 * 1.13, lip, up, turn), ring(k1 + 0.002, r1 * 0.86, () => foot, up * 0.6, turn));
    g.skin(rings);
  }
}

/* --------------------------------------------------------------- palm ---- */

export interface PalmOpts { /** height of the crown centre, 2.4 .. 4.4 */ h?: number; /** how far the crown stands off the foot, towards +X */ lean?: number; seed?: number; coconuts?: number }

export function buildPalm(o: PalmOpts = {}): Piece {
  const h = o.h ?? 3.4, lean = o.lean ?? 0.85, seed = o.seed ?? 1, rnd = random(seed), size = Math.pow(h / 3.4, 0.55);
  const g = new Plant();
  const top = V(lean, h, 0);
  g.bendAt = (p) => 0.115 * size * Math.pow(clamp01(p.y / h), 1.8) * (p.y > h ? 1 + (p.y - h) * 0.35 : 1);

  // trunk: leaves the sand at a slant, straightens up under the crown
  const side = (rnd() - 0.5) * 0.24;
  const path = (k: number) => V(lean * (1 - Math.pow(1 - clamp01(k), 2.1)), lerp(-0.05, h - 0.10, k), side * Math.sin(k * Math.PI));
  const radius = (k: number) => size * (0.130 + 0.048 * (1 - k) + 0.080 * Math.pow(1 - clamp01(k / 0.22), 2) + 0.020 * smooth(0.86, 1, k));
  trunk(g, path, radius, Math.max(8, Math.round(h * 3)), 4);

  // crown heart: a plump bud the fronds grow out of
  const heart = top.clone().add(V(0, 0.03, 0));
  g.ball(heart, V(0.19, 0.20, 0.19).multiplyScalar(size), 10, 5, (n) => mix("leaf", ["honey", 0.75 - 0.75 * smooth(-0.7, 0.3, n.y)], ["butter", 0.35 * smooth(0, 1, n.y)]), 0.7);

  // fronds: five old ones that hang, five young ones in the gaps above that rise first
  const n = 5, turn = (rnd() - 0.5) * 0.5;
  const make = (az: number, high: boolean) => {
    const r1 = rnd(), r2 = rnd(), r3 = rnd();
    frond(g, {
      from: heart.clone().add(V(Math.sin(az), 0, Math.cos(az)).multiplyScalar(0.10 * size)).add(V(0, (high ? 0.10 : 0.0) * size, 0)),
      az, rise: high ? 1.02 + 0.18 * r1 : 0.32 + 0.18 * r1, arch: high ? 1.85 + 0.25 * r2 : 1.38 + 0.25 * r2,
      curl: (r3 - 0.5) * 0.7, roll: (r1 - 0.5) * 0.5, len: size * (high ? 1.62 : 1.72) * (0.94 + 0.12 * r2), wide: size * (high ? 0.42 : 0.44), leaflets: 7,
      sun: high ? 0.95 : 0.35, phase: r3 * 6.28, bob: 0.145 * size,
    });
  };
  for (let i = 0; i < n; i++) make(turn + ((i + 0.5) / n) * Math.PI * 2 + (rnd() - 0.5) * 0.24, false);
  for (let i = 0; i < n; i++) make(turn + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.24, true);

  // coconuts, tucked under the crown on the side that faces the camera
  const nuts = o.coconuts ?? 3, R = 0.138 * size;
  for (let i = 0; i < nuts; i++) {
    const a = (i - (nuts - 1) / 2) * 1.12 + 0.25, low = (i % 2) * 0.055, at = top.clone().add(V(Math.sin(a) * 0.205, -0.155 - low, Math.cos(a) * 0.205).multiplyScalar(size));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.45 * Math.cos(a), a, -0.45 * Math.sin(a)));
    g.ball(at, V(R, R * 1.08, R), 9, 5, (v) => mix("walnut", ["honey", 0.10 + 0.40 * smooth(0.1, 1, v.y)], ["soil", 0.55 * smooth(0.2, -0.9, v.y)]), 0.45, undefined, q);
  }
  return finish("palm", g, [0.54 * size, 0.54 * size], h + 0.8 * size);
}

function finish(name: string, g: Plant, footprint: [number, number], height: number): Piece {
  const root = new THREE.Group(), crown = new THREE.Group();
  crown.name = "mv-crown"; crown.add(g.mesh()); root.add(crown);
  return piece(name, root, { footprint, height, anchors: [], mount: "floor" }, (_k, t) => updatePalms(t));
}

/** Low bushy palm on a short stump, about 1.3 high. */
export function buildYoungPalm(o: { seed?: number } = {}): Piece {
  const rnd = random((o.seed ?? 1) + 40), g = new Plant();
  g.bendAt = (p) => 0.05 * Math.pow(clamp01(p.y / 1.2), 1.6);
  trunk(g, (k) => V(0.03 * k, lerp(-0.05, 0.20, k), 0), (k) => 0.122 + 0.040 * Math.pow(1 - k, 2), 2, 4, 0.026, 1);
  const heart = V(0.03, 0.25, 0);
  g.ball(heart, V(0.13, 0.15, 0.13), 9, 4, (n) => mix("leaf", ["honey", 0.6 - 0.6 * smooth(-0.6, 0.3, n.y)], ["butter", 0.3 * smooth(0, 1, n.y)]).multiplyScalar(0.9), 0.75);
  const turn = (rnd() - 0.5) * 0.4;
  const make = (az: number, high: boolean) => {
    const r1 = rnd(), r2 = rnd(), r3 = rnd();
    frond(g, {
      from: heart.clone().add(V(Math.sin(az) * 0.055, high ? 0.10 : 0.03, Math.cos(az) * 0.055)), az, rise: high ? 1.36 + 0.08 * r1 : 0.86 + 0.16 * r1, arch: high ? 1.25 + 0.2 * r2 : 1.45 + 0.25 * r2,
      curl: (r3 - 0.5) * 0.7, roll: (r1 - 0.5) * 0.5, len: (high ? 1.24 : 1.0) * (0.94 + 0.12 * r2), wide: high ? 0.30 : 0.29, leaflets: 6, sun: high ? 1 : 0.35, phase: r3 * 6.28, bob: 0.06,
    });
  };
  for (let i = 0; i < 5; i++) make(turn + (i / 5) * Math.PI * 2 + (rnd() - 0.5) * 0.25, false);
  for (let i = 0; i < 3; i++) make(turn + Math.PI / 3 + (i / 3) * Math.PI * 2 + (rnd() - 0.5) * 0.3, true);
  return finish("youngPalm", g, [0.4, 0.4], 1.3);
}

/* --------------------------------------------------------- dune grass ---- */

/** Low clump of dune grass, 0.35 to 0.5 high. r = radius of the foot. flowers: pigface blooms at its feet (0 = none). */
export function buildBeachGrass(o: { seed?: number; r?: number; flowers?: number } = {}): Piece {
  const rnd = random((o.seed ?? 1) + 90), R = o.r ?? 0.17, flowers = o.flowers ?? 0, g = new Plant(), blades = flowers ? 14 : 25;
  const bloomAt = Array.from({ length: flowers }, (_, i) => 0.35 + (i - (flowers - 1) / 2) * 1.25 + (rnd() - 0.5) * 0.35);
  // dark heart that closes the clump
  const cone = [...Array(7)].map((_, j) => g.add(V(Math.cos((j / 7) * Math.PI * 2) * R * 0.55, -0.02, Math.sin((j / 7) * Math.PI * 2) * R * 0.55), mix("leafDark", ["soil", 0.3]).multiplyScalar(0.5), 0.95));
  const peak = g.add(V(0, 0.07, 0), mix("leafDark", ["soil", 0.3]).multiplyScalar(0.5), 0.95);
  for (let j = 0; j < 7; j++) g.tri(cone[j], peak, cone[(j + 1) % 7]);
  for (let i = 0; i < blades; i++) {
    const q = Math.sqrt((i + 0.3) / blades), az = i * 2.39996 + (rnd() - 0.5) * 0.5, from = V(Math.sin(az) * q * R * 0.7, -0.02, Math.cos(az) * q * R * 0.7);
    const clear = q > 0.45 && bloomAt.some((b) => Math.cos(az - b) > 0.90) ? 0.55 : 1; // short blades where a bloom sits
    const len = clear * lerp(0.56, 0.42, q) * (0.86 + 0.28 * rnd()) * (0.8 + R), wide = 0.022 + 0.009 * rnd(), sun = rnd(), phase = rnd() * 6.28;
    const at = midrib({ from, az: az + (rnd() - 0.5) * 0.6, rise: lerp(1.52, 1.08, q), arch: lerp(0.5, 1.5, q) + 0.4 * rnd(), curl: (rnd() - 0.5) * 0.9, roll: 0, len, wide, leaflets: 0, sun, phase, bob: 0 });
    const rows: [number, number][] = [[0, 0.7], [0.36, 1], [0.72, 0.68]], top: number[][] = [], bot: number[][] = [];
    const paint = (k: number, ridge: number) => mix("leafDark", ["leaf", 0.1 + 0.8 * k + 0.1 * ridge], ["sage", 0.45 * k], ["butter", (0.14 + 0.34 * sun) * k + 0.05 * ridge]).multiplyScalar(0.62 + 0.18 * k);
    const sway = (k: number): Partial<Sway> => ({ bend: 0.05 * k * k, bob: 0.035 * k * k, phase, flutter: 0.006 * k });
    for (const [k, w] of rows) {
      const f = at(k), e0 = f.p.clone().addScaledVector(f.s, wide * w), e1 = f.p.clone().addScaledVector(f.s, -wide * w), r = f.p.clone().addScaledVector(f.u, 0.013 * w), s = sway(k);
      top.push([g.add(e0, paint(k, 0), 0.7, s), g.add(r, paint(k, 1), 0.7, s), g.add(e1, paint(k, 0), 0.7, s)]);
      const low = mix("leafDark", ["leaf", 0.3 + 0.5 * k], ["sage", 0.4 * k]); bot.push([g.add(e0, low, 0.85, s), g.add(e1, low, 0.85, s)]);
    }
    const tip = at(1).p, T = g.add(tip, paint(1, 1), 0.7, sway(1)), B = g.add(tip, mix("leaf"), 0.85, sway(1));
    for (let j = 0; j < 2; j++) { const p = top[j], n = top[j + 1]; g.quad(p[0], p[1], n[1], n[0]); g.quad(p[1], p[2], n[2], n[1]); g.quad(bot[j][0], bot[j + 1][0], bot[j + 1][1], bot[j][1]); }
    g.tri(top[2][0], top[2][1], T); g.tri(top[2][1], top[2][2], T); g.tri(bot[2][0], B, bot[2][1]);
  }
  // pigface: flat daisies with narrow petals, held just above the sand on the open side of the clump
  for (let i = 0; i < flowers; i++) {
    const az = bloomAt[i], d = R * (1.35 + 0.3 * rnd()), rad = 0.082 + 0.014 * rnd(), petals = 9;
    const at = V(Math.sin(az) * d, 0.085 + 0.045 * rnd(), Math.cos(az) * d), sw: Partial<Sway> = { bend: 0.012, bob: 0.008, phase: az * 3, flutter: 0 };
    const q = new THREE.Quaternion().setFromUnitVectors(UP, V(Math.sin(az) * 0.45, 1, Math.cos(az) * 0.45).normalize()), pt = (x: number, y: number, z: number, c: THREE.Color) => g.add(V(x, y, z).applyQuaternion(q).add(at), c, 0.75, sw);
    const outer = (i % 2 ? mix("rose", ["blush", 0.5]) : mix("rose")).multiplyScalar(0.86), inner = mix("blush", ["cream", 0.5]);
    for (let j = 0; j < petals; j++) {
      const a = (j / petals) * Math.PI * 2 + (j % 2) * 0.06, w = 0.335, c = Math.cos, n = Math.sin;
      const rl = pt(c(a - w) * rad * 0.24, 0.012, n(a - w) * rad * 0.24, inner), root = pt(c(a + w) * rad * 0.24, 0.012, n(a + w) * rad * 0.24, inner), l = pt(c(a - w) * rad * 0.72, 0.008, n(a - w) * rad * 0.72, outer), m = pt(c(a) * rad * 0.70, 0.020, n(a) * rad * 0.70, outer), rr = pt(c(a + w) * rad * 0.72, 0.008, n(a + w) * rad * 0.72, outer), t = pt(c(a) * rad * 1.08, 0.002, n(a) * rad * 1.08, outer);
      g.tri(rl, m, l); g.tri(rl, root, m); g.tri(root, rr, m); g.tri(m, t, l); g.tri(m, rr, t);
    }
    const eye = pt(0, 0.034, 0, mix("butter")), rim: number[] = [];
    for (let j = 0; j < 6; j++) rim.push(pt(Math.cos((j / 6) * Math.PI * 2) * rad * 0.30, 0.016, Math.sin((j / 6) * Math.PI * 2) * rad * 0.30, mix("butter", ["apricot", 0.45])));
    for (let j = 0; j < 6; j++) g.tri(eye, rim[(j + 1) % 6], rim[j]);
    // stalk back into the clump
    const foot = V(at.x * 0.45, -0.01, at.z * 0.45), stem: number[][] = [foot, at.clone().add(V(0, 0.004, 0))].map((p, e) => [0, 1, 2].map((j) => g.add(p.clone().add(V(Math.cos(j * 2.094) * 0.010, 0, Math.sin(j * 2.094) * 0.010)), mix("leaf").multiplyScalar(DEEP), 0.8, e ? sw : STILL)));
    g.skin(stem);
  }
  return finish(flowers ? "beachGrassBloom" : "beachGrass", g, [R * 1.6, R * 1.6], 0.45);
}
