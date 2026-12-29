// @ts-nocheck -- a few names are left unused; runs as is
/* Chilled meat and seafood: products, the serve-over counter, a drinks ice bucket and two sign pictures.
   Everything here is modelled in code. One small tool does nearly all of it: `mold` skins a stack of
   outlines and can paint each strip of the skin, so a steak, a fish or the counter is one smooth shell
   in several colours without seams. */
import * as THREE from "three";
import { piece, type ColorName, type Finish, type Piece } from "../shared/kit";
import { fold, run, mat, put, cyl, rng, rod, type Good, type V3 } from "./bits";

/* ------------------------------------------------------------------ tools */
type P2 = [number, number];
type Paint = ColorName | [ColorName, Finish];
type Skin = { geos: (THREE.BufferGeometry | null)[] };
interface MoldOpt {
  /** close the first / last outline; a point says where the middle of that lid sits */
  cap0?: boolean | V3; cap1?: boolean | V3;
  /** outlines are open lines, not loops */ open?: boolean;
  flat?: boolean; flip?: boolean;
  /** open sheets: turn them so that they face up */ up?: boolean;
  /** colour slot of the strip between outline i and i + 1 at segment j; i = -1 first lid, i = last = last lid; below 0: leave it out (hidden side) */
  paint?: (i: number, j: number, half: number) => number;
}
const cache = new Map<string, unknown>();
const once = <T>(k: string, f: () => T): T => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k) as T; };

/** Skin over a stack of outlines (all the same length, counter-clockwise seen from above, bottom to top). */
function mold(key: string, make: () => V3[][], o: MoldOpt = {}): Skin {
  return once(key, () => {
    const R = make(), n = R[0]!.length, v = R.flat(), tri: number[][] = [], slot: number[] = [], paint = o.paint ?? (() => 0);
    const add = (a: number, b: number, c: number, s: number) => {
      if (s < 0) return;
      const same = (p: V3, q: V3) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-6;
      if (same(v[a]!, v[b]!) || same(v[b]!, v[c]!) || same(v[a]!, v[c]!)) return;
      tri.push([a, b, c]); slot.push(s);
    };
    const segs = o.open ? n - 1 : n;
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < segs; j++) {
      const a = i * n + j, b = i * n + ((j + 1) % n), d = a + n, c = b + n;
      add(a, b, c, paint(i, j, 0)); add(a, c, d, paint(i, j, 1));
    }
    const lid = (i: number, at: boolean | V3 | undefined, first: boolean) => {
      if (!at) return;
      const r = R[i]!, m: V3 = at === true ? [0, 1, 2].map((k) => r.reduce((q, p) => q + p[k]!, 0) / n) as V3 : at;
      v.push(m); const q = v.length - 1;
      for (let j = 0; j < segs; j++) { const a = i * n + j, b = i * n + ((j + 1) % n), s = paint(first ? -1 : i, j, 0); if (first) add(q, b, a, s); else add(q, a, b, s); }
    };
    lid(0, o.cap0, true); lid(R.length - 1, o.cap1, false);
    const V = v.map((p) => new THREE.Vector3(...p));
    let turn = !!o.flip;
    if (o.up || (o.cap0 && o.cap1)) {
      let k = 0;
      for (const [a, b, c] of tri as [number, number, number][]) {
        const x = V[a]!, y = V[b]!, z = V[c]!;
        k += o.up ? y.clone().sub(x).cross(z.clone().sub(x)).y : x.dot(y.clone().cross(z));
      }
      turn = k < 0;
    }
    if (turn) for (const t of tri) t.reverse();
    const N = V.map(() => new THREE.Vector3());
    const face = tri.map(([a, b, c]) => { const f = V[b!]!.clone().sub(V[a!]!).cross(V[c!]!.clone().sub(V[a!]!)); for (const q of [a, b, c]) N[q!]!.add(f); return f.clone().normalize(); });
    N.forEach((q) => q.normalize());
    const geos = Array.from({ length: Math.max(...slot) + 1 }, (_, s) => {
      const p: number[] = [], m: number[] = [];
      tri.forEach((t, i) => { if (slot[i] === s) for (const q of t) { p.push(...v[q]!); m.push(...(o.flat ? face[i]! : N[q]!).toArray()); } });
      if (!p.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(m, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((p.length / 3) * 2).fill(0), 2));
      return g;
    });
    return { geos };
  });
}
const mOf = (p: Paint) => (typeof p === "string" ? mat(p, "satin") : mat(...p));
interface CastOpt { at?: V3; rot?: V3; scale?: number | V3; shadow?: boolean }
/** Set a skin into a group, one colour per slot. */
function cast(parent: THREE.Object3D, s: Skin, paints: Paint[], o: CastOpt = {}) {
  const g = new THREE.Group();
  if (o.at) g.position.set(...o.at);
  if (o.rot) g.rotation.set(...o.rot);
  if (typeof o.scale === "number") g.scale.setScalar(o.scale); else if (o.scale) g.scale.set(...o.scale);
  s.geos.forEach((q, i) => { if (q) put(g, q, mOf(paints[i] ?? paints[0]!), { shadow: o.shadow ?? true }); });
  parent.add(g);
  return g;
}
const sub = (p: THREE.Object3D, at: V3 = [0, 0, 0], turn = 0, scale = 1, tilt = 0) => {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.set(tilt, turn, 0); g.scale.setScalar(scale); p.add(g); return g;
};

/* outlines on the floor plan, counter-clockwise seen from above */
const TAU = Math.PI * 2;
const arc = (cx: number, cz: number, r: number, a0: number, a1: number, n: number): P2[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cz - Math.sin(a) * r]; });
/** Rounded rectangle; starts at the front right corner. `ez` adds points on the short sides at these z. */
function rr(hw: number, hd: number, r: number, cs = 2, ez: number[] = []): P2[] {
  const x = hw - r, z = hd - r, q = Math.PI / 2, dn = [...ez].sort((a, b) => b - a), up = [...dn].reverse();
  return [...arc(x, z, r, -q, 0, cs), ...dn.map((e): P2 => [hw, e]), ...arc(x, -z, r, 0, q, cs), ...arc(-x, -z, r, q, 2 * q, cs), ...up.map((e): P2 => [-hw, e]), ...arc(-x, z, r, 2 * q, 3 * q, cs)];
}
const oval = (rx: number, rz: number, n: number, ph = 0): P2[] => Array.from({ length: n }, (_, i) => { const a = ph + (TAU * i) / n; return [Math.cos(a) * rx, -Math.sin(a) * rz]; });
/** Soft closed line through a few hand-set points. */
function loop(ctrl: P2[], n: number): P2[] {
  const c = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, "centripetal");
  const p = Array.from({ length: n }, (_, i): P2 => { const v = c.getPointAt(i / n); return [v.x, v.z]; });
  const area = p.reduce((s, [x, z], i) => { const [u, w] = p[(i + 1) % n]!; return s + x * w - u * z; }, 0);
  return area > 0 ? p.reverse() : p;
}
/** Pull an outline inwards by d. */
const inset = (p: P2[], d: number): P2[] => p.map(([x, z], i) => {
  const a = p[(i + p.length - 1) % p.length]!, b = p[(i + 1) % p.length]!, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  return [x + (dz / l) * d, z - (dx / l) * d];
});
const lift = (p: P2[], y: number | ((x: number, z: number) => number)): V3[] => p.map(([x, z]) => [x, typeof y === "number" ? y : y(x, z), z]);
/** Outlines around a line in space: radii = [sideways, upwards] at every point. */
function pipe(path: V3[], radii: (number | P2)[], seg: number, ph = 0): V3[][] {
  const P = path.map((p) => new THREE.Vector3(...p)), Y = new THREE.Vector3(0, 1, 0), prev = new THREE.Vector3(0, 0, 1), last = new THREE.Vector3(1, 0, 0);
  return P.map((p, i) => {
    const t = P[Math.min(i + 1, P.length - 1)]!.clone().sub(P[Math.max(i - 1, 0)]!);
    if (t.lengthSq() < 1e-10) t.copy(last); t.normalize(); last.copy(t);
    const s = new THREE.Vector3().crossVectors(t, Y); if (s.lengthSq() < 1e-4) s.copy(prev); s.normalize(); prev.copy(s);
    const u = new THREE.Vector3().crossVectors(s, t).normalize(), r = radii[i]!, [a, b] = typeof r === "number" ? [r, r] : r;
    return Array.from({ length: seg }, (_, j): V3 => { const q = ph + (TAU * j) / seg, v = p.clone().addScaledVector(s, Math.cos(q) * a).addScaledVector(u, Math.sin(q) * b); return [v.x, v.y, v.z]; });
  });
}
/** Raised line drawn on a surface: pts = [x, z, half width]. */
const stroke = (key: string, pts: [number, number, number][], y: number | ((x: number, z: number) => number), hi = 0.004) =>
  mold(key, () => {
    const Y = (x: number, z: number) => (typeof y === "number" ? y : y(x, z));
    return pts.map(([x, z, w], i) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      const L: P2 = [x + nx * w, z + nz * w], Q: P2 = [x - nx * w, z - nz * w];
      return [[L[0], Y(...L) - 0.001, L[1]], [x, Y(x, z) + hi, z], [Q[0], Y(...Q) - 0.001, Q[1]]] as V3[];
    });
  }, { open: true, up: true });
