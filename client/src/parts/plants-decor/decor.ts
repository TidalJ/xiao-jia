/* Small decor and soft things for the bigger rooms: vases with flowers, candles, lantern, books, tray, fruit, frames,
   clock, diffuser, radio, cushions, throws, baskets, floor cushions, presents. Shapes made here from the kit palette; no CC0 models.
   Everything has its origin at the bottom centre (mount "surface") unless its comment says otherwise.
   - buildVase(kind, color?)      "tulips" jug, "eucalyptus" pleated vase, "pampas" bottle, "single" ring vase, "babysbreath" glass bowl (滿天星)
   - buildCandles, buildLantern   animate(k, t): k 0 = out, 1 = lit and flickering ("mv-flame"); userData.lightAt = [x, y, z] for one warm point light
   - buildBookStack(top)          "glasses" | "cup"
   - buildTableClock              userData.parts.time(h, m), parts.ring(t) shakes it, parts.ring(null) stops; animate(k, t) = ring with strength k
   - buildDiffuser                animate(k, t): glow ring and vapour ("mv-vapour")
   - buildRadio                   animate(k, t): dial lights up, needle wanders; parts.tune(0..1) sets the needle ("mv-needle")
   - buildCushion(kind, opts)     stands upright on its lower edge, face to +Z; lean it with rotation.x = -0.3, or pass lie: true to lay it flat
   - buildCushionPile(1|2|3)      leans on a back rest whose plane is z = -(footprint depth / 2)
   - buildThrow("folded"|"draped") the draped one has its origin on the edge, see there
   - buildBasket(kind), buildFloorCushionStack, buildGiftBoxes */
import * as THREE from "three";
import { cyl, lathe, mat, mergeStatic, piece, put, sph, torus, type ColorName, type Piece } from "../shared/kit";
import { clamp01, lerp, pipe, rprofile, smooth, tube, type P2, type P3 } from "./soft";

const PI = Math.PI, TAU = PI * 2, UP = new THREE.Vector3(0, 1, 0);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Small deterministic noise so that every build looks the same. */
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
type Obj = THREE.Object3D;
type Opt = { at?: P3; rot?: P3; scale?: P3 | number; shadow?: boolean };

/* ---------- mesh builder: triangles with a material index, smooth normals over the whole shape ---------- */
class Tris {
  pos: number[] = []; mi: number[] = [];
  tri(a: P3, b: P3, c: P3, m = 0) {
    const same = (p: P3, q: P3) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-6;
    if (same(a, b) || same(b, c) || same(a, c)) return;
    this.pos.push(...a, ...b, ...c); this.mi.push(m);
  }
  quad(a: P3, b: P3, c: P3, d: P3, m = 0) { this.tri(a, b, c, m); this.tri(a, c, d, m); }
  /** the same face seen from both sides */
  quad2(a: P3, b: P3, c: P3, d: P3, m = 0) { this.quad(a, b, c, d, m); this.quad(a, d, c, b, m); }
  tri2(a: P3, b: P3, c: P3, m = 0) { this.tri(a, b, c, m); this.tri(a, c, b, m); }
  /** closed shapes are turned inside out when their volume is negative, so the order of points never matters */
  geos(deg = 50, closed = true, nfn?: (p: THREE.Vector3, n: THREE.Vector3) => void): THREE.BufferGeometry[] {
    const p = this.pos;
    if (closed) {
      let vol = 0;
      for (let i = 0; i < p.length; i += 9) { const [a, b, c, d, e, f, g, h, k] = p.slice(i, i + 9) as [number, number, number, number, number, number, number, number, number]; vol += a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g); }
      if (vol < 0) for (let i = 0; i < p.length; i += 9) for (let j = 0; j < 3; j++) { const q = p[i + 3 + j]!; p[i + 3 + j] = p[i + 6 + j]!; p[i + 6 + j] = q; }
    }
    const all = new THREE.BufferGeometry(); all.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    const N = smooth(all, deg).attributes.normal!, out: THREE.BufferGeometry[] = [];
    for (let m = 0; m <= Math.max(0, ...this.mi); m++) {
      const pos: number[] = [], nor: number[] = [], q = V(0, 0, 0), n = V(0, 0, 0);
      this.mi.forEach((x, f) => { if (x === m) for (let v = f * 3; v < f * 3 + 3; v++) { q.fromArray(p, v * 3); n.fromBufferAttribute(N, v); nfn?.(q, n); n.normalize(); pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); } });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
      out.push(g);
    }
    return out;
  }
  geo(deg = 50, closed = true) { return this.geos(deg, closed)[0]!; }
  into(p: Obj, m: THREE.Material | THREE.Material[], o: Opt & { deg?: number; closed?: boolean; nfn?: (p: THREE.Vector3, n: THREE.Vector3) => void } = {}): THREE.Mesh[] {
    const ms = Array.isArray(m) ? m : [m];
    return this.geos(o.deg ?? 50, o.closed ?? true, o.nfn).map((g, i) => put(p, g, ms[i]!, o));
  }
}
/** nu x nv cells; wrap joins the last column to the first. pick(i, j) = material index of a cell. */
function grid(nu: number, nv: number, at: (i: number, j: number) => P3, o: { wrap?: boolean; pick?: (i: number, j: number) => number; into?: Tris } = {}): Tris {
  const t = o.into ?? new Tris(), P = Array.from({ length: o.wrap ? nu : nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => at(i, j)));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = P[i]!, b = P[(i + 1) % P.length]!; t.quad(a[j]!, b[j]!, b[j + 1]!, a[j + 1]!, o.pick?.(i, j) ?? 0); }
  return t;
}
/** Turned shape; mod(angle, ring) = [radius factor, y offset]. rings = [radius, y] bottom to top, start and end at radius 0 to close it. */
const turn = (rings: P2[], seg: number, mod?: (a: number, j: number, i: number) => P2, pick?: (i: number, j: number) => number) =>
  grid(seg, rings.length - 1, (i, j) => { const a = (i / seg) * TAU, [r, y] = rings[j]!, [k, dy] = mod?.(a, j, i) ?? [1, 0]; return [Math.sin(a) * r * k, y + dy, Math.cos(a) * r * k]; }, { wrap: true, ...(pick ? { pick } : {}) });
/** Skin through closed outlines with the same number of points; both ends get a flat cap. */
function loft(rows: P3[][], pick?: (i: number, j: number) => number, caps: [boolean, boolean] = [true, true]): Tris {
  const n = rows[0]!.length, t = grid(n, rows.length - 1, (i, j) => rows[j]![i]!, { wrap: true, ...(pick ? { pick } : {}) });
  [0, rows.length - 1].forEach((e, k) => { if (!caps[k]) return; const r = rows[e]!, c = r.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n] as P3, [0, 0, 0] as P3); for (let i = 0; i < n; i++) { const a = r[i]!, b = r[(i + 1) % n]!; k ? t.tri(c, a, b, pick?.(i, rows.length - 1) ?? 0) : t.tri(c, b, a, pick?.(i, 0) ?? 0); } });
  return t;
}
/** Rounded rectangle outlines: lying at height y, or standing at depth z. */
const flatRR = (w: number, d: number, r: number, y: number, k = 2): P3[] => rprofile(w, d, r, k).map(([x, z]) => [x, y, z]);
const upRR = (w: number, h: number, r: number, z: number, k = 2, cy = 0): P3[] => rprofile(w, h, r, k).map(([x, y]) => [x, y + cy, z]);
/** Rounded block standing on y = 0. */
const block = (w: number, h: number, d: number, r = 0.02, bev = 0.008, k = 2) => loft([flatRR(w - bev * 2, d - bev * 2, r - bev * 0.5, 0, k), flatRR(w, d, r, bev, k), flatRR(w, d, r, h - bev, k), flatRR(w - bev * 2, d - bev * 2, r - bev * 0.5, h, k)]);
/** Flat band seen from both sides along a path, `side(u)` = half width vector. */
function ribbon(path: THREE.Vector3[], side: (u: number) => THREE.Vector3): Tris {
  const t = new Tris(), P = (i: number, s: number) => path[i]!.clone().addScaledVector(side(i / (path.length - 1)), s).toArray() as P3;
  for (let i = 0; i < path.length - 1; i++) t.quad2(P(i, -1), P(i, 1), P(i + 1, 1), P(i + 1, -1));
  return t;
}
/** Leaf pointing to +Z with its face up, seen from both sides. */
function leafGeo(L: number, W: number, o: { n?: number; arch?: number; fold?: number; w?: (u: number) => number } = {}): THREE.BufferGeometry {
  const n = o.n ?? 3, w = o.w ?? ((u: number) => Math.pow(Math.max(0, Math.sin(PI * Math.pow(u, 0.85))), 0.8)), arch = o.arch ?? 0.6, R = L / arch, f = o.fold ?? 0.3, t = new Tris();
  const P = (i: number, s: number): P3 => { const u = i / n, th = u * arch, hw = (s * w(u) * W) / 2, up = Math.abs(hw) * Math.sin(f); return [hw * Math.cos(f), -R * (1 - Math.cos(th)) + up * Math.cos(th), R * Math.sin(th) + up * Math.sin(th)]; };
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) t.quad2(P(i, 0), P(i + 1, 0), P(i + 1, s), P(i, s));
  return t.geo(48, false);
}
/** Turn an object so that its +Z looks along z and its +Y lies towards y. */
function aim(o: Obj, z: THREE.Vector3, y: THREE.Vector3) {
  const a = z.clone().normalize(), x = y.clone().cross(a).normalize(), b = a.clone().cross(x);
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, b, a)); return o;
}
/** Point an object's +Y along d. */
const stand = (o: Obj, d: THREE.Vector3, spin = 0) => { o.quaternion.setFromUnitVectors(UP, d.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin)); return o; };
/** Height of a group's surface under / in front of a point, by a ray along -dir. */
function hit(o: Obj, from: P3, dir: P3): THREE.Vector3 {
  o.updateMatrixWorld(true); const r = new THREE.Raycaster(V(...from), V(...dir).normalize()).intersectObject(o, true)[0];
  return r ? r.point : V(...from);
}
const group = (p: Obj, at: P3 = [0, 0, 0], rot: P3 = [0, 0, 0], name = "") => { const g = new THREE.Group(); g.position.set(...at); g.rotation.order = "YXZ"; g.rotation.set(...rot); g.name = name; p.add(g); return g; };
/** Merge, measure (overhanging leaves included; flames and vapour not) and finish. */
function done(name: string, g: THREE.Group, animate?: (k: number, t: number) => void): Piece {
  mergeStatic(g); g.updateMatrixWorld(true);
  const b = new THREE.Box3(), add = (o: Obj) => { if (o.name === "mv-flame" || o.name === "mv-vapour") return; if (o instanceof THREE.Mesh) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox!.clone().applyMatrix4(o.matrixWorld)); } o.children.forEach(add); };
  add(g); const r = (v: number) => Math.ceil(v * 100) / 100;
  return piece(name, g, { footprint: [r(2 * Math.max(-b.min.x, b.max.x)), r(2 * Math.max(-b.min.z, b.max.z))], height: r(b.max.y), anchors: [], mount: "surface" }, animate);
}
/** Transparent parts are drawn in a fixed order and throw no shadow. */
const order = (g: Obj, ...ms: THREE.Material[]) => g.traverse((o) => { if (o instanceof THREE.Mesh) { const i = ms.indexOf(o.material as THREE.Material); if (i >= 0) { o.renderOrder = i + 1; o.castShadow = false; } } });

