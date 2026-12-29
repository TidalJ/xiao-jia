/* Clinic: ambulance (hero), stretcher, traffic cone. three.js only, no CC0 models used.
   The ambulance drives towards +X, its rear doors are at -X. */
import * as THREE from "three";
import { C, mat, mergeStatic, piece, put, type ColorName, type Piece } from "../shared/kit";
import { cyl } from "./fit";

type V2 = [number, number];
type V3 = [number, number, number];
type MapFn = (u: number, v: number, w: number) => V3;
const PI = Math.PI, DEG = PI / 180;
const range = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/* ------------------------------------------------------------------ geometry helpers ---- */

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Triangle collector. Normals are weighted by area and split at `crease`, so big faces stay calm and bevels roll softly. */
class Soup {
  private t: [V3, V3, V3][] = [];
  private flat = new Set<number>();
  tri(a: V3, b: V3, c: V3, out?: V3) {
    const n = cross(sub(b, a), sub(c, a));
    if (Math.hypot(...n) < 1e-9) return this;
    if (out) this.flat.add(this.t.length); // flat ends rule the normals along their edge, however thin their triangles are
    this.t.push(out && dot(n, out) < 0 ? [a, c, b] : [a, b, c]);
    return this;
  }
  quad(a: V3, b: V3, c: V3, d: V3, flip = false) {
    return flip ? this.tri(a, c, b).tri(a, d, c) : this.tri(a, b, c).tri(a, c, d);
  }
  /** Rows of points with equal length, joined by quads. */
  loft(rows: V3[][], flip = false, closed = false) {
    for (let i = 0; i + 1 < rows.length; i++) {
      const p = rows[i]!, q = rows[i + 1]!, n = p.length;
      for (let j = 0; j < (closed ? n : n - 1); j++) this.quad(p[j]!, q[j]!, q[(j + 1) % n]!, p[(j + 1) % n]!, flip);
    }
    return this;
  }
  /** Flat polygon, with an optional hole, facing `out`. */
  cap(poly: V3[], out: V3, hole?: V3[]) {
    const n = unit(out), u = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), v = cross(n, u);
    const flat = (p: V3) => new THREE.Vector2(dot(p, u), dot(p, v));
    const a = [...poly], h = hole ? [...hole] : undefined;
    if (THREE.ShapeUtils.area(a.map(flat)) < 0) a.reverse();
    if (h && THREE.ShapeUtils.area(h.map(flat)) > 0) h.reverse();
    const all = h ? [...a, ...h] : a;
    for (const f of THREE.ShapeUtils.triangulateShape(a.map(flat), h ? [h.map(flat)] : [])) this.tri(all[f[0]!]!, all[f[1]!]!, all[f[2]!]!, out);
    return this;
  }
  geo(crease = 0.75): THREE.BufferGeometry {
    const key = (p: V3) => `${Math.round(p[0] * 5e3)},${Math.round(p[1] * 5e3)},${Math.round(p[2] * 5e3)}`;
    const at = new Map<string, { n: V3; u: V3 }[]>(), cosC = Math.cos(crease);
    const faces = this.t.map((t, i) => { const n = cross(sub(t[1], t[0]), sub(t[2], t[0])), u = unit(n); return { n: this.flat.has(i) ? u : n, u }; });
    this.t.forEach((t, i) => t.forEach((p) => { const k = key(p), l = at.get(k); if (l) l.push(faces[i]!); else at.set(k, [faces[i]!]); }));
    const pos: number[] = [], nor: number[] = [];
    this.t.forEach((t, i) => t.forEach((p) => {
      const s: V3 = [0, 0, 0];
      for (const f of at.get(key(p))!) if (dot(f.u, faces[i]!.u) >= cosC) { s[0] += f.n[0]; s[1] += f.n[1]; s[2] += f.n[2]; }
      pos.push(...p); nor.push(...unit(s));
    }));
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    return g;
  }
}

