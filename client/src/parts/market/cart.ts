/* Shopping trolley, nested trolley row and hand baskets for the supermarket. three.js only.
   Also holds three small geometry helpers (pipe, loft, block) that checkout.ts shares. */
import * as THREE from "three";
import { piece, lathe, caps, type Piece, type Anchor } from "../shared/kit";
import { fold, mat, put, cyl, type V3 } from "./bits";

/* ------------------------------------------------ geometry helpers ------------------------------------------------ */
const cache = new Map<string, THREE.BufferGeometry>();
export const memo = (k: string, f: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  let g = cache.get(k);
  if (!g) cache.set(k, (g = f()));
  return g;
};
const finish = (pos: number[], idx: number[]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

export interface PipeOpts { /** corner radius */ bend?: number; closed?: boolean; /** sides */ rs?: number; /** rings per corner */ steps?: number; /** round ends: both, or only the last one */ ends?: boolean | "last" }
/** Bent tube that spends its triangles in the corners only, with optional round ends. */
export function pipe(parent: THREE.Object3D, pts: V3[], r: number, m: THREE.Material, o: PipeOpts = {}): THREE.Mesh {
  const { bend = 0.06, closed = false, rs = 8, steps = 4, ends = false } = o;
  const g = memo(`pipe${pts}|${[r, bend, closed, rs, steps, ends]}`, () => {
    const P = pts.map((p) => new THREE.Vector3(...p)), n = P.length;
    const at = (i: number) => P[(i + n) % n]!;
    const S: { p: THREE.Vector3; t: THREE.Vector3; r: number }[] = [];
    const corner = (i: number) => {
      const c = at(i), A = at(i - 1).clone().sub(c), B = at(i + 1).clone().sub(c), la = A.length(), lb = B.length();
      const a = c.clone().addScaledVector(A.divideScalar(la), Math.min(bend, la * 0.48)), b = c.clone().addScaledVector(B.divideScalar(lb), Math.min(bend, lb * 0.48));
      for (let s = 0; s <= steps; s++) {
        const u = s / steps, v = 1 - u;
        S.push({
          p: a.clone().multiplyScalar(v * v).addScaledVector(c, 2 * u * v).addScaledVector(b, u * u),
          t: c.clone().sub(a).multiplyScalar(v).addScaledVector(b.clone().sub(c), u).normalize(), r,
        });
      }
    };
    if (closed) for (let i = 0; i < n; i++) corner(i);
    else {
      const t0 = at(1).clone().sub(at(0)).normalize(), t1 = at(n - 1).clone().sub(at(n - 2)).normalize();
      if (ends === true) for (const [d, q] of [[1, 0.02], [0.8, 0.6], [0.4, 0.917]] as const) S.push({ p: at(0).clone().addScaledVector(t0, r * (1 - d)), t: t0, r: r * q });
      S.push({ p: at(0).clone().addScaledVector(t0, ends === true ? r : 0), t: t0, r });
      for (let i = 1; i < n - 1; i++) corner(i);
      S.push({ p: at(n - 1).clone().addScaledVector(t1, ends ? -r : 0), t: t1, r });
      if (ends) for (const [d, q] of [[0.4, 0.917], [0.8, 0.6], [1, 0.02]] as const) S.push({ p: at(n - 1).clone().addScaledVector(t1, -r * (1 - d)), t: t1, r: r * q });
    }
    const N: THREE.Vector3[] = [], q = new THREE.Quaternion();
    const first = S[0]!.t;
    N.push(new THREE.Vector3(0, 1, 0).cross(first).lengthSq() > 0.02 ? new THREE.Vector3(0, 1, 0).cross(first).normalize() : new THREE.Vector3(1, 0, 0).cross(first).normalize());
    for (let i = 1; i < S.length; i++) N.push(N[i - 1]!.clone().applyQuaternion(q.setFromUnitVectors(S[i - 1]!.t, S[i]!.t)));
    if (closed) {
      const end = N[S.length - 1]!.clone().applyQuaternion(q.setFromUnitVectors(S[S.length - 1]!.t, first));
      const twist = Math.atan2(end.clone().cross(N[0]!).dot(first), end.dot(N[0]!));
      N.forEach((v, i) => v.applyAxisAngle(S[i]!.t, (twist * i) / S.length));
    }
    const pos: number[] = [], idx: number[] = [], b = new THREE.Vector3(), v = new THREE.Vector3();
    S.forEach((s, i) => {
      b.crossVectors(s.t, N[i]!);
      for (let j = 0; j < rs; j++) {
        const a = (j / rs) * Math.PI * 2;
        v.copy(s.p).addScaledVector(N[i]!, Math.cos(a) * s.r).addScaledVector(b, Math.sin(a) * s.r);
        pos.push(v.x, v.y, v.z);
      }
    });
    const rings = S.length, last = closed ? rings : rings - 1;
    for (let i = 0; i < last; i++) for (let j = 0; j < rs; j++) {
      const a = i * rs + j, a1 = i * rs + ((j + 1) % rs), c = ((i + 1) % rings) * rs + j, c1 = ((i + 1) % rings) * rs + ((j + 1) % rs);
      idx.push(a, a1, c1, a, c1, c);
    }
    return finish(pos, idx);
  });
  return put(parent, g, m);
}

/** One ring of a loft: rounded rectangle w x d at height y, with its centre moved to (x, z). */
export interface Ring { w: number; d: number; r: number; y: number; x?: number; z?: number; /** pulls the middle of the two short sides inwards (paper bag fold) */ fold?: number }
/** Skin over a stack of rounded rectangles, listed from the bottom of the outside up, then down the inside for hollow things. */
export const loft = (rings: Ring[], n = 4, capA = true, capB = true, loop = false) =>
  memo(`loft${rings.map((q) => [q.w, q.d, q.r, q.y, q.x ?? 0, q.z ?? 0, q.fold ?? 0].map((v) => +v.toFixed(4)))}|${[n, capA, capB, loop]}`, () => {
    const pos: number[] = [], idx: number[] = [], fold = rings.some((q) => q.fold !== undefined);
    const circle = rings.every((q) => Math.abs(q.w - q.d) < 1e-6 && q.r >= q.w / 2 - 1e-6); // no doubled points, so round things shade without seams
    let per = 0;
    for (const q of rings) {
      const r = Math.max(0.0005, Math.min(q.r, q.w / 2, q.d / 2)), X = q.w / 2 - r, Z = q.d / 2 - r, cx = q.x ?? 0, cz = q.z ?? 0;
      per = 0;
      // counter-clockwise seen from above
      for (const [sx, sz, a0] of [[1, 1, -Math.PI / 2], [1, -1, 0], [-1, -1, Math.PI / 2], [-1, 1, Math.PI]] as const) {
        for (let i = 0; i <= (circle ? n - 1 : n); i++) {
          const a = a0 + (i / n) * (Math.PI / 2);
          pos.push(cx + sx * X + Math.cos(a) * r, q.y, cz + sz * Z - Math.sin(a) * r); per++;
        }
        if (fold && sx * sz > 0) { pos.push(cx + sx * (q.w / 2 - (q.fold ?? 0)), q.y, cz); per++; }
      }
    }
    const R = rings.length, m = loop ? R : R - 1;
    for (let i = 0; i < m; i++) for (let j = 0; j < per; j++) {
      const a = i * per + j, b = i * per + ((j + 1) % per), k = (i + 1) % R, c = k * per + ((j + 1) % per), d = k * per + j;
      idx.push(a, b, c, a, c, d);
    }
    const cap = (i: number, up: boolean) => {
      const q = rings[i]!, c = pos.length / 3; pos.push(q.x ?? 0, q.y, q.z ?? 0);
      for (let j = 0; j < per; j++) { const a = i * per + j, b = i * per + ((j + 1) % per); if (up) idx.push(a, b, c); else idx.push(b, a, c); }
    };
    if (capA && !loop) cap(0, false);
    if (capB && !loop) cap(R - 1, true);
    return finish(pos, idx);
  });

/** Solid block with a rounded plan outline (corner) and soft top edge, smooth shaded. Centred in x/z, bottom at y = 0.
    base: "soft" also rounds the bottom edge, "flat" closes it, "open" leaves it away (for things that rest on something). */
export const block = (w: number, h: number, d: number, corner = 0.1, edge = 0.02, n = 4, base: "soft" | "flat" | "open" = "open") => {
  const e = Math.min(edge, h / 2.01), rs: Ring[] = [];
  const add = (inset: number, y: number) => { rs.push({ w: w - inset * 2, d: d - inset * 2, r: Math.max(0.003, corner - inset), y }); };
  if (base === "soft") { add(e, 0); add(e * 0.293, e * 0.293); add(0, e); } else add(0, 0);
  add(0, h - e); add(e * 0.293, h - e * 0.293); add(e, h);
  return loft(rs, n, base !== "open");
};

/** Soft raised heart, front towards +Z, width w, its back at z = -t/2 (open, it always sits on something). */
export const heart = (w: number, t: number) => memo(`heart${w}|${t}`, () => {
  const n = 22, pos: number[] = [], idx: number[] = [], k = w / 32;
  for (const [q, z] of [[1, -t / 2], [1, t * 0.12], [0.84, t / 2]] as const) for (let i = 0; i < n; i++) {
    const a = -(i / n) * Math.PI * 2;
    pos.push(16 * Math.sin(a) ** 3 * k * q, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2) * k * 1.1 * q, z);
  }
  pos.push(0, 0, t / 2);
  for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const c = r * n + i, d = r * n + ((i + 1) % n); idx.push(c, d, d + n, c, d + n, c + n); }
  for (let i = 0; i < n; i++) idx.push(n * 2 + i, n * 2 + ((i + 1) % n), n * 3);
  return finish(pos, idx);
});

