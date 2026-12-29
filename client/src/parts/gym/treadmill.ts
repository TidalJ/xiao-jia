/* Treadmill, 跑步機. The runner looks along +Z, the console is at the +Z end, people step on from the rear (-Z).
   One porcelain band per side is the foot rail, the upright and the handrail at once; belt, hood, console and one grip bar hang between. */
import * as THREE from "three";
import { cyl, mat, mergeStatic, piece, put, sph, type ColorName, type Piece } from "../shared/kit";
import { RUN } from "./motions";

type V3 = [number, number, number];
const v3 = (a: V3) => new THREE.Vector3(...a);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => k * k * (3 - 2 * k);

/** Sizes the runner's motion and the room need. `at` = where the runner's spot is, `hands` = fist centres on the grip bar. */
export const TREADMILL = {
  beltY: 0.16, at: [0, 0.16, -0.12] as V3, beltW: 0.5, /** visible belt, from the rear roller to the hood */ beltZ: [-0.86, 0.46] as [number, number],
  hands: [[0.215, 0.906, 0.268], [-0.215, 0.906, 0.268]] as [V3, V3], footprint: [0.84, 1.8] as [number, number], height: 1.2,
} as const;

/* ---- local modelling helpers ---- */
/** Cross-section: a rounded rectangle w (along x) by h (along y = t × x) with corner radius r, centred on c. */
interface Ring { c: THREE.Vector3; x: THREE.Vector3; y: THREE.Vector3; w: number; h: number; r: number }
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
/** Skin over rounded-rectangle sections, with true normals so that flats stay flat and corners stay soft. x × y must point along the path. */
function loft(rings: Ring[], q = 3, capA = true, capB = true): THREE.BufferGeometry {
  const n = 4 * (q + 1), P: THREE.Vector3[][] = [], T2: THREE.Vector3[] = [];
  for (const g of rings) {
    const row: THREE.Vector3[] = [], r = Math.min(g.r, g.w / 2, g.h / 2);
    for (let c = 0; c < 4; c++) for (let j = 0; j <= q; j++) {
      const a = ((c + j / q) * Math.PI) / 2, sx = c === 0 || c === 3 ? 1 : -1, sy = c < 2 ? 1 : -1;
      row.push(g.c.clone().addScaledVector(g.x, sx * (g.w / 2 - r) + r * Math.cos(a)).addScaledVector(g.y, sy * (g.h / 2 - r) + r * Math.sin(a)));
      T2.push(g.x.clone().multiplyScalar(-Math.sin(a)).addScaledVector(g.y, Math.cos(a)));
    }
    P.push(row);
  }
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  rings.forEach((_, i) => P[i]!.forEach((p, j) => {
    const d = P[Math.min(i + 1, P.length - 1)]![j]!.clone().sub(P[Math.max(i - 1, 0)]![j]!), m = T2[i * n + j]!.clone().cross(d).normalize();
    pos.push(p.x, p.y, p.z); nor.push(m.x, m.y, m.z);
    if (i < P.length - 1) { const a = i * n + j, b = i * n + ((j + 1) % n); idx.push(a, b, a + n, b, b + n, a + n); }
  }));
  const cap = (i: number, s: number) => {
    const g = rings[i]!, m = g.x.clone().cross(g.y).multiplyScalar(s), o = pos.length / 3;
    for (const p of [g.c, ...P[i]!]) { pos.push(p.x, p.y, p.z); nor.push(m.x, m.y, m.z); }
    for (let j = 0; j < n; j++) { const a = o + 1 + j, b = o + 1 + ((j + 1) % n); if (s > 0) idx.push(o, a, b); else idx.push(o, b, a); }
  };
  if (capA) cap(0, -1);
  if (capB) cap(rings.length - 1, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.setIndex(idx);
  return g;
}
/** Section on a path: `x` stays fixed, y follows the path. */
const ringOn = (c: THREE.Vector3, t: THREE.Vector3, x: THREE.Vector3, w: number, h: number, r: number): Ring => ({ c, x, y: t.clone().cross(x).normalize(), w, h, r });
/** Rounded path through corner points; `soft` = how far before and after each corner the bend starts. */
function softPath(pts: THREE.Vector3[], soft: number[]): { p: THREE.Vector3; t: THREE.Vector3 }[][] {
  const out: { p: THREE.Vector3; t: THREE.Vector3 }[][] = []; let from = pts[0]!;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i]!, dir = a.clone().sub(pts[i - 1]!).normalize(), s = soft[i - 1] ?? 0, end = i < pts.length - 1 ? a.clone().addScaledVector(dir, -s) : a;
    out.push([{ p: from, t: dir }, { p: end, t: dir }]);
    if (i < pts.length - 1) {
      const d2 = pts[i + 1]!.clone().sub(a).normalize(), to = a.clone().addScaledVector(d2, s), k = 0.6;
      const b = new THREE.CubicBezierCurve3(end, end.clone().lerp(a, k), to.clone().lerp(a, k), to), n = Math.max(4, Math.round((dir.angleTo(d2) / Math.PI) * 16));
      out.push(Array.from({ length: n - 1 }, (_, j) => ({ p: b.getPoint((j + 1) / n), t: b.getTangent((j + 1) / n) }))); from = to;
    }
  }
  return out;
}
function roundRect(w: number, h: number, r: number, into: THREE.Path = new THREE.Shape(), cx = 0, cy = 0): THREE.Path {
  const a = w / 2 - r, b = h / 2 - r;
  into.absarc(cx + a, cy + b, r, 0, Math.PI / 2, false); into.absarc(cx - a, cy + b, r, Math.PI / 2, Math.PI, false);
  into.absarc(cx - a, cy - b, r, Math.PI, Math.PI * 1.5, false); into.absarc(cx + a, cy - b, r, Math.PI * 1.5, Math.PI * 2, false); into.closePath();
  return into;
}
const plate = (w: number, h: number, r: number, seg = 3, cx = 0, cy = 0) => new THREE.ShapeGeometry(roundRect(w, h, r, new THREE.Shape(), cx, cy) as THREE.Shape, seg);

