/* Bakery corner of the supermarket: breads, donuts, cakes, the bread wall and the bread table.
   three.js only. Shapes are lofted from rings, so crusts stay round with few triangles. */
import * as THREE from "three";
import { mat, put, sph, lathe, torus, piece, type ColorName, type Finish, type Piece } from "../shared/kit";
import { fold, run, rng, rod, set, type V3, type Good } from "./bits";

/* ------------------------------------------------------------------ shape helpers */
const store = new Map<string, THREE.BufferGeometry>();
const once = (k: string, f: () => THREE.BufferGeometry) => {
  let g = store.get(k);
  if (!g) store.set(k, (g = f()));
  return g;
};
const TAU = Math.PI * 2;
const V = (p: V3) => new THREE.Vector3(...p);

/** Skin over rows of points. Equal points are welded, so the skin is smooth; use two skins for a crisp edge. */
function surf(rows: V3[][], wrap: boolean, face: "out" | "in" | "up" | "raw" | "flip" = "out"): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], ids = new Map<string, number>();
  const id = (p: V3) => {
    const k = p.map((v) => Math.round(v * 2e5)).join();
    let i = ids.get(k);
    if (i === undefined) { i = pos.length / 3; ids.set(k, i); pos.push(...p); }
    return i;
  };
  const tri = (a: number, b: number, c: number) => { if (a !== b && b !== c && a !== c) idx.push(a, b, c); };
  const n = rows[0]!.length;
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < (wrap ? n : n - 1); i++) {
    const j = (i + 1) % n, a = id(rows[r]![i]!), b = id(rows[r]![j]!), c = id(rows[r + 1]![j]!), d = id(rows[r + 1]![i]!);
    tri(a, b, c); tri(a, c, d);
  }
  const m = new THREE.Vector3(), cnt = pos.length / 3;
  for (let i = 0; i < cnt; i++) m.add(new THREE.Vector3().fromArray(pos, i * 3));
  m.divideScalar(cnt);
  let s = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    A.fromArray(pos, idx[i]! * 3); B.fromArray(pos, idx[i + 1]! * 3); D.fromArray(pos, idx[i + 2]! * 3);
    const nn = B.clone().sub(A).cross(D.clone().sub(A));
    s += face === "up" ? nn.y : nn.dot(A.clone().sub(m));
  }
  if (face === "raw" ? false : face === "flip" ? true : face === "in" ? s > 0 : s < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]!; idx[i + 1] = idx[i + 2]!; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(cnt * 2), 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const dot = (p: V3, n: number): V3[] => Array.from({ length: n }, () => p);
/** Horizontal ring: superellipse with half sizes a (x) and b (z); e = 2 is an ellipse, 4 a soft rectangle. */
const ring = (a: number, b: number, y: number, n: number, e = 2, wob: (t: number) => number = () => 1): V3[] =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / n) * TAU, c = Math.cos(t), s = Math.sin(t), w = wob(t);
    return [a * w * Math.sign(c) * Math.abs(c) ** (2 / e), y, b * w * Math.sign(s) * Math.abs(s) ** (2 / e)];
  });

/** Round body along a path: rad(t) gives [half width, half height]; ends close in a point. */
function rope(pts: V3[], rad: (t: number) => [number, number], n: number, sides: number, round = 0.5): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map(V)), rows: V3[][] = [], Y = new THREE.Vector3(0, 1, 0);
  const at = (t: number, k: number): V3[] => {
    const p = c.getPointAt(t), T = c.getTangentAt(t), sd = new THREE.Vector3().crossVectors(T, Y).normalize(), up = new THREE.Vector3().crossVectors(sd, T);
    const [w, h] = rad(t);
    return Array.from({ length: sides }, (_, i) => {
      const a = ((i + 0.5) / sides) * TAU, q = p.clone().addScaledVector(sd, Math.cos(a) * w * k).addScaledVector(up, Math.sin(a) * h * k);
      return [q.x, q.y, q.z] as V3;
    });
  };
  const end = (t: number, dir: number): V3 => { const p = c.getPointAt(t), T = c.getTangentAt(t); return p.addScaledVector(T, dir * rad(t)[1] * round).toArray() as V3; };
  rows.push(dot(end(0, -1), sides));
  for (let i = 0; i <= n; i++) rows.push(at(i / n, 1));
  rows.push(dot(end(1, 1), sides));
  return surf(rows, true);
}