/** Low button: eyes, bones, dots. */
const dome = (rx: number, rz: number, h: number, n = 8) => mold(`dome${[rx, rz, h, n]}`, () => [lift(oval(rx, rz, n), 0), lift(oval(rx * 0.72, rz * 0.72, n), h * 0.72)], { cap1: [0, h, 0] });
/** Lightest raised spot. */
const spot = (r: number, h: number, n = 6) => mold(`spot${[r, h, n]}`, () => [lift(oval(r, r, n), 0)], { cap1: [0, h, 0] });
/** Soft block, bottom at y = 0. cs = points per corner. */
const block = (w: number, h: number, d: number, r = 0.03, e = 0.012, cs = 2, under = false) =>
  mold(`block${[w, h, d, r, e, cs, under]}`, () => {
    const q = (i: number) => rr(w / 2 - i, d / 2 - i, Math.max(0.002, r - i), cs);
    return [lift(q(under ? e : 0), 0), ...(under ? [lift(q(0), e)] : []), lift(q(0), h - e), ...(cs > 1 ? [lift(q(e * 0.3), h - e * 0.3)] : []), lift(q(e), h)];
  }, { cap0: under, cap1: true });
/** Lighter block for small things. */
const soft = (w: number, h: number, d: number, r: number, e: number) => mold(`soft${[w, h, d, r, e]}`, () => [lift(rr(w / 2, d / 2, r, 2), 0), lift(rr(w / 2, d / 2, r, 2), h - e), lift(rr(w / 2 - e, d / 2 - e, r - e, 2), h)], { cap1: true });
/** Flat, thick shape with soft shoulders and a slightly raised middle; slot 0 = side, slot 1 = top. */
const puck = (key: string, line: () => P2[], h: number, e: number, rise = 0.004, rim?: () => P2[]) =>
  mold(key, () => {
    const o = line(), i = rim ? rim() : inset(o, e);
    return [lift(inset(o, e * 0.5), 0), lift(o, h * 0.4), lift(inset(o, e * 0.25), h - e * 0.35), lift(i, h)];
  }, { cap1: ((): V3 => { const o = line(), n = o.length; return [o.reduce((s, p) => s + p[0], 0) / n, h + rise, o.reduce((s, p) => s + p[1], 0) / n]; })(), paint: (r) => (r >= 3 ? 1 : 0) });
/** Thin blade lying flat, thick in the middle: fins, tails, petals. */
const blade = (key: string, line: () => P2[], t: number, mid: P2) => mold(key, () => [lift(line(), 0)], { cap1: [mid[0], t, mid[1]] });

/* small greens */
const leafSkin = (l: number, w: number) => mold(`lf${l},${w}`, () => ([[0, 0.12, 0.004], [0.5, 1, 0.016], [1, 0.2, 0.002]] as V3[]).map(([k, q, y]): V3[] => [[-w * 0.5 * q, y + 0.004 * q, l * k], [0, y - 0.004 * q, l * k * 1.02], [w * 0.5 * q, y + 0.004 * q, l * k]]), { open: true, up: true });
function sprig(p: THREE.Object3D, at: V3, turn: number, n = 3, l = 0.07, c: ColorName = "leaf", tilt = 0) {
  const g = sub(p, at, turn, 1, tilt);
  for (let i = 0; i < n; i++) cast(g, leafSkin(l, l * 0.5), [c], { rot: [-0.12, (i - (n - 1) / 2) * 0.85, 0], scale: i === (n - 1) / 2 ? 1.12 : 0.92 });
  return g;
}
/** Lemon slice, lying flat. */
function lemon(p: THREE.Object3D, at: V3, turn = 0, tilt = 0, r = 0.045) {
  const g = sub(p, at, turn, 1, tilt);
  const o = (k: number, y: number): V3[] => Array.from({ length: 12 }, (_, i) => { const a = (Math.floor(i / 2) + (i % 2 ? 0.78 : 0)) * (TAU / 6); return [Math.cos(a) * r * k, y, -Math.sin(a) * r * k]; });
  cast(g, mold(`lemon${r}`, () => [o(0.97, 0), o(1, 0.01), o(0.86, 0.014)], { cap1: true, paint: (i, j) => (i < 1 ? 0 : i === 1 ? 1 : j % 2 ? 1 : 0) }), ["butter", "cream"]);
  return g;
}

/* ------------------------------------------------------------------ trays and ice */
/** Shallow rounded tray with a rolled rim. Its floor is at y = 0.01. */
function tray(p: THREE.Object3D, c: Paint = "porcelain", w = 0.36, d = 0.26, r = 0.05) {
  const a = w / 2, b = d / 2;
  cast(p, mold(`tray${[w, d, r]}`, () => [
    lift(rr(a - 0.022, b - 0.022, r - 0.012), 0), lift(rr(a - 0.001, b - 0.001, r), 0.026), lift(rr(a - 0.012, b - 0.012, r - 0.008), 0.033),
    lift(rr(a - 0.032, b - 0.032, r - 0.018), 0.01)], { cap1: true }), [c]);
}
const chip = (k: number) => mold(`chip${k}`, () => {
  const R = rng(k * 77 + 5), j = () => 0.72 + R() * 0.5, q: P2[] = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  return [q.map(([x, z]): V3 => [x * j(), -0.8, z * j()]), q.map(([x, z]): V3 => [x * j() * 0.8, 0.7 + R() * 0.4, z * j() * 0.8])];
}, { cap1: true, flat: true });
/** Crushed ice: a faceted bed that follows `base`, with loose lumps on it. Corners given by `r` are rounded. */
function iceBed(p: THREE.Object3D, key: string, x0: number, x1: number, z0: number, z1: number, r: number, base: (x: number, z: number) => number, cell: number, lumps: number, size: number, keep: (x: number, z: number) => boolean = () => true) {
  const nx = Math.round((x1 - x0) / cell), nz = Math.round((z1 - z0) / cell), R = rng(41 + nx * 7 + nz);
  const bed = mold(key, () => Array.from({ length: nz + 1 }, (_, i) => Array.from({ length: nx + 1 }, (_, j): V3 => {
    const ex = j === 0 || j === nx, ez = i === 0 || i === nz;
    let x = x0 + ((x1 - x0) * j) / nx + (ex ? 0 : (R() - 0.5) * cell * 0.55), z = z0 + ((z1 - z0) * i) / nz + (ez ? 0 : (R() - 0.5) * cell * 0.55);
    if (r > 0) for (const cx of [x1 - r, x0 + r]) if ((cx > (x0 + x1) / 2 ? x > cx : x < cx) && z > z1 - r) { const dx = x - cx, dz = z - (z1 - r), l = Math.hypot(dx, dz); if (l > r) { x = cx + (dx / l) * r; z = z1 - r + (dz / l) * r; } }
    return [x, base(x, z) + (ex || ez ? -size * 0.25 : (R() - 0.72) * size * 1.5), z];
  })), { open: true, up: true, flat: true, paint: (i, j, h) => [1, 0, 1, 2, 1, 0, 2][(i * 5 + j * 3 + h * 4 + ((i * j) % 5)) % 7]! });
  cast(p, bed, ["porcelain", "glowCool", "sky"]);
  for (let i = 0, t = 0; i < lumps && t < lumps * 12; t++) {
    const x = x0 + size + R() * (x1 - x0 - size * 2), z = z0 + size + R() * (z1 - z0 - size * 2);
    if (!keep(x, z)) continue;
    const s = size * (0.42 + R() * 0.3);
    cast(p, chip(i % 4), [i % 4 ? "porcelain" : "glowCool"], { at: [x, base(x, z) + size * 0.42, z], rot: [R() * 1.2 - 0.6, R() * 3, R() * 1.2 - 0.6], scale: s });
    i++;
  }
}

/* ------------------------------------------------------------------ meat */
const steakLine: P2[] = [[-0.13, 0.012], [-0.114, -0.052], [-0.05, -0.09], [0.04, -0.09], [0.114, -0.054], [0.134, 0.006], [0.104, 0.048], [0.052, 0.052], [0.012, 0.078], [-0.05, 0.094], [-0.11, 0.068]];
const steakMeat: P2[] = [[-0.118, 0.012], [-0.102, -0.044], [-0.047, -0.074], [0.037, -0.074], [0.101, -0.043], [0.12, 0.005], [0.095, 0.037], [0.048, 0.04], [0.008, 0.066], [-0.049, 0.082], [-0.1, 0.059]];
/** One thick cut with its fat rim, a T of bone and fine marbling; bottom at y = 0. */
function steakCut(p: THREE.Object3D, at: V3 = [0, 0, 0], turn = 0, scale = 1, tilt = 0) {
  const g = sub(p, at, turn, scale, tilt), h = 0.044;
  const same = (c: P2[]) => { const o = loop(c, 20); let k = 0; o.forEach((q, i) => { if (q[0] > o[k]![0]) k = i; }); return [...o.slice(k), ...o.slice(0, k)]; };
  cast(g, puck("steak", () => same(steakLine), h, 0.02, 0.005, () => same(steakMeat)), ["cream", "rose"]);
  cast(g, stroke("stT1", [[-0.056, -0.05, 0.005], [-0.026, -0.044, 0.011], [0.03, -0.044, 0.011], [0.062, -0.049, 0.005]], h, 0.007), ["cream"]);
  cast(g, stroke("stT2", [[0.003, -0.044, 0.012], [0.0, -0.006, 0.0085], [0.006, 0.034, 0.003]], h + 0.001, 0.008), ["cream"]);
  cast(g, stroke("stm1", [[-0.088, 0.012, 0.001], [-0.066, 0.03, 0.0042], [-0.036, 0.034, 0.001]], h + 0.002, 0.003), ["blush"], { shadow: false });
  cast(g, stroke("stm2", [[-0.074, -0.018, 0.001], [-0.052, -0.012, 0.004], [-0.03, 0.002, 0.001]], h + 0.003, 0.003), ["blush"], { shadow: false });
  cast(g, stroke("stm3", [[0.036, -0.022, 0.001], [0.062, -0.014, 0.004], [0.084, 0.006, 0.001]], h + 0.002, 0.003), ["blush"], { shadow: false });
  return g;
}
const steak: Good = () => { const g = new THREE.Group(); tray(g); steakCut(g, [-0.008, 0.011, 0.002], 0.08, 1.06); sprig(g, [0.112, 0.034, 0.07], 2.3, 3, 0.06); return g; };

