/* Every door of the home: inner doors (full height and for the low cut-away walls), arched passages,
   the front door, the living/kitchen sliding door and the glass balcony door.
   Convention: origin on the floor in the middle of the wall opening, the wall runs along x, +Z is the camera side.
   animate(k): k = 0 shut, 1 open. Frames line the opening and lap over the wall by LAP on both faces. */
import * as THREE from "three";
import { lathe, mat, mergeStatic, piece, put, SIZE, sph } from "../shared/kit";
import type { Anchor, ColorName, Piece } from "../shared/kit";
import { loft, pipe, roundRect, slab } from "../master-suite/shapes";

type V2 = [number, number];
type Rect = [number, number, number, number];
const PI = Math.PI, H = PI / 2;
const smooth = (k: number) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const memo = new Map<string, THREE.BufferGeometry>();
const once = (k: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  let g = memo.get(k);
  if (!g) memo.set(k, (g = make()));
  return g;
};

/* ---------- outlines: points in XY, counter-clockwise from +Z, with outward normals ---------- */
interface Line { p: V2[]; n: V2[] }
/** An outline that can be drawn again a bit further in, with the same number of points. */
type Gen = (inset: number) => Line;
const arc = (o: Line, cx: number, cy: number, r: number, a0: number, a1: number, seg: number, skip = false) => {
  for (let i = skip ? 1 : 0; i <= (skip ? seg - 1 : seg); i++) { const a = a0 + ((a1 - a0) * i) / seg; o.p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); o.n.push([Math.cos(a), Math.sin(a)]); }
};
const MIN_R = 0.006;
/** Rounded rectangle, bottom centre at (x, y). */
const rect = (x: number, y: number, w: number, h: number, rb: number, rt = rb, sb = 2, st = sb): Gen => (d) => {
  const o: Line = { p: [], n: [] }, a = w / 2 - d, b = Math.max(rb - d, MIN_R), t = Math.max(rt - d, MIN_R), y0 = y + d, y1 = y + h - d;
  arc(o, x + a - b, y0 + b, b, -H, 0, sb); arc(o, x + a - t, y1 - t, t, 0, H, st);
  arc(o, x - a + t, y1 - t, t, H, PI, st); arc(o, x - a + b, y0 + b, b, PI, PI + H, sb);
  return o;
};
/** The upper half of an arch: shoulder arcs that turn by `bend` degrees, then one big arc (0 = half circle, 90 = straight top). */
const crown = (o: Line, x: number, a: number, top: number, r: number, bend: number, seg: number, n: number) => {
  if (bend >= 89.9) {
    arc(o, x + a - r, top - r, r, 0, H, seg);
    for (let i = 1; i < n; i++) { o.p.push([x + (a - r) * (1 - (2 * i) / n), top]); o.n.push([0, 1]); }
    arc(o, x - a + r, top - r, r, H, PI, seg);
  } else {
    const al = (bend * PI) / 180, R = (a - r) / Math.cos(al) + r, cy = top - R, sy = cy + (R - r) * Math.sin(al);
    arc(o, x + a - r, sy, r, 0, al, seg); arc(o, x, cy, R, al, PI - al, n, true); arc(o, x - a + r, sy, r, PI - al, PI, seg);
  }
};
/** Closed shape with an arched top; h = height at the middle of the arch. */
const arched = (x: number, y: number, w: number, h: number, rb: number, rs: number, bend: number, sb = 2, st = 3, n = 6): Gen => (d) => {
  const o: Line = { p: [], n: [] }, a = w / 2 - d, b = Math.max(rb - d, MIN_R), y0 = y + d;
  arc(o, x + a - b, y0 + b, b, -H, 0, sb); crown(o, x, a, y + h - d, Math.max(rs - d, MIN_R), bend, st, n); arc(o, x - a + b, y0 + b, b, PI, PI + H, sb);
  return o;
};
/** Open line up one side of a doorway, over the top and down the other side. */
const portal = (a: number, top: number, r: number, bend = 90, seg = 3, n = 1, y0 = 0): Line => {
  const o: Line = { p: [[a, y0]], n: [[1, 0]] };
  crown(o, 0, a, top, r, bend, seg, n);
  o.p.push([-a, y0]); o.n.push([-1, 0]);
  return o;
};

