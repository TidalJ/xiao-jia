/* The ground of the beach: sand that slopes into the sea, the moving water with foam, and the sky behind it.
   Everything is driven by the distance to the shoreline, so the look is decided in `shore()`.
   No image files: the water reads one small noise texture that is computed once at start (128 x 128). */
import * as THREE from "three";
import { C } from "../shared/kit";

export const W = 18, D = 20;
/** Still water level. Dry sand is y = 0. */
export const WATER_Y = -0.1;
const CORNER = 3.2, FLOOR_Y = -1.75;
/** Rocky point that carries the lighthouse: x, z, radius. */
export const HEAD: [number, number, number] = [5.6, -6.35, 2.75];
/** Rocks standing in the water: x, z, radius. They get their own foam. */
export const SEA_ROCKS: [number, number, number][] = [[2.15, -7.0, 0.62], [8.2, -8.35, 0.6], [-8.05, -0.1, 0.5]];

/* ---------------- shape of the coast ---------------- */
const line = (x: number) => -2.9 - 0.55 * x + 0.55 * Math.sin(x * 0.55 + 0.4);
const slope = (x: number) => -0.55 + 0.3025 * Math.cos(x * 0.55 + 0.4);
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** Distance to the mean waterline: positive in the sea, negative on the beach. */
export function shore(x: number, z: number): number {
  const s = slope(x), beach = (line(x) - z) / Math.sqrt(1 + s * s);
  return smin(beach, Math.hypot(x - HEAD[0], z - HEAD[1]) - HEAD[2], 1.6);
}
/** Smoother cousin of shore() that bends the wave lines around the headland. */
const waveDist = (x: number, z: number) => { const s = slope(x); return smin((line(x) - z) / Math.sqrt(1 + s * s), Math.hypot(x - HEAD[0], z - HEAD[1]) - HEAD[2], 5.5); };
const ss = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x: number, z: number, cx: number, cz: number, rx: number, rz: number) => { const q = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2; return q >= 1 ? 0 : (1 - q) ** 2; };
/** Height of the sand. Flat (y = 0) wherever people walk, dunes at the right edge and in the front corners. */
export function groundY(x: number, z: number): number {
  const d = shore(x, z);
  let y = d < -1.7 ? 0 : d < 0 ? WATER_Y * ((d + 1.7) / 1.7) ** 1.6 : WATER_Y - 1.15 * (1 - Math.exp(-d * 0.3));
  if (d < 0) {
    const dune = 0.5 * bump(x, z, 9.3, 1.6, 1.9, 4.6) + 0.55 * bump(x, z, 9.2, 8.6, 2.9, 3.0) + 0.6 * bump(x, z, -9.2, 9.0, 3.3, 3.4) + 0.12 * bump(x, z, -9.4, 5.2, 1.6, 2.4);
    y += dune * ss(0, -1.2, d);
  }
  return y;
}
/** Point on the beach at distance `d` from the waterline (negative = dry side) for a given x. */
export function shorePoint(x: number, d: number): [number, number] {
  let z = line(x) - d;
  for (let i = 0; i < 12; i++) z += (shore(x, z) - d) * 0.8;
  return [x, z];
}

/* Square grid bent to a rectangle with round corners, so the slab has a clean outline. */
function warp(u: number, v: number): [number, number] {
  const s = Math.max(Math.abs(u), Math.abs(v));
  if (s < 1e-6) return [0, 0];
  const bx = (u / s) * W / 2, bz = (v / s) * D / 2, ix = W / 2 - CORNER, iz = D / 2 - CORNER, ox = Math.abs(bx) - ix, oz = Math.abs(bz) - iz;
  let x = bx, z = bz;
  if (ox > 0 && oz > 0) {
    const a = ox >= oz ? (oz / ox) * Math.PI / 4 : Math.PI / 2 - (ox / oz) * Math.PI / 4;
    x = Math.sign(bx) * (ix + CORNER * Math.cos(a)); z = Math.sign(bz) * (iz + CORNER * Math.sin(a));
  }
  return [x * s, z * s];
}

/* ---------------- shared state of the shaders ---------------- */
const col = (c: THREE.ColorRepresentation, h = 0, s = 0, l = 0) => new THREE.Color(c).offsetHSL(h, s, l);
const mix = (a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);

