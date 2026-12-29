/* Final merge of a finished place, in small slices so that a phone never freezes: few meshes, shared corners (indexed), vertex colours.
   Everything that hangs on the same moving part ("mv-…") or on the place itself and has the same finish becomes one mesh. */
import * as THREE from "three";

export interface Bit { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4; color?: THREE.Color }
/** Work for about this long, then hand back. */
const SLICE_MS = 9;
const now = () => (typeof performance === "undefined" ? Date.now() : performance.now());
const NM = new THREE.Matrix3(), F = new Float32Array(1), I = new Int32Array(F.buffer);
const hash = (h: number, v: number) => { F[0] = v; return Math.imul(h ^ I[0]!, 0x01000193) ^ (h >>> 15); };

/** One indexed geometry out of many. Corners with the same place, normal and colour are stored once. Yields between slices, returns the geometry. */
export function* weld(bits: Bit[], coloured: boolean): Generator<void, THREE.BufferGeometry> {
  let corners = 0, inCount = 0;
  for (const b of bits) { inCount += b.geometry.attributes.position!.count; corners += b.geometry.index ? b.geometry.index.count : b.geometry.attributes.position!.count; }
  const pos = new Float32Array(inCount * 3), nor = new Float32Array(inCount * 3), col = coloured ? new Float32Array(inCount * 3) : null, index = new Uint32Array(corners);
  let size = 1024; while (size < inCount * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), from = new Int32Array(inCount);
  let n = 0, k = 0, start = 0, t0 = now();
  for (const b of bits) {
    const p = b.geometry.attributes.position!.array, q = b.geometry.attributes.normal!.array, e = b.matrix.elements, count = b.geometry.attributes.position!.count, m = NM.getNormalMatrix(b.matrix).elements;
    const [r, g, bl] = b.color ? [b.color.r, b.color.g, b.color.b] : [1, 1, 1];
    for (let i = 0; i < count; i++) {
      if ((i & 1023) === 1023 && now() - t0 > SLICE_MS) { yield; t0 = now(); }
      const x = p[i * 3]!, y = p[i * 3 + 1]!, z = p[i * 3 + 2]!, a = q[i * 3]!, c = q[i * 3 + 1]!, d = q[i * 3 + 2]!;
      const X = Math.fround(e[0]! * x + e[4]! * y + e[8]! * z + e[12]!), Y = Math.fround(e[1]! * x + e[5]! * y + e[9]! * z + e[13]!), Z = Math.fround(e[2]! * x + e[6]! * y + e[10]! * z + e[14]!);
      let A = m[0]! * a + m[3]! * c + m[6]! * d, B = m[1]! * a + m[4]! * c + m[7]! * d, C = m[2]! * a + m[5]! * c + m[8]! * d; const l = Math.hypot(A, B, C) || 1;
      // normals on a fine grid: corners that differ by rounding only meet
      A = Math.round((A / l) * 2048) / 2048; B = Math.round((B / l) * 2048) / 2048; C = Math.round((C / l) * 2048) / 2048;
      let h = hash(hash(hash(hash(hash(hash(0x811c9dc5, X), Y), Z), A), B), C); if (col) h = hash(hash(h, r), bl);
      let s = (h ^ (h >>> 13)) & (size - 1), at = -1;
      for (;;) {
        const o = table[s]!; if (o < 0) break;
        if (pos[o * 3] === X && pos[o * 3 + 1] === Y && pos[o * 3 + 2] === Z && nor[o * 3] === A && nor[o * 3 + 1] === B && nor[o * 3 + 2] === C && (!col || (col[o * 3] === Math.fround(r) && col[o * 3 + 1] === Math.fround(g) && col[o * 3 + 2] === Math.fround(bl)))) { at = o; break; }
        s = (s + 1) & (size - 1);
      }
      if (at < 0) { at = n++; table[s] = at; pos[at * 3] = X; pos[at * 3 + 1] = Y; pos[at * 3 + 2] = Z; nor[at * 3] = A; nor[at * 3 + 1] = B; nor[at * 3 + 2] = C; if (col) { col[at * 3] = r; col[at * 3 + 1] = g; col[at * 3 + 2] = bl; } }
      from[start + i] = at;
    }
    const ix = b.geometry.index, c3 = ix ? ix.count : count, flip = b.matrix.determinant() < 0;
    for (let i = 0; i + 2 < c3; i += 3) {
      const u = from[start + (ix ? ix.getX(i) : i)]!, v = from[start + (ix ? ix.getX(i + 1) : i + 1)]!, w = from[start + (ix ? ix.getX(i + 2) : i + 2)]!;
      if (u === v || v === w || u === w) continue; // a triangle without area
      index[k++] = u; index[k++] = flip ? w : v; index[k++] = flip ? v : w;
    }
    start += count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos.slice(0, n * 3), 3)); out.setAttribute("normal", new THREE.BufferAttribute(nor.slice(0, n * 3), 3));
  if (col) out.setAttribute("color", new THREE.BufferAttribute(col.slice(0, n * 3), 3));
  out.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(index.subarray(0, k)) : index.slice(0, k), 1));
  out.computeBoundingSphere();
  return out;
}

