import * as THREE from "three";
import { bakedMaterial } from "./parts/living-kitchen/bake";
import type { Piece } from "./parts/shared/kit";

/* ------------------------------------------------------------------ */
/* Few draw calls for a room full of furniture.                        */
/*                                                                     */
/* The pieces are made of many small meshes, most of which never move. */
/* Per room, everything that stands still becomes one mesh; doors,     */
/* drawers, lids and other moving parts become one skinned mesh whose  */
/* "bones" are the original objects. So a piece's own functions keep   */
/* working: they turn or hide their old objects, and the merged mesh   */
/* follows. Water, steam, screens and glowing parts stay by themselves. */
/* ------------------------------------------------------------------ */

type Fn = (...a: unknown[]) => unknown;
/** What a piece's functions touch, by position in its tree (two copies of a piece have the same tree). */
export interface Probe {
  /** Turned, moved, hidden or shown. */
  moves: Set<number>;
  /** Changes its shape, its instances or its material: left alone. */
  own: Set<number>;
  /** Changes the colour or glow of its material. */
  tint: Set<number>;
}
/** The same as plain data: [fingerprint, moves, own, tint]. */
export type ProbeData = readonly [string, readonly number[], readonly number[], readonly number[]];

const flat = (root: THREE.Object3D) => {
  const out: THREE.Object3D[] = [];
  root.traverse((o) => { out.push(o); });
  return out;
};
const isMesh = (o: THREE.Object3D): o is THREE.Mesh => (o as THREE.Mesh).isMesh === true;
const pose = (o: THREE.Object3D) => {
  o.updateMatrix();
  return `${o.visible}|${o.matrix.elements.map((v) => v.toFixed(4)).join()}`;
};
const content = (o: THREE.Object3D) => {
  if (!isMesh(o)) return "";
  const im = o as THREE.InstancedMesh;
  const inst = im.isInstancedMesh ? `${im.count}|${im.instanceMatrix.version}|${im.instanceColor?.version ?? 0}` : "";
  const g = o.geometry;
  const mats = [o.material].flat().map((m) => m.uuid).join();
  return `${mats}|${g.uuid}|${(g.attributes.position as THREE.BufferAttribute).version}|${g.drawRange.count}|${inst}`;
};
const look = (o: THREE.Object3D) => {
  if (!isMesh(o)) return "";
  return [o.material].flat().map((m) => {
    const s = m as THREE.MeshStandardMaterial;
    return [m.version, m.visible, m.opacity, s.color?.getHex(), s.emissive?.getHex(), s.emissiveIntensity, s.roughness].join();
  }).join(";");
};

const DRINKS = ["coffee-americano", "coffee-latte", "milktea", "milktea-pearl", "tea", "wellness-tea"];
const tries: Record<string, unknown[][]> = {
  setDish: [["noodles"], ["braised-pork"], [null], ["tomato-egg"]],
  setDrink: [...DRINKS.flatMap((k) => [0.2, 0.6, 1].map((p) => [k, p, p * 7])), [null, 0, 0]],
  show: [["tuan", false], ["shu", false], [false], [true]],
};
const ANY: unknown[][] = [[0, 0], [0.35, 0.4], [1, 1.3], [1, 3.1], [true, 0.2], [false, 0], [5, 0.3], [16, 0]];

/** Tells whether a piece still has the tree that was looked at. */
export function fingerprint(p: Piece): string {
  let n = 0, v = 0;
  p.traverse((o) => { n++; if (isMesh(o)) v += n * o.geometry.attributes.position!.count; });
  return `${n}.${v}`;
}

