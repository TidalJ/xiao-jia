import * as THREE from "three";
import { HOME_ROOMS, WALLS, type Point, type Rect, type RoomId } from "./plan";

/* ------------------------------------------------------------------ */
/* Nothing stands between the viewer and the people.                   */
/*                                                                     */
/* A tall piece of furniture that would cover them, or that stands in  */
/* a room in front of the one we look into, melts into the floor in a  */
/* quarter of a second and comes back when it is out of the way.       */
/*                                                                     */
/* The furniture of a room is one merged mesh, so a piece can't simply */
/* be hidden. Instead every material of three.js gets a few lines in   */
/* its vertex shader: points that lie inside one of the listed floor   */
/* boxes are pressed under the floor. Shadows follow, no shader is     */
/* ever rebuilt, and with an empty list it costs one comparison.       */
/* ------------------------------------------------------------------ */

const SLOTS = 14;
/** Per slot: middle x, z, cosine, sine. */
const AT = new Float32Array(SLOTS * 4);
/** Per slot: half width, half depth, how far gone (0..1), and the height down to which it goes. */
const SIZE = new Float32Array(SLOTS * 4);
/** Per slot: what is lower than this stays (a rug that reaches under the piece); the first one's second number: slots in use. */
const KEEP = new Float32Array(SLOTS * 2);

/** Walls of a place outside that stand in the way are cut off at a height: middle x, z, half width, half depth. */
const WALLS_MAX = 8;
const WALL_AT = new Float32Array(WALLS_MAX * 4);
/** Height of the cut; the first one's second number: walls in use. */
const WALL_TOP = new Float32Array(WALLS_MAX * 2);

const HEAD = `
#ifdef CUTS
varying vec3 vCutW;
#endif
#ifndef STAYS
uniform vec4 uGoneAt[${SLOTS}]; uniform vec4 uGoneSize[${SLOTS}]; uniform vec2 uGoneKeep[${SLOTS}];
#endif
`;
const SINK = `
#ifdef CUTS
{ vec4 cutP = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    cutP = instanceMatrix * cutP;
  #endif
  vCutW = (modelMatrix * cutP).xyz; }
#endif
#ifndef STAYS
if (uGoneKeep[0].y > 0.5) {
  vec4 goneP = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    goneP = instanceMatrix * goneP;
  #endif
  goneP = modelMatrix * goneP;
  float y = goneP.y;
  for (int i = 0; i < ${SLOTS}; i++) {
    if (float(i) >= uGoneKeep[0].y) break;
    vec4 a = uGoneAt[i]; vec4 b = uGoneSize[i];
    vec2 d = goneP.xz - a.xy;
    /* Once a piece is fully gone, its low upright parts go too: a curtain
       hem or a plant-pot base below the keep height otherwise stays
       behind as green specks along the threshold and a ring outline on
       the bedroom floor. Flat surfaces (a rug's top, normal pointing
       up) are kept, so the rug under a melted piece stays whole. */
    if ((goneP.y > uGoneKeep[i].x || (goneP.y < 0.012 && abs(uGoneKeep[i].x - 0.04) < 0.01) || (b.z > 0.9 && goneP.y > 0.012 && goneP.y < 0.14 && abs(normal.y) < 0.55)) && goneP.y > b.w && abs(d.x * a.z - d.y * a.w) < b.x && abs(d.x * a.w + d.y * a.z) < b.y)
      y = min(y, mix(goneP.y, b.w - 0.16, b.z));
  }
  if (y < goneP.y) {
    goneP.y = y;
    mvPosition = viewMatrix * goneP;
    gl_Position = projectionMatrix * mvPosition;
  }
}
#endif
`;
const CUT_HEAD = `
#ifdef CUTS
varying vec3 vCutW; uniform vec4 uWallAt[${WALLS_MAX}]; uniform vec2 uWallTop[${WALLS_MAX}];
#endif
`;
const CUT = `
#ifdef CUTS
for (int i = 0; i < ${WALLS_MAX}; i++) {
  if (float(i) >= uWallTop[0].y) break;
  vec4 w = uWallAt[i];
  if (vCutW.y > uWallTop[i].x && abs(vCutW.x - w.x) < w.z && abs(vCutW.z - w.y) < w.w) discard;
}
#endif
`;
{
  const lib = THREE.ShaderLib as unknown as Record<string, { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }>;
  for (const id of ["basic", "lambert", "phong", "standard", "physical", "toon", "depth"]) {
    const s = lib[id]!;
    if (s.uniforms.uGoneAt) continue;
    // plain number arrays are handed on as they are when a material copies its uniforms, so all share these
    s.uniforms.uGoneAt = { value: AT };
    s.uniforms.uGoneSize = { value: SIZE };
    s.uniforms.uGoneKeep = { value: KEEP };
    s.uniforms.uWallAt = { value: WALL_AT };
    s.uniforms.uWallTop = { value: WALL_TOP };
    s.vertexShader = HEAD + s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>${SINK}`);
    s.fragmentShader = CUT_HEAD + s.fragmentShader.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>${CUT}`);
  }
}

