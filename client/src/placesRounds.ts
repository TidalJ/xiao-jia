import * as THREE from "three";
import { Mover, type Body } from "./mover";
import type { NavGrid } from "./nav";
import type { LimbTargets } from "./parts/characters/types";
import { goNow, setOver } from "./once";
import type { Effects } from "./parts/characters/types";
import type { Point } from "./plan";
import { visitorArea, visitors, type Deed, type Drive, type Mark, type Now, type RawPlace, type RoundsView, type Script, type Stop } from "./placesTypes";
import type { Who } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* Goes through the scripts of a place: walks somebody from station to  */
/* station, turns them, puts the hand on the thing and the eyes on the  */
/* person. The same for those who sit: one thing after the other.        */
/* Every script is done once. Then the hands are empty and they are free. */
/* ------------------------------------------------------------------ */

const TAU = Math.PI * 2;
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const PAIR: readonly Who[] = ["tuan", "shu"];
/** Not asked for this long (seconds): gone, start over next time. */
const FORGET = 5;
/** Put down at the end what is still in the hands (seconds). */
const LAY = 1.1;
/** Afterwards: a look at each other, then round the room, and again a look now and then (seconds). */
const GLANCE = 3;
const GLANCES = 17;
/** What was only there for the treatment or the exercise comes off with it. */
const OFF: Effects = { cupping: false, guasha: false, needles: false, foam: false, mask: false, sweat: false };
/** Eye height of somebody standing, and of somebody sitting. */
const EYES = 1.18;
const EYES_LOW = 0.92;

const A = new THREE.Vector3();
const B = new THREE.Vector3();
/** One of the two on the way through a script. */
class Walker {
  step = "";
  script: Script | null = null;
  /** Still at what comes before the script itself. */
  pre = false;
  /** Fetched what they need; now they walk to their seat by themselves. */
  sent = false;
  /** Station and deed. */
  i = 0;
  j = 0;
  t = 0;
  phase: "walk" | "turn" | "do" | "over" = "walk";
  /** How often they have been through the script, whether this time anything was done, and for how long they are at it. */
  laps = 0;
  did = false;
  busy = 0;
  /** In which go this began, and the step they had done when they were last asked. */
  go = -1;
  was = "";
  /** Something is still to be put down. */
  lay = false;
  worn: Effects | undefined = undefined;
  silent = 0;
  wait = 0;
  /** Seconds down on the knees, and seconds still needed to get up from there. */
  low = 0;
  rise = 0;
  /** Where the present walk ends, when the way was last looked at, how long they have stood still. */
  goal: Point = [0, 0];
  checked = 0;
  still = 0;
  facing = 0;
  readonly pos = new THREE.Vector3();
  readonly mover: Mover;
  readonly out: Drive = { x: 0, y: 0, z: 0, heading: 0, speed: 0, action: null };
  readonly now: Now = { action: null };
  readonly hand = new THREE.Vector3();
  readonly seen = new THREE.Vector3();
  readonly look = new THREE.Vector3();
  readonly grabs: LimbTargets = {};
  private readonly left = new Grip();
  private readonly right = new Grip();
  /** The points both hands hold on to just now. */
  hold(l: THREE.Vector3 | null, r: THREE.Vector3 | null): LimbTargets | undefined {
    this.grabs.handL = this.left.to(l);
    this.grabs.handR = this.right.to(r);
    return l || r ? this.grabs : undefined;
  }
  ease(dt: number): void {
    this.left.ease(dt);
    this.right.ease(dt);
  }
  constructor(readonly who: Who, nav: NavGrid) {
    this.mover = new Mover(this.pos, nav);
  }
  get stop(): Stop | undefined {
    return (this.pre ? this.script?.first : this.script?.stops)?.[this.i];
  }
  get deed(): Deed | undefined {
    return this.stop?.do[this.j];
  }
}

