// @ts-nocheck -- a few names are left unused; runs as is
/* What turns three big floors into rooms: floorboards, soft tiles, painted and panelled walls, big rugs,
   the dressing island and contact shadows. Only flat geometry with vertex colours, no textures. */
import * as THREE from "three";
import { C, cyl, mat, mergeStatic, piece, put, rbox, sph } from "../shared/kit";
import type { ColorName, Piece } from "../shared/kit";
import { circle, cushion, loft, roundRect, slab, squircle } from "./shapes";
import type { Outline } from "./shapes";

const rnd = (i: number) => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
const mix = (a: ColorName, b: ColorName, t: number) => new THREE.Color(C[a]).lerp(new THREE.Color(C[b]), t);
const painted = new Map<string, THREE.MeshStandardMaterial>();
/** white material that takes its colour from the vertices */
const vc = (finish: "matte" | "satin" | "gloss") => {
  let m = painted.get(finish);
  if (!m) { m = mat("cream", finish).clone(); m.color.set("#ffffff"); m.vertexColors = true; m.name = `suite-painted-${finish}`; painted.set(finish, m); }
  return m;
};
/** collects flat or bevelled fields into one coloured mesh */
class Fields {
  p: number[] = []; n: number[] = []; c: number[] = [];
  quad(a: number[], b: number[], d: number[], e: number[], nor: [number, number, number], col: THREE.Color) {
    for (const v of [a, b, d, b, e, d]) { this.p.push(...v); this.n.push(...nor); this.c.push(col.r, col.g, col.b); }
  }
  /** field lying on the floor */
  floor(x0: number, z0: number, x1: number, z1: number, y: number, col: THREE.Color) { this.quad([x0, y, z0], [x0, y, z1], [x1, y, z0], [x1, y, z1], [0, 1, 0], col); }
  /** raised field on a wall in the XY plane, front towards +Z, with a soft slope of width s all round */
  panel(x0: number, y0: number, x1: number, y1: number, z: number, h: number, s: number, col: THREE.Color) {
    const q = Math.SQRT1_2, a = [x0, y0, z], b = [x1, y0, z], c = [x1, y1, z], d = [x0, y1, z], A = [x0 + s, y0 + s, z + h], B = [x1 - s, y0 + s, z + h], K = [x1 - s, y1 - s, z + h], D = [x0 + s, y1 - s, z + h];
    this.quad(A, B, D, K, [0, 0, 1], col); this.quad(a, b, A, B, [0, -q, q], col); this.quad(b, c, B, K, [q, 0, q], col); this.quad(c, d, K, D, [0, q, q], col); this.quad(d, a, D, A, [-q, 0, q], col);
  }
  mesh(finish: "matte" | "satin" | "gloss") {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    const m = new THREE.Mesh(g, vc(finish)); m.receiveShadow = true; m.name = "mv-fields"; return m;
  }
}
const flat = (name: string, m: THREE.Mesh, height: number): Piece => { const g = new THREE.Group(); g.add(m); return piece(name, g, { footprint: [0, 0], height, anchors: [] }); };