/* ---------- mesh building with exact normals ---------- */
/** Cross-section point: [offset outwards from the line, z]. Write a point twice to get a crisp edge there. */
type Prof = V2[];
const profNormals = (q: Prof, loop: boolean): V2[] => q.map((_, i) => {
  let nx = 0, nz = 0; const m = q.length;
  for (const [a, b] of [[i - 1, i], [i, i + 1]] as const) {
    if (!loop && (a < 0 || b >= m)) continue;
    let A = q[(a + m) % m]!, B = q[b % m]!;
    if (loop && Math.hypot(B[0] - A[0], B[1] - A[1]) < 1e-7 && (a < 0 || b >= m)) { A = a < 0 ? q[m - 2]! : A; B = b >= m ? q[1]! : B; }
    const du = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(du, dz);
    if (l > 1e-7) { nx += dz / l; nz -= du / l; }
  }
  const l = Math.hypot(nx, nz) || 1;
  return [nx / l, nz / l];
});
class Mesher {
  pos: number[] = []; nor: number[] = []; idx: number[] = [];
  /** Runs a profile along an outline. Profile direction: up the outside (z growing), then inwards over the front. */
  band(rows: { line: Line; z: number; cn: V2 }[], closed: boolean, skip?: (r: number) => boolean) {
    const n = rows[0]!.line.p.length, base = this.pos.length / 3;
    for (const { line, z, cn } of rows) line.p.forEach(([x, y], i) => { const [nx, ny] = line.n[i]!; this.pos.push(x, y, z); this.nor.push(nx * cn[0], ny * cn[0], cn[1]); });
    for (let r = 0; r < rows.length - 1; r++) {
      if (skip?.(r)) continue;
      for (let i = 0; i < (closed ? n : n - 1); i++) { const a = base + r * n + i, b = base + r * n + ((i + 1) % n); this.idx.push(a, b, a + n, b, b + n, a + n); }
    }
  }
  /** Flat face with holes at height z, looking to +Z (s = 1) or -Z. */
  face(outer: V2[], holes: V2[][], z: number, s: 1 | -1) {
    const v = (l: V2[]) => l.map(([x, y]) => new THREE.Vector2(x, y)), hs = holes.map((h) => v(h).reverse()), all = [v(outer), ...hs].flat(), base = this.pos.length / 3;
    for (const q of all) { this.pos.push(q.x, q.y, z); this.nor.push(0, 0, s); }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v(outer), hs) as [number, number, number][]) {
      const A = all[a]!, B = all[b]!, D = all[c]!, ccw = (B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x) > 0;
      if (ccw === s > 0) this.idx.push(base + a, base + b, base + c); else this.idx.push(base + a, base + c, base + b);
    }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((this.pos.length / 3) * 2).fill(0), 2)); g.setIndex(this.idx);
    return g;
  }
}
const same = (q: Prof) => (r: number) => Math.hypot(q[r + 1]![0] - q[r]![0], q[r + 1]![1] - q[r]![1]) < 1e-7;

/** Quarter circle from the side to the front of a profile: `u` = outer face, `z` = front face. */
const soft = (u: number, z: number, r: number, seg = 2, inner = false): Prof => Array.from({ length: seg + 1 }, (_, i): V2 => {
  const a = (i / seg) * H;
  return inner ? [u + r - r * Math.sin(a), z - r + r * Math.cos(a)] : [u - r + r * Math.cos(a), z - r + r * Math.sin(a)];
});
const flip = (q: Prof): Prof => [...q].reverse().map(([u, z]): V2 => [u, -z]);

/** Frame between an outer and an inner line. Profile points are offsets from the outer line (first list) or from the inner line (second list);
    width = nominal distance between the two lines. ends = close the cut ends. */
function moulding(key: string, outer: Line, inner: Line, width: number, prof: { e: 0 | 1; u: number; z: number }[], o: { closed?: boolean; loop?: boolean; ends?: boolean } = {}): THREE.BufferGeometry {
  const { closed = false, loop = true, ends = false } = o;
  return once(`mo${key}`, () => {
    const P = loop ? [...prof, prof[0]!] : prof, q = P.map((v): V2 => [v.e ? v.u - width : v.u, v.z]), cn = profNormals(q, loop), m = new Mesher();
    const at = (v: { e: 0 | 1; u: number }): Line => { const l = v.e ? inner : outer; return { p: l.p.map(([x, y], i): V2 => [x + l.n[i]![0] * v.u, y + l.n[i]![1] * v.u]), n: l.n }; };
    m.band(P.map((v, i) => ({ line: at(v), z: v.z, cn: cn[i]! })), closed, same(q));
    if (ends) for (const s of [0, outer.p.length - 1]) {
      const first = s === 0, l0 = outer.n[s]!, t: V2 = first ? [l0[1], -l0[0]] : [-l0[1], l0[0]], base = m.pos.length / 3, k = P.length;
      let cx = 0, cy = 0, cz = 0;
      for (const v of P) { const [x, y] = at(v).p[s]!; m.pos.push(x, y, v.z); m.nor.push(t[0], t[1], 0); cx += x / k; cy += y / k; cz += v.z / k; }
      m.pos.push(cx, cy, cz); m.nor.push(t[0], t[1], 0);
      for (let i = 0; i < k - 1; i++) { if (first) m.idx.push(base + i, base + i + 1, base + k); else m.idx.push(base + i, base + k, base + i + 1); }
    }
    return m.geo();
  });
}

