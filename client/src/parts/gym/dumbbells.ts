/* Free weights: the dumbbells characters hold, the rack ("啞鈴區"), an adjustable bench, kettlebells and a stand with weight plates.
   Every surface is built here with its own normals, so that small round edges look soft with very few triangles.
   buildDumbbell: hand prop, origin = centre of the grip, axis along X. The other pieces: origin at the floor centre, front +Z. */
import * as THREE from "three";
import { put, mat, piece, mergeStatic, type Piece, type ColorName } from "../shared/kit";

/* ------------------------------------------------ small modelling kit ------------------------------------------------ */
type V2 = [number, number];
/** a point of an outline with the way its surface looks */ interface Rim { p: V2; n: V2 }
interface Vx { p: THREE.Vector3; n: THREE.Vector3 }
const TAU = Math.PI * 2, v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Collects triangles; turns each one so that it faces the way its normals point and drops empty ones. */
class Skin {
  private pos: number[] = []; private nor: number[] = [];
  tri(a: Vx, b: Vx, c: Vx) {
    const f = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p));
    if (f.lengthSq() < 1e-14) return;
    if (f.dot(a.n.clone().add(b.n).add(c.n)) < 0) [b, c] = [c, b];
    for (const q of [a, b, c]) { this.pos.push(q.p.x, q.p.y, q.p.z); this.nor.push(q.n.x, q.n.y, q.n.z); }
  }
  /** skin between rows of points; `loop` closes each row */
  loft(rows: Vx[][], loop = true) {
    for (let r = 0; r + 1 < rows.length; r++) {
      const A = rows[r]!, B = rows[r + 1]!, n = A.length;
      for (let i = 0; i < (loop ? n : n - 1); i++) { const j = (i + 1) % n; this.tri(A[i]!, A[j]!, B[j]!); this.tri(A[i]!, B[j]!, B[i]!); }
    }
    return this;
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((this.pos.length / 3) * 2), 2)); // the kit's merge wants uv on every part
    return g;
  }
}
/** Rounds the corners of a line. Corners are [x, y, radius]; walk it with the solid on the left (counter-clockwise). */
function outline(c: [number, number, number][], seg = 3, closed = true): Rim[] {
  const out: Rim[] = [], n = c.length;
  for (let i = 0; i < n; i++) {
    const [bx, by, r] = c[i]!, a = c[(i + n - 1) % n]!, d = c[(i + 1) % n]!;
    const dir = (x: number, y: number): V2 => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const d1 = dir(bx - a[0], by - a[1]), d2 = dir(d[0] - bx, d[1] - by), n1: V2 = [d1[1], -d1[0]], n2: V2 = [d2[1], -d2[0]];
    if (!closed && i === 0) { out.push({ p: [bx, by], n: n2 }); continue; }
    if (!closed && i === n - 1) { out.push({ p: [bx, by], n: n1 }); continue; }
    const turn = Math.atan2(d1[0] * d2[1] - d1[1] * d2[0], d1[0] * d2[0] + d1[1] * d2[1]), s = Math.sign(turn) || 1, t = r * Math.tan(Math.abs(turn) / 2);
    const cx = bx - d1[0] * t - n1[0] * r * s, cy = by - d1[1] * t - n1[1] * r * s, k = r > 0 ? seg : 1;
    for (let j = 0; j <= k; j++) { const q = (turn * j) / k, m: V2 = [n1[0] * Math.cos(q) - n1[1] * Math.sin(q), n1[0] * Math.sin(q) + n1[1] * Math.cos(q)]; out.push({ p: [cx + m[0] * r * s, cy + m[1] * r * s], n: m }); }
  }
  return out;
}
/** The same corners moved inwards by d, for holes and rims. */
function inner(c: [number, number, number][], d: number, r: number): [number, number, number][] {
  return c.map((b, i) => {
    const a = c[(i + c.length - 1) % c.length]!, e = c[(i + 1) % c.length]!, u = new THREE.Vector2(b[0] - a[0], b[1] - a[1]).normalize(), w = new THREE.Vector2(e[0] - b[0], e[1] - b[1]).normalize();
    const k = d / (1 + u.dot(w)); // both sides move by d
    return [b[0] - (u.y + w.y) * k, b[1] + (u.x + w.x) * k, r];
  });
}
interface SlabOpts { /** soft edge at the z0 / z1 end: [inwards, along z] */ b0?: V2; b1?: V2; steps?: number; holes?: Rim[][]; /** leave a hidden face out */ no0?: boolean; no1?: boolean; /** the outline is only a visible strip, not a closed solid */ strip?: boolean }
/** A solid with this outline from z0 to z1 with soft edges. Holes are outlines too, given like solids. */
function slab(rim: Rim[], z0: number, z1: number, o: SlabOpts = {}): THREE.BufferGeometry {
  const s = new Skin(), b0 = o.b0 ?? [0, 0], b1 = o.b1 ?? [0, 0], st = o.steps ?? 1;
  const row = (r: Rim[], sg: number, inset: number, z: number, nr: number, nz: number): Vx[] => { const l = Math.hypot(nr, nz) || 1; return r.map((q) => ({ p: v3(q.p[0] - q.n[0] * inset * sg, q.p[1] - q.n[1] * inset * sg, z), n: v3((q.n[0] * sg * nr) / l, (q.n[1] * sg * nr) / l, nz / l) })); };
  const wall = (r: Rim[], sg: number) => {
    const rows: Vx[][] = [];
    const edge = (b: V2, z: number, d: number) => { for (let j = 0; j <= st; j++) { const f = (Math.PI / 2) * (d < 0 ? 1 - j / st : j / st); rows.push(row(r, sg, b[0] * (1 - Math.cos(f)), z - d * b[1] * (1 - Math.sin(f)), Math.cos(f) * (b[1] || 1), d * Math.sin(f) * (b[0] || 1))); } };
    if (b0[0]) edge(b0, z0, -1); else rows.push(row(r, sg, 0, z0, 1, 0));
    if (b1[0]) edge(b1, z1, 1); else rows.push(row(r, sg, 0, z1, 1, 0));
    s.loft(rows, !o.strip);
  };
  const holes = o.holes ?? []; wall(rim, 1); for (const h of holes) wall(h, -1);
  for (const [skip, b, z, d] of [[o.no0, b0, z0, -1], [o.no1, b1, z1, 1]] as const) {
    if (skip || o.strip) continue;
    const pts = (r: Rim[], sg: number) => { const u: THREE.Vector2[] = []; for (const q of r) { const w = new THREE.Vector2(q.p[0] - q.n[0] * b[0] * sg, q.p[1] - q.n[1] * b[0] * sg); if (!u.length || u[u.length - 1]!.distanceTo(w) > 1e-5) u.push(w); } if (u.length > 1 && u[0]!.distanceTo(u[u.length - 1]!) < 1e-5) u.pop(); return u; };
    const C = pts(rim, 1), H = holes.map((h) => pts(h, -1).reverse()), all = [C, ...H].flat(), nn = v3(0, 0, d);
    for (const f of THREE.ShapeUtils.triangulateShape(C, H)) { const [a, e, c] = f.map((i) => ({ p: v3(all[i]!.x, all[i]!.y, z), n: nn })); s.tri(a!, e!, c!); }
  }
  return s.done();
}
/** Turned around Y: the outline goes from the bottom to the top, x = radius. */
function turned(r: Rim[], seg: number): THREE.BufferGeometry {
  return new Skin().loft(r.map((q) => Array.from({ length: seg }, (_, i) => { const a = (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a); return { p: v3(q.p[0] * c, q.p[1], q.p[0] * s), n: v3(q.n[0] * c, q.n[1], q.n[0] * s) }; }))).done();
}
/** Bar along a curve that lies in the XY plane; the thickness may change on the way (k = 0..1). */
function limb(curve: THREE.Curve<THREE.Vector3>, thick: (k: number) => number, steps: number, seg: number): THREE.BufferGeometry {
  const rows: Vx[][] = [];
  for (let i = 0; i <= steps; i++) {
    const k = i / steps, c = curve.getPointAt(k), t = curve.getTangentAt(k), u = v3(-t.y, t.x, 0), w = v3(0, 0, 1), r = thick(k), slope = (thick(Math.min(1, k + 0.01)) - thick(Math.max(0, k - 0.01))) / (0.02 * curve.getLength());
    rows.push(Array.from({ length: seg }, (_, j) => { const a = (j / seg) * TAU, d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)); return { p: c.clone().addScaledVector(d, r), n: d.clone().addScaledVector(t, -slope).normalize() }; }));
  }
  return new Skin().loft(rows).done();
}
/** side view (z to the right, y up) to a solid along X */ const side = (g: THREE.BufferGeometry) => g.rotateY(-Math.PI / 2);
/** plan (x, -z) to a solid that grows upwards */ const plan = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
const box2 = (w: number, d: number, r: number): [number, number, number][] => [[-w / 2, -d / 2, r], [w / 2, -d / 2, r], [w / 2, d / 2, r], [-w / 2, d / 2, r]];

