/* 玄關 entrance hall: shoe cabinet, shoe bench, coat rack, robot vacuum with dock, front door, doormat.
   See the comment over each build function for pivots, parts and anchors. */
import * as THREE from "three";
import { cyl, lathe, mat, mergeStatic, piece, put, rbox, torus, type ColorName, type Piece } from "../shared/kit";
import { clamp01, cloth, disc, leg, lerp, pipe, roundEnds, rprofile, rrect, slab, smooth, sweep, tube, warp, type P2, type P3, atRest } from "./soft";

const TAU = Math.PI * 2;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ---- helpers of this file (guestBath.ts uses loft, ring, reeded too) ---- */
/** Skin over closed rings with the same number of points. Turns itself right side out. */
export function loft(rings: P3[][], cap: [boolean, boolean] = [true, true], deg = 50): THREE.BufferGeometry {
  const n = rings[0]!.length, pos: number[] = [], uv: number[] = [];
  const mid = (r: P3[]): P3 => [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k]!, 0) / n) as P3;
  const tri = (a: P3, b: P3, c: P3) => { pos.push(...a, ...b, ...c); uv.push(0, 0, 1, 0, 0, 1); };
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = rings[i]![j]!, b = rings[i]![(j + 1) % n]!, c = rings[i + 1]![j]!, d = rings[i + 1]![(j + 1) % n]!;
    tri(a, b, c); tri(b, d, c);
  }
  if (cap[0]) { const r = rings[0]!, m = mid(r); for (let j = 0; j < n; j++) tri(m, r[(j + 1) % n]!, r[j]!); }
  if (cap[1]) { const r = rings[rings.length - 1]!, m = mid(r); for (let j = 0; j < n; j++) tri(m, r[j]!, r[(j + 1) % n]!); }
  let vol = 0; const o = mid(rings.flat().slice(0, n));
  for (let i = 0; i < pos.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i, i + 9).map((v, k) => v - o[k % 3]!) as [number, number, number, number, number, number, number, number, number];
    vol += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  if (vol < 0) for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const s = pos[i + 3 + k]!; pos[i + 3 + k] = pos[i + 6 + k]!; pos[i + 6 + k] = s; }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return smooth(g, deg);
}
/** Closed outline in the floor plane at height y: half width w, reaching zf in front and zb behind, widest at zc.
    ef / eb = how square the front / back half is (2 = round, 5 = nearly square). Starts at the front, runs towards +X. */
export function ring(y: number, w: number, zf: number, zb: number, zc = (zf + zb) / 2, n = 12, ef = 2, eb = 2): P3[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, s = Math.sin(a), c = Math.cos(a), e = c >= 0 ? ef : eb, k = Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), -1 / e);
    return [s * k * w, y, zc + c * k * (c >= 0 ? zf - zc : zc - zb)];
  });
}
/** Flat fan that closes a ring, facing up. */
export function lid(r: P3[]): THREE.BufferGeometry {
  const n = r.length, m = [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k]!, 0) / n) as P3, pos: number[] = [];
  for (let j = 0; j < n; j++) { const a = r[j]!, b = r[(j + 1) % n]!, up = (a[2] - m[2]) * (b[0] - m[0]) - (a[0] - m[0]) * (b[2] - m[2]) > 0; pos.push(...m, ...(up ? a : b), ...(up ? b : a)); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(n * 6).fill(0), 2)); g.computeVertexNormals();
  return g;
}
/** Panel with n half-round reeds on its front, w x h, centred, back plane at z = 0, reeds up to `d`. */
export function reeded(w: number, h: number, n: number, d = 0.016, base = 0.008, seg = 4): THREE.BufferGeometry {
  const s = new THREE.Shape(), p = w / n;
  s.moveTo(-w / 2, 0); s.lineTo(-w / 2, -base);
  for (let i = 0; i < n; i++) for (let j = i ? 1 : 0; j <= seg; j++) { const a = (j / seg) * Math.PI; s.lineTo(-w / 2 + p * i + (p / 2) * (1 - Math.cos(a)), -base - Math.sin(a) * (d - base)); }
  s.lineTo(w / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, -h / 2, 0); // shape y becomes -z, so the reeds point to +Z
  return smooth(g, 42);
}
/** Plate with a hole, both rounded rectangles. */
export function frameSlab(w: number, h: number, r: number, bar: number | P2, depth: number, bevel = 0.008, curve = 2, bs = 1): THREE.BufferGeometry {
  const [bx, by] = Array.isArray(bar) ? bar : [bar, bar], s = rrect(w, h, r);
  s.holes.push(new THREE.Path(rrect(w - 2 * bx, h - 2 * by, Math.max(0.004, r - Math.min(bx, by))).getPoints(curve).reverse()));
  return slab(s, depth, bevel, curve, bs);
}
/** Knob / stud / foot plate: round, softened top, no underside. Stands on y = 0. A third of disc()'s triangles. */
export function dot(r: number, h: number, b = 0.003, seg = 12, rTop = r): THREE.BufferGeometry {
  const c = (q: number, y: number): P3[] => Array.from({ length: seg }, (_, i) => [Math.sin((i / seg) * TAU) * q, y, Math.cos((i / seg) * TAU) * q]);
  return loft([c(r, 0), c(rTop, h - b), c(rTop - b * 0.8, h)], [false, true], 60);
}
/** Rounded plate for the face of something: no back. Back plane at z = 0, front at z = d. */
export function plate(w: number, h: number, r: number, d: number, b = 0.004, k = 3): THREE.BufferGeometry {
  const c = (i: number, z: number) => rprofile(w - 2 * i, h - 2 * i, Math.max(0.001, r - i), k).map(([x, y]) => [x, y, z] as P3);
  return loft([c(0, 0), c(0, d - b), c(b, d)], [false, true], 40);
}
/** Simple pointed leaf, folded along its middle, lying along +Z from the origin. */
export function leafGeo(len: number, w: number, fold = 0.25, bend = 0.15): THREE.BufferGeometry {
  const p: P3[] = [], tri: number[] = [], st = [0, 0.3, 0.65, 1], wd = [0.08, 1, 0.8, 0];
  st.forEach((u, i) => { const y = -bend * len * u * u, x = (w / 2) * wd[i]!; p.push([-x, y + x * fold * 2, u * len], [0, y, u * len], [x, y + x * fold * 2, u * len]); });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 1, c = a + 3, d = a + 4; tri.push(a, c, b, b, c, d, a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(), pos = tri.flatMap((i) => p[i]!);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(tri.flatMap(() => [0, 0]), 2)); g.computeVertexNormals();
  return g;
}
/** Copy without zero-area triangles (the poles of a lathe) and without the ones `drop` picks by normal and centre: faces nobody can see. */
export function trim(g: THREE.BufferGeometry, drop: (n: THREE.Vector3, c: THREE.Vector3) => boolean = () => false): THREE.BufferGeometry {
  const s = g.index ? g.toNonIndexed() : g, p = s.attributes.position!, keep: number[] = [], [a, b, c, n, m] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)] as const;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    m.copy(a).add(b).add(c).divideScalar(3); n.copy(b).sub(a).cross(c.sub(a));
    if (n.length() > 1e-9 && !drop(n.normalize(), m)) keep.push(i, i + 1, i + 2);
  }
  const out = new THREE.BufferGeometry();
  for (const [k, q] of Object.entries(s.attributes)) out.setAttribute(k, new THREE.Float32BufferAttribute(keep.flatMap((i) => Array.from({ length: q.itemSize }, (_, j) => q.getComponent(i, j))), q.itemSize));
  return out;
}
/** Rounded rectangle as plain points, counter-clockwise from the bottom left, with its own number of segments per corner.
    r and k run [top left, top right, bottom right, bottom left]; k = 0 leaves a plain corner. */
