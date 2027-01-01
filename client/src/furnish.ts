import * as THREE from "three";
import { mergeRoom, RoomGate, type RoomPiece } from "./furnishMerge";
import { MOVES } from "./furnishMoves";
import { PLACES, type Place } from "./furnishTable";
import { wallFaces, wingOf } from "./furnishWalls";
import type { Anchor, Piece } from "./parts/shared/kit";
import { BODY_R } from "./nav";
import { registerChair } from "./chairs";
import { OPENING_PLACES, OPENINGS, wallRects, type HomeOpening, type Point, type Rect, type RoomId } from "./plan";
import { ACTS, BESIDE, HANDS, MORE, type HandDef, type MoreDef } from "./furnishHands";
import type { PersonAction } from "./parts/characters/types";
import type { CatPlace, HomePlace, Who, WorldSpot } from "./sceneTypes";
import { FURNITURE_MODELS } from "./engine/assetManifest";
import { DECOR_IDS } from "./engine/decorateMode";

/* ------------------------------------------------------------------ */
/* Furnishes the home: places every piece of furnishTable.ts, works    */
/* out where people sit and stand from the pieces' own anchors, and    */
/* merges what never moves.                                            */
/*                                                                     */
/* For whoever animates the home:                                      */
/* - item.piece keeps all its functions (animate, acts, extras, parts, */
/*   setDish, screens); call them as before, the merged mesh follows.  */
/* - pieces marked loose in the table may be moved or hidden as a      */
/*   whole (piece.position in world numbers, piece.visible).           */
/* - foot basins: piece.userData.park and .soak are [x, z]: where they */
/*   wait and where the feet of the footSoak spots are.                */
/* - whoever sits on the round sofa turns round item.x, item.z.        */
/* ------------------------------------------------------------------ */

/** One placed piece. */
export interface HomeItem {
  id: string;
  piece: Piece;
  room: RoomId;
  x: number;
  y: number;
  z: number;
  /** Rotation around y; the piece's front (+z) turns with it. */
  ry: number;
  /** What the game calls it when tapped; empty for decoration. */
  label: string;
  /** Solid floor rectangles in world units; empty for rugs and things on walls or tables. */
  solid: Rect[];
  /** Everything the piece draws, in its own space, measured before it is merged. */
  bounds: THREE.Box3;
  /** What is said when it opens and shuts (furnishTable.ts). */
  opens?: readonly [string, string];
  /** What is said when somebody taps it. */
  line?: string;
  /** Moves a little by itself while the camera is near. */
  alive?: boolean;
  /** Plants and small lamps: can be tapped, but nobody needs their name on the screen when passing by. */
  quiet?: boolean;
}
export interface HomeBuild {
  group: THREE.Group;
  items: Record<string, HomeItem>;
  /** "sofa.tuan", "sofa.cat", …: every name in HOME_PEOPLE_SPOTS / HOME_CAT_SPOTS; "item:<piece>.<anchor>"; "door:<id>", "window:<id>". */
  spots: Record<string, WorldSpot>;
  /** Where the working hand goes at a spot, by what is done there ("*": whatever it is). World numbers. */
  hands: Record<string, Partial<Record<PersonAction | "*", V3>>>;
  /** What a hand does at `item:<id>.use` (plants are watered, lamps switched). */
  acts: Record<string, PersonAction>;
  /** Doors and windows that can be opened by hand. */
  openings: readonly HomeOpening[];
  /** All solid rectangles, for walking. */
  obstacles: Rect[];
  /** Objects to raycast for taps; userData.item holds the item id. */
  tapTargets: THREE.Object3D[];
  /** What hangs on a wall, by wall id of plan.ts: hide it together with a wall that drops low. */
  onWall: Record<string, THREE.Group>;
  /** Panels and tiles on the lower part of the walls, up to 0.94: they stay while a wall is at least 1.0 high.
      userData.at = [x, z] of the stretch of wall they belong to. */
  wallBase: THREE.Group[];
}

