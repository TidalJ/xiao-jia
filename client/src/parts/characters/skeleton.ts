/* One jointed skeleton per person. All joints rest without rotation: arms and legs point down local -Y,
   the resting body stands with its arms 38 degrees out (see REST). Character's right side is -X.
   Elbows bend with rotation.x < 0 (forearm to the front), knees with rotation.x > 0 (shin to the back). */
import * as THREE from "three";
import { ramp, type Skin, type V3 } from "./sdf";

export interface Dims {
  /** joint heights */ hip: number; knee: number; ankle: number; waist: number; chest: number; neck: number; head: number;
  /** half distances */ hipX: number; shoulderX: number; shoulderY: number;
  upper: number; fore: number; hand: number;
  /** thickness of the bottom below the hip joint when sitting */ seat: number;
}
export const DIMS: Record<"tuan" | "shu", Dims> = {
  tuan: { hip: 0.585, knee: 0.325, ankle: 0.07, waist: 0.68, chest: 0.79, neck: 0.945, head: 1.145, hipX: 0.075, shoulderX: 0.158, shoulderY: 0.885, upper: 0.195, fore: 0.175, hand: 0.05, seat: 0.085 },
  shu: { hip: 0.585, knee: 0.325, ankle: 0.07, waist: 0.685, chest: 0.79, neck: 0.94, head: 1.14, hipX: 0.07, shoulderX: 0.142, shoulderY: 0.88, upper: 0.19, fore: 0.17, hand: 0.046, seat: 0.08 },
};
/** arms rest this far out while the skin is modelled */
export const REST = 0.66;

export const JOINTS = [
  "hips", "hipsD", "spine", "spineD", "chest", "chestD", "neck", "head",
  "armL", "foreL", "handL", "fing1L", "fing2L", "thumbL", "armR", "foreR", "handR", "fing1R", "fing2R", "thumbR",
  "legL", "shinL", "footL", "toeL", "legR", "shinR", "footR", "toeR",
] as const;
export type Joint = (typeof JOINTS)[number];
export const J = Object.fromEntries(JOINTS.map((n, i) => [n, i])) as Record<Joint, number>;

export interface Rig { bones: Record<Joint, THREE.Bone>; list: THREE.Bone[]; skeleton: THREE.Skeleton; dims: Dims }

export function makeRig(d: Dims): Rig {
  const bones = {} as Record<Joint, THREE.Bone>;
  const add = (n: Joint, parent: Joint | null, p: V3) => {
    const b = new THREE.Bone(); b.name = n; b.position.set(...p); bones[n] = b;
    if (parent) bones[parent].add(b);
  };
  add("hips", null, [0, d.hip, 0]); add("hipsD", "hips", [0, 0, 0]);
  add("spine", "hips", [0, d.waist - d.hip, 0]); add("spineD", "spine", [0, 0, 0]);
  add("chest", "spine", [0, d.chest - d.waist, 0]); add("chestD", "chest", [0, 0, 0]);
  add("neck", "chest", [0, d.neck - d.chest, 0]);
  add("head", "neck", [0, d.head - d.neck, 0]);
  for (const [s, sx] of [["L", 1], ["R", -1]] as const) {
    add(`arm${s}`, "chest", [sx * d.shoulderX, d.shoulderY - d.chest, 0]);
    add(`fore${s}`, `arm${s}`, [0, -d.upper, 0]);
    add(`hand${s}`, `fore${s}`, [0, -d.fore, 0]);
    add(`fing1${s}`, `hand${s}`, [0, -d.hand * 1.25, 0]);
    add(`fing2${s}`, `fing1${s}`, [0, -d.hand * 0.62, 0]);
    add(`thumb${s}`, `hand${s}`, [0, -d.hand * 0.5, d.hand * 0.55]);
    add(`leg${s}`, "hips", [sx * d.hipX, 0, 0]);
    add(`shin${s}`, `leg${s}`, [0, d.knee - d.hip, 0]);
    add(`foot${s}`, `shin${s}`, [0, d.ankle - d.knee, 0]);
    add(`toe${s}`, `foot${s}`, [0, -d.ankle + 0.025, 0.075]);
    bones[`arm${s}`].rotation.z = sx * REST;
  }
  const list = JOINTS.map((n) => bones[n]);
  bones.hips.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list); // inverse matrices from the resting pose
  return { bones, list, skeleton, dims: d };
}

