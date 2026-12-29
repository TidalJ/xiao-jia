// @ts-nocheck -- written without noUncheckedIndexedAccess; runs as is
/* The living and moving things of the beach: sailboat, gulls, crab, dolphin, buoy, shells, and their paths.
   Everything is lofted by hand from cross-sections (class Surf below), no outside models. Fronts, bows, beaks and noses look along +Z.
   Paths return angles ready to use:  obj.rotation.set(pitch, heading, bank, "YXZ"). */
import * as THREE from "three";
import { lathe, mat, mergeStatic, piece, put, sph, type Piece } from "../shared/kit";

type P3 = [number, number, number];
const TAU = Math.PI * 2;
const { sin, cos, abs, max, min, floor, sqrt, PI } = Math;
const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
const ss = (a: number, b: number, x: number) => { const q = min(1, max(0, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
const sgnPow = (v: number, p: number) => Math.sign(v) * abs(v) ** p;
const frac = (x: number) => x - floor(x);
const hash = (n: number) => frac(sin(n * 127.1 + 11.7) * 43758.5453);

/** Smooth curve through [x, value] keys without overshoot (monotone cubic). */
function curve(k: readonly (readonly [number, number])[]): (x: number) => number {
  const n = k.length, d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (x) => {
    if (x <= k[0][0]) return k[0][1];
    if (x >= k[n - 1][0]) return k[n - 1][1];
    let i = 0; while (x > k[i + 1][0]) i++;
    const h = k[i + 1][0] - k[i][0], s = (x - k[i][0]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * k[i][1] + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * k[i + 1][1] + (s3 - s2) * h * m[i + 1];
  };
}

/* ---- lofted surfaces ---- */
/** A grid of points, rows i = 0..nu, columns j = 0..nv (closed: the last column joins the first). Normals are welded over the
 *  whole surface, so `part` can cut it into colours or moving pieces without any visible seam. Rows may collapse to a point. */
class Surf {
  readonly p: Float32Array; readonly n: Float32Array; readonly row: number; private flip = false;
  constructor(readonly nu: number, readonly nv: number, readonly closed: boolean, f: (i: number, j: number) => P3, flip?: boolean) {
    this.row = closed ? nv : nv + 1;
    const N = (nu + 1) * this.row;
    this.p = new Float32Array(N * 3); this.n = new Float32Array(N * 3);
    for (let i = 0; i <= nu; i++) for (let j = 0; j < this.row; j++) this.p.set(f(i, j), (i * this.row + j) * 3);
    const { p } = this;
    if (flip === undefined) { let v = 0; this.tris(() => true, (a, b, c) => { v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); }); this.flip = v < 0; } else this.flip = flip;
    const weld = new Map<string, number[]>(), key = (a: number) => `${Math.round(p[a] * 2e4)},${Math.round(p[a + 1] * 2e4)},${Math.round(p[a + 2] * 2e4)}`;
    this.tris(() => true, (a, b, c) => {
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const q of [a, b, c]) { const e = weld.get(key(q)); if (e) { e[0] += nx; e[1] += ny; e[2] += nz; } else weld.set(key(q), [nx, ny, nz]); }
    });
    for (let q = 0; q < N * 3; q += 3) { const e = weld.get(key(q)) ?? [0, 1, 0], l = Math.hypot(e[0], e[1], e[2]) || 1; this.n[q] = e[0] / l; this.n[q + 1] = e[1] / l; this.n[q + 2] = e[2] / l; }
  }
  private tris(pick: (i: number, j: number) => boolean, out: (a: number, b: number, c: number) => void) {
    const { p, row } = this, same = (a: number, b: number) => abs(p[a] - p[b]) + abs(p[a + 1] - p[b + 1]) + abs(p[a + 2] - p[b + 2]) < 1e-6;
    const d2 = (a: number, b: number) => (p[a] - p[b]) ** 2 + (p[a + 1] - p[b + 1]) ** 2 + (p[a + 2] - p[b + 2]) ** 2;
    const t = (a: number, b: number, c: number) => { if (!same(a, b) && !same(b, c) && !same(a, c)) this.flip ? out(a, c, b) : out(a, b, c); };
    for (let i = 0; i < this.nu; i++) for (let j = 0; j < this.nv; j++) {
      if (!pick(i, j)) continue;
      const a = (i * row + j) * 3, b = ((i + 1) * row + j) * 3, c = ((i + 1) * row + ((j + 1) % (this.closed ? this.nv : 1e9))) * 3, d = (i * row + ((j + 1) % (this.closed ? this.nv : 1e9))) * 3;
      if (d2(a, c) <= d2(b, d)) { t(a, b, c); t(a, c, d); } else { t(a, b, d); t(b, c, d); }
    }
  }
  /** The faces (i, j) that `pick` wants, relative to `pivot`. */
  part(pick: (i: number, j: number) => boolean = () => true, pivot: P3 = [0, 0, 0]): THREE.BufferGeometry {
    const P: number[] = [], N: number[] = [];
    this.tris(pick, (a, b, c) => { for (const q of [a, b, c]) { P.push(this.p[q] - pivot[0], this.p[q + 1] - pivot[1], this.p[q + 2] - pivot[2]); N.push(this.n[q], this.n[q + 1], this.n[q + 2]); } });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
    return g;
  }
}
const norm = (v: P3): P3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mid3 = (a: P3, b: P3): P3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/** Section of a wing, fin or sail: leading edge a, trailing edge b, thickness t, belly (camber as a share of the chord). */
interface Rib { a: P3; b: P3; t: number; camber?: number }
/** Wing-like shape through ribs. Row 0 and the last row are closing points, so rib r lies on row r + 1.
 *  Columns 0..n/2-1 are the side facing `up` (leading to trailing edge), the rest the other side. */
function foil(ribs: Rib[], up: P3, n = 8, front = 1.25): Surf {
  const u = norm(up), R = ribs.length;
  return new Surf(R + 1, n, true, (i, j) => {
    if (i === 0) return mid3(ribs[0].a, ribs[0].b);
    if (i === R + 1) return mid3(ribs[R - 1].a, ribs[R - 1].b);
    const r = ribs[i - 1], q = (j / n) * TAU, c = 0.5 - 0.5 * cos(q), chord = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1], r.b[2] - r.a[2]);
    const h = (r.t / 2) * sin(q) * lerp(front, 2 - front, c) + (r.camber ?? 0) * chord * sin(PI * c ** 0.85);
    return [lerp(r.a[0], r.b[0], c) + u[0] * h, lerp(r.a[1], r.b[1], c) + u[1] * h, lerp(r.a[2], r.b[2], c) + u[2] * h];
  });
}
/** Rounded body along a line of stations; radii `w` sideways and `h` up/down, closed at both ends. Column 0 is the top. */
interface St { at: P3; w: number; h: number }
function limb(st: St[], n = 8, up: P3 = [0, 1, 0], loop = false): Surf {
  const L = st.length, at = (i: number) => st[loop ? (i + L) % L : min(L - 1, max(0, i))].at;
  const frame = st.map((_, i) => { const a = at(i - 1), b = at(i + 1), t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = norm(cross(up, t)); return { s, u: cross(t, s) }; });
  const ring = (i: number, j: number): P3 => { const { at: p, w, h } = st[i], { s, u } = frame[i], q = (j / n) * TAU, x = w * sin(q), y = h * cos(q); return [p[0] + s[0] * x + u[0] * y, p[1] + s[1] * x + u[1] * y, p[2] + s[2] * x + u[2] * y]; };
  if (loop) return new Surf(L, n, true, (i, j) => ring(i % L, j));
  return new Surf(L + 1, n, true, (i, j) => (i === 0 ? st[0].at : i === L + 1 ? st[L - 1].at : ring(i - 1, j)));
}
/** Limb of round sections through control points, resampled smoothly; `round` closes the ends softly instead of flat. */
function rope(pts: P3[], r: (u: number) => number, segs: number, sides = 6, up: P3 = [0, 1, 0], round = false): Surf {
  const c = pts.length > 2 ? new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, "centripetal") : new THREE.LineCurve3(new THREE.Vector3(...pts[0]), new THREE.Vector3(...pts[1]));
  const st = Array.from({ length: segs + 1 }, (_, i): St => { const q = c.getPoint(i / segs); return { at: [q.x, q.y, q.z], w: r(i / segs), h: r(i / segs) }; });
  if (round) for (const [u, sg] of [[0, -1], [1, 1]]) { const q = c.getPoint(u), t = c.getTangent(u).multiplyScalar(sg * r(u) * 0.62), e: St = { at: [q.x + t.x, q.y + t.y, q.z + t.z], w: r(u) * 0.58, h: r(u) * 0.58 }; if (u) st.push(e); else st.unshift(e); }
  return limb(st, sides, up);
}
/** Flat dome sitting on a surface at `at`, looking along `dir`: eyes, pupils, sparkles, dots. */
function dome(at: P3, dir: P3, r: number, h: number, n = 10, rows = 3, tall = 1): THREE.BufferGeometry {
  const d = norm(dir), s = norm(cross([0, 1, 0.001], d)), u = cross(d, s);
  return new Surf(rows, n, true, (i, j) => { const a = (i / rows) * 1.62, q = (j / n) * TAU, x = r * sin(a) * sin(q), y = r * tall * sin(a) * cos(q), z = h * cos(a); return [at[0] + s[0] * x + u[0] * y + d[0] * z, at[1] + s[1] * x + u[1] * y + d[1] * z, at[2] + s[2] * x + u[2] * y + d[2] * z]; }, true).part();
}
/** Turned shape from [radius, height] rows, for colour bands on one smooth outline. */
const turned = (rows: [number, number][], n: number) => new Surf(rows.length - 1, n, true, (i, j) => [rows[i][0] * sin((j / n) * TAU), rows[i][1], rows[i][0] * cos((j / n) * TAU)]);

