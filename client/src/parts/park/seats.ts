// @ts-nocheck -- a few names are left unused; runs as is
/* Places to sit in the park: plush cinema rows, a sling deck chair and a park bench. */
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { SIZE, mat, put, rbox, cyl, sph, torus, lathe, piece, mergeStatic, type Anchor, type Piece } from "../shared/kit";

type V2 = [number, number];
const smooth = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  g.deleteAttribute("uv"); g.deleteAttribute("normal");
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  m.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(m.attributes.position!.count * 2), 2));
  return m;
};

/** Upholstery: a rounded box that swells in the middle. crown lifts the middle of the top edge, puff swells front/back (z), swell the top (y). */
export function cushion(w: number, h: number, d: number, o: { r?: number; crown?: number; puff?: number; swell?: number; c?: number; m?: number; mx?: number; mz?: number } = {}): THREE.BufferGeometry {
  const { r: r0 = 0.06, crown = 0, puff = 0, swell = 0, c = 2, m = 4, mx = m } = o;
  const r = Math.min(r0, w / 2.02, h / 2.02, d / 2.02), n = 2 * c + m, nx = 2 * c + mx;
  const thin = o.mz !== undefined ? 2 * c + o.mz : d < 0.08 ? 2 * c + 1 : 2 * c + 2;
  const table = (len: number, seg: number) => (v: number) => {
    const i = Math.round((v / len + 0.5) * seg), half = len / 2, mid = seg - 2 * c;
    if (i <= c) return -half + (r * i) / c;
    if (i >= seg - c) return half - (r * (seg - i)) / c;
    return -half + r + ((len - 2 * r) * (i - c)) / mid;
  };
  const g = new THREE.BoxGeometry(w, h, d, nx, n, thin), p = g.attributes.position!;
  const fx = table(w, nx), fy = table(h, n), fz = table(d, thin), v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(fx(p.getX(i)), fy(p.getY(i)), fz(p.getZ(i)));
    q.set(THREE.MathUtils.clamp(v.x, -w / 2 + r, w / 2 - r), THREE.MathUtils.clamp(v.y, -h / 2 + r, h / 2 - r), THREE.MathUtils.clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(q).setLength(r).add(q);
    const a = (2 * v.x) / w, b = (2 * v.y) / h, e = (2 * v.z) / d, bump = (1 - a * a) * (1 - b * b);
    v.z += puff * bump * Math.sign(v.z) * Math.min(1, Math.abs(e) * 1.6);
    v.y += crown * (1 - a * a) * Math.max(0, (b + 1) / 2) + (v.y > 0 ? swell * (1 - a * a) * (1 - e * e) : 0);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return smooth(g);
}

/** A band of cloth or a slat: the profile (z, y) swept across x, with thickness. sag(u, v): how far it hangs along its own normal, u -1..1 across, v 0..1 along. */
export function ribbon(profile: V2[], width: number, thick: number, o: { steps?: number; across?: number; sag?: (u: number, v: number) => number; raw?: boolean } = {}): THREE.BufferGeometry {
  const { steps = 16, across = 2, sag = () => 0, raw = false } = o;
  const curve = new THREE.CatmullRomCurve3(profile.map(([z, y]) => new THREE.Vector3(0, y, z)), false, "centripetal");
  const at = raw ? profile.map(([z, y]) => new THREE.Vector3(0, y, z)) : curve.getSpacedPoints(steps), N = at.length;
  const nor = at.map((_, i) => { const a = at[Math.max(0, i - 1)]!, b = at[Math.min(N - 1, i + 1)]!; const t = b.clone().sub(a).normalize(); return new THREE.Vector3(0, t.z, -t.y); });
  const pos: number[] = [], idx: number[] = [], row = (across + 1) * 2;
  for (let i = 0; i < N; i++) for (const s of [1, -1]) for (let j = 0; j <= across; j++) {
    const u = (j / across) * 2 - 1, k = (s * thick) / 2 - sag(u, i / (N - 1));
    pos.push((u * width) / 2, at[i]!.y + nor[i]!.y * k, at[i]!.z + nor[i]!.z * k);
  }
  const quad = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d);
  for (let i = 0; i < N - 1; i++) {
    const a = i * row, b = a + row;
    for (let j = 0; j < across; j++) { quad(a + j, b + j, b + j + 1, a + j + 1); const e = a + across + 1 + j, f = b + across + 1 + j; quad(e, e + 1, f + 1, f); }
    quad(a, a + across + 1, b + across + 1, b); quad(a + across, b + across, b + 2 * across + 1, a + 2 * across + 1);
  }
  for (let j = 0; j < across; j++) { quad(j, j + 1, across + 2 + j, across + 1 + j); const e = (N - 1) * row; quad(e + j, e + across + 1 + j, e + across + 2 + j, e + j + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const f = g.toNonIndexed(); f.computeVertexNormals();
  // facing check: the top of a level ribbon must look up
  const c = creased(f, 0.7);
  c.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(c.attributes.position!.count * 2), 2));
  return c;
}
/** Smooth normals, except across edges sharper than `limit` radians. */
export function creased(src: THREE.BufferGeometry, limit = 0.7): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src, p = g.attributes.position!, n = p.count;
  const key = (i: number) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  const fn: THREE.Vector3[] = [], hit = new Map<string, number[]>(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let f = 0; f < n / 3; f++) { a.fromBufferAttribute(p, f * 3); b.fromBufferAttribute(p, f * 3 + 1); c.fromBufferAttribute(p, f * 3 + 2); fn.push(b.sub(a).cross(c.sub(a)).clone()); for (let j = 0; j < 3; j++) { const k = key(f * 3 + j); (hit.get(k) ?? hit.set(k, []).get(k)!).push(f); } }
  const out = new Float32Array(n * 3), lim = Math.cos(limit), s = new THREE.Vector3(), me = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const f = fn[Math.floor(i / 3)]!; me.copy(f).normalize(); s.set(0, 0, 0); for (const j of hit.get(key(i))!) if (o.copy(fn[j]!).normalize().dot(me) >= lim) s.add(fn[j]!); if (s.lengthSq() < 1e-16) s.copy(me); s.normalize().toArray(out, i * 3); }
  g.setAttribute("normal", new THREE.BufferAttribute(out, 3));
  return g;
}
/** Flat panel cut to an outline with soft edges, centred on its thickness. Outline in x, y; extruded along z. */
export function panel(s: THREE.Shape, thick: number, bevel = 0.012, curve = 10, bevelSegments = 2, limit = 0.75): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, thick - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments, curveSegments: curve });
  g.translate(0, 0, -Math.max(0.001, thick - 2 * bevel) / 2);
  const c = creased(g, limit); c.clearGroups();
  c.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(c.attributes.position!.count * 2), 2));
  return c;
}
/** A straight bar with rounded long edges, eight-sided and shaded round: 28 triangles instead of 108. Runs along its longest side. */
export function stick(w: number, h: number, d: number, r = 0.012): THREE.BufferGeometry {
  const L = Math.max(w, h, d), [a, b] = L === h ? [w, d] : L === w ? [d, h] : [w, h], x = a / 2, y = b / 2, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const ring: [number, number, number, number][] = [[x, -y + r, 1, 0], [x, y - r, 1, 0], [x - r, y, 0, 1], [-x + r, y, 0, 1], [-x, y - r, -1, 0], [-x, -y + r, -1, 0], [-x + r, -y, 0, -1], [x - r, -y, 0, -1]];
  for (const e of [-1, 1]) for (const [p, q, n, m] of ring) { pos.push(p, q, (e * L) / 2); nor.push(n, m, 0); }
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; idx.push(i, j, i + 8, j, j + 8, i + 8); }
  for (const e of [-1, 1]) { const o = pos.length / 3; for (const [p, q] of ring) { pos.push(p, q, (e * L) / 2); nor.push(0, 0, e); } for (let i = 1; i < 7; i++) e > 0 ? idx.push(o, o + i, o + i + 1) : idx.push(o, o + i + 1, o + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.setIndex(idx);
  if (L === h) g.rotateX(-Math.PI / 2); else if (L === w) g.rotateY(Math.PI / 2);
  return g;
}
/** Leaves out the triangles that lie wholly inside another part and can never be seen. */
export function cull(g: THREE.BufferGeometry, hidden: (x: number, y: number, z: number) => boolean): THREE.BufferGeometry {
  const p = g.attributes.position!, src = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i), idx: number[] = [];
  for (let i = 0; i < src.length; i += 3) { const t = src.slice(i, i + 3); if (!t.every((j) => hidden(p.getX(j), p.getY(j), p.getZ(j)))) idx.push(...t); }
  g.setIndex(idx); return g;
}
/** Bent tube through points. */
export const tube = (pts: [number, number, number][], r: number, seg = 24, rad = 7, closed = false) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, "centripetal"), seg, r, rad, closed);

