/* The open-air cinema: a small garden stage with the screen, and the film projector on its tripod.
   Original geometry from three.js. The picture is one flat plane, "mv-screen", with UV 0..1 and its own material. */
import * as THREE from "three";
import { C, cyl, lathe, mat, mergeStatic, piece, put, rbox, sph, torus, type Piece } from "../shared/kit";
import { atOnce } from "./types";
import { makeFilm } from "./film";
import { creased, stick } from "./seats";
import { VIDEO_CLIPS } from "../../engine/assetManifest";
import { createVideoScreen } from "../../engine/videoScreen";

/** picture size and the height of its lower edge */
export const PICTURE = { w: 5, h: 2.8125, y: 0.85 } as const;

/** Shared look, own copy: for surfaces that need both sides or that glow at night. */
function own(m: THREE.MeshStandardMaterial, over: Partial<THREE.MeshStandardMaterialParameters> = {}) { const q = m.clone(); q.setValues(over); return q; }

/** Cloth from a function: u across 0..1, v down 0..1. */
function cloth(nu: number, nv: number, f: (u: number, v: number) => [number, number, number]) {
  const p: number[] = [], uv: number[] = [], ix: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv)); uv.push(i / nu, 1 - j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}
/** Rounded rectangle outline. */
function rounded<T extends THREE.Path>(s: T, w: number, h: number, r: number): T {
  const x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
/** Extruded shape with one bevel step, shaded round: fewer triangles than several flat steps, and softer. */
const soft = (g: THREE.BufferGeometry) => { const q = creased(g, 0.9); q.clearGroups(); return q; };
/** A frame with soft, rounded edges; its back lies at z = 0. */
function frameGeo(w: number, h: number, bar: number, depth: number, r: number, bevel: number, seg = 3) {
  const b = bevel, s = rounded(new THREE.Shape(), w - 2 * b, h - 2 * b, r);
  s.holes.push(rounded(new THREE.Path(), w - 2 * bar + 2 * b, h - 2 * bar + 2 * b, Math.max(0.03, r - bar * 0.55)));
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: seg, steps: 1 });
  g.translate(0, 0, b); return soft(g);
}
/** A cord straight through the given points, three-sided and shaded round. */
function cord(pts: THREE.Vector3[], r: number) {
  const p: number[] = [], n: number[] = [], ix: number[] = [], t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1);
  pts.forEach((q, i) => { t.copy(pts[Math.min(pts.length - 1, i + 1)]!).sub(pts[Math.max(0, i - 1)]!).normalize(); a.crossVectors(z, t).normalize(); b.crossVectors(t, a);
    for (let k = 0; k < 4; k++) { const w = (k / 3) * Math.PI * 2 + Math.PI / 6, c = Math.cos(w), s = Math.sin(w), x = a.x * c + b.x * s, y = a.y * c + b.y * s, zz = a.z * c + b.z * s; p.push(q.x + x * r, q.y + y * r, q.z + zz * r); n.push(x, y, zz); }
    if (i) for (let k = 0; k < 3; k++) { const e = i * 4 + k, f = e - 4; ix.push(f, f + 1, e, e, f + 1, e + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((p.length / 3) * 2).fill(0), 2)); g.setIndex(ix); return g;
}
/** without the zero-area triangles a lathe leaves on its axis */
function tidy(src: THREE.BufferGeometry) {
  const g = src.clone(), ix = g.index!, p = g.attributes.position!, keep: number[] = [], A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
  for (let i = 0; i < ix.count; i += 3) { const [a, b, c] = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; A.fromBufferAttribute(p, a); B.fromBufferAttribute(p, b).sub(A); D.fromBufferAttribute(p, c).sub(A); if (B.cross(D).lengthSq() > 1e-14) keep.push(a, b, c); }
  g.setIndex(keep); return g;
}
/** a rod from a to b */
function rod(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, m: THREE.Material, seg = 10) {
  const d = b.clone().sub(a), q = put(parent, cyl(r1, r0, d.length(), seg), m);
  q.position.copy(a).addScaledVector(d, 0.5); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return q;
}
/** A clipped shrub: one closed ball pushed out into soft lobes. */
let shrub: THREE.BufferGeometry | null = null;
function shrubGeo() {
  if (shrub) return shrub;
  const g = new THREE.SphereGeometry(1, 14, 9), p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), lobes: THREE.Vector3[] = [];
  for (let i = 0; i < 17; i++) { const y = 1 - ((i + 0.5) / 17) * 1.75, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996; lobes.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let d = 0; for (const l of lobes) d = Math.max(d, v.dot(l)); const k = 0.83 + 0.2 * Math.sqrt(Math.max(0, 1 - Math.min(1, Math.acos(Math.min(1, d)) / 0.52) ** 2)); p.setXYZ(i, v.x * k, v.y * k * 0.96, v.z * k); }
  g.computeVertexNormals();
  const n = g.attributes.normal as THREE.BufferAttribute; for (let j = 0; j <= 9; j++) { const a = j * 15, b = a + 14; v.fromBufferAttribute(n, a); const w = new THREE.Vector3().fromBufferAttribute(n, b); v.add(w).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } // close the seam
  return (shrub = g);
}
function planter(parent: THREE.Object3D, x: number, z: number, seed: number) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  put(g, lathe([[0.14, 0], [0.188, 0.2], [0.224, 0.285], [0.216, 0.325], [0.16, 0.31]], 12), mat("cream", "satin"));
  put(g, torus(0.198, 0.012, 3, 12), mat("brass", "metal"), { at: [0, 0.225, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  put(g, shrubGeo(), mat("leaf"), { at: [0, 0.5, 0], rot: [0, seed, 0], scale: 0.255 });
  const up = new THREE.Vector3(0, 1, 0), rose = tidy(lathe([[0.014, 0], [0.058, 0.022], [0.034, 0.054], [0, 0.036]], 7));
  for (let i = 0; i < 6; i++) { // little roses, set into the leaves
    const a = i * 2.4 + seed, y = 0.12 + (i % 3) * 0.34, r = Math.sqrt(1 - y * y), d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const f = put(g, rose, mat(i % 2 ? "blush" : "rose"), { at: [d.x * 0.236, 0.5 + d.y * 0.228, d.z * 0.236], shadow: false }); f.quaternion.setFromUnitVectors(up, d);
  }
}

/** Screen on its little stage. Front +Z. userData.update(t, night) runs the film, userData.setNight(n) sets the glow. */
export function buildScreen(): Piece { return atOnce(growScreen()); }
/** The same in steps of a few hundredths of a second. */
export function* growScreen(): Generator<void, Piece> {
  const g = new THREE.Group(), wood = mat("walnut", "satin"), cream = mat("cream", "satin"), brass = mat("brass", "metal");
  const rose = own(mat("rose", "fabric"), { side: THREE.DoubleSide }), bulb = own(mat("glowWarm", "glow"), { emissive: new THREE.Color(C.butter), emissiveIntensity: 0.45 });
  const top = PICTURE.y + PICTURE.h, mid = PICTURE.y + PICTURE.h / 2, PX = 2.9, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), bar = new THREE.BoxGeometry(1, 1, 1);

  /* stage: a plank deck on a panelled cream base */
  put(g, rbox(6.1, 0.075, 0.82, 0.026, 1), mat("honey", "satin"), { at: [0, 0.265, 0.1] });
  const line = new THREE.PlaneGeometry(1, 1); for (const z of [-0.035, 0.235]) put(g, line, wood, { at: [0, 0.3032, z], rot: [-Math.PI / 2, 0, 0], scale: [6.04, 0.012, 1], shadow: false });
  put(g, bar, cream, { at: [0, 0.125, 0.12], scale: [5.9, 0.21, 0.66] });
  for (let i = 0; i < 17; i++) put(g, line, mat("sand"), { at: [(i - 8) * 0.34, 0.13, 0.4525], scale: [0.014, 0.17, 1], shadow: false });
  put(g, rbox(5.98, 0.045, 0.76, 0.02, 1), wood, { at: [0, 0.0235, 0.12] });

  /* turned posts, feet, finials, braces */
  const post = lathe([[0.17, 0], [0.17, 0.05], [0.105, 0.12], [0.1, 0.3], [0.125, 0.37], [0.09, 0.44], [0.084, 0.6], [0.098, 1.6], [0.082, 3.5], [0.112, 3.58], [0.085, 3.66], [0.085, 4.05], [0.115, 4.1], [0.06, 4.17]], 9);
  for (const s of [-1, 1]) {
    put(g, post, wood, { at: [s * PX, 0, -0.06] });
    put(g, torus(0.121, 0.015, 3, 10), brass, { at: [s * PX, 0.37, -0.06], rot: [Math.PI / 2, 0, 0], shadow: false }); put(g, torus(0.108, 0.014, 3, 10), brass, { at: [s * PX, 3.58, -0.06], rot: [Math.PI / 2, 0, 0], shadow: false });
    put(g, lathe([[0.05, 0], [0.034, 0.03], [0.07, 0.07], [0.092, 0.125], [0.07, 0.18], [0.024, 0.215], [0, 0.26]], 9), brass, { at: [s * PX, 4.15, -0.06] });
    rod(g, V(s * 2.42, 0.05, -0.43), V(s * 2.62, 2.35, -0.1), 0.042, 0.034, wood, 7); put(g, cyl(0.075, 0.085, 0.05, 10), wood, { at: [s * 2.42, 0.025, -0.41] });
  }
  for (const y of [1.15, 3.2]) put(g, stick(5.72, 0.09, 0.08, 0.025), wood, { at: [0, y, -0.13] });

  /* picture: back board, thick cream frame, thin brass lip */
  put(g, bar, wood, { at: [0, mid, -0.045], scale: [PICTURE.w + 0.2, PICTURE.h + 0.2, 0.07] });
  put(g, frameGeo(PICTURE.w + 0.36, PICTURE.h + 0.36, 0.185, 0.17, 0.2, 0.04, 2), cream, { at: [0, mid, -0.04] });
  put(g, frameGeo(PICTURE.w + 0.03, PICTURE.h + 0.03, 0.028, 0.06, 0.05, 0.01, 1), brass, { at: [0, mid, 0.0], shadow: false });
  yield;
  const film = makeFilm(), tex = new THREE.CanvasTexture(film.canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter;
  const clip = typeof document !== "undefined" && VIDEO_CLIPS.cinema ? createVideoScreen(VIDEO_CLIPS.cinema) : null;
  if (clip) clip.play();
  const pic = new THREE.MeshBasicMaterial({ map: typeof document === "undefined" ? null : (clip ? clip.texture : tex), toneMapped: false, name: "park-film" });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(PICTURE.w, PICTURE.h), pic); screen.name = "mv-screen"; screen.position.set(0, mid, 0.012); g.add(screen);

  /* pelmet: an arched board with a brass line, a row of bulbs and a paper-boat badge */
  const arch = (w: number, y0: number, y1: number, rise: number, b: number) => { const s = new THREE.Shape(), x = w / 2 - b; s.moveTo(-x, y0 + b); s.lineTo(x, y0 + b); s.lineTo(x, y1 - b); s.bezierCurveTo(x * 0.62, y1 - b + 0.02, x * 0.42, y1 + rise - b, 0, y1 + rise - b); s.bezierCurveTo(-x * 0.42, y1 + rise - b, -x * 0.62, y1 - b + 0.02, -x, y1 - b); s.closePath(); return s; };
  const slab = (s: THREE.Shape, d: number, b: number) => { const q = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 8 }); q.translate(0, 0, b); return soft(q); };
  const archY = (x: number, y1: number, rise: number) => { const k = Math.min(1, Math.abs(x) / 2.9); return y1 + rise * (1 - k * k * (3 - 2 * k)); };
  put(g, slab(arch(6.18, top + 0.1, top + 0.42, 0.3, 0.035), 0.27, 0.035), wood, { at: [0, 0, 0.05] });
  put(g, slab(arch(5.92, top + 0.165, top + 0.36, 0.29, 0.012), 0.03, 0.012), cream, { at: [0, 0, 0.306], shadow: false });
  const socket = cyl(0.056, 0.076, 0.045, 9, true), dome = tidy(lathe([[0.064, 0], [0.056, 0.062], [0, 0.098]], 9));
  for (let i = -7; i <= 7; i++) { if (!i) continue; const x = i * 0.378 + Math.sign(i) * 0.03, y = archY(x, top + 0.262, 0.2);
    put(g, socket, brass, { at: [x, y, 0.352], rot: [Math.PI / 2, 0, 0], shadow: false }); put(g, dome, bulb, { at: [x, y, 0.366], rot: [Math.PI / 2, 0, 0], shadow: false }); }
  put(g, cyl(0.2, 0.218, 0.05, 18), brass, { at: [0, top + 0.47, 0.35], rot: [Math.PI / 2, 0, 0], shadow: false }); put(g, cyl(0.178, 0.178, 0.02, 18), mat("rose", "satin"), { at: [0, top + 0.47, 0.378], rot: [Math.PI / 2, 0, 0], shadow: false });
  const flat = (pts: [number, number][], z: number) => put(g, new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * 1.14, y * 1.14))), { depth: 0.012, bevelEnabled: false }), cream, { at: [0, top + 0.465, z], shadow: false });
  flat([[-0.115, 0.012], [0, -0.022], [0.115, 0.012], [0.068, -0.075], [-0.068, -0.075]], 0.388); flat([[-0.05, 0.005], [0, 0.105], [0.05, 0.005], [0, -0.01]], 0.385);

  yield;
  /* warm light around each bulb on the board, at night only */
  const hp: number[] = [], hc: number[] = [], warm = new THREE.Color(C.apricot);
  for (let i = -7; i <= 7; i++) { if (!i) continue; const x = i * 0.378 + Math.sign(i) * 0.03, y = archY(x, top + 0.262, 0.2);
    const at = (j: number, r: number) => [x + Math.cos((j / 8) * Math.PI * 2) * r, y + Math.sin((j / 8) * Math.PI * 2) * r * 0.94, 0.375], lit = (k: number) => [warm.r * k, warm.g * k, warm.b * k];
    for (let j = 0; j < 8; j++) { hp.push(x, y, 0.375, ...at(j, 0.115), ...at(j + 1, 0.115), ...at(j, 0.115), ...at(j, 0.23), ...at(j + 1, 0.23), ...at(j, 0.115), ...at(j + 1, 0.23), ...at(j + 1, 0.115)); for (const k of [1.4, 0.3, 0.3, 0.3, 0, 0, 0.3, 0, 0.3]) hc.push(...lit(k)); } }
  const hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute(hp, 3)); hg.setAttribute("color", new THREE.Float32BufferAttribute(hc, 3));
  const halo = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, name: "park-bulb-halo" })); halo.name = "mv-halo"; halo.visible = false; g.add(halo);

  /* valance: scallops of gathered cloth with a cream cord along the hem */
  const N = 9, vw = 5.96, drop = (u: number) => 0.12 + 0.2 * Math.pow(Math.abs(Math.sin(u * N * Math.PI)), 0.7), vy = top + 0.16;
  const val = (u: number, v: number): [number, number, number] => { const k = Math.abs(Math.sin(u * N * Math.PI)); return [(u - 0.5) * vw, vy - v * drop(u), 0.255 + 0.08 * k * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.62) + 0.012 * Math.cos(v * 15) * k]; };
  put(g, cloth(N * 5, 3, val), rose);
  put(g, cord(Array.from({ length: N * 5 + 1 }, (_, i) => new THREE.Vector3(...val(i / (N * 5), 1)).add(V(0, 0, 0.004))), 0.021), cream, { shadow: false });
  for (let i = 1; i < N; i++) { const x = (i / N - 0.5) * vw; put(g, sph(0.038, 6, 4), brass, { at: [x, vy - 0.115, 0.285], shadow: false }); put(g, lathe([[0.037, 0.004], [0.01, 0.1]], 6), cream, { at: [x, vy - 0.24, 0.28], shadow: false }); }

  /* side curtains: gathered at the top, tied to the post with a brass-tipped cord, flared below */
  for (const s of [-1, 1]) {
    const tie = 0.6, h0 = top + 0.12, h1 = 0.31, x1 = 2.98;
    const width = (v: number) => (v < tie ? THREE.MathUtils.lerp(0.6, 0.16, Math.pow(v / tie, 1.6)) : THREE.MathUtils.lerp(0.16, 0.46, Math.pow((v - tie) / (1 - tie), 0.75)));
    put(g, cloth(19, 7, (a, v) => { const u = s > 0 ? a : 1 - a, w = width(v), n = 3.5, ph = (u + 0.05 * Math.sin(u * 9 + v * 2)) * n * Math.PI * 2, d = 0.022 + 0.045 * (w / 0.6), f = Math.sign(Math.cos(ph)) * Math.pow(Math.abs(Math.cos(ph)), 0.7); // u 0 = towards the picture
      return [s * (x1 - w * (1 - u) + 0.01 * Math.sin(ph * 2)), THREE.MathUtils.lerp(h0, h1, v) - (v > 0.02 && v < tie ? 0.05 * Math.sin((v / tie) * Math.PI) * (1 - u) : 0), 0.195 + d * f + 0.03 * Math.sin(v * Math.PI)]; }), rose);
    const ty = THREE.MathUtils.lerp(h0, h1, tie);
    put(g, torus(0.1, 0.027, 4, 9), cream, { at: [s * (x1 - 0.075), ty, 0.215], rot: [Math.PI / 2 + 0.25, 0, 0], scale: [1.08, 0.95, 1], shadow: false }); put(g, sph(0.036, 6, 4), brass, { at: [s * (x1 - 0.13), ty - 0.015, 0.31], shadow: false });
    put(g, lathe([[0, 0], [0.034, 0.005], [0.03, 0.08], [0.01, 0.125]], 7), cream, { at: [s * (x1 - 0.13), ty - 0.165, 0.315], shadow: false });
  }
  yield;
  planter(g, -2.5, 0, 0.4); planter(g, 2.5, 0, 1.9);
  g.children.slice(-2).forEach((p) => p.position.set(p.position.x, 0.3, 0.33));

  mergeStatic(g);
  let last = -1, isNight = false;
  const setNight = (n: boolean) => { isNight = n; bulb.emissiveIntensity = n ? 2.1 : 0.45; halo.visible = n; pic.color.setScalar(n ? 1.02 : 0.97); };
  setNight(false);
  g.userData.setNight = setNight;
  g.userData.update = (t: number, night: boolean) => {
    if (night !== isNight) setNight(night);
    if (clip) return;
    const f = Math.floor(t * 12);
    if (f === last) return;
    last = f; film.draw(t); tex.needsUpdate = true;
  };
  yield;
  film.draw(5); tex.needsUpdate = true;
  return piece("park-screen", g, { label: "露天電影", footprint: [6.2, 1.0], height: 4.41, anchors: [{ name: "watch", at: [0, 0, 1.4], facing: Math.PI, pose: "stand", approach: [0, 1.4] }] }, (_k, t) => g.userData.update(t, isNight));
}