const baked = new Map<string, THREE.MeshStandardMaterial>();
const paint = (finish: string, like: THREE.MeshStandardMaterial) => { let m = baked.get(finish); if (!m) { m = like.clone(); m.color.set("#ffffff"); m.vertexColors = true; m.name = `baked|${finish}`; baked.set(finish, m); } return m; };
/** Merges the whole place. Named groups, "mv-…" parts and "pt-…" points stay where they are. */
export function* bake(root: THREE.Object3D): Generator<void, void> {
  root.updateMatrixWorld(true);
  type Lot = { isle: THREE.Object3D; ms: THREE.Mesh[]; finish: string | null };
  const lots = new Map<string, Lot>();
  const walk = (o: THREE.Object3D, isle: THREE.Object3D) => {
    const me = o === root || o.name.startsWith("mv-") ? o : isle;
    if (o !== me && o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !(o instanceof THREE.SkinnedMesh) && !Array.isArray(o.material) && !o.children.length) {
      const m = o.material as THREE.MeshStandardMaterial, f = /^[a-zA-Z]+\|(matte|satin|gloss|metal|fabric)$/.exec(m.name)?.[1] ?? null;
      const finish = f && me !== root && f !== "metal" ? "satin" : f; // small moving parts: two finishes are enough
      const key = `${me.id}|${finish ?? m.uuid}`; let l = lots.get(key); if (!l) lots.set(key, (l = { isle: me, ms: [], finish })); l.ms.push(o);
    }
    for (const c of [...o.children]) walk(c, me);
  };
  walk(root, root);
  for (const { isle, ms, finish } of lots.values()) {
    if (ms.length < 2 && (isle !== root || !finish)) continue;
    const inv = isle.matrixWorld.clone().invert(), first = ms[0]!.material as THREE.MeshStandardMaterial;
    const geo = yield* weld(ms.map((o) => ({ geometry: o.geometry, matrix: inv.clone().multiply(o.matrixWorld), color: (o.material as THREE.MeshStandardMaterial).color })), !!finish);
    const like = finish && ms.map((o) => o.material as THREE.MeshStandardMaterial).find((m) => m.name.endsWith(`|${finish}`));
    const mesh = new THREE.Mesh(geo, finish ? paint(finish, like || satin(first)) : first);
    mesh.castShadow = ms.some((o) => o.castShadow); mesh.receiveShadow = ms.some((o) => o.receiveShadow); for (const o of ms) o.removeFromParent(); isle.add(mesh);
    yield;
  }
}
const satin = (m: THREE.MeshStandardMaterial) => { const q = m.clone(); q.roughness = 0.55; q.metalness = 0; return q; };

/** The moving parts of machines of the same kind, drawn together: one draw call for all wheels, one for all cranks … The parts themselves
    stay in the tree (named, turning, with their "pt-…" points); only their meshes move into shared InstancedMeshes. Returns what to call after the machines have moved. */
export function drawTogether(root: THREE.Object3D, pieces: THREE.Object3D[]): () => void {
  type Src = { mesh: THREE.Mesh; path: THREE.Object3D[]; still: THREE.Matrix4 };
  const kinds = new Map<string, Src[]>();
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
  const seen = new Map<string, number>();
  for (const p of pieces) { seen.clear(); p.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || Array.isArray(o.material)) return;
    const path: THREE.Object3D[] = []; for (let q: THREE.Object3D | null = o; q && q !== p; q = q.parent) path.unshift(q);
    if (!path.some((q) => q.name.startsWith("mv-"))) return;
    const g = o.geometry, base = `${path.map((q) => q.name).join("/")}|${(o.material as THREE.Material).uuid}|${g.attributes.position!.count}|${g.index?.count ?? 0}`, nth = seen.get(base) ?? 0; seen.set(base, nth + 1);
    const c = g.attributes.color, tone = c ? `${c.getX(0).toFixed(3)},${c.getY(c.count >> 1).toFixed(3)},${c.getZ(c.count - 1).toFixed(3)}` : "";
    const key = `${base}|${nth}|${tone}`; kinds.set(key, [...(kinds.get(key) ?? []), { mesh: o, path, still: inv.clone().multiply(p.matrixWorld) }]);
  }); }
  const sets: { im: THREE.InstancedMesh; src: Src[] }[] = [], M = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const src of kinds.values()) {
    if (src.length < 2) continue;
    const o = src[0]!.mesh, im = new THREE.InstancedMesh(o.geometry, o.material, src.length); im.name = "mv-together"; im.castShadow = o.castShadow; im.receiveShadow = o.receiveShadow; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const box = new THREE.Box3(), at = new THREE.Vector3(); for (const s of src) box.expandByPoint(at.setFromMatrixPosition(s.still)); im.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); im.boundingSphere.radius += 1.4; // machines are at most this large
    sets.push({ im, src });
  }
  // the meshes give their place to the shared one; a mesh that is itself the moving part ("mv-roller") stays in the tree, undrawn
  for (const { im, src } of sets) { for (const s of src) { if (s.mesh.name.startsWith("mv-")) s.mesh.visible = false; else s.mesh.removeFromParent(); } root.add(im); }
  return () => {
    for (const { im, src } of sets) {
      src.forEach((s, i) => { M.copy(s.still); let vis = true; for (const q of s.path) { if (q !== s.mesh && !q.visible) vis = false; q.updateMatrix(); M.multiply(q.matrix); } im.setMatrixAt(i, vis ? M : ZERO); });
      im.instanceMatrix.needsUpdate = true;
    }
  };
}
