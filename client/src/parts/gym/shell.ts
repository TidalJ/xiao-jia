/* The gym's building: floor with its zones, low walls with glass, the full back wall with window and stripes.
   Origin = centre of the floor, floor top at y = 0, entrance in the middle of the front (+Z). */
import * as THREE from "three";
import { SIZE, cyl, lathe, mat, mergeStatic, piece, put, rbox, sph, type ColorName, type Piece } from "../shared/kit";

export const HALL = { w: 13.2, d: 12.8, wall: 0.2, /** middle of the entrance */ doorX: -0.95, doorW: 2.2 } as const;
const X = HALL.w / 2, Z = HALL.d / 2, T = HALL.wall;
type P2 = [number, number];

/** rounded outline through points, in the floor plan (x, z) */
function plan(pts: P2[], r: number): THREE.Shape {
  const s = new THREE.Shape(), n = pts.length, v = (i: number) => new THREE.Vector2(pts[((i % n) + n) % n]![0], -pts[((i % n) + n) % n]![1]);
  for (let i = 0; i < n; i++) {
    const c = v(i), a = v(i - 1).sub(c), b = v(i + 1).sub(c), q = Math.min(r, a.length() / 2.01, b.length() / 2.01);
    const p = c.clone().add(a.setLength(q)), e = c.clone().add(b.setLength(q));
    if (i) s.lineTo(p.x, p.y); else s.moveTo(p.x, p.y); s.quadraticCurveTo(c.x, c.y, e.x, e.y);
  }
  s.closePath(); return s;
}
/** flat coloured area lying in the floor; `up` = its height */
function area(g: THREE.Object3D, pts: P2[], r: number, color: ColorName, up = 0, finish: "matte" | "satin" = "matte") {
  const m = put(g, new THREE.ShapeGeometry(plan(pts, r), 8), mat(color, finish), { rot: [-Math.PI / 2, 0, 0], at: [0, up, 0], shadow: false }); return m;
}
const rect = (x: number, z: number, w: number, d: number): P2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];

/** Zones, for the lead and for place.ts: centre x, z, width, depth */
export const ZONES = {
  cardio: { x: -5.0, z: -3.05, w: 2.95, d: 6.4 }, weights: { x: 2.95, z: -4.4, w: 7.0, d: 3.75 }, yoga: { x: 3.55, z: 3.1, w: 5.8, d: 6.3 },
} as const;
/** the spin row: middle, turn, distance between bikes; its floor is a rounded rectangle turned the same way */
export const SPIN = { x: -4.1, z: 3.6, ry: 0.95, pitch: 1.5, w: 5.7, d: 1.85 } as const;
const SPIN_AREA: P2[] = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as P2[]).map(([a, b]) => { const u = (a * SPIN.w) / 2, v = (b * SPIN.d) / 2, c = Math.cos(SPIN.ry), s = Math.sin(SPIN.ry); return [SPIN.x + u * c + v * s, SPIN.z - u * s + v * c]; });

