/* Soft dark patches on the floor under furniture: they set things on the ground and look like bounced-light shading. One draw call for a whole house, no textures. */
import * as THREE from "three";
/** rects [x, z, w, d] or [x, z, w, d, share] = solid floor of each piece; share 0..1 lightens things on legs. y must lie just above the thickest rug (0.028). */
export function contactShadows(rects: readonly (readonly [number, number, number, number, number?])[], o: { y?: number; strength?: number; soft?: number } = {}): THREE.InstancedMesh {
  const soft = o.soft ?? 0.2, g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
  g.setAttribute("half", new THREE.InstancedBufferAttribute(new Float32Array(rects.flatMap((r) => [r[2] / 2, r[3] / 2])), 2));
  g.setAttribute("aShare", new THREE.InstancedBufferAttribute(new Float32Array(rects.map((r) => r[4] ?? 1)), 1));
  const m = new THREE.ShaderMaterial({
    name: "contact-shadow", transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { soft: { value: soft }, k: { value: o.strength ?? 0.3 } },
    vertexShader: "attribute vec2 half; attribute float aShare; varying float vS; varying vec2 vP; varying vec2 vH; uniform float soft; void main(){ vS = aShare; vH = half; vP = position.xz * 2.0 * (half + soft); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }".replace(/\bhalf\b/g, "aHalf"),
    fragmentShader: "varying float vS; varying vec2 vP; varying vec2 vH; uniform float soft; uniform float k; void main(){ float r = min(0.16, min(vH.x, vH.y)); vec2 q = abs(vP) - vH + r; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; float a = 1.0 - smoothstep(-soft * 0.9, soft, d); gl_FragColor = vec4(0.16, 0.09, 0.05, a * a * k * vS); }",
  });
  g.setAttribute("aHalf", g.getAttribute("half")); g.deleteAttribute("half");
  const mesh = new THREE.InstancedMesh(g, m, rects.length), t = new THREE.Matrix4();
  rects.forEach((r, i) => mesh.setMatrixAt(i, t.makeScale(r[2] + soft * 2, 1, r[3] + soft * 2).setPosition(r[0], o.y ?? 0.031, r[1])));
  mesh.name = "contact-shadows"; mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.raycast = () => undefined;
  return mesh;
}
