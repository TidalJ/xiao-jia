/* Everything that stands on the pool deck: loungers, parasols, side table, towel shelf, kickboard rack, shower, plants.
   All shapes are built here from a few small modelling helpers, no textures, no outside models. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { cyl, lathe, mat, mergeStatic, piece, put, rbox, sph, type ColorName, type Piece } from "../shared/kit";

/* ------------------------------------------------ modelling helpers ------------------------------------------------ */
type V = THREE.Vector3;
type P2 = [number, number];
const v3 = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;
const rad = THREE.MathUtils.degToRad;
const TAU = Math.PI * 2;

function geometry(pos: number[], idx: number[], nor?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}
/** Turns the winding so that a closed skin faces outwards. */
function outward(pos: number[], idx: number[]): number[] {
  let vol = 0;
  const p = (i: number) => v3(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
  for (let i = 0; i < idx.length; i += 3) vol += p(idx[i]!).dot(p(idx[i + 1]!).cross(p(idx[i + 2]!)));
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!];
  return idx;
}
/** Closed skin over rings with the same number of points. soft = the ends shade round, hard = flat ends. */
function loft(rings: V[][], ends: "soft" | "hard" = "soft", capEnd = true): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], n = rings[0]!.length;
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n;
    idx.push(a, b, d, a, d, c);
  }
  (capEnd ? [0, rings.length - 1] : [0]).forEach((ri, e) => {
    const r = rings[ri]!, mid = r.reduce((s, p) => s.add(p), v3(0, 0, 0)).multiplyScalar(1 / n);
    let base = ri * n;
    if (ends === "hard") { base = pos.length / 3; for (const p of r) pos.push(p.x, p.y, p.z); }
    const c = pos.length / 3; pos.push(mid.x, mid.y, mid.z);
    for (let j = 0; j < n; j++) { const a = base + j, b = base + ((j + 1) % n); if (e) idx.push(a, b, c); else idx.push(b, a, c); }
  });
  return geometry(pos, outward(pos, idx));
}
/** Open sheet over a grid of points; `out` says which side it is seen from. */
function sheet(rows: V[][], out: V): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], n = rows[0]!.length;
  for (const r of rows) for (const p of r) pos.push(p.x, p.y, p.z);
  const at = (i: number) => v3(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
  let s = 0;
  const tri = (a: number, b: number, c: number) => {
    const nn = at(b).sub(at(a)).cross(at(c).sub(at(a)));
    if (nn.lengthSq() < 1e-14) return;
    s += nn.dot(out); idx.push(a, b, c);
  };
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
    tri(a, b, d); tri(a, d, c);
  }
  if (s < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!];
  return geometry(pos, idx);
}
interface TubeOpts { seg?: number; closed?: boolean; up?: V; /** second half axis (along `up`) as a share of r */ flat?: number; round?: boolean; ends?: "soft" | "hard" }
/** Tube along points. r may change along the way; `flat` makes the section oval; round = domed ends. */
function tube(pts: V[], r: number | ((t: number) => number), o: TubeOpts = {}): THREE.BufferGeometry {
  const { seg = 8, closed = false, up = v3(0, 1, 0), flat = 1, round = true, ends = "soft" } = o;
  const N = pts.length, R = (t: number) => (typeof r === "number" ? r : r(t));
  const rings: V[][] = [];
  const ring = (c: V, t: V, q: number) => {
    const side = up.clone().cross(t).normalize(), nn = t.clone().cross(side).normalize();
    rings.push(Array.from({ length: seg }, (_, j) => { const a = ((j + 0.5) / seg) * TAU; return c.clone().addScaledVector(side, Math.cos(a) * q).addScaledVector(nn, Math.sin(a) * q * flat); }));
  };
  const tan = (i: number) => {
    const a = closed ? pts[(i - 1 + N) % N]! : pts[Math.max(0, i - 1)]!, b = closed ? pts[(i + 1) % N]! : pts[Math.min(N - 1, i + 1)]!, c = pts[i]!;
    const d1 = c.clone().sub(a), d2 = b.clone().sub(c);
    return d1.lengthSq() < 1e-12 ? d2.normalize() : d2.lengthSq() < 1e-12 ? d1.normalize() : d1.normalize().add(d2.normalize()).normalize();
  };
  if (closed) {
    for (let i = 0; i <= N; i++) ring(pts[i % N]!, tan(i % N), R(i / N));
    // weld the last ring on the first one, no caps
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i < N; i++) for (const p of rings[i]!) pos.push(p.x, p.y, p.z);
    for (let i = 0; i < N; i++) for (let j = 0; j < seg; j++) {
      const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = ((i + 1) % N) * seg + j, d = ((i + 1) % N) * seg + ((j + 1) % seg);
      idx.push(a, b, d, a, d, c);
    }
    return geometry(pos, outward(pos, idx));
  }
  const t0 = tan(0), t1 = tan(N - 1);
  if (round) { ring(pts[0]!.clone().addScaledVector(t0, -R(0) * 0.8 * Math.min(1, flat * 1.5)), t0, R(0) * 0.5); ring(pts[0]!.clone().addScaledVector(t0, -R(0) * 0.42 * Math.min(1, flat * 1.5)), t0, R(0) * 0.86); }
  for (let i = 0; i < N; i++) ring(pts[i]!, tan(i), R(i / (N - 1)));
  if (round) { ring(pts[N - 1]!.clone().addScaledVector(t1, R(1) * 0.42 * Math.min(1, flat * 1.5)), t1, R(1) * 0.86); ring(pts[N - 1]!.clone().addScaledVector(t1, R(1) * 0.8 * Math.min(1, flat * 1.5)), t1, R(1) * 0.5); }
  return loft(rings, ends);
}
/** Smooth run of points through a few handles. */
const curve = (pts: V[], n: number, tension = 0.5) => new THREE.CatmullRomCurve3(pts, false, "catmullrom", tension).getPoints(n);

/** Outline of a rounded rectangle, counter-clockwise, n steps per corner. */
function roundRect(w: number, h: number, r: number, n = 4): P2[] {
  const out: P2[] = [];
  ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as P2[]).forEach(([sx, sy], q) => {
    for (let i = 0; i <= n; i++) { const a = (q + i / n) * (Math.PI / 2); out.push([sx * (w / 2 - r) + Math.cos(a) * r, sy * (h / 2 - r) + Math.sin(a) * r]); }
  });
  return out;
}
const circle = (r: number, n: number): P2[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r]);

