import * as THREE from "three";
import { CatActor, type CatCompany } from "./catActor";
import type { HomeBuild, HomeItem } from "./furnish";
import { besideCat, inFrontOf, meetHalfway, through, turnTo, wrap, type Floor, type Spot3 } from "./live";
import { KEEP_APART, Mover, pathLength, type Body } from "./mover";
import { NavGrid } from "./nav";
import { HOME, WALLS, roomAt, wallRects, type Point, type Rect } from "./plan";
import { getPlace, placeIfBuilt, PLACE_ORIGIN, type SpotLive } from "./places";
import { buildShu, buildTuan } from "./parts/characters";
import { buildExtra } from "./parts/characters/extras";
import { isInfluencer } from "./xhs";
import { bellyScale, getPregnancyVisual, personalityById } from "./pregnancy";
import { effectsLayer, type Effect, type EffectPool } from "./parts/effects/effects";
import {
  CONTACT, type ActionOptions, type Effects, type Expression, type Held, type Look,
  type OutfitId, type PersonAction, type PersonCharacter, type PersonPose, type WorldAnchor,
} from "./parts/characters/types";
import type { TvMood } from "./tv";
import { isSoup, type ActorScene, type Errand, type PlaceId, type Scene3D, type SpotId, type Using, type Who, type WorldSpot } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* Where the two people are: turns the named spots of a scene into      */
/* walking, sitting down, getting up and doing things. Whatever they do */
/* is done at the thing itself: first there, then turned to it, then    */
/* the hands. libie is in catActor.ts.                                 */
/* ------------------------------------------------------------------ */

export { CatActor } from "./catActor";

export type AreaId = "home" | PlaceId;
export interface Area {
  id: AreaId;
  bounds: Rect;
  nav: NavGrid;
}
const OUTFITS: readonly OutfitId[] = ["home", "outing", "sport", "pajamas", "formal"];
const NO_EFFECTS: Effects = {
  swim: false, sweat: false, zzz: false, foam: false, sparkles: false, mask: false, towel: false, headTowel: false, cupping: false, cupMarks: false,
  tears: false, hearts: false, guasha: false, shaMarks: false, needles: false,
};
/** Face and floating extras for each kind of programme. */
const TV_FACE: Record<TvMood, { face: Expression | null; fx: Effects }> = {
  laugh: { face: "laugh", fx: {} },
  cry: { face: "cry", fx: { tears: true } },
  scared: { face: "scared", fx: { sweat: true } },
  love: { face: "love", fx: { hearts: true } },
  star: { face: "love", fx: { hearts: true, sparkles: true } },
  moved: { face: "moved", fx: { tears: true } },
  excited: { face: "excited", fx: { sparkles: true } },
  smile: { face: "smile", fx: {} },
  calm: { face: null, fx: {} },
  focus: { face: "focus", fx: {} },
};
const NAP: Effects = { zzz: true };
const TAU = Math.PI * 2;

/* ---------------- floors and spots ---------------- */

interface Found {
  area: AreaId;
  spot: WorldSpot;
  /** The place is not built yet. */
  standIn?: boolean;
}

export class World {
  private readonly areas = new Map<AreaId, Area>();
  private readonly spots = new Map<string, { area: AreaId; spot: WorldSpot } | null>();
  private readonly solid: Rect[];
  private catGrid: NavGrid | null = null;
  private robotGrid: NavGrid | null = null;

  constructor(readonly home: HomeBuild) {
    const living = WALLS.find((w) => w.id === "living-east")!;
    // the corner north of the leisure room is outside the house, not balcony
    this.solid = [...home.obstacles, ...wallRects(), [living.at, HOME.z1, HOME.x2, HOME.north]];
    const bounds: Rect = [HOME.x1, HOME.z1, HOME.x2, HOME.z2];
    this.areas.set("home", { id: "home", bounds, nav: new NavGrid(bounds, this.solid) });
    for (const w of WALLS) for (const o of w.openings) {
      const key = home.openings.find((q) => q.id === o.id);
      if (key && o.kind !== "open") this.doorways.push({ id: o.id, axis: w.axis, at: w.at, from: o.from, to: o.to, action: key.action });
    }
  }
  /** One search for a way per frame is enough: two at once would be felt on a phone. */
  private searches = 0;
  newFrame(): void { this.searches = 0; }
  maySearch(): boolean { return this.searches++ === 0; }

  private readonly doorways: { id: string; axis: "x" | "z"; at: number; from: number; to: number; action: PersonAction }[] = [];
  /** The shut door somebody is about to walk through: how a hand opens it. `busy`: the hand is on it already. */
  doorAhead(p: { x: number; z: number }, heading: number, doors: Doors | null, busy: boolean, except: string | null = null): PersonAction | null {
    for (const d of this.doorways) {
      if (d.id === except) continue; // that one is what they are going for
      const across = (d.axis === "x" ? p.z : p.x) - d.at;
      const along = d.axis === "x" ? p.x : p.z;
      const dist = Math.abs(across);
      if (dist > 0.95 || dist < 0.3 || along < d.from || along > d.to) continue;
      const way = d.axis === "x" ? Math.cos(heading) : Math.sin(heading);
      if (way * across > -0.6 * dist) continue; // along the wall, or away from it
      if (!busy && doors?.isOpen(d.id)) continue;
      return d.action;
    }
    return null;
  }

  /** The floor of an area, for places that are looked for on the spot. */
  floorOf(id: AreaId): Floor {
    const nav = this.area(id).nav;
    if (id !== "home") return { open: (x, z) => !nav.blocked(x, z), together: () => true };
    const room = (x: number, z: number) => { const r = roomAt(x, z); return r === "hall" ? "kitchen" : r; };
    return { open: (x, z) => this.reachable(x, z), together: (ax, az, bx, bz) => room(ax, az) === room(bx, bz) };
  }
  get catNav(): NavGrid {
    return (this.catGrid ??= new NavGrid(this.area("home").bounds, this.solid, 0.14));
  }
  get robotNav(): NavGrid {
    return (this.robotGrid ??= new NavGrid(this.area("home").bounds, this.solid, 0.21));
  }
  area(id: AreaId): Area {
    let a = this.areas.get(id);
    if (!a) {
      const p = placeIfBuilt(id as PlaceId);
      if (!p) return this.standIn(id as PlaceId);
      this.areas.set(id, (a = { id, bounds: p.bounds, nav: new NavGrid(p.bounds, p.obstacles) }));
    }
    return a;
  }
  /** A few steps of empty floor for whoever is at a place that nobody has looked at yet: it is only built when it is needed. */
  private readonly standIns = new Map<PlaceId, Area>();
  private standIn(id: PlaceId): Area {
    let a = this.standIns.get(id);
    if (!a) {
      const [x, z] = PLACE_ORIGIN[id];
      const bounds: Rect = [x - 2, z - 2, x + 2, z + 2];
      this.standIns.set(id, (a = { id, bounds, nav: new NavGrid(bounds, []) }));
    }
    return a;
  }
  /** Height of the floor under someone: 0 at home, steps and slopes in some places. */
  floorY(id: AreaId, x: number, z: number): number {
    return id === "home" ? 0 : (placeIfBuilt(id)?.floorAt?.(x, z) ?? 0);
  }
  /** Which area a floor point belongs to: the places stand far from the home, in a row. */
  areaAt(x: number): AreaId {
    let best: AreaId = "home";
    let d = Math.abs(x);
    for (const id of Object.keys(PLACE_ORIGIN) as PlaceId[]) {
      const q = Math.abs(x - PLACE_ORIGIN[id][0]);
      if (q < d) { d = q; best = id; }
    }
    return best;
  }

  /** A named spot in world numbers; null when nothing carries that name. */
  resolve(id: SpotId): Found | null {
    const place = id.startsWith("item:") || !id.includes("/") ? null : (id.slice(0, id.indexOf("/")) as PlaceId);
    if (place && !placeIfBuilt(place)) {
      const x = PLACE_ORIGIN[place][0] + (id.endsWith("tuan") ? -0.45 : 0.45);
      const z = PLACE_ORIGIN[place][1];
      return { area: place, spot: { x, y: 0, z, facing: 0, pose: "stand", approach: [x, z] }, standIn: true };
    }
    let r = this.spots.get(id);
    if (r === undefined) this.spots.set(id, (r = this.find(id)));
    return r;
  }
  /** The side of a door they are on, or get to first: nobody walks through it to open it. */
  openingSide(id: string, p: { x: number; z: number }): string {
    const o = this.home.openings.find((q) => q.key === id || q.back === id);
    const a = o && this.home.spots[o.key];
    const b = o?.back && this.home.spots[o.back];
    if (!a || !b) return id;
    const { together } = this.floorOf("home");
    const here = together(p.x, p.z, a.x, a.z);
    if (here !== together(p.x, p.z, b.x, b.z)) return here ? o.key : o.back!;
    const { nav } = this.area("home");
    const way = (s: WorldSpot) => { const path = nav.findPath([p.x, p.z], s.approach); return path ? pathLength(p, path) : Math.hypot(s.x - p.x, s.z - p.z) + 50; };
    return way(b) < way(a) ? o.back! : o.key;
  }
  private find(id: string): { area: AreaId; spot: WorldSpot } | null {
    if (id.startsWith("item:")) {
      const spot = this.itemSpot(id.slice(5));
      return spot && { area: "home", spot };
    }
    const cut = id.indexOf("/");
    if (cut < 0) {
      const spot = this.home.spots[id];
      return spot ? { area: "home", spot } : null;
    }
    const place = id.slice(0, cut) as PlaceId;
    const key = id.slice(cut + 1);
    const who = key.slice(key.lastIndexOf(".") + 1);
    const { spots, framing } = getPlace(place);
    const spot = spots[key] ?? spots[`main.${who}`];
    if (spot) return { area: place, spot };
    const side = who === "tuan" ? -0.45 : 0.45;
    const [x, z] = this.area(place).nav.nearestOpen([framing.target.x + side, framing.target.z]) ?? [framing.target.x, framing.target.z];
    return { area: place, spot: { x, y: 0, z, facing: 0, pose: "stand", approach: [x, z] } };
  }

  /** A point of a piece's own space in the room. False when there is no such piece. */
  pointOn(id: string, x: number, y: number, z: number, out: THREE.Vector3): boolean {
    const it = this.home.items[id];
    if (!it) return false;
    const cos = Math.cos(it.ry);
    const sin = Math.sin(it.ry);
    out.set(it.x + x * cos + z * sin, it.y + y, it.z - x * sin + z * cos);
    return true;
  }

  /** "shoe-cabinet.use": an anchor of one piece; without a name the place to use it from, or the floor in front. */
  itemSpot(ref: string): WorldSpot | null {
    const dot = ref.indexOf(".");
    const item = this.home.items[dot < 0 ? ref : ref.slice(0, dot)];
    if (!item) return null;
    const cos = Math.cos(item.ry);
    const sin = Math.sin(item.ry);
    const at = (x: number, z: number): Point => [item.x + x * cos + z * sin, item.z - x * sin + z * cos];
    const { footprint } = item.piece.userData.piece;
    // libie's own places are not for people
    const anchors = item.piece.userData.piece.anchors.filter((q) => !q.name.startsWith("cat") && q.name !== "scratch" && !(q.pose === "sleep" && q.name !== "lie"));
    const name = dot < 0 ? "use" : ref.slice(dot + 1);
    const a = anchors.find((q) => q.name === name) ?? anchors.find((q) => q.name === "use") ?? anchors[0];
    if (!a) return this.before(item, at(0, footprint[1] / 2 + 0.4));
    const [x, z] = at(a.at[0], a.at[2]);
    // on the floor, but behind something: as near as one can get
    if (a.pose === "stand" && a.at[1] < 0.02 && !this.reachable(x, z)) return this.before(item, [x, z]);
    const known = this.home.spots[`item:${item.id}.${a.name}`];
    if (known) return known;
    const approach = at(a.approach[0], a.approach[1]);
    return { x, y: a.pose === "stand" ? a.at[1] : item.y + a.at[1], z, facing: wrap(a.facing + item.ry), pose: a.pose, approach };
  }

  /** Free floor nearest to a point, looking at the piece. */
  private before(item: HomeItem, near: Point): WorldSpot | null {
    let best: Point | null = null;
    for (let r = 0; r < 2.4 && !best; r += 0.15) {
      let bestD = Infinity;
      for (let k = 0; k < (r ? 16 : 1); k++) {
        const p: Point = [near[0] + Math.sin((k / 16) * TAU) * r, near[1] + Math.cos((k / 16) * TAU) * r];
        const d = Math.hypot(p[0] - item.x, p[1] - item.z);
        if (d < bestD && roomAt(p[0], p[1]) === item.room && this.reachable(p[0], p[1])) { bestD = d; best = p; }
      }
    }
    return best && { x: best[0], y: 0, z: best[1], facing: wrap(Math.atan2(item.x - best[0], item.z - best[1])), pose: "stand", approach: best };
  }

