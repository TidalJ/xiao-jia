/* The gym's spin bike ("動感單車"). The rider looks along +Z, bars and flywheel at the +Z end, origin on the floor under the middle.
   One sweep makes the body: rear foot > crank > over the flywheel as its guard. Everything else hangs on that line. */
import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { put, cyl, rbox, mat, mergeStatic, piece, type ColorName, type Piece } from "../shared/kit";
import type { BikeFit, P3 } from "./motions";

const TAU = Math.PI * 2, HALF = Math.PI / 2, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ---- measures: crank axle, flywheel axle, saddle, bars ---- */
const CRANK = { y: 0.31, z: -0.01, r: 0.105 }, WHEEL = { y: 0.3, z: 0.306, r: 0.23 }, SADDLE = { top: 0.675, z: -0.165 };
const GRIP: P3 = [0.165, 0.895, 0.335];
/** Turns of the crank a second at k = 1, and how much faster the flywheel runs. */
const CADENCE = 1.25, GEAR = 2.2;
/** Where the rider's hip, hands and feet belong; feed it to spin(bikeAngle(bike), BIKE_FIT). */
export const BIKE_FIT: BikeFit = {
  hip: [0, SADDLE.top + 0.085, SADDLE.z], crank: [CRANK.y, CRANK.z], r: CRANK.r, pedalX: 0.138, sole: 0.02,
  hands: [GRIP, [-GRIP[0], GRIP[1], GRIP[2]]],
};
/** Same pitch as the shoe in spin(): the pedal tips with the foot, so sole and pedal never part. */
const footPitch = (a: number) => 0.12 + 0.12 * Math.sin(a + 0.4);

