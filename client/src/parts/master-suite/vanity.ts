/* Washing corner of the master bathroom: double vanity, mirror, storage cabinet, towel rack, bath mat, slippers.
   小團 = left (x < 0, denim / sky), 小鼠 = right (x > 0, rose / blush). */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { C, cyl, lathe, mat, mergeStatic, piece, put, rbox, sph } from "../shared/kit";
import type { Anchor, ColorName, Finish, Piece } from "../shared/kit";
import { loft, pipe, roundRect, slab, squircle, trim } from "./shapes";
import type { Outline } from "./shapes";

type P3 = [number, number, number];
const TAU = Math.PI * 2;
const sat = (k: number) => Math.min(1, Math.max(0, k));
const smooth = (k: number) => { k = sat(k); return k * k * (3 - 2 * k); };
const fract = (v: number) => v - Math.floor(v);

/* ---- helpers ---- */

const store = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  let g = store.get(k);
  if (!g) store.set(k, (g = make()));
  return g;
};

/** White material that takes its colour from the vertices: many small coloured things in one draw call. */
const paints = new Map<Finish, THREE.MeshStandardMaterial>();
function paintMat(f: Finish): THREE.MeshStandardMaterial {
  let m = paints.get(f);
  if (!m) {
    m = mat("porcelain", f).clone();
    m.color.set("#ffffff"); m.vertexColors = true; m.name = `paint|${f}`;
    paints.set(f, m);
  }
  return m;
}
/** Bakes a group of palette-coloured meshes into one mesh. Name it "mv-…" so the root's mergeStatic leaves it alone. */
function paint(name: string, src: THREE.Group, finish: Finish = "satin"): THREE.Mesh {
  src.updateMatrixWorld(true);
  const inv = src.matrixWorld.clone().invert(), gs: THREE.BufferGeometry[] = [];
  src.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(inv.clone().multiply(o.matrixWorld));
    const n = g.getAttribute("position").count, c = (o.material as THREE.MeshStandardMaterial).color;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    if (!g.getAttribute("color")) {
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
      g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    }
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv", "color"].includes(k)) g.deleteAttribute(k);
    g.morphAttributes = {}; g.clearGroups(); gs.push(g);
  });
  const mesh = new THREE.Mesh(mergeGeometries(gs, false)!, paintMat(finish));
  mesh.name = name; mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Rounded rectangle in plan with its own radius per corner: front right, front left, back left, back right. */
function rr4(w: number, d: number, r: [number, number, number, number], seg = 5, small = 2): Outline {
  const pts: [number, number][] = [], nor: [number, number][] = [], s: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  s.forEach(([sx, sz], q) => {
    const R = r[q]!, cx = sx * (w / 2 - R), cz = sz * (d / 2 - R), n = R > 0.05 ? seg : small;
    for (let j = 0; j <= n; j++) { const a = (q + j / n) * (Math.PI / 2); pts.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]); nor.push([Math.cos(a), Math.sin(a)]); }
  });
  return { pts, nor, key: `r4${[w, d, r, seg, small]}` };
}
const box = (w: number, h: number, d: number) => memo(`bx${[w, h, d]}`, () => new THREE.BoxGeometry(w, h, d));
/** Outline for a thing that stands in the XY plane, from points counter-clockwise as seen from +Z. */
function standing(xy: [number, number][], key: string): Outline {
  const p = [...xy].reverse(), n = p.length;
  const pts = p.map(([x, y]) => [x, -y] as [number, number]);
  const nor = pts.map((_, i) => {
    const a = pts[(i + n - 1) % n]!, b = pts[(i + 1) % n]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] as [number, number];
  });
  return { pts, nor, key: `st${key}` };
}
/** Turns a lofted shape so that its "up" looks towards +Z. */
const upright = (key: string, make: () => THREE.BufferGeometry) => memo(key, () => make().clone().rotateX(Math.PI / 2));