const porkBelly: Good = () => {
  const g = new THREE.Group(); tray(g);
  // cross-section of one slice: bands of skin, fat and meat on the broad face
  const cut: [number, number][] = [[-0.052, 0], [-0.052, 0.024], [-0.043, 0.032], [-0.02, 0.033], [0.006, 0.033], [0.022, 0.033], [0.046, 0.031], [0.052, 0.022], [0.052, 0]];
  const xs = [-0.142, -0.134, 0, 0.134, 0.142];
  const slice = mold("belly", () => xs.map((x, i) => cut.map(([z, y], j): V3 => {
    const end = i === 0 || i === xs.length - 1, wave = j >= 3 && j <= 5 ? Math.sin(i * 1.5 + j * 2) * 0.005 : 0;
    return [x, end ? 0.004 + y * 0.72 : y, (z + wave) * (end ? 0.9 : 1)];
  })), { cap0: true, cap1: true, paint: (i, j) => (i < 0 || i === 4 ? 1 : j === 8 ? -1 : j <= 1 ? 2 : j === 2 ? 1 : j === 3 ? 0 : j === 4 ? 1 : 0) });
  for (let i = 0; i < 3; i++) cast(g, slice, ["rose", "cream", "apricot"], { at: [(i - 1) * 0.006, 0.02 + i * 0.004, -0.052 + i * 0.054], rot: [0.3, 0.02 * (i - 1), 0] });
  return g;
};

/** One drumstick along +X, bone to the right; rests on y = 0. */
const drumSkin = () => mold("drum", () => {
  const s: [number, number, number][] = [[-0.096, 0.022, 0.022], [-0.08, 0.041, 0.037], [-0.045, 0.05, 0.044], [0.0, 0.041, 0.037], [0.05, 0.021, 0.021], [0.054, 0.0115, 0.0115], [0.086, 0.0105, 0.0105], [0.097, 0.02, 0.014], [0.112, 0.018, 0.013]];
  return pipe(s.map(([x, , b]) => [x, x > 0.05 ? 0.02 : Math.max(0.02, b * 0.94), 0]), s.map(([, a, b]): P2 => [a, b]), 9);
}, { cap0: true, cap1: true, paint: (i, j) => (i > 0 && i < 8 && (j === 6 || j === 7) ? -1 : i >= 4 ? 1 : 0) });
const drumsticks: Good = () => {
  const g = new THREE.Group(); tray(g);
  const a: [number, number, number][] = [[-0.028, -0.066, 0.1], [0.03, 0.002, Math.PI + 0.06], [-0.026, 0.066, -0.06]];
  for (const [x, z, t] of a) cast(g, drumSkin(), ["blush", "cream"], { at: [x, 0.011, z], rot: [0, t, 0], scale: 1.06 });
  sprig(g, [0.128, 0.03, -0.088], -0.7, 3, 0.05);
  return g;
};

const sausages: Good = () => {
  const g = new THREE.Group(); tray(g);
  const path: V3[] = [], rad: number[] = [], xs = [-0.112, -0.093, -0.035, 0.035, 0.093, 0.112], rs = [0.0095, 0.029, 0.038, 0.038, 0.029, 0.0095];
  for (let k = 0; k < 3; k++) {
    const z = (k - 1) * 0.077, s = k % 2 ? -1 : 1;
    xs.forEach((x, i) => { path.push([x * s, 0.011 + 0.037, z + (1 - (x / 0.112) ** 2) * 0.007]); rad.push(rs[i]!); });
    if (k < 2) { path.push([s * 0.127, 0.046, z + 0.022], [s * 0.127, 0.046, z + 0.055]); rad.push(0.0095, 0.0095); }
  }
  cast(g, mold("saus", () => pipe(path, rad, 8), { cap0: true, cap1: true, paint: (i, j) => (i >= 0 && i < 21 && (j === 5 || j === 6) ? -1 : 0) }), ["terracotta"]);
  for (let k = 0; k < 3; k++) for (const x of [-0.03, 0.03]) // slanted grill cuts
    cast(g, stroke("sauscut", [[-0.01, -0.016, 0.001], [0, 0, 0.004], [0.01, 0.016, 0.001]], (_, z) => 0.0375 - z * z * 14, 0.002), ["apricot"], { at: [x, 0.048, (k - 1) * 0.077 + 0.006], shadow: false });
  return g;
};

const mince: Good = () => {
  const g = new THREE.Group(); tray(g);
  const lv: P2[] = [[1, 0], [1.02, 0.026], [0.72, 0.062], [0.32, 0.082]], N = 24;
  cast(g, mold("mince", () => lv.map(([r, y], k) => Array.from({ length: N }, (_, j): V3 => {
    const a = (TAU * j) / N - k * 0.42, f = j % 3 === 0 ? 0.88 : 1.02;
    return [Math.cos(a) * 0.142 * r * f, 0.01 + y * (j % 3 === 0 ? 0.88 : 1), -Math.sin(a) * 0.096 * r * f];
  })), { cap1: [0.004, 0.1, 0.002], paint: (_, j) => (j % 3 === 2 ? 1 : 0) }), ["rose", "blush"]);
  sprig(g, [0.012, 0.092, 0.004], 0.5, 3, 0.05);
  return g;
};

const bacon: Good = () => {
  const g = new THREE.Group(); tray(g);
  const zs = [-0.037, -0.028, -0.008, 0.004, 0.026, 0.037], nx = 7;
  const rasher = mold("rasher", () => Array.from({ length: nx }, (_, i) => {
    const x = -0.148 + (0.296 * i) / (nx - 1), y = 0.014 + Math.sin(i * 2 + 0.4) * 0.008, s = 1 + Math.sin(i * 1.9) * 0.06;
    return [...zs.map((z, j): V3 => [x, y + (j === 0 || j === 5 ? 0 : 0.006), z * s + (j === 2 || j === 3 ? Math.sin(i * 1.3) * 0.004 : 0)]), [x, y - 0.006, 0] as V3];
  }), { paint: (_, j) => (j >= 5 ? -1 : j === 0 || j === 2 ? 1 : 0) });
  for (let i = 0; i < 4; i++) cast(g, rasher, ["rose", "cream"], { at: [(i % 2 ? 1 : -1) * 0.004, 0.012 + i * 0.007, -0.074 + i * 0.049], rot: [0.2, (i - 1.5) * 0.045, 0] });
  return g;
};

const ham: Good = () => {
  const g = new THREE.Group(); tray(g);
  // a glazed joint with its cut face turned to the shopper, two slices in front of it
  const joint = sub(g, [-0.056, 0.068, -0.014], -0.95, 0.94);
  const s: [number, number][] = [[-0.118, 0.02], [-0.104, 0.044], [-0.07, 0.068], [-0.02, 0.08], [0.035, 0.078], [0.05, 0.074], [0.054, 0.07], [0.054, 0.058]];
  cast(joint, mold("ham", () => pipe(s.map(([x]) => [x, x < -0.05 ? -0.008 : 0, 0]), s.map(([, r]): P2 => [r, r * 0.86]), 12), { cap0: true, cap1: true, paint: (i, j) => (i >= 0 && i < 5 && j >= 7 && j <= 10 ? -1 : i < 5 ? 0 : i < 7 ? 1 : 2) }), ["apricot", "cream", "rose"], { rot: [0, 0, 0.28] });
  const face = sub(joint, [0, 0, 0]); face.rotation.set(0, 0, 0.28 - Math.PI / 2);
  cast(face, dome(0.017, 0.015, 0.006), ["cream"], { at: [-0.012, 0.0535, 0.004] });
  cast(joint, mold("hambone", () => pipe([[-0.1, -0.012, 0], [-0.142, -0.012, 0], [-0.15, -0.012, 0], [-0.166, -0.012, 0]], [0.013, 0.012, 0.021, 0.015], 6), { cap1: true, flip: true }), ["cream"], { rot: [0, 0, 0.28] });
  const line = () => oval(0.066, 0.055, 12);
  for (const [x, y, z, t] of [[0.07, 0.012, 0.058, 0.2], [0.1, 0.024, 0.036, -0.25]] as const)
    cast(g, mold("hamslice", () => [lift(inset(line(), 0.004), 0), lift(line(), 0.012), lift(inset(line(), 0.009), 0.018)], { cap1: [0, 0.019, 0], paint: (i) => (i < 2 ? 0 : 1) }), ["cream", "rose"], { at: [x, y, z], rot: [0.12, t, 0.1] });
  return g;
};

