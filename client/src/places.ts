import * as THREE from "three";
import { measurePieces } from "./clearing";
import { NavGrid } from "./nav";
import { isOver } from "./once";
import { ROWS, type Ref } from "./placeActs";
import { buildClinicPlace } from "./placesClinic";
import { cutWide, joinStill } from "./placesJoin";
import { grips, nearest, nodes, WHO } from "./placesKit";
import { extras } from "./placesLive";
import { placeLamps } from "./placesNight";
import { Crowd, type CastMember, type Look } from "./placesPeople";
import { Rounds } from "./placesRounds";
import { visitors, type Drive, type Now, type RawPlace, type SpotLive } from "./placesTypes";
import { buildPlace as buildBeach } from "./parts/beach/place";
import { buildPlace as buildGym } from "./parts/gym/place";
import { buildPlace as buildMarket } from "./parts/market/place";
import { buildPlace as buildOffice } from "./parts/office/place";
import { buildBigTree, buildBush, buildFlowerBed, buildHedge, buildTree } from "./parts/park/nature";
import { buildPlace as buildPark } from "./parts/park/place";
import { buildPlace as buildPool } from "./parts/pool/place";
import { buildPlace as buildTcm } from "./parts/tcm/place";
import { buildClothingShop, buildJewelryShop } from "./parts/shops/place";
import { buildEstate } from "./parts/estate/place";
import { buildHospital } from "./parts/hospital/place";
import { buildBabyShop } from "./parts/babyshop/place";
import { DESTINATION_BUILDERS } from "./parts/travel/destinations";
import { buildCarshop } from "./parts/carshop/place";
import { buildGarden } from "./parts/garden/place";
import { buildUpstairs } from "./parts/upstairs/place";
import type { Anchor, Piece } from "./parts/shared/kit";
import type { Point, Rect } from "./plan";
import type { PlaceId, WorldSpot } from "./sceneTypes";
import { SKY } from "./stage";

export { PLACE_ACTS } from "./placeActs";
export { visitors, type Drive, type Now, type SpotLive } from "./placesTypes";

/* ------------------------------------------------------------------ */
/* The seven places outside. Each one comes finished from its part;    */
/* this file moves it to its own corner of the world, gives its spots  */
/* the game's names, adds the other people and keeps it moving. It is   */
/* put together in small steps, ahead of time when there is a hint.     */
/* ------------------------------------------------------------------ */

/** Something in a place that answers to a tap. */
export interface PlaceTap {
  label: string;
  /** World box to test the ray against. */
  box: THREE.Box3;
  /** The act that goes with it, when there is one. */
  step?: string;
}
export interface PlaceView {
  yawDeg?: number;
  /** 1 is the usual distance. */
  dist?: number;
  /** Down onto them, in degrees; flatter than usual shows faces under a roof. */
  pitchDeg?: number;
}
export interface PlaceBuild {
  id: PlaceId;
  /** Already moved to its own corner of the world, far from the home; every number below is in world units. */
  group: THREE.Group;
  bounds: Rect;
  obstacles: Rect[];
  /** Those of them that are walls: the view cuts them off when they stand in the way. */
  walls: Rect[];
  /** Keys without the place: "跑步機.tuan", "main.shu". */
  spots: Record<string, WorldSpot>;
  /** A good first view. */
  framing: { target: THREE.Vector3; dist: number; yawDeg: number; pitchDeg: number };
  update(dt: number, t: number, night: boolean): void;
  /** Extras by the same keys as `spots`. */
  live: Record<string, SpotLive>;
  /** Builds one of the other people; true when nobody is missing. Call it a few times behind a cover to avoid hitches later. */
  prepare(): boolean;
  /** What the couple does here now (a step of PLACE_ACTS, null = nothing): starts their machines, the swing, the shopping
      round. `now` skips the way there. Call it when they arrive; at the supermarket when they set out. */
  begin(step: string | null, now?: boolean): void;
  /** Not null while the place itself leads this person through `step`: use it instead of walking. `there` = they have reached the spot. */
  drive(who: "tuan" | "shu", step?: string, there?: boolean): Drive | null;
  /** What somebody who has arrived at `step` does at this moment, null = what the scene says. */
  now(who: "tuan" | "shu", step: string): Now | null;
  /** The single thing somebody is busy with inside that step, null = on the way or nothing scripted. */
  doing(who: "tuan" | "shu"): { step: string; id: string; t: number } | null;
  /** They have done to its end what they came for and only stand or sit there now. */
  done(who: "tuan" | "shu"): boolean;
  /** The best first view on somebody at a spot ("跑步機.tuan"), where the usual one from the front is not good enough. */
  view(key: string): PlaceView | null;
  taps: PlaceTap[];
  /** Tapped: opens, runs or closes it and returns the line to show. */
  tap(label: string): string;
  /** Height of the floor under a walking person, where it is not 0. */
  floorAt?: (x: number, z: number) => number;
  /** Tell it as soon as the two set out, not when they arrive. */
  early: boolean;
  dispose(): void;
}
/** Where a place stands in the world; the home is at the origin. */
export const PLACE_ORIGIN: Record<PlaceId, readonly [number, number]> = {
  it: [200, 0], clinic: [300, 0], market: [400, 0], pool: [500, 0], gym: [600, 0], travel: [700, 0], play: [800, 0], tcm: [900, 0], clothing: [1000, 0], jewelry: [1100, 0], estate: [1200, 0], hospital: [1300, 0], babyshop: [1400, 0],
  mountain: [1500, 0], onsen: [1600, 0], oldtown: [1700, 0], city: [1800, 0], farm: [1900, 0], island: [2000, 0], carshop: [2100, 0], garden: [2200, 0], upstairs: [2300, 0],
};