const mv = (parent: THREE.Object3D, name: string, at: P3 = [0, 0, 0]): THREE.Group => { const g = new THREE.Group(); g.name = `mv-${name}`; g.position.set(...at); parent.add(g); return g; };
/** Merge a piece and every moving child inside it. */
const mergeAll = (root: THREE.Group) => { const all: THREE.Group[] = []; root.traverse((o) => { if (o instanceof THREE.Group && (o === root || o.name.startsWith("mv-"))) all.push(o); }); for (const g of all) mergeStatic(g); return root; };
/** Own copy of the warm glow, so each lamp fades on its own. */
const lampMat = () => { const m = mat("glowWarm", "glow").clone(); m.name = "glowWarm|lamp"; m.emissiveIntensity = 0; return m; };

/** Bone a, bone b and b's share, for a point in the piece's own space. A plain number means one bone only. */
type Skin = number | ((x: number, y: number, z: number) => readonly [number, number, number]);
/** Animals bend smoothly: one skinned mesh per colour, moved by bones called "mv-…". No joints to see and few draw calls. */
class Rig {
  readonly box: THREE.Group; private bones: THREE.Bone[] = []; private rest: P3[] = [];
  private sets = new Map<THREE.Material, { P: number[]; N: number[]; I: number[]; W: number[] }>();
  constructor(parent: THREE.Object3D, name: string) { this.box = mv(parent, name); }
  bone(name: string, at: P3, parent?: THREE.Bone): THREE.Bone {
    const b = new THREE.Bone(), o: P3 = parent ? this.rest[this.bones.indexOf(parent)] : [0, 0, 0]; b.name = `mv-${name}`;
    b.position.set(at[0] - o[0], at[1] - o[1], at[2] - o[2]); (parent ?? this.box).add(b); this.bones.push(b); this.rest.push(at); return b;
  }
  id(b: THREE.Bone) { return this.bones.indexOf(b); }
  add(geo: THREE.BufferGeometry, m: THREE.Material, skin: Skin, at?: THREE.Matrix4) {
    let g = geo.index ? geo.toNonIndexed() : geo; if (at) g = g.clone().applyMatrix4(at);
    const e = this.sets.get(m) ?? { P: [], N: [], I: [], W: [] }, p = g.attributes.position, n = g.attributes.normal; this.sets.set(m, e);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), [a, b, w] = typeof skin === "number" ? [skin, 0, 0] : skin(x, y, z);
      e.P.push(x, y, z); e.N.push(n.getX(i), n.getY(i), n.getZ(i)); e.I.push(a, w > 0 ? b : 0, 0, 0); e.W.push(1 - w, w, 0, 0);
    }
  }
  done() {
    this.box.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(this.bones);
    for (const [m, e] of this.sets) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(e.P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(e.N, 3));
      g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(e.I, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(e.W, 4));
      const mesh = new THREE.SkinnedMesh(g, m); mesh.castShadow = m !== EYE() && m !== GLINT(); mesh.receiveShadow = true; mesh.bind(sk, new THREE.Matrix4());
      g.computeBoundingSphere(); mesh.boundingSphere = g.boundingSphere!.clone(); mesh.boundingSphere.radius *= 1.4; this.box.add(mesh);
    }
  }
}
/** Friendly eye: dark glossy dome with a sparkle up and forward. */
function eye(rig: Rig, at: P3, dir: P3, r: number, bone: Skin, tall = 1.12) {
  const d = norm(dir), h = r * 0.62; rig.add(dome(at, d, r, h, 10, 3, tall), EYE(), bone);
  const g: P3 = [at[0] + d[0] * h * 0.86, at[1] + d[1] * h * 0.86 + r * 0.4, at[2] + d[2] * h * 0.86 + r * 0.26 * (1 - abs(d[2]))]; if (abs(d[2]) > 0.6) g[0] += r * 0.3;
  rig.add(dome(g, d, r * 0.31, r * 0.13, 7, 1), GLINT(), bone);
}

const EYE = () => mat("ink", "gloss"), GLINT = () => mat("porcelain", "glow");

