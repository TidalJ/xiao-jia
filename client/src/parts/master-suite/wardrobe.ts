/* Walk-in wardrobe: the wardrobe wall (one per character), the dirty-laundry basket,
   the full-length mirror and the dressing bench. */
import * as THREE from "three";
import { C, cyl, mat, mergeStatic, piece, put, sph } from "../shared/kit";
import type { ColorName, Piece } from "../shared/kit";
import { cushion, loft, roundRect, slab, squircle } from "./shapes";

/* ---------- small geometry helpers (few triangles, smooth normals) ---------- */
type V2 = [number, number];
type V3 = [number, number, number];
const memo = new Map<string, THREE.BufferGeometry>();
const once = (k: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  let g = memo.get(k);
  if (!g) memo.set(k, (g = make()));
  return g;
};
const build = (pos: number[], idx: number[], nor?: number[]): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
};
const PI = Math.PI, TAU = PI * 2, H = PI / 2;

/** Outline in XY, counter-clockwise, with outward normals. Every corner is a tangent arc, so shading stays smooth. */
interface Outline2 { p: V2[]; n: V2[] }
const arcTo = (o: Outline2, cx: number, cy: number, r: number, a0: number, a1: number, seg: number) => {
  for (let i = 0; i <= seg; i++) { const a = a0 + ((a1 - a0) * i) / seg; o.p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); o.n.push([Math.cos(a), Math.sin(a)]); }
};
/** Rounded rectangle, bottom centre at (x, y); rb / rt = bottom and top corner radius. */
const rr = (x: number, y: number, w: number, h: number, rb: number, rt = rb, seg = 3): Outline2 => {
  const o: Outline2 = { p: [], n: [] }, a = w / 2;
  arcTo(o, x + a - rb, y + rb, rb, -H, 0, seg); arcTo(o, x + a - rt, y + h - rt, rt, 0, H, seg);
  arcTo(o, x - a + rt, y + h - rt, rt, H, PI, seg); arcTo(o, x - a + rb, y + rb, rb, PI, PI + H, seg);
  return o;
};
/** Same with a softly arched top. h = height at the crown; bend = degrees of the shoulder arc (90 = flat top). */
const arch = (x: number, y: number, w: number, h: number, rb: number, rs: number, bend: number, seg = 3, top = 6): Outline2 => {
  const o: Outline2 = { p: [], n: [] }, a = w / 2, al = (bend * PI) / 180;
  const R = (a - rs) / Math.cos(al) + rs, Y = h - R, yc = Y + R * Math.sin(al) - rs * Math.sin(al);
  arcTo(o, x + a - rb, y + rb, rb, -H, 0, seg); arcTo(o, x + a - rs, y + yc, rs, 0, al, seg);
  const big: Outline2 = { p: [], n: [] }; arcTo(big, x, y + Y, R, al, PI - al, top);
  o.p.push(...big.p.slice(1, -1)); o.n.push(...big.n.slice(1, -1));
  arcTo(o, x - a + rs, y + yc, rs, PI - al, PI, seg); arcTo(o, x - a + rb, y + rb, rb, PI, PI + H, seg);
  return o;
};
/** Rounded rectangle with four corner radii (bottom right, top right, top left, bottom left) and as many points per corner. */
const rr4 = (x: number, y: number, w: number, h: number, r: [number, number, number, number], seg: [number, number, number, number] = [3, 3, 3, 3]): Outline2 => {
  const o: Outline2 = { p: [], n: [] }, a = w / 2;
  arcTo(o, x + a - r[0], y + r[0], r[0], -H, 0, seg[0]); arcTo(o, x + a - r[1], y + h - r[1], r[1], 0, H, seg[1]);
  arcTo(o, x - a + r[2], y + h - r[2], r[2], H, PI, seg[2]); arcTo(o, x - a + r[3], y + r[3], r[3], PI, PI + H, seg[3]);
  return o;
};
/** Thick band laid over the shoulders and crown of an `arch` outline: a soft roof with round ends. `down` = how far it runs below the shoulders. */
const hood = (w: number, h: number, rs: number, bend: number, thick: number, down: number, seg = 5, top = 8): Outline2 => {
  const a = w / 2, al = (bend * PI) / 180, R = (a - rs) / Math.cos(al) + rs, Y = h - R, yc = Y + (R - rs) * Math.sin(al), t = thick / 2;
  const line: Outline2 = { p: [], n: [] };
  line.p.push([a, yc - down]); line.n.push([1, 0]);
  arcTo(line, a - rs, yc, rs, 0, al, seg);
  const big: Outline2 = { p: [], n: [] }; arcTo(big, 0, Y, R, al, PI - al, top);
  line.p.push(...big.p.slice(1, -1)); line.n.push(...big.n.slice(1, -1));
  arcTo(line, -a + rs, yc, rs, PI - al, PI, seg); line.p.push([-a, yc - down]); line.n.push([-1, 0]);
  const o: Outline2 = { p: [], n: [] }, c = line.p.map(([x, y], i): V2 => [x + line.n[i]![0] * t, y + line.n[i]![1] * t]), L = c.length - 1;
  c.forEach(([x, y], i) => { o.p.push([x + line.n[i]![0] * t, y + line.n[i]![1] * t]); o.n.push(line.n[i]!); });
  const e: Outline2 = { p: [], n: [] }; arcTo(e, c[L]![0], c[L]![1], t, PI, TAU, 4); o.p.push(...e.p.slice(1, -1)); o.n.push(...e.n.slice(1, -1));
  for (let i = L; i >= 0; i--) { const [nx, ny] = line.n[i]!; o.p.push([c[i]![0] - nx * t, c[i]![1] - ny * t]); o.n.push([-nx, -ny]); }
  const f: Outline2 = { p: [], n: [] }; arcTo(f, c[0]![0], c[0]![1], t, PI, TAU, 4); o.p.push(...f.p.slice(1, -1)); o.n.push(...f.n.slice(1, -1));
  return o;
};
/** Block cut from an outline, from z0 (back) to z1 (front), front edges rounded by `bf`, back edges by `bb`; holes get rounded lips (`bh`). */
function carve(out: Outline2, z0: number, z1: number, bf: number, o: { bb?: number; bh?: number; holes?: Outline2[]; seg?: number; back?: boolean } = {}): THREE.BufferGeometry {
  const { bb = 0, bh = bf, holes = [], seg = 2, back = true } = o;
  return once(`cv${JSON.stringify([out, z0, z1, bf, o])}`, () => {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [];
    const wall = (c: Outline2, b0: number, b1: number, s: 1 | -1): V2[] => {
      const rings: [number, number, number, number][] = []; // offset inwards, z, cos, sin
      if (b0) for (let i = 0; i < seg; i++) { const a = -H + (i / seg) * H; rings.push([b0 * (1 - Math.cos(a)), z0 + b0 + b0 * Math.sin(a), Math.cos(a), Math.sin(a)]); }
      rings.push([0, z0 + b0 + (s < 0 ? 0.02 : 0), 1, 0]); // holes stop short of the back face
      for (let i = 0; i <= seg; i++) { const a = (i / seg) * H; rings.push([b1 * (1 - Math.cos(a)), z1 - b1 + b1 * Math.sin(a), Math.cos(a), Math.sin(a)]); }
      const n = c.p.length, base = pos.length / 3;
      for (const [off, z, cs, sn] of rings) c.p.forEach(([x, y], i) => { const [nx, ny] = c.n[i]!; pos.push(x - nx * off * s, y - ny * off * s, z); nor.push(nx * cs * s, ny * cs * s, sn); });
      for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
        const a = base + r * n + i, b = base + r * n + ((i + 1) % n), d = a + n, e = b + n;
        if (s > 0) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e);
      }
      return c.p.map(([x, y], i) => [x - c.n[i]![0] * b1 * s, y - c.n[i]![1] * b1 * s]);
    };
    const cap = (c: V2[], hs: V2[][], z: number, s: 1 | -1) => {
      const base = pos.length / 3, v = (l: V2[]) => l.map(([x, y]) => new THREE.Vector2(x, y));
      for (const [x, y] of [c, ...hs].flat()) { pos.push(x, y, z); nor.push(0, 0, s); }
      const rev = hs.map((h) => [...h].reverse()); let at = base + c.length;
      // triangulateShape wants holes clockwise; map its indices back to ours
      const map: number[] = c.map((_, i) => base + i); for (const h of hs) { for (let i = h.length - 1; i >= 0; i--) map.push(at + i); at += h.length; }
      for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(v(c), rev.map(v)) as [number, number, number][]) if (s > 0) idx.push(map[a]!, map[b]!, map[d]!); else idx.push(map[a]!, map[d]!, map[b]!);
    };
    const front = wall(out, bb, bf, 1), hf = holes.map((h) => wall(h, 0, bh, -1));
    cap(front, hf, z1, 1);
    if (back) cap(out.p.map(([x, y], i) => [x - out.n[i]![0] * bb, y - out.n[i]![1] * bb]), [], z0, -1);
    return build(pos, idx, nor);
  });
}
/** Shelf board along x with a half-round front nose. Back at z0, nose at z1, top at y = 0. Ends are open (they sit in the side walls). */
const board = (w: number, h: number, z0: number, z1: number): THREE.BufferGeometry => once(`bo${[w, h, z0, z1]}`, () => {
  const s: [number, number, number, number][] = [[-h, z0, -1, 0]], r = h / 2, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i <= 4; i++) { const a = -H + (i / 4) * PI; s.push([-r + r * Math.sin(a), z1 - r + r * Math.cos(a), Math.sin(a), Math.cos(a)]); }
  s.push([0, z0, 1, 0]);
  for (const [y, z, ny, nz] of s) for (const x of [-w / 2, w / 2]) { pos.push(x, y, z); nor.push(0, ny, nz); }
  for (let i = 0; i < s.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return build(pos, idx, nor);
});
/** Soft body made of flat rings from top to bottom: [y, half width, half depth, centre z = 0, fold depth = 0]. caps: 1 = top closed, 2 = bottom, 3 = both. */
type Ring = [number, number, number, number?, number?];
const shell = (rings: Ring[], seg = 10, n = 2.3, folds = 4, caps = 3): THREE.BufferGeometry => once(`sh${JSON.stringify([rings, seg, n, folds, caps])}`, () => {
  const pos: number[] = [], idx: number[] = [];
  const pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n);
  for (const [y, a, b, cz = 0, f = 0] of rings) for (let i = 0; i < seg; i++) {
    const t = ((i + 0.5) / seg) * TAU, w = 1 + f * Math.cos(t * folds);
    pos.push(a * pw(Math.cos(t)) * w, y, cz + b * pw(Math.sin(t)) * w);
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) {
    const a = r * seg + i, b = r * seg + ((i + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg);
  }
  const L = (rings.length - 1) * seg, r0 = rings[0]!, r1 = rings[rings.length - 1]!, c = pos.length / 3;
  pos.push(0, r0[0], r0[3] ?? 0, 0, r1[0], r1[3] ?? 0);
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; if (caps & 1) idx.push(c, j, i); if (caps & 2) idx.push(c + 1, L + i, L + j); }
  return build(pos, idx);
});
/** Tapering limb in the XY plane through points [x, y, radius]; `flat` squashes it in z. */
const limb = (pts: V3[], sides = 6, flat = 1, caps = 3): THREE.BufferGeometry => once(`li${JSON.stringify([pts, sides, flat, caps])}`, () => {
  const pos: number[] = [], idx: number[] = [], n = pts.length;
  pts.forEach(([x, y, r], i) => {
    const p = pts[Math.max(0, i - 1)]!, q = pts[Math.min(n - 1, i + 1)]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, tx = (q[0] - p[0]) / l, ty = (q[1] - p[1]) / l;
    for (let j = 0; j < sides; j++) { const a = (j / sides) * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r; pos.push(x + ty * c, y - tx * c, s * flat); }
  });
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides + j, b = i * sides + ((j + 1) % sides), c = a + sides, d = b + sides; idx.push(a, c, b, b, c, d);
  }
  const m = pos.length / 3, z = pts[n - 1]!, a = pts[0]!; pos.push(a[0], a[1], 0, z[0], z[1], 0);
  for (let j = 0; j < sides; j++) { const k = (j + 1) % sides; if (caps & 1) idx.push(m, j, k); if (caps & 2) idx.push(m + 1, (n - 1) * sides + k, (n - 1) * sides + j); }
  return build(pos, idx);
});