export type V3 = [number, number, number];
/** Turns a point of a piece's own space into the room's directions. */
const turn = (x: number, z: number, ry: number): Point =>
  [x * Math.cos(ry) + z * Math.sin(ry), z * Math.cos(ry) - x * Math.sin(ry)];
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Floor rectangles of a turned box. Pieces at an odd angle become a few narrow strips, not one wide box. */
function solidRects(at: Point, ry: number, [cx, cz, w, d]: readonly number[]): Rect[] {
  const quarter = Math.abs(Math.sin(ry * 2)) < 0.01;
  const n = quarter ? 1 : Math.max(2, Math.ceil(Math.max(w!, d!) / 0.24));
  const alongX = w! >= d!;
  const out: Rect[] = [];
  const s = Math.abs(Math.sin(ry)), c = Math.abs(Math.cos(ry));
  for (let i = 0; i < n; i++) {
    const o = ((i + 0.5) / n - 0.5) * (alongX ? w! : d!);
    const [px, pz] = turn(cx! + (alongX ? o : 0), cz! + (alongX ? 0 : o), ry);
    const pw = alongX ? w! / n : w!, pd = alongX ? d! : d! / n;
    const hx = (pw * c + pd * s) / 2, hz = (pw * s + pd * c) / 2;
    out.push([r3(at[0] + px - hx), r3(at[1] + pz - hz), r3(at[0] + px + hx), r3(at[1] + pz + hz)]);
  }
  return out;
}

interface Loose { slots?: { name: string; at: V3; ry: number }[]; burners?: V3[]; board?: V3; stools?: { at: V3; ry: number }[]; rects?: number[][] }
/** A place on another piece: a named slot, a burner, the board, a stool, or plain numbers. */
function slotOn(host: Piece, slot: string | V3): { at: V3; ry: number } {
  if (typeof slot !== "string") return { at: slot, ry: 0 };
  const u = host.userData as unknown as Loose;
  const n = Number(slot.split("-").pop());
  const named = u.slots?.find((s) => s.name === slot);
  if (named) return named;
  if (slot.startsWith("burner-") && u.burners) return { at: u.burners[n]!, ry: Math.PI / 2 };
  if (slot === "board" && u.board) return { at: u.board, ry: 0 };
  if (slot.startsWith("stool-") && u.stools) return u.stools[n]!;
  throw new Error(`no slot ${slot}`);
}

/* ---- where people and the cat go ---- */

/** [piece, anchor or point in the piece's space, changes] */
type SpotDef = readonly [item: string, where: string | V3, change?: Partial<Pick<WorldSpot, "pose">> & {
  /** Moves the anchor sideways (x) and forwards (z), in the piece's own space. */
  dx?: number; dz?: number; y?: number;
  /** Looks at this point of the piece instead of the anchor's own direction. */
  look?: Point; face?: number; approach?: Point;
}];
const stand = (x: number, z: number, look: Point): [V3, { pose: "stand"; look: Point }] => [[x, 0, z], { pose: "stand", look }];