/* ================= sailboat ================= */
/** Toy sailboat, 1.9 long, 2.6 high, bow +Z, origin at the waterline. animate(k, t): rolls and bobs; k = 1 lights the lantern. */
export function buildSailboat(): Piece {
  const g = new THREE.Group(), boat = mv(g, "boat");
  const cream = mat("cream", "satin"), red = mat("terracotta", "satin"), spar = mat("honey", "satin"), lamp = lampMat();
  // lines of the hull: half breadth over length, from the stern post round to the stem
  const plan: [number, number][] = [[0, -0.965], [0.16, -0.955], [0.25, -0.918], [0.298, -0.845], [0.352, -0.67], [0.396, -0.43], [0.414, -0.17], [0.408, 0.08], [0.37, 0.32], [0.3, 0.52], [0.215, 0.68], [0.128, 0.8], [0.052, 0.885], [0, 0.92]], P = plan.length;
  const sheer = curve([[-0.97, 0.42], [-0.55, 0.345], [-0.2, 0.325], [0.2, 0.35], [0.6, 0.445], [0.92, 0.57]]);
  const keel = curve([[-0.97, 0], [-0.84, -0.06], [-0.5, -0.14], [0, -0.18], [0.45, -0.15], [0.78, -0.06], [0.92, 0.02]]);
  const full = curve([[-0.97, 0.55], [0, 0.55], [0.5, 0.8], [0.92, 1.1]]), S = [0, 0.14, 0.36, 0.57, 0.79, 1], V = S.length - 1;
  const hull = new Surf(P - 1, V * 2, false, (i, j) => {
    const side = j <= V ? 1 : -1, s = S[j <= V ? j : 2 * V - j], q = (s * PI) / 2, [b, z] = plan[i];
    const rake = z > 0 ? -0.36 * s ** 1.3 * ss(0.3, 0.92, z) : 0.13 * s * ss(-0.4, -0.95, z);
    return [side * b * max(0, cos(q)) ** full(z), lerp(sheer(z), keel(z), sin(q) ** 0.92), z + rake];
  });
  const seg = (j: number) => (j < V ? j : 2 * V - 1 - j);
  put(boat, hull.part((_, j) => seg(j) !== 1), cream); put(boat, hull.part((_, j) => seg(j) === 1), red);
  // gunwale all round
  const rail = ([x, z]: [number, number], s: number): St => ({ at: [s * x, sheer(z) + 0.006, z + (x === 0 ? Math.sign(z) * 0.008 : 0)], w: 0.028, h: 0.023 });
  put(boat, limb([...plan.map((q) => rail(q, 1)), ...plan.slice(1, -1).reverse().map((q) => rail(q, -1))], 6, [0, 1, 0], true).part(), spar);
  // crowned deck around an oval cockpit
  const N = 30, cz = -0.34, cw = 0.235, cl = 0.39, inner = (j: number): [number, number] => { const q = (j / N) * TAU; return [cw * sgnPow(sin(q), 0.72), cz + cl * sgnPow(cos(q), 0.72)]; };
  const beam = (z: number) => { let i = 0; while (i < P - 2 && plan[i + 1][1] < z) i++; const [x0, z0] = plan[i], [x1, z1] = plan[i + 1]; return lerp(x0, x1, min(1, max(0, (z - z0) / (z1 - z0)))); };
  const outer = (j: number): [number, number] => { // where a ray from the cockpit meets the sheer
    const [ix, iz] = inner(j), l = Math.hypot(ix, (iz - cz) * 0.62), dx = abs(ix) / l, dz = ((iz - cz) * 0.62) / l;
    for (let i = 0; i < P - 1; i++) { const [x0, z0] = plan[i], ex = plan[i + 1][0] - x0, ez = plan[i + 1][1] - z0, D = dx * ez - dz * ex; if (abs(D) < 1e-9) continue; const u = (dz * x0 - dx * (z0 - cz)) / D, r = (x0 * ez - (z0 - cz) * ex) / D; if (u >= -1e-6 && u <= 1 + 1e-6 && r > 0) return [Math.sign(ix) * dx * r, cz + dz * r]; }
    return [ix, iz];
  };
  const deckY = (x: number, z: number) => sheer(z) - 0.008 + 0.035 * (1 - (x / max(0.05, beam(z))) ** 2);
  const deck = new Surf(2, N, true, (i, j) => { const o = outer(j), n = inner(j), q = i / 2, x = lerp(o[0], n[0], q), z = lerp(o[1], n[1], q); return [x, i === 0 ? sheer(z) - 0.006 : deckY(x, z), z]; }, true);
  put(boat, deck.part(), spar);
  const lip = (j: number): P3 => { const [x, z] = inner(j); return [x, deckY(x, z) + 0.012, z]; };
  put(boat, limb(Array.from({ length: N }, (_, j) => ({ at: lip(j), w: 0.018, h: 0.026 })), 6, [0, 1, 0], true).part(), cream);
  const well = new Surf(2, N, true, (i, j) => { const [x, z] = inner(j), y = lip(j)[1]; return i === 0 ? [x, y, z] : i === 1 ? [x * 0.93, 0.1, cz + (z - cz) * 0.95] : [0, 0.09, cz]; }, true);
  put(boat, well.part((i) => i === 0), cream); put(boat, well.part((i) => i === 1), spar);
  const plank = (z: number, w: number, d: number, y: number) => put(boat, foil([{ a: [-w, y, z + d / 2], b: [-w, y, z - d / 2], t: 0.035 }, { a: [w, y, z + d / 2], b: [w, y, z - d / 2], t: 0.035 }], [0, 1, 0], 10, 1).part(), spar);
  plank(-0.19, 0.22, 0.14, 0.255); plank(-0.61, 0.2, 0.15, 0.255);
  // rudder and tiller
  put(boat, foil([{ a: [0, 0.47, -0.985], b: [0, 0.47, -1.045], t: 0.04 }, { a: [0, 0.22, -0.95], b: [0, 0.22, -1.06], t: 0.045 }, { a: [0, 0.0, -0.87], b: [0, 0.0, -1.06], t: 0.045 }, { a: [0, -0.16, -0.86], b: [0, -0.16, -1.0], t: 0.03 }], [1, 0, 0], 8).part(), spar);
  put(boat, rope([[0, 0.465, -1.01], [0, 0.5, -0.86], [0.03, 0.47, -0.6]], (u) => lerp(0.02, 0.016, u), 4, 6, [0, 1, 0], true).part(), spar);
  // mast, lantern, stays
  const mz = 0.17;
  put(boat, rope([[0, 0.3, mz], [0, 2.46, mz]], (u) => lerp(0.04, 0.023, u), 1, 10, [0, 0, 1]).part(), spar);
  put(boat, lathe([[0.04, 0], [0.068, 0], [0.07, 0.024], [0.04, 0.052]], 12), red, { at: [0, 0.37, mz] });
  put(boat, sph(0.034, 10, 7), lamp, { at: [0, 2.475, mz], scale: [1, 1.1, 1] });
  const lz = mz + 0.115;
  put(boat, rope([[0, 0.715, mz], [0, 0.735, mz + 0.07], [0, 0.7, lz]], () => 0.0105, 4, 5, [1, 0, 0]).part(), spar);
  put(boat, lathe([[0, 0.5], [0.036, 0.5], [0.05, 0.535], [0.046, 0.585], [0.028, 0.61]], 10), lamp, { at: [0, 0.045, lz] });
  put(boat, lathe([[0, 0.484], [0.04, 0.484], [0.042, 0.504], [0, 0.504]], 10), red, { at: [0, 0.045, lz] });
  put(boat, lathe([[0.046, 0.598], [0.04, 0.618], [0.014, 0.64], [0, 0.655]], 10), red, { at: [0, 0.045, lz] });
  const line = (a: P3, b: P3) => put(boat, rope([a, b], () => 0.0065, 1, 4, [0, 0.3, 1]).part(), cream);
  line([0, 0.58, 0.9], [0, 2.3, mz + 0.01]);
  for (const s of [-1, 1]) line([s * 0.405, 0.35, 0.02], [0, 1.96, mz]);
  // jib, bellied to +x
  const tack: P3 = [0, 0.66, 0.845], head: P3 = [0, 2.02, 0.28], J = [0, 0.14, 0.32, 0.52, 0.72, 0.89, 1];
  put(boat, foil(J.map((h) => { const c = lerp(0.7, 0.03, h ** 0.93), a: P3 = [0, lerp(tack[1], head[1], h), lerp(tack[2], head[2], h)]; return { a, b: [a[0] + c * 0.34, a[1] + c * 0.13, a[2] - c * 0.92] as P3, t: 0.026 * min(1, 0.35 + c * 3), camber: 0.21 }; }), [1, 0.05, 0.34], 12, 1.1).part(), mat("sky"));
  // main sail with boom, swings on the mast
  const main = mv(boat, "main", [0, 0, mz]), H = [0, 0.1, 0.24, 0.4, 0.55, 0.7, 0.84, 0.94, 1], y0 = 0.83, y1 = 2.36;
  const sail = foil(H.map((h) => { const c = lerp(0.86, 0.035, h) + 0.13 * sin(PI * h ** 0.9), y = lerp(y0, y1, h), up = 0.05 * c; return { a: [0, y, -0.034] as P3, b: [c * 0.13 * h, y + up * (1 - 2.4 * h * (1 - h)) - 0.02 * sin(PI * h), -0.034 - c] as P3, t: 0.034 * min(1, 0.35 + c * 3), camber: lerp(0.17, 0.22, h) }; }), [1, 0, 0], 12, 1.1);
  const band = (i: number) => i === 4; // between ribs 3 and 4
  put(main, sail.part((i) => !band(i)), cream); put(main, sail.part(band), mat("blush"));
  put(main, rope([[0, 0.755, -0.02], [0, 0.765, -0.45], [0, 0.775, -0.96]], (u) => 0.024 + 0.007 * sin(PI * u), 3, 8, [0, 1, 0], true).part(), spar);
  put(main, rope([[0, 0.76, -0.5], [-0.14, 0.2, -0.46]], () => 0.0065, 1, 4).part(), cream);
  // pennant
  const flag = mv(boat, "pennant", [0, 2.6, mz]);
  put(boat, rope([[0, 2.49, mz], [0, 2.66, mz]], () => 0.009, 1, 5, [0, 0, 1]).part(), spar);
  put(flag, foil([0, 0.2, 0.42, 0.66, 0.86, 1].map((u) => ({ a: [0.02 * sin(u * 6), 0.052 * (1 - u * 0.86) + 0.01 * u, -0.006 - 0.26 * u] as P3, b: [0.02 * sin(u * 6), -0.052 * (1 - u * 0.86) + 0.01 * u, -0.006 - 0.26 * u] as P3, t: 0.016 })), [1, 0, 0], 6, 1).part(), red);
  mergeAll(g);
  const animate = (k: number, t: number) => {
    boat.position.y = 0.022 * sin(t * 1.15) + 0.008 * sin(t * 2.3 + 1);
    boat.rotation.set(0.03 * sin(t * 0.95 + 0.6), 0.03 * sin(t * 0.31), -0.055 + 0.045 * sin(t * 0.78));
    main.rotation.y = -0.3 + 0.035 * sin(t * 0.78 + 0.9);
    flag.rotation.set(0, -0.25 + 0.22 * sin(t * 3.1), 0.06 * sin(t * 4.3));
    lamp.emissiveIntensity = k * (1.35 + 0.1 * sin(t * 5.3) * sin(t * 2.1));
  };
  animate(0, 0);
  return piece("sailboat", g, { label: "帆船", footprint: [0.78, 2.05], height: 2.66, anchors: [], mount: "surface" }, animate);
}

