/* Small effects for the whole home: steam, water, bubbles, splash, sizzle, hearts, zzz, sparkles, petals, leaves, fireflies, confetti.
   One module, three.js and the kit's palette only. No textures, no lights, no shadows: every effect is one or two InstancedMeshes with few
   particles, and nothing is allocated per frame. Start and stop are soft because particles are born one by one: after stop() no new one
   appears and the last ones finish. A finished effect is invisible and its update() returns at once.
   Own materials (documented exception to mat()): two small shaders (soft puff, soap bubble) and clones with per-particle colours. */
import * as THREE from "three";
import { C, caps, torus, type ColorName } from "../shared/kit";

export interface Effect {
  /** place it in the scene; its origin is where the effect comes from, +Y is up */ object: THREE.Object3D;
  start(): void;
  /** no new particles; what is in the air finishes */ stop(): void;
  /** true until the last particle is gone */ readonly active: boolean;
  /** every frame; does nothing while not active */ update(t: number, dt: number): void;
  dispose(): void;
}

/* ---------- small maths, no allocation ---------- */
const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = Math.PI * 2;
/** steady pseudo-random 0..1 for particle i, its n-th life, value slot s */
const rnd = (i: number, n: number, s: number) => { const v = Math.sin(i * 127.1 + n * 311.7 + s * 74.7 + 1.3) * 43758.5453; return v - Math.floor(v); };
/** 0 → 1 → 0: quick in over `a`, out over the last `b` of a life */
const inOut = (u: number, a: number, b: number) => Math.min(1, u / a) * Math.min(1, (1 - u) / b);
const pop = (u: number, a: number) => (u < a ? 1.18 * smoothstep(u, 0, a) : 1.18 - 0.18 * smoothstep(u, a, a * 1.8));
const noRay = () => undefined;
const once = <T>(m: Map<string, T>, k: string, make: () => T): T => { let v = m.get(k); if (!v) m.set(k, (v = make())); return v; };