/** What sits in a door leaf: a raised panel, or a window with a raised rim (open hole, put glass in it yourself). */
interface Field { gen: Gen; window?: boolean }
/** Door leaf seen the same from both sides, middle plane at z = 0, soft edges, panels with a groove around them. */
function leafGeo(key: string, out: Gen, d: number, fields: Field[], bevel = 0.014): THREE.BufferGeometry {
  return once(`lf${key}|${d}`, () => {
    const m = new Mesher(), F = d / 2, front = soft(0, F, bevel, 2), q: Prof = [...flip(front), ...front], cn = profNormals(q, false);
    cn[0] = [0, -1]; cn[q.length - 1] = [0, 1];
    m.band(q.map(([u, z], i) => ({ line: out(-u), z, cn: cn[i]! })), true);
    for (const s of [1, -1] as const) m.face(out(bevel).p, fields.map((f) => f.gen(0).p), s * F, s);
    for (const f of fields) {
      const a: Prof = f.window
        ? [[0, F], [-0.004, F + 0.01], [-0.014, F + 0.015], [-0.026, F + 0.01], [-0.032, F - 0.002], [-0.032, 0]]
        : [[0, F], [-0.007, F - 0.004], [-0.014, F - 0.015], [-0.024, F - 0.014], [-0.052, F + 0.003], [-0.068, F + 0.006]];
      const c = profNormals(a, false);
      if (!f.window) { c[0] = [0, 1]; c[a.length - 1] = [0, 1]; }
      const rows = a.map(([u, z], i) => ({ line: f.gen(-u), z, cn: c[i]! }));
      m.band(rows, true); m.band([...rows].reverse().map((r) => ({ line: r.line, z: -r.z, cn: [r.cn[0], -r.cn[1]] as V2 })), true);
      if (!f.window) { const e = a[a.length - 1]!; m.face(f.gen(-e[0]).p, [], e[1], 1); m.face(f.gen(-e[0]).p, [], -e[1], -1); }
    }
    return m.geo();
  });
}
/** Frame of a glass leaf: rounded stiles and rails around a hole, middle plane at z = 0. */
const sash = (key: string, out: Gen, stile: number, d: number, r = 0.018) => {
  const f = soft(0, d / 2, r), i = soft(0, d / 2, r, 2, true).reverse().reverse();
  const P = [...f.map(([u, z]) => ({ e: 0 as const, u, z })), ...[...i].map(([u, z]) => ({ e: 1 as const, u, z }))];
  const back = [...P].reverse().map((v) => ({ ...v, z: -v.z }));
  return moulding(`sa${key}|${[stile, d, r]}`, out(0), out(stile), stile, [...P, ...back], { closed: true });
};
/** Rounded bar without end caps (its ends sit inside other parts), centred, along y. */
const bar = (w: number, len: number, d: number) => once(`br${[w, len, d]}`, () => {
  const o = rect(0, -d / 2, w, d, Math.min(w, d) * 0.36, undefined, 1)(0), m = new Mesher();
  m.band([{ line: o, z: -len / 2, cn: [1, 0] }, { line: o, z: len / 2, cn: [1, 0] }], true);
  return m.geo().rotateX(-H);
});
/** Flat shape for glass and highlights, seen from both sides. */
const pane = (key: string, p: V2[]) => once(`pa${key}`, () => { const m = new Mesher(); m.face(p, [], 0, 1); return m.geo(); });
/** Rounded plate lying on a face: back at z = 0, thickness d. */
const badge = (key: string, gen: Gen, d: number, r = 0.008) => once(`bd${key}|${[d, r]}`, () => {
  const m = new Mesher(), q: Prof = [[0, 0], ...soft(0, d, r)], c = profNormals(q, false); c[c.length - 1] = [0, 1];
  m.band(q.map(([u, z], i) => ({ line: gen(-u), z, cn: c[i]! })), true); m.face(gen(r).p, [], d, 1);
  return m.geo();
});

/* ---------- glass ---------- */
let clear: THREE.MeshStandardMaterial | undefined, shine: THREE.MeshStandardMaterial | undefined;
const glass = () => { if (!clear) { clear = mat("glass", "glass").clone(); clear.opacity = 0.24; clear.side = THREE.DoubleSide; clear.name = "door-glass"; } return clear; };
const gleam = () => { if (!shine) { shine = mat("porcelain", "glass").clone(); shine.opacity = 0.4; shine.side = THREE.DoubleSide; shine.name = "door-gleam"; } return shine; };
/** Two slanted light marks, like on the mirrors. Fits into a pane w x h whose bottom centre is the origin. */
function gleams(g: THREE.Object3D, w: number, h: number, x: number, y: number, z: number) {
  const len = Math.min(h * 0.5, 0.8), sl = len * 0.28, y0 = y + h * 0.36;
  for (const [dx, bw, f] of [[0, Math.min(0.1, w * 0.16), 1], [Math.min(0.15, w * 0.24), 0.034, 0.86]] as const) {
    const L = len * f, s = sl * f, x0 = x - w * 0.22 + dx, yy = y0 + (len - L) / 2, p: V2[] = [[x0, yy], [x0 + bw, yy], [x0 + bw + s, yy + L], [x0 + s, yy + L]];
    put(g, pane(`gl${p}`, p), gleam(), { at: [0, 0, z], shadow: false });
  }
}

/* ---------- frames, posts, hardware ---------- */
/** how far a frame reaches into the opening, over the wall, and out of the wall face */
const IN = 0.035, LAP = 0.062, PROUD = 0.036;
/** Frame of a hinged door: soft casing on both faces, and a stop behind the leaf (zs = plane of the leaf's back). */
function doorFrame(w: number, h: number, t: number, zs: number, arch?: { r: number; bend: number }): THREE.BufferGeometry {
  const W = IN + LAP, zf = t / 2 + PROUD, n = arch ? 6 : 1, seg = arch ? 4 : 3, st = 0.022;
  const outer = portal(w / 2 + LAP, h + LAP, 0.11, 90, seg, n), inner = portal(w / 2 - IN, h - IN, arch?.r ?? 0.05, arch?.bend ?? 90, seg, n);
  const f = [...soft(0, zf, 0.034, 3).map(([u, z]) => ({ e: 0 as const, u, z })), ...soft(0, zf, 0.026, 2, true).map(([u, z]) => ({ e: 1 as const, u, z }))];
  const back = [...f].reverse().map((v) => ({ ...v, z: -v.z }));
  const step = [[0, zs], [0, zs], [-st, zs], [-st, zs], [-st, zs - 0.036], [-st, zs - 0.036], [0, zs - 0.036], [0, zs - 0.036]].map(([u, z]) => ({ e: 1 as const, u: u!, z: z! }));
  return moulding(`df${[w, h, t, zs, arch?.r, arch?.bend]}`, outer, inner, W, [...f, ...step, ...back]);
}
/** Low post that finishes the end of a cut-away wall: chunky foot, soft cap. Stands at the edge of the opening. */
const POST = 0.13, CAP = 0.1;
function posts(g: THREE.Object3D, w: number, h: number, t: number, m: THREE.Material) {
  const d = t + PROUD * 2, y = h + CAP, p = loft(roundRect(POST, d, 0.034, 2), [
    [0.016, 0], [0.018, 0.09], [0.012, 0.108], [0, 0.118], [0, y - 0.092], [0.006, y - 0.08], [0.02, y - 0.066], [0.024, y - 0.048], [0.02, y - 0.03], [0.002, y - 0.012], [-0.028, y],
  ], { capB: true });
  for (const s of [-1, 1]) put(g, p, m, { at: [s * (w / 2 + POST / 2 - IN), 0, 0] });
}
const knobGeo = () => once("knob", () => lathe([[0.047, 0], [0.045, 0.01], [0.017, 0.016], [0.015, 0.034], [0.034, 0.044], [0.041, 0.062], [0.031, 0.082], [0.0001, 0.088]], 12).clone().rotateX(H));
/** Round knobs on both sides of a leaf. */
function knobs(g: THREE.Object3D, x: number, y: number, d: number) {
  put(g, knobGeo(), mat("brass", "metal"), { at: [x, y, d / 2] });
  put(g, knobGeo(), mat("brass", "metal"), { at: [x, y, -d / 2], rot: [0, PI, 0] });
}
const barrel = () => lathe([[0.0001, -0.068], [0.015, -0.062], [0.019, -0.05], [0.019, 0.05], [0.015, 0.062], [0.0001, 0.068]], 8);

