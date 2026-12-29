// @ts-nocheck -- a few names are left unused; runs as is
/* Office plants. Label: none, they only sway a little with t. Every leaf is a thin closed shell: folded along the middle, curved down to the tip, pillowed between the veins. */
import * as THREE from "three";
import { mat, put, cyl, lathe, piece, type Piece } from "./lod";
import { finish, leg, mover, pad, rnd } from "./util";
import { skin } from "./tallkit";

type P3 = [number, number, number];
type P2 = [number, number];
const V = (p: P3) => new THREE.Vector3(...p);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/* ---------- leaf tools ---------- */
/** Triangle collector that welds equal corners, so that normals run smoothly over the skin. */
class Skin {
  private pos: number[] = []; private idx: number[] = []; private seen = new Map<string, number>();
  /** `side` keeps the upper and the lower skin apart where they must not share a corner */
  v(p: P3, side = 0): number {
    const k = `${side}|${p.map((q) => Math.round(q * 2e4)).join()}`; let i = this.seen.get(k);
    if (i === undefined) { i = this.pos.length / 3; this.pos.push(...p); this.seen.set(k, i); } return i;
  }
  tri(a: number, b: number, c: number) { if (a !== b && b !== c && a !== c) this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d); }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setIndex(this.idx); g.computeVertexNormals();
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((this.pos.length / 3) * 2), 2)); return g;
  }
}
/** Tapered stalk through points. */
function stalk(pts: P3[], r0: number, r1: number, seg = 9, rs = 5): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map(V), false, "centripetal"), g = new THREE.TubeGeometry(c, seg, 1, rs, false), p = g.attributes.position as THREE.BufferAttribute, o = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { c.getPointAt(i / seg, o); const r = lerp(r0, r1, i / seg); for (let j = 0; j <= rs; j++) { const n = i * (rs + 1) + j; q.fromBufferAttribute(p, n).sub(o).multiplyScalar(r).add(o); p.setXYZ(n, q.x, q.y, q.z); } }
  return g;
}
/** Leaves are modelled lying down: base at the origin, tip along +Z, upper side +Y. This turns one into place. */
function setLeaf(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, at: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, scale = 1): THREE.Mesh {
  const z = dir.clone().normalize(), x = new THREE.Vector3().crossVectors(up, z).normalize(), y = new THREE.Vector3().crossVectors(z, x), mesh = put(parent, g, m);
  mesh.position.copy(at); mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); mesh.scale.setScalar(scale); return mesh;
}
/** Smooth curve through 2D points, u 0..1. */
const curve2 = (pts: P2[]) => { const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "centripetal"), q = new THREE.Vector3(); return (u: number): P2 => { c.getPoint(Math.min(1, Math.max(0, u)), q); return [q.x, q.y]; }; };

