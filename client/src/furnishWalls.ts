import * as THREE from "three";
import { C, piece, type ColorName, type Piece } from "./parts/shared/kit";
import { HOME_ROOMS, WALL_T, WALLS, type RoomId } from "./plan";

/* ------------------------------------------------------------------ */
/* The lower part of the walls: white panels in the living rooms,      */
/* green tiles where it gets wet (the look of buildWallPanelling and   */
/* buildTilePanel of the parts, with a tenth of the triangles). They   */
/* reach just under the cap of a wall that is lowered to 1.0. The      */
/* paint above them is the wall itself (shell.ts).                     */
/* ------------------------------------------------------------------ */

export const PANEL_H = 0.92;
/** The frame of a door covers this much of the wall beside the opening. */
const CASING = 0.05;
const T = WALL_T / 2;

const TILED: ReadonlySet<RoomId> = new Set<RoomId>(["masterBath", "guestBath"]);
/** Stretches that are hidden behind built-in furniture, or that nobody ever sees from inside. */
const SKIP: readonly [room: RoomId, wall: string, from: number, to: number][] = [
  ["masterBath", "suite-living", 3.3, 5.05], // behind the shower
  ["masterBath", "wardrobe-bath", -7.1, -4.5],
  ["kitchen", "suite-living", 1.8, 6.65], // the worktop and the fridge
  ["kitchen", "living-kitchen", -4.5, -2.2],
];

export interface WallFace { room: RoomId; wall: string; make: () => Piece; x: number; z: number; ry: number }

type V3 = [number, number, number];
/** Coloured quads on a wall that looks along +z. */
class Quads {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  /** Corners from lower left, counter-clockwise as seen from the front. */
  add(a: V3, b: V3, c: V3, d: V3, [nx, ny, nz]: V3, colour: THREE.Color): void {
    const len = Math.hypot(nx, ny, nz);
    for (const v of [a, b, c, a, c, d]) {
      this.pos.push(...v);
      this.nor.push(nx / len, ny / len, nz / len);
      this.col.push(colour.r, colour.g, colour.b);
    }
  }
  flat(x0: number, y0: number, x1: number, y1: number, z: number, colour: THREE.Color): void {
    this.add([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], colour);
  }
  /** Raised field with a soft slope of width s all round. */
  raised(x0: number, y0: number, x1: number, y1: number, z: number, h: number, s: number, colour: THREE.Color): void {
    const [X0, Y0, X1, Y1, Z] = [x0 + s, y0 + s, x1 - s, y1 - s, z + h];
    this.flat(X0, Y0, X1, Y1, Z, colour);
    this.add([x0, y0, z], [x1, y0, z], [X1, Y0, Z], [X0, Y0, Z], [0, -1, 1], colour);
    this.add([x1, y0, z], [x1, y1, z], [X1, Y1, Z], [X1, Y0, Z], [1, 0, 1], colour);
    this.add([x1, y1, z], [x0, y1, z], [X0, Y1, Z], [X1, Y1, Z], [0, 1, 1], colour);
    this.add([x0, y1, z], [x0, y0, z], [X0, Y0, Z], [X0, Y1, Z], [-1, 0, 1], colour);
  }
  /** A strip along the wall, z deep, its front edges broken by r. */
  bar(x0: number, x1: number, y0: number, y1: number, z: number, r: number, colour: THREE.Color): void {
    this.flat(x0, y0 + (y0 ? r : 0), x1, y1 - r, z, colour);
    this.add([x0, y1 - r, z], [x1, y1 - r, z], [x1, y1, z - r], [x0, y1, z - r], [0, 1, 1], colour);
    this.add([x0, y1, z - r], [x1, y1, z - r], [x1, y1, 0], [x0, y1, 0], [0, 1, 0], colour);
    if (y0) {
      this.add([x0, y0, z - r], [x1, y0, z - r], [x1, y0 + r, z], [x0, y0 + r, z], [0, -1, 1], colour);
      this.add([x0, y0, 0], [x1, y0, 0], [x1, y0, z - r], [x0, y0, z - r], [0, -1, 0], colour);
    }
    this.add([x0, y0, 0], [x0, y0, z], [x0, y1 - r, z], [x0, y1, 0], [-1, 0, 0], colour);
    this.add([x1, y0, z], [x1, y0, 0], [x1, y1, 0], [x1, y1 - r, z], [1, 0, 0], colour);
  }
  mesh(roughness: number): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0 }));
    m.receiveShadow = true;
    return m;
  }
}
const tone = (name: ColorName, light = 1) => new THREE.Color(C[name]).multiplyScalar(light);
const cover = (meshes: THREE.Mesh[]): Piece => {
  const g = new THREE.Group();
  g.add(...meshes);
  return piece("wall-cover", g, { footprint: [0, 0], height: PANEL_H, anchors: [], mount: "wall" });
};

