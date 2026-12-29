// @ts-nocheck -- written without noUncheckedIndexedAccess; runs as is
/* Beach place: photo spot with the heart arch, camera, boardwalk, lantern posts, string lights.
   All shapes are built here from code; nothing from outside. Local sculpting helpers at the top are shared with campfire.ts. */
import * as THREE from "three";
import { C, mat, mergeStatic, piece, type Anchor, type ColorName, type Piece } from "../shared/kit";

type P2 = [number, number];
type P3 = [number, number, number];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/* ------------------------------------------------------------------ sculpting helpers */

/** Small seeded random, so every build looks the same. */
export const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

/** Indexed geometry from plain arrays, with the uv channel mergeStatic expects. */
export function geom(pos: number[], nor: number[] | null, idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}

/** A mesh whose own +Y axis points along `dir`, turned by `spin` around it. */
export function aim(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, at: THREE.Vector3, dir: THREE.Vector3, spin = 0, scale: number | P3 = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.copy(at);
  mesh.quaternion.setFromUnitVectors(UP, dir.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin));
  if (typeof scale === "number") mesh.scale.setScalar(scale); else mesh.scale.set(...scale);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Round the corners of a flat outline (all, or only the listed points). */
export function soften(pts: P2[], r: number, seg = 2, only?: number[]): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (only && !only.includes(i)) { out.push(pts[i]); continue; }
    const p = pts[i], a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), q = Math.min(r, la * 0.45, lb * 0.45);
    const s: P2 = [p[0] + ((a[0] - p[0]) / la) * q, p[1] + ((a[1] - p[1]) / la) * q], e: P2 = [p[0] + ((b[0] - p[0]) / lb) * q, p[1] + ((b[1] - p[1]) / lb) * q];
    for (let j = 0; j <= seg; j++) { const t = j / seg, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
  }
  return out;
}

/** Stack an outline (x, z) along y. rows = [y, inset, upward part of the normal]; soft edges come from the normals, so one row per bevel is enough. */
export function stack(outline: P2[], rows: P3[], capTop = true, capBottom = false): THREE.BufferGeometry {
  let c = outline;
  if (THREE.ShapeUtils.area(c.map(([x, z]) => new THREE.Vector2(x, z))) < 0) c = [...c].reverse();
  const n = c.length, nx: number[] = [], nz: number[] = [], mi: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = c[(i + n - 1) % n], p = c[i], b = c[(i + 1) % n];
    const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
    const ax = (p[1] - a[1]) / l1, az = -(p[0] - a[0]) / l1, bx = (b[1] - p[1]) / l2, bz = -(b[0] - p[0]) / l2;
    const sx = ax + bx, sz = az + bz, l = Math.hypot(sx, sz) || 1;
    nx.push(sx / l); nz.push(sz / l); mi.push(Math.min(1.8, 1 / Math.max(0.3, (sx * ax + sz * az) / l)));
  }
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (const [y, inset, up] of rows) for (let i = 0; i < n; i++) {
    const s = Math.sqrt(Math.max(0, 1 - up * up));
    pos.push(c[i][0] - nx[i] * inset * mi[i], y, c[i][1] - nz[i] * inset * mi[i]); nor.push(nx[i] * s, up, nz[i] * s);
  }
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = r * n + i, b = r * n + j; idx.push(a, a + n, b, b, a + n, b + n); }
  const cap = (r: number, up: boolean) => {
    const base = r * n, ring = c.map((_, i) => new THREE.Vector2(pos[(base + i) * 3], pos[(base + i) * 3 + 2]));
    for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(ring, [])) if (up) idx.push(base + a, base + d, base + b); else idx.push(base + a, base + b, base + d);
  };
  if (capTop) cap(rows.length - 1, true);
  if (capBottom) cap(0, false);
  return geom(pos, nor, idx);
}
/** A board with soft edges: only what can be seen (top, bevel, sides). */
export const board = (outline: P2[], y0: number, y1: number, bevel = 0.012) => stack(outline, [[y0, 0, -0.7], [y1 - bevel, 0, 0.12], [y1 - bevel * 0.3, bevel * 0.35, 0.72], [y1, bevel, 1]]);
export const lowBoard = (outline: P2[], y0: number, y1: number, bevel = 0.012) => stack(outline, [[y0, 0, -0.7], [y1 - bevel, 0, 0.2], [y1, bevel, 1]]);
/** Turn all normals of a flat strip downwards: it then reads as the deep shade between boards, without another material. */
export function shade(g: THREE.BufferGeometry): THREE.BufferGeometry { const n = g.getAttribute("normal"); for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -1, 0); return g; }

/** Points on a curve, closer together where it bends. */
export function bendPoints(curve: THREE.Curve<THREE.Vector3>, n: number, bias = 0.35): THREE.Vector3[] {
  const N = 240, ps = Array.from({ length: N + 1 }, (_, i) => curve.getPoint(i / N)), w = [0];
  for (let i = 1; i <= N; i++) {
    const a = ps[Math.max(0, i - 2)], b = ps[i - 1], c = ps[i], turn = i > 1 ? b.clone().sub(a).angleTo(c.clone().sub(b)) : 0;
    w.push(w[i - 1] + b.distanceTo(c) + turn * bias);
  }
  const out: THREE.Vector3[] = []; let j = 0;
  for (let i = 0; i <= n; i++) { const q = (w[N] * i) / n; while (j < N - 1 && w[j + 1] < q) j++; out.push(ps[j].clone().lerp(ps[j + 1], Math.min(1, (q - w[j]) / (w[j + 1] - w[j] || 1)))); }
  return out;
}

/** Bent cane / branch / rope: a round tube whose thickness changes along the way, with rounded ends. */
export function cane(pts: THREE.Vector3[], rad: (u: number) => number, seg = 8, ends: [boolean, boolean] = [true, true]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], n = pts.length;
  let side = V(0, 0, 1);
  const rows: { c: THREE.Vector3; r: number; x: THREE.Vector3; y: THREE.Vector3; t: THREE.Vector3; a: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    if (i === 0 && Math.abs(t.z) > 0.9) side = V(1, 0, 0);
    const x = side.clone().addScaledVector(t, -side.dot(t)).normalize(), y = t.clone().cross(x), r = rad(i / (n - 1));
    side = x;
    if (i === 0 && ends[0]) rows.push({ c: pts[0].clone().addScaledVector(t, -r * 0.6), r: r * 0.8, x, y, t, a: -0.6 });
    rows.push({ c: pts[i], r, x, y, t, a: 0 });
    if (i === n - 1 && ends[1]) rows.push({ c: pts[i].clone().addScaledVector(t, r * 0.6), r: r * 0.8, x, y, t, a: 0.6 });
  }
  for (const q of rows) for (let k = 0; k < seg; k++) {
    const an = (k / seg) * Math.PI * 2, d = q.x.clone().multiplyScalar(Math.cos(an)).addScaledVector(q.y, Math.sin(an)), s = Math.sqrt(1 - q.a * q.a);
    pos.push(q.c.x + d.x * q.r, q.c.y + d.y * q.r, q.c.z + d.z * q.r); nor.push(d.x * s + q.t.x * q.a, d.y * s + q.t.y * q.a, d.z * s + q.t.z * q.a);
  }
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < seg; k++) { const l = (k + 1) % seg, a = i * seg + k, b = i * seg + l; idx.push(a, b, a + seg, b, b + seg, a + seg); }
  const tip = (row: number, s: number) => {
    const q = rows[row], v = pos.length / 3, p = q.c.clone().addScaledVector(q.t, s * q.r * 0.44);
    pos.push(p.x, p.y, p.z); nor.push(q.t.x * s, q.t.y * s, q.t.z * s);
    for (let k = 0; k < seg; k++) { const l = (k + 1) % seg; if (s > 0) idx.push(row * seg + k, row * seg + l, v); else idx.push(row * seg + l, row * seg + k, v); }
  };
  if (ends[0]) tip(0, -1);
  if (ends[1]) tip(rows.length - 1, 1);
  return geom(pos, nor, idx);
}