const mix = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const mx = (p: V3, s = -1): V3 => [p[0] * s, p[1], p[2]];

/* ------------------------------------------------ the trolley ------------------------------------------------ */
// corners of the basket, right side: rim and floor, at the handle (B) and at the nose (F)
const RIM_B: V3 = [0.3, 0.8, -0.375], RIM_F: V3 = [0.222, 0.715, 0.497], FLO_B: V3 = [0.236, 0.4, -0.335], FLO_F: V3 = [0.168, 0.445, 0.415];
const WHEEL_R = 0.066, HANDLE: V3 = [0.318, 0.88, -0.494];
const floorY = (z: number) => FLO_B[1] + (FLO_F[1] - FLO_B[1]) * ((z - FLO_B[2]) / (FLO_F[2] - FLO_B[2]));
const FEET: V3[] = [[0.262, WHEEL_R, -0.35], [-0.262, WHEEL_R, -0.35], [0.182, WHEEL_R, 0.4], [-0.182, WHEEL_R, 0.4]];

/** Seat flap: rounded panel with two arched openings for the legs at its lower edge. Origin at the middle of the lower edge. */
const seatPanel = () => memo("cart-seat", () => {
  const s = new THREE.Shape(), W = 0.205, H = 0.205, r = 0.055, l0 = 0.045, l1 = 0.145, top = 0.085, q = 0.04;
  s.moveTo(-W + 0.015, 0); s.lineTo(-W, 0.015);
  s.lineTo(-W, H - r); s.absarc(-W + r, H - r, r, Math.PI, Math.PI / 2, true); s.lineTo(W - r, H); s.absarc(W - r, H - r, r, Math.PI / 2, 0, true); s.lineTo(W, 0.015); s.lineTo(W - 0.015, 0);
  for (const [a, b] of [[l1, l0], [-l0, -l1]] as const) {
    s.lineTo(a, 0); s.lineTo(a, top - q); s.absarc(a - q, top - q, q, 0, Math.PI / 2, false); s.lineTo(b + q, top); s.absarc(b + q, top - q, q, Math.PI / 2, Math.PI, false); s.lineTo(b, 0);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelSegments: 1, curveSegments: 3 });
  g.translate(0, 0, -0.006);
  return g;
});

