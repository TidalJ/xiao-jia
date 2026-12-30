/* ------------------------------------------------------------------ */
/* GPU-animated 3D cozy rain streaks around the camera target.         */
/* Runs in 1 draw call with zero per-frame CPU vertex updates.         */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

const RAIN_VERT = `
  attribute float aPhase;
  uniform float uTime;
  uniform vec3 uCenter;
  uniform float uArea;
  uniform float uHeight;
  varying float vAlpha;

  void main() {
    float drop = fract(aPhase - uTime * 1.45);
    vec3 p = position;
    p.x += uCenter.x;
    p.z += uCenter.z;
    p.y = drop * uHeight + (position.y < 0.0 ? -0.38 : 0.0);
    // Subtle wind slant
    p.x += (1.0 - drop) * 0.65;
    vAlpha = smoothstep(0.0, 0.14, drop) * (1.0 - smoothstep(0.84, 1.0, drop));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const RAIN_FRAG = `
  uniform float uOpacity;
  varying float vAlpha;

  void main() {
    float a = vAlpha * uOpacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(0.82, 0.9, 1.0, a);
  }
`;

export interface RainSystem {
  mesh: THREE.LineSegments;
  update(time: number, target: THREE.Vector3, intensity: number): void;
  dispose(): void;
}

export function createRainSystem(count = 420, area = 26, height = 14): RainSystem {
  const pos = new Float32Array(count * 6);
  const phase = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * area;
    const z = (Math.random() - 0.5) * area;
    const ph = Math.random();
    pos[i * 6] = x;
    pos[i * 6 + 1] = 0;
    pos[i * 6 + 2] = z;
    pos[i * 6 + 3] = x + 0.03;
    pos[i * 6 + 4] = -1;
    pos[i * 6 + 5] = z;
    phase[i * 2] = ph;
    phase[i * 2 + 1] = ph;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));

  const uniforms = {
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uArea: { value: area },
    uHeight: { value: height },
    uOpacity: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: RAIN_VERT,
    fragmentShader: RAIN_FRAG,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.LineSegments(geo, mat);
  mesh.name = "rain-streaks";
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.raycast = () => undefined;

  return {
    mesh,
    update(time, target, intensity) {
      const k = THREE.MathUtils.clamp(intensity, 0, 1);
      mesh.visible = k > 0.02;
      if (!mesh.visible) return;
      uniforms.uTime.value = time;
      uniforms.uCenter.value.set(target.x, 0, target.z);
      uniforms.uOpacity.value = k * 0.38;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
