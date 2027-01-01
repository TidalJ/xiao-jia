import { buildTowelStand } from "./towelStand";
import * as THREE from "three";
import { buildCurtains } from "./parts/doors-windows/index";
import * as D from "./parts/plants-decor/index";
import * as K from "./parts/living-kitchen/index";
import * as M from "./parts/master-suite/index";
import * as O from "./parts/other-rooms/index";
import { mat, piece, put, type Piece } from "./parts/shared/kit";
import type { PersonPose } from "./parts/characters/types";
import type { RoomId } from "./plan";

/* ------------------------------------------------------------------ */
/* Where every piece of the home stands. Only positions live here;     */
/* walking, spots and taps are worked out from the pieces themselves.  */
/* World units: x west to east, z north to south. ry turns the front,  */
/* 0 = south (towards the usual camera), EAST, WEST, NORTH as named.   */
/* ------------------------------------------------------------------ */

const EAST = Math.PI / 2, WEST = -Math.PI / 2, NORTH = Math.PI;

/** The back of the kitchen counter: it is seen whenever the walls behind it are down. */
function runBack(): Piece {
  const g = new THREE.Group();
  const h = 0.79;
  put(g, new THREE.BoxGeometry(2.17, h, 0.012), mat("pine", "satin"), { at: [0, 0.07 + h / 2, -0.316], shadow: false });
  put(g, new THREE.BoxGeometry(0.012, h, 3.72), mat("pine", "satin"), { at: [-1.096, 0.07 + h / 2, 1.55], shadow: false });
  return piece("kitchen-back", g, { footprint: [0, 0], height: 0.86, anchors: [] });
}

export interface Place {
  id: string;
  room: RoomId;
  make: () => Piece;
  x: number;
  z: number;
  y?: number;
  ry?: number;
  /** What the game calls it when tapped. */
  label?: string;
  /** Hangs on this wall of plan.ts (drawn in a group of its own, so it can go away together with the wall). */
  wall?: string;
  /** Position is measured on this piece instead of the floor: a slot name, or x, y, z in the piece's own space. */
  on?: [id: string, slot: string | [number, number, number], ry?: number];
  /** Nothing to walk round, although the piece has a footprint. */
  soft?: boolean;
  /** Solid parts [x, z, width, depth] in the piece's own space, when the plain footprint is too coarse. */
  rects?: [number, number, number, number][];
  /** The game carries it around or hides it. */
  loose?: boolean;
  /** Not there until the game shows it. */
  hidden?: boolean;
  /** Leaves don't sway: one mesh instead of five. */
  still?: boolean;
  /** Rugs may be larger than they were made. */
  scale?: number;
  /** Contact shadow: false for none, or the size of what touches the floor where that is smaller than the footprint. */
  shade?: false | [number, number];
  /** Round foot. */
  round?: boolean;
  /** Poses that suit the character better than the anchor's own. */
  sit?: Record<string, PersonPose>;
  /** Doors, drawers or a tap that a finger may open: what is said when it opens and when it shuts. */
  opens?: readonly [string, string];
  /** What is said when somebody taps it. */
  line?: string;
  /** Moves a little by itself (leaves, clock hands) while the camera is near. */
  alive?: boolean;
}

/** Dining chairs and table one by one, so people can step up to the free corners. */
const DINING: [number, number, number, number][] = [
  [0, 0, 1.42, 0.92], [0, -0.62, 0.46, 0.5], [0, 0.62, 0.46, 0.5], [-0.85, 0, 0.5, 0.46], [0.85, 0, 0.5, 0.46],
];

/** What touches the floor where a piece spreads out above it. */
const POT: [number, number] = [0.42, 0.42], LAMP: [number, number] = [0.32, 0.32];
/** A second bedside table: its lamp is switched like any other lamp of the room. */
function lampTable(): Piece {
  const p = O.buildNightstand(), lamp = (p.userData as unknown as { parts: { lamp: (k: number) => void } }).parts.lamp;
  p.userData.animate = (k) => lamp(k);
  return p;
}

/** Long curtains on both sides of a stretch of the glass front. No rod:
    the master rail rendered as a gold-brown diagonal bar from the balcony
    glass to the bedroom floor, so only that rod is removed — the cloth,
    rings and brackets stay. */
const curtains = (w: number) => buildCurtains({ w, h: 1.75, y: 0.24, color: "sage", rail: "none", long: true, out: 0.05 });

/** Spans of lights along the glass, switched together. */
function stringLights(span: number, n: number): Piece {
  const all = Array.from({ length: n }, () => O.buildStringLights(span));
  const g = new THREE.Group();
  all.forEach((p, i) => { p.position.x = i * span; g.add(p); });
  return piece("string-lights", g, { ...all[0]!.userData.piece }, (k, t) => all.forEach((p) => p.userData.animate?.(k, t)));
}

/* The rooms follow the finished layouts of the parts: master-suite/layout.ts, living-kitchen/rooms.ts and other-rooms/rooms.ts.
   Only the TV stands differently: turned to the south-west, so that the usual camera sees both the screen and the faces on the sofa. */
