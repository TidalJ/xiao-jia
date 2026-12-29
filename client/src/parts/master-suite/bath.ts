/* Master bath, wet pieces: spa tub, toilet, paper stand, walk-in shower.
   Every shape is a loft or a deformed soft solid. Small coloured props share one vertex-colour material, so a piece stays at few draw calls. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { C, caps, cyl, lathe, mat, mergeStatic, piece, put, sph, torus } from "../shared/kit";
import type { Anchor, ColorName, Finish, Piece } from "../shared/kit";
import { bends, cushion, loft, pipe, roundRect, slab, squircle, trim } from "./shapes";
import type { Outline } from "./shapes";

type P3 = [number, number, number];
const TAU = Math.PI * 2;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => { const x = clamp01(v); return x * x * (3 - 2 * x); };
const frac = (v: number) => v - Math.floor(v);
/** steady pseudo random number 0..1 */
const rnd = (i: number, s = 0) => frac(Math.sin(i * 127.1 + s * 311.7) * 43758.5453);

/* ---------- small helpers ---------- */
interface Bit { g: THREE.BufferGeometry; c: ColorName; at?: P3; rot?: P3; scale?: P3 | number }
/** Many small parts in palette colours as one geometry with vertex colours (one draw call). */
function paint(bits: Bit[]): THREE.BufferGeometry {
  const o = new THREE.Object3D(), col = new THREE.Color(), gs: THREE.BufferGeometry[] = [];
  for (const b of bits) {
    o.position.set(...(b.at ?? [0, 0, 0])); o.rotation.set(...(b.rot ?? [0, 0, 0]));
    if (typeof b.scale === "number") o.scale.setScalar(b.scale); else o.scale.set(...(b.scale ?? [1, 1, 1]));
    o.updateMatrix();
    let g = b.g.clone().applyMatrix4(o.matrix);
    if (g.index) g = g.toNonIndexed();
    for (const a of Object.keys(g.attributes)) if (a !== "position" && a !== "normal") g.deleteAttribute(a);
    col.set(C[b.c]);
    const n = g.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    gs.push(g);
  }
  return mergeGeometries(gs, false)!;
}
const own = new Map<string, THREE.MeshStandardMaterial>();
const variant = (key: string, color: ColorName, fin: Finish, change: (m: THREE.MeshStandardMaterial) => void) => {
  let m = own.get(key);
  if (!m) { m = mat(color, fin).clone(); m.name = key; change(m); own.set(key, m); }
  return m;
};
/** palette colours per vertex; the material itself is white */
const paintMat = (fin: Finish) => variant(`paint|${fin}`, "porcelain", fin, (m) => { m.color.set("#ffffff"); m.vertexColors = true; });
/** adds a view-angle fade: puffs dissolve at their edge, bubbles only show their edge */
const edgeFade = (m: THREE.MeshStandardMaterial, code: string) => {
  m.transparent = true; m.depthWrite = false;
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>",
      `#include <dithering_fragment>\n float vf = clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0);\n ${code}`);
  };
  m.customProgramCacheKey = () => code;
};
const steamMat = () => variant("steam", "porcelain", "matte", (m) => { m.opacity = 0.62; m.emissive.set(C.porcelain); m.emissiveIntensity = 0.25; edgeFade(m, "gl_FragColor.a *= vf * vf;"); });
const bubbleMat = () => variant("bubble", "porcelain", "gloss", (m) => { m.opacity = 1; m.emissive.set(C.porcelain); m.emissiveIntensity = 0.2; edgeFade(m, "gl_FragColor.a *= 0.38 + 0.62 * pow(1.0 - vf, 1.4);"); });