/* ---------- options ---------- */
export type Side = "left" | "right";
export interface DoorOpts {
  /** width of the wall opening */ w?: number; /** height of the opening */ h?: number; /** wall thickness */ t?: number;
  /** side of the hinges as the camera sees it; for sliding glass: where the moving pane ends up */ hinge?: Side;
  /** 1: the leaf opens towards +Z (camera side), -1: away from it */ swing?: 1 | -1;
  /** leaf */ color?: ColorName; /** frame */ frame?: ColorName;
}
export interface DoorInfo { w: number; h: number; /** free width when open */ clear: number }
const LOW = 1.2;
const spots = (z: number): Anchor[] => [
  { name: "front", at: [0, 0, z], facing: PI, pose: "stand", approach: [0, z] },
  { name: "back", at: [0, 0, -z], facing: 0, pose: "stand", approach: [0, -z] },
];
function done(name: string, g: THREE.Group, label: string | undefined, height: number, door: DoorInfo, area: Rect, animate?: (k: number, t: number) => void): Piece {
  const p = piece(name, g, { ...(label ? { label } : {}), footprint: [0, 0], height, anchors: spots(0.75) }, animate);
  Object.assign(p.userData, { door, swingArea: area });
  return p;
}
const OPEN = (95 * PI) / 180;
/** Hangs a leaf on its hinge and returns the moving group, how to turn it and the floor it sweeps. The leaf's own origin: middle of its width, middle of its thickness. */
function hang(body: THREE.Group, o: { w: number; t: number; hinge: Side; swing: 1 | -1; lw: number; d: number; gap: number; ys: number[] }) {
  if (o.swing < 0) body.rotation.y = PI;
  const s = (o.hinge === "left" ? -1 : 1) * o.swing, px = s * (o.w / 2 - IN), pz = o.t / 2 + PROUD - 0.016;
  const mv = new THREE.Group(), leaf = new THREE.Group();
  mv.name = "mv-leaf"; mv.position.set(px, 0, pz); body.add(mv); mv.add(leaf);
  leaf.position.set(-s * (o.gap + o.lw / 2), 0, -o.d / 2);
  for (const y of o.ys) put(body, barrel(), mat("brass", "metal"), { at: [px - s * 0.002, y, pz + 0.008] });
  const L = o.gap + o.lw, back = Math.sin(OPEN - H) * L, xs = [px + s * back, px - s * L].map((x) => x * o.swing), zs = [o.t / 2, pz + L].map((z) => z * o.swing);
  const area: Rect = [Math.min(xs[0]!, xs[1]!), Math.min(zs[0]!, zs[1]!), Math.max(xs[0]!, xs[1]!), Math.max(zs[0]!, zs[1]!)];
  return { mv, leaf, /** x of the lock side inside the leaf */ lock: -s, turn: (k: number) => { mv.rotation.y = s * OPEN * smooth(k); }, area };
}

/* ====================================================================================
   1  Inner door
   ==================================================================================== */
const LEAF_D = 0.05, GAP = 0.006;
export function buildInnerDoor(o: DoorOpts = {}): Piece {
  const { w = 1, h = SIZE.doorH, t = 0.12, hinge = "left", swing = 1, color = "cream", frame = "oak" } = o;
  if (h < LOW) return buildCutDoor(o);
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const lw = w - IN * 2 - GAP * 2, y0 = 0.014, lh = h - IN - GAP - y0, st = 0.125, pw = lw - st * 2, lock = 0.8;
  const zl = t / 2 + PROUD - 0.016 - LEAF_D;
  put(body, doorFrame(w, h, t, zl - 0.003), mat(frame, "satin"));
  const { mv, leaf, lock: ls, turn, area } = hang(body, { w, t, hinge, swing, lw, d: LEAF_D, gap: GAP, ys: [0.26, h * 0.5 + 0.02, h - 0.3] });
  const f: Field[] = [
    { gen: rect(0, y0 + 0.17, pw, lock - 0.1 - y0 - 0.17, 0.05) },
    { gen: arched(0, lock + 0.1, pw, y0 + lh - 0.12 - lock - 0.1, 0.05, Math.min(0.12, pw * 0.2), 52, 2, 2, 6) },
  ];
  put(leaf, leafGeo(`inner${[w, h]}`, rect(0, y0, lw, lh, 0.02, 0.044, 1, 3), LEAF_D, f), mat(color, "satin"));
  knobs(leaf, ls * (lw / 2 - st / 2), lock, LEAF_D);
  mergeStatic(mv); mergeStatic(g);
  return done("inner-door", g, undefined, h + LAP, { w, h, clear: w - IN * 2 - LEAF_D - 0.01 }, area, (k) => turn(k));
}