/** Flat plate with a truly rounded edge: outline in x/z (y in the outline becomes -z), lying from y = 0 to y = h. Optional hole. */
function slab(outline: P2[], h: number, r: number, hole?: P2[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  r = Math.min(r, h / 2);
  const wall = (pts: P2[], sign: number) => {
    const n = pts.length, first = pos.length / 3;
    const nn = pts.map((_, i) => { const a = pts[(i - 1 + n) % n]!, b = pts[(i + 1) % n]!; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [(dy / l) * sign, (-dx / l) * sign] as P2; });
    const rows: [number, number, number][] = [[r, 0, -1], [0, r, 0], [0, h - r, 0], [r, h, 1]];
    for (const [inset, y, up] of rows) pts.forEach((p, i) => {
      const m = nn[i]!; pos.push(p[0] - m[0] * inset, y, -(p[1] - m[1] * inset));
      if (up) nor.push(0, up, 0); else nor.push(m[0], 0, -m[1]);
    });
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) {
      const a = first + k * n + i, b = first + k * n + ((i + 1) % n), c = a + n, d = b + n;
      if (sign > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
    }
    return { bottom: first, top: first + 3 * n, n };
  };
  const A = wall(outline, 1), B = hole ? wall(hole, -1) : null;
  const flat2 = (s: number, n: number) => Array.from({ length: n }, (_, i) => new THREE.Vector2(pos[(s + i) * 3]!, -pos[(s + i) * 3 + 2]!));
  const ids = [...Array.from({ length: A.n }, (_, i) => i), ...(B ? Array.from({ length: B.n }, (_, i) => A.n + i) : [])];
  for (const f of THREE.ShapeUtils.triangulateShape(flat2(A.top, A.n), B ? [flat2(B.top, B.n)] : [])) {
    const tri = f.map((q) => ids[q!]!) as [number, number, number];
    const at = (start: "top" | "bottom") => tri.map((q) => (q < A.n ? A[start] + q : B![start] + q - A.n)) as [number, number, number];
    const t = at("top"), b = at("bottom");
    const p = (i: number) => new THREE.Vector2(pos[i * 3]!, -pos[i * 3 + 2]!);
    const ccw = p(t[1]).sub(p(t[0])).cross(p(t[2]).sub(p(t[0]))) > 0;
    if (ccw) { idx.push(t[0], t[1], t[2], b[0], b[2], b[1]); } else { idx.push(t[0], t[2], t[1], b[0], b[1], b[2]); }
  }
  return geometry(pos, idx, nor);
}
/** Turn first (yaw), then tilt, the way a leaf or a leg is set on its stem. */
function aim(m: THREE.Object3D, yaw: number, pitch = 0, roll = 0) { m.rotation.order = "YXZ"; m.rotation.set(pitch, yaw, roll); return m; }

/* ---------------------------------------------------- lounger ---------------------------------------------------- */
/** Quilted pad along z, from z0 to z1, centred on y = 0. Round nose ends, soft channels between the puffs. */
function pad(w: number, th: number, z0: number, z1: number, puffs: number): THREE.BufferGeometry {
  const R = th / 2, RC = 0.085, L = z1 - z0, N = 14;
  const st: { z: number; pinch: number }[] = [{ z: z0 + R * 0.03, pinch: 0 }, { z: z0 + R * 0.34, pinch: 0 }, { z: z0 + RC, pinch: 0 }];
  for (let p = 0; p < puffs; p++) {
    const a = z0 + (L * p) / puffs, l = L / puffs;
    if (p) st.push({ z: a, pinch: 1 }, { z: a + 0.035, pinch: 0.3 });
    st.push({ z: a + l / 2, pinch: 0 });
    if (p < puffs - 1) st.push({ z: a + l - 0.035, pinch: 0.3 });
  }
  st.push({ z: z1 - RC, pinch: 0 }, { z: z1 - R * 0.34, pinch: 0 }, { z: z1 - R * 0.03, pinch: 0 });
  const round = (r: number, d: number) => (d >= r ? 0 : r - Math.sqrt(r * r - (r - d) ** 2));
  return loft(st.map(({ z, pinch }) => {
    const d = Math.min(z - z0, z1 - z), hw = w / 2 - round(RC, d) - pinch * 0.004, hh = R - round(R, d), top = hh - pinch * 0.048;
    return Array.from({ length: N }, (_, j) => {
      const a = ((j + 0.5) / N) * TAU, c = Math.cos(a), q = Math.sin(a), y = Math.sign(q) * Math.abs(q) ** 0.62;
      return v3(hw * Math.sign(c) * Math.abs(c) ** 0.42, y * (y > 0 ? top : hh), z);
    });
  }));
}
const flatLoop = (w: number, l: number, r: number, y: number, z: number, n = 4) => roundRect(w, l, r, n).map(([a, b]) => v3(a, y, z + b));

export function buildLounger(cushion: ColorName = "sky"): Piece {
  const g = new THREE.Group();
  const W = 0.74, L = 1.85, TH = 0.13, TOP = 0.3, MID = TOP - TH / 2, RAIL = 0.145;
  const hinge = -0.08, backLen = 0.84;
  const cloth = mat(cushion, "fabric"), trim = mat("cream", "fabric"), rail = mat("porcelain", "satin"), wood = mat("oak", "satin");
  const towel = mat(cushion === "apricot" || cushion === "butter" ? "sky" : "apricot", "fabric");

  // one bent tube all the way round, four tapered legs
  put(g, tube(flatLoop(W - 0.056, L - 0.056, 0.17, RAIL, 0), 0.028, { closed: true, seg: 7 }), rail);
  for (const x of [-0.17, 0.17]) put(g, tube([v3(x, RAIL - 0.008, -0.9), v3(x, RAIL - 0.008, 0.9)], 0.015, { seg: 5, round: false }), rail);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    put(g, tube([v3(sx * 0.362, 0, sz * 0.712), v3(sx * 0.36, 0.012, sz * 0.708), v3(sx * 0.338, RAIL - 0.006, sz * 0.655)], (t) => [0.012, 0.018, 0.0265][Math.round(t * 2)]!, { seg: 8, up: v3(0, 0, 1), round: false }), wood);

  // seat pad with a cord round its edge
  const seat0 = hinge + TH / 2, seat1 = L / 2 - 0.015;
  put(g, pad(0.68, TH, seat0, seat1, 3), cloth, { at: [0, MID, 0] });
  const cord = (z0: number, z1: number, y: number) => tube(flatLoop(0.684, z1 - z0 - 0.004, 0.085, y, (z0 + z1) / 2, 3), 0.0105, { closed: true, seg: 4 });
  put(g, cord(seat0, seat1, MID), trim);

  // towel laid over one side at the foot end, two woven bands near the hem
  const path = curve([v3(0.15, 0.31, 0), v3(0.25, 0.311, 0), v3(0.318, 0.298, 0), v3(0.36, 0.25, 0), v3(0.368, 0.17, 0), v3(0.378, 0.085, 0)], 20);
  const strip = (pts: V[], w: number, h: number) => loft(pts.map((p, i) => {
    const t = pts[Math.min(pts.length - 1, i + 1)]!.clone().sub(pts[Math.max(0, i - 1)]!).normalize(), up = v3(-t.y, t.x, 0), q = w / 2;
    return ([[-q, 0], [-q + 0.008, h], [q - 0.008, h], [q, 0], [q - 0.008, -h], [-q + 0.008, -h]] as P2[]).map(([dz, dn]) => p.clone().addScaledVector(up, dn).add(v3(0, 0, 0.745 + dz)));
  }), "hard");
  put(g, strip([0, 3, 6, 8, 10, 12, 14, 17, 20].map((i) => path[i]!), 0.26, 0.013), towel);
  for (const i of [16, 18]) put(g, strip([path[i]!, path[i]!.clone().lerp(path[i + 1]!, 0.75)], 0.264, 0.0155), trim);

  // raised back: own frame, pad, head roll; turns round the nose of its pad so the pads always touch
  const back = new THREE.Group(); back.name = "mv-back"; back.position.set(0, MID, hinge); g.add(back);
  put(back, pad(0.68, TH, -backLen, TH / 2, 3), cloth);
  put(back, cord(-backLen, TH / 2, 0), trim);
  const FY = -TH / 2 - 0.014;
  const u = roundRect(0.56, 1.5, 0.12, 3).filter(([, b]) => b < 0).map(([a, b]) => v3(a, FY, b + 0.75 - backLen + 0.03));
  u.unshift(v3(-0.28, FY, -0.03)); u.push(v3(0.28, FY, -0.03));
  put(back, tube(u, 0.02, { seg: 6, round: false }), rail);
  for (const z of [-0.22, -0.44, -0.66]) put(back, loft([-0.27, 0.27].map((x) => ([[-0.045, 0], [-0.038, 0.012], [0.038, 0.012], [0.045, 0], [0.038, -0.01], [-0.038, -0.01]] as P2[]).map(([dz, dy]) => v3(x, FY + dy, z + dz))), "hard"), wood);
  // head roll with gathered ends, held by two straps over the top edge
  const rollZ = -backLen + 0.17, rollY = TH / 2 + 0.045;
  put(back, lathe([[0, -0.232], [0.032, -0.238], [0.056, -0.218], [0.068, -0.17], [0.071, 0], [0.068, 0.17], [0.056, 0.218], [0.032, 0.238], [0, 0.232]], 14), trim, { at: [0, rollY, rollZ], rot: [0, 0, Math.PI / 2], scale: [0.78, 1, 1.15] });
  for (const x of [-0.14, 0.14]) {
    const arc = [-55, -15, 25, 62, 100, 140].map((d, i) => v3(x, rollY + Math.sin(rad(d)) * 0.059, rollZ + Math.cos(rad(d)) * (i ? 0.0865 : 0.08)));
    const line = [...arc, v3(x, TH / 2 - 0.006, -backLen + 0.045), v3(x, 0.035, -backLen - 0.004), v3(x, -0.035, -backLen - 0.004), v3(x, FY + 0.01, -backLen + 0.05)];
    put(back, loft(line.map((p, i) => {
      const t = line[Math.min(line.length - 1, i + 1)]!.clone().sub(line[Math.max(0, i - 1)]!).normalize(), up = v3(0, -t.z, t.y);
      return ([[-0.021, -0.005], [-0.017, 0.005], [0.017, 0.005], [0.021, -0.005]] as P2[]).map(([dx, dn]) => p.clone().addScaledVector(up, dn).add(v3(dx, 0, 0)));
    }), "hard"), cloth);
  }
  // prop: hangs under the back, its foot always rests on the rails
  const prop = new THREE.Group(); prop.name = "mv-prop"; prop.position.set(0, FY - 0.004, -0.5); back.add(prop);
  const PL = 0.31;
  for (const x of [-0.17, 0.17]) put(prop, tube([v3(x, 0, 0), v3(x, 0, PL)], 0.013, { seg: 5, round: false }), rail);
  put(prop, tube([v3(-0.21, 0, PL), v3(0.21, 0, PL)], 0.013, { seg: 5, round: false }), rail);
  mergeStatic(prop); mergeStatic(back); mergeStatic(g);
  const RAISED = rad(32);
  const animate = (k: number) => {
    const a = RAISED * (1 - THREE.MathUtils.clamp(k, 0, 1));
    back.rotation.x = a;
    // height of the prop's top above the rails decides how far it swings down
    const y = MID + (FY - 0.004) * Math.cos(a) + 0.5 * Math.sin(a) - (RAIL + 0.02);
    prop.rotation.x = Math.asin(THREE.MathUtils.clamp(y / PL, 0, 1)) - a;
  };
  animate(0);
  return piece("lounger", g, {
    label: "躺椅遮陽傘", footprint: [0.78, L], height: 0.83,
    anchors: [{ name: "lie", at: [0, TOP, 0.1], facing: 0, pose: "sleep", approach: [-0.72, 0.3] }],
  }, animate);
}

/* ---------------------------------------------------- parasol ---------------------------------------------------- */
export function buildUmbrella(a: ColorName = "apricot", b: ColorName = "cream"): Piece {
  const g = new THREE.Group();
  const R = 1.17, RISE = 0.45, APEX = 2.1, SEG = 8, half = Math.PI / SEG;
  const wood = mat("oak", "satin"), base = mat("porcelain", "satin");
  const cols = [mat(a, "fabric"), mat(b, "fabric")];

  put(g, lathe([[0, 0], [0.24, 0], [0.268, 0.016], [0.272, 0.05], [0.25, 0.092], [0.16, 0.12], [0.08, 0.134], [0.058, 0.16], [0.05, 0.262], [0.026, 0.274]], 20), base);
  put(g, cyl(0.027, 0.029, 1.9, 9, true), wood, { at: [0, 1.17, 0] });

  const canopy = new THREE.Group(); canopy.name = "mv-canopy"; canopy.position.y = APEX; g.add(canopy);
  /** point of the cloth: segment i, u across 0..1, q from the top 0..1. Ribs arch, the cloth between them hangs a little. */
  const rib = (q: number) => -RISE * (0.26 * q + 0.74 * q * q);
  const cloth = (i: number, u: number, q: number, dy = 0, off = 0): V => {
    const f = (u - 0.5) * 2 * half, th = i * 2 * half + f, bow = 1 - (2 * u - 1) ** 2;
    const chord = Math.cos(half) / Math.cos(f), r = q * R * chord * (1 - 0.03 * bow * q) - off;
    return v3(Math.sin(th) * r, rib(q) - 0.03 * bow * Math.sin(Math.PI * Math.min(1, q * 0.8)) + dy, Math.cos(th) * r);
  };
  const u4 = [0, 0.25, 0.5, 0.75, 1], u8 = Array.from({ length: 9 }, (_, i) => i / 8);
  /** on eight steps the odd points sit exactly between their neighbours, so the finer skirt closes on the roof */
  const rim = (i: number, j: number, off: number, dy: number) => (j % 2 ? cloth(i, (j - 1) / 8, 1, dy, off).lerp(cloth(i, (j + 1) / 8, 1, dy, off), 0.5) : cloth(i, j / 8, 1, dy, off));
  const drop = (j: number) => -(0.066 + 0.07 * [0, 0.86, 1, 0.86][j % 4]!);
  for (let i = 0; i < SEG; i++) {
    const m = cols[i % 2]!, th = i * 2 * half, out = v3(Math.sin(th), 0, Math.cos(th)), J = u8.map((_, j) => j);
    put(canopy, sheet([...[0.04, 0.36, 0.68, 0.93].map((q) => u4.map((u) => cloth(i, u, q))), u4.map((u) => cloth(i, u, 1, -0.012))], v3(0, 1, 0)), m);
    put(canopy, sheet([J.map((j) => rim(i, j, 0, -0.012)), J.map((j) => rim(i, j, -0.004, drop(j)))], out), m);
    put(canopy, sheet([J.map((j) => rim(i, j, -0.004, drop(j))), J.map((j) => rim(i, j, 0.016, drop(j) - 0.004)), J.map((j) => rim(i, j, 0.028, -0.04))], out.clone().multiplyScalar(-1)), m);
    put(canopy, sheet([u4.map((u) => cloth(i, u, 0.04, -0.03)), u4.map((u) => cloth(i, u, 1, -0.04, 0.028))], v3(0, -1, 0)), m);
    // small second roof over the vent
    put(canopy, sheet([[0.0, 0.056], [0.13, 0.053], [0.25, 0.05]].map(([q, d]) => [0, 0.5, 1].map((u) => cloth(i, u, q!, d!))), v3(0, 1, 0)), cols[(i + 1) % 2]!);
    put(canopy, sheet([[0.25, 0.05], [0.25, 0.014]].map(([q, d]) => [0, 0.5, 1].map((u) => cloth(i, u, q!, d!))), out), cols[(i + 1) % 2]!);
    // ribs and stretchers
    const ra = th + half, at = (r: number, y: number) => v3(Math.sin(ra) * r, y, Math.cos(ra) * r);
    put(canopy, tube([at(0.03, -0.045), at(R * 0.55, rib(0.55) - 0.045), at(R * 0.965, rib(0.965) - 0.046)], 0.012, { seg: 4, round: false }), wood, { shadow: false });
    put(canopy, tube([at(0.04, -0.52), at(R * 0.5, rib(0.5) - 0.045)], 0.009, { seg: 4, round: false }), wood, { shadow: false });
  }
  put(canopy, cyl(0.05, 0.05, 0.075, 10), wood, { at: [0, -0.52, 0] });
  put(canopy, lathe([[0.034, -0.03], [0.042, -0.012], [0.022, 0.014], [0.034, 0.036], [0.036, 0.06], [0.022, 0.08], [0, 0.086]], 12), wood, { at: [0, 0.074, 0] });
  mergeStatic(canopy); mergeStatic(g);
  return piece("umbrella", g, { footprint: [0.55, 0.55], height: 2.26, anchors: [] }, (_k, t) => {
    canopy.rotation.x = Math.sin(t * 0.8) * 0.011 + Math.sin(t * 1.9) * 0.004;
    canopy.rotation.z = Math.cos(t * 0.63) * 0.011;
  });
}

/* --------------------------------------------------- side table --------------------------------------------------- */
export function buildSideTable(): Piece {
  const g = new THREE.Group(), H = 0.36, R = 0.24;
  const top = mat("cream", "satin"), wood = mat("oak", "satin"), glass = mat("glass", "glass"), warm = mat("apricot", "satin"), yellow = mat("butter", "satin"), dark = mat("ink", "gloss");
  // tray top with a raised lip
  put(g, lathe([[0, H - 0.052], [R - 0.06, H - 0.05], [R - 0.01, H - 0.034], [R, H - 0.006], [R - 0.007, H + 0.015], [R - 0.02, H + 0.01], [R - 0.028, H], [0, H]], 26), top);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 6, d = (r: number, y: number) => v3(Math.sin(a) * r, y, Math.cos(a) * r);
    put(g, tube([d(0.205, 0), d(0.202, 0.014), d(0.145, H - 0.045)], (t) => [0.011, 0.017, 0.027][Math.round(t * 2)]!, { seg: 7, up: v3(Math.cos(a), 0, -Math.sin(a)), round: false }), wood);
  }
  const drink = (x: number, z: number, juice: THREE.Material, other: THREE.Material, turn: number) => {
    const d = new THREE.Group(); d.position.set(x, H, z); d.rotation.y = turn; g.add(d);
    put(d, lathe([[0, 0.006], [0.036, 0.006], [0.053, 0.108], [0, 0.108]], 12), juice);
    put(d, lathe([[0, 0], [0.041, 0], [0.047, 0.012], [0.065, 0.158], [0.061, 0.158]], 14), glass, { shadow: false });
    put(d, slab(roundRect(0.042, 0.042, 0.011, 1), 0.038, 0.009), top, { at: [-0.014, 0.088, 0.018], rot: [0.35, 0.5, 0.25] });
    put(d, tube([v3(0.024, 0.02, -0.004), v3(-0.024, 0.19, -0.016), v3(-0.034, 0.21, -0.018), v3(-0.078, 0.226, -0.02)], 0.009, { seg: 6, round: false, ends: "hard" }), other);
    // citrus wheel pushed on the rim: peel, pith, five wedges
    const w = new THREE.Group(); w.position.set(0.062, 0.165, 0.006); w.rotation.set(0, 0.15, -0.12); d.add(w);
    put(w, cyl(0.05, 0.05, 0.018, 14), other === top ? yellow : other, { rot: [Math.PI / 2, 0, 0] });
    for (const f of [0, Math.PI]) {
      const face = new THREE.Group(); face.rotation.y = f; w.add(face);
      put(face, new THREE.CircleGeometry(0.043, 12), top, { at: [0, 0, 0.0098], shadow: false });
      const wedge = Array.from({ length: 5 }, (_, i) => new THREE.CircleGeometry(0.03, 2, (i / 5) * TAU + 0.17, TAU / 5 - 0.34).translate(Math.cos((i + 0.5) / 5 * TAU) * 0.0075, Math.sin((i + 0.5) / 5 * TAU) * 0.0075, 0.0112));
      put(face, mergeGeometries(wedge), other === top ? yellow : other, { shadow: false });
    }
  };
  drink(-0.092, -0.05, warm, yellow, 0.35);
  drink(0.075, -0.095, yellow, warm, -0.45);
  // folded sunglasses, chunky
  const s = new THREE.Group(); s.position.set(0.03, H, 0.115); s.rotation.y = 0.3; g.add(s);
  for (const x of [-0.05, 0.05]) put(s, slab(roundRect(0.086, 0.066, 0.03, 2), 0.018, 0.008), dark, { at: [x, 0.034, 0.004], rot: [Math.PI / 2 - 0.42, 0, 0] });
  put(s, tube([v3(-0.09, 0.058, -0.012), v3(0, 0.066, -0.014), v3(0.09, 0.058, -0.012)], 0.0075, { seg: 5 }), warm);
  put(s, tube([v3(-0.088, 0.054, -0.02), v3(0.05, 0.016, -0.04)], 0.007, { seg: 5, round: false }), warm);
  put(s, tube([v3(0.088, 0.054, -0.02), v3(-0.05, 0.016, -0.05)], 0.007, { seg: 5, round: false }), warm);
  mergeStatic(g);
  return piece("side-table", g, { footprint: [0.48, 0.48], height: 0.6, anchors: [] });
}