/* ================= gulls ================= */
function gullFace(rig: Rig, y: number, z: number, r: number, bone: number) {
  for (const s of [-1, 1]) eye(rig, [s * r * 0.8, y + r * 0.2, z + r * 0.46], [s, 0.12, 0.42], 0.0145, bone);
  const b = z + r * 0.8;
  rig.add(limb([{ at: [0, y - 0.004, b - 0.014], w: 0.0175, h: 0.019 }, { at: [0, y - 0.004, b + 0.02], w: 0.0135, h: 0.0155 }, { at: [0, y - 0.007, b + 0.043], w: 0.0095, h: 0.0125 }, { at: [0, y - 0.016, b + 0.055], w: 0.005, h: 0.007 }], 6).part(), mat("apricot", "satin"), bone);
}
/** Flying gull, wingspan 1.0, origin at the body centre, flying to +Z. animate(k, t): k 0 gliding with a few flaps .. 1 flapping. */
export function buildGull(): Piece {
  const g = new THREE.Group(), rig = new Rig(g, "bird"), white = mat("porcelain", "satin"), grey = mat("steel"), dark = mat("charcoal");
  const body = rig.bone("body", [0, 0, 0]);
  rig.add(limb([[-0.2, 0.012, 0.018, 0.012], [-0.15, 0.006, 0.038, 0.03], [-0.09, 0, 0.066, 0.058], [-0.02, -0.004, 0.085, 0.08], [0.05, 0, 0.083, 0.08], [0.1, 0.012, 0.069, 0.069], [0.135, 0.024, 0.063, 0.065], [0.175, 0.03, 0.063, 0.065], [0.212, 0.028, 0.047, 0.049], [0.23, 0.025, 0.023, 0.025]].map(([z, y, w, h]) => ({ at: [0, y, z] as P3, w, h })), 14).part(), white, 0);
  rig.add(foil([-1, -0.72, 0, 0.72, 1].map((s) => ({ a: [s * 0.032, 0.014, -0.15] as P3, b: [s * 0.083, 0.018 - abs(s) * 0.008, -0.295 + abs(s) ** 3 * 0.03] as P3, t: abs(s) === 1 ? 0.006 : 0.014 })), [0, 1, 0], 6, 1).part(), white, 0);
  gullFace(rig, 0.028, 0.17, 0.065, 0);
  for (const s of [-1, 1]) rig.add(foil([{ a: [s * 0.03, -0.05, -0.08], b: [s * 0.03, -0.064, -0.082], t: 0.014 }, { a: [s * 0.025, -0.022, -0.175], b: [s * 0.025, -0.036, -0.175], t: 0.022 }], [1, 0, 0], 6, 1).part(), mat("apricot", "satin"), 0);
  // wing: one skin with soft bends at shoulder and wrist; ribs are [span, leading z, trailing z, height, thickness]
  const R = [[0.02, 0.085, -0.075, 0.02, 0.036], [0.1, 0.092, -0.078, 0.04, 0.034], [0.18, 0.116, -0.07, 0.051, 0.029], [0.24, 0.131, -0.056, 0.054, 0.025], [0.29, 0.127, -0.05, 0.053, 0.022], [0.35, 0.098, -0.054, 0.048, 0.018], [0.415, 0.032, -0.07, 0.038, 0.014], [0.465, -0.042, -0.092, 0.029, 0.01], [0.495, -0.098, -0.116, 0.022, 0.006]];
  const wings = [1, -1].map((s) => {
    const arm = rig.bone(s > 0 ? "wingL" : "wingR", [s * 0.058, 0.036, 0.01], body), hand = rig.bone(s > 0 ? "handL" : "handR", [s * 0.262, 0.05, 0.04], arm), A = rig.id(arm), H = rig.id(hand);
    const w = foil(R.map(([x, a, b, y, t]) => ({ a: [s * x, y, a] as P3, b: [s * x, y - 0.006, b] as P3, t, camber: 0.07 })), [0, 1, 0], 8);
    const skin: Skin = (x) => (abs(x) < 0.17 ? [0, A, ss(0.02, 0.1, abs(x))] : [A, H, ss(0.215, 0.31, abs(x))]), tip = (i: number) => i >= 6, top = (j: number) => j < 3;
    rig.add(w.part((i, j) => !tip(i) && top(j)), grey, skin); rig.add(w.part((i, j) => !tip(i) && !top(j)), white, skin); rig.add(w.part(tip), dark, skin);
    return { s, arm, hand };
  });
  rig.done();
  const animate = (k: number, t: number) => {
    // a slow gate opens for a few wing beats, then the bird glides
    const gate = max(k, ss(0.45, 0.85, sin(t * 0.62) * 0.7 + sin(t * 0.27 + 1.3) * 0.45)), q = t * TAU * 1.45, beat = sin(q), lag = sin(q - 1.15);
    for (const { s, arm, hand } of wings) {
      arm.rotation.z = s * lerp(0.17 + 0.03 * sin(t * 1.3), 0.12 + 0.62 * beat, gate);
      arm.rotation.x = gate * 0.12 * cos(q);
      hand.rotation.z = s * lerp(-0.26 - 0.03 * sin(t * 1.3 + 0.5), -0.14 + 0.52 * lag, gate);
      hand.rotation.y = s * gate * (0.12 - 0.22 * max(0, cos(q)));
    }
    body.position.y = -0.028 * gate * beat + 0.012 * sin(t * 0.9);
    body.rotation.x = 0.03 * sin(t * 0.7) - 0.05 * gate;
  };
  animate(0, 0);
  return piece("gull", g, { footprint: [0, 0], height: 0.2, anchors: [], mount: "surface" }, animate);
}
/** The same gull standing with folded wings, feet on y = 0. animate(k, t): looks around; k = 1 dozes with the head drawn in. */
export function buildGullStanding(): Piece {
  const g = new THREE.Group(), rig = new Rig(g, "gull"), white = mat("porcelain", "satin"), orange = mat("apricot", "satin");
  const feet = rig.bone("feet", [0, 0, 0]), bird = rig.bone("bird", [0, 0.16, 0], feet), HY = 0.335, head = rig.bone("head", [0, HY, 0.098], bird);
  // one skin from tail to crown; stations are [z, y, half width, half depth]
  rig.add(limb([[-0.19, 0.215, 0.02, 0.014], [-0.14, 0.212, 0.044, 0.036], [-0.07, 0.215, 0.074, 0.067], [0.0, 0.222, 0.091, 0.085], [0.05, 0.243, 0.087, 0.082], [0.083, 0.283, 0.069, 0.068], [0.097, 0.321, 0.0575, 0.058], [0.106, 0.347, 0.0605, 0.063], [0.11, 0.371, 0.0655, 0.069], [0.108, 0.396, 0.0605, 0.062], [0.105, 0.416, 0.045, 0.046], [0.103, 0.429, 0.022, 0.023]].map(([z, y, w, h]) => ({ at: [0, y, z] as P3, w, h })), 12, [0, 0.6, -0.8]).part(), white, (_x, y, z) => [1, 2, z > 0.02 ? ss(0.285, 0.362, y) : 0]);
  rig.add(foil([-1, -0.6, 0.6, 1].map((s) => ({ a: [s * 0.025, 0.216, -0.14] as P3, b: [s * 0.045, 0.203 - abs(s) * 0.006, -0.25 + abs(s) ** 3 * 0.02] as P3, t: 0.013 })), [0, 1, 0], 6, 1).part(), white, 1);
  for (const s of [-1, 1]) {
    const w = foil([[0.086, 0.27, 0.243, 0.066, 0.014], [0.06, 0.294, 0.212, 0.084, 0.025], [-0.005, 0.3, 0.178, 0.092, 0.027], [-0.075, 0.283, 0.176, 0.079, 0.025], [-0.145, 0.255, 0.191, 0.053, 0.021], [-0.21, 0.232, 0.201, 0.027, 0.017], [-0.268, 0.215, 0.203, 0.008, 0.01]].map(([z, a, b, x, t], i) => ({ a: [s * (x - 0.014 * (i > 0 && i < 5 ? 1 : 0)), a, z] as P3, b: [s * x, b, z] as P3, t, camber: i < 5 ? 0.09 : 0.03 })), [s, 0, 0], 8, 1);
    rig.add(w.part((i, j) => i < 5 && j < 3), mat("steel"), 1); rig.add(w.part((i, j) => i < 5 && j >= 3), white, 1); rig.add(w.part((i) => i >= 5), mat("charcoal"), 1);
    // leg with a knee; foot: three round toes joined by a web
    rig.add(limb([{ at: [s * 0.036, 0.165, -0.002], w: 0.018, h: 0.018 }, { at: [s * 0.038, 0.122, -0.004], w: 0.0095, h: 0.0095 }, { at: [s * 0.039, 0.08, -0.008], w: 0.012, h: 0.012 }, { at: [s * 0.04, 0.01, 0.002], w: 0.0088, h: 0.0088 }], 5, [0, 0, 1]).part(), orange, 0);
    const toe = [1, 0.86, 0.8, 0.98, 0.9, 0.42, 0.36, 0.42, 0.9, 0.98, 0.8, 0.86], ang = [0, 0.24, 0.5, 0.78, 1.0, 1.7, PI, -1.7, -1.0, -0.78, -0.5, -0.24];
    rig.add(new Surf(2, 12, true, (i, j) => { const q = ang[j] + s * 0.16, l = toe[j] * 0.066 * [0, 0.96, 1][i]; return [s * 0.041 + l * sin(q), [0.021, 0.0095, 0][i], 0.002 + l * cos(q)]; }).part(), orange, 0);
  }
  gullFace(rig, HY + 0.033, 0.117, 0.065, 2);
  rig.done();
  const look = (n: number) => (hash(n) - 0.5) * 2.1;
  const animate = (k: number, t: number) => {
    const s = t / 2.3, n = floor(s), q = ss(0, 0.13, s - n), a = lerp(look(n - 1), look(n), q);
    head.rotation.set(0.05 * sin(n * 2.1) + 0.2 * k, a * (1 - 0.75 * k), 0.09 * lerp(look(n + 6), look(n + 7), q) * (1 - k));
    head.position.y = HY - 0.16 - 0.02 * k + 0.004 * sin(PI * q);
    bird.position.y = 0.16 + 0.0025 * sin(t * 1.9); bird.rotation.x = 0.012 * sin(t * 0.8);
  };
  animate(0, 0);
  return piece("gullStanding", g, { footprint: [0.2, 0.5], height: 0.43, anchors: [], mount: "surface" }, animate);
}

