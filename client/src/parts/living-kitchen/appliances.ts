/* Kitchen appliances: fridge, microwave, rice cooker, coffee machine, kettle, milk-tea pot, cups, drinks station.
   Rounded retro shapes, cream bodies, one accent each, brass or steel trims. Front faces +Z.
   `userData.acts[label](k, t)` drives one action; `animate` is the default one. `userData.screens` holds planes for drawn canvases.
   Surface pieces (mount "surface") have y = 0 on the worktop. Their "use" anchor has y = 0 at that worktop too: put the feet on the floor below it. */
import * as THREE from "three";
import { C, mat, put, rbox, cyl, sph, caps, torus, lathe, ball, cornerSteps, piece, SIZE, type Anchor, type ColorName, type Piece } from "./lite";
import { mergeStatic } from "./bake";
import { cushion, ease, leg, piping, profile, screenPlane, slab, smooth, tube } from "./soft";
import { foam, steam, stream, type Fx } from "./fx";

type P3 = [number, number, number];
type Act = (k: number, t: number) => void;
type Ring = [number, number, number][]; // x, y, corner radius

/* ---------- small helpers ---------- */
/** Small rounded box: one bevel step is enough at this size. */
const tb = (w: number, h: number, d: number, r = 0.01) => rbox(w, h, d, r, 1);
const group = (parent: THREE.Object3D, name: string, at: P3 = [0, 0, 0]) => {
  const g = new THREE.Group(); g.name = name; g.position.set(...at); parent.add(g); return g;
};
/** Outline with a rounded corner at every point. */
function roundPoly(s: THREE.Path, pts: Ring, max = 6) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [x, y, r] = pts[i]!, [px, py] = pts[(i + n - 1) % n]!, [nx, ny] = pts[(i + 1) % n]!;
    const a = Math.hypot(px - x, py - y), b = Math.hypot(nx - x, ny - y), ra = Math.min(r, a / 2.05), rb = Math.min(r, b / 2.05);
    const ax = x + ((px - x) / a) * ra, ay = y + ((py - y) / a) * ra, bx = x + ((nx - x) / b) * rb, by = y + ((ny - y) / b) * rb;
    if (i === 0) s.moveTo(ax, ay); else s.lineTo(ax, ay);
    const m = cornerSteps(Math.min(ra, rb), max), k = 0.552;
    for (let j = 1; j <= m; j++) {
      const t = j / m, u = 1 - t, p0 = u * u * u, p1 = 3 * u * u * t, p2 = 3 * u * t * t, p3 = t * t * t;
      s.lineTo(p0 * ax + p1 * (ax + (x - ax) * k) + p2 * (bx + (x - bx) * k) + p3 * bx, p0 * ay + p1 * (ay + (y - ay) * k) + p2 * (by + (y - by) * k) + p3 * by);
    }
  }
  s.closePath();
}
const rect = (x0: number, y0: number, x1: number, y1: number, r: number, rTop = r): Ring => [[x0, y0, r], [x1, y0, r], [x1, y1, rTop], [x0, y1, rTop]];
const smoothed = new WeakSet<THREE.BufferGeometry>();
/** Area-weighted normals across edges under 50 degrees: bevels and round corners shade as one curve, big faces stay flat. */
function weighted<T extends THREE.BufferGeometry>(g: T): T {
  if (smoothed.has(g)) return g;
  smoothed.add(g);
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute, F = p.count / 3, fn: THREE.Vector3[] = [], at = new Map<string, number[]>();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), key = (i: number) => `${Math.round(p.getX(i) * 5e4)},${Math.round(p.getY(i) * 5e4)},${Math.round(p.getZ(i) * 5e4)}`;
  for (let f = 0; f < F; f++) {
    a.fromBufferAttribute(p, f * 3); b.fromBufferAttribute(p, f * 3 + 1); c.fromBufferAttribute(p, f * 3 + 2);
    fn.push(b.sub(a).cross(c.sub(a)).clone());
    for (let j = 0; j < 3; j++) { const k = key(f * 3 + j), l = at.get(k); if (l) l.push(f); else at.set(k, [f]); }
  }
  const un = fn.map((v) => v.clone().normalize()), t = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const f = Math.floor(i / 3); t.set(0, 0, 0); for (const q of at.get(key(i))!) if (un[q]!.dot(un[f]!) > 0.64) t.add(fn[q]!); t.normalize(); n.setXYZ(i, t.x, t.y, t.z); }
  return g;
}
/** Extruded rounded outline with holes. */
const plate = (outer: Ring, depth: number, bevel = 0.012, holes: Ring[] = [], cs = 6) =>
  weighted(profile(`ap${outer.flat()}/${holes.flat(2)}`, (s) => { roundPoly(s, outer, cs); for (const h of holes) { const p = new THREE.Path(); roundPoly(p, h, cs); s.holes.push(p); } }, depth, bevel, cs));
const squircles = new Map<string, THREE.BufferGeometry>();
/** Turned shape pushed towards a rounded square. pts = [half width, y] from bottom to top. */
const squircle = (pts: [number, number][], seg = 28, p = 3.6) => {
  const key = `${pts}|${seg}|${p}`;
  let g = squircles.get(key);
  if (!g) {
    g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
    const a = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), z = a.getZ(i), r = Math.hypot(x, z);
      if (r < 1e-6) continue;
      const f = 1 / (Math.abs(x / r) ** p + Math.abs(z / r) ** p) ** (1 / p);
      a.setX(i, x * f); a.setZ(i, z * f);
    }
    squircles.set(key, smooth(g));
  }
  return g;
};
/** A material of its own, for things whose glow or look changes. */
const own = (color: ColorName, o: THREE.MeshStandardMaterialParameters = {}, glow?: ColorName) => {
  const m = new THREE.MeshStandardMaterial({ color: C[color], roughness: 0.6, ...o });
  if (glow) { m.emissive = new THREE.Color(C[glow]); m.emissiveIntensity = o.emissiveIntensity ?? 0; }
  m.name = `own-${color}`;
  return m;
};
let clearM: THREE.MeshStandardMaterial | null = null;
/** Clear glass for jars and pots, a bit more visible than the kit's pane glass. */
const clear = () => (clearM ??= new THREE.MeshStandardMaterial({ color: C.glass, roughness: 0.06, transparent: true, opacity: 0.34, depthWrite: false, name: "clear" }));
const user = (z: number, name = "use", x = 0): Anchor => ({ name, at: [x, 0, z], facing: Math.PI, pose: "stand", approach: [x, z] });
/** Bar handle: rounded rod on two posts. dir "y" upright, "x" lying. Front of the door at z. */
function bar(p: THREE.Object3D, len: number, at: P3, dir: "x" | "y", m: THREE.Material, r = 0.013, off = 0.042) {
  const [x, y, z] = at, e = len / 2 - 0.05;
  put(p, caps(r, len - 2 * r, 2, 8), m, { at: [x, y, z + off], rot: dir === "x" ? [0, 0, Math.PI / 2] : [0, 0, 0] });
  for (const q of [-e, e]) put(p, cyl(r * 0.8, r * 1.15, off, 8, true), m, { at: dir === "x" ? [x + q, y, z + off / 2] : [x, y + q, z + off / 2], rot: [Math.PI / 2, 0, 0], shadow: false });
}
const ramp = (v: number, a: number, b: number) => THREE.MathUtils.clamp((v - a) / (b - a), 0, 1);
const finish = (g: THREE.Group) => { const mv: THREE.Group[] = []; g.traverse((o) => { if (o !== g && o instanceof THREE.Group && o.name.startsWith("mv-") && !/steam|foam/.test(o.name)) mv.push(o); }); mv.reverse().forEach((m) => mergeStatic(m)); return mergeStatic(g); };

/** piece(), then set the rest state once so nothing hidden keeps its full size. */
const done = (name: string, g: THREE.Group, info: Parameters<typeof piece>[2], act?: Act): Piece => { act?.(0, 0); return piece(name, g, info, act); };

/* ---------- fridge ---------- */
/** 巨大冰箱. 0.92 wide, 0.72 deep, 1.72 high. acts: 巨大冰箱 (both doors + light), 冷凍抽屜 (freezer drawer).
    userData.screens = { calendar (冰箱日曆, 0.27 x 0.34), recipe (一周菜譜, 0.27 x 0.34) }: set `mesh.material.map` and color white. */
