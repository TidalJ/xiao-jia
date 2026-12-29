/* Clinic, lobby pieces: waiting bench, coffee table, entrance, plants, rug, umbrella stand, sanitiser post.
   All shapes are built here (no CC0 models, no textures except the 診所 sign). */
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { C, mat, mergeStatic, piece, put, type Anchor, type Piece } from "../shared/kit";
import { fit, caps, cyl, lathe, rbox, sph, torus } from "./fit";

type V2 = [number, number];
type V3 = [number, number, number];
const own = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  let g = own.get(key);
  if (!g) own.set(key, (g = make()));
  return g;
};
const flatUv = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute("position"), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i); uv[i * 2 + 1] = p.getZ(i); }
  return g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
};
const fromTris = (pos: number[], smooth: boolean) => {
  let g: THREE.BufferGeometry = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (smooth) g = mergeVertices(g, 1e-5);
  g.computeVertexNormals();
  return flatUv(g);
};

/* ---------------- soft shapes ---------------- */

/** Upholstery cushion: rounded edges, bowed sides, a crown on top (+Y). Centred; the crown rises above h / 2. */
function cushion(w: number, h: number, d: number, r: number, crown: number, o: { bow?: number; rs?: number; under?: boolean } = {}) {
  const { bow = 0.03, rs = 2, under = false } = o;
  return once(`cu${[w, h, d, r, crown, bow, rs, under]}`, () => {
    const half: V3 = [w / 2, h / 2, d / 2];
    const line = (a: number) => {
      const s = Array.from({ length: rs }, (_, i) => a - r + r * Math.tan((Math.PI / 4) * ((i + 1) / rs)));
      const pos = a - r > 0.012 ? [a - r, ...s] : s;
      return [...pos.map((v) => -v).reverse(), 0, ...pos];
    };
    const L = half.map(line) as [number[], number[], number[]];
    const warp = (q: V3): V3 => {
      const inn = q.map((v, i) => Math.max(-(half[i]! - r), Math.min(half[i]! - r, v))) as V3;
      const e = q.map((v, i) => v - inn[i]!) as V3, n = Math.hypot(...e) || 1;
      const p = inn.map((v, i) => v + (e[i]! / n) * r) as V3;
      const nx = p[0] / half[0], nz = p[2] / half[2];
      if (p[1] > 0) p[1] += crown * (1 - nx * nx) * (1 - nz * nz);
      const pull = 1 - bow * 1.6 * (nx * nz) ** 4; // softer corners seen from above
      return [p[0] * (1 - bow * nz * nz) * pull, p[1], p[2] * (1 - bow * nx * nx) * pull];
    };
    const out: number[] = [];
    for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
      if (ax === 1 && sg < 0 && !under) continue;
      const u = (ax + 1) % 3, v = (ax + 2) % 3, U = L[u]!, V = L[v]!;
      const at = (i: number, j: number) => { const q: V3 = [0, 0, 0]; q[ax] = half[ax]! * sg; q[u] = U[i]!; q[v] = V[j]!; return warp(q); };
      for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), e = at(i, j + 1);
        out.push(...(sg > 0 ? [...a, ...b, ...c, ...a, ...c, ...e] : [...a, ...c, ...b, ...a, ...e, ...c]));
      }
    }
    return fromTris(out, true);
  });
}

const tube = (pts: V3[], r: number, seg = 10, rad = 6, closed = false) =>
  once(`tu${pts.join()}|${[r, seg, rad, closed]}`, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), seg, r, fit(r, rad), closed));

/** Extrude a flat outline, centred in z, with a bevel that stays inside the outline. */
const slab = (key: string, shape: () => THREE.Shape, depth: number, bevel = 0, bs = 1, curve = 5) =>
  once(`sl${[key, depth, bevel, bs, curve]}`, () => new THREE.ExtrudeGeometry(shape(), {
    depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: bs, curveSegments: curve,
  }).translate(0, 0, -(depth - bevel * 2) / 2));

const roundRect = (s: THREE.Path, x0: number, y0: number, x1: number, y1: number, r: number) => {
  s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
};
/** First-aid cross with round ends, centred on 0. */
const crossShape = (size: number) => () => {
  const a = size / 2, b = size * 0.17, r = size * 0.075, s = new THREE.Shape();
  const arm = (k: number) => { // one arm, turned by k quarter turns
    const t = (x: number, y: number): V2 => { const c = Math.round(Math.cos((k * Math.PI) / 2)), n = Math.round(Math.sin((k * Math.PI) / 2)); return [x * c - y * n, x * n + y * c]; };
    const to = (x: number, y: number, first = false) => { const [p, q] = t(x, y); if (first) s.moveTo(p, q); else s.lineTo(p, q); };
    to(b, -b, k === 0); to(a - r, -b);
    for (let i = 1; i <= 2; i++) { const g = -Math.PI / 2 + (i / 2) * (Math.PI / 2); to(a - r + r * Math.cos(g), -b + r + r * Math.sin(g)); }
    for (let i = 0; i <= 2; i++) { const g = (i / 2) * (Math.PI / 2); to(a - r + r * Math.cos(g), b - r + r * Math.sin(g)); }
  };
  for (let k = 0; k < 4; k++) arm(k);
  return s;
};

