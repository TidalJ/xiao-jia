import type { Point, Rect } from "../plan";
import type { PlaceId } from "../sceneTypes";

/* ------------------------------------------------------------------ */
/* The map of the town as numbers, nothing else: where every place      */
/* stands, the streets between them, the doors, and the way from one    */
/* door to another. The home is at the origin and faces south like      */
/* everything here, so all doors open onto a pavement on their south    */
/* side.                                                               */
/*                                                                     */
/*                  garden                                             */
/*   beach   park   HOME   market   pool          first street         */
/*   cars    tcm    it  |  clinic   gym    baby   second street        */
/*           estate clothing | jewelry hospital   third street         */
/*                      | = the alley straight across from the home    */
/* ------------------------------------------------------------------ */

/** The places in the streets: one walks there. To all others the picture still fades over (`isInTown`). */
export type TownPlace = "it" | "clinic" | "market" | "pool" | "gym" | "travel" | "play" | "tcm" | "clothing" | "jewelry" | "estate" | "hospital"
  | "babyshop" | "carshop" | "garden";
export type TownId = TownPlace | "home";

/** Where a place stands in the world; the home is at the origin. */
export const PLACE_ORIGIN: Record<PlaceId, readonly [number, number]> = {
  market: [34.6, 7], pool: [56.8, 8.4], play: [-34.2, 6.8], travel: [-56.6, 6.3],
  it: [-5, 32], clinic: [19.8, 34.8], tcm: [-23.8, 32.7], gym: [40.1, 31.8],
  clothing: [-2.7, 53.8], jewelry: [14.4, 53.8], estate: [-21.3, 53.2], hospital: [33.1, 53.2],
  babyshop: [64, 32.6], carshop: [-55, 31.4], garden: [6, -30],
  // not in the town yet: each on an island of its own
  mountain: [1500, 0], onsen: [1600, 0], oldtown: [1700, 0], city: [1800, 0], farm: [1900, 0], island: [2000, 0],
  upstairs: [2300, 0],
};

/** Heights: floors are at 0, the pavement a hair below, the road below that, the grass lowest. */
export const PAVE_Y = -0.02;
export const ROAD_Y = -0.09;
export const GRASS_Y = -0.16;

/** The plot of the home inside its hedge. */
export const PLOT: Rect = [-23, -20.2, 23, 16.3];
/** Middle of the front door, the garden gate and the alley across the street. */
export const ALLEY_X = 5.85;

export interface Street {
  id: string;
  /** "x": runs east-west, the numbers go across it (z). "z": runs north-south (x). */
  axis: "x" | "z";
  from: number; to: number;
  /** Pavement on the low side, road, pavement on the high side: a to b, b to c, c to d. */
  a: number; b: number; c: number; d: number;
  /** Where people walk on the low side. */
  walk: number;
}
export const STREETS: readonly Street[] = [
  { id: "first", axis: "x", from: -72, to: 74, a: 16.5, b: 18.7, c: 21.8, d: 23.5, walk: 17.45 },
  { id: "second", axis: "x", from: -68, to: 72, a: 38.72, b: 41.1, c: 45.6, d: 47.4, walk: 40.12 },
  { id: "third", axis: "x", from: -44, to: 56, a: 58.6, b: 60.8, c: 64, d: 65.4, walk: 59.55 },
  { id: "west", axis: "z", from: 23.5, to: 58.6, a: -40.2, b: -38.8, c: -35.7, d: -34.3, walk: -34.95 },
  { id: "east", axis: "z", from: 23.5, to: 58.6, a: 48.6, b: 50, c: 53.1, d: 54.5, walk: 49.3 },
];
/** The paved way through the houses, from the first street to the third. */
export const ALLEY: Rect = [ALLEY_X - 1.15, 23.5, ALLEY_X + 1.15, 58.6];
/** Zebra crossings: floor rectangles across a road. */
export const CROSSINGS: readonly Rect[] = [
  [ALLEY_X - 1.1, 18.7, ALLEY_X + 1.1, 21.8], [ALLEY_X - 1.1, 41.1, ALLEY_X + 1.1, 45.6],
  [-38.8, 39.1, -35.7, 41.1], [50, 39.1, 53.1, 41.1],
];
/** All there is to walk on, the garden of the home and the gaps between the houses included. */
export const TOWN_BOUNDS: Rect = [-70, -37, 72, 66];