export function buildFloor(): Piece {
  const g = new THREE.Group();
  const base = new THREE.ExtrudeGeometry(plan(rect(0, 0, HALL.w + T * 2 + 0.3, HALL.d + T * 2 + 0.3), 0.3), { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 6 });
  put(g, base, mat("sand"), { rot: [-Math.PI / 2, 0, 0], at: [0, -0.19, 0] });
  area(g, rect(0, 0, HALL.w, HALL.d), 0.02, "linen", 0.003);
  const z = ZONES;
  // cardio and spin: one soft blue; weights: rubber; yoga: warm wood with fine joints
  for (const [c, pts, r] of [["sky", rect(z.cardio.x, z.cardio.z, z.cardio.w, z.cardio.d), 0.35], ["sky", SPIN_AREA, 0.6], ["stone", rect(z.weights.x, z.weights.z, z.weights.w, z.weights.d), 0.35]] as const) area(g, pts, r, c, 0.007);
  area(g, rect(z.yoga.x, z.yoga.z, z.yoga.w + 0.14, z.yoga.d + 0.14), 0.4, "cream", 0.008);
  area(g, rect(z.yoga.x, z.yoga.z, z.yoga.w, z.yoga.d), 0.35, "oak", 0.012, "satin");
  const n = 12, step = z.yoga.d / n;
  for (let i = 1; i < n; i++) put(g, new THREE.PlaneGeometry(z.yoga.w - (i === 1 || i === n - 1 ? 0.16 : 0), 0.014), mat("honey"), { rot: [-Math.PI / 2, 0, 0], at: [z.yoga.x, 0.0135, z.yoga.z - z.yoga.d / 2 + i * step], shadow: false });
  // short joints, offset from row to row
  for (let i = 0; i < n; i++) for (const k of [0.26, 0.72]) { const x = z.yoga.x - z.yoga.w / 2 + (((k + i * 0.37) % 1) * 0.86 + 0.07) * z.yoga.w; put(g, new THREE.PlaneGeometry(0.014, step), mat("honey"), { rot: [-Math.PI / 2, 0, 0], at: [x, 0.0135, z.yoga.z - z.yoga.d / 2 + (i + 0.5) * step], shadow: false }); }
  for (const [dx, c] of [[-0.16, "apricot"], [0, "denim"]] as const) put(g, new THREE.PlaneGeometry(0.1, HALL.d), mat(c, "satin"), { rot: [-Math.PI / 2, 0, 0], at: [HALL.doorX + dx, 0.006, 0], shadow: false });
  // a doormat with round corners and a sewn edge
  const mz = Z - 0.62, matAt = (w: number, d: number, r: number, h: number, c: ColorName) => put(g, new THREE.ExtrudeGeometry(plan(rect(0, 0, w, d), r), { depth: h, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, curveSegments: 7 }), mat(c, "fabric"), { rot: [-Math.PI / 2, 0, 0], at: [HALL.doorX, 0.006, mz], shadow: false });
  matAt(1.72, 0.84, 0.2, 0.012, "denim"); matAt(1.5, 0.62, 0.12, 0.018, "sky"); for (const x of [-0.42, 0, 0.42]) put(g, rbox(0.2, 0.012, 0.36, 0.005, 1), mat("cream", "fabric"), { at: [HALL.doorX + x, 0.03, mz], rot: [0, 0.6, 0], shadow: false });
  mergeStatic(g);
  return piece("gym-floor", g, { footprint: [0, 0], height: 0, anchors: [] });
}