/* ---- shape helpers ---- */
/** value over 0..1 through [position, value] stops, eased between them */
const ramp = (stops: [number, number][]) => (t: number) => {
  let i = 0; while (i < stops.length - 2 && t > stops[i + 1]![0]) i++;
  const [a, va] = stops[i]!, [b, vb] = stops[i + 1]!, k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return va + (vb - va) * k * k * (3 - 2 * k);
};
/** Points and triangles to a geometry that the kit can merge. */
function mesh(pos: number[], idx?: number[], crease = 0): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  if (idx) g.setIndex(idx); if (crease) return toCreasedNormals(g, crease); g.computeVertexNormals(); return g;
}
/** The same for a closed body: turned the right way round if its volume comes out negative. */
function solid(pos: number[], idx: number[], crease = 0): THREE.BufferGeometry {
  let vol = 0; const p = (i: number) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  for (let i = 0; i < idx.length; i += 3) vol += p(idx[i]!).dot(p(idx[i + 1]!).cross(p(idx[i + 2]!)));
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!];
  return mesh(pos, idx, crease);
}
interface Sweep { sides?: number; /** 2 = oval, 4 = soft box */ e?: number; /** direction of the first half size */ side?: THREE.Vector3; /** roundness of the ends, 0 = left open */ cap?: number; /** first end sits inside another part: leave it open */ open?: boolean; /** keep edges sharper than this angle */ crease?: number }
/** A soft oval or soft box swept along points; size(t) = [half width along `side`, half height]. Ends are rounded off. */
function sweep(path: THREE.Vector3[], size: (t: number) => [number, number], o: Sweep = {}): THREE.BufferGeometry {
  const sides = o.sides ?? 8, e = o.e ?? 2, n = path.length, cap = o.cap ?? 1, ref = o.side ?? X;
  const len = [0]; for (let i = 1; i < n; i++) len.push(len[i - 1]! + path[i]!.distanceTo(path[i - 1]!));
  const rings = path.map((p, i) => { const [a, b] = size(len[i]! / len[n - 1]!); return { p, t: path[Math.min(n - 1, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!).normalize(), a, b }; });
  const tips: THREE.Vector3[] = [];
  if (cap) for (const end of o.open ? [1] : [0, 1]) {
    const r = end ? rings[rings.length - 1]! : rings[0]!, d = Math.min(r.a, r.b) * cap, s = end ? 1 : -1, m = { p: r.p.clone().addScaledVector(r.t, s * d * 0.72), t: r.t, a: r.a - d * 0.3, b: r.b - d * 0.3 };
    if (end) rings.push(m); else rings.unshift(m); tips.push(r.p.clone().addScaledVector(r.t, s * d));
  }
  const pos: number[] = [], idx: number[] = [], m = rings.length, f = (c: number) => Math.sign(c) * Math.pow(Math.abs(c), 2 / e), at = (i: number, j: number) => i * sides + (j % sides);
  for (const r of rings) {
    const s = ref.clone().addScaledVector(r.t, -ref.dot(r.t)).normalize(), u = s.clone().cross(r.t).normalize();
    for (let j = 0; j < sides; j++) { const w = ((j + 0.5) / sides) * TAU, v = r.p.clone().addScaledVector(s, f(Math.cos(w)) * r.a).addScaledVector(u, f(Math.sin(w)) * r.b); pos.push(v.x, v.y, v.z); }
  }
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < sides; j++) idx.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
  tips.forEach((v, q) => { const k = o.open ? 1 : q, c = pos.length / 3, i = k ? m - 1 : 0; pos.push(v.x, v.y, v.z); for (let j = 0; j < sides; j++) if (k) idx.push(at(i, j), at(i, j + 1), c); else idx.push(at(i, j + 1), at(i, j), c); });
  return solid(pos, idx, o.crease);
}
const smooth = (pts: THREE.Vector3[], n: number) => new THREE.CatmullRomCurve3(pts, false, "centripetal").getSpacedPoints(n);
/** Point in the bike's middle plane. */
const zy = (z: number, y: number, x = 0) => V(x, y, z);
/** Turned part around the X axis, profile [radius, x]. */
function turn(pts: [number, number][], seg = 12, crease = 0.6): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], start: number[] = [];
  for (const [r, x] of pts) { start.push(pos.length / 3); if (r === 0) pos.push(x, 0, 0); else for (let j = 0; j < seg; j++) pos.push(x, Math.cos((j / seg) * TAU) * r, Math.sin((j / seg) * TAU) * r); }
  for (let i = 0; i < pts.length - 1; i++) {
    const n = i + 1, a = start[i]!, b = start[n]!, pa = pts[i]![0] === 0, pb = pts[n]![0] === 0;
    for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; if (!pa) idx.push(a + j, a + k, pb ? b : b + j); if (!pb) idx.push(pa ? a : a + k, b + k, b + j); }
  }
  return solid(pos, idx, crease);
}
const arc = (c: [number, number], r: number, a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return new THREE.Vector2(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r); });
/** Outline around two circles: a rounded teardrop. */
function drop(a: [number, number], ra: number, b: [number, number], rb: number, na: number, nb: number) {
  const dx = b[0] - a[0], dy = b[1] - a[1], th = Math.atan2(dy, dx), w = Math.acos((ra - rb) / Math.hypot(dx, dy));
  return [...arc(a, ra, th + w, th + TAU - w, na), ...arc(b, rb, th - w, th + w, nb)];
}
/** Cover plate with a soft front edge, outline in (z, y), lying from x = x0 to x1. */
function plate(outline: THREE.Vector2[], inner: THREE.Vector2[], x0: number, x1: number, back = true): THREE.BufferGeometry {
  const n = outline.length, pos: number[] = [], idx: number[] = [], xm = x0 + (x1 - x0) * 0.55;
  const row = (o: THREE.Vector2[], x: number) => o.forEach((p) => pos.push(x, p.y, p.x)); row(outline, x0); row(outline, xm); row(inner, x1);
  for (let i = 0; i < 2; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); idx.push(a, b, a + n, a + n, b, b + n); }
  for (let j = 1; j < n - 1; j++) { idx.push(2 * n, 2 * n + j, 2 * n + j + 1); if (back) idx.push(0, j + 1, j); }
  return solid(pos, idx, 0.6);
}

