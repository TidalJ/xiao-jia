import * as THREE from "three";

/* ------------------------------------------------------------------ */
/* Fewer draw calls. Parts that keep still against each other become    */
/* one mesh per finish; their colours move into the vertices. Works in   */
/* small steps, so that it can be done while the home is on screen.      */
/* ------------------------------------------------------------------ */

interface Still {
  anchor: THREE.Object3D;
  rel: THREE.Matrix4;
  g: THREE.BufferGeometry;
  mat: THREE.Material;
  look: string;
}
const inside = (o: THREE.Object3D, anchor: THREE.Object3D): boolean => {
  for (let q: THREE.Object3D | null = o; q && q !== anchor; q = q.parent) if (!q.visible) return false;
  return true;
};
const lookOf = (m: THREE.Material): string => {
  const s = m as THREE.MeshStandardMaterial;
  return [m.opacity, m.visible, s.color?.getHex(), s.emissive?.getHex(), s.emissiveIntensity, s.map?.uuid].join();
};
const LIT = `${new THREE.MeshStandardMaterial().customProgramCacheKey()}|night`;
/** Plain colours of one finish can share a material; anything with a picture, light or glass keeps its own. */
function finishOf(m: THREE.Material, small: boolean): string | null {
  const s = m as THREE.MeshStandardMaterial;
  if (m.type !== "MeshStandardMaterial" || m.transparent || m.alphaTest || m.vertexColors) return null;
  // the home shares its colours with the places and has lit them already; any other change to the shader is a finish of its own
  if (Object.hasOwn(m, "onBeforeCompile") && m.customProgramCacheKey() !== LIT) return null;
  if (s.map || s.normalMap || s.roughnessMap || s.metalnessMap || s.emissiveMap || s.aoMap || s.flatShading || m.polygonOffset || !m.depthWrite) return null;
  if (s.emissiveIntensity > 0 && s.emissive.getHex() !== 0) return null;
  // the little things on a lid or a door all get the satin finish: nobody sees the difference, and it is one mesh
  return `${small && s.metalness === 0 ? 6 : Math.round(s.roughness * 10)}|${Math.round(s.metalness * 10)}|${m.side}|${s.envMapIntensity}`;
}
const SMALL = 500;
const triangles = (g: THREE.BufferGeometry): number => (g.index ?? g.attributes.position)!.count / 3;
const finishes = new Map<string, THREE.MeshStandardMaterial>();
function finishMaterial(key: string, like: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let m = finishes.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: key.startsWith("6|0|") ? 0.55 : like.roughness, metalness: like.metalness, side: like.side, envMapIntensity: like.envMapIntensity });
    m.name = `finish ${key}`;
    finishes.set(key, m);
  }
  return m;
}
/** `pokes` put the place through everything it can do; whatever moves, appears or changes then is left alone. */
export function* joinStill(root: THREE.Group, pokes: (() => void)[]): Generator<void, void> {
  const still = new Map<THREE.Mesh, Still>();
  const inv = new THREE.Matrix4();
  const now = new THREE.Matrix4();
  const collect = (o: THREE.Object3D, anchor: THREE.Object3D) => {
    if (o.userData.keep) return;
    if (o !== root && o.name.startsWith("mv-")) anchor = o;
    if (o instanceof THREE.Mesh && o !== anchor && !(o instanceof THREE.InstancedMesh) && !(o instanceof THREE.SkinnedMesh) && !Array.isArray(o.material)
      && o.renderOrder === 0 && !Object.hasOwn(o, "onBeforeRender") && !o.customDepthMaterial && inside(o, anchor)) {
      const mat = o.material as THREE.Material;
      still.set(o, { anchor, rel: new THREE.Matrix4().multiplyMatrices(inv.copy(anchor.matrixWorld).invert(), o.matrixWorld), g: o.geometry as THREE.BufferGeometry, mat, look: lookOf(mat) });
    }
    for (const c of o.children) collect(c, anchor);
  };
  root.updateMatrixWorld(true);
  collect(root, root);
  yield;
  for (const poke of pokes) {
    poke();
    root.updateMatrixWorld(true);
    let at: THREE.Object3D | null = null;
    for (const [o, was] of still) {
      if (at !== was.anchor) inv.copy((at = was.anchor).matrixWorld).invert();
      now.multiplyMatrices(inv, o.matrixWorld);
      if (!inside(o, was.anchor) || o.geometry !== was.g || o.material !== was.mat || lookOf(was.mat) !== was.look
        || (Math.abs(was.anchor.matrixWorld.determinant()) > 1e-9 && now.elements.some((v, i) => Math.abs(v - was.rel.elements[i]!) > 1e-4))) still.delete(o);
    }
    yield;
  }
  const groups = new Map<string, { list: THREE.Mesh[]; anchor: THREE.Object3D; finish: string | null; mat: THREE.Material }>();
  for (const [o, { anchor, g, mat }] of still) {
    const moving = anchor !== root;
    const finish = finishOf(mat, moving && triangles(g) < SMALL);
    const attrs = finish ? "" : Object.entries(g.attributes).map(([n, a]) => `${n}${a.itemSize}`).sort().join();
    const key = `${anchor.uuid}|${finish ?? mat.uuid}|${moving || o.castShadow}|${o.receiveShadow}|${attrs}`;
    const e = groups.get(key);
    if (e) e.list.push(o); else groups.set(key, { list: [o], anchor, finish, mat });
  }
  for (const { list, anchor, finish, mat } of groups.values()) {
    if (list.length < 2) continue;
    const g = join(list.map((o) => ({ g: o.geometry as THREE.BufferGeometry, m: still.get(o)!.rel, colour: finish ? (o.material as THREE.MeshStandardMaterial).color : null })));
    const joined = new THREE.Mesh(g, finish ? finishMaterial(finish, mat as THREE.MeshStandardMaterial) : mat);
    joined.castShadow = list.some((o) => o.castShadow);
    joined.receiveShadow = list[0]!.receiveShadow;
    joined.name = "joined";
    anchor.add(joined);
    for (const o of list) {
      // keep the node when something hangs on it
      if (o.children.length) {
        o.geometry = NOTHING;
        o.layers.mask = 0;
      } else o.removeFromParent();
    }
    yield;
  }
}
const NOTHING = new THREE.BufferGeometry();
function join(list: { g: THREE.BufferGeometry; m: THREE.Matrix4; colour: THREE.Color | null }[]): THREE.BufferGeometry {
  let nv = 0;
  let ni = 0;
  for (const { g } of list) { const n = g.attributes.position!.count; nv += n; ni += g.index ? g.index.count : n; }
  const out = new THREE.BufferGeometry();
  const coloured = !!list[0]!.colour;
  const names = coloured ? ["position", "normal"] : Object.keys(list[0]!.g.attributes);
  const data = names.map((n) => new Float32Array(nv * (coloured ? 3 : list[0]!.g.attributes[n]!.itemSize)));
  const paint = coloured ? new Uint16Array(nv * 3) : null;
  const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const n3 = new THREE.Matrix3();
  const v = new THREE.Vector3();
  let base = 0;
  let k = 0;
  for (const { g, m, colour } of list) {
    const count = g.attributes.position!.count;
    n3.getNormalMatrix(m);
    names.forEach((n, j) => {
      const a = g.attributes[n]!;
      const to = data[j]!;
      const size = a.itemSize;
      for (let i = 0; i < count; i++) {
        if (n === "position" || n === "normal") {
          v.fromBufferAttribute(a as THREE.BufferAttribute, i);
          if (n === "position") v.applyMatrix4(m); else v.applyMatrix3(n3).normalize();
          v.toArray(to, (base + i) * 3);
        } else for (let c = 0; c < size; c++) to[(base + i) * size + c] = a.getComponent(i, c);
      }
    });
    if (paint && colour) {
      const rgb = [colour.r, colour.g, colour.b].map((c) => Math.round(Math.min(1, c) * 65535));
      for (let i = 0; i < count; i++) paint.set(rgb, (base + i) * 3);
    }
    const from = k;
    if (g.index) for (let i = 0; i < g.index.count; i++) index[k++] = base + g.index.getX(i);
    else for (let i = 0; i < count; i++) index[k++] = base + i;
    if (m.determinant() < 0) for (let i = from; i + 2 < k; i += 3) { const s = index[i + 1]!; index[i + 1] = index[i + 2]!; index[i + 2] = s; }
    base += count;
  }
  names.forEach((n, j) => out.setAttribute(n, new THREE.BufferAttribute(data[j]!, coloured ? 3 : list[0]!.g.attributes[n]!.itemSize)));
  if (paint) out.setAttribute("color", new THREE.BufferAttribute(paint, 3, true));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

/* ------------------------------------------------------------------ */
/* The other way round for very wide meshes: cut into tiles that share */
/* their corner points, so that what is off the screen is not drawn.   */
/* ------------------------------------------------------------------ */

const TILE = 9;
const MANY = 3000;
export function* cutWide(root: THREE.Group): Generator<void, void> {
  const wide: THREE.Mesh[] = [];
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const look = (o: THREE.Object3D) => {
    if (o.name.startsWith("mv-") || o.userData.keep) return;
    if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !(o instanceof THREE.SkinnedMesh) && !Array.isArray(o.material) && o.frustumCulled
      && !(o.material as THREE.Material).transparent && !Object.hasOwn(o, "onBeforeRender") && !o.morphTargetInfluences?.length) {
      const g = o.geometry as THREE.BufferGeometry;
      const n = (g.index ?? g.attributes.position)?.count ?? 0;
      if (n > MANY * 3 && g.drawRange.count === Infinity) {
        g.computeBoundingBox();
        box.copy(g.boundingBox!).applyMatrix4(o.matrixWorld).getSize(size);
        if (Math.max(size.x, size.z) > TILE * 1.4) wide.push(o);
      }
    }
    for (const c of o.children) look(c);
  };
  root.updateMatrixWorld(true);
  look(root);
  yield;
  const a = new THREE.Vector3();
  for (const o of wide) {
    const g = o.geometry as THREE.BufferGeometry;
    const pos = g.attributes.position as THREE.BufferAttribute;
    box.copy(g.boundingBox!).applyMatrix4(o.matrixWorld).getSize(size);
    const nx = Math.max(1, Math.round(size.x / TILE));
    const nz = Math.max(1, Math.round(size.z / TILE));
    const tileOf = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      a.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const i1 = Math.min(nx - 1, Math.floor(((a.x - box.min.x) / size.x) * nx));
      tileOf[i] = i1 + nx * Math.min(nz - 1, Math.floor(((a.z - box.min.z) / size.z) * nz));
    }
    const n = g.index ? g.index.count : pos.count;
    const corner = (k: number) => (g.index ? g.index.getX(k) : k);
    const count = new Uint32Array(nx * nz);
    for (let k = 0; k < n; k += 3) count[tileOf[corner(k)]!]! += 3;
    const lists = Array.from(count, (c) => (pos.count > 65535 ? new Uint32Array(c) : new Uint16Array(c)));
    const at = new Uint32Array(nx * nz);
    for (let k = 0; k < n; k += 3) {
      const t = tileOf[corner(k)]!;
      const list = lists[t]!;
      for (let c = 0; c < 3; c++) list[at[t]!++] = corner(k + c);
    }
    for (const list of lists) {
      if (!list.length) continue;
      const part = new THREE.BufferGeometry();
      for (const [name, q] of Object.entries(g.attributes)) part.setAttribute(name, q);
      part.setIndex(new THREE.BufferAttribute(list, 1));
      // the ball around the corners this tile uses, with room for leaves in the wind
      box.makeEmpty();
      for (const i of list) box.expandByPoint(a.fromBufferAttribute(pos, i));
      part.boundingBox = box.clone();
      part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      part.boundingSphere.radius += 0.3;
      const tile = new THREE.Mesh(part, o.material);
      tile.castShadow = o.castShadow;
      tile.receiveShadow = o.receiveShadow;
      tile.renderOrder = o.renderOrder;
      tile.customDepthMaterial = o.customDepthMaterial;
      tile.name = "tile";
      o.add(tile);
    }
    // the mesh itself stays as a node: something may hang on it
    o.geometry = NOTHING;
    o.layers.mask = 0;
    yield;
  }
}
