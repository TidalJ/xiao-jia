/* Clinic reception: desk, stool, medicine cabinet, two posters, first-aid stand and the clinic sign.
   Everything is built in code; no outside models. */
import * as THREE from "three";
import { C, mat, mergeStatic, piece, put } from "../shared/kit";
import { fit, cyl, sph, torus } from "./fit";
import type { Piece, PutOpts } from "../shared/kit";

/* ------------------------------------------------------------------ */
/* small geometry tools: few triangles, but shaded like real roundings */
/* ------------------------------------------------------------------ */
type V3 = [number, number, number];
/** point of an outline with its outward normal */
interface Pt { x: number; y: number; nx: number; ny: number }

class Buf {
  p: number[] = []; n: number[] = [];
  /** one triangle; it turns itself towards its normals, so the order of the corners never matters */
  tri(a: V3, b: V3, c: V3, na: V3, nb: V3 = na, nc: V3 = na) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    if (gx * gx + gy * gy + gz * gz < 1e-16) return;
    const out = gx * (na[0] + nb[0] + nc[0]) + gy * (na[1] + nb[1] + nc[1]) + gz * (na[2] + nb[2] + nc[2]) >= 0;
    if (out) { this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc); }
    else { this.p.push(...a, ...c, ...b); this.n.push(...na, ...nc, ...nb); }
  }
  quad(a: V3, b: V3, c: V3, d: V3, na: V3, nb: V3 = na, nc: V3 = na, nd: V3 = na) { this.tri(a, b, c, na, nb, nc); this.tri(a, c, d, na, nc, nd); }
  geo(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((this.p.length / 3) * 2).fill(0), 2));
    return g;
  }
}

/** Box with a soft edge: 44 triangles, faces keep their own normal and the edge band blends between them.
    `skip` leaves out faces nobody sees: b bottom, t top, k back. */
function bbox(w: number, h: number, d: number, r = 0.012, skip = ""): THREE.BufferGeometry {
  const q = Math.min(r, w / 2.02, h / 2.02, d / 2.02), half: V3 = [w / 2, h / 2, d / 2], b = new Buf();
  const gone = (ax: number, s: number) => (ax === 1 && s < 0 && skip.includes("b")) || (ax === 1 && s > 0 && skip.includes("t")) || (ax === 2 && s < 0 && skip.includes("k"));
  const v = (s: V3, ax: number): V3 => [0, 1, 2].map((i) => s[i]! * (half[i]! - (i === ax ? 0 : q))) as V3;
  const nn = (s: V3, ax: number): V3 => [0, 1, 2].map((i) => (i === ax ? s[i]! : 0)) as V3;
  const S = [-1, 1];
  for (let a = 0; a < 3; a++) {
    const e = (a + 1) % 3, f = (a + 2) % 3;
    for (const s of S) {
      if (gone(a, s)) continue;
      const c = (x: number, y: number) => { const k: V3 = [0, 0, 0]; k[a] = s; k[e] = x; k[f] = y; return k; };
      b.quad(v(c(-1, -1), a), v(c(1, -1), a), v(c(1, 1), a), v(c(-1, 1), a), nn(c(1, 1), a));
    }
    for (const s of S) for (const t of S) { // edges between axis e and f, running along a
      if (gone(e, s) || gone(f, t)) continue;
      const c = (z: number) => { const k: V3 = [0, 0, 0]; k[a] = z; k[e] = s; k[f] = t; return k; };
      b.quad(v(c(-1), e), v(c(1), e), v(c(1), f), v(c(-1), f), nn(c(1), e), nn(c(1), e), nn(c(1), f), nn(c(1), f));
    }
  }
  for (const x of S) for (const y of S) for (const z of S) {
    if (gone(1, y) || gone(2, z)) continue;
    const s: V3 = [x, y, z];
    b.tri(v(s, 0), v(s, 1), v(s, 2), nn(s, 0), nn(s, 1), nn(s, 2));
  }
  return b.geo();
}

/** closed polygon (counter-clockwise) with every corner rounded, with exact normals */
function roundPoly(pts: [number, number][], r: number | number[], most = 5, exact = false): Pt[] {
  const out: Pt[] = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n]!, p = pts[i]!, c = pts[(i + 1) % n]!;
    const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]), l2 = Math.hypot(c[0] - p[0], c[1] - p[1]);
    const d1 = [(p[0] - a[0]) / l1, (p[1] - a[1]) / l1], d2 = [(c[0] - p[0]) / l2, (c[1] - p[1]) / l2];
    const phi = Math.atan2(d1[0]! * d2[1]! - d1[1]! * d2[0]!, d1[0]! * d2[0]! + d1[1]! * d2[1]!), sg = Math.sign(phi) || 1;
    let rr = typeof r === "number" ? r : r[i]!;
    const tan = Math.tan(Math.abs(phi) / 2);
    rr = Math.min(rr, (Math.min(l1, l2) / 2.001) / tan);
    const sx = p[0] - d1[0]! * rr * tan, sy = p[1] - d1[1]! * rr * tan;
    const cx = sx - d1[1]! * rr * sg, cy = sy + d1[0]! * rr * sg;
    const a0 = Math.atan2(-d1[0]!, d1[1]!), seg = exact ? most : fit(rr, most, phi);
    for (let k = 0; k <= seg; k++) {
      const an = a0 + (phi * k) / seg, nx = Math.cos(an), ny = Math.sin(an);
      out.push({ x: cx + nx * rr * sg, y: cy + ny * rr * sg, nx, ny });
    }
  }
  return out;
}
const rrect = (w: number, h: number, r: number, seg = 5, exact = false) => roundPoly([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r, seg, exact);
const circle = (r: number, most = 24, seg = fit(r, most)): Pt[] => Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return { x: c * r, y: s * r, nx: c, ny: s }; });
/** plus sign, `s` wide, arms `a` thick */
const plus = (s: number, a: number, r: number) => {
  const o = s / 2, i = a / 2;
  return roundPoly([[-i, -o], [i, -o], [i, -i], [o, -i], [o, i], [i, i], [i, o], [-i, o], [-i, i], [-o, i], [-o, -i], [-i, -i]], [r, r, r * 0.5, r, r, r * 0.5, r, r, r * 0.5, r, r, r * 0.5], 1);
};

/** Plate: an outline in x/y, back at z = 0, front at z = depth, with a rounded front edge (bs = steps, 0 = straight). */
function plate(o: Pt[], depth: number, r = 0.012, bs = 1, back = false, cap = true): THREE.BufferGeometry {
  const b = new Buf(), n = o.length;
  const ring = (k: number): { p: V3; n: V3 }[] => {
    const a = bs ? (k / bs) * (Math.PI / 2) : 0, ca = Math.cos(a), sa = Math.sin(a);
    return o.map((q) => ({ p: [q.x - q.nx * r * (1 - ca), q.y - q.ny * r * (1 - ca), depth - r + r * sa], n: [q.nx * ca, q.ny * ca, sa] }));
  };
  let prev = o.map((q) => ({ p: [q.x, q.y, 0] as V3, n: [q.nx, q.ny, 0] as V3 }));
  for (let k = 0; k <= bs; k++) {
    const cur = ring(k);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.quad(prev[i]!.p, prev[j]!.p, cur[j]!.p, cur[i]!.p, prev[i]!.n, prev[j]!.n, cur[j]!.n, cur[i]!.n); }
    prev = cur;
  }
  const face = (ps: V3[], nz: number) => {
    for (const t of THREE.ShapeUtils.triangulateShape(ps.map((p) => new THREE.Vector2(p[0], p[1])), [])) b.tri(ps[t[0]!]!, ps[t[1]!]!, ps[t[2]!]!, [0, 0, nz]);
  };
  if (cap) face(prev.map((q) => q.p), 1);
  if (back) face(o.map((q) => [q.x, q.y, 0]), -1);
  return b.geo();
}
/** Picture-frame ring: `o` and `i` must have the same number of points */
function ring(o: Pt[], i: Pt[], depth: number, r = 0.012): THREE.BufferGeometry {
  const b = new Buf(), n = o.length;
  for (let a = 0; a < n; a++) {
    const c = (a + 1) % n, O = o[a]!, P = o[c]!, I = i[a]!, J = i[c]!;
    const at = (q: Pt, s: number, z: number): V3 => [q.x - q.nx * s, q.y - q.ny * s, z], nr = (q: Pt, s: number): V3 => [q.nx * s, q.ny * s, 0], f: V3 = [0, 0, 1];
    b.quad(at(O, 0, 0), at(P, 0, 0), at(P, 0, depth - r), at(O, 0, depth - r), nr(O, 1), nr(P, 1), nr(P, 1), nr(O, 1));
    b.quad(at(O, 0, depth - r), at(P, 0, depth - r), at(P, r, depth), at(O, r, depth), nr(O, 1), nr(P, 1), f, f);
    b.quad(at(O, r, depth), at(P, r, depth), at(J, -r, depth), at(I, -r, depth), f);
    b.quad(at(I, -r, depth), at(J, -r, depth), at(J, 0, depth - r), at(I, 0, depth - r), f, f, nr(J, -1), nr(I, -1));
    b.quad(at(I, 0, depth - r), at(J, 0, depth - r), at(J, 0, 0), at(I, 0, 0), nr(I, -1), nr(J, -1), nr(J, -1), nr(I, -1));
  }
  return b.geo();
}
/** Slab: an outline seen from above (y of the outline = -z of the room), from height y0 to y1, rounded top edge. */
const slab = (o: Pt[], y0: number, y1: number, r = 0.012, bs = 1, bottom = false, top = true) => plate(o, y1 - y0, r, bs, bottom, top).rotateX(-Math.PI / 2).translate(0, y0, 0);

