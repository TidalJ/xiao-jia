import * as THREE from "three";
import { roomRects, type Clearing, type ClearView, type Seen } from "./clearing";
import { roomAt } from "./plan";

/* ------------------------------------------------------------------ */
/* From where to look at people who have just settled somewhere: their */
/* faces towards the viewer, neither in front of the other, as little  */
/* as possible in the way. Tried out for a ring of directions around   */
/* them; the best one wins, and one close to the present view is       */
/* preferred.                                                          */
/* ------------------------------------------------------------------ */

export interface Subject {
  x: number;
  z: number;
  head: number;
  /** Direction of the face, radians, 0 = +z. */
  facing: number;
  /** Lying down: the face looks up, so the side matters little. */
  lying: boolean;
  /** Busy with the inside or the front of something (a washing machine, a mirror): over the shoulder it can be seen. */
  into?: boolean;
}
export interface Lens { dist: number; pitchDeg: number; fov: number; aspect: number }

const DEG = Math.PI / 180;
const turned = (deg: number) => ((deg + 180) % 360 + 360) % 360 - 180;
/** Straight lines between points of a small table. */
const curve = (table: readonly (readonly [number, number])[], v: number): number => {
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i]!;
    const [x0, y0] = table[i - 1]!;
    if (v <= x1) return y0 + ((v - x0) / (x1 - x0)) * (y1 - y0);
  }
  return table[table.length - 1]![1];
};
/** What it costs to look at someone this many degrees off their nose. */
const FACE = [[0, 0.12], [20, 0], [48, 0], [75, 0.45], [95, 1.1], [130, 2.6], [180, 3.2]] as const;
/** The same for someone lying down, from the feet round to the head: over the feet the face is hidden behind the chest. */
const LYING = [[0, 1.1], [40, 0.8], [80, 0.1], [140, 0], [180, 0.35]] as const;
/** The same for someone looking into something: from in front its back would be all there is to see. */
const INTO = [[0, 3], [60, 1.7], [95, 0.25], [115, 0], [140, 0.1], [180, 0.9]] as const;
const kitchen = (r: string | null) => (r === "hall" ? "kitchen" : r);

export function bestYaw(
  people: readonly Subject[], target: THREE.Vector3, lens: Lens, now: number, clearing: Clearing | null,
  o: { home: boolean; seen: readonly Seen[]; prefer?: number; using: readonly { x: number; z: number }[]; small?: { x: number; z: number } | null },
): { yaw: number; cost: number; nowCost: number } {
  const cam = new THREE.Vector3();
  const here = o.home ? roomAt(target.x, target.z) : null;
  const room = o.home ? kitchen(roomAt(target.x, target.z)) : null;
  const half = lens.dist * Math.tan((lens.fov / 2) * DEG) * lens.aspect;
  const view: ClearView = { cam, target, whole: false, room: here, rects: roomRects(here), people: o.seen, users: o.seen, using: o.using };
  const flat = Math.cos(lens.pitchDeg * DEG) * lens.dist;
  const rate = (yaw: number): number => {
    const sx = Math.sin(yaw * DEG);
    const sz = Math.cos(yaw * DEG);
    cam.set(target.x + sx * flat, target.y + Math.sin(lens.pitchDeg * DEG) * lens.dist, target.z + sz * flat);
    let cost = 0;
    people.forEach((p, i) => {
      const off = Math.abs(turned(yaw - p.facing / DEG));
      cost += curve(p.into ? INTO : p.lying ? LYING : FACE, off) * (i ? 0.75 : 1);
      // too far out at the side of a narrow screen
      cost += Math.max(0, Math.abs((p.x - target.x) * sz - (p.z - target.z) * sx) + 0.42 - half) * 2;
    });
    const [a, b] = people;
    if (a && b) {
      const across = Math.abs((b.x - a.x) * sz - (b.z - a.z) * sx);
      const deep = Math.abs((b.x - a.x) * sx + (b.z - a.z) * sz);
      if (deep > 0.2) cost += Math.max(0, 1 - across / 0.52) * 1.7;
    }
    // libie between them: nobody's back in front of her
    if (o.small) for (const p of people) {
      const near = (p.x - o.small.x) * sx + (p.z - o.small.z) * sz;
      const beside = Math.abs((p.x - o.small.x) * sz - (p.z - o.small.z) * sx);
      if (near > 0.12) cost += Math.max(0, 1 - beside / 0.62) * 2.6;
      // bent over her, the head hides her from straight in front as well: a little to the side
      cost += Math.max(0, 1 - Math.abs(turned(yaw - p.facing / DEG)) / 45) * 0.9;
    }
    if (clearing) cost += clearing.cost(view, o.using) * 0.55;
    if (o.home) {
      // floor of the same room in the foreground reads better than the back of a wall
      for (const [d, w] of [[0.9, 0.55], [1.7, 0.4], [2.6, 0.3]] as const) {
        const r = kitchen(roomAt(target.x + sx * d, target.z + sz * d));
        if (r !== room) cost += r ? w : w * 0.8;
      }
    }
    if (o.prefer !== undefined) cost += Math.max(0, Math.abs(turned(yaw - o.prefer)) - 60) * 0.03;
    return cost + Math.abs(turned(yaw - now)) * 0.0022 + Math.abs(turned(yaw - 15)) * 0.0008;
  };
  const nowCost = rate(now);
  let yaw = now;
  let cost = nowCost - 0.25; // a turn has to be worth it
  for (let k = 0; k < 24; k++) {
    const c = rate(k * 15);
    if (c < cost) { cost = c; yaw = k * 15; }
  }
  return { yaw: turned(yaw), cost, nowCost };
}
