/* Clinic, water and rest corner 飲水休息區: sage + butter + oak.
   Water dispenser, lobby bench, magazine table, wheelchair, wall poster, fruit stand, low book shelf, floor lamp.
   CC0 models used: book_set, cactus_small_A (KayKit Furniture Bits, Kay Lousberg). */
import * as THREE from "three";
import { C, mat, mergeStatic, piece, put, type Piece } from "../shared/kit";
import { fit, cyl, rbox, sph, torus } from "./fit";
import { cc0 } from "../shared/cc0";

const PI = Math.PI;
type V2 = [number, number];
type V3 = [number, number, number];

/* ------------------------------------------------------------------ shapes */
function build(pos: number[], nor: number[] | null, idx: number[], uv?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv ?? new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}

/** Turned shape with crisp edges where the profile bends by more than `crease`, smooth elsewhere. Bottom to top = outside. */
function turn(pts: V2[], seg = 20, crease = 0.8): THREE.BufferGeometry {
  seg = fit(Math.max(...pts.map((p) => p[0])), seg);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const dir = pts.slice(1).map((p, i): V2 => { const q = pts[i]!, x = p[0] - q[0], y = p[1] - q[1], l = Math.hypot(x, y) || 1; return [y / l, -x / l]; });
  const mix = (a: V2, b: V2 | undefined): V2 => {
    if (!b || a[0] * b[0] + a[1] * b[1] < Math.cos(crease)) return a;
    const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l];
  };
  dir.forEach((d, i) => {
    const base = pos.length / 3, ends: [V2, V2][] = [[pts[i]!, mix(d, dir[i - 1])], [pts[i + 1]!, mix(d, dir[i + 1])]];
    for (const [p, n] of ends) for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * PI * 2, s = Math.sin(a), c = Math.cos(a);
      pos.push(p[0] * s, p[1], p[0] * c); nor.push(n[0] * s, n[1], n[0] * c);
    }
    for (let j = 0; j < seg; j++) {
      const A = base + j, B = A + 1, D = A + seg + 1, E = D + 1;
      if (pts[i]![0] > 1e-5) idx.push(A, B, D);
      if (pts[i + 1]![0] > 1e-5) idx.push(B, E, D);
    }
  });
  return build(pos, nor, idx);
}

type Loop = { p: V2[]; n: V2[] };
/** Rounded rectangle, counter-clockwise. */
function rr(w: number, h: number, r: number, seg = 4, cx = 0, cy = 0): Loop {
  seg = fit(r, seg, PI / 2);
  const p: V2[] = [], n: V2[] = [];
  ([[1, -1, -PI / 2], [1, 1, 0], [-1, 1, PI / 2], [-1, -1, PI]] as V3[]).forEach(([sx, sy, a0]) => {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (PI / 2), c = Math.cos(a), s = Math.sin(a);
      p.push([cx + sx * (w / 2 - r) + r * c, cy + sy * (h / 2 - r) + r * s]); n.push([c, s]);
    }
  });
  return { p, n };
}
/** Any closed outline (counter-clockwise), normals averaged at the corners. */
function loop(p: V2[]): Loop {
  const n = p.map((_, i): V2 => {
    const a = p[(i + p.length - 1) % p.length]!, b = p[(i + 1) % p.length]!, x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1;
    return [y / l, -x / l];
  });
  return { p, n };
}
interface SlabOpts { /** holes start at this depth: niches with a closed back */ pocket?: number; /** roll of the holes' front edge */ hole?: number; front?: number; back?: number; seg?: number; holes?: Loop[]; capBack?: boolean; capFront?: boolean }
/** Outline pulled along +Z from 0 to `depth`, with rolled edges and true normals (flat faces stay flat). */
function slab(o: Loop, depth: number, { front = 0.012, back = 0, seg = 1, holes = [], hole = front, pocket, capBack = true, capFront = true }: SlabOpts = {}): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const flip = (l: Loop): Loop => ({ p: [...l.p].reverse(), n: [...l.n].reverse().map(([x, y]): V2 => [-x, -y]) });
  const loops = [o, ...holes.map(flip)];
  const ringsOf = (front: number, inner: boolean) => {
    const rings: { off: number; z: number; a: number }[] = [], niche = inner && pocket !== undefined;
    if (back > 0 && !niche) for (let i = seg; i >= 1; i--) { const a = (i / seg) * PI / 2; rings.push({ off: (1 - Math.cos(a)) * back, z: back - Math.sin(a) * back, a: -a }); }
    rings.push({ off: 0, z: niche ? pocket : back, a: 0 }, { off: 0, z: depth - front, a: 0 });
    if (front > 0) for (let i = 1; i <= seg; i++) { const a = (i / seg) * PI / 2; rings.push({ off: (1 - Math.cos(a)) * front, z: depth - front + Math.sin(a) * front, a }); }
    return rings;
  };
  loops.forEach((l, li) => {
    const m = l.p.length, base = pos.length / 3, rings = ringsOf(li ? hole : front, li > 0);
    for (const r of rings) l.p.forEach((p, i) => {
      const n = l.n[i]!; pos.push(p[0] - n[0] * r.off, p[1] - n[1] * r.off, r.z); nor.push(n[0] * Math.cos(r.a), n[1] * Math.cos(r.a), Math.sin(r.a));
    });
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < m; i++) {
      const A = base + k * m + i, B = base + k * m + ((i + 1) % m), D = A + m, E = B + m; idx.push(A, B, D, B, E, D);
    }
  });
  const cap = (outer: number, inner: number, z: number, up: number) => {
    const at = (up < 0 && pocket !== undefined ? [o] : loops).map((l, li) => l.p.map((p, i) => new THREE.Vector2(p[0] - l.n[i]![0] * (li ? inner : outer), p[1] - l.n[i]![1] * (li ? inner : outer))));
    const base = pos.length / 3; at.flat().forEach((v) => { pos.push(v.x, v.y, z); nor.push(0, 0, up); });
    for (const f of THREE.ShapeUtils.triangulateShape(at[0]!, at.slice(1))) idx.push(base + f[0]!, base + f[up > 0 ? 1 : 2]!, base + f[up > 0 ? 2 : 1]!);
  };
  if (capFront) cap(front, hole, depth, 1);
  if (capBack) cap(back, back, 0, -1);
  return build(pos, nor, idx);
}
/** rotation that lays a slab down: its thickness then points up */
const FLAT: V3 = [-PI / 2, 0, 0];