/** Tapered floor of the basket: a thin plate with rounded corners and a low edge. */
const basketPan = () => memo("cart-pan", () => {
  const len = FLO_F[2] - FLO_B[2], g = loft([
    { w: 0.98, d: 0.985, r: 0.09, y: 0.004 }, { w: 1, d: 1, r: 0.1, y: 0.03 }, { w: 0.985, d: 0.988, r: 0.095, y: 0.032 }, { w: 0.93, d: 0.945, r: 0.07, y: 0.0125 },
  ], 3).clone(), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const u = p.getZ(i) + 0.5, half = FLO_B[0] + (FLO_F[0] - FLO_B[0]) * u;
    p.setXYZ(i, p.getX(i) * 2 * half, FLO_B[1] + (FLO_F[1] - FLO_B[1]) * u + p.getY(i), FLO_B[2] + len * u);
  }
  g.computeVertexNormals();
  return g;
});

function wheel(light: boolean) {
  const g = new THREE.Group(), r = WHEEL_R, w = 0.024, side: [number, number, number] = [0, 0, Math.PI / 2];
  if (light) {
    put(g, cyl(r, r, w * 1.7, 9), mat("charcoal", "satin"), { rot: side });
    put(g, cyl(r * 0.5, r * 0.5, w * 2, 5), mat("steel", "metal"), { rot: side });
    return g;
  }
  put(g, lathe([[r * 0.55, -w], [r * 0.87, -w], [r, -w * 0.45], [r, w * 0.45], [r * 0.87, w], [r * 0.55, w]], 15), mat("charcoal", "satin"), { rot: side });
  put(g, cyl(r * 0.6, r * 0.6, w * 1.7, 12), mat("steel", "metal"), { rot: side });
  // a five-sided hub nut: without it nobody would see the wheel turn
  put(g, cyl(r * 0.3, r * 0.3, w * 2.1, 5), mat("terracotta", "satin"), { rot: side });
  return g;
}