/** Turned shape, [radius, y] from bottom to top: edges sharper than 50 degrees stay crisp, the rest is smooth; no empty triangles at the axis */
function turn(pts: [number, number][], seg = 18): THREE.BufferGeometry {
  seg = fit(Math.max(...pts.map((p) => p[0])), seg);
  const b = new Buf(), en = pts.slice(1).map((q, i) => { const dx = q[0] - pts[i]![0], dy = q[1] - pts[i]![1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l] as const; });
  const nrm = (e: number, o: number) => { const a = en[e]!, c = en[o]; if (!c || a[0] * c[0] + a[1] * c[1] < 0.64) return a; const x = a[0] + c[0], y = a[1] + c[1], l = Math.hypot(x, y); return [x / l, y / l] as const; };
  for (let e = 0; e < en.length; e++) {
    const A = pts[e]!, B = pts[e + 1]!, na = nrm(e, e - 1), nb = nrm(e, e + 1);
    for (let i = 0; i < seg; i++) {
      const c = [i, i + 1].map((k) => [Math.sin((k / seg) * Math.PI * 2), Math.cos((k / seg) * Math.PI * 2)] as const);
      const P = (q: [number, number], k: number): V3 => [q[0] * c[k]![0], q[1], q[0] * c[k]![1]], N = (n: readonly [number, number], k: number): V3 => [n[0] * c[k]![0], n[1], n[0] * c[k]![1]];
      b.quad(P(A, 0), P(A, 1), P(B, 1), P(B, 0), N(na, 0), N(na, 1), N(nb, 1), N(nb, 0));
    }
  }
  return b.geo();
}
/** Bent tube through points */
const tube = (pts: V3[], r: number, seg = 14, rad = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, fit(r, rad));

/** Text or picture on a flat plane, unlit, in its own "mv-" group */
function picture(w: number, h: number, pw: number, ph: number, draw: (c: CanvasRenderingContext2D) => void, name: string, clear = false): THREE.Group {
  const cv = document.createElement("canvas"); cv.width = pw; cv.height = ph;
  const c = cv.getContext("2d"); if (c) draw(c);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const g = new THREE.Group(); g.name = name;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: clear, depthWrite: !clear }));
  m.castShadow = m.receiveShadow = false;
  g.add(m);
  return g;
}
/** Unlit warm light that can fade out: rows of points with an opacity each, closed along the outline */
function lightBand(rows: { p: V3[]; a: number }[]): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0, n = rows[r]!.p.length; i < n; i++) {
    const j = (i + 1) % n, A = rows[r]!, B = rows[r + 1]!;
    for (const [q, k] of [[A, i], [A, j], [B, j], [A, i], [B, j], [B, i]] as const) { pos.push(...q.p[k]!); col.push(1, 1, 1, q.a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.computeVertexNormals();
  return g;
}
const lightMat = (name: string) => new THREE.MeshBasicMaterial({ name, color: C.glowWarm, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
/** Upholstered pad: an outline that puffs up to `f` in front and `k` behind, bent round a centre `bend` in front of it */
function cushion(o: Pt[], f: number, k: number, bend: number): THREE.BufferGeometry {
  const b = new Buf(), R = [1, 0.965, 0.82, 0.45];
  const wrap = (x: number, y: number, z: number, n: V3): { p: V3; n: V3 } => {
    const a = x / bend, c = Math.cos(a), s = Math.sin(a), r = bend - z;
    return { p: [s * r, y, bend - c * r], n: [n[0] * c - n[2] * s, n[1], n[2] * c + n[0] * s] };
  };
  for (const [d, sg] of [[f, 1], [k, -1]] as const) {
    const rows = R.map((t) => o.map((q) => { const e = t ** 7; return wrap(q.x * t, q.y * t, sg * d * Math.sqrt(Math.max(0, 1 - t ** 7)), [q.nx * e, q.ny * e, sg * Math.sqrt(1 - e * e)]); }));
    const mid = wrap(0, 0, sg * d, [0, 0, sg]);
    for (let i = 0; i < o.length; i++) {
      const j = (i + 1) % o.length;
      for (let r = 0; r < rows.length - 1; r++) { const A = rows[r]!, B = rows[r + 1]!; b.quad(A[i]!.p, A[j]!.p, B[j]!.p, B[i]!.p, A[i]!.n, A[j]!.n, B[j]!.n, B[i]!.n); }
      const L = rows[rows.length - 1]!; b.tri(L[i]!.p, L[j]!.p, mid.p, L[i]!.n, L[j]!.n, mid.n);
    }
  }
  return b.geo();
}
const FONT = "'PingFang TC','Noto Sans TC','Microsoft JhengHei','WenQuanYi Zen Hei',sans-serif";
/** mix of two palette colours, for canvases only */
const mix = (a: string, b: string, k: number) => `#${new THREE.Color(a).convertLinearToSRGB().lerp(new THREE.Color(b).convertLinearToSRGB(), k).convertSRGBToLinear().getHexString()}`;
const own = (parent: THREE.Object3D, name: string, at: V3 = [0, 0, 0]) => { const g = new THREE.Group(); g.name = name; g.position.set(...at); parent.add(g); return g; };
const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, o: PutOpts = {}) => put(parent, g, m, o);

/** rose cross on a round porcelain badge, facing +Z, back at z = 0 */
function badge(parent: THREE.Object3D, r: number, at: V3, disc: THREE.Material, cross: THREE.Material, depth = 0.03) {
  add(parent, plate(circle(r, 26), depth, depth * 0.45, depth > 0.03 ? 2 : 1), disc, { at });
  add(parent, plate(plus(r * 1.18, r * 0.42, r * 0.09), 0.02, 0.008), cross, { at: [at[0], at[1], at[2] + depth - 0.002], shadow: false });
}

/* ================================================================== */
/* 1. Reception desk                                                    */
/* ================================================================== */
interface Fr { x: number; z: number; nx: number; nz: number }
/** the front of the desk seen from above: a long soft curve whose two ends sweep back */
const deskPath = (() => {
  const A = 1.955, B = 1.055, N = 3.1, raw: [number, number][] = [];
  for (let i = 0; i <= 720; i++) {
    const t = Math.PI * (1 - i / 720), c = Math.cos(t), s = Math.sin(t);
    raw.push([A * Math.sign(c) * Math.abs(c) ** (2 / N), -0.55 + B * Math.abs(s) ** (2 / N)]);
  }
  const len = [0];
  for (let i = 1; i < raw.length; i++) len.push(len[i - 1]! + Math.hypot(raw[i]![0] - raw[i - 1]![0], raw[i]![1] - raw[i - 1]![1]));
  const total = len[len.length - 1]!;
  const pos = (s: number): [number, number] => {
    const q = Math.min(Math.max(s, 0), total); let k = 1;
    while (k < len.length - 1 && len[k]! < q) k++;
    const f = (q - len[k - 1]!) / Math.max(1e-9, len[k]! - len[k - 1]!), a = raw[k - 1]!, b = raw[k]!;
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
  const at = (s: number): Fr => {
    const p = pos(s), a = pos(s - 0.05), b = pos(s + 0.05), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { x: p[0], z: p[1], nx: -(b[1] - a[1]) / l, nz: (b[0] - a[0]) / l };
  };
  /** arc length where the front curve passes x */
  const sAt = (x: number) => { let k = 0; while (k < raw.length - 1 && raw[k]![0] < x) k++; return len[k]!; };
  return { at, total, sAt };
})();
/** strip along the desk front between two offsets (positive = towards the visitor), with rounded ends; outline for slab() */
function strip(s0: number, s1: number, out: number, inn: number, seg: number, endSeg = 6): Pt[] {
  const o: Pt[] = [], mid = (out + inn) / 2, r = (out - inn) / 2;
  const fr = Array.from({ length: seg + 1 }, (_, i) => deskPath.at(s0 + ((s1 - s0) * i) / seg));
  const P = (f: Fr, off: number, sg: number): Pt => ({ x: f.x + f.nx * off, y: -(f.z + f.nz * off), nx: f.nx * sg, ny: -f.nz * sg });
  for (const f of fr) o.push(P(f, out, 1));
  const end = (f: Fr, dir: 1 | -1) => {
    const cx = f.x + f.nx * mid, cy = -(f.z + f.nz * mid), a0 = Math.atan2(-f.nz * dir, f.nx * dir);
    for (let k = 1; k < endSeg; k++) { const a = a0 + (Math.PI * k) / endSeg; o.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) }); }
  };
  end(fr[seg]!, 1);
  for (let i = seg; i >= 0; i--) o.push(P(fr[i]!, inn, -1));
  end(fr[0]!, -1);
  return o;
}
/** upholstered channels on the curved front: each one a soft vertical cushion */
function channels(s0: number, s1: number, y0: number, y1: number, count: number, bulge: number): THREE.BufferGeometry {
  const b = new Buf(), U = [-1, -0.8, -0.3, 0.3, 0.8, 1], V = [-1, -0.94, 0.94, 1], w = (s1 - s0) / count;
  const h = (u: number, v: number) => -0.006 + (0.012 + bulge * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.6))) * Math.sqrt(Math.max(0, 1 - Math.abs(v) ** 18));
  for (let c = 0; c < count; c++) {
    /* the outer corners of the first and last cushion are rounded off */
    const side = c === 0 ? -1 : c === count - 1 ? 1 : 0, H = (u: number) => (y1 - y0) / 2 - (side ? 0.075 * (1 - Math.sqrt(1 - Math.max(0, u * side) ** 2.6)) : 0);
    const pt = (u: number, v: number): V3 => { const f = deskPath.at(s0 + (c + 0.5 + u * 0.5) * w), k = h(u, v) - (side && u * side > 0.99 ? 0.012 : 0); return [f.x + f.nx * k, (y0 + y1) / 2 + v * H(u), f.z + f.nz * k]; };
    const nr = (u: number, v: number): V3 => {
      const e = 0.05, a = pt(Math.max(-1, u - e), v), d = pt(Math.min(1, u + e), v), p = pt(u, Math.max(-0.999, v - 0.02)), q = pt(u, Math.min(0.999, v + 0.02));
      const n = new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]).cross(new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2])).normalize();
      return [n.x, n.y, n.z];
    };
    const g = U.map((u) => V.map((v) => ({ p: pt(u, v), n: nr(u, v) })));
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
      const q = [g[i]![j]!, g[i + 1]![j]!, g[i + 1]![j + 1]!, g[i]![j + 1]!] as const;
      b.quad(q[0].p, q[1].p, q[2].p, q[3].p, q[0].n, q[1].n, q[2].n, q[3].n);
    }
  }
  return b.geo();
}