/* ---------- shapes, made once ---------- */
const geos = new Map<string, THREE.BufferGeometry>();
const geo = (k: string, make: () => THREE.BufferGeometry) => once(geos, k, make);
const ball = (w = 12, h = 9) => geo(`ball${w}`, () => new THREE.SphereGeometry(1, w, h));
/** round drop, radius 1, a little taller than wide */ const bead = () => geo("bead", () => new THREE.SphereGeometry(1, 8, 6));
/** thin upright rod, 1 long, radius 1 */ const rod = () => geo("rod", () => caps(0.5, 1, 1, 6).clone().scale(2, 0.5, 2));
const puffed = (s: THREE.Shape, depth: number, bevel: number, curve: number) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelOffset: -bevel * 0.4, bevelSegments: 2, curveSegments: curve }).translate(0, 0, -depth / 2);
const heartGeo = () => geo("heart", () => { const s = new THREE.Shape(); s.moveTo(0, -0.95); s.bezierCurveTo(-0.28, -0.62, -1.02, -0.2, -1.02, 0.34); s.bezierCurveTo(-1.02, 0.98, -0.2, 1.06, 0, 0.5); s.bezierCurveTo(0.2, 1.06, 1.02, 0.98, 1.02, 0.34); s.bezierCurveTo(1.02, -0.2, 0.28, -0.62, 0, -0.95); return puffed(s, 0.16, 0.24, 6); });
const zGeo = () => geo("z", () => puffed(new THREE.Shape(([[-0.5, 0.6], [0.5, 0.6], [0.5, 0.36], [-0.12, -0.36], [0.5, -0.36], [0.5, -0.6], [-0.5, -0.6], [-0.5, -0.36], [0.12, 0.36], [-0.5, 0.36]] as const).map(([x, y]) => new THREE.Vector2(x * 1.5, y * 1.5)).reverse()), 0.16, 0.12, 1));
/** four-pointed twinkle, like the characters' sparkles */
const starGeo = () => geo("star", () => { const s = new THREE.Shape(); s.moveTo(0, 1); for (const [cx, cy, x, y] of [[0.16, 0.16, 0.74, 0], [0.16, -0.16, 0, -1], [-0.16, -0.16, -0.74, 0], [-0.16, 0.16, 0, 1]] as const) s.quadraticCurveTo(cx, cy, x, y); return puffed(s, 0.06, 0.1, 3); });
/** a thin curled sheet from an outline half: [half width, length], length 1 around the middle, hollow side up */
const sheet = (k: string, half: [number, number][], curl: number, cup: number) => geo(k, () => {
  const p: number[] = [], ix: number[] = []; half.forEach(([w, l]) => { for (const x of [-1, 0, 1]) p.push(x * w, curl * (l - 0.5) ** 2 + (x ? cup * w : 0), l - 0.5); });
  for (let i = 0; i + 1 < half.length; i++) for (const c of [0, 1]) { const a = i * 3 + c; ix.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
});
const petalGeo = () => sheet("petal", [[0.08, 0], [0.26, 0.22], [0.4, 0.55], [0.36, 0.82], [0.17, 1]], 0.5, 0.35);
const leafGeo = () => sheet("leaf", [[0.015, 0], [0.22, 0.2], [0.33, 0.42], [0.25, 0.68], [0.1, 0.88], [0.005, 1.04]], 0.45, 0.3);
const paperGeo = () => sheet("paper", [[0.24, 0], [0.3, 0.12], [0.3, 0.88], [0.24, 1]], 0.7, 0);

/* ---------- materials, made once ---------- */
const mats = new Map<string, THREE.Material>();
const std = (k: string, o: THREE.MeshStandardMaterialParameters) => once(mats, k, () => { const m = new THREE.MeshStandardMaterial(o); m.name = `fx-${k}`; return m; });
const mix = (a: ColorName, b: ColorName, k: number) => new THREE.Color(C[a]).lerp(new THREE.Color(C[b]), k);
const water = () => std("water", { color: new THREE.Color(C.water).lerp(new THREE.Color(C.porcelain), 0.16), roughness: 0.18, transparent: true, opacity: 0.86, depthWrite: false });
/** thinner than water, so rings lie softly on any floor */ const ripple = () => std("ripple", { color: mix("water", "porcelain", 0.45), roughness: 0.2, transparent: true, opacity: 0.6, depthWrite: false });
/** white base: the particle's own colour comes per instance */
const tinted = (rough: number, two = false) => std(`tint${rough}${two}`, { color: "#ffffff", roughness: rough, side: two ? THREE.DoubleSide : THREE.FrontSide });
const BILL = "attribute float aA; varying float vF; varying float vA; varying vec3 vN; void main(){ mat4 m = modelViewMatrix * instanceMatrix; vec4 p = m * vec4(position, 1.0); vN = normalize(mat3(m) * normal); vF = abs(dot(vN, normalize(-p.xyz))); vA = aA; gl_Position = projectionMatrix * p; }";
/** Clear at its rim, so a few balls read as one soft cloud. `core` > 0 adds a bright heart (fireflies). */
const soft = (k: string, color: THREE.Color, op: number, pw: number, core: number, add: boolean) => once(mats, k, () => new THREE.ShaderMaterial({
  name: `fx-${k}`, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { c: { value: color }, op: { value: op }, pw: { value: pw }, core: { value: core } }, vertexShader: BILL,
  fragmentShader: "uniform vec3 c; uniform float op; uniform float pw; uniform float core; varying float vF; varying float vA; void main(){ float h = smoothstep(0.955, 0.99, vF) * core; gl_FragColor = vec4(mix(c, vec3(1.0), h * 0.6), (op * pow(vF, pw) + h) * vA);\n#include <colorspace_fragment>\n}" }));
const soap = () => once(mats, "soap", () => new THREE.ShaderMaterial({
  name: "fx-soap", transparent: true, depthWrite: false, uniforms: { a: { value: mix("sky", "denim", 0.3) }, b: { value: mix("blush", "rose", 0.35) }, d: { value: new THREE.Color(C.lilac) } }, vertexShader: BILL,
  fragmentShader: "uniform vec3 a; uniform vec3 b; uniform vec3 d; varying float vF; varying float vA; varying vec3 vN; void main(){ float r = 1.0 - vF; vec3 c = mix(mix(a, d, smoothstep(-0.7, 0.2, vN.x + vN.y * 0.4)), b, smoothstep(0.0, 0.9, vN.y - vN.x * 0.5)); float hi = smoothstep(0.93, 0.97, dot(vN, normalize(vec3(-0.45, 0.55, 0.7)))) + 0.55 * smoothstep(0.965, 0.985, dot(vN, normalize(vec3(0.5, -0.5, 0.7)))); gl_FragColor = vec4(mix(mix(c, vec3(1.0), 0.2 * r), vec3(1.0), hi), (0.2 + 0.85 * pow(r, 1.6) + hi) * vA);\n#include <colorspace_fragment>\n}" }));

const steamMat = () => soft("steam", mix("porcelain", "cream", 0.25), 0.62, 2.6, 0, false) as THREE.ShaderMaterial;
/** Steam has no light of its own but can't be lit either: call this when day and night change, so it doesn't shine in the dark. */
export function setEffectsNight(night: boolean) { steamMat().uniforms.op!.value = night ? 0.36 : 0.62; }

/* ---------- the engine ---------- */
/** What one particle does at life u (0..1). Fill `p`; size 0 hides it. */
interface P { x: number; y: number; z: number; sx: number; sy: number; sz: number; rx: number; ry: number; rz: number; a: number }
interface Set { geo: THREE.BufferGeometry; mat: THREE.Material; n: number; /** seconds a particle lives */ life: number; /** one after the other: how long the first n births take, default = life */ spread?: number;
  /** turn flat shapes to the camera; rz is then the roll */ face?: boolean; alpha?: boolean; colors?: readonly THREE.Color[]; go(p: P, i: number, n: number, u: number, t: number): void }
interface Kind { sets: Set[]; /** plays once and ends by itself */ shot?: boolean; /** starts as if it had been running (petals, fireflies) */ warm?: boolean }

const p0: P = { x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0, rx: 0, ry: 0, rz: 0, a: 1 }, O = new THREE.Object3D(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
const NONE = new THREE.Matrix4().makeScale(0, 0, 0), LOOK = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.7, 0, 0));