/** Turned shape around y; pts = [radius, y] bottom to top. */
export const turned = (pts: P2[], seg: number) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

/** Rope wound round a post: one turned sleeve with soft ridges. */
export function ropeWrap(r: number, h: number, turns: number, seg = 10): THREE.BufferGeometry {
  const t = h / turns, pts: P2[] = [[r - 0.012, -h / 2]];
  for (let i = 0; i < turns; i++) {
    const y = -h / 2 + i * t;
    if (i) pts.push([r, y]);
    pts.push([r + t * 0.34, y + t * 0.22], [r + t * 0.34, y + t * 0.78]);
  }
  pts.push([r - 0.012, h / 2]);
  return turned(pts, seg);
}

/** Puffy toy flower, axis +Y, radius 1: round petals with creases between them, like a small cushion. */
export function flower(petals = 5, cup = 0.3, fine = true): THREE.BufferGeometry {
  const per = 4, n = petals * per, w = Math.PI / petals, c = petals > 5 ? 0.67 : 0.62, q = c * Math.sin(w) * 1.12;
  const pos: number[] = [0, 0.12, 0], idx: number[] = [], edge = (f: number) => (c * Math.cos(f) + Math.sqrt(Math.max(0, q * q - (c * Math.sin(f)) ** 2))) / (c + q);
  // [radius, height, how much the crease sinks]
  const rings: P3[] = fine ? [[0.42, 0.17 + cup * 0.3, 0.1], [0.84, 0.14 + cup, 0.26], [1, cup * 0.82 - 0.03, 0.18], [0.5, -0.12, 0]] : [[0.62, 0.17 + cup * 0.8, 0.16], [1, cup * 0.8, 0.16], [0.5, -0.12, 0]];
  for (const [r, y, dip] of rings) for (let i = 0; i < n; i++) {
    const m = i % per, f = [-w, -w * 0.52, 0, w * 0.52][m], a = (Math.floor(i / per) * 2 + 1) * w + f, e = edge(f), k = m === 0 ? 1 : m === 2 ? 0 : 0.22, z = r * (1 + (e - 1) * Math.min(1, r * 1.1));
    pos.push(Math.cos(a) * z, y - dip * k, Math.sin(a) * z);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; idx.push(0, 1 + j, 1 + i);
    for (let r = 0; r + 1 < rings.length; r++) { const a = 1 + r * n + i, b = 1 + r * n + j; idx.push(a, b, a + n, b, b + n, a + n); }
  }
  return geom(pos, null, idx);
}
/** Small dome, axis +Y, radius 1: the middle of a flower. */
export function button(n = 8): THREE.BufferGeometry {
  const pos = [0, 1, 0], nor = [0, 1, 0], idx: number[] = [];
  for (const [r, y, u] of [[0.72, 0.72, 0.75], [1, -0.1, 0.1]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, h = Math.sqrt(1 - u * u); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); nor.push(Math.cos(a) * h, u, Math.sin(a) * h); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + j, 1 + i, 1 + i, 1 + j, 1 + n + i, 1 + j, 1 + n + j, 1 + n + i); }
  return geom(pos, nor, idx);
}
/** Plump leaf: grows along +Y, length 1, face towards +Z, tip curling back. */
export function leaf(width = 0.42, curl = 0.18): THREE.BufferGeometry {
  const pos: number[] = [0, 0, 0], idx: number[] = [], st: P2[] = [[0.18, 0.62], [0.45, 1], [0.76, 0.68]];
  for (const [v, w] of st) { const z = -curl * v * v; pos.push(-width * w * 0.5, v, z + 0.03, 0, v, z + 0.1 * w, width * w * 0.5, v, z + 0.03, 0, v, z - 0.05 * w); }
  const tip = pos.length / 3; pos.push(0, 1, -curl);
  for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; idx.push(0, 1 + l, 1 + k); for (let r = 0; r < 2; r++) { const a = 1 + r * 4 + k, b = 1 + r * 4 + l; idx.push(a, b, a + 4, b, b + 4, a + 4); } idx.push(9 + k, 9 + l, tip); }
  return geom(pos, null, idx);
}

/* ---- lush flowers: petals as curved, plump shells with worked-out normals, so few triangles look round */