/** From the middle of the pillow to the edge of the mattress. */
const PRONE = 0.18;
/** For the foot bath they sit at the front of the sofa, so that the feet reach the basins. */
const SOAK = 0.07;
const PEOPLE: Record<HomePlace, Record<Who, SpotDef>> = {
  bed: { tuan: ["bed", "lie-tuan"], shu: ["bed", "lie-shu"] },
  bedside: { tuan: ["bed", ...stand(-1.62, 0.45, [-1.62, 2])], shu: ["bed", ...stand(1.62, 0.45, [1.62, 2])] },
  // he lies near the edge, so that she reaches his back from where she stands
  cupping: { tuan: ["bed", "prone", { dx: PRONE, approach: [1.62, 0.35] }], shu: ["bed", "care-back"] },
  roundSofa: { tuan: ["round-sofa", "seat-tuan", { pose: "tuck" }], shu: ["round-sofa", "seat-shu", { pose: "tuck" }] },
  wardrobe: { tuan: ["wardrobe-tuan", "use"], shu: ["wardrobe-shu", "use"] },
  vanity: { tuan: ["vanity", "use-tuan"], shu: ["vanity", "use-shu"] },
  toilet: { tuan: ["toilet-tuan", "sit"], shu: ["toilet-shu", "sit"] },
  flush: { tuan: ["toilet-tuan", "lid"], shu: ["toilet-shu", "lid"] },
  shower: { tuan: ["shower", "shower-tuan"], shu: ["shower", "shower-shu"] },
  towel: { tuan: ["shower", "towel-tuan", { face: 0 }], shu: ["shower", "towel-shu", { face: 0 }] },
  spa: { tuan: ["spa-tub", "spa-tuan"], shu: ["spa-tub", "spa-shu"] },
  laundry: { tuan: ["washer", "stand-left"], shu: ["washer", ...stand(-0.66, 0.66, [0, 0.2])] },
  hang: { tuan: ["drying-rack", "stand-left"], shu: ["drying-rack", "stand-right"] },
  sofa: { tuan: ["sofa", "seat-tuan", { pose: "lounge" }], shu: ["sofa", "seat-shu", { pose: "lounge" }] },
  footSoak: { tuan: ["sofa", "seat-tuan", { dz: SOAK }], shu: ["sofa", "seat-shu", { dz: SOAK }] },
  balcony: { tuan: ["lounge-1", "seat", { pose: "lounge" }], shu: ["lounge-2", "seat", { pose: "lounge" }] },
  // the dishwasher's door comes down beside the sink: whoever helps stands at its far side
  sink: { tuan: ["kitchen-run", "sink-use"], shu: ["kitchen-run", ...stand(1.27, 0.57, [0.2, 0.1])] },
  // whoever helps is half turned to the one who works
  board: { tuan: ["island", "use-tuan"], shu: ["island", "use-shu", { dx: 0.04, look: [-0.2, 0.12] }] },
  stove: { tuan: ["kitchen-run", "stove-use"], shu: ["rice-cooker", "use", { look: [-0.42, 0.14] }] },
  rice: { tuan: ["rice-cooker", "use"], shu: ["rice-cooker", "use", { dx: -0.66, look: [-0.06, 0.12] }] },
  serve: { tuan: ["dining-set", ...stand(0.5, -0.74, [0.2, 0])], shu: ["dining-set", ...stand(0.5, 0.74, [0.2, 0])] },
  dining: { tuan: ["dining-set", "seat-tuan"], shu: ["dining-set", "seat-shu"] },
  fridge: { tuan: ["fridge", "use"], shu: ["fridge", "use", { dx: 0.4, look: [0.08, 0] }] },
  microwave: { tuan: ["microwave", "use"], shu: ["microwave", "use", { dx: 0.68, dz: 0.03, look: [0.34, 0.1] }] },
  drinks: { tuan: ["drinks-cart", "use-coffee", { dx: -0.33 }], shu: ["drinks-cart", "use-coffee", { dx: 0.33 }] },
  desk: { tuan: ["desk", "sit-tuan"], shu: ["desk", "sit-shu"] },
  guestBed: { tuan: ["guest-bed", "lie", { dx: -0.31, approach: [-1.02, -0.05] }], shu: ["guest-bed", "lie", { dx: 0.31, approach: [1.0, -0.05] }] },
  dumbbell: { tuan: ["yoga-mats", "tuan"], shu: ["yoga-mats", "shu"] },
  hoop: { tuan: ["yoga-mats", "tuan"], shu: ["yoga-mats", "shu"] },
  scale: { tuan: ["scale", "stand", { approach: [-0.1, -0.78] }], shu: ["scale", "beside", { dx: -0.08 }] },
  catPlay: { tuan: ["cushion-tuan", "sit", { pose: "tuck" }], shu: ["cushion-shu", "sit", { pose: "tuck" }] },
  // both look on while she eats; the food is poured at "item:food-bowls.pour"
  catFeed: { tuan: ["food-bowls", "watch-left"], shu: ["food-bowls", "watch-right", { pose: "crouch" }] },
  catScoop: { tuan: ["litter-box", "scoop", { pose: "crouch" }], shu: ["litter-box", [0.7, 0, 0.85], { pose: "stand", look: [0.05, 0.5] }] },
  entry: { tuan: ["doormat", ...stand(-0.33, -0.42, [-0.33, -3])], shu: ["doormat", ...stand(0.33, -0.42, [0.33, -3])] },
  // beside the crib (living room by day at 1.6,-2.0 south of the rug; master bed at night at -14.2,-2.1), facing the baby
  crib: { tuan: ["coffee-table", ...stand(-0.7, 1.15, [-0.85, 0.8])], shu: ["coffee-table", ...stand(-1.55, 1.0, [0, 0.9])] },
  cribNight: { tuan: ["bed", ...stand(-2.6, 2.45, [-2.6, 1.0])], shu: ["bed", ...stand(-2.6, 1.8, [-2.6, 1.0])] },
};
/** Feet of someone sitting on a seat, in front of the hips. */
const FEET = 0.5;