/** Runs every function of a spare copy and notes what it changes. */
export function probe(p: Piece): Probe {
  const all = flat(p);
  const at = new Map(all.map((o, i) => [o, i] as const));
  const rest = all.map(pose), body = all.map(content), tint0 = all.map(look);
  const moves = new Set<number>(), own = new Set<number>(), tint = new Set<number>();
  // shared glow materials must come out of this the way they went in
  const saved = new Map<THREE.Material, () => void>();
  for (const o of all) {
    if (!isMesh(o)) continue;
    for (const m of [o.material].flat()) {
      const s = m as THREE.MeshStandardMaterial;
      const c = s.color?.clone(), e = s.emissive?.clone(), i = s.emissiveIntensity, op = m.opacity, v = m.visible;
      saved.set(m, () => { if (c) s.color.copy(c); if (e) s.emissive.copy(e); s.emissiveIntensity = i; m.opacity = op; m.visible = v; });
    }
  }
  const compare = () => all.forEach((o, i) => {
    if (!moves.has(i) && pose(o) !== rest[i]) moves.add(i);
    if (!own.has(i) && content(o) !== body[i]) own.add(i);
    if (!tint.has(i) && look(o) !== tint0[i]) tint.add(i);
    let up: THREE.Object3D | null = o;
    while (up && up !== p) up = up.parent;
    if (!up) moves.add(i);
  });
  const visit = (v: unknown, name: string, depth: number) => {
    if (typeof v === "function") {
      for (const args of tries[name] ?? ANY) { try { (v as Fn)(...args); } catch { /* not made for these numbers */ } compare(); }
    } else if ((v as THREE.Object3D)?.isObject3D) {
      const i = at.get(v as THREE.Object3D);
      if (i !== undefined) { moves.add(i); if (isMesh(v as THREE.Object3D)) own.add(i); }
    } else if ((v as THREE.Material)?.isMaterial) {
      all.forEach((o, i) => { if (isMesh(o) && [o.material].flat().includes(v as THREE.Material)) tint.add(i); });
    } else if (depth && v && typeof v === "object") for (const [k, x] of Object.entries(v)) visit(x, k, depth - 1);
  };
  for (const [k, v] of Object.entries(p.userData)) if (k !== "piece") visit(v, k, 3);
  all.forEach((o, i) => {
    if (o === p) return;
    if (!o.visible || o.name.startsWith("mv-")) moves.add(i);
    if (Object.keys(o.userData).some((k) => k !== "b")) own.add(i);
  });
  moves.delete(0);
  saved.forEach((f) => f());
  return { moves, own, tint };
}

interface Chunk { mesh: THREE.Mesh; mx: THREE.Matrix4; bone: number }
interface Bucket { material: THREE.Material; baked: boolean; cast: boolean; skinned: boolean; asleep: boolean; chunks: Chunk[]; order: number }

const plain = (m: THREE.Material): m is THREE.MeshStandardMaterial => {
  const s = m as THREE.MeshStandardMaterial;
  return m === bakedMaterial() || (s.isMeshStandardMaterial === true && s.type === "MeshStandardMaterial" && !s.map && !s.transparent
    && !s.flatShading && s.side === THREE.FrontSide && (s.emissive.getHex() === 0 || s.emissiveIntensity === 0) && !s.normalMap
    && !s.alphaTest && !s.polygonOffset && Object.prototype.hasOwnProperty.call(s, "onBeforeCompile") === false);
};

/* ---- small things ----
   Handles, buttons, bottles, petals: a third of all triangles, and too small to see from the other side of the house. They
   share the vertices of the big mesh but have index lists of their own, drawn only while the camera is near the room:
   what is smaller than `size` within `far` of it. */
const TIERS: readonly { size: number; far: number }[] = [{ size: 0.06, far: 13 }, { size: 0.16, far: 29 }];

/** Everything of one room. three.js asks it before every picture (as it does its own LOD objects) and it leaves out the room
    when its box is not on screen; a sphere around a long room, which is all three.js looks at, nearly always is. */
export class RoomGate extends THREE.Object3D {
  readonly isLOD = true;
  readonly autoUpdate = true;
  /** Holds the pieces and the merged meshes. */
  readonly body = new THREE.Group();
  readonly small: THREE.Object3D[] = TIERS.map(() => new THREE.Group());
  private readonly box = new THREE.Box3();
  private readonly wide = new THREE.Box3();
  private static readonly view = new THREE.Frustum();
  private static readonly all = new THREE.Matrix4();
  private static readonly eye = new THREE.Vector3();

