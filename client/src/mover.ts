import * as THREE from "three";
import type { NavGrid } from "./nav";
import type { Point } from "./plan";

/* ------------------------------------------------------------------ */
/* Following a route on the floor: people, the cat and the robot        */
/* vacuum. Speeds up and slows down softly, rounds corners, steps aside */
/* for whoever comes the other way and never ends up inside a piece.    */
/* ------------------------------------------------------------------ */

/** Someone to keep clear of. */
export interface Body {
  readonly pos: THREE.Vector3;
  /** Floor speed right now. */
  speed: number;
  heading: number;
  /** False when they are elsewhere or up on furniture. */
  onFloor: boolean;
  /** Distance to the corner or door they are heading for: whoever is closer goes first. */
  readonly toCorner: number;
  /** On a route. */
  readonly moving: boolean;
  /** Seconds left of making room for someone. */
  giveWay: number;
  /** Needs that much less room than a person: libie. */
  slim?: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Two walkers keep this much between their middles. */
export const KEEP_APART = 0.5;
/** Blocked for this long: squeeze past each other. */
const PATIENCE = 1.5;
/** The one who goes first may come this close. */
const SQUEEZE = 0.38;
/** Ways to make room: straight back, then more and more to the side. */
const BACK = [0, 0.7, -0.7, 1.4, -1.4];
const HERE: Point = [0, 0];
/** Ways round somebody: as much as it takes, half of it, the other hand. */
const SWERVE = [1, 0.5, -1];
/** Twice the braking on the last steps (m/s²): they come to a halt, they don't stop dead. */
const EASE = 3;
const turnBy = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export const pathLength = (from: { x: number; z: number }, path: readonly Point[]): number => {
  let x = from.x;
  let z = from.z;
  let sum = 0;
  for (const p of path) {
    sum += Math.hypot(p[0] - x, p[1] - z);
    x = p[0];
    z = p[1];
  }
  return sum;
};

export class Mover implements Body {
  speed = 0;
  heading = 0;
  onFloor = true;
  path: Point[] = [];
  private i = 0;
  /** Length of the route after each corner. */
  private rest: number[] = [];
  private cruise = 1.3;
  /** The last stretch goes onto the piece itself (shower tray, scale), so the floor grid does not count there. */
  private freeEnd = false;
  /** So many stretches at the start and at the end lead through the water, where the floor grid does not count either. */
  private wetStart = 0;
  private wetEnd = 0;
  /** Corners that are reached through a door between two floors: no grid knows that stretch. */
  private gaps: readonly number[] = [];
  giveWay = 0;
  slim = 0;
  /** Where the body really looks: it does not run on while it is still turning. */
  faces: number | null = null;
  /** Not faster than this just now: a door that has yet to open. */
  brake = Infinity;
  private waited = 0;
  /** The way they were going on the last step. */
  private runX = 0;
  private runZ = 1;
  private stuck = 0;
  private aside = false;
  private replanIn = 0;

  constructor(readonly pos: THREE.Vector3, public nav: NavGrid, private readonly apart = KEEP_APART) {}

  /** Seconds they have been kept from going on by somebody in the way. */
  get held(): number {
    return this.waited;
  }
  get moving(): boolean {
    return this.i < this.path.length;
  }
  /** Distance still to go. */
  get left(): number {
    const p = this.path[this.i];
    return p ? Math.hypot(p[0] - this.pos.x, p[1] - this.pos.z) + (this.rest[this.i] ?? 0) : 0;
  }
  get toCorner(): number {
    const p = this.path[this.i];
    return p ? Math.hypot(p[0] - this.pos.x, p[1] - this.pos.z) : 0;
  }
  /** Direction of the way ahead; null when there is none. */
  aim(): number | null {
    const p = this.path[this.i];
    const dx = p ? p[0] - this.pos.x : 0;
    const dz = p ? p[1] - this.pos.z : 0;
    return Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : null;
  }
  /** True on the last stretch of a route that ends on a piece. */
  get onFreeEnd(): boolean {
    return this.freeEnd && this.i === this.path.length - 1;
  }

