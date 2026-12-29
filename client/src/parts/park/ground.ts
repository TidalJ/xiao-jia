/* Ground for outdoor places: one lawn, soft-edged paths and pads. Shapes are drawn as distance fields, so paths melt into each
   other at every junction and there is one clean outline, no overlapping slabs. The garden around the house can use this too. */
import * as THREE from "three";
import { atOnce } from "./types";
import { C, mat, type ColorName, type Finish } from "../shared/kit";

/** Signed distance to a shape on the floor: below 0 is inside. */
export type Field = (x: number, z: number) => number;
type P2 = [number, number];
const cl = THREE.MathUtils.clamp;
/** a plain square root: Math.hypot is many times slower */
const len3 = (a: number, b: number) => Math.sqrt(a * a + b * b);
export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const union = (k: number, ...fs: Field[]): Field => (x, z) => { let d = 1e3; for (const f of fs) d = smin(d, f(x, z), k); return d; };
export const disc = (cx: number, cz: number, r: number): Field => (x, z) => len3(x - cx, z - cz) - r;
export const rrect = (cx: number, cz: number, w: number, d: number, r: number): Field => (x, z) => { const a = Math.abs(x - cx) - w / 2 + r, b = Math.abs(z - cz) - d / 2 + r; return len3(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
/** A winding path of even width through the points. */
export function trail(pts: P2[], width: number): Field {
  const line = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal").getSpacedPoints(pts.length * 9);
  // runs of eight bits, each with its box: a run whose box is farther than the best so far is skipped
  const runs: { x0: number; z0: number; x1: number; z1: number; v: Float64Array }[] = [];
  for (let a = 0; a < line.length - 1; a += 8) { const b = Math.min(line.length - 1, a + 8), v = new Float64Array((b - a + 1) * 2), r = { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9, v }; for (let i = a; i <= b; i++) { const { x, z } = line[i]!; v[(i - a) * 2] = x; v[(i - a) * 2 + 1] = z; r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.z0 = Math.min(r.z0, z); r.z1 = Math.max(r.z1, z); } runs.push(r); }
  return (x, z) => {
    let m = 1e9;
    for (const { x0, z0, x1, z1, v } of runs) {
      const ox = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, oz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0; if (ox * ox + oz * oz >= m) continue;
      for (let i = 2; i < v.length; i += 2) { const ax = v[i - 2]!, az = v[i - 1]!, dx = v[i]! - ax, dz = v[i + 1]! - az; let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - ax - dx * t, ez = z - az - dz * t, q = ex * ex + ez * ez; if (q < m) m = q; }
    }
    return Math.sqrt(m) - width / 2;
  };
}

/** Outline of a field at `level` as closed loops (marching squares, then thinned where it is straight). */
const sampled = new WeakMap<Field, Map<string, Float32Array>>();
/** The field on its grid; kept, because rim and inset of a path ask for the same one. */
function samples(f: Field, x0: number, z0: number, step: number, nx: number, nz: number) {
  const key = `${x0},${z0},${step},${nx},${nz}`; let m = sampled.get(f); if (!m) sampled.set(f, (m = new Map())); let v = m.get(key);
  if (!v) { v = new Float32Array((nx + 1) * (nz + 1)); for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) v[j * (nx + 1) + i] = f(x0 + i * step, z0 + j * step); m.set(key, v); }
  return v;
}
export function outline(f: Field, box: [number, number, number, number], step = 0.16, level = 0): P2[][] {
  const [x0, z0, x1, z1] = box, nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), v = samples(f, x0, z0, step, nx, nz);
  const at = (i: number, j: number) => (i && j && i < nx && j < nz ? v[j * (nx + 1) + i]! - level : 1), pts = new Map<string, P2>(), next = new Map<string, string>();
  const edge = (i: number, j: number, h: boolean) => { const k = `${i},${j},${h ? 0 : 1}`; if (!pts.has(k)) { const a = at(i, j), b = h ? at(i + 1, j) : at(i, j + 1), t = a / (a - b); pts.set(k, [x0 + (i + (h ? t : 0)) * step, z0 + (j + (h ? 0 : t)) * step]); } return k; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = at(i, j) < 0, b = at(i + 1, j) < 0, c = at(i + 1, j + 1) < 0, d = at(i, j + 1) < 0, k = +a + +b * 2 + +c * 4 + +d * 8; if (!k || k === 15) continue;
    const T = () => edge(i, j, true), R = () => edge(i + 1, j, false), B = () => edge(i, j + 1, true), L = () => edge(i, j, false), go = (p: string, q: string) => next.set(p, q);
    // inside on the left hand of the walk
    if (k === 1) go(T(), L()); else if (k === 2) go(R(), T()); else if (k === 3) go(R(), L()); else if (k === 4) go(B(), R()); else if (k === 5) { go(T(), L()); go(B(), R()); } else if (k === 6) go(B(), T()); else if (k === 7) go(B(), L());
    else if (k === 8) go(L(), B()); else if (k === 9) go(T(), B()); else if (k === 10) { go(R(), T()); go(L(), B()); } else if (k === 11) go(R(), B()); else if (k === 12) go(L(), R()); else if (k === 13) go(T(), R()); else if (k === 14) go(L(), T());
  }
  const loops: P2[][] = [];
  while (next.size) { const s = next.keys().next().value as string; let k: string | undefined = s; const l: P2[] = []; while (k !== undefined && next.has(k)) { l.push(pts.get(k)!); const n: string = next.get(k)!; next.delete(k); k = n; } if (l.length > 7) loops.push(thin(l, 0.004)); }
  return loops;
}
function thin(l: P2[], eps: number): P2[] {
  const keep = new Uint8Array(l.length), rdp = (a: number, b: number) => { const p = l[a]!, q = l[b % l.length]!, dx = q[0] - p[0], dz = q[1] - p[1], n = len3(dx, dz) || 1; let m = 0, w = -1; for (let i = a + 1; i < b; i++) { const r = l[i]!, d = Math.abs((r[0] - p[0]) * dz - (r[1] - p[1]) * dx) / n; if (d > m) { m = d; w = i; } } if (m > eps) { keep[w] = 1; rdp(a, w); rdp(w, b); } };
  const half = l.length >> 1; keep[0] = keep[half] = 1; rdp(0, half); rdp(half, l.length); return l.filter((_, i) => keep[i]);
}
const area = (l: P2[]) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** A flat slab with a soft rounded rim in the shape of the field. Its top is at y = `top`. */
export function slabGeo(f: Field, box: [number, number, number, number], top: number, thick: number, bevel = 0.03, step = 0.16, level = 0, /** leave out underside and walls: for slabs let into the ground */ face = false): THREE.BufferGeometry {
  const loops = outline(f, box, step, level + bevel).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a))), sign = Math.sign(area(loops[0]!)), V = (l: P2[]) => l.map(([x, z]) => new THREE.Vector2(x, -z));
  const outer = loops.filter((l) => Math.sign(area(l)) === sign).map((l) => new THREE.Shape(V(l)));
  for (const h of loops.filter((l) => Math.sign(area(l)) !== sign)) outer[0]!.holes.push(new THREE.Path(V(h)));
  const g = new THREE.ExtrudeGeometry(outer, { depth: Math.max(0.001, thick - bevel), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: face ? 1 : 2, curveSegments: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, top - bevel - Math.max(0.001, thick - bevel), 0);
  if (face) { // keep what can be seen: the top and the bevel around it
    const a = g.attributes.position!.array, b = g.attributes.normal!.array, P: number[] = [], N: number[] = [], low = top - bevel + 1e-4, walls = top - bevel > -0.001; // a rim that ends above the ground needs its walls
    for (let i = 0; i < a.length; i += 9) if (Math.max(a[i + 1]!, a[i + 4]!, a[i + 7]!) > low || (walls && b[i + 1]! > -0.05 && Math.max(a[i + 1]!, a[i + 4]!, a[i + 7]!) > 0)) for (let k = i; k < i + 9; k++) { P.push(a[k]!); N.push(b[k]!); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.deleteAttribute("uv"); g.clearGroups();
  }
  // the shape's rim is made of short straight bits: smooth its normals from the field itself
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute, e = 0.03;
  for (let i = 0; i < p.count; i++) { const ny = n.getY(i); if (Math.abs(ny) > 0.985) continue; const x = p.getX(i), z = p.getZ(i), gx = f(x + e, z) - f(x - e, z), gz = f(x, z + e) - f(x, z - e), l = len3(gx, gz) || 1, h = Math.sqrt(1 - ny * ny); n.setXYZ(i, (gx / l) * h, ny, (gz / l) * h); }
  return g;
}
/** Path or pad: a rim in one colour and a slightly lower, inset top in another. */
export function pavement(f: Field, box: [number, number, number, number], o: PavementLook = {}): THREE.Group { return atOnce(pavementSteps(f, box, o)); }
export interface PavementLook { top?: number; rim?: number; color?: ColorName; rimColor?: ColorName; finish?: Finish; step?: number }
/** The same in three steps, for long winding paths. */
export function* pavementSteps(f: Field, box: [number, number, number, number], o: PavementLook = {}): Generator<void, THREE.Group> {
  const g = new THREE.Group(), top = o.top ?? 0.03, rim = o.rim ?? 0.09, fin = o.finish ?? "matte", add = (q: THREE.BufferGeometry, c: ColorName) => { const m = new THREE.Mesh(q, mat(c, fin)); m.receiveShadow = true; g.add(m); };
  const step = o.step ?? 0.16; samples(f, box[0], box[1], step, Math.ceil((box[2] - box[0]) / step), Math.ceil((box[3] - box[1]) / step)); yield;
  add(slabGeo(f, box, top, 0.08, 0.02, step, 0, true), o.rimColor ?? "cream"); yield;
  add(slabGeo(f, box, top + 0.006, 0.03, 0.006, step, -rim, true), o.color ?? "sand"); return g;
}

/** Vertex colours mixed only from the palette (documented exception, like the plants). */
export const lawnMat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.96, metalness: 0, name: "lawn" });
/** broad, soft patches of lighter and deeper grass: no lines, no repeating pattern */
const noise = (x: number, z: number) => Math.sin(x * 0.55 + Math.sin(z * 0.4) * 1.3) * Math.cos(z * 0.5 - Math.sin(x * 0.33)) * 0.6 + Math.sin(x * 1.3 + z * 0.9 + Math.sin(z * 0.7)) * 0.26 + Math.sin(x * 2.1 - z * 1.7) * Math.sin(z * 1.9 + 1) * 0.16;
/** Rounded lawn slab w x d with its top at y = 0; `hill(x, z)` lifts it where nobody walks. Around `worn` (paths, pads) the grass is a touch darker. */
export function lawn(w: number, d: number, o: { r?: number; hill?: Field; worn?: Field; cells?: number; soil?: boolean } = {}): THREE.Group { return atOnce(growLawn(w, d, o)); }
/** The same in three short steps. */
export function* growLawn(w: number, d: number, o: { r?: number; hill?: Field; worn?: Field; cells?: number; soil?: boolean } = {}): Generator<void, THREE.Group> {
  const g = new THREE.Group(), r = o.r ?? 1.5, f = rrect(0, 0, w, d, r), box: [number, number, number, number] = [-w / 2 - 0.4, -d / 2 - 0.4, w / 2 + 0.4, d / 2 + 0.4];
  const nx = Math.round(w / (o.cells ?? 0.4)), nz = Math.round(d / (o.cells ?? 0.4)), pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  const lo = new THREE.Color(C.leaf).lerp(new THREE.Color(C.leafDark), 0.1), hi = new THREE.Color(C.leaf).lerp(new THREE.Color(C.butter), 0.27), tmp = new THREE.Color();
  const lift = (x: number, z: number) => (o.hill ? o.hill(x, z) * THREE.MathUtils.smoothstep(-f(x, z), 0.05, 0.9) : 0), LIP = 0.16;
  const vert = (x: number, y: number, z: number, n: THREE.Vector3) => { pos.push(x, y, z); nor.push(n.x, n.y, n.z);
    const k = cl(0.6 + noise(x, z) * 0.36 - (o.worn ? 0.32 * Math.exp(-Math.max(0, o.worn(x, z)) * 3.2) : 0) + y * 0.25, 0, 1); tmp.copy(lo).lerp(hi, k); col.push(tmp.r, tmp.g, tmp.b); };
  const N = new THREE.Vector3(), e = 0.05;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { let x = (i / nx - 0.5) * w, z = (j / nz - 0.5) * d;
    const ax = Math.abs(x) - w / 2 + r, az = Math.abs(z) - d / 2 + r; if (ax > 0 && az > 0) { const l = len3(ax, az), m = Math.max(ax, az) / l; x = Math.sign(x) * (w / 2 - r + ax * m); z = Math.sign(z) * (d / 2 - r + az * m); } // square corner -> round corner
    N.set(lift(x - e, z) - lift(x + e, z), 2 * e, lift(x, z - e) - lift(x, z + e)).normalize(); vert(x, lift(x, z), z, N); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, q = c + 1; (i < nx / 2) === (j < nz / 2) ? idx.push(a, c, b, b, c, q) : idx.push(a, c, q, a, q, b); }
  yield;
  // the rounded turf lip that hangs over the soil
  const ring: P2[] = []; const cs = 9; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const) for (let i = 0; i <= cs; i++) { const a = (a0 + i / cs) * Math.PI / 2; ring.push([sx * (w / 2 - r) + Math.cos(a) * r, sz * (d / 2 - r) + Math.sin(a) * r]); }
  const base = pos.length / 3, rows = 6;
  for (const [x, z] of ring) { const gx = f(x + e, z) - f(x - e, z), gz = f(x, z + e) - f(x, z - e), l = len3(gx, gz) || 1; for (let k = 0; k <= rows; k++) { const a = (k / rows) * Math.PI * 0.86; N.set((gx / l) * Math.sin(a), Math.cos(a), (gz / l) * Math.sin(a)); vert(x + (gx / l) * Math.sin(a) * LIP * 0.8, (Math.cos(a) - 1) * LIP, z + (gz / l) * Math.sin(a) * LIP * 0.8, N); } }
  for (let i = 0; i < ring.length; i++) for (let k = 0; k < rows; k++) { const a = base + i * (rows + 1) + k, b = base + ((i + 1) % ring.length) * (rows + 1) + k; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const top = new THREE.Mesh(geo, lawnMat); top.name = "mv-lawn"; top.receiveShadow = true; g.add(top);
  yield;
  if (o.soil !== false) { const s = new THREE.Mesh(slabGeo(f, box, -0.1, 0.34, 0.08, 0.3, -0.04), mat("honey")); s.castShadow = s.receiveShadow = true; g.add(s); }
  return g;
}