/* ---------------------------------------------------- beach bag ---------------------------------------------------- */
/** The open bag beside a lounger: a book and a rolled towel stick out. */
export function buildBeachBag(): Piece {
  const g = new THREE.Group(), cloth = mat("cream", "fabric"), band = mat("apricot", "fabric"), oak = mat("oak", "satin");
  put(g, rbox(0.36, 0.22, 0.18, 0.05), cloth, { at: [0, 0.11, 0] });
  put(g, rbox(0.366, 0.06, 0.186, 0.028), band, { at: [0, 0.05, 0] });
  for (const z of [-0.07, 0.07]) put(g, tube([v3(-0.09, 0.2, z), v3(-0.075, 0.31, z * 1.25), v3(0.075, 0.31, z * 1.25), v3(0.09, 0.2, z)], 0.01, { seg: 6 }), oak);
  put(g, rbox(0.15, 0.2, 0.03, 0.006), mat("denim", "satin"), { at: [-0.05, 0.22, 0.01], rot: [0.1, 0, 0.12] });
  put(g, cyl(0.045, 0.045, 0.2, 12), mat("sky", "fabric"), { at: [0.1, 0.2, 0], rot: [0, 0, -0.2] });
  mergeStatic(g);
  return piece("beach-bag", g, { footprint: [0.36, 0.2], height: 0.32, anchors: [] });
}