/** Bent plywood: a sheet of width w that follows a [z, y] line, with round corners at both ends. */
const plyShell = (line: V2[], w: number, t: number, r: number) => once(`ply${line.join()}|${[w, t, r]}`, () => {
  const c = new THREE.CatmullRomCurve3(line.map(([z, y]) => new THREE.Vector3(0, y, z))), len = c.getLength(), N = 9;
  const us = [0, 0.13, 0.4, 1].map((k) => (k * r) / len), all = [...us, ...Array.from({ length: N }, (_, i) => us[3]! + ((1 - 2 * us[3]!) * (i + 1)) / (N + 1)), ...us.map((u) => 1 - u).reverse()];
  const rows = all.map((u) => {
    const p = c.getPointAt(u), q = c.getTangentAt(u), e = Math.max(0, r - Math.min(u, 1 - u) * len), hw = w / 2 - (r - Math.sqrt(Math.max(0, r * r - e * e)));
    return { hw, a: [p.y + q.z * t / 2, p.z - q.y * t / 2] as V2, b: [p.y - q.z * t / 2, p.z + q.y * t / 2] as V2 };
  });
  const quad = (o: number[], p: V3, q: V3, s: V3, u: V3) => o.push(...p, ...q, ...s, ...p, ...s, ...u);
  const front: number[] = [], rear: number[] = [], rim: number[] = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const f = rows[i]!, n = rows[i + 1]!, P = (o: typeof f, sx: number, k: "a" | "b"): V3 => [o.hw * sx, o[k][0], o[k][1]];
    quad(front, P(f, 1, "b"), P(n, 1, "b"), P(n, -1, "b"), P(f, -1, "b")); quad(rear, P(f, -1, "a"), P(n, -1, "a"), P(n, 1, "a"), P(f, 1, "a"));
    quad(rim, P(f, 1, "a"), P(n, 1, "a"), P(n, 1, "b"), P(f, 1, "b")); quad(rim, P(f, -1, "b"), P(n, -1, "b"), P(n, -1, "a"), P(f, -1, "a"));
  }
  for (const [o, up] of [[rows[0]!, false], [rows[rows.length - 1]!, true]] as const) {
    const A: V3 = [o.hw, o.a[0], o.a[1]], B: V3 = [-o.hw, o.a[0], o.a[1]], D: V3 = [-o.hw, o.b[0], o.b[1]], E: V3 = [o.hw, o.b[0], o.b[1]];
    if (up) quad(rim, A, B, D, E); else quad(rim, E, D, B, A);
  }
  return mergeGeometries([fromTris(front, true), fromTris(rear, true), fromTris(rim, true)].map((q) => (q.index ? q.toNonIndexed() : q)))!;
});

/** Folded cloth: a turned profile whose rings are pleated (umbrella, tissue). */
function pleated(prof: V2[], lobes: number, amp: number[], twist: number, seg: number, start = 0) {
  return once(`pl${prof.join()}|${amp.join()}|${[lobes, twist, seg, start]}`, () => {
    const at = (i: number, j: number): V3 => {
      const [r, y] = prof[i]!, a = (j / seg) * Math.PI * 2, q = r * (1 + amp[i]! * Math.cos(lobes * a));
      return [q * Math.cos(a + twist * (i + start)), y, q * Math.sin(a + twist * (i + start))];
    };
    const out: number[] = [];
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = at(i, j % seg), b = at(i + 1, j % seg), c = at(i + 1, (j + 1) % seg), d = at(i, (j + 1) % seg);
      if (prof[i + 1]![0] > 1e-4) out.push(...a, ...b, ...c);
      if (prof[i]![0] > 1e-4) out.push(...a, ...c, ...d);
      if (prof[i + 1]![0] <= 1e-4) out.push(...a, ...b, ...d);
    }
    return fromTris(out, true);
  });
}

/* ---------------- leaves ---------------- */

interface Bend { len: number; bend: number; fold: number; droop: number }
/** Point on a bent, folded leaf: t along the midrib, s sideways (in units of the length). Grows along +Z, face up. */
const onLeaf = ({ len, bend, fold, droop }: Bend, t: number, s: number, lift = 0): V3 => {
  const a = bend * t, y0 = Math.abs(bend) < 1e-3 ? 0 : -(1 - Math.cos(a)) / bend, z0 = Math.abs(bend) < 1e-3 ? t : Math.sin(a) / bend;
  const up = fold * Math.abs(s) - droop * s * s + lift;
  return [s * len, (y0 + up * Math.cos(a)) * len, (z0 + up * Math.sin(a)) * len];
};
/** The upper face of a leaf (use leafMat) from (t, s) triangles given for the right half. The halves share no normals, so the midrib is a crisp fold. */
const leafFaces = (b: Bend, half: [V2, V2, V2][]) => {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [1, -1]) {
    const out: number[] = [];
    for (const tri of half) {
      const p = tri.map(([t, s]) => onLeaf(b, t, s * side));
      const v = new THREE.Vector3().subVectors(new THREE.Vector3(...p[1]!), new THREE.Vector3(...p[0]!)).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...p[2]!), new THREE.Vector3(...p[0]!)));
      const up = v.y * Math.cos(b.bend * tri[0][0]) + v.z * Math.sin(b.bend * tri[0][0]) > 0;
      const o = up ? [0, 1, 2] : [0, 2, 1];
      for (const i of o) out.push(...p[i]!);
    }
    parts.push(fromTris(out, true));
  }
  return parts;
};
const rib = (b: Bend, to: number, w: number, n = 4) => {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * to, t1 = ((i + 1) / n) * to, w0 = w * (1 - (i / n) * 0.8), w1 = w * (1 - ((i + 1) / n) * 0.8), l = 0.014;
    const a = onLeaf(b, t0, -w0, l), c = onLeaf(b, t0, w0, l), d = onLeaf(b, t1, -w1, l), e = onLeaf(b, t1, w1, l);
    out.push(...a, ...e, ...c, ...a, ...d, ...e);
  }
  return fromTris(out, true);
};