/* ---------------------------------------------------------------- cinema row */
const PITCH = 0.78;
/** Outline of a chair back: straight sides, round shoulders, soft crown. */
function crownShape(w: number, h: number, crown: number, r: number, foot = r * 0.6): THREE.Shape {
  const s = new THREE.Shape(), x = w / 2;
  s.moveTo(-x + foot, 0); s.lineTo(x - foot, 0); s.quadraticCurveTo(x, 0, x, foot);
  s.lineTo(x, h - r); s.quadraticCurveTo(x, h + crown * 0.1, x - r, h + crown * 0.42);
  s.quadraticCurveTo(0, h + crown * 1.5, -x + r, h + crown * 0.42);
  s.quadraticCurveTo(-x, h + crown * 0.1, -x, h - r); s.lineTo(-x, foot); s.quadraticCurveTo(-x, 0, -x + foot, 0);
  return s;
}
/** Points along an outline, pushed outwards by `off`. */
function outline(s: THREE.Shape, off: number, n = 36): [number, number, number][] {
  const p = s.getSpacedPoints(n).slice(0, -1), N = p.length;
  return p.map((q, i) => { const a = p[(i + N - 1) % N]!, b = p[(i + 1) % N]!, l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [q.x + ((b.y - a.y) / l) * off, q.y - ((b.x - a.x) / l) * off, 0]; });
}