function drawDeskScreen(c: CanvasRenderingContext2D) {
  const W = 400, H = 250;
  c.fillStyle = C.cream; c.fillRect(0, 0, W, H);
  c.fillStyle = C.sage; c.fillRect(0, 0, W, 58);
  c.fillStyle = C.porcelain; c.font = `700 32px ${FONT}`; c.textBaseline = "middle"; c.textAlign = "left"; c.fillText("今日掛號", 24, 31);
  const rows: [string, string][] = [[C.rose, "看診中"], [C.butter, "下一位"], [C.sky, "候診"]];
  rows.forEach(([col, t], i) => {
    const y = 72 + i * 58;
    c.fillStyle = C.porcelain; c.beginPath(); c.roundRect(20, y, 360, 48, 14); c.fill();
    c.fillStyle = col; c.beginPath(); c.arc(48, y + 24, 14, 0, 7); c.fill();
    c.fillStyle = C.linen; c.beginPath(); c.roundRect(76, y + 17, 120 - i * 18, 14, 7); c.fill();
    c.fillStyle = C.ink; c.font = `600 24px ${FONT}`; c.textAlign = "right"; c.fillText(t, 364, y + 25);
  });
}

export function buildReceptionDesk(): Piece {
  const g = new THREE.Group();
  const white = mat("porcelain", "satin"), oak = mat("oak", "satin"), sage = mat("sage", "fabric"), rose = mat("rose", "satin"), dark = mat("charcoal", "satin");
  const at = deskPath.at, sL = 0.2, sR = deskPath.sAt(0.83), top = 1.02, work = 0.69;

  /* front wall: recessed plinth, porcelain body, soft sage channels, glow strip, thick oak ledge */
  add(g, slab(strip(sL + 0.03, sR - 0.03, -0.035, -0.13, 20, 3), 0, 0.08, 0, 0, false, false), dark);
  add(g, slab(strip(sL, sR, 0, -0.17, 24, 7), 0.07, 0.97, 0, 0, false, false), white);
  add(g, channels(sL + 0.12, sR - 0.05, 0.155, 0.8, 17, 0.038), sage);
  add(g, slab(strip(sL - 0.02, sR + 0.02, 0.045, -0.3, 24, 8), 0.962, top, 0.022, 2, true), oak);
  /* a warm light strip under the ledge that washes down the body and over the worktop */
  const glowMat = lightMat("desk-glow"), glow = own(g, "mv-glow");
  const lit = strip(sL, sR, 0.006, -0.176, 24, 7).map((q): [number, number] => [q.x, -q.y]);
  add(glow, lightBand(([[0.962, 1], [0.915, 0.75], [0.8, 0]] as const).map(([y, al]) => ({ p: lit.map(([x, z]): V3 => [x, y, z]), a: al }))), glowMat).castShadow = false;

  /* badge with the cross, on the calm middle of the front */
  const f = at(deskPath.sAt(-0.45)), b = new THREE.Group();
  b.position.set(f.x + f.nx * 0.01, 0.485, f.z + f.nz * 0.01); b.rotation.y = Math.atan2(f.nx, f.nz);
  badge(b, 0.2, [0, 0, 0], white, rose, 0.042);
  g.add(b);

  /* one oak worktop: behind the ledge for the staff, and in the open for wheelchair users */
  const s1 = deskPath.total - 0.09, deck: Pt[] = [];
  const front = (s0: number, e: number, off: number, n: number) => { for (let i = 0; i <= n; i++) { const q = at(s0 + ((e - s0) * i) / n); deck.push({ x: q.x + q.nx * off, y: -(q.z + q.nz * off), nx: q.nx, ny: -q.nz }); } };
  front(sL + 0.02, sR - 0.03, -0.09, 14);
  front(sR - 0.01, s1, -0.004, 14);
  const last = deck[deck.length - 1]!, first = deck[0]!;
  for (let k = 1; k <= 4; k++) { const a = (k / 4) * (Math.PI / 2); deck.push({ x: last.x - 0.05 + Math.cos(a) * 0.05, y: 0.5 + Math.sin(a) * 0.05, nx: Math.cos(a), ny: Math.sin(a) }); }
  deck.push({ x: first.x + 0.05, y: 0.55, nx: 0, ny: 1 }, { x: first.x, y: 0.5, nx: -1, ny: 0 });
  add(g, slab(deck, work - 0.055, work, 0.018, 2, true), oak);

  /* the curved leg that carries the low end, in the same dress as the front */
  const e0 = deskPath.sAt(1.7), e1 = deskPath.total - 0.13;
  add(g, slab(strip(e0 + 0.03, e1 - 0.03, -0.085, -0.15, 8, 3), 0, 0.08, 0, 0, false, false), dark);
  add(g, slab(strip(e0, e1, -0.045, -0.19, 10, 6), 0.07, work - 0.05, 0, 0, false, false), white);
  /* knee space behind the low end: a set-back panel */
  add(g, bbox(0.95, 0.54, 0.05, 0.012), white, { at: [1.3, 0.365, -0.22] });

  /* staff side: two drawer units with a knee space between them */
  for (const [x, w] of [[-1.35, 0.62], [0.52, 0.62]] as const) {
    add(g, bbox(w - 0.06, 0.08, 0.46, 0.006, "bt"), dark, { at: [x, 0.04, -0.2] });
    add(g, bbox(w, 0.57, 0.56, 0.012, "t"), white, { at: [x, 0.355, -0.2] });
    [0.245, 0.17, 0.12].reduce((y, h) => {
      add(g, bbox(w - 0.03, h - 0.014, 0.024, 0.008, "k"), sage, { at: [x, y + h / 2, -0.489], rot: [0, Math.PI, 0] });
      add(g, bbox(0.16, 0.022, 0.024, 0.009, "k"), oak, { at: [x, y + h - 0.05, -0.511], rot: [0, Math.PI, 0] });
      return y + h;
    }, 0.085);
  }

  /* monitor, screen towards the staff */
  const mon = new THREE.Group(); mon.position.set(-0.86, work, -0.06); mon.rotation.y = Math.PI + 0.32;
  add(mon, slab(rrect(0.24, 0.17, 0.05, 3), 0, 0.016, 0.006), white);
  add(mon, bbox(0.07, 0.16, 0.022, 0.008, "bt"), white, { at: [0, 0.085, -0.035], rot: [-0.1, 0, 0] });
  add(mon, plate(rrect(0.56, 0.37, 0.035, 3), 0.02, 0.008), white, { at: [0, 0.29, -0.012] });
  add(mon, plate(rrect(0.56, 0.37, 0.035, 3), 0.026, 0.012), white, { at: [0, 0.29, -0.012], rot: [0, Math.PI, 0] });
  add(mon, plate(circle(0.035, 14), 0.008, 0.003), sage, { at: [0, 0.31, -0.036], rot: [0, Math.PI, 0], shadow: false });
  g.add(mon);
  const scr = picture(0.512, 0.32, 400, 250, drawDeskScreen, "mv-screen");
  scr.position.set(0, 0.29, 0.0125); mon.add(scr);
  /* keyboard and mouse */
  const kb = new THREE.Group(); kb.position.set(-0.5, work, -0.36); kb.rotation.y = 0.1;
  add(kb, slab(rrect(0.36, 0.13, 0.025, 3), 0, 0.016, 0.006), white);
  for (let i = 0; i < 3; i++) add(kb, bbox(i === 2 ? 0.2 : 0.31, 0.012, 0.028, 0.005, "b"), sage, { at: [0, 0.02, 0.036 - i * 0.036], shadow: false });
  g.add(kb);
  add(g, sph(0.034, 10, 6), white, { at: [-0.76, work + 0.004, -0.37], scale: [0.8, 0.6, 1.25] });

  /* desk phone, facing the staff; the handset lies across the top */
  const ph = new THREE.Group(); ph.position.set(0.02, work, -0.3); ph.rotation.y = Math.PI - 0.12;
  const side = roundPoly([[-0.1, 0], [0.11, 0], [0.11, 0.028], [-0.02, 0.085], [-0.1, 0.085]], [0.012, 0.012, 0.012, 0.03, 0.02], 3);
  add(ph, plate(side, 0.1, 0.012), white, { rot: [0, -Math.PI / 2, 0] });
  add(ph, plate(side.map((q) => ({ x: -q.x, y: q.y, nx: -q.nx, ny: q.ny })).reverse(), 0.1, 0.012), white, { rot: [0, Math.PI / 2, 0] });
  add(ph, plate(rrect(0.12, 0.085, 0.015, 3), 0.008, 0.003), dark, { at: [0, 0.056, 0.047], rot: [-Math.PI / 2 + 0.415, 0, 0], shadow: false });
  g.add(ph);
  const hs = own(ph, "mv-handset", [0, 0.097, -0.055]);
  add(hs, tube([[-0.115, -0.006, 0], [-0.075, 0.026, 0], [0, 0.036, 0], [0.075, 0.026, 0], [0.115, -0.006, 0]], 0.017, 8, 7), rose);
  for (const s of [-1, 1]) add(hs, turn([[0, -0.022], [0.033, -0.02], [0.036, -0.004], [0.026, 0.02], [0, 0.026]], 12), rose, { at: [s * 0.108, 0.002, 0], rot: [0, 0, -s * 0.12] });
  mergeStatic(hs);

  /* on the ledge: leaflets, the sign-in clipboard and the bell, each with room around it */
  const place = (x: number, off: number, y: number, turn = 0) => { const q = at(deskPath.sAt(x)), o = new THREE.Group(); o.position.set(q.x + q.nx * off, y, q.z + q.nz * off); o.rotation.y = Math.atan2(q.nx, q.nz) + turn; g.add(o); return o; };
  const lf = place(-1.18, -0.15, top);
  add(lf, bbox(0.24, 0.05, 0.1, 0.012, "b"), oak, { at: [0, 0.025, 0] });
  [white, rose, sage].forEach((m, i) => add(lf, bbox(0.2, 0.15, 0.012, 0.004, "b"), m, { at: [0, 0.105 - i * 0.018, -0.03 + i * 0.024], rot: [-0.16, 0, 0] }));
  const cb = place(0.12, -0.12, top, -0.08);
  add(cb, slab(rrect(0.2, 0.27, 0.02, 3), 0, 0.012, 0.004), sage);
  add(cb, slab(rrect(0.165, 0.215, 0.006, 1), 0.012, 0.016, 0.001), white, { at: [0, 0, 0.012], shadow: false });
  add(cb, bbox(0.07, 0.018, 0.028, 0.007, "b"), dark, { at: [0, 0.021, -0.112] });
  add(cb, cyl(0.007, 0.007, 0.14, 8), rose, { at: [0.045, 0.024, 0.03], rot: [Math.PI / 2, 0, -0.5] });
  const bell = place(0.58, -0.13, top);
  add(bell, turn([[0.062, 0], [0.062, 0.012], [0.05, 0.02]], 18), dark);
  add(bell, turn([[0.054, 0.018], [0.051, 0.034], [0.036, 0.055], [0, 0.066]], 18), oak);
  add(bell, sph(0.011, 8, 6), dark, { at: [0, 0.071, 0] });

  /* on the low end: hand gel near the step, tulips at the far corner */
  const gel = new THREE.Group(); gel.position.set(1.02, work, -0.28); gel.rotation.y = 0.2;
  add(gel, turn([[0.046, 0], [0.05, 0.012], [0.05, 0.1], [0.042, 0.125], [0.018, 0.135], [0.018, 0.155]], 14), white);
  add(gel, turn([[0.0512, 0.03], [0.0512, 0.088]], 14), sage, { shadow: false });
  add(gel, cyl(0.008, 0.008, 0.04, 8, true), white, { at: [0, 0.17, 0] });
  add(gel, bbox(0.03, 0.018, 0.085, 0.007), white, { at: [0, 0.193, 0.022], rot: [0.1, 0, 0] });
  g.add(gel);
  const va = new THREE.Group(); va.position.set(1.66, work, -0.24);
  add(va, turn([[0.05, 0], [0.075, 0.03], [0.078, 0.075], [0.048, 0.14], [0.04, 0.165], [0.05, 0.18], [0.034, 0.17]], 14), white);
  const leaf = new THREE.OctahedronGeometry(1, 1);
  const stems: [number, number, number][] = [[-0.07, 0.36, 0.02], [0.055, 0.39, 0.0], [0, 0.325, 0.075], [-0.015, 0.335, -0.07], [0.095, 0.315, 0.05]];
  stems.forEach(([x, y, z], i) => {
    add(va, tube([[x * 0.15, 0.15, z * 0.15], [x * 0.5, y * 0.68, z * 0.5], [x, y, z]], 0.006, 3, 4), sage);
    add(va, turn([[0, -0.032], [0.032, -0.016], [0.037, 0.014], [0.02, 0.056], [0, 0.038]], 8), i % 3 === 1 ? white : rose, { at: [x, y, z], rot: [z * 3, 0, -x * 3] });
    const a = Math.atan2(x, z) + 0.9;
    add(va, leaf, sage, { at: [Math.sin(a) * 0.075, 0.235 + (i % 2) * 0.02, Math.cos(a) * 0.075], rot: [0.5, a, 0], scale: [0.022, 0.075, 0.007] });
  });
  g.add(va);

  const sway = hs.position.y;
  return piece("clinic-reception-desk", mergeAll(g), {
    label: "前台登記", footprint: [4.0, 1.1], height: 1.08,
    anchors: [
      { name: "staff", at: [-0.3, 0, -0.95], facing: 0, pose: "stand", approach: [-0.3, -1.1] },
      { name: "use", at: [0.2, 0, 0.95], facing: Math.PI, pose: "stand", approach: [0.2, 1.15] },
      { name: "use-2", at: [1.32, 0, 0.95], facing: Math.PI, pose: "stand", approach: [1.32, 1.15] },
    ],
  }, (k, t) => {
    hs.position.y = sway + 0.12 * k; hs.rotation.set(0.12 * k, 0, 0.55 * k + Math.sin(t * 9) * 0.02 * k);
    glowMat.opacity = 0.85 + 0.15 * k;
  });
}
/** mergeStatic, then drop the sub-groups that no longer hold anything (moving groups inside one keep their place) */
function mergeAll(g: THREE.Group): THREE.Group {
  mergeStatic(g);
  const empty = (o: THREE.Object3D): boolean => { for (const c of [...o.children]) if (empty(c)) c.removeFromParent(); return !(o instanceof THREE.Mesh) && o.children.length === 0; };
  for (const c of [...g.children]) if (empty(c)) c.removeFromParent();
  return g;
}

