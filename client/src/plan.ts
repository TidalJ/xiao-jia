/* ------------------------------------------------------------------ */
/* The floor plan of the home, in world units.                         */
/*                                                                     */
/* A standing adult is 1.41 units tall. x runs west to east, z runs    */
/* north (balcony, windows) to south (front door); the origin is the   */
/* middle of the house. The arrangement of the rooms follows 小鼠的   */
/* plan; the rooms are larger and the furniture keeps its own size, so */
/* the difference is free floor. Everything that needs a measurement   */
/* (walls, floors, walking, furniture, camera) reads it from here.     */
/* ------------------------------------------------------------------ */

export type Point = [number, number];
/** [x1, z1, x2, z2] with x1 < x2 and z1 < z2. */
export type Rect = readonly [number, number, number, number];

export type RoomId =
  | "balcony" | "master" | "wardrobe" | "masterBath" | "livingRoom"
  | "kitchen" | "hall" | "leisure" | "guest" | "guestBath";

export interface Room {
  id: RoomId;
  label: string;
  rects: readonly Rect[];
  floor: "wood" | "tile" | "deck";
}

/* The lines the rooms share. */
const W = -16.5; // west wall
const E = 16.5; // east wall
const A = -4.5; // suite | living, kitchen
const B = 6; // living | east rooms
const H = 4.4; // kitchen | hall (open, no wall)
const G = 8; // hall | guest bath
const RAIL = -12.2; // balcony railing
const N = -8.8; // glass front
const S = 11.5; // south wall
const ML = -0.6; // master | wardrobe
const MB = 3.4; // wardrobe | bath
const LG = -1.2; // leisure | guest
const LK = 1.8; // living | kitchen
const GB = 5.2; // guest | guest bath

export const HOME = { x1: W, z1: RAIL, x2: E, z2: S, north: N } as const;
export const WALL_T = 0.16;

export const HOME_ROOMS: readonly Room[] = [
  { id: "master", label: "主人房", rects: [[W, N, A, ML]], floor: "wood" },
  { id: "wardrobe", label: "衣帽間", rects: [[W, ML, A, MB]], floor: "wood" },
  { id: "masterBath", label: "主臥衛浴", rects: [[W, MB, A, S]], floor: "tile" },
  { id: "livingRoom", label: "客廳", rects: [[A, N, B, LK]], floor: "wood" },
  { id: "kitchen", label: "廚房", rects: [[A, LK, H, S]], floor: "tile" },
  { id: "hall", label: "玄關", rects: [[H, LK, B, GB], [H, GB, G, S]], floor: "tile" },
  { id: "leisure", label: "休閒室", rects: [[B, N, E, LG]], floor: "wood" },
  { id: "guest", label: "客房", rects: [[B, LG, E, GB]], floor: "wood" },
  { id: "guestBath", label: "客廁", rects: [[G, GB, E, S]], floor: "tile" },
  { id: "balcony", label: "陽台", rects: [[W, RAIL, B, N]], floor: "deck" },
];

export const ROOM_LABEL = Object.fromEntries(HOME_ROOMS.map((r) => [r.id, r.label])) as Record<RoomId, string>;

/** Which room a floor position is in; null outside the home. */
export function roomAt(x: number, z: number): RoomId | null {
  for (const room of HOME_ROOMS) {
    for (const [x1, z1, x2, z2] of room.rects) if (x >= x1 && x <= x2 && z >= z1 && z <= z2) return room.id;
  }
  return null;
}
/** Middle of a room's (largest) rectangle and its size. */
export function roomBox(id: RoomId): { x: number; z: number; w: number; d: number } {
  const room = HOME_ROOMS.find((r) => r.id === id)!;
  const [x1, z1, x2, z2] = room.rects[room.rects.length - 1]!;
  return { x: (x1 + x2) / 2, z: (z1 + z2) / 2, w: x2 - x1, d: z2 - z1 };
}

/** What an opening holds. Doors swing or slide open as someone comes near. */
export type DoorKind = "hinged" | "slider" | "glass-slider" | "open" | "front";
export interface Opening {
  id: string;
  /** Start and end along the wall's running axis. */
  from: number;
  to: number;
  kind: DoorKind;
  /** Hinged doors: at which end the hinge is, and which way it swings (+1 towards +x / +z). */
  hinge?: "from" | "to";
  swing?: 1 | -1;
  /** The label this door answers to when tapped, when it has one. */
  label?: string;
}
export interface WallLine {
  id: string;
  /** "x": runs along x at a fixed z. "z": runs along z at a fixed x. */
  axis: "x" | "z";
  at: number;
  from: number;
  to: number;
  kind: "solid" | "glass" | "rail";
  /** Outer walls: the direction that points out of the house. */
  outward?: 1 | -1;
  openings: readonly Opening[];
}