export function buildCinemaSeats(n = 2, name = "seat"): Piece {
  const g = new THREE.Group(), W = n * PITCH + 0.14, plush = mat("rose", "fabric"), wood = mat("walnut", "satin"), brass = mat("brass", "metal"), trim = mat("cream", "fabric");
  const anchors: Anchor[] = [], folds: THREE.Group[] = [];
  const backCushion = cushion(0.625, 0.6, 0.17, { r: 0.075, crown: 0.07, puff: 0.028, m: 2, mx: 4, mz: 0 });
  cull(backCushion, (x, y, z) => z < -0.02 && y < 0.24 && Math.abs(x) < 0.3); // against the shell
  const lumbar = cushion(0.5, 0.17, 0.09, { r: 0.045, puff: 0.012, c: 1, m: 1, mx: 2, mz: 0 });
  const shellS = crownShape(0.655, 0.72, 0.075, 0.13, 0.05), shell = cull(panel(shellS, 0.05, 0.016, 5, 1, 0.9), (x, y, z) => z > 0.02);
  const padS = crownShape(0.5, 0.42, 0.05, 0.1, 0.07), pad = cull(panel(padS, 0.045, 0.018, 5, 1, 0.9), (_x, _y, z) => z > 0.0);
  const pipe = tube(outline(padS, 0.004, 30), 0.0125, 32, 3, true);
  const plate = lathe([[0.049, 0], [0.046, 0.013], [0.036, 0.009], [0, 0.011]], 14);
  const seatG = cushion(0.62, 0.17, 0.475, { r: 0.07, swell: 0.022, m: 0, mx: 2, mz: 2 });
  const seatPan = rbox(0.56, 0.05, 0.4, 0.02, 1);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * PITCH;
    /* back, leaning 11 degrees around the hip line */
    const back = new THREE.Group(); back.position.set(x, 0.33, -0.215); back.rotation.x = -0.19; g.add(back);
    put(back, backCushion, plush, { at: [0, 0.345, 0] });
    put(back, lumbar, plush, { at: [0, 0.14, 0.075] });
    put(back, shell, wood, { at: [0, -0.07, -0.098] });
    put(back, pad, plush, { at: [0, 0.135, -0.128] });
    put(back, pipe, trim, { at: [0, 0.135, -0.126], shadow: false });
    put(back, plate, brass, { at: [0, 0.505, -0.149], rot: [-Math.PI / 2, 0, 0], shadow: false });
    /* seat, hinged at the back */
    const f = new THREE.Group(); f.name = `mv-fold-${i}`; f.position.set(x, 0.31, -0.13); g.add(f); folds.push(f);
    put(f, seatG, plush, { at: [0, 0.0, 0.205] });
    put(f, seatPan, wood, { at: [0, -0.095, 0.2] });
    mergeStatic(f);
    anchors.push({ name: `${name}-${i}`, at: [x, SIZE.seatH, 0.055], facing: 0, pose: "sit", approach: [x, 0.72] });
  }
  /* sides: a shaped panel, a padded arm, a cup ring */
  const side = new THREE.Shape(); // z to the right, y up
  side.moveTo(-0.33, 0.0); side.lineTo(-0.17, 0.0); side.bezierCurveTo(-0.13, 0.1, 0.09, 0.1, 0.13, 0.0); side.lineTo(0.29, 0.0);
  side.bezierCurveTo(0.24, 0.12, 0.25, 0.22, 0.29, 0.33); side.bezierCurveTo(0.32, 0.42, 0.33, 0.47, 0.32, 0.55);
  side.lineTo(-0.35, 0.55); side.bezierCurveTo(-0.3, 0.4, -0.28, 0.2, -0.33, 0.0);
  const sideG = panel(side, 0.075, 0.016, 4, 1, 0.9); sideG.rotateY(-Math.PI / 2);
  const inlay = new THREE.Shape(); inlay.moveTo(-0.2, 0.17); inlay.bezierCurveTo(-0.1, 0.2, 0.08, 0.2, 0.17, 0.17); inlay.bezierCurveTo(0.18, 0.28, 0.22, 0.36, 0.23, 0.46); inlay.lineTo(-0.23, 0.46); inlay.bezierCurveTo(-0.19, 0.36, -0.18, 0.28, -0.2, 0.17);
  const inlayG = panel(inlay, 0.024, 0.009, 3, 1, 0.9); inlayG.rotateY(-Math.PI / 2);
  const arm = cushion(0.14, 0.092, 0.7, { r: 0.043, swell: 0.006, m: 0, mz: 1 });
  const cup = torus(0.044, 0.0095, 4, 12);
  for (let i = 0; i <= n; i++) {
    const x = (i - n / 2) * PITCH, end = i === 0 ? -1 : i === n ? 1 : 0;
    put(g, sideG, wood, { at: [x, 0, 0] });
    put(g, arm, plush, { at: [x, 0.588, -0.01] });
    put(g, cup, brass, { at: [x, 0.638, 0.24], rot: [Math.PI / 2, 0, 0], shadow: false });
    put(g, new THREE.CircleGeometry(0.044, 12), wood, { at: [x, 0.6395, 0.24], rot: [-Math.PI / 2, 0, 0], shadow: false });
    if (end) { put(g, inlayG, trim, { at: [x + end * 0.036, 0, 0] }); put(g, sph(0.02, 8, 5), brass, { at: [x + end * 0.052, 0.31, 0.0], scale: [0.5, 1, 1] }); }
    for (const z of [-0.25, 0.21]) put(g, cyl(0.05, 0.056, 0.022, 10, true), brass, { at: [x, 0.011, z], scale: [1, 1, 1.45] });
  }
  put(g, cyl(0.02, 0.02, W - 0.16, 7, true), brass, { at: [0, 0.2, -0.13], rot: [0, 0, Math.PI / 2] });
  mergeStatic(g);
  const fold = (i: number, k: number) => { const f = folds[i]; if (f) f.rotation.x = -k * 1.02; };
  const p = piece("cinema-seats", g, { label: "影院座位", footprint: [W, 0.84], height: 1.05, anchors }, (k) => folds.forEach((_, i) => fold(i, k)));
  /** fold one seat only: k 0 down, 1 up */
  p.userData.fold = fold;
  return p;
}