/* ================================================================== vases ================================================================== */
export type VaseKind = "tulips" | "eucalyptus" | "pampas" | "single" | "babysbreath";
export function buildVase(kind: VaseKind = "tulips", color?: ColorName): Piece {
  const g = new THREE.Group();
  return { tulips: vTulips, eucalyptus: vEucalyptus, pampas: vPampas, single: vSingle, babysbreath: vBabysbreath }[kind](g, color);
}
/** Jug with handle and lip, dipped in a second glaze; six tulips. */
function vTulips(g: THREE.Group, color: ColorName = "sky"): Piece {
  const clay = mat("cream", "satin"), dip = mat(color, "satin"), green = mat("leaf");
  turn([[0, 0], [0.05, 0], [0.066, 0.012], [0.084, 0.06], [0.082, 0.1], [0.055, 0.16], [0.064, 0.212], [0.057, 0.212], [0, 0.165]], 14,
    (a, j) => (j >= 6 && j <= 7 ? [1 + 0.34 * Math.pow(Math.max(0, Math.cos(a - PI / 2)), 6), 0.012 * Math.pow(Math.max(0, Math.cos(a - PI / 2)), 4)] : [1, 0]), (_, j) => (j < 4 ? 1 : 0)).into(g, [clay, dip]);
  put(g, pipe([[-0.052, 0.182, 0], [-0.115, 0.185, 0], [-0.118, 0.095, 0], [-0.076, 0.075, 0]], 0.0095, 0.045, 6, 3), clay);
  // three broad petals outside, the gaps between them dip down
  const head = turn([[0, 0], [0.022, 0.004], [0.036, 0.03], [0.034, 0.056], [0.024, 0.076], [0, 0.05]], 9, (a, j) => { const c = Math.cos(3 * a); return [1 + 0.07 * c, j === 4 ? 0.012 * c : 0]; }).geo(62);
  const lf = leafGeo(0.24, 0.05, { n: 4, arch: 0.9, fold: 0.45, w: (u) => Math.pow(Math.sin(PI * Math.pow(0.12 + u * 0.88, 0.9)), 0.7) });
  ([[0.1, 0.05, 0.4, 0], [1.25, 0.1, 0.35, 0], [2.3, 0.1, 0.33, 1], [3.5, 0.1, 0.365, 0], [4.5, 0.11, 0.34, 1], [5.6, 0.115, 0.315, 0]] as const).forEach(([a, out, y, c], i) => {
    const sx = Math.sin(a), sz = Math.cos(a), p = V(sx * out, y, sz * out);
    put(g, tube([[-sx * 0.012, 0.15, -sz * 0.012], [sx * out * 0.45, y * 0.72, sz * out * 0.45], [p.x, p.y, p.z]], 0.0052, { seg: 4, radial: 3 }), green, { shadow: false });
    stand(put(g, head, mat(c ? "blush" : "rose", "matte"), { at: [p.x, p.y - 0.004, p.z], scale: 1.08 - rnd(i) * 0.12 }), V(sx * out * 2.2, 0.3, sz * out * 2.2), rnd(i + 5) * 6);
  });
  for (const [a, e] of [[0.75, 1.15], [2.9, 1.2], [4.1, 1.0], [5.2, 1.25]] as const) aim(put(g, lf, green, { at: [Math.sin(a) * 0.028, 0.185, Math.cos(a) * 0.028] }), V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), V(-Math.sin(a), 0.4, -Math.cos(a)));
  return done("vaseTulips", g);
}
/** Tall pleated vase with silver-dollar eucalyptus. */
function vEucalyptus(g: THREE.Group, color: ColorName = "blush"): Piece {
  const leafM = mat("sage"), wood = mat("honey"), N = 11;
  turn([[0, 0], [0.05, 0], [0.081, 0.09], [0.078, 0.13], [0.046, 0.225], [0.053, 0.25], [0.044, 0.248], [0, 0.2]], N * 2, (_, j, i) => [j > 0 && j < 6 && i % 2 ? 0.87 : 1, 0]).into(g, mat(color, "satin"), { deg: 24 });
  // round leaves in pairs, smaller towards the tip, their faces turned up and out
  const lf = leafGeo(0.082, 0.088, { n: 3, arch: 0.4, fold: 0.18, w: (u) => [0, 0.98, 0.92, 0][Math.round(u * 3)]! });
  ([[0.5, 0.14, 0.57, 5], [2.2, 0.17, 0.47, 4], [3.8, 0.13, 0.52, 4], [5.3, 0.19, 0.41, 4]] as const).forEach(([a, out, y, n], q) => {
    const sx = Math.sin(a), sz = Math.cos(a), O = V(sx, 0, sz), c = new THREE.CatmullRomCurve3([V(-sx * 0.012, 0.21, -sz * 0.012), V(sx * out * 0.3, lerp(0.21, y, 0.55), sz * out * 0.3), V(sx * out, y, sz * out)]);
    put(g, new THREE.TubeGeometry(c, 4, 0.0045, 3), wood, { shadow: false });
    for (let i = 0; i < n; i++) {
      const u = 0.34 + (0.66 * i) / (n - 1), p = c.getPoint(u), T = c.getTangent(u), s0 = T.clone().cross(O.clone().add(V(0, 0.4, 0))).normalize().applyAxisAngle(T, (i % 2 ? 0.75 : -0.2) + rnd(i + q * 7) * 0.3), size = lerp(1.1, 0.66, i / (n - 1)), face = O.clone().multiplyScalar(0.55).add(V(0, 0.75, 0)).addScaledVector(T, 0.2);
      for (const s of i === n - 1 ? [1, -1, 0] : [1, -1]) aim(put(g, lf, leafM, { at: [p.x, p.y, p.z], scale: size }), s ? s0.clone().multiplyScalar(s).addScaledVector(T, 0.42) : T, s ? face : O);
    }
  });
  return done("vaseEucalyptus", g);
}
/** Round bottle with a long neck; pampas plumes. */
function vPampas(g: THREE.Group, color: ColorName = "terracotta"): Piece {
  put(g, lathe([[0, 0], [0.052, 0], [0.074, 0.016], [0.098, 0.058], [0.1, 0.098], [0.082, 0.14], [0.05, 0.171], [0.031, 0.195], [0.025, 0.225], [0.025, 0.275], [0.035, 0.295], [0.027, 0.294], [0, 0.265]], 18), mat(color, "matte"));
  ([[0.2, 0.05, 0.8, 0.29, 0], [1.6, 0.16, 0.7, 0.26, 1], [2.9, 0.12, 0.64, 0.23, 0], [4.3, 0.17, 0.67, 0.25, 0], [5.4, 0.2, 0.56, 0.22, 1]] as const).forEach(([a, out, y, L], q) => {
    const sx = Math.sin(a), sz = Math.cos(a), cv = new THREE.CatmullRomCurve3([V(0, 0.25, 0), V(sx * out * 0.35, lerp(0.27, y, 0.5), sz * out * 0.35), V(sx * out * 0.8, y * 0.93, sz * out * 0.8), V(sx * out * 1.35, y, sz * out * 1.35)]);
    const len = cv.getLength(), u0 = 1 - L / len, m = mat("linen", "fabric"), core = mat("sand", "fabric");
    put(g, new THREE.TubeGeometry(cv, 5, 0.004, 3), mat("oak"), { shadow: false });
    // fluffy plume: a soft core covered in fine two-sided wisps, all shaded as one volume
    const t = new Tris(), n = 58, K = 7, C = Array.from({ length: 13 }, (_, i) => cv.getPoint(lerp(u0, 1, i / 12))), fatAt = (w: number) => Math.pow(Math.sin(PI * Math.pow(lerp(0.05, 0.97, w), 0.8)), 0.75);
    const Fr = Array.from({ length: K + 1 }, (_, j) => { const u = lerp(u0, 0.99, j / K), T = cv.getTangent(u), S = T.clone().cross(V(0.3, 0.1, 1)).normalize(); return { p: cv.getPoint(u), S, N: S.clone().cross(T) }; });
    const soft = (p: THREE.Vector3, nn: THREE.Vector3) => { let b = C[0]!, bd = 9; for (const v of C) { const d = v.distanceToSquared(p); if (d < bd) { bd = d; b = v; } } nn.copy(p).sub(b).normalize().add(V(0, 0.3, 0)); };
    grid(5, K, (i, j) => { const { p, S, N } = Fr[j]!, a = (i / 5) * TAU, r = j === 0 || j === K ? 0.0005 : 0.03 * fatAt(j / K); return p.clone().addScaledVector(S, Math.cos(a) * r).addScaledVector(N, Math.sin(a) * r).toArray() as P3; }, { wrap: true }).into(g, core, { nfn: soft });
    for (let i = 0; i < n; i++) {
      const w = (i + 0.5) / n, u = lerp(u0, 0.99, w), p = cv.getPoint(u), T = cv.getTangent(u), s = T.clone().cross(V(0.3, 0.1, 1)).normalize().applyAxisAngle(T, i * 2.4 + q), fat = fatAt(w), l = lerp(0.075, 0.105, rnd(i + q * 60)) * lerp(0.65, 1, fat);
      const base = p.clone().addScaledVector(s, 0.022 * fat), tip = base.clone().addScaledVector(T, l * 0.93).addScaledVector(s, l * (0.36 * fat + 0.04)).add(V(0, -0.014 * w, 0)), side = T.clone().cross(s).multiplyScalar(0.0115 * fat + 0.003);
      t.tri2(base.clone().add(side).toArray() as P3, base.clone().sub(side).toArray() as P3, tip.toArray() as P3);
    }
    t.into(g, m, { closed: false, deg: 180, shadow: false, nfn: soft }); // no shadow of its own, so that the plume stays soft; the core throws it
  });
  return done("vasePampas", g);
}
/** Ring-shaped vase with one blossoming branch. */
function vSingle(g: THREE.Group, color: ColorName = "denim"): Piece {
  const clay = mat(color, "satin"), wood = mat("walnut"), R = 0.078, r = 0.034, cy = R + r + 0.008;
  put(g, torus(R, r, 7, 18), clay, { at: [0, cy, 0], rot: [0, 0, PI / 18], scale: [1, 1, 1.05] });
  put(g, lathe([[0, 0], [0.044, 0], [0.047, 0.008], [0.03, 0.024]], 12), clay);
  put(g, lathe([[0.027, cy + R + r - 0.014], [0.019, cy + R + r + 0.012], [0.019, cy + R + r + 0.035], [0.027, cy + R + r + 0.048], [0.021, cy + R + r + 0.048], [0.013, cy + R + r + 0.03], [0, cy + R + r + 0.03]], 10), clay);
  const y0 = cy + R + r + 0.02, main = new THREE.CatmullRomCurve3([V(0, y0, 0), V(0.02, y0 + 0.07, 0.01), V(-0.012, y0 + 0.16, 0.0), V(0.05, y0 + 0.25, 0.02), V(0.15, y0 + 0.315, 0.0), V(0.235, y0 + 0.325, -0.03)]);
  const tw = [main, new THREE.CatmullRomCurve3([main.getPoint(0.36), V(-0.07, y0 + 0.22, 0.03), V(-0.13, y0 + 0.26, 0.05)]), new THREE.CatmullRomCurve3([main.getPoint(0.6), V(0.08, y0 + 0.33, 0.06), V(0.07, y0 + 0.4, 0.09)])];
  tw.forEach((c, i) => put(g, new THREE.TubeGeometry(c, i ? 3 : 9, i ? 0.0045 : 0.0068, 4), wood));
  // five-petal blossom: a shallow dish, two rim points a petal and a notch between, both sides
  const t = new Tris(), P = (i: number): P3 => { const q = i % 3, a = (Math.floor(i / 3) + [0.24, 0.76, 1][q]!) * (TAU / 5), k = q === 2 ? 0.5 : 1; return [Math.sin(a) * k, q === 2 ? 0.14 : 0.36, Math.cos(a) * k]; };
  for (let i = 0; i < 15; i++) t.tri2([0, 0, 0], P(i), P((i + 1) % 15));
  const fl = t.geo(75, false), dot = new THREE.OctahedronGeometry(1, 0), petal = mat("blush"), heart = mat("rose");
  const F: [number, number, number, number, number][] = [[0, 0.45, 1.6, 0.034, 0.3], [0, 0.6, 5.0, 0.036, 0.5], [0, 0.72, 0.4, 0.04, 0.9], [0, 0.82, 2.4, 0.034, 0.7], [0, 0.93, 0.9, 0.033, 0.6], [1, 0.45, 0.2, 0.035, 0.7], [1, 0.8, 5.2, 0.038, 0.8], [2, 0.5, 0.5, 0.034, 0.5], [2, 0.98, 1.3, 0.036, 1.1], [0, 0.3, 0.6, 0.028, 0.2]];
  F.forEach(([q, u, a, s, up]) => { const p = tw[q]!.getPoint(u), d = V(Math.sin(a), up, Math.cos(a)).normalize(); p.addScaledVector(d, 0.006); stand(put(g, fl, petal, { at: [p.x, p.y, p.z], scale: s * 1.12 }), d, a); p.addScaledVector(d, s * 0.1); put(g, dot, heart, { at: [p.x, p.y, p.z], scale: s * 0.2, shadow: false }); });
  for (const [q, u] of [[0, 1], [0, 0.88], [1, 1], [1, 0.62], [2, 0.75]] as const) { const p = tw[q]!.getPoint(u); put(g, dot, heart, { at: [p.x, p.y + 0.008, p.z], scale: [0.01, 0.014, 0.01], shadow: false }); }
  return done("vaseSingle", g);
}
/** 滿天星: a cloud of baby's breath in a round glass bowl with a bow. */
function vBabysbreath(g: THREE.Group, color: ColorName = "blush"): Piece {
  const glass = mat("glass", "glass"), water = mat("water", "glass"), green = mat("leaf"), white = mat("porcelain");
  put(g, lathe([[0, 0], [0.05, 0.001], [0.084, 0.032], [0.094, 0.076], [0.078, 0.122], [0.045, 0.152], [0.055, 0.186]], 16), glass, { shadow: false });
  put(g, lathe([[0, 0.008], [0.046, 0.009], [0.077, 0.036], [0.086, 0.076], [0.08, 0.1], [0, 0.1]], 11), water, { shadow: false });
  const bow = mat(color, "fabric"); // ribbon round the neck
  turn([[0.053, 0.146], [0.05, 0.168]], 14).into(g, bow, { closed: false, shadow: false });
  bowOn(g, bow, [0, 0.156, 0.054], 0.036, [PI / 2 - 0.15, 0, 0], 2);
  const c0 = V(0, 0.27, 0), t = new Tris(), twigs = new Tris();
  const puff = (p: THREE.Vector3, d: THREE.Vector3, s: number, k: number) => { // tiny floret: a five-sided cup looking outwards, seen from both sides
    const f = d.clone().multiplyScalar(1.1).add(V(rnd(k) - 0.5, rnd(k + 3) - 0.3, rnd(k + 7) - 0.5)).normalize(), x = V(0.2, 0.1, 1).cross(f).normalize(), z = x.clone().cross(f), c = p.clone().addScaledVector(f, s * 0.35).toArray() as P3;
    const D = [0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * TAU + k; return p.clone().addScaledVector(x, Math.cos(a) * s).addScaledVector(z, Math.sin(a) * s).toArray() as P3; });
    for (let i = 0; i < 5; i++) t.tri2(c, D[i]!, D[(i + 1) % 5]!);
  };
  const heads: [number, number][] = [[0, 0], [0.4, 0.55], [1.65, 0.6], [2.9, 0.55], [4.15, 0.6], [5.4, 0.55], [0.9, 1.03], [2.45, 1.07], [4.05, 1.02], [5.6, 1.07]];
  heads.forEach(([a, e], q) => {
    const d = V(Math.sin(a) * Math.sin(e), Math.cos(e), Math.cos(a) * Math.sin(e)), h = V(0, 0.2, 0).addScaledVector(d, q ? 0.135 : 0.15), root: P3 = [-d.x * 0.03, 0.03, -d.z * 0.03];
    put(g, tube([root, [d.x * 0.02, 0.165, d.z * 0.02], [h.x, h.y, h.z]], 0.0032, { seg: 3, radial: 3 }), green, { shadow: false });
    for (let i = 0; i < 8; i++) {
      const b = i * 2.4 + q, k = 0.0172 * Math.sqrt(i) * (1 + 0.15 * rnd(i + q * 9)), x = V(0.2, 0.1, 1).cross(d).normalize(), z = x.clone().cross(d), p = h.clone().addScaledVector(x, Math.cos(b) * k).addScaledVector(z, Math.sin(b) * k).addScaledVector(d, 0.035 - k * 0.55 + rnd(i * 3 + q) * 0.018);
      puff(p, p.clone().sub(c0).normalize(), 0.0125 + rnd(i + q) * 0.005, i + q * 1.3);
      if (i > 2 && i % 2) { const s = x.clone().multiplyScalar(0.0022), w = h.clone().addScaledVector(d, -0.03); twigs.tri2(w.clone().add(s).toArray() as P3, w.clone().sub(s).toArray() as P3, p.toArray() as P3); }
    }
  });
  t.into(g, white, { closed: false, deg: 85, nfn: (p, n) => n.multiplyScalar(0.38).add(p.clone().sub(c0).normalize().multiplyScalar(0.8)) });
  twigs.into(g, green, { closed: false, shadow: false });
  const o = done("vaseBabysbreath", g); order(o, water, glass); return o;
}
/** Bow: loops in the XZ plane around a knot, +Y = away from the parcel. n = pairs of loops. */
function bowOn(p: Obj, m: THREE.Material, at: P3, s: number, rot: P3 = [0, 0, 0], n = 2, tails = true) {
  const g = group(p, at, rot);
  for (let i = 0; i < n; i++) for (const q of [-1, 1]) {
    const a = i * 1.15 + (q > 0 ? PI : 0) + 0.2, dx = Math.cos(a), dz = Math.sin(a), k = i ? 0.8 : 1, L = [[0, 0.1], [0.55, 0.12], [1.05, 0.32], [1.1, 0.62], [0.75, 0.74], [0.3, 0.5], [0, 0.2]] as P2[];
    ribbon(L.map(([r, y]) => V(dx * r * s * k, y * s * (i ? 1.2 : 1), dz * r * s * k)), (u) => V(-dz, 0, dx).multiplyScalar(s * (0.14 + 0.24 * Math.sin(PI * u)))).into(g, m, { closed: false, deg: 60 });
  }
  if (tails) for (const q of [-1, 1]) { const a = 1.35 + q * 0.42; ribbon([V(0, 0.12 * s, 0), V(Math.cos(a) * 0.7 * s, 0.14 * s, Math.sin(a) * 0.7 * s), V(Math.cos(a) * 1.5 * s, 0.03 * s, Math.sin(a) * 1.5 * s)], (u) => V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(s * (0.12 + 0.12 * u))).into(g, m, { closed: false }); }
  put(g, sph(s * 0.24, 6, 4), m, { at: [0, s * 0.2, 0], scale: [1.1, 0.9, 0.9] });
  return g;
}

