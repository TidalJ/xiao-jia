/* Balcony: outdoor furniture, railing, plants, lights and rug in oak, sage, cream and terracotta.

   buildLoungeChair   "陽台休閒椅"  anchor "seat" looks along +Z.
   buildTeaTable      goes between two chairs, 0.42 high.
   buildRailing(w)    2.4 wide by default, runs along X. Segments repeat without a gap: put the next one at x + w. Posts stand at
                      a quarter and three quarters, so they stay evenly spaced over the joints. Any width works.
   buildPlanterBox    0.9 wide; the front (+Z) has the trailing greens.
   buildPottedTree    small lemon tree in a terracotta pot.
   buildStringLights(w) origin = the LEFT hook: the hooks are at x = 0 and x = w, y = 0, z = 0.03 in front of the wall (z = 0);
                      the string sags below. animate(k, t): k = light 0..1 with a slight shimmer.
                      p.userData.lampMaterial is its own material (one per piece), also usable directly.
   buildOutdoorRug    1.8 x 1.1, flat-woven, no footprint. */
import * as THREE from "three";
import { C, cyl, lathe, mat, mergeStatic, piece, put, sph, type Piece } from "../shared/kit";
import { clamp01, cushion, leg, lerp, pipe, rprofile, rrect, smooth, sweep, warp, type P2, type P3 } from "./soft";

const PI = Math.PI, TAU = PI * 2, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const ngon = (n: number, r = 1): P2[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r]);
/** Straight board with softened long edges between two points; `up` = direction of its thickness. */
const beam = (a: P3, b: P3, w: number, h: number, r = 0.008, up = Y, k = 1) => sweep(rprofile(w, h, r, k), [V(...a), V(...b)], undefined, up);