export interface GullPose { pos: P3; heading: number; bank: number }
/** Smooth loops over the sea (place coordinates). heading = rotation.y, bank = rotation.z with order "YXZ". Pass `out` to avoid allocation. */
export function gullPath(t: number, i: number, out: GullPose = { pos: [0, 0, 0], heading: 0, bank: 0 }): GullPose {
  const h1 = hash(i + 1), h2 = hash(i + 21), h3 = hash(i + 41), dir = i % 2 ? -1 : 1, w = dir * (TAU / (21 + 6 * h1)), q = w * t + i * 2.4 + h2 * 2;
  const A = 3.5 + 0.7 * h2, B = 2.5 + 0.5 * h3, a = 0.5, b = 0.36, f = h1 * TAU;
  const x = -2.2 + (h3 - 0.5) * 0.9 + A * sin(q) + a * sin(2 * q + f), z = -4.7 + (h1 - 0.5) * 0.6 + B * cos(q) + b * cos(2 * q + f * 0.7);
  const vx = w * (A * cos(q) + 2 * a * cos(2 * q + f)), vz = w * (-B * sin(q) - 2 * b * sin(2 * q + f * 0.7));
  const ax = -w * w * (A * sin(q) + 4 * a * sin(2 * q + f)), az = -w * w * (B * cos(q) + 4 * b * cos(2 * q + f * 0.7));
  out.pos[0] = x; out.pos[1] = 3.64 + 0.55 * (i % 3) + 0.15 * sin(t * 0.35) + 0.05 * sin(2 * q); // height bands keep the birds apart out.pos[2] = z;
  out.heading = Math.atan2(vx, vz);
  const v2 = vx * vx + vz * vz; // turn rate times speed, softened
  out.bank = -0.62 * Math.tanh((1.5 * (ax * vz - az * vx)) / sqrt(v2 + 0.01));
  return out;
}

/* ================= crab ================= */
/** Small crab, 0.42 wide, walks sideways (along X), face to +Z. animate(k, t): k = 0 resting .. 1 walking. */
export function buildCrab(): Piece {
  const g = new THREE.Group(), rig = new Rig(g, "crab"), red = mat("terracotta", "satin"), soft = mat("apricot", "satin"), cream = mat("cream", "satin");
  const root = rig.bone("root", [0, 0, 0]), body = rig.bone("body", [0, 0.09, 0], root), B = 1;
  // shell: one skin, coloured below the rim
  const N = 18, Rr = [0, 0.52, 0.84, 1, 0.88, 0], Yy = [0.16, 0.15, 0.127, 0.09, 0.058, 0.046];
  const shell = new Surf(5, N, true, (i, j) => { const q = (j / N) * TAU, c = cos(q), s = sin(q), r = Rr[i]; return [0.12 * sgnPow(s, 0.86) * r * (1 - 0.1 * max(0, -c)), Yy[i] + (i < 4 ? 0.012 * c * r : 0), 0.088 * sgnPow(c, 0.86) * r]; });
  rig.add(shell.part((i) => i < 3), red, B); rig.add(shell.part((i) => i >= 3), soft, B);
  // eyes on stalks that sway a little
  const stalks = [1, -1].map((s) => {
    const b = rig.bone(s > 0 ? "eyeL" : "eyeR", [s * 0.038, 0.135, 0.056], body), E = rig.id(b), c: P3 = [s * 0.046, 0.204, 0.07];
    rig.add(rope([[s * 0.036, 0.125, 0.053], [c[0], c[1] - 0.02, c[2] - 0.002]], (u) => lerp(0.0155, 0.0115, u), 1, 5, [0, 0, 1]).part(), red, E);
    rig.add(sph(0.0295, 8, 6), mat("porcelain", "satin"), E, new THREE.Matrix4().makeTranslation(...c));
    eye(rig, [c[0] - s * 0.002, c[1] + 0.001, c[2] + 0.0195], [-s * 0.06, 0.06, 1], 0.0205, E);
    return { s, b };
  });
  rig.add(rope([[-0.032, 0.0845, 0.083], [-0.019, 0.0725, 0.0875], [0, 0.0675, 0.0888], [0.019, 0.0725, 0.0875], [0.032, 0.0845, 0.083]], (u) => 0.002 + 0.0026 * sin(PI * u), 6, 3).part(), EYE(), B);
  // raised claws, the left one bigger
  const X = new THREE.Vector3(1, 0, 0), claws = [1, -1].map((s) => {
    const m = s > 0 ? 1.2 : 0.96, sh: P3 = [s * 0.096, 0.088, 0.046], el: P3 = [s * 0.152, 0.098, 0.088], arm = rig.bone(s > 0 ? "clawL" : "clawR", sh, body), A = rig.id(arm);
    rig.add(limb([{ at: sh, w: 0.016, h: 0.016 }, { at: [s * 0.132, 0.09, 0.066], w: 0.019, h: 0.019 }, { at: el, w: 0.014, h: 0.014 }], 5).part(), soft, A);
    // fingers point up and forward, the gap faces the viewer, the moving finger is on the inside
    const fz = norm([-s * 0.12, 0.86, 0.52]), fx = norm(cross([-s, 0, 0.12], fz)), fy = cross(fz, fx), qt = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...fx), new THREE.Vector3(...fy), new THREE.Vector3(...fz))), at = new THREE.Matrix4().compose(new THREE.Vector3(...el), qt, new THREE.Vector3(m, m, m));
    const P = limb([{ at: [0, 0, -0.006], w: 0.012, h: 0.012 }, { at: [0, 0.003, 0.018], w: 0.027, h: 0.031 }, { at: [0, 0.001, 0.045], w: 0.029, h: 0.036 }, { at: [0, -0.014, 0.068], w: 0.02, h: 0.02 }, { at: [0, -0.016, 0.092], w: 0.0125, h: 0.0125 }, { at: [0, -0.003, 0.114], w: 0.005, h: 0.006 }], 6);
    rig.add(P.part((i) => i < 4), red, A, at); rig.add(P.part((i) => i >= 4), cream, A, at);
    const hinge = new THREE.Vector3(0, 0.017, 0.046).applyMatrix4(at), nip = rig.bone(s > 0 ? "nipL" : "nipR", [hinge.x, hinge.y, hinge.z], arm), T = limb([{ at: [0, 0.012, 0.038], w: 0.013, h: 0.013 }, { at: [0, 0.026, 0.062], w: 0.0145, h: 0.0125 }, { at: [0, 0.025, 0.085], w: 0.0105, h: 0.0095 }, { at: [0, 0.011, 0.107], w: 0.0045, h: 0.005 }], 5);
    rig.add(T.part((i) => i < 3), red, rig.id(nip), at); rig.add(T.part((i) => i >= 3), cream, rig.id(nip), at);
    return { s, arm, nip, axis: X.clone().applyQuaternion(qt) };
  });
  // six legs with hip and knee
  const legs = [0, 1, 2, 3, 4, 5].map((n) => {
    const s = n < 3 ? 1 : -1, r = n % 3, yaw = [0.4, -0.1, -0.62][r], L = [0.99, 1.04, 0.98][r], hx = s * [0.084, 0.092, 0.078][r], hz = [0.024, -0.016, -0.052][r], dx = s * cos(yaw), dz = sin(yaw), hy = 0.078;
    const hip = rig.bone(`leg${n}`, [hx, hy, hz], root), knee = rig.bone(`knee${n}`, [hx + dx * 0.066 * L, hy + 0.026, hz + dz * 0.066 * L], hip), H = rig.id(hip), K = rig.id(knee);
    const l = limb(([[0, 0, 0.0135], [0.04, 0.026, 0.0145], [0.066, 0.027, 0.0125], [0.094, -0.026, 0.0095], [0.114, -0.076, 0.0032]] as P3[]).map(([d, y, w]) => ({ at: [hx + dx * d * L, hy + y, hz + dz * d * L] as P3, w, h: w })), 5);
    const skin: Skin = (x, _y, z) => [H, K, ss(0.054, 0.078, ((x - hx) * dx + (z - hz) * dz) / L)];
    rig.add(l.part((i) => i < 3), red, skin); rig.add(l.part((i) => i >= 3), soft, skin);
    return { s, hip, knee, axis: new THREE.Vector3(-dz, 0, dx), ph: ((r + (s > 0 ? 0 : 1)) % 2) * PI + r * 0.45 };
  });
  rig.done();
  const animate = (k: number, t: number) => {
    const w = t * 13;
    for (const l of legs) { // reach out, set down, pull: left and right legs mirror each other
      const lift = max(0, sin(w + l.ph)), reach = l.s * cos(w + l.ph), tap = (1 - k) * max(0, sin(t * 1.7 + l.ph * 1.3) - 0.9) * 3;
      l.hip.quaternion.setFromAxisAngle(l.axis, k * (0.3 * lift - 0.1 * reach) + tap); l.knee.quaternion.setFromAxisAngle(l.axis, k * (0.42 * reach + 0.12 * lift) - tap * 0.6);
    }
    body.position.y = 0.09 + k * 0.006 * sin(w * 2) + (1 - k) * 0.002 * sin(t * 2.2); body.rotation.z = k * 0.045 * sin(w); body.rotation.y = 0.05 * sin(t * 0.7);
    for (const { s, b } of stalks) b.rotation.set(0.05 * sin(t * 1.4 + s), 0, 0.07 * sin(t * 1.1 + s * 0.8) + k * 0.06 * sin(w - 0.8));
    for (const { s, arm, nip, axis } of claws) {
      const c = frac(t / 3.4 + (s > 0 ? 0 : 0.43)) * 3.4, snap = max(ss(0, 0.1, c) * (1 - ss(0.12, 0.2, c)), ss(0.26, 0.36, c) * (1 - ss(0.38, 0.46, c)));
      nip.quaternion.setFromAxisAngle(axis, 0.12 - 0.62 * snap - 0.06 * sin(t * 1.5 + s));
      arm.rotation.set(-0.28 * ss(0, 0.12, c) * (1 - ss(0.6, 1.1, c)) - 0.05 * sin(t * 1.3 + s), 0, s * 0.06 * sin(t * 1.1 + s));
    }
  };
  animate(0, 0);
  return piece("crab", g, { label: "小螃蟹", footprint: [0.42, 0.3], height: 0.25, anchors: [], mount: "surface" }, animate);
}

