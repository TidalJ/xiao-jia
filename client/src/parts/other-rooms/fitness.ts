/* Fitness corner of the leisure room.
   buildYogaMats     two mats side by side (floor piece, footprint [0,0]); the far end is still a little rolled up
   buildDumbbellRack 啞鈴. parts.show("tuan" | "shu", visible) hides a pair while that person is training with it
   buildDumbbell     one dumbbell for a hand: origin at the middle of the handle, handle along X
   buildHoopStand    呼啦圈. parts.show(visible) hides the hoop while somebody spins it
   buildHoop         loose hoop in the XZ plane, origin in the centre, radius 0.40
   buildScale        體重秤. p.userData.display = mesh "mv-display" (own material, 0..1 UVs, 256:110) for the game's canvas.
                     buildScale("front") puts the read-out in front of the plate, where the person on it never hides it
   buildKettlebellSet, buildGymMirror */
import * as THREE from "three";
import { caps, cyl, mat, mergeStatic, piece, put, type ColorName, type Piece } from "../shared/kit";
import { disc, rprofile, rrect, slab, smooth, sweep, tube, warp, type P2, type P3 } from "./soft";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const HALF = Math.PI / 2;
const geom = (pos: number[], idx: number[], deg = 50) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  return smooth(g, deg);
};

/* ------------------------------------------------------------------ mats */
const MAT = { w: 1.12, d: 1.25, th: 0.02, r: 0.07 };
/** A mat seen from the side: flat from the front edge, then curling up at the far end. s = distance along the mat. */
function matPath(turn: number, r0: number, r1: number) {
  const curl = turn * (r0 + r1) / 2, flat = MAT.d - r0 * Math.min(1, turn), L = flat + curl, n = 240, tab: [number, number, number][] = [];
  let y = 0.001, z = MAT.d / 2, a = 0;
  for (let i = 0; i <= n; i++) {
    tab.push([y, z, a]);
    const ds = L / n, s = (i + 0.5) * ds;
    if (s > flat) { const u = (s - flat) / curl; a += ds / (r0 + (r1 - r0) * u); }
    y += Math.sin(a) * ds; z -= Math.cos(a) * ds;
  }
  /** point at x, distance s, height t above the underside */
  const at = (x: number, s: number, t: number) => { const q = (Math.min(L, Math.max(0, s)) / L) * n, i = Math.min(n - 1, Math.floor(q)), f = q - i, p = tab[i]!, k = tab[i + 1]!, A = p[2] + (k[2] - p[2]) * f; return V(x, p[0] + (k[0] - p[0]) * f + Math.cos(A) * t, p[1] + (k[1] - p[1]) * f + Math.sin(A) * t); };
  const rows = [0, 0.006, 0.02, 0.04, MAT.r];
  if (turn > 0) for (let i = 0; i <= 12; i++) rows.push(flat + (curl * i) / 12); else rows.push(L);
  for (const e of [0.006, 0.02, 0.04, MAT.r]) rows.push(L - e);
  return { L, at, rows: [...new Set(rows)].sort((p, q) => p - q) };
}
type MatPath = ReturnType<typeof matPath>;
const matHalf = (s: number, L: number) => { const e = Math.min(s, L - s), r = MAT.r; return MAT.w / 2 - (e >= r ? 0 : r - Math.sqrt(Math.max(0, r * r - (r - e) * (r - e)))); };
/** One layer of the mat between heights t0 and t1, with rounded corners. */
function matLayer(p: MatPath, t0: number, t1: number) {
  const pos: number[] = [], idx: number[] = [], add = (v: THREE.Vector3) => { pos.push(v.x, v.y, v.z); };
  p.rows.forEach((s) => { const h = matHalf(s, p.L); add(p.at(-h, s, t1)); add(p.at(h, s, t1)); add(p.at(-h, s, t0)); add(p.at(h, s, t0)); });
  const q = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d);
  for (let i = 0; i < p.rows.length - 1; i++) { const a = i * 4, b = a + 4; q(a, a + 1, b + 1, b); q(a + 2, b + 2, b + 3, a + 3); q(a + 2, a, b, b + 2); q(a + 1, a + 3, b + 3, b + 1); }
  const e = (p.rows.length - 1) * 4; q(0, 2, 3, 1); q(e, e + 1, e + 3, e + 2);
  return geom(pos, idx);
}
/** Printed line that follows the edge, also through the curl. */
function matLine(p: MatPath, inset: number, w: number) {
  const t = MAT.th + 0.0015, loop = (o: number): [number, number][] => {
    const X = MAT.w / 2 - o, r = 0.06 - (o - inset), a: [number, number][] = [], S = p.rows.filter((s) => s > inset + 0.08 && s < p.L - inset - 0.08);
    const arc = (cx: number, cs: number, f: number) => { for (let i = 0; i <= 4; i++) { const q = f + (i / 4) * HALF; a.push([cx + Math.cos(q) * r, cs + Math.sin(q) * r]); } };
    arc(-X + r, o + r, Math.PI); arc(X - r, o + r, -HALF); S.forEach((s) => a.push([X, s])); arc(X - r, p.L - o - r, 0); arc(-X + r, p.L - o - r, HALF); [...S].reverse().forEach((s) => a.push([-X, s]));
    return a;
  };
  const A = loop(inset), B = loop(inset + w), n = A.length, pos: number[] = [], idx: number[] = [];
  for (const l of [A, B]) for (const [x, s] of l) { const v = p.at(x, s, t); pos.push(v.x, v.y, v.z); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, j, n + j, i, n + j, n + i); }
  return geom(pos, idx);
}

