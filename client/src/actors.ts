import * as THREE from "three";
import type { HomeBuild, HomeItem } from "./furnish";
import { KEEP_APART, Mover, pathLength, type Body } from "./mover";
import { NavGrid } from "./nav";
import { HOME, WALLS, roomAt, wallRects, type Point, type Rect } from "./plan";
import { getPlace, placeIfBuilt, PLACE_ORIGIN, type SpotLive } from "./places";
import { buildLibie, buildShu, buildTuan } from "./parts/characters";
import { buildExtra } from "./parts/characters/extras";
import { isInfluencer } from "./xhs";
import { bellyScale, getPregnancyVisual, personalityById } from "./pregnancy";
import { effectsLayer, type Effect, type EffectPool } from "./parts/effects/effects";
import type {
  ActionOptions, CatAction, CatCharacter, CatPose, Effects, Expression, Look, OutfitId, PersonAction, PersonCharacter, PersonPose, WorldAnchor,
} from "./parts/characters/types";
import type { TvMood } from "./tv";
import { isSoup, type ActorScene, type CatScene, type PlaceId, type Scene3D, type SpotId, type Who, type WorldSpot } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* Where the two people and libie are: turns the named spots of a       */
/* scene into walking, sitting down, getting up and doing things.       */
/* ------------------------------------------------------------------ */

