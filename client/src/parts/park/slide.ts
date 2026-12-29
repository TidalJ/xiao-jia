/* Slide with a small play tower. Origin: floor centre of the footprint. Steps at the back (-Z), chute towards +Z.
   Tower, steps and chute are one merged body; the only moving things are the two rider mounts. */
import * as THREE from "three";
import { cyl, lathe, mat, mergeStatic, piece, put, sph, torus, type ColorName, type Piece } from "../shared/kit";
import { mount } from "./types";

type V3 = [number, number, number];
const ROOF: ColorName = "apricot", CHUTE: ColorName = "sky";
export const DECK = 1.0;                       // platform surface
export const Z_BACK = -1.15, Z_FRONT = -0.05;  // platform edges
const PX = 0.56, PZ0 = -1.09, PZ1 = -0.11, ZC = (PZ0 + PZ1) / 2; // post centres
export const END_Z = 2.03, END_Y = 0.2;        // chute run-out
export const STEP = 0.2, GOING = 0.2;

/* ---------- small geometry helpers ---------- */
/** Round bar between two points. caps: closes the ends where they show. */
function bar(g: THREE.Object3D, a: V3, b: V3, r: number, m: THREE.Material, seg = 8, caps = false) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const o = put(g, cyl(r, r, L, seg, !caps), m, { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] });
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
}
/** Round tube through points; its ends sit inside something else. */
function pipe(g: THREE.Object3D, pts: V3[], r: number, m: THREE.Material, seg = 12, rs = 7) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "centripetal");
  return put(g, new THREE.TubeGeometry(c, seg, r, rs, false), m);
}
/** Board with rounded long edges, running along x or z. Cheap: the two cut ends stay flat. */
function board(g: THREE.Object3D, along: "x" | "z", len: number, h: number, w: number, r: number, m: THREE.Material, at: V3) {
  const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r, pts: THREE.Vector2[] = [];
  for (const [cx, cy, q] of [[a, b, 0], [-a, b, 1], [-a, -b, 2], [a, -b, 3]] as const) for (const e of [0, 1]) { const t = (q + e) * Math.PI / 2; pts.push(new THREE.Vector2(cx + Math.cos(t) * r, cy + Math.sin(t) * r)); }
  s.setFromPoints(pts);
  const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }); geo.translate(0, 0, -len / 2);
  if (along === "x") geo.rotateY(Math.PI / 2);
  return put(g, geo, m, { at });
}
/** Outline in the Z/Y plane (first = z, second = y), thick along x, centred at x. Bevelled edges when bevel > 0. */
function plate(g: THREE.Object3D, pts: [number, number][], x: number, thick: number, m: THREE.Material, bevel = 0.012, hole?: [number, number][]) {
  const v = (q: [number, number][]) => q.map(([a, b]) => new THREE.Vector2(a, b)), shape = new THREE.Shape(v(pts));
  if (hole) shape.holes.push(new THREE.Path(v(hole)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1 });
  geo.translate(0, 0, -(thick - bevel * 2) / 2);
  geo.rotateY(-Math.PI / 2); // shape x -> z, extrusion -> -x
  return put(g, geo, m, { at: [x, 0, 0] });
}
const arc = (cz: number, cy: number, r: number, from: number, to: number, n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = (from + ((to - from) * i) / n) * Math.PI; return [cz + Math.cos(a) * r, cy + Math.sin(a) * r]; });

/* ---------- the chute curve, shared by the mesh and the riders ---------- */
const bez = (t: number, a: number, b: number, c: number, d: number) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };
const LUT: { z: number; y: number; s: number }[] = [];
for (let i = 0, s = 0; i <= 120; i++) {
  const t = i / 120, z = bez(t, Z_FRONT, 0.62, 0.78, END_Z), y = bez(t, DECK, DECK + 0.01, END_Y, END_Y), p = LUT[i - 1];
  if (p) s += Math.hypot(z - p.z, y - p.y);
  LUT.push({ z, y, s });
}
export const LEN = LUT[120]!.s;
/** Point on the sliding surface at 0..1 of its length, with the downhill angle. */
export function chuteAt(f: number): { z: number; y: number; slope: number } {
  const s = THREE.MathUtils.clamp(f, 0, 1) * LEN;
  let i = LUT.findIndex((p) => p.s >= s); if (i < 1) i = 1;
  const a = LUT[i - 1]!, b = LUT[i]!, q = (s - a.s) / (b.s - a.s);
  const a0 = LUT[Math.max(0, i - 3)]!, b0 = LUT[Math.min(120, i + 2)]!;
  return { z: a.z + (b.z - a.z) * q, y: a.y + (b.y - a.y) * q, slope: Math.atan2(a0.y - b0.y, b0.z - a0.z) };
}

