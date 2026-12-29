/* Fewer draw calls: everything that uses plain kit materials becomes one mesh per moving part, with colour, roughness and
   metalness stored per vertex. Glass, glow, lamps that change and custom materials stay as they are.
   Works on any group built with kit.ts; call it instead of (or after) mergeStatic(). */
import * as THREE from "three";
import { C, mat, type ColorName, type Finish } from "../shared/kit";

let shared: THREE.MeshStandardMaterial | null = null;
/** Things that come close to the camera dissolve in a fine dot pattern instead of filling the screen. near = gone, far = whole. */
export const nearFade = (near: number, far: number) => `
  { vec2 px = mod(floor(gl_FragCoord.xy), 4.0); float th = mod(px.x * 5.0 + px.y * 7.0 + floor(px.y / 2.0) * 4.0 + mod(px.x, 2.0) * 3.0, 16.0) / 16.0 + 0.03;
    if (smoothstep(${near.toFixed(2)}, ${far.toFixed(2)}, length(vViewPosition)) < th) discard; }`;
/** The one material of all baked meshes. */
export function bakedMaterial(): THREE.MeshStandardMaterial {
  if (shared) return shared;
  const m = shared = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, name: "baked" });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 surf; varying vec2 vSurf;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurf = surf;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vSurf;").replace("#include <color_fragment>", `diffuseColor.rgb *= vColor.rgb * vColor.rgb; ${nearFade(0.9, 2.3)}`).replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSurf.x;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vSurf.y;");
  };
  m.customProgramCacheKey = () => "beach-baked";
  return m;
}
/** Is this exactly the shared kit material (so nobody animates it), and opaque? */
const plain = (m: THREE.Material): m is THREE.MeshStandardMaterial => {
  if (m instanceof THREE.MeshStandardMaterial && m.userData.still === true && !m.transparent && !m.map) return true;
  const [c, f] = m.name.split("|"); if (!c || !f || !(c in C) || f === "glass" || f === "glow") return false;
  return mat(c as ColorName, f as Finish) === m;
};

/** `recolour` gives single kit materials another colour, for example { "sand|matte": beachSand }.
    `tile`: what stands still is split into squares of that size, so parts outside the picture are skipped. */
export interface BakeOptions { recolour?: Record<string, THREE.Color>; tile?: number }
export function bake(root: THREE.Object3D, o: BakeOptions = {}): void { const g = bakeSteps(root, o); while (!g.next().done); }

/** The same in small steps of about 14,000 vertices. */
export function* bakeSteps(root: THREE.Object3D, o: BakeOptions = {}): Generator<void, void> {
  const { recolour = {}, tile = 0 } = o; let work = 0;
  root.updateMatrixWorld(true);
  const parts: THREE.Object3D[] = [root], v = new THREE.Vector3(), c = new THREE.Color(), M = new THREE.Matrix4(), N = new THREE.Matrix3(); root.traverse((q) => { if (q !== root && q.name.startsWith("mv-") && !(q instanceof THREE.Mesh)) parts.push(q); });
  for (const part of parts) {
    const heaps = new Map<string, THREE.Mesh[]>(), inv = part.matrixWorld.clone().invert();
    const walk = (q: THREE.Object3D) => {
      if (q !== part && q.name.startsWith("mv-")) return;
      if (q instanceof THREE.Mesh && !(q instanceof THREE.InstancedMesh) && !Array.isArray(q.material) && plain(q.material) && q.children.length === 0) {
        // things that cast no shadow stay apart, so a cable or a flat disc doesn't start to
        let key = q.castShadow ? "cast" : "flat";
        if (tile && part === root) { q.geometry.boundingSphere ?? q.geometry.computeBoundingSphere(); v.copy(q.geometry.boundingSphere!.center).applyMatrix4(q.matrixWorld).applyMatrix4(inv); key += `|${Math.floor(v.x / tile)}|${Math.floor(v.z / tile)}`; }
        const h = heaps.get(key); if (h) h.push(q); else heaps.set(key, [q]);
      }
      q.children.forEach(walk);
    };
    walk(part);
    for (const ms of heaps.values()) {
      let nv = 0, ni = 0; for (const m of ms) { nv += m.geometry.attributes.position!.count; ni += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position!.count; }
      const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Uint8Array(nv * 4), surf = new Uint8Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let a = 0, b = 0;
      for (const m of ms) {
        M.multiplyMatrices(inv, m.matrixWorld); N.getNormalMatrix(M); const g = m.geometry, p = g.attributes.position!, n = g.attributes.normal!, q = m.material as THREE.MeshStandardMaterial, flip = M.determinant() < 0;
        c.copy(recolour[q.name] ?? q.color); const cr = Math.sqrt(c.r) * 255, cg = Math.sqrt(c.g) * 255, cb = Math.sqrt(c.b) * 255, ro = q.roughness * 255, me = q.metalness * 255;
        for (let i = 0; i < p.count; i++) {
          const j = a + i, j3 = j * 3, j4 = j * 4;
          v.fromBufferAttribute(p, i).applyMatrix4(M); pos[j3] = v.x; pos[j3 + 1] = v.y; pos[j3 + 2] = v.z;
          v.fromBufferAttribute(n, i).applyMatrix3(N).normalize(); nor[j4] = v.x * 127; nor[j4 + 1] = v.y * 127; nor[j4 + 2] = v.z * 127;
          col[j4] = cr; col[j4 + 1] = cg; col[j4 + 2] = cb; col[j4 + 3] = 255; surf[j * 2] = ro; surf[j * 2 + 1] = me;
        }
        const k = g.index ? g.index.count : p.count, ix = g.index; for (let i = 0; i < k; i += 3) { idx[b++] = a + (ix ? ix.getX(i) : i); const s = a + (ix ? ix.getX(i + 1) : i + 1), t = a + (ix ? ix.getX(i + 2) : i + 2); idx[b++] = flip ? t : s; idx[b++] = flip ? s : t; }
        a += p.count; work += p.count; if (work > 14000) { work = 0; yield; }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true)); g.setAttribute("color", new THREE.BufferAttribute(col, 4, true)); g.setAttribute("surf", new THREE.BufferAttribute(surf, 2, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
      const mesh = new THREE.Mesh(g, bakedMaterial()), cast = ms[0]!.castShadow; mesh.name = "baked"; mesh.castShadow = cast; mesh.receiveShadow = true; ms.forEach((m) => m.removeFromParent()); part.add(mesh);
    }
  }
}