/* ====================================================================================
   2  Half door for the low cut-away walls
   ==================================================================================== */
/** Soft rail on top of a low leaf; follows the arch and runs a little way down the shoulders. */
function topRail(key: string, a: number, top: number, r: number, bend: number, d: number): THREE.BufferGeometry {
  const lift = 0.022, dip = 0.03, W = lift + dip, z = d / 2 + 0.016, down = 0.05;
  const mk = (x: number) => { const l = portal(a + x, top + x, r + x, bend, 3, 6); const y = l.p[1]![1] - down; l.p[0]![1] = y; l.p[l.p.length - 1]![1] = y; return l; };
  const f = [...soft(0, z, 0.022, 2).map(([u, q]) => ({ e: 0 as const, u, z: q })), ...soft(0, z, 0.012, 1, true).map(([u, q]) => ({ e: 1 as const, u, z: q }))];
  return moulding(`tr${key}`, mk(lift), mk(-dip), W, [...f, ...[...f].reverse().map((v) => ({ ...v, z: -v.z }))], { ends: true });
}
export function buildCutDoor(o: DoorOpts = {}): Piece {
  const { w = 1, h = SIZE.wallCutH, t = 0.12, hinge = "left", swing = 1, color = "cream", frame = "oak" } = o;
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const lw = w - IN * 2 - GAP * 2 - 0.02, y0 = 0.03, top = h - 0.072, st = 0.125, r = 0.12, bend = 66;
  posts(body, w, h, t, mat(frame, "satin"));
  const { mv, leaf, lock, turn, area } = hang(body, { w, t, hinge, swing, lw, d: LEAF_D, gap: GAP + 0.01, ys: [0.26, h - 0.3] });
  put(leaf, leafGeo(`cut${[w, h]}`, arched(0, y0, lw, top - y0, 0.02, r, bend, 1, 3, 6), LEAF_D, [
    { gen: arched(0, y0 + 0.13, lw - st * 2, top - y0 - 0.13 - 0.13, 0.05, 0.08, 62, 2, 2, 6) },
  ]), mat(color, "satin"));
  put(leaf, topRail(`cut${[w, h]}`, lw / 2, top, r, bend, LEAF_D), mat(frame, "satin"));
  knobs(leaf, lock * (lw / 2 - st / 2), 0.7, LEAF_D);
  mergeStatic(mv); mergeStatic(g);
  return done("cut-door", g, undefined, h + CAP, { w, h, clear: w - IN * 2 - LEAF_D - 0.03 }, area, (k) => turn(k));
}

/* ====================================================================================
   3  Archway without a door
   ==================================================================================== */
export function buildArchway(o: { w?: number; h?: number; t?: number; color?: ColorName } = {}): Piece {
  const { w = 1.2, h = SIZE.doorH, t = 0.12, color = "oak" } = o;
  const g = new THREE.Group(), m = mat(color, "satin");
  if (h < LOW) posts(g, w, h, t, m);
  else {
    const W = IN + LAP, zf = t / 2 + PROUD, out = portal(w / 2 + LAP, h + LAP, 0.13, 90, 4, 8), inn = portal(w / 2 - IN, h - IN, 0.24, 30, 4, 8);
    const f = [...soft(0, zf, 0.034, 3).map(([u, z]) => ({ e: 0 as const, u, z })), ...soft(0, zf, 0.034, 3, true).map(([u, z]) => ({ e: 1 as const, u, z }))];
    put(g, moulding(`aw${[w, h, t]}`, out, inn, W, [...f, ...[...f].reverse().map((v) => ({ ...v, z: -v.z }))]), m);
  }
  mergeStatic(g);
  return done("archway", g, undefined, h + (h < LOW ? CAP : LAP), { w, h, clear: w - IN * 2 }, [0, 0, 0, 0]);
}

/* ====================================================================================
   4  Front door 正門
   ==================================================================================== */
