/* The small things of the beach that go from hand to hand: coconuts, a log for the fire, sticks, a shell, sun cream. */
import * as THREE from "three";
import { cyl, mat, put, sph } from "../shared/kit";
import { coconut } from "./stall";

/** Everything that somebody can pick up here, each a group of its own in the place's axes. */
export interface Handy {
  coco1: THREE.Group; coco2: THREE.Group; log: THREE.Group; stick1: THREE.Group; stick2: THREE.Group;
  sweet1: THREE.Group; sweet2: THREE.Group; shell: THREE.Group; cream: THREE.Group; tower: THREE.Group; spray: THREE.Group;
  pail: THREE.Group; spade: THREE.Group;
}
/** Where the pile of firewood lies: x, z, width, depth. */
export const WOOD: [number, number, number, number] = [-6.14, 6.92, 0.34, 0.46];
/** Grip to tip of a roasting stick. */
export const STICK = 0.66;

const moving = (name: string): THREE.Group => { const g = new THREE.Group(); g.name = `mv-${name}`; return g; };
/** One piece of firewood along z, middle at `at`. */
function wood(parent: THREE.Object3D, at: [number, number, number], turn: number, r: number, len: number): void {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.y = turn; parent.add(g);
  put(g, cyl(r, r * 1.06, len, 8, true), mat("walnut"), { rot: [Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) put(g, cyl(r * 0.96, r * 0.96, 0.006, 8), mat("oak"), { at: [0, 0, s * len / 2], rot: [Math.PI / 2, 0, 0] });
}
export function buildWoodPile(): THREE.Group {
  const g = new THREE.Group(); g.name = "wood-pile";
  for (const [x, y, t] of [[-0.1, 0.045, 0.05], [0, 0.045, -0.04], [0.1, 0.045, 0.03], [-0.05, 0.126, -0.06], [0.055, 0.126, 0.05]] as const) wood(g, [x, y, 0], t, 0.047, 0.4);
  return g;
}

/** The loose things, still without a place (pail and spade come from the sandcastle). */
export function buildHandy(): Omit<Handy, "pail" | "spade"> {
  const coco1 = moving("coco-1"), coco2 = moving("coco-2");
  coco1.add(coconut("pine", "blush", "cream", 11)); coco2.add(coconut("walnut", "butter", "rose", 11));
  const log = moving("fire-log"); wood(log, [0, 0, 0], 0, 0.047, 0.38);
  const stick = (n: number) => {
    const s = moving(`stick-${n}`), sweet = moving(`sweet-${n}`);
    // along +z from a little behind the hand to the tip
    put(s, cyl(0.007, 0.011, STICK + 0.12, 5), mat("honey"), { at: [0, 0, STICK / 2 - 0.06], rot: [Math.PI / 2, 0, 0] });
    put(sweet, cyl(0.03, 0.03, 0.05, 9), mat("cream"), { rot: [Math.PI / 2, 0, 0] }); put(sweet, cyl(0.0305, 0.0305, 0.02, 9), mat("butter"), { at: [0, 0, 0.012], rot: [Math.PI / 2, 0, 0] });
    sweet.position.z = STICK - 0.03; s.add(sweet); return [s, sweet] as const;
  };
  const [stick1, sweet1] = stick(1), [stick2, sweet2] = stick(2);
  const shell = moving("shell");
  put(shell, sph(0.05, 9, 6), mat("blush", "satin"), { at: [0, 0.012, 0], scale: [1, 0.42, 0.86] });
  for (let i = -2; i <= 2; i++) put(shell, sph(0.012, 5, 4), mat("cream", "satin"), { at: [Math.sin(i * 0.42) * 0.036, 0.022, Math.cos(i * 0.42) * 0.03], scale: [0.7, 0.7, 2] });
  const cream = moving("sun-cream");
  put(cream, cyl(0.026, 0.03, 0.12, 9), mat("butter", "satin"), { at: [0, 0.06, 0] }); put(cream, cyl(0.016, 0.016, 0.03, 8), mat("rose", "satin"), { at: [0, 0.135, 0] });
  const tower = moving("new-tower");
  put(tower, cyl(0.078, 0.108, 0.16, 11), mat("sand"), { at: [0, 0.08, 0] });
  const spray = moving("spray");
  for (let i = 0; i < 7; i++) { const a = i * 2.4; put(spray, sph(0.012 + (i % 3) * 0.004, 5, 4), mat("sky", "gloss"), { at: [Math.sin(a) * 0.05 * (1 + i / 4), (i % 4) * 0.028, Math.cos(a) * 0.05 * (1 + i / 4)], shadow: false }); }
  return { coco1, coco2, log, stick1, stick2, sweet1, sweet2, shell, cream, tower, spray };
}

const A = new THREE.Vector3();
/** One of them on its way: glides to where it is wanted; the hands that hold it follow it. */
export class Loose {
  private readonly homeP: THREE.Vector3;
  private readonly homeQ: THREE.Quaternion;
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private rate = 8;
  constructor(readonly o: THREE.Object3D, private readonly ox: number, private readonly oz: number) {
    this.homeP = o.position.clone(); this.homeQ = o.quaternion.clone(); this.p.copy(this.homeP); this.q.copy(this.homeQ);
  }
  /** Wanted there, in the place's axes. */
  to(at: readonly [number, number, number], rate = 8): this { this.p.set(at[0], at[1], at[2]); this.rate = rate; return this; }
  turned(x: number, y: number, z = 0): this { this.q.setFromEuler(EU.set(x, y, z, "YXZ")); return this; }
  home(rate = 8): this { this.p.copy(this.homeP); this.q.copy(this.homeQ); this.rate = rate; return this; }
  now(): this { this.o.position.copy(this.p); this.o.quaternion.copy(this.q); return this; }
  update(dt: number): void { const k = 1 - Math.exp(-this.rate * dt); this.o.position.lerp(this.p, k); this.o.quaternion.slerp(this.q, k); }
  /** World point on it (x, y, z in its own axes): for a hand. */
  grip(x: number, y: number, z: number): () => THREE.Vector3 { const v = new THREE.Vector3(); return () => this.world(v.set(x, y, z).applyQuaternion(this.o.quaternion)); }
  /** World point beside it, whatever way it is turned: for hands around something round. */
  beside(x: number, y: number, z: number): () => THREE.Vector3 { const v = new THREE.Vector3(); return () => this.world(v.set(x, y, z)); }
  private world(v: THREE.Vector3): THREE.Vector3 { A.copy(this.o.position); return v.set(v.x + A.x + this.ox, v.y + A.y, v.z + A.z + this.oz); }
}
const EU = new THREE.Euler();