function* noiseTexture(): Generator<void, THREE.DataTexture> {
  const N = 128, data = new Uint8Array(N * N * 4);
  const rnd = (x: number, y: number, s: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const value = (x: number, y: number, p: number, s: number) => {
    const X = (x / N) * p, Y = (y / N) * p, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
    const at = (q: number, r: number) => rnd(((q % p) + p) % p, ((r % p) + p) % p, s);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  const CELLS = 7;
  for (let y = 0; y < N; y++) { if (y && y % 22 === 0) yield; for (let x = 0; x < N; x++) {
    const X = (x / N) * CELLS, Y = (y / N) * CELLS, i = Math.floor(X), j = Math.floor(Y);
    let f1 = 9, f2 = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const ci = (i + a + CELLS) % CELLS, cj = (j + b + CELLS) % CELLS;
      const dx = i + a + 0.12 + 0.76 * rnd(ci, cj, 5) - X, dy = j + b + 0.12 + 0.76 * rnd(ci, cj, 9) - Y, q = Math.sqrt(dx * dx + dy * dy);
      if (q < f1) { f2 = f1; f1 = q; } else if (q < f2) f2 = q;
    }
    const k = (y * N + x) * 4;
    data[k] = Math.min(255, (f2 - f1) * 300);
    data[k + 1] = 255 * (value(x, y, 4, 1) * 0.55 + value(x, y, 9, 2) * 0.3 + value(x, y, 18, 3) * 0.15);
    data[k + 2] = 255 * (value(x, y, 10, 4) * 0.65 + value(x, y, 23, 5) * 0.35);
    data[k + 3] = 255 * (value(x, y, 11, 6) * 0.65 + value(x, y, 21, 7) * 0.35);
  } }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
let noise: THREE.DataTexture | null = null;

/** Colour of the dry sand, for things made of sand. */
export const SAND = col(mix(C.sand, C.butter, 0.42), 0, 0.02, 0.01);

/** Direction to the low sun at dusk, in place space (over the sea, back-left). */
export const SUNSET_DIR = new THREE.Vector3(-0.42, 0.2, -0.89).normalize();
const DAY_DIR = new THREE.Vector3(0.38, 0.62, -0.7).normalize();

interface Uni { uT: { value: number }; uK: { value: number }; uNoise: { value: THREE.DataTexture } }
/* Rhythm of the waves: one wave every PERIOD seconds, WAVE units apart. The same function wets the sand. */
const RHYTHM = /* glsl */`
uniform float uT, uK; uniform sampler2D uNoise;
const float PERIOD = 6.4; const float WAVE = 2.15;
float shorePhase(vec2 p){ return 0.22 * sin(p.x * 0.31 + p.y * 0.12) + 0.13 * sin(p.y * 0.47 - p.x * 0.25 + 1.7) + 0.07 * sin(p.x * 1.05 + p.y * 0.8); }
// how far the water runs up the sand, p = 0 when a wave arrives
float reach(float p){ float a = p < 0.38 ? p / 0.76 : 0.5 + (p - 0.38) / 1.24; return 0.32 - 0.5 * cos(6.28318 * a); }
float wetReach(float p){ float dry = 0.82 - 0.40 * (p < 0.38 ? p + 0.62 : p - 0.38), r = reach(p), h = max(0.16 - abs(dry - r), 0.0); return max(dry, r) + h * h * 1.5; }
`;

/* ---------------- sand ---------------- */
function sandMaterial(u: Uni): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95, metalness: 0, name: "beach-sand" });
  const dry = SAND.clone(), warm = col(mix(C.sand, C.apricot, 0.2), 0, 0.02, -0.02), wet = mix(C.sand, C.honey, 0.72), deep = mix(C.sand, C.pine, 0.45);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uDry: { value: dry }, uWarm: { value: warm }, uWet: { value: wet }, uDeep: { value: deep } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float shoreD; varying float vD; varying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvD = shoreD; vP = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vD; varying vec3 vP; uniform vec3 uDry, uWarm, uWet, uDeep;\n${RHYTHM}\nfloat gWet;`)
      .replace("#include <color_fragment>", /* glsl */`#include <color_fragment>
        vec4 n0 = texture2D(uNoise, vP.xz * 0.034);
        float p0 = fract(uT / PERIOD + shorePhase(vP.xz));
        float d0 = vD + (n0.g - 0.5) * 0.5;
        float line0 = -wetReach(p0);
        gWet = smoothstep(line0 - 0.05, line0 + 0.1, d0);
        float damp = smoothstep(-1.65, -0.8, d0) * 0.42;
        vec3 sandC = mix(uDry, uWarm, smoothstep(0.42, 0.62, n0.g) * 0.4 + smoothstep(0.02, 0.3, vP.y) * 0.25);
        sandC = mix(sandC, uWet, max(damp, gWet * 0.85));
        sandC = mix(sandC, uDeep, smoothstep(0.3, 2.6, vD));
        diffuseColor.rgb = sandC;
      `)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, 0.28, gWet * 0.85);");
  };
  return m;
}
function sideMaterial(): THREE.MeshStandardMaterial { return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, name: "beach-side" }); }

/* ---------------- water ---------------- */
const WATER_VERT = /* glsl */`
attribute float shoreD, waveD, ground, rim; varying float vD, vWave, vRim; varying vec3 vP, vW;
${RHYTHM}
void main(){
  vD = shoreD; vWave = waveD; vRim = rim; vec3 p = position;
  float ph = shorePhase(p.xz), n = texture2D(uNoise, p.xz * 0.03).g - 0.5;
  float f = fract((waveD + n * 0.5) / WAVE + uT / PERIOD + ph);
  float far = smoothstep(0.2, 1.8, shoreD);
  float crest = exp(-f * 7.0) + exp(-(1.0 - f) * 16.0);
  float swell = sin(p.x * 0.9 + p.z * 0.6 + uT * 0.8) * 0.018 + sin(p.x * -0.5 + p.z * 1.1 + uT * 0.62) * 0.02;
  float h = ${WATER_Y.toFixed(3)} + (crest * mix(0.075, 0.035, smoothstep(2.0, 6.0, shoreD)) + swell) * far * (1.0 - rim * 0.75);
  p.y = shoreD < 0.9 ? max(h, ground + 0.014) : h;
  vP = p;
  vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const WATER_FRAG = /* glsl */`
varying float vD, vWave, vRim; varying vec3 vP, vW; uniform vec3 uFloat[5];
uniform vec3 uShallow, uMid, uFar, uFoam, uHaze, uSunCol, uSunDir, uDayHaze, uNShallow, uNMid, uNFar, uNFoam;
${RHYTHM}
void main(){
  vec2 q = vP.xz;
  vec4 a = texture2D(uNoise, q * 0.030 + vec2(uT * 0.0016, 0.0));
  float ph = shorePhase(q), p = fract(uT / PERIOD + ph);
  float d = vD + (a.g - 0.5) * 0.5;                       // same wobble as the sand
  float edge = -reach(p);
  float inside = d - edge;                                 // > 0 = under water
  if (inside < 0.0) discard;

  // depth colour
  vec3 cS = mix(uShallow, uNShallow, uK), cM = mix(uMid, uNMid, uK), cF = mix(uFar, uNFar, uK), foamC = mix(uFoam, uNFoam, uK);
  vec3 c = mix(cS, cM, smoothstep(0.2, 2.7, d)); c = mix(c, cF, smoothstep(2.4, 7.2, d + (a.g - 0.5) * 1.6));

  // light net on the bottom, two layers sliding over each other
  vec2 wob = (texture2D(uNoise, q * 0.11 + uT * vec2(0.006, -0.004)).ba - 0.5) * 0.055;
  float n1 = texture2D(uNoise, q * 0.150 + wob + vec2(uT * 0.011, uT * 0.007)).r, n2 = texture2D(uNoise, q * 0.118 - wob + vec2(-uT * 0.009, uT * 0.006) + 0.37).r;
  float net = 1.0 - smoothstep(0.02, 0.30, min(n1, n2) * 0.75 + abs(n1 - n2) * 0.30);
  c += mix(cS, foamC, 0.5) * net * net * 0.30 * smoothstep(0.1, 0.9, d) * (1.0 - smoothstep(1.6, 5.0, d) * 0.85);

  // rolling waves: crest line, lace behind it
  vec4 b = texture2D(uNoise, q * 0.062 + vec2(-uT * 0.004, uT * 0.003));
  float wn = texture2D(uNoise, q * 0.03).g - 0.5;
  float f = fract((vWave + wn * 0.5) / WAVE + uT / PERIOD + ph);
  float near = 1.0 - smoothstep(0.8, 5.0, vWave);
  float gaps = smoothstep(0.40, 0.56, texture2D(uNoise, q * 0.052 + 0.51 + vec2(0.0, uT * 0.003)).g + near * 0.13);
  float width = mix(0.05, 0.15, near) * (0.35 + 0.65 * gaps);
  float tear = texture2D(uNoise, q * 0.17 + wob * 0.6).b - 0.5;
  float lip = (1.0 - smoothstep(width * 0.5, width, f + tear * 0.10)) * smoothstep(0.0, 0.012, f) * gaps;
  float cell = texture2D(uNoise, q * 0.33 + wob * 1.6).r + tear * 0.16;
  float lace = (1.0 - smoothstep(0.10, 0.20 + 0.16 * (1.0 - f), cell + f * 0.30)) * (1.0 - smoothstep(0.10, 0.50, f)) * near * gaps;
  float front = smoothstep(0.86, 1.0, f) * (0.5 + 0.5 * near);
  c = mix(c, cM * 0.86, front * 0.35);                     // darker face in front of the crest
  float foam = max(lip, lace * 0.75) * smoothstep(0.0, 0.5, vD);

  // thin sheet that runs up the sand: bright edge and bubbles
  float sheet = 1.0 - smoothstep(0.04, 0.10 + 0.14 * b.b, inside + tear * 0.10);
  float froth = smoothstep(0.62, 0.05, inside) * (0.35 + 0.65 * smoothstep(1.0, 0.25, p));
  float bubbles = smoothstep(0.60 - froth * 0.30, 0.68 - froth * 0.30, texture2D(uNoise, q * 0.46 + wob * 1.5 + vec2(uT * 0.004, 0.0)).b) * froth;
  // rings around the things that float
  float rings = 0.0;
  for (int i = 0; i < 5; i++) { float e = length(q - uFloat[i].xy) - uFloat[i].z; float w = fract(uT * 0.22 + float(i) * 0.37); rings = max(rings, (1.0 - smoothstep(0.02, 0.05, abs(e - 0.05 - w * 0.5 + tear * 0.10))) * (1.0 - w) * 0.8); rings = max(rings, 1.0 - smoothstep(0.02, 0.10, abs(e) + tear * 0.08)); }
  foam = max(foam, rings * 0.8);
  foam = clamp(max(foam, max(sheet, bubbles * 0.85)), 0.0, 1.0);

  // surface: sky reflection and sun glitter
  vec2 rn = vec2(texture2D(uNoise, q * vec2(0.40, 0.62) + uT * vec2(0.021, 0.013)).b + texture2D(uNoise, q * vec2(0.52, 0.80) - uT * vec2(0.017, 0.022)).a - 1.0, texture2D(uNoise, q * vec2(0.40, 0.62) + uT * vec2(0.021, 0.013)).a + texture2D(uNoise, q * vec2(0.52, 0.80) - uT * vec2(0.017, 0.022)).b - 1.0);
  vec3 V = normalize(cameraPosition - vW), N = normalize(vec3(rn.x * 0.55, 1.0, rn.y * 0.55));
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 haze = mix(uDayHaze, uHaze, uK);
  c = mix(c, haze, fres * mix(0.45, 0.8, uK));
  float spec = pow(max(dot(N, normalize(V + uSunDir)), 0.0), mix(190.0, 46.0, uK));
  vec2 toSun = normalize(uSunDir.xz), away = vW.xz - cameraPosition.xz; float off = abs(away.x * toSun.y - away.y * toSun.x) / (0.6 + 0.16 * length(away));
  c += mix(vec3(1.0, 0.97, 0.88), uSunCol, uK) * smoothstep(0.36, 0.72, spec) * mix(0.45, 1.0 - smoothstep(0.25, 1.0, off), uK) * smoothstep(0.4, 1.6, d);
  c = mix(c, uSunCol, uK * 0.28 * (1.0 - smoothstep(0.0, 1.1, off)) * smoothstep(0.8, 3.0, d));

  c = mix(c, foamC, foam * 0.94);
  c = mix(c, haze, smoothstep(0.0, 1.0, vRim) * 0.9);      // melts into the sky at the far edge
  float alpha = mix(0.26, 0.97, 1.0 - exp(-max(d + 0.15, 0.0) * 1.25));
  alpha = max(alpha, foam * 0.95) * smoothstep(0.0, 0.03, inside);
  gl_FragColor = vec4(c, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const EDGE_FRAG = /* glsl */`
varying vec3 vP; uniform float uK; uniform vec3 uMid, uFar, uNMid, uNFar;
void main(){
  float h = clamp((vP.y - (${(-1.25).toFixed(2)})) / 1.15, 0.0, 1.0);
  vec3 c = mix(mix(uFar, uNFar, uK) * 0.8, mix(uMid, uNMid, uK), h * h);
  c = mix(c, vec3(0.93, 0.98, 1.0), smoothstep(0.955, 0.985, h) * 0.6);
  gl_FragColor = vec4(c, mix(0.96, 0.82, h));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* ---------------- sky ---------------- */
const SKY_FRAG = /* glsl */`
varying vec2 vUv; varying vec3 vP; uniform float uK, uT; uniform sampler2D uNoise; uniform vec3 uD0, uD1, uD2, uN0, uN1, uN2, uN3, uSunCol; uniform vec2 uSun; uniform float uLen;
void main(){
  float v = vUv.y, u = vUv.x;
  vec3 day = mix(uD0, uD1, smoothstep(0.0, 0.34, v)); day = mix(day, uD2, smoothstep(0.3, 1.0, v));
  vec3 eve = mix(uN0, uN1, smoothstep(0.0, 0.22, v)); eve = mix(eve, uN2, smoothstep(0.18, 0.52, v)); eve = mix(eve, uN3, smoothstep(0.48, 0.95, v));
  vec2 s = vec2((u - uSun.x) * uLen, (v - uSun.y) * 7.6);
  float r = length(s);
  eve += uSunCol * (exp(-r * 0.75) * 0.42);
  eve = mix(eve, mix(vec3(1.0, 0.50, 0.20), vec3(1.0, 0.72, 0.34), smoothstep(-0.8, 0.8, s.y)) * 1.25, 1.0 - smoothstep(0.92, 0.95, r));
  // long soft streaks of cloud
  float st = texture2D(uNoise, vec2(u * 1.1 + uT * 0.0007, v * 1.9)).g * 0.7 + texture2D(uNoise, vec2(u * 2.3 - uT * 0.0005, v * 5.0 + 0.3)).g * 0.3;
  float band = smoothstep(0.52, 0.72, st) * smoothstep(0.05, 0.16, v);
  band *= smoothstep(0.0, 0.3, u) * smoothstep(1.0, 0.75, u); day = mix(day, vec3(1.0), band * 0.4); eve = mix(eve, mix(vec3(1.0, 0.62, 0.52), vec3(0.95, 0.66, 0.78), v), band * 0.6);
  // stars
  vec2 g = vec2(u * uLen, v * 7.6) * 2.1; vec2 id = floor(g); float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453), h2 = fract(h * 91.7);
  float star = (1.0 - smoothstep(0.02, 0.075, length(fract(g) - 0.5 - (vec2(h, h2) - 0.5) * 0.7))) * step(0.72, h) * smoothstep(0.42, 0.75, v) * (0.6 + 0.4 * sin(uT * (1.0 + h2 * 2.0) + h * 40.0));
  eve += star * 0.9;
  float al = (1.0 - smoothstep(0.55, 1.0, v)) * smoothstep(0.0, 0.10, u) * smoothstep(1.0, 0.90, u);
  gl_FragColor = vec4(mix(day, eve, uK), al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Coast { group: THREE.Group; /** up to five floating things that get a foam ring: x, z, radius */ floats: THREE.Vector3[]; /** t in seconds, k = 0 day .. 1 dusk */ update: (t: number, k: number) => void }

/** Sand, sea and sky. `sky: false` leaves the sky out, `res` is the number of grid cells along the long side. */
export function buildCoast(o: CoastOptions = {}): Coast { const g = coastSteps(o); for (;;) { const r = g.next(); if (r.done) return r.value; } }
export interface CoastOptions { sky?: boolean; res?: number }
/** The same in small steps, so that the page stays responsive while it is built. */
export function* coastSteps(o: CoastOptions = {}): Generator<void, Coast> {
  const { sky = true, res = 64 } = o;
  if (!noise) { noise = yield* noiseTexture(); yield; }
  const u: Uni = { uT: { value: 0 }, uK: { value: 0 }, uNoise: { value: noise } };
  const group = new THREE.Group(); group.name = "coast";
  const nx = Math.round(res * 0.9), nz = res, P: [number, number][] = [], dist: number[] = [], gy: number[] = [];
  for (let j = 0; j <= nz; j++) { if (j && j % 32 === 0) yield; for (let i = 0; i <= nx; i++) { const [x, z] = warp((i / nx) * 2 - 1, (j / nz) * 2 - 1); P.push([x, z]); dist.push(shore(x, z)); gy.push(groundY(x, z)); } }
  yield;
  const id = (i: number, j: number) => j * (nx + 1) + i;

  /* sand */
  const pos: number[] = [], nor: number[] = [], sandIdx: number[] = [], seaIdx: number[] = [];
  const e = 0.05;
  for (let k = 0; k < P.length; k++) { if (k && k % 1000 === 0) yield; const [x, z] = P[k]!; pos.push(x, gy[k]!, z); const n = new THREE.Vector3(groundY(x - e, z) - groundY(x + e, z), 2 * e, groundY(x, z - e) - groundY(x, z + e)).normalize(); nor.push(n.x, n.y, n.z); }
  yield;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = id(i, j), b = id(i + 1, j), c = id(i, j + 1), d = id(i + 1, j + 1);
    // the diagonal follows the shoreline, so its edge stays smooth
    const tri = Math.abs(dist[a]! - dist[d]!) < Math.abs(dist[b]! - dist[c]!) ? [a, c, d, a, d, b] : [a, c, b, b, c, d];
    if (Math.min(dist[a]!, dist[b]!, dist[c]!, dist[d]!) < 5.2) sandIdx.push(...tri);
    if (Math.max(dist[a]!, dist[b]!, dist[c]!, dist[d]!) > -1.3) seaIdx.push(...tri);
  }
  const attr = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
  const sandG = new THREE.BufferGeometry();
  sandG.setAttribute("position", attr(pos, 3)); sandG.setAttribute("normal", attr(nor, 3)); sandG.setAttribute("shoreD", attr(dist, 1)); sandG.setIndex(sandIdx);
  const sand = new THREE.Mesh(sandG, sandMaterial(u)); sand.name = "mv-sand"; sand.receiveShadow = true; group.add(sand);

  yield;

  /* outline of the slab, clockwise from the front right corner */
  const ring: number[] = [];
  for (let j = nz; j > 0; j--) ring.push(id(nx, j));
  for (let i = nx; i > 0; i--) ring.push(id(i, 0));
  for (let j = 0; j < nz; j++) ring.push(id(0, j));
  for (let i = 0; i < nx; i++) ring.push(id(i, nz));
  const outward = (k: number) => { const [x, z] = P[k]!, ix = W / 2 - CORNER, iz = D / 2 - CORNER, ox = Math.abs(x) - ix, oz = Math.abs(z) - iz; const v = new THREE.Vector3(ox > 0 && (oz <= 0 || ox > 0) ? Math.sign(x) * Math.max(ox, 0) : 0, 0, oz > 0 ? Math.sign(z) * Math.max(oz, 0) : 0); return v.normalize(); };

  /* cut side: soft lip, layers of sand, rounded foot */
  const sp: number[] = [], sn: number[] = [], sc: number[] = [], si: number[] = [];
  const cTop = mix(C.sand, C.butter, 0.4), layers = [cTop, cTop, mix(C.sand, C.apricot, 0.34), mix(C.sand, C.apricot, 0.34), mix(C.sand, C.honey, 0.55), mix(C.sand, C.honey, 0.55), mix(C.honey, C.walnut, 0.45), mix(C.honey, C.walnut, 0.45), mix(C.honey, C.walnut, 0.7)];
  const rows: [number, number, number][] = [[0, 0, 0.8], [0.05, -0.05, 0.3], [0.06, -0.42, 0], [0.06, -0.42, 0], [0.06, -0.86, 0], [0.06, -0.86, 0], [0.06, -1.5, 0], [0.03, FLOOR_Y + 0.08, -0.4], [-0.08, FLOOR_Y, -0.9]];
  ring.forEach((k, q) => {
    const [x, z] = P[k]!, n = outward(k), g = gy[k]!, wave = Math.sin(q * 0.16) * 0.05 + Math.sin(q * 0.37 + 1) * 0.03;
    rows.forEach(([out, y, ny], r) => {
      const inner = r >= 2 && r <= 5, yy = Math.min(r < 2 ? g + y : y + (inner ? wave * (r < 4 ? 1 : 0.8) : 0), g + (r < 2 ? y : -0.05 - r * 0.012));
      sp.push(x + n.x * out, yy, z + n.z * out); const v = new THREE.Vector3(n.x, ny, n.z).normalize(); sn.push(v.x, v.y, v.z);
      const c = r < 2 && dist[k]! > -0.6 ? mix(C.sand, C.pine, 0.25) : layers[r]!; sc.push(c.r, c.g, c.b);
    });
  });
  const R = rows.length, L = ring.length;
  for (let q = 0; q < L; q++) for (let r = 0; r < R - 1; r++) { const a = q * R + r, b = ((q + 1) % L) * R + r; si.push(a, a + 1, b, b, a + 1, b + 1); }
  const sideG = new THREE.BufferGeometry(); sideG.setAttribute("position", attr(sp, 3)); sideG.setAttribute("normal", attr(sn, 3)); sideG.setAttribute("color", attr(sc, 3)); sideG.setIndex(si);
  const side = new THREE.Mesh(sideG, sideMaterial()); side.name = "mv-side"; side.receiveShadow = true; group.add(side);

  yield;

  /* water */
  const rim = P.map(([x, z]) => { const s = Math.max(Math.abs(x) / (W / 2), Math.abs(z) / (D / 2)); const back = Math.max(-z / (D / 2), -x / (W / 2)); return sky ? ss(0.8, 1.0, Math.max(back, Math.hypot(Math.max(0, Math.abs(x) - (W / 2 - CORNER)), Math.max(0, Math.abs(z) - (D / 2 - CORNER))) / CORNER * (x < 0 || z < 0 ? 1 : 0))) * (s > 0 ? 1 : 0) : 0; });
  const foamDist = P.map(([x, z], k) => { let d = dist[k]!; for (const [rx, rz, r] of SEA_ROCKS) { const q = Math.hypot(x - rx, z - rz) - r; if (d > -0.3) d = smin(d, q * 1.0 + 0.0, 0.7); } return d; });
  const seaG = new THREE.BufferGeometry();
  seaG.setAttribute("position", attr(P.flatMap(([x, z]) => [x, WATER_Y, z]), 3)); seaG.setAttribute("shoreD", attr(foamDist, 1)); seaG.setAttribute("waveD", attr(P.map(([x, z]) => waveDist(x, z)), 1)); seaG.setAttribute("ground", attr(gy, 1)); seaG.setAttribute("rim", attr(rim, 1)); seaG.setIndex(seaIdx);
  const floats = [0, 1, 2, 3, 4].map(() => new THREE.Vector3(0, 99, 0.3));
  const v3 = (c: THREE.Color) => ({ value: new THREE.Vector3(c.r, c.g, c.b) });
  const colours = {
    uShallow: v3(col(C.water, -0.035, 0.2, 0.0)), uMid: v3(col(C.water, -0.02, 0.22, -0.25)), uFar: v3(col(C.denim, -0.035, 0.34, -0.14)), uFoam: v3(col(C.porcelain)), uDayHaze: v3(mix(C.glass, C.sky, 0.45)),
    uNShallow: v3(mix(C.rose, C.water, 0.5)), uNMid: v3(mix(C.lilac, C.denim, 0.55)), uNFar: v3(col(C.denim, 0.05, 0.02, -0.17)), uNFoam: v3(mix(C.porcelain, C.apricot, 0.28)), uHaze: v3(mix(C.apricot, C.blush, 0.4)),
    uSunCol: v3(mix(C.butter, C.apricot, 0.45)), uSunDir: { value: DAY_DIR.clone() }, uFloat: { value: floats },
  };
  const waterM = new THREE.ShaderMaterial({ uniforms: { ...u, ...colours }, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: true, name: "beach-water" });
  const sea = new THREE.Mesh(seaG, waterM); sea.name = "mv-sea"; sea.renderOrder = 1; group.add(sea);

  yield;

  /* see-through side of the water */
  const wp: number[] = [], wi: number[] = [];
  ring.forEach((k) => { const [x, z] = P[k]!, n = outward(k), wet = dist[k]! > 0.02; wp.push(x + n.x * 0.012, wet ? WATER_Y : gy[k]!, z + n.z * 0.012, x + n.x * 0.062, wet ? Math.min(gy[k]! - 0.02, WATER_Y) : gy[k]!, z + n.z * 0.062); });
  for (let q = 0; q < L; q++) { if (dist[ring[q]!]! < 0.02 && dist[ring[(q + 1) % L]!]! < 0.02) continue; const a = q * 2, b = ((q + 1) % L) * 2; wi.push(a, a + 1, b, b, a + 1, b + 1); }
  const edgeG = new THREE.BufferGeometry(); edgeG.setAttribute("position", attr(wp, 3)); edgeG.setIndex(wi);
  const edge = new THREE.Mesh(edgeG, new THREE.ShaderMaterial({ uniforms: { ...u, ...colours }, vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: EDGE_FRAG, transparent: true, name: "beach-water-edge" }));
  edge.name = "mv-water-edge"; edge.renderOrder = 1; group.add(edge);

  /* sky: a tall soft screen that stands on the far edge of the sea, seen only from the beach side */
  if (sky) {
    const start = ring.findIndex((k) => P[k]![1] < -4.2), end = ring.findIndex((k, q) => q > start && P[k]![0] < -8.9 && P[k]![1] > 4.2), pts = ring.slice(start, end + 1).map((k) => { const n = outward(k), [x, z] = P[k]!; return [x + n.x * 0.02, z + n.z * 0.02, n.x, n.z] as const; });
    const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
    const total = len[len.length - 1]!, kp: number[] = [], kuv: number[] = [], ki: number[] = [], V = 10, H = 7.6;
    pts.forEach(([x, z, a, b], i) => { for (let j = 0; j <= V; j++) { const v = j / V, out = v * v * 1.5; kp.push(x + a * out, WATER_Y - 0.03 + v * H, z + b * out); kuv.push(len[i]! / total, v); } });
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j, b = a + V + 1; ki.push(a, a + 1, b, b, a + 1, b + 1); }
    const skyG = new THREE.BufferGeometry(); skyG.setAttribute("position", attr(kp, 3)); skyG.setAttribute("uv", attr(kuv, 2)); skyG.setIndex(ki);
    // where the sunset direction meets the screen
    let best = 0, bd = -2; pts.forEach(([x, z], i) => { const l = Math.hypot(x, z), q = (x * SUNSET_DIR.x + z * SUNSET_DIR.z) / l; if (q > bd) { bd = q; best = i; } });
    const skyM = new THREE.ShaderMaterial({
      uniforms: { ...u, uLen: { value: total }, uSun: { value: new THREE.Vector2(len[best]! / total, 0.1) }, uSunCol: colours.uSunCol, uD0: colours.uDayHaze, uD1: v3(mix(C.sky, C.water, 0.4)), uD2: v3(col(C.sky, 0.01, 0.12, -0.04)), uN0: colours.uHaze, uN1: v3(mix(C.apricot, C.rose, 0.45)), uN2: v3(mix(C.rose, C.lilac, 0.7)), uN3: v3(mix(C.lilac, C.denim, 0.65)) },
      vertexShader: "varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: SKY_FRAG, transparent: true, depthWrite: false, side: THREE.FrontSide, name: "beach-sky",
    });
    const s = new THREE.Mesh(skyG, skyM); s.name = "mv-sky"; s.renderOrder = -1; group.add(s);
  }
  return {
    group, floats,
    update(t, k) { u.uT.value = t; u.uK.value = k; colours.uSunDir.value.copy(DAY_DIR).lerp(SUNSET_DIR, k).normalize(); },
  };
}
