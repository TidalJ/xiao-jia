import * as THREE from "three";
import type { World } from "./actors";
import type { HomeItem } from "./furnish";
import type { VacuumPose } from "./homeState";
import type { VacuumRoom, VacuumState } from "./House3D";
import { Mover, pathLength, type Body } from "./mover";
import { HOME_ROOMS, fromOldPlan, type Point, type RoomId } from "./plan";

/* The robot vacuum: sweeps the free floor of a room in lanes, stops, goes where it is sent, drives home to its dock. */

const ROOM: Record<VacuumRoom, RoomId> = {
  master: "master", living: "livingRoom", kitchen: "kitchen", leisure: "leisure", guest: "guest", hall: "hall",
};
const LANE = 0.42;
const SPEED = 0.75;

export class Robot {
  readonly pose: VacuumPose = { x: 0, z: 0, heading: 0, running: false };
  readonly pos = new THREE.Vector3();
  private readonly mover: Mover;
  private state: VacuumState | null = null;
  private lanes: Point[] = [];
  private lane = 0;
  private home: { p: Point; heading: number };
  /** Where it is going, so the same order is not planned twice. */
  private goal = "";

  constructor(private readonly world: World, dock: HomeItem | undefined, robot: HomeItem | undefined) {
    const nav = world.robotNav;
    this.mover = new Mover(this.pos, nav, 0.42);
    const at = robot ?? dock;
    this.home = at ? { p: [at.x, at.z], heading: at.ry } : { p: nav.nearestOpen([5.4, 9]) ?? [5.4, 9], heading: 0 };
    this.place(this.home.p);
    this.mover.heading = this.home.heading;
  }

  private place(p: Point): void {
    this.pos.set(p[0], 0, p[1]);
  }

  set(v: VacuumState): void {
    const first = this.state === null;
    const same = this.state?.mode === v.mode && this.state.room === v.room && this.state.x === v.x && this.state.y === v.y;
    if (same) return;
    this.state = v;
    this.goal = "";
    if (v.mode === "cleaning") {
      this.lanes = this.lanesOf(ROOM[v.room] ?? "livingRoom");
      this.lane = 0;
      if (first) {
        // it has been at it for a while: start somewhere in the room, not at the dock
        this.lane = Math.floor(this.lanes.length * 0.3);
        const p = this.lanes[this.lane];
        if (p) this.place(p);
      }
    } else if (first && v.mode !== "docked") this.place(this.free(fromOldPlan(v.x, v.y)));
  }

  private free(p: Point): Point {
    return this.world.robotNav.nearestOpen(p) ?? p;
  }

  /** The remote drives straight on, and it stops at whatever is in the way instead of finding a way round. */
  private straight(to: Point): Point {
    const nav = this.world.robotNav;
    const from: Point = [this.pos.x, this.pos.z];
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (len > 2.5) return this.free(to); // the page was opened with it out there
    let last = from;
    for (let d = 0.08; d <= len; d += 0.08) {
      const p: Point = [from[0] + ((to[0] - from[0]) * d) / len, from[1] + ((to[1] - from[1]) * d) / len];
      if (nav.blocked(p[0], p[1])) break;
      last = p;
    }
    return last;
  }

  /** End points of every free stretch, row by row, back and forth. */
  private lanesOf(id: RoomId): Point[] {
    const nav = this.world.robotNav;
    const out: Point[] = [];
    for (const [x1, z1, x2, z2] of HOME_ROOMS.find((r) => r.id === id)!.rects) {
      let row = 0;
      for (let z = z1 + 0.32; z < z2 - 0.28; z += LANE, row++) {
        const runs: [number, number][] = [];
        let from: number | null = null;
        for (let x = x1 + 0.3; x <= x2 - 0.25; x += 0.1) {
          const open = !nav.blocked(x, z);
          if (open && from === null) from = x;
          if ((!open || x + 0.1 > x2 - 0.25) && from !== null) {
            if (x - from > 0.5) runs.push([from, open ? x : x - 0.1]);
            from = null;
          }
        }
        if (row % 2) runs.reverse();
        for (const [a, b] of runs) out.push(...((row % 2 ? [[b, z], [a, z]] : [[a, z], [b, z]]) as Point[]));
      }
    }
    return out;
  }

  private drive(key: string, to: Point): void {
    if (this.goal === key) return;
    this.goal = key;
    const nav = this.world.robotNav;
    const path = this.world.route(nav, [this.pos.x, this.pos.z], to) ?? [];
    if (key === "dock") path.push(to);
    this.mover.start(path, pathLength(this.pos, path) > 8 ? SPEED * 1.6 : SPEED, true);
  }

  update(dt: number, bodies: readonly Body[]): void {
    const v = this.state;
    const { mover } = this;
    let running = false;
    if (v?.mode === "cleaning" && this.lanes.length) {
      running = true;
      const n = this.lanes.length;
      this.drive(`lane${this.lane}`, this.lanes[this.lane % n]!);
      if (mover.step(dt, bodies)) this.lane++;
    } else if (v?.mode === "docked") {
      const far = Math.hypot(this.pos.x - this.home.p[0], this.pos.z - this.home.p[1]);
      if (far > 0.02) {
        running = true;
        this.drive("dock", this.home.p);
        if (mover.step(dt, bodies)) this.place(this.home.p);
      } else mover.heading = this.home.heading;
    } else if (v?.mode === "manual") {
      if (this.goal !== "go") this.drive("go", this.straight(fromOldPlan(v.x, v.y)));
      running = !mover.step(dt, bodies);
    } else mover.stop();
    // turns on the spot at the end of a lane instead of jumping round
    const turn = mover.heading - this.pose.heading;
    this.pose.heading += (turn - Math.PI * 2 * Math.round(turn / (Math.PI * 2))) * Math.min(1, dt * 7);
    this.pose.x = this.pos.x;
    this.pose.z = this.pos.z;
    this.pose.running = running;
  }

  /** At once where it is going (opening, still frame). */
  settle(): void {
    if (this.state?.mode === "docked") this.place(this.home.p);
    this.pose.x = this.pos.x;
    this.pose.z = this.pos.z;
    this.pose.heading = this.mover.heading;
  }
}