/** Only poses that both the cat and WorldSpot know; the scene may ask for "curl" or "loaf" instead. */
const CAT: Record<CatPlace, SpotDef> = {
  sofa: ["sofa", "cat", { pose: "side" }],
  roundSofa: ["round-sofa", "seat-cat", { pose: "sit" }],
  bed: ["bed", [0, 0.56, 0.72], { pose: "side", approach: [0, 1.6] }],
  nest: ["cat-bed", "cat", { pose: "side" }],
  dining: ["dining-set", [0.95, 0, -0.55], { pose: "sit", look: [0, 0] }],
  kitchen: ["island", [1.15, 0, 0.5], { pose: "sit", look: [-0.3, 0.6] }],
  desk: ["desk", [0, 0, 1.05], { pose: "sit", look: [0, 3] }],
  balcony: ["tea-table-1", [0, 0, -0.85], { pose: "sit", look: [0, -3] }],
  catPlay: ["leisure-rug", [0, 0.02, 0.05], { pose: "sit", look: [0, 3] }],
  catFeed: ["food-bowls", "cat"],
  catTunnel: ["cat-tunnel", "cat-in"],
  catTunnelEnd: ["cat-tunnel", "cat-out"],
  catScratch: ["scratch-tree", "scratch"],
  catCome: ["leisure-rug", ...stand(0, 0.38, [0, -1])],
};

function resolve(items: Record<string, HomeItem>, name: string, [id, where, o = {}]: SpotDef): WorldSpot {
  const it = items[id];
  if (!it) throw new Error(`${name}: no piece ${id}`);
  let a: Pick<Anchor, "at" | "facing" | "approach"> & { pose: WorldSpot["pose"] };
  if (typeof where === "string") {
    const found = it.piece.userData.piece.anchors.find((q) => q.name === where);
    if (!found) throw new Error(`${name}: ${id} has no anchor ${where}`);
    a = found;
  } else a = { at: where, facing: 0, pose: "stand", approach: [where[0], where[2]] };
  const dx = o.dx ?? 0, dz = o.dz ?? 0;
  const lx = a.at[0] + dx, lz = a.at[2] + dz;
  const face = o.look ? Math.atan2(o.look[0] - lx, o.look[1] - lz) : o.face ?? a.facing;
  const pose = o.pose ?? a.pose;
  const [wx, wz] = turn(lx, lz, it.ry);
  const upright = pose === "stand" || pose === "crouch" || a.pose === "stand";
  // someone standing on open floor walks straight to the place itself
  const [ax, az] = o.approach ?? (upright && a.at[1] < 0.02 ? [lx, lz] : [a.approach[0] + dx, a.approach[1]]);
  const [bx, bz] = turn(ax, az, it.ry);
  return {
    x: r3(it.x + wx), y: r3(it.y > 0.3 && upright ? 0 : it.y + a.at[1]), z: r3(it.z + wz),
    facing: r3(face + it.ry), pose, approach: [r3(it.x + bx), r3(it.z + bz)],
  };
}

/* ---- taps ---- */

/** Units of the long pieces that the game knows by their own name: box [x, y, z, w, h, d] in the piece's space. */
function unitTargets(items: Record<string, HomeItem>): [string, string, number[]][] {
  const run = items["kitchen-run"]!, u = run.piece.userData as unknown as Loose;
  const anchor = (n: string) => run.piece.userData.piece.anchors.find((a) => a.name === n)!;
  const [sx] = anchor("sink-use").at, [dish] = anchor("dishwasher-use").at, b = u.burners!;
  const mid = (i: 0 | 2) => (b[0]![i] + b[3]![i]) / 2;
  return [
    ["kitchen-run", "水槽水龍頭", [sx, 0.62, 0.02, 0.7, 0.98, 0.66]],
    ["kitchen-run", "洗碗機", [dish, 0.4, 0.02, 0.64, 0.74, 0.62]],
    ["kitchen-run", "煮飯區", [mid(0), 0.5, mid(2), 0.66, 0.78, 0.74]],
    ["drinks-cart", "燒水器", [-0.54, 1.05, 0, 0.5, 0.56, 0.62]],
    ["drinks-cart", "咖啡機", [0, 1.12, 0, 0.56, 0.7, 0.62]],
    ["drinks-cart", "奶茶站", [0.55, 1.05, 0, 0.52, 0.56, 0.62]],
  ];
}
const PROXY = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const UNIT = new THREE.BoxGeometry(1, 1, 1);
function proxy(parent: THREE.Object3D, item: string, label: string, [x, y, z, w, h, d]: number[]): THREE.Mesh {
  const m = new THREE.Mesh(UNIT, PROXY);
  m.position.set(x!, y!, z!);
  m.scale.set(w!, h!, d!);
  m.visible = false; // never drawn; a raycast still finds it
  m.userData.item = item;
  m.userData.label = label;
  m.name = `tap-${item}`;
  parent.add(m);
  return m;
}

