/* Draw-call saver for a finished place: every mesh that never moves becomes part of one mesh per surface finish,
   with the palette colour kept per corner. Glass, glow and textured materials keep their own.
   Faces that no camera above the floor can see are left out where a list of them exists (see seen.ts). */
import * as THREE from "three";

/** One bit per face, in the order the faces come in; made by dev/seen.mjs. */
export interface Seen { /** faces */ n: number; /** sum of all corner coordinates, to notice a changed shape */ sum: number; bits: string }

const still = (o: THREE.Object3D, root: THREE.Object3D) => o === root || !(o.name.startsWith("mv-") || (o as THREE.InstancedMesh).isInstancedMesh);
const facesOf = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3;
/** The meshes below `root` that never move, in a fixed order. */
export function stillMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => { if (!still(o, root)) return; if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) out.push(o); for (const c of o.children) walk(c); };
  walk(root); return out;
}
const sums = new WeakMap<THREE.BufferGeometry, number>();
/** Fingerprint of a piece: number of faces and size of its shapes. */
export function print(meshes: THREE.Mesh[]): { n: number; sum: number } {
  let n = 0, sum = 0;
  for (const m of meshes) { const g = m.geometry; let s = sums.get(g); if (s === undefined) { s = 0; const a = g.attributes.position!.array; for (let i = 0; i < a.length; i++) s += Math.abs(a[i]!); sums.set(g, s); } n += facesOf(g); sum += s; }
  return { n, sum: Math.round(sum * 10) / 10 };
}
interface Keep { bits: Uint8Array; from: number }
/** Tells bake() which faces of a piece to leave out. If a shape was changed since the list was made, everything stays. */
export function hide(piece: THREE.Object3D, seen: Seen | undefined): boolean {
  if (!seen) return false;
  const ms = stillMeshes(piece), p = print(ms); if (p.n !== seen.n || Math.abs(p.sum - seen.sum) > 1) return false;
  const s = atob(seen.bits), bits = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bits[i] = s.charCodeAt(i);
  let from = 0; for (const m of ms) { m.userData.keep = { bits, from } satisfies Keep; from += facesOf(m.geometry); }
  return true;
}

/** Surfaces that differ only a little share one finish: cloth and matte paint look the same from a step away. */
const rough = (r: number) => (r >= 0.9 ? 0.92 : r);
const keyOf = (m: THREE.MeshStandardMaterial) => {
  if (m.map) return `map|${m.uuid}`;
  if (m.transparent || m.emissiveIntensity * (m.emissive.r + m.emissive.g + m.emissive.b) > 0.01) return `own|${m.uuid}`;
  return `${rough(m.roughness)}|${m.metalness}`;
};
const shared = new Map<string, THREE.MeshStandardMaterial>();
function finishOf(m: THREE.MeshStandardMaterial, key: string) {
  if (key.startsWith("map") || key.startsWith("own")) return m;
  let s = shared.get(key);
  if (!s) { s = new THREE.MeshStandardMaterial({ roughness: rough(m.roughness), metalness: m.metalness, vertexColors: true, name: `baked|${key}`, shadowSide: THREE.DoubleSide }); shared.set(key, s); } // both sides cast: undersides that no camera sees are gone
  return s;
}

/** Merges the meshes below `root` in slices of about `ms` milliseconds. Groups whose name starts with "mv-" keep their place and
    are merged inside themselves. `one`: a small thing gets a single finish, so it is drawn in one go. */
export function* bakeSlices(root: THREE.Object3D, ms = 8, one = false): Generator<void, void> {
  root.updateMatrixWorld(true);
  let t0 = performance.now();
  const inv = root.matrixWorld.clone().invert(), lists = new Map<string, { mat: THREE.MeshStandardMaterial; own: boolean; map: boolean; list: THREE.Mesh[]; cast: boolean }>();
  const moving: THREE.Object3D[] = [], drop: THREE.Object3D[] = [];
  const walk = (o: THREE.Object3D) => {
    if (!still(o, root)) { moving.push(o); return; }
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
      const m = o.material, k = keyOf(m), plain = !k.startsWith("map") && !k.startsWith("own"), key = one && plain ? "one" : k + (o.castShadow || one ? "" : "|flat");
      let e = lists.get(key);
      if (!e) lists.set(key, (e = { mat: finishOf(m, k), own: k.startsWith("own"), map: !!m.map, list: [], cast: o.castShadow }));
      e.cast ||= o.castShadow; e.list.push(o); drop.push(o);
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  const v = new THREE.Vector3(), mx = new THREE.Matrix4(), nm = new THREE.Matrix3(), box = new THREE.Box3();
  for (const e of lists.values()) {
    let n = 0;
    for (const m of e.list) {
      const f = facesOf(m.geometry), keep = m.userData.keep as Keep | undefined;
      if (!keep) n += f * 3; else for (let i = keep.from, z = keep.from + f; i < z; i++) if (keep.bits[i >> 3]! & (1 << (i & 7))) n += 3;
    }
    if (!n) continue;
    const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = e.own || e.map ? null : new Uint16Array(n * 4), uv = e.map ? new Float32Array(n * 2) : null;
    let i = 0; box.makeEmpty();
    for (const m of e.list) {
      if (performance.now() - t0 > ms) { yield; t0 = performance.now(); }
      const g = m.geometry, P = g.attributes.position!, N = g.attributes.normal!, U = g.attributes.uv, ix = g.index, c = (m.material as THREE.MeshStandardMaterial).color, keep = m.userData.keep as Keep | undefined;
      mx.multiplyMatrices(inv, m.matrixWorld); nm.getNormalMatrix(mx);
      const flip = mx.determinant() < 0, count = ix ? ix.count : P.count, r = Math.round(c.r * 65535), gr = Math.round(c.g * 65535), b = Math.round(c.b * 65535);
      for (let k = 0; k < count; k++, i++) {
        if (keep && k % 3 === 0) { const f = keep.from + k / 3; if (!(keep.bits[f >> 3]! & (1 << (f & 7)))) { k += 2; i--; continue; } }
        const q = flip ? k - (k % 3) + 2 - (k % 3) : k, a = ix ? ix.getX(q) : q;
        v.fromBufferAttribute(P, a).applyMatrix4(mx); box.expandByPoint(v); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
        v.fromBufferAttribute(N, a).applyMatrix3(nm).normalize(); nor[i * 4] = Math.round(v.x * 127); nor[i * 4 + 1] = Math.round(v.y * 127); nor[i * 4 + 2] = Math.round(v.z * 127);
        if (col) { col[i * 4] = r; col[i * 4 + 1] = gr; col[i * 4 + 2] = b; col[i * 4 + 3] = 65535; }
        if (uv && U) { uv[i * 2] = U.getX(a); uv[i * 2 + 1] = U.getY(a); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true));
    if (col) g.setAttribute("color", new THREE.BufferAttribute(col, 4, true));
    if (uv) g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.boundingBox = box.clone(); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(g, e.mat); mesh.castShadow = e.cast; mesh.receiveShadow = !e.own || !e.mat.emissiveIntensity; mesh.name = `baked-${e.mat.name}`;
    root.add(mesh);
  }
  for (const o of drop) o.removeFromParent();
  for (const o of moving) if (!(o as THREE.InstancedMesh).isInstancedMesh && o.name !== "mv-lamps") { if (performance.now() - t0 > ms) { yield; t0 = performance.now(); } yield* bakeSlices(o, ms, one || o.name.startsWith("mv-good") || o.name === "mv-bag"); }
}
export function bake(root: THREE.Object3D): void { const g = bakeSlices(root, 1e9); while (!g.next().done); }
