/* Low-triangle shapes for the "fillers" pieces. The trick used throughout: few faces, but normals that roll around the
   edges, so an edge still catches the light. Everything returns position / normal / uv and can be merged. */
import * as THREE from "three";
import { clamp01, cloth, lerp, rprofile, rrect, slab, smooth, type P2, type P3 } from "./soft";

export const PI = Math.PI, TAU = PI * 2;
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const FLAT: P3 = [-PI / 2, 0, 0];
/** Repeatable "random" number 0..1. */
export const rnd = (i: number, j = 0) => { const v = Math.sin(i * 127.1 + j * 311.7 + 11.7) * 43758.5453; return v - Math.floor(v); };

const cache = new Map<string, THREE.BufferGeometry>();
export const memo = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, (g = f())); return g; };
export function geom(pos: number[], nor?: number[], idx?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  if (idx) g.setIndex(idx);
  if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}

/** Box with softened edges, centred: 44 triangles (rbox with seg 1 has 108). `skip` drops faces that are never seen: "b" bottom, "k" back. */
export const cbox = (w: number, h: number, d: number, b = 0.01, skip = "") => memo(`cb${[w, h, d, b, skip]}`, () => {
  const q = Math.min(b, w / 2.01, h / 2.01, d / 2.01), H: P3 = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [];
  // corner of face (axis a, sign s): full reach on a, drawn in by q on the other two
  const p = (a: number, s: number[]): { p: P3; n: P3 } => ({ p: [0, 1, 2].map((i) => s[i]! * (i === a ? H[i]! : H[i]! - q)) as P3, n: [0, 1, 2].map((i) => (i === a ? s[i]! : 0)) as P3 });
  const tri = (...v: { p: P3; n: P3 }[]) => {
    const [A, B, C] = v as [{ p: P3; n: P3 }, { p: P3; n: P3 }, { p: P3; n: P3 }], e = V(...B.p).sub(V(...A.p)).cross(V(...C.p).sub(V(...A.p))), m = V(...A.n).add(V(...B.n)).add(V(...C.n));
    for (const x of e.dot(m) >= 0 ? [A, B, C] : [A, C, B]) { pos.push(...x.p); nor.push(...x.n); }
  };
  const quad = (a: { p: P3; n: P3 }, b2: { p: P3; n: P3 }, c: { p: P3; n: P3 }, e: { p: P3; n: P3 }) => { tri(a, b2, c); tri(a, c, e); };
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    if ((a === 1 && s < 0 && skip.includes("b")) || (a === 2 && s < 0 && skip.includes("k"))) continue;
    const i = (a + 1) % 3, j = (a + 2) % 3, c = (u: number, v: number) => { const t = [0, 0, 0]; t[a] = s; t[i] = u; t[j] = v; return p(a, t); };
    quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1));
  }
  for (let a = 0; a < 3; a++) { // edges along axis a
    const i = (a + 1) % 3, j = (a + 2) % 3;
    for (const u of [-1, 1]) for (const v of [-1, 1]) { const c = (f: number, k: number) => { const t = [0, 0, 0]; t[a] = k; t[i] = u; t[j] = v; return p(f, t); }; quad(c(i, -1), c(j, -1), c(j, 1), c(i, 1)); }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(p(0, [x, y, z]), p(1, [x, y, z]), p(2, [x, y, z]));
  return geom(pos, nor);
});