/* --------------------------------------------------- towel shelf -------------------------------------------------- */
/** Rolled towel lying along z, end with the spiral towards +Z: body, shaded end and the spiral ribbon in front of it. */
function towelRoll(r: number, len: number) {
  const N = 12, ring = (q: number, z: number) => Array.from({ length: N }, (_, j) => { const a = (j / N) * TAU; return v3(Math.cos(a) * q, Math.sin(a) * q * 0.94, z); });
  const body = loft([ring(r * 0.97, -len / 2), ring(r, len / 2 - 0.022), ring(r * 0.93, len / 2 - 0.0015)], "hard", false);
  const core = new THREE.CircleGeometry(r * 0.93, N); core.scale(1, 0.94, 1); core.translate(0, 0, len / 2 - 0.0015);
  const turns = 2.35, S = 19, pitch = (r * 0.94 - 0.012) / turns, a: V[] = [], b: V[] = [];
  for (let i = 0; i <= S; i++) {
    const q = Math.sqrt(i / S) * turns, th = -q * TAU + 0.4, o = 0.01 + q * pitch, wd = pitch * 0.66;
    const p = (rr: number) => v3(Math.cos(th) * rr, Math.sin(th) * rr * 0.94, len / 2 + 0.006);
    a.push(p(Math.max(0.001, o - wd / 2))); b.push(p(o + wd / 2 - 0.001));
  }
  return { body, core, ribbon: sheet([a, b], v3(0, 0, 1)) };
}
export function buildTowelShelf(): Piece {
  const g = new THREE.Group(), W = 0.95, D = 0.42, H = 1.05;
  const frame = mat("porcelain", "satin"), wood = mat("oak", "satin"), weave = mat("sand", "fabric"), white = mat("cream", "fabric");
  const tone = [[mat("sky", "fabric"), mat("denim", "fabric")], [white, weave]] as const;
  // two bent side hoops on small wheels
  for (const s of [-1, 1]) {
    const pts = roundRect(D - 0.044, H - 0.077, 0.14, 3).map(([z, y]) => v3(s * (W / 2 - 0.022), y + (H + 0.033) / 2, z));
    put(g, tube(pts, 0.021, { closed: true, seg: 6, up: v3(1, 0, 0) }), frame);
    for (const z of [-0.115, 0.115]) put(g, cyl(0.038, 0.038, 0.032, 8), wood, { at: [s * (W / 2 - 0.022), 0.038, z], rot: [0, 0, Math.PI / 2] });
  }
  const low = 0.13, high = 0.66;
  for (const y of [low, high]) put(g, slab(roundRect(W - 0.045, D - 0.05, 0.05, 2), 0.034, 0.012), wood, { at: [0, y, 0] });
  const r = 0.092, roll = towelRoll(r, 0.34);
  const place = (x: number, y: number, c: 0 | 1, turn: number, z = 0.01) => {
    const [m, d] = tone[c];
    for (const [q, w] of [[roll.body, m], [roll.core, d], [roll.ribbon, m]] as const) put(g, q, w, { at: [x, y + r * 0.94, z], rot: [0, 0, turn] });
  };
  [-0.291, -0.097, 0.097, 0.291].forEach((x, i) => place(x, high + 0.034, 0, i * 0.35, 0.008));
  [-0.194, 0, 0.194].forEach((x, i) => place(x, high + 0.034 + r * 1.6, 1, i * 0.3 + 0.2, 0.0));
  // soft basket with a thick rolled rim, used towels inside
  const by = low + 0.034, ring = (w: number, d: number, y: number, r2: number) => roundRect(w, d, r2, 3).map(([x, z]) => v3(x, by + y, z));
  put(g, loft([ring(0.57, 0.25, 0, 0.1), ring(0.62, 0.29, 0.03, 0.12), ring(0.655, 0.32, 0.14, 0.14), ring(0.64, 0.31, 0.24, 0.14)]), weave);
  put(g, tube(ring(0.645, 0.315, 0.245, 0.14), 0.02, { closed: true, seg: 5 }), wood);
  for (const [x, z, y, t, m] of [[-0.115, 0.0, 0.24, 0.5, tone[0][0]], [0.1, 0.0, 0.245, 1.1, white]] as const)
    put(g, tube([v3(0, 0, -0.08), v3(0, 0.014, 0), v3(0, 0, 0.08)], 0.085, { seg: 9 }), m, { at: [x, by + y, z], rot: [0, t, 0] });
  mergeStatic(g);
  return piece("towel-shelf", g, { footprint: [W, D], height: H, anchors: [] });
}

