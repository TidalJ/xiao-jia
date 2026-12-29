/* Going down the slide, once each: one climbs, sits down at the top, slides and gets up, the other one waits below, cheers and
   claps hands with them, then they swap. After that they stand there together. Everything is worked out from the real steps and the real chute. World numbers come out. */
import * as THREE from "three";
import { goNow, setOver } from "../../once";
import type { Drive } from "../../placesTypes";
import type { LimbTargets } from "../characters/types";
import { chuteAt, DECK, END_Y, END_Z, GOING, LEN, STEP, Z_BACK, Z_FRONT } from "./slide";

type Who = "tuan" | "shu";
type Phase = "off" | "climb" | "deck" | "sit" | "top" | "slide" | "rise" | "meet" | "clap" | "go" | "stay" | "side" | "wait";
const E = Math.PI / 2;
/** Along the slide, from its middle: foot of the steps, where they stand and sit at the top, where they get up and meet the other one. */
const FOOT = -2.42, AT_TOP = -0.45, SEAT = -0.14, UP = 2.34, OUT = 2.66, SEAT_H = 0.4;
const TAKT = 0.42;
/** Where the other one waits, measured from the slide's middle in the place's axes. */
const WAIT: [number, number] = [2.98, -0.66];
const smooth = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b);
const mix = THREE.MathUtils.lerp;
const tread = (j: number) => (j <= 0 ? FOOT + 0.02 : j >= 5 ? Z_BACK + 0.12 : Z_BACK - (5 - j) * GOING + GOING / 2 - 0.02);
const treadY = (j: number) => (j <= 0 ? 0.018 : STEP * Math.min(j, 5));
/** The handrail beside the steps: height at a place along the slide. */
const railY = (z: number) => (z < -1.45 ? mix(0.94, 1.33, (z + 2.07) / 0.62) : mix(1.33, 1.71, (z + 1.45) / 0.26));
const V = new THREE.Vector3();

/** A way over the lawn with a soft start and a soft stop. */
class Way {
  private readonly c: THREE.CatmullRomCurve3;
  private readonly len: number;
  constructor(points: [number, number][]) {
    this.c = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
    this.len = this.c.getLength();
  }
  /** One step on; true at the end. */
  step(r: Rider, dt: number, pace: number): boolean {
    const left = this.len - r.s;
    r.v = Math.min(pace, r.v + 2.4 * dt, Math.sqrt(2 * 1.9 * Math.max(0, left)) + 0.06);
    r.s = Math.min(this.len, r.s + r.v * dt);
    this.c.getPointAt(r.s / this.len, V);
    const dx = V.x - r.x, dz = V.z - r.z;
    if (Math.hypot(dx, dz) > 1e-4) r.heading = Math.atan2(dx, dz);
    r.x = V.x;
    r.z = V.z;
    return r.s >= this.len - 1e-3;
  }
}
class Rider {
  phase: Phase = "off";
  t = 0;
  x = 0;
  z = 0;
  /** along a way: gone so far, speed */ s = 0;
  v = 0;
  heading = 0;
  silent = 0;
  /** Has been down in this go. */
  slid = false;
  way: Way | null = null;
  readonly footL = new THREE.Object3D();
  readonly footR = new THREE.Object3D();
  readonly hold = [new THREE.Vector3(), new THREE.Vector3()] as const;
  readonly targets: LimbTargets = {};
  readonly look = new THREE.Vector3();
  readonly hand = new THREE.Vector3();
  readonly out: Drive = { x: 0, y: 0, z: 0, heading: 0, speed: 0, action: null, there: true };
  constructor(readonly who: Who) {}
  to(phase: Phase): void {
    this.phase = phase;
    this.t = 0;
    this.s = this.v = 0;
  }
}