export const WALLS: readonly WallLine[] = [
  // outer shell
  { id: "west", axis: "z", at: W, from: N, to: S, kind: "solid", outward: -1, openings: [] },
  { id: "east", axis: "z", at: E, from: N, to: S, kind: "solid", outward: 1, openings: [] },
  { id: "south", axis: "x", at: S, from: W, to: E, kind: "solid", outward: 1,
    openings: [{ id: "front-door", from: 5.1, to: 6.6, kind: "front", hinge: "from", swing: -1, label: "正門" }] },
  { id: "north-east", axis: "x", at: N, from: B, to: E, kind: "solid", outward: -1, openings: [] },
  { id: "north-glass", axis: "x", at: N, from: W, to: B, kind: "glass", outward: -1, openings: [
    { id: "balcony-master", from: -7.7, to: -5.5, kind: "glass-slider", label: "陽台推門" },
    { id: "balcony-living", from: 1.6, to: 4.4, kind: "glass-slider", label: "陽台推門" },
  ] },
  { id: "rail-north", axis: "x", at: RAIL, from: W, to: B, kind: "rail", outward: -1, openings: [] },
  { id: "rail-west", axis: "z", at: W, from: RAIL, to: N, kind: "rail", outward: -1, openings: [] },
  { id: "rail-east", axis: "z", at: B, from: RAIL, to: N, kind: "rail", outward: 1, openings: [] },
  // suite
  { id: "suite-living", axis: "z", at: A, from: N, to: S, kind: "solid",
    openings: [{ id: "master-door", from: -4.2, to: -2.8, kind: "hinged", hinge: "from", swing: -1 }] },
  { id: "master-wardrobe", axis: "x", at: ML, from: W, to: A, kind: "solid",
    openings: [{ id: "wardrobe-opening", from: -9.6, to: -7.8, kind: "open" }] },
  { id: "wardrobe-bath", axis: "x", at: MB, from: W, to: A, kind: "solid",
    openings: [{ id: "bath-door", from: -9.5, to: -7.9, kind: "slider" }] },
  // middle
  { id: "living-kitchen", axis: "x", at: LK, from: A, to: B, kind: "solid", openings: [
    { id: "kitchen-slider", from: -2.2, to: 1.8, kind: "glass-slider" },
    { id: "hall-passage", from: 4, to: 5.7, kind: "open" },
  ] },
  // east
  { id: "living-east", axis: "z", at: B, from: N, to: GB, kind: "solid",
    openings: [{ id: "guest-door", from: -0.4, to: 1, kind: "hinged", hinge: "to", swing: 1, label: "客房門" }] },
  { id: "leisure-guest", axis: "x", at: LG, from: B, to: E, kind: "solid",
    openings: [{ id: "leisure-door", from: 7.2, to: 8.7, kind: "hinged", hinge: "from", swing: -1 }] },
  { id: "guest-bath", axis: "x", at: GB, from: B, to: E, kind: "solid", openings: [] },
  { id: "hall-bath", axis: "z", at: G, from: GB, to: S, kind: "solid",
    openings: [{ id: "guest-bath-door", from: 7.2, to: 8.6, kind: "hinged", hinge: "from", swing: 1 }] },
];

/** Solid stretches of every wall as floor rectangles, openings left out. */
export function wallRects(): Rect[] {
  const out: Rect[] = [];
  const t = WALL_T / 2;
  for (const w of WALLS) {
    let from = w.from;
    const cuts = [...w.openings].sort((a, b) => a.from - b.from);
    for (const cut of [...cuts, { from: w.to, to: w.to }]) {
      if (cut.from > from) out.push(w.axis === "x" ? [from, w.at - t, cut.from, w.at + t] : [w.at - t, from, w.at + t, cut.from]);
      from = cut.to;
    }
  }
  return out;
}

/* ---- the saved robot vacuum position still uses the first plan's units ---- */
const OLD_X: Point[] = [[40, W], [480, A], [800, H], [850, B], [950, G], [1200, E]];
const OLD_Y: Point[] = [[22, RAIL], [78, N], [330, LG], [400, ML], [470, LK], [520, MB], [560, GB], [820, S]];
const bend = (table: Point[], v: number, a: 0 | 1, b: 0 | 1): number => {
  let i = 1;
  while (i < table.length - 1 && v > table[i]![a]) i++;
  const p = table[i - 1]!;
  const q = table[i]!;
  return p[b] + ((v - p[a]) / (q[a] - p[a])) * (q[b] - p[b]);
};
export const fromOldPlan = (x: number, y: number): Point => [bend(OLD_X, x, 0, 1), bend(OLD_Y, y, 0, 1)];
export const toOldPlan = (x: number, z: number): Point => [bend(OLD_X, x, 1, 0), bend(OLD_Y, z, 1, 0)];