/** Everything of the trolley that stands still. light = for the nested row. */
function cartBody(g: THREE.Group, light = false, gate = true, hoops = light ? 4 : 7) {
  const steel = mat("steel", "metal"), accent = mat("terracotta", "satin"), dark = mat("charcoal", "satin");
  const rs = light ? 4 : 5, st = light ? 1 : 2, wire = 0.0125;
  // rim, with a coloured sleeve around the nose
  pipe(g, [mx(RIM_B), mx(RIM_F), RIM_F, RIM_B], 0.019, steel, { bend: 0.085, closed: true, rs: light ? 5 : 7, steps: light ? 2 : 3 });
  pipe(g, [mix(mx(RIM_F), mx(RIM_B), 0.16), mx(RIM_F), RIM_F, mix(RIM_F, RIM_B, 0.16)], 0.027, accent, { bend: 0.085, rs: light ? 5 : 7, steps: light ? 2 : 4, ends: !light });
  // hoops: down one side, across under the floor, up the other side
  for (let i = 0; i < hoops; i++) {
    const u = 0.02 + (i / (hoops - 1)) * 0.86, a = mix(RIM_B, RIM_F, u), b = mix(FLO_B, FLO_F, u);
    pipe(g, [mx(a), mx(b), b, a], wire, steel, { bend: 0.05, rs, steps: st });
  }
  // rods along the floor that bend up the nose
  for (const f of light ? [-0.45, 0.45] : [-0.66, -0.22, 0.22, 0.66]) {
    pipe(g, [[FLO_B[0] * f, FLO_B[1], FLO_B[2]], [FLO_F[0] * f * 1.1, FLO_F[1], FLO_F[2]], [RIM_F[0] * f, RIM_F[1], RIM_F[2]]], wire, steel, { bend: 0.05, rs, steps: st });
    if (gate) pipe(g, [[FLO_B[0] * f, FLO_B[1], FLO_B[2]], [RIM_B[0] * f, RIM_B[1], RIM_B[2]]], wire, steel, { rs });
  }
  // rings around the sides
  for (const v of light ? [0.48] : [0.34, 0.68]) {
    const b = mix(FLO_B, RIM_B, v), f = mix(FLO_F, RIM_F, v);
    pipe(g, [mx(b), mx(f), f, b], wire, steel, { bend: 0.07, closed: gate, rs, steps: light ? 1 : 3 });
  }
  // solid pan in the basket: products stand on it, and it keeps the basket calm to look at
  if (!light) {
    put(g, basketPan(), mat("cream", "satin"));
  }
  // chassis: from the front castor back along the tray, up to the handle; a bearer under the basket
  for (const s of [1, -1]) {
    pipe(g, [mx([HANDLE[0], HANDLE[1], HANDLE[2]], s), mx([0.318, 0.62, -0.408], s), mx([0.27, 0.176, -0.375], s), mx([0.181, 0.162, 0.44], s)], 0.0185, steel, { bend: 0.1, rs: light ? 5 : 7, steps: light ? 2 : 3, ends: light ? false : "last" });
    if (!light) pipe(g, [mx([0.262, 0.17, -0.12], s), mx([0.212, 0.398, 0.12], s), mx([0.176, 0.413, 0.36], s)], 0.015, steel, { bend: 0.09, rs: 6, steps: 3, ends: "last" });
  }
  // tray
  const tr = (z: number) => 0.182 + (0.27 - 0.182) * ((0.425 - z) / 0.8), ty = (z: number) => 0.162 + 0.014 * ((0.425 - z) / 0.8);
  for (const z of light ? [0.36, 0.05] : [0.385, 0.25, 0.115, -0.02, -0.155]) pipe(g, [[-tr(z), ty(z), z], [tr(z), ty(z), z]], z > 0.3 ? 0.016 : wire, steel, { rs });
  if (!light) for (const x of [-0.07, 0.07]) pipe(g, [[x, 0.17, 0.385], [x, 0.174, -0.155]], wire, steel, { rs });
  // handle
  pipe(g, [[-0.318, HANDLE[1], HANDLE[2]], [0.318, HANDLE[1], HANDLE[2]]], 0.0285, accent, { rs: light ? 7 : 10 });
  for (const s of [1, -1]) {
    if (light) put(g, cyl(0.031, 0.031, 0.058, 7), dark, { at: [s * 0.33, HANDLE[1], HANDLE[2]], rot: [0, 0, Math.PI / 2] });
    else pipe(g, [mx([0.3, HANDLE[1], HANDLE[2]], s), mx([0.359, HANDLE[1], HANDLE[2]], s)], 0.031, dark, { rs: 10, ends: "last" });
  }
  // castors: swivel head and a bent fork strap
  for (const [i, f] of FEET.entries()) {
    const y = i < 2 ? 0.176 : 0.163, out = Math.sign(f[0]);
    put(g, cyl(0.022, 0.026, 0.03, light ? 5 : 9), dark, { at: [f[0], y - 0.03, f[2]] });
    if (light) put(g, cyl(0.018, 0.013, 0.095, 4), dark, { at: [f[0] + out * 0.031, WHEEL_R + 0.034, f[2]] });
    else pipe(g, [-1, -1, 1, 1].map((k, j): V3 => [f[0] + k * 0.033, j % 3 ? WHEEL_R * 2 + 0.014 : WHEEL_R - 0.012, 0]), 0.0085, dark, { bend: 0.03, rs: 6, steps: 2 }).applyMatrix4(new THREE.Matrix4().makeScale(1, 1, 2.2).setPosition(0, 0, f[2]));
  }
}