export class SlideRound {
  private readonly riders: Record<Who, Rider> = { tuan: new Rider("tuan"), shu: new Rider("shu") };
  private readonly fromWait: Way;
  private readonly fromExit: Way;
  private readonly aside: Way;
  /** cx, cz: middle of the slide in the world (it runs towards +x). at: where the two are now. */
  constructor(private readonly cx: number, private readonly cz: number, private readonly at: Record<Who, THREE.Vector3>) {
    const round: [number, number][] = [[1.2, -1.17], [-1.2, -1.18], [-2.45, -1.08], [-2.85, -0.45], [FOOT, 0]];
    const way = (p: [number, number][]) => new Way(p.map(([x, z]) => [cx + x, cz + z]));
    this.fromWait = way([WAIT, [2.45, -1.1], ...round]);
    this.fromExit = way([[OUT, 0], [2.5, -0.75], ...round]);
    this.aside = way([[OUT, 0], WAIT]);
  }
  /** Where they start from: the spots of the game. */
  private start(who: Who): [number, number] {
    return who === "tuan" ? [this.cx + FOOT, this.cz] : [this.cx + WAIT[0], this.cz + WAIT[1]];
  }
  private go = goNow();
  /** Everybody who is here has been down. */
  private get over(): boolean {
    return [this.riders.tuan, this.riders.shu].every((r) => r.phase === "off" || r.slid);
  }
  /** Asked for once more: whoever stands at the bottom goes first. */
  private afresh(): void {
    this.go = goNow();
    let first = true;
    for (const r of [this.riders.tuan, this.riders.shu]) {
      r.slid = false;
      if (r.phase !== "stay" && r.phase !== "wait") continue;
      if (first) {
        r.way = r.phase === "stay" ? this.fromExit : this.fromWait;
        r.to("go");
        first = false;
      }
    }
  }
  /** Somebody is up there: they finish the slide before they go anywhere else. */
  private up(r: Rider): boolean {
    return r.phase === "climb" || r.phase === "deck" || r.phase === "sit" || r.phase === "top" || r.phase === "slide" || r.phase === "rise";
  }
  drive(who: Who, step: string | undefined): Drive | null {
    const r = this.riders[who], p = this.at[who], mine = step === "slide";
    if (r.phase !== "off" && (r.silent > 0.4 || Math.hypot(p.x - r.x, p.z - r.z) > 0.4)) r.to("off");
    if (r.phase !== "off" && !mine && !this.up(r)) r.to("off");
    if (r.phase === "off") {
      const [x, z] = this.start(who);
      if (!mine || Math.hypot(p.x - x, p.z - z) > 0.09) return null;
      r.x = p.x;
      r.z = p.z;
      r.slid = false;
      r.heading = who === "tuan" ? E : -E + 0.2;
      r.to(who === "tuan" ? "climb" : "wait");
    }
    r.silent = 0;
    return this.show(r);
  }

  tick(dt: number): void {
    if (this.go !== goNow()) {
      if (this.over) this.afresh();
      else this.go = goNow();
    }
    for (const r of [this.riders.tuan, this.riders.shu]) {
      r.silent += dt;
      if (r.phase === "off") continue;
      r.t += dt;
      const mate = this.riders[r.who === "tuan" ? "shu" : "tuan"];
      const t = r.t;
      switch (r.phase) {
        case "climb": if (t > 5.75 * TAKT) r.to("deck"); break;
        case "deck": if (t > 0.65) r.to("sit"); break;
        case "sit": if (t > 0.85) r.to("top"); break;
        case "top": if (t > 2.7) r.to("slide"); break;
        case "slide": if (t > 1.7) r.to("rise"); break;
        case "rise": if (t > 1.15) r.to("meet"); break;
        case "meet": if (t > 0.75) r.to("clap"); break;
        case "clap":
          if (t < 1.9) break;
          r.slid = true;
          if (mate.phase === "off" || mate.slid) r.to("stay");
          else if (mate.phase === "wait") {
            r.to("stay");
            mate.way = this.fromWait;
            mate.to("go");
          } else {
            r.way = this.fromExit;
            r.to("go");
          }
          break;
        case "stay": if (this.over) {
          for (const q of [r, mate]) if (q.phase !== "off") setOver(q.who, "play/slide");
        } else if (t > 1.5) { r.way = this.aside; r.to("side"); } break;
        case "side": if (r.way!.step(r, dt, 0.8)) r.to("wait"); break;
        case "go": if (r.way!.step(r, dt, 1.25)) r.to("climb"); break;
        // nobody else plays along: up again by oneself
        case "wait": if (t > 8 && mate.phase === "off" && !r.slid) { r.way = this.fromWait; r.to("go"); } break;
      }
    }
  }