const chicken: Good = () => {
  const g = new THREE.Group(); tray(g);
  const c = sub(g, [0, 0.008, -0.012], 0, 1.04);
  const st: [number, number, number, number][] = [[-0.112, 0.026, 0.02, 0.05], [-0.095, 0.058, 0.042, 0.052], [-0.05, 0.084, 0.06, 0.06], [0.0, 0.086, 0.064, 0.064], [0.045, 0.07, 0.054, 0.058], [0.08, 0.042, 0.034, 0.048], [0.092, 0.018, 0.016, 0.044]];
  cast(c, mold("hen", () => st.map(([z, a, b, y]) => Array.from({ length: 12 }, (_, j): V3 => {
    const q = (TAU * j) / 12, x = Math.cos(q) * a, s = Math.sin(q), dip = s > 0 ? 1 - 0.14 * Math.exp(-((x / 0.02) ** 2)) : 0.92;
    return [x, Math.max(0.004, y + s * b * dip), z];
  })), { cap0: true, cap1: true, paint: (_, j) => (j >= 7 && j <= 10 ? -1 : 0) }), ["blush"]);
  for (const s of [-1, 1]) {
    cast(c, mold(`henleg${s}`, () => pipe([[s * 0.084, 0.05, -0.024], [s * 0.088, 0.053, 0.008], [s * 0.074, 0.061, 0.056], [s * 0.04, 0.073, 0.104], [s * 0.038, 0.074, 0.107], [s * 0.021, 0.078, 0.132], [s * 0.01, 0.08, 0.148]], [0.016, 0.036, 0.035, 0.016, 0.009, 0.013, 0.011], 7), { cap0: true, cap1: true, paint: (i) => (i < 0 ? -1 : i >= 3 ? 1 : 0) }), ["blush", "cream"]);
    cast(c, mold(`henwing${s}`, () => pipe([[s * 0.074, 0.062, -0.09], [s * 0.095, 0.058, -0.066], [s * 0.1, 0.044, -0.036], [s * 0.092, 0.034, -0.016]], [[0.01, 0.012], [0.019, 0.026], [0.017, 0.022], [0.007, 0.01]], 6), { cap0: true, cap1: true, paint: (i) => (i === 3 ? -1 : 0) }), ["blush"]);
  }
  sprig(g, [-0.13, 0.034, 0.088], 0.9, 3, 0.055); 
  return g;
};

const eggs: Good = () => {
  const g = new THREE.Group(), w = 0.17, d = 0.118;
  // base with a thick rolled lip, lid leaning open behind it
  cast(g, mold("eggbox", () => [lift(rr(w - 0.026, d - 0.026, 0.034, 3), 0), lift(rr(w - 0.004, d - 0.004, 0.045, 3), 0.044), lift(rr(w - 0.008, d - 0.008, 0.041, 3), 0.056), lift(rr(w - 0.028, d - 0.028, 0.026, 3), 0.034)], { cap1: true }), ["sage"]);
  const lid = sub(g, [0, 0.055, -d + 0.006]); lid.rotation.x = -1.92;
  cast(lid, mold("egglid", () => [lift(rr(w - 0.03, d - 0.03, 0.026, 3), 0.05), lift(rr(w - 0.012, d - 0.012, 0.036, 3), 0.002), lift(rr(w, d, 0.048, 3), 0.004), lift(rr(w - 0.02, d - 0.02, 0.04, 3), 0.058)], { cap0: true, cap1: true }), ["sage"], { at: [0, 0, d] });
  const egg = mold("egg", () => ([[0.04, 0], [0.041, 0.018], [0.03, 0.044]] as P2[]).map(([r, y]) => lift(oval(r, r, 10), y)), { cap1: [0, 0.061, 0] });
  const col: ColorName[] = ["cream", "apricot", "cream", "sand", "cream", "apricot"];
  for (let i = 0; i < 6; i++) cast(g, egg, [col[i]!], { at: [((i % 3) - 1) * 0.094, 0.036, i < 3 ? -0.045 : 0.045] });
  return g;
};

/* ------------------------------------------------------------------ seafood */
const FX = [-0.172, -0.158, -0.128, -0.085, -0.03, 0.04, 0.1, 0.15], FH = [0.012, 0.026, 0.045, 0.061, 0.067, 0.056, 0.035, 0.016], FT = [0.01, 0.02, 0.031, 0.038, 0.04, 0.033, 0.02, 0.009];
const lerpAt = (xs: number[], ys: number[], x: number) => { let i = 0; while (i < xs.length - 2 && x > xs[i + 1]!) i++; const k = Math.min(1, Math.max(0, (x - xs[i]!) / (xs[i + 1]! - xs[i]!))); return ys[i]! + (ys[i + 1]! - ys[i]!) * k; };
const flank = (x: number, z: number) => 0.03 + lerpAt(FX, FT, x) * Math.sqrt(Math.max(0, 1 - (z / lerpAt(FX, FH, x)) ** 2));
/** Whole fish lying on its side, nose to -X, back away from the shopper; 0.42 long, rests on y = 0. */
function wholeFish(p: THREE.Object3D, at: V3, turn = 0, scale = 1, back: ColorName = "denim", side: ColorName = "sky", belly: ColorName = "porcelain", tilt = 0) {
  const g = sub(p, at, turn, scale, tilt), q = 12;
  cast(g, mold("fish", () => FX.map((x, i) => Array.from({ length: q }, (_, j): V3 => { const a = (TAU * j) / q, s = Math.sin(a); return [x, 0.03 + s * FT[i]! * (s < 0 ? 0.72 : 1), -Math.cos(a) * FH[i]! + (i < 3 ? 0.006 - i * 0.002 : 0)]; })),
    { cap0: true, cap1: true, paint: (i, j) => (i === 7 || (i >= 0 && j >= 7 && j <= 10) ? -1 : j <= 2 || j >= 11 ? 0 : j === 3 ? 1 : 2) }), [back, side, belly]);
  cast(g, blade("ftail", () => loop([[0.138, -0.012], [0.182, -0.05], [0.226, -0.064], [0.216, -0.03], [0.198, 0.0], [0.216, 0.03], [0.226, 0.064], [0.182, 0.05], [0.138, 0.012]], 16), 0.008, [0.17, 0]), [back], { at: [0, 0.03, 0] });
  cast(g, blade("fdors", () => loop([[-0.07, -0.05], [-0.03, -0.092], [0.02, -0.088], [0.075, -0.034], [0, -0.04]], 9), 0.006, [0, -0.06]), [back], { at: [0, 0.031, 0] });
  cast(g, blade("fbel", () => loop([[-0.02, 0.05], [0.03, 0.082], [0.05, 0.074], [0.065, 0.036]], 7), 0.005, [0.03, 0.055]), [side], { at: [0, 0.028, 0] });
  cast(g, blade("fpec", () => loop([[-0.07, 0.012], [-0.045, -0.006], [-0.006, 0.006], [0.002, 0.026], [-0.035, 0.03]], 8), 0.005, [-0.035, 0.012]), [side], { at: [0, 0.073, 0.008], rot: [0.2, 0, 0.12] });
  cast(g, stroke("fgill", [[-0.098, -0.034, 0.001], [-0.084, -0.014, 0.0038], [-0.082, 0.012, 0.0038], [-0.098, 0.036, 0.001]], flank, 0.003), [back], { shadow: false });
  cast(g, spot(0.0135, 0.007, 8), ["cream"], { at: [-0.126, flank(-0.126, -0.01) - 0.0025, -0.01], rot: [-0.18, 0, 0.25], shadow: false });
  cast(g, spot(0.0082, 0.006, 7), ["ink"], { at: [-0.127, flank(-0.126, -0.01) + 0.0016, -0.01], rot: [-0.18, 0, 0.25], shadow: false });
  return g;
}
const fish: Good = () => {
  const g = new THREE.Group(); tray(g, "sky", 0.4, 0.26, 0.06);
  iceBed(g, "fishice", -0.172, 0.172, -0.103, 0.103, 0.03, () => 0.024, 0.055, 9, 0.03, (x, z) => Math.abs(z + x * 0.25) > 0.062);
  wholeFish(g, [-0.022, 0.022, 0.002], 0.24, 0.86); lemon(g, [0.128, 0.034, 0.066], 0.4, 0.25, 0.036);
  return g;
};

/** Curled prawn lying on its side, back outwards; about 0.12 across. */
function prawn(p: THREE.Object3D, at: V3, turn: number, scale = 1, tilt = 0) {
  const g = sub(p, at, turn, scale, tilt), n = 8, R = 0.037, rs = [0.007, 0.0205, 0.0245, 0.022, 0.0215, 0.0175, 0.0155, 0.0085];
  const path = rs.map((_, i): V3 => { const a = -0.5 + (i / (n - 1)) * 4.0, k = R * (1 - i * 0.012); return [Math.cos(a) * k, 0.022, -Math.sin(a) * k]; });
  cast(g, mold("prawn", () => pipe(path, rs, 6, 0), { cap0: true, cap1: true, paint: (i, j) => (i === 7 || (i >= 0 && (j === 4 || j === 3)) ? -1 : i < 1 || i >= 6 || i === 2 || i === 4 ? 1 : 0) }), ["apricot", "terracotta"]);
  const e = path[n - 1]!, t = -0.5 + 4.0 + Math.PI / 2;
  cast(g, blade("prawntail", () => loop([[0, -0.006], [0.02, -0.022], [0.04, -0.024], [0.034, 0], [0.04, 0.024], [0.02, 0.022], [0, 0.006]], 9), 0.005, [0.018, 0]), ["terracotta"], { at: [e[0], 0.022, e[2]], rot: [0, t, 0] });
  return g;
}
const shrimp: Good = () => {
  const g = new THREE.Group(); tray(g, "sky");
  for (const [x, y, z, t] of [[-0.092, 0.01, -0.044, 0.5], [0.008, 0.01, -0.05, 0.35], [0.106, 0.01, -0.044, 0.2], [-0.056, 0.022, 0.044, 0.6], [0.05, 0.022, 0.04, 0.4]] as const) prawn(g, [x, y, z], t, 1.06);
  return g;
};