class Run implements Effect {
  object = new THREE.Group();
  private items: { s: Set; m: THREE.InstancedMesh; a: THREE.InstancedBufferAttribute | null; own: THREE.BufferGeometry | null; q: THREE.Quaternion }[];
  private clock = 0; private stopAt = Infinity; private on = false; private grow = 0; private longest: number;
  constructor(name: string, private kind: Kind) {
    this.object.name = `mv-fx-${name}`; this.object.visible = false; this.longest = Math.max(...kind.sets.map((s) => s.life));
    this.items = kind.sets.map((s) => {
      let g = s.geo, a: THREE.InstancedBufferAttribute | null = null;
      if (s.alpha) { g = new THREE.BufferGeometry(); g.setIndex(s.geo.index); for (const k of ["position", "normal"]) g.setAttribute(k, s.geo.attributes[k]!); a = new THREE.InstancedBufferAttribute(new Float32Array(s.n), 1); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aA", a); }
      const m = new THREE.InstancedMesh(g, s.mat, s.n), q = LOOK.clone(); m.name = `mv-${name}`; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.raycast = noRay; m.renderOrder = s.mat.transparent ? 6 : 0;
      m.boundingBox = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.01); // a piece's measured size must not grow by an effect
      for (let i = 0; i < s.n; i++) { m.setMatrixAt(i, NONE); if (s.colors) m.setColorAt(i, s.colors[i % s.colors.length]!); }
      if (s.face) m.onBeforeRender = (_r, _s, cam) => { cam.getWorldQuaternion(Q); m.getWorldQuaternion(R).invert(); q.copy(R).multiply(Q); };
      this.object.add(m); return { s, m, a, own: s.alpha ? g : null, q };
    });
  }
  get active() { return this.on; }
  start() { if (this.on && this.stopAt === Infinity && !this.kind.shot) return; const again = this.on && !this.kind.shot; this.on = true; this.stopAt = Infinity; if (!again) { this.clock = this.kind.warm ? this.longest : 0; this.grow = this.kind.warm ? 0 : 1; } }
  stop() { if (this.on && this.stopAt === Infinity) this.stopAt = this.clock; }
  update(t: number, dt: number) {
    if (!this.on) return;
    const d = clamp(dt, 0, 0.1); this.clock += d; const c = this.clock, past = c - this.stopAt;
    if (this.kind.warm) this.grow = clamp(this.grow + (this.stopAt === Infinity ? d / 1.2 : -d / 1.2), 0, 1);
    if (this.kind.shot ? c > Math.max(...this.kind.sets.map(end)) : past > this.longest || (this.kind.warm && this.stopAt < Infinity && this.grow === 0)) { this.on = this.object.visible = false; return; }
    this.object.visible = true; const k = smoothstep(this.grow, 0, 1);
    for (const { s, m, a, q } of this.items) {
      const gap = (s.spread ?? s.life) / s.n;
      for (let i = 0; i < s.n; i++) {
        const since = c - i * gap, n = Math.floor(since / s.life), born = i * gap + n * s.life;
        if (since < 0 || (this.kind.shot && n > 0) || born > this.stopAt) { m.setMatrixAt(i, NONE); continue; }
        p0.rx = p0.ry = p0.rz = 0; p0.a = 1; s.go(p0, i, n, (c - born) / s.life, t);
        O.position.set(p0.x, p0.y, p0.z); if (s.face) O.quaternion.copy(q).multiply(R.setFromAxisAngle(Z, p0.rz)); else O.rotation.set(p0.rx, p0.ry, p0.rz, "YXZ");
        O.scale.set(p0.sx * k, p0.sy * k, p0.sz * k); O.updateMatrix(); m.setMatrixAt(i, O.matrix); if (a) a.array[i] = p0.a;
      }
      m.instanceMatrix.needsUpdate = true; if (a) a.needsUpdate = true;
    }
  }
  dispose() { this.on = false; this.object.removeFromParent(); for (const { m, own } of this.items) { m.dispose(); own?.dispose(); } }
}
const end = (s: Set) => (s.spread ?? s.life) * (1 - 1 / s.n) + s.life;
const size = (p: P, x: number, y = x, z = x) => { p.sx = Math.max(x, 1e-4); p.sy = Math.max(y, 1e-4); p.sz = Math.max(z, 1e-4); };
const at = (p: P, x: number, y: number, z: number) => { p.x = x; p.y = y; p.z = z; };