/** Skin over closed rings with the same number of points. Turns itself right side out (`flip`: for the inside of a bowl). */
export function loft(rings: P3[][], cap: [boolean, boolean] = [true, true], deg = 50, flip = false): THREE.BufferGeometry {
  const n = rings[0]!.length, pos: number[] = [];
  const mid = (r: P3[]): P3 => [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k]!, 0) / n) as P3;
  const tri = (a: P3, b: P3, c: P3) => { pos.push(...a, ...b, ...c); };
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = rings[i]![j]!, b = rings[i]![(j + 1) % n]!, c = rings[i + 1]![j]!, d = rings[i + 1]![(j + 1) % n]!; tri(a, b, c); tri(b, d, c); }
  if (cap[0]) { const r = rings[0]!, m = mid(r); for (let j = 0; j < n; j++) tri(m, r[(j + 1) % n]!, r[j]!); }
  if (cap[1]) { const r = rings[rings.length - 1]!, m = mid(r); for (let j = 0; j < n; j++) tri(m, r[j]!, r[(j + 1) % n]!); }
  let vol = 0; const o = mid(rings[0]!);
  for (let i = 0; i < pos.length; i += 9) { const q = pos.slice(i, i + 9).map((v, k) => v - o[k % 3]!) as number[]; vol += q[0]! * (q[4]! * q[8]! - q[5]! * q[7]!) - q[1]! * (q[3]! * q[8]! - q[5]! * q[6]!) + q[2]! * (q[3]! * q[7]! - q[4]! * q[6]!); }
  if (vol < 0 !== flip) for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const s = pos[i + 3 + k]!; pos[i + 3 + k] = pos[i + 6 + k]!; pos[i + 6 + k] = s; }
  return smooth(geom(pos), deg);
}
/** Soft body with a rounded-rectangle plan (w × d, corner radius r) built from rows [inset, y], bottom to top.
    A pill, cushion, tray, pouf. `f` may move each point. k = steps per corner. */