export function corners(w: number, h: number, r: [number, number, number, number], k: [number, number, number, number]): P2[] {
  const at: [number, number, number][] = [[-1, -1, 3], [1, -1, 2], [1, 1, 1], [-1, 1, 0]];
  return at.flatMap(([sx, sy, q], i) => (k[q]! ? Array.from({ length: k[q]! + 1 }, (_, j): P2 => { const a = (i - 2 + j / k[q]!) * Math.PI / 2; return [sx * (w / 2 - r[q]!) + Math.cos(a) * r[q]!, sy * (h / 2 - r[q]!) + Math.sin(a) * r[q]!]; }) : [[sx * w / 2, sy * h / 2] as P2]));
}
/** slab() for flat boards that counts every edge: `out` and `hole` are points, counter-clockwise; centred in depth, bevel b inside the outline.
    steps = bevel segments in front, backSteps = on the outer edge behind (0 = plain edge). back: "cut" follows the hole, "solid" covers it, "none" leaves the back open.
    The hole's edge is softened in front only. */
export function board(out: P2[], d: number, b: number, o: { hole?: P2[]; steps?: number; backSteps?: number; back?: "cut" | "solid" | "none" } = {}): THREE.BufferGeometry {
  const { hole, steps = 1, backSteps = 1, back = "cut" } = o, pos: number[] = [], tri = (...q: P3[]) => { for (const v of q) pos.push(...v); };
  const inset = (l: P2[], e: number): P2[] => l.map((v, i) => { // moves every edge to its left
    const p = l[(i + l.length - 1) % l.length]!, q = l[(i + 1) % l.length]!, nl = (a: P2, c: P2): P2 => { const x = c[0] - a[0], y = c[1] - a[1], m = Math.hypot(x, y); return [-y / m, x / m]; };
    const n = nl(p, v), t = nl(v, q), f = e / (1 + n[0] * t[0] + n[1] * t[1]); return [v[0] + (n[0] + t[0]) * f, v[1] + (n[1] + t[1]) * f];
  });
  const wall = (l: P2[], rows: [number, number][]) => { // rows [inset, z] from back to front
    const R = rows.map(([e, z]) => inset(l, e).map(([x, y]) => [x, y, z] as P3)), n = l.length;
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < n; j++) { const a = R[i]![j]!, c = R[i]![(j + 1) % n]!, e = R[i + 1]![j]!, f = R[i + 1]![(j + 1) % n]!; tri(a, c, f); tri(a, f, e); }
  };
  const cap = (l: P2[], h: P2[] | undefined, z: number, up: number) => {
    const v2 = (q: P2[]) => q.map(([x, y]) => new THREE.Vector2(x, y)), all = [...l, ...(h ?? [])];
    for (const f of THREE.ShapeUtils.triangulateShape(v2(l), h ? [v2(h)] : [])) {
      const [a, c, e] = f.map((i) => all[i]!) as [P2, P2, P2], ccw = (c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]) > 0, q = [a, c, e].map(([x, y]) => [x, y, z] as P3) as [P3, P3, P3];
      if (ccw === up > 0) tri(...q); else tri(q[0], q[2], q[1]);
    }
  };
  const inn = hole ? [...hole].reverse() : undefined, zf = d / 2, edge = (n: number, s: number) => (b > 0 && n ? Array.from({ length: n + 1 }, (_, i): [number, number] => { const a = (i / n) * Math.PI / 2; return [b * (1 - Math.cos(a)), s * (zf - b + b * Math.sin(a))]; }) : [[0, s * zf] as [number, number]]);
  const front = edge(steps, 1);
  wall(out, [...edge(backSteps, -1).reverse(), ...front]);
  if (inn) wall(inn, [[0, -zf], ...front]);
  cap(inset(out, b), inn && inset(inn, b), zf, 1);
  if (back !== "none") cap(inset(out, backSteps ? b : 0), back === "cut" ? inn : undefined, -zf, -1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  return smooth(g, 32);
}

