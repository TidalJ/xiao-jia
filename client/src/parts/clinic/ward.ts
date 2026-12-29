/* Ward 病床房: the bed (打針換藥), the patient monitor (監測儀), the drip stand (點滴) and the leg pillow.
   Colours: porcelain + cream + oak, sage blankets, sky for water and small accents. */
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { C, mat, mergeStatic, piece, put, type Piece } from "../shared/kit";
import { fit, cyl, lathe, sph, torus } from "./fit";

type V2 = [number, number];
type V3 = [number, number, number];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const sstep = (a: number, b: number, v: number) => { const q = clamp01((v - a) / (b - a)); return q * q * (3 - 2 * q); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/* ------------------------------------------------------------------ geometry helpers */

const withUv = (g: THREE.BufferGeometry) => {
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 2), 2));
  return g;
};
/** Skin over a grid of points, rows x cols. */
function skin(rows: V3[][], flip = false): THREE.BufferGeometry {
  const nc = rows[0]!.length, pos: number[] = [], idx: number[] = [];
  for (const r of rows) for (const p of r) pos.push(...p);
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < nc - 1; j++) {
    const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1;
    if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return withUv(g);
}
interface Level { y: number; w: number; d: number; r: number; x?: number; z?: number }
/** Stacked rounded rectangles joined into one soft body. Flat ends stay flat, edges read as round. */
function loft(levels: Level[], cs = 4): THREE.BufferGeometry {
  cs = fit(Math.max(...levels.map((l) => l.r)), cs, Math.PI / 2);
  const n = 4 * (cs + 1), pos: number[] = [], idx: number[] = [];
  for (const l of levels) {
    const r = Math.max(0.0005, Math.min(l.r, l.w / 2 - 0.0005, l.d / 2 - 0.0005));
    for (let q = 0; q < 4; q++) for (let i = 0; i <= cs; i++) {
      const a = (q + i / cs) * Math.PI / 2, sx = q === 0 || q === 3 ? 1 : -1, sz = q < 2 ? 1 : -1;
      pos.push((l.x ?? 0) + sx * (l.w / 2 - r) + Math.cos(a) * r, l.y, (l.z ?? 0) + sz * (l.d / 2 - r) + Math.sin(a) * r);
    }
  }
  for (let k = 0; k < levels.length - 1; k++) for (let i = 0; i < n; i++) {
    const a = k * n + i, b = k * n + (i + 1) % n, c = a + n, d = b + n;
    idx.push(a, c, b, b, c, d);
  }
  const last = (levels.length - 1) * n;
  for (let i = 1; i < n - 1; i++) { idx.push(0, i, i + 1); idx.push(last, last + i + 1, last + i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const nor = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < n; i++) { nor.setXYZ(i, 0, -1, 0); nor.setXYZ(last + i, 0, 1, 0); }
  return withUv(g);
}
/** Rounded slab, centred: w x h x d, plan corners r, edge rounding b in bs steps. */
function slab(w: number, h: number, d: number, r: number, b: number, cs = 4, bs = 1): THREE.BufferGeometry {
  const lv: Level[] = [];
  for (let i = 0; i <= bs; i++) {
    const a = (i / bs) * Math.PI / 2, inset = b * (1 - Math.sin(a));
    lv.push({ y: -h / 2 + b * (1 - Math.cos(a)), w: w - inset * 2, d: d - inset * 2, r: Math.max(r - inset, 0.001) });
  }
  for (let i = bs; i >= 0; i--) { const l = lv[i]!; lv.push({ ...l, y: -l.y }); }
  return loft(lv, cs);
}
/** Plate from an outline with holes (XY), thickness along z, centred, all edges rounded by b. */
function plate(outline: THREE.Vector2[], holes: THREE.Vector2[][], t: number, b: number): THREE.BufferGeometry {
  const s = new THREE.Shape(outline); s.holes.push(...holes.map((h) => new THREE.Path(h)));
  const e = new THREE.ExtrudeGeometry(s, { depth: t - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 1 });
  e.translate(0, 0, -(t - 2 * b) / 2);
  e.deleteAttribute("normal"); e.deleteAttribute("uv");
  const g = mergeVertices(e, 1e-4);
  g.computeVertexNormals();
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getZ(i)) > t / 2 - 1e-4) n.setXYZ(i, 0, 0, Math.sign(p.getZ(i)));
    else { const l = Math.hypot(n.getX(i), n.getY(i)) || 1; n.setXYZ(i, n.getX(i) / l, n.getY(i) / l, 0); }
  }
  return withUv(g);
}
/** Rounded rectangle, n steps a corner; `arch` lifts the middle of the top edge. */
function rr(cx: number, cy: number, w: number, h: number, r: number, n: number, arch = 0): THREE.Vector2[] {
  n = fit(r, n, Math.PI / 2);
  const out: THREE.Vector2[] = [];
  const c: V2[] = [[cx + w / 2 - r, cy + h / 2 - r], [cx - w / 2 + r, cy + h / 2 - r], [cx - w / 2 + r, cy - h / 2 + r], [cx + w / 2 - r, cy - h / 2 + r]];
  c.forEach(([x, y], q) => {
    for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; out.push(new THREE.Vector2(x + Math.cos(a) * r, y + Math.sin(a) * r)); }
    if (q === 0 && arch) for (const f of [0.55, 0, -0.55]) out.push(new THREE.Vector2(cx + f * (w / 2 - r), cy + h / 2 + arch * (1 - f * f)));
  });
  return out;
}
/** Round bar bent in one plane (normal n), with a ring exactly at every point. */
function hoop(pts: THREE.Vector3[], n: THREE.Vector3, r: number, rad: number, closed = true): THREE.BufferGeometry {
  rad = fit(r, rad);
  const N = pts.length, t = new THREE.Vector3(), o = new THREE.Vector3(), rows: V3[][] = [];
  for (let i = 0; i <= (closed ? N : N - 1); i++) {
    const p = pts[i % N]!, a = closed ? (i + 1) % N : Math.min(N - 1, i + 1), b = closed ? (i + N - 1) % N : Math.max(0, i - 1);
    t.subVectors(pts[a]!, pts[b]!).normalize(); o.crossVectors(t, n).normalize();
    rows.push(Array.from({ length: rad + 1 }, (_, j): V3 => { const a = (j / rad) * Math.PI * 2, c = Math.cos(a) * r, q = Math.sin(a) * r; return [p.x + o.x * c + n.x * q, p.y + o.y * c + n.y * q, p.z + o.z * c + n.z * q]; }));
  }
  const g = skin(rows); // the seams share a place, so they must share a normal too
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  const m = mergeVertices(g, 1e-5); m.computeVertexNormals();
  return withUv(m);
}
/** Flat rounded card, facing +Z, uv 0..1 across it. */
function card(w: number, h: number, r: number, n = 2): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(new THREE.Shape(rr(0, 0, w, h, r, n))), p = g.attributes.position!, uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}
/** Bent round bar or hose through points. */
const tube = (pts: V3[], r: number, seg: number, rad = 6, closed = false) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, "centripetal"), seg, r, fit(r, rad), closed);