/* ------------------------------------------------- kickboard rack ------------------------------------------------- */
export function buildBoardRack(): Piece {
  const g = new THREE.Group(), W = 1.0, D = 0.4;
  const frame = mat("porcelain", "satin"), wood = mat("oak", "satin"), foam = [mat("sky", "matte"), mat("butter", "matte"), mat("apricot", "matte")];
  put(g, slab(roundRect(W - 0.02, D - 0.02, 0.15, 3), 0.045, 0.016), wood, { at: [0, 0.045, 0] });
  for (const x of [-0.36, 0.36]) for (const z of [-0.1, 0.1]) put(g, cyl(0.032, 0.024, 0.05, 6), wood, { at: [x, 0.025, z] });
  // rail that holds everything upright, on four posts
  put(g, tube(flatLoop(W - 0.036, D - 0.036, 0.15, 0.27, 0, 3), 0.018, { closed: true, seg: 6 }), frame);
  for (const x of [-0.3, 0.3]) for (const z of [-1, 1]) put(g, cyl(0.013, 0.013, 0.19, 6, true), frame, { at: [x, 0.175, z * (D / 2 - 0.018)] });
  // boards like toast in a rack, turned a little so their faces show
  const w = 0.3, h = 0.47, arch: P2[] = [];
  for (let i = 0; i <= 7; i++) { const a = (i / 7) * Math.PI; arch.push([Math.cos(a) * (w / 2), h - 0.17 + Math.sin(a) * 0.17]); }
  const c = 0.05; arch.push([-w / 2, c], [-w / 2 + c * 0.3, c * 0.3], [-w / 2 + c, 0], [w / 2 - c, 0], [w / 2 - c * 0.3, c * 0.3], [w / 2, c]);
  const grip: P2[] = roundRect(0.1, 0.042, 0.021, 1).map(([x, y]) => [x, y + h - 0.085]);
  const board = slab(arch, 0.052, 0.02, grip);
  [0, 1, 2, 0, 1].forEach((m, i) => put(g, board, foam[m]!, { at: [-0.335 + i * 0.135, 0.088, -0.01], rot: [Math.PI / 2, 0, 0] }));
  g.children.slice(-5).forEach((o, i) => { o.rotation.order = "YXZ"; o.rotation.set(Math.PI / 2, rad(52), 0); o.rotation.z = rad(i % 2 ? 1.5 : -1); });
  // two noodles leaning in the free end
  put(g, tube(curve([v3(0.32, 0.12, 0.05), v3(0.352, 0.5, 0.035), v3(0.335, 0.86, 0.0), v3(0.245, 1.16, -0.02)], 7), 0.038, { seg: 7, up: v3(0, 0, 1) }), foam[2]!);
  put(g, tube(curve([v3(0.38, 0.12, -0.05), v3(0.395, 0.45, -0.06), v3(0.415, 0.74, -0.055), v3(0.46, 0.97, -0.04)], 7), 0.038, { seg: 7, up: v3(0, 0, 1) }), foam[0]!);
  mergeStatic(g);
  return piece("board-rack", g, { footprint: [W, D], height: 1.2, anchors: [] });
}

