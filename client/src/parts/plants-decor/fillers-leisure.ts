/* Two long pieces for the leisure room wall: they pull single things together into one arranged group.
   buildLowUnit(width = 2.6)   low run of cabinets, 1.8 to 3.4 wide, 0.42 deep, top at LOW_UNIT_TOP: fluted round ends, cream
                       pillow-front drawers, one or two open bays. A wider unit gets more bays, not wider ones.
                       On top: radio, books, vase from decor.ts. animate(k, t) = the radio plays (dial glows, needle wanders).
   buildShowStage(width = 3.6, depth = 1.5, carpet = "sage")   low platform with a flat top at STAGE_TOP and three soft arches behind.
                       Things for sale stand on it: put them at y = STAGE_TOP. animate(k, t) = the two lamp shades glow,
                       the tag sways a little with t. userData.lampMaterial, userData.lampAt = two points for a warm light. */
import * as THREE from "three";
import { C, mat, mergeStatic, piece, put, type Piece } from "../shared/kit";
import { buildBookStack, buildRadio, buildVase } from "./decor";
import { archPts, coils, form, geom, loft, PI, post, reeds, TAU, turned } from "./fillers-kit";
import { atRest, clamp01, tube, type P2, type P3 } from "./soft";

/** Height of the low unit's top, and of the show stage's floor: other pieces stand at this y. */
export const LOW_UNIT_TOP = 0.5, STAGE_TOP = 0.07;

const oak = () => mat("oak", "satin"), cream = () => mat("cream", "satin");
type Obj = THREE.Object3D;
/** Outline from above: large round corners in front (+Z), small ones at the wall; `i` draws it in all round. */
const plan = (w: number, d: number, rf: number, rb: number, i = 0, k = 5): P2[] => {
  const x = w / 2 - i, z = d / 2 - i, f = Math.max(0.002, rf - i), b = Math.max(0.002, rb - i), out: P2[] = [];
  ([[x - f, z - f, f, 0, k], [-x + f, z - f, f, 1, k], [-x + b, -z + b, b, 2, 2], [x - b, -z + b, b, 3, 2]] as const).forEach(([cx, cz, r, q, n]) => {
    for (let j = 0; j <= n; j++) { const a = (q + j / n) * PI / 2; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  });
  return out;
};
/** Body with that outline, from rows [inset, y]. */
const slabOf = (w: number, d: number, rf: number, rb: number, rows: P2[], cap: [boolean, boolean], deg = 60, k = 5) => loft(rows.map(([i, y]) => plan(w, d, rf, rb, i, k).map(([x, z]) => [x, y, z] as P3)), cap, deg);
/** One flat quad, seen from the side its corners run anti-clockwise. */
const quad = (a: P3, b: P3, c: P3, d: P3) => geom([...a, ...b, ...c, ...a, ...c, ...d]);

/* What stands in a bay is only seen from the front: leave out the triangles that never show.
   Not for things that throw a shadow (three.js draws the shadow from the far side). */
const eyes = (az: number[], el: number[]) => az.flatMap((a) => el.map((e) => { const A = a * PI / 180, E = e * PI / 180; return new THREE.Vector3(Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E)); }));
function keep(g0: THREE.BufferGeometry, test: (c: THREE.Vector3, n: THREE.Vector3) => boolean): THREE.BufferGeometry {
  const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position!, q = g.attributes.normal!, pos: number[] = [], nor: number[] = [], [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(), m = a.clone().add(b).add(c).divideScalar(3);
    if (test(m, n)) for (let j = i; j < i + 3; j++) { pos.push(p.getX(j), p.getY(j), p.getZ(j)); nor.push(q.getX(j), q.getY(j), q.getZ(j)); }
  }
  return geom(pos, nor);
}
/** Inside an open bay: the board above hides everything a steep look from above would show. */
const INTO_BAY = eyes([-55, 0, 55], [5, 50]);
const seen = (g: THREE.BufferGeometry) => keep(g, (_c, n) => INTO_BAY.some((e) => e.dot(n) > 0.08));
/** Put a finished small piece on something, in our colours: swap = material name -> material, or null to leave that part away; `trim` may thin out a mesh. */
function borrow(parent: Obj, p: Piece, at: P3, ry: number, swap: Record<string, THREE.Material | null>, trim?: (name: string, g: THREE.BufferGeometry) => THREE.BufferGeometry): Piece {
  p.position.set(...at); p.rotation.y = ry; parent.add(p);
  const all: THREE.Mesh[] = []; p.traverse((o) => { if (o instanceof THREE.Mesh) all.push(o); });
  for (const o of all) { const n = (o.material as THREE.Material).name, s = swap[n]; if (s === null) { o.removeFromParent(); continue; } if (trim) o.geometry = trim(n, o.geometry); if (s) o.material = s; }
  return p;
}