export function buildFurniture(): HomeBuild {
  const steps = furnishSteps();
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
  }
}
/** The same in small steps (yields 0..1), so that a loading screen can keep moving in between. */
export function* furnishSteps(): Generator<number, HomeBuild> {
  const group = new THREE.Group();
  group.name = "furniture";
  const items: Record<string, HomeItem> = {};
  const onWall: Record<string, THREE.Group> = {};
  const wallBase: THREE.Group[] = [];
  const shades: Shade[] = [];
  const rooms = new Map<string, { gate: RoomGate; list: RoomPiece[] }>();
  const roomOf = (key: string): { gate: RoomGate; list: RoomPiece[] } => {
    let r = rooms.get(key);
    if (!r) {
      const gate = new RoomGate(key);
      group.add(gate);
      rooms.set(key, (r = { gate, list: [] }));
    }
    return r;
  };
  /** What hangs on the walls of one wing becomes one mesh; each stretch of wall carries its own part of it. */
  const wing = (room: RoomId) => roomOf(`walls-${wingOf(room)}`).list;
  const hang = (room: RoomId, wall: string): THREE.Group => {
    const holder = (onWall[wall] ??= new THREE.Group());
    holder.name = `on-${wall}`;
    if (!holder.parent) group.add(holder);
    const name = `${room}@${wall}`;
    let own = holder.children.find((q) => q.name === name) as THREE.Group | undefined;
    if (!own) {
      own = new THREE.Group();
      own.name = name;
      holder.add(own);
    }
    return own;
  };

  let done = 0;
  /** Places where one crouches: the anchors only know standing and sitting. */
  const bent = new Set<string>();
  for (const p of PLACES) {
    yield (done++ / PLACES.length) * 0.8;
    const piece = atRest(p.make());
    let { x, z } = p, y = p.y ?? 0, ry = p.ry ?? 0;
    if (p.on) {
      const host = items[p.on[0]]!;
      const s = slotOn(host.piece, p.on[1]);
      const [dx, dz] = turn(s.at[0], s.at[2], host.ry);
      x = host.x + dx; z = host.z + dz; y = host.y + s.at[1]; ry = host.ry + s.ry + (p.on[2] ?? 0);
    }
    piece.position.set(x, y, z);
    piece.rotation.y = ry;
    if (p.scale) piece.scale.set(p.scale, 1, p.scale);
    piece.userData.item = p.id;
    if (p.still) delete piece.userData.animate;
    const info = piece.userData.piece;
    const beside = BESIDE[p.id], places: Record<string, MoreDef> = { ...(beside && { use: [...beside, 0, 0] }), ...MORE[p.id] };
    for (const [name, [ax, az, lx, lz, pose]] of Object.entries(places)) {
      const own: Anchor = { name, at: [ax, 0, az], facing: Math.atan2(lx - ax, lz - az), pose: "stand", approach: [ax, az] };
      const old = info.anchors.findIndex((a) => a.name === name);
      if (old < 0) info.anchors.push(own); else info.anchors[old] = own;
      if (pose) bent.add(`item:${p.id}.${name}`);
    }
    if (p.sit) for (const a of info.anchors) a.pose = (p.sit[a.name] ?? a.pose) as Anchor["pose"];
    const home: RoomPiece = {
      piece, known: MOVES[p.id], make: () => atRest(p.make()), loose: Boolean(p.loose || FURNITURE_MODELS[p.id] || DECOR_IDS.has(p.id)), still: p.still ?? false,
      cast: !p.wall && info.height > 0.13 && !(y > 0.3 && info.height < 0.5),
      skipMerge: Boolean(FURNITURE_MODELS[p.id]),
    };
    if (p.wall) hang(p.room, p.wall).add(piece), wing(p.room).push({ ...home, carrier: piece.parent! });
    else {
      const { gate, list } = roomOf(p.room);
      gate.body.add(piece);
      list.push(home);
    }
    const it: HomeItem = {
      id: p.id, piece, room: p.room, x: r3(x), y: r3(y), z: r3(z), ry, label: p.label ?? (GREEN.test(p.id) ? "盆栽" : beside || SWITCHED.has(p.id) ? "燈" : ""), solid: solidOf(p, piece, [x, z], y, ry), bounds: boundsOf(piece),
      ...(p.opens && { opens: p.opens }), ...(p.line && { line: p.line }), ...(p.alive && { alive: true }),
      ...((!p.label && (beside || GREEN.test(p.id))) && { quiet: true }),
    };
    items[p.id] = it;
    if (p.shade !== false && it.solid.length) {
      const rects = (piece.userData as unknown as Loose).rects;
      const [w, d] = p.shade || info.footprint;
      for (const [rx, rz, rw, rd] of p.shade || !rects ? [[0, 0, w, d]] : rects) {
        const [dx, dz] = turn(rx!, rz!, ry);
        shades.push({ x: x + dx, z: z + dz, w: rw!, d: rd!, ry, round: p.round ?? false, y: 0 });
      }
    }
  }
  for (const f of wallFaces()) {
    yield 0.8;
    const face = f.make(), stretch = new THREE.Group();
    stretch.name = `${f.room}@${f.wall}-base`;
    stretch.userData.at = [f.x, f.z];
    face.position.set(f.x, 0, f.z);
    face.rotation.y = f.ry;
    stretch.add(face);
    group.add(stretch);
    wallBase.push(stretch);
    wing(f.room).push({ piece: face, make: f.make, loose: false, still: true, cast: false, carrier: stretch });
  }

  /* Chairs that pull out to sit on: the four dining chairs and the two
     desk chairs. Registered before the room merge; mv-/loose bones
     keep the groups movable afterwards. */
  const diningSet = items["dining-set"];
  const chairGroups = (diningSet?.piece.userData.chairGroups ?? []) as THREE.Object3D[];
  for (const cg of chairGroups) registerChair(cg, [0, 0.01], 0, 0.72);
  for (const id of ["desk-chair-tuan", "desk-chair-shu"]) {
    const it = items[id];
    if (it) registerChair(it.piece, [0, 0.08], 0, 0.82);
  }

  const spots: Record<string, WorldSpot> = {};
  for (const [place, who] of Object.entries(PEOPLE)) for (const k of ["tuan", "shu"] as const) spots[`${place}.${k}`] = resolve(items, `${place}.${k}`, who[k]);
  for (const [place, def] of Object.entries(CAT)) spots[`${place}.cat`] = resolve(items, `${place}.cat`, def);
  for (const it of Object.values(items)) {
    for (const a of it.piece.userData.piece.anchors) spots[`item:${it.id}.${a.name}`] = resolve(items, it.id, [it.id, a.name]);
  }
  for (const name of bent) spots[name]!.pose = "crouch";
  for (const [name, { hand: _hand, ...spot }] of Object.entries(OPENING_PLACES)) spots[name] = { ...spot };
  const hands: HomeBuild["hands"] = {};
  for (const [name, { hand }] of Object.entries(OPENING_PLACES)) hands[name] = { "*": hand.map(r3) as V3 };
  for (const [name, by] of Object.entries(HANDS)) {
    const own: HomeBuild["hands"][string] = (hands[name] = {});
    for (const [action, [id, hx, hy, hz]] of Object.entries(by) as [PersonAction, HandDef][]) {
      const it = items[id]!, [wx, wz] = turn(hx, hz, it.ry);
      own[action] = [r3(it.x + wx), r3(it.y + hy), r3(it.z + wz)];
    }
  }
  // whatever else one stands at: the hand goes to what is right in front
  for (const it of Object.values(items)) {
    const { anchors, height } = it.piece.userData.piece, tall = it.y + (it.bounds.max.y - 0);
    for (const a of anchors) {
      const name = `item:${it.id}.${a.name}`, s = spots[name]!;
      if (hands[name] || s.pose !== "stand" || !/use|flush|open/.test(a.name)) continue;
      const floor = it.y < 0.1, y = GREEN.test(it.id) ? it.y + Math.min(0.7, tall * 0.45) : floor ? Math.min(0.9, height * 0.72) : it.y + 0.12;
      const near = GREEN.test(it.id) || BESIDE[it.id] || !floor;
      hands[name] = { "*": near ? [it.x, r3(y), it.z] : [r3(s.x + Math.sin(s.facing) * 0.36), r3(y), r3(s.z + Math.cos(s.facing) * 0.36)] };
    }
  }
  const acts: Record<string, PersonAction> = { ...ACTS };
  for (const id of Object.keys(items)) if (GREEN.test(id)) acts[id] = "waterPlant"; else if (BESIDE[id] || SWITCHED.has(id) || id === "floor-lamp") acts[id] = "press";
  // "use" without a place of that name means the first one a person can take
  for (const it of Object.values(items)) {
    const first = it.piece.userData.piece.anchors.find((a) => !a.name.startsWith("cat"));
    if (first && !hands[`item:${it.id}.use`]) hands[`item:${it.id}.use`] = hands[`item:${it.id}.${first.name}`] ?? {};
  }
  // a chair's own way in may be covered by its neighbour: step further out until there is floor
  const obstacles = Object.values(items).flatMap((i) => i.solid);
  const solids = [...obstacles, ...wallRects()];
  for (const [name, s] of Object.entries(spots)) {
    if (!name.startsWith("item:")) continue;
    const dx = s.approach[0] - s.x, dz = s.approach[1] - s.z, len = Math.hypot(dx, dz);
    const ux = len > 0.05 ? dx / len : Math.sin(s.facing), uz = len > 0.05 ? dz / len : Math.cos(s.facing);
    for (let k = 0; k <= 1; k += 0.1) {
      const q: Point = [r3(s.approach[0] + ux * k), r3(s.approach[1] + uz * k)];
      if (isFree(solids, q)) { s.approach = q; break; }
    }
  }
  // the basins wait in view at the rug's south-east edge and come to the feet when they are needed
  for (const who of ["tuan", "shu"] as const) {
    const b = items[`foot-basin-${who}`]!, s = spots[`footSoak.${who}`]!;
    b.piece.userData.park = [b.x, b.z];
    b.piece.userData.soak = [r3(s.x + Math.sin(s.facing) * FEET), r3(s.z + Math.cos(s.facing) * FEET)];
  }

  const addTargets = targets(items); // measured while the pieces still have their own meshes
  group.updateMatrixWorld(true);
  done = 0;
  for (const [key, r] of rooms) {
    yield 0.8 + (done++ / rooms.size) * 0.2;
    mergeRoom(r.gate, group, r.list, key.startsWith("walls") ? 0.1 : 0.9);
  }
  const tapTargets = addTargets();
  for (const p of PLACES) if (p.hidden) items[p.id]!.piece.visible = false;
  const rugs = Object.values(items).filter((i) => /rug/.test(i.id) && !i.y);
  for (const q of shades) q.y = shadeHeight(rugs, q.x, q.z);
  group.add(softShadows(shades));
  return { group, items, spots, hands, acts, openings: OPENINGS, obstacles, tapTargets, onWall, wallBase };
}