export interface CartUserData { slots: V3[]; push: { at: V3 }; wheelRadius: number }
/** Hero trolley. `animate(k)`: k = distance rolled, in units.
    userData.slots: 0 and 1 tall things at the nose, 2 to 7 on the floor, 8 to 11 second layer, 12 and 13 on top. */
export function buildCart(): Piece {
  const g = new THREE.Group(), accent = mat("terracotta", "satin"), cream = mat("cream", "satin");
  cartBody(g);
  // child seat, folded flat against the gate
  const tilt = Math.atan2(RIM_B[2] - FLO_B[2], RIM_B[1] - FLO_B[1]);
  put(g, seatPanel(), accent, { at: [0, 0.562, -0.343], rot: [tilt, 0, 0] });
  pipe(g, [[-0.215, 0.556, -0.345], [0.215, 0.556, -0.345]], 0.013, mat("charcoal", "satin"), { rs: 6 });
  // shop badge on the nose
  const badge = new THREE.Group(), lean = Math.atan2(RIM_F[2] - FLO_F[2], RIM_F[1] - FLO_F[1]);
  badge.position.set(0, 0.6, 0.48); badge.rotation.x = lean; g.add(badge);
  put(badge, loft([{ w: 0.19, d: 0.12, r: 0.03, y: 0 }, { w: 0.2, d: 0.13, r: 0.035, y: 0.008 }, { w: 0.2, d: 0.13, r: 0.035, y: 0.014 }, { w: 0.186, d: 0.116, r: 0.03, y: 0.022 }], 3), accent, { rot: [Math.PI / 2, 0, 0], at: [0, 0, -0.011] });
  put(badge, heart(0.078, 0.018), cream, { at: [0, 0.002, 0.014] });
  const wheels = FEET.map((f, i) => {
    const w = fold(wheel(false)); w.name = `mv-wheel-${i + 1}`; w.position.set(...f); g.add(w);
    return w;
  });
  fold(g);
  const s = (x: number, z: number, up = 0): V3 => [x, +(floorY(z) + 0.0125 + up).toFixed(4), z];
  const data: CartUserData = {
    slots: [s(-0.075, 0.33), s(0.075, 0.33), s(-0.09, 0.155), s(0.09, 0.155), s(-0.1, -0.03), s(0.1, -0.03), s(-0.11, -0.215), s(0.11, -0.215),
      s(-0.085, 0.09, 0.14), s(0.085, 0.09, 0.14), s(-0.095, -0.11, 0.14), s(0.095, -0.11, 0.14), s(0.01, 0.08, 0.27), s(-0.01, -0.12, 0.27)],
    push: { at: [0, 0, HANDLE[2] - 0.32] }, wheelRadius: WHEEL_R,
  };
  Object.assign(g.userData, data);
  const anchors: Anchor[] = [{ name: "push", at: data.push.at, facing: 0, pose: "stand", approach: [0, data.push.at[2]] }];
  return piece("market-cart", g, { label: "購物推車", footprint: [0.72, 1.05], height: 0.91, anchors }, (k) => {
    for (const w of wheels) w.rotation.x = k / WHEEL_R;
  });
}

