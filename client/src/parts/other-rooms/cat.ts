/* libie's corner: bowls, fountain, litter box, tunnel, cat tree, bed, wand, brush and toys.
   One look for all of them: oak, cream, sage, sisal in sand. Paws, a fish and cat ears are the only decoration.

   Everything is sized to libie as the game draws her (scale 0.78): nose to rump 1.05, with tail 1.38, ears at 0.74,
   body 0.57 wide (0.65 with fluff), muzzle at 0.42, front paws 0.37 ahead of her centre. In the tunnel (scale 0.7):
   0.67 to the ears, 0.79 to the tail tip, 0.52 wide. At a "cat" anchor `at` is her centre, feet on that height.
   "scratch" is where she arrives without touching the post; reared up on her hind legs she stands about 0.25 nearer (z 0.5).

   Controls beside animate(k, t):
   buildFoodBowls   parts.food(level 0..1)      heap of kibble, 0 = empty bowl         mv-kibble
   buildLitterBox   parts.dirty(show)           clumps in the sand                     mv-mound
                    mv-scoop                    the scoop on its peg: hide it while a person holds one
   buildCatTunnel   parts.rock(t, amount 0..1)  whole tube rocks around Z              mv-tube, mv-pompom
   buildScratchTree animate(k, t)               toy swings, k = how hard               mv-toy
   buildCatWand     animate(k, t)               feathers swing                         mv-lure
   buildWaterFountain animate(k, t)             k = 1 runs                             mv-water */
import * as THREE from "three";
import { cyl, lathe, mat, mergeStatic, piece, put, sph, type Piece } from "../shared/kit";
import { clamp01, disc, rprofile, rrect, slab, smooth, sweep, tube, type P2, type P3, atRest } from "./soft";

const TAU = Math.PI * 2;
const oak = () => mat("oak", "satin"), sisal = () => mat("sand", "fabric");
const ss = (a: number, b: number, v: number) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
/** Repeatable noise -1..1. */
const rnd = (i: number, j = 0) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
const mv = (parent: THREE.Object3D, name: string, at: P3 = [0, 0, 0]) => { const g = new THREE.Group(); g.name = name; g.position.set(...at); parent.add(g); return g; };

/* ---- shapes this corner needs ---- */

/** Smooth surface from f(i, j); u wraps around when `wrap`. Faces look along du x dv. skip() leaves real holes. */
function surf(nu: number, nv: number, wrap: boolean, f: (i: number, j: number) => P3, skip?: (i: number, j: number) => boolean): THREE.BufferGeometry {
  const w = wrap ? nu : nu + 1, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < w; i++) { pos.push(...f(i, j)); uv.push(i / nu, j / nv); }
  const p = (n: number) => `${pos[n * 3]!.toFixed(5)},${pos[n * 3 + 1]!.toFixed(5)},${pos[n * 3 + 2]!.toFixed(5)}`;
  const tri = (a: number, b: number, c: number) => { const A = p(a), B = p(b), D = p(c); if (A !== B && B !== D && A !== D) idx.push(a, b, c); };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (skip?.(i, j)) continue;
    const a = j * w + i, b = j * w + ((i + 1) % w), c = a + w, d = b + w;
    tri(a, b, d); tri(a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Closed round piping through exactly these points (so it hugs a rim that has the same points). */
function loop(pts: P3[], r: number, n = 6): THREE.BufferGeometry {
  const v = pts.map((p) => new THREE.Vector3(...p)), m = v.length, c = v.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(m);
  const fr = v.map((p, i) => { const t = v[(i + 1) % m]!.clone().sub(v[(i + m - 1) % m]!).normalize(), o = p.clone().sub(c); o.addScaledVector(t, -o.dot(t)).normalize(); return [o, t.cross(o)] as const; });
  return surf(m, n, true, (i, j) => { const a = -(j / n) * TAU, q = v[i]!.clone().addScaledVector(fr[i]![0], Math.cos(a) * r).addScaledVector(fr[i]![1], Math.sin(a) * r); return [q.x, q.y, q.z]; });
}

/** Post, grip or pole wound with rope: one continuous helix, y from 0 to h. Each turn is shaded as a round cord. */
function rope(r: number, h: number, pitch: number, bump: number, seg = 14): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], turns = Math.ceil(h / pitch) + 1;
  const V = (i: number, y0: number, up: number, bulge: number) => { // up -1 / 0 / 1: lower valley, crest, upper valley
    const a = (i / seg) * TAU, y = THREE.MathUtils.clamp(y0 + (i / seg) * pitch, 0, h), rr = r + bump * bulge, c = 0.62, s = 0.78;
    pos.push(Math.sin(a) * rr, y, Math.cos(a) * rr);
    const n = up === 0 ? 1 : c; nor.push(Math.sin(a) * n, up * s, Math.cos(a) * n); uv.push(i / seg, y / h);
  };
  for (let t = -1; t < turns; t++) for (let i = 0; i < seg; i++) {
    const y = t * pitch;
    if (y + pitch * (1 + (i + 1) / seg) <= 0 || y + (i / seg) * pitch >= h) continue;
    for (const [lo, ul, bl, hi, uh, bh] of [[y, -1, 0, y + pitch / 2, 0, 1], [y + pitch / 2, 0, 1, y + pitch, 1, 0]] as const) {
      V(i, lo, ul, bl); V(i + 1, lo, ul, bl); V(i + 1, hi, uh, bh);
      V(i, lo, ul, bl); V(i + 1, hi, uh, bh); V(i, hi, uh, bh);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Rounded-rectangle-ish plan (superellipse), angle from +Z towards +X. */
const plan = (a: number, w: number, d: number, e = 4.5): P2 => {
  const s = Math.sin(a), c = Math.cos(a), k = 1 / Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), 1 / e);
  return [s * k * w / 2, c * k * d / 2];
};