export interface BloomShape {
  /** angle of the petals to the axis at the base and at the tip, degrees: 20..95 is wide open, 8..30 still half shut */ from?: number; to?: number;
  /** half width of a petal in degrees; over 36 the petals overlap */ width?: number;
  /** how much of the length is the round end of a petal (0..1) */ round?: number;
  /** pinwheel: one edge of every petal lies on its neighbour */ pin?: number; /** petals bend sideways, degrees */ twist?: number;
  /** petals hollow like a spoon */ spoon?: number; puff?: number; ruffle?: number;
  /** [place along the petal, points across]; the first `throat` bands get their own colour */ rows?: P2[]; throat?: number; petals?: number; /** small differences between the petals */ seed?: number;
}
/** Open flower, axis +Y, petals about 1 long. Two geometries: the petals (with backs) and the coloured throat. */
export function bloomShape(o: BloomShape = {}): { petals: THREE.BufferGeometry; throat: THREE.BufferGeometry } {
  const { from = 22, to = 96, width = 46, round = 0.42, pin = 0.08, twist = 0, spoon = 0, puff = 0.07, ruffle = 0, throat = 1, petals = 5, seed = 5 } = o;
  const rows = o.rows ?? [[0.06, 1], [0.36, 3], [0.66, 6], [0.89, 8], [1, 11]], D = Math.PI / 180, a0 = from * D, rnd = seeded(seed); let bend = 1, long = 1;
  const at = (u: number, s: number, side: number): THREE.Vector3 => {
    const q = Math.min(1, Math.abs(u)), rim = 1 - round + round * Math.sqrt(1 - q * q), l = s * (1 + (rim - 1) * s), a = a0 + bend * l;
    const f = u * width * D * (1.14 - 0.14 * Math.min(1, l * 1.6)) + twist * D * l * l, body = (1 - q ** 3) * (1 - s ** 6);
    const d = (pin * u + spoon * u * u) * Math.min(1, l * 1.95) + ruffle * Math.cos(u * 6.6 + 0.8) * l * l * l + (side > 0 ? puff : side < 0 ? -0.075 : 0) * body;
    const r = Math.max(0.01, (Math.cos(a0) - Math.cos(a)) / bend + 0.03 - Math.cos(a) * d);
    const k = 1 + (long - 1) * l; return V(Math.cos(f) * r * k, (Math.sin(a) - Math.sin(a0)) / bend + Math.sin(a) * d, Math.sin(f) * r * k);
  };
  const across = (n: number, i: number) => { if (n < 2) return 0; const t = (i / (n - 1)) * 2 - 1, k = Math.sin((Math.abs(t) * Math.PI) / 2) ** 0.91; return Math.sign(t) * (n > 4 ? k : Math.abs(t)); };
  const make = () => ({ pos: [] as number[], nor: [] as number[], idx: [] as number[] }), main = make(), deep = make();
  for (let p = 0; p < petals; p++) {
    const spin = new THREE.Quaternion().setFromAxisAngle(UP, ((p + (rnd() - 0.5) * 0.08) / petals) * Math.PI * 2); bend = (to - from + (rnd() - 0.5) * 11) * D; long = 0.94 + rnd() * 0.1;
    const row = (g: ReturnType<typeof make>, s: number, n: number, side: number): [number, number][] => Array.from({ length: n }, (_, i) => {
      const u = across(n, i), e = 0.02, uu = THREE.MathUtils.clamp(u, -0.93, 0.93), ss = Math.min(s, 0.95), v = at(u, s, side);
      const N = at(uu + e, ss, side).sub(at(uu - e, ss, side)).cross(at(uu, ss + e, side).sub(at(uu, ss - e, side))).normalize(); if (side < 0) N.negate();
      if (s > 0.99 || Math.abs(u) > 0.99) { // edge: turn the normal outwards, the rim then looks round
        const out = v.clone().sub(at(u * 0.6, s > 0.99 ? 0.7 : s, side)); out.addScaledVector(N, -out.dot(N)).normalize(); N.multiplyScalar(0.62).addScaledVector(out, 0.78 * Math.min(1, s * 1.6)).normalize();
      }
      v.applyQuaternion(spin); N.applyQuaternion(spin); g.pos.push(v.x, v.y, v.z); g.nor.push(N.x, N.y, N.z);
      return [u, g.pos.length / 3 - 1];
    });
    rows.forEach(([s, n], i) => { if (!i) return; const g = i <= throat ? deep : main; zip(g.idx, row(g, rows[i - 1][0], rows[i - 1][1], 1), row(g, s, n, 1)); });
    const last = rows[rows.length - 1], back: P2[] = [[rows[0][0], 1], last[1] > 10 ? [0.68, 5] : [0.55, 3], [1, last[1]]];
    for (let i = 1; i < back.length; i++) zip(main.idx, row(main, back[i - 1][0], back[i - 1][1], -1), row(main, back[i][0], back[i][1], -1));
  }
  return { petals: faced(main.pos, main.nor, main.idx), throat: faced(deep.pos, deep.nor, deep.idx) };
}
/** Triangles between two rows of points [place, vertex]. */
function zip(idx: number[], a: [number, number][], b: [number, number][]): void {
  let i = 0, j = 0;
  while (i + 1 < a.length || j + 1 < b.length) {
    if (j + 1 >= b.length || (i + 1 < a.length && a[i + 1][0] + a[i][0] < b[j + 1][0] + b[j][0])) { idx.push(a[i][1], a[i + 1][1], b[j][1]); i++; } else { idx.push(a[i][1], b[j + 1][1], b[j][1]); j++; }
  }
}
/** Geometry whose triangles are all turned to the side their normals point to. */
function faced(pos: number[], nor: number[], idx: number[]): THREE.BufferGeometry {
  const p = (i: number) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), out: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], f = p(b).sub(p(a)).cross(p(c).sub(p(a))), k = [0, 1, 2].reduce((q, e, i) => q + [f.x, f.y, f.z][i] * (nor[a * 3 + e] + nor[b * 3 + e] + nor[c * 3 + e]), 0);
    if (f.length() > 1e-9) out.push(a, k < 0 ? c : b, k < 0 ? b : c);
  }
  return geom(pos, nor, out);
}
/** Tiny round eye of a flower: upper half of a bead, axis +Y, radius 1 (5 triangles). */
export function bead(): THREE.BufferGeometry {
  const p: number[] = [0, 1, 0], idx: number[] = [];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; p.push(Math.cos(a), 0, Math.sin(a)); idx.push(0, 1 + i, 1 + ((i + 1) % 5)); }
  return faced(p, [...p], idx);
}
/** Tiny five-petal blossom, axis +Y, radius 1 (40 triangles). */
export function blossom(petals = 5): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], n = petals * 4;
  for (const back of [false, true]) {
    const c = pos.length / 3, up = back ? -0.6 : 0.6, k = Math.sqrt(1 - up * up); pos.push(0, back ? -0.3 : -0.02, 0); nor.push(0, back ? -1 : 1, 0);
    for (let i = 0; i < n; i++) { // crease, shoulder, tip, shoulder; normals lean away from the crease
      const m = i % 4, a = ((Math.floor(i / 4) + [0, 0.2, 0.5, 0.8][m]) / petals) * Math.PI * 2, r = [0.54, 0.88, 1, 0.88][m], b = a + [0, -0.6, 0, 0.6][m];
      pos.push(Math.cos(a) * r, [0.02, 0.22, 0.27, 0.22][m], Math.sin(a) * r); nor.push(Math.cos(b) * k, up, Math.sin(b) * k); idx.push(c, c + 1 + i, c + 1 + ((i + 1) % n));
    }
  }
  return faced(pos, nor, idx);
}
/** Green cup under a flower, axis +Y, for petals 1 long (6 triangles). */
export function calyx(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; pos.push(Math.cos(a) * 0.19, 0.06, Math.sin(a) * 0.19); nor.push(Math.cos(a) * 0.85, -0.5, Math.sin(a) * 0.85); idx.push(i, (i + 1) % 6, 6); }
  pos.push(0, -0.3, 0); nor.push(0, -1, 0); return faced(pos, nor, idx);
}
/** Middle of a hibiscus, axis +Y: `stalk` and a knobbly head of pollen, slightly bent. */
export function stamen(): { stalk: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const c = (y: number) => 0.16 * Math.max(0, y - 0.15) ** 1.5, pos: number[] = [], nor: number[] = [], idx: number[] = [], st: P2[] = [[0.4, 0.05], [0.5, 0.1], [0.63, 0.105], [0.75, 0.09]];
  st.forEach(([y, r], j) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + j * 0.52, q = r * (i % 2 ? 0.72 : 1.12), up = [-0.6, -0.1, 0.1, 0.5][j], k = Math.sqrt(1 - up * up); pos.push(c(y) + Math.cos(a) * q, y + (i % 2 ? 0.03 : 0), Math.sin(a) * q); nor.push(Math.cos(a) * k, up, Math.sin(a) * k); } });
  pos.push(c(0.86), 0.84, 0); nor.push(0, 1, 0);
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; for (let r = 0; r < 3; r++) { const a = r * 6 + i, b = r * 6 + j; idx.push(a, b, a + 6, b, b + 6, a + 6); } idx.push(18 + i, 18 + j, 24); }
  return { stalk: cane([V(0, 0.05, 0), V(c(0.45), 0.45, 0)], (u) => 0.062 - 0.012 * u, 6, [false, false]), head: faced(pos, nor, idx) };
}
/** Broad glossy leaf with a fold along the middle: grows along +Y, length 1, face towards +Z, tip bending back. */
export function foldLeaf(o: { width?: number; bend?: number; fold?: number; fine?: boolean } = {}): THREE.BufferGeometry {
  const { width = 0.56, bend = 1, fold = 0.45, fine = true } = o, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  // the midrib is an arc: it leaves the stem upright and leans back towards the tip
  const at = (v: number, w: number, side: number, thick: number): THREE.Vector3 => {
    const a = bend * v, half = width * 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.75 + 0.5 * v) * (1 - 0.25 * v), x = side * w * half, d = Math.abs(x) * fold * (1.25 - 0.7 * w) + thick * (1 - w) * Math.sin(Math.PI * Math.min(1, v * 1.02 + 0.02));
    return V(x, Math.sin(a) / bend + Math.sin(a) * d, -(1 - Math.cos(a)) / bend + Math.cos(a) * d);
  };
  for (const face of [1, -1]) for (const side of [1, -1]) {
    const cuts = [0, ...(fine ? (face > 0 ? [0.08, 0.25, 0.45, 0.65, 0.84] : [0.14, 0.4, 0.7]) : face > 0 ? [0.14, 0.4, 0.7] : [0.3, 0.68]), 1], n = cuts.length - 1, thick = face > 0 ? 0 : -0.045, mid: [number, number][] = [], rim: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const v = cuts[i], vv = THREE.MathUtils.clamp(v, 0.06, 0.94), e = 0.02;
      for (const w of [0, 1]) {
        if (w && (i === 0 || i === n)) continue;
        const ww = w ? 0.86 : 0.12, N = at(vv, ww + e, side, thick).sub(at(vv, ww - e, side, thick)).cross(at(vv + e, ww, side, thick).sub(at(vv - e, ww, side, thick))).normalize();
        if (N.z * Math.cos(bend * vv) + N.y * Math.sin(bend * vv) < 0 === face > 0) N.negate();
        if (w) N.addScaledVector(V(side, 0, 0), 0.75).normalize();
        const p = at(v, w, side, i === 0 || i === n ? 0 : thick); pos.push(p.x, p.y, p.z); nor.push(N.x, N.y, N.z); (w ? rim : mid).push([v, pos.length / 3 - 1]);
      }
    }
    zip(idx, mid, [mid[0], ...rim, mid[mid.length - 1]]);
  }
  return faced(pos, nor, idx);
}
/** Closed bud, axis +Y, length 1: petals wound round each other. */
export function budShape(seg = 9): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], st: P3[] = [[0.04, 0.13, -0.5], [0.34, 0.29, 0], [0.7, 0.21, 0.4]];
  for (const [y, r, up] of st) for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2 + y * 1.5, m = i % 3, q = r * [1.1, 1, 0.86][m], b = a + [0.5, 0.15, -0.5][m], k = Math.sqrt(1 - up * up); pos.push(Math.cos(a) * q, y, Math.sin(a) * q); nor.push(Math.cos(b) * k, up, Math.sin(b) * k); }
  const tip = pos.length / 3; pos.push(0, 1, 0); nor.push(0, 1, 0);
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; for (let r = 0; r + 1 < st.length; r++) { const a = r * seg + i, b = r * seg + j; idx.push(a, b, a + seg, b, b + seg, a + seg); } idx.push((st.length - 1) * seg + i, (st.length - 1) * seg + j, tip); }
  return faced(pos, nor, idx);
}