const SOURCE: Record<PlaceId, () => RawPlace> = {
  it: buildOffice,
  clinic: buildClinicPlace,
  tcm: buildTcm as () => RawPlace,
  market: buildMarket,
  pool: buildPool,
  gym: buildGym,
  travel: buildBeach,
  play: buildPark,
  clothing: buildClothingShop,
  jewelry: buildJewelryShop,
  estate: buildEstate,
  hospital: buildHospital,
  babyshop: buildBabyShop,
  mountain: DESTINATION_BUILDERS.mountain!,
  onsen: DESTINATION_BUILDERS.onsen!,
  oldtown: DESTINATION_BUILDERS.oldtown!,
  city: DESTINATION_BUILDERS.city!,
  farm: DESTINATION_BUILDERS.farm!,
  island: DESTINATION_BUILDERS.island!,
  carshop: buildCarshop,
  garden: buildGarden,
  upstairs: buildUpstairs,
};

/** Good sides to look from, where the view would not find them by itself (it only knows the two and what stands in front of them,
    not the doctor, the screens or the sea). Degrees, 0 = from the front. */
const LOOK: Partial<Record<PlaceId, Record<string, PlaceView>>> = {
  it: { main: { yawDeg: -112 }, meeting: { yawDeg: 12, dist: 1.1 }, coffee: { yawDeg: 38 }, snacks: { yawDeg: 38 }, water: { yawDeg: 34 } },
  clinic: { main: { yawDeg: 10 }, desk: { yawDeg: 48 }, consult: { yawDeg: -30, dist: 1.1 }, bp: { yawDeg: -38 }, inject: { yawDeg: -14 }, wait: { yawDeg: 44 }, water: { yawDeg: -38 }, wash: { yawDeg: 48 }, read: { yawDeg: -36 } },
  tcm: { main: { yawDeg: 24, dist: 1.15 }, wait: { yawDeg: 30 }, consult: { yawDeg: -26, dist: 1.05 }, herbs: { yawDeg: 22, dist: 1.1 }, treat: { yawDeg: 52 } },
  market: { main: { yawDeg: 36, dist: 1.15 }, "推車入場": { yawDeg: 36, dist: 1.15 }, "蔬菜水果": { yawDeg: 98 }, "肉零食": { yawDeg: 104 }, "收銀付錢": { yawDeg: 206, pitchDeg: 27 } },
  pool: { main: { yawDeg: 12 }, swim: { yawDeg: 74, dist: 1.1 }, entry: { yawDeg: 40 } },
  gym: { main: { yawDeg: 60 }, "啞鈴": { yawDeg: 60 }, "跑步機": { yawDeg: -32 }, rest: { yawDeg: -34 } },
  travel: { sea: { yawDeg: 170, dist: 1.15 }, stall: { yawDeg: -35 }, sandcastle: { yawDeg: -105, pitchDeg: 24 }, lighthouse: { yawDeg: -28, dist: 1.35 } },
  play: { main: { yawDeg: 150, pitchDeg: 26, dist: 1.1 }, swing: { yawDeg: -14, pitchDeg: 23, dist: 1.1 }, slide: { yawDeg: 40, pitchDeg: 16, dist: 1.15 }, snack: { yawDeg: 24 } },
};

