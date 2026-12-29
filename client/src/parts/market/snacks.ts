/* Packaged goods, the snack island and the drinks fridge.
   Every product is written straight into a small mesher (rings, reliefs, domes) with weighted normals, so that a soft-edged
   carton costs 40 triangles instead of 300. Each product exists twice: full (goodsPacked, for hands, cart, belt, bags)
   and light (on the shelves here, where nobody can see its back). */
import * as THREE from "three";
import { piece, type Anchor, type ColorName, type Piece } from "../shared/kit";
import { fold, run, type V3, type Good, rng, mat, put, rbox } from "./bits";

/* ------------------------------------------------------------------ mesher */
type V2 = [number, number];
type Mat = THREE.Material;
type Warp = (p: V3, n: V3) => [V3, V3];
const S = (c: ColorName) => mat(c, "satin");
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** Outline seen from above, running from +Z over +X; n = outward normals. `open` leaves the back facets out. */
interface Plan { p: V2[]; n: V2[]; open: boolean; /** whole outline, for the lid */ full?: Plan }
const circ = (r: number, seg: number, open = false): Plan => {
  const span = open ? Math.PI * 1.42 : Math.PI * 2, k = open ? Math.round(seg * 0.71) : seg, p: V2[] = [], n: V2[] = [];
  for (let i = 0; i < (open ? k + 1 : k); i++) { const a = (open ? -span / 2 : 0) + (i / k) * span; n.push([Math.sin(a), Math.cos(a)]); p.push([Math.sin(a) * r, Math.cos(a) * r]); }
  return { p, n, open, ...(open ? { full: circ(r, seg) } : {}) };
};
const rrect = (w: number, d: number, r: number, cs = 1, open = false): Plan => {
  const p: V2[] = [], n: V2[] = [], X = w / 2 - r, Z = d / 2 - r;
  const add = (cx: number, cz: number, a: number) => { const s = Math.sin(a), c = Math.cos(a); n.push([s, c]); p.push([cx + s * r, cz + c * r]); };
  const Q = Math.PI / 2, corner = (cx: number, cz: number, q: number) => { for (let i = 0; i <= cs; i++) add(cx, cz, (q + i / cs) * Q); };
  if (open) { add(-X, -Z, 3 * Q); corner(-X, Z, 3); corner(X, Z, 0); add(X, -Z, Q); } else { corner(X, Z, 0); corner(X, -Z, 1); corner(-X, -Z, 2); corner(-X, Z, 3); }
  return { p, n, open };
};
/** Two half circles joined by straight sides. L = half the straight length. */
const stadium = (L: number, r: number, seg = 12): Plan => {
  const p: V2[] = [], n: V2[] = [];
  for (const [s, o] of [[1, 0], [-1, Math.PI]] as const) for (let i = 0; i <= seg; i++) { const a = o + (i / seg) * Math.PI; n.push([Math.sin(a), Math.cos(a)]); p.push([s * L + Math.sin(a) * r, Math.cos(a) * r]); }
  return { p, n, open: false };
};
/** Any outline (from +Z over +X) with cut corners. */
const poly = (pts: V2[], cut: number): Plan => {
  const p: V2[] = [], n: V2[] = [], k = pts.length;
  for (let i = 0; i < k; i++) {
    const a = pts[(i + k - 1) % k]!, b = pts[i]!, c = pts[(i + 1) % k]!;
    const e = (u: V2, v: V2): [V2, number] => { const dx = v[0] - u[0], dz = v[1] - u[1], l = Math.hypot(dx, dz); return [[dx / l, dz / l], l]; };
    const [d1, l1] = e(a, b), [d2, l2] = e(b, c), c1 = Math.min(cut, l1 * 0.3), c2 = Math.min(cut, l2 * 0.3);
    p.push([b[0] - d1[0] * c1, b[1] - d1[1] * c1], [b[0] + d2[0] * c2, b[1] + d2[1] * c2]); n.push([-d1[1], d1[0]], [-d2[1], d2[0]]);
  }
  return { p, n, open: false };
};
/** Level of a loft: height, inset, material of the band above it, then an optional wave (height, count, phase) and scallop. */
type Lv = [y: number, inset: number, m?: Mat | null, amp?: number, freq?: number, phase?: number, scallop?: number];

class Mesher {
  private out = new Map<Mat, { p: number[]; n: number[] }>();
  private warp: Warp | null = null;
  within(w: Warp, f: () => void) { const o = this.warp; this.warp = o ? (p, n) => { const [a, b] = w(p, n); return o(a, b); } : w; f(); this.warp = o; }
  at(x: number, y: number, z: number, f: () => void, o: { rx?: number; ry?: number; rz?: number; s?: number } = {}) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), v = new THREE.Vector3(), s = o.s ?? 1;
    this.within((p, n) => { v.set(...p).multiplyScalar(s).applyQuaternion(q); const a: V3 = [v.x + x, v.y + y, v.z + z]; v.set(...n).applyQuaternion(q); return [a, [v.x, v.y, v.z]]; }, f);
  }
  /** Bend a flat relief (x along the surface, z outwards) round an upright cylinder. */
  wrap(r: number, f: () => void) {
    this.within(([x, y, z], [a, b, c]) => { const t = x / r, s = Math.sin(t), k = Math.cos(t); return [[(r + z) * s, y, (r + z) * k], [a * k + c * s, b, -a * s + c * k]]; }, f);
  }
  tri(m: Mat, a: V3, b: V3, c: V3, na: V3, nb: V3 = na, nc: V3 = na) {
    let e = this.out.get(m); if (!e) this.out.set(m, (e = { p: [], n: [] }));
    for (const [p, n] of [[a, na], [b, nb], [c, nc]] as const) { const [P, N] = this.warp ? this.warp(p, n) : [p, n]; e.p.push(...P); e.n.push(...unit(N)); }
  }
  quad(m: Mat, a: V3, b: V3, c: V3, d: V3, na: V3, nb: V3 = na, nc: V3 = na, nd: V3 = na) { this.tri(m, a, b, c, na, nb, nc); this.tri(m, a, c, d, na, nc, nd); }
  /** Stack of rings. Normals are weighted by band height, so a small bevel reads as a round edge. */
  loft(pl: Plan, lv: Lv[], top?: Mat | null, bottom?: Mat | null) {
    const k = pl.p.length, L = lv.length;
    const pt = (j: number, i: number, q = pl): V3 => {
      const [y, ins, , amp = 0, freq = 1, ph = 0, sc = 0] = lv[j]!, [x, z] = q.p[i]!, [nx, nz] = q.n[i]!, o = ins + (sc && i % 2 ? sc : -sc);
      return [x - nx * o, y + (amp ? amp * Math.sin(Math.atan2(x, z) * freq + ph) : 0), z - nz * o];
    };
    // slope of every band as [outward, up], with its length
    const sl: [number, number, number][] = [];
    for (let j = 0; j < L - 1; j++) { const dy = lv[j + 1]![0] - lv[j]![0], di = lv[j + 1]![1] - lv[j]![1], l = Math.hypot(dy, di) || 1; sl.push([dy / l, di / l, l]); }
    const blend = (a: [number, number, number] | null, b: [number, number, number]): V2 => {
      if (!a || a[0] * b[0] + a[1] * b[1] < 0.5) return [b[0], b[1]];
      const x = a[0] * a[2] ** 2 + b[0] * b[2] ** 2, y = a[1] * a[2] ** 2 + b[1] * b[2] ** 2, l = Math.hypot(x, y); return [x / l, y / l];
    };
    const lo = sl.map((s, j) => blend(j ? sl[j - 1]! : bottom ? [0, -1, 1] : null, s)), hi = sl.map((s, j) => blend(j < sl.length - 1 ? sl[j + 1]! : top ? [0, 1, 1] : null, s));
    for (let j = 0; j < L - 1; j++) {
      const m = lv[j]![2]; if (!m) continue;
      for (let i = 0; i < (pl.open ? k - 1 : k); i++) {
        const i2 = (i + 1) % k, nn = (s: V2, q: number): V3 => [pl.n[q]![0] * s[0], s[1], pl.n[q]![1] * s[0]];
        this.quad(m, pt(j, i), pt(j, i2), pt(j + 1, i2), pt(j + 1, i), nn(lo[j]!, i), nn(lo[j]!, i2), nn(hi[j]!, i2), nn(hi[j]!, i));
      }
    }
    for (const [m, j, up] of [[top, L - 1, 1], [bottom, 0, -1]] as const) if (m) for (let i = 1, f = pl.full ?? pl; i < f.p.length - 1; i++) { const a = pt(j, 0, f), b = pt(j, i, f), c = pt(j, i + 1, f); if (up > 0) this.tri(m, a, b, c, [0, 1, 0]); else this.tri(m, a, c, b, [0, -1, 0]); }
  }
  /** Box with soft edges, standing on y = 0. */
  box(m: Mat, w: number, h: number, d: number, r = 0.008, o: { open?: boolean; bottom?: boolean; cs?: number } = {}) {
    this.loft(rrect(w, d, r, o.cs ?? 1, o.open), o.bottom === false ? [[0, 0, m], [h - r, 0, m], [h, r * 0.98]] : [[0, r * 0.98, m], [r, 0, m], [h - r, 0, m], [h, r * 0.98]], m, o.bottom === false ? null : m);
  }
  /** Raised flat shape in the XY plane, front to +Z, outline counter-clockwise. bev = how far the front is pulled in. */
  relief(m: Mat, pts: V2[], t: number, bev = t * 0.6, sides = true, z = 0) {
    const k = pts.length, en: V2[] = pts.map((a, i) => { const b = pts[(i + 1) % k]!, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
    const inn = pts.map((p, i): V2 => { const a = en[(i + k - 1) % k]!, b = en[i]!, q = bev / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] - (a[0] + b[0]) * q, p[1] - (a[1] + b[1]) * q]; });
    const vn = (i: number, e: number): V2 => { const a = en[(i + k - 1) % k]!, b = en[i % k]!, d = a[0] * b[0] + a[1] * b[1]; if (d < 0.6) return en[e]!; const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
    for (const f of THREE.ShapeUtils.triangulateShape(inn.map((p) => new THREE.Vector2(...p)), [])) { const [a, b, c] = f.map((i) => [...inn[i]!, z + t] as V3) as [V3, V3, V3]; this.tri(m, a, b, c, [0, 0, 1]); }
    if (sides) for (let i = 0; i < k; i++) {
      const j = (i + 1) % k, a = vn(i, i), b = vn(j, i), P = (v: V2, h: number): V3 => [v[0], v[1], h];
      this.quad(m, P(pts[i]!, z), P(pts[j]!, z), P(inn[j]!, z + t), P(inn[i]!, z + t), [...a, 0.25], [...b, 0.25], [...b, 1.1], [...a, 1.1]);
    }
  }
  /** Half ellipsoid bulging to +Z. rings = 1 gives a cheap round button. */
  dome(m: Mat, rx: number, ry: number, rz: number, seg = 10, rings = 1, turn = 0) {
    const P = (j: number, i: number): [V3, V3] => { const a = (j / rings) * (Math.PI / 2), t = turn + (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = Math.cos(t), y = Math.sin(t); return [[x * c * rx, y * c * ry, s * rz], [x * c / rx, y * c / ry, Math.max(s, rings === 1 ? 0.75 : 0.1) / rz * (rings === 1 ? 0.6 : 1)]]; };
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const [a, na] = P(j, i), [b, nb] = P(j, i + 1); if (j === rings - 1) this.tri(m, a, b, [0, 0, rz], na, nb, [0, 0, 1]); else { const [c, nc] = P(j + 1, i + 1), [d, nd] = P(j + 1, i); this.quad(m, a, b, c, d, na, nb, nc, nd); } }
  }
  done(): THREE.Group {
    const g = new THREE.Group();
    for (const [m, e] of this.out) {
      const b = new THREE.BufferGeometry(), k = e.p.length / 3;
      b.setAttribute("position", new THREE.Float32BufferAttribute(e.p, 3)); b.setAttribute("normal", new THREE.Float32BufferAttribute(e.n, 3)); b.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(k * 2), 2));
      const mesh = new THREE.Mesh(b, m); mesh.receiveShadow = true; mesh.castShadow = !m.transparent; g.add(mesh);
    }
    return g;
  }
}
const ring = (r: number, seg: number, sx = 1, sy = 1): V2[] => Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2; return [Math.cos(a) * r * sx, Math.sin(a) * r * sy]; });
const LEAF: V2[] = [[0, 0], [0.45, -0.32], [1, 0], [0.45, 0.32]], LEAF6: V2[] = [[0, 0], [0.3, -0.27], [0.66, -0.25], [1, 0], [0.66, 0.25], [0.3, 0.27]];
const leafAt = (s: Mesher, c: ColorName, x: number, y: number, z: number, len: number, rz: number, t = 0.006, q: Q = 0) =>
  s.at(x, y, z, () => s.relief(S(c), (q ? LEAF : LEAF6).map(([a, b]): V2 => [a * len, b * len * (q ? 1.15 : 1)]), t, t * 0.5, !q), { rz });