/* ================= dolphin ================= */
/** Dolphin, 1.3 long, nose +Z, origin at the body centre. animate(k, t): tail beats, k = strength 0..1. */
export function buildDolphin(): Piece {
  const g = new THREE.Group(), rig = new Rig(g, "dolphin"), back = mat("denim", "satin"), belly = mat("cream", "satin");
  const top = curve([[-0.6, 0.03], [-0.5, 0.045], [-0.38, 0.074], [-0.22, 0.122], [-0.06, 0.166], [0.08, 0.181], [0.22, 0.176], [0.34, 0.156], [0.43, 0.124], [0.49, 0.074], [0.525, 0.022], [0.56, 0.004], [0.61, -0.008], [0.64, -0.022], [0.65, -0.037]]);
  const bot = curve([[-0.6, -0.012], [-0.5, -0.03], [-0.38, -0.054], [-0.22, -0.098], [-0.06, -0.142], [0.1, -0.16], [0.25, -0.152], [0.38, -0.126], [0.47, -0.098], [0.55, -0.078], [0.61, -0.069], [0.64, -0.056], [0.65, -0.037]]);
  const wide = curve([[-0.6, 0.018], [-0.5, 0.028], [-0.38, 0.05], [-0.22, 0.096], [-0.06, 0.148], [0.08, 0.17], [0.22, 0.168], [0.34, 0.148], [0.43, 0.116], [0.49, 0.08], [0.525, 0.056], [0.56, 0.046], [0.61, 0.038], [0.64, 0.022], [0.65, 0]]);
  const lineA = curve([[-0.6, 2.75], [-0.42, 2.55], [-0.2, 2.1], [0, 1.86], [0.18, 1.86], [0.32, 1.82], [0.44, 1.74], [0.53, 1.62], [0.65, 1.57]]); // where the back colour ends, angle from the top
  const arch = (z: number) => 0.02 - 0.17 * z * z;
  const at = (z: number, a: number, out = 0): P3 => { const t = top(z), b = bot(z), c = lerp(b, t, 0.47), h = cos(a) > 0 ? t - c : c - b; return [(wide(z) + out) * sin(a), arch(z) + c + (h + out) * cos(a), z]; };
  const N = 20, HALF = N / 2, J0 = 6, ang = (z: number, j: number) => { const m = j <= HALF ? j : N - j, L = lineA(z), a = m <= J0 ? (m / J0) * L : lerp(L, PI, (m - J0) / (HALF - J0)); return j <= HALF ? a : -a; };
  const zs = [0.65, 0.643, 0.615, 0.565, 0.53, 0.505, 0.475, 0.43, 0.36, 0.265, 0.15, 0.03, -0.09, -0.2, -0.31, -0.42, -0.51, -0.555], y = (z: number) => top(z) + arch(z);
  const body = rig.bone("body", [0, 0, 0]), tail = rig.bone("tail", [0, arch(-0.12), -0.12], body), fluke = rig.bone("fluke", [0, arch(-0.45), -0.45], tail);
  const skin: Skin = (_x, _y, z) => (z > -0.3 ? [0, 1, 1 - ss(-0.3, 0.06, z)] : [1, 2, 1 - ss(-0.54, -0.36, z)]);
  const shape = new Surf(zs.length, N, true, (i, j) => (i === zs.length ? [0, arch(-0.57) + 0.01, -0.57] : at(zs[i], ang(zs[i], j)))), isBack = (j: number) => j < J0 || j >= N - J0;
  const blue = (i: number, j: number) => isBack(j) || i > zs.length - 4; // tail stock is blue all round
  rig.add(shape.part(blue), back, skin); rig.add(shape.part((i, j) => !blue(i, j)), belly, skin);
  // fins
  rig.add(foil([[-0.03, 0.12, -0.13, 0.056], [0.036, 0.066, -0.115, 0.05], [0.08, 0.012, -0.109, 0.04], [0.116, -0.048, -0.12, 0.029], [0.138, -0.096, -0.141, 0.018], [0.145, -0.126, -0.152, 0.01]].map(([h, a, b, t]) => ({ a: [0, y(0) + h, a] as P3, b: [0, y(0) + h, b] as P3, t })), [1, 0, 0], 8).part(), back, skin);
  for (const s of [-1, 1]) rig.add(foil([[0.1, -0.075, 0.345, 0.215, 0.036], [0.165, -0.125, 0.318, 0.185, 0.036], [0.222, -0.17, 0.255, 0.138, 0.028], [0.26, -0.197, 0.182, 0.1, 0.018], [0.274, -0.206, 0.132, 0.09, 0.01]].map(([x, h, a, b, t]) => ({ a: [s * x, h, a] as P3, b: [s * x, h - 0.008, b] as P3, t })), [s * 0.6, 0.8, 0], 8).part(), back, 0);
  const fy = arch(-0.53) + 0.012;
  rig.add(foil([[0, -0.47, -0.578, 0.04], [0.07, -0.478, -0.615, 0.036], [0.14, -0.515, -0.64, 0.028], [0.195, -0.575, -0.652, 0.018], [0.225, -0.63, -0.66, 0.008]].flatMap((q, i, all) => (i ? [[-all[i][0], ...all[i].slice(1)], q] : [q])).sort((a, b) => a[0] - b[0]).map(([x, a, b, t]) => ({ a: [x, fy, a] as P3, b: [x, fy + 0.03 * abs(x), b] as P3, t })), [0, 1, 0], 8).part(), back, skin);
  // eyes and smile
  for (const s of [-1, 1]) { const e = at(0.415, 1.42, -0.003); eye(rig, [s * e[0], e[1], e[2]], [s, 0.12, 0.42], 0.029, 0); }
  const lip = (z: number, up: number): P3 => at(z, lineA(z) - up, -0.0005);
  const half: P3[] = [lip(0.615, 0), lip(0.565, 0), lip(0.52, 0.02), lip(0.488, 0.1), lip(0.472, 0.22)];
  for (const s of [-1, 1]) rig.add(rope(half.map(([x, a, z]): P3 => [s * x, a, z]), (u) => 0.0042 * min(1, 0.35 + 4 * min(u, 1.05 - u)), 7, 3).part(), EYE(), 0);
  rig.done();
  const animate = (k: number, t: number) => { const q = t * lerp(4.2, 6.5, k), a = lerp(0.2, 0.34, k); tail.rotation.x = 0.08 + a * sin(q); fluke.rotation.x = 1.3 * a * sin(q - 0.9); body.rotation.x = -0.16 * a * sin(q); };
  animate(0, 0);
  return piece("dolphin", g, { label: "海豚", footprint: [0.56, 1.3], height: 0.5, anchors: [], mount: "surface" }, animate);
}

