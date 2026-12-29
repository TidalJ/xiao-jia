import type { Point } from "./plan";
import type { WorldSpot } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* Places that move: beside libie wherever she is, in front of the      */
/* other one, before somebody who can be talked to.                    */
/* ------------------------------------------------------------------ */

const TAU = Math.PI * 2;
export const wrap = (a: number): number => a - TAU * Math.round(a / TAU);
export const turnTo = (from: { x: number; z: number }, to: { x: number; z: number }): number => Math.atan2(to.x - from.x, to.z - from.z);
/** Higher than this and libie is up on something. */
export const JUMP_FROM = 0.16;
/** Two people who do something together stand this far apart. */
export const ARM_LENGTH = 0.64;

export interface Spot3 { x: number; y: number; z: number; facing: number }
/** What the search needs to know about the floor. */
export interface Floor {
  /** Free, and somebody can really get there. */
  open(x: number, z: number): boolean;
  /** The same room, or one open space. */
  together(ax: number, az: number, bx: number, bz: number): boolean;
}

const standing = (x: number, z: number, facing: number, pose: WorldSpot["pose"] = "stand"): WorldSpot => ({ x, y: 0, z, facing, pose, approach: [x, z] });

/** Does the straight way from a to b lead through somebody at c? */
export function through(a: { x: number; z: number }, b: { x: number; z: number }, c: { x: number; z: number }, room = 0.42): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const k = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * k - c.x, a.z + dz * k - c.z) < room;
}

/** Free floor beside libie, facing her. `from`: who comes; `other`: the place the other one has taken. */
export function besideCat(floor: Floor, cat: Spot3, from: { x: number; z: number }, other: { x: number; z: number } | null): WorldSpot | null {
  const up = cat.y > JUMP_FROM;
  let best: Point | null = null;
  let least = Infinity;
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * TAU;
    const sx = Math.sin(a);
    const sz = Math.cos(a);
    const along = Math.abs(Math.cos(a - cat.facing));
    // she is longer than she is wide
    const least0 = up ? 0.3 : 0.45 + 0.13 * along;
    for (let r = least0; r < 1.5; r += 0.05) {
      const x = cat.x + sx * r;
      const z = cat.z + sz * r;
      if (!floor.open(x, z)) continue;
      if (!floor.together(x, z, cat.x, cat.z)) break;
      // near enough for the hand first, then the shorter way; behind her tail last, so that she can look at them
      let cost = Math.max(0, r - 0.5) * 5 + Math.hypot(x - from.x, z - from.z) * 0.22 + (Math.cos(a - cat.facing) < -0.6 ? 0.35 : 0);
      if (other) {
        const d = Math.hypot(x - other.x, z - other.z);
        cost += d < 0.62 ? 6 : d < 0.8 ? 0.5 : 0;
        // not behind the other one, nor on the far side of her
        if (d >= 0.62 && through(from, { x, z }, other)) cost += 0.9;
      }
      if (!up && through(from, { x, z }, cat, 0.3)) cost += 0.5;
      if (cost < least) { least = cost; best = [x, z]; }
      break;
    }
  }
  if (!best) return null;
  return standing(best[0], best[1], turnTo({ x: best[0], z: best[1] }, cat), up ? "stand" : "crouch");
}

/** In front of somebody, an arm's length away; to the side when there is no room. */
export function inFrontOf(floor: Floor, who: Spot3, from: { x: number; z: number }, near = ARM_LENGTH): WorldSpot | null {
  let best: Point | null = null;
  let least = Infinity;
  for (let k = 0; k < 24; k++) {
    const off = (k / 24) * TAU;
    const a = who.facing + off;
    for (let r = near; r < 1.5; r += 0.08) {
      const x = who.x + Math.sin(a) * r;
      const z = who.z + Math.cos(a) * r;
      if (!floor.open(x, z)) continue;
      if (!floor.together(x, z, who.x, who.z)) break;
      const cost = Math.max(0, r - near) * 4 + (1 - Math.cos(off)) * 0.7 + Math.hypot(x - from.x, z - from.z) * 0.12;
      if (cost < least) { least = cost; best = [x, z]; }
      break;
    }
  }
  return best && standing(best[0], best[1], turnTo({ x: best[0], z: best[1] }, who));
}

/** Somewhere on the way between the two, with room for both; [a's place, b's place]. */
export function meetHalfway(floor: Floor, a: { x: number; z: number }, path: readonly Point[]): [WorldSpot, WorldSpot] | null {
  const pts: Point[] = [[a.x, a.z], ...path];
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  const at = (s: number): { x: number; z: number; dx: number; dz: number } => {
    let left = Math.max(0, Math.min(total, s));
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i]![0] - pts[i - 1]![0];
      const dz = pts[i]![1] - pts[i - 1]![1];
      const len = Math.hypot(dx, dz);
      if (left <= len || i === pts.length - 1) return { x: pts[i - 1]![0] + (dx * left) / (len || 1), z: pts[i - 1]![1] + (dz * left) / (len || 1), dx: dx / (len || 1), dz: dz / (len || 1) };
      left -= len;
    }
    return { x: a.x, z: a.z, dx: 0, dz: 1 };
  };
  const h = ARM_LENGTH / 2;
  for (let off = 0; off <= total / 2 + 0.6; off += 0.2) {
    for (const sign of off ? [1, -1] : [1]) {
      const m = at(total / 2 + off * sign);
      for (const turn of [0, 0.8, -0.8, 1.57]) {
        const ux = m.dx * Math.cos(turn) + m.dz * Math.sin(turn);
        const uz = m.dz * Math.cos(turn) - m.dx * Math.sin(turn);
        const [ax, az, bx, bz] = [m.x - ux * h, m.z - uz * h, m.x + ux * h, m.z + uz * h];
        // not in a doorway: both in the same room, with some room around
        if (!floor.open(ax, az) || !floor.open(bx, bz) || !floor.together(m.x - ux * 0.8, m.z - uz * 0.8, m.x + ux * 0.8, m.z + uz * 0.8)) continue;
        return [standing(ax, az, Math.atan2(ux, uz)), standing(bx, bz, Math.atan2(-ux, -uz))];
      }
    }
  }
  return null;
}