/* ------------------------------------------------------ dumbbells ------------------------------------------------------ */
export type DumbbellSize = 0 | 1 | 2 | 3 | 4;
export const DUMBBELL_COLOR: readonly ColorName[] = ["butter", "apricot", "rose", "sky", "lilac"];
const GRIP = 0.13;
/** per weight: r = widest radius of a head, w = its length, len = whole dumbbell, a = centre to the flat side it lies on */
export const DUMBBELL = [[0.062, 0.07], [0.073, 0.078], [0.084, 0.087], [0.0945, 0.096], [0.105, 0.104]].map(([r, w]) => ({ r: r!, w: w!, len: GRIP + 2 * w!, a: r! / 1.09 }));
const hex = (a: number, round: number, seg: number) => outline(Array.from({ length: 6 }, (_, i) => { const q = (i * TAU) / 6, R = a / Math.cos(TAU / 12); return [Math.cos(q) * R, Math.sin(q) * R, a * round]; }), seg);
type DbGeo = { head: THREE.BufferGeometry; cap: THREE.BufferGeometry; grip: THREE.BufferGeometry };
const dbGeos = new Map<string, DbGeo>();
/** One soft hexagon head (inner face at z = 0), its coloured nose and the grip. `fine` for the hand, coarse for the rack. */
function dumbbellGeos(size: number, fine: boolean): DbGeo {
  const key = `${size}${fine}`; let g = dbGeos.get(key); if (g) return g;
  const { a, w } = DUMBBELL[size]!, seg = fine ? 2 : 1, body = w * 0.66, b = 0.1 * a + 0.004;
  const head = slab(hex(a, 0.42, seg), 0, body, { b0: fine ? [b, b] : [0, 0], b1: [b, b], no1: true }); // the nose hides its end
  const cap = slab(hex(a * 0.86, 0.42, seg), body - 0.001, w, { b1: [b * 1.5, b * 1.2], no0: true });
  const h = GRIP / 2, r = 0.02;
  const prof: Rim[] = fine
    ? [{ p: [0.03, -h], n: [0.7, 0.71] }, { p: [0.0185, -h + 0.007], n: [0.97, 0.24] }, { p: [r + 0.0015, 0], n: [1, 0] }, { p: [0.0185, h - 0.007], n: [0.97, -0.24] }, { p: [0.03, h], n: [0.7, -0.71] }]
    : [{ p: [r, -h], n: [1, 0] }, { p: [r, h], n: [1, 0] }];
  dbGeos.set(key, (g = { head, cap, grip: turned(prof, fine ? 12 : 8) }));
  return g;
}
function addDumbbell(to: THREE.Object3D, size: number, fine: boolean, at: [number, number, number] = [0, 0, 0], tilt = 0) {
  const g = dumbbellGeos(size, fine), o = new THREE.Group(); o.position.set(...at); o.rotation.x = tilt; to.add(o);
  put(o, g.grip, mat("steel", "metal"), { rot: [0, 0, Math.PI / 2] });
  for (const s of [-1, 1]) for (const [q, m] of [[g.head, mat("charcoal", "satin")], [g.cap, mat(DUMBBELL_COLOR[size]!, "satin")]] as const) put(o, q, m, { at: [(s * GRIP) / 2, 0, 0], rot: [0, (s * Math.PI) / 2, 0] });
}
/** Hand prop: origin at the centre of the grip, axis along X. */
export function buildDumbbell(size: DumbbellSize = 1): THREE.Group {
  const g = new THREE.Group(); g.name = `dumbbell-${size}`; addDumbbell(g, size, true);
  return mergeStatic(g);
}