/* ---------- floors: origin in the middle, top at y = 0 ---------- */
/** Wide boards along x with hardly any contrast; staggered joints, thin soft gaps. */
export function buildPlankFloor(w: number, d: number, o: { tone?: [ColorName, ColorName, number]; board?: number } = {}): Piece {
  const [a, b, t] = o.tone ?? ["oak", "linen", 0.34], base = mix(a, b, t), gap = base.clone().multiplyScalar(0.86), f = new Fields(), n = Math.round(d / (o.board ?? 0.46)), bw = d / n, G = 0.009;
  f.floor(-w / 2, -d / 2, w / 2, d / 2, -0.004, gap);
  for (let r = 0; r < n; r++) {
    let x = -w / 2 - rnd(r) * 2.2;
    for (let k = 0; x < w / 2; k++) {
      const len = 2.3 + rnd(r * 17 + k * 5) * 1.5, x0 = Math.max(x, -w / 2), x1 = Math.min(x + len, w / 2);
      if (x1 - x0 > 0.03) f.floor(x0 + G, -d / 2 + r * bw + G, x1 - G, -d / 2 + (r + 1) * bw - G, 0, base.clone().offsetHSL(0, 0, (rnd(r * 31 + k * 7) - 0.5) * 0.034));
      x += len;
    }
  }
  return flat("plank-floor", f.mesh("satin"), 0);
}
/** Big soft tiles, the joints only a breath darker. `inset` = lighter or tinted zone [x0, z0, x1, z1] under a tub or shower, made of smaller tiles. */
export function buildTileFloor(w: number, d: number, o: { size?: number; tone?: [ColorName, ColorName, number]; inset?: { rect: [number, number, number, number]; tone: [ColorName, ColorName, number]; size?: number }[] } = {}): Piece {
  const [a, b, t] = o.tone ?? ["linen", "porcelain", 0.5], base = mix(a, b, t), f = new Fields();
  f.floor(-w / 2, -d / 2, w / 2, d / 2, -0.004, base.clone().multiplyScalar(0.9));
  const lay = (x0: number, z0: number, x1: number, z1: number, size: number, c: THREE.Color, y: number, G: number, skip: [number, number, number, number][], seed: number) => {
    const nx = Math.round((x1 - x0) / size), nz = Math.round((z1 - z0) / size), sx = (x1 - x0) / nx, sz = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const p = x0 + i * sx, q = z0 + j * sz; if (skip.some(([u, v, m, k]) => p >= u - 0.01 && p + sx <= m + 0.01 && q >= v - 0.01 && q + sz <= k + 0.01)) continue;
      f.floor(p + G, q + G, p + sx - G, q + sz - G, y, c.clone().offsetHSL(0, 0, (rnd(i * 13 + j * 57 + seed) - 0.5) * 0.022));
    }
  };
  lay(-w / 2, -d / 2, w / 2, d / 2, o.size ?? 1, base, 0, 0.011, [], 1);
  (o.inset ?? []).forEach(({ rect: r, tone, size = 0.5 }, i) => {
    const c = mix(...tone); f.floor(r[0] - 0.07, r[1] - 0.07, r[2] + 0.07, r[3] + 0.07, 0.003, mix("porcelain", "linen", 0.2)); f.floor(r[0], r[1], r[2], r[3], 0.005, c.clone().multiplyScalar(0.9)); lay(...r, size, c, 0.008, 0.009, [], 40 + i);
  });
  return flat("tile-floor", f.mesh("satin"), 0.01);
}

/* ---------- walls: origin at the floor in the middle, back at z = 0, front +Z ---------- */
export interface WallOpts { /** wall height it covers */ h?: number; /** height of the panelling */ dado?: number; paint?: [ColorName, ColorName, number]; panel?: ColorName; /** panels of about this width */ step?: number; /** openings [x0, x1] that stay free */ gap?: [number, number][] }
/** Paint above, raised panels and a rounded rail below. With h below the dado height only the panelling is built, so it also suits a lowered wall. */
export function buildWallPanelling(len: number, o: WallOpts = {}): Piece {
  const { h = 2.2, dado = 0.92, panel = "cream", step = 0.92 } = o, g = new THREE.Group(), f = new Fields(), top = Math.min(h, dado), pc = new THREE.Color(C[panel]), dim = pc.clone().multiplyScalar(0.965), up = o.paint ? mix(...o.paint) : mix("blush", "cream", 0.6);
  const cuts = [...(o.gap ?? [])].sort((a, b) => a[0] - b[0]); let x = -len / 2; const runs: [number, number][] = []; for (const [a, b] of cuts) { if (a > x) runs.push([x, a]); x = b; } if (x < len / 2) runs.push([x, len / 2]);
  for (const [a, b] of runs) {
    f.quad([a, 0, 0.012], [b, 0, 0.012], [a, top, 0.012], [b, top, 0.012], [0, 0, 1], dim);
    const n = Math.max(1, Math.round((b - a) / step)), s = (b - a) / n;
    for (let i = 0; i < n; i++) f.panel(a + i * s + 0.075, 0.2, a + (i + 1) * s - 0.075, top - 0.13, 0.012, 0.02, 0.028, pc);
    if (h > dado) f.quad([a, top, 0.006], [b, top, 0.006], [a, h, 0.006], [b, h, 0.006], [0, 0, 1], up);
    for (const [y, th, dp] of [[0.055, 0.11, 0.045], [top - 0.02, 0.045, 0.06]] as const) put(g, rbox(b - a, th, dp, 0.018), mat(panel, "satin"), { at: [(a + b) / 2, y, dp / 2], shadow: false });
  }
  mergeStatic(g); g.add(f.mesh("matte"));
  return piece("wall-panelling", g, { footprint: [0, 0], height: h, anchors: [], mount: "wall" });
}