export function buildYogaMats(): Piece {
  const g = new THREE.Group(), top = mat("lilac"), under = mat("linen");
  ([[-0.7, 0.03, 1.15, 0.14, 0.1], [0.7, -0.035, 5.2, 0.085, 0.05]] as const).forEach(([x, rot, turn, r0, r1]) => {
    const m = new THREE.Group(), p = matPath(turn, r0, r1); m.position.x = x; m.rotation.y = rot; g.add(m);
    put(m, matLayer(p, 0, 0.0085), under); put(m, matLayer(p, 0.0085, MAT.th), top);
    put(m, matLine(p, 0.07, 0.018), under, { shadow: false });
    put(m, new THREE.RingGeometry(0.115, 0.13, 32), under, { at: [0, MAT.th + 0.0026, 0], rot: [-HALF, 0, 0], shadow: false });
  });
  mergeStatic(g);
  return piece("yogaMats", g, {
    footprint: [0, 0], height: 0.16, mount: "floor",
    anchors: [
      { name: "tuan", at: [-0.7, MAT.th, 0], facing: 0, pose: "stand", approach: [-0.7, 0.98] },
      { name: "shu", at: [0.7, MAT.th, 0], facing: 0, pose: "stand", approach: [0.7, 0.98] },
    ],
  });
}

/* ------------------------------------------------------------- dumbbells */
/** Hexagon with rounded corners, flat side down. r = to the corners. */
function hex(r: number, round: number) {
  const s = new THREE.Shape(), P = Array.from({ length: 6 }, (_, i) => new THREE.Vector2(Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r));
  P.forEach((p, i) => {
    const a = P[(i + 5) % 6]!.clone().sub(p).setLength(round).add(p), b = P[(i + 1) % 6]!.clone().sub(p).setLength(round).add(p);
    if (i) s.lineTo(a.x, a.y); else s.moveTo(a.x, a.y);
    s.quadraticCurveTo(p.x, p.y, b.x, b.y);
  });
  s.closePath();
  return s;
}
let headGeo: THREE.BufferGeometry | null = null, gripGeo: THREE.BufferGeometry | null = null;
/** Handle along X, 0.24 long, head corner radius 0.062. */
function dumbbell(color: ColorName): THREE.Group {
  headGeo ??= slab(hex(0.064, 0.02), 0.074, 0.012, 2, 1).rotateY(HALF);
  gripGeo ??= new THREE.LatheGeometry([[0.026, -0.048], [0.023, -0.041], [0.0138, -0.036], [0.0172, -0.017], [0.0172, 0.017], [0.0138, 0.036], [0.023, 0.041], [0.026, 0.048]].map(([x, y]) => new THREE.Vector2(x, y)), 8).rotateZ(HALF);
  const g = new THREE.Group(), steel = mat("steel", "metal");
  put(g, gripGeo, steel);
  for (const s of [-1, 1]) {
    put(g, headGeo, mat(color, "satin"), { at: [s * 0.083, 0, 0] });
    put(g, cyl(0.023, 0.026, 0.006, 9), steel, { at: [s * 0.1215, 0, 0], rot: [0, 0, -s * HALF], shadow: false });
  }
  return g;
}
export function buildDumbbell(color: ColorName = "charcoal"): Piece {
  const g = dumbbell(color);
  mergeStatic(g);
  return piece("dumbbell", g, { footprint: [0, 0], height: 0.11, mount: "surface", anchors: [] });
}

