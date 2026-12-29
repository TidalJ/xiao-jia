import type { Bricks, SignLook, TownPaint } from "./mesh";
import type { Entry } from "./plan";

/** What the outside of a place gets to build with. */
export interface Site {
  /** In the place's own axes: floor at y = 0, street towards +z. */
  b: Bricks;
  entry: Entry;
  /** Hinged leaf: everything put into `b` between this call and `done()` turns around (x, z). `turn` = angle when open (radians, + = counter-clockwise
      from above). */
  hinge(x: number, z: number, turn: number): void;
  /** The same for a leaf that slides by dx. */
  slide(dx: number): void;
  done(): void;
  /** Writes on the shared picture and puts the face of a sign: w by h, middle at x, y, z; ry 0 = towards the street. */
  sign(text: string, w: number, h: number, at: readonly [number, number, number], look: SignLook, ry?: number): void;
  /** A lamp that throws a round light on the ground in the evening. */
  light(x: number, z: number, r?: number): void;
  /** Something on the ground outside the house that is in the way: middle and size. */
  solid(x: number, z: number, w: number, d: number): void;
  paint: TownPaint;
}
export type Outside = (s: Site) => void;
