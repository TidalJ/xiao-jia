/* Fewer draw calls: the colour of every plain material goes into the points of the shape, so that things of any colour share one mesh.
   What can't be painted in (pictures, glass, lamps) stays as it is and is merged by material as before. */
import * as THREE from "three";
import { thin } from "./thin";

type Std = THREE.MeshStandardMaterial;
/** a material that is only colour, roughness and metalness; pieces clone and light up others, those have an emissive colour from the start */
export const plain = (m: THREE.Material | THREE.Material[]): boolean => {
  const s = m as Std; return !Array.isArray(m) && s.isMeshStandardMaterial && s.type === "MeshStandardMaterial" && !s.map && !s.emissiveMap && !s.normalMap && !s.bumpMap && !s.roughnessMap && !s.alphaMap && !s.transparent && !s.polygonOffset && s.depthWrite && s.emissive.getHex() === 0;
};
/** one material for all of them: colour, roughness and metalness come with the points */
const painted = new Map<string, Std>();
const paint = (m: Std): Std => {
  const k = `${m.side}|${m.flatShading}`; let p = painted.get(k); if (p) return p;
  p = new THREE.MeshStandardMaterial({ name: `clinic-painted-${k}`, vertexColors: true, roughness: 0.6, side: m.side, flatShading: m.flatShading });
  p.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 finish; varying vec2 vFinish;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFinish = finish;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vFinish;").replace("#include <roughnessmap_fragment>", "float roughnessFactor = vFinish.x;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vFinish.y;");
  };
  painted.set(k, p); return p;
};