type R4 = [number, number, number, number];
/** Stack of rounded rectangles, each with its own inset, height and corner radii, closed at both ends. Corners never fold over. */
function rings(w: number, d: number, prof: [number, number, R4][], seg = 2): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], all = [prof[0]!, ...prof, prof[prof.length - 1]!];
  let n = 0;
  for (const [o, y, r] of all) {
    const out = rr4(w - o * 2, d - o * 2, r, seg, seg);
    n = out.pts.length;
    for (const [x, z] of out.pts) pos.push(x, y, z);
  }
  for (let k = 1; k < all.length - 2; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + ((i + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
  const top = (all.length - 1) * n;
  for (let i = 1; i < n - 1; i++) idx.push(top, top + i + 1, top + i, 0, i, i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** Door or drawer front with a rounded rim, a soft groove and a puffy raised panel, in one shape. Back at z = 0, centred.
    r = corner radii of the leaf (front right, front left, back left, back right = bottom right, bottom left, top left, top right). */
const front = (w: number, h: number, r: number | R4 = 0.04, rim = 0.05, d = 0.042) => upright(`fr${[w, h, r, rim, d]}`, () => {
  const R: R4 = typeof r === "number" ? [r, r, r, r] : r, by = (o: number, m = 0.018) => R.map((v) => Math.max(v - o, m)) as R4;
  const f = Math.min(1, (h / 2 - rim - 0.008) / 0.05); // low drawers get a narrower groove
  return rings(w, h, [[0, 0, R], [0, d * 0.62, R], [0.011, d, by(0.008)], [rim - 0.006, d, by(rim * 0.5)], [rim + 0.005 * f, d * 0.45, by(rim * 0.6)], [rim + 0.018 * f, d * 0.9, by(rim * 0.5, 0.022 * f)], [rim + 0.036 * f, d * 1.12, by(rim * 0.6, 0.02 * f)]], h > 0.6 ? 4 : 2);
});
/** Round furniture knob, back at z = 0. */
const knob = (r = 0.029) => upright(`kn${r}`, () => lathe([[r * 0.5, 0], [r * 0.98, r * 0.9], [r * 0.9, r * 1.42], [0.0001, r * 1.7]], 9));
/** Short tapered leg, from the floor up. */
const leg = (h: number, r0 = 0.03, r1 = 0.048) => lathe([[r0 * 0.92, 0], [r1, h]], 9);

/** Folded towel lying flat: fat, round edges and the line of the fold. */
const folded = (w: number, h: number, d: number, seg = 2) => loft(roundRect(w, d, Math.min(0.045, d / 3), seg), [
  [-0.008, 0], [0, h * 0.22], [-0.01, h * 0.5], [0, h * 0.76], [-0.02, h],
], { capB: true });
/** Rolled towel lying along z, resting on y = 0, with a soft spiral on the end that looks towards +Z. */
const roll = (r: number, len: number) => memo(`ro${[r, len]}`, () => {
  const turns = 2.4, per = 9, n = Math.round(turns * per), pos: number[] = [], idx: number[] = [], z1 = len / 2, dip = r * 0.17;
  const rad = (i: number) => (i <= 0 ? 0 : r * (0.1 + 0.9 * Math.pow(i / n, 0.42)));
  for (let i = 0; i <= n; i++) { // three points across every layer: groove, crown, groove
    const a = -3.5 + (i / per) * TAU, o = rad(i), q = rad(i - per);
    for (const [R, z] of [[o, z1 - dip], [(o + q) / 2, z1 - dip * Math.max(0, 1 - (n - i) / 3)], [q, z1 - dip]] as const) pos.push(Math.cos(a) * R, r + Math.sin(a) * R, z);
  }
  for (let i = 0; i < n; i++) for (const k of [0, 1]) { const a = i * 3 + k, b = a + 1; idx.push(a, a + 3, b, b, a + 3, b + 3); }
  const base = pos.length / 3; // outside of the last turn and its loose edge
  for (let i = n - per; i <= n; i++) { const a = -3.5 + (i / per) * TAU, o = rad(i); for (const z of [z1 - dip, -z1]) pos.push(Math.cos(a) * o, r + Math.sin(a) * o, z); }
  for (let i = 0; i < per; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  idx.push(base + per * 2, base + per * 2 + 1, base, base, base + per * 2 + 1, base + 1);
  const c = pos.length / 3; pos.push(0, r, -z1);
  for (let i = 0; i < per; i++) idx.push(c, base + i * 2 + 3, base + i * 2 + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
});

/* ---- toiletries, all standing on y = 0 ---- */
type Tone = { main: ColorName; soft: ColorName };
const TUAN: Tone = { main: "denim", soft: "sky" }, SHU: Tone = { main: "rose", soft: "blush" };
const at = (g: THREE.Object3D, x: number, y: number, z: number, ry = 0) => { g.position.set(x, y, z); g.rotation.y = ry; return g; };
const tag = (r: number, h: number, arc = 1.9) => memo(`ta${[r, h, arc]}`, () => new THREE.CylinderGeometry(r, r, h, 8, 1, true, -arc / 2, arc));

/** n = points round the body; fewer for the ones behind the doors */
function pump(c: ColorName, k = 1, n = 11): THREE.Group {
  const g = new THREE.Group(), w = mat("porcelain", "satin");
  put(g, lathe([[0.05, 0], [0.055, 0.01], [0.055, 0.1], [0.045, 0.124], [0.02, 0.138]], n), mat(c, "satin"));
  put(g, tag(0.0575, 0.056), mat("cream", "satin"), { at: [0, 0.056, 0] });
  put(g, lathe([[0.026, 0.132], [0.025, 0.158], [0.0115, 0.164], [0.013, 0.187], [0.029, 0.194], [0.025, 0.21], [0.0001, 0.213]], n - 3), w);
  put(g, pipe([[0, 0.201, 0.01], [0, 0.201, 0.04], [0, 0.19, 0.06]], 0.012, 3, 5, 0.012, 0.5, [0, 1]), w);
  g.scale.setScalar(k);
  return g;
}
function toner(c: ColorName, cap: ColorName, n = 14): THREE.Group {
  const g = new THREE.Group();
  put(g, loft(squircle(0.092, 0.066, 3, n), [[-0.003, 0], [0, 0.112], [-0.007, 0.127], [-0.022, 0.135]], { capB: true }), mat(c, "satin"));
  put(g, lathe([[0.02, 0.13], [0.02, 0.142], [0.029, 0.146], [0.029, 0.184], [0.022, 0.192], [0.0001, 0.193]], n - 5), mat(cap, "satin"));
  return g;
}
function jar(c: ColorName, lid: ColorName): THREE.Group {
  const g = new THREE.Group();
  put(g, lathe([[0.044, 0], [0.056, 0.014], [0.056, 0.034], [0.046, 0.054]], 12), mat(c, "satin"));
  put(g, lathe([[0.052, 0.052], [0.055, 0.079], [0.047, 0.089], [0.0001, 0.09]], 12), mat(lid, "satin"));
  return g;
}
function brushCup(t: Tone): THREE.Group {
  const g = new THREE.Group();
  put(g, lathe([[0.046, 0], [0.05, 0.096], [0.055, 0.104], [0.051, 0.114], [0.043, 0.108], [0.039, 0.045]], 12), mat(t.soft, "satin"));
  const b = new THREE.Group(); // toothbrush, leaning on the rim
  put(b, pipe([[0, 0, 0], [0, 0.1, 0.004], [0, 0.205, 0]], 0.0095, 2, 5, 0.012, 0.5, [0, 1]), mat(t.main, "satin"));
  put(b, box(0.022, 0.044, 0.026), mat("porcelain", "satin"), { at: [0, 0.186, 0.016] });
  b.position.set(0.018, 0.034, 0.004); b.rotation.set(0.1, 0.5, -0.24); g.add(b);
  const p = new THREE.Group(); // toothpaste tube, cap down
  put(p, loft(roundRect(0.05, 0.034, 0.016, 2), [[0, 0.03], [0.001, 0.14]]), mat("cream", "satin"));
  put(p, loft(roundRect(0.06, 0.036, 0.01, 1), [[-0.003, 0], [0, 0.018], [-0.006, 0.024]], { capA: true, capB: true }), mat(t.main, "satin"), { at: [0, 0.136, 0] });
  p.position.set(-0.014, 0.034, -0.006); p.rotation.set(-0.06, -0.3, 0.2); g.add(p);
  return g;
}
/** Small round-leaved plant in a pot. */
function plant(pot: ColorName, k = 1): THREE.Group {
  const g = new THREE.Group();
  put(g, lathe([[0.046, 0], [0.06, 0.062], [0.068, 0.069], [0.068, 0.088], [0.058, 0.09], [0.052, 0.078], [0.0001, 0.078]], 12), mat(pot, "satin"));
  const leafG = memo("leafG", () => { // fat leaf that grows from its base along +Y and bends outwards (+Z)
    const s = new THREE.SphereGeometry(1, 5, 5), p = s.getAttribute("position");
    for (let i = 0; i < p.count; i++) { const y = (p.getY(i) + 1) / 2, w = 0.62 + 0.5 * Math.sin(y * 2.6); p.setXYZ(i, p.getX(i) * 0.034 * w, y * 0.115, p.getZ(i) * 0.011 + y * y * 0.045 + Math.abs(p.getX(i)) * 0.008); }
    s.computeVertexNormals(); return s;
  });
  for (let i = 0; i < 9; i++) {
    const inner = i > 5, a = inner ? (i - 6) * 2.1 + 0.5 : (i / 6) * TAU, s = inner ? 0.95 : 1.05, h = new THREE.Group();
    put(h, leafG, mat(i % 2 ? "leaf" : "leafDark", "satin"), { rot: [inner ? 0.12 : 0.62, 0, 0], scale: s, at: [0, 0, inner ? 0.006 : 0.024] });
    h.position.y = 0.07; h.rotation.y = a; g.add(h);
  }
  g.scale.setScalar(k);
  return g;
}

/* ================================================================ 1. double vanity */
const TOP = 0.74, BX = 0.62, BZ = 0.055;

export function buildVanity(): Piece {
  const g = new THREE.Group();
  const sage = mat("sage", "satin"), cream = mat("cream", "satin"), white = mat("porcelain", "gloss"), brass = mat("brass", "metal"), oak = mat("oak", "satin");

  /* body: rounded end posts, base, back, dividers; hollow behind the doors */
  const y0 = 0.13, y1 = TOP - 0.08, bw = 2.24, bd = 0.55, bz = -0.025;
  put(g, loft(rr4(bw + 0.02, bd + 0.015, [0.14, 0.14, 0.03, 0.03], 6), [[-0.02, 0], [-0.001, 0.012], [0, 0.036], [-0.008, 0.05], [-0.02, 0.055]], { capA: true, capB: true }), sage, { at: [0, y0, bz] });
  for (const s of [-1, 1]) {
    const o = rr4(0.135, bd, s > 0 ? [0.125, 0.008, 0.01, 0.03] : [0.008, 0.125, 0.03, 0.01], 6);
    put(g, loft(o, [[0, y0 + 0.04], [0, y1 + 0.01]]), sage, { at: [s * (bw / 2 - 0.0675), 0, bz] });
    put(g, box(0.04, y1 - y0 - 0.03, bd - 0.03), sage, { at: [s * 0.246, (y0 + y1) / 2 + 0.02, bz - 0.01] });
    for (const [x, z] of [[0.24, 0.17], [1.0, 0.13], [1.0, -0.23]] as const) put(g, leg(y0 + 0.01), oak, { at: [s * x, 0, z] });
  }
  put(g, box(bw - 0.06, y1 - y0 - 0.02, 0.025), sage, { at: [0, (y0 + y1) / 2 + 0.01, bz - bd / 2 + 0.016] });

  /* fronts */
  const zoneY = 0.198, zoneH = 0.447, fz = 0.226, dH = (zoneH - 0.02) / 3, dW = 0.437;
  for (const i of [0, 1]) put(g, front(dW, dH, 0.034, 0.024), sage, { at: [0, zoneY + dH / 2 + i * (dH + 0.01), fz] });

  /* counter with a fat round edge and a low splash rim along the wall */
  const ct = 0.085;
  put(g, loft(rr4(2.38, 0.6, [0.16, 0.16, 0.04, 0.04], 7), [[-0.03, 0], [0.004, 0.014], [0.009, 0.045], [-0.006, 0.077], [-0.03, ct]], { capA: true, capB: true }), cream, { at: [0, TOP - ct, 0] });
  put(g, loft(roundRect(2.26, 0.046, 0.022, 2), [[0, 0], [0, 0.09], [-0.006, 0.104], [-0.02, 0.11]], { capB: true }), cream, { at: [0, TOP - 0.01, -0.286] });

  /* basins and taps */
  const bowl = lathe([[0.1, 0], [0.155, 0.032], [0.198, 0.086], [0.213, 0.114], [0.211, 0.132], [0.198, 0.138], [0.184, 0.13], [0.17, 0.088], [0.126, 0.039], [0.0001, 0.022]], 24);
  const tapH = lathe([[0.034, 0], [0.031, 0.013], [0.019, 0.021], [0.0195, 0.043], [0.041, 0.055], [0.037, 0.075], [0.0001, 0.085]], 8);
  for (const s of [-1, 1]) {
    put(g, bowl, white, { at: [s * BX, TOP, BZ] });
    put(g, lathe([[0.034, 0], [0.03, 0.009], [0.0001, 0.007]], 10), brass, { at: [s * BX, TOP + 0.022, BZ] });
    put(g, pipe([[0, 0, 0], [0, 0.14, 0], [0, 0.235, 0.045], [0, 0.25, 0.115], [0, 0.205, 0.178], [0, 0.178, 0.186]], 0.025, 9, 8, 0.021, 0.5, [0, 0]), brass, { at: [s * BX, TOP, -0.212] });
    put(g, lathe([[0.043, 0], [0.041, 0.014], [0.024, 0.028]], 10), brass, { at: [s * BX, TOP, -0.212] });
    put(g, cyl(0.028, 0.028, 0.026, 9), brass, { at: [s * BX, TOP + 0.176, -0.026] });
    for (const h of [-1, 1]) put(g, tapH, brass, { at: [s * BX + h * 0.115, TOP, -0.205] });
  }

  /* on the counter: four things each, a plant between them */
  const props = new THREE.Group();
  for (const [s, t] of [[-1, TUAN], [1, SHU]] as const) {
    props.add(at(pump(t.main), s * 1.07, TOP, -0.14, s * -0.35));
    props.add(at(toner(t.soft, "cream"), s * 0.94, TOP, -0.19, s * -0.1));
    props.add(at(jar(t.soft, t.main), s * 0.985, TOP, -0.015));
    props.add(at(brushCup(t), s * 0.31, TOP, -0.12, s * 0.2));
  }
  props.add(at(plant("sage"), 0, TOP, -0.15));
  g.add(paint("mv-props", props));

  /* behind the doors */
  const inside = new THREE.Group();
  for (const [s, a, b] of [[-1, TUAN, SHU], [1, SHU, TUAN]] as const) {
    put(inside, slab(roundRect(0.71, 0.4, 0.012, 1), 0.024, 0.006, 0.006, 1), oak, { at: [s * 0.625, 0.413, -0.07] });
    ([a.soft, "cream", a.main] as const).forEach((c, i) => put(inside, folded(0.27, 0.062, 0.3, 1), mat(c, "fabric"), { at: [s * 0.45, 0.187 + i * 0.058, -0.03], rot: [0, (i - 1) * 0.05, 0] }));
    (["cream", a.soft] as const).forEach((c, i) => put(inside, folded(0.27, 0.062, 0.3, 1), mat(c, "fabric"), { at: [s * 0.79, 0.187 + i * 0.058, -0.03], rot: [0, i * -0.06, 0] }));
    inside.add(at(pump(a.soft, 0.86, 9), s * 0.88, 0.437, 0.0, s * -0.3));
    inside.add(at(toner(b.soft, "porcelain", 12), s * 0.76, 0.437, 0.02));
    for (const x of [0.37, 0.51]) put(inside, roll(0.062, 0.26), mat(x < 0.4 ? a.main : "cream", "fabric"), { at: [s * x, 0.437, 0] });
  }
  const insideMesh = paint("mv-inside", inside, "fabric");
  g.add(insideMesh);

  /* drawer that slides out; what is inside only draws when it's open */
  const drawer = new THREE.Group(), dr = new THREE.Group(), dy = zoneY + dH / 2 + 2 * (dH + 0.01);
  drawer.name = "mv-drawer"; drawer.position.set(0, dy, fz);
  put(drawer, front(dW, dH, 0.034, 0.024), sage);
  for (const s of [-1, 1]) put(dr, box(0.018, 0.09, 0.38), oak, { at: [s * 0.185, -0.005, -0.185] });
  put(dr, box(0.38, 0.09, 0.018), oak, { at: [0, -0.005, -0.37] });
  put(dr, box(0.37, 0.014, 0.37), oak, { at: [0, -0.046, -0.185] });
  (["sky", "cream", "blush"] as const).forEach((c, i) => put(dr, roll(0.046, 0.22), mat(c, "fabric"), { at: [-0.112 + i * 0.112, -0.04, -0.13] }));
  const drawerBox = paint("mv-drawer-box", dr, "fabric");
  drawer.add(drawerBox); g.add(drawer);

  /* four doors and seven knobs, each drawn in one go */
  const dw = 0.3525, dh = zoneH, dcy = zoneY + zoneH / 2, th = 0.042, X0 = 0.2685, X1 = 0.98;
  const doors = [[X0, 1, 92], [X1, -1, 112], [-X0, -1, 92], [-X1, 1, 112]] as const; // hinge x, side the leaf lies on, opening angle
  const leaves = new THREE.InstancedMesh(front(dw, dh, 0.04, 0.05), sage, 4), knobs = new THREE.InstancedMesh(knob(), brass, 7);
  leaves.name = "mv-doors"; knobs.name = "mv-knobs";
  for (const m of [leaves, knobs]) { m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0.2), 1.5); g.add(m); }
  const M = new THREE.Matrix4(), R = new THREE.Matrix4(), O = new THREE.Matrix4();
  for (const i of [0, 1]) knobs.setMatrixAt(5 + i, M.makeTranslation(0, zoneY + dH / 2 + i * (dH + 0.01), fz + 0.038));
  let last = -1;
  const animate = (k: number) => {
    k = sat(k);
    if (k === last) return;
    last = k;
    doors.forEach(([hx, side, deg], i) => {
      M.makeTranslation(hx, dcy, fz + th).multiply(R.makeRotationY(-side * k * (deg * Math.PI) / 180));
      leaves.setMatrixAt(i, O.makeTranslation(side * dw / 2, 0, -th).premultiply(M));
      knobs.setMatrixAt(i, O.makeTranslation(side * (dw - 0.031), 0.09, -0.002).premultiply(M));
    });
    drawer.position.z = fz + 0.2 * k;
    knobs.setMatrixAt(4, M.makeTranslation(0, dy, fz + 0.038 + 0.2 * k));
    leaves.instanceMatrix.needsUpdate = knobs.instanceMatrix.needsUpdate = true;
    insideMesh.visible = drawerBox.visible = k > 0.001;
  };
  animate(0);

  /* running water: 0 = left basin, 1 = right basin */
  const wm = waterMat(), wg = new THREE.Group(); wg.name = "mv-water"; wg.visible = false;
  const inst = (geo: THREE.BufferGeometry, n: number) => {
    const m = new THREE.InstancedMesh(geo, wm, n);
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.85, 0.05), 1); m.renderOrder = 2; wg.add(m);
    return m;
  };
  const SY = TOP + 0.163, PY = TOP + 0.052, SZ = -0.026, DROPS = 7;
  const stream = inst(memo("stream", () => lathe([[0.012, -1], [0.015, -0.7], [0.0135, -0.35], [0.019, 0]], 7)), 2);
  const pool = inst(memo("pool", () => lathe([[0.146, 0], [0.13, 0.004], [0.0001, 0.005]], 20)), 2);
  const rings = inst(memo("ring", () => new THREE.TorusGeometry(0.1, 0.0075, 3, 13).rotateX(Math.PI / 2)), 4);
  const drops = inst(memo("drop", () => new THREE.SphereGeometry(0.0155, 4, 3)), DROPS * 2);
  const flow = [0, 0], one = [0, 0]; let all = 0;
  const S = new THREE.Vector3(), Pt = new THREE.Vector3(), Q = new THREE.Quaternion();
  const run = (t: number) => {
    let any = false;
    for (let b = 0; b < 2; b++) {
      const k = (flow[b] = Math.max(all, one[b]!)), x = (b ? 1 : -1) * BX, fall = Math.min(1, k * 2), fill = smooth((k - 0.35) / 0.65);
      any ||= k > 0.001;
      const wob = 1 + Math.sin(t * 17 + b * 2) * 0.07;
      stream.setMatrixAt(b, M.compose(Pt.set(x, SY, SZ), Q, S.set(wob * sat(k * 5), (SY - PY + 0.004) * fall, wob * sat(k * 5))));
      pool.setMatrixAt(b, M.compose(Pt.set(x, PY - 0.02 * (1 - fill), BZ), Q, S.set(fill * 0.98 + 0.001, 1, fill * 0.98 + 0.001)));
      for (let j = 0; j < 2; j++) {
        const p = fract(t * 0.85 + j * 0.5 + b * 0.23), s = (0.25 + 0.68 * p) * fill + 0.0001;
        rings.setMatrixAt(b * 2 + j, M.compose(Pt.set(x, PY + 0.006, BZ - 0.055 * (1 - p)), Q, S.set(s, Math.max(0.02, (1 - p) * 1.1), s)));
      }
      for (let j = 0; j < DROPS; j++) {
        const p = fract(t * 1.5 + j * 0.381 + b * 0.17), a = j * 2.4 + b, r = 0.025 + 0.085 * p, s = Math.sin(p * Math.PI) * fill + 0.0001;
        drops.setMatrixAt(b * DROPS + j, M.compose(Pt.set(x + Math.cos(a) * r, PY + 0.008 + 0.075 * Math.sin(p * Math.PI) * (0.6 + 0.4 * Math.sin(j * 5)), SZ + 0.02 + Math.sin(a) * r * 0.8), Q, S.set(s, s, s)));
      }
    }
    wg.visible = any;
    if (any) stream.instanceMatrix.needsUpdate = pool.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = drops.instanceMatrix.needsUpdate = true;
  };
  run(0);
  g.add(wg);

  mergeStatic(g);
  const stand = (name: string, x: number): Anchor => ({ name, at: [x, 0, 0.61], facing: Math.PI, pose: "stand", approach: [x, 1.0] });
  trim(g);
  const p = piece("vanity", g, { label: "衛浴櫃", footprint: [2.4, 0.62], height: 1.0, anchors: [stand("use-tuan", -BX), stand("use-shu", BX), { name: "open", at: [0, 0, 0.82], facing: Math.PI, pose: "stand", approach: [0, 1.2] }] }, animate);
  p.userData.extras = {
    water: (k: number, t: number) => { all = sat(k); run(t); },
    waterLeft: (k: number, t: number) => { one[0] = sat(k); run(t); },
    waterRight: (k: number, t: number) => { one[1] = sat(k); run(t); },
  };
  return p;
}
let waterM: THREE.MeshStandardMaterial | undefined;
function waterMat(): THREE.MeshStandardMaterial {
  if (!waterM) { waterM = mat("water", "glass").clone(); waterM.opacity = 0.72; waterM.name = "water|tap"; }
  return waterM;
}

/* ================================================================ 2. mirror */
/** Two arched mirrors side by side, one over each basin, a globe lamp on every side of them. Glass = one flat mesh with both shapes. */
export function buildVanityMirror(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), brass = mat("brass", "metal");
  const w = 0.72, h = 0.8, y0 = 1.08, R = w / 2, X = BX;
  const pts: [number, number][] = [], rb = 0.1; // straight sides, half-round top, soft bottom corners
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); pts.push([R - rb + Math.cos(a) * rb, rb + Math.sin(a) * rb]); }
  for (let i = 0; i <= 22; i++) { const a = (i / 22) * Math.PI; pts.push([Math.cos(a) * R, h - R + Math.sin(a) * R]); }
  for (let i = 0; i <= 6; i++) { const a = Math.PI + (i / 6) * (Math.PI / 2); pts.push([-R + rb + Math.cos(a) * rb, rb + Math.sin(a) * rb]); }
  const o = standing(pts, `arch${[w, h]}`);
  const frame = upright("mirrorFrame", () => loft(o, [[0.06, 0], [0.068, 0.024], [0.06, 0.05], [0.034, 0.064], [0.008, 0.056], [-0.008, 0.036], [-0.012, 0.022]]));
  for (const s of [-1, 1]) put(g, frame, oak, { at: [s * X, y0, 0] });

  /* the glass: its own mesh, so a real reflection can go there */
  const glassM = mat("glass", "gloss").clone(); glassM.roughness = 0.12; glassM.metalness = 0.35; glassM.name = "glass|mirror";
  const cy = h / 2, arch = (dx: number) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x + dx, y - cy)));
  const glass = put(g, new THREE.ShapeGeometry([arch(-X), arch(X)]), glassM, { at: [0, y0 + cy, 0.026], shadow: false, name: "mv-mirror-glass" });
  glass.geometry.clearGroups();
  const mirror = { size: [X * 2 + w, h] as [number, number], center: [0, y0 + cy, 0.026] as P3 };
  glass.userData.mirror = mirror;
  /* slanted light bands, apart so they can be switched off with a real reflection */
  const shine = new THREE.Group(); shine.name = "mv-mirror-shine";
  for (const s of [-1, 1]) for (const [x, b] of [[-0.19, 0.12], [-0.02, 0.05]] as const) {
    const k = 0.32, h0 = 0.1, h1 = 0.6, q = new THREE.Shape([[x + h0 * k, h0], [x + b + h0 * k, h0], [x + b + h1 * k, h1], [x + h1 * k, h1]].map(([a, c]) => new THREE.Vector2(a! - 0.06, c!)));
    put(shine, new THREE.ShapeGeometry(q), mat("porcelain", "glass"), { at: [s * X, y0, 0.031], shadow: false });
  }
  mergeStatic(shine); shine.traverse((c) => { c.castShadow = c.receiveShadow = false; }); g.add(shine);

  /* globe lamps on brass arms */
  const bulbM = mat("glowWarm", "glow").clone(), bulbs = new THREE.Group(); bulbs.name = "mv-bulbs";
  for (const x of [0, -1.105, 1.105]) {
    const y = 1.38;
    put(g, upright("rosette", () => lathe([[0.055, 0], [0.053, 0.014], [0.0001, 0.026]], 16)), brass, { at: [x, y, 0] });
    put(g, pipe([[0, 0, 0.01], [0, 0, 0.07], [0, 0.03, 0.1], [0, 0.075, 0.1]], 0.016, 4, 7), brass, { at: [x, y, 0] });
    put(g, lathe([[0.016, 0], [0.036, 0.012], [0.046, 0.036], [0.0001, 0.03]], 14), brass, { at: [x, y + 0.068, 0.1] });
    put(bulbs, sph(0.08, 16, 10), bulbM, { at: [x, y + 0.167, 0.1], shadow: false });
  }
  mergeStatic(bulbs); bulbs.traverse((c) => { c.castShadow = false; }); g.add(bulbs);

  /* soft halo on the wall behind the frames: fades to nothing */
  const haloM = mat("glowWarm", "glow").clone();
  haloM.transparent = true; haloM.depthWrite = false; haloM.vertexColors = true; haloM.name = "glow|halo";
  const halo = new THREE.Mesh(memo("halo", () => {
    const n = o.pts.length, pos: number[] = [], col: number[] = [], idx: number[] = [], rows = [[0.05, 1], [0.085, 0.62], [0.13, 0.24], [0.2, 0]] as const;
    for (const s of [-1, 1]) {
      const b = pos.length / 3;
      for (const [off, a] of rows) o.pts.forEach(([x, z], i) => { pos.push(s * X + x + o.nor[i]![0] * off, -(z + o.nor[i]![1] * off), 0); col.push(1, 1, 1, a); });
      for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const p = b + r * n + i, q = b + r * n + ((i + 1) % n); idx.push(p, q, p + n, q, q + n, p + n); }
    }
    const m = new THREE.BufferGeometry();
    m.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    m.setIndex(idx); m.computeVertexNormals();
    return m;
  }), haloM);
  halo.name = "mv-halo"; halo.position.set(0, y0, 0.006); halo.renderOrder = 1; g.add(halo);

  mergeStatic(g);
  const animate = (k: number) => {
    k = sat(k);
    bulbM.emissiveIntensity = 0.3 + 1.25 * k; haloM.emissiveIntensity = 0.7 + 0.8 * k; haloM.opacity = 0.16 + 0.74 * k;
  };
  animate(0);
  trim(g);
  const p = piece("vanity-mirror", g, { label: "衛浴鏡子", footprint: [0, 0], height: 1.95, anchors: [], mount: "wall" }, animate);
  p.userData.mirror = mirror;
  return p;
}