/** Rolled towel, axis along Z, resting on y = 0. */
function towelRoll(r: number, len: number, turns = 1.9) {
  const th = r / (turns + 0.35), n = Math.round(12 * turns), out: THREE.Vector2[] = [], inn: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * turns * Math.PI * 2, rr = r - th * (a / (Math.PI * 2)), b = -a - 1.75, w = (i === 0 ? 0.55 : 1);
    out.push(new THREE.Vector2(Math.cos(b) * rr, Math.sin(b) * rr)); inn.push(new THREE.Vector2(Math.cos(b) * (rr - th * 0.8 * w), Math.sin(b) * (rr - th * 0.8 * w)));
  }
  return slab(new THREE.Shape([...out, ...inn.reverse()].reverse()), len, 0.006, 1, 1).translate(0, r, 0);
}

export function buildDumbbellRack(): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), steel = mat("steel", "metal"), X = 0.375;
  // two bent-wood A frames
  const F = V(0, -0.03, 0.2), T = V(0, 0.625, -0.095), B = V(0, -0.03, -0.195), path: THREE.Vector3[] = [F];
  const a = T.clone().add(F.clone().sub(T).setLength(0.055)), b = T.clone().add(B.clone().sub(T).setLength(0.055)), bend = new THREE.QuadraticBezierCurve3(a, T, b);
  path.push(F.clone().lerp(a, 0.5)); for (let i = 0; i <= 5; i++) path.push(bend.getPoint(i / 5)); path.push(b.clone().lerp(B, 0.5), B);
  const frame = warp(sweep(rprofile(0.044, 0.062, 0.02, 2), path), (v) => { v.y = Math.max(0, v.y); });
  const beam = cyl(0.019, 0.019, X * 2 - 0.02, 10, true);
  for (const s of [-1, 1]) put(g, frame, wood, { at: [s * X, 0, 0] });
  put(g, beam, wood, { at: [0, 0.59, -0.09], rot: [0, 0, HALF] });

  // two sloping tiers: J-shaped wooden arms and a pair of steel rails
  const tilt = 0.4, dz = Math.cos(tilt), dy = -Math.sin(tilt), lift = 0.0553 + 0.011;
  const tier = (cy: number, cz: number, back: number) => {
    const at = (s: number, up = 0): [number, number] => [cy + dy * s + dz * up, cz + dz * s - dy * up];
    const pts = ([[back, -0.012], [0.098, -0.012], [0.112, -0.012], [0.122, -0.012], [0.126, -0.012]] as const).map(([s, u]) => { const [y, z] = at(s, u); return V(0, y, z); });
    const arm = sweep(rprofile(0.03, 0.046, 0.013, 2), pts, (u) => (u > 0.95 ? 0.5 : u > 0.7 ? 0.87 : 1));
    for (const s of [-1, 1]) put(g, arm, wood, { at: [s * (X - 0.03), 0, 0] });
    for (const s of [-0.083, 0.083]) { const [y, z] = at(s); put(g, cyl(0.011, 0.011, X * 2 - 0.05, 8, true), steel, { at: [0, y, z], rot: [0, 0, HALF] }); }
    return (x: number, k = 1, up = 0): { at: P3; rot: P3 } => { const [y, z] = at(0, lift * k + up); return { at: [x, y, z], rot: [tilt, 0, 0] }; };
  };
  const hi = tier(0.415, 0.03, -0.14), lo = tier(0.155, 0.075, -0.215);
  const lay = (parent: THREE.Object3D, color: ColorName, p: { at: P3; rot: P3 }, k = 1) => {
    const o = new THREE.Group(), d = dumbbell(color); o.position.set(...p.at); o.rotation.set(...p.rot); d.rotation.y = HALF; d.scale.setScalar(k); o.add(d); parent.add(o);
  };
  const pair = (name: string, color: ColorName, x0: number, x1: number) => { const m = new THREE.Group(); m.name = name; lay(m, color, hi(x0)); lay(m, color, hi(x1)); mergeStatic(m); g.add(m); return m; };
  const tuan = pair("mv-tuan", "charcoal", -0.255, -0.11), shu = pair("mv-shu", "rose", 0.11, 0.255);
  lay(g, "sage", lo(-0.235, 1.1), 1.1); lay(g, "sage", lo(-0.07, 1.1), 1.1);
  const r = lo(0.17, 0, 0.008), roll = new THREE.Group(); roll.position.set(...r.at); roll.rotation.set(...r.rot);
  put(roll, towelRoll(0.066, 0.24), mat("cream", "fabric")); g.add(roll);

  mergeStatic(g);
  const p = piece("dumbbellRack", g, {
    label: "啞鈴", footprint: [0.8, 0.48], height: 0.63,
    anchors: [{ name: "use", at: [0, 0, 0.52], facing: Math.PI, pose: "stand", approach: [0, 0.6] }],
  });
  p.userData.parts = { show: (who: "tuan" | "shu", on: boolean) => { (who === "tuan" ? tuan : shu).visible = on; } };
  return p;
}