  /** The corner they are walking to. */
  get corner(): number {
    return this.i;
  }
  /** Distance still to go to a corner of the route; below 0 when it is behind them. */
  leftTo(k: number): number {
    return k < this.i ? -1 : this.left - (this.rest[k] ?? 0);
  }

  private get offGrid(): boolean {
    return this.gaps.includes(this.i) || this.i < this.wetStart || (this.wetEnd > 0 && this.i >= this.path.length - this.wetEnd);
  }

  start(path: Point[], cruise: number, freeEnd = false, wetStart = 0, wetEnd = 0, gaps: readonly number[] = []): void {
    this.path = path;
    this.gaps = gaps;
    this.wetStart = wetStart;
    this.wetEnd = wetEnd;
    this.i = 0;
    this.cruise = cruise;
    this.freeEnd = freeEnd;
    this.waited = 0;
    this.stuck = 0;
    this.aside = false;
    this.rest.length = path.length;
    let sum = 0;
    for (let k = path.length - 1; k >= 0; k--) {
      this.rest[k] = sum;
      if (k > 0) sum += Math.hypot(path[k]![0] - path[k - 1]![0], path[k]![1] - path[k - 1]![1]);
    }
  }
  stop(): void {
    this.path = [];
    this.i = 0;
    this.speed = 0;
  }

  /** The last steps in the old direction after a change of mind. False once standing. */
  coast(dt: number): boolean {
    this.speed -= 7 * dt;
    if (this.speed < 0.2) { this.speed = 0; return false; }
    return this.drift(dt);
  }
  /** On as before for one step. */
  drift(dt: number): boolean {
    const x = this.pos.x + this.runX * this.speed * dt;
    const z = this.pos.z + this.runZ * this.speed * dt;
    if (this.nav.blocked(x, z)) { this.speed = 0; return false; }
    this.pos.x = x;
    this.pos.z = z;
    return true;
  }