/** What the two are busy with is never cleared out of the way, even when it covers their knees. */
const IN_USE: Partial<Record<PlaceId, readonly string[]>> = {
  clinic: ["clinic-nurse-station", "clinic-wash-counter", "clinic-reception-desk", "waiting-bench", "ward-bed", "patient-chair", "doctor-chair", "exam-couch"], market: ["snack-shelf-0", "market-checkout"], travel: ["sandcastle", "beach-stall"], play: ["snack-cart"],
};
/** Wide on top of a thin pole: how wide, and from which height. Only that part goes when it covers somebody. */
const CROWN: Record<string, readonly [number, number]> = {
  parasol: [2.7, 1.25], umbrella: [2.4, 1.25], palm: [4.4, 2.35], "planter-palm": [1.9, 0.9], "park-big-tree": [5.6, 1.8], "park-tree-tall": [2.4, 1.1], "park-tree-round": [2.8, 1.1], "park-tree-blossom": [2.8, 1.1],
  "street-tree": [2.2, 1.1],
};

/** First view: middle of it, distance (field of view 35 degrees, portrait phone). */
const VIEW: Record<PlaceId, { x: number; z: number; dist: number }> = {
  it: { x: 5.3, z: 2.4, dist: 14 },
  clinic: { x: 0.2, z: -2.4, dist: 14.5 },
  tcm: { x: 0, z: -0.6, dist: 16.5 },
  market: { x: -0.4, z: 2.2, dist: 15.5 },
  pool: { x: -4.1, z: -1.6, dist: 15 },
  gym: { x: 1.9, z: -3.6, dist: 13.5 },
  travel: { x: 0.1, z: -0.6, dist: 16.5 },
  play: { x: -3.5, z: -4.9, dist: 15 },
  clothing: { x: 0, z: -0.6, dist: 14.5 },
  jewelry: { x: 0, z: -0.6, dist: 14.5 },
  estate: { x: 0, z: -0.4, dist: 19.5 },
  hospital: { x: 0, z: -0.4, dist: 19.5 },
  babyshop: { x: 0, z: -0.6, dist: 14.5 },
  mountain: { x: 0, z: -0.8, dist: 17 }, onsen: { x: 0, z: -0.8, dist: 17 },
  oldtown: { x: 0, z: -0.8, dist: 17 }, city: { x: 0, z: -0.8, dist: 17 },
  farm: { x: 0, z: -0.8, dist: 17 }, island: { x: 0, z: -0.8, dist: 17 },
  carshop: { x: 0, z: -0.4, dist: 18 }, garden: { x: 0, z: -0.6, dist: 17 },
  upstairs: { x: 0, z: 0.4, dist: 21 },
};
/** Walkable area where it is not simply the size around the middle. */
const AREA: Partial<Record<PlaceId, Rect>> = { market: [-10, -7.5, 10, 9.4], clinic: [-12, -10.8, 12, 6.2] };

/* ------------------------------------------------------------------ */
/* The other people                                                    */
/* ------------------------------------------------------------------ */

