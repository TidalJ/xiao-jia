import * as THREE from "three";
import type { PersonActor, World } from "./actors";
import { JUMP_FROM, turnTo, type Spot3 } from "./live";
import { Mover, pathLength, type Body } from "./mover";
import { buildLibie } from "./parts/characters";
import type { CatAction, CatCharacter, CatPose } from "./parts/characters/types";
import type { Point } from "./plan";
import type { CatScene, SpotId, WorldSpot } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* libie. People go to her: she stays where she is, looks up at whoever */
/* comes, and only purrs under a hand that is really there. She comes   */
/* to them when she is called, or now and then because she feels like   */
/* it.                                                                 */
/* ------------------------------------------------------------------ */

interface CatGoal {
  key: string;
  spot: WorldSpot;
  /** null: as she happens to be. */
  pose: CatPose | null;
  action: CatAction | null;
}
/** What the two are doing about her at this moment. */
export interface CatCompany {
  /** A hand is on her fur, or a brush. */
  petted: boolean;
  /** Swings the feather. */
  wand: PersonActor | null;
  /** On the way to her, or calling. */
  coming: PersonActor | null;
  /** The food is not in the bowl yet. */
  hungry: boolean;
  caller: PersonActor | null;
  people: readonly PersonActor[];
}
const CAT_POSE: Record<string, CatPose> = {
  sofa: "curl", roundSofa: "loaf", bed: "curl", nest: "curl", dining: "sit", kitchen: "sit", desk: "loaf", balcony: "loaf",
  catPlay: "sit", catFeed: "stand", catTunnel: "stand", catTunnelEnd: "sit", catScratch: "stand", catCome: "sit",
};
/** Where she goes by herself, and what she does there. */
const STROLL: readonly (readonly [SpotId, CatAction | null])[] = [
  ["nest.cat", "groom"], ["sofa.cat", null], ["balcony.cat", "watch"], ["catScratch.cat", "scratch"], ["kitchen.cat", "groom"], ["catFeed.cat", "eat"], ["catPlay.cat", "stretch"],
];
/** She only does these under somebody's hand. */
const UNDER_HAND = new Set<CatAction>(["pet", "brush", "knead"]);
const NOBODY: readonly Body[] = [];
/** Beside the way in, and the door she looks at from there. */
const HALL: Point = [4.8, 10.1];
const DOOR = { x: 5.85, z: 11.5 };
const at3 = new THREE.Vector3();

export class CatActor {
  readonly char: CatCharacter;
  readonly mover: Mover;
  /** What others walk around. */
  readonly body: Body;
  phase: "new" | "there" | "down" | "walking" | "up" | "tunnel" | "shift" = "new";
  private goal: CatGoal | null = null;
  private at: CatGoal | null = null;
  private scene: CatGoal | null = null;
  private turn = 0;
  private calm = 0;
  private outing = 0;
  private nextOuting = 30;
  private tunnelTo = 1;
  private tunnelWait = 0;
  /** Stays a little longer after somebody has been with her. */
  private linger = 0;
  /** Where the one stood who called her. */
  private calledFrom: { x: number; z: number } | null = null;
  private readonly land = new THREE.Vector3();
  private readonly shiftTo = new THREE.Vector3();

  /** Somebody goes out or comes home: that is where she sits. */
  private hall: CatGoal | null = null;
  /** She has waited there for somebody who came back. */
  metAtDoor = false;

  constructor(private readonly world: World) {
    this.char = buildLibie();
    this.mover = new Mover(this.char.root.position, world.catNav, 0.34);
    this.mover.slim = 0.2;
    this.body = this.mover;
  }
  get pos(): THREE.Vector3 {
    return this.char.root.position;
  }
  get arrived(): boolean {
    return (this.phase === "there" || this.phase === "tunnel") && this.at !== null && this.at.key === this.scene?.key;
  }
  /** Neither walking nor jumping: she can be stroked. */
  get still(): boolean {
    return this.phase === "there" && !this.char.busy;
  }
  /** Where she sits, or where she will be in a moment. */
  private readonly where: Spot3 = { x: 0, y: 0, z: 0, facing: 0 };
  rest(): Spot3 {
    const w = this.where;
    const s = this.phase === "there" || !this.at ? null : this.at.spot;
    w.x = s ? s.x : this.pos.x;
    w.y = s ? s.y : this.pos.y;
    w.z = s ? s.z : this.pos.z;
    w.facing = s ? s.facing : this.turn;
    return w;
  }