/* ----------------------------------------------------- shower ----------------------------------------------------- */
export function buildShower(): Piece {
  const g = new THREE.Group();
  const body = mat("sky", "satin"), white = mat("porcelain", "satin"), metal = mat("steel", "metal"), wood = mat("oak", "satin");
  const cz = -0.3, pz = 0.05, PR = 0.33;
  // slatted round foot plate
  put(g, tube(circle(PR, 22).map(([x, z]) => v3(x, 0.032, pz + z)), 0.024, { closed: true, seg: 6 }), wood);
  const n = 7, sw = 0.074;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.089, inner = Math.abs(x) + sw / 2 - 0.012, half = Math.sqrt(Math.max(0, (PR - 0.004) ** 2 - inner ** 2));
    put(g, loft([-half, half].map((z) => ([[-sw / 2, 0.012], [-sw / 2, 0.04], [-sw / 2 + 0.011, 0.05], [sw / 2 - 0.011, 0.05], [sw / 2, 0.04], [sw / 2, 0.012]] as P2[]).map(([dx, y]) => v3(x + dx, y, pz + z))), "hard"), wood);
  }
  // column, bent neck, rain head
  put(g, lathe([[0.09, 0], [0.098, 0.012], [0.09, 0.034], [0.074, 0.052], [0.07, 0.12], [0.064, 0.9], [0.058, 1.4], [0.05, 1.446], [0.024, 1.466]], 16), body, { at: [0, 0, cz] });
  const neck = [v3(0, 1.44, cz), v3(0, 1.66, cz)];
  for (let i = 1; i <= 8; i++) { const a = (i / 8) * Math.PI; neck.push(v3(0, 1.66 + Math.sin(a) * 0.19, cz + 0.175 - Math.cos(a) * 0.175)); }
  neck.push(v3(0, 1.63, cz + 0.35));
  put(g, tube(neck, 0.024, { seg: 8, up: v3(1, 0, 0), round: false }), metal);
  const hx: [number, number, number] = [0, 1.555, cz + 0.35];
  put(g, lathe([[0, 0], [0.142, 0], [0.157, 0.012], [0.154, 0.03], [0.136, 0.042], [0.06, 0.056], [0.036, 0.075], [0.033, 0.1]], 20), white, { at: hx });
  put(g, new THREE.CircleGeometry(0.125, 18), metal, { at: [0, hx[1] - 0.002, hx[2]], rot: [Math.PI / 2, 0, 0], shadow: false });
  // mixer on the column with one lever
  put(g, cyl(0.046, 0.05, 0.06, 14), white, { at: [0, 1.0, cz + 0.078], rot: [Math.PI / 2, 0, 0] });
  const lever = new THREE.Group(); lever.name = "mv-lever"; lever.position.set(0, 1.0, cz + 0.12); g.add(lever);
  put(lever, cyl(0.03, 0.036, 0.034, 12), metal, { rot: [Math.PI / 2, 0, 0] });
  put(lever, tube([v3(0, 0, 0.004), v3(0.075, 0.004, 0.012), v3(0.125, 0.01, 0.022)], (t) => lerp(0.016, 0.021, t), { seg: 7 }), metal);
  // water: strings of drops from the head to the slats, in three sets that run one after the other
  const rain = new THREE.Group(); rain.name = "mv-water"; rain.position.set(0, 0, hx[2]); g.add(rain);
  const STEP = 0.31, drop = new THREE.OctahedronGeometry(1).scale(0.011, 0.052, 0.011);
  const sets = [0, 1, 2].map((q) => { const w = new THREE.Group(); w.name = `mv-drops-${q}`; rain.add(w); return w; });
  [[0, 0], ...circle(0.055, 4), ...circle(0.108, 6)].forEach(([x, z], i) => { for (let j = 1; j <= 5; j++) put(sets[(i * 2) % 3]!, drop, mat("water", "gloss"), { at: [x!, j * STEP, z!], shadow: false }); });
  sets.forEach(mergeStatic);
  mergeStatic(lever); mergeStatic(g);
  const animate = (k: number, t: number) => { lever.rotation.z = -k * 1.1; rain.visible = k > 0.05; sets.forEach((w, i) => { w.position.y = -((t * 1.9 + (i * STEP) / 3) % STEP); }); };
  animate(0, 0);
  return piece("shower", g, { footprint: [0.8, 0.8], height: 1.87, anchors: [{ name: "use", at: [0, 0.05, pz], facing: 0, pose: "stand", approach: [0, 0.75] }] }, animate);
}