/* ---------- rugs ---------- */
export function buildSoftRug(w: number, d: number, o: { field?: ColorName; border?: ColorName; line?: ColorName; round?: boolean; r?: number } = {}): Piece {
  const { field = "cream", border = "blush", line } = o, g = new THREE.Group(), out: Outline = o.round ? squircle(w, d, 2, 72) : roundRect(w, d, o.r ?? 0.38, 8, 1), b = Math.min(w, d) * 0.055;
  put(g, loft(out, [[-0.02, 0], [0, 0.012], [-0.016, 0.028], [-0.05, 0.035], [-b, 0.033], [-b - 0.014, 0.018]]), mat(border, "fabric"), { shadow: false });
  put(g, loft(out, [[-b - 0.006, 0.018], [-b - 0.02, 0.031], [-b - 0.07, 0.036]], { capB: true }), mat(field, "fabric"), { shadow: false });
  const e = b * 5, inner: Outline = o.round ? squircle(w - e, d - e, 2, 72) : roundRect(w - e, d - e, Math.max(0.12, (o.r ?? 0.38) - b * 2), 8, 1);
  if (line) put(g, loft(inner, [[0, 0.034], [-0.01, 0.041], [-0.05, 0.041], [-0.06, 0.034]]), mat(line, "fabric"), { shadow: false });
  mergeStatic(g);
  return piece("soft-rug", g, { footprint: [0, 0], height: 0.04, anchors: [] });
}

/* ---------- dressing island ---------- */
/** Low island with pillow-front drawers on both long sides, an oak top and a velvet tray. animate: the middle drawer on the wardrobe side slides out. */
export function buildDressingIsland(o: { color?: ColorName } = {}): Piece {
  const g = new THREE.Group(), W = 2.0, D = 0.72, H = 0.8, body = mat(o.color ?? "cream", "satin"), oak = mat("oak", "satin"), brass = mat("brass", "metal"), velvet = mat("blush", "fabric");
  put(g, slab(roundRect(W - 0.22, D - 0.2, 0.08, 3), 0.1, 0.01, 0.01, 1), oak);
  put(g, loft(roundRect(W - 0.06, D - 0.08, 0.12, 5), [[-0.02, 0.085], [0, 0.105], [0, 0.7], [-0.012, 0.715]], { capA: true }), body);
  put(g, slab(roundRect(W, D, 0.15, 6), 0.07, 0.03, 0.02, 3), oak, { at: [0, 0.71, 0] });
  const front = (parent: THREE.Object3D, x: number, y: number, z: number, s: 1 | -1) => {
    put(parent, cushion(0.58, 0.1, 0.27, 0.0, 7, 5), body, { at: [x, y, z], rot: [Math.PI / 2, 0, 0] });
    put(parent, sph(0.028, 10, 8), brass, { at: [x, y, z + s * 0.066] });
  };
  const mv = new THREE.Group(); mv.name = "mv-drawer"; g.add(mv);
  for (const s of [1, -1] as const) for (let i = -1; i <= 1; i++) for (const y of [0.265, 0.55]) {
    const z = s * ((D - 0.08) / 2 - 0.018);
    if (s < 0 && i === 0 && y > 0.5) { front(mv, 0, y, z, s); put(mv, new THREE.BoxGeometry(0.5, 0.02, 0.32), velvet, { at: [0, y - 0.07, z + 0.17] }); for (const q of [-0.24, 0.24]) put(mv, new THREE.BoxGeometry(0.02, 0.13, 0.32), body, { at: [q, y - 0.01, z + 0.17] }); for (let k = 0; k < 3; k++) put(mv, cushion(0.14, 0.09, 0.2, 0.03, 3, 5), mat((["sky", "butter", "rose"] as const)[k]!, "fabric"), { at: [-0.15 + k * 0.15, y - 0.03, z + 0.15] }); }
    else front(g, i * 0.615, y, z, s);
  }
  // on top: a velvet tray with a watch and a bangle, two perfume bottles, a folded scarf
  const T = 0.78;
  put(g, loft(roundRect(0.6, 0.36, 0.08, 4), [[-0.02, T], [0, T + 0.012], [0, T + 0.04], [-0.014, T + 0.048], [-0.028, T + 0.04], [-0.032, T + 0.018]], { capB: true }), velvet, { at: [-0.1, 0, 0] });
  for (const [x, z, r] of [[-0.24, 0.03, 0.07], [0.04, -0.05, 0.062]] as const) put(g, new THREE.TorusGeometry(r, 0.017, 6, 18), brass, { at: [x, T + 0.075, z], rot: [Math.PI / 2 - 0.55, 0.3, 0] });
  put(g, slab(circle(0.045, 12), 0.026, 0.008), mat("cream", "gloss"), { at: [-0.1, T + 0.022, 0.08] });
  for (const [x, z, c, h] of [[0.42, -0.1, "rose", 0.15], [0.56, 0.04, "sky", 0.12]] as const) { put(g, loft(roundRect(0.12, 0.09, 0.03, 3), [[-0.012, T], [0, T + 0.014], [0, T + h - 0.02], [-0.03, T + h]], { capB: true }), mat(c, "gloss"), { at: [x, 0, z] }); put(g, cyl(0.02, 0.026, 0.055, 10), brass, { at: [x, T + h + 0.025, z] }); }
  for (const [y, c, r] of [[0.035, "sage", 0.12], [0.095, "cream", 0.05]] as const) put(g, cushion(0.34, 0.08, 0.28, 0.02, 4, 6), mat(c, "fabric"), { at: [-0.68, T + y, 0], rot: [0, r, 0] });
  mergeStatic(mv); mergeStatic(g);
  return piece("dressing-island", g, { label: "更衣島台", footprint: [W, D], height: 1.0, anchors: [
    { name: "use", at: [0, 0, -0.66], facing: 0, pose: "stand", approach: [0, -0.72] }, { name: "use-front", at: [0, 0, 0.66], facing: Math.PI, pose: "stand", approach: [0, 0.72] },
  ] }, (k) => { mv.position.z = -0.2 * k * k * (3 - 2 * k); });
}