/** One leaf along +Z: rounded outline, sunken midrib, droop. 6 triangles (`full`: 10, rounder). Normals are blended towards `soft`. */
function leafGeo(l: number, w: number, bend = 0.4, full = false): THREE.BufferGeometry {
  const y = (t: number) => -bend * t * t * l, up = w * 0.14;
  const p: P3[] = full
    ? [[0, 0, 0], [-w / 2, y(0.36) + up, l * 0.36], [-w * 0.34, y(0.74) + up * 0.6, l * 0.74], [0, y(1), l], [w * 0.34, y(0.74) + up * 0.6, l * 0.74], [w / 2, y(0.36) + up, l * 0.36], [0, y(0.5), l * 0.5]]
    : [[0, 0, 0], [-w / 2, y(0.42) + up, l * 0.42], [0, y(1), l], [w / 2, y(0.42) + up, l * 0.42], [0, y(0.46), l * 0.46]];
  const idx = full ? [6, 0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 0, 5, 1, 1, 5, 4, 1, 4, 2, 2, 4, 3] : [4, 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 0, 3, 1, 1, 3, 2];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p.flat(), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(p.length * 2), 2)); g.setIndex(idx);
  return smooth(g, 20);
}
/** Place a leaf: stem point, direction it grows, and the centre of its bush. Shading leans to the outside of the bush, so many leaves read as one soft shape. */
function growLeaf(parent: THREE.Object3D, m: THREE.Material, l: number, w: number, bend: number, at: THREE.Vector3, dir: THREE.Vector3, heart: THREE.Vector3, o: { full?: boolean; soft?: number; roll?: number } = {}) {
  const z = dir.clone().normalize(), x = new THREE.Vector3().crossVectors(Math.abs(z.y) > 0.98 ? Z : Y, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  const mx = new THREE.Matrix4().makeBasis(x, y, z); if (o.roll) mx.multiply(new THREE.Matrix4().makeRotationZ(o.roll)); mx.setPosition(at);
  const g = leafGeo(l, w, bend, o.full).applyMatrix4(mx), n = g.attributes.normal!, p = g.attributes.position!, v = new THREE.Vector3(), c = new THREE.Vector3(), soft = o.soft ?? 0.55;
  for (let i = 0; i < n.count; i++) { c.fromBufferAttribute(p, i).sub(heart).normalize(); v.fromBufferAttribute(n, i).multiplyScalar(1 - soft).addScaledVector(c, soft).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  put(parent, g, m);
}

/** Thick box cushion with a round outline, soft edges and a gentle crown (h = thickness at the edge seam plus crown). Top faces +Y. */
function pad(w: number, d: number, h: number, r: number): THREE.BufferGeometry {
  const e = h / 2, body = tub(w, d, r, [[0.17, -e], [0.06, -e + 0.006], [0.02, -e + 0.026], [0.002, -e + 0.055], [0, 0], [0.002, e - 0.058], [0.02, e - 0.028], [0.06, e - 0.008], [0.17, e + 0.004]], 4, 180);
  const top = tub(w, d, r, [[0.17, e + 0.004], [Math.min(w, d) / 2 - 0.02, e + 0.008]], 4, 180), low = tub(w, d, r, [[Math.min(w, d) / 2 - 0.02, -e], [0.17, -e]], 4, 180);
  const g = new THREE.BufferGeometry();
  for (const k of ["position", "normal", "uv"] as const) g.setAttribute(k, new THREE.Float32BufferAttribute([body, top, low].flatMap((q) => [...q.attributes[k]!.array]), k === "uv" ? 2 : 3));
  return smooth(g, 180);
}

/* ------------------------------------------------------------------ lounge chair ---- */
export function buildLoungeChair(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), sage = mat("sage", "fabric"), cream = mat("cream", "fabric");
  const xs = 0.35;
  for (const s of [-1, 1]) {
    const x = s * xs;
    // tapered legs, the back one raked
    const post = rprofile(1, 1, 0.42, 2);
    put(g, sweep(post, [V(x, 0, 0.345), V(x, 0.012, 0.344), V(x, 0.24, 0.322), V(x, 0.5, 0.3)], (u) => [lerp(0.03, 0.044, u), lerp(0.034, 0.05, u)], X), oak);
    put(g, sweep(post, [V(x, 0, -0.4), V(x, 0.012, -0.397), V(x, 0.2, -0.335), V(x, 0.44, -0.27)], (u) => [lerp(0.03, 0.044, u), lerp(0.034, 0.05, u)], X), oak);
    // arm: a paddle that slopes to the back and grows wider in front
    const arm = [0, 0.012, 0.035, 0.08, 0.25, 0.42, 0.6, 0.76, 0.88, 0.945, 0.98, 1].map((u) => { const z = lerp(-0.365, 0.375, u); return V(x + s * 0.004, 0.447 + 0.075 * u + 0.012 * Math.sin(u * PI) - 0.02 * Math.pow(u, 6), z); });
    put(g, sweep(rprofile(1, 0.034, 0.015, 2), arm, (n) => { const u = [0, 0.012, 0.035, 0.08, 0.25, 0.42, 0.6, 0.76, 0.88, 0.945, 0.98, 1][Math.round(n * 11)]!, d = Math.min(u, 1 - u) / 0.07, e = d >= 1 ? 1 : 0.42 + 0.58 * Math.sqrt(1 - (1 - d) ** 2); return [lerp(0.054, 0.096, u * u * (3 - 2 * u)) * e, 0.45 + 0.55 * e]; }, Y), oak);
    put(g, beam([x, 0.176, -0.33], [x, 0.225, 0.325], 0.03, 0.058, 0.012, Y), oak);
    // back stile
    put(g, sweep(rprofile(0.034, 0.03, 0.012, 1), [V(s * 0.285, 0.17, -0.255), V(s * 0.285, 0.45, -0.335), V(s * 0.278, 0.79, -0.432)], (u) => (u > 0.99 ? 0.8 : 1), X), oak);
  }
  put(g, beam([-xs, 0.212, 0.3], [xs, 0.212, 0.3], 0.03, 0.058, 0.012), oak);
  put(g, beam([-xs, 0.18, -0.28], [xs, 0.18, -0.28], 0.03, 0.05, 0.012), oak);
  for (const u of [0.2, 0.5, 0.8]) { const z = lerp(-0.24, 0.29, u); put(g, beam([-xs, 0.196 + 0.03 * u, z], [xs, 0.196 + 0.03 * u, z], 0.06, 0.016, 0.006), oak); }
  // back slats, slightly bowed, and a crest rail
  const at = (y: number) => lerp(-0.255, -0.432, (y - 0.17) / 0.62);
  for (const y of [0.45, 0.58]) put(g, sweep(rprofile(0.014, 0.05, 0.006, 1), [-1, 0, 1].map((t) => V(t * 0.285, y, at(y) - 0.012 * (1 - t * t))), undefined, Y), oak);
  put(g, sweep(rprofile(0.03, 0.062, 0.014, 2), Array.from({ length: 9 }, (_, i) => { const t = i / 4 - 1; return V(t * 0.318, 0.782 + 0.016 * (1 - t * t), at(0.78) - 0.004 - 0.018 * (1 - t * t)); }), (u) => { const d = Math.min(u, 1 - u) / 0.1; return d >= 1 ? 1 : 0.5 + 0.5 * Math.sqrt(1 - (1 - d) ** 2); }, Y), oak);
  // cushions
  put(g, pad(0.625, 0.62, 0.15, 0.1), sage, { at: [0, 0.282, 0.045], rot: [-0.055, 0, 0] });
  const back = new THREE.Group(); back.position.set(0, 0.585, -0.262); back.rotation.x = PI / 2 - 0.275; g.add(back);
  put(back, warp(cushion(0.6, 0.17, 0.5, 0.4, 0.012, 10), (v) => { const d = Math.min(...[-0.13, 0.13].map((x) => Math.hypot(v.x - x, v.z + 0.03))); if (v.y > 0) v.y -= 0.028 * Math.exp(-((d / 0.06) ** 2)); }, 80), cream);
  for (const x of [-0.13, 0.13]) put(back, sph(0.014, 8, 5), sage, { at: [x, 0.06, -0.03], scale: [1, 0.6, 1], shadow: false });
  mergeStatic(g);
  return piece("loungeChair", g, { label: "陽台休閒椅", footprint: [0.8, 0.88], height: 0.83, anchors: [{ name: "seat", at: [0, 0.36, 0.04], facing: 0, pose: "sit", approach: [0, 0.84] }] });
}

/* ------------------------------------------------------------------ tea table ---- */
export function buildTeaTable(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), clay = mat("porcelain", "satin"), sage = mat("sage", "satin"), tea = mat("honey", "gloss");
  const R = 0.25, H = 0.42;
  put(g, lathe([[R - 0.034, H - 0.03], [R - 0.006, H - 0.03], [R, H - 0.022], [R, H - 0.008], [R - 0.008, H], [R - 0.034, H], [R - 0.034, H - 0.03]], 32), oak);
  for (let i = -3; i <= 3; i++) { const z = i * 0.0615, l = Math.sqrt((R - 0.03) ** 2 - (Math.abs(z) + 0.0) ** 2); put(g, beam([-l, H - 0.012, z], [l, H - 0.012, z], 0.054, 0.018, 0.006), oak); }
  put(g, beam([0, H - 0.032, -R + 0.03], [0, H - 0.032, R - 0.03], 0.04, 0.022, 0.006), oak);
  for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2; put(g, leg(H - 0.03, 0.017, 0.012, 0.05, 0, 8), oak, { at: [Math.sin(a) * 0.155, 0, Math.cos(a) * 0.155], rot: [0, a - PI / 2, 0] }); }
  for (const a of [PI / 4, -PI / 4]) { const c = Math.sin(a) * 0.18, s = Math.cos(a) * 0.18; put(g, cyl(0.008, 0.008, 0.36, 6), oak, { at: [0, 0.155, 0], rot: [PI / 2, 0, Math.atan2(-c, s)] }); }
  // tray with a pot and two cups
  const T = H + 0.001;
  put(g, lathe([[0, T], [0.148, T], [0.162, T + 0.018], [0.158, T + 0.021], [0.144, T + 0.008], [0, T + 0.008]], 30), sage);
  const y = T + 0.008, pot: P3 = [-0.052, y, -0.03];
  put(g, lathe([[0.03, 0], [0.036, 0.004], [0.057, 0.03], [0.06, 0.05], [0.05, 0.073], [0.032, 0.084], [0.03, 0.088], [0.016, 0.095], [0.007, 0.098], [0.011, 0.107], [0.006, 0.114], [0, 0.115]], 20), clay, { at: pot });
  put(g, sweep(ngon(7), [V(0.045, 0.028, 0), V(0.069, 0.038, 0), V(0.081, 0.06, 0), V(0.096, 0.078, 0)], (u) => lerp(0.017, 0.0085, Math.sqrt(u)), Z), clay, { at: pot, rot: [0, 0.35, 0] });
  put(g, sweep(ngon(6, 0.0055), Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * PI; return V(Math.cos(a) * 0.05, 0.068 + Math.sin(a) * 0.082, 0); })), oak, { at: pot, rot: [0, 0.35, 0] });
  for (const [x, z] of [[0.072, 0.052], [0.022, 0.095]] as P2[]) {
    put(g, lathe([[0.016, 0], [0.021, 0.003], [0.031, 0.026], [0.032, 0.042], [0.029, 0.042], [0.028, 0.034]], 14), clay, { at: [x, y, z] });
    put(g, new THREE.CircleGeometry(0.029, 14), tea, { at: [x, y + 0.034, z], rot: [-PI / 2, 0, 0], shadow: false });
  }
  mergeStatic(g);
  return piece("teaTable", g, { footprint: [0.5, 0.5], height: 0.57, anchors: [] });
}