/** Fish outline, nose at -X, length 1. */
function fishShape(L: number): THREE.Shape {
  const s = new THREE.Shape(), q = (a: number, b: number, c: number, d: number) => s.quadraticCurveTo(a * L, b * L, c * L, d * L);
  s.moveTo(-0.5 * L, 0); q(-0.3, -0.27, 0.0, -0.21); q(0.16, -0.18, 0.27, -0.05); q(0.4, -0.2, 0.48, -0.19); q(0.53, -0.17, 0.44, 0);
  q(0.53, 0.17, 0.48, 0.19); q(0.4, 0.2, 0.27, 0.05); q(0.16, 0.18, 0.0, 0.21); q(-0.3, 0.27, -0.5, 0);
  return s;
}
/** Flat paw print lying on a surface, toes towards -Z. */
function paw(parent: THREE.Object3D, m: THREE.Material, size: number, at: P3, turn = 0) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.y = turn; parent.add(g);
  const pad = new THREE.Shape(); pad.moveTo(0, 0.2); pad.bezierCurveTo(0.2, 0.2, 0.2, 0, 0.3, -0.14); pad.bezierCurveTo(0.36, -0.34, 0.14, -0.36, 0, -0.29); pad.bezierCurveTo(-0.14, -0.36, -0.36, -0.34, -0.3, -0.14); pad.bezierCurveTo(-0.2, 0, -0.2, 0.2, 0, 0.2);
  put(g, new THREE.ShapeGeometry(pad, 4), m, { rot: [-Math.PI / 2, 0, 0], scale: size, shadow: false });
  for (const [x, z, r] of [[-0.36, -0.12, 0.3], [-0.14, -0.36, 0.1], [0.14, -0.36, -0.1], [0.36, -0.12, -0.3]] as const)
    put(g, new THREE.CircleGeometry(0.115, 9), m, { at: [x * size, 0, z * size], rot: [-Math.PI / 2, 0, r], scale: [size * 0.92, size * 1.25, size], shadow: false });
}