/** Box with soft edges for 44 triangles: small trim, slats, tags. Centred. */
const cbox = (w: number, h: number, d: number, r = 0.012) => once(`cb${[w, h, d, r]}`, () => {
  const H = [w / 2, h / 2, d / 2], q = Math.min(r, ...H.map((v) => v * 0.98)), pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const id = new Map<string, number>();
  const v = (ax: number, s: number[]) => {
    const k = ax + s.join(); let i = id.get(k);
    if (i === undefined) {
      i = pos.length / 3; id.set(k, i);
      for (let a = 0; a < 3; a++) { pos.push(s[a]! * (a === ax ? H[a]! : H[a]! - q)); nor.push(a === ax ? s[a]! : 0); }
    }
    return i;
  };
  const tri = (a: number, b: number, c: number) => {
    const P = (i: number) => new THREE.Vector3().fromArray(pos, i * 3), n = P(b).sub(P(a)).cross(P(c).sub(P(a)));
    if (n.dot(P(a).add(P(b)).add(P(c))) >= 0) idx.push(a, b, c); else idx.push(a, c, b);
  };
  const quad = (a: number, b: number, c: number, e: number) => { tri(a, b, c); tri(a, c, e); };
  for (let ax = 0; ax < 3; ax++) {
    const u = (ax + 1) % 3, t = (ax + 2) % 3;
    for (const s of [-1, 1]) {
      const S = (i: number, j: number) => { const o = [0, 0, 0]; o[ax] = s; o[u] = i; o[t] = j; return o; };
      quad(v(ax, S(-1, -1)), v(ax, S(1, -1)), v(ax, S(1, 1)), v(ax, S(-1, 1)));
      for (const i of [-1, 1]) { const a = S(i, -1), b = S(i, 1); quad(v(ax, a), v(ax, b), v(u, b), v(u, a)); }
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(v(0, [x, y, z]), v(1, [x, y, z]), v(2, [x, y, z]));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
  return g;
});

type P2 = [number, number];
/** Rounded rectangle outline, counter-clockwise. */
const rr = (w: number, h: number, r: number, n = 4, cx = 0, cy = 0): P2[] => {
  const o: P2[] = [];
  ([[1, -1, -0.5], [1, 1, 0], [-1, 1, 0.5], [-1, -1, 1]] as const).forEach(([sx, sy, a]) => {
    for (let i = 0; i <= n; i++) { const t = (a + (i / n) * 0.5) * Math.PI; o.push([cx + sx * (w / 2 - r) + Math.cos(t) * r, cy + sy * (h / 2 - r) + Math.sin(t) * r]); }
  });
  return o;
};
/** Thick plate with a soft rim from any outline (x, y, counter-clockwise), z from 0 to depth. Holes are clockwise or not, both work. */
function plate(outer: P2[], depth: number, r: number, holes: P2[][] = [], back = true): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const loops = [outer, ...holes].map((l, k) => { const v = l.map(([x, y]) => new THREE.Vector2(x, y)); return THREE.ShapeUtils.isClockWise(v) === (k > 0) ? v : v.reverse(); });
  const q = Math.min(r, depth / 2.01);
  const nrm = loops.map((l) => l.map((p, i) => {
    const a = l[(i + l.length - 1) % l.length]!, b = l[(i + 1) % l.length]!;
    return new THREE.Vector2(b.y - p.y + (p.y - a.y), -(b.x - p.x + (p.x - a.x))).normalize();
  }));
  const inner = loops.map((l, k) => l.map((p, i) => p.clone().addScaledVector(nrm[k]![i]!, -q)));
  const add = (p: THREE.Vector2, z: number, nx: number, ny: number, nz: number) => { pos.push(p.x, p.y, z); nor.push(nx, ny, nz); return pos.length / 3 - 1; };
  const faces = THREE.ShapeUtils.triangulateShape(inner[0]!, inner.slice(1));
  const flat = inner.flat(), F = flat.map((p) => add(p, depth, 0, 0, 1)), B = back ? flat.map((p) => add(p, 0, 0, 0, -1)) : [];
  for (const [a, b, c] of faces as [number, number, number][]) { idx.push(F[a]!, F[b]!, F[c]!); if (back) idx.push(B[a]!, B[c]!, B[b]!); }
  let o = 0;
  loops.forEach((l, k) => {
    const S = l.map((p, i) => { const n = nrm[k]![i]!; return [add(p, depth - q, n.x, n.y, 0), add(p, back ? q : 0, n.x, n.y, 0)] as const; });
    l.forEach((_, i) => {
      const j = (i + 1) % l.length, s = S[i]!, t = S[j]!, f = F[o + i]!, h = F[o + j]!;
      idx.push(s[1], t[1], t[0], s[1], t[0], s[0], s[0], t[0], h, s[0], h, f);
      if (back) { const e = B[o + i]!, u = B[o + j]!; idx.push(e, u, t[1], e, t[1], s[1]); }
    });
    o += l.length;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
  return g;
}
/** The same plate lying down: w along x, d along z, bottom at y = 0. */
const board = (w: number, d: number, h: number, corner: number, r = 0.015, n = 4, under = true) =>
  once(`bd${[w, d, h, corner, r, n, under]}`, () => plate(rr(w, d, corner, n), h, r, [], under).rotateX(-Math.PI / 2));

/** Height of a crust above (x, z), found by dropping a ray on it. */
function drop(crust: THREE.BufferGeometry[]): (x: number, z: number) => number {
  const ray = new THREE.Raycaster(), ms = crust.map((g) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
  return (x, z) => { ray.set(new THREE.Vector3(x, 2, z), new THREE.Vector3(0, -1, 0)); return ray.intersectObjects(ms)[0]?.point.y ?? 0; };
}
/** A lens-shaped score laid over a crust from a to b (x, z): steep little sides, softly raised crumb. */
function cut(crust: THREE.BufferGeometry[], a: P2, b: P2, w: number, lift = 0.005, bow = 0, n = 6): THREE.BufferGeometry {
  const y = drop(crust), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l, rows: V3[][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, k = Math.sin(Math.PI * t), hw = (w / 2) * k ** 0.75, side = bow * 4 * t * (1 - t), end = i === 0 || i === n;
    rows.push(([[-1, -0.006], [-0.72, lift], [0.72, lift], [1, -0.006]] as const).map(([s, up]) => {
      const x = a[0] + dx * t + nx * (s * hw + side), z = a[1] + dz * t + nz * (s * hw + side);
      return [x, y(x, z) + (end ? -0.004 : up), z] as V3;
    }));
  }
  return surf(rows, false, "up");
}
/** Tiny rounded grain: salt, sesame, sprinkles, chips. */
const grain = (p: THREE.Object3D, at: V3, s: V3, c: ColorName, rot: V3 = [0, 0, 0], n = 4, f: Finish = "satin") =>
  put(p, sph(0.5, n, n > 4 ? 3 : 2), mat(c, f), { at, scale: s, rot, shadow: false });
/** Good from fixed layers: [geometry, colour, finish]. */
type Layer = [THREE.BufferGeometry, ColorName, Finish?];
const good = (layers: () => Layer[], more?: (g: THREE.Group) => void): Good => {
  let L: Layer[] | null = null;
  return () => { const g = new THREE.Group(); (L ??= layers()).forEach(([q, c, f]) => put(g, q, mat(c, f ?? "satin"))); more?.(g); return g; };
};

/* ------------------------------------------------------------------ breads */
/* Each bread has a detail number n: the product in the hand uses the fine one, rows of display bread a lighter one. */
const mkLoaf = (n: number, k: number) => good(() => {
  const e = 3.6, low = [ring(0.142, 0.074, 0.006, n, e), ring(0.148, 0.081, 0.115, n, e)];
  const body = surf(n > 14 ? [dot([0, 0, 0], n), ring(0.134, 0.066, 0, n, e), ...low] : low, true);
  const top = surf([ring(0.14, 0.074, 0.1, n, e), ...(n > 14 ? [ring(0.158, 0.092, 0.118, n, e), ring(0.158, 0.092, 0.142, n, e)] : [ring(0.159, 0.093, 0.128, n, e)]), ring(0.14, 0.076, 0.172, n, 3), ring(0.105, 0.046, 0.19, n, 2.6), dot([0, 0.196, 0], n)], true);
  const cuts = k ? [-0.085, 0, 0.085].map((x): Layer => [cut([top], [x - 0.02, -0.07], [x + 0.02, 0.07], 0.034, 0.005, 0, k), "butter"]) : [];
  return [[body, "oak"], [top, "honey"], ...cuts];
});
const mkSourdough = (n: number, k: number) => good(() => {
  const w = (t: number) => 1 + 0.018 * Math.sin(3 * t + 1), rows = [ring(0.092, 0.092, 0, n, 2, w), ring(0.126, 0.126, 0.034, n, 2, w), ring(0.127, 0.127, 0.062, n, 2, w), ring(0.102, 0.102, 0.104, n, 2, w), ring(0.055, 0.055, 0.128, n, 2, w), dot([0, 0.135, 0], n)];
  const crust = surf(n > 14 ? [dot([0, 0, 0], n), ...rows] : rows, true);
  const L: Layer[] = [[crust, "honey"]];
  if (k) L.push([cut([crust], [0.012, 0.1], [0.0, -0.1], 0.036, 0.005, 0, k + 2), "linen"]);
  if (k) for (const s of [-1, 1]) for (const z of [-0.048, 0.0, 0.048]) L.push([cut([crust], [s * 0.024, z + 0.022], [s * 0.098, z - 0.022], 0.021, 0.004, 0, k - 1), "butter"]);
  return L;
});
const bunTop = (n: number) => once(`bunTop${n}`, () => surf([n > 12 ? ring(0.066, 0.066, 0.026, n) : ring(0.056, 0.056, 0, n), ring(0.072, 0.072, 0.04, n), ring(0.061, 0.061, 0.068, n), ring(0.034, 0.034, 0.086, n), dot([0, 0.091, 0], n)], true));
const mkBun = (n: number, seeds: number) => good(() => n > 12 ? [[surf([ring(0.048, 0.048, 0, n), ring(0.067, 0.067, 0.018, n), ring(0.067, 0.067, 0.034, n)], true), "butter"], [bunTop(n), "honey"]] : [[bunTop(n), "honey"]], (g) => {
  const y = drop([bunTop(n)]);
  ([[0.002, -0.004], [0.032, 0.01], [-0.026, 0.018], [0.006, 0.036], [-0.03, -0.018], [0.02, -0.032]] as P2[]).slice(0, seeds).forEach(([x, z], i) =>
    grain(g, [x, y(x, z) + 0.001, z], [0.018, 0.009, 0.011], "cream", [z * 12, i * 1.3, -x * 12]));
});
const mkBaguette = (sides: number, k: number) => good(() => {
  const L = 0.56, prof = (t: number) => { const q = Math.abs(t * 2 - 1); return Math.max(0.24, (1 - q ** 3.2) ** 0.5); };
  const crust = rope([[-L / 2, 0.036, 0], [-L / 6, 0.036, 0], [L / 6, 0.036, 0], [L / 2, 0.036, 0]], (t) => [0.047 * prof(t), 0.037 * prof(t)], sides > 7 ? 7 : 6, sides, 0.7);
  const cuts = [-0.15, 0, 0.15].map((x): Layer => [cut([crust], [x - 0.066, 0.024], [x + 0.066, -0.024], 0.032, 0.005, 0, k), "butter"]);
  return [[crust, "honey"], ...cuts];
});
const loaf = mkLoaf(18, 5), sourdough = mkSourdough(18, 5), bun = mkBun(14, 6), baguette = mkBaguette(9, 4);

/* Croissant: rolled segments that step down from the middle to the tips; the pale edge of the dough shows at every step. */
function crescent(R: number, fat: number, span: number, steps: number[], sides: number): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const ringAt = (s: number, f: number, bow = 0.05): V3[] => {
    const r = Math.max(0.006, fat * (1 - Math.abs(s) ** 1.7 * 0.8)) * f;
    return Array.from({ length: sides }, (_, i) => {
      const a = ((i + 0.5) / sides) * TAU, up = Math.sin(a), sb = s + Math.sign(s) * bow * (up * 0.5 + 0.1), ph = sb * span;
      const w = Math.cos(a) * r * 1.02, h = up < 0 ? Math.max(up, -0.8) * r * 0.9 : up * r * 1.02;
      return [Math.sin(ph) * (R + w), Math.max(0, r / f * 0.72 + h), -Math.cos(ph) * (R + w)] as V3;
    });
  };
  const crust: THREE.BufferGeometry[] = [], dough: THREE.BufferGeometry[] = [];
  crust.push(surf([ringAt(-steps[0]!, 1.05), ringAt(0, 1.13), ringAt(steps[0]!, 1.05)], true));
  for (const d of [-1, 1]) steps.forEach((b, k) => {
    const next = steps[k + 1], last = next === undefined, e = next ?? 1;
    const lip = [ringAt(d * b, 1.045), ringAt(d * (b + 0.035), 0.83)];
    dough.push(surf(d > 0 ? lip : lip.reverse(), true, "raw"));
    crust.push(surf([ringAt(d * (b + 0.02), 0.86), ringAt(d * (b + (e - b) * 0.5), last ? 0.98 : 1.03), last ? dot(tip(d), sides) : ringAt(d * e, 1.04)], true));
  });
  function tip(d: number): V3 { const ph = d * span * 1.02; return [Math.sin(ph) * R, fat * 0.16, -Math.cos(ph) * R]; }
  return [join(crust), join(dough)];
}
/** Several skins in one buffer (normals stay split between them). */
function join(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (const g of gs) {
    const o = pos.length / 3, p = g.attributes.position!, q = g.attributes.normal!, ix = g.index!;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i)); }
    for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + o);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
  return g;
}
const mkCroissant = (sides: number) => good(() => {
  const [crust, dough] = crescent(0.082, 0.056, 1.62, [0.17, 0.45, 0.72], sides);
  crust.translate(0, 0, 0.055); dough.translate(0, 0, 0.055);
  return [[crust, "honey"], [dough, "butter"]];
});

