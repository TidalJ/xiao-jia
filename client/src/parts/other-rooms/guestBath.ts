/* 客廁 guest bathroom: toilet, vanity, round mirror, walk-in shower, roll holder, bath mat, towel rail.
   Wall pieces: back at z = 0, origin at their lower edge. See the comment over each build function. */
import * as THREE from "three";
import { cyl, lathe, mat, mergeStatic, piece, put, sph, torus, type Piece } from "../shared/kit";
import { clamp01, cloth, disc, leg, lerp, pipe, rprofile, rrect, slab, smooth, sweep, tube, warp, type P2, type P3, atRest } from "./soft";
import { dot, frameSlab, leafGeo, lid, loft, reeded, ring } from "./entrance";

const TAU = Math.PI * 2;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Repeatable "random" number 0..1. */
const rnd = (i: number) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const FLAT: P3 = [-Math.PI / 2, 0, 0];

/* Low-triangle versions of the soft shapes, for vanity and shower: same outside, nothing where no camera looks. Large bodies keep
   their undersides and backs, because those faces cast the shadow. */
/** Copy without zero-size triangles and without those that keep(normal, index) turns down. Shading stays as it was. */
function trim(src: THREE.BufferGeometry, keep: (n: THREE.Vector3, tri: number) => boolean = () => true): THREE.BufferGeometry {
  const s = src.index ? src.toNonIndexed() : src, P = s.attributes.position!, at: number[] = [], p = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)] as const, n = V(0, 0, 0);
  for (let i = 0; i < P.count; i += 3) {
    p.forEach((v, k) => v.fromBufferAttribute(P, i + k)); n.copy(p[1]).sub(p[0]).cross(p[2].clone().sub(p[0]));
    if (n.length() > 1e-9 && keep(n.normalize(), i / 3)) at.push(i, i + 1, i + 2);
  }
  const g = new THREE.BufferGeometry();
  for (const [k, w] of [["position", 3], ["normal", 3], ["uv", 2]] as const) { const a = s.attributes[k]!; g.setAttribute(k, new THREE.Float32BufferAttribute(at.flatMap((i) => (w === 3 ? [a.getX(i), a.getY(i), a.getZ(i)] : [a.getX(i), a.getY(i)])), w)); }
  return g;
}
/** pipe() or sweep() without its two end caps, shaded round even with 6 sides. */
const hollow = (g: THREE.BufferGeometry, radial: number) => { const m = g.attributes.position!.count / 3 - 2 * radial; return smooth(trim(g, (_n, i) => i < m), 75); };
/** Round shape from [radius, y] rings, bottom to top. */
const turned = (pts: P2[], seg: number, cap: [boolean, boolean] = [false, true], deg = 60) => loft(pts.map(([r, y]) => Array.from({ length: seg }, (_, i) => [Math.sin((i / seg) * TAU) * r, y, Math.cos((i / seg) * TAU) * r] as P3)), cap, deg);
/** Lying board with rounded corners (k steps each) from [inset, y] rings, bottom to top, closed below and, if `top`, above; `hole` cuts through both. */
function board(w: number, d: number, r: number, rows: P2[], k: number, top = true, hole: P2[] = []): THREE.BufferGeometry {
  const rings = rows.map(([i, y]) => rprofile(w - 2 * i, d - 2 * i, Math.max(0.001, r - i), k).map(([x, z]) => [x, y, z] as P3)), pos = Array.from(loft(rings, [false, false]).attributes.position!.array);
  for (const up of top ? [true, false] : [false]) {
    const ring = rings[up ? rings.length - 1 : 0]!, y = ring[0]![1], cut = hole.map(([x, z]) => new THREE.Vector2(x, z)), edge = ring.map(([x, , z]) => new THREE.Vector2(x, z)), all = [...edge, ...cut];
    for (const t of THREE.ShapeUtils.triangulateShape(edge, cut.length ? [cut] : [])) {
      const [p, q, v] = t.map((i) => all[i]!) as [THREE.Vector2, THREE.Vector2, THREE.Vector2], faceUp = (q.y - p.y) * (v.x - p.x) > (q.x - p.x) * (v.y - p.y);
      for (const c of faceUp === up ? [p, q, v] : [p, v, q]) pos.push(c.x, y, c.y);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  return smooth(g, 32);
}
/** Upper edge at height y, rounded by b in two steps, as [inset, y]. */
const soft2 = (b: number, y: number): P2[] => [[0, y - b], [0.293 * b, y - 0.293 * b], [b, y]];

/* ------------------------------------------------------------------ toilet */
/** 馬桶沖水. Seat 0.38 high. Children: "mv-lid" (hinge at the back of the seat), "mv-swirl" (turning foam in the bowl).
    animate(k, t): the lid lifts with k, the water swirls while k > 0.02.
    userData.parts = { lid(k): lid alone, 0 shut..1 open; flush(k, t): swirl alone }. Open the lid before someone sits. */
export function buildToilet(): Piece {
  const g = new THREE.Group(), por = mat("porcelain", "gloss"), steel = mat("steel", "metal"), water = mat("water", "gloss"), pale = mat("cream", "satin");
  const N = 30, R = (y: number, w: number, zf: number, zb: number, zc: number, eb = 2.2, ef = 2) => ring(y, w, zf, zb, zc, N, ef, eb);
  // one skin: skirt from the foot up to the rim, over it and down into the bowl
  put(g, loft([
    R(0, 0.112, 0.165, -0.3, -0.04, 5), R(0.012, 0.12, 0.175, -0.305, -0.04, 5), R(0.09, 0.115, 0.168, -0.31, -0.03, 5), R(0.17, 0.122, 0.19, -0.318, 0.0, 5),
    R(0.24, 0.145, 0.243, -0.325, 0.04, 5), R(0.3, 0.17, 0.294, -0.33, 0.07, 5), R(0.335, 0.182, 0.316, -0.33, 0.08, 5), R(0.351, 0.183, 0.319, -0.33, 0.08, 5), R(0.36, 0.176, 0.311, -0.326, 0.08, 5),
    R(0.36, 0.136, 0.262, -0.083, 0.08), R(0.35, 0.128, 0.252, -0.075, 0.08), R(0.29, 0.119, 0.232, -0.058, 0.08), R(0.23, 0.095, 0.188, -0.025, 0.08), R(0.19, 0.066, 0.15, 0.012, 0.08), R(0.17, 0.03, 0.11, 0.05, 0.08),
  ], [false, true], 44), por);
  put(g, lid(R(0.232, 0.0955, 0.189, -0.026, 0.08)), water, { shadow: false });
  // seat ring
  const egg = (w: number, zf: number, zb: number, n = 36) => ring(0, w, zf, zb, 0.08, n, 2, 2.5).map(([x, , z]) => new THREE.Vector2(x, -z));
  const seat = new THREE.Shape(egg(0.184, 0.322, -0.128)); seat.holes.push(new THREE.Path(egg(0.118, 0.245, -0.066, 28)));
  put(g, slab(seat, 0.018, 0.007, 1, 1), pale, { at: [0, 0.371, 0], rot: FLAT });
  // tank with an overhanging lid and a two-part button
  const box = (y: number, w: number, d: number, r = 0.045) => rprofile(w, d, r, 4).map(([x, z]) => [x, y, -0.33 + 0.083 + z] as P3);
  put(g, loft([box(0.35, 0.33, 0.138), box(0.375, 0.352, 0.15), box(0.52, 0.37, 0.156), box(0.678, 0.38, 0.158)], [false, true], 50), por);
  put(g, loft([box(0.682, 0.378, 0.156), box(0.686, 0.394, 0.166, 0.05), box(0.704, 0.394, 0.166, 0.05), box(0.713, 0.386, 0.158, 0.047), box(0.718, 0.36, 0.132, 0.04)], [true, true], 50), por);
  put(g, dot(0.031, 0.008, 0.003, 22), steel, { at: [0, 0.717, -0.247] });
  put(g, dot(0.0135, 0.004, 0.0015, 14), steel, { at: [0.0095, 0.7248, -0.247] });
  // lid: a shallow shell that follows the seat
  const cover = new THREE.Group(), hy = 0.386, hz = -0.116; cover.name = "mv-lid"; cover.position.set(0, hy, hz); g.add(cover);
  const C = (y: number, k: number): P3[] => ring(y, 0.186 * k, 0.08 + 0.246 * k, 0.08 - 0.212 * k, 0.08, 32, 2, 2.5).map(([x, yy, z]) => [x, yy, z - hz]);
  put(cover, loft([C(0, 0.985), C(0.004, 1), C(0.012, 1), C(0.019, 0.965), C(0.0235, 0.85), C(0.027, 0.5)], [true, true], 40), pale);
  mergeStatic(cover);
  for (const s of [-1, 1]) put(g, disc(0.011, 0.045, 0.004, 10, 0.011, 1), steel, { at: [s * 0.075, hy - 0.002, hz - 0.006], rot: [0, 0, Math.PI / 2] });
  // foam: three curling ribbons
  const swirl = new THREE.Group(); swirl.name = "mv-swirl"; swirl.position.set(0, 0.237, 0.08); g.add(swirl);
  put(swirl, ribbons(3, 0.088, 3.6, 0.017, 12), por, { shadow: false });
  mergeStatic(g);
  const parts = {
    lid: (k: number) => { cover.rotation.x = -k * 1.67; },
    flush: (k: number, t: number) => { swirl.visible = k > 0.02; swirl.rotation.y = t * 5.5; const s = 0.6 + 0.4 * clamp01(k * 1.5) + 0.05 * Math.sin(t * 7); swirl.scale.set(s, 1, s); },
  };
  const p = piece("toilet", g, {
    label: "馬桶沖水", footprint: [0.42, 0.66], height: 0.73,
    anchors: [
      { name: "sit", at: [0, 0.38, 0.06], facing: 0, pose: "sit", approach: [0, 0.72] },
      { name: "flush", at: [0, 0, 0.64], facing: Math.PI, pose: "stand", approach: [0, 0.72] },
    ],
  }, (k, t) => { parts.lid(clamp01(k * 1.15)); parts.flush(k, t); });
  p.userData.parts = parts; parts.flush(0, 0);
  return p;
}
/** Flat spiral arms around the origin, thin at both ends, facing up. */
function ribbons(arms: number, r: number, turn: number, w: number, n: number): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let a = 0; a < arms; a++) {
    const row = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, an = (a / arms) * TAU + u * turn, m = r * (0.12 + 0.88 * u), h = (w / 2) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.8); return [-1, 1].map((s) => [Math.sin(an) * (m + s * h), 0, Math.cos(an) * (m + s * h)] as P3); });
    for (let i = 0; i < n; i++) { const [p, q] = row[i]!, [c, d] = row[i + 1]!; pos.push(...p!, ...q!, ...c!, ...q!, ...d!, ...c!); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  return g;
}

