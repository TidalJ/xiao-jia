/* ------------------------------------------------------------------ */
/* Cozy post-processing pipeline: selective soft bloom for lamps and   */
/* screens, plus subtle warm color grading and vignette.               */
/* Runs in a compact composer; automatically bypassed on low quality.  */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

const CozyGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uNight: { value: 0 },
    uVignette: { value: 0.14 },
    uThemeTint: { value: new THREE.Vector3(1, 1, 1) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uNight;
    uniform float uVignette;
    uniform vec3 uThemeTint;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb;

      // Gentle warm sunlit highlight tint vs cool indigo shadow balance
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      vec3 warm = vec3(1.025, 1.005, 0.965);
      vec3 cool = vec3(0.955, 0.975, 1.035);
      vec3 tint = mix(cool, warm, smoothstep(0.18, 0.78, lum));
      c *= mix(tint, vec3(0.97, 0.98, 1.02), uNight * 0.45);
      c *= mix(uThemeTint, vec3(1.0), uNight * 0.55);

      // Subtle vibrance boost that protects skin & pastel tones
      float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
      vec3 gray = vec3(lum);
      c = mix(gray, c, 1.0 + (1.0 - sat) * mix(0.08, 0.05, uNight));

      // Soft dollhouse framing vignette
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.92);
      float vig = smoothstep(0.42, 0.98, dot(d, d) * 1.45);
      c *= 1.0 - vig * mix(uVignette, uVignette * 1.55, uNight);

      gl_FragColor = vec4(max(c, 0.0), tex.a);
    }
  `,
};

export interface PostFx {
  /** Whether post-processing is active (bypassed on low quality steps). */
  enabled: boolean;
  setSize(width: number, height: number, pixelRatio: number): void;
  setNight(nightK: number): void;
  setThemeTint(rgb: readonly [number, number, number]): void;
  render(): void;
  dispose(): void;
}

export function createPostFx(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  initialWidth: number,
  initialHeight: number,
): PostFx {
  const target = new THREE.WebGLRenderTarget(
    Math.max(1, initialWidth),
    Math.max(1, initialHeight),
    { type: THREE.HalfFloatType, samples: 4 },
  );
  const composer = new EffectComposer(renderer, target);
  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, initialWidth), Math.max(1, initialHeight)),
    0.16,
    0.55,
    0.86,
  );
  const grade = new ShaderPass(CozyGradeShader);
  const output = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloom);
  composer.addPass(grade);
  composer.addPass(output);

  const api: PostFx = {
    enabled: true,
    setSize(width, height, pixelRatio) {
      const w = Math.max(1, width);
      const h = Math.max(1, height);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(w, h);
      bloom.resolution.set(w, h);
    },
    setNight(nightK) {
      const k = THREE.MathUtils.clamp(nightK, 0, 1);
      // Lamps, string lights, and outdoor screens glow warmer at night
      bloom.strength = THREE.MathUtils.lerp(0.15, 0.34, k);
      bloom.threshold = THREE.MathUtils.lerp(0.88, 0.72, k);
      bloom.radius = THREE.MathUtils.lerp(0.52, 0.68, k);
      grade.uniforms.uNight!.value = k;
    },
    setThemeTint(rgb) {
      (grade.uniforms.uThemeTint!.value as THREE.Vector3).set(rgb[0], rgb[1], rgb[2]);
    },
    render() {
      if (api.enabled) composer.render();
      else renderer.render(scene, camera);
    },
    dispose() {
      bloom.dispose();
      grade.dispose();
      output.dispose();
      composer.dispose();
      target.dispose();
    },
  };
  return api;
}