/* -------------------------------------------------------- rack -------------------------------------------------------- */
/** the two shelves: height and depth of the middle of the shelf floor */
const TIERS: readonly V2[] = [[0.585, -0.078], [0.272, 0.1]];
const TILT = 0.32, NEST = 0.014;
/** middle of each column, light to heavy, left to right for whoever stands in front */
const COLUMNS = (() => { const W = 1.86, gap = (W - DUMBBELL.reduce((s, d) => s + d.len, 0)) / (DUMBBELL.length + 1); let x = -W / 2; return DUMBBELL.map((d) => { x += gap + d.len / 2; const c = x; x += d.len / 2; return c; }); })();
/** Ten dumbbells on two sloped shelves: a column per weight, one above the other. */
export function buildDumbbellRack(): Piece {
  const g = new THREE.Group(), shell = mat("porcelain", "satin"), rubber = mat("charcoal", "satin"), steel = mat("steel", "metal");
  // side frames: one closed loop each, leaning like an A
  const loop: [number, number, number][] = [[-0.272, 0.024, 0.055], [0.272, 0.024, 0.055], [-0.03, 0.86, 0.055], [-0.172, 0.86, 0.055]];
  const frame = side(slab(outline(loop, 3), -0.029, 0.029, { b0: [0.011, 0.011], b1: [0.011, 0.011], holes: [outline(inner(loop, 0.07, 0.032), 2)] }));
  const foot = plan(slab(outline(box2(0.074, 0.1, 0.03), 2), 0, 0.032, { b1: [0.008, 0.008], no0: true }));
  for (const s of [-1, 1]) { put(g, frame, shell, { at: [s * 0.962, 0, 0] }); for (const z of [-1, 1]) put(g, foot, rubber, { at: [s * 0.962, 0, z * 0.2] }); }
  put(g, turned([{ p: [0.016, -0.94], n: [1, 0] }, { p: [0.016, 0.94], n: [1, 0] }], 10), steel, { at: [0, 0.13, -0.222], rot: [0, 0, Math.PI / 2] });
  // shelves with a lip in front and behind
  const tray = side(slab(outline([[-0.146, -0.024, 0.035], [0.146, -0.024, 0.035], [0.15, 0.05, 0.011], [0.127, 0.05, 0.011], [0.12, 0, 0.018], [-0.12, 0, 0.018], [-0.127, 0.066, 0.011], [-0.15, 0.066, 0.011]], 2), -0.94, 0.94));
  const pairs = DUMBBELL.map((_, i) => { const p = new THREE.Group(); p.name = `mv-pair-${i}`; g.add(p); return p; });
  for (const [y, z] of TIERS) {
    const t = new THREE.Group(); t.position.set(0, y, z); t.rotation.x = TILT; g.add(t); put(t, tray, shell);
    DUMBBELL.forEach((d, i) => {
      // a rubber saddle between the lips; its groove follows the lower three sides of this weight's hexagon
      const a = d.a + 0.002, x0 = a * 0.577, h = 0.043, x1 = x0 + (h - NEST) * 0.577, c0 = COLUMNS[i]!;
      const edge = (s: number) => { const n = DUMBBELL[i + s]; return n ? (c0 + (s * d.len) / 2 + COLUMNS[i + s]! - (s * n.len) / 2) / 2 : s * 0.931; };
      const saddle = side(slab(outline([[0.123, h, 0], [x1, h, 0.009], [x0, NEST, 0], [-x0, NEST, 0], [-x1, h, 0.009], [-0.123, h, 0]], 1, false), -edge(1), -edge(-1), { b0: [0.006, 0.006], b1: [0.006, 0.006], strip: true }));
      put(t, saddle, mat("denim", "satin"), { shadow: false });
      const c = v3(c0, NEST + d.a, 0).applyEuler(t.rotation).add(t.position);
      addDumbbell(pairs[i]!, i, false, [c.x, c.y, c.z], TILT);
    });
  }
  pairs.forEach(mergeStatic);
  return piece("dumbbell-rack", mergeStatic(g), {
    label: "啞鈴區", footprint: [2, 0.56], height: 0.86,
    anchors: [
      { name: "use-left", at: [0.62, 0, 1], facing: 0, pose: "stand", approach: [0.98, 1] },
      { name: "use-right", at: [-0.62, 0, 1], facing: 0, pose: "stand", approach: [-0.98, 1] },
      { name: "pick", at: [0, 0, 0.62], facing: Math.PI, pose: "stand", approach: [0, 0.75] },
    ],
  });
}
/** Hides pair i while characters hold it, and puts it back. */
export function takePair(rack: Piece, i: number, taken: boolean): void { const p = rack.getObjectByName(`mv-pair-${i}`); if (p) p.visible = !taken; }

