/* The water: basin, moving surface, light patterns, lane ropes, splashes.
   How it stays cheap on a phone: one small tiling picture (256 x 256) is worked out once in code from a sum of waves. It holds
   the light net on the floor (R), the slope of the surface (G, B) and a fine foam noise (A). Every effect only looks things up
   in it, two or three times a pixel. There is no second render of the scene for reflection or refraction: the floor shader
   bends its own tiles and lines by the slope of the surface above them, which looks the same from the game's camera.
   These materials are the one exception to "materials only through mat()"; their colours start from the palette. */
import * as THREE from "three";
import { C, cyl, lathe, mat, put } from "../shared/kit";
import { BENCH, FLOOR, LANES, PLACE, POOL, STEPS, WATER_Y, finish } from "./dims";

type P2 = [number, number];
const TAU = Math.PI * 2;

/* ------------------------------------------------ the picture of waves ------------------------------------------------ */
function rng(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
interface Wave { kx: number; kz: number; a: number; ph: number }
function waves(n: number, k0: number, k1: number, fall: number, r: () => number): Wave[] {
  return Array.from({ length: n }, () => { const k = k0 + (k1 - k0) * r(), d = r() * TAU, kx = Math.round(Math.cos(d) * k), kz = Math.round(Math.sin(d) * k), l = Math.max(1, Math.hypot(kx, kz)); return { kx, kz, a: 1 / Math.pow(l, fall), ph: r() * TAU }; });
}
/** slope of the wave field on an n x n grid, a few waves at a time */
function* slopes(ws: Wave[], n: number): Generator<void, [Float32Array, Float32Array]> {
  const sx = new Float32Array(n * n), sz = new Float32Array(n * n), few = Math.max(1, Math.round(8e5 / (n * n))); let k = 0;
  for (const w of ws) {
    if (k++ && k % few === 0) yield;
    const cx = new Float32Array(n), ux = new Float32Array(n), cz = new Float32Array(n), uz = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = (TAU * w.kx * i) / n + w.ph, b = (TAU * w.kz * i) / n; cx[i] = Math.cos(a); ux[i] = Math.sin(a); cz[i] = Math.cos(b); uz[i] = Math.sin(b); }
    const ax = -w.a * w.kx, az = -w.a * w.kz;
    for (let j = 0, q = 0; j < n; j++) for (let i = 0; i < n; i++, q++) { const s = ux[i]! * cz[j]! + cx[i]! * uz[j]!; sx[q] = sx[q]! + ax * s; sz[q] = sz[q]! + az * s; }
  }
  return [sx, sz];
}
let picture: THREE.DataTexture | null = null;
function* wavePicture(): Generator<void, THREE.DataTexture> {
  if (picture) return picture;
  const N = 256, R = 512, r = rng(11), field = waves(40, 2, 6.5, 1.3, r), [gx, gz] = yield* slopes(field, R); yield;
  let rms = 0; for (let i = 0; i < gx.length; i++) rms += gx[i]! ** 2 + gz[i]! ** 2; rms = Math.sqrt(rms / gx.length / 2);
  // sunlight bent by the waves lands on the floor: count where it falls
  const light = new Float32Array(N * N), bend = (0.0225 * N) / rms;
  for (let j = 0, q = 0; j < R; j++) { if (j % 64 === 0) yield; for (let i = 0; i < R; i++, q++) {
    const x = (i / R) * N + gx[q]! * bend, z = (j / R) * N + gz[q]! * bend, x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0, a = x0 & 255, b = (x0 + 1) & 255, c = (z0 & 255) * N, d = ((z0 + 1) & 255) * N;
    light[c + a] = light[c + a]! + (1 - fx) * (1 - fz); light[c + b] = light[c + b]! + fx * (1 - fz); light[d + a] = light[d + a]! + (1 - fx) * fz; light[d + b] = light[d + b]! + fx * fz;
  } }
  yield;
  const soft = new Float32Array(N * N); // one light blur takes the grain out
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let v = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) v += light[((j + b) & 255) * N + ((i + a) & 255)]! * (a ? 1 : 2) * (b ? 1 : 2); soft[j * N + i] = v / 16 / 4; }
  yield; const [fx, fz] = yield* slopes(waves(48, 8, 24, 1.0, r), N), data = new Uint8Array(N * N * 4), byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  yield;
  for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q++) {
    const g = j * 2 * R + i * 2, e = Math.max(0, soft[q]! - 0.55);
    data[q * 4] = byte(255 * (1 - Math.exp(-e * 0.62))); data[q * 4 + 1] = byte(127.5 + (gx[g]! / rms) * 42); data[q * 4 + 2] = byte(127.5 + (gz[g]! / rms) * 42); data[q * 4 + 3] = byte(127.5 + (fx[q]! + fz[q]!) * 9);
  }
  picture = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter; picture.minFilter = THREE.LinearMipmapLinearFilter; picture.generateMipmaps = true; picture.anisotropy = 4; picture.needsUpdate = true;
  return picture;
}

