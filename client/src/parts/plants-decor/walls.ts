/* Wall decor: pictures with own art, gallery groups, two clocks, shelves, macrame, mirrors, peg rail, wall lamp, bunting.
   Every piece: mount "wall", back at z = 0, origin at the middle of its LOWEST edge (hanging things included), footprint [0, 0].
   All shapes and all pictures are made here from the kit palette; no CC0 models, nothing copied from an artist.
   - buildArt(design, size?, frame?): ART_DESIGNS lists the names. size "portrait" 0.5 x 0.65, "landscape" 0.8 x 0.55, "wide" 1.2 x 0.6,
     "square" 0.5 x 0.5 or [w, h]; frame "oak" | "white" | "walnut". Without them each design uses what suits it.
   - buildGalleryWall(1 | 2 | 3): finished groups, about 1.75 x 1.05: 1 oak pinwheel, 2 white salon group, 3 walnut grid.
   - buildWallClock, buildCatClock: hands in "mv-hour" and "mv-minute"; p.userData.parts.time(hours, minutes) sets them
     (24 h fine, fractions fine). animate(k, t): the round clock's accent hand "mv-second" ticks; the cat's tail "mv-tail" swings.
   - buildWallMirror(shape): glass = child mesh "mv-mirror" with its own material; its child "mv-streaks" holds the light streaks.
   - buildWallSconce: animate(k) lights the shade; p.userData.lampMaterial, p.userData.lampAt = [x, y, z] for one warm point light.
   - buildBunting(width): animate(k, t) lets the flags flutter, k = wind; 0 is still. */
import * as THREE from "three";
import { C, cyl, lathe, mat, mergeStatic, piece, put, torus, type ColorName, type Piece } from "../shared/kit";
import { clamp01, lerp, rprofile, smooth, tube, type P2, type P3 } from "./soft";

const PI = Math.PI, TAU = PI * 2;

/* ================= shape helpers of this file ================= */
const geoOf = (pos: number[], deg = 40) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  return smooth(g, deg);
};
/** Skin over closed rings with equal point counts, rings counter-clockwise seen from where they lead to. */
function skin(rings: P3[][], cap: [boolean, boolean] = [false, false], deg = 40): THREE.BufferGeometry {
  const pos: number[] = [], n = rings[0]!.length, mid = (r: P3[]) => [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k]!, 0) / n) as P3;
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < n; j++) { const a = rings[i - 1]![j]!, b = rings[i - 1]![(j + 1) % n]!, c = rings[i]![j]!, d = rings[i]![(j + 1) % n]!; pos.push(...a, ...b, ...c, ...b, ...d, ...c); }
  if (cap[0]) { const r = rings[0]!, m = mid(r); for (let j = 0; j < n; j++) pos.push(...m, ...r[(j + 1) % n]!, ...r[j]!); }
  if (cap[1]) { const r = rings[rings.length - 1]!, m = mid(r); for (let j = 0; j < n; j++) pos.push(...m, ...r[j]!, ...r[(j + 1) % n]!); }
  return geoOf(pos, deg);
}
/** Frame of any outline: at(inset) gives the outline shrunk by that much; prof = [inset, z] from the outer back over the front to the inside. */
const frameGeo = (at: (inset: number) => P2[], prof: P2[], deg = 40) => skin(prof.map(([i, z]) => at(i).map(([x, y]) => [x, y, z] as P3)), [false, false], deg);
const rectAt = (w: number, h: number, r: number, k = 2) => (i: number) => rprofile(w - 2 * i, h - 2 * i, Math.max(0.0015, r - i), k);
/** Swollen flat shape: outline scaled in rings around c, `d` thick in the middle. For cat heads, paws, tails. */
function puff(o: P2[], d: number, c: P2 = [0, 0], steps: P2[] = [[1, 0], [1, 0.3], [0.93, 0.62], [0.72, 0.88], [0.4, 0.98]], deg = 60): THREE.BufferGeometry {
  if (o.reduce((s, [x, y], i) => { const [a, b] = o[(i + 1) % o.length]!; return s + x * b - a * y; }, 0) < 0) o = [...o].reverse();
  return skin(steps.map(([s, z]) => o.map(([x, y]) => [c[0] + (x - c[0]) * s, c[1] + (y - c[1]) * s, z * d] as P3)), [false, true], deg);
}
/** Outline from a tiny path text, y up: M x y, L x y, Q cx cy x y, C c1 c2 x y. mirror adds the same path at -x, going back. */
function path(d: string, seg = 4, mirror = false): P2[] {
  const out: P2[] = [], tk = d.match(/[MLQC]|-?[\d.]+/g)!; let i = 0, cmd = "M";
  const num = () => +tk[i++]!, pt = () => { const x = num(); return new THREE.Vector2(x, num()); };
  while (i < tk.length) {
    if (/[MLQC]/.test(tk[i]!)) cmd = tk[i++]!;
    const p = out.length ? new THREE.Vector2(...out[out.length - 1]!) : new THREE.Vector2();
    if (cmd === "M" || cmd === "L") { out.push(pt().toArray() as P2); continue; }
    const cv = cmd === "Q" ? new THREE.QuadraticBezierCurve(p, pt(), pt()) : new THREE.CubicBezierCurve(p, pt(), pt(), pt());
    for (let j = 1; j <= seg; j++) out.push(cv.getPoint(j / seg).toArray() as P2);
  }
  if (mirror) for (const [x, y] of [...out].reverse()) if (Math.abs(x) > 1e-4) out.push([-x, y]);
  return out;
}
const move = (o: P2[], x: number, y: number, s = 1, rot = 0, sx = 1): P2[] => { const c = Math.cos(rot), n = Math.sin(rot); return o.map(([a, b]) => { const p = a * s * sx, q = b * s; return [x + p * c - q * n, y + p * n + q * c]; }); };
const arc = (x: number, y: number, r: number, a0 = 0, a1 = TAU, n = 20, ry = r): P2[] => Array.from({ length: Math.abs(a1 - a0) > TAU - 1e-6 ? n : n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [x + Math.cos(a) * r, y + Math.sin(a) * ry]; });
/** Smooth curve through points. */
const curve = (pts: P2[], n = 12): P2[] => new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getPoints(n).map((p) => p.toArray() as P2);
/** Band along a curve; width(u) = [left, right] half widths. From u0 to u1 of its length. */
function ribbon(line: P2[], width: (u: number) => number | P2, u0 = 0, u1 = 1, n = 10): P2[] {
  const c = new THREE.SplineCurve(line.map((p) => new THREE.Vector2(...p))), L: P2[] = [], R: P2[] = [];
  for (let i = 0; i <= n; i++) { const u = lerp(u0, u1, i / n), p = c.getPoint(u), t = c.getTangent(u), w = width(u), [a, b] = Array.isArray(w) ? w : [w, w]; L.push([p.x - t.y * a, p.y + t.x * a]); R.push([p.x + t.y * b, p.y - t.x * b]); }
  return [...R, ...L.reverse()];
}
/** Pointed leaf outline from the origin towards +Y, length 1. half: only one side. */
const leafO = (w: number, side = 0, n = 5): P2[] => { const s = (k: number) => Array.from({ length: n + 1 }, (_, i) => [k * w * Math.pow(Math.sin(PI * Math.pow(i / n, 0.8)), 0.85), i / n] as P2); return side ? s(side) : [...s(1), ...s(-1).slice(1, -1).reverse()]; };
const flat = (o: P2[], hole?: P2[]) => { const s = new THREE.Shape(o.map((p) => new THREE.Vector2(...p))); if (hole) s.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(...p)))); return new THREE.ShapeGeometry(s, 1); };

/* ================= pictures ================= */
export const ART_DESIGNS = ["sunrise", "hills", "moon-sea", "leaves", "cat", "mountains", "arches", "two", "koi", "citrus"] as const;
export type ArtDesign = (typeof ART_DESIGNS)[number];
export type ArtSize = "portrait" | "landscape" | "wide" | "square" | [number, number];
export type FrameKind = "oak" | "white" | "walnut";
const SIZES: Record<Exclude<ArtSize, P2>, P2> = { portrait: [0.5, 0.65], landscape: [0.8, 0.55], wide: [1.2, 0.6], square: [0.5, 0.5] };
const FRAME: Record<FrameKind, () => THREE.Material> = { oak: () => mat("oak", "satin"), white: () => mat("porcelain", "satin"), walnut: () => mat("walnut", "satin") };

/** Ink numbers: 0 paper (cream), 1 to 3 the picture's own colours, 4 the wood of the frame. */
type Ink = 0 | 1 | 2 | 3 | 4;
type Inks = [ColorName, ColorName, ColorName];
/** Cuts flat paper shapes to the picture's window and lays them in thin layers. */
class Pen {
  z = 0.005; x1: number; y1: number; /** half of the short side */ u: number;
  constructor(private g: THREE.Object3D, readonly w: number, readonly h: number, private inks: THREE.Material[]) { this.x1 = w / 2; this.y1 = h / 2; this.u = Math.min(w, h) / 2; }
  up() { this.z += 0.0019; return this; }
  fill(o: P2[], ink: Ink) {
    let p = o;
    for (const [ax, s, lim] of [[0, 1, this.x1], [0, -1, this.x1], [1, 1, this.y1], [1, -1, this.y1]] as const) { // cut at each side
      const q: P2[] = [], inn = (v: P2) => v[ax] * s <= lim + 1e-9;
      p.forEach((b, i) => {
        const a = p[(i + p.length - 1) % p.length]!;
        if (inn(a) !== inn(b)) { const k = (s * lim - a[ax]) / (b[ax] - a[ax]); q.push([lerp(a[0], b[0], k), lerp(a[1], b[1], k)]); }
        if (inn(b)) q.push(b);
      });
      p = q; if (p.length < 3) return this;
    }
    put(this.g, flat(p), this.inks[ink]!, { at: [0, 0, this.z], shadow: false });
    return this;
  }
  field(ink: Ink) { this.fill([[-this.x1, -this.y1], [this.x1, -this.y1], [this.x1, this.y1], [-this.x1, this.y1]], ink); return this.up(); }
  /** everything below the line y = f(x), x from -1 to 1 */
  land(f: (x: number) => number, ink: Ink, n = 14) { return this.fill([[-this.x1, -this.y1], [this.x1, -this.y1], ...Array.from({ length: n + 1 }, (_, i) => { const x = 1 - (2 * i) / n; return [x * this.x1, f(x)] as P2; })], ink); }
  dot(x: number, y: number, r: number, ink: Ink, n = 20) { return this.fill(arc(x, y, r, 0, TAU, n), ink); }
  /** bar with round ends */
  bar(x: number, y: number, w: number, h: number, ink: Ink) { return this.fill([...arc(x + w / 2 - h / 2, y, h / 2, -PI / 2, PI / 2, 3), ...arc(x - w / 2 + h / 2, y, h / 2, PI / 2, PI * 1.5, 3)], ink); }
}