/* ------------------------------------------------------------------ vanity */
/** Vanity with a basin (no label today). Counter 0.74. "mv-stream": water from the tap, k = how far it is turned on. */
export function buildGuestVanity(): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), por = mat("porcelain", "gloss"), brass = mat("brass", "metal"), sage = mat("sage", "fabric"), linen = mat("linen", "fabric"), leaf = mat("leaf", "matte");
  const top = 0.74, bw = 0.84, bd = 0.42, by = 0.43, bh = 0.28;
  // legs, open shelf, drawer body
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, trim(leg(by + 0.01, 0.024, 0.015, sx * 0.012, sz * 0.008), (n) => Math.abs(n.y) < 0.95), wood, { at: [sx * (bw / 2 - 0.045), 0, sz * (bd / 2 - 0.045)] });
  put(g, board(bw - 0.03, bd - 0.04, 0.05, [[0.008, 0.144], [0, 0.152], [0, 0.158], [0.008, 0.166]], 3), wood);
  put(g, board(bw, bd, 0.035, [[0.007, by], [0, by + 0.007], [0, top - 0.03]], 4, false), wood); // open at the top, under the counter: the bowl hangs in it
  put(g, trim(frameSlab(bw - 0.07, bh - 0.07, 0.02, 0.02, 0.014, 0.004, 1), (n) => n.z > -0.3), wood, { at: [0, by + bh / 2, bd / 2 + 0.003] });
  put(g, trim(reeded(bw - 0.11, bh - 0.11, 20, 0.012, 0.002, 3), (n) => n.z > 0.1), wood, { at: [0, by + bh / 2, bd / 2 - 0.0015] }); // ends tucked in behind the frame
  put(g, hollow(pipe([[-0.075, by + bh / 2, bd / 2], [-0.075, by + bh / 2, bd / 2 + 0.034], [0.075, by + bh / 2, bd / 2 + 0.034], [0.075, by + bh / 2, bd / 2]], 0.0075, 0.02, 7, 3), 7), brass);
  // counter: top and underside have a cut-out hidden by the bowl's rim (a closed underside would throw its shadow into the bowl)
  const bz = 0.035, rx = 0.205, rz = 0.15, cut = Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TAU) * rx, bz + Math.sin((i / 12) * TAU) * rz] as P2);
  put(g, board(0.95, 0.5, 0.075, [...soft2(0.011, 0).reverse().map(([i, y]) => [i, top - 0.036 - y] as P2), ...soft2(0.011, top)], 6, true, cut), por);
  put(g, trim(warp(lathe([[1.025, -0.006], [1.075, 0.036], [1.075, 0.045], [1.05, 0.053], [1.01, 0.051], [0.975, 0.036], [0.93, 0.002], [0.8, -0.045], [0.52, -0.076], [0, -0.084]], 28), (v) => { v.x *= rx; v.z *= rz; })), por, { at: [0, top, bz] });
  put(g, turned([[0.021, 0], [0.0195, 0.004]], 12), brass, { at: [0, top - 0.084, bz] });
  // tap: swan neck and one lever
  const tz = -0.182, sx = 0;
  put(g, dot(0.026, 0.014, 0.005, 14, 0.024), brass, { at: [sx, top, tz] });
  put(g, turned([[0.0175, 0.01], [0.0155, 0.0825]], 12), brass, { at: [sx, top, tz] });
  const neck = [V(sx, top + 0.07, tz)];
  for (let i = 0; i <= 11; i++) { const a = Math.PI - (i / 11) * Math.PI * 1.02; neck.push(V(sx, top + 0.185 + Math.sin(a) * 0.088, tz + 0.088 + Math.cos(a) * 0.088)); }
  neck.push(V(sx, top + 0.158, tz + 0.178));
  put(g, hollow(sweep(circle(0.0115, 8), neck), 8), brass);
  put(g, cyl(0.0135, 0.0135, 0.018, 12), brass, { at: [sx, top + 0.157, tz + 0.178] });
  put(g, dot(0.0085, 0.036, 0.003, 9), brass, { at: [sx + 0.012, top + 0.052, tz], rot: [0, 0, -Math.PI / 2] });
  put(g, trim(pipe([[sx + 0.044, top + 0.048, tz], [sx + 0.05, top + 0.075, tz + 0.004], [sx + 0.066, top + 0.112, tz + 0.012]], 0.0062, 0.02, 7, 2), (n) => n.y > -0.95), brass);
  // water
  const stream = new THREE.Group(), sTop = top + 0.15, sBot = top - 0.079; stream.name = "mv-stream"; stream.position.set(sx, sTop, tz + 0.178); g.add(stream);
  const fall = put(stream, lathe([[0.0065, -(sTop - sBot)], [0.0058, -0.12], [0.0078, 0]], 8), mat("water", "gloss"), { shadow: false });
  const rip = put(stream, new THREE.RingGeometry(0.62, 1, 18), mat("water", "gloss"), { rot: FLAT, at: [0, -(sTop - sBot) + 0.006, 0], shadow: false });
  // soap bottle, plant, rolled towels, hand towel on its ring
  put(g, trim(lathe([[0.027, 0], [0.03, 0.006], [0.03, 0.075], [0.024, 0.09], [0.011, 0.097], [0.011, 0.104], [0, 0.104]], 12)), sage, { at: [0.315, top, -0.12] });
  put(g, trim(pipe([[0.315, top + 0.1, -0.12], [0.315, top + 0.136, -0.12], [0.3, top + 0.13, -0.08]], 0.005, 0.012, 6, 2)), brass);
  g.add(plant(leaf, linen, [-0.345, top, -0.115]));
  for (const [x, y, z] of [[-0.24, 0.166 + 0.062, 0.0], [-0.112, 0.166 + 0.062, 0.0], [-0.176, 0.166 + 0.17, 0.0]] as const) {
    put(g, trim(disc(0.062, 0.29, 0.02, 14, 0.062, 1)), y > 0.3 ? sage : linen, { at: [x, y, z], rot: [Math.PI / 2, 0, 0] });
    put(g, spiral(0.047, 0.0045), y > 0.3 ? linen : sage, { at: [x, y, z + 0.1465], shadow: false });
  }
  put(g, trim(lathe([[0.074, 0], [0.084, 0.01], [0.1, 0.128], [0.092, 0.128], [0.086, 0.1], [0, 0.09]], 18)), sage, { at: [0.22, 0.166, 0.0], scale: [1.25, 1, 1] });
  put(g, dot(0.026, 0.012, 0.004, 12), brass, { at: [bw / 2 - 0.002, 0.655, 0.02], rot: [0, 0, -Math.PI / 2] });
  put(g, torus(0.055, 0.0055, 4, 20), brass, { at: [bw / 2 + 0.026, 0.602, 0.02], rot: [0, Math.PI / 2, 0] });
  put(g, hang(0.15, 0.24, 0.19, 0.0085, 0.0035, 3, 6, [-0.025, 0.018]), sage, { at: [bw / 2 + 0.026, 0.552, 0.02], rot: [0, Math.PI / 2, 0] });
  mergeStatic(g);
  return atRest(piece("guestVanity", g, {
    footprint: [0.95, 0.5], height: 0.99,
    anchors: [{ name: "use", at: [0, 0, 0.53], facing: Math.PI, pose: "stand", approach: [0, 0.6] }],
  }, (k, t) => {
    stream.visible = k > 0.02; const w = clamp01(k) * (1 + 0.07 * Math.sin(t * 23)); fall.scale.set(w, 1, w);
    const u = (t * 1.6) % 1, r = lerp(0.012, 0.055, u) * clamp01(k); rip.scale.set(r, r * 0.8, 1);
  }));
}
/** Points of a circle for sweep(). */
const circle = (r: number, n: number): P2[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r]);
const rrectRing = (w: number, h: number, r: number, k: number) => rprofile(w, h, r, k).map(([x, y]) => new THREE.Vector2(x, y));
/** Rolled-towel end: a thin raised spiral in the XY plane, facing +Z (its flat back lies on the towel and is left out). */
const spiral = (r: number, w: number) => trim(tube(Array.from({ length: 17 }, (_, i) => { const u = i / 16, a = u * TAU * 2.1; return [Math.cos(a) * lerp(0.006, r, u), Math.sin(a) * lerp(0.006, r, u), 0] as P3; }), w, { seg: 22, radial: 3 }), (n) => n.z > 0);
/** Small round-leaved plant in a pot. */
function plant(leaf: THREE.Material, pot: THREE.Material, p: P3): THREE.Group {
  const g = new THREE.Group(); g.position.set(...p);
  put(g, trim(lathe([[0.037, 0], [0.042, 0.006], [0.054, 0.074], [0.047, 0.074], [0.044, 0.06], [0, 0.058]], 14)), pot);
  put(g, turned([[0.02, 0], [0.018, 0.006], [0.009, 0.01]], 8), leaf, { at: [0, 0.062, 0] });
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, up = lerp(1.35, 0.35, i / 11), l = lerp(0.07, 0.115, rnd(i)), h = put(g, trim(leafGeo(l, l * 0.52, 0.16, 0.55)), leaf, { at: [Math.sin(a) * 0.012, 0.06, Math.cos(a) * 0.012] });
    h.quaternion.setFromUnitVectors(V(0, 0, 1), V(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)));
    const e = new THREE.Euler(-up, a, 0, "YXZ"); h.quaternion.setFromEuler(e);
  }
  return g;
}
/** Towel hanging over a bar along X (bar centre = origin, radius r): `front` long at +Z, `back` long at -Z. */
function drape(w: number, front: number, back: number, r = 0.012, wave = 0.006, waves = 3, nx = 10, nz = 14): THREE.BufferGeometry {
  const R = r + 0.004, half = (Math.PI * R) / 2, len = front + back;
  return cloth(w, len, (x, z) => {
    const s = z + (back - front) / 2, d = Math.abs(s) - half, sg = Math.sign(s) || 1; // s = 0 on top of the bar
    if (d < 0) { const a = s / R; return [x, Math.cos(a) * R, Math.sin(a) * R]; }
    const f = clamp01(d / 0.12), wv = Math.sin((x / w) * TAU * waves * 0.5 + (sg > 0 ? 0.7 : 2.2)) * wave * f;
    return [x * (1 - 0.05 * Math.sin(Math.min(1, d / len) * Math.PI)), -d, sg * (R + 0.004 * f) + wv];
  }, nx, nz, 0.009);
}

