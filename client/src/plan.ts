/* ------------------------------------------------------------------ */
/* The floor plan of the home, in world units.                         */
/*                                                                     */
/* A standing adult is 1.41 units tall. x runs west to east, z runs    */
/* north (balcony, windows) to south (front door); the origin is the   */
/* middle of the house. The arrangement of the rooms follows 小鼠's   */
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

/* ---- windows, and everything that can be opened by hand ---- */

/** Windows on the outer walls: middle along the wall, size of the hole, height of its lower edge. */
export interface WindowPlan {
  id: string; label: string; wall: string; at: number; w: number; h: number; y: number;
  curtain?: "sky" | "blush";
  /** Nobody gets near it (behind the toilets): it stays shut. */
  fixed?: boolean;
}
export const WINDOWS: readonly WindowPlan[] = [
  { id: "wardrobe", label: "衣帽間窗戶", wall: "west", at: 1.4, w: 1.1, h: 0.86, y: 0.98 },
  { id: "bath", label: "衛浴窗戶", wall: "west", at: 7.4, w: 1.5, h: 0.72, y: 1.14, fixed: true },
  { id: "leisure", label: "休閒室窗戶", wall: "north-east", at: 10.65, w: 2, h: 0.92, y: 1, curtain: "sky" },
  { id: "guest", label: "客房窗戶", wall: "east", at: 3.35, w: 1.7, h: 0.95, y: 0.98, curtain: "blush" },
  { id: "guest-bath", label: "客廁窗戶", wall: "east", at: 8.6, w: 1.3, h: 0.72, y: 1.14 },
  { id: "kitchen", label: "廚房窗戶", wall: "south", at: 0.7, w: 2.2, h: 0.9, y: 0.98 },
];

/** A door or window somebody can open by hand. `key` is the place in front of it, `back` the same from its other side. */
export interface HomeOpening {
  id: string;
  kind: "door" | "window";
  label: string;
  /** Middle of it on the floor. */
  x: number;
  z: number;
  key: `door:${string}` | `window:${string}`;
  back?: `door:${string}`;
  action: "pushDoor" | "slideDoor" | "openWindow";
  /** Also opens by itself for whoever walks through. */
  self: boolean;
}
/** Where one stands for it, and where the hand goes (world numbers). */
export interface OpeningPlace {
  x: number; y: number; z: number; facing: number; pose: "stand" | "tuck"; approach: Point; hand: [number, number, number];
}
const DOOR_LABEL: Record<string, string> = {
  "front-door": "正門", "balcony-master": "陽台推門", "balcony-living": "陽台推門", "master-door": "主人房門", "bath-door": "浴室門",
  "kitchen-slider": "廚房推拉門", "guest-door": "客房門", "leisure-door": "休閒室門", "guest-bath-door": "客廁門",
};
const GRIP_H: Record<DoorKind, number> = { hinged: 0.8, front: 0.86, slider: 0.92, "glass-slider": 0.95, open: 0 };

function openingTable(): { list: HomeOpening[]; places: Record<string, OpeningPlace> } {
  const list: HomeOpening[] = [];
  const places: Record<string, OpeningPlace> = {};
  for (const w of WALLS) {
    /** Along the wall and across it to the floor plan. */
    const at = (u: number, v: number): Point => (w.axis === "x" ? [u, w.at + v] : [w.at + v, u]);
    /** In front of the point u of this wall, on its side s, d away. */
    const before = (u: number, handU: number, s: 1 | -1, d: number, h: number, reach: number): OpeningPlace => {
      const [x, z] = at(u, s * d);
      const [hx, hz] = at(handU, s * reach);
      return { x, y: 0, z, facing: w.axis === "x" ? (s > 0 ? Math.PI : 0) : s > 0 ? -Math.PI / 2 : Math.PI / 2, pose: "stand", approach: [x, z], hand: [hx, h, hz] };
    };
    for (const o of w.openings) {
      if (o.kind === "open") continue;
      const mid = (o.from + o.to) / 2;
      const swings = o.kind === "hinged" || o.kind === "front";
      // hinged: the knob is on the lock side; sliding: the handle of the pane that moves
      const lock = o.hinge === "to" ? o.from + 0.14 : o.to - 0.14;
      const handle = swings ? lock : o.kind === "slider" ? o.from + 0.05 : mid - 0.07;
      const u = swings ? lock + (o.hinge === "to" ? 0.12 : -0.12) : handle + 0.1;
      const key = `door:${o.id}` as const, back = `door:${o.id}|b` as const;
      const outside = o.kind === "front";
      const [x, z] = at(mid, 0);
      list.push({
        id: o.id, kind: "door", label: DOOR_LABEL[o.id] ?? "門", x, z, key, ...(outside ? {} : { back }),
        action: swings ? "pushDoor" : "slideDoor", self: true,
      });
      const first: 1 | -1 = outside ? -1 : 1;
      places[key] = before(u, handle, first, 0.5, GRIP_H[o.kind], 0.09);
      if (!outside) places[back] = before(u, handle, -first as 1 | -1, 0.5, GRIP_H[o.kind], 0.09);
    }
    for (const q of WINDOWS) {
      if (q.wall !== w.id || q.fixed) continue;
      const s = -(w.outward ?? 1) as 1 | -1;
      const key = `window:${q.id}` as const;
      const [x, z] = at(q.at, 0);
      list.push({ id: q.id, kind: "window", label: q.label, x, z, key, action: "openWindow", self: false });
      const h = q.y + 0.2;
      places[key] = before(q.at, q.at + 0.04, s, 0.42, h, 0.05);
    }
  }
  // furniture stands under two of them: they lean over the low cabinet, and kneel on the window seat
  const leisure = places["window:leisure"]!;
  leisure.z = N + 0.7;
  leisure.approach = [leisure.x, N + 0.78];
  const guest = places["window:guest"]!;
  guest.x = E - 0.44; guest.y = 0.4; guest.pose = "tuck"; guest.approach = [15.5, guest.z];
  return { list, places };
}
const TABLE = openingTable();
export const OPENINGS: readonly HomeOpening[] = TABLE.list;
export const OPENING_PLACES: Readonly<Record<string, OpeningPlace>> = TABLE.places;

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
