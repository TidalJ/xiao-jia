/* ------------------------------------------------------------------ */
/* Atmospheric sky dome: smooth day/dusk/night zenith-to-horizon       */
/* gradient with subtle twinkling stars at night, 1 draw call.         */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

const SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = `
  uniform vec3 uSkyColor;
  uniform float uNight;
  uniform float uGolden;
  uniform float uTime;
  varying vec3 vDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    float h = clamp(vDir.y, 0.0, 1.0);
    // Day: warm cream horizon fading into clear soft blue-sage zenith
    vec3 dayHorizon = mix(uSkyColor, vec3(0.99, 0.96, 0.89), 0.42);
    vec3 dayZenith = mix(uSkyColor, vec3(0.68, 0.82, 0.94), 0.55);
    vec3 dayCol = mix(dayHorizon, dayZenith, pow(h, 0.55));

    // Golden hour: warm apricot-peach horizon into lavender-rose zenith
    vec3 goldHorizon = vec3(1.0, 0.77, 0.56);
    vec3 goldZenith = vec3(0.56, 0.58, 0.78);
    vec3 goldCol = mix(goldHorizon, goldZenith, pow(h, 0.58));
    dayCol = mix(dayCol, goldCol, uGolden);

    // Night: soft moonlit horizon fading into deep cozy indigo zenith
    vec3 nightHorizon = mix(uSkyColor, vec3(0.24, 0.30, 0.46), 0.45);
    vec3 nightZenith = vec3(0.06, 0.09, 0.19);
    vec3 nightCol = mix(nightHorizon, nightZenith, pow(h, 0.5));

    vec3 col = mix(dayCol, nightCol, uNight);

    // Subtle twinkling stars high in the night sky
    if (uNight > 0.25 && h > 0.15) {
      vec2 grid = floor(vDir.xz / (h + 0.35) * 48.0);
      float s = hash(grid);
      if (s > 0.986) {
        float twinkle = 0.55 + 0.45 * sin(uTime * 1.8 + s * 62.0);
        float mask = smoothstep(0.25, 0.85, uNight) * smoothstep(0.15, 0.42, h);
        col += vec3(0.95, 0.96, 1.0) * twinkle * mask * 0.65;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface SkyDome {
  mesh: THREE.Mesh;
  setGolden(k: number): void;
  update(time: number, target: THREE.Vector3): void;
  dispose(): void;
}

export function createSkyDome(
  skyColor: THREE.Color,
  nightUniform: { value: number },
): SkyDome {
  const geo = new THREE.SphereGeometry(210, 24, 14);
  const uniforms = {
    uSkyColor: { value: skyColor },
    uNight: nightUniform,
    uGolden: { value: 0 },
    uTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "sky-dome";
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.raycast = () => undefined;

  return {
    mesh,
    setGolden(k) {
      uniforms.uGolden.value = THREE.MathUtils.clamp(k, 0, 1);
    },
    update(time, target) {
      uniforms.uTime.value = time;
      mesh.position.set(target.x, 0, target.z);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