/** Cross-section, right half, from the middle of the floor over the rolled lip to the middle of the underside. H = lip height. */
function section(H: number): [number, number][] {
  const r = 0.036 * Math.min(1, 0.25 + H / 0.12);
  const lip: [number, number][] = [];
  for (let i = 0; i <= 5; i++) { const a = Math.PI - (i / 5) * Math.PI * 1.3; lip.push([0.356 + r + Math.cos(a) * r, H + Math.sin(a) * r]); }
  return [[0, 0], [0.24, 0.003], [0.312, 0.026], [0.348, Math.min(0.075, H * 0.75)], ...lip, [0.35 + r, Math.min(0.06, H * 0.5)], [0.345, -0.018], [0.25, -0.045], [0, -0.045]];
}
function chuteGeometry(): THREE.BufferGeometry {
  // stations along the chute: finer where it bends, then a soft nose that rolls down at the end
  const st: { z: number; y: number; a: number; H: number }[] = [];
  const N = 15;
  for (let i = 0; i <= N; i++) {
    const q = i / N, f = q * (0.72 + 0.28 * q), p = chuteAt(f); // closer together at the top, where the sides sweep down
    const H = 0.15 + 0.17 * (1 - THREE.MathUtils.smoothstep(f, 0.02, 0.32)) - 0.12 * THREE.MathUtils.smoothstep(f, 0.76, 1.02);
    st.push({ z: p.z, y: p.y, a: p.slope, H });
  }
  st.push({ z: END_Z + 0.045, y: END_Y - 0.012, a: 0.5, H: 0.012 }, { z: END_Z + 0.072, y: END_Y - 0.045, a: 1.15, H: 0.002 });
  const half = section(0.15).length, ring = half * 2 - 2;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  st.forEach((q, i) => {
    const h = section(q.H), pts = [...h, ...h.slice(1, -1).reverse().map(([x, n]) => [-x, n] as [number, number])];
    const cs = Math.cos(q.a), sn = Math.sin(q.a);
    pts.forEach(([x, n], j) => {
      const a = pts[(j + ring - 1) % ring]!, b = pts[(j + 1) % ring]!;
      const tx = b[0] - a[0], tn = b[1] - a[1], l = Math.hypot(tx, tn) || 1, nx = -tn / l, nn = tx / l; // outward for this winding
      pos.push(x, q.y + n * cs, q.z + n * sn); nor.push(nx, nn * cs, nn * sn); uv.push(j / ring, i / st.length);
    });
    if (i) for (let j = 0; j < ring; j++) { const a = (i - 1) * ring + j, b = (i - 1) * ring + ((j + 1) % ring), c = a + ring, d = b + ring; idx.push(a, c, b, b, c, d); }
  });
  // flat caps at both ends
  for (const [i, dir] of [[0, -1], [st.length - 1, 1]] as const) {
    const q = st[i]!, h = section(q.H), poly = [...h, ...h.slice(1, -1).reverse().map(([x, n]) => [-x, n] as [number, number])].map(([x, n]) => new THREE.Vector2(x, n));
    const base = pos.length / 3;
    for (let j = 0; j < ring; j++) { const k = (i * ring + j) * 3; pos.push(pos[k]!, pos[k + 1]!, pos[k + 2]!); nor.push(0, -Math.sin(q.a) * dir, Math.cos(q.a) * dir); uv.push(0, 0); }
    const cw = THREE.ShapeUtils.isClockWise(poly);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(poly, [])) { const flip = (dir > 0) === cw; idx.push(base + a!, base + (flip ? c! : b!), base + (flip ? b! : c!)); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/* ---------- roof ---------- */
const EAVE = 0.78, EAVE_Y = 2.68, RIDGE_Y = 3.27;
/** Roof line from ridge (0) to eave (1): a slightly bell-shaped slope. */
const roofAt = (f: number): [number, number] => [EAVE * f, RIDGE_Y - (RIDGE_Y - EAVE_Y) * (1.24 * f - 0.24 * f * f)];
/** One row of round tiles in one piece: hangs down along -Y, `th` thick towards +Z, no hidden back. */
function scallops(width: number, n: number, len: number, shift: number, th = 0.034): THREE.BufferGeometry {
  const w = width / n, r = w / 2, low = -(len - r), pts: [number, number][] = [[-width / 2, 0]], K = 5, out: [number, number][] = [];
  for (let i = shift ? -1 : 0; i < n; i++) for (let j = i === (shift ? -1 : 0) ? 0 : 1; j <= K; j++) { const a = Math.PI + (j / K) * Math.PI; out.push([-width / 2 + w * (i + 0.5 + shift) + Math.cos(a) * r, low + Math.sin(a) * r]); }
  for (const [x, y] of out) if (Math.abs(x) <= width / 2 + 1e-6) pts.push([x, y]);
  if (shift) { pts.splice(1, 0, [-width / 2, low - r]); pts.push([width / 2, low - r]); }
  pts.push([width / 2, 0]);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], P = pts.map(([x, y]) => new THREE.Vector2(x, y));
  for (const f of THREE.ShapeUtils.triangulateShape(P, [])) { const t = f.map((i) => P[i!]!); if ((t[1]!.x - t[0]!.x) * (t[2]!.y - t[0]!.y) - (t[2]!.x - t[0]!.x) * (t[1]!.y - t[0]!.y) < 0) t.reverse(); for (const q of t) { pos.push(q.x, q.y, th); nor.push(0, 0, 1); uv.push(0, 0); } }
  for (let i = 0; i < P.length - 1; i++) { const a = P[i]!, b = P[i + 1]!, l = a.distanceTo(b) || 1, nx = (b.y - a.y) / l, ny = -(b.x - a.x) / l;
    for (const [q, z] of [[a, 0], [b, 0], [b, th], [a, 0], [b, th], [a, th]] as const) { pos.push(q.x, q.y, z); nor.push(nx, ny, 0); uv.push(0, 0); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
function buildRoof(g: THREE.Group) {
  const W = 1.32, tile = mat(ROOF, "satin"), cream = mat("cream", "satin"), rows = 4;
  for (const side of [1, -1]) for (let i = 0; i < rows; i++) {
    const [z0, y0] = roofAt(i / rows), [z1, y1] = roofAt((i + 1) / rows), a = Math.atan2(y0 - y1, z1 - z0);
    const holder = new THREE.Group(); holder.position.set(0, y0, ZC + side * z0); holder.rotation.y = side > 0 ? 0 : Math.PI; g.add(holder);
    // each row reaches over the next one and lifts a little at its lower edge
    put(holder, scallops(W, 5, Math.hypot(z1 - z0, y1 - y0) + (i === rows - 1 ? 0.06 : 0.16), i % 2 ? 0.5 : 0), i % 2 ? tile : cream, { at: [0, 0.004, 0], rot: [-(Math.PI / 2 - a) - 0.1, 0, 0] });
  }
  // cream gable boards that follow the roof line, and the lining under the tiles
  const line = (K: number, k: number, dy: number) => Array.from({ length: K * 2 + 1 }, (_, j) => { const i = j - K, [z, y] = roofAt(Math.abs(i) / K); return [ZC + Math.sign(i) * z * k, y + dy] as [number, number]; });
  for (const x of [-1, 1]) plate(g, [...line(5, 1.03, 0.058), ...line(5, 1.0, -0.075).reverse()], x * (W / 2 + 0.012), 0.05, cream, 0.012);
  plate(g, [...line(4, 0.96, -0.006), ...line(4, 0.95, -0.045).reverse()], 0, W - 0.13, cream, 0);
  bar(g, [-W / 2 - 0.05, RIDGE_Y + 0.03, ZC], [W / 2 + 0.05, RIDGE_Y + 0.03, ZC], 0.058, tile, 10, true);
  for (const x of [-1, 1]) put(g, sph(0.052, 8, 5), mat("brass", "metal"), { at: [x * (W / 2 + 0.07), RIDGE_Y + 0.03, ZC] });
}

/* ---------- tower and steps ---------- */
function buildTower(g: THREE.Group) {
  const oak = mat("oak", "satin"), honey = mat("honey", "satin"), cream = mat("cream", "satin"), brass = mat("brass", "metal");
  for (const x of [-PX, PX]) for (const z of [PZ0, PZ1]) {
    bar(g, [x, 0.02, z], [x, 2.83, z], 0.056, honey, 12);
    put(g, lathe([[0.076, 0], [0.076, 0.11], [0.06, 0.135]], 12), cream, { at: [x, 0, z] });
  }
  // deck: rim beams with five planks on top
  for (const z of [PZ0, PZ1]) board(g, "x", PX * 2, 0.13, 0.075, 0.025, honey, [0, DECK - 0.115, z]);
  for (const x of [-PX, PX]) board(g, "z", PZ1 - PZ0, 0.13, 0.075, 0.025, honey, [x, DECK - 0.115, ZC]);
  const pw = (Z_FRONT - Z_BACK) / 5;
  for (let i = 0; i < 5; i++) board(g, "x", i === 0 || i === 4 ? 1.0 : 1.2, 0.05, pw - 0.014, 0.014, oak, [0, DECK - 0.025, Z_BACK + pw * (i + 0.5)]);
  // curved braces under the deck, on the two long sides
  for (const x of [-PX, PX]) for (const e of [-1, 1]) { const z = e < 0 ? PZ0 : PZ1; pipe(g, [[x, 0.46, z], [x, 0.7, z - e * 0.08], [x, 0.87, z - e * 0.28]], 0.032, honey, 4, 6); }
  // roof beams along the gable ends
  for (const x of [-PX, PX]) board(g, "z", PZ1 - PZ0 + 0.1, 0.085, 0.06, 0.02, honey, [x, 2.69, ZC]);
  // right side: balusters under a round rail
  const rail = DECK + 0.6;
  bar(g, [PX, rail, PZ0], [PX, rail, PZ1], 0.036, honey, 9);
  bar(g, [PX, DECK + 0.1, PZ0], [PX, DECK + 0.1, PZ1], 0.024, honey, 7);
  for (let i = 1; i < 6; i++) bar(g, [PX, DECK + 0.1, PZ0 + (PZ1 - PZ0) * (i / 6)], [PX, rail, PZ0 + (PZ1 - PZ0) * (i / 6)], 0.024, cream, 7);
  // left side: cream panel with a round window
  const pz = 0.43, y0 = DECK + 0.05, y1 = DECK + 0.63, wy = DECK + 0.35;
  plate(g, [...arc(ZC - pz + 0.08, y0 + 0.08, 0.08, 1, 1.5, 3), ...arc(ZC + pz - 0.08, y0 + 0.08, 0.08, 1.5, 2, 3), ...arc(ZC + pz - 0.2, y1 - 0.2, 0.2, 0, 0.5, 4), ...arc(ZC - pz + 0.2, y1 - 0.2, 0.2, 0.5, 1, 4)], -PX, 0.055, cream, 0.014, arc(ZC, wy, 0.162, 0, 1.875, 15));
  put(g, torus(0.162, 0.03, 5, 16), brass, { at: [-PX, wy, ZC], rot: [0, Math.PI / 2, 0] });

  // steps: four treads between two rounded stringers, the deck is the fifth
  const treadZ = (i: number) => Z_BACK - (5 - i) * GOING + GOING / 2; // i = 1..4
  const SX = 0.42, zf = Z_BACK - 0.02, zb = treadZ(1) - 0.13;
  const str: [number, number][] = [[zb + 0.03, 0], [zb, 0.05], [zb, 0.14], [zb + 0.05, 0.25], [zf - 0.03, 0.985], [zf, 0.97], [zf, 0.7], [zb + 0.27, 0]];
  for (const x of [-SX, SX]) {
    plate(g, str.slice().reverse(), x, 0.06, honey, 0.014);
    // handrail: a short round newel, one thin post, a bent rail with a brass grip
    const nz = treadZ(1) - 0.04;
    bar(g, [x, 0, nz], [x, 0.9, nz], 0.036, honey, 9);
    bar(g, [x, 0.55, treadZ(3)], [x, 1.33, treadZ(3)], 0.024, cream, 7);
    pipe(g, [[x, 0.85, nz - 0.08], [x, 0.94, nz + 0.02], [x, 1.33, treadZ(3)], [x * 1.12, 1.71, PZ0 - 0.1], [x * 1.3, 1.75, PZ0]], 0.034, honey, 9, 7);
    put(g, sph(0.052, 8, 5), brass, { at: [x, 0.85, nz - 0.085] });
  }
  for (let i = 1; i <= 4; i++) board(g, "x", SX * 2 - 0.03, 0.05, 0.215, 0.02, oak, [0, STEP * i - 0.025, treadZ(i)]);
  return treadZ;
}

function buildChute(g: THREE.Group) {
  const honey = mat("honey", "satin");
  put(g, chuteGeometry(), mat(CHUTE, "satin"));
  // two trestles: legs splay out a little, a round bar carries the chute
  for (const f of [0.36, 0.74]) {
    const p = chuteAt(f), y = p.y - 0.078 / Math.cos(p.slope), w = 0.29;
    for (const x of [-1, 1]) bar(g, [x * (w + 0.1), 0, p.z], [x * w, y, p.z], 0.036, honey, 9);
    bar(g, [-w - 0.015, y, p.z], [w + 0.015, y, p.z], 0.036, honey, 9, true);
  }
}

/* ---------- riders ---------- */
export interface RideState { at: V3; facing: number; pitch: number; pose: "stand" | "sit" }
const ROUND = 9, RIDE = 5.9;                         // seconds: whole round, and the part from the first step to the exit
const TOP_SIT = -0.14, STAND_B = -0.84;              // hips of the seated rider, feet of the waiting one
const FOOT: [number, number] = [0, -2.42], EXIT: [number, number] = [0, 2.46];
const ease = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);
const T_TOP = 3.2, T_WAIT = 2.35;                    // ride seconds at which a rider is on the "slide-a" / "slide-b" anchor

function rideAt(sec: number, treadZ: (i: number) => number): RideState {
  const t = THREE.MathUtils.clamp(sec, 0, RIDE);
  const S = (z: number, y: number, pose: "stand" | "sit", pitch = 0): RideState => ({ at: [0, y, z], facing: 0, pitch, pose });
  // 0.0 to 2.0: foot of the steps, four treads, deck. Up first, then forward, so no foot passes through a tread
  if (t < 2.0) {
    const n = Math.min(4, Math.floor(t / 0.4)), q = t / 0.4 - n;
    const z = (i: number) => (i === 0 ? FOOT[1] : i === 5 ? Z_BACK + 0.1 : treadZ(i) - 0.035);
    return S(z(n) + (z(n + 1) - z(n)) * ease(0.35, 1, q), STEP * n + STEP * ease(0, 0.6, q), "stand");
  }
  if (t < T_WAIT) return S(THREE.MathUtils.lerp(Z_BACK + 0.1, STAND_B, ease(2.0, T_WAIT, t)), DECK, "stand");
  if (t < 2.75) return S(THREE.MathUtils.lerp(STAND_B, -0.5, ease(T_WAIT, 2.75, t)), DECK, "stand");
  if (t < 3.45) return S(THREE.MathUtils.lerp(-0.5, TOP_SIT, ease(2.75, T_TOP, t)), DECK, "sit");
  // 3.45 to 4.75: slide, gathering speed, braking on the run-out
  const f0 = 0, f1 = 0.93;
  if (t < 4.95) {
    const q = (t - 3.45) / 1.5, m = q < 0.62 ? 0.72 * (q / 0.62) ** 2 : 0.72 + 0.28 * (1 - (1 - (q - 0.62) / 0.38) ** 2.2);
    const lead = Z_FRONT - TOP_SIT, d = m * (lead + (f1 - f0) * LEN); // first the flat bit of deck, then the chute
    if (d < lead) return S(TOP_SIT + d, DECK, "sit");
    const f = (d - lead) / LEN, p = chuteAt(f), feet = chuteAt(f + 0.47 / LEN);
    // the outstretched legs lie along the chute; where it flattens ahead, they follow the flatter part
    return S(p.z, p.y, "sit", Math.min(p.slope * 0.8, Math.atan2(p.y - feet.y, Math.max(0.2, feet.z - p.z)) * 0.9));
  }
  const e = chuteAt(f1);
  if (t < 5.3) return S(THREE.MathUtils.lerp(e.z, END_Z - 0.06, ease(5.05, 5.3, t)), END_Y, "sit");
  // stands up on the run-out, one step down on to the ground
  return S(THREE.MathUtils.lerp(END_Z - 0.06, EXIT[1], ease(5.38, 5.75, t)), END_Y * (1 - ease(5.58, RIDE, t)), "stand");
}
/** The way back from the exit to the steps, along the +X side of the tower. */
const back = new THREE.CatmullRomCurve3([[0, EXIT[1]], [0.75, 2.42], [1.12, 1.8], [1.14, 0], [1.12, -1.8], [0.72, -2.52], [0, FOOT[1]]].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
function roundAt(sec: number, treadZ: (i: number) => number): RideState {
  const t = ((sec % ROUND) + ROUND) % ROUND;
  if (t <= RIDE) return rideAt(t, treadZ);
  const f = (t - RIDE) / (ROUND - RIDE), p = back.getPointAt(f), d = back.getTangentAt(f);
  // turns out of and back into the straight line softly
  const head = Math.atan2(d.x, d.z), turn = Math.min(1, f * 12), end = Math.max(0, 1 - (1 - f) * 12);
  return { at: [p.x, 0, p.z], facing: THREE.MathUtils.lerp(head * turn, head > 0 ? 0 : -0, end), pitch: 0, pose: "stand" };
}

export function buildSlide(): Piece {
  const root = new THREE.Group();
  buildRoof(root);
  const treadZ = buildTower(root);
  buildChute(root);
  mergeStatic(root);

  const a = mount(root, [0, DECK, TOP_SIT]), b = mount(root, [0, DECK, STAND_B]);
  const set = (m: THREE.Object3D, s: RideState) => {
    m.position.set(...s.at); m.rotation.set(s.pitch, s.facing, 0, "YXZ");
    m.userData.pose = s.pose; m.userData.legs = s.pose === "sit" ? "out" : ""; // legs stretched forward, never hanging through the chute
  };
  root.userData.mounts = { "slide-a": a, "slide-b": b };
  root.userData.ride = (u: number): RideState => rideAt(THREE.MathUtils.clamp(u, 0, 1) * RIDE, treadZ);
  root.userData.exit = EXIT;
  const rest = () => { set(a, rideAt(T_TOP, treadZ)); set(b, rideAt(T_WAIT, treadZ)); };
  rest();
  let t0 = 0;
  const p = piece("slide", root, {
    footprint: [1.5, 4.24], height: 3.36,
    anchors: [
      { name: "slide-a", at: [0, DECK, TOP_SIT], facing: 0, pose: "sit", approach: FOOT },
      { name: "slide-b", at: [0, DECK, STAND_B], facing: 0, pose: "stand", approach: FOOT },
    ],
  }, (k, t) => {
    if (k <= 0.001) { t0 = t; rest(); return; }
    // a goes first; b waits its turn on the deck and follows half a round later
    const run = t - t0;
    set(a, roundAt(T_TOP + run, treadZ));
    set(b, roundAt(Math.max(T_WAIT, T_TOP + run - ROUND / 2), treadZ));
  });
  return p;
}
