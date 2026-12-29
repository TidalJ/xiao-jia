import * as THREE from "three";
import type { BeachPlace } from "./parts/beach/place";
import { Loose, STICK, type Handy } from "./parts/beach/handy";
import { shorePoint, WATER_Y } from "./parts/beach/sea";
import { visitors, type CastNow, type Deed, type Mark, type RoundsView, type Script } from "./placesTypes";
import type { Point } from "./plan";
import type { Who } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* What the two do on the beach, one thing after the other, what goes   */
/* from hand to hand meanwhile, and how the others answer to it. All    */
/* numbers in the axes of the place.                                    */
/* ------------------------------------------------------------------ */

type P3 = [number, number, number];
const PI = Math.PI;
const SWIM = { swim: true };

/** Somebody at a point, turned to f: numbers given from their own side (left, up, ahead). */
class Body {
  constructor(readonly x: number, readonly z: number, readonly f: number, readonly y = 0) {}
  at(left: number, up: number, ahead: number): P3 {
    const c = Math.cos(this.f), s = Math.sin(this.f);
    return [this.x + left * c + ahead * s, this.y + up, this.z - left * s + ahead * c];
  }
  to(x: number, z: number): number { return Math.atan2(x - this.x, z - this.z); }
  turned(f: number): Body { return new Body(this.x, this.z, f, this.y); }
  get spot(): Point { return [this.x, this.z]; }
}
const mid = (a: P3, b: P3, k = 0.5): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** Points that are only needed until the next frame: taken from a small ring, nothing new every frame. */
const RING: P3[] = Array.from({ length: 24 }, () => [0, 0, 0]);
let ring = 0;
const pt = (x: number, y: number, z: number): P3 => { const a = RING[(ring = (ring + 1) % RING.length)]!; a[0] = x; a[1] = y; a[2] = z; return a; };
/** Like Body.at and mid, for such points. */
const by = (b: Body, left: number, up: number, ahead: number): P3 => { const c = Math.cos(b.f), s = Math.sin(b.f); return pt(b.x + left * c + ahead * s, b.y + up, b.z - left * s + ahead * c); };
const between2 = (a: P3, b: P3, k: number): P3 => pt(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
/** 0 before a, 1 from b on, soft. */
const ramp = (a: number, b: number, t: number): number => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Goes up from a to b, stays, goes down from c to d. */
const bump = (a: number, b: number, c: number, d: number, t: number): number => ramp(a, b, t) - ramp(c, d, t);

/** The two at the towels, at the fire, at the water, at the stall, at the castle. */
const stall = (x: number, z: number): Point => [6.1 + x * Math.cos(0.92) - z * Math.sin(0.92), 3.35 + x * Math.sin(0.92) + z * Math.cos(0.92)];
const castle = (x: number, z: number): Point => [-6.95 + x * Math.cos(0.25) + z * Math.sin(0.25), 3.95 - x * Math.sin(0.25) + z * Math.cos(0.25)];
const TO_SELLER = PI - 0.92;
const [TX, TZ] = stall(0.42, 1.03);
const [SX, SZ] = stall(-0.36, 1.14);
/** Middle of the stall's counter in front of the seller: where he puts a coconut, and where it has slid to. */
const [PUTX, PUTZ] = stall(0.42, 0.26);
const [GOTX, GOTZ] = stall(0.42, 0.57);
const TOP = 0.78;
const [KX, KZ] = stall(0.42, -0.2);
const FIRE: P3 = [-4.7, 0, 7.05];
const SEAWARD = PI + 0.47;
const LAMP: P3 = [5.7, 3.9, -6.55];
const LENS: P3 = [-1.08, 1.05, 2.86];

export interface BeachActs {
  scripts: Record<string, Script>;
  meet(r: RoundsView): void;
  begin(step: string | null): void;
  /** Every frame, before the other people. */
  tick(t: number, dt: number): void;
  cast(i: number, t: number): CastNow | null;
  /** 0..1, the photographer's flash. */
  flash(): number;
  /** 0..1, how high the campfire burns because somebody looks after it. */
  fire(): number;
}

export function beachActs(p: BeachPlace, ox: number, oz: number): BeachActs {
  let rounds: RoundsView | null = null;
  let clock = 0;
  let step: string | null = null;
  /** The new little tower beside the sandcastle: where, and how much of it stands. */
  let towerAt: P3 = [0, 0, 0];
  let made = 0;
  /** Seconds the log has been in the fire. */
  let inFire = -1;
  const h: Handy = p.handy;
  const L = Object.fromEntries((["coco1", "coco2", "log", "stick1", "stick2", "shell", "cream", "tower", "pail", "spade"] as const).map((k) => [k, new Loose(h[k], ox, oz)])) as Record<Exclude<keyof Handy, "sweet1" | "sweet2" | "spray">, Loose>;
  const id = (who: Who): string => rounds?.doing(who)?.id ?? "";

  /* ---- marks ---- */
  const world = (a: P3): (() => THREE.Vector3) => { const v = new THREE.Vector3(ox + a[0], a[1], oz + a[2]); return () => v; };
  /** Goes to and fro round a point: along `way`, so far, so often a second. */
  const rub = (a: P3, way: P3, hz: number, phase = 0): (() => THREE.Vector3) => {
    const v = new THREE.Vector3();
    return () => { const s = Math.sin((clock * hz + phase) * PI * 2); return v.set(ox + a[0] + way[0] * s, a[1] + way[1] * s, oz + a[2] + way[2] * s); };
  };
  /** Round and round, flat. */
  const stir = (a: P3, rx: number, rz: number, hz: number, phase = 0): (() => THREE.Vector3) => {
    const v = new THREE.Vector3();
    return () => { const s = (clock * hz + phase) * PI * 2; return v.set(ox + a[0] + Math.sin(s) * rx, a[1] + 0.012 * Math.sin(s * 2), oz + a[2] + Math.cos(s) * rz); };
  };
  /** Short pats down onto a point. */
  const pat = (a: P3, up: number, hz: number, phase = 0): (() => THREE.Vector3) => {
    const v = new THREE.Vector3();
    return () => { const s = Math.abs(Math.sin((clock * hz + phase) * PI)); return v.set(ox + a[0], a[1] + up * s, oz + a[2]); };
  };
  const boat = (() => { const v = new THREE.Vector3(); return () => v.set(ox + p.boat.position.x, 1.0, oz + p.boat.position.z); })();
  /** An outstretched arm towards something: the point an arm's length from the shoulder. */
  const point = (b: Body, side: 1 | -1, shoulder: number, what: () => THREE.Vector3): (() => THREE.Vector3) => {
    const v = new THREE.Vector3();
    const s = b.at(side * 0.16, shoulder, 0.02);
    return () => {
      const w = what();
      v.set(w.x - ox - s[0], Math.max(0.1, w.y - s[1]), w.z - oz - s[2]).normalize().multiplyScalar(0.43 + 0.012 * Math.sin(clock * 5));
      return v.set(v.x + s[0] + ox, v.y + s[1], v.z + s[2] + oz);
    };
  };
  /** Both hands round something round that b holds. */
  const around = (o: Loose, b: Body, r = 0.112, up = 0.085) => {
    const c = Math.cos(b.f) * r, s = -Math.sin(b.f) * r;
    return { l: o.beside(c, up, s) as Mark, r: o.beside(-c, up, -s) as Mark };
  };
  /** Holds on only while `on`. */
  const only = (m: Mark, on: () => boolean): Mark => () => (on() ? (typeof m === "function" ? m() : null) : null);
  const since = (who: Who) => rounds?.doing(who)?.t ?? 0;

  /* ---- waiting for each other ---- */
  const met = new Map<string, number>();
  const gates: string[] = [];
  /** Both wait here until the other one has come too; then they go on at the same moment. */
  const gate = (name: string, d: Partial<Deed> = {}, most = 9): Deed => {
    if (!gates.includes(name)) gates.push(name);
    return { id: name, action: null, look: "mate", seconds: most, until: () => clock - (met.get(name) ?? -9) < 0.3, ...d };
  };
  const listen = (name: string, seconds: number, more: Partial<Deed> = {}): Deed => ({ id: name, action: null, seconds, look: "mate", face: "happy", ...more });

  const scripts: Record<string, Script> = {};
  /** What the small things do while a deed runs: t = its seconds so far. */
  const moves: Record<string, (t: number) => void> = {};

  /* ---------------- 打卡拍照 ---------------- */
  {
    const t0 = new Body(0.08, 0.3, 0), s0 = new Body(0.72, 0.3, 0);
    const ft = t0.to(LENS[0], LENS[2]), fs = s0.to(LENS[0], LENS[2]);
    const POSE = 4.6;
    const cam: P3 = [-1.18, 1.05, 3.12];
    const pose = (name: string, action: Deed["action"], more: Partial<Deed>): Deed => ({ id: `pose-${name}`, action, seconds: POSE, look: LENS, face: "smile", ...more });
    const [ta, sa]: [Point, Point] = [[-1.02, 4.1], [-0.58, 3.62]];
    scripts["main.tuan"] = { stops: [
      { at: t0.spot, facing: ft, do: [
        gate("photo-ready", { action: "talk" }),
        pose("wave", "wave", { facing: ft }), pose("cheer", "cheer", { facing: ft }),
        pose("hands", "holdHands", { facing: ft + 0.35, hand: [0.4, 0.68, 0.42], grab: { l: [0.385, 0.68, 0.42] } }),
        pose("five", "highFive", { facing: PI / 2 - 0.35, hand: [0.4, 1.12, 0.46] }),
      ] },
      { at: [0.14, 0.34], facing: PI / 2 - 0.25, do: [pose("hug", "hug", { face: "love", hand: [0.62, 0.86, 0.42] })] },
      { at: ta, facing: Math.atan2(cam[0] - ta[0], cam[2] - ta[1]), do: [gate("photo-look", { look: cam }), { id: "photo-see", action: "talk", seconds: 4, look: cam }, { id: "photo-good", action: "cheer", seconds: 2.4, look: "mate" }] },
    ] };
    scripts["main.shu"] = { stops: [
      { at: s0.spot, facing: fs, do: [
        gate("photo-ready", { action: "wave", look: LENS }),
        pose("wave", "cheer", { facing: fs }), pose("cheer", "wave", { facing: fs }),
        pose("hands", "holdHands", { facing: fs - 0.35, hand: [0.4, 0.68, 0.42], grab: { r: [0.415, 0.68, 0.42] } }),
        pose("five", "highFive", { facing: -PI / 2 + 0.35, hand: [0.4, 1.12, 0.46] }),
      ] },
      { at: [0.66, 0.34], facing: -PI / 2 + 0.25, do: [pose("hug", "hug", { face: "love", hand: [0.18, 0.86, 0.42] })] },
      { at: sa, facing: Math.atan2(cam[0] - sa[0], cam[2] - sa[1]), do: [gate("photo-look", { look: cam }), listen("photo-see", 4, { look: cam }), { id: "photo-good", action: "talk", seconds: 2.4, look: "mate" }] },
    ] };
  }

  /* ---------------- 沙灘坐坐 / 曬太陽 ---------------- */
  {
    const T = new Body(-4.05, 1.96, -1.92, 0.03), S = new Body(-4.36, 2.8, -1.92, 0.03);
    const both = mid(T.at(0, 0.2, 0.16), S.at(0, 0.2, 0.16));
    scripts["rest.tuan"] = { stops: [{ do: [
      gate("rest-ready"),
      { id: "rest-talk", action: "talk", seconds: 5, look: "mate" },
      { id: "rest-sand", action: "wipe", seconds: 6, hand: T.at(-0.44, 0.02, 0.16), grab: { r: stir(T.at(-0.44, 0.02, 0.16), 0.06, 0.05, 0.55) } },
      { id: "rest-boat", action: null, seconds: 4.6, look: boat, face: "excited", grab: { r: point(T, -1, 0.39, boat) } },
      listen("rest-hear", 4),
      { id: "rest-hands", action: "holdHands", seconds: 6.5, hand: both, grab: { l: rub(both, [0, 0.012, 0], 0.4) }, look: boat, face: "happy" },
    ] }] };
    scripts["rest.shu"] = { stops: [{ do: [
      gate("rest-ready"),
      listen("rest-talk", 5),
      { id: "rest-sand", action: "wipe", seconds: 6, hand: S.at(0.44, 0.02, 0.16), grab: { l: rub(S.at(0.44, 0.02, 0.16), [0.07, 0, 0.05], 0.7) } },
      listen("rest-boat", 4.6, { look: boat, face: "surprised" }),
      { id: "rest-hear", action: "talk", seconds: 4, look: "mate" },
      { id: "rest-hands", action: "holdHands", seconds: 6.5, hand: both, grab: { r: rub(both, [0, 0.012, 0], 0.4) }, look: "mate", face: "love" },
    ] }] };

    /* first the sun cream out of the basket, then they lie down */
    const s0 = new Body(-4.08, 4.32, 3.02), t0 = new Body(-4.68, 4.36, PI / 2);
    const sm = s0.turned(s0.to(t0.x, t0.z));
    const nose: P3 = [t0.x + 0.17, 1.05, t0.z];
    const bottle = { l: L.cream.grip(0, 0.05, 0) as Mark };
    const hold = sm.at(0.13, 0.7, 0.27);
    const rubArm = rub(sm.at(0.12, 0.8, 0.2), [0.03, 0.05, 0.04], 1.1);
    scripts["sunbathe.shu"] = {
      first: [{ at: s0.spot, facing: s0.f, do: [
        { id: "cream-get", action: "pickUp", seconds: 1.9, pose: "crouch", hand: [-4.03, 0.29, 3.84], grab: bottle },
        { id: "cream-squeeze", action: null, seconds: 1.6, facing: sm.f, grab: { ...bottle, r: L.cream.grip(0, 0.13, 0) }, look: L.cream.grip(0, 0.08, 0) },
        { id: "cream-arm", action: null, seconds: 3.4, facing: sm.f, grab: { ...bottle, r: rubArm }, look: rubArm },
        { id: "cream-nose", action: null, seconds: 2.6, facing: sm.f, grab: { ...bottle, r: rub(nose, [0, 0.03, 0.03], 1) }, look: nose, face: "laugh" },
        { id: "cream-back", action: "putDown", seconds: 1.8, pose: "crouch", hand: [-4.03, 0.29, 3.84], grab: { l: only(L.cream.grip(0, 0.05, 0), () => since("shu") < 1.1) } },
      ] }],
      stops: [{ do: [
        { id: "sun-doze", action: null, seconds: 7, face: "sleep" },
        { id: "sun-talk", action: "talk", seconds: 4, look: "mate" },
        { id: "sun-doze", action: null, seconds: 8, face: "sleep" },
        { id: "sun-stretch", action: "stretch", seconds: 4, face: "happy" },
      ] }],
    };
    const cheek = (s: 1 | -1) => rub(t0.at(s * 0.1, 1.05, 0.16), [0.01, 0.03, 0.02], 1.2, s * 0.25);
    scripts["sunbathe.tuan"] = {
      first: [{ at: t0.spot, facing: t0.f, do: [
        { id: "cream-wait", action: "talk", seconds: 9, look: "mate", until: () => ["cream-arm", "cream-nose", "cream-back"].includes(id("shu")) },
        { id: "cream-nosed", action: null, seconds: 6, look: "mate", face: "laugh", until: () => id("shu") === "cream-back" },
        { id: "cream-face", action: null, seconds: 2.8, grab: { l: cheek(1), r: cheek(-1) }, look: "mate" },
      ] }],
      stops: [{ do: [
        { id: "sun-doze", action: null, seconds: 6, face: "sleep" },
        { id: "sun-stretch", action: "stretch", seconds: 4, face: "happy" },
        { id: "sun-talk", action: "talk", seconds: 4.5, look: "mate" },
        { id: "sun-doze", action: null, seconds: 8.5, face: "sleep" },
      ] }],
    };
    moves["cream-get"] = (t) => (t < 0.8 ? L.cream.home() : L.cream.to(by(s0, 0.12, 0.4, 0.36)).turned(0, s0.f));
    moves["cream-squeeze"] = moves["cream-arm"] = moves["cream-nose"] = (t) => { L.cream.to(hold, 5).turned(0, sm.f, t < 1.5 ? 0.5 : 0.2); };
    moves["cream-back"] = (t) => { if (t > 0.4) L.cream.home(5); else L.cream.to(by(s0, 0.12, 0.4, 0.36), 6); };
  }

  /* ---------------- 營火 ---------------- */
  {
    const T = new Body(-5.08, 5.74, 0.08), S = new Body(-4.54, 5.7, 0.08);
    const at = new Body(-5.63, 6.95, -PI / 2);
    const east = at.turned(at.to(FIRE[0], FIRE[2]));
    const middle: P3 = [FIRE[0], 0.4, FIRE[2]];
    const ends = (b: Body) => { const c = Math.cos(b.f) * 0.12, s = -Math.sin(b.f) * 0.12; return { l: L.log.beside(c, 0.01, s) as Mark, r: L.log.beside(-c, 0.01, -s) as Mark }; };
    const thrown = () => since("tuan") < 0.85;
    const throwing = ends(east);
    const warm = (b: Body, up: number, more: Partial<Deed> = {}): Deed => ({
      id: "fire-warm", action: null, seconds: 5, look: middle, face: "happy",
      grab: { l: rub(b.at(0.12, up, 0.4), [0, 0.02, 0.02], 0.35), r: rub(b.at(-0.12, up, 0.4), [0, 0.02, 0.02], 0.35, 0.3) }, ...more,
    });
    const roast = (b: Body, n: 1 | 2): Deed[] => {
      const k = n === 1 ? "r" : "l", o = n === 1 ? "l" : "r";
      const stick = n === 1 ? L.stick1 : L.stick2, sweet = n === 1 ? h.sweet1 : h.sweet2, side = n === 1 ? -1 : 1;
      const who: Who = n === 1 ? "tuan" : "shu";
      // taken higher up while it stands in the sand, at its handle afterwards
      const v = new THREE.Vector3();
      let up = 0.36;
      const grip: Mark = () => {
        const d = id(who);
        up += ((d === `stick-${n}` && since(who) < 0.9) || d === `stick-back-${n}` ? 0.36 - up : -up) * 0.07;
        return v.set(0, 0, up).applyQuaternion(stick.o.quaternion).add(stick.o.position).setX(v.x + ox).setZ(v.z + oz);
      };
      const tip = stick.grip(0, 0, STICK - 0.03), beyond = stick.grip(0, 0.05, STICK - 0.08);
      const held = b.at(side * 0.12, 0.64, 0.36), low = b.at(side * 0.14, 0.62, 0.23);
      const yaw = Math.atan2(FIRE[0] - held[0], FIRE[2] - held[2]);
      const inward = b.f - side * 1.35;
      moves[`stick-${n}`] = (t) => { if (t < 0.8) stick.home(); else stick.to(low, 6).turned(-0.55, inward); };
      moves[`sweet-${n}`] = (t) => { stick.to(low, 6).turned(-0.35, inward); if (t > 1.1) sweet.scale.setScalar(1); };
      moves[`roast-${n}`] = (t) => { stick.to(held, 5).turned(0.13 + 0.03 * Math.sin(t * 1.3), yaw, t * 0.8); };
      moves[`eat-${n}`] = (t) => {
        const near = bump(0.9, 1.5, 3.2, 3.8, t);
        stick.to(by(b, side * 0.13, 0.62 - 0.07 * near, 0.42 - 0.02 * near), 6).turned(-0.6 - 0.45 * near, b.f + PI - side * 0.2);
        if (t > 2.4) sweet.scale.setScalar(Math.max(0.001, 1 - (t - 2.4) * 1.6));
      };
      moves[`stick-back-${n}`] = (t) => { if (t > 0.2) stick.home(4); };
      return [
        { id: `stick-${n}`, action: null, seconds: 1.8, grab: { [k]: grip }, look: tip },
        { id: `sweet-${n}`, action: null, seconds: 1.9, grab: { [k]: grip, [o]: beyond }, look: tip },
        { id: `roast-${n}`, action: null, seconds: 7, grab: { [k]: grip }, look: tip },
        { id: `eat-${n}`, action: null, seconds: 4.6, grab: { [k]: grip }, look: tip, face: "chew" },
        { id: `stick-back-${n}`, action: null, seconds: 1.5, grab: { [k]: only(grip, () => since(who) < 1.1) }, look: tip },
      ];
    };
    scripts["campfire.tuan"] = {
      first: [{ at: at.spot, facing: at.f, do: [
        { id: "log-pick", action: "pickUp", seconds: 1.8, pose: "crouch", hand: [-6.02, 0.22, 6.92], grab: ends(at) },
        { id: "log-up", action: null, seconds: 1.3, facing: east.f, grab: throwing, look: middle },
        { id: "log-throw", action: "putDown", seconds: 1.7, facing: east.f, hand: east.at(0, 0.62, 0.42), grab: { l: only(throwing.l, thrown), r: only(throwing.r, thrown) }, look: middle },
        warm(east, 0.72, { facing: east.f, seconds: 3.6 }),
      ] }],
      stops: [{ do: [warm(T, 0.78), ...roast(T, 1), { id: "fire-talk", action: "talk", seconds: 5, look: "mate" }, listen("fire-hear", 3.5)] }],
    };
    scripts["campfire.shu"] = { stops: [{ do: [
      warm(S, 0.76, { seconds: 4.5 }), { id: "fire-talk", action: "talk", seconds: 5, look: "mate" }, ...roast(S, 2), listen("fire-hear", 4),
    ] }] };
    moves["log-pick"] = (t) => { if (t < 0.8) L.log.home(); else L.log.to(by(at, 0, 0.42, 0.33), 6); };
    moves["log-up"] = () => { L.log.to(by(east, 0, 0.66, 0.3), 5).turned(0, east.f + PI / 2); };
    const lets = east.at(0, 0.58, 0.44), ember: P3 = [FIRE[0] - 0.08, 0.22, FIRE[2] + 0.02];
    moves["log-throw"] = (t) => {
      if (t < 0.85) L.log.to(by(east, 0, 0.66 - 0.08 * ramp(0, 0.4, t), 0.26 + 0.18 * ramp(0.4, 0.8, t)), 10);
      else {
        const k = ramp(0.8, 1.35, t), q = between2(lets, ember, k);
        q[1] += 0.45 * k * (1 - k);
        L.log.to(q, 22).turned(0.35 * k, east.f + PI / 2 - 0.8 * k);
        if (inFire < 0) inFire = 0;
      }
    };
  }

  /* ---------------- 看海 ---------------- */
  {
    const T = new Body(-1.75, -1.19, SEAWARD, -0.02), S = new Body(-1.1, -1.38, SEAWARD, -0.02);
    const [ax, az] = shorePoint(-1.98, -0.32), [bx, bz] = shorePoint(-1.12, -0.32);
    const Tw = new Body(ax, az, SEAWARD, p.heightAt(ax, az)), Sw = new Body(bx, bz, SEAWARD, p.heightAt(bx, bz));
    const tm = T.turned(T.to(S.x, S.z)), sm = S.turned(S.to(T.x, T.z));
    const home: P3 = [-0.93, p.heightAt(-0.93, -1.74) + 0.03, -1.74];
    const down = S.turned(S.to(home[0], home[2]));
    const between = mid(tm.at(0, 0.74, 0), sm.at(0, 0.74, 0));
    const ear = tm.at(-0.17, 1.08, 0.05);
    const hold = L.shell.grip(0, 0, 0);
    /** Throws water with both hands: under the surface, then up and over to the other one. */
    const scoop = (b: Body, side: 1 | -1) => {
      const v = new THREE.Vector3(), a = b.at(side * 0.13, WATER_Y - b.y + 0.05, 0.34), c = b.at(side * 0.16, 0.62, 0.4);
      return () => { const k = splash(clock); return v.set(ox + a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k, oz + a[2] + (c[2] - a[2]) * k); };
    };
    const throwIt = (who: Who, b: Body): Deed => ({ id: `splash-${who}`, action: null, seconds: 4.8, pose: "crouch", facing: b.f, grab: { l: scoop(b, 1), r: scoop(b, -1) }, look: "mate", face: "laugh", effects: SWIM });
    const wet: Deed = { id: "splashed", action: "cheer", seconds: 4.8, facing: "mate", look: "mate", face: "laugh", effects: SWIM };
    scripts["sea.tuan"] = { stops: [
      { at: T.spot, facing: T.f, do: [
        gate("sea-ready", { effects: SWIM }),
        { id: "sea-boat", action: null, seconds: 5, look: boat, face: "excited", grab: { r: point(T, -1, 0.9, boat) } },
        listen("shell-watch", 3.6, { facing: tm.f }),
        listen("shell-show", 2.6, { facing: tm.f, look: hold, face: "surprised" }),
        { id: "shell-give", action: "giveCup", seconds: 2, facing: tm.f, hand: between, grab: { r: hold }, look: hold },
        { id: "shell-ear", action: null, seconds: 4.4, facing: tm.f, grab: { r: hold }, look: "mate", face: "surprised" },
        { id: "shell-return", action: "giveCup", seconds: 2, facing: tm.f, hand: between, grab: { r: only(hold, () => since("tuan") < 1.3) }, look: hold },
        { id: "sea-talk", action: "talk", seconds: 3.4, facing: tm.f, look: "mate" },
      ] },
      { at: Tw.spot, facing: Tw.f, do: [gate("wet-ready", { effects: SWIM }), throwIt("tuan", Tw), wet] },
    ] };
    scripts["sea.shu"] = { stops: [
      { at: S.spot, facing: S.f, do: [
        gate("sea-ready", { effects: SWIM }),
        listen("sea-boat", 5, { look: boat, face: "surprised" }),
        { id: "shell-find", action: "pickUp", seconds: 3.6, pose: "crouch", facing: down.f, hand: home, grab: { r: only(hold, () => since("shu") > 0.5) }, look: hold },
        { id: "shell-show", action: "talk", seconds: 2.6, facing: sm.f, grab: { r: hold }, look: "mate" },
        { id: "shell-give", action: "giveCup", seconds: 2, facing: sm.f, hand: between, grab: { r: only(hold, () => since("shu") < 1.3) }, look: hold },
        { id: "shell-ear", action: "talk", seconds: 4.4, facing: sm.f, look: "mate" },
        { id: "shell-return", action: "giveCup", seconds: 2, facing: sm.f, hand: between, grab: { r: only(hold, () => since("shu") > 0.7) }, look: hold },
        { id: "shell-down", action: "putDown", seconds: 3.4, pose: "crouch", facing: down.f, hand: home, grab: { r: only(hold, () => since("shu") < 2.2) }, look: hold },
      ] },
      { at: Sw.spot, facing: Sw.f, do: [gate("wet-ready", { effects: SWIM }), wet, throwIt("shu", Sw)] },
    ] };
    moves["shell-find"] = (t) => { if (t < 1.7) L.shell.home(); else L.shell.to(t < 2.7 ? by(down, -0.1, 0.42, 0.34) : by(down, -0.08, 0.72, 0.28), 5).turned(0.5, down.f); };
    moves["shell-show"] = () => { L.shell.to(by(sm, -0.06, 0.8, 0.3), 5).turned(0.7, sm.f + PI); };
    moves["shell-give"] = (t) => { if (t < 1.3) L.shell.to(between, 5); else L.shell.to(by(tm, -0.08, 0.84, 0.28), 5); };
    moves["shell-ear"] = (t) => { const k = bump(0.4, 1, 3.4, 4.1, t); L.shell.to(between2(by(tm, -0.1, 0.84, 0.28), ear, k), 9).turned(0.6, tm.f, 1.2 * k); };
    moves["shell-return"] = (t) => { L.shell.to(t < 1.3 ? between : by(sm, -0.08, 0.78, 0.28), 5).turned(0.5, sm.f); };
    moves["shell-down"] = (t) => { if (t < 1.1) L.shell.to(by(down, -0.1, 0.36, 0.36), 4); else L.shell.home(4); };
    /** The water that flies: from the hands in an arc towards the other one. */
    const from = [Tw, Sw].map((b) => b.at(0, 0.55, 0.5)), over = [Sw, Tw].map((b) => b.at(0, 0.35, 0.18));
    const fly = (i: 0 | 1) => (t: number): void => {
      const k = ((clock * FLICK) % 1 - 0.42) / 0.45;
      const on = k > 0 && k < 1 && t > 0.7;
      h.spray.visible = on;
      if (!on) return;
      const [a, c] = [from[i]!, over[i]!];
      h.spray.position.set(a[0] + (c[0] - a[0]) * k * 0.8, a[1] + (c[1] - a[1]) * k + 0.8 * k * (1 - k), a[2] + (c[2] - a[2]) * k * 0.8);
      h.spray.scale.setScalar(0.7 + 1.6 * k); h.spray.rotation.y = k * 2;
      p.foamAt.set(a[0], a[2], 0.18);
    };
    moves["splash-tuan"] = fly(0); moves["splash-shu"] = fly(1);
  }

  /* ---------------- 喝椰子 ---------------- */
  {
    const T = new Body(TX, TZ, TO_SELLER), S = new Body(SX, SZ, TO_SELLER), K = new Body(KX, KZ, -0.92);
    const tm = T.turned(T.to(S.x, S.z)), sm = S.turned(S.to(T.x, T.z));
    const seller = K.at(0, 1.14, 0);
    const put: P3 = [PUTX, TOP, PUTZ], got: P3 = [GOTX, TOP, GOTZ];
    const between = mid(tm.at(0, 0.7, 0), sm.at(0, 0.7, 0));
    /** Straw towards the face. */
    const straw = (b: Body) => b.f + PI / 2;
    const chest = (o: Loose, b: Body, rate = 7) => o.to(by(b, 0, 0.6, 0.255), rate).turned(0, straw(b));
    const sip = (o: Loose, b: Body, k: number) => o.to(by(b, 0, 0.6 + 0.2 * k, 0.255), 9).turned(-0.1 * k, straw(b));
    const c1t = around(L.coco1, tm), c1s = around(L.coco1, sm), c2t = around(L.coco2, tm), c1f = around(L.coco1, T), c2f = around(L.coco2, T);
    const on = L.coco1.beside(0, 0.12, 0), on2 = L.coco2.beside(0, 0.12, 0);
    const back = (n: 1 | 2): ((t: number) => void) => (t) => { const o = n === 1 ? L.coco1 : L.coco2; if (t < 1.4) o.to(got, 6).turned(0, straw(T)); else if (t < 2) o.to(put, 5); };
    scripts["stall.tuan"] = { stops: [{ at: T.spot, facing: T.f, do: [
      gate("st-hi", { action: "wave", look: seller }),
      { id: "st-order", action: "talk", seconds: 3.4, look: seller },
      { id: "st-pay", action: "phone", seconds: 3.6, face: "happy" },
      { id: "st-take1", action: "pickUp", seconds: 1.9, hand: got, grab: c1f, look: on },
      { id: "st-give1", action: "giveCup", seconds: 2.4, facing: tm.f, hand: between, grab: { l: only(c1t.l, () => since("tuan") < 1.6), r: only(c1t.r, () => since("tuan") < 1.6) }, look: "mate" },
      { id: "st-take2", action: "pickUp", seconds: 2.2, facing: T.f, hand: got, grab: c2f, look: on2 },
      { id: "st-sip", action: null, seconds: 4.6, facing: tm.f, grab: c2t, look: "mate", face: "happy" },
      { id: "st-clink", action: null, seconds: 2.6, facing: tm.f, grab: c2t, look: "mate", face: "laugh" },
      { id: "st-sip", action: null, seconds: 4.6, facing: tm.f, grab: c2t, look: "mate", face: "happy" },
      { id: "st-chat", action: "talk", seconds: 3.6, facing: tm.f, grab: c2t, look: "mate" },
      { id: "st-back2", action: "putDown", seconds: 2.4, facing: T.f, hand: got, grab: { l: only(c2f.l, () => since("tuan") < 1.3), r: only(c2f.r, () => since("tuan") < 1.3) }, look: on2 },
      { id: "st-hand1", action: "giveCup", seconds: 2.4, facing: tm.f, hand: between, grab: { l: only(c1t.l, () => since("tuan") > 0.7), r: only(c1t.r, () => since("tuan") > 0.7) }, look: on },
      { id: "st-back1", action: "putDown", seconds: 2.4, facing: T.f, hand: got, grab: { l: only(c1f.l, () => since("tuan") < 1.3), r: only(c1f.r, () => since("tuan") < 1.3) }, look: on },
      { id: "st-thanks", action: "talk", seconds: 3, facing: T.f, look: seller },
    ] }] };
    scripts["stall.shu"] = { stops: [{ at: S.spot, facing: S.f, do: [
      gate("st-hi", { look: seller, action: "talk" }),
      listen("st-order", 3.4, { look: world([PUTX, 1.0, PUTZ]) }),
      { id: "st-pay", action: "talk", seconds: 3.6, look: seller },
      listen("st-take1", 1.9, { look: on }),
      { id: "st-give1", action: "giveCup", seconds: 2.4, facing: sm.f, hand: between, grab: { l: only(c1s.l, () => since("shu") > 0.8), r: only(c1s.r, () => since("shu") > 0.8) }, look: on },
      { id: "st-take2", action: null, seconds: 2.2, facing: sm.f, grab: c1s, look: "mate", face: "happy" },
      { id: "st-sip", action: null, seconds: 4.6, facing: sm.f, grab: c1s, look: "mate", face: "happy" },
      { id: "st-clink", action: null, seconds: 2.6, facing: sm.f, grab: c1s, look: "mate", face: "laugh" },
      { id: "st-sip", action: null, seconds: 4.6, facing: sm.f, grab: c1s, look: "mate", face: "happy" },
      { id: "st-chat", action: null, seconds: 3.6, facing: sm.f, grab: c1s, look: "mate", face: "laugh" },
      { id: "st-back2", action: null, seconds: 2.4, facing: sm.f, grab: c1s, look: on2 },
      { id: "st-hand1", action: "giveCup", seconds: 2.4, facing: sm.f, hand: between, grab: { l: only(c1s.l, () => since("shu") < 1.4), r: only(c1s.r, () => since("shu") < 1.4) }, look: on },
      listen("st-back1", 2.4, { facing: S.f, look: seller }),
      { id: "st-thanks", action: "wave", seconds: 3, facing: S.f, look: seller },
    ] }] };
    moves["st-pay"] = (t) => { if (t < 0.7) L.coco1.home(); else if (t < 2) L.coco1.to(pt(put[0], TOP + 0.1 * bump(0.7, 1, 1.3, 1.7, t), put[2]), 6).turned(0, straw(K)); else L.coco1.to(got, 3.2).turned(0, straw(T)); };
    moves["st-take1"] = (t) => { if (t < 0.6) L.coco1.to(got); else chest(L.coco1, T); };
    moves["st-give1"] = (t) => {
      if (t < 1.4) L.coco1.to(between, 6); else chest(L.coco1, sm);
      if (t < 0.5) L.coco2.home(); else if (t < 1.6) L.coco2.to(pt(put[0], TOP + 0.1 * bump(0.5, 0.8, 1.1, 1.5, t), put[2]), 6); else L.coco2.to(got, 3.2).turned(0, straw(T));
    };
    moves["st-take2"] = (t) => { chest(L.coco1, sm); if (t < 0.9) L.coco2.to(got); else chest(L.coco2, T); };
    moves["st-sip"] = (t) => { sip(L.coco2, tm, bump(0.4, 1.1, 3.1, 3.8, t)); sip(L.coco1, sm, bump(0.7, 1.4, 3.6, 4.2, t)); };
    moves["st-clink"] = (t) => {
      const k = bump(0.3, 0.9, 1.5, 2.2, t), touch = 0.02 * Math.max(0, Math.sin(t * 7));
      L.coco2.to(between2(by(tm, 0, 0.6, 0.255), pt(between[0] + (T.x - S.x) * (0.185 - touch), 0.82, between[2] + (T.z - S.z) * (0.185 - touch)), k), 8).turned(0, straw(tm));
      L.coco1.to(between2(by(sm, 0, 0.6, 0.255), pt(between[0] - (T.x - S.x) * (0.185 - touch), 0.82, between[2] - (T.z - S.z) * (0.185 - touch)), k), 8).turned(0, straw(sm));
    };
    moves["st-chat"] = () => { chest(L.coco1, sm); chest(L.coco2, tm); };
    moves["st-back2"] = (t) => { chest(L.coco1, sm); back(2)(t); };
    moves["st-hand1"] = (t) => { if (t < 1.4) L.coco1.to(between, 5); else chest(L.coco1, tm); if (t > 0.4) L.coco2.home(5); };
    moves["st-back1"] = back(1);
    moves["st-thanks"] = (t) => { if (t > 0.4) L.coco1.home(5); };
  }

  /* ---------------- 堆沙堡 ---------------- */
  {
    const [tx, tz] = castle(0.93, 0.04), [sx, sz] = castle(-0.42, 0.8);
    const T = new Body(tx, tz, 0.25 - PI / 2), S = new Body(sx, sz, 0.25 + Math.atan2(0.3, -0.58));
    const on = (x: number, y: number, z: number): P3 => { const [a, b] = castle(x, z); return [a, y, b]; };
    // hers: the pail before her knees, sand from the right, turned over on the bank, a new little tower
    const front = S.at(0.12, 0, 0.29), over = on(-0.4, 0, 0.36), flag = on(0.08, 0.86, -0.1);
    const dig = S.at(-0.34, 0.06, 0.24), tip = S.at(0.06, 0.34, 0.27);
    const rim = around(L.pail, S, 0.112, 0.165), low = around(L.pail, S, 0.112, 0.06);
    /** The pail stands on its head: the hands stay where it is wide. */
    const flipped = () => (id("shu") === "sc-turn" && since("shu") > 1) || id("shu") === "sc-knock" || (id("shu") === "sc-lift" && since("shu") < 1.1);
    const pailL: Mark = () => (flipped() ? (low.l as () => THREE.Vector3)() : (rim.l as () => THREE.Vector3)());
    const pailR: Mark = () => (flipped() ? (low.r as () => THREE.Vector3)() : (rim.r as () => THREE.Vector3)());
    const spade = L.spade.grip(0, 0.27, 0);
    const c = (name: string, seconds: number, more: Partial<Deed>): Deed => ({ id: name, action: null, seconds, pose: "crouch", effects: SWIM, ...more });
    const e = (x: number, y: number, z: number) => on(x, y, z);
    const wallL = pat(e(0.43, 0.36, 0.2), 0.06, 1.5), wallR = pat(e(0.43, 0.34, -0.16), 0.06, 1.5, 0.5);
    const heapR = T.at(-0.28, 0.08, 0.24);
    /** A handful from beside him up onto the wall. */
    const handful = (() => { const v = new THREE.Vector3(), a = heapR, b = e(0.42, 0.42, -0.06); return () => { const k = lift(clock); return v.set(ox + a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + 0.1 * k * (1 - k), oz + a[2] + (b[2] - a[2]) * k); }; })();
    scripts["sandcastle.shu"] = { stops: [{ at: S.spot, facing: S.f, do: [
      { ...gate("sc-ready"), pose: "crouch", effects: SWIM },
      c("sc-pail", 2, { action: "pickUp", hand: L.pail.beside(0, 0.17, 0), grab: { l: pailL, r: pailR } }),
      c("sc-spade", 1.5, { action: "pickUp", hand: spade, grab: { r: spade, l: pailL } }),
      c("sc-dig", 7.2, { grab: { r: spade, l: pailL }, look: L.spade.grip(0, 0.05, 0) }),
      c("sc-lay", 1.3, { action: "putDown", hand: spade, grab: { r: only(spade, () => since("shu") < 0.9), l: pailL } }),
      c("sc-turn", 3, { grab: { l: pailL, r: pailR }, look: L.pail.beside(0, 0, 0) }),
      c("sc-knock", 2.4, { action: "wipe", hand: [over[0], 0.26, over[2]], grab: { r: pat([over[0], 0.235, over[2]], 0.07, 2), l: low.l }, look: L.pail.beside(0, 0, 0) }),
      c("sc-lift", 2, { grab: { l: pailL, r: only(pailR, () => since("shu") < 1) }, look: L.tower.beside(0, 0.1, 0) }),
      c("sc-smooth", 5, { action: "wipe", hand: [over[0], 0.2, over[2]], grab: { l: rub([over[0] + S.at(0.1, 0, 0)[0] - S.x, 0.15, over[2] + S.at(0.1, 0, 0)[2] - S.z], [0, 0.04, 0], 0.9), r: rub([over[0] + S.at(-0.1, 0, 0)[0] - S.x, 0.15, over[2] + S.at(-0.1, 0, 0)[2] - S.z], [0, 0.04, 0], 0.9, 0.5) }, look: L.tower.beside(0, 0.12, 0) }),
      c("sc-talk", 4, { action: "talk", look: "mate" }),
      c("sc-hooray", 3, { action: "cheer", look: "mate", face: "excited" }),
    ] }] };
    scripts["sandcastle.tuan"] = { stops: [{ at: T.spot, facing: T.f, do: [
      { ...gate("sc-ready"), pose: "crouch", effects: SWIM },
      c("sc-pat", 5, { action: "wipe", hand: e(0.43, 0.34, -0.16), grab: { l: wallL, r: wallR }, look: e(0.33, 0.3, 0.05) }),
      c("sc-handful", 6.2, { grab: { r: handful, l: e(0.43, 0.36, 0.2) }, look: handful }),
      c("sc-pat", 4.5, { action: "wipe", hand: e(0.43, 0.34, -0.16), grab: { l: wallL, r: wallR }, look: e(0.33, 0.3, 0.05) }),
      c("sc-see", 4.1, { action: "talk", look: "mate" }),
      c("sc-smooth", 5, { action: "wipe", hand: e(0.43, 0.3, -0.17), grab: { l: rub(e(0.43, 0.32, 0.18), [0, 0.05, 0], 0.8), r: rub(e(0.43, 0.3, -0.17), [0, 0.05, 0], 0.8, 0.5) }, look: e(0.35, 0.3, 0) }),
      c("sc-flag", 3.6, { look: flag, face: "excited", grab: { r: point(T, -1, 0.54, world(flag)) } }),
      c("sc-hooray", 3, { action: "cheer", look: "mate", face: "excited" }),
    ] }] };
    const hers = () => { L.pail.to(front, 6).turned(0, S.f); };
    moves["sc-pail"] = (t) => { if (t > 0.7) hers(); };
    moves["sc-spade"] = (t) => { hers(); if (t > 0.6) L.spade.to(by(S, -0.2, 0.2, 0.28), 6).turned(0.35, S.f); };
    moves["sc-dig"] = (t) => {
      hers();
      const q = (t % 2.4) / 2.4, k = bump(0.38, 0.6, 0.78, 0.98, q), into = bump(0.05, 0.2, 0.3, 0.42, q);
      const a = between2(dig, tip, k);
      L.spade.to(pt(a[0], a[1] - 0.05 * into + 0.1 * Math.sin(PI * k) * 0.5, a[2]), 14).turned(-0.35 * into, S.f, -0.5 + 0.2 * into + 1.75 * ramp(0.5, 0.68, q) * (1 - ramp(0.78, 0.95, q)));
      if (made > 0) made = Math.max(0, 1 - ramp(0.6, 4, t));
    };
    moves["sc-lay"] = (t) => { hers(); if (t > 0.2) L.spade.home(5); };
    moves["sc-turn"] = (t) => {
      const k = ramp(0.3, 1.3, t), u = ramp(1.9, 2.6, t);
      L.pail.to(pt(front[0] + (over[0] - front[0]) * k, 0.3 * Math.min(1, k * 2) + (0.215 - 0.3) * u, front[2] + (over[2] - front[2]) * k), 9).turned(0, S.f, PI * ramp(0.9, 1.9, t));
      if (t > 2.6) made = 1;
    };
    moves["sc-knock"] = () => { L.pail.to(pt(over[0], 0.215, over[2]), 12).turned(0, S.f, PI); };
    moves["sc-lift"] = (t) => { if (t < 0.9) L.pail.to(pt(over[0], 0.215 + 0.2 * ramp(0, 0.9, t), over[2]), 9).turned(0, S.f, PI); else L.pail.home(4); };
    moves["sc-smooth"] = () => { L.pail.home(5); };
    towerAt = over;
  }

  /* ---------------- 燈塔 ---------------- */
  {
    const T = new Body(5.15, -4.4, PI), S = new Body(5.85, -4.4, PI), P = new Body(4.95, -3.42, 0);
    const lamp = world(LAMP), tf = T.to(P.x, P.z), pf = P.to(T.x, T.z);
    const phone = mid(T.at(0, 0.95, 0), S.at(0, 0.95, 0), 0.62);
    scripts["lighthouse.tuan"] = { stops: [{ at: T.spot, facing: T.f, do: [
      gate("li-ready", { look: lamp }),
      { id: "li-point", action: null, seconds: 5, look: lamp, face: "excited", grab: { r: point(T, -1, 0.9, lamp) } },
      { id: "li-wait", action: "talk", seconds: 8, facing: tf, look: "mate", until: () => id("shu") === "li-photo" },
      { id: "li-pose1", action: "wave", seconds: 3.6, facing: tf, look: "mate", face: "happy" },
      { id: "li-pose2", action: "cheer", seconds: 3.6, facing: tf, look: "mate", face: "happy" },
      gate("li-back", { facing: 0.35 }),
      listen("li-see", 4.4, { facing: "mate", look: phone, face: "laugh" }),
      { id: "li-shot", action: "callVideo", seconds: 4.6, facing: T.to(LAMP[0], LAMP[2]), look: lamp },
      { id: "li-talk", action: "talk", seconds: 3.6, facing: "mate", look: "mate" },
    ] }] };
    scripts["lighthouse.shu"] = { stops: [
      { at: S.spot, facing: S.f, do: [
        gate("li-ready", { look: lamp }),
        listen("li-look", 3, { look: lamp, face: "surprised" }),
        { id: "li-yes", action: "talk", seconds: 2, look: "mate", facing: "mate" },
      ] },
      { at: P.spot, facing: pf, do: [{ id: "li-photo", action: "callVideo", seconds: 7.4, look: "mate" }] },
      { at: S.spot, facing: S.f, do: [
        gate("li-back", { facing: "mate", action: "phone" }),
        { id: "li-see", action: "phone", seconds: 4.4, facing: "mate" },
        { id: "li-lamp", action: null, seconds: 4.6, look: lamp, face: "excited" },
        listen("li-talk", 3.6, { facing: "mate" }),
      ] },
    ] };
  }

  /* ---------------- 入口 ---------------- */
  {
    const T = new Body(1.6, 6, PI), S = new Body(2.3, 6, PI);
    const seller: P3 = [KX, 1.14, KZ];
    scripts["entry.tuan"] = { stops: [{ at: T.spot, facing: 0.15, do: [
      gate("in-ready", { facing: PI, look: boat }, 5),
      { id: "in-breath", action: "stretch", seconds: 4.2, facing: PI, face: "happy" },
      { id: "in-boat", action: null, seconds: 4.4, facing: PI, look: boat, face: "excited", grab: { r: point(T, -1, 0.9, boat) } },
      { id: "in-talk", action: "talk", seconds: 4, facing: "mate", look: "mate" },
      listen("in-hear", 3.4, { facing: "mate" }),
    ] }] };
    scripts["entry.shu"] = { stops: [{ at: S.spot, facing: -0.15, do: [
      gate("in-ready", { facing: S.to(KX, KZ), look: seller }, 5),
      { id: "in-wave", action: "wave", seconds: 4.2, facing: S.to(KX, KZ), look: seller },
      listen("in-boat", 4.4, { facing: PI, look: boat, face: "surprised" }),
      listen("in-talk", 4, { facing: "mate" }),
      { id: "in-hear", action: "talk", seconds: 3.4, facing: "mate", look: "mate" },
    ] }] };
  }

  /* ------------------------------------------------------------------ */
  /* The others                                                          */
  /* ------------------------------------------------------------------ */
  const eyes = visitors.map(() => new THREE.Vector3());
  const people = p.people.map((q) => new Body(q.at.at[0], q.at.at[2], q.at.facing));
  const out: CastNow[] = p.people.map(() => ({ targets: {} }));
  const clear = (o: CastNow): CastNow => { o.action = null; o.look = undefined; o.face = null; o.heading = undefined; o.carry = null; o.drink = undefined; o.intensity = 1; o.hand = null; o.targets!.handL = o.targets!.handR = undefined; return o; };
  /** The nearer one of the two, when within reach of a greeting. */
  const near = (b: Body, far: number): 0 | 1 | -1 => {
    let best: 0 | 1 | -1 = -1, d = far;
    for (const i of [0, 1] as const) { const v = visitors[i]; const q = Math.hypot(v.x - ox - b.x, v.z - oz - b.z); if (q < d) { d = q; best = i; } eyes[i]!.set(v.x, v.y + 1.12, v.z); }
    return best;
  };
  const headTo = (b: Body, i: number, most: number): number => { const v = visitors[i]!, f = Math.atan2(v.x - ox - b.x, v.z - oz - b.z), d = Math.atan2(Math.sin(f - b.f), Math.cos(f - b.f)); return b.f + Math.max(-most, Math.min(most, d)); };
  const greeted: number[] = p.people.map(() => -99);
  /** True for a few seconds when somebody has just come near. */
  const hello = (i: number, who: number, t: number): boolean => {
    const g = greeted[i]!;
    if (who < 0) { if (g > 0 && t - g > 14) greeted[i] = -99; return false; }
    if (g < 0) greeted[i] = t;
    return t - greeted[i]! < 3;
  };
  const K = people[0]!;
  const cloth = stir(K.at(-0.05, 0.8, 0.33), 0.1, 0.06, 0.6), holdC1 = around(L.coco1, K), holdC2 = around(L.coco2, K), rest = K.at(0.22, 0.8, 0.26), restW = world(rest), rest2 = world(K.at(-0.22, 0.8, 0.26));
  const seaW = world([0.5, 0.6, -7]);
  const lean = () => { const g = out[0]!.targets!; g.handL = restW(); g.handR = rest2(); };
  const wipes = () => { const o = out[0]!, g = o.targets!; o.action = "wipe"; o.hand = cloth(); g.handR = o.hand; g.handL = restW(); };
  const holds = (h: { l?: Mark; r?: Mark }) => { const o = out[0]!, g = o.targets!; g.handL = (h.l as () => THREE.Vector3)(); g.handR = (h.r as () => THREE.Vector3)(); o.look = g.handR; };
  const keeper = (o: CastNow, t: number): void => {
    const d = rounds?.doing("tuan"), id = d?.id ?? "", s = d?.t ?? 0;
    const n = near(K, 5.2);
    if (step === "stall" && id.startsWith("st-")) {
      o.look = eyes[0]; o.face = "happy";
      if (id === "st-hi") o.action = "wave";
      else if (id === "st-order") { if (s < 1.6) lean(); else o.action = "talk"; }
      else if (id === "st-pay") { if (s < 2.15) { holds(holdC1); if (s > 0.6) { o.action = "putDown"; o.hand = o.look; } } else { lean(); o.look = eyes[0]; } }
      else if (id === "st-give1") { if (s < 1.75) { holds(holdC2); if (s > 0.4) { o.action = "putDown"; o.hand = o.look; } } else lean(); }
      else if (id === "st-take2") { o.action = "talk"; }
      else if (id === "st-take1") lean();
      else if (id === "st-back2") { if (s > 1.7) holds(holdC2); else { lean(); } }
      else if (id === "st-hand1") { if (s < 1.6) holds(holdC2); else lean(); }
      else if (id === "st-back1") { if (s > 1.7) holds(holdC1); else lean(); }
      else if (id === "st-thanks") { if (s < 1.6) holds(holdC1); else o.action = "wave"; }
      else if (id === "st-chat") { o.action = "talk"; o.look = eyes[1]; }
      else { wipes(); o.look = undefined; }
      return;
    }
    if (n >= 0 && (id === "in-wave" || rounds?.doing("shu")?.id === "in-wave" || hello(0, n, t))) { o.action = "wave"; o.intensity = 0.8; o.look = eyes[n]; o.face = "happy"; o.heading = headTo(K, n, 0.6); return; }
    const c = t % 27;
    if (c < 8) wipes();
    else if (c < 13) { holds(c < 10.5 ? holdC1 : holdC2); }
    else if (c < 19) { lean(); o.look = n >= 0 ? eyes[n] : seaW(); o.face = "happy"; }
    else if (c < 22.5) o.action = "stretch";
    else { lean(); o.look = seaW(); }
  };
  const F = people[1]!;
  const camL = world([-1.15 + 0.2 * Math.cos(0.5) - 0.085 * Math.sin(0.5), 1.02, 3.05 + 0.2 * Math.sin(0.5) + 0.085 * Math.cos(0.5)]);
  const camR = world([-1.15 - 0.2 * Math.cos(0.5) - 0.085 * Math.sin(0.5), 1.02, 3.05 - 0.2 * Math.sin(0.5) + 0.085 * Math.cos(0.5)]);
  const deck = world([0.4, 0.9, 0.3]);
  /** Both on the back of the camera. */
  const hands = () => { const g = out[1]!.targets!; g.handL = camR(); g.handR = camL(); };
  const photographer = (o: CastNow, t: number): void => {
    const d = rounds?.doing("tuan"), id = d?.id ?? "", s = d?.t ?? 0, g = o.targets!;
    if (step === "main") {
      near(F, 9);
      if (id.startsWith("pose-")) {
        o.look = eyes[id === "pose-cheer" ? 1 : 0]; o.face = "happy";
        if (s < 1.3) { o.action = "wave"; o.intensity = 0.8; g.handL = camR(); } else if (s < FLASH + 0.5) { hands(); o.look = deck(); } else o.action = "cheer";
      } else if (id.startsWith("photo-") && id !== "photo-ready") { const f = headTo(F, 1, 1.1); o.heading = f; o.look = eyes[s % 5 < 2.5 ? 1 : 0]; o.action = id === "photo-see" ? "talk" : null; o.face = "happy"; }
      else { hands(); o.look = deck(); }
      return;
    }
    const n = near(F, 2.6);
    if (n >= 0 && hello(1, n, t)) { o.action = "wave"; o.look = eyes[n]; o.heading = headTo(F, n, 1.6); o.face = "happy"; return; }
    if (n < 0) hello(1, -1, t);
    const c = (t + 7) % 34;
    if (c < 9) { hands(); o.look = seaW(); }
    else if (c < 14) { o.heading = F.f + 0.35; o.look = boat(); o.action = "talk"; if (n < 0) o.action = null; }
    else if (c < 18) o.action = "stretch";
    else if (c < 27) { hands(); o.look = deck(); }
    else { o.action = "phone"; }
  };
  const sunbather = (o: CastNow, t: number): void => {
    const n = near(people[2]!, 2.2);
    if (n >= 0 && hello(2, n, t)) { o.action = "wave"; o.intensity = 0.7; o.look = eyes[n]; o.face = "happy"; return; }
    if (n < 0) hello(2, -1, t);
    const c = t % 25;
    o.face = "sleep";
    if (c > 14 && c < 18) { o.action = "stretch"; o.face = "happy"; }
  };
  const G = people[3]!;
  const warmL = rub(G.at(0.12, 0.78, 0.4), [0, 0.02, 0.02], 0.35), warmR = rub(G.at(-0.12, 0.78, 0.4), [0, 0.02, 0.02], 0.35, 0.4), flameW = world([FIRE[0], 0.4, FIRE[2]]);
  const guest = (o: CastNow, t: number): void => {
    const n = near(G, 2.9), c = (t + 3) % 30;
    if (step === "campfire" && n >= 0) {
      const id = rounds?.doing("tuan")?.id ?? "";
      if (id === "log-throw") { o.action = "cheer"; o.look = flameW(); o.face = "happy"; return; }
      if (hello(3, n, t)) { o.action = "wave"; o.look = eyes[n]; return; }
      if (c < 9) { o.targets!.handL = warmL(); o.targets!.handR = warmR(); o.look = flameW(); o.face = "happy"; }
      else if (c < 15) { o.action = "talk"; o.look = eyes[0]; }
      else if (c < 20) { o.look = eyes[1]; o.face = "happy"; }
      else { o.action = "drink"; o.drink = "tea"; }
      if (c >= 15) o.carry = c >= 19 ? "cup" : null;
      return;
    }
    if (n >= 0 && hello(3, n, t)) { o.action = "wave"; o.look = eyes[n]; o.face = "happy"; return; }
    if (n < 0) hello(3, -1, t);
    o.carry = "cup";
    if (c < 14) { o.action = "drink"; o.drink = "tea"; } else o.look = c < 22 ? seaW() : undefined;
  };

  let burn = 0;
  const loose = Object.values(L);
  const calm = (): void => {
    for (const o of loose) o.home().now();
    h.sweet1.scale.setScalar(0.001); h.sweet2.scale.setScalar(0.001);
    h.spray.visible = false;
    made = 0;
    inFire = -1;
    h.log.scale.setScalar(1);
    p.foamAt.setY(99);
  };
  calm();
  return {
    scripts,
    meet(r) { rounds = r; },
    begin(next) { if (next !== step) calm(); step = next; if (next === "campfire") burn = Math.max(burn, 0.45); },
    tick(t, dt) {
      clock = t;
      const a = rounds?.doing("tuan"), b = rounds?.doing("shu");
      if (a && b && a.id === b.id && a.t > 0.45 && b.t > 0.45 && gates.includes(a.id)) met.set(a.id, t);
      h.spray.visible = false;
      p.foamAt.setY(99);
      if (a) moves[a.id]?.(a.t);
      if (b && b.id !== a?.id) moves[b.id]?.(b.t);
      for (const o of loose) o.update(dt);
      if (inFire >= 0) {
        inFire += dt;
        h.log.scale.setScalar(Math.max(0.001, 1 - ramp(12, 40, inFire)));
      }
      h.tower.position.set(towerAt[0], -0.17 * (1 - made), towerAt[2]);
      h.tower.visible = made > 0.01;
      const logBurns = step === "campfire" && !!a && !a.id.startsWith("log-");
      const goal = step === "campfire" ? (logBurns ? 1 : 0.6) : 0;
      burn += Math.max(-dt * 0.35, Math.min(dt * 0.35, goal - burn));
    },
    cast(i, t) {
      const o = clear(out[i]!);
      if (i === 0) keeper(o, t); else if (i === 1) photographer(o, t); else if (i === 2) sunbather(o, t); else if (i === 3) guest(o, t); else return null;
      return o;
    },
    flash() {
      const d = rounds?.doing("tuan") ?? null;
      const k = d?.id.startsWith("pose-") ? d.t - FLASH : -1;
      return k > 0 && k < 0.22 ? 1 - k / 0.22 : 0;
    },
    fire: () => burn,
  };
}
/** Seconds into a pose at which the picture is taken. */
const FLASH = 2.7;
/** Handfuls of water a second. */
const FLICK = 0.62;
const splash = (t: number): number => bump(0.3, 0.45, 0.6, 0.95, (t * FLICK) % 1);
const lift = (t: number): number => bump(0.25, 0.5, 0.68, 0.95, (t * 0.4) % 1);