/* ---- which joint moves which point of the skin ---- */
const sgn = (x: number) => (x >= 0 ? "L" : "R");
/** points of the resting arm, side +1 left / -1 right; t along the arm from the shoulder, a = [x, z] offsets */
export function armPoint(d: Dims, side: 1 | -1, t: number, x = 0, z = 0): V3 {
  const s = Math.sin(REST), c = Math.cos(REST);
  return [side * (d.shoulderX + t * s + x * c), d.shoulderY - t * c + x * s, z];
}
/** matrix from hand space (fingers -Y, thumb +Z, palm towards the body) to the resting body */
export function handMatrix(d: Dims, side: 1 | -1, at = d.upper + d.fore): THREE.Matrix4 {
  const p = armPoint(d, side, at);
  return new THREE.Matrix4().makeRotationZ(side * REST).setPosition(...p);
}
export const armT = (d: Dims, x: number, y: number) => (Math.abs(x) - d.shoulderX) * Math.sin(REST) - (y - d.shoulderY) * Math.cos(REST);
export const armOff = (d: Dims, x: number, y: number, z: number) => {
  const u = (Math.abs(x) - d.shoulderX) * Math.cos(REST) + (y - d.shoulderY) * Math.sin(REST);
  return Math.hypot(u, z);
};
/** torso, sleeves, arms: everything above the hips that is not head or hand detail */
export const skinTop = (d: Dims): Skin => (x, y, z) => {
  const s = sgn(x), t = armT(d, x, y), off = armOff(d, x, y, z);
  // the arm takes over just outside the shoulder, but never the flank under the armpit
  let a = ramp(-0.05, 0.05, t + (Math.abs(x) - d.shoulderX) * 0.5) * (1 - ramp(0.062, 0.1, off));
  if (Math.abs(x) < d.shoulderX * 0.55) a = 0;
  const e = ramp(d.upper - 0.045, d.upper + 0.045, t), h = ramp(d.upper + d.fore - 0.03, d.upper + d.fore + 0.02, t);
  const up = ramp(d.waist + 0.0, d.chest + 0.03, y), low = 1 - ramp(d.hip - 0.02, d.waist + 0.01, y), mid = Math.max(0, 1 - up - low);
  const nk = ramp(d.neck - 0.035, d.neck + 0.03, y) * (1 - ramp(0.06, 0.11, Math.hypot(x, z))), b = 1 - a;
  // hem below the hip joint follows the thighs so that it folds when sitting
  const th = (1 - ramp(d.hip - 0.09, d.hip - 0.005, y)) * 0.8, l = ramp(-0.03, 0.03, x);
  return [
    [J.chestD, b * up * (1 - nk)], [J.neck, b * nk], [J.spineD, b * mid], [J.hipsD, b * low * (1 - th)], [J.legL, b * low * th * l], [J.legR, b * low * th * (1 - l)],
    [J[`arm${s}`], a * (1 - e)], [J[`fore${s}`], a * e * (1 - h)], [J[`hand${s}`], a * e * h],
  ];
};
/** trousers, legs, shoes */
export const skinLeg = (d: Dims): Skin => (x, y, z) => {
  const l = ramp(-0.028, 0.028, x), leg = 1 - ramp(d.hip - 0.055, d.hip + 0.045, y + Math.max(0, z) * 0.35), w = 1 - ramp(d.waist - 0.05, d.waist + 0.05, y);
  const k = 1 - ramp(d.knee - 0.05, d.knee + 0.05, y), f = 1 - ramp(d.ankle - 0.012, d.ankle + 0.03, y), toe = f * ramp(0.055, 0.1, z);
  const side = (s: "L" | "R", q: number): [number, number][] => [[J[`leg${s}`], q * leg * (1 - k)], [J[`shin${s}`], q * leg * k * (1 - f)], [J[`foot${s}`], q * leg * f * (1 - toe)], [J[`toe${s}`], q * leg * toe]];
  return [[J.hipsD, (1 - leg) * w], [J.spineD, (1 - leg) * (1 - w)], ...side("L", l), ...side("R", 1 - l)];
};
export const rigid = (j: Joint): Skin => { const r: [number, number][] = [[J[j], 1]]; return () => r; };
/** hand modelled in hand space, then placed: weights by distance along the fingers */
export const skinHand = (d: Dims, side: 1 | -1): Skin => {
  const s = side > 0 ? "L" : "R", inv = handMatrix(d, side).invert(), v = new THREE.Vector3(), h = d.hand;
  return (x, y, z) => {
    v.set(x, y, z).applyMatrix4(inv);
    const f = ramp(h * 0.95, h * 1.45, -v.y), g = ramp(h * 1.7, h * 2.05, -v.y);
    const th = ramp(h * 0.5, h * 0.85, v.z) * ramp(h * 0.35, h * 0.7, -v.y) * (1 - ramp(h * 1.55, h * 1.8, -v.y) * (v.z < h * 0.8 ? 1 : 0));
    const w = 1 - ramp(-0.02, 0.02, -v.y);
    return [[J[`fore${s}`], w], [J[`thumb${s}`], (1 - w) * th], [J[`hand${s}`], (1 - w) * (1 - th) * (1 - f)], [J[`fing1${s}`], (1 - w) * (1 - th) * f * (1 - g)], [J[`fing2${s}`], (1 - w) * (1 - th) * f * g]];
  };
};
