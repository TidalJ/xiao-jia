import * as THREE from "three";
import { SKY } from "../stage";
import { EDGE } from "./mesh";

/* The sea in the north-west, behind and beside the beach. The lawn asks the same formula where it ends. */

export const SEA_Y = -0.34;
/** World rectangle where the grass has a hole (a basin that is on screen); all 0 = none. */
export const HOLE = { value: new THREE.Vector4() };

/** GLSL: how far a floor point is out at sea (negative on land), and the slab of the beach, which brings its own sand. */
export const COAST = `
float coastBox(vec2 p, vec2 c, vec2 h, float r) { vec2 q = abs(p - c) - h + r; return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r; }
float seaAt(vec2 p) {
  float bend = 0.9 * sin(p.x * 0.21 + 0.6) + 0.45 * sin(p.x * 0.53 + 1.9);
  float east = -5.5 - 0.8 * max(0.0, p.x + 47.0) + bend * smoothstep(-47.0, -40.0, p.x);
  float west = 4.5 + 0.12 * (-66.0 - p.x) + bend * 0.8;
  float line = p.x < -56.6 ? west : mix(west, east, smoothstep(-48.6, -46.4, p.x));
  return (line - p.y) * 0.78;
}
float beachAt(vec2 p) { return -coastBox(p, vec2(-56.6, 4.2), vec2(9.0, 11.7), 4.2); }
`;

export function buildSea(): { mesh: THREE.Mesh; update(t: number): void } {
  const time = { value: 0 };
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.42, fog: false });
  m.name = "town-sea";
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: time, uSky: SKY.colour, uNight: SKY.night });
    sh.vertexShader = `varying vec2 vG;\n${sh.vertexShader}`.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nvG = (modelMatrix * vec4(transformed, 1.0)).xz;");
    sh.fragmentShader = `varying vec2 vG; uniform float uTime; uniform vec3 uSky; uniform float uNight;\n${COAST}
      ${sh.fragmentShader}`
      .replace("#include <color_fragment>", `
        float out_ = max(seaAt(vG), 0.0);
        if (seaAt(vG) < -3.0 && beachAt(vG) < -0.6) discard;
        float w1 = sin(vG.x * 0.55 + vG.y * 0.9 + uTime * 0.5) + sin(vG.x * 1.1 - vG.y * 0.7 - uTime * 0.38);
        float w2 = sin(vG.x * 2.3 + vG.y * 1.4 + uTime * 0.8 + w1 * 0.8) * sin(vG.y * 2.9 - vG.x * 0.8 - uTime * 0.5);
        vec3 sea = mix(vec3(0.42, 0.78, 0.76), vec3(0.17, 0.52, 0.66), smoothstep(0.5, 16.0, out_));
        sea += 0.012 * w1 + 0.05 * smoothstep(0.55, 0.95, w2);
        /* two lines of foam that come and go at the shore */
        float roll = out_ + 0.35 * sin(vG.x * 0.7 + vG.y * 0.4) - 0.5 * sin(uTime * 0.55);
        float foam = (1.0 - smoothstep(0.1, 0.3, abs(roll - 0.75))) * 0.85 + (1.0 - smoothstep(0.05, 0.22, abs(roll - 2.3))) * 0.4;
        diffuseColor.rgb = mix(sea, vec3(0.97, 0.98, 0.95), clamp(foam, 0.0, 1.0)) * mix(vec3(1.0), vec3(0.42, 0.56, 0.86), uNight);`)
      .replace("#include <colorspace_fragment>", `#include <colorspace_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, uSky, ${EDGE.replace("AT",
          "vG")});`);
  };
  m.customProgramCacheKey = () => "town-sea";
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(108, 72).rotateX(-Math.PI / 2).translate(-62, SEA_Y, -20), m);
  mesh.name = "town-sea";
  mesh.receiveShadow = true;
  mesh.raycast = () => undefined;
  return { mesh, update: (t) => { time.value = t; } };
}