/** Seat cushion: flat below, plump sides, crowned top. Origin at the middle of its underside. */
function cushion(w: number, h: number, d: number, r = 0.07, bulge = 0.005, under = false): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], ring: V2[] = [];
  const cs = 4;
  ([[1, 1, 0], [-1, 1, PI / 2], [-1, -1, PI], [1, -1, PI * 1.5]] as V3[]).forEach(([sx, sz, a0]) => {
    ring.push(sx * sz > 0 ? [sx * (w / 2), 0] : [0, sz * (d / 2)]);
    for (let i = 0; i <= cs; i++) { const a = a0 + (i / cs) * PI / 2; ring.push([sx * (w / 2 - bulge - r) + r * Math.cos(a), sz * (d / 2 - bulge - r) + r * Math.sin(a)]); }
  });
  const m = ring.length, e = Math.min(h * 0.5, 0.075), q = Math.min(w, d) * 0.27;
  const prof: V2[] = [[e * 0.5, 0], [0, h * 0.3], [e * 0.16, h * 0.64], [e * 0.85, h * 0.87], [q, h * 0.975]];
  for (const [inset, y] of prof) for (const [x, z] of ring) pos.push(x * (1 - inset / (w / 2)), y, z * (1 - inset / (d / 2)));
  for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < m; i++) {
    const A = k * m + i, B = k * m + ((i + 1) % m), D = A + m, E = B + m; idx.push(A, D, B, B, D, E);
  }
  const top = pos.length / 3, b = top - m; pos.push(0, h, 0);
  for (let i = 0; i < m; i++) idx.push(b + i, top, b + ((i + 1) % m));
  if (under) { const k = pos.length / 3; for (let i = 0; i < m; i++) pos.push(pos[i * 3]!, 0, pos[i * 3 + 2]!); pos.push(0, 0, 0); for (let i = 0; i < m; i++) idx.push(k + i, k + ((i + 1) % m), k + m); }
  return build(pos, null, idx);
}
/** Loose pillow standing in the XY plane, with pinched corners. */
function pillow(w: number, h: number, t: number, n = 6): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], key = new Map<string, number>();
  const at = (i: number, j: number, s: number): number => {
    const edge = i === 0 || j === 0 || i === n || j === n, k = `${i},${j},${edge ? 0 : s}`; let v = key.get(k);
    if (v === undefined) {
      const x = Math.sin((i / n - 0.5) * PI), y = Math.sin((j / n - 0.5) * PI); v = pos.length / 3; key.set(k, v);
      pos.push((x * w) / 2 * (0.945 + 0.055 * y * y), (y * h) / 2 * (0.945 + 0.055 * x * x), edge ? 0 : (s * t) / 2 * Math.pow((1 - x * x) * (1 - y * y), 0.36));
    }
    return v;
  };
  for (const s of [1, -1]) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = at(i, j, s), b = at(i + 1, j, s), c = at(i + 1, j + 1, s), d = at(i, j + 1, s);
    if (s > 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
  }
  return build(pos, null, idx);
}

/** Corners of a path rounded off: that is how a bent tube looks. */
function bend(pts: V3[], f = 0.06, n = 3): THREE.Vector3[] {
  const v = pts.map((p) => new THREE.Vector3(...p)), out = [v[0]!];
  for (let i = 1; i < v.length - 1; i++) {
    const p = v[i]!, a = v[i - 1]!.clone().sub(p), b = v[i + 1]!.clone().sub(p);
    const A = p.clone().addScaledVector(a.clone().normalize(), Math.min(f, a.length() * 0.48)), B = p.clone().addScaledVector(b.clone().normalize(), Math.min(f, b.length() * 0.48));
    for (let k = 0; k <= n; k++) { const t = k / n; out.push(A.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(B, t * t)); }
  }
  out.push(v[v.length - 1]!); return out;
}
/** Round bar along a path; `r` may change from start to end (tapered legs). Ends are softly rounded. */
function bar(path: THREE.Vector3[] | V3[], r: number | [number, number], rs = 8, caps = true): THREE.BufferGeometry {
  rs = fit(typeof r === "number" ? r : Math.max(...r), rs);
  const p = path.map((q) => (q instanceof THREE.Vector3 ? q : new THREE.Vector3(...q))), pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const len = p.map((q, i) => (i ? q.distanceTo(p[i - 1]!) : 0)); const L = len.reduce((a, b) => a + b, 0); let run = 0;
  const tan = p.map((_, i) => p[Math.min(i + 1, p.length - 1)]!.clone().sub(p[Math.max(i - 1, 0)]!).normalize());
  let N = new THREE.Vector3(Math.abs(tan[0]!.y) < 0.9 ? 0 : 1, Math.abs(tan[0]!.y) < 0.9 ? 1 : 0, 0); let rings = 0;
  const ring = (c: THREE.Vector3, T: THREE.Vector3, rad: number, lean: number) => {
    N = N.clone().addScaledVector(T, -N.dot(T)).normalize(); const B = T.clone().cross(N);
    for (let j = 0; j < rs; j++) {
      const a = (j / rs) * PI * 2, d = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)), n = d.clone().multiplyScalar(Math.cos(lean)).addScaledVector(T, Math.sin(lean));
      pos.push(c.x + d.x * rad, c.y + d.y * rad, c.z + d.z * rad); nor.push(n.x, n.y, n.z);
    }
    if (rings++) for (let j = 0; j < rs; j++) { const b = (rings - 2) * rs, A = b + j, Bi = b + ((j + 1) % rs), D = A + rs, E = Bi + rs; idx.push(A, Bi, D, Bi, E, D); }
  };
  const tip = (c: THREE.Vector3, T: THREE.Vector3, end: boolean) => {
    const k = pos.length / 3, b = end ? k - rs : 0; pos.push(c.x, c.y, c.z); nor.push(T.x * (end ? 1 : -1), T.y * (end ? 1 : -1), T.z * (end ? 1 : -1));
    for (let j = 0; j < rs; j++) end ? idx.push(b + j, b + ((j + 1) % rs), k) : idx.push(b + ((j + 1) % rs), b + j, k);
  };
  p.forEach((c, i) => {
    run += len[i]!; const T = tan[i]!, rad = typeof r === "number" ? r : r[0] + (r[1] - r[0]) * (run / L), e = rad * 0.35;
    if (i === 0 && caps) ring(c, T, rad * 0.7, -PI / 3);
    ring(i === 0 && caps ? c.clone().addScaledVector(T, e) : i === p.length - 1 && caps ? c.clone().addScaledVector(T, -e) : c, T, rad, 0);
    if (i === p.length - 1 && caps) { ring(c, T, rad * 0.7, PI / 3); }
  });
  if (caps) { tip(p[p.length - 1]!, tan[p.length - 1]!, true); tip(p[0]!, tan[0]!, false); }
  return build(pos, nor, idx);
}
/** A little two-sided leaf, base at the origin, tip along +Z, folded along its rib. */
function leaf(l: number, w: number): THREE.BufferGeometry {
  const o: V3[] = [[0, 0, 0], [w * 0.42, 0.18 * w, l * 0.28], [w * 0.5, 0.2 * w, l * 0.55], [0, -0.12 * w, l], [-w * 0.5, 0.2 * w, l * 0.55], [-w * 0.42, 0.18 * w, l * 0.28], [0, 0, l * 0.45]];
  const pos: number[] = [], idx: number[] = [];
  for (const y of [0.0015, -0.0015]) for (const p of o) pos.push(p[0], p[1] + y, p[2]);
  for (let i = 0; i < 6; i++) { const a = i, b = (i + 1) % 6; idx.push(a, b, 6, 7 + b, 7 + a, 13); }
  // outline runs clockwise seen from above, so turn the faces
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]!; idx[i + 1] = idx[i + 2]!; idx[i + 2] = t; }
  return build(pos, null, idx);
}