export function buildFridge(): Piece {
  const g = new THREE.Group(), body = mat("cream", "satin"), brass = mat("brass", "metal"), dark = mat("charcoal", "satin"), white = mat("porcelain", "satin");
  const W = 0.92, D = 0.72, H = 1.72, dT = 0.078, zF = D / 2, zB = zF - dT, y0 = 0.06, yS = 0.655, R = 0.15;
  put(g, plate([[-W / 2, y0, 0.05], [W / 2, y0, 0.05], [W / 2, H, R], [-W / 2, H, R]], zB + D / 2 - 0.006, 0.014, [rect(-0.405, yS + 0.012, 0.405, H - 0.055, 0.03, 0.1)], 6), body, { at: [0, 0, (zB - D / 2 - 0.006) / 2] });
  put(g, tb(W - 0.12, 0.07, D - 0.14, 0.02), dark, { at: [0, 0.035, -0.02] });
  // lit interior
  const liner = own("porcelain", { roughness: 0.5 }, "glowWarm"), strip = own("cream", {}, "glowWarm");
  put(g, tb(0.86, 1.04, 0.02, 0.005), liner, { at: [0, 1.16, -D / 2 + 0.02] });
  const inside = group(g, "mv-inside"); inside.visible = false;
  put(inside, tb(0.5, 0.016, 0.05, 0.007), strip, { at: [0, 1.655, 0.06], shadow: false });
  const glass = mat("glass", "glass"), steel = mat("steel", "metal"), sz = -0.09, sd = 0.46;
  for (const y of [0.9, 1.15, 1.41]) {
    put(inside, tb(0.8, 0.012, sd, 0.005), glass, { at: [0, y, sz], shadow: false });
    put(inside, tb(0.8, 0.018, 0.014, 0.006), steel, { at: [0, y, sz + sd / 2], shadow: false });
  }
  // two crisper drawers with greens and roots
  for (const x of [-0.2, 0.2]) {
    put(inside, tb(0.375, 0.17, 0.42, 0.0125), mat("sky", "glass"), { at: [x, 0.765, -0.09], shadow: false });
    put(inside, caps(0.009, 0.1, 2, 6), steel, { at: [x, 0.82, 0.128], rot: [0, 0, Math.PI / 2], shadow: false });
  }
  const F = (geo: THREE.BufferGeometry, c: ColorName, at: P3, o: { s?: P3; r?: P3 } = {}, f: "matte" | "satin" = "satin") => put(inside, geo, mat(c, f), { at, scale: o.s, rot: o.r, shadow: false });
  for (let i = 0; i < 6; i++) F(ball(0.052, 9, 5), i % 2 ? "leaf" : "leafDark", [-0.32 + (i % 3) * 0.12, 0.735 + (i % 2) * 0.035, 0.03 - Math.floor(i / 3) * 0.11], { s: [1, 0.8, 1] });
  for (let i = 0; i < 5; i++) F(lathe([[0, 0], [0.009, 0.01], [0.026, 0.12], [0.02, 0.147], [0, 0.15]], 7), "apricot", [0.07 + i * 0.062, 0.72 + (i % 2) * 0.02, 0.07], { r: [-Math.PI / 2, 0.2 * (i - 2), 0] });
  // shelf 1: cake on a plate, tomatoes
  const y1 = 0.907;
  F(lathe([[0.07, 0], [0.125, 0.014], [0.12, 0.018], [0, 0.012]], 15), "porcelain", [-0.2, y1, 0.0]);
  F(cyl(0.095, 0.095, 0.075, 16, true), "butter", [-0.2, y1 + 0.05, 0.0]);
  F(lathe([[0.097, 0], [0.104, 0.02], [0.095, 0.036], [0, 0.04]], 15), "blush", [-0.2, y1 + 0.068, 0.0]);
  for (let i = 0; i < 5; i++) F(ball(0.018, 8, 4), "terracotta", [-0.2 + Math.cos(i * 1.257) * 0.06, y1 + 0.118, Math.sin(i * 1.257) * 0.06]);
  for (const [x, z] of [[0.08, 0.05], [0.19, 0.06], [0.135, -0.04], [0.3, 0.03]] as const) { F(ball(0.048, 12, 6), "terracotta", [x, y1 + 0.042, z], { s: [1, 0.88, 1] }); F(sph(0.018, 6, 3), "leafDark", [x, y1 + 0.083, z], { s: [1.2, 0.4, 1.2] }); }
  // shelf 2: food boxes, melon half
  const y2 = 1.157;
  F(tb(0.2, 0.075, 0.2, 0.02), "sky", [-0.25, y2 + 0.038, 0]); F(tb(0.21, 0.02, 0.21, 0.01), "denim", [-0.25, y2 + 0.082, 0]);
  F(tb(0.19, 0.065, 0.19, 0.02), "butter", [-0.25, y2 + 0.126, 0]); F(tb(0.2, 0.02, 0.2, 0.01), "apricot", [-0.25, y2 + 0.166, 0]);
  F(lathe([[0, 0.0], [0.05, 0.008], [0.09, 0.04], [0.105, 0.09], [0.1, 0.092]], 15), "leafDark", [0.02, y2, 0]); F(cyl(0.101, 0.101, 0.006, 15), "rose", [0.02, y2 + 0.092, 0]);
  for (let i = 0; i < 6; i++) F(sph(0.007, 6, 4), "ink", [0.02 + Math.cos(i * 1.05) * 0.055, y2 + 0.096, Math.sin(i * 1.05) * 0.055], { s: [0.8, 0.5, 1.2] });
  for (const [x, z, c] of [[0.2, 0.06, "apricot"], [0.3, 0.05, "apricot"], [0.25, -0.04, "leaf"], [0.25, 0.01, "apricot"]] as const) F(ball(0.043, 11, 6), c, [x, y2 + (z === 0.01 ? 0.1 : 0.04), z]);
  // shelf 3: milk, yoghurts, bowl of blueberries
  const y3 = 1.417;
  const carton = (x: number, c: ColorName) => { F(tb(0.085, 0.13, 0.085, 0.01), "porcelain", [x, y3 + 0.065, 0.02]); F(tb(0.088, 0.05, 0.088, 0.01), c, [x, y3 + 0.045, 0.02]); F(plate([[-0.042, 0, 0.004], [0.042, 0, 0.004], [0.006, 0.045, 0.004], [-0.006, 0.045, 0.004]], 0.084, 0.004, [], 2), "porcelain", [x, y3 + 0.128, 0.02], { r: [0, Math.PI / 2, 0] }); F(tb(0.084, 0.02, 0.008, 0.003), "porcelain", [x, y3 + 0.178, 0.02]); };
  carton(-0.27, "sky"); carton(-0.16, "blush");
  for (let i = 0; i < 3; i++) { const x = 0.0 + i * 0.085; F(lathe([[0.028, 0], [0.036, 0.07]], 12), (["cream", "blush", "cream"] as const)[i]!, [x, y3, 0.05]); F(cyl(0.038, 0.038, 0.008, 12), "brass", [x, y3 + 0.074, 0.05]); }
  F(lathe([[0.04, 0], [0.075, 0.05], [0.07, 0.052], [0, 0.03]], 16), "porcelain", [0.3, y3, 0.0]);
  for (let i = 0; i < 9; i++) F(ball(0.021, 8, 4, 0.72), "denim", [0.3 + Math.cos(i * 2.4) * Math.sqrt(i / 9) * 0.05, y3 + 0.055 + (i < 3 ? 0.018 : 0), Math.sin(i * 2.4) * Math.sqrt(i / 9) * 0.05]);

  // French doors
  const doors: THREE.Group[] = [], racks: THREE.Group[] = [], sc: Record<string, THREE.Mesh> = {}, dw = W / 2 - 0.004;
  for (const s of [-1, 1] as const) {
    const q = -s, hinge = group(g, s < 0 ? "mv-door-left" : "mv-door-right", [s * W / 2, 0, zB]);
    const niche: Ring[] = s < 0 ? [rect(0.125, 0.9, 0.305, 1.17, 0.035)] : [];
    put(hinge, plate([[0, yS + 0.006, 0.035], [q * dw, yS + 0.006, 0.03], [q * dw, H, 0.03], [0, H, R]], dT, 0.02, niche, 5), body, { at: [0, 0, dT / 2] });
    bar(hinge, 0.62, [q * (dw - 0.05), 1.12, dT], "y", brass, 0.0145, 0.045);
    // door lining and racks, seen only when open
    const rack = group(hinge, "mv-rack"); rack.visible = false; racks.push(rack);
    put(rack, plate([[q * 0.04, yS + 0.04, 0.03], [q * (dw - 0.03), yS + 0.04, 0.03], [q * (dw - 0.03), H - 0.07, 0.03], [q * 0.04, H - 0.07, 0.1]], 0.02, 0.006, [], 5), white, { at: [0, 0, -0.008], shadow: false });
    const cx = q * 0.235;
    for (const y of [0.74, 1.03, 1.33]) {
      put(rack, tb(0.34, 0.012, 0.09, 0.004), white, { at: [cx, y, -0.06], shadow: false });
      put(rack, tb(0.34, 0.062, 0.01, 0.004), mat("sky", "glass"), { at: [cx, y + 0.033, -0.104], shadow: false });
      put(rack, cyl(0.0065, 0.0065, 0.34, 6, true), steel, { at: [cx, y + 0.066, -0.104], rot: [0, 0, Math.PI / 2], shadow: false });
    }
    const B = (c: ColorName, cap: ColorName, x: number, y: number, h: number, r = 0.029) => { put(rack, lathe([[r * 0.97, 0], [r, h * 0.58], [r * 0.4, h * 0.78], [r * 0.38, h * 0.92]], 10), mat(c, "satin"), { at: [x, y + 0.006, -0.058], shadow: false }); put(rack, cyl(r * 0.5, r * 0.5, h * 0.1, 8), mat(cap, "satin"), { at: [x, y + 0.006 + h * 0.95, -0.058], shadow: false }); };
    if (s < 0) {
      B("apricot", "porcelain", cx - 0.11, 0.74, 0.24, 0.034); B("leafDark", "brass", cx - 0.02, 0.74, 0.25); B("porcelain", "denim", cx + 0.075, 0.74, 0.23, 0.036);
      B("terracotta", "porcelain", cx - 0.1, 1.03, 0.17); B("butter", "terracotta", cx - 0.02, 1.03, 0.17); B("walnut", "terracotta", cx + 0.07, 1.03, 0.19);
    } else {
      B("sky", "denim", cx - 0.1, 0.74, 0.24, 0.034); B("rose", "porcelain", cx, 0.74, 0.22, 0.032); B("sky", "denim", cx + 0.1, 0.74, 0.24, 0.034);
      for (let i = 0; i < 3; i++) { put(rack, lathe([[0.031, 0], [0.035, 0.008], [0.035, 0.06], [0.03, 0.068]], 10), mat((["rose", "apricot", "leaf"] as const)[i]!, "satin"), { at: [cx - 0.1 + i * 0.1, 1.036, -0.058], shadow: false }); put(rack, cyl(0.034, 0.034, 0.018, 10), mat("brass", "satin"), { at: [cx - 0.1 + i * 0.1, 1.113, -0.058], shadow: false }); }
    }
    for (let i = 0; i < 5; i++) put(rack, ball(0.026, 9, 5), mat(i % 2 ? "cream" : "sand", "matte"), { at: [cx - 0.12 + i * 0.06, 1.372, -0.06], scale: [1, 1.28, 1], shadow: false });
    // paper held by magnets
    const isCal = s > 0, py = 1.41, pin = group(hinge, isCal ? "mv-calendar" : "mv-recipe", [q * 0.215, py, dT]);
    const paper = put(pin, tb(0.286, 0.356, 0.007, 0.003), white, { at: [0, 0, 0.0035] }); paper.name = "mv-paper";
    const scr = screenPlane(0.27, 0.34, isCal ? "calendar-screen" : "recipe-screen", isCal ? C.cream : C.butter);
    scr.position.z = 0.0085; pin.add(scr); sc[isCal ? "calendar" : "recipe"] = scr;
    for (const x of [-0.11, 0.11]) put(hinge, lathe([[0.016, 0], [0.017, 0.008], [0.011, 0.014], [0, 0.015]], 10), mat(isCal ? "terracotta" : "pine", "gloss"), { at: [q * 0.215 + x, py + 0.158, dT + 0.008], rot: [Math.PI / 2, 0, 0], shadow: false });
    doors.push(hinge);
    if (s < 0) {
      // water dispenser in its niche
      put(hinge, tb(0.2, 0.29, 0.02, 0.01), dark, { at: [0.215, 1.035, dT - 0.05] });
      put(hinge, plate(rect(0.117, 0.892, 0.313, 1.178, 0.04), 0.008, 0.003, [rect(0.129, 0.904, 0.301, 1.166, 0.032)], 5), brass, { at: [0, 0, dT + 0.001], shadow: false });
      put(hinge, tb(0.1, 0.045, 0.036, 0.012), mat("steel", "metal"), { at: [0.215, 1.135, dT - 0.022] });
      put(hinge, cyl(0.012, 0.009, 0.03, 10), mat("steel", "metal"), { at: [0.215, 1.1, dT - 0.02] });
      put(hinge, tb(0.14, 0.012, 0.045, 0.005), mat("steel", "metal"), { at: [0.215, 0.912, dT - 0.018] });
    } else {
      // little magnets: cat, heart, leaf
      const z = dT + 0.004, cat = mat("porcelain", "gloss"), ink = mat("ink", "gloss");
      put(hinge, sph(0.034, 14, 10), cat, { at: [-0.13, 1.1, z], scale: [1.1, 0.95, 0.35], shadow: false });
      for (const x of [-1, 1]) { put(hinge, lathe([[0.015, 0], [0.007, 0.018], [0, 0.024]], 6), cat, { at: [-0.13 + x * 0.022, 1.121, z], rot: [0, 0, -x * 0.35], scale: [1, 1, 0.5], shadow: false }); put(hinge, sph(0.0045, 6, 5), ink, { at: [-0.13 + x * 0.013, 1.103, z + 0.0115], shadow: false }); }
      put(hinge, profile("heart", (h) => { h.moveTo(0, -0.03); h.bezierCurveTo(-0.045, 0.0, -0.034, 0.034, -0.014, 0.03); h.bezierCurveTo(-0.004, 0.029, 0, 0.02, 0, 0.016); h.bezierCurveTo(0, 0.02, 0.004, 0.029, 0.014, 0.03); h.bezierCurveTo(0.034, 0.034, 0.045, 0, 0, -0.03); }, 0.014, 0.005, 5), mat("terracotta", "gloss"), { at: [-0.245, 1.06, z], rot: [0, 0, 0.15], shadow: false });
      put(hinge, sph(0.026, 12, 8), mat("leafDark", "gloss"), { at: [-0.3, 1.14, z], rot: [0, 0, 0.7], scale: [0.6, 1.25, 0.4], shadow: false });
    }
  }
  // freezer drawer
  const dr = group(g, "mv-freezer", [0, 0, zB]);
  put(dr, plate([[-W / 2, y0 + 0.012, 0.05], [W / 2, y0 + 0.012, 0.05], [W / 2, yS - 0.006, 0.035], [-W / 2, yS - 0.006, 0.035]], dT, 0.02, [], 6), body, { at: [0, 0, dT / 2] });
  bar(dr, 0.62, [0, yS - 0.085, dT], "x", brass, 0.0145, 0.045);
  const bin = group(dr, "mv-bin"); bin.visible = false;
  put(bin, tb(0.78, 0.36, 0.02, 0.01), white, { at: [0, 0.33, -0.36] });
  for (const x of [-0.38, 0.38]) put(bin, tb(0.02, 0.36, 0.36, 0.01), white, { at: [x, 0.33, -0.18] });
  put(bin, tb(0.76, 0.02, 0.36, 0.008), white, { at: [0, 0.18, -0.18] });
  const ice: [number, ColorName, number][] = [[-0.25, "blush", 0.2], [0.0, "sky", 0.24], [0.24, "butter", 0.18]];
  for (const [x, c, h] of ice) put(bin, tb(0.2, h, 0.24, 0.0125), mat(c, "satin"), { at: [x, 0.19 + h / 2, -0.18], shadow: false });

  finish(g);
  const open: Act = (k) => {
    const e = ease(k);
    doors[0]!.rotation.y = -e * 1.8; doors[1]!.rotation.y = e * 1.8;
    inside.visible = racks[0]!.visible = racks[1]!.visible = k > 0.005;
    liner.emissiveIntensity = k * 0.5; strip.emissiveIntensity = k * 1.6;
  };
  const drawer: Act = (k) => { dr.position.z = zB + ease(k) * 0.32; bin.visible = k > 0.005; };
  const p = done("fridge", g, { label: "巨大冰箱", footprint: [W, D], height: H, anchors: [user(zF + 0.37)] }, open);
  p.userData.acts = { 巨大冰箱: open, 冷凍抽屜: drawer };
  p.userData.screens = sc;
  return p;
}

