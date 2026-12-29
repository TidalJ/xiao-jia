/* Small architecture for outdoor places: lantern, light pole, string lights, entrance arch, picket fence, pools of light.
   Used by the park and meant for the garden around the house as well. Geometry only from three.js and the shared kit.

   Own materials (documented exception to mat()): clones for what glows at night, and one additive halo. They are shared by every lamp,
   gate and string of lights, so everything still joins into few draw calls, and one setNight() call per piece is enough. */
import * as THREE from "three";
import { C, put, mat, cyl, sph, torus, lathe, piece, mergeStatic, type Piece } from "../shared/kit";
import { turned } from "./swing";
import { creased, panel } from "./seats";

type V3 = [number, number, number];

/* ---------- things that glow ---------- */
const glowing = (name: string, day: number, night: number) => { const m = mat("glowWarm", "glow").clone(); m.name = name; m.color.set(C.cream); m.roughness = 0.35; m.emissiveIntensity = day; m.userData = { day, night }; return m; };
/** Lantern panes: warm milk glass by day, a lit core at night. */
export const lanternMat = glowing("park-lantern", 0.22, 1.35);
const bulbMats = [glowing("park-bulb-a", 0.12, 1.7), glowing("park-bulb-b", 0.12, 1.7)];
const light = (m: THREE.MeshStandardMaterial, night: boolean) => { m.emissiveIntensity = night ? m.userData.night : m.userData.day; m.color.set(night ? C.glowWarm : C.cream); m.emissive.set(night ? WARM : C.glowWarm as string); };
export const WARM = "#" + new THREE.Color(C.glowWarm).lerp(new THREE.Color(C.apricot), 0.45).getHexString();
/** Soft ball of light around a lamp: additive, brightest in the middle, no texture. */
const haloMat = new THREE.ShaderMaterial({ name: "park-halo", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { col: { value: new THREE.Color(WARM) }, a: { value: 0.3 } },
  vertexShader: "varying float f; void main(){ vec4 p = vec4(position, 1.0); vec3 n = normal;\n#ifdef USE_INSTANCING\n p = instanceMatrix * p; n = mat3(instanceMatrix) * n;\n#endif\n p = modelViewMatrix * p; f = max(0.0, dot(normalize(normalMatrix * n), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }",
  fragmentShader: "uniform vec3 col; uniform float a; varying float f; void main(){ gl_FragColor = vec4(col * pow(f, 3.6) * a, 1.0);\n#include <colorspace_fragment>\n }" });
function halo(parent: THREE.Object3D, at: V3, r: number) { const h = new THREE.Mesh(sph(r, 14, 10), haloMat); h.name = "mv-halo"; h.position.set(...at); h.visible = false; h.renderOrder = 4; parent.add(h); return h; }

/** Lantern head on y = 0: brass cup, bellied glass with four ribs, a little hat with a knob. About 0.5 high at s = 1. */
function lanternHead(g: THREE.Object3D, y: number, s = 1, seg = 12, z = 0) {
  const h = new THREE.Group(); h.position.set(0, y, z); h.scale.setScalar(s); g.add(h);
  const brass = mat("brass", "metal"), hat = mat("pine", "satin");
  put(h, lathe([[0.04, 0], [0.085, 0.012], [0.135, 0.05], [0.142, 0.07], [0.12, 0.078]], seg), brass);
  put(h, lathe([[0.112, 0.07], [0.15, 0.13], [0.166, 0.2], [0.158, 0.27], [0.132, 0.325]], seg), lanternMat, { shadow: false });
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), n = Math.sin(a); // ribs follow the belly
    const p: [number, number][] = [[0.13, 0.066], [0.163, 0.13], [0.178, 0.2], [0.169, 0.27], [0.14, 0.33]];
    put(h, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(([r, q]) => new THREE.Vector3(c * r, q, n * r))), 4, 0.0095, 3), brass, { shadow: false }); }
  put(h, lathe([[0, 0.318], [0.19, 0.318], [0.212, 0.332], [0.203, 0.352], [0.13, 0.398], [0.07, 0.444], [0, 0.465]], seg), hat);
  put(h, sph(0.03, 6, 4), brass, { at: [0, 0.482, 0], shadow: false });
}

