/* Windows, curtains, the glass wall to the balcony, skirting, wall caps and the balcony railing.
   Convention: the wall runs along x, its middle plane is z = 0 (faces at ±t/2), +Z is the room side, y = 0 the floor.
   Every size is an option; corners and edge radii never stretch. Skirting: back at z = 0. Wall cap: underside at y = 0. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { C, cyl, lathe, mat, mergeStatic, piece, put, sph, torus } from "../shared/kit";
import type { ColorName, Piece } from "../shared/kit";
import { pipe, roundRect, slab } from "../master-suite/shapes";

type P2 = [number, number];
type P3 = [number, number, number];
const TAU = Math.PI * 2;
const sat = (k: number) => Math.min(1, Math.max(0, k));
const smooth = (k: number) => { k = sat(k); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const rnd = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/* ---- helpers ---- */

const store = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  let g = store.get(k);
  if (!g) store.set(k, (g = make()));
  return g;
};
const toGeo = (pos: number[], idx: number[]): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};
/** Skin over rows of points. wrapRow: the rows are closed loops; wrapAll: the last row joins the first. Caps get their own flat normal. */
function skin(rows: P3[][], o: { wrapRow?: boolean; wrapAll?: boolean; flip?: boolean; cap0?: boolean; cap1?: boolean } = {}): THREE.BufferGeometry {
  const n = rows[0]!.length, pos: number[] = [], idx: number[] = [];
  const tri = (a: number, b: number, c: number) => (o.flip ? idx.push(a, c, b) : idx.push(a, b, c));
  for (const r of rows) for (const p of r) pos.push(...p);
  const R = rows.length, rr = o.wrapAll ? R : R - 1, nn = o.wrapRow ? n : n - 1;
  for (let r = 0; r < rr; r++) for (let i = 0; i < nn; i++) {
    const a = r * n + i, b = r * n + ((i + 1) % n), c = ((r + 1) % R) * n + i, d = ((r + 1) % R) * n + ((i + 1) % n);
    tri(a, b, c); tri(b, d, c);
  }
  const cap = (r: number, first: boolean) => {
    const base = pos.length / 3; for (const p of rows[r]!) pos.push(...p);
    for (let i = 1; i < n - 1; i++) if (first) tri(base, base + i + 1, base + i); else tri(base, base + i, base + i + 1);
  };
  if (o.cap0) cap(0, true);
  if (o.cap1) cap(R - 1, false);
  return toGeo(pos, idx);
}

/** Soft bar along x, centred: section h (y) by d (z), corner radius r; e0 / e1 = how far each end is rounded off (0 = flat, joins the next piece). */
function bar(len: number, h: number, d: number, r: number, e0 = 0, e1 = 0, seg = 2): THREE.BufferGeometry {
  return memo(`bar${[len, h, d, r, e0, e1, seg]}`, () => {
    const at = (x: number, e: number): P3[] => roundRect(d - e * 2, h - e * 2, Math.max(r - e, 0.004), seg).pts.map(([z, y]) => [x, y, z]);
    const rows: P3[][] = [];
    if (e0) { rows.push(at(-len / 2, e0), at(-len / 2 + e0 * 0.3, e0 * 0.3)); }
    rows.push(at(-len / 2 + e0, 0), at(len / 2 - e1, 0));
    if (e1) { rows.push(at(len / 2 - e1 * 0.3, e1 * 0.3), at(len / 2, e1)); }
    return skin(rows, { wrapRow: true, flip: true, cap0: true, cap1: true });
  });
}

/* ---- openings ---- */

export interface Opening { w: number; h: number; y: number; arch: number; style: "arch" | "square" }
/** Outline of an opening, counter-clockwise seen from the room, moved outwards by `off` (negative: inwards). Always the same number of points per style. */
function ringOf(o: Opening, off: number, r0 = 0.05, rMin = 0.045): P2[] {
  const pts: P2[] = [], a = o.w / 2 + off, y0 = o.y - off, r = Math.max(r0 + off, rMin);
  const arc = (cx: number, cy: number, rad: number, a0: number, a1: number, n: number, skipEnds = false) => {
    for (let i = skipEnds ? 1 : 0; i <= (skipEnds ? n - 1 : n); i++) { const t = a0 + ((a1 - a0) * i) / n; pts.push([cx + Math.cos(t) * rad, cy + Math.sin(t) * rad]); }
  };
  const Q = Math.PI / 2;
  arc(a - r, y0 + r, r, -Q, 0, 3);
  if (o.style === "arch") {
    // three-centred arch: soft shoulders, wide curve on top
    const A = o.w / 2, H = Math.min(Math.max(o.arch, 0.08), A), ys = o.y + o.h - H;
    const s = H >= A - 0.01 ? A - 0.001 : H * mix(0.62, 1, Math.pow(H / A, 3)), d = H - s < 0.002 ? 0 : ((A - s) ** 2 - (H - s) ** 2) / (2 * (H - s)), R = H + d, th = Math.atan2(d, A - s);
    const rs = Math.max(s + off, 0.03);
    arc(A + off - rs, ys, rs, 0, th, 4);
    arc(0, ys - d, R + off, th, Math.PI - th, 8, true);
    arc(-A - off + rs, ys, rs, Math.PI - th, Math.PI, 4);
  } else {
    const y1 = o.y + o.h + off;
    arc(a - r, y1 - r, r, 0, Q, 3); arc(-a + r, y1 - r, r, Q, Q * 2, 3);
  }
  arc(-a + r, y0 + r, r, Q * 2, Q * 3, 3);
  return pts;
}
/** The hole to cut into the wall for buildWindow with the same options (points in the wall's own x, y). The frame covers its edge by 0.06. */
export function windowOpening(o: WindowOpts = {}): THREE.Vector2[] {
  return ringOf(openingOf(o), 0).map(([x, y]) => new THREE.Vector2(x, y));
}
/** Sweeps a section ([offset from the opening's edge, z], counter-clockwise) round the opening. */
const sweep = (o: Opening, sec: P2[], closed: boolean, r0?: number, rMin?: number): THREE.BufferGeometry =>
  memo(`sw${JSON.stringify([o, sec, closed, r0, rMin])}`, () => skin(sec.map(([off, z]) => ringOf(o, off, r0, rMin).map(([x, y]): P3 => [x, y, z])), { wrapRow: true, wrapAll: closed }));