/** Lamp material of one piece: soft by day, lit through `setGlow`. Own copy each, so pieces light up on their own. */
export function lampMat(color: ColorName, glow: ColorName = "glowWarm", more: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: C[color], roughness: 0.3, emissive: new THREE.Color(C[glow]), emissiveIntensity: 0, ...more });
}

/* ---- soft light: additive discs drawn by a small shader (no image). One mesh, one draw call, hidden when off. */
export interface Dot { at: P3; r: number; color?: ColorName; power?: number; /** 0 faces the camera, 1 lies on the ground, 2 rising ember */ kind?: 0 | 1 | 2; /** moved towards the camera, so the lamp itself doesn't cut the glow */ push?: number }
export type Glow = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
export function softGlow(dots: Dot[]): Glow {
  const pos: number[] = [], cor: number[] = [], inf: number[] = [], tin: number[] = [], pw: number[] = [], idx: number[] = [], col = new THREE.Color(), box = new THREE.Box3();
  dots.forEach((d, i) => {
    col.set(C[d.color ?? "glowWarm"]);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(...d.at); cor.push(x, y); inf.push(d.r, (i * 0.618) % 1, d.kind ?? 0, d.push ?? 0); tin.push(col.r, col.g, col.b); pw.push(d.power ?? 1); }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    box.expandByPoint(V(d.at[0] - d.r, d.at[1] - d.r, d.at[2] - d.r)).expandByPoint(V(d.at[0] + d.r, d.at[1] + d.r + (d.kind === 2 ? 1 : 0), d.at[2] + d.r));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("corner", new THREE.Float32BufferAttribute(cor, 2));
  g.setAttribute("info", new THREE.Float32BufferAttribute(inf, 4)); g.setAttribute("tint", new THREE.Float32BufferAttribute(tin, 3)); g.setAttribute("power", new THREE.Float32BufferAttribute(pw, 1));
  g.setIndex(idx); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  const m = new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 }, t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec2 corner; attribute vec4 info; attribute vec3 tint; attribute float power; uniform float k, t; varying vec2 vC; varying vec4 vT;
      void main() {
        vC = corner; float a = k * power * (0.9 + 0.1 * sin(t * 1.9 + info.y * 40.0)); vec3 p = position; float r = info.x;
        if (info.z > 1.5) { // ember: rises, drifts, fades
          float l = fract(t * (0.22 + 0.13 * info.y) + info.y * 7.0); p.y += l * 0.95; p.x += sin(l * 6.0 + info.y * 30.0) * 0.07 * l; p.z += cos(l * 5.0 + info.y * 50.0) * 0.07 * l;
          a *= smoothstep(0.0, 0.15, l) * (1.0 - smoothstep(0.55, 1.0, l)); r *= 1.0 - 0.5 * l;
        }
        r *= length(modelMatrix[0].xyz);
        vec4 mv;
        if (info.z > 0.5 && info.z < 1.5) mv = viewMatrix * (modelMatrix * vec4(p, 1.0) + vec4(corner.x * r, 0.0, corner.y * r, 0.0));
        else { mv = modelViewMatrix * vec4(p, 1.0); mv.xyz -= normalize(mv.xyz) * info.w; mv.xy += corner * r; }
        vT = vec4(tint, a); gl_Position = projectionMatrix * mv;
        if (info.z > 0.5 && info.z < 1.5) { vec4 q = projectionMatrix * vec4(mv.xyz - normalize(mv.xyz) * 0.006, 1.0); gl_Position.z = q.z / q.w * gl_Position.w; } // clear of the ground
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vC; varying vec4 vT;
      void main() { float q = max(0.0, 1.0 - length(vC)); gl_FragColor = vec4(vT.rgb, vT.a * (0.42 * q * q + 0.5 * pow(q, 5.0)));
        #include <colorspace_fragment>
      }`,
  });
  m.name = "soft-glow";
  const mesh = new THREE.Mesh(g, m); mesh.name = "mv-glow"; mesh.visible = false; mesh.renderOrder = 5;
  return mesh;
}
export function setGlow(g: Glow, k: number, t: number): void { g.visible = k > 0.01; g.material.uniforms.k.value = k; g.material.uniforms.t.value = t; }

/* ------------------------------------------------------------------ photo spot */

/** One side of the heart (x > 0), as two bent canes tied together at the dip. Feet at y = 0. */
function heartSide(): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>(), b = (...p: P2[]) => path.add(new THREE.CubicBezierCurve3(...(p.map(([x, y]) => V(x, y, 0)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3])));
  b([0.036, 1.58], [0.04, 1.66], [0.042, 1.72], [0.05, 1.8]);
  b([0.05, 1.8], [0.085, 2.1], [0.3, 2.27], [0.56, 2.25]);
  b([0.56, 2.25], [0.86, 2.23], [1.05, 2.0], [1.05, 1.68]);
  b([1.05, 1.68], [1.05, 1.2], [0.63, 0.78], [0.35, 0.23]);
  b([0.35, 0.23], [0.31, 0.15], [0.29, 0.08], [0.285, 0]);
  return path;
}

const DECK = { r: 1.3, top: 0.06, archZ: -0.98, lean: -0.07 };
/** Places that are solid on the photo deck (x, z, w, d), in the piece's own space: only the feet of the arch. */
export const PHOTO_OBSTACLES: [number, number, number, number][] = [[0, DECK.archZ, 0.8, 0.24]];

/** The place for the travel photo: round deck, heart arch with flowers and small lights. k = 1: lights on. */
export function buildPhotoSpot(): Piece { const g = photoSpotSteps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same in small steps. */
export function* photoSpotSteps(): Generator<void, Piece> {
  const g = new THREE.Group();
  const oak = mat("honey"), honey = mat("oak"), white = mat("cream", "satin"), blush = mat("blush"), bulb = lampMat("butter");

  // deck: rounded rim, planks cut to the circle
  const T = DECK.top, R = DECK.r, inner = R - 0.115;
  aim(g, turned([[R, 0], [R, T - 0.026], [R - 0.022, T + 0.002], [inner + 0.012, T], [inner, 0.012]], 52), honey, V(0, 0, 0), UP);
  aim(g, shade(new THREE.CircleGeometry(inner + 0.01, 28).rotateX(-Math.PI / 2)), honey, V(0, 0.014, 0), UP);
  const rows = 10, gap = 0.022, pr = inner - 0.012, pitch = (pr * 2 + gap) / rows;
  for (let i = 0; i < rows; i++) {
    const z0 = -pr + i * pitch, a0 = Math.asin(z0 / pr), a1 = Math.asin(Math.min(1, (z0 + pitch - gap) / pr)), o: P2[] = [], n = i === 0 || i === rows - 1 ? 7 : 3;
    for (let q = 0; q <= n; q++) { const a = a0 + ((a1 - a0) * q) / n; if (Math.cos(a) > 0.02) o.push([Math.cos(a) * pr, Math.sin(a) * pr]); }
    aim(g, lowBoard([...o, ...o.map(([x, z]): P2 => [-x, z]).reverse()], 0.016, T, 0.012), oak, V(0, 0, 0), UP);
  }

  yield;
  // heart arch, leaning back a little
  const arch = new THREE.Group(); arch.position.set(0, T, DECK.archZ); arch.rotation.x = DECK.lean; g.add(arch);
  const side = heartSide(), pts = bendPoints(side, 29, 0.32), rad = (u: number) => 0.028 + 0.026 * Math.min(1, u * 4) + 0.013 * u;
  const tube = cane(pts, rad, 7, [true, false]);
  for (const s of [1, -1]) {
    const m = aim(arch, tube, white, V(0, 0, 0), UP); if (s < 0) m.rotation.y = Math.PI;
    aim(arch, turned([[0.13, 0], [0.13, 0.02], [0.104, 0.04], [0.082, 0.048], [0.066, 0.1]], 14), white, V(s * 0.282, 0, 0), UP);
  }
  aim(arch, ropeWrap(0.076, 0.1, 3, 10), oak, V(0, 1.735, 0), UP, 0, [1.12, 1, 0.7]);

  // points along the arch: u 0 (dip) .. 1 (foot), out = away from the middle of the heart, fwd = towards the camera
  const spot = (s: number, u: number, out: number, fwd: number) => {
    const p = side.getPointAt(u), t = side.getTangentAt(u), n = V(-t.y, t.x, 0);
    return p.addScaledVector(n, out).setZ(fwd).multiply(V(s, 1, 1));
  };
  // small lights
  const lights: Dot[] = [], bulbG = new THREE.SphereGeometry(0.033, 7, 4);
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) {
    const u = 0.12 + i * 0.1; if (s < 0 && u > 0.17 && u < 0.66) continue; if (s > 0 && u > 0.74 && u < 0.91) continue;
    const p = spot(s, u, -0.028, rad(u) + 0.008); aim(arch, bulbG, bulb, p, V(0, 0, 1));
    lights.push({ at: [p.x, p.y, p.z], r: 0.2, power: 0.8, push: 0.05 });
  }

  yield;
  // flowers: a bouquet wrapped round the left shoulder, thinning out into buds and a tendril; a small echo low on the right
  const rose = mat("rose"), butter = mat("butter"), apricot = mat("apricot"), petalW = mat("cream"), deepG = mat("leafDark", "satin"), lightG = mat("pine", "satin");
  // a point at `off` from the middle of the tube, `round` degrees round it: 0 front, 90 outside of the heart, 180 back, -90 inside
  const around = (s: number, u: number, off: number, round: number) => { const a = round * Math.PI / 180; return spot(s, u, off * Math.sin(a), off * Math.cos(a)); };
  // a direction there: away from the tube at `round` degrees, plus some of "along the tube" (towards the foot) and up
  const look = (s: number, u: number, round: number, along = 0, up = 0) => { const a = round * Math.PI / 180, t = side.getTangentAt(u); return V((-t.y * Math.sin(a) + t.x * along) * s, t.x * Math.sin(a) + t.y * along + up, Math.cos(a)).normalize(); };
  const hib = bloomShape({ from: 24, to: 106, width: 47, round: 0.4, pin: 0.09, ruffle: 0.05, });
  const plumW: BloomShape = { from: 26, to: 92, width: 48, round: 0.52, pin: 0.12, twist: 7, spoon: 0.04 }, few: P2[] = [[0.06, 1], [0.42, 3], [0.86, 5], [1, 8]], less: P2[] = [[0.06, 1], [0.42, 3], [0.86, 5], [1, 7]];
  const plumBig = bloomShape({ ...plumW, rows: [[0.06, 1], [0.42, 3], [0.86, 6], [1, 10]] }), plum = bloomShape({ ...plumW, rows: few });
  const half = bloomShape({ from: 8, to: 46, width: 60, round: 0.5, pin: 0.13, twist: 8, rows: less }), plain = bloomShape({ ...plumW, rows: less });
  const cup = calyx(), dot = bead(), small = blossom(), bigLeaf = foldLeaf(), midLeaf = foldLeaf({ fine: false, width: 0.52 }), budG = budShape(), mid = stamen();

  type Shape = ReturnType<typeof bloomShape>;
  const bloom = (f: Shape, at: THREE.Vector3, dir: THREE.Vector3, size: number, spin: number, m: THREE.Material, eye: THREE.Material) => {
    aim(arch, f.petals, m, at, dir, spin, size); aim(arch, f.throat, eye, at, dir, spin, size); aim(arch, cup, lightG, at, dir, spin, size);
  };
  const hibiscus = (at: THREE.Vector3, dir: THREE.Vector3, size: number, spin: number, m: THREE.Material, eye: THREE.Material) => { bloom(hib, at, dir, size, spin, m, eye); aim(arch, mid.stalk, petalW, at, dir, spin, size); aim(arch, mid.head, butter, at, dir, spin, size); };
  const plumeria = (f: Shape, at: THREE.Vector3, dir: THREE.Vector3, size: number, spin: number, m: THREE.Material, eye: THREE.Material) => { bloom(f, at, dir, size, spin, m, eye); aim(arch, dot, apricot, at.clone().addScaledVector(dir, size * 0.12), dir, 0, size * 0.08); };
  const filler = (s: number, u: number, off: number, round: number, r: number, m: THREE.Material, eye: THREE.Material) => { const p = around(s, u, off, round), d = look(s, u, round, 0, 0.15); aim(arch, small, m, p, d, u * 40, r); aim(arch, dot, eye, p.clone().addScaledVector(d, r * 0.05), d, 0, r * 0.26); };
  yield;
  // leaf: grows from the tube along `dir`, its face turned to `face`
  const grow = (g: THREE.BufferGeometry, m: THREE.Material, at: THREE.Vector3, dir: THREE.Vector3, face: THREE.Vector3, len: number) => {
    const x = dir.clone().cross(face).normalize(); aim(arch, g, m, at, UP, 0, len).quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, dir, x.clone().cross(dir)));
  };
  const bud = (at: THREE.Vector3, dir: THREE.Vector3, len: number, m: THREE.Material) => { aim(arch, budG, m, at, dir, 0, len); aim(arch, cup, lightG, at.clone().addScaledVector(dir, len * 0.15), dir, 0, [len * 1.7, len * 0.95, len * 1.7]); };

  hibiscus(around(-1, 0.382, 0.075, 30), look(-1, 0.382, 24, 0, 0.05), 0.28, 0.3, rose, butter);
  hibiscus(around(-1, 0.28, 0.07, 35), look(-1, 0.28, 30, -0.4, 0), 0.225, 1.2, blush, rose);
  plumeria(plumBig, around(-1, 0.478, 0.07, 30), look(-1, 0.478, 26, 0.36, 0), 0.215, 0.4, petalW, butter);
  plumeria(plum, around(-1, 0.331, 0.075, -50), look(-1, 0.331, -40, -0.1, 0), 0.17, 0.2, petalW, butter);
  plumeria(plum, around(-1, 0.432, 0.075, -45), look(-1, 0.432, -38, 0.15, 0), 0.16, 0.8, blush, butter);
  plumeria(plum, around(-1, 0.207, 0.065, 15), look(-1, 0.207, 18, -0.45, 0), 0.15, 0.9, petalW, butter);
  plumeria(plum, around(-1, 0.55, 0.065, 0), look(-1, 0.55, 2, 0.45, 0), 0.145, 0.1, blush, butter);
  plumeria(half, around(-1, 0.43, 0.065, 85), look(-1, 0.43, 72, 0.12, 0), 0.185, 0.2, rose, butter);
  plumeria(plain, around(-1, 0.355, 0.075, 185), look(-1, 0.355, 178, 0, 0.1), 0.18, 0.2, petalW, butter);
  bud(around(-1, 0.158, 0.06, 40), look(-1, 0.158, 50, -0.9, 0), 0.15, blush);
  bud(around(-1, 0.6, 0.055, 35), look(-1, 0.6, 45, 1.1, 0), 0.15, rose);
  for (const [u, off, rd, r, k] of [[0.33, 0.15, 30, 0.066, 0], [0.24, 0.115, -30, 0.064, 0], [0.512, 0.12, -45, 0.062, 0], [0.46, 0.1, 175, 0.066, 1]]) filler(-1, u, off, rd, r, k ? butter : apricot, k ? apricot : butter);
  for (const [u, rd, al, sw, l, k] of [[0.225, 60, -0.75, 80, 0.3, 0], [0.33, 80, 0.12, 85, 0.35, 0], [0.38, 90, 0.35, 95, 0.37, 1], [0.465, 70, 0.05, 88, 0.36, 0], [0.53, 60, 0.7, 80, 0.3, 1], [0.17, 0, -1, 25, 0.24, 1], [0.265, -60, -0.15, -85, 0.31, 0], [0.385, -60, 0.1, -85, 0.35, 0], [0.475, -60, 0.45, -80, 0.31, 1], [0.59, 90, 0.9, 80, 0.25, 0], [0.32, 180, -0.5, 215, 0.3, 1], [0.42, 180, 0.6, 150, 0.31, 0]] as number[][])
    grow(l > 0.33 ? bigLeaf : midLeaf, k ? lightG : deepG, around(-1, u, 0.04, rd), look(-1, u, sw, al, 0), look(-1, u, Math.abs(sw) > 120 ? 180 : 0, 0, 0.35), l);
  // tendril: once round the tube, then a free curl
  const wind = Array.from({ length: 8 }, (_, i) => around(-1, 0.562 + i * 0.0165, rad(0.6) + 0.008 + (i > 6 ? 0.014 : 0), -14 + i * 52)), end = wind[7];
  for (let i = 0; i < 8; i++) { const a = -0.35 - i * 0.8, r = 0.06 - i * 0.0056; wind.push(V(end.x - 0.075 + Math.cos(a) * r, end.y - 0.035 + Math.sin(a) * r, end.z + 0.012 + i * 0.004)); }
  aim(arch, cane(bendPoints(new THREE.CatmullRomCurve3(wind, false, "centripetal"), 17, 0.09), (u) => 0.011 - 0.004 * u, 3, [false, true]), deepG, V(0, 0, 0), UP);

  plumeria(plum, around(1, 0.79, 0.07, 25), look(1, 0.79, 25, -0.1, 0), 0.155, 0.3, blush, butter);
  bud(around(1, 0.842, 0.055, 40), look(1, 0.842, 62, 0.75, 0), 0.15, rose); filler(1, 0.75, 0.085, 0, 0.055, apricot, butter);
  for (const [u, rd, al, sw, l, k] of [[0.765, 60, -0.3, 85, 0.27, 0], [0.815, 60, 0.35, 85, 0.28, 1], [0.8, -60, 0.2, -80, 0.24, 0]] as number[][])
    grow(midLeaf, k ? lightG : deepG, around(1, u, 0.04, rd), look(1, u, sw, al, 0), look(1, u, 0, 0, 0.35), l);

  const glow = softGlow(lights); arch.add(glow); glow.name = "mv-glow";
  yield;
  mergeStatic(g);
  const stand = (name: string, x: number): Anchor => ({ name, at: [x, T, 0.1], facing: 0, pose: "stand", approach: [x, R + 0.3] });
  return piece("photo-spot", g, { label: "拍旅行照", footprint: [R * 2, R * 2], height: 2.64, anchors: [stand("photo-tuan", -0.32), stand("photo-shu", 0.32)] },
    (k, t) => { bulb.emissiveIntensity = k * (1.45 + 0.12 * Math.sin(t * 1.7)); setGlow(glow, k, t); });
}

/* ------------------------------------------------------------------ camera */

/** Toy camera on a wooden tripod; the lens looks towards -Z. animate k = flash 0..1. */
export function buildCamera(): Piece {
  const g = new THREE.Group();
  const cream = mat("cream", "satin"), body = mat("rose", "satin"), dark = mat("charcoal", "satin"), wood = mat("honey"), glass = mat("denim", "gloss"), flash = lampMat("porcelain", "porcelain");
  // tripod
  const hub = V(0, 0.795, 0);
  for (let i = 0; i < 3; i++) {
    const a = Math.PI + (i * Math.PI * 2) / 3, out = V(Math.sin(a), 0, Math.cos(a)), foot = out.clone().multiplyScalar(0.345).setY(0.034), top = hub.clone().addScaledVector(out, 0.052), mid = top.clone().lerp(foot, 0.5), d = foot.clone().sub(top).normalize();
    aim(g, cane([top, mid], () => 0.034, 9, [false, false]), wood, V(0, 0, 0), UP);
    aim(g, cane([mid, foot], (u) => 0.025 - 0.003 * u, 7, [false, false]), wood, V(0, 0, 0), UP);
    aim(g, turned([[0.024, -0.032], [0.042, -0.018], [0.042, 0.026], [0.032, 0.034]], 9), cream, mid, d);
    aim(g, new THREE.SphereGeometry(0.036, 7, 5), dark, foot, UP, 0, [1, 0.94, 1]);
  }
  aim(g, turned([[0, 0.752], [0.06, 0.762], [0.09, 0.794], [0.086, 0.838], [0.04, 0.862], [0.088, 0.88], [0.088, 0.912]], 15), dark, V(0, 0, 0), UP);
  // body: coloured shell, cream top plate, viewfinder hump
  const r4 = (w: number, d: number, r: number, seg = 3) => soften([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], r, seg);
  aim(g, stack(r4(0.47, 0.19, 0.095), [[0.898, 0.034, -0.9], [0.908, 0.008, -0.45], [0.932, 0, 0], [1.078, 0, 0]], false, true), body, V(0, 0, 0), UP);
  aim(g, stack(r4(0.48, 0.2, 0.1), [[1.07, 0.014, -0.7], [1.078, 0, 0], [1.118, 0, 0], [1.14, 0.01, 0.5], [1.148, 0.034, 0.95]]), cream, V(0, 0, 0), UP);
  aim(g, stack(r4(0.18, 0.15, 0.055), [[1.14, 0, 0], [1.17, 0.004, 0.15], [1.188, 0.014, 0.6], [1.194, 0.036, 0.97]]), cream, V(-0.03, 0, 0.002), UP);
  aim(g, stack(r4(0.094, 0.05, 0.02, 2), [[0, 0, 0], [0.02, 0.002, 0.3], [0.025, 0.01, 0.9]]), dark, V(-0.03, 1.16, 0.074), V(0, 0, 1));
  // lens, with two round highlights like a toy eye
  const L = V(-0.03, 1.012, -0.09), fwd = V(0, 0, -1);
  aim(g, turned([[0.126, 0], [0.126, 0.024], [0.104, 0.038]], 24), cream, L, fwd);
  aim(g, turned([[0.106, 0.03], [0.106, 0.094], [0.09, 0.11], [0.075, 0.088]], 24), dark, L, fwd);
  aim(g, turned([[0.079, 0.086], [0.045, 0.103], [0, 0.109]], 20), glass, L, fwd);
  aim(g, button(10), cream, L.clone().add(V(0.03, 0.032, -0.1)), V(0.22, 0.24, -1), 0, [0.02, 0.005, 0.02]);
  aim(g, button(7), cream, L.clone().add(V(-0.03, -0.028, -0.102)), V(-0.22, -0.2, -1), 0, [0.009, 0.003, 0.009]);
  // shutter button
  aim(g, turned([[0.033, 0], [0.033, 0.018], [0.024, 0.029], [0, 0.031]], 11), body, V(-0.175, 1.142, 0), UP);
  // flash
  aim(g, stack(r4(0.13, 0.085, 0.036, 2), [[1.142, 0.012, -0.5], [1.152, 0, 0], [1.222, 0, 0], [1.242, 0.01, 0.6], [1.25, 0.032, 1]]), dark, V(0.142, 0, 0), UP);
  aim(g, stack(r4(0.1, 0.062, 0.024, 2), [[0, 0, 0], [0.009, 0.002, 0.3], [0.014, 0.014, 0.95]]), flash, V(0.142, 1.196, -0.041), fwd);
  // strap: one loose loop on the side, a flat band
  const strap = new THREE.CatmullRomCurve3([V(0.236, 1.06, 0.02), V(0.276, 1.035, 0.03), V(0.292, 0.9, 0.05), V(0.278, 0.79, 0.035), V(0.266, 0.75, 0.0), V(0.272, 0.79, -0.035), V(0.286, 0.9, -0.045), V(0.272, 1.035, -0.03), V(0.236, 1.06, -0.02)]);
  const band = cane(bendPoints(strap, 15, 0.08), () => 0.012, 5, [false, false]); aim(g, band, wood, V(0, 0, 0), UP);

  const burst = softGlow([{ at: [0.142, 1.196, -0.14], r: 0.72, color: "glowWarm", power: 0.85, push: 0.1 }, { at: [0.142, 1.196, -0.14], r: 0.24, color: "porcelain", power: 1.4, push: 0.1 }]); g.add(burst);
  mergeStatic(g);
  return piece("photo-camera", g, { label: "相機", footprint: [0.74, 0.66], height: 1.25, anchors: [{ name: "photographer", at: [0, 0, 0.52], facing: Math.PI, pose: "stand", approach: [0, 0.8] }] },
    (k, t) => { flash.emissiveIntensity = k * 2.4; setGlow(burst, k, t); });
}

/* ------------------------------------------------------------------ boardwalk */

const PATH: P2[] = [[2.6, 10], [2.7, 7.4], [2.1, 4.8], [1.0, 2.8], [0.4, 1.45]];
/** Boards laid along a smooth curve, in place coordinates. `meet`: a round deck the last boards are cut to (default: the photo deck at 0.4, 0.2, when the path ends at it). */
export function buildBoardwalk(o: { path?: P2[]; width?: number; meet?: { at: P2; r: number } | null } = {}): Piece {
  const g = new THREE.Group(), path = o.path ?? PATH, W = o.width ?? 1.5, rnd = seeded(4211), T = 0.045, gap = 0.02;
  const end = path[path.length - 1], deck = o.meet === undefined ? { at: [0.4, 0.2] as P2, r: DECK.r } : o.meet;
  const meet = deck && Math.abs(Math.hypot(end[0] - deck.at[0], end[1] - deck.at[1]) - deck.r) < 0.4 ? { c: deck.at, r: deck.r + gap } : null;
  const curve = new THREE.CatmullRomCurve3(path.map(([x, z]) => V(x, 0, z)), false, "centripetal"), len = curve.getLength();
  // where the middle line reaches the deck; over the last stretch the boards turn to face it squarely
  let stop = len;
  if (meet) { for (let i = 400; i > 0; i--) { const p = curve.getPointAt(i / 400); if (Math.hypot(p.x - meet.c[0], p.z - meet.c[1]) > meet.r) { stop = (len * i) / 400; break; } } }
  const at = (d: number) => {
    const u = Math.min(1, d / len), p = curve.getPointAt(u), t = curve.getTangentAt(u).setY(0).normalize();
    if (meet) t.lerp(V(meet.c[0] - p.x, 0, meet.c[1] - p.z).normalize(), THREE.MathUtils.smoothstep(d, stop - 2.3, stop - 0.1)).normalize();
    return { p, t };
  };
  // joints between boards: position, direction along, direction across (a touch off square)
  const lastJoint = meet ? stop - 0.2 : stop, joints: { p: THREE.Vector3; t: THREE.Vector3; x: THREE.Vector3 }[] = [], steps: number[] = [];
  for (let sum = 0; sum < lastJoint; ) { const w = 0.235 + rnd() * 0.075; steps.push(w); sum += w; }
  const fit = lastJoint / steps.reduce((q, w) => q + w, 0);
  for (let i = 0, d = 0; i <= steps.length; d += (steps[i++] ?? 0) * fit) {
    const { p, t } = at(d), dir = t.clone().applyAxisAngle(UP, i === 0 || i === steps.length ? 0 : (rnd() - 0.5) * 0.03);
    joints.push({ p, t: dir, x: V(-dir.z, 0, dir.x) });
  }
  const tones = [mat("honey"), mat("oak")], corner = (j: (typeof joints)[0], across: number, along: number): P2 => [j.p.x + j.x.x * across + j.t.x * along, j.p.z + j.x.z * across + j.t.z * along];
  let since = 1;
  for (let i = 0; i + 1 < joints.length; i++) {
    const a = joints[i], b = joints[i + 1], l = -W / 2 + (rnd() - 0.5) * 0.07, r = W / 2 + (rnd() - 0.5) * 0.07;
    const dark = since > 1 && rnd() < 0.5; since = dark ? 0 : since + 1;
    aim(g, lowBoard(soften([corner(a, l, gap / 2), corner(a, r, gap / 2), corner(b, r, -gap / 2), corner(b, l, -gap / 2)], 0.034, 2), 0, T, 0.012), tones[dark && i + 2 < joints.length ? 1 : 0], V(0, 0, 0), UP);
  }
  if (meet) {
    // threshold board, cut to the round deck with the same small gap
    const j = joints[joints.length - 1], front: P2[] = [];
    for (let i = 0; i <= 10; i++) {
      const p = corner(j, W * (0.5 - i / 10), 0), ox = p[0] - meet.c[0], oz = p[1] - meet.c[1], h = ox * j.t.x + oz * j.t.z, q = h * h - (ox * ox + oz * oz - meet.r * meet.r), e = q > 0 ? -h - Math.sqrt(q) : 0.4;
      front.push([p[0] + j.t.x * e, p[1] + j.t.z * e]);
    }
    aim(g, lowBoard(soften([corner(j, -W / 2, gap / 2), corner(j, W / 2, gap / 2), ...front], 0.034, 2, [0, 1, 2, 12]), 0, T, 0.012), tones[1], V(0, 0, 0), UP);
  }
  // underneath: a strip of deep shade in the gaps and two bearers
  const strip = (from: number, to: number, y: number, n: number) => {
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= n; i++) { const { p, t } = at(0.06 + ((lastJoint - 0.06) * i) / n); for (const c of [from, to]) pos.push(p.x - t.z * c, y, p.z + t.x * c); if (i < n) { const v = i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
    return geom(pos, null, idx);
  };
  aim(g, shade(strip(-W / 2 + 0.06, W / 2 - 0.06, 0.006, 16)), tones[1], V(0, 0, 0), UP).castShadow = false;
  for (const e of [-1, 1]) aim(g, strip(e * W * 0.33 - 0.05, e * W * 0.33 + 0.05, 0.02, 16), tones[1], V(0, 0, 0), UP).castShadow = false;
  mergeStatic(g);
  return piece("boardwalk", g, { footprint: [0, 0], height: T, anchors: [] });
}

/* ------------------------------------------------------------------ lantern post */

/** Bent timber post with a lantern on a lashed arm (arm towards +X). k = 1: lit. */
export function buildLanternPost(o: { h?: number } = {}): Piece {
  const g = new THREE.Group(), h = o.h ?? 1, wood = mat("honey"), rope = mat("linen"), cap = mat("charcoal", "satin");
  const flame = lampMat("butter"), glass = lampMat("glass", "apricot", { transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.1 });
  const post = new THREE.CatmullRomCurve3([V(0, -0.02, 0), V(-0.022, h * 0.32, 0.006), V(0.004, h * 0.66, 0), V(-0.012, h - 0.035, -0.004)]);
  aim(g, cane(bendPoints(post, 9), (u) => 0.053 - 0.013 * u, 10, [false, true]), wood, V(0, 0, 0), UP);
  const y = h * 0.83, arm = new THREE.CatmullRomCurve3([V(-0.1, y - 0.05, 0.036), V(0.0, y - 0.012, 0.04), V(0.13, y + 0.04, 0.032), V(0.245, y + 0.108, 0.024)]);
  aim(g, cane(bendPoints(arm, 7), (u) => 0.027 - 0.006 * u, 8), wood, V(0, 0, 0), UP);
  aim(g, ropeWrap(0.047, 0.115, 3, 12), rope, V(-0.002, y - 0.012, 0.012), V(-0.03, 1, 0), 0, [1, 1, 1.3]);
  const hook = V(0.212, y + 0.066, 0.026), lamp = new THREE.Group(); lamp.name = "mv-lantern"; lamp.position.copy(hook); g.add(lamp);
  // hanging lantern, y down from the hook
  aim(lamp, new THREE.TorusGeometry(0.038, 0.008, 5, 14), rope, V(0, -0.02, 0), UP);
  aim(lamp, turned([[0, -0.124], [0.084, -0.124], [0.092, -0.108], [0.074, -0.088], [0.032, -0.074], [0.022, -0.06], [0, -0.058]], 18), cap, V(0, 0, 0), UP);
  aim(lamp, turned([[0.064, -0.318], [0.104, -0.29], [0.121, -0.236], [0.114, -0.176], [0.078, -0.12]], 20), glass, V(0, 0, 0), UP).castShadow = false;
  aim(lamp, turned([[0, -0.345], [0.068, -0.343], [0.084, -0.33], [0.082, -0.31], [0.07, -0.302], [0, -0.3]], 18), cap, V(0, 0, 0), UP);
  aim(lamp, turned([[0, -0.3], [0.036, -0.298], [0.052, -0.264], [0.044, -0.222], [0.02, -0.186], [0, -0.174]], 11), flame, V(0, 0, 0), UP);
  const glow = softGlow([{ at: [0, -0.23, 0], r: 0.7, color: "apricot", power: 0.55, push: 0.17 }, { at: [0, -0.23, 0], r: 0.24, color: "butter", power: 0.16, push: 0.17 }]); lamp.add(glow);
  mergeStatic(lamp); mergeStatic(g);
  return piece("lantern-post", g, { footprint: [0.12, 0.12], height: h, anchors: [] }, (k, t) => {
    lamp.rotation.z = Math.sin(t * 1.3) * 0.035; lamp.rotation.x = Math.sin(t * 0.9 + 1) * 0.03;
    const f = k * (1 + 0.05 * Math.sin(t * 7.3) + 0.04 * Math.sin(t * 11.1)); flame.emissiveIntensity = f * 1.05; glass.emissiveIntensity = f * 0.5; setGlow(glow, f, t);
  });
}

/* ------------------------------------------------------------------ string lights */

/** Cable with small bulbs between two points, in place coordinates. k = 1: lit; sways a little. */
export function buildStringLights(o: { from?: P3; to?: P3; sag?: number; n?: number } = {}): Piece {
  const g = new THREE.Group(), A = V(...(o.from ?? [-1.6, 1.9, 0])), B = V(...(o.to ?? [1.6, 1.9, 0])), n = o.n ?? 9, d = B.clone().sub(A), span = d.length(), sag = o.sag ?? span * 0.13;
  const wire = mat("charcoal", "satin"), bulb = lampMat("butter");
  // local frame: x along the chord, y up across it, so the sway turns around the chord
  const x = d.clone().normalize(), z = x.clone().cross(UP).normalize(), y = z.clone().cross(x);
  const hold = new THREE.Group(); hold.name = "mv-hold"; hold.position.copy(A); hold.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); g.add(hold);
  const swing = new THREE.Group(); swing.name = "mv-swing"; hold.add(swing);
  // catenary: find the curve parameter that gives the wanted sag
  let c = span; for (let i = 0; i < 40; i++) c = Math.max(0.02, c * Math.pow((c * (Math.cosh(span / 2 / c) - 1)) / sag, 0.8));
  const drop = (u: number) => sag - c * (Math.cosh(((u - 0.5) * span) / c) - 1), at = (u: number) => V(u * span, -drop(u), 0);
  aim(swing, cane(Array.from({ length: n * 2 + 3 }, (_, i) => at(i / (n * 2 + 2))), () => 0.009, 5), wire, V(0, 0, 0), UP);
  const down = UP.clone().negate().applyQuaternion(hold.quaternion.clone().invert()), dots: Dot[] = [];
  const socket = turned([[0.012, -0.006], [0.021, 0.004], [0.023, 0.034], [0.017, 0.04]], 7), glass = turned([[0.018, 0.034], [0.036, 0.062], [0.04, 0.086], [0.028, 0.112], [0, 0.122]], 9);
  for (let i = 0; i < n; i++) { const p = at((i + 0.5) / n); aim(swing, socket, wire, p, down); aim(swing, glass, bulb, p, down); const q = p.clone().addScaledVector(down, 0.08); dots.push({ at: [q.x, q.y, q.z], r: 0.3, power: 0.8, push: 0.06 }); }
  const glow = softGlow(dots); swing.add(glow); mergeStatic(swing);
  return piece("string-lights", g, { footprint: [0, 0], height: Math.max(A.y, B.y), anchors: [] }, (k, t) => {
    swing.rotation.x = Math.sin(t * 0.8) * 0.06 + Math.sin(t * 1.7 + 1) * 0.02; bulb.emissiveIntensity = k * 1.45; setGlow(glow, k, t);
  });
}