/** 小團 (bun) and 小鼠 (round ears) from behind, sitting side by side; y = ground, s = size, about 1 wide. */
function duo(p: Pen, x: number, y: number, s: number, hair: [Ink, Ink], a: Ink, b: Ink) {
  const body = path("M 0 -.02 L .2 -.02 Q .25 0 .235 .1 Q .22 .3 .13 .36 L 0 .38", 3, true);
  p.fill(move(body, x - 0.215 * s, y, s), a).fill(move(body, x + 0.215 * s, y, s * 0.96), b);
  for (const e of [-1, 1]) p.dot(x + (0.2 + e * 0.135) * s, y + 0.76 * s, 0.082 * s, b, 12);
  p.dot(x - 0.18 * s, y + 0.83 * s, 0.085 * s, hair[0], 12); p.up();
  p.fill(arc(x - 0.19 * s, y + 0.55 * s, 0.195 * s, 0, TAU, 16, 0.2 * s), hair[0]);
  p.up().fill(move(path("M 0 .235 Q .17 .235 .205 .06 Q .225 -.1 .2 -.175 Q .1 -.21 0 -.21", 4, true), x + 0.2 * s, y + 0.54 * s, s, -0.02), hair[1]);
}
/** Long-haired cat from behind, sitting on y, 1.1 high at s = 1, head turned up a little. Plume tail to the right. */
function catBack(p: Pen, x: number, y: number, s: number, fur: Ink, mark: Ink) {
  p.fill(move(ribbon([[0.1, 0.07], [0.42, 0.06], [0.63, 0.2], [0.6, 0.44], [0.72, 0.58]], (u) => 0.035 + 0.1 * Math.pow(Math.sin(PI * Math.min(1, u * 0.93 + 0.05)), 0.8), 0, 1, 12), x, y, s), fur); p.up();
  p.fill(move(ribbon([[0.1, 0.07], [0.42, 0.06], [0.63, 0.2], [0.6, 0.44], [0.72, 0.58]], (u) => 0.035 + 0.1 * Math.pow(Math.sin(PI * Math.min(1, u * 0.93 + 0.05)), 0.8), 0.7, 1, 6), x, y, s), mark);
  p.fill(move(path("M 0 .6 L .2 .6 Q .31 .46 .36 .28 Q .42 .02 .3 0 L 0 0", 4, true), x, y, s), fur); p.up();
  const head = path("M 0 .3 Q .06 .305 .1 .285 L .2 .43 Q .235 .44 .235 .4 L .25 .17 L .31 .08 L .265 .06 L .3 -.03 L .235 -.025 Q .13 -.13 0 -.13", 3, true);
  p.fill(move(head, x - 0.01 * s, y + 0.68 * s, s, 0.1), fur); p.up();
  for (const [dy, w] of [[0.44, 0.13], [0.33, 0.17], [0.22, 0.14]] as const) p.fill(move(ribbon([[-w, -0.03], [0, 0.02], [w, -0.03]], (u) => 0.021 * Math.sin(PI * u) + 0.002, 0, 1, 6), x, y + dy * s, s), mark);
  for (const e of [-1, 0, 1]) p.fill(move(ribbon([[e * 0.07, 0.86], [e * 0.055, 0.76]], (u) => 0.016 * Math.sin(PI * u) + 0.002, 0, 1, 4), x - 0.03 * s, y - 0.005 * s, s), mark);
}