export interface JumpPose { visible: boolean; pos: P3; pitch: number; splash: number; /** rotation.y of the jump */ heading: number; /** where the splash stands */ splashPos: P3 }
const JUMP = { every: 14, time: 2, x: -5.5, z: -5.5, sea: -0.1, span: 2.9, low: -0.95, peak: 1.1, heading: 1.25 };
/** One dolphin jump every 14 s around (-5.5, -5.5). pitch = rotation.x, heading = rotation.y (order "YXZ"); splash 0..1 drives buildSplash at splashPos,
 *  first where the dolphin leaves the water, then where it enters. Pass `out` to avoid allocation. */
export function dolphinJump(t: number, out: JumpPose = { visible: false, pos: [0, 0, 0], pitch: 0, splash: 0, heading: JUMP.heading, splashPos: [0, 0, 0] }): JumpPose {
  const s = (((t % JUMP.every) + JUMP.every) % JUMP.every) - 3, q = s / JUMP.time, u = q * 2 - 1, H = JUMP.peak - JUMP.low, dx = sin(JUMP.heading), dz = cos(JUMP.heading);
  const c = min(1, max(-1, u)) * (JUMP.span / 2);
  out.visible = q > 0 && q < 1; out.heading = JUMP.heading;
  out.pos[0] = JUMP.x + dx * c; out.pos[1] = JUMP.sea + JUMP.peak - H * min(1, u * u); out.pos[2] = JUMP.z + dz * c;
  out.pitch = Math.atan2(2 * H * max(-1, min(1, u)), JUMP.span / 2); // nose up is negative rotation.x, so it falls out of the slope directly
  const cross0 = sqrt(JUMP.peak / H), t1 = ((1 - cross0) / 2) * JUMP.time - 0.12, t2 = ((1 + cross0) / 2) * JUMP.time - 0.12; // nose breaks the surface a little before the centre
  const first = s < t2, a = first ? (s - t1) / 0.95 : (s - t2) / 1.15;
  out.splash = a > 0 && a < 1 ? a : 0;
  const w = (first ? -1 : 1) * cross0 * (JUMP.span / 2) + (first ? 0.12 : 0.05);
  out.splashPos[0] = JUMP.x + dx * w; out.splashPos[1] = JUMP.sea; out.splashPos[2] = JUMP.z + dz * w;
  return out;
}
/** Splash: a crown of rounded drops and a foam ring. animate(k): 0..1 through the splash, nothing to see at 0 and 1. Origin on the water. */
export function buildSplash(): Piece {
  const g = new THREE.Group(), all = mv(g, "splash"), D = 9, foam = mat("porcelain"), water = mat("porcelain", "gloss");
  const drop = turned([[0, -0.07], [0.056, -0.042], [0.06, 0.008], [0.024, 0.075], [0, 0.112]], 8).part(), drops = new THREE.InstancedMesh(drop, water, D);
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage); drops.frustumCulled = false; drops.castShadow = true; all.add(drops);
  // foam ring: rows across the tube, written each frame
  const M = 40, K = 3, ringGeo = new Surf(K, M, true, (i, j) => [sin((j / M) * TAU) * (1 + 0.1 * (i - 1)), i === 1 || i === 2 ? 0.03 : 0, cos((j / M) * TAU) * (1 + 0.1 * (i - 1))], false).part();
  const pos = ringGeo.attributes.position as THREE.BufferAttribute, nor = ringGeo.attributes.normal as THREE.BufferAttribute, code = new Float32Array(pos.count * 2);
  for (let v = 0; v < pos.count; v++) { const x = pos.getX(v), z = pos.getZ(v); code[v * 2] = Math.atan2(x, z); code[v * 2 + 1] = Math.round((Math.hypot(x, z) - 1) / 0.1) + 1; }
  pos.setUsage(THREE.DynamicDrawUsage); nor.setUsage(THREE.DynamicDrawUsage);
  const ring = new THREE.Mesh(ringGeo, foam); ring.frustumCulled = false; ring.receiveShadow = true; all.add(ring);
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), v0 = new THREE.Vector3(), sc = new THREE.Vector3(), eu = new THREE.Euler();
  const animate = (k: number) => {
    const on = k > 0.002 && k < 0.998; all.visible = on; if (!on) return;
    for (let i = 0; i < D; i++) {
      const a = (i / D) * TAU + hash(i) * 0.35, h = hash(i + 7), hi = i % 2 ? 1 : 0.62, life = min(1, max(0, (k - 0.02 * (i % 3)) / (0.74 + 0.14 * h)));
      const rad = 0.14 + life * (0.42 + 0.26 * h), up = 4 * life * (1 - life) * (0.62 + 0.42 * h) * hi, vy = 4 * (1 - 2 * life), size = (0.95 + 0.6 * h) * ss(0, 0.12, life) * (1 - ss(0.72, 1, life));
      v0.set(sin(a) * rad, up - 0.02, cos(a) * rad); eu.set(cos(a) * (vy > 0 ? 0.35 : 2.6) * 1, 0, -sin(a) * (vy > 0 ? 0.35 : 2.6)); qt.setFromEuler(eu); sc.set(size, size * (0.8 + 0.12 * abs(vy)), size); drops.setMatrixAt(i, m4.compose(v0, qt, sc));
    }
    drops.instanceMatrix.needsUpdate = true;
    const R = 0.16 + 0.7 * (1 - (1 - k) ** 2.2), w = 0.13 * ss(0, 0.12, k) * (1 - ss(0.35, 1, k)) + 0.0001, hgt = w * 0.62;
    for (let v = 0; v < pos.count; v++) {
      const a = code[v * 2], row = code[v * 2 + 1], puff = 1 + 0.3 * sin(a * 8 + 0.6) + 0.12 * sin(a * 3), e = (row - 1.5) / 1.5, rr = R * (1 + 0.04 * sin(a * 3 + 1)) + w * puff * e, y = (abs(e) < 0.9 ? 1 : 0) * hgt * puff, l = Math.hypot(e, 0.8);
      pos.setXYZ(v, sin(a) * rr, y + 0.003, cos(a) * rr); nor.setXYZ(v, (sin(a) * e) / l, 0.8 / l, (cos(a) * e) / l);
    }
    pos.needsUpdate = true; nor.needsUpdate = true;
  };
  animate(0);
  return piece("splash", g, { footprint: [0, 0], height: 0.8, anchors: [], mount: "surface" }, animate);
}