/* ------------------------------------------------------------------ railing ---- */
export function buildRailing(width = 2.4): Piece {
  const g = new THREE.Group(), white = mat("porcelain", "satin"), oak = mat("oak", "satin");
  const H = 0.62, L = width / 2, posts = Math.max(1, Math.round(width / 1.2)), n = posts * 4, step = width / n;
  put(g, sweep(rprofile(0.074, 0.036, 0.0175, 4), [V(-L, H - 0.018, 0), V(L, H - 0.018, 0)], undefined, Y), oak);
  put(g, beam([-L, H - 0.045, 0], [L, H - 0.045, 0], 0.03, 0.018, 0.005), white);
  put(g, beam([-L, 0.075, 0], [L, 0.075, 0], 0.03, 0.022, 0.007), white);
  // hoops between the rails instead of plain bars
  const r = 0.0065, w = step * 0.27, ring = ngon(6, r), top = H - 0.075;
  for (let i = 0; i < n; i++) {
    const x = -L + (i + 0.5) * step, path = [V(x - w, 0.08, 0), V(x - w, top - w, 0)];
    for (let k = 1; k < 7; k++) { const a = PI - (k / 7) * PI; path.push(V(x + Math.cos(a) * w, top - w + Math.sin(a) * w, 0)); }
    path.push(V(x + w, top - w, 0), V(x + w, 0.08, 0));
    put(g, open(ring, path), white);
  }
  for (let i = 0; i < posts; i++) {
    const x = -L + ((i + 0.5) * width) / posts;
    put(g, sweep(rprofile(0.04, 0.04, 0.012, 1), [V(x, 0, 0), V(x, H - 0.03, 0)], undefined, Z), white);
    put(g, lathe([[0.046, 0], [0.046, 0.01], [0.03, 0.022]], 12), white, { at: [x, 0, 0] });
  }
  mergeStatic(g);
  return piece("railing", g, { footprint: [width, 0.08], height: H, anchors: [] });
}
/** Tube without end caps through a flat path (the ends sit inside a rail). */
function open(ring: P2[], path: THREE.Vector3[]) {
  const n = ring.length, m = path.length, s = sweep(ring, path, undefined, Z);
  s.setDrawRange(0, Infinity);
  const keep = (m - 1) * n * 6, g = new THREE.BufferGeometry();
  for (const k of ["position", "normal", "uv"] as const) { const a = s.attributes[k]!; g.setAttribute(k, new THREE.BufferAttribute((a.array as Float32Array).slice(0, keep * a.itemSize), a.itemSize)); }
  return g;
}