const DESIGN: Record<ArtDesign, { size: ArtSize; frame: FrameKind; inks: Inks; draw: (p: Pen) => void }> = {
  /** paper-cut sunburst over soft waves */
  sunrise: { size: "portrait", frame: "oak", inks: ["butter", "apricot", "terracotta"], draw: (p) => {
    const cy = -p.y1 * 0.12, R = p.w + p.h, r = p.u * 0.52; p.field(1);
    for (let i = 0; i < 9; i++) { const a = (i / 8) * PI, d = 0.1; p.fill([[0, cy], [Math.cos(a - d) * R, cy + Math.sin(a - d) * R], [Math.cos(a + d) * R, cy + Math.sin(a + d) * R]], 0); }
    p.up().dot(0, cy, r * 1.2, 0, 24); p.up().dot(0, cy, r, 3, 24); p.up();
    p.land((x) => cy - p.u * 0.04 + p.u * 0.055 * Math.sin(x * 4.4 + 0.5), 2).up().land((x) => cy - p.u * 0.3 + p.u * 0.06 * Math.sin(x * 4 + 2.6), 0).up().land((x) => cy - p.u * 0.42 + p.u * 0.06 * Math.sin(x * 4 + 2.3), 3).up().land((x) => cy - p.u * 0.82 + p.u * 0.07 * Math.sin(x * 3.6 + 4.6), 2);
  } },
  /** rolling country, a path to a small house */
  hills: { size: "landscape", frame: "oak", inks: ["butter", "sage", "pine"], draw: (p) => {
    const { u, x1 } = p; p.field(1).dot(-x1 * 0.2, u * 0.5, u * 0.27, 0, 22); p.up();
    p.land((x) => u * (0.12 + 0.26 * Math.sin(x * 2.3 + 2.2) + 0.06 * Math.sin(x * 6)), 0).up();
    const mid = (x: number) => u * (-0.12 + 0.26 * Math.sin(x * 2.5 + 0.35)); p.land(mid, 2).up();
    const hx = x1 * 0.36, hy = mid(0.36) - u * 0.05, s = u * 0.24;
    p.fill(ribbon([[hx + s * 0.1, hy + s * 0.05], [hx - s * 0.6, hy - s * 0.9], [hx + s * 0.7, hy - s * 1.9], [hx - s * 1.2, -u * 1.1]], (t) => s * (0.07 + 0.34 * t * t), 0, 1, 12), 0);
    for (const [x, k] of [[-0.62, 1], [-0.44, 0.75], [0.62, 0.8], [0.76, 1.05]] as const) { const y = mid(x) - u * 0.04; p.fill([[x * x1 - 0.012 * k * u * 2, y], [x * x1 + 0.012 * k * u * 2, y], [x * x1, y + u * 0.3 * k]], 4); }
    p.up(); for (const [x, k] of [[-0.62, 1], [-0.44, 0.75], [0.62, 0.8], [0.76, 1.05]] as const) { const y = mid(x) - u * 0.04; p.fill(arc(x * x1, y + u * 0.3 * k, u * 0.1 * k, 0, TAU, 14, u * 0.19 * k), 3); }
    p.fill([[hx - s, hy], [hx + s, hy], [hx + s, hy + s * 1.05], [hx - s, hy + s * 1.05]], 0); p.up().fill([[hx - s * 1.25, hy + s * 0.98], [hx + s * 1.25, hy + s * 0.98], [hx + s * 0.55, hy + s * 1.75], [hx - s * 0.55, hy + s * 1.75]], 4).fill([[hx - s * 0.18, hy], [hx + s * 0.28, hy], ...arc(hx + s * 0.05, hy + s * 0.45, s * 0.23, 0, PI, 6)], 4);
    p.up().land((x) => u * (-0.62 + 0.2 * Math.sin(x * 2.4 + 3.6)), 3);
  } },
  /** big moon, a small sailing boat, quiet water */
  "moon-sea": { size: "portrait", frame: "white", inks: ["denim", "sky", "butter"], draw: (p) => {
    const { u, x1, y1 } = p, hz = -y1 * 0.18; p.field(1).dot(x1 * 0.2, hz + u * 0.52, u * 0.56, 3, 26);
    for (const [x, y, r] of [[-0.72, 0.8, 0.035], [-0.42, 0.58, 0.022], [0.78, 0.86, 0.028], [-0.8, 0.36, 0.022], [0.1, 0.9, 0.02]] as const) p.fill(arc(x * x1, y * y1, r * u * 1.6, 0, TAU, 4), 0);
    p.up().land(() => hz, 2, 1); p.up();
    for (const [dx, y, w, i] of [[0, 0.1, 0.78, 0], [0.05, 0.22, 0.56, 0], [-0.06, 0.34, 0.66, 0], [0.04, 0.47, 0.36, 0], [-0.62, 0.3, 0.34, 1], [0.74, 0.5, 0.4, 1], [-0.45, 0.62, 0.5, 1], [0.3, 0.72, 0.52, 1], [-0.7, 0.86, 0.3, 1]] as const) if (hz - y * u > -y1 + 0.02) p.bar(x1 * 0.2 + dx * u, hz - y * u, w * u, 0.055 * u, i);
    const bx = -x1 * 0.42, by = hz - u * 0.1, s = u * 0.36; p.up().fill(path("M -.62 .16 L .66 .16 Q .5 -.12 .3 -.14 L -.34 -.14 Q -.56 -.1 -.62 .16", 3).map(([x, y]) => [bx + x * s, by + y * s] as P2), 1);
    p.fill([[bx - s * 0.04, by + s * 0.24], [bx - s * 0.04, by + s * 1.5], [bx - s * 0.52, by + s * 0.24]], 0).fill(move(path("M 0 1.66 Q .5 1.05 .54 .24 L 0 .24", 4), bx + s * 0.04, by, s), 0);
  } },
  /** one tall sprig with two-tone leaves on a soft round of colour */
  leaves: { size: "portrait", frame: "oak", inks: ["blush", "sage", "pine"], draw: (p) => {
    const { u, x1, y1 } = p; p.up().fill(curve([[-0.62, 0.1], [-0.42, 0.72], [0.18, 0.84], [0.66, 0.42], [0.62, -0.3], [0.1, -0.68], [-0.46, -0.5], [-0.62, 0.1]], 26).slice(0, -1).map(([x, y]) => [x * Math.min(x1, u * 1.3) * 1.12, y * u * 1.05 + y1 * 0.05]), 1); p.up();
    const st: P2[] = [[-0.16 * x1, -y1 * 0.93], [0.02 * x1, -y1 * 0.45], [0.04 * x1, y1 * 0.05], [-0.1 * x1, y1 * 0.5]], c = new THREE.SplineCurve(st.map((q) => new THREE.Vector2(...q)));
    p.fill(ribbon(st, (t) => u * lerp(0.022, 0.01, t), 0, 1, 10), 3); p.up();
    [[0.2, 1, 0.74], [0.33, -1, 0.82], [0.47, 1, 0.8], [0.6, -1, 0.74], [0.73, 1, 0.64], [0.85, -1, 0.54], [1, 0, 0.56]].forEach(([t, sd, l], i) => {
      const q = c.getPoint(t!), T = c.getTangent(t!), a = Math.atan2(T.y, T.x) - PI / 2 - sd! * 0.98 + (sd! ? 0 : 0.05), L = l! * u;
      for (const h of [-1, 1]) p.fill(move(leafO(0.21, h), q.x, q.y, L, a), h * (sd || 1) > 0 ? 3 : 2);
      if (i % 2) p.up();
    });
  } },
  /** libie from behind, looking at the moon */
  cat: { size: "portrait", frame: "walnut", inks: ["denim", "butter", "apricot"], draw: (p) => {
    const { u, x1, y1 } = p, y0 = -y1 * 0.72; p.field(1).dot(x1 * 0.16, y1 * 0.3, u * 0.7, 2, 28);
    for (const [x, y, r] of [[-0.78, 0.82, 0.04], [-0.72, 0.3, 0.026], [0.86, 0.9, 0.03], [-0.86, -0.12, 0.03], [0.9, -0.2, 0.026]] as const) p.fill(arc(x * x1, y * y1, r * u * 1.5, 0, TAU, 4), 0);
    p.up().land(() => y0 + u * 0.02, 0, 1); p.up(); catBack(p, -x1 * 0.14, y0, u * 1.04, 3, 0);
  } },
  /** folded paper peaks above a lake */
  mountains: { size: "landscape", frame: "white", inks: ["blush", "sky", "denim"], draw: (p) => {
    const { u, x1 } = p, b = -u * 0.38; p.field(1).dot(-x1 * 0.12, u * 0.42, u * 0.3, 0, 22); p.up();
    for (const [x, h, w] of [[-0.02, 0.62, 0.5], [0.86, 0.72, 0.62], [-0.52, 1.05, 0.78], [0.42, 1.2, 0.86]] as const) {
      const X = x * x1, t = b + h * u, wl = w * u * 0.95, wr = w * u * 1.05, k = (f: number, s: number): P2 => [X + s * f * (s < 0 ? wl : wr), t - f * h * u], v = u * h * 0.85;
      p.fill([[X, t], k(1, -1), [X + 0.2 * v, b], [X - 0.05 * v, b + h * u * 0.34], [X + 0.1 * v, b + h * u * 0.6]], 2).fill([[X, t], [X + 0.1 * v, b + h * u * 0.6], [X - 0.05 * v, b + h * u * 0.34], [X + 0.2 * v, b], k(1, 1)], 3); p.up();
      if (h > 1) p.fill([[X, t], k(0.3, -1), [X - 0.16 * u, t - 0.24 * h * u], [X - 0.06 * u, t - 0.38 * h * u], [X + 0.05 * u, t - 0.25 * h * u], [X + 0.17 * u, t - 0.36 * h * u], k(0.29, 1)], 0);
      p.up();
    }
    p.land(() => b, 0, 1).up().land(() => b - u * 0.035, 2, 1).up();
    for (const [x, y, w, i] of [[-0.4, 0.17, 0.5, 0], [0.34, 0.24, 0.66, 0], [-0.72, 0.36, 0.42, 3], [0.05, 0.42, 0.5, 3], [0.76, 0.45, 0.36, 0]] as const) p.bar(x * x1, b - y * u, w * u, 0.05 * u, i);
  } },
  /** nested arches, a sun and a stair */
  arches: { size: "portrait", frame: "oak", inks: ["terracotta", "blush", "sage"], draw: (p) => {
    const { u, x1, y1 } = p, A = (x: number, y: number, r: number, foot: number): P2[] => [[x - r, foot], [x + r, foot], ...arc(x, y, r, 0, PI, 16)];
    p.field(2); const X = x1 * 0.2, Y = -y1 * 0.02;
    for (const [r, i] of [[0.74, 1], [0.6, 0], [0.47, 3], [0.33, 0], [0.2, 1]] as const) { p.fill(A(X, Y, r * u, -y1), i); p.up(); }
    p.dot(-x1 * 0.52, y1 * 0.68, u * 0.22, 0, 20);
    const s = u * 0.27, x0 = -x1, yb = -y1; p.fill([[x0, yb], [x0 + s * 3.3, yb], [x0 + s * 3.3, yb + s], [x0 + s * 2.2, yb + s], [x0 + s * 2.2, yb + s * 2], [x0 + s * 1.1, yb + s * 2], [x0 + s * 1.1, yb + s * 3], [x0, yb + s * 3]], 0);
    p.up().fill([[x0, yb], [x0 + s * 2.95, yb], [x0 + s * 2.95, yb + s * 0.7], [x0 + s * 1.85, yb + s * 0.7], [x0 + s * 1.85, yb + s * 1.7], [x0 + s * 0.75, yb + s * 1.7], [x0 + s * 0.75, yb + s * 2.7], [x0, yb + s * 2.7]], 3);
  } },
  /** 小團 and 小鼠 under a tree, a small cat beside them */
  two: { size: "portrait", frame: "walnut", inks: ["sage", "denim", "rose"], draw: (p) => {
    const { u, x1, y1 } = p, y0 = -y1 * 0.6; p.up();
    const g = (x: number) => y0 + u * (0.09 + 0.07 * Math.cos(x * 1.6 - 0.5)); p.land(g, 1, 10); p.up();
    const T: P2[] = [[x1 * 0.8, g(0.8) - u * 0.06], [x1 * 0.66, y0 + u * 0.62], [x1 * 0.72, y0 + u * 1.12], [x1 * 0.5, y1 * 0.62]];
    p.fill(ribbon(T, (t) => u * (0.045 + 0.075 * Math.pow(1 - t, 3)), 0, 1, 10), 4).fill(ribbon([[x1 * 0.7, y0 + u * 0.92], [x1 * 0.36, y0 + u * 1.28], [x1 * 0.1, y1 * 0.6]], (t) => u * lerp(0.04, 0.022, t), 0, 1, 6), 4);
    p.up(); const cl = curve([[1.2, 0.7], [1.04, 0.34], [0.72, 0.42], [0.42, 0.3], [0.12, 0.41], [-0.2, 0.32], [-0.5, 0.42], [-0.76, 0.4], [-0.86, 0.6], [-0.66, 0.74], [-0.6, 0.9], [-0.34, 0.95], [-0.16, 1.1], [0.5, 1.2], [1.2, 1.2], [1.2, 0.7]], 45).slice(0, -1);
    p.fill(cl.map(([x, y]) => [x * x1, y * y1]), 1); p.up();
    for (const [x, y, a] of [[-0.45, 0.66, 0.5], [0.0, 0.76, -0.4], [0.35, 0.58, 0.8], [0.62, 0.84, -0.7], [0.82, 0.6, 0.3]] as const) p.fill(move(leafO(0.26), x * x1, y * y1, u * 0.17, a), 0);
    duo(p, -x1 * 0.14, y0 + u * 0.03, u * 1.16, [4, 4], 2, 3);
    const cx = x1 * 0.26, cy = -y1 + u * 0.1, s = u * 0.34; p.fill(move(path("M 0 .92 L .1 .9 L .2 1.12 Q .27 1.1 .25 .78 Q .2 .62 .17 .6 Q .34 .34 .3 .06 Q .28 0 0 0", 3, true), cx, cy, s), 0).fill(move(ribbon([[-0.2, 0.06], [-0.5, 0.1], [-0.52, 0.44]], (t) => 0.06 + 0.05 * t, 0, 1, 6), cx, cy, s, 0, -1), 0);
  } },
  /** two carp circling between lily pads */
  koi: { size: "portrait", frame: "oak", inks: ["sky", "terracotta", "sage"], draw: (p) => {
    const { u, x1, y1 } = p; p.field(1);
    for (const [x, y, r, a] of [[0.02, 0.02, 0.13, 0.3], [0.02, 0.02, 0.25, 0.9]] as const) for (const k of [0, 1]) p.fill(ribbon(arc(x * x1, y * y1, r * u, a + k * PI, a + k * PI + 1.9, 8), (t) => 0.014 * u * Math.sin(PI * t) + 0.001, 0, 1, 9), 0);
    for (const [x, y, r, a] of [[-0.78, 0.8, 0.44, -0.9], [0.86, -0.84, 0.5, 2.3], [-0.82, -0.52, 0.2, 0.6]] as const) { const X = x * x1, Y = y * y1, R = r * u; p.fill([[X, Y], ...arc(X, Y, R, a + 0.26, a + TAU - 0.26, 20)], 3); p.up(); for (let i = 0; i < 5; i++) { const b = a + 0.9 + i * 1.12; p.fill(move([[-0.012, 0], [0.012, 0], [0, 0.78]], X, Y, R, b - PI / 2), 0); } }
    p.up();
    const line: P2[] = [[0.3, 0.86], [0.55, 0.52], [0.58, 0.12], [0.4, -0.2]];
    for (const [sgn, big] of [[1, 1], [-1, 0.86]] as const) {
      const L = line.map(([x, y]) => [sgn * x * x1 * big * 1.02, sgn * (y * u * 1.12 * big + 0.06 * u)] as P2), W = (t: number) => u * big * 0.2 * (t < 0.3 ? Math.sqrt(Math.max(0, 1 - ((0.3 - t) / 0.3) ** 2)) : Math.pow(Math.max(0, 1 - (t - 0.3) / 0.76), 0.85)) + 0.001;
      const c = new THREE.SplineCurve(L.map((q) => new THREE.Vector2(...q))), at = (t: number, s: number, l: number, w: number, spin: number, ink: Ink) => { const q = c.getPoint(t), T = c.getTangent(t); p.fill(move(leafO(w), q.x - T.y * s * W(t) * 0.7, q.y + T.x * s * W(t) * 0.7, l * u * big, Math.atan2(T.y, T.x) - PI / 2 + s * spin), ink); };
      at(0.3, 1, 0.34, 0.26, 1.05, 0); at(0.3, -1, 0.34, 0.26, 1.05, 0); at(0.62, 1, 0.2, 0.26, 0.8, 0); at(0.62, -1, 0.2, 0.26, 0.8, 0);
      at(0.96, 1, 0.36, 0.26, 0.36, 0); at(0.96, -1, 0.36, 0.26, 0.36, 0); p.up();
      p.fill(ribbon(L, W, 0, 1, 14), 0); p.up();
      p.fill(ribbon(L, (t) => [W(t) * 0.98, W(t) * (0.3 - 0.5 * Math.sin(t * 9))], 0.05, 0.3, 6), 2).fill(ribbon(L, (t) => { const k = Math.pow(Math.sin(PI * clamp01((t - 0.4) / 0.26)), 0.5); return [W(t) * (1.5 * k - 0.6), W(t) * 0.98 * k]; }, 0.4, 0.66, 7), 2).fill(ribbon(L, (t) => W(t) * 0.98, 0.76, 0.9, 3), 2);
    }
  } },
  /** cut oranges and leaves */
  citrus: { size: "portrait", frame: "white", inks: ["butter", "apricot", "pine"], draw: (p) => {
    const { u, x1, y1 } = p; p.field(1);
    const slice = (x: number, y: number, r: number, a0: number, n = 9, half = false) => {
      const o = (k: number, m: number): P2[] => half ? arc(x, y, r * k, a0, a0 + PI, m / 2) : arc(x, y, r * k, 0, TAU, m); p.fill(o(1, 28), 2); p.up().fill(o(0.88, 26), 0); p.up();
      const m = half ? n >> 1 : n, st = (half ? PI : TAU) / m;
      for (let i = 0; i < m; i++) { const a = a0 + (i + 0.5) * st, d = st / 2 - 0.085, P = (R: number, b: number): P2 => [x + Math.cos(b) * R * r, y + Math.sin(b) * R * r]; p.fill([P(0.13, a), P(0.3, a - d * 0.8), P(0.7, a - d), P(0.79, a - d * 0.72), P(0.815, a), P(0.79, a + d * 0.72), P(0.7, a + d), P(0.3, a + d * 0.8)], 2); }
      p.up();
    };
    const leaf = (x: number, y: number, l: number, a: number) => { p.fill(move(leafO(0.24), x, y, l, a), 3); p.up().fill(move([[-0.011, 0.04], [0.011, 0.04], [0, 0.86]], x, y, l, a), 1); };
    const a: P2 = [-x1 * 0.3, -y1 * 0.36], b: P2 = [x1 * 0.5, y1 * 0.42];
    leaf(b[0] - u * 0.1, b[1] + u * 0.1, u * 1.0, 1.15); leaf(b[0] + u * 0.05, b[1] + u * 0.28, u * 0.75, 0.2); leaf(a[0] + u * 0.3, a[1] - u * 0.2, u * 1.0, -1.95); leaf(a[0] - u * 0.2, a[1] + u * 0.3, u * 0.85, 0.45); p.up();
    slice(a[0], a[1], u * 0.68, 0.2); slice(b[0], b[1], u * 0.5, 0.5, 8); slice(x1 * 0.62, -y1 * 0.8, u * 0.4, 0.25, 8, true);
  } },
};

