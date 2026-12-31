/* ------------------------------------------------------------------ */
/* Volumetric Window Sunbeams (1-draw-call merged shader geometry):    */
/* casts soft warm sunlit shafts through the house's balcony sliders   */
/* and south/east windows; intensifies at Golden Hour and smoothly     */
/* vanishes at night or during rain.                                   */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

const VERT = `
attribute float aFade;
varying float vFade;
varying vec2 vUv;
void main() {
  vFade = aFade;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = `
uniform float uStrength;
uniform vec3 uColor;
varying float vFade;
varying vec2 vUv;
void main() {
  float edge = sin(vUv.x * 3.14159265);
  float soft = edge * edge * vFade * uStrength;
  if (soft < 0.004) discard;
  gl_FragColor = vec4(uColor, soft);
}
`;

interface BeamSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  dx: number;
  dz: number;
  len: number;
}

const HOUSE_BEAMS: readonly BeamSpec[] = [
  // North balcony sliding glass doors into living room & master suite
  { x: 5.7, y: 2.05, z: -0.2, w: 2.2, dx: 0.35, dz: 1.0, len: 2.8 },
  { x: 2.2, y: 2.05, z: -0.2, w: 1.8, dx: 0.35, dz: 1.0, len: 2.5 },
  // Leisure room north-east window
  { x: 10.65, y: 1.85, z: -0.2, w: 1.8, dx: 0.3, dz: 1.0, len: 2.4 },
  // Guest room east window
  { x: 15.85, y: 1.85, z: 3.35, w: 1.5, dx: -1.0, dz: 0.25, len: 2.3 },
  // Kitchen south window
  { x: 0.7, y: 1.8, z: 11.75, w: 1.8, dx: 0.25, dz: -1.0, len: 2.1 },
];

function buildBeamGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const fade: number[] = [];
  const idx: number[] = [];
  let v = 0;

  for (const b of HOUSE_BEAMS) {
    const dir = new THREE.Vector3(b.dx, 0, b.dz).normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(b.w * 0.5);
    const far = dir.clone().multiplyScalar(b.len);
    const p0 = new THREE.Vector3(b.x, b.y, b.z).sub(side);
    const p1 = new THREE.Vector3(b.x, b.y, b.z).add(side);
    const p2 = new THREE.Vector3(b.x + far.x, 0.04, b.z + far.z).sub(side.clone().multiplyScalar(1.22));
    const p3 = new THREE.Vector3(b.x + far.x, 0.04, b.z + far.z).add(side.clone().multiplyScalar(1.22));

    pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    uv.push(0, 1, 1, 1, 0, 0, 1, 0);
    fade.push(0.45, 0.45, 0.0, 0.0);
    idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    v += 4;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("aFade", new THREE.Float32BufferAttribute(fade, 1));
  g.setIndex(idx);
  return g;
}

const DAY_TINT = new THREE.Color("#fff1cc");
const GOLDEN_TINT = new THREE.Color("#ffb56b");

export class SunShafts {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uStrength: { value: 0.14 },
        uColor: { value: DAY_TINT.clone() },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(buildBeamGeometry(), this.mat);
    this.mesh.name = "sun-shafts";
    this.mesh.renderOrder = 6;
    this.mesh.raycast = () => undefined;
  }

  /** Updates intensity and warm golden tint from night (0..1), golden (0..1), and rain. */
  setMood(night: number, golden: number, raining: boolean, indoors: boolean): void {
    const sun = Math.max(0, 1 - night * 1.4) * (raining ? 0.15 : 1) * (indoors ? 1 : 0);
    const strength = sun * (0.11 + golden * 0.14);
    this.mat.uniforms.uStrength!.value = strength;
    (this.mat.uniforms.uColor!.value as THREE.Color).copy(DAY_TINT).lerp(GOLDEN_TINT, golden);
    this.mesh.visible = strength > 0.006;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
