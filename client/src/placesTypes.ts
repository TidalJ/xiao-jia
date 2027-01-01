import * as THREE from "three";
import type { Body } from "./mover";
import type { DrinkVariant, Effects, Expression, Held, LimbTargets, PersonAction, PersonPose, Stroke } from "./parts/characters/types";
import type { Anchor } from "./parts/shared/kit";
import type { Point } from "./plan";
import type { Who } from "./sceneTypes";

/* What the files about the places outside have in common. */

/** Where the two are, in world numbers: automatic doors open for them. The view puts their live positions in here. */
export const visitors: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(0, 0, -99), new THREE.Vector3(0, 0, -99)];
/** Where each of them is: "home", "town" or a place; written every frame by the view. */
export const visitorArea: [string, string] = ["home", "home"];

/** What a builder that works in short steps has made at its end. */
export type Built<F> = F extends (...args: never[]) => Generator<unknown, infer Place> ? Place : never;
/** What a place is before it is moved to its corner of the world. All numbers in its own axes, entrance towards +z. */
export interface RawPlace {
  group: THREE.Group;
  size: [number, number];
  obstacles: [x: number, z: number, w: number, d: number][];
  spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[];
  update?: (t: number, night: boolean) => void;
}
/** What somebody does at this moment, as the place wants it. */
export interface Now {
  action: PersonAction | null;
  /** What the working hand is on, in world numbers. */
  hand?: THREE.Vector3 | null;
  /** Points that hands and feet hold on to (an arm held out, the handle of a cart); undefined = those of the spot. */
  targets?: LimbTargets | null;
  /** Where the eyes go, in world numbers; undefined leaves it to them. */
  look?: THREE.Vector3 | null;
  drink?: DrinkVariant;
  intensity?: number;
  carry?: Held | null;
  /** undefined leaves the effects of the scene. */
  effects?: Effects | null;
  face?: Expression | null;
}
/** Where someone is while a place leads them itself (shopping round, from bed to bed). World numbers. */
export interface Drive extends Now {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  pose?: "stand" | "crouch";
  /** At one of the stations and busy there, not on the way. */
  there?: boolean;
}
/** The same for the other people of a place; what is missing stays as it is. */
export interface CastNow {
  action?: PersonAction | null;
  hand?: THREE.Vector3 | null;
  targets?: LimbTargets | null;
  look?: THREE.Vector3 | null;
  drink?: DrinkVariant;
  intensity?: number;
  face?: Expression | null;
  carry?: Held | null;
  /** In the place's axes. */
  heading?: number;
  pose?: PersonPose;
}
/** What is alive at a spot. Everything is optional: without it the spot is an ordinary one. */
export interface SpotLive {
  /** A seat that moves: copy its world position and turn onto the character every frame after they have sat down. */
  follow?: THREE.Object3D;
  /** Grips and pedals for the action. */
  targets?: LimbTargets;
  /** Corner points from the approach to the spot (x, y, z), for wading into the water. */
  way?: [number, number, number][];
  /** Movement for the pose "swim"; with `follow` it may change while they are there. */
  stroke?: Stroke;
  /** For a seat that travels (a lane): puts the floor point next to where they are now into `v`, in world numbers. */
  out?: (v: THREE.Vector3) => void;
}
type P3 = readonly [number, number, number];
/** A point in the place's axes, or one that moves, in world numbers (null = not there just now). */
export type Mark = P3 | (() => THREE.Vector3 | null);
/** One thing done at a station. */
export interface Deed {
  /** For the things and people that go along with it: rounds.doing(who). */
  id?: string;
  action: PersonAction | null;
  seconds: number;
  hand?: Mark;
  /** Holds on to these with one or both hands, whatever the action is (or without one). l = their own left. */
  grab?: { l?: Mark; r?: Mark };
  /** "mate" = the other one of the two. */
  look?: Mark | "mate";
  /** Turned another way than the station says; "mate" = to the other one. */
  facing?: number | "mate";
  pose?: "stand" | "crouch";
  drink?: DrinkVariant;
  intensity?: number;
  /** In the hands from here on, until something else is said. */
  carry?: Held | null;
  effects?: Effects | null;
  face?: Expression | null;
  /** Ends early as soon as this is true. */
  until?: () => boolean;
  /** Left out when false. */
  when?: () => boolean;
}
export interface Stop {
  /** Floor point in the place's axes, or the name of one of its spots. Without it: right where they are (a seat, a swing). */
  at?: Point | string;
  /** Radians, 0 = towards +z; a named spot brings its own. */
  facing?: number;
  /** Left out when false. */
  when?: () => boolean;
  do: readonly Deed[];
}
/** What somebody does at a spot of the game ("main.shu"), one after the other. Stations with an `at` are walked to by the place. */
export interface Script {
  /** Done once on the way there, before the seat or the first station: fetching the cup, taking a magazine. What was carried last stays in the hands. */
  first?: readonly (Stop & { at: Point | string })[];
  stops: readonly Stop[];
  /** A script is done ONCE and is over then. Only somebody who has finished while the other one still needs them
      (an arm held out, a listener) goes on meanwhile, from this station; default 0. */
  loop?: number;
  /** Goes on like that until so many seconds have passed. */
  lasts?: number;
  /** Walking pace, default 1.15. */
  pace?: number;
}

