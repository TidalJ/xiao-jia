/* Small moving effects: steam, water, foam. Each returns update(k, t); at k = 0 nothing shows. Children are named "mv-…" so mergeStatic leaves them alone. */
import * as THREE from "three";
import { C, sph, type ColorName } from "../shared/kit";

type P3 = [number, number, number];
export type Fx = (k: number, t: number) => void;
const noRay = () => undefined;
/** Nothing shows yet, and the piece's measured size must not grow by an effect. */
const still = (m: THREE.InstancedMesh) => { const z = new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4); for (let i = 0; i < m.count; i++) m.setMatrixAt(i, z); m.boundingBox = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.01); return m; };
let steamM: THREE.ShaderMaterial | null = null;
/** White puff that is clear at its rim, so a few of them read as one soft cloud. Drawn as a round patch turned to the viewer and shaded like a ball: 2 triangles, no texture. */
const steamMat = () => (steamM ??= new THREE.ShaderMaterial({
  name: "steam", transparent: true, depthWrite: false, uniforms: { op: { value: 0.5 } },
  vertexShader: `varying vec2 vP;
void main() { mat4 m = modelViewMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  vec3 up = m[1].xyz; float w = length(m[0].xyz), l = max(length(up), 1e-6), h = length(vec2(length(up.xy), w * up.z / l));
  vec4 p = m * vec4(0.0, 0.0, 0.0, 1.0); p.xy += position.xy * vec2(w, h); p.z += w * 0.6; vP = position.xy; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform float op; varying vec2 vP;
void main() { float f = 1.0 - dot(vP, vP); if (f <= 0.0) discard; gl_FragColor = vec4(1.0, 0.985, 0.96, op * f * sqrt(f));
#include <colorspace_fragment>
}`,
}));
let patch: THREE.PlaneGeometry | null = null;

/** Soft steam that rises, swells and thins out. at = where it starts, rise = how high it goes. One draw call. */
export function steam(parent: THREE.Object3D, at: P3, n = 4, size = 0.07, rise = 0.42): Fx {
  const N = n * 2, m = new THREE.InstancedMesh((patch ??= new THREE.PlaneGeometry(2, 2)), steamMat(), N), o = new THREE.Object3D();
  m.name = "mv-steam"; m.position.set(...at); m.visible = false; m.castShadow = false; m.frustumCulled = false; m.raycast = noRay; m.renderOrder = 3; parent.add(still(m));
  return (k, t) => {
    m.visible = k > 0.02;
    if (!m.visible) return;
    for (let i = 0; i < N; i++) {
      const u = (t * 0.26 + i / N) % 1, side = i % 2 ? 1 : -1, w = 0.35 + u;
      o.position.set((Math.sin(t * 0.8 + i * 1.9 + u * 3) * 0.3 + side * 0.22) * size * w, u * rise, Math.cos(t * 0.6 + i * 2.3) * 0.3 * size * w);
      const s = Math.max(k * size * 1.35 * Math.sin(Math.PI * Math.min(1, u * 0.97 + 0.03)) ** 0.8 * (0.55 + u * 0.7), 1e-4);
      o.scale.set(s, s * 1.35, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  };
}
/** A stream of liquid falling from `at` by `len`. */
export function stream(parent: THREE.Object3D, at: P3, len: number, r = 0.014, color: ColorName = "water"): Fx & { mesh: THREE.Mesh } {
  const g = new THREE.CylinderGeometry(r, r * 0.8, 1, 10, 1, true); g.translate(0, -0.5, 0);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: C[color], roughness: 0.12, transparent: true, opacity: 0.8, depthWrite: false, name: `stream-${color}` }));
  m.name = "mv-stream"; m.position.set(...at); m.castShadow = false; m.visible = false; parent.add(m);
  const f = ((k: number, t: number) => {
    m.visible = k > 0.02;
    m.scale.set(1 + Math.sin(t * 18) * 0.08, Math.max(len * Math.min(1, k * 1.4), 1e-3), 1 + Math.cos(t * 16) * 0.08);
  }) as Fx & { mesh: THREE.Mesh };
  f.mesh = m;
  return f;
}
/** Foam or bubbles lying on a surface inside a w x d patch. One draw call. */
export function foam(parent: THREE.Object3D, at: P3, w: number, d: number, n = 9, size = 0.035, color: ColorName = "porcelain"): Fx {
  const m = new THREE.InstancedMesh(sph(1, 7, 5), new THREE.MeshStandardMaterial({ color: C[color], roughness: 0.35, name: `foam-${color}` }), n), o = new THREE.Object3D();
  m.name = "mv-foam"; m.position.set(...at); m.visible = false; m.castShadow = false; m.frustumCulled = false; m.raycast = noRay; parent.add(still(m));
  return (k, t) => {
    m.visible = k > 0.02;
    if (!m.visible) return;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, q = Math.sqrt((i + 0.5) / n), s = Math.max(k * size * (0.75 + 0.35 * Math.sin(i * 5.3) + 0.14 * Math.sin(t * 4 + i * 1.7)), 1e-4);
      o.position.set(Math.cos(a) * q * w * 0.5, 0, Math.sin(a) * q * d * 0.5); o.scale.set(s, s * 0.75, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  };
}
