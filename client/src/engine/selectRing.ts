/* ------------------------------------------------------------------ */
/* Diegetic 3D Selection Ring: a soft golden-cream floor halo with an  */
/* expanding ripple whenever the player taps furniture, a person, or   */
/* libie in the 3D scene. 1 draw call, zero per-frame allocations.     */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

const VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = `
uniform float uTime;
uniform float uAlpha;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float ring = smoothstep(0.56, 0.72, r) * (1.0 - smoothstep(0.76, 0.94, r));
  float pulse = fract(uTime * 0.95);
  float ripple = smoothstep(pulse - 0.14, pulse, r) * (1.0 - smoothstep(pulse, pulse + 0.1, r)) * (1.0 - pulse);
  float core = (1.0 - smoothstep(0.0, 0.65, r)) * 0.16;
  float a = (ring * 0.85 + ripple * 0.55 + core) * uAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

export class SelectRing {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private life = 0;
  private duration = 2.2;
  private time = 0;

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 0 },
        uColor: { value: new THREE.Color("#ffd98a") },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.name = "select-ring";
    this.mesh.visible = false;
    this.mesh.renderOrder = 12;
    this.mesh.raycast = () => undefined;
  }

  /** Shows the selection halo at (x, z) with given radius and tint. */
  show(x: number, z: number, radius = 0.72, color = "#ffd98a"): void {
    const d = Math.max(0.5, Math.min(2.6, radius * 2));
    this.mesh.position.set(x, 0.025, z);
    this.mesh.scale.set(d, 1, d);
    (this.mat.uniforms.uColor!.value as THREE.Color).set(color);
    this.life = this.duration;
    this.time = 0;
    this.mesh.visible = true;
  }

  update(dt: number): void {
    if (this.life <= 0) return;
    this.life = Math.max(0, this.life - dt);
    this.time += dt;
    const fadeIn = Math.min(1, this.time / 0.14);
    const fadeOut = Math.min(1, this.life / 0.55);
    this.mat.uniforms.uTime!.value = this.time;
    this.mat.uniforms.uAlpha!.value = fadeIn * fadeOut * 0.85;
    if (this.life <= 0) this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