/* ---------------------------------------------------------------- products */
type Q = 0 | 1 | 2; // 0 = full, 1 = light with an open back, for rows in front of a wall, 2 = light but closed, for the round shelf ends
interface Recipe { w: number; h: number; d: number; make: (s: Mesher, q: Q) => void }

/** Pillow bag: a lens that is pulled in at the sides where it bulges, flat crimped seams top and bottom. */
function bag(s: Mesher, q: Q, body: ColorName, low: ColorName, seam: ColorName, badge: ColorName, chip: ColorName, chip2: ColorName) {
  const W = 0.2, H = 0.28, D = 0.13, e = 0.024;
  const bulge = (v: number) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.86))), 0.6);
  const P = (u: number, v: number, side: number): V3 => {
    const b = bulge(v), x = Math.sin((u * Math.PI) / 2), hw = (W / 2) * (1 - 0.1 * b);
    const fold = 1 - 0.05 * Math.cos(x * 9) * Math.max(0, v - 0.6);
    return [x * hw, e + v * (H - 2 * e), side * 0.004 + side * (D / 2 - 0.004) * b * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 2.3)), 0.8) * fold];
  };
  const nor = (u: number, v: number, side: number): V3 => {
    const U = Math.max(-0.9, Math.min(0.9, u)), V = Math.max(0.03, Math.min(0.97, v)), h = 0.015, a = P(U + h, V, side), b = P(U - h, V, side), c = P(U, V + h, side), d = P(U, V - h, side);
    const x = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(new THREE.Vector3(c[0] - d[0], c[1] - d[1], c[2] - d[2])).multiplyScalar(side).normalize(); return [x.x, x.y, x.z];
  };
  const rows = q ? [0, 0.12, 0.34, 0.72, 1] : [0, 0.06, 0.18, 0.34, 0.6, 0.86, 1], split = q ? 2 : 3;
  const arc = (j: number, u: number) => rows[j]! + (j === split ? 0.09 * (1 - u * u) - 0.04 : 0);
  for (const side of [1, -1]) {
    const nx = q ? (side > 0 ? 4 : 2) : side > 0 ? 6 : 4;
    for (let j = side < 0 && q === 1 ? split : 0; j < rows.length - 1; j++) for (let i = 0; i < nx; i++) {
      const u0 = (i / nx) * 2 - 1, u1 = ((i + 1) / nx) * 2 - 1, c: [number, number][] = side > 0 ? [[u0, j], [u1, j], [u1, j + 1], [u0, j + 1]] : [[u1, j], [u0, j], [u0, j + 1], [u1, j + 1]];
      const [a, b, cc, d] = c.map(([u, r]) => { const v = arc(r, u); return [P(u, v, side), nor(u, v, side)] as [V3, V3]; }) as [[V3, V3], [V3, V3], [V3, V3], [V3, V3]];
      s.quad(S(j < split ? low : body), a[0], b[0], cc[0], d[0], a[1], b[1], cc[1], d[1]);
    }
  }
  const cols = q ? 5 : 11;
  for (const [y0, y1, back] of [[0, e + 0.003, q !== 1], [H - e - 0.004, H, true]] as const) for (let i = 0; i < cols; i++) {
    const x0 = (i / cols - 0.5) * W, x1 = ((i + 1) / cols - 0.5) * W, z0 = i % 2 ? 0.005 : -0.005, z1 = -z0, n: V3 = unit([z0 - z1, 0, x1 - x0]);
    s.quad(S(seam), [x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], n);
    if (back) s.quad(S(seam), [x1, y0, z1], [x0, y0, z0], [x0, y1, z0], [x1, y1, z1], [-n[0], 0, -n[2]]);
  }
  // the badge and its two crisps lie on the bulging front
  const skin = (x: number, y: number): V3 => { const v = Math.min(0.98, Math.max(0.02, (y - e) / (H - 2 * e))), hw = (W / 2) * (1 - 0.1 * bulge(v)); return P((Math.asin(Math.max(-0.98, Math.min(0.98, x / hw))) * 2) / Math.PI, v, 1); };
  s.within(([x, y, z], [a, b, c]) => { const [X, Y, Z] = skin(x, y); return [[X, Y, Z + z], [a + x * 5, b + (y - 0.13) * 2, c]]; }, () => {
    s.at(0, 0.158, q ? 0.004 : -0.001, () => s.dome(S(badge), 0.058, 0.058, q ? 0.01 : 0.008, q ? 10 : 18, q ? 1 : 2));
    s.at(q ? 0 : -0.013, q ? 0.16 : 0.168, q ? 0.013 : 0.002, () => s.dome(S(chip), q ? 0.036 : 0.031, q ? 0.026 : 0.022, 0.013, q ? 6 : 11, q ? 1 : 2), { rz: 0.5 });
    if (!q) s.at(0.016, 0.144, 0.004, () => s.dome(S(chip2), 0.027, 0.018, 0.013, 10, 2), { rz: -0.35 });
  });
}
function can(s: Mesher, q: Q, c: ColorName, wave: ColorName) {
  const p = circ(0.056, q ? 9 : 16, q === 1), M = S(c), st = S("steel");
  s.loft(p, [...(q ? [[0, 0.004, M]] as Lv[] : [[0, 0.013, st], [0.012, 0.004, M], [0.018, 0, M]] as Lv[]), [0.062, 0, S(wave), 0.02], [0.112, 0, M, 0.02], [0.17, 0, M], [0.188, 0.011, st], [0.202, 0.011, q ? null : st], ...(q ? [] : [[0.202, 0.015, st], [0.196, 0.016]] as Lv[])], st, q ? null : st);
  if (!q) s.at(0, 0.197, 0, () => s.relief(S("stone"), ring(0.017, 8, 0.8, 1.3), 0.005, 0.002), { rx: -Math.PI / 2 });
  else s.at(0, 0.202, 0.004, () => s.dome(S("stone"), 0.013, 0.021, 0.005, 6), { rx: -Math.PI / 2 });
}
function juice(s: Mesher, q: Q, c: ColorName, cap: ColorName, fruit: ColorName, leafC: ColorName) {
  const p = circ(0.056, q ? 9 : 14, q === 1), M = S(c), K = S(cap), L = S("cream");
  s.loft(p, q ? [[0, 0.003, M], [0.046, 0, L], [0.138, 0, M], [0.17, 0.006, M], [0.213, 0.029, K], [0.255, 0.029]]
    : [[0, 0.012, M], [0.012, 0, M], [0.046, 0, L], [0.138, 0, M], [0.158, 0.002, M], [0.186, 0.015, M], [0.212, 0.033, M], [0.218, 0.033, K], [0.219, 0.027, K], [0.252, 0.028, K], [0.258, 0.033]], K, q ? null : M);
  s.wrap(0.056, () => { s.at(0, 0.088, q ? 0.003 : -0.002, () => s.dome(S(fruit), 0.03, 0.029, 0.014, q ? 7 : 14, q ? 1 : 2)); leafAt(s, leafC, 0.002, 0.113, q ? 0.01 : 0.006, 0.028, 0.52, 0.006, q); });
}
function water(s: Mesher, q: Q) {
  const G = mat("water", "glass"), W = S("sky"), K = S("denim"), B = S("porcelain"), p = circ(0.054, q ? 9 : 14, q === 1);
  s.loft(circ(0.046, q ? 8 : 12, q === 1), q ? [[0.004, 0, W], [0.205, 0.004]] : [[0.006, 0, W], [0.2, 0, W], [0.212, 0.012]], W);
  s.loft(p, q ? [[0, 0, G], [0.07, 0, B], [0.09, 0, K, 0.007, 2], [0.13, 0, G], [0.198, 0.004, G], [0.236, 0.028, K], [0.273, 0.028]]
    : [[0, 0.008, G], [0.01, 0, G], [0.07, 0, B], [0.09, 0, K, 0.008, 2], [0.13, 0, G], [0.15, 0, G], [0.158, 0.005, G], [0.166, 0, G], [0.198, 0.005, G], [0.236, 0.03, K], [0.241, 0.025, K], [0.272, 0.026, K], [0.277, 0.031]], K);
}
function milk(s: Mesher, q: Q, band: ColorName, art: (s: Mesher, q: Q) => void) {
  const w = 0.132, h = w / 2, y0 = 0.172, y1 = 0.232, y2 = 0.268, B = S(band), W = S("porcelain"), t = 0.006;
  s.loft(rrect(w, w, 0.01, q ? 1 : 2, q === 1), [...(q ? [[0, 0, B]] as Lv[] : [[0, 0.008, B], [0.008, 0, B]] as Lv[]), [0.05, 0, W], [y0 + 0.0006, 0]], null, q ? null : B);
  // roof: two slopes, the short sides folded in, and the glued ridge
  const f: V3 = unit([0, h - t, y1 - y0]), e = h + 0.0004;
  s.quad(W, [-e, y0, e], [e, y0, e], [e, y1, t], [-e, y1, t], f);
  s.quad(W, [e, y0, -e], [-e, y0, -e], [-e, y1, -t], [e, y1, -t], [f[0], f[1], -f[2]]);
  for (const k of [1, -1]) {
    const a: V3 = [k * e, y0, k * e], b: V3 = [k * e, y0, -k * e], c: V3 = [k * h * 0.5, y1 - 0.004, 0], n = unit([k * (y1 - y0), h * 0.5, 0]);
    s.tri(S("linen"), a, b, c, n);
    s.tri(W, a, c, [k * e, y1, k * t], unit([k * 0.7, -0.2, -k * 0.5])); s.tri(W, c, b, [k * e, y1, -k * t], unit([k * 0.7, -0.2, k * 0.5]));
  }
  if (q) {
    const a = h, u = t + 0.001, y = y1 - 0.003;
    s.quad(B, [-a, y, u], [a, y, u], [a, y2, u], [-a, y2, u], [0, 0, 1]); s.quad(B, [a, y, -u], [-a, y, -u], [-a, y2, -u], [a, y2, -u], [0, 0, -1]); s.quad(B, [-a, y2, u], [a, y2, u], [a, y2, -u], [-a, y2, -u], [0, 1, 0]);
    for (const k of [1, -1]) s.quad(B, [k * a, y, k * u], [k * a, y, -k * u], [k * a, y2, -k * u], [k * a, y2, k * u], [k, 0, 0]);
  } else s.at(0, y1 - 0.003, 0, () => s.box(B, w, y2 - y1 + 0.003, t * 2 + 0.002, 0.004, { bottom: false }));
  s.at(0.026, (y0 + y1) / 2 + 0.002, h * 0.55, () => { if (q) s.at(0, 0.002, 0, () => s.dome(B, 0.019, 0.019, 0.013, 7), { rx: -Math.PI / 2 }); else s.loft(circ(0.018, 14), [[-0.004, 0, B], [0.013, 0, B], [0.017, 0.004]], B); }, { rx: Math.atan2(h, y1 - y0) * 0.98 });
  s.at(0, 0, h, () => art(s, q));
}
const PATCH: V2[] = [[-0.03, -0.012], [-0.012, -0.03], [0.012, -0.022], [0.028, -0.026], [0.036, -0.004], [0.022, 0.012], [0.02, 0.028], [-0.006, 0.03], [-0.018, 0.014], [-0.034, 0.01]];
const cow = (s: Mesher, q: Q) => {
  const K = S("charcoal"), t = q ? 0.003 : 0.005;
  s.at(-0.022, 0.123, 0, () => s.relief(K, PATCH, t, 0.002, !q));
  s.at(0.036, 0.083, 0, () => s.relief(K, PATCH.map(([x, y]): V2 => [y * 0.62, -x * 0.62]).reverse().map(([x, y]): V2 => [x, -y]), t, 0.002, !q));
};
const berry = (s: Mesher, q: Q) => {
  const pts: V2[] = [[0, -0.036], [0.022, -0.014], [0.031, 0.01], [0.022, 0.026], [0, 0.028], [-0.022, 0.026], [-0.031, 0.01], [-0.022, -0.014]];
  s.at(0, 0.106, 0, () => {
    s.relief(S("rose"), pts, 0.009, 0.006);
    for (const a of [2.75, 0.4, 1.57]) leafAt(s, "leaf", 0, 0.024, q ? 0.008 : 0.006, 0.028, a, 0.006, q);
    if (!q) for (const [x, y] of [[-0.012, 0.008], [0.012, 0.008], [0, -0.008], [-0.009, -0.018 + 0.002], [0.009, -0.016]] as const) s.at(x, y, 0.0085, () => s.dome(S("butter"), 0.003, 0.0042, 0.002, 6));
  });
};
function yogurt(s: Mesher, q: Q) {
  const p = circ(0.052, q ? 11 : 16, q === 1), W = S("porcelain"), F = S("blush"), L = S("cream");
  s.loft(p, q ? [[0, 0.013, W], [0.045, 0.007, F, 0.006, 2], [0.092, -0.002, L], [0.103, -0.004]]
    : [[0, 0.018, W], [0.006, 0.013, W], [0.045, 0.007, F, 0.006, 2], [0.094, 0.001, L], [0.096, -0.004, L], [0.103, -0.004, L], [0.106, 0.001]], S("rose"), q ? null : W);
  const y = q ? 0.1035 : 0.106;
  s.at(0, y - 0.004, 0.044, () => s.relief(S("rose"), [[-0.012, -0.027], [0.012, -0.027], [0.017, 0], [-0.017, 0]], 0.004, 0.002, !q), { rx: -Math.PI / 2 + 0.12 });
  s.at(0, y, 0, () => s.dome(S("blush"), 0.026, 0.026, 0.003, q ? 9 : 12), { rx: -Math.PI / 2 });
  s.at(0, 0.066, q ? 0.046 : 0.041, () => { s.dome(S("rose"), 0.018, 0.018, 0.012, q ? 7 : 12, q ? 1 : 2); if (!q) leafAt(s, "leaf", 0, 0.015, 0.006, 0.018, 0.7, 0.004); }, { rx: 0.1 });
}
const cookie = (s: Mesher, q: Q, x: number, y: number, r: number, turn: number, t = 0.015) => s.at(x, y, 0, () => {
  if (q) s.dome(S("honey"), r, r, t, 10); else s.relief(S("honey"), ring(r, 16), t, 0.006);
  for (const [a, k] of q ? [[0.4, 0.5], [2.5, 0.52], [4.5, 0.5]] as const : [[0.4, 0.6], [1.7, 0.45], [2.8, 0.62], [4, 0.5], [5.2, 0.6]] as const) s.at(Math.cos(a) * r * k, Math.sin(a) * r * k, (q ? t * (1 - k) : t) - 0.001, () => s.dome(S("walnut"), r * 0.18, r * 0.16, 0.007, q ? 4 : 7, 1, a));
}, { rz: turn });
/** Upright box with two colour fields and soft edges. */
const carton = (s: Mesher, q: Q, w: number, h: number, d: number, low: ColorName, high: ColorName, yb: number, lid: ColorName = high) =>
  s.loft(rrect(w, d, 0.009, q ? 1 : 2, q === 1), [...(q ? [[0, 0, S(low)]] as Lv[] : [[0, 0.0088, S(low)], [0.009, 0, S(low)]] as Lv[]), [yb, 0, S(high)], [h - 0.009, 0, S(lid)], [h, 0.0088]], S(lid), q ? null : S(low));