/** Round walnut and cream stand, `h` high. */
function podium(parent: THREE.Object3D, h: number) {
  const wood = mat("walnut", "satin");
  put(parent, lathe([[0.47, 0], [0.47, 0.045], [0.425, 0.075]], 22), wood);
  put(parent, cyl(0.415, 0.42, h - 0.11, 22, true), mat("cream", "satin"), { at: [0, h / 2, 0] });
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; put(parent, stick(0.05, h - 0.12, 0.03, 0.01), mat("linen", "satin"), { at: [Math.sin(a) * 0.417, h / 2, Math.cos(a) * 0.417], rot: [0, a, 0], shadow: false }); }
  put(parent, torus(0.423, 0.01, 3, 22), mat("brass", "metal"), { at: [0, h - 0.085, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  put(parent, lathe([[0.415, h - 0.07], [0.462, h - 0.05], [0.465, h - 0.02], [0.445, h], [0, h]], 22), wood);
}

/** Old film projector on a wooden tripod. The lens looks to +Z; `beam` = distance from the lens to the picture. Lens height 0.98.
    k > 0 turns the reels. The beam opens to the picture's size and height, so stand it on the screen's centre line.
    `stand` lifts it on to a round podium that many units high; the beam still ends exactly on the picture. */
export function buildProjector(beam = 6, stand = 0): Piece { return atOnce(growProjector(beam, stand)); }
/** The same in short steps. */
export function* growProjector(beam = 6, stand = 0): Generator<void, Piece> {
  const root = new THREE.Group(), g = new THREE.Group(), wood = mat("walnut", "satin"), brass = mat("brass", "metal"), cream = mat("cream", "satin"), dark = mat("charcoal", "satin"), LY = 0.98;
  const lens = own(mat("glowWarm", "glow"), { emissiveIntensity: 0.35 }), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  /* tripod */
  root.add(g); g.position.y = stand; if (stand > 0) podium(root, stand);
  put(g, lathe([[0, 0], [0.108, 0.006], [0.1, 0.045], [0.058, 0.065], [0.055, 0.1], [0.135, 0.125], [0.12, 0.14]], 14), brass, { at: [0, 0.68, 0] });
  for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + (i * Math.PI * 2) / 3 + Math.PI, c = Math.cos(a), s = Math.sin(a);
    rod(g, V(c * 0.3, 0.03, s * 0.3), V(c * 0.075, 0.7, s * 0.075), 0.024, 0.036, wood, 8); put(g, sph(0.036, 6, 4), brass, { at: [c * 0.303, 0.034, s * 0.303], shadow: false });
    rod(g, V(c * 0.172, 0.41, s * 0.172), V(c * 0.156, 0.46, s * 0.156), 0.04, 0.041, brass, 9); rod(g, V(c * 0.19, 0.34, s * 0.19), V(0, 0.29, 0), 0.011, 0.011, brass, 4); }
  put(g, sph(0.03, 7, 5), brass, { at: [0, 0.29, 0], shadow: false });
  /* body: a cream case with a rose door, a lamp house with a chimney, a stepped lens */
  put(g, rbox(0.24, 0.05, 0.5, 0.02, 1), wood, { at: [0, 0.835, 0] });
  put(g, rbox(0.25, 0.29, 0.34, 0.065), cream, { at: [0, LY, 0.05] });
  put(g, rbox(0.03, 0.2, 0.23, 0.014, 1), mat("rose", "satin"), { at: [0.124, LY, 0.05] }); put(g, sph(0.018, 6, 4), brass, { at: [0.148, LY, 0.13], shadow: false }); for (const y of [-0.06, 0.06]) put(g, cyl(0.012, 0.012, 0.045, 6), brass, { at: [0.135, LY + y, -0.068], shadow: false });
  put(g, rbox(0.21, 0.25, 0.17, 0.04, 1), dark, { at: [0, LY - 0.005, -0.185] }); for (let i = 0; i < 4; i++) put(g, new THREE.BoxGeometry(0.222, 0.013, 0.1), cream, { at: [0, LY - 0.07 + i * 0.042, -0.19], shadow: false });
  const barrel: [number, number, THREE.Material][] = [[0.088, 0.03, brass], [0.07, 0.07, dark], [0.08, 0.022, brass], [0.06, 0.06, dark], [0.074, 0.03, brass]]; let z = 0.218;
  for (const [r, l, m] of barrel) { put(g, cyl(r, r, l, 16, m === dark), m, { at: [0, LY, z + l / 2], rot: [Math.PI / 2, 0, 0] }); z += l; }
  put(g, torus(0.062, 0.013, 5, 16), brass, { at: [0, LY, z], shadow: false }); put(g, lathe([[0.056, 0], [0.04, 0.02], [0, 0.028]], 14), lens, { at: [0, LY, z - 0.006], rot: [Math.PI / 2, 0, 0], shadow: false });
  /* crank on the left */
  put(g, cyl(0.03, 0.03, 0.03, 10), brass, { at: [-0.135, LY - 0.03, 0.06], rot: [0, 0, Math.PI / 2], shadow: false });
  const crank = new THREE.Group(); crank.name = "mv-crank"; crank.position.set(-0.155, LY - 0.03, 0.06); put(crank, stick(0.014, 0.11, 0.022, 0.005), brass, { at: [0, 0.045, 0], shadow: false }); put(crank, sph(0.026, 7, 5), mat("rose", "satin"), { at: [-0.03, 0.09, 0], scale: [1.3, 1, 1], shadow: false }); g.add(mergeStatic(crank));
  /* reels on two arms */
  const flange = (r: number) => { // a pierced disc: two flat faces, the rim ring hides the edge
    const s = new THREE.Shape(Array.from({ length: 18 }, (_, i) => new THREE.Vector2(Math.cos((i / 9) * Math.PI) * r, Math.sin((i / 9) * Math.PI) * r)));
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; s.holes.push(new THREE.Path(Array.from({ length: 8 }, (_, j) => new THREE.Vector2(Math.cos(a) * r * 0.6 + Math.cos(-j * Math.PI / 4) * r * 0.23, Math.sin(a) * r * 0.6 + Math.sin(-j * Math.PI / 4) * r * 0.23)))); }
    return new THREE.ShapeGeometry(s).rotateY(Math.PI / 2); };
  yield;
  const reel = (name: string, r: number, roll: number, y: number, zz: number) => { const m = new THREE.Group(); m.name = name; m.position.set(0, y, zz); g.add(m); const f = flange(r);
    for (const x of [-1, 1]) { put(m, f, brass, { at: [x * 0.046, 0, 0], rot: [0, x < 0 ? Math.PI : 0, 0] }); put(m, f, brass, { at: [x * 0.038, 0, 0], rot: [0, x > 0 ? Math.PI : 0, 0], shadow: false }); put(m, torus(r, 0.012, 4, 20), brass, { at: [x * 0.042, 0, 0], rot: [0, Math.PI / 2, 0], shadow: false }); }
    put(m, cyl(r * roll, r * roll, 0.07, 16), dark, { rot: [0, 0, Math.PI / 2] }); put(m, cyl(0.026, 0.026, 0.125, 9), cream, { rot: [0, 0, Math.PI / 2], shadow: false }); put(m, sph(0.02, 7, 4), mat("rose", "satin"), { at: [0.066, 0, 0], shadow: false }); mergeStatic(m); return m; };
  const A = { y: LY + 0.36, z: 0.2, r: 0.185 }, B = { y: LY + 0.3, z: -0.18, r: 0.155 };
  const ra = reel("mv-reel-a", A.r, 0.78, A.y, A.z), rb = reel("mv-reel-b", B.r, 0.5, B.y, B.z);
  for (const [r, z0] of [[A, 0.1], [B, -0.04]] as const) { rod(g, V(-0.072, LY + 0.1, z0), V(-0.072, r.y, r.z), 0.02, 0.016, wood, 7); put(g, sph(0.026, 7, 5), brass, { at: [-0.074, r.y, r.z], shadow: false }); }
  /* the film strip between the reels and the gate */
  const strip = (pts: THREE.Vector3[]) => { const c = new THREE.CatmullRomCurve3(pts); return cloth(1, 9, (u, v) => { const p = c.getPoint(v); return [(u - 0.5) * 0.05, p.y, p.z]; }); }, celluloid = own(mat("charcoal", "gloss"), { side: THREE.DoubleSide });
  put(g, strip([V(0, A.y - 0.05, A.z - 0.136), V(0, A.y - 0.14, A.z - 0.125), V(0, LY + 0.13, 0.055)]), celluloid, { shadow: false }); put(g, strip([V(0, B.y - 0.02, B.z + 0.076), V(0, B.y - 0.1, B.z + 0.13), V(0, LY + 0.13, -0.0)]), celluloid, { shadow: false });
  yield;
  mergeStatic(root);

  /* light beam: an open shell that is brightest where it is seen edge-on through its middle, so no hard outline */
  const z0 = z + 0.02, tilt = PICTURE.y + PICTURE.h / 2 - LY - stand, shell = new THREE.CylinderGeometry(1, 1, 1, 28, 6, true); const pos = shell.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) { const k = 0.5 - pos.getY(i), sx = THREE.MathUtils.lerp(0.045, PICTURE.w * 0.5, k), sy = THREE.MathUtils.lerp(0.045, PICTURE.h * 0.5, k); pos.setXYZ(i, pos.getX(i) * sx, LY + tilt * k + pos.getZ(i) * sy, z0 + (beam - 0.06) * k); }
  shell.computeVertexNormals();
  const light = new THREE.ShaderMaterial({ name: "park-beam", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { col: { value: new THREE.Color(C.glowWarm) }, a: { value: 0.2 } },
    vertexShader: "varying vec3 n; varying vec3 e; varying float k; void main(){ k = 1.0 - uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }",
    fragmentShader: "uniform vec3 col; uniform float a; varying vec3 n; varying vec3 e; varying float k; void main(){ float f = pow(abs(dot(normalize(n), normalize(e))), 1.6); float d = mix(1.0, 0.16, smoothstep(0.0, 0.75, k)) * (1.0 - smoothstep(0.7, 1.0, k)); gl_FragColor = vec4(col * f * d * a, 1.0); }" });
  const cone = new THREE.Mesh(shell, light); cone.name = "mv-beam"; cone.visible = false; cone.castShadow = cone.receiveShadow = false; cone.renderOrder = 5; g.add(cone);
  root.userData.setNight = (n: boolean) => { cone.visible = n; lens.emissiveIntensity = n ? 3 : 0.35; };
  const ux = stand > 0 ? 0.76 : 0.62;
  return piece("park-projector", root, { label: "放映機", footprint: stand > 0 ? [0.94, 0.94] : [0.62, 0.72], height: 1.53 + stand, anchors: [{ name: "use", at: [ux, 0, -0.1], facing: -Math.PI / 2, pose: "stand", approach: [ux, -0.1] }] },
    (k, t) => { const w = k > 0 ? t : 0; ra.rotation.x = w * 2.1; rb.rotation.x = w * 2.6; crank.rotation.x = w * 2.4; light.uniforms.a!.value = 0.2 * (0.94 + 0.06 * Math.sin(t * 23) * Math.sin(t * 7.3)); });
}