/** Printed card or poster: a canvas on its own plane. Goes into an "mv-" group so that it isn't merged. */
function print(w: number, h: number, px: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void): THREE.Mesh {
  const cv = document.createElement("canvas"); cv.width = px; cv.height = Math.round((px * h) / w);
  const c = cv.getContext("2d")!; draw(c, cv.width, cv.height);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false })); m.receiveShadow = false; return m;
}
const FONT = "'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
const mv = (parent: THREE.Object3D, name: string, at: V3 = [0, 0, 0]): THREE.Group => { const g = new THREE.Group(); g.name = `mv-${name}`; g.position.set(...at); parent.add(g); return g; };
/** outline of a water drop, tip up, counter-clockwise, centred on its round part (radius r) */
const drop = (r: number, n = 14): Loop => {
  const p: V2[] = []; const a0 = 0.62;
  for (let i = 0; i <= n; i++) { const a = PI / 2 - a0 - ((PI * 2 - 2 * a0) * i) / n; p.push([Math.cos(a) * r, Math.sin(a) * r]); }
  p.push([-r * 0.26, r * 1.35], [0, r * 1.78], [r * 0.26, r * 1.35]); return loop(p.reverse());
};

/* ------------------------------------------------------- 1. water dispenser */
export function buildWaterDispenser(): Piece {
  const g = new THREE.Group(), X = -0.028, white = mat("porcelain", "satin"), sage = mat("sage", "satin");
  const outline = rr(0.41, 0.925, 0.085, 5, X, 0.5175);
  put(g, slab(outline, 0.41, { front: 0.036, back: 0.036, hole: 0.014, seg: 3, pocket: 0.295, holes: [rr(0.286, 0.3, 0.055, 4, X, 0.668)] }), white, { at: [0, 0, -0.245] });
  put(g, rbox(0.33, 0.08, 0.32, 0.02, 1), sage, { at: [X, 0.04, -0.04] });
  // alcove lining, lower door with a drop
  put(g, slab(rr(0.3, 0.314, 0.05, 1, X, 0.668), 0.006, { front: 0, capBack: false }), sage, { at: [0, 0, 0.046] });
  put(g, slab(rr(0.29, 0.33, 0.05, 4, X, 0.292), 0.016, { front: 0.01, capBack: false }), sage, { at: [0, 0, 0.163] });
  put(g, slab(drop(0.052), 0.014, { front: 0.008, capBack: false }), white, { at: [X, 0.272, 0.176] });
  // drip tray with its grille
  put(g, slab(rr(0.262, 0.19, 0.05, 4), 0.034, { front: 0.01, back: 0.01 }), sage, { rot: FLAT, at: [X, 0.51, 0.153] });
  for (let i = 0; i < 5; i++) put(g, new THREE.BoxGeometry(0.19, 0.008, 0.011), white, { at: [X, 0.545, 0.1 + i * 0.027] });
  // taps
  const TZ = 0.198;
  const lever = (parent: THREE.Object3D, name: "rose" | "sky") => { put(parent, rbox(0.044, 0.018, 0.074, 0.008, 1), mat(name, "satin"), { at: [0, 0.012, 0.012], rot: [0.2, 0, 0] }); };
  const tap = (x: number, name: "rose" | "sky") => {
    put(g, cyl(0.016, 0.02, 0.15, 10), white, { at: [x, 0.735, 0.125], rot: [PI / 2, 0, 0] });
    put(g, turn([[0, 0.672], [0.013, 0.672], [0.013, 0.7], [0.027, 0.71], [0.027, 0.76], [0.018, 0.772], [0, 0.772]], 12), mat(name, "satin"), { at: [x, 0, TZ] });
  };
  tap(X - 0.07, "rose"); tap(X + 0.07, "sky");
  const hot = new THREE.Group(); hot.position.set(X - 0.07, 0.77, TZ); lever(hot, "rose"); g.add(hot);
  const press = mv(g, "lever", [X + 0.07, 0.77, TZ]); lever(press, "sky");
  // paper cups in a sleeve on the side
  const CX = 0.213, CZ = -0.02;
  put(g, turn([[0, 0.6], [0.03, 0.6], [0.036, 0.61], [0.039, 0.76], [0.033, 0.76], [0.033, 0.74]], 14), sage, { at: [CX, 0, CZ] });
  put(g, rbox(0.03, 0.07, 0.05, 0.01, 1), sage, { at: [CX - 0.03, 0.68, CZ] });
  put(g, turn([[0.03, 0.74], [0.031, 0.77], [0.0355, 0.776], [0.031, 0.782], [0.0355, 0.794], [0.031, 0.8], [0.0355, 0.812], [0.032, 0.818], [0.037, 0.84], [0.033, 0.844], [0.026, 0.79], [0, 0.79]], 12, 0.5), white, { at: [CX, 0, CZ] });
  // collar, then the bottle standing on its head
  const BZ = -0.04;
  put(g, turn([[0.142, 0.976], [0.142, 0.994], [0.13, 1.008], [0.085, 1.012], [0.075, 1.0]], 24), sage, { at: [X, 0, BZ] });
  const bottle = mv(g, "bottle", [X, 0, BZ]);
  const wet = mat("water", "gloss").clone(); wet.transparent = true; wet.opacity = 0.7; wet.depthWrite = false;
  const water = put(bottle, turn([[0, 1.0], [0.05, 1.0], [0.052, 1.04], [0.085, 1.075], [0.135, 1.1], [0.15, 1.135], [0.15, 1.352], [0, 1.352]], 24), wet);
  water.renderOrder = 1;
  const glass = put(bottle, turn([[0.06, 1.0], [0.062, 1.035], [0.095, 1.065], [0.145, 1.09], [0.162, 1.13], [0.163, 1.178], [0.153, 1.194], [0.163, 1.21], [0.163, 1.288], [0.153, 1.304], [0.163, 1.32], [0.163, 1.44], [0.152, 1.476], [0.12, 1.497], [0.092, 1.495], [0.07, 1.482], [0, 1.482]], 22), mat("sky", "glass"), { shadow: false });
  glass.renderOrder = 2;
  const bubbles = mv(g, "bubbles", [X, 0, BZ]); bubbles.visible = false;
  const pearl = mat("porcelain", "gloss").clone(); pearl.transparent = true; pearl.opacity = 0.8; pearl.depthWrite = false;
  const bs = [0, 1, 2, 3, 4, 5].map((i) => put(bubbles, sph(0.014 + (i % 3) * 0.006, 8, 5), pearl, { shadow: false }));
  bs.forEach((b) => { b.renderOrder = 1.5; });
  // cup, its water, and the thread of water
  const cup = mv(g, "cup", [X + 0.07, 0.549, TZ]); cup.visible = false;
  put(cup, turn([[0, 0], [0.03, 0], [0.04, 0.086], [0.043, 0.09], [0.038, 0.091], [0.029, 0.008], [0, 0.008]], 14), white);
  put(cup, turn([[0.0338, 0.026], [0.0382, 0.062]], 14), mat("sky", "satin"));
  const fill = put(cup, cyl(0.036, 0.03, 0.06, 12), mat("water", "gloss"), { shadow: false }); fill.name = "mv-fill";
  const stream = mv(g, "stream", [X + 0.07, 0.672, TZ]); stream.visible = false;
  const run = mat("water", "gloss").clone(); run.transparent = true; run.opacity = 0; run.depthWrite = false;
  const jet = put(stream, new THREE.CylinderGeometry(0.0085, 0.007, 0.1, 8, 1, true).translate(0, -0.05, 0), run, { shadow: false });
  mergeStatic(press);
  return piece("water-dispenser", mergeStatic(g), {
    label: "診所飲水機", footprint: [0.5, 0.5], height: 1.5,
    anchors: [{ name: "use", at: [0.03, 0, 0.52], facing: PI, pose: "stand", approach: [0.03, 0.78] }],
  }, (k, t) => {
    const on = THREE.MathUtils.clamp((k - 0.05) / 0.25, 0, 1);
    press.rotation.x = on * 0.3;
    cup.visible = k > 0.05; cup.scale.setScalar(0.6 + 0.4 * on);
    const level = 0.08 + 0.92 * THREE.MathUtils.clamp((k - 0.3) / 0.7, 0, 1); fill.scale.set(0.86 + 0.14 * level, level, 0.86 + 0.14 * level); fill.position.y = 0.009 + 0.03 * level;
    stream.visible = k > 0.05; run.opacity = k * 0.85;
    jet.scale.set(1 + Math.sin(t * 23) * 0.12, 1.12 - 0.42 * level, 1 + Math.cos(t * 19) * 0.12);
    bubbles.visible = k > 0.15;
    bs.forEach((b, i) => {
      const u = (t * (0.32 + i * 0.03) + i * 0.171) % 1, a = i * 2.4;
      b.position.set(Math.cos(a) * 0.075 * Math.min(1, 0.3 + u) + Math.sin(t * 5 + i) * 0.012, 1.05 + u * 0.285, Math.sin(a) * 0.075 * Math.min(1, 0.3 + u) + Math.cos(t * 4.3 + i * 2) * 0.012);
      b.scale.setScalar((0.55 + 0.45 * u) * Math.min(1, k * 1.4));
    });
  });
}