/** Plush ring: puffs with soft creases between them. Rc = radius of the ring's middle, a x b = half width and half height. Sits on y = 0. */
function donut(Rc: number, a: number, b: number, puffs: number, per = 4, nv = 10): THREE.BufferGeometry {
  const nu = puffs * per;
  return surf(nu, nv, true, (i, j) => {
    const th = (i / nu) * TAU, f = (i % per) / per, c = f === 0 ? 0.87 : 0.97 + 0.03 * Math.sin(Math.PI * f);
    const p = -0.5 * Math.PI + (j / nv) * 1.7 * Math.PI, C = Math.cos(p), S = Math.sin(p), e = 0.8; // from under the outside, over the top, to under the inside
    const x = Math.sign(C) * Math.pow(Math.abs(C), e) * a * c, y = Math.max(0, b + Math.sign(S) * Math.pow(Math.abs(S), e) * b * (S > 0 ? c : 1));
    const r = Rc + x + (c - 1) * a * 0.3;
    return [Math.sin(th) * r, y, Math.cos(th) * r];
  });
}
/** Round soft cushion top, y = 0 at the rim. */
const dome = (r: number, h: number, seg = 24) => lathe([[r, 0], [r * 0.82, h * 0.62], [r * 0.45, h * 0.95], [0, h]], seg);
/** One soft cat ear standing on y = 0, broad side towards +Z. */
const ear = (w: number, h: number) => { const g = lathe([[0.5, 0], [0.485, 0.25], [0.37, 0.62], [0.17, 0.93], [0, 1]], 10).clone(); g.scale(w, h, w * 0.5); g.computeVertexNormals(); return g; };
/** Curved feather, quill at the origin, tip along +Y, bending towards +Z. Two-sided. */
function feather(len: number, w: number, bend: number): THREE.BufferGeometry {
  const n = 6, W = [0.14, 0.6, 0.94, 1, 0.8, 0.44, 0.02], pos: number[] = [], P = (i: number, s: number): P3 => { const u = i / n; return [s * W[i]! * w / 2, u * len - Math.abs(s) * W[i]! * w * 0.22, bend * u * u * len - Math.abs(s) * w * 0.16 * W[i]!]; };
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = P(i, 0), b = P(i, s), c = P(i + 1, 0), d = P(i + 1, s); for (const f of [[a, b, d], [a, d, c]]) { pos.push(...f.flat()); pos.push(...f[0]!, ...f[2]!, ...f[1]!); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals();
  return g;
}
const withParts = <T extends object>(p: Piece, parts: T) => { p.userData.parts = parts; return p as Piece & { userData: { parts: T } }; };

/* ---- bowls ---- */

/** libie 食碗: a bent-wood bridge with two ceramic bowls; food on her left as she stands there, water on her right. */
export function buildFoodBowls() {
  const g = new THREE.Group(), glaze = mat("sage", "gloss"), white = mat("porcelain", "gloss");
  const T = 0.036, D = 0.35, top = 0.185, X = 0.4, bend = 0.085, bx = 0.205;
  // the bridge: a flat board with two real holes, both ends bending down to the floor
  const board = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector2(x! * (X - 0.002), y! * D / 2)));
  for (const s of [-1, 1]) board.holes.push(new THREE.Path().absarc(s * bx, 0, 0.142, 0, TAU, true));
  put(g, slab(board, T, T / 2 - 0.001, 9, 2), oak(), { at: [0, top - T / 2, 0], rot: [-Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) {
    const path: THREE.Vector3[] = [new THREE.Vector3(s * (X - 0.035), top - T / 2, 0), new THREE.Vector3(s * (X - 0.02), top - T / 2, 0), new THREE.Vector3(s * X, top - T / 2, 0)];
    for (let i = 1; i <= 6; i++) { const a = (i / 6) * Math.PI / 2 * 0.93; path.push(new THREE.Vector3(s * (X + Math.sin(a) * bend), top - T / 2 - bend + Math.cos(a) * bend, 0)); }
    const e = path[path.length - 1]!; path.push(new THREE.Vector3(e.x + s * 0.008, 0, 0));
    put(g, sweep(rprofile(D, T, T / 2, 2), path, undefined, undefined), oak());
  }
  // rail in front with a little fish
  put(g, slab(rrect(2 * X + 0.13, 0.074, 0.012), 0.022, 0.005, 2, 1), oak(), { at: [0, 0.115, D / 2 - 0.04] });
  put(g, slab(fishShape(0.19), 0.022, 0.008, 4, 1), white, { at: [0, 0.108, D / 2 - 0.024] });
  put(g, sph(0.007, 6, 4), glaze, { at: [-0.058, 0.115, D / 2 - 0.012], shadow: false });
  // bowls
  for (const s of [-1, 1]) {
    put(g, lathe([[0, 0.05], [0.085, 0.05], [0.115, 0.08], [0.137, 0.14], [0.148, 0.205], [0.156, 0.214], [0.156, 0.224]], 24), glaze, { at: [s * bx, 0, 0] });
    put(g, lathe([[0.156, 0.224], [0.15, 0.23], [0.14, 0.226], [0.126, 0.15], [0.1, 0.1], [0, 0.092]], 24), white, { at: [s * bx, 0, 0] });
  }
  put(g, new THREE.CircleGeometry(0.137, 24), mat("water", "gloss"), { at: [bx, 0.204, 0], rot: [-Math.PI / 2, 0, 0], shadow: false });
  // kibble: a low heap with loose bits: rounds, small crosses would be lost at this size
  const kib = mv(g, "mv-kibble", [-bx, 0.1, 0]), dark = mat("walnut", "matte");
  put(kib, surf(12, 4, true, (i, j) => { const a = (i / 12) * TAU, u = 1 - j / 4, r = u * 0.131; return [Math.sin(a) * r, 0.085 + 0.045 * (1 - u * u) + (u < 1 ? rnd(i, j) * 0.004 : 0), Math.cos(a) * r]; }), dark, { shadow: false });
  for (let i = 0; i < 26; i++) {
    const r = 0.122 * Math.sqrt((i + 0.5) / 26), a = i * 2.39996, y = 0.092 + 0.045 * (1 - (r / 0.131) ** 2);
    put(kib, cyl(0.0135, 0.0145, 0.012, 5), i % 3 ? mat("honey", "matte") : dark, { at: [Math.sin(a) * r, y, Math.cos(a) * r], rot: [rnd(i) * 0.6, a, rnd(i, 3) * 0.6], scale: 1 + rnd(i, 5) * 0.18, shadow: false });
  }
  mergeStatic(kib); mergeStatic(g);
  const food = (level: number) => { const k = clamp01(level); kib.visible = k > 0.02; kib.position.y = 0.1 - (1 - k) * 0.07; const s = 0.8 + 0.2 * k; kib.scale.set(s, 0.5 + 0.5 * k, s); };
  return withParts(piece("foodBowls", g, {
    label: "libie 食碗", footprint: [1.02, 0.36], height: 0.25,
    anchors: [
      { name: "cat", at: [-bx, 0, 0.6], facing: Math.PI, pose: "stand", approach: [-bx, 0.95] },
      { name: "cat-water", at: [bx, 0, 0.6], facing: Math.PI, pose: "stand", approach: [bx, 0.95] },
      { name: "person", at: [0.82, 0, 0.1], facing: -Math.PI / 2, pose: "stand", approach: [0.9, 0.25] },
    ],
  }), { food });
}

/** Ceramic drinking fountain: a sprout with two leaves lets a thin stream fall into the basin. */
export function buildWaterFountain(): Piece {
  const g = new THREE.Group(), white = mat("cream", "gloss"), leaf = mat("sage", "gloss"), water = mat("water", "gloss");
  put(g, lathe([[0.15, 0], [0.16, 0.008], [0.16, 0.024], [0.152, 0.032], [0.12, 0.032]], 24), oak());
  put(g, lathe([[0.13, 0.03], [0.15, 0.034], [0.174, 0.06], [0.185, 0.1], [0.18, 0.142], [0.172, 0.158], [0.162, 0.162], [0.153, 0.154], [0.15, 0.13]], 28), white);
  put(g, new THREE.CircleGeometry(0.153, 28), water, { at: [0, 0.14, 0], rot: [-Math.PI / 2, 0, 0], shadow: false });
  // sprout
  const stem = [[0, 0.11, -0.1], [0, 0.22, -0.108], [0, 0.31, -0.075], [0, 0.335, -0.01], [0, 0.312, 0.035]].map((p) => new THREE.Vector3(...(p as P3)));
  put(g, sweep(rprofile(0.036, 0.036, 0.018, 2), new THREE.CatmullRomCurve3(stem).getPoints(12), (u) => 1.15 - 0.25 * u), leaf);
  for (const s of [-1, 1]) {
    const l = surf(8, 4, false, (i, j) => { const u = i / 8, v = (j / 4) * 2 - 1, w = 0.08 * Math.pow(u * 0.96 + 0.04, 0.75) * Math.pow(1 - u, 0.85); return [s * u * 0.115, 0.05 * Math.sin(u * 2.3) + 0.35 * w * v * v, v * w * s]; });
    put(g, thick(l, 0.007), leaf, { at: [s * 0.008, 0.325, -0.052], rot: [0, s * 0.3, 0] });
  }
  put(g, disc(0.045, 0.02, 0.008, 14, 0.04, 1), leaf, { at: [0, 0.142, -0.103] });
  const run = mv(g, "mv-water"), st = put(run, sweep(rprofile(0.017, 0.017, 0.0085, 2), [new THREE.Vector3(0, 0.312, 0.034), new THREE.Vector3(0, 0.27, 0.05), new THREE.Vector3(0, 0.2, 0.06), new THREE.Vector3(0, 0.138, 0.064)], (u) => 1.1 - 0.35 * u), water, { shadow: false });
  const rings = [0, 1].map(() => put(run, new THREE.TorusGeometry(1, 0.05, 3, 16), white, { at: [0, 0.141, 0.064], rot: [Math.PI / 2, 0, 0], shadow: false }));
  mergeStatic(g);
  return atRest(piece("waterFountain", g, { label: "libie 飲水機", footprint: [0.38, 0.38], height: 0.4, anchors: [{ name: "cat", at: [0, 0, 0.72], facing: Math.PI, pose: "stand", approach: [0, 1.05] }] }, (k, t) => {
    run.visible = k > 0.02; st.scale.set(1 + Math.sin(t * 9) * 0.08, 1, 1);
    rings.forEach((r, i) => { const f = (t * 0.7 + i * 0.5) % 1; r.scale.set(0.012 + f * 0.062, 0.012 + f * 0.062, 0.02 + 0.03 * (1 - f)); });
  }));
}
/** Give an open sheet a real thickness by adding its back and closing the rim roughly (for small leaves). */
function thick(g: THREE.BufferGeometry, th: number): THREE.BufferGeometry {
  const n = g.attributes.position!.count, p = g.attributes.position!, m = g.attributes.normal!.clone(), ix = Array.from(g.index!.array), pos: number[] = [], uv = new Float32Array(n * 4);
  const same = new Map<string, THREE.Vector3>(), key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(4)).join();
  for (let i = 0; i < n; i++) { const v = new THREE.Vector3().fromBufferAttribute(m, i), q = same.get(key(i)); if (q) q.add(v); else same.set(key(i), v); }
  for (let i = 0; i < n; i++) { const v = same.get(key(i))!.clone().normalize(); m.setXYZ(i, v.x, v.y, v.z); }
  for (const s of [0.5, -0.5]) for (let i = 0; i < n; i++) pos.push(p.getX(i) + m.getX(i) * th * s, p.getY(i) + m.getY(i) * th * s, p.getZ(i) + m.getZ(i) * th * s);
  const idx = [...ix], edge = new Map<string, [number, number]>();
  for (let f = 0; f < ix.length; f += 3) { const [a, b, c] = [ix[f]!, ix[f + 1]!, ix[f + 2]!]; idx.push(a + n, c + n, b + n); for (const [u, v] of [[a, b], [b, c], [c, a]] as const) { const r = `${v},${u}`; if (edge.has(r)) edge.delete(r); else edge.set(`${u},${v}`, [u, v]); } }
  for (const [u, v] of edge.values()) idx.push(v, u, u + n, v, u + n, v + n);
  const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); out.setIndex(idx);
  return smooth(out, 50);
}