/** Monstera: heart-shaped base, four narrow cuts a side. Points are [t, s]. */
const MONSTERA: [V2, V2, V2][] = (() => {
  const m: V2[] = [[0, 0], [0.13, 0], [0.31, 0], [0.49, 0], [0.67, 0]];
  const n: V2[] = [[-0.05, 0.035], [0.095, 0.19], [0.27, 0.18], [0.45, 0.15], [0.63, 0.1]];
  const f: V2[][] = [
    [[-0.17, 0.08], [-0.23, 0.19], [-0.185, 0.32], [-0.06, 0.42], [0.05, 0.46], [0.095, 0.42]],
    [[0.155, 0.43], [0.2, 0.475], [0.28, 0.465], [0.325, 0.4]],
    [[0.385, 0.38], [0.43, 0.415], [0.5, 0.385], [0.535, 0.32]],
    [[0.59, 0.295], [0.63, 0.315], [0.69, 0.275], [0.72, 0.215]],
    [[0.765, 0.185], [0.81, 0.185], [0.9, 0.11], [1, 0]],
  ];
  const out: [V2, V2, V2][] = [];
  const fan = (r: V2[]) => { for (let j = 1; j < r.length - 1; j++) out.push([r[0]!, r[j]!, r[j + 1]!]); };
  for (let i = 0; i < 4; i++) { out.push([m[i]!, n[i]!, n[i + 1]!], [m[i]!, n[i + 1]!, m[i + 1]!]); fan([n[i]!, ...f[i]!, n[i + 1]!]); }
  fan([m[4]!, n[4]!, ...f[4]!]);
  return out;
})();
/** Plain pointed oval leaf in n steps. */
const oval = (wid: number, n: number, belly = 0.42): [V2, V2, V2][] => {
  const w = (t: number) => wid * Math.sin(Math.PI * Math.pow(t, Math.log(0.5) / Math.log(belly))) ** 0.8;
  const out: [V2, V2, V2][] = [];
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n;
    if (i > 0) out.push([[a, 0], [a, w(a)], [b, i < n - 1 ? w(b) : 0]]);
    if (i < n - 1) out.push([[a, 0], [b, w(b)], [b, 0]]);
  }
  return out;
};

/** leaf colour that shows on both sides, so that a leaf needs one layer only */
const leafMats = new Map<string, THREE.MeshStandardMaterial>();
const leafMat = (c: "leaf" | "leafDark" | "rose") => { let m = leafMats.get(c); if (!m) { m = mat(c, "satin").clone(); m.side = THREE.DoubleSide; m.name = `two-sided-${c}`; leafMats.set(c, m); } return m; };
/** Holder at `at`, leaf pointing to heading `yaw` (0 = +Z), raised by `pitch`, rolled by `roll`. */
const leafAt = (parent: THREE.Object3D, at: V3, yaw: number, pitch: number, roll = 0) => {
  const h = new THREE.Group();
  h.position.set(...at); h.rotation.set(-pitch, yaw, roll, "YXZ");
  parent.add(h);
  return h;
};