/* ================= buoy ================= */
/** Red and cream buoy, 0.8 high above the water, origin at the waterline. animate(k, t): bobs; k = 1 lights the lamp. */
export function buildBuoy(): Piece {
  const g = new THREE.Group(), b = mv(g, "buoy"), red = mat("terracotta", "satin"), cream = mat("cream", "satin"), lamp = lampMat();
  // plump drum float with a cream belt, four stout legs, a lamp with a cap
  const rows: [number, number][] = [[0, -0.18], [0.17, -0.168], [0.252, -0.12], [0.286, -0.04], [0.29, 0.035], [0.284, 0.11], [0.262, 0.158], [0.21, 0.185], [0, 0.205]];
  const s = turned(rows, 22), white = (i: number) => i === 4;
  put(b, s.part((i) => !white(i)), red); put(b, s.part(white), cream);
  for (let q = 0; q < 4; q++) { const a = (q + 0.5) * (PI / 2), x = sin(a), z = cos(a); put(b, rope([[x * 0.185, 0.17, z * 0.185], [x * 0.062, 0.5, z * 0.062]], (u) => lerp(0.027, 0.021, u), 1, 5, [0.1, 1, 0]).part(), cream); }
  put(b, limb(Array.from({ length: 12 }, (_, j) => ({ at: [0.128 * sin((j / 12) * TAU), 0.335, 0.128 * cos((j / 12) * TAU)] as P3, w: 0.015, h: 0.015 })), 3, [0, 1, 0], true).part(), cream);
  put(b, lathe([[0, 0.478], [0.082, 0.482], [0.096, 0.5], [0.084, 0.52], [0.05, 0.524]], 10), red);
  put(b, lathe([[0.052, 0.515], [0.07, 0.55], [0.07, 0.62], [0.054, 0.655]], 10), lamp);
  put(b, lathe([[0.05, 0.638], [0.09, 0.646], [0.082, 0.676], [0.022, 0.75], [0.031, 0.778], [0, 0.8]], 10), red);
  mergeAll(g);
  const animate = (k: number, t: number) => {
    b.position.y = 0.028 * sin(t * 1.3) + 0.01 * sin(t * 2.7); b.rotation.set(0.075 * sin(t * 1.05), 0.2 * sin(t * 0.2), 0.085 * sin(t * 0.83 + 1));
    lamp.emissiveIntensity = k * 1.5 * (0.35 + 0.65 * ss(-0.2, 0.5, sin(t * 1.6)));
  };
  animate(0, 0);
  return piece("buoy", g, { label: "浮標", footprint: [0.54, 0.54], height: 0.8, anchors: [], mount: "surface" }, animate);
}

/* ================= shells ================= */
function scallop(r: number): Surf {
  const ribs = 8, J = ribs * 3, open = 1.12, rows = [0, 0.36, 0.76, 1, 1.01], Y = [0.16, 0.33, 0.31, 0.09, 0];
  return new Surf(4, J, false, (i, j) => { const u = (j / J) * 2 - 1, a = u * open, w = cos((j / 3) * TAU + PI), q = rows[i], edge = 1 - 0.5 * abs(u) ** 3, R = r * q * (1 + 0.045 * w * q) * (1 - 0.1 * u * u); return [sin(a) * R * 1.02, i === 4 ? 0 : r * (Y[i] * lerp(1, edge, q) + 0.055 * w * q * (i === 3 ? 0.6 : 1)) * (abs(u) === 1 ? 0.35 : 1), cos(a) * R]; }, false);
}
/** Beach finds in a 0.7 circle: scallop, spiral shell, starfish, pebbles; 3 to 5 of them, by seed. */
export function buildShells(o: { seed?: number } = {}): Piece {
  const g = new THREE.Group(), seed = o.seed ?? 1, rnd = (n: number) => hash(seed * 7.31 + n * 3.7), flipC = rnd(1) > 0.5;
  const spots: [number, number][] = [[-0.17, 0.1], [0.17, 0.12], [0.02, -0.17]], turn = rnd(2) * TAU, spot = (n: number): P3 => { const [x, z] = spots[(n + floor(rnd(3) * 3)) % 3], c = cos(turn), s = sin(turn); return [x * c - z * s, 0, x * s + z * c]; };
  const holder = (at: P3, yaw: number, size = 1) => { const h = new THREE.Group(); h.position.set(...at); h.rotation.y = yaw; h.scale.setScalar(size); g.add(h); return h; };
  { // scallop
    const h = holder(spot(0), rnd(4) * TAU, 0.95 + 0.15 * rnd(5)), S = scallop(0.17), m = mat(flipC ? "apricot" : "blush", "satin"), inner = new THREE.Group(); inner.position.z = -0.08; h.add(inner);
    put(inner, S.part((i) => i !== 2), m); put(inner, S.part((i) => i === 2), mat("cream", "satin"));
    put(inner, foil([{ a: [-0.052, 0.012, 0.022], b: [-0.045, 0.012, -0.012], t: 0.014 }, { a: [0, 0.026, 0.03], b: [0, 0.026, -0.016], t: 0.022 }, { a: [0.052, 0.012, 0.022], b: [0.045, 0.012, -0.012], t: 0.014 }], [0, 1, 0], 6, 1).part(), m);
  }
  { // starfish: five plump arms
    const h = holder(spot(1), rnd(6) * TAU, 1 + 0.15 * rnd(7)), J = 30;
    put(h, new Surf(3, J, true, (i, j) => { const a = (j / J) * TAU, c = i ? cos(2.5 * a) ** 2 : 1, R = 0.05 + 0.06 * c ** 1.2, q = [0, 0.58, 0.97, 1][i]; return [sin(a) * R * q, [0.037, 0.033, 0.014, 0][i] * lerp(0.82, 1, c), cos(a) * R * q]; }).part(), mat(flipC ? "blush" : "apricot", "satin"));
    for (let n = 0; n < 5; n++) { const a = (n / 5) * TAU; put(h, dome([sin(a) * 0.05, 0.034, cos(a) * 0.05], [0.001, 1, 0.001], 0.0085, 0.006, 5, 1), mat("cream", "satin"), { shadow: false }); }
  }
  if (rnd(8) > 0.25 || o.seed === undefined) { // spiral shell, whorls follow the grid, mouth towards the ground
    const h = holder(spot(2), rnd(9) * TAU, 1.05 + 0.15 * rnd(10)), J = 7, W = 4, K = 3, I = W * K;
    const S = new Surf(I + 1, J, true, (i, j) => { if (i === 0) return [0, 0.028, 0.094]; const u = min(1, max(0.02, (i + j / J - 0.5) / (I + 0.5))), a = (j / J) * TAU, whorl = abs(sin(PI * (i / K + j / J / K))), e = i > I, R = (0.005 + 0.05 * u ** 1.1) * (0.76 + 0.34 * whorl) * (e ? 0.45 : 1); return [cos(a) * R, sin(a) * R + 0.028 + 0.022 * u, 0.09 - 0.165 * u ** 0.85 - (e ? 0.012 : 0)]; });
    put(h, S.part((i) => i % K !== 1), mat("cream", "satin")); put(h, S.part((i) => i % K === 1), mat(flipC ? "apricot" : "blush", "satin"));
    put(h, limb([{ at: [0.03, 0.034, -0.012], w: 0.007, h: 0.012 }, { at: [0.041, 0.036, -0.045], w: 0.02, h: 0.031 }, { at: [0.022, 0.028, -0.094], w: 0.012, h: 0.016 }], 6).part(), mat("blush", "satin"));
  }
  const pebble = (a: number, d: number, r: number, m: THREE.Material, q: number) => put(g, new Surf(4, 7, true, (i, j) => { const v = (i / 4) * PI, b = (j / 7) * TAU, s = sin(v) ** 0.8; return [r * s * sin(b) * (1 + 0.12 * cos(b + q)), r * 0.52 * (cos(v) + 0.8), r * 0.78 * s * cos(b)]; }).part(), m, { at: [sin(a) * d, 0, cos(a) * d], rot: [0, q, 0] });
  // pebbles lie in the gap between two finds
  const [sx, , sz] = spot(floor(rnd(11) * 3)), pa = Math.atan2(-sx, -sz);
  if (rnd(12) > 0.2 || o.seed === undefined) pebble(pa, 0.24, 0.056, mat("stone", "satin"), rnd(13) * 3);
  pebble(pa + 0.36, 0.3, 0.036, mat("linen", "satin"), rnd(14) * 3);
  mergeStatic(g);
  return piece("shells", g, { label: "貝殼", footprint: [0, 0], height: 0.08, anchors: [], mount: "surface" });
}