/* ---- litter ---- */

/** 貓砂盆: open box with high sides at the back that sweep down to a low step in front. */
export function buildLitterBox() {
  const g = new THREE.Group(), W = 1.02, D = 0.76, tray = mat("sage", "satin"), shell = mat("cream", "satin"), sand = mat("sand", "matte"), N = 44;
  const rimY = (a: number) => { const z = plan(a, 1, 1)[1] * 2; return 0.17 + 0.23 * ss(0.72, -0.55, z); };
  const at = (a: number, k: number, y: number): P3 => { const [x, z] = plan(a, W * k, D * k); return [x, y, z]; };
  const ang = (i: number) => { const a = (i / N) * TAU; return a + 0.11 * Math.sin(4 * a); }; // more points in the corners
  // lower tray, a soft step, then the taller cream shell
  put(g, surf(N, 6, true, (i, j) => { const a = ang(i); return ([at(a, 0.6, 0.012), at(a, 0.88, 0.004), at(a, 0.93, 0.022), at(a, 0.965, 0.1), at(a, 0.968, 0.118), at(a, 0.955, 0.126), at(a, 0.93, 0.126)] as P3[])[j]!; }), tray);
  put(g, surf(N, 5, true, (i, j) => { const a = ang(i), h = rimY(a); return ([at(a, 0.935, 0.12), at(a, 0.96, 0.12 + (h - 0.12) * 0.5), at(a, 0.985, h), at(a, 0.945, h), at(a, 0.915, 0.12 + (h - 0.12) * 0.45), at(a, 0.885, 0.09)] as P3[])[j]!; }), shell);
  // oak edge that follows the sweep of the wall
  const rim = Array.from({ length: N }, (_, i) => { const a = ang(i); return at(a, 0.965, rimY(a) + 0.003); });
  put(g, loop(rim, 0.0175, 6), oak());
  // raked sand
  const nx = 12, nz = 40;
  put(g, surf(nx, nz, false, (i, j) => {
    const u = (i / nx) * 2 - 1, v = 1 - (j / nz) * 2, r = Math.max(Math.abs(u), Math.abs(v)), a = Math.atan2(u, v), [x, z] = plan(a, W * 0.9 * r, D * 0.9 * r);
    const f = ss(1, 0.8, r);
    return [x, 0.118 + 0.012 * (1 - r * r) + f * 0.0075 * Math.sin((z + 0.03 * Math.sin(x * 7 + 0.6)) * TAU / 0.062) + (1 - f) * 0.006, z];
  }), sand, { shadow: false });
  // mat with paw prints
  put(g, slab(rrect(0.66, 0.34, 0.12), 0.016, 0.007, 3, 1), tray, { at: [0, 0.008, D / 2 + 0.2], rot: [-Math.PI / 2, 0, 0] });
  for (const [x, z, r] of [[-0.17, 0.03, 0.25], [0.01, -0.045, -0.1], [0.18, 0.035, -0.3]] as const) paw(g, shell, 0.115, [x, 0.0175, D / 2 + 0.2 + z], r);
  put(g, cyl(0.009, 0.009, 0.05, 8), oak(), { at: [W / 2 + 0.005, 0.318, -0.13], rot: [0, 0, Math.PI / 2] });

  const mound = mv(g, "mv-mound", [-0.12, 0.122, -0.06]);
  for (const [x, z, r, s] of [[0, 0, 0.066, 0], [0.085, 0.03, 0.045, 3], [-0.06, 0.055, 0.04, 6], [0.03, -0.075, 0.036, 9], [0.36, 0.1, 0.045, 12], [0.42, 0.06, 0.03, 15]] as const)
    put(mound, surf(9, 4, true, (i, j) => { const a = (i / 9) * TAU + s, p = (j / 4) * Math.PI / 2, q = r * (1 + 0.16 * rnd(i + s, j)); return [x + Math.sin(a) * Math.cos(p) * q * 1.15, Math.sin(p) * q * 0.72 - 0.004, z + Math.cos(a) * Math.cos(p) * q]; }), mat("stone", "matte"));
  mergeStatic(mound);

  // scoop on its peg: pivot = the peg, blade down
  const scoop = mv(g, "mv-scoop", [W / 2 + 0.026, 0.318, -0.13]), blade = rrect(0.125, 0.13, [0.02, 0.02, 0.045, 0.045]);
  for (let i = 0; i < 4; i++) { const x = -0.036 + i * 0.024, h = new THREE.Path(); h.absarc(x, 0.028, 0.0062, 0, Math.PI, false); h.absarc(x, -0.032, 0.0062, Math.PI, TAU, false); blade.holes.push(h); }
  put(scoop, slab(blade, 0.008, 0, 3), tray, { at: [0, -0.215, 0], rot: [0, Math.PI / 2, 0] });
  put(scoop, sweep(rprofile(0.007, 0.034, 0.003, 1), [[-0.03, -0.062], [0.045, -0.062], [0.062, -0.045], [0.063, 0], [0.062, 0.045], [0.045, 0.062], [-0.03, 0.062]].map(([y, z]) => new THREE.Vector3(0.015, -0.215 + y!, z!)), (u) => [1, 1 - 0.45 * Math.abs(2 * u - 1) ** 3], new THREE.Vector3(1, 0, 0)), tray);
  put(scoop, sweep(rprofile(0.024, 0.017, 0.008, 2), [0.016, 0.004, -0.02, -0.07, -0.12, -0.155].map((y) => new THREE.Vector3(0, y, 0)), (u) => 0.75 + 0.4 * Math.sin(Math.PI * Math.min(1, 0.12 + u))), oak());
  scoop.rotation.x = 0.06; mergeStatic(scoop); mergeStatic(g);

  return withParts(piece("litterBox", g, {
    label: "貓砂盆", footprint: [1.1, 0.78], height: 0.42,
    anchors: [
      { name: "scoop", at: [0.86, 0, 0.12], facing: -Math.PI / 2, pose: "stand", approach: [0.98, 0.2] },
      { name: "cat", at: [-0.04, 0.125, 0], facing: Math.PI / 2, pose: "stand", approach: [0, 0.98] },
    ],
  }), { dirty: (show: boolean) => { mound.visible = show; } });
}