/** Polygon with soft corners. r = one radius, or one per corner. Points run counter-clockwise. */
function soft(pts: V2[], r: number | number[], seg = 4): V2[] {
  const out: V2[] = [], n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + n - 1) % n]!, b = pts[(i + 1) % n]!, rr = typeof r === "number" ? r : r[i]!;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    if (rr <= 0) { out.push(p); return; }
    const ta = Math.min(rr, la * 0.499) / la, tb = Math.min(rr, lb * 0.499) / lb;
    const A: V2 = [p[0] + (a[0] - p[0]) * ta, p[1] + (a[1] - p[1]) * ta], B: V2 = [p[0] + (b[0] - p[0]) * tb, p[1] + (b[1] - p[1]) * tb];
    // cubic that comes within a hair of a true circle arc
    for (const t of range(0, 1, seg)) {
      const k = 0.5523, s = 1 - t, c1: V2 = [A[0] + (p[0] - A[0]) * k, A[1] + (p[1] - A[1]) * k], c2: V2 = [B[0] + (p[0] - B[0]) * k, B[1] + (p[1] - B[1]) * k];
      out.push([0, 1].map((q) => s * s * s * A[q]! + 3 * s * s * t * c1[q]! + 3 * s * t * t * c2[q]! + t * t * t * B[q]!) as V2);
    }
  });
  return out;
}
const rect = (x0: number, y0: number, x1: number, y1: number): V2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const plus = (cx: number, cy: number, s: number, a: number): V2[] => {
  const h = s / 2, q = a / 2;
  return ([[-q, -h], [q, -h], [q, -q], [h, -q], [h, q], [q, q], [q, h], [-q, h], [-q, q], [-h, q], [-h, -q], [-q, -q]] as V2[]).map(([x, y]) => [cx + x, cy + y]);
};
/** Cross with soft outer corners and crisp inner ones. */
const plusSoft = (cx: number, cy: number, s: number, a: number, r: number, seg: number): V2[] => soft(plus(cx, cy, s, a), Array.from({ length: 12 }, (_, i) => (i % 3 === 2 ? 0 : r)), seg);
/** Moves every point of a counter-clockwise outline inwards. */
function inset(o: V2[], d: number): V2[] {
  const n = o.length;
  return o.map((p, i) => {
    let a = o[(i + n - 1) % n]!, b = o[(i + 1) % n]!;
    if (Math.hypot(a[0] - p[0], a[1] - p[1]) < 1e-6) a = o[(i + n - 2) % n]!;
    if (Math.hypot(b[0] - p[0], b[1] - p[1]) < 1e-6) b = o[(i + 2) % n]!;
    const e1 = Math.hypot(p[0] - a[0], p[1] - a[1]), e2 = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const n1: V2 = [-(p[1] - a[1]) / e1, (p[0] - a[0]) / e1], n2: V2 = [-(b[1] - p[1]) / e2, (b[0] - p[0]) / e2];
    const m: V2 = [n1[0] + n2[0], n1[1] + n2[1]], l = Math.max(0.5, (m[0] * m[0] + m[1] * m[1]) / 2);
    return [p[0] + (m[0] / l) * d, p[1] + (m[1] / l) * d];
  });
}
const handed = (m: MapFn, [u, v]: V2) => { const o = m(u, v, 0); return dot(cross(sub(m(u + 0.01, v, 0), o), sub(m(u, v + 0.01, 0), o)), sub(m(u, v, 0.01), o)) > 0; };
/** Raised plate with a bevelled rim on any surface. w runs from w0 to w1 away from it. back = close the underside too. */
function plate(o: V2[], map: MapFn, w0: number, w1: number, bevel = 0.008, back = false, crease = 0.75): THREE.BufferGeometry {
  const s = new Soup(), ok = handed(map, o[0]!), top = inset(o, bevel);
  const at = (l: V2[], w: number) => l.map(([u, v]) => map(u, v, w));
  const rows = w1 - w0 < 0.031 ? [at(o, w0), at(top, w1)] : [at(o, w0), at(o, w1 - bevel), at(top, w1)];
  s.loft(rows.map((r) => [...r, r[0]!]), ok);
  const mid = map(o[0]![0], o[0]![1], 0), dir = sub(map(o[0]![0], o[0]![1], 1), mid);
  s.cap(rows.at(-1)!, dir);
  if (back) s.cap(rows[0]!, [-dir[0], -dir[1], -dir[2]]);
  return s.geo(crease);
}
/** Cushion: like a plate, but the rim rolls in over `r` and the middle swells by `puff`. */
function pillow(o: V2[], map: MapFn, h: number, r: number, puff = 0.012): THREE.BufferGeometry {
  const s = new Soup(), ok = handed(map, o[0]!), at = (d: number, w: number) => { const l = inset(o, d).map(([u, v]) => map(u, v, w)); return [...l, l[0]!]; };
  const rows = [at(r * 0.45, 0), at(0, r * 0.7), at(0, h - r), at(r * 0.3, h - r * 0.3), at(r, h), at(r * 2.6, h + puff)];
  s.loft(rows, ok).cap(rows.at(-1)!.slice(0, -1), sub(map(o[0]![0], o[0]![1], 1), map(o[0]![0], o[0]![1], 0)));
  return s.geo(1.1);
}
/** Turned shape without the empty triangles LatheGeometry leaves at the axis. pts = [radius, y], from the outside inwards / bottom up. */
function turned(pts: V2[], seg: number, crease = 0.9): THREE.BufferGeometry {
  return new Soup().loft(pts.map(([r, y]) => range(0, PI * 2, seg).map((a): V3 => [Math.sin(a) * r, y, Math.cos(a) * r])), true).geo(crease);
}
/** Thin seam line along a closed outline. */
function seam(o: V2[], map: MapFn, w: number, width = 0.012): THREE.BufferGeometry {
  const s = new Soup(), ok = handed(map, o[0]!), a = o.map(([u, v]) => map(u, v, w)), b = inset(o, width).map(([u, v]) => map(u, v, w));
  return s.loft([[...a, a[0]!], [...b, b[0]!]], ok).geo();
}
/** Flat face w above the surface, no rim. */
const face = (o: V2[], map: MapFn, w: number): THREE.BufferGeometry => new Soup().cap(o.map(([u, v]) => map(u, v, w)), sub(map(o[0]![0], o[0]![1], 1), map(o[0]![0], o[0]![1], 0))).geo();
/** Window: a glass face sunk into a sloping metal frame. */
function pane(g: THREE.Group, o: V2[], map: MapFn) {
  const ok = handed(map, o[0]!), at = (l: V2[], w: number) => { const r = l.map(([u, v]) => map(u, v, w)); return [...r, r[0]!]; };
  put(g, new Soup().loft([at(inset(o, -0.024), -0.002), at(o, 0.016)], ok).geo(), mat("steel", "metal"), { shadow: false });
  put(g, face(o, map, 0.007), mat("denim", "gloss"), { shadow: false });
}
/** A profile [y, out] swept along a path in plan [x, z]. The outside lies to the right of the walking direction. */
function wrap(path: V2[], prof: V2[], ends = false): THREE.BufferGeometry {
  const s = new Soup(), n = path.length;
  const nor = path.map((_, i): V2 => {
    const a = path[Math.max(0, i - 1)]!, b = path[Math.min(n - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });
  const rows = path.map((p, i) => prof.map(([y, w]): V3 => [p[0] + nor[i]![0] * w, y, p[1] + nor[i]![1] * w]));
  s.loft(rows);
  if (ends) { s.cap(rows[0]!, sub(rows[0]![0]!, rows[1]![0]!)); s.cap(rows[n - 1]!, sub(rows[n - 1]![0]!, rows[n - 2]![0]!)); }
  return s.geo();
}
/** Bent tube through points; corners are rounded with radius r. */
function tube(pts: V3[], rad: number, r = 0.05, closed = false, sides = 6, bend = 3): THREE.BufferGeometry {
  const v = pts.map((p) => new THREE.Vector3(...p)), path: THREE.Vector3[] = [], n = v.length;
  v.forEach((p, i) => {
    if (!bend || (!closed && (i === 0 || i === n - 1))) { path.push(p.clone()); return; }
    const a = v[(i + n - 1) % n]!, b = v[(i + 1) % n]!, q = Math.min(r, p.distanceTo(a) * 0.49, p.distanceTo(b) * 0.49);
    const A = p.clone().lerp(a, q / p.distanceTo(a)), B = p.clone().lerp(b, q / p.distanceTo(b));
    for (const t of range(0, 1, bend)) path.push(A.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(B, t * t));
  });
  const m = path.length, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const tan = path.map((_, i) => (closed ? path[(i + 1) % m]!.clone().sub(path[(i + m - 1) % m]!) : path[Math.min(m - 1, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!)).normalize());
  let N = new THREE.Vector3(0, 1, 0); if (Math.abs(tan[0]!.y) > 0.9) N.set(1, 0, 0);
  const rows = closed ? m + 1 : m;
  for (let i = 0; i < rows; i++) {
    const T = tan[i % m]!, P = path[i % m]!; N = N.clone().addScaledVector(T, -N.dot(T)).normalize(); const B = T.clone().cross(N);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * PI * 2, d = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      pos.push(P.x + d.x * rad, P.y + d.y * rad, P.z + d.z * rad); nor.push(d.x, d.y, d.z);
      if (i + 1 < rows) { const p = i * sides + j, q = i * sides + ((j + 1) % sides); idx.push(p, q, p + sides, q, q + sides, p + sides); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx);
  return g;
}

/* ------------------------------------------------------------------ one canvas for the word and all lamps ---- */

/** Lamps and small coloured things share one material: a swatch in a canvas, with a second canvas for what shines. */
const SW = {
  redOff: ["rose", 0.05], redOn: ["rose", 1], blueOff: ["denim", 0.05], blueOn: ["denim", 1], tail: ["rose", 0.3],
  lamp: ["glowWarm", 0.42], head: ["butter", 0.3], blink: ["apricot", 0.15],
  wall: ["sky", 0.16], floor: ["linen", 0.08], line: ["stone", 0], boxA: ["butter", 0.05], boxB: ["sage", 0.05],
} as const satisfies Record<string, readonly [ColorName, number]>;
type Swatch = keyof typeof SW;
const AW = 512, AH = 256, SIGN_H = 160, CELL = 32;
const swUv = (n: Swatch): V2 => { const i = Object.keys(SW).indexOf(n); return [((i % 16) + 0.5) * CELL / AW, 1 - (SIGN_H + CELL * (Math.floor(i / 16) + 1.5)) / AH]; };
let atlasMat: THREE.MeshStandardMaterial | null = null;
function atlas(): THREE.MeshStandardMaterial {
  if (atlasMat) return atlasMat;
  const cv = () => { const c = document.createElement("canvas"); c.width = AW; c.height = AH; return c; };
  const a = cv(), e = cv(), x = a.getContext("2d")!, y = e.getContext("2d")!;
  x.fillStyle = C.porcelain; x.fillRect(0, 0, AW, AH); y.fillStyle = "#000"; y.fillRect(0, 0, AW, AH);
  x.fillStyle = C.rose; x.textAlign = "center"; x.textBaseline = "middle";
  x.font = "900 148px 'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
  ["救", "護", "車"].forEach((ch, i) => { x.fillText(ch, AW / 2 + (i - 1) * 164, SIGN_H / 2 + 4); });
  (Object.keys(SW) as Swatch[]).forEach((n, i) => {
    const [col, glow] = SW[n], px = (i % 16) * CELL, py = SIGN_H + CELL * (Math.floor(i / 16) + 1);
    const base = new THREE.Color(C[col]), deep = base.clone();
    // red and blue lamps: the palette colour multiplied by itself, which is the same hue, only richer
    if (/^(red|blue|tail)/.test(n)) { deep.multiply(base); base.lerp(deep, 0.55); }
    x.fillStyle = `#${base.getHexString()}`; x.fillRect(px, py, CELL, CELL);
    if (glow === 1) { deep.multiply(new THREE.Color(C[col])); deep.multiplyScalar(0.62 / Math.max(deep.r, deep.g, deep.b)); base.copy(deep).multiplyScalar(0.8); x.fillStyle = `#${base.getHexString()}`; x.fillRect(px, py, CELL, CELL); }
    else deep.multiplyScalar(glow);
    y.fillStyle = `#${deep.getHexString()}`; y.fillRect(px, py, CELL, CELL);
  });
  const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  atlasMat = new THREE.MeshStandardMaterial({ map: tex(a), emissiveMap: tex(e), emissive: "#ffffff", emissiveIntensity: 2, roughness: 0.55, metalness: 0, name: "ambulance-atlas" });
  return atlasMat;
}
const uvFill = (count: number, n: Swatch) => { const [u, v] = swUv(n), a = new Float32Array(count * 2); for (let i = 0; i < count; i++) { a[i * 2] = u; a[i * 2 + 1] = v; } return new THREE.BufferAttribute(a, 2); };
/** Copy of a geometry whose whole surface shows one swatch. */
function tint(g: THREE.BufferGeometry, n: Swatch): THREE.BufferGeometry { const c = g.clone(); c.setAttribute("uv", uvFill(c.attributes.position!.count, n)); return c; }

/* ------------------------------------------------------------------ ambulance ---- */

const WR = 0.36, ARCH = 0.42, SKIRT = 0.40, FLOOR = 0.55;
const REAR_W = -1.40, FRONT_W = 1.62;
/** body box */ const BX0 = -2.28, BX1 = 0.72, BHW = 0.87, BTOP = 1.93, BR = 0.17, BEND = 0.12;
/** cab */ const CX1 = 2.28, CHW = 0.80, CR = 0.14, CEND = 0.20, BELT = 1.18;
const cabZ = (y: number) => CHW - Math.max(0, y - BELT) * 0.16;
/** outline of the cab from the side: [x, top] */
const CAB_TOP: V2[] = [[0.58, 1.72], [1.20, 1.72], [1.30, 1.708], [1.38, 1.67], [1.44, 1.61], [1.76, 1.25], [1.81, 1.212], [1.88, 1.192], [2.08, 1.15], [2.28, 1.09]];
const lerpTop = (x: number) => { for (let i = 1; i < CAB_TOP.length; i++) { const a = CAB_TOP[i - 1]!, b = CAB_TOP[i]!; if (x <= b[0]) return a[1] + ((b[1] - a[1]) * Math.max(0, x - a[0])) / (b[0] - a[0]); } return CAB_TOP.at(-1)![1]; };
const archY = (x: number, xw: number) => { const d = Math.abs(x - xw); return d >= ARCH ? SKIRT : Math.max(SKIRT, WR + Math.sqrt(ARCH * ARCH - d * d)); };
const ARCH_A = Math.asin((SKIRT - WR) / ARCH), archAngles = range(PI - ARCH_A, ARCH_A, 9);
const archXs = (xw: number) => archAngles.map((a) => xw + Math.cos(a) * ARCH);

type Hoop = { x: number; i: number };
/** Upper shell of a body at x: from the joint up over the roof and down the other side. The joint hides under the rose band. */
function shell(x: number, hw: (y: number) => number, joint: number, top: number, r: number, crown: number, knee?: number, seg = 4): V3[] {
  const ys = top - r, zs = hw(ys), half: V2[] = [[hw(joint), joint]];
  if (knee !== undefined) { const k = Math.min(knee, (ys + joint) / 2 + 0.02); half.push([hw(k), k]); }
  for (const a of range(0, 90, seg)) half.push([zs - r + r * Math.cos(a * DEG), ys + r * Math.sin(a * DEG)]);
  if (crown) half.push([(zs - r) * 0.66, top + crown]);
  return [...half.map(([z, y]): V3 => [x, y, z]), ...half.reverse().map(([z, y]): V3 => [x, y, -z])];
}
/** One side wall below the joint, with a rolled lower edge. */
const skirt = (x: number, z: number, bottom: number, joint: number, side: number): V3[] => [[x, bottom, side * (z - 0.045)], [x, bottom + 0.03, side * z], [x, joint, side * z]];
/** Row positions of a rounded end: [x offset from the end, inset] */
const roundEnd = (r: number, as: number[]): Hoop[] => as.map((a) => ({ x: r * (1 - Math.sin(a * DEG)), i: r * (1 - Math.cos(a * DEG)) }));

function bodyBox(g: THREE.Group) {
  const s = new Soup(), J = 0.97;
  const rear = roundEnd(BEND, [90, 60, 30, 0]).map((h) => ({ x: BX0 + h.x, i: h.i })), front = roundEnd(BEND, [0, 45, 90]).map((h) => ({ x: BX1 - h.x, i: h.i }));
  const up = [...rear, ...front].map(({ x, i }) => shell(x, () => BHW - i, J, BTOP - i, Math.max(0.05, BR - i), 0.014));
  s.loft(up);
  const all: Hoop[] = [...rear, ...archXs(REAR_W).map((x) => ({ x, i: 0 })), ...front];
  const low = [1, -1].map((side) => all.map(({ x, i }) => skirt(x, BHW - i, archY(x, REAR_W), J, side)));
  s.loft(low[0]!).loft(low[1]!, true);
  // rear frame with the door opening, and its reveal
  const open = soft([[-0.61, FLOOR + 0.004], [0.61, FLOOR + 0.004], [0.61, 1.70], [-0.61, 1.70]], [0, 0, 0.11, 0.11], 3);
  const at = (x: number): V3[] => open.map(([z, y]) => [x, y, z]);
  const end = (k: number): V3[] => [...low[0]!.at(k)!.slice(0, 2), ...up.at(k)!, ...low[1]!.at(k)!.slice(0, 2).reverse()];
  s.cap(end(0), [-1, 0, 0], at(BX0));
  s.cap(end(-1), [1, 0, 0]);
  s.loft([[...at(BX0), at(BX0)[0]!], [...at(BX0 + 0.09), at(BX0 + 0.09)[0]!]]);
  put(g, s.geo(1.0), mat("porcelain", "satin"));
}

function cabin(g: THREE.Group) {
  const s = new Soup(), J = 0.95;
  const nose = roundEnd(CEND, [30, 60, 90]).map((h) => ({ x: CX1 - h.x, i: h.i }));
  const row = ({ x, i }: Hoop) => { const top = lerpTop(x) - i, r = Math.max(0.06, CR - i * 0.4); return { top, r, j: Math.min(J, top - r - 0.05) }; };
  const xs: Hoop[] = CAB_TOP.map((p) => ({ x: p[0], i: 0 })).filter((h) => h.x <= CX1 - CEND);
  const up = [...xs, ...nose].map((h) => { const { top, r, j } = row(h); return shell(h.x, (y) => cabZ(y) - h.i, j, top, r, 0, BELT); });
  s.loft(up);
  const all: Hoop[] = [xs[0]!, ...archXs(FRONT_W).map((x) => ({ x, i: 0 })), xs.at(-1)!, ...nose];
  const low = [1, -1].map((side) => all.map((h) => skirt(h.x, CHW - h.i, archY(h.x, FRONT_W) + h.i * 0.2, row(h).j, side)));
  s.loft(low[0]!).loft(low[1]!, true);
  s.cap([...low[0]!.at(-1)!.slice(0, 2), ...up.at(-1)!, ...low[1]!.at(-1)!.slice(0, 2).reverse()], [1, 0, 0]);
  put(g, s.geo(), mat("porcelain", "satin"));
}

/** Rounded lip round a wheel arch, dark wheel house behind it. side = 1 or -1 (z). */
function wheelArch(g: THREE.Group, xw: number, z: number, side: 1 | -1) {
  const as = archAngles.map((a, i) => (i === 0 ? a + 0.04 : i === 9 ? a - 0.04 : a));
  const prof: V2[] = [[-0.012, -0.06], [-0.01, 0.026], [0.026, 0.038], [0.058, -0.004]];
  const at = (a: number, [r, w]: V2): V3 => [xw + Math.cos(a) * (ARCH + r), WR + Math.sin(a) * (ARCH + r), side * (z + w)];
  const lip = new Soup().loft(prof.map((p) => as.map((a) => at(a, p))), side > 0);
  for (const i of [0, 9]) lip.cap(prof.map((p) => at(as[i]!, p)), [0, -1, 0]);
  put(g, lip.geo(1.2), mat("porcelain", "satin"));
  const zi = 0.5, row = (w: number) => as.map((a) => at(a, [-0.005, w - z]));
  put(g, new Soup().loft([row(zi), row(z - 0.05)], side > 0).cap(row(zi), [0, 0, side]).geo(), mat("charcoal", "satin"), { shadow: false });
}

function wheel(name: string, x: number, zOut: number, side: 1 | -1): THREE.Group {
  const w = new THREE.Group(); w.name = name; w.position.set(x, WR, side * (zOut - 0.13));
  const turn = new THREE.Group(); turn.rotation.x = side * PI / 2; w.add(turn); // +y of the lathe points outwards
  put(turn, turned([[WR, -0.12], [WR, 0.06], [0.328, 0.124], [0.236, 0.122]], 20, 1.2), mat("charcoal", "satin"));
  put(turn, turned([[0.242, 0.10], [0.226, 0.13], [0, 0.112]], 16), mat("porcelain", "satin"));
  put(turn, turned([[0.082, 0.105], [0.07, 0.14], [0, 0.15]], 9, 1.2), mat("rose", "satin"));
  const holes = new Soup();
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2, y = 0.1275; holes.cap(range(0, PI * 2 * (6 / 7), 6).map((b): V3 => [Math.cos(a) * 0.157 + Math.cos(b) * 0.037, y, Math.sin(a) * 0.157 + Math.sin(b) * 0.037]), [0, 1, 0]); }
  put(turn, holes.geo(), mat("charcoal", "satin"), { shadow: false });
  return mergeStatic(w);
}

const ROSE: V2 = [0.87, 1.07], SKYB: V2 = [1.10, 1.145];
const bandProf = ([y0, y1]: V2, w = 0.011): V2[] => [[y0, -0.004], [y0 + 0.007, w], [y1 - 0.007, w], [y1, -0.004]];

function rearDoor(name: string, side: 1 | -1): THREE.Group {
  const d = new THREE.Group(); d.name = name; d.position.set(BX0 - 0.006, 0, side * 0.605);
  const map: MapFn = (u, v, w) => [-w, v, u], zi: number = -side * 0.602, zo: number = -side * 0.007;
  const box = (a: number, b: number, y0: number, y1: number): V2[] => rect(Math.min(a, b), y0, Math.max(a, b), y1);
  const topOuter = side > 0 ? [0.035, 0.035, 0.10, 0.035] : [0.035, 0.035, 0.035, 0.10];
  put(d, plate(soft(box(zi, zo, FLOOR + 0.02, 1.690), topOuter, 3), map, -0.062, 0, 0.016, true), mat("porcelain", "satin"));
  const win = soft(box(zi + side * 0.10, zo - side * 0.10, 1.245, 1.595), 0.07, 3);
  pane(d, win, map);
  const back: MapFn = (u, v, w) => [0.062 + w, v, u];
  put(d, face(win, back, 0.004), mat("denim", "gloss"), { shadow: false });
  put(d, tint(face(soft(box(zi + side * 0.05, zo - side * 0.05, 0.64, 1.16), 0.05, 2), back, 0.004), "wall"), atlas(), { shadow: false });
  put(d, plate(box(zi + side * 0.004, zo - side * 0.004, ...ROSE), map, -0.004, 0.011, 0.005), mat("rose", "satin"), { shadow: false });
  put(d, plate(box(zi + side * 0.004, zo - side * 0.004, ...SKYB), map, -0.004, 0.011, 0.005), mat("sky", "satin"), { shadow: false });
  put(d, plate(soft(box(zi + side * 0.045, zi + side * 0.10, 0.66, 0.83), 0.024, 1), map, 0, 0.03, 0.014, false, 1.1), mat("steel", "metal"));
  for (const y of [0.76, 1.52]) put(d, new THREE.BoxGeometry(0.03, 0.12, 0.045), mat("steel", "metal"), { at: [-0.01, y, -side * 0.004] });
  return mergeStatic(d);
}

export function buildAmbulance(): Piece {
  const g = new THREE.Group();
  const paint = mat("porcelain", "satin"), rose = mat("rose", "satin"), sky = mat("sky", "satin"), dark = mat("charcoal", "satin"), glass = mat("denim", "gloss"), steel = mat("steel", "metal");
  bodyBox(g); cabin(g);
  const at = atlas();

  /* interior: walls with their faces inwards, floor, bench, cupboard, shelf, lamp */
  const inside = (x: number) => shell(x, () => 0.79, FLOOR, 1.85, 0.12, 0, undefined, 3);
  put(g, tint(new Soup().loft([inside(BX0 + 0.09), inside(0.58)], true).cap(inside(0.58), [-1, 0, 0]).geo(), "wall"), at, { shadow: false });
  put(g, tint(new Soup().cap([[BX0 + 0.01, FLOOR, -0.79], [0.58, FLOOR, -0.79], [0.58, FLOOR, 0.79], [BX0 + 0.01, FLOOR, 0.79]], [0, 1, 0]).geo(), "floor"), at, { shadow: false });
  const solid = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material, sw?: Swatch) =>
    put(g, sw ? tint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), sw) : new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m, { at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], shadow: false });
  const up: MapFn = (u, v, w) => [u, w, -v];
  solid(-2.02, -0.2, FLOOR, 0.86, 0.42, 0.78, paint);
  put(g, plate(soft(rect(-2.03, -0.785, -0.19, -0.395), 0.04, 1), up, 0, 0.10, 0.03), glass, { at: [0, 0.855, 0], shadow: false });
  put(g, plate(soft(rect(-2.03, 1.05, -0.19, 1.33), 0.05, 1), (u, v, w) => [u, v, 0.79 - w], 0, 0.08, 0.03), glass, { shadow: false });
  solid(-2.02, -0.2, FLOOR, 0.92, -0.78, -0.43, paint);
  solid(-2.03, -0.19, 0.92, 0.955, -0.788, -0.415, rose);
  solid(-1.9, -0.6, 1.32, 1.355, -0.788, -0.55, paint);
  put(g, tint(plate(soft(rect(-1.80, 0.57, -1.44, 0.77), 0.03, 1), up, 0, 0.21, 0.02), "boxA"), at, { at: [0, 1.355, 0], shadow: false });
  put(g, tint(plate(soft(rect(-1.34, 0.57, -1.05, 0.76), 0.03, 1), up, 0, 0.16, 0.02), "boxB"), at, { at: [0, 1.355, 0], shadow: false });
  put(g, tint(plate(soft(rect(-1.7, -0.11, -0.5, 0.11), 0.08, 2), (u, v, w) => [u, 1.852 - w, v], -0.002, 0.025, 0.012), "lamp"), at, { shadow: false });

  /* underside and wheel houses */
  put(g, new THREE.BoxGeometry(4.3, 0.22, 0.98), dark, { at: [0, 0.42, 0] });
  for (const [x0, x1] of [[-2.2, REAR_W - ARCH], [REAR_W + ARCH, FRONT_W - ARCH], [FRONT_W + ARCH, 2.15]] as const) put(g, new Soup().cap([[x0, 0.44, -0.78], [x1, 0.44, -0.78], [x1, 0.44, 0.78], [x0, 0.44, 0.78]], [0, -1, 0]).geo(), dark);

  for (const side of [1, -1] as const) {
    const on: MapFn = (u, v, w) => [u, v, side * (BHW + w)];
    const cab: MapFn = (u, v, w) => [u, v + w * 0.16 * (v > BELT ? 1 : 0), side * (cabZ(v) + w)];
    wheelArch(g, REAR_W, BHW, side); wheelArch(g, FRONT_W, CHW, side);

    /* bands: over the rear pillar, round the corner, along the box, then along the cab */
    const arc = (cx: number, cz: number, r: number, a0: number, a1: number, n = 4): V2[] => range(a0, a1, n).map((a) => [cx + Math.cos(a * DEG) * r, side * (cz + Math.sin(a * DEG) * r)]);
    const boxPath: V2[] = [[BX0, side * 0.614], ...arc(BX0 + BEND, BHW - BEND, BEND, 180, 90, 3), ...arc(BX1 - BEND, BHW - BEND, BEND, 90, 25, 2)];
    const run = (p: V2[]) => (side > 0 ? p : [...p].reverse());
    put(g, wrap(run(boxPath), bandProf(ROSE), true), rose, { shadow: false });
    put(g, wrap(run(boxPath), [[SKYB[0], 0.006], [SKYB[1], 0.006]]), sky, { shadow: false });
    // on the cab the bands end in a soft dart above the front wheel
    put(g, plate(soft([[0.64, ROSE[0]], [1.86, ROSE[0]], [2.02, ROSE[0] + 0.05], [1.90, ROSE[1]], [0.64, ROSE[1]]], [0, 0.06, 0.03, 0.06, 0], 3), cab, -0.004, 0.011, 0.006), rose, { shadow: false });
    put(g, plate(soft([[0.64, SKYB[0]], [1.80, SKYB[0]], [1.74, SKYB[1]], [0.64, SKYB[1]]], [0, 0.015, 0.02, 0], 2), cab, -0.004, 0.011, 0.006), sky, { shadow: false });

    /* big cross, the word, side door with window */
    put(g, plate(plusSoft(-1.80, 1.455, 0.46, 0.165, 0.03, 1), on, -0.004, 0.024, 0.01), rose);
    const sign = new THREE.PlaneGeometry(1.2, 0.375), uv = sign.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - ((1 - uv.getY(i)) * SIGN_H) / AH);
    put(g, sign, at, { at: [-0.86, 1.455, side * (BHW + 0.004)], rot: [0, side > 0 ? 0 : PI, 0], shadow: false });
    put(g, tint(seam(soft(rect(-0.20, 0.50, 0.55, 1.72), 0.07, 2), on, 0.0135, 0.012), "line"), at, { shadow: false });
    const w1 = soft(rect(-0.10, 1.25, 0.45, 1.62), 0.08, 3);
    pane(g, w1, on);
    put(g, plate(soft(rect(-0.15, 0.73, 0.02, 0.785), 0.022, 1), on, 0, 0.03, 0.014, false, 1.1), steel);

    /* cab door, window, handle, mirror */
    const R = ARCH + 0.09, a1 = Math.acos((1.70 - FRONT_W) / R), a0 = PI - Math.asin((0.50 - WR) / R);
    const door: V2[] = [...soft([[0.80, 0.50], [0.90, 0.50]], 0), ...range(a0, a1, 8).map((a): V2 => [FRONT_W + Math.cos(a) * R, WR + Math.sin(a) * R]), [1.70, 1.02], [1.70, BELT], [1.665, 1.225], [1.375, 1.55], [1.33, 1.572], [0.86, 1.572], [0.815, 1.555], [0.80, 1.51], [0.80, BELT]];
    put(g, tint(seam(door, cab, 0.0135, 0.012), "line"), at, { shadow: false });
    const w2 = soft([[0.89, 1.245], [1.575, 1.245], [1.315, 1.535], [0.89, 1.535]], [0.05, 0.05, 0.06, 0.05], 3);
    pane(g, w2, cab);
    put(g, plate(soft(rect(0.86, 0.73, 1.03, 0.785), 0.022, 1), cab, 0, 0.03, 0.014, false, 1.1), steel);
    put(g, tube([[1.60, 1.25, side * 0.76], [1.66, 1.25, side * 0.86], [1.66, 1.32, side * 0.885]], 0.017, 0, false, 5, 0), dark);
    put(g, plate(soft(rect(0.825, 1.28, 0.945, 1.49), 0.05, 2), (u, v, w) => [1.62 + w, v, side * u], 0, 0.085, 0.032, true, 1), paint);
    put(g, face(soft(rect(0.84, 1.297, 0.93, 1.473), 0.035, 1), (u, v, w) => [1.62 - w, v, side * u], 0.004), glass, { shadow: false });

    /* sill between the wheels, tail lights */
    const sill: V2[] = [[0.34, -0.10], [0.34, 0.022], [0.418, 0.022], [0.436, -0.004]];
    const line = (x0: number, x1: number, z: number): V2[] => run([[x0, side * z], [x1, side * z]]);
    put(g, wrap(line(-0.93, 0.60, BHW), sill, true), dark); put(g, wrap(line(0.60, 1.15, CHW), sill, true), dark);
    put(g, plate(soft(rect(0.63, 0.57, 0.758, 0.842), 0.062, 2), (u, v, w) => [BX0 - w, v, side * u], -0.002, 0.02, 0.01), steel, { shadow: false });
    for (const [y, sw] of [[0.775, "tail"], [0.637, "blink"]] as const) put(g, tint(turned([[0.049, 0.016], [0.038, 0.038], [0, 0.045]], 10, 1.2), sw), at, { at: [BX0, y, side * 0.694], rot: [0, 0, PI / 2], shadow: false });
    /* headlight: big round eye */
    put(g, turned([[0.162, -0.006], [0.148, 0.048], [0.122, 0.034]], 18, 0.8), steel, { at: [CX1, 0.80, side * 0.45], rot: [0, 0, -PI / 2] });
    put(g, tint(turned([[0.126, 0.03], [0.095, 0.056], [0, 0.07]], 16, 1.2), "head"), at, { at: [CX1, 0.80, side * 0.45], rot: [0, 0, -PI / 2], shadow: false });
  }

  /* bumpers, front and rear, wrapped round the corners */
  const bump: V2[] = [[0.325, -0.05], [0.33, 0.045], [0.365, 0.066], [0.475, 0.066], [0.512, 0.045], [0.518, -0.03]];
  const front: V2[] = [[2.085, CHW], ...range(90, 0, 4).map((a): V2 => [CX1 - CEND + Math.cos(a * DEG) * CEND, CHW - CEND + Math.sin(a * DEG) * CEND])];
  put(g, wrap([...front, ...[...front].reverse().map(([x, z]): V2 => [x, -z])], bump, true), dark);
  const back: V2[] = [[-1.90, BHW], ...range(90, 180, 3).map((a): V2 => [BX0 + BEND + Math.cos(a * DEG) * BEND, BHW - BEND + Math.sin(a * DEG) * BEND])];
  put(g, wrap([...[...back].map(([x, z]): V2 => [x, -z]), ...[...back].reverse()], bump, true), dark);

  /* smiling grille */
  const nose: MapFn = (u, v, w) => [CX1 + w, v, -u];
  const along = range(0, PI, 8).map((a) => (1 - Math.cos(a)) / 2); // more points near the corners of the mouth
  const top = along.map((t): V2 => [0.25 - 0.5 * t, 0.805 - 0.085 * Math.sin(t * PI)]), low = along.map((t): V2 => [-0.25 + 0.5 * t, 0.80 - 0.19 * Math.sin(t * PI) ** 0.6]);
  put(g, plate([...low, ...top.slice(1, -1)], nose, -0.004, 0.022, 0.008), dark);
  put(g, tube(range(-0.18, 0.18, 6).map((z): V3 => [CX1 + 0.024, 0.80 - 0.135 * Math.cos((z / 0.25) * PI / 2) ** 0.75, z]), 0.009, 0, false, 4, 0), steel);

  /* windscreen */
  const wa: V2 = [1.76, 1.25], wb: V2 = [1.44, 1.61], wl = Math.hypot(wb[0] - wa[0], wb[1] - wa[1]), du: V2 = [(wb[0] - wa[0]) / wl, (wb[1] - wa[1]) / wl];
  const ws: MapFn = (u, v, w) => [wa[0] + du[0] * v + du[1] * w, wa[1] + du[1] * v - du[0] * w, -u];
  const shield = soft([[-0.635, 0.03], [0.635, 0.03], [0.60, wl - 0.02], [-0.60, wl - 0.02]], 0.075, 4);
  pane(g, shield, ws);
  for (const z of [-0.05, 0.42]) put(g, tube([ws(z, 0.02, 0.02), ws(z - 0.06, 0.07, 0.026), ws(z - 0.34, 0.12, 0.022)], 0.009, 0, false, 4, 0), dark, { shadow: false });

  /* roof: cross, vent, light bar */
  const roof: MapFn = (u, v, w) => [u, BTOP + 0.014 + w, -v];
  put(g, plate(plusSoft(-0.98, 0, 0.84, 0.29, 0.06, 2), roof, -0.006, 0.02, 0.01), rose);
  put(g, plate(soft(rect(-2.0, -0.21, -1.66, 0.21), 0.07, 2), roof, -0.006, 0.075, 0.03), paint);
  for (const x of [-1.90, -1.83, -1.76]) put(g, new THREE.BoxGeometry(0.03, 0.02, 0.27), dark, { at: [x, BTOP + 0.084, 0], shadow: false });
  put(g, plate(soft(rect(0.22, -0.62, 0.56, 0.62), 0.14, 3), roof, -0.006, 0.05, 0.02), dark);
  put(g, plate(soft(rect(0.265, -0.07, 0.515, 0.07), 0.04, 1), roof, 0.045, 0.135, 0.035, false, 1.1), steel);

  /* the two domes: one mesh each; setLights swaps which swatch they show */
  const domes = (["red", "blue"] as const).map((c, i) => {
    const h = new THREE.Group(); h.name = `mv-dome-${c}`; h.position.set(0.39, BTOP + 0.062, i ? -0.325 : 0.325);
    const geo = turned([[1, 0], [0.98, 0.42], [0.84, 0.76], [0.5, 0.95], [0, 1]], 14, 1.4).scale(0.125, 0.145, 0.225), n = geo.attributes.position!.count;
    const on = uvFill(n, `${c}On`), off = uvFill(n, `${c}Off`);
    geo.setAttribute("uv", off); put(h, geo, at); g.add(h);
    return { geo, on, off };
  });

  const wheels = [wheel("mv-wheel-1", FRONT_W, CHW + 0.02, 1), wheel("mv-wheel-2", FRONT_W, CHW + 0.02, -1), wheel("mv-wheel-3", REAR_W, BHW + 0.01, 1), wheel("mv-wheel-4", REAR_W, BHW + 0.01, -1)];
  const dl = rearDoor("mv-door-l", -1), dr = rearDoor("mv-door-r", 1);
  g.add(...wheels, dl, dr);
  mergeStatic(g);

  /** t in seconds. on = red and blue take turns, five changes a second; off = both dim. */
  g.userData.setLights = (t: number, on: boolean) => domes.forEach((d, i) => d.geo.setAttribute("uv", on && Math.floor(t * 5) % 2 === i ? d.on : d.off));
  /** distance = way driven towards +X since the start, in units (not the step of one frame). */
  g.userData.roll = (distance: number) => wheels.forEach((w) => { w.rotation.z = -distance / WR; });
  /** floor centre of the loaded stretcher (fold it first, k = 1), and its turn: head towards the cab */
  g.userData.slot = [-1.19, FLOOR, 0] as V3;
  g.userData.slotTurn = -PI / 2;

  return piece("ambulance", g, {
    label: "救護車", footprint: [4.7, 1.9], height: 2.15,
    anchors: [
      { name: "load", at: [-3.85, 0, 0], facing: PI / 2, pose: "stand", approach: [-4.2, 0] },
      { name: "driver", at: [1.1, 0, 1.3], facing: PI, pose: "stand", approach: [1.1, 1.6] },
    ],
  }, (k) => { dl.rotation.y = -110 * DEG * k; dr.rotation.y = 110 * DEG * k; });
}