export type AreaId = "home" | PlaceId;
export interface Area {
  id: AreaId;
  bounds: Rect;
  nav: NavGrid;
}
const OUTFITS: readonly OutfitId[] = ["home", "outing", "sport", "pajamas", "formal"];
const NO_EFFECTS: Effects = {
  swim: false, sweat: false, zzz: false, foam: false, sparkles: false, mask: false, towel: false, headTowel: false, cupping: false, cupMarks: false,
  tears: false, hearts: false,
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
const wrap = (a: number) => a - TAU * Math.round(a / TAU);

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

interface Goal {
  key: string;
  area: AreaId;
  spot: WorldSpot;
  pose: PersonPose;
  action: PersonAction | null;
  intensity: number;
  drink: ActionOptions["drink"];
  /** What is on the stove needs the pot, not the pan. */
  soup: boolean;
  effects: Effects | null;
  /** What moves at the spot: a swing, pedals, a lane. */
  live: SpotLive | undefined;
  /** Sent there by a tap: just stands there. */
  walk: boolean;
  /** The place is not built yet. */
  standIn?: boolean;
  /** For telling whether anything changed. */
  sig: string;
}
type Phase = "new" | "there" | "leaving" | "walking" | "entering";

/** One search for a way per frame is enough: two at once would be felt on a phone. */
let searches = 0;

/** What the working hand reaches for: a piece and a point in its own space (x, y, z). */
type Grip = readonly [item: string, x: number, y: number, z: number];
/** Further than this from the middle of the body and they would have to lie down on the worktop. */
const ARM = 0.42;
/** The act of a visit: what someone does at a piece they were sent to. */
const VISIT: Record<string, PersonAction> = {
  bookshelf: "read", "leisure-shelf": "read", armchair: "read", "guest-armchair": "phone", "shoe-cabinet": "openDoor", "guest-wardrobe": "openDoor",
  "wardrobe-tuan": "openDoor", "wardrobe-shu": "openDoor", "bath-cabinet": "openDoor", "guest-cabinet": "openDoor", fridge: "openDoor", microwave: "openDoor",
  "nightstand-l": "openDoor", "nightstand-r": "openDoor", "guest-nightstand": "openDoor", "kitchen-run": "openDoor", island: "openDoor", "island-2": "openDoor",
  "coat-rack": "press", "floor-lamp": "press", "drinks-cart": "press", "yoga-mats": "yoga", "guest-vanity": "washHands", vanity: "washHands",
  "lounge-3": "drink", "lounge-4": "drink",
};
/** Acts that belong to a visited place that is not a single piece. */
const VISIT_PLACE: Record<string, PersonAction> = { fridge: "openDoor", wardrobe: "openDoor" };
const COLD: readonly (ActionOptions["drink"])[] = ["milktea", "pearl"];
const HOT_WATER: readonly (ActionOptions["drink"])[] = ["tea", "wellness"];
const visitAction = (id: string): PersonAction | null =>
  id.startsWith("item:") ? VISIT[id.slice(5).split(".")[0]!] ?? null : VISIT_PLACE[id.slice(0, id.indexOf("."))] ?? null;

function gripFor(action: PersonAction, key: string, who: Who, drink: ActionOptions["drink"], soup: boolean, world: World): Grip | null {
  const side = who === "tuan" ? -1 : 1;
  const item = key.startsWith("item:") ? key.slice(5, key.lastIndexOf(".")) : null;
  const place = item ?? key.slice(0, key.indexOf("."));
  switch (action) {
    case "chop": return ["chopping-board", 0, 0.05, 0.05];
    case "stir": return soup ? ["pot", 0, 0.26, 0] : ["pan", 0, 0.1, 0];
    case "scoopRice": return place === "rice" ? ["rice-cooker", 0, 0.22, 0] : null;
    case "washVeg":
    case "dishes": return who === "tuan" ? ["kitchen-run", 0.34, 0.76, 0.07] : null; // the sink; she stands beside it and dries
    case "washHands": return item === "guest-vanity" ? ["guest-vanity", 0, 0.84, 0.06] : ["vanity", side * 0.62, 0.89, 0.09];
    case "type": return place === "desk" ? ["desk", side * 0.68 - 0.045, 0.75, 0.13] : null;
    case "loadLaundry": return ["washer", 0, 0.44, 0.34];
    case "press":
      if (place === "laundry") return ["washer", 0.2, 0.77, 0.35];
      if (place === "drinks" || item === "drinks-cart") {
        return COLD.includes(drink) ? ["drinks-cart", 0.42, 0.98, 0.12] : HOT_WATER.includes(drink) ? ["drinks-cart", -0.5, 0.98, 0.14] : ["drinks-cart", 0, 1.05, 0.22];
      }
      if (item === "floor-lamp") return ["floor-lamp", 0, 0.95, 0];
      if (item === "coat-rack") return ["coat-rack", 0, 0.12, 0.1];
      return null;
    case "openDoor": {
      if (place === "fridge") return ["fridge", side * 0.05, 0.98, 0.42];
      if (place === "microwave") return ["microwave", 0.05, 0.16, 0.24];
      const it = item ? world.home.items[item] : undefined;
      if (!it) return null;
      const { footprint, height } = it.piece.userData.piece;
      return [item!, 0, Math.min(0.95, height * 0.7), footprint[1] / 2 + 0.02];
    }
    default: return null;
  }
}
const CAT_HAND = new Set<PersonAction>(["petCat", "brushCat"]);
const CAT_LOOK = new Set<PersonAction>(["petCat", "brushCat", "feedCat", "wand", "scoopLitter"]);
const FACE_TO_FACE = new Set<PersonAction>(["eat", "talk", "wave", "cheer"]);

export class PersonActor {
  readonly char: PersonCharacter;
  readonly mover: Mover;
  readonly body: Body;
  area: AreaId = "home";
  phase: Phase = "new";
  goal: Goal | null = null;
  /** The goal they are at or on the way to. */
  at: Goal | null = null;
  /** Up on a piece: only leave() brings them back to the floor. */
  seated = false;
  /** Floor point nobody else may take: where they stand or are going to stand. */
  readonly claim: { x: number; z: number; on: boolean } = { x: 0, z: 0, on: false };
  private turn = 0;
  private lastSofa = 0;
  private readonly hand = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly opts: ActionOptions = {};
  private acting: PersonAction | null = null;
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
    return this.phase === "there" && this.goal !== null && this.at?.key === this.goal.key && !this.goal.walk;
  }
  /** The place or piece they were sent to and have reached ("fridge.tuan", "item:bookshelf.use"). */
  get visiting(): string | null {
    return this.phase === "there" && this.at !== null && this.at.walk && this.at.key === this.goal?.key && !this.at.key.startsWith("floor:") ? this.at.key : null;
  }
  /** Swings the feather for libie. */
  get playing(): boolean {
    return this.phase === "there" && this.acting === "wand";
  }
  /** Standing about after a walk, free to use something nearby. */
  get idle(): boolean {
    return this.phase === "there" && !this.seated && this.acting === null;
  }
  get wantsArea(): AreaId {
    return this.goal?.area ?? this.area;
  }

  setGoal(goal: Goal): void {
    if (this.goal?.sig === goal.sig) return;
    this.goal = goal;
  }

  /** Put them at their goal at once: opening, going out, after a long pause. */
  snap(others: readonly PersonActor[], sofa: number): void {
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
      this.pos.set(p[0], this.steps(g) ? g.spot.y : this.world.floorY(g.area, p[0], p[1]), p[1]);
      char.snap(p[0], p[1], g.spot.facing);
      this.hold(p[0], p[1]);
    } else {
      this.pos.y = this.world.floorY(g.area, g.spot.approach[0], g.spot.approach[1]);
      this.seat(this.anchorFor(g, sofa));
      this.seated = true;
      this.hold(this.pos.x, this.pos.z);
    }
    this.turn = this.mover.heading = g.spot.facing;
    this.lastSofa = sofa;
    this.phase = "there";
    this.begin(0);
  }

  update(dt: number, others: readonly PersonActor[], bodies: readonly Body[], ctx: ActorContext): void {
    const g = this.goal;
    const { char, mover } = this;
    if (!g || this.phase === "new" || g.area !== this.area) {
      char.update(dt, 0, this.turn);
      return;
    }
    if (this.isDriven(dt, g)) return;
    switch (this.phase) {
      case "there":
        if (g.key !== this.at!.key) this.depart(ctx.sofa);
        else if (g !== this.at) this.adjust(g, ctx.sofa);
        break;
      case "leaving":
        if (!char.busy) {
          this.seated = false;
          this.route(others);
        }
        break;
      case "walking":
        if (g.key !== this.at!.key) this.route(others);
        else {
          this.at = g;
          if (mover.step(dt, bodies)) this.arrive(ctx.sofa);
        }
        break;
      case "entering":
        if (!char.busy) {
          this.phase = "there";
          this.lastSofa = ctx.sofa;
          if (this.at!.live?.stroke) char.setPose(this.at!.pose, { stroke: this.at!.live.stroke });
          this.begin(0.35);
        }
        break;
    }

    if (this.phase === "walking") this.turn = mover.heading;
    else if (this.phase === "there") this.stay(dt, ctx);
    mover.onFloor = !this.seated || char.pose === "floor" || char.pose === "crouch";
    if (char.pose === "swim" && this.seated && this.at!.live?.follow === undefined) {
      this.pos.y += (this.at!.spot.y - this.pos.y) * Math.min(1, dt * 6); // on the water, not on the ground
    }
    // on and off low steps: shower tray, scale, a treadmill
    if (!this.seated && !char.busy) {
      const onStep = this.at !== null && this.steps(this.at) && (this.phase === "there" || (mover.onFreeEnd && mover.left < 0.3));
      const goalY = onStep ? this.at!.spot.y : this.world.floorY(this.area, this.pos.x, this.pos.z);
      this.pos.y += (goalY - this.pos.y) * Math.min(1, dt * 14);
    }
    this.lookAround(others, ctx);
    this.react(ctx);
    char.update(dt, this.phase === "walking" ? mover.speed : 0, this.turn);
  }

  /** Some places move people themselves for a while. */
  private isDriven(dt: number, g: Goal): boolean {
    const d = g.area === "home" || g.walk || this.seated || this.char.busy ? null : (placeIfBuilt(g.area)?.drive(this.who) ?? null);
    if (!d) {
      if (this.driven) {
        // they were brought to the spot: carry on from here
        this.driven = false;
        this.at = g;
        this.phase = "there";
        this.turn = g.spot.facing;
        this.hold(this.pos.x, this.pos.z);
        this.begin(0.35);
      }
      return false;
    }
    if (!this.driven) {
      this.driven = true;
      this.effects(null);
      this.mover.stop();
    }
    this.at = g;
    this.phase = "walking";
    this.pos.set(d.x, d.y, d.z);
    this.turn = this.mover.heading = d.heading;
    if (d.action !== this.acting) this.act(d.action, 0.3);
    this.char.setLookAt(d.look);
    this.char.update(dt, d.speed, d.heading);
    return true;
  }

  /* ---- the steps ---- */

  private depart(sofa: number): void {
    this.act(null, 0.25);
    this.effects(null);
    if (this.seated) {
      // the round chair may have turned since they sat down
      if (this.at!.key.startsWith("roundSofa") && Math.abs(wrap(sofa)) > 0.05) this.seat(this.anchorFor(this.at!, sofa));
      this.char.leave();
      this.phase = "leaving";
    } else this.phase = "leaving"; // the way is looked up on the next step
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
    this.begin(0.35);
  }

  private route(others: readonly PersonActor[]): void {
    if (searches > 0) return;
    searches++;
    const g = this.goal!;
    const nav = this.world.area(g.area).nav;
    const from: Point = [this.pos.x, this.pos.z];
    const stand = g.pose === "stand";
    const step = stand && this.steps(g);
    const target: Point = stand && !step ? this.standPoint(g, others) : (nav.nearestOpen(g.spot.approach) ?? g.spot.approach);
    const out = this.at?.live?.way;
    // down from a step, or out of a corner, the way they went in
    const was = this.at && this.at.area === g.area && this.steps(this.at) && Math.hypot(this.pos.x - this.at.spot.x, this.pos.z - this.at.spot.z) < 0.3 ? this.at.spot.approach : null;
    this.at = g;
    // out of the water the way they came in
    const back: Point[] = out ? [...out].reverse().map(([x, , z]): Point => [x, z]) : was ? [was] : [];
    const path = [...back, ...(this.world.route(nav, back[back.length - 1] ?? from, target) ?? [])];
    if (g.live?.way) for (const [x, , z] of g.live.way) path.push([x, z]);
    if (step) path.push([g.spot.x, g.spot.z]);
    const end = path[path.length - 1] ?? from;
    this.hold(end[0], end[1]);
    const len = pathLength(this.pos, path);
    this.phase = "walking";
    this.mover.start(path, len > 12 ? Math.min(2.3, 1.3 + (len - 12) * 0.17) : 1.3, step, back.length, g.live?.way?.length);
  }

  private arrive(sofa: number): void {
    const g = this.at!;
    if (g.pose === "stand") {
      this.phase = "there";
      if (!g.key.startsWith("floor:")) this.turn = g.spot.facing;
      this.begin(0.35);
      return;
    }
    // could not get near (a blocked way): stand rather than fly there
    const wet = g.live?.way;
    const [ax, , az] = wet?.length ? wet[wet.length - 1]! : [g.spot.approach[0], 0, g.spot.approach[1]];
    if (Math.hypot(this.pos.x - ax, this.pos.z - az) > 1.2) {
      this.phase = "there";
      this.turn = Math.atan2(g.spot.x - this.pos.x, g.spot.z - this.pos.z);
      return;
    }
    const a = this.anchorFor(g, sofa);
    a.approach.set(this.pos.x, this.pos.y, this.pos.z);
    this.char.enter(a);
    if (g.live?.stroke) this.char.setPose(g.pose, { stroke: g.live.stroke });
    this.seated = true;
    this.phase = "entering";
    this.hold(a.at.x, a.at.z);
  }

  private begin(blend: number): void {
    const g = this.at!;
    this.effects(g.effects);
    this.act(g.action, blend, g);
  }

  private act(action: PersonAction | null, blend: number, g?: Goal): void {
    const o = this.opts;
    o.at = null;
    o.blend = blend;
    o.intensity = g?.intensity ?? 1;
    o.drink = g?.drink;
    o.targets = g?.live?.targets ?? null;
    const grip = action && g && g.area === "home" ? gripFor(action, g.key, this.who, g.drink, g.soup, this.world) : null;
    if (grip && this.world.pointOn(grip[0], grip[1], grip[2], grip[3], this.hand) && this.within(this.hand)) o.at = this.hand;
    this.acting = action;
    this.char.setAction(action, o);
  }

  /** Brings a point within an arm's length. False when it is too far away to have been meant. */
  private within(p: THREE.Vector3): boolean {
    const dx = p.x - this.pos.x;
    const dz = p.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 1.1) return false;
    if (d > ARM) {
      p.x = this.pos.x + (dx / d) * ARM;
      p.z = this.pos.z + (dz / d) * ARM;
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

  /** Every frame at the spot: turn with the round chair. */
  private stay(dt: number, ctx: ActorContext): void {
    const g = this.at!;
    if (!this.seated) return;
    this.turn = g.spot.facing;
    const seat = g.live?.follow;
    if (seat && !this.char.busy) {
      // the swing takes them along; a swimmer lies on the water itself
      seat.getWorldPosition(this.pos);
      if (this.char.pose !== "swim") this.pos.y -= g.spot.y;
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

  private reactSig = "";
  /** Watching the TV from the sofa: the face (and tears, hearts, sweat)
      follow what is on. Anything else hands the face back. */
  private react(ctx: ActorContext): void {
    const g = this.at;
    const watching = ctx.tv !== null && ctx.tvMood !== null && this.area === "home" && this.phase === "there"
      && g !== null && (g.key.startsWith("sofa.") || g.key.startsWith("footSoak."));
    // A phone call: 小鼠 dials with the phone to her ear (or up for video),
    // 小團's phone rings in his hand, then he picks up and holds it to his ear.
    const callAction: PersonAction | null = !ctx.call || this.phase !== "there" ? null
      : ctx.call.phase === "photo" || ctx.call.video ? "callVideo"
      : this.who === "shu" || ctx.call.phase === "talking" ? "callEar"
      : "callRing";
    if (callAction && this.acting !== callAction) this.act(callAction, 0.4, g ?? undefined);
    if (!ctx.call && this.acting?.startsWith("call")) this.act(g?.action ?? null, 0.4, g ?? undefined);
    const sig = watching ? ctx.tvMood! : "";
    // The couple's bodies join in: hug and cover eyes at horror, tissue and
    // leaning at the sad parts, holding hands, laughing together.
    const couple: PersonAction | null = !watching ? null
      : ctx.tvMood === "scared" ? (this.who === "tuan" ? "tvHug" : "tvCover")
      : ctx.tvMood === "cry" || ctx.tvMood === "moved" ? (this.who === "tuan" ? "tvTissue" : "tvLean")
      : ctx.tvMood === "love" || ctx.tvMood === "star" ? (this.who === "tuan" ? "tvHands" : "tvLean")
      : ctx.tvMood === "laugh" ? "tvLaugh"
      : ctx.tvMood === "excited" ? "cheer"
      : null;
    if (couple && this.acting !== couple) this.act(couple, 0.45, g ?? undefined);
    if (!watching && this.acting?.startsWith("tv")) this.act(g?.action ?? null, 0.4, g ?? undefined);
    if (sig === this.reactSig) return;
    this.reactSig = sig;
    if (!watching) {
      this.char.setExpression(null);
      this.effectSig = "";
      this.effects(g?.effects ?? null);
      return;
    }
    const { face, fx } = TV_FACE[ctx.tvMood!];
    this.char.setExpression(face);
    this.char.setEffects({ ...NO_EFFECTS, ...g?.effects, ...fx });
    this.effectSig = ""; // the goal's own effects are re-applied when this ends
  }

  private lookAround(others: readonly PersonActor[], ctx: ActorContext): void {
    const g = this.at;
    const { char, look } = this;
    if (!g || this.phase !== "there" || g.pose === "sleep" || g.pose === "side" || g.pose === "prone") {
      char.setLookAt(null);
      return;
    }
    const a = this.acting;
    if (a === "applyCupping") {
      // the cups go on the other one's back
      let o: PersonActor | null = null;
      for (const q of others) if (q !== this && q.char.pose === "prone" && !q.char.busy) o = q;
      const at = o ? this.hand.set(o.pos.x, o.pos.y + 0.72, o.pos.z) : null;
      this.opts.at = at && this.within(at) ? at : null;
      char.setAction(a, this.opts);
      char.setLookAt(o ? look.copy(o.pos).setY(o.pos.y + 0.7) : null);
      return;
    }
    if (a && CAT_LOOK.has(a) && ctx.cat) {
      const near = ctx.cat.pos.distanceToSquared(this.pos) < 9;
      char.setLookAt(near ? look.copy(ctx.cat.pos).setY(ctx.cat.pos.y + 0.22) : null);
      if (CAT_HAND.has(a)) {
        const reach = Math.hypot(ctx.cat.pos.x - this.pos.x, ctx.cat.pos.z - this.pos.z) < 0.75;
        this.opts.at = reach && !ctx.cat.char.busy ? ctx.cat.char.petPoint(this.hand, "back") : null;
        char.setAction(a, this.opts);
      }
      return;
    }
    if (a && FACE_TO_FACE.has(a)) {
      for (const o of others) {
        if (o === this || o.area !== this.area || o.pos.distanceToSquared(this.pos) > 9) continue;
        o.char.headTop(look);
        look.y -= 0.2;
        char.setLookAt(look);
        return;
      }
    }
    if (ctx.tv && this.area === "home" && (g.key.startsWith("sofa.") || g.key.startsWith("footSoak."))) {
      char.setLookAt(ctx.tv);
      return;
    }
    char.setLookAt(null);
  }

  /* ---- helpers ---- */

  /** Standing spots on a piece: the floor in front first, then up. */
  private steps(g: Goal): boolean {
    return g.pose === "stand" && Math.hypot(g.spot.x - g.spot.approach[0], g.spot.z - g.spot.approach[1]) > 0.05;
  }
  private hold(x: number, z: number): void {
    this.claim.x = x;
    this.claim.z = z;
    this.claim.on = true;
  }
  /** Free floor for a standing goal, beside the other one when they already have that place. */
  private standPoint(g: Goal, others: readonly PersonActor[]): Point {
    if (this.steps(g)) return [g.spot.x, g.spot.z];
    const nav = this.world.area(g.area).nav;
    const want: Point = nav.nearestOpen([g.spot.x, g.spot.z]) ?? [g.spot.x, g.spot.z];
    const taken = (p: Point) => others.some((o) => {
      if (o === this || !o.claim.on || o.wantsArea !== g.area) return false;
      // about to walk off: what counts is where they are going, not where they still stand
      const next = o.goal && o.at && o.goal.key !== o.at.key ? o.goal.spot : null;
      if (next && this.who === "tuan" && Math.hypot(next.x - want[0], next.z - want[1]) < 0.05) return false; // both to the same place: he goes first
      return Math.hypot((next ? next.x : o.claim.x) - p[0], (next ? next.z : o.claim.z) - p[1]) < KEEP_APART + 0.04;
    });
    if (!taken(want)) return want;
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
const UP = new THREE.Vector3(0, 1, 0);
const CENTRE = new THREE.Vector3();

export interface ActorContext {
  /** Turn of the round chair. */
  sofa: number;
  cat: CatActor | null;
  /** The TV, when someone is watching it. */
  tv: THREE.Vector3 | null;
  /** What kind of programme is on, while it is playing. */
  tvMood: TvMood | null;
  call: { phase: "ringing" | "talking" | "photo"; video: boolean } | null;
}

/* ---------------- libie ---------------- */

interface CatGoal {
  key: string;
  spot: WorldSpot;
  pose: CatPose;
  action: CatAction | null;
}
const CAT_POSE: Record<string, CatPose> = {
  sofa: "curl", roundSofa: "loaf", bed: "curl", nest: "curl", dining: "sit", kitchen: "sit", desk: "loaf", balcony: "loaf",
  catPlay: "sit", catFeed: "stand", catTunnel: "stand", catTunnelEnd: "sit", catScratch: "stand", catCome: "sit",
};
/** Where she goes by herself, and what she does there. */
const STROLL: readonly (readonly [SpotId, CatAction | null])[] = [
  ["nest.cat", "groom"], ["sofa.cat", null], ["balcony.cat", "watch"], ["catScratch.cat", "scratch"], ["kitchen.cat", "groom"], ["catFeed.cat", "eat"], ["catPlay.cat", "stretch"],
];
/** Higher than this and she jumps. */
const JUMP_FROM = 0.16;

export class CatActor {
  readonly char: CatCharacter;
  readonly mover: Mover;
  area: AreaId = "home";
  phase: "new" | "there" | "down" | "walking" | "up" | "tunnel" = "new";
  private goal: CatGoal | null = null;
  private at: CatGoal | null = null;
  private scene: CatGoal | null = null;
  private turn = 0;
  private calm = 0;
  private outing = 0;
  private nextOuting = 30;
  private tunnelTo = 1;
  private tunnelWait = 0;

  constructor(private readonly world: World) {
    this.char = buildLibie();
    this.mover = new Mover(this.char.root.position, world.catNav, 0.34);
  }
  get pos(): THREE.Vector3 {
    return this.char.root.position;
  }
  get arrived(): boolean {
    return (this.phase === "there" || this.phase === "tunnel") && this.at !== null && this.at.key === this.scene?.key;
  }

  setScene(c: CatScene): void {
    const found = (c.action === "come" ? this.meeting() : null) ?? this.world.resolve(c.spot) ?? this.world.resolve("nest.cat");
    const free = this.world.catNav.nearestOpen([0, -4]) ?? [0, -4];
    const spot = found?.spot ?? { x: free[0], y: 0, z: free[1], facing: 0, pose: "stand" as const, approach: free };
    const name = c.spot.slice(0, c.spot.indexOf("."));
    const next: CatGoal = { key: c.spot, spot, pose: c.pose ?? CAT_POSE[name] ?? "sit", action: c.action ?? null };
    const was = this.scene;
    if (was && was.key === next.key && was.pose === next.pose && was.action === next.action) return;
    this.scene = next;
    this.goal = next;
    this.outing = 0;
    this.calm = 0;
  }

  /** Called over: the floor in front of the two on the sofa, looking up at them. */
  private meeting(): { spot: WorldSpot } | null {
    const a = this.world.resolve("sofa.tuan")?.spot;
    const b = this.world.resolve("sofa.shu")?.spot;
    if (!a || !b) return null;
    const x = (a.x + b.x) / 2 + Math.sin(a.facing) * 0.62;
    const z = (a.z + b.z) / 2 + Math.cos(a.facing) * 0.62;
    const at = this.world.catNav.nearestOpen([x, z]) ?? [x, z];
    return { spot: { x: at[0], y: 0, z: at[1], facing: wrap(a.facing + Math.PI), pose: "stand", approach: at } };
  }

  snap(): void {
    const g = (this.goal = this.scene);
    if (!g) return;
    this.at = g;
    this.mover.stop();
    this.char.setPose(g.pose, 0);
    this.char.setAction(g.action);
    this.char.snap(g.spot.x, g.spot.y, g.spot.z, g.spot.facing);
    this.turn = this.mover.heading = g.spot.facing;
    this.phase = "there";
  }

  /** Asleep in her basket or on the bed for a while. */
  get dozing(): boolean {
    return this.phase === "there" && this.char.pose === "curl" && this.char.action === null && this.calm > 6;
  }
  /** Is being stroked or brushed right now. */
  get purring(): boolean {
    return this.phase === "there" && (this.char.action === "pet" || this.char.action === "brush" || this.char.action === "knead" || this.char.action === "rub");
  }

  update(dt: number, bodies: readonly Body[], hearing: PersonActor | null, wand: PersonActor | null): void {
    const { char, mover } = this;
    if (this.phase === "new" || !this.goal) {
      char.update(dt, 0, this.turn);
      return;
    }
    this.stroll(dt);
    const g = this.goal;
    switch (this.phase) {
      case "there":
        if (g.key !== this.at!.key) {
          char.setAction(null);
          if (this.pos.y > JUMP_FROM) {
            const s = this.at!.spot;
            const [x, z] = this.world.catNav.nearestOpen(s.approach) ?? s.approach;
            char.jumpTo(DOWN.set(x, 0, z));
            this.turn = Math.atan2(x - this.pos.x, z - this.pos.z);
            this.phase = "down";
          } else this.route();
        } else if (g !== this.at) this.settle();
        else if (g.action === "tunnel") {
          this.phase = "tunnel";
          this.tunnelTo = 1;
          this.tunnelWait = 0.4;
        }
        break;
      case "down":
        if (!char.busy) this.route();
        break;
      case "walking":
        if (g.key !== this.at!.key) this.route();
        else if (mover.step(dt, bodies)) {
          if (g.spot.y > JUMP_FROM) {
            this.turn = Math.atan2(g.spot.x - this.pos.x, g.spot.z - this.pos.z);
            char.jumpTo(DOWN.set(g.spot.x, g.spot.y, g.spot.z));
            this.phase = "up";
          } else this.settle();
        }
        break;
      case "up":
        if (!char.busy) this.settle();
        break;
      case "tunnel":
        this.runTunnel(dt, g);
        break;
    }
    if (this.phase === "walking") this.turn = mover.heading;
    // the feather is the only thing that counts
    else if (this.phase === "there" && g.action === "wand" && wand) this.turn = Math.atan2(wand.pos.x - this.pos.x, wand.pos.z - this.pos.z);
    if (!char.busy && this.phase !== "there") this.pos.y += (0 - this.pos.y) * Math.min(1, dt * 12);
    mover.onFloor = this.pos.y < JUMP_FROM;
    // looks up at whoever is standing close by
    const close = hearing && this.phase === "there" && char.pose !== "curl" && hearing.area === "home" && hearing.pos.distanceToSquared(this.pos) < 4;
    char.setLookAt(close ? hearing.char.headTop(DOWN) : null);
    char.update(dt, this.phase === "walking" || this.phase === "tunnel" ? mover.speed : 0, this.turn);
  }

  /** A short walk of her own now and then, when nobody needs her at a certain place. */
  private stroll(dt: number): void {
    const s = this.scene!;
    if (s.action !== null || this.phase !== "there") return;
    this.calm += dt;
    if (this.outing === 0 && this.calm > this.nextOuting) {
      if (Math.random() < 0.4) {
        // she comes looking for them herself: sofa front, rubbing, asking to play
        const meet = this.meeting();
        if (meet) {
          this.calm = 0;
          this.outing = 1;
          this.nextOuting = 16 + Math.random() * 12;
          this.goal = { key: "catCome.cat", spot: meet.spot, pose: "stand", action: "rub" };
          return;
        }
      }
      const [id, habit] = STROLL[Math.floor(Math.random() * STROLL.length)]!;
      const found = this.world.resolve(id);
      this.calm = 0;
      if (!found || id === s.key) return;
      const name = id.slice(0, id.indexOf("."));
      this.outing = 1;
      this.nextOuting = 14 + Math.random() * 14;
      this.goal = { key: id, spot: found.spot, pose: CAT_POSE[name] ?? "sit", action: habit && Math.random() < 0.7 ? habit : null };
    } else if (this.outing === 1 && this.calm > this.nextOuting) {
      this.calm = 0;
      this.outing = 0;
      this.nextOuting = 28 + Math.random() * 25;
      this.goal = s;
    }
  }

  private route(): void {
    if (searches > 0) return;
    searches++;
    const g = this.goal!;
    const nav = this.world.catNav;
    const target: Point = g.spot.y > JUMP_FROM ? (nav.nearestOpen(g.spot.approach) ?? g.spot.approach) : [g.spot.x, g.spot.z];
    const path = this.world.route(nav, [this.pos.x, this.pos.z], target) ?? [];
    // the bowl or the tunnel mouth may be closer to a piece than the grid allows
    if (g.spot.y <= JUMP_FROM && Math.hypot((path[path.length - 1]?.[0] ?? 1e3) - g.spot.x, (path[path.length - 1]?.[1] ?? 0) - g.spot.z) < 0.6) {
      path.push([g.spot.x, g.spot.z]);
    }
    const len = pathLength(this.pos, path);
    this.at = g;
    this.phase = "walking";
    this.char.setPose("stand", 0.3);
    this.mover.start(path, g.action === "come" || len > 4 ? Math.min(1.7, 1 + len * 0.04) : 0.55, true);
  }

  private settle(): void {
    const g = this.goal!;
    this.at = g;
    this.phase = "there";
    this.turn = g.spot.facing;
    this.char.setPose(g.pose);
    this.char.setAction(g.action);
  }

  /** Through the tunnel, a breath, and back again. */
  private runTunnel(dt: number, g: CatGoal): void {
    const end = this.world.resolve("catTunnelEnd.cat")?.spot;
    if (g.action !== "tunnel" || g.key !== this.at!.key || !end) {
      this.mover.stop();
      if (g.key !== this.at!.key) this.route();
      else this.settle();
      return;
    }
    const to = this.tunnelTo ? end : g.spot;
    if (this.tunnelWait > 0) {
      this.tunnelWait -= dt;
      this.mover.speed = 0;
      this.turn = Math.atan2(to.x - this.pos.x, to.z - this.pos.z);
      if (this.tunnelWait <= 0) this.mover.start([[to.x, to.z]], 0.62, true);
      return;
    }
    if (this.mover.step(dt, NOBODY)) {
      this.tunnelTo = 1 - this.tunnelTo;
      this.tunnelWait = 1.6;
    } else this.turn = this.mover.heading;
  }
}
const DOWN = new THREE.Vector3();
const NOBODY: readonly Body[] = [];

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
/** Seconds on their feet with nothing to do. */
const SIT_AFTER = 40;
/** Seats that are not for resting. */
const NO_SEAT = /toilet|tub|basin|^bed$|nightstand/;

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
    const tv = home.items["tv-stand"];
    this.tvPoint = tv ? new THREE.Vector3(tv.x, 0.95, tv.z) : null;
    this.ctx = { sofa: 0, cat: this.cat, tv: null, tvMood: null, call: null };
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

  /** The channel on the TV right now (null while it is paused or off). */
  setTvMood(mood: TvMood | null): void { this.ctx.tvMood = mood; }
  setCall(call: { phase: "ringing" | "talking" | "photo"; video: boolean } | null): void { this.ctx.call = call; }
  setScene(scene: Scene3D): void {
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
    for (const p of this.people) p.setGoal(this.goalFor(s[p.who], this.orders[p.who] ?? this.seatOf(p.who) ?? s.walk?.[p.who], p));
    this.cat.setScene(s.cat);
    this.ctx.tv = s.things.tv ? this.tvPoint : null;
  }

  /** Where they sat down by themselves, as long as nobody sent them anywhere else. */
  private seatOf(who: Who): SpotId | null {
    const r = this.rests[who];
    const to = this.scene?.walk?.[who];
    return r.seat && Array.isArray(to) && r.x === to[0] && r.z === to[1] ? r.seat : null;
  }

  private goalFor(a: ActorScene, walk: Point | SpotId | undefined, p: PersonActor): Goal {
    if (walk !== undefined && typeof walk !== "string") {
      const area = this.world.areaAt(walk[0]);
      const nav = this.world.area(area).nav;
      const [x, z] = nav.nearestOpen(walk) ?? walk;
      const key = `floor:${x.toFixed(2)},${z.toFixed(2)}`;
      return {
        key, area, spot: { x, y: 0, z, facing: p.mover.heading, pose: "stand", approach: [x, z] },
        pose: "stand", action: null, intensity: 1, drink: undefined, soup: false, effects: null, live: undefined, walk: true, sig: key,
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
    const found: Found = this.world.resolve(id) ?? this.lost(p.who);
    const pose = walk ? found.spot.pose : (a.pose ?? found.spot.pose);
    const action = walk ? visitAction(walk) : (a.action ?? null);
    const effects = walk ? (pose === "sleep" || pose === "side" ? NAP : null) : (a.effects ?? null);
    const intensity = a.intensity ?? 1;
    const soup = isSoup(this.scene?.things.dish ?? null);
    return {
      key: id, area: found.area, spot: found.spot, pose, action, intensity, drink: a.drink, soup, effects, walk: walk !== undefined,
      live: found.area === "home" ? undefined : placeIfBuilt(found.area)?.live[id.slice(id.indexOf("/") + 1)],
      standIn: found.standIn,
      sig: `${id}|${found.standIn ? "nearby|" : ""}${pose}|${action}|${intensity}|${a.drink}|${soup}|${walk ? "walk" : ""}|${effects ? JSON.stringify(effects) : ""}`,
    };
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
    for (const p of this.people) p.snap(this.people, sofa);
    this.cat.snap();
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

  update(dt: number, sofa: number): void {
    searches = 0;
    this.tellPlaces();
    this.ctx.sofa = sofa;
    for (const p of this.people) p.update(dt, this.people, this.bodies, this.ctx);
    const near = this.tuan.pos.distanceToSquared(this.cat.pos) < this.shu.pos.distanceToSquared(this.cat.pos) ? this.tuan : this.shu;
    this.cat.update(dt, this.bodies, near, this.shu.playing ? this.shu : this.tuan.playing ? this.tuan : null);
    for (const p of this.people) this.rest(p, dt);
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
  private readonly rests: Record<Who, { x: number; z: number; t: number; seat: SpotId | null }> = {
    tuan: { x: NaN, z: NaN, t: 0, seat: null }, shu: { x: NaN, z: NaN, t: 0, seat: null },
  };
  /** Sent somewhere and then forgotten: after a while they sit down in the same room, if there is a free seat. */
  private rest(p: PersonActor, dt: number): void {
    const r = this.rests[p.who];
    const to = this.scene?.walk?.[p.who];
    const x = Array.isArray(to) ? to[0] : NaN;
    const z = Array.isArray(to) ? to[1] : NaN;
    if (!Object.is(x, r.x) || !Object.is(z, r.z)) {
      const had = r.seat;
      r.x = x;
      r.z = z;
      r.t = 0;
      r.seat = null;
      if (had) this.apply();
    }
    if (Number.isNaN(x) || r.seat || p.phase !== "there" || p.area !== "home") return;
    r.t += dt;
    if (r.t < SIT_AFTER) return;
    r.t = 0;
    r.seat = this.freeSeat(p);
    if (r.seat) this.apply();
  }
  private freeSeat(p: PersonActor): SpotId | null {
    const { home } = this.world;
    const room = roomAt(p.pos.x, p.pos.z);
    const other = p === this.tuan ? this.shu : this.tuan;
    let best: SpotId | null = null;
    let bestD = 6;
    for (const it of Object.values(home.items)) {
      if (it.room !== room || NO_SEAT.test(it.id)) continue;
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
