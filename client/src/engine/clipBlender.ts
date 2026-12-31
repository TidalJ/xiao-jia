/* ------------------------------------------------------------------ */
/* Character AnimationClip Blender & Organic Micro-Motion Layer:       */
/* 1) Retargets standard Mixamo / GLTF AnimationClips onto Rig bones   */
/*    and crossfades them with THREE.AnimationMixer.                   */
/* 2) Adds subtle procedural breathing, weight-shift, and head follow- */
/*    through micro-motion when characters stand/sit idle so they feel */
/*    alive instead of robotic.                                        */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import type { Joint, Rig } from "../parts/characters/skeleton";
import { getExpressiveClips, type ExpressiveClipId } from "./mocapLibrary";

export type { ExpressiveClipId };

const MIXAMO_TO_JOINT: Record<string, Joint> = {
  mixamorigHips: "hips",
  mixamorigSpine: "spine",
  mixamorigSpine1: "spine",
  mixamorigSpine2: "chest",
  mixamorigNeck: "neck",
  mixamorigHead: "head",
  mixamorigLeftArm: "armL",
  mixamorigLeftForeArm: "foreL",
  mixamorigLeftHand: "handL",
  mixamorigRightArm: "armR",
  mixamorigRightForeArm: "foreR",
  mixamorigRightHand: "handR",
  mixamorigLeftUpLeg: "legL",
  mixamorigLeftLeg: "shinL",
  mixamorigLeftFoot: "footL",
  mixamorigLeftToeBase: "toeL",
  mixamorigRightUpLeg: "legR",
  mixamorigRightLeg: "shinR",
  mixamorigRightFoot: "footR",
  mixamorigRightToeBase: "toeR",
};

/** Retargets track bone names in a Mixamo/GLTF clip to our 28-bone skeleton. */
export function retargetMixamoClip(clip: THREE.AnimationClip): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const track of clip.tracks) {
    const dot = track.name.indexOf(".");
    if (dot < 0) continue;
    const raw = track.name.slice(0, dot).replace(/^.*:/, "");
    const prop = track.name.slice(dot + 1);
    const mapped = MIXAMO_TO_JOINT[raw];
    if (!mapped || prop !== "quaternion") continue;
    const cloned = track.clone();
    cloned.name = `${mapped}.${prop}`;
    tracks.push(cloned);
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/** Optional AnimationMixer clip controller with organic micro-motion layer. */
export class CharacterClipLayer {
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private active: THREE.AnimationAction | null = null;
  private activeName: string | null = null;
  private oneShotLeft = 0;
  private wasBusy = false;
  private wasPose = "stand";
  private idleSince = 0;

  constructor(private readonly rig: Rig) {
    this.mixer = new THREE.AnimationMixer(rig.bones.hips);
    for (const [name, clip] of Object.entries(getExpressiveClips())) {
      this.actions.set(name, this.mixer.clipAction(clip));
    }
  }

  registerClip(name: string, clip: THREE.AnimationClip): void {
    const adapted = retargetMixamoClip(clip);
    if (!adapted.tracks.length) return;
    this.actions.set(name, this.mixer.clipAction(adapted));
  }

  play(name: string | null, fadeSec = 0.28): void {
    if (name === this.activeName) return;
    const next = name ? (this.actions.get(name) ?? null) : null;
    if (this.active && next) {
      next.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      this.active.crossFadeTo(next, fadeSec, false);
    } else if (next) {
      next.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(fadeSec).play();
    } else if (this.active) {
      this.active.fadeOut(fadeSec);
    }
    this.active = next;
    this.activeName = next ? name : null;
    this.oneShotLeft = 0;
  }

  /** Plays an expressive gesture clip once and smoothly returns to procedural pose. */
  playOneShot(name: ExpressiveClipId, fadeSec = 0.16): void {
    const action = this.actions.get(name);
    if (!action) return;
    if (this.active && this.active !== action) this.active.fadeOut(fadeSec);
    action.reset().setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = false;
    action.fadeIn(fadeSec).play();
    this.active = action;
    this.activeName = name;
    this.oneShotLeft = action.getClip().duration;
  }

  /** Steps active mocap clip (if any) and layers natural breathing & weight shift. */
  apply(dt: number, t: number, speed: number, pose: string, busy: boolean): void {
    if (dt > 0.001 && !this.active) {
      if (this.wasBusy && !busy && pose === "stand") {
        this.playOneShot(this.wasPose === "sleep" || this.wasPose === "sit" ? "stretch" : "cheer");
      } else if (!busy && speed < 0.05 && pose === "stand") {
        this.idleSince += dt;
        if (this.idleSince > 14) {
          this.idleSince = 0;
          this.playOneShot(Math.floor(t) % 2 === 0 ? "stretch" : "warmWave");
        }
      } else {
        this.idleSince = 0;
      }
      this.wasBusy = busy;
      this.wasPose = pose;
    }
    if (this.active) {
      this.mixer.update(dt);
      if (this.oneShotLeft > 0) {
        this.oneShotLeft -= dt;
        if (this.oneShotLeft <= 0) {
          this.active.stop();
          this.active = null;
          this.activeName = null;
        }
      }
    }
    // Keep deterministic pose snapshots (dt <= 0.001) and lying/sleep untouched
    if (dt <= 0.001 || pose === "sleep" || pose === "side" || pose === "prone") return;
    const b = this.rig.bones;
    const still = !busy && speed < 0.05;
    const breath = Math.sin(t * 1.65);
    b.chest.rotation.x += breath * (still ? 0.016 : 0.008);
    if (still && (pose === "stand" || pose === "sit" || pose === "lounge")) {
      const sway = Math.sin(t * 0.72);
      b.spine.rotation.z += sway * 0.018;
      b.neck.rotation.z -= sway * 0.012;
      b.head.rotation.z += Math.sin(t * 0.51 + 1.2) * 0.022;
      b.armL.rotation.z += breath * 0.012;
      b.armR.rotation.z -= breath * 0.012;
    }
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.rig.bones.hips);
    this.actions.clear();
    this.active = null;
  }
}
