/* Fewer, lighter meshes for a finished place. Everything made of kit materials becomes one mesh with one material: colour, roughness
   and metalness travel with the corner points, equal corners are shared again (mergeStatic had split them). Looks the same, one draw call.
   All in small steps, so that a phone never stops for long. Usable by other places too. */
import * as THREE from "three";

/** Standard material that reads colour, roughness (aFin.x) and metalness (aFin.y) from the geometry. */
export const partMat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 1, metalness: 0, name: "part" });
partMat.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aFin; varying vec2 vFin;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFin = aFin;");
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vFin;").replace("#include <roughnessmap_fragment>", "float roughnessFactor = vFin.x;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vFin.y;");
};
partMat.customProgramCacheKey = () => "park-part";

const KIT = /^\w+\|(matte|satin|gloss|metal|fabric)$/;
/** Can this mesh go into the shared mesh? Only plain kit materials: nothing that glows, is see-through, instanced or a picture. */
const plain = (o: THREE.Object3D): o is THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> =>
  o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !Array.isArray(o.material) && KIT.test((o.material as THREE.Material).name) && o.material.side === THREE.FrontSide && !o.material.transparent;

/** Grows one welded mesh out of many. */
class Welder {
  private n = 0; private i = 0; private pos: Float32Array; private nor: Int16Array; private col: Uint16Array; private fin: Uint8Array; private idx: Uint32Array; private table: Int32Array; private mask: number;
  constructor(corners: number) { this.pos = new Float32Array(corners * 3); this.nor = new Int16Array(corners * 4); this.col = new Uint16Array(corners * 4); this.fin = new Uint8Array(corners * 4); this.idx = new Uint32Array(corners); let s = 1024; while (s < corners * 1.6) s *= 2; this.table = new Int32Array(s).fill(-1); this.mask = s - 1; }
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, mat: THREE.MeshStandardMaterial) {
    const p = g.attributes.position!, q = g.attributes.normal!, ix = g.index, count = ix ? ix.count : p.count, e = m.elements, k = new THREE.Matrix3().getNormalMatrix(m).elements, { pos, nor, col, fin, idx, table, mask } = this, flip = m.determinant() < 0;
    const r = Math.round(mat.color.r * 65535), gr = Math.round(mat.color.g * 65535), b = Math.round(mat.color.b * 65535), ro = Math.round(mat.roughness * 255), me = Math.round(mat.metalness * 255), start = this.i, first = this.n;
    for (let c = 0; c < count; c++) {
      const s = ix ? ix.getX(c) : c, x = p.getX(s), y = p.getY(s), z = p.getZ(s), a = q.getX(s), d = q.getY(s), f = q.getZ(s);
      const X = Math.fround(e[0]! * x + e[4]! * y + e[8]! * z + e[12]!), Y = Math.fround(e[1]! * x + e[5]! * y + e[9]! * z + e[13]!), Z = Math.fround(e[2]! * x + e[6]! * y + e[10]! * z + e[14]!);
      let nx = k[0]! * a + k[3]! * d + k[6]! * f, ny = k[1]! * a + k[4]! * d + k[7]! * f, nz = k[2]! * a + k[5]! * d + k[8]! * f; const l = 32767 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nx = Math.round(nx * l); ny = Math.round(ny * l); nz = Math.round(nz * l);
      let h = (Math.imul(Math.round(X * 4096), 73856093) ^ Math.imul(Math.round(Y * 4096), 19349663) ^ Math.imul(Math.round(Z * 4096), 83492791) ^ Math.imul((nx >> 7) + (ny >> 7) * 577 + (nz >> 7) * 332929, 2654435761)) & mask, v = -1;
      // same place, same direction, same piece of material: one corner
      for (;;) { const t = table[h]!; if (t < 0) break; if (t >= first && Math.abs(pos[t * 3]! - X) < 1e-4 && Math.abs(pos[t * 3 + 1]! - Y) < 1e-4 && Math.abs(pos[t * 3 + 2]! - Z) < 1e-4 && Math.abs(nor[t * 4]! - nx) < 260 && Math.abs(nor[t * 4 + 1]! - ny) < 260 && Math.abs(nor[t * 4 + 2]! - nz) < 260) { v = t; break; } h = (h + 1) & mask; }
      if (v < 0) { v = this.n++; table[h] = v; pos[v * 3] = X; pos[v * 3 + 1] = Y; pos[v * 3 + 2] = Z; nor[v * 4] = nx; nor[v * 4 + 1] = ny; nor[v * 4 + 2] = nz; col[v * 4] = r; col[v * 4 + 1] = gr; col[v * 4 + 2] = b; col[v * 4 + 3] = 65535; fin[v * 4] = ro; fin[v * 4 + 1] = me; }
      idx[this.i++] = v;
    }
    if (flip) for (let c = start; c < this.i; c += 3) { const t = idx[c]!; idx[c] = idx[c + 1]!; idx[c + 1] = t; }
    // triangles that shrank to a line carry nothing
    let w = start; for (let c = start; c < this.i; c += 3) { const a = idx[c]!, b2 = idx[c + 1]!, d = idx[c + 2]!; if (a === b2 || b2 === d || a === d) continue; idx[w] = a; idx[w + 1] = b2; idx[w + 2] = d; w += 3; } this.i = w;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute("position", new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true)); g.setAttribute("color", new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true)); g.setAttribute("aFin", new THREE.BufferAttribute(this.fin.slice(0, n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(this.idx.subarray(0, this.i)) : this.idx.slice(0, this.i), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** Joins all plain meshes below `root` that don't move against it: one mesh that throws shadows, one that doesn't.
    Children named "mv-…" are left alone. Hand control back at every yield. */
export function* joinParts(root: THREE.Object3D, budget = 45000): Generator<void> {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), sets: [THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[], THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]] = [[], []];
  const walk = (o: THREE.Object3D) => { if (o !== root && (o.name.startsWith("mv-") || o.userData.keep)) return; if (plain(o)) sets[o.castShadow ? 0 : 1].push(o); o.children.forEach(walk); };
  walk(root);
  for (const [i, list] of sets.entries()) {
    if (!list.length) continue;
    const size = (o: THREE.Mesh) => (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position!.count), w = new Welder(list.reduce((s, o) => s + size(o), 0)); let since = 0;
    yield;
    for (const o of list) { w.add(o.geometry, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), o.material); if ((since += size(o)) > budget) { since = 0; yield; } }
    const mesh = new THREE.Mesh(w.geometry(), partMat); mesh.name = "joined"; mesh.castShadow = i === 0; mesh.receiveShadow = true;
    for (const o of list) if (o.children.length) o.geometry = NOTHING; else o.removeFromParent();
    root.add(mesh); yield;
  }
}
const NOTHING = new THREE.BufferGeometry();
/** The same for the parts of one moving child. */
export function joinNow(root: THREE.Object3D) { for (const _ of joinParts(root, 1e9)) void _; }