/* ------------------------------------------------------------------ stretcher ---- */

export function buildStretcher(): Piece {
  const g = new THREE.Group();
  const steel = mat("steel", "metal"), pad = mat("apricot", "fabric"), dark = mat("charcoal", "satin"), linen = mat("porcelain", "fabric");
  const TOP = 0.62, DROP = 0.30, PIVOT = 0.115, HALF = 0.50;

  /* bed part; its origin is the floor, the whole group sinks when folded */
  const bed = new THREE.Group(); bed.name = "mv-top";
  const fy = TOP - 0.16;
  put(bed, tube([[-0.285, fy, -0.80], [0.285, fy, -0.80], [0.285, fy, 0.80], [-0.285, fy, 0.80]], 0.02, 0.10, true, 6, 2), steel);
  for (const z of [-0.38, 0.38]) put(bed, cyl(0.013, 0.013, 0.56, 5, true), steel, { at: [0, fy, z], rot: [0, 0, PI / 2] });
  for (const e of [-1, 1]) {
    put(bed, tube([[-0.17, fy, e * 0.79], [-0.17, fy + 0.02, e * 0.957], [0.17, fy + 0.02, e * 0.957], [0.17, fy, e * 0.79]], 0.016, 0.06, false, 6, 2), steel);
    put(bed, cyl(0.024, 0.024, 0.22, 6), dark, { at: [0, fy + 0.02, e * 0.953], rot: [0, 0, PI / 2] });
  }
  const lie: MapFn = (u, v, w) => [u, w, -v];
  // mattress: body and a head part that is tilted up, with a gap between them
  put(bed, pillow(soft(rect(-0.27, -0.83, 0.27, 0.297), 0.07, 2), lie, 0.13, 0.045, 0.01), pad, { at: [0, TOP - 0.14, 0] });
  const tilt = 13 * DEG, head = new THREE.Group(); head.position.set(0, TOP - 0.14, -0.305); head.rotation.x = tilt; bed.add(head);
  put(head, pillow(soft(rect(-0.27, 0.004, 0.27, 0.53), 0.07, 2), lie, 0.13, 0.045, 0.01), pad);
  put(head, pillow(soft(rect(-0.19, 0.24, 0.19, 0.48), 0.09, 2), lie, 0.05, 0.03, 0.03), linen, { at: [0, 0.132, 0] });
  // stays that hold the raised head part
  for (const x of [-0.2, 0.2]) put(bed, cyl(0.012, 0.012, 0.125, 5, true), steel, { at: [x, fy + 0.055, -0.70] });
  put(bed, cyl(0.013, 0.013, 0.56, 5, true), steel, { at: [0, fy, -0.70], rot: [0, 0, PI / 2] });
  // straps: over the mattress and down both edges
  for (const z of [0.02, 0.50]) {
    const hoopAt = (o: number, dz: number): V3[] => ([[-0.27 - o, TOP - 0.13], [-0.27 - o, TOP - 0.05], [-0.255 - o * 0.8, TOP - 0.015], [-0.22, TOP + o], [0.22, TOP + o], [0.255 + o * 0.8, TOP - 0.015], [0.27 + o, TOP - 0.05], [0.27 + o, TOP - 0.13]] as V2[]).map(([x, y]) => [x, y, z + dz]);
    put(bed, new Soup().loft([hoopAt(0.001, 0.034), hoopAt(0.009, 0.029), hoopAt(0.009, -0.029), hoopAt(0.001, -0.034)], true).geo(0.9), dark, { shadow: false });
    put(bed, plate(soft(rect(0.05, z - 0.045, 0.16, z + 0.045), 0.02, 1), (u, v, w) => [u, TOP + 0.009 + w, v], -0.004, 0.016, 0.006), steel);
  }
  // low rails
  for (const s of [-1, 1]) {
    put(bed, tube([[s * 0.313, fy + 0.005, -0.18], [s * 0.313, fy + 0.235, -0.18], [s * 0.313, fy + 0.235, 0.62], [s * 0.313, fy + 0.005, 0.62]], 0.013, 0.07, false, 5, 3), steel);
    put(bed, cyl(0.011, 0.011, 0.22, 5, true), steel, { at: [s * 0.313, fy + 0.115, 0.22] });
  }

  /* scissor legs, turning round their crossing; castors stay upright */
  const len = Math.hypot(HALF * 2, fy - PIVOT);
  const legs = ([[-1, 0.232], [1, 0.192]] as const).map(([dir, x], i) => {
    const l = new THREE.Group(); l.name = `mv-legs-${i + 1}`; g.add(l);
    for (const s of [-1, 1]) put(l, cyl(0.016, 0.016, len, 6, true), steel, { at: [s * x, 0, 0], rot: [PI / 2, 0, 0] });
    for (const e of [-1, 1]) put(l, cyl(0.014, 0.014, e * dir > 0 ? 0.40 : x * 2, 6, true), steel, { at: [0, 0, e * len / 2], rot: [0, 0, PI / 2] });
    if (i) put(l, cyl(0.024, 0.024, 0.52, 6), dark, { rot: [0, 0, PI / 2] });
    return { g: mergeStatic(l), dir };
  });
  const axles = [-1, 1].map((e) => {
    const a = new THREE.Group(); a.name = `mv-castors-${e < 0 ? "head" : "foot"}`; g.add(a);
    for (const s of [-1, 1]) {
      put(a, cyl(0.058, 0.058, 0.036, 10), dark, { at: [s * 0.226, 0.058, 0], rot: [0, 0, PI / 2] });
      put(a, new THREE.BoxGeometry(0.012, 0.085, 0.034), steel, { at: [s * 0.255, 0.085, 0], shadow: false });
      put(a, new THREE.BoxGeometry(0.062, 0.018, 0.045), steel, { at: [s * 0.23, 0.129, 0] });
    }
    return { g: mergeStatic(a), e };
  });
  g.add(mergeStatic(bed)); mergeStatic(g);

  const fold = (k: number) => {
    const h = fy - PIVOT - DROP * k, a = Math.asin(h / len);
    bed.position.y = -DROP * k;
    for (const l of legs) { l.g.position.y = PIVOT + h / 2; l.g.rotation.x = l.dir * a; }
    for (const x of axles) x.g.position.z = x.e * (len / 2) * Math.cos(a);
  };
  fold(0);
  return piece("stretcher", g, {
    label: "擔架床", footprint: [0.66, 1.95], height: TOP,
    anchors: [
      { name: "lie", at: [0, TOP, 0.10], facing: 0, pose: "sleep", approach: [0.75, 0.10] },
      { name: "carry-l", at: [-0.62, 0, 0], facing: PI / 2, pose: "stand", approach: [-0.75, 0] },
      { name: "carry-r", at: [0.62, 0, 0], facing: -PI / 2, pose: "stand", approach: [0.75, 0] },
    ],
  }, fold);
}

/* ------------------------------------------------------------------ traffic cone ---- */

export function buildTrafficCone(): Piece {
  const g = new THREE.Group(), body = mat("apricot", "satin");
  put(g, plate(soft(rect(-0.17, -0.17, 0.17, 0.17), 0.05, 4), (u, v, w) => [u, w, -v], 0, 0.04, 0.012), body);
  const r = (y: number) => 0.125 - (y - 0.05) * 0.235;
  put(g, turned([[0.145, 0.036], [0.136, 0.046], [r(0.06), 0.062], [r(0.19), 0.19]], 20), body);
  put(g, turned([[r(0.19), 0.19], [r(0.19) + 0.005, 0.193], [r(0.30) + 0.005, 0.297], [r(0.30), 0.30]], 20), mat("porcelain", "satin"));
  put(g, turned([[r(0.30), 0.30], [r(0.43), 0.43], [r(0.45) - 0.003, 0.452], [0.02, 0.46], [0.014, 0.452], [0.012, 0.42]], 20), body);
  mergeStatic(g);
  return piece("traffic-cone", g, { footprint: [0.34, 0.34], height: 0.46, anchors: [] });
}