/* ---- tunnel ---- */

/** 貓隧道: crinkle fabric on five spring rings, with a real peep hole. Open along Z. */
export function buildCatTunnel() {
  const g = new THREE.Group(), body = mv(g, "mv-tube"), out = mat("sage", "fabric"), lin = mat("cream", "fabric");
  const L = 1.9, R = 0.46, yc = 0.41, spans = 4, holeA = Math.PI / 6, holeZ = L / spans / 2, holeR = 0.15; // hole in the second span from the front, 30 degrees off the top towards +X
  /** Point of the skin: `d` inside the outer face; pressed flat where it lies on the floor. */
  const skin = (th: number, z: number, d: number, n: number): P3 => {
    const f = ((z + L / 2) / L) * spans, s = Math.pow(Math.abs(Math.sin(Math.PI * f)), 0.75), r = R - d - s * (0.036 + 0.012 * Math.cos(th)) + n * s;
    return [Math.sin(th) * r, Math.max(0.004 + d, yc + Math.cos(th) * r), z];
  };
  const layer = (nu: number, per: number, d: number, hu: number, hv: number, wrinkle: number, inside: boolean) => {
    const nv = per * spans, iu = Math.round((holeA / TAU) * nu), iv = Math.round(((holeZ + L / 2) / L) * nv * 2) / 2;
    const near = (i: number) => { let q = i - iu; if (q > nu / 2) q -= nu; return q; };
    const geo = surf(nu, nv, true, (i, j) => {
      let th = (i / nu) * TAU, z = (j / nv - 0.5) * L; const a = near(i), b = j - iv;
      if (Math.abs(a) <= hu && Math.abs(b) <= hv) { const x = a * (TAU / nu) * R, y = b * (L / nv), l = Math.hypot(x, y) || 1; th = holeA + (x / l) * holeR / R; z = holeZ + (y / l) * holeR; } // the cut edge becomes a circle
      return skin(th, z, d, wrinkle * (rnd(i, j) * 0.6 + Math.sin(i * Math.PI / 2 + j * 0.9) * 0.6));
    }, (i, j) => near(i) >= -hu && near(i) < hu && j >= iv - hv && j < iv + hv);
    if (!inside) { const ix = geo.index!; for (let k = 0; k < ix.count; k += 3) { const q = ix.getX(k); ix.setX(k, ix.getX(k + 1)); ix.setX(k + 1, q); } geo.computeVertexNormals(); }
    return geo;
  };
  put(body, layer(36, 5, 0, 2, 1.5, 0.011, false), out);
  put(body, layer(24, 4, 0.012, 1, 1, 0, true), lin);
  // spring rings under piping: the two mouths are full rolls, the ones between show only outside
  for (let r = 0; r <= spans; r++) {
    const z = (r / spans - 0.5) * L, end = r === 0 || r === spans, n = end ? 6 : 3, w = end ? 0.02 : 0.015;
    put(body, surf(36, n, true, (i, j) => { const th = (i / 36) * TAU, p = end ? (j / n) * TAU : -1.75 + (j / n) * 3.5, rr = R + (end ? -0.006 : 0) + Math.cos(p) * w; return [Math.sin(th) * rr, Math.max(0.002 + (1 + Math.cos(p - th * 0)) * 0.001, yc + Math.cos(th) * rr), z + Math.sin(p) * w]; }), lin);
  }
  // hole rim
  const rim: P3[] = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU, p = skin(holeA + Math.cos(a) * (holeR + 0.002) / R, holeZ + Math.sin(a) * (holeR + 0.002), 0.004, 0); return p; });
  put(body, loop(rim, 0.017, 5), lin);
  // pompom at the front mouth
  const a = 0.62, pom = mv(body, "mv-pompom", [Math.sin(a) * (R - 0.02), yc + Math.cos(a) * (R - 0.02), L / 2 + 0.03]);
  put(pom, cyl(0.004, 0.004, 0.13, 5, true), lin, { at: [0, -0.065, 0], shadow: false });
  put(pom, fluff(0.062), lin, { at: [0, -0.175, 0] });
  mergeStatic(pom); mergeStatic(body); mergeStatic(g);
  const rock = (t: number, amount: number) => { body.rotation.z = Math.sin(t * 6.5) * 0.022 * amount; pom.rotation.z = Math.sin(t * 3.1) * (0.06 + 0.4 * amount); pom.rotation.x = Math.cos(t * 2.3) * (0.03 + 0.2 * amount); };
  return withParts(piece("catTunnel", g, {
    label: "貓隧道", footprint: [0.96, 1.96], height: 0.89,
    anchors: [
      { name: "cat-in", at: [0, 0, 1.15], facing: Math.PI, pose: "stand", approach: [0, 1.5] },
      { name: "cat-out", at: [0, 0, -1.15], facing: Math.PI, pose: "stand", approach: [0, -1.5] },
    ],
  }, (k, t) => rock(t, k)), { rock });
}
/** Yarn pompom: a ball with ruffled surface. */
function fluff(r: number, n = 11) { return surf(n, 6, true, (i, j) => { const a = ((i + (j % 2) * 0.5) / n) * TAU, p = -Math.PI / 2 + (j / 6) * Math.PI, q = j === 0 || j === 6 ? r : r * (1 + 0.1 * rnd(i, j)); return [Math.sin(a) * Math.cos(p) * q, Math.sin(p) * q, Math.cos(a) * Math.cos(p) * q]; }); }