/** what the mirror shows of the floor: the same colours, layers further apart so that they stay cleanly sorted */
export function mirrorFloor(): THREE.Group {
  const g = new THREE.Group(), w = ZONES.weights;
  area(g, rect(0, 0, HALL.w, HALL.d), 0.02, "linen", -0.06); area(g, rect(w.x, w.z, w.w, w.d), 0.35, "stone", 0); return g;
}
const wallMat = () => mat("cream", "satin");
/** low wall, lower part solid, upper part glass with slim posts */
function glassWall(g: THREE.Object3D, len: number, at: [number, number, number], ry: number, posts: number) {
  const o = new THREE.Group(); o.position.set(...at); o.rotation.y = ry; g.add(o); const low = 0.42, H = SIZE.wallCutH;
  put(o, rbox(len, low, T, 0.05), wallMat(), { at: [0, low / 2, 0] });
  put(o, rbox(len, 0.06, T * 0.62, 0.025), mat("oak", "satin"), { at: [0, H - 0.03, 0] });
  for (let i = 0; i <= posts; i++) put(o, rbox(0.06, H - low, 0.08, 0.022, 1), mat("oak", "satin"), { at: [-len / 2 + 0.04 + ((len - 0.08) * i) / posts, (H + low) / 2 - 0.02, 0] });
  const gl = put(o, new THREE.PlaneGeometry(len - 0.06, H - low - 0.04), mat("glass", "glass"), { at: [0, (H + low) / 2 - 0.02, 0], shadow: false }); gl.receiveShadow = false;
}
/** ribbon on the wall that follows a bent line, thickness 0.012 */
function ribbon(g: THREE.Object3D, pts: P2[], w: number, color: ColorName, z: number, bend = 0.4) {
  const V = pts.map((p) => new THREE.Vector2(...p)), line: THREE.Vector2[] = [V[0]!];
  for (let i = 1; i < V.length - 1; i++) { const c = V[i]!, a = V[i - 1]!.clone().sub(c), b = V[i + 1]!.clone().sub(c), q = Math.min(bend, a.length() / 2, b.length() / 2), p = c.clone().add(a.setLength(q)), e = c.clone().add(b.setLength(q)); for (let k = 0; k <= 8; k++) { const u = k / 8; line.push(p.clone().multiplyScalar((1 - u) ** 2).addScaledVector(c, 2 * u * (1 - u)).addScaledVector(e, u * u)); } }
  line.push(V[V.length - 1]!);
  const L: THREE.Vector2[] = [], R: THREE.Vector2[] = [];
  line.forEach((p, i) => { const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!, d = b.clone().sub(a).normalize(), n = new THREE.Vector2(-d.y, d.x).multiplyScalar(w / 2); L.push(p.clone().add(n)); R.push(p.clone().sub(n)); });
  const s = new THREE.Shape([...L, ...R.reverse()]);
  put(g, new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), mat(color, "satin"), { at: [0, 0, z], shadow: false });
}
/** Window with a quiet view: sky, sun, two hills; children "mv-day" and "mv-night" swap. Origin at the middle of its lower edge, back at z = 0. */
export function buildWindow(w = 2.5, h = 1.15): Piece {
  const g = new THREE.Group(), f = 0.09, oak = mat("oak", "satin");
  const view = (name: string, night: boolean) => {
    const v = new THREE.Group(); v.name = name; v.visible = !night; g.add(v);
    const flat = (geo: THREE.BufferGeometry, c: ColorName, x: number, y: number, z: number, sx = 1, sy = 1) => put(v, geo, mat(c), { at: [x, y, z], scale: [sx, sy, 1], shadow: false });
    flat(new THREE.PlaneGeometry(w, h), night ? "ink" : "glowCool", 0, h / 2, 0.006);
    const hill = (pts: P2[], c: ColorName, z: number) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, pts[0]![1]); s.splineThru(pts.slice(1).map((p) => new THREE.Vector2(...p))); s.lineTo(w / 2, 0); s.closePath(); flat(new THREE.ShapeGeometry(s, 10), c, 0, 0, z); };
    flat(new THREE.CircleGeometry(night ? 0.11 : 0.13, 24), night ? "cream" : "butter", w * 0.27, h * 0.74, 0.009);
    if (night) { flat(new THREE.CircleGeometry(0.1, 24), "ink", w * 0.27 - 0.05, h * 0.74 + 0.03, 0.011); for (const [x, y, r] of [[-0.42, 0.86, 1], [-0.3, 0.68, 0.7], [-0.12, 0.8, 1.1], [0.03, 0.66, 0.7], [0.1, 0.9, 0.9], [0.42, 0.88, 0.8], [-0.22, 0.92, 0.6]] as const) flat(new THREE.CircleGeometry(0.014 * r, 8), "butter", x * w, y * h, 0.009); }
    else for (const [x, y, s] of [[-w * 0.24, h * 0.76, 1], [w * 0.05, h * 0.62, 0.7]] as const) for (const [dx, dy, r] of [[-0.13, 0, 0.07], [0, 0.03, 0.1], [0.13, 0, 0.075]] as const) flat(new THREE.CircleGeometry(r * s, 16), "porcelain", x + dx * s, y + dy * s, 0.011, 1.25, 0.8);
    hill([[-w / 2, h * 0.34], [-w * 0.2, h * 0.5], [w * 0.14, h * 0.33], [w / 2, h * 0.46]], night ? "charcoal" : "sage", 0.013); hill([[-w / 2, h * 0.2], [-w * 0.05, h * 0.16], [w * 0.28, h * 0.29], [w / 2, h * 0.2]], night ? "leafDark" : "leaf", 0.016);
  };
  view("mv-day", false); view("mv-night", true);
  for (const s of [-1, 1]) put(g, rbox(f, h + f * 2, 0.1, 0.03), oak, { at: [s * (w / 2 + f / 2), h / 2, 0.05] });
  put(g, rbox(w + f * 2, f, 0.1, 0.03), oak, { at: [0, h + f / 2, 0.05] }); put(g, rbox(w + f * 2 + 0.16, f * 0.9, 0.2, 0.03), oak, { at: [0, -f / 2, 0.1] });
  for (const x of [-w / 6, w / 6]) put(g, rbox(0.045, h, 0.06, 0.018, 1), oak, { at: [x, h / 2, 0.035] });
  mergeStatic(g);
  return piece("gym-window", g, { footprint: [0, 0], height: h, anchors: [], mount: "wall" });
}