/** Park lantern, 2.25 high. */
export function buildLamp(): Piece {
  const g = new THREE.Group(), cream = mat("cream", "satin"), brass = mat("brass", "metal");
  put(g, lathe([[0, 0], [0.165, 0], [0.172, 0.03], [0.15, 0.06], [0.1, 0.1], [0.074, 0.2], [0.066, 0.36], [0.05, 0.42], [0.043, 0.9], [0.036, 1.66]], 11), cream);
  put(g, lathe([[0.052, 0.385], [0.072, 0.4], [0.072, 0.425], [0.048, 0.44]], 12), brass, { shadow: false });
  put(g, lathe([[0.036, 1.6], [0.056, 1.62], [0.056, 1.645], [0.04, 1.665], [0.045, 1.72], [0.075, 1.77]], 12), brass);
  lanternHead(g, 1.755, 1, 12);
  mergeStatic(g); const h = halo(g, [0, 1.955, 0], 0.5);
  g.userData.setNight = (n: boolean) => { light(lanternMat, n); h.visible = n; };
  return piece("park-lamp", g, { label: "路燈", footprint: [0.36, 0.36], height: 2.27, anchors: [] });
}

/** Slim timber pole that string lights hang from. userData.hook = where a wire ends, in the pole's own space. */
export function buildLightPole(h = 3): Piece {
  const g = new THREE.Group(), brass = mat("brass", "metal");
  put(g, lathe([[0, 0], [0.19, 0], [0.2, 0.03], [0.185, 0.13], [0.15, 0.185], [0.075, 0.205], [0, 0.205]], 14), mat("stone", "matte"));
  put(g, turned(h - 0.2, 0.05, 0.034, 9), mat("honey", "satin"), { at: [0, 0.17, 0] });
  put(g, cyl(0.057, 0.064, 0.05, 10), brass, { at: [0, 0.225, 0], shadow: false });
  put(g, lathe([[0.041, h - 0.09], [0.045, h - 0.07], [0.043, h - 0.03], [0.02, h - 0.005], [0.031, h + 0.02], [0.03, h + 0.045], [0, h + 0.062]], 9), brass);
  put(g, torus(0.03, 0.008, 4, 10), brass, { at: [0, h - 0.1, 0.055], rot: [0, Math.PI / 2, 0], shadow: false });
  mergeStatic(g);
  g.userData.hook = [0, h - 0.1, 0] as V3;
  return piece("park-pole", g, { footprint: [0.4, 0.4], height: h + 0.06, anchors: [] });
}

/* ---------- string lights ---------- */
export interface Span { a: V3; b: V3; /** how far the middle hangs down */ sag?: number; /** number of bulbs */ n?: number }
/** Wires with round bulbs between hooks. Give all spans of a place at once: they become one wire mesh, sockets and two sets of bulbs. */
export function stringLights(spans: Span[]): THREE.Group {
  const g = new THREE.Group(); g.name = "mv-lights";
  const spots: THREE.Matrix4[] = [], wires = new THREE.Group(), wire = mat("charcoal");
  for (const s of spans) {
    const A = new THREE.Vector3(...s.a), B = new THREE.Vector3(...s.b), len = A.distanceTo(B), sag = s.sag ?? len * 0.09, n = s.n ?? Math.max(2, Math.round(len / 0.52));
    const p = (k: number) => A.clone().lerp(B, k).setY(THREE.MathUtils.lerp(A.y, B.y, k) - sag * 4 * k * (1 - k));
    put(wires, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => p(i / 8))), Math.max(8, Math.round(len * 2.2)), 0.0105, 4), wire, { shadow: false });
    const yaw = Math.atan2(B.x - A.x, B.z - A.z);
    for (let i = 0; i < n; i++) { const q = p((i + 0.5) / n), k = Math.sin(i * 12.9 + s.a[0] * 7.7) * 0.09; spots.push(new THREE.Matrix4().compose(q, new THREE.Quaternion().setFromEuler(new THREE.Euler(k, yaw, k * 0.8)), new THREE.Vector3(1.15, 1.15, 1.15))); }
  }
  mergeStatic(wires); g.add(wires);
  const socket = cyl(0.021, 0.03, 0.06, 6, true).clone().translate(0, -0.032, 0), bulb = lathe([[0, -0.202], [0.036, -0.192], [0.062, -0.158], [0.066, -0.125], [0.05, -0.088], [0.026, -0.06]], 8);
  const many = (geo: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[]) => { const o = new THREE.InstancedMesh(geo, m, Math.max(1, list.length)); o.count = list.length; list.forEach((x, i) => o.setMatrixAt(i, x)); o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere(); o.castShadow = false; o.receiveShadow = false; g.add(o); };
  many(socket, mat("brass", "metal"), spots);
  const halos = new THREE.InstancedMesh(sph(0.22, 9, 7).clone().translate(0, -0.13, 0), haloMat, Math.max(1, spots.length)); spots.forEach((x, i) => halos.setMatrixAt(i, x)); halos.computeBoundingSphere(); halos.renderOrder = 4; halos.visible = false; g.add(halos);
  bulbMats.forEach((m, k) => many(bulb, m, spots.filter((_, i) => i % 2 === k)));
  let on = false;
  g.userData.setNight = (n: boolean) => { on = n; halos.visible = n; bulbMats.forEach((m) => light(m, n)); };
  /** a slow breath, the two sets against each other */
  g.userData.update = (t: number, night: boolean) => { if (night !== on) g.userData.setNight(night); if (night) bulbMats.forEach((m, i) => { m.emissiveIntensity = m.userData.night * (1 + 0.13 * Math.sin(t * 1.4 + i * 2.6) + 0.05 * Math.sin(t * 3.7 + i)); }); };
  g.userData.setNight(false);
  return g;
}