export interface FrontDoorOpts extends DoorOpts { /** low version for the cut-away wall (also when h < 1.2) */ cut?: boolean; /** leave out doorstep and mat */ step?: boolean; /** side of the lamp; default: the side of the handle */ lamp?: Side }
/** The front door opens into the house by default (swing -1); doorstep, mat and lamp are outside, at +Z. */
export function buildFrontDoor(o: FrontDoorOpts = {}): Piece {
  const cut = o.cut ?? (o.h !== undefined && o.h < LOW);
  const { w = 1.2, h = cut ? SIZE.wallCutH : SIZE.doorH, t = 0.12, hinge = "left", swing = -1, color = "terracotta", frame = "cream", step = true } = o;
  const g = new THREE.Group(), body = new THREE.Group(), brass = mat("brass", "metal"), D = 0.06, y0 = 0.056; g.add(body);
  const pane0 = glass().clone(), glow = mat("glowWarm", "glow").clone(); pane0.color.set("#ffe3b0"); pane0.opacity = 0.55; pane0.emissive.set("#ffc978"); pane0.emissiveIntensity = 0.12; glow.emissiveIntensity = 0.12;
  const R = 0.3, bend = 38, lw = w - IN * 2 - GAP * 2 - (cut ? 0.02 : 0), st = 0.14;
  const hg = hang(body, { w, t, hinge, swing, lw, d: D, gap: GAP + (cut ? 0.01 : 0), ys: cut ? [0.28, h - 0.3] : [0.28, 0.86, h - 0.52] });
  const { mv, leaf, lock } = hg, fm = mat(frame, "satin"), lm = mat(color, "satin");
  const low = (y: number, hh: number): Field[] => { const gap = 0.07, pw = (lw - st * 2 - gap) / 2; return [-1, 1].map((s) => ({ gen: rect(s * (pw + gap) / 2, y, pw, hh, 0.045) })); };
  if (cut) {
    posts(body, w, h, t, fm);
    const top = h - 0.072;
    put(leaf, leafGeo(`fc${[w, h]}`, arched(0, y0, lw, top - y0, 0.02, 0.14, 60, 1, 3, 8), D, low(y0 + 0.13, top - y0 - 0.42)), lm);
    put(leaf, topRail(`fc${[w, h]}`, lw / 2, top, 0.14, 60, D), fm);
  } else {
    put(body, doorFrame(w, h, t, t / 2 + PROUD - 0.016 - D - 0.003, { r: R, bend }), fm);
    const top = h - IN - GAP, wy = 1.13, ww = lw - 0.3, wh = top - 0.14 - wy, a = ww / 2 - 0.032;
    put(leaf, leafGeo(`fd${[w, h]}`, arched(0, y0, lw, top - y0, 0.02, R - GAP, bend, 1, 4, 8), D, [...low(y0 + 0.13, 0.62), { gen: arched(0, wy, ww, wh, 0.05, R * 0.72, bend, 2, 3, 8), window: true }]), lm);
    put(leaf, pane(`fw${[w, h]}`, arched(0, wy, ww, wh, 0.05, R * 0.72, bend, 2, 3, 8)(0.03).p), pane0, { shadow: false });
    // fan of bars in the arched light
    const c = wy + 0.03, r0 = Math.min(0.13, a * 0.42), ring = pipe(Array.from({ length: 5 }, (_, i): [number, number, number] => [Math.cos((i / 4) * PI) * r0, Math.sin((i / 4) * PI) * r0, 0]), 0.016, 8, 6);
    put(leaf, ring, lm, { at: [0, c, 0] });
    for (const q of [45, 90, 135]) { const an = (q * PI) / 180, len = 0.46; put(leaf, bar(0.03, len, 0.03), lm, { at: [Math.cos(an) * (r0 + len / 2), c + Math.sin(an) * (r0 + len / 2), 0], rot: [0, 0, an - H] }); }
  }
  // letter slot and handles
  const slotY = cut ? h - 0.24 : 0.965, out = swing > 0 ? 1 : 1;
  for (const s of [1, -1]) {
    const ry = s > 0 ? 0 : PI;
    put(leaf, badge("slot", rect(0, -0.045, 0.3, 0.09, 0.04, undefined, 3), 0.012), brass, { at: [0, slotY, (s * D) / 2], rot: [0, ry, 0] });
    put(leaf, badge("flap", rect(0, -0.021, 0.22, 0.042, 0.02, undefined, 2), 0.022), brass, { at: [0, slotY, (s * D) / 2], rot: [0, ry, 0] });
    const hx = lock * (lw / 2 - 0.075), hy = cut ? 0.62 : 0.86, hl = cut ? 0.15 : 0.2;
    put(leaf, pipe([[hx, hy - hl, s * (D / 2 + 0.05)], [hx, hy, s * (D / 2 + 0.056)], [hx, hy + hl, s * (D / 2 + 0.05)]], 0.02, 3, 8), brass);
    for (const q of [-1, 1]) put(leaf, once("mount", () => lathe([[0.03, 0], [0.028, 0.012], [0.014, 0.02], [0.014, 0.05]], 8).clone().rotateX(H)), brass, { at: [hx, hy + q * hl * 0.72, (s * D) / 2], rot: [0, ry, 0] });
  }
  // stone sill and doorstep, soft mat
  const stone = mat("stone", "matte");
  put(g, slab(roundRect(w - 0.02, t + 0.1, 0.02, 1), 0.04, 0.014, 0.004, 2), stone);
  if (step) {
    const sw = w + 0.36, sd = 0.72, z0 = t / 2 + 0.02;
    put(g, slab(roundRect(sw, sd, 0.12, 4), 0.034, 0.016, 0.004, 2), stone, { at: [0, 0, z0 + sd / 2] });
    put(g, loft(roundRect(w * 0.72, 0.42, 0.09, 4), [[-0.01, 0.03], [0, 0.036], [-0.004, 0.047], [-0.02, 0.052], [-0.045, 0.051], [-0.052, 0.046]]), mat("honey", "fabric"), { at: [0, 0, z0 + 0.37] });
    put(g, loft(roundRect(w * 0.72, 0.42, 0.09, 4), [[-0.05, 0.046], [-0.058, 0.05], [-0.075, 0.052]], { capB: true }), mat("sand", "fabric"), { at: [0, 0, z0 + 0.37] });
  }
  // lamp: on a bracket beside the frame, or on the post of the low wall
  const lside = (o.lamp ?? (hinge === "left" ? "right" : "left")) === "left" ? -1 : 1, globe = new THREE.Group(); globe.name = "mv-lamp"; g.add(globe);
  if (cut) {
    const x = lside * (w / 2 + POST / 2 - IN), y = h + CAP;
    put(g, lathe([[0.06, -0.01], [0.055, 0.014], [0.028, 0.024], [0.03, 0.04], [0.05, 0.052], [0.048, 0.062]], 14), brass, { at: [x, y, 0] });
    put(globe, sph(0.082, 16, 12), glow, { at: [x, y + 0.122, 0] });
  } else {
    const x = lside * (w / 2 + LAP + 0.17), y = 1.42, z = t / 2;
    put(g, once("lampbase", () => lathe([[0.062, 0], [0.058, 0.016], [0.024, 0.026]], 14).clone().rotateX(H)), brass, { at: [x, y - 0.12, z] });
    put(g, pipe([[x, y - 0.12, z + 0.015], [x, y - 0.135, z + 0.07], [x, y - 0.1, z + 0.11], [x, y - 0.07, z + 0.112]], 0.016, 7, 7), brass);
    put(g, lathe([[0.02, -0.012], [0.05, 0], [0.056, 0.022]], 14), brass, { at: [x, y - 0.078, z + 0.112] });
    put(globe, sph(0.086, 16, 12), glow, { at: [x, y + 0.004, z + 0.112] });
  }
  void out;
  mergeStatic(mv); mergeStatic(globe); mergeStatic(g);
  const p = done("front-door", g, "正門", cut ? h + CAP + 0.21 : h + LAP, { w, h, clear: w - IN * 2 - D - 0.03 }, hg.area, (k) => hg.turn(k));
  p.userData.extras = { lamp: (k: number) => { glow.emissiveIntensity = 0.12 + 1.25 * k; pane0.emissiveIntensity = 0.12 + 0.75 * k; } };
  return p;
}