/* ---- shoes: toe to +Z, sole on y = 0, about 0.22 long ---- */
type ShoeKind = "sneaker" | "heel" | "slipper" | "boot";
const sole = (y0: number, y1: number, w = 0.044, n = 12, top = false) => loft([ring(y0, w * 0.95, 0.109, -0.107, 0.035, n, 2.2, 2.4), ...(n > 10 ? [ring((y0 + y1) / 2, w, 0.112, -0.11, 0.035, n, 2.2, 2.4)] : []), ring(y1, w * 0.98, 0.11, -0.108, 0.035, n, 2.2, 2.4)], [false, top]);
const waist = (g: THREE.BufferGeometry, side: number, deg = 48) => warp(g, (v) => { const k = Math.exp(-(((v.z + 0.03) / 0.045) ** 2)); v.x *= 1 - 0.16 * k; v.x += side * 0.006 * Math.sin((v.z / 0.11) * 1.6); }, deg);
/** Shoe for a shelf behind doors: eight points around the opening, seven below it (one flat facet at the heel, the cabinet's back is right behind it), shaded round. */
function shelfShoe(kind: "sneaker" | "heel" | "boot", color: ColorName, side: number): THREE.Group {
  const g = new THREE.Group(), main = mat(color, "satin"), pale = mat("cream", "satin"), dark = mat("charcoal", "matte");
  // the doubled heel point leaves empty triangles, which trim() takes out
  const L = (y: number, w: number, zf: number, zb: number, zc: number, ef = 2, eb = 2) => { const r = ring(y, w, zf, zb, zc, 24, ef, eb); return [0, 3, 6, 10, 14, 14, 18, 21].map((i) => r[i]!); };
  const R = (y: number, w: number, zf: number, zb: number, zc: number) => ring(y, w, zf, zb, zc, 8), skin = (rows: P3[][]) => loft(rows, [false, false]);
  if (kind === "heel") {
    const lift = (v: THREE.Vector3) => { const u = clamp01((0.045 - v.z) / 0.12); v.y += 0.052 * u * u * (3 - 2 * u); };
    const up = skin([L(0, 0.03, 0.11, -0.1, 0.03, 1.7), L(0.014, 0.037, 0.113, -0.104, 0.03, 1.7), L(0.032, 0.033, 0.085, -0.103, 0.005, 1.8), R(0.046, 0.028, 0.045, -0.1, -0.02), R(0.043, 0.024, 0.04, -0.095, -0.02)]);
    put(g, waist(warp(trim(up), lift), side, 66), main);
    put(g, waist(warp(lid(R(0.036, 0.0275, 0.05, -0.099, -0.02)), lift), side), pale);
    put(g, cyl(0.016, 0.0085, 0.062, 6, true), main, { at: [0, 0.031, -0.088] });
    return g;
  }
  const boot = kind === "boot", top = boot ? 0.16 : 0.092;
  put(g, waist(trim(skin([L(0, 0.0437, 0.109, -0.107, 0.035, 2.2, 2.4), L(0.024, 0.0451, 0.11, -0.108, 0.035, 2.2, 2.4)])), side, 66), pale);
  const inner = R(top - 0.004, 0.029, -0.004, -0.094, -0.045);
  put(g, waist(trim(skin([
    L(0.02, 0.043, 0.105, -0.104, 0.035, 2.2, 2.3), L(0.044, 0.043, 0.1, -0.104, 0.03, 2.2, 2.3), L(0.062, 0.037, 0.072, -0.102, 0.0, 2.1, 2.2), L(0.078, 0.033, 0.022, -0.1, -0.03),
    ...(boot ? [L(0.11, 0.034, -0.002, -0.1, -0.05)] : []), R(top, 0.036, boot ? 0.0 : 0.006, -0.103, -0.045), inner,
  ])), side, 66), main);
  put(g, waist(lid(inner), side), dark);
  return g;
}
/** One shoe. side: -1 left, 1 right. `fine` adds laces and trim. */
function shoe(kind: ShoeKind, color: ColorName, side: number, fine = false): THREE.Group {
  const g = new THREE.Group(), n = fine ? 16 : 10, main = mat(color, "satin"), pale = mat("cream", "satin"), dark = mat("charcoal", "matte");
  if (kind === "slipper") {
    put(g, waist(sole(0, 0.024, 0.047, n, true), side), pale);
    const band = cloth(1, 1, (x, z) => { // strap: x runs around the foot, z along it
      const a = (x + 0.5) * Math.PI, u = z + 0.5, w = lerp(0.052, 0.043, u * u), h = lerp(0.066, 0.034, u);
      return [-Math.cos(a) * w, 0.012 + Math.pow(Math.sin(a), 0.8) * h, lerp(-0.012, 0.09, u) - 0.012 * Math.cos(2 * a) * (1 - u)];
    }, fine ? 10 : 7, 2, 0.009);
    put(g, waist(band, side), main);
    return g;
  }
  if (kind === "heel") {
    const lift = (v: THREE.Vector3) => { const u = clamp01((0.045 - v.z) / 0.12); v.y += 0.052 * u * u * (3 - 2 * u); };
    const up = loft([ring(0, 0.03, 0.11, -0.1, 0.03, n, 1.7, 2), ring(0.014, 0.037, 0.113, -0.104, 0.03, n, 1.7, 2), ring(0.032, 0.033, 0.085, -0.103, 0.005, n, 1.8, 2), ring(0.046, 0.028, 0.045, -0.1, -0.02, n, 2, 2), ring(0.043, 0.024, 0.04, -0.095, -0.02, n, 2, 2)], [true, false]);
    put(g, waist(warp(up, lift), side), main);
    const inn = lid(ring(0.036, 0.0275, 0.05, -0.099, -0.02, n));
    put(g, waist(warp(inn, lift), side), pale);
    put(g, cyl(0.016, 0.0085, 0.062, 8), main, { at: [0, 0.031, -0.088] });
    return g;
  }
  put(g, waist(sole(0, 0.024, 0.046, n), side), pale);
  const top = kind === "boot" ? 0.16 : 0.092;
  const rows: P3[][] = [
    ring(0.02, 0.043, 0.105, -0.104, 0.035, n, 2.2, 2.3), ring(0.044, 0.043, 0.1, -0.104, 0.03, n, 2.2, 2.3), ring(0.062, 0.037, 0.072, -0.102, 0.0, n, 2.1, 2.2),
    ring(0.078, 0.033, 0.022, -0.1, -0.03, n), ...(kind === "boot" ? [ring(0.11, 0.034, -0.002, -0.1, -0.05, n)] : []), ring(top, 0.036, kind === "boot" ? 0.0 : 0.006, -0.103, -0.045, n), ring(top - 0.004, 0.029, -0.004, -0.094, -0.045, n),
  ];
  put(g, waist(loft(rows, [false, false]), side), main);
  put(g, waist(lid(ring(top - 0.012, 0.0335, 0.002, -0.0995, -0.045, n)), side), dark);
  if (fine) {
    for (let i = 0; i < 3; i++) put(g, tube([[-0.022, 0.071 - i * 0.007 + 0.002, 0.024 + i * 0.018], [0, 0.0845 - i * 0.009, 0.022 + i * 0.018], [0.022, 0.071 - i * 0.007 + 0.002, 0.024 + i * 0.018]], 0.0032, { seg: 4, radial: 5 }), pale);
    put(g, waist(loft([ring(0.022, 0.0455, 0.108, -0.106, 0.035, n, 2.2, 2.3), ring(0.034, 0.045, 0.106, -0.106, 0.035, n, 2.2, 2.3)], [false, true]), side), pale);
  }
  return g;
}
/** A pair, side by side, origin between them. */
function pair(kind: ShoeKind, color: ColorName, fine = false, gap = 0.052, shelf = false): THREE.Group {
  const g = new THREE.Group();
  for (const s of [-1, 1]) { const o = shelf && kind !== "slipper" ? shelfShoe(kind, color, s) : shoe(kind, color, s, fine); o.position.x = s * gap; o.rotation.y = s * 0.05; g.add(o); }
  return g;
}

/** 鞋櫃. Children "mv-door-l" and "mv-door-r": pivots on the outer front edges; k opens both to 1.75 rad.
    "mv-shoes" holds the shelves with four pairs a side and is only drawn while the doors are open.
    Middle bay is an open arch with the couple's slippers. Branch reaches y = 1.42; the solid top is at 0.92. */