/** Four trolleys pushed into each other in a rail bay, handles towards +X (the open end). */
export function buildCartRow(): Piece {
  const g = new THREE.Group(), steel = mat("steel", "metal"), dark = mat("charcoal", "satin"), accent = mat("terracotta", "satin");
  const row = new THREE.Group(); row.position.set(0, 0, 0); row.rotation.y = -Math.PI / 2; g.add(row);
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Group(); c.position.z = 0.375 - i * 0.3; row.add(c);
    cartBody(c, true, i === 3, i % 3 ? 3 : 4);
    for (const f of FEET) { const w = wheel(true); w.position.set(...f); c.add(w); }
  }
  // bay: one bent rail around the closed end, on flanged feet
  const X0 = -1.124, X1 = 1.1, Z = 0.455, R = 0.026, XP = -0.975;
  pipe(g, [[X1, 0.5, -Z], [X0, 0.5, -Z], [X0, 0.5, Z], [X1, 0.5, Z]], R, steel, { bend: 0.22, rs: 7, steps: 4 });
  for (const s of [1, -1]) {
    pipe(g, [[X1 - 0.34, 0.5, s * Z], [1.15, 0.5, s * Z]], R + 0.006, accent, { rs: 7, ends: "last" });
    for (const x of [-0.72, 0.68]) {
      put(g, cyl(0.022, 0.022, 0.5, 7), steel, { at: [x, 0.25, s * Z] });
      put(g, cyl(0.038, 0.042, 0.024, 9), dark, { at: [x, 0.012, s * Z] });
    }
  }
  // post with a trolley sign
  put(g, cyl(0.025, 0.025, 1.2, 9), steel, { at: [XP, 0.6, 0] });
  put(g, cyl(0.06, 0.075, 0.03, 12), dark, { at: [XP, 0.015, 0] });
  const sign = new THREE.Group(); sign.position.set(XP, 1.3, 0); g.add(sign);
  put(sign, cyl(0.175, 0.175, 0.045, 22), mat("cream", "satin"), { rot: [Math.PI / 2, 0, 0] });
  put(sign, cyl(0.149, 0.149, 0.06, 22), accent, { rot: [Math.PI / 2, 0, 0] });
  const cream = mat("cream", "satin");
  for (const face of [0, Math.PI]) { // the picture shows on both sides
  const side = new THREE.Group(), ic = new THREE.Group(); side.rotation.y = face; sign.add(side); ic.position.set(-0.004, 0.008, 0.034); ic.scale.setScalar(0.92); side.add(ic);
  pipe(ic, [[-0.112, 0.07, 0], [-0.078, 0.07, 0], [-0.046, -0.044, 0], [0.066, -0.044, 0]], 0.0105, cream, { bend: 0.02, rs: 4, steps: 2 });
  put(ic, loft([{ w: 0.108, d: 0.018, r: 0.006, y: -0.02 }, { w: 0.15, d: 0.018, r: 0.006, y: 0.05 }], 1), cream, { at: [0.022, 0, 0] });
  for (const x of [-0.026, 0.052]) put(ic, cyl(0.017, 0.017, 0.02, 8), cream, { at: [x, -0.076, 0], rot: [Math.PI / 2, 0, 0] });
  }
  fold(g);
  return piece("market-cart-row", g, {
    label: "購物推車", footprint: [2.3, 1], height: 1.5,
    anchors: [{ name: "take", at: [1.52, 0, 0], facing: -Math.PI / 2, pose: "stand", approach: [1.52, 0] }],
  });
}