/** Framed picture around the origin, back at z = 0. `fine` = rounder corners. */
function framed(design: ArtDesign, w: number, h: number, frame: FrameKind, inks: Inks, fine = true): THREE.Group {
  const g = new THREE.Group(), wood = FRAME[frame](), paper = mat("cream", "matte"), s = Math.min(w, h), bar = 0.02 + s * 0.014, rim = s * 0.085, D = 0.034;
  put(g, frameGeo(rectAt(w, h, 0.011, fine ? 2 : 1), [[0, 0], [0, D - 0.005], [0.005, D], [bar - 0.004, D], [bar, D - 0.004], [bar, 0.018]], 35), wood);
  const a = bar - 0.001, b = bar + rim, zM = 0.021; // mat board with a cut window
  put(g, frameGeo((i) => { const x = w / 2 - i, y = h / 2 - i; return [[x, y], [-x, y], [-x, -y], [x, -y]]; }, [[a, zM], [b, zM], [b + 0.004, zM - 0.006]], 20), paper, { shadow: false });
  const W = w - 2 * b - 0.006, H = h - 2 * b - 0.006;
  put(g, new THREE.PlaneGeometry(W + 0.008, H + 0.008), paper, { at: [0, 0, 0.004], shadow: false });
  DESIGN[design].draw(new Pen(g, W + 0.004, H + 0.004, [paper, ...inks.map((c) => mat(c, "matte")), wood]));
  return g;
}
/** One framed picture. */
export function buildArt(design: ArtDesign = "sunrise", size?: ArtSize, frame?: FrameKind): Piece {
  const d = DESIGN[design], q = size ?? d.size, [w, h] = Array.isArray(q) ? q : SIZES[q], g = new THREE.Group(), f = framed(design, w, h, frame ?? d.frame, d.inks);
  f.position.y = h / 2; g.add(f); mergeStatic(g);
  return piece(`art-${design}`, g, { footprint: [0, 0], height: h, mount: "wall", anchors: [] });
}
type Hang = [ArtDesign, number, number, number, number, Inks]; // design, left, bottom, width, height, inks
const GALLERY: Record<1 | 2 | 3, { frame: FrameKind; list: Hang[] }> = {
  1: { frame: "oak", list: [
    ["sunrise", -0.31, 0.06, 0.62, 0.84, ["butter", "sage", "terracotta"]], ["hills", -0.87, 0.55, 0.5, 0.41, ["butter", "sage", "sage"]], ["cat", -0.77, 0, 0.4, 0.49, ["sage", "butter", "terracotta"]],
    ["leaves", 0.37, 0.47, 0.4, 0.49, ["butter", "sage", "sage"]], ["arches", 0.37, 0, 0.5, 0.41, ["terracotta", "butter", "sage"]] ] },
  2: { frame: "white", list: [
    ["mountains", -0.86, 0.45, 0.94, 0.62, ["blush", "sky", "denim"]], ["koi", -0.72, 0, 0.36, 0.39, ["sky", "blush", "denim"]], ["leaves", -0.3, 0, 0.38, 0.39, ["blush", "sky", "denim"]], ["moon-sea", 0.14, 0.1, 0.62, 0.86, ["denim", "sky", "blush"]] ] },
  3: { frame: "walnut", list: [
    ["leaves", -0.87, 0.55, 0.54, 0.5, ["rose", "sage", "denim"]], ["two", -0.27, 0.55, 0.54, 0.5, ["sage", "denim", "rose"]], ["mountains", 0.33, 0.55, 0.54, 0.5, ["rose", "sage", "denim"]],
    ["hills", -0.87, 0, 0.54, 0.5, ["rose", "sage", "denim"]], ["moon-sea", -0.27, 0, 0.54, 0.5, ["denim", "sage", "rose"]], ["koi", 0.33, 0, 0.54, 0.5, ["denim", "rose", "sage"]] ] },
};
/** A finished group of frames in one shared set of colours. */
export function buildGalleryWall(variant: 1 | 2 | 3 = 1): Piece {
  const g = new THREE.Group(), { frame, list } = GALLERY[variant], x0 = Math.min(...list.map((l) => l[1])), x1 = Math.max(...list.map((l) => l[1] + l[3]));
  for (const [d, x, y, w, h, inks] of list) { const f = framed(d, w, h, frame, inks, false); f.position.set(x + w / 2 - (x0 + x1) / 2, y + h / 2, 0); g.add(f); }
  mergeStatic(g);
  return piece(`galleryWall${variant}`, g, { footprint: [0, 0], height: Math.max(...list.map((l) => l[2] + l[4])), mount: "wall", anchors: [] });
}