/* ================= 1. waiting bench ================= */
export function buildWaitingBench(): Piece {
  const g = new THREE.Group();
  const cloth = mat("sage", "fabric"), oak = mat("oak", "satin"), steel = mat("steel", "metal"), rubber = mat("charcoal", "matte");
  const PITCH = 0.72, X0 = -1.2, seats = [0, 1, 2, 3].map((i) => X0 + i * PITCH), arms = [0, 1, 2, 3, 4].map((i) => X0 - PITCH / 2 + i * PITCH);

  // beam and two cast legs, each standing under a gap between two seats
  put(g, rbox(2.96, 0.075, 0.09, 0.03, 1), steel, { at: [-0.12, 0.185, -0.04] });
  const foot = slab("tleg", () => {
    const s = new THREE.Shape();
    s.moveTo(-0.32, 0.016); s.lineTo(0.32, 0.016); s.quadraticCurveTo(0.345, 0.05, 0.3, 0.056);
    s.bezierCurveTo(0.12, 0.075, 0.055, 0.09, 0.05, 0.2); s.lineTo(-0.05, 0.2);
    s.bezierCurveTo(-0.055, 0.09, -0.12, 0.075, -0.3, 0.056); s.quadraticCurveTo(-0.345, 0.05, -0.32, 0.016);
    return s;
  }, 0.075, 0.018, 1, 3);
  for (const x of [arms[1]!, arms[3]!]) {
    put(g, foot, steel, { at: [x, 0, -0.02], rot: [0, -Math.PI / 2, 0] });
    for (const z of [-0.29, 0.25]) put(g, cyl(0.03, 0.034, 0.018, 8), rubber, { at: [x, 0.009, z] });
  }

  // bent plywood shell under and behind each pair of cushions
  const shell = plyShell([[0.32, 0.236], [0.26, 0.243], [0.05, 0.232], [-0.12, 0.226], [-0.205, 0.262], [-0.243, 0.36], [-0.285, 0.55], [-0.343, 0.815]], 0.59, 0.024, 0.09);
  const seat = cushion(0.63, 0.135, 0.5, 0.062, 0.03, { bow: 0.035 }), back = cushion(0.62, 0.13, 0.47, 0.06, 0.03, { bow: 0.045, under: true });
  for (const x of seats) {
    put(g, shell, oak, { at: [x, 0, 0] });
    put(g, seat, cloth, { at: [x, 0.3035, 0.1] });
    // the back cushion's crown (+Y) looks forward and a little up
    put(g, back, cloth, { at: [x, 0.638, -0.214], rot: [Math.PI / 2 - 0.2, 0, 0] });
  }

  // armrests: an oak pad on a bent steel arm that comes up from the beam
  const post = tube([[0, 0.19, -0.05], [0, 0.27, 0.05], [0, 0.4, 0.13], [0, 0.565, 0.1]], 0.019, 5, 6);
  const pad = rbox(0.08, 0.048, 0.36, 0.0235, 1);
  arms.forEach((x) => { put(g, post, steel, { at: [x, 0, 0] }); put(g, pad, oak, { at: [x, 0.583, 0.05] }); });
  const tx = arms[4]! + 0.135;
  put(g, lathe([[0, -0.012], [0.11, -0.012], [0.128, -0.002], [0.134, 0.02], [0.12, 0.016], [0.112, 0.006], [0, 0.006]], 20), oak, { at: [tx, 0.592, 0.13] });
  put(g, lathe([[0, 0], [0.03, 0], [0.041, 0.075], [0.036, 0.075], [0.032, 0.06], [0, 0.06]], 12), mat("cream", "satin"), { at: [tx + 0.01, 0.598, 0.13] });

  mergeStatic(g);
  const anchors: Anchor[] = seats.map((x, i) => ({ name: `seat-${i + 1}`, at: [x, 0.4, 0.08], facing: 0, pose: "sit", approach: [x, 0.82] }));
  return piece("waiting-bench", g, { label: "候診區", footprint: [3.2, 0.74], height: 0.88, anchors });
}

/* ================= 2. coffee table ================= */
export function buildWaitingTable(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), cream = mat("cream", "matte");
  put(g, lathe([[0, -0.04], [0.36, -0.04], [0.415, -0.032], [0.443, -0.012], [0.45, 0.01], [0.441, 0.03], [0.418, 0.04], [0, 0.04]], 28), oak, { at: [0, 0.34, 0] });
  put(g, cyl(0.27, 0.25, 0.03, 20), oak, { at: [0, 0.29, 0] });
  for (let i = 0; i < 3; i++) {
    const h = new THREE.Group(); h.rotation.y = (i / 3) * Math.PI * 2 + Math.PI / 6;
    put(h, cyl(0.046, 0.025, 0.32, 12), oak, { at: [0, 0.1525, 0.29], rot: [-0.3, 0, 0] });
    g.add(h);
  }
  // two magazines, one across the other
  const mag = (y: number, x: number, z: number, turn: number, cover: "sky" | "rose") => {
    const m = new THREE.Group(); m.position.set(x, y, z); m.rotation.y = turn;
    const c = mat(cover, "satin");
    put(m, new THREE.BoxGeometry(0.2, 0.014, 0.27), cream, { at: [0.004, 0.011, 0] });
    put(m, rbox(0.215, 0.006, 0.285, 0.0028, 1), c, { at: [0, 0.021, 0] });
    put(m, new THREE.BoxGeometry(0.215, 0.006, 0.285), c, { at: [0, 0.003, 0] });
    put(m, new THREE.BoxGeometry(0.01, 0.021, 0.2845), c, { at: [-0.103, 0.012, 0] });
    g.add(m); return m;
  };
  mag(0.38, -0.15, 0.05, 0.42, "rose");
  const top = mag(0.404, -0.13, 0.06, 0.05, "sky");
  put(top, new THREE.BoxGeometry(0.15, 0.004, 0.035), cream, { at: [0.004, 0.026, -0.1] });
  put(top, cyl(0.055, 0.055, 0.004, 16), cream, { at: [0.004, 0.026, 0.035] });
  // tissue box
  const t = new THREE.Group(); t.position.set(0.19, 0.38, -0.08); t.rotation.y = -0.35;
  put(t, rbox(0.2, 0.1, 0.13, 0.026, 2), mat("sage", "satin"), { at: [0, 0.05, 0] });
  put(t, pleated([[0.05, 0], [0.028, 0.03], [0.045, 0.075], [0.062, 0.105]], 3, [0.1, 0.2, 0.4, 0.5], 0.22, 15), cream, { at: [0, 0.095, 0], scale: [1, 1, 0.55] });
  put(t, pleated([[0.05, 0.105], [0.03, 0.075], [0, 0.03]], 3, [0.5, 0.4, 0.2], -0.22, 15), cream, { at: [0, 0.095, 0], scale: [1, 1, 0.55] });
  g.add(t);
  mergeStatic(g);
  return piece("waiting-table", g, { footprint: [0.9, 0.9], height: 0.38, anchors: [] });
}