const croissant = mkCroissant(9);

/* ------------------------------------------------------------------ sweets */
const mkDonut = (icing: ColorName, sprinkles: ColorName[], seed: number, fine: boolean): Good => good(() => {
  const R = 0.054, a = 0.037, b = 0.031, y0 = 0.031;
  const at = (th: number, deg: number, off = 0): V3 => {
    const t = (deg * Math.PI) / 180, r = R + Math.cos(t) * (a + off);
    return [Math.cos(th) * r, y0 + Math.sin(t) * (b + off), Math.sin(th) * r];
  };
  const base = surf(([[8, -0.004], [-34, 0], [-108, 0], ...(fine ? [[-200, 0]] : [])] as P2[]).map(([d, o]) => Array.from({ length: fine ? 18 : 14 }, (_, i) => at((i / (fine ? 18 : 14)) * TAU, d, o))), true);
  const n = fine ? 20 : 16, th = (i: number) => (i / n) * TAU + 0.2, wave = (i: number) => 9 - [0, 24, 34, 26][i % 4]! - (i % 8 < 4 ? 6 : 0);
  const row = (f: (i: number) => V3) => Array.from({ length: n }, (_, i) => f(i));
  const ice = surf([row((i) => at(th(i), wave(i) - 5, -0.004)), row((i) => at(th(i), 8 + wave(i), 0.0065)), ...(fine ? [row((i) => at(th(i), 56, 0.0085)), row((i) => at(th(i), 110, 0.0065))] : [row((i) => at(th(i), 78, 0.009))]), row((i) => at(th(i), 172, -0.002))], true, "up");
  return [[base, "oak"], [ice, icing]];
}, (g) => {
  const r = rng(seed);
  for (let i = 0; i < (fine ? 7 : 5); i++) {
    const t = (i / (fine ? 7 : 5)) * TAU + r() * 0.5, d = 0.054 + (r() - 0.45) * 0.03;
    grain(g, [Math.cos(t) * d, 0.0705 - Math.abs(d - 0.054) * 0.35, Math.sin(t) * d], [0.022, 0.0085, 0.0085], sprinkles[i % sprinkles.length]!, [0, r() * 3, 0], fine ? 5 : 4);
  }
});
const cookie = good(() => {
  const n = 14, w = (t: number) => 1 + 0.03 * Math.sin(5 * t) + 0.02 * Math.sin(3 * t + 2);
  return [[surf([dot([0, 0, 0], n), ring(0.066, 0.066, 0, n, 2, w), ring(0.076, 0.076, 0.012, n, 2, w), ring(0.066, 0.066, 0.025, n, 2, w), dot([0, 0.03, 0], n)], true), "oak"]];
}, (g) => {
  ([[0.004, 0.006, 1.1], [0.042, 0.014, 1], [-0.036, 0.026, 1.05], [0.01, 0.048, 0.9], [-0.03, -0.028, 1], [0.022, -0.04, 1.1]] as V3[]).forEach(([x, z, s], i) => grain(g, [x, 0.028 - Math.hypot(x, z) * 0.06, z], [0.024 * s, 0.024, 0.021 * s], "walnut", [0, i, 0], 6));
});
const mkPretzel = (n: number, sides: number, salt: boolean) => good(() => {
  const half: V3[] = [[0.05, 0.026, 0.074], [0.102, 0.022, 0.034], [0.11, 0.02, -0.026], [0.07, 0.02, -0.07], [0.026, 0.023, -0.05]];
  const L = half.map(([x, y, z]): V3 => [-x, y, z]);
  const pts: V3[] = [[0.052, 0.045, 0.082], [0.026, 0.036, 0.034], [-0.002, 0.02, -0.012], ...L.slice().reverse(), [0, 0.026, 0.086], ...half, [0.002, 0.042, -0.012], [-0.026, 0.04, 0.034], [-0.052, 0.045, 0.082]];
  return [[rope(pts, (t) => { const k = Math.abs(t * 2 - 1), r = 0.0255 - 0.0085 * k ** 1.2; return [r, r * 0.95]; }, n, sides), "honey"]];
}, (g) => {
  ([[0, 0.052, 0.088], [-0.062, 0.049, 0.07], [0.066, 0.049, 0.068], [0.107, 0.043, 0.004], [-0.107, 0.043, 0.004], [0.08, 0.04, -0.062], [-0.08, 0.04, -0.062]] as V3[]).forEach((p, i) => { if (salt || i % 2) grain(g, p, [0.015, 0.012, 0.014], "porcelain", [0.4 * i, i, 0.3]); });
});
const pretzel = mkPretzel(34, 7, true);
/** Soft-serve swirl: a five-lobed star that twists and narrows. */
const swirl = (r0: number, h: number, rows = 6) => once(`sw${[r0, h, rows]}`, () => {
  const n = 15, R: V3[][] = [dot([0, 0, 0], n)];
  for (let k = 0; k < rows; k++) {
    const u = k / (rows - 1), r = r0 * (k === 0 ? 0.86 : 1.12 - u * 0.96), tw = u * 1.9, L = k === 0 ? [1, 1, 1] : [1.05, 1.02, k === 1 ? 0.88 : 0.8];
    R.push(Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU + tw, q = r * L[i % 3]!; return [Math.cos(t) * q, h * (u ** 0.85) * 0.88, Math.sin(t) * q] as V3; }));
  }
  R.push(dot([0, h, 0], n));
  return surf(R, true);
});
const cupcake = good(() => {
  const n = 24, fl = (r: number, y: number): V3[] => Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU, q = r * (i % 2 ? 0.955 : 1.03); return [Math.cos(t) * q, y, Math.sin(t) * q]; });
  return [[surf([dot([0, 0, 0], n), fl(0.046, 0), fl(0.06, 0.062)], true), "terracotta"]];
}, (g) => {
  put(g, swirl(0.071, 0.098), mat("blush", "satin"), { at: [0, 0.056, 0] });
  put(g, berry(), mat("terracotta", "satin"), { at: [0, 0.143, 0] });
});
/** Strawberry standing on its cut side. */
const berry = () => once("berry", () => surf([ring(0.012, 0.012, 0, 8), ring(0.0195, 0.0195, 0.009, 8), ring(0.0165, 0.0165, 0.022, 8), ring(0.007, 0.007, 0.034, 8), dot([0, 0.037, 0], 8)], true));