/** Some pieces show their water or steam until they are told once that they are off. */
export function atRest(p: Piece): Piece {
  p.userData.animate?.(0, 0);
  return p;
}

interface Shade { x: number; z: number; w: number; d: number; ry: number; round: boolean; y: number }
/** Soft dark rims where furniture touches the floor: one mesh for the whole home. Every patch is a grid of nine fields, the
    middle one full and the others fading out over a rim of the same width, whatever the size of the piece. */
function softShadows(list: readonly Shade[]): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const { x, z, w, d, ry, round, y } of list) {
    const least = Math.min(w, d), rim = Math.min(0.3, 0.13 + least * 0.3) + (round ? least * 0.16 : 0), core = round ? 0.32 : 0.5;
    const first = pos.length / 3, u = [-w * core - rim, -w * core, w * core, w * core + rim], v = [-d * core - rim, -d * core, d * core, d * core + rim];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const [dx, dz] = turn(u[i]!, v[j]!, ry);
      pos.push(x + dx, y, z + dz);
      uv.push(i % 3 ? 0 : 1, j % 3 ? 0 : 1);
      if (i < 3 && j < 3) {
        const k = first + j * 4 + i;
        // cut the corner fields so that the fade runs round the corner
        if (i === j) idx.push(k, k + 4, k + 5, k, k + 5, k + 1);
        else idx.push(k, k + 4, k + 1, k + 1, k + 4, k + 5);
      }
    }
  }
  const N = 32, data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const r = Math.min(1, Math.hypot(i, j) / (N - 1.5)), a = 1 - r * r * (3 - 2 * r);
    data.set([255, 255, 255, Math.round(255 * a ** 1.35)], (j * N + i) * 4);
  }
  const fade = new THREE.DataTexture(data, N, N);
  fade.magFilter = fade.minFilter = THREE.LinearFilter;
  fade.needsUpdate = true;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ color: "#38281a", map: fade, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.name = "contact-shadows";
  const mesh = new THREE.Mesh(g, m);
  mesh.name = "contact-shadows";
  mesh.renderOrder = 1;
  mesh.raycast = () => undefined;
  return mesh;
}
/** What stands on a rug throws its soft shadow on the rug, a little higher than the floor. */
function shadeHeight(rugs: readonly HomeItem[], x: number, z: number): number {
  let y = 0.011;
  for (const r of rugs) {
    const [dx, dz] = turn(x - r.x, z - r.z, -r.ry), k = r.piece.scale.x;
    const w = r.bounds.max.x * k, d = r.bounds.max.z * k;
    // a round one: things near its corners stand on the floor
    if (Math.abs(dx) < w - 0.05 && Math.abs(dz) < d - 0.05 && (!ROUND_RUG.test(r.id) || Math.hypot(dx / w, dz / d) < 1)) y = Math.max(y, 0.042, r.bounds.max.y + 0.006); // (clearing.ts leaves what lies below 0.04 on a rug)
  }
  return y;
}
const ROUND_RUG = /round|reading|fitting|leisure/;