/* ---------- heat and water ---------- */
/** Soft steam over a cup, pot, bath or fresh laundry. size = puff radius, height = how far it rises. Same look as living-kitchen/fx.ts. */
export function steam(o: { size?: number; height?: number; n?: number } = {}): Effect {
  const r = o.size ?? 0.08, h = o.height ?? 0.45, n = o.n ?? 8;
  return new Run("steam", { sets: [{ geo: ball(), mat: steamMat(), n, life: 3.4, alpha: true, go(p, i, k, u, t) {
    const side = i % 2 ? 1 : -1, w = 0.4 + u * 1.1; at(p, (side * 0.32 + Math.sin(u * 4.2 + i * 1.9) * 0.42) * r * w, u * h, Math.cos(t * 0.5 + i * 2.3 + u * 3) * 0.35 * r * w);
    const s = r * (0.5 + u * 1.05) * (0.85 + rnd(i, k, 1) * 0.35); size(p, s, s * 1.3, s); p.a = inOut(u, 0.2, 0.55);
  } }] });
}
/** Water from a tap or jug: a column with bulges that run down, drops and rings where it lands. Origin = the mouth, it falls by `height`. */
export function waterStream(o: { height?: number; radius?: number } = {}): Effect {
  const h = o.height ?? 0.3, r = o.radius ?? 0.016, fall = Math.min(0.42, 0.22 + h * 0.3);
  return new Run("stream", { sets: [
    { geo: rod(), mat: water(), n: 2, life: 0.8, go(p, i, k, u) { // two columns take turns, so the stream is born at the mouth and lets go of it at the end
      const top = k === 0 && i === 0 ? 0 : Math.max(0, (u - 0.62) / 0.38) ** 1.6, low = k === 0 && i === 0 ? Math.min(1, (u / 0.3) ** 1.5) : Math.min(1, u * 9); const l = Math.max(0.02, (low - top) * h); at(p, 0, -top * h - l / 2, 0); size(p, r * (1.05 + Math.sin(u * 40) * 0.04), l, r * 1.05); } },
    { geo: bead(), mat: water(), n: 5, life: fall, go(p, i, k, u) { const y = u * u * 0.7 + u * 0.3; at(p, Math.sin(i * 2 + k) * r * 0.12, -y * h, Math.cos(i * 3 + k) * r * 0.12); const s = r * (1.16 + 0.12 * Math.sin(i * 5)) * inOut(u, 0.12, 0.1); size(p, s, s * 4.2, s); } },
    { geo: bead(), mat: water(), n: 9, life: 0.46, go(p, i, k, u) { const a = i * 2.4 + rnd(i, k, 1) * 1.4, d = r * (1.2 + (2.6 + rnd(i, k, 2) * 2.4) * u), y = (0.055 + rnd(i, k, 3) * 0.04) * 4 * u * (1 - u); at(p, Math.cos(a) * d, -h + y, Math.sin(a) * d); size(p, r * 0.46 * (0.7 + rnd(i, k, 4) * 0.6) * inOut(u, 0.12, 0.3)); } },
    ring(3, 0.7, r * 1.2, r * 5.2, -h + 0.004),
  ] });
}
/** flat rings that open on a water surface */
function ring(n: number, life: number, r0: number, r1: number, y: number, spread?: number): Set {
  return { geo: geo("ring", () => torus(1, 0.09, 5, 28).clone().rotateX(Math.PI / 2)), mat: ripple(), n, life, spread, go(p, _i, _k, u) { const e = 1 - (1 - u) ** 2, r = lerp(r0, r1, e), th = Math.max(0.02, (1 - u) * 0.9) * Math.min(1, u * 6); at(p, 0, y, 0); size(p, r, r1 * 0.3 * th, r); } };
}
/** A shower: fine streaks from a round head and small hops on the floor. Origin = middle of the shower head. */
export function shower(o: { width?: number; height?: number } = {}): Effect {
  const w = o.width ?? 0.3, h = o.height ?? 1.5, life = 0.34 + h * 0.09;
  return new Run("shower", { sets: [
    { geo: rod(), mat: water(), n: 24, life, go(p, i, k, u) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / 24), e = 1 + u * 0.45, l = h * 0.15, y = (0.55 * u + 0.45 * u * u) * h; at(p, Math.cos(a) * q * w * 0.5 * e, -Math.min(h - l / 2, y), Math.sin(a) * q * w * 0.5 * e); const s = 0.0092 * inOut(u, 0.08, 0.06); size(p, s, l * (0.7 + rnd(i, k, 1) * 0.5), s); } },
    { geo: bead(), mat: water(), n: 14, life: 0.36, go(p, i, k, u) { const a = rnd(i, k, 1) * TAU, q = Math.sqrt(rnd(i, k, 2)) * w * 0.7, d = u * 0.05; at(p, Math.cos(a) * (q + d), -h + 0.2 * (0.4 + rnd(i, k, 3) * 0.6) * u * (1 - u) + 0.006, Math.sin(a) * (q + d)); size(p, 0.0145 * inOut(u, 0.15, 0.3)); } },
    ring(3, 0.8, w * 0.15, w * 0.95, -h + 0.005),
  ] });
}
/** Things that fly out in arcs: drops point along their way. */
const burst = (n: number, life: number, o: { r: number; up: number; out: number; s: number; long: number; spread?: number }): Set => ({ geo: bead(), mat: ripple(), n, life, spread: o.spread ?? life * 0.12, go(p, i, k, u) {
  const a = (i / n) * TAU + rnd(i, k, 1) * 0.5, f = 0.55 + rnd(i, k, 2) * 0.45, out = o.out * f, up = o.up * (0.6 + rnd(i, k, 3) * 0.4), d = o.r + out * u, y = 4 * up * u * (1 - u * 0.98), vy = 4 * up * (1 - 1.96 * u);
  at(p, Math.cos(a) * d, y, Math.sin(a) * d); const s = o.s * (0.6 + rnd(i, k, 4) * 0.65) * inOut(u, 0.06, 0.22); size(p, s, s * o.long, s); p.ry = -a + Math.PI / 2; p.rx = Math.atan2(out, vy); } });
