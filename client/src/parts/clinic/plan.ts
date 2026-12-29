/* The clinic's floor plan as numbers. Units as in kit.ts, origin = centre of the whole place, +Z = street and camera.
   shell.ts builds walls, floors and doors from it, place.ts puts the pieces in, check.ts tests that everything can be reached. */
import type { ColorName } from "../shared/kit";

/** wall thickness; all wall lines below are centre lines */
export const WALL = 0.16;
export const PLACE_SIZE: [number, number] = [24, 21.6];
export const X = { west: -11.9, lobby: -4, ward: 4.6, east: 11.9 } as const;
export const Z = { back: -10.7, wc: -5.2, ward: -4.8, corridor: 1.3, front: 3.8, kerb: 6.3, laneA: 7.5, laneB: 9.6, edge: 10.8 } as const;
type P2 = [number, number];

export interface WallSeg { a: P2; b: P2; /** full = 2.2 high (back only), cut = 1.05, glass = low sill with a glass pane, 1.05 in all */ kind: "full" | "cut" | "glass" }
export const WALLS: WallSeg[] = [
  { a: [X.west, Z.back], b: [X.east, Z.back], kind: "full" },
  { a: [X.west, Z.back], b: [X.west, Z.front], kind: "cut" },
  { a: [X.east, Z.back], b: [X.east, Z.front], kind: "cut" },
  { a: [X.west, Z.front], b: [-9.5, Z.front], kind: "glass" },
  { a: [-6.5, Z.front], b: [X.east, Z.front], kind: "glass" },
  { a: [X.lobby, Z.back], b: [X.lobby, -6.6], kind: "cut" },
  { a: [X.lobby, -5.4], b: [X.lobby, -0.5], kind: "cut" },
  { a: [X.lobby, 0.8], b: [X.lobby, Z.corridor], kind: "cut" },
  { a: [X.ward, Z.back], b: [X.ward, Z.corridor], kind: "cut" },
  { a: [X.lobby, Z.ward], b: [3.1, Z.ward], kind: "cut" },
  { a: [4.3, Z.ward], b: [X.ward, Z.ward], kind: "cut" },
  { a: [X.lobby, Z.corridor], b: [2.9, Z.corridor], kind: "cut" },
  { a: [4.2, Z.corridor], b: [X.ward, Z.corridor], kind: "cut" },
  { a: [X.ward, Z.wc], b: [5.0, Z.wc], kind: "cut" },
  { a: [6.3, Z.wc], b: [X.east, Z.wc], kind: "cut" },
];

/** inner doors: opening between p and q on a wall line; the leaf slides along the wall, over the wall piece on the side named by `slide` */
export interface DoorSpec { id: string; label: string; p: P2; q: P2; slide: "p" | "q"; /** side of the wall the leaf and the sign face are on */ face: "+x" | "-x" | "+z" | "-z" }
export const DOORS: DoorSpec[] = [
  { id: "consult", label: "問診房", p: [X.lobby, -6.6], q: [X.lobby, -5.4], slide: "q", face: "-x" },
  { id: "ward", label: "病床房", p: [X.lobby, -0.5], q: [X.lobby, 0.8], slide: "p", face: "-x" },
  { id: "consult-ward", label: "病床房", p: [3.1, Z.ward], q: [4.3, Z.ward], slide: "p", face: "+z" },
  { id: "ward-corridor", label: "病床房", p: [2.9, Z.corridor], q: [4.2, Z.corridor], slide: "p", face: "+z" },
  { id: "wc", label: "廁所", p: [5.0, Z.wc], q: [6.3, Z.wc], slide: "q", face: "+z" },
];
/** the glass entrance (waiting.ts buildEntrance) stands here, in the gap of the front wall */
export const ENTRANCE: P2 = [-8, Z.front];

export interface RoomSpec { id: string; label: string; x: P2; z: P2; floor: ColorName; accent: ColorName }
export const ROOMS: RoomSpec[] = [
  { id: "lobby", label: "候診區", x: [X.west, X.lobby], z: [Z.back, Z.front], floor: "sand", accent: "sage" },
  { id: "consult", label: "問診房", x: [X.lobby, X.ward], z: [Z.back, Z.ward], floor: "linen", accent: "sky" },
  { id: "ward", label: "病床房", x: [X.lobby, X.ward], z: [Z.ward, Z.corridor], floor: "linen", accent: "sky" },
  { id: "corridor", label: "走廊", x: [X.lobby, X.ward], z: [Z.corridor, Z.front], floor: "sand", accent: "sage" },
  { id: "wc", label: "廁所", x: [X.ward, X.east], z: [Z.back, Z.wc], floor: "porcelain", accent: "sky" },
  { id: "rest", label: "飲水休息區", x: [X.ward, X.east], z: [Z.wc, Z.front], floor: "sand", accent: "butter" },
];