function cookies(s: Mesher, q: Q) {
  carton(s, q, 0.2, 0.25, 0.08, "cream", "sky", 0.058, "sky");
  s.at(0, 0, 0.04, () => { cookie(s, q, -0.034, 0.168, 0.05, 0); cookie(s, q, 0.04, 0.1, 0.044, 1); if (!q) s.at(0, 0.03, 0, () => s.relief(S("terracotta"), ring(0.012, 14, 4, 0.7), 0.004, 0.002)); });
}
function cereal(s: Mesher, q: Q) {
  carton(s, q, 0.21, 0.3, 0.086, "terracotta", "butter", 0.045);
  s.at(0, 0.135, 0.043, () => {
    const bowl: V2[] = [[-0.074, 0], [-0.062, -0.034], [-0.03, -0.058], [0.03, -0.058], [0.062, -0.034], [0.074, 0]];
    if (!q) s.at(0, 0.002, 0, () => s.relief(S("cream"), ring(0.092, 22, 1, 1), 0.004, 0.002)); else s.at(0, 0.002, 0, () => s.dome(S("cream"), 0.092, 0.092, 0.005, 12));
    s.relief(S("denim"), bowl, 0.02, 0.008);
    s.at(0, 0.004, 0, () => s.relief(S("porcelain"), ring(0.068, q ? 8 : 14, 1, 0.2), q ? 0.0185 : 0.017, 0.004, !q));
    const loops: [number, number, ColorName][] = [[-0.036, 0.018, "apricot"], [0.004, 0.026, "honey"], [0.04, 0.016, "apricot"], ...(q ? [] : [[-0.014, 0.046, "apricot"], [0.028, 0.042, "honey"]] as [number, number, ColorName][])];
    for (const [x, y, c] of loops) s.at(x, y, 0.004, () => { s.dome(S(c), 0.02, 0.02, 0.018, q ? 7 : 9, q ? 1 : 2); if (!q) s.at(0, 0, 0.0165, () => s.dome(S("walnut"), 0.006, 0.006, 0.003, 6)); });
  });
}
function chocolate(s: Mesher, q: Q) {
  const w = 0.116, d = 0.034, B = S("walnut");
  s.at(0, 0.02, 0, () => s.box(B, w - 0.014, 0.178, d - 0.012, 0.005, { bottom: false, open: q === 1 }));
  s.at(0, 0, (d - 0.012) / 2, () => { for (const x of [-0.026, 0.026]) for (const y of [0.146, 0.178]) s.at(x, y, 0, () => { const a = 0.022, b = 0.0135; s.relief(B, [[-a, -b], [a, -b], [a, b], [-a, b]], 0.009, 0.005); }); });
  s.loft(rrect(w, d, 0.006, 1, q === 1), [...(q ? [[0, 0, S("lilac")]] as Lv[] : [[0, 0.006, S("lilac")], [0.006, 0, S("lilac")]] as Lv[]), [0.108, 0, S("butter"), 0.006, q ? 1 : 1], [0.125, -0.001, S("butter"), 0.006, 1], [0.126, 0.007, null, 0.006, 1]], null, q ? null : S("lilac"));
  s.at(0, 0.058, d / 2, () => { s.dome(S("cream"), 0.034, 0.034, 0.006, q ? 7 : 16, q ? 1 : 2); s.relief(S("rose"), [[0, -0.02], [0.018, 0], [0.012, 0.014], [0, 0.008], [-0.012, 0.014], [-0.018, 0]], 0.011, 0.004, !q); });
}
function noodles(s: Mesher, q: Q) {
  const p = circ(0.075, q ? 10 : 16, q === 1), W = S("cream"), R = S("terracotta"), L = S("butter");
  s.loft(p, q ? [[0, 0.02, R], [0.034, 0.015, W], [0.108, 0.004, R], [0.13, -0.004, W], [0.142, -0.004]]
    : [[0, 0.026, R], [0.006, 0.02, R], [0.034, 0.015, W], [0.108, 0.004, R], [0.13, 0.001, W], [0.132, -0.004, W], [0.142, -0.004, W], [0.146, 0.001]], L, q ? null : R);
  const y = q ? 0.142 : 0.146;
  s.at(0, y, 0, () => s.dome(R, 0.036, 0.036, 0.004, q ? 8 : 16), { rx: -Math.PI / 2 });
  s.at(0, y - 0.004, 0.068, () => s.relief(L, [[-0.013, -0.024], [0.013, -0.024], [0.02, 0.004], [-0.02, 0.004]], 0.004, 0.002, !q), { rx: -Math.PI / 2 + 0.12 });
  s.at(0, 0.07, q ? 0.067 : 0.063, () => { // half an egg
    s.dome(S("porcelain"), 0.03, 0.026, 0.012, q ? 7 : 14, q ? 1 : 2); s.at(0.002, 0, q ? 0.0075 : 0.004, () => s.dome(S("apricot"), 0.015, 0.015, q ? 0.009 : 0.014, q ? 5 : 10, q ? 1 : 2));
  }, { rx: 0.14 });
}
function jam(s: Mesher, q: Q, c: ColorName, cloth: ColorName, dot: ColorName) {
  const J = S(c), L = S("cream"), K = S(cloth);
  s.loft(circ(0.058, q ? 9 : 16, q === 1), q ? [[0, 0.004, J], [0.03, 0, L], [0.08, 0, J], [0.104, 0.004]] : [[0, 0.012, J], [0.012, 0, J], [0.03, 0, L], [0.08, 0, J], [0.104, 0.004]], null, q ? null : J);
  s.loft(circ(0.058, q ? 9 : 16, q === 1), q ? [[0.098, -0.008, K, 0, 1, 0, 0.004], [0.117, 0.008, K], [0.14, 0.005]] : [[0.098, -0.008, K, 0, 1, 0, 0.004], [0.116, 0.007, S(dot)], [0.121, 0.007, K], [0.138, 0.005, K], [0.146, 0.018]], K);
  if (!q) for (const [x, z] of [[0, 0], [0.022, 0.014], [-0.022, 0.014], [0, -0.026]] as const) s.at(x, 0.146, z, () => s.dome(S(dot), 0.007, 0.007, 0.002, 6), { rx: -Math.PI / 2 });
  else s.at(0, 0.14, 0, () => s.dome(S(dot), 0.018, 0.018, 0.005, 5), { rx: -Math.PI / 2 });
  s.wrap(0.058, () => { s.at(0, 0.054, q ? 0.003 : -0.002, () => s.dome(J, 0.02, 0.019, 0.013, q ? 6 : 12, q ? 1 : 2)); leafAt(s, "leaf", 0, 0.07, q ? 0.009 : 0.005, 0.02, 0.6, 0.005, q); });
}
function cheese(s: Mesher, q: Q) {
  // cut side to the front, rind at the back right
  const R = 0.205, a0 = 0.78, tip: V2 = [-0.1, 0.062], h = 0.1, arc = q ? 3 : 5;
  const pts: V2[] = [tip]; for (let i = 0; i <= arc; i++) { const a = (i / arc) * a0; pts.push([tip[0] + R * Math.cos(a), tip[1] - R * Math.sin(a)]); }
  s.loft(poly(pts, 0.007), [...(q ? [[0, 0, S("butter")]] as Lv[] : [[0, 0.006, S("butter")], [0.006, 0, S("butter")]] as Lv[]), [h - 0.007, 0, S("butter")], [h, 0.007]], S("butter"), q ? null : S("butter"));
  s.at(tip[0], 0, tip[1], () => { // rind: a skin over the round side
    const k = arc, r0 = R + 0.001, r1 = R + 0.007, up: V3 = [0, 1, 0];
    for (let i = 0; i < k; i++) {
      const A = -0.012 + (i / k) * (a0 + 0.024), B = -0.012 + ((i + 1) / k) * (a0 + 0.024), P = (a: number, r: number, y: number): V3 => [Math.cos(a) * r, y, -Math.sin(a) * r], n = (a: number): V3 => [Math.cos(a), 0, -Math.sin(a)];
      s.quad(S("apricot"), P(A, r1, 0), P(B, r1, 0), P(B, r1, h), P(A, r1, h), n(A), n(B), n(B), n(A)); s.quad(S("apricot"), P(A, r1, h), P(B, r1, h), P(B, r0 - 0.012, h + 0.002), P(A, r0 - 0.012, h + 0.002), up);
      if (!i) s.quad(S("apricot"), P(A, r0 - 0.012, 0), P(A, r1, 0), P(A, r1, h), P(A, r0 - 0.012, h), [0, 0, 1]);
    }
  });
  const H = S("honey"), hole = (x: number, y: number, r: number, k = 1) => s.at(x, y, tip[1] + 0.0012, () => s.relief(H, ring(r, q ? 7 : 12, 1, k), 0.0006, 0, false));
  hole(-0.048, 0.034, 0.014); hole(0.004, 0.066, 0.02); hole(0.05, 0.03, 0.017); if (!q) { hole(0.068, 0.076, 0.01); hole(-0.018, 0.02, 0.008); }
  for (const [x, z, r] of q ? [[0.03, 0.02, 0.018]] as const : [[0.03, 0.02, 0.018], [0.06, -0.03, 0.013], [-0.02, 0.036, 0.009]] as const) s.at(x, h + 0.0012, z, () => s.relief(H, ring(r, q ? 7 : 12), 0.0006, 0, false), { rx: -Math.PI / 2 });
}
function canned(s: Mesher, q: Q) {
  const p = circ(0.06, q ? 9 : 15, q === 1), T = S("steel"), L = S("pine"), B = S("butter");
  s.loft(p, q ? [[0, 0, T], [0.02, 0, L], [0.104, 0, B], [0.118, -0.001, T], [0.138, -0.002]]
    : [[0, 0, T], [0.01, -0.002, T], [0.016, 0.003, B], [0.034, 0, L], [0.104, 0, B], [0.118, 0.003, T], [0.124, -0.002, T], [0.14, -0.001, T], [0.14, 0.006, T], [0.134, 0.007]], T, q ? null : T);
  if (!q) s.at(0, 0.134, 0, () => s.loft(circ(0.04, 14), [[-0.001, 0, T], [0.003, 0.005]], S("stone")));
  else s.at(0, 0.138, 0, () => s.dome(S("stone"), 0.036, 0.036, 0.002, 7), { rx: -Math.PI / 2 });
  s.wrap(0.06, () => { s.at(0, 0.068, q ? 0.003 : -0.002, () => s.dome(S("terracotta"), 0.031, 0.027, 0.015, q ? 7 : 14, q ? 1 : 2)); for (const a of q ? [0.5, 2.64] : [0.35, 1.57, 2.79]) leafAt(s, "sage", 0, 0.092, q ? 0.011 : 0.007, 0.022, a, 0.006, q); });
}
const RECIPES = {
  chipsYellow: { w: 0.2, h: 0.28, d: 0.13, make: (s, q) => bag(s, q, "butter", "apricot", "apricot", "cream", "honey", "butter") },
  chipsRed: { w: 0.2, h: 0.28, d: 0.13, make: (s, q) => bag(s, q, "terracotta", "butter", "butter", "cream", "butter", "apricot") },
  chipsGreen: { w: 0.2, h: 0.28, d: 0.13, make: (s, q) => bag(s, q, "sage", "cream", "pine", "cream", "butter", "honey") },
  sodaRed: { w: 0.112, h: 0.202, d: 0.112, make: (s, q) => can(s, q, "terracotta", "cream") },
  sodaBlue: { w: 0.112, h: 0.202, d: 0.112, make: (s, q) => can(s, q, "denim", "sky") },
  juiceOrange: { w: 0.112, h: 0.258, d: 0.112, make: (s, q) => juice(s, q, "apricot", "terracotta", "apricot", "leaf") },
  juiceGreen: { w: 0.112, h: 0.258, d: 0.112, make: (s, q) => juice(s, q, "leaf", "butter", "leaf", "leafDark") },
  water: { w: 0.111, h: 0.277, d: 0.111, make: water },
  milk: { w: 0.132, h: 0.268, d: 0.132, make: (s, q) => milk(s, q, "denim", cow) },
  milkPink: { w: 0.132, h: 0.268, d: 0.132, make: (s, q) => milk(s, q, "blush", berry) },
  yogurt: { w: 0.112, h: 0.106, d: 0.112, make: yogurt },
  cookies: { w: 0.2, h: 0.25, d: 0.08, make: cookies },
  chocolate: { w: 0.118, h: 0.198, d: 0.036, make: chocolate },
  cereal: { w: 0.21, h: 0.3, d: 0.086, make: cereal },
  noodles: { w: 0.158, h: 0.146, d: 0.158, make: noodles },
  jamRed: { w: 0.128, h: 0.146, d: 0.128, make: (s, q) => jam(s, q, "rose", "blush", "cream") },
  jamOrange: { w: 0.128, h: 0.146, d: 0.128, make: (s, q) => jam(s, q, "apricot", "butter", "cream") },
  jamPurple: { w: 0.128, h: 0.146, d: 0.128, make: (s, q) => jam(s, q, "lilac", "sage", "cream") },
  cheese: { w: 0.21, h: 0.102, d: 0.15, make: cheese },
  canned: { w: 0.124, h: 0.14, d: 0.124, make: canned },
} satisfies Record<string, Recipe>;
type GoodName = keyof typeof RECIPES;
const R = RECIPES as Record<GoodName, Recipe>;