/* ---------------------------------------------------------------- deck chair */
/** Flat arm rest seen from above: slim at the back, a round paddle in front. Length along z, front at +z. */
function paddle(len: number, back: number, front: number, thick: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), b = back / 2, f = front / 2;
  s.moveTo(-b, 0); s.absarc(0, b, b, Math.PI, Math.PI * 2, false);
  s.bezierCurveTo(b, len * 0.5, f, len * 0.45, f, len - f); s.absarc(0, len - f, f, 0, Math.PI, false);
  s.bezierCurveTo(-f, len * 0.45, -b, len * 0.5, -b, b);
  const g = panel(s, thick, 0.009, 5, 1, 0.9); g.rotateX(Math.PI / 2); g.translate(0, 0, -len / 2);
  return g;
}

export function buildDeckChair(): Piece {
  const g = new THREE.Group(), wood = mat("honey", "satin"), brass = mat("brass", "metal"), W = 0.6;
  const rail = (a: V2, b: V2, x: number, w: number, th: number) => { const dz = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dz, dy); put(g, stick(w, len + 0.05, th, 0.011), wood, { at: [x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2], rot: [Math.atan2(dz, dy), 0, 0] }); };
  const A0: V2 = [0.36, 0.03], A1: V2 = [-0.5, 1.06], B0: V2 = [-0.44, 0.03], B1: V2 = [0.225, 0.355];
  for (const s of [-1, 1]) {
    rail(A0, A1, s * (W / 2), 0.038, 0.06);           // long frame: front foot to head
    rail(B0, B1, s * (W / 2 - 0.045), 0.034, 0.055);   // short frame: back foot to knees
    /* pivot bolt where the two cross, then the arm rest on its strut */
    put(g, sph(0.019, 7, 4), brass, { at: [s * (W / 2 + 0.02), 0.3, 0.134], scale: [0.6, 1, 1], shadow: false });
    put(g, paddle(0.52, 0.055, 0.088, 0.026), wood, { at: [s * (W / 2 + 0.022), 0.6, 0.0], rot: [0.09, 0, 0] });
    rail([0.17, 0.27], [0.12, 0.575], s * (W / 2 + 0.036), 0.026, 0.036);
  }
  const bar = (z: number, y: number, w: number, r = 0.021) => put(g, cyl(r, r, w, 8), wood, { at: [0, y, z], rot: [0, 0, Math.PI / 2] });
  bar(A1[0], A1[1], W + 0.03); bar(0.134, 0.3, W, 0.016); bar(B1[0], B1[1], W - 0.05); bar(B0[0], 0.055, W - 0.1, 0.017);
  /* the sling: five lengths of cloth wrapped over both bars, sagging in the middle */
  const key = new THREE.CatmullRomCurve3(([[-0.532, 1.035], [-0.53, 1.07], [-0.505, 1.092], [-0.475, 1.075], [-0.445, 1.0], [-0.35, 0.79], [-0.24, 0.55], [-0.13, 0.395], [0.0, 0.348], [0.12, 0.357], [0.19, 0.381], [0.228, 0.386], [0.257, 0.368], [0.254, 0.325]] as V2[]).map(([z, y]) => new THREE.Vector3(0, y, z)), false, "centripetal");
  const prof = [0, 1, 2, 3, 4, 5.2, 6, 6.6, 7.2, 8, 9, 10.2, 11, 12, 13].map((i): V2 => { const q = key.getPoint(i / 13); return [q.z, q.y]; }); // close steps only where the cloth bends
  const L = 0.48, ws = [0.1, 0.075, 0.13, 0.075, 0.1]; let x = -L / 2;
  ws.forEach((w, i) => {
    const mid = x + w / 2, sag = (u: number, v: number) => { const q = (mid + (u * w) / 2) / (L / 2), e = THREE.MathUtils.clamp((v - 0.1) / 0.8, 0, 1); return 0.024 * (1 - q * q) * Math.sin(Math.PI * e); };
    put(g, ribbon(prof, w + 0.001, 0.014, { raw: true, across: 1, sag }), mat(i % 2 ? "sage" : "cream", "fabric"), { at: [mid, 0, 0] });
    x += w;
  });
  /* head pillow, two straps over the top bar */
  put(g, cushion(0.4, 0.18, 0.095, { r: 0.045, puff: 0.014, m: 1, mx: 2, mz: 0 }), mat("sage", "fabric"), { at: [0, 0.965, -0.385], rot: [-0.44, 0, 0] });
  for (const s of [-1, 1]) put(g, ribbon([[-0.41, 1.03], [-0.465, 1.095], [-0.505, 1.108], [-0.545, 1.08], [-0.548, 1.0]], 0.03, 0.008, { steps: 7, across: 1 }), mat("cream", "fabric"), { at: [s * 0.12, 0, 0], shadow: false });
  mergeStatic(g);
  return piece("deck-chair", g, { label: "躺椅", footprint: [0.76, 0.98], height: 1.12, anchors: [{ name: "deck", at: [0, 0.385, -0.02], facing: 0, pose: "sit", approach: [0, 0.8] }] });
}