/** One face of a ring around the X axis, sloping from radius r0 at x0 to r1 at x1. */
function ringSide(r0: number, x0: number, r1: number, x1: number, seg = 32): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (const [r, x] of [[r0, x0], [r1, x1]] as const) for (let j = 0; j < seg; j++) pos.push(x, Math.cos((j / seg) * TAU) * r, Math.sin((j / seg) * TAU) * r);
  for (let j = 0; j < seg; j++) { const k = (j + 1) % seg, [a, b] = x1 > 0 ? [seg + j, k] : [k, seg + j]; idx.push(j, a, b, seg + k, b, a); }
  return mesh(pos, idx);
}
/** Flat disc with openings, turned to the X axis; its outer wall (beyond `r`) sits inside the rim and is dropped. */
function web(shape: THREE.Shape, thick: number, r: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2), p = g.getAttribute("position"), keep: number[] = [];
  for (let i = 0; i < p.count; i += 3) { const v = [i, i + 1, i + 2]; if (v.some((j) => Math.hypot(p.getX(j), p.getY(j)) < r) || v.every((j) => p.getZ(j) === p.getZ(i))) for (const j of v) keep.push(p.getX(j), p.getY(j), p.getZ(j)); }
  return mesh(keep, undefined, 0.8).rotateY(-HALF);
}