/* ---------- clothes on hangers: origin on the rail, hanging down, front +z ---------- */
type Cloth = "jumper" | "shirt" | "dress" | "coat";
const HOOK = limb([[0, -0.1, 0.012], [0.03, -0.034, 0.012], [0.024, 0.03, 0.012], [-0.03, 0.022, 0.011]], 4, 1, 2);
type Arms = (sides: number) => THREE.BufferGeometry[];
const arm = (pts: V3[]): Arms => (sides) => [limb(pts, sides, 0.85, 2), limb(pts.map(([x, y, r]): V3 => [-x, y, r]), sides, 0.85, 2)];
const LONG = arm([[0.105, -0.16, 0.04], [0.175, -0.18, 0.058], [0.236, -0.4, 0.054], [0.24, -0.455, 0.036]]);
const SHORT = arm([[0.105, -0.16, 0.04], [0.172, -0.175, 0.062], [0.226, -0.262, 0.07], [0.228, -0.272, 0.052]]);
const PUFF = arm([[0.08, -0.15, 0.03], [0.145, -0.155, 0.066], [0.192, -0.21, 0.062], [0.196, -0.236, 0.036]]);
const COATARM = arm([[0.11, -0.165, 0.04], [0.18, -0.185, 0.064], [0.246, -0.47, 0.066], [0.247, -0.482, 0.05]]);
const BODY: Record<Cloth, (seg: number) => THREE.BufferGeometry> = {
  jumper: (n) => shell([[-0.06, 0.048, 0.036], [-0.07, 0.07, 0.056], [-0.1, 0.074, 0.056], [-0.148, 0.17, 0.076], [-0.26, 0.17, 0.092], [-0.43, 0.176, 0.096], [-0.456, 0.15, 0.08], [-0.505, 0.15, 0.078]], n, 2.3, 4, 1),
  shirt: (n) => shell([[-0.085, 0.05, 0.04], [-0.125, 0.14, 0.066], [-0.165, 0.172, 0.076], [-0.3, 0.166, 0.088], [-0.52, 0.186, 0.092, 0, 0.05], [-0.53, 0.15, 0.066, 0, 0.05]], n, 2.3, 4, 0),
  dress: (n) => shell([[-0.08, 0.05, 0.03], [-0.108, 0.108, 0.054], [-0.16, 0.13, 0.068], [-0.315, 0.098, 0.058], [-0.41, 0.155, 0.092, 0, 0.05], [-0.6, 0.225, 0.13, 0, 0.12], [-0.612, 0.19, 0.1, 0, 0.12]], n + 2, 2.1, 4, 1),
  coat: (n) => shell([[-0.085, 0.05, 0.04], [-0.125, 0.15, 0.072], [-0.165, 0.182, 0.084], [-0.33, 0.172, 0.092], [-0.6, 0.2, 0.11, 0, 0.05], [-0.612, 0.17, 0.084, 0, 0.05]], n, 2.3, 4, 1),
};
const COLLAR = shell([[-0.064, 0.05, 0.038], [-0.07, 0.07, 0.058], [-0.112, 0.09, 0.072, 0.004]], 10, 2.3, 4, 1);
const BELT = shell([[-0.288, 0.1, 0.06], [-0.316, 0.116, 0.074], [-0.344, 0.106, 0.064]], 12, 2.1, 4, 0);
const LAPEL = [1, -1].map((s) => limb([[s * 0.07, -0.078, 0.024], [s * 0.078, -0.12, 0.042], [s * 0.012, -0.3, 0.012]], 5, 0.5));
const DOT = sph(0.022, 6, 3);
function hang(g: THREE.Object3D, kind: Cloth, col: ColorName, trim: ColorName, at: V3, ry: number, seen = true) {
  const s = new THREE.Group(); s.position.set(...at); s.rotation.y = ry; g.add(s);
  const m = mat(col), t = mat(trim);
  put(s, HOOK, mat("brass", "metal"), { shadow: false }); put(s, BODY[kind](seen ? 10 : 8), m);
  const arms = kind === "jumper" ? LONG : kind === "shirt" ? SHORT : kind === "dress" ? PUFF : COATARM;
  for (const a of arms(seen ? 6 : 5)) put(s, a, m);
  if (kind === "shirt") put(s, COLLAR, t);
  if (kind === "dress") put(s, BELT, t);
  if (kind === "coat") { for (const l of LAPEL) put(s, l, t, { at: [0, 0, 0.068] }); if (seen) for (const y of [-0.36, -0.47]) put(s, DOT, mat("brass", "metal"), { at: [0, y, 0.094 + (y + 0.36) * -0.07], scale: [1, 1, 0.6] }); }
}
/** A folded garment: plump, with the soft fold to the front. Bottom at y = 0. */
const FOLD = shell([[0.071, 0.108, 0.096], [0.055, 0.14, 0.126], [0.016, 0.14, 0.126], [0.002, 0.122, 0.11]], 8, 5, 4, 1);
function pile(g: THREE.Object3D, cols: ColorName[], at: V3) {
  cols.forEach((c, i) => put(g, FOLD, mat(c), { at: [at[0] + (i % 2 ? 0.008 : -0.006), at[1] + i * 0.066, at[2]], rot: [0, (i % 2 ? 1 : -1) * 0.05, 0], scale: [1 - i * 0.02, 1, 1] }));
}
const SHOE = shell([[0.104, 0.042, 0.046, -0.058], [0.07, 0.052, 0.076, -0.034], [0.05, 0.058, 0.1, -0.008], [0.022, 0.058, 0.113]], 8, 2.4, 4, 1);
const SOLE = shell([[0.036, 0.06, 0.115], [0.002, 0.063, 0.118]], 8, 2.4, 4, 0);
function shoes(g: THREE.Object3D, col: ColorName, at: V3) {
  for (const s of [-1, 1]) for (const [q, c] of [[SHOE, col], [SOLE, "cream"]] as const) put(g, q, mat(c), { at: [at[0] + s * 0.074, at[1], at[2]], rot: [0, s * 0.06, 0] });
}