/** drape() with rows only where the cloth bends. fold = where the flat top begins and ends, measured along the cloth from its middle. */
function hang(w: number, front: number, back: number, r: number, wave: number, waves: number, nx: number, fold: P2): THREE.BufferGeometry {
  const R = r + 0.004, half = (Math.PI * R) / 2, len = front + back, rows = [-front, -half - 0.12, fold[0], fold[1], half + 0.12, back], nz = rows.length - 1;
  return cloth(w, len, (x, z) => {
    const s = rows[Math.round((z / len + 0.5) * nz)]!, d = Math.abs(s) - half, sg = Math.sign(s) || 1;
    if (d < 0) { const a = s / R; return [x, Math.cos(a) * R, Math.sin(a) * R]; }
    const f = clamp01(d / 0.12), wv = Math.sin((x / w) * TAU * waves * 0.5 + (sg > 0 ? 0.7 : 2.2)) * wave * f;
    return [x * (1 - 0.05 * Math.sin(Math.min(1, d / len) * Math.PI)), -d, sg * (R + 0.004 * f) + wv];
  }, nx, nz, 0.009);
}

/* ------------------------------------------------------------------ mirror */
/** Round wall mirror, 0.64 across, with a soft light behind its rim. Origin at the lowest point (hang at about y = 0.98).
    "mv-mirror" is the bare glass (circle, radius 0.3, facing +Z at z = 0.036) with its own material, ready for a reflector.
    "mv-glint": two pale streaks over the glass; hide them when a reflector is used.
    animate(k): light, 0 dim .. 1 bright. */