  constructor(name: string) {
    super();
    this.name = name;
    this.body.name = name;
    this.add(this.body);
    this.body.add(...this.small);
  }
  /** margin: how far shadows of its things may reach beyond it. */
  fit(box: THREE.Box3, margin: number): void {
    this.box.copy(box);
    this.wide.copy(box).expandByVector(new THREE.Vector3(margin, 0.1, margin));
  }
  update(camera: THREE.Camera): void {
    const { view, all, eye } = RoomGate;
    view.setFromProjectionMatrix(all.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.body.visible = view.intersectsBox(this.wide);
    if (!this.body.visible) return;
    const d = this.box.distanceToPoint(eye.setFromMatrixPosition(camera.matrixWorld));
    this.small.forEach((s, i) => { s.visible = d < TIERS[i]!.far * (s.visible ? 1.06 : 1); });
  }
}
let slots = new Int32Array(1 << 12);
const known = new WeakMap<THREE.BufferGeometry, Float32Array>();
/** For every triangle: how big the connected thing is that it belongs to. */
function sizes(g: THREE.BufferGeometry): Float32Array {
  const had = known.get(g);
  if (had) return had;
  const P = g.attributes.position!.array, N = g.attributes.position!.count, I = g.index?.array, n = I ? I.length : N;
  // corners at the same place belong together, whatever their normals say
  while (slots.length < N * 2) slots = new Int32Array(slots.length * 2);
  slots.fill(0);
  const mask = slots.length - 1, up = new Int32Array(N);
  const same = (i: number, x: number, y: number, z: number) => Math.round(P[i * 3]! * 4096) === x && Math.round(P[i * 3 + 1]! * 4096) === y && Math.round(P[i * 3 + 2]! * 4096) === z;
  for (let i = 0; i < N; i++) {
    const x = Math.round(P[i * 3]! * 4096), y = Math.round(P[i * 3 + 1]! * 4096), z = Math.round(P[i * 3 + 2]! * 4096);
    let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
    h = (h ^ (h >>> 15)) & mask;
    while (slots[h] && !same(slots[h]! - 1, x, y, z)) h = (h + 1) & mask;
    if (!slots[h]) slots[h] = i + 1;
    up[i] = slots[h]! - 1;
  }
  const top = (i: number) => {
    while (up[i] !== i) { up[i] = up[up[i]!]!; i = up[i]!; }
    return i;
  };
  for (let i = 0; i < n; i += 3) {
    const a = top(I ? I[i]! : i);
    up[top(I ? I[i + 1]! : i + 1)] = a;
    up[top(I ? I[i + 2]! : i + 2)] = a;
  }
  const box = new Float32Array(N * 6).fill(-1e9);
  for (let i = 0; i < N; i++) {
    const r = top(i) * 6;
    for (let k = 0; k < 3; k++) {
      const v = P[i * 3 + k]!;
      if (v > box[r + k]!) box[r + k] = v;
      if (-v > box[r + 3 + k]!) box[r + 3 + k] = -v;
    }
  }
  const out = new Float32Array(n / 3);
  for (let i = 0; i < n; i += 3) {
    const r = top(I ? I[i]! : i) * 6;
    out[i / 3] = Math.max(box[r]! + box[r + 3]!, box[r + 1]! + box[r + 4]!, box[r + 2]! + box[r + 5]!);
  }
  known.set(g, out);
  return out;
}

const v3 = new THREE.Vector3(), n3 = new THREE.Matrix3(), im4 = new THREE.Matrix4(), col = new THREE.Color();

/** One geometry per tier of small things, and at last the big rest. */
function build(b: Bucket): THREE.BufferGeometry[] {
  let nv = 0, ni = 0;
  const times = (m: THREE.Mesh) => ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
  for (const { mesh } of b.chunks) {
    const n = mesh.geometry.attributes.position!.count;
    nv += n * times(mesh); ni += (mesh.geometry.index?.count ?? n) * times(mesh);
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const split = b.baked && !b.asleep, tier = split ? new Uint8Array(ni / 3) : null, count = [...TIERS.map(() => 0), 0];
  const vc = (b.material as THREE.MeshStandardMaterial).vertexColors || b.baked;
  const color = vc ? new Float32Array(nv * 3) : null, rm = b.baked ? new Float32Array(nv * 2) : null;
  const uv = b.baked ? null : new Float32Array(nv * 2);
  const si = b.skinned ? new Uint16Array(nv * 4) : null, sw = b.skinned ? new Uint8Array(nv * 4) : null;
  let v = 0, k = 0;
  for (const { mesh, mx, bone } of b.chunks) {
    const g = mesh.geometry, P = g.attributes.position!, N = g.attributes.normal, U = g.attributes.uv, K = g.attributes.color, R = g.attributes.rm;
    const m = mesh.material as THREE.MeshStandardMaterial, n = P.count, inst = mesh as THREE.InstancedMesh, reps = times(mesh);
    for (let r = 0; r < reps; r++) {
      const M = im4.copy(mx);
      col.setRGB(1, 1, 1);
      if (inst.isInstancedMesh) {
        const own = new THREE.Matrix4();
        inst.getMatrixAt(r, own); M.multiply(own);
        if (inst.instanceColor) inst.getColorAt(r, col);
      }
      if (b.baked && m !== bakedMaterial()) col.multiply(m.color);
      n3.getNormalMatrix(M);
      for (let i = 0; i < n; i++) {
        v3.fromBufferAttribute(P, i).applyMatrix4(M).toArray(pos, (v + i) * 3);
        if (N) v3.fromBufferAttribute(N, i).applyMatrix3(n3).normalize().toArray(nor, (v + i) * 3);
        if (uv && U) { uv[(v + i) * 2] = U.getX(i); uv[(v + i) * 2 + 1] = U.getY(i); }
        if (color) {
          const c = K && m.vertexColors;
          color[(v + i) * 3] = col.r * (c ? K.getX(i) : 1);
          color[(v + i) * 3 + 1] = col.g * (c ? K.getY(i) : 1);
          color[(v + i) * 3 + 2] = col.b * (c ? K.getZ(i) : 1);
        }
        if (rm) { rm[(v + i) * 2] = R ? R.getX(i) : m.roughness; rm[(v + i) * 2 + 1] = R ? R.getY(i) : m.metalness; }
        if (si && sw) { si[(v + i) * 4] = bone; sw[(v + i) * 4] = 255; }
      }
      const I = g.index, cnt = I ? I.count : n, flip = M.determinant() < 0;
      const big = tier && sizes(g), e = M.elements, stretch = tier ? Math.sqrt(Math.max(e[0]! ** 2 + e[1]! ** 2 + e[2]! ** 2, e[4]! ** 2 + e[5]! ** 2 + e[6]! ** 2, e[8]! ** 2 + e[9]! ** 2 + e[10]! ** 2)) : 1;
      for (let i = 0; i < cnt; i += 3) {
        const a = v + (I ? I.getX(i) : i), c = v + (I ? I.getX(i + 1) : i + 1), d = v + (I ? I.getX(i + 2) : i + 2);
        if (tier && big) {
          const size = big[i / 3]! * stretch, at = size < TIERS[0]!.size ? 0 : size < TIERS[1]!.size ? 1 : 2;
          tier[k / 3] = at;
          count[at]!++;
        }
        idx[k++] = a; idx[k++] = flip ? d : c; idx[k++] = flip ? c : d;
      }
      v += n;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  if (uv) out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (color) out.setAttribute("color", new THREE.BufferAttribute(color, 3));
  if (rm) out.setAttribute("rm", new THREE.BufferAttribute(rm, 2));
  if (si && sw) {
    out.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
    out.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4, true));
  }
  if (!tier) {
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return [out];
  }
  const lists = count.map((c) => (nv > 65535 ? new Uint32Array(c * 3) : new Uint16Array(c * 3))), fill = count.map(() => 0);
  for (let i = 0; i < ni; i += 3) {
    const at = tier[i / 3]!, to = lists[at]!;
    let f = fill[at]!;
    to[f++] = idx[i]!; to[f++] = idx[i + 1]!; to[f++] = idx[i + 2]!;
    fill[at] = f;
  }
  return lists.map((list) => {
    const own = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(out.attributes)) own.setAttribute(name, a);
    return own.setIndex(new THREE.BufferAttribute(list, 1));
  });
}

/** True when an object and everything above it is visible and has a size. */
function shown(o: THREE.Object3D, top: THREE.Object3D): boolean {
  let up: THREE.Object3D | null = o;
  while (up && up !== top) {
    if (!up.visible || Math.abs(up.scale.x * up.scale.y * up.scale.z) < 1e-9) return false;
    up = up.parent;
  }
  return up === top;
}
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
/** Bones are ordinary objects of the pieces; a hidden or removed one shrinks to nothing. */
class PartSkeleton extends THREE.Skeleton {
  constructor(private readonly parts: THREE.Object3D[], private readonly top: THREE.Object3D) {
    super(parts as unknown as THREE.Bone[], parts.map(() => new THREE.Matrix4()));
  }
  override update() {
    const out = this.boneMatrices!;
    this.parts.forEach((o, i) => {
      (shown(o, this.top) ? o.matrixWorld : NONE).toArray(out as unknown as number[], i * 16);
    });
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}

export interface RoomPiece {
  piece: Piece;
  /** What its functions move, found beforehand (furnishMoves.ts). */
  known?: ProbeData;
  /** Builds a second copy to find that out here, when the note is missing or out of date. */
  make: () => Piece;
  /** The game carries the whole piece around, or hides it. */
  loose: boolean;
  /** Never moves, whatever its functions do (leaves of plants). */
  still: boolean;
  cast: boolean;
  /** Hangs on something that moves as a whole (a wall that sinks): its still parts follow this object. */
  carrier?: THREE.Object3D;
  /** Keep meshes unmerged so a runtime PBR GLB can cleanly hide and replace them. */
  skipMerge?: boolean;
}

/** Merges the pieces (already placed in the room's body, or on their wall) into as few meshes as possible. */
export function mergeRoom(gate: RoomGate, top: THREE.Object3D, list: RoomPiece[], margin: number): void {
  const { name, body: parent } = gate;
  top.updateMatrixWorld(true);
  const buckets = new Map<string, Bucket>();
  const bones: THREE.Object3D[] = [];
  const baked = bakedMaterial();
  const box = new THREE.Box3();
  for (const { piece, known, make, loose, still, cast, carrier, skipMerge } of list) {
    if (skipMerge) { box.expandByObject(piece); continue; }
    const none: Probe = { moves: new Set(), own: new Set(), tint: new Set() };
    const found = still ? none : known && known[0] === fingerprint(piece)
      ? { moves: new Set(known[1]), own: new Set(known[2]), tint: new Set(known[3]) } : probe(make());
    const all = flat(piece);
    const index = new Map(all.map((o, i) => [o, i] as const));
    const inv = new THREE.Matrix4();
    for (const [i, o] of all.entries()) {
      if (isMesh(o) && !cast) o.castShadow = false;
      if (!isMesh(o) || Array.isArray(o.material) || found.own.has(i) || o.geometry.morphAttributes.position
        || o.geometry.attributes.color?.itemSize === 4) continue; // (four numbers: the fourth fades it out)
      let mover: THREE.Object3D | null = o;
      while (mover && mover !== piece && !found.moves.has(index.get(mover)!)) mover = mover.parent;
      const bone = (mover && (mover !== piece || loose) ? mover : carrier) ?? null;
      const isPlain = plain(o.material) && !found.tint.has(i);
      const material = isPlain ? baked : o.material;
      const shadow = cast && o.castShadow;
      const asleep = bone !== null && !shown(bone, top);
      const key = `${material.uuid}|${bone ? "s" : ""}|${asleep}|${shadow}|${o.renderOrder}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { material, baked: isPlain, cast: shadow, skinned: bone !== null, asleep, chunks: [], order: o.renderOrder }));
      let at = 0;
      if (bone) {
        at = bones.indexOf(bone);
        if (at < 0) at = bones.push(bone) - 1;
      }
      // a moving part keeps its own space, everything else is written down in world numbers
      const mx = bone ? relative(o, bone) : inv.copy(top.matrixWorld).invert().multiply(o.matrixWorld).clone();
      b.chunks.push({ mesh: o, mx, bone: at });
    }
    box.expandByObject(piece);
  }
  if (box.isEmpty()) return;
  const skeleton = bones.length ? new PartSkeleton(bones, top) : null;
  const ball = box.getBoundingSphere(new THREE.Sphere());
  ball.radius += 1;
  gate.fit(box, margin);
  for (const b of buckets.values()) {
    const lone = b.chunks.length === 1 && !b.skinned && !b.baked;
    if (lone) { b.chunks[0]!.mesh.castShadow = b.cast; continue; }
    const all = build(b), rest = all[all.length - 1]!;
    const sphere = b.skinned ? ball : (rest.computeBoundingSphere(), rest.boundingSphere!);
    all.forEach((g, tier) => {
      if (!g.index!.count) return;
      g.boundingSphere = sphere;
      let mesh: THREE.Mesh;
      if (b.skinned) {
        const s = new THREE.SkinnedMesh(g, b.material);
        s.bind(skeleton!, new THREE.Matrix4());
        s.boundingSphere = ball;
        s.boundingBox = box.clone();
        if (b.asleep) { // things that only appear now and then: not drawn at all until one of them does
          const mine = [...new Set(b.chunks.map((c) => bones[c.bone]!))];
          Object.defineProperty(s, "visible", { get: () => mine.some((o) => shown(o, top)), set: () => undefined });
        }
        mesh = s;
      } else mesh = new THREE.Mesh(g, b.material);
      const small = tier < all.length - 1;
      mesh.name = `${name}${b.skinned ? "-parts" : ""}${small ? `-small${tier}` : ""}`;
      mesh.castShadow = b.cast && !small; mesh.receiveShadow = true; mesh.renderOrder = b.order;
      mesh.raycast = () => undefined; // taps use their own simple shapes
      mesh.matrixAutoUpdate = false;
      (small ? gate.small[tier]! : parent).add(mesh);
    });
  }
  // the originals no longer draw; they only say where their part is
  for (const b of buckets.values()) {
    if (b.chunks.length === 1 && !b.skinned && !b.baked) continue;
    for (const { mesh } of b.chunks) { mesh.layers.mask = 0; mesh.geometry = NOTHING; }
  }
}
const NOTHING = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(0), 3));
/** Matrix from o's space to that of its ancestor. */
function relative(o: THREE.Object3D, ancestor: THREE.Object3D): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  for (let q: THREE.Object3D | null = o; q && q !== ancestor; q = q.parent) { q.updateMatrix(); m.premultiply(q.matrix); }
  return m;
}