/** One splash on a water surface: pool, tub, sink. size = 1 for a jump into the pool, 0.25 for washing up. */
export function splash(o: { size?: number } = {}): Effect {
  const k = o.size ?? 1;
  return new Run("splash", { shot: true, sets: [burst(15, 0.9, { r: 0.16 * k, up: 0.46 * k, out: 0.72 * k, s: 0.036 * k, long: 1.6 }), burst(7, 0.8, { r: 0.05 * k, up: 0.88 * k, out: 0.3 * k, s: 0.042 * k, long: 1.7 }), ring(3, 1.15, 0.14 * k, 0.78 * k, 0.006, 0.6)] });
}
/** Frying: oil beads hop over the pan. radius = inside of the pan. */
export function sizzle(o: { radius?: number; color?: ColorName } = {}): Effect {
  const r = o.radius ?? 0.12, cs = [mix(o.color ?? "butter", "porcelain", 0.25), mix(o.color ?? "butter", "apricot", 0.35)];
  return new Run("sizzle", { sets: [
    { geo: bead(), mat: tinted(0.3), colors: cs, n: 12, life: 0.42, go(p, i, k, u) { const a = rnd(i, k, 1) * TAU, q = Math.sqrt(rnd(i, k, 2)) * r * 0.85, g = u * 0.035; at(p, Math.cos(a) * q + Math.cos(a * 3) * g, (0.05 + rnd(i, k, 3) * 0.075) * 4 * u * (1 - u), Math.sin(a) * q + Math.sin(a * 3) * g); size(p, 0.0095 * (0.7 + rnd(i, k, 4) * 0.6) * inOut(u, 0.12, 0.2)); } },
    { geo: ball(), mat: steamMat(), n: 4, life: 1.8, alpha: true, go(p, i, k, u) { const a = i * 2.4 + k, s = r * (0.35 + u * 0.4); at(p, Math.cos(a) * r * 0.4, 0.02 + u * 0.3, Math.sin(a) * r * 0.4); size(p, s, s * 1.2, s); p.a = inOut(u, 0.2, 0.6) * 0.55; } },
  ] });
}
/** Soap bubbles that swell, drift up and pop. area = patch they come from. */
export function soapBubbles(o: { area?: number; height?: number; size?: number; n?: number } = {}): Effect {
  const w = o.area ?? 0.4, h = o.height ?? 0.7, s = o.size ?? 0.06, n = o.n ?? 12;
  return new Run("bubbles", { sets: [{ geo: ball(13, 9), mat: soap(), n, life: 4.2, alpha: true, go(p, i, k, u, t) {
    const a = rnd(i, k, 1) * TAU, q = Math.sqrt(rnd(i, k, 2)) * w * 0.5, f = 0.55 + rnd(i, k, 3) * 0.45, gone = smoothstep(u, 0.965, 1); at(p, Math.cos(a) * q + Math.sin(t * 0.9 + i * 1.7) * 0.05 * (0.3 + u), u ** 0.85 * h * f, Math.sin(a) * q + Math.cos(t * 0.7 + i * 2.1) * 0.05 * (0.3 + u));
    const r = s * (0.45 + rnd(i, k, 4) ** 2 * 0.95) * smoothstep(u, 0, 0.16) * (1 + gone * 0.35), j = Math.sin(t * 5 + i) * 0.03; size(p, r * (1 + j), r * (1 - j), r * (1 + j)); p.a = 1 - gone;
  } }] });
}