/* ---------- contact shadows ---------- */
export interface Shade { x: number; z: number; w: number; d: number; ry?: number; /** 0 = box, 1 = ellipse */ round?: number; k?: number; /** height, for things on a rug */ y?: number }
let shadeMat: THREE.MeshBasicMaterial | undefined;
/** One mesh of soft dark rims under everything that stands on the floor: 1 draw call for the whole suite. */
export function buildContactShadows(list: Shade[], o: { spread?: number; strength?: number; y?: number } = {}): THREE.Mesh {
  const { spread = 0.24, strength = 0.3, y = 0.012 } = o, pos: number[] = [], col: number[] = [], idx: number[] = [], dark = new THREE.Color("#5a4030"), N = 28;
  for (const s of list) {
    const c = Math.cos(s.ry ?? 0), q = Math.sin(s.ry ?? 0), base = pos.length / 3, rings: [number, number][] = [[-0.16, 1], [0, 0.8], [spread * 0.4, 0.34], [spread, 0]], n = s.round ? 2 + (1 - s.round) * 6 : 7;
    const h = s.y ?? y; pos.push(s.x, h, s.z); col.push(dark.r, dark.g, dark.b, strength * (s.k ?? 1));
    for (const [e, a] of rings) for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2, u = Math.cos(t), v = Math.sin(t), m = Math.pow(Math.pow(Math.abs(u), n) + Math.pow(Math.abs(v), n), -1 / n), X = u * m * Math.max(s.w / 2 + e, 0.02), Z = v * m * Math.max(s.d / 2 + e, 0.02);
      pos.push(s.x + X * c + Z * q, h, s.z - X * q + Z * c); col.push(dark.r, dark.g, dark.b, strength * (s.k ?? 1) * a);
    }
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; idx.push(base, base + 1 + j, base + 1 + i); for (let r = 0; r < rings.length - 1; r++) { const a = base + 1 + r * N + i, b = base + 1 + r * N + j; idx.push(a, b, a + N, b, b + N, a + N); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
  shadeMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, name: "contact-shade" });
  const m = new THREE.Mesh(g, shadeMat); m.name = "mv-contact"; m.renderOrder = 1; return m;
}