/* ----------------------------------------------------- plants ----------------------------------------------------- */
interface BladeOpts { /** start angle above the horizon and how far it bends down, degrees */ rise: number; bend: number; /** how far the halves are lifted (V) or dropped */ fold?: number; thick?: number; /** where the leaf is widest, 0..1 */ wide?: number; ts?: number[]; /** 1 = upper face only, for petals */ sides?: 1 | 2 }
/** The middle line of a leaf that starts at the origin, runs towards +Z and arches down; ts = where to put the points, 0..1. */
function midrib(L: number, rise: number, bend: number, ts: number[]) {
  const pts: V[] = [], dir: V[] = [], nor: V[] = [], p = v3(0, 0, 0);
  ts.forEach((t, i) => {
    if (i) { const m = rad(rise - bend * ((t + ts[i - 1]!) / 2)); p.add(v3(0, Math.sin(m), Math.cos(m)).multiplyScalar(L * (t - ts[i - 1]!))); }
    const a = rad(rise - bend * t);
    pts.push(p.clone()); dir.push(v3(0, Math.sin(a), Math.cos(a))); nor.push(v3(0, Math.cos(a), -Math.sin(a)));
  });
  return { pts, dir, nor };
}
/** Broad round leaf with a crease along the middle, slightly puffed. Points sit closer near the ends so the outline stays round. */
function blade(L: number, W: number, o: BladeOpts): THREE.BufferGeometry {
  const { rise, bend, fold = 14, thick = 0.012, wide = 0.55, ts = [0, 0.13, 0.36, 0.64, 0.87, 0.97, 1], sides = 2 } = o, last = ts.length - 1;
  const { pts, nor } = midrib(L, rise, bend, ts), out: THREE.BufferGeometry[] = [], up = v3(0, Math.cos(rad(rise - bend / 2)), -Math.sin(rad(rise - bend / 2)));
  const half = (t: number) => { const q = t < wide ? (wide - t) / wide : (t - wide) / (1 - wide); return Math.sqrt(Math.max(0, 1 - q ** (t < wide ? 1.7 : 2.2))); };
  for (const s of [-1, 1]) {
    const rim = pts.map((p, i) => { const w = (W / 2) * (i === 0 || i === last ? 0 : half(ts[i]!)); return p.clone().add(v3(s * w * Math.cos(rad(fold)), 0, 0)).addScaledVector(nor[i]!, w * Math.sin(rad(fold))); });
    for (const f of sides === 2 ? [1, -1] : [1]) out.push(sheet([pts.map((p, i) => p.clone().addScaledVector(nor[i]!, f * thick * (i === last ? 0 : 1))), rim], up.clone().multiplyScalar(f)));
  }
  return mergeGeometries(out);
}
/** Palm frond: one folded blade, cut into broad fingers along both edges. */
function frond(L: number, W: number, rise: number, bend: number, fingers = 6): THREE.BufferGeometry {
  const n = fingers, fine = midrib(L, rise, bend, Array.from({ length: n * 4 + 1 }, (_, i) => i / (n * 4))), out: THREE.BufferGeometry[] = [];
  const at = (t: number) => { const i = Math.min(n * 4, Math.max(0, Math.round(t * n * 4))); return { p: fine.pts[i]!, d: fine.dir[i]!, n: fine.nor[i]! }; };
  const len = (t: number) => W * Math.max(0.1, Math.sin(Math.PI * Math.min(1, 0.03 + 0.86 * t ** 0.62)) ** 0.8);
  const reach = (s: number, t: number, q: number) => { // point at share q of the finger that leaves the rib at t
    const m = at(t), a = rad(lerp(8, 58, t)), l = len(t) * q, dn = l * 0.16 + (l * l) / W * 0.3;
    return m.p.clone().add(v3(s * Math.cos(a) * l, 0, 0)).addScaledVector(m.d, Math.sin(a) * l).addScaledVector(m.n, -dn);
  };
  for (const s of [-1, 1]) for (const f of [1, -1]) {
    const pos: V[] = [], idx: number[] = [], add = (p: V) => pos.push(p) - 1;
    const rib = Array.from({ length: n + 1 }, (_, i) => { const m = at(i / n); return add(m.p.clone().addScaledVector(m.n, f * lerp(0.014, 0.004, i / n))); });
    const web = Array.from({ length: n + 1 }, (_, i) => add(reach(s, i / n, 0.7)));
    for (let i = 0; i < n; i++) {
      const a = add(reach(s, (i + 0.25) / n, 0.95)), b = add(reach(s, (i + 0.75) / n, 0.96)), tip = add(reach(s, (i + 0.5) / n, 1.05));
      idx.push(rib[i]!, rib[i + 1]!, web[i + 1]!, rib[i]!, web[i + 1]!, web[i]!, web[i]!, web[i + 1]!, b, web[i]!, b, a, a, b, tip);
    }
    const end = at(1); idx.push(rib[n]!, add(end.p.clone().addScaledVector(end.d, len(1) * 0.9).addScaledVector(end.n, -0.02)), web[n]!);
    let d = 0; const flat = pos.flatMap((p) => [p.x, p.y, p.z]);
    for (let i = 0; i < idx.length; i += 3) d += pos[idx[i + 1]!]!.clone().sub(pos[idx[i]!]!).cross(pos[idx[i + 2]!]!.clone().sub(pos[idx[i]!]!)).dot(fine.nor[n * 2]!);
    if (d * f < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!];
    out.push(geometry(flat, idx));
  }
  return mergeGeometries(out);
}
/** Tapered pot with a thick rounded lip and the soil inside. */
function pot(g: THREE.Group, r: number, h: number, m: THREE.Material, soil: THREE.Material, dip?: THREE.Material) {
  const f = 0.7, side = (t: number) => r * lerp(f, 0.94, t ** 0.85);
  put(g, lathe([[0, 0], [side(0) - 0.022, 0], [side(0.03), 0.018], [side(0.4), h * 0.4], [side(0.8), h * 0.8], [r, h - 0.045], [r + 0.006, h - 0.02], [r - 0.012, h], [r - 0.038, h - 0.012], [r - 0.042, h - 0.05]], 18), m);
  if (dip) put(g, lathe([[side(0) - 0.014, 0.003], [side(0.03) + 0.005, 0.018], [side(0.32) + 0.005, h * 0.32], [side(0.33) + 0.001, h * 0.33]], 22), dip);
  put(g, lathe([[r - 0.038, h - 0.05], [r * 0.4, h - 0.03], [0, h - 0.024]], 12), soil, { shadow: false });
}