/* ------------------------------------------------------------------ bed */

const BED = { top: 0.5, base: 0.336, half: 0.44, end: 1.0, hingeZ: -0.06, hingeY: 0.418, hipZ: 0.06, lift: 0.75 } as const;

interface Row { z: number; /** share of the cloth's thickness */ m: number; /** share of the body mound */ h: number }
interface Cloth { off: number; drop: number; rows: Row[]; tops: number[]; mound: (x: number, z: number) => number }
/** Cloth over the mattress: flat on top, round the edge, down the side, hem turned in. */
function cloth(o: Cloth): THREE.BufferGeometry {
  const half: { t: number; f: number; s: number; tuck?: boolean }[] = o.tops.map((t) => ({ t, f: 0, s: 0 }));
  half.push({ t: 1, f: 0.5, s: 0 }, { t: 1, f: 1, s: 0 }, { t: 1, f: 1, s: 1 }, { t: 1, f: 1, s: 0.97, tuck: true });
  const cols = [...half.slice(1).reverse().map((c) => ({ ...c, sg: -1 })), ...half.map((c) => ({ ...c, sg: 1 }))];
  return skin(o.rows.map((r) => cols.map((c): V3 => {
    const off = o.off * r.m, rc = 0.05 + off, flat = BED.half + off - rc, a = c.f * Math.PI / 2;
    let x = c.t * flat + Math.sin(a) * rc, y = BED.top + off - rc + Math.cos(a) * rc;
    if (c.f === 0) y += o.mound(c.sg * x, r.z) * r.h;
    const wob = Math.sin(r.z * 13 + c.sg * 1.3) * 0.5 + Math.sin(r.z * 23 + c.sg) * 0.5;
    if (c.s > 0) { y -= (o.drop - rc) * c.s - wob * 0.012 * r.m; x += (0.003 + wob * 0.007) * r.m; if (c.tuck) x = BED.half + 0.002; }
    return [c.sg * x, y, r.z];
  })));
}
const seam = (u: number, v: number, w: number, d: number): V2 => [u * w / 2 * (1 - 0.08 * (1 - v * v)), v * d / 2 * (1 - 0.1 * (1 - u * u))];
/** Pillow: corners pulled out, `dent` presses a hollow for the head. The seam lies at y = 0. */
function pillow(w: number, h: number, d: number, dent: number, nu = 8, nv = 6): THREE.BufferGeometry {
  const sheet = (up: number): V3[][] => Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i): V3 => {
    const u = Math.sin((i / nu - 0.5) * Math.PI), v = Math.sin((j / nv - 0.5) * Math.PI), [x, z] = seam(u, v, w, d);
    const puff = Math.pow(Math.max(0, (1 - Math.pow(Math.abs(u), 3)) * (1 - Math.pow(Math.abs(v), 3))), 0.42);
    return [x, up * h * (up > 0 ? 0.68 * (1 - dent * Math.exp(-(x * x) / 0.026 - (z * z) / 0.024)) : 0.32) * puff, z];
  }));
  const g = new THREE.BufferGeometry(), a = skin(sheet(1)), b = skin(sheet(-1), true), n = a.attributes.position!.count;
  g.setAttribute("position", new THREE.Float32BufferAttribute([...(a.attributes.position!.array as Float32Array), ...(b.attributes.position!.array as Float32Array)], 3));
  g.setIndex([...(a.index!.array as Uint16Array), ...Array.from(b.index!.array as Uint16Array, (i) => i + n)]);
  g.computeVertexNormals();
  return withUv(g);
}
/** Piping along the pillow's seam. */
function piping(w: number, d: number, r: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [], n = 5, q: V2[] = [[-1, -1], [-1, 1], [1, 1], [1, -1]];
  q.forEach(([u0, v0], i) => { const [u1, v1] = q[(i + 1) % 4]!; for (let k = 0; k < n; k++) { const f = 0.04 + 0.92 * k / (n - 1), [x, z] = seam(lerp(u0, u1, f), lerp(v0, v1, f), w, d); pts.push(new THREE.Vector3(x, 0, z)); } });
  return hoop(pts, new THREE.Vector3(0, 1, 0), r, 3);
}