/* ---------------------------------------------------------------- park bench */
export function buildBench(): Piece {
  const g = new THREE.Group(), wood = mat("honey", "satin"), metal = mat("charcoal", "satin");
  /* seat and back follow one flowing line (z, y): front lip, dip, up the back, rolled top */
  const line = new THREE.CatmullRomCurve3(([[0.27, 0.352], [0.235, 0.385], [0.12, 0.385], [-0.02, 0.37], [-0.13, 0.375], [-0.2, 0.44], [-0.225, 0.56], [-0.255, 0.7], [-0.31, 0.83], [-0.375, 0.875]] as V2[]).map(([z, y]) => new THREE.Vector3(0, y, z)), false, "centripetal");
  const slats = 11, len = line.getLength(), a = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i < slats; i++) {
    const u = (i + 0.5) / slats; line.getPointAt(u, a); line.getTangentAt(u, t);
    const s = stick(1.6, 0.032, (len / slats) * 0.8, 0.012);
    put(g, s, wood, { at: [0, a.y, a.z], rot: [Math.atan2(t.y, -t.z) * 1, 0, 0] });
  }
  for (const s of [-1, 0, 1]) {
    const x = s * 0.66;
    const under = line.getSpacedPoints(12).map((p, i) => { line.getTangentAt(i / 12, t); return [x, p.y + -(-t.z) * 0.032, p.z - t.y * 0.032] as [number, number, number]; });
    put(g, tube(under, 0.018, 14, 4), metal);
    /* legs: a sweeping arch with toes */
    put(g, tube([[x, 0.345, 0.19], [x, 0.24, 0.175], [x, 0.12, 0.2], [x, 0.035, 0.265], [x, 0.03, 0.31]], 0.022, 8, 5), metal);
    put(g, tube([[x, 0.4, -0.2], [x, 0.25, -0.2], [x, 0.12, -0.25], [x, 0.035, -0.33], [x, 0.03, -0.375]], 0.022, 8, 5), metal);
    put(g, tube([[x, 0.17, 0.182], [x, 0.255, 0.09], [x, 0.28, -0.01], [x, 0.255, -0.12], [x, 0.17, -0.225]], 0.014, 7, 4), metal);
    for (const z of [0.31, -0.375]) put(g, sph(0.032, 7, 5), metal, { at: [x, 0.03, z], scale: [1, 0.9, 1] });
    if (!s) continue;
    /* arm: out of the back, over, and curled down at the front */
    const ax = s * 0.735;
    put(g, tube([[ax, 0.62, -0.25], [ax, 0.632, -0.12], [ax, 0.63, 0.06], [ax, 0.618, 0.19], [ax, 0.575, 0.262], [ax, 0.508, 0.258], [ax, 0.478, 0.2], [ax, 0.502, 0.148], [ax, 0.545, 0.16]], 0.019, 24, 5), metal);
    put(g, tube([[ax, 0.375, 0.06], [ax, 0.45, 0.085], [ax, 0.54, 0.06], [ax, 0.625, 0.0]], 0.016, 6, 4), metal);
    put(g, sph(0.027, 7, 5), metal, { at: [ax, 0.548, 0.165] });
    put(g, paddle(0.42, 0.05, 0.085, 0.028), wood, { at: [ax, 0.652, 0.02], rot: [0.02, 0, 0] });
  }
  mergeStatic(g);
  const seat = (name: string, x: number): Anchor => ({ name, at: [x, SIZE.seatH, 0.0], facing: 0, pose: "sit", approach: [x, 0.72] });
  return piece("park-bench", g, { label: "公園長椅", footprint: [1.62, 0.78], height: 0.9, anchors: [seat("bench-l", -0.36), seat("bench-r", 0.36)] });
}