/* ------------------------------------------------ shared shader parts ------------------------------------------------ */
export const BODIES = 8;
function uniforms(pic: THREE.DataTexture) {
  return {
    uT: { value: 0 }, uPic: { value: pic }, uNight: { value: 0 },
    /** each body in the water: x, z, heading as sin / cos */ uBody: { value: Array.from({ length: BODIES }, () => new THREE.Vector4(0, 0, 0, 1)) },
    /** speed 0..1, kick foam 0..1, ring of a standing body 0..1, half length of the body along its heading */ uDo: { value: Array.from({ length: BODIES }, () => new THREE.Vector4(0, 0, 0, 0)) },
  };
}
type Uni = ReturnType<typeof uniforms>;
const WAVE = /* glsl */ `
uniform float uT; uniform sampler2D uPic; uniform float uNight;
vec2 slopeAt(vec2 p) { return (texture2D(uPic, p * 0.17 + vec2(uT * 0.011, uT * 0.017)).gb + texture2D(uPic, p.yx * 0.29 + vec2(-uT * 0.021, uT * 0.013)).bg - 1.0) * 1.5; }
float netAt(vec2 p) { float a = texture2D(uPic, p * 0.30 + vec2(uT * 0.017, uT * 0.010)).r, b = texture2D(uPic, p.yx * 0.25 + vec2(0.37 - uT * 0.014, uT * 0.016)).r; return min(a, b) * 0.75 + (a + b) * 0.28; }
float cellHash(vec2 c) { return fract(sin(dot(c, vec2(41.3, 289.1))) * 43758.5453); }
// covered part of a pixel by lines of width w, repeating every 1.0; fades to the average when far away
float lines(vec2 q, float w, vec2 px) { vec2 f = abs(fract(q) - 0.5), e = 0.5 - w * 0.5 - f; vec2 k = clamp(0.5 - e / max(px, 1e-4), 0.0, 1.0); k = mix(k, vec2(w), clamp(px * 1.6 - 0.35, 0.0, 1.0)); return max(k.x, k.y); }
`;
const VERT = /* glsl */ `varying vec3 vL; varying vec3 vEye; varying vec2 vQ; varying float vKind; attribute float kind; `;
const VERT_END = /* glsl */ `
vL = transformed; vQ = uv; vKind = kind; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;`;
const FRAG = /* glsl */ `varying vec3 vL; varying vec3 vEye; varying vec2 vQ; varying float vKind; `;
const rgb = (h: string) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
function patched(m: THREE.MeshStandardMaterial, u: Uni, key: string, edit: (f: string) => string): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${VERT}`).replace("#include <uv_vertex>", "#include <uv_vertex>").replace("#include <project_vertex>", `#include <project_vertex>${VERT_END}`);
    s.fragmentShader = edit(s.fragmentShader.replace("#include <common>", `#include <common>\n${FRAG}${WAVE}`));
  };
  m.customProgramCacheKey = () => key; m.name = key; return m;
}