/** What single places can do beyond RawPlace. */
export interface Extra {
  /** By spot, "main.shu". */
  scripts?: Record<string, Script>;
  /** Gets the runner of the scripts, to ask what somebody is doing. */
  meet?: (rounds: RoundsView) => void;
  /** Others on their feet that the two walk around, in world numbers. */
  bodies?: () => readonly Body[];
  /** What the other people do now, by their number in the part's `people`; null = as cast. */
  cast?: (i: number, t: number) => CastNow | null;
  begin?: (step: string | null, now: boolean) => void;
  /** Everybody who is here has done that step to its end: machines and staff come to rest. */
  rest?: (step: string) => void;
  /** In place of the part's own update. */
  update?: (t: number, night: boolean) => void;
  tick?: (t: number) => void;
  drive?: (who: Who, step?: string) => Drive | null;
  /** Places that bring their own people: builds one more, true when nobody is missing. */
  people?: (dress: (root: THREE.Object3D) => void) => boolean;
  live?: Record<string, SpotLive>;
  floorAt?: (x: number, z: number) => number;
  /** Boxes in the place's axes: centre x, y, z and size x, y, z.
      With `at`, the box follows a moving thing (a hen, a tenant);
      null means it is not there just now and cannot be tapped. */
  taps?: { label: string; line: string; step?: string; box: [number, number, number, number, number, number];
    at?: () => [number, number, number] | null }[];
  /** People who can be tapped to talk: contact id (social.ts) and where they are now, in the place's axes (null = not there). */
  peopleTaps?: { id: string; at: () => [number, number, number] | null }[];
  /** Switches a thing on or off and returns its line. */
  tap?: (label: string) => string;
  /** Put the place through its movements once, for joinStill. */
  pokes?: (() => void)[];
}
/** What a place may ask about the two. */
export interface RoundsView {
  /** Name of the place, for the news that something is over. */
  place?: string;
  /** Called when all of the two who are here have done the step to its end. */
  onRest?: (step: string) => void;
  /** Has this one done to its end what they came for, and is only standing or sitting there now? */
  done(who: Who): boolean;
  /** The deed somebody is at right now, and for how long (seconds); null on the way or when nothing is scripted. */
  doing(who: Who): { step: string; id: string; t: number; first: boolean } | null;
  /** Is this deed being done, by whom? */
  by(id: string): Who | null;
  /** Corner points of a walk between two floor points, both in the place's axes. */
  path(from: Point, to: Point): Point[];
  /** Is the one of the two in this place, on their feet or sitting? */
  here(who: Who): boolean;
}