/* ---------- entrance arch ---------- */
/** Open five-petal blossom, facing +Z, radius about 1. */
function blossomGeo(): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, R = (r: number, d: number, z: number): V3 => [Math.cos(a + d) * r, Math.sin(a + d) * r, z], c: V3 = [0, 0, 0], q = [R(0.55, -0.55, 0.12), R(1, -0.24, 0.28), R(1, 0.24, 0.28), R(0.55, 0.55, 0.12)];
    for (let j = 0; j < 3; j++) { pos.push(...c, ...q[j]!, ...q[j + 1]!); } pos.push(...q[0]!, 0, 0, -0.25, ...q[3]!); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.computeVertexNormals(); return creased(g, 1.2);
}
/** Climbing leaf, light version: grows along +Z, four faces, and a second skin for the underside. */
function gateLeaf(l: number, w: number): THREE.BufferGeometry {
  const q: V3[] = [[0, 0, 0], [w * 0.5, 0.08 * l, l * 0.4], [0, -0.06 * l, l], [-w * 0.5, 0.08 * l, l * 0.4], [0, 0, l * 0.5]], pos: number[] = [], idx: number[] = [], g = new THREE.BufferGeometry();
  for (const side of [0, 1]) { for (const v of q) pos.push(v[0], v[1] - side * 0.004, v[2]); for (let i = 0; i < 4; i++) { const a = i, b = (i + 1) % 4; if (side) idx.push(5 + a, 5 + b, 9); else idx.push(b, a, 4); } }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(20).fill(0), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const GX = 1.13, GZ = 0.22, SPRING = 1.84, RISE = 0.59;
/** middle line of the top beams */
const archY = (x: number) => SPRING + RISE * (Math.sqrt(Math.max(0, 1 - (x / 1.62) ** 2)) - 0.545) / 0.455;

/** Garden arch for an entrance: 2.0 clear inside, 2.55 high, 0.62 deep. userData.solids = [x, z, w, d][] at the posts only. */
export function buildGate(): Piece {
  const g = new THREE.Group(), oak = mat("honey", "satin"), light2 = mat("oak", "satin"), cream = mat("cream", "satin"), brass = mat("brass", "metal"), green = mat("leaf"), dark = mat("leafDark"), pink = mat("blush"), white = mat("cream");
  for (const x of [-GX, GX]) for (const z of [-GZ, GZ]) {
    put(g, lathe([[0.062, 0], [0.064, 0.4], [0.055, 1.1], [0.05, archY(x) - 0.03]], 8), oak, { at: [x, 0.03, z] });
    put(g, lathe([[0.118, 0], [0.12, 0.03], [0.1, 0.14], [0.06, 0.172]], 10), cream, { at: [x, 0, z] });
  }
  for (const x of [-GX, GX]) for (const y of [0.55, 0.98, 1.41]) put(g, cyl(0.021, 0.021, GZ * 2, 6, true), light2, { at: [x, y, 0], rot: [Math.PI / 2, 0, 0] });
  // two bent beams with rounded, slightly upswept ends
  const top = new THREE.Shape(), X = 1.36, n = 10, H = 0.06;
  for (let i = 0; i <= n; i++) { const x = -X + (2 * X * i) / n; i ? top.lineTo(x, archY(x) + H) : top.moveTo(x, archY(x) + H); }
  top.quadraticCurveTo(X + 0.075, archY(X), X, archY(X) - H);
  for (let i = n; i >= 0; i--) { const x = -X + (2 * X * i) / n; top.lineTo(x, archY(x) - H); }
  top.quadraticCurveTo(-X - 0.075, archY(X), -X, archY(X) + H);
  const beam = panel(top, 0.08, 0.018, 2, 1); for (const z of [-GZ, GZ]) put(g, beam, oak, { at: [0, 0, z] });
  const slat = cyl(0.03, 0.03, GZ * 2 + 0.26, 6).clone().rotateX(Math.PI / 2);
  // cross slats lie on the beams and follow the bend
  for (let i = 0; i < 9; i++) { const x = -1.24 + i * 0.31, y = archY(x) + H + 0.014, s = Math.atan((archY(x + 0.02) - archY(x - 0.02)) / 0.04); put(g, slat, light2, { at: [x - Math.sin(s) * 0.014, y, 0], rot: [0, 0, s] }); }
  // hanging lantern
  put(g, cyl(0.026, 0.026, GZ * 2, 7, true), oak, { at: [0, archY(0), 0], rot: [Math.PI / 2, 0, 0] });
  put(g, cyl(0.007, 0.007, 0.1, 5, true), brass, { at: [0, archY(0) - 0.07, 0], shadow: false });
  lanternHead(g, 2.03, 0.6, 8);

  /* climbing blossom: up the right posts, thick on the shoulder, thinning out along the beam; a small tuft at the left foot */
  let seed = 23; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), leaf = gateLeaf(0.14, 0.125), flower = blossomGeo(), F = new THREE.Vector3(0, 0, 1);
  const eye = new THREE.ConeGeometry(0.3, 0.26, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.16);
  const leafAt = (p: THREE.Vector3, out: THREE.Vector3, s: number, m: THREE.Material) => { const q = put(g, leaf, m, { at: [p.x, p.y, p.z], scale: s }); q.quaternion.setFromUnitVectors(F, out.clone().normalize()); q.rotateZ((rnd() - 0.5) * 1.3); };
  const bloomAt = (p: THREE.Vector3, out: THREE.Vector3, s: number, m: THREE.Material) => { const o = out.clone().normalize(), q = put(g, flower, m, { at: [p.x, p.y, p.z], scale: s }); q.quaternion.setFromUnitVectors(F, o); q.rotateZ(rnd() * 6); put(g, eye, mat("butter"), { at: [p.x + o.x * s * 0.12, p.y + o.y * s * 0.12, p.z + o.z * s * 0.12], scale: s, shadow: false }); };
  const stem: THREE.Vector3[] = [], outs: THREE.Vector3[] = [];
  for (let i = 0; i <= 26; i++) { const k = i / 26, a = k * 15 + 0.4, d = new THREE.Vector3(Math.cos(a), 0.1, Math.sin(a)); stem.push(new THREE.Vector3(GX, 0.12 + k * 1.75, GZ).addScaledVector(d, 0.075 + 0.02 * k)); outs.push(d); }
  for (let i = 1; i <= 12; i++) { const k = i / 12, x = GX + 0.12 - k * 1.35, a = 0.4 + k * 9, d = new THREE.Vector3(0, Math.sin(a) * 0.5 + 0.75, Math.cos(a)); stem.push(new THREE.Vector3(x, archY(x), GZ).addScaledVector(d, 0.085)); outs.push(d); }
  put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stem), 38, 0.014, 3), dark);
  stem.forEach((p, i) => { if (i < 2) return; const up = i > 20 && i < 33, many = up ? 5 : i > 33 ? 3 : i % 2 ? 2 : 1;
    for (let j = 0; j < many; j++) { const o = outs[i]!.clone().add(new THREE.Vector3(rnd() - 0.5, rnd() * 0.8 - 0.35, rnd() - 0.4).multiplyScalar(up ? 1.7 : 1.1)); leafAt(p, o, 0.75 + rnd() * 0.5, rnd() < 0.2 ? dark : green); }
    if (i % 3 === 0 || (up && i % 2)) { const o = outs[i]!.clone().add(new THREE.Vector3(0, 0.25, 0.7)); bloomAt(p.clone().addScaledVector(o.clone().normalize(), 0.085), o, 0.062 + rnd() * 0.022, rnd() < 0.3 ? white : pink); } });
  for (const [cx, cz, m] of [[GX + 0.04, GZ + 0.1, 7], [-GX - 0.05, GZ + 0.1, 9]] as const) for (let i = 0; i < m; i++) { const a = (i / m) * 6.28, o = new THREE.Vector3(Math.cos(a), 0.75 + rnd() * 0.6, Math.sin(a)); leafAt(new THREE.Vector3(cx + Math.cos(a) * 0.04, 0.05, cz + Math.sin(a) * 0.04), o, 1.1 + rnd() * 0.3, i % 3 ? green : dark); if (i % 3 === 0) bloomAt(new THREE.Vector3(cx + Math.cos(a) * 0.1, 0.2 + rnd() * 0.05, cz + Math.sin(a) * 0.1), new THREE.Vector3(Math.cos(a) * 0.5, 1, Math.sin(a) + 0.4), 0.07, i % 2 ? white : pink); }
  mergeStatic(g); const hl = halo(g, [0, 2.15, 0], 0.36);
  g.userData.setNight = (q: boolean) => { light(lanternMat, q); hl.visible = q; };
  g.userData.solids = [[-GX, 0, 0.28, 0.72], [GX, 0, 0.28, 0.72]];
  return piece("park-gate", g, { label: "公園大門", footprint: [0, 0], height: 2.52, anchors: [{ name: "gate", at: [0, 0, -0.75], facing: Math.PI, pose: "stand", approach: [0, 0.8] }] });
}

