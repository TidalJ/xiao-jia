/* Who is near whom. libie puts herself in here, so that a stroking hand finds her fur wherever she stands, sits or lies. */
import type { Object3D, Vector3 } from "three";

export interface Furry {
  root: Object3D;
  /** world point on top of the fur: -0.6 crown of the head, 0 neck, 0.5 middle of the back, 1 rump */
  along(u: number, out: Vector3): Vector3;
  /** she feels the hand: where along her body, and from whom (world point) */
  touch(u: number, from: Vector3): void;
}
export const furry = new Set<Furry>();