/** The part of a sash you can see: front, soft inner edge, back. */
const sashSection = (from: number, to: number, d: number, z: number): P2[] =>
  [[from, z + d], [to + 0.016, z + d], [to, z + d - 0.016], [to, z - d + 0.016], [to + 0.016, z - d], [from, z - d]];

/* ---- glass that knows day and night ---- */

const DAY = new THREE.Color(C.glass), NIGHT = new THREE.Color(C.denim).multiply(new THREE.Color(C.denim)); // deep evening blue out of the palette
const GLINT_DAY = new THREE.Color(C.porcelain), GLINT_NIGHT = new THREE.Color(C.glowWarm);
interface Pane { ring: P2[]; /** where the warm lamp reflection sits */ lamp: P2; lampA: number }
/** Panes, diagonal highlights and the evening reflection as three draw calls. Returns night(k). */
function glazing(g: THREE.Group, key: string, z: number, panes: Pane[], glints: P2[][]): (k: number) => void {
  const pane = memo(`gp${key}`, () => {
    const pos: number[] = [], idx: number[] = [];
    for (const p of panes) { const b = pos.length / 3; for (const [x, y] of p.ring) pos.push(x, y, z); for (let i = 1; i < p.ring.length - 1; i++) idx.push(b, b + i, b + i + 1); }
    return toGeo(pos, idx);
  });
  const shine = memo(`gs${key}`, () => {
    const pos: number[] = [], idx: number[] = [];
    for (const q of glints) for (const dz of [0.006, -0.006]) { const b = pos.length / 3; for (const [x, y] of q) pos.push(x, y, z + dz); for (let i = 1; i < q.length - 1; i++) if (dz > 0) idx.push(b, b + i, b + i + 1); else idx.push(b, b + i + 1, b + i); }
    return toGeo(pos, idx);
  });
  const glow = memo(`gg${key}`, () => {
    const pos: number[] = [], idx: number[] = [], col: number[] = [], c = new THREE.Color(C.glowWarm);
    for (const p of panes) {
      const b = pos.length / 3, n = p.ring.length;
      pos.push(p.lamp[0], p.lamp[1], z + 0.003); col.push(c.r, c.g, c.b, p.lampA);
      for (const [x, y] of p.ring) { pos.push(x, y, z + 0.003); col.push(c.r, c.g, c.b, 0); }
      for (let i = 0; i < n; i++) idx.push(b, b + 1 + i, b + 1 + ((i + 1) % n));
    }
    const o = toGeo(pos, idx); o.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); return o;
  });
  const mg = mat("glass", "glass").clone(), ms = mat("porcelain", "glass").clone(), mw = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mg.name = "window-glass"; mg.side = THREE.DoubleSide; ms.name = "window-shine"; ms.emissive.copy(GLINT_DAY); mw.name = "window-glow";
  const h = new THREE.Group(); h.name = "mv-glass"; g.add(h);
  const a = put(h, pane, mg, { shadow: false }), b = put(h, shine, ms, { shadow: false }), w = put(h, glow, mw, { shadow: false, name: "mv-evening" });
  a.receiveShadow = b.receiveShadow = w.receiveShadow = false; a.renderOrder = 1; w.renderOrder = 2; b.renderOrder = 3;
  const night = (k: number) => {
    k = smooth(k);
    mg.color.lerpColors(DAY, NIGHT, k); mg.emissive.lerpColors(DAY, NIGHT, k); mg.emissiveIntensity = mix(0.22, 0.75, k); mg.opacity = mix(0.4, 0.86, k);
    ms.color.lerpColors(GLINT_DAY, GLINT_NIGHT, k); ms.emissive.copy(ms.color); ms.emissiveIntensity = mix(0.5, 0.35, k); ms.opacity = mix(0.55, 0.16, k);
    mw.opacity = k; w.visible = k > 0.01;
  };
  night(0);
  return night;
}
/** Leaning highlight: bottom middle (x, y), height h, width w, lean = how far the top moves to the right. */
const glint = (x: number, y: number, h: number, w: number, lean = 0.5): P2[] => [[x - w / 2, y], [x + w / 2, y], [x + w / 2 + h * lean, y + h], [x - w / 2 + h * lean, y + h]];

/* ---- 1. window ---- */

export interface WindowOpts {
  /** size of the hole in the wall, arch included */ w?: number; h?: number; /** bottom of the hole above the floor */ y?: number; /** wall thickness */ t?: number;
  /** height of the curved part at the top; w / 2 makes a half circle */ arch?: number; style?: "arch" | "square";
  frame?: "oak" | "cream"; sill?: "plant" | "none"; /** pot colour */ pot?: ColorName;
  /** two leaves that can turn, as groups "mv-win-left" and "mv-win-right" with the hinge at their origin; they open outwards (-Z) */ leaves?: boolean;
}
const openingOf = ({ w = 1.2, h = 0.9, y = 0.75, arch = 0.18, style = "arch" }: WindowOpts): Opening => ({ w, h, y, arch: style === "arch" ? arch : 0, style });