/* ---------- fence ---------- */
function picketGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), x = w / 2; s.moveTo(-x, 0); s.lineTo(x, 0); s.lineTo(x, h - w * 0.62); for (let i = 1; i < 5; i++) { const a = (i / 5) * Math.PI; s.lineTo(Math.cos(a) * x, h - w * 0.62 + Math.sin(a) * w * 0.62); } s.lineTo(-x, h - w * 0.62); s.closePath();
  return panel(s, d, 0.011, 1, 1);
}
/** Low picket fence along X, centred. Rounded pickets on two rails, posts with ball caps about every 1.6. */
export function buildFence(length: number): Piece {
  const g = new THREE.Group(), cream = mat("cream", "satin"), bays = Math.max(1, Math.round(length / 1.6)), bay = (length - 0.11) / bays, x0 = -length / 2 + 0.055;
  const post = lathe([[0, 0], [0.052, 0], [0.055, 0.03], [0.055, 0.56], [0.036, 0.585], [0.05, 0.615], [0.046, 0.65], [0.026, 0.675], [0, 0.682]], 8);
  for (let i = 0; i <= bays; i++) put(g, post, cream, { at: [x0 + i * bay, 0, 0] });
  const n = Math.max(1, Math.round(bay / 0.178) - 1), step = bay / (n + 1), pk = picketGeo(0.098, 0.52, 0.036);
  for (let b = 0; b < bays; b++) { for (const y of [0.17, 0.4]) put(g, new THREE.BoxGeometry(bay - 0.08, 0.05, 0.028), cream, { at: [x0 + (b + 0.5) * bay, y, -0.028] });
    for (let i = 1; i <= n; i++) put(g, pk, cream, { at: [x0 + b * bay + i * step, 0.05 + 0.03 * Math.sin((i / (n + 1)) * Math.PI), 0.004] }); }
  mergeStatic(g);
  return piece("park-fence", g, { footprint: [length, 0.14], height: 0.68, anchors: [] });
}

