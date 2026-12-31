import * as THREE from "three";
import { CatActor, type CatCompany } from "./catActor";
import type { HomeBuild } from "./furnish";
import { besideCat, inFrontOf, meetHalfway, through, turnTo, wrap, type Spot3 } from "./live";
import { KEEP_APART, Mover, pathLength, type Body } from "./mover";
import type { TownId } from "./town/town";
import { roomAt, type Point } from "./plan";
import { placeIfBuilt, PLACE_ORIGIN, type SpotLive } from "./places";
import { buildShu, buildTuan } from "./parts/characters";
import { nameplate } from "./parts/characters/people";
import type { CarShape } from "./parts/car/carModel";
import { bellyGeometry } from "./parts/characters/body";
import { buildBaby, type BabyFigure } from "./parts/characters/baby";
import { babyStage, bellyScale, getPregnancyVisual, personalityById } from "./pregnancy";
import { areaAt, BACK_HOME, gapsOf, insideOf, laneOf, LEAVING, inTheTown, STREET_PACE, wayInto, type AreaId, type Gate, type Way } from "./journey";
import {
  CONTACT, type ActionOptions, type Effects, type Expression, type Held, type Look,
  type OutfitId, type PersonAction, type PersonCharacter, type PersonPose, type WorldAnchor,
} from "./parts/characters/types";
import type { TvMood } from "./tv";
import { isSoup, type ActorScene, type Errand, type PlaceId, type Scene3D, type SpotId, type Using, type Who, type WorldSpot } from "./sceneTypes";
import { World, type Doors, type Found } from "./actors/world";
import { FanActor, Moments } from "./actors/fanAndMoments";
import { TenantsController, YuesaoController } from "./actors/yuesaoTenants";
import { VehicleController } from "./actors/vehicleController";

/* ------------------------------------------------------------------ */
/* Where the two people are: turns the named spots of a scene into      */
/* walking, sitting down, getting up and doing things. Whatever they do */
/* is done at the thing itself: first there, then turned to it, then    */
/* the hands. libie is in catActor.ts.                                 */
/* ------------------------------------------------------------------ */