/** Split heart leaf, 1 long and about 0.95 wide: fingers along the side veins with cuts between them that open towards the rim. */
function monsteraLeaf(seed: number, cut = 1, droop = 0.34): THREE.BufferGeometry {
  const rim = curve2([[0.025, -0.1], [0.15, -0.2], [0.34, -0.14], [0.48, 0.08], [0.485, 0.34], [0.41, 0.6], [0.265, 0.81], [0.11, 0.945], [0, 1.03]]), S = new Skin();
  const stops = [0, 0.25, 0.42, 0.57, 0.71, 1], L = stops.length - 1;
  const rib = (v: number) => 0.82 * v ** 1.1, bend = (x: number, z: number, lift: number): P3 => {
    const a = Math.abs(x); return [x * 0.97, 0.36 * a - 0.68 * a * a + lift - droop * Math.max(0, z) ** 2 - 0.5 * Math.min(0, z) ** 2, z - 0.09 * droop * z * z];
  };
  for (const s of [-1, 1]) for (let k = 0; k < L; k++) {
    const v0 = stops[k]!, v1 = stops[k + 1]!, last = k === L - 1, vm = last ? v0 + 0.12 : (v0 + v1) / 2, q = (n: number) => rnd(k * 3 + n + (s > 0 ? 40 : 0) + seed * 13), w = 1 - q(1) * 0.06;
    // [u, how far the cut below and the cut above eat into the finger, pillow]
    const cols: [number, number, number, number][] = [[0, 0, 0, 0], [last ? 0.5 : 0.4 + q(2) * 0.1, 0, 0, 0.026], [0.74, 0.011, 0.011, 0.034], [0.95, 0.032, 0.032, 0.022]];
    const pt = (u: number, v: number, lift: number): P3 => { const [rx, rz] = rim(v); return bend(s * rx * u * w, lerp(rib(v), rz, u) - (last ? 0 : 0.04 * Math.sin(Math.PI * u)), lift); };
    const lo = cols.map(([u, a]) => pt(u, v0 + a * (k === 0 ? 0.2 : cut), 0)), hi = cols.map(([u, , b]) => pt(u, v1 - (last ? 0 : b * cut), 0)), mid = cols.map(([u, , , l]) => pt(u, vm, l)), tip = pt(1, vm, 0.01), far = pt(1, v0 + 0.205, 0.004);
    const f = (a: number, b: number, d: number) => (s > 0 ? S.tri(a, b, d) : S.tri(a, d, b));
    for (let i = 0; i < 3; i++) { const [a, b, d, e, h, j] = [lo[i]!, lo[i + 1]!, mid[i]!, mid[i + 1]!, hi[i]!, hi[i + 1]!].map((p) => S.v(p)) as [number, number, number, number, number, number]; f(a, d, b); f(b, d, e); f(d, h, e); f(e, h, j); }
    const T = S.v(tip); f(S.v(lo[3]!), S.v(mid[3]!), T); if (last) { f(S.v(mid[3]!), S.v(far), T); f(S.v(mid[3]!), S.v(hi[3]!), S.v(far)); } else f(S.v(mid[3]!), S.v(hi[3]!), T);
    // underside: same rim (own normals, so the edge stays crisp), its own simple inside a little lower
    const low = (p: P3): number => S.v([p[0], p[1] - 0.02, p[2]], 1), r = (p: P3) => S.v(p, 1), u0 = low(lo[0]!), u1 = low(hi[0]!), m1 = low(mid[1]!), first = k === 0;
    const ring = [first ? r(lo[1]!) : low(lo[1]!), r(lo[2]!), r(lo[3]!), r(tip), ...(last ? [r(far)] : []), r(hi[3]!), r(hi[2]!), last ? r(hi[1]!) : low(hi[1]!)];
    f(u0, ring[0]!, m1); f(u0, m1, u1); f(u1, m1, ring.at(-1)!); for (let i = 0; i < ring.length - 1; i++) f(m1, ring[i]!, ring[i + 1]!);
  }
  return S.done();
}
/** Pale middle vein that lies in the fold of a monstera leaf. */
const monsteraRib = (droop: number) => { const p = (z: number): P3 => [0, 0.004 - droop * z * z, z - 0.09 * droop * z * z]; return stalk([p(-0.01), p(0.25), p(0.5), p(0.74)], 0.017, 0.007, 3, 4); };
/** Whole leaf, 1 long: `w` = half width; `prof` = where it is widest (0.5 = oval, 0.35 = egg, 0.3 with notch = heart). rows = cross ribs. */
function plainLeaf(w: number, o: { rows?: number; wide?: number; fold?: number; droop?: number; notch?: number; tip?: number; thick?: number } = {}): THREE.BufferGeometry {
  const R = o.rows ?? 3, wide = o.wide ?? 0.45, fold = o.fold ?? 0.35, droop = o.droop ?? 0.3, notch = o.notch ?? 0, th = o.thick ?? 0.03, sharp = o.tip ?? 1, S = new Skin();
  const half = (z: number) => { const q = z < wide ? Math.sqrt(Math.max(0, 1 - ((wide - z) / wide) ** 2)) : Math.max(0, 1 - ((z - wide) / (1 - wide)) ** (1.3 + 0.7 * sharp)) ** (0.75 + 0.25 * sharp); return w * q; };
  const y = (x: number, z: number) => fold * Math.abs(x) - fold * 0.9 * (x * x) / w - droop * z * z;
  const at = (x: number, z: number): P3 => [x, y(x, z), z], base = S.v(at(0, 0)), tip = S.v(at(0, 1)), zs = Array.from({ length: R }, (_, i) => (i + 0.75) / (R + 0.55));
  for (const s of [-1, 1]) {
    const f = (a: number, b: number, c: number) => (s > 0 ? S.tri(a, b, c) : S.tri(a, c, b)); let pc = base, pe = base, pu = base;
    for (const z of zs) {
      const e = S.v(at(s * half(z), z - (z < wide ? notch * (1 - z / wide) : 0))), c = S.v(at(0, z)), u = S.v([0, y(0, z) - th, z], 1);
      f(pc, c, pe); f(pe, c, e); f(pu, pe, u); f(pe, e, u); pc = c; pe = e; pu = u;
    }
    f(pc, tip, pe); f(pu, pe, tip);
  }
  return S.done();
}
/** Small heart leaf, 1 long: two round shoulders, a clear notch, folded along the vein. */
function heartLeaf(fold = 0.55, droop = 0.12): THREE.BufferGeometry {
  const S = new Skin(), rim: P2[] = [[0.17, -0.19], [0.38, -0.1], [0.42, 0.18], [0.22, 0.6], [0, 1.06]], mz = [0, 0.2, 0.5], y = (x: number, z: number) => fold * x - fold * 0.95 * x * x - droop * z * z;
  for (const s of [-1, 1]) for (const low of [0, 1]) {
    const f = (a: number, b: number, c: number) => ((s > 0) !== (low === 1) ? S.tri(a, b, c) : S.tri(a, c, b)), k = low * 2 + (s > 0 ? 1 : 0), r = rim.map(([x, z]) => S.v([s * x, y(x, z), z], k)), m = mz.map((z) => S.v([0, y(0, z) - low * 0.035, z], k)); // a crease in the middle: each half takes its own light
    f(m[0]!, r[1]!, r[0]!); f(m[0]!, m[1]!, r[1]!); f(m[1]!, r[2]!, r[1]!); f(m[1]!, m[2]!, r[2]!); f(m[2]!, r[3]!, r[2]!); f(m[2]!, r[4]!, r[3]!);
  }
  return S.done();
}
/** Sword blade standing on the origin, 1 high: a trough that twists and closes to a point. part "body" is the dark middle, "edge" the light border on both sides. */
function sword(h: number, w: number, part: "body" | "edge", lean: number, twist: number, bow: number, rows = 7, border = 0.0075): THREE.BufferGeometry {
  const S = new Skin(), prof = (v: number) => w * (0.62 + 0.38 * Math.sin(Math.min(1, v / 0.55) * Math.PI * 0.5)) * (v < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - ((v - 0.55) / 0.45) ** 2.1)));
  const P = (a: number, v: number, back: number): P3 => { // a = -1..1 across
    const hw = prof(v), th = twist * v, x = a * hw, z = (a * a) * hw * 0.42 - back, c = Math.cos(th), s = Math.sin(th);
    return [x * c + z * s + lean * v * v * h, v * h, -x * s + z * c + bow * v * v * h];
  };
  const inn = (v: number) => 1 - Math.min(1, border / Math.max(border * 1.01, prof(v))), vs = Array.from({ length: rows + 1 }, (_, i) => 1 - (1 - i / rows) ** 1.4);
  for (let i = 0; i < rows; i++) {
    const v0 = vs[i]!, v1 = vs[i + 1]!, end = i === rows - 1, b = 0.0075;
    const strip = (a0: number, a1: number, c0: number, c1: number, back0: number, back1: number, side: number, flip = false) => { const q = [S.v(P(a0, v0, back0), side), S.v(P(a1, v0, back1), side), S.v(P(c1, v1, end ? b * 0.4 : back1), side), S.v(P(c0, v1, end ? b * 0.4 : back0), side)] as const; if (flip) S.quad(q[0], q[3], q[2], q[1]); else S.quad(...q); };
    const j0 = inn(v0), j1 = end ? 0 : inn(v1);
    if (part === "body") { strip(-j0, 0, -j1, 0, 0, 0, 0); strip(0, j0, 0, j1, 0, 0, 0); strip(-j0, 0, -j1, 0, b, b, 1, true); strip(0, j0, 0, j1, b, b, 1, true); }
    else for (const s of [-1, 1]) { const e1 = end ? 0 : 1, f = s < 0; strip(s * j0, s, s * j1, s * e1, -0.0025, b * 0.4, s, f); strip(s * j0, s, s * j1, s * e1, b + 0.002, b * 0.4, s * 2, !f); }
  }
  return S.done();
}
/** Soil that domes a little inside a pot rim. */
const soil = (g: THREE.Object3D, y: number, r: number) => put(g, lathe([[r, y - 0.012], [r * 0.7, y + 0.004], [0.0001, y + 0.012]], 18), mat("soil"), { shadow: false });
const polar = (a: number, r: number, y: number): P3 => [Math.sin(a) * r, y, Math.cos(a) * r];