/* ====================================================================================
   5  Sliding door between living room and kitchen 推拉門
   ==================================================================================== */
export function buildSlidingDoor(o: DoorOpts = {}): Piece {
  const { w = 2, h = SIZE.doorH, t = 0.12, color = "oak", frame = "cream" } = o;
  const g = new THREE.Group(), low = h < LOW, brass = mat("brass", "metal"), D = 0.052, stile = 0.075, wi = w - IN * 2;
  const lw = wi / 2 + (low ? 0.03 : 0.045), y0 = low ? 0.06 : 0.03, top = low ? h - 0.05 : h - IN + 0.05, zc = t / 2 + PROUD + (low ? 0.024 : 0) + 0.014 + D / 2;
  if (low) posts(g, w, h, t, mat(frame, "satin")); else {
    const W = IN + LAP, zf = t / 2 + PROUD, f = [...soft(0, zf, 0.034, 3).map(([u, z]) => ({ e: 0 as const, u, z })), ...soft(0, zf, 0.03, 2, true).map(([u, z]) => ({ e: 1 as const, u, z }))];
    put(g, moulding(`sf${[w, h, t]}`, portal(w / 2 + LAP, h + LAP, 0.11), portal(w / 2 - IN, h - IN, 0.05), W, [...f, ...[...f].reverse().map((v) => ({ ...v, z: -v.z }))]), mat(frame, "satin"));
  }
  const railY = top + 0.075, rx = wi / 2 + lw + 0.05, wheelR = 0.052;
  if (low) put(g, slab(roundRect(rx * 2, 0.07, 0.034, 3), 0.018, 0.012, 0.002, 2), brass, { at: [0, 0, zc] });
  else {
    put(g, once(`rail${rx}`, () => lathe([[0.0001, -rx - 0.03], [0.026, -rx - 0.024], [0.034, -rx], [0.03, -rx + 0.02], [0.021, -rx + 0.032], [0.021, rx - 0.032], [0.03, rx - 0.02], [0.034, rx], [0.026, rx + 0.024], [0.0001, rx + 0.03]], 10).clone().rotateZ(H)), brass, { at: [0, railY, zc] });
    const n = Math.max(3, Math.round((rx * 2) / 1.1) + 1);
    for (let i = 0; i < n; i++) put(g, once(`stand${zc}`, () => lathe([[0.042, 0], [0.04, 0.014], [0.016, 0.022], [0.016, zc - t / 2]], 10).clone().rotateX(H)), brass, { at: [-rx + 0.12 + (i / (n - 1)) * (rx * 2 - 0.24), railY, t / 2] });
  }
  const leaves = [-1, 1].map((s) => {
    const mv = new THREE.Group(); mv.name = s < 0 ? "mv-left" : "mv-right"; mv.position.z = zc; g.add(mv);
    const wood = mat(color, "satin"), hh = top - y0, iw = lw - stile * 2, ih = hh - stile * 2, rows = low ? 1 : 3, cols = Math.max(2, Math.round(iw / 0.42));
    put(mv, sash(`sl${[lw, hh, y0]}`, rect(0, y0, lw, hh, 0.045, 0.06, 2, 3), stile, D), wood);
    for (let i = 1; i < cols; i++) put(mv, bar(0.03, ih + 0.02, 0.032), wood, { at: [-iw / 2 + (iw * i) / cols, y0 + hh / 2, 0] });
    for (let i = 1; i < rows; i++) put(mv, bar(0.03, iw + 0.02, 0.032), wood, { at: [0, y0 + stile + (ih * i) / rows, 0], rot: [0, 0, H] });
    put(mv, pane(`sg${[iw, ih]}`, rect(0, 0, iw + 0.02, ih + 0.02, 0.01, undefined, 1)(0).p), glass(), { at: [0, y0 + stile - 0.01, 0], shadow: false });
    gleams(mv, iw, ih, 0, y0 + stile, 0.004);
    const wheel = once(`wheel${wheelR}`, () => lathe([[0.0001, -0.022], [0.018, -0.022], [0.02, -0.014], [wheelR * 0.86, -0.013], [wheelR, -0.007], [wheelR, 0.007], [wheelR * 0.86, 0.013], [0.02, 0.014], [0.018, 0.022], [0.0001, 0.022]], 14).clone().rotateX(H));
    for (const q of [-1, 1]) {
      const x = q * (lw / 2 - Math.min(0.2, lw * 0.22));
      if (low) put(mv, wheel, brass, { at: [x, 0.018 + wheelR, 0], scale: [1, 1, 1.5] });
      else {
        put(mv, wheel, brass, { at: [x, railY + 0.021 + wheelR, 0] });
        put(mv, badge("strap", rect(0, 0, 0.052, 0.3, 0.025, undefined, 2), 0.014, 0.006), brass, { at: [x, railY + 0.021 + wheelR - 0.235, D / 2 - 0.002] });
      }
    }
    const hx = -s * (lw / 2 - stile / 2), hy = low ? 0.56 : 0.84, hl = low ? 0.13 : 0.17;
    put(mv, pipe([[hx, hy - hl, D / 2 - 0.004], [hx, hy - hl + 0.018, D / 2 + 0.034], [hx, hy + hl - 0.018, D / 2 + 0.034], [hx, hy + hl, D / 2 - 0.004]], 0.016, 8, 7, 0.016, 0.2), brass);
    mergeStatic(mv);
    return mv;
  });
  mergeStatic(g);
  const move = (k: number) => { const e = smooth(k) * (wi / 2); leaves[0]!.position.x = -lw / 2 - 0.002 - e; leaves[1]!.position.x = lw / 2 + 0.002 + e; };
  move(0);
  const x = wi / 2 + lw;
  return done("sliding-door", g, "推拉門", low ? h + CAP : railY + 0.13, { w, h, clear: wi }, [-x, t / 2, x, zc + D / 2 + 0.05], (k) => move(k));
}