export function buildShoeCabinet(): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), pale = mat("cream", "satin"), brass = mat("brass", "metal"), dark = mat("charcoal", "matte"), sage = mat("sage", "satin");
  const W = 1.5, y0 = 0.15, H = 0.77, cy = y0 + H / 2, th = 0.034, zF = 0.185, D = 0.375, bay = 0.505, iw = W - 2 * th, ih = H - 2 * th;
  put(g, board(corners(W, H, [0.085, 0.085, 0.085, 0.085], [6, 6, 5, 5]), D, 0.012, { hole: corners(iw, ih, [0.052, 0.052, 0.052, 0.052], [3, 3, 3, 3]), back: "solid" }), wood, { at: [0, cy, zF - D / 2] });
  put(g, new THREE.PlaneGeometry(iw + 0.02, ih + 0.02), pale, { at: [0, cy, zF - D + 0.018] });
  for (const s of [-1, 1]) for (const z of [-1, 1]) put(g, trim(leg(y0 + 0.01, 0.027, 0.015, s * 0.035, z * 0.02, 10), (n) => Math.abs(n.y) > 0.95), wood, { at: [s * (W / 2 - 0.13), 0, zF - D / 2 + z * 0.115] });
  put(g, trim(rbox(W - 0.24, 0.03, 0.02, 0.008, 1), (n) => n.y > 0.1 || Math.abs(n.x) > 0.3), wood, { at: [0, y0 - 0.012, zF - D / 2 + 0.115] });
  // dividers and the arched niche in the middle
  const mid = iw - 2 * bay, xd = mid / 2, ends = (n: THREE.Vector3) => !!n.x || n.z < 0; // ends and back of a shelf touch the cabinet
  for (const s of [-1, 1]) put(g, trim(new THREE.BoxGeometry(0.02, ih, D - 0.03), (n) => !n.x), wood, { at: [s * xd, cy, zF - D / 2 - 0.005] });
  const aw = mid - 0.05, r = aw / 2, yb = -ih / 2 + 0.03, ya = ih / 2 - 0.035 - r;
  const arch: P2[] = [[-r, yb], [r, yb], ...Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * Math.PI) * r, ya + Math.sin((i / 12) * Math.PI) * r] as P2)];
  put(g, board(corners(mid + 0.02, ih, [0, 0, 0, 0], [0, 0, 0, 0]), 0.024, 0.007, { hole: arch, backSteps: 0 }), wood, { at: [0, cy, zF - 0.02] });
  put(g, trim(new THREE.BoxGeometry(mid, 0.018, D - 0.06), ends), wood, { at: [0, cy - ih / 2 + 0.02, zF - D / 2 - 0.02] });
  put(g, trim(new THREE.BoxGeometry(mid - 0.02, 0.016, D - 0.07), ends), wood, { at: [0, cy - 0.015, zF - D / 2 - 0.02] });
  const slip = (c: ColorName, y: number) => { const p = pair("slipper", c); p.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry = trim(o.geometry, (n) => n.z < -0.75); }); p.position.set(0, y, 0.035); g.add(p); };
  slip("sage", cy - ih / 2 + 0.03); slip("rose", cy - 0.006);
  // sloping shelves with shoes, toes to the front
  const rows: [ShoeKind, ColorName][][] = [[["sneaker", "rose"], ["boot", "charcoal"]], [["heel", "rose"], ["sneaker", "sage"]], [["heel", "charcoal"], ["sneaker", "cream"]], [["boot", "sage"], ["sneaker", "charcoal"]]];
  const inside = new THREE.Group(); inside.name = "mv-shoes"; g.add(inside);
  let q = 0;
  for (const s of [-1, 1]) for (const lv of [0, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * (xd + bay / 2 + 0.004), cy - ih / 2 + 0.066 + lv * 0.335, -0.012); sh.rotation.x = 0.2; inside.add(sh);
    put(sh, trim(new THREE.BoxGeometry(bay - 0.02, 0.014, 0.32), ends), wood, { at: [0, -0.007, 0] });
    put(sh, cyl(0.007, 0.007, bay - 0.024, 6, true), brass, { at: [0, 0.014, 0.146], rot: [0, 0, Math.PI / 2] });
    rows[q++]!.forEach(([k, c], i) => { const p = pair(k, c, false, 0.052, true); p.position.set((i - 0.5) * 0.232, 0, 0.022); sh.add(p); });
  }
  mergeStatic(inside);
  // doors
  const doors = [-1, 1].map((s) => {
    const d = new THREE.Group(), dw = bay - 0.004, dh = ih - 0.012; d.name = s < 0 ? "mv-door-l" : "mv-door-r";
    d.position.set(s * (iw / 2 - 0.004), cy, zF); g.add(d);
    const c = -s * dw / 2, o = s < 0, rim = o ? corners(dw, dh, [0.048, 0.012, 0.012, 0.048], [4, 1, 1, 4]) : corners(dw, dh, [0.012, 0.048, 0.048, 0.012], [1, 4, 4, 1]);
    put(d, board(rim, 0.024, 0.006, { hole: corners(dw - 0.084, dh - 0.084, [0.012, 0.012, 0.012, 0.012], [1, 1, 1, 1]) }), wood, { at: [c, 0, -0.012] });
    put(d, trim(reeded(dw - 0.08, dh - 0.08, 11, 0.016, 0.006), (n, m) => n.z < 0.01 || m.z < 0.0061), pale, { at: [c, 0, -0.022] }); // reeds in front, a plain sheet behind
    put(d, new THREE.PlaneGeometry(dw - 0.08, dh - 0.08), pale, { at: [c, 0, -0.024 + 0.0005], rot: [0, Math.PI, 0] });
    put(d, caps2(0.009, 0.12), brass, { at: [-s * (dw - 0.022), 0.02, 0.018] });
    for (const y of [-0.045, 0.045]) put(d, cyl(0.004, 0.004, 0.02, 6, true), brass, { at: [-s * (dw - 0.022), 0.02 + y, 0.008], rot: [Math.PI / 2, 0, 0] });
    mergeStatic(d);
    return d;
  });
  // on top: key bowl, vase with a branch
  const top = y0 + H;
  put(g, trim(lathe([[0.05, 0], [0.058, 0.006], [0.088, 0.036], [0.092, 0.042], [0.086, 0.042], [0.05, 0.014], [0, 0.01]], 18)), pale, { at: [-0.46, top, 0.02] });
  put(g, torus(0.019, 0.0034, 3, 14), brass, { at: [-0.47, top + 0.028, 0.035], rot: [1.25, 0, 0.3] });
  for (const [a, x] of [[0.5, -0.445], [1.2, -0.452]] as const) put(g, keyGeo(), brass, { at: [x, top + 0.029, 0.012], rot: [-Math.PI / 2 + 0.12, 0, a] });
  const vx = 0.46;
  put(g, trim(lathe([[0.044, 0], [0.0615, 0.018], [0.0715, 0.05], [0.0695, 0.083], [0.056, 0.115], [0.033, 0.144], [0.026, 0.163], [0.035, 0.185], [0.027, 0.183], [0, 0.165]], 16)), dark, { at: [vx, top, -0.02] });
  const stem = [[V(0, 0.15, 0), V(-0.02, 0.27, 0.0), V(-0.075, 0.38, 0.02), V(-0.17, 0.47, 0.02)], [V(0, 0.15, 0), V(0.02, 0.26, 0.01), V(0.07, 0.35, 0.03), V(0.13, 0.41, 0.05)]];
  stem.forEach((pts, si) => {
    const cv = new THREE.CatmullRomCurve3(pts), cnt = si ? 4 : 6;
    put(g, tube(pts.map((p) => p.toArray() as P3), 0.005, { seg: 7, radial: 3 }), dark, { at: [vx, top, -0.02] });
    for (let i = 0; i < cnt; i++) for (const s of [-1, 1]) {
      const u = lerp(0.42, 0.97, i / (cnt - 1)), p = cv.getPoint(u), lf = put(g, sprig(lerp(0.085, 0.06, u)), sage, { at: [vx + p.x, top + p.y, -0.02 + p.z] });
      const t = cv.getTangent(u), out = V(-t.y * s, t.x * s, 0.35 * (i % 2 ? 1 : -0.6)).add(t.multiplyScalar(0.7)).normalize();
      lf.quaternion.setFromUnitVectors(V(0, 0, 1), out); lf.rotateZ(s * 0.6 + i * 0.4);
    }
  });
  mergeStatic(g);
  return atRest(piece("shoeCabinet", g, {
    label: "鞋櫃", footprint: [1.5, 0.4], height: 0.92,
    anchors: [{ name: "use", at: [0, 0, 0.66], facing: Math.PI, pose: "stand", approach: [0, 0.66] }],
  }, (k) => { inside.visible = k > 0.005; doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * k * 1.75; }); }));
}
/** Slim upright handle with round ends. */
const caps2 = (r: number, h: number) => trim(lathe([[0, -h / 2], [r * 0.7, -h / 2 + r * 0.3], [r, -h / 2 + r], [r, h / 2 - r], [r * 0.7, h / 2 - r * 0.3], [0, h / 2]], 8));
/** leafGeo(len, 0.042, 0.2, 0.25) with a pointed base: a third fewer faces. */
const sprig = (len: number) => trim(warp(leafGeo(len, 0.042, 0.2, 0.25), (v) => { if (v.z < 1e-6) v.set(0, 0, 0); }, 1));
/** A little flat key along +Y, open underneath. */
function keyGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape(); s.absarc(0, 0, 0.012, -1.25, Math.PI + 1.25, false); s.lineTo(-0.0038, -0.05); s.lineTo(0.0075, -0.05); s.lineTo(0.0075, -0.043); s.lineTo(0.0038, -0.04); s.lineTo(0.0038, -0.011);
  const h = new THREE.Path(); h.absarc(0, 0.003, 0.005, 0, TAU, true); s.holes.push(h);
  return trim(slab(s, 0.004, 0, 3), (n) => n.z < -0.9);
}