/** Materials of things that never melt away (people, walls, floors). Call it before they are drawn for the first time. */
export function stays(root: THREE.Object3D | THREE.Material): void {
  const mark = (m: (THREE.Material & { defines?: Record<string, unknown> }) | undefined) => {
    if (m && !m.userData.melts && m.defines?.STAYS === undefined) m.defines = { ...m.defines, STAYS: "" };
  };
  if (root instanceof THREE.Material) return mark(root);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const q of [m.material].flat()) mark(q);
    mark(m.customDepthMaterial);
  });
}

/** Materials of furniture: they keep going out of the way, even when someone's cup is made of the same porcelain. */
export function melts(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (m) for (const q of [m].flat()) q.userData.melts = true;
  });
}

/** Notes on every piece of a place how far it really reaches, in its own space. Before its parts are joined with others. */
export function measurePieces(root: THREE.Object3D): void {
  melts(root);
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4();
  const part = new THREE.Box3();
  const walk = (o: THREE.Object3D): void => {
    if (!o.userData.piece) { o.children.forEach(walk); return; }
    const reach = new THREE.Box3();
    inv.copy(o.matrixWorld).invert();
    o.traverseVisible((q) => {
      const m = q as THREE.InstancedMesh;
      if (!m.isMesh || (m.material as THREE.Material).visible === false) return;
      if (m.isInstancedMesh) m.computeBoundingBox(); else m.geometry.computeBoundingBox();
      const b = m.isInstancedMesh ? m.boundingBox : m.geometry.boundingBox;
      if (b && !b.isEmpty()) reach.union(part.copy(b).applyMatrix4(m.matrixWorld).applyMatrix4(inv));
    });
    if (!reach.isEmpty()) o.userData.reach = reach;
  };
  walk(root);
}

/** Materials of a place whose walls can be cut off; those it shares with the home are left alone. */
export function cuts(root: THREE.Object3D, shared: ReadonlySet<THREE.Material>): void {
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    for (const m of [(o as THREE.Mesh).material].flat() as (THREE.Material & { defines?: Record<string, unknown> })[]) {
      if (!shared.has(m) && !(m instanceof THREE.ShaderMaterial) && m.defines?.CUTS === undefined) m.defines = { ...m.defines, CUTS: "" };
    }
  });
}

/* ------------------------------------------------------------------ */

/** A piece as a box on the floor. */
export interface Block {
  id: string;
  /** Room of the home, or null in a place outside. */
  room: RoomId | null;
  x: number;
  z: number;
  /** Rotation around y. */
  ry: number;
  /** Half width and depth in its own directions. */
  hx: number;
  hz: number;
  top: number;
  /** For long low pieces with one tall part (a headboard, screens): only that part goes, down to this height. */
  body?: number;
  /** A rug reaches under it. */
  onRug?: boolean;
  /** The floor under it is part of the same mesh: what lies at floor height stays. */
  onFloor?: boolean;
  /** A crown or a parasol on a thin pole: only what is higher than this is in the way, and goes. */
  above?: number;
}
interface Box extends Block {
  c: number;
  s: number;
  /** Rotated corners on the floor. */
  corners: Point[];
  group: Group;
  /** Walls it stands against, with the side it is on. */
  walls: { x: boolean; at: number; side: 1 | -1 }[];
}
interface Group { boxes: Box[]; gone: boolean; k: number; held: number; /** Seconds it has not been in the way. */ free: number }

/** Someone who must stay visible: feet on the floor, height of the head and of the middle. */
export interface Seen { x: number; z: number; head: number; middle: number }

const FADE = 0.25;
const BACK = 1.4;
/** Lower things never hide anyone. */
const TALL = 0.55;
/** A wall that is out of the way takes what stands against it along when that is taller than this. */
const TALL_AT_WALL = 1.12;
/** A machine or a rack someone is busy with may stand in front of them up to this height. */
const TALL_IN_USE = 1.5;

/** Kitchen and hall are one open space. */
const space = (r: RoomId | null): string | null => (r === "hall" ? "kitchen" : r);