/* ------------------------------------------------------------------ plants ---- */
/** Rounded trough or pot from stacked rounded-rectangle rings: [inset, y] from the outside bottom over the rim to the inside. */
function tub(w: number, d: number, r: number, rings: P2[], curve = 3, crease = 50): THREE.BufferGeometry {
  const outline = (i: number) => { const p = rrect(w - 2 * i, d - 2 * i, Math.max(0.004, r - i)).getPoints(curve).filter((q, k, a) => k === 0 || q.distanceTo(a[k - 1]!) > 1e-6); if (p[0]!.distanceTo(p[p.length - 1]!) < 1e-6) p.pop(); return p; };
  const R = rings.map(([i, y]) => outline(i).map((q) => [q.x, y, -q.y] as P3)), n = R[0]!.length, pos: number[] = [], idx: number[] = [];
  R.forEach((c) => c.forEach((q) => pos.push(...q)));
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n), c = a + n, e = b + n; idx.push(a, b, c, b, e, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx);
  return smooth(g, crease);
}
/** Five round petals in one cupped shape, looking along +Y. */
function bloom(r: number, cup: number): THREE.BufferGeometry {
  const pos: number[] = [0, 0, 0], idx: number[] = [], n = 20;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, q = [0.46, 0.93, 1.04, 0.93][i % 4]!; pos.push(Math.sin(a) * r * q, cup * r * q * q, Math.cos(a) * r * q); }
  for (let i = 0; i < n; i++) idx.push(0, 1 + i, 1 + ((i + 1) % n));
  pos.push(0, -0.18 * r, 0); for (let i = 0; i < n; i += 2) idx.push(n + 1, 1 + ((i + 2) % n), 1 + i, 1 + i, 1 + ((i + 2) % n), 1 + i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx);
  return smooth(g, 60);
}
function flower(g: THREE.Object3D, petals: THREE.Material, heart: THREE.Material, at: THREE.Vector3, face: THREE.Vector3, r: number, spin: number) {
  const q = new THREE.Quaternion().setFromUnitVectors(Y, face.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(Y, spin)), m = new THREE.Matrix4().compose(at, q, V(1, 1, 1));
  put(g, bloom(r, 0.28).applyMatrix4(m), petals);
  put(g, new THREE.SphereGeometry(r * 0.27, 6, 3, 0, TAU, 0, PI / 2).scale(1, 0.8, 1).applyMatrix4(m), heart, { shadow: false });
}