/* ---- cat tree ---- */

/** 貓抓柱: tall sisal post to scratch, a step half way, a nest with cat ears on top. */
export function buildScratchTree(): Piece {
  const g = new THREE.Group(), plush = mat("sage", "fabric"), soft = mat("cream", "fabric");
  const A: P2 = [-0.28, 0.02], B: P2 = [0.3, -0.08], mid: P2 = [0.34, -0.05], topY = 1.2, midY = 0.6, NR = 0.38;
  put(g, slab(rrect(1.1, 0.68, 0.31), 0.05, 0.02, 4, 2), oak(), { at: [0.01, 0.025, -0.06], rot: [-Math.PI / 2, 0, 0] });
  for (const [[x, z], r, h] of [[A, 0.088, topY], [B, 0.074, midY]] as const) {
    put(g, lathe([[r + 0.026, 0], [r + 0.026, 0.034], [r + 0.017, 0.044], [r - 0.01, 0.044]], 16), oak(), { at: [x, 0.049, z] });
    put(g, rope(r, h - 0.13, 0.063, 0.0175, 12), sisal(), { at: [x, 0.092, z] });
    put(g, lathe([[r - 0.01, 0], [r + 0.018, 0], [r + 0.028, 0.012], [r + 0.028, 0.045]], 16), oak(), { at: [x, h - 0.044, z] });
  }
  // step: oak board with a plush pad
  put(g, slab(rrect(0.62, 0.56, 0.23), 0.034, 0.014, 3, 1), oak(), { at: [mid[0], midY + 0.017, mid[1]], rot: [-Math.PI / 2, 0, 0] });
  put(g, slab(rrect(0.54, 0.48, 0.195), 0.036, 0.018, 3, 2), soft, { at: [mid[0], midY + 0.046, mid[1]], rot: [-Math.PI / 2, 0, 0] });
  // nest
  const nest = new THREE.Group(); nest.position.set(A[0], topY, A[1] - 0.05); g.add(nest);
  put(nest, lathe([[0, 0], [NR - 0.012, 0], [NR, 0.011], [NR, 0.026], [NR - 0.011, 0.037], [NR - 0.12, 0.037]], 28), oak());
  put(nest, donut(NR - 0.095, 0.095, 0.075, 11, 3, 8), plush, { at: [0, 0.034, 0] });
  put(nest, dome(NR - 0.14, 0.03, 20), soft, { at: [0, 0.075, 0] });
  for (const s of [-1, 1]) { put(nest, ear(0.19, 0.125), plush, { at: [s * 0.2, 0.145, -0.212], rot: [-0.12, -s * 0.45, -s * 0.22] }); put(nest, ear(0.115, 0.082), soft, { at: [s * 0.195, 0.155, -0.184], rot: [-0.12, -s * 0.45, -s * 0.22] }); }
  // toy over the step, clear of the scratching side
  const toy = mv(g, "mv-toy", [0.055, topY + 0.004, 0.06]);
  put(toy, cyl(0.0035, 0.0035, 0.2, 5, true), soft, { at: [0, -0.1, 0], shadow: false });
  put(toy, sph(0.045, 10, 7), plush, { at: [0, -0.24, 0] });
  for (const s of [-1, 1]) put(toy, feather(0.12, 0.045, 0.25), soft, { at: [s * 0.01, -0.275, 0], rot: [Math.PI, s * 1.2, s * 0.35] });
  mergeStatic(toy); mergeStatic(g);
  return piece("scratchTree", g, {
    label: "貓抓柱", footprint: [1.32, 0.78], height: 1.47,
    anchors: [
      { name: "scratch", at: [A[0], 0, 0.74], facing: Math.PI, pose: "stand", approach: [A[0], 1.05] },
      { name: "mid", at: [mid[0], midY + 0.064, mid[1]], facing: 0, pose: "sit", approach: [0.4, 0.75] },
      { name: "perch", at: [A[0], topY + 0.1, A[1] - 0.05], facing: 0, pose: "sleep", approach: [0.4, 0.75] },
    ],
  }, (k, t) => { toy.rotation.z = Math.sin(t * 2.6) * (0.05 + 0.4 * k); toy.rotation.x = Math.cos(t * 2.1) * (0.03 + 0.25 * k); });
}