/** Bench by the door. Seat top 0.40. Slippers and a basket on the slatted lower shelf. */
export function buildShoeBench(): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), soft = mat("sage", "fabric");
  const W = 1.0, D = 0.36;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, leg(0.31, 0.023, 0.015, sx * 0.03, sz * 0.012), wood, { at: [sx * 0.435, 0, sz * 0.135] });
  put(g, slab(rrect(W, D, 0.07), 0.03, 0.01, 3, 2), wood, { at: [0, 0.315, 0], rot: [-Math.PI / 2, 0, 0] });
  // cushion: thick, softly crowned, piped along both edges
  const plan = (inset: number, y: number) => rprofile(W - 0.03 - 2 * inset, D - 0.02 - 2 * inset, Math.max(0.02, 0.085 - inset * 0.6), 5).map(([x, z]) => [x, y, z] as P3);
  put(g, loft([plan(0.012, 0.329), plan(0.002, 0.336), plan(0, 0.365), plan(0.002, 0.388), plan(0.014, 0.4), plan(0.04, 0.4075), plan(0.09, 0.4125), plan(0.15, 0.414)], [false, true], 70), soft);
  for (const y of [0.339, 0.389]) { const l = plan(-0.0005, y); put(g, tube(l, 0.0042, { closed: true, seg: 32, radial: 4, tension: 0.3 }), mat("cream", "satin"), { shadow: false }); }
  // lower shelf: rails with round slats
  for (const s of [-1, 1]) put(g, cyl(0.01, 0.01, 0.26, 8), wood, { at: [s * 0.447, 0.115, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 5; i++) put(g, cyl(0.0085, 0.0085, 0.9, 7), wood, { at: [0, 0.12, (i - 2) * 0.052], rot: [0, 0, Math.PI / 2] });
  for (const [c, x, r] of [["rose", -0.3, 0.08], ["sage", -0.07, -0.1]] as const) { const p = pair("slipper", c); p.position.set(x, 0.128, 0.03); p.rotation.y = r; g.add(p); }
  const b = basket(0.115, 0.125); b.position.set(0.25, 0.128, 0); b.scale.set(1.1, 1, 0.98); g.add(b);
  mergeStatic(g);
  return piece("shoeBench", g, {
    footprint: [W, D], height: 0.42,
    anchors: [{ name: "seat", at: [0, 0.4, 0.03], facing: 0, pose: "sit", approach: [0, 0.6] }],
  });
}
/** Round basket of fine coils with two loop handles and a scarf peeping out. */
function basket(r: number, h: number): THREE.Group {
  const g = new THREE.Group(), rows = 7, pts: P2[] = [[0, 0], [r * 0.8, 0]], straw = mat("sand", "fabric");
  for (let i = 0; i < rows; i++) { const y = ((i + 0.5) / rows) * h, rr = r * (0.84 + 0.16 * Math.pow((i + 1) / rows, 0.7)); pts.push([rr, y], [rr - 0.0035, y + (h / rows) * 0.5]); }
  pts.push([r - 0.002, h + 0.004], [r - 0.012, h + 0.003], [r - 0.018, h * 0.6], [0, h * 0.6]);
  put(g, smooth(lathe(pts, 16), 60), straw);
  for (const s of [-1, 1]) put(g, tube([[s * (r - 0.003), h * 0.78, -0.034], [s * (r + 0.012), h * 1.06, -0.026], [s * (r + 0.015), h * 1.14, 0], [s * (r + 0.012), h * 1.06, 0.026], [s * (r - 0.003), h * 0.78, 0.034]], 0.0055, { seg: 10, radial: 5 }), straw);
  put(g, warp(disc(r * 0.82, 0.05, 0.024, 16, r * 0.82, 2), (v) => { v.y += Math.sin(v.x * 50) * 0.009 + Math.cos(v.z * 42 + 1) * 0.008; }), mat("rose", "satin"), { at: [0, h - 0.02, 0] });
  return g;
}

/** Coat rack, wall piece: back at z = 0, origin at the panel's lower edge (hang it at about y = 1.3).
    Things hang down to y = -0.68, out to z = 0.16. */
export function buildCoatRack(): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), coatM = mat("denim", "fabric"), pale = mat("linen", "fabric"), rose = mat("rose", "satin"), dark = mat("charcoal", "matte");
  put(g, plate(1.18, 0.13, 0.05, 0.026, 0.008, 6), wood, { at: [0, 0.065, 0] });
  const pegs = [-0.475, -0.17, 0.215, 0.46], py = 0.06;
  for (const x of pegs) put(g, lathe([[0.012, 0], [0.009, 0.055], [0.0155, 0.067], [0.018, 0.077], [0.0135, 0.087], [0, 0.09]], 10), wood, { at: [x, py, 0.024], rot: [Math.PI / 2 - 0.3, 0, 0] });
  // umbrella, hooked over its peg
  {
    const u = new THREE.Group(); u.position.set(pegs[0]! - 0.03, py + 0.0245, 0.062); u.rotation.z = 0.02; g.add(u);
    put(u, pipe([[0.056, -0.05, 0], [0.056, 0.012, 0], [0, 0.012, 0], [0, -0.68, 0]], 0.0085, 0.034, 8, 6), wood);
    const rings: P3[][] = [], N = 20;
    for (const [y, r, d] of [[-0.21, 0.013, 0], [-0.215, 0.036, 0.34], [-0.3, 0.036, 0.3], [-0.45, 0.028, 0.28], [-0.6, 0.014, 0.2], [-0.645, 0.009, 0]] as const)
      rings.push(Array.from({ length: N }, (_, i) => { const a = (i / N) * TAU + y * 5, rr = r * (1 - d * (i % 2)); return [Math.cos(a) * rr, y, Math.sin(a) * rr]; }));
    put(u, loft(rings, [true, true], 25), rose);
    put(u, torus(0.031, 0.0065, 6, 16), dark, { at: [0, -0.36, 0], rot: [Math.PI / 2, 0, 0] });
    put(u, cyl(0.006, 0.003, 0.05, 8), dark, { at: [0, -0.69, 0] });
  }
  g.add(at(coat(coatM, pale, dark), [pegs[1]!, py - 0.012, 0.075]));
  // tote bag
  {
    const t = new THREE.Group(); t.position.set(pegs[2]!, py, 0.062); t.rotation.z = -0.03; g.add(t);
    const box = (y: number, w: number, d: number, z = 0) => rprofile(w, d, d * 0.42, 3).map(([x, q]) => [x, y, z + q] as P3);
    put(t, loft([box(-0.565, 0.2, 0.03), box(-0.56, 0.235, 0.06), box(-0.47, 0.255, 0.085, 0.006), box(-0.36, 0.25, 0.06), box(-0.28, 0.246, 0.032), box(-0.283, 0.236, 0.022), box(-0.3, 0.23, 0.018)], [true, false], 55), pale);
    put(t, loft([box(-0.298, 0.236, 0.022), box(-0.299, 0.1, 0.01)], [false, true]), dark);
    for (const z of [-1, 1]) put(t, sweep([[0.01, 0.0025], [-0.01, 0.0025], [-0.01, -0.0025], [0.01, -0.0025]], new THREE.CatmullRomCurve3([V(-0.07, -0.33, z * 0.02), V(-0.064, -0.24, z * 0.016), V(-0.03, -0.06, z * 0.008), V(0, 0.012, z * 0.006), V(0.03, -0.06, z * 0.008), V(0.064, -0.24, z * 0.016), V(0.07, -0.33, z * 0.02)]).getPoints(14), undefined, V(0, 0, 1)), pale);
    // a small cat face, for libie
    put(t, slab(catFace(0.056), 0.008, 0.002, 6, 1), rose, { at: [0, -0.45, 0.046], rot: [-0.06, 0, 0] });
    for (const s of [-1, 1]) put(t, dot(0.0062, 0.004, 0.0015, 8), dark, { at: [s * 0.022, -0.445, 0.0487], rot: [Math.PI / 2 - 0.06, 0, 0], shadow: false });
  }
  // straw hat
  const hat = new THREE.Group(); hat.position.set(pegs[3]!, py - 0.018, 0.044); hat.rotation.set(0.12, 0, 0); g.add(hat);
  put(hat, warp(lathe([[0.158, 0.008], [0.162, 0.012], [0.158, 0.016], [0.12, 0.012], [0.088, 0.012], [0.084, 0.02], [0.08, 0.055], [0.07, 0.078], [0.045, 0.087], [0, 0.084]], 24), (v) => { const r = Math.hypot(v.x, v.z); if (r > 0.1) v.y += (r - 0.1) * 0.22 * Math.sin(Math.atan2(v.z, v.x) * 2 + 0.6); }), pale, { rot: [Math.PI / 2, 0, 0] });
  put(hat, cyl(0.0835, 0.0875, 0.024, 26, true), rose, { at: [0, 0, 0.028], rot: [Math.PI / 2, 0, 0] });
  mergeStatic(g);
  return piece("coatRack", g, { footprint: [0, 0], height: 0.13, mount: "wall", anchors: [] });
}
const at = <T extends THREE.Object3D>(o: T, p: P3): T => { o.position.set(...p); return o; };
/** Cat head outline with two ears, about 2r wide. */
function catFace(r: number): THREE.Shape {
  const s = new THREE.Shape(), P = (a: number): P2 => [Math.cos(a) * r * 1.08, Math.sin(a) * r * 0.8];
  s.moveTo(...P(0.42)); s.lineTo(r * 0.88, r * 1.02); s.lineTo(r * 0.76, r * 1.06); s.lineTo(...P(1.2));
  s.lineTo(...P(Math.PI - 1.2)); s.lineTo(-r * 0.76, r * 1.06); s.lineTo(-r * 0.88, r * 1.02); s.lineTo(...P(Math.PI - 0.42));
  for (let i = 1; i < 14; i++) s.lineTo(...P(lerp(Math.PI - 0.42, TAU + 0.42, i / 14)));
  s.closePath();
  return s;
}
/** Hanging coat; origin = the loop at the neck, back about 0.05 behind it. */
function coat(m: THREE.Material, lining: THREE.Material, dark: THREE.Material): THREE.Group {
  const g = new THREE.Group(), N = 26;
  const st: [number, number, number, number][] = [[-0.61, 0.185, 0.056, 1], [-0.605, 0.192, 0.062, 1], [-0.45, 0.172, 0.056, 0.7], [-0.32, 0.158, 0.05, 0.3], [-0.2, 0.158, 0.052, 0], [-0.12, 0.158, 0.046, 0], [-0.07, 0.125, 0.038, 0], [-0.035, 0.07, 0.03, 0], [-0.02, 0.05, 0.026, 0]];
  const row = ([y, w, d, f]: (typeof st)[number], grow = 0): P3[] => Array.from({ length: N }, (_, i) => {
    const a = (i / N) * TAU, c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.abs(c) ** 2.6 + Math.abs(s) ** 2.6, -1 / 2.6);
    return [c * k * (w + grow), y, s * k * (d + grow) + f * 0.011 * Math.sin(a * 6 + 0.8) * (s > 0 ? 1 : 0.3)];
  });
  put(g, loft(st.map((r) => row(r)), [true, true], 60), m);
  const zAt = (y: number) => { let i = 0; while (i < st.length - 2 && st[i + 1]![0] < y) i++; const a = st[i]!, b = st[i + 1]!; return lerp(a[2], b[2], clamp01((y - a[0]) / (b[0] - a[0]))); };
  // front edge: one side laps over the other
  put(g, cloth(0.05, 0.47, (x, z) => { const y = -0.365 - z; return [x + 0.004, y, zAt(y) + 0.011 - Math.abs(x) * 0.12]; }, 2, 8, 0.012), m);
  for (let i = 0; i < 3; i++) put(g, dot(0.0115, 0.008, 0.003, 10), lining, { at: [0.004, -0.2 - i * 0.095, zAt(-0.2 - i * 0.095) + 0.0095], rot: [Math.PI / 2, 0, 0] });
  // lapels and collar
  for (const s of [-1, 1]) {
    const l = new THREE.Shape(); ([[0.004, -0.13], [0.052, -0.052], [0.078, -0.034], [0.066, 0.006], [0.036, 0.018], [0.02, -0.02]] as P2[]).forEach(([x, y], i) => (i ? l.lineTo(x * s, y) : l.moveTo(x * s, y))); l.closePath();
    put(g, warp(slab(l, 0.012, 0.004, 1, 1), (v) => { v.z += zAt(Math.min(-0.02, v.y - 0.02)) + 0.01 - Math.abs(v.x) * 0.16; }), m, { at: [0, -0.022, 0] });
    // sleeve with a turned cuff
    const c = new THREE.CatmullRomCurve3([V(s * 0.09, -0.088, 0), V(s * 0.15, -0.122, 0.002), V(s * 0.184, -0.25, 0.006), V(s * 0.196, -0.42, 0.018)]);
    const oval = Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * TAU) * 0.041, Math.sin((i / 10) * TAU) * 0.047] as P2);
    put(g, sweep(oval, c.getPoints(9), (u) => (u < 0.3 ? lerp(0.5, 1, Math.sin((u / 0.3) * Math.PI / 2)) : lerp(1, 0.86, (u - 0.3) / 0.7)), V(0, 0, 1)), m);
    put(g, sweep(oval, c.getPoints(20).slice(17), () => 0.98, V(0, 0, 1)), m);
    put(g, sweep(oval, [V(s * 0.196, -0.42, 0.018), V(s * 0.1962, -0.424, 0.0182)], () => 0.78, V(0, 0, 1)), dark);
    // pocket flap
    put(g, plate(0.072, 0.03, 0.009, 0.01, 0.004, 1), m, { at: [s * 0.088, -0.385, zAt(-0.385) - 0.002], rot: [0, s * 0.32, -s * 0.06] });
  }
  put(g, sweep(rprofile(0.012, 0.04, 0.005, 2), Array.from({ length: 11 }, (_, i) => { const a = lerp(-2.6, 2.6, i / 10) - Math.PI / 2; return V(Math.cos(a) * 0.05, -0.008 + Math.sin(a) * -0.006, Math.sin(a) * 0.03); }), roundEnds(0.1), V(0, 1, 0)), m);
  return g;
}