export interface TownDoor {
  id: TownId;
  label: string;
  /** On the pavement side of the door, free on both sides. */
  outside: Point;
  inside: Point;
  /** Heading when walking in. */
  facing: number;
}
/** Door of a place in its own axes: middle of it, free width, line of the front wall, first free floor inside and outside. */
export interface Entry { x: number; w: number; z: number; in: number; out: number; label: string; /** no building around it: a gate */ open?: boolean }
export const ENTRY: Record<TownPlace, Entry> = {
  it: { x: 1.2, w: 1.9, z: 6.1, in: 5.2, out: 7, label: "IT公司" },
  clinic: { x: -8, w: 3, z: 3.8, in: 2.8, out: 4.7, label: "診所" },
  market: { x: 1.4, w: 2.4, z: 7.6, in: 6.6, out: 8.7, label: "超市" },
  pool: { x: 0, w: 1.8, z: 7.76, in: 6.3, out: 8.6, label: "游泳池" },
  gym: { x: -1, w: 2.2, z: 6.5, in: 5.4, out: 7.3, label: "健身房" },
  tcm: { x: -3.9, w: 1.4, z: 5.6, in: 4.6, out: 6.4, label: "中醫院" },
  travel: { x: 2.6, w: 1.8, z: 9.25, in: 8.3, out: 10.6, label: "海邊", open: true },
  play: { x: 0, w: 1.95, z: 8.75, in: 7.7, out: 10.1, label: "公園", open: true },
  clothing: { x: 0, w: 2.2, z: 4.65, in: 3.6, out: 5.3, label: "衣服店" },
  jewelry: { x: 0, w: 2.2, z: 4.65, in: 3.6, out: 5.3, label: "首飾店" },
  estate: { x: 0, w: 2, z: 4.9, in: 4.45, out: 5.8, label: "地產商" },
  hospital: { x: -7.8, w: 1.5, z: 4.9, in: 3.9, out: 5.8, label: "醫院" },
  babyshop: { x: 0, w: 2, z: 4.7, in: 3.9, out: 5.4, label: "母嬰店" },
  carshop: { x: 0, w: 2.4, z: 6.5, in: 5.7, out: 7.3, label: "車行" },
  garden: { x: 2.9, w: 1.7, z: 6.5, in: 5.6, out: 7.4, label: "後花園", open: true },
};
export const PLACES = Object.keys(ENTRY) as TownPlace[];
export const isInTown = (id: string): id is TownId => id === "home" || id in ENTRY;
/** The house or the plot of a place in its own axes, up to its front wall. */
export const FOOT: Record<TownPlace, Rect> = {
  it: [-9, -6.2, 9, 6.2], clinic: [-12, -10.8, 12, 3.9], market: [-10.4, -7.85, 10.4, 7.72], pool: [-10, -8, 10, 7.95], gym: [-6.8, -6.6, 6.8, 6.6],
  tcm: [-8.25, -5.75, 8.25, 5.75], travel: [-9, -10, 9, 9.9], play: [-10, -9.5, 10, 9.4], clothing: [-6.6, -4.7, 6.6, 4.7], jewelry: [-6.6, -4.7, 6.6, 4.7],
  estate: [-10.5, -5, 10.5, 5], hospital: [-10.5, -5, 10.5, 5],
  babyshop: [-6.7, -4.75, 6.7, 4.75], carshop: [-9.6, -6.6, 9.6, 6.6], garden: [-9.4, -6.7, 9.4, 6.6],
};
const HOUSE: Rect = [-16.6, -12.3, 16.6, 11.6];
const FRONT = { x: ALLEY_X, z: 11.5, w: 1.5 };