export function buildPlanterBox(): Piece {
  const g = new THREE.Group(), pot = mat("porcelain", "matte"), oak = mat("oak", "satin"), leaf = mat("leaf"), dark = mat("leafDark"), pink = mat("rose"), butter = mat("butter");
  const W = 0.9, D = 0.27, B = 0.1, H = 0.35;
  put(g, tub(W, D, 0.055, [[0.05, B], [0.03, B], [0.018, B + 0.012], [0.004, H - 0.03], [0, H - 0.024], [0, H - 0.006], [0.006, H], [0.018, H], [0.026, H - 0.03]]), pot);
  for (const x of [-1, 1]) { // oak cradle
    for (const z of [-1, 1]) put(g, sweep(rprofile(0.026, 0.03, 0.009, 1), [V(x * 0.34, 0, z * 0.128), V(x * 0.34, 0.12, z * 0.112)], (u) => lerp(0.8, 1, u), X), oak);
    put(g, beam([x * 0.34, 0.086, -0.115], [x * 0.34, 0.086, 0.115], 0.026, 0.026, 0.008), oak);
  }
  const q = rng(11), base = H - 0.022;
  put(g, warp(new THREE.PlaneGeometry(W - 0.05, D - 0.05, 8, 2).rotateX(-PI / 2), (v) => { v.y = base + 0.012 + 0.02 * Math.sin(v.x * 9); }), dark, { shadow: false });
  // three bushes of rounded leaves
  const bush = (cx: number, n: number, h: number, spread: number, l: number, m: THREE.Material, wide: number) => {
    const heart = V(cx, base - 0.02, 0);
    for (let i = 0; i < n; i++) { // a dome of overlapping leaves, upright on top, lying over the edge outside
      const a = i * 2.39996, k = Math.sqrt((i + 0.6) / n), e = lerp(1.1, -0.18, k * k), s = Math.sin(a), c = Math.cos(a), dir = V(s * Math.cos(e), Math.sin(e), c * Math.cos(e));
      const at = V(cx + s * k * spread, base + 0.01 + h * Math.sqrt(1 - k * k * 0.92), c * k * 0.085);
      growLeaf(g, m, l * (0.85 + q() * 0.3), l * wide, 0.4, at, dir, heart, { soft: 0.55, roll: (q() - 0.5) * 0.5 });
    }
    return heart;
  };
  const h1 = bush(-0.28, 44, 0.12, 0.14, 0.088, leaf, 0.74), h2 = bush(0.03, 36, 0.13, 0.13, 0.115, dark, 0.44);
  bush(0.32, 34, 0.075, 0.1, 0.08, leaf, 0.7);
  // blossom heads left, daisies in the middle
  for (let i = 0; i < 8; i++) { const a = i * 2.4 + 0.4, k = Math.sqrt((i + 0.4) / 8), d = V(Math.sin(a) * k * 0.9, 0.9, Math.cos(a) * k * 0.9 + 0.25); flower(g, pink, butter, V(h1.x + Math.sin(a) * k * 0.13, base + 0.215 - 0.1 * k * k, Math.cos(a) * k * 0.1 + 0.01), d, 0.036, a); }
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + 1.2, k = Math.sqrt((i + 0.3) / 5), top = V(h2.x + Math.sin(a) * k * 0.13, base + 0.33 - 0.09 * k, Math.cos(a) * k * 0.09 + 0.01);
    put(g, sweep(ngon(3, 0.004), [V(h2.x + Math.sin(a) * k * 0.05, base + 0.08, Math.cos(a) * k * 0.03), top.clone().add(V(0, -0.004, 0))]), leaf, { shadow: false });
    flower(g, pot, butter, top, V(Math.sin(a) * k * 0.6, 1, Math.cos(a) * k * 0.5 + 0.5), 0.04, a);
  }
  // greens that trail over the front
  for (const [x, len, ph] of [[0.2, 0.17, 0], [0.31, 0.24, 1.4], [0.4, 0.14, 2.6], [-0.12, 0.12, 0.7]] as P3[]) {
    const path = Array.from({ length: 6 }, (_, i) => { const t = i / 5; return V(x + Math.sin(t * 4 + ph) * 0.018, H + 0.012 + 0.03 * Math.sin(Math.min(1, t * 2.2) * PI) - Math.max(0, t - 0.3) * len * 1.43, 0.075 + Math.min(1, t * 2.6) * 0.075 - t * 0.006); });
    put(g, sweep(ngon(3, 0.004), path), leaf, { shadow: false });
    for (let i = 1; i < 6; i++) for (const s of i === 5 ? [0] : [-1, 1]) growLeaf(g, leaf, 0.046, 0.038, 0.3, path[i]!, V(s * 0.9, -0.35, 0.55), V(x, path[i]!.y, 0), { soft: 0.5 });
  }
  mergeStatic(g);
  return piece("planterBox", g, { footprint: [0.94, 0.36], height: 0.66, anchors: [] });
}