/* ================================================================== light ================================================================== */
/** Flames in one child "mv-flame" with their own glow material; returns the flicker function. */
function flames(g: THREE.Group, list: [number, number, number, number, number][]) {
  const box = group(g, [0, 0, 0], [0, 0, 0], "mv-flame"), m = mat("apricot", "glow").clone(); m.name = "flame"; m.emissive.copy(mat("glowWarm", "glow").color);
  const f = turn([[0, 0], [0.2, 0.08], [0.27, 0.26], [0.2, 0.52], [0.075, 0.82], [0, 1]], 7).geo(80);
  const all = list.map(([x, y, z, h, pool]) => { const o = put(box, f, m, { at: [x, y, z], shadow: false }); o.receiveShadow = false; const p = put(box, new THREE.CircleGeometry(pool, 12), m, { at: [x, y - 0.0075, z], rot: [-PI / 2, 0, 0], shadow: false }); p.receiveShadow = false; return { o, h }; });
  return (k: number, t: number) => {
    const q = clamp01(k); box.visible = q > 0.01;
    m.emissiveIntensity = q * (0.85 + 0.1 * Math.sin(t * 11) + 0.05 * Math.sin(t * 27 + 1));
    all.forEach(({ o, h }, i) => { const p = i * 2.1, w = h * q * (1 - 0.05 * Math.sin(t * 9 + p)); o.scale.set(w, h * q * (1 + 0.11 * Math.sin(t * 9 + p) + 0.06 * Math.sin(t * 23 + p * 2)), w); o.rotation.set(0.05 * Math.sin(t * 4.1 + p), 0, 0.09 * Math.sin(t * 5.3 + p)); });
  };
}
/** Candle with a softened rim and a small hollow. */
function candle(g: Obj, x: number, y: number, z: number, r: number, h: number, m: THREE.Material, wick: THREE.Material = mat("charcoal"), seg = 13) {
  turn([[0, 0], [r, 0], [r, h - 0.01], [r - 0.006, h], [r - 0.013, h - 0.005], [0, h - 0.01]], seg, (a, j) => [1, j === 3 ? 0.003 * Math.sin(2 * a + x * 40) : 0]).into(g, m, { at: [x, y, z] });
  put(g, cyl(0.0028, 0.0028, 0.024, 4, true), wick, { at: [x, y + h, z], shadow: false });
}
export function buildCandles(): Piece {
  const g = new THREE.Group(), a = mat("cream", "satin"), b = mat("blush", "satin");
  put(g, lathe([[0, 0], [0.088, 0], [0.12, 0.007], [0.134, 0.02], [0.129, 0.023], [0.114, 0.012], [0, 0.01]], 22), mat("brass", "metal"));
  const c: [number, number, number, number, THREE.Material][] = [[-0.032, -0.042, 0.04, 0.2, a], [0.058, -0.004, 0.036, 0.135, b], [-0.018, 0.058, 0.043, 0.08, a]];
  for (const [x, z, r, h, m] of c) candle(g, x, 0.01, z, r, h, m);
  put(g, sph(0.0085, 6, 5), a, { at: [0.004, 0.176, -0.0245], scale: [1, 2.3, 1], shadow: false }); // one drip that ran down
  const fl = flames(g, c.map(([x, z, r, h]) => [x, 0.01 + h + 0.004, z, 0.066, r - 0.012])); fl(0, 0);
  const p = done("candles", g, fl); p.userData.lightAt = [0, 0.28, 0]; return p;
}
/** Garden lantern in painted metal with a brass loop; stands on a table, a step or the floor. */
export function buildLantern(color: ColorName = "pine"): Piece {
  const g = new THREE.Group(), iron = mat(color, "satin"), glass = mat("glass", "glass"), brass = mat("brass", "metal"), y0 = 0.032, y1 = 0.252;
  block(0.2, 0.024, 0.2, 0.035, 0.008).into(g, iron, { at: [0, 0.01, 0], deg: 40 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) { put(g, cyl(0.0085, 0.0085, y1 - y0, 6, true), iron, { at: [x * 0.071, (y0 + y1) / 2, z * 0.071] }); put(g, sph(0.013, 6, 4), brass, { at: [x * 0.07, 0.0125, z * 0.07], shadow: false }); }
  // roof: eaves, a soft swoop, a little chimney
  loft([flatRR(0.17, 0.17, 0.026, y1 - 0.004), flatRR(0.208, 0.208, 0.036, y1 + 0.004), flatRR(0.208, 0.208, 0.036, y1 + 0.014), flatRR(0.13, 0.13, 0.034, y1 + 0.042), flatRR(0.074, 0.074, 0.03, y1 + 0.075), flatRR(0.066, 0.066, 0.03, y1 + 0.092)]).into(g, iron, { deg: 40 });
  put(g, lathe([[0.026, y1 + 0.086], [0.026, y1 + 0.102], [0.042, y1 + 0.104], [0.036, y1 + 0.114], [0, y1 + 0.121]], 12), iron);
  put(g, torus(0.032, 0.0055, 5, 14), brass, { at: [0, y1 + 0.121 + 0.026, 0], rot: [0, 0.5, 0] });
  loft([flatRR(0.142, 0.142, 0.012, y0 + 0.002, 1), flatRR(0.142, 0.142, 0.012, y1 - 0.002, 1)], undefined, [false, false]).into(g, glass, { shadow: false });
  candle(g, 0, 0.036, 0, 0.038, 0.095, mat("cream", "satin"), iron);
  const fl = flames(g, [[0, 0.135, 0, 0.074, 0.026]]); fl(0, 0);
  const p = done("lantern", g, fl); order(p, glass); p.userData.lightAt = [0, 0.18, 0]; return p;
}

/* ================================================================== table things ================================================================== */
/** Lying hardback: spine towards -X, w = across (x), l = along (z), h = thickness. */
function lyingBook(p: Obj, w: number, l: number, h: number, color: ColorName, y: number, rot: number, x = 0, z = 0) {
  const b = group(p, [x, y, z], [0, rot, 0]), T = Math.min(0.006, h * 0.16), s = -w / 2, q = h * 0.28;
  // cover section: a C with a rounded spine, extruded along the book
  const C: P2[] = [[w / 2, 0], [w / 2, T], [s + 0.012, T], [s + 0.012, h - T], [w / 2, h - T], [w / 2, h], [s + 0.004, h], [s - q * 0.75, h * 0.75], [s - q, h / 2], [s - q * 0.75, h * 0.25], [s + 0.004, 0]];
  const sh = new THREE.Shape(C.map(([a, c]) => new THREE.Vector2(a, c)));
  put(b, new THREE.ExtrudeGeometry(sh, { depth: l, bevelEnabled: false }).translate(0, 0, -l / 2), mat(color, "fabric"));
  const pg = new THREE.BoxGeometry(w - 0.02, h - T * 2, l - 0.014); put(b, pg, mat("cream", "satin"), { at: [0.002, h / 2, 0], shadow: false });
  return b;
}
function mug(p: Obj, at: P3, r: number, h: number, yaw: number, m: THREE.Material, drink: THREE.Material, seg = 14) {
  const g = group(p, at, [0, yaw, 0]);
  turn([[0, 0], [r * 0.72, 0], [r * 0.94, h * 0.12], [r, h * 0.9], [r * 0.97, h], [r * 0.87, h * 0.97], [r * 0.85, h * 0.8], [0, h * 0.8]], seg, undefined, (_, j) => (j === 6 ? 1 : 0)).into(g, [m, drink]);
  put(g, pipe([[r * 0.93, h * 0.78, 0], [r * 1.62, h * 0.78, 0], [r * 1.56, h * 0.22, 0], [r * 0.9, h * 0.26, 0]], r * 0.13, r * 0.42, 5, 2), m);
  return g;
}
export function buildBookStack(top: "glasses" | "cup" = "glasses"): Piece {
  const g = new THREE.Group(), L: [number, number, number, ColorName, number, number, number][] = [[0.2, 0.27, 0.042, "denim", 0.06, 0, 0], [0.19, 0.25, 0.03, "blush", -0.14, 0.004, 0.004], [0.175, 0.24, 0.038, "butter", 0.2, -0.004, 0], [0.16, 0.215, 0.026, "denim", -0.05, 0.002, -0.004], ...(top === "cup" ? [] : [[0.145, 0.2, 0.024, "blush", -0.34, 0, 0] as [number, number, number, ColorName, number, number, number]])];
  let y = 0; for (const [w, l, h, c, r, x, z] of L) { lyingBook(g, w, l, h, c, y, r, x, z); y += h + 0.0004; }
  // ribbon marker out of the middle book
  ribbon([V(0.02, 0.09, 0.118), V(0.024, 0.088, 0.135), V(0.03, 0.06, 0.142), V(0.026, 0.035, 0.138)], () => V(0.0055, 0, 0.001)).into(g, mat("denim", "fabric"), { closed: false, shadow: false });
  if (top === "cup") { put(g, lathe([[0, 0], [0.036, 0], [0.054, 0.007], [0.053, 0.0095], [0.034, 0.004], [0, 0.004]], 16), mat("cream", "satin"), { at: [0, y, 0] }); mug(g, [0, y + 0.004, 0], 0.034, 0.05, 0.9, mat("cream", "satin"), mat("walnut", "satin")); }
  else { // reading glasses, folded open
    const s = group(g, [0.004, y + 0.0215, 0.02], [-0.16, 0.5, 0]), rim = mat("charcoal", "satin");
    for (const q of [-1, 1]) { put(s, torus(0.0245, 0.0032, 4, 14), rim, { at: [q * 0.031, 0, 0] }); put(s, tube([[q * 0.0555, 0.004, 0], [q * 0.06, 0.004, -0.02], [q * 0.054, -0.001, -0.062], [q * 0.05, -0.013, -0.085]], 0.0026, { seg: 5, radial: 4 }), rim); }
    put(s, tube([[-0.0075, 0.004, 0], [0, 0.009, 0.001], [0.0075, 0.004, 0]], 0.003, { seg: 3, radial: 4 }), rim);
  }
  return done("bookStack", g);
}
/** Breakfast tray: mug, two-tone cookie plate and one sprig. */
export function buildTray(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), cream = mat("cream", "satin"), pot = mat("rose", "satin"), brown = mat("walnut", "satin");
  put(g, lathe([[0, 0], [0.186, 0], [0.206, 0.012], [0.212, 0.036], [0.206, 0.041], [0.194, 0.014], [0, 0.012]], 24), oak);
  for (const s of [-1, 1]) put(g, pipe([[s * 0.2, 0.03, -0.05], [s * 0.238, 0.052, -0.046], [s * 0.238, 0.052, 0.046], [s * 0.2, 0.03, 0.05]], 0.0085, 0.03, 5, 2), oak);
  mug(g, [-0.075, 0.012, 0.045], 0.047, 0.076, -2.5, pot, brown, 12);
  // plate with a pile of chocolate-chip cookies
  put(g, lathe([[0.05, 0], [0.083, 0.012], [0.081, 0.016], [0.05, 0.005], [0, 0.005]], 16), cream, { at: [0.075, 0.012, 0.045] });
  const ck = turn([[0, 0], [0.03, 0.001], [0.031, 0.009], [0, 0.014]], 8).geo(75), chip = new THREE.TetrahedronGeometry(0.0062, 0);
  for (const [x, y, z, rx, rz] of [[0.048, 0.017, 0.066, 0, 0], [0.105, 0.017, 0.058, 0, 0], [0.076, 0.017, 0.014, 0, 0], [0.077, 0.031, 0.045, 0.1, -0.08]] as const) {
    const c = group(g, [x, y, z], [rx, x * 40, rz]); put(c, ck, oak); for (let i = 0; i < 3; i++) put(c, chip, brown, { at: [Math.cos(i * 2.2) * 0.015, 0.0125, Math.sin(i * 2.2) * 0.015], shadow: false });
  }
  // bud vase with a leafy sprig
  put(g, lathe([[0.022, 0], [0.034, 0.022], [0.03, 0.045], [0.0135, 0.066], [0.018, 0.086], [0.011, 0.084], [0, 0.075]], 11), cream, { at: [0.012, 0.012, -0.11] });
  const lf = leafGeo(0.056, 0.034, { n: 3, arch: 0.5, fold: 0.3 }), green = mat("leaf"), c = new THREE.CatmullRomCurve3([V(0.012, 0.085, -0.11), V(0.008, 0.14, -0.108), V(0.026, 0.2, -0.1)]);
  put(g, new THREE.TubeGeometry(c, 3, 0.0032, 3), green, { shadow: false });
  [[0.3, 0.6], [0.45, 3.6], [0.6, 1.6], [0.75, 4.6], [0.9, 2.6], [1, 0.3]].forEach(([u, a], i) => { const p = c.getPoint(u!), e = i === 5 ? 1.3 : 0.55; aim(put(g, lf, green, { at: [p.x, p.y, p.z], scale: 1.1 - i * 0.07 }), V(Math.sin(a!) * Math.cos(e), Math.sin(e), Math.cos(a!) * Math.cos(e)), UP); });
  return done("tray", g);
}
export function buildFruitBowl(color: ColorName = "sky"): Piece {
  const g = new THREE.Group(), org = mat("apricot", "satin"), ban = mat("butter", "satin"), grn = mat("leaf", "satin"), stalk = mat("walnut");
  put(g, lathe([[0.066, 0], [0.068, 0.01], [0.046, 0.03], [0.09, 0.048], [0.15, 0.1], [0.166, 0.13], [0.156, 0.131], [0.12, 0.088], [0, 0.066]], 22), mat(color, "satin"));
  const orange = (x: number, y: number, z: number, r: number) => { const d = V(x * 4, 1, z * 4 + 0.15).normalize(), o = group(g, [x, y, z]); stand(o, d); put(o, sph(r, 10, 6), org); put(o, cyl(0.004, 0.0075, 0.005, 5), grn, { at: [0, r, 0], shadow: false }); };
  orange(0.07, 0.125, 0.052, 0.05); orange(0.078, 0.127, -0.046, 0.048); orange(-0.004, 0.122, 0.082, 0.047); orange(0.02, 0.18, 0.01, 0.049);
  // pear lying on its side a little
  const pr = group(g, [-0.03, 0.115, -0.075], [-0.55, 0.3, 0.25]);
  turn([[0, 0], [0.03, 0.004], [0.047, 0.03], [0.043, 0.056], [0.026, 0.082], [0.019, 0.1], [0, 0.112]], 11).into(pr, grn); put(pr, cyl(0.003, 0.004, 0.026, 4), stalk, { at: [0.002, 0.12, 0], rot: [0, 0, -0.2], shadow: false });
  // three bananas from one stalk, resting on the rim
  const bn = group(g, [-0.062, 0.21, 0.026], [0, 0, 0]);
  for (let i = 0; i < 3; i++) {
    const yaw = -0.55 + i * 0.55, prof = Array.from({ length: 5 }, (_, j) => [Math.cos((j / 5) * TAU), Math.sin((j / 5) * TAU)] as P2), path = Array.from({ length: 8 }, (_, j) => { const u = j / 7, a = lerp(-0.25, 1.75, u); return V(-Math.sin(a) * 0.088, Math.cos(a) * 0.088 - 0.085, 0).applyAxisAngle(UP, yaw); });
    const sz = [0.006, 0.0085, 0.0165, 0.0195, 0.0195, 0.0165, 0.009, 0.005];
    loft(path.map((p, j) => { const T = path[Math.min(7, j + 1)]!.clone().sub(path[Math.max(0, j - 1)]!).normalize(), S = V(0, 0, 1).applyAxisAngle(UP, yaw), N = S.clone().cross(T); return prof.map(([a, b]) => p.clone().addScaledVector(S, a * sz[j]!).addScaledVector(N, b * sz[j]!).toArray() as P3); })).into(bn, ban, { deg: 80 });
  }
  put(bn, cyl(0.008, 0.0105, 0.028, 5), stalk, { at: [0.022, 0.006, 0], rot: [0, 0, -1.0] });
  return done("fruitBowl", g);
}