/** Cake tier with icing that runs over the edge in soft drips. */
function tier(g: THREE.Group, r: number, h: number, y: number, body: ColorName, icing: ColorName, n: number, drips: number) {
  put(g, once(`tb${[r, h, n]}`, () => surf([ring(r * 0.96, r * 0.96, 0, n), ring(r, r, 0.01, n), ring(r, r, h - 0.004, n)], true)), mat(body, "matte"), { at: [0, y, 0] });
  put(g, once(`ti${[r, h, n, drips]}`, () => {
    const m = n / drips, d = (i: number) => h * (0.78 - Math.sin((((i % m) + 0.5) / m) * Math.PI) ** 0.5 * (Math.floor(i / m) % 2 ? 0.28 : 0.5));
    const row = (q: number, f: (i: number) => number): V3[] => Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU; return [Math.cos(t) * q, f(i), Math.sin(t) * q]; });
    return surf([row(r * 0.995, (i) => d(i) - 0.004), row(r * 1.05, (i) => d(i) + 0.006), row(r * 1.045, () => h - 0.006), row(r * 0.94, () => h + 0.007), dot([0, h + 0.008, 0], n)], true, "up");
  }), mat(icing, "satin"), { at: [0, y, 0] });
}
const kiss = (r: number, h: number) => once(`ki${[r, h]}`, () => surf([ring(r * 0.8, r * 0.8, 0, 7), ring(r, r, h * 0.25, 7), ring(r * 0.55, r * 0.55, h * 0.66, 7), dot([0, h, 0], 7)], true));
const cakeBody = (g: THREE.Group, y: number) => {
  tier(g, 0.118, 0.085, y, "cream", "rose", 32, 8);
  tier(g, 0.07, 0.066, y + 0.09, "cream", "blush", 24, 6);
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * TAU + 0.2, p: V3 = [Math.cos(t) * 0.094, y + 0.091, Math.sin(t) * 0.094];
    if (i % 2) put(g, berry(), mat("terracotta", "satin"), { at: p });
    else put(g, kiss(0.02, 0.032), mat("porcelain", "satin"), { at: p });
  }
  for (let i = 0; i < 5; i++) { const t = (i / 5) * TAU + 0.5; put(g, kiss(0.017, 0.028), mat("porcelain", "satin"), { at: [Math.cos(t) * 0.044, y + 0.162, Math.sin(t) * 0.044] }); }
  rod(g, [0, y + 0.16, 0], [0, y + 0.225, 0], 0.009, mat("butter", "satin"), 7);
  put(g, once("flame", () => surf([dot([0, 0, 0], 6), ring(0.0095, 0.0095, 0.012, 6), dot([0, 0.036, 0], 6)], true)), mat("glowWarm", "glow"), { at: [0, y + 0.23, 0], shadow: false });
};
const STAND: P2[] = [[0.074, 0], [0.07, 0.01], [0.028, 0.024], [0.024, 0.05], [0.05, 0.066], [0.15, 0.07], [0.154, 0.078], [0.148, 0.084], [0, 0.082]];
const cake: Good = () => {
  const g = new THREE.Group();
  put(g, lathe(STAND, 22), mat("porcelain", "gloss"));
  cakeBody(g, 0.082);
  return g;
};

export const goodsBakery: Record<string, Good> = {
  loaf, sourdough, croissant,
  donutPink: mkDonut("blush", ["cream", "terracotta", "butter"], 3, true),
  donutChoco: mkDonut("walnut", ["butter", "cream", "blush"], 9, true),
  donutButter: mkDonut("butter", ["terracotta", "cream", "rose"], 21, true),
  baguette, bun, cake, cupcake, pretzel, cookie,
};

/** The same goods for full shelves: fewer facets, same look from a step away. */
const show = {
  loaf: mkLoaf(12, 4), loafDim: mkLoaf(8, 0), sourdough: mkSourdough(12, 4), sourdoughDim: mkSourdough(8, 0), bun: mkBun(11, 4), baguette: mkBaguette(7, 3), croissant: mkCroissant(6), pretzel: mkPretzel(19, 5, false),
  donuts: [mkDonut("blush", ["cream", "terracotta", "butter"], 3, false), mkDonut("walnut", ["butter", "cream", "blush"], 9, false), mkDonut("butter", ["terracotta", "cream", "rose"], 21, false)],
};