/* ------------------------------------------------------------ 2. rest bench */
export function buildRestBench(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), sage = mat("sage", "fabric");
  const lean = 0.17, backZ = (y: number) => -0.283 - (y - 0.615) * Math.tan(lean);
  put(g, slab(rr(2.0, 0.6, 0.03, 3), 0.055, { front: 0.016, back: 0.016 }), oak, { rot: FLAT, at: [0, 0.205, 0.015] });
  for (const s of [-1, 1]) {
    const x = s * 1.0;
    put(g, bar(bend([[x, 0, 0.335], [x, 0.3, 0.29], [x, 0.575, 0.285]], 0.12, 2), [0.025, 0.036], 9), oak);
    put(g, bar(bend([[x, 0, -0.325], [x, 0.3, -0.262], [x, 0.8, backZ(0.8) - 0.022]], 0.16, 3), [0.025, 0.031], 9), oak);
    // arm: a soft paddle, a little wider in front
    const arm: V2[] = [[0.036, -0.32], [0.041, -0.1], [0.05, 0.2], [0.049, 0.29], [0.036, 0.337], [0, 0.354], [-0.036, 0.337], [-0.049, 0.29], [-0.05, 0.2], [-0.041, -0.1], [-0.036, -0.32], [0, -0.336]];
    put(g, slab(loop(arm.map(([a, b]): V2 => [a, b])), 0.048, { front: 0.018, back: 0.014, seg: 2 }), oak, { rot: [-PI / 2, 0, PI], at: [x, 0.566, 0] });
  }
  for (const z of [0.24, -0.2]) put(g, bar([[0, 0, z * 1.12], [0, 0.22, z]], [0.024, 0.034], 9), oak);
  // back rails, seen from behind
  for (const y of [0.49, 0.735]) put(g, slab(rr(2.0, 0.075, 0.03, 2), 0.028, { front: 0.01, back: 0.01 }), oak, { rot: [-lean, 0, 0], at: [0, y, backZ(y) - 0.03] });
  const seat = cushion(0.628, 0.148, 0.55, 0.075), back = cushion(0.628, 0.14, 0.475, 0.085, 0.005, true);
  for (const x of [-0.636, 0, 0.636]) {
    put(g, seat, sage, { at: [x, 0.255, 0.078] });
    put(g, back, sage, { at: [x, 0.603, backZ(0.603)], rot: [PI / 2 - lean, 0, 0] });
  }
  put(g, pillow(0.33, 0.33, 0.15), mat("butter", "fabric"), { at: [-0.835, 0.565, -0.03], rot: [-0.22, 0.95, 0.06] });
  put(g, pillow(0.3, 0.3, 0.14), mat("blush", "fabric"), { at: [0.845, 0.55, -0.02], rot: [-0.22, -1.0, -0.1] });
  return piece("rest-bench", mergeStatic(g), {
    label: "休息長椅", footprint: [2.1, 0.72], height: 0.85,
    anchors: [-0.57, 0, 0.57].map((x, i) => ({ name: `seat-${i + 1}`, at: [x, 0.4, 0.04] as V3, facing: 0, pose: "sit" as const, approach: [x, 0.74] as V2 })),
  });
}

/* -------------------------------------------------------- 3. magazine table */
/** Height of an open magazine's page over the table, x measured from the spine. */
const pageY = (x: number, half: number) => { const u = Math.abs(x) / half; return 0.006 + 0.022 * Math.sin(Math.min(1, u * 1.15) * PI) ** 0.8 * (1 - u * 0.55); };
function openMagazine(g: THREE.Object3D, at: V3, ry: number, half = 0.105, d = 0.15) {
  const m = new THREE.Group(); m.position.set(...at); m.rotation.y = ry; g.add(m);
  const n = 12, top: V2[] = [], patch = (x0: number, x1: number, z0: number, z1: number, up: number) => {
    const pos: number[] = [], idx: number[] = [], q = 4;
    for (let i = 0; i <= q; i++) { const x = x0 + ((x1 - x0) * i) / q, y = pageY(x, half) + up; pos.push(x, y, z0, x, y, z1); }
    for (let i = 0; i < q; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    return build(pos, null, idx);
  };
  for (let i = 0; i <= n; i++) { const x = half - (2 * half * i) / n; top.push([x, pageY(x, half)]); }
  put(m, slab(loop([[-half, 0], [half, 0], ...top]), d, { front: 0 }), mat("cream", "satin"), { at: [0, 0, -d / 2] });
  put(m, patch(0.016, half - 0.014, -d / 2 + 0.014, 0.022, 0.0025), mat("sky", "satin"), { shadow: false });
  put(m, patch(-half + 0.014, -0.016, -0.006, d / 2 - 0.014, 0.0025), mat("sage", "satin"), { shadow: false });
  for (const z of [-0.05, -0.032]) put(m, patch(-half + 0.014, -0.02, z, z + 0.008, 0.0025), mat("sky", "satin"), { shadow: false });
}
function magazine(g: THREE.Object3D, at: V3, ry: number, cover: THREE.Material, band: THREE.Material) {
  const m = new THREE.Group(); m.position.set(...at); m.rotation.y = ry; g.add(m);
  put(m, rbox(0.15, 0.014, 0.196, 0.006, 1), mat("cream", "satin"), { at: [0.001, 0.009, 0] });
  put(m, slab(rr(0.156, 0.204, 0.012, 1), 0.006, { front: 0.003, capBack: false }), cover, { rot: FLAT, at: [0, 0.014, 0] });
  put(m, slab(rr(0.11, 0.05, 0.012, 2), 0.004, { front: 0.002, capBack: false }), band, { rot: FLAT, at: [0, 0.0185, -0.055], shadow: false });
}
export function buildMagazineTable(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), top = 0.405;
  put(g, turn([[0, top - 0.04], [0.27, top - 0.04], [0.29, top - 0.032], [0.3, top - 0.016], [0.293, top - 0.004], [0.28, top], [0, top]], 28), oak);
  put(g, turn([[0, 0.13], [0.2, 0.13], [0.212, 0.142], [0.206, 0.156], [0, 0.156]], 24), oak);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + PI / 6, p = (r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r]; put(g, bar([p(0.262, 0), p(0.175, top - 0.03)], [0.017, 0.027], 9), oak); }
  openMagazine(g, [0.045, top, 0.09], 0.28, 0.12, 0.17);
  magazine(g, [-0.02, 0.156, 0.02], 0.5, mat("butter", "satin"), mat("cream", "satin"));
  magazine(g, [0.005, 0.176, 0.03], 0.1, mat("sage", "satin"), mat("cream", "satin"));
  const plant = cc0("cactus_small_A", 0.125); plant.position.set(-0.13, top, -0.1); plant.rotation.y = 0.6; g.add(plant);
  return piece("magazine-table", mergeStatic(g), { footprint: [0.6, 0.6], height: 0.52, anchors: [] });
}