/* ---------- monstera ---------- */
export function buildMonstera(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), cream = mat("cream", "satin"), dark = mat("leafDark", "satin"), mid = mat("leaf", "satin"), stem = mat("leaf");
  // pot: full belly, rolled lip, wall you can see
  put(g, lathe([[0.0001, 0.15], [0.11, 0.15], [0.142, 0.17], [0.172, 0.235], [0.186, 0.31], [0.182, 0.4], [0.196, 0.41], [0.199, 0.428], [0.186, 0.442], [0.17, 0.434], [0.164, 0.385]], 22), cream);
  soil(g, 0.404, 0.167);
  // stand: four turned legs outside the pot, tied by a cross under it
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * Math.PI / 2;
    leg(g, oak, polar(a, 0.212, 0.3), polar(a, 0.236, 0), 0.019, 0.014, 10); put(g, cyl(0.0001, 0.019, 0.012, 10), oak, { at: polar(a, 0.2115, 0.306) });
  }
  for (const r of [Math.PI / 4, -Math.PI / 4]) put(g, pad(0.44, 0.036, 0.026, 0.006, 0.006, { n: 1, edgeSeg: 1 }), oak, { at: [0, r > 0 ? 0.134 : 0.131, 0], rot: [0, r, 0] });
  // leaves: [azimuth, stem end radius, height, leaf length, dip below the horizon, side lean, mover, light?]
  const leaves: [number, number, number, number, number, number, number, number][] = [
    [0.72, 0.16, 0.62, 0.27, 0.62, 0.1, 0, 0], [2.3, 0.14, 0.68, 0.27, 0.5, -0.1, 1, 0], [-1.1, 0.15, 0.66, 0.28, 0.6, 0.1, 2, 0],
    [1.5, 0.12, 0.86, 0.3, 0.62, -0.1, 1, 0], [-0.32, 0.13, 0.87, 0.34, 0.8, 0.05, 0, 0], [-2.35, 0.12, 0.92, 0.29, 0.4, 0, 2, 0],
    [0.66, 0.08, 1.12, 0.33, 0.7, 0, 1, 1], [-1.45, 0.07, 1.13, 0.31, 0.55, 0.1, 2, 0], [2.7, 0.07, 1.21, 0.25, 0.3, 0.1, 0, 1],
  ];
  const groups = [0, 1, 2].map((i) => mover(g, `leaf${i}`, [0, 0.4, 0]));
  leaves.forEach(([a, r, y, len, dip, side, mv, light], i) => {
    const m = groups[mv]!, up = 0.4, end = polar(a, r, y - up), root = polar(a, 0.03 + rnd(i) * 0.03, 0.005), droop = 0.3 + rnd(i, 5) * 0.12;
    const out = V(polar(a, 1, 0)), dir = out.clone().multiplyScalar(Math.cos(dip)).add(new THREE.Vector3(0, -Math.sin(dip), 0)).applyAxisAngle(new THREE.Vector3(0, 1, 0), side), nrm = out.clone().multiplyScalar(Math.sin(dip) + 0.15).add(new THREE.Vector3(0, Math.cos(dip), 0));
    const kn = V(end).addScaledVector(dir, 0.02).addScaledVector(nrm, -0.006);
    put(m, stalk([root, polar(a, r * 0.36, (y - up) * 0.42), polar(a, r * 0.74, (y - up) * 0.86), end, [kn.x, kn.y, kn.z]], 0.0125, 0.0075, 6, 4), stem);
    setLeaf(m, monsteraLeaf(i, 1, droop), light ? mid : dark, V(end), dir, nrm, len); setLeaf(m, monsteraRib(droop), light ? mat("cream") : stem, V(end), dir, nrm, len);
  });
  finish(g);
  return piece("monstera", g, { footprint: [0.62, 0.62], height: 1.25, anchors: [] }, (_k, t) => groups.forEach((m, i) => { m.rotation.set(Math.sin(t * 0.7 + i * 2.1) * 0.014, 0, Math.sin(t * 0.53 + i * 1.3) * 0.016); }));
}