  setScene(c: CatScene, caller: PersonActor | null): void {
    const was = this.scene;
    const called = c.action === "come" && !c.spot.startsWith("bed.");
    if (was && was.key === c.spot && was.pose === (c.pose ?? null) && was.action === (c.action ?? null) && !called) return;
    const found = c.spot === "here.cat" ? null : ((called ? this.inFront(caller) : null) ?? this.world.resolve(c.spot) ?? this.world.resolve("nest.cat"));
    const next: CatGoal = { key: c.spot, spot: found?.spot ?? this.here(), pose: c.pose ?? null, action: c.action ?? null };
    if (called && was?.action === "come" && Math.hypot(was.spot.x - next.spot.x, was.spot.z - next.spot.z) < 0.5) return;
    this.scene = next;
    this.outing = 0;
    this.calm = 0;
    // whoever has just been stroked does not jump up the moment the hand is gone
    const was2 = was?.key === "here.cat" || was?.action === "come";
    this.linger = was2 && next.action === null && next.key !== "here.cat" && this.phase !== "new" ? 5 + Math.random() * 6 : 0;
    if (c.spot === "here.cat") this.stayHere(next);
    else if (this.linger === 0) this.goal = next;
    else this.goal = { ...this.at!, pose: this.char.pose, action: null };
  }

  /** Watches the front door, or goes round the legs of whoever has just come in; null: as before. */
  door(kind: "watch" | "rub" | null, who: PersonActor | null, waiting: boolean): void {
    // what somebody does with her goes first
    if (!kind || !this.scene || this.scene.action !== null || this.scene.key === "here.cat" || this.phase === "new") {
      if (!this.hall) return;
      this.hall = null;
      this.metAtDoor = false;
      this.goal = this.scene;
      this.outing = this.calm = 0;
      return;
    }
    if (waiting) this.metAtDoor = true;
    const key = `hall.${kind}`;
    if (this.hall?.key === key) return;
    if (kind === "rub") {
      const at = this.inFront(who);
      if (at) this.hall = { key, spot: at.spot, pose: "stand", action: "rub" };
      return;
    }
    const at = this.world.catNav.nearestOpen(HALL) ?? HALL;
    this.hall = { key, spot: { x: at[0], y: 0, z: at[1], facing: turnTo({ x: at[0], z: at[1] }, DOOR), pose: "stand", approach: at }, pose: "sit", action: "watch" };
  }
  /** Right where she is: a jump is finished first, a walk ends at once. */
  private stayHere(next: CatGoal): void {
    this.goal = next;
    switch (this.phase) {
      case "new": {
        const nest = this.world.resolve("nest.cat")?.spot;
        if (nest) next.spot = nest;
        next.pose ??= "loaf";
        return;
      }
      case "there": case "shift":
        this.phase = "there";
        break;
      case "walking":
        this.mover.stop();
        this.phase = "there";
        this.turn = this.mover.heading;
        this.char.setPose(next.pose ?? "sit");
        break;
      case "tunnel": {
        // out at the nearer end first
        const a = this.world.resolve("catTunnel.cat")?.spot;
        const b = this.world.resolve("catTunnelEnd.cat")?.spot;
        const end = a && b ? (Math.hypot(a.x - this.pos.x, a.z - this.pos.z) < Math.hypot(b.x - this.pos.x, b.z - this.pos.z) ? a : b) : next.spot;
        next.spot = { ...end, facing: turnTo(this.pos, end) };
        this.mover.start([[end.x, end.z]], 0.62, true);
        this.phase = "walking";
        this.at = next;
        return;
      }
      default: { // in the air
        const s = this.phase === "up" ? this.at!.spot : { ...this.at!.spot, x: this.land.x, y: this.land.y, z: this.land.z };
        next.spot = { ...s, facing: this.turn };
        this.at = next;
        return;
      }
    }
    next.spot = { ...next.spot, x: this.pos.x, y: this.pos.y, z: this.pos.z, facing: this.turn, approach: this.at?.spot.approach ?? next.spot.approach };
    if (next.pose && this.char.pose !== next.pose) this.char.setPose(next.pose);
    this.at = next;
  }
  private here(): WorldSpot {
    const { x, y, z } = this.pos;
    return { x, y, z, facing: this.turn, pose: "stand", approach: [x, z] };
  }