/** Big castor: tyre, hub, fork with hood, stem, brake pedal. The wheel trails towards `dir` (z). */
function castor(p: THREE.Object3D, x: number, z: number, dir: number) {
  const R = 0.08, g = new THREE.Group(); g.position.set(x, 0, z + dir * 0.02); p.add(g);
  const steel = mat("steel", "metal"), side: V3 = [0, 0, Math.PI / 2];
  put(g, cyl(R, R, 0.048, 13), mat("charcoal", "satin"), { at: [0, R, 0], rot: side });
  for (const sx of [-1, 1]) put(g, new THREE.CircleGeometry(R * 0.55, 9), mat("porcelain", "satin"), { at: [sx * 0.0255, R, 0], rot: [0, sx * Math.PI / 2, 0], shadow: false });
  const f = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.05, 0.078], [-0.02, -0.012], [0, -0.024], [0.02, -0.012], [0.05, 0.078]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.011, bevelEnabled: false });
  for (const sx of [-1, 1]) put(g, f, steel, { at: [sx * 0.036 - 0.0055, R, 0], rot: [0, Math.PI / 2, 0] });
  put(g, new THREE.CylinderGeometry(0.096, 0.096, 0.083, 8, 1, false, Math.PI - 0.95, 1.9), steel, { at: [0, R, 0], rot: [Math.PI / 2, 0, Math.PI / 2] });
  put(g, cyl(0.02, 0.024, 0.05, 8, true), steel, { at: [0, R + 0.105, 0] });
  put(g, loft([{ y: -0.01, w: 0.052, d: 0.074, r: 0.016 }, { y: 0.003, w: 0.056, d: 0.078, r: 0.018 }, { y: 0.01, w: 0.044, d: 0.066, r: 0.014 }], 1), mat("sage", "fabric"), { at: [0, R + 0.05, dir * 0.108], rot: [dir * 0.3, 0, 0] });
}