/* ------------------------------------------------------------------ hoop */
/** Weighted hoop in the XZ plane: padded foam segments in two colours. */
function hoop(R: number, r: number, color: ColorName, second: ColorName, n = 12): THREE.Group {
  const g = new THREE.Group(), per = 7;
  for (let c = 0; c < 2; c++) for (let i = c; i < n; i += 2) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const path = Array.from({ length: per + 1 }, (_, k) => { const e = 0.5 - 0.5 * Math.cos((k / per) * Math.PI), a = a0 + (a1 - a0) * (0.45 * (k / per) + 0.55 * e); return V(Math.sin(a) * R, 0, Math.cos(a) * R); });
    const prof = Array.from({ length: 8 }, (_, k) => [Math.cos((k / 8) * Math.PI * 2) * r, Math.sin((k / 8) * Math.PI * 2) * r] as P2);
    put(g, sweep(prof, path, (u) => 0.62 + 0.38 * Math.pow(Math.sin(Math.PI * u), 0.5), V(0, 1, 0)), mat(c ? second : color, "satin"));
  }
  return g;
}
export function buildHoop(color: ColorName = "rose"): Piece {
  const g = hoop(0.4, 0.032, color, "cream");
  mergeStatic(g);
  return piece("hoop", g, { footprint: [0, 0], height: 0.064, mount: "surface", anchors: [] });
}
export function buildHoopStand(): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), steel = mat("steel", "metal"), lean = 0.42, R = 0.42, y0 = 0.075;
  // guitar-stand logic: pill base with two pegs, one leaning post, a saddle behind the top of the ring
  put(g, slab(rrect(0.54, 0.34, 0.17), 0.05, 0.016, 5), wood, { at: [0, 0.025, -0.03], rot: [-HALF, 0, 0] });
  const at = (s: number, up: number): [number, number] => [y0 + Math.cos(lean) * s + Math.sin(lean) * up, 0.06 - Math.sin(lean) * s + Math.cos(lean) * up];
  const [ty, tz] = at(R * 2 - 0.03, -0.052), [by, bz] = at(-0.03, -0.052);
  put(g, tube([[0, by, bz], [0, (by + ty) / 2, (bz + tz) / 2], [0, ty, tz]], 0.013, { seg: 2, radial: 8 }), steel);
  const sad = new THREE.Group(); sad.position.set(0, ty, tz); sad.rotation.x = -lean; g.add(sad);
  put(sad, sweep(rprofile(0.036, 0.05, 0.016, 2), [-1, -0.92, -0.5, 0, 0.5, 0.92, 1].map((u) => V(u * 0.11, -0.022 * u * u, 0.0)), (u) => (u === 0 || u === 1 ? 0.6 : 1), V(0, 1, 0)), wood);
  for (const s of [-1, 1]) put(g, caps(0.02, 0.05, 3, 8), wood, { at: [s * 0.15, 0.066, 0.092], rot: [0.12, 0, -s * 0.3] });
  const h = new THREE.Group(); h.name = "mv-hoop"; g.add(h);
  const [hy, hz] = at(R, 0); h.position.set(0, hy, hz); h.rotation.x = HALF - lean;
  const ring = hoop(R, 0.034, "rose", "cream"); ring.rotation.y = Math.PI / 12; h.add(ring); mergeStatic(h);
  for (const c of g.children) c.position.z += 0.1; // centre the whole thing on its footprint
  mergeStatic(g);
  const p = piece("hoopStand", g, {
    label: "呼啦圈", footprint: [0.92, 0.5], height: 0.9,
    anchors: [{ name: "use", at: [0, 0, 0.55], facing: Math.PI, pose: "stand", approach: [0, 0.62] }],
  });
  p.userData.parts = { show: (on: boolean) => { h.visible = on; } };
  return p;
}