/* ================================================================ 3. storage cabinet */
export function buildBathCabinet(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "satin"), cream = mat("cream", "satin"), brass = mat("brass", "metal");
  const y0 = 0.13, H = 0.98, W = 1.0, rim = 0.055, zb = -0.23, dep = 0.44, zf = zb + dep; // the case: a rounded hollow frame
  const iw = W - rim * 2, ih = H - rim * 2, yb = y0 + rim, xd = 0.075; // inner width, inner height, floor, divider
  put(g, upright("bathCase", () => loft(roundRect(W, H, 0.18, 7), [[-0.004, 0], [0, 0.012], [0, dep - 0.03], [-0.008, dep - 0.008], [-0.027, dep], [-rim + 0.007, dep - 0.007], [-rim, dep - 0.026], [-rim, 0.012]])), oak, { at: [0, y0 + H / 2, zb] });
  put(g, slab(roundRect(iw + 0.03, ih + 0.03, 0.12, 3), 0.02, 0.004, 0.004, 1), mat("sage", "satin"), { at: [0, yb + ih / 2, zb + 0.012], rot: [Math.PI / 2, 0, 0] });
  put(g, rbox(0.04, ih + 0.02, dep - 0.05, 0.014, 1), oak, { at: [xd, yb + ih / 2, zb + dep / 2 - 0.005] });
  put(g, rbox(0.36, 0.034, dep - 0.06, 0.013, 1), oak, { at: [0.268, yb + 0.47, zb + dep / 2 - 0.012] });
  for (const x of [-0.37, 0.37]) for (const z of [-0.14, 0.12]) put(g, leg(y0 + 0.012, 0.031, 0.05), oak, { at: [x, 0, z] });

  /* open niche on the right: towels above, basket with rolls below; plant and candle on top */
  const soft = new THREE.Group(), hard = new THREE.Group();
  (["blush", "cream", "sky"] as const).forEach((c, i) => put(soft, folded(0.29, 0.085, 0.31), mat(c, "fabric"), { at: [0.268, yb + 0.487 + i * 0.08, 0], rot: [0, (i - 1) * 0.04, 0] }));
  const bx = 0.268, by = yb + 0.002, coil: [number, number][] = [[0.0001, 0.02], [0.1, 0]];
  for (let i = 0; i < 4; i++) { const r = 0.118 + 0.026 * Math.sin(((i + 0.5) / 4) * 2.4), y = 0.006 + i * 0.054; coil.push([r - 0.01, y], [r + 0.004, y + 0.016], [r + 0.004, y + 0.038]); }
  coil.push([0.128, 0.23], [0.146, 0.236], [0.15, 0.252], [0.138, 0.262], [0.118, 0.25], [0.112, 0.2], [0.0001, 0.19]);
  put(soft, lathe(coil, 18), mat("sand", "fabric"), { at: [bx, by, 0.02] });
  ([[-0.058, 0.045, "rose"], [0.06, 0.03, "cream"], [0.0, -0.06, "denim"]] as const).forEach(([x, z, c], i) => { // rolls standing in the basket
    const h = new THREE.Group();
    put(h, roll(0.056, 0.2), mat(c, "fabric"), { at: [0, -0.056, 0.1] }); // spiral up
    h.rotation.x = -Math.PI / 2; const q = new THREE.Group(); q.add(h); q.position.set(bx + x, by + 0.17 + i * 0.012, 0.02 + z); q.rotation.set(0.08 * Math.sign(z), i, -x * 1.6); soft.add(q);
  });
  hard.add(at(plant("porcelain", 1.25), -0.2, y0 + H, -0.02, 0.4));
  const candle = new THREE.Group();
  put(candle, lathe([[0.05, 0], [0.058, 0.012], [0.058, 0.075], [0.052, 0.084], [0.046, 0.076], [0.0001, 0.072]], 14), mat("blush", "satin"));
  put(candle, lathe([[0.046, 0.07], [0.044, 0.074], [0.0001, 0.078]], 12), mat("cream", "satin"));
  put(candle, cyl(0.007, 0.007, 0.03, 5), mat("charcoal", "satin"), { at: [0, 0.09, 0] });
  hard.add(at(candle, 0.2, y0 + H, 0.03));
  g.add(paint("mv-soft", soft, "fabric"), paint("mv-hard", hard));

  /* behind the door */
  const inside = new THREE.Group(), cx = -0.195, iz = -0.02;
  for (const y of [0.29, 0.58]) put(inside, slab(roundRect(0.49, dep - 0.09, 0.012, 1), 0.028, 0.007, 0.007, 1), oak, { at: [cx, yb + y, iz - 0.01] });
  (["cream", "sage", "cream"] as const).forEach((c, i) => put(inside, folded(0.32, 0.078, 0.29), mat(c, "fabric"), { at: [cx, yb + 0.002 + i * 0.074, iz], rot: [0, (1 - i) * 0.04, 0] }));
  ([[-0.14, 0, "rose"], [0, 0, "cream"], [0.14, 0, "blush"], [-0.07, 0.115, "cream"], [0.07, 0.115, "rose"]] as const).forEach(([x, y, c]) => put(inside, roll(0.068, 0.29), mat(c, "fabric"), { at: [cx + x, yb + 0.318 + y, iz] }));
  (["denim", "sky"] as const).forEach((c, i) => put(inside, folded(0.24, 0.078, 0.29), mat(c, "fabric"), { at: [cx - 0.085, yb + 0.608 + i * 0.074, iz] }));
  inside.add(at(pump("sage"), cx + 0.13, yb + 0.608, 0.04, -0.3));
  const insideMesh = paint("mv-inside", inside, "fabric"); g.add(insideMesh);

  /* the door, hinged on its left edge; its left corners follow the case */
  const door = new THREE.Group(), dw = xd - 0.02 + iw / 2 - 0.012, dh = ih - 0.014, th = 0.044; door.name = "mv-door";
  put(door, front(dw, dh, [0.03, 0.108, 0.108, 0.03], 0.06, th), cream, { at: [dw / 2, 0, -th] });
  put(door, knob(0.034), brass, { at: [dw - 0.032, 0.02, -0.003] });
  mergeStatic(door);
  door.position.set(-iw / 2 + 0.007, yb + ih / 2, zf - 0.004);
  g.add(door);

  mergeStatic(g);
  const animate = (k: number) => { k = sat(k); door.rotation.y = (-k * 112 * Math.PI) / 180; insideMesh.visible = k > 0.001; };
  animate(0);
  trim(g);
  return piece("bath-cabinet", g, { label: "衛浴櫃", footprint: [1.0, 0.46], height: 1.33, anchors: [{ name: "use", at: [0.2, 0, 0.67], facing: Math.PI, pose: "stand", approach: [0.2, 1.0] }] }, animate);
}