/** Salmon fillet along X, thick back edge away from the shopper; rests on y = 0. */
function fillet(p: THREE.Object3D, at: V3, turn = 0, scale = 1, tilt = 0) {
  const g = sub(p, at, turn, scale, tilt), xs: number[] = [-0.142, -0.132];
  for (let i = 0; i < 5; i++) { const x = -0.1 + i * 0.047; xs.push(x, x + 0.009); }
  xs.push(0.128, 0.14);
  const wid = (x: number) => 0.036 + 0.044 * Math.sqrt(Math.max(0, 1 - ((x + 0.03) / 0.185) ** 2)), W = [-1, -0.93, -0.36, 0.32, 0.93, 1], H = [0.004, 0.034, 0.052, 0.044, 0.02, 0.004];
  cast(g, mold("fillet", () => xs.map((x, i) => {
    const e = i === 0 || i === xs.length - 1, k = e ? 0.72 : 1;
    return [...W.map((w, j): V3 => [x + (e ? 0 : -0.02 + Math.abs(w + 0.12) * 0.034), H[j]! * (e ? 0.6 : 1), w * wid(x) * k]), [x, 0, 0] as V3];
  }), { cap0: true, cap1: true, paint: (i, j) => (j >= 5 ? (j === 6 ? -1 : 2) : i > 0 && i < xs.length - 2 && i % 2 === 0 ? 1 : 0) }), ["terracotta", "cream", "sky"]);
  return g;
}
const salmon: Good = () => {
  const g = new THREE.Group(); tray(g, "sky");
  fillet(g, [0.0, 0.011, -0.012], 0.05, 1.06); lemon(g, [0.11, 0.026, 0.07], 0.2, 0.3, 0.036); sprig(g, [-0.13, 0.03, 0.08], 1.1, 3, 0.055);
  return g;
};

/** Crab with raised claws, facing the shopper; 0.33 wide, rests on y = 0. */
function crabBody(p: THREE.Object3D, at: V3, turn = 0, scale = 1, tilt = 0) {
  const g = sub(p, at, turn, scale, tilt);
  const shell = () => loop([[-0.092, -0.012], [-0.066, -0.052], [0, -0.066], [0.066, -0.052], [0.092, -0.012], [0.056, 0.04], [0, 0.05], [-0.056, 0.04]], 14);
  cast(g, mold("crab", () => [lift(inset(shell(), 0.014), 0.01), lift(shell(), 0.03), lift(inset(shell(), 0.014), 0.05), lift(inset(shell(), 0.034), 0.062)], { cap1: [0, 0.066, -0.006] }), ["terracotta"]);
  for (const [x, z, r] of [[0, -0.034, 0.009], [-0.03, -0.02, 0.007], [0.03, -0.02, 0.007]] as const) cast(g, spot(r, 0.004), ["apricot"], { at: [x, 0.0605, z], shadow: false });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) cast(g, mold(`crableg${s}${k}`, () => pipe([[s * 0.066, 0.026, -0.03 + k * 0.022], [s * (0.112 - k * 0.002), 0.046, -0.058 + k * 0.03], [s * (0.146 - k * 0.002), 0.026, -0.076 + k * 0.042], [s * (0.158 - k * 0.002), 0.003, -0.074 + k * 0.045]], [0.012, 0.0115, 0.0085, 0.003], 4, Math.PI / 4), { paint: (i, j) => (j === 2 ? -1 : 0) }), ["terracotta"]);
    cast(g, mold(`crabarm${s}`, () => pipe([[s * 0.06, 0.03, 0.022], [s * 0.108, 0.036, 0.048], [s * 0.114, 0.04, 0.066]], [0.012, 0.013, 0.012], 6), { cap0: true, cap1: true, paint: (i, j) => (i < 0 || i > 1 || j === 4 ? -1 : 0) }), ["terracotta"]);
    cast(g, mold(`crabclaw${s}`, () => pipe([[s * 0.114, 0.042, 0.056], [s * 0.118, 0.044, 0.074], [s * 0.112, 0.045, 0.096], [s * 0.092, 0.045, 0.118], [s * 0.064, 0.044, 0.124]], [[0.012, 0.012], [0.031, 0.024], [0.032, 0.025], [0.017, 0.016], [0.003, 0.004]], 7), { cap0: true, cap1: true, paint: (i, j) => (j === 5 ? -1 : i >= 3 ? 1 : 0) }), ["terracotta", "cream"]);
    cast(g, mold(`crabthumb${s}`, () => pipe([[s * 0.092, 0.042, 0.082], [s * 0.074, 0.042, 0.09], [s * 0.058, 0.042, 0.108]], [0.013, 0.011, 0.003], 5), { cap0: true, cap1: true }), ["terracotta"]);
    cast(g, mold("crabeye", () => ([[0.013, 0], [0.0105, 0.016]] as P2[]).map(([r, y]) => lift(oval(r, r, 8), y)), { cap1: [0, 0.021, 0] }), ["ink"], { at: [s * 0.026, 0.05, 0.03] });
  }
  return g;
}
const crab: Good = () => { const g = new THREE.Group(); tray(g, "sky"); crabBody(g, [0, 0.011, -0.012], 0, 0.98); return g; };

export const goodsChilled: Record<string, Good> = { steak, porkBelly, drumsticks, sausages, mince, bacon, ham, chicken, eggs, fish, salmon, shrimp, crab };

/* ------------------------------------------------------------------ sign pictures */
/** Fish for a round sign: 0.4 wide, centred, front to +Z. Reads best on denim, pine or terracotta. */
export const iconFish: Good = () => {
  const g = new THREE.Group(), f = sub(g, [0, 0, -0.018]); f.rotation.x = Math.PI / 2;
  const line = () => { const o = loop([[-0.2, 0.004], [-0.14, -0.07], [-0.04, -0.1], [0.06, -0.07], [0.112, -0.03], [0.168, -0.088], [0.202, -0.092], [0.186, 0], [0.202, 0.092], [0.168, 0.088], [0.112, 0.03], [0.06, 0.07], [-0.04, 0.1], [-0.14, 0.076]], 28); let k = 0; o.forEach((q, i) => { if (q[0] < o[k]![0]) k = i; }); return [...o.slice(k), ...o.slice(0, k)]; };
  cast(f, mold("icfish", () => [lift(line(), 0), lift(line(), 0.02), lift(inset(line(), 0.007), 0.029)], { cap1: [-0.02, 0.037, 0], paint: (_, j) => (j < 14 ? 1 : 0) }), ["sky", "porcelain"]);
  cast(f, stroke("icgill", [[-0.098, -0.06, 0.002], [-0.076, -0.03, 0.0075], [-0.076, 0.03, 0.0075], [-0.098, 0.06, 0.002]], 0.033, 0.006), ["denim"], { shadow: false });
  cast(f, blade("icfin", () => loop([[-0.04, 0.006], [0.0, -0.022], [0.052, -0.012], [0.04, 0.02], [0, 0.03]], 12), 0.008, [0.005, 0.002]), ["denim"], { at: [0, 0.036, 0], shadow: false });
  cast(f, dome(0.0155, 0.0155, 0.007, 12), ["ink"], { at: [-0.13, 0.031, -0.018], shadow: false });
  return g;
};
/** Steak for a round sign: 0.4 wide, centred, front to +Z. */
export const iconSteak: Good = () => {
  const g = new THREE.Group(), f = sub(g, [0, 0, -0.022]); f.rotation.x = Math.PI / 2; f.scale.set(1.5, 0.85, 1.5);
  steakCut(f, [0, 0, 0], 0.1);
  return g;
};

/* ------------------------------------------------------------------ the counter */
const HW = 2.79, HD = 0.565, CR = 0.3, BEND = -0.2, SLOPE = 0.2645, TILT = Math.atan(SLOPE), TOP = 0.86;
/** Height of the counter's rim: level over the staff worktop, falling towards the shopper. */
const rimY = (z: number) => { const d = z - BEND, b = 0.05; return TOP - SLOPE * (d <= -b ? 0 : d >= b ? d : ((d + b) ** 2) / (4 * b)); };
const bedY = (z: number) => TOP - 0.058 - SLOPE * (z - BEND);
const ringAt = (d: number, y: (z: number) => number, cs = 5, ez = [BEND - 0.04, BEND + 0.04]): V3[] => rr(HW - d, HD - d, CR - d, cs, ez).map(([x, z]) => [x, y(z), z]);