/* ---------- microwave ---------- */
/** 微波爐. 0.54 x 0.31 x 0.4, stands on a worktop. acts: 微波爐 (running, door shut), 微波爐門 (door). */
export function buildMicrowave(): Piece {
  const g = new THREE.Group(), body = mat("cream", "satin"), steel = mat("steel", "metal"), dark = mat("charcoal", "satin"), W = 0.54, y0 = 0.018, y1 = 0.312, zB = -0.2, zD = 0.15, dT = 0.04;
  for (const x of [-0.21, 0.21]) for (const z of [-0.14, 0.12]) put(g, cyl(0.02, 0.016, 0.022, 10), dark, { at: [x, 0.011, z] });
  const hole = rect(-0.225, 0.052, 0.105, 0.278, 0.03);
  put(g, plate(rect(-W / 2, y0, W / 2, y1, 0.055, 0.075), zD - zB, 0.014, [hole], 6), body, { at: [0, 0, (zD + zB) / 2] });
  const liner = own("linen", {}, "apricot");
  put(g, tb(0.35, 0.24, 0.012, 0.004), liner, { at: [-0.06, 0.165, zB + 0.014], shadow: false });
  put(g, tb(0.33, 0.01, 0.3, 0.004), liner, { at: [-0.06, 0.055, -0.02], shadow: false });
  // control side
  put(g, plate(rect(0.125, y0 + 0.012, W / 2 - 0.004, y1 - 0.012, 0.03, 0.06), dT, 0.012, [], 5), body, { at: [0, 0, zD + dT / 2] });
  const show = own("screenOff", { roughness: 0.3, emissiveIntensity: 0.35 }, "glowCool");
  put(g, tb(0.1, 0.036, 0.01, 0.005), dark, { at: [0.196, 0.255, zD + dT + 0.001], shadow: false });
  put(g, tb(0.082, 0.022, 0.008, 0.003), show, { at: [0.196, 0.255, zD + dT + 0.005], shadow: false });
  const dial = group(g, "mv-dial", [0.196, 0.168, zD + dT]);
  put(dial, lathe([[0, 0], [0.034, 0], [0.034, 0.012], [0.028, 0.026], [0, 0.028]], 18), mat("brass", "metal"), { rot: [Math.PI / 2, 0, 0] });
  put(dial, tb(0.007, 0.024, 0.006, 0.002), dark, { at: [0, 0.012, 0.028], shadow: false });
  for (const x of [0.172, 0.22]) put(g, lathe([[0, 0], [0.014, 0], [0.012, 0.01], [0, 0.011]], 12), steel, { at: [x, 0.088, zD + dT - 0.001], rot: [Math.PI / 2, 0, 0], shadow: false });
  // turntable
  const turn = group(g, "mv-turn", [-0.06, 0.062, -0.02]);
  put(turn, cyl(0.125, 0.12, 0.008, 22), mat("glass", "glass"), { at: [0, 0.004, 0], shadow: false });
  put(turn, lathe([[0, 0], [0.035, 0], [0.075, 0.05], [0.07, 0.052], [0.03, 0.02], [0, 0.018]], 18), mat("denim", "gloss"), { at: [0.012, 0.01, 0] });
  put(turn, sph(0.062, 14, 8), mat("porcelain", "matte"), { at: [0.012, 0.056, 0], scale: [1, 0.3, 1] });
  for (const [x, z, c] of [[-0.015, 0.02, "leaf"], [0.035, 0.015, "apricot"], [0.015, -0.03, "terracotta"]] as const) put(turn, sph(0.016, 8, 6), mat(c, "satin"), { at: [x, 0.077, z], shadow: false });
  // door on its left edge
  const door = group(g, "mv-door", [-W / 2 + 0.004, 0, zD]);
  put(door, plate(rect(0, y0 + 0.012, 0.386, y1 - 0.012, 0.03, 0.045), dT, 0.012, [rect(0.055, 0.075, 0.3, 0.258, 0.03)], 5), body, { at: [0, 0, dT / 2] });
  const smoked = own("charcoal", { transparent: true, opacity: 0.55, roughness: 0.1, depthWrite: false }, "apricot");
  put(door, tb(0.25, 0.188, 0.006, 0.003), smoked, { at: [0.1775, 0.1665, dT * 0.6], shadow: false });
  put(door, plate(rect(0.046, 0.066, 0.309, 0.267, 0.036), 0.006, 0.0025, [rect(0.057, 0.077, 0.298, 0.256, 0.028)], 5), steel, { at: [0, 0, dT + 0.001], shadow: false });
  bar(door, 0.2, [0.347, 0.167, dT], "y", mat("brass", "metal"), 0.0095, 0.03);
  finish(g);
  const run: Act = (k, t) => {
    liner.emissiveIntensity = k * 0.75; show.emissiveIntensity = 0.35 + k * 1.1;
    smoked.opacity = 0.55 - k * 0.33; smoked.emissiveIntensity = k * 1.1; // a warm veil lights bowl and side walls too
    turn.rotation.y = k > 0.02 ? t * 1.6 : 0; dial.rotation.z = -k * (2.2 - ((t * 0.12) % 2.2) * 0.8);
  };
  const open: Act = (k) => { door.rotation.y = -ease(k) * 1.75; liner.emissiveIntensity = Math.max(liner.emissiveIntensity * 0, k * 0.6); };
  const p = done("microwave", g, { label: "微波爐", footprint: [W, 0.4], height: y1, mount: "surface", anchors: [user(0.2 + 0.38)] }, run);
  p.userData.acts = { 微波爐: run, 微波爐門: open };
  return p;
}