/* ------------------------------------------------------------ 4. wheelchair */
export function buildWheelchair(): Piece {
  const g = new THREE.Group(), frame = mat("sky", "satin"), rubber = mat("charcoal", "matte"), steel = mat("steel", "metal"), denim = mat("denim", "fabric");
  const R = 0.3, WZ = -0.13, FX = 0.222, T = 0.0165, B = -0.33;
  const wheels = ([["l", -1], ["r", 1]] as const).map(([n, s]) => {
    const w = mv(g, `wheel-${n}`, [s * 0.296, R, WZ]), side: V3 = [0, PI / 2, 0];
    put(w, torus(R - 0.026, 0.026, 6, 26), rubber, { rot: side });
    put(w, turn([[R - 0.05, -0.016], [R - 0.064, -0.006], [R - 0.064, 0.006], [R - 0.05, 0.016]].reverse() as V2[], 26, 1.2), steel, { rot: [0, 0, PI / 2] });
    put(w, torus(R - 0.068, 0.0105, 4, 26), frame, { rot: side, at: [s * 0.042, 0, 0] });
    put(w, turn([[0, -0.03], [0.03, -0.03], [0.038, -0.018], [0.038, 0.018], [0.026, 0.034], [0, 0.036]], 12), frame, { rot: [0, 0, -s * PI / 2] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2, c = Math.cos(a), q = Math.sin(a);
      put(w, bar([[s * 0.012, c * 0.03, q * 0.03], [0, c * (R - 0.058), q * (R - 0.058)]], 0.0075, 4, false), steel);
      if (i % 2) put(w, bar([[0, c * (R - 0.058), q * (R - 0.058)], [s * 0.042, c * (R - 0.068), q * (R - 0.068)]], 0.0065, 4, false), steel);
    }
    return mergeStatic(w);
  });
  put(g, cyl(0.013, 0.013, 0.56, 8), steel, { at: [0, R, WZ], rot: [0, 0, PI / 2] });
  for (const s of [-1, 1]) {
    const x = s * FX;
    // back post with the push handle, all one bent tube
    put(g, bar(bend([[x, 0.155, B + 0.02], [x, 0.44, B], [x, 0.93, B - 0.035], [x, 0.955, -0.44]], 0.07, 3), T, 7, false), frame);
    put(g, bar([[x, 0.947, -0.415], [x, 0.962, -0.522]], 0.0265, 9), rubber);
    // seat rail that turns down into the footrest hanger
    put(g, bar(bend([[x, 0.392, B], [x, 0.392, 0.245], [x, 0.3, 0.335], [s * 0.185, 0.094, 0.42]], 0.08, 2), T, 7), frame);
    // lower rail and front post
    put(g, bar(bend([[x, 0.17, B + 0.02], [x, 0.17, 0.215], [x, 0.392, 0.215]], 0.07, 3), T, 7, false), frame);
    // arm: bent tube, soft pad, side guard
    put(g, bar(bend([[x, 0.625, B - 0.01], [x, 0.632, 0.1], [x, 0.392, 0.125]], 0.075, 3), T, 7, false), frame);
    put(g, rbox(0.062, 0.036, 0.3, 0.0175, 1), rubber, { at: [x, 0.66, -0.09] });
    put(g, slab(rr(0.37, 0.165, 0.045, 3), 0.012, { front: 0.005 }), denim, { rot: [0, PI / 2, 0], at: [x - 0.006, 0.5, -0.115] });
    // castor: stem, fork, small wheel
    const cx = x, cz = 0.215;
    put(g, turn([[0, 0.142], [0.024, 0.142], [0.024, 0.176], [0, 0.18]], 10), steel, { at: [cx, 0, cz] });
    for (const q of [-1, 1]) put(g, bar([[cx + q * 0.018, 0.152, cz], [cx + q * 0.03, 0.125, cz - 0.012], [cx + q * 0.03, 0.062, cz - 0.03]], 0.0095, 5), steel);
    put(g, turn([[0, -0.018], [0.05, -0.018], [0.066, -0.008], [0.066, 0.008], [0.05, 0.018], [0, 0.018]], 16), rubber, { at: [cx, 0.066, cz - 0.03], rot: [0, 0, PI / 2] });
    // folding footplate
    put(g, slab(rr(0.165, 0.135, 0.035, 3), 0.02, { front: 0.007 }), rubber, { rot: [-PI / 2 + 0.13, 0, 0], at: [s * 0.105, 0.082, 0.452] });
  }
  // folding cross under the seat
  put(g, bar([[-FX, 0.17, -0.06], [FX, 0.38, -0.06]], 0.013, 5, false), frame);
  put(g, bar([[FX, 0.17, -0.03], [-FX, 0.38, -0.03]], 0.013, 5, false), frame);
  // sling seat and its cushion
  put(g, slab(rr(0.45, 0.53, 0.03, 2), 0.02, { front: 0.007, back: 0.007 }), denim, { rot: FLAT, at: [0, 0.374, -0.06] });
  put(g, cushion(0.395, 0.06, 0.5, 0.06), mat("butter", "fabric"), { at: [0, 0.386, -0.05] });
  // sling back: hangs between the posts, so it is hollow; wrapped around the tubes
  const outer: V2[] = [], inner: V2[] = [], n = 6;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1, x = u * 0.226, sag = 0.045 * (1 - u * u), edge = Math.abs(u) === 1 ? 0.014 : 0.018 + 0.006 * (1 - u * u);
    inner.push([x, sag - edge]); outer.push([x, sag + edge]);
  }
  const sling = loop([[-0.246, 0], ...inner, [0.246, 0], ...outer.reverse()]);
  put(g, slab(sling, 0.37, { front: 0.012, back: 0.012 }), denim, { rot: [-PI / 2 - 0.07, 0, 0], at: [0, 0.505, B - 0.005] });
  // clinic badge on the back
  put(g, turn([[0, 0], [0.062, 0], [0.062, 0.006], [0.056, 0.01], [0, 0.01]], 18), mat("porcelain", "satin"), { at: [0, 0.715, B - 0.083], rot: [-PI / 2 - 0.07, 0, 0] });
  const cr = 0.013, cl = 0.038;
  put(g, slab(loop([[cr, -cl], [cr, -cr], [cl, -cr], [cl, cr], [cr, cr], [cr, cl], [-cr, cl], [-cr, cr], [-cl, cr], [-cl, -cr], [-cr, -cr], [-cr, -cl]]), 0.006, { front: 0 }), mat("rose", "satin"), { at: [0, 0.715, B - 0.0915], rot: [-0.07, PI, 0] });
  const p = piece("wheelchair", mergeStatic(g), {
    label: "輪椅", footprint: [0.72, 1.05], height: 0.99,
    anchors: [
      { name: "seat", at: [0, 0.44, -0.08], facing: 0, pose: "sit", approach: [0, 0.88] },
      { name: "push", at: [0, 0, -0.76], facing: 0, pose: "stand", approach: [0, -0.9] },
    ],
  });
  /** Call with the distance just travelled (positive = forwards, +Z): the big wheels turn to match. */
  (p.userData as { roll?: (distance: number) => void }).roll = (distance) => { for (const w of wheels) w.rotation.x += distance / R; };
  return p;
}