const flat = (w: number, h: number) => mold(`flat${w},${h}`, () => [[[-w / 2, 0, h / 2], [w / 2, 0, h / 2]], [[-w / 2, 0, -h / 2], [w / 2, 0, -h / 2]]], { open: true, up: true });
/** Light price card, front to +Z, leaning back by `lean`. */
function card(p: THREE.Object3D, at: V3, c: ColorName, lean = 0.2, scale = 1) {
  const g = sub(p, at, 0, scale, Math.PI / 2 - lean);
  cast(g, mold("card", () => [lift(rr(0.08, 0.041, 0.014, 1), 0.01)], { cap0: true, cap1: true, flat: true }), ["cream"], { shadow: false });
  cast(g, flat(0.034, 0.058), [c], { at: [-0.05, 0.0125, 0], shadow: false });
  cast(g, flat(0.066, 0.016), ["ink"], { at: [0.021, 0.0125, -0.01], shadow: false });
  cast(g, flat(0.044, 0.008), ["ink"], { at: [0.01, 0.0125, 0.015], shadow: false });
}
/** Frilled green divider along Z. */
const frill = (len: number) => mold(`frill${len}`, () => { const n = Math.round(len / 0.062); return Array.from({ length: n + 1 }, (_, i): V3[] => { const z = -len / 2 + (len * i) / n, s = i % 2 ? 1 : -1; return [[-0.03 - s * 0.008, 0.004, z], [-0.012 + s * 0.012, 0.05 + s * 0.006, z], [0.012 + s * 0.012, 0.05 - s * 0.004, z], [0.03 - s * 0.008, 0.004, z]]; }); }, { open: true, up: true });

function deliScale(p: THREE.Object3D, at: V3, turn: number) {
  const g = sub(p, at, turn);
  cast(g, soft(0.27, 0.06, 0.22, 0.05, 0.018), ["denim"]);
  put(g, cyl(0.035, 0.045, 0.022, 8, true), mat("steel", "metal"), { at: [0, 0.07, 0.01] });
  cast(g, mold("pan", () => [lift(oval(0.09, 0.075, 14), 0), lift(oval(0.135, 0.111, 14), 0.018), lift(oval(0.118, 0.094, 14), 0.013)], { cap1: [0, 0.009, 0] }), [["steel", "metal"]], { at: [0, 0.08, 0.01] });
  rod(g, [0, 0.03, -0.085], [0, 0.2, -0.085], 0.012, mat("steel", "metal"), 6);
  for (const s of [0, Math.PI]) { // one reading for the shopper, one for the staff
    const h = sub(g, [0, 0.215, -0.085], s);
    if (!s) cast(h, block(0.17, 0.05, 0.085, 0.022, 0.01, 1), ["denim"], { at: [0, 0, -0.025], rot: [Math.PI / 2, 0, 0] });
    cast(h, flat(0.13, 0.048), ["ink"], { at: [0, 0, 0.0265], rot: [Math.PI / 2, 0, 0], shadow: false });
    cast(h, flat(0.066, 0.016), [["glowWarm", "glow"]], { at: [0.018, 0, 0.0285], rot: [Math.PI / 2, 0, 0], shadow: false });
  }
}
function choppingBoard(p: THREE.Object3D, at: V3, turn: number) {
  const g = sub(p, at, turn);
  cast(g, soft(0.46, 0.03, 0.25, 0.045, 0.01), ["walnut"]);
  cast(g, spot(0.016, 0.0015, 8), ["oak"], { at: [0.195, 0.03, 0], shadow: false });
  const c = sub(g, [-0.03, 0.03, 0.01], 0.5);
  cast(c, mold("cleaver", () => { const o = rr(0.092, 0.05, 0.016, 2); return [lift(o, 0), lift(o, 0.01), lift(inset(o, 0.004), 0.013)]; }, { cap1: true }), [["steel", "metal"]]);
  cast(c, spot(0.0085, 0.001, 7), ["walnut"], { at: [-0.07, 0.0128, -0.028], shadow: false });
  cast(c, mold("cleaverh", () => pipe([[0.088, 0.013, -0.024], [0.1, 0.013, -0.024], [0.19, 0.013, -0.019], [0.206, 0.013, -0.018]], [0.009, 0.0135, 0.0155, 0.009], 6), { cap0: true, cap1: true }), ["oak"]);
}
/** Butcher's paper on a roll. */
function paperRoll(p: THREE.Object3D, at: V3) {
  const g = sub(p, at);
  put(g, cyl(0.055, 0.055, 0.3, 14), mat("cream", "satin"), { at: [0, 0.075, 0], rot: [0, 0, Math.PI / 2] });
  for (const s of [-1, 1]) cast(g, block(0.024, 0.11, 0.1, 0.01, 0.006, 1), ["walnut"], { at: [s * 0.166, 0, 0] });
  cast(g, mold("sheet", () => [[[-0.14, 0.075, 0.056], [0.14, 0.075, 0.056]], [[-0.14, 0.03, 0.06], [0.14, 0.03, 0.06]], [[-0.14, 0.006, 0.085], [0.14, 0.006, 0.085]], [[-0.14, 0.004, 0.13], [0.14, 0.004, 0.13]]], { open: true, up: true }), ["cream"]);
}
function sauceJar(p: THREE.Object3D, at: V3, c: ColorName) {
  const g = sub(p, at);
  cast(g, mold("jar", () => ([[0.04, 0], [0.042, 0.056], [0.03, 0.072], [0.034, 0.074], [0.032, 0.096]] as P2[]).map(([r, y]) => lift(oval(r, r, 8), y)), { cap1: true, paint: (i) => (i >= 2 ? 1 : 0) }), [c, "cream"]);
}

/** Small round pot with a tuft of parsley. */
function herbPot(p: THREE.Object3D, at: V3, c: ColorName, turn: number) {
  const g = sub(p, at, turn);
  cast(g, mold("herbpot", () => ([[0.05, 0], [0.066, 0.075], [0.074, 0.078], [0.073, 0.1], [0.06, 0.098]] as P2[]).map(([r, y]) => lift(oval(r, r, 11), y))), [c]);
  cast(g, mold("herbtop", () => [lift(oval(0.062, 0.062, 11), 0.088)], { cap1: [0, 0.135, 0] }), ["leafDark"], { shadow: false });
  for (let i = 0; i < 8; i++) { const a = i * 2.4, up = 0.35 + (i % 3) * 0.38; cast(sub(g, [Math.sin(a) * 0.018, 0.1, Math.cos(a) * 0.018], a), leafSkin(0.115, 0.08), [i % 3 ? "leaf" : "leafDark"], { rot: [-up, 0, 0] }); }
}
/** Slatted box heaped with lemons. */
function lemonCrate(p: THREE.Object3D, at: V3) {
  const g = sub(p, at), w = 0.36, d = 0.19;
  cast(g, block(w - 0.03, 0.07, d - 0.03, 0.01, 0.004, 1), ["walnut"], { shadow: false });
  for (const y of [0.004, 0.056]) { for (const s of [-1, 1]) cast(g, block(w, 0.042, 0.014, 0.005, 0.004, 1), ["honey"], { at: [0, y, s * (d / 2 - 0.007)] }); for (const s of [-1, 1]) cast(g, block(0.014, 0.042, d - 0.02, 0.005, 0.004, 1), ["honey"], { at: [s * (w / 2 - 0.007), y, 0] }); }
  const fruit = mold("lemonfruit", () => pipe([[-0.056, 0, 0], [-0.034, 0, 0], [0, 0, 0], [0.034, 0, 0], [0.056, 0, 0]], [0.01, 0.029, 0.039, 0.029, 0.01], 6), { cap0: true, cap1: true });
  for (const [x, y, z, t] of [[-0.115, 0.095, 0.035, 0.4], [-0.025, 0.095, 0.045, -0.3], [0.07, 0.095, 0.035, 0.6], [0.125, 0.095, -0.03, 1.4], [-0.07, 0.095, -0.045, -0.7], [0.03, 0.095, -0.045, 0.2], [-0.03, 0.14, 0, 0.9], [0.055, 0.138, 0, -0.5]] as const) cast(g, fruit, ["butter"], { at: [x, y, z], rot: [0, t, 0] });
}

/** Trays the game hands to a shopper; the counter leaves these places empty. `tilt` follows the sloping bed: set(parent, good, at, 0, 1, tilt). */
export const chilledPicks: { good: string; at: V3; tilt: number }[] = [
  { good: "steak", at: [-1.577, bedY(0.322) + 0.006, 0.322], tilt: TILT },
  { good: "drumsticks", at: [-1.143, bedY(0.322) + 0.006, 0.322], tilt: TILT },
  { good: "salmon", at: [1.5, bedY(0.322) + 0.046, 0.322], tilt: TILT },
];

