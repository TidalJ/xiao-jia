/* Soft steam. All puffs of a cloud are one mesh; the graphics chip moves, widens and fades them, so a cloud costs one draw. */
import * as THREE from "three";
import { put, sph } from "./lod";
import { mover, own } from "./util";

export interface Cloud { n: number; size: number; rise: number; /** how far the plume drifts while it rises */ dx?: number; dz?: number; /** rim fades out, so that a puff reads as vapour and not as a ball */ soft?: boolean; w?: number; h?: number }
/** Call it AFTER finish(): it moves by itself. `update(k, t)`, k 0..1. */
export function cloud(parent: THREE.Object3D, name: string, at: [number, number, number], { n, size, rise, dx = 0, dz = 0, soft = false, w = 8, h = 6 }: Cloud) {
  const g = mover(parent, name, at), ball = sph(size, w, h), bp = ball.attributes.position!, bn = ball.attributes.normal!, c = bp.count, pos = new Float32Array(c * n * 3), nor = new Float32Array(c * n * 3), no = new Float32Array(c * n), idx: number[] = [];
  for (let i = 0; i < n; i++) { pos.set(bp.array as Float32Array, i * c * 3); nor.set(bn.array as Float32Array, i * c * 3); no.fill(i, i * c, (i + 1) * c); for (const q of ball.index!.array) idx.push(q + i * c); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setAttribute("puff", new THREE.BufferAttribute(no, 1)); geo.setIndex(idx);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(dx / 2, rise / 2, dz / 2), Math.hypot(rise, dx, dz) / 2 + size * 3); geo.boundingBox = new THREE.Box3().setFromCenterAndSize(geo.boundingSphere.center, new THREE.Vector3(Math.abs(dx) + size * 3, rise + size * 3, Math.abs(dz) + size * 3));
  const m = own("porcelain", "matte", { transparent: true, depthWrite: false, ...(soft ? { emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.12 } : {}) }), air = { value: new THREE.Vector2() };
  m.customProgramCacheKey = () => `steam${soft}`; m.onBeforeCompile = (s) => {
    s.uniforms.air = air; s.uniforms.plume = { value: new THREE.Vector4(rise, size, dx, dz) }; s.uniforms.puffs = { value: n };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float puff;\nuniform vec2 air;\nuniform vec4 plume;\nuniform float puffs;\nvarying float vAir;").replace("#include <begin_vertex>", soft
      ? "float u = fract( air.y * 0.3 + puff / puffs ), wide = 0.35 + u * 0.65;\nvec3 transformed = position * vec3( 0.5 + u * 0.95, 0.75 + u * 1.35, 0.5 + u * 0.95 ) + vec3( plume.z * u + sin( u * 5.2 + puff * 2.4 + air.y * 0.4 ) * plume.y * 0.75 * wide, u * plume.x * ( 0.55 + 0.45 * air.x ), plume.w * u + cos( u * 4.1 + puff * 1.7 ) * plume.y * 0.4 );\nvAir = min( 1.0, 1.05 * air.x ) * sin( PI * pow( u, 0.72 ) );"
      : "float u = fract( air.y * 0.42 + puff / puffs );\nvec3 transformed = position * ( 0.45 + u * 0.95 ) + vec3( sin( u * 5.0 + puff * 1.9 ) * plume.y * 0.55, u * plume.x, cos( u * 4.0 + puff * 2.7 ) * plume.y * 0.4 );\nvAir = 0.62 * air.x * max( 0.0, sin( PI * min( 1.0, u * 1.08 ) ) );");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vAir;").replace("#include <opaque_fragment>", `diffuseColor.a *= vAir${soft ? " * pow( clamp( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 0.0, 1.0 ), 2.2 )" : ""};\n#include <opaque_fragment>`);
  };
  const q = put(g, geo, m, { shadow: false }); q.receiveShadow = false; if (soft) q.renderOrder = 5;
  return { group: g, update(k: number, t: number) { g.visible = k > 0.02; air.value.set(k, t); } };
}
export const vapor = (parent: THREE.Object3D, at: [number, number, number], n = 5, size = 0.036, rise = 0.3, dx = 0, dz = 0) => cloud(parent, "vapor", at, { n, size, rise, dx, dz, soft: true });