/* ---------- photo frames ---------- */
/** Outline of a frame, `d` inside its outer edge: rounded rectangle or arch. */
const frameLine = (kind: "rect" | "arch", w: number, h: number, d: number, z: number): P3[] => {
  if (kind === "rect") return rprofile(w - 2 * d, h - 2 * d, Math.max(0.003, 0.014 - d), 1).map(([x, y]) => [x, y + h / 2, z]);
  const r = w / 2 - d, out: P3[] = [[r, d, z]]; for (let i = 0; i <= 8; i++) { const a = (i / 8) * PI; out.push([Math.cos(a) * r, h - w / 2 + Math.sin(a) * r, z]); } out.push([-r, d, z]); return out;
};
function frame(p: Obj, kind: "rect" | "arch", w: number, h: number, m: THREE.Material, paper: THREE.Material, at: P3, yaw: number) {
  const g = group(p, at, [-0.2, yaw, 0]), F = 0.017, L = (d: number, z: number) => frameLine(kind, w, h, d, z);
  loft([L(0.002, -0.009), L(0, 0.005), L(0.004, 0.011), L(F - 0.002, 0.009), L(F, 0.002)], (_, j) => (j === 4 ? 1 : 0)).into(g, [m, paper], { deg: 35 });
  const s = group(g, [0, h * 0.56, -0.008], [0.42, 0, 0]); put(s, new THREE.BoxGeometry(0.036, h * 0.55, 0.005), m, { at: [0, -h * 0.275, 0] }); // prop behind
  return g;
}
const flat = (p: Obj, pts: P2[], m: THREE.Material, z: number) => put(p, new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))), m, { at: [0, 0, z], shadow: false });
const ell = (x: number, y: number, rx: number, ry: number, n = 14, a0 = 0, a1 = TAU): P2[] => Array.from({ length: n }, (_, i) => { const a = lerp(a0, a1, i / (a1 - a0 >= TAU ? n : n - 1)); return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });
/** One frame with the two of them (bun and mouse ears), one with libie. */
export function buildPhotoFrames(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), paper = mat("cream"), den = mat("denim"), ros = mat("rose"), gin = mat("apricot");
  const a = frame(g, "rect", 0.23, 0.27, oak, paper, [-0.105, 0.002, -0.02], 0.22), z = 0.0035;
  const bust = (cx: number, hx: number, m: THREE.Material, h: number, dz: number) => { flat(a, [[cx + 0.052, 0.018], ...ell(cx, 0.03, 0.052, h - 0.03, 10, 0, PI), [cx - 0.052, 0.018]], m, z + dz); flat(a, ell(hx, h + 0.022, 0.037, 0.034, 14), m, z + dz); };
  bust(-0.04, -0.034, den, 0.092, 0); flat(a, ell(-0.038, 0.157, 0.0165, 0.0155, 10), den, z);
  bust(0.044, 0.038, ros, 0.078, 0.0015); for (const s of [-1, 1]) flat(a, ell(0.038 + s * 0.028, 0.127, 0.0145, 0.0145, 10), ros, z + 0.0015);
  { const y = 0.212; flat(a, [[-0.003, y - 0.014], [0.011, y + 0.001], [0.008, y + 0.009], [0.001, y + 0.009], [-0.003, y + 0.004], [-0.007, y + 0.009], [-0.014, y + 0.009], [-0.017, y + 0.001]], ros, z); }
  // libie from behind: round body, ears, curled tail
  const b = frame(g, "arch", 0.17, 0.21, den, paper, [0.115, 0.002, 0.045], -0.3);
  const L = group(b, [-0.01, 0, 0]);
  flat(L, [...ell(-0.004, 0.018, 0.044, 0.072, 11, 0, PI)], gin, z);
  flat(L, [[-0.036, 0.142], [-0.031, 0.108], [-0.022, 0.088], [-0.004, 0.081], [0.014, 0.088], [0.023, 0.108], [0.028, 0.142], [0.011, 0.13], [-0.004, 0.131], [-0.019, 0.13]], gin, z + 0.001);
  flat(L, [[0.034, 0.018], [0.056, 0.024], [0.064, 0.046], [0.059, 0.069], [0.046, 0.078], [0.041, 0.069], [0.048, 0.058], [0.047, 0.043], [0.036, 0.036]], gin, z);
  return done("photoFrames", g);
}