/** All walls. `night` parts (light strips) are children named "mv-night". */
export function buildWalls(): Piece {
  const g = new THREE.Group(), H = SIZE.wallFullH, zb = -Z - T / 2;
  // back wall, full height, with a plinth and a rounded top
  put(g, rbox(HALL.w + T * 2, H, T, 0.07, 3), wallMat(), { at: [0, H / 2, zb] });
  put(g, rbox(HALL.w - 0.02, 0.12, 0.04, 0.018, 1), mat("oak", "satin"), { at: [0, 0.06, -Z + 0.012] });
  // two running-track stripes: along the back wall, down to the floor and out of the door
  const zs = -Z + 0.002, sx = HALL.doorX;
  ribbon(g, [[-X + 0.02, 0.36], [sx - 0.16, 0.36], [sx - 0.16, 0]], 0.1, "apricot", zs, 0.3); ribbon(g, [[-X + 0.02, 0.52], [sx, 0.52], [sx, 0]], 0.1, "denim", zs, 0.45);
  // sides: glass on the left, where the runners look out, solid on the right, where things stand
  const L = HALL.d + T;
  glassWall(g, L, [-X - T / 2, 0, 0.0], Math.PI / 2, 5);
  put(g, rbox(T, SIZE.wallCutH, L, 0.07, 3), wallMat(), { at: [X + T / 2, SIZE.wallCutH / 2, 0] });
  put(g, rbox(0.04, 0.12, HALL.d - 0.02, 0.018, 1), mat("oak", "satin"), { at: [X - 0.012, 0.06, 0] });
  // front: glass on both sides of a wide opening
  for (const s of [-1, 1]) {
    const e = HALL.doorX + (s * HALL.doorW) / 2, o = s * (X + T), fl = Math.abs(o - e);
    glassWall(g, fl, [(e + o) / 2, 0, Z + T / 2], 0, Math.round(fl / 2));
    // door posts like the ends of a barbell: slim bar, two weight discs on top
    const pz = Z + T / 2, H = SIZE.wallCutH, px = e - s * 0.12; put(g, cyl(0.07, 0.07, H + 0.06, 18), mat("cream", "satin"), { at: [px, H / 2 + 0.03, pz] }); put(g, lathe([[0, 0], [0.13, 0], [0.145, 0.015], [0.145, 0.05], [0.13, 0.065], [0, 0.065]], 28), mat("charcoal", "satin"), { at: [px, 0, pz] });
    const disc = (r: number, h: number) => lathe([[0.05, 0], [r - 0.02, 0], [r, 0.02], [r, h - 0.02], [r - 0.02, h], [0.05, h]], 28);
    put(g, disc(0.16, 0.085), mat("denim", "satin"), { at: [px, H + 0.05, pz] }); put(g, disc(0.125, 0.075), mat("apricot", "satin"), { at: [px, H + 0.142, pz] }); put(g, cyl(0.05, 0.05, 0.27, 16), mat("steel", "metal"), { at: [px, H + 0.14, pz] }); put(g, sph(0.05, 14, 6), mat("steel", "metal"), { at: [px, H + 0.275, pz], scale: [1, 0.5, 1] });
  }
  mergeStatic(g);
  const n = new THREE.Group(); n.name = "mv-night"; n.visible = false; g.add(n);
  put(n, rbox(HALL.w - 0.3, 0.03, 0.03, 0.012, 1), mat("glowWarm", "glow"), { at: [0, H - 0.05, -Z + 0.02], shadow: false });
  return piece("gym-walls", g, { footprint: [0, 0], height: H, anchors: [] });
}