/* ================= 3. entrance ================= */
function signMaterial() {
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = 128;
  const c = cv.getContext("2d")!;
  c.fillStyle = C.porcelain; c.beginPath(); c.arc(118, 64, 46, 0, Math.PI * 2); c.fill();
  c.fillStyle = C.rose; c.beginPath(); c.roundRect(107, 36, 22, 56, 6); c.roundRect(90, 53, 56, 22, 6); c.fill();
  c.fillStyle = C.porcelain; c.font = "800 100px 'PingFang TC','Noto Sans TC','Microsoft JhengHei','WenQuanYi Zen Hei',sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
  c.strokeStyle = C.porcelain; c.lineWidth = 3; c.lineJoin = "round";
  ["診", "所"].forEach((ch, i) => { c.fillText(ch, 256 + i * 130, 68); c.strokeText(ch, 256 + i * 130, 68); });
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map, toneMapped: false, transparent: true, depthWrite: false });
}

export function buildEntrance(): Piece {
  const g = new THREE.Group();
  const shell = mat("porcelain", "satin"), sage = mat("sage", "satin"), glass = mat("glass", "glass"), oak = mat("oak", "satin"), rose = mat("rose", "satin");
  // one continuous portal with round shoulders, a tall slim window in each side
  put(g, slab("portal", () => {
    const s = new THREE.Shape(), H = 1.93, R = 0.2, r = 0.09, T = 1.72;
    s.moveTo(1.1, 0); s.lineTo(1.5, 0); s.lineTo(1.5, H - R); s.absarc(1.5 - R, H - R, R, 0, Math.PI / 2, false);
    s.lineTo(-1.5 + R, H); s.absarc(-1.5 + R, H - R, R, Math.PI / 2, Math.PI, false); s.lineTo(-1.5, 0); s.lineTo(-1.1, 0);
    s.lineTo(-1.1, T - r); s.absarc(-1.1 + r, T - r, r, Math.PI, Math.PI / 2, true); s.lineTo(1.1 - r, T); s.absarc(1.1 - r, T - r, r, Math.PI / 2, 0, true);
    s.lineTo(1.1, 0);
    for (const q of [-1, 1]) { const h = new THREE.Path(); roundRect(h, q * 1.3 - 0.125, 0.13, q * 1.3 + 0.125, 1.62, 0.05); s.holes.push(h); }
    return s;
  }, 0.12, 0.022, 2, 3), shell, { at: [0, 0, 0.07] });
  for (const q of [-1, 1]) {
    put(g, new THREE.BoxGeometry(0.27, 0.5, 0.04), sage, { at: [q * 1.3, 0.37, 0.07] });
    put(g, rbox(0.27, 0.04, 0.07, 0.015, 1), shell, { at: [q * 1.3, 0.635, 0.07] });
    put(g, new THREE.BoxGeometry(0.265, 0.99, 0.008), glass, { at: [q * 1.3, 1.14, 0.07], shadow: false });
  }
  // rail box behind the lintel, flat threshold
  put(g, rbox(2.94, 0.15, 0.15, 0.045, 2), shell, { at: [0, 1.755, -0.062] });
  put(g, rbox(2.98, 0.01, 0.13, 0.004, 1), shell, { at: [0, 0.005, -0.063], shadow: false });

  // canopy with the sign on its face
  const visor = new THREE.Group(); visor.position.set(0, 1.9, 0.19); visor.rotation.x = -0.2; g.add(visor); // leans back, so the sign faces the camera
  put(visor, rbox(2.5, 0.26, 0.2, 0.075, 2), sage, { at: [0, 0.01, 0] });
  put(visor, rbox(2.4, 0.034, 0.19, 0.016, 1), oak, { at: [0, -0.125, 0.012] });
  const sign = new THREE.Group(); sign.name = "mv-sign";
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), signMaterial()); face.position.set(0, 0.012, 0.104); sign.position.copy(visor.position); sign.rotation.copy(visor.rotation); sign.add(face); g.add(sign);

  // telescopic doors: two leaves a side, so that the open stack stays behind the side panel
  const LW = 0.552, frame = slab("leaf", () => {
    const s = roundRect(new THREE.Shape(), -LW / 2, 0, LW / 2, 1.69, 0.03) as THREE.Shape;
    s.holes.push(roundRect(new THREE.Path(), -LW / 2 + 0.036, 0.07, LW / 2 - 0.036, 1.64, 0.03)); return s;
  }, 0.03, 0.006, 1, 2);
  const leaf = (side: 1 | -1, lead: boolean) => {
    const d = new THREE.Group(); d.name = `mv-door-${side < 0 ? "l" : "r"}${lead ? "" : "2"}`;
    put(d, frame, sage, { at: [0, 0.014, 0] });
    put(d, new THREE.BoxGeometry(LW - 0.06, 1.59, 0.008), glass, { at: [0, 0.87, 0], shadow: false });
    if (lead) {
      put(d, cyl(0.115, 0.115, 0.014, 20), shell, { at: [side * 0.02, 1.17, 0], rot: [Math.PI / 2, 0, 0] });
      put(d, slab("cross", crossShape(0.15), 0.028, 0.004, 1), rose, { at: [side * 0.02, 1.17, 0] });
      const hx = side * (-LW / 2 + 0.018);
      put(d, caps(0.021, 0.46, 3, 10), oak, { at: [hx + side * 0.03, 0.86, 0.052] });
      for (const y of [0.7, 1.02]) put(d, cyl(0.01, 0.01, 0.05, 8), oak, { at: [hx + side * 0.015, y, 0.03], rot: [Math.PI / 2, 0, side * 0.3] });
      put(d, new THREE.BoxGeometry(0.028, 0.5, 0.012), oak, { at: [hx, 0.86, -0.02] });
    }
    mergeStatic(d); g.add(d);
    const x0 = side * (lead ? 0.002 + LW / 2 : 1.101 - LW / 2), run = lead ? 0.948 : 0.401;
    return (k: number) => d.position.set(x0 + side * run * k, 0, lead ? -0.028 : -0.092);
  };
  const doors = [leaf(-1, true), leaf(1, true), leaf(-1, false), leaf(1, false)];

  // doormat outside
  const mw = 0.85, md = 0.3;
  put(g, slab("doormat", () => roundRect(new THREE.Shape(), -mw, -md, mw, md, 0.09) as THREE.Shape, 0.012, 0.004, 1, 3), sage, { at: [0, 0.006, 0.72], rot: [-Math.PI / 2, 0, 0], shadow: false });
  put(g, slab("matline", () => { const s = roundRect(new THREE.Shape(), -mw + 0.07, -md + 0.07, mw - 0.07, md - 0.07, 0.05) as THREE.Shape; s.holes.push(roundRect(new THREE.Path(), -mw + 0.095, -md + 0.095, mw - 0.095, md - 0.095, 0.035)); return s; }, 0.005, 0, 1, 3), shell, { at: [0, 0.0135, 0.72], rot: [-Math.PI / 2, 0, 0], shadow: false });
  mergeStatic(g);
  const animate = (k: number) => { const e = k * k * (3 - 2 * k); for (const d of doors) d(e); };
  animate(0);
  return piece("clinic-entrance", g, {
    label: "診所門口", footprint: [3, 0.36], height: 2.05,
    anchors: [
      { name: "outside", at: [0, 0, 1], facing: Math.PI, pose: "stand", approach: [0, 1] },
      { name: "inside", at: [0, 0, -1], facing: Math.PI, pose: "stand", approach: [0, -1] },
    ],
  }, animate);
}