export function buildChilledCase(): Piece { return run(caseSlices()); }
/** The same in slices. */
export function* caseSlices(): Generator<void, Piece> {
  const g = new THREE.Group();
  const kick = (y: number) => () => y, on = (d: number) => (z: number) => rimY(z) + d;
  // plinth, body with its band and brass bead, rolled rim, inner wall
  cast(g, mold("kick", () => [ringAt(0.1, kick(0)), ringAt(0.1, kick(0.1))]), ["ink"]);
  cast(g, mold("body", () => [
    ringAt(0.05, kick(0.085)), ringAt(0.018, kick(0.135)), ringAt(0.008, on(-0.178)), ringAt(-0.002, on(-0.163)), ringAt(0.008, on(-0.148)),
    ringAt(0.008, on(-0.05)), ringAt(-0.001, on(-0.036)), ringAt(0.012, on(-0.002)), ringAt(0.05, on(0)), ringAt(0.064, on(-0.09))],
    { paint: (i) => (i < 2 ? 3 : i === 2 || i === 3 ? 1 : i === 4 ? 2 : 0) }), ["porcelain", ["brass", "metal"], "denim", "sky"]);
  // a painted sea along the foot: deep blue waves with a line of foam
  const sea = (d: number): P2[] => { // rounded outline cut into many equal pieces
    const c = CR - d, a = HW - d - c, b = HD - d - c, q = (c * Math.PI) / 2, len = 4 * (a + b + q), n = 135, out: P2[] = [];
    for (let i = 0; i < n; i++) { let s = (i / n) * len; const side: [number, number, number, number][] = [[2 * b, 0, 1, 0], [2 * a, 1, 2, 1], [2 * b, 2, 3, 2], [2 * a, 3, 0, 3]];
      for (const [l, , , k] of side) { const cx = [a, a, -a, -a][k]!, cz = [b, -b, -b, b][k]!, t = k * (Math.PI / 2);
        if (s <= l) { const f = s / l; out.push(k === 0 ? [a + c, b - 2 * b * f] : k === 1 ? [a - 2 * a * f, -b - c] : k === 2 ? [-a - c, -b + 2 * b * f] : [-a + 2 * a * f, b + c]); break; } s -= l;
        if (s <= q) { const u = t + (s / q) * (Math.PI / 2), nx = [a, -a, -a, a][k]!, nz = [-b, -b, b, b][k]!; void cx; void cz; out.push([nx + Math.cos(u) * c, nz - Math.sin(u) * c]); break; } s -= q; } }
    return out; };
  const swell = (y: number, amp: number, d: number): V3[] => sea(d).map(([x, z], i) => [x, y + amp * Math.sin((i / 135) * TAU * 15), z]);
  cast(g, mold("sea", () => [swell(0.128, 0, 0.01), swell(0.222, 0.03, 0.006), swell(0.25, 0.03, 0.005)], { paint: (i) => i }), ["denim", "porcelain"], { shadow: false });
  yield;
  // staff worktop, riser, sloping bed
  const back = (d: number): P2[] => [...arc(HW - CR, -(HD - CR), CR - d, 0, Math.PI / 2, 5), ...arc(-(HW - CR), -(HD - CR), CR - d, Math.PI / 2, Math.PI, 5)];
  cast(g, mold("worktop", () => { const e: P2[] = [[-(HW - 0.058), BEND + 0.006], [HW - 0.058, BEND + 0.006]]; return [lift([...e, ...back(0.058)], TOP - 0.01), lift(inset([...e, ...back(0.058)], 0.004), TOP + 0.004)]; }, { cap1: true }), ["oak"]);
  cast(g, mold("riser", () => [[[-HW + 0.06, bedY(BEND) - 0.02, BEND], [HW - 0.06, bedY(BEND) - 0.02, BEND]], [[-HW + 0.06, TOP, BEND], [HW - 0.06, TOP, BEND]]], { open: true }), ["porcelain"], { shadow: false });
  cast(g, mold("bed", () => [lift([[HW - 0.062, BEND], [-(HW - 0.062), BEND], ...arc(-(HW - CR), HD - CR, CR - 0.062, Math.PI, Math.PI * 1.5, 5), ...arc(HW - CR, HD - CR, CR - 0.062, Math.PI * 1.5, TAU, 5)], (_, z) => bedY(z))], { cap1: true, up: true }), ["sky"], { shadow: false });

  yield;
  // meat: two tidy rows
  const col = (i: number) => -2.443 + i * 0.4333, rows: [number, (Good | null)[]][] = [[-0.008, [ham, steak, sausages, chicken, porkBelly, steak]], [0.322, [mince, bacon, null, null, bacon, porkBelly]]];
  for (const [z, r] of rows) r.forEach((f, i) => { if (!f) return; const o = f(); o.position.set(col(i), bedY(z) + 0.006, z); o.rotation.x = TILT; g.add(o); });
  cast(g, frill(0.68), ["leaf"], { at: [-0.045, bedY(0.15) + 0.002, 0.15], rot: [TILT, 0, 0] });

  yield;
  // seafood on crushed ice
  const ix0 = -0.01, ix1 = HW - 0.07, iz1 = HD - 0.07, ice = (x: number, z: number) => bedY(z) + 0.03 + 0.012 * Math.sin(x * 3.1 + 1) * Math.sin(z * 7), on2 = (x: number, z: number, d = 0): V3 => [x, ice(x, z) + d, z];
  const busy: [number, number, number, number][] = [[0.72, 0.12, 0.62, 0.24], [1.5, 0.322, 0.2, 0.15], [1.52, 0, 0.18, 0.1], [2.18, -0.02, 0.3, 0.12], [2.16, 0.31, 0.3, 0.12]];
  iceBed(g, "caseice", ix0, ix1, BEND + 0.005, iz1, CR - 0.07, ice, 0.118, 20, 0.056, (x, z) => (x < ix1 - 0.2 || z < 0.28) && !busy.some(([a, b, w, d]) => Math.abs(x - a) < w && Math.abs(z - b) < d));
  yield;
  const kinds: [ColorName, ColorName][] = [["denim", "sky"], ["denim", "sky"], ["rose", "blush"], ["rose", "blush"]];
  kinds.forEach(([a, b], i) => wholeFish(g, on2(0.33 + i * 0.27, 0.165, 0.004), 0.95, 1.4, a, b, "porcelain", TILT));
  crabBody(g, on2(1.5, -0.01, 0.012), 0, 1.12, TILT);
  fillet(g, on2(2.02, -0.02, 0.014), 0.5, 1.02, TILT); fillet(g, on2(2.33, -0.02, 0.014), 0.5, 1.02, TILT);
  for (let i = 0; i < 5; i++) prawn(g, on2(1.88 + i * 0.128 - (i % 2) * 0.01, 0.27 + (i % 2) * 0.11, 0.008), 0.5 - i * 0.06, 1.2, TILT);
  lemon(g, on2(1.24, 0.38, 0.03), 0.3, TILT + 0.1, 0.05); lemon(g, on2(1.2, 0.31, 0.022), 0.9, TILT - 0.1, 0.05);
  sprig(g, on2(0.15, -0.1, 0.03), 0.8, 3, 0.1, "leaf", TILT); sprig(g, on2(1.27, -0.1, 0.03), -0.4, 3, 0.1, "leaf", TILT); sprig(g, on2(2.55, -0.08, 0.03), -0.8, 3, 0.09, "leaf", TILT);

  yield;
  // bent glass around the front and both ends: opens outwards like a tulip and sinks into the rim beside the worktop
  const bow: P2[] = [[0.036, 0], [0.034, 0.06], [0.022, 0.125], [0, 0.175]], ez = [0.17, 0.05, -0.07, -0.16];
  const k = (z: number) => Math.sin((Math.min(1, Math.max(0, (z + 0.16) / 0.42)) * Math.PI) / 2);
  const pane = (d: number, h: number): V3[] => {
    const r = ringAt(d, rimY, 4, ez), low = ringAt(0.036, rimY, 4, ez), c = 5 + ez.length;
    const v = r.map((p, i): V3 => { const q = low[i]!, t = k(q[2]); return [q[0] + (p[0] - q[0]) * t, rimY(q[2]) + h * t, q[2] + (p[2] - q[2]) * t]; });
    return [...v.slice(v.length - c), ...v.slice(0, c)];
  };
  for (const flip of [false, true]) cast(g, mold(`pane${flip}`, () => bow.map(([d, h]) => pane(d, h)), { open: true, flip }), [["glass", "glass"]], { shadow: false });
  const rail = pane(0, 0.175);
  cast(g, mold("rail", () => pipe(rail, rail.map(() => 0.01), 5, 0.3)), [["steel", "metal"]]);
  for (const x of [-0.93, 0.93]) cast(g, mold(`joint${x}`, () => pipe(bow.map(([d, h]): V3 => [x, rimY(HD - d) + h, HD - d]), [0.007, 0.007, 0.007, 0.007], 4)), [["steel", "metal"]]);

  yield;
  // shelf over the worktop on brass posts, with a light under its front edge: trays on the left, herbs in the middle, lemons and jars on the right
  const sz = -0.44, sy = 1.15, st = sy + 0.036, br: Paint = ["brass", "metal"];
  for (const x of [-2.3, -0.77, 0.77, 2.3]) {
    cast(g, mold("post", () => pipe([[0, 0, 0], [0, sy - TOP + 0.005, 0]], [0.016, 0.016], 7)), [br], { at: [x, TOP, sz] });
    cast(g, mold("foot", () => [lift(oval(0.036, 0.036, 10), 0), lift(oval(0.034, 0.034, 10), 0.012), lift(oval(0.017, 0.017, 10), 0.018)]), [br], { at: [x, TOP + 0.003, sz], shadow: false });
  }
  cast(g, block(5.0, 0.036, 0.22, 0.09, 0.012, 3), ["oak"], { at: [0, sy, sz] });
  cast(g, flat(4.7, 0.03), [["glowWarm", "glow"]], { at: [0, sy - 0.004, sz + 0.09], rot: [2.5, 0, 0], shadow: false });
  for (let i = 0; i < 4; i++) tray(sub(g, [-1.98 + (i % 2) * 0.008, st + i * 0.022, sz]), i % 2 ? "cream" : "porcelain", 0.32, 0.2, 0.05);
  for (let i = 0; i < 3; i++) cast(g, soft(0.24 - i * 0.012, 0.03, 0.17, 0.02, 0.008), [i % 2 ? "cream" : "sand"], { at: [-1.56, st + i * 0.03, sz], rot: [0, (i - 1) * 0.06, 0] });
  for (const [i, x] of [-0.3, 0, 0.3].entries()) herbPot(g, [x, st, sz], i === 1 ? "terracotta" : "cream", i * 1.3);
  lemonCrate(g, [1.36, st, sz]);
  for (const [x, c] of [[1.8, "terracotta"], [1.94, "butter"], [2.08, "leaf"]] as const) sauceJar(g, [x, st, sz], c);

  yield;
  // the staff side
  choppingBoard(g, [0, TOP + 0.004, -0.37], Math.PI + 0.06); deliScale(g, [0.62, TOP + 0.004, -0.36], 0.08); paperRoll(g, [-1.5, TOP + 0.004, -0.38]);

  // price cards: on the band in front, on the riser behind
  [col(0), col(1), col(2), col(3), col(4), col(5), 0.45, 0.98, 1.5, 2.16].forEach((x, i) => card(g, [x, rimY(HD) - 0.1, HD - 0.008], i < 6 ? "terracotta" : "sky", 0.12));
  [col(0), col(1), col(2), col(3), col(4), col(5), 0.72, 1.5, 2.18].forEach((x, i) => card(g, [x, TOP + 0.012, BEND + 0.012], i < 6 ? "terracotta" : "sky", 0.35, 0.92));

  // pictures on the front: steak on the meat side, fish on the seafood side
  for (const [x, c, icon] of [[-0.42, "terracotta", iconSteak], [0.42, "denim", iconFish]] as const) {
    const m = sub(g, [x, 0.29, HD - 0.022]);
    cast(m, mold("medal", () => [lift(oval(0.145, 0.145, 16), 0.004), lift(oval(0.141, 0.141, 16), 0.017), lift(oval(0.126, 0.126, 16), 0.017)], { cap1: true, paint: (i) => (i < 2 ? 0 : 1) }), [["brass", "metal"], c], { rot: [Math.PI / 2, 0, 0], shadow: false });
    const o = icon(); o.scale.set(0.5, 0.5, 0.45); o.position.z = 0.022; m.add(o);
  }

  fold(g);
  const front = HD + 0.01 + 0.4, wait = HD + 0.01 + 0.55;
  return piece("chilledCase", g, {
    label: "肉類海鮮區", footprint: [5.6, 1.15], height: 1.3, mount: "floor",
    anchors: [
      { name: "use-left", at: [-1.36, 0, front], facing: Math.PI, pose: "stand", approach: [-1.36, wait] },
      { name: "use-right", at: [1.5, 0, front], facing: Math.PI, pose: "stand", approach: [1.5, wait] },
      { name: "staff", at: [0, 0, -front], facing: 0, pose: "stand", approach: [0, -wait] },
    ],
  });
}