/** Small alarm clock with two bells. parts.time(h, m) sets the hands, parts.ring(t) shakes it (null = quiet). */
export function buildTableClock(color: ColorName = "rose"): Piece {
  const g = new THREE.Group(), b = group(g, [0, 0, 0], [0, 0, 0], "mv-body"), body = mat(color, "satin"), brass = mat("brass", "metal"), ink = mat("charcoal"), Y = 0.105;
  turn([[0, -0.03], [0.058, -0.03], [0.077, -0.016], [0.08, 0.014], [0.076, 0.026], [0.068, 0.027], [0.064, 0.016], [0, 0.016]], 22, undefined, (_, j) => (j === 6 ? 1 : 0)).into(b, [body, mat("porcelain", "satin")], { at: [0, Y, 0], rot: [PI / 2, 0, 0] });
  const bell = turn([[0, 0], [0.031, 0], [0.032, 0.005], [0.026, 0.02], [0.012, 0.03], [0, 0.032]], 11).geo(60);
  for (const s of [-1, 1]) {
    const d = V(s * 0.62, 1, 0).normalize(), at = d.clone().multiplyScalar(0.092); stand(put(b, bell, brass, { at: [at.x, Y + at.y, 0] }), d); stand(put(b, cyl(0.004, 0.004, 0.03, 5), brass, { at: [d.x * 0.085, Y + d.y * 0.085, 0], shadow: false }), d);
    stand(put(b, cyl(0.0055, 0.009, 0.05, 7), brass, { at: [s * 0.053, 0.023, 0] }), V(-s * 0.55, 1, 0)); put(b, sph(0.0095, 7, 5), brass, { at: [s * 0.066, 0.0092, 0], shadow: false });
  }
  put(b, tube([[-0.05, Y + 0.115, 0], [-0.034, Y + 0.142, 0], [0, Y + 0.152, 0], [0.034, Y + 0.142, 0], [0.05, Y + 0.115, 0]], 0.0045, { seg: 8, radial: 5 }), brass);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, big = i % 3 === 0; put(b, new THREE.PlaneGeometry(big ? 0.006 : 0.004, big ? 0.013 : 0.007), ink, { at: [Math.sin(a) * 0.053, Y + Math.cos(a) * 0.053, 0.0172], rot: [0, 0, -a], shadow: false }); }
  const hand = (name: string, l: number, w: number, z: number) => { const h = group(b, [0, Y, z], [0, 0, 0], name); put(h, new THREE.ShapeGeometry(new THREE.Shape([[-w * 0.6, -0.009], [w * 0.6, -0.009], [w, l * 0.72], [0, l], [-w, l * 0.72]].map(([x, y]) => new THREE.Vector2(x, y)))), ink, { shadow: false }); return h; };
  const hour = hand("mv-hour", 0.033, 0.0042, 0.0182), min = hand("mv-minute", 0.05, 0.003, 0.0194);
  put(b, sph(0.006, 7, 4), brass, { at: [0, Y, 0.02], scale: [1, 1, 0.5], shadow: false });
  const ham = group(b, [0, Y + 0.082, 0], [0, 0, 0], "mv-hammer"); put(ham, cyl(0.0028, 0.0028, 0.036, 4), brass, { at: [0, 0.016, 0], shadow: false }); put(ham, sph(0.0085, 6, 5), brass, { at: [0, 0.036, 0], shadow: false }); mergeStatic(ham); mergeStatic(b);
  const shake = (k: number, t: number) => { b.rotation.z = k * 0.055 * Math.sin(t * 46); b.position.set(k * 0.004 * Math.sin(t * 61), k * 0.007 * Math.abs(Math.sin(t * 38)), 0); ham.rotation.z = k * 0.55 * Math.sin(t * 58); };
  const time = (h: number, m: number) => { min.rotation.z = -(m / 60) * TAU; hour.rotation.z = -(((h % 12) + m / 60) / 12) * TAU; };
  time(10, 9);
  const p = done("tableClock", g, (k, t) => shake(clamp01(k), t));
  p.userData.parts = { time, ring: (t: number | null) => shake(t === null ? 0 : 1, t ?? 0) }; return p;
}
/** Aroma diffuser: ceramic drop on an oak foot, light through the gap, a wisp of vapour. */
export function buildDiffuser(): Piece {
  const g = new THREE.Group(), glow = mat("glowWarm", "glow").clone(); glow.name = "diffuserGlow";
  put(g, lathe([[0, 0], [0.066, 0], [0.075, 0.01], [0.075, 0.032], [0.066, 0.039], [0, 0.039]], 20), mat("oak", "satin"));
  put(g, lathe([[0.066, 0.038], [0.0685, 0.044], [0.066, 0.05]], 20), glow, { shadow: false });
  // eight soft lobes that turn as they rise, like a peeled garlic bulb
  turn([[0, 0.048], [0.072, 0.048], [0.083, 0.062], [0.085, 0.092], [0.066, 0.135], [0.034, 0.168], [0.0235, 0.192], [0.022, 0.206], [0.014, 0.206], [0.012, 0.19], [0, 0.185]], 24, (a, j) => [j > 1 && j < 7 ? 1 + 0.035 * Math.cos(8 * a + j * 0.45) * [0, 0, 0.8, 1, 1.4, 1.6, 0.8][j]! : 1, 0]).into(g, mat("porcelain", "satin"), { deg: 60 });
  const vap = group(g, [0, 0.205, 0], [0, 0, 0], "mv-vapour"), vm = mat("porcelain", "glass").clone(); vm.name = "vapour"; vm.vertexColors = true; vm.side = THREE.DoubleSide; vm.emissive.copy(vm.color); vm.emissiveIntensity = 0.5; vm.roughness = 1;
  const R = 9, H = 0.24, col: number[] = [], idx: number[] = []; // three crossed veils that fade to nothing at their edges
  for (let q = 0; q < 3; q++) for (let j = 0; j <= R; j++) for (let s = -1; s <= 1; s++) { col.push(1, 1, 1, s ? 0 : Math.pow(Math.sin(PI * clamp01(0.06 + (j / R) * 0.94)), 0.9)); if (j < R && s < 1) { const a = q * (R + 1) * 3 + j * 3 + s + 1; idx.push(a, a + 1, a + 4, a, a + 4, a + 3); } }
  const vg = new THREE.BufferGeometry(), vp = new THREE.Float32BufferAttribute(new Float32Array((col.length / 4) * 3), 3), vn = new Float32Array((col.length / 4) * 3); for (let i = 1; i < vn.length; i += 3) vn[i] = 1;
  vg.setAttribute("position", vp); vg.setAttribute("normal", new THREE.BufferAttribute(vn, 3)); vg.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); vg.setIndex(idx); vg.boundingSphere = new THREE.Sphere(V(0, H / 2, 0), H);
  const vm3 = put(vap, vg, vm, { shadow: false }); vm3.receiveShadow = false; vm3.renderOrder = 3;
  const run = (k: number, t: number) => {
    const o = clamp01(k); vap.visible = o > 0.01; vm.opacity = 0.75 * o; glow.emissiveIntensity = 0.15 + o * (1.15 + 0.2 * Math.sin(t * 1.4)); let i = 0;
    if (vap.visible) { for (let q = 0; q < 3; q++) for (let j = 0; j <= R; j++) for (let s = -1; s <= 1; s++) { const u = j / R, a = (q / 3) * PI, w = (0.009 + 0.034 * Math.pow(u, 0.8)) * s, dx = Math.sin(u * 6.5 - t * 1.7) * 0.03 * u, dz = Math.cos(u * 5.2 - t * 1.3) * 0.022 * u; vp.setXYZ(i++, Math.cos(a) * w + dx, u * H * (0.6 + 0.4 * o), Math.sin(a) * w + dz); } vp.needsUpdate = true; }
  };
  run(1, 0); run(0, 0);
  return done("diffuser", g, run);
}
/** Retro radio: rounded case, slatted speaker, lit dial. */
export function buildRadio(color: ColorName = "terracotta"): Piece {
  const g = new THREE.Group(), W = 0.34, H = 0.2, D = 0.115, y0 = 0.016, cy = y0 + H / 2, shell = mat(color, "satin"), cream = mat("cream", "satin"), brass = mat("brass", "metal"), dark = mat("charcoal");
  loft([upRR(W - 0.05, H - 0.05, 0.035, -D / 2, 3, cy), upRR(W - 0.012, H - 0.012, 0.055, -D / 2 + 0.01, 3, cy), upRR(W, H, 0.06, -D / 2 + 0.03, 3, cy), upRR(W, H, 0.06, D / 2 - 0.014, 3, cy), upRR(W - 0.012, H - 0.012, 0.055, D / 2 - 0.001, 3, cy), upRR(W - 0.03, H - 0.03, 0.046, D / 2, 3, cy), upRR(W - 0.036, H - 0.036, 0.043, D / 2 - 0.007, 3, cy)], (_, j) => (j === 6 ? 1 : 0)).into(g, [shell, cream], { deg: 45 });
  const z = D / 2 - 0.007;
  // speaker: slats cut to a circle
  put(g, new THREE.CircleGeometry(0.066, 22), dark, { at: [-0.075, cy, z + 0.0012], shadow: false });
  for (let i = -3; i <= 3; i++) { const y = i * 0.0178, w = 2 * Math.sqrt(0.0665 ** 2 - y * y); put(g, cyl(0.0056, 0.0056, w, 5, true), shell, { at: [-0.075, cy + y, z + 0.003], rot: [0, 0, PI / 2], shadow: false }); }
  put(g, torus(0.067, 0.0048, 4, 22), brass, { at: [-0.075, cy, z + 0.002], shadow: false });
  // dial window with its needle, two knobs
  const glow = mat("glowWarm", "glow").clone(); glow.name = "radioDial"; const X = 0.078;
  put(g, new THREE.CircleGeometry(0.043, 20, 0, PI), glow, { at: [X, cy + 0.008, z + 0.0015], shadow: false });
  put(g, torus(0.043, 0.0042, 4, 12, PI), brass, { at: [X, cy + 0.008, z + 0.002], shadow: false }); put(g, cyl(0.0042, 0.0042, 0.094, 5), brass, { at: [X, cy + 0.007, z + 0.002], rot: [0, 0, PI / 2], shadow: false });
  for (let i = 1; i < 8; i++) { const a = (i / 8) * PI; put(g, new THREE.PlaneGeometry(0.0022, i % 2 ? 0.006 : 0.01), dark, { at: [X + Math.cos(a) * 0.034, cy + 0.008 + Math.sin(a) * 0.034, z + 0.0028], rot: [0, 0, a - PI / 2], shadow: false }); }
  const nd = group(g, [X, cy + 0.009, z + 0.004], [0, 0, 0], "mv-needle"); put(nd, new THREE.PlaneGeometry(0.0032, 0.032), shell, { at: [0, 0.017, 0], shadow: false }); mergeStatic(nd);
  for (const s of [-1, 1]) put(g, lathe([[0.0165, 0], [0.0165, 0.012], [0.0135, 0.0155], [0, 0.0155]], 12), brass, { at: [X + s * 0.027, cy - 0.043, z], rot: [PI / 2, 0, 0], shadow: false });
  // leather-look handle, feet, aerial
  put(g, pipe([[-0.1, y0 + H - 0.008, 0], [-0.1, y0 + H + 0.034, 0], [0.1, y0 + H + 0.034, 0], [0.1, y0 + H - 0.008, 0]], 0.0075, 0.03, 6, 2), brass); put(g, cyl(0.012, 0.012, 0.12, 8), cream, { at: [0, y0 + H + 0.034, 0], rot: [0, 0, PI / 2] });
  for (const s of [-1, 1]) put(g, cyl(0.012, 0.009, 0.022, 7), brass, { at: [s * 0.1, 0.011, 0.02] }), put(g, cyl(0.012, 0.009, 0.022, 7), brass, { at: [s * 0.1, 0.011, -0.03] });
  { const d = V(0.16, 0.24, -0.02), a = put(g, cyl(0.0032, 0.0045, 0.24, 5, true), brass, { at: [W / 2 - 0.05 + d.x * 0.4, y0 + H - 0.01 + d.y * 0.4, -0.035], shadow: false }); stand(a, d); put(g, sph(0.0062, 6, 4), brass, { at: [W / 2 - 0.05 + d.x * 0.4 + d.clone().normalize().x * 0.12, y0 + H - 0.01 + d.y * 0.4 + d.clone().normalize().y * 0.12, -0.045], shadow: false }); }
  let at = 0.35; const tune = (x: number) => { at = clamp01(x); nd.rotation.z = lerp(1.15, -1.15, at); }; tune(at);
  const p = done("radio", g, (k, t) => { const o = clamp01(k); glow.emissiveIntensity = 0.12 + 0.95 * o; if (o > 0) nd.rotation.z = lerp(1.15, -1.15, clamp01(at + o * (0.12 * Math.sin(t * 0.7) + 0.012 * Math.sin(t * 9)))); });
  p.userData.parts = { tune }; return p;
}