  private foot(o: THREE.Object3D, side: number, z: number, y: number, toes = 0): void {
    o.position.set(this.cx + z, y, this.cz - side * 0.085);
    o.rotation.set(-toes, E, 0, "YXZ");
    o.updateMatrixWorld();
  }
  private grip(i: 0 | 1, z: number, y: number, off: number): void {
    HOLD[i].set(this.cx + z, y, this.cz - (i ? -1 : 1) * off);
  }
  private show(r: Rider): Drive {
    const { out, t, targets } = r;
    const mate = this.riders[r.who === "tuan" ? "shu" : "tuan"];
    const withMate = mate.phase !== "off";
    const m = this.at[mate.who];
    let z = 0, y = 0;
    out.action = null;
    out.hand = null;
    out.pose = "stand";
    out.speed = 0;
    out.there = r.phase !== "go" && r.phase !== "side";
    out.face = undefined;
    out.look = withMate ? r.look.set(m.x, m.y + (mate.out.pose === "stand" ? 1.18 : 0.95), m.z) : null;
    let feet = false, hands = 0; // hands: 1 left, 2 right, 3 both
    const seat = (h: number) => { out.pose = SIT; y = h - SEAT_H; };
    switch (r.phase) {
      case "climb": {
        const u = t / TAKT;
        z = 0;
        for (const [o, side, first] of [[r.footL, 1, 1], [r.footR, -1, 2]] as const) {
          let fz = tread(0), fy = treadY(0);
          for (let n: number = first; n <= 6; n += 2) {
            const k = THREE.MathUtils.clamp((u - (n - 1)) / 0.78, 0, 1), to = Math.min(n, 5);
            if (k <= 0) break;
            fz = mix(tread(n - 2), tread(to), smooth(0.25, 1, k));
            fy = mix(treadY(n - 2), treadY(to), smooth(0, 0.6, k)) + Math.sin(Math.PI * k) * 0.06;
          }
          this.foot(o, side, fz, fy);
          z += fz / 2;
        }
        for (let n = 2; n <= 6; n++) y += STEP * smooth(n - 1.05, n - 0.2, u);
        if (u < 0.6) z = mix(FOOT, z, smooth(0, 0.6, u));
        feet = true;
        const hz = THREE.MathUtils.clamp(z + 0.2, -2.12, -1.16);
        const off = hz < -1.45 ? 0.42 : mix(0.42, 0.47, (hz + 1.45) / 0.26);
        this.grip(0, hz, railY(hz) + 0.02, off);
        this.grip(1, hz + 0.05, railY(Math.min(hz + 0.05, -1.19)) + 0.02, off);
        hands = u > 0.2 && u < 5.3 ? 3 : 0;
        if (u < 5 && out.look) out.look = u < 1 ? out.look : r.look.set(this.cx + z + 0.7, y + 0.75, this.cz);
        break;
      }
      case "deck":
        z = mix(tread(5), AT_TOP, smooth(0, 0.6, t));
        y = DECK;
        out.speed = t < 0.55 ? 0.9 : 0;
        break;
      case "sit": case "top": {
        const k = r.phase === "sit" ? smooth(0, 0.8, t) : 1, f = r.phase === "sit" ? smooth(0.15, 0.8, t) : 1;
        z = mix(AT_TOP, SEAT, k);
        seat(DECK);
        y = mix(DECK, DECK - SEAT_H, k);
        feet = true;
        for (const [o, side] of [[r.footL, 1], [r.footR, -1]] as const) {
          const fz = mix(AT_TOP, 0.31, f);
          this.foot(o, side, fz, (fz > Z_FRONT ? chuteAt((fz - Z_FRONT) * 1.05 / LEN).y : DECK) + 0.02 + Math.sin(Math.PI * f) * 0.1, 0.5 * f);
        }
        this.grip(0, 0.08, DECK + 0.3, 0.38);
        this.grip(1, 0.08, DECK + 0.3, 0.38);
        const wave = r.phase === "top" && t > 0.3 && t < 1.9 && withMate;
        hands = r.phase === "sit" ? (t > 0.4 ? 3 : 0) : wave ? 1 : 3;
        if (wave) out.action = "wave";
        if (r.phase === "top" && t > 2.1) { out.look = r.look.set(this.cx + 2.6, 0.4, this.cz); out.face = "excited"; }
        break;
      }
      case "slide": {
        const q = Math.min(1, t / 1.6), go = q < 0.62 ? 0.72 * (q / 0.62) ** 2 : 0.72 + 0.28 * (1 - (1 - (q - 0.62) / 0.38) ** 2.2);
        const lead = Z_FRONT - SEAT, d = go * (lead + 0.93 * LEN);
        const p = chuteAt((d - lead) / LEN);
        z = d < lead ? SEAT + d : p.z;
        seat(d < lead ? DECK : p.y);
        const g = (d - lead + 0.46) / LEN, q2 = chuteAt(g), past = Math.max(0, g - 1) * LEN;
        for (const [o, side] of [[r.footL, 1], [r.footR, -1]] as const) {
          const fz = q2.z + past;
          this.foot(o, side, fz, mix(q2.y, 0.018, smooth(END_Z + 0.04, END_Z + 0.24, fz)) + 0.025, mix(0.5, 0, smooth(END_Z - 0.3, END_Z + 0.2, fz)));
        }
        feet = true;
        out.action = t < 1.35 ? "cheer" : null;
        out.face = "excited";
        out.look = r.look.set(this.cx + 3.2, 0.8, this.cz);
        break;
      }
      case "rise": {
        const p = chuteAt(0.93), k = smooth(0.3, 1.05, t), f = smooth(0, 0.3, t);
        z = mix(p.z, UP, k);
        if (t < 0.32) seat(END_Y); else y = 0;
        y = mix(END_Y - SEAT_H, 0, k);
        feet = t < 1.05;
        for (const [o, side] of [[r.footL, 1], [r.footR, -1]] as const) this.foot(o, side, mix(p.z + 0.46, UP + 0.01, f), 0.018);
        this.grip(0, p.z + 0.02, END_Y + 0.14, 0.34);
        this.grip(1, p.z + 0.02, END_Y + 0.14, 0.34);
        hands = t < 0.45 ? 3 : 0;
        out.face = "happy";
        break;
      }
      case "meet": case "clap": case "stay":
        z = r.phase === "meet" ? mix(UP, OUT, smooth(0, 0.45, t)) : OUT;
        out.speed = r.phase === "meet" && t < 0.42 ? 0.7 : 0;
        break;
    }
    if (r.phase === "wait" || r.phase === "go" || r.phase === "side") {
      out.x = r.x;
      out.z = r.z;
      out.y = 0;
      out.speed = r.phase === "wait" ? 0 : r.v;
      out.heading = r.heading;
    } else {
      out.x = r.x = this.cx + z;
      out.z = r.z = this.cz;
      out.y = y;
      out.heading = r.heading = E;
    }
    const to = Math.atan2(m.x - r.x, m.z - r.z);
    const near = Math.hypot(m.x - r.x, m.z - r.z);
    if ((r.phase === "clap" || (r.phase === "meet" && t > 0.4)) && mate.phase === "wait") out.heading = r.heading = to;
    if (r.phase === "clap") {
      if (mate.phase === "wait" && near < 1) this.clap(r, m, t > 0.15 && t < 1.7);
      else out.action = "cheer";
    }
    if (r.phase === "stay" && withMate) {
      out.heading = r.heading = to;
      out.action = t < 1.2 ? "wave" : null;
    }
    if (r.phase === "side") out.look = null;
    if (r.phase === "wait") {
      if (withMate) out.heading = r.heading = to;
      const q = mate.phase, s = mate.t;
      if (q === "go") out.action = r.t < 1.6 ? "talk" : r.t > 3 && r.t < 4.6 ? "wave" : null;
      else if (q === "climb") out.action = "talk";
      else if (q === "top") out.action = s > 0.5 && s < 2.2 ? "wave" : null;
      else if (q === "slide" || q === "rise") { out.action = "cheer"; out.face = "excited"; }
      else if (q === "clap" && near < 1) this.clap(r, m, s > 0.15 && s < 1.7);
      else if (!withMate) out.action = r.t % 7 < 2 ? "stretch" : null;
    }
    if (r.phase === "go" && r.s < 0.6) out.look = null;
    targets.footL = feet ? r.footL : undefined;
    targets.footR = feet ? r.footR : undefined;
    targets.handL = hands & 1 ? r.hold[0].copy(HOLD[0]) : undefined;
    targets.handR = hands & 2 ? r.hold[1].copy(HOLD[1]) : undefined;
    out.targets = feet || hands ? targets : null;
    return out;
  }
  private clap(r: Rider, m: THREE.Vector3, on: boolean): void {
    r.out.action = on ? "highFive" : null;
    r.out.hand = on ? r.hand.set((r.x + m.x) / 2, 1.16, (r.z + m.z) / 2) : null;
    r.out.face = "happy";
  }
}
const HOLD = [new THREE.Vector3(), new THREE.Vector3()] as const;
/** The runner's type knows two poses; the slide needs this one as well. */
const SIT = "sit" as unknown as "stand";