/* ---------- 1. the wardrobe wall ---------- */
const KNOB = shell([[0.041, 0.023, 0.023], [0.022, 0.036, 0.036], [-0.002, 0.024, 0.024]], 10, 2, 4, 1);
/** A wardrobe wall for one character ("tuan" = sage doors, "shu" = blush doors); two stand in the room facing each other.
    animate(k): both doors swing out about 105 degrees and the upper drawer slides out. */
export function buildWardrobe(side: "tuan" | "shu" = "tuan"): Piece {
  const g = new THREE.Group(), tuan = side === "tuan";
  const door: ColorName = tuan ? "sage" : "blush", c1: ColorName = tuan ? "denim" : "rose", c2: ColorName = tuan ? "sky" : "lilac", c3: ColorName = "butter";
  const cream = mat("cream"), oak = mat("oak", "satin"), brass = mat("brass", "metal"), glow = mat("glowWarm", "glow");
  const Zb = -0.33, Zf = 0.26, y0 = 0.09, W = 2.58, bay = 0.53, mid = 1.22, bx = 0.935, oy = 0.18, top = 1.876, rs = 0.24, bend = 85;
  // carcass: one block with round shoulders and three real openings, oak lining at the back, a thick oak roof that follows the curve
  const holes = [rr4(-bx, oy, bay, 1.53, [0.05, 0.06, 0.17, 0.05], [2, 2, 3, 2]), arch(0, oy, mid, 1.6, 0.05, 0.12, 84, 3, 4), rr4(bx, oy, bay, 1.53, [0.05, 0.17, 0.06, 0.05], [2, 3, 2, 2])];
  put(g, carve(arch(0, y0, W, top - y0, 0.08, rs, bend, 4, 6), Zb, Zf, 0.05, { bh: 0.02, holes }), cream);
  put(g, new THREE.PlaneGeometry(W - 0.12, 1.64), oak, { at: [0, 0.98, Zb + 0.035] });
  put(g, slab(roundRect(W - 0.22, 0.46, 0.05, 2), 0.1, 0.01, 0.008, 1), oak, { at: [0, 0, -0.06] });
  put(g, carve(hood(W, top - 0.006, rs, bend, 0.05, 0, 4, 7), Zb - 0.005, Zf + 0.062, 0.022), oak);

  // middle: glow, shelf, rail with clothes, counter over the drawers
  const zi = Zf - 0.05, shelfY = 1.395, railY = 1.262;
  put(g, board(mid, 0.05, Zb, zi), oak, { at: [0, shelfY, 0] });
  put(g, board(mid - 0.03, 0.036, zi - 0.09, zi - 0.004), glow, { at: [0, shelfY - 0.044, 0], shadow: false });
  put(g, board(mid - 0.2, 0.036, zi - 0.09, zi - 0.004), glow, { at: [0, 1.75, 0], shadow: false });
  put(g, board(mid, 0.05, Zb, zi + 0.02), oak, { at: [0, 0.65, 0] });
  const rail = (x: number, w: number, y: number) => put(g, cyl(0.018, 0.018, w, 6, true), brass, { at: [x, y, -0.03], rot: [0, 0, H] });
  rail(0, mid, railY);
  const turn = 0.82, hung: [Cloth, ColorName, ColorName][] = tuan
    ? [["coat", c1, "cream"], ["shirt", c2, "cream"], ["jumper", c3, c3], ["shirt", "cream", c1], ["jumper", door, door]]
    : [["dress", c1, "cream"], ["shirt", "cream", c2], ["coat", c3, "cream"], ["dress", c2, "cream"], ["jumper", door, door]];
  hung.forEach(([k, a, b], i) => hang(g, k, a, b, [-0.41 + i * 0.205, railY, -0.03], turn + (i % 2 ? 0.06 : -0.05)));
  // top shelf: a folded pile, a hat box with a hat, a bag
  pile(g, [c2, "cream", c1], [-0.4, shelfY, -0.03]);
  put(g, shell([[0.174, 0.13, 0.13], [0.166, 0.142, 0.142], [0.118, 0.142, 0.142], [0.112, 0.128, 0.128], [0, 0.124, 0.124]], 14, 2, 4, 0), mat(door), { at: [0.02, shelfY, -0.03] });
  put(g, shell([[0.112, 0.06, 0.06], [0.1, 0.084, 0.084], [0.036, 0.098, 0.098], [0.02, 0.158, 0.158], [0.004, 0.156, 0.156]], 14, 2, 4, 1), mat(c3), { at: [0.02, shelfY + 0.172, -0.03], rot: [0.03, 0, -0.05] });
  put(g, carve(arch(0, 0, 0.27, 0.19, 0.04, 0.05, 66, 2, 3), -0.06, 0.06, 0.035, { bb: 0.02, seg: 2, back: false }), mat(c1), { at: [0.4, shelfY, 0], rot: [0, -0.2, 0] });
  put(g, limb([[0.075, 0.15, 0.016], [0.07, 0.235, 0.016], [0.03, 0.275, 0.016], [-0.03, 0.275, 0.016], [-0.07, 0.235, 0.016], [-0.075, 0.15, 0.016]], 5, 1, 0), oak, { at: [0.4, shelfY, 0], rot: [0, -0.2, 0] });
  put(g, DOT, brass, { at: [0.387, shelfY + 0.1, 0.06], scale: 1.2 });

  // behind the doors: long things over shoes on one side, shirts over folded piles on the other
  for (const s of [-1, 1]) {
    const x = s * bx, long = tuan === s < 0;
    rail(x, bay, 1.54);
    const two: [Cloth, ColorName, ColorName][] = long ? [["coat", c2, "cream"], ["jumper", c1, c1]] : [["shirt", c3, "cream"], [tuan ? "shirt" : "dress", c1, "cream"]];
    two.forEach(([k, a, b], i) => hang(g, k, a, b, [x - 0.1 + i * 0.2, 1.54, -0.03], 1.12, false));
    put(g, board(bay, 0.045, Zb, zi - 0.03), oak, { at: [x, 0.66, 0] });
    if (long) shoes(g, c1, [x, oy, 0]); else pile(g, [c2, "cream"], [x, oy, -0.02]);
    pile(g, long ? [c3] : [c1], [x, 0.66, -0.02]);
  }

  // drawers: two wide ones, the upper one is a real box
  const dw = mid - 0.036, dh = 0.206, front = carve(rr(0, 0, dw, dh, 0.045, 0.045, 2), 0, 0.055, 0.022, { back: false });
  const fz = Zf - 0.045, drawer = new THREE.Group(); drawer.name = "mv-drawer"; drawer.position.set(0, 0.404, fz); g.add(drawer);
  for (const [p, y, z] of [[g, 0.188, fz], [drawer, 0, 0]] as const) {
    put(p, front, cream, { at: [0, y, z] });
    for (const x of [-0.32, 0.32]) put(p, KNOB, brass, { at: [x, y + dh / 2, z + 0.054], rot: [H, 0, 0] });
  }
  put(drawer, new THREE.PlaneGeometry(dw, dh), cream, { at: [0, dh / 2, 0.002], rot: [0, PI, 0] });
  for (const s of [-1, 1]) put(drawer, new THREE.BoxGeometry(0.03, 0.15, 0.44), cream, { at: [s * (dw / 2 - 0.03), 0.095, -0.215] });
  put(drawer, new THREE.BoxGeometry(dw - 0.06, 0.03, 0.44), cream, { at: [0, 0.03, -0.215] });
  for (let i = 0; i < 5; i++) put(drawer, shell([[0.135, 0.05, 0.12], [0.11, 0.098, 0.165], [0.03, 0.098, 0.165]], 8, 3, 4, 1), i % 2 ? cream : mat(c2), { at: [-0.44 + i * 0.22, 0.02, -0.18] });
  mergeStatic(drawer);

  // doors: thick slab with one round shoulder, raised arched panel, round knob; pivot on the outer edge
  const dW = 0.606, dH = 1.592, doors: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const d = new THREE.Group(); d.name = s < 0 ? "mv-door-left" : "mv-door-right"; d.position.set(s * (bx + dW / 2), 0.15, Zf + 0.004); g.add(d); doors.push(d);
    const cx = -s * dW / 2, m = mat(door), r: [number, number, number, number] = s < 0 ? [0.06, 0.07, 0.2, 0.06] : [0.06, 0.2, 0.07, 0.06];
    put(d, carve(rr4(cx, 0, dW, dH, r, s < 0 ? [2, 3, 5, 2] : [2, 5, 3, 2]), 0, 0.046, 0.02), m);
    put(d, carve(arch(cx, 0.1, dW - 0.2, dH - 0.2, 0.06, 0.1, 42, 2, 5), 0.03, 0.074, 0.026, { back: false }), m);
    put(d, KNOB, brass, { at: [cx - s * (dW / 2 - 0.05), dH * 0.47, 0.046], rot: [H, 0, 0], scale: 1.12 });
    // inside: a tall mirror on one door, a brass rail with a scarf and a belt on the other
    const back = new THREE.Group(); back.position.set(cx, 0, -0.002); back.rotation.y = PI; d.add(back);
    if (s < 0) {
      put(back, carve(arch(0, 0.2, 0.36, 1.12, 0.05, 0.09, 60, 2, 5), 0, 0.03, 0.014, { back: false }), oak);
      put(back, carve(arch(0, 0.235, 0.29, 1.05, 0.03, 0.07, 60, 2, 5), 0.02, 0.034, 0.004, { back: false }), mat("sky", "gloss"));
    } else {
      put(back, cyl(0.014, 0.014, 0.4, 6), brass, { at: [0, 1.22, 0.05], rot: [0, 0, H] });
      for (const x of [-0.17, 0.17]) put(back, sph(0.024, 8, 6), brass, { at: [x, 1.22, 0.022] });
      put(back, cushion(0.15, 0.07, 0.66, 0.02, 4, 5), mat(c3, "fabric"), { at: [-0.06, 0.9, 0.05], rot: [H, 0, 0.04] });
      put(back, cushion(0.12, 0.07, 0.5, 0.02, 4, 5), mat(c1, "fabric"), { at: [0.09, 0.98, 0.05], rot: [H, 0, -0.04] });
    }
    mergeStatic(d);
  }
  mergeStatic(g);
  const ease = (v: number) => { const x = v < 0 ? 0 : v > 1 ? 1 : v; return x * x * (3 - 2 * x); };
  return piece(`wardrobe-${side}`, g, {
    label: "衣帽間櫃門", footprint: [2.75, 0.69], height: 1.95,
    anchors: [
      { name: "use", at: [0, 0, 0.9], facing: PI, pose: "stand", approach: [0, 1.3] },
      { name: "use-left", at: [-0.42, 0, 0.94], facing: PI, pose: "stand", approach: [-0.42, 1.3] },
      { name: "use-right", at: [0.42, 0, 0.94], facing: PI, pose: "stand", approach: [0.42, 1.3] },
    ],
  }, (k) => {
    const a = ease(k * 1.15) * 1.8;
    doors[0]!.rotation.y = -a; doors[1]!.rotation.y = a;
    drawer.position.z = fz + ease((k - 0.25) / 0.75) * 0.22;
  });
}