/* ---------- plants: one mesh for all, crowns sway in the shader ---------- */
const time = { value: 0 };
/** Like `plantMat`, with a slow crown movement worked out on the graphics side: no work per frame but one number, see `swayTime`. */
export const plantSwayMat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, metalness: 0, name: "plant-sway" });
plantSwayMat.onBeforeCompile = (s) => {
  s.uniforms.uSway = time;
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aSway; uniform float uSway;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.x -= sin(uSway * 0.9 + aSway.y) * aSway.x; transformed.z += sin(uSway * 0.63 + aSway.y * 1.7 + 1.0) * aSway.x * 0.75;");
};
plantSwayMat.customProgramCacheKey = () => "park-plant-sway";
export const swayTime = (t: number) => { time.value = t; };
/** Joins every plant (material "plant") below `root`. Crowns ("mv-crown") keep swaying about their own trunk top, each at its own moment. */
export function* joinPlants(root: THREE.Object3D, budget = 14000): Generator<void> {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), list: { o: THREE.Mesh; amp: number; pivot: number; phase: number }[] = [], at = new THREE.Vector3();
  root.traverse((o) => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && (o.material as THREE.Material).name === "plant") { const c = o.parent?.name === "mv-crown" ? o.parent : null; if (c) at.setFromMatrixPosition(c.matrixWorld).applyMatrix4(inv); list.push({ o, amp: c ? (c.userData.amp ?? 0.012) : 0, pivot: at.y, phase: at.x * 1.7 + at.z }); } });
  let nv = 0, ni = 0; for (const { o } of list) { nv += o.geometry.attributes.position!.count; ni += o.geometry.index!.count; }
  if (!nv) return;
  const pos = new Float32Array(nv * 3), nor = new Int16Array(nv * 4), col = new Uint16Array(nv * 4), sw = new Float32Array(nv * 2), idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni), v = new THREE.Vector3(), m = new THREE.Matrix4(), n3 = new THREE.Matrix3(); let b = 0, k = 0, since = 0;
  yield;
  for (const { o, amp, pivot, phase } of list) {
    const g = o.geometry, p = g.attributes.position!, q = g.attributes.normal!, c = g.attributes.color!, ix = g.index!; m.multiplyMatrices(inv, o.matrixWorld); n3.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) { const w = b + i; v.fromBufferAttribute(p, i).applyMatrix4(m); pos[w * 3] = v.x; pos[w * 3 + 1] = v.y; pos[w * 3 + 2] = v.z; if (amp) { sw[w * 2] = (v.y - pivot) * amp; sw[w * 2 + 1] = phase; }
      v.fromBufferAttribute(q, i).applyMatrix3(n3).normalize(); nor[w * 4] = v.x * 32767; nor[w * 4 + 1] = v.y * 32767; nor[w * 4 + 2] = v.z * 32767; col[w * 4] = c.getX(i) * 65535; col[w * 4 + 1] = c.getY(i) * 65535; col[w * 4 + 2] = c.getZ(i) * 65535; col[w * 4 + 3] = 65535; }
    for (let i = 0; i < ix.count; i++) idx[k++] = b + ix.getX(i); b += p.count; if ((since += p.count) > budget) { since = 0; yield; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true)); g.setAttribute("color", new THREE.BufferAttribute(col, 4, true)); g.setAttribute("aSway", new THREE.BufferAttribute(sw, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(g, plantSwayMat); mesh.name = "mv-plants"; mesh.castShadow = mesh.receiveShadow = true; g.computeBoundingSphere(); list.forEach(({ o }) => o.removeFromParent()); root.add(mesh); yield;
}

/* ---------- soft light: one mesh for all halos and pools of light ---------- */
export interface Glow { at: [number, number, number]; r: number; /** 0..1 */ strength: number; /** lies on the floor instead of turning to the camera */ flat?: boolean }
/** Halos around lamps and patches of light on the floor: two triangles each, additive, no texture, no lamp. Hidden by day through userData.setNight. */
export function glowSprites(list: Glow[], color: THREE.ColorRepresentation): THREE.InstancedMesh {
  const quad = new THREE.PlaneGeometry(2, 2), a = new Float32Array(list.length * 4), b = new Float32Array(list.length * 2);
  list.forEach(({ at, r, strength, flat }, i) => { a.set([...at, r], i * 4); b.set([strength, flat ? 1 : 0], i * 2); });
  quad.setAttribute("aAt", new THREE.InstancedBufferAttribute(a, 4)); quad.setAttribute("aGlow", new THREE.InstancedBufferAttribute(b, 2));
  const m = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({ name: "park-glow", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { col: { value: new THREE.Color(color) } },
    vertexShader: "attribute vec4 aAt; attribute vec2 aGlow; varying vec2 q; varying vec2 g; void main(){ q = position.xy; g = aGlow; vec4 p;\n if (aGlow.y > 0.5) p = modelViewMatrix * vec4(aAt.xyz + vec3(q.x, 0.0, -q.y) * aAt.w, 1.0); else { p = modelViewMatrix * vec4(aAt.xyz, 1.0); p.xyz *= 1.0 - aAt.w * 0.9 / length(p.xyz); p.xy += q * aAt.w * 0.95; }\n gl_Position = projectionMatrix * p; }",
    fragmentShader: "uniform vec3 col; varying vec2 q; varying vec2 g; void main(){ float d = max(0.0, 1.0 - dot(q, q)); if (d <= 0.0) discard; vec3 c = g.y > 0.5 ? linearToOutputTexel(vec4(col, 1.0)).rgb * pow(d, 2.2) * g.x : linearToOutputTexel(vec4(col * pow(d, 1.8) * g.x, 1.0)).rgb; gl_FragColor = vec4(c, 1.0); }" }), list.length);
  const box = new THREE.Box3(); list.forEach(({ at, r, flat }) => { const e = new THREE.Vector3(r, flat ? 0.01 : r, r), c = new THREE.Vector3(...at); box.expandByPoint(c.clone().add(e)).expandByPoint(c.sub(e)); }); m.boundingBox = box; m.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  const one = new THREE.Matrix4(); for (let i = 0; i < list.length; i++) m.setMatrixAt(i, one);
  m.name = "mv-glow"; m.visible = false; m.castShadow = m.receiveShadow = false; m.renderOrder = 3; m.userData.setNight = (n: boolean) => { m.visible = n; };
  return m;
}