/* ---- parts ---- */
const ROLL = { y: 0.1, z: -0.8, r: 0.06 };
/** Foot rail, upright and handrail in one sweep. */
function band(s: number): THREE.BufferGeometry {
  const RY = 0.1025, H = 0.145, pts = [[RY, ROLL.z], [RY, 0.915], [0.915, 0.52], [0.9, 0.075]].map(([y, z]) => new THREE.Vector3(0, y, z));
  const [rail, b1, up, b2, hand] = softPath(pts, [0.36, 0.2]) as [any, any, any, any, any];
  const key = (k: number) => { // 0 = rail, 1 = foot of the upright, 2 = its top, 3 = handrail
    const K = [[0.335, 0.15, H, 0.032], [0.34, 0.104, 0.122, 0.042], [0.35, 0.064, 0.078, 0.031], [0.355, 0.054, 0.054, 0.0262]], i = Math.min(2, Math.floor(k)), f = smooth(k - i);
    return K[i]!.map((v, j) => mix(v, K[i + 1]![j]!, f)) as [number, number, number, number];
  };
  const rings: Ring[] = [], add = (o: { p: THREE.Vector3; t: THREE.Vector3 }, k: number, inset = 0, along = 0) => {
    const [x, w, h, r] = key(k); rings.push(ringOn(o.p.clone().setX(s * x).addScaledVector(o.t, along), o.t, X, w - inset * 0.5, h - inset * 2, Math.max(0.002, r - inset)));
  };
  // round nose behind, around the roller
  for (const a of [89.8, 72, 46, 20]) { const A = (a * Math.PI) / 180, R = H / 2; const [x, w] = key(0), h = 2 * R * Math.cos(A); rings.push(ringOn(new THREE.Vector3(s * x, RY, ROLL.z - R * Math.sin(A)), Z, X, w - 0.022 * Math.pow(Math.sin(A), 4), h, Math.min(0.032, h * 0.45))); }
  add(rail[0], 0); add(rail[1], 0);
  b1.forEach((o: any, i: number) => add(o, (i + 1) / (b1.length + 1)));
  add(up[0], 1); add({ p: up[0].p.clone().lerp(up[1].p, 0.5), t: up[0].t }, 1.5); add(up[1], 2);
  b2.forEach((o: any, i: number) => add(o, 2 + (i + 1) / (b2.length + 1)));
  add(hand[0], 3); add(hand[1], 3);
  return loft(rings, 2, false, true);
}
/** Dark rubber sleeve with a round end over the free end of the handrail. */
function sleeve(s: number): THREE.BufferGeometry {
  const at = (z: number) => new THREE.Vector3(s * 0.355, mix(0.9, 0.915, (z - 0.075) / 0.445), z), t = at(0).sub(at(1)).normalize(), R = 0.031, rs: Ring[] = [];
  const add = (z: number, r: number) => rs.push(ringOn(at(z), t, X, r * 2, r * 2, r * 0.97));
  add(0.225, 0.026); add(0.222, R); add(0.066, R); add(0.052, R * 0.9); add(0.042, R * 0.7); add(0.036, R * 0.36); add(0.0345, 0.0004);
  return loft(rs, 3, false, false);
}
/** Belt loop: flat on top, round over the rear roller, closed at both edges. */
function beltBody(): THREE.BufferGeometry {
  const { y, z, r } = ROLL, w = TREADMILL.beltW / 2, line: [y: number, z: number, ny: number, nz: number][] = [[y + r, 0.62, 1, 0]], n = 12;
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; line.push([y + r * Math.cos(a), z - r * Math.sin(a), Math.cos(a), -Math.sin(a)]); }
  line.push([y - r, 0.62, -1, 0]);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], m = line.length;
  for (const s of [1, -1]) for (const [a, b, c, d] of line) { pos.push(s * w, a, b); nor.push(0, c, d); }
  for (let i = 0; i < m - 1; i++) idx.push(i, i + m + 1, i + m, i, i + 1, i + m + 1);
  for (const s of [1, -1]) { const o = pos.length / 3; for (const [a, b] of line) { pos.push(s * w, a, b); nor.push(s, 0, 0); } for (let i = 1; i < m - 1; i++) if (s > 0) idx.push(o, o + i + 1, o + i); else idx.push(o, o + i, o + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.setIndex(idx);
  return g;
}
type Slice = [z: number, bottom: number, top: number, w: number, r: number];
const slices = (list: Slice[], q = 3) => loft(list.map(([z, a, b, w, r]) => ({ c: new THREE.Vector3(0, (a + b) / 2, z), x: X, y: Y, w, h: b - a, r })), q);
/** Motor hood: a wedge that rises from the belt and ends in a round nose. */
const hood = () => slices([[0.478, 0.13, 0.196, 0.47, 0.014], [0.482, 0.12, 0.206, 0.486, 0.022], [0.6, 0.11, 0.238, 0.497, 0.036], [0.7, 0.13, 0.258, 0.497, 0.042],
  [0.755, 0.14, 0.262, 0.497, 0.045], [0.797, 0.15, 0.252, 0.495, 0.044], [0.83, 0.153, 0.228, 0.488, 0.032], [0.847, 0.16, 0.196, 0.476, 0.014]]);
/** What the hood sits in: the slot the belt runs into and the dark front panel, set back a little. */
const hoodBase = () => slices([[0.462, 0.1, 0.17, 0.476, 0.01], [0.465, 0.09, 0.184, 0.486, 0.014], [0.51, 0.05, 0.19, 0.49, 0.02], [0.8, 0.04, 0.17, 0.49, 0.03], [0.85, 0.042, 0.164, 0.482, 0.036], [0.869, 0.05, 0.15, 0.464, 0.036], [0.877, 0.066, 0.134, 0.434, 0.03]], 2);
/** Path along x with a fixed section. */
const across = (list: [x: number, y: number, z: number, depth: number, h: number, r: number][], q = 2) =>
  loft(list.map(([x, y, z, d, h, r]) => ({ c: new THREE.Vector3(x, y, z), x: Z.clone().negate(), y: Y, w: d, h, r })), q);
/** A pebble seen from its front: rounded rectangles stacked along z. */
const pebble = (list: [z: number, w: number, h: number, r: number][], q = 4, capA = true, capB = true) =>
  loft(list.map(([z, w, h, r]) => ({ c: new THREE.Vector3(0, 0, z), x: X, y: Y, w, h, r })), q, capA, capB);

/** Folded cloth over the handrail: hangs lower outside than inside. from/to = which stretch, measured from the top of the rail. */
function towel(depth: number, thick: number, only?: [side: number, from: number, to: number]): THREE.BufferGeometry {
  const cx = 0.355, cz = 0.152, cy = 0.9025, R = 0.0405, rs: Ring[] = [];
  const add = (x: number, y: number, tx: number, ty: number, d = 0, h = thick) => rs.push(ringOn(new THREE.Vector3(x, y, cz), new THREE.Vector3(tx, ty, 0), Z, depth - d, h, h * 0.46));
  if (only) { const [s, a, b] = only; for (const y of s > 0 ? [b, a] : [a, b]) add(cx + s * R, cy - y, 0, s); return loft(rs, 1, false, false); }
  add(cx + R, cy - 0.206, 0, 1, 0.012, thick * 0.5); add(cx + R, cy - 0.2, 0, 1); add(cx + R, cy, 0, 1);
  for (let i = 1; i < 6; i++) { const a = (i / 6) * Math.PI; add(cx + R * Math.cos(a), cy + R * Math.sin(a), -Math.sin(a), Math.cos(a)); }
  add(cx - R, cy, 0, -1); add(cx - R, cy - 0.144, 0, -1); add(cx - R, cy - 0.15, 0, -1, 0.012, thick * 0.5);
  return loft(rs, 1);
}

export function buildTreadmill(accent: ColorName = "apricot"): Piece {
  const g = new THREE.Group(), shell = mat("porcelain", "satin"), dark = mat("charcoal"), acc = mat(accent, "satin"), glow = mat(accent === "denim" || accent === "sky" || accent === "lilac" ? "glowCool" : "glowWarm", "glow");
  // chassis
  put(g, beltBody(), dark); put(g, hoodBase(), dark); put(g, hood(), acc);
  put(g, cyl(0.05, 0.05, 0.62, 8, true), dark, { at: [0, ROLL.y, ROLL.z], rot: [0, 0, Math.PI / 2] });
  for (const [z, y, a] of [[0.635, 0.2478, 0.2], [0.672, 0.2552, 0.19], [0.71, 0.2618, 0.13]] as V3[]) put(g, plate(0.2, 0.016, 0.0079, 2), dark, { at: [0, y, z], rot: [-Math.PI / 2 - a, 0, 0], shadow: false }); // vents
  for (const s of [1, -1]) {
    put(g, band(s), shell); put(g, sleeve(s), dark);
    put(g, plate(0.07, 0.94, 0.0349, 5), dark, { at: [s * 0.335, 0.1765, -0.13], rot: [-Math.PI / 2, 0, 0], shadow: false });
    for (const z of [-0.66, 0.6]) put(g, cyl(0.045, 0.05, 0.04, 16, true), dark, { at: [s * 0.335, 0.02, z] });
    put(g, cyl(0.041, 0.043, 0.016, 20), acc, { at: [s * 0.409, ROLL.y, ROLL.z], rot: [0, 0, (-s * Math.PI) / 2] });
  }
  // dash between the uprights, grip bar in front of it
  put(g, across([[-0.345, 0.878, 0.452, 0.1, 0.05, 0.024], [-0.27, 0.878, 0.445, 0.128, 0.052, 0.025], [0.27, 0.878, 0.445, 0.128, 0.052, 0.025], [0.345, 0.878, 0.452, 0.1, 0.05, 0.024]]), shell);
  const bar = new THREE.QuadraticBezierCurve3(v3([-0.35, 0.912, 0.3]), v3([0, 0.9, 0.236]), v3([0.35, 0.912, 0.3]));
  put(g, loft(Array.from({ length: 7 }, (_, i) => ringOn(bar.getPoint(i / 6), bar.getTangent(i / 6), Z.clone().negate(), 0.052, 0.052, 0.0252)), 2, false, false), dark);
  put(g, cyl(0.027, 0.03, 0.02, 12), dark, { at: [0, 0.908, 0.398] }); put(g, sph(0.023, 10, 4), acc, { at: [0, 0.918, 0.398], scale: [1, 0.72, 1] }); // stop button
  // console, turned towards the runner's face
  const con = new THREE.Group(), tilt = 0.5, n = new THREE.Vector3(0, Math.sin(tilt), -Math.cos(tilt)), u = new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt));
  con.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u.clone().cross(n), u, n)); con.position.set(0, 1.062, 0.506); g.add(con);
  put(con, pebble([[-0.022, 0.44, 0.23, 0.09], [-0.018, 0.466, 0.256, 0.095], [-0.006, 0.486, 0.276, 0.1], [0.015, 0.482, 0.272, 0.097], [0.02, 0.468, 0.258, 0.09], [0.018, 0.452, 0.242, 0.082]]), shell);
  put(con, pebble([[-0.056, 0.2, 0.06, 0.03], [-0.054, 0.27, 0.11, 0.05], [-0.047, 0.34, 0.16, 0.07], [-0.034, 0.39, 0.2, 0.085], [-0.018, 0.412, 0.214, 0.09]], 4, true, false), acc);
  put(g, across([[-0.1, 0.908, 0.464, 0.02, 0.03, 0.01], [-0.094, 0.908, 0.464, 0.046, 0.06, 0.022], [0.094, 0.908, 0.464, 0.046, 0.06, 0.022], [0.1, 0.908, 0.464, 0.02, 0.03, 0.01]]), dark);
  put(con, plate(0.085, 0.024, 0.0119, 4), shell, { at: [0, 0, -0.0572], rot: [0, Math.PI, 0], shadow: false });
  put(con, plate(0.455, 0.245, 0.083, 6), mat("screenOff", "gloss"), { at: [0, 0, 0.0195], shadow: false });
  const track = roundRect(0.2, 0.13, 0.0649, new THREE.Shape()) as THREE.Shape; track.holes.push(roundRect(0.168, 0.098, 0.0489, new THREE.Path()));
  put(con, new THREE.ShapeGeometry(track, 4), glow, { at: [-0.07, 0, 0.0215], shadow: false });
  [0.05, 0.085, 0.12].forEach((h, i) => put(con, plate(0.027, h, 0.0134, 2), glow, { at: [0.078 + i * 0.047, -0.06 + h / 2, 0.0215], shadow: false }));
  const dot = put(con, new THREE.CircleGeometry(0.02, 16), acc, { shadow: false, name: "mv-screen" });

  // small towel over the left handrail, two woven stripes above each hem
  put(g, towel(0.17, 0.02), acc);
  for (const [side, y] of [[1, 0.15], [1, 0.172], [-1, 0.1], [-1, 0.122]] as [number, number][]) put(g, towel(0.173, 0.0235, [side, y, y + 0.011]), shell, { shadow: false });

  mergeStatic(g);
  // belt marks: one instanced mesh that follows the belt over the rear roller and slips out of sight below
  const pitch = 0.2, count = 8, mark = plate(0.26, 0.017, 0.0084, 2), belt = new THREE.InstancedMesh(mark, mat("stone"), count);
  belt.name = "mv-belt"; belt.receiveShadow = true; g.add(belt);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), top = 0.62, flat = top - ROLL.z, R = ROLL.r + 0.0015;
  const place = (run: number) => {
    for (let i = 0; i < count; i++) {
      const s = (((run + i * pitch) % (count * pitch)) + count * pitch) % (count * pitch), a = Math.min(Math.PI, Math.max(0, (s - flat) / ROLL.r));
      q.setFromAxisAngle(X, -Math.PI / 2 - a); M.compose(new THREE.Vector3(0, ROLL.y + R * Math.cos(a), (s < flat ? top - s : ROLL.z) - R * Math.sin(a)), q, one); belt.setMatrixAt(i, M);
    }
    belt.instanceMatrix.needsUpdate = true;
  };
  place(0); belt.computeBoundingBox(); belt.computeBoundingSphere();
  // turning mark on the roller caps
  const spoke = new THREE.CylinderGeometry(0.011, 0.011, 0.836, 10); spoke.rotateZ(Math.PI / 2); spoke.translate(0, 0.024, 0);
  const roller = put(g, spoke, shell, { at: [0, ROLL.y, ROLL.z], shadow: false, name: "mv-roller" });

  TREADMILL.hands.forEach((h, i) => { const o = new THREE.Object3D(); o.name = i ? "pt-hand-r" : "pt-hand-l"; o.position.set(...h); g.add(o); });

  let run = 0, last: number | undefined;
  const lap = (d: number): [number, number] => { // round the oval on the screen
    const a = 0.035, r = 0.057, L = 4 * a + 2 * Math.PI * r; let s = ((d % L) + L) % L;
    if (s < 2 * a) return [-a + s, r]; s -= 2 * a; if (s < Math.PI * r) return [a + r * Math.sin(s / r), r * Math.cos(s / r)]; s -= Math.PI * r;
    if (s < 2 * a) return [a - s, -r]; s -= 2 * a; return [-a - r * Math.sin(s / r), -r * Math.cos(s / r)];
  };
  const animate = (k: number, t: number) => {
    run += k * RUN.speed * Math.min(0.1, Math.max(0, t - (last ?? t))); last = t; place(run); roller.rotation.x = -run / ROLL.r;
    const [x, y] = lap(run * 0.06); dot.position.set(-0.07 + x, y, 0.0235); 
  };
  animate(0, 0); last = undefined;
  return piece("treadmill", g, { label: "跑步機", footprint: [...TREADMILL.footprint], height: TREADMILL.height, anchors: [{ name: "use", at: [...TREADMILL.at], facing: 0, pose: "stand", approach: [0, -1.3] }] }, animate);
}