type Role = Look & { /** index in the part's `people` */ i: number; /** number of the contact in social.ts, when it is not the place in this list */ npc?: number; /** another place than the part's */ at?: Ref } & Partial<Pick<CastMember, "pose" | "action" | "intensity" | "drink" | "expression">>;
/** Who stands where; places in the part's list that are not named here stay empty. */
const CAST: Record<PlaceId, readonly Role[]> = {
  it: [
    { i: 0, kind: "officeColleague", seed: 1, action: "type" },
    { i: 1, kind: "officeColleague", seed: 2, action: "type" },
    { i: 3, kind: "officeColleague", seed: 3, action: "type" },
    { i: 4, kind: "officeColleague", seed: 4, action: "talk" },
    { i: 6, kind: "officeColleague", seed: 5 },
    { i: 10, kind: "officeColleague", seed: 6, action: "eat", at: "午休餐桌·旁邊" }, // the two sit across, facing the room
  ],
  // the staff and the patients belong to the clinic itself; these two are the Chinese medicine corner
  clinic: [{ i: 0, npc: 12, kind: "doctor", seed: 4, build: "tuan" }, { i: 1, npc: 13, kind: "doctor", seed: 3, build: "shu" }],
  tcm: [], // 陳醫師, the nurse, the pharmacist and the patients belong to the 中醫院 itself
  market: [
    { i: 0, kind: "cashier", seed: 1, action: "talk" },
    { i: 1, kind: "cashier", seed: 2, action: "wave", intensity: 0.7 },
    { i: 2, kind: "shopper", seed: 3, action: "phone" },
    { i: 3, kind: "shopper", seed: 6 },
  ],
  pool: [], // the swimmers and the lifeguard belong to the pool itself
  gym: [
    { i: 0, kind: "gymMember", seed: 1, action: "treadmill" },
    { i: 1, kind: "gymMember", seed: 2, action: "treadmill" },
    { i: 2, kind: "gymMember", seed: 3, action: "spinBike" },
    { i: 3, kind: "gymMember", seed: 4, action: "spinBike" },
    { i: 4, kind: "gymMember", seed: 5, action: "dumbbell" },
    { i: 6, kind: "gymMember", seed: 6, pose: "floor", action: "yoga" },
    { i: 7, kind: "gymMember", seed: 7, pose: "floor", action: "yoga" },
    { i: 9, kind: "yogaTeacher", seed: 1, action: "yoga" },
  ],
  travel: [
    { i: 0, kind: "cashier", seed: 4, action: "wave", intensity: 0.6 },
    { i: 1, kind: "beachVisitor", seed: 1, action: "phone" },
    { i: 2, kind: "beachVisitor", seed: 2, pose: "sleep" },
    { i: 3, kind: "beachVisitor", seed: 3, action: "drink", drink: "tea" },
  ],
  play: [
    { i: 0, kind: "shopper", seed: 1 },
    { i: 1, kind: "child", seed: 2, action: "eat" },
    { i: 2, kind: "shopper", seed: 5, action: "eat" },
    { i: 3, kind: "cashier", seed: 5, action: "wave", intensity: 0.6 },
    { i: 4, kind: "shopper", seed: 7, action: "read" },
  ],
  clothing: [{ i: 0, kind: "cashier", seed: 8, action: "talk" }],
  jewelry: [{ i: 0, kind: "cashier", seed: 9, action: "talk" }],
  estate: [{ i: 0, kind: "cashier", seed: 11, action: "talk" }],
  babyshop: [
    { i: 0, kind: "cashier", seed: 41, action: "talk" },
    { i: 1, kind: "shopper", seed: 42, action: "browseClothes" },
  ],
  mountain: [
    { i: 0, kind: "cashier", seed: 51, action: "talk" },
    { i: 1, kind: "shopper", seed: 52, action: "phone" },
    { i: 2, kind: "shopper", seed: 53, action: "talk" },
  ],
  onsen: [
    { i: 0, kind: "cashier", seed: 54, action: "talk" },
    { i: 1, kind: "shopper", seed: 55, action: "phone" },
    { i: 2, kind: "shopper", seed: 56, action: "talk" },
  ],
  oldtown: [
    { i: 0, kind: "cashier", seed: 57, action: "talk" },
    { i: 1, kind: "shopper", seed: 58, action: "phone" },
    { i: 2, kind: "shopper", seed: 59, action: "talk" },
  ],
  city: [
    { i: 0, kind: "cashier", seed: 60, action: "talk" },
    { i: 1, kind: "shopper", seed: 61, action: "phone" },
    { i: 2, kind: "shopper", seed: 62, action: "talk" },
  ],
  farm: [
    { i: 0, kind: "cashier", seed: 63, action: "talk" },
    { i: 1, kind: "shopper", seed: 64, action: "phone" },
    { i: 2, kind: "shopper", seed: 65, action: "talk" },
  ],
  island: [
    { i: 0, kind: "cashier", seed: 66, action: "talk" },
    { i: 1, kind: "shopper", seed: 67, action: "phone" },
    { i: 2, kind: "shopper", seed: 68, action: "talk" },
  ],
  carshop: [
    { i: 0, kind: "cashier", seed: 71, action: "talk" },
    { i: 1, kind: "shopper", seed: 72, action: "phone" },
  ],
  garden: [{ i: 0, kind: "shopper", seed: 73, action: "talk" }],
  upstairs: [], // tenants belong to the rental system (actors), not the cast
  hospital: [
    { i: 0, kind: "nurse", seed: 21, action: "talk" },
    { i: 1, kind: "doctor", seed: 22, action: "talk" },
    { i: 2, kind: "doctor", seed: 23, action: "talk" },
    { i: 3, kind: "nurse", seed: 24, action: "talk" },
    { i: 4, kind: "doctor", seed: 25, action: "talk" },
    { i: 5, kind: "nurse", seed: 26, action: "talk" },
    { i: 6, kind: "nurse", seed: 27, action: "talk" },
    { i: 7, kind: "cashier", seed: 28, action: "talk" },
    { i: 8, kind: "patient", seed: 31, pose: "sit", action: "talk", pregnant: true },
    { i: 9, kind: "shopper", seed: 32, pose: "sit", action: "phone" },
    { i: 10, kind: "patient", seed: 33, pose: "sit", action: "talk", pregnant: true },
    { i: 11, kind: "shopper", seed: 34, pose: "sit", action: "phone" },
    { i: 12, kind: "patient", seed: 35, pose: "sit", action: "talk", pregnant: true },
    { i: 13, kind: "shopper", seed: 36, pose: "sit", action: "talk" },
    { i: 14, kind: "patient", seed: 37, pose: "sit", action: "talk", pregnant: true },
    { i: 15, kind: "shopper", seed: 38, pose: "sit", action: "talk" },
  ],
};