/* ====================================================================================
   6  Balcony door 陽台推門
   ==================================================================================== */
export function buildBalconyDoor(o: DoorOpts = {}): Piece {
  const { w = 2, h = SIZE.doorH, t = 0.12, hinge = "left", color = "oak" } = o, frame = o.frame ?? color;
  const g = new THREE.Group(), D = 0.042, stile = 0.058, wi = w - IN * 2, wood = mat(color, "satin"), s = hinge === "left" ? -1 : 1;
  const zf = t / 2 + PROUD, W = IN + LAP, f = [...soft(0, zf, 0.034, 3).map(([u, z]) => ({ e: 0 as const, u, z })), ...soft(0, zf, 0.03, 2, true).map(([u, z]) => ({ e: 1 as const, u, z }))];
  put(g, moulding(`bf${[w, h, t]}`, portal(w / 2 + LAP, h + LAP, 0.11), portal(w / 2 - IN, h - IN, 0.05), W, [...f, ...[...f].reverse().map((v) => ({ ...v, z: -v.z }))]), mat(frame, "satin"));
  put(g, slab(roundRect(w - 0.02, t + PROUD * 2, 0.03, 2), 0.03, 0.014, 0.004, 2), mat(frame, "satin"));
  const y0 = 0.032, hh = h - IN - 0.004 - y0, lw = wi / 2 + stile / 2, iw = lw - stile * 2, ih = hh - stile * 2;
  const make = (into: THREE.Group) => {
    put(into, sash(`bp${[lw, hh]}`, rect(0, y0, lw, hh, 0.04, 0.046, 2, 2), stile, D), wood);
    put(into, pane(`bg${[iw, ih]}`, rect(0, 0, iw + 0.02, ih + 0.02, 0.01, undefined, 1)(0).p), glass(), { at: [0, y0 + stile - 0.01, 0], shadow: false });
    gleams(into, iw, ih, 0, y0 + stile, 0.004);
  };
  const fixed = new THREE.Group(), mv = new THREE.Group(), z = D / 2 + 0.003, x0 = wi / 2 - lw / 2; mv.name = "mv-pane";
  fixed.position.set(s * x0, 0, -z); g.add(fixed); make(fixed); make(mv); g.add(mv);
  // pull on both faces of the stile that closes against the frame
  const hx = -s * (lw / 2 - stile / 2), hy = h < LOW ? 0.55 : 0.84;
  for (const q of [1, -1]) put(mv, badge("pull", rect(0, -0.13, 0.034, 0.26, 0.016, undefined, 3), 0.026, 0.012), mat("brass", "metal"), { at: [hx, hy, (q * D) / 2], rot: [0, q > 0 ? 0 : PI, 0] });
  mergeStatic(mv); mergeStatic(g);
  const move = (k: number) => { mv.position.set(-s * x0 + s * smooth(k) * (2 * x0 - 0.05), 0, z); };
  move(0);
  return done("balcony-door", g, "陽台推門", h + LAP, { w, h, clear: 2 * x0 - 0.05 }, [-wi / 2, -t / 2, wi / 2, t / 2], (k) => move(k));
}

/* ---------- preview only: a wall with an opening around a door ---------- */
const BUILD = { buildInnerDoor, buildCutDoor, buildArchway, buildFrontDoor, buildSlidingDoor, buildBalconyDoor } as const;
export function _demo(fn: keyof typeof BUILD, opts: FrontDoorOpts = {}, side = 0.7, wallColor: ColorName = "cream"): THREE.Group {
  const root = new THREE.Group(), p = BUILD[fn](opts) as Piece, { w, h } = p.userData.door as DoorInfo, t = opts.t ?? 0.12, low = h < LOW, top = low ? h : SIZE.wallFullH, m = mat(wallColor, "matte");
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(side, top, t), m); b.position.set(s * (w / 2 + side / 2), top / 2, 0); b.castShadow = b.receiveShadow = true; root.add(b);
    if (low) { const c = new THREE.Mesh(slab(roundRect(side, t + 0.05, 0.03, 2), 0.05, 0.02), mat("oak", "satin")); c.position.set(s * (w / 2 + side / 2), top, 0); c.castShadow = true; root.add(c); }
  }
  if (!low) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, top - h, t), m); b.position.set(0, (top + h) / 2, 0); b.castShadow = b.receiveShadow = true; root.add(b); }
  root.add(p);
  root.userData = { ...p.userData };
  return root;
}