export function buildRoundMirror(): Piece {
  const g = new THREE.Group(), brass = mat("brass", "metal"), R = 0.31, y = R + 0.012;
  const glow = mat("glowWarm", "glow").clone(); glow.name = "mirror-light";
  const halo = put(g, lathe([[R - 0.05, 0.004], [R + 0.004, 0.004], [R + 0.011, 0.009], [R + 0.004, 0.015], [R - 0.05, 0.015]], 44), glow, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], shadow: false }); halo.name = "mv-light";
  put(g, cyl(0.2, 0.2, 0.02, 24), brass, { at: [0, y, 0.01], rot: [Math.PI / 2, 0, 0] });
  put(g, lathe([[0, 0], [R - 0.008, 0], [R, 0.004], [R, 0.02], [R - 0.004, 0.024], [R - 0.009, 0.024], [R - 0.012, 0.018]], 44), brass, { at: [0, y, 0.016], rot: [Math.PI / 2, 0, 0] });
  const m = mat("glass", "satin").clone(); m.name = "mirror-glass"; m.roughness = 0.08; m.metalness = 0.3;
  put(g, new THREE.CircleGeometry(R - 0.01, 44), m, { at: [0, y, 0.036], name: "mv-mirror", shadow: false });
  const gl = new THREE.Group(); gl.name = "mv-glint"; gl.position.set(0, y, 0.0375); gl.rotation.z = -0.62; g.add(gl);
  for (const [x, w] of [[-0.07, 0.05], [-0.02, 0.016]] as const) { const h = 2 * Math.sqrt((R - 0.03) ** 2 - (Math.abs(x) + w / 2) ** 2); put(gl, new THREE.PlaneGeometry(w, h), mat("porcelain", "glass"), { at: [x, 0, 0], shadow: false }); }
  mergeStatic(gl); mergeStatic(g);
  const p = piece("roundMirror", g, { footprint: [0, 0], height: 0.65, mount: "wall", anchors: [] }, (k) => { glow.emissiveIntensity = 0.45 + 0.9 * k; });
  p.userData.animate!(0, 0);
  return p;
}