/** Spin bike. `frame` = colour of the sweeping body. */
export function buildSpinBike(frame: ColorName = "denim"): Piece {
  const g = new THREE.Group();
  const body = mat(frame, "satin"), shell = mat("porcelain", "satin"), dark = mat("charcoal"), steel = mat("steel", "metal"), accent = mat("apricot", "satin"), glow = mat("glowWarm", "glow");
  const wy = WHEEL.y, wz = WHEEL.z;

  /* the sweep: rear foot, crank, round the flywheel, out to a slim tip */
  const R = 0.286, over = (deg: number) => zy(wz + Math.cos((deg * Math.PI) / 180) * R, wy + Math.sin((deg * Math.PI) / 180) * R);
  const tail = smooth([zy(-0.5, 0.062), zy(-0.4, 0.085), zy(-0.24, 0.155), zy(-0.095, 0.25), zy(-0.02, 0.325)], 5), hook = [156, 143, 130, 117, 104, 91, 78, 64, 50, 34].map(over);
  const line = [...tail, ...hook];
  const half = ramp([[0, 0.04], [0.3, 0.055], [0.42, 0.058], [0.62, 0.039], [1, 0.017]]), wide = ramp([[0, 0.05], [0.28, 0.043], [0.44, 0.036], [0.52, 0.037], [0.68, 0.05], [1, 0.044]]);
  put(g, sweep(line, (t) => [wide(t), half(t)], { e: 3.2, sides: 12, cap: 0.9 }), body);

  /* two wide floor bars with rubber feet */
  for (const z of [-0.5, 0.445]) {
    put(g, cyl(0.038, 0.038, 0.4, 10, true), shell, { at: [0, 0.048, z], rot: [0, 0, HALF] });
    for (const s of [-1, 1]) put(g, turn([[0.036, s * 0.178], [0.048, s * 0.19], [0.048, s * 0.248], [0.038, s * 0.265], [0, s * 0.27]], 12, 1.2), dark, { at: [0, 0.048, z] });
  }

  /* fork: one leg on each side of the flywheel, bolted at its axle */
  for (const s of [-1, 1]) {
    const leg = smooth([zy(0.445, 0.05, s * 0.061), zy(0.36, 0.17, s * 0.061), zy(wz, wy, s * 0.061), zy(0.262, 0.43, s * 0.058), zy(0.228, 0.56, s * 0.045)], 6);
    put(g, sweep(leg, (t) => [0.0205, 0.027 + 0.005 * t], { e: 2.6, open: true }), shell);
    put(g, turn([[0.031, s * 0.07], [0.03, s * 0.088], [0, s * 0.095]], 12, 1.4), accent, { at: [0, wy, wz] });
  }

  /* chain cover on the right, round cap on the left */
  const c0: [number, number] = [CRANK.z, CRANK.y], w0: [number, number] = [wz, wy];
  put(g, plate(drop(c0, 0.09, w0, 0.05, 14, 6), drop(c0, 0.083, w0, 0.043, 14, 6), -0.036, -0.051), body);
  put(g, plate(arc(c0, 0.062, 0, TAU * (17 / 18), 17), arc(c0, 0.055, 0, TAU * (17 / 18), 17), 0.033, 0.049, false), body);

  /* a post: white sleeve, steel slider, round knob */
  const sleeve = (a: THREE.Vector3, b: THREE.Vector3) => put(g, sweep([a, b], () => [0.037, 0.039], { e: 2.8, sides: 10, cap: 0.5, open: true }), shell);
  const slider = (a: THREE.Vector3, b: THREE.Vector3) => put(g, sweep([a, b], () => [0.022, 0.024], { cap: 0 }), steel);
  const knob = (at: P3, rot: P3) => put(g, turn([[0.012, 0.004], [0.03, 0.016], [0.03, 0.035], [0.02, 0.045], [0, 0.045]], 12, 0.75), accent, { at, rot });
  sleeve(zy(-0.108, 0.26), zy(-0.17, 0.5)); slider(zy(-0.166, 0.49), zy(-0.198, 0.62)); knob([0, 0.462, -0.19], [0, HALF, 0.24]);
  sleeve(zy(0.241, 0.56), zy(0.262, 0.735)); slider(zy(0.26, 0.725), zy(0.275, 0.86)); knob([0.033, 0.69, 0.257], [0, 0, 0]);
  put(g, sweep([zy(-0.265, 0.625), zy(-0.115, 0.625)], () => [0.028, 0.013], { e: 3, sides: 6 }), steel);
  put(g, saddle(), dark); put(g, saddleShell(), shell);

  /* handlebar: a soft loop that climbs towards the front, thick grips along both sides */
  const hx = GRIP[0], lift = (z: number) => GRIP[1] + 0.27 * (z - GRIP[2]) + 0.9 * (z - GRIP[2]) ** 2, at = (x: number, z: number) => V(x, lift(z), z);
  const mirror = (h: [number, number][]) => [...h.slice(1).reverse().map(([x, z]) => at(-x, z)), ...h.map(([x, z]) => at(x, z))];
  put(g, sweep(smooth(mirror([[0, 0.262], [0.06, 0.262], [0.115, 0.264], [0.146, 0.276], [0.157, 0.292]]), 6), () => [0.019, 0.019], { side: Y, cap: 0, sides: 7 }), steel);
  put(g, sweep(smooth(mirror([[0, 0.458], [0.07, 0.457], [0.12, 0.446], [0.15, 0.418]]), 6), () => [0.019, 0.019], { side: Y, cap: 0, sides: 7 }), steel);
  for (const s of [-1, 1]) {
    put(g, sweep(smooth([at(s * 0.152, 0.284), at(s * hx, 0.312), at(s * hx, 0.355), at(s * 0.16, 0.398), at(s * 0.144, 0.428)], 4), () => [0.0215, 0.0215], { side: Y, cap: 0.6 }), dark); // slim: the characters' fists are small
    const p = new THREE.Object3D(); p.name = s > 0 ? "pt-hand-l" : "pt-hand-r"; p.position.set(s * GRIP[0], GRIP[1] + 0.012, GRIP[2]); g.add(p);
  }
  put(g, sweep([V(0, 0.866, 0.245), V(0, 0.925, 0.455)], () => [0.032, 0.02], { e: 3, cap: 0.8 }), dark);

  /* small screen that looks up at the rider */
  const scr = new THREE.Group(); scr.position.set(0, 1.0, 0.472); scr.rotation.set(-0.55, Math.PI, 0, "YXZ"); g.add(scr);
  const tile = (w: number, h: number, r: number, n: number) => new THREE.ShapeGeometry(new THREE.Shape([...arc([w / 2 - r, h / 2 - r], r, 0, HALF, n), ...arc([r - w / 2, h / 2 - r], r, HALF, Math.PI, n), ...arc([r - w / 2, r - h / 2], r, Math.PI, HALF * 3, n), ...arc([w / 2 - r, r - h / 2], r, HALF * 3, TAU, n)]));
  put(scr, rbox(0.2, 0.132, 0.032, 0.014, 1), shell); put(scr, tile(0.176, 0.108, 0.012, 2), dark, { at: [0, 0, 0.018] });
  const show = new THREE.Group(); show.name = "mv-screen"; show.position.set(0, -0.038, 0.0205); scr.add(show);
  [0.03, 0.05, 0.04, 0.072].forEach((h, i) => put(show, tile(0.022, h, 0.0055, 1), glow, { at: [-0.051 + i * 0.034, h / 2, 0], shadow: false })); mergeStatic(show);
  put(g, sweep([V(0, 0.92, 0.45), V(0, 0.985, 0.478)], () => [0.024, 0.012], { cap: 0 }), dark);

  /* bottle in front of the post */
  const b = new THREE.Group(); b.position.set(0, 0.64, 0.339); b.rotation.set(0.1, 0, HALF, "XYZ"); g.add(b);
  put(b, turn([[0.033, 0], [0.038, 0.012], [0.034, 0.062], [0.038, 0.1], [0.022, 0.132]], 12, 1.2), accent);
  put(b, turn([[0.027, 0.128], [0.027, 0.149], [0.013, 0.157], [0.012, 0.174], [0, 0.176]], 8, 0.9), shell);
  put(b, turn([[0.036, 0.022], [0.0445, 0.036], [0.036, 0.05]], 10, 1.5), dark);

  /* flywheel: thick steel rim, dark web with three long openings that show its turning, accent ring */
  const wheel = new THREE.Group(); wheel.name = "mv-wheel"; wheel.position.set(0, wy, wz); g.add(wheel);
  put(wheel, turn([[0.176, -0.031], [0.218, -0.036], [0.231, -0.02], [0.231, 0.02], [0.218, 0.036], [0.176, 0.031]], 32, 1.3), steel);
  for (const s of [-1, 1]) put(wheel, ringSide(0.15, s * 0.013, 0.178, s * 0.03), accent);
  const n = 3, bean = (i: number) => { const m = (i / n) * TAU, w = 0.62, ra = 0.08, rb = 0.13, rm = (ra + rb) / 2, rc = (rb - ra) / 2, c = (a: number): [number, number] => [Math.cos(a) * rm, Math.sin(a) * rm];
    return [...arc([0, 0], rb, m - w, m + w, 6), ...arc(c(m + w), rc, m + w, m + w + Math.PI, 4).slice(1, -1), ...arc([0, 0], ra, m + w, m - w, 4), ...arc(c(m - w), rc, m - w + Math.PI, m - w + TAU, 4).slice(1, -1)]; };
  const disc = new THREE.Shape(arc([0, 0], 0.156, 0, TAU * (19 / 20), 19)); disc.holes.push(...Array.from({ length: n }, (_, i) => new THREE.Path(bean(i))));
  put(wheel, web(disc, 0.028, 0.15), dark);
  mergeStatic(wheel);

  /* crank and pedals: rotation.x of "mv-crank" is the angle that spin() expects */
  const crank = new THREE.Group(); crank.name = "mv-crank"; crank.position.set(0, CRANK.y, CRANK.z); g.add(crank);
  const pedals: THREE.Group[] = [];
  for (const s of [1, -1]) {
    put(crank, sweep([V(s * 0.06, 0, 0), V(s * 0.06, s * CRANK.r, 0)], (t) => [0.0078, 0.025 - 0.008 * t], { e: 2.4, cap: 2 }), steel);
    put(crank, turn([[0.018, s * 0.0695], [0, s * 0.0725]], 10, 1.5), accent);
    const p = new THREE.Group(); p.name = s > 0 ? "mv-pedal-l" : "mv-pedal-r"; p.position.set(s * BIKE_FIT.pedalX, s * CRANK.r, 0); crank.add(p); pedals.push(p);
    put(p, cyl(0.01, 0.01, 0.05, 6, true), steel, { at: [-s * 0.055, 0, 0], rot: [0, 0, HALF] });
    put(p, sweep([V(-0.042, 0.004, 0), V(0.042, 0.004, 0)], () => [0.05, 0.0155], { side: V(0, 0, 1), e: 4, cap: 0.8 }), dark);
    /* strap over the shoe */
    const h = 0.0645;
    put(p, sweep(smooth([V(-h + 0.018, -0.002, 0.034), V(-h, 0.02, 0.044), V(-h, 0.07, 0.068), V(-h + 0.026, 0.106, 0.077), V(h - 0.026, 0.106, 0.077), V(h, 0.07, 0.068), V(h, 0.02, 0.044), V(h - 0.018, -0.002, 0.034)], 10), () => [0.024, 0.0057], { side: V(0, 0, 1), sides: 4, cap: 0, crease: 0.9 }), dark);
    const f = new THREE.Object3D(); f.name = s > 0 ? "pt-foot-l" : "pt-foot-r"; f.position.set(0, BIKE_FIT.sole, 0); p.add(f);
    mergeStatic(p);
  }
  mergeStatic(crank); mergeStatic(g);

  const pose = (a: number, w: number) => { crank.rotation.x = a; wheel.rotation.x = w; pedals.forEach((p, i) => { p.rotation.x = footPitch(a + i * Math.PI) - a; }); };
  let angle = 0.7, spun = 0.3, last: number | undefined;
  const animate = (k: number, t: number) => {
    const d = TAU * CADENCE * k * Math.min(0.1, Math.max(0, t - (last ?? t))); last = t;
    angle = (angle + d) % TAU; spun = (spun + d * GEAR) % TAU; pose(angle, spun);
    show.visible = k > 0.05; show.scale.y = Math.min(1, k * 1.4) * (0.92 + 0.08 * Math.sin(angle * 2));
  };
  const p = piece("spin-bike", g, { label: "動感單車", footprint: [0.54, 1.16], height: 1.08, anchors: [{ name: "use", at: [0, 0, 0], facing: 0, pose: "sit", approach: [0.62, -0.1] }] }, animate);
  Object.assign(p.userData, { seat: [0, SADDLE.top, SADDLE.z] as P3, setAngle: (a: number) => { angle = ((a % TAU) + TAU) % TAU; spun = (angle * GEAR) % TAU; pose(angle, spun); } });
  pose(angle, spun); show.visible = false;
  return p;
}
/** How far the crank has turned, 0 to 2π: left pedal on top at 0, moving forwards as it grows. */
export const bikeAngle = (p: Piece): number => p.getObjectByName("mv-crank")?.rotation.x ?? 0;
/** Puts the crank at an angle: for tests, or to start two bikes out of step. */
export const setBikeAngle = (p: Piece, a: number): void => (p.userData as unknown as { setAngle: (a: number) => void }).setAngle(a);

