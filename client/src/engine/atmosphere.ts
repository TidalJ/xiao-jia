/* ------------------------------------------------------------------ */
/* GPU-animated 3D ambient atmosphere particles in 1 draw call:        */
/* - Daytime / Golden Hour: soft floating sunlit dust motes            */
/* - Nighttime: gently bobbing warm glowing fireflies (Bloom-ready)    */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

const ATMO_VERT = `
  attribute vec3 aSeed;
  uniform float uTime;
  uniform vec3 uCenter;
  uniform float uNight;
  uniform float uGolden;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying float vTone;

  void main() {
    float t = uTime * (0.28 + aSeed.x * 0.35) + aSeed.y * 6.2831;
    vec3 p = position;
    p.x += uCenter.x + sin(t) * 0.85;
    p.z += uCenter.z + cos(t * 0.83 + aSeed.z * 6.2831) * 0.85;
    p.y += sin(t * 1.15 + aSeed.x * 12.0) * 0.32;

    float pulse = 0.45 + 0.55 * sin(uTime * (1.2 + aSeed.z * 1.6) + aSeed.y * 19.0);
    vAlpha = mix(0.26, 0.85, uNight) * pulse;
    vTone = aSeed.z;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float baseSize = mix(18.0, 28.0, uNight) + uGolden * 6.0;
    gl_PointSize = clamp((baseSize * uPixelRatio) / max(1.0, -mv.z), 2.0, 14.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const ATMO_FRAG = `
  uniform float uNight;
  uniform float uGolden;
  varying float vAlpha;
  varying float vTone;

  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = dot(d, d);
    if (r > 0.25) discard;
    float soft = exp(-r * 16.0);

    vec3 dayCol = mix(vec3(1.0, 0.97, 0.86), vec3(1.0, 0.86, 0.65), uGolden);
    // Bright warm amber-lime fireflies at night (> 1.0 triggers selective Bloom)
    vec3 nightCol = mix(vec3(1.35, 1.2, 0.55), vec3(1.15, 1.4, 0.7), vTone);
    vec3 col = mix(dayCol, nightCol, uNight);

    gl_FragColor = vec4(col, soft * vAlpha);
  }
`;

export interface AtmosphereParticles {
  mesh: THREE.Points;
  update(time: number, target: THREE.Vector3, nightK: number, goldenK: number, pixelRatio: number): void;
  dispose(): void;
}

export function createAtmosphereParticles(count = 72, radius = 13): AtmosphereParticles {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * radius * 2;
    pos[i * 3 + 1] = 0.5 + Math.random() * 2.8;
    pos[i * 3 + 2] = (Math.random() - 0.5) * radius * 2;
    seed[i * 3] = Math.random();
    seed[i * 3 + 1] = Math.random();
    seed[i * 3 + 2] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 3));

  const uniforms = {
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uNight: { value: 0 },
    uGolden: { value: 0 },
    uPixelRatio: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: ATMO_VERT,
    fragmentShader: ATMO_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.name = "atmosphere-particles";
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;

  return {
    mesh,
    update(time, target, nightK, goldenK, pixelRatio) {
      uniforms.uTime.value = time;
      uniforms.uCenter.value.set(target.x, 0, target.z);
      uniforms.uNight.value = nightK;
      uniforms.uGolden.value = goldenK;
      uniforms.uPixelRatio.value = pixelRatio;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