function panels(len: number): Piece {
  const q = new Quads(), white = tone("cream"), back = tone("cream", 0.95), a = -len / 2, b = len / 2;
  q.flat(a, 0, b, PANEL_H, 0.012, back);
  const n = Math.max(1, Math.round(len / 0.95)), s = len / n;
  for (let i = 0; i < n; i++) q.raised(a + i * s + 0.075, 0.2, a + (i + 1) * s - 0.075, PANEL_H - 0.13, 0.012, 0.02, 0.028, white);
  q.bar(a, b, 0, 0.11, 0.045, 0.014, white);
  q.bar(a, b, PANEL_H - 0.045, PANEL_H, 0.06, 0.016, white);
  return cover([q.mesh(0.7)]);
}

const TILE_W = 0.13, TILE_H = 0.26, JOINT = 0.007;
function tiles(len: number): Piece {
  const q = new Quads(), white = tone("porcelain"), sage = tone("sage"), own = new THREE.Color();
  const a = -len / 2, b = len / 2, y0 = 0.08, y1 = PANEL_H - 0.045;
  q.flat(a, 0, b, PANEL_H, 0.01, white);
  const cols = Math.max(1, Math.round(len / TILE_W)), rows = Math.round((y1 - y0) / TILE_H), w = len / cols, h = (y1 - y0) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const wave = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; // no two tiles have quite the same glaze
    q.flat(a + i * w + JOINT, y0 + j * h + JOINT, a + (i + 1) * w - JOINT, y0 + (j + 1) * h - JOINT, 0.0145, own.copy(sage).multiplyScalar(0.95 + (wave - Math.floor(wave)) * 0.1));
  }
  q.bar(a, b, 0, 0.075, 0.03, 0.01, white);
  q.bar(a, b, y1, PANEL_H, 0.042, 0.014, sage);
  return cover([q.mesh(0.3)]);
}

/** One face per stretch of wall and room; openings and hidden stretches are left out. */
export function wallFaces(): WallFace[] {
  const out: WallFace[] = [];
  for (const w of WALLS) {
    if (w.kind !== "solid") continue;
    for (const room of HOME_ROOMS) {
      if (room.id === "balcony") continue;
      for (const [x1, z1, x2, z2] of room.rects) {
        const [near, far, a, b] = w.axis === "x" ? [z1, z2, x1, x2] : [x1, x2, z1, z2];
        const look = w.at === near ? 1 : w.at === far ? -1 : 0; // which way this face of the wall looks
        const from = Math.max(a, w.from) + T, to = Math.min(b, w.to) - T;
        if (!look || to - from < 0.2) continue;
        const cuts: [number, number][] = w.openings.map((o) => [o.from - CASING, o.to + CASING]);
        // where another wall meets this one, the stretches of the wall sink one by one: the panels must do so too
        for (const q of WALLS) if (q.axis !== w.axis && q.kind !== "rail" && q.at > from && q.at < to && w.at >= q.from - 0.01 && w.at <= q.to + 0.01) cuts.push([q.at, q.at]);
        for (const [r, id, c, d] of SKIP) if (r === room.id && id === w.id) cuts.push([c, d]);
        cuts.sort((p, q) => p[0] - q[0]);
        let u = from;
        for (const [c, d] of [...cuts, [to, to] as const]) {
          const end = Math.min(c, to);
          if (end - u > 0.1) {
            const len = end - u, mid = (u + end) / 2, at = w.at + look * T;
            const tiled = TILED.has(room.id);
            out.push({
              room: room.id, wall: w.id, ry: w.axis === "x" ? (look > 0 ? 0 : Math.PI) : look * (Math.PI / 2),
              x: w.axis === "x" ? mid : at, z: w.axis === "x" ? at : mid,
              make: () => (tiled ? tiles(len) : panels(len)),
            });
          }
          u = Math.max(u, d);
        }
      }
    }
  }
  return out;
}

/** Which of the three merged meshes a wall belongs to, so that far ones need not be drawn. */
export const wingOf = (room: RoomId): string =>
  room === "master" || room === "wardrobe" || room === "masterBath" ? "west" : room === "leisure" || room === "guest" || room === "guestBath" ? "east" : "middle";