/** Everything that wants water, and lamps that have their own place to stand. */
const GREEN = /^(plant-|planter-|balcony-tree|guest-plant-stand)/, SWITCHED = new Set(["reading-lamp", "console-lamp", "guest-nightstand-lamp"]);

const SEEN = new THREE.Box3(), REL = new THREE.Matrix4();
function boundsOf(piece: Piece): THREE.Box3 {
  const out = new THREE.Box3();
  piece.updateMatrixWorld(true);
  REL.copy(piece.matrixWorld).invert();
  piece.traverseVisible((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isMesh) return;
    if (m.isInstancedMesh) m.computeBoundingBox(); else m.geometry.computeBoundingBox();
    out.union(SEEN.copy((m.isInstancedMesh ? m.boundingBox : m.geometry.boundingBox)!).applyMatrix4(m.matrixWorld).applyMatrix4(REL));
  });
  return out;
}

function solidOf(p: Place, piece: Piece, at: Point, y: number, ry: number): Rect[] {
  const info = piece.userData.piece;
  if (p.soft || p.wall || y > 0.05 || (info.mount ?? "floor") !== "floor" || !info.footprint[0]) return [];
  const rects = p.rects ?? (piece.userData as unknown as Loose).rects ?? [[0, 0, ...info.footprint]];
  return rects.flatMap((r) => solidRects(at, ry, r));
}