export function buildPottedTree(): Piece {
  const g = new THREE.Group(), pot = mat("terracotta"), soil = mat("soil"), bark = mat("walnut"), leaf = mat("leaf"), dark = mat("leafDark"), lemon = mat("butter", "satin");
  put(g, lathe([[0.108, 0], [0.122, 0.01], [0.158, 0.21], [0.174, 0.215], [0.178, 0.226], [0.178, 0.26], [0.168, 0.27], [0.154, 0.268], [0.148, 0.24]], 22), pot);
  put(g, lathe([[0.152, 0.246], [0, 0.26]], 12), soil, { shadow: false });
  // gently bent trunk that forks into the crown
  put(g, sweep(ngon(7), [V(0, 0.24, 0), V(0.008, 0.33, 0.004), V(0.022, 0.46, 0), V(0.012, 0.6, -0.006), V(-0.004, 0.72, 0)], (u) => lerp(0.03, 0.019, Math.sqrt(u)), Z), bark);
  const lumps: [number, number, number, number][] = [[-0.16, 0.83, 0.05, 0.15], [0.17, 0.86, 0.04, 0.155], [0.0, 0.8, 0.15, 0.13], [0.02, 0.9, -0.14, 0.155], [-0.05, 1.04, 0.02, 0.165], [0.1, 1.06, 0.05, 0.12]];
  for (const [x, y, z] of lumps.slice(0, 5)) put(g, sweep(ngon(5), [V(0.0, 0.66, 0), V(x * 0.45, lerp(0.68, y, 0.45), z * 0.45), V(x * 0.9, y, z * 0.9)], (u) => lerp(0.014, 0.006, u)), bark);
  const q = rng(23), heart = V(0, 0.84, 0);
  lumps.forEach(([x, y, z, r], j) => {
    const c = V(x, y, z), n = Math.round(33 * (r / 0.15) ** 2);
    put(g, smooth(new THREE.IcosahedronGeometry(r * 0.74, 0).rotateY(j).scale(1, 0.85, 1), 180), dark, { at: [x, y, z] });
    for (let i = 0; i < n; i++) { // leaves lie over the lump like shingles, tips outwards and down
      const t = 1 - ((i + 0.5) / n) * 1.8, a = i * 2.39996 + j, s = Math.sqrt(Math.max(0, 1 - t * t)), out = V(Math.sin(a) * s, t * 0.88, Math.cos(a) * s);
      if (lumps.some(([X1, Y1, Z1, R1], o) => o !== j && c.clone().addScaledVector(out, r * 0.9).distanceTo(V(X1, Y1, Z1)) < R1 * 0.86)) continue; // hidden in a neighbour
      const side = V(Math.cos(a), 0, -Math.sin(a)), dir = out.clone().multiplyScalar(0.62).addScaledVector(side, (q() - 0.5) * 1.5).add(V(0, t > 0.5 ? 0.1 : -0.42, 0));
      growLeaf(g, i % 5 === 4 ? dark : leaf, 0.098 + q() * 0.026, 0.064, 0.45, c.clone().addScaledVector(out, r * 0.66), dir, c.clone().lerp(heart, 0.4), { soft: 0.66, roll: (q() - 0.5) * 0.4 });
    }
  });
  const fruit = new THREE.LatheGeometry(([[0, -0.045], [0.01, -0.037], [0.032, -0.014], [0.031, 0.014], [0.01, 0.034], [0, 0.036]] as P2[]).map(([a, b]) => new THREE.Vector2(a, b)), 7);
  for (const [x, y, z, r] of [[-0.2, 0.72, 0.15, 0.3], [0.08, 0.69, 0.25, -0.2], [0.28, 0.76, 0.13, 0.35], [-0.1, 0.93, 0.18, 0.15], [0.17, 0.99, 0.17, -0.3]] as [number, number, number, number][]) put(g, fruit, lemon, { at: [x, y, z], rot: [0.15, 0, r] });
  mergeStatic(g);
  return piece("pottedTree", g, { footprint: [0.36, 0.36], height: 1.25, anchors: [] });
}

