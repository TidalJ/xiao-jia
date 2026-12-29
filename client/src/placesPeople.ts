import type * as THREE from "three";
import { stays } from "./clearing";
import { buildExtra, type ExtraKind } from "./parts/characters/extras";
import type { DrinkVariant, Expression, LimbTargets, PersonAction, PersonCharacter, PersonPose } from "./parts/characters/types";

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
  private readonly people: { p: PersonCharacter; heading: number; owed: number }[] = [];
  private next = 0;
  private wait = 0;
  constructor(private readonly group: THREE.Group, private readonly cast: CastMember[], private readonly dress: (root: THREE.Object3D) => void, private readonly perFrame = 3) {}

  get ready(): boolean {
    return this.people.length === this.cast.length;
  }
  private add(m: CastMember): void {
    const p = buildExtra(m.look.kind, { seed: m.look.seed, build: m.look.build });
    p.root.position.set(m.x, m.floor, m.z);
    p.setPose(m.pose, { surface: m.y - m.floor, blend: 0 });
    p.snap(m.x, m.z, m.facing);
    if (m.action) p.setAction(m.action, { intensity: m.intensity, drink: m.drink, targets: m.targets ?? null });
    if (m.expression) p.setExpression(m.expression);
    stays(p.root);
    this.dress(p.root);
    this.group.add(p.root);
    this.people.push({ p, heading: m.facing, owed: 0 });
  }
  /** One more of them; true when nobody is missing. */
  addNext(): boolean {
    if (!this.ready) this.add(this.cast[this.people.length]!);
    return this.ready;
  }
  dispose(): void {
    for (const { p } of this.people) p.dispose();
  }
  update(dt: number): void {
    if (!this.ready && --this.wait < 0) {
      this.addNext();
      this.wait = 5;
    }
    const n = this.people.length;
    for (let i = 0; i < n; i++) this.people[i]!.owed += dt;
    for (let i = 0; i < Math.min(n, this.perFrame); i++) {
      const q = this.people[(this.next = (this.next + 1) % n)]!;
      q.p.update(Math.min(q.owed, 0.2), 0, q.heading);
      q.owed = 0;
    }
  }
}