/* ---------- feelings ---------- */
/** Hearts that pop up and float away. once = one little burst (stroking libie, a hug), otherwise a steady few. */
export function hearts(o: { once?: boolean; n?: number; size?: number; spread?: number; height?: number } = {}): Effect {
  const n = o.n ?? (o.once ? 6 : 4), s = o.size ?? 0.075, w = o.spread ?? (o.once ? 0.55 : 0.32), h = o.height ?? 0.55, life = o.once ? 1.7 : 2.8;
  return new Run("hearts", { shot: o.once, sets: [{ geo: heartGeo(), mat: tinted(0.62), colors: [mix("rose", "terracotta", 0.22), mix("rose", "blush", 0.4), new THREE.Color(C.rose)], n, life, spread: o.once ? 0.75 : life, face: true, go(p, i, k, u, t) {
    const side = o.once ? ((i * 0.618 + 0.2) % 1) - 0.5 : i % 2 ? 0.5 : -0.5, e = 1 - (1 - u) ** 1.7; at(p, side * w * (0.45 + 0.55 * e) + Math.sin(u * 6 + i * 2) * 0.03, e * h * (0.8 + rnd(i, k, 1) * 0.3), (rnd(i, k, 2) - 0.5) * w * 0.4);
    size(p, s * (0.7 + rnd(i, k, 3) * 0.45) * pop(u, 0.14) * Math.min(1, (1 - u) * 3.6) * (1 + Math.sin(t * 7 + i) * 0.04)); p.rz = Math.sin(u * 5 + i * 2) * 0.22 - side * 0.25;
  } }] });
}
/** Three letters that drift off a sleeper: libie, guests. (小團 and 小鼠 have their own: setEffects({ zzz: true }).) */
export function zzz(o: { size?: number; color?: ColorName; height?: number } = {}): Effect {
  const s = o.size ?? 0.062, h = o.height ?? 0.44;
  return new Run("zzz", { sets: [{ geo: zGeo(), mat: tinted(0.55), colors: [new THREE.Color(C[o.color ?? "denim"])], n: 3, life: 3.6, face: true, go(p, i, _k, u) { at(p, u * h * 0.42 + Math.sin(u * 7) * 0.014, u * h, 0); size(p, s * (0.5 + u * 0.75) * Math.min(1, u * 6) * Math.min(1, (1 - u) * 4.5)); p.rz = Math.sin(u * 6 + i) * 0.16 - 0.1; } }] });
}
/** Twinkles around something clean, new or done. box = [w, h, d] around the origin's middle bottom. */
export function sparkles(o: { box?: [number, number, number]; n?: number; size?: number; once?: boolean; color?: ColorName } = {}): Effect {
  const [w, h, d] = o.box ?? [0.6, 0.6, 0.6], n = o.n ?? 8, s = o.size ?? 0.07, c = o.color ?? "butter";
  return new Run("sparkles", { shot: o.once, sets: [{ geo: starGeo(), mat: once(mats, `spark-${c}`, () => { const m = new THREE.MeshStandardMaterial({ color: mix(c, "brass", 0.5), roughness: 0.8, emissive: mix(c, "brass", 0.6), emissiveIntensity: 0.34 }); m.name = `fx-spark-${c}`; return m; }), n, life: 1.5, spread: o.once ? 0.9 : 2.1 - 1e-3, face: true, go(p, i, k, u) {
    const a = (i / n) * TAU + rnd(i, k, 1) * 1.2, q = 0.38 + rnd(i, k, 2) * 0.16; at(p, Math.cos(a) * q * w, h * (0.08 + 0.92 * ((i * 0.618 + k * 0.37) % 1)) + u * 0.04, Math.sin(a) * q * d); const b = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 1.4; size(p, u > 0.87 ? 0 : s * (0.55 + rnd(i, k, 3) * 0.75) * b); p.rz = (u - 0.5) * 0.7;
  } }] });
}
/** Paper bits: up in a fan, then a slow tumbling fall. */
export function confetti(o: { size?: number; height?: number; n?: number } = {}): Effect {
  const w = o.size ?? 1, h = o.height ?? 1.3, n = o.n ?? 24;
  return new Run("confetti", { shot: true, sets: [{ geo: paperGeo(), mat: tinted(0.7, true), colors: (["rose", "butter", "sky", "sage", "apricot", "lilac"] as const).map((c) => new THREE.Color(C[c])), n, life: 2.8, spread: 0.18, go(p, i, k, u, t) {
    const a = i * 2.4 + rnd(i, k, 1), q = (0.35 + rnd(i, k, 2) * 0.65) * w * 0.62, e = 1 - Math.exp(-u * 7), up = h * (0.65 + rnd(i, k, 3) * 0.35); at(p, Math.cos(a) * q * e + Math.sin(t * 2.6 + i) * 0.05 * u, up * e - (h + 0.15) * u ** 1.7, Math.sin(a) * q * e + Math.cos(t * 2.2 + i * 2) * 0.05 * u);
    const s = 0.1 * (0.75 + rnd(i, k, 4) * 0.4) * inOut(u, 0.05, 0.16); size(p, s); p.rx = u * (9 + rnd(i, k, 5) * 8) + i; p.ry = u * 5 + i * 2; p.rz = Math.sin(u * 9 + i) * 0.6;
  } }] });
}