/** What one hand holds on to. When that is suddenly somewhere else, the hand glides over. */
class Grip {
  private readonly at = new THREE.Vector3();
  private readonly off = new THREE.Vector3();
  private readonly out = new THREE.Vector3();
  private on = false;
  to(p: THREE.Vector3 | null): THREE.Vector3 | undefined {
    if (!p) {
      this.on = false;
      this.off.set(0, 0, 0);
      return undefined;
    }
    const far = this.at.distanceTo(p);
    if (this.on && far > 0.08 && far < 1.5) this.off.add(this.at).sub(p);
    this.on = true;
    this.at.copy(p);
    return this.out.copy(p).add(this.off);
  }
  ease(dt: number): void {
    this.off.multiplyScalar(Math.exp(-dt * 8));
  }
}

/** Which way they face just now, for somebody who comes back to a spot where everything is done. */
const visitorsHeading = (w: Walker, here: boolean): number => (here ? w.out.heading : w.facing);

/** This much room between two people who pass each other. */
const ROOM = 0.46;
/** How near the straight way from a to b comes to somebody. */
function aside(a: Point, b: Point, m: { x: number; z: number }): number {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const k = Math.max(0, Math.min(1, ((m.x - a[0]) * dx + (m.z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * k - m.x, a[1] + dz * k - m.z);
}

/** Somebody the two walk around: only where they are counts. */
export class Post implements Body {
  speed = 0;
  heading = 0;
  onFloor = true;
  readonly toCorner = 0;
  readonly moving = false;
  giveWay = 0;
  constructor(public pos: THREE.Vector3) {}
}

/** Somebody to touch or to talk to has to be there; the other people come in one after the other. */
const met = (d: Deed): boolean => (typeof d.hand !== "function" || !!d.hand()) && (d.action !== "talk" && d.action !== "wave" || typeof d.look !== "function" || !!d.look());

export class Rounds implements RoundsView {
  place?: string;
  onRest?: (step: string) => void;
  private readonly walkers: Record<Who, Walker>;
  private readonly posts: Record<Who, Post>;
  constructor(
    private readonly raw: RawPlace, private readonly nav: NavGrid, private readonly ox: number, private readonly oz: number,
    private readonly scripts: Record<string, Script>, private readonly others: (() => readonly Body[]) | undefined,
    private readonly floorAt: ((x: number, z: number) => number) | undefined,
  ) {
    this.walkers = { tuan: new Walker("tuan", nav), shu: new Walker("shu", nav) };
    this.posts = { tuan: new Post(visitors[0]), shu: new Post(visitors[1]) };
  }

  here(who: Who): boolean {
    const i = PAIR.indexOf(who);
    if (this.place && visitorArea[i] !== "home") return visitorArea[i] === this.place;
    const v = visitors[i]!; // at home, or nobody says where: by the ground they stand on
    const [x1, z1, x2, z2] = this.nav.bounds;
    return v.x > x1 - 1 && v.x < x2 + 1 && v.z > z1 - 1 && v.z < z2 + 1;
  }
  doing(who: Who): { step: string; id: string; t: number; first: boolean } | null {
    const w = this.walkers[who];
    const d = w.deed;
    if (!w.script || w.sent || w.phase !== "do" || !d || w.silent > 0.4) return null;
    return { step: w.step, id: d.id ?? "", t: w.t, first: w.pre };
  }
  done(who: Who): boolean {
    const w = this.walkers[who];
    return w.phase === "over" && !!w.script && w.silent < 0.4;
  }
  path(from: Point, to: Point): Point[] {
    const way = this.nav.findPath([from[0] + this.ox, from[1] + this.oz], [to[0] + this.ox, to[1] + this.oz]) ?? [];
    return [...way.map(([x, z]): Point => [x - this.ox, z - this.oz]), to];
  }
  by(id: string): Who | null {
    for (const who of PAIR) if (this.doing(who)?.id === id) return who;
    return null;
  }

  /** On their feet: where to be, and what to do there. Null when nothing is scripted for that spot, or they have not got there yet. */
  drive(who: Who, step: string | undefined, there: boolean): Drive | null {
    const w = this.walkers[who];
    const script = step === undefined ? undefined : this.scripts[`${step}.${who}`];
    if (!script) return null;
    const walks = !!script.stops[0]?.at;
    const fresh = w.step !== step || !w.script;
    // it is done already, and nobody asked for it again: only back to the spot
    if (fresh && !there && this.spent(w, step!)) return null;
    // asked for once more
    const again = !fresh && w.phase === "over" && w.go !== goNow();
    if (fresh || again) {
      if (again || there ? !walks : !(script.first || (walks && this.here(who)))) return null;
      // still in the water: they come out by the steps first
      const v = visitors[PAIR.indexOf(who)]!;
      if (!there && (v.y < -0.12 || (this.floorAt?.(v.x, v.z) ?? 0) < -0.12)) return null;
      this.enter(w, step!, script, !again && (!there || !!w.script));
    } else if (w.silent > 0.3 && !w.sent) this.resume(w);
    w.silent = 0;
    if (w.sent) return null;
    if (!w.pre && !walks) return null;
    const { out, pos } = w;
    out.x = pos.x;
    out.y = this.floorAt?.(pos.x, pos.z) ?? 0;
    out.z = pos.z;
    out.speed = w.phase === "walk" ? w.mover.speed : 0;
    out.heading = w.phase === "walk" ? w.mover.heading : w.facing;
    out.there = !w.pre && w.phase !== "walk";
    this.show(w, out);
    out.pose = w.phase === "do" ? w.deed?.pose ?? "stand" : "stand";
    return out;
  }
  /** Sitting, lying or standing at one spot. */
  now(who: Who, step: string): Now | null {
    const script = this.scripts[`${step}.${who}`];
    if (!script || script.stops[0]?.at) return null;
    const w = this.walkers[who];
    if (w.step !== step || !w.script || (w.phase === "over" && w.go !== goNow())) this.enter(w, step, script, false);
    else if (w.pre || w.sent) {
      w.pre = w.sent = false;
      w.i = -1;
      this.next(w);
    }
    w.silent = 0;
    this.show(w, w.now);
    return w.now;
  }

  /** Has been through it in this go, and was only away for a moment. */
  private spent(w: Walker, step: string): boolean {
    return w.was === step && w.go === goNow();
  }
  private enter(w: Walker, step: string, script: Script, pre: boolean): void {
    const spent = this.spent(w, step);
    w.laps = w.busy = 0;
    w.did = w.lay = false;
    w.worn = undefined;
    w.go = goNow();
    w.was = "";
    w.step = step;
    w.script = script;
    w.pre = pre && !!script.first;
    w.sent = false;
    // put there at once: they have already fetched what they need
    let held: Now["carry"] = null;
    if (!w.pre) for (const s of script.first ?? []) for (const d of s.do) if (d.carry !== undefined) held = d.carry;
    w.now.carry = w.out.carry = held;
    this.reset(w);
    w.i = -1;
    if (spent) {
      w.pre = false;
      w.now.carry = w.out.carry = null;
      w.facing = w.out.heading = visitorsHeading(w, this.here(w.who));
      this.finish(w);
      return;
    }
    setOver(w.who, null);
    this.next(w);
  }
  /** They were somewhere else for a moment: back to the same station. */
  private resume(w: Walker): void {
    this.reset(w);
    if (w.phase === "over" || !w.stop?.at) return;
    w.i--;
    this.next(w);
  }
  private reset(w: Walker): void {
    const v = visitors[PAIR.indexOf(w.who)]!;
    w.pos.set(v.x, 0, v.z);
    w.mover.stop();
  }
  /** On to the next station that counts just now. */
  private next(w: Walker): void {
    const script = w.script!;
    for (let n = 0; ; n++) {
      const list = w.pre ? script.first! : script.stops;
      w.i++;
      if (w.i >= list.length) {
        if (w.pre) {
          w.pre = false;
          w.i = -1;
          if (!script.stops[0]?.at) {
            w.sent = true;
            return;
          }
          continue;
        }
        if (w.did) w.laps++;
        w.did = false;
        if (w.laps && !this.goesOn(w)) return this.finish(w);
        w.i = script.loop ?? 0;
      }
      const s = list[w.i]!;
      w.j = (s.when?.() ?? true) ? this.usable(s, 0) : -1;
      if (w.j >= 0) break;
      if (n > 40) {
        w.j = 0;
        break;
      }
    }
    w.t = 0;
    const s = w.stop!;
    if (!s.at) {
      w.phase = "do";
      this.pick(w);
      return;
    }
    const spot = typeof s.at === "string" ? this.raw.spots[s.at] : undefined;
    if (typeof s.at === "string" && !spot) throw new Error(`no spot ${s.at}`);
    const x = this.ox + (spot ? spot.at[0] : (s.at as Point)[0]);
    const z = this.oz + (spot ? spot.at[2] : (s.at as Point)[1]);
    w.facing = s.facing ?? spot?.facing ?? 0;
    if (Math.hypot(x - w.pos.x, z - w.pos.z) < 0.06) {
      this.turn(w);
      return;
    }
    w.phase = "walk";
    w.mover.heading = w.out.heading;
    w.goal = [x, z];
    this.route(w);
  }
  /** Through once, but still needed: it is to last longer, or the other one works on somebody who sits or lies there. */
  private goesOn(w: Walker): boolean {
    if (w.busy < (w.script!.lasts ?? 0)) return true;
    if (w.script!.stops[0]?.at) return false;
    const m = this.walkers[w.who === "tuan" ? "shu" : "tuan"];
    return m.step === w.step && !!m.script && !m.sent && m.silent < 0.5 && m.phase !== "over" && (!m.laps || m.busy < (m.script.lasts ?? 0)) && this.here(m.who);
  }
  /** It is over: what is in the hands is put down, and they are free. */
  private finish(w: Walker): void {
    w.mover.stop();
    w.phase = "over";
    w.t = 0;
    w.low = 0;
    w.lay = !!w.now.carry && w.now.carry !== "bag"; // the shopping goes home with them
    if (w.worn) w.worn = { ...w.worn, ...OFF };
    w.was = w.step;
    if (this.place) setOver(w.who, `${this.place}/${w.step}`);
    const mate = this.walkers[w.who === "tuan" ? "shu" : "tuan"];
    if (!this.here(mate.who) || mate.step !== w.step || mate.phase === "over") this.onRest?.(w.step);
  }
  private route(w: Walker): void {
    const [x, z] = w.goal;
    const { path, exact } = this.around(w, this.nav.findPath([w.pos.x, w.pos.z], [x, z]) ?? []);
    // closer to the thing than the grid allows: the last half step is free
    const end = path[path.length - 1];
    const free = !end || Math.hypot(end[0] - x, end[1] - z) > 0.02;
    if (free) path.push([x, z]);
    w.mover.start(path, w.script!.pace ?? 1.15, free, exact);
    w.checked = 0;
  }
  /** Where the other one stands still, and nobody is just passing by. */
  private stands(w: Walker): THREE.Vector3 | null {
    const mate = w.who === "tuan" ? "shu" : "tuan";
    const m = this.walkers[mate];
    if (!this.here(mate) || (m.script && !m.sent && m.silent < 0.3 && m.phase === "walk")) return null;
    const v = visitors[PAIR.indexOf(mate)]!;
    return m.still > 0.3 ? v : null;
  }
  /** Does the way lead through somebody who stands there? */
  private through(w: Walker, path: readonly Point[]): number {
    const m = this.stands(w);
    if (!m || Math.hypot(m.x - w.goal[0], m.z - w.goal[1]) < ROOM ) return -1;
    const room = Math.min(ROOM, Math.hypot(m.x - w.pos.x, m.z - w.pos.z) - 0.03); // already next to them: only no nearer
    let [ax, az] = [w.pos.x, w.pos.z];
    for (const [i, [bx, bz]] of path.entries()) {
      if (aside([ax, az], [bx, bz], m) < room) return i;
      ax = bx;
      az = bz;
    }
    return -1;
  }
  /** Goes round whoever stands in the way instead of brushing past. The first `exact` corners are not to be cut. */
  private around(w: Walker, path: Point[]): { path: Point[]; exact: number } {
    const i = this.through(w, path);
    if (i < 0) return { path, exact: 0 };
    const m = this.stands(w)!;
    const from: Point = i ? path[i - 1]! : [w.pos.x, w.pos.z];
    // from point to point on a circle round them, whichever side is open
    const nodes: Point[] = [from, path[i]!];
    for (let k = 0; k < 12; k++) {
      const p: Point = [m.x + Math.sin((k / 6) * Math.PI) * 0.6, m.z + Math.cos((k / 6) * Math.PI) * 0.6];
      if (!this.nav.blocked(p[0], p[1])) nodes.push(p);
    }
    const room = Math.min(ROOM, Math.hypot(m.x - from[0], m.z - from[1]) - 0.03);
    const cost = nodes.map((_, n) => (n ? Infinity : 0));
    const via = nodes.map(() => -1);
    const open = new Set(nodes.keys());
    while (open.size) {
      let a = -1;
      for (const n of open) if (a < 0 || cost[n]! < cost[a]!) a = n;
      open.delete(a);
      if (a === 1 || cost[a] === Infinity) break;
      for (const b of open) {
        const c = cost[a]! + Math.hypot(nodes[a]![0] - nodes[b]![0], nodes[a]![1] - nodes[b]![1]);
        if (c < cost[b]! && aside(nodes[a]!, nodes[b]!, m) >= room && this.nav.clear(nodes[a]!, nodes[b]!)) {
          cost[b] = c;
          via[b] = a;
        }
      }
    }
    if (cost[1] === Infinity) return { path, exact: 0 };
    const round: Point[] = [];
    for (let n = 1; n > 0; n = via[n]!) round.unshift(nodes[n]!);
    return { path: [...path.slice(0, i), ...round, ...path.slice(i + 1)], exact: i + round.length - 1 };
  }
  private usable(s: Stop, from: number): number {
    for (let j = from; j < s.do.length; j++) if ((s.do[j]!.when?.() ?? true) && met(s.do[j]!)) return j;
    return -1;
  }
  private turn(w: Walker): void {
    w.phase = "turn";
    w.wait = 0.12 + Math.abs(wrap(w.facing - w.out.heading)) * 0.22;
    w.t = 0;
    this.aim(w);
  }
  /** The next deed has begun: carry what it says, turn where it says. */
  private pick(w: Walker): void {
    const d = w.deed;
    if (d?.carry !== undefined) w.now.carry = w.out.carry = d.carry;
    this.aim(w);
  }
  private aim(w: Walker): void {
    const d = w.deed;
    const s = w.stop;
    if (!d || !s?.at) return;
    if (d.facing === "mate") {
      const v = visitors[1 - PAIR.indexOf(w.who)]!;
      if (this.here(w.who === "tuan" ? "shu" : "tuan")) w.facing = Math.atan2(v.x - w.pos.x, v.z - w.pos.z);
    } else w.facing = d.facing ?? s.facing ?? (typeof s.at === "string" ? this.raw.spots[s.at]!.facing : 0);
  }

  private mark(m: Mark | undefined, out: THREE.Vector3): THREE.Vector3 | null {
    if (!m) return null;
    if (typeof m === "function") {
      const p = m();
      return p && out.copy(p);
    }
    return out.set(this.ox + m[0], m[1], this.oz + m[2]);
  }
  private show(w: Walker, out: Now): void {
    if (w.phase === "over") return this.free(w, out);
    const d = w.phase === "walk" ? undefined : w.deed;
    // first down on the knees, then the hands
    const busy = w.phase === "do" && !(d?.pose === "crouch" && w.low < 0.5);
    out.action = busy ? d?.action ?? null : null;
    out.hand = busy ? this.mark(d?.hand, w.hand) : null;
    out.targets = busy && d?.grab ? w.hold(this.mark(d.grab.l, A), this.mark(d.grab.r, B)) : w.hold(null, null);
    out.drink = d?.drink;
    out.intensity = d?.intensity;
    out.effects = d?.effects;
    if (d?.effects !== undefined) w.worn = d.effects ?? undefined;
    out.face = d?.face;
    out.look = undefined;
    if (d?.look === "mate") {
      const other = w.who === "tuan" ? "shu" : "tuan";
      const v = visitors[PAIR.indexOf(other)]!;
      out.look = this.here(other) ? w.look.set(v.x, v.y + (this.walkers[other].out.pose === "crouch" ? EYES_LOW : EYES), v.z) : null;
    } else if (d?.look) out.look = this.mark(d.look, w.look);
    else if (out.hand) out.look = w.look.copy(out.hand);
  }

  /** Done: nothing in hand, a look at the other one now and then. */
  private free(w: Walker, out: Now): void {
    if (w.lay && w.t > LAY) {
      w.lay = false;
      w.now.carry = w.out.carry = null;
    }
    out.action = w.lay ? "putDown" : null;
    out.hand = null;
    out.targets = w.hold(null, null);
    out.drink = out.intensity = undefined;
    out.effects = w.worn;
    out.face = undefined;
    const other = w.who === "tuan" ? "shu" : "tuan";
    const v = visitors[PAIR.indexOf(other)]!;
    out.look = !w.lay && (w.t - LAY + GLANCES * 4) % GLANCES < GLANCE && this.here(other) && v.distanceTo(visitors[PAIR.indexOf(w.who)]!) < 4 ? w.look.set(v.x, v.y + EYES, v.z) : null;
  }

  private readonly bodies: Body[] = [];
  update(dt: number): void {
    for (const [i, who] of PAIR.entries()) {
      const w = this.walkers[who];
      const v = visitors[i]!;
      w.still = Math.hypot(v.x - w.seen.x, v.z - w.seen.z) > 0.004 ? 0 : w.still + dt;
      w.seen.copy(v);
    }
    for (const who of PAIR) {
      const w = this.walkers[who];
      if (!w.script) continue;
      w.silent += dt;
      w.ease(dt);
      if (w.silent > FORGET) {
        w.script = null;
        w.step = "";
        continue;
      }
      if (w.sent || w.silent > 0.3) continue;
      if (!w.pre) w.busy += dt;
      if (w.phase === "over") {
        w.t += dt;
        continue;
      }
      if (w.phase === "walk") {
        if (w.low > 0) w.rise = 0.45;
        w.low = 0;
        if (w.rise > 0) {
          w.rise -= dt;
          continue;
        }
        const mate = who === "tuan" ? "shu" : "tuan";
        const list = this.bodies;
        list.length = 0;
        for (const b of this.others?.() ?? []) list.push(b);
        if (this.here(mate)) {
          const m = this.walkers[mate];
          this.posts[mate].pos = visitors[PAIR.indexOf(mate)]!;
          list.push(m.script && !m.sent && m.stop?.at ? m.mover : this.posts[mate]);
        }
        // somebody has come to a stop on the way since
        w.checked += dt;
        if (w.checked > 0.5) {
          w.checked = 0;
          const m = this.stands(w);
          if (m && m.distanceTo(w.pos) < 2.5 && this.through(w, this.nav.findPath([w.pos.x, w.pos.z], w.goal) ?? []) >= 0) this.route(w);
        }
        if (w.mover.step(dt, list)) {
          w.out.heading = w.mover.heading;
          this.turn(w);
        }
        continue;
      }
      w.t += dt;
      w.low = w.phase === "do" && w.deed?.pose === "crouch" ? w.low + dt : 0;
      if (w.phase === "turn") {
        if (w.t < w.wait) continue;
        w.phase = "do";
        w.t = 0;
        this.pick(w);
        continue;
      }
      const d = w.deed!;
      if (!w.pre) w.did = true;
      // held out an arm or listened as long as it was needed
      const enough = !w.pre && w.laps > 0 && !w.script!.lasts && !this.goesOn(w);
      if (w.t < d.seconds && !(w.t > 0.4 && d.until?.()) && !(enough && w.t > 1.2 && d.seconds - w.t > 2)) continue;
      if (enough) {
        this.finish(w);
        continue;
      }
      const j = this.usable(w.stop!, w.j + 1);
      if (j < 0) this.next(w);
      else {
        w.j = j;
        w.t = 0;
        this.pick(w);
      }
    }
  }
}