/* ================================================================== cushions ================================================================== */
export type CushionKind = "square" | "round" | "bolster" | "cat" | "heart" | "knot";
export interface CushionOpts { /** width */ size?: number; color?: ColorName; /** stripes, button, face */ trim?: ColorName; /** square only */ pattern?: "stripes" | "plain" | "band"; /** height as a share of the width, square only */ ratio?: number; lie?: boolean }
/** Pillow standing in the XY plane, centred; xs / ys = grid lines from -1 to 1, pick(i, j) chooses the material of a cell. */
function pillow(w: number, h: number, t: number, xs: number[], ys: number[], o: { p?: number; q?: number; pinch?: number; pick?: (i: number, j: number) => number; dip?: number } = {}): Tris {
  const { p = 2.2, q = 0.5, pinch = 0.07, dip = 0 } = o, T = new Tris(), e = (v: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v), p)), q);
  for (const s of [1, -1]) grid(xs.length - 1, ys.length - 1, (i, j) => {
    const x = xs[i]!, y = ys[j]!, c = Math.abs(x) > 0.99 && Math.abs(y) > 0.99 ? 0.965 : 1, z = (t / 2) * e(x) * e(y) * (1 - dip * Math.exp(-(x * x + y * y) * 9));
    return [x * c * (w / 2) * (1 - pinch * (1 - y * y)), y * c * (h / 2) * (1 - pinch * (1 - x * x)), s * z];
  }, { into: T, ...(o.pick ? { pick: o.pick } : {}) });
  // the back was added with the front's winding: turn those faces round
  const half = T.mi.length / 2; for (let f = half; f < T.mi.length; f++) for (let k = 0; k < 3; k++) { const a = f * 9 + 3 + k, b = a + 3, v = T.pos[a]!; T.pos[a] = T.pos[b]!; T.pos[b] = v; }
  return T;
}
/** Any star-shaped outline blown up like a balloon cushion, both sides; centred at c. The height is a membrane under pressure
    (relaxed on the mesh itself), so ears stay thin, notches sink in and no ridges run to the corners. */
function puffed(line: P2[], c: P2, t: number, fs = [0.34, 0.64, 0.87, 1]): Tris {
  const T = new Tris(), n = line.length, R = fs.length - 1, XY = fs.map((f) => line.map(([x, y]): P2 => [c[0] + (x - c[0]) * f, c[1] + (y - c[1]) * f]));
  const u = fs.map(() => new Float64Array(n)); let u0 = 0;
  const w = (a: P2, b: P2) => 1 / Math.max(1e-9, (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
  for (let it = 0; it < 90; it++) {
    let s = 0, q = 0; for (let i = 0; i < n; i++) { const k = w(c, XY[0]![i]!); s += k * u[0]![i]!; q += k; } u0 = (s + n / 4) / q;
    for (let r = 0; r < R; r++) for (let i = 0; i < n; i++) {
      const p = XY[r]![i]!, a = (i + 1) % n, b = (i + n - 1) % n, k1 = w(p, XY[r]![a]!), k2 = w(p, XY[r]![b]!), k3 = w(p, XY[r + 1]![i]!), k4 = r ? w(p, XY[r - 1]![i]!) : w(p, c);
      u[r]![i] = (k1 * u[r]![a]! + k2 * u[r]![b]! + k3 * (r + 1 === R ? 0 : u[r + 1]![i]!) + k4 * (r ? u[r - 1]![i]! : u0) + 1) / (k1 + k2 + k3 + k4);
    }
  }
  const top = Math.max(u0, ...u.flatMap((a) => [...a])), z = (v: number) => (t / 2) * Math.pow(v / top, 0.55);
  const P = (i: number, r: number, s: number): P3 => { if (r < 0) return [c[0], c[1], s * z(u0)]; const [x, y] = XY[r]![i % n]!; return [x, y, r === R ? 0 : s * z(u[r]![i % n]!)]; };
  for (const s of [1, -1]) for (let i = 0; i < n; i++) for (let r = 0; r <= R; r++) { const a = P(i, r - 1, s), b = P(i + 1, r - 1, s), d = P(i + 1, r, s), q = P(i, r, s); s > 0 ? T.quad(a, q, d, b) : T.quad(a, b, d, q); }
  return T;
}
/** A cushion as a group standing on y = 0 with its face to +Z. */
function cushionIn(p: Obj, kind: CushionKind, o: CushionOpts = {}): THREE.Group {
  const g = group(p);
  if (kind === "square") {
    const S = o.size ?? 0.42, H = S * (o.ratio ?? 1), t = Math.min(S, H) * 0.42, pat = o.pattern ?? "stripes", m = mat(o.color ?? "sage", "fabric"), tr = mat(o.trim ?? "cream", "fabric");
    const xs = pat === "stripes" ? [-1, -0.9, -0.66, -0.52, -0.42, -0.35, 0.05, 0.5, 0.88, 1] : pat === "band" ? [-1, -0.88, -0.42, 0, 0.42, 0.88, 1] : [-1, -0.88, -0.5, 0, 0.5, 0.88, 1], ys = [-1, -0.88, -0.5, 0, 0.5, 0.88, 1];
    pillow(S * 1.04, H * 1.04, t, xs, ys, { pick: (i) => ((pat === "stripes" && (i === 2 || i === 4)) || (pat === "band" && (i === 2 || i === 3)) ? 1 : 0) }).into(g, [m, tr], { at: [0, H * 0.485, 0], deg: 80 });
  } else if (kind === "round") {
    const S = o.size ?? 0.4, r = S / 2, t = S * 0.4, n = 13, m = mat(o.color ?? "rose", "fabric");
    const ring: P2[] = [[0, -0.42], [0.66, -0.47], [0.9, -0.3], [1, 0], [0.9, 0.3], [0.66, 0.47], [0.28, 0.4], [0, 0.3]];
    turn(ring.map(([a, b]) => [a * r, b * t]), n * 2, (_, j, i) => [i % 2 && j === 3 ? 0.985 : 1, i % 2 ? [0, 0.075, 0.05, 0, -0.05, -0.075, -0.05, 0][j]! * t : 0]).into(g, m, { at: [0, r * 0.985, 0], rot: [PI / 2, 0, 0], deg: 75 });
    put(g, sph(r * 0.13, 8, 5), mat(o.trim ?? "cream", "fabric"), { at: [0, r * 0.985, 0.32 * t], scale: [1, 1, 0.5], shadow: false });
  } else if (kind === "bolster") {
    const L = o.size ?? 0.5, r = L * 0.17, m = mat(o.color ?? "denim", "fabric"), tr = mat(o.trim ?? "cream", "fabric"), h: P2[] = [[0, 0.93], [0.6, 0.985], [0.94, 0.945], [1, 0.84], [1.01, 0.7], [1.02, 0.56]];
    const ring = [...h.map(([a, b]) => [a * r, (-b * L) / 2] as P2), ...h.slice().reverse().map(([a, b]) => [a * r, (b * L) / 2] as P2)];
    turn(ring, 14, (_, j, i) => [(j === 1 || j === ring.length - 2) && i % 2 ? 0.88 : 1, 0], (_, j) => (Math.min(j, ring.length - 2 - j) === 4 ? 1 : 0)).into(g, [m, tr], { at: [0, r * 1.0, 0], rot: [0, 0, PI / 2], deg: 75 });
    for (const s of [-1, 1]) put(g, sph(r * 0.2, 7, 5), tr, { at: [(s * L * 0.94) / 2, r, 0], scale: [0.6, 1, 1], shadow: false });
  } else if (kind === "cat") {
    const S = o.size ?? 0.42, k = S / 2, t = S * 0.42, m = mat(o.color ?? "apricot", "fabric"), ink = mat(o.trim ?? "charcoal", "fabric");
    const cy = 0.79 * k, at: Opt = { at: [0, cy, 0] }, sc = (l: P2[]) => l.map(([x, y]) => [x * k, y * k] as P2);
    const head = Array.from({ length: 22 }, (_, i): P2 => { const a = (i / 22) * TAU, c = Math.cos(a), q = Math.sin(a); return [Math.sign(c) * Math.pow(Math.abs(c), 0.86), Math.sign(q) * Math.pow(Math.abs(q), 0.9) * (q < 0 ? 0.79 : 0.72)]; });
    puffed(sc(head), [0, 0], t, [0.4, 0.7, 0.9, 1]).into(g, m, { ...at, deg: 80 });
    for (const s of [-1, 1]) puffed(sc(([[0.27, 0.5], [0.88, 0.14], [0.955, 0.5], [0.92, 0.89], [0.82, 0.98], [0.69, 0.89]] as P2[]).map(([x, y]) => [x * s, y])), [0.73 * k * s, 0.54 * k], t * 0.4, [0.5, 0.85, 1]).into(g, m, { ...at, deg: 80 });
    const on = (x: number, y: number, lift = 0): P3 => { const q = hit(g, [x * k, cy + y * k, 1], [0, 0, -1]); return [q.x, q.y, q.z + lift]; }, line3 = (pts: P2[], w = 0.012) => tube(pts.map(([x, y]) => on(x, y)), k * w * 1.5, { seg: pts.length > 2 ? 5 : 1, radial: 3 });
    const face = [...[-1, 1].flatMap((s) => [line3([[s * 0.6, -0.02], [s * 0.5, -0.1], [s * 0.39, -0.105], [s * 0.29, -0.03]], 0.02), line3([[s * 0.72, -0.2], [s * 0.86, -0.17]], 0.012), line3([[s * 0.7, -0.31], [s * 0.82, -0.33]], 0.012), line3([[0, -0.25], [s * 0.05, -0.32], [s * 0.13, -0.33], [s * 0.18, -0.27]], 0.016)])];
    for (const f of face) put(g, f, ink, { shadow: false });
    { const n = on(0, -0.2); put(g, sph(k * 0.055, 7, 5), mat("rose", "fabric"), { at: n, scale: [1.25, 0.85, 0.6], shadow: false }); }
    for (const s of [-1, 1]) { // pink inside the ears
      const T = new Tris(), q = (x: number, y: number) => on(s * x, y, 0.0055 * (k / 0.21)), c = q(0.79, 0.73), l = [q(0.65, 0.7), q(0.76, 0.62), q(0.88, 0.58), q(0.875, 0.74), q(0.83, 0.88), q(0.74, 0.81)];
      l.forEach((a, i) => T.tri2(c, a, l[(i + 1) % l.length]!)); T.into(g, mat("rose", "fabric"), { closed: false, shadow: false });
    }
  } else if (kind === "heart") {
    const S = o.size ?? 0.4, k = S / 32, n = 24, raw = Array.from({ length: n }, (_, i): P2 => { const a = (i / n) * TAU; return [16 * Math.sin(a) ** 3 * k, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k]; }), line = raw.map((p, i): P2 => { const w = Math.max(0, 1 - Math.abs(i - n / 2) / 3.5) * 0.62, a = raw[(i + n - 1) % n]!, b = raw[(i + 1) % n]!; return [lerp(p[0], (a[0] + b[0]) / 2, w), lerp(p[1], (a[1] + b[1]) / 2, w)]; }); // rounder tip
    puffed(line, [0, 1.5 * k], S * 0.44, [0.32, 0.6, 0.84, 1]).into(g, mat(o.color ?? "rose", "fabric"), { at: [0, 16.6 * k, 0], deg: 80 });
  } else {
    // a long soft roll tied into a trefoil and pulled tight; it rests on two of its loops
    const S = o.size ?? 0.3, k = S * 0.098, N = 36, pts = Array.from({ length: N }, (_, i) => { const a = (i / N) * TAU; return V((Math.sin(a) + 2 * Math.sin(2 * a)) * k, (2 * Math.cos(2 * a) - Math.cos(a)) * k, Math.sin(3 * a) * k * 1.75); });
    put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), N, S * 0.182, 8, true), mat(o.color ?? "butter", "fabric"), { rot: [-0.35, 0, 0] });
  }
  { const b = new THREE.Box3().setFromObject(g, true), dy = -b.min.y - (kind === "knot" ? 0.004 : 0); for (const c of g.children) c.position.y += dy; } // rests exactly on y = 0
  if (o.lie && kind !== "bolster" && kind !== "knot") { const q = group(p), b = new THREE.Box3().setFromObject(g, true); q.add(g); g.rotation.x = -PI / 2; g.position.set(0, -b.min.z, (b.max.y + b.min.y) / 2); return q; }
  return g;
}
export function buildCushion(kind: CushionKind = "square", o: CushionOpts = {}): Piece {
  const g = new THREE.Group(); cushionIn(g, kind, o);
  return done(`cushion-${kind}`, g);
}
/** Lean a cushion back: its lower edge stays at (x, y, z), `tilt` radians backwards, yaw turns it, roll tips it sideways. */
const lean = (c: THREE.Group, x: number, y: number, z: number, tilt: number, yaw = 0, roll = 0) => { c.position.set(x, y, z); c.rotation.order = "YXZ"; c.rotation.set(-tilt, yaw, roll); return c; };
/** 1: sofa corner, 2: window seat with the cat face, 3: small reading nook. The back rest is the plane z = -depth / 2. */
export function buildCushionPile(variant: 1 | 2 | 3 = 1): Piece {
  const g = new THREE.Group();
  if (variant === 1) {
    lean(cushionIn(g, "square", { size: 0.44, color: "sage", pattern: "plain" }), -0.2, 0, -0.03, 0.27, 0.12);
    lean(cushionIn(g, "square", { size: 0.4, color: "cream", trim: "terracotta" }), 0.21, 0, -0.02, 0.24, -0.16);
    lean(cushionIn(g, "square", { size: 0.36, ratio: 0.62, color: "terracotta", pattern: "plain" }), -0.02, 0, 0.13, 0.36, 0.05);
    return done("cushionPile1", g);
  }
  if (variant === 2) {
    lean(cushionIn(g, "square", { size: 0.42, color: "denim", trim: "cream", pattern: "band" }), -0.24, 0, -0.03, 0.26, 0.1);
    lean(cushionIn(g, "round", { size: 0.38, color: "cream", trim: "denim" }), 0.2, 0, -0.04, 0.24, -0.1);
    lean(cushionIn(g, "cat", { size: 0.33, color: "apricot" }), -0.01, 0, 0.12, 0.3, 0.04);
    return done("cushionPile2", g);
  }
  lean(cushionIn(g, "round", { size: 0.42, color: "blush", trim: "cream" }), -0.18, 0, -0.04, 0.24, 0.14);
  lean(cushionIn(g, "heart", { size: 0.32, color: "rose" }), 0.17, 0, -0.03, 0.26, -0.18, -0.1);
  lean(cushionIn(g, "bolster", { size: 0.44, color: "linen", trim: "rose" }), 0.02, 0, 0.13, 0, 0.06);
  return done("cushionPile3", g);
}