/* ================================================================ 4. towel rack */
/** Thick towel hung over a rail (rail centre = origin, runs along x), folded once so that its sides show two layers. Colour in the vertices, with a woven band. */
function hung(w: number, len: number, back: number, color: ColorName, band: ColorName, seed: number): THREE.BufferGeometry {
  return memo(`hu${[w, len, back, color, band, seed]}`, () => {
    const R = 0.05, th = 0.05, main = new THREE.Color(C[color]), alt = new THREE.Color(C[band]);
    // cross-section: long rounded bar with a notch in each end, more points along x for the folds
    const nx = 10, sec: [number, number][] = [];
    const u = (i: number) => Math.sin(((i / nx) * 2 - 1) * Math.PI / 2), full = (i: number) => 1 - 0.42 * Math.pow(Math.abs(u(i)), 6); // fuller in the middle, rounded towards the sides
    for (let i = 0; i <= nx; i++) sec.push([-u(i) * (w / 2 - 0.007), full(i)]);
    sec.push([-w / 2, 0.3], [-w / 2 + 0.011, 0], [-w / 2, -0.3]);
    for (let i = 0; i <= nx; i++) sec.push([u(i) * (w / 2 - 0.007), -full(i)]);
    sec.push([w / 2, -0.3], [w / 2 - 0.011, 0], [w / 2, 0.3]);
    // rows along the path: [distance from the top of the front (minus = behind the rail), thickness factor, colour]
    const rows: [number, number, THREE.Color][] = [], b0 = len - 0.13, b1 = len - 0.085, arc = Math.PI * R;
    rows.push([-arc - back, 0.45, main], [-arc - back + 0.02, 1, main], [-arc - back * 0.5, 1, main]);
    for (let i = 0; i <= 4; i++) rows.push([-arc + (arc * i) / 4, 1, main]);
    rows.push([len * 0.33, 1, main], [b0, 1, main], [b0, 1, alt], [b1, 1, alt], [b1, 1, main], [len - 0.045, 1.06, main], [len - 0.014, 0.95, main], [len, 0.45, main]);
    const pos: number[] = [], col: number[] = [], idx: number[] = [], n = sec.length;
    for (const [s, f, c] of rows) {
      let y: number, z: number, ny: number, nz: number, down: number; // centre line and its outward normal
      if (s >= 0) { y = -s; z = R; ny = 0; nz = 1; down = s; }
      else if (s > -arc) { const a = -s / R; y = Math.sin(a) * R; z = Math.cos(a) * R; ny = Math.sin(a); nz = Math.cos(a); down = 0; }
      else { y = s + arc; z = -R * 0.84; ny = 0; nz = -1; down = (-s - arc) * 0.4; }
      const loose = smooth(down / 0.36);
      for (const [x, q] of sec) {
        const wave = (Math.sin(x * 27 + seed) * 0.75 + Math.sin(x * 43 + seed * 2.3) * 0.25) * 0.026 * loose, o = q * (th / 2) * f + wave;
        pos.push(x * (0.97 + 0.08 * loose - (f < 0.6 ? 0.05 : 0)), y + ny * o, z + nz * o); col.push(c.r, c.g, c.b);
      }
    }
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
    const L = nx + 1; // close both hems: a strip of quads between front and back, the notched sides included
    for (const [ring, up] of [[0, true], [rows.length - 1, false]] as const) for (let i = -2; i < L; i++) {
      const at = (k: number) => ring * n + ((k + n) % n), a = at(i), b = at(i + 1), c = at(2 * L + 1 - i), d = at(2 * L - i);
      if (up) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  });
}
export function buildTowelRack(): Piece {
  const g = new THREE.Group(), brass = mat("brass", "metal"), oak = mat("oak", "satin"), yr = 0.95, zr = 0.115;
  put(g, pipe([[-0.48, yr, 0.01], [-0.48, yr, 0.075], [-0.445, yr, zr], [-0.2, yr, zr], [0.2, yr, zr], [0.445, yr, zr], [0.48, yr, 0.075], [0.48, yr, 0.01]], 0.02, 24, 8), brass);
  put(g, slab(roundRect(1.04, 0.19, 0.05, 4), 0.036, 0.013, 0.01, 2), oak, { at: [0, 1.018, 0.1] });
  for (const s of [-1, 1]) {
    put(g, upright("rackRose", () => lathe([[0.046, 0], [0.044, 0.014], [0.0001, 0.024]], 14)), brass, { at: [s * 0.48, yr, 0] });
    put(g, pipe([[s * 0.36, 0.99, 0.012], [s * 0.36, 0.994, 0.08], [s * 0.36, 1.016, 0.15]], 0.013, 5, 6), brass);
  }
  const soft = new THREE.Group(), m = mat("cream", "fabric");
  put(soft, hung(0.36, 0.44, 0.3, "sky", "cream", 0.4), m, { at: [-0.215, yr, zr] });
  put(soft, hung(0.33, 0.33, 0.24, "rose", "cream", 2.1), m, { at: [0.21, yr, zr] });
  put(soft, roll(0.063, 0.17), mat("cream", "fabric"), { at: [0.2, 1.052, 0.105], rot: [0, 0.12, 0] });
  put(soft, roll(0.063, 0.17), mat("blush", "fabric"), { at: [0.34, 1.052, 0.1], rot: [0, -0.1, 0] });
  g.add(paint("mv-towels", soft, "fabric"));
  mergeStatic(g);
  trim(g);
  return piece("towel-rack", g, { footprint: [0, 0], height: 1.18, anchors: [], mount: "wall" });
}

/* ================================================================ 5. bath mat and slippers */
export function buildBathMat(): Piece {
  const g = new THREE.Group(), o = roundRect(1.1, 0.7, 0.26, 9);
  put(g, loft(o, [[-0.025, 0], [-0.004, 0.008], [0, 0.022], [-0.012, 0.038], [-0.038, 0.046], [-0.068, 0.043], [-0.088, 0.03], [-0.094, 0.018]]), mat("blush", "fabric"));
  put(g, loft(roundRect(0.92, 0.52, 0.17, 7), [[0, 0.012], [-0.006, 0.026], [-0.03, 0.036], [-0.06, 0.036], [-0.076, 0.029], [-0.092, 0.036], [-0.13, 0.041]], { capB: true }), mat("cream", "fabric"));
  mergeStatic(g);
  trim(g);
  return piece("bath-mat", g, { footprint: [0, 0], height: 0.046, anchors: [] });
}
/** One slipper: thick sole, padded inner sole, round toe cap with a fat rolled edge. Toe towards +Z, `side` = 1 right foot, -1 left foot. */
function slipper(c: ColorName, soft: ColorName, side: number): THREE.Group {
  const g = new THREE.Group(), foot = squircle(0.152, 0.29, 2.4, 16, 0.1);
  put(g, loft(foot, [[-0.008, 0], [0.002, 0.012], [0.002, 0.03], [-0.006, 0.04]]), mat("cream", "fabric"));
  put(g, loft(foot, [[-0.005, 0.036], [-0.009, 0.046], [-0.03, 0.05]], { capB: true }), mat(soft, "fabric"));
  const cap = memo("toeCap", () => { // quarter shell, open at the back
    const s = new THREE.SphereGeometry(1, 11, 5, 0, Math.PI, 0, Math.PI / 2), p = s.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.079, 0.03 + Math.pow(p.getY(i), 0.85) * 0.078, p.getZ(i) * 0.128);
    s.computeVertexNormals(); return s;
  });
  put(g, cap, mat(c, "fabric"), { at: [0, 0, 0.005] });
  const dark = memo("toeDark", () => new THREE.CircleGeometry(1, 12, 0, Math.PI).rotateY(Math.PI));
  put(g, dark, mat(c, "fabric"), { at: [0, 0.03, 0.03], scale: [0.078, 0.074, 1], shadow: false });
  const lip: P3[] = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; lip.push([Math.cos(a) * 0.079, 0.036 + Math.pow(Math.sin(a), 0.85) * 0.072, 0.005]); }
  put(g, pipe(lip, 0.0145, 7, 5), mat(soft, "fabric"));
  g.scale.x = side;
  return g;
}
export function buildSlippers(): Piece {
  const g = new THREE.Group(), all = new THREE.Group();
  for (const [x, c, soft, turn] of [[-0.215, "denim", "sky", 0.05], [0.215, "rose", "blush", -0.06]] as const)
    for (const s of [-1, 1]) all.add(at(slipper(c, soft, 1), x + s * 0.09, 0, s > 0 ? 0.012 : -0.008, turn + s * 0.07));
  g.add(paint("mv-slippers", all, "fabric"));
  trim(g);
  return piece("slippers", g, { footprint: [0, 0], height: 0.12, anchors: [] });
}