  /** The floor in front of whoever calls, or of one of the two when she comes by herself. */
  private inFront(p: PersonActor | null): { spot: WorldSpot } | null {
    if (!p || p.area !== "home" || p.phase === "new") return null;
    const lying = p.char.pose === "sleep" || p.char.pose === "side" || p.char.pose === "prone";
    if (lying) return null;
    const s = p.restSpot();
    // on the side she comes from when they stand, in front of the knees when they sit
    const dir = p.seated && p.char.pose !== "crouch" ? s.facing : turnTo(s, this.pos);
    const nav = this.world.catNav;
    let best: Point | null = null;
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const r = p.seated && p.char.pose !== "crouch" ? 0.78 : 0.66;
      const q: Point = [s.x + Math.sin(dir + off) * r, s.z + Math.cos(dir + off) * r];
      if (!nav.blocked(q[0], q[1])) { best = q; break; }
    }
    best ??= nav.nearestOpen([s.x + Math.sin(dir) * 0.8, s.z + Math.cos(dir) * 0.8]);
    if (!best) return null;
    this.calledFrom = { x: s.x, z: s.z };
    return { spot: { x: best[0], y: 0, z: best[1], facing: turnTo({ x: best[0], z: best[1] }, s), pose: "stand", approach: best } };
  }

  snap(): void {
    const g = (this.goal = this.scene);
    if (!g) return;
    this.at = g;
    this.linger = 0;
    this.mover.stop();
    this.char.setPose(this.poseFor(g), 0);
    this.char.setAction(g.action && !UNDER_HAND.has(g.action) && g.action !== "wand" ? g.action : null);
    this.char.snap(g.spot.x, g.spot.y, g.spot.z, g.spot.facing);
    this.turn = this.mover.heading = g.spot.facing;
    this.phase = "there";
  }
  private poseFor(g: CatGoal): CatPose {
    if (g.pose) return g.pose;
    if (g.key === "here.cat") return g.spot.y > JUMP_FROM ? "loaf" : "sit";
    return CAT_POSE[g.key.slice(0, g.key.indexOf("."))] ?? "sit";
  }

  /** Asleep in her basket or on the bed for a while. */
  get dozing(): boolean {
    return this.phase === "there" && this.char.pose === "curl" && this.char.action === null && this.calm > 6;
  }
  /** After the feather, through the tunnel, at the post: worth a cheer. */
  get playful(): boolean {
    const a = this.char.action;
    return this.phase === "tunnel" || (this.phase === "there" && a !== null && !UNDER_HAND.has(a));
  }
  /** Is being stroked or brushed right now. */
  get purring(): boolean {
    return this.phase === "there" && (this.char.action === "pet" || this.char.action === "brush" || this.char.action === "knead" || this.char.action === "rub");
  }

  /** Up on a wide bed, or in a corner nobody gets into, and too far away for a hand: she comes a few steps closer. */
  reachOut(who: PersonActor): void {
    if (this.phase !== "there" || this.char.busy) return;
    const p = who.pos;
    if (this.pos.y < JUMP_FROM) {
      if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 0.84 || this.goal !== this.at) return;
      const front = this.inFront(who);
      if (front) this.goal = { ...this.at!, spot: front.spot, pose: null };
      return;
    }
    const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    if (d < 0.62) return;
    const k = (d - 0.5) / d;
    this.shiftTo.set(this.pos.x + (p.x - this.pos.x) * k, this.pos.y, this.pos.z + (p.z - this.pos.z) * k);
    this.char.setAction(null);
    this.char.setPose("stand", 0.3);
    this.phase = "shift";
  }

  /** May she do now what the scene has for her? */
  private allowed(a: CatAction | null, c: CatCompany): CatAction | null {
    if (!a) return c.petted ? "pet" : null;
    if (UNDER_HAND.has(a)) return c.petted ? a : null;
    if (a === "wand") return c.wand ? a : c.petted ? "pet" : null;
    if (a === "eat") return c.hungry ? null : a;
    return a;
  }

  update(dt: number, bodies: readonly Body[], c: CatCompany): void {
    const { char, mover } = this;
    if (this.phase === "new" || !this.goal) {
      char.update(dt, 0, this.turn);
      return;
    }
    if (this.linger > 0) {
      this.linger -= dt;
      if (this.linger <= 0) this.goal = this.scene;
    }
    if (this.hall) {
      this.goal = this.hall;
      this.linger = 0;
    } else {
      this.await(c);
      this.stroll(dt, c);
    }
    const g = this.goal!;
    switch (this.phase) {
      case "there":
        if (g.key !== this.at!.key || g.spot !== this.at!.spot) {
          char.setAction(null);
          if (this.pos.y > JUMP_FROM) {
            const s = this.at!.spot;
            const [x, z] = this.world.catNav.nearestOpen(s.approach) ?? s.approach;
            char.jumpTo(this.land.set(x, 0, z));
            this.turn = Math.atan2(x - this.pos.x, z - this.pos.z);
            this.phase = "down";
          } else this.route();
        } else if (g !== this.at) this.settle();
        else if (g.action === "tunnel") {
          this.phase = "tunnel";
          this.tunnelTo = 1;
          this.tunnelWait = 0.4;
          char.setAction("tunnel");
        } else {
          const a = this.allowed(g.action, c);
          if (a !== char.action) char.setAction(a);
        }
        break;
      case "down":
        if (!char.busy) {
          if (g === this.at) this.settle();
          else this.route();
        }
        break;
      case "walking":
        if (g.key !== this.at!.key || g.spot !== this.at!.spot) this.route();
        else if (mover.step(dt, bodies)) {
          if (g.spot.y > JUMP_FROM) {
            this.turn = Math.atan2(g.spot.x - this.pos.x, g.spot.z - this.pos.z);
            char.jumpTo(this.land.set(g.spot.x, g.spot.y, g.spot.z));
            this.phase = "up";
          } else this.settle();
        }
        break;
      case "up":
        if (!char.busy) this.settle();
        break;
      case "shift": {
        const dx = this.shiftTo.x - this.pos.x;
        const dz = this.shiftTo.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        const step = Math.min(d, 0.42 * dt);
        if (d > 0.02) {
          this.turn = Math.atan2(dx, dz);
          this.pos.x += (dx / d) * step;
          this.pos.z += (dz / d) * step;
        } else {
          this.phase = "there";
          this.at!.spot.x = this.pos.x;
          this.at!.spot.z = this.pos.z;
          char.setPose(this.poseFor(this.at!) === "curl" ? "loaf" : this.poseFor(this.at!));
        }
        break;
      }
      case "tunnel":
        this.runTunnel(dt, g);
        break;
    }
    if (this.phase === "walking") this.turn = mover.heading;
    // the feather is the only thing that counts
    else if (this.phase === "there" && char.action === "wand" && c.wand) this.turn = turnTo(this.pos, c.wand.pos);
    else if (this.phase === "there" && (this.at!.key === "catWait" || this.at!.key === "hall.watch")) this.turn = this.at!.spot.facing;
    if (!char.busy && this.phase !== "there" && this.phase !== "shift") this.pos.y += (0 - this.pos.y) * Math.min(1, dt * 12);
    mover.onFloor = this.pos.y < JUMP_FROM;
    this.watch(c);
    char.update(dt, this.phase === "walking" || this.phase === "tunnel" ? mover.speed : this.phase === "shift" ? 0.42 : 0, this.turn);
  }

  /** Looks up at whoever comes to her, else at somebody standing close by. */
  private watch(c: CatCompany): void {
    const { char } = this;
    let who: PersonActor | null = null;
    if (this.phase === "there") {
      if (c.coming && c.coming.pos.distanceToSquared(this.pos) < 30) {
        who = c.coming;
        // awake now
        if (char.pose === "curl" && who.pos.distanceToSquared(this.pos) < 4) char.setPose("loaf", 0.8);
      } else if (char.pose !== "curl") {
        let near = 4;
        for (const p of c.people) {
          const d = p.area === "home" ? p.pos.distanceToSquared(this.pos) : Infinity;
          if (d < near) { near = d; who = p; }
        }
      }
    }
    char.setLookAt(who ? who.char.headTop(at3) : null);
  }

  private waitAt: WorldSpot | null = null;
  /** The bowl is still empty: she sits beside it and watches it being filled. */
  private await(c: CatCompany): void {
    const s = this.scene!;
    if (s.action !== "eat" || this.outing) return;
    if (!c.hungry) {
      if (this.goal!.key === "catWait") this.goal = s;
      this.waitAt = null;
      return;
    }
    if (this.waitAt) return;
    const nav = this.world.catNav;
    let best: Point | null = null;
    let least = Infinity;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const q: Point = [s.spot.x + Math.sin(a) * 0.95, s.spot.z + Math.cos(a) * 0.95];
      if (nav.blocked(q[0], q[1])) continue;
      // out of the way of the two
      let cost = Math.hypot(q[0] - this.pos.x, q[1] - this.pos.z) * 0.3;
      for (const p of c.people) for (const o of p.places()) cost += Math.max(0, 0.7 - Math.hypot(o.x - q[0], o.z - q[1])) * 8;
      if (cost < least) { least = cost; best = q; }
    }
    if (!best) return;
    this.waitAt = { x: best[0], y: 0, z: best[1], facing: turnTo({ x: best[0], z: best[1] }, s.spot), pose: "stand", approach: best };
    this.goal = { key: "catWait", spot: this.waitAt, pose: "sit", action: "watch" };
  }

  /** A short walk of her own now and then, when nobody needs her at a certain place. */
  private stroll(dt: number, c: CatCompany): void {
    const s = this.scene!;
    if (this.phase !== "there" || this.linger > 0) return;
    if (s.action === "come" && c.caller && this.calledFrom && this.at === s) {
      // the one who called has gone on: she comes after them
      const r = c.caller.restSpot();
      if (Math.hypot(r.x - this.calledFrom.x, r.z - this.calledFrom.z) > 0.8) {
        const found = this.inFront(c.caller);
        if (found) this.goal = this.scene = { ...s, spot: found.spot };
      }
    }
    if (s.action !== null || s.key === "here.cat") return;
    this.calm += dt;
    if (this.outing === 0 && this.calm > this.nextOuting) {
      if (Math.random() < 0.4) {
        // she comes looking for them herself, rubbing round their legs, asking to play
        const near = c.people.filter((p) => p.area === "home" && p.phase === "there").sort((a, b) => a.pos.distanceToSquared(this.pos) - b.pos.distanceToSquared(this.pos))[0];
        const meet = near ? this.inFront(near) : null;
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
      this.outing = 1;
      this.nextOuting = 14 + Math.random() * 14;
      this.goal = { key: id, spot: found.spot, pose: null, action: habit && Math.random() < 0.7 ? habit : null };
    } else if (this.outing === 1 && this.calm > this.nextOuting) {
      this.calm = 0;
      this.outing = 0;
      this.nextOuting = 28 + Math.random() * 25;
      this.goal = s;
    }
  }

  private route(): void {
    if (!this.world.maySearch()) return;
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
    this.char.setAction(g.action === "come" ? "come" : null);
    this.mover.start(path, g.action === "come" || len > 4 ? Math.min(1.7, 1 + len * 0.04) : 0.55, true);
  }

  private settle(): void {
    const g = this.goal!;
    this.at = g;
    this.phase = "there";
    this.turn = g.spot.facing;
    this.char.setPose(this.poseFor(g));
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