export function form(w: number, d: number, r: number, rows: P2[], k = 3, cap: [boolean, boolean] = [true, true], deg = 80, f?: (p: P3, row: number) => P3): THREE.BufferGeometry {
  return loft(rows.map(([i, y], n) => rprofile(w - 2 * i, d - 2 * i, Math.max(0.002, r - i), k).map(([x, z]) => { const p: P3 = [x, y, z]; return f ? f(p, n) : p; })), cap, deg);
}
/** Table top or shelf lying flat, rounded corners and softened edges, lower face at y = 0. A third of slab()'s triangles. */
export const board = (w: number, d: number, r: number, h: number, b = 0.01, k = 4) => memo(`bd${[w, d, r, h, b, k]}`, () => form(w, d, r, [[b * 0.8, 0], [0, b * 0.8], [0, h - b], [b * 0.3, h - b * 0.3], [b, h]], k, [true, true], 60));
/** Round soft body (turned): like lathe(), with crease-aware shading and no waste at the axis. */
export function turned(rows: P2[], seg = 16, cap: [boolean, boolean] = [true, true], deg = 50): THREE.BufferGeometry {
  return memo(`tn${rows}|${seg}|${cap}|${deg}`, () => loft(rows.map(([r, y]) => Array.from({ length: seg }, (_, i) => [Math.sin((i / seg) * TAU) * r, y, Math.cos((i / seg) * TAU) * r] as P3)), cap, deg));
}
/** Tapered open post, 16 triangles, splayed by [dx, dz] at the foot; stands on y = 0, hidden top. */
export const post = (h: number, rTop: number, rBot: number, dx = 0, dz = 0, seg = 8) => memo(`po${[h, rTop, rBot, dx, dz, seg]}`, () => {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, true), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { p.setX(i, p.getX(i) + dx); p.setZ(i, p.getZ(i) + dz); }
  g.translate(0, h / 2, 0); return g;
});
/** Small furniture knob on a stem; back at z = 0, points to +Z. */
export const knob = (r = 0.018) => memo(`kn${r}`, () => turned([[r * 0.4, 0], [r * 0.4, r * 0.6], [r, r * 1.05], [r * 0.95, r * 1.5], [r * 0.5, r * 1.85]], 8, [false, true], 60).clone().rotateX(PI / 2));
/** Knob, stud, foot plate: stands on y = 0, no underside. */
export const dot = (r: number, h: number, b = 0.003, seg = 10, rTop = r) => turned([[r, 0], [rTop, h - b], [rTop - b * 0.8, h]], seg, [false, true], 60);
/** Rounded plate for the face of something: back plane at z = 0, no back. `rows` = [inset, z]. */
export function face(w: number, h: number, r: number, rows: P2[], k = 2, deg = 50): THREE.BufferGeometry {
  return loft(rows.map(([i, z]) => rprofile(w - 2 * i, h - 2 * i, Math.max(0.001, r - i), k).map(([x, y]) => [x, y, z] as P3)), [false, true], deg);
}
/** Plate with a hole, both rounded rectangles, centred in depth. */
export function frameSlab(w: number, h: number, r: number, bar: number, depth: number, bevel = 0.008, curve = 2): THREE.BufferGeometry {
  const s = rrect(w, h, r); s.holes.push(new THREE.Path(rrect(w - 2 * bar, h - 2 * bar, Math.max(0.004, r - bar)).getPoints(curve).reverse()));
  return slab(s, depth, bevel, curve, 1);
}
/** Outline: straight sides, half-ellipse top. Bottom middle at the origin. */
export function archPts(w: number, h: number, rise = w / 2, n = 10): THREE.Vector2[] {
  const p = [new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0)];
  for (let i = 0; i <= n; i++) { const a = (i / n) * PI; p.push(new THREE.Vector2(Math.cos(a) * w / 2, h - rise + Math.sin(a) * rise)); }
  return p;
}
/** Panel with n half-round reeds on its front; back plane at z = 0, centred on x, bottom at y = 0. `top(x)` may cut it to a curve. */
export function reeds(w: number, h: number | ((x: number) => number), n: number, depth: number, per = 4, y0 = 0): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], rw = w / n, H = typeof h === "number" ? () => h : h;
  for (let i = 0; i < n; i++) for (let j = 0; j <= per; j++) {
    const a = PI * (0.04 + (0.92 * j) / per), x = -w / 2 + rw * (i + 0.5) - Math.cos(a) * rw / 2, z = Math.sin(a) * depth;
    for (const y of [y0, H(x)]) { pos.push(x, y, z); nor.push(-Math.cos(a), 0, Math.sin(a)); }
    if (j < per) { const b = (i * (per + 1) + j) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
  return geom(pos, nor, idx);
}
/** Neatly folded cloth: a rounded fold in front (+Z) and `n` layers, w × h × d, standing on y = 0. */
export function folded(w: number, h: number, d: number, n = 2, seg = 3): THREE.BufferGeometry {
  return memo(`fo${[w, h, d, n, seg]}`, () => {
    const s = new THREE.Shape(), r = h / n / 2; s.moveTo(-d / 2, 0);
    for (let i = 0; i < n; i++) s.absarc(d / 2 - r, r * (2 * i + 1), r, -PI / 2 + (i ? 0.25 : 0), PI / 2 - (i < n - 1 ? 0.25 : 0), false);
    s.lineTo(-d / 2, h); s.lineTo(-d / 2, 0);
    const b = Math.min(0.006, r * 0.5), g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, curveSegments: seg, steps: 1 });
    g.translate(0, 0, -(w - 2 * b) / 2); g.rotateY(-PI / 2);
    return smooth(g, 48);
  });
}
/** Rolled towel lying along Z, resting on y = 0, with a spiral groove at the front end. */
export function roll(r: number, len: number, seg = 12): THREE.BufferGeometry {
  return memo(`ro${[r, len, seg]}`, () => {
    const g = turned([[r * 0.42, len / 2 - 0.014], [r * 0.6, len / 2 - 0.001], [r * 0.86, len / 2], [r, len / 2 - r * 0.2], [r, -len / 2]], seg, [true, true], 46).clone();
    g.rotateX(PI / 2); g.translate(0, r, 0); return g;
  });
}
/** Scatter pillow lying flat (XZ), centred: sewn edge all round, corners stick out, `chop` presses a fold into the edge at -Z
    (the top edge once it is propped up). 196 triangles. */