export function buildWardBed(): Piece {
  const g = new THREE.Group();
  const white = mat("porcelain", "satin"), oak = mat("oak", "satin"), steel = mat("steel", "metal");
  const sheet = mat("cream", "fabric"), sage = mat("sage", "fabric"), dark = mat("charcoal", "satin");

  /* head and foot: moulded frame, oak set back in its window, hand slot above it */
  const panel = (z: number, top: number, inH: number, inY: number, slotY: number, arch: number) => {
    const y0 = 0.25, h = top - arch - y0;
    put(g, plate(rr(0, y0 + h / 2, 1.05, h, 0.15, 4, arch), [rr(0, inY, 0.8, inH, 0.07, 3), rr(0, slotY, 0.3, 0.062, 0.031, 2)], 0.07, 0.018), white, { at: [0, 0, z] });
    put(g, new THREE.BoxGeometry(0.82, inH + 0.02, 0.034), oak, { at: [0, inY, z] });
  };
  panel(-1.055, 1.0, 0.34, 0.62, 0.868, 0.045);
  panel(1.055, 0.76, 0.2, 0.46, 0.645, 0.035);

  /* deck, scissor lift and base */
  put(g, slab(0.88, 0.034, 2.05, 0.03, 0.01, 1), steel, { at: [0, BED.base - 0.02, 0] });
  const arm = new THREE.ExtrudeGeometry(new THREE.Shape(rr(0, 0, 0.98, 0.046, 0.02, 1)), { depth: 0.02, bevelEnabled: false });
  for (const sx of [-1, 1]) {
    put(g, new THREE.BoxGeometry(0.05, 0.045, 1.7), steel, { at: [sx * 0.29, 0.135, 0] });
    for (const sz of [-1, 1]) put(g, new THREE.BoxGeometry(0.056, 0.092, 0.05), steel, { at: [sx * 0.29, 0.156, sz * 0.855] });
    for (const a of [-1, 1]) put(g, arm, a > 0 ? white : steel, { at: [sx * (0.315 + (a > 0 ? 0.024 : 0)) - 0.01, 0.228, 0], rot: [a * 0.135, Math.PI / 2, 0] });
    put(g, cyl(0.026, 0.026, 0.09, 8), dark, { at: [sx * 0.327, 0.228, 0], rot: [0, 0, Math.PI / 2] });
  }
  for (const sz of [-1, 1]) {
    put(g, slab(0.9, 0.05, 0.1, 0.045, 0.014, 2), steel, { at: [0, 0.214, sz * 0.88] });
    for (const sx of [-1, 1]) castor(g, sx * 0.4, sz * 0.86, sz);
  }

  /* mattress: fixed seat and leg part */
  const pad = (len: number) => loft([{ y: -mh / 2, w: BED.half * 2 - 0.02, d: len - 0.02, r: 0.06 }, { y: mh / 2 - 0.04, w: BED.half * 2, d: len, r: 0.07 }, { y: mh / 2, w: BED.half * 2 - 0.08, d: len - 0.08, r: 0.03 }], 3);
  const mh = BED.top - BED.base, legLen = BED.end - BED.hingeZ, backLen = BED.end + BED.hingeZ;
  put(g, pad(legLen), sheet, { at: [0, BED.base + mh / 2, BED.hingeZ + legLen / 2] });

  /* back part, hinged at the hip */
  const back = new THREE.Group(); back.name = "mv-back"; back.position.set(0, BED.hingeY, BED.hingeZ);
  put(back, pad(backLen), sheet, { at: [0, 0, -backLen / 2] });
  put(back, cyl(mh / 2 - 0.004, mh / 2 - 0.004, BED.half * 2 - 0.05, 12, true), sheet, { rot: [0, 0, Math.PI / 2] });
  put(back, new THREE.BoxGeometry(0.8, 0.018, backLen - 0.08), steel, { at: [0, -mh / 2 + 0.004, -backLen / 2 - 0.02] });
  mergeStatic(back);
  const pg = pillow(0.68, 0.17, 0.42, 0), pressed = (pillow(0.68, 0.17, 0.42, 0.62).attributes.position!.array as Float32Array).slice();
  const plump = (pg.attributes.position!.array as Float32Array).slice();
  const cushion = new THREE.Group(); cushion.name = "mv-pillow"; cushion.position.set(0, mh / 2 + 0.042, -0.7); cushion.rotation.x = 0.1; back.add(cushion);
  put(cushion, pg, sheet); put(cushion, piping(0.68, 0.42, 0.01), sage);
  g.add(back);

  /* blankets */
  const soft = (x: number, z: number) => 0.012 * (1 - (x / 0.42) ** 2) + 0.013 * Math.sin(z * 8.5 - x * 5 + 0.6) * Math.sin(x * 6 + 1.2);
  const flat = new THREE.Group(), over = new THREE.Group(); flat.name = "mv-blanket-flat"; over.name = "mv-blanket-over";
  /** Rolled edges of the turn-down: rounded towards the head, a small step down to the blanket at the other end. */
  const fold = (z0: number, z1: number, mid: number[], closed: boolean): Row[] => [
    ...(closed ? [{ z: z0 + 0.09, m: 0.05, h: 0.02 }, { z: z0 + 0.05, m: 0.1, h: 0.82 }] : [{ z: z0 + 0.016, m: 0.05, h: 1 }]),
    { z: z0, m: 0.55, h: 0.98 }, ...mid.map((q) => ({ z: lerp(z0 + 0.02, z1 - 0.012, q), m: 1, h: 1 })), { z: z1, m: 0.8, h: 1 }, { z: z1 - 0.008, m: 0.5, h: 1 }];
  const body2 = (z0: number, zs: number[]): Row[] => [...[z0, ...zs].map((z) => ({ z, m: 1, h: 1 })), { z: 0.992, m: 0.6, h: 1 }, { z: 0.98, m: 0.05, h: 1 }];
  put(flat, cloth({ off: 0.042, drop: 0.175, rows: body2(-0.22, [-0.08, 0.06, 0.22, 0.4, 0.58, 0.78, 0.97]), tops: [0, 0.36, 0.74, 1], mound: soft }), sage);
  put(flat, cloth({ off: 0.056, drop: 0.182, rows: fold(-0.37, -0.17, [0, 1], false), tops: [0, 0.36, 0.74, 1], mound: soft }), sheet);
  /* over a lying body: belly high and wide, legs lower, feet up again */
  const body = (x: number, z: number) => {
    const belly = Math.exp(-(((z - 0.0) / 0.24) ** 2)), feet = Math.exp(-(((z - 0.5) / 0.1) ** 2)), tail = 1 - sstep(0.52, 0.74, z), ax = Math.abs(x);
    const height = (0.15 + 0.08 * belly + 0.075 * feet) * tail, w = 0.27 + 0.035 * belly - 0.03 * sstep(0.1, 0.35, z);
    const gap = 0.04 * Math.exp(-((x / 0.055) ** 2)) * sstep(0.12, 0.3, z) * (1 - sstep(0.46, 0.56, z));
    const folds = 0.016 * Math.sin(z * 21 + ax * 13 + (x > 0 ? 1.1 : 0)) * sstep(0.12, 0.26, ax) * (1 - sstep(0.36, 0.43, ax)) + 0.012 * Math.sin(z * 11 - x * 8) * sstep(0.55, 0.7, z);
    return height * Math.exp(-Math.pow(ax / w, 3.4)) - gap + folds + 0.004;
  };
  const OPEN = -0.17, tops = [0, 0.18, 0.36, 0.54, 0.74, 1];
  put(over, cloth({ off: 0.042, drop: 0.175, rows: body2(OPEN + 0.1, [0.06, 0.17, 0.28, 0.38, 0.46, 0.53, 0.61, 0.72, 0.97]), tops, mound: body }), sage);
  put(over, cloth({ off: 0.056, drop: 0.182, rows: fold(OPEN, OPEN + 0.17, [0, 0.5, 1], true), tops, mound: body }), sheet);
  g.add(flat, over);

  /* side rails: a loop of round bar with a middle bar, on two steel posts that slide in sleeves */
  const railGeo = hoop(rr(0, 0, 0.76, 0.19, 0.094, 4).map((q) => new THREE.Vector3(0, q.y, q.x)), new THREE.Vector3(1, 0, 0), 0.021, 5);
  const rails: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const r = new THREE.Group(); r.name = sx < 0 ? "mv-rail-l" : "mv-rail-r"; r.position.set(sx * 0.524, 0, -0.5);
    put(r, railGeo, white, { at: [0, 0.625, 0] });
    put(r, cyl(0.014, 0.014, 0.76, 6, true), white, { at: [0, 0.625, 0], rot: [Math.PI / 2, 0, 0] });
    for (const z of [-0.2, 0.2]) {
      put(r, cyl(0.015, 0.015, 0.25, 6, true), steel, { at: [0, 0.405, z] });
      put(g, cyl(0.032, 0.032, 0.075, 8), dark, { at: [sx * 0.505, 0.302, -0.5 + z] });
    }
    mergeStatic(r); rails.push(r); g.add(r);
  }

  /* chart on the foot panel */
  const chart = new THREE.Group(); chart.position.set(0.24, 0.5, 1.099); g.add(chart);
  const flatOn: V3 = [Math.PI / 2, 0, 0];
  put(chart, slab(0.22, 0.014, 0.28, 0.02, 0.004, 1), sage, { rot: flatOn });
  put(chart, new THREE.BoxGeometry(0.175, 0.215, 0.004), white, { at: [0, -0.014, 0.009] });
  put(chart, slab(0.1, 0.02, 0.036, 0.012, 0.006, 1), steel, { at: [0, 0.117, 0.012], rot: flatOn });
  for (const [i, w] of [0.125, 0.125, 0.075].entries()) put(chart, new THREE.PlaneGeometry(w, 0.011), dark, { at: [(w - 0.125) / 2, 0.048 - i * 0.042, 0.0155], shadow: false });

  mergeStatic(g);

  /* the strut that pushes the back up */
  const strut = new THREE.Group(); strut.name = "mv-strut";
  put(strut, cyl(0.02, 0.02, 1, 8, true), steel, { at: [0, 0.5, 0] });
  g.add(strut);
  const footOf = new THREE.Vector3(0, 0.28, -0.72), tip = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  /* the flat blanket bends with the back; over a body it slides down to the lap */
  const bendable = [flat, over].flatMap((b) => b.children as THREE.Mesh[]).map((m) => ({ g: m.geometry, slide: m.parent === over, base: (m.geometry.attributes.position!.array as Float32Array).slice() }));
  let lastA = -1;
  const animate = (k: number) => {
    const A = clamp01(k) * BED.lift;
    if (Math.abs(A - lastA) < 1e-4) return;
    lastA = A;
    back.rotation.x = A;
    tip.set(0, -mh / 2, -0.42).applyAxisAngle(new THREE.Vector3(1, 0, 0), A).add(back.position);
    const d = tip.clone().sub(footOf);
    strut.position.copy(footOf); strut.scale.set(1, d.length(), 1); strut.quaternion.setFromUnitVectors(up, d.normalize());
    for (const b of bendable) {
      const p = b.g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        if (b.slide) { const z0 = b.base[i * 3 + 2]!; p.setZ(i, z0 + (A / BED.lift) * 0.2 * (1 - sstep(OPEN - 0.05, 0.42, z0))); continue; }
        const y = b.base[i * 3 + 1]! - BED.hingeY, z = b.base[i * 3 + 2]! - BED.hingeZ, a = A * sstep(0.1, -0.1, z), c = Math.cos(a), s = Math.sin(a);
        p.setY(i, BED.hingeY + y * c - z * s); p.setZ(i, BED.hingeZ + y * s + z * c);
      }
      p.needsUpdate = true; b.g.computeVertexNormals(); b.g.computeBoundingSphere(); b.g.computeBoundingBox();
    }
  };

  const bed = piece("ward-bed", g, {
    label: "打針換藥", footprint: [1.08, 2.2], height: 1.0,
    anchors: [
      /* lie: `at` is the point on the mattress under the HIPS; the head points to -Z and rests on the pillow around z = -0.70 */
      { name: "lie", at: [0, BED.top, BED.hipZ], facing: 0, pose: "sleep", approach: [-0.92, 0.2] },
      { name: "sit-side", at: [-0.3, BED.top, 0.28], facing: -Math.PI / 2, pose: "sit", approach: [-0.92, 0.28] },
      { name: "nurse", at: [-0.84, 0, -0.32], facing: Math.PI / 2, pose: "stand", approach: [-0.96, -0.2] },
      { name: "doctor", at: [0.84, 0, -0.32], facing: -Math.PI / 2, pose: "stand", approach: [0.96, -0.2] },
    ],
  }, animate);
  bed.userData.setOccupied = (on: boolean) => {
    flat.visible = !on; over.visible = on;
    (pg.attributes.position!.array as Float32Array).set(on ? pressed : plump);
    pg.attributes.position!.needsUpdate = true; pg.computeVertexNormals();
  };
  bed.userData.setRails = (on: boolean) => { for (const r of rails) r.position.y = on ? 0 : -0.24; };
  bed.userData.setOccupied(false);
  animate(0);
  return bed;
}

