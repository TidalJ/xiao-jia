/* ------------------------------------------------------------------ */
/* Scene bounds, occlusion blocks, shader warm-up & GPU freight.      */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import type { Block } from "../clearing";
import type { HomeBuild } from "../furnish";
import type { RoomId } from "../plan";

/** Kitchen and hall are one open space. */
export const sameSpace = (a: RoomId | null, b: RoomId | null): boolean =>
  a === b || (a === "hall" && b === "kitchen") || (a === "kitchen" && b === "hall");

export const BODY: Record<string, number> = { bed: 0.62, "guest-bed": 0.6, desk: 0.76, "coffee-table": 0.46 };

export function blockOf(
  id: string, room: RoomId | null, x: number, z: number, ry: number, b: THREE.Box3, top: number,
): Block {
  const cx = (b.min.x + b.max.x) / 2;
  const cz = (b.min.z + b.max.z) / 2;
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  return {
    id, room,
    x: x + cx * c + cz * s,
    z: z + cz * c - cx * s,
    ry,
    hx: (b.max.x - b.min.x) / 2,
    hz: (b.max.z - b.min.z) / 2,
    top,
  };
}

export function homeBlocks(home: HomeBuild): Block[] {
  const out: Block[] = [];
  const rugs = Object.values(home.items).filter((it) => it.y < 0.05 && it.bounds.max.y < 0.06 && it.bounds.max.x > 0.7);
  for (const it of Object.values(home.items)) {
    const b = it.bounds;
    const moved = it.piece.position.x !== it.x && Math.abs(it.piece.position.x - it.x) > 0.01;
    if (b.isEmpty() || it.y + b.max.y < 0.08 || it.piece.parent?.name.includes("@") || moved) continue;
    const block = blockOf(it.id, it.room, it.x, it.z, it.ry, b, it.y + b.max.y);
    block.body = BODY[it.id];
    const reach = Math.hypot(block.hx, block.hz);
    block.onRug = rugs.some((r) => {
      const turned = Math.abs(Math.sin(r.ry)) > 0.7;
      const [hx, hz] = turned ? [r.bounds.max.z, r.bounds.max.x] : [r.bounds.max.x, r.bounds.max.z];
      const k = r.piece.scale.x;
      return Math.abs(r.x - block.x) < hx * k + reach && Math.abs(r.z - block.z) < hz * k + reach;
    });
    out.push(block);
  }
  return out;
}

/** The piece a tap box of a place stands for: the one that fills most of it. */
export function under(box: THREE.Box3, blocks: readonly Block[]): Block | null {
  const w = box.max.x - box.min.x;
  const d = box.max.z - box.min.z;
  let best: Block | null = null;
  let most = 0.4;
  for (const b of blocks) {
    const c = Math.abs(Math.cos(b.ry));
    const s = Math.abs(Math.sin(b.ry));
    const hx = b.hx * c + b.hz * s;
    const hz = b.hx * s + b.hz * c;
    const over = Math.min(box.max.x, b.x + hx) - Math.max(box.min.x, b.x - hx);
    const deep = Math.min(box.max.z, b.z + hz) - Math.max(box.min.z, b.z - hz);
    if (over <= 0 || deep <= 0 || box.min.y > b.top) continue;
    const share = (over * deep) / Math.max(w * d, 4 * hx * hz);
    if (share > most) { most = share; best = b; }
  }
  return best;
}

/** The same for a place outside, where the pieces only tell their footprint. */
export function placeBlocks(group: THREE.Group): Block[] {
  const out: Block[] = [];
  const names = new Map<string, number>();
  const nameOf = (o: THREE.Object3D): string => {
    const n = (names.get(o.name) ?? 0) + 1;
    names.set(o.name, n);
    return n > 1 ? `${o.name}#${n}` : o.name;
  };
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const b = new THREE.Box3();
  group.updateMatrixWorld(true);
  const walk = (o: THREE.Object3D): void => {
    const info = (o.userData as {
      piece?: { footprint: readonly number[]; height: number; mount?: string; crown?: readonly [number, number] };
    }).piece;
    if (info) {
      if (!info.footprint[0] || info.height < 0.55 || (info.mount ?? "floor") !== "floor") return;
      o.matrixWorld.decompose(at, q, size);
      const [w, d] = info.crown ? [info.crown[0], info.crown[0]] : (info.footprint as [number, number]);
      const reach = o.userData.reach as THREE.Box3 | undefined;
      const over = Math.max(w, d) > 1.9 ? 0.2 : 0.12;
      b.min.set(-w / 2 - over, 0, -d / 2 - over);
      b.max.set(w / 2 + over, info.height, d / 2 + over);
      if (reach && !info.crown) b.union(reach);
      const blk = blockOf(nameOf(o), null, at.x, at.z, e.setFromQuaternion(q, "YXZ").y, b, at.y + info.height);
      out.push({ ...blk, onFloor: true, above: info.crown?.[1] });
      return;
    }
    for (const c of o.children) walk(c);
  };
  walk(group);
  return out;
}

/** Merged, nameless meshes never move by themselves, so three need not work out their place every frame. */
export function freezeStill(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const walk = (o: THREE.Object3D) => {
    if (o.name.startsWith("mv-")) return;
    if (o instanceof THREE.Mesh && o.name === "" && o.children.length === 0) o.matrixAutoUpdate = false;
    for (const c of o.children) walk(c);
  };
  walk(root);
}

/** Compiles every material before it is needed without compiling merged-away empty meshes. */
export function warmUp(
  renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, lights?: THREE.Scene,
): void {
  const empty: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  scene.traverse((o) => { if (o instanceof THREE.Mesh && o.layers.mask === 0) empty.push([o, o.material]); });
  for (const [o] of empty) o.material = [];
  renderer.compile(scene, camera, lights);
  for (const [o, m] of empty) o.material = m;
}

/** Pre-uploads geometry and textures a little at a time while walking toward a place. */
export class Freight {
  private readonly shapes: THREE.BufferGeometry[] = [];
  private readonly pictures: THREE.Texture[] = [];
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly load = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial());
  private readonly pixel = new THREE.WebGLRenderTarget(1, 1);

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.load.frustumCulled = false;
    this.scene.add(this.load);
  }

  add(root: THREE.Object3D): void {
    const known = new Set<unknown>();
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.layers.mask === 0 || o instanceof THREE.SkinnedMesh) return;
      const g = o.geometry as THREE.BufferGeometry;
      if (!known.has(g) && g.getAttribute("position")) this.shapes.push(g);
      known.add(g);
      for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
        for (const t of [m.map, m.emissiveMap, m.normalMap, m.roughnessMap]) {
          if (t?.image && !known.has(t)) this.pictures.push(t);
          known.add(t);
        }
      }
    });
  }

  send(): void {
    const picture = this.pictures.pop();
    if (picture) return this.renderer.initTexture(picture);
    if (!this.shapes.length) return;
    this.renderer.setRenderTarget(this.pixel);
    for (let corners = 0; corners < 15000 && this.shapes.length;) {
      this.load.geometry = this.shapes.pop()!;
      corners += this.load.geometry.getAttribute("position").count;
      this.renderer.render(this.scene, this.camera);
    }
    this.renderer.setRenderTarget(null);
  }
}