/* ---------- outdoors ---------- */
/** falls in slow swings, lies on the ground for a moment, then shrinks away. Origin = ground under the middle of the crown. */
const falling = (name: string, g: THREE.BufferGeometry, colors: THREE.Color[], o: { area?: [number, number]; height?: number; n?: number; size?: number }, s0: number, drift: number) => {
  const [w, d] = o.area ?? [2, 2], h = o.height ?? 2.2, n = o.n ?? 18, sz = o.size ?? s0, life = 2.6 + h * 1.9, LAND = 0.8;
  return new Run(name, { warm: true, sets: [{ geo: g, mat: tinted(0.85, true), colors, n, life, go(p, i, k, u) {
    const f = Math.min(1, u / LAND), top = h * (0.72 + rnd(i, k, 3) * 0.28), ph = i * 1.7 + k, sw = Math.sin(f * 9 + ph) * (1 - f ** 6), y = top * (1 - f) + Math.abs(sw) * 0.05 * (1 - f); at(p, (rnd(i, k, 1) - 0.5) * w + sw * drift + f * drift * 1.6, y + sz * 0.12, (rnd(i, k, 2) - 0.5) * d + Math.cos(f * 7 + ph) * drift * 0.6 * (1 - f ** 6));
    const flat = smoothstep(f, 0.86, 1); p.rz = lerp(sw * 0.9, 0.08, flat); p.rx = lerp(Math.sin(f * 14 + ph) * 0.8, -0.06, flat); p.ry = ph + f * 5; size(p, sz * (0.8 + rnd(i, k, 4) * 0.4) * inOut(u, 0.05, 0.08));
  } }] });
};
/** Petals under a blossom tree. */
export const fallingPetals = (o: { area?: [number, number]; height?: number; n?: number; size?: number } = {}): Effect => falling("petals", petalGeo(), [mix("blush", "rose", 0.12), mix("blush", "rose", 0.45), mix("blush", "porcelain", 0.4)], o, 0.115, 0.18);
/** Autumn leaves, same movement. */
export const leaves = (o: { area?: [number, number]; height?: number; n?: number; size?: number } = {}): Effect => falling("leaves", leafGeo(), [new THREE.Color(C.apricot), new THREE.Color(C.butter), new THREE.Color(C.terracotta), mix("leaf", "butter", 0.5)], o, 0.17, 0.24);
/** Slow warm lights over a lawn at night. area = [w, d], they stay between 0.25 and `height`. */
export function fireflies(o: { area?: [number, number]; height?: number; n?: number; size?: number } = {}): Effect {
  const [w, d] = o.area ?? [4, 3], h = o.height ?? 1.3, n = o.n ?? 12, s = o.size ?? 0.085;
  return new Run("fireflies", { warm: true, sets: [{ geo: ball(10, 7), mat: soft("firefly", mix("glowWarm", "apricot", 0.22), 0.6, 3, 1, true), n, life: 7, alpha: true, go(p, i, k, u, t) {
    const a = t * 0.22 + i * 2.1; at(p, (rnd(i, k, 1) - 0.5) * w + Math.sin(a) * 0.45 + Math.sin(a * 2.7 + i) * 0.12, lerp(0.25, h, rnd(i, k, 2)) + Math.sin(a * 1.9 + i) * 0.14, (rnd(i, k, 3) - 0.5) * d + Math.cos(a * 0.8 + i) * 0.4);
    size(p, s * (0.8 + rnd(i, k, 4) * 0.4)); p.a = inOut(u, 0.18, 0.2) * (0.35 + 0.65 * smoothstep(Math.sin(t * 1.9 + i * 2.6), -0.5, 0.6));
  } }] });
}