export { CatActor } from "./catActor";
export { World, type Area, type Doors } from "./actors/world";
export type { FanTalkDetail } from "./actors/fanAndMoments";
export type { AreaId } from "./journey";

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
  /** Part of going out or coming home, not of what they do there: getting ready, waiting for the other one at the door, the way itself. */
  own?: "ready" | "gather" | "trip";
}
/** On the way into another area. */
interface Trip {
  goal: Goal;
  to: AreaId;
  from: AreaId;
  way: Way | null;
  /** Doors still ahead. */
  gates: Gate[];
  /** The two go together. */
  together: boolean;
  /** Corner behind which they are there. */
  end: number;
}
let trips = 0;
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
  read: 60, phone: 45, drink: 40, yoga: 50, talk: 12, wave: 4, petCat: 20,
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
  /** A fan is talking to them: stop and face the fan face to face. */
  fanFace: { x: number; z: number } | null = null;
  /** Floor point nobody else may take: where they stand or are going to stand. */
  readonly claim: { x: number; z: number; on: boolean } = { x: 0, z: 0, on: false };
  /** Errands still to do, the present one first. */
  private queue: Goal[] = [];
  /** Before that: shoes and bag, a word with the cabinet, waiting for the other one at the door. */
  private ready: Goal[] = [];
  /** Then the way into the other area. */
  trip: Trip | null = null;
  /** No way on foot leads there, or a car brings them: they wait until the picture has faded over. */
  leaps = false;
  /** Clothes that are changed at the cabinet by the door, not in the street. */
  private change: (() => void) | null = null;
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
    return this.phase === "there" && this.goal !== null && !this.fetching && this.at?.key === this.goal.key && !this.goal.walk;
  }
  /** The place or piece they were sent to and have reached ("fridge.tuan", "item:bookshelf.use"). */
  get visiting(): string | null {
    return this.phase === "there" && !this.fetching && this.at !== null && this.at.walk && this.at.key === this.goal?.key && !this.at.key.startsWith("floor:") ? this.at.key : null;
  }
  private readonly nowUsing: Using = { key: "bed.tuan", action: null, carry: null };
  /** What the hands really do at this moment; null on the way. */
  get using(): Using | null {
    if (this.phase !== "there" || !this.at || this.at.key.startsWith("floor:") || this.at.own === "gather") return null;
    const u = this.nowUsing;
    u.key = this.at.key as SpotId;
    u.action = this.acting;
    u.carry = this.carried;
    return u;
  }
  /** On an errand: fetching something first, or still on the way from somewhere else. */
  get onErrand(): boolean {
    return this.fetching;
  }
  private get fetching(): boolean {
    return this.queue.length > 0 || this.ready.length > 0 || this.trip !== null;
  }
  /** Out in the street or in a doorway, on the way to another place. */
  get underway(): boolean {
    return this.trip?.way != null;
  }
  /** Where that way leads. */
  get bound(): AreaId | null {
    return this.trip?.to ?? null;
  }
  /** Side by side with the other one. */
  get together(): boolean {
    return this.underway && this.trip!.together;
  }
  /** The door they are at, or will be at next, and how far it still is (below 0: in the doorway). */
  nextGate(): { gate: Gate; left: number } | null {
    const gate = this.trip?.way ? this.trip.gates[0] : undefined;
    return gate ? { gate, left: this.mover.leftTo(gate.near) } : null;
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
    return this.final?.area ?? this.area;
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
    if (was?.area !== final.area || final.area !== this.area) this.setOut(final.area);
    if (!same || firstSig !== this.firstSig) {
      this.fetchSig = `${final.key}<${firstSig}`;
      this.queue = errands.length && this.clock - (this.fetched.get(this.fetchSig) ?? -1e6) > FETCHED_FOR ? [...errands] : [];
      this.firstSig = firstSig;
      // the bag goes with them
      if (!same) this.letGo = !(this.carried === "bag" && this.trip);
    }
    this.goal = this.pick();
  }
  private pick(): Goal | null {
    return this.ready[0] ?? this.trip?.goal ?? this.queue[0] ?? this.final;
  }
  /** What they have to do is in another area: they get ready, meet at the door and walk there. A change of mind on the way
      only changes the way; back where they are already, it ends. */
  private setOut(to: AreaId): void {
    if (this.phase === "new") return;
    this.leaps = to !== this.area && (this.world.onWheels || !inTheTown(this.area) || !inTheTown(to));
    if (this.leaps || to === this.area) {
      if (this.trip) this.ready = [];
      this.trip = null;
      return;
    }
    if (this.trip?.to === to) return;
    const was = this.trip;
    const { pos } = this;
    const [x, z] = to === "town" ? [pos.x, pos.z] : insideOf(to as TownId);
    this.trip = {
      to, from: this.area, way: null, gates: [], together: false, end: 0,
      goal: this.ownGoal("trip", `trip:${to}#${++trips}`, to, { x, y: 0, z, facing: Math.PI, pose: "stand", approach: [x, z] }),
    };
    if (this.area === "town") this.ready = [];
    else if (!was || was.way) {
      const [gx, gz] = insideOf(this.area as TownId);
      this.ready = [this.ownGoal("gather", `gather:${this.area}`, this.area, { x: gx, y: 0, z: gz, facing: 0, pose: "stand", approach: [gx, gz] })];
      if (this.area === "home") this.ready.unshift(...this.byTheDoor(LEAVING[this.who]));
    }
  }
  /** A stop at the shoes or the coats. */
  private byTheDoor(e: { spot: SpotId; action: PersonAction; seconds: number; carry?: Held }): Goal[] {
    const spot = this.world.resolve(e.spot)?.spot;
    if (!spot) return [];
    const g = this.ownGoal("ready", e.spot, "home", spot);
    g.action = e.action;
    g.seconds = e.seconds;
    if (e.action === "putDown") g.carry = null;
    else if (e.carry) g.carry = e.carry;
    return [g];
  }
  private ownGoal(own: NonNullable<Goal["own"]>, key: string, area: AreaId, spot: WorldSpot): Goal {
    return {
      key, area, spot, posed: undefined, pose: "stand", action: null, intensity: 1, drink: undefined, soup: false, effects: null, live: undefined,
      walk: false, sig: key, chase: null, from: null, rev: 0, needs: null, seconds: 0, carry: undefined, opening: null, wants: false, own,
    };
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
    if (this.ready.length) {
      if (this.ready.shift()!.own === "ready") this.changeNow();
    } else {
      this.queue.shift();
      if (!this.queue.length) this.fetched.set(this.fetchSig, this.clock);
    }
    this.goal = this.pick();
  }
  private changeNow(): void {
    this.change?.();
    this.change = null;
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
    this.changeNow();
    if (this.trip || this.ready.length) {
      this.trip = null;
      this.ready = [];
      this.goal = this.pick();
    }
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
    this.leaps = false;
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
    if (!g || this.phase === "new" || this.leaps) {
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
          mover.brake = this.world.doorAhead(this.pos, mover.heading, ctx.doors, false, g.opening) !== null ? 0.8 : Infinity;
          if (g.own === "trip") this.travel(dt, bodies, others, ctx);
          else if (this.setOff(dt) && mover.step(dt, bodies)) this.arrive(ctx.sofa);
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
    const place = this.phase === "there" && g.area !== "home" && g.area !== "town" && !g.own && !g.walk && !ctx.call && !char.busy ? (placeIfBuilt(g.area) as Leader | null) : null;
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
    if (this.fanFace && this.phase !== "walking") this.turn = turnTo(this.pos, this.fanFace);
    char.update(dt, this.phase === "walking" ? mover.speed : 0, this.turn);
  }

  /** Some places lead people themselves for a while: from bed to bed, along the shelves. */
  private isDriven(dt: number, g: Goal): boolean {
    const d = g.area === "home" || g.area === "town" || g.own || g.walk || this.seated || this.char.busy ? null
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
    if (this.layT > 0) this.letGo = true;
    this.layT = 0;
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

  /** Seconds until what is in the hand lies on the table: they are done with it. */
  private layT = 0;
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
    if (was.action && !g.action && this.carried) this.layT = 0.9; // done: what is in the hand is put down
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
    if (g.own === "trip") return this.startTrip(others);
    if (g.own === "gather") this.gatherAt(g, others);
    const nav = this.world.area(g.area).nav;
    const from: Point = [this.pos.x, this.pos.z];
    const stand = g.pose === "stand";
    const step = stand && this.steps(g) && !this.occupied(g, others);
    /* Seats are entered from the front, always: the approach point is
       normalised to the open floor directly in front of the seat
       (facing direction), never behind or beside the backrest. The
       aisle in front of a chair is often narrower than a walking
       body's clearance (chair + table), so nearestOpen used to push
       people behind the chair and they sat down through its back. */
    const seatedPose = g.pose === "sit" || g.pose === "lounge" || g.pose === "tuck";
    let front: Point | null = null;
    if (seatedPose) {
      const fx = Math.sin(g.spot.facing), fz = Math.cos(g.spot.facing);
      const dx = g.spot.approach[0] - g.spot.x, dz = g.spot.approach[1] - g.spot.z;
      const ahead = dx * fx + dz * fz;
      const side = Math.abs(dx * fz - dz * fx);
      front = ahead >= 0.3 && side <= 0.45
        ? g.spot.approach
        : [g.spot.x + fx * 0.58, g.spot.z + fz * 0.58];
      g.spot = { ...g.spot, approach: front };
    }
    const target: Point = (stand && !step) || g.pose === "crouch" ? this.standPoint(g, others)
      : front ? (nav.nearestOpen(front) ?? front)
      : (nav.nearestOpen(g.spot.approach) ?? g.spot.approach);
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
    // final straight step into the aisle in front of the seat, even
    // where chair/table clearance marks it blocked for through-walking
    if (front && Math.hypot(front[0] - target[0], front[1] - target[1]) > 0.05) path.push(front);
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
  /* ---- to another area ---- */

  /** The other one, when they are going the same way from here. */
  private partner(others: readonly PersonActor[]): PersonActor | null {
    const o = others.find((q) => q !== this);
    return o?.trip && o.trip.to === this.trip?.to && o.area === this.area && !o.underway ? o : null;
  }
  /** Beside each other in front of the door when both go. A house nobody has looked into yet is left at once: nobody sees that. */
  private gatherAt(g: Goal, others: readonly PersonActor[]): void {
    const [x, z] = insideOf(this.area as TownId, this.partner(others) ? laneOf(this.who) : 0);
    g.spot = { ...g.spot, x, z, approach: [x, z] };
    if (this.area !== "home" && !placeIfBuilt(this.area as PlaceId)) this.pos.set(x, 0, z);
  }
  /** At the door: is the other one there too? */
  private mayLeave(others: readonly PersonActor[]): boolean {
    const o = this.partner(others);
    if (!o || this.t > 16) return true;
    return o.at?.own === "gather" && o.phase === "there";
  }
  private startTrip(others: readonly PersonActor[]): boolean {
    const trip = this.trip!;
    const o = others.find((q) => q !== this);
    trip.together = !!o?.trip && o.trip.to === trip.to && (o.area === this.area || o.pos.distanceToSquared(this.pos) < 16) && o.pos.distanceToSquared(this.pos) < 36;
    const side = trip.together ? laneOf(this.who) : 0;
    const area = this.area as TownId | "town";
    const way = wayInto(area, [this.pos.x, this.pos.z], trip.to as TownId | "town", side, (a, b) => {
      const { nav } = this.world.area(area);
      return this.world.route(nav, a, b) ?? [];
    });
    trip.way = way;
    trip.gates = [...way.gates];
    trip.end = way.gates.length ? way.gates[way.gates.length - 1]!.far : way.path.length - 1;
    this.at = this.goal!;
    this.aside = false;
    const end = way.path[way.path.length - 1]!;
    this.take(end[0], end[1]);
    this.mover.nav = this.world.area(area).nav;
    this.mover.start(way.path, STREET_PACE, false, 0, 0, gapsOf(way));
    this.phase = "walking";
    this.worked = false;
    this.off = false;
    this.offT = 0;
    return true;
  }
  /** One step on the way: through the doors, in step with the other one, and not into a place that is not there yet. */
  private travel(dt: number, bodies: readonly Body[], others: readonly PersonActor[], ctx: ActorContext): void {
    const { mover } = this;
    const trip = this.trip!;
    const gate = trip.gates[0];
    if (gate) {
      const left = mover.leftTo(gate.near);
      // in front of a door that is still shut, or a room that is still being put together
      if (gate.id !== "home" && left >= 0 && left < 1.4 && !ctx.mayPass(gate)) mover.brake = Math.min(mover.brake, Math.max(0, (left - 0.3) * 1.6));
      else if (left < 0.9) mover.brake = Math.min(mover.brake, 1.35);
    }
    const o = trip.together ? others.find((q) => q !== this) : undefined;
    if (o?.trip?.to === trip.to && o.underway) {
      const ahead = o.mover.left - mover.left;
      if (ahead > 0.12 && ahead < 8) mover.brake = Math.min(mover.brake, STREET_PACE * Math.max(0.3, 1 - (ahead - 0.12) * 0.8));
    }
    const done = this.setOff(dt) && mover.step(dt, bodies);
    if (gate && mover.corner >= gate.far && (this.pos.z - gate.line) * gate.out > 0) {
      // over the threshold
      trip.gates.shift();
      this.area = gate.to;
      mover.nav = this.world.area(gate.to).nav;
    }
    if (!done && mover.corner <= trip.end) return;
    // there: on with what they came for, without a stop
    const { to, from } = trip;
    if (this.area !== to) {
      this.area = to;
      mover.nav = this.world.area(to).nav;
    }
    this.trip = null;
    if (to === "home") {
      const shopping = this.carried === "bag" && from === "market";
      if (shopping) this.queue = this.queue.filter((e) => e.carry !== "bag");
      this.ready = shopping ? [] : this.byTheDoor(BACK_HOME[this.who]);
      if (!this.ready.length) this.changeNow();
    } else {
      this.changeNow();
      if (this.carried === "bag") this.hold(null);
    }
    this.goal = this.pick();
    if (done) this.phase = "leaving";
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
    if (g.pose === "sit" || g.pose === "lounge" || g.pose === "tuck") {
      // turn in front of the seat and back onto it; never slide in
      // diagonally through a backrest corner
      a.approach.set(g.spot.approach[0], this.pos.y, g.spot.approach[1]);
    } else {
      a.approach.set(this.pos.x, this.pos.y, this.pos.z);
    }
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
    if (ctx.call && !this.fetching) {
      return ctx.call.phase === "photo" || ctx.call.video ? "callVideo" : this.who === "shu" || ctx.call.phase === "talking" ? "callEar" : "callRing";
    }
    if (!this.faced) return null;
    if (this.layT > 0) return "putDown";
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
    if (!a || (g.walk && this.t > (VISIT_FOR[a] ?? Infinity))) {
      if (this.chatT > 0 && this.company(others, 3)) return "talk";
      // late pregnancy, hands free: cradle the bump / support the waist
      const v = getPregnancyVisual();
      if (this.who === "shu" && v.stage === "pregnant" && bellyScale(v.weeks) > 0.55
        && (g.pose === "stand" || g.pose === "sit")) return "cradleBelly";
      return null;
    }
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
    if ((this.area !== "home" && this.area !== "town") || !this.off || (this.carried && BULKY.has(this.carried))) return null;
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
    if (this.carried && BULKY.has(this.carried) && action && !this.fetching && this.phase === "there" && !KEEPS_BULKY.has(action)) this.hold(null);
    this.acting = action;
    this.char.setAction(action, o);
    // the thing is in the hand when the hand has closed round it, and gone when it has let go
    if (g && g === (this.ready[0] ?? this.queue[0])) {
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

  /** The colour cloth over the waist is, so a pregnancy bump can be
      the same cloth stretched, never a different-coloured ball. */
  bellyColor = "#e58aa5";
  /** Other clothes: with a little twinkle when somebody can see it. */
  dress(outfit: OutfitId, look: Look | null | undefined, seen: () => void): void {
    const wear = () => { if (this.wear(outfit, look)) seen(); };
    // on the way out or home: at the door, not in the middle of the street
    if (this.phase !== "new" && this.outfit !== null && (this.trip || this.ready.length)) this.change = wear;
    else wear();
  }
  private wear(outfit: OutfitId, look: Look | null | undefined): boolean {
    const changed = this.outfit !== null && this.outfit !== outfit;
    this.outfit = outfit;
    const SHU_MAIN: Record<OutfitId, string> = {
      home: "#e58aa5", outing: "#f2c14e", sport: "#ff8fab", pajamas: "#8e6cc8", formal: "#a83a5a",
    };
    this.bellyColor = look?.skirt?.color ?? look?.top ?? SHU_MAIN[outfit];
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
        if (o && this.chatT > 0 && !this.fetching && o.pos.distanceToSquared(this.pos) < 9) this.turn = turnTo(this.pos, o.pos);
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
    if (this.layT > 0 && (this.layT -= dt) <= 0) this.hold(null);
    if (this.queue.length || this.ready.length) this.errand(others);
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
  private errand(others: readonly PersonActor[]): void {
    const e = this.at!;
    if (e.own === "gather") {
      if (this.mayLeave(others)) this.next();
      return;
    }
    if (e !== (this.ready[0] ?? this.queue[0]) || (this.aside && this.asideT < 7)) return;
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
    return ctx.tv !== null && ctx.tvMood !== null && this.area === "home" && this.phase === "there" && !this.fetching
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
    if (this.fanFace) { // eye contact with the fan, face to face
      char.setLookAt(this.look.set(this.fanFace.x, 1.45, this.fanFace.z));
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
      // a look at each other now and then on the way
      else if (this.together && mate && mate.pos.distanceToSquared(this.pos) < 3 && (this.clock + (this.who === "tuan" ? 0 : 2.6)) % 7 < 1.9) char.setLookAt(this.face(mate));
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
  /** Is this door on the way open, and what is behind it there? */
  mayPass(gate: Gate): boolean;
}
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
  private readonly bellyMat: THREE.MeshStandardMaterial;
  /** Smoothed belly size, so it grows/shrinks gradually, never pops. */
  private bellyK = 0;
  private bellyT = 0;
  /** The baby in its crib (home, or the hospital nursery), behaving by personality. */
  readonly baby: THREE.Group;
  private readonly crib: THREE.Group;
  private readonly babyFigure: BabyFigure;
  /** The baby in 小鼠's arms (discharge day, held properly). */
  private readonly heldBaby: BabyFigure;
  private readonly babyTag: THREE.Sprite;
  private babyTagText = "";
  /** Crib -> lift -> arms -> lower -> crib: the baby moves continuously, never teleports. */
  private heldPhase: "crib" | "lift" | "arms" | "lower" | "toStroller" | "stroller" | "fromStroller" = "crib";
  private heldT = 0;
  private readonly heldFromPos = new THREE.Vector3();
  private readonly heldFromQuat = new THREE.Quaternion();
  /** The 月嫂: interviewing in the living room, or hired and looking
      after 小鼠 and the baby around the home. */
  private readonly yuesaoCtrl: YuesaoController;
  readonly yuesao: THREE.Group;
  /** The growing child: sits, crawls, stands, toddles, then walks and
      talks. Height, clothes and hair change with age; the parents do not. */
  private readonly child: THREE.Group;
  private readonly childBody: THREE.Group;
  private readonly childHead: THREE.Group;
  private readonly childHair: THREE.Mesh;
  private readonly childPack: THREE.Mesh;
  private readonly childCap: THREE.Group;
  private readonly partner: THREE.Group;
  private readonly grandchild: THREE.Group;
  private readonly partnerBelly: THREE.Mesh;
  private readonly partnerTopMat: THREE.MeshStandardMaterial;
  private partnerTagText = "";
  private partnerTag!: THREE.Sprite;
  private readonly childHat: THREE.Mesh;
  private readonly childTopMat: THREE.MeshStandardMaterial;
  private readonly childLegMat: THREE.MeshStandardMaterial;
  private readonly childArmL: THREE.Group;
  private readonly childArmR: THREE.Group;
  private readonly childLegL: THREE.Group;
  private readonly childLegR: THREE.Group;
  /** 母嬰店 things brought home: a toy ball, a milk bottle, a stroller. */
  private readonly babyToy: THREE.Group;
  private readonly babyBottle: THREE.Group;
  readonly stroller: THREE.Group;
  private readonly strollerBaby: BabyFigure;
  private readonly strollerWheels: THREE.Object3D[] = [];
  private strollerAt = new THREE.Vector3(4.7, 0, -1.5);
  private babyT = 0;
  private babyMoodUntil = 0;
  private photoPoseUntil = 0;
  /** Their vehicle & road scenery controller. */
  private readonly vehicleCtrl: VehicleController;
  readonly vehicle: THREE.Group;
  readonly road: THREE.Group;
  /** Tenants living upstairs + the applicant interviewing at home. */
  private readonly tenantsCtrl: TenantsController;
  readonly tenants: THREE.Group;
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
    this.ctx = { sofa: 0, cat: this.cat, catBusy: false, tv: null, tvMood: null, call: null, doors: null, viewer: null, mayPass: () => true };
    this.moments = new Moments(home.group);
    this.fan = new FanActor(world);
    this.yuesaoCtrl = new YuesaoController(world);
    this.yuesao = this.yuesaoCtrl.group;
    this.vehicleCtrl = new VehicleController({ tuan: this.tuan.char.root, shu: this.shu.char.root });
    this.vehicle = this.vehicleCtrl.vehicle;
    this.road = this.vehicleCtrl.road;
    this.tenantsCtrl = new TenantsController(world);
    this.tenants = this.tenantsCtrl.group;
    this.bellyMat = new THREE.MeshStandardMaterial({ color: "#e58aa5", roughness: 0.9 });
    this.belly = new THREE.Mesh(bellyGeometry(), this.bellyMat);
    this.belly.visible = false;
    this.shu.char.root.add(this.belly);
    // baby: crib with rails, blanket, head with hat; body group animates
    this.baby = new THREE.Group();
    this.crib = new THREE.Group();
    this.baby.add(this.crib);
    const cribMat = new THREE.MeshStandardMaterial({ color: "#fdfcfa", roughness: 0.6 });
    const cribBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.66), cribMat);
    cribBase.position.y = 0.42;
    this.crib.add(cribBase);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.09, 0.57), new THREE.MeshStandardMaterial({ color: "#fdeef0", roughness: 0.95 }));
    mattress.position.y = 0.66;
    this.crib.add(mattress);
    for (const rz of [0.31, -0.31]) {
      for (let i = 0; i < 7; i++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 6), cribMat);
        bar.position.set(-0.42 + i * 0.14, 0.86, rz);
        this.crib.add(bar);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.05), cribMat);
      rail.position.set(0, 1.08, rz);
      this.crib.add(rail);
    }
    for (const rx of [0.46, -0.46]) {
      for (let i = 0; i < 4; i++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 6), cribMat);
        bar.position.set(rx, 0.86, -0.21 + i * 0.14);
        this.crib.add(bar);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.66), cribMat);
      rail.position.set(rx, 1.08, 0);
      this.crib.add(rail);
    }
    for (const [lx, lz] of [[-0.36, -0.24], [0.36, -0.24], [-0.36, 0.24], [0.36, 0.24]] as const) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 8), cribMat);
      leg.position.set(lx, 0.12, lz);
      this.crib.add(leg);
    }
    // the newborn: cute face, waving arms, kicking legs, breathing,
    // sleeping / awake / crying by personality and its own clock
    this.babyFigure = buildBaby({ blanket: "#e8a0a8", seed: 7 });
    this.babyFigure.group.position.set(0, 0.7, 0);
    this.babyFigure.group.rotation.y = Math.PI / 2;
    this.babyFigure.group.scale.setScalar(0.9);
    this.crib.add(this.babyFigure.group);
    this.babyTag = nameplate("小小团", "tuan");
    this.babyTag.position.set(0, 1.42, 0);
    this.babyTag.scale.set(0.6, 0.25, 1); // big and clear over the crib; hidden while held, so it never covers the buttons
    this.baby.add(this.babyTag);
    // the same baby held in 小鼠's arms, head supported, close to her chest
    this.heldBaby = buildBaby({ blanket: "#e8a0a8", seed: 7 });
    this.heldBaby.group.scale.setScalar(0.72);
    this.heldBaby.group.position.set(0, 0.74, 0.3);
    this.heldBaby.group.rotation.set(-0.38, Math.PI / 2, 0.3);
    this.heldBaby.group.visible = false;
    this.shu.char.root.add(this.heldBaby.group);
    /* The growing child, built once at unit height and scaled/posed by
       age: round head, chubby body in clothes that change colour by
       stage, arms and legs that crawl, toddle and then walk. */
    this.child = new THREE.Group();
    this.childBody = new THREE.Group();
    this.child.add(this.childBody);
    const skinMat = new THREE.MeshStandardMaterial({ color: "#ffd9b8", roughness: 0.8 });
    this.childTopMat = new THREE.MeshStandardMaterial({ color: "#e8a0a8", roughness: 0.9 });
    this.childLegMat = new THREE.MeshStandardMaterial({ color: "#f6ead6", roughness: 0.9 });
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), this.childTopMat);
    torso.position.y = 0.52; torso.scale.set(1, 1.25, 0.82);
    const hips = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), this.childLegMat);
    hips.position.y = 0.34; hips.scale.set(1.05, 0.8, 0.85);
    this.childBody.add(torso, hips);
    this.childHead = new THREE.Group();
    this.childHead.position.y = 0.86;
    const childFace = new THREE.Mesh(new THREE.SphereGeometry(0.155, 20, 16), skinMat);
    this.childHair = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 12),
      new THREE.MeshStandardMaterial({ color: "#4a3220", roughness: 0.95 }));
    this.childHair.position.set(0, 0.035, -0.018); this.childHair.scale.set(1, 0.82, 1);
    this.childHat = new THREE.Mesh(new THREE.SphereGeometry(0.163, 20, 12), this.childTopMat);
    this.childHat.position.set(0, 0.045, -0.01); this.childHat.scale.set(1, 0.72, 1);
    const eyeMat = new THREE.MeshStandardMaterial({ color: "#2e2c34", roughness: 0.6 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: "#f2a7a7", roughness: 0.9 });
    for (const sd of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), eyeMat);
      eye.position.set(sd * 0.055, 0.01, 0.145);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), cheekMat);
      cheek.position.set(sd * 0.095, -0.045, 0.12); cheek.scale.set(1, 0.7, 0.5);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6),
        new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3 }));
      glint.position.set(sd * 0.05, 0.02, 0.158);
      const brow = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0035, 6, 12, Math.PI * 0.8),
        new THREE.MeshStandardMaterial({ color: "#4a3220", roughness: 0.9 }));
      brow.position.set(sd * 0.055, 0.045, 0.145); brow.rotation.z = Math.PI * 0.1;
      this.childHead.add(eye, cheek, glint, brow);
      for (let l = 0; l < 3; l++) {
        const lash = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0014, 0.02, 5), eyeMat);
        lash.position.set(sd * (0.068 + l * 0.005), 0.022 - l * 0.006, 0.148);
        lash.rotation.z = sd * (0.9 - l * 0.35);
        this.childHead.add(lash);
      }
    }
    const childMouth = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0045, 6, 14, Math.PI),
      new THREE.MeshStandardMaterial({ color: "#c96a72", roughness: 0.7 }));
    childMouth.position.set(0, -0.045, 0.148); childMouth.rotation.z = Math.PI;
    const childNose = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), skinMat);
    childNose.position.set(0, -0.015, 0.155);
    this.childHead.add(childFace, this.childHair, this.childHat, childMouth, childNose);
    this.childBody.add(this.childHead);
    const limb = (mat: THREE.MeshStandardMaterial, r: number, len: number) => {
      const g = new THREE.Group();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 10), mat);
      m.position.y = -len / 2;
      const end = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 10, 8), skinMat);
      end.position.y = -len;
      g.add(m, end);
      return g;
    };
    this.childArmL = limb(this.childTopMat, 0.042, 0.3); this.childArmL.position.set(0.16, 0.66, 0);
    this.childArmR = limb(this.childTopMat, 0.042, 0.3); this.childArmR.position.set(-0.16, 0.66, 0);
    this.childLegL = limb(this.childLegMat, 0.052, 0.34); this.childLegL.position.set(0.075, 0.34, 0);
    this.childLegR = limb(this.childLegMat, 0.052, 0.34); this.childLegR.position.set(-0.075, 0.34, 0);
    this.childBody.add(this.childArmL, this.childArmR, this.childLegL, this.childLegR);
    this.child.visible = false;
    this.baby.add(this.child);
    /* School backpack (kindergarten to university), graduation cap at
       22, and her partner from the married stage — life stages you can
       see, not just read. */
    this.childPack = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.1),
      new THREE.MeshStandardMaterial({ color: "#e58aa5", roughness: 0.85 }));
    this.childPack.position.set(0, 0.56, -0.17);
    const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.11),
      new THREE.MeshStandardMaterial({ color: "#c94f72", roughness: 0.85 }));
    packFlap.position.set(0, 0.66, -0.17);
    this.childBody.add(this.childPack, packFlap);
    this.childCap = new THREE.Group();
    const capBoard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.34),
      new THREE.MeshStandardMaterial({ color: "#2c3e5a", roughness: 0.8 }));
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.07, 14),
      new THREE.MeshStandardMaterial({ color: "#2c3e5a", roughness: 0.8 }));
    capTop.position.y = -0.04;
    const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: "#f2c14e", roughness: 0.7 }));
    tassel.position.set(0.16, -0.06, 0.16);
    this.childCap.add(capBoard, capTop, tassel);
    this.childCap.position.set(0, 0.16, 0);
    this.childCap.rotation.z = 0.08;
    this.childHead.add(this.childCap);
    this.partner = new THREE.Group();
    {
      const pSkin = new THREE.MeshStandardMaterial({ color: "#f2c9a0", roughness: 0.8 });
      const pTop = new THREE.MeshStandardMaterial({ color: "#e58aa5", roughness: 0.9 });
      this.partnerTopMat = pTop;
      const pLeg = new THREE.MeshStandardMaterial({ color: "#5b4a3a", roughness: 0.9 });
      const torso = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), pTop);
      torso.position.y = 0.52; torso.scale.set(1, 1.25, 0.82);
      const hips = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), pLeg);
      hips.position.y = 0.34; hips.scale.set(1.05, 0.8, 0.85);
      const head = new THREE.Group(); head.position.y = 0.86;
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.155, 20, 16), pSkin);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 12),
        new THREE.MeshStandardMaterial({ color: "#2e2c34", roughness: 0.95 }));
      hair.position.set(0, 0.04, -0.02); hair.scale.set(1, 0.75, 1);
      head.add(face, hair);
      const limb2 = (mat: THREE.MeshStandardMaterial, r: number, len: number) => {
        const g = new THREE.Group();
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 10), mat);
        m.position.y = -len / 2;
        const end = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 10, 8), pSkin);
        end.position.y = -len;
        g.add(m, end); return g;
      };
      const aL = limb2(pTop, 0.042, 0.3); aL.position.set(0.16, 0.66, 0);
      const aR = limb2(pTop, 0.042, 0.3); aR.position.set(-0.16, 0.66, 0);
      const lL = limb2(pLeg, 0.052, 0.34); lL.position.set(0.075, 0.34, 0);
      const lR = limb2(pLeg, 0.052, 0.34); lR.position.set(-0.075, 0.34, 0);
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), pTop);
      belly.position.set(0, 0.46, 0.13); belly.scale.set(1, 1.1, 0.9);
      this.partnerBelly = belly;
      const tag = nameplate("小小团的伴侶", "tuan");
      this.partnerTag = tag;
      tag.position.set(0, 1.18, 0); tag.scale.set(0.56, 0.2, 1);
      this.partner.add(torso, hips, head, aL, aR, lL, lR, tag, belly);
      this.partner.scale.setScalar(1.28 / 1.02);
      this.partner.visible = false;
    }
    this.baby.add(this.partner);
    /* The grandchild: a tiny baby in a small crib beside the family,
       growing at the same 1-hour-per-month pace. */
    this.grandchild = new THREE.Group();
    {
      const wood = new THREE.MeshStandardMaterial({ color: "#c9a06a", roughness: 0.85 });
      const baseM = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.4), wood);
      baseM.position.y = 0.3;
      this.grandchild.add(baseM);
      for (const [x, z] of [[-0.28, -0.17], [0.28, -0.17], [-0.28, 0.17], [0.28, 0.17]] as const) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8), wood);
        leg.position.set(x, 0.15, z); this.grandchild.add(leg);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), wood);
        post.position.set(x, 0.5, z); this.grandchild.add(post);
      }
      const blanket = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12),
        new THREE.MeshStandardMaterial({ color: "#f6c9d4", roughness: 0.95 }));
      blanket.position.y = 0.4; blanket.scale.set(1.5, 0.55, 0.95);
      const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12),
        new THREE.MeshStandardMaterial({ color: "#ffd9b8", roughness: 0.8 }));
      gHead.position.set(-0.2, 0.46, 0);
      const tag = nameplate("孫輩", "shu");
      tag.position.set(0, 0.85, 0); tag.scale.set(0.44, 0.17, 1);
      this.grandchild.add(blanket, gHead, tag);
      this.grandchild.position.set(-0.85, 0, 0.85);
      this.grandchild.visible = false;
    }
    this.baby.add(this.grandchild);
    // toy ball with stripes, milk bottle, and a stroller beside the crib
    this.babyToy = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12),
      new THREE.MeshStandardMaterial({ color: "#f2c14e", roughness: 0.7 }));
    ball.position.y = 0.09;
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.016, 8, 24),
      new THREE.MeshStandardMaterial({ color: "#e58aa5", roughness: 0.7 }));
    stripe.position.y = 0.09; stripe.rotation.x = Math.PI / 2.4;
    this.babyToy.add(ball, stripe);
    this.babyToy.position.set(0.55, 0, 0.45);
    this.babyBottle = new THREE.Group();
    const bottleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.13, 12),
      new THREE.MeshStandardMaterial({ color: "#fdf6ec", roughness: 0.35 }));
    bottleBody.position.y = 0.065;
    const teat = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.045, 10),
      new THREE.MeshStandardMaterial({ color: "#f2c9a0", roughness: 0.8 }));
    teat.position.y = 0.15;
    this.babyBottle.add(bottleBody, teat);
    this.babyBottle.position.set(-0.5, 0.62, 0.3);
    /* A proper pram: blush fabric bassinet with a cream rim, scalloped
       canopy, cushion and harness, chrome frame, spoked wheels with
       whitewalls, a storage basket underneath and a curved handle. */
    this.stroller = new THREE.Group();
    const fabric = new THREE.MeshStandardMaterial({ color: "#e8b4c4", roughness: 0.95 });
    const fabricDeep = new THREE.MeshStandardMaterial({ color: "#d48ba3", roughness: 0.95 });
    const cream = new THREE.MeshStandardMaterial({ color: "#fdf6ec", roughness: 0.9 });
    const chrome = new THREE.MeshStandardMaterial({ color: "#c8ccd2", roughness: 0.3, metalness: 0.8 });
    const bassinet = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), fabric);
    bassinet.scale.set(0.72, 0.52, 1.05); bassinet.position.y = 0.62; bassinet.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.028, 10, 32), cream);
    rim.scale.set(0.72, 1.05, 1); rim.rotation.x = Math.PI / 2; rim.position.y = 0.8;
    const cushion = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 14), cream);
    cushion.scale.set(0.68, 0.3, 0.98); cushion.position.y = 0.76;
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), fabricDeep);
    canopy.scale.set(0.74, 0.8, 1); canopy.position.set(0, 0.78, -0.22); canopy.rotation.x = -0.5; canopy.castShadow = true;
    const canopyTrim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.016, 8, 28), cream);
    canopyTrim.scale.set(0.74, 1, 1); canopyTrim.position.set(0, 0.92, -0.34); canopyTrim.rotation.x = Math.PI / 2 - 0.5;
    this.stroller.add(bassinet, rim, cushion, canopy, canopyTrim);
    for (const sd of [-1, 1]) { // harness straps over the cushion
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.34), fabricDeep);
      strap.position.set(sd * 0.09, 0.86, 0.08); strap.rotation.y = sd * 0.35;
      this.stroller.add(strap);
    }
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.6),
      new THREE.MeshStandardMaterial({ color: "#c9a06a", roughness: 0.95 }));
    basket.position.y = 0.3;
    this.stroller.add(basket);
    for (const [lx, lz, r] of [[-0.3, -0.34, 0.13], [0.3, -0.34, 0.13], [-0.3, 0.36, 0.09], [0.3, 0.36, 0.09]] as const) {
      const legBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 8), chrome);
      legBar.position.set(lx * 0.85, 0.36, lz * 0.9); legBar.rotation.z = lx > 0 ? 0.18 : -0.18;
      const wheel = new THREE.Group(); wheel.position.set(lx, r, lz);
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(r, 0.026, 10, 24),
        new THREE.MeshStandardMaterial({ color: "#3a3a42", roughness: 0.8 }));
      tyre.rotation.y = Math.PI / 2;
      const wall = new THREE.Mesh(new THREE.TorusGeometry(r * 0.82, 0.012, 8, 24), cream);
      wall.rotation.y = Math.PI / 2;
      wheel.add(tyre, wall);
      for (let sp = 0; sp < 3; sp++) {
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, r * 1.8, 6), chrome);
        spoke.rotation.x = (sp * Math.PI) / 3;
        wheel.add(spoke);
      }
      this.strollerWheels.push(wheel);
      this.stroller.add(legBar, wheel);
    }
    for (const sd of [-1, 1]) {
      const armBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.52, 8), chrome);
      armBar.position.set(sd * 0.27, 0.78, 0.52); armBar.rotation.x = 0.7;
      this.stroller.add(armBar);
    }
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 10),
      new THREE.MeshStandardMaterial({ color: "#8a5a3b", roughness: 0.7 }));
    handle.position.set(0, 0.98, 0.68); handle.rotation.z = Math.PI / 2;
    this.stroller.add(handle);
    this.strollerBaby = buildBaby({ blanket: "#a9cbd9", seed: 7 });
    this.strollerBaby.group.scale.setScalar(0.82);
    this.strollerBaby.group.position.set(0, 0.74, 0.02);
    this.strollerBaby.group.visible = false;
    this.stroller.add(this.strollerBaby.group);
    this.stroller.position.copy(this.strollerAt);
    this.stroller.rotation.y = -0.4;
    this.babyToy.visible = this.babyBottle.visible = this.stroller.visible = false;
    this.baby.add(this.babyToy, this.babyBottle);
    this.baby.visible = false;
    this.baby.position.set(-14.2, 0, -2.1); // beside the master bed at home
    // manual check-in photo: both raise a phone and pose for a moment
    try {
      window.addEventListener("photo-pose", () => { this.photoPoseUntil = performance.now() + 2600; });
      window.addEventListener("drive-arrive", (e) => {
        const d = (e as CustomEvent).detail as { shape: CarShape; color: string; baby: boolean; at: [number, number] };
        this.vehicleCtrl.startDrive(d.shape, d.color, d.baby, d.at);
      });
      window.addEventListener("drive-depart", (e) => {
        const d = (e as CustomEvent).detail as { shape: CarShape; color: string; baby: boolean; at: [number, number] };
        this.vehicleCtrl.startDepart(d.shape, d.color, d.baby, d.at);
      });
      window.addEventListener("baby-mood", (e) => {
        const mood = (e as CustomEvent<string>).detail as "sleep" | "awake" | "cry";
        this.babyFigure.setMood(mood); this.heldBaby.setMood(mood);
        this.babyMoodUntil = performance.now() + 9000;
      });
      window.addEventListener("trunk-open", (e) => {
        this.vehicleCtrl.setTrunkOpen((e as CustomEvent).detail as boolean);
      });
    } catch { /* no window in tests */ }
  }

  /** The doors and windows of the house, and the eye of whoever plays. */
  connect(doors: Doors, viewer: THREE.Vector3, mayPass: ActorContext["mayPass"]): void {
    this.ctx.doors = doors;
    this.ctx.viewer = viewer;
    this.ctx.mayPass = mayPass;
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
    this.world.onWheels = this.vehicleCtrl.active;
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
      if (p.final?.area !== "home" || p.area !== "home") continue;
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
      const area = areaAt(walk[0], walk[1]);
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
      live: found.area === "home" || found.area === "town" || live ? undefined : placeIfBuilt(found.area)?.live[id.slice(id.indexOf("/") + 1)],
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
    if (p.area === "town") return null;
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
  /** Somebody has to go where no way on foot leads. */
  get leaping(): boolean {
    return this.people.some((p) => p.leaps);
  }
  leap(sofa = 0): void {
    for (const p of this.people) if (p.leaps) p.snap(this.people, sofa);
  }

  /** A place has just been put together: whoever was said to be there goes to their real spot. */
  placeBuilt(id: PlaceId, sofa = 0): void {
    if (!this.people.some((p) => p.final?.standIn && p.final.area === id)) return;
    this.apply();
    for (const p of this.people) if (p.area === id) p.claim.on = false;
    for (const p of this.people) if (p.at?.standIn && p.area === id && p.goal?.area === id) p.snap(this.people, sofa);
  }

  /** Tells the places what the two are doing there: the treadmill runs once someone is on it. */
  private readonly steps = new Map<PlaceId, string | null>();
  private tellPlaces(): void {
    for (const p of this.people) if (p.goal && !p.goal.own && p.goal.area !== "home" && p.goal.area !== "town" && !this.steps.has(p.goal.area)) this.steps.set(p.goal.area, null);
    for (const [id, was] of this.steps) {
      const place = placeIfBuilt(id);
      if (!place) continue;
      let step: string | null = null;
      let now = false;
      for (const p of this.people) {
        const g = p.goal;
        if (g?.area !== id || p.area !== id || g.walk || g.own) continue;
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
    this.atTheDoor(dt);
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
    this.vehicleCtrl.update(dt, this.tuan.area);
    this.yuesaoCtrl.update(dt, this.clock, this.people.some((p) => p.area === "home" || p.bound === "home"));
    this.tenantsCtrl.update(dt, this.clock, this.tuan.area);
  }

  /** Cabin view: fade the vehicle shell so the dashboard, wheel, couple and road ahead are visible from inside. */
  setDriveInside(inside: boolean): void { this.vehicleCtrl.setDriveInside(inside); }
  /** Where the camera looks while a drive sequence runs: the car itself. */
  vehicleFocus(): THREE.Vector3 | null { return this.vehicleCtrl.vehicleFocus(); }

  /** libie sees them off, and is at the door again when they come back. She herself never goes out. */
  private doorT = 0;
  private atTheDoor(dt: number): void {
    let who: PersonActor | null = null;
    let kind: "watch" | "rub" | null = null;
    for (const p of this.people) {
      if (p.area === "home" && p.bound !== null) kind ??= "watch";
      else if (p.bound === "home" && p.underway && p.mover.left < 16) { kind = "watch"; who = p; }
    }
    if (kind) this.doorT = 5;
    else if (this.doorT > 0) {
      this.doorT -= dt;
      // back in the hall: round their legs
      const back = this.people.find((p) => p.area === "home" && Math.hypot(p.pos.x - this.cat.pos.x,
          p.pos.z - this.cat.pos.z) < 3.4 && p.phase === "there" && !p.seated);
      kind = back && this.cat.metAtDoor ? "rub" : "watch";
      who = back ?? null;
    }
    this.cat.door(kind, who, kind === "watch" && who !== null);
  }

  /** Belly grows with the weeks (barely there early, a bump in the
      middle, a big round belly late; gone again after delivery, and
      never there at all when the test was negative). After birth the
      baby grows up with age: crib newborn, sitting, crawling, standing,
      toddling, then a walking, talking toddler — clothes and hair
      change with age. 小團 and 小鼠 themselves never change. */
  private updatePregnancy(dt: number): void {
    const v = getPregnancyVisual();
    const target = v.stage === "pregnant" ? bellyScale(v.weeks) : 0;
    // Grow and shrink gradually: a check-up, the birth, a negative test.
    this.bellyK += Math.max(-dt * 0.45, Math.min(dt * 0.45, target - this.bellyK));
    const k = this.bellyK;
    this.belly.visible = k > 0.015;
    if (this.belly.visible) {
      this.bellyT += dt;
      const pose = this.shu.char.pose;
      const lying = pose === "sleep" || pose === "spa" || pose === "side" || pose === "prone";
      const sitting = pose === "sit" || pose === "lounge" || pose === "tuck";
      const low = pose === "floor" || pose === "crouch";
      const walking = this.shu.phase === "walking" && this.shu.mover.speed > 0.15;
      /* Not a ball worn in front like a waist bag: a tall ellipsoid
         whose centre stays inside the torso, so only its front cap
         shows and the chest, waist, back and hip lines run into it
         with no seam. Early on it barely passes the cloth; late it
         is a clear round bump, no wider than her hips. The colour is
         whatever cloth is over her waist, stretched. */
      const cloth = this.shu.char.cloth ?? this.shu.bellyColor;
      if (this.bellyMat.color.getHexString() !== cloth.slice(1)) this.bellyMat.color.set(cloth);
      // late pregnancy is unmistakable: at 38 weeks (k~0.94) the bump
      // stands well proud of the waist, big and round, still centred
      // in the lower abdomen with the egg taper running into the chest
      const rx = 0.102 + k * 0.052, ry = 0.108 + k * 0.06, rz = 0.095 + k * 0.108;
      this.belly.scale.set(rx, ry, rz);
      const sway = walking ? Math.sin(this.bellyT * 5.2) * 0.013 * k : 0; // a gentle pregnant waddle, more late on
      const bob = walking ? Math.abs(Math.sin(this.bellyT * 5.2)) * 0.009 * k : 0;
      // centre heights follow the waist: standing 0.685, seated hips on
      // the seat with the waist above it, lying on the bed's surface
      const surface = this.shu.at?.spot.y ?? 0.465;
      // the centre stays in the lower abdomen, below the navel, in
      // every pose and at every size: the chest is never pushed up
      const y = lying ? surface + 0.11 : sitting ? 0.59 - k * 0.01 : low ? 0.45 : 0.64 - k * 0.018;
      const z = lying ? -0.07 : sitting ? 0.014 + k * 0.028 : low ? 0.04 : 0.01 + k * 0.032;
      this.belly.position.set(sway, y + bob + (this.shu.char.cloth ? 0.045 : 0), z); // the generated sweater ends higher
      this.belly.rotation.set(lying ? -1.3 : pose === "lounge" ? -0.18 : sitting ? 0.05 : low ? 0.25 : -0.03 * k, 0, sway * 1.6);
    }
    const born = v.stage === "born";
    const atHospital = this.people.some((p) => p.area === "hospital");
    const months = v.babyMonths;
    // In her bed whenever that house stands open; in arms, the stroller or the child seat she is drawn for herself.
    // Grown up she is where they are.
    this.baby.visible = born && (this.shown === (atHospital ? "hospital" : "home") || (months >= 216 && this.shu.area !== "home"));
    if (!born) return;
    const stage = babyStage(months);
    /* Nameplate shows name + current age + stage, refreshed as she
       grows (1 real hour = 1 month), same on both phones. */
    const tagText = "小小团"; // name only overhead; age shows when tapped
    if (tagText !== this.babyTagText) {
      this.babyTagText = tagText;
      const fresh = nameplate(tagText, "tuan");
      (this.babyTag.material as THREE.SpriteMaterial).map = (fresh.material as THREE.SpriteMaterial).map;
      (this.babyTag.material as THREE.SpriteMaterial).needsUpdate = true;
      this.babyTag.scale.set(0.6, 0.25, 1);
    }
    const girl = v.gender === "girl";
    this.babyFigure.setBlanket(girl ? "#e8a0a8" : "#a9cbd9");
    this.heldBaby.setBlanket(girl ? "#e8a0a8" : "#a9cbd9");
    const hourNow = new Date().getHours();
    const dayHome = hourNow >= 7 && hourNow < 22;
    // at home the baby is where the family is: living room by day, crib at night — never vanished
    if (months >= 216 && this.shu.area !== "home") {
      // Grown up: 小小团 and his partner are where the family is —
      // dates, the wedding at the park, visiting upstairs.
      const p = this.shu.pos;
      this.baby.position.set(p.x + 1.1, 0, p.z + 0.6);
      this.baby.rotation.y = 0;
    }
    else if (atHospital) { const [hx, hz] = PLACE_ORIGIN.hospital; this.baby.position.set(hx + 8.7, 0.18, hz - 4.25); this.baby.rotation.y = 0; }
    else if (dayHome) { this.baby.position.set(1.6, 0, -2.0); this.baby.rotation.y = 0.35; } // west of the sofa, out of the middle of the rug but in frame
    else { this.baby.position.set(-14.2, 0, -2.1); this.baby.rotation.y = 0; }
    this.babyT += dt;
    const pers = personalityById(v.personality);
    const t = this.babyT;
    // 母嬰店 things at home are actually there and used
    const items = v.babyItems;
    this.babyToy.visible = items.some((id) => id.includes("toy") || id.includes("ball") || id.includes("teddy") || id.includes("blocks"));
    this.babyBottle.visible = items.some((id) => id.includes("bottle"));
    this.stroller.visible = born && items.some((id) => id.includes("stroller"));
    let strolling = false;
    try { strolling = localStorage.getItem("home-stroller") === "1"; } catch { strolling = false; }
    this.strollerBaby.group.visible = strolling && months < 12;
    if (this.strollerBaby.group.visible) this.strollerBaby.tick(t);
    if (strolling && this.shu.area !== "hospital") {
      const p = this.shu.pos;
      const fx = Math.sin(this.shu.char.root.rotation.y), fz = Math.cos(this.shu.char.root.rotation.y);
      const target = new THREE.Vector3(p.x + fx * 0.62, 0, p.z + fz * 0.62);
      const moved = target.distanceTo(this.strollerAt);
      this.strollerAt.lerp(target, Math.min(1, dt * 3.2));
      this.stroller.position.copy(this.strollerAt);
      this.stroller.rotation.y = this.shu.char.root.rotation.y + Math.PI;
      for (const w of this.strollerWheels) w.rotation.x += moved * dt * 14;
    } else if (!strolling) {
      this.strollerAt.lerp(new THREE.Vector3(4.55, 0, -0.45), Math.min(1, dt * 2));
      this.stroller.position.copy(this.strollerAt);
      this.stroller.rotation.y = -0.4;
    }
    // Held in arms (App sets the flag after sending 小鼠 to the crib):
    // the lift only starts once she is actually beside the crib, the
    // baby arcs out of the crib into her arms, is cradled diagonal
    // across her chest or lap with the face out, transfers into the
    // stroller and back the same way, and is lowered into the crib
    // only once she has carried her back beside it. One continuous
    // movement throughout — never a teleport, never floating at her
    // shoulder, never flying across the room to meet her.
    let held = false;
    try { held = localStorage.getItem("home-held-baby") === "1"; } catch { held = false; }
    const wantHeld = held && months < 6;
    const wantStroll = strolling && months < 12;
    const root = this.shu.char.root;
    const seatedNow = this.shu.seated || ["sit", "lounge", "tuck"].includes(this.shu.char.pose);
    const armsLocal = new THREE.Vector3(0, seatedNow ? 0.62 : 0.74, seatedNow ? 0.34 : 0.3);
    const armsQuatLocal = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.38, Math.PI / 2, 0.3));
    const worldOf = (g: THREE.Group) => {
      g.updateWorldMatrix(true, false);
      return { pos: g.getWorldPosition(new THREE.Vector3()), quat: g.getWorldQuaternion(new THREE.Quaternion()) };
    };
    const cribW = worldOf(this.babyFigure.group);
    const nearCrib = Math.hypot(root.position.x - cribW.pos.x, root.position.z - cribW.pos.z) < 1.05;
    const capture = () => {
      const w = worldOf(this.heldBaby.group);
      this.heldFromPos.copy(w.pos); this.heldFromQuat.copy(w.quat); this.heldT = 0;
    };
    if (wantHeld && this.heldPhase === "crib" && (nearCrib || this.shu.area === "hospital")) {
      if (this.shu.area === "hospital") this.heldPhase = "arms";
      else { this.heldFromPos.copy(cribW.pos); this.heldFromQuat.copy(cribW.quat); this.heldT = 0; this.heldPhase = "lift"; }
    }
    if (this.heldPhase === "arms" && wantStroll) { capture(); this.heldPhase = "toStroller"; }
    if (this.heldPhase === "stroller" && !wantStroll) {
      const w = worldOf(this.strollerBaby.group);
      this.heldFromPos.copy(w.pos); this.heldFromQuat.copy(w.quat); this.heldT = 0;
      this.heldPhase = "fromStroller";
    }
    if (!wantHeld && this.heldPhase === "lift") { capture(); this.heldPhase = "lower"; }
    if (!wantHeld && this.heldPhase === "arms" && nearCrib) { capture(); this.heldPhase = "lower"; }
    if (["lift", "lower", "toStroller", "fromStroller"].includes(this.heldPhase)) {
      this.heldT = Math.min(1, this.heldT + dt / 1.5);
      const k = this.heldT * this.heldT * (3 - 2 * this.heldT);
      root.updateWorldMatrix(true, false);
      const rootQuat = root.getWorldQuaternion(new THREE.Quaternion());
      const armsPos = root.localToWorld(armsLocal.clone());
      const armsQuat = rootQuat.clone().multiply(armsQuatLocal);
      const strollW = worldOf(this.strollerBaby.group);
      const to = this.heldPhase === "lift" || this.heldPhase === "fromStroller" ? { pos: armsPos, quat: armsQuat }
        : this.heldPhase === "toStroller" ? strollW : cribW;
      const worldPos = this.heldFromPos.clone().lerp(to.pos, k);
      worldPos.y += Math.sin(k * Math.PI) * 0.16; // lifted over the crib rail
      const worldQuat = this.heldFromQuat.clone().slerp(to.quat, k);
      this.heldBaby.group.position.copy(root.worldToLocal(worldPos.clone()));
      this.heldBaby.group.quaternion.copy(rootQuat.clone().invert().multiply(worldQuat));
      if (this.heldT >= 1) {
        this.heldPhase = this.heldPhase === "lift" || this.heldPhase === "fromStroller" ? "arms"
          : this.heldPhase === "toStroller" ? "stroller" : "crib";
      }
    } else if (this.heldPhase === "arms") {
      const blend = Math.min(1, dt * 4);
      this.heldBaby.group.position.lerp(armsLocal, blend);
      this.heldBaby.group.quaternion.slerp(armsQuatLocal, blend);
    }
    this.heldBaby.group.visible = !["crib", "stroller"].includes(this.heldPhase);
    this.strollerBaby.group.visible = this.heldPhase === "stroller";
    this.babyTag.visible = this.heldPhase === "crib" || months >= 3;
    if (months >= 3) this.babyTag.position.set(this.child.position.x, stage.height + 0.42, this.child.position.z);
    else this.babyTag.position.set(0, 1.42, 0);
    try {
      if (localStorage.getItem("home-baby-phase") !== this.heldPhase) localStorage.setItem("home-baby-phase", this.heldPhase);
    } catch { /* ignore */ }
    if (this.heldBaby.group.visible) this.heldBaby.tick(t);
    if (months < 3) {
      // Newborn in the crib, kicking / crying / laughing by personality.
      this.crib.visible = true;
      this.child.visible = false;
      this.babyFigure.group.visible = !this.heldBaby.group.visible && !this.strollerBaby.group.visible;
      if (performance.now() > this.babyMoodUntil) this.babyFigure.setMood(pers.sleep > 0.7 ? "sleep" : pers.cry > 0.6 && Math.sin(t * 0.35) > 0.45 ? "cry" : null);
      this.babyFigure.tick(t * (0.8 + pers.kick * 0.5));
      return;
    }
    /* Sitting and older: the child figure, sized by age, in clothes
       that change with the stage (romper, then overalls, then a little
       dress / shirt and trousers), hat giving way to hair. */
    this.crib.visible = months < 6;
    this.child.visible = true;
    this.babyFigure.group.visible = false; // the child figure is the baby now, never both, never neither
    const clothes: Record<string, [string, string]> = girl
      ? { sit: ["#f6c9d4", "#fdf3e6"], crawl: ["#e58aa5", "#f6ead6"], stand: ["#f2a8bc", "#bcd2e4"], toddle: ["#e58aa5", "#f5d67b"], toddler: ["#c94f72", "#f6ead6"], child: ["#a83a5a", "#e8ddc8"], kindergarten: ["#f2a8bc", "#fdf3e6"], primary: ["#ffffff", "#2c4a8a"], secondary: ["#bcd2e4", "#2c3e5a"], university: ["#c94f72", "#f6ead6"], work: ["#41603b", "#e8ddc8"], married: ["#fdf6ec", "#e8a0a8"] }
      : { sit: ["#bcd2e4", "#fdf3e6"], crawl: ["#8fb2cc", "#f6ead6"], stand: ["#5b7fa6", "#e8ddc8"], toddle: ["#3fa7c9", "#f5d67b"], toddler: ["#2c4a8a", "#bcd2e4"], child: ["#2c3e5a", "#8fb2cc"], kindergarten: ["#3fa7c9", "#fdf3e6"], primary: ["#ffffff", "#2c4a8a"], secondary: ["#bcd2e4", "#2c3e5a"], university: ["#2c4a8a", "#e8ddc8"], work: ["#2c3e5a", "#5b4a3a"], married: ["#2c3e5a", "#fdf6ec"] };
    const [top, legs] = clothes[stage.id] ?? clothes.toddler!;
    this.childTopMat.color.set(top);
    this.childLegMat.color.set(legs);
    this.childHat.visible = months < 9;
    this.childPack.visible = months >= 48 && months < 264; // school years
    this.childCap.visible = months >= 252 && months < 276; // graduation season
    let romanceStage = ""; let grandchildAt = 0;
    try {
      const r = JSON.parse(localStorage.getItem("home-romance") ?? "{}") as { stage?: string; grandchildBornAt?: number; girlId?: string; grandchildDueAt?: number };
      romanceStage = r.stage ?? ""; grandchildAt = r.grandchildBornAt ?? 0;
      this.partnerBelly.visible = (r.grandchildDueAt ?? 0) > 0 && grandchildAt === 0;
      this.partnerTopMat.color.set(romanceStage === "married" ? "#fdf6ec" : "#e58aa5"); // wedding dress white
      const girlNames: Record<string, string> = { xiaoyu: "林小雨", aqing: "陳阿晴", meiling: "王美玲", xinyi: "劉欣怡", qiqi: "周琪琪", jingjing: "何靜靜" };
      const tagText = girlNames[r.girlId ?? ""] ?? "小小团的伴侶";
      if (tagText !== this.partnerTagText && this.partnerTag) {
        this.partnerTagText = tagText;
        const fresh = nameplate(tagText, "shu");
        (this.partnerTag.material as THREE.SpriteMaterial).map = (fresh.material as THREE.SpriteMaterial).map;
        (this.partnerTag.material as THREE.SpriteMaterial).needsUpdate = true;
      }
      if (r.girlId && romanceStage !== "none") romanceStage = romanceStage || "knowing";
    } catch { /* ignore */ }
    this.partner.visible = months >= 216 && ["knowing", "dating", "married"].includes(romanceStage) || months >= 300;
    this.grandchild.visible = grandchildAt > 0;
    if (this.grandchild.visible) {
      const gm = Math.min(360, (Date.now() - grandchildAt) / 3_600_000);
      const gs = 0.8 + Math.min(1.6, gm / 60);
      this.grandchild.scale.setScalar(gs);
      // Grandparents holding the grandchild: moves into 小鼠's arms.
      let holdUntil = 0;
      try { holdUntil = Number(localStorage.getItem("home-hold-grandchild") ?? 0) || 0; } catch { /* ignore */ }
      if (Date.now() < holdUntil && this.shu.area === "home") {
        const p = this.shu.pos;
        const local = this.baby.worldToLocal(new THREE.Vector3(p.x, 0.55, p.z + 0.35));
        this.grandchild.position.lerp(local, Math.min(1, dt * 3));
      } else {
        this.grandchild.position.lerp(new THREE.Vector3(-0.85, Math.abs(Math.sin(t * 3)) * 0.01, 0.85), Math.min(1, dt * 3));
      }
    }
    this.childHair.visible = months >= 6;
    this.childHair.scale.set(1, months < 18 ? 0.55 : 0.82, 1);
    const s = stage.height / 1.02;
    this.child.scale.setScalar(s);
    const floorY = atHospital ? 0 : 0;
    const bob = Math.abs(Math.sin(t * 6)) * 0.02;
    const swing = Math.sin(t * 6);
    // reset limbs, then pose by stage
    this.childBody.rotation.set(0, 0, 0);
    this.childBody.position.set(0, 0, 0);
    this.childArmL.rotation.set(0, 0, 0.35);
    this.childArmR.rotation.set(0, 0, -0.35);
    this.childLegL.rotation.set(0, 0, 0.06);
    this.childLegR.rotation.set(0, 0, -0.06);
    this.childHead.rotation.set(0, Math.sin(t * 0.7) * 0.25, 0);
    if (stage.id === "sit") {
      // Sitting up (in the crib at first), waving arms, babbling.
      this.child.position.set(0, (months < 6 ? 0.62 : floorY) + Math.sin(t * 3) * 0.012, months < 6 ? -0.05 : 0.75);
      this.child.rotation.y = Math.sin(t * 0.5) * 0.4;
      this.childLegL.rotation.x = -1.35; this.childLegR.rotation.x = -1.35;
      this.childArmL.rotation.x = -0.7 + Math.sin(t * 4) * 0.35;
      this.childArmR.rotation.x = -0.7 + Math.cos(t * 4) * 0.35;
    } else if (stage.id === "crawl") {
      // On all fours, crawling a small circle and back.
      const a = t * 0.45;
      this.child.position.set(Math.sin(a) * 0.42, floorY, 0.8 + Math.cos(a) * 0.3);
      this.child.rotation.y = a + Math.PI / 2;
      this.childBody.rotation.x = 1.15;
      this.childBody.position.y = 0.08;
      this.childArmL.rotation.x = -1.2 + swing * 0.55;
      this.childArmR.rotation.x = -1.2 - swing * 0.55;
      this.childLegL.rotation.x = -0.5 - swing * 0.5;
      this.childLegR.rotation.x = -0.5 + swing * 0.5;
      this.childHead.rotation.x = -0.9;
    } else if (stage.id === "stand") {
      // Holding on and standing, wobbling, proud of it.
      this.child.position.set(0.45, floorY + Math.abs(Math.sin(t * 2.4)) * 0.015, 0.55);
      this.child.rotation.y = Math.sin(t * 0.6) * 0.5;
      this.childBody.rotation.z = Math.sin(t * 2.4) * 0.06;
      this.childArmL.rotation.x = -1.5; this.childArmR.rotation.x = -1.5;
    } else {
      // Toddling, then walking and talking: a small round of the room,
      // arms swinging, stopping to wave and babble.
      const speed = stage.id === "toddle" ? 0.32 : stage.id === "toddler" ? 0.5 : months >= 48 ? 0.42 : 0.65;
      const a = t * speed;
      const radius = stage.id === "toddle" ? 0.4 : 0.62;
      this.child.position.set(Math.sin(a) * radius, floorY + bob * (stage.id === "toddle" ? 1.4 : 1), 0.85 + Math.cos(a) * radius * 0.7);
      if (this.partner.visible) {
        this.partner.position.set(Math.sin(a) * radius + 0.42, floorY + bob, 0.85 + Math.cos(a) * radius * 0.7);
        this.partner.rotation.y = a + Math.PI / 2;
      }
      this.child.rotation.y = a + Math.PI / 2;
      this.childBody.rotation.z = Math.sin(t * 6) * (stage.id === "toddle" ? 0.09 : 0.045);
      this.childArmL.rotation.x = swing * 0.7;
      this.childArmR.rotation.x = -swing * 0.7;
      this.childLegL.rotation.x = -swing * 0.75;
      this.childLegR.rotation.x = swing * 0.75;
      if (Math.sin(t * 0.45) > 0.86) { // wave and say something
        this.childArmR.rotation.set(-2.6, 0, -0.5 + Math.sin(t * 9) * 0.4);
        this.childHead.rotation.y = 0.3;
      }
    }
    if (this.babyToy.visible && months >= 6) {
      this.babyToy.position.set(this.child.position.x + 0.35, 0, this.child.position.z + 0.25);
      this.babyToy.rotation.y = t * 0.8;
    }
  }

  /** Whose inside stands open just now. */
  shown: AreaId = "home";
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
    p.dress(outfit, look, () => { if (p.area === "home" && p.phase !== "new") this.moments.twinkle(p.char.root); });
    if (who === "shu") {
      /* The pregnancy belly wears her clothes: same colour as the top
         or dress she has on, so it reads as cloth over the bump and
         never as a bare ball clipping through her outfit. */
      const outfitTop: Record<OutfitId, string> = {
        home: "#e58aa5", outing: "#f2c14e", sport: "#ff8fab", pajamas: "#8e6cc8", formal: "#a83a5a",
      };
      this.bellyMat.color.set(look?.top ?? look?.skirt?.color ?? outfitTop[outfit]);
    }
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