const protos = new Map<string, THREE.Group>();
const fresh = (n: GoodName, q: Q): THREE.Group => {
  const k = `${n}|${q}`; let g = protos.get(k);
  if (!g) { const s = new Mesher(); R[n].make(s, q); g = s.done(); g.name = n; protos.set(k, g); }
  return g.clone();
};
/** Full versions: origin under the middle, front to +Z, real shop size. */
/** Lighter versions: 1 in the front row of a shelf, 2 behind and on the shelf ends. */
export const freshAt = (n: string, q: 0 | 1 | 2) => fresh(n as GoodName, q);
export const goodsPacked: Record<string, Good> = Object.fromEntries((Object.keys(R) as GoodName[]).map((n) => [n, () => fresh(n, 0)]));

/** All products, three times their size, to judge them. */
export function buildSnackGoods(): THREE.Group {
  const g = new THREE.Group(), names = Object.keys(goodsPacked), cols = 7;
  names.forEach((n, i) => { const o = goodsPacked[n]!(); o.scale.setScalar(3); o.position.set((i % cols - 3) * 0.85, 0.06 + (2 - Math.floor(i / cols)) * 0.62, -Math.floor(i / cols) * -0.75); g.add(o); });
  for (let r = 0; r < 3; r++) put(g, rbox(6.2, 0.06 + (2 - r) * 0.62, 0.74, 0.03), mat("oak"), { at: [0, (0.06 + (2 - r) * 0.62) / 2, r * 0.75] });
  return g;
}
/* ------------------------------------------------------------ shared layout */
export interface Pick { good: string; at: V3; /** turn around y */ turn: number; /** anchor from which it can be reached */ anchor: string }
interface Slot { q?: Q; good: GoodName; at: V3; turn: number; tilt: number; /** nothing stands on it and it may be taken */ free: boolean }
interface Tag { at: V3; turn: number }
interface Tray { at: V3; turn: number; w: number }
interface Layout { slots: Slot[]; tags: Tag[]; trays: Tray[]; picks: Pick[] }
type Group = [good: GoodName, count: number, stack?: number];