  /** One step along the route. Returns true when the end is reached. */
  step(dt: number, others: readonly Body[]): boolean {
    let wp = this.path[this.i];
    if (!wp) {
      this.speed = 0;
      return true;
    }
    const { pos } = this;
    const last = this.path.length - 1;
    let dx = wp[0] - pos.x;
    let dz = wp[1] - pos.z;
    let dist = Math.hypot(dx, dz);
    // on to the next stretch at the corner, or a little before it once the way on is clear
    while (this.i < last && (dist < Math.max(0.08, this.speed * dt * 1.2) || (dist < 0.4 && this.seesNext()))) {
      wp = this.path[++this.i]!;
      dx = wp[0] - pos.x;
      dz = wp[1] - pos.z;
      dist = Math.hypot(dx, dz);
    }
    const left = dist + (this.rest[this.i] ?? 0);
    let goalSpeed = Math.min(this.cruise, this.brake, 0.16 + Math.sqrt(EASE * left));
    if (this.faces !== null && dist > 0.05) {
      const off = Math.abs(turnBy(Math.atan2(dx, dz) - this.faces));
      if (off > 0.35) goalSpeed = Math.min(goalSpeed, Math.max(0.35, 1.5 - (off - 0.35) * 1.1));
    }
    this.speed += clamp((goalSpeed - this.speed) * Math.min(1, dt * (goalSpeed > this.speed ? 5 : 9)), -7 * dt, 6 * dt);
    const reach = this.speed * dt;
    if (this.i === last && dist <= Math.max(0.012, reach)) {
      pos.x = wp[0];
      pos.z = wp[1];
      this.stop();
      return true;
    }
    const wx = dx / (dist || 1);
    const wz = dz / (dist || 1);
    let ux = wx;
    let uz = wz;

    this.giveWay = Math.max(0, this.giveWay - dt);
    // someone in the way: both drift to the same hand, so they pass each other
    const tired = this.waited > PATIENCE ? (this.waited > 4 ? 0 : clamp(1 - (this.waited - PATIENCE), 0.5, 1)) : 1;
    let dodging = false;
    let swerve = 0;
    for (const o of others) {
      const d = this.ahead(o, wx, wz, left);
      if (d === null) continue;
      const apart = this.apart - (o.slim ?? 0);
      const ox = o.pos.x - pos.x;
      const oz = o.pos.z - pos.z;
      const front = ox * wx + oz * wz;
      const side = ox * -wz + oz * wx; // > 0: they are to our right (facing +z, right is -x)
      const need = apart + 0.08 - Math.abs(side);
      const theirs = o.speed * (Math.sin(o.heading) * wx + Math.cos(o.heading) * wz);
      if (o.speed > 0.2 && theirs > this.speed * 0.4) {
        // walking the same way: stay behind at their pace
        if (d < apart + 0.35) this.speed = Math.min(this.speed, Math.max(0.15, theirs * (d < apart + 0.1 ? 0.7 : 0.95)));
      } else swerve += (side > 0.04 ? -1 : 1) * clamp((need * (o.speed > 0.2 ? 1 : 1.6)) / Math.max(0.3, front - 0.35), 0, 1.7) * tired;
    }
    // round all of them at once: away from one is not into the next
    const step = this.speed * dt;
    if (swerve !== 0) {
      for (const k of SWERVE) {
        const vx = wx + -wz * swerve * k;
        const vz = wz + wx * swerve * k;
        const v = Math.hypot(vx, vz) || 1;
        if (this.nav.blocked(pos.x + (vx / v) * 0.18, pos.z + (vz / v) * 0.18, this.nav.radius - 0.03)) continue;
        if (this.inTheWay(others, vx / v, vz / v, wx, wz, step, left, tired)) continue;
        ux = vx / v;
        uz = vz / v;
        dodging = true;
        break;
      }
    }
    const o = this.inTheWay(others, ux, uz, wx, wz, step, left, tired);
    if (o) {
      // no room: one stands still, the other takes a step back out of the way
      this.waited += dt;
      this.speed = 0;
      this.heading = Math.atan2(dx, dz);
      if (!this.goesFirst(o)) {
        this.giveWay = 0.9;
        this.aside = true;
        const ox = o.pos.x - pos.x;
        const oz = o.pos.z - pos.z;
        const d = Math.hypot(ox, oz);
        for (const turn of BACK) {
          const cos = Math.cos(turn);
          const sin = Math.sin(turn);
          const bx = (-ox * cos - oz * sin) / (d || 1);
          const bz = (ox * sin - oz * cos) / (d || 1);
          if (this.nav.blocked(pos.x + bx * 0.12, pos.z + bz * 0.12, this.nav.radius - 0.03)) continue;
          pos.x += bx * 0.8 * dt;
          pos.z += bz * 0.8 * dt;
          break;
        }
      }
      return false;
    }
    if (!dodging) this.waited = Math.max(0, this.waited - dt * 0.6);
    this.aside ||= dodging;

    const go = this.speed * dt;
    let nx = pos.x + ux * go;
    let nz = pos.z + uz * go;
    if (this.aside && !this.offGrid && !(this.freeEnd && this.i >= last - 1)) {
      // off the planned line: straight for the corner if stepping aside is not possible, else along the piece
      const r = this.nav.radius - 0.05;
      if (this.nav.blocked(nx, nz, r) && !this.nav.blocked(pos.x, pos.z, r)) {
        const sx = pos.x + wx * go;
        const sz = pos.z + wz * go;
        if (!this.nav.blocked(sx, sz, r)) {
          nx = sx;
          nz = sz;
        } else if (!this.nav.blocked(sx, pos.z, r)) {
          nx = sx;
          nz = pos.z;
        } else if (!this.nav.blocked(pos.x, sz, r)) {
          nx = pos.x;
          nz = sz;
        } else {
          nx = pos.x;
          nz = pos.z;
        }
      }
      this.replanIn -= dt;
      if (!dodging && this.replanIn <= 0) {
        this.replanIn = 0.5;
        HERE[0] = pos.x;
        HERE[1] = pos.z;
        if (this.nav.clear(HERE, wp)) this.aside = false;
        else this.replan();
      }
    }
    const moved = Math.hypot(nx - pos.x, nz - pos.z);
    this.stuck = moved < go * 0.2 ? this.stuck + dt : 0;
    if (this.stuck > 0.5) {
      this.stuck = 0;
      this.replan();
    }
    pos.x = nx;
    pos.z = nz;
    this.runX = ux;
    this.runZ = uz;
    this.heading = Math.atan2(ux, uz);
    return false;
  }