/* -------------------------------------------------------- bench ------------------------------------------------------- */
/** tapered bar seen from the side, from a to b, as an outline */
function bar(a: V2, b: V2, ra: number, rb: number): [number, number, number][] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u: V2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], w: V2 = [-u[1], u[0]];
  const at = (p: V2, r: number, e: number, s: number): [number, number, number] => [p[0] + u[0] * r * e + w[0] * r * s, p[1] + u[1] * r * e + w[1] * r * s, r * 0.97];
  return [at(a, ra, -1, -1), at(b, rb, 1, -1), at(b, rb, 1, 1), at(a, ra, -1, 1)];
}
/** A thick cushion with piping on a dark board; lies in the XZ plane, underside at y = 0, `far` = width at the -Z end. */
function pad(to: THREE.Object3D, near: number, far: number, len: number, accent: ColorName) {
  const c = (g: number, r: number): [number, number, number][] => [[-near / 2 - g, -len / 2 - g, r], [near / 2 + g, -len / 2 - g, r], [far / 2 + g, len / 2 + g, r], [-far / 2 - g, len / 2 + g, r]];
  put(to, plan(slab(outline(c(-0.022, 0.05), 2), 0, 0.02, { no1: true })), mat("charcoal", "satin"));
  put(to, plan(slab(outline(c(0.004, 0.066), 4), 0.018, 0.034, { b1: [0.007, 0.007], no1: true })), mat("porcelain", "satin"));
  put(to, plan(slab(outline(c(0, 0.062), 4), 0.028, 0.105, { b1: [0.045, 0.042], steps: 2, no0: true })), mat(accent, "satin"));
}
const BENCH = { back: 52 * (Math.PI / 180), hinge: [0.012, 0.272] as V2 };
/** Training bench with the backrest up. Sit on the front half and look towards +Z. */
export function buildBench(accent: ColorName = "apricot"): Piece {
  const g = new THREE.Group(), shell = mat("porcelain", "satin"), rubber = mat("charcoal", "satin"), steel = mat("steel", "metal"), [hz, hy] = BENCH.hinge;
  const solid = (c: [number, number, number][], half: number, seg = 2) => side(slab(outline(c, seg), -half, half, { b0: [0.012, 0.012], b1: [0.012, 0.012] }));
  // frame: one long tapered leg to the wheels, a short one in front
  put(g, solid(bar([-0.43, 0.085], [0.3, 0.232], 0.03, 0.04), 0.036), shell);
  put(g, solid(bar([0.315, 0.05], [0.24, 0.225], 0.03, 0.036), 0.034), shell);
  // front foot and wheels
  put(g, plan(slab(outline(box2(0.36, 0.08, 0.036), 2), 0.02, 0.066, { b0: [0.012, 0.012], b1: [0.018, 0.018] })), shell, { at: [0, 0, 0.318] });
  for (const s of [-1, 1]) {
    put(g, plan(slab(outline(box2(0.08, 0.07, 0.03), 2), 0, 0.03, { no0: true, no1: true })), rubber, { at: [s * 0.14, 0, 0.318] });
    const wheel = turned(outline([[0, -0.027, 0], [0.068, -0.027, 0.022], [0.068, 0.027, 0.022], [0, 0.027, 0]], 2, false), 15), hub = turned(outline([[0.034, 0, 0], [0.034, 0.012, 0.006], [0, 0.012, 0]], 1, false), 9);
    put(g, wheel, rubber, { at: [s * 0.155, 0.066, -0.45], rot: [0, 0, Math.PI / 2] }); put(g, hub, shell, { at: [s * 0.178, 0.066, -0.45], rot: [0, 0, -s * Math.PI / 2] });
  }
  put(g, turned([{ p: [0.018, -0.15], n: [1, 0] }, { p: [0.018, 0.15], n: [1, 0] }], 10), steel, { at: [0, 0.066, -0.45], rot: [0, 0, Math.PI / 2] });
  // cushions
  const seat = new THREE.Group(); seat.position.set(0, hy, 0.25); seat.rotation.x = -0.05; g.add(seat); pad(seat, 0.27, 0.3, 0.38, accent);
  const back = new THREE.Group(); back.position.set(0, hy + 0.02, hz); back.rotation.x = BENCH.back; g.add(back);
  const rest = new THREE.Group(); rest.position.set(0, 0, -0.35); back.add(rest); pad(rest, 0.3, 0.33, 0.66, accent);
  put(back, plan(slab(outline(box2(0.09, 0.5, 0.03), 2), -0.03, 0.002, { b0: [0.01, 0.01] })), shell, { at: [0, 0, -0.3] });
  // strut that holds the backrest
  const strut = new THREE.LineCurve3(v3(-0.33, 0.115, 0), v3(hz - 0.4 * Math.cos(BENCH.back) - 0.01, hy + 0.4 * Math.sin(BENCH.back), 0));
  put(g, side(limb(strut, () => 0.019, 1, 9)), steel);
  put(g, turned(outline([[0, -0.07, 0], [0.034, -0.07, 0.01], [0.034, 0.07, 0.01], [0, 0.07, 0]], 1, false), 9), rubber, { at: [0, hy + 0.012, hz + 0.03], rot: [0, 0, Math.PI / 2] });
  return piece("bench", mergeStatic(g), {
    footprint: [0.5, 1.06], height: 0.88,
    anchors: [{ name: "seat", at: [0, 0.375, 0.2], facing: 0, pose: "sit", approach: [0, 0.95] }],
  });
}