/** Robot vacuum: radius 0.2, front = +Z, origin on the floor under its centre. No label: tapping it opens the remote.
    userData.parts = { brush(angle): turns the side brush "mv-brush"; light(on): status ring glows or is dim }.
    animate(k, t): k > 0 = cleaning, spins the brush and lights the ring. */
export function buildVacuum(): Piece {
  const g = new THREE.Group(), pale = mat("cream", "satin"), dark = mat("charcoal", "satin"), hot = mat("apricot", "satin"), steel = mat("steel", "metal");
  const R = 0.2, H = 0.09;
  put(g, cyl(0.187, 0.165, 0.028, 24, true), dark, { at: [0, 0.026, 0] });
  // shell with a soft shoulder and a recessed top plate
  put(g, lathe([[0.15, 0.022], [0.19, 0.024], [0.195, 0.032], [0.195, 0.066], [0.191, 0.077], [0.181, 0.0855], [0.166, H], [0.159, H], [0.1575, H - 0.006], [0.151, H - 0.006], [0.1495, H], [0, H + 0.001]], 36), pale);
  put(g, new THREE.RingGeometry(0.1495, 0.159, 36, 1), dark, { at: [0, H - 0.0045, 0], rot: [-Math.PI / 2, 0, 0], shadow: false });
  // bumper: wraps the front half, a touch proud of the shell
  const arc = Array.from({ length: 23 }, (_, i) => { const a = lerp(-1.62, 1.62, i / 22); return V(Math.sin(a) * (R - 0.005), 0.047, Math.cos(a) * (R - 0.005)); });
  put(g, sweep(rprofile(0.014, 0.046, 0.006, 1), arc, (u) => [roundEnds(0.02)(u), lerp(0.72, 1, roundEnds(0.05)(u))], V(0, 1, 0)), dark);
  // two little lenses on the bumper: it has a face when it drives towards you
  for (const s of [-1, 1]) put(g, dot(0.0105, 0.006, 0.003, 12), pale, { at: [Math.sin(s * 0.21) * (R + 0.0005), 0.051, Math.cos(s * 0.21) * (R + 0.0005)], rot: [Math.PI / 2, 0, -s * 0.21], shadow: false });
  // lidar turret with a slot
  const tz = -0.055;
  put(g, dot(0.059, 0.011, 0.004, 28, 0.056), pale, { at: [0, H, tz] });
  put(g, cyl(0.045, 0.045, 0.02, 24), dark, { at: [0, H + 0.016, tz] });
  put(g, lathe([[0.044, 0], [0.051, 0.001], [0.052, 0.006], [0.048, 0.012], [0.04, 0.0145], [0, 0.0155]], 28), hot, { at: [0, H + 0.021, tz] });
  // front key with the status ring around it
  const glow = mat("glowCool", "glow").clone(); glow.name = "vacuum-light";
  const ringM = put(g, torus(0.0245, 0.0035, 5, 24), glow, { at: [0, H + 0.0025, 0.075], rot: [Math.PI / 2, 0, 0], shadow: false }); ringM.name = "mv-light"; // stays its own mesh
  put(g, dot(0.02, 0.0065, 0.0025, 20), hot, { at: [0, H, 0.075] });
  // paw mark: four toes and a pad, a joke for the cat
  for (const [x, z, r] of [[0.095, 0.05, 0.0135], [0.0765, 0.0365, 0.0065], [0.088, 0.0275, 0.007], [0.102, 0.0275, 0.007], [0.1135, 0.0365, 0.0065]] as const) put(g, dot(r, 0.003, 0.0015, r > 0.01 ? 14 : 9), hot, { at: [x, H, z], shadow: false });
  // wheels
  for (const s of [-1, 1]) put(g, cyl(0.026, 0.026, 0.02, 14), dark, { at: [s * 0.11, 0.026, -0.01], rot: [0, 0, Math.PI / 2] });
  put(g, cyl(0.012, 0.012, 0.014, 10), steel, { at: [0, 0.012, 0.12], rot: [0, 0, Math.PI / 2] });
  // side brush: three soft arms that reach out past the shell
  const br = new THREE.Group(); br.name = "mv-brush"; br.position.set(0.128, 0.0135, 0.128); g.add(br);
  put(br, disc(0.016, 0.012, 0.004, 12, 0.013, 1), hot);
  for (let i = 0; i < 3; i++) put(br, loft([0, 0.4, 0.75, 1].map((u) => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as P2[]).map(([x, y]) => [x * lerp(0.004, 0.0105, u) + 0.015 * u * u, y * 0.0022 - 0.006 * u, (u - 0.5) * 0.066] as P3)), [true, true], 30), hot, { at: [Math.sin(i * TAU / 3) * 0.044, 0, Math.cos(i * TAU / 3) * 0.044], rot: [0, i * TAU / 3, 0] });
  mergeStatic(br); mergeStatic(g);
  const parts = {
    brush: (a: number) => { br.rotation.y = a; },
    light: (on: boolean | number) => { glow.emissiveIntensity = 0.08 + 1.4 * Number(on); },
  };
  parts.light(false);
  const p = piece("robotVacuum", g, { footprint: [0.4, 0.4], height: 0.125, anchors: [] }, (k, t) => { parts.brush(k > 0.02 ? t * 11 : 0); parts.light(k > 0.02 ? 0.65 + 0.35 * Math.sin(t * 3) : 0); });
  p.userData.parts = parts;
  return p;
}