export const TOWN_DOORS: Record<TownId, TownDoor> = Object.fromEntries([
  ["home", { id: "home", label: "家", outside: [FRONT.x, 12.5], inside: [FRONT.x, 10.6], facing: Math.PI }],
  ...PLACES.map((id) => {
    const [ox, oz] = PLACE_ORIGIN[id], e = ENTRY[id];
    return [id, { id, label: e.label, outside: [ox + e.x, oz + e.out], inside: [ox + e.x, oz + e.in], facing: Math.PI }];
  }),
]) as Record<TownId, TownDoor>;

const inRect = (r: Rect, x: number, z: number, m = 0) => x >= r[0] - m && x <= r[2] + m && z >= r[1] - m && z <= r[3] + m;
/** The same in world numbers. */
export const PLACE_RECT: Record<TownPlace, Rect> = Object.fromEntries(PLACES.map((id) => {
  const [ox, oz] = PLACE_ORIGIN[id], [a, b, c, d] = FOOT[id];
  return [id, [ox + a, oz + b, ox + c, oz + d]];
})) as unknown as Record<TownPlace, Rect>;
/** Is somebody inside this place (up to its front door)? */
export const isInPlace = (id: PlaceId, x: number, z: number, margin = 0): boolean =>
  isInTown(id) ? inRect(PLACE_RECT[id as TownPlace], x, z, margin) : Math.abs(x - PLACE_ORIGIN[id][0]) < 50;
/** Whose floor this is; "street" for all that lies between the houses, the garden of the home included. */
export function townAreaAt(x: number, z: number): TownId | "street" {
  if (inRect([-16.5, -8.8, 16.5, 11.5], x, z) || inRect([-16.5, -12.2, 6, -8.8], x, z)) return "home";
  for (const id of PLACES) if (inRect(PLACE_RECT[id], x, z)) return id;
  return "street";
}

/** Height of what somebody in the street stands on. */
export function townFloorAt(x: number, z: number): number {
  for (const s of STREETS) {
    const across = s.axis === "x" ? z : x, along = s.axis === "x" ? x : z;
    if (across <= s.b || across >= s.c || along < s.from || along > s.to) continue;
    // up and down the lowered kerb in a few steps
    const k = Math.min(1, Math.min(across - s.b, s.c - across) / 0.3);
    return PAVE_Y + (ROAD_Y - PAVE_Y) * k;
  }
  return PAVE_Y;
}

/** Where a vehicle stands: at the kerb beside the door; at a place outside the town beside its way in. */
export function parkingOf(id: PlaceId | "home"): Point {
  if (id === "upstairs") return [PLACE_ORIGIN[id][0] + 6.5, PLACE_ORIGIN[id][1] + 10.8]; // in the street below its stairs
  if (id === "garden") return parkingOf("home");
  if (!isInTown(id)) return [PLACE_ORIGIN[id][0] + 5.6, PLACE_ORIGIN[id][1] + 5.4];
  const [x, z] = TOWN_DOORS[id].outside;
  return [x - 3.5, streetOf(z).b + 0.98];
}

/** What nobody walks through: the houses, open at their doors, and the hedge of the home. */
export function houseObstacles(): Rect[] {
  const out: Rect[] = [];
  /** `deep`: how far the way in is kept free. */
  const house = ([a, b, c, d]: Rect, x: number, w: number, deep: number) => {
    out.push([a, b, c, d - deep], [a, d - deep, x - w / 2, d], [x + w / 2, d - deep, c, d]);
  };
  house(HOUSE, FRONT.x, FRONT.w, 1.5);
  for (const id of PLACES) {
    const e = ENTRY[id], ox = PLACE_ORIGIN[id][0];
    house(PLACE_RECT[id], ox + e.x, e.w, FOOT[id][3] - e.in + 0.5);
  }
  const [x1, z1, x2, z2] = PLOT, gate = 1.25, back = TOWN_DOORS.garden.outside[0];
  out.push([x1, z1 - 0.36, back - gate, z1 + 0.36], [back + gate, z1 - 0.36, x2, z1 + 0.36]);
  out.push([x1 - 0.4, z1, x1 + 0.3, z2], [x2 - 0.3, z1, x2 + 0.4, z2], [x1, z2 - 0.12, FRONT.x - gate, z2 + 0.12], [FRONT.x + gate, z2 - 0.12, x2, z2 + 0.12]);
  return out;
}