  /** Floor of the home that can be walked to: not a pocket between a lamp and a wall. */
  private floor: Set<number> | null = null;
  private reachable(x: number, z: number): boolean {
    const { nav, bounds } = this.area("home");
    if (nav.blocked(x, z)) return false;
    const step = 0.16;
    const row = 1000;
    const cell = (v: number, from: number) => Math.round((v - from) / step);
    if (!this.floor) {
      const seen = (this.floor = new Set<number>());
      const start = nav.nearestOpen([0.2, -2.4]) ?? [0.2, -2.4];
      const queue = [cell(start[1], bounds[1]) * row + cell(start[0], bounds[0])];
      seen.add(queue[0]!);
      for (let i = 0; i < queue.length; i++) {
        const c = queue[i]! % row;
        const r = Math.floor(queue[i]! / row);
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const key = (r + dr) * row + c + dc;
          if (seen.has(key) || c + dc < 0 || r + dr < 0 || nav.blocked(bounds[0] + (c + dc) * step, bounds[1] + (r + dr) * step)) continue;
          seen.add(key);
          queue.push(key);
        }
      }
    }
    const c = cell(x, bounds[0]);
    const r = cell(z, bounds[1]);
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (this.floor.has((r + dr) * row + c + dc)) return true;
    return false;
  }

  /** Like findPath, but when there is no way through it leads as close as one can walk. */
  route(nav: NavGrid, from: Point, to: Point): Point[] | null {
    const direct = nav.findPath(from, to);
    if (direct) return direct;
    const start = nav.nearestOpen(from);
    if (!start) return null;
    const step = 0.3;
    const seen = new Set<string>();
    const queue: Point[] = [start];
    let best = start;
    let bestD = Infinity;
    for (let q = queue.shift(); q; q = queue.shift()) {
      const d = Math.hypot(q[0] - to[0], q[1] - to[1]);
      if (d < bestD) { bestD = d; best = q; }
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
        const p: Point = [q[0] + dx, q[1] + dz];
        const key = `${Math.round((p[0] - start[0]) / step)},${Math.round((p[1] - start[1]) / step)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!nav.blocked(p[0], p[1])) queue.push(p);
      }
    }
    return nav.findPath(from, best);
  }
}

/* ---------------- one person ---------------- */

export interface Goal {
  key: string;
  area: AreaId;
  spot: WorldSpot;
  pose: PersonPose;
  /** What the scene asks for, whatever the spot says. */
  posed: PersonPose | undefined;
  action: PersonAction | null;
  intensity: number;
  drink: ActionOptions["drink"];
  /** What is on the stove needs the pot, not the pan. */
  soup: boolean;
  effects: Effects | null;
  /** What moves at the spot: a swing, pedals, a lane. */
  live: SpotLive | undefined;
  /** Sent there by a tap. */
  walk: boolean;
  /** The place is not built yet. */
  standIn?: boolean;
  /** Goes where that one is, wherever it is. */
  chase: "cat" | "mate" | null;
  /** Looked at once more from near by. */
  near?: boolean;
  /** Where that one was when the spot was worked out; a new spot raises `rev`. */
  from: Spot3 | null;
  rev: number;
  needs: "cat" | "mate" | null;
  /** An errand: how long it takes, and what is in the hands afterwards. */
  seconds: number;
  carry: Held | null | undefined;
  /** A door or window to work, and how it is to be afterwards: open or shut. */
  opening: string | null;
  wants: boolean;
  /** For telling whether anything changed. */
  sig: string;
}
type Phase = "new" | "there" | "leaving" | "walking" | "entering";

/** Further than this from the middle of the body and nobody can reach it, whatever they lean. */
const REACH = 0.86;
/** Leaning brings the hand this far. */
const ARM = 0.62;
/** Bent over somebody in bed, or over a counter. */
const LEAN = 0.74;
/** Up on the toes for a window or a door. */
const STRETCH = 0.8;
/** The act of a visit: what someone does at a piece they were sent to. */
const VISIT: Record<string, PersonAction> = {
  bookshelf: "read", "bookshelf-master": "read", "leisure-shelf": "read", armchair: "read", "guest-armchair": "phone",
  "coat-rack": "pickUp", "floor-lamp": "press", "drinks-cart": "press", "yoga-mats": "yoga", "guest-vanity": "washHands", vanity: "washHands",
  "lounge-3": "drink", "lounge-4": "drink", "standing-mirror": "mirror", "mirror-hall": "mirror", "vanity-table": "mirror", "guest-vanity-table": "mirror",
  "coffee-table": "wipe", "dining-set": "wipe", "food-bowls": "feedCat", "cat-fountain": "press", "litter-box": "scoopLitter",
};
/** Acts that belong to a visited place that is not a single piece. */
const VISIT_PLACE: Record<string, PersonAction> = { fridge: "openDoor", wardrobe: "openDoor", cat: "petCat", mate: "talk", visitor: "talk" };
/** How long an act of a visit goes on (seconds); the others last until they are sent elsewhere. */
const VISIT_FOR: Partial<Record<PersonAction, number>> = {
  press: 1.6, openDoor: 4.6, pushDoor: 1.7, slideDoor: 1.75, openWindow: 2.1, waterPlant: 5.2, washHands: 6, pickUp: 1.2, mirror: 9, wipe: 5, feedCat: 4, scoopLitter: 7,
};
/** Nobody does these in the air: at home the thing itself has to be within reach. */
const TOUCHES = new Set<PersonAction>([
  "press", "openDoor", "pickUp", "putDown", "wipe", "waterPlant", "washHands", "washVeg", "dishes", "loadLaundry", "hangLaundry", "chop", "stir", "scoopRice",
  "scoopLitter", "feedCat", "pushDoor", "slideDoor", "openWindow",
]);
/** Taken out of something: the thing comes into the hand with a grasp of its own at the end. */
const TAKES = new Set<PersonAction>(["press", "openDoor", "loadLaundry"]);
const TAKE_TIME = 0.95;
const CAT_HAND = new Set<PersonAction>(["petCat", "brushCat"]);
const CAT_LOOK = new Set<PersonAction>(["petCat", "brushCat", "feedCat", "wand", "callCat"]);
/** Done to or with the other one, close up. */
const JOINT = new Set<PersonAction>(["hug", "holdHands", "highFive", "giveCup"]);
/** Said to somebody. */
const COMPANY = new Set<PersonAction>(["talk", "wave", "cheer"]);
const FACE_TO_FACE = new Set<PersonAction>(["eat", "talk", "wave", "cheer", ...JOINT]);
/** Too big to hold on to while the hands are busy. */
const BULKY = new Set<Held>(["basket", "laundry", "plate", "bowl", "towel", "catFood", "catBrush", "wateringCan"]);
const KEEPS_BULKY = new Set<PersonAction>(["carry", "serve", "talk", "putDown", "brushCat", "feedCat", "waterPlant", "towelDry", "eat"]);
/** The same things are not fetched again within this time. */
const FETCHED_FOR = 180;

/** What a place outside has somebody do at this moment (places.ts). */
interface Moment {
  action: PersonAction | null; hand?: THREE.Vector3 | null; look?: THREE.Vector3 | null; drink?: ActionOptions["drink"]; intensity?: number;
  carry?: Held | null; effects?: Effects | null; face?: Expression | null; pose?: "stand" | "crouch"; there?: boolean; targets?: SpotLive["targets"];
}
interface Leader {
  drive(who: Who, step: string, there: boolean): (Moment & { x: number; y: number; z: number; heading: number; speed: number }) | null;
  now?(who: Who, step: string): Moment | null;
}
/** "main" of "clinic/main.shu". */
const stepOf = (key: string): string => key.slice(key.indexOf("/") + 1, key.lastIndexOf("."));

export class PersonActor {
  readonly char: PersonCharacter;
  readonly mover: Mover;
  readonly body: Body;
  area: AreaId = "home";
  phase: Phase = "new";
  /** Where they go next: an errand, or the scene's own spot. */
  goal: Goal | null = null;
  /** The scene's own spot. */
  final: Goal | null = null;
  /** The goal they are at or on the way to. */
  at: Goal | null = null;
  /** Up on a piece: only leave() brings them back to the floor. */
  seated = false;
  /** Floor point nobody else may take: where they stand or are going to stand. */
  readonly claim: { x: number; z: number; on: boolean } = { x: 0, z: 0, on: false };
  /** Errands still to do, the present one first. */
  private queue: Goal[] = [];
  private firstSig = "";
  /** The same with the place it is for. */
  private fetchSig = "";
  private readonly fetched = new Map<string, number>();
  private clock = 0;
  private turn = 0;
  /** Has turned to what is to be done. */
  private faced = false;
  private faceT = 0;
  /** Seconds at it. */
  private t = 0;
  /** The door or lamp has been worked. */
  private worked = false;
  /** Had to stand beside the spot because somebody was there. */
  private aside = false;
  private asideT = 0;
  /** Turned towards the way before setting off. */
  private off = false;
  private offT = 0;
  private letGo = false;
  private lastSofa = 0;
  private stroke: SpotLive["stroke"];
  /** The way into the water they took last. */
  private wet: SpotLive["way"];
  private readonly hand = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly opts: ActionOptions = {};
  private acting: PersonAction | null = null;
  private carried: Held | null = null;
  private effectSig = "";
  /** The place itself moves them just now (the round through the supermarket). */
  private driven = false;
  /** Was put somewhere at once since the places last looked. */
  fresh = false;
  private outfit: OutfitId | null = null;

  constructor(readonly who: Who, private readonly world: World) {
    this.char = who === "tuan" ? buildTuan() : buildShu();
    this.mover = new Mover(this.char.root.position, world.area("home").nav);
    this.body = this.mover;
  }

  get pos(): THREE.Vector3 {
    return this.char.root.position;
  }
  /** At the scene's spot, sat down or standing ready. */
  get arrived(): boolean {
    return this.phase === "there" && this.goal !== null && !this.queue.length && this.at?.key === this.goal.key && !this.goal.walk;
  }
  /** The place or piece they were sent to and have reached ("fridge.tuan", "item:bookshelf.use"). */
  get visiting(): string | null {
    return this.phase === "there" && !this.queue.length && this.at !== null && this.at.walk && this.at.key === this.goal?.key && !this.at.key.startsWith("floor:") ? this.at.key : null;
  }
  private readonly nowUsing: Using = { key: "bed.tuan", action: null, carry: null };
  /** What the hands really do at this moment; null on the way. */
  get using(): Using | null {
    if (this.phase !== "there" || !this.at || this.at.key.startsWith("floor:")) return null;
    const u = this.nowUsing;
    u.key = this.at.key as SpotId;
    u.action = this.acting;
    u.carry = this.carried;
    return u;
  }
  /** On an errand: fetching something first. */
  get onErrand(): boolean {
    return this.queue.length > 0;
  }
  /** Will do this on the way. */
  plans(a: PersonAction): boolean {
    return this.queue.some((e) => e.action === a);
  }
  /** Swings the feather for libie. */
  get playing(): boolean {
    return this.phase === "there" && this.acting === "wand";
  }
  /** Has a hand or a brush on libie. */
  petting(cat: THREE.Vector3): boolean {
    return this.phase === "there" && this.acting !== null && CAT_HAND.has(this.acting) && Math.hypot(cat.x - this.pos.x, cat.z - this.pos.z) < REACH;
  }
  /** Standing about after a walk, free to use something nearby. */
  get idle(): boolean {
    return this.phase === "there" && !this.seated && this.acting === null;
  }
  get wantsArea(): AreaId {
    return this.goal?.area ?? this.area;
  }
  /** Where they sit or stand, or are going to. */
  private readonly where: Spot3 = { x: 0, y: 0, z: 0, facing: 0 };
  restSpot(): Spot3 {
    const w = this.where;
    const s = this.phase === "there" || !this.goal ? null : this.goal.spot;
    w.x = s ? s.x : this.pos.x;
    w.y = s ? s.y : this.pos.y;
    w.z = s ? s.z : this.pos.z;
    w.facing = s ? s.facing : this.turn;
    return w;
  }
  /** Everywhere they will stand from now on. */
  places(): { x: number; z: number }[] {
    return [...this.queue.map((e) => e.spot), ...(this.final ? [this.final.spot] : [])];
  }

  /** The scene's goal and what is fetched for it. A change of mind drops the errands. */
  plan(final: Goal, errands: readonly Goal[]): void {
    const firstSig = errands.map((e) => `${e.sig}~${e.carry ?? ""}`).join(">");
    const was = this.final;
    if (was?.sig === final.sig && firstSig === this.firstSig) return;
    const same = was !== null && was.key === final.key && was.walk === final.walk;
    if (same && final.chase) {
      // still beside the same one
      final.spot = was.spot;
      final.from = was.from;
      final.rev = was.rev;
      final.pose = final.posed ?? was.spot.pose;
    }
    this.final = final;
    if (!same || firstSig !== this.firstSig) {
      this.fetchSig = `${final.key}<${firstSig}`;
      this.queue = errands.length && this.clock - (this.fetched.get(this.fetchSig) ?? -1e6) > FETCHED_FOR ? [...errands] : [];
      this.firstSig = firstSig;
      if (!same) this.letGo = true;
    }
    this.goal = this.queue[0] ?? final;
  }
  /** Tapped once more: the same again, and a door the other way round. */
  again(doors: Doors | null): void {
    const g = this.at;
    if (this.phase !== "there" || !g || !g.walk || g.key !== this.goal?.key || this.acting || this.t < 0.8) return;
    if (g.opening) g.wants = !doors?.isOpen(g.opening);
    this.begin();
  }
  /** One errand done, on to the next. */
  private next(): void {
    this.queue.shift();
    if (!this.queue.length) this.fetched.set(this.fetchSig, this.clock);
    this.goal = this.queue[0] ?? this.final;
  }
  /** The one they are after is somewhere else now. */
  retarget(spot: WorldSpot, from: Spot3): void {
    const g = this.goal!;
    const moved: Goal = { ...g, spot, pose: g.posed ?? spot.pose, from: { ...from }, rev: g.rev + 1 };
    if (this.final === g) this.final = moved;
    else if (this.queue[0] === g) this.queue[0] = moved;
    this.goal = moved;
  }
  /** Still within reach: only turn. */
  followTurn(from: Spot3): void {
    const g = this.goal!;
    g.from = { ...from };
    g.spot = { ...g.spot, facing: turnTo(this.pos, from) };
  }

  /** No time for errands: what they would have fetched is there already. */
  skipErrands(): void {
    if (this.queue.length) {
      let held: Held | null = null;
      for (const e of this.queue) if (e.carry !== undefined && !(e.carry === null && e.action === "pickUp")) held = e.carry;
      this.queue = [];
      this.fetched.set(this.fetchSig, this.clock);
      this.goal = this.final;
      this.letGo = false;
      this.hold(held);
    } else if (this.letGo) {
      this.letGo = false;
      this.hold(null);
    }
  }
  /** Put them at their goal at once: opening, going out, after a long pause. */
  snap(others: readonly PersonActor[], sofa: number): void {
    this.skipErrands();
    const g = this.goal;
    if (!g) return;
    const { char } = this;
    this.fresh = true;
    this.driven = false;
    this.area = g.area;
    this.mover.nav = this.world.area(g.area).nav;
    this.mover.stop();
    this.at = g;
    if (g.pose === "stand") {
      const p = this.standPoint(g, others);
      this.seated = false;
      char.setPose("stand", { blend: 0 });
      this.pos.set(p[0], this.steps(g) && p[0] === g.spot.x ? g.spot.y : this.world.floorY(g.area, p[0], p[1]), p[1]);
      char.snap(p[0], p[1], g.spot.facing);
      this.take(p[0], p[1]);
    } else {
      const a = this.anchorFor(g, sofa);
      const last = g.live?.way?.[g.live.way.length - 1];
      if (last) a.approach.set(last[0], 0, last[2]); // they have come through the water
      this.wet = g.live?.way;
      this.pos.y = this.world.floorY(g.area, a.approach.x, a.approach.z);
      this.seat(a);
      this.seated = true;
      this.take(this.pos.x, this.pos.z);
    }
    this.turn = this.mover.heading = g.spot.facing;
    this.lastSofa = sofa;
    this.phase = "there";
    this.begin();
    this.faced = true;
    this.act(null, 0);
  }

  update(dt: number, others: readonly PersonActor[], bodies: readonly Body[], ctx: ActorContext): void {
    this.clock += dt;
    const g = this.goal;
    ctx.doors?.aim?.(this.pos, g?.opening && g.wants && this.before(g.spot) ? g.opening : null);
    const { char, mover } = this;
    if (!g || this.phase === "new" || g.area !== this.area) {
      char.update(dt, 0, this.turn);
      return;
    }
    if (this.isDriven(dt, g)) return;
    switch (this.phase) {
      case "there":
        if (g.key !== this.at!.key || g.rev !== this.at!.rev) this.depart(ctx.sofa);
        else if (g !== this.at) this.adjust(g, ctx.sofa);
        else if (this.aside && this.freeAgain(dt, others)) this.phase = "leaving";
        break;
      case "leaving":
        if (!char.busy) {
          this.seated = false;
          this.route(others);
        }
        break;
      case "walking":
        if (g.key !== this.at!.key || g.rev !== this.at!.rev) {
          // a new way next time, and no stop in the middle of a step until then
          this.route(others);
          mover.drift(dt);
        } else {
          this.at = g;
          mover.faces = char.root.rotation.y;
          mover.brake = this.area === "home" && this.world.doorAhead(this.pos, mover.heading, ctx.doors, false, g.opening) !== null ? 0.8 : Infinity;
          if (this.setOff(dt) && mover.step(dt, bodies)) this.arrive(ctx.sofa);
          else if (g.chase && mover.held > 0.5) this.stopShort(g, others, ctx.cat);
        }
        break;
      case "entering":
        if (!char.busy) {
          this.phase = "there";
          this.lastSofa = ctx.sofa;
          if (this.at!.live?.stroke) char.setPose(this.at!.pose, { stroke: this.at!.live.stroke });
          this.begin();
        }
        break;
    }

    if (this.phase === "walking") this.turn = mover.heading;
    else if (this.phase === "there") this.stay(dt, ctx, others);
    mover.onFloor = !this.seated || char.pose === "floor" || char.pose === "crouch";
    if (char.pose === "swim" && this.seated && this.at!.live?.follow === undefined) {
      this.pos.y += (this.at!.spot.y - this.pos.y) * Math.min(1, dt * 6); // on the water, not on the ground
    }
    // on and off low steps: shower tray, scale, a treadmill
    if (!this.seated && !char.busy) {
      const onStep = this.at !== null && this.steps(this.at) && !this.aside && (this.phase === "there" || (mover.onFreeEnd && mover.left < 0.3));
      const goalY = onStep ? this.at!.spot.y : this.world.floorY(this.area, this.pos.x, this.pos.z);
      const up = (goalY - this.pos.y) * Math.min(1, dt * 14);
      this.pos.y += Math.max(-dt * 2.4, Math.min(dt * 2.4, up)); // down to the bottom of the pool, not a drop
    }
    this.lookAround(dt, others, ctx);
    // a place knows what comes after what: coffee, then the cup, then the talk
    const place = this.phase === "there" && g.area !== "home" && !g.walk && !ctx.call && !char.busy ? (placeIfBuilt(g.area) as Leader | null) : null;
    const n = place?.now?.(this.who, stepOf(g.key)) ?? null;
    if (n) {
      this.busyWith(n);
      if (n.look !== undefined) char.setLookAt(n.look);
    } else {
      if (this.placeFace) {
        this.placeFace = false;
        char.setExpression(null);
      }
      const next = this.decide(others, ctx);
      if (next !== this.acting) this.act(next, this.phase === "there" ? 0.35 : 0.25, this.phase === "there" ? this.at! : undefined);
    }
    this.react(ctx);
    char.update(dt, this.phase === "walking" ? mover.speed : 0, this.turn);
  }

  /** Some places lead people themselves for a while: from bed to bed, along the shelves. */
  private isDriven(dt: number, g: Goal): boolean {
    const d = g.area === "home" || g.walk || this.seated || this.char.busy ? null
      : ((placeIfBuilt(g.area) as Leader | null)?.drive(this.who, stepOf(g.key), this.driven || this.arrived) ?? null);
    if (!d) {
      if (this.driven) {
        this.driven = false;
        if (this.char.pose !== "stand") this.char.setPose("stand");
        if (Math.hypot(this.pos.x - g.spot.x, this.pos.z - g.spot.z) < 0.3) {
          // they were brought to the spot: carry on from here
          this.at = g;
          this.phase = "there";
          this.turn = g.spot.facing;
          this.take(this.pos.x, this.pos.z);
          this.begin();
        } else {
          // to their seat, or something else to do somewhere else: they walk there from here, with what they hold
          this.act(null, 0.25);
          this.effects(null);
          this.phase = "leaving";
        }
      }
      return false;
    }
    if (!this.driven) {
      this.driven = true;
      this.effects(null);
      this.mover.stop();
    }
    this.at = g;
    this.aside = false;
    this.phase = d.there ? "there" : "walking";
    this.pos.set(d.x, d.y, d.z);
    this.take(d.x, d.z);
    this.mover.speed = d.speed;
    this.turn = this.mover.heading = d.heading;
    const pose = d.pose ?? "stand";
    if (this.char.pose !== pose) this.char.setPose(pose);
    this.busyWith(d);
    this.char.setLookAt(d.look ?? null);
    this.char.update(dt, d.speed, d.heading);
    return true;
  }
  /** A face the place gave them; they do not take it home. */
  private placeFace = false;
  /** What the place has them do at this moment, with the hand on the thing itself. */
  private busyWith(n: Moment): void {
    const o = this.opts;
    if (n.action !== this.acting) {
      this.act(n.action, 0.35, this.at ?? undefined);
      this.char.setExpression(n.face ?? null);
      this.placeFace = n.face != null;
    }
    o.at = n.hand && this.within(this.hand.copy(n.hand), LEAN) ? this.hand : null;
    o.targets = n.targets ?? this.at?.live?.targets ?? null;
    o.blend = 0.35;
    o.intensity = n.intensity ?? 1;
    o.drink = n.drink;
    this.char.setAction(n.action, o);
    if (n.carry !== undefined || this.driven) this.hold(n.carry ?? null);
    if (n.effects !== undefined) this.effects(n.effects);
  }

  /* ---- the steps ---- */

  private depart(sofa: number): void {
    this.act(null, 0.25);
    this.effects(null);
    this.faced = false;
    if (this.letGo) {
      this.letGo = false;
      this.hold(null);
    }
    if (this.seated) {
      // the round chair may have turned since they sat down
      if (this.at!.key.startsWith("roundSofa") && Math.abs(wrap(sofa)) > 0.05) this.seat(this.anchorFor(this.at!, sofa));
      const out = this.at!.live?.out;
      if (out) {
        // a swimmer climbs out where they are now, not where they went in
        const a = this.anchorFor(this.at!, sofa);
        a.at.copy(this.pos);
        a.facing = this.turn;
        out(a.approach);
        const open = this.world.area(this.area).nav.nearestOpen([a.approach.x, a.approach.z]);
        if (open) a.approach.set(open[0], 0, open[1]);
        this.seat(a);
      }
      this.char.leave(out ? 1.3 : undefined);
    }
    this.phase = "leaving"; // the way is looked up on the next step
  }

  /** Still the same spot, but something else to do there. */
  private adjust(g: Goal, sofa: number): void {
    const was = this.at!;
    if (g.pose !== was.pose) {
      if (g.pose === "stand" || was.pose === "stand") {
        this.depart(sofa);
        return;
      }
      this.char.setPose(g.pose, { surface: g.spot.y - this.pos.y, stroke: g.live?.stroke });
    }
    this.at = g;
    if (g.sig === was.sig && g.seconds === was.seconds) return; // only turned
    this.effects(g.effects);
    this.t = 0;
    this.worked = false;
    if (!this.seated && !this.aside) this.turn = g.spot.facing;
  }

  private route(others: readonly PersonActor[]): boolean {
    if (!this.world.maySearch()) return false;
    const g = this.goal!;
    if (this.letGo) {
      this.letGo = false;
      this.hold(null);
    }
    const nav = this.world.area(g.area).nav;
    const from: Point = [this.pos.x, this.pos.z];
    const stand = g.pose === "stand";
    const step = stand && this.steps(g) && !this.occupied(g, others);
    const target: Point = (stand && !step) || g.pose === "crouch" ? this.standPoint(g, others) : (nav.nearestOpen(g.spot.approach) ?? g.spot.approach);
    this.aside = (stand || g.pose === "crouch") && !step && Math.hypot(target[0] - g.spot.x, target[1] - g.spot.z) > 0.25;
    this.asideT = 0;
    // a change of mind in the water: out the way they came in, from where they are
    const wet = this.world.floorY(this.area, this.pos.x, this.pos.z) < -0.15 ? this.wet : undefined;
    const way = this.at?.live?.out ? undefined : (this.at?.live?.way ?? wet);
    const out = way?.slice(0, way.reduce((best, [x, , z], i) => (Math.hypot(x - this.pos.x, z - this.pos.z) < Math.hypot(way[best]![0] - this.pos.x, way[best]![2] - this.pos.z) ? i : best), 0) + 1);
    // down from a step, or out of a corner, the way they went in
    const was = this.at && this.at.area === g.area && this.steps(this.at) && Math.hypot(this.pos.x - this.at.spot.x, this.pos.z - this.at.spot.z) < 0.3 ? this.at.spot.approach : null;
    this.at = g;
    // out of the water the way they came in
    const back: Point[] = out ? [...out].reverse().map(([x, , z]): Point => [x, z]) : was ? [was] : [];
    const path = [...back, ...(this.world.route(nav, back[back.length - 1] ?? from, target) ?? [])];
    if (g.live?.way) for (const [x, , z] of g.live.way) path.push([x, z]);
    if (g.live?.way) this.wet = g.live.way;
    if (step) path.push([g.spot.x, g.spot.z]);
    const end = path[path.length - 1] ?? from;
    this.take(end[0], end[1]);
    const len = pathLength(this.pos, path);
    this.phase = "walking";
    this.worked = false;
    this.off = len < 0.12;
    this.offT = 0;
    this.mover.start(path, len > 12 ? Math.min(2.3, 1.3 + (len - 12) * 0.17) : 1.3, step, back.length, g.live?.way?.length);
    return true;
  }
  /** Somebody stands in the only way to the place beside libie or the other one: near enough is good enough, nobody walks through them. */
  private stopShort(g: Goal, others: readonly PersonActor[], cat: CatActor | null): void {
    const o = this.mate(others);
    const to = g.chase === "cat" ? (cat?.pos ?? null) : (o?.pos ?? null);
    const d = to ? Math.hypot(to.x - this.pos.x, to.z - this.pos.z) : 9;
    if (!to || d < 0.36) return;
    const here = d < (g.chase === "cat" ? 0.74 : 0.95);
    if (!here && (this.mover.held < 1.6 || !o || o.phase !== "there" || d > 2.2)) return;
    this.mover.stop();
    this.phase = "there";
    this.turn = turnTo(this.pos, to);
    this.take(this.pos.x, this.pos.z);
    if (here) g.spot = { ...g.spot, x: this.pos.x, z: this.pos.z, facing: this.turn, approach: [this.pos.x, this.pos.z] };
    else {
      this.aside = true;
      this.asideT = -8; // a look over their shoulder first
    }
    this.begin();
  }
  /** On this side of a door, not on the way through it. */
  private before(s: WorldSpot): boolean {
    return (this.pos.x - s.x) * Math.sin(s.facing) + (this.pos.z - s.z) * Math.cos(s.facing) < 0.3;
  }
  /** Turns towards the way first, on the spot, instead of sliding off sideways. */
  private setOff(dt: number): boolean {
    if (this.off) return true;
    const { mover } = this;
    const want = mover.aim();
    this.offT += dt;
    if (want === null || this.offT > 0.8 || Math.abs(wrap(want - this.char.root.rotation.y)) < 0.75) {
      this.off = true;
      return true;
    }
    // a change of mind at full pace: to a halt first, then round
    if (mover.coast(dt)) return false;
    mover.heading = want;
    return false;
  }

  private arrive(sofa: number): void {
    const g = this.at!;
    // the push at a door on the way is over: what is done here begins afresh
    if (this.acting) this.act(null, 0.2);
    if (g.pose === "stand" || this.aside) {
      this.phase = "there";
      if (this.aside) this.turn = turnTo(this.pos, g.spot);
      else if (!g.key.startsWith("floor:")) this.turn = g.spot.facing;
      this.begin();
      return;
    }
    // could not get near (a blocked way): stand rather than fly there
    const wet = g.live?.way;
    const [ax, , az] = wet?.length ? wet[wet.length - 1]! : [g.spot.approach[0], 0, g.spot.approach[1]];
    if (Math.hypot(this.pos.x - ax, this.pos.z - az) > 1.2) {
      this.phase = "there";
      this.turn = turnTo(this.pos, g.spot);
      this.begin();
      return;
    }
    const a = this.anchorFor(g, sofa);
    a.approach.set(this.pos.x, this.pos.y, this.pos.z);
    this.char.enter(a);
    if (g.live?.stroke) this.char.setPose(g.pose, { stroke: g.live.stroke });
    this.seated = true;
    this.phase = "entering";
    this.take(a.at.x, a.at.z);
  }

  private begin(): void {
    this.effects(this.at!.effects);
    this.t = 0;
    this.worked = false;
    this.faced = false;
    this.faceT = 0;
  }

  /** What the hands do now: nothing before they stand there, turned to it, with the thing in reach. */
  private decide(others: readonly PersonActor[], ctx: ActorContext): PersonAction | null {
    if (this.phase === "walking") return this.pushing(ctx);
    if (this.phase !== "there") return null;
    const g = this.at!;
    // a phone call: 小鼠 dials with the phone to her ear (or up for video), 小團's phone rings in his hand, then he picks up
    if (ctx.call && !this.queue.length) {
      return ctx.call.phase === "photo" || ctx.call.video ? "callVideo" : this.who === "shu" || ctx.call.phase === "talking" ? "callEar" : "callRing";
    }
    if (!this.faced) return null;
    if (this.watching(ctx)) {
      // the couple's bodies join in: hug and cover eyes at horror, tissue and leaning at the sad parts, laughing together
      const mood = ctx.tvMood;
      const his = this.who === "tuan";
      if (mood === "scared") return his ? "tvHug" : "tvCover";
      if (mood === "cry" || mood === "moved") return his ? "tvTissue" : "tvLean";
      if (mood === "love" || mood === "star") return his ? "tvHands" : "tvLean";
      if (mood === "laugh") return "tvLaugh";
      if (mood === "excited") return "cheer";
    }
    let a = g.action;
    if (!a || (g.walk && this.t > (VISIT_FOR[a] ?? Infinity))) return this.chatT > 0 && this.company(others, 3) ? "talk" : null;
    if (g.carry && TAKES.has(a) && this.t >= g.seconds) a = "pickUp";
    // the feather is still being fetched: a hand on her until then
    if (a === "cheer" && g.needs === "cat" && !(ctx.cat?.playful ?? false)) a = "petCat";
    return this.may(a, g, others, ctx) ? a : null;
  }
  /** Is what it is done to really there? */
  private may(a: PersonAction, g: Goal, others: readonly PersonActor[], ctx: ActorContext): boolean {
    if (this.aside) return a === "talk" && this.company(others, 3.4);
    if (g.needs === "cat" || CAT_HAND.has(a) || a === "wand") {
      const c = ctx.cat;
      if (!c || g.area !== "home") return false;
      const d = Math.hypot(c.pos.x - this.pos.x, c.pos.z - this.pos.z);
      // she plays with the feather on her feet, but nobody strokes her while she walks
      if (d > (CAT_HAND.has(a) ? REACH : 2.6) || (CAT_HAND.has(a) && !c.still)) return false;
      if (g.needs === "cat") return true;
    }
    if (g.needs === "mate" || JOINT.has(a)) {
      const o = this.mate(others);
      if (!o || o.phase !== "there" || o.char.busy || Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z) > (JOINT.has(a) ? 1.05 : 1.6)) return false;
      if (JOINT.has(a) && !o.seated && Math.abs(wrap(turnTo(o.pos, this.pos) - o.char.root.rotation.y)) > 0.6) return false;
      return true;
    }
    if (g.area !== "home") return true;
    if (COMPANY.has(a) && !g.key.startsWith("visitor:")) {
      if (a !== "talk" && ctx.cat && ctx.catBusy && ctx.cat.pos.distanceToSquared(this.pos) < 25) return true;
      return this.company(others, 3.6);
    }
    return !TOUCHES.has(a) || this.grip(a, g);
  }
  private mate(others: readonly PersonActor[]): PersonActor | null {
    for (const o of others) if (o !== this && o.area === this.area) return o;
    return null;
  }
  private company(others: readonly PersonActor[], far: number): boolean {
    const o = this.mate(others);
    return o !== null && (o.phase === "there" || o.phase === "entering") && o.char.pose !== "sleep" && o.pos.distanceToSquared(this.pos) < far * far;
  }
  /** A hand towards the door they walk through. */
  private pushing(ctx: ActorContext): PersonAction | null {
    if (this.area !== "home" || !this.off || (this.carried && BULKY.has(this.carried))) return null;
    return this.world.doorAhead(this.pos, this.mover.heading, ctx.doors, this.acting !== null, this.at!.opening);
  }

  /** The point of the thing itself; false when there is none within reach. Leaves it in `hand`. */
  private grip(a: PersonAction, g: Goal): boolean {
    if (a === "stir") {
      // over the fire that burns: a little above the food
      const pan = this.world.home.items[g.soup ? "pot" : "pan"];
      return pan !== undefined && this.within(this.hand.set(pan.x, pan.y + (g.soup ? 0.26 : 0.1), pan.z));
    }
    const by = this.world.home.hands[g.key];
    const p = by?.[a] ?? by?.["*"];
    return p !== undefined && this.within(this.hand.set(p[0], p[1], p[2]), g.opening ? STRETCH : ARM);
  }
  private act(action: PersonAction | null, blend: number, g?: Goal): void {
    const o = this.opts;
    o.blend = blend;
    o.intensity = g?.intensity ?? 1;
    o.drink = g?.drink;
    o.targets = g?.live?.targets ?? null;
    o.at = action && g && g.area === "home" && this.grip(action, g) ? this.hand : null;
    if (this.carried && BULKY.has(this.carried) && action && !this.queue.length && this.phase === "there" && !KEEPS_BULKY.has(action)) this.hold(null);
    this.acting = action;
    this.char.setAction(action, o);
    // the thing is in the hand when the hand has closed round it, and gone when it has let go
    if (g && g === this.queue[0]) {
      if (action === "pickUp" && g.carry) this.hold(g.carry);
      else if (action === "putDown" && g.carry === null) this.hold(null);
    }
  }
  private hold(h: Held | null): void {
    if (h === this.carried) return;
    this.carried = h;
    this.char.setCarry?.(h);
  }

  /** Brings a point within an arm's length. False when it is too far away to have been meant. */
  private within(p: THREE.Vector3, arm = ARM): boolean {
    const dx = p.x - this.pos.x;
    const dz = p.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > REACH) return false;
    if (d > arm) {
      p.x = this.pos.x + (dx / d) * arm;
      p.z = this.pos.z + (dz / d) * arm;
    }
    return true;
  }

  /** Other clothes: with a little twinkle when somebody can see it. */
  dress(outfit: OutfitId, look?: Look | null): boolean {
    const changed = this.outfit !== null && this.outfit !== outfit;
    this.outfit = outfit;
    this.char.setLook(look ?? null);
    this.char.setOutfit(outfit);
    return changed;
  }

  private effects(e: Effects | null): void {
    const sig = e ? JSON.stringify(e) : "";
    if (sig === this.effectSig) return;
    this.effectSig = sig;
    this.char.setEffects({ ...NO_EFFECTS, ...e });
  }

  /** Every frame at the spot: face it, get on with it, turn with the round chair. */
  private stay(dt: number, ctx: ActorContext, others: readonly PersonActor[]): void {
    const g = this.at!;
    if (g !== this.goal) return;
    if (!this.seated || this.char.pose === "crouch") {
      // whoever it is about may move a little
      if (g.chase === "cat" && ctx.cat && !this.aside) this.turn = turnTo(this.pos, ctx.cat.pos);
      else if (this.acting === "callCat" && ctx.cat && !this.seated) this.turn = turnTo(this.pos, ctx.cat.pos);
      else {
        if (this.seated) this.turn = g.spot.facing; // crouching: look at the thing, not where the way came from
        const o = this.mate(others);
        if (o && this.chatT > 0 && !this.queue.length && o.pos.distanceToSquared(this.pos) < 9) this.turn = turnTo(this.pos, o.pos);
        else if (o && (g.chase === "mate" || (o.at?.chase === "mate" && o.phase !== "leaving" && (this.acting === null || COMPANY.has(this.acting) || JOINT.has(this.acting)) && !g.opening)) && o.pos.distanceToSquared(this.pos) < 2.6) {
          this.turn = turnTo(this.pos, o.pos);
        }
      }
    }
    if (!this.faced) {
      this.faceT += dt;
      this.faced = !this.char.busy && (this.seated || this.faceT > 1.4 || Math.abs(wrap(this.char.root.rotation.y - this.turn)) < 0.2);
      if (!this.faced) return;
    }
    if (!this.char.busy) this.t += dt;
    if (this.queue.length) this.errand();
    if (g.opening && !this.worked && this.acting === g.action && this.t > 0.1 && (this.char.touching || this.t > (CONTACT[g.action!] ?? 0.5) + 0.35)) {
      // the hand is on it: now it moves
      this.worked = true;
      ctx.doors?.setOpen(g.opening, g.wants);
    }
    const hand = this.acting ?? g.action;
    if (g.chase === "cat" && ctx.cat && hand && CAT_HAND.has(hand)) ctx.cat.reachOut(this);
    if (!this.seated) return;
    if (this.char.pose !== "crouch") this.turn = g.spot.facing;
    const seat = g.live?.follow;
    if (seat && !this.char.busy) {
      // the swing takes them along; a swimmer lies on the water itself
      seat.getWorldPosition(this.pos);
      if (this.char.pose !== "swim") this.pos.y -= g.spot.y;
      else if (g.live!.stroke !== this.stroke) this.char.setPose("swim", { stroke: (this.stroke = g.live!.stroke), blend: 0.6 }); // upright at the wall, then on again
      const e = seat.matrixWorld.elements;
      this.turn = Math.atan2(e[8]!, e[10]!);
      return;
    }
    const c = this.world.home.items["round-sofa"];
    if (!c || !g.key.startsWith("roundSofa") || this.char.busy) return;
    const cos = Math.cos(ctx.sofa);
    const sin = Math.sin(ctx.sofa);
    const dx = g.spot.x - c.x;
    const dz = g.spot.z - c.z;
    this.pos.x = c.x + dx * cos + dz * sin;
    this.pos.z = c.z - dx * sin + dz * cos;
    // the body turns with a short lag, so aim slightly ahead
    const rate = wrap(ctx.sofa - this.lastSofa) / Math.max(dt, 1e-3);
    this.lastSofa = ctx.sofa;
    this.turn = wrap(g.spot.facing + ctx.sofa + rate / 5.5);
  }
  /** Fetching: done after its time; the thing is in the hands from then on. */
  private errand(): void {
    const e = this.at!;
    if (e !== this.queue[0] || (this.aside && this.asideT < 7)) return;
    const takes = e.carry && e.action !== null && TAKES.has(e.action);
    if (this.t < e.seconds + (takes ? TAKE_TIME : 0)) return;
    if (e.carry !== undefined && !(e.carry === null && e.action === "pickUp")) this.hold(e.carry);
    this.next();
  }
  /** Somebody was in the way: once they have gone, up to the thing itself. */
  private freeAgain(dt: number, others: readonly PersonActor[]): boolean {
    const g = this.at!;
    this.asideT += dt;
    if (this.asideT < 0 || g.key.startsWith("floor:")) return false;
    const { x, z } = g.spot;
    for (const o of others) if (o !== this && o.area === this.area && (Math.hypot(o.pos.x - x, o.pos.z - z) < KEEP_APART || (o.claim.on && Math.hypot(o.claim.x - x, o.claim.z - z) < KEEP_APART))) return false;
    return this.steps(g) || !this.world.area(g.area).nav.blocked(x, z);
  }

  private watching(ctx: ActorContext): boolean {
    return ctx.tv !== null && ctx.tvMood !== null && this.area === "home" && this.phase === "there" && !this.queue.length
      && this.at !== null && (this.at.key.startsWith("sofa.") || this.at.key.startsWith("footSoak."));
  }
  private reactSig = "";
  /** Watching the TV from the sofa: the face (and tears, hearts, sweat)
      follow what is on. Anything else hands the face back. */
  private react(ctx: ActorContext): void {
    const g = this.at;
    const watching = this.watching(ctx);
    const sig = this.greetT > 0 ? "greet" : watching ? ctx.tvMood! : "";
    if (sig === this.reactSig) return;
    this.reactSig = sig;
    if (sig === "greet") {
      this.char.setExpression("happy");
      return;
    }
    if (!watching) {
      this.char.setExpression(null);
      this.effectSig = "?";
      this.effects(this.phase === "there" ? (g?.effects ?? null) : null);
      return;
    }
    const { face, fx } = TV_FACE[ctx.tvMood!];
    this.char.setExpression(face);
    this.char.setEffects({ ...NO_EFFECTS, ...g?.effects, ...fx });
    this.effectSig = "?"; // the goal's own effects are re-applied when this ends
  }

  /** Seconds left of a few words with the other one, or of listening to them. */
  private chatT = 0;
  private listenT = 0;
  chat(seconds: number): void { this.chatT = seconds; }
  listen(seconds: number): void { this.listenT = seconds; }
  get chatting(): boolean { return this.chatT > 0 || this.listenT > 0; }
  private greetT = 0;
  /** Tapped: looks up at whoever is watching, with a smile. */
  greet(): void {
    this.greetT = 1.7;
  }

  private glanceT = 1;
  private glanceAt: "mate" | "cat" | null = null;
  private lookAround(dt: number, others: readonly PersonActor[], ctx: ActorContext): void {
    const g = this.at;
    const { char, look } = this;
    this.greetT = Math.max(0, this.greetT - dt);
    this.chatT = Math.max(0, this.phase === "there" ? this.chatT - dt : 0);
    this.listenT = Math.max(0, this.listenT - dt);
    if (!g || g.pose === "sleep" || g.pose === "side" || g.pose === "prone") {
      char.setLookAt(null);
      return;
    }
    if (this.greetT > 0 && ctx.viewer) {
      char.setLookAt(ctx.viewer);
      return;
    }
    const cat = ctx.cat;
    const mate = this.mate(others);
    if (this.phase !== "there") {
      // on the way to somebody they look at them
      if (g.chase === "cat" && cat && cat.pos.distanceToSquared(this.pos) < 12) char.setLookAt(look.copy(cat.pos).setY(cat.pos.y + 0.22));
      else if (g.chase === "mate" && mate && mate.pos.distanceToSquared(this.pos) < 12) char.setLookAt(this.face(mate));
      else char.setLookAt(null);
      return;
    }
    const a = this.acting;
    if (a === "applyCupping" || a === "guasha" || a === "acupuncture" || (a === "tuckIn" && g.area === "home")) {
      // the cups go on the other one's back
      const o = mate && mate.char.pose === "prone" && !mate.char.busy ? mate : null;
      if (!o) this.opts.at = this.grip(a, g) ? this.hand : null;
      else if (!this.grip(a, g)) this.opts.at = this.within(this.hand.set(o.pos.x, o.pos.y + 0.72, o.pos.z)) ? this.hand : null;
      else this.opts.at = this.hand;
      char.setAction(a, this.opts);
      char.setLookAt(o ? look.copy(o.pos).setY(o.pos.y + 0.7) : null);
      return;
    }
    if (cat && this.area === "home" && ((a && CAT_LOOK.has(a)) || g.chase === "cat" || g.needs === "cat")) {
      const near = cat.pos.distanceToSquared(this.pos) < 25;
      char.setLookAt(near ? look.copy(cat.pos).setY(cat.pos.y + 0.22) : null);
      if (a && CAT_HAND.has(a)) {
        this.opts.at = cat.still ? cat.char.petPoint(this.hand, "back") : null;
        char.setAction(a, this.opts);
      }
      return;
    }
    if (mate && ((a && FACE_TO_FACE.has(a)) || g.chase === "mate") && mate.pos.distanceToSquared(this.pos) < 12) {
      char.setLookAt(this.face(mate));
      return;
    }
    if (ctx.tv && this.area === "home" && (g.key.startsWith("sofa.") || g.key.startsWith("footSoak."))) {
      char.setLookAt(ctx.tv);
      return;
    }
    if (mate && this.chatting && mate.pos.distanceToSquared(this.pos) < 12) {
      char.setLookAt(this.face(mate));
      return;
    }
    // nothing in particular: a glance at the other one or at libie now and then
    this.glanceT -= dt;
    if (this.glanceT < 0) {
      const r = Math.random();
      this.glanceT = 1.8 + r * 3.4;
      const seeMate = mate !== null && mate.pos.distanceToSquared(this.pos) < 20;
      const seeCat = cat !== null && this.area === "home" && cat.pos.distanceToSquared(this.pos) < 20;
      this.glanceAt = this.glanceAt ? null : seeMate && r < 0.5 ? "mate" : seeCat && r < 0.78 ? "cat" : null;
      if (!this.glanceAt) this.glanceT += 2;
    }
    if (this.glanceAt === "mate" && mate) char.setLookAt(this.face(mate));
    else if (this.glanceAt === "cat" && cat) char.setLookAt(look.copy(cat.pos).setY(cat.pos.y + 0.22));
    else char.setLookAt(null);
  }
  private face(o: PersonActor): THREE.Vector3 {
    o.char.headTop(this.look);
    this.look.y -= 0.2;
    return this.look;
  }

  /* ---- helpers ---- */

  /** Standing spots on a piece: the floor in front first, then up. */
  private steps(g: Goal): boolean {
    return g.pose === "stand" && Math.hypot(g.spot.x - g.spot.approach[0], g.spot.z - g.spot.approach[1]) > 0.05;
  }
  private take(x: number, z: number): void {
    this.claim.x = x;
    this.claim.z = z;
    this.claim.on = true;
  }
  /** Under the shower or on the scale there is room for one. */
  private occupied(g: Goal, others: readonly PersonActor[]): boolean {
    return others.some((o) => o !== this && o.area === g.area && o.at?.key === g.key && (o.phase === "there" || o.phase === "walking") && (o.goal?.key === g.key || Math.hypot(o.pos.x - g.spot.x, o.pos.z - g.spot.z) < 0.3));
  }
  /** Free floor for a standing goal, beside the other one when they already have that place. */
  private standPoint(g: Goal, others: readonly PersonActor[]): Point {
    const up = this.steps(g);
    if (up && !this.occupied(g, others)) return [g.spot.x, g.spot.z];
    const nav = this.world.area(g.area).nav;
    const want: Point = nav.nearestOpen(up ? g.spot.approach : [g.spot.x, g.spot.z]) ?? [g.spot.x, g.spot.z];
    const taken = (p: Point) => others.some((o) => {
      if (o === this || !o.claim.on || o.wantsArea !== g.area) return false;
      // about to walk off: what counts is where they are going, not where they still stand
      const next = o.goal && o.at && o.goal.key !== o.at.key ? o.goal.spot : null;
      if (next && this.who === "tuan" && Math.hypot(next.x - want[0], next.z - want[1]) < 0.05) return false; // both to the same place: he goes first
      return Math.hypot((next ? next.x : o.claim.x) - p[0], (next ? next.z : o.claim.z) - p[1]) < KEEP_APART - 0.04;
    });
    if (!up && !taken(want)) return want; // whoever waits for the shower leaves its door free
    for (let r = 0.6; r < 2.5; r += 0.2) {
      let best: Point | null = null;
      let bestD = Infinity;
      for (let k = 0; k < 16; k++) {
        const p: Point = [want[0] + Math.sin((k / 16) * TAU) * r, want[1] + Math.cos((k / 16) * TAU) * r];
        if (nav.blocked(p[0], p[1]) || taken(p) || !nav.clear(want, p)) continue;
        const d = Math.hypot(p[0] - this.pos.x, p[1] - this.pos.z);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best) return best;
    }
    return want;
  }
  private anchorFor(g: Goal, sofa: number): WorldAnchor {
    const s = g.spot;
    const a: WorldAnchor = {
      at: new THREE.Vector3(s.x, s.y, s.z), facing: s.facing, pose: g.pose, approach: new THREE.Vector3(s.approach[0], 0, s.approach[1]),
    };
    const c = this.world.home.items["round-sofa"];
    if (c && g.key.startsWith("roundSofa")) {
      const spin = (v: THREE.Vector3) => v.sub(CENTRE.set(c.x, 0, c.z)).applyAxisAngle(UP, sofa).add(CENTRE);
      spin(a.at);
      spin(a.approach);
      a.facing = wrap(a.facing + sofa);
    }
    const open = this.world.area(g.area).nav.nearestOpen([a.approach.x, a.approach.z]);
    if (open) a.approach.set(open[0], 0, open[1]);
    return a;
  }
  /** Sit or lie there at once, so that leave() knows the way down. */
  private seat(a: WorldAnchor): void {
    this.char.enter(a);
    this.char.snap(a.at.x, a.at.z, a.facing);
    this.char.setPose(a.pose, { surface: a.at.y - this.pos.y, blend: 0, stroke: this.at?.live?.stroke });
    if (a.pose === "swim") this.pos.y = a.at.y;
  }
}
/** Where somebody is, as a spot, until the one they are after has been found. */
const here = (p: PersonActor): WorldSpot => ({ x: p.pos.x, y: 0, z: p.pos.z, facing: p.mover.heading, pose: "stand", approach: [p.pos.x, p.pos.z] });
const SHELF = /^(bookshelf|bookshelf-master|leisure-shelf)$/;
/** Pieces with doors, drawers or a lid. */
const OPENS = /wardrobe|cabinet|nightstand|fridge|microwave|kitchen-run|island|buffet|sideboard|dresser|shoe-cabinet|low-unit|washer|console|dirty-basket|rice-cooker/;
const UP = new THREE.Vector3(0, 1, 0);
const CENTRE = new THREE.Vector3();

export interface ActorContext {
  /** Turn of the round chair. */
  sofa: number;
  cat: CatActor | null;
  /** libie is up to something worth cheering at. */
  catBusy: boolean;
  /** The TV, when someone is watching it. */
  tv: THREE.Vector3 | null;
  /** What kind of programme is on, while it is playing. */
  tvMood: TvMood | null;
  call: { phase: "ringing" | "talking" | "photo"; video: boolean } | null;
  /** The doors and windows of the house. */
  doors: Doors | null;
  /** The eye of whoever plays. */
  viewer: THREE.Vector3 | null;
}
export interface Doors {
  setOpen(id: string, on: boolean): void;
  isOpen(id: string): boolean;
  /** Whoever stands at this point is on the way to open or shut that one by hand: it does not open by itself for them. */
  aim?(who: THREE.Vector3, id: string | null): void;
}

/* ---------------- small signs of life ---------------- */

/** Hearts while libie is stroked, a sleepy z over her basket, a twinkle on new clothes: one or two small draws, and only then. */
class Moments {
  private readonly layer: EffectPool;
  private readonly head = new THREE.Object3D();
  private hearts: Effect | null = null;
  private sleepy: Effect | null = null;
  private t = 0;

  constructor(root: THREE.Object3D) {
    this.layer = effectsLayer(root);
    // once under the floor, so that everything is prepared before it is needed
    const cellar = new THREE.Vector3(0, -40, 0);
    for (const e of [this.layer.play("hearts", cellar, HEARTS), this.layer.play("zzz", cellar, SLEEPY), this.layer.play("sparkles", cellar, TWINKLE)]) e.stop();
  }
  twinkle(p: PersonActor): void {
    this.layer.play("sparkles", p.char.root, TWINKLE);
  }
  update(dt: number, cat: CatActor): void {
    this.t += dt;
    cat.char.headTop(this.head.position);
    this.head.updateMatrixWorld(true);
    if (cat.purring !== (this.hearts !== null)) {
      if (this.hearts) { this.hearts.stop(); this.hearts = null; } else this.hearts = this.layer.play("hearts", this.head, HEARTS);
    }
    if (cat.dozing !== (this.sleepy !== null)) {
      if (this.sleepy) { this.sleepy.stop(); this.sleepy = null; } else this.sleepy = this.layer.play("zzz", this.head, SLEEPY);
    }
    this.layer.update(this.t);
  }
}
const HEARTS = { n: 3, size: 0.062, spread: 0.26, height: 0.42 };
const SLEEPY = { size: 0.045, height: 0.3, color: "terracotta" as const };
const TWINKLE = { box: [0.75, 1.3, 0.75] as [number, number, number], n: 10, size: 0.075, once: true };
/** Seconds on their feet with nothing to do: the one who is not being led about finds something sooner. */
const SIT_AFTER = 30;
const LOOK_AFTER = 13;
/** Two with nothing to do, near each other, have a few words first. */
const TALK_AFTER = 6;
const TALK_AGAIN = 40;
/** Nobody waters the same plant again within this time, or takes up the same thing. */
const NOT_AGAIN = 600;
/** Seats that are not for resting. */
const NO_SEAT = /toilet|tub|basin|^bed$|nightstand|scratch|^cat-|litter|treadmill|bike/;
/** Something to do for a while in any room, without opening or using anything up. */
const PASTIME = /^(plant-|planter-|balcony-tree|guest-plant-stand|bookshelf|leisure-shelf|standing-mirror|mirror-hall|coffee-table)/;

/** A tap's goal as one word, for telling whether it is still the same. */
const sentTo = (to: Point | SpotId | undefined): string => (to === undefined ? "" : typeof to === "string" ? to : `${to[0]},${to[1]}`);

/* ---------------- the fan who recognises an influencer ---------------- */

/** Fan dialogue goes to the app as an event: subtitle bubble + voice,
    and the selfie is saved into the influencer's album. */
export interface FanTalkDetail {
  speaker: string; line: string; who: Who; kind: "talk" | "sign" | "photo"; place: string;
}
const fanSay = (detail: FanTalkDetail): void => {
  try { window.dispatchEvent(new CustomEvent("fan-talk", { detail })); } catch { /* no window in tests */ }
};
const FAN_LINES: Record<Who, { hello: string; reply: string; sign: string; signed: string; photo: string; bye: string }> = {
  shu: {
    hello: "小鼠！真的是你！我天天刷你的小紅書，libie 太可愛了！",
    reply: "你好呀，謝謝你喜歡我們和 libie，今天過得好嗎？",
    sign: "可以幫我簽個名嗎？我帶了本子！",
    signed: "好呀，簽好了，要天天開心哦！",
    photo: "再一起拍張合照好不好？茄子！",
    bye: "謝謝小鼠！我會一直關注你的！",
  },
  tuan: {
    hello: "小團！刷到你的筆記了，你和小鼠太甜了！",
    reply: "哈哈謝謝，我們就是普普通通的小日子。",
    sign: "能簽個名嗎？就簽這裡！",
    signed: "簽好了，謝謝你的支持！",
    photo: "合照一張吧，我發小紅書 tag 你！",
    bye: "謝謝小團，祝你們和 libie 天天開心！",
  },
};

/** When 小團 or 小鼠 is a 小紅書網紅 (over 900 likes) and arrives somewhere
    outside, a passer-by really appears: walks over waving, says hello,
    poses for a selfie together, waves goodbye and walks off. Once per
    visit to a place, per influencer. */
class FanActor {
  readonly char: PersonCharacter;
  private readonly mover: Mover;
  private phase: "idle" | "approach" | "greet" | "leave" = "idle";
  private t = 0;
  private area: AreaId = "home";
  private target: PersonActor | null = null;
  private spawn: Point = [0, 0];
  private heading = 0;
  private readonly prevArea: Record<Who, AreaId> = { tuan: "home", shu: "home" };
  private readonly serial: Record<Who, number> = { tuan: 0, shu: 0 };
  private readonly greeted = new Set<string>();
  private readonly lookAt = new THREE.Vector3();
  private readonly notebook: THREE.Group;
  private spoken = new Set<string>();

  constructor(private readonly world: World) {
    this.char = buildExtra("shopper", { seed: 42 });
    this.char.root.visible = false;
    this.char.nameTag.visible = false;
    this.char.setExpression("smile");
    this.mover = new Mover(this.char.root.position, world.area("home").nav);
    // the autograph notebook the fan holds out when asking for a signature
    this.notebook = new THREE.Group();
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.035),
      new THREE.MeshStandardMaterial({ color: "#ff2442", roughness: 0.7 }));
    const page = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.36, 0.04),
      new THREE.MeshStandardMaterial({ color: "#fff8ec", roughness: 0.9 }));
    page.position.z = 0.006;
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: "#2c5f6e", roughness: 0.5 }));
    pen.position.set(0.2, 0, 0.05); pen.rotation.z = 0.5;
    this.notebook.add(cover, page, pen);
    this.notebook.position.set(0, 0.95, 0.42);
    this.notebook.rotation.x = -0.5;
    this.notebook.visible = false;
    this.char.root.add(this.notebook);
  }
  get pos(): THREE.Vector3 { return this.char.root.position; }
  get visible(): boolean { return this.phase !== "idle"; }

  private start(person: PersonActor): boolean {
    const area = person.area;
    const nav = this.world.area(area).nav;
    const [bx1, bz1, bx2, bz2] = this.world.area(area).bounds;
    // beside the influencer, a little in front, on free floor
    let beside: Point | null = null;
    for (const r of [0.85, 1.05, 1.3]) {
      for (let k = 0; k < 16 && !beside; k++) {
        const a = (k / 16) * TAU;
        const q: Point = [person.pos.x + Math.sin(a) * r, person.pos.z + Math.cos(a) * r];
        if (q[0] > bx1 + 0.4 && q[0] < bx2 - 0.4 && q[1] > bz1 + 0.4 && q[1] < bz2 - 0.4 && !nav.blocked(q[0], q[1])) beside = q;
      }
      if (beside) break;
    }
    if (!beside) return false;
    // spawn a few metres away, preferring the camera side (+z), with a
    // real walking route to the influencer that avoids the furniture
    let best: { spawn: Point; path: Point[] } | null = null;
    for (const r of [5.2, 4.2, 6.2, 3.4]) {
      for (let k = 0; k < 24 && !best; k++) {
        const a = (k / 24) * TAU;
        const q: Point = [person.pos.x + Math.sin(a) * r, person.pos.z + Math.cos(a) * r];
        if (q[0] < bx1 + 0.4 || q[0] > bx2 - 0.4 || q[1] < bz1 + 0.4 || q[1] > bz2 - 0.4 || nav.blocked(q[0], q[1])) continue;
        const path = this.world.route(nav, q, beside);
        if (path && pathLength({ x: q[0], z: q[1] }, path) > 1.6) best = { spawn: q, path };
      }
      if (best) break;
    }
    if (!best) return false;
    this.area = area;
    this.target = person;
    this.spawn = best.spawn;
    this.pos.set(best.spawn[0], this.world.floorY(area, best.spawn[0], best.spawn[1]), best.spawn[1]);
    this.char.root.visible = true;
    this.char.setPose("stand", { blend: 0 });
    this.char.snap(best.spawn[0], best.spawn[1], Math.atan2(person.pos.x - best.spawn[0], person.pos.z - best.spawn[1]));
    this.mover.nav = nav;
    this.mover.start(best.path, 1.45);
    this.heading = this.mover.heading;
    this.char.setAction("wave", { intensity: 1.1 });
    this.phase = "approach";
    this.t = 0;
    return true;
  }

  private finish(): void {
    this.phase = "idle";
    this.target = null;
    this.char.root.visible = false;
    this.mover.stop();
  }

  update(dt: number, people: readonly PersonActor[], bodies: readonly Body[]): void {
    for (const p of people) {
      if (p.area !== this.prevArea[p.who]) {
        this.prevArea[p.who] = p.area;
        if (p.area !== "home") this.serial[p.who]++;
      }
    }
    if (this.phase === "idle") {
      for (const p of people) {
        if (p.area === "home" || !p.arrived || !isInfluencer(p.who)) continue;
        const key = `${p.who}:${p.area}:${this.serial[p.who]}`;
        if (this.greeted.has(key)) continue;
        this.greeted.add(key);
        if (this.start(p)) break;
      }
      if (this.phase === "idle") return;
    }
    const target = this.target;
    if (!target || target.area !== this.area) { this.finish(); return; }
    this.t += dt;
    let speed = 0;
    if (this.phase === "approach" || this.phase === "leave") {
      const done = this.mover.step(dt, bodies);
      speed = this.mover.speed;
      this.heading = this.mover.heading;
      this.pos.y = this.world.floorY(this.area, this.pos.x, this.pos.z);
      if (done) {
        if (this.phase === "leave") { this.finish(); return; }
        this.phase = "greet";
        this.t = 0;
        this.spoken = new Set();
        this.char.setAction("cheer", { intensity: 1.1 });
      }
    } else {
      // Face the influencer: hello and chat, autograph, selfie, goodbye.
      // 小鼠/小團 answer back, sign the notebook and pose for the photo.
      this.heading = Math.atan2(target.pos.x - this.pos.x, target.pos.z - this.pos.z);
      this.char.setLookAt(this.lookAt.set(target.pos.x, target.pos.y + 1.2, target.pos.z));
      const lines = FAN_LINES[target.who];
      const name = target.who === "shu" ? "小鼠" : "小團";
      const sayOnce = (key: string, at: number, speaker: string, line: string, kind: FanTalkDetail["kind"] = "talk") => {
        if (this.t >= at && !this.spoken.has(key)) {
          this.spoken.add(key);
          fanSay({ speaker, line, who: target.who, kind, place: this.area });
        }
      };
      sayOnce("hello", 0.1, "路人粉絲", lines.hello);
      sayOnce("reply", 2.2, name, lines.reply);
      sayOnce("sign", 4.2, "路人粉絲", lines.sign, "sign");
      sayOnce("signed", 6.4, name, lines.signed, "sign");
      sayOnce("photo", 8.2, "路人粉絲", lines.photo, "photo");
      sayOnce("bye", 10.6, "路人粉絲", lines.bye);
      const action: PersonAction =
        this.t < 2.2 ? "cheer" : this.t < 4.2 ? "talk" : this.t < 8.2 ? "carry" : this.t < 10.6 ? "callVideo" : "wave";
      if (this.char.action !== action) this.char.setAction(action, { intensity: 1.1 });
      this.notebook.visible = this.t >= 4.2 && this.t < 8.2;
      const theirs: PersonAction =
        this.t < 2.2 ? "wave" : this.t < 4.2 ? "talk" : this.t < 8.2 ? "press" : this.t < 10.6 ? "callVideo" : "wave";
      if (target.char.action !== theirs) target.char.setAction(theirs, { intensity: 1.05 });
      if (this.t >= 11.8) {
        this.notebook.visible = false;
        const nav = this.world.area(this.area).nav;
        const path = this.world.route(nav, [this.pos.x, this.pos.z], this.spawn);
        if (!path) { this.finish(); return; }
        this.mover.nav = nav;
        this.mover.start(path, 1.45);
        this.char.setAction("wave", { intensity: 1 });
        this.phase = "leave";
        this.t = 0;
      }
    }
    this.char.update(dt, speed, this.heading);
  }
  dispose(): void { this.char.dispose(); }
}

/* ---------------- everyone together ---------------- */

export class Actors {
  readonly world: World;
  readonly tuan: PersonActor;
  readonly shu: PersonActor;
  readonly people: readonly PersonActor[];
  readonly cat: CatActor;
  private readonly bodies: Body[];
  /** Whom the two walk around: each other and libie. */
  private readonly walkers: Body[];
  private readonly ctx: ActorContext;
  private readonly tvPoint: THREE.Vector3 | null;
  private readonly moments: Moments;
  /** The passer-by fan who walks over to an influencer. */
  readonly fan: FanActor;
  /** 小鼠's pregnancy belly, growing with the weeks. */
  private readonly belly: THREE.Mesh;
  /** The baby in its crib (home, or the hospital nursery), behaving by personality. */
  readonly baby: THREE.Group;
  private readonly babyBody: THREE.Group;
  private readonly babyBlanket: THREE.MeshStandardMaterial;
  private babyT = 0;
  private photoPoseUntil = 0;
  private scene: Scene3D | null = null;
  /** Tests can send someone to a spot; the next scene change ends it. */
  private readonly orders: { tuan?: Point | SpotId; shu?: Point | SpotId } = {};

  /** Made one after the other by the loading steps, so that the screen keeps answering in between. */
  constructor(home: HomeBuild, world: World, tuan: PersonActor, shu: PersonActor, cat: CatActor) {
    this.world = world;
    this.tuan = tuan;
    this.shu = shu;
    this.people = [this.tuan, this.shu];
    this.cat = cat;
    this.bodies = [this.tuan.body, this.shu.body];
    this.walkers = [...this.bodies, cat.body];
    const tv = home.items["tv-stand"];
    this.tvPoint = tv ? new THREE.Vector3(tv.x, 0.95, tv.z) : null;
    this.ctx = { sofa: 0, cat: this.cat, catBusy: false, tv: null, tvMood: null, call: null, doors: null, viewer: null };
    this.moments = new Moments(home.group);
    this.fan = new FanActor(world);
    this.belly = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 14),
      new THREE.MeshStandardMaterial({ color: "#e8a0a8", roughness: 0.9 }));
    this.belly.visible = false;
    this.shu.char.root.add(this.belly);
    // baby: crib with rails, blanket, head with hat; body group animates
    this.baby = new THREE.Group();
    const cribMat = new THREE.MeshStandardMaterial({ color: "#fdfcfa", roughness: 0.6 });
    const cribBase = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 0.62), cribMat);
    cribBase.position.y = 0.42;
    this.baby.add(cribBase);
    for (let i = 0; i < 6; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 6), cribMat);
      bar.position.set(-0.36 + i * 0.145, 0.82, 0.29);
      this.baby.add(bar);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.05, 0.05), cribMat);
    rail.position.set(0, 1.04, 0.29);
    this.baby.add(rail);
    for (const [lx, lz] of [[-0.36, -0.24], [0.36, -0.24], [-0.36, 0.24], [0.36, 0.24]] as const) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 8), cribMat);
      leg.position.set(lx, 0.12, lz);
      this.baby.add(leg);
    }
    this.babyBody = new THREE.Group();
    this.babyBody.position.y = 0.66;
    this.babyBlanket = new THREE.MeshStandardMaterial({ color: "#e8a0a8", roughness: 0.95 });
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.17, 0.64), this.babyBlanket);
    blanket.position.set(0, 0.08, 0.06);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12),
      new THREE.MeshStandardMaterial({ color: "#ffd9b8", roughness: 0.8 }));
    head.position.set(0, 0.17, -0.33);
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 10), this.babyBlanket);
    hat.position.set(0, 0.22, -0.35);
    hat.scale.set(1, 0.72, 1);
    this.babyBody.add(blanket, head, hat);
    this.baby.add(this.babyBody);
    this.baby.visible = false;
    this.baby.position.set(-14.2, 0, -2.1); // beside the master bed at home
    // manual check-in photo: both raise a phone and pose for a moment
    try {
      window.addEventListener("photo-pose", () => { this.photoPoseUntil = performance.now() + 2600; });
    } catch { /* no window in tests */ }
  }

  /** The doors and windows of the house, and the eye of whoever plays. */
  connect(doors: Doors, viewer: THREE.Vector3): void {
    this.ctx.doors = doors;
    this.ctx.viewer = viewer;
  }
  /** Tapped: a look up and a smile. */
  greet(who: Who): void { this[who].greet(); }
  /** That door or window was tapped: once more, if they stand at it. */
  tapAgain(opening: string): void { if (this[this.leading].at?.opening === opening) this.again(); }
  /** The thing they stand at was tapped once more. */
  again(): void { this[this.leading].again(this.ctx.doors); }
  /** The channel on the TV right now (null while it is paused or off). */
  setTvMood(mood: TvMood | null): void { this.ctx.tvMood = mood; }
  setCall(call: { phase: "ringing" | "talking" | "photo"; video: boolean } | null): void { this.ctx.call = call; }
  setScene(scene: Scene3D): void {
    if (this.scene && scene.again !== this.scene.again) this.again();
    this.scene = scene;
    this.orders.tuan = this.orders.shu = undefined;
    this.apply();
  }
  order(who: Who, to: Point | SpotId): void {
    this.orders[who] = to;
    this.apply();
  }
  private apply(): void {
    const s = this.scene;
    if (!s) return;
    for (const p of this.people) {
      const a = s[p.who];
      const walk = this.orders[p.who] ?? this.seatOf(p.who) ?? s.walk?.[p.who];
      const g = this.goalFor(a, walk, p);
      const rest = this.rests[p.who];
      if (rest.act && !g.action && g.walk && g.key === rest.seat && g.pose !== "stand") {
        g.action = rest.act;
        g.sig += rest.act;
      }
      p.plan(g, (walk === undefined ? (a.first ?? []) : this.fetchFor(walk)).flatMap((e) => this.errandFor(e, a, p)));
    }
    this.cat.setScene(s.cat, this.callerOf());
    for (const p of this.people) this.track(p);
    this.ctx.tv = s.things.tv ? this.tvPoint : null;
  }
  /** Who calls libie: she goes to that one. */
  private callerOf(): PersonActor | null {
    let best: PersonActor | null = null;
    let least = Infinity;
    for (const p of this.people) {
      if (p.final?.area !== "home") continue;
      const d = p.pos.distanceToSquared(this.cat.pos) - (p.final.action === "callCat" ? 1e6 : 0);
      if (d < least) { least = d; best = p; }
    }
    return best;
  }

  /** What they found for themselves, as long as nobody sent them anywhere else. */
  private seatOf(who: Who): SpotId | null {
    const r = this.rests[who];
    return r.seat && r.to === sentTo(this.scene?.walk?.[who]) ? r.seat : null;
  }

  /** Sent to a seat with a book or a drink: that comes from somewhere too. */
  private fetchFor(walk: Point | SpotId): Errand[] {
    if (typeof walk !== "string" || !walk.startsWith("item:")) return [];
    const { home } = this.world;
    const it = home.items[walk.slice(5).split(".")[0]!];
    const act = this.visitAction(walk);
    if (!it || (act !== "read" && act !== "drink")) return [];
    if (act === "drink") return [{ spot: "item:tea-table-1.serve", action: "pickUp", seconds: 1.3, carry: "cup" }];
    const shelf = SHELF.test(it.id) ? it : Object.values(home.items).find((q) => SHELF.test(q.id) && q.room === it.room);
    return shelf ? [{ spot: SHELF.test(it.id) ? walk : `item:${shelf.id}.use`, action: "pickUp", seconds: 1.2, carry: "book" }] : [];
  }
  private errandFor(e: Errand, a: ActorScene, p: PersonActor): Goal[] {
    if (!/^(cat|mate)\./.test(e.spot) && !this.world.resolve(e.spot)) return []; // nothing there to fetch it from
    const g = this.make(e.spot, p, { ...a, spot: e.spot, pose: e.pose, action: e.action, drink: e.drink ?? a.drink, needs: undefined }, false);
    g.seconds = e.seconds;
    g.carry = e.carry;
    return [g];
  }
  private goalFor(a: ActorScene, walk: Point | SpotId | undefined, p: PersonActor): Goal {
    if (walk !== undefined && typeof walk !== "string") {
      const area = this.world.areaAt(walk[0]);
      const nav = this.world.area(area).nav;
      const [x, z] = nav.nearestOpen(walk) ?? walk;
      const key = `floor:${x.toFixed(2)},${z.toFixed(2)}`;
      return {
        key, area, spot: { x, y: 0, z, facing: p.mover.heading, pose: "stand", approach: [x, z] }, posed: undefined,
        pose: "stand", action: null, intensity: 1, drink: undefined, soup: false, effects: null, live: undefined, walk: true, sig: key,
        chase: null, from: null, rev: 0, needs: null, seconds: 0, carry: undefined, opening: null, wants: false,
      };
    }
    let id = walk ?? a.spot;
    if (walk && this.taken(p, walk)) {
      const free = this.seatBeside(p, walk);
      if (!free) {
        // every seat of it is taken: stand beside it
        const at = this.world.resolve(walk)?.spot.approach;
        if (at) return this.goalFor(a, at, p);
      } else id = free;
    }
    return this.make(id, p, a, walk !== undefined);
  }
  private make(asked: SpotId, p: PersonActor, a: ActorScene, walk: boolean): Goal {
    const live = /^(cat|mate)\./.exec(asked)?.[1] as Goal["chase"] | undefined;
    const opening = /^(?:door|window):([^|]+)/.exec(asked)?.[1] ?? null;
    const id = opening ? (this.world.openingSide(asked, p.pos) as SpotId) : asked;
    const found: Found = live ? { area: live === "cat" ? "home" : p.area, spot: here(p) } : (this.visitorSpot(id, p) ?? this.world.resolve(id) ?? this.lost(p.who));
    const posed = walk ? undefined : a.pose;
    const pose = posed ?? found.spot.pose;
    const action = walk || (opening && !a.action) ? this.visitAction(id) : (a.action ?? null);
    const effects = walk ? (pose === "sleep" || pose === "side" ? NAP : null) : (a.effects ?? null);
    const intensity = a.intensity ?? 1;
    const soup = isSoup(this.scene?.things.dish ?? null);
    const needs = a.needs && !walk ? a.needs : (live ?? null);
    return {
      key: id, area: found.area, spot: found.spot, posed, pose, action, intensity, drink: walk ? undefined : a.drink, soup, effects, walk,
      live: found.area === "home" || live ? undefined : placeIfBuilt(found.area)?.live[id.slice(id.indexOf("/") + 1)],
      standIn: found.standIn, chase: live ?? null, from: null, rev: 0, needs, seconds: 0, carry: undefined, opening,
      wants: opening !== null && !this.ctx.doors?.isOpen(opening),
      sig: `${id}|${found.standIn ? "nearby|" : ""}${pose}|${action}|${intensity}|${a.drink}|${soup}|${walk ? "walk" : ""}|${needs ?? ""}|${effects ? JSON.stringify(effects) : ""}`,
    };
  }
  /** What somebody does at a place they were sent to by a tap. */
  private visitAction(id: string): PersonAction | null {
    const opening = this.world.home.openings.find((o) => o.key === id || o.back === id);
    if (opening) return opening.action;
    if (!id.startsWith("item:")) return VISIT_PLACE[id.slice(0, id.search(/[.:]/))] ?? null;
    const [piece, name] = id.slice(5).split(".") as [string, string?];
    const it = this.world.home.items[piece];
    // on a seat nobody opens anything
    if (!it || (this.world.resolve(id as SpotId)?.spot.pose ?? "stand") !== "stand" && this.world.resolve(id as SpotId)?.spot.pose !== "crouch") return VISIT[piece] === "read" || VISIT[piece] === "phone" || VISIT[piece] === "drink" ? VISIT[piece]! : null;
    if (VISIT[piece] && !(piece === "food-bowls" && name !== "pour")) return VISIT[piece]!;
    if (it.label === "盆栽") return "waterPlant";
    if (it.label === "燈") return "press";
    return it.opens || OPENS.test(piece) ? "openDoor" : null;
  }
  /** In front of one of the other people outside. */
  private visitorSpot(id: string, p: PersonActor): Found | null {
    if (!id.startsWith("visitor:") || p.area === "home") return null;
    const box = placeIfBuilt(p.area)?.taps.find((q) => q.label === `npc:${id.slice(8)}`)?.box;
    if (!box) return null;
    const c = box.getCenter(new THREE.Vector3());
    const spot = inFrontOf(this.world.floorOf(p.area), { x: c.x, y: 0, z: c.z, facing: turnTo(c, p.pos) }, p.pos, 0.75);
    return spot && { area: p.area, spot };
  }

  /** Works out where libie or the other one is for whoever is after them, and again when they have moved. */
  private track(p: PersonActor): void {
    const g = p.goal;
    if (!g?.chase) return;
    const other = p === this.tuan ? this.shu : this.tuan;
    if (g.chase === "cat") {
      const c = this.cat.rest();
      if (g.from && Math.hypot(c.x - g.from.x, c.z - g.from.z) < 0.22 && Math.abs(c.y - g.from.y) < 0.1) {
        // nearly there: is the other one in the way by now?
        if (g.near || p.phase !== "walking" || p.mover.left > 2.2) return;
        g.near = true;
        if (other.area !== "home" || !through(p.pos, g.spot, other.pos)) return;
      }
      if (g.from && p.at === g && p.phase === "there" && Math.hypot(c.x - p.pos.x, c.z - p.pos.z) < 0.72 && c.y > 0.16 === g.from.y > 0.16) {
        p.followTurn(c);
        return;
      }
      const o = other.goal;
      const spot = besideCat(this.world.floorOf("home"), c, p.pos, o?.chase === "cat" && o.from ? o.spot : other.area === "home" && other.phase === "there" && !o?.chase ? other.pos : null);
      if (spot) p.retarget(spot, c);
      else if (!g.from) g.from = { ...c };
      return;
    }
    if (other.area !== p.area) return;
    const o = other.goal;
    if (o?.chase === "mate") {
      // both: they meet on the way
      if (g.from) return;
      const nav = this.world.area(p.area).nav;
      const a = this.tuan.pos;
      const b = this.shu.pos;
      const path = this.world.route(nav, [a.x, a.z], [b.x, b.z]);
      const m = path && meetHalfway(this.world.floorOf(p.area), a, path);
      const at: Spot3 = { x: b.x, y: 0, z: b.z, facing: 0 };
      if (!m) { g.from = o.from = at; return; }
      this.tuan.retarget(m[0], at);
      this.shu.retarget(m[1], at);
      return;
    }
    const r = other.restSpot();
    if (g.from && Math.hypot(r.x - g.from.x, r.z - g.from.z) < 0.35) return;
    if (g.from && p.at === g && p.phase === "there" && Math.hypot(r.x - p.pos.x, r.z - p.pos.z) < 0.95) {
      p.followTurn(r);
      return;
    }
    const spot = inFrontOf(this.world.floorOf(p.area), r, p.pos);
    if (spot) p.retarget(spot, r);
    else if (!g.from) g.from = { ...r };
  }
  /** Is the other one in that seat, or on the way to it? Whoever sits there already keeps it. */
  private taken(p: PersonActor, id: SpotId): boolean {
    const mine = this.world.resolve(id)?.spot;
    const other = p === this.tuan ? this.shu : this.tuan;
    const s = this.scene;
    if (!mine || mine.pose === "stand" || !s) return false;
    const theirs = s.walk?.[other.who];
    const to = typeof theirs === "string" ? theirs : theirs ? null : s[other.who].spot;
    const spot = to && this.world.resolve(to)?.spot;
    if (!spot || Math.hypot(spot.x - mine.x, spot.z - mine.z) > 0.4) return false;
    if (!theirs || other.at?.key === to) return true;
    return p.at?.key !== id && p === this.shu;
  }
  private seatBeside(p: PersonActor, id: SpotId): SpotId | null {
    if (!id.startsWith("item:")) return null;
    const item = this.world.home.items[id.slice(5).split(".")[0]!];
    for (const a of item?.piece.userData.piece.anchors ?? []) {
      const next = `item:${item!.id}.${a.name}` as SpotId;
      if (a.pose === "sit" && !this.taken(p, next)) return next;
    }
    return null;
  }

  /** A name nobody knows: the middle of the living room, side by side. */
  private lost(who: Who): { area: AreaId; spot: WorldSpot } {
    const at: Point = [who === "tuan" ? 0.2 : 1.2, -2.4];
    const [x, z] = this.world.area("home").nav.nearestOpen(at) ?? at;
    return { area: "home", spot: { x, y: 0, z, facing: 0, pose: "stand", approach: [x, z] } };
  }

  /** Everyone at once where they belong. */
  snapAll(sofa = 0): void {
    this.cat.snap();
    for (const p of this.people) {
      p.skipErrands();
      if (p.goal?.chase) p.goal.from = null;
    }
    for (const p of this.people) this.track(p);
    for (const p of this.people) p.snap(this.people, sofa);
  }
  /** Someone is going out or coming home. */
  get travelling(): boolean {
    return this.people.some((p) => p.goal !== null && p.goal.area !== p.area);
  }
  travel(sofa = 0): void {
    for (const p of this.people) if (p.goal && p.goal.area !== p.area) p.snap(this.people, sofa);
  }

  /** A place has just been put together: whoever was said to be there goes to their real spot. */
  placeBuilt(id: PlaceId, sofa = 0): void {
    if (!this.people.some((p) => p.goal?.standIn && p.goal.area === id)) return;
    this.apply();
    for (const p of this.people) if (p.area === id) p.claim.on = false;
    for (const p of this.people) if (p.at?.standIn && p.area === id && p.goal?.area === id) p.snap(this.people, sofa);
  }

  /** Tells the places what the two are doing there: the treadmill runs once someone is on it. */
  private readonly steps = new Map<PlaceId, string | null>();
  private tellPlaces(): void {
    for (const p of this.people) if (p.goal && p.goal.area !== "home" && !this.steps.has(p.goal.area)) this.steps.set(p.goal.area, null);
    for (const [id, was] of this.steps) {
      const place = placeIfBuilt(id);
      if (!place) continue;
      let step: string | null = null;
      let now = false;
      for (const p of this.people) {
        const g = p.goal;
        if (g?.area !== id || p.area !== id || g.walk) continue;
        // through the supermarket the place leads the way, elsewhere they walk there first
        if (!place.early && !p.arrived) continue;
        step ??= g.key.slice(g.key.indexOf("/") + 1, g.key.lastIndexOf("."));
        now ||= p.fresh;
      }
      if (step === null && this.people.some((p) => p.area === id && p.goal?.area === id)) continue;
      if (step === was) continue;
      this.steps.set(id, step);
      place.begin(step, now);
    }
    for (const p of this.people) p.fresh = false;
  }

  private readonly company: CatCompany = { petted: false, wand: null, coming: null, hungry: false, caller: null, people: [] };
  update(dt: number, sofa: number): void {
    this.world.newFrame();
    this.tellPlaces();
    this.ctx.sofa = sofa;
    this.ctx.catBusy = this.cat.phase === "tunnel" || (this.cat.phase === "there" && this.cat.char.action !== null);
    for (const p of this.people) {
      this.track(p);
      p.update(dt, this.people, this.walkers, this.ctx);
    }
    const c = this.company;
    c.people = this.people;
    c.petted = c.hungry = false;
    c.wand = c.coming = c.caller = null;
    for (const p of this.people) {
      if (p.area !== "home") continue;
      if (p.petting(this.cat.pos)) c.petted = true;
      if (p.playing) c.wand ??= p;
      if (p.goal?.chase === "cat" && (!c.coming || p.pos.distanceToSquared(this.cat.pos) < c.coming.pos.distanceToSquared(this.cat.pos))) c.coming = p;
      if (p.plans("feedCat")) c.hungry = true;
      if (p.final?.action === "callCat") c.caller = p;
    }
    c.coming ??= this.scene?.cat.action === "come" ? (c.caller ??= this.callerOf()) : null;
    this.cat.update(dt, this.bodies, c);
    this.clock += dt;
    for (const p of this.people) this.rest(p, dt);
    this.smallTalk(dt);
    this.moments.update(dt, this.cat);
    this.fan.update(dt, this.people, this.bodies);
    if (performance.now() < this.photoPoseUntil) {
      this.tuan.char.setAction("callVideo", { intensity: 1.1 });
      this.shu.char.setAction("wave", { intensity: 1.1 });
      this.tuan.char.setExpression("happy");
      this.shu.char.setExpression("happy");
    }
    this.updatePregnancy(dt);
  }

  /** Belly grows with the weeks; after birth the baby lies in the crib
      (nursery while they are at the hospital, beside the master bed at
      home) kicking / laughing / crying / sleeping by personality. */
  private updatePregnancy(dt: number): void {
    const v = getPregnancyVisual();
    const pregnant = v.stage === "pregnant";
    this.belly.visible = pregnant;
    if (pregnant) {
      const k = bellyScale(v.weeks);
      const lying = this.shu.char.pose === "sleep" || this.shu.char.pose === "spa" || this.shu.char.pose === "side";
      const r = 0.35 + k * 0.85;
      this.belly.scale.set(r, r * 1.08, r * 0.92);
      this.belly.position.set(0, lying ? 0.3 : 0.74, lying ? 0.02 : 0.13 + k * 0.09);
    }
    const born = v.stage === "born";
    this.baby.visible = born;
    if (!born) return;
    this.babyBlanket.color.set(v.gender === "boy" ? "#a9cbd9" : "#e8a0a8");
    const atHospital = this.people.some((p) => p.area === "hospital");
    if (atHospital) this.baby.position.set(1300 + 8.7, 0.18, -4.25);
    else this.baby.position.set(-14.2, 0, -2.1);
    this.babyT += dt;
    const pers = personalityById(v.personality);
    const t = this.babyT;
    // behaviour follows personality: lively kicks, clingy cries (shakes),
    // smiley bobs, sleepy barely moves
    const kick = Math.sin(t * (2 + pers.kick * 5)) * 0.14 * pers.kick;
    const cryShake = pers.cry > 0.5 && Math.sin(t * 0.7) > 0.55 ? Math.sin(t * 26) * 0.02 : 0;
    const laughBob = pers.laugh > 0.7 && Math.sin(t * 0.9 + 2) > 0.4 ? Math.abs(Math.sin(t * 7)) * 0.045 : 0;
    const calm = 1 - pers.sleep * 0.75;
    this.babyBody.rotation.z = kick * calm + cryShake;
    this.babyBody.rotation.x = Math.sin(t * (1.5 + pers.kick * 3)) * 0.07 * pers.kick * calm;
    this.babyBody.position.y = 0.66 + laughBob + Math.sin(t * 2.2) * 0.008 * calm;
  }

  /* ---- left to themselves ---- */
  /** Who is being led about just now. */
  leading: Who = "tuan";
  private readonly rests: Record<Who, { to: string; t: number; for: number; seat: SpotId | null; last: string; act: PersonAction | null }> = {
    tuan: { to: "", t: 0, for: 0, seat: null, last: "", act: null }, shu: { to: "", t: 0, for: 0, seat: null, last: "", act: null },
  };
  private readonly did = new Map<string, number>();
  private clock = 0;
  private talkIn = TALK_AFTER;
  /** Both on their feet with nothing in hand, close by: they turn to each other. One of them sitting there looks up. */
  private smallTalk(dt: number): void {
    const { tuan, shu } = this;
    const free = (p: PersonActor) => p.idle && p.area === "home" && !p.chatting && (p.goal?.walk ?? false);
    const a = free(tuan);
    const b = free(shu);
    const near = (a || b) && tuan.area === shu.area && tuan.phase === "there" && shu.phase === "there" && tuan.pos.distanceToSquared(shu.pos) < 6.5
      && this.world.floorOf("home").together(tuan.pos.x, tuan.pos.z, shu.pos.x, shu.pos.z);
    const other = a ? shu : tuan;
    if (!near || ((!a || !b) && (!other.seated || other.char.pose === "sleep" || other.char.pose === "side" || other.char.pose === "prone"))) {
      this.talkIn = Math.max(this.talkIn, TALK_AFTER);
      return;
    }
    this.talkIn -= dt;
    if (this.talkIn > 0) return;
    this.talkIn = TALK_AGAIN;
    const long = 7 + Math.random() * 5;
    for (const [p, on] of [[tuan, a], [shu, b]] as const) if (on) p.chat(long); else p.listen(long);
  }
  /** Sent somewhere and then forgotten: after a while they water a plant, look at a book, stroke libie or sit down, all in the same room. */
  private rest(p: PersonActor, dt: number): void {
    const r = this.rests[p.who];
    const to = sentTo(this.scene?.walk?.[p.who]);
    if (to !== r.to) {
      const had = r.seat;
      r.to = to;
      r.t = r.for = 0;
      r.seat = null;
      if (had) this.apply();
    }
    // busy where they were sent, or sitting there: nothing to look for
    if (!to || p.phase !== "there" || p.area !== "home" || (!r.seat && !p.idle)) return;
    if (p.chatting) return;
    r.t += dt;
    // what they picked is done: a moment to look at it, then on
    const over = r.seat !== null && p.idle && r.t > 3.5 && p.phase === "there";
    if (!over && r.t < (r.seat ? r.for : p.who === this.leading ? SIT_AFTER : LOOK_AFTER)) return;
    r.t = 0;
    const thing = this.pastime(p, r.last);
    // nothing left to do here and nowhere to sit: over to the next room
    const seat = this.freeSeat(p, false) ?? (thing ? null : this.freeSeat(p, true));
    r.seat = (r.seat === seat || Math.random() < 0.5 ? thing : null) ?? seat ?? thing;
    r.act = r.seat === seat && Math.random() < 0.6 ? "phone" : null;
    r.for = r.seat === seat ? 45 + Math.random() * 40 : 16 + Math.random() * 8;
    r.last = r.seat ?? "";
    if (r.seat && r.seat !== seat) this.did.set(r.seat.slice(0, 5) === "item:" ? r.seat : "cat", this.clock);
    if (r.seat) this.apply();
  }
  private pastime(p: PersonActor, last: string): SpotId | null {
    const { home } = this.world;
    const room = roomAt(p.pos.x, p.pos.z);
    const cat = `cat.${p.who}` as SpotId;
    if (last !== cat && this.cat.still && this.scene?.cat.action == null && roomAt(this.cat.pos.x, this.cat.pos.z) === room && this.clock - (this.did.get("cat") ?? -1e6) > 90 && Math.random() < 0.6) return cat;
    let best: SpotId | null = null;
    let least = Infinity;
    for (const it of Object.values(home.items)) {
      if (it.room !== room || !PASTIME.test(it.id) || !it.piece.visible) continue;
      const id = `item:${it.id}.use` as SpotId;
      const s = home.spots[id];
      if (!s || id === last || this.clock - (this.did.get(id) ?? -1e6) < NOT_AGAIN) continue;
      const cost = Math.hypot(s.x - p.pos.x, s.z - p.pos.z) + Math.random() * 3;
      if (cost < least) { least = cost; best = id; }
    }
    return best;
  }
  private freeSeat(p: PersonActor, anywhere: boolean): SpotId | null {
    const { home } = this.world;
    const room = roomAt(p.pos.x, p.pos.z);
    const other = p === this.tuan ? this.shu : this.tuan;
    let best: SpotId | null = null;
    let bestD = anywhere ? 18 : 6;
    for (const it of Object.values(home.items)) {
      if ((anywhere ? it.room !== "livingRoom" && it.room !== "kitchen" : it.room !== room) || NO_SEAT.test(it.id)) continue;
      for (const a of it.piece.userData.piece.anchors) {
        const id = `item:${it.id}.${a.name}` as SpotId;
        const s = a.pose === "sit" ? home.spots[id] : undefined;
        if (!s || Math.hypot(other.pos.x - s.x, other.pos.z - s.z) < 0.7 || (other.claim.on && Math.hypot(other.claim.x - s.x, other.claim.z - s.z) < 0.7)) continue;
        const d = Math.hypot(p.pos.x - s.x, p.pos.z - s.z);
        if (d < bestD) { bestD = d; best = id; }
      }
    }
    return best;
  }

  /** Other clothes, with a twinkle when they change in front of us. */
  dress(who: Who, outfit: OutfitId, look?: Look | null): void {
    const p = this[who];
    if (p.dress(outfit, look) && p.area === "home" && p.phase !== "new") this.moments.twinkle(p);
  }

  /** Builds the clothes nobody wears yet, one set per call. Returns false when all are there. */
  prepareClothes(k: number, now: Record<Who, OutfitId>): boolean {
    const p = this.people[k % 2]!;
    const n = Math.floor(k / 2);
    if (n < OUTFITS.length) p.char.setOutfit(OUTFITS[n]!);
    p.char.setOutfit(now[p.who]);
    return k + 1 < OUTFITS.length * 2;
  }

  dispose(): void {
    for (const p of this.people) p.char.dispose();
    this.cat.char.dispose();
    this.fan.dispose();
  }
}