/* ---------- ficus ---------- */
export function buildFicus(): Piece {
  const g = new THREE.Group(), clay = mat("terracotta"), bark = mat("honey"), dark = mat("leafDark", "satin"), mid = mat("leaf", "satin");
  // terracotta pot with a thick rim band, on a saucer
  put(g, lathe([[0.0001, 0.004], [0.165, 0.004], [0.178, 0.012], [0.186, 0.034], [0.176, 0.036], [0.166, 0.022], [0.0001, 0.02]], 22), clay);
  put(g, lathe([[0.0001, 0.024], [0.128, 0.024], [0.138, 0.034], [0.171, 0.25], [0.184, 0.254], [0.19, 0.264], [0.196, 0.322], [0.19, 0.332], [0.172, 0.33], [0.164, 0.29]], 22), clay);
  soil(g, 0.31, 0.166);
  // trunk: two soft bends, then three branches
  const fork: P3 = [0.028, 0.94, 0.0];
  put(g, stalk([[-0.01, 0.3, 0], [0.012, 0.42, 0.012], [0.042, 0.62, 0.008], [0.016, 0.8, -0.008], fork], 0.026, 0.018, 12, 8), bark);
  const crowns: { c: P3; r: P3; n: number }[] = [
    { c: [-0.095, 1.02, 0.05], r: [0.15, 0.15, 0.15], n: 38 }, { c: [0.11, 1.17, 0.01], r: [0.14, 0.15, 0.14], n: 36 }, { c: [-0.012, 1.42, -0.02], r: [0.16, 0.17, 0.155], n: 44 },
  ];
  const base = 0.62, oval = [plainLeaf(0.3, { rows: 2, droop: 0.34, fold: 0.5, wide: 0.46, tip: 0.6 }), plainLeaf(0.28, { rows: 2, droop: 0.22, fold: 0.42, wide: 0.5, tip: 0.6 })];
  const groups = crowns.map(({ c, r, n }, q) => {
    const m = mover(g, `crown${q}`, [0, base, 0]), o = V(c).sub(new THREE.Vector3(0, base, 0)), f = V(fork).sub(new THREE.Vector3(0, base, 0));
    put(m, stalk([[f.x, f.y - 0.05 + q * 0.02, f.z], [lerp(f.x, o.x, 0.45), lerp(f.y, o.y, 0.35), lerp(f.z, o.z, 0.4)], [o.x, o.y, o.z], [o.x * 1.05, o.y + r[1] * 0.3, o.z]], 0.015, 0.006, 6, 6), bark);
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.2) / n) * 1.7, w = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + q * 1.3, d = new THREE.Vector3(Math.sin(a) * w, y, Math.cos(a) * w), out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      const j = rnd(i, q + 2), inner = i % 3 === 0, s = inner ? 0.4 : 0.6, at = new THREE.Vector3(o.x + d.x * r[0] * s, o.y + d.y * r[1] * s, o.z + d.z * r[2] * s);
      const dir = out.clone().multiplyScalar(0.75 + 0.2 * j).addScaledVector(d, 0.35).add(new THREE.Vector3(0, -0.42 - 0.35 * (1 - y) + 0.45 * Math.max(0, y) + 2.6 * Math.max(0, y - 0.72), 0)).applyAxisAngle(new THREE.Vector3(0, 1, 0), (j - 0.5) * 0.9);
      const up = d.clone().add(new THREE.Vector3(0, 0.75, 0)).addScaledVector(out, 0.2);
      setLeaf(m, oval[i % 2]!, inner || i % 5 === 1 ? dark : mid, at, dir, up, 0.118 + j * 0.034);
    }
    return m;
  });
  finish(g);
  return piece("ficus", g, { footprint: [0.56, 0.56], height: 1.6, anchors: [] }, (_k, t) => groups.forEach((m, i) => { m.rotation.set(Math.sin(t * 0.62 + i * 1.7) * 0.01, 0, Math.sin(t * 0.8 + i * 2.3) * 0.012); }));
}