/* ---- the way from door to door ---- */

const HOME_STREET = STREETS[0]!;
/** The pavement somebody at this point walks along. */
function streetOf(z: number): Street {
  let best = HOME_STREET, d = Infinity;
  for (const s of STREETS) {
    if (s.axis !== "x") continue;
    // a house belongs to the street south of it
    const q = z <= s.b ? s.b - z : (z - s.b) * 3;
    if (q < d) { d = q; best = s; }
  }
  return best;
}
const step = (list: Point[], p: Point) => {
  const q = list[list.length - 1];
  if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) list.push(p);
};
/** Round the home on its lawn, from the garden path to the gate in the hedge behind it: its corners. */
export const BACK_WAY: readonly Point[] = [
  [ALLEY_X, 13.6], [19.15, 13.6], [19.15, -18.7], [TOWN_DOORS.garden.outside[0], -18.7], TOWN_DOORS.garden.outside,
];
/** Which stretch of the way round the home a point is on; -1 = in front of the home or in a street. */
function backStretch([x, z]: Point): number {
  if (z > 14.2 || (x < ALLEY_X + 1.3 && z > 0)) return -1;
  return z > 12.6 ? 0 : z > -17.7 ? 1 : z > PLOT[1] + 0.9 && x > BACK_WAY[3]![0] + 0.6 ? 2 : 3;
}
/** The way from door to door, `from` left out and `to` included: along the streets, and round the home to the garden behind it. */
export function townPath(from: Point, to: Point, side = 0): Point[] {
  const i = backStretch(from), j = backStretch(to);
  if (i === j) return i < 0 ? streetPath(from, to, side) : [to];
  const back = BACK_WAY.map(([x, z], k): Point => [x + side, k < 2 ? z + side : k < 4 ? z - side : z]);
  if (i < 0) return [...streetPath(from, back[0]!, side), ...back.slice(1, j + 1), to];
  if (j < 0) return [...back.slice(0, i + 1).reverse(), ...streetPath(back[0]!, to, side)];
  return i < j ? [...back.slice(i + 1, j + 1), to] : [...back.slice(j + 1, i + 1).reverse(), to];
}
/** Corner points along the pavements, over the crossings and through the alley, `from` left out and `to` included. Both are points
    in the street (somebody on their way, or `outside` of a door). `side` shifts it: +0.4 and -0.4 for two who walk side by side. */
function streetPath(from: Point, to: Point, side: number): Point[] {
  const list: Point[] = [from];
  const [fx, fz] = from, [tx, tz] = to;
  const inAlley = Math.abs(fx - ALLEY_X) < 1.2 && fz > HOME_STREET.b - 0.1 && fz < ALLEY[3];
  const b = streetOf(tz), a = inAlley ? null : streetOf(fz);
  const x = ALLEY_X + side;
  if (a === b && Math.hypot(tx - fx, tz - fz) < 2.5) return [to];
  if (a !== b) {
    if (a) { step(list, [fx, a.walk + side]); step(list, [x, a.walk + side]); } else step(list, [x, fz]);
    step(list, [x, b.walk + side]);
  } else step(list, [fx, b.walk + side]);
  step(list, [tx, b.walk + side]);
  step(list, to);
  return list.slice(1);
}
/** Length of a way, for how long it takes. */
export function pathLength(from: Point, way: readonly Point[]): number {
  let l = 0, p = from;
  for (const q of way) { l += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; }
  return l;
}