/* ------------------------------------------------------------------ */
/* Building                                                            */
/* ------------------------------------------------------------------ */

/** An anchor of a piece that stands somewhere in the group, in the group's axes. */
function pieceAnchor(group: THREE.Group, name: string, anchor: string): Anchor | null {
  const p = group.getObjectByName(name) as Piece | undefined;
  const a = p?.userData.piece?.anchors.find((q) => q.name === anchor);
  if (!p || !a) return null;
  p.updateWorldMatrix(true, false);
  const v = new THREE.Vector3(...a.at).applyMatrix4(p.matrixWorld);
  const w = new THREE.Vector3(a.approach[0], 0, a.approach[1]).applyMatrix4(p.matrixWorld);
  const f = a.facing + p.rotation.y;
  return { ...a, at: [v.x, v.y, v.z], approach: [w.x, w.z], facing: Math.atan2(Math.sin(f), Math.cos(f)) };
}

/** Pieces whose shapes a part keeps once they are made: made one by one first, the long step after them gets shorter. */
const FIRST: Partial<Record<PlaceId, readonly (() => unknown)[]>> = {
  play: [
    buildBigTree, () => buildHedge(6.1), () => buildFlowerBed(1.25, 1.25, 4), () => buildFlowerBed(2.3, 0.95, 1), () => buildFlowerBed(2.3, 0.95, 2), () => buildFlowerBed(1.7, 0.85, 3),
    ...([["tall", 4], ["round", 3], ["blossom", 2]] as const).flatMap(([kind, n]) => Array.from({ length: n }, (_, i) => () => buildTree(kind, i + 1))),
    ...([undefined, "blush", undefined, "butter", "lilac", undefined, "butter", "blush"] as const).flatMap((f, i) => (i ? [() => buildBush(i, f)] : [])),
  ],
};
/** Puts a place together. One step (the part's own building) is long, "long" comes before it; all others are short. */
function* construct(id: PlaceId): Generator<"long" | void, PlaceBuild> {
  for (const make of FIRST[id] ?? []) {
    make();
    yield;
  }
  yield "long";
  const raw = SOURCE[id]();
  yield;
  const [ox, oz] = PLACE_ORIGIN[id];
  const extra = extras(id, raw, ox, oz);
  const animate = extra.update ?? raw.update;
  // one more lamp would mean new shaders for everything on screen
  const lights: THREE.Object3D[] = [];
  raw.group.traverse((o) => { if (o instanceof THREE.Light) lights.push(o); });
  for (const o of lights) o.removeFromParent();
  raw.group.traverse((o) => {
    const info = (o as Piece).userData.piece as Piece["userData"]["piece"] & { crown?: readonly [number, number] } | undefined;
    if (!info) return;
    if (IN_USE[id]?.includes(o.name)) info.height = 0.5;
    info.crown = CROWN[o.name];
  });
  yield;

  /* obstacles, without those that stand for people we leave out */
  const missing = raw.people.filter((_, i) => id !== "pool" && !CAST[id].some((r) => r.i === i));
  const solid = raw.obstacles.filter(([x, z, w, d]) => !(w <= 0.85 && d <= 0.85 && missing.some((q) => Math.abs(q.at.at[0] - x) < 0.02 && Math.abs(q.at.at[2] - z) < 0.02)));
  const obstacles = solid.map(([x, z, w, d]): Rect => [ox + x - w / 2, oz + z - d / 2, ox + x + w / 2, oz + z + d / 2]);
  const walls = id === "travel" || id === "play" ? [] : obstacles.filter(([a, b, c, d]) => Math.min(c - a, d - b) < 0.36 && Math.max(c - a, d - b) > 1);
  const [w, d] = raw.size;
  const area = AREA[id] ?? [-w / 2, -d / 2, w / 2, d / 2];
  const bounds: Rect = [ox + area[0], oz + area[1], ox + area[2], oz + area[3]];

  /* spots under the game's names */
  const nav = new NavGrid(bounds, obstacles);
  yield;
  const find = (ref: Ref): Anchor => {
    if (typeof ref !== "string") return { name: "", at: [ref.x, ref.y ?? 0, ref.z], facing: ref.facing, pose: "stand", approach: ref.approach ?? [ref.x, ref.z] };
    const [piece, anchor] = ref.split(":");
    const a = raw.spots[ref] ?? (anchor ? pieceAnchor(raw.group, piece!, anchor) : null);
    if (!a) throw new Error(`${id}: no spot ${ref}`);
    return a;
  };
  const spots: Record<string, WorldSpot> = {};
  const views: Record<string, PlaceView | undefined> = {};
  for (const r of ROWS[id]) {
    WHO.forEach((who, i) => {
      const a = find(r.at[i]!);
      const via = r.via?.[i] ?? a.approach;
      const s: WorldSpot = { x: ox + a.at[0], y: a.at[1], z: oz + a.at[2], facing: a.facing, pose: r[who].pose, approach: [ox + via[0], oz + via[1]] };
      // someone who only stands on the floor walks straight to the spot
      if (s.pose === "stand" && !r.via && Math.abs(s.y) < 0.08 && !nav.blocked(s.x, s.z)) s.approach = [s.x, s.z];
      const other = spots[`${r.step}.tuan`];
      s.approach = roomFor(nav, s, who === "shu" ? other?.approach : undefined);
      spots[`${r.step}.${who}`] = s;
      views[`${r.step}.${who}`] = LOOK[id]?.[r.step];
    });
  }
  yield;

  /* fewer draw calls */
  measurePieces(raw.group);
  let meshes = 0;
  raw.group.traverse((o) => { if (o instanceof THREE.Mesh) meshes++; });
  if (meshes > 130) {
    const times = extra.update ? [] : [0.4, 1.3, 2.9, 5.2, 9.7, 17.3, 31.1];
    yield* joinStill(raw.group, [
      ...times.map((t, i) => () => raw.update?.(t, i % 2 === 1)), ...(extra.pokes ?? []), () => raw.update?.(350, true), () => raw.update?.(350.1, false),
    ]);
  }

  yield* cutWide(raw.group);

  /* the others */
  const taken: Point[] = [];
  const castAt: { id: string; at: [number, number, number] }[] = [];
  const cast = CAST[id].flatMap((r, ri): CastMember[] => {
    const q = raw.people[r.i];
    if (!q) return [];
    const a = r.at ? find(r.at) : q.at;
    const [x, y, z] = a.at;
    const pose = r.pose ?? a.pose;
    const bike = r.action === "spinBike" ? nearest(nodes(raw.group, "spin-bike"), x, z) : undefined;
    const standing = pose === "stand" || pose === "floor" || y < 0;
    taken.push([x, z]);
    castAt.push({ id: `npc-${id}-${r.npc ?? ri}`, at: [x, y, z] });
    return [{ x, y, z, facing: a.facing, pose, floor: standing ? y : 0, look: r, action: r.action, intensity: r.intensity, drink: r.drink, expression: r.expression, targets: bike && grips(bike) }];
  });
  // nobody is left sitting in the air: what they are on never goes out of the way
  raw.group.updateMatrixWorld(true);
  const on = new THREE.Vector3();
  raw.group.traverse((o) => {
    const info = (o as Piece).userData.piece;
    if (!info?.footprint[0]) return;
    for (const [x, z] of taken) {
      o.worldToLocal(on.set(x, 0, z));
      if (Math.abs(on.x) < info.footprint[0] / 2 && Math.abs(on.z) < info.footprint[1] / 2) info.height = Math.min(info.height, 0.5);
    }
  });
  raw.group.position.set(ox, 0, oz);
  raw.group.updateMatrixWorld(true);
  animate?.(350.2, true); // the lamps are found by their glow
  const lamps = yield* placeLamps(id, raw.group, bounds);
  animate?.(350.3, false);
  yield;
  const castNo = CAST[id].filter((r) => raw.people[r.i]).map((r) => r.i);
  const crowd = new Crowd(raw.group, cast, (root) => lamps.light(root), ox, oz, extra.cast && ((k, t) => extra.cast!(castNo[k]!, t)));
  const rounds = new Rounds(raw, nav, ox, oz, extra.scripts ?? {}, extra.bodies, extra.floorAt);
  extra.meet?.(rounds);
  /* Everyone here can be tapped to talk (and added on WeChat): a box
     around each person, following the ones who move. */
  const personBox = (at: [number, number, number] | null): THREE.Box3 => at
    ? new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(ox + at[0], Math.max(at[1], -0.4) + 0.85, oz + at[2]), new THREE.Vector3(0.9, 1.9, 0.9))
    : new THREE.Box3(new THREE.Vector3(0, -99, 0), new THREE.Vector3(0, -98, 0));
  const moving = (extra.peopleTaps ?? []).map((q) => ({ q, tap: { label: `npc:${q.id}`, box: personBox(q.at()) } }));
  const peopleTaps: PlaceTap[] = [
    ...castAt.map((q) => ({ label: `npc:${q.id}`, box: personBox(q.at) })),
    ...moving.map((m) => m.tap),
  ];
  const v = VIEW[id];
  let wait = 0;
  let complete = !extra.people;
  const more = () => (complete ||= extra.people!((root) => lamps.light(root)));
  return {
    id, group: raw.group, bounds, obstacles, walls, spots, live: extra.live ?? {}, early: id === "market" || id === "clinic" || id === "tcm",
    framing: { target: new THREE.Vector3(ox + v.x, 0.6, oz + v.z), dist: v.dist, yawDeg: 15, pitchDeg: 42 },
    view: (key) => views[key] ?? null,
    floorAt: extra.floorAt,
    prepare: () => {
      for (const until = performance.now() + 14; ;) {
        if (more() && crowd.addNext()) return true;
        if (performance.now() >= until) return false;
      }
    },
    begin: (step, now = false) => extra.begin?.(step, now),
    drive: (who, step, there = false) => extra.drive?.(who, step) ?? rounds.drive(who, step, there),
    now: (who, step) => rounds.now(who, step),
    doing: (who) => rounds.doing(who),
    done: (who) => isOver(id, who),
    taps: [
      ...(extra.taps ?? []).map(({ label, step, box: [x, y, z, a, b, c] }) => ({
        label, step, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(ox + x, y, oz + z), new THREE.Vector3(a, b, c)),
      })),
      ...peopleTaps,
    ],
    tap: (label) => extra.tap?.(label) ?? extra.taps?.find((q) => q.label === label)?.line ?? "",
    update(dt, t, night) {
      if (!raw.group.visible) return;
      rounds.update(Math.min(dt, 0.1));
      // whoever is still missing comes one by one, with time to breathe in between
      if (!complete && --wait < 0) {
        const from = performance.now();
        more();
        wait = performance.now() - from < 5 ? 0 : 5; // a small piece costs nothing, after a big one the picture comes first
      }
      animate?.(t, night);
      for (const m of moving) m.tap.box.copy(personBox(m.q.at()));
      extra.tick?.(t);
      lamps.update(t, SKY.night.value);
      crowd.update(dt, t);
    },
    dispose() {
      crowd.dispose();
      raw.group.traverse((o) => {
        if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite)) return;
        o.geometry.dispose();
        // materials are shared and small, pictures are not
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k of ["map", "emissiveMap", "alphaMap"] as const) (m as THREE.MeshStandardMaterial)[k]?.dispose();
      });
    },
  };
}