/* ---------- 2. the dirty-laundry basket ---------- */
const LUMP = shell([[0.06, 0.055, 0.05, 0.012, 0.22], [0.038, 0.105, 0.1, 0, -0.12], [-0.006, 0.135, 0.125, 0, 0.12], [-0.042, 0.1, 0.095, 0, -0.08]], 9, 2.2, 3, 1);
const SLEEVE = limb([[0.12, 0.5, 0.05], [0.24, 0.578, 0.052], [0.335, 0.568, 0.05], [0.372, 0.47, 0.05], [0.372, 0.38, 0.056], [0.37, 0.366, 0.04]], 6, 1.25, 2);
/** A cotton-rope basket with a linen lining. extras.fill(n): how many of the 24 dirty cloths lie in it — past 16 the heap rises over the rim and the last pieces spill onto the floor beside it, so a count like 22 reads as overflowing, not capped. animate(k): a soft squash while k changes. */
export function buildLaundryBasket(): Piece {
  const g = new THREE.Group(), body = new THREE.Group(); body.name = "mv-basket"; g.add(body);
  const ring = squircle(0.6, 0.6, 2, 28), cream = mat("cream"), oak = mat("oak"), linen = mat("linen");
  // fat rope coils, slightly bulging; the lowest ones in a darker rope
  const coils = 5, ch = 0.082, bulge = (y: number) => -0.055 + 0.055 * Math.sin(((y + 0.03) / 0.52) * PI * 0.72);
  const rope = (from: number, to: number) => {
    const p: [number, number][] = [];
    for (let i = from; i < to; i++) { const y = i * ch, b = bulge(y + ch / 2); p.push([b - 0.016, y + (i ? 0.002 : 0)], [b + 0.01, y + ch * 0.28], [b + 0.01, y + ch * 0.74]); }
    p.push([bulge(to * ch) - 0.016, to * ch + 0.002]);
    return loft(ring, p, { capA: from === 0 });
  };
  put(body, rope(0, 2), oak); put(body, rope(2, coils), cream);
  // lining folded over the rim, open down to a soft floor
  put(body, loft(ring, [[0.028, 0.385], [0.034, 0.4], [0.032, 0.49], [0.018, 0.522], [-0.014, 0.53], [-0.04, 0.505], [-0.05, 0.4], [-0.065, 0.27]], { capB: true, wave: [7, 0.012, 0.385, 0.5] }), linen);
  for (const s of [-1, 1]) put(body, limb([[-0.1, 0.395, 0.034], [-0.1, 0.42, 0.028], [-0.092, 0.515, 0.026], [-0.045, 0.578, 0.026], [0.045, 0.578, 0.026], [0.092, 0.515, 0.026], [0.1, 0.42, 0.028], [0.1, 0.395, 0.034]], 6, 1), oak, { at: [s * 0.332, 0, 0], rot: [0, H, 0] });
  mergeStatic(body);
  // the heap: 24 crumpled cloths in one draw call, narrowing upwards, plus two sleeves over the edge;
  // pieces 17-22 pile higher over the rim, 23-24 spill onto the floor beside the basket
  const cols: ColorName[] = ["denim", "rose", "butter", "sage", "cream", "sky", "blush", "lilac"], white = mat("porcelain", "fabric");
  const cloths = new THREE.InstancedMesh(LUMP, white, 24), sleeves = new THREE.InstancedMesh(SLEEVE, white, 2);
  const heap = new THREE.Group(); heap.name = "mv-cloths"; heap.add(cloths, sleeves); body.add(heap);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  const layers: [number, number, number, number][] = [[1, 0.04, 0.375, 1.15], [4, 0.15, 0.345, 1.05], [5, 0.135, 0.43, 1.05], [3, 0.115, 0.515, 1.12], [2, 0.075, 0.59, 1.12], [1, 0, 0.665, 1.1], [3, 0.09, 0.72, 1.08], [3, 0.05, 0.79, 1.02]];
  let i = 0;
  layers.forEach(([n, r, y, sc], l) => { for (let j = 0; j < n; j++, i++) {
    const a = l ? (j / n) * TAU + l * 0.9 - 0.4 : -H;
    q.setFromEuler(e.set(Math.sin(i * 2.3) * 0.28, i * 1.7, Math.cos(i * 1.9) * 0.28));
    cloths.setMatrixAt(i, M.compose(new THREE.Vector3(Math.cos(a) * r, y + (j % 2) * 0.018, Math.sin(a) * r), q, new THREE.Vector3(sc, sc * 1.15, sc)));
    cloths.setColorAt(i, col.set(C[cols[(i * 3) % 8]!]));
  } });
  for (const [x, z, ry] of [[0.48, 0.18, 0.7], [0.42, -0.22, 2.4]] as const) {
    q.setFromEuler(e.set(0.12, ry, -0.08));
    cloths.setMatrixAt(i, M.compose(new THREE.Vector3(x, 0.055, z), q, new THREE.Vector3(1.05, 0.8, 1.05)));
    cloths.setColorAt(i, col.set(C[cols[(i * 3) % 8]!]));
    i++;
  }
  [0.9, -2.5].forEach((a, k) => { sleeves.setMatrixAt(k, M.makeRotationY(-a + PI / 2 - H)); sleeves.setColorAt(k, col.set(C[k ? "sky" : "rose"])); });
  for (const m of [cloths, sleeves]) { m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); m.count = 0; m.visible = false; }
  const p = piece("laundry-basket", g, {
    label: "髒衣籃", footprint: [0.72, 0.68], height: 0.95,
    anchors: [{ name: "use", at: [0, 0, 0.62], facing: PI, pose: "stand", approach: [0, 0.95] }],
  }, (k) => { const s = Math.sin(k * PI * 3) * (1 - k) * 0.12; body.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5); });
  p.userData.extras = { fill: (n: number) => {
    const c = Math.max(0, Math.min(24, Math.round(n)));
    cloths.count = c; cloths.visible = c > 0; sleeves.count = c >= 12 ? 2 : c >= 8 ? 1 : 0; sleeves.visible = sleeves.count > 0;
  } };
  return p;
}