/** the plain shapes under `o` that don't move against it, in a fixed order */
function plainMeshes(o: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [], walk = (c: THREE.Object3D) => { if (c !== o && c.name.startsWith("mv-")) return; const s = c as THREE.Mesh; if (s.isMesh && plain(s.material) && !(s as THREE.SkinnedMesh).isSkinnedMesh && !(s as THREE.InstancedMesh).isInstancedMesh) out.push(s); for (const q of c.children) walk(q); };
  walk(o); return out;
}
/** points and triangles that grow; equal points of one shape are kept once */
class Store {
  n = 0; t = 0; pos = new Float32Array(3 * 4096); nor = new Float32Array(3 * 4096); col = new Float32Array(3 * 4096); fin = new Uint8Array(4 * 4096); idx = new Uint32Array(3 * 8192);
  constructor(readonly mat: Std, readonly cast: boolean) {}
  add(g: THREE.BufferGeometry, M: THREE.Matrix4, { color, roughness, metalness }: Std) {
    const P = g.attributes.position!, N = g.attributes.normal, K = g.attributes.color, I = g.index, n = P.count, m = I ? I.count : n; if (!n || !m) return;
    if ((this.n + n) * 3 > this.pos.length) { const s = Math.max(this.pos.length * 2, (this.n + n) * 3); for (const k of ["pos", "nor", "col"] as const) { const a = new Float32Array(s); a.set(this[k].subarray(0, this.n * 3)); this[k] = a; } const f = new Uint8Array((s / 3) * 4); f.set(this.fin.subarray(0, this.n * 4)); this.fin = f; }
    if (this.t + m > this.idx.length) { const a = new Uint32Array(Math.max(this.idx.length * 2, this.t + m)); a.set(this.idx.subarray(0, this.t)); this.idx = a; }
    const e = M.elements, q = new THREE.Matrix3().getNormalMatrix(M).elements, at = new Uint32Array(n), size = 1 << Math.ceil(Math.log2(n * 2)), slot = new Int32Array(size).fill(-1), { pos, nor, col } = this, n0 = this.n;
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = N ? N.getX(i) : 0, b = N ? N.getY(i) : 1, c = N ? N.getZ(i) : 0;
      const X = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, Y = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, Z = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      let A = q[0]! * a + q[3]! * b + q[6]! * c, B = q[1]! * a + q[4]! * b + q[7]! * c, D = q[2]! * a + q[5]! * b + q[8]! * c; const l = 1 / (Math.sqrt(A * A + B * B + D * D) || 1); A *= l; B *= l; D *= l;
      const r = K ? color.r * K.getX(i) : color.r, s = K ? color.g * K.getY(i) : color.g, u = K ? color.b * K.getZ(i) : color.b;
      let h = (Math.imul(Math.round(X * 2e4), 73856093) ^ Math.imul(Math.round(Y * 2e4), 19349663) ^ Math.imul(Math.round(Z * 2e4), 83492791) ^ Math.imul(Math.round(A * 100) * 40000 + Math.round(B * 100) * 200 + Math.round(D * 100), 2654435)) & (size - 1);
      for (;;) {
        const f = slot[h]!; if (f < 0) break; const o = f * 3;
        if (Math.abs(pos[o]! - X) < 2e-5 && Math.abs(pos[o + 1]! - Y) < 2e-5 && Math.abs(pos[o + 2]! - Z) < 2e-5 && Math.abs(nor[o]! - A) < 0.004 && Math.abs(nor[o + 1]! - B) < 0.004 && Math.abs(nor[o + 2]! - D) < 0.004 && (!K || (col[o] === Math.fround(r) && col[o + 1] === Math.fround(s) && col[o + 2] === Math.fround(u)))) break;
        h = (h + 1) & (size - 1);
      }
      if (slot[h]! < 0) { const o = this.n * 3; pos[o] = X; pos[o + 1] = Y; pos[o + 2] = Z; nor[o] = A; nor[o + 1] = B; nor[o + 2] = D; col[o] = r; col[o + 1] = s; col[o + 2] = u; slot[h] = this.n++; }
      at[i] = slot[h]!;
    }
    const flip = M.determinant() < 0, T = this.idx, t0 = this.t;
    for (let i = 0; i + 2 < m; i += 3) { const a = at[I ? I.getX(i) : i]!, b = at[I ? I.getX(i + 1) : i + 1]!, c = at[I ? I.getX(i + 2) : i + 2]!; if (a === b || b === c || a === c) continue; T[this.t++] = a; T[this.t++] = flip ? c : b; T[this.t++] = flip ? b : c; }
    for (let i = n0 * 4; i < this.n * 4; i += 4) { this.fin[i] = Math.round(roughness * 255); this.fin[i + 1] = Math.round(metalness * 255); }
    /* fewer triangles, then close the gaps the lost points leave */
    const left = K ? undefined : thin(pos.subarray(n0 * 3), nor.subarray(n0 * 3), this.n - n0, T.slice(t0, this.t).map((i) => i - n0)); if (!left || left.length === this.t - t0) return;
    const to = new Int32Array(this.n - n0).fill(-1); for (const i of left) to[i] = 1; let w = n0; for (let i = 0; i < to.length; i++) if (to[i]! > 0) { const a = (n0 + i) * 3, b = w * 3; for (let k = 0; k < 3; k++) { pos[b + k] = pos[a + k]!; nor[b + k] = nor[a + k]!; col[b + k] = col[a + k]!; } to[i] = w++; }
    this.n = w; for (let i = 0; i < left.length; i++) T[t0 + i] = to[left[i]!]!; this.t = t0 + left.length;
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry(); for (const [k, a] of [["position", this.pos], ["normal", this.nor], ["color", this.col]] as const) g.setAttribute(k, new THREE.BufferAttribute(a.slice(0, this.n * 3), 3));
    g.setAttribute("finish", new THREE.BufferAttribute(this.fin.slice(0, this.n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(this.n < 65536 ? Uint16Array.from(this.idx.subarray(0, this.t)) : this.idx.slice(0, this.t), 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.name = "mv-painted"; m.userData.keep = true; m.castShadow = this.cast; m.receiveShadow = true; return m; // "mv-": a later mergeStatic() would lose the colours
  }
}

export class Painter {
  private stores = new Map<string, Store>();
  /** takes the plain shapes under `o` that don't move against it out of the tree; `cell` keeps far parts of the place in own meshes, so that a close view draws only some (what casts no shadow, and leaves, are one mesh each for the whole place); "" = a moving part */
  take(o: THREE.Object3D, cell: string, frame: THREE.Object3D = o) {
    o.updateWorldMatrix(true, true); const inv = frame.matrixWorld.clone().invert(), M = new THREE.Matrix4(), list = plainMeshes(o);
    for (const s of list) {
      const m = s.material as Std, p = paint(m), cast = s.castShadow || !cell, k = `${cast && p.side === THREE.FrontSide ? cell : "all"}|${p.name}|${cast}`; let b = this.stores.get(k); if (!b) this.stores.set(k, (b = new Store(p, cast)));
      b.add(s.geometry, M.multiplyMatrices(inv, s.matrixWorld), m);
    }
    for (const s of list) { s.geometry.dispose(); if (s.children.length) { s.geometry = new THREE.BufferGeometry(); s.visible = true; } else s.removeFromParent(); }
  }
  get waiting(): number { return this.stores.size; }
  /** hangs one finished mesh into `to`; false when nothing is left */
  put(to: THREE.Object3D): boolean { const e = this.stores.entries().next(); if (e.done) return false; const [k, s] = e.value; this.stores.delete(k); if (s.t) to.add(s.mesh()); return this.stores.size > 0; }
}

/** every moving part ("mv-…") below `o` keeps its own place in the tree but becomes one painted mesh */
export function paintParts(o: THREE.Object3D) {
  const parts: THREE.Object3D[] = []; o.traverse((c) => { if (c !== o && c.name.startsWith("mv-")) parts.push(c); });
  for (const c of parts) { if ((c as THREE.Mesh).isMesh) continue; const p = new Painter(); p.take(c, ""); while (p.waiting) p.put(c); }
}