/* ----------------------------------------------------------------- scale */
/** Bare foot print, about 0.2 long, in the XY plane; toes towards +Y. side = 1 right, -1 left. */
function footPrint(side: number) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.085); s.bezierCurveTo(0.034, -0.085, 0.032, -0.04, 0.03, -0.005); s.bezierCurveTo(0.029, 0.02, 0.046, 0.05, 0.026, 0.062);
  s.bezierCurveTo(0.005, 0.072, -0.03, 0.068, -0.034, 0.045); s.bezierCurveTo(-0.037, 0.02, -0.014, 0.005, -0.02, -0.03); s.bezierCurveTo(-0.028, -0.06, -0.028, -0.085, 0, -0.085);
  const g = new THREE.ShapeGeometry(s, 4); if (side < 0) return g; // the arch looks inwards
  g.scale(-1, 1, 1); const i = g.index!.array as Uint16Array; for (let k = 0; k < i.length; k += 3) { const t = i[k]!; i[k] = i[k + 1]!; i[k + 1] = t; } return smooth(g);
}
export function buildScale(readout: "back" | "front" = "back"): Piece {
  const g = new THREE.Group(), white = mat("porcelain", "satin"), dark = mat("charcoal", "satin"), glass = mat("sky", "gloss"), steel = mat("steel", "metal");
  const sgn = readout === "back" ? 1 : -1, pz = 0.08 * sgn, back = pz - 0.33 * sgn;
  // plate: dark foot, white body, glass top
  put(g, slab(rrect(0.44, 0.44, 0.08), 0.02, 0.004, 2, 1), dark, { at: [0, 0.01, pz], rot: [-HALF, 0, 0] });
  put(g, slab(rrect(0.5, 0.5, 0.1), 0.026, 0.01, 3), white, { at: [0, 0.029, pz], rot: [-HALF, 0, 0] });
  put(g, slab(rrect(0.46, 0.46, 0.082), 0.014, 0.005, 3, 1), glass, { at: [0, 0.043, pz], rot: [-HALF, 0, 0] });
  for (const s of [-1, 1]) {
    const f = new THREE.Group(); f.position.set(s * 0.1, 0.0512, pz + 0.012); f.rotation.set(-HALF, 0, 0); f.scale.set(1.15, 1.15, 1); f.rotation.order = "YXZ"; f.rotation.y = -s * 0.12; g.add(f);
    // seen from the person on the plate the toes point the way they look (+Z)
    const turn = new THREE.Group(); turn.rotation.z = Math.PI; f.add(turn);
    put(turn, footPrint(s), white, { shadow: false });
    ([[-0.024, 0.081, 0.0125], [-0.003, 0.087, 0.0092], [0.0135, 0.084, 0.008], [0.027, 0.076, 0.0072], [0.0385, 0.065, 0.0065]] as const).forEach(([x, y, r]) => put(turn, new THREE.CircleGeometry(r, 8), white, { at: [x * s, y, 0], shadow: false }));
  }
  // read-out on a short post
  const con = new THREE.Group(), tilt = readout === "back" ? -0.78 : -0.95, cy = readout === "back" ? 0.33 : 0.15;
  con.position.set(0, cy, back); con.rotation.x = tilt; g.add(con);
  put(con, slab(rrect(0.48, 0.24, 0.055), 0.036, 0.012, 2), white);
  put(con, slab(rrect(0.448, 0.208, 0.035), 0.006, 0.002, 2, 1), dark, { at: [0, 0, 0.018], shadow: false });
  if (readout === "back") for (const s of [-1, 1]) { // two little cat ears
    const e = new THREE.Shape(); e.moveTo(-0.056, -0.02); e.lineTo(-0.02, 0.034); e.quadraticCurveTo(0, 0.056, 0.02, 0.034); e.lineTo(0.056, -0.02); e.closePath();
    put(con, slab(e, 0.028, 0.009, 4, 1), white, { at: [s * 0.15, 0.125, -0.002], rot: [0, 0, -s * 0.2] });
  }
  put(g, cyl(0.022, 0.026, cy, 12), steel, { at: [0, cy / 2, back - 0.012 * sgn] });
  put(g, slab(rrect(0.2, 0.16, 0.06), 0.024, 0.008, 2, 1), white, { at: [0, 0.012, pz - 0.29 * sgn], rot: [-HALF, 0, 0] });
  const own = mat("screenOff", "satin").clone(); own.name = "scale-display";
  const display = put(con, new THREE.PlaneGeometry(0.42, (0.42 * 110) / 256), own, { at: [0, 0, 0.0222], shadow: false, name: "mv-display" });
  mergeStatic(g);
  const side = pz + 0.02;
  const p = piece("scale", g, {
    label: "體重秤", footprint: [0.5, 0.72], height: readout === "back" ? 0.47 : 0.26,
    anchors: [
      { name: "stand", at: [0, 0.05, pz], facing: 0, pose: "stand", approach: readout === "back" ? [0, 0.72] : [0.62, side] },
      { name: "beside", at: [-0.6, 0, side], facing: HALF, pose: "stand", approach: [-0.62, side] },
    ],
  });
  p.userData.display = display;
  return p;
}