/* ---------- rice cooker ---------- */
/** 電飯煲. 0.37 x 0.3 x 0.39. acts: 電飯煲 (cooking: light and steam), 電飯煲蓋 (lid). */
export function buildRiceCooker(): Piece {
  const g = new THREE.Group(), body = mat("cream", "satin"), acc = mat("blush", "satin"), dark = mat("charcoal", "satin"), steel = mat("steel", "metal"), R = 0.172;
  put(g, squircle([[0, 0.004], [R * 0.8, 0.004], [R * 0.84, 0.016], [R * 0.86, 0.02]]), dark);
  put(g, squircle([[R * 0.84, 0.016], [R * 0.93, 0.024], [R * 0.985, 0.05], [R, 0.095], [R, 0.15], [R * 0.985, 0.186], [R * 0.95, 0.197], [R * 0.8, 0.199]]), body);
  put(g, squircle([[R * 0.99, 0.168], [R * 1.012, 0.172], [R * 1.012, 0.186], [R * 0.985, 0.19]]), acc, { shadow: false });
  // inner pot and rice
  put(g, lathe([[0, 0.05], [0.11, 0.05], [0.128, 0.075], [0.13, 0.2], [0.14, 0.203], [0.14, 0.199]].reverse() as [number, number][], 20), dark, { shadow: false });
  put(g, lathe([[0.164, 0.197], [0.1625, 0.2], [0.139, 0.2005]], 24), body, { shadow: false });
  put(g, lathe([[0.14, 0.198], [0.143, 0.206], [0.131, 0.206], [0.129, 0.198]], 20), steel, { shadow: false });
  const rice = group(g, "mv-rice"); rice.visible = false;
  put(rice, sph(0.127, 20, 10), mat("porcelain", "matte"), { at: [0, 0.155, 0], scale: [1, 0.3, 1], shadow: false });
  for (let i = 0; i < 42; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.4) / 42) * 0.115; put(rice, caps(0.0062, 0.0105, 1, 5), mat("porcelain", "matte"), { at: [Math.cos(a) * q, 0.155 + 0.038 * Math.sqrt(1 - (q / 0.127) ** 2) + 0.002, Math.sin(a) * q], rot: [Math.PI / 2, 0, a * 1.7], shadow: false }); }
  // front panel
  put(g, plate(rect(-0.075, 0.062, 0.075, 0.138, 0.034), 0.02, 0.006, [], 6), dark, { at: [0, 0, R - 0.002], shadow: false });
  const on = own("terracotta", { roughness: 0.4 }, "terracotta"), show = own("screenOff", { emissiveIntensity: 0.25 }, "glowWarm");
  put(g, tb(0.064, 0.03, 0.008, 0.004), show, { at: [-0.022, 0.105, R + 0.008], shadow: false });
  put(g, lathe([[0, 0], [0.013, 0], [0.012, 0.008], [0, 0.009]], 12), on, { at: [0.042, 0.105, R + 0.007], rot: [Math.PI / 2, 0, 0], shadow: false });
  for (const x of [-0.04, -0.02, 0]) put(g, sph(0.0045, 6, 5), mat("porcelain", "satin"), { at: [x, 0.079, R + 0.008], shadow: false });
  // lid on the back hinge
  const lid = group(g, "mv-lid", [0, 0.202, -R + 0.012]), o = R - 0.012;
  put(lid, squircle([[0, 0.002], [R * 0.9, 0.002], [R * 0.975, 0.008], [R * 0.985, 0.022], [R * 0.93, 0.045], [R * 0.74, 0.066], [R * 0.4, 0.077], [0, 0.079]]), body, { at: [0, 0, o] });
  put(lid, lathe([[0, 0.003], [0.125, 0.003], [0.12, -0.006], [0, -0.008]].reverse() as [number, number][], 15), steel, { at: [0, 0, o], shadow: false });
  put(lid, lathe([[0.034, 0], [0.034, 0.008], [0.026, 0.013], [0.012, 0.012], [0.01, 0.004], [0, 0.004]], 16), steel, { at: [0, 0.072, o - 0.06], shadow: false });
  put(lid, tb(0.07, 0.022, 0.036, 0.011), acc, { at: [0, 0.047, o + R * 0.84], rot: [0.55, 0, 0], shadow: false });
  put(lid, plate([[-0.034, 0, 0.01], [0.034, 0, 0.01], [0.034, 0.02, 0.01], [-0.034, 0.02, 0.01]], 0.02, 0.005, [], 4), steel, { at: [0, -0.012, 0.0], shadow: false });
  // carrying handle, folded back
  put(g, tube([[-R - 0.004, 0.165, 0], [-R - 0.012, 0.2, -0.07], [-R * 0.86, 0.225, -R - 0.02], [0, 0.23, -R - 0.034], [R * 0.86, 0.225, -R - 0.02], [R + 0.012, 0.2, -0.07], [R + 0.004, 0.165, 0]], 0.0095, 26, 8), steel);
  for (const s of [-1, 1]) put(g, lathe([[0, 0], [0.02, 0], [0.019, 0.01], [0, 0.012]], 12), acc, { at: [s * (R - 0.001), 0.165, 0], rot: [0, 0, -s * Math.PI / 2], shadow: false });
  const st = steam(g, [0, 0.29, -0.05], 4, 0.05, 0.36);
  finish(g);
  let open = 0;
  const cook: Act = (k, t) => { on.emissiveIntensity = k * 1.8; show.emissiveIntensity = 0.25 + k * 0.9; st(Math.max(k, open), t); if (open < 0.01) lid.rotation.x = -k * Math.max(0, Math.sin(t * 9)) * 0.012; };
  const lidAct: Act = (k) => { open = k; rice.visible = k > 0.005; lid.rotation.x = -ease(k) * 1.32; };
  const p = done("rice-cooker", g, { label: "電飯煲", footprint: [0.37, 0.42], height: 0.29, mount: "surface", anchors: [user(0.2 + 0.38)] }, cook);
  p.userData.acts = { 電飯煲: cook, 電飯煲蓋: lidAct };
  return p;
}