/** One tidy shelf row, running along x from -len/2 to len/2, with its front edge at z = edge. */
function row(L: Layout, groups: Group[], cx: number, len: number, y: number, edge: number, rnd: () => number, o: { gap?: number; turn?: number; slope?: number; gaps?: number } = {}) {
  const gapOf = (n: GoodName) => o.gap ?? (R[n].w < 0.13 ? 0.024 : 0.012), w = (g: Group) => g[1] * (R[g[0]].w + gapOf(g[0])) - gapOf(g[0]) + (g[0] === "chocolate" ? 0.034 : 0), free = len - groups.reduce((a, g) => a + w(g), 0), sp = free / groups.length;
  let x = cx - len / 2 + sp / 2;
  const back = o.turn ? -1 : 1;
  for (const g of groups) {
    const [name, n, stack = 1] = g, r = R[name], gap = gapOf(name), choc = name === "chocolate", z = edge - 0.02 - r.d / 2 - (choc ? 0.022 : 0);
    const hole = n > 3 && rnd() < (o.gaps ?? 0.14) ? (rnd() < 0.5 ? 0 : n - 1) : -1;
    for (let i = 0; i < n; i++) {
      const px = x + r.w / 2 + (choc ? 0.017 : 0) + i * (r.w + gap), odd = rnd() < 0.09 ? (rnd() < 0.5 ? -1 : 1) * (r.w > 0.15 ? 0.17 : 0.35) : (rnd() - 0.5) * 0.07, dz = (rnd() - 0.5) * 0.008;
      for (let k = 0; k < stack; k++) {
        if (i === hole && k === stack - 1) break;
        L.slots.push({ good: name, at: [back * px, y + (choc ? 0.012 : 0) + k * r.h - (o.slope ?? 0) * (z - edge), back * (z + dz)], turn: (o.turn ?? 0) + odd * (choc || stack > 1 ? 0.3 : 1), tilt: choc ? -0.16 : 0, free: k === stack - 1 || (i === hole && k === stack - 2) });
      }
    }
    if (choc) L.trays.push({ at: [back * (x + w(g) / 2), y, back * (edge - 0.055)], turn: o.turn ?? 0, w: w(g) - 0.01 });
    L.tags.push({ at: [back * (x + w(g) / 2), y - 0.02, back * edge], turn: o.turn ?? 0 });
    x += w(g) + sp;
  }
}
/** Three different products a shopper at (ax, az) can take; they leave the static layout. */
function choose(L: Layout, anchor: string, ax: number, az: number, yMin: number, yMax: number, n = 3) {
  const c = L.slots.filter((s) => s.free && s.at[1] >= yMin && s.at[1] <= yMax && s.at[2] * az > 0 && s.good !== "chocolate").sort((a, b) => Math.hypot(a.at[0] - ax, (a.at[1] - 0.85) * 0.5) - Math.hypot(b.at[0] - ax, (b.at[1] - 0.85) * 0.5));
  const seen = new Set<string>();
  for (const s of c) { if (seen.size >= n) break; if (seen.has(s.good)) continue; seen.add(s.good); L.slots.splice(L.slots.indexOf(s), 1); L.picks.push({ good: s.good, at: s.at, turn: s.turn, anchor }); }
}
function* stock(root: THREE.Object3D, L: Layout, accent: ColorName, tray: ColorName): Generator<void, void> {
  let n = 0;
  for (const s of L.slots) { if (++n % 24 === 0) yield; const o = fresh(s.good, s.q ?? 1); o.position.set(...s.at); o.rotation.order = "YXZ"; o.rotation.set(s.tilt, s.turn, 0); root.add(o); }
  const m = new Mesher();
  for (const t of L.tags) m.at(...t.at, () => m.at(0, 0, 0.004, () => { // price card in a coloured holder
    m.relief(S("porcelain"), [[-0.06, -0.034], [0.06, -0.034], [0.06, 0.034], [-0.06, 0.034]], 0.008, 0.004);
    m.relief(S(accent), [[-0.056, -0.03], [-0.03, -0.03], [-0.03, 0.03], [-0.056, 0.03]], 0.0095, 0, false);
    m.relief(S("charcoal"), [[-0.016, 0.002], [0.04, 0.002], [0.04, 0.014], [-0.016, 0.014]], 0.0095, 0, false);
  }, { rx: -0.3 }), { ry: t.turn });
  for (const t of L.trays) m.at(...t.at, () => { const p = rrect(t.w, 0.084, 0.01, 1), c = S(tray); m.loft(p, [[0, 0, c], [0.05, 0, c], [0.054, 0.003, c], [0.054, 0.008, c], [0.008, 0.008, null]]); }, { ry: t.turn });
  root.add(m.done());
}

