import type { NavGrid } from "./nav";
import type { Point } from "./plan";
import type { PlaceId, SpotId, Who } from "./sceneTypes";
import { ENTRY, isInPlace, isInTown, PLACE_ORIGIN, PLOT, PLACE_RECT, TOWN_BOUNDS, TOWN_DOORS, townAreaAt, townPath, type TownId } from "./town/plan";

/* ------------------------------------------------------------------ */
/* Going out and coming home. There is one 小團 and one 小鼠, and they   */
/* get everywhere on their own feet: to the door, through it, along the */
/* pavement, through the other door. This file knows the way; actors.ts */
/* walks it.                                                           */
/* ------------------------------------------------------------------ */

/** Whose floor: the home, one of the places, or the streets between them. */
export type AreaId = "home" | "town" | PlaceId;

/** A door on the way: from the corner `near` on one side to the corner `far` on the other. */
export interface Gate {
  id: TownId;
  near: number;
  far: number;
  /** The area behind it. */
  to: AreaId;
  /** The wall it is in, and on which side of it they come out (+1 = towards the street). */
  line: number;
  out: 1 | -1;
}
export interface Way { path: Point[]; gates: Gate[] }

/** Two who go together walk side by side, this far from the middle of the pavement. */
const LANE = 0.36;
export const laneOf = (who: Who): number => (who === "tuan" ? LANE : -LANE);
/** Walking pace out in the street. */
export const STREET_PACE = 2.1;

const wallOf = (id: TownId): number => (id === "home" ? 11.5 : PLACE_ORIGIN[id][1] + ENTRY[id].z);
/** In the doorway of this house, outside its wall. */
const inDoorway = (id: TownId, [x, z]: Point): boolean =>
  Math.abs(x - TOWN_DOORS[id].outside[0]) < 1.1 && z >= wallOf(id) - 0.05 && z < TOWN_DOORS[id].outside[1] + 0.15;
const IDS = Object.keys(TOWN_DOORS) as TownId[];

export const insideOf = (id: TownId, side = 0): Point => [TOWN_DOORS[id].inside[0] + side, TOWN_DOORS[id].inside[1]];
export const outsideOf = (id: TownId, side = 0): Point => [TOWN_DOORS[id].outside[0] + side, TOWN_DOORS[id].outside[1]];

/** The whole way from where somebody is into another area, up to the first free floor behind its door (into the street: up to
    the pavement). `route` finds the way over the floor of an area. */
export function wayInto(from: TownId | "town", at: Point, to: TownId | "town", side: number, route: (from: Point, to: Point) => Point[]): Way {
  const path: Point[] = [];
  const gates: Gate[] = [];
  let p = at;
  if (from !== "town") {
    const a = insideOf(from, side);
    path.push(...route(p, a));
    const end = path[path.length - 1];
    if (!end || Math.hypot(end[0] - a[0], end[1] - a[1]) > 0.02) path.push(a);
    p = outsideOf(from, side);
    path.push(p);
    gates.push({ id: from, near: path.length - 2, far: path.length - 1, to: "town", line: wallOf(from), out: 1 });
  } else {
    const door = IDS.find((id) => inDoorway(id, at));
    // turned round on the doorstep
    if (door === to) return { path: [insideOf(door, side)], gates: [{ id: door, near: -1, far: 0, to, line: wallOf(door), out: -1 }] };
    if (door) path.push((p = outsideOf(door, side)));
  }
  if (to === "town") return { path, gates };
  path.push(...townPath(p, outsideOf(to, side), side));
  path.push(insideOf(to, side));
  gates.push({ id: to, near: path.length - 2, far: path.length - 1, to, line: wallOf(to), out: -1 });
  return { path, gates };
}
/** What `far` counts for the walker: the stretches that no grid knows. */
export const gapsOf = (w: Way): number[] => w.gates.map((g) => g.far);

/** Places that no street leads to yet: the picture fades over instead. */
const AWAY = (Object.keys(PLACE_ORIGIN) as PlaceId[]).filter((id) => !isInTown(id));
export const inTheTown = (id: AreaId): id is TownId | "town" => id === "town" || isInTown(id);

/** Whose floor a point is. */
export const areaAt = (x: number, z: number): AreaId => {
  if (x > TOWN_BOUNDS[2] + 50) return AWAY.find((id) => isInPlace(id, x, z)) ?? "town";
  const id = townAreaAt(x, z);
  return id === "street" ? "town" : id;
};
/** Is a point over this area, or at most `margin` beside it? */
export function over(id: AreaId, x: number, z: number, margin = 0): boolean {
  if (id === "town") return true;
  if (!isInTown(id)) return isInPlace(id, x, z, margin);
  const [a, b, c, d] = id === "home" ? ([-16.5, -12.2, 16.5, 11.5] as const) : PLACE_RECT[id];
  return x > a - margin && x < c + margin && z > b - margin && z < d + margin;
}
export const inGarden = (x: number, z: number): boolean => x > PLOT[0] && x < PLOT[2] && z > PLOT[1] && z < PLOT[3];

/** Before they leave: shoes out of the cabinet, the bag off the rack. And the other way round when they are back. */
export const LEAVING: Record<Who, { spot: SpotId; action: "openDoor" | "pickUp"; seconds: number; carry?: "bag" }> = {
  tuan: { spot: "item:shoe-cabinet.use", action: "openDoor", seconds: 1.5 },
  shu: { spot: "item:coat-rack.use", action: "pickUp", seconds: 1.2, carry: "bag" },
};
export const BACK_HOME: Record<Who, { spot: SpotId; action: "openDoor" | "putDown"; seconds: number }> = {
  tuan: { spot: "item:shoe-cabinet.use", action: "openDoor", seconds: 1.3 },
  shu: { spot: "item:coat-rack.use", action: "putDown", seconds: 1 },
};
export type { NavGrid };