/* ------------------------------------------------ basin: tiles, lane lines, depth, light net ------------------------------------------------ */
/* kind: 0 floor, 1 wall, 2 step or bench top, 3 front of a step (v counts down from the tread) */
function basinMaterial(u: Uni) {
  const zs = LANES.z.map((z) => z.toFixed(3));
  return patched(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.42, envMapIntensity: 0.35 }), u, "pool-basin", (f) => f
    .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
      float under = max(${WATER_Y.toFixed(3)} - vL.y, 0.0), wall = step(0.5, vKind) * (1.0 - step(1.5, vKind) * step(vKind, 2.5));
      vec3 toEye = normalize(vEye - vL);
      vec2 exitAt = vL.xz + toEye.xz / max(toEye.y, 0.25) * under;        // where this ray leaves the water
      vec2 sl = slopeAt(exitAt);
      vec2 bent = sl * min(under, 1.0) * 0.13;                             // the surface bends what lies below
      float flat_ = 1.0 - step(0.5, vKind);
      vec2 rise = (exitAt - vL.xz) * 0.80 * flat_;                         // and lifts the floor towards the eye
      vec2 q = vQ + (wall > 0.5 ? vec2(bent.x + bent.y, bent.y * 0.5) : bent + rise), fl = vL.xz + bent + rise;
      vec2 px = fwidth(vQ);
      // big calm tiles, each a touch lighter or darker
      float size = 0.35; vec2 t = q / size; float joint = lines(t, 0.055, px / size), tone = cellHash(floor(t)) - 0.5;
      float fade = 1.0 - clamp(max(px.x, px.y) / size * 1.5 - 0.3, 0.0, 1.0);
      vec3 tile = ${rgb("#d9f1f3")} * (1.0 + tone * 0.085 * fade); tile = mix(tile, ${rgb("#a8d9e0")}, joint * 0.75);
      // small blue tiles along the water line
      float riser = step(2.5, vKind), band = wall * (riser > 0.5 ? smoothstep(-0.105, -0.095, vQ.y) : smoothstep(-0.305, -0.295, q.y));
      if (band > 0.0) { vec2 b = vec2(q.x, riser > 0.5 ? vQ.y : q.y + 0.3) / 0.1; float h = cellHash(floor(b)); vec3 c = mix(${rgb(C.sky)}, ${rgb(C.denim)}, step(0.45, h) * 0.75 + h * 0.2); c = mix(c, ${rgb("#eaf6f6")}, lines(b, 0.10, px / 0.1)); tile = mix(tile, c, band); }
      if (vKind < 0.5) { // lane lines with a cross at both ends
        float z = fl.y, d = 9.0; ${zs.map((z) => `d = min(d, abs(z - ${z}));`).join(" ")}
        float ex = max(max(-2.35 - fl.x, fl.x - ${(LANES.x1 - 0.75).toFixed(3)}), 0.0), aa = max(fwidth(vL.z), 0.004);
        float bar = (1.0 - smoothstep(0.085 - aa, 0.085 + aa, d)) * step(ex, 0.0);
        float cross_ = (1.0 - smoothstep(0.34 - aa, 0.34 + aa, d)) * (1.0 - smoothstep(0.075 - aa, 0.075 + aa, min(abs(fl.x + 2.30), abs(fl.x - ${(LANES.x1 - 0.8).toFixed(3)}))));
        tile = mix(tile, ${rgb("#2f6f9c")}, max(bar, cross_) * 0.92);
      }
      // the deeper, the bluer
      float way = under * (0.55 + 0.55 / max(toEye.y, 0.30));
      vec3 through = exp(-way * vec3(1.55, 0.36, 0.14));
      vec3 wet = mix(${rgb("#0686b4")}, tile, through);
      // the net of light
      float net = netAt(fl + (wall > 0.5 ? vec2(vL.y * 0.6) : vec2(0.0))), k = smoothstep(0.02, 0.25, under) * (1.0 - 0.35 * smoothstep(0.7, 1.2, under)) * (1.0 - 0.55 * wall);
      wet *= 0.94 - 0.14 * smoothstep(0.5, 1.2, under) + net * 1.5 * k;
      diffuseColor.rgb = mix(tile, wet, step(0.0001, under));`)
    .replace("#include <emissivemap_fragment>", /* glsl */ `#include <emissivemap_fragment>
      totalEmissiveRadiance += net * k * vec3(0.10, 0.115, 0.10) * (1.0 - uNight * 0.6);
      if (uNight > 0.01) { // lamps under water
        vec3 l = vec3(mod(vL.x + 4.6, 3.2) - 1.6, (vL.y + 0.55) * 1.2, min(vL.z - ${POOL.z0.toFixed(2)}, ${POOL.z1.toFixed(2)} - vL.z));
        float g = exp(-dot(l, l) * 0.55);
        totalEmissiveRadiance += uNight * step(0.0001, under) * diffuseColor.rgb * (vec3(0.16, 0.34, 0.40) + g * vec3(0.75, 1.05, 1.0));
      }`));
}

/* ------------------------------------------------ surface ------------------------------------------------ */
function surfaceMaterial(u: Uni) {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.12, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0.25 });
  return patched(m, u, "pool-surface", (f) => f
    .replace("#include <common>", `#include <common>\nuniform mat3 normalMatrix; uniform vec4 uBody[${BODIES}]; uniform vec4 uDo[${BODIES}];`)
    .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
      vec2 p = vL.xz; vec3 eye = normalize(vEye - vL);
      vec2 sl = slopeAt(p); float noise = texture2D(uPic, p * 0.62 + vec2(uT * 0.03, -uT * 0.02)).a, foam = 0.0, crest = 0.0;
      for (int i = 0; i < ${BODIES}; i++) {
        vec4 b = uBody[i], w = uDo[i]; if (w.x + w.y + w.z < 0.01) continue;
        vec2 d = p - b.xy; float r = length(d); if (r > 2.6) continue;
        float along = dot(d, b.zw), side = abs(dot(d, vec2(b.w, -b.z)));
        // moving: a bow wave that opens behind the head
        float back = max(w.w * 0.8 - along, 0.0), arm = 0.17 + back * 0.33, thin = 0.045 + 0.05 * back, v = (side - arm) / thin;
        float bow = exp(-v * v) * smoothstep(0.0, 0.3, back) * exp(-back * 0.80) * w.x;
        crest += bow; sl += b.zw * (-v) * bow * 0.30;
        // feet: white water
        vec2 f = p - (b.xy - b.zw * w.w * 0.98); float kick = exp(-dot(f, f) * 9.0) * w.y; foam += kick * smoothstep(0.30, 0.62, noise + kick * 0.38);
        float trail = exp(-side * side * 16.0) * smoothstep(w.w * 0.9, w.w * 1.3, -along) * exp((along + w.w) * 1.25) * w.y; foam += trail * smoothstep(0.52, 0.72, noise + trail * 0.14) * 0.8;
        // standing: slow rings and a thin line where the body meets the water
        float ring = sin(r * 15.0 - uT * 4.2) * exp(-r * 2.3) * smoothstep(0.12, 0.34, r) * w.z;
        sl += (d / max(r, 0.05)) * ring * 0.34; crest += max(ring, 0.0) * 0.5;
        float rim = r - 0.20 - 0.018 * sin(uT * 2.3 + atan(d.y, d.x) * 3.0) - 0.05 * (noise - 0.5);              // the water line round the body
        foam += w.z * step(w.x, 0.2) * (exp(-rim * rim * 1500.0) * 0.85 + smoothstep(0.55, 0.95, sin(r * 21.0 - uT * 2.6)) * smoothstep(0.26, 0.34, r) * exp(-(r - 0.26) * 3.6) * 0.42);
      }
      vec3 nL = normalize(vec3(-sl.x * 0.30, 1.0, -sl.y * 0.30));
      float graze = 1.0 - max(dot(nL, eye), 0.0), fres = 0.03 + 0.97 * graze * graze * graze * graze;
      float edge = min(min(p.x - ${POOL.x0.toFixed(2)}, ${POOL.x1.toFixed(2)} - p.x), min(p.y - ${POOL.z0.toFixed(2)}, ${POOL.z1.toFixed(2)} - p.y));
      // thin bright curls on the wave tops, so that the surface also reads from far away
      float curl = smoothstep(0.34, 0.80, netAt(p * 0.62 + sl * 0.10 + 3.7)) * 0.42;
      foam += smoothstep(0.30, 0.95, crest) * 0.60;
      // sun sparkles: tiny, short, only where two noises meet
      float s1 = texture2D(uPic, p * 1.15 + vec2(uT * 0.045, uT * 0.02)).a, s2 = texture2D(uPic, p.yx * 0.97 + vec2(uT * 0.03, -uT * 0.05)).a;
      float spark = smoothstep(0.60, 0.70, s1 * s2) * smoothstep(0.25, 0.55, netAt(p * 0.62 + 3.7) + sl.x * 0.3) * (1.0 - uNight);
      vec3 day = mix(${rgb("#c9f0f7")}, ${rgb("#f4fbff")}, clamp(sl.x + sl.y + 0.5, 0.0, 1.0)), dark = ${rgb("#2c4f86")};
      vec3 sky = mix(day, dark, uNight);
      float lit = clamp(foam + curl * (1.0 - 0.5 * uNight) + spark * 0.9, 0.0, 1.0);
      diffuseColor.rgb = mix(${rgb("#45bbd6")}, vec3(1.0), lit);
      diffuseColor.a = clamp(0.27 + fres * 0.62 + lit * 0.62 + crest * 0.10, 0.0, 0.94);`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\nnormal = normalize(normalMatrix * nL);`)
    .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\ntotalEmissiveRadiance += sky * fres * mix(0.55, 0.25, uNight) + spark * 0.5;`)
    .replace(/#include <(opaque|output)_fragment>/, (s) => `diffuseColor.a = clamp(diffuseColor.a + dot(reflectedLight.directSpecular, vec3(0.30)), 0.0, 1.0);\n${s}`));
}

/* ------------------------------------------------ paving ------------------------------------------------ */
function pavingMaterial(u: Uni, key: string, color: string, joint: string, size: string, width: number, rough: number) {
  return patched(new THREE.MeshStandardMaterial({ color, roughness: rough }), u, key, (f) => f.replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
      vec2 s = ${size}, q = vQ / s, px = fwidth(vQ) / s; float tone = cellHash(floor(q)) - 0.5;
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + tone * 0.045), ${rgb(joint)}, lines(q, ${width.toFixed(3)}, px) * 0.8 * step(vKind, 0.5));`));
}