/** The approach of a spot: free floor that can hold a second person next to `other`. */
function roomFor(nav: NavGrid, s: WorldSpot, other: Point | undefined): Point {
  const p = nav.nearestOpen(s.approach) ?? s.approach;
  const far = (q: Point) => !other || Math.hypot(q[0] - other[0], q[1] - other[1]) >= 0.6;
  if (far(p)) return p;
  let best = p;
  let bestD = Infinity;
  for (let r = 0.1; r < 1.6; r += 0.1) {
    for (let a = 0; a < 24; a++) {
      const q: Point = [p[0] + Math.cos((a / 12) * Math.PI) * r, p[1] + Math.sin((a / 12) * Math.PI) * r];
      const d = r + Math.hypot(q[0] - s.x, q[1] - s.z) * 0.3;
      if (d < bestD && far(q) && !nav.blocked(q[0], q[1])) { best = q; bestD = d; }
    }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* When a place is built: on first use, or a little at a time before.  */
/* ------------------------------------------------------------------ */

/** So many are kept; the one that was left the longest ago goes first. */
const KEEP = 4;
const built = new Map<PlaceId, PlaceBuild>();
const started = new Map<PlaceId, Generator<"long" | void, PlaceBuild>>();
/** The one whose next step is a long one. */
let heavy: PlaceId | null = null;
const usedAt = new Map<PlaceId, number>();
let uses = 0;

/** Nobody of the two is there. */
const empty = (id: PlaceId): boolean => visitors.every((v) => Math.abs(v.x - PLACE_ORIGIN[id][0]) > 50);
function finish(id: PlaceId, p: PlaceBuild): PlaceBuild {
  started.delete(id);
  built.set(id, p);
  usedAt.set(id, ++uses);
  while (built.size > KEEP) {
    const old = [...built.keys()].filter((q) => q !== id && !built.get(q)!.group.parent && empty(q)).sort((a, b) => usedAt.get(a)! - usedAt.get(b)!)[0];
    if (!old) break;
    built.get(old)!.dispose();
    built.delete(old);
  }
  return p;
}
/** Built on first use, then kept. */
export function getPlace(id: PlaceId): PlaceBuild {
  const p = built.get(id);
  if (p) {
    usedAt.set(id, ++uses);
    return p;
  }
  const job = started.get(id) ?? construct(id);
  if (heavy === id) heavy = null;
  for (;;) {
    const r = job.next();
    if (r.done) return finish(id, r.value);
  }
}
/** The place if it is there already; asking does not build it. */
export const placeIfBuilt = (id: PlaceId): PlaceBuild | null => built.get(id) ?? null;

let wanted: readonly PlaceId[] = [];
let notBefore = 0;
/** A hint: these places are probably wanted soon, the likeliest first. */
export function expectPlaces(ids: readonly PlaceId[]): void {
  wanted = ids.slice(0, KEEP - 1);
  notBefore = Math.max(notBefore, performance.now() + 380); // the sheet that gave the hint slides in first
}
/** A helping of preparation, once per frame. Short steps always fit in; the long ones (the building itself, each person)
    only run when `calm`: something covers most of the view. Returns a place when it has just become ready. */
export function prepareAhead(calm: boolean): PlaceBuild | null {
  const now = performance.now();
  if (now < notBefore) return null;
  // the buildings first, then their people
  const next = wanted.find((id) => !built.has(id));
  if (!next) {
    const p = calm && wanted.map((id) => built.get(id)!).find((q) => !peopled.has(q));
    if (!p) return null;
    if (p.prepare()) peopled.add(p);
    notBefore = performance.now() + 180;
    return null;
  }
  if (heavy === next && !calm) return null;
  const job = started.get(next) ?? construct(next);
  started.set(next, job);
  do {
    const long = heavy === next;
    heavy = null;
    const r = job.next();
    if (r.done) return finish(next, r.value);
    if (r.value === "long") {
      heavy = next;
      return null;
    }
    if (long) {
      notBefore = performance.now() + 250;
      return null;
    }
  } while (performance.now() - now < 6);
  return null;
}
/** Those whose people are all there. */
const peopled = new WeakSet<PlaceBuild>();
