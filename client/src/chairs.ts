import * as THREE from "three";

/* Chairs that are pulled out before sitting and pushed back in after
   standing: dining chairs, the two desk chairs and 小團's office chair.
   A chair registers its movable group, where its seat is in that
   group's own space, and which way someone sitting on it faces there.
   World numbers are worked out live, so a place built at an origin
   offset still matches the spots people walk to. */

export interface ChairSeat {
  group: THREE.Object3D;
  /** Seat centre in the group's own space. */
  seatLocal: [number, number];
  /** Facing of someone sitting, in the group's own space. */
  facingLocal: number;
  /** Top of the backrest, where the hand takes hold. */
  backH: number;
  /** How far the chair slides back when pulled out. */
  pull: number;
  home: THREE.Vector3;
  /** Pull direction in the parent's space, worked out once placed. */
  localPull: THREE.Vector3 | null;
  k: number;
}

const chairs: ChairSeat[] = [];
const v = new THREE.Vector3();
const q = new THREE.Quaternion();

export function registerChair(group: THREE.Object3D, seatLocal: [number, number], facingLocal: number, backH: number, pull = 0.32): ChairSeat {
  const c: ChairSeat = { group, seatLocal, facingLocal, backH, pull, home: group.position.clone(), localPull: null, k: 0 };
  chairs.push(c);
  return c;
}

/** Seat centre and sitting facing in world numbers, chair at rest. */
export function chairWorld(c: ChairSeat): { x: number; z: number; facing: number } {
  c.group.updateWorldMatrix(true, false);
  v.set(c.seatLocal[0], 0, c.seatLocal[1]).applyMatrix4(c.group.matrixWorld);
  // undo the pull so the rest seat is reported while the chair is out
  const facing = c.facingLocal + yawOf(c.group);
  const back = c.k * c.pull;
  return { x: v.x + Math.sin(facing) * back, z: v.z + Math.cos(facing) * back, facing };
}

function yawOf(o: THREE.Object3D): number {
  o.getWorldQuaternion(q);
  const e = new THREE.Euler().setFromQuaternion(q, "YXZ");
  return e.y;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The pull-out chair for a seat spot, if that seat has one. */
export function chairAt(x: number, z: number, facing: number): ChairSeat | null {
  for (const c of chairs) {
    // a rebuilt home leaves stale registrations behind: only live chairs count
    let root: THREE.Object3D = c.group;
    while (root.parent) root = root.parent;
    if (root.type !== "Scene") continue;
    const w = chairWorld(c);
    if (Math.hypot(w.x - x, w.z - z) < 0.38 && Math.abs(wrap(w.facing - facing)) < 0.7) return c;
  }
  return null;
}

/** Slide the chair: k = 0 tucked in, k = 1 pulled out behind the seat. */
export function setChairPull(c: ChairSeat, k: number): void {
  c.k = k;
  if (!c.localPull) {
    const facing = c.facingLocal + yawOf(c.group);
    v.set(-Math.sin(facing), 0, -Math.cos(facing));
    if (c.group.parent) {
      c.group.parent.getWorldQuaternion(q).invert();
      v.applyQuaternion(q);
      v.y = 0;
      v.normalize();
    }
    c.localPull = v.clone();
  }
  c.group.position.copy(c.home).addScaledVector(c.localPull, k * c.pull);
}

export function resetChairs(): void {
  for (const c of chairs) if (c.k !== 0) setChairPull(c, 0);
}