/* ---------- light on the ground ---------- */
/** Round patch of warm light on the floor for night: additive, no lamp, no texture. Put it a little above paths (y about 0.045). */
export function glowPool(r: number, strength = 0.34): THREE.Mesh {
  const rings = 7, seg = 30, pos: number[] = [0, 0, 0], col: number[] = [], idx: number[] = [], c = new THREE.Color(WARM), fall = (k: number) => strength * (1 - k * k) ** 2.2;
  col.push(c.r, c.g, c.b, fall(0));
  for (let j = 1; j <= rings; j++) for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, k = j / rings; pos.push(Math.cos(a) * r * k, 0, Math.sin(a) * r * k); col.push(c.r, c.g, c.b, fall(k)); }
  for (let i = 0; i < seg; i++) { const q = (i + 1) % seg; idx.push(0, 1 + q, 1 + i); for (let j = 0; j < rings - 1; j++) { const a = 1 + j * seg + i, b = 1 + j * seg + q; idx.push(a, b, a + seg, b, b + seg, a + seg); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, poolMat); m.name = "mv-glow"; m.visible = false; m.castShadow = m.receiveShadow = false; m.renderOrder = 3; m.position.y = 0.045;
  m.userData.setNight = (n: boolean) => { m.visible = n; };
  return m;
}
const poolMat = new THREE.MeshBasicMaterial({ name: "park-pool", vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