/* ---------- one place to play them from ---------- */
export const EFFECTS = { steam, waterStream, shower, splash, sizzle, soapBubbles, hearts, zzz, sparkles, confetti, fallingPetals, leaves, fireflies } as const;
export type EffectName = keyof typeof EFFECTS;
type Options<K extends EffectName> = Parameters<(typeof EFFECTS)[K]>[0];
type Spot = THREE.Vector3 | readonly [number, number, number] | THREE.Object3D;
/** `const fx = effectsLayer(scene); const s = fx.play("steam", [1, 0.8, 2]); s.stop(); fx.update(t)` every frame. Finished effects are used again. */
export class EffectPool {
  private list: { key: string; e: Effect; follow: THREE.Object3D | null }[] = []; private last = -1; private v = new THREE.Vector3();
  constructor(private root: THREE.Object3D) {}
  /** `where`: a point in the root's space, or an object the effect stays with (a cup in the hand). */
  play<K extends EffectName>(name: K, where: Spot, options?: Options<K>): Effect {
    const key = name + (options ? JSON.stringify(options) : ""); let r = this.list.find((q) => q.key === key && !q.e.active);
    if (!r) { r = { key, e: (EFFECTS[name] as (o?: Options<K>) => Effect)(options), follow: null }; this.list.push(r); this.root.add(r.e.object); }
    r.follow = where instanceof THREE.Object3D ? where : null; if (r.follow) this.stick(r); else if (where instanceof THREE.Vector3) r.e.object.position.copy(where); else r.e.object.position.fromArray(where as [number, number, number]);
    r.e.start(); return r.e;
  }
  private stick(r: { e: Effect; follow: THREE.Object3D | null }) { this.root.worldToLocal(r.follow!.getWorldPosition(this.v)); r.e.object.position.copy(this.v); }
  update(t: number) { const dt = this.last < 0 ? 0 : t - this.last; this.last = t; for (const r of this.list) { if (!r.e.active) continue; if (r.follow) this.stick(r); r.e.update(t, dt); } }
  stopAll() { for (const r of this.list) r.e.stop(); }
  dispose() { for (const r of this.list) r.e.dispose(); this.list.length = 0; }
}
export const effectsLayer = (root: THREE.Object3D) => new EffectPool(root);