/* ------------------------------------------------------------------ low unit */
/** Half-round staves standing side by side along a line seen from above: pts = [x, z], outside to the right of the direction. */
function staves(line: (s: number) => { x: number; z: number; nx: number; nz: number }, len: number, n: number, y0: number, y1: number, depth: number, per = 2): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j <= per; j++) {
    const a = PI * (0.06 + (0.88 * j) / per), q = line(((i + 0.5 - Math.cos(a) / 2) / n) * len), h = Math.sin(a) * depth, tx = -q.nz, tz = q.nx, c = -Math.cos(a) * 0.9, s = Math.sin(a); // t = along the line
    for (const y of [y0, y1]) { pos.push(q.x + q.nx * h, y, q.z + q.nz * h); nor.push(tx * c + q.nx * s, 0, tz * c + q.nz * s); }
    if (j < per) { const b = (i * (per + 1) + j) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  return geom(pos, nor, idx);
}
/** Book standing upright, spine to +Z, on y = 0: what shows of it, 14 triangles. */
function upright(g: Obj, x: number, y: number, z: number, w: number, h: number, d: number, m: THREE.Material, tilt = 0) {
  const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.z = tilt; g.add(b);
  const l: P2[] = [[-w / 2, -d / 2], [-w / 2, d / 2 - 0.007], [-w * 0.3, d / 2], [w * 0.3, d / 2], [w / 2, d / 2 - 0.007], [w / 2, -d / 2]], pos: number[] = [];
  for (let i = 0; i < 5; i++) { const [p, q] = [l[i]!, l[i + 1]!], a: P3 = [p[0], 0, p[1]], e: P3 = [q[0], 0, q[1]], A: P3 = [p[0], h, p[1]], E: P3 = [q[0], h, q[1]]; pos.push(...a, ...e, ...E, ...a, ...E, ...A); }
  put(b, geom(pos), m, { shadow: false }); put(b, quad([-w / 2, h - 0.004, d / 2 - 0.008], [w / 2, h - 0.004, d / 2 - 0.008], [w / 2, h - 0.004, -d / 2], [-w / 2, h - 0.004, -d / 2]), cream(), { shadow: false });
}
/** Pillow front in 48 triangles: one bevelled strip whose shading rolls over like a full curve. Back plane at z = 0. */
function pillowFront(w: number, h: number, r: number, z: number, soft = 0.034, k = 3): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], m = 4 * (k + 1);
  for (const [i, zz, t] of [[0, 0, 1.25], [soft, z, 0.1]] as const) for (let q = 0; q < 4; q++) for (let j = 0; j <= k; j++) {
    const a = (q + j / k) * PI / 2, c = Math.cos(a), s = Math.sin(a), sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1, R = i ? r * 0.72 : r;
    pos.push(sx * (w / 2 - i - R) + c * R, sy * (h / 2 - i - R) + s * R, zz); nor.push(c * Math.sin(t), s * Math.sin(t), Math.cos(t));
  }
  pos.push(0, 0, z + 0.002); nor.push(0, 0, 1);
  for (let j = 0; j < m; j++) { const n = (j + 1) % m; idx.push(j, n, m + j, n, m + n, m + j, m + j, m + n, 2 * m); }
  return geom(pos, nor, idx);
}
/** Small round knob, 24 triangles, shaded as a ball. */
function ball(r: number): THREE.BufferGeometry {
  const g = turned([[r, 0], [r * 0.68, r * 1.1]], 8, [false, true], 100).clone().rotateX(PI / 2), p = g.attributes.position!, q = g.attributes.normal!, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.z -= r * 0.15; v.normalize(); q.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
export function buildLowUnit(width = 2.6): Piece {
  const g = new THREE.Group(), W = Math.min(3.4, Math.max(1.8, width)), D = 0.42, H = LOW_UNIT_TOP, R = 0.2, wood = oak(), pale = cream(), brass = mat("brass", "metal"), sage = mat("sage", "satin"), blush = mat("blush", "satin");
  const yb = 0.12, y0 = yb + 0.028, y1 = H - 0.032, h = y1 - y0, zf = 0.163, zb = -D / 2 + 0.012;
  // top and bottom board, legs
  put(g, slabOf(W, D, R, 0.03, [[0.004, y1], [0, y1 + 0.007], [0, H - 0.011], [0.011, H]], [true, true]), wood);
  put(g, slabOf(W, D, R, 0.03, [[0.02, yb], [0.011, yb + 0.008], [0.012, y0]], [true, true]), wood);
  for (const x of W > 2.3 ? [-1, 0, 1] : [-1, 1]) for (const z of x ? [-1, 1] : [1]) put(g, post(yb + 0.004, 0.027, 0.016, x * 0.03, z * 0.018, 7), wood, { at: [x * (W / 2 - 0.21), 0, z * 0.12] });
  // round ends in staves, and the back that nobody sees but that throws the shadow
  const r = R - 0.024, arc = r * PI / 2, side = R - 0.024 + (D / 2 - R) * 2 - 0.0, len = arc + side;
  for (const s of [-1, 1]) {
    const st = staves((u) => { // from the wall round to the front on the right, mirrored on the left
      const q = s > 0 ? len - u : u; if (q > arc) return { x: s * (W / 2 - 0.024), z: D / 2 - R - (q - arc), nx: s, nz: 0 };
      const a = q / r; return { x: s * (W / 2 - R + Math.sin(a) * r), z: D / 2 - R + Math.cos(a) * r, nx: s * Math.sin(a), nz: Math.cos(a) };
    }, len, 12, y0 - 0.003, y1 + 0.003, 0.0125);
    put(g, st, wood);
  }
  put(g, quad([W / 2 - 0.02, y0, zb], [-W / 2 + 0.02, y0, zb], [-W / 2 + 0.02, y1, zb], [W / 2 - 0.02, y1, zb]), wood);
  // bays
  const X = W / 2 - R, n = Math.max(3, Math.round((2 * X) / 0.53)), bw = (2 * X) / n, open = n === 3 ? [1] : n === 4 ? [1, 2] : [1, n - 2], gap = 0.011, fw = bw - 0.026 - gap, fh = (h - 3 * gap + 0.002) / 2;
  const front = pillowFront(fw, fh, 0.034, 0.028, 0.034, n > 5 ? 2 : 3), deep = pillowFront(fw, 2 * fh + gap, 0.04, 0.028), stile = reeds(0.026, h + 0.006, 1, 0.019, 3), stud = ball(0.0145);
  for (let i = 0; i <= n; i++) put(g, stile, wood, { at: [-X + i * bw, y0 - 0.003, zf] });
  for (let i = 0; i < n; i++) {
    const x = -X + (i + 0.5) * bw, a = x - bw / 2 + 0.01, b = x + bw / 2 - 0.01;
    if (!open.includes(i)) {
      put(g, quad([a, y0, zf], [b, y0, zf], [b, y1, zf], [a, y1, zf]), wood, { shadow: false });
      const two = i === 0 || i === n - 1, ym = (y0 + y1) / 2; // two drawers at the ends, one deep one in the middle
      for (const s of two ? [-1, 1] : [0]) { const y = ym + s * (fh + gap) / 2; put(g, two ? front : deep, pale, { at: [x, y, zf] }); put(g, stud, brass, { at: [x, y + (two ? 0 : fh * 0.42), zf + 0.028], shadow: false }); }
      continue;
    }
    // open bay: cream back, oak sides
    put(g, quad([a, y0, zb + 0.01], [b, y0, zb + 0.01], [b, y1, zb + 0.01], [a, y1, zb + 0.01]), pale, { shadow: false });
    put(g, quad([a, y0, zf], [a, y0, zb], [a, y1, zb], [a, y1, zf]), wood, { shadow: false }); put(g, quad([b, y0, zb], [b, y0, zf], [b, y1, zf], [b, y1, zb]), wood, { shadow: false });
    if (i === open[0]) { // woven basket with a cloth lining and a folded blanket
      const w = Math.min(0.37, bw - 0.12), d = 0.27, z = -0.012;
      put(g, seen(coils(w, d, 0.085, 0.165, n > 5 ? 3 : 4, 0.024, 2, 0.016, false)), wood, { at: [x, y0, z], shadow: false });
      put(g, seen(form(w + 0.014, d + 0.014, 0.09, [[0.002, 0.146], [0, 0.182], [0.016, 0.196], [0.036, 0.186]], 2, [false, false], 80)), sage, { at: [x, y0, z], shadow: false });
      put(g, seen(form(w - 0.056, d - 0.056, 0.055, [[0, 0.186], [0.03, 0.218]], 2, [false, true], 80)), blush, { at: [x, y0, z], shadow: false });
    } else { // a few books, one leaning, the rest of the bay stays free
      let e = a + 0.018; ([[0.044, 0.235, 0.2, sage], [0.034, 0.215, 0.18, blush], [0.05, 0.245, 0.21, pale], [0.036, 0.22, 0.19, sage]] as const).forEach(([w, bh, d, m]) => { upright(g, e + w / 2, y0, 0.02 - (0.21 - d) / 2, w, bh, d, m); e += w + 0.0025; });
      upright(g, e + 0.052, y0 + 0.004, 0.01, 0.036, 0.22, 0.19, blush, 0.26);
    }
  }
  // on top, with room between: radio, books, vase
  // (left out: the radio's feet and what faces the wall, the glasses and the two upper books, two of the four twigs)
  const radio = borrow(g, buildRadio("sage"), [-W * 0.235, H - 0.0155, -0.015], 0.1, { "charcoal|matte": wood }, (m, q) => keep(q, (c, v) => (m === "brass|metal" ? c.y > 0.0225 && c.y < 0.399 && (v.z > 0.05 || v.y > 0.35) : m === "sage|satin" ? (c.z > 0.048 ? v.z > -0.05 : c.z > -0.05) : m === "charcoal|matte" ? n < 5 || c.x < 0 : true)));
  borrow(g, buildBookStack(), [W * 0.105, H, 0], 0.5, { "denim|fabric": sage, "blush|fabric": blush, "butter|fabric": pale, "charcoal|satin": null }, (m, q) => keep(q, (c, v) => c.y < 0.1125 && v.y > -0.9 && !(m === "denim|fabric" && c.y > 0.0425)));
  const twig = (c: THREE.Vector3, a: number) => Math.abs(((Math.atan2(c.x, c.z) + TAU) % TAU) - a) < 0.7, thin = n > 5 ? 0.3 : 0;
  borrow(g, buildVase("eucalyptus", "cream"), [W * 0.33, H, -0.02], 0.2, { "honey|matte": wood, "sage|matte": sage }, (m, q) => keep(q, (c, v) => (m === "cream|satin" ? v.y > -0.95 : twig(c, 0.5) || (twig(c, 5.3) && (m === "honey|matte" || c.y > thin)))));
  mergeStatic(g);
  return atRest(piece("lowUnit", g, { footprint: [W, D], height: H + 0.63, anchors: [] }, (k, t) => radio.userData.animate?.(k, t)));
}

/* ------------------------------------------------------------------ show stage */
/** Upholstered arch standing on y = 0, its back at z = 0, 0.07 deep: a border and a padded field; `channels` sews the field into so many upright rolls. */
function archPad(g: Obj, w: number, h: number, at: P3, field: THREE.Material, edge: THREE.Material, b: number, n = 18, channels = 0) {
  const ring = (i: number, z: number) => archPts(w - 2 * i, h - i, w / 2 - i, n).map((v) => [v.x, v.y, z] as P3);
  put(g, loft([ring(0.008, 0), ring(0, 0.01), ring(0, 0.044), ring(0.011, 0.055), ring(b, 0.055), ring(b + 0.007, channels ? 0.03 : 0.047)], [true, false], 50), edge, { at });
  if (!channels) { put(g, loft([ring(b + 0.007, 0.047), ring(b + 0.014, 0.057), ring(b + 0.04, 0.066), ring(b + 0.09, 0.07)], [false, true], 60), field, { at }); return; }
  const R = w / 2 - b; put(g, reeds(2 * R, (x) => h - w / 2 + Math.sqrt(Math.max(0, R * R - x * x)), channels, 0.022, 5), field, { at: [at[0], at[1], at[2] + 0.034] });
}
export function buildShowStage(width = 3.6, depth = 1.5, carpet: "sage" | "blush" = "sage"): Piece {
  const g = new THREE.Group(), T = STAGE_TOP, W = width, D = depth, wood = oak(), brass = mat("brass", "metal"), sage = mat("sage", "fabric"), blush = mat("blush", "fabric"), pale = mat("cream", "fabric"), rf = 0.34, rb = 0.07;
  // platform: oak rim, a fine joint, flat carpet with one inlaid line
  put(g, slabOf(W, D, rf, rb, [[0.01, 0], [0, 0.01], [0, T - 0.018], [0.016, T], [0.05, T], [0.054, T - 0.008]], [false, false], 60, 8), wood);
  put(g, slabOf(W, D, rf, rb, [[0.054, T - 0.008], [0.058, T - 0.002], [0.066, T]], [false, true], 60, 8), carpet === "sage" ? sage : blush);
  put(g, slabOf(W, D, rf, rb, [[0.15, T + 0.0008], [0.168, T + 0.0008]], [false, false], 60, 8), pale, { shadow: false });
  // three arches: the tall one behind frames the middle, the lower two stand in front of its edges
  const zw = -D / 2 + 0.004, mw = Math.min(1.62, W * 0.43), sw = Math.min(1.2, W * 0.315), sx = W / 2 - 0.07 - sw / 2, hs = [1.42, 1.2] as const;
  archPad(g, mw, 1.75 - T, [0, T, zw], pale, wood, 0.034, 22, 9);
  archPad(g, sw, hs[0] - T, [-sx, T, zw + 0.071], sage, sage, 0.055);
  archPad(g, sw, hs[1] - T, [sx, T, zw + 0.071], blush, blush, 0.055);
  // picture lamps at the crown of the two lower arches
  const lamp = new THREE.MeshStandardMaterial({ color: C.cream, emissive: C.glowWarm, emissiveIntensity: 0, roughness: 0.6 }); lamp.name = "stage-lamp";
  const off = new THREE.Color(C.cream), on = new THREE.Color(C.butter), lampAt: P3[] = [];
  hs.forEach((h, i) => {
    const o = new THREE.Group(); o.position.set(i ? sx : -sx, h - 0.075, zw + 0.071 + 0.056); g.add(o);
    put(o, turned([[0.03, 0], [0.026, 0.011]], 12, [false, true], 60).clone().rotateX(PI / 2), brass);
    put(o, tube([[0, 0, 0.008], [0, 0.03, 0.045], [0, 0.092, 0.075], [0, 0.122, 0.125], [0, 0.085, 0.158]], 0.0075, { seg: 10, radial: 5 }), brass);
    // shade: a half-round bar, open side down, with brass ends
    const half = (x: number, k: number) => Array.from({ length: 9 }, (_, j) => { const a = PI * (j / 8); return [x, Math.sin(a) * 0.046 * k - 0.004, Math.cos(a) * 0.04 * k] as P3; }), sh = new THREE.Group(); sh.position.set(0, 0.044, 0.165); sh.rotation.x = -0.28; o.add(sh);
    put(sh, loft([half(-0.135, 1), half(0.135, 1)], [false, false], 60), lamp); put(sh, quad([-0.135, -0.003, -0.04], [0.135, -0.003, -0.04], [0.135, -0.003, 0.04], [-0.135, -0.003, 0.04]), lamp, { shadow: false });
    for (const s of [-1, 1]) put(sh, loft([half(s * 0.13, 1.08), half(s * 0.146, 1.08), half(s * 0.151, 0.9)], [false, true], 50), brass);
    lampAt.push([o.position.x, h - 0.06, o.position.z + 0.17]);
  });
  // blank round price tag on a pin, over the middle
  const tag = new THREE.Group(), ty = 1.75 - 0.13; tag.name = "mv-tag"; tag.position.set(0, ty, zw + 0.076); g.add(tag);
  const seg = 40, cy = -0.185, scallop = (k: number, z: number) => Array.from({ length: seg }, (_, i) => { const a = (i / seg) * TAU, q = 0.138 * k * (0.89 + 0.11 * Math.pow(Math.abs(Math.sin(a * 5)), 0.6)); return [Math.sin(a) * q, cy + Math.cos(a) * q, z] as P3; });
  put(tag, loft([scallop(1, 0), scallop(1, 0.012), scallop(0.93, 0.018)], [true, true], 50), blush);
  put(tag, new THREE.RingGeometry(0.084, 0.093, 28), pale, { at: [0, cy, 0.0188], shadow: false });
  put(tag, turned([[0.013, 0.018], [0.0085, 0.021]], 10, [false, true], 60).clone().rotateX(PI / 2), brass, { at: [0, cy + 0.106, 0], shadow: false });
  put(tag, tube([[0, 0.002, 0.004], [-0.018, -0.03, 0.012], [-0.006, -0.079, 0.022], [0.006, -0.079, 0.022], [0.018, -0.03, 0.012]], 0.0028, { seg: 12, radial: 3, closed: true }), brass, { shadow: false });
  mergeStatic(tag);
  put(g, turned([[0.012, 0], [0.012, 0.014], [0.006, 0.02]], 8, [false, true], 80).clone().rotateX(PI / 2), brass, { at: [0, ty, zw + 0.068], shadow: false });
  mergeStatic(g);
  const p = piece("showStage", g, { footprint: [W, D], height: 1.75, anchors: [] }, (k, t) => { const q = clamp01(k); lamp.emissiveIntensity = 0.95 * q; lamp.color.lerpColors(off, on, q); tag.rotation.z = Math.sin(t * 0.9) * 0.05 + Math.sin(t * 0.37) * 0.025; });
  Object.assign(p.userData as Record<string, unknown>, { lampMaterial: lamp, lampAt });
  return atRest(p);
}