export const PLACES: readonly Place[] = [
  /* ---- 主人房: sleeping in the west, sitting by the window, books and make-up in the east ---- */
  { id: "rug-master", room: "master", make: () => M.buildSoftRug(4.9, 4.7, { field: "cream", border: "blush", line: "rose" }), x: -13.75, z: -4.7 },
  { id: "bed", room: "master", make: M.buildBed, x: -15.2, z: -4.7, ry: EAST, label: "特大雙人床" },
  { id: "nightstand-l", room: "master", make: M.buildNightstand, x: -16.12, z: -6.4, ry: EAST, label: "床頭櫃" },
  { id: "nightstand-r", room: "master", make: M.buildNightstand, x: -16.12, z: -3.0, ry: EAST, label: "床頭櫃" },
  { id: "bed-lamp-l", room: "master", make: M.buildBedLamp, x: -16.12, z: -6.4, y: 0.52, ry: EAST, label: "床頭燈" },
  { id: "bed-lamp-r", room: "master", make: M.buildBedLamp, x: -16.12, z: -3.0, y: 0.52, ry: EAST, label: "床頭燈" },
  { id: "cupping-stand", room: "master", make: K.buildSideTable, x: -16.12, z: -2.44, round: true },
  { id: "cupping-tray", room: "master", make: M.buildCuppingTray, x: -16.12, z: -2.44, y: 0.46, ry: EAST, label: "拔罐" },
  { id: "dresser-master", room: "master", make: D.buildDresser, x: -16.16, z: -1.42, ry: EAST, label: "斗櫃", opens: ["斗櫃抽屜拉開，衣服疊得整整齊齊", "斗櫃抽屜推回去了"] },
  { id: "plant-master", room: "master", make: () => D.buildArecaPalm("cream"), x: -15.8, z: -7.78, ry: 0.5, shade: POT, round: true },
  { id: "art-bed", room: "master", make: () => D.buildGalleryWall(2), x: -16.41, z: -4.7, y: 1.2, ry: EAST, wall: "west" },
  { id: "mirror-dresser", room: "master", make: () => D.buildWallMirror("round"), x: -16.41, z: -1.42, y: 1.42, ry: EAST, wall: "west" },
  { id: "art-master", room: "master", make: () => D.buildArt("sunrise"), x: -16.41, z: -7.2, y: 1.25, ry: EAST, wall: "west" },
  { id: "bed-bench", room: "master", make: () => M.buildDressingBench("sage"), x: -12.92, z: -4.7, ry: EAST, label: "床尾凳", line: "床尾的小長凳，坐著發發呆" },
  { id: "rug-round-master", room: "master", make: () => M.buildSoftRug(3.7, 3.4, { round: true, field: "linen", border: "sage" }), x: -9.35, z: -6.45 },
  { id: "round-sofa", room: "master", make: M.buildRoundChair, x: -9.35, z: -6.95, label: "大圓真皮轉椅", shade: [1.5, 1.4], round: true },
  { id: "round-sofa-lamp", room: "master", make: O.buildReadingLamp, x: -10.7, z: -7.45, ry: -0.64, shade: LAMP },
  { id: "round-sofa-table", room: "master", make: O.buildSideTable, x: -10.75, z: -7.15, round: true },
  { id: "cushions-master", room: "master", make: () => D.buildFloorCushionStack(2), x: -7.95, z: -5.75, round: true, label: "坐墊", line: "軟軟的坐墊，坐一下" },
  { id: "curtain-master-1", room: "master", make: () => curtains(3.2), x: -14.0, z: -8.7 },
  { id: "curtain-master-2", room: "master", make: () => curtains(2.9), x: -10.1, z: -8.7 },
  { id: "cat-bed-master", room: "master", make: O.buildCatBed, x: -5.2, z: -7.05, ry: -1.5, round: true },
  { id: "bookshelf-master", room: "master", make: O.buildBookshelf, x: -4.78, z: -5.45, ry: WEST, label: "書櫃", opens: ["抽出一本書，睡前看幾頁", "書放回去了"] },
  { id: "plant-master-2", room: "master", make: () => D.buildFiddleLeafFig("porcelain"), x: -5.03, z: -7.85, ry: 0.4, shade: POT, round: true, still: true },
  { id: "vanity-table", room: "master", make: D.buildVanityTable, x: -5.08, z: -1.5, ry: WEST, label: "梳妝台", line: "坐在梳妝台前打扮一下" },
  { id: "console-lamp", room: "master", make: D.buildConsoleTable, x: -11.3, z: -0.87, ry: NORTH },
  { id: "runner-master", room: "master", make: () => D.buildRunnerRug(2.6, "sage"), x: -7.05, z: -1.75, ry: EAST },

  /* ---- 衣帽間: wardrobes on the north wall, the island in the middle, fitting corner in the east ---- */
  { id: "rug-wardrobe", room: "wardrobe", make: () => M.buildSoftRug(4.6, 2.55, { field: "linen", border: "rose" }), x: -13.3, z: 1.78 },
  { id: "wardrobe-tuan", room: "wardrobe", make: () => M.buildWardrobe("tuan"), x: -14.9, z: -0.16, label: "衣帽間櫃門" },
  { id: "wardrobe-shu", room: "wardrobe", make: () => M.buildWardrobe("shu"), x: -11.7, z: -0.16, label: "衣帽間櫃門" },
  { id: "dressing-island", room: "wardrobe", make: () => M.buildDressingIsland(), x: -13.3, z: 1.74, label: "更衣島台", opens: ["島台抽屜拉開，飾品和圍巾都在裡面", "島台抽屜推回去了"] },
  { id: "island-flowers", room: "wardrobe", make: () => D.buildVase("tulips", "sage"), x: -12.62, z: 1.74, y: 0.78 },
  { id: "rug-fitting", room: "wardrobe", make: () => M.buildSoftRug(2.5, 2.5, { round: true, field: "cream", border: "sage" }), x: -6.15, z: 1.25 },
  { id: "standing-mirror", room: "wardrobe", make: M.buildStandingMirror, x: -6.15, z: -0.12, label: "全身鏡", shade: [0.66, 0.36] },
  { id: "dressing-bench", room: "wardrobe", make: () => M.buildDressingBench("blush"), x: -6.15, z: 1.8, label: "更衣凳", line: "坐著穿襪子的小長凳" },
  { id: "dirty-basket", room: "wardrobe", make: M.buildLaundryBasket, x: -5.0, z: -0.12, label: "髒衣籃", round: true },
  { id: "plant-stand", room: "wardrobe", make: D.buildPlantStand, x: -4.88, z: 2.98, round: true },
  { id: "plant-wardrobe", room: "wardrobe", make: () => D.buildSnakePlant("cream"), x: -16.06, z: 2.92, round: true, still: true },

  /* ---- 主臥衛浴: basins north, toilets and laundry west, bathing corner east ---- */
  { id: "vanity", room: "masterBath", make: M.buildVanity, x: -14.35, z: 3.83, label: "衛浴櫃" },
  { id: "vanity-mirror", room: "masterBath", make: M.buildVanityMirror, x: -14.35, z: 3.52, wall: "wardrobe-bath", label: "衛浴鏡子" },
  { id: "bath-mat", room: "masterBath", make: M.buildBathMat, x: -14.35, z: 4.85 },
  { id: "linen-cabinet", room: "masterBath", make: D.buildLinenCabinet, x: -12.6, z: 3.72, label: "毛巾櫃", opens: ["毛巾櫃打開，毛巾捲得好好的", "毛巾櫃關上了"] },
  { id: "bath-cabinet", room: "masterBath", make: M.buildBathCabinet, x: -11.45, z: 3.74, label: "衛浴櫃" },
  { id: "partition-1", room: "masterBath", make: () => D.buildPartition(1.9), x: -15.46, z: 6.25 },
  { id: "toilet-tuan", room: "masterBath", make: () => M.buildToilet("sage"), x: -16.04, z: 6.95, ry: EAST, label: "馬桶沖水" },
  { id: "toilet-shu", room: "masterBath", make: () => M.buildToilet("blush"), x: -16.04, z: 7.85, ry: EAST, label: "馬桶沖水" },
  { id: "paper-stand", room: "masterBath", make: M.buildPaperStand, x: -16.12, z: 8.48, ry: EAST },
  { id: "partition-2", room: "masterBath", make: () => D.buildPartition(1.9), x: -15.46, z: 8.95 },
  { id: "washer", room: "masterBath", make: O.buildWasher, x: -16.0, z: 9.8, ry: EAST, label: "洗衣機" },
  { id: "laundry-shelf", room: "masterBath", make: O.buildLaundryShelf, x: -16.41, z: 9.8, y: 1.35, ry: EAST, wall: "west" },
  { id: "rug-laundry", room: "masterBath", make: () => D.buildRunnerRug(1.9, "sage"), x: -14.75, z: 9.75, ry: EAST },
  { id: "towel-stand", room: "masterBath", make: buildTowelStand, x: -16.16, z: 10.86, ry: EAST, label: "毛巾架" },
  { id: "plant-bath-3", room: "masterBath", make: () => D.buildPeaceLily("denim"), x: -14.95, z: 11.05, round: true, shade: [0.34, 0.34], still: true },
  { id: "shower", room: "masterBath", make: M.buildShower, x: -5.82, z: 4.27, label: "淋浴" },
  { id: "bath-mat-shower", room: "masterBath", make: M.buildBathMat, x: -5.25, z: 5.6 },
  { id: "rug-tub", room: "masterBath", make: () => M.buildSoftRug(2.3, 0.95, { field: "cream", border: "sage", r: 0.3 }), x: -7.6, z: 10.15 },
  { id: "spa-tub", room: "masterBath", make: M.buildSpaTub, x: -7.6, z: 8.35, label: "SPA", round: true },
  { id: "bath-stool", room: "masterBath", make: D.buildBathStool, x: -9.25, z: 8.1, ry: 0.3, round: true },
  { id: "slippers", room: "masterBath", make: M.buildSlippers, x: -5.95, z: 10.1, shade: false },
  { id: "towel-ladder", room: "masterBath", make: D.buildTowelLadder, x: -4.8, z: 6.75, ry: WEST },
  { id: "towel-rack", room: "masterBath", make: M.buildTowelRack, x: -4.59, z: 8.5, ry: WEST, wall: "suite-living" },
  { id: "plant-bath", room: "masterBath", make: () => D.buildBirdOfParadise("porcelain"), x: -5.08, z: 10.55, ry: -0.5, shade: POT, round: true, still: true },
  { id: "divider-bath", room: "masterBath", make: D.buildRoomDivider, x: -12.0, z: 7.6, ry: EAST },
  { id: "plant-bath-2", room: "masterBath", make: () => D.buildArecaPalm("sand"), x: -10.35, z: 7.15, ry: 1.2, shade: POT, round: true, still: true },
  { id: "sconce-lamp-bath", room: "masterBath", make: D.buildWallSconce, x: -16.41, z: 6.42, y: 1.35, ry: EAST, wall: "west" },

  /* ---- 客廳: sofa in the middle, the TV turned towards it in the north-east corner, a reading corner at the glass ---- */
  { id: "rug-living", room: "livingRoom", make: () => K.buildRugRect(4.5, 3.4, "blush"), x: 2.75, z: -4.5, ry: EAST },
  { id: "sofa", room: "livingRoom", make: () => K.buildSofa({ chaise: "right" }), x: 1.0, z: -4.6, ry: EAST, label: "大沙發" },
  { id: "cat-nest", room: "livingRoom", make: K.buildCatNest, x: 1.93, z: -5.48, y: 0.41, ry: EAST },
  { id: "coffee-table", room: "livingRoom", make: K.buildCoffeeTable, x: 3.15, z: -3.95, round: true },
  { id: "tv-stand", room: "livingRoom", make: K.buildTvStand, x: 4.85, z: -5.95, ry: -0.85, label: "客廳電視" },
  { id: "plant-living", room: "livingRoom", make: K.buildPlantTall, x: 5.42, z: -8.05, ry: 0.6, still: true, round: true },
  { id: "plant-living-3", room: "livingRoom", make: K.buildPlantBushy, x: 5.55, z: -4.3, ry: 1.2, still: true, round: true },
  { id: "pouf-living", room: "livingRoom", make: () => K.buildFloorCushion("butter"), x: 2.95, z: -6.05, label: "坐墊", round: true, line: "軟軟的坐墊，坐一下" },
  { id: "side-table", room: "livingRoom", make: K.buildSideTable, x: 0.88, z: -2.62, round: true },
  { id: "side-table-lamp", room: "livingRoom", make: K.buildTableLamp, x: 0.88, z: -2.62, y: 0.46 },
  { id: "armchair", room: "livingRoom", make: () => K.buildArmchair("cream"), x: 3.7, z: -1.8, ry: 2.75, label: "單人沙發", sit: { seat: "lounge" } },
  /* Parked at the rug's south-east edge beside the crib, in plain view
     in portrait — not behind the sofa, not in the middle of the rug.
     They still slide to the feet for a soak (furnish.ts park/soak). */
  { id: "foot-basin-tuan", room: "livingRoom", make: K.buildFootBasin, x: 2.3, z: -1.95, label: "泡腳盆", loose: true, shade: false },
  { id: "foot-basin-shu", room: "livingRoom", make: K.buildFootBasin, x: 2.95, z: -1.7, label: "泡腳盆", loose: true, shade: false },
  { id: "floor-lamp", room: "livingRoom", make: K.buildFloorLamp, x: 0.8, z: -6.62, label: "落地燈", shade: LAMP, round: true },
  { id: "bookshelf", room: "livingRoom", make: K.buildBookshelf, x: 5.72, z: -2.55, ry: WEST, label: "客廳書架" },
  { id: "rug-reading", room: "livingRoom", make: () => K.buildRugRound(1.45, "sage"), x: -2.75, z: -6.95 },
  { id: "read-chair", room: "livingRoom", make: () => K.buildArmchair("blush"), x: -3.35, z: -7.55, ry: 0.72, label: "閱讀椅", sit: { seat: "lounge" }, line: "窩在閱讀椅裡看看書" },
  { id: "reading-table", room: "livingRoom", make: K.buildSideTable, x: -2.35, z: -8.2, round: true },
  { id: "reading-plant", room: "livingRoom", make: () => K.buildPlantSmall(), x: -2.35, z: -8.2, y: 0.46 },
  { id: "reading-lamp", room: "livingRoom", make: K.buildFloorLamp, x: -3.95, z: -6.2, shade: LAMP, round: true },
  { id: "plant-reading", room: "livingRoom", make: K.buildPlantTall, x: -1.5, z: -8.25, ry: 2.1, still: true, round: true },
  { id: "sideboard", room: "livingRoom", make: () => K.buildTvStand({ tv: false }), x: -4.17, z: -0.75, ry: EAST },
  { id: "sideboard-lamp", room: "livingRoom", make: () => K.buildTableLamp("sage"), x: -4.18, z: -0.1, y: 0.42 },
  { id: "sideboard-plant", room: "livingRoom", make: () => K.buildPlantSmall("terracotta"), x: -4.18, z: -1.4, y: 0.42 },
  { id: "wall-frames", room: "livingRoom", make: K.buildWallFrames, x: -4.416, z: -0.72, y: 1.38, ry: EAST, wall: "suite-living" },
  { id: "runner-living", room: "livingRoom", make: () => D.buildRunnerRug(3.2, "sage"), x: -0.2, z: 0.85, ry: EAST },
  { id: "plant-living-2", room: "livingRoom", make: K.buildPlantBushy, x: -4.0, z: 1.2, still: true, round: true },

  /* ---- 廚房: cooking corner in the north-west, island in front of it, drinks in the north, dining to the south ---- */
  { id: "kitchen-run", room: "kitchen", x: -3.33, z: 2.19, label: "廚房櫃子", make: () => K.buildKitchenRun({
    units: [{ type: "sink", w: 0.9 }, { type: "dishwasher", w: 0.6, slot: "rack" }],
    side: [{ type: "drawers", w: 0.6, slot: "rice-cooker" }, { type: "stove", w: 0.76 }, { type: "drawers", w: 0.5, slot: "seasoning" },
      { type: "doors", w: 0.6, slot: "microwave" }, { type: "doors", w: 0.6, slot: "end" }],
  }) },
  { id: "kitchen-back", room: "kitchen", make: runBack, x: -3.33, z: 2.19, soft: true },
  // the last cabinet keeps the tall fridge far enough away from the microwave to see and tap it
  { id: "rice-cooker", room: "kitchen", make: K.buildRiceCooker, x: 0, z: 0, on: ["kitchen-run", "rice-cooker"], label: "電飯煲" },
  { id: "microwave", room: "kitchen", make: K.buildMicrowave, x: 0, z: 0, on: ["kitchen-run", "microwave"], label: "微波爐" },
  { id: "seasoning", room: "kitchen", make: K.buildSeasoning, x: 0, z: 0, on: ["kitchen-run", "seasoning"], label: "調味料" },
  { id: "dirty-dishes", room: "kitchen", make: K.buildDirtyDishes, x: 0, z: 0, on: ["kitchen-run", "corner"], label: "洗碗", loose: true, hidden: true },
  { id: "pan", room: "kitchen", make: () => K.buildPan(null), x: 0, z: 0, on: ["kitchen-run", "burner-0", 0.5], label: "煮飯區", loose: true },
  { id: "pot", room: "kitchen", make: () => K.buildPot(null), x: 0, z: 0, on: ["kitchen-run", "burner-1"], label: "煮飯區", loose: true },
  { id: "range-hood", room: "kitchen", make: () => K.buildRangeHood(), x: -4.42, z: 3.54, y: 1.3, ry: EAST, wall: "suite-living" },
  { id: "wall-shelf", room: "kitchen", make: () => K.buildWallShelf(0.84), x: -3.29, z: 1.88, y: 1.18, wall: "living-kitchen" },
  { id: "worktop-plant", room: "kitchen", make: () => K.buildPlantSmall(), x: 0, z: 0, on: ["kitchen-run", "end"] },
  { id: "fridge", room: "kitchen", make: K.buildFridge, x: -4.04, z: 6.14, ry: EAST, label: "巨大冰箱" },
  { id: "island", room: "kitchen", make: K.buildIsland, x: -1.15, z: 5.15, ry: NORTH, label: "廚房櫃子" },
  { id: "chopping-board", room: "kitchen", make: () => K.buildChoppingStation("tomato-egg"), x: 0, z: 0, on: ["island", "board"], label: "切菜區", loose: true },
  { id: "stool-1", room: "kitchen", make: K.buildStool, x: 0, z: 0, on: ["island", "stool-0"], label: "吧椅", line: "坐在島台邊聊聊天" },
  { id: "stool-2", room: "kitchen", make: K.buildStool, x: 0, z: 0, on: ["island", "stool-1"], label: "吧椅", line: "坐在島台邊聊聊天" },
  { id: "drinks-cart", room: "kitchen", make: K.buildDrinksCart, x: 2.92, z: 2.21, label: "咖啡機" },
  { id: "rug-dining", room: "kitchen", make: () => K.buildRugRect(3.5, 3.3, "sage"), x: 1.0, z: 8.55, ry: EAST },
  { id: "dining-set", room: "kitchen", make: K.buildDiningSet, x: 1.0, z: 8.55, ry: EAST, label: "餐桌", rects: DINING, shade: [1.25, 0.75], round: true },
  { id: "served-table", room: "kitchen", make: () => K.buildServedTable("tomato-egg"), x: 1.0, z: 8.55, y: 0.645, ry: EAST, label: "上菜", loose: true, hidden: true },
  { id: "buffet", room: "kitchen", x: -4.09, z: 8.55, ry: EAST, label: "餐具櫃", line: "餐具櫃裡的碗盤排排站", make: () => K.buildKitchenRun({
    units: [{ type: "doors", w: 0.6, slot: "a" }, { type: "drawers", w: 0.6, slot: "b" }, { type: "doors", w: 0.6, slot: "c" }], splash: 0, color: "cream", rack: false }) },
  { id: "buffet-lamp", room: "kitchen", make: () => K.buildTableLamp("butter"), x: -4.1, z: 7.95, y: 0.78 },
  { id: "buffet-dishes", room: "kitchen", make: K.buildDishRack, x: -4.1, z: 9.05, y: 0.78, ry: EAST },
  { id: "plant-kitchen", room: "kitchen", make: K.buildPlantTall, x: -3.72, z: 10.7, ry: 0.8, still: true, round: true },
  { id: "plant-kitchen-2", room: "kitchen", make: K.buildPlantBushy, x: 3.75, z: 10.85, ry: 2, still: true, round: true },

  /* ---- 玄關: everything along the walls, the way from the front door north stays free ---- */
  { id: "rug-hall", room: "hall", make: () => D.buildRunnerRug(3, "denim"), x: 5.85, z: 8.1 },
  { id: "doormat", room: "hall", make: O.buildDoormat, x: 5.85, z: 10.85 },
  { id: "shoe-cabinet", room: "hall", make: O.buildShoeCabinet, x: 7.12, z: 5.49, label: "鞋櫃" },
  { id: "mirror-hall", room: "hall", make: () => D.buildWallMirror("arch"), x: 7.12, z: 5.28, y: 1.02, wall: "guest-bath" },
  { id: "shoe-bench", room: "hall", make: O.buildShoeBench, x: 7.72, z: 9.45, ry: WEST, label: "換鞋凳", line: "坐著換鞋的小凳" },
  { id: "coat-rack", room: "hall", make: O.buildCoatRack, x: 7.92, z: 9.45, y: 1.1, ry: WEST, wall: "hall-bath" },
  { id: "plant-hall", room: "hall", make: () => D.buildOlive(), x: 7.56, z: 10.35, shade: POT, round: true, still: true },
  { id: "shoes-hall", room: "hall", make: () => O.buildShoesPair("denim"), x: 7.1, z: 9.95, ry: 2.6 },
  { id: "art-hall", room: "hall", make: () => D.buildGalleryWall(2), x: 5.92, z: 3.5, y: 1.12, ry: WEST, wall: "living-east" },
  { id: "vacuum-dock", room: "hall", make: O.buildVacuumDock, x: 7.75, z: 11.05, ry: WEST },
  { id: "vacuum", room: "hall", make: O.buildVacuum, x: 7.58, z: 11.05, ry: WEST, label: "掃地機器人", loose: true, soft: true, shade: false },

  /* ---- 休閒室: libie's wall west, books and window north, things for sale on their stage, fitness south-east ---- */
  { id: "leisure-rug", room: "leisure", make: O.buildLeisureRug, x: 10.2, z: -4.9, scale: 1.62 },
  { id: "cushion-tuan", room: "leisure", make: O.buildFloorSeatTuan, x: 9.2, z: -5.3, ry: 1.05, label: "擼 libie", round: true },
  { id: "cushion-shu", room: "leisure", make: O.buildFloorSeatShu, x: 11.2, z: -5.3, ry: -1.05, label: "擼 libie", round: true },
  { id: "cat-bed", room: "leisure", make: O.buildCatBed, x: 10.2, z: -3.62, y: 0.025, label: "libie 小窩" },
  { id: "cat-toys", room: "leisure", make: O.buildCatToys, x: 11.35, z: -4.05, y: 0.025 },
  { id: "leisure-side-table", room: "leisure", make: O.buildSideTable, x: 8.85, z: -6.75, round: true },
  { id: "leisure-lamp", room: "leisure", make: O.buildReadingLamp, x: 7.95, z: -6.45, shade: LAMP },
  { id: "cushions-leisure", room: "leisure", make: () => D.buildFloorCushionStack(3), x: 12.15, z: -4.35, ry: 0.2, round: true, label: "坐墊", line: "軟軟的坐墊，坐一下" },
  { id: "leisure-shelf", room: "leisure", make: O.buildBookshelf, x: 8.35, z: -8.53, label: "休閒室書櫃" },
  { id: "cat-clock", room: "leisure", make: D.buildCatClock, x: 8.35, z: -8.72, y: 1.38, wall: "north-east", alive: true },
  { id: "low-unit-lamp", room: "leisure", make: () => D.buildLowUnit(2.6), x: 10.65, z: -8.5 },
  { id: "plant-leisure", room: "leisure", make: O.buildFloorPlantA, x: 12.3, z: -8.38, shade: POT, round: true, still: true },
  { id: "stage-lights", room: "leisure", make: () => D.buildShowStage(3.6, 1.5, "sage"), x: 14.45, z: -7.96 },
  /* Sony 電視+移動支架 and the LG 34吋顯示器 have sold and been taken away;
     only the Sihoo chair is still for sale, with no price shown. */
  { id: "sale-chair", room: "leisure", make: O.buildSaleChair, x: 13.27, z: -7.96, y: D.STAGE_TOP, ry: 0.35, label: "待售·Sihoo M57 椅子" },
  { id: "scratch-tree", room: "leisure", make: O.buildScratchTree, x: 6.49, z: -8.04, ry: EAST, label: "貓抓柱" },
  { id: "cat-steps", room: "leisure", make: () => D.buildCatSteps(2.4, -1), x: 6.08, z: -5.9, y: 1.08, ry: EAST, wall: "living-east", alive: true },
  { id: "cat-tunnel", room: "leisure", make: O.buildCatTunnel, x: 6.63, z: -5.6, label: "貓隧道" },
  { id: "food-bowls", room: "leisure", make: O.buildFoodBowls, x: 6.28, z: -3.3, ry: EAST, label: "libie 食碗" },
  { id: "cat-fountain", room: "leisure", make: O.buildWaterFountain, x: 6.3, z: -2.45, ry: EAST, label: "libie 飲水機", round: true, line: "libie 的飲水機，咕嚕咕嚕", alive: true },
  { id: "plant-leisure-2", room: "leisure", make: O.buildFloorPlantB, x: 6.5, z: -1.7, shade: POT, round: true, still: true },
  { id: "litter-box", room: "leisure", make: O.buildLitterBox, x: 16.01, z: -5.35, ry: WEST, label: "貓砂盆" },
  { id: "leisure-picture", room: "leisure", make: () => D.buildGalleryWall(3), x: 16.41, z: -5.35, y: 1.1, ry: WEST, wall: "east" },
  { id: "cat-wand", room: "leisure", make: O.buildCatWand, x: 9.8, z: -5.0, y: 0.3, label: "", loose: true, hidden: true, soft: true },
  { id: "cat-brush", room: "leisure", make: O.buildCatBrush, x: 9.8, z: -5.0, y: 0.3, label: "", loose: true, hidden: true, soft: true },
  { id: "yoga-mats", room: "leisure", make: O.buildYogaMats, x: 13.2, z: -2.55 },
  { id: "scale", room: "leisure", make: () => O.buildScale("front"), x: 15.15, z: -2.75, label: "體重秤", shade: [0.3, 0.46] },
  { id: "kettlebells", room: "leisure", make: O.buildKettlebellSet, x: 15.1, z: -1.58, shade: [0.3, 0.2] },
  { id: "dumbbell-rack", room: "leisure", make: O.buildDumbbellRack, x: 16.16, z: -3.3, ry: WEST, label: "啞鈴" },
  { id: "hoop-stand", room: "leisure", make: O.buildHoopStand, x: 16.15, z: -2.2, ry: WEST, label: "呼啦圈" },
  { id: "gym-mirror", room: "leisure", make: O.buildGymMirror, x: 16.41, z: -2.75, y: 0.4, ry: WEST, wall: "east" },

  /* ---- 客房: bed and wardrobe north, reading corner by the window east, desk for two south ---- */
  { id: "guest-rug", room: "guest", make: () => M.buildSoftRug(4.1, 3.0, { field: "cream", border: "sage", line: "sage" }), x: 12.0, z: 0.85 },
  { id: "guest-bed", room: "guest", make: O.buildGuestBed, x: 12.0, z: -0.1, label: "客床" },
  { id: "guest-nightstand", room: "guest", make: O.buildNightstand, x: 11.0, z: -0.9 },
  { id: "guest-nightstand-lamp", room: "guest", make: lampTable, x: 13.0, z: -0.9 },
  { id: "guest-bench", room: "guest", make: () => M.buildDressingBench("sage"), x: 12.0, z: 1.4, label: "床尾凳", line: "床尾的小長凳，坐著發發呆" },
  { id: "guest-picture", room: "guest", make: O.buildPicture, x: 12.0, z: -1.12, y: 1.45, wall: "leisure-guest" },
  { id: "guest-wardrobe", room: "guest", make: O.buildGuestWardrobe, x: 14.75, z: -0.81, label: "客房衣櫃" },
  { id: "plant-guest", room: "guest", make: () => D.buildFiddleLeafFig(), x: 16.0, z: -0.72, shade: POT, round: true, still: true },
  { id: "luggage", room: "guest", make: D.buildLuggageRack, x: 9.7, z: -0.75 },
  { id: "guest-clock", room: "guest", make: D.buildWallClock, x: 9.7, z: -1.12, y: 1.4, wall: "leisure-guest", alive: true },
  { id: "rug-guest-reading", room: "guest", make: () => M.buildSoftRug(2.9, 2.9, { round: true, field: "linen", border: "blush" }), x: 14.6, z: 3.35 },
  { id: "window-seat", room: "guest", make: () => D.buildWindowSeat(1.8), x: 16.11, z: 3.35, ry: WEST, label: "窗邊座", line: "坐在窗邊看看外面" },
  { id: "guest-armchair", room: "guest", make: () => D.buildReadingChair("sage"), x: 14.1, z: 3.25, ry: -0.5, label: "閱讀椅", sit: { seat: "lounge" }, line: "窩在閱讀椅裡看看書" },
  { id: "guest-lamp", room: "guest", make: O.buildReadingLamp, x: 15.45, z: 1.9, ry: NORTH, shade: LAMP },
  { id: "guest-books", room: "guest", make: () => D.buildBookStack("cup"), x: 16.08, z: 4.72 },
  { id: "guest-dresser", room: "guest", make: D.buildDresser, x: 6.32, z: 2.05, ry: EAST, label: "斗櫃", opens: ["斗櫃抽屜拉開，衣服疊得整整齊齊", "斗櫃抽屜推回去了"] },
  { id: "guest-vanity-table", room: "guest", make: D.buildVanityTable, x: 6.58, z: 3.55, ry: EAST, label: "梳妝台", line: "坐在梳妝台前打扮一下" },
  { id: "guest-art", room: "guest", make: () => D.buildArt("two", "landscape"), x: 6.08, z: 2.05, y: 1.45, ry: EAST, wall: "living-east" },
  { id: "plant-guest-2", room: "guest", make: () => D.buildPeaceLily("denim"), x: 6.48, z: 4.74, shade: [0.34, 0.34], round: true, still: true },
  { id: "rug-desk", room: "guest", make: () => M.buildSoftRug(3.6, 1.75, { field: "cream", border: "denim" }), x: 10.2, z: 4.17 },
  { id: "desk", room: "guest", make: O.buildComputerDesk, x: 10.2, z: 4.75, ry: NORTH, label: "書桌電腦" },
  { id: "desk-chair-tuan", room: "guest", make: () => O.buildDeskChair("denim"), x: 10.88, z: 4.11, round: true, loose: true },
  { id: "desk-chair-shu", room: "guest", make: () => O.buildDeskChair("blush"), x: 9.52, z: 4.11, round: true, loose: true },
  { id: "guest-basket", room: "guest", make: () => D.buildBasket("tall"), x: 11.92, z: 4.88, round: true },

  /* ---- 客廁: washing, toilet, towels and shower along the north wall, bathing corner south-east, bench south-west ---- */
  { id: "guest-towels", room: "guestBath", make: O.buildTowelRail, x: 8.4, z: 5.325, y: 0.55, wall: "guest-bath" },
  { id: "guest-mirror", room: "guestBath", make: O.buildRoundMirror, x: 9.25, z: 5.29, y: 1.2, wall: "guest-bath" },
  { id: "guest-roll", room: "guestBath", make: O.buildToiletRoll, x: 11.55, z: 5.325, y: 0.5, wall: "guest-bath" },
  { id: "guest-vanity", room: "guestBath", make: O.buildGuestVanity, x: 9.25, z: 5.59, label: "衛浴櫃" },
  { id: "guest-vanity-mat", room: "guestBath", make: () => M.buildSoftRug(1.15, 0.62, { field: "cream", border: "blush", r: 0.26 }), x: 9.25, z: 6.33 },
  { id: "guest-partition-1", room: "guestBath", make: () => D.buildPartition(1.3), x: 10.2, z: 5.98, ry: WEST },
  { id: "guest-toilet", room: "guestBath", make: O.buildToilet, x: 11.05, z: 5.67, label: "馬桶沖水" },
  { id: "guest-partition-2", room: "guestBath", make: () => D.buildPartition(1.3), x: 11.9, z: 5.98, ry: WEST },
  { id: "guest-bath-art", room: "guestBath", make: () => D.buildArt("leaves"), x: 11.05, z: 5.285, y: 1.3, wall: "guest-bath" },
  { id: "guest-cabinet", room: "guestBath", make: D.buildLinenCabinet, x: 12.7, z: 5.54, label: "毛巾櫃", opens: ["毛巾櫃打開，毛巾捲得好好的", "毛巾櫃關上了"] },
  { id: "guest-towel-ladder", room: "guestBath", make: D.buildTowelLadder, x: 13.65, z: 5.52 },
  { id: "plant-guest-bath", room: "guestBath", make: () => D.buildArecaPalm("sand"), x: 14.62, z: 5.74, shade: POT, round: true, still: true },
  { id: "guest-shower", room: "guestBath", make: () => O.buildShowerCabin(), x: 15.79, z: 5.85, label: "淋浴" },
  { id: "guest-bath-mat", room: "guestBath", make: () => M.buildSoftRug(1.05, 0.6, { field: "cream", border: "sage", r: 0.26 }), x: 15.79, z: 6.83 },
  { id: "guest-tub", room: "guestBath", make: () => D.buildFreeBath(true), x: 14.5, z: 9.25, label: "浴缸", shade: [1.1, 0.7], round: true, line: "泡個澡，放鬆一下" },
  { id: "guest-bath-stool", room: "guestBath", make: D.buildBathStool, x: 13.5, z: 8.95, ry: 0.3, round: true },
  { id: "guest-tub-mat", room: "guestBath", make: () => M.buildSoftRug(2.1, 0.85, { field: "cream", border: "sage", r: 0.3 }), x: 14.5, z: 10.3 },
  { id: "guest-slippers", room: "guestBath", make: M.buildSlippers, x: 15.82, z: 10.0, shade: false },
  { id: "plant-guest-bath-2", room: "guestBath", make: () => D.buildBirdOfParadise(), x: 15.92, z: 10.87, shade: POT, round: true, still: true },
  { id: "guest-divider", room: "guestBath", make: D.buildRoomDivider, x: 11.86, z: 10.4, ry: EAST },
  { id: "rug-guest-bench", room: "guestBath", make: () => M.buildSoftRug(2.0, 1.35, { field: "cream", border: "blush", line: "rose" }), x: 9.23, z: 10.0, ry: EAST },
  { id: "guest-bath-bench", room: "guestBath", make: () => D.buildBathBench(1.2), x: 8.28, z: 10.0, ry: EAST, label: "浴室長凳", line: "洗完澡在長凳上坐一會" },
  { id: "guest-robes", room: "guestBath", make: D.buildRobeHooks, x: 8.09, z: 10.0, y: 1.0, ry: EAST, wall: "hall-bath" },
  { id: "guest-bath-basket", room: "guestBath", make: () => D.buildBasket("low"), x: 8.42, z: 9.02, round: true },
  { id: "guest-plant-stand", room: "guestBath", make: D.buildPlantStand, x: 8.48, z: 11.06, round: true },

  /* ---- 陽台: two pairs of chairs looking at the view, the drying rack at the west end ---- */
  { id: "drying-rack", room: "balcony", make: O.buildDryingRack, x: -14.5, z: -10.55, label: "晾衣架" },
  { id: "rug-balcony-1", room: "balcony", make: O.buildOutdoorRug, x: -10.3, z: -10.81, scale: 1.4 },
  { id: "lounge-1", room: "balcony", make: O.buildLoungeChair, x: -11.18, z: -10.64, ry: NORTH, label: "陽台休閒椅", sit: { seat: "lounge" } },
  { id: "tea-table-1", room: "balcony", make: O.buildTeaTable, x: -10.3, z: -10.69, round: true },
  { id: "lounge-2", room: "balcony", make: O.buildLoungeChair, x: -9.42, z: -10.64, ry: NORTH, label: "陽台休閒椅", sit: { seat: "lounge" } },
  { id: "lantern-lamp-1", room: "balcony", make: () => D.buildLantern("sage"), x: -8.7, z: -10.36 },
  { id: "rug-balcony-2", room: "balcony", make: O.buildOutdoorRug, x: -1.7, z: -10.81, scale: 1.4 },
  { id: "lounge-3", room: "balcony", make: O.buildLoungeChair, x: -2.58, z: -10.64, ry: NORTH, label: "陽台休閒椅", sit: { seat: "lounge" } },
  { id: "tea-table-2", room: "balcony", make: O.buildTeaTable, x: -1.7, z: -10.69, round: true },
  { id: "lounge-4", room: "balcony", make: O.buildLoungeChair, x: -0.82, z: -10.64, ry: NORTH, label: "陽台休閒椅", sit: { seat: "lounge" } },
  { id: "lantern-lamp-2", room: "balcony", make: () => D.buildLantern("brass"), x: -0.1, z: -10.36 },
  { id: "planter-1", room: "balcony", make: O.buildPlanterBox, x: -11.4, z: -11.94, still: true },
  { id: "planter-2", room: "balcony", make: O.buildPlanterBox, x: -9.2, z: -11.94, still: true },
  { id: "planter-3", room: "balcony", make: O.buildPlanterBox, x: -2.8, z: -11.94, still: true },
  { id: "planter-4", room: "balcony", make: O.buildPlanterBox, x: -0.6, z: -11.94, still: true },
  { id: "balcony-tree", room: "balcony", make: O.buildPottedTree, x: -12.6, z: -11.7, shade: POT, round: true, still: true },
  { id: "plant-balcony-1", room: "balcony", make: () => D.buildOlive(), x: -7.7, z: -11.65, shade: POT, round: true, still: true },
  { id: "plant-balcony-2", room: "balcony", make: () => D.buildBirdOfParadise("terracotta"), x: -4.4, z: -11.6, shade: POT, round: true, still: true },
  { id: "plant-balcony-3", room: "balcony", make: () => D.buildArecaPalm("terracotta"), x: 5.2, z: -11.45, shade: POT, round: true, still: true },
  { id: "plant-balcony-4", room: "balcony", make: () => D.buildFiddleLeafFig("sage"), x: -15.95, z: -11.6, shade: POT, round: true, still: true },
  { id: "string-lights", room: "balcony", make: () => stringLights(2.6, 3), x: 5.5, z: -8.89, y: 1.9, ry: NORTH, wall: "north-glass" },
];