/* ------------------------------------------------------------------ string lights ---- */
export function buildStringLights(width = 2.4): Piece {
  const g = new THREE.Group(), cord = mat("charcoal", "satin"), brass = mat("brass", "metal");
  const lamp = new THREE.MeshStandardMaterial({ color: C.glowWarm, emissive: C.glowWarm, emissiveIntensity: 0, roughness: 0.35 }); lamp.name = "stringLights|own";
  const sag = 0.1 * width, z0 = 0.03, n = Math.max(3, Math.round(width / 0.26)), y = (u: number) => -sag * (1 - (2 * u - 1) ** 2);
  const m = n * 2;
  put(g, sweep(ngon(4, 0.0045), Array.from({ length: m + 1 }, (_, i) => V((i / m) * width, y(i / m), z0)), undefined, Z), cord, { shadow: false });
  for (const x of [0, width]) { // hooks
    put(g, lathe([[0.02, 0], [0.02, 0.005], [0.008, 0.009], [0, 0.009]], 12).clone().rotateX(PI / 2), brass, { at: [x, 0.012, 0] });
    put(g, pipe([[x, 0.012, 0.004], [x, 0.012, z0 + 0.008], [x, -0.006, z0 + 0.008], [x, -0.006, z0 - 0.008]], 0.0035, 0.008, 5, 2), brass);
  }
  const bulb: [number, number][] = [[0, -0.1], [0.018, -0.093], [0.031, -0.07], [0.026, -0.047], [0.013, -0.028]], cap: [number, number][] = [[0.014, -0.034], [0.015, -0.012], [0.008, -0.004], [0, -0.002]];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, tilt = (0.5 - u) * 0.12;
    put(g, lathe(cap, 7), cord, { at: [u * width, y(u), z0], rot: [0, 0, tilt], shadow: false });
    put(g, lathe(bulb, 9), lamp, { at: [u * width, y(u), z0], rot: [0, 0, tilt], shadow: false });
  }
  mergeStatic(g);
  g.userData.lampMaterial = lamp;
  const off = new THREE.Color(C.cream), on = new THREE.Color(C.glowWarm);
  const p = piece("stringLights", g, { footprint: [0, 0], height: sag + 0.1, anchors: [], mount: "wall" }, (k, t) => {
    lamp.emissiveIntensity = k * (1.5 + Math.sin(t * 1.3) * 0.06); lamp.color.copy(off).lerp(on, clamp01(k));
  });
  p.userData.animate!(0, 0);
  return p;
}