/* ----------------------------------------------------- kettlebells ---------------------------------------------------- */
/** Three kettlebells in rising size on a low wooden tray. */
export function buildKettlebells(): Piece {
  const g = new THREE.Group(), iron = mat("charcoal", "satin");
  put(g, plan(slab(outline(box2(0.9, 0.29, 0.1), 3), 0, 0.02, { no0: true, no1: true })), iron);
  put(g, plan(slab(outline(box2(0.95, 0.34, 0.12), 4), 0.014, 0.06, { b0: [0.012, 0.012], b1: [0.018, 0.018], no0: true })), mat("oak", "satin"));
  ([[-0.315, 0.082, "sky", 16], [-0.045, 0.099, "apricot", 16], [0.272, 0.117, "denim", 18]] as const).forEach(([x, r, color, seg], i) => {
    const k = new THREE.Group(); k.position.set(x, 0.06, 0); k.rotation.y = [0.3, 0.12, 0.22][i]!; g.add(k);
    const cy = r * 0.84, arc = (from: number, to: number, n: number): Rim[] => Array.from({ length: n + 1 }, (_, j) => { const q = ((from + ((to - from) * j) / n) * Math.PI) / 180; return { p: [Math.cos(q) * r, cy + Math.sin(q) * r], n: [Math.cos(q), Math.sin(q)] }; });
    put(k, turned([{ p: [r * 0.5, 0], n: [0.5, -0.86] }, ...arc(-52, -20, 1)], seg), iron);
    put(k, turned(arc(-20, 14, 2), seg), mat(color, "satin"));
    put(k, turned(arc(14, 90, 3), seg), iron);
    const top = cy + r * 0.72, H = r * 0.62 + 0.036, w = r * 0.62;
    const loop = new THREE.CatmullRomCurve3([v3(-w * 0.72, top - r * 0.2, 0), v3(-w * 0.98, top + H * 0.42, 0), v3(-w * 0.82, top + H * 0.86, 0), v3(-w * 0.36, top + H, 0), v3(w * 0.36, top + H, 0), v3(w * 0.82, top + H * 0.86, 0), v3(w * 0.98, top + H * 0.42, 0), v3(w * 0.72, top - r * 0.2, 0)], false, "centripetal");
    put(k, limb(loop, (q) => { const e = Math.min(q, 1 - q); return 0.0185 + r * 0.04 + r * 0.2 * Math.pow(Math.max(0, 1 - e / 0.24), 2); }, 14, 8), iron);
  });
  return piece("kettlebells", mergeStatic(g), { footprint: [0.95, 0.34], height: 0.38, anchors: [{ name: "pick", at: [0, 0, 0.55], facing: Math.PI, pose: "stand", approach: [0, 0.6] }] });
}