/* ------------------------------------------------ hand baskets ------------------------------------------------ */
const BW = 0.46, BD = 0.32, BH = 0.2;
/** Open basket: solid pan, slotted sides, thick rolled rim. Long along x, underside at y = 0. rows = slats per side, long and short. */
function basketShell(g: THREE.Object3D, m: THREE.Material, long = 7, short = 5, inside = true) {
  const at = (y: number, inset = 0): Ring => { const k = 1 - y / BH; return { w: BW - 0.034 - k * 0.075 - inset * 2, d: BD - 0.034 - k * 0.055 - inset * 2, r: 0.05 - inset, y }; };
  const T = 0.009;
  const outer = [{ ...at(0, 0.014), y: 0 }, at(0.012), at(0.064)];
  put(g, loft(inside ? [...outer, at(0.068, T / 2), at(0.064, T), { ...at(0.014, T + 0.006), y: 0.012 }] : outer, 3), m);
  // rim: a thick soft ring, wider than the body
  const a = 0.015, rim: Ring[] = [];
  for (let i = 0; i < 6; i++) { const t = -Math.PI / 2 + (i / 6) * Math.PI * 2; rim.push({ w: BW - 0.032 + Math.cos(t) * a * 2, d: BD - 0.032 + Math.cos(t) * a * 2, r: 0.055 + Math.cos(t) * a, y: BH - 0.017 + Math.sin(t) * 0.018 }); }
  put(g, loft(rim, 3, false, false, true), m);
  const lo = at(0.055, T / 2), hi = at(BH - 0.02, T / 2);
  const slat = (x0: number, z0: number, x1: number, z1: number, alongX: boolean) => {
    const w = 0.03, t = 0.012, pos: number[] = [], idx: number[] = [];
    for (const [x, y, z] of [[x0, lo.y, z0], [x1, hi.y, z1]] as V3[]) for (const [p, q] of [[-w / 2, 0], [-w / 4, -t / 2], [w / 4, -t / 2], [w / 2, 0], [w / 4, t / 2], [-w / 4, t / 2]] as const) pos.push(alongX ? x + p : x + q, y, alongX ? z + q : z + p);
    for (let j = 0; j < 6; j++) { const a = j, b = (j + 1) % 6; if (alongX) idx.push(b, a, a + 6, b, a + 6, b + 6); else idx.push(a, b, b + 6, a, b + 6, a + 6); }
    put(g, memo(`slat${[x0, z0, x1, z1].map((v) => v.toFixed(3))}`, () => finish(pos, idx)), m);
  };
  for (let i = 0; i < long; i++) { const f = (i / (long - 1)) * 2 - 1; for (const s of [1, -1]) slat(f * (lo.w / 2 - 0.045), s * lo.d / 2, f * (hi.w / 2 - 0.05), s * hi.d / 2, true); }
  for (let i = 0; i < short; i++) { const f = (i / (short - 1)) * 2 - 1; for (const s of [1, -1]) slat(s * lo.w / 2, f * (lo.d / 2 - 0.045), s * hi.w / 2, f * (hi.d / 2 - 0.05), false); }
}
/** One half of the double handle, hinged on the short ends. ang 0 = lying outwards over the rim, 90 degrees = up. */
function bail(g: THREE.Object3D, side: number, ang: number, light = false) {
  const h = new THREE.Group(); h.position.set(0, BH - 0.004, side * 0.012); g.add(h);
  const L = 0.15, X = BW / 2 - 0.004, y = Math.sin(ang) * L, z = side * Math.cos(ang) * L;
  pipe(h, [[-X, 0, 0], [-X + 0.004, y, z], [X - 0.004, y, z], [X, 0, 0]], 0.0085, mat("steel", "metal"), { bend: 0.055, rs: light ? 4 : 5, steps: light ? 2 : 3 });
  put(h, light ? cyl(0.0165, 0.0165, 0.15, 6) : caps(0.0165, 0.13, 2, 7), mat("cream", "satin"), { at: [0, y, z], rot: [0, 0, Math.PI / 2] });
  return h;
}