/* ------------------------------------------------------------ still life */
export function buildKettlebellSet(): Piece {
  const g = new THREE.Group(), iron = mat("pine", "satin"), steel = mat("steel", "metal");
  const bell = new THREE.Group(); bell.position.set(-0.13, 0, -0.04); bell.rotation.y = 0.35; bell.scale.setScalar(0.86); g.add(bell);
  put(bell, new THREE.LatheGeometry([[0, 0], [0.062, 0], [0.072, 0.006], [0.098, 0.045], [0.109, 0.09], [0.103, 0.13], [0.083, 0.165], [0.05, 0.188], [0, 0.194]].map(([x, y]) => new THREE.Vector2(x, y)), 22), iron);
  put(bell, tube([[-0.052, 0.155, 0], [-0.07, 0.2, 0], [-0.075, 0.245, 0], [-0.052, 0.283, 0], [0, 0.291, 0], [0.052, 0.283, 0], [0.075, 0.245, 0], [0.07, 0.2, 0], [0.052, 0.155, 0]], 0.0165, { seg: 26, radial: 8 }), iron);
  put(bell, disc(0.034, 0.012, 0.004, 18, 0.034, 1), mat("butter", "satin"), { at: [0, 0.092, 0.105], rot: [HALF - 0.02, 0, 0], shadow: false });
  put(g, towelRoll(0.05, 0.26), mat("cream", "fabric"), { at: [0.105, 0, 0.115], rot: [0, 1.12, 0] });
  const b = new THREE.Group(); b.position.set(0.085, 0, -0.085); g.add(b);
  put(b, new THREE.LatheGeometry([[0, 0], [0.034, 0], [0.041, 0.008], [0.042, 0.09], [0.038, 0.105], [0.042, 0.12], [0.042, 0.175], [0.036, 0.2], [0.023, 0.212]].map(([x, y]) => new THREE.Vector2(x, y)), 18), mat("butter", "satin"));
  put(b, disc(0.026, 0.036, 0.006, 16, 0.024, 2), steel, { at: [0, 0.23, 0] });
  put(b, tube([[-0.022, 0.235, 0], [-0.024, 0.262, 0], [0, 0.278, 0], [0.024, 0.262, 0], [0.022, 0.235, 0]], 0.006, { seg: 12, radial: 6 }), steel);
  mergeStatic(g);
  return piece("kettlebellSet", g, { footprint: [0.5, 0.4], height: 0.28, anchors: [] });
}

/** Wall mirror, origin at its centre, back at z = 0. Hang it at y = 0.9. */
export function buildGymMirror(): Piece {
  const g = new THREE.Group(), w = 0.9, h = 1.5;
  const ring = rrect(w, h, 0.16); ring.holes.push(rrect(w - 0.07, h - 0.07, 0.13) as THREE.Path);
  put(g, slab(ring, 0.045, 0.014, 4), mat("oak", "satin"), { at: [0, 0, 0.0225] });
  put(g, slab(rrect(w - 0.05, h - 0.05, 0.14), 0.02, 0, 4), mat("glass", "gloss"), { at: [0, 0, 0.014], shadow: false });
  // two slanting streaks of light
  const clip = (x: number, t: number) => { const s = new THREE.Shape(), k = 0.62; const y0 = 0.62, y1 = -0.1; s.moveTo(x, y1); s.lineTo(x + t, y1); s.lineTo(x + t + (y0 - y1) * k, y0); s.lineTo(x + (y0 - y1) * k, y0); s.closePath(); return new THREE.ShapeGeometry(s); };
  put(g, clip(-0.36, 0.13), mat("porcelain", "gloss"), { at: [0, 0, 0.0252], shadow: false });
  put(g, clip(-0.16, 0.045), mat("porcelain", "gloss"), { at: [0, 0, 0.0252], shadow: false });
  mergeStatic(g);
  return piece("gymMirror", g, { footprint: [0, 0], height: h, mount: "wall", anchors: [] });
}