/** Plush round bed with cat ears; libie curls up in it. */
export function buildCatBed(): Piece {
  const g = new THREE.Group(), plush = mat("sage", "fabric"), soft = mat("cream", "fabric");
  put(g, donut(0.375, 0.135, 0.1, 12), plush);
  put(g, dome(0.3, 0.035, 28), soft, { at: [0, 0.07, 0] });
  for (const s of [-1, 1]) { put(g, ear(0.245, 0.15), plush, { at: [s * 0.23, 0.17, -0.31], rot: [-0.15, -s * 0.55, -s * 0.2] }); put(g, ear(0.15, 0.1), soft, { at: [s * 0.224, 0.18, -0.277], rot: [-0.15, -s * 0.55, -s * 0.2] }); }
  mergeStatic(g);
  return piece("catBed", g, { footprint: [1.02, 1.02], height: 0.34, anchors: [{ name: "cat", at: [0, 0.1, 0], facing: 0, pose: "sleep", approach: [0, 0.9] }] });
}

/* ---- things that get waved, stroked or batted ---- */

/** Wand toy. Origin = the feathers, handle towards +X; the game hangs it 0.55 above the cat. */
export function buildCatWand(): Piece {
  const g = new THREE.Group(), soft = mat("cream", "fabric"), plush = mat("sage", "fabric"), tip = new THREE.Vector3(0, 0.5, 0);
  const h0 = new THREE.Vector3(0.66, 0.4, 0), h1 = new THREE.Vector3(0.82, 0.267, 0), dir = h1.clone().sub(h0);
  const rod = new THREE.CatmullRomCurve3([tip, new THREE.Vector3(0.14, 0.565, 0), new THREE.Vector3(0.4, 0.55, 0), h0, h1]).getPoints(18);
  put(g, sweep(rprofile(0.018, 0.018, 0.009, 1), rod, (u) => 0.42 + 0.58 * u), oak());
  const grip = new THREE.Group(); grip.position.copy(h0); grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()); g.add(grip);
  put(grip, disc(0.0195, 0.022, 0.006, 10), oak(), { at: [0, 0.004, 0] });
  put(grip, rope(0.0135, 0.2, 0.0175, 0.005, 8), sisal(), { at: [0, 0.015, 0] });
  put(grip, disc(0.021, 0.03, 0.01, 10), oak(), { at: [0, 0.225, 0] });
  put(grip, tube([[0, 0.236, 0], [0.024, 0.262, 0], [0, 0.29, 0], [-0.024, 0.262, 0]], 0.003, { closed: true, seg: 14, radial: 4 }), soft, { shadow: false });
  const lure = mv(g, "mv-lure", [tip.x, tip.y, 0]);
  put(lure, cyl(0.0028, 0.0028, 0.42, 4, true), soft, { at: [0, -0.21, 0], shadow: false });
  put(lure, sph(0.017, 8, 6), oak(), { at: [0, -0.425, 0] });
  for (let i = 0; i < 6; i++) { // long sage feathers outside, short cream ones between them, all splayed
    const a = (i / 6) * TAU + 0.4, long = i % 2 === 0, f = put(lure, feather(long ? 0.25 : 0.19, long ? 0.054 : 0.05, long ? 0.42 : 0.16), long ? plush : soft, { at: [Math.sin(a) * 0.006, -0.432, Math.cos(a) * 0.006] });
    f.rotation.order = "YXZ"; f.rotation.set(Math.PI - (long ? 0.2 : 0.62), a, 0);
  }
  mergeStatic(lure); mergeStatic(g);
  return piece("catWand", g, { footprint: [0, 0], height: 0.6, anchors: [], mount: "surface" }, (k, t) => { lure.rotation.z = Math.sin(t * 5.2) * (0.08 + 0.42 * k); lure.rotation.x = Math.cos(t * 4.1) * (0.05 + 0.25 * k); });
}