export function pillow(w: number, h: number, d: number, chop = 0): THREE.BufferGeometry {
  return memo(`pi${[w, h, d, chop]}`, () => {
    const t = [-1, -0.9, -0.55, 0, 0.55, 0.9, 1], us = [-1, -0.9, -0.55, -0.18, 0.18, 0.55, 0.9, 1], m = t.length, pos: number[] = [], idx: number[] = [], f = (q: number) => Math.pow(1 - Math.pow(Math.abs(q), 2.6), 0.55);
    for (const s of [1, -1]) for (const u of us) for (const v of t) pos.push((u * (1 - 0.055 * (1 - v * v)) * w) / 2, (s * h * f(u) * f(v)) / 2, (v * (1 - 0.055 * (1 - u * u)) * d) / 2 + chop * Math.exp(-u * u * 7) * Math.pow(clamp01((0.3 - v) / 1.3), 1.5));
    const off = us.length * m;
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m, e = c + 1; idx.push(a, b, c, b, e, c, a + off, c + off, b + off, b + off, c + off, e + off); }
    return smooth(geom(pos, undefined, idx), 100);
  });
}
/** Simple pointed leaf, folded along its middle, lying along +Z from the origin; 8 triangles, seen from both sides. */
export function leafGeo(len: number, w: number, fold = 0.25, bend = 0.15): THREE.BufferGeometry {
  const p: P3[] = [[0, 0, 0], [-w / 2, w * fold - bend * len * 0.2, len * 0.42], [0, -bend * len * 0.22, len * 0.45], [w / 2, w * fold - bend * len * 0.2, len * 0.42], [0, -bend * len, len]];
  const f = [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3];
  const pos = [...f, ...f.map((_, i) => f[i - (i % 3) + [0, 2, 1][i % 3]!]!)].flatMap((i) => p[i]!);
  return geom(pos);
}
/** Woven basket wall: stacked coils on a rounded-rectangle plan, open at the top, with a floor. h total, `n` coils; inner = false leaves the inside out (a liner covers it). */
export function coils(w: number, d: number, r: number, h: number, n: number, flare = 0.03, k = 3, wall = 0.016, inner = true): THREE.BufferGeometry {
  const rows: P2[] = [[flare + 0.012, 0]], step = h / n;
  for (let i = 0; i < n; i++) { const c = flare * (1 - Math.pow((i + 0.5) / n, 0.7)); rows.push([c + 0.011, step * i + step * 0.06], [c, step * (i + 0.5)]); }
  rows.push([0.006, h]); if (inner) rows.push([wall, h + 0.002], [wall + 0.002, h * 0.55]);
  return form(w, d, r, rows, k, [true, false], 82);
}
export interface DrapeOpts { r?: number; wave?: number; waves?: number; lf?: number; lb?: number; nx?: number; nz?: number; th?: number; phase?: number; only?: P2 }
/** Towel over a bar along X (bar centre = origin, radius r): `front` long at +Z, `back` long at -Z. The front may lean by
    `lf` and the back by `lb` radians (positive = the hem swings to +Z). `only` = [from, to] below the bar on the front side:
    just that strip, a hair thicker, for a woven border in a second colour (call it with the same options as the towel). */
export function drape(w: number, front: number, back: number, o: DrapeOpts = {}): THREE.BufferGeometry {
  const up = o.only ? 0.003 : 0, R = (o.r ?? 0.012) + 0.014 + up, half = (PI * R) / 2, len = front + back, wave = o.wave ?? 0.006, waves = o.waves ?? 2, ph = o.phase ?? 0.7, th = (o.th ?? 0.014) + 2 * up, nz = o.nz ?? 12;
  // rows sit close together around the bar and at the hems
  let s: number[] = []; const nf = Math.max(2, Math.round(((nz - 4) * front) / len)), nb = Math.max(2, nz - 4 - nf);
  for (let i = 0; i < nf; i++) s.push(lerp(front, half, Math.pow(i / nf, 0.85))); for (const a of [1, 0.5, 0, -0.5]) s.push(a * half); s.push(-half); for (let i = 1; i <= nb; i++) s.push(lerp(-half, -back, i / nb));
  if (o.only) s = [o.only[1], o.only[0]];
  const m = s.length - 1;
  return cloth(w + 2 * up, 1, (x, z) => {
    const q = s[Math.min(m, Math.max(0, Math.round((0.5 - z) * m)))]!, d = Math.abs(q) - half, sg = Math.sign(q) || 1;
    if (d < 0) { const a = q / R; return [x, Math.cos(a) * R, Math.sin(a) * R]; }
    const l = sg > 0 ? o.lf ?? 0 : o.lb ?? 0, f = Math.min(1, d / 0.14), wv = Math.sin((x / w) * TAU * waves * 0.5 + (sg > 0 ? ph : ph + 1.5)) * wave * f;
    return [x * (1 - 0.05 * Math.sin(Math.min(1, d / len) * PI)), -d * Math.cos(l), sg * R + d * Math.sin(l) + wv];
  }, o.nx ?? 6, m, th);
}