/** a named moving child */
const mv = (parent: THREE.Object3D, name: string): THREE.Group => { const g = new THREE.Group(); g.name = `mv-${name}`; parent.add(g); return g; };
/** instanced particles with fixed bounds, so nothing is measured or culled wrongly */
function swarm(parent: THREE.Object3D, name: string, g: THREE.BufferGeometry, m: THREE.Material, n: number, lo: P3, hi: P3): THREE.InstancedMesh {
  const im = new THREE.InstancedMesh(g, m, n);
  im.name = `mv-${name}`; im.castShadow = false; im.receiveShadow = false;
  im.boundingBox = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi));
  im.boundingSphere = im.boundingBox.getBoundingSphere(new THREE.Sphere());
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parent.add(im);
  return im;
}
const M4 = new THREE.Matrix4();
/** writes one instance: place and scale, no rotation, no allocation */
const setI = (im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy = sx, sz = sx) => {
  M4.makeScale(sx, sy, sz); M4.setPosition(x, y, z); im.setMatrixAt(i, M4);
};
/** copy of a shape with every point moved, normals rebuilt */
function reshape(g: THREE.BufferGeometry, fn: (p: THREE.Vector3) => void): THREE.BufferGeometry {
  const o = g.clone(), a = o.getAttribute("position") as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); fn(v); a.setXYZ(i, v.x, v.y, v.z); }
  o.computeVertexNormals();
  return o;
}
/** the same outline with n evenly spaced points */
function even(o: Outline, n: number): Outline {
  const m = o.pts.length, run = [0];
  for (let i = 0; i < m; i++) { const a = o.pts[i]!, b = o.pts[(i + 1) % m]!; run.push(run[i]! + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const pts: [number, number][] = [], nor: [number, number][] = [];
  for (let k = 0, i = 0; k < n; k++) {
    const s = (k / n) * run[m]!;
    while (run[i + 1]! < s) i++;
    const f = (s - run[i]!) / (run[i + 1]! - run[i]!), j = (i + 1) % m, a = o.pts[i]!, b = o.pts[j]!, p = o.nor[i]!, q = o.nor[j]!;
    const nx = p[0] + (q[0] - p[0]) * f, nz = p[1] + (q[1] - p[1]) * f, l = Math.hypot(nx, nz);
    pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); nor.push([nx / l, nz / l]);
  }
  return { pts, nor, key: `ev${o.key}|${n}` };
}
/** shell with soft upright ribs, like inflated staves. rings = [offset, y, rib depth], bottom to top */
function ribbed(o: Outline, ribs: number, rings: [number, number, number][], per = 4): THREE.BufferGeometry {
  const e = even(o, ribs * per), n = e.pts.length, pos: number[] = [], idx: number[] = [];
  for (const [off, y, dep] of rings) e.pts.forEach((p, i) => { const d = off + dep * (Math.abs(Math.sin((Math.PI * i) / per)) - 1), q = e.nor[i]!; pos.push(p[0] + q[0] * d, y, p[1] + q[1] * d); });
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** points of a round roll: centre (off, y), half axes, angles in degrees, 0 = outwards, 90 = up */
const roll = (off: number, y: number, rx: number, ry: number, from: number, to: number, n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [off + Math.cos(a) * rx, y + Math.sin(a) * ry]; });

/* ---------- 1. spa tub ---------- */
const TUB_Z = -0.09, WATER_Y = 0.44;
function duck(): Bit[] {
  // one soft body that sweeps up into the tail
  const body = reshape(sph(1, 12, 7), (p) => {
    const back = Math.max(0, -p.z), x = p.x * (1 - 0.35 * back * back), y = p.y * (p.y < 0 ? 0.75 : 0.82);
    p.set(x * 0.105, y * 0.09 + Math.pow(back, 2.4) * 0.075, p.z * 0.14);
  });
  const wing = reshape(sph(1, 6, 4), (p) => p.set(p.x * 0.03, p.y * 0.045 + Math.max(0, -p.z) * 0.02, p.z * 0.07));
  const bill = reshape(sph(1, 7, 4), (p) => p.set(p.x * 0.042, p.y * 0.017 - p.z * p.z * 0.004, p.z * 0.045));
  return [
    { g: body, c: "butter", at: [0, 0.035, 0] },
    { g: sph(0.082, 11, 7), c: "butter", at: [0, 0.165, 0.055] },
    { g: wing, c: "butter", at: [0.088, 0.045, -0.03], rot: [0, 0.16, -0.3] }, { g: wing, c: "butter", at: [-0.088, 0.045, -0.03], rot: [0, -0.16, 0.3] },
    { g: bill, c: "apricot", at: [0, 0.152, 0.135], rot: [-0.12, 0, 0] },
    { g: sph(0.016, 6, 4), c: "ink", at: [0.043, 0.188, 0.121], scale: [1, 1.15, 0.7] }, { g: sph(0.016, 6, 4), c: "ink", at: [-0.043, 0.188, 0.121], scale: [1, 1.15, 0.7] },
  ];
}
/** rolled towel lying along z, turns visible at both ends, origin at its lowest line */
function towelRoll(r: number, len: number): THREE.BufferGeometry {
  const h = len / 2, end: [number, number][] = [[0, h - 0.004], [r * 0.2, h + 0.004], [r * 0.32, h - 0.014], [r * 0.46, h + 0.004], [r * 0.6, h + 0.002], [r * 0.7, h - 0.016], [r * 0.84, h], [r, h - 0.026]];
  const g = lathe([[0, -h], [r * 0.94, -h], [r, -h + 0.02], ...[...end].reverse()], 10).clone();
  return g.rotateX(Math.PI / 2).translate(0, r, 0);
}
const candleBits = (at: P3): Bit[] => [
  { g: lathe([[0.05, 0], [0.068, 0.012], [0.072, 0.06], [0.07, 0.1], [0.062, 0.11], [0.054, 0.1], [0, 0.092]], 13), c: "cream", at },
  { g: cyl(0.006, 0.006, 0.035, 4), c: "charcoal", at: [at[0], at[1] + 0.108, at[2]] },
];

export function buildSpaTub(): Piece {
  const g = new THREE.Group(), z0 = TUB_Z;
  const S = squircle(2.16, 1.62, 2.8, 120), O = bends(S, 36);
  // hollow basin: rolled rim, inner wall, seat all round, floor
  put(g, loft(O, [[-0.03, 0.44], ...roll(0, 0.5, 0.12, 0.075, -50, 200, 7), [-0.128, 0.38], [-0.2, 0.175], [-0.5, 0.15]], { capB: true }), mat("porcelain", "gloss"), { at: [0, 0, z0] });
  // ribbed, swelling shell
  put(g, ribbed(S, 26, [[-0.09, 0.15, 0], [-0.03, 0.235, 0.022], [0.018, 0.33, 0.042], [0.022, 0.41, 0.04], [-0.015, 0.47, 0.033]], 3), mat("sage", "satin"), { at: [0, 0, z0] });
  // oak plinth and step
  put(g, loft(O, [[0.018, 0], [0.022, 0.074], [0.005, 0.106], [-0.039, 0.122], [-0.045, 0.148], [-0.1, 0.166]]), mat("oak", "satin"), { at: [0, 0, z0] });
  put(g, loft(roundRect(1.36, 0.6, 0.16, 5), [[-0.004, 0], [0, 0.115], [-0.015, 0.15], [-0.05, 0.165]], { capB: true }), mat("oak", "satin"), { at: [0, 0, 0.73] });
  // brass tap: broad arched spout, two round handles
  const br = mat("brass", "metal"), tz = z0 - 0.8;
  put(g, loft(roundRect(0.56, 0.15, 0.074, 5), [[0, 0], [0, 0.018], [-0.014, 0.03]], { capB: true }), br, { at: [0, 0.565, tz] });
  put(g, pipe([[0, 0.57, 0], [0, 0.74, -0.012], [0, 0.88, 0.05], [0, 0.925, 0.17], [0, 0.87, 0.27], [0, 0.8, 0.29]], 0.034, 13, 9, 0.03, 0.5, [0, 2]), br, { at: [0, 0, tz], scale: [2, 1, 1] });
  for (const s of [-1, 1]) {
    put(g, cyl(0.026, 0.034, 0.08, 9, true), br, { at: [s * 0.2, 0.62, tz] });
    put(g, reshape(sph(0.056, 12, 6), (p) => { p.y *= 0.72; }), br, { at: [s * 0.2, 0.68, tz] });
  }
  mergeStatic(g);

  // soft goods and little things on an oak tray
  const props = mv(g, "props");
  const rest = reshape(cushion(0.46, 0.17, 0.32, 0.05, 2.6, 7), (p) => { p.y -= 1.5 * p.z * p.z + 0.12 * p.x * p.x; });
  const bits: Bit[] = [
    { g: rest, c: "sky", at: [-0.55, 0.645, z0 - 0.74], rot: [0.42, 0.16, 0] },
    { g: rest, c: "blush", at: [0.55, 0.645, z0 - 0.74], rot: [0.42, -0.16, 0] },
    { g: cyl(0.03, 0.034, 0.014, 10), c: "sky", at: [-0.2, 0.722, tz] }, { g: cyl(0.03, 0.034, 0.014, 10), c: "rose", at: [0.2, 0.722, tz] },
    { g: slab(roundRect(0.36, 0.62, 0.09, 4), 0.045, 0.018, 0.01, 1), c: "oak", at: [-1.02, 0.568, 0.1] },
    { g: towelRoll(0.075, 0.27), c: "blush", at: [-1.08, 0.61, 0.0], rot: [0, 0.1, 0] },
    { g: towelRoll(0.075, 0.27), c: "cream", at: [-0.925, 0.61, 0.0], rot: [0, 0.1, 0] },
    ...candleBits([-1.0, 0.612, 0.28]),
  ];
  put(props, paint(bits), paintMat("matte"));
  const flame = mv(g, "flame"); flame.position.set(-1.0, 0.74, 0.28);
  put(flame, lathe([[0, 0], [0.018, 0.012], [0.024, 0.03], [0.014, 0.058], [0, 0.085]], 7), mat("glowWarm", "glow"), { shadow: false });

  // water: a disc of rings whose height and normals are written every frame
  const RINGS = 4, SEG = 32, W = bends(squircle(2.16 - 0.245, 1.62 - 0.245, 2.8, 120), SEG);
  const wp = new Float32Array((RINGS * SEG + 1) * 3), wn = new Float32Array(wp.length), wi: number[] = [];
  for (let r = 0; r < RINGS; r++) for (let i = 0; i < SEG; i++) {
    const f = (r + 1) / RINGS, k = (r * SEG + i) * 3; wp[k] = W.pts[i]![0] * f; wp[k + 2] = W.pts[i]![1] * f;
    const a = r * SEG + i, b = r * SEG + ((i + 1) % SEG);
    if (r === 0) wi.push(RINGS * SEG, b, a); else wi.push(a - SEG, b - SEG, a, a, b - SEG, b);
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute("position", new THREE.BufferAttribute(wp, 3)); wg.setAttribute("normal", new THREE.BufferAttribute(wn, 3)); wg.setIndex(wi);
  const water = mv(g, "water"); water.position.set(0, WATER_Y, z0);
  const wm = put(water, wg, variant("bathwater", "water", "gloss", (m) => { m.transparent = true; m.opacity = 0.9; m.roughness = 0.16; m.envMapIntensity = 0.6; m.color.lerp(new THREE.Color(C.denim), 0.22); }), { shadow: false });
  wg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.3); wg.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -0.05, -0.8), new THREE.Vector3(1, 0.05, 0.8));
  wm.receiveShadow = true;
  const wave = (k: number, t: number) => {
    const A = 0.004 + 0.007 * k, s = 0.6 + 1.5 * k;
    for (let i = 0; i < wp.length; i += 3) {
      const x = wp[i]!, z = wp[i + 2]!, a = x * 7 + t * s * 1.3, b = z * 8.5 - t * s * 1.1, c = (x + z) * 5 + t * s * 0.8;
      wp[i + 1] = A * (Math.sin(a) + Math.sin(b) + Math.sin(c));
      const dx = A * (7 * Math.cos(a) + 5 * Math.cos(c)), dz = A * (8.5 * Math.cos(b) + 5 * Math.cos(c)), l = 1 / Math.sqrt(dx * dx + dz * dz + 1);
      wn[i] = -dx * l; wn[i + 1] = l; wn[i + 2] = -dz * l;
    }
    wg.getAttribute("position").needsUpdate = true; wg.getAttribute("normal").needsUpdate = true;
  };

  // foam: three grouped banks along the rim
  const foam = mv(g, "foam"); foam.position.set(0, WATER_Y, z0);
  const dome = new THREE.SphereGeometry(1, 9, 3, 0, TAU, 0, Math.PI * 0.56), fb: Bit[] = [];
  const bank = (list: [number, number, number][]) => { for (const [x, z, r] of list) fb.push({ g: dome, c: "porcelain", at: [x, r * 0.12, z], scale: [r, r * 0.86, r], rot: [0, x * 9, 0] }); };
  bank([[-0.7, 0.36, 0.13], [-0.54, 0.45, 0.115], [-0.82, 0.24, 0.085], [-0.56, 0.31, 0.08], [-0.4, 0.51, 0.075], [-0.69, 0.5, 0.075]]);
  bank([[0.77, 0.31, 0.12], [0.86, 0.17, 0.09], [0.65, 0.43, 0.095], [0.67, 0.26, 0.07], [0.52, 0.51, 0.065]]);
  bank([[0.05, 0.57, 0.085], [-0.07, 0.59, 0.065], [0.16, 0.6, 0.06]]);
  put(foam, paint(fb), paintMat("satin"), { shadow: false });

  const dk = mv(g, "duck"); dk.position.set(0.3, WATER_Y, z0 + 0.38); dk.rotation.y = 0.45;
  put(dk, paint(duck()), paintMat("satin"));

  // tap stream (only while running)
  const stream = mv(g, "stream"); stream.position.set(0, WATER_Y, tz + 0.29);
  put(stream, reshape(cyl(0.05, 0.062, 0.36, 10, true), (p) => { p.y += 0.18; p.z *= 0.42; }), variant("fall", "water", "gloss", (m) => { m.transparent = true; m.opacity = 0.8; m.depthWrite = false; }), { shadow: false });
  put(stream, torus(0.085, 0.016, 4, 14), mat("porcelain", "satin"), { rot: [Math.PI / 2, 0, 0], at: [0, 0.004, 0], shadow: false });

  const NB = 16, bub = swarm(g, "bubbles", sph(1, 7, 4), bubbleMat(), NB, [-0.95, 0.4, -0.7], [0.95, 0.85, 0.55]);
  const NS = 6, steam = swarm(g, "steam", sph(1, 6, 5), steamMat(), NS, [-1, 0.5, -0.7], [1, 1.6, 0.6]);
  steam.renderOrder = 2; bub.renderOrder = 1;

  const animate = (k: number, t: number) => {
    const e = clamp01(k);
    wave(e, t);
    const bob = Math.sin(t * 1.6) * (0.006 + 0.008 * e);
    foam.position.y = WATER_Y + bob * 0.6; foam.scale.set(1, 0.72 + 0.28 * e + Math.sin(t * 2.3) * 0.04 * e, 1);
    dk.position.y = WATER_Y + bob; dk.rotation.set(Math.sin(t * 1.3) * 0.05, 0.45 + Math.sin(t * 0.5) * 0.2, Math.sin(t * 1.7) * 0.06);
    flame.scale.set(1 + Math.sin(t * 11) * 0.06, 1 + Math.sin(t * 7.3) * 0.12, 1);
    const on = e > 0.02;
    stream.visible = bub.visible = steam.visible = on;
    if (!on) return;
    stream.scale.set(e * (1 + Math.sin(t * 17) * 0.05), 1, e * (1 + Math.sin(t * 13) * 0.07));
    // two jets, one in front of each bather: bubbles swell on the surface, lift off and pop
    for (let i = 0; i < NB; i++) {
      const p = frac(t * (0.26 + rnd(i, 3) * 0.16) + rnd(i)), side = i % 2 ? 1 : -1, a = rnd(i, 1) * TAU, d = Math.sqrt(rnd(i, 2)) * 0.27;
      const R = (0.026 + rnd(i, 4) * 0.032) * smooth(p * 4) * (p > 0.93 ? 1 + (p - 0.93) * 6 : 1) * (p > 0.985 ? 0 : 1) * e, up = Math.max(0, p - 0.3);
      setI(bub, i, side * 0.5 + Math.cos(a) * d + Math.sin(t * 2 + i) * 0.03 * up * 2, WATER_Y + R * 0.4 + up * (0.28 + rnd(i, 5) * 0.2), z0 + 0.12 + Math.sin(a) * d * 0.7 + Math.cos(t * 1.7 + i * 2) * 0.02, R, R * (1 + Math.sin(t * 9 + i) * 0.07), R);
    }
    bub.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < NS; i++) {
      const p = frac(t * 0.09 + i / NS), s = (0.13 + 0.16 * p) * smooth(p * 4) * smooth((1 - p) * 2.6) * e;
      setI(steam, i, -0.75 + ((i * 0.41) % 1) * 1.5 + Math.sin(t * 0.5 + i) * 0.05, 0.62 + p * 0.75, z0 - 0.1 + rnd(i, 6) * 0.5, s * 1.25, s * 0.9, s);
    }
    steam.instanceMatrix.needsUpdate = true;
  };
  animate(0, 0);
  const seatZ = z0 - 0.4;
  const anchors: Anchor[] = [
    { name: "spa-tuan", at: [-0.52, 0.18, seatZ], facing: 0, pose: "spa", approach: [-0.52, 1.4] },
    { name: "spa-shu", at: [0.52, 0.18, seatZ], facing: 0, pose: "spa", approach: [0.52, 1.4] },
    { name: "edge-left", at: [-0.36, 0.575, z0 + 0.84], facing: 0, pose: "sit", approach: [-0.36, 1.45] },
    { name: "edge-right", at: [0.36, 0.575, z0 + 0.84], facing: 0, pose: "sit", approach: [0.36, 1.45] },
  ];
  trim(g);
  return piece("spa-tub", g, { label: "SPA 大浴缸", footprint: [2.4, 2.08], height: 0.96, anchors }, animate);
}