/* ================= clocks ================= */
type PutAt = { at: P3; rot: P3; shadow: boolean };
const FRONT: P3 = [PI / 2, 0, 0]; // turns a lathe so that it faces the room
/** Clock hand along +Y with a short tail, softly bevelled. */
function hand(len: number, w: number, tail: number, th = 0.005): THREE.BufferGeometry {
  const o = (i: number): P2[] => [...arc(0, -tail, w * 0.5 - i, PI, TAU, 3), ...arc(0, len, w * 0.34 - i, 0, PI, 3)];
  return skin([o(0).map(([x, y]) => [x, y, 0] as P3), o(0).map(([x, y]) => [x, y, th - 0.0015] as P3), o(0.0015).map(([x, y]) => [x, y, th] as P3)], [false, true], 30);
}
/** Adds the two hands to `g` around (0, y) and returns the setter. */
function hands(g: THREE.Group, y: number, z: number, r: number, m: THREE.Material, h0: number, m0: number) {
  const mk = (name: string, geo: THREE.BufferGeometry, dz: number) => { const o = new THREE.Group(); o.name = name; o.position.set(0, y, z + dz); put(o, geo, m); g.add(o); return o; };
  const h = mk("mv-hour", hand(r * 0.52, r * 0.1, r * 0.1), 0), mi = mk("mv-minute", hand(r * 0.78, r * 0.075, r * 0.14), 0.006);
  const time = (hours: number, minutes: number) => { h.rotation.z = -((hours % 12) + minutes / 60) * (TAU / 12); mi.rotation.z = -(minutes / 60) * TAU; };
  time(h0, m0);
  return time;
}
/** Raised hour marks: long at 12, 3, 6, 9. */
function marks(g: THREE.Object3D, y: number, z: number, r: number, m: THREE.Material, short: "dot" | "bar" = "bar") {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, big = i % 3 === 0, l = r * (big ? 0.17 : short === "dot" ? 0.05 : 0.1), w = r * (big ? 0.055 : short === "dot" ? 0.05 : 0.035), c = r * 0.96 - l / 2;
    put(g, big || short === "bar" ? skin([0, 1].map((k) => rprofile(w, l, w / 2.05, 1).map(([p, q]) => [p, q, k * 0.003] as P3)), [false, true], 30) : new THREE.CircleGeometry(w * 0.75, 6).translate(0, 0, 0.002), m, { at: [Math.sin(a) * c, y + Math.cos(a) * c, z], rot: [0, 0, -a], shadow: false });
  }
}
/** Round oak clock, radius 0.22. */
export function buildWallClock(): Piece {
  const R = 0.22, g = new THREE.Group(), wood = mat("oak", "satin"), dark = mat("charcoal", "satin"), red = mat("terracotta", "satin"), zF = 0.026;
  put(g, lathe([[R - 0.006, 0], [R, 0.008], [R, 0.036], [R - 0.008, 0.046], [R - 0.018, 0.046], [R - 0.026, 0.036], [R - 0.03, zF - 0.001]], 32), wood, { at: [0, R, 0], rot: FRONT });
  put(g, new THREE.CircleGeometry(R - 0.028, 32), mat("cream", "satin"), { at: [0, R, zF], shadow: false });
  marks(g, R, zF, R - 0.036, dark);
  const time = hands(g, R, zF + 0.004, R - 0.03, dark, 10, 9);
  const sec = new THREE.Group(); sec.name = "mv-second"; sec.position.set(0, R, zF + 0.017); sec.rotation.z = -0.6 * TAU; g.add(sec);
  put(sec, skin([0, 1].map((k) => ([[-0.0022, -0.05], [0.0022, -0.05], [0.0014, 0.158], [-0.0014, 0.158]] as P2[]).map(([x, y]) => [x, y, k * 0.002] as P3)), [false, true], 20), red);
  put(sec, lathe([[0.012, 0], [0.012, 0.004], [0.009, 0.006], [0, 0.006]], 14), red, { rot: FRONT }); put(sec, lathe([[0.011, 0], [0.011, 0.002], [0, 0.002]], 12), red, { at: [0, -0.05, 0], rot: FRONT });
  mergeStatic(sec); mergeStatic(g);
  const p = piece("wallClock", g, { footprint: [0, 0], height: R * 2, mount: "wall", anchors: [] }, (k, t) => { // one tick a second with a tiny settle
    const s = Math.floor(t), f = clamp01((t - s) / 0.16), e = 1 - Math.pow(1 - f, 3) + 0.25 * Math.sin(f * PI) * (1 - f); if (k > 0) sec.rotation.z = -((s - 1 + e) / 60) * TAU;
  });
  (p.userData as Record<string, unknown>).parts = { time };
  return p;
}
/** libie as a clock: she holds the dial, her tail is the pendulum. */
export function buildCatClock(): Piece {
  const g = new THREE.Group(), fur = mat("apricot", "satin"), pale = mat("cream", "satin"), dark = mat("charcoal", "satin"), pink = mat("rose", "satin"), Y = 0.335, R = 0.15, zF = 0.046;
  // tail behind the body, pivot under it
  const tail = new THREE.Group(); tail.name = "mv-tail"; tail.position.set(0, Y - 0.09, 0.006); g.add(tail);
  const L: P2[] = [[0, 0], [0.002, -0.07], [0.026, -0.14], [0.02, -0.2], [-0.024, -0.235]], W = (u: number) => 0.012 + 0.03 * Math.pow(Math.sin(PI * clamp01(u * 0.9 + 0.06)), 1.3);
  const plume = (a: number, b: number, n: number, d: number) => { // rounded band along the curve
    const c = new THREE.SplineCurve(L.map((q) => new THREE.Vector2(...q))), rows: P3[][] = [];
    for (let i = 0; i <= n; i++) { const u = lerp(a, b, i / n), q = c.getPoint(u), t = c.getTangent(u), w = u > 0.995 ? 0.003 : W(u) + d; rows.push(([[1, 0], [0.8, 0.75], [0, 1.05], [-0.8, 0.75], [-1, 0], [0, -0.05]] as P2[]).map(([s, z]) => [q.x - t.y * w * s, q.y + t.x * w * s, 0.004 + z * w * 0.7])); }
    return skin(rows, [true, true], 70);
  };
  put(tail, plume(0, 0.72, 8, 0), fur); put(tail, plume(0.7, 1, 5, 0.0015), pale); mergeStatic(tail);
  // round body that is the clock
  put(g, lathe([[R * 0.86, 0], [R, 0.012], [R + 0.006, 0.03], [R - 0.004, 0.05], [R - 0.018, 0.056], [R - 0.032, zF - 0.001]], 26), fur, { at: [0, Y, 0], rot: FRONT });
  put(g, new THREE.CircleGeometry(R - 0.031, 26), pale, { at: [0, Y, zF], shadow: false });
  marks(g, Y, zF, R - 0.036, dark, "dot");
  const time = hands(g, Y, zF + 0.003, R - 0.036, dark, 3, 40);
  put(g, lathe([[0.009, 0], [0.009, 0.004], [0.006, 0.006], [0, 0.006]], 10), pink, { at: [0, Y, zF + 0.0135], rot: FRONT });
  // feet
  for (const s of [-1, 1]) put(g, puff(arc(0, 0, 0.045, 0, TAU, 10, 0.033), 0.05, [0, 0], [[1, 0], [1, 0.35], [0.8, 0.8], [0.4, 1]]), pale, { at: [s * 0.088, Y - R + 0.004, 0.024], rot: [0, 0, s * 0.35] });
  // head: a flattened ball, ears and cheek tufts tucked in behind it
  const hd = new THREE.Group(), RX = 0.122, RY = 0.094, RZ = 0.088; hd.position.set(0, Y + R + 0.068, 0.012); hd.rotation.z = 0.07; g.add(hd);
  put(hd, lathe([[1, 0], [1, 0.12], [0.93, 0.42], [0.76, 0.68], [0.5, 0.88], [0.22, 0.98], [0, 1]], 20), fur, { rot: FRONT, scale: [RX, RZ, RY] });
  const onFace = (x: number, y: number, out = 0): PutAt => { const z = RZ * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2 - (y / RY) ** 2)); return { at: [x, y, z + out], rot: [-Math.atan2(y / RY ** 2, z / RZ ** 2), Math.atan2(x / RX ** 2, z / RZ ** 2), 0], shadow: false }; };
  const ear = path("M -.046 0 Q -.036 .06 -.01 .088 Q 0 .096 .008 .086 Q .036 .05 .046 0", 3), tuft = path("M -.02 .036 Q .034 .03 .062 .004 L .04 0 L .052 -.03 L .022 -.026 L -.02 -.04", 3);
  for (const s of [-1, 1]) {
    put(hd, puff(move(ear, 0, 0, 1, 0, s), 0.036, [0, 0.03], [[1, 0], [1, 0.3], [0.8, 0.85], [0.4, 1]]), fur, { at: [s * 0.07, 0.056, 0.012], rot: [0, 0, -s * 0.3] });
    put(hd, flat(move(ear, 0, 0.002, 0.58, 0, s)), pink, { at: [s * 0.0725, 0.066, 0.0495], rot: [0, 0, -s * 0.3], shadow: false });
    put(hd, puff(move(tuft, 0, 0, 1, 0, s), 0.034, [0, 0], [[1, 0], [0.96, 0.4], [0.6, 0.9]]), fur, { at: [s * 0.092, -0.03, 0.006] });
    put(hd, puff(arc(0, 0, 0.0165, 0, TAU, 12, 0.0205), 0.009, [0, 0], [[1, -0.3], [0.8, 0.7]]), dark, onFace(s * 0.05, 0.006));
    put(hd, new THREE.CircleGeometry(0.0055, 8), pale, onFace(s * 0.05 + 0.006, 0.0145, 0.0095));
    put(hd, puff(arc(0, 0, 0.029, 0, TAU, 10, 0.022), 0.018, [0, 0], [[1, -0.5], [0.95, 0.35], [0.6, 0.9]]), pale, onFace(s * 0.021, -0.036, -0.002));
    for (const d of [0, 1]) put(hd, flat([[0.004, -0.0016], [0.05, -0.0012 - d * 0.004], [0.004, 0.0016]].map(([x, y]) => [s * x!, y!] as P2)), dark, { at: [s * 0.05, -0.03 - d * 0.013, 0.074], rot: [0, s * 0.35, 0], shadow: false });
    // paw over the rim
    put(g, puff(path("M 0 .045 Q .034 .045 .036 0 Q .036 -.042 0 -.043", 2, true), 0.05, [0, 0], [[1, 0], [1, 0.4], [0.85, 0.8], [0.45, 1]]), pale, { at: [s * 0.09, Y + R - 0.036, 0.03], rot: [0, 0, -s * 0.3], scale: 0.86 });
  }
  put(hd, puff(path("M 0 .034 Q .013 .02 .011 -.006 L 0 -.03", 2, true), 0.005, [0, 0], [[1, -0.6], [0.8, 0.7]]), pale, onFace(0, 0.052));
  put(hd, puff(path("M 0 .008 L .012 .008 Q .012 -.003 0 -.01", 2, true), 0.008, [0, 0], [[1, 0], [0.7, 0.9]]), pink, onFace(0, -0.02, 0.011));
  mergeStatic(g);
  const p = piece("catClock", g, { footprint: [0, 0], height: 0.71, mount: "wall", anchors: [] }, (k, t) => { tail.rotation.z = 0.34 * k * Math.sin(t * PI); });
  (p.userData as Record<string, unknown>).parts = { time };
  return p;
}