/* ------------------------------------------------ geometry helpers ------------------------------------------------ */
class Build {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; kind: number[] = []; idx: number[] = [];
  v(p: THREE.Vector3Tuple, n: THREE.Vector3Tuple, uv: P2, k: number) { this.pos.push(...p); this.nor.push(...n); this.uv.push(...uv); this.kind.push(k); return this.pos.length / 3 - 1; }
  /** a, b, c, d go round once; the winding follows the normal */
  quad(q: [THREE.Vector3Tuple, THREE.Vector3Tuple, THREE.Vector3Tuple, THREE.Vector3Tuple], n: THREE.Vector3Tuple | THREE.Vector3Tuple[], uv: [P2, P2, P2, P2], k: number) {
    const many = Array.isArray(n[0]), id = q.map((p, i) => this.v(p, (many ? (n as THREE.Vector3Tuple[])[i]! : n) as THREE.Vector3Tuple, uv[i]!, k));
    const a = new THREE.Vector3(...q[0]), b = new THREE.Vector3(...q[1]).sub(a), c = new THREE.Vector3(...q[2]).sub(a), nn = new THREE.Vector3(...((many ? n[0] : n) as THREE.Vector3Tuple));
    if (b.cross(c).dot(nn) >= 0) this.idx.push(id[0]!, id[1]!, id[2]!, id[0]!, id[2]!, id[3]!); else this.idx.push(id[0]!, id[2]!, id[1]!, id[0]!, id[3]!, id[2]!);
  }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute("kind", new THREE.Float32BufferAttribute(this.kind, 1)); g.setIndex(this.idx); return g; }
}
/** the pool's edge seen from above, once round, with soft corners */
export function outline(grow = 0): P2[] {
  const { x0, x1, z0, z1 } = POOL, cz = STEPS.z, R = STEPS.r, out: P2[] = [];
  const turn = (cx: number, cy: number, r: number, a0: number, a1: number, n: number) => { for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  const c = 0.3, e = 0.2; // corner radius of the pool, of the two shoulders beside the steps
  turn(x1 - c, z0 + c, c, -90, 0, 6); turn(x1 - c, z1 - c, c, 0, 90, 6); turn(x0 + c, z1 - c, c, 90, 180, 6);
  const A = Math.sqrt((R + e) ** 2 - e ** 2); // shoulder circle touches the wall and the half circle from outside
  const az = Math.asin(e / (R + e)) * 180 / Math.PI;
  turn(x0 - e, cz + A, e, 0, -90 + az, 5); turn(x0, cz, R, 90 + az, 270 - az, 36); turn(x0 - e, cz - A, e, 90 - az, 0, 5);
  turn(x0 + c, z0 + c, c, 180, 270, 6);
  if (!grow) return out;
  return out.map((p, i) => { const a = out[(i + out.length - 1) % out.length]!, b = out[(i + 1) % out.length]!, tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1; return [p[0] + (tz / l) * grow, p[1] - (tx / l) * grow] as P2; });
}

export interface Water {
  group: THREE.Group;
  /** the static stone and tile parts, separate from "mv-water" */
  update(t: number, night: number): void;
  /** Tell the water about a body. slot 0..7; x, z in the place; heading like rotation.y; speed 0..1, kick 0..1, ring 0..1 (standing or sitting body); half = half body length. All 0 frees the slot. */
  body(slot: number, x: number, z: number, heading: number, speed: number, kick: number, ring: number, half?: number): void;
  /** throw n drops up from a point */
  splash(x: number, y: number, z: number, n: number, power?: number): void;
}

/** The water in small steps, so that a loading screen keeps moving. */
export function* waterSteps(): Generator<void, Water> {
  const u = uniforms(yield* wavePicture()), group = new THREE.Group(); group.name = "pool-water";
  const add = (g: THREE.BufferGeometry, m: THREE.Material, cast: boolean, name: string) => { const q = new THREE.Mesh(g, m); q.castShadow = cast; q.receiveShadow = true; q.name = name; group.add(q); return q; };

  /* basin */
  const b = new Build(), line = outline(), L = line.length, bottom = FLOOR.deep - 0.02, top = 0;
  let run = 0;
  for (let i = 0; i < L; i++) { // walls, looking inwards
    const p = line[i]!, q = line[(i + 1) % L]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) continue;
    const nIn = (j: number): THREE.Vector3Tuple => { const a = line[(j + L - 1) % L]!, c = line[(j + 1) % L]!, tx = c[0] - a[0], tz = c[1] - a[1], m = Math.hypot(tx, tz) || 1; return [-tz / m, 0, tx / m]; };
    const flat: THREE.Vector3Tuple = [-(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l], long = l > 0.6, n0 = long ? flat : nIn(i), n1 = long ? flat : nIn((i + 1) % L);
    b.quad([[p[0], top, p[1]], [q[0], top, q[1]], [q[0], bottom, q[1]], [p[0], bottom, p[1]]], [n0, n1, n1, n0], [[run, top], [run + l, top], [run + l, bottom], [run, bottom]], 1); run += l;
  }
  const { x0, x1, z0, z1 } = POOL, up: THREE.Vector3Tuple = [0, 1, 0];
  const floor = (xa: number, ya: number, xb: number, yb: number) => { const l = Math.hypot(xb - xa, yb - ya), n: THREE.Vector3Tuple = [(ya - yb) / l, (xb - xa) / l, 0]; b.quad([[xa, ya, z0], [xb, yb, z0], [xb, yb, z1], [xa, ya, z1]], n, [[xa, z0], [xb, z0], [xb, z1], [xa, z1]], 0); };
  floor(x0 - 1.0, FLOOR.shallow, FLOOR.slope0, FLOOR.shallow); floor(FLOOR.slope0, FLOOR.shallow, FLOOR.slope1, FLOOR.deep); floor(FLOOR.slope1, FLOOR.deep, x1, FLOOR.deep);
  // half round steps with a rounded nose
  const S = STEPS, seg = 40, nose = 0.035, rOf = (i: number) => (i ? S.r - i * S.ring : S.r + 0.02);
  for (let i = 0; i < S.treads.length; i++) {
    const y = S.treads[i]!, y2 = i + 1 < S.treads.length ? S.treads[i + 1]! : FLOOR.shallow, r0 = rOf(i), r1 = rOf(i + 1);
    const prof: [number, number, number, number, number][] = [[r0, y, 0, 1, 2], [r1 + nose, y, 0, 1, 2], [r1 + nose * 0.3, y - nose * 0.3, -0.707, 0.707, 2], [r1, y - nose, -1, 0, 1], [r1, y2, -1, 0, 1]];
    for (let s = 0; s < seg; s++) {
      const a = Math.PI / 2 + (Math.PI * s) / seg, a2 = Math.PI / 2 + (Math.PI * (s + 1)) / seg, at = (w: number, r: number, h: number): THREE.Vector3Tuple => [S.x + Math.cos(w) * r, h, S.z + Math.sin(w) * r], nn = (w: number, nr: number, ny: number): THREE.Vector3Tuple => [Math.cos(w) * nr, ny, Math.sin(w) * nr];
      for (let k = 0; k < prof.length - 1; k++) {
        const [ra, ya, na, ma, ka] = prof[k]!, [rb, yb, nb, mb, kb] = prof[k + 1]!, kind = ka === 1 && kb === 1 ? 3 : 2, uvOf = (w: number, r: number, h: number): P2 => kind === 3 ? [w * r1, h - y + nose] : [w * (r0 + r1) / 2, (r0 - r) + (y - h)];
        b.quad([at(a, ra, ya), at(a2, ra, ya), at(a2, rb, yb), at(a, rb, yb)], [nn(a, na, ma), nn(a2, na, ma), nn(a2, nb, mb), nn(a, nb, mb)], [uvOf(a, ra, ya), uvOf(a2, ra, ya), uvOf(a2, rb, yb), uvOf(a, rb, yb)], kind);
      }
    }
    for (const s of [-1, 1]) { const za = S.z + s * r1, zb = S.z + s * Math.min(r0, S.r + 0.1); b.quad([[S.x, y, za], [S.x, y, zb], [S.x, FLOOR.shallow, zb], [S.x, FLOOR.shallow, za]], [1, 0, 0], [[za, y], [zb, y], [zb, FLOOR.shallow], [za, FLOOR.shallow]], 1); }
  }
  // bench
  { const B = BENCH, e = 0.05, xa = B.x0, xb = B.x1, y = B.y, zf = B.z1;
    b.quad([[xa + e, y, B.z0], [xb - e, y, B.z0], [xb - e, y, zf - e], [xa + e, y, zf - e]], up, [[xa + e, B.z0], [xb - e, B.z0], [xb - e, zf - e], [xa + e, zf - e]], 2);
    const seg2 = 4; for (let i = 0; i < seg2; i++) { const a = (i / seg2) * Math.PI / 2, c = ((i + 1) / seg2) * Math.PI / 2, P = (w: number): [number, number] => [zf - e + Math.sin(w) * e, y - e + Math.cos(w) * e];
      const [za, ya] = P(a), [zb, yb] = P(c), n0: THREE.Vector3Tuple = [0, Math.cos(a), Math.sin(a)], n1: THREE.Vector3Tuple = [0, Math.cos(c), Math.sin(c)]; b.quad([[xa + e, ya, za], [xb - e, ya, za], [xb - e, yb, zb], [xa + e, yb, zb]], [n0, n0, n1, n1], [[xa, za], [xb, za], [xb, zb], [xa, zb]], 2);
      for (const s of [-1, 1]) { const xe = s < 0 ? xa + e : xb - e, X = (w: number) => xe + s * Math.sin(w) * e, Y = (w: number) => y - e + Math.cos(w) * e; b.quad([[X(a), Y(a), B.z0], [X(a), Y(a), zf - e], [X(c), Y(c), zf - e], [X(c), Y(c), B.z0]], [[s * Math.sin(a), Math.cos(a), 0], [s * Math.sin(a), Math.cos(a), 0], [s * Math.sin(c), Math.cos(c), 0], [s * Math.sin(c), Math.cos(c), 0]], [[X(a), B.z0], [X(a), zf], [X(c), zf], [X(c), B.z0]], 2); } }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { // round corners
      const cx = s < 0 ? xa + e : xb - e, P = (o: number, w: number): [THREE.Vector3Tuple, THREE.Vector3Tuple] => { const n: THREE.Vector3Tuple = [s * Math.sin(w) * Math.cos(o), Math.cos(w), Math.sin(w) * Math.sin(o)]; return [[cx + n[0] * e, y - e + n[1] * e, zf - e + n[2] * e], n]; };
      const o0 = (i / 4) * Math.PI / 2, o1 = ((i + 1) / 4) * Math.PI / 2, w0 = (j / 4) * Math.PI / 2, w1 = ((j + 1) / 4) * Math.PI / 2, A = P(o0, w0), B2 = P(o1, w0), C2 = P(o1, w1), D = P(o0, w1); b.quad([A[0], B2[0], C2[0], D[0]], [A[1], B2[1], C2[1], D[1]], [A, B2, C2, D].map((q) => [q[0][0], q[0][2]] as P2) as [P2, P2, P2, P2], 2); }
    b.quad([[xa + e, y - e, zf], [xb - e, y - e, zf], [xb - e, FLOOR.shallow, zf], [xa + e, FLOOR.shallow, zf]], [0, 0, 1], [[xa, y - e], [xb, y - e], [xb, FLOOR.shallow], [xa, FLOOR.shallow]], 1);
    for (const s of [-1, 1]) { const x = s < 0 ? xa : xb; b.quad([[x, y - e, B.z0], [x, y - e, zf - e], [x, FLOOR.deep, zf - e], [x, FLOOR.deep, B.z0]], [s, 0, 0], [[B.z0, y - e], [zf - e, y - e], [zf - e, FLOOR.deep], [B.z0, FLOOR.deep]], 1);
      for (let i = 0; i < 4; i++) { const o0 = (i / 4) * Math.PI / 2, o1 = ((i + 1) / 4) * Math.PI / 2, cx = s < 0 ? xa + e : xb - e, N = (o: number): THREE.Vector3Tuple => [s * Math.cos(o), 0, Math.sin(o)], P = (o: number, h: number): THREE.Vector3Tuple => [cx + s * Math.cos(o) * e, h, zf - e + Math.sin(o) * e]; b.quad([P(o0, y - e), P(o1, y - e), P(o1, FLOOR.shallow), P(o0, FLOOR.shallow)], [N(o0), N(o1), N(o1), N(o0)], [[0, y - e], [0.03, y - e], [0.03, FLOOR.shallow], [0, FLOOR.shallow]], 1); } } }
  add(b.done(), basinMaterial(u), false, "basin");

  yield;
  /* edge stones: a rounded lip all round */
  const c = new Build(), W = 0.34, H = 0.09, r = 0.035, inner = -0.03, prof: [number, number, number, number][] = [];
  for (const [cx, cy, a0] of [[inner + r, -0.05 + r, 270], [inner + r, 0.04 - r, 180], [inner + W - r, 0.04 - r, 90]] as const) for (let i = 0; i <= 4; i++) { const a = ((a0 - (i / 4) * 90) * Math.PI) / 180; prof.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
  prof.push([inner + W, -0.05, 1, 0]); void H;
  const off = (d: number) => outline(d), dirs = outline(1), rings = prof.map((q) => off(q[0])); let total = 0; const cum = [0];
  for (let i = 0; i < L; i++) { const p = line[i]!, q = line[(i + 1) % L]!; total += Math.hypot(q[0] - p[0], q[1] - p[1]); cum.push(total); }
  const stone = total / Math.round(total / 0.62);
  for (let i = 0; i < L; i++) { const j = (i + 1) % L; if (cum[i + 1]! - cum[i]! < 1e-6) continue;
    const no = (w: number, q: [number, number, number, number]): THREE.Vector3Tuple => { const dx = dirs[w]![0] - line[w]![0], dz = dirs[w]![1] - line[w]![1]; return [dx * q[2], q[3], dz * q[2]]; };
    for (let k = 0; k < prof.length - 1; k++) { const A = prof[k]!, B = prof[k + 1]!, P = (w: number, e: number, h: number): THREE.Vector3Tuple => [rings[e]![w]![0], h, rings[e]![w]![1]];
      c.quad([P(i, k, A[1]), P(j, k, A[1]), P(j, k + 1, B[1]), P(i, k + 1, B[1])], [no(i, A), no(j, A), no(j, B), no(i, B)], [[cum[i]! / stone, 0.5], [cum[i + 1]! / stone, 0.5], [cum[i + 1]! / stone, 0.5], [cum[i]! / stone, 0.5]], 0); } }
  add(c.done(), pavingMaterial(u, "pool-edge", "#fdf8ee", "#d9cbb4", "vec2(1.0, 1.0)", 0.03, 0.5), true, "edge");

  yield;
  /* deck: big pale slabs around the pool, thin round border */
  const hx = PLACE.w / 2, hz = PLACE.d / 2, rc = 0.25, shape = new THREE.Shape(), hole = outline(0.28);
  const rr = (s: THREE.Shape | THREE.Path, X: number, Z: number, q: number) => { s.moveTo(-X + q, -Z); s.lineTo(X - q, -Z); s.absarc(X - q, -Z + q, q, -Math.PI / 2, 0, false); s.lineTo(X, Z - q); s.absarc(X - q, Z - q, q, 0, Math.PI / 2, false); s.lineTo(-X + q, Z); s.absarc(-X + q, Z - q, q, Math.PI / 2, Math.PI, false); s.lineTo(-X, -Z + q); s.absarc(-X + q, -Z + q, q, Math.PI, Math.PI * 1.5, false); };
  rr(shape, hx - 0.03, hz - 0.03, rc); shape.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z))));
  const sg = new THREE.ShapeGeometry(shape, 4).toNonIndexed(), sp = sg.attributes.position!, d = new Build();
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), z = -sp.getY(i); d.v([x, 0, z], up, [x + 0.05, z + 0.02], 0); d.idx.push(i); }
  const rim = new THREE.Shape(); rr(rim, hx, hz, rc + 0.03); const rp = rim.getPoints(5), RN = rp.length - 1;
  for (let i = 0; i < RN; i++) { const A = rp[i]!, B = rp[i + 1]!; const nm = (p: THREE.Vector2): P2 => { const qx = Math.max(Math.abs(p.x) - (hx - rc), 0) * Math.sign(p.x), qz = Math.max(Math.abs(p.y) - (hz - rc), 0) * Math.sign(p.y), l = Math.hypot(qx, qz) || 1; return [qx / l, -qz / l]; }, na = nm(A), nb = nm(B);
    const lay: [number, number, number, number][] = [[0.03, 0, 0, 1], [0.009, -0.009, 0.707, 0.707], [0, -0.03, 1, 0], [0, -0.3, 1, 0]];
    for (let k = 0; k < 3; k++) { const a = lay[k]!, e = lay[k + 1]!, P = (p: THREE.Vector2, n: P2, w: typeof a): THREE.Vector3Tuple => [p.x - n[0] * w[0], w[1], -p.y - n[1] * w[0]], M = (n: P2, w: typeof a): THREE.Vector3Tuple => [n[0] * w[2], w[3], n[1] * w[2]]; d.quad([P(A, na, a), P(B, nb, a), P(B, nb, e), P(A, na, e)], [M(na, a), M(nb, a), M(nb, e), M(na, e)], [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]], 1); } }
  add(d.done(), pavingMaterial(u, "pool-deck", "#e4cda6", "#c9ae83", "vec2(1.25, 1.25)", 0.02, 0.85), false, "deck");

  yield;
  /* moving part */
  const mv = new THREE.Group(); mv.name = "mv-water"; group.add(mv);
  const ws = new THREE.Shape(line.map(([x, z]) => new THREE.Vector2(x, -z))), wg = new THREE.ShapeGeometry(ws).rotateX(-Math.PI / 2); wg.setAttribute("kind", new THREE.Float32BufferAttribute(new Array(wg.attributes.position!.count).fill(0), 1));
  const surface = new THREE.Mesh(wg, surfaceMaterial(u)); surface.position.y = WATER_Y; surface.receiveShadow = false; surface.renderOrder = 4; surface.name = "surface"; mv.add(surface);
  // the shader works in the place's own coordinates; the plane sits at y = 0 of its mesh

  yield;
  /* ropes: chunky floats on a line, bobbing with the water */
  const fl = lathe([[0.024, -0.076], [0.068, -0.063], [0.079, 0], [0.068, 0.063], [0.024, 0.076]], 9), at: { x: number; z: number; ry: number; c: number }[] = [];
  const rope = (xa: number, za: number, xb: number, zb: number, pat: (i: number, n: number) => number) => { const l = Math.hypot(xb - xa, zb - za), n = Math.floor((l - 0.16) / 0.2), g0 = (l - (n - 1) * 0.2) / 2, ry = Math.atan2(-(zb - za), xb - xa); for (let i = 0; i < n; i++) { const k = (g0 + i * 0.2) / l; at.push({ x: xa + (xb - xa) * k, z: za + (zb - za) * k, ry, c: pat(i, n) }); }
    put(mv, cyl(0.014, 0.014, l, 6), mat("porcelain", "satin"), { at: [(xa + xb) / 2, WATER_Y + 0.012, (za + zb) / 2], rot: [0, ry, Math.PI / 2], shadow: false }); };
  for (let i = 0; i < LANES.z.length - 1; i++) { const z = (LANES.z[i]! + LANES.z[i + 1]!) / 2; rope(LANES.x0 + 0.06, z, LANES.x1, z, (k, n) => (k < 5 || k >= n - 5 ? 0 : Math.floor(k / 4) % 2 ? 0 : 1)); }
  rope(LANES.x0, z0, LANES.x0, z1, (k) => (k % 3 === 1 ? 2 : 1));
  const fm = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.45 }); fm.name = "pool-floats";
  fm.onBeforeCompile = (s) => { s.uniforms.uT = u.uT; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <project_vertex>", `#include <project_vertex>
    { vec4 w = modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0); float x = instanceMatrix[3].x, z = instanceMatrix[3].z; mvPosition.xyz += w.xyz * (sin(x * 2.1 + uT * 1.7) + sin(z * 2.7 - uT * 1.3 + x)) * 0.008; gl_Position = projectionMatrix * mvPosition; }`); };
  const floats = new THREE.InstancedMesh(fl, fm, at.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), One = new THREE.Vector3(1, 1, 1), cols = [C.terracotta, C.porcelain, C.butter].map((h) => new THREE.Color(h));
  at.forEach((f, i) => { M.compose(new THREE.Vector3(f.x, WATER_Y + 0.012, f.z), Q.setFromEuler(E.set(0, f.ry, Math.PI / 2, "YXZ")), One); floats.setMatrixAt(i, M); floats.setColorAt(i, cols[f.c]!); });
  floats.castShadow = true; floats.receiveShadow = true; floats.name = "floats"; mv.add(floats);

  yield;
  /* drops */
  const DN = 96, dropG = new THREE.SphereGeometry(1, 6, 4), drops = new THREE.InstancedMesh(dropG, new THREE.MeshStandardMaterial({ color: "#f2fcff", roughness: 0.15, transparent: true, opacity: 0.9, emissive: "#bfeaf4", emissiveIntensity: 0.25 }), DN);
  drops.frustumCulled = false; drops.renderOrder = 5; drops.name = "drops"; mv.add(drops);
  const dp = Array.from({ length: DN }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, s: 0 })); drops.count = 0;
  let next = 0, last = NaN; const rnd = rng(5), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), I = new THREE.Quaternion();

  return {
    group,
    body(slot, x, z, heading, speed, kick, ring, half = 0.62) { const a = u.uBody.value[slot], w = u.uDo.value[slot]; if (!a || !w) return; a.set(x, z, Math.sin(heading), Math.cos(heading)); w.set(speed, kick, ring, half); },
    splash(x, y, z, n, power = 1) { for (let i = 0; i < n; i++) { const d = dp[next]!, a = rnd() * TAU, o = (0.25 + rnd() * 0.75) * power; next = (next + 1) % DN; d.x = x + Math.cos(a) * 0.05; d.y = y; d.z = z + Math.sin(a) * 0.05; d.vx = Math.cos(a) * 0.45 * o; d.vz = Math.sin(a) * 0.45 * o; d.vy = (0.9 + rnd() * 0.8) * o; d.s = 0.012 + rnd() * 0.02; } },
    update(t, night) {
      const dt = Number.isFinite(last) ? Math.min(Math.max(t - last, 0), 0.05) : 0; last = t; u.uT.value = t % 3600; u.uNight.value += (night - u.uNight.value) * (dt ? Math.min(1, dt * 2.5) : 1);
      let live = 0;
      for (const d of dp) { if (d.s <= 0) continue; d.vy -= 5.2 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y < WATER_Y - 0.03) { d.s = 0; continue; } drops.setMatrixAt(live++, M.compose(P3.set(d.x, d.y, d.z), I, S3.set(d.s, d.s * (1 + Math.min(Math.abs(d.vy) * 0.35, 0.8)), d.s))); }
      drops.count = live; drops.visible = live > 0;
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}
export function buildWater(): Water { return finish(waterSteps()); }