/* ----------------------------------------------------------- 5. wall poster */
export function buildRestPoster(): Piece {
  const g = new THREE.Group(), W = 1.3, H = 0.8, b = 0.05;
  put(g, slab(rr(W, H, 0.055, 4, 0, H / 2), 0.034, { front: 0.013, seg: 2, holes: [rr(W - 2 * b, H - 2 * b, 0.025, 2, 0, H / 2)] }), mat("oak", "satin"));
  const art = print(W - 2 * b + 0.01, H - 2 * b + 0.01, 512, (c, w, h) => {
    const rrect = (x: number, y: number, ww: number, hh: number, r: number) => { c.beginPath(); c.roundRect(x, y, ww, hh, r); };
    c.fillStyle = C.cream; c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(169,203,217,0.42)"; c.beginPath(); c.arc(w * 0.775, h * 0.5, h * 0.405, 0, 7); c.fill();
    c.fillStyle = C.sage; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.88); c.bezierCurveTo(w * 0.3, h * 0.8, w * 0.6, h * 0.98, w, h * 0.86); c.lineTo(w, h); c.fill();
    // glass of water
    const gx = w * 0.862, gy = h * 0.5, gw = w * 0.13, gh = h * 0.36;
    const cupPath = (top: number) => { const f = (y: number) => gw / 2 - (gw * 0.1 * (y - gy)) / gh; c.beginPath(); c.moveTo(gx - f(top), top); c.lineTo(gx - f(gy + gh) + 8, gy + gh - 2); c.quadraticCurveTo(gx - f(gy + gh) + 9, gy + gh + 6, gx - f(gy + gh) + 17, gy + gh + 6); c.lineTo(gx + f(gy + gh) - 17, gy + gh + 6); c.quadraticCurveTo(gx + f(gy + gh) - 9, gy + gh + 6, gx + f(gy + gh) - 8, gy + gh - 2); c.lineTo(gx + f(top), top); c.closePath(); };
    cupPath(gy); c.fillStyle = "#ffffff"; c.fill(); cupPath(gy + gh * 0.32); c.fillStyle = C.water; c.fill();
    c.lineWidth = 5; c.lineJoin = "round"; c.strokeStyle = C.denim; cupPath(gy); c.stroke();
    // smiling drop
    const x = w * 0.7, y = h * 0.56, r = h * 0.225;
    c.beginPath(); c.moveTo(x, y - r * 2.0); c.bezierCurveTo(x + r * 0.3, y - r * 1.35, x + r, y - r * 0.75, x + r, y); c.arc(x, y, r, 0, PI); c.bezierCurveTo(x - r, y - r * 0.75, x - r * 0.3, y - r * 1.35, x, y - r * 2.0); c.closePath();
    c.fillStyle = "#79b9d6"; c.fill();
    c.fillStyle = "rgba(255,255,255,0.55)"; c.beginPath(); c.ellipse(x - r * 0.5, y - r * 0.55, r * 0.13, r * 0.3, 0.45, 0, 7); c.fill();
    c.fillStyle = C.ink; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * 0.36, y - r * 0.02, r * 0.1, 0, 7); c.fill(); }
    c.fillStyle = C.blush; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * r * 0.62, y + r * 0.24, r * 0.15, r * 0.1, 0, 0, 7); c.fill(); }
    c.strokeStyle = C.ink; c.lineWidth = 4.5; c.lineCap = "round"; c.beginPath(); c.arc(x, y + r * 0.1, r * 0.27, 0.35, PI - 0.35); c.stroke();
    // words
    c.textAlign = "left"; c.textBaseline = "middle"; c.fillStyle = C.pine; c.font = `800 ${Math.round(h * 0.235)}px ${FONT}`; c.fillText("多喝水", w * 0.07, h * 0.33);
    c.fillStyle = C.charcoal; c.font = `600 ${Math.round(h * 0.145)}px ${FONT}`; c.fillText("休息一下", w * 0.075, h * 0.57);
    c.fillStyle = C.butter; rrect(w * 0.078, h * 0.695, w * 0.17, h * 0.026, 6); c.fill();
  });
  art.position.set(0, H / 2, 0.012); mv(g, "art").add(art);
  return piece("rest-poster", mergeStatic(g), { footprint: [0, 0], height: H, anchors: [], mount: "wall" });
}