export function buildPlanter(kind: "palm" | "bush" | "flower", size = 1): Piece {
  const root = new THREE.Group(), g = new THREE.Group(); g.scale.setScalar(size); root.add(g);
  const light = mat("leaf", "satin"), deep = mat("leafDark", "satin"), soil = mat("soil", "matte");
  let foot = 0.5, height = 1;
  if (kind === "palm") {
    pot(g, 0.235, 0.36, mat("cream", "satin"), soil, mat("apricot", "satin"));
    // stem of stacked, slightly flared rings, leaning a little
    const top = v3(0.06, 1.24, 0.02), line = new THREE.CatmullRomCurve3([v3(-0.02, 0.3, 0), v3(-0.045, 0.6, 0), v3(-0.01, 0.95, 0.01), top]).getSpacedPoints(8);
    for (let i = 0; i < 8; i++) {
      const p = line[i]!, q = line[i + 1]!, r = lerp(0.082, 0.05, (i / 7) ** 0.8), m = put(g, cyl(r * 1.12, r * 0.86, p.distanceTo(q) + 0.012, 10), mat("honey", "matte"));
      m.position.copy(p).lerp(q, 0.5); m.quaternion.setFromUnitVectors(v3(0, 1, 0), q.clone().sub(p).normalize());
    }
    const lowF = frond(0.86, 0.23, 34, 82), highF = frond(0.84, 0.22, 62, 88), tipF = frond(0.6, 0.17, 84, 56, 5);
    for (let i = 0; i < 5; i++) aim(put(g, lowF, deep, { at: [top.x, top.y - 0.02, top.z], scale: 1 + 0.05 * Math.sin(i * 2.4) }), (i / 5) * TAU + 0.35 + 0.1 * Math.sin(i * 3), 0.07 * Math.sin(i * 1.9), 0.1 * Math.cos(i * 2.2));
    for (let i = 0; i < 3; i++) aim(put(g, highF, light, { at: [top.x, top.y, top.z] }), (i / 3) * TAU + 0.9 + 0.14 * Math.sin(i * 2), 0.06 * Math.cos(i * 2), 0.12 * Math.sin(i * 2.6));
    aim(put(g, tipF, light, { at: [top.x, top.y, top.z] }), 0.25);
    foot = 0.5; height = 1.75;
  } else if (kind === "bush") {
    pot(g, 0.25, 0.33, mat("porcelain", "satin"), soil);
    // leaves sit on a mound in a golden-angle spiral, the lower ones larger and hanging over the lip
    put(g, sph(0.2, 9, 6), deep, { at: [0, 0.46, 0], scale: [0.78, 1.25, 0.78], shadow: false });
    const lf = blade(0.29, 0.245, { rise: 28, bend: 96, fold: 9 }), N = 33;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), el = rad(lerp(86, -8, t ** 0.7)), a = i * 2.39996, r = Math.cos(el), jig = Math.sin(i * 7.3);
      aim(put(g, lf, i % 3 === 1 ? deep : light, { at: [Math.sin(a + 0.5) * r * 0.16, 0.42 + Math.sin(el) * 0.33, Math.cos(a + 0.5) * r * 0.16], scale: lerp(0.8, 1.1, t) * (1 + 0.05 * jig) }), a + 0.5, -el * 0.66 + 0.12 * jig, 0.16 * Math.sin(i * 3.1));
    }
    foot = 0.52; height = 0.92;
  } else {
    pot(g, 0.29, 0.21, mat("cream", "satin"), soil);
    const lf = blade(0.27, 0.155, { rise: 32, bend: 72, wide: 0.5 }), inner = blade(0.21, 0.13, { rise: 62, bend: 60, wide: 0.5 });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; aim(put(g, lf, i % 2 ? deep : light, { at: [Math.sin(a) * 0.12, 0.18, Math.cos(a) * 0.12] }), a + 0.12 * Math.sin(i * 4), 0.06 * Math.sin(i * 3), 0.12 * Math.sin(i * 2.1)); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.4; aim(put(g, inner, i % 2 ? light : deep, { at: [Math.sin(a) * 0.05, 0.19, Math.cos(a) * 0.05] }), a, 0, 0.1 * Math.cos(i * 2.1)); }
    // open five-petal blossoms on short stems
    const petal = blade(0.108, 0.082, { rise: 30, bend: 44, fold: -10, thick: 0.004, wide: 0.62, ts: [0, 0.3, 0.68, 0.92, 1], sides: 1 });
    const white = mat("porcelain", "satin"), gold = mat("apricot", "satin");
    for (const [x, y, z, tilt, yaw] of [[0.02, 0.45, 0.03, 0.3, 0.2], [-0.15, 0.385, 0.09, 0.6, -0.9], [0.17, 0.375, 0.08, 0.6, 1.1], [-0.1, 0.4, -0.13, 0.45, -2.5], [0.13, 0.4, -0.12, 0.45, 2.3], [0.03, 0.335, 0.2, 0.75, 0.05]] as const) {
      const f = new THREE.Group(); f.position.set(x, y, z); aim(f, yaw, tilt); g.add(f);
      for (let i = 0; i < 5; i++) aim(put(f, petal, white), (i / 5) * TAU, 0, 0.3);
      put(f, sph(0.026, 7, 4), gold, { at: [0, 0.014, 0], scale: [1, 0.7, 1] });
      put(g, tube([v3(x * 0.4, 0.17, z * 0.4), v3(x, y - 0.004, z)], 0.007, { seg: 4, round: false, up: v3(0.3, 0.1, 1) }), deep, { shadow: false });
    }
    foot = 0.6; height = 0.5;
  }
  mergeStatic(root);
  return piece(`planter-${kind}`, root, { footprint: [foot * size, foot * size], height: height * size, anchors: [] });
}