/** Flat rounded flagstones let into a path, evenly spread, a hair above it: one instanced mesh. `gap` keeps them off the rim. */
export function flagstones(f: Field, box: [number, number, number, number], o: { top?: number; space?: number; gap?: number; color?: ColorName; keep?: Field } = {}): THREE.InstancedMesh {
  const space = o.space ?? 0.62, gap = o.gap ?? 0.36, pts: P2[] = []; let s = 31; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9000; i++) { const x = box[0] + rnd() * (box[2] - box[0]), z = box[1] + rnd() * (box[3] - box[1]); if (Math.min(x - box[0], z - box[1], box[2] - x, box[3] - z) > 0.4 && pts.every((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 > space * space) && f(x, z) < -gap && (!o.keep || o.keep(x, z) > 0.3)) pts.push([x, z]); }
  // one stone: an uneven rounded outline of 13 points, a flat top and a narrow sloping rim
  const K = 13, pos: number[] = [0, 1, 0], nor: number[] = [0, 1, 0], ix: number[] = []; for (const [k, y] of [[1, 1], [1.1, 0]] as const) for (let i = 0; i < K; i++) { const a = (i / K) * Math.PI * 2, r = k * (0.95 + 0.055 * Math.sin(a * 2 + 0.7) + 0.045 * Math.sin(a * 3 + 2)); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); nor.push(y ? 0 : Math.cos(a) * 0.5, 0.87, y ? 0 : Math.sin(a) * 0.5); }
  for (let i = 0; i < K; i++) { const a = 1 + i, b = 1 + ((i + 1) % K); ix.push(0, b, a, a, b, a + K, b, b + K, a + K); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix);
  const m = new THREE.InstancedMesh(g, mat(o.color ?? "linen"), pts.length), q = new THREE.Object3D(); m.name = "mv-stones"; m.receiveShadow = true;
  pts.forEach(([x, z], i) => { const k = space * (0.36 + rnd() * 0.1); q.position.set(x, (o.top ?? 0.012) + 0.009, z); q.rotation.y = rnd() * 6.28; q.scale.set(k * (1 + rnd() * 0.25), 0.006, k); q.updateMatrix(); m.setMatrixAt(i, q.matrix); }); m.computeBoundingSphere();
  return m;
}