/* ----------------------------------------------------------- 6. fruit stand */
export function buildFruitStand(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), top = 0.66;
  put(g, turn([[0, top - 0.04], [0.21, top - 0.04], [0.236, top - 0.03], [0.245, top - 0.014], [0.238, top - 0.003], [0.226, top], [0, top]], 28), oak);
  put(g, turn([[0.0, 0.0], [0.17, 0.0], [0.182, 0.012], [0.178, 0.03], [0.12, 0.05], [0.06, 0.08], [0.043, 0.13], [0.038, 0.25], [0.044, 0.4], [0.058, 0.5], [0.09, 0.58], [0.15, 0.622]], 24), oak);
  put(g, turn([[0, top], [0.07, top], [0.074, top + 0.014], [0.1, top + 0.026], [0.145, top + 0.06], [0.168, top + 0.1], [0.166, top + 0.106], [0.156, top + 0.104], [0.13, top + 0.066], [0.09, top + 0.045], [0, top + 0.04]], 26), mat("sage", "gloss"), { at: [0, 0, -0.035] });
  const apple = turn([[0, 0.006], [0.022, 0], [0.042, 0.016], [0.052, 0.044], [0.049, 0.068], [0.033, 0.084], [0.014, 0.082], [0, 0.072]], 14, 1.2);
  const orange = sph(0.05, 14, 8), leafy = leaf(0.045, 0.03);
  const fruits: [number, number, number, "a" | "o"][] = [[-0.082, 0.05, 0.03, "a"], [0.0, 0.05, 0.075, "o"], [0.084, 0.05, 0.022, "a"], [0.05, 0.05, -0.075, "o"], [-0.052, 0.05, -0.072, "o"], [0.004, 0.112, -0.004, "a"]];
  fruits.forEach(([x, y, z, k], i) => {
    const at: V3 = [x, top + y, z - 0.035];
    if (k === "o") { put(g, orange, mat("apricot", "satin"), { at: [at[0], at[1] + 0.045, at[2]], scale: [1, 0.94, 1] }); return; }
    const f = new THREE.Group(); f.position.set(...at); f.rotation.set(z * 2.2, i * 1.7, -x * 2.2); g.add(f);
    put(f, apple, mat("rose", "satin"));
    put(f, bar([[0, 0.07, 0], [0.006, 0.105, 0.002]], [0.004, 0.0055], 5), mat("leafDark", "matte"));
    put(f, leafy, mat("leafDark", "matte"), { at: [0.004, 0.09, 0], rot: [-0.35, 0.8, 0] });
  });
  // little folded card
  const card = mv(g, "card", [0.012, top + 0.002, 0.192]); card.rotation.y = 0.12;
  put(card, slab(loop([[0.026, 0], [0.0, 0.078], [-0.026, 0], [-0.022, 0], [0, 0.068], [0.022, 0]]), 0.14, { front: 0 }), mat("cream", "satin"), { rot: [0, -PI / 2, 0], at: [0.07, 0, 0] });
  const face = print(0.13, 0.072, 256, (c, w, h) => {
    c.fillStyle = C.cream; c.fillRect(0, 0, w, h); c.strokeStyle = C.sage; c.lineWidth = 7; c.beginPath(); c.roundRect(9, 9, w - 18, h - 18, 16); c.stroke();
    c.fillStyle = C.pine; c.font = `800 ${Math.round(h * 0.56)}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("免費", w / 2, h * 0.53);
  });
  face.position.set(0, 0.0388, 0.0148); face.rotation.x = -Math.atan2(0.026, 0.078); card.add(face); face.name = "mv-face"; mergeStatic(card);
  return piece("fruit-stand", mergeStatic(g), { footprint: [0.5, 0.5], height: 0.88, anchors: [{ name: "use", at: [0, 0, 0.5], facing: PI, pose: "stand", approach: [0, 0.76] }] });
}

/* -------------------------------------------------------- 7. low book shelf */
function bear(g: THREE.Object3D, at: V3, ry: number) {
  const b = new THREE.Group(); b.position.set(...at); b.rotation.y = ry; g.add(b);
  const fur = mat("honey", "fabric"), pale = mat("cream", "satin"), ink = mat("charcoal", "matte");
  put(b, sph(0.066, 12, 8), fur, { at: [0, 0.07, 0], scale: [1, 1.08, 0.9] });
  put(b, sph(0.042, 12, 7), pale, { at: [0, 0.066, 0.037], scale: [1, 1.08, 0.8] });
  put(b, sph(0.067, 14, 9), fur, { at: [0, 0.18, 0.006], scale: [1.08, 0.95, 0.96] });
  put(b, sph(0.03, 8, 6), pale, { at: [0, 0.165, 0.06], scale: [1.1, 0.8, 0.8] });
  put(b, sph(0.01, 6, 4), ink, { at: [0, 0.174, 0.084], scale: [1.2, 0.85, 0.8] });
  for (const s of [-1, 1]) {
    put(b, sph(0.026, 8, 6), fur, { at: [s * 0.053, 0.233, 0], scale: [1, 1, 0.6] });
    put(b, sph(0.0085, 6, 5), ink, { at: [s * 0.029, 0.189, 0.0645] });
    put(b, sph(0.03, 9, 6), fur, { at: [s * 0.045, 0.03, 0.07], rot: [0, s * 0.35, 0], scale: [0.95, 0.95, 1.6] });
    put(b, sph(0.02, 8, 4), pale, { at: [s * 0.062, 0.031, 0.115], rot: [0, s * 0.35, 0], scale: [1, 1, 0.4] });
    put(b, sph(0.024, 8, 5), fur, { at: [s * 0.068, 0.088, 0.022], rot: [0.55, 0, s * 0.5], scale: [0.95, 1.8, 0.95] });
  }
}
function trailing(g: THREE.Object3D, at: V3, vines: V3[][]) {
  const p = new THREE.Group(); p.position.set(...at); g.add(p); const green = mat("leaf", "satin");
  put(p, turn([[0, 0], [0.045, 0], [0.06, 0.066], [0.068, 0.07], [0.068, 0.092], [0.056, 0.092], [0.054, 0.078], [0, 0.078]], 16), mat("cream", "satin"));
  const l1 = leaf(0.062, 0.046), l2 = leaf(0.05, 0.038);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i < 6 ? 0.03 : 0.012; put(p, l1, green, { at: [Math.sin(a) * r, 0.084 + (i % 3) * 0.012, Math.cos(a) * r], rot: [i < 6 ? -0.35 - (i % 2) * 0.3 : -1.0, a, 0], shadow: true }); }
  for (const v of vines) {
    const path = bend(v, 0.045, 3); put(p, bar(path, 0.0045, 4, false), green);
    const cv = new THREE.CatmullRomCurve3(path), n = Math.round(cv.getLength() / 0.038);
    for (let i = 1; i <= n; i++) {
      const u = i / n, q = cv.getPointAt(u), out = Math.atan2(v[v.length - 1]![0], v[v.length - 1]![2]) + (i === n ? 0 : (i % 2 ? 0.95 : -0.95));
      put(p, l2, green, { at: [q.x, q.y, q.z], rot: [i === n ? 1.0 : 0.55, out, 0], scale: 1.05 - u * 0.25 });
    }
  }
}
/** Books standing side by side, spines to the front. Each: colour, thickness, height. */
function books(g: THREE.Object3D, x: number, y: number, z: number, list: ["sage" | "butter" | "cream", number, number][]) {
  let at = x;
  for (const [c, w, h] of list) {
    put(g, slab(rr(w - 0.002, h, 0.007, 1), 0.125, { front: 0.006, capBack: false }), mat(c, "satin"), { at: [at + w / 2, y + h / 2, z] });
    if (w > 0.028) put(g, new THREE.BoxGeometry(w - 0.0015, 0.014, 0.004), mat(c === "cream" ? "sage" : "cream", "satin"), { at: [at + w / 2, y + h * 0.76, z + 0.1235], shadow: false });
    at += w;
  }
}
export function buildBookShelfLow(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), cream = mat("cream", "satin"), W = 1.45, D = 0.32, y0 = 0.085, h = 0.495, top = y0 + h, f = 0.036, rowH = (h - 3 * f) / 2;
  const w3 = (W - 4 * f) / 3, w2 = (W - 3 * f) / 2, yb = y0 + f + rowH / 2, yt = top - f - rowH / 2, holes: Loop[] = [];
  for (const i of [-1, 0, 1]) holes.push(rr(w3, rowH, 0.028, 2, i * (w3 + f), yt));
  for (const s of [-1, 1]) holes.push(rr(w2, rowH, 0.028, 2, (s * (w2 + f)) / 2, yb));
  put(g, slab(rr(W, h, 0.075, 4, 0, y0 + h / 2), D, { front: 0.014, back: 0.014, pocket: 0.02, holes }), oak, { at: [0, 0, -0.16] });
  put(g, new THREE.PlaneGeometry(W - 0.05, h - 0.05), mat("sage", "satin"), { at: [0, y0 + h / 2, -0.137], shadow: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, bar([[sx * 0.63, 0, sz * 0.125], [sx * 0.6, 0.1, sz * 0.1]], [0.02, 0.031], 7), oak);
  const fb = y0 + f, ft = top - f - rowH, z = -0.03; // cubby floors, back of the books
  // one CC0 row, then two rows in the colours of the corner, the last book leaning
  const set = cc0("book_set", 0.158), box = new THREE.Box3().setFromObject(set); set.position.set(-(w3 + f) * 1 - w3 / 2 + 0.035 - box.min.x, ft - box.min.y, 0.095 - box.max.z); g.add(set);
  books(g, w3 / 2 + f + 0.03, ft, z, [["sage", 0.036, 0.158], ["sage", 0.036, 0.158], ["butter", 0.03, 0.145], ["cream", 0.042, 0.165], ["sage", 0.026, 0.14]]);
  books(g, -f / 2 - w2 + 0.035, fb, z, [["butter", 0.04, 0.162], ["butter", 0.04, 0.162], ["cream", 0.03, 0.15], ["sage", 0.044, 0.168], ["cream", 0.03, 0.15]]);
  const tilt = new THREE.Group(); tilt.position.set(-f / 2 - w2 + 0.035 + 0.184 + 0.055, fb, 0); tilt.rotation.z = 0.33; g.add(tilt); books(tilt, 0, 0, z, [["sage", 0.032, 0.15]]);
  // lying books
  ([["sage", 0.2, 0], ["butter", 0.18, 0.14], ["sage", 0.15, -0.1]] as ["sage" | "butter", number, number][]).forEach(([c, w, r], i) => {
    const b = new THREE.Group(); b.position.set(-0.145, fb + i * 0.037, 0.03); b.rotation.y = r; g.add(b);
    const cover = slab(rr(w, 0.15, 0.006, 1), 0.006, { front: 0 });
    put(b, cover, mat(c, "satin"), { rot: FLAT }); put(b, cover, mat(c, "satin"), { rot: FLAT, at: [0, 0.03, 0] });
    put(b, new THREE.BoxGeometry(w - 0.012, 0.025, 0.136), cream, { at: [0, 0.018, 0] });
  });
  // toy blocks
  const block = (x: number, y: number, bz: number, ry: number, c: "butter" | "sage") => put(g, rbox(0.085, 0.085, 0.085, 0.016, 1), mat(c, "satin"), { at: [x, y + 0.0425, bz], rot: [0, ry, 0] });
  block(-0.05, ft, 0.07, 0.3, "butter"); block(0.06, ft, 0.05, -0.25, "sage");
  // soft storage bin
  const bx = (w2 + f) / 2 + 0.02;
  put(g, slab(rr(0.44, 0.235, 0.04, 3), 0.14, { front: 0.01, back: 0.014 }), mat("butter", "satin"), { rot: FLAT, at: [bx, fb + 0.001, 0.02] });
  put(g, bar(bend([[-0.055, 0, 0], [-0.045, -0.035, 0.012], [0.045, -0.035, 0.012], [0.055, 0, 0]], 0.02, 1), 0.008, 5), oak, { at: [bx, fb + 0.105, 0.139] });
  bear(g, [-0.2, top, 0.0], 0.18);
  trailing(g, [0.5, top, -0.02], [
    [[0.02, 0.09, 0.04], [0.03, 0.105, 0.09], [0.035, 0.012, 0.2], [0.05, -0.14, 0.203], [0.06, -0.25, 0.2]],
    [[-0.03, 0.09, 0.03], [-0.06, 0.1, 0.09], [-0.085, 0.012, 0.2], [-0.1, -0.11, 0.203]],
    [[0.04, 0.09, -0.01], [0.1, 0.1, -0.01], [0.222, 0.0, 0.0], [0.236, -0.17, 0.01]],
  ]);
  return piece("book-shelf-low", mergeStatic(g), {
    label: "矮書架", footprint: [1.5, 0.36], height: 0.84,
    anchors: [{ name: "use", at: [-0.3, 0, 0.46], facing: PI, pose: "stand", approach: [-0.3, 0.72] }],
  });
}

/* ------------------------------------------------------------ 8. floor lamp */
export function buildFloorLamp(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), brass = mat("brass", "metal");
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + PI / 2, p = (r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r]; put(g, bar([p(0.19, 0), p(0.03, 1.12)], [0.0165, 0.024], 9), oak); }
  put(g, turn([[0, 1.055], [0.062, 1.055], [0.072, 1.066], [0.06, 1.13], [0.046, 1.146], [0.016, 1.15], [0.014, 1.27], [0, 1.27]], 18), brass);
  put(g, turn([[0, 0.44], [0.118, 0.44], [0.125, 0.45], [0.118, 0.46], [0, 0.46]], 22), oak);
  const glow = mv(g, "glow");
  const shadeMat = mat("linen", "fabric").clone(); shadeMat.emissive = new THREE.Color(C.glowWarm); shadeMat.emissiveIntensity = 0;
  const off = new THREE.Color(C.linen), on = new THREE.Color(C.butter).lerp(new THREE.Color(C.apricot), 0.35);
  const bulbMat = mat("porcelain", "satin").clone(); bulbMat.emissive = new THREE.Color(C.glowWarm); bulbMat.emissiveIntensity = 0;
  put(glow, turn([[0.206, 1.205], [0.21, 1.212], [0.16, 1.535], [0.156, 1.54], [0.15, 1.535], [0.2, 1.21], [0.206, 1.205]], 28), shadeMat);
  put(glow, turn([[0, 1.255], [0.03, 1.27], [0.05, 1.31], [0.052, 1.345], [0.036, 1.38], [0, 1.392]], 14, 1.2), bulbMat, { shadow: false });
  put(g, turn([[0.2115, 1.203], [0.215, 1.208], [0.2118, 1.23], [0.2075, 1.23]], 28), mat("sage", "fabric"));
  put(g, torus(0.158, 0.006, 6, 26), mat("sage", "fabric"), { at: [0, 1.54, 0], rot: [PI / 2, 0, 0] });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; put(g, bar([[0, 1.262, 0], [Math.cos(a) * 0.2, 1.222, Math.sin(a) * 0.2]], 0.005, 5, false), brass); }
  return piece("floor-lamp", mergeStatic(g), { label: "落地燈", footprint: [0.42, 0.42], height: 1.55, anchors: [{ name: "use", at: [0, 0, 0.48], facing: PI, pose: "stand", approach: [0, 0.72] }] },
    (k) => { shadeMat.color.copy(off).lerp(on, k); shadeMat.emissiveIntensity = k * 0.78; bulbMat.emissiveIntensity = k * 1.6; });
}