function leafGeo(len: number, wid: number, bend: number): THREE.BufferGeometry {
  return memo(`leaf${[len, wid, bend]}`, () => {
    const rows: P3[][] = [];
    for (const [f, k] of [[0, 0.25], [0.4, 1], [0.78, 0.72], [1, 0.05]] as const) {
      const z = bend * f * f * len, y = len * f * (1 - 0.35 * bend * f), a = (wid / 2) * k, th = 0.006 * k + 0.001;
      rows.push([[-a, y, z + 0.3 * a], [0, y, z + th], [a, y, z + 0.3 * a], [0, y, z - th * 1.6]]);
    }
    return skin(rows, { wrapRow: true });
  });
}
/** Small bushy pot plant, about 0.24 high. */
function sillPlant(pot: ColorName): THREE.Group {
  const g = new THREE.Group();
  put(g, lathe([[0, 0], [0.04, 0], [0.053, 0.066], [0.061, 0.07], [0.061, 0.09], [0.05, 0.093], [0.044, 0.078]], 12), mat(pot, "satin"));
  put(g, cyl(0.046, 0.046, 0.004, 10), mat("soil"), { at: [0, 0.079, 0], shadow: false });
  for (let i = 0; i < 9; i++) {
    const inner = i > 5, h = new THREE.Group(); h.position.set(0, 0.078, 0); h.rotation.y = i * (inner ? 2.1 : TAU / 6) + 0.3; g.add(h);
    put(h, leafGeo(inner ? 0.15 : 0.12, 0.062, inner ? 0.35 : 0.8), mat(i % 2 ? "leaf" : "leafDark", "satin"), { rot: [inner ? 0.18 : 0.6, 0, 0], at: [0, 0, inner ? 0.004 : 0.018] });
  }
  return g;
}

/** The part of a mesh on one side of x = 0 (side 1: x > 0), with new edges where triangles cross it. */
function halfOf(g: THREE.BufferGeometry, side: 1 | -1): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g, p = src.getAttribute("position"), n = src.getAttribute("normal"), pos: number[] = [], nor: number[] = [];
  type V = [number, number, number, number, number, number];
  const at = (i: number): V => [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)];
  for (let i = 0; i < p.count; i += 3) {
    const t = [at(i), at(i + 1), at(i + 2)], keep: V[] = [];
    t.forEach((a, k) => {
      const b = t[(k + 1) % 3]!, da = a[0] * side, db = b[0] * side;
      if (da >= 0) keep.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const f = da / (da - db); keep.push(a.map((v, j) => v + (b[j]! - v) * f) as V); }
    });
    for (let k = 1; k < keep.length - 1; k++) for (const v of [keep[0]!, keep[k]!, keep[k + 1]!]) { pos.push(v[0], v[1], v[2]); nor.push(v[3], v[4], v[5]); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  return out;
}
/** How far behind the middle of the wall the hinges sit, and how far in from the edge of the hole. */
const HINGE = { z: -0.075, in: 0.05 };

export function buildWindow(opts: WindowOpts = {}): Piece {
  const o = openingOf(opts), { t = 0.12, frame = "oak", sill = "plant", pot = "terracotta" } = opts, g = new THREE.Group();
  const wood = mat(frame, "satin"), light = mat("cream", "satin"), D = t / 2 + 0.035, z = -0.012;
  // casing: one soft ring that lines the hole and overlaps the wall on both sides
  put(g, sweep(o, roundRect(0.115, D * 2, 0.036, 2).pts.map(([a, b]): P2 => [a + 0.006, b]), true), wood);
  // sash with one upright and one cross bar
  put(g, sweep(o, sashSection(-0.045, -0.096, 0.03, z), false), light);
  const top = o.y + o.h - 0.07, low = o.y + 0.07, cross = o.style === "arch" ? Math.min(o.y + o.h - o.arch - 0.09, mix(low, top, 0.62)) : mix(low, top, 0.6);
  put(g, bar(top - low, 0.036, 0.05, 0.014), light, { at: [0, (top + low) / 2, z], rot: [0, 0, Math.PI / 2] });
  put(g, bar(o.w - 0.14, 0.036, 0.046, 0.014), light, { at: [0, cross, z] });
  // sill
  const back = z + 0.02, front = t / 2 + 0.115, dep = front - back;
  put(g, slab(roundRect(o.w + 0.25, dep, 0.05, 3), 0.062, 0.024, 0.014, 2), wood, { at: [0, o.y + 0.002, back + dep / 2] });
  if (sill === "plant") { const p = sillPlant(pot); p.position.set(Math.min(o.w * 0.27, o.w / 2 - 0.17), o.y + 0.064, t / 2 + 0.028); g.add(p); }
  // glass
  const L = -o.w / 2 + 0.1, lh = cross - low, uh = top - cross, half = o.w / 2 - 0.12;
  const gl = [glint(L + half * 0.3, low + lh * 0.2, lh * 0.62, 0.075), glint(L + half * 0.3 + 0.085, low + lh * 0.2, lh * 0.62, 0.028), glint(half * 0.38, cross + 0.04 + uh * 0.1, uh * 0.55, 0.06), glint(half * 0.38 + 0.07, cross + 0.04 + uh * 0.1, uh * 0.55, 0.024)];
  const night = glazing(g, JSON.stringify([o, z]), z, [{ ring: ringOf(o, -0.08), lamp: [-o.w * 0.2, mix(low, cross, 0.45)], lampA: 0.5 }], gl);
  if (opts.leaves) {
    // the sash falls into two leaves that meet in the middle, each with its own upright there
    const parts: { geo: THREE.BufferGeometry; m: THREE.Matrix4; mat: THREE.Material }[] = [];
    g.updateMatrixWorld(true);
    const upright = bar(top - low, 0.036, 0.05, 0.014), gone: THREE.Object3D[] = [];
    g.traverse((q) => {
      const mesh = q as THREE.Mesh, m = mesh.material as THREE.Material;
      if (!mesh.isMesh || !mesh.visible || !(m === light || /^window-/.test(m.name))) return;
      gone.push(mesh);
      if (mesh.geometry !== upright) parts.push({ geo: mesh.geometry, m: mesh.matrixWorld, mat: m });
    });
    for (const q of gone) q.removeFromParent();
    for (const side of [-1, 1] as const) {
      const h = new THREE.Group(), hx = side * (o.w / 2 - HINGE.in);
      h.name = side < 0 ? "mv-win-left" : "mv-win-right"; h.position.set(hx, 0, HINGE.z); g.add(h);
      for (const q of parts) put(h, halfOf(q.geo.clone().applyMatrix4(q.m), side), q.mat, { at: [-hx, 0, -HINGE.z] });
      const y0 = o.y + 0.048, y1 = o.y + o.h - 0.048;
      put(h, bar(y1 - y0, 0.021, 0.056, 0.008), light, { at: [side * 0.0115 - hx, (y0 + y1) / 2, z - HINGE.z], rot: [0, 0, Math.PI / 2] });
    }
  }
  mergeStatic(g);
  const p = piece("window", g, { footprint: [0, 0], height: o.y + o.h + 0.065, anchors: [], mount: "wall" });
  p.userData.extras = { night };
  return p;
}