/** Saddle in rings along z: broad and dished at the back, slim soft nose. `grow` < 0 gives the shell under it. */
function saddleRings(grow: number, top: (t: number) => number, low: (t: number) => number, z0: number, z1: number, n: number, sides: number) {
  const w = ramp([[0, 0.07], [0.16, 0.094], [0.36, 0.086], [0.68, 0.036], [1, 0.026]]), pos: number[] = [], idx: number[] = [];
  const ts = [0, 0.035, ...Array.from({ length: n }, (_, i) => 0.13 + (0.75 * i) / (n - 1)), 0.965, 1], m = ts.length, last = m - 1, pw = (c: number) => Math.sign(c) * Math.pow(Math.abs(c), 0.72);
  ts.forEach((t, i) => {
    const end = i === 0 || i === last ? 0.5 : i === 1 || i === last - 1 ? 0.85 : 1, y1 = top(t), y0 = low(t), ym = y0 + (y1 - y0) * 0.45;
    for (let j = 0; j < sides; j++) { const a = ((j + 0.5) / sides) * TAU, u = pw(Math.sin(a)); pos.push(pw(Math.cos(a)) * (w(t) + grow) * end, ym + (u > 0 ? y1 - ym : ym - y0) * u * end, z0 + (z1 - z0) * t); }
  });
  for (let i = 0; i < last; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + ((j + 1) % sides); idx.push(a, b, a + sides, a + sides, b, b + sides); }
  for (const i of [0, last]) for (let j = 1; j < sides - 1; j++) { const a = i * sides; if (i) idx.push(a, a + j, a + j + 1); else idx.push(a, a + j + 1, a + j); }
  return solid(pos, idx);
}
const dish = ramp([[0, 0.018], [0.12, 0.02], [0.45, 0], [0.8, 0.006], [1, -0.008]]);
const saddle = () => saddleRings(0, (t) => SADDLE.top + dish(t), (t) => SADDLE.top - 0.038 + dish(t) * 0.7, SADDLE.z - 0.148, SADDLE.z + 0.165, 6, 12);
const saddleShell = () => saddleRings(-0.01, (t) => SADDLE.top - 0.03 + dish(t) * 0.7, (t) => SADDLE.top - 0.052 + dish(t) * 0.5, SADDLE.z - 0.138, SADDLE.z + 0.15, 2, 8);