/* ------------------------------------------------------------- snack island */
const ISLE = { L: 1.598, tiers: [{ y: 0.2, r: 0.478 }, { y: 0.575, r: 0.355 }, { y: 0.945, r: 0.22 }], top: 1.3 } as const;
const ISLE_USE: [string, number, number][] = [["use-left", -0.75, 0.92], ["use-right", 0.75, 0.92], ["use-back", 0, -0.92]];
const ISLE_ROWS: Record<0 | 1, { front: Group[][]; back: Group[][]; ends: GoodName[][] }> = {
  0: {
    front: [[["cereal", 4], ["noodles", 4, 2], ["chipsYellow", 4], ["cookies", 3]], [["chocolate", 5], ["cookies", 4], ["noodles", 5], ["chocolate", 5]], [["chipsYellow", 5], ["chipsRed", 5], ["chipsGreen", 4]]],
    back: [[["cookies", 4], ["chipsRed", 4], ["cereal", 3], ["noodles", 4, 2]], [["noodles", 5], ["chocolate", 5], ["cookies", 4], ["chocolate", 5]], [["chipsGreen", 5], ["chipsYellow", 4], ["chipsRed", 5]]],
    ends: [["noodles", "noodles", "noodles", "noodles", "noodles"], ["cookies", "cookies", "cookies", "cookies"], ["noodles", "noodles"]],
  },
  1: {
    front: [[["canned", 5, 2], ["juiceOrange", 5], ["noodles", 4, 2], ["juiceGreen", 5]], [["jamRed", 5], ["canned", 5], ["jamPurple", 5], ["jamOrange", 5]], [["juiceOrange", 5], ["sodaRed", 5], ["juiceGreen", 5], ["sodaBlue", 5]]],
    back: [[["noodles", 4], ["juiceGreen", 5], ["canned", 5], ["noodles", 4]], [["jamOrange", 5], ["jamPurple", 5], ["canned", 5], ["jamRed", 5]], [["sodaBlue", 5], ["juiceOrange", 5], ["sodaRed", 5], ["juiceGreen", 5]]],
    ends: [["canned", "canned", "canned", "canned", "canned", "canned"], ["jamRed", "jamOrange", "jamPurple", "jamRed"], ["juiceGreen", "juiceOrange", "juiceGreen"]],
  },
};
function isleLayout(v: 0 | 1): Layout {
  const L: Layout = { slots: [], tags: [], trays: [], picks: [] }, rnd = rng(41 + v * 7), spec = ISLE_ROWS[v];
  ISLE.tiers.forEach((t, i) => {
    row(L, spec.front[i]!, 0, ISLE.L * 2 - 0.06, t.y, t.r, rnd); row(L, spec.back[i]!, 0, ISLE.L * 2 - 0.06, t.y, t.r, rnd, { turn: Math.PI });
    const list = spec.ends[i]!, n = list.length, g = R[list[0]!], rad = t.r - 0.02 - g.d / 2, step = 2 * Math.asin(Math.min(1, (g.w + 0.014) / 2 / rad));
    for (const s of [1, -1]) {
      for (const [k, good] of list.entries()) { const a = (s * Math.PI) / 2 + (k - (n - 1) / 2) * step; L.slots.push({ good, at: [s * ISLE.L + Math.sin(a) * rad, t.y, Math.cos(a) * rad], turn: a, tilt: 0, free: false, q: 2 }); }
      L.tags.push({ at: [s * (ISLE.L + t.r), t.y - 0.02, 0], turn: (s * Math.PI) / 2 });
    }
  });
  for (const [n, x, z] of ISLE_USE) choose(L, n, x, z, 0.5, 1.1);
  return L;
}
const isle: Record<0 | 1, Layout> = { 0: isleLayout(0), 1: isleLayout(1) };
/** Products the game places on the shelf and lets a character take (variant 0, and variant 1 for the second island). */
export const snackPicks: Pick[] = isle[0].picks;
export const snackPicks1: Pick[] = isle[1].picks;

const useAnchors = (list: [string, number, number][], face?: (n: string) => number): Anchor[] => list.map(([name, x, z]) => ({ name, at: [x, 0, z], facing: face?.(name) ?? (z > 0 ? Math.PI : 0), pose: "stand", approach: [x, z] }));