/* ---- 2. curtains ---- */

export type CurtainColor = "sky" | "blush" | "sage" | "cream";
export interface CurtainOpts {
  /** the window they belong to */ w?: number; h?: number; y?: number; t?: number;
  color?: CurtainColor; rail?: "oak" | "brass" | "none"; /** true: to the floor, false: just below the sill */ long?: boolean; /** rail's distance from the wall face */ out?: number;
}
let clothMat: THREE.MeshStandardMaterial | undefined;
/** White cloth that takes its colour from the vertices (so valleys can be deeper in tone), seen from both sides. */
const cloth = () => {
  if (!clothMat) { clothMat = mat("cream", "fabric").clone(); clothMat.color.set("#ffffff"); clothMat.vertexColors = true; clothMat.side = THREE.DoubleSide; clothMat.name = "curtain-cloth"; }
  return clothMat;
};
const FOLD = [0, 0.16, 0.38, 0.62, 0.84] as const; // sample points across one fold

export function buildCurtains(opts: CurtainOpts = {}): Piece {
  /* No curtain rod anywhere in the home, by default: the long gold-brown
     rod rendered as a diagonal bar across the master balcony glass, and
     the same rod on the other rooms' windows could read the same way
     from some angles. Every curtain in the house hangs from its rings
     and brackets only; the cloth itself stays. */
  const { w = 1.2, h = 0.9, y = 0.75, t = 0.12, color = "sky", rail = "none", long = true, out = 0.175 } = opts;
  /* Long curtains hem above the floor, clear of the sliding-door track:
     a hem at floor level clipped the threshold and left green specks. */
  const g = new THREE.Group(), zc = t / 2 + out, yR = y + h + 0.17, X0 = w / 2 + 0.1, yTop = yR - 0.05, yHem = long ? 0.07 : y - 0.14, drop = yTop - yHem;
  const yTie = yHem + drop * (long ? 0.42 : 0.3), half = X0 + 0.012, N = Math.max(3, Math.min(9, Math.round(half / 0.175)));
  const key = JSON.stringify([w, h, y, t, color, long, out]);

  // rail, round ends, brackets, tie hooks
  const wood = mat(rail === "none" ? "oak" : rail, rail === "brass" ? "metal" : "satin"), brass = mat("brass", "metal"), RL = X0 * 2 + 0.05;
  /* rail "none": no rod at all (the master glass curtains hang from their
     rings and brackets only; the long rod there rendered as a diagonal
     bar across the balcony glass to the bedroom floor). */
  if (rail !== "none") put(g, cyl(0.024, 0.024, RL, 12), wood, { at: [0, yR, zc], rot: [0, 0, Math.PI / 2] }); // round rail, horizontal along the glass
  for (const s of [-1, 1]) {
    if (rail !== "none") put(g, lathe([[0, -0.05], [0.036, -0.037], [0.052, 0], [0.04, 0.034], [0.026, 0.046], [0.034, 0.058], [0.026, 0.07]], 12), wood, { at: [s * (RL / 2 + 0.055), yR, zc], rot: [0, 0, s * Math.PI / 2] });
    put(g, bar(out, 0.032, 0.032, 0.014, 0, 0, 1), brass, { at: [s * (X0 + 0.012), yR - 0.012, t / 2 + out / 2], rot: [0, Math.PI / 2, 0] });
    put(g, cyl(0.036, 0.042, 0.02, 12), brass, { at: [s * (X0 + 0.012), yR - 0.012, t / 2 + 0.01], rot: [Math.PI / 2, 0, 0] });
    put(g, pipe([[0, 0, 0], [0, 0.004, 0.05], [0, 0.03, 0.07]], 0.013, 4, 6), brass, { at: [s * (X0 + 0.03), yTie + 0.02, t / 2] });
  }

  /* the cloth: one skin per panel with rolled edges. States: 0 tied back, 1 loose at the side, 2 drawn shut, 3 and 4 two ripples */
  type State = 0 | 1 | 2 | 3 | 4;
  const Wt = Math.min(Math.max(half * 0.46, 0.3), 0.75), Ww = 0.085 + N * 0.012, Wh = Wt * 0.74;
  const heads: [number, number][] = [[0.026, -0.024], [0, -0.01], [0.016, 0.004], [0.06, 0], [0.115, 0]]; // [below the top, forward]
  const hems: [number, number][] = [[0.075, 0.001], [0.022, 0.006], [0, -0.008], [0.02, -0.026]]; // [above the hem, forward]
  const rows: { y: number; f: number; head: number }[] = [...heads.map(([d, f], i) => ({ y: yTop - d, f, head: i })),
    ...[0.36, 0.62, 0.84, 1].map((k) => ({ y: mix(yTop - 0.115, yTie, k), f: 0, head: 9 })), ...[0.12, 0.36, 0.68].map((k) => ({ y: mix(yTie, yHem + 0.075, k), f: 0, head: 9 })),
    ...hems.map(([d, f]) => ({ y: yHem + d, f, head: 9 }))];

  const ringX: number[][] = [[], [], []]; // crest places for the rings, per state
  const build = () => {
    const S: number[][] = [[], [], [], [], []], idx: number[] = [], col: number[] = [], base = new THREE.Color(C[color]), deep = base.clone().multiply(base), tieC = new THREE.Color(C[color === "cream" ? "sand" : "cream"]);
    const cc = new THREE.Color();
    for (const side of [-1, 1]) {
      const seed = side * 7 + 20, wide: number[] = [], crest: number[] = [], valley: number[] = [], lean: number[] = [];
      for (let i = 0; i <= N; i++) { wide.push(0.7 + 0.65 * rnd(seed + i)); crest.push(0.7 + 0.5 * rnd(seed + 31 + i)); valley.push(i === 0 || i === N ? 0.8 : rnd(seed + 57 + i) < 0.36 ? 0.1 : 0.75 + 0.4 * rnd(seed + 71 + i)); lean.push(rnd(seed + 91 + i) - 0.5); }
      const total = wide.slice(0, N).reduce((a, b) => a + b, 0);
      const at = (st: State, r: number, i: number, s: number): P3 => {
        const row = rows[r]!, p = sat((yTop - row.y) / drop), up = sat((yTop - row.y) / (yTop - yTie)), dn = sat((yTie - row.y) / (yTie - yHem)), form = st > 2 ? 0 : st, above = row.y >= yTie - 1e-6;
        // how much the folds differ from each other: neat at the rail, free further down
        const free = form === 2 ? smooth((p - 0.03) * 1.5) : 0.25 + 0.35 * smooth(p * 2), W = (k: number) => mix(1 / N, wide[k]! / total, free);
        let u = 0; for (let k = 0; k < i; k++) u += W(k);
        const wi = W(i), hump = 0.4 * Math.sin(Math.PI * s) + 0.6 * (0.5 - 0.5 * Math.cos(TAU * s));
        const vL = mix(0.8, valley[i]!, free), vR = mix(0.8, valley[i + 1]!, free), dip = -mix(vL, vR, s), top = mix(0.9, crest[i]!, free);
        const swell = form === 2 ? 0.05 : 0.085;
        let U = u + wi * (s - swell * Math.sin(TAU * s)) + lean[i]! * wi * 0.3 * free * Math.sin(Math.PI * s) * Math.sin(p * 5 + i);
        U = sat(U);
        let wd: number, A: number, dome = 0, xo = 0, lift = 0;
        if (form === 0) {
          if (above) { wd = Ww + (Wt - Ww) * (1 - Math.pow(up, 1.8 + 1.6 * U)); A = mix(0.026, 0.042, smooth(up * 2)) * (1 - 0.55 * smooth((up - 0.72) / 0.28)); dome = 0.012 + 0.05 * smooth((up - 0.35) / 0.5) - 0.024 * smooth((up - 0.88) / 0.12); }
          else { wd = Ww + (Wh - Ww) * (1 - Math.exp(-3.4 * dn)) / (1 - Math.exp(-3.4)); A = mix(0.019, 0.046, smooth(dn * 1.7)); dome = mix(0.038, 0.016, dn); lift = 0.05 * U * dn; }
          xo = 0.022 * Math.exp(-Math.pow((row.y - yTie) / 0.17, 2));
        } else if (form === 1) { wd = Wt * (0.97 - 0.1 * Math.sin(p * 3)); A = mix(0.026, 0.046, smooth(p * 3)); dome = 0.012; }
        else { wd = half; A = mix(0.024, 0.05, smooth(p * 2.4)); dome = 0; }
        if (row.head < 3) A *= 1.12; else if (row.head === 3) A *= 0.8; // a soft gather under the heading
        let z = zc + A * (dip + (top - dip) * hump) + dome * (1 - Math.pow(2 * U - 1, 2)) + row.f;
        if (form === 2) z += 0.012 * Math.sin(U * 7.3 + seed) * p;
        let x = -X0 + xo + wd * U, yy = row.y + lift - (row.head < 3 ? 0.014 * (1 - hump) : 0);
        if (dn > 0.9) yy += 0.008 * (1 - hump);
        if (st === 3) { z += 0.022 * p * p * Math.sin(U * 5 + p * 3); x += 0.006 * p * p; }
        if (st === 4) { z += 0.022 * p * p * Math.cos(U * 5 + p * 3); x += 0.005 * p * Math.sin(p * 4); }
        return [side < 0 ? x : -x, yy, z];
      };
      const start = col.length / 3, cols: { i: number; s: number; roll: number }[] = [];
      cols.push({ i: 0, s: 0, roll: 2 }, { i: 0, s: 0, roll: 1 });
      for (let i = 0; i < N; i++) for (const s of FOLD) cols.push({ i, s, roll: 0 });
      cols.push({ i: N - 1, s: 1, roll: 0 }, { i: N - 1, s: 1, roll: 1 }, { i: N - 1, s: 1, roll: 2 });
      rows.forEach((_, r) => cols.forEach(({ i, s, roll }, c) => {
        for (const st of [0, 1, 2, 3, 4] as const) {
          const p = at(st, r, i, s);
          if (roll) { const e = (c < 3 ? 1 : -1) * -side; p[0] += e * (roll === 1 ? -0.004 : 0.014); p[2] -= roll === 1 ? 0.014 : 0.024; }
          S[st]!.push(...p);
        }
        const hump = 0.5 - 0.5 * Math.cos(TAU * s), shade = 0.6 * Math.pow(1 - hump, 1.5) * (r < 3 ? 0.4 : 1);
        cc.copy(base).lerp(deep, shade); col.push(cc.r, cc.g, cc.b);
      }));
      const n = cols.length;
      for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < n - 1; c++) {
        const a = start + r * n + c, b = a + 1, d = a + n, e = d + 1;
        if (side < 0) idx.push(a, d, b, b, d, e); else idx.push(a, b, d, b, e, d);
      }
      for (let i = 0; i < N; i++) for (const st of [0, 1, 2] as const) ringX[st]!.push(at(st, 1, i, 0.5)[0]);
      // tie: a soft band round the waist; loose, it hangs from its hook behind the cloth
      const tb = col.length / 3, tn = 14, sec: P2[] = [[-0.004, -0.032], [0.013, -0.024], [0.019, 0], [0.013, 0.024], [-0.004, 0.032]], cx = -X0 + 0.022 + Ww / 2, cz = zc + 0.012, rx = Ww / 2 + 0.004, rz = 0.052;
      for (const [e, dy] of sec) for (let j = 0; j < tn; j++) {
        const a = (j / tn) * TAU, X = cx + Math.cos(a) * (rx + e), Z = cz + Math.sin(a) * (rz + e), Y = yTie + dy - Math.cos(a) * 0.02 + 0.004;
        const HX = -X0 - 0.03 + Math.sin(a) * 0.016 + dy * 0.5, HY = yTie - 0.09 + Math.cos(a) * (0.1 + e), HZ = t / 2 + 0.03 + e;
        for (const st of [0, 1, 2, 3, 4] as const) { const q: P3 = st === 1 || st === 2 ? [HX, HY, HZ] : [X, Y, Z]; S[st]!.push(side < 0 ? q[0] : -q[0], q[1], q[2]); }
        const k = Math.abs(dy) > 0.03 ? 0.8 : 1; col.push(tieC.r * k, tieC.g * k, tieC.b * k);
      }
      for (let k = 0; k < sec.length - 1; k++) for (let j = 0; j < tn; j++) {
        const a = tb + k * tn + j, b = tb + k * tn + ((j + 1) % tn), c = a + tn, d = b + tn;
        if (side < 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
    }
    return { S, idx, col };
  };
  const morph = (states: THREE.BufferGeometry[]) => {
    const b = states[0]!, P = b.getAttribute("position"), M = b.getAttribute("normal"), mp: THREE.BufferAttribute[] = [], mn: THREE.BufferAttribute[] = [];
    for (const s of states.slice(1)) {
      const sp = s.getAttribute("position"), sn = s.getAttribute("normal"), dp = new Float32Array(sp.array.length), dn = new Float32Array(sp.array.length);
      for (let i = 0; i < dp.length; i++) { dp[i] = sp.array[i]! - P.array[i]!; dn[i] = sn.array[i]! - M.array[i]!; }
      mp.push(new THREE.BufferAttribute(dp, 3)); mn.push(new THREE.BufferAttribute(dn, 3));
    }
    b.morphAttributes.position = mp; b.morphAttributes.normal = mn; b.morphTargetsRelative = true;
    return b;
  };
  const cg = memo(`cu${key}`, () => {
    const { S, idx, col } = build(), geo = morph(S.map((p) => toGeo(p, idx)));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.userData.ringX = ringX;
    return geo;
  });
  const rg = memo(`cr${key}`, () => {
    const one = torus(0.037, 0.0105, 4, 10), rx = cg.userData.ringX as number[][];
    const all = rx.map((xs) => mergeGeometries(xs.map((x) => one.clone().rotateY(Math.PI / 2 + 0.25).translate(x, yR - 0.01, zc)))!);
    return morph(all);
  });
  const mv = new THREE.Group(); mv.name = "mv-curtain"; g.add(mv);
  const panels = put(mv, cg, cloth()), rings = put(mv, rg, brass);
  const animate = (k: number, time: number) => {
    // first the ties come off, then both panels glide along the rail
    k = sat(k);
    const loose = smooth(k / 0.3), go = smooth((k - 0.18) / 0.82), a = panels.morphTargetInfluences!, b = rings.morphTargetInfluences!;
    a[0] = b[0] = loose * (1 - go); a[1] = b[1] = go;
    const amp = 0.3 + 0.3 * Math.sin(time * 0.31);
    a[2] = Math.sin(time * 0.9) * amp; a[3] = Math.cos(time * 0.9) * amp;
  };
  mergeStatic(g);
  animate(0, 0);
  return piece("curtains", g, { footprint: [0, 0], height: yR + 0.05, anchors: [], mount: "wall" }, animate);
}

/* ---- 3. glass wall ---- */

export interface GlassWallOpts {
  w?: number; /** 2.2 full height, 1.3 or less = cut */ h?: number; t?: number; /** panes over the whole width, without the gaps' width */ bays?: number;
  frame?: "oak" | "cream"; /** openings for doors: [x0, x1] */ gap?: [number, number][]; /** in a full-height wall the frame closes above the door */ doorH?: number;
}
export function buildGlassWall(opts: GlassWallOpts = {}): Piece {
  const { w = 6, h = 2.2, t = 0.12, frame = "oak", gap = [], doorH = 1.85 } = opts, g = new THREE.Group();
  const gaps = [...gap].sort((a, b) => a[0] - b[0]), solid = w - gaps.reduce((s, q) => s + q[1] - q[0], 0), bays = opts.bays ?? Math.max(1, Math.round(solid / 0.92)), unit = solid / bays;
  const wood = mat(frame, "satin"), sash = mat(frame === "oak" ? "cream" : "oak", "satin"), PW = 0.075, BH = 0.13, TH = 0.075, over = h > doorH + 0.24;
  const panes: Pane[] = [], glints: P2[][] = [];
  const pane = (x0: number, x1: number, y0: number, y1: number, n: number) => {
    const o: Opening = { w: x1 - x0, h: y1 - y0, y: y0, arch: 0, style: "square" }, cx = (x0 + x1) / 2;
    put(g, sweep(o, sashSection(0.004, -0.034, 0.03, 0), false, 0.05, 0.06), sash, { at: [cx, 0, 0] });
    panes.push({ ring: ringOf(o, -0.02, 0.05, 0.06).map(([x, y]): P2 => [x + cx, y]), lamp: [cx - o.w * 0.12, mix(y0, y1, 0.4)], lampA: n % 2 ? 0.16 : 0.34 });
    if (n < 0 || o.w < 0.4) return;
    const H = Math.min(o.h * 0.4, 0.62), lx = x0 + 0.1 + (n % 3) * 0.05, ly = n % 2 ? y0 + o.h * 0.5 : y0 + o.h * 0.16;
    if (n % 3 !== 2) glints.push(glint(lx + 0.02, ly, H, 0.085), glint(lx + 0.125, ly, H, 0.03));
    else glints.push(glint(lx + 0.1, ly, H * 0.8, 0.05));
  };
  // stretches of glass between the gaps
  const runs: [number, number][] = []; let x = -w / 2;
  for (const [a, b] of gaps) { if (a - x > 0.02) runs.push([x, a]); x = b; }
  if (w / 2 - x > 0.02) runs.push([x, w / 2]);
  let n = 0;
  for (const [a, b] of runs) {
    const L = b - a, k = Math.max(1, Math.round(L / unit)), c = (a + b) / 2, step = (L - PW) / k;
    put(g, bar(L + 0.012, BH, t + 0.05, 0.042, 0.02, 0.02), wood, { at: [c, BH / 2, 0] });
    for (let i = 0; i <= k; i++) put(g, bar(h - 0.06, PW, t + 0.012, 0.026), wood, { at: [a + PW / 2 + step * i, h / 2 - 0.02, 0], rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < k; i++) pane(a + PW + step * i, a + step * (i + 1), BH - 0.008, h - TH + 0.008, n++);
    if (!over) put(g, bar(L + 0.02, TH, t + 0.05, 0.034, 0.022, 0.022), wood, { at: [c, h - TH / 2, 0] });
  }
  if (over) {
    put(g, bar(w + 0.02, TH, t + 0.05, 0.034, 0.022, 0.022), wood, { at: [0, h - TH / 2, 0] });
    for (const [a, b] of gaps) {
      put(g, bar(b - a + 0.02, 0.07, t + 0.012, 0.026), wood, { at: [(a + b) / 2, doorH + 0.035, 0] });
      pane(a - 0.004, b + 0.004, doorH + 0.064, h - TH + 0.008, -1);
    }
  }
  const night = glazing(g, JSON.stringify([w, h, t, bays, gaps, doorH]), 0, panes, glints);
  mergeStatic(g);
  const p = piece("glass-wall", g, { footprint: [0, 0], height: h, anchors: [], mount: "wall" });
  p.userData.extras = { night };
  return p;
}

/* ---- 4. skirting and wall cap ---- */

/** How an end finishes: flat (joins the next piece), round (free end), out / in (45 degree cut for a corner that turns away from / towards the room). */
export type EndCut = "flat" | "round" | "out" | "in";
export interface TrimOpts { left?: EndCut; right?: EndCut }
/** Runs an open or closed section [z, y] along x and finishes both ends. `depth` = z at which "out" and "in" cuts reach their full length. */
function run(len: number, sec: P2[], ends: [EndCut, EndCut], round: (p: P2, e: number) => P2, rl: number): THREE.BufferGeometry {
  return memo(`run${JSON.stringify([len, sec, ends, rl])}`, () => {
    const cut = (c: EndCut, z: number) => (c === "out" ? z : c === "in" ? -z : 0), rows: P3[][] = [];
    const steps = [0, 0.5, 0.86, 1]; // quarter circle
    if (ends[0] === "round") for (const s of steps.slice(0, 3)) rows.push(sec.map((p): P3 => { const [z, y] = round(p, s); return [-len / 2 + rl * (1 - Math.sqrt(1 - (1 - (1 - s)) ** 2)) * 1 + 0, y, z]; }));
    rows.length = 0;
    const arcs = [0.02, 0.45, 0.8, 1].map((s): [number, number] => [rl * (1 - Math.sin(Math.acos(Math.min(1, 1 - s)) )), s]);
    const quarter = [0, 0.38, 0.71, 1].map((f): [number, number] => [rl * (1 - Math.cos(f * Math.PI / 2)), Math.sin(f * Math.PI / 2)]);
    void arcs;
    if (ends[0] === "round") for (const [dx, s] of quarter.slice(0, 3)) rows.push(sec.map((p): P3 => { const [z, y] = round(p, s); return [-len / 2 + dx, y, z]; }));
    rows.push(sec.map(([z, y]): P3 => [-len / 2 + (ends[0] === "round" ? rl : -cut(ends[0], z)), y, z]));
    rows.push(sec.map(([z, y]): P3 => [len / 2 - (ends[1] === "round" ? rl : -cut(ends[1], z)), y, z]));
    if (ends[1] === "round") for (const [dx, s] of quarter.slice(0, 3).reverse()) rows.push(sec.map((p): P3 => { const [z, y] = round(p, s); return [len / 2 - dx, y, z]; }));
    return skin(rows, { wrapRow: true, flip: true, cap0: true, cap1: true });
  });
}
/** Skirting board: along x, back at z = 0, 0.11 high. */
export function buildSkirting(len: number, { color = "cream", left = "flat", right = "flat" }: TrimOpts & { color?: ColorName } = {}): Piece {
  const g = new THREE.Group();
  const sec: P2[] = [[0, 0], [0.034, 0], [0.036, 0.01], [0.036, 0.074], [0.031, 0.081], [0.025, 0.086], [0.024, 0.096], [0.018, 0.106], [0.008, 0.11], [0, 0.11]];
  put(g, run(len, sec, [left, right], ([z, y], s) => [z * s, y * (1 - 0.12 * (1 - s))], 0.036), mat(color, "satin"));
  mergeStatic(g);
  return piece("skirting", g, { footprint: [0, 0], height: 0.11, anchors: [], mount: "wall" });
}
/** Oak cap for the top edge of a low wall: put it at y = wall height; it reaches 0.03 over each side and 0.012 down over the edge. */
export function buildWallCap(len: number, { t = 0.12, color = "oak", left = "flat", right = "flat" }: TrimOpts & { t?: number; color?: ColorName } = {}): Piece {
  const g = new THREE.Group(), W = t + 0.06, H = 0.062, sec = roundRect(W, H, 0.027, 3).pts.map(([z, y]): P2 => [z, y + H / 2 - 0.012]);
  put(g, run(len, sec, [left, right], ([z, y], s) => { const m = H / 2 - 0.012; return [z * mix(0.32, 1, s), m + (y - m) * mix(0.72, 1, s)]; }, W * 0.42), mat(color, "satin"));
  mergeStatic(g);
  return piece("wall-cap", g, { footprint: [0, 0], height: H - 0.012, anchors: [], mount: "surface" });
}

/* ---- 5. balcony railing ---- */

export interface BalconyRailOpts { h?: number; /** posts at the ends; leave one out where another stretch joins */ left?: boolean; right?: boolean; rail?: ColorName; color?: ColorName }
export function buildBalconyRail(len: number, { h = 0.62, left = true, right = true, rail = "oak", color = "cream" }: BalconyRailOpts = {}): Piece {
  const g = new THREE.Group(), wood = mat(rail, "satin"), light = mat(color, "satin"), P = 0.1, top = h - 0.05;
  const spans = Math.max(1, Math.round(len / 1.9)), L = len - P, step = L / spans;
  put(g, bar(L, 0.06, 0.1, 0.028), wood, { at: [0, top + 0.02, 0] });
  put(g, bar(L, 0.045, 0.055, 0.018), light, { at: [0, 0.095, 0] });
  const by = 0.112, bh = top - by, stick = lathe([[0.017, 0], [0.017, bh * 0.1], [0.027, bh * 0.34], [0.016, bh * 0.72], [0.02, bh]], 7);
  for (let i = 0; i < spans; i++) {
    const a = -L / 2 + step * i + P / 2, n = Math.max(1, Math.round((step - P) / 0.165) - 1), d = (step - P) / (n + 1);
    for (let j = 1; j <= n; j++) put(g, stick, light, { at: [a + d * j, by, 0] });
  }
  for (let i = 0; i <= spans; i++) {
    if ((i === 0 && !left) || (i === spans && !right)) continue;
    const px = -L / 2 + step * i;
    put(g, slab(roundRect(P, P, 0.03, 2), h + 0.025, 0.014, 0.008, 2), light, { at: [px, 0, 0] });
    put(g, cyl(0.03, 0.046, 0.022, 12), wood, { at: [px, h + 0.034, 0] });
    put(g, sph(0.05, 12, 8), wood, { at: [px, h + 0.078, 0] });
  }
  mergeStatic(g);
  return piece("balcony-rail", g, { footprint: [len, 0.1], height: h + 0.128, anchors: [] });
}

/* ---- preview only ---- */

/** Wall with holes, for the pictures. */
function demoWall(w: number, h: number, t: number, holes: THREE.Vector2[][], color: ColorName = "linen"): THREE.Mesh {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, h), new THREE.Vector2(-w / 2, h)]);
  for (const q of holes) s.holes.push(new THREE.Path([...q].reverse()));
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2), mat(color));
  m.castShadow = m.receiveShadow = true;
  return m;
}
export function _demo(what: "window" | "curtains" | "glass" | "trims" | "home" = "window", a: Record<string, unknown> = {}): Piece {
  const g = new THREE.Group(), kids: Piece[] = [];
  const add = (p: Piece, at: P3 = [0, 0, 0], ry = 0) => { p.position.set(...at); p.rotation.y = ry; g.add(p); kids.push(p); return p; };
  const W = (o: WindowOpts, x: number, c?: CurtainOpts) => { const at: P3 = [x, 0, 0]; add(buildWindow(o), at); if (c) add(buildCurtains({ ...o, ...c } as CurtainOpts), at); return windowOpening(o).map((v) => new THREE.Vector2(v.x + x, v.y)); };
  if (what === "window") {
    const o = a as WindowOpts, w = (o.w ?? 1.2) + 1.6;
    g.add(demoWall(w, 2.2, o.t ?? 0.12, [W(o, 0)])); add(buildSkirting(w), [0, 0, 0.06]);
  } else if (what === "curtains") {
    const o = a as WindowOpts & CurtainOpts, w = (o.w ?? 1.2) + 1.6;
    g.add(demoWall(w, 2.2, o.t ?? 0.12, [W(o, 0, o)])); add(buildSkirting(w), [0, 0, 0.06]);
  } else if (what === "glass") add(buildGlassWall(a as GlassWallOpts));
  else if (what === "trims") {
    g.add(demoWall(2.4, 1.05, 0.12, [])); add(buildSkirting(1.2, { left: "round" }), [-0.6, 0, 0.06]); add(buildSkirting(1.2, { right: "in" }), [0.6, 0, 0.06]);
    add(buildWallCap(1.2, { left: "round" }), [-0.6, 1.05, 0]); add(buildWallCap(1.2, { right: "in" }), [0.6, 1.05, 0]);
    const s = demoWall(1.6, 1.05, 0.12, []); s.rotation.y = -Math.PI / 2; s.position.set(1.2, 0, 0.8); g.add(s);
    add(buildSkirting(1.54, { left: "in" }), [1.14, 0, 0.83], -Math.PI / 2); add(buildWallCap(1.6, { left: "in", right: "round" }), [1.2, 1.05, 0.8], -Math.PI / 2);
    add(buildBalconyRail(3.8), [0.3, 0, 2.6]);
  } else {
    const holes = [W({}, -2.1, { color: "sky" }), W({ w: 0.8, h: 0.95, arch: 0.4, pot: "blush" }, 0), W({ w: 1.5, style: "square", frame: "cream" }, 2.2, { color: "blush", long: false })];
    g.add(demoWall(7, 2.2, 0.12, holes)); add(buildSkirting(7), [0, 0, 0.06]); add(buildWallCap(7), [0, 2.2, 0]);
  }
  const p = piece("demo", g, { footprint: [0, 0], height: 2.2, anchors: [] }, (k, t) => { for (const c of kids) c.userData.animate?.(k, t); });
  p.userData.extras = { night: (k: number) => { for (const c of kids) (c.userData.extras as { night?: (k: number) => void } | undefined)?.night?.(k); } };
  return p;
}
