import * as THREE from "three";
import { stays } from "./clearing";
import { buildExtra, sewExtra, type ExtraKind } from "./parts/characters/extras";
import { visitors, type CastNow } from "./placesTypes";
import type { ActionOptions, DrinkVariant, Expression, LimbTargets, PersonAction, PersonCharacter, PersonPose } from "./parts/characters/types";

/* ------------------------------------------------------------------ */
/* The other people outside: colleagues, shoppers, a doctor. Built one */
/* after another once a place is on screen (each takes a moment), then */
/* moved a few per frame.                                              */
/* ------------------------------------------------------------------ */

export interface Look {
  kind: ExtraKind;
  /** The same number always gives the same person. */
  seed: number;
  build?: "tuan" | "shu";
  /** a pregnant mother (hospital waiting room / classroom) */
  pregnant?: boolean;
}
export interface CastMember {
  /** In the place's own axes: under the feet (stand) or the hips (sit, lie). */
  x: number;
  y: number;
  z: number;
  facing: number;
  pose: PersonPose;
  /** Height of the floor the seat stands on. */
  floor: number;
  look: Look;
  action?: PersonAction;
  intensity?: number;
  drink?: DrinkVariant;
  expression?: Expression;
  targets?: LimbTargets;
}

export class Crowd {
  private readonly people: { p: PersonCharacter; m: CastMember; owed: number; saw: number }[] = [];
  private next = 0;
  private wait = 0;
  private coming: Generator<void, void> | null = null;
  constructor(private readonly group: THREE.Group, private readonly cast: CastMember[], private readonly dress: (root: THREE.Object3D) => void,
    private readonly ox: number, private readonly oz: number, private readonly now?: (i: number, t: number) => CastNow | null, private readonly perFrame = 3) {}

  get ready(): boolean {
    return this.people.length === this.cast.length;
  }
  private *add(m: CastMember): Generator<void, void> {
    yield* sewExtra(m.look.kind, { seed: m.look.seed, build: m.look.build });
    yield;
    const p = buildExtra(m.look.kind, { seed: m.look.seed, build: m.look.build });
    p.root.position.set(m.x, m.floor, m.z);
    p.setPose(m.pose, { surface: m.y - m.floor, blend: 0 });
    p.snap(m.x, m.z, m.facing);
    if (m.action) p.setAction(m.action, { intensity: m.intensity, drink: m.drink, targets: m.targets ?? null });
    if (m.expression) p.setExpression(m.expression);
    stays(p.root);
    this.dress(p.root);
    this.group.add(p.root);
    this.people.push({ p, m, owed: 0, saw: 0 });
  }
  /** Works on the next one of them for a moment; true when nobody is missing. */
  addNext(): boolean {
    if (this.ready) return true;
    this.coming ??= this.add(this.cast[this.people.length]!);
    if (this.coming.next().done) this.coming = null;
    return this.ready;
  }
  dispose(): void {
    for (const { p } of this.people) p.dispose();
  }
  update(dt: number, t = 0): void {
    if (!this.ready && --this.wait < 0) {
      this.addNext();
      this.wait = 1;
    }
    const n = this.people.length;
    for (let i = 0; i < n; i++) this.people[i]!.owed += dt;
    for (let i = 0; i < Math.min(n, this.perFrame); i++) {
      const k = (this.next = (this.next + 1) % n);
      const q = this.people[k]!;
      const now = this.now?.(k, t) ?? null;
      const { p, m } = q;
      const pose = now?.pose ?? m.pose;
      if (p.pose !== pose) p.setPose(pose, { surface: pose === "stand" || pose === "crouch" ? 0 : m.y - m.floor });
      OPTS.at = this.near(now?.hand, HAND);
      OPTS.intensity = now?.intensity ?? m.intensity;
      OPTS.drink = now?.drink ?? m.drink;
      const held = now?.targets;
      if (held) {
        GRIPS.handL = held.handL instanceof THREE.Vector3 ? this.near(held.handL, LEFT)! : held.handL;
        GRIPS.handR = held.handR instanceof THREE.Vector3 ? this.near(held.handR, RIGHT)! : held.handR;
      }
      OPTS.targets = held ? GRIPS : m.targets ?? null;
      p.setAction(now?.action !== undefined ? now.action : m.action ?? null, OPTS);
      p.setCarry?.(now?.carry ?? null);
      p.setExpression(now?.face ?? m.expression ?? null);
      const heading = now?.heading ?? m.facing;
      p.setLookAt(this.near(now?.look !== undefined ? now.look : this.guest(q, heading, q.owed), LOOK));
      const wx = this.ox + m.x, wz = this.oz + m.z;
      const far = visitors.every((v) => Math.hypot(v.x - wx, v.z - wz) > 9);
      if (far && q.owed < 0.08) continue;
      p.update(Math.min(q.owed, 0.2), 0, heading);
      q.owed = 0;
    }
  }
  /** World numbers in the place's axes: the people hang on its group. */
  private near(v: THREE.Vector3 | null | undefined, out: THREE.Vector3): THREE.Vector3 | null {
    return v ? out.set(v.x - this.ox, v.y, v.z - this.oz) : null;
  }
  /** Whoever of the two comes close is looked at for a moment, now and then again. */
  private guest(q: { p: PersonCharacter; m: CastMember; saw: number }, heading: number, dt: number): THREE.Vector3 | null {
    if (q.m.pose === "sleep" || q.m.pose === "prone") return null;
    let best = 2.1;
    let found: THREE.Vector3 | null = null;
    for (const v of visitors) {
      const dx = v.x - this.ox - q.m.x;
      const dz = v.z - this.oz - q.m.z;
      const d = Math.hypot(dx, dz);
      if (d > best || Math.cos(Math.atan2(dx, dz) - heading) < 0.1) continue;
      best = d;
      found = v;
    }
    q.saw = found ? q.saw + dt : 0;
    return found && q.saw % 9 < 3.2 ? EYE.set(found.x, found.y + 1.15, found.z) : null;
  }
}
const EYE = new THREE.Vector3();
const HAND = new THREE.Vector3();
const LOOK = new THREE.Vector3();
const LEFT = new THREE.Vector3();
const RIGHT = new THREE.Vector3();
const GRIPS: LimbTargets = {};
const OPTS: ActionOptions = {};