/* ---------- snake plant ---------- */
/** One rosette of blades. at = soil point; returns nothing, adds to `m`. */
function swords(m: THREE.Object3D, at: P3, list: [number, number, number, number, number, number][], body: THREE.Material, edge: THREE.Material, rows = 7) {
  for (const [a, r, h, w, lean, twist] of list) for (const part of ["body", "edge"] as const)
    put(m, sword(h, w, part, 0.02, twist, lean, rows), part === "body" ? body : edge, { at: [at[0] + Math.sin(a) * r, at[1], at[2] + Math.cos(a) * r], rot: [0, a, 0] });
}
export function buildSnakePlant(): Piece {
  const g = new THREE.Group(), blue = mat("denim", "satin"), cream = mat("cream", "satin");
  // denim pot, dipped in cream, on three button feet
  for (let i = 0; i < 3; i++) put(g, cyl(0.024, 0.017, 0.032, 10), mat("oak", "satin"), { at: polar(i * 2.094 + 0.5, 0.09, 0.016) });
  put(g, lathe([[0.0001, 0.03], [0.105, 0.03], [0.125, 0.04], [0.136, 0.062], [0.1415, 0.1]], 28), cream);
  put(g, lathe([[0.1415, 0.1], [0.1475, 0.103], [0.158, 0.2], [0.163, 0.25], [0.16, 0.262], [0.15, 0.264], [0.144, 0.255], [0.14, 0.225]], 28), blue);
  soil(g, 0.236, 0.142);
  const groups = [0, 1, 2].map((i) => mover(g, `blades${i}`, [0, 0.235, 0]));
  // [azimuth, radius, height, half width, outward lean, twist]
  const all: [number, number, number, number, number, number][] = [
    [0.25, 0.012, 0.57, 0.042, 0.03, 0.3], [2.35, 0.04, 0.52, 0.041, 0.1, -0.4], [-1.9, 0.042, 0.48, 0.04, 0.13, 0.4], [1.1, 0.066, 0.42, 0.04, 0.2, -0.35], [-0.62, 0.066, 0.45, 0.041, 0.17, 0.35],
    [-2.8, 0.075, 0.37, 0.037, 0.2, 0.2], [1.9, 0.088, 0.31, 0.036, 0.26, 0.3], [0.2, 0.09, 0.27, 0.036, 0.3, -0.25], [-1.35, 0.092, 0.29, 0.035, 0.3, -0.2],
  ];
  all.forEach((b, i) => swords(groups[i % 3]!, [0, -0.018, 0], [b], mat("leafDark", "satin"), mat("butter", "satin"), i < 5 ? 8 : 6));
  finish(g);
  return piece("snake-plant", g, { footprint: [0.4, 0.4], height: 0.8, anchors: [] }, (_k, t) => groups.forEach((m, i) => { m.rotation.set(Math.sin(t * 0.8 + i * 2) * 0.008, 0, Math.sin(t * 0.6 + i * 1.6) * 0.01); }));
}