  /** How far away somebody is who stands or comes in the way; null when they don't matter. */
  private ahead(o: Body, wx: number, wz: number, left: number): number | null {
    if (o === this || !o.onFloor) return null;
    const apart = this.apart - (o.slim ?? 0);
    const ox = o.pos.x - this.pos.x;
    const oz = o.pos.z - this.pos.z;
    const d = Math.hypot(ox, oz);
    if (d > 2.4 || d > left + apart || ox * wx + oz * wz < 0.05 || Math.abs(ox * -wz + oz * wx) >= apart + 0.08) return null;
    return d;
  }
  private goesFirst(o: Body): boolean {
    return !o.moving || o.giveWay > 0 || (this.giveWay <= 0 && this.toCorner < o.toCorner);
  }
  /** Whom one more step in this direction would run into. */
  private inTheWay(others: readonly Body[], ux: number, uz: number, wx: number, wz: number, step: number, left: number, tired: number): Body | null {
    for (const o of others) {
      const d = this.ahead(o, wx, wz, left);
      if (d === null) continue;
      const apart = this.apart - (o.slim ?? 0);
      const after = Math.hypot(this.pos.x + ux * step - o.pos.x, this.pos.z + uz * step - o.pos.z);
      if (after < (this.goesFirst(o) ? Math.min(SQUEEZE, apart) : apart) * tired && after < d) return o;
    }
    return null;
  }

  private seesNext(): boolean {
    const next = this.path[this.i + 1]!;
    if (this.offGrid || this.gaps.includes(this.i + 1) || (this.wetEnd > 0 && this.i + 1 >= this.path.length - this.wetEnd)) return false;
    if (this.freeEnd && this.i + 1 === this.path.length - 1) return false;
    HERE[0] = this.pos.x;
    HERE[1] = this.pos.z;
    return this.nav.clear(HERE, next);
  }

  /** Pushed off the route: find the way again from here, keeping the end. */
  private replan(): void {
    if (this.offGrid) return;
    if (this.gaps.length) {
      // other floors lie ahead: only back to the next corner, the rest stays as it is
      const way = this.nav.findPath([this.pos.x, this.pos.z], this.path[this.i]!);
      if (!way) return;
      const more = way.length - 1 - this.i;
      const { waited, freeEnd, cruise, gaps } = this;
      this.start([...way, ...this.path.slice(this.i + 1)], cruise, freeEnd, 0, 0, gaps.map((k) => k + more));
      this.waited = waited;
      return;
    }
    const end = this.path[this.path.length - 1]!;
    const wet = this.wetEnd ? this.path.slice(-this.wetEnd) : [];
    const floorEnd = this.freeEnd ? this.path[this.path.length - 2] : wet.length ? this.path[this.path.length - wet.length - 1] : end;
    if (!floorEnd) return;
    const path = this.nav.findPath([this.pos.x, this.pos.z], floorEnd);
    if (!path) return;
    if (this.freeEnd) path.push(end);
    path.push(...wet);
    const { waited, freeEnd, cruise } = this;
    this.start(path, cruise, freeEnd, 0, wet.length);
    this.waited = waited;
  }
}
