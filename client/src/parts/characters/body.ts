/* The bare body in its resting pose. Clothes are cut from the same shapes, a little thicker, so they always fit. */
import * as THREE from "three";
import { SKIN } from "./head";
import { armPoint, DIMS, handMatrix, skinHand, skinLeg, skinTop, type Dims } from "./skeleton";
import { blend, box, egg, limb, mesh, mirror, placed, strand, type Part, type Sdf, type V3 } from "./sdf";

export type Build = "tuan" | "shu";
/** what makes the two bodies differ, on top of DIMS */
const SHAPE = {
  tuan: { hipW: 0.128, belly: 0.13, bellyZ: 0.112, chestW: 0.138, chestZ: 0.104, sh: 0.05, thigh: 0.074, knee: 0.057, ankle: 0.043, arm: 0.041, elbow: 0.036, wrist: 0.029 },
  shu: { hipW: 0.124, belly: 0.108, bellyZ: 0.096, chestW: 0.121, chestZ: 0.092, sh: 0.042, thigh: 0.069, knee: 0.052, ankle: 0.039, arm: 0.036, elbow: 0.032, wrist: 0.026 },
} as const;
export const shapeOf = (k: Build) => SHAPE[k];

export function torsoSdf(k: Build): Sdf {
  const d = DIMS[k], s = SHAPE[k];
  return blend(0.075,
    egg([0, d.hip + 0.01, -0.004], [s.hipW, 0.088, 0.106]),
    egg([0, d.waist + 0.015, 0.008], [s.belly, 0.095, s.bellyZ]),
    egg([0, d.chest + 0.03, 0.0], [s.chestW, 0.098, s.chestZ]),
    limb([-d.shoulderX * 0.78, d.shoulderY - 0.004, -0.004], [d.shoulderX * 0.78, d.shoulderY - 0.004, -0.004], s.sh),
    limb([0, d.shoulderY, -0.006], [0, d.neck + 0.05, -0.004], 0.052, 0.047));
}
export function armSdf(k: Build): Sdf {
  const d = DIMS[k], s = SHAPE[k];
  return mirror(blend(0.02, limb(armPoint(d, 1, -0.01), armPoint(d, 1, d.upper), s.arm + 0.006, s.elbow), limb(armPoint(d, 1, d.upper), armPoint(d, 1, d.upper + d.fore + 0.012), s.elbow, s.wrist)));
}
/** legs without feet */
export function legSdf(k: Build): Sdf {
  const d = DIMS[k], s = SHAPE[k];
  return mirror(blend(0.03, limb([d.hipX, d.hip, 0], [d.hipX, d.knee, 0.004], s.thigh, s.knee), limb([d.hipX, d.knee, 0.004], [d.hipX, d.ankle, -0.006], s.knee, s.ankle), egg([d.hipX, d.knee - 0.085, -0.014], [s.knee * 0.98, 0.075, s.knee * 0.98])));
}
export const footSdf = (k: Build): Sdf => { const d = DIMS[k]; return mirror(blend(0.03, limb([d.hipX, 0.055, -0.03], [d.hipX, 0.034, 0.075], 0.036, 0.031), egg([d.hipX + 0.002, 0.03, 0.085], [0.042, 0.026, 0.045]), limb([d.hipX, 0.05, -0.02], [d.hipX, d.ankle + 0.03, -0.006], 0.036, SHAPE[k].ankle))); };
export function handSdf(d: Dims): Sdf {
  const h = d.hand, f = (z: number, l: number, r: number) => strand([[0, -h * 1.05, z * 0.9], [-0.001, -h * 1.5, z], [-0.003, -h * l, z * 0.96]], [r, r, r * 0.86], 4);
  return blend(0.012,
    box([0, -h * 0.68, -0.001], [0.0155, h * 0.62, h * 0.52], 0.0155),
    blend(0.004, f(-0.0195, 1.86, 0.0088), f(-0.0065, 2.08, 0.0096), f(0.0068, 2.12, 0.0096), f(0.02, 1.98, 0.0092)),
    strand([[0, -h * 0.35, h * 0.3], [-0.003, -h * 0.8, h * 0.74], [-0.006, -h * 1.28, h * 0.92]], [0.0125, 0.012, 0.0098], 4),
    limb([0, 0.02, 0], [0, -h * 0.3, 0], 0.0255, 0.021));
}
export function handParts(k: Build, tone = SKIN, cell = 0.0115): Part[] {
  const d = DIMS[k], base = handSdf(d);
  return ([1, -1] as const).map((s) => {
    // the left palm faces -X, the right one +X
    const m = handMatrix(d, s), sdf = placed(s > 0 ? base : (x, y, z) => base(-x, y, z), m), c = new THREE.Vector3(0, -d.hand, 0).applyMatrix4(m), r = d.hand * 1.55;
    return mesh({ sdf, from: [c.x - r, c.y - r, -0.06], to: [c.x + r, c.y + r, 0.07], cell, paint: tone, skin: skinHand(d, s), shade: 0.45 });
  });
}
/** bare body without head and hands */
export function skinParts(k: Build, tone = SKIN, cell = 0.03): Part[] {
  const d = DIMS[k], top = blend(0.03, torsoSdf(k), armSdf(k)), legs = blend(0.03, legSdf(k), footSdf(k)), all = blend(0.02, top, legs), X = 0.5;
  return [
    mesh({ sdf: top, from: [-X, d.hip - 0.12, -0.16], to: [X, d.neck + 0.1, 0.17], cell, paint: tone, skin: skinTop(d), occluder: all, shade: 0.4 }),
    mesh({ sdf: legs, from: [-0.2, -0.01, -0.13], to: [0.2, d.hip + 0.09, 0.17], cell, paint: tone, skin: skinLeg(d), occluder: all, shade: 0.4, hide: torsoSdf(k) }),
  ];
}
export type { V3 };

/** The pregnancy bump, unit-sized (scale it to the radii wanted).
    Not a sphere: widest just below its centre — the lower abdomen —
    and tapering smoothly upward so it melts into the chest with no
    seam or patch edge, and flattening at the back where it sits
    inside the torso. Only the front cap ever shows, like cloth
    stretched over a belly that lives in the lower abdomen. */
export function bellyGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 28, 22);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = (y + 1) / 2; // 0 at the bottom, 1 at the top
    // round and full, never a pointed cone: only a gentle taper so
    // the top melts into the chest and the front stays a smooth arc
    const width = 0.74 + 0.26 * Math.exp(-((t - 0.45) ** 2) / 0.3);
    pos.setXYZ(i, x * width, y, z * width * (z < 0 ? 0.6 : 1));
  }
  g.computeVertexNormals();
  return g;
}
