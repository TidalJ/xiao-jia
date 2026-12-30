/* ------------------------------------------------------------------ */
/* Tactile 3D tap feedback ("juice"): soft Animal Crossing style       */
/* spring squash-and-stretch when tapping furniture or props.          */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

interface Pulse {
  obj: THREE.Object3D;
  base: THREE.Vector3;
  age: number;
  dur: number;
  amp: number;
}

export class TapJuice {
  private readonly active: Pulse[] = [];

  /** Plays a brief, playful squash-and-stretch bounce on `obj`. */
  pulse(obj: THREE.Object3D, amp = 0.065, dur = 0.24): void {
    const existing = this.active.find((p) => p.obj === obj);
    if (existing) {
      existing.age = 0;
      existing.amp = amp;
      existing.dur = dur;
      return;
    }
    this.active.push({ obj, base: obj.scale.clone(), age: 0, dur, amp });
  }

  /** Steps all active pulses; restores exact rest scale when done. */
  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i]!;
      p.age += dt;
      if (p.age >= p.dur) {
        p.obj.scale.copy(p.base);
        this.active.splice(i, 1);
        continue;
      }
      const u = p.age / p.dur;
      // Damped spring wave: gentle press then crisp rebound
      const wave = Math.sin(u * Math.PI * 2.5) * Math.exp(-u * 4.2) * p.amp;
      p.obj.scale.set(
        p.base.x * (1 + wave * 0.6),
        p.base.y * (1 - wave),
        p.base.z * (1 + wave * 0.6),
      );
    }
  }

  /** Restores all objects to rest scale immediately. */
  clear(): void {
    for (const p of this.active) p.obj.scale.copy(p.base);
    this.active.length = 0;
  }
}