/** Raised croissant for a round sign: 0.4 wide, front towards +Z, centred. */
export const iconCroissant: Good = () => {
  const g = new THREE.Group(), i = new THREE.Group();
  const [crust, dough] = [once("icA", () => crescent(0.125, 0.078, 1.5, [0.17, 0.46, 0.74], 12)[0]), once("icB", () => crescent(0.125, 0.078, 1.5, [0.17, 0.46, 0.74], 12)[1])];
  put(i, crust, mat("honey", "satin")); put(i, dough, mat("butter", "satin"));
  const b = new THREE.Box3().setFromObject(i), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  const k = 0.4 / s.x;
  i.position.set(-c.x, -c.y, -c.z);
  const f = new THREE.Group(); f.add(i); f.scale.set(k, 0.072 / s.y, k); 
  const t = new THREE.Group(); t.add(f); t.rotation.x = Math.PI / 2; g.add(t);
  return g;
};

/* ------------------------------------------------------------------ shop pieces */
/** Woven basket: round strands stacked like a coil, each running in front of one stave and behind the next; a linen ruffle stands inside the rim. */
function basket(rb: number, rt: number, h: number, strands: number, linen: ColorName, fill: number, N = 14): THREE.Group {
  const g = new THREE.Group(), R = (y: number) => rb + (rt - rb) * (y / h) ** 0.8;
  const at = (q: number, y: number | ((i: number) => number), dq: (i: number) => number = () => 0): V3[] => Array.from({ length: N }, (_, i) => { const t = (i / N) * TAU, k = q + dq(i); return [Math.cos(t) * k, typeof y === "number" ? y : y(i), Math.sin(t) * k]; });
  put(g, once(`bk${[rb, rt, h, strands, N]}`, () => join(Array.from({ length: strands }, (_, s) => {
    const y0 = (s / strands) * h, y1 = ((s + 1) / strands) * h, ym = (y0 + y1) / 2, w = (i: number) => ((i + s) % 2 ? 0.02 : 0.006);
    return surf([at(R(y0), y0), at(R(ym), ym, w), at(R(y1), y1)], true);
  }))), mat("honey"));
  put(g, torus(rt + 0.004, 0.018, 5, N), mat("oak", "satin"), { at: [0, h, 0], rot: [Math.PI / 2, 0, 0] });
  put(g, once(`bl${[rb, rt, h, fill, N]}`, () => {
    const up = (i: number) => h + 0.036 + 0.013 * Math.sin((i / N) * TAU * 4 + 0.4);
    return surf([at(rt + 0.002, h + 0.012), at(rt + 0.012, up), at(rt - 0.014, (i) => up(i) - 0.002), at(rt - 0.04, h - 0.01), at(rt - 0.05, fill), dot([0, fill, 0], N)], true, "up");
  }), mat(linen, "fabric"));
  return g;
}
const dash = () => once("dash", () => new THREE.PlaneGeometry(0.075, 0.017));
/** Long bar whose ends vanish in the cheeks: only the faces that show. r = soft edge. */
const bar = (len: number, h: number, d: number, r: number) => once(`bar${[len, h, d, r]}`, () => {
  const p: P2[] = [[-d / 2, -h / 2], [-d / 2, h / 2 - r], [-d / 2 + r, h / 2], [d / 2 - r, h / 2], [d / 2, h / 2 - r], [d / 2, -h / 2 + r], [d / 2 - r, -h / 2]];
  return surf([-len / 2, len / 2].map((x) => p.map(([z, y]): V3 => [x, y, z])), false, "up");
});
/** Shelf-edge price card, the light version of the shared one. */
function tag(p: THREE.Object3D, at: V3, c: ColorName, tilt = -0.2) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.x = tilt; p.add(g);
  put(g, once("tagCard", () => plate(rr(0.18, 0.09, 0.014, 1), 0.016, 0.004, [], false)), mat("porcelain"), { at: [0, 0, 0], shadow: false });
  put(g, once("tagEnd", () => new THREE.BoxGeometry(0.044, 0.084, 0.02)), mat(c), { at: [-0.064, 0, 0.0085], shadow: false });
  put(g, dash(), mat("charcoal"), { at: [0.028, 0.008, 0.0165], shadow: false });
}
/** Outline of the back: soft shoulders that rise into a round crown. i = how far inside the edge. */
function crown(i: number): P2[] {
  const W = 2.18 - i, top = 1.24 - i, c = 0.2 - i * 0.6, a = 1.2 - i, b = 0.6 - i * 0.9, half: P2[] = [[W, 0.3 + i]];
  for (let k = 0; k <= 5; k++) { const t = (k / 5) * (Math.PI / 2); half.push([W - c + Math.cos(t) * c, top - c + Math.sin(t) * c]); }
  const t0 = 0.36, ex = a * Math.cos(t0), ey = 1.28 + b * Math.sin(t0), dx = a * Math.sin(t0), dy = b * Math.cos(t0), k0 = (ey - top) / dy, mx = ex + dx * k0;
  const p0: P2 = [mx + 0.26, top];
  for (let k = 0; k <= 4; k++) { const t = k / 4, u = 1 - t; half.push([u * u * p0[0] + 2 * u * t * mx + t * t * ex, u * u * top + 2 * u * t * top + t * t * ey]); }
  for (let k = 1; k <= 9; k++) { const t = t0 + (k / 9) * (Math.PI / 2 - t0); half.push([a * Math.cos(t), 1.28 + b * Math.sin(t)]); }
  return [...half, ...half.slice(0, -1).reverse().map(([x, y]): P2 => [-x, y])];
}
/** Arch: straight legs and a round top, feet at y = 0. */
const arch = (r: number, leg: number, n = 10): P2[] => [[-r, 0], [r, 0], ...Array.from({ length: n + 1 }, (_, i): P2 => { const t = (i / n) * Math.PI; return [Math.cos(t) * r, leg + Math.sin(t) * r]; })];
/** Oven mitt, hanging from its loop at the origin. */
function mitt(p: THREE.Object3D, at: V3, c: ColorName) {
  const g = new THREE.Group(); g.position.set(...at); p.add(g);
  put(g, once("mitt", () => join([
    rope([[0, -0.06, 0], [0, -0.13, 0], [0, -0.2, 0], [0, -0.245, 0]].map(([x, y, z]): V3 => [x!, z!, -y!]), (t) => [0.058 + 0.014 * Math.sin(t * 2.6), 0.034], 4, 8, 0.6),
    rope([[-0.03, 0, 0.12], [-0.075, 0, 0.145], [-0.092, 0, 0.19]], () => [0.025, 0.027], 2, 6, 0.8),
  ]).rotateX(Math.PI / 2)), mat(c, "fabric"));
  put(g, cbox(0.15, 0.055, 0.075, 0.02), mat("cream", "fabric"), { at: [0, -0.05, 0] });
  put(g, torus(0.02, 0.006, 3, 7), mat("cream", "fabric"), { at: [0, -0.01, 0], rot: [0, 0.6, 0] });
}

