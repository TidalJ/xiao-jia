import * as THREE from "three";
import type { LimbTargets, PersonAction, Stroke } from "./parts/characters/types";
import type { Anchor } from "./parts/shared/kit";
import type { Who } from "./sceneTypes";

/* What the files about the places outside have in common. */

/** Where the two are, in world numbers: automatic doors open for them. The view puts their live positions in here. */
export const visitors: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(0, 0, -99), new THREE.Vector3(0, 0, -99)];

/** What a place is before it is moved to its corner of the world. All numbers in its own axes, entrance towards +z. */
export interface RawPlace {
  group: THREE.Group;
  size: [number, number];
  obstacles: [x: number, z: number, w: number, d: number][];
  spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[];
  update?: (t: number, night: boolean) => void;
}
/** Where someone is while a place moves them itself (shopping round, swimming lane). World numbers. */
export interface Drive {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  action: PersonAction | null;
  look: THREE.Vector3 | null;
}
/** What is alive at a spot. Everything is optional: without it the spot is an ordinary one. */
export interface SpotLive {
  /** A seat that moves: copy its world position and turn onto the character every frame after they have sat down. */
  follow?: THREE.Object3D;
  /** Grips and pedals for the action. */
  targets?: LimbTargets;
  /** Corner points from the approach to the spot (x, y, z), for wading into the water. */
  way?: [number, number, number][];
  /** Movement for the pose "swim". */
  stroke?: Stroke;
}
/** What single places can do beyond RawPlace. */
export interface Extra {
  begin?: (step: string | null, now: boolean) => void;
  /** In place of the part's own update. */
  update?: (t: number, night: boolean) => void;
  tick?: (t: number) => void;
  drive?: (who: Who) => Drive | null;
  /** Places that bring their own people: builds one more, true when nobody is missing. */
  people?: (dress: (root: THREE.Object3D) => void) => boolean;
  live?: Record<string, SpotLive>;
  floorAt?: (x: number, z: number) => number;
  /** Boxes in the place's axes: centre x, y, z and size x, y, z. */
  taps?: { label: string; line: string; step?: string; box: [number, number, number, number, number, number] }[];
  /** People who can be tapped to talk: contact id (social.ts) and where they are now, in the place's axes (null = not there). */
  peopleTaps?: { id: string; at: () => [number, number, number] | null }[];
  /** Switches a thing on or off and returns its line. */
  tap?: (label: string) => string;
  /** Put the place through its movements once, for joinStill. */
  pokes?: (() => void)[];
}