/* ----------------------------------------------------- weight plates --------------------------------------------------- */
/** Weight plates standing in a low rack, big ones behind, so that from the front they nest like a target. */
export function buildPlateTree(): Piece {
  const g = new THREE.Group(), rubber = mat("charcoal", "satin");
  put(g, plan(slab(outline(box2(0.4, 0.38, 0.08), 3), 0, 0.02, { no0: true, no1: true })), rubber);
  put(g, plan(slab(outline(box2(0.46, 0.44, 0.11), 4), 0.014, 0.06, { b0: [0.012, 0.012], b1: [0.018, 0.018], no0: true })), mat("porcelain", "satin"));
  put(g, plan(slab(outline(box2(0.13, 0.36, 0.05), 3), 0.05, 0.1, { b1: [0.018, 0.018], no0: true })), rubber); // the block with the slots
  ([[0.225, -0.118, "denim", 26], [0.17, -0.005, "apricot", 24], [0.12, 0.1, "butter", 20]] as const).forEach(([r, z, color, seg]) => {
    const p = new THREE.Group(); p.position.set(0, 0.076 + r, z); p.rotation.x = Math.PI / 2 - 0.12; g.add(p);
    const t = 0.027, m = mat(color, "satin");
    put(p, turned(outline([[0.03, -t, 0], [r, -t, 0.014], [r, t, 0.014], [r * 0.76, t, 0]], 1, false), seg), m);
    put(p, turned([{ p: [r * 0.76, t], n: [-0.8, 0.6] }, { p: [r * 0.68, t - 0.013], n: [-0.6, 0.8] }], seg), m);
    put(p, turned([{ p: [r * 0.68, t - 0.013], n: [0, 1] }, { p: [0.03, t - 0.013], n: [0, 1] }], seg), m);
    put(p, turned(outline([[0.038, t - 0.014, 0], [0.038, t + 0.004, 0.006], [0.022, t + 0.004, 0], [0.022, -t, 0]], 1, false), 10), mat("steel", "metal"));
  });
  return piece("plate-tree", mergeStatic(g), { footprint: [0.5, 0.45], height: 0.53, anchors: [{ name: "pick", at: [0, 0, 0.6], facing: Math.PI, pose: "stand", approach: [0, 0.65] }] });
}