/* ================= 4. tall plant ================= */
export function buildPlantTall(): Piece {
  const g = new THREE.Group();
  const pot = mat("porcelain", "satin"), oak = mat("oak", "satin"), green = mat("leaf", "satin"), light = mat("sage", "satin");
  // pot in a wooden stand
  put(g, lathe([[0.13, 0.1], [0.165, 0.115], [0.185, 0.17], [0.196, 0.3], [0.2, 0.41], [0.196, 0.425], [0.182, 0.425], [0.176, 0.385]], 24), pot);
  put(g, cyl(0.176, 0.176, 0.012, 20), mat("soil", "matte"), { at: [0, 0.392, 0] });
  for (let i = 0; i < 4; i++) {
    const h = new THREE.Group(); h.rotation.y = Math.PI / 4 + (i * Math.PI) / 2;
    put(h, cyl(0.022, 0.015, 0.34, 10), oak, { at: [0, 0.17, 0.224], rot: [-0.03, 0, 0] });
    put(h, sph(0.022, 10, 3), oak, { at: [0, 0.34, 0.219] });
    if (i < 2) put(h, new THREE.BoxGeometry(0.03, 0.032, 0.44), oak, { at: [0, 0.082, 0] });
    g.add(h);
  }
  // [heading, reach, height of the leaf base, leaf length, pitch, roll, dark?]
  const L: [number, number, number, number, number, number, boolean][] = [
    [0.35, 0.09, 0.75, 0.29, 0.42, 0.12, true],
    [2.5, 0.09, 0.78, 0.28, 0.42, -0.1, true],
    [4.6, 0.075, 0.74, 0.28, 0.55, 0.1, false],
    [1.45, 0.075, 0.9, 0.28, 0.65, -0.12, false],
    [3.5, 0.08, 0.98, 0.29, 0.6, 0.1, false],
    [5.65, 0.08, 0.94, 0.3, 0.6, -0.1, true],
    [0.75, 0.06, 1.1, 0.29, 0.8, 0.12, false],
    [4.2, 0.04, 1.16, 0.27, 1.05, -0.1, true],
  ];
  for (const [yaw, reach, y, len, pitch, roll, isDark] of L) {
    const dx = Math.sin(yaw), dz = Math.cos(yaw), b: Bend = { len, bend: 1.05, fold: 0.3, droop: 0.45 };
    put(g, tube([[dx * 0.03, 0.39, dz * 0.03], [dx * 0.045, 0.39 + (y - 0.39) * 0.5, dz * 0.045], [dx * reach * 0.62, y - 0.05, dz * reach * 0.62], [dx * reach, y, dz * reach]], 0.0105, 4, 4), green);
    const h = leafAt(g, [dx * reach, y, dz * reach], yaw, pitch, roll);
    for (const q of leafFaces(b, MONSTERA)) put(h, q, leafMat(isDark ? "leafDark" : "leaf"));
    put(h, rib(b, 0.93, 0.02), light, { shadow: false });
  }
  mergeStatic(g);
  return piece("clinic-plant-tall", g, { footprint: [0.62, 0.62], height: 1.35, anchors: [] });
}