const isFree = (solids: readonly Rect[], [x, z]: Point) =>
  solids.every(([x1, z1, x2, z2]) => Math.hypot(Math.max(x1 - x, 0, x - x2), Math.max(z1 - z, 0, z - z2)) >= BODY_R);

/** Pieces with something behind or on them that has a tap of its own: only up to this height. */
const FLAT_TAP: Record<string, number> = { "drinks-cart": 0.77, bed: 0.6, "guest-bed": 0.6, "stage-lights": 0.1, "dressing-island": 0.8 };
/** Simple boxes to tap on. Small things get a little more room for a finger. */
function targets(items: Record<string, HomeItem>): () => THREE.Object3D[] {
  const boxes: [THREE.Object3D, string, string, number[]][] = [];
  const inner = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3(), part = new THREE.Box3(), rel = new THREE.Matrix4();
  for (const it of Object.values(items)) {
    if (!it.label) continue;
    const { piece } = it, info = piece.userData.piece;
    const rects = (piece.userData as unknown as Loose).rects;
    if (rects) {
      const h = it.id === "sofa" ? 0.62 : info.height * 0.76;
      for (const [x, z, w, d] of rects) boxes.push([piece, it.id, it.label, [x!, h / 2, z!, w!, h, d!]]);
      continue;
    }
    inner.makeEmpty();
    piece.updateMatrixWorld(true);
    piece.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || !m.visible) return;
      m.geometry.computeBoundingBox();
      rel.copy(piece.matrixWorld).invert().multiply(m.matrixWorld);
      inner.union(part.copy(m.geometry.boundingBox!).applyMatrix4(rel));
    });
    const [fw, fd] = info.footprint;
    if (fw) { // doors, tails and steam reach beyond the piece itself
      inner.min.x = Math.max(inner.min.x, -fw / 2); inner.max.x = Math.min(inner.max.x, fw / 2);
      inner.min.z = Math.max(inner.min.z, -fd / 2); inner.max.z = Math.min(inner.max.z, fd / 2);
      inner.max.y = Math.min(inner.max.y, FLAT_TAP[it.id] ?? info.height + 0.05);
    }
    inner.getSize(size); inner.getCenter(mid);
    const pad = (v: number) => Math.max(v, 0.44);
    boxes.push([piece, it.id, it.label, [mid.x, mid.y, mid.z, pad(size.x), Math.max(size.y, 0.3), pad(size.z)]]);
  }
  for (const [id, label, box] of unitTargets(items)) boxes.push([items[id]!.piece, id, label, box]);
  const out: THREE.Object3D[] = [];
  const screens = (items.fridge!.piece.userData as unknown as { screens: Record<string, THREE.Object3D> }).screens;
  for (const [name, id, label] of [["calendar", "fridge-calendar", "冰箱日曆"], ["recipe", "fridge-recipe", "一周菜譜"]] as const) {
    const s = screens[name]!;
    s.userData.item = id;
    s.userData.label = label;
    out.push(s);
  }
  return () => out.concat(boxes.map((b) => proxy(...b)));
}