/* ------------------------------------------------------------------ stands */

/** Five-star foot: hub, five arched legs, castor balls. R = centre of the castors. */
function starFoot(g: THREE.Object3D, R: number, legs: THREE.Material) {
  const wheel = 0.03, rows: V3[][] = [];
  /* one leg: a rounded wedge that starts high at the hub and ends as a hood over its castor */
  for (const [x, top, h, w] of [[0.02, 0.142, 0.08, 0.036], [R * 0.5, 0.114, 0.052, 0.031], [R - 0.02, 0.084, 0.03, 0.028], [R + 0.018, 0.074, 0.024, 0.026]] as const)
    rows.push([[x, top - h, -w * 0.9], [x, top - 0.014, -w], [x, top, -w * 0.5], [x, top, w * 0.5], [x, top - 0.014, w], [x, top - h, w * 0.9]]);
  rows.push(rows[3]!.map(([x, y, z]): V3 => [x + 0.013, Math.min(y, 0.056), z * 0.72]));
  const leg = skin(rows, true);
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + (i / 5) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    put(g, leg, legs, { rot: [0, -a, 0] });
    put(g, cyl(wheel, wheel, 0.036, 8), mat("charcoal", "satin"), { at: [c * R, wheel, s * R], rot: [0, 0.6 - a, Math.PI / 2] });
  }
  put(g, lathe([[0.05, 0.07], [0.05, 0.125], [0.04, 0.148], [0.024, 0.165]], 10), legs);
}