/* ================= 5. planter box ================= */
export function buildPlantLow(): Piece {
  const g = new THREE.Group(), box = mat("porcelain", "satin"), oak = mat("oak", "satin"), green = mat("leaf", "satin"), dark = mat("leafDark", "satin");
  put(g, rbox(1.52, 0.24, 0.35, 0.08, 2), box, { at: [0, 0.15, 0] });
  put(g, slab("lip", () => { const s = roundRect(new THREE.Shape(), -0.8, -0.21, 0.8, 0.21, 0.11) as THREE.Shape; s.holes.push(roundRect(new THREE.Path(), -0.755, -0.165, 0.755, 0.165, 0.075)); return s; }, 0.05, 0.014, 1, 3), box, { at: [0, 0.27, 0], rot: [-Math.PI / 2, 0, 0] });
  put(g, new THREE.BoxGeometry(1.5, 0.01, 0.32), mat("soil", "matte"), { at: [0, 0.272, 0], shadow: false });
  for (const x of [-0.56, 0.56]) put(g, rbox(0.09, 0.05, 0.3, 0.016, 1), oak, { at: [x, 0.025, 0] });
  // four bushes: rows of broad leaves draped over a dome like shingles, so that their faces show from above
  const b: Bend = { len: 0.16, bend: 0.75, fold: 0.26, droop: 0.35 }, leaf = leafFaces(b, oval(0.34, 3));
  const bush = (x: number, h: number, seed: number, main: "leaf" | "leafDark", other: "leaf" | "leafDark") => {
    put(g, sph(1, 9, 5), dark, { at: [x, 0.27 + h * 0.3, 0], scale: [0.125, h * 0.58, 0.09] });
    // leaves, start radius, start height, pitch, size
    const rows: [number, number, number, number, number][] = [[9, 0.1, 0.44, -0.4, 1.2], [8, 0.075, 0.66, -0.02, 1.15], [5, 0.04, 0.76, 0.6, 1], [2, 0.012, 0.8, 1.2, 0.8]];
    rows.forEach(([n, r, v, pitch, sc], q) => {
      for (let i = 0; i < n; i++) {
        const a = seed + q * 0.37 + (i / n) * Math.PI * 2, wob = ((i * 5 + q * 3) % 7) / 7 - 0.5, front = Math.abs(Math.cos(a));
        const k = leafAt(g, [x + Math.sin(a) * r, 0.275 + h * v, Math.cos(a) * r * 0.65], a, pitch + wob * 0.3 - (q < 2 ? front * 0.12 : 0), wob * 0.4);
        k.scale.setScalar(sc * (1 + wob * 0.14) * (q < 2 ? 1 - front * 0.12 : 1));
        for (const f of leaf) put(k, f, leafMat((i + q) % 4 === 3 ? other : main));
      }
    });
  };
  bush(-0.565, 0.24, 0.3, "leaf", "leafDark"); bush(-0.2, 0.3, 1.1, "leafDark", "leaf"); bush(0.19, 0.26, 2.0, "leaf", "leafDark"); bush(0.565, 0.24, 0.7, "leafDark", "leaf");
  // flowers
  const pb: Bend = { len: 0.068, bend: 0.8, fold: 0.05, droop: 0.5 }, petal = leafFaces(pb, oval(0.35, 3, 0.66));
  for (const [x, y, z, s] of [[-0.6, 0.54, 0.09, 1], [-0.33, 0.58, 0.06, 1.05], [0.1, 0.57, 0.09, 1.1], [0.46, 0.55, 0.09, 1]] as [number, number, number, number][]) {
    put(g, tube([[x * 0.97, 0.36, z * 0.5], [x, y - 0.06, z * 0.8], [x, y, z]], 0.007, 3, 4), green);
    const h = new THREE.Group(); h.position.set(x, y, z); h.rotation.set(0.6, 0, 0); h.scale.setScalar(s); g.add(h);
    for (let i = 0; i < 5; i++) { const k = leafAt(h, [0, 0.004, 0], (i / 5) * Math.PI * 2, 0.35); for (const q of petal) put(k, q, leafMat("rose")); }
    put(h, sph(0.02, 8, 4), oak, { at: [0, 0.012, 0] });
  }
  mergeStatic(g);
  return piece("clinic-planter", g, { footprint: [1.6, 0.42], height: 0.62, anchors: [] });
}

/* ================= 6. rug ================= */
export function buildRug(): Piece {
  const g = new THREE.Group();
  // coils: every band is its own ring with a rounded edge, so neighbours leave a fine groove
  const band = (r0: number, r1: number, top: number): V2[] => {
    const e = Math.min(0.012, (r1 - r0) / 3);
    return r0 === 0 ? [[r1, 0], [r1, top * 0.55], [r1 - e, top], [0, top]] : [[r1, 0], [r1, top * 0.55], [r1 - e, top], [r0 + e, top], [r0, top * 0.55]];
  };
  const linen = mat("linen", "fabric"), sage = mat("sage", "fabric");
  for (const [a, b, m] of [[0, 0.5, linen], [0.5, 0.94, linen], [0.94, 1.1, sage]] as [number, number, THREE.Material][]) put(g, lathe(band(a, b, m === sage ? 0.014 : 0.0125), a > 0.9 ? 72 : 44), m, { shadow: false });
  put(g, lathe(band(1.1, 1.3, 0.0125), 72), linen, { shadow: false });
  mergeStatic(g);
  return piece("clinic-rug", g, { footprint: [0, 0], height: 0.014, anchors: [] });
}