/** Products the character can take from the bread wall; they stand on level boards and are not part of the piece itself. */
export const bakeryPicks: { good: string; at: V3 }[] = [];
const SHELF = [{ y: 0.44, z: 0.345, d: 0.63, t: 0.17 }, { y: 0.83, z: 0.16, d: 0.46, t: 0.22 }, { y: 1.16, z: -0.02, d: 0.3, t: 0.24 }] as const;
const PICKS: { good: string; shelf: number; x: number; back: number; r: number }[] = [
  { good: "loaf", shelf: 0, x: -0.6, back: 0.19, r: 0.175 }, { good: "sourdough", shelf: 0, x: 0.6, back: 0.19, r: 0.155 }, { good: "croissant", shelf: 1, x: 0.42, back: 0.17, r: 0.135 },
];
const pickAt = (q: (typeof PICKS)[number]): V3 => {
  const s = SHELF[q.shelf]!;
  return [q.x, +(s.y + (q.back + q.r * 0.8) * Math.sin(s.t) + 0.008).toFixed(3), +(s.z - q.back * Math.cos(s.t)).toFixed(3)];
};
PICKS.forEach((q) => bakeryPicks.push({ good: q.good, at: pickAt(q) }));

export function buildBakeryWall(): Piece { return run(breadSlices()); }
/** The same in slices. */
export function* breadSlices(): Generator<void, Piece> {
  const g = new THREE.Group(), oak = mat("oak", "satin"), honey = mat("honey", "satin"), cream = mat("cream"), brass = mat("brass", "metal");
  // plinth, body with drawers
  put(g, board(4.18, 0.6, 0.08, 0.06, 0.004, 2, false), honey, { at: [0, 0, -0.04] });
  put(g, board(4.36, 0.76, 0.27, 0.1, 0.022, 3, false), oak, { at: [0, 0.075, 0] });
  for (const x of [-1.62, -0.54, 0.54, 1.62]) {
    put(g, cbox(0.98, 0.165, 0.03, 0.014), cream, { at: [x, 0.21, 0.374] });
    put(g, bar(0.2, 0.026, 0.026, 0.011), brass, { at: [x, 0.23, 0.394] });
  }
  // back with crown
  put(g, once("crownFrame", () => plate(crown(0), 0.1, 0.022, [crown(0.055)], false)), oak, { at: [0, 0, -0.4] });
  put(g, once("crownField", () => new THREE.ShapeGeometry(new THREE.Shape(crown(0.045).map(([x, y]) => new THREE.Vector2(x, y))))), mat("sage"), { at: [0, 0, -0.35], shadow: false });
  // cheeks between the bays
  const side: P2[] = [[-0.33, 0.33], [0.385, 0.33], [0.385, 0.46], [0.365, 0.54], [0.31, 0.62], [0.235, 0.74], [0.2, 0.86], [0.175, 0.94], [0.1, 1.03], [0.035, 1.12], [0.01, 1.21], [-0.02, 1.29], [-0.09, 1.35], [-0.17, 1.37], [-0.33, 1.37]];
  for (const x of [-1.15, 1.15]) put(g, once("cheek", () => plate(side, 0.05, 0.016).rotateY(-Math.PI / 2).translate(0.025, 0, 0)), oak, { at: [x, 0, 0] });
  yield;
  // three tilted slatted shelves
  const S = SHELF.map((s, i) => {
    const f = new THREE.Group(); f.position.set(0, s.y, s.z); f.rotation.x = s.t; g.add(f);
    const n = [6, 4, 3][i]!, w = s.d / n;
    for (let k = 0; k < n; k++) put(f, bar(2.28, 0.026, w - 0.022, 0.009), cream, { at: [0, -0.013, -(k + 0.5) * w] });
    put(f, bar(2.28, 0.072, 0.036, 0.012), honey, { at: [0, 0.003, 0.01] });
    return f;
  });
  put(g, bar(2.28, 0.12, 0.03, 0.008), oak, { at: [0, 0.375, 0.32] });
  yield;
  // level steps: the breads of a shelf stand in one straight row on them, and so do the ones that can be taken
  const step = (x: number, y: number, z: number, w: number, d: number, h: number) => put(g, board(w, d, h, 0.05, 0.014, 2, false), honey, { at: [x, y - h, z] });
  const [L0, S0, C0] = PICKS.map(pickAt) as [V3, V3, V3];
  step(L0[0], L0[1], L0[2], 1.1, 0.24, 0.09); step(S0[0], S0[1], S0[2], 1.06, 0.26, 0.09); step(C0[0], C0[1], C0[2], 1.38, 0.21, 0.09);
  step(0, L0[1] + 0.09, L0[2] - 0.27, 2.24, 0.25, 0.15);
  // breads: loaves and round breads below in two rows, buns and croissants in the middle, loaves on top
  for (const [x, t] of [[-0.36, 0.05], [0.36, -0.04]] as const) set(g, show.loaf, [L0[0] + x, L0[1], L0[2]], t);
  for (const [x, t] of [[-0.35, 0.3], [0.35, -0.25]] as const) set(g, show.sourdough, [S0[0] + x, S0[1], S0[2]], t);
  for (const x of [-0.9, -0.54, -0.18]) set(g, show.sourdoughDim, [x, L0[1] + 0.09, L0[2] - 0.27], x * 5);
  for (const x of [0.24, 0.6, 0.96]) set(g, show.loafDim, [x, L0[1] + 0.09, L0[2] - 0.27], 0);
  yield;
  for (const [x, y, z] of [[-1.0, 0, -0.1], [-0.83, 0, -0.11], [-0.66, 0, -0.1], [-0.49, 0, -0.11], [-0.92, 0, -0.26], [-0.745, 0, -0.265], [-0.57, 0, -0.26]] as V3[]) set(S[1]!, show.bun, [x, y, z], x * 9, 1.08);
  for (const [x, t] of [[-0.54, 0.06], [-0.27, -0.05], [0.27, 0.05], [0.54, -0.07]] as const) set(g, show.croissant, [C0[0] + x, C0[1], C0[2]], t, 1.08);
  for (const [x, z, t] of [[-0.89, -0.13, 0.05], [-0.46, -0.13, -0.04], [0.46, -0.13, 0.04], [0.89, -0.13, -0.05]] as V3[]) set(S[2]!, show.loaf, [x, 0, z], t);
  set(S[2]!, show.sourdough, [0, 0, -0.14], 0.2);
  yield;
  // baskets with baguettes, scores to the front
  const r = rng(7);
  for (const [x, z, n, s] of [[-1.89, 0.03, 4, 1.06], [-1.44, 0.14, 3, 0.94]] as const) {
    const b = basket(0.15, 0.19, 0.31, 4, "cream", 0.24); b.position.set(x, 0.345, z); b.scale.setScalar(s); g.add(b);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (n === 4 ? 0.75 : 0.5), lean = new THREE.Group(), q = show.baguette();
      q.rotation.z = Math.PI / 2; q.position.set(0.036, 0.29, 0);
      const spin = new THREE.Group(); spin.add(q); spin.rotation.y = Math.PI / 2 + r() * 0.9 - 0.45; lean.add(spin);
      lean.position.set(Math.cos(a) * 0.07, 0.07 + r() * 0.05, Math.sin(a) * 0.07); lean.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2); b.add(lean);
    }
  }
  yield;
  // peg rail with pretzels
  put(g, cbox(0.86, 0.06, 0.03, 0.012), honey, { at: [-1.66, 1.09, -0.335] });
  for (const x of [-1.86, -1.46]) {
    rod(g, [x, 1.085, -0.33], [x, 1.1, -0.235], 0.013, honey, 6);
    const q = show.pretzel(); q.rotation.x = Math.PI / 2; q.position.set(x, 1.02, -0.3); q.scale.setScalar(1.15); g.add(q);
  }
  oven(g);
  ([[0, -0.6, "terracotta"], [0, 0.6, "terracotta"], [1, -0.78, "terracotta"], [1, 0.42, "terracotta"], [2, 0, "terracotta"]] as [number, number, ColorName][]).forEach(([i, x, c]) => tag(S[i]!, [x, 0, 0.029], c, -0.12 - SHELF[i]!.t));
  yield;
  // light under the crown and a wheat wreath
  put(g, once("halo", () => rope(Array.from({ length: 9 }, (_, i): V3 => { const t = 0.42 + (i / 8) * (Math.PI - 0.84); return [Math.cos(t) * 1.09, 1.26 + Math.sin(t) * 0.53, 0]; }), () => [0.014, 0.014], 14, 4)), mat("glowWarm", "glow"), { at: [0, 0, -0.33], shadow: false });
  wheat(g, [0, 1.575, -0.34]);
  return piece("bakeryWall", fold(g), { label: "零食飲料麵包區", footprint: [4.4, 0.8], height: 1.88, anchors: [
    { name: "use-left", at: [-0.6, 0, 0.8], facing: Math.PI, pose: "stand", approach: [-0.6, 1.05] },
    { name: "use-right", at: [0.6, 0, 0.8], facing: Math.PI, pose: "stand", approach: [0.6, 1.05] },
  ] });
}
/** Two wheat ears tied with a ribbon, lying on the crown. */
function wheat(g: THREE.Group, at: V3) {
  const w = new THREE.Group(); w.position.set(...at); w.scale.setScalar(0.94); g.add(w);
  const honey = mat("honey", "satin"), red = mat("terracotta", "satin"), G = once("wheatG", () => { const q = new THREE.SphereGeometry(0.5, 5, 3); q.scale(0.056, 0.13, 0.036); return q.translate(0, 0.058, 0); });
  put(w, once("stems", () => join([-1, 1].map((s) => rope([[-s * 0.09, -0.16, 0], [s * 0.04, -0.1, 0.002 * s], [s * 0.22, -0.06, 0], [s * 0.42, 0.08, 0]], () => [0.009, 0.009], 5, 4)))), honey, { shadow: false });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) for (const u of i === 3 ? [0] : [-1, 1]) {
      const t = i / 3, x = s * (0.19 + t * 0.23), y = -0.07 + t * t * 0.1 + t * 0.05;
      put(w, G, honey, { at: [x, y, 0.004], rot: [0, 0, -s * (1.2 - t * 0.35) + u * 0.52], shadow: false });
    }
    put(w, sph(0.5, 6, 4), red, { at: [s * 0.045, -0.107, 0.012], scale: [0.085, 0.05, 0.03], rot: [0, 0, s * 0.35], shadow: false });
    put(w, sph(0.5, 5, 3), red, { at: [s * 0.022, -0.152, 0.008], scale: [0.022, 0.08, 0.014], rot: [0, 0, s * 0.35], shadow: false });
  }
  put(w, sph(0.5, 6, 4), red, { at: [0, -0.113, 0.016], scale: [0.034, 0.036, 0.036], shadow: false });
}
/** Domed bread oven on its cabinet, right wing of the wall. */
function oven(g: THREE.Group) {
  const o = new THREE.Group(); o.position.set(1.665, 0.34, 0); g.add(o);
  const oak = mat("oak", "satin"), brass = mat("brass", "metal"), cream = mat("cream");
  put(o, board(0.94, 0.68, 0.27, 0.06, 0.02, 3, false), oak, { at: [0, 0, 0.005] });
  put(o, once("niche", () => new THREE.ShapeGeometry(new THREE.Shape(rr(0.5, 0.185, 0.08, 3).map(([x, y]) => new THREE.Vector2(x, y))))), mat("walnut"), { at: [-0.16, 0.135, 0.348], shadow: false });
  put(o, once("nicheRim", () => plate(rr(0.54, 0.225, 0.1, 3), 0.026, 0.01, [rr(0.49, 0.175, 0.075, 3)], false)), mat("honey", "satin"), { at: [-0.16, 0.135, 0.34] });
  for (const [x, y, k] of [[-0.31, 0.1, 1.15], [-0.205, 0.099, 1.13], [-0.098, 0.102, 1.18], [-0.02, 0.084, 0.8], [-0.255, 0.187, 0.98], [-0.152, 0.19, 1.02]] as V3[]) {
    put(o, once("log", () => surf([[0.045, 0], [0.036, 0.029]].map(([q, z]) => ring(q!, q!, 0, 9).map(([a, , b]): V3 => [a, b, z!])), true)), mat("honey"), { at: [x, y, 0.345], scale: k, shadow: false });
    put(o, once("logEnd", () => new THREE.CircleGeometry(0.036, 9)), mat("butter"), { at: [x, y, 0.374], scale: k, shadow: false });
  }
  rod(o, [0.15, 0.235, 0.38], [0.43, 0.235, 0.38], 0.009, brass, 6);
  for (const x of [0.16, 0.42]) rod(o, [x, 0.235, 0.34], [x, 0.235, 0.38], 0.009, brass, 5);
  mitt(o, [0.29, 0.232, 0.362], "terracotta");
  // hearth, dome, arched mouth with the glow of the fire
  put(o, board(1.0, 0.74, 0.055, 0.1, 0.02, 3, false), mat("linen"), { at: [0, 0.265, 0.02] });
  put(o, once("dome", () => new THREE.SphereGeometry(1, 20, 5, 0, TAU, 0, Math.PI / 2).scale(0.43, 0.45, 0.3)), mat("terracotta"), { at: [0, 0.32, -0.045] });
  put(o, once("skirt", () => surf([ring(0.452, 0.32, 0.028, 20), ring(0.42, 0.29, 0.055, 20)], true)), cream, { at: [0, 0.316, -0.045] });
  const hole = (r: number, n: number): P2[] => arch(r, 0.075, n).map(([x, y]): P2 => [x, y + 0.012]);
  put(o, once("portal", () => plate(arch(0.245, 0.085, 11), 0.25, 0.022, [hole(0.178, 10)], false)), cream, { at: [0, 0.316, 0.09] });
  put(o, once("fire1", () => new THREE.ShapeGeometry(new THREE.Shape(hole(0.182, 10).map(([x, y]) => new THREE.Vector2(x, y))))), mat("terracotta", "glow"), { at: [0, 0.316, 0.262], shadow: false });
  ([[0.14, "apricot", 0.265], [0.092, "glowWarm", 0.268]] as [number, ColorName, number][]).forEach(([q, c, z]) =>
    put(o, once(`fire${q}`, () => new THREE.ShapeGeometry(new THREE.Shape(arch(q, 0.035, 9).map(([x, y]) => new THREE.Vector2(x, y))))), mat(c, "glow"), { at: [0, 0.329, z], shadow: false }));
  for (const x of [-0.062, 0.066]) put(o, sph(0.052, 7, 5), mat("honey", "satin"), { at: [x, 0.338, 0.282], scale: [1, 0.72, 0.9], shadow: false });
  put(o, once("ovenArc", () => rope(Array.from({ length: 9 }, (_, i): V3 => { const t = (i / 8) * Math.PI; return [Math.cos(t) * 0.18, 0.087 + Math.sin(t) * 0.18, 0]; }), () => [0.011, 0.011], 10, 4)), brass, { at: [0, 0.32, 0.336], shadow: false });
  put(o, lathe([[0.056, 0], [0.052, 0.16], [0.074, 0.168], [0.076, 0.2], [0.042, 0.208], [0.034, 0.18]], 12), cream, { at: [0.2, 0.67, -0.13] });
}