/* ---------- cups ---------- */
export type CupKind = "mug" | "coffee" | "latte" | "milktea" | "tea";
interface Cup { g: THREE.Group; /** 0 empty .. 1 full */ fill: (k: number) => void; color: (c: ColorName) => void; height: number; r: number; art?: THREE.Object3D; pearls?: THREE.Object3D; bits?: THREE.Object3D }
const CUP: Record<CupKind, { h: number; r: number; b: number; c: ColorName; liquid: ColorName }> = {
  mug: { h: 0.105, r: 0.05, b: 0.044, c: "blush", liquid: "walnut" }, coffee: { h: 0.075, r: 0.05, b: 0.03, c: "porcelain", liquid: "walnut" },
  latte: { h: 0.075, r: 0.064, b: 0.034, c: "sage", liquid: "oak" }, milktea: { h: 0.18, r: 0.056, b: 0.043, c: "glass", liquid: "honey" }, tea: { h: 0.075, r: 0.052, b: 0.034, c: "sky", liquid: "apricot" },
};
/** Everything of one cup in a group: the shell is static, the contents are "mv-fill". */
function cup(kind: CupKind, saucer = kind !== "mug" && kind !== "milktea"): Cup {
  const { h, r, b, c, liquid } = CUP[kind], g = new THREE.Group(), y0 = saucer ? 0.01 : 0, tall = kind === "milktea";
  g.name = `cup-${kind}`;
  const m = tall ? clear() : mat(c, "gloss"), w = 0.005;
  if (saucer) put(g, lathe([[0.04, 0], [0.078, 0.012], [0.076, 0.016], [0.04, 0.008], [0, 0.007]], 18), m);
  const curve = (u: number) => b + (r - b) * (tall || kind === "mug" ? u : Math.sin(Math.min(1, u * 1.05) * Math.PI * 0.5)); // wall radius at height u
  const out: [number, number][] = [[0, 0], [b * 0.8, 0], ...(tall ? [0.04, 1] : [0.04, 0.28, 0.6, 1]).map((u) => [curve(u), u * h] as [number, number])];
  const inn: [number, number][] = (tall ? [1, 0.08] : [1, 0.5, 0.12]).map((u) => [curve(u) - w, u * h + (u === 1 ? 0.0015 : 0)] as [number, number]);
  put(g, lathe([...out.slice(1), ...inn, [0, 0.1 * h]], tall ? 18 : 16), m, { at: [0, y0, 0], shadow: !tall });
  if (!tall && kind !== "tea") put(g, torus(h * 0.27, 0.0075, 6, 14, Math.PI * 1.15), m, { at: [curve(0.55) - 0.004, y0 + h * 0.52, 0], rot: [0, 0, -Math.PI * 0.575], shadow: false });
  if (kind === "mug") put(g, torus(r + 0.0005, 0.003, 5, 22), mat("cream", "gloss"), { at: [0, y0 + h, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  const f = group(g, "mv-fill", [0, y0, 0]); f.visible = false;
  const lo = tall ? 0.012 : 0.02, hi = h * (tall ? 0.84 : 0.86);
  let mesh: THREE.Mesh, art: THREE.Object3D | undefined, pearls: THREE.Object3D | undefined, bits: THREE.Object3D | undefined;
  if (tall) {
    const col = new THREE.CylinderGeometry(r - 0.008, b - 0.006, 1, 22); col.translate(0, 0.5, 0);
    mesh = put(f, col, mat(liquid, "satin"), { shadow: false, name: "mv-liquid" });
    pearls = group(g, "mv-pearls", [0, y0, 0]); pearls.visible = false;
    for (let i = 0; i < 12; i++) { const a = i * 2.4, q = b - 0.0132; put(pearls, sph(0.0125, 6, 4), mat("ink", "gloss"), { at: [Math.cos(a) * q, 0.02 + (i % 3) * 0.019, Math.sin(a) * q], shadow: false }); }
    put(g, lathe([[r + 0.001, h - 0.004], [r + 0.005, h], [r + 0.004, h + 0.007], [r * 0.8, h + 0.011], [0, h + 0.012]], 18), mat("cream", "satin"), { at: [0, y0, 0], shadow: false });
    put(g, cyl(0.0115, 0.0115, h * 1.05, 10), mat("rose", "satin"), { at: [0.013, y0 + h * 0.78, 0.004], rot: [0, 0, -0.13] });
  } else {
    mesh = put(f, cyl(1, 1, 0.004, 20), mat(liquid, "gloss"), { shadow: false, name: "mv-liquid" });
    if (kind === "latte" || kind === "coffee") {
      art = group(f, "mv-art"); art.visible = false;
      put(art, profile("latte", (s) => { s.moveTo(0, -0.028); s.bezierCurveTo(-0.045, 0.004, -0.03, 0.034, -0.012, 0.027); s.bezierCurveTo(-0.004, 0.024, 0, 0.018, 0, 0.014); s.bezierCurveTo(0, 0.018, 0.004, 0.024, 0.012, 0.027); s.bezierCurveTo(0.03, 0.034, 0.045, 0.004, 0, -0.028); }, 0.002, 0, 6), mat("cream", "satin"), { rot: [-Math.PI / 2, 0, 0], at: [0, 0.003, 0], shadow: false });
    } else if (kind === "tea") {
      bits = group(f, "mv-bits"); bits.visible = false;
      for (const [x, z, s, q] of [[-0.018, 0.012, 0.011, "terracotta"], [0.02, 0.006, 0.0095, "terracotta"], [0.002, -0.02, 0.006, "apricot"], [-0.008, 0.028, 0.0055, "terracotta"], [0.012, 0.024, 0.0055, "apricot"]] as const) put(bits, sph(s, 8, 6), mat(q, "gloss"), { at: [x, 0.004, z], scale: [1.2, 0.7, 0.9], shadow: false });
      for (let i = 0; i < 6; i++) put(bits, sph(0.006, 6, 5), mat("porcelain", "satin"), { at: [-0.02 + Math.cos(i * 1.05) * 0.009, 0.005, -0.012 + Math.sin(i * 1.05) * 0.009], scale: [1, 0.5, 1], shadow: false });
      put(bits, sph(0.005, 6, 5), mat("butter", "satin"), { at: [-0.02, 0.007, -0.012], shadow: false });
    }
  }
  const fill = (k: number) => {
    f.visible = k > 0.015;
    const u = lo + (hi - lo) * Math.min(1, Math.max(k, 0));
    if (tall) { mesh.scale.set(0.94 + 0.06 * k, Math.max(u - lo, 0.001), 0.94 + 0.06 * k); mesh.position.y = lo; }
    else { const q = curve(u / h) - w - 0.0005; mesh.scale.set(q, 1, q); f.position.y = y0 + u; }
  };
  return { g, fill, color: (n) => { mesh.material = mat(n, tall ? "satin" : "gloss"); }, height: y0 + h, r, art, pearls, bits };
}
/** One cup on its own. userData.fill(0..1) sets the level (starts at 0.9); milktea has pearls, tea has dates and flowers only through userData.extras(true). */
export function buildCup(kind: CupKind): Piece {
  const c = cup(kind), g = c.g;
  finish(g); c.fill(0.9);
  if (c.art && kind === "latte") c.art.visible = true;
  if (c.pearls) c.pearls.visible = true;
  const p = done(`cup-${kind}`, g, { footprint: [0.16, 0.16], height: c.height, mount: "surface", anchors: [] });
  p.userData.fill = c.fill;
  p.userData.extras = (on: boolean) => { for (const o of [c.art, c.pearls, c.bits]) if (o) o.visible = on; };
  return p;
}

/* ---------- coffee machine ---------- */
interface Machine { act: Act; /** where the coffee falls from, and the cup's place */ spout: P3; tray: P3; light: THREE.MeshStandardMaterial }
function coffeeMachine(g: THREE.Group): Machine {
  const body = mat("terracotta", "satin"), steel = mat("steel", "metal"), dark = mat("charcoal", "satin"), wood = mat("walnut", "satin"), cream = mat("cream", "satin"), W = 0.36;
  for (const x of [-0.13, 0.13]) for (const z of [-0.15, 0.15]) put(g, cyl(0.018, 0.014, 0.02, 10), dark, { at: [x, 0.01, z] });
  // C-shaped body, drawn from the side
  put(g, plate([[0.2, 0.016, 0.022], [0.205, 0.075, 0.024], [0.005, 0.075, 0.018], [0.0, 0.295, 0.03], [0.15, 0.295, 0.03], [0.18, 0.445, 0.075], [-0.2, 0.445, 0.085], [-0.205, 0.016, 0.03]], W, 0.03, [], 6), body, { rot: [0, -Math.PI / 2, 0] });
  // cream cheeks
  for (const s of [-1, 1]) put(g, plate([[-0.165, 0.055, 0.03], [-0.035, 0.055, 0.02], [-0.04, 0.335, 0.05], [0.135, 0.335, 0.02], [0.145, 0.405, 0.045], [-0.165, 0.405, 0.055]], 0.012, 0.005, [], 3), cream, { at: [s * (W / 2 + 0.001), 0, 0], rot: [0, -Math.PI / 2, 0], shadow: false });
  put(g, tb(0.27, 0.19, 0.008, 0.004), steel, { at: [0, 0.18, 0.006], shadow: false });
  // drip tray
  put(g, slab(0.29, 0.175, 0.022, 0.03, 0.006, 4), steel, { at: [0, 0.088, 0.1] });
  put(g, slab(0.25, 0.135, 0.006, 0.018, 0.002, 4), dark, { at: [0, 0.0905, 0.1], shadow: false });
  for (let i = 0; i < 7; i++) put(g, cyl(0.0042, 0.0042, 0.128, 6), steel, { at: [-0.105 + i * 0.035, 0.0915, 0.1], rot: [Math.PI / 2, 0, 0], shadow: false });
  // group head, portafilter with a wooden handle
  put(g, lathe([[0, 0], [0.047, 0], [0.052, 0.012], [0.05, 0.04], [0.058, 0.05], [0.058, 0.062]], 18), steel, { at: [0, 0.243, 0.09] });
  put(g, lathe([[0, -0.012], [0.03, -0.01], [0.041, 0.004], [0.043, 0.028], [0, 0.028]], 15), steel, { at: [0, 0.217, 0.09] });
  put(g, cyl(0.011, 0.008, 0.02, 10), steel, { at: [0, 0.2, 0.09] });
  put(g, cyl(0.009, 0.011, 0.05, 10), steel, { at: [0, 0.226, 0.148], rot: [Math.PI / 2 + 0.08, 0, 0] });
  put(g, lathe([[0, 0], [0.011, 0.002], [0.0145, 0.02], [0.017, 0.07], [0.0185, 0.1], [0.012, 0.113], [0, 0.115]], 12), wood, { at: [0, 0.224, 0.17], rot: [Math.PI / 2 + 0.12, 0, 0] });
  // face: gauge, two toggles, lamp
  const face = new THREE.Group(); face.position.set(0, 0.366, 0.1665); face.rotation.x = -Math.atan2(0.03, 0.15) * -1; g.add(face);
  const light = own("butter", { roughness: 0.4 }, "glowWarm");
  put(face, lathe([[0, 0], [0.041, 0], [0.043, 0.012], [0.036, 0.018], [0.034, 0.012], [0, 0.012]], 18), mat("brass", "metal"), { rot: [Math.PI / 2, 0, 0] });
  put(face, cyl(0.034, 0.034, 0.003, 20), mat("porcelain", "satin"), { at: [0, 0, 0.0135], rot: [Math.PI / 2, 0, 0], shadow: false });
  put(face, tb(0.004, 0.027, 0.003, 0.001), dark, { at: [0.007, 0.007, 0.0165], rot: [0, 0, -0.7], shadow: false });
  for (const x of [-0.105, 0.105]) { put(face, lathe([[0, 0], [0.018, 0], [0.016, 0.008], [0, 0.009]], 14), steel, { at: [x, -0.004, 0], rot: [Math.PI / 2, 0, 0], shadow: false }); put(face, caps(0.0058, 0.02, 3, 8), mat("cream", "satin"), { at: [x, 0.004, 0.018], rot: [Math.PI / 2 - 0.5, 0, 0], shadow: false }); }
  put(face, sph(0.0085, 10, 7), light, { at: [0.062, 0.018, 0.001], shadow: false });
  // steam wand and its wooden knob
  put(g, tube([[0.165, 0.315, 0.1], [0.215, 0.318, 0.11], [0.226, 0.27, 0.125], [0.222, 0.17, 0.14], [0.214, 0.115, 0.155]], 0.0068, 18, 7), steel);
  put(g, sph(0.0095, 8, 6), steel, { at: [0.214, 0.114, 0.155] });
  put(g, lathe([[0, 0], [0.012, 0], [0.012, 0.014], [0.026, 0.018], [0.027, 0.034], [0, 0.038]], 14), wood, { at: [W / 2 - 0.002, 0.37, 0.05], rot: [0, 0, -Math.PI / 2] });
  // bean hopper
  const hx = -0.075, hz = -0.055, hy = 0.44;
  put(g, lathe([[0.062, 0], [0.066, 0.004], [0.062, 0.018], [0.055, 0.02]], 15), steel, { at: [hx, hy, hz] });
  put(g, lathe([[0.052, 0.014], [0.085, 0.07], [0.088, 0.13], [0.084, 0.13]], 18), clear(), { at: [hx, hy, hz], shadow: false });
  put(g, lathe([[0, 0.015], [0.048, 0.016], [0.078, 0.07], [0.079, 0.085], [0, 0.09]], 18), wood, { at: [hx, hy, hz], shadow: false });
  for (let i = 0; i < 8; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / 8) * 0.062; put(g, sph(0.0145, 6, 4), wood, { at: [hx + Math.cos(a) * q, hy + 0.09, hz + Math.sin(a) * q], scale: [1.25, 0.75, 0.9], rot: [0, a * 1.9, 0], shadow: false }); }
  put(g, lathe([[0.09, 0.128], [0.093, 0.136], [0.09, 0.146], [0.03, 0.152], [0, 0.152]], 18), cream, { at: [hx, hy, hz] });
  put(g, lathe([[0.007, 0.15], [0.008, 0.158], [0.015, 0.166], [0.012, 0.177], [0, 0.18]], 12), wood, { at: [hx, hy, hz], shadow: false });
  // cup rail with two warm cups
  put(g, piping(0.13, 0.2, 0.04, 0.0045), mat("brass", "metal"), { at: [0.09, hy + 0.034, -0.06], shadow: false });
  for (const [x, z] of [[0.035, -0.14], [0.145, -0.14], [0.035, 0.02], [0.145, 0.02]] as const) put(g, cyl(0.004, 0.004, 0.036, 6), mat("brass", "metal"), { at: [x, hy + 0.016, z], shadow: false });
  for (const z of [-0.105, -0.015]) put(g, lathe([[0.0425, 0], [0.038, 0.03], [0.026, 0.049], [0.019, 0.055], [0, 0.055]], 14), mat("porcelain", "gloss"), { at: [0.09, hy + 0.003, z] });
  return { act: (k) => { light.emissiveIntensity = k * 2; }, spout: [0, 0.19, 0.09], tray: [0, 0.092, 0.09], light };
}
/** 咖啡機. 0.42 x 0.62 x 0.42, stands on a worktop. animate / acts.咖啡機: k fills the cup, with coffee stream and steam. */
export function buildCoffeeMachine(): Piece {
  const g = new THREE.Group(), m = coffeeMachine(g), c = cup("coffee", false);
  c.g.name = "mv-cup"; c.g.position.set(...m.tray); g.add(c.g);
  const pour = stream(g, m.spout, 0.09, 0.0055, "walnut"), st = steam(g, [m.tray[0], m.tray[1] + 0.08, m.tray[2] + 0.02], 3, 0.026, 0.18);
  finish(g);
  const act: Act = (k, t) => { m.act(k, t); pour(k > 0.05 && k < 0.98 ? 1 : 0, t); c.fill(k); st(k > 0.4 ? k : 0, t); };
  const p = done("coffee-machine", g, { label: "咖啡機", footprint: [0.42, 0.42], height: 0.62, mount: "surface", anchors: [user(0.21 + 0.38)] }, act);
  p.userData.acts = { 咖啡機: act };
  return p;
}

/* ---------- kettle ---------- */
interface Pot { node: THREE.Group; tip: P3; act: Act }
function kettle(g: THREE.Group, at: P3 = [0, 0, 0]): Pot {
  const dark = mat("charcoal", "satin"), body = mat("butter", "satin"), steel = mat("steel", "metal"), wood = mat("walnut", "satin"), brass = mat("brass", "metal");
  const base = new THREE.Group(); base.position.set(...at); g.add(base);
  const lamp = own("apricot", { roughness: 0.4 }, "terracotta");
  put(base, lathe([[0.108, 0], [0.114, 0.008], [0.11, 0.022], [0.09, 0.026], [0, 0.026]], 20), dark);
  put(base, tb(0.05, 0.007, 0.02, 0.0034), lamp, { at: [0, 0.013, 0.108], shadow: false });
  const k = group(g, "mv-kettle", [at[0], at[1] + 0.026, at[2]]);
  put(k, lathe([[0, 0], [0.09, 0], [0.098, 0.006], [0.098, 0.014]], 21), steel);
  put(k, lathe([[0.098, 0.013], [0.105, 0.03], [0.106, 0.06], [0.096, 0.115], [0.077, 0.168], [0.064, 0.192], [0.062, 0.2]], 21), body);
  put(k, lathe([[0.064, 0.198], [0.067, 0.203], [0.063, 0.21], [0.04, 0.222], [0.014, 0.227], [0, 0.227]], 20), steel);
  put(k, lathe([[0.008, 0.224], [0.008, 0.234], [0.019, 0.243], [0.018, 0.257], [0, 0.263]], 14), wood);
  put(k, tube([[0.088, 0.05, 0], [0.13, 0.056, 0], [0.155, 0.09, 0], [0.16, 0.15, 0], [0.175, 0.192, 0], [0.215, 0.202, 0]], 0.0115, 20, 8), steel);
  put(k, torus(0.0125, 0.003, 6, 12), brass, { at: [0.213, 0.202, 0], rot: [0, Math.PI / 2, 0], shadow: false });
  put(k, tube([[-0.066, 0.178, 0], [-0.1, 0.2, 0], [-0.15, 0.198, 0], [-0.172, 0.155, 0], [-0.166, 0.1, 0], [-0.148, 0.062, 0]], 0.0145, 18, 8), wood);
  put(k, sph(0.015, 10, 7), wood, { at: [-0.147, 0.061, 0] });
  put(k, cyl(0.009, 0.009, 0.05, 8), brass, { at: [-0.082, 0.184, 0], rot: [0, 0, Math.PI / 2 - 0.45], shadow: false });
  const st = steam(k, [0.22, 0.215, 0], 4, 0.04, 0.3), home = k.position.clone();
  return { node: k, tip: [0.222, 0.202, 0], act: (v, t) => { lamp.emissiveIntensity = v * 2.2; st(v, t); if (v > 0.02) k.position.set(home.x + Math.sin(t * 40) * 0.0022 * v, home.y + Math.abs(Math.sin(t * 31)) * 0.0012 * v, home.z); else k.position.copy(home); } };
}
/** 燒水器 (shown name 燒水壺). 0.4 x 0.29 x 0.23. acts.燒水器: lamp, steam and a slight shake while k is up. */
export function buildKettle(): Piece {
  const g = new THREE.Group(), k = kettle(g);
  finish(g);
  const p = done("kettle", g, { label: "燒水器", footprint: [0.4, 0.23], height: 0.29, mount: "surface", anchors: [user(0.115 + 0.4)] }, k.act);
  p.userData.acts = { 燒水器: k.act };
  return p;
}

/* ---------- milk-tea pot, pearl jar ---------- */
function teaPot(g: THREE.Group, at: P3 = [0, 0, 0]): Pot & { bubbles: Fx } {
  const wood = mat("walnut", "satin"), brass = mat("brass", "metal"), tea = mat("honey", "satin");
  const s = new THREE.Group(); s.position.set(...at); g.add(s);
  // warmer: wooden dish, brass ring on four legs, a candle
  put(s, lathe([[0.095, 0], [0.105, 0.008], [0.103, 0.018], [0.088, 0.02], [0, 0.014]], 20), wood);
  put(s, torus(0.082, 0.0055, 7, 28), brass, { at: [0, 0.082, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; put(s, cyl(0.005, 0.005, 0.07, 7), brass, { at: [Math.cos(a) * 0.082, 0.048, Math.sin(a) * 0.082], shadow: false }); }
  const flame = own("butter", {}, "glowWarm"); flame.emissiveIntensity = 0.5;
  put(s, cyl(0.026, 0.026, 0.022, 14), mat("cream", "satin"), { at: [0, 0.025, 0] });
  put(s, sph(0.009, 8, 7), flame, { at: [0, 0.047, 0], scale: [0.8, 1.6, 0.8], shadow: false });
  const p = group(g, "mv-pot", [at[0], at[1] + 0.084, at[2]]);
  const B: [number, number][] = [[0, 0], [0.068, 0], [0.09, 0.012], [0.108, 0.04], [0.113, 0.07], [0.106, 0.105], [0.086, 0.137], [0.062, 0.155], [0.058, 0.162]];
  put(p, lathe([[0, 0.005], [0.065, 0.005], [0.086, 0.017], [0.103, 0.043], [0.1075, 0.07], [0.102, 0.1], [0.097, 0.11], [0, 0.11]], 20), tea);
  put(p, lathe(B, 24), clear(), { shadow: false });
  put(p, torus(0.059, 0.004, 6, 24), clear(), { at: [0, 0.162, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  put(p, lathe([[0, 0.158], [0.054, 0.16], [0.063, 0.166], [0.06, 0.175], [0.03, 0.183], [0.009, 0.185], [0.008, 0.192], [0.018, 0.2], [0.016, 0.213], [0, 0.217]], 18), wood);
  put(p, tube([[0.098, 0.05, 0], [0.14, 0.066, 0], [0.158, 0.1, 0], [0.172, 0.135, 0], [0.198, 0.15, 0]], 0.0125, 14, 7), clear(), { shadow: false });
  put(p, tube([[0.098, 0.05, 0], [0.138, 0.066, 0], [0.156, 0.1, 0]], 0.0085, 7, 5), tea, { shadow: false });
  put(p, tube([[-0.09, 0.128, 0], [-0.13, 0.15, 0], [-0.172, 0.138, 0], [-0.182, 0.09, 0], [-0.158, 0.046, 0], [-0.1, 0.034, 0]], 0.0115, 18, 8), wood);
  const bubbles = foam(p, [0, 0.112, 0], 0.15, 0.15, 9, 0.015, "sand"), st = steam(p, [0, 0.215, 0], 3, 0.034, 0.24);
  return { node: p, tip: [0.203, 0.151, 0], bubbles, act: (k, t) => { bubbles(k, t); st(k, t); flame.emissiveIntensity = 0.5 + k * (1.2 + Math.sin(t * 11) * 0.25); } };
}
/** Glass jar with a wooden lid. */
function jar(g: THREE.Group, at: P3, what: "pearls" | "beans" | "dates" | "flowers", h = 0.13, r = 0.05) {
  const j = new THREE.Group(); j.position.set(...at); g.add(j);
  put(j, lathe([[r * 0.93, 0], [r, 0.008], [r, h * 0.8], [r * 0.84, h * 0.94]], 15), clear(), { shadow: false });
  put(j, lathe([[r * 0.93, h - 0.003], [r * 0.95, h + 0.018], [r * 0.86, h + 0.024], [0, h + 0.024]], 15), mat("honey", "satin"));
  const c: ColorName = what === "pearls" ? "ink" : what === "beans" ? "walnut" : what === "dates" ? "terracotta" : "butter", q = r * 0.91, top = h * (what === "flowers" ? 0.6 : 0.62);
  put(j, lathe([[q * 0.97, 0.006], [q, top], [q * 0.8, top + 0.006], [0, top + 0.009]], 14), mat(c, what === "pearls" ? "gloss" : "satin"), { shadow: false });
  const s = r * 0.27;
  for (let i = 0; i < 9; i++) { const a = i * 2.4, d = Math.sqrt((i + 0.5) / 9) * (q - s * 0.6); put(j, sph(s, 6, 3), mat(c, what === "pearls" ? "gloss" : "satin"), { at: [Math.cos(a) * d, top + 0.004, Math.sin(a) * d], scale: what === "dates" ? [1.35, 0.9, 0.9] : [1, 0.9, 1], rot: [0, a, 0], shadow: false }); }
}
/** 奶茶站 (shown name 奶茶壺): pot on its warmer, jar of pearls, tall cup with a fat straw. 0.62 x 0.3 x 0.26. acts.奶茶站: tea bubbles, cup fills with k. */
export function buildMilkTeaPot(): Piece {
  const g = new THREE.Group(), pot = teaPot(g, [-0.1, 0, 0]), c = cup("milktea");
  jar(g, [0.13, 0, -0.09], "pearls");
  c.g.name = "mv-cup"; c.g.position.set(0.215, 0, 0.03); g.add(c.g);
  finish(g);
  if (c.pearls) c.pearls.visible = true; c.fill(1);
  const act: Act = (k, t) => pot.act(k, t);
  const p = done("milk-tea-pot", g, { label: "奶茶站", footprint: [0.62, 0.28], height: 0.31, mount: "surface", anchors: [user(0.14 + 0.4)] }, act);
  p.userData.acts = { 奶茶站: act };
  p.userData.fill = c.fill;
  return p;
}

/* ---------- drinks station ---------- */
export type DrinkKind = "coffee-americano" | "coffee-latte" | "milktea" | "milktea-pearl" | "tea" | "wellness-tea";
interface Station { acts: Record<string, Act>; setDrink: (kind: DrinkKind | null, phase: number, t: number) => void }
/** Lift a pot, carry its spout over a cup and tip it. p = 0 home .. 1 pouring. Turns around z, spout towards +x. */
function tip(n: THREE.Group, home: THREE.Vector3, spout: P3, goal: P3, tilt: number, p: number) {
  const e = ease(p), a = tilt * ease(ramp(p, 0.45, 1)), c = Math.cos(a), s = Math.sin(a);
  n.rotation.z = -a;
  const x = goal[0] - (spout[0] * c + spout[1] * s), y = goal[1] - (-spout[0] * s + spout[1] * c);
  n.position.set(home.x + (x - home.x) * e, home.y + (y - home.y) * e + Math.sin(Math.PI * Math.min(1, e)) * 0.05, home.z + (goal[2] - home.z) * e);
}
function station(g: THREE.Group, y = 0): Station {
  const root = new THREE.Group(); root.position.y = y; g.add(root);
  const oak = mat("oak", "satin"), T = 0.034; // tray top
  put(root, slab(1.5, 0.48, 0.022, 0.06, 0.005, 5), oak, { at: [0, T, 0] });
  put(root, plate(rect(-0.76, -0.25, 0.76, 0.25, 0.07), 0.026, 0.005, [rect(-0.742, -0.232, 0.742, 0.232, 0.053)], 5), mat("honey", "satin"), { at: [0, T - 0.004, 0], rot: [-Math.PI / 2, 0, 0] });
  for (const x of [-0.6, 0.6]) put(root, tb(0.07, 0.014, 0.36, 0.006), mat("honey", "satin"), { at: [x, 0.007, 0] });
  const mg = new THREE.Group(); mg.position.set(-0.03, T, -0.03); root.add(mg);
  const m = coffeeMachine(mg), k = kettle(root, [-0.545, T, -0.03]), pot = teaPot(root, [0.425, T, -0.03]);
  const at = (p: P3): P3 => [p[0] - 0.03, p[1] + T, p[2] - 0.03];
  const cc = cup("coffee", false), cp = at(m.tray); cc.g.name = "mv-cup-coffee"; cc.g.position.set(...cp); root.add(cc.g);
  const tc = cup("tea"), tp: P3 = [-0.305, T, 0.13]; tc.g.name = "mv-cup-tea"; tc.g.position.set(...tp); root.add(tc.g);
  const mc = cup("milktea"), mp: P3 = [0.655, T, 0.09]; mc.g.name = "mv-cup-milktea"; mc.g.position.set(...mp); root.add(mc.g);
  jar(root, [0.66, T, -0.14], "pearls"); jar(root, [-0.29, T, -0.14], "dates", 0.12, 0.046);
  // milk jug
  const jug = group(root, "mv-jug", [0.235, T, 0.14]), jh = jug.position.clone();
  put(jug, lathe([[0.043, 0], [0.046, 0.006], [0.045, 0.04], [0.036, 0.08], [0.041, 0.1], [0.037, 0.1], [0.032, 0.08], [0.0, 0.074]], 14), mat("steel", "metal"));
  put(jug, cyl(0.032, 0.032, 0.004, 18), mat("cream", "satin"), { at: [0, 0.08, 0], shadow: false });
  put(jug, lathe([[0, 0], [0.012, 0.004], [0.016, 0.02], [0.013, 0.022], [0, 0.008]], 10), mat("steel", "metal"), { at: [-0.038, 0.08, 0], rot: [0, 0, 0.5], shadow: false });
  put(jug, tube([[0.036, 0.09, 0], [0.066, 0.092, 0], [0.072, 0.06, 0], [0.06, 0.03, 0], [0.043, 0.024, 0]], 0.0055, 16, 7), mat("steel", "metal"));
  // liquids
  const coffeeTop = at(m.spout), coffee = stream(root, coffeeTop, coffeeTop[1] - cp[1] - 0.012, 0.0055, "walnut");
  const milkGoal: P3 = [cp[0] + 0.012, cp[1] + 0.155, cp[2] + 0.028], milk = stream(root, milkGoal, 0.13, 0.0045, "cream");
  const teaGoal: P3 = [tp[0] - 0.004, tp[1] + 0.2, tp[2]], hot = stream(root, teaGoal, 0.175, 0.006, "apricot");
  const mtGoal: P3 = [mp[0] - 0.02, mp[1] + 0.27, mp[2]], milkTea = stream(root, mtGoal, 0.085, 0.0075, "honey");
  const s1 = steam(root, [cp[0], cp[1] + 0.085, cp[2] + 0.02], 3, 0.026, 0.18), s2 = steam(root, [tp[0], tp[1] + 0.09, tp[2]], 3, 0.028, 0.2);
  const kh = k.node.position.clone(), ph = pot.node.position.clone();
  const carry = (p: number, a: number, b: number) => Math.min(ramp(p, a, a + 0.14), 1 - ramp(p, b, b + 0.08));
  const setDrink: Station["setDrink"] = (kind, p, t) => {
    const cof = kind === "coffee-americano" || kind === "coffee-latte", latte = kind === "coffee-latte", tea = kind === "tea" || kind === "wellness-tea", mt = kind === "milktea" || kind === "milktea-pearl";
    m.act(cof && p < 0.98 ? 1 : 0, t);
    coffee(cof && p > 0.35 && p < 0.92 ? 1 : 0, t); milk(latte && p > 0.68 && p < 0.92 ? 1 : 0, t);
    cc.fill(cof ? ramp(p, 0.33, 0.95) : 0); cc.color(latte && p > 0.74 ? "oak" : "walnut"); if (cc.art) cc.art.visible = latte && p > 0.93;
    s1(cof && p > 0.4 ? 1 : 0, t);
    // milk jug: mirrored pour, spout towards -x
    const j = latte ? carry(p, 0.54, 0.92) : 0, e = ease(j), a = 0.95 * ease(ramp(j, 0.45, 1)), c = Math.cos(a), s = Math.sin(a), sx = -0.05, sy = 0.1;
    jug.rotation.z = a; jug.position.set(jh.x + (milkGoal[0] - (sx * c - sy * s) - jh.x) * e, jh.y + (milkGoal[1] - (sx * s + sy * c) - jh.y) * e, jh.z + (milkGoal[2] - jh.z) * e);
    // kettle boils, then pours
    k.act(tea && p < 0.4 ? ramp(p, 0, 0.08) : 0, t);
    if (tea && p >= 0.4) tip(k.node, kh, k.tip, teaGoal, 0.72, carry(p, 0.4, 0.9)); else k.node.rotation.z = 0;
    hot(tea && p > 0.53 && p < 0.91 ? 1 : 0, t); tc.fill(tea ? ramp(p, 0.53, 0.93) : 0); tc.color(kind === "wellness-tea" ? "apricot" : "honey");
    if (tc.bits) { tc.bits.visible = kind === "wellness-tea" && p > 0.62; tc.bits.rotation.y = t * 0.4; }
    s2(tea && p > 0.6 ? 1 : 0, t);
    // milk tea simmers, then pours over the pearls
    pot.act(mt && p < 0.9 ? 1 : 0, t);
    tip(pot.node, ph, pot.tip, mtGoal, 0.72, mt ? carry(p, 0.42, 0.9) : 0);
    milkTea(mt && p > 0.55 && p < 0.91 ? 1 : 0, t); mc.fill(mt ? ramp(p, 0.55, 0.93) : 0); if (mc.pearls) mc.pearls.visible = kind === "milktea-pearl" && p > 0.5;
  };
  const acts: Record<string, Act> = {
    燒水器: k.act,
    咖啡機: (v, t) => { m.act(v, t); coffee(v > 0.05 && v < 0.98 ? 1 : 0, t); cc.fill(v); s1(v > 0.4 ? v : 0, t); },
    奶茶站: pot.act,
  };
  return { acts, setDrink };
}
/** Whole drinks station on an oak tray, for a 0.62 deep worktop (y = 0 on the worktop). 1.52 x 0.66 x 0.5.
    acts: 燒水器, 咖啡機, 奶茶站. userData.setDrink(kind, phase 0..1, t); call it with null to clear.
    Feet of the "use-…" anchors: 0.78 below, on the floor in front of the counter. */
export function buildDrinksStation(): Piece {
  const g = new THREE.Group(), s = station(g);
  finish(g);
  const all: Act = (k, t) => { for (const f of Object.values(s.acts)) f(k, t); }, z = 0.31 + 0.36;
  const p = done("drinks-station", g, { label: "咖啡機", footprint: [1.52, 0.5], height: 0.66, mount: "surface", anchors: [user(z, "use-kettle", -0.5), user(z, "use-coffee", 0), user(z, "use-milktea", 0.5)] }, all);
  p.userData.acts = s.acts; p.userData.setDrink = s.setDrink; s.setDrink(null, 0, 0);
  return p;
}
/** The same station on its own pine and oak cabinet, standing on the floor. 1.66 x 0.62, worktop at 0.78. Extra act 茶水櫃門 opens its two doors. */
export function buildDrinksCart(): Piece {
  const g = new THREE.Group(), pine = mat("pine", "satin"), oak = mat("oak", "satin"), cream = mat("cream", "satin"), brass = mat("brass", "metal"), W = 1.66, D = 0.6, top = SIZE.counterH, y0 = 0.12;
  put(g, slab(W, D + 0.02, 0.045, 0.06, 0.014, 6), cream, { at: [0, top, 0] });
  // carcass with an open middle bay
  const yT = top - 0.045, hh = yT - y0, bay = 0.25;
  put(g, plate(rect(-W / 2 + 0.03, y0, W / 2 - 0.03, yT, 0.05, 0.03), D - 0.07, 0.014, [rect(-bay, y0 + 0.05, bay, yT - 0.045, 0.03), rect(-W / 2 + 0.075, y0 + 0.05, -bay - 0.045, yT - 0.045, 0.02), rect(bay + 0.045, y0 + 0.05, W / 2 - 0.075, yT - 0.045, 0.02)], 5), pine, { at: [0, 0, -0.03] });
  put(g, tb(W - 0.12, hh - 0.04, 0.02, 0.006), oak, { at: [0, y0 + hh / 2, -D / 2 + 0.03] });
  put(g, tb(2 * bay + 0.02, 0.022, D - 0.12, 0.008), oak, { at: [0, y0 + hh * 0.52, -0.03] });
  for (const x of [-W / 2 + 0.13, W / 2 - 0.13]) for (const z of [-D / 2 + 0.1, D / 2 - 0.12]) put(g, leg(y0 + 0.01, 0.034, 0.021, 10), mat("honey", "satin"), { at: [x, y0 + 0.01, z] });
  // things in the bay
  const f1 = y0 + 0.052, f2 = y0 + hh * 0.52 + 0.011;
  jar(g, [-0.16, f2, 0.02], "beans", 0.15, 0.055); jar(g, [-0.03, f2, 0.03], "flowers", 0.13, 0.05);
  for (let i = 0; i < 2; i++) put(g, lathe([[0.038, 0], [0.046, 0.08], [0.041, 0.08], [0.036, 0.03], [0, 0.026]], 14), mat(i ? "sky" : "blush", "gloss"), { at: [0.12, f2 + i * 0.055, 0.02] });
  put(g, cushion(0.42, 0.15, 0.36, 0.05, 0.012, 1), mat("sand", "fabric"), { at: [0, f1 + 0.076, 0.0] });
  put(g, piping(0.4, 0.34, 0.06, 0.012), mat("honey", "fabric"), { at: [0, f1 + 0.15, 0.0] });
  for (const [x, c] of [[-0.1, "cream"], [0, "blush"], [0.1, "cream"]] as const) put(g, cushion(0.085, 0.09, 0.25, 0.035, 0.01, 0), mat(c, "fabric"), { at: [x, f1 + 0.16, 0], shadow: false });
  // behind the doors: shown only while they are open
  const inn = group(g, "mv-stock"); inn.visible = false;
  for (const s of [-1, 1]) {
    put(inn, tb(0.44, 0.018, 0.42, 0.006), oak, { at: [s * 0.525, y0 + hh * 0.5, -0.05], shadow: false });
    for (let n = 0; n < 5; n++) put(inn, lathe(n < 4 ? [[0.06, 0], [0.108, 0.018], [0.098, 0.0205]] : [[0.06, 0], [0.108, 0.018], [0.105, 0.022], [0.058, 0.007], [0, 0.007]], 15), mat(n % 2 ? "sky" : "porcelain", "gloss"), { at: [s * 0.42, f1 + n * 0.015, 0], shadow: false });
    for (let n = 0; n < 3; n++) put(inn, lathe(n < 2 ? [[0.035, 0], [0.075, 0.05], [0.062, 0.044]] : [[0.035, 0], [0.075, 0.05], [0.07, 0.05], [0.032, 0.008], [0, 0.007]], 14), mat(n % 2 ? "cream" : "sage", "gloss"), { at: [s * 0.62, f1 + n * 0.024, 0], shadow: false });
    for (let n = 0; n < 4; n++) put(inn, lathe([[0.031, 0], [0.042, 0.11], [0.037, 0.108], [0, 0.07]], 12), mat((["blush", "cream", "butter", "sky"] as const)[n]!, "gloss"), { at: [s * (0.38 + n * 0.096), y0 + hh * 0.5 + 0.01, 0.0], shadow: false });
  }
  // doors
  const dw = W / 2 - 0.05 - bay - 0.028, doors: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const q = -s, d = group(g, s < 0 ? "mv-door-left" : "mv-door-right", [s * (W / 2 - 0.045), 0, D / 2 - 0.065]);
    const a = q * 0.004, b = q * dw, i = q * 0.055, j = q * (dw - 0.05);
    put(d, plate([[a, y0 + 0.022, 0.03], [b, y0 + 0.022, 0.03], [b, yT - 0.018, 0.03], [a, yT - 0.018, 0.03]], 0.034, 0.01, [[[i, y0 + 0.075, 0.03], [j, y0 + 0.075, 0.03], [j, yT - 0.07, 0.03], [i, yT - 0.07, 0.03]]], 5), pine, { at: [0, 0, 0.018] });
    put(d, tb(dw - 0.08, hh - 0.12, 0.014, 0.005), pine, { at: [q * (dw / 2 + 0.002), y0 + hh / 2 + 0.002, 0.012] });
    put(d, lathe([[0, 0], [0.008, 0], [0.008, 0.012], [0.02, 0.02], [0.019, 0.032], [0, 0.036]], 14), brass, { at: [q * (dw - 0.026), y0 + hh * 0.62, 0.034], rot: [Math.PI / 2, 0, 0] });
    doors.push(d);
  }
  const s = station(g, top);
  finish(g);
  const all: Act = (k, t) => { for (const f of Object.values(s.acts)) f(k, t); }, z = D / 2 + 0.37;
  const p = done("drinks-cart", g, { label: "咖啡機", footprint: [W, 0.62], height: top + 0.66, anchors: [user(z, "use-kettle", -0.5), user(z, "use-coffee", 0), user(z, "use-milktea", 0.5)] }, all);
  p.userData.acts = { ...s.acts, 茶水櫃門: ((k) => { inn.visible = k > 0.005; doors[0]!.rotation.y = -ease(k) * 1.8; doors[1]!.rotation.y = ease(k) * 1.8; }) as Act };
  p.userData.setDrink = s.setDrink; s.setDrink(null, 0, 0);
  return p;
}