/* ================================================================== */
/* 2. Swivel stool                                                      */
/* ================================================================== */
export function buildReceptionStool(): Piece {
  const g = new THREE.Group();
  const sage = mat("sage", "fabric"), white = mat("porcelain", "satin"), steel = mat("steel", "metal"), dark = mat("charcoal", "satin");
  /* five-star base: tapered arms that slope down to the castors */
  for (let i = 0; i < 5; i++) {
    const arm = new THREE.Group(); arm.rotation.y = (i / 5) * Math.PI * 2 + Math.PI / 10;
    const b = new Buf(), prof = (z: number, w: number, y0: number, y1: number): V3[] => [[-w, y0, z], [w, y0, z], [w, y1 - 0.01, z], [w * 0.55, y1, z], [-w * 0.55, y1, z], [-w, y1 - 0.01, z]];
    const nn: V3[] = [[-0.7, -0.7, 0], [0.7, -0.7, 0], [1, 0, 0], [0.2, 1, 0], [-0.2, 1, 0], [-1, 0, 0]];
    const A = prof(0.02, 0.03, 0.082, 0.135), E = prof(0.205, 0.019, 0.068, 0.096);
    for (let k = 0; k < 6; k++) { const j = (k + 1) % 6; b.quad(A[k]!, A[j]!, E[j]!, E[k]!, nn[k]!, nn[j]!, nn[j]!, nn[k]!); }
    for (let k = 1; k < 5; k++) b.tri(E[0]!, E[k]!, E[k + 1]!, [0, 0, 1]);
    add(arm, b.geo(), white);
    /* castor: a hooded fork over two wheels */
    add(arm, turn([[0, -0.017], [0.03, -0.011], [0.03, 0.011], [0, 0.017]], 11), dark, { at: [0, 0.03, 0.196], rot: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) add(arm, bbox(0.009, 0.05, 0.026, 0.004, "bt"), white, { at: [s * 0.0215, 0.052, 0.194] });
    g.add(arm);
  }
  add(g, turn([[0.05, 0.078], [0.052, 0.125], [0.034, 0.148], [0.031, 0.272], [0.018, 0.272]], 14), white);
  const seat = own(g, "mv-seat");
  add(seat, cyl(0.018, 0.018, 0.12, 10, true), steel, { at: [0, 0.32, 0] });
  add(seat, turn([[0.02, 0.365], [0.185, 0.383], [0.205, 0.402]], 22), white);
  /* cushion: puffed, with a piped seam round its waist */
  add(seat, turn([[0.2, 0.4], [0.217, 0.412], [0.219, 0.43], [0.205, 0.451], [0.16, 0.464], [0, 0.462]], 24), sage);
  add(seat, torus(0.218, 0.006, 4, 24), white, { at: [0, 0.421, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  /* back: one bent steel tube and a small curved pad */
  add(seat, tube([[0, 0.375, -0.08], [0, 0.374, -0.17], [0, 0.4, -0.23], [0, 0.48, -0.238], [0, 0.66, -0.238]], 0.0135, 10, 7), steel);
  add(seat, cushion(rrect(0.33, 0.19, 0.085, 4), 0.03, 0.016, 0.3), sage, { at: [0, 0.69, -0.222] });
  add(seat, plate(rrect(0.06, 0.1, 0.02, 2), 0.022, 0.006), white, { at: [0, 0.665, -0.234], rot: [0, Math.PI, 0] });
  mergeStatic(seat);
  return piece("clinic-reception-stool", mergeAll(g), {
    label: "接待員椅子", footprint: [0.5, 0.5], height: 0.78,
    anchors: [{ name: "seat", at: [0, 0.46, 0], facing: 0, pose: "sit", approach: [0, 0.62] }],
  }, (k, t) => { seat.rotation.y = Math.sin(t * 1.4) * 0.3 * k; });
}

/* ================================================================== */
/* 3. Medicine cabinet                                                  */
/* ================================================================== */
export function buildMedicineCabinet(): Piece {
  const g = new THREE.Group();
  const white = mat("porcelain", "satin"), oak = mat("oak", "satin"), sage = mat("sage", "matte"), sky = mat("sky", "satin"), rose = mat("rose", "satin"), glass = mat("glass", "glass");
  const W = 3.2, zb = -0.25, deck = 0.83;
  /* lower half */
  add(g, bbox(W - 0.12, 0.08, 0.4, 0.004, "bt"), oak, { at: [0, 0.04, -0.03] });
  add(g, slab(rrect(W - 0.04, 0.45, 0.05, 4), 0.07, deck - 0.03, 0, 0, true, false), white, { at: [0, 0, -0.025] });
  const zf = 0.2, y0 = 0.09, y1 = deck - 0.065, H = y1 - y0;
  const doorW = 0.44, drawW = (W - 0.14 - doorW * 4) / 2;
  const front = (x: number, y: number, w: number, h: number, knob: number | null) => {
    add(g, plate(rrect(w - 0.016, h - 0.016, 0.03, 2), 0.028, 0.012), white, { at: [x, y, zf] });
    if (knob === null) add(g, bbox(0.2, 0.028, 0.03, 0.008, "k"), oak, { at: [x, y + h / 2 - 0.062, zf + 0.041] });
    else add(g, bbox(0.028, 0.18, 0.03, 0.008, "k"), oak, { at: [x + knob * (w / 2 - 0.055), y + h / 2 - 0.16, zf + 0.041] });
  };
  for (const s of [-1, 1]) {
    front(s * (drawW + doorW / 2), y0 + H / 2, doorW, H, s);
    front(s * (drawW + doorW * 1.5), y0 + H / 2, doorW, H, -s);
    [0.3, 0.215, H - 0.515].reduce((y, h) => { front(s * (drawW / 2), y + h / 2, drawW, h, null); return y + h; }, y0);
  }
  add(g, slab(rrect(W, 0.5, 0.055, 5), deck - 0.045, deck, 0.016, 2, true), oak);

  /* upper half: a tall middle with two glass doors, open shelves left and right */
  const cw = 1.56, sw = (W - 0.1 - cw) / 2, ud = 0.32, zc = zb + ud / 2, yt = 1.72, ys = 1.6;
  const wall = (x: number, y: number, w: number, h: number, d = ud, r = 0.014) => add(g, bbox(w, h, d, r, "k"), white, { at: [x, y, zb + d / 2] });
  for (const s of [-1, 1]) {
    wall(s * (cw / 2 - 0.02), (deck + yt) / 2, 0.05, yt - deck, ud + 0.01);
    wall(s * (cw / 2 + sw - 0.025), (deck + ys) / 2, 0.05, ys - deck);
    const cx = s * (cw / 2 + sw / 2);
    add(g, bbox(sw - 0.02, ys - deck, 0.02, 0.004, "k"), sage, { at: [cx, (deck + ys) / 2, zb + 0.01] });
    for (const y of [1.075, 1.325]) add(g, bbox(sw - 0.05, 0.03, ud - 0.05, 0.01, "k"), oak, { at: [cx, y, zc - 0.015] });
    add(g, slab(rrect(sw + 0.07, ud + 0.04, 0.045, 3), ys - 0.005, ys + 0.045, 0.016, 1, true), white, { at: [cx + s * 0.005, 0, zc + 0.01] });
  }
  add(g, bbox(cw - 0.06, yt - deck, 0.02, 0.004, "k"), sage, { at: [0, (deck + yt) / 2, zb + 0.01] });
  for (const y of [1.115, 1.41]) add(g, bbox(cw - 0.08, 0.03, ud - 0.07, 0.01, "k"), oak, { at: [0, y, zc - 0.025] });
  add(g, slab(rrect(cw + 0.1, ud + 0.07, 0.05, 3), yt - 0.005, yt + 0.055, 0.018, 1, true), white, { at: [0, 0, zc + 0.02] });
  /* rose cross on a rounded crest */
  const crest = roundPoly([[-0.42, 0], [0.42, 0], [0.2, 0.05], [0.17, 0.2], [-0.17, 0.2], [-0.2, 0.05]], [0.01, 0.01, 0.12, 0.1, 0.1, 0.12], 4);
  add(g, plate(crest, 0.07, 0.016, 1, true), white, { at: [0, yt + 0.045, zc - 0.03] });
  add(g, plate(plus(0.135, 0.05, 0.012), 0.02, 0.007), rose, { at: [0, yt + 0.135, zc + 0.038], shadow: false });

  /* doors: oak frame, one sheet of glass, small knob */
  const dw = (cw - 0.1) / 2, dh = yt - deck - 0.03, doors: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const d = own(g, s < 0 ? "mv-door-l" : "mv-door-r", [s * (cw / 2 - 0.045), deck + 0.012 + dh / 2, zb + ud + 0.008]);
    const cx = -s * (dw / 2 + 0.001);
    add(d, ring(rrect(dw - 0.008, dh, 0.03, 2), rrect(dw - 0.1, dh - 0.092, 0.022, 2), 0.028, 0.009), oak, { at: [cx, 0, 0] });
    add(d, ring(rrect(dw - 0.012, dh - 0.004, 0.03, 1), rrect(dw - 0.1, dh - 0.092, 0.022, 1), 0.004, 0.001), oak, { at: [cx, 0, 0.001], rot: [0, Math.PI, 0], shadow: false });
    add(d, new THREE.PlaneGeometry(dw - 0.09, dh - 0.08), glass, { at: [cx, 0, 0.012], shadow: false });
    add(d, sph(0.02, 10, 7), white, { at: [-s * (dw - 0.03), -0.05, 0.042] });
    mergeStatic(d);
    doors.push(d);
  }

  /* medicine, one colour to a group and air between the groups */
  const z = zc - 0.01;
  const bottle = (x: number, y: number, h: number, r: number, m: THREE.Material, dz = 0) => {
    add(g, turn([[r, 0], [r, h * 0.6], [r * 0.55, h * 0.78]], 9), m, { at: [x, y, z + dz] });
    add(g, turn([[r * 0.62, h * 0.74], [r * 0.62, h], [0, h]], 8), m === white ? rose : white, { at: [x, y, z + dz] });
  };
  const jar = (x: number, y: number, r: number, h: number, m: THREE.Material, lid: THREE.Material) => {
    add(g, turn([[r, 0], [r, h * 0.7], [r * 0.84, h * 0.8]], 12), m, { at: [x, y, z] });
    add(g, turn([[r * 0.93, h * 0.78], [r * 0.93, h * 0.91], [0, h * 0.96]], 12), lid, { at: [x, y, z] });
    add(g, turn([[r * 0.24, h * 0.94], [r * 0.24, h * 1.07], [0, h * 1.1]], 8), lid, { at: [x, y, z] });
  };
  const pack = (x: number, y: number, w: number, h: number, m: THREE.Material, turn = 0) => {
    const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = turn;
    add(o, bbox(w, h, 0.12, 0.012, "bk"), m, { at: [0, h / 2, 0] });
    add(o, new THREE.CircleGeometry(w * 0.27, 10), m === white ? rose : white, { at: [0, h * 0.54, 0.064], shadow: false });
    g.add(o);
  };
  const S1 = deck + 0.002, S2 = 1.131, S3 = 1.426, T2 = 1.091, T3 = 1.341;
  // middle, behind glass
  for (const i of [0, 1, 2, 3]) bottle(-0.56 + i * 0.125, S1, 0.2, 0.05, sky);
  for (const i of [0, 1, 2]) pack(0.27 + i * 0.145, S1, 0.13, 0.19, white);
  for (const i of [0, 1]) pack(-0.52 + i * 0.165, S2, 0.15, 0.2, rose);
  jar(0.03, S2, 0.085, 0.17, white, sage);
  for (const i of [0, 1, 2]) bottle(0.33 + i * 0.125, S2, 0.2, 0.05, white);
  jar(-0.5, S3, 0.085, 0.17, sky, white); jar(-0.29, S3, 0.085, 0.17, sky, white);
  for (const i of [0, 1, 2]) pack(0.22 + i * 0.15, S3, 0.135, 0.2, sky);
  // open shelves
  const L = -(cw / 2 + sw / 2), R = -L;
  jar(L - 0.17, S1, 0.09, 0.16, white, oak); jar(L + 0.05, S1, 0.09, 0.16, white, oak);
  for (const i of [0, 1, 2]) pack(L - 0.2 + i * 0.14, T2, 0.125, 0.17, sky, i === 2 ? 0.25 : 0);
  for (const i of [0, 1]) bottle(L + 0.08 + i * 0.12, T3, 0.19, 0.048, rose);
  for (const i of [0, 1]) pack(R + 0.02 + i * 0.155, T2, 0.14, 0.17, white);
  for (const i of [0, 1, 2]) bottle(R - 0.2 + i * 0.12, T3, 0.19, 0.048, sky);
  // mortar and pestle on the worktop
  add(g, turn([[0.055, 0], [0.045, 0.03], [0.085, 0.07], [0.098, 0.13], [0.086, 0.132], [0, 0.05]], 16), white, { at: [R - 0.02, deck, z + 0.02] });
  add(g, tube([[0, 0.07, 0], [0.05, 0.13, 0.01], [0.105, 0.2, 0.02]], 0.017, 5, 8), oak, { at: [R - 0.02, deck, z + 0.02] });
  add(g, sph(0.024, 10, 7), oak, { at: [R + 0.088, deck + 0.202, z + 0.04] });

  return piece("clinic-medicine-cabinet", mergeAll(g), {
    label: "藥櫃", footprint: [W, 0.5], height: 1.95,
    anchors: [{ name: "use", at: [0, 0, 0.72], facing: Math.PI, pose: "stand", approach: [0, 0.9] }],
  }, (k) => { const e = k * k * (3 - 2 * k); doors[0]!.rotation.y = -1.75 * e; doors[1]!.rotation.y = 1.75 * e; });
}

/* ================================================================== */
/* 4. Posters                                                           */
/* ================================================================== */
const PW = 420, PH = 540;
function poster(name: string, label: string, draw: (c: CanvasRenderingContext2D) => void): Piece {
  const g = new THREE.Group(), w = 0.95, h = 1.2, oak = mat("oak", "satin"), white = mat("porcelain", "satin");
  add(g, ring(rrect(w, h, 0.05, 3, true), rrect(w - 0.11, h - 0.11, 0.022, 3, true), 0.05, 0.016), oak, { at: [0, h / 2, 0] });
  add(g, plate(rrect(w - 0.1, h - 0.1, 0.02, 2), 0.02, 0.002), white, { at: [0, h / 2, 0.002], shadow: false });
  const pic = picture(w - 0.11, h - 0.11 , PW, PH, draw, "mv-picture");
  pic.position.set(0, h / 2, 0.027); g.add(pic);
  return piece(name, mergeStatic(g), { label, footprint: [0, 0], height: h, mount: "wall", anchors: [] });
}
type Ctx = CanvasRenderingContext2D;
const disc = (c: Ctx, x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
const card = (c: Ctx, x: number, y: number, w: number, h: number, r: number | number[], col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
/** two eyes, a smile and rosy cheeks */
function face(c: Ctx, x: number, y: number, s: number, asleep = false, ink: string = C.ink) {
  c.strokeStyle = ink; c.lineWidth = s * 0.13; c.lineCap = "round";
  for (const d of [-1, 1]) {
    if (asleep) { c.beginPath(); c.arc(x + d * s * 0.62, y - s * 0.12, s * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
    else disc(c, x + d * s * 0.62, y, s * 0.13, ink);
    c.globalAlpha = 0.55; disc(c, x + d * s * 1.02, y + s * 0.34, s * 0.19, C.rose); c.globalAlpha = 1;
  }
  c.beginPath(); c.arc(x, y + s * 0.12, s * 0.28, 0.12 * Math.PI, 0.88 * Math.PI); c.stroke();
}
export function buildPosterHealth(): Piece {
  return poster("clinic-poster-health", "健康海報", (c) => {
    c.fillStyle = C.cream; c.fillRect(0, 0, PW, PH);
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = C.pine; c.font = `800 50px ${FONT}`; c.fillText("健康三件事", PW / 2, 58);
    const rows: [string, string, string][] = [[mix(C.sky, C.porcelain, 0.35), C.denim, "多喝水"], [mix(C.sage, C.porcelain, 0.5), C.leafDark, "多吃菜"], [mix(C.lilac, C.porcelain, 0.45), mix(C.denim, C.ink, 0.35), "早點睡"]];
    rows.forEach(([bg, ink, t], i) => {
      const y = 106 + i * 140, cy = y + 63, cx = 112;
      card(c, 26, y, PW - 52, 126, 34, bg);
      disc(c, cx, cy, 53, C.porcelain);
      c.fillStyle = ink; c.font = `800 58px ${FONT}`; c.textAlign = "left"; c.fillText(t, 190, cy + 3);
      if (i === 0) { // glass of water
        c.save(); c.beginPath(); c.moveTo(cx - 29, cy - 34); c.lineTo(cx + 29, cy - 34); c.lineTo(cx + 22, cy + 32); c.quadraticCurveTo(cx + 21, cy + 38, cx + 15, cy + 38); c.lineTo(cx - 15, cy + 38); c.quadraticCurveTo(cx - 21, cy + 38, cx - 22, cy + 32); c.closePath();
        c.fillStyle = mix(C.glass, C.porcelain, 0.3); c.fill(); c.clip();
        c.fillStyle = C.water; c.beginPath(); c.moveTo(cx - 40, cy - 12); c.quadraticCurveTo(cx - 15, cy - 21, cx, cy - 12); c.quadraticCurveTo(cx + 16, cy - 4, cx + 40, cy - 13); c.lineTo(cx + 40, cy + 50); c.lineTo(cx - 40, cy + 50); c.fill(); c.restore();
        face(c, cx, cy + 11, 17);
      } else if (i === 1) { // apple
        c.fillStyle = C.rose; c.beginPath(); c.moveTo(cx, cy - 18); c.bezierCurveTo(cx + 18, cy - 32, cx + 42, cy - 18, cx + 38, cy + 8); c.bezierCurveTo(cx + 34, cy + 34, cx + 14, cy + 44, cx, cy + 35); c.bezierCurveTo(cx - 14, cy + 44, cx - 34, cy + 34, cx - 38, cy + 8); c.bezierCurveTo(cx - 42, cy - 18, cx - 18, cy - 32, cx, cy - 18); c.fill();
        c.strokeStyle = C.walnut; c.lineWidth = 6; c.lineCap = "round"; c.beginPath(); c.moveTo(cx, cy - 18); c.quadraticCurveTo(cx, cy - 30, cx + 5, cy - 38); c.stroke();
        c.fillStyle = C.leaf; c.beginPath(); c.ellipse(cx + 20, cy - 34, 14, 7, -0.45, 0, 7); c.fill();
        face(c, cx, cy + 5, 17, false, C.ink);
      } else { // sleeping moon
        c.fillStyle = C.butter; c.beginPath(); c.arc(cx - 2, cy, 40, 0.22 * Math.PI, 1.72 * Math.PI); c.bezierCurveTo(cx + 2, cy - 22, cx + 0, cy + 18, cx + 28, cy + 26); c.closePath(); c.fill();
        c.save(); c.translate(cx - 18, cy + 3); c.scale(0.8, 0.8); face(c, 0, 0, 17, true); c.restore();
        c.fillStyle = ink; c.font = "800 26px sans-serif"; c.fillText("z", cx + 14, cy - 6); c.font = "800 18px sans-serif"; c.fillText("z", cx + 30, cy - 22);
      }
    });
  });
}
export function buildPosterVaccine(): Piece {
  return poster("clinic-poster-vaccine", "疫苗接種", (c) => {
    c.fillStyle = mix(C.sky, C.porcelain, 0.4); c.fillRect(0, 0, PW, PH);
    disc(c, PW / 2, 262, 158, mix(C.sky, C.porcelain, 0.68));
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = mix(C.denim, C.ink, 0.25); c.font = `800 56px ${FONT}`; c.fillText("疫苗接種", PW / 2, 60);
    // shield
    const sx = 172, sy = 262;
    const shield = (k: number) => { c.beginPath(); c.moveTo(sx, sy - 122 * k); c.bezierCurveTo(sx + 34 * k, sy - 96 * k, sx + 70 * k, sy - 88 * k, sx + 104 * k, sy - 86 * k); c.bezierCurveTo(sx + 112 * k, sy + 26 * k, sx + 70 * k, sy + 92 * k, sx, sy + 126 * k); c.bezierCurveTo(sx - 70 * k, sy + 92 * k, sx - 112 * k, sy + 26 * k, sx - 104 * k, sy - 86 * k); c.bezierCurveTo(sx - 70 * k, sy - 88 * k, sx - 34 * k, sy - 96 * k, sx, sy - 122 * k); c.closePath(); };
    c.lineJoin = "round";
    shield(1.06); c.fillStyle = C.porcelain; c.fill(); shield(0.92); c.fillStyle = C.sage; c.fill();
    c.save(); shield(0.92); c.clip(); c.fillStyle = mix(C.sage, C.porcelain, 0.22); c.fillRect(sx - 130, sy - 140, 130, 290); c.restore();
    face(c, sx, sy + 22, 32);
    // plaster
    c.save(); c.translate(sx + 6, sy - 50); c.rotate(-0.32); card(c, -56, -19, 112, 38, 19, C.apricot); card(c, -20, -19, 40, 38, 0, mix(C.apricot, C.porcelain, 0.55));
    for (const [x, y] of [[-8, -7], [8, -7], [-8, 7], [8, 7]] as const) disc(c, x, y, 3, C.apricot); c.restore();
    // chubby syringe with a round cap instead of a needle
    c.save(); c.translate(326, 268); c.rotate(0.24);
    card(c, -11, -132, 22, 46, 6, C.steel); card(c, -30, -146, 60, 20, 10, C.denim);
    card(c, -42, -92, 84, 20, 10, C.denim);
    card(c, -34, -76, 68, 150, [10, 10, 30, 30], C.porcelain); card(c, -26, -18, 52, 84, [6, 6, 24, 24], C.butter);
    c.fillStyle = C.sky; for (let i = 0; i < 3; i++) card(c, 6, -62 + i * 15, 20, 6, 3, C.sky);
    card(c, -15, 72, 30, 34, [5, 5, 15, 15], C.rose);
    face(c, 0, 20, 19); c.restore();
    c.fillStyle = C.porcelain; card(c, 40, 430, PW - 80, 74, 37, C.porcelain);
    c.fillStyle = mix(C.denim, C.ink, 0.25); c.font = `700 36px ${FONT}`; c.fillText("保護自己和大家", PW / 2, 469);
  });
}

/* ================================================================== */
/* 5. First-aid (AED) stand                                             */
/* ================================================================== */
export function buildAedStand(): Piece {
  const g = new THREE.Group();
  const white = mat("porcelain", "satin"), sage = mat("sage", "satin"), rose = mat("rose", "satin"), dark = mat("charcoal", "satin");
  /* foot and column */
  add(g, slab(rrect(0.44, 0.34, 0.12, 4), 0, 0.02, 0, 0, false, false), dark);
  add(g, slab(rrect(0.49, 0.39, 0.14, 5), 0.014, 0.062, 0.022, 2), white);
  add(g, turn([[0.17, 0.055], [0.12, 0.075], [0.095, 0.12], [0.085, 0.22], [0.082, 0.62], [0.1, 0.73], [0.14, 0.775]], 18), sage, { scale: [1, 1, 0.72], at: [0, 0, -0.03] });
  /* cabinet: a rounded shell, open at the front */
  const w = 0.46, h = 0.48, yb = 0.755, yc = yb + h / 2, zb = -0.17, d = 0.27;
  const shell = new THREE.Group(); shell.position.set(0, yc, zb);
  add(shell, ring(rrect(w, h, 0.075, 4, true), rrect(w - 0.07, h - 0.07, 0.045, 4, true), d, 0.012), white);
  add(shell, plate(rrect(w - 0.012, h - 0.012, 0.07, 4), 0.018, 0, 0, true, false), white);
  add(shell, plate(rrect(w - 0.06, h - 0.06, 0.045, 3), 0.004, 0, 0), sage, { at: [0, 0, 0.02], shadow: false });
  g.add(shell);
  /* the red bag */
  const bag = new THREE.Group(); bag.position.set(0, yb + 0.036, zb + 0.15);
  add(bag, plate(rrect(0.31, 0.235, 0.055, 4), 0.15, 0.03, 2), rose, { at: [0, 0.1185, -0.075] });
  add(bag, tube([[-0.06, 0.225, 0], [-0.052, 0.262, 0], [0, 0.274, 0], [0.052, 0.262, 0], [0.06, 0.225, 0]], 0.011, 8, 6), dark);
  add(bag, plate(plus(0.12, 0.044, 0.01), 0.012, 0.004), white, { at: [0, 0.115, 0.072], shadow: false });
  g.add(bag);
  /* door */
  const door = own(g, "mv-door", [-w / 2 + 0.012, yc, zb + d + 0.004]);
  add(door, plate(rrect(w - 0.006, h - 0.006, 0.072, 4), 0.034, 0.016, 2, true), white, { at: [w / 2 - 0.012, 0, 0] });
  add(door, plate(circle(0.135, 24), 0.012, 0.005), sage, { at: [w / 2 - 0.012, 0.015, 0.03], shadow: false });
  add(door, plate(plus(0.165, 0.06, 0.013), 0.014, 0.005), white, { at: [w / 2 - 0.012, 0.015, 0.041], shadow: false });
  add(door, bbox(0.03, 0.13, 0.03, 0.009, "k"), rose, { at: [w - 0.06, -0.02, 0.045] });
  mergeStatic(door);
  /* lamp */
  const lampMat = mat("leaf", "glow").clone(); lampMat.name = "aed-lamp";
  add(g, slab(circle(0.055, 16), 0, 0.016, 0.006), dark, { at: [0, yb + h - 0.004, zb + d / 2] });
  const lamp = own(g, "mv-lamp", [0, yb + h + 0.01, zb + d / 2]);
  add(lamp, turn([[0.041, 0], [0.041, 0.02], [0.034, 0.038], [0.018, 0.05], [0, 0.053]], 14), lampMat, { shadow: false });
  return piece("clinic-aed-stand", mergeAll(g), {
    label: "急救", footprint: [0.5, 0.4], height: 1.3,
    /* a little to the right, clear of the door as it swings */
    anchors: [{ name: "use", at: [0.12, 0, 0.74], facing: Math.PI, pose: "stand", approach: [0.12, 0.9] }],
  }, (k, t) => {
    const e = k * k * (3 - 2 * k);
    door.rotation.y = -2.0 * e;
    lampMat.emissiveIntensity = 0.9 + k * (0.7 + 0.7 * Math.sin(t * 8));
  });
}

/* ================================================================== */
/* 6. Clinic sign                                                       */
/* ================================================================== */
export function buildClinicSign(): Piece {
  const g = new THREE.Group(), w = 2.6, h = 0.7, y = h / 2;
  const white = mat("porcelain", "satin"), rose = mat("rose", "satin"), sage = mat("sage", "satin");
  /* a warm rim behind the panel, fading out softly on the wall */
  const glowMat = lightMat("sign-glow"), glow = own(g, "mv-glow", [0, y, 0]), o = rrect(w, h, h / 2.02, 12);
  const at = (out: number, z: number, a: number) => ({ p: o.map((q): V3 => [q.x + q.nx * out, q.y + q.ny * out, z]), a });
  add(glow, lightBand([at(-0.06, 0.03, 1), at(-0.012, 0.03, 1), at(0, 0.02, 0.95), at(0.004, 0.008, 0.55), at(0.05, 0.007, 0.2), at(0.12, 0.006, 0)]), glowMat).castShadow = false;
  add(g, plate(rrect(w - 0.09, h - 0.09, (h - 0.09) / 2.02, 12), 0.07, 0.028, 3), white, { at: [0, y, 0.034] });
  /* badge: sage ring, porcelain disc, rose cross, like the one on the desk */
  const bx = -w / 2 + 0.385;
  add(g, plate(circle(0.245, 28), 0.022, 0.008), sage, { at: [bx, y, 0.102] });
  badge(g, 0.2, [bx, y, 0.122], white, rose, 0.022);
  const text = picture(1.5, 0.5, 512, 171, (c) => {
    c.clearRect(0, 0, 512, 171); c.fillStyle = C.pine; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `800 138px ${FONT}`;
    c.fillText("診", 168, 90); c.fillText("所", 344, 90);
  }, "mv-text", true);
  text.position.set(0.24, y, 0.11); g.add(text);
  return piece("clinic-sign", mergeAll(g), { label: "診所", footprint: [0, 0], height: h, mount: "wall", anchors: [] }, (k) => { glowMat.opacity = 0.8 + 0.2 * k; });
}