/* ================= shelves ================= */
/** Book standing on y with its rounded spine to the room; w = thickness. */
function book(g: THREE.Object3D, x: number, y: number, w: number, h: number, d: number, c: ColorName, o: { tilt?: number; z?: number; band?: ColorName; lies?: boolean } = {}) {
  const b = new THREE.Group(); b.position.set(x, y, o.z ?? 0.1); b.rotation.z = -(o.tilt ?? 0); g.add(b);
  const up = (q: number, k = 1): P3[] => ([[w / 2, d / 2 - 0.006], [w * 0.26, d / 2], [-w * 0.26, d / 2], [-w / 2, d / 2 - 0.006], [-w / 2, -d / 2], [w / 2, -d / 2]] as P2[]).map(([a, z]): P3 => [a * k, q, z]).reverse();
  put(b, skin([up(0), up(h)], [!!o.lies, true], 25), mat(c, "matte"));
  const pages = flat([[-w / 2 + 0.005, -d / 2], [w / 2 - 0.005, -d / 2], [w / 2 - 0.005, d / 2 - 0.013], [-w / 2 + 0.005, d / 2 - 0.013]]);
  put(b, pages, mat("cream", "matte"), { at: [0, h + 0.0008, 0], rot: [-PI / 2, 0, PI], shadow: false }); if (o.lies) put(b, pages, mat("cream", "matte"), { at: [0, -0.0008, 0], rot: [PI / 2, 0, 0], shadow: false });
  if (o.band) put(b, skin([up(h * 0.72, 1.04), up(h * 0.8, 1.04)], [false, false], 25), mat(o.band, "matte"), { at: [0, 0, 0.0012], shadow: false });
}
/** A row of books from the left edge x, returns the right edge. [thickness, height, depth, colour, band] */
function row(g: THREE.Object3D, x: number, y: number, list: [number, number, number, ColorName, ColorName?][], front = 0.185) {
  for (const [w, h, d, c, band] of list) { book(g, x + w / 2, y, w, h, d, c, { z: front - d / 2, ...(band ? { band } : {}) }); x += w + 0.0015; }
  return x;
}
/** Small photo of the two at home, standing on y and leaning back a little. */
function photo(g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, turn: number, inks: [THREE.Material, THREE.Material, THREE.Material, THREE.Material, THREE.Material]) {
  const o = new THREE.Group(), i = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = turn; g.add(o); i.rotation.x = -0.16; i.position.y = 0.003; o.add(i);
  put(i, frameGeo(rectAt(w, h, 0.008, 1), [[0, -0.008], [0, 0.007], [0.003, 0.01], [0.012, 0.01], [0.014, 0.002]], 35), inks[4], { at: [0, h / 2, 0] });
  put(i, new THREE.PlaneGeometry(w - 0.004, h - 0.004), inks[4], { at: [0, h / 2, -0.007], rot: [0, PI, 0], shadow: false });
  const q = new THREE.Group(); q.position.set(0, h / 2, 0); i.add(q);
  const p = new Pen(q, w - 0.026, h - 0.026, inks); p.z = 0.0005; p.field(0); p.z += 0.001; duo(p, 0, -p.y1 * 1.02, p.w * 1.02, [2, 3], 2, 3);
}
/** Two-sided leaf along +Y with a fold, pointing out towards +Z at its tip by `bend`. */
function leaf3(len: number, w: number, fold = 0.3, bend = 0.2, wide = 0.42): THREE.BufferGeometry {
  const P = (x: number, y: number): P3 => [x * w / 2, len * y, bend * len * y * y + fold * w * 0.5 * Math.abs(x)], pos: number[] = [], base = P(0, 0), mid = P(0, wide), tip = P(0, 1);
  for (const s of [-1, 1]) { const e = P(s * 0.8, wide * 0.32), f = P(s, wide * 0.95); for (const [a, b, c] of [[base, e, mid], [e, f, mid], [f, tip, mid]] as const) pos.push(...(s > 0 ? [...a, ...b, ...c, ...a, ...c, ...b] : [...a, ...c, ...b, ...a, ...b, ...c])); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.computeVertexNormals(); return g;
}
const pot = (r: number, h: number, seg = 14) => lathe([[r * 0.74, 0], [r * 0.95, h * 0.55], [r, h], [r * 0.88, h], [r * 0.84, h * 0.86], [0, h * 0.86]], seg);
/** Oak shelf 0.9 wide with a few things that belong to the two. 1 on brackets, 2 hanging from cords, 3 picture ledge. The board's top is
    at y = 0.216, 0.044 and 0.076; shelf 1's plant trails down to y = 0. */
export function buildWallShelf(variant: 1 | 2 | 3 = 1): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), pale = mat("cream", "matte"), green = mat("leaf", "matte"), W = 0.9, D = 0.2, T = 0.026;
  const board = (y: number, d = D, r = 0.03) => put(g, frameless(W, d, T, r), wood, { at: [0, y, d / 2] });
  let height = 0.4;
  if (variant === 1) { // rounded brackets; books, trailing plant, photo
    const y = 0.19, red = mat("terracotta", "matte"), blue = mat("denim", "matte"), top = y + T; board(y);
    for (const s of [-1, 1]) put(g, skin([-1, 1].map((k) => [[0, 0], ...arc(0, 0, 0.13, -PI / 2, 0, 5).map(([a, b]) => [a * 1.15, b] as P2)].map(([z, q]) => [k * 0.009, q! + 0, z!] as P3).reverse()), [true, true], 30), wood, { at: [s * 0.3, y + 0.001, 0] });
    const e = row(g, -0.41, top, [[0.036, 0.2, 0.15, "terracotta", "cream"], [0.028, 0.18, 0.14, "cream"], [0.042, 0.215, 0.155, "denim"], [0.03, 0.19, 0.145, "terracotta"]]);
    book(g, e + 0.045, top + 0.003, 0.03, 0.185, 0.14, "denim", { tilt: 0.24, z: 0.115, band: "cream" });
    photo(g, 0.02, top, 0.075, 0.15, 0.19, 0.12, [pale, pale, blue, red, wood]);
    put(g, pot(0.058, 0.09), pale, { at: [0.31, top, 0.1] });
    const lf = leaf3(0.062, 0.056, 0.25, 0.15, 0.36);
    ([[[0, 0.09, 0.02], [0.02, 0.13, 0.07], [0.03, 0.06, 0.125], [0.02, -0.08, 0.12], [0.035, -0.2, 0.105]], [[-0.02, 0.09, 0.02], [-0.06, 0.13, 0.05], [-0.09, 0.07, 0.11], [-0.1, -0.05, 0.115]], [[0.03, 0.09, 0], [0.085, 0.13, 0.0], [0.13, 0.06, 0.0], [0.142, -0.03, 0.01], [0.13, -0.12, 0.02]]] as P3[][]).forEach((pts, k) => {
      const c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), n = [8, 6, 6][k]!; put(g, tube(pts, 0.0028, { seg: 9, radial: 3 }), green, { at: [0.31, top, 0.1] });
      for (let i = 0; i < n; i++) { const q = c.getPoint((i + 0.7) / n), s = i % 2 ? 1 : -1, l = put(g, lf, green, { at: [0.31 + q.x, top + q.y, 0.1 + q.z], scale: lerp(1.08, 0.72, i / n) }); l.rotation.set(0.35, k === 2 ? 0.9 : k ? -0.4 : 0.15, s * 2.1, "YXZ"); }
    });
    for (let i = 0; i < 7; i++) { const a = i * 2.4; const l = put(g, lf, green, { at: [0.31 + Math.sin(a) * 0.02, top + 0.082, 0.1 + Math.cos(a) * 0.02], scale: 1.05 }); l.rotation.set(0.75 - (i % 3) * 0.25, a, 0, "YXZ"); }
    height = 0.44;
  } else if (variant === 2) { // hangs from two pegs on cords; ring vase, coin plant, flat books
    const y = 0.018, pink = mat("blush", "matte"), sage = mat("sage", "matte"), top = y + T, H = 0.458; board(y, D, 0.05);
    for (const s of [-1, 1]) {
      const x = s * 0.375; put(g, tube([[x, H, 0.03], [x, top - 0.004, 0.026]], 0.0048, { seg: 1, radial: 5 }), pale); put(g, tube([[x, H, 0.034], [x, top - 0.004, D - 0.03]], 0.0048, { seg: 1, radial: 5 }), pale);
      put(g, lathe([[0.012, 0], [0.011, 0.04], [0.019, 0.05], [0.017, 0.062], [0, 0.066]], 10), wood, { at: [x, H + 0.002, 0], rot: FRONT });
      for (const z of [0.026, D - 0.03]) put(g, new THREE.OctahedronGeometry(0.0105, 0), pale, { at: [x, y - 0.006, z] });
    }
    [[0.036, 0.23, 0.16, "sage", 0.05], [0.03, 0.21, 0.15, "blush", -0.08], [0.026, 0.19, 0.14, "cream", 0.06]].reduce((q, [h, w, d, c, r]) => {
      const b = new THREE.Group(), k = h as number; b.position.set(-0.215, q, 0.098); b.rotation.set(0, r as number, PI / 2); g.add(b); book(b, k / 2, -(w as number) / 2, k, w as number, d as number, c as ColorName, { z: 0, lies: true }); return q + k + 0.001; }, top as number);
    // coin plant on the books
    const px = -0.215, py = top + 0.095; put(g, pot(0.05, 0.075), pink, { at: [px, py, 0.098] });
    for (let i = 0; i < 11; i++) { const a = i * 2.4 + 0.3, r = 0.028 + 0.075 * Math.sqrt(((i * 7) % 11) / 11), h = 0.2 - r * 0.85 + (i % 3) * 0.012, q: P3 = [px + Math.sin(a) * r, py + h, 0.098 + Math.cos(a) * r * 0.8]; put(g, tube([[px, py + 0.06, 0.098], [px + Math.sin(a) * r * 0.45, py + 0.06 + (h - 0.06) * 0.7, 0.098 + Math.cos(a) * r * 0.4], q], 0.0024, { seg: 2, radial: 3 }), green, { shadow: false }); const l = put(g, coin(0.034), green, { at: q }); l.rotation.set(0.5 + r * 4, a, 0, "YXZ"); }
    put(g, torus(0.062, 0.026, 7, 15), pale, { at: [0.115, top + 0.084, 0.1], rot: [0, 0.35, 0] }); put(g, lathe([[0.02, 0], [0.014, 0.012], [0.017, 0.035], [0.01, 0.034]], 10), pale, { at: [0.115, top + 0.166, 0.1] });
    for (const [a, l, b] of [[-0.24, 0.19, 0.05], [0.05, 0.24, 0.0], [0.33, 0.18, 0.06]] as const) { // dried stems with soft heads
      const X = 0.115, Y0 = top + 0.18, q: P3 = [X + Math.sin(a) * l, Y0 + Math.cos(a) * l * 0.8, 0.1 + b]; put(g, tube([[X, Y0, 0.1], q], 0.0024, { seg: 1, radial: 3 }), sage); const h = put(g, new THREE.OctahedronGeometry(0.024, 1), pink, { at: q, scale: [0.7, 1.5, 0.7] }); h.rotation.z = -a; }
    figurine(g, sage, [0.285, top, 0.1], -0.25);
    height = H + 0.02;
  } else { // picture ledge
    const y = 0.05, blue = mat("sky", "matte"), rose = mat("rose", "matte"), top = y + T, dz = 0.15; board(y, dz, 0.006);
    put(g, frameless(W, 0.012, 0.036, 0.005), wood, { at: [0, y + 0.004, dz + 0.0045] }); put(g, frameless(W - 0.1, 0.018, 0.054, 0.007), wood, { at: [0, 0, 0.009] });
    photo(g, -0.27, top, 0.06, 0.2, 0.25, 0, [pale, pale, blue, rose, wood]);
    const e = row(g, -0.12, top, [[0.034, 0.2, 0.11, "sky"], [0.026, 0.175, 0.105, "cream"], [0.04, 0.215, 0.11, "rose", "cream"]], 0.13); book(g, e + 0.042, top + 0.003, 0.028, 0.18, 0.105, "sky", { tilt: 0.22, z: 0.075 });
    // upright striped leaves in a round pot
    put(g, lathe([[0, 0], [0.036, 0], [0.056, 0.022], [0.056, 0.052], [0.044, 0.074], [0.037, 0.072], [0.034, 0.06], [0, 0.06]], 14), pale, { at: [0.21, top, 0.075] });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.004 + 0.0022 * i, l = put(g, leaf3(0.26 - i * 0.016 - (i % 2) * 0.02, 0.04, 0.35, 0.04, 0.45), green, { at: [0.21 + Math.sin(a) * r, top + 0.055, 0.075 + Math.cos(a) * r] }); l.rotation.set(0.05 + i * 0.03, a, 0, "YXZ"); }
    // two mugs, one for each
    for (const [i, m, r] of [[0, blue, 2.5], [1, rose, 0.5]] as const) { const q = new THREE.Group(); q.position.set(0.318 + i * 0.082, top, 0.066 + i * 0.016); q.rotation.y = r; g.add(q); put(q, lathe([[0, 0], [0.029, 0], [0.034, 0.006], [0.035, 0.07], [0.031, 0.07], [0.0295, 0.05], [0, 0.05]], 14), m); put(q, torus(0.02, 0.0052, 4, 8, PI * 1.1), m, { at: [0.033, 0.037, 0], rot: [0, 0, -PI * 0.55] }); }
    height = 0.39;
  }
  mergeStatic(g);
  return piece(`wallShelf${variant}`, g, { footprint: [0, 0], height, mount: "wall", anchors: [] });
}
/** Board: w along x, d along z, h up, standing on y = 0, plan corners rounded, soft top edge. */
function frameless(w: number, d: number, h: number, r: number): THREE.BufferGeometry {
  const o = (i: number, y: number) => rprofile(w - 2 * i, d - 2 * i, r, 3).map(([x, z]) => [x, y, -z] as P3), b = 0.004;
  return skin([o(b, 0), o(0, b), o(0, h - b), o(b, h)], [true, true], 40);
}
/** Round leaf, facing up, a little dished; two-sided. */
const coin = (r: number, n = 8): THREE.BufferGeometry => { const pos: number[] = []; for (let i = 0; i < n; i++) { const p = (k: number): P3 => [Math.sin((k / n) * TAU) * r, r * 0.16, Math.cos((k / n) * TAU) * r], a = p(i), b = p(i + 1); pos.push(0, 0, 0, ...a, ...b, 0, 0, 0, ...b, ...a); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.computeVertexNormals(); return g; };
/** Little ceramic cat, sitting, about 0.13 high. */
function figurine(g: THREE.Object3D, m: THREE.Material, at: P3, turn: number) {
  const o = new THREE.Group(); o.position.set(...at); o.rotation.y = turn; g.add(o);
  put(o, lathe([[0, 0], [0.036, 0], [0.043, 0.01], [0.041, 0.034], [0.027, 0.07], [0, 0.085]], 12), m, { scale: [1, 1, 0.85] });
  put(o, new THREE.IcosahedronGeometry(0.032, 1), m, { at: [0, 0.092, 0.006], scale: [1.12, 0.88, 0.95] });
  for (const s of [-1, 1]) { put(o, new THREE.ConeGeometry(0.0145, 0.03, 5), m, { at: [s * 0.0205, 0.124, 0.002], rot: [0, 0, -s * 0.24], scale: [1, 1, 0.6] }); put(o, new THREE.IcosahedronGeometry(0.0125, 0), m, { at: [s * 0.017, 0.009, 0.036], scale: [1, 0.75, 1.1] }); }
  put(o, tube([[0.03, 0.012, -0.012], [0.05, 0.012, 0.012], [0.036, 0.012, 0.036]], 0.0085, { seg: 5, radial: 5 }), m);
}

/* ================= textiles and mirrors ================= */
/** Cord through points, corner to corner, with one ring per point: cheaper than tube(). */
const strand = (pts: P3[], r: number, n = 3): THREE.BufferGeometry => skin(pts.map(([x, y, z]) => Array.from({ length: n }, (_, j) => { const a = PI / 2 - (j / n) * TAU + (n === 4 ? PI / 4 : 0); return [x + Math.cos(a) * r, y, z + Math.sin(a) * r] as P3; }).reverse()), [false, false], 130);
/** Knotted wall hanging on a branch, 0.55 x 0.8. */
export function buildMacrame(): Piece {
  const g = new THREE.Group(), cord = mat("cream", "fabric"), deep = mat("linen", "fabric"), wood = mat("honey", "satin"), tint = mat("blush", "fabric"), top = 0.64, N = 12, dx = 0.036, z = 0.026, step = 0.062;
  // branch with a stub, on a cord over a round peg
  put(g, tube([[-0.285, top - 0.004, z], [-0.12, top + 0.007, z], [0.08, top - 0.003, z], [0.285, top + 0.008, z]], 0.0125, { seg: 9, radial: 7 }), wood); put(g, tube([[0.2, top + 0.004, z], [0.235, top + 0.04, z + 0.012]], 0.006, { seg: 1, radial: 5 }), wood);
  for (const [x, y, s] of [[-0.285, top - 0.004, -1], [0.285, top + 0.008, 1]] as const) put(g, new THREE.CircleGeometry(0.0125, 7), mat("linen", "fabric"), { at: [x, y, z], rot: [0, s * PI / 2, 0], shadow: false });
  put(g, tube([[-0.245, top + 0.004, z], [0, 0.7965, 0.024], [0.245, top + 0.008, z]], 0.0045, { sharp: true, seg: 2, radial: 4 }), cord); put(g, lathe([[0.01, 0], [0.01, 0.035], [0.017, 0.04], [0.014, 0.05], [0, 0.052]], 9), wood, { at: [0, 0.782, 0], rot: FRONT });
  // net of cords: neighbours meet in knots, every row shifted by one, shrinking to a point
  const X = (i: number) => (i - (N - 1) / 2) * dx, rows = N / 2, yR = (r: number) => top - 0.05 - r * step, knot = new THREE.IcosahedronGeometry(0.0145, 0);
  const last: number[] = [];
  for (let i = 0; i < N; i++) {
    const pts: P3[] = [[X(i), top, z + 0.012]]; let xl = X(i), yl = top;
    for (let r = 0; r < rows; r++) { const left = (i + r) % 2 === 0 ? i : i - 1; if (left < r || left + 1 > N - 1 - r) break; const xm = (X(left) + X(left + 1)) / 2 + (i === left ? -0.0045 : 0.0045); pts.push([xm, yR(r), z + 0.006]); xl = xm; yl = yR(r); }
    last.push(yl); const end = 0.1 - 0.1 * Math.cos((Math.abs(xl) / 0.2) * 0.5) + 0.05 * Math.pow(Math.abs(X(i)) / 0.2, 2) * 2; const k = Math.max(end, 0.012);
    pts.push([lerp(xl, X(i), 0.75), yl - 0.07, z + 0.002], [X(i), lerp(yl, k, 0.62), z]);
    put(g, strand(pts, 0.0072), cord); put(g, strand([[X(i), lerp(yl, k, 0.62), z], [X(i) + 0.002, k, z + 0.003]], 0.0092, 5), tint);
    put(g, strand([[X(i), top - 0.014, z + 0.0165], [X(i), top + 0.012, z + 0.0155], [X(i), top + 0.0185, z - 0.004]], 0.0082), cord);
  }
  for (let r = 0; r < rows; r++) for (let l = r; l + 1 <= N - 1 - r; l += 2) put(g, knot, cord, { at: [(X(l) + X(l + 1)) / 2, yR(r), z + 0.01], scale: [1.15, 0.9, 0.8] });
  // softer second layer of fringe behind
  for (let i = 0; i < N - 1; i++) { const x = (X(i) + X(i + 1)) / 2, d = 1 - Math.abs(x) / 0.2, y1 = 0.45 - 0.26 * d, y0 = 0.05 + 0.1 * (1 - d); put(g, strand([[x, y1, z - 0.012], [x, y0, z - 0.01]], 0.0105), deep); }
  mergeStatic(g);
  return piece("macrame", g, { footprint: [0, 0], height: 0.82, mount: "wall", anchors: [] });
}
/** Mirror: "arch" 0.5 x 0.95 in brass, "round" 0.6 flower in oak, "wave" 0.52 x 0.86 in blush. */
export function buildWallMirror(shape: "arch" | "round" | "wave" = "arch"): Piece {
  const g = new THREE.Group(), glass = mat("glass", "gloss").clone(); glass.name = "mirror"; glass.roughness = 0.12;
  let o: (i: number) => P2[], H: number, prof: P2[], m: THREE.Material, zG = 0.014, inG: number;
  if (shape === "arch") {
    H = 0.95; m = mat("brass", "metal"); inG = 0.016; prof = [[0, 0], [0, 0.02], [0.004, 0.024], [0.013, 0.024], [0.016, 0.021], [0.016, zG]];
    o = (i) => { const w = 0.25 - i, r = 0.03 - i; return [...arc(0, H - 0.25, w, 0, PI, 26), ...arc(-0.25 + 0.03, 0.03, r, PI, PI * 1.5, 3), ...arc(0.25 - 0.03, 0.03, r, -PI / 2, 0, 3)]; };
  } else if (shape === "round") {
    H = 0.62; m = mat("oak", "satin"); inG = 0.062; prof = [[0, 0], [0, 0.014], [0.008, 0.026], [0.03, 0.03], [0.056, 0.024], [0.062, zG]];
    const n = 12, per = 5; o = (i) => Array.from({ length: n * per }, (_, j) => { const a = (j / (n * per)) * TAU + PI / 2, k = 1 - clamp01(i / 0.062), q = Math.abs(Math.cos((j / per) * PI)); return [Math.cos(a) * (0.31 - i - 0.024 * k * (1 - Math.sqrt(1 - Math.pow(q, 2.4)))), H / 2 + Math.sin(a) * (0.31 - i - 0.024 * k * (1 - Math.sqrt(1 - Math.pow(q, 2.4))))]; });
  } else {
    H = 0.86; m = mat("blush", "satin"); inG = 0.044; prof = [[0, 0], [0, 0.018], [0.009, 0.031], [0.022, 0.035], [0.035, 0.031], [0.044, zG]];
    // centre line: a soft rectangle whose edge runs in 14 even waves; the frame is offset to both sides of it
    const N = 98, base = rprofile(0.43, 0.78, 0.13, 6), M = base.length, seg = base.map((p, j) => Math.hypot(base[(j + 1) % M]![0] - p[0], base[(j + 1) % M]![1] - p[1])), tot = seg.reduce((a, b) => a + b, 0);
    const mid = Array.from({ length: N }, (_, q): P2 => { let d = ((q + 0.5) / N) * tot, j = 0; while (d > seg[j]!) { d -= seg[j]!; j++; } const a = base[j]!, b = base[(j + 1) % M]!, k = d / seg[j]!, w = 0.0155 * Math.cos((q / N) * TAU * 14); return [lerp(a[0], b[0], k) + ((b[1] - a[1]) / seg[j]!) * w, H / 2 + lerp(a[1], b[1], k) - ((b[0] - a[0]) / seg[j]!) * w]; });
    const nor = mid.map((_, q): P2 => { const a = mid[(q + N - 1) % N]!, b = mid[(q + 1) % N]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
    o = (i) => mid.map(([x, y], q) => [x + nor[q]![0] * (0.022 - i), y + nor[q]![1] * (0.022 - i)]);
  }
  put(g, frameGeo(o, prof, 45), m);
  const pane = o(inG - 0.002), mir = put(g, flat(pane), glass, { at: [0, 0, zG + 0.001], name: "mv-mirror", shadow: false });
  const st = new THREE.Group(); st.name = "mv-streaks"; mir.add(st); // light bands, cut to the glass
  const clipTo = (a: number, b: number) => { const w: P2[] = pane, cut = (q: P2[], c: number, s: number) => { const r: P2[] = [], f = (p: P2) => (p[1] - H / 2 - p[0] * 1.15 - c) * s; q.forEach((p, i) => { const e = q[(i + q.length - 1) % q.length]!, k = f(e), l = f(p); if (k > 0 !== l > 0) r.push([lerp(e[0], p[0], k / (k - l)), lerp(e[1], p[1], k / (k - l))]); if (l > 0) r.push(p); }); return r; }; return cut(cut(w, a, 1), b, -1); };
  const y = shape === "round" ? 0.04 : 0.1; put(st, flat(clipTo(y, y + 0.09)), mat("porcelain", "gloss"), { at: [0, 0, 0.0015], shadow: false }); put(st, flat(clipTo(y + 0.125, y + 0.155)), mat("porcelain", "gloss"), { at: [0, 0, 0.0015], shadow: false }); mergeStatic(st);
  mergeStatic(g);
  return piece(`wallMirror-${shape}`, g, { footprint: [0, 0], height: H, mount: "wall", anchors: [] });
}

/* ================= rail, lamp, bunting ================= */
/** Slim peg rail, 1.2 wide, with a straw hat, a market bag with bread and leek, and a hand broom. The rail itself sits at y = 0.5. */
export function buildPegRail(): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), straw = mat("butter", "fabric"), sage = mat("sage", "fabric"), red = mat("terracotta", "matte"), pale = mat("cream", "fabric"), Y = 0.5, PY = Y + 0.022, px = [-0.48, -0.24, 0, 0.24, 0.48];
  put(g, frameless(1.2, 0.02, 0.044, 0.008), wood, { at: [0, Y, 0.0105] });
  for (const x of px.slice(1)) put(g, lathe([[0.009, 0], [0.0085, 0.05], [0.018, 0.06], [0.0165, 0.074], [0, 0.079]], 8), wood, { at: [x, PY, 0.018], rot: [PI / 2 - 0.12, 0, 0] });
  // straw hat, crown to the room; its peg is inside the crown
  const hat = new THREE.Group(); hat.position.set(px[0]!, PY - 0.05, 0.03); hat.rotation.set(0.1, 0, 0); g.add(hat);
  const R = 0.178, hg = lathe([[R - 0.005, 0.0], [R, 0.007], [R - 0.014, 0.012], [0.142, 0.007], [0.118, 0.012], [0.095, 0.012], [0.09, 0.05], [0.082, 0.074], [0.05, 0.092], [0, 0.095]], 22).clone(), hp = hg.attributes.position!;
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), z = hp.getZ(i), r = Math.hypot(x, z); if (r > 0.1) hp.setY(i, hp.getY(i) + (r - 0.1) * 0.2 * (0.7 + Math.sin(Math.atan2(z, x) * 2 + 0.4))); } hg.computeVertexNormals();
  put(hat, hg, straw, { rot: FRONT }); put(hat, cyl(0.0905, 0.0965, 0.03, 24, true), red, { at: [0, 0, 0.034], rot: FRONT });
  for (const [a, l] of [[-0.35, 0.13], [0.12, 0.115]] as const) put(hat, skin([0, 1].map((k) => ([[-0.013, 0], [-0.016, -l], [0, -l + 0.014], [0.016, -l], [0.013, 0]] as P2[]).map(([x, y]) => [x, y, k * 0.004] as P3)), [false, true], 20), red, { at: [0.048, -0.08, 0.03], rot: [-0.1, 0, a + 0.12] });
  // market bag
  const bag = new THREE.Group(); bag.position.set(px[2]!, PY, 0.066); g.add(bag);
  const sec = (y: number, w: number, d: number, zc = 0.012) => rprofile(w, d, d * 0.48, 2).map(([x, z]) => [x, y, zc - z] as P3);
  put(bag, skin([sec(-0.505, 0.17, 0.05), sec(-0.49, 0.215, 0.085), sec(-0.43, 0.245, 0.105)], [true, false], 60), sage); put(bag, skin([sec(-0.43, 0.247, 0.107), sec(-0.33, 0.242, 0.092), sec(-0.245, 0.228, 0.066), sec(-0.248, 0.215, 0.054), sec(-0.29, 0.215, 0.05)], [false, true], 60), pale);
  for (const z of [-0.012, 0.038]) put(bag, tube([[-0.065, -0.27, z], [-0.052, -0.17, z * 0.7], [-0.012, -0.012, z * 0.2], [0, 0.004, z * 0.2], [0.012, -0.012, z * 0.2], [0.052, -0.17, z * 0.7], [0.065, -0.27, z]], 0.0068, { seg: 9, radial: 3 }), pale);
  const loaf = new THREE.Group(); loaf.position.set(-0.052, -0.2, 0.012); loaf.rotation.z = 0.3; bag.add(loaf); // bread with three cuts
  put(loaf, lathe([[0, -0.1], [0.026, -0.09], [0.028, 0.03], [0.022, 0.066], [0.01, 0.084], [0, 0.087]], 9), straw); for (const y of [-0.004, 0.026, 0.054]) put(loaf, flat(move(leafO(0.17), 0.012, y - 0.006, 0.034, 0.9)), pale, { at: [0, 0, 0.0285 - Math.max(0, y - 0.03) * 0.2], shadow: false });
  for (const [x, a, l] of [[0.03, -0.12, 0.2], [0.048, -0.42, 0.18], [0.02, 0.2, 0.16]] as const) put(bag, leaf3(l, 0.036, 0.3, 0.12, 0.62), sage, { at: [x, -0.28, 0.012], rot: [0, 0, a] });
  // hand broom: ribbed bristles in two bindings
  const br = new THREE.Group(); br.position.set(px[4]!, PY, 0.07); br.rotation.z = 0.05; g.add(br);
  put(br, tube([[0, 0.012, 0], [0.012, -0.012, 0], [0, -0.03, 0], [-0.012, -0.012, 0]], 0.0035, { closed: true, seg: 8, radial: 4 }), red); put(br, lathe([[0.012, -0.24], [0.0105, -0.12], [0.0135, -0.045], [0.009, -0.028], [0, -0.026]], 9), wood);
  const fan = (y: number, w: number, d: number, k = 0): P3[] => Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU, q = i % 2 ? 1 - 0.13 * k : 1; return [Math.cos(a) * w, y + (i % 2) * 0.014 * k, -Math.sin(a) * d * (i % 2 ? 1 - 0.4 * k : 1) * q]; });
  put(br, skin([fan(-0.435, 0.092, 0.032, 1), fan(-0.35, 0.074, 0.033, 0.7), fan(-0.285, 0.038, 0.026)], [true, false], 28), straw); put(br, skin([fan(-0.285, 0.038, 0.026), fan(-0.235, 0.02, 0.018), fan(-0.222, 0.0125, 0.0125)], [false, true], 60), straw);
  for (const [y, w, d] of [[-0.262, 0.031, 0.0245], [-0.315, 0.0545, 0.031]] as const) put(br, skin([fan(y - 0.007, w + 0.0045, d + 0.003), fan(y + 0.007, w - 0.0015, d + 0.0015)], [false, false], 60), red);
  mergeStatic(g);
  return piece("pegRail", g, { footprint: [0, 0], height: 0.65, mount: "wall", anchors: [] });
}
/** Wall lamp: pleated cloth shade on a curved brass arm, with a pull chain. */
export function buildWallSconce(): Piece {
  const g = new THREE.Group(), brass = mat("brass", "metal"), wood = mat("oak", "satin"), lamp = mat("cream", "fabric").clone(); lamp.name = "sconce"; lamp.emissive = new THREE.Color(C.glowWarm); lamp.emissiveIntensity = 0; lamp.side = THREE.DoubleSide;
  const y0 = 0.09, z0 = 0.155, off = new THREE.Color(C.cream), on = new THREE.Color(C.butter);
  put(g, lathe([[0.056, 0], [0.056, 0.013], [0.05, 0.019], [0, 0.019]], 22), wood, { at: [0, y0, 0], rot: FRONT }); put(g, lathe([[0.02, 0], [0.019, 0.01], [0.011, 0.017], [0, 0.018]], 14), brass, { at: [0, y0, 0.018], rot: FRONT });
  put(g, tube([[0, y0, 0.03], [0, y0 - 0.022, 0.075], [0, y0 - 0.026, 0.125], [0, y0 + 0.008, z0], [0, y0 + 0.055, z0]], 0.0075, { seg: 12, radial: 7 }), brass);
  put(g, lathe([[0.008, 0], [0.024, 0.006], [0.026, 0.012], [0.015, 0.018], [0.015, 0.045], [0, 0.046]], 12), brass, { at: [0, y0 + 0.045, z0] });
  // shade: 20 pleats, wide at the bottom
  const n = 40, ring = (y: number, r: number, d: number) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, q = r + (i % 2 ? d : -d); return [Math.sin(a) * q, y, Math.cos(a) * q] as P3; }), yb = y0 + 0.055;
  put(g, skin([ring(yb, 0.118, 0.0052), ring(yb + 0.155, 0.067, 0.0014)], [false, false], 10), lamp, { at: [0, 0, z0] });
  for (const [y, r] of [[yb + 0.002, 0.1235], [yb + 0.154, 0.0685]] as const) put(g, torus(r, 0.004, 3, 22), brass, { at: [0, y, z0], rot: FRONT });
  put(g, new THREE.IcosahedronGeometry(0.03, 1), lamp, { at: [0, y0 + 0.115, z0], shadow: false });
  put(g, tube([[0.036, yb + 0.02, z0 + 0.03], [0.036, yb - 0.085, z0 + 0.03]], 0.0018, { seg: 1, radial: 3 }), brass); put(g, new THREE.IcosahedronGeometry(0.0085, 1), wood, { at: [0.036, yb - 0.09, z0 + 0.03] });
  mergeStatic(g);
  const p = piece("wallSconce", g, { footprint: [0, 0], height: 0.31, mount: "wall", anchors: [] }, (k) => { const q = clamp01(k); lamp.emissiveIntensity = 0.75 * q; lamp.color.lerpColors(off, on, q); });
  Object.assign(p.userData as Record<string, unknown>, { lampMaterial: lamp, lampAt: [0, 0.2, 0.2] });
  return p;
}
/** String of cloth flags between two hooks `width` apart. */
export function buildBunting(width = 2.4): Piece {
  const g = new THREE.Group(), cord = mat("cream", "fabric"), wood = mat("oak", "satin"), cols = (["blush", "sage", "butter"] as const).map((c) => mat(c, "fabric"));
  const n = Math.max(3, Math.round(width / 0.2)), fw = 0.142, fh = 0.175, sag = 0.075 * width, top = sag + fh + 0.012, z0 = 0.03, Y = (x: number) => { const q = x / (width / 2); return top - sag * (1 - q * q); };
  put(g, tube(Array.from({ length: 13 }, (_, i) => { const x = lerp(-width / 2, width / 2, i / 12); return [x, Y(x), z0] as P3; }), 0.0052, { seg: 24, radial: 5 }), cord);
  for (const s of [-1, 1]) { put(g, lathe([[0.011, 0], [0.011, 0.005], [0.0075, 0.008], [0.0075, 0.034], [0.0135, 0.039], [0.0115, 0.048], [0, 0.05]], 10), wood, { at: [s * width / 2, top + 0.002, 0], rot: FRONT }); put(g, tube([[s * width / 2, top - 0.002, z0], [s * (width / 2 + 0.012), top - 0.09, z0 + 0.004]], 0.004, { seg: 1, radial: 4 }), cord); put(g, new THREE.OctahedronGeometry(0.011, 0), cord, { at: [s * (width / 2 + 0.012), top - 0.095, z0 + 0.004] }); }
  // one mesh per colour; the flutter bends each flag around the string
  const wave = new THREE.Group(); wave.name = "mv-flags"; g.add(wave);
  const sets = cols.map((m) => ({ m, pos: [] as number[], meta: [] as number[] })), RV = [0, 0.1, 0.45, 0.8, 1], RW = [1, 0.96, 0.7, 0.38, 0.14];
  for (let i = 0; i < n; i++) {
    const s = sets[i % 3]!, cx = -width / 2 + (width * (i + 0.5)) / n, slope = Math.atan2(Y(cx + 0.02) - Y(cx - 0.02), 0.04), pts = RV.map((v, r) => [-1, 0, 1].map((u) => [u * RW[r]! * fw / 2, -v * fh - (r === 4 && !u ? 0.006 : 0), 0.012 * (1 - u * u) * Math.sin(v * 2.6) + (r === 0 ? 0.004 : 0.0065)] as P3));
    const add = (a: P3, b: P3, c: P3) => { for (const p of [a, b, c, a, c, b].map((p, k) => [p[0], p[1], p[2] - (k > 2 ? 0.0025 : 0)] as P3)) { const co = Math.cos(slope), si = Math.sin(slope); s.pos.push(cx + p[0] * co - p[1] * si * 0.5, Y(cx) + p[0] * si + p[1], z0 + p[2]); s.meta.push(Y(cx) + p[0] * si, -p[1] / fh, i * 1.9 + p[0] * 6); } };
    for (let r = 1; r < RV.length; r++) for (const u of [0, 1]) { const a = pts[r - 1]![u]!, b = pts[r - 1]![u + 1]!, c = pts[r]![u]!, d = pts[r]![u + 1]!; add(a, c, b); add(b, c, d); }
  }
  const live = sets.map(({ m, pos, meta }) => { const geo = geoOf(pos, 60), a = geo.attributes.position!; put(wave, geo, m); return { a, rest: Float32Array.from(a.array as Float32Array), meta }; });
  return piece("bunting", mergeStatic(g), { footprint: [0, 0], height: top + 0.02, mount: "wall", anchors: [] }, (k, t) => {
    for (const { a, rest, meta } of live) {
      for (let i = 0; i < a.count; i++) { const y0 = meta[i * 3]!, v = meta[i * 3 + 1]!, ph = meta[i * 3 + 2]!, w = k * (0.24 + 0.2 * Math.sin(t * 1.7 + ph) + 0.1 * v * Math.sin(t * 3.9 + ph * 1.4 - v * 2)), d = y0 - rest[i * 3 + 1]!; a.setZ(i, rest[i * 3 + 2]! + Math.sin(w) * d); a.setY(i, y0 - Math.cos(w) * d); }
      a.needsUpdate = true;
    }
  });
}