/* ---------- 2. toilet ---------- */
/** flat spiral arms, tapering towards the middle, radius 1 */
function swirlArms(arms: number, turn: number, width: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], N = 12;
  for (let a = 0; a < arms; a++) for (let i = 0; i <= N; i++) {
    const f = i / N, an = (a / arms) * TAU + f * turn, r = 1 - 0.82 * f, w = width * Math.sin(Math.PI * Math.min(1, f * 0.85 + 0.12)) * (1 - 0.45 * f);
    for (const [e, y] of [[w, 0], [0, 0.05], [-w, 0]] as const) pos.push(Math.cos(an) * (r + e), y, Math.sin(an) * (r + e));
    if (i < N) { const b = (a * (N + 1) + i) * 3; for (const o of [0, 1]) idx.push(b + o, b + o + 1, b + o + 3, b + o + 1, b + o + 4, b + o + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (g.getAttribute("normal").getY(1) < 0) { for (let i = 0; i < idx.length; i += 3) { const q = idx[i]!; idx[i] = idx[i + 1]!; idx[i + 1] = q; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}

export function buildToilet(accent: ColorName = "sage"): Piece {
  const g = new THREE.Group(), china = mat("porcelain", "gloss"), br = mat("brass", "metal"), tint = mat(accent, "satin"), bz = 0.105, hz = -0.112;
  const O = squircle(0.42, 0.5, 2.25, 36, -0.1);
  // bowl on a waisted foot, really hollow
  put(g, loft(O, [[-0.085, 0, 1, -0.045], [-0.07, 0.016, 1, -0.045], [-0.075, 0.05, 1, -0.045], [-0.1, 0.12, 1, -0.04], [-0.085, 0.19, 1, -0.025], [-0.035, 0.26, 1, -0.008], [-0.004, 0.32], [0, 0.35], [-0.012, 0.366], [-0.045, 0.37], [-0.062, 0.355], [-0.075, 0.28], [-0.105, 0.215], [-0.15, 0.19]], { capB: true }), china, { at: [0, 0, bz] });
  // back body that carries the tank
  put(g, loft(roundRect(0.28, 0.28, 0.09, 4), [[-0.012, 0, 1, 0.03], [0.004, 0.016, 1, 0.03], [-0.002, 0.05, 1, 0.03], [-0.026, 0.13, 1, 0.025], [-0.014, 0.23], [-0.012, 0.3], [-0.03, 0.335]], { capB: true }), china, { at: [0, 0, -0.205] });
  put(g, loft(roundRect(0.43, 0.165, 0.07, 5), [[-0.045, 0.325], [-0.012, 0.345], [0.004, 0.385], [0.012, 0.5], [0.008, 0.64], [-0.002, 0.73]], { capA: true }), china, { at: [0, 0, -0.27] });
  put(g, slab(roundRect(0.5, 0.2, 0.085, 6), 0.062, 0.03, 0.012), china, { at: [0, 0.724, -0.27] });
  // seat ring
  put(g, loft(O, [[-0.004, 0.372], [0.012, 0.378], [0.016, 0.394], [0.004, 0.41], [-0.025, 0.417], [-0.06, 0.408], [-0.076, 0.39], [-0.074, 0.372]]), tint, { at: [0, 0, bz] });
  put(g, cyl(0.046, 0.05, 0.016, 16), br, { at: [0.155, 0.79, -0.272] });
  for (const s of [-1, 1]) put(g, caps(0.019, 0.045, 3, 8), br, { at: [s * 0.095, 0.428, hz - 0.014], rot: [0, 0, Math.PI / 2] });
  put(g, slab(squircle(0.29, 0.36, 2.2, 24, -0.1), 0.012, 0.002, 0.002, 1), mat("water", "gloss"), { at: [0, 0.232, bz], shadow: false });
  mergeStatic(g);

  const lid = mv(g, "lid"); lid.position.set(0, 0.424, hz);
  put(lid, loft(squircle(0.42, 0.47, 2.25, 36, -0.1), [[-0.055, 0.009], [-0.038, -0.002], [-0.008, 0], [0.008, 0.01], [0.008, 0.024], [-0.004, 0.034], [-0.05, 0.043], [-0.13, 0.047]], { capA: true, capB: true }), tint, { at: [0, 0, 0.243] });
  const button = mv(g, "button"); button.position.set(0.155, 0.797, -0.272);
  put(button, lathe([[0, 0.02], [0.02, 0.018], [0.032, 0.01], [0.035, -0.012]].reverse() as [number, number][], 14), br);
  // two sets of arms take turns: each spins inwards while the next one starts at the edge
  const whirl = mv(g, "whirl"); whirl.position.set(0, 0.2475, bz); whirl.scale.set(1, 1, 1.22);
  const arms = swirlArms(3, 2.6, 0.17), sets = [0, 1].map((i) => { const m = mv(whirl, `set${i}`); put(m, arms, mat(i ? "sky" : "porcelain", "satin"), { shadow: false }); return m; });

  const extras = {
    /** 0 = open, leaning on the tank; 1 = closed */
    lid: (k: number) => { lid.rotation.x = -1.62 * (1 - smooth(k)); },
  };
  const animate = (k: number, t: number) => {
    const e = clamp01(k);
    button.position.y = 0.797 - 0.013 * Math.sin(Math.PI * e);
    whirl.visible = e > 0.03;
    if (!whirl.visible) return;
    for (let i = 0; i < 2; i++) {
      const p = frac(t * 0.9 + i * 0.5), s = 0.135 * smooth(p * 3.5) * (1 - 0.7 * p) * smooth(e * 2);
      sets[i]!.scale.set(s, 0.135 * 0.8, s); sets[i]!.rotation.y = -t * 7 - p * 3 - i; sets[i]!.position.y = 0.002 * i;
    }
  };
  extras.lid(0); animate(0, 0);
  trim(g);
  const p = piece("toilet", g, {
    label: "馬桶沖水", footprint: [0.52, 0.74], height: 0.9,
    anchors: [
      { name: "sit", at: [0, 0.415, 0.13], facing: 0, pose: "sit", approach: [0, 0.75] },
      { name: "flush", at: [0, 0, 0.65], facing: Math.PI, pose: "stand", approach: [0, 0.75] },
    ],
  }, animate);
  p.userData.extras = extras;
  return p;
}

/* ---------- 3. paper stand ---------- */
/** paper roll with a hollow core, axis along y, centred */
const paperRoll = (r: number, h: number, seg = 18) => { const y = h / 2; return lathe([[0.024, -y + 0.004], [r - 0.012, -y], [r, -y + 0.014], [r, y - 0.014], [r - 0.012, y], [0.024, y - 0.004], [0.024, -y + 0.004]], seg); };

export function buildPaperStand(): Piece {
  const g = new THREE.Group(), br = mat("brass", "metal"), oak = mat("oak", "satin"), px = -0.095, ry = 0.51;
  put(g, slab(squircle(0.3, 0.26, 2.6, 24), 0.04, 0.018, 0.006), oak);
  put(g, pipe([[px, 0.03, 0], [px, 0.3, 0], [px, 0.62, 0]], 0.016, 3, 8), br);
  put(g, sph(0.034, 12, 9), oak, { at: [px, 0.645, 0] });
  put(g, pipe([[px, ry, 0], [0, ry, 0], [0.115, ry, 0]], 0.014, 2, 8), br);
  put(g, sph(0.026, 10, 7), br, { at: [0.122, ry, 0] });
  put(g, cyl(0.022, 0.026, 0.02, 10), br, { at: [px, 0.045, 0] });
  // spare roll on its peg
  put(g, paperRoll(0.078, 0.14), mat("porcelain", "matte"), { at: [0.035, 0.112, 0.01] });
  put(g, cyl(0.02, 0.02, 0.15, 10), oak, { at: [0.035, 0.112, 0.01] }); put(g, sph(0.025, 10, 6), oak, { at: [0.035, 0.187, 0.01] });
  mergeStatic(g);
  const rollG = mv(g, "roll"); rollG.position.set(0.018, ry, 0.0);
  put(rollG, paperRoll(0.08, 0.145), mat("porcelain", "matte"), { rot: [0, 0, Math.PI / 2] });
  put(rollG, cyl(0.03, 0.03, 0.15, 10), mat("sand", "matte"), { rot: [0, 0, Math.PI / 2] });
  mergeStatic(rollG);
  // loose sheet: hangs from the front of the roll, soft wave, a little flare at the end
  const sheet = mv(g, "sheet"); sheet.position.set(0.018, ry, 0.078);
  put(sheet, reshape(new THREE.BoxGeometry(0.135, 0.17, 0.01, 2, 6, 1), (p) => { const f = 0.5 - p.y / 0.17; p.y -= 0.085; p.z += 0.012 * Math.sin(f * 4.2) + 0.03 * f * f; p.x *= 1 - 0.05 * Math.pow(f, 6); }), mat("porcelain", "matte"));
  const extras = {
    /** 0 = as it hangs, 1 = pulled: the roll turns and the sheet grows, with a small tug */
    pull: (k: number, t: number) => {
      const e = smooth(k), tug = Math.sin(t * 5) * 0.06 * e;
      rollG.rotation.x = e * 2.6 + tug * 3; sheet.scale.y = 1 + e * 1.05 + tug; sheet.rotation.x = -0.1 * e;
    },
  };
  extras.pull(0, 0);
  trim(g);
  const p = piece("paper-stand", g, { footprint: [0.3, 0.26], height: 0.68, anchors: [{ name: "take", at: [0, 0, 0.45], facing: Math.PI, pose: "stand", approach: [0, 0.5] }] });
  p.userData.extras = extras;
  return p;
}

/* ---------- 4. shower ---------- */
type Pt = [number, number];
/** arc points in XY, degrees */
const arc = (cx: number, cy: number, rad: number, from: number, to: number, n: number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]; });
/** rounded rectangle in XY, bottom centre at (x, y), counter-clockwise */
const rectPts = (w: number, h: number, rad: number, n = 4, x = 0, y = 0): Pt[] => [
  ...arc(x + w / 2 - rad, y + rad, rad, -90, 0, n), ...arc(x + w / 2 - rad, y + h - rad, rad, 0, 90, n), ...arc(x - w / 2 + rad, y + h - rad, rad, 90, 180, n), ...arc(x - w / 2 + rad, y + rad, rad, 180, 270, n)];
/** straight sides up to y1, half circle above, soft feet */
const archPts = (x: number, y0: number, w: number, y1: number, n = 16): Pt[] => [...arc(x + w / 2 - 0.08, y0 + 0.08, 0.08, -90, 0, 3), ...arc(x, y1, w / 2, 0, 180, n), ...arc(x - w / 2 + 0.08, y0 + 0.08, 0.08, 180, 270, 3)];
const shapeOf = (pts: Pt[]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
/** loft of an outline that stands in XY: profile = [outwards, z]; smooth all round, unlike an extrusion */
function standing(pts: Pt[], profile: Pt[], key: string): THREE.BufferGeometry {
  const q = [...pts].reverse(), n = q.length;
  const o: Outline = {
    key: `st${key}`, pts: q.map(([x, y]) => [x, -y]),
    nor: q.map((_, i) => { const a = q[(i + n - 1) % n]!, b = q[(i + 1) % n]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }),
  };
  return loft(o, profile).clone().rotateX(Math.PI / 2);
}
/** closed round rail along an outline that stands in XY */
function hoop(pts: Pt[], r: number, sides: number): THREE.BufferGeometry {
  const n = pts.length, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  pts.forEach(([x, y], i) => {
    const a = pts[(i + n - 1) % n]!, b = pts[(i + 1) % n]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ox = (b[1] - a[1]) / l, oy = -(b[0] - a[0]) / l;
    for (let j = 0; j < sides; j++) { const q = (j / sides) * TAU, c = Math.cos(q), s = Math.sin(q); pos.push(x + ox * c * r, y + oy * c * r, s * r); nor.push(ox * c, oy * c, s); }
  });
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + ((j + 1) % sides), c = ((i + 1) % n) * sides + j, d = ((i + 1) % n) * sides + ((j + 1) % sides); idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx);
  return g;
}
/** glass pane in a rounded brass frame, standing in XY, bottom centre at the origin; two soft light streaks */
function pane(to: THREE.Object3D, w: number, h: number, at: P3, ry = 0) {
  const f = new THREE.Group(); f.position.set(...at); f.rotation.y = ry; to.add(f);
  const t = 0.02;
  put(f, hoop(rectPts(w - t * 2, h - t * 2, 0.12, 5, 0, t), t, 7), mat("brass", "metal"));
  for (const s of [1, -1]) put(f, new THREE.ShapeGeometry(shapeOf(rectPts(w - t * 2, h - t * 2, 0.12, 3, 0, t))), mat("glass", "glass"), { at: [0, 0, s * 0.007], rot: [0, s > 0 ? 0 : Math.PI, 0], shadow: false });
  const shine = variant("shine", "porcelain", "gloss", (m) => { m.transparent = true; m.opacity = 0.34; m.depthWrite = false; m.side = THREE.DoubleSide; });
  for (const [x, len, wd] of [[-0.17, 0.62, 0.11], [0.02, 0.45, 0.05]] as const)
    put(f, new THREE.ShapeGeometry(shapeOf(rectPts(wd, len * h * 0.6, wd * 0.48, 3))), shine, { at: [x * w, h * 0.6 - len * 0.3, 0.012], rot: [0, 0, -0.42], shadow: false });
}

export function buildShower(): Piece {
  const W = 2.4, D = 1.5, g = new THREE.Group(), china = mat("porcelain", "gloss"), br = mat("brass", "metal"), sage = mat("sage", "satin"), oak = mat("oak", "satin");
  const FLOOR = 0.05, HX = 0.5, HZ = -0.12, HY = 1.8, back = -D / 2 + 0.03, face = back + 0.1;
  // tray with a soft lip, brass drain
  put(g, loft(roundRect(W, D, 0.17, 6), [[-0.008, 0], [0, 0.055], [-0.012, 0.078], [-0.034, 0.086], [-0.058, 0.077], [-0.1, FLOOR]], { capB: true }), china);
  put(g, lathe([[0.085, 0.004], [0.073, 0.02], [0.056, 0.011], [0.028, 0.011], [0, 0.02]], 15), br, { at: [0, FLOOR - 0.004, 0.12] });
  // back wall: thick porcelain panel with two arched sage niches, one for each of them
  const wallPts = rectPts(W - 0.06, 1.88, 0.18, 6, 0, 0.05), T = 0.1, face2 = shapeOf(rectPts(W - 0.12, 1.82, 0.15, 6, 0, 0.08));
  put(g, standing(wallPts, [[0, 0], [0, T - 0.03], [-0.009, T - 0.009], [-0.03, T]], "shwall"), china, { at: [0, 0, back] });
  for (const s of [-1, 1]) {
    const a = archPts(s * HX, 0.24, 0.84, 1.32);
    face2.holes.push(new THREE.Path([...a].reverse().map(([x, y]) => new THREE.Vector2(x, y))));
    put(g, standing(a, [[0.034, T - 0.004], [0.022, T + 0.015], [-0.012, T + 0.018], [-0.032, T - 0.006], [-0.032, 0.03]], `niche${s}`), china, { at: [0, 0, back] });
    put(g, new THREE.ShapeGeometry(shapeOf(a)), sage, { at: [0, 0, back + 0.045], shadow: false });
  }
  put(g, new THREE.ShapeGeometry(face2), china, { at: [0, 0, back + T] });
  // each niche: riser with a swan neck, big rain head, mixer with a round knob
  for (const s of [-1, 1]) {
    const x = s * HX, wz = back + 0.05;
    const neck = [...arc(wz + 0.05 + 0.17, 1.735, 0.17, 180, 90, 5), ...arc(HZ - 0.08, 1.825, 0.08, 90, 0, 3)];
    put(g, cyl(0.021, 0.021, 0.72, 7, true), br, { at: [x, 1.38, wz + 0.05] }); put(g, lathe([[0.02, -0.002], [0.032, 0.012], [0.032, 0.038], [0.02, 0.05]], 9), br, { at: [x, 1.71, wz + 0.05] });
    put(g, pipe(neck.map(([z, y]) => [x, y, z] as P3), 0.021, 13, 7, 0.021, 0.5, [0, 0]), br);
    put(g, lathe([[0, -0.03], [0.155, -0.029], [0.179, -0.012], [0.17, 0.013], [0.09, 0.024], [0.036, 0.034], [0.018, 0.05]], 21), br, { at: [x, HY, HZ] });
    put(g, loft(roundRect(0.3, 0.1, 0.049, 4), [[0, 0], [0, 0.038], [-0.007, 0.053], [-0.022, 0.06]], { capB: true }), br, { at: [x, 1.02, wz], rot: [Math.PI / 2, 0, 0] });
    put(g, reshape(sph(0.058, 12, 7), (p) => { p.z *= 0.7; }), china, { at: [x, 1.02, wz + 0.095] });
    for (const q of [-1, 1]) put(g, sph(0.03, 8, 5), br, { at: [x + q * 0.105, 1.02, wz + 0.06] });
  }
  // sides
  for (const s of [-1, 1]) pane(g, 1.3, 1.72, [s * (W / 2 - 0.045), 0.085, 0.055], Math.PI / 2);
  // front: fixed pane on the left, the door runs on a rail in front of it
  pane(g, 1.12, 1.7, [-0.58, 0.085, D / 2 - 0.075]);
  put(g, pipe([[-W / 2 + 0.045, 1.865, D / 2 - 0.045], [0, 1.865, D / 2 - 0.045], [W / 2 - 0.045, 1.865, D / 2 - 0.045]], 0.02, 1, 7, 0.02, 0.5, [0, 0]), br);
  for (const s of [-1, 1]) put(g, sph(0.036, 8, 5), br, { at: [s * (W / 2 - 0.045), 1.865, D / 2 - 0.045] });
  // corner shelf
  put(g, slab({ ...squircle(0.36, 0.36, 2.6, 22), key: "cshelf" }, 0.045, 0.018, 0.01, 1), oak, { at: [W / 2 - 0.17, 0.9, face + 0.1] });
  mergeStatic(g);

  const props = mv(g, "props"), sx = W / 2 - 0.075, sy = 0.945;
  const bottle = (c: ColorName, x: number, z: number, h: number, r: number): Bit[] => [
    { g: lathe([[r * 0.92, 0], [r, 0.014], [r, h * 0.7], [r * 0.82, h * 0.88], [r * 0.4, h]], 11), c, at: [x, sy, z] },
    { g: lathe([[r * 0.52, 0], [r * 0.52, 0.04], [r * 0.4, 0.052], [0, 0.053]], 9), c: "porcelain", at: [x, sy + h - 0.004, z] },
  ];
  put(props, paint([
    ...bottle("sky", sx - 0.06, face + 0.07, 0.19, 0.045), ...bottle("blush", sx - 0.175, face + 0.065, 0.14, 0.05),
    { g: cushion(0.13, 0.075, 0.09, 0.02, 4, 5), c: "butter", at: [sx - 0.08, sy + 0.036, face + 0.19], rot: [0, 0.5, 0] },
  ]), paintMat("satin"));

  // sliding door: hangs on two rollers
  const door = mv(g, "door");
  pane(door, 1.14, 1.68, [0, 0.095, 0]);
  for (const s of [-1, 1]) { put(door, slab(squircle(0.1, 0.1, 2, 13), 0.034, 0.012, 0.004, 1), br, { at: [s * 0.36, 1.875, -0.012], rot: [Math.PI / 2, 0, 0] }); put(door, cyl(0.014, 0.014, 0.12, 6), br, { at: [s * 0.36, 1.81, 0.012] }); }
  put(door, pipe([[-0.46, 0.8, 0.02], [-0.46, 0.8, 0.06], [-0.46, 0.92, 0.07], [-0.46, 1.04, 0.06], [-0.46, 1.04, 0.02]], 0.02, 10, 7, 0.02, 0.5, [1, 1]), br);
  mergeStatic(door); door.position.z = D / 2 - 0.012;

  // water: drops, rings on the tray, foam round the feet, steam that also covers them
  const ND = 36, rain = swarm(g, "rain", reshape(sph(1, 4, 2), (p) => { const n = p.y > 0 ? 1 - p.y * 0.6 : 1; p.x *= n; p.z *= n; }), variant("rain", "water", "gloss", (m) => { m.color.lerp(new THREE.Color(C.porcelain), 0.25); m.emissive.set(C.water); m.emissiveIntensity = 0.2; }), ND * 2, [-0.8, 0, -0.5], [0.8, HY, 0.3]);
  // soft veil right under each head
  const veil = mv(g, "veil"), vg = lathe([[0.2, -0.36], [0.17, -0.2], [0.15, 0]], 14);
  put(veil, paint([-1, 1].map((s) => ({ g: vg, c: "water" as const, at: [s * HX, HY - 0.03, HZ] as P3 }))), variant("veil", "porcelain", "gloss", (m) => { m.color.set("#ffffff"); m.vertexColors = true; m.transparent = true; m.opacity = 0.42; m.depthWrite = false; m.side = THREE.DoubleSide; }), { shadow: false });
  const NR = 3, rings = swarm(g, "rings", torus(1, 0.09, 3, 12).clone().rotateX(Math.PI / 2), mat("porcelain", "satin"), NR * 2, [-1, 0, -0.6], [1, 0.1, 0.5]);
  const NF = 7, suds = swarm(g, "suds", new THREE.SphereGeometry(1, 8, 2, 0, TAU, 0, Math.PI / 2), mat("porcelain", "matte"), NF * 2, [-1, 0, -0.6], [1, 0.2, 0.6]);
  const mist = variant("mist", "porcelain", "matte", (m) => { m.opacity = 0.94; m.emissive.set(C.porcelain); m.emissiveIntensity = 0.22; edgeFade(m, "gl_FragColor.a *= vf * sqrt(vf);"); });
  // [x, y, z, size]: a bank in front of the bodies, thinner at the sides, a few rising puffs
  const CLOUD: P3[] = [[-0.62, 0.5, 0.2], [-0.32, 0.56, 0.24], [0, 0.48, 0.24], [0.32, 0.55, 0.24], [0.62, 0.5, 0.2], [-0.72, 0.82, 0.14], [-0.46, 0.86, 0.22], [-0.14, 0.8, 0.22], [0.2, 0.84, 0.22], [0.5, 0.87, 0.22], [0.74, 0.8, 0.14], [-0.02, 0.9, 0.02], [-0.86, 0.62, -0.06], [0.86, 0.62, -0.06]], NU = 5;
  const steam = swarm(g, "steam", sph(1, 6, 5), mist, CLOUD.length + NU, [-1.1, 0.1, -0.5], [1.1, 1.9, 0.6]);
  steam.renderOrder = 1; rain.renderOrder = 0;

  const extras = {
    /** 0 = open (door in front of the fixed pane), 1 = closed */
    door: (k: number) => { door.position.x = -0.575 + 1.135 * smooth(k); },
  };
  const animate = (k: number, t: number) => {
    const e = clamp01(k), on = e > 0.02;
    veil.visible = rain.visible = rings.visible = suds.visible = steam.visible = on;
    if (!on) return;
    for (let i = 0; i < ND * 2; i++) {
      const side = i % 2 ? HX : -HX, p = frac(t * 1.35 + rnd(i)), a = rnd(i, 1) * TAU, d = (i % 3 ? 0.13 + 0.05 * rnd(i, 2) + p * 0.13 : 0.16 * rnd(i, 2)), s = e * (0.8 + 0.4 * rnd(i, 3));
      setI(rain, i, side + Math.cos(a) * d, HY - 0.06 - p * (HY - 0.06 - FLOOR - 0.05), HZ + Math.sin(a) * d, 0.017 * s, (0.05 + 0.05 * p) * s);
    }
    for (let i = 0; i < NR * 2; i++) {
      const side = i % 2 ? HX : -HX, p = frac(t * 0.9 + Math.floor(i / 2) / NR + (i % 2) * 0.17), r = (0.1 + 0.24 * p) * e, h = 0.12 * (1 - p) * e;
      setI(rings, i, side, FLOOR + 0.006, HZ, r, h, r);
    }
    for (let i = 0; i < NF * 2; i++) {
      const side = i % 2 ? HX : -HX, a = i * 2.4, r = (0.045 + 0.035 * rnd(i, 7)) * e * (1 + Math.sin(t * 2.6 + i) * 0.1);
      setI(suds, i, side + Math.cos(a) * (0.2 + 0.09 * rnd(i, 8)), FLOOR, HZ + 0.04 + Math.sin(a) * (0.17 + 0.09 * rnd(i, 9)), r, r * 0.6);
    }
    for (let i = 0; i < CLOUD.length; i++) {
      const c = CLOUD[i]!, s = (0.27 + 0.04 * rnd(i, 4)) * smooth(e * 1.2 - 0.1 * rnd(i, 5)) * (1 + Math.sin(t * 0.9 + i * 1.9) * 0.06);
      setI(steam, i, c[0] + Math.sin(t * 0.55 + i * 1.3) * 0.045, c[1] + Math.sin(t * 0.7 + i * 2.1) * 0.035, c[2], s * 1.12, s * 0.94, s);
    }
    for (let i = 0; i < NU; i++) {
      const p = frac(t * 0.12 + i / NU), s = (0.17 + 0.1 * p) * smooth(p * 4) * smooth((1 - p) * 2.4) * e;
      setI(steam, CLOUD.length + i, -0.8 + ((i * 0.43) % 1) * 1.6, 0.95 + p * 0.7, 0.05 + 0.2 * rnd(i, 6), s * 1.2, s * 0.9, s);
    }
    rain.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = suds.instanceMatrix.needsUpdate = steam.instanceMatrix.needsUpdate = true;
  };
  extras.door(0); animate(0, 0);
  trim(g);
  const p = piece("shower", g, {
    label: "站立式淋浴", footprint: [W, D], height: 1.95,
    anchors: [
      { name: "shower-tuan", at: [-HX, FLOOR, HZ], facing: 0, pose: "stand", approach: [0.36, 1.12] },
      { name: "shower-shu", at: [HX, FLOOR, HZ], facing: 0, pose: "stand", approach: [0.88, 1.12] },
      { name: "towel-tuan", at: [-0.4, 0, 1.12], facing: Math.PI, pose: "stand", approach: [-0.4, 1.2] },
      { name: "towel-shu", at: [0.4, 0, 1.12], facing: Math.PI, pose: "stand", approach: [0.4, 1.2] },
    ],
  }, animate);
  p.userData.extras = extras;
  return p;
}