export function buildVitals(): Piece {
  const g = new THREE.Group();
  const white = mat("porcelain", "satin"), steel = mat("steel", "metal"), dark = mat("charcoal", "satin"), sky = mat("sky", "satin");
  starFoot(g, 0.185, white);
  put(g, cyl(0.019, 0.019, 0.94, 10, true), steel, { at: [0, 0.6, 0] });
  put(g, cyl(0.031, 0.031, 0.05, 10), dark, { at: [0, 0.8, 0] });

  /* head: moulded housing, deeper at the back, tilted down a little */
  const head = new THREE.Group(); head.position.set(0, 1.2, 0.02); head.rotation.x = 0.13; g.add(head);
  put(head, loft([
    { y: -0.1, w: 0.36, d: 0.26, r: 0.06 }, { y: -0.085, w: 0.42, d: 0.32, r: 0.08 }, { y: -0.03, w: 0.59, d: 0.46, r: 0.08 }, { y: 0.0, w: 0.62, d: 0.49, r: 0.075 },
    { y: 0.045, w: 0.62, d: 0.49, r: 0.075 }, { y: 0.06, w: 0.595, d: 0.465, r: 0.063 },
  ], 5), white, { rot: [Math.PI / 2, 0, 0] });
  put(head, card(0.56, 0.42, 0.045, 5), dark, { at: [0, 0.005, 0.065], shadow: false });
  /* yoke between head and pole */
  put(g, slab(0.09, 0.12, 0.07, 0.025, 0.012, 1), dark, { at: [0, 1.07, -0.02] });
  /* handle */
  const grip = [...rr(0, 0.25, 0.27, 0.1, 0.045, 4).slice(0, 10)].map((q) => new THREE.Vector3(q.x, q.y, -0.02));
  put(head, hoop([new THREE.Vector3(0.135, 0.225, -0.02), ...grip, new THREE.Vector3(-0.135, 0.225, -0.02)], new THREE.Vector3(0, 0, 1), 0.016, 6, false), sky);

  /* sensor lead: from the side of the head in a soft loop to the clip on its hook */
  put(head, cyl(0.022, 0.022, 0.02, 10), dark, { at: [0.312, -0.13, 0.02], rot: [0, 0, Math.PI / 2] });
  put(g, tube([[0.318, 1.07, 0.055], [0.375, 1.03, 0.06], [0.36, 0.82, 0.09], [0.27, 0.6, 0.12], [0.15, 0.52, 0.12], [0.08, 0.6, 0.09], [0.075, 0.69, 0.075]], 0.009, 22, 4), sky);
  put(g, new THREE.BoxGeometry(0.026, 0.016, 0.07), dark, { at: [0.05, 0.8, 0.04], rot: [0, 0.9, 0] });
  put(g, slab(0.05, 0.1, 0.036, 0.014, 0.01, 1), white, { at: [0.075, 0.742, 0.075], rot: [0.08, 0, 0] });
  put(g, slab(0.054, 0.03, 0.04, 0.014, 0.006, 1), sky, { at: [0.075, 0.71, 0.075], rot: [0.08, 0, 0] });
  mergeStatic(g);

  /* screen */
  const W = 256, H = 192, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d")!, tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const scr = new THREE.Group(); scr.name = "mv-screen"; head.add(scr);
  const sm = new THREE.Mesh(card(0.52, 0.38, 0.028, 4), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  sm.position.set(0, 0.005, 0.07); scr.add(sm);

  const lampM = mat("leaf", "glow").clone(); lampM.name = "lamp";
  const lamp = new THREE.Group(); lamp.name = "mv-lamp"; head.add(lamp);
  put(lamp, sph(0.022, 10, 6), lampM, { at: [0.235, 0.24, 0.02], scale: [1.5, 1, 1], shadow: false });

  const mix = (a: string, b: string, k: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
  const ink = C.ink, green = mix(C.leaf, C.porcelain, 0.35), blue = C.sky, red = C.rose, soft = mix(C.ink, C.sky, 0.16);
  const FONT = "'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
  /* traces: one sample a pixel column, written by a sweep that leaves a gap */
  const L = 12, N = 150, SPEED = 58, ecg = new Float32Array(N), oxy = new Float32Array(N);
  const bump = (p: number, c: number, w: number) => Math.exp(-(((p - c) / w) ** 2));
  const heart = (p: number) => 0.13 * bump(p, 0.16, 0.035) - 0.14 * bump(p, 0.265, 0.014) + bump(p, 0.3, 0.017) - 0.3 * bump(p, 0.34, 0.016) + 0.24 * bump(p, 0.56, 0.06);
  const pleth = (p: number) => { const q = (p + 0.55) % 1; return q < 0.22 ? Math.sin((q / 0.22) * Math.PI / 2) : Math.max(0, 1 - (q - 0.22) / 0.72) ** 1.5 + 0.16 * bump(q, 0.5, 0.07); };
  let phase = 0, pen = 0, last = -1, bpm = 72, lastK = -1;
  const advance = (dt: number, rate: number) => {
    let n = Math.min(N * 2, Math.round(dt * SPEED));
    for (; n > 0; n--) {
      const d = rate / 60 / SPEED; let e = 0; // the tallest of four samples, so that no beat loses its tip
      for (let q = 1; q <= 4; q++) { const v = heart((phase + d * q / 4) % 1); if (Math.abs(v) > Math.abs(e)) e = v; }
      phase = (phase + d) % 1; pen = (pen + 1) % N; ecg[pen] = e; oxy[pen] = pleth(phase);
    }
  };
  const trace = (d: Float32Array, y0: number, h: number, col: string, w: number) => {
    x.strokeStyle = col; x.lineWidth = w; x.lineJoin = x.lineCap = "round"; x.beginPath();
    let open = false;
    for (let i = 0; i < N; i++) {
      if ((i - pen + N) % N < 13 && i !== pen) { open = false; continue; }
      const px = L + i, py = y0 - d[i]! * h;
      if (open) x.lineTo(px, py); else x.moveTo(px, py);
      open = true;
    }
    x.stroke();
  };
  const draw = (k: number) => {
    const main = k > 0.5 ? red : green;
    x.fillStyle = ink; x.fillRect(0, 0, W, H);
    x.strokeStyle = soft; x.lineWidth = 2; x.beginPath(); x.moveTo(L, 112); x.lineTo(L + N, 112); x.moveTo(174, 14); x.lineTo(174, 178); x.stroke();
    trace(ecg, 80, 58, main, 4.5); trace(oxy, 172, 42, blue, 4);
    x.fillStyle = main; x.beginPath(); x.arc(L + pen, 80 - ecg[pen]! * 58, 4.5, 0, 7); x.fill();
    x.fillStyle = blue; x.beginPath(); x.arc(L + pen, 172 - oxy[pen]! * 42, 4, 0, 7); x.fill();
    /* heart sign beats with the pulse */
    const b = 1 + 0.28 * bump(phase, 0.36, 0.09), hx = 196, hy = 26;
    x.fillStyle = main; x.save(); x.translate(hx, hy); x.scale(b, b); x.beginPath(); x.moveTo(0, 9);
    x.bezierCurveTo(-15, -1, -9, -12, 0, -5); x.bezierCurveTo(9, -12, 15, -1, 0, 9); x.fill(); x.restore();
    x.textBaseline = "alphabetic"; x.textAlign = "left"; x.font = `600 13px ${FONT}`; x.fillText("bpm", 212, 31);
    x.textAlign = "center"; x.font = `700 44px ${FONT}`; x.fillText(String(Math.round(bpm)), 215, 78, 76);
    x.fillStyle = blue; x.font = `600 14px ${FONT}`; x.fillText("SpO₂", 215, 106); x.font = `700 32px ${FONT}`; x.fillText("98", 215, 136);
    x.fillStyle = C.butter; x.font = `600 19px ${FONT}`; x.fillText("36.6°", 217, 172);
    tex.needsUpdate = true;
  };
  const animate = (k: number, t: number) => {
    const blink = k > 0.5 ? 0.35 + 1.4 * (0.5 + 0.5 * Math.sin(t * 9)) : 0.8 + 0.25 * Math.sin(t * 2);
    if ((k > 0.5) !== (lastK > 0.5) || lastK < 0) { lampM.color.set(k > 0.5 ? C.rose : C.leaf); lampM.emissive.copy(lampM.color); }
    lampM.emissiveIntensity = blink;
    const dt = t - last;
    if (last >= 0 && dt >= 0 && dt < 1 / 12) { lastK = k; return; }
    bpm = lerp(72, 118, clamp01(k)) + Math.round(Math.sin(t * 0.7));
    advance(last < 0 || dt < 0 || dt > 3 ? 6 : dt, bpm);
    last = t; lastK = k;
    draw(k);
  };
  animate(0, 0); last = -1;
  return piece("vitals", g, { label: "監測儀", footprint: [0.46, 0.46], height: 1.5, anchors: [{ name: "use", at: [0, 0, 0.62], facing: Math.PI, pose: "stand", approach: [0, 0.75] }] }, animate);
}

export function buildIvStand(): Piece {
  const g = new THREE.Group();
  const white = mat("porcelain", "satin"), steel = mat("steel", "metal"), clear = mat("glass", "glass"), water = mat("sky", "gloss");
  starFoot(g, 0.175, white);
  put(g, cyl(0.02, 0.02, 0.7, 10, true), steel, { at: [0, 0.48, 0] });
  put(g, cyl(0.013, 0.013, 0.78, 8, true), steel, { at: [0, 1.17, 0] });
  put(g, cyl(0.032, 0.032, 0.055, 10), mat("charcoal", "satin"), { at: [0, 0.83, 0] });
  /* two hooks, like a swan's neck each, with a ball at the tip */
  for (const s of [-1, 1]) {
    const pts: V2[] = [[0, 1.48], [0, 1.527]];
    for (let i = 1; i <= 7; i++) { const a = Math.PI * (1 - i / 7); pts.push([0.08 + Math.cos(a) * 0.08, 1.527 + Math.sin(a) * 0.08]); }
    for (let i = 1; i <= 4; i++) { const a = Math.PI * (1 + i / 4); pts.push([0.183 + Math.cos(a) * 0.023, 1.522 + Math.sin(a) * 0.023]); }
    put(g, hoop(pts.map(([a, b]) => new THREE.Vector3(s * a, b, 0)), new THREE.Vector3(0, 0, 1), 0.0115, 5, false), steel);
    put(g, sph(0.017, 6, 4), steel, { at: [s * 0.206, 1.53, 0] });
  }

  /* bag */
  const bx = 0.18, bag = new THREE.Group(); bag.position.set(bx, 1.302, 0); g.add(bag);
  const shape = (q: number, fs: number[]): Level[] => fs.map((f) => {
    const low = Math.pow(1 - Math.pow(1 - Math.min(1, f / 0.4), 2.3), 1 / 2.3), top = 1 - sstep(0.8, 1, f);
    return { y: -0.17 + f * 0.34, w: Math.max(0.045, 0.21 * low * (0.94 + 0.06 * top)) - q, d: Math.max(0.03, 0.085 * low * (0.3 + 0.7 * top)) - q, r: 0.034 };
  });
  put(bag, loft(shape(0.014, [0.03, 0.07, 0.15, 0.28, 0.655]), 2), water);
  put(bag, loft(shape(0, [0, 0.04, 0.12, 0.26, 0.78, 1]), 2), clear, { shadow: false });
  put(bag, slab(0.17, 0.03, 0.026, 0.01, 0.006, 1), white, { at: [0, 0.175, 0] });
  put(bag, torus(0.019, 0.006, 4, 8), white, { at: [0, 0.2, 0], rot: [0, Math.PI / 2, 0] });
  put(bag, card(0.125, 0.105, 0.016, 3), white, { at: [0, 0.004, 0.047], shadow: false });
  put(bag, new THREE.PlaneGeometry(0.08, 0.016), mat("rose", "satin"), { at: [0, 0.027, 0.0495], shadow: false });
  for (const [i, w] of [0.08, 0.05].entries()) put(bag, new THREE.PlaneGeometry(w, 0.01), steel, { at: [(w - 0.08) / 2, -0.003 - i * 0.021, 0.0495], shadow: false });
  /* drip chamber */
  put(bag, cyl(0.015, 0.018, 0.05, 8, true), white, { at: [0, -0.18, 0] });
  put(bag, cyl(0.028, 0.026, 0.095, 10, true), clear, { at: [0, -0.252, 0], shadow: false });
  put(bag, cyl(0.022, 0.021, 0.03, 8), water, { at: [0, -0.283, 0] });
  put(bag, cyl(0.03, 0.03, 0.014, 10), white, { at: [0, -0.204, 0] });
  put(bag, cyl(0.029, 0.012, 0.024, 10, true), white, { at: [0, -0.311, 0] });
  mergeStatic(g);

  /* falling drop */
  const drop = new THREE.Group(); drop.name = "mv-drop"; drop.position.set(bx, 1.09, 0); g.add(drop);
  put(drop, lathe5(), water, { shadow: false });

  /* hose to the patient */
  const hose = new THREE.Group(); hose.name = "mv-hose"; g.add(hose);
  const port = new THREE.Vector3(0.35, 0.72, 0.35), from = new THREE.Vector3(bx, 0.985, 0);
  const hm = new THREE.Mesh(new THREE.BufferGeometry(), water); hm.castShadow = true; hose.add(hm);
  const plug = put(hose, cyl(0.016, 0.011, 0.045, 8), white), clip = put(hose, cyl(0.021, 0.021, 0.045, 8), white);
  const setPort = (px: number, py: number, pz: number) => {
    port.set(px, py, pz);
    const low = Math.min(from.y, py) - 0.17, at = (k: number, y: number): V3 => [lerp(from.x, px, k), y, lerp(from.z, pz, k)];
    const pts: V3[] = [[from.x, from.y, from.z], at(0.02, 0.9), at(0.12, lerp(low, 0.9, 0.35)), at(0.4, low), at(0.75, low + 0.025), at(0.96, py - 0.07), [px, py, pz]];
    hm.geometry.dispose(); hm.geometry = tube(pts, 0.0095, 24, 4);
    plug.position.copy(port); clip.position.set(...at(0.03, 0.9));
  };
  setPort(port.x, port.y, port.z);

  const iv = piece("iv-stand", g, { label: "點滴", footprint: [0.44, 0.44], height: 1.62, anchors: [{ name: "use", at: [0, 0, 0.62], facing: Math.PI, pose: "stand", approach: [0, 0.75] }] }, (_k, t) => {
    const q = (t / 1.15) % 1, grow = sstep(0, 0.55, q), fall = clamp01((q - 0.6) / 0.24);
    drop.scale.setScalar(Math.max(0.01, q > 0.84 ? 0.01 : 0.35 + 0.65 * grow));
    drop.position.y = 1.09 - 0.056 * fall * fall;
  });
  iv.userData.port = port; iv.userData.setPort = setPort;
  return iv;
}
/** A small drop, point up. */
const lathe5 = () => new THREE.LatheGeometry([[0, -0.0085], [0.006, -0.006], [0.0085, 0], [0, 0.017]].map(([a, b]) => new THREE.Vector2(a, b)), 7);

/* ------------------------------------------------------------------ leg pillow */

export function buildLegPillow(): Piece {
  const g = new THREE.Group(), W = 0.52, D = 0.36, blush = mat("blush", "fabric");
  /* side view: soft wedge, knees at the low side (-Z), heels at the high side (+Z) */
  const nu = 10, nv = 9, hi = (v: number) => 0.07 + 0.135 * sstep(-1.15, 0.95, v);
  const sheet = (up: boolean): V3[][] => Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i): V3 => {
    const u = Math.sin((i / nu - 0.5) * Math.PI), v = Math.sin((j / nv - 0.5) * Math.PI);
    const px = u * (W / 2) * (1 - 0.03 * (1 - v * v)), pz = v * (D / 2) * (1 - 0.03 * (1 - u * u));
    const puff = Math.pow(Math.max(0, (1 - Math.abs(u) ** 8) * (1 - Math.abs(v) ** 8)), 0.33), seamY = 0.045;
    const hollow = 0.022 * (Math.exp(-(((px - 0.1) / 0.07) ** 2)) + Math.exp(-(((px + 0.1) / 0.07) ** 2))) * (1 - v * v * 0.4);
    return [px, up ? seamY + (hi(v) - seamY) * puff - hollow * puff : seamY * (1 - puff), pz];
  }));
  const c = new THREE.Group(); g.add(c);
  put(c, skin(sheet(true)), blush); put(c, skin(sheet(false), true), blush);
  const pts: THREE.Vector3[] = [], q: V2[] = [[-1, -1], [-1, 1], [1, 1], [1, -1]];
  q.forEach(([u0, v0], i) => { const [u1, v1] = q[(i + 1) % 4]!; for (let k = 0; k < 5; k++) { const f = 0.035 + 0.93 * k / 4, u = lerp(u0, u1, f), v = lerp(v0, v1, f); pts.push(new THREE.Vector3(u * (W / 2) * (1 - 0.03 * (1 - v * v)), 0.045, v * (D / 2) * (1 - 0.03 * (1 - u * u)))); } });
  put(c, hoop(pts, new THREE.Vector3(0, 1, 0), 0.009, 5), mat("rose", "fabric"));
  mergeStatic(g);
  return piece("leg-pillow", g, { footprint: [0, 0], height: 0.2, anchors: [], mount: "surface" });
}
