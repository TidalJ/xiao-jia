/* Shared shapes for the park. `Place` follows shared/RULES.md; the extra fields are what makes the rides move with their riders. */
import * as THREE from "three";
import type { Anchor } from "../shared/kit";

/** Where a moving seat is right now. The rider's origin (hips for "sit", feet for "stand") goes here, +Z is where they look. */
export type Mounts = Record<string, THREE.Object3D>;

export interface Place {
  group: THREE.Group;
  size: [number, number];
  /** solid floor areas: centre x, centre z, width, depth */
  obstacles: [number, number, number, number][];
  spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[];
  update?: (t: number, night: boolean) => void;
  /** spot name -> live seat. Copy its world position and rotation onto the character every frame while it uses that spot. */
  mounts: Mounts;
  /** turn a ride on or off: "swing-l" | "swing-r" (each seat by itself) | "seesaw" (level, ready to get on) | "rock" (it goes up and down) | "slide" | "film" (starts on).
      They ease in and out by themselves. */
  setActive: (ride: string, on: boolean) => void;
}
/** Runs a stepwise builder to its end. */
export function atOnce<T>(g: Generator<unknown, T>): T { for (;;) { const s = g.next(); if (s.done) return s.value; } }
/** Put a named empty where a rider goes. */
export function mount(parent: THREE.Object3D, at: [number, number, number], ry = 0): THREE.Object3D {
  const o = new THREE.Object3D();
  o.position.set(...at); o.rotation.y = ry; parent.add(o);
  return o;
}