export function buildBreadTable(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), honey = mat("honey", "satin"), brass = mat("brass", "metal"), china = mat("porcelain", "gloss"), H = 0.74;
  put(g, board(2.12, 1.22, 0.075, 0.42, 0.028, 6), oak, { at: [0, H - 0.075, 0] });
  put(g, board(1.72, 0.84, 0.08, 0.26, 0.01, 3, false), honey, { at: [0, H - 0.15, 0] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, lathe([[0, 0], [0.032, 0.003], [0.037, 0.014], [0.06, 0.62]], 10), oak, { at: [x * 0.84, 0, z * 0.41], rot: [-z * 0.1, 0, x * 0.1] });
  // linen runner that falls over the front and the back
  const W = 0.8, lay = (lift: number, path: P2[]) => surf(path.map(([z, y]) => Array.from({ length: 12 }, (_, i): V3 => {
    const u = i / 11, k = Math.min(1, Math.max(0, H - 0.01 - y) / 0.2), wv = Math.sin(u * TAU * 2.25 + (z > 0 ? 0 : 1.2));
    return [(u - 0.5) * W * (1 + k * 0.03), y - (k > 0.98 ? 0.014 * wv : 0), z + Math.sign(z) * (lift + k * 0.012 * (wv + 1))];
  })), false, "up");
  const fall: P2[] = [[0.618, H - 0.23], [0.622, H - 0.12], [0.617, H - 0.022], [0.592, H + 0.005]];
  put(g, once("runner", () => lay(0, [...fall, ...fall.slice().reverse().map(([z, y]): P2 => [-z, y])])), mat("sage", "fabric"));
  for (const s of [1, -1]) for (const [a, b] of [[0.195, 0.165], [0.15, 0.14]] as P2[]) put(g, once(`runnerBand${s}${a}`, () => lay(0.004, [[s * 0.62, H - a], [s * 0.621, H - b]])), mat("cream", "fabric"), { shadow: false });
  // cake under its dome
  const c = new THREE.Group(); c.position.set(0, H + 0.005, -0.06); c.scale.setScalar(1.25); g.add(c);
  c.add(cake());
  put(c, lathe([[0.142, 0], [0.142, 0.19], [0.132, 0.245], [0.1, 0.292], [0.052, 0.316], [0, 0.32]], 24), mat("glass", "glass"), { at: [0, 0.084, 0], shadow: false });
  put(c, torus(0.142, 0.005, 4, 24), china, { at: [0, 0.087, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  put(c, sph(0.02, 9, 6), brass, { at: [0, 0.42, 0] });
  // donuts on two tiers
  const d = new THREE.Group(); d.position.set(-0.68, H, 0.02); g.add(d);
  const plateOf = (r: number, y: number) => put(d, lathe([[r * 0.6, 0], [r, 0.014], [r + 0.004, 0.024], [r - 0.012, 0.024], [r * 0.7, 0.012], [0, 0.012]], 22), china, { at: [0, y, 0] });
  put(d, lathe([[0.09, 0], [0.088, 0.012], [0.03, 0.022], [0.02, 0.05]], 14), brass);
  plateOf(0.285, 0.045); plateOf(0.19, 0.27);
  rod(d, [0, 0.04, 0], [0, 0.42, 0], 0.011, brass, 7);
  put(d, torus(0.028, 0.008, 5, 12), brass, { at: [0, 0.444, 0] });
  for (let i = 0; i < 6; i++) { const t = (i / 6) * TAU + 0.52; set(d, show.donuts[i % 3]!, [Math.cos(t) * 0.186, 0.057, Math.sin(t) * 0.186], i * 1.7); }
  for (let i = 0; i < 3; i++) { const t = (i / 3) * TAU + 0.52; set(d, show.donuts[(i + 1) % 3]!, [Math.cos(t) * 0.106, 0.282, Math.sin(t) * 0.106], i * 2.1); }
  // croissants in a basket
  const b = basket(0.18, 0.215, 0.14, 3, "blush", 0.085, 20); b.position.set(0.67, H, 0.17); b.scale.set(1.36, 1, 1.02); g.add(b);
  for (const [x, y, z, t, k] of [[-0.12, 0, -0.06, 0.4, 0], [0.12, 0, -0.07, -0.35, 0], [-0.12, 0, 0.09, -0.2, 0], [0.12, 0, 0.09, 0.3, 0], [0, 0.07, 0.02, 0.05, 0.08]] as const) set(g, show.croissant, [0.67 + x, H + 0.087 + y, 0.17 + z], t, 1.12, k);
  // trays and tongs
  const t = new THREE.Group(); t.position.set(0.64, H, -0.36); t.rotation.y = -0.08; g.add(t);
  for (let i = 0; i < 3; i++) put(t, once("tray", () => plate(rr(0.42, 0.27, 0.07, 3), 0.022, 0.009, [], false).rotateX(-Math.PI / 2)), mat(i === 1 ? "cream" : "honey", "satin"), { at: [i * 0.006, i * 0.023, i % 2 ? 0.006 : 0], rot: [0, i * 0.05 - 0.05, 0] });
  put(t, once("trayIn", () => plate(rr(0.36, 0.21, 0.045, 3), 0.004, 0.002, [], false).rotateX(-Math.PI / 2)), oak, { at: [0.012, 0.067, 0], rot: [0, 0.05, 0], shadow: false });
  put(t, once("tongs", () => join([-1, 1].map((s) => rope([[-0.15, 0, s * 0.006], [-0.06, 0, s * 0.036], [0.04, 0, s * 0.05], [0.11, 0, s * 0.036], [0.155, 0, s * 0.034]], (q) => (q > 0.84 ? [0.026, 0.007] : [0.013, 0.007]), 9, 5)))), mat("brass", "metal"), { at: [0.01, 0.08, 0], rot: [0, 0.2, 0] });
  return piece("breadTable", fold(g), { label: "零食飲料麵包區", footprint: [2.14, 1.3], height: 1.27, anchors: [
    { name: "use-left", at: [-0.62, 0, 1.03], facing: Math.PI, pose: "stand", approach: [-0.62, 1.25] },
    { name: "use-right", at: [0.62, 0, 1.03], facing: Math.PI, pose: "stand", approach: [0.62, 1.25] },
    { name: "use-back", at: [0, 0, -1.03], facing: 0, pose: "stand", approach: [0, -1.25] },
  ] });
}

/** All products side by side, three times life size, to judge them. */
export function buildBakeryGoods(): THREE.Group {
  const g = new THREE.Group(), names = Object.keys(goodsBakery);
  put(g, board(4.6, 3.6, 0.12, 0.2, 0.03), mat("cream"));
  names.forEach((n, i) => set(g, goodsBakery[n]!, [-1.65 + (i % 4) * 1.1, 0.12, -1.15 + Math.floor(i / 4) * 1.1], 0, n === "baguette" ? 1.9 : 3));
  const ic = iconCroissant(); ic.position.set(2.0, 0.4, 1.6); g.add(ic);
  return g;
}