/* ---------- 3. the full-length mirror ---------- */
/** Arched dressing mirror leaning back on a small stand. The glass is its own mesh "mv-mirror-glass" (flat, facing its local +z), so a real reflection can replace its material. */
export function buildStandingMirror(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), brass = mat("brass", "metal"), lean = -0.1;
  const w = 0.75, h = 1.7, rim = 0.075, y0 = 0.05;
  const f = new THREE.Group(); f.position.set(0, y0, 0.06); f.rotation.x = lean; g.add(f);
  put(f, carve(arch(0, 0, w, h, 0.1, 0.16, 38, 4, 10), -0.05, 0.035, 0.034, { bh: 0.022, holes: [arch(0, rim, w - rim * 2, h - rim * 2, 0.05, 0.1, 38, 3, 10)] }), oak);
  // stand: two round feet in front, a splayed leg behind
  put(g, slab(roundRect(0.6, 0.3, 0.12, 4), 0.075, 0.03, 0.012), mat("cream"), { at: [0, 0, 0.03] });
  put(g, limb([[0, 0, 0.032], [0.02, 0.5, 0.03], [0.06, 1.0, 0.024]], 8), oak, { at: [0, 0.03, -0.27], rot: [0, -H, 0] });
  put(g, sph(0.04, 10, 7), brass, { at: [0, 1.03, -0.205] });
  mergeStatic(g);
  const inner = arch(0, rim, w - rim * 2, h - rim * 2, 0.05, 0.1, 38, 3, 10), gw = w - rim * 2 - 0.004, gh = h - rim * 2;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const [x, y] of inner.p) { pos.push(x, y - h / 2, 0); nor.push(0, 0, 1); uv.push(x / gw + 0.5, (y - rim) / gh); }
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(inner.p.map(([x, y]) => new THREE.Vector2(x, y)), []) as [number, number, number][]) idx.push(a, b, c);
  const geo = build(pos, idx, nor); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const glass = new THREE.Mesh(geo, mat("glass", "gloss")); glass.name = "mv-mirror-glass"; glass.receiveShadow = true;
  glass.position.set(0, y0 + (h / 2) * Math.cos(lean), 0.06 + (h / 2) * Math.sin(lean)); glass.rotation.x = lean;
  glass.userData.mirror = { size: [gw, gh] }; g.add(glass);
  // two soft light streaks; hide this child when a real reflection is used
  const shine = new THREE.Group(); shine.name = "mv-mirror-shine"; glass.add(shine);
  const streak = (x: number, t: number, l: number) => put(shine, carve(rr(0, -l / 2, t, l, t / 2.05, t / 2.05, 3), 0, 0.002, 0, { back: false, seg: 1 }), mat("porcelain", "gloss"), { at: [x, 0.3 + x * 0.3, 0.003], rot: [0, 0, -0.62], shadow: false });
  streak(-0.075, 0.08, 0.6); streak(0.1, 0.036, 0.52); mergeStatic(shine);
  return piece("standing-mirror", g, {
    label: "全身鏡", footprint: [0.75, 0.62], height: 1.75,
    anchors: [{ name: "use", at: [0, 0, 0.8], facing: PI, pose: "stand", approach: [0, 1.1] }],
  });
}