/* ------------------------------------------------------------------ shower */
/** 淋浴. Tiled back panel at -Z (goes against the wall), glass on the left (-X) and the left half of the front.
    Way in: the right half of the front. The right side (+X) is open: put it against a wall or leave it free.
    flip = true mirrors everything left to right. "mv-water" is drawn only while k > 0.02. */
export function buildShowerCabin(flip = false): Piece {
  const g = new THREE.Group(), por = mat("porcelain", "gloss"), tile = mat("sage", "gloss"), brass = mat("brass", "metal"), glass = mat("glass", "glass"), linen = mat("linen", "fabric"), blush = mat("blush", "satin");
  const W = 1.2, D = 1.1, H = 1.75, lip = 0.055, fy = 0.034, zp = -0.47; // zp = front of the tiled panel
  // tray
  put(g, new THREE.PlaneGeometry(W - 0.06, D - 0.06), por, { at: [0, fy, 0], rot: FLAT });
  const rim = (i: number, y: number) => rprofile(W - 2 * i, D - 2 * i, Math.max(0.001, 0.035 - i), 3).map(([x, z]) => [x, y, z] as P3), up = soft2(0.011, lip);
  put(g, loft([rim(0.011, 0), rim(0, 0.011), ...up.map(([i, y]) => rim(i, y)), ...up.map(([i, y]) => rim(0.034 - i, y)).reverse(), rim(0.034, fy - 0.002)], [false, false], 32), por);
  put(g, turned([[0.055, 0], [0.0535, 0.005]], 22), brass, { at: [0.3, fy, 0.1] });
  for (const r of [0.018, 0.034]) put(g, new THREE.RingGeometry(r - 0.0025, r + 0.0025, 18), por, { at: [0.3, fy + 0.0056, 0.1], rot: FLAT, shadow: false });
  // back panel with a niche; tiles stand 4 mm proud and lean a hair, so each one catches the light differently
  const cols = 10, rows = 6, tw = (W - 0.05) / cols, y0 = lip + 0.005, thh = (H - y0 - 0.03) / rows, nx0 = 1, nw = 3, ny = 3;
  const n0 = -W / 2 + 0.025 + nx0 * tw, nicheW = nw * tw, nicheY = y0 + ny * thh, back = zp - 0.076;
  // panel: outer edge, plain back, niche walls, and a front with the niche cut out
  const outer = (i: number) => { const c = rprofile(W - 2 * i, H - 2 * i, 0.035 - i, 4), x = W / 2 - i, y = i ? H - i : H; return [...c.slice(0, 10).map(([a, b]) => new THREE.Vector2(a, b + H / 2)), new THREE.Vector2(-x, H - y), new THREE.Vector2(x, H - y)]; };
  const inner = (i: number) => rrectRing(nicheW - 0.014 + 2 * i, thh - 0.014 + 2 * i, 0.012 + i, 2).map((v) => new THREE.Vector2(v.x + n0 + nicheW / 2, v.y + nicheY + thh / 2));
  const at = (l: THREE.Vector2[], z: number) => l.map((v) => [v.x, v.y, z] as P3);
  put(g, loft([at(outer(0), back), at(outer(0), zp - 0.007), at(outer(0.007), zp)], [true, false], 32), por);
  put(g, turnIn(loft([at(inner(0), zp - 0.068), at(inner(0), zp - 0.007), at(inner(0.007), zp)], [false, false], 32)), por);
  const face = new THREE.Shape(outer(0.007)); face.holes.push(new THREE.Path(inner(0.007).reverse()));
  put(g, new THREE.ShapeGeometry(face, 1), por, { at: [0, 0, zp] });
  put(g, new THREE.PlaneGeometry(nicheW, thh), tile, { at: [n0 + nicheW / 2, nicheY + thh / 2, zp - 0.066] });
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if (j === ny && i >= nx0 && i < nx0 + nw) continue;
    put(g, tileGeo(tw - 0.007, thh - 0.007, 0.007, (rnd(i * 13 + j) - 0.5) * 0.045, (rnd(i * 7 + j * 31) - 0.5) * 0.07), tile, { at: [-W / 2 + 0.025 + (i + 0.5) * tw, y0 + (j + 0.5) * thh, zp - 0.001], shadow: false });
  }
  // bottles in the niche
  const by = nicheY + 0.007, bz = zp - 0.032, bottle = (x: number, r: number, h: number, m: THREE.Material, cap: THREE.Material) => {
    put(g, lathe([[r * 0.93, 0], [r, 0.005], [r, h * 0.78], [r * 0.8, h * 0.88], [r * 0.38, h * 0.93]], 12), m, { at: [x, by, bz] });
    put(g, dot(r * 0.45, h * 0.16, 0.003, 8), cap, { at: [x, by + h * 0.9, bz] });
  };
  bottle(n0 + 0.075, 0.027, 0.165, blush, brass); bottle(n0 + 0.145, 0.025, 0.125, linen, brass); bottle(n0 + 0.275, 0.026, 0.145, linen, blush);
  // column: mixer, riser, rain head, hand shower on a holder
  const cz = zp + 0.052, my = 0.86, hx = 0;
  put(g, turned([[0.013, -0.135], [0.021, -0.127], [0.021, 0.127], [0.013, 0.135]], 14, [false, false], 50), brass, { at: [hx, my, cz], rot: [0, 0, Math.PI / 2] });
  for (const s of [-1, 1]) {
    put(g, dot(0.027, 0.044, 0.006, 14, 0.024), brass, { at: [hx + s * 0.136, my, cz], rot: [0, 0, -s * Math.PI / 2] });
    put(g, turned([[0.024, 0], [0.018, 0.02]], 12), brass, { at: [hx + s * 0.075, my, zp + 0.002], rot: [Math.PI / 2, 0, 0] });
    put(g, cyl(0.01, 0.01, 0.05, 6, true), brass, { at: [hx + s * 0.075, my, zp + 0.026], rot: [Math.PI / 2, 0, 0] });
  }
  put(g, hollow(pipe([[hx, my, cz], [hx, 1.665, cz], [hx, 1.665, 0.02], [hx, 1.6, 0.02]], 0.0105, 0.07, 8, 5), 8), brass);
  put(g, cyl(0.007, 0.007, 0.06, 6, true), brass, { at: [hx, 1.5, zp + 0.025], rot: [Math.PI / 2, 0, 0] });
  put(g, turned([[0.016, 0], [0.013, 0.01]], 10), brass, { at: [hx, 1.5, zp + 0.002], rot: [Math.PI / 2, 0, 0] });
  put(g, trim(lathe([[0, -0.012], [0.128, -0.012], [0.135, -0.007], [0.133, 0], [0.04, 0.012], [0.02, 0.03], [0, 0.03]], 28)), brass, { at: [hx, 1.588, 0.02] });
  const hs = new THREE.Group(); hs.position.set(hx + 0.06, 1.2, cz + 0.016); hs.rotation.set(0.38, 0.35, 0); g.add(hs);
  put(hs, turned([[0.0085, -0.1], [0.0125, 0.055]], 8, [true, false]), brass);
  put(hs, trim(disc(0.043, 0.022, 0.007, 16, 0.034, 1)), brass, { at: [0, 0.078, 0.014], rot: [-Math.PI / 2 - 0.25 + Math.PI, 0, 0] });
  put(hs, turned([[0.034, -0.002], [0.0328, 0.002]], 16), por, { at: [0, 0.075, 0.026], rot: [Math.PI / 2 - 0.25, 0, 0], shadow: false });
  put(g, trim(disc(0.013, 0.075, 0.004, 8, 0.013, 1)), brass, { at: [hx + 0.03, 1.19, cz + 0.004], rot: [0, 0.15, Math.PI / 2] });
  put(g, tube([[hx + 0.1, my - 0.015, cz], [hx + 0.105, 0.72, cz + 0.004], [hx + 0.16, 0.56, cz + 0.02], [hx + 0.235, 0.62, cz + 0.03], [hx + 0.2, 0.86, cz + 0.02], [hx + 0.1, 1.02, cz - 0.004], [hx + 0.056, 1.1, cz - 0.022]], 0.0065, { seg: 24, radial: 4 }), brass);
  // glass: two panes inside one bent brass line
  const gx = -W / 2 + 0.018, gz = D / 2 - 0.018, gt = 1.62, bend = 0.09, zBack = zp + 0.004, xEnd = 0.02;
  // a pane is its two faces: the rims sit inside the brass
  const pane = (w: number, h: number) => { const c = new THREE.Shape(); c.moveTo(-w / 2, -h / 2); c.lineTo(w / 2, -h / 2); c.lineTo(w / 2, h / 2 - bend); c.absarc(w / 2 - bend, h / 2 - bend, bend, 0, Math.PI / 2, false); c.lineTo(-w / 2, h / 2); return new THREE.ShapeGeometry(c, 4); };
  for (const s of [-1, 1]) {
    put(g, s > 0 ? pane(gz - zBack, gt - lip) : turnIn(pane(gz - zBack, gt - lip)), glass, { at: [gx + s * 0.005, (gt + lip) / 2, (gz + zBack) / 2], rot: [0, Math.PI / 2, 0], shadow: false });
    put(g, s > 0 ? pane(xEnd - gx, gt - lip) : turnIn(pane(xEnd - gx, gt - lip)), glass, { at: [(xEnd + gx) / 2, (gt + lip) / 2, gz + s * 0.005], shadow: false });
  }
  // slanted glints, the drawn sign for glass
  const glint = (w: number, h: number, lean: number) => new THREE.Shape([new THREE.Vector2(-w / 2 - lean, -h / 2), new THREE.Vector2(w / 2 - lean, -h / 2), new THREE.Vector2(w / 2 + lean, h / 2), new THREE.Vector2(-w / 2 + lean, h / 2)]);
  for (const [dx, w] of [[-0.05, 0.07], [0.045, 0.022]] as const) {
    put(g, new THREE.ShapeGeometry(glint(w, 0.5, 0.12)), glass, { at: [(xEnd + gx) / 2 + dx, 1.12, gz + 0.0065], shadow: false });
    put(g, new THREE.ShapeGeometry(glint(w * 1.2, 0.6, 0.14)), glass, { at: [gx + 0.0065, 1.0, 0.16 - dx * 1.2], rot: [0, Math.PI / 2, 0], shadow: false });
  }
  for (const l of [[[gx, lip, zBack], [gx, gt, zBack], [gx, gt, gz]], [[gx, gt, gz], [xEnd, gt, gz], [xEnd, lip, gz]]] as P3[][]) put(g, hollow(pipe(l, 0.0115, 0.075, 8, 5), 8), brass);
  put(g, sph(0.0138, 9, 6), brass, { at: [gx, gt, gz] });
  put(g, hollow(pipe([[gx, lip, zBack], [gx, lip, gz], [xEnd, lip, gz]], 0.0085, 0.02, 6, 2), 6), brass);
  put(g, cyl(0.0085, 0.0085, gt - lip, 8, true), brass, { at: [gx, (gt + lip) / 2, gz] });
  // towel over the side rail
  put(g, hang(0.3, 0.36, 0.3, 0.014, 0.005, 2, 8, [-0.03, 0.025]), linen, { at: [gx, gt, -0.2], rot: [0, Math.PI / 2, 0] });
  // water: streaks that loop, rings that open on the tray
  const wg = new THREE.Group(); wg.name = "mv-water"; wg.position.set(hx, 0, 0.02); g.add(wg);
  const wm = mat("water", "gloss"), nS = 46, nR = 7, hTop = 1.57;
  const streaks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.003, 0.0052, 1, 5, 1, true), wm, nS), rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.72, 1, 16).rotateX(-Math.PI / 2), wm, nR);
  streaks.frustumCulled = rings.frustumCulled = false; wg.add(streaks, rings);
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion();
  const flow = (k: number, t: number) => {
    wg.visible = k > 0.02; if (!wg.visible) return;
    streaks.count = Math.ceil(nS * clamp01(k * 1.2)); rings.count = Math.ceil(nR * clamp01(k * 1.2));
    for (let i = 0; i < nS; i++) {
      const r = 0.112 * Math.sqrt((i + 0.5) / nS), a = i * 2.39996, u = (t * 1.35 + rnd(i)) % 1, fall = u * (0.55 + 0.45 * u), len = lerp(0.07, 0.24, u), y = Math.max(fy + len / 2, hTop - fall * (hTop - fy) - len / 2), sp = 1 + 0.35 * u;
      streaks.setMatrixAt(i, mx.compose(V(Math.cos(a) * r * sp, y, Math.sin(a) * r * sp), q, V(1, len, 1)));
    }
    for (let i = 0; i < nR; i++) {
      const u0 = t * 1.7 + i / nR, u = u0 % 1, c = Math.floor(u0) * 5 + i, a = rnd(c) * TAU, r = 0.05 + 0.17 * rnd(c + 40), s = lerp(0.012, 0.085, Math.sqrt(u)) * (u > 0.8 ? (1 - u) * 5 : 1);
      rings.setMatrixAt(i, mx.compose(V(Math.cos(a) * r, fy + 0.004, Math.sin(a) * r), q, V(s, 1, s)));
    }
    streaks.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
  };
  flow(0, 0);
  mergeStatic(g);
  if (flip) mirrorX(g);
  const f = flip ? -1 : 1;
  return piece("showerCabin", g, {
    label: "淋浴", footprint: [W, D], height: H,
    anchors: [{ name: "shower", at: [0, fy, 0.03], facing: 0, pose: "stand", approach: [f * 0.31, D / 2 + 0.34] }],
  }, flow);
}
/** The same faces seen from the other side. */
function turnIn(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const s = g.index ? g.toNonIndexed() : g;
  for (const k of ["position", "normal", "uv"]) { const a = s.attributes[k]!, w = a.itemSize, l = a.array; for (let i = 0; i < a.count; i += 3) for (let j = 0; j < w; j++) { const p = (i + 1) * w + j, q = p + w, v = l[p]!; l[p] = l[q]!; l[q] = v; } }
  const n = s.attributes.normal!; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return s;
}
/** Tile with a bevelled edge, face tipped by rx, rz radians; back at z = 0. */
function tileGeo(w: number, h: number, d: number, rx: number, ry: number): THREE.BufferGeometry {
  const b = 0.007, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, pos: number[] = [];
  const o = c.map(([x, y]) => [x * w / 2, y * h / 2, 0] as P3), i = c.map(([x, y]) => [x * (w / 2 - b), y * (h / 2 - b), d + x * w / 2 * ry * 0.5 + y * h / 2 * rx * 0.5] as P3);
  const quad = (p: P3, q: P3, r: P3, s: P3) => pos.push(...p, ...q, ...r, ...p, ...r, ...s);
  quad(i[0]!, i[1]!, i[2]!, i[3]!); for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; quad(o[k]!, o[n]!, i[n]!, i[k]!); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.computeVertexNormals();
  return g;
}
/** Mirror a finished (merged) piece left to right, keeping faces the right way out. */
function mirrorX(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o !== root) o.position.x *= -1;
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    const g = o.geometry as THREE.BufferGeometry;
    for (const n of ["position", "normal"]) { const a = g.attributes[n]!; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); for (let i = 0; i < a.count; i += 3) { const x = a.getX(i + 1), y = a.getY(i + 1), z = a.getZ(i + 1); a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, x, y, z); } }
  });
}