function overlap(a: Box, b: Box): boolean {
  // separating axes of two turned rectangles; a sliver of overlap does not count
  const slack = 0.05;
  for (const [c, s] of [[a.c, a.s], [b.c, b.s]] as const) {
    for (const [ux, uz] of [[c, -s], [s, c]] as const) {
      const d = Math.abs((b.x - a.x) * ux + (b.z - a.z) * uz);
      const reach = (q: Box) => q.hx * Math.abs(q.c * ux - q.s * uz) + q.hz * Math.abs(q.s * ux + q.c * uz);
      if (d > reach(a) + reach(b) - slack) return false;
    }
  }
  return true;
}

interface Wall { x: number; z: number; hx: number; hz: number; along: "x" | "z"; down: boolean; h: number; held: number }
const WALL_FULL = 3.2;
const WALL_LOW = 0.36;

export class Clearing {
  private readonly groups: Group[] = [];
  private readonly boxes: Box[] = [];
  private readonly walls: Wall[];

  /** `solids`: floor rectangles of a place outside; the thin long ones are its walls. */
  constructor(blocks: readonly Block[], solids: readonly Rect[] = []) {
    this.walls = solids.filter(([a, b, c, d]) => Math.min(c - a, d - b) < 0.36 && Math.max(c - a, d - b) > 1).map(([a, b, c, d]): Wall => ({
      x: (a + c) / 2, z: (b + d) / 2, hx: (c - a) / 2, hz: (d - b) / 2, along: c - a > d - b ? "x" : "z", down: false, h: WALL_FULL, held: 9,
    }));
    for (const b of blocks) {
      const c = Math.cos(b.ry);
      const s = Math.sin(b.ry);
      const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]): Point =>
        [b.x + u * b.hx * c + v * b.hz * s, b.z + v * b.hz * c - u * b.hx * s]);
      const xs = corners.map((q) => q[0]);
      const zs = corners.map((q) => q[1]);
      const walls: Box["walls"] = [];
      for (const w of WALLS) {
        if (!b.room || w.kind === "rail") continue;
        const x = w.axis === "x";
        const [lo, hi] = x ? [Math.min(...zs), Math.max(...zs)] : [Math.min(...xs), Math.max(...xs)];
        const along = x ? b.x : b.z;
        if (along < w.from || along > w.to) continue;
        const side = ((lo + hi) / 2 > w.at ? 1 : -1) as 1 | -1;
        if ((side > 0 ? lo - w.at : w.at - hi) < 0.35) walls.push({ x, at: w.at, side });
      }
      const group: Group = { boxes: [], gone: false, k: 0, held: 9, free: 0 };
      const box: Box = { ...b, c, s, corners, walls, group };
      // pieces that touch go together: a lamp does not stay in the air above its table
      for (const o of this.boxes) {
        if (o.group === box.group || !overlap(o, box)) continue;
        const from = box.group;
        for (const q of from.boxes) { q.group = o.group; o.group.boxes.push(q); }
        box.group = o.group;
      }
      box.group.boxes.push(box);
      this.boxes.push(box);
    }
    this.groups = [...new Set(this.boxes.map((b) => b.group))].filter((g) => g.boxes.some((b) => b.top > TALL));
  }

  /** The line from the camera to a point crosses the box. */
  private crosses(b: Box, cam: THREE.Vector3, x: number, y: number, z: number, margin: number): boolean {
    const ax = (cam.x - b.x) * b.c - (cam.z - b.z) * b.s;
    const az = (cam.x - b.x) * b.s + (cam.z - b.z) * b.c;
    const bx = (x - b.x) * b.c - (z - b.z) * b.s;
    const bz = (x - b.x) * b.s + (z - b.z) * b.c;
    let t0 = 0;
    let t1 = 1;
    for (let i = 0; i < 3; i++) {
      const p = i === 0 ? ax : i === 1 ? az : cam.y;
      const d = (i === 0 ? bx : i === 1 ? bz : y) - p;
      const lo = i === 2 ? (b.above ?? 0) : -(i === 0 ? b.hx : b.hz) - margin;
      const hi = i === 2 ? b.top + margin * 0.5 : (i === 0 ? b.hx : b.hz) + margin;
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return false; continue; }
      const u = (lo - p) / d;
      const v = (hi - p) / d;
      t0 = Math.max(t0, Math.min(u, v));
      t1 = Math.min(t1, Math.max(u, v));
      if (t0 > t1) return false;
    }
    return true;
  }
  private within(b: Box, x: number, z: number): boolean {
    const dx = x - b.x;
    const dz = z - b.z;
    return Math.abs(dx * b.c - dz * b.s) < b.hx && Math.abs(dx * b.s + dz * b.c) < b.hz;
  }
  private holds(g: Group, people: readonly { x: number; z: number }[]): boolean {
    for (const p of people) for (const b of g.boxes) if (this.within(b, p.x, p.z)) return true;
    return false;
  }
  private hides(g: Group, cam: THREE.Vector3, p: Seen, margin: number): boolean {
    for (const b of g.boxes) {
      if (b.top <= TALL) continue;
      if (this.crosses(b, cam, p.x, p.head, p.z, margin)) return true;
      // a counter or a table may cover the legs
      if (b.top > TALL_AT_WALL && this.crosses(b, cam, p.x, p.middle, p.z, margin)) return true;
    }
    return false;
  }

  private inUse(g: Group, v: ClearView): boolean {
    return this.holds(g, v.using) && g.boxes.every((b) => b.top < TALL_IN_USE);
  }

  /** How much would have to go for a view of these people; what they are using counts most. */
  cost(v: ClearView, using: readonly { x: number; z: number }[]): number {
    let n = 0;
    for (const g of this.groups) {
      const own = this.holds(g, using);
      const blocks = v.people.some((p) => this.hides(g, v.cam, p, 0.12));
      if (this.holds(g, v.users)) n += blocks ? 2 : 0;
      else if (this.inUse(g, v)) n += this.wants(g, v) ? 7 : blocks ? 0.6 : 0;
      else if (own) n += blocks || this.wants(g, v) ? 6 : 0;
      else if (blocks) n += 1;
    }
    return n;
  }

  private wants(g: Group, v: ClearView): boolean {
    if (v.whole) return false;
    const { cam, target } = v;
    if (this.holds(g, v.users)) return false;
    if (this.inUse(g, v)) return v.people.some((p) => g.boxes.some((b) => b.top > TALL && this.crosses(b, cam, p.x, p.head + 0.15, p.z, g.gone ? 0.05 : 0)));
    for (const p of v.people) if (this.hides(g, cam, p, g.gone ? 0.26 : 0.06)) return true;
    const dx = cam.x - target.x;
    const dz = cam.z - target.z;
    const full = Math.hypot(dx, dz, cam.y - target.y) || 1;
    if (this.walls.some((w) => w.down && g.boxes.some((b) => b.top > TALL && this.atWall(b, w)))) return true;
    for (const b of g.boxes) {
      if (b.top <= TALL) continue;
      if (v.room && space(b.room) !== space(v.room)) {
        // another room: only what stands in front matters
        const ox = b.x - target.x;
        const oz = b.z - target.z;
        if (ox * dx + oz * dz < 0) continue;
        // right under the lens, or over the floor we look at
        const near = Math.hypot(b.x - cam.x, b.z - cam.z, cam.y - b.top) - Math.max(b.hx, b.hz) * 0.5;
        if (near < full * (g.gone ? 0.72 : 0.66)) return true;
        if (this.shades(b, cam, v.rects, g.gone ? 0.05 : 0.3)) return true;
      } else if (b.top > TALL_AT_WALL) {
        for (const w of b.walls) {
          const across = ((w.x ? cam.z : cam.x) - w.at) * -w.side;
          if (across > (g.gone ? -0.5 : 0.15)) return true;
        }
      }
    }
    return false;
  }
  /** Seen from the camera, the piece covers floor of the room we look into. */
  private shades(b: Box, cam: THREE.Vector3, rects: readonly Rect[], inset: number): boolean {
    const k = cam.y > b.top + 0.05 ? cam.y / (cam.y - b.top) : 12;
    for (const [x, z] of b.corners) {
      for (let i = 1; i <= 4; i++) {
        const t = 1 + ((k - 1) * i) / 4;
        const px = cam.x + (x - cam.x) * t;
        const pz = cam.z + (z - cam.z) * t;
        for (const r of rects) if (px > r[0] + inset && px < r[2] - inset && pz > r[1] + inset && pz < r[3] - inset) return true;
      }
    }
    return false;
  }

  private atWall(b: Box, w: Wall): boolean {
    const m = 0.3;
    return b.corners.some(([x, z]) => Math.abs(x - w.x) < w.hx + m && Math.abs(z - w.z) < w.hz + m);
  }
  /** Between the camera and what it looks at, or its surroundings. */
  private crossed(w: Wall, cam: THREE.Vector3, t: THREE.Vector3): boolean {
    const x = w.along === "x";
    const at = x ? w.z : w.x;
    const cp = (x ? cam.z : cam.x) - at;
    const ca = x ? cam.x : cam.z;
    const mid = x ? w.x : w.z;
    const reach = (x ? w.hx : w.hz) + (w.down ? 0.6 : 0);
    for (let i = 0; i < 5; i++) {
      const tp = (x ? t.z : t.x) - at + (i === 1 ? 1.2 : i === 2 ? -1.2 : 0);
      const ta = (x ? t.x : t.z) + (i === 3 ? 1.6 : i === 4 ? -1.6 : 0);
      if (cp * tp >= 0) continue;
      // the target itself is never on the far side of a wall it only stands close to
      if (i && ((x ? t.z : t.x) - at) * cp > 0) continue;
      if (Math.abs(ca + ((ta - ca) * cp) / (cp - tp) - mid) < reach) return true;
    }
    return false;
  }
  private updateWalls(dt: number, v: ClearView, snap: boolean): void {
    let n = 0;
    for (const w of this.walls) {
      w.held += dt;
      const down = this.crossed(w, v.cam, v.target);
      if (down !== w.down && (snap || w.held > 0.35)) { w.down = down; w.held = 0; }
      const goal = w.down ? WALL_LOW : WALL_FULL;
      w.h = snap ? goal : w.h + (goal - w.h) * (1 - Math.exp(-dt * 11));
      if (Math.abs(goal - w.h) < 0.02) w.h = goal;
      if (w.h >= WALL_FULL || n >= WALLS_MAX) continue;
      WALL_AT.set([w.x, w.z, w.hx + 0.2, w.hz + 0.2], n * 4);
      WALL_TOP[n * 2] = w.h;
      n++;
    }
    WALL_TOP[1] = n;
  }

  update(dt: number, v: ClearView, snap = false): void {
    this.updateWalls(dt, v, snap);
    let n = 0;
    for (const g of this.groups) {
      g.held += dt;
      const want = this.wants(g, v);
      g.free = want ? 0 : g.free + dt;
      // goes at once, comes back only when the way has been clear for a while: nothing blinks while people walk by
      if (want !== g.gone && (snap || (want ? g.held > 0.3 : g.free > BACK))) { g.gone = want; g.held = 0; }
      const goal = g.gone ? 1 : 0;
      if (g.k !== goal) g.k = snap ? goal : goal > g.k ? Math.min(1, g.k + dt / FADE) : Math.max(0, g.k - dt / (FADE * 1.3));
      if (g.k <= 0) continue;
      const k = g.k * g.k * (3 - 2 * g.k);
      for (const b of g.boxes) {
        if (n >= SLOTS) break;
        const o = n * 4;
        AT[o] = b.x; AT[o + 1] = b.z; AT[o + 2] = b.c; AT[o + 3] = b.s;
        SIZE[o] = b.hx + 0.015; SIZE[o + 1] = b.hz + 0.015; SIZE[o + 2] = k; SIZE[o + 3] = b.body ?? -0.3;
        KEEP[n * 2] = b.above ?? (b.onRug ? 0.04 : b.onFloor ? 0.02 : -1);
        n++;
      }
    }
    KEEP[1] = n;
  }
  isGone(id: string): boolean {
    return this.boxes.some((b) => b.id === id && b.group.gone);
  }
  /** Names of what is out of the way now, for checks. */
  gone(): string[] {
    return this.groups.filter((g) => g.gone).flatMap((g) => g.boxes.map((b) => b.id));
  }
  list(): { id: string; room: RoomId | null; box: number[]; top: number; group: number; walls: number }[] {
    return this.boxes.map((b) => ({
      id: b.id, room: b.room, box: [b.x, b.z, b.hx * 2, b.hz * 2, b.ry].map((q) => +q.toFixed(2)), top: +b.top.toFixed(2),
      group: this.groups.indexOf(b.group), walls: b.walls.length,
    }));
  }
}

export interface ClearView {
  cam: THREE.Vector3;
  target: THREE.Vector3;
  /** Looking at the whole house: everything stays. */
  whole: boolean;
  room: RoomId | null;
  /** Floor of that room. */
  rects: readonly Rect[];
  people: readonly Seen[];
  /** Everybody, the cat too: what they sit on stays. */
  users: readonly { x: number; z: number }[];
  /** What someone stands or sits in front of and works with: stays too, unless it hides a face or is as tall as a wardrobe. */
  using: readonly { x: number; z: number }[];
}

/** Floor rectangles of a room, with the open space next to it. */
const RECTS = new Map<string, readonly Rect[]>();
for (const r of HOME_ROOMS) RECTS.set(r.id, HOME_ROOMS.filter((q) => space(q.id) === space(r.id)).flatMap((q) => q.rects));
export const roomRects = (r: RoomId | null): readonly Rect[] => (r ? RECTS.get(r)! : []);