/* ------------------------------------------------------------------ ice bucket */
function bottle(p: THREE.Object3D, at: V3, rot: V3, c: ColorName, band: ColorName) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.set(...rot); p.add(g);
  cast(g, mold("bottle", () => ([[0.036, 0], [0.042, 0.012], [0.042, 0.06], [0.042, 0.13], [0.034, 0.165], [0.016, 0.2], [0.0145, 0.24], [0.019, 0.243], [0.019, 0.262], [0.015, 0.267]] as P2[]).map(([r, y]) => lift(oval(r, r, 10), y)), { cap1: true, paint: (i) => (i === 2 ? 1 : i >= 6 ? 2 : 0) }), [[c, "gloss"], band, "butter"]);
}
export function buildIceBucket(): Piece {
  const g = new THREE.Group();
  // stand: ring, four splayed legs, low cross
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), d = Math.sin(a);
    cast(g, mold(`bleg${i}`, () => pipe([[c * 0.33, 0, d * 0.33], [c * 0.325, 0.03, d * 0.325], [c * 0.27, 0.38, d * 0.27], [c * 0.262, 0.42, d * 0.262]], [0.019, 0.022, 0.028, 0.024], 8), { cap1: true, flip: true }), ["oak"]);
    if (i < 2) rod(g, [c * 0.3, 0.16, d * 0.3], [-c * 0.3, 0.16, -d * 0.3], 0.013, mat("oak", "satin"), 6); }
  const ring = (r: number, y: number, n = 28) => lift(oval(r, r, n), y);
  cast(g, mold("bring", () => [ring(0.255, 0.33), ring(0.3, 0.335), ring(0.306, 0.352), ring(0.3, 0.369), ring(0.262, 0.374)]), ["oak"]);
  cast(g, mold("tub", () => [ring(0.2, 0.3), ring(0.235, 0.31), ring(0.25, 0.34), ring(0.283, 0.5), ring(0.297, 0.56), ring(0.313, 0.625), ring(0.33, 0.628), ring(0.338, 0.643), ring(0.33, 0.658), ring(0.31, 0.656), ring(0.298, 0.6)], { cap0: true, paint: (i) => (i === 3 ? 1 : i >= 5 && i <= 8 ? 2 : 0) }), ["porcelain", "denim", ["brass", "metal"]]);
  for (const s of [-1, 1]) cast(g, mold(`bhand${s}`, () => pipe([[s * 0.29, 0.53, -0.06], [s * 0.325, 0.532, -0.056], [s * 0.342, 0.534, -0.03], [s * 0.342, 0.534, 0.03], [s * 0.325, 0.532, 0.056], [s * 0.29, 0.53, 0.06]], [0.009, 0.01, 0.01, 0.01, 0.01, 0.009], 6), { flip: s > 0 }), [["brass", "metal"]]);
  // ice heaped in the middle
  const R = rng(9), dy = (r: number) => 0.632 + 0.05 * (1 - (r / 0.3) ** 2);
  cast(g, mold("tubice", () => [0.302, 0.22, 0.13, 0.05].map((r, k) => Array.from({ length: 14 }, (_, j): V3 => { const a = (TAU * (j + (k % 2) * 0.5)) / 14, q = r + (k ? (R() - 0.5) * 0.04 : 0); return [Math.cos(a) * q, dy(q) + (k ? (R() - 0.4) * 0.03 : -0.01), -Math.sin(a) * q]; })), { cap1: true, flat: true, paint: (i, j, h) => [1, 0, 1, 2, 1, 0, 2][(i * 5 + j * 3 + h * 4) % 7]! }), ["porcelain", "glowCool", "sky"]);
  for (let i = 0; i < 20; i++) { const a = i * 2.4, q = 0.06 + 0.2 * Math.sqrt(i / 20); cast(g, chip(i % 4), [i % 4 ? "porcelain" : "glowCool"], { at: [Math.cos(a) * q, dy(q) + 0.018, -Math.sin(a) * q], rot: [R() - 0.5, R() * 3, R() - 0.5], scale: 0.026 + R() * 0.012 }); }
  for (const [x, z, rx, rz, c, b] of [[-0.14, -0.1, -0.22, 0.24, "pine", "cream"], [0.0, -0.16, -0.32, -0.04, "terracotta", "cream"], [0.14, -0.08, -0.2, -0.3, "denim", "cream"], [-0.17, 0.07, 0.24, 0.36, "apricot", "cream"]] as const)
    bottle(g, [x, 0.585, z], [rx, 0, rz], c, b);
  // scoop resting in the ice, handle up
  const s = sub(g, [0.03, 0.755, 0.1], -0.55, 1.35); s.rotation.z = 0.12;
  for (const flip of [false, true]) cast(s, mold(`scoop${flip}`, () => [-0.1, -0.06, 0.02, 0.05].map((x, i) => Array.from({ length: 9 }, (_, j): V3 => { const a = Math.PI + (Math.PI * j) / 8, q = i === 3 ? 0.012 : 0.05 - (i === 0 ? 0.006 : 0); return [x - (i === 0 ? Math.abs(Math.cos(a)) * -0.02 : 0), Math.sin(a) * q * 0.9, Math.cos(a) * q]; })), { open: true, flip }), [["steel", "metal"]]);
  cast(s, mold("scooph", () => pipe([[0.045, -0.012, 0], [0.07, -0.004, 0], [0.13, 0.004, 0], [0.16, 0.006, 0], [0.168, 0.006, 0]], [0.009, 0.013, 0.013, 0.017, 0.01], 8), { cap0: true, cap1: true }), ["walnut"]);
  fold(g);
  return piece("iceBucket", g, { label: "冰桶", footprint: [0.7, 0.7], height: 0.88, mount: "floor", anchors: [{ name: "use", at: [0, 0, 0.72], facing: Math.PI, pose: "stand", approach: [0, 0.9] }] });
}

/** All products on a low board, three times life size, for judging them one by one. */
export function buildChilledGoods(): THREE.Group {
  const g = new THREE.Group(), n = Object.values(goodsChilled);
  cast(g, block(7, 0.2, 4.4, 0.2, 0.03, 4), ["sky"]);
  n.forEach((f, i) => { const o = f(); o.scale.setScalar(3); o.position.set((i % 5) * 1.32 - 2.64, 0.2, Math.floor(i / 5) * 1.3 - 1.35); g.add(o); });
  return g;
}
