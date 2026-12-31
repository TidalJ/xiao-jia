/* ------------------------------------------------------------------ */
/* Expressive 6-Clip Skeletal Motion Library (THREE.AnimationClip):    */
/* Compiles multi-joint quaternion keyframe tracks directly onto the   */
/* 28-bone skeleton (warmWave, happySpin, stretch, cheer, dance,       */
/* heartHug) so characters perform natural human-like gestures with    */
/* smooth AnimationMixer crossfades.                                   */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import type { Joint } from "../parts/characters/skeleton";

export type ExpressiveClipId = "warmWave" | "happySpin" | "stretch" | "cheer" | "dance" | "heartHug";

type KeyPose = Partial<Record<Joint, [number, number, number]>>;

function buildClip(name: ExpressiveClipId, times: readonly number[], poses: readonly KeyPose[]): THREE.AnimationClip {
  const joints = new Set<Joint>();
  for (const p of poses) for (const k of Object.keys(p) as Joint[]) joints.add(k);

  const tracks: THREE.QuaternionKeyframeTrack[] = [];
  const e = new THREE.Euler(0, 0, 0, "YXZ");
  const q = new THREE.Quaternion();

  for (const j of joints) {
    const vals: number[] = [];
    for (const p of poses) {
      const rot = p[j] ?? [0, 0, 0];
      e.set(rot[0], rot[1], rot[2], "YXZ");
      q.setFromEuler(e);
      vals.push(q.x, q.y, q.z, q.w);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${j}.quaternion`, [...times], vals));
  }
  return new THREE.AnimationClip(name, times[times.length - 1]!, tracks);
}

function makeGentleClips(): Pick<Record<ExpressiveClipId, THREE.AnimationClip>, "warmWave" | "stretch" | "heartHug"> {
  return {
    warmWave: buildClip("warmWave", [0, 0.28, 0.52, 0.78, 1.04, 1.38], [
      { spine: [0, 0, 0], head: [0, 0, 0], armR: [0, 0, -0.35], foreR: [-0.2, 0, 0] },
      { spine: [0, 0.06, -0.06], head: [-0.04, 0.08, -0.1], armR: [-0.25, 0.1, -2.55], foreR: [-0.65, 0, 0.2] },
      { spine: [0, 0.08, -0.08], head: [-0.05, 0.1, -0.14], armR: [-0.25, 0.1, -2.3], foreR: [-0.4, 0, -0.25] },
      { spine: [0, 0.06, -0.05], head: [-0.04, 0.06, -0.08], armR: [-0.25, 0.1, -2.6], foreR: [-0.7, 0, 0.25] },
      { spine: [0, 0.04, -0.04], head: [-0.02, 0.04, -0.05], armR: [-0.2, 0.05, -2.25], foreR: [-0.4, 0, -0.15] },
      { spine: [0, 0, 0], head: [0, 0, 0], armR: [0, 0, -0.35], foreR: [-0.2, 0, 0] },
    ]),
    stretch: buildClip("stretch", [0, 0.45, 1.05, 1.55, 2.0], [
      { spine: [0, 0, 0], chest: [0, 0, 0], armL: [0, 0, 0.35], armR: [0, 0, -0.35] },
      { spine: [-0.08, 0, 0], chest: [-0.14, 0, 0], head: [-0.12, 0, 0], armL: [-0.2, 0, 2.7], armR: [-0.2, 0, -2.7] },
      { spine: [-0.12, 0.08, 0.07], chest: [-0.18, 0.06, 0.08], head: [-0.15, 0, 0.08], armL: [-0.25, 0, 2.85], armR: [-0.25, 0, -2.65] },
      { spine: [-0.06, -0.06, -0.05], chest: [-0.1, -0.05, -0.05], armL: [-0.15, 0, 2.45], armR: [-0.15, 0, -2.65] },
      { spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0.35], armR: [0, 0, -0.35] },
    ]),
    heartHug: buildClip("heartHug", [0, 0.35, 0.9, 1.35], [
      { chest: [0, 0, 0], armL: [0, 0, 0.35], armR: [0, 0, -0.35] },
      { chest: [0.08, 0, 0.05], head: [0.06, 0.08, 0.1], armL: [-0.85, 0.35, 0.45], armR: [-0.85, -0.35, -0.45], foreL: [-1.15, 0, 0], foreR: [-1.15, 0, 0] },
      { chest: [0.1, 0, -0.04], head: [0.08, -0.06, -0.08], armL: [-0.9, 0.4, 0.4], armR: [-0.9, -0.4, -0.4], foreL: [-1.25, 0, 0], foreR: [-1.25, 0, 0] },
      { chest: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0.35], armR: [0, 0, -0.35], foreL: [-0.25, 0, 0], foreR: [-0.25, 0, 0] },
    ]),
  };
}

function makeJoyClips(): Pick<Record<ExpressiveClipId, THREE.AnimationClip>, "cheer" | "happySpin" | "dance"> {
  return {
    cheer: buildClip("cheer", [0, 0.22, 0.45, 0.68, 0.92, 1.25], [
      { chest: [0.05, 0, 0], armL: [0, 0, 0.4], armR: [0, 0, -0.4], foreL: [-0.3, 0, 0], foreR: [-0.3, 0, 0] },
      { chest: [-0.12, 0, 0.05], head: [-0.12, 0, 0.06], armL: [-0.2, 0, 2.65], armR: [-0.2, 0, -2.65], foreL: [-0.45, 0, 0], foreR: [-0.45, 0, 0] },
      { chest: [-0.04, 0, -0.05], head: [-0.06, 0, -0.06], armL: [-0.15, 0, 2.2], armR: [-0.15, 0, -2.2], foreL: [-0.75, 0, 0], foreR: [-0.75, 0, 0] },
      { chest: [-0.14, 0, 0.05], head: [-0.14, 0, 0.06], armL: [-0.2, 0, 2.75], armR: [-0.2, 0, -2.75], foreL: [-0.35, 0, 0], foreR: [-0.35, 0, 0] },
      { chest: [-0.05, 0, 0], head: [-0.06, 0, 0], armL: [-0.15, 0, 2.3], armR: [-0.15, 0, -2.3], foreL: [-0.6, 0, 0], foreR: [-0.6, 0, 0] },
      { chest: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0.4], armR: [0, 0, -0.4], foreL: [-0.3, 0, 0], foreR: [-0.3, 0, 0] },
    ]),
    happySpin: buildClip("happySpin", [0, 0.35, 0.7, 1.05, 1.4], [
      { hips: [0, 0, 0], armL: [0, 0, 0.45], armR: [0, 0, -0.45] },
      { hips: [0, Math.PI * 0.5, 0.06], chest: [-0.08, 0.12, 0], armL: [-0.15, 0, 1.65], armR: [-0.15, 0, -1.65] },
      { hips: [0, Math.PI, -0.05], chest: [-0.1, 0, 0], armL: [-0.2, 0, 2.1], armR: [-0.2, 0, -2.1] },
      { hips: [0, Math.PI * 1.5, 0.05], chest: [-0.06, -0.1, 0], armL: [-0.15, 0, 1.5], armR: [-0.15, 0, -1.5] },
      { hips: [0, Math.PI * 2, 0], chest: [0, 0, 0], armL: [0, 0, 0.45], armR: [0, 0, -0.45] },
    ]),
    dance: buildClip("dance", [0, 0.4, 0.8, 1.2, 1.6], [
      { spine: [0, 0.1, 0.09], chest: [0, -0.08, 0.07], head: [0, 0, -0.08], armL: [-0.4, 0, 0.9], armR: [-0.1, 0, -0.6], foreL: [-0.9, 0, 0], foreR: [-0.7, 0, 0] },
      { spine: [0.05, 0, 0], chest: [0.04, 0, 0], head: [0.04, 0, 0], armL: [-0.25, 0, 0.7], armR: [-0.25, 0, -0.7], foreL: [-0.8, 0, 0], foreR: [-0.8, 0, 0] },
      { spine: [0, -0.1, -0.09], chest: [0, 0.08, -0.07], head: [0, 0, 0.08], armL: [-0.1, 0, 0.6], armR: [-0.4, 0, -0.9], foreL: [-0.7, 0, 0], foreR: [-0.9, 0, 0] },
      { spine: [0.05, 0, 0], chest: [0.04, 0, 0], head: [0.04, 0, 0], armL: [-0.25, 0, 0.7], armR: [-0.25, 0, -0.7], foreL: [-0.8, 0, 0], foreR: [-0.8, 0, 0] },
      { spine: [0, 0.1, 0.09], chest: [0, -0.08, 0.07], head: [0, 0, -0.08], armL: [-0.4, 0, 0.9], armR: [-0.1, 0, -0.6], foreL: [-0.9, 0, 0], foreR: [-0.7, 0, 0] },
    ]),
  };
}

let cachedClips: Record<ExpressiveClipId, THREE.AnimationClip> | null = null;

/** Returns the cached 6-clip expressive skeletal animation library. */
export function getExpressiveClips(): Record<ExpressiveClipId, THREE.AnimationClip> {
  if (!cachedClips) cachedClips = { ...makeGentleClips(), ...makeJoyClips() };
  return cachedClips;
}