/** Self-emptying dock, back to the wall. Anchor "parked" is where the vacuum's origin goes, facing 0: it backs in and
    looks out into the room, so it drives straight off. It turns around at the approach spot. With the vacuum parked the two reach z = 0.37. */
export function buildVacuumDock(): Piece {
  const g = new THREE.Group(), pale = mat("cream", "satin"), dark = mat("charcoal", "satin"), hot = mat("apricot", "satin");
  const W = 0.36, D = 0.17, zb = -0.15, zc = zb + D / 2;
  // tower: one soft block with an arched garage at the foot
  const t = new THREE.Shape(), a0 = 0.142, ar = 0.05, tr = 0.075, TH = 0.46, arcPts = (cx: number, cy: number, r: number, from: number, to: number, n = 6) => { for (let i = 0; i <= n; i++) { const a = lerp(from, to, i / n); t.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } };
  t.moveTo(-W / 2, 0); t.lineTo(-W / 2 + 0.03, 0); arcPts(-W / 2 + 0.03 + ar, a0 - ar, ar, Math.PI, Math.PI / 2, 5); arcPts(W / 2 - 0.03 - ar, a0 - ar, ar, Math.PI / 2, 0, 5); t.lineTo(W / 2 - 0.03, 0); t.lineTo(W / 2, 0);
  arcPts(W / 2 - tr, TH - tr, tr, 0, Math.PI / 2); arcPts(-W / 2 + tr, TH - tr, tr, Math.PI / 2, Math.PI);
  put(g, slab(t, D, 0.022, 5, 3), pale, { at: [0, 0, zc] });
  put(g, new THREE.BoxGeometry(W - 0.03, 0.15, 0.02), dark, { at: [0, 0.075, zb + 0.02] });
  // lid seam, dust window, light bar
  put(g, sweep([[0.002, 0.003], [-0.002, 0.003], [-0.002, -0.003], [0.002, -0.003]], [...rprofile(W, D, 0.022, 3), rprofile(W, D, 0.022, 3)[0]!].map(([x, z]) => V(x, 0.36, zc + z)), undefined, V(0, 1, 0)), dark, { shadow: false });
  put(g, plate(0.12, 0.13, 0.06, 0.007, 0.003, 6), dark, { at: [0, 0.258, zb + D] });
  put(g, plate(0.07, 0.01, 0.005, 0.004, 0.0015, 2), mat("glowWarm", "glow"), { at: [0, 0.4, zb + D], shadow: false });
  put(g, plate(0.1, 0.018, 0.009, 0.01, 0.004, 3), hot, { at: [0, 0.459, zc], rot: [-Math.PI / 2, 0, 0] });
  // ramp: a thin tongue that slopes to the floor, with two wheel tracks
  const tongue = rrect(0.34, 0.27, [0.02, 0.02, 0.09, 0.09]);
  put(g, warp(slab(tongue, 0.02, 0.006, 3, 1), (v) => { const u = clamp01((0.06 - v.y) / 0.19); v.z = v.z > 0 ? 0.01 - 0.013 * u : v.z; }), dark, { at: [0, 0.01, 0.015], rot: [-Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) put(g, plate(0.03, 0.09, 0.015, 0.006, 0.002, 3), hot, { at: [s * 0.11, 0.0125, 0.082], rot: [-Math.PI / 2 + 0.062, 0, 0], shadow: false });
  mergeStatic(g);
  return piece("vacuumDock", g, {
    footprint: [0.36, 0.3], height: 0.46,
    anchors: [{ name: "parked", at: [0, 0.012, 0.17], facing: 0, pose: "stand", approach: [0, 0.6] }],
  });
}

/** 正門. +Z is the street side (toward the camera when it stands in the south wall), -Z the hall.
    Origin: floor, middle of the 0.95 wide opening, middle of the thickness. The leaf "mv-door" hangs on x = -0.475, z = 0
    and swings inward (to -Z) with rotation.y = k * 1.6. The frame adds 0.06 on each side and on top (1.07 x 1.91). */
export function buildFrontDoor(withFrame = true): Piece {
  const g = new THREE.Group(), paint = mat("pine", "satin"), trim = mat("cream", "satin"), brass = mat("brass", "metal"), glass = mat("glowWarm", "glow");
  const W = 0.95, H = 1.85, T = 0.05;
  const d = new THREE.Group(); d.name = "mv-door"; d.position.set(-W / 2, 0, 0); g.add(d);
  const cx = W / 2, lw = W - 0.012, lh = H - 0.014, leafShape = rrect(lw, lh, 0.01), wy = 1.38 - 0.008 - lh / 2, wr = 0.17;
  const hole = (w: number, h: number, x: number, y: number, r: number) => { const p = rrect(w, h, r).getPoints(1).reverse().map((v) => new THREE.Vector2(v.x + x, v.y + y)); leafShape.holes.push(new THREE.Path(p)); };
  const pw = 0.315, ph = 0.72, py = 0.52 - 0.008 - lh / 2;
  const win = new THREE.Path(); win.absarc(0, wy, wr, 0, TAU, true); leafShape.holes.push(new THREE.Path(win.getPoints(30)));
  for (const s of [-1, 1]) hole(pw, ph, s * 0.205, py, 0.03);
  put(d, slab(leafShape, T, 0.009, 1, 1), paint, { at: [cx, 0.008 + lh / 2, 0] });
  for (const s of [-1, 1]) {
    put(d, new THREE.BoxGeometry(pw + 0.01, ph + 0.01, 0.02), paint, { at: [cx + s * 0.205, 0.008 + lh / 2 + py, 0] });
    for (const f of [0, Math.PI]) put(d, plate(pw - 0.09, ph - 0.09, 0.025, 0.02, 0.014, 3), paint, { at: [cx + s * 0.205, 0.008 + lh / 2 + py, 0], rot: [0, f, 0] });
  }
  // round window: brass rings, warm light behind, slim cross bars
  const wY = 0.008 + lh / 2 + wy;
  for (const s of [-1, 1]) put(d, torus(wr, 0.017, 6, 30), brass, { at: [cx, wY, s * T * 0.5] });
  put(d, cyl(wr, wr, 0.012, 30), glass, { at: [cx, wY, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  for (const r of [0, Math.PI / 2]) put(d, cyl(0.008, 0.008, wr * 2, 8), brass, { at: [cx, wY, 0], rot: [0, 0, r], scale: [1, 1, 2.2] });
  // letter slot and handles, both sides
  put(d, slab(rrect(0.24, 0.062, 0.02), T + 0.014, 0.005, 2, 1), brass, { at: [cx, 1.02, 0] });
  put(d, slab(rrect(0.19, 0.03, 0.01), T + 0.022, 0.004, 1, 1), brass, { at: [cx, 1.025, 0] });
  const hx = W - 0.075, hy = 0.94;
  for (const s of [-1, 1]) {
    put(d, plate(0.05, 0.17, 0.025, 0.01, 0.004, 5), brass, { at: [hx, hy - 0.03, s * T / 2], rot: [0, s > 0 ? 0 : Math.PI, 0] });
    put(d, pipe([[hx, hy, s * (T / 2)], [hx, hy, s * (T / 2 + 0.045)], [hx - 0.115, hy, s * (T / 2 + 0.045)]], 0.0105, 0.02, 8, 4), brass);
  }
  mergeStatic(d);
  if (withFrame) {
    // U-shaped jamb: walk the outline once instead of cutting a hole through the bottom edge
    const u = new THREE.Shape(), hw = W / 2, y0 = -(H + 0.06) / 2, y1 = H / 2 - 0.03, ow = hw + 0.06, oy = (H + 0.06) / 2, r = 0.045;
    u.moveTo(-ow, y0); u.lineTo(-hw, y0); u.lineTo(-hw, y1); u.lineTo(hw, y1); u.lineTo(hw, y0); u.lineTo(ow, y0); u.lineTo(ow, oy - r); u.absarc(ow - r, oy - r, r, 0, Math.PI / 2, false); u.lineTo(-ow + r, oy); u.absarc(-ow + r, oy - r, r, Math.PI / 2, Math.PI, false); u.closePath();
    put(g, slab(u, 0.13, 0.012, 3, 2), trim, { at: [0, (H + 0.06) / 2, 0] });
    // stone step
    put(g, slab(rrect(W + 0.12, 0.2, 0.02), 0.014, 0.005, 1, 1), mat("stone", "matte"), { at: [0, 0.001, 0], rot: [-Math.PI / 2, 0, 0] });
  }
  mergeStatic(g);
  return piece("frontDoor", g, {
    label: "正門", footprint: withFrame ? [1.07, 0.13] : [W, T], height: withFrame ? 1.91 : H,
    anchors: [
      { name: "outside", at: [0, 0, 0.5], facing: Math.PI, pose: "stand", approach: [0, 0.6] },
      { name: "inside", at: [0.1, 0, -1.15], facing: 0, pose: "stand", approach: [0.1, -1.2] },
    ],
  }, (k) => { d.rotation.y = k * 1.6; });
}

/** Coir mat, 0.85 x 0.5, 0.025 thick. */
export function buildDoormat(): Piece {
  const g = new THREE.Group();
  const lay = (s: THREE.Shape, h: number, y: number, m: THREE.Material, b = 0.006, bs = 2) => put(g, slab(s, h, b, 3, bs), m, { at: [0, y + h / 2, 0], rot: [-Math.PI / 2, 0, 0] });
  lay(rrect(0.85, 0.5, 0.075), 0.018, 0, mat("charcoal", "fabric"), 0.007);
  lay(rrect(0.77, 0.42, 0.045), 0.012, 0.013, mat("honey", "fabric"), 0.005);
  lay(catFace(0.125), 0.006, 0.0235, mat("charcoal", "fabric"), 0.002, 1);
  for (const s of [-1, 1]) put(g, dot(0.014, 0.004, 0.0015, 12), mat("honey", "fabric"), { at: [s * 0.05, 0.0285, -0.012], scale: [0.8, 1, 1.15], shadow: false });
  mergeStatic(g);
  return piece("doormat", g, { footprint: [0, 0], height: 0.028, anchors: [] });
}
/** One pair of shoes with laces, toes to +Z; stand it on the mat (y = 0.026) at an angle. */
export function buildShoesPair(color: ColorName = "denim", kind: ShoeKind = "sneaker"): Piece {
  const g = new THREE.Group(); g.add(pair(kind, color, true, 0.058)); mergeStatic(g);
  return piece("shoesPair", g, { footprint: [0, 0], height: 0.1, anchors: [] });
}