/* ------------------------------------------------------------------ outdoor rug ---- */
export function buildOutdoorRug(): Piece {
  const g = new THREE.Group(), base = mat("linen", "fabric"), sage = mat("sage", "fabric"), clay = mat("terracotta", "fabric");
  const L = 1.8, W = 1.1, T = 0.012;
  put(g, tub(L, W, 0.03, [[0, 0.001], [0, T * 0.6], [0.006, T]], 2), base);
  put(g, new THREE.ShapeGeometry(rrect(L - 0.012, W - 0.012, 0.024), 2).rotateX(-PI / 2), base, { at: [0, T, 0] });
  const lay = (sh: THREE.Shape, m: THREE.Material, x: number, y = T + 0.0015, z = 0) => put(g, new THREE.ShapeGeometry(sh, 2).rotateX(-PI / 2), m, { at: [x, y, z], shadow: false });
  const gem = (w: number, h: number) => new THREE.Shape([[0, -h / 2], [w / 2, 0], [0, h / 2], [-w / 2, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  const D = W - 0.1;
  for (const s of [-1, 1]) { // woven bands across both ends
    lay(rrect(0.022, D, 0.002), clay, s * 0.8); lay(rrect(0.1, D, 0.002), sage, s * 0.715); lay(rrect(0.022, D, 0.002), clay, s * 0.63);
    for (let i = 0; i < 6; i++) lay(gem(0.05, 0.1), base, s * 0.715, T + 0.003, (i - 2.5) * (D / 6));
    for (let i = 0; i < 24; i++) { const z = (i - 11.5) * (W / 24.6); put(g, new THREE.CylinderGeometry(0.0022, 0.0055, 0.055, 4, 1, true).rotateZ(-s * PI / 2), base, { at: [s * (L / 2 + 0.024), 0.0055, z], rot: [0, Math.sin(i * 7.3) * 0.16, 0], shadow: false }); }
  }
  for (let i = -1; i <= 1; i++) { // three large diamonds in the middle
    const x = i * 0.39, a = i ? sage : clay, b = i ? clay : sage;
    lay(gem(0.36, 0.84), a, x); lay(gem(0.27, 0.63), base, x, T + 0.003); lay(gem(0.18, 0.42), b, x, T + 0.0045); lay(gem(0.075, 0.175), base, x, T + 0.006);
  }
  for (const i of [-1, 1]) for (const s of [-1, 1]) lay(gem(0.11, 0.26), sage, i * 0.195, T + 0.0015, s * 0.36);
  mergeStatic(g);
  return piece("outdoorRug", g, { footprint: [0, 0], height: T, anchors: [] });
}