/* ---------- planter divider ---------- */
/** Bushy round-leaf plant (pilea): coin leaves on thin stems, a low dome. */
function pilea(m: THREE.Object3D, x: number, r: number, h: number, n: number, leafMat: THREE.Material, stemMat: THREE.Material, seed: number) {
  const coin = plainLeaf(0.47, { rows: 3, wide: 0.5, fold: 0.12, droop: 0.1, tip: 0.3, thick: 0.05 }), up = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const u = (i + 0.4) / n, a = i * 2.39996 + seed, q = Math.sqrt(u), l = 0.14 + rnd(i, seed + 1) * 0.035, out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), end = new THREE.Vector3(x + out.x * r * q, h * (1 - 0.55 * u) + rnd(i, seed) * 0.03, out.z * r * q * 0.82);
    put(m, stalk([[x + out.x * 0.015, -0.01, out.z * 0.015], [lerp(x, end.x, 0.55), end.y * 0.65, end.z * 0.5], [end.x, end.y, end.z]], 0.0065, 0.0045, 3, 3), stemMat);
    const dir = out.clone().addScaledVector(new THREE.Vector3(0, 1, 0), 0.35 - u * 0.75); up.set(out.x * (0.35 + u * 0.6), 1, out.z * (0.35 + u * 0.6));
    setLeaf(m, coin, leafMat, end.addScaledVector(dir.clone().normalize(), -l * 0.3), dir, up, l);
  }
}
/** Upright plant with big paddle leaves on arched stems (bird of paradise, calathea). */
function paddles(m: THREE.Object3D, x: number, list: [number, number, number, number, number][], leafMat: THREE.Material, stemMat: THREE.Material, veinMat: THREE.Material, w = 0.24) {
  const g = plainLeaf(w, { rows: 4, wide: 0.42, fold: 0.42, droop: 0.42, tip: 0.8, thick: 0.02 }), droop = 0.42, vein = stalk([0.01, 0.35, 0.7, 0.93].map((z): P3 => [0, 0.004 - droop * z * z, z]), 0.014, 0.005, 3, 3);
  for (const [a, r, h, len, tilt] of list) { // tilt: 0 = level, 1 = straight up
    const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a) * 0.62).normalize(), end = new THREE.Vector3(x + out.x * r, h, out.z * r), dir = out.clone().multiplyScalar(1 - tilt).add(new THREE.Vector3(0, tilt, 0)).normalize(), up = out.clone().multiplyScalar(-tilt * 0.8).add(new THREE.Vector3(0, 1 - tilt * 0.6, 0.55)); // the faces lean a little to the front
    put(m, stalk([[x + out.x * 0.02, -0.01, out.z * 0.02], [x + out.x * r * 0.35, h * 0.55, out.z * r * 0.35], [end.x, end.y, end.z]], 0.011, 0.007, 3, 4), stemMat);
    setLeaf(m, g, leafMat, end, dir, up, len); setLeaf(m, vein, veinMat, end, dir, up, len);
  }
}
/** Pothos: vines that crawl over the rim (front at zRim) and hang down with heart leaves. */
function trail(m: THREE.Object3D, x: number, yRim: number, zRim: number, vines: [number, number, number][], leafMat: THREE.Material, stemMat: THREE.Material, seed: number, deep = leafMat) {
  const heart = heartLeaf(), q = new THREE.Vector3(), tan = new THREE.Vector3();
  vines.forEach(([dx, down, sway], v) => {
    const pts: P3[] = [[x + dx * 0.4, -0.01, 0.02], [x + dx * 0.8, yRim + 0.05, zRim - 0.075], [x + dx, yRim + 0.028, zRim - 0.005], [x + dx + sway * 0.4, yRim - 0.07, zRim + 0.02], [x + dx + sway, yRim - down, zRim + 0.012]], c = new THREE.CatmullRomCurve3(pts.map(V), false, "centripetal"), n = Math.round(3 + down * 12);
    put(m, stalk(pts, 0.0065, 0.004, 9, 3), stemMat);
    for (let i = 0; i < n; i++) {
      const u = 0.24 + (0.76 * (i + 0.5)) / n, s = i % 2 ? 1 : -1; c.getPointAt(u, q); c.getTangentAt(u, tan); const hang = Math.max(0, -tan.y);
      const j = rnd(i + v * 5, seed), dir = new THREE.Vector3(s * (0.95 - 0.45 * hang) + (j - 0.5) * 0.3, -0.25 - 0.75 * hang, 0.32 - 0.12 * hang), up = new THREE.Vector3(s * 0.2, 1 - 0.75 * hang, 0.35 + hang * 0.8);
      setLeaf(m, heart, (i + v) % 3 === 1 ? deep : leafMat, q.clone().add(new THREE.Vector3(s * 0.008, 0.004, 0.008 + 0.012 * (i % 3))), dir, up, 0.125 + j * 0.03 - u * 0.034);
    }
  });
}
/** Fern: arched fronds, each one comb-edged blade. */
function fern(m: THREE.Object3D, x: number, n: number, len: number, leafMat: THREE.Material, seed: number) {
  const S = new Skin(), T = 9, y = (z: number) => 0.62 * z - 0.86 * z * z, half = (z: number) => 0.215 * Math.sin(Math.PI * Math.min(1, 0.16 + z * 0.84)) ** 0.8, th = 0.012;
  for (const s of [-1, 1]) for (let i = 0; i < T; i++) { // one leaflet: a small folded triangle that points forward
    const z0 = 0.06 + (i / T) * 0.9, z1 = 0.06 + ((i + 0.9) / T) * 0.9, zt = z0 + 0.1, h = half((z0 + z1) / 2), a: P3 = [0, y(z0), z0], b: P3 = [0, y(z1), z1], c: P3 = [s * h, y(zt) - h * 0.45, zt], f = (p: number, q: number, r: number) => (s > 0 ? S.tri(p, q, r) : S.tri(p, r, q));
    const mm: P3 = [s * h * 0.45, (y(z0) + y(z1)) / 2 + 0.008, (z0 + z1) / 2 + 0.03], A = S.v(a), B = S.v(b), M = S.v(mm), Cc = S.v(c); f(A, M, Cc); f(A, B, M); f(M, B, Cc);
    const lw = (p: P3): P3 => [p[0], p[1] - th, p[2]]; f(S.v(lw(a), 1), S.v(c, 1), S.v(lw(b), 1));
  }
  const g = S.done(), rach = stalk([0, 0.3, 0.6, 0.96].map((z): P3 => [0, y(z) - 0.002, z]), 0.014, 0.005, 4, 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed + (rnd(i, seed) - 0.5) * 0.5, inner = i % 2, el = inner ? 0.75 : 0.25, out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), dir = out.clone().add(new THREE.Vector3(0, el, 0)), up = new THREE.Vector3(-out.x * el, 1, -out.z * el), l = len * (inner ? 0.92 : 1) * (1 - 0.36 * Math.abs(Math.cos(a)));
    const at = new THREE.Vector3(x + out.x * 0.012, 0, out.z * 0.012); setLeaf(m, g, leafMat, at, dir, up, l); setLeaf(m, rach, leafMat, at, dir, up, l);
  }
}
export function buildPlanterDivider(length = 2.4): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), cream = mat("cream", "satin"), dark = mat("leafDark", "satin"), mid = mat("leaf", "satin"), sage = mat("sage", "satin"), butter = mat("butter", "satin");
  const D = 0.34, H = 0.5, L = length, y0 = 0.09;
  // short splayed legs under a thin cream plinth
  for (const x of L > 1.6 ? [-1, 0, 1] : [-1, 1]) for (const z of [-1, 1]) leg(g, oak, [x * (L / 2 - 0.18), y0 + 0.012, z * 0.105], [x * (L / 2 - 0.15), 0.004, z * 0.125], 0.022, 0.015, 9);
  put(g, pad(L - 0.02, D - 0.02, 0.03, 0.075, 0.012, { n: 4, edgeSeg: 2 }), cream, { at: [0, y0 + 0.015, 0] });
  // oak body with soft upright flutes all the way round
  put(g, fluted(L - 0.032, D - 0.032, 0.072, 0.066, 0.009, y0 + 0.024, H - 0.038), oak);
  // cream rim with a real opening, soil inside
  const rim = skin(L, D, [[0.006, 0], [0, 0.007], [0, 0.029], [0.003, 0.035], [0.009, 0.038], [0.023, 0.038], [0.029, 0.035], [0.032, 0.029], [0.032, 0.004]], { r: 0.085, n: 4 }); rim.rotateX(-Math.PI / 2); put(g, rim, cream, { at: [0, H - 0.038, 0] });
  // moss carpet instead of bare soil: low, uneven, dark, so that the plants stand in green
  const moss = new THREE.PlaneGeometry(L - 0.05, D - 0.05, Math.round(L * 9), 3); moss.rotateX(-Math.PI / 2); const mp = moss.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < mp.count; i++) { const z = mp.getZ(i), x = mp.getX(i), in_ = Math.abs(z) < D * 0.3 && Math.abs(x) < L / 2 - 0.06; mp.setXYZ(i, in_ ? x + (rnd(i, 4) - 0.5) * 0.05 : x, H - 0.02 + (in_ ? 0.012 + rnd(i, 6) * 0.03 : 0), z); }
  moss.computeVertexNormals(); put(g, moss, mat("leafDark"), { shadow: false });
  // plants in a mirrored rhythm around a tall middle: paddles, bush, swords, hanging vines, paddles
  const S0 = H - 0.012, groups = [0, 1, 2, 3].map((i) => mover(g, `plants${i}`, [0, S0, 0])), n = Math.max(3, Math.round((L - 0.1) / 0.26)), step = (L - 0.42) / (n - 1), kinds = ["paddle", "bush", "sword", "trail"] as const;
  for (let i = 0; i < n; i++) {
    const c = Math.abs(i - (n - 1) / 2), s = Math.sign(i - (n - 1) / 2) || 1, x = -L / 2 + 0.21 + i * step, m = groups[i % 4]!, kind = kinds[Math.floor(c) % 4]!, tall = c < 0.6;
    if (kind === "paddle") { const f = tall ? 1 : 0.84; paddles(m, x, ([[2.7, 0.03, 0.29, 0.34, 0.8], [1.25, 0.07, 0.24, 0.31, 0.64], [-1.3, 0.07, 0.27, 0.32, 0.66], [-0.65, 0.07, 0.13, 0.28, 0.5], [0.6, 0.08, 0.09, 0.26, 0.42]] as [number, number, number, number, number][]).map(([a, r, h, l, t]) => [a * s, r, h * f, l * f, t]), tall ? dark : mid, mid, tall ? mid : sage, 0.31); }
    else if (kind === "bush") { if (s < 0) pilea(m, x, 0.165, 0.25, 12, mid, mid, i); else fern(m, x, 11, 0.4, mid, i); }
    else if (kind === "sword") swords(m, [x, -0.01, 0], [[0.1, 0.015, 0.49, 0.041, 0.03, 0.3], [2.2, 0.05, 0.42, 0.04, 0.1, -0.3], [-1.7, 0.055, 0.43, 0.04, 0.12, 0.3], [0.8 * s, 0.075, 0.31, 0.038, 0.2, 0.2]], dark, butter, 6);
    else trail(m, x, H - S0, D / 2, [[-0.1, 0.2, -0.04], [-0.005, 0.33 - rnd(i) * 0.05, 0.02], [0.1, 0.15, 0.05]], mid, mid, i, dark);
  }
  finish(g);
  return piece("planter-divider", g, { footprint: [L, D], height: 1.05, anchors: [] }, (_k, t) => groups.forEach((m, i) => { m.rotation.x = Math.sin(t * 0.75 + i * 1.9) * 0.01; m.position.x = Math.sin(t * 0.55 + i * 2.4) * 0.0015; }));
}
/** Upright wall that runs around a rounded rectangle in shallow half-round flutes (three points each). */
function fluted(w: number, d: number, r: number, pitch: number, depth: number, y0: number, y1: number): THREE.BufferGeometry {
  const path = new THREE.CurvePath<THREE.Vector2>(), P = (x: number, z: number) => new THREE.Vector2(x, z), x = w / 2 - r, z = d / 2 - r;
  path.add(new THREE.LineCurve(P(-x, d / 2), P(x, d / 2))); path.add(new THREE.EllipseCurve(x, z, r, r, Math.PI / 2, 0, true)); path.add(new THREE.LineCurve(P(w / 2, z), P(w / 2, -z))); path.add(new THREE.EllipseCurve(x, -z, r, r, 0, -Math.PI / 2, true));
  path.add(new THREE.LineCurve(P(x, -d / 2), P(-x, -d / 2))); path.add(new THREE.EllipseCurve(-x, -z, r, r, -Math.PI / 2, -Math.PI, true)); path.add(new THREE.LineCurve(P(-w / 2, -z), P(-w / 2, z))); path.add(new THREE.EllipseCurve(-x, z, r, r, Math.PI, Math.PI / 2, true));
  const len = path.getLength(), N = Math.round(len / pitch), pos: number[] = [], nor: number[] = [], idx: number[] = [], prof: [number, number][] = [[0, -1], [0.22, 0.35], [0.5, 0.75], [0.78, 0.35]];
  for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { // each strip has its own normals: crisp groove, round crest
    const q = (k: number) => { const [u, h] = prof[k % 4]!, s = ((i + u + (k > 3 ? 1 : 0)) / N) % 1, p = path.getPointAt(s), t = path.getTangentAt(s), n = new THREE.Vector2(-t.y, t.x); return { p: p.clone().addScaledVector(n, h * depth), t, n, side: k === 0 ? -0.85 : k === 4 ? 0.85 : k === 1 ? -0.5 : k === 3 ? 0.5 : 0 }; }, a = q(j), b = q(j + 1), o = pos.length / 3;
    for (const [e, sd] of [[a, j === 0 ? -0.85 : a.side], [b, j === 3 ? 0.85 : b.side]] as const) { const nn = e.n.clone().addScaledVector(e.t, sd).normalize(); for (const y of [y0, y1]) { pos.push(e.p.x, y, e.p.y); nor.push(nn.x, 0, nn.y); } }
    idx.push(o, o + 2, o + 3, o, o + 3, o + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); return g;
}
/** Rounded rectangle as points (for outlines with a hole). */
function roundRect(w: number, h: number, r: number, n = 5): THREE.Vector2[] {
  const out: THREE.Vector2[] = [], c: P2[] = [[w / 2 - r, h / 2 - r], [-w / 2 + r, h / 2 - r], [-w / 2 + r, -h / 2 + r], [w / 2 - r, -h / 2 + r]];
  c.forEach(([x, y], i) => { for (let j = 0; j <= n; j++) { const a = (i + j / n) * Math.PI / 2; out.push(new THREE.Vector2(x + Math.cos(a) * r, y + Math.sin(a) * r)); } }); return out;
}
