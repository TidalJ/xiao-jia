/* Puffy toy clouds for the sky over the sea: one smooth skin around a few overlapping balls, flat underneath. */
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { C } from "../shared/kit";

const FRAG = /* glsl */`
varying vec3 vN, vW; uniform float uK; uniform vec3 uTop, uLow, uNTop, uNLow, uSun;
void main(){
  if (vW.z > cameraPosition.z) discard;                    // seen from behind, over the sea, they would hide the beach
  vec3 n = normalize(vN); float up = smoothstep(-0.65, 0.75, n.y);
  vec3 c = mix(mix(uLow, uTop, up), mix(uNLow, uNTop, up) + vec3(1.0, 0.55, 0.3) * 0.28 * pow(max(dot(n, uSun), 0.0), 2.0), uK);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export interface Clouds { group: THREE.Group; update: (t: number, k: number) => void }

/** balls: x, y, z, radius */
function* skin(balls: [number, number, number, number][], half: number): Generator<void, THREE.BufferGeometry> {
  const ball = new THREE.IcosahedronGeometry(1, 7); ball.deleteAttribute("uv"); ball.deleteAttribute("normal"); const g = mergeVertices(ball), p = g.attributes.position!, v = new THREE.Vector3(), o = new THREE.Vector3(), q = new THREE.Vector3();
  const field = (a: THREE.Vector3) => { let d = 9; for (const [x, y, z, r] of balls) { const e = Math.hypot(a.x - x, a.y - y, a.z - z) - r, h = Math.max(0.16 - Math.abs(d - e), 0) / 0.16; d = Math.min(d, e) - h * h * 0.04; } const fl = -a.y - 0.13, h = Math.max(0.14 + -Math.abs(d - fl), 0) / 0.14; return Math.max(d, fl) + h * h * 0.035; };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); o.set(v.x * half, 0.02, 0); const dir = q.set(v.x * 0.55, v.y, v.z).normalize().clone();
    let s = 2.6; for (let j = 0; j < 40; j++) { const d = field(q.copy(o).addScaledVector(dir, s)); if (d < 0.002) break; s -= d * 0.85; if (s < 0.02) break; }
    p.setXYZ(i, o.x + dir.x * s, o.y + dir.y * s, o.z + dir.z * s);
  }
  yield;
  const n = new Float32Array(p.count * 3), e = 0.02, a = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); const f = (x: number, y: number, z: number) => field(q.set(a.x + x, a.y + y, a.z + z)); v.set(f(e, 0, 0) - f(-e, 0, 0), f(0, e, 0) - f(0, -e, 0), f(0, 0, e) - f(0, 0, -e)).normalize().toArray(n, i * 3); }
  g.setAttribute("normal", new THREE.BufferAttribute(n, 3)); return g;
}
const SHAPES: [number, number, number, number][][] = [
  [[-0.72, 0.02, 0, 0.3], [-0.3, 0.2, 0.05, 0.42], [0.22, 0.3, -0.04, 0.5], [0.7, 0.08, 0.04, 0.34], [0.15, 0.02, 0.28, 0.3]],
  [[-0.5, 0.04, 0, 0.3], [-0.08, 0.2, 0, 0.42], [0.42, 0.06, 0.05, 0.32]],
];
/** at: x, y, z, size, shape 0 or 1 */
export function buildClouds(at: CloudAt[]): Clouds { const g = cloudSteps(at); for (;;) { const r = g.next(); if (r.done) return r.value; } }
export type CloudAt = [x: number, y: number, z: number, size: number, shape: number];
/** The same in small steps. */
export function* cloudSteps(at: CloudAt[]): Generator<void, Clouds> {
  const group = new THREE.Group(); group.name = "mv-clouds";
  const u = (c: THREE.ColorRepresentation, d?: THREE.ColorRepresentation, t = 0.5) => { const a = new THREE.Color(c); if (d) a.lerp(new THREE.Color(d), t); return { value: a }; };
  const uK = { value: 0 }, m = new THREE.ShaderMaterial({ name: "beach-clouds", uniforms: { uK, uTop: u(C.porcelain), uLow: u(C.sky, C.porcelain, 0.45), uNTop: u(C.blush, C.lilac, 0.35), uNLow: u(C.lilac, C.denim, 0.35), uSun: { value: new THREE.Vector3(-0.3, -0.05, -0.95).normalize() } }, vertexShader: "varying vec3 vN, vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: FRAG });
  const geo: THREE.BufferGeometry[] = []; for (let i = 0; i < SHAPES.length; i++) { geo.push(yield* skin(SHAPES[i]!, i ? 0.42 : 0.62)); yield; }
  const list = at.map(([x, y, z, s, k]) => { const c = new THREE.Mesh(geo[k]!, m); c.position.set(x, y, z); c.scale.setScalar(s); c.name = "mv-cloud"; group.add(c); return c; });
  return { group, update(t, k) { uK.value = k; list.forEach((c, i) => { c.position.x = at[i]![0] + Math.sin(t * 0.035 + i * 1.9) * 0.7; c.position.y = at[i]![1] + Math.sin(t * 0.22 + i * 2.3) * 0.05; }); } };
}