/** Double-sided island with rounded ends. Variant 0: crisps and biscuits, variant 1: jars, tins and drinks. */
export function buildSnackShelf(variant: 0 | 1 = 0): Piece { return run(shelfSlices(variant)); }
/** The same in slices. */
export function* shelfSlices(variant: 0 | 1 = 0): Generator<void, Piece> {
  const g = new THREE.Group(), m = new Mesher(), soft: ColorName = variant ? "sky" : "sage", accent: ColorName = variant ? "denim" : "terracotta";
  const { L, tiers, top } = ISLE, W = S("oak"), P = S("cream"), A = S(soft);
  m.loft(stadium(L, 0.42), [[0, 0, S(variant ? "denim" : "pine")], [0.07, 0]]);                                                  // recessed kick
  m.loft(stadium(L, 0.468), [[0.055, 0.03, P], [0.07, 0.008, P], [0.082, 0, P], [0.118, 0, A], [0.142, 0, P], [0.165, 0]]); // plinth with a colour band
  tiers.forEach(({ y, r }, i) => { const h = 0.04; m.loft(stadium(L, r, i ? 10 : 14), [[y - h, 0.018, W], [y - h * 0.62, 0, W], [y - h * 0.34, 0, W], [y, 0.02]], W, i ? W : null); });
  m.loft(stadium(L, 0.032, 5), [[tiers[0].y, 0, A], [top - 0.02, 0]]);                                          // back panel
  m.loft(stadium(L + 0.012, 0.062, 7), [[top - 0.036, 0.016, W], [top - 0.02, 0, W], [top - 0.012, 0, W], [top, 0.014]], W, W); // low top board
  for (const x of [-L, -L / 3, L / 3, L]) m.at(x, tiers[0].y, 0, () => m.box(P, 0.05, top - 0.036 - tiers[0].y, 0.092, 0.012, { bottom: false }));
  g.add(m.done());
  yield;
  yield* stock(g, isle[variant], accent, variant ? "sky" : "blush");
  fold(g);
  return piece(`snack-shelf-${variant}`, g, { label: "零食飲料麵包區", footprint: [4.2, 1], height: top, anchors: useAnchors(ISLE_USE) });
}

/* ------------------------------------------------------------- drinks fridge */
const FR = { w: 4.74, y0: 0.06, y1: 1.835, bar: 0.085, zf: 0.3, zb: -0.4, door: 1.16, levels: [{ y: 0.205, z: 0.25 }, { y: 0.56, z: 0.225 }, { y: 0.915, z: 0.165 }, { y: 1.27, z: 0.09 }] } as const;
const SLOPE = 0.05;
const FR_USE: [string, number, number][] = [["use-left", -1.4, 0.82], ["use-right", 1.4, 0.82]];
// per door, from the lowest shelf up
const FR_ROWS: Group[][][] = [
  [[["milk", 7]], [["milk", 4], ["milkPink", 3]], [["yogurt", 7, 2]], [["cheese", 4]]],
  [[["water", 8]], [["milkPink", 3], ["milk", 4]], [["juiceOrange", 4], ["yogurt", 4, 2]], [["yogurt", 4], ["cheese", 2]]],
  [[["water", 8]], [["juiceOrange", 8]], [["juiceGreen", 4], ["water", 4]], [["sodaRed", 4], ["sodaBlue", 4]]],
  [[["juiceGreen", 8]], [["juiceGreen", 4], ["juiceOrange", 4]], [["sodaRed", 8]], [["sodaBlue", 8]]],
];
const doorX = (i: number) => (i - 1.5) * FR.door;
function fridgeLayout(): Layout {
  const L: Layout = { slots: [], tags: [], trays: [], picks: [] }, rnd = rng(77);
  FR_ROWS.forEach((d, i) => d.forEach((g, k) => { const { y, z } = FR.levels[k]!; row(L, g, doorX(i), FR.door - 0.07, y, z, rnd, { slope: SLOPE, gaps: 0.2 }); }));
  L.tags = [];
  choose(L, "use-left", -0.92, 1, 0.4, 1.2); choose(L, "use-right", 0.92, 1, 0.4, 1.2);
  return L;
}
const fridge = fridgeLayout();
export const fridgePicks: Pick[] = fridge.picks;

/** Wavy band in the XY plane, counter-clockwise. */
const wave = (len: number, amp: number, t: number, n = 12): V2[] => { const y = (k: number) => Math.sin((k / n) * Math.PI * 4) * amp, x = (k: number) => (k / n - 0.5) * len; return [...Array.from({ length: n + 1 }, (_, k): V2 => [x(k), y(k) - t / 2]), ...Array.from({ length: n + 1 }, (_, k): V2 => [x(n - k), y(n - k) + t / 2])]; };
export function buildDrinkFridge(): Piece { return run(fridgeSlices()); }
/** The same in slices. */
export function* fridgeSlices(): Generator<void, Piece> {
  const g = new THREE.Group(), m = new Mesher(), F = S("sage"), I = S("porcelain"), T = S("cream"), W = S("oak"), { w, y0, y1, bar, zf, zb } = FR, H = y1 - y0, cy = (y0 + y1) / 2;
  const upright = (f: () => void) => m.at(0, cy, 0, f, { rx: Math.PI / 2 }); // loft axis along +Z
  // recessed kick with air slots, and a slim cream foot rail on top of it
  m.at(0, 0, -0.04, () => m.loft(rrect(w - 0.2, 0.6, 0.12, 3), [[0, 0, S("pine")], [0.12, 0]]));
  for (let i = 0; i < 4; i++) for (const y of [0.022, 0.044]) m.at(doorX(i), y, 0.26, () => m.quad(S("sage"), [-0.36, 0, 0.0015], [0.36, 0, 0.0015], [0.36, 0.009, 0.0015], [-0.36, 0.009, 0.0015], [0, 0, 1]));
  // rounded frame: outside skin, thick soft front edge, face, inside return
  upright(() => m.loft(rrect(w, H, 0.19, 6), [[zb, 0.012, F], [zb + 0.012, 0, F], [zf - 0.075, 0, F], [zf - 0.035, 0.009, F], [zf - 0.008, 0.034, F], [zf, 0.058, F], [zf, bar - 0.01, F], [zf - 0.01, bar, F], [zf - 0.05, bar, I], [zb + 0.04, bar]]));
  // side cheeks: a raised cream panel with a snow star, so the ends are no blank boxes
  for (const s of [1, -1]) m.at(s * (w / 2 - 0.001), 0.95, -0.075, () => {
    m.relief(T, rrect(0.46, 1.36, 0.13, 4).p.slice().reverse(), 0.014, 0.008);
    m.relief(S("sky"), rrect(0.38, 1.28, 0.095, 4).p.slice().reverse(), 0.0175, 0.003);
    m.at(0, 0.3, 0.0165, () => { m.dome(I, 0.135, 0.135, 0.012, 20); for (let i = 0; i < 6; i++) m.at(0, 0, 0.0095, () => { m.relief(S("denim"), [[0, -0.009], [0.092, -0.009], [0.1, 0], [0.092, 0.009], [0, 0.009]], 0.006, 0.003); for (const q of [1, -1]) m.at(0.054, 0, 0, () => m.relief(S("denim"), [[0, -0.0075], [0.036, -0.0075], [0.036, 0.0075], [0, 0.0075]], 0.0055, 0.002), { rz: q * 0.95 }); }, { rz: (i * Math.PI) / 3 + Math.PI / 6 }); });
    for (const [y, a] of [[-0.12, 0.02], [-0.27, 0.02], [-0.42, 0.02]] as const) m.at(0, y, 0.0165, () => m.relief(I, wave(0.3, a, 0.02, 18), 0.003, 0, false));
  }, { ry: (s * Math.PI) / 2 });
  yield;
  // wooden crown board: closes the top and carries the sign
  m.at(0, 1.796, -0.01, () => m.loft(rrect(4.8, 0.78, 0.16, 5), [[0, 0.05, W], [0.012, 0.018, W], [0.03, 0.002, W], [0.052, 0, W], [0.074, 0.006, W], [0.089, 0.03]], W, W));
  const X = w / 2 - bar, lo = y0 + bar, hi = y1 - bar;
  m.quad(I, [-X, lo, zb + 0.04], [X, lo, zb + 0.04], [X, hi, zb + 0.04], [-X, hi, zb + 0.04], [0, 0, 1]);
  m.quad(F, [X, y0 + 0.1, zb], [-X, y0 + 0.1, zb], [-X, y1 - 0.1, zb], [X, y1 - 0.1, zb], [0, 0, -1]);
  const glow = mat("glowWarm", "glow");
  // shelves: thin, white, leaning a little to the front, with a cream nose
  FR.levels.forEach(({ y, z }, k) => { const d = z - zb - 0.05; m.at(0, y, z, () => { m.at(0, -0.024, -d / 2, () => m.box(I, 2 * X - 0.004, 0.024, d, 0.006, { bottom: k > 0 })); m.at(0, -0.026, 0.002, () => m.box(T, 2 * X - 0.004, 0.03, 0.016, 0.005)); m.at(0, -0.045, 0, () => m.box(glow, 2 * X - 0.004, 0.02, 0.014, 0.005)); }, { rx: SLOPE }); });
  // light: a strip under every shelf nose, under the top edge and on every post
  m.at(0, hi - 0.022, zf - 0.1, () => m.box(glow, 2 * X - 0.1, 0.02, 0.03, 0.008));
  for (const x of [-X + 0.02, -FR.door, 0, FR.door, X - 0.02]) { m.at(x, lo, zf - 0.03, () => m.box(T, 0.04, hi - lo, 0.03, 0.008, { bottom: false })); m.at(x, lo + 0.03, zf - 0.052, () => m.box(glow, 0.018, hi - lo - 0.08, 0.016, 0.005, { bottom: false })); }
  // slim motor cover at the back of the roof
  m.at(0, 1.884, zb + 0.2, () => { m.loft(rrect(w - 0.9, 0.26, 0.1, 4), [[0, 0, T], [0.04, 0, T], [0.054, 0.006, T], [0.062, 0.022]], T); for (const x of [-1.2, 1.2]) for (const z of [-0.045, 0, 0.045]) m.at(x, 0.0645, z, () => m.quad(S("sage"), [-0.27, 0, 0.009], [0.27, 0, 0.009], [0.27, 0, -0.009], [-0.27, 0, -0.009], [0, 1, 0])); });
  g.add(m.done());
  yield;
  yield* stock(g, fridge, "terracotta", "blush");
  yield;

  // doors: thin rounded frames; 1 and 4 hinge at the outer sides, 2 and 3 in the middle
  const dw = FR.door - 0.014, dh = H - bar - 0.045, doors: THREE.Group[] = [], open = [0, 0, 0, 0];
  const signs = [-1, 1, -1, 1]; // -1 = hinge at the left edge
  for (let i = 0; i < 4; i++) {
    const h = signs[i]!, d = new THREE.Group(), q = new Mesher(), cx = (-h * dw) / 2; d.name = `mv-door-${i + 1}`;
    q.at(cx, 0, 0, () => {
      q.at(0, 0, 0, () => q.loft(rrect(dw, dh, 0.05, 3), [[0.004, 0.004, T], [0.012, 0, T], [0.034, 0, T], [0.044, 0.01, T], [0.044, 0.04, T], [0.004, 0.044, T], [0.004, 0.004]]), { rx: Math.PI / 2 });
      const gy = dh / 2 - 0.042, G = mat("glass", "glass");
      // clear glass: only its reflections are drawn, so that the drinks keep their colours
      const streak = (x: number, w0: number, z: number) => { const k = gy * 0.62, a: V3 = [x - k, -gy, z], b: V3 = [x - k + w0, -gy, z], c: V3 = [x + k + w0, gy, z], e: V3 = [x + k, gy, z]; q.quad(G, a, b, c, e, [0, 0, 1]); q.quad(G, b, a, e, c, [0, 0, -1]); };
      streak(-0.06, 0.13, 0.024); streak(0.13, 0.04, 0.024);
    });
    d.add(q.done());
    const hx = -h * (dw - 0.024), hy = -0.06, B = S("honey"); // upright rounded handle on two feet
    const k = new Mesher(); k.at(hx, hy - 0.24, 0.074, () => k.loft(circ(0.017, 8), [[0, 0.012, B], [0.01, 0.002, B], [0.03, 0, B], [0.45, 0, B], [0.47, 0.002, B], [0.48, 0.012]], B, B));
    for (const y of [-0.18, 0.18]) k.at(hx, hy + y, 0.04, () => k.loft(circ(0.011, 6), [[0, 0, B], [0.03, 0, null]]), { rx: Math.PI / 2 });
    d.add(k.done()); fold(d);
    d.position.set(doorX(i) + (h * dw) / 2, cy + 0.006, zf); g.add(d); doors.push(d);
  }
  const apply = () => doors.forEach((d, i) => { const mate = i === 1 ? open[2]! : i === 2 ? open[1]! : 0, max = (100 - 13 * mate) * (Math.PI / 180), e = open[i]!; d.rotation.y = signs[i]! * max * e * e * (3 - 2 * e); });
  g.userData.openDoor = (n: number, k: number) => { if (n >= 1 && n <= 4) { open[n - 1] = Math.min(1, Math.max(0, k)); apply(); } };
  fold(g);
  // a shopper stands beside the swing of the middle door and looks in at an angle
  return piece("drink-fridge", g, { label: "零食飲料麵包區", footprint: [4.8, 0.8], height: 1.9, anchors: useAnchors(FR_USE, (n) => (n === "use-left" ? Math.PI - 0.55 : Math.PI + 0.55)) }, (k) => (g.userData.openDoor as (n: number, k: number) => void)(2, k));
}