/* ---------- 4. the dressing bench ---------- */
/** Upholstered bench: a padded base, a separate inflated cushion with piping, short tapered legs. */
export function buildDressingBench(tone: "blush" | "sage" = "blush"): Piece {
  const g = new THREE.Group(), soft = mat(tone), trim = mat("cream"), oak = mat("oak", "satin");
  const o = roundRect(1.1, 0.5, 0.16, 4), tube = (y: number, r: number, off: number) => put(g, loft(o, [[off, y - r], [off + r, y - r * 0.4], [off + r, y + r * 0.4], [off, y + r]]), trim);
  put(g, loft(o, [[-0.03, 0.13], [-0.008, 0.142], [0, 0.18], [-0.004, 0.215], [-0.02, 0.225]], { capA: true }), oak);
  put(g, loft(o, [[-0.03, 0.225], [-0.002, 0.25], [0.012, 0.285], [0.006, 0.325], [-0.012, 0.345], [-0.045, 0.372, 0.99], [-0.09, 0.39, 0.98], [-0.14, 0.4, 0.96]], { capB: true }), soft);
  tube(0.232, 0.016, -0.012); tube(0.338, 0.017, -0.006);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, cyl(0.042, 0.026, 0.16, 10), oak, { at: [sx * 0.43, 0.084, sz * 0.15], rot: [sz * 0.12, 0, -sx * 0.12] });
  mergeStatic(g);
  return piece("dressing-bench", g, {
    label: "更衣凳", footprint: [1.12, 0.52], height: 0.4,
    anchors: [-1, 1].map((s) => ({ name: s < 0 ? "seat-left" : "seat-right", at: [s * 0.28, 0.4, 0.02] as V3, facing: 0, pose: "sit" as const, approach: [s * 0.28, 0.62] as [number, number] })),
  });
}