/* ================= 7. umbrella stand ================= */
export function buildUmbrellaStand(): Piece {
  const g = new THREE.Group(), steel = mat("steel", "metal"), oak = mat("oak", "satin");
  put(g, lathe([[0, 0], [0.15, 0], [0.172, 0.014], [0.18, 0.04], [0.174, 0.05], [0.162, 0.046], [0.152, 0.028], [0, 0.024]], 24), mat("porcelain", "satin"));
  put(g, torus(0.145, 0.0165, 6, 24), oak, { at: [0, 0.44, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; put(g, cyl(0.009, 0.009, 0.41, 8), steel, { at: [Math.cos(a) * 0.145, 0.235, Math.sin(a) * 0.145] }); }
  const umbrella = (x: number, z: number, tx: number, tz: number, turn: number, color: "sky" | "rose", len: number) => {
    const u = new THREE.Group(); u.position.set(x, 0.03, z); u.rotation.set(tx, turn, tz, "XZY");
    const m = mat(color, "fabric");
    put(u, cyl(0.007, 0.005, 0.06, 8), steel, { at: [0, 0.03, 0] });
    put(u, pleated([[0.01, 0.05], [0.029, 0.12], [0.041, 0.24], [0.045, 0.34], [0.042, 0.41], [0.03, 0.44], [0, 0.435]], 6, [0, 0.16, 0.22, 0.22, 0.24, 0.27, 0], 0.13, 24), m);
    put(u, pleated([[0.0455, 0.279], [0.0463, 0.301]], 6, [0.22, 0.22], 0.0286, 24, 10.6), oak);
    put(u, cyl(0.0085, 0.0085, len - 0.5, 8), steel, { at: [0, 0.42 + (len - 0.5) / 2, 0] });
    const y = len - 0.09;
    put(u, tube([[0, y - 0.04, 0], [0, y + 0.02, 0], [0.012, y + 0.062, 0], [0.042, y + 0.078, 0], [0.072, y + 0.06, 0], [0.08, y + 0.025, 0]], 0.0155, 8, 7), oak);
    put(u, sph(0.0155, 7, 4), oak, { at: [0.08, y + 0.025, 0] });
    g.add(u);
  };
  umbrella(-0.046, 0.0, 0.085, 0.03, 2.5, "sky", 0.7);
  umbrella(0.046, 0.0, -0.085, -0.03, -0.7, "rose", 0.65);
  mergeStatic(g);
  return piece("clinic-umbrella-stand", g, { footprint: [0.36, 0.36], height: 0.72, anchors: [] });
}

/* ================= 8. hand sanitiser ================= */
export function buildSanitizerPost(): Piece {
  const g = new THREE.Group(), white = mat("porcelain", "satin"), oak = mat("oak", "satin"), steel = mat("steel", "metal");
  const sage = mat("sage", "satin");
  put(g, lathe([[0, 0], [0.162, 0], [0.17, 0.014], [0.163, 0.034], [0.12, 0.05], [0.05, 0.062], [0.036, 0.1], [0, 0.1]], 24), sage);
  put(g, cyl(0.025, 0.033, 0.7, 14), oak, { at: [0, 0.43, 0] });
  // tray with a thick rim and a drip dish at the front
  put(g, lathe([[0, -0.07], [0.038, -0.07], [0.06, -0.03], [0.14, -0.016], [0.163, 0.002], [0.168, 0.028], [0.154, 0.034], [0.14, 0.01], [0, 0.01]], 24), sage, { at: [0, 0.8, 0] });
  put(g, lathe([[0.055, 0], [0.054, 0.013], [0.049, 0.016], [0.04, 0.005], [0, 0.003]], 16), steel, { at: [0, 0.811, 0.082] });
  const body = mat("sky", "gloss");
  put(g, rbox(0.145, 0.185, 0.105, 0.04, 2), body, { at: [0, 0.901, -0.05] });
  put(g, rbox(0.1, 0.092, 0.01, 0.0048, 1), white, { at: [0, 0.89, 0.002] });
  put(g, slab("dropcross", crossShape(0.062), 0.008, 0, 1), mat("rose", "satin"), { at: [0, 0.89, 0.008] });
  put(g, cyl(0.027, 0.033, 0.026, 14), white, { at: [0, 1.004, -0.05] });
  const p = new THREE.Group(); p.name = "mv-pump";
  put(p, cyl(0.009, 0.009, 0.07, 8), steel, { at: [0, 0, 0] });
  put(p, rbox(0.052, 0.028, 0.058, 0.012, 1), white, { at: [0, 0.047, 0] });
  put(p, tube([[0, 0.049, 0.01], [0, 0.052, 0.07], [0, 0.048, 0.115], [0, 0.024, 0.135]], 0.0095, 8, 7), white);
  mergeStatic(p); g.add(p);
  const drop = new THREE.Group(); drop.name = "mv-drop"; put(drop, sph(0.011, 8, 6), body); g.add(drop);
  mergeStatic(g);
  const animate = (k: number) => {
    p.position.set(0, 1.038 - 0.026 * k, -0.05);
    const f = Math.max(0, (k - 0.5) * 2); // the drop forms under the spout, then falls into the hand
    drop.visible = f > 0 && f < 1; drop.position.set(0, 1.045 - 0.026 * k - f * 0.07, 0.085); drop.scale.setScalar(0.4 + 0.6 * f);
  };
  animate(0);
  return piece("clinic-sanitizer", g, { footprint: [0.34, 0.34], height: 1.1, anchors: [{ name: "use", at: [0, 0, 0.42], facing: Math.PI, pose: "stand", approach: [0, 0.55] }] }, animate);
}