/* ================================================================== throws ================================================================== */
/** Woven sheet with thickness th below / behind; f(i, j) = upper surface. pick(j) = stripe of a row. */
function woven(nx: number, nz: number, f: (i: number, j: number) => P3, th: number, pick: (j: number) => number): Tris {
  const P = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: nz + 1 }, (_, j) => V(...f(i, j)))), t = new Tris();
  const N = (i: number, j: number) => { const a = P[Math.min(nx, i + 1)]![j]!.clone().sub(P[Math.max(0, i - 1)]![j]!), b = P[i]![Math.min(nz, j + 1)]!.clone().sub(P[i]![Math.max(0, j - 1)]!); return b.cross(a).normalize(); };
  const A = (i: number, j: number) => P[i]![j]!.toArray() as P3, B = (i: number, j: number) => P[i]![j]!.clone().addScaledVector(N(i, j), -th).toArray() as P3;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { t.quad(A(i, j), A(i, j + 1), A(i + 1, j + 1), A(i + 1, j), pick(j)); t.quad(B(i, j), B(i + 1, j), B(i + 1, j + 1), B(i, j + 1), pick(j)); }
  for (let j = 0; j < nz; j++) { t.quad(A(0, j), B(0, j), B(0, j + 1), A(0, j + 1), pick(j)); t.quad(A(nx, j), A(nx, j + 1), B(nx, j + 1), B(nx, j), pick(j)); }
  for (let i = 0; i < nx; i++) { t.quad(A(i, 0), A(i + 1, 0), B(i + 1, 0), B(i, 0), pick(0)); t.quad(A(i, nz), B(i, nz), B(i + 1, nz), A(i + 1, nz), pick(nz - 1)); }
  return t;
}
/** Knotted tassel hanging down (-Y) from the origin, length 1, radius 1. */
const tassel = (() => { let g: THREE.BufferGeometry | null = null; return () => (g ??= turn([[0, -1], [0.95, -0.82], [0, 0.06]], 3).geo(80)); })();
/** "folded": neat pile, fringe hanging over the front (+Z). "draped": the origin is ON THE EDGE it hangs over (x = middle, y = top surface,
    z = front face of the sofa arm, bed end or shelf); it lies 0.24 back towards -Z and falls `drop` down on the +Z side, plus 0.05 of fringe
    (0.29 clears the floor from a 0.40 seat or a 0.42 bed; use about 0.42 for a sofa back). */
export function buildThrow(kind: "folded" | "draped" = "folded", color: ColorName = "linen", stripe: ColorName = "terracotta", drop = 0.29): Piece {
  const g = new THREE.Group(), m = mat(color, "fabric"), s = mat(stripe, "fabric");
  if (kind === "folded") {
    const W = 0.4, D = 0.3, T = 0.031, xs = [-0.5, -0.485, -0.2, 0.2, 0.485, 0.5]; let y = 0;
    for (let l = 0; l < 4; l++) { // each layer a fold: round nose in front, open at the back
      const dz = [0, -0.007, 0.003, -0.003][l]!, w = W - [0, 0.008, 0.003, 0.01][l]!, y0 = y;
      loft(xs.map((x, k) => { const c = k === 0 || k === 5 ? 0.62 : 1, sag = k === 2 || k === 3 ? 0.0025 * l : 0, r = (T / 2) * c, sec: P3[] = [[x * w, y0 + T / 2 - r + sag, -D / 2 + dz], [x * w, y0 + T / 2 + r + sag, -D / 2 + dz]]; for (let i = 0; i <= 4; i++) { const a = PI / 2 - (i / 4) * PI; sec.push([x * w, y0 + T / 2 + Math.sin(a) * r + sag, D / 2 - T / 2 + dz + Math.cos(a) * r * 1.15]); } return sec; })).into(g, m, { deg: 60 });
      y += T - 0.001;
    }
    // top flap with the woven stripes; it bends over the front edge
    const L = [-0.15, -0.02, 0.03, 0.052, 0.068, 0.09, 0.125, 0.147, 0.163, 0.17], H = [0, 0, 0, 0, 0, 0, 0, 0.004, 0.017, 0.036], nx = 5, F = (i: number, j: number): P3 => { const x = (i / nx - 0.5) * (W - 0.012); return [x, y + 0.015 + 0.006 * Math.cos((x / W) * PI) - H[j]!, L[j]! + (j > 5 ? 0.002 * Math.sin(x * 40) : 0)]; };
    woven(nx, L.length - 1, F, 0.012, (j) => (j === 2 || j === 4 ? 1 : 0)).into(g, [m, s], { deg: 60 });
    for (let i = 0; i < 15; i++) put(g, tassel(), m, { at: [((i + 0.5) / 15 - 0.5) * (W - 0.02), y - 0.018, 0.1665 + 0.002 * Math.sin(i * 2.7)], rot: [0.08 * Math.sin(i * 1.9), 0, 0.12 * Math.sin(i * 2.3)], scale: [0.0088, 0.048 + 0.006 * rnd(i), 0.0075], shadow: false });
    return done("throwFolded", g);
  }
  const W = 0.52, S = [-0.24, -0.17, -0.08, 0, 0.5, 1, 0.07, 0.15, 0.23, 0.262, 0.28, 0.297, 0.315, 0.42], nx = 10, R = 0.0155; // rows: lying, round the edge, hanging
  const f = (i: number, j: number): P3 => {
    const u = i / nx - 0.5, v = j > 5 ? S[j]! * (drop / 0.42) : S[j]!, wv = Math.sin(u * 15 + 0.6) + 0.45 * Math.sin(u * 27 + 2), x = u * W;
    if (j <= 3) return [x * (1 + 0.05 * (v / 0.24)), R + (j < 3 ? 0.004 * (1 + Math.sin(u * 12 + v * 20)) : 0), v + (j === 0 ? 0.01 * Math.sin(u * 9) : 0)];
    if (j <= 5) { const a = (v * PI) / 2; return [x, Math.cos(a) * R, Math.sin(a) * R + (j === 5 ? 0.004 : 0)]; }
    const k = S[j]! / 0.42; return [x * (1 - 0.1 * k + 0.02 * k * k), -v + 0.012 * k * Math.sin(u * 8 + 1), R + 0.004 + (0.006 + 0.021 * Math.pow(k, 0.8)) * (1.45 + wv)];
  };
  woven(nx, S.length - 1, f, 0.013, (j) => (j === 9 || j === 11 ? 1 : 0)).into(g, [m, s], { deg: 75 });
  for (let i = 0; i < 17; i++) { const q = ((i + 0.5) / 17) * nx, a = Math.floor(q), h = q - a, p = f(a, S.length - 1), r = f(a + 1, S.length - 1); put(g, tassel(), m, { at: [lerp(p[0], r[0], h), lerp(p[1], r[1], h) + 0.004, lerp(p[2], r[2], h) - 0.006], rot: [0.1 * Math.sin(i * 1.7), 0, 0.1 * Math.sin(i * 2.3)], scale: [0.0098, 0.056, 0.0085], shadow: false }); }
  return done("throwDraped", g);
}

/* ================================================================== baskets ================================================================== */
export type BasketKind = "low" | "tall" | "lidded" | "toys";
/** Plaited wall: flat strips that pass over one stake and under the next, the row above the other way round.
    line(v) = radius, v = 0..1; N = pairs of plaits; band(row, over) = material of a plait (0), rim is material 1. Closes over the rim to a floor inside. */