/* ------------------------------------------------------------------ small things */
/** Paper roll on a brass arm under a little oak ledge. Origin at the ledge's lower edge minus 0.13, so everything but the
    loose sheet lies above y = 0. Hang at about y = 0.42. */
export function buildToiletRoll(): Piece {
  const g = new THREE.Group(), brass = mat("brass", "metal"), wood = mat("oak", "satin"), paper = mat("porcelain", "matte"), y = 0.065, z = 0.075;
  put(g, slab(rrect(0.2, 0.1, [0.006, 0.006, 0.035, 0.035]), 0.016, 0.005, 3, 1), wood, { at: [0, 0.145, 0.05], rot: FLAT });
  put(g, dot(0.022, 0.012, 0.004, 14, 0.02), brass, { at: [-0.082, y, 0], rot: [Math.PI / 2, 0, 0] });
  put(g, pipe([[-0.082, y, 0.005], [-0.082, y, z], [0.074, y, z]], 0.0065, 0.022, 8, 4), brass);
  put(g, disc(0.0095, 0.012, 0.004, 10, 0.0095, 1), brass, { at: [0.076, y, z], rot: [0, 0, Math.PI / 2] });
  put(g, lathe([[0.019, -0.048], [0.05, -0.048], [0.053, -0.045], [0.053, 0.045], [0.05, 0.048], [0.019, 0.048], [0.019, -0.048]], 22), paper, { at: [0, y, z], rot: [0, 0, Math.PI / 2] });
  put(g, cloth(0.094, 0.15, (x, s) => { const u = s + 0.075, a = u / 0.054; return a < 1.2 ? [x, y + Math.cos(a * 1.3) * 0.054, z + Math.sin(a * 1.3) * 0.054] : [x, y - (u - 0.065), z + 0.054 + 0.008 * Math.sin((u - 0.065) * 24)]; }, 2, 14, 0.002), paper);
  mergeStatic(g);
  return piece("toiletRoll", g, { footprint: [0, 0], height: 0.16, mount: "wall", anchors: [] });
}
/** Plush bath mat, 0.8 x 0.52, with rings of tufts. */
export function buildBathMat(): Piece {
  const g = new THREE.Group(), N = 36, K = 6, rings: P3[][] = [];
  const at = (f: number, y: number): P3[] => Array.from({ length: N }, (_, i) => { const a = (i / N) * TAU, s = Math.sin(a), c = Math.cos(a), e = lerp(2.4, 3.6, f), k = Math.pow(Math.abs(s) ** e + Math.abs(c) ** e, -1 / e), w = 0.4 - 0.26 * (1 - f), d = 0.26 * f; return [s * k * w * clamp01(f * 4 + 0.02), y, c * k * d]; });
  rings.push(at(0.985, 0), at(1, 0.007));
  for (let i = K; i > 0; i--) { const f = i / K; rings.push(at(f - 0.018, 0.021), at(f - 0.5 / K, 0.028), at(f - 1 / K + 0.018, 0.021)); if (i > 1) rings.push(at(f - 1 / K, 0.012)); }
  put(g, loft(rings, [false, true], 75), mat("sage", "fabric"));
  mergeStatic(g);
  return piece("bathMat", g, { footprint: [0, 0], height: 0.028, anchors: [] });
}
/** Wall rail, 0.64 wide, with a bath towel and a hand towel. The rail is at y = 0.45, the longest towel ends at y = 0. Hang at about y = 0.6. */
export function buildTowelRail(): Piece {
  const g = new THREE.Group(), brass = mat("brass", "metal"), y = 0.45, z = 0.075;
  put(g, disc(0.0095, 0.64, 0.004, 12, 0.0095, 1), brass, { at: [0, y, z], rot: [0, 0, Math.PI / 2] });
  for (const s of [-1, 1]) {
    put(g, dot(0.026, 0.014, 0.005, 16, 0.024), brass, { at: [s * 0.285, y, 0], rot: [Math.PI / 2, 0, 0] });
    put(g, cyl(0.0085, 0.0105, z, 10), brass, { at: [s * 0.285, y, z / 2], rot: [Math.PI / 2, 0, 0] });
    put(g, disc(0.014, 0.018, 0.005, 12, 0.014, 1), brass, { at: [s * 0.322, y, z], rot: [0, 0, Math.PI / 2] });
  }
  const linen = mat("linen", "fabric"), blush = mat("blush", "fabric");
  put(g, drape(0.27, 0.45, 0.36, 0.0095, 0.007, 3, 12, 14), linen, { at: [-0.11, y, z] });
  put(g, drape(0.17, 0.27, 0.22, 0.0095, 0.005, 2, 8, 12), blush, { at: [0.155, y, z] });
  mergeStatic(g);
  return piece("towelRail", g, { footprint: [0, 0], height: 0.48, mount: "wall", anchors: [] });
}