/** One basket with its handle up, for a visitor's hand. Origin at the grip; grip and long side run along z (walking direction). */
export function basket(): THREE.Group {
  const g = new THREE.Group(), b = new THREE.Group();
  basketShell(b, mat("terracotta", "satin"));
  bail(b, 1, 1.535); bail(b, -1, 1.535);
  b.position.y = -(BH + 0.146); b.rotation.y = Math.PI / 2; g.add(b);
  g.name = "hand-basket";
  /** where products lie, in the group's own space */
  g.userData.slots = [[0, -0.33, 0.1], [0, -0.33, -0.09], [0.03, -0.23, 0.01]] as V3[];
  return fold(g);
}

export function buildBasketStack(): Piece {
  const g = new THREE.Group(), red = mat("terracotta", "satin"), steel = mat("steel", "metal"), dark = mat("charcoal", "satin");
  put(g, block(0.5, 0.05, 0.4, 0.09, 0.015, 3), dark, { at: [0, 0, 0] });
  put(g, block(0.6, 0.075, 0.5, 0.13, 0.028, 6, "soft"), mat("oak", "satin"), { at: [0, 0.045, 0] });
  // guide hoops at both ends keep the stack straight
  for (const s of [1, -1]) pipe(g, [[s * 0.262, 0.11, -0.12], [s * 0.262, 0.5, -0.12], [s * 0.262, 0.5, 0.12], [s * 0.262, 0.11, 0.12]], 0.0125, steel, { bend: 0.08, rs: 7, steps: 4 });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Group(); b.position.set(0, 0.12 + i * 0.088, 0); g.add(b);
    basketShell(b, red, 7, i === 3 ? 5 : 4, i === 3);
    if (i === 3) { bail(b, 1, 0.1); bail(b, -1, 0.1); } else { bail(b, 1, -0.05, true); bail(b, -1, -0.05, true); }
  }
  fold(g);
  return piece("market-basket-stack", g, {
    label: "購物籃", footprint: [0.6, 0.5], height: 0.62,
    anchors: [{ name: "take", at: [0, 0, 0.65], facing: Math.PI, pose: "stand", approach: [0, 0.65] }],
  });
}