function plait(line: (v: number) => number, h: number, rows: number, N: number, amp: number, o: { band?: (row: number, over: boolean) => number; rim?: number; floor?: number; wall?: number } = {}): Tris {
  const ring: P2[] = [[0, 0.002], [line(0) * 0.95, 0.002]], kind: number[] = [-1, -1], w = o.wall ?? 0.016, r1 = line(1), rim = o.rim ?? 0.012, fl = o.floor ?? 0.3;
  for (let k = 0; k < rows; k++) for (const v of [0.09, 0.91]) { ring.push([line((k + v) / rows), 0.004 + ((k + v) / rows) * (h - 0.004)]); kind.push(k); }
  const wall = ring.length; // first ring of the rim
  ring.push([r1 + rim * 0.55, h], [r1 + rim * 0.5, h + rim * 1.4], [r1 - w, h + rim * 1.2], [line(fl) - w, h * fl], [0, h * fl]);
  const over = (i: number, k: number) => (Math.floor((i % (N * 4)) / 2) + k) % 2 === 0; // columns 4 per pair: over left, over right, under left, under right
  const t = new Tris(), P = (i: number, j: number): P3 => {
    const [r, y] = ring[j]!, c = i % (N * 4), p = Math.floor(c / 2), a = ((p + (c % 2 ? 0.9 : 0.1)) / (N * 2)) * TAU, k = kind[j] ?? -1, q = k >= 0 && j < wall ? r + (over(c, k) ? amp * 0.55 : -amp * 0.45) : r;
    return [Math.sin(a) * q, y, Math.cos(a) * q];
  };
  return grid(N * 4, ring.length - 1, P, { wrap: true, into: t, pick: (i, j) => (j >= wall - 1 && j < wall + 2 ? 1 : j >= 2 && j < wall ? (o.band?.(Math.floor((j - 2) / 2), over(i, Math.floor((j - 2) / 2))) ?? 0) : 0) });
}
/** Rolled blanket standing on end, spiral on top. */
function roll(p: Obj, at: P3, r: number, h: number, rot: P3, m: THREE.Material, line: THREE.Material) {
  const g = group(p, at, rot); turn([[r, 0], [r, h - 0.014], [r * 0.9, h], [0, h + 0.002]], 13, (a, j) => [j < 2 ? 1 + 0.05 * Math.sin(a * 0.5) : 1, 0]).into(g, m, { closed: false });
  const n = 21, sp = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, a = u * TAU * 2.1, q = r * lerp(0.12, 0.93, u); return V(Math.cos(a) * q, h + 0.0035, Math.sin(a) * q); });
  const T = new Tris(), side = (i: number, s: number): P3 => { const c = sp[i]!, q = Math.hypot(c.x, c.z), k = (q + s * r * 0.05) / q; return [c.x * k, c.y, c.z * k]; };
  for (let i = 0; i < n; i++) { const a = side(i, -1), b = side(i, 1), c = side(i + 1, 1), d = side(i + 1, -1); T.quad(a, d, c, b); }
  const geo = T.geo(60, false), up = geo.attributes.normal!.getY(0) > 0; if (!up) { const q = new Tris(); q.pos = T.pos; q.mi = T.mi; for (let i = 0; i < q.pos.length; i += 9) for (let j = 0; j < 3; j++) { const v = q.pos[i + 3 + j]!; q.pos[i + 3 + j] = q.pos[i + 6 + j]!; q.pos[i + 6 + j] = v; } q.into(g, line, { closed: false, shadow: false }); } else T.into(g, line, { closed: false, shadow: false });
  return g;
}
export function buildBasket(kind: BasketKind = "low"): Piece {
  const g = new THREE.Group(), cream = mat("cream", "fabric");
  if (kind === "low") {
    const oak = mat("honey"), line = (v: number) => 0.2 + 0.035 * Math.sin(v * PI * 0.62);
    plait(line, 0.2, 4, 8, 0.015, { rim: 0.014, floor: 0.4 }).into(g, [oak, mat("oak")], { deg: 34 });
    for (const s of [-1, 1]) put(g, tube([[s * 0.226, 0.17, -0.07], [s * 0.25, 0.235, -0.05], [s * 0.255, 0.255, 0], [s * 0.25, 0.235, 0.05], [s * 0.226, 0.17, 0.07]], 0.011, { seg: 7, radial: 5 }), mat("oak"));
    roll(g, [-0.075, 0.075, -0.06], 0.092, 0.26, [-0.1, 0, 0.12], mat("denim", "fabric"), cream); roll(g, [0.097, 0.075, -0.035], 0.082, 0.225, [-0.06, 0, -0.14], cream, mat("denim", "fabric")); roll(g, [-0.0, 0.075, 0.1], 0.082, 0.2, [0.16, 0, 0.02], mat("denim", "fabric"), cream);
    return done("basketLow", g);
  }
  if (kind === "tall") {
    // paint-dipped: the lower rows are cream
    const line = (v: number) => 0.13 + 0.022 * v; plait(line, 0.44, 6, 6, 0.013, { rim: 0.012, floor: 0.2, band: (r) => (r < 3 ? 2 : 0) }).into(g, [mat("oak"), mat("honey"), cream], { deg: 34 });
    const u = group(g, [-0.035, 0.1, 0.02], [0.08, 0, 0.11]), den = mat("denim", "fabric"), hon = mat("honey"); // umbrella, handle up
    turn([[0, 0], [0.014, 0.01], [0.047, 0.34], [0.05, 0.46], [0.03, 0.5], [0.012, 0.52], [0, 0.52]], 12, (_, j, i) => [j > 1 && j < 5 && i % 2 ? 0.74 : 1, 0]).into(u, den, { deg: 30 });
    put(u, torus(0.046, 0.006, 4, 12), cream, { at: [0, 0.4, 0], rot: [PI / 2, 0, 0], shadow: false });
    put(u, pipe([[0, 0.5, 0], [0, 0.71, 0], [0.075, 0.71, 0], [0.075, 0.64, 0]], 0.0115, 0.037, 6, 4), hon);
    for (const [x, z, h, rx, rz, c] of [[0.04, -0.042, 0.6, -0.07, -0.1, 0], [0.05, 0.035, 0.5, 0.07, -0.09, 1]] as const) { // rolls of wrapping paper
      const r = 0.036, q = group(g, [x, 0.1, z], [rx, 0, rz]); turn([[r, 0], [r, h - 0.13], [r, h - 0.08], [r, h], [r * 0.62, h], [r * 0.6, h - 0.05], [0, h - 0.05]], 10, undefined, (_, j) => (j === 1 || j > 3 ? 1 : 0)).into(q, [c ? cream : den, c ? den : cream], { closed: false, deg: 40 });
    }
    return done("basketTall", g);
  }
  if (kind === "lidded") {
    const sand = mat("sand"), dye = mat("rose"), line = (v: number) => 0.14 + 0.075 * Math.sin(PI * (0.12 + v * 0.74));
    plait(line, 0.29, 5, 8, 0.014, { rim: 0.008, floor: 0.9, band: (r, over) => (r === 2 || ((r === 1 || r === 3) && over) ? 2 : 0) }).into(g, [sand, sand, dye], { deg: 34 });
    // domed lid with a coiled edge and a wooden bead
    const R = line(1) + 0.012; turn([[0, 0.29], [R * 0.96, 0.292], [R + 0.006, 0.302], [R, 0.318], [R * 0.93, 0.32], [R * 0.82, 0.334], [R * 0.78, 0.333], [R * 0.5, 0.35], [R * 0.45, 0.348], [0, 0.358]], 22, undefined, (_, j) => (j === 5 || j === 6 ? 1 : 0)).into(g, [sand, dye], { deg: 30 });
    put(g, sph(0.021, 9, 6), mat("honey", "satin"), { at: [0, 0.374, 0] });
    return done("basketLidded", g);
  }
  // libie's toy basket: ears on the rim
  const sage = mat("sage", "fabric"), ros = mat("rose", "fabric"), line = (v: number) => 0.165 + 0.02 * v;
  plait(line, 0.15, 3, 8, 0.014, { rim: 0.016, floor: 0.45 }).into(g, [mat("oak"), sage], { deg: 34 });
  for (const s of [-1, 1]) { const e = group(g, [s * 0.105, 0.155, 0.142], [-0.16, s * 0.64, -s * 0.12]), o: P2[] = [[-0.052, 0], [0.052, 0], [0.042, 0.038], [0.013, 0.082], [-0.013, 0.082], [-0.042, 0.038]]; puffed(o, [0, 0.03], 0.042, [0.5, 0.86, 1]).into(e, sage, { deg: 80 }); }
  // ball with a band, mouse, fish, feather wand
  turn([[0, -0.066], [0.036, -0.055], [0.062, -0.022], [0.066, 0], [0.062, 0.022], [0.036, 0.055], [0, 0.066]], 12, undefined, (_, j) => (j === 2 || j === 3 ? 1 : 0)).into(g, [ros, cream], { at: [-0.075, 0.152, -0.03], rot: [0.5, 0, 0.6] });
  const ms = group(g, [0.055, 0.155, 0.075], [-0.35, -0.5, 0]); turn([[0, 0.075], [0.017, 0.058], [0.036, 0.01], [0.034, -0.025], [0, -0.05]], 9, (a) => [1 - 0.1 * Math.cos(2 * a), 0]).into(ms, cream, { rot: [PI / 2, 0, 0] });
  for (const s of [-1, 1]) put(ms, sph(0.017, 7, 5), ros, { at: [s * 0.024, 0.032, 0.026], scale: [1, 1, 0.45], rot: [0, s * 0.5, 0], shadow: false }); put(ms, tube([[0, 0, -0.045], [0.02, 0.012, -0.085], [-0.005, 0.03, -0.115]], 0.0042, { seg: 5, radial: 4 }), ros, { shadow: false });
  const fish = group(g, [0.068, 0.15, -0.06], [-0.5, 0.5, 0.9]); puffed([[0.078, 0], [0.05, 0.03], [0.01, 0.038], [-0.03, 0.022], [-0.05, 0.008], [-0.082, 0.032], [-0.076, 0], [-0.082, -0.032], [-0.05, -0.008], [-0.03, -0.022], [0.01, -0.038], [0.05, -0.03]], [0.005, 0], 0.046, [0.5, 0.84, 1]).into(fish, mat("sky", "fabric"), { deg: 80 });
  put(fish, sph(0.0055, 5, 4), mat("rose", "fabric"), { at: [0.048, 0.008, 0.016], shadow: false });
  const a = V(-0.02, 0.09, -0.1), b = V(-0.17, 0.4, -0.16); stand(put(g, cyl(0.0065, 0.0065, a.distanceTo(b), 5, true), mat("oak"), { at: a.clone().add(b).multiplyScalar(0.5).toArray() as P3 }), b.clone().sub(a));
  const fe = leafGeo(0.13, 0.044, { n: 3, arch: 0.8, fold: 0.25 }); [[0.2, ros], [2.2, cream], [4.2, ros]].forEach(([y, m]) => aim(put(g, fe, m as THREE.Material, { at: b.toArray() as P3 }), V(Math.sin(y as number) * 0.6 - 0.5, 0.25, Math.cos(y as number) * 0.6), UP));
  return done("basketToys", g);
}

/* ================================================================== floor cushions, presents ================================================================== */
/** Big floor cushions, seat surface at 0.30. n = 2 or 3 cushions of the same total height. */
export function buildFloorCushionStack(n: 2 | 3 = 3): Piece {
  const g = new THREE.Group(), cols: ColorName[] = n === 3 ? ["denim", "cream", "blush"] : ["denim", "blush"], T = 0.3 / n;
  cols.forEach((c, i) => {
    const S = 0.75 - i * 0.03, b = group(g, [[0, 0.012, -0.008][i]!, T * i, [0, -0.006, 0.01][i]!], [0, [0.03, -0.13, 0.1][i]!, 0]), top = i === cols.length - 1, m = mat(c, "fabric");
    // plump box cushion: bulging sides, soft crown, the top one pulled in by a button
    const R = (d: number, y: number) => flatRR(S - d * 2, S - d * 2, Math.max(0.03, 0.1 - d * 0.5), y, 3);
    loft([R(0.1, 0.002), R(0.022, 0.006), R(0, T * 0.3), R(0, T * 0.66), R(0.02, T * 0.93), R(0.1, T * 1.0), R(0.26, T + 0.004), R(0.33, T - (top ? 0.004 : -0.004))]).into(b, m, { deg: 75 });
    { const y = T * 0.48, r = 0.0075; loft([R(0.002, y - r), R(-r, y), R(0.002, y + r)], undefined, [false, false]).into(b, mat(c === "cream" ? "blush" : "cream", "fabric"), { deg: 80, shadow: false }); }
    if (top) put(b, sph(0.026, 8, 5), mat("cream", "fabric"), { at: [0, T - 0.002, 0], scale: [1, 0.42, 1], shadow: false });
  });
  mergeStatic(g);
  return piece("floorCushionStack", g, { footprint: [0.8, 0.8], height: 0.31, anchors: [{ name: "sit", at: [0, 0.3, 0.16], facing: 0, pose: "sit", approach: [0, 0.76] }] });
}
/** Three presents: a wide one with a smaller one on top, a tall one beside. */
export function buildGiftBoxes(): Piece {
  const g = new THREE.Group(), cream = mat("cream", "satin");
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, c: ColorName, rib: THREE.Material, s: number) => {
    const b = group(g, [x, y, z], [0, yaw, 0]), e = 0.0032, R = 0.016; block(w, h, d, 0.016, 0.007).into(b, mat(c, "satin"), { deg: 40 });
    block(w + e * 2, h + e, R * 2, 0.005, 0.0035, 1).into(b, rib, { shadow: false }); block(R * 2, h + e, d + e * 2, 0.005, 0.0035, 1).into(b, rib, { shadow: false });
    if (s) bowOn(b, rib, [0, h, 0], s, [0, 0.5, 0], 2);
  };
  const gold = mat("butter", "satin");
  box(-0.07, 0, -0.01, 0.3, 0.12, 0.26, 0.12, "rose", cream, 0); box(-0.075, 0.1235, -0.01, 0.18, 0.09, 0.16, -0.22, "sky", cream, 0.052); box(0.19, 0, 0.05, 0.135, 0.25, 0.135, -0.35, "denim", gold, 0.05);
  return done("giftBoxes", g);
}
