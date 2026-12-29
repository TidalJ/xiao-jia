/* The pool's fixed measurements. Every pool module reads them from here.
   Origin = centre of the place's floor, deck at y = 0, +Z = towards the camera and the entrance. */
export const PLACE = { w: 20, d: 16 } as const;
/** water surface; everything that floats or swims uses this level */ export const WATER_Y = -0.09;
/** pool rectangle (lanes + shallow bay) */ export const POOL = { x0: -6, x1: 6.4, z0: -3.3, z1: 3.7 } as const;
/** half round steps on the left end: centre, outer radius, tread depth, tread heights from the outside in */
export const STEPS = { x: -6, z: 0.2, r: 2.0, ring: 0.36, treads: [-0.2, -0.4, -0.6] } as const;
/** pool floor: shallow bay, slope, deep lanes */ export const FLOOR = { shallow: -0.78, deep: -1.2, slope0: -3.5, slope1: -1.6 } as const;
/** bench under water at the back of the shallow bay; whoever sits there faces the camera */
export const BENCH = { x0: -5.65, x1: -3.65, z0: -3.3, z1: -2.86, y: -0.38 } as const;
/** swimming lanes run along x, from the cross rope to the right wall; the last one (nearest the camera) is kept for 小團 and 小鼠 */
export const LANES = { x0: -3.3, x1: 6.4, w: 1.4, z: [-2.6, -1.2, 0.2, 1.6, 3.0] } as const;
/** Runs something that is built in steps to its end and hands over the result. */
export function finish<T>(g: Generator<unknown, T>): T { let r = g.next(); while (!r.done) r = g.next(); return r.value; }