/* -------------------------------------------------------------- sign pictures */
/** Outline with rounded corners. */
const soft = (pts: V2[], r: number, n = 3): V2[] => pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length]!, b = pts[(i + 1) % pts.length]!, la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), ra = Math.min(r, la * 0.45), rb = Math.min(r, lb * 0.45);
  const A: V2 = [p[0] + ((a[0] - p[0]) / la) * ra, p[1] + ((a[1] - p[1]) / la) * ra], B: V2 = [p[0] + ((b[0] - p[0]) / lb) * rb, p[1] + ((b[1] - p[1]) / lb) * rb];
  return Array.from({ length: n + 1 }, (_, k): V2 => { const t = k / n, u = 1 - t; return [u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]; });
});
const iconCache = new Map<string, THREE.Group>();
const icon = (k: string, f: (s: Mesher) => void): Good => () => { let g = iconCache.get(k); if (!g) { const s = new Mesher(); f(s); iconCache.set(k, (g = s.done())); } return g.clone(); };
export const iconMilk: Good = icon("milk", (s) => s.at(0, -0.006, 0, () => {
  s.relief(S("linen"), soft([[-0.165, -0.215], [0.062, -0.215], [0.165, -0.18], [0.165, 0.1], [0.105, 0.175], [0.105, 0.23], [-0.115, 0.23], [-0.115, 0.175], [-0.165, 0.07]], 0.022), 0.02, 0.006);
  s.relief(S("porcelain"), soft([[-0.165, -0.135], [0.06, -0.135], [0.06, 0.068], [-0.165, 0.068]], 0.008), 0.034, 0.005);
  s.relief(S("denim"), soft([[-0.165, -0.215], [0.06, -0.215], [0.06, -0.135], [-0.165, -0.135]], 0.012), 0.034, 0.005);
  s.relief(S("denim"), soft([[0.066, -0.213], [0.165, -0.18], [0.165, -0.1], [0.066, -0.133]], 0.01), 0.028, 0.005);
  s.relief(S("linen"), soft([[0.066, -0.13], [0.165, -0.097], [0.165, 0.098], [0.066, 0.066]], 0.01), 0.028, 0.005);
  s.relief(S("porcelain"), soft([[-0.163, 0.076], [0.058, 0.076], [0.102, 0.172], [-0.113, 0.172]], 0.01), 0.03, 0.006);
  s.relief(S("linen"), soft([[0.07, 0.078], [0.16, 0.106], [0.11, 0.168]], 0.008), 0.024, 0.005);
  s.relief(S("denim"), soft([[-0.117, 0.178], [0.107, 0.178], [0.107, 0.232], [-0.117, 0.232]], 0.014), 0.036, 0.007);
  s.at(0.02, 0.124, 0.028, () => { s.relief(S("denim"), ring(0.024, 14, 1.1, 0.85), 0.014, 0.005); });
  s.at(-0.082, 0.0, 0.032, () => s.relief(S("charcoal"), soft(PATCH.map(([x, y]): V2 => [x * 1.75, y * 1.75]), 0.012, 2), 0.01, 0.004));
  s.at(0.022, -0.09, 0.032, () => s.relief(S("charcoal"), soft(PATCH.map(([x, y]): V2 => [-x * 0.95, y * 0.95]).reverse(), 0.008, 2), 0.01, 0.004));
}, { s: 0.93 }));
export const iconCookie: Good = icon("cookie", (s) => {
  const bites: [number, number, number][] = [[0.205, 0.13, 0.062], [0.135, 0.205, 0.062], [0.215, 0.215, 0.09]];
  const rim = (R0: number, grow: number, n = 48): V2[] => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, u: V2 = [Math.cos(a), Math.sin(a)]; let r = R0 * (1 + 0.012 * Math.sin(a * 5) + 0.01 * Math.sin(a * 3 + 1));
    for (const [x, y, q0] of bites) { const q = q0 + grow, b = u[0] * x + u[1] * y, d = q * q - (x * x + y * y) + b * b; if (d > 0 && b > 0) r = Math.min(r, b - Math.sqrt(d)); }
    return [u[0] * r, u[1] * r];
  });
  s.relief(S("honey"), rim(0.2, 0), 0.03, 0.012);
  s.relief(S("oak"), rim(0.176, 0.02), 0.037, 0.008);
  for (const [x, y, r] of [[-0.09, 0.075, 0.03], [0.005, 0.1, 0.024], [-0.03, 0.005, 0.03], [0.075, 0.02, 0.026], [-0.115, -0.04, 0.024], [0.035, -0.085, 0.03], [-0.05, -0.115, 0.024], [0.125, -0.06, 0.022]] as const)
    s.at(x, y, 0.034, () => s.dome(S("walnut"), r, r * 0.9, 0.02, 12, 3));
});