/** Pin brush. Origin = middle of the pin tips, pins down, handle towards +X. */
export function buildCatBrush(): Piece {
  const g = new THREE.Group(), pins = mat("steel", "metal"), xs = [-0.082, -0.078, -0.064, -0.035, 0, 0.035, 0.064, 0.082, 0.1, 0.13, 0.17, 0.21, 0.24, 0.254, 0.258], w = [0.012, 0.05, 0.082, 0.104, 0.11, 0.1, 0.074, 0.046, 0.032, 0.03, 0.036, 0.04, 0.036, 0.022, 0.006];
  put(g, sweep(rprofile(1, 1, 0.5, 3), xs.map((x) => new THREE.Vector3(x, 0.055 + 0.02 * ss(0.05, 0.24, x), 0)), (u) => { const i = Math.round(u * (xs.length - 1)); return [w[i]!, 0.024 * Math.min(1, w[i]! / 0.026)]; }), oak());
  put(g, sph(0.05, 16, 8), mat("sage", "fabric"), { at: [0, 0.042, 0], scale: [1.36, 0.28, 0.9], shadow: false });
  for (const [z, n] of [[-0.03, 4], [-0.01, 5], [0.01, 5], [0.03, 4]] as const) for (let i = 0; i < n; i++) put(g, cyl(0.0021, 0.0031, 0.034, 5), pins, { at: [(i - (n - 1) / 2) * 0.024, 0.017, z], shadow: false });
  put(g, tube([[0.238, 0.074, 0], [0.258, 0.076, 0.012], [0.282, 0.073, 0.013], [0.294, 0.071, 0], [0.282, 0.073, -0.013], [0.258, 0.076, -0.012]], 0.0026, { closed: true, seg: 18, radial: 4 }), mat("cream", "fabric"), { shadow: false });
  mergeStatic(g);
  return piece("catBrush", g, { footprint: [0, 0], height: 0.1, anchors: [], mount: "surface" });
}

/** Three small toys on the rug: felt ball, mouse, crinkle fish. */
export function buildCatToys(): Piece {
  const g = new THREE.Group(), sage = mat("sage", "fabric"), soft = mat("cream", "fabric"), ball = mat("honey", "fabric"), dark = mat("charcoal", "satin"), dot = sph(0.0062, 5, 3);
  put(g, sph(0.06, 10, 7), ball, { at: [-0.17, 0.059, -0.06] });
  put(g, new THREE.TorusGeometry(0.058, 0.0055, 3, 14), soft, { at: [-0.17, 0.059, -0.06], rot: [0.9, 0.5, 0], shadow: false });
  // mouse, nose towards +X
  const m = new THREE.Group(); m.position.set(0.06, 0, -0.1); m.rotation.y = 0.5; g.add(m);
  put(m, surf(10, 7, true, (i, j) => { const u = Math.pow(j / 7, 1.35), a = -(i / 10) * TAU, r = 0.052 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.6) * (1 - 0.3 * u); return [-0.075 + u * 0.165, Math.max(0, 0.034 + Math.cos(a) * r), -Math.sin(a) * r]; }), soft);
  for (const s of [-1, 1]) { put(m, cyl(0.022, 0.016, 0.009, 10), sage, { at: [0.024, 0.08, s * 0.033] }).quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.62, 0.42, s * 0.66).normalize()); put(m, dot, dark, { at: [0.063, 0.053, s * 0.02], shadow: false }); }
  put(m, dot, dark, { at: [0.09, 0.036, 0], scale: 1.2, shadow: false });
  put(m, tube([[-0.07, 0.02, 0], [-0.11, 0.006, 0.014], [-0.15, 0.006, -0.014], [-0.19, 0.01, 0.012]], 0.0045, { seg: 10, radial: 4 }), sage, { shadow: false });
  // crinkle fish: a puffed pocket with a flat tail, nose towards -X
  const f = new THREE.Group(); f.position.set(0.0, 0.022, 0.1); f.rotation.y = 0.35; g.add(f);
  const W = [0.004, 0.03, 0.045, 0.049, 0.043, 0.028, 0.013, 0.03, 0.046], T = [0.002, 0.014, 0.021, 0.022, 0.018, 0.011, 0.006, 0.005, 0.003], X = [-0.12, -0.103, -0.075, -0.04, 0, 0.035, 0.06, 0.09, 0.118];
  put(f, smooth(surf(8, 8, true, (i, j) => { const a = -(i / 8) * TAU, c = Math.cos(a), k = Math.sin(a), n = 1 + rnd(i, j) * 0.09; return [X[j]! - (j > 6 ? 0.03 * (1 - Math.abs(k)) * (j - 6) / 2 : 0), Math.max(-0.021, c * T[j]! * n), k * W[j]! * n]; }), 28), sage);
  put(f, dot, dark, { at: [-0.082, 0.018, 0.012], shadow: false });
  mergeStatic(g);
  return piece("catToys", g, { footprint: [0, 0], height: 0.12, anchors: [] });
}
