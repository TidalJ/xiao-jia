import * as THREE from "three";
import type { Stroke } from "./parts/characters/types";
import { goNow } from "./once";
import { LANES, POOL, WATER_Y } from "./parts/pool/dims";
import type { buildPlace as buildPool } from "./parts/pool/place";
import { WHO } from "./placesKit";
import { visitors, type Extra, type Mark, type RawPlace, type RoundsView, type Script, type SpotLive } from "./placesTypes";

/* ------------------------------------------------------------------ */
/* The swimming pool: what the two do in the water and beside it, and   */
/* how the lifeguard answers. All numbers in the pool's axes.           */
/* ------------------------------------------------------------------ */

type Pool = ReturnType<typeof buildPool>;
type I = 0 | 1;
const PI = Math.PI;
const TAU = PI * 2;
const E = PI / 2; // looking to +x
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/* ---- lengths in the front lane: side by side, each on their own half ---- */
/** Their two lines. */
const LINE = [LANES.z[4]! - 0.38, LANES.z[4]! + 0.36] as const;
/** Where the hips are at the rope end, at the wall with the arms stretched, and upright at the wall. */
const ROPE_X = LANES.x0 + 0.9;
const TOUCH_X = POOL.x1 - 0.85;
const REST_X = POOL.x1 - 0.47;
const PACE = 0.62;
const CRAWL: readonly Stroke[] = ["free", "breast"];
/** Upright at the wall they look at each other, half turned to it; and which way round they turn. */
const REST_YAW = [0.5, PI - 0.5] as const;
const ROUND = [0, PI] as const;
/** So long they catch their breath together, and so long one waits for the other. */
const BREATHER = 7;
const PATIENCE = 12;
/** So often up and down, then they stay at the wall. */
const LAPS = 2;

/** One of them on the way up and down: starts where they come into the water. */
class Lane {
  /** "wait" = not in the lane; "wall" = catching their breath; "rope" = turning at the other end. */
  leg: "wait" | "out" | "wall" | "back" | "rope" = "wait";
  x: number;
  y = WATER_Y;
  yaw = E;
  v = 0;
  t = 0;
  /** How often they have come to the wall in this go; after the last time they stay there. */
  laps = 0;
  turn = goNow();
  readonly seat = new THREE.Object3D();
  constructor(readonly i: I, readonly start: number) {
    this.x = start;
    this.place();
  }
  get z(): number { return LINE[this.i]; }
  get stroke(): Stroke { return this.leg === "out" || this.leg === "back" ? CRAWL[this.i]! : "tread"; }
  private go(leg: Lane["leg"]): void {
    this.leg = leg;
    this.t = 0;
  }
  private place(): void {
    this.seat.position.set(this.x, this.y, this.z);
    this.seat.rotation.y = this.yaw;
  }
  /** v = where they are now, in the pool's axes. */
  step(dt: number, v: THREE.Vector3, mate: Lane): void {
    const off = Math.hypot(v.x - this.x, v.z - this.z);
    if (this.leg === "wait" || off > 0.7) {
      // the lane takes them over exactly where they are
      this.leg = "wait";
      this.x = this.start;
      this.yaw = E;
      this.v = 0;
      const far = Math.hypot(v.x - this.x, v.z - this.z);
      this.y = far < 1.2 ? v.y : WATER_Y;
      this.t = far < 0.05 ? this.t + dt : 0;
      this.laps = 0;
      if (this.t > 0.15) this.go("out");
      this.place();
      return;
    }
    this.t += dt;
    if (this.turn !== goNow()) {
      this.turn = goNow();
      if (this.laps >= LAPS) this.laps = 0;
    }
    this.y += (WATER_Y - this.y) * Math.min(1, dt * 6);
    const swim = (goal: number, dir: number) => {
      const left = (goal - this.x) * dir;
      this.v += (Math.min(PACE, 0.12 + Math.max(0, left) * 0.9) - this.v) * Math.min(1, dt * 1.6);
      this.x += dir * this.v * dt;
      return left < 0.02;
    };
    if (this.leg === "out") {
      this.yaw = E;
      if (swim(TOUCH_X, 1)) {
        this.laps++;
        this.go("wall");
      }
    } else if (this.leg === "wall") {
      this.v = 0;
      this.x += (REST_X - this.x) * Math.min(1, dt * 1.8);
      if (this.t > 0.5) this.yaw = REST_YAW[this.i];
      const coming = mate.leg === "out" && this.t < PATIENCE;
      const together = mate.leg === "wall" ? Math.min(this.t, mate.t) : this.t;
      if (!coming && this.laps < LAPS && together > BREATHER + this.i * 0.5) this.go("back");
    } else if (this.leg === "back") {
      this.yaw = -E;
      if (this.t > 0.7 && swim(ROPE_X, -1)) this.go("rope");
    } else {
      this.v = 0;
      this.yaw = this.t < 0.8 ? ROUND[this.i] : E;
      if (this.t > 1.7) this.go("out");
    }
    this.place();
  }
}

export function poolLife(raw: RawPlace, ox: number, oz: number): Extra {
  const p = raw as Pool;
  let rounds: RoundsView | null = null;
  let step: string | null = null;
  const S = p.spots;

  /* ---- where the two are: turned a little to each other, the swimmers on their own lines ---- */
  S["pool-tuan"]!.facing = 0.4; // the one further left
  S["pool-shu"]!.facing = -0.4;
  S["edge-tuan"]!.facing = 0.3;
  S["edge-shu"]!.facing = -0.3;
  const lanes = [new Lane(0, ROPE_X), new Lane(1, ROPE_X + 0.75)] as const;
  for (const l of lanes) {
    S[`swim-${WHO[l.i]}`]!.at = [l.start, WATER_Y, l.z];
    raw.group.add(l.seat);
  }

  /* ---- points that move, in world numbers ---- */
  const spare = Array.from({ length: 24 }, () => new THREE.Vector3());
  let used = 0;
  const vec = () => spare[used++ % spare.length]!;
  /** Height of the eyes over the point where somebody is, by what they do. */
  const EYE: Record<string, number> = { main: 0.35, swim: 0.2, wade: 0.2, edge: 0.78, rest: 1.0 };
  const mate = (i: I): Mark => {
    const v = vec();
    return () => (rounds?.here(WHO[1 - i]!) ? v.copy(visitors[1 - i]!).setY(visitors[1 - i]!.y + (EYE[rounds.doing(WHO[i]!)?.step ?? ""] ?? 1.18)) : null);
  };
  /** The swimmer who is nearest just now. */
  const swimmer = (i: I): Mark => {
    const v = vec();
    return () => {
      let best = Infinity;
      for (const f of p.swimmers) {
        const q = f.root.position;
        const d = Math.hypot(q.x + ox - visitors[i]!.x, q.z + oz - visitors[i]!.z);
        if (d < best) { best = d; v.set(q.x + ox, q.y + 0.12, q.z + oz); }
      }
      return best < 90 ? v : null;
    };
  };
  const guard: Mark = [p.guard.root.position.x, p.guard.root.position.y + 1.25, p.guard.root.position.z];
  const since = (i: I) => rounds?.doing(WHO[i]!)?.t ?? 0;
  /** Seconds for one throw of water. */
  const THROW = 1.05;
  /** The hand throws water at the other one: forward under the surface, up, back over it. */
  const throwing = (i: I, side: number): Mark => {
    const v = vec();
    return () => {
      const a = visitors[i]!;
      const b = visitors[1 - i]!;
      const d = Math.atan2(b.x - a.x, b.z - a.z);
      const q = (since(i) / THROW) * TAU - PI;
      const r = 0.31 + 0.1 * Math.cos(q);
      return v.set(a.x + Math.sin(d) * r + Math.cos(d) * 0.1 * side, WATER_Y + 0.05 + 0.13 * Math.sin(q), a.z + Math.cos(d) * r - Math.sin(d) * 0.1 * side);
    };
  };
  /** Both hands lift water and let it run out again. */
  const scooping = (i: I, side: number): Mark => {
    const v = vec();
    return () => {
      const a = visitors[i]!;
      const d = seats[i]!.rotation.y;
      const up = Math.max(0, Math.sin((since(i) / 2.1) * TAU - 1.2));
      return v.set(a.x + Math.sin(d) * 0.29 + Math.cos(d) * 0.05 * side, WATER_Y - 0.06 + 0.2 * up, a.z + Math.cos(d) * 0.29 - Math.sin(d) * 0.05 * side);
    };
  };
  const rim = (x: number): Mark => [x, 0.03, POOL.z0 - 0.04];

  /* ---- 泡水: on the bench under water. 小鼠 sits left, 小團 right, so that nobody has to pass the other ---- */
  const seen0 = swimmer(0);
  const seen1 = swimmer(1);
  const m0 = mate(0);
  const m1 = mate(1);
  const X0 = S["pool-shu"]!.at[0];
  const X1 = S["pool-tuan"]!.at[0];
  const scripts: Record<string, Script> = {
    "main.tuan": { stops: [{ do: [
      { id: "talk", action: "talk", seconds: 5, look: m0 },
      { id: "lean", action: null, seconds: 6, grab: { l: rim(X0 + 0.42) }, look: seen0 },
      { id: "tease", action: "cheer", seconds: 1.1, look: m0, face: "laugh", intensity: 0.8 },
      { id: "splash", action: null, seconds: 3.2, grab: { r: throwing(0, -1) }, look: m0, face: "laugh" },
      { id: "hit", action: "cheer", seconds: 1.4, look: m0, face: "surprised" },
      { id: "face", action: "toner", seconds: 2.6 },
      { id: "stretch", action: "stretch", seconds: 4.8 },
      { id: "listen", action: null, seconds: 4, look: m0 },
      { id: "wave", action: "wave", seconds: 2.6, look: seen0 },
      { id: "lean", action: null, seconds: 5, grab: { l: rim(X0 + 0.42) }, look: seen0 },
    ] }] },
    "main.shu": { stops: [{ do: [
      { id: "listen", action: null, seconds: 5, look: m1 },
      { id: "talk", action: "talk", seconds: 7.4, look: m1 },
      { id: "face", action: "toner", seconds: 3, face: "laugh" },
      { id: "splash", action: null, seconds: 3.2, grab: { l: throwing(1, 1) }, look: m1, face: "laugh" },
      { id: "win", action: "cheer", seconds: 1.6, look: m1, face: "laugh" },
      { id: "lean", action: null, seconds: 4.7, grab: { r: rim(X1 - 0.42) }, look: seen1 },
      { id: "talk", action: "talk", seconds: 4.2, look: m1 },
      { id: "watch", action: null, seconds: 2.6, look: seen1 },
      { id: "stretch", action: "stretch", seconds: 4 },
    ] }] },

    /* ---- 游泳: up and down, a talk at the wall with a hand on the rim ---- */
    "swim.tuan": { stops: [{ do: [
      { id: "swim", action: null, seconds: 60, until: () => lanes[0].leg === "wall" && lanes[0].t > 0.7 },
      { id: "puff", action: "toner", seconds: 1.8, when: () => lanes[0].leg === "wall" },
      { id: "wall", action: "talk", seconds: PATIENCE + BREATHER, grab: { l: [POOL.x1 + 0.03, 0.02, LINE[0] + 0.02] }, look: m0, until: () => lanes[0].leg !== "wall" },
    ] }] },
    "swim.shu": { stops: [{ do: [
      { id: "swim", action: null, seconds: 60, until: () => lanes[1].leg === "wall" && lanes[1].t > 0.7 },
      { id: "wall", action: "talk", seconds: 3.4, grab: { r: [POOL.x1 + 0.03, 0.02, LINE[1] - 0.02] }, look: m1, when: () => lanes[1].leg === "wall", until: () => lanes[1].leg !== "wall" },
      { id: "puff", action: "toner", seconds: 1.8, when: () => lanes[1].leg === "wall", until: () => lanes[1].leg !== "wall" },
      { id: "wall", action: "talk", seconds: PATIENCE + BREATHER, grab: { r: [POOL.x1 + 0.03, 0.02, LINE[1] - 0.02] }, look: m1, when: () => lanes[1].leg === "wall", until: () => lanes[1].leg !== "wall" },
    ] }] },

    /* ---- 玩水: a water fight in the shallows ---- */
    "wade.tuan": { stops: [{ do: [
      { id: "talk", action: "talk", seconds: 3.4, look: m0 },
      { id: "splash", action: null, seconds: 4.2, grab: { l: throwing(0, 1), r: throwing(0, -1) }, look: m0, face: "laugh" },
      { id: "win", action: "cheer", seconds: 1.8, look: m0, face: "laugh" },
      { id: "face", action: "toner", seconds: 3.4 },
      { id: "wave", action: "wave", seconds: 2.4, look: m0 },
      { id: "scoop", action: null, seconds: 4.2, grab: { l: scooping(0, 1), r: scooping(0, -1) } },
      { id: "stretch", action: "stretch", seconds: 3.4 },
      { id: "watch", action: null, seconds: 3.2, look: seen0 },
    ] }] },
    "wade.shu": { stops: [{ do: [
      { id: "listen", action: null, seconds: 3.4, look: m1 },
      { id: "hit", action: "cheer", seconds: 1.6, look: m1, face: "surprised" },
      { id: "face", action: "toner", seconds: 2.6, face: "laugh" },
      { id: "splash", action: null, seconds: 4.2, grab: { l: throwing(1, 1), r: throwing(1, -1) }, look: m1, face: "laugh" },
      { id: "win", action: "cheer", seconds: 1.8, look: m1, face: "laugh" },
      { id: "scoop", action: null, seconds: 4.2, grab: { l: scooping(1, 1), r: scooping(1, -1) } },
      { id: "talk", action: "talk", seconds: 5, look: m1 },
      { id: "wave", action: "wave", seconds: 3.2, look: seen1 },
    ] }] },

    /* ---- 池邊坐: the feet kick in the water all the time, now and then hard ---- */
    "edge.tuan": { stops: [{ do: [
      { id: "talk", action: "talk", seconds: 5, look: m0 },
      { id: "kick", action: null, seconds: 5, look: [S["edge-shu"]!.at[0], -0.1, POOL.z0 + 0.35], face: "happy" },
      { id: "wave", action: "wave", seconds: 2.6, look: seen0 },
      { id: "listen", action: null, seconds: 4.5, look: m0 },
      { id: "laugh", action: "cheer", seconds: 1.6, look: m0, face: "laugh" },
      { id: "stretch", action: "stretch", seconds: 4.5 },
      { id: "watch", action: null, seconds: 4, look: seen0 },
    ] }] },
    "edge.shu": { stops: [{ do: [
      { id: "listen", action: null, seconds: 5, look: m1 },
      { id: "kick", action: null, seconds: 5, look: [S["edge-tuan"]!.at[0], -0.1, POOL.z0 + 0.35], face: "happy" },
      { id: "watch", action: null, seconds: 2.6, look: seen1 },
      { id: "talk", action: "talk", seconds: 6.1, look: m1 },
      { id: "kick", action: null, seconds: 4.5, look: [S["edge-tuan"]!.at[0], -0.1, POOL.z0 + 0.35] },
      { id: "wave", action: "wave", seconds: 4, look: seen1 },
    ] }] },

    /* ---- 躺椅: 小團 takes a drink from the little table, 小鼠 her book out of the bag beside the lounger ---- */
    "rest.tuan": {
      first: [{ at: [-2.5, -5.2], facing: PI, do: [
        { id: "take-drink", action: "pickUp", seconds: 1.3, hand: [-2.53, 0.45, -5.77] },
        { id: "take-drink", action: "pickUp", seconds: 1, hand: [-2.53, 0.45, -5.77], carry: "cup" },
      ] }],
      stops: [{ do: [
        { id: "sip", action: "drink", drink: "milktea", seconds: 7, look: seen0 },
        { id: "watch", action: null, carry: "cup", seconds: 4, look: seen0 },
        { id: "talk", action: "talk", carry: "cup", seconds: 5, look: m0 },
        { id: "sip", action: "drink", drink: "milktea", seconds: 6 },
        { id: "listen", action: null, carry: "cup", seconds: 5, look: m0 },
      ] }],
    },
    "rest.shu": {
      first: [{ at: [-1.02, -4.8], facing: PI, do: [
        { id: "take-book", action: "pickUp", pose: "crouch", seconds: 1.6, hand: [-1.05, 0.32, -5.2] },
        { id: "take-book", action: "pickUp", pose: "crouch", seconds: 1, hand: [-1.05, 0.32, -5.2], carry: "book" },
      ] }],
      stops: [{ do: [
        { id: "read", action: "read", seconds: 10.6 },
        { id: "listen", action: null, carry: "book", seconds: 5, look: m1 },
        { id: "read", action: "read", seconds: 6.4 },
        { id: "talk", action: "talk", carry: "book", seconds: 5, look: m1 },
      ] }],
    },

    /* ---- 門口: to the water's edge, hello to the lifeguard ---- */
    "entry.tuan": { loop: 1, stops: [
      { at: [-0.4, 5.2], facing: PI, do: [{ id: "arrive", action: null, seconds: 1.6, look: seen0 }] },
      { at: [-0.6, 4.35], facing: PI, do: [
        { id: "watch", action: null, seconds: 3, look: seen0 },
        { id: "hi-guard", action: "wave", seconds: 3, look: guard, facing: 2.45 },
        { id: "talk", action: "talk", seconds: 4.6, look: "mate", facing: "mate" },
        { id: "stretch", action: "stretch", seconds: 4, facing: PI },
        { id: "listen", action: null, seconds: 3.6, look: "mate", facing: "mate" },
        { id: "watch", action: null, seconds: 3.4, look: seen0, facing: PI + 0.3 },
      ] },
    ] },
    "entry.shu": { loop: 1, stops: [
      { at: [0.4, 5.2], facing: PI, do: [{ id: "arrive", action: null, seconds: 1.6, look: seen1 }] },
      { at: [0.6, 4.35], facing: PI, do: [
        { id: "talk", action: "talk", seconds: 3, look: "mate", facing: "mate" },
        { id: "hi-guard", action: "wave", seconds: 3, look: guard, facing: 2.35 },
        { id: "listen", action: null, seconds: 4.6, look: "mate", facing: "mate" },
        { id: "watch", action: null, seconds: 4, look: seen1, facing: PI - 0.3 },
        { id: "talk", action: "talk", seconds: 3.6, look: "mate", facing: "mate" },
        { id: "stretch", action: "stretch", seconds: 3.4, facing: PI },
      ] },
    ] },
  };

  /* ---- what is alive at the spots ---- */
  const live: Record<string, SpotLive> = {};
  /** In the shallows they turn to each other, or to what they look at. */
  const seats = WHO.map((w) => {
    const o = new THREE.Object3D();
    const s = S[`wade-${w}`]!;
    s.at[1] = WATER_Y; // "swim" is measured from the water surface
    o.position.set(s.at[0], WATER_Y, s.at[2]);
    o.rotation.y = s.facing;
    raw.group.add(o);
    return o;
  });
  const feet = WHO.map(() => ({ footL: new THREE.Vector3(), footR: new THREE.Vector3() }));
  /** The one side of the edge belongs to 小鼠 now: see the rows. */
  const EDGE = [S["edge-shu"]!, S["edge-tuan"]!] as const;
  WHO.forEach((w, i) => {
    const l = lanes[i]!;
    // the stroke changes at the wall, and they climb out where they are, not where they went in
    live[`swim.${w}`] = Object.assign({ follow: l.seat, stroke: l.stroke }, {
      out: (v: THREE.Vector3) => v.set(clamp(l.x, -4.85, 3.95) + (i ? 0.35 : -0.35) + ox, 0, POOL.z1 + 0.42 + oz),
    });
    live[`wade.${w}`] = { follow: seats[i], stroke: "tread", way: p.ways[`wade-${w}`]?.map(([x, y, z]) => [x + ox, y, z + oz]) };
    live[`edge.${w}`] = { targets: feet[i] };
  });

  const near = new THREE.Vector3();
  const kicked = [0, 0, 0, 0];
  const thrown = [0, 0];
  const sprayed = [0, 0];
  let last = 0;
  const wade = (i: I, dt: number) => {
    const o = seats[i]!;
    const s = S[`wade-${WHO[i]}`]!;
    const v = visitors[i]!;
    const far = Math.hypot(v.x - ox - s.at[0], v.z - oz - s.at[2]);
    // taken over at the height they waded in at, then up onto the water
    if (far > 0.5) { o.position.y = far < 4 ? v.y : WATER_Y; o.rotation.y = s.facing; return; }
    o.position.y = v.y + (WATER_Y - v.y) * Math.min(1, dt * 5);
    const id = rounds?.doing(WHO[i]!)?.id;
    const m = visitors[1 - i]!;
    const to = id === "watch" || (id === "wave" && i === 1) ? (i ? 1.0 : 1.2) : rounds?.here(WHO[1 - i]!) ? Math.atan2(m.x - v.x, m.z - v.z) : s.facing;
    o.rotation.y += clamp(wrap(to - o.rotation.y), -dt * 1.8, dt * 1.8);
  };
  /** Feet in the water: slow, and splashing while they kick. */
  const kick = (i: I, t: number) => {
    const s = EDGE[i];
    const hard = rounds?.doing(WHO[i]!)?.id === "kick";
    const c = Math.cos(s.facing);
    const n = Math.sin(s.facing);
    const there = Math.hypot(visitors[i]!.x - ox - s.at[0], visitors[i]!.z - oz - s.at[2]) < 0.1;
    for (const k of [0, 1] as const) {
      const q = Math.sin(t * (hard ? 6.2 : 1.9) + k * PI + i * 0.8);
      const x = k ? -0.085 : 0.085;
      const z = 0.36 + 0.05 * q;
      const y = (hard ? -0.17 : -0.24) + (hard ? 0.1 : 0.035) * q;
      const f = k ? feet[i]!.footR : feet[i]!.footL;
      f.set(ox + s.at[0] + x * c + z * n, y, oz + s.at[2] - x * n + z * c);
      const j = i * 2 + k;
      if (hard && there && q > 0.4 && kicked[j]! <= 0.4) p.water.splash(f.x - ox, WATER_Y, f.z - oz + 0.05, 5, 0.9);
      kicked[j] = q;
    }
  };
  /** Drops fly where the hand comes out of the water. */
  const drops = (i: I) => {
    const d = rounds?.doing(WHO[i]!);
    if (d?.id !== "splash") { thrown[i] = 0; return; }
    const n = Math.floor(d.t / THROW + 0.42);
    if (n === thrown[i]) return;
    thrown[i] = n;
    if (d.t < 0.4) return;
    const a = visitors[i]!;
    const b = visitors[1 - i]!;
    for (const k of [0.45, 0.62]) p.water.splash(a.x - ox + (b.x - a.x) * k, WATER_Y + 0.05, a.z - oz + (b.z - a.z) * k, 7, 1.15);
  };
  const cue = p.guardCue;
  const G = p.guard.root;
  /** The lifeguard waves back, and now and then keeps an eye on whoever of the two is close. */
  const watchOver = (dt: number, t: number) => {
    const w = rounds?.by("hi-guard");
    const back = !!w && rounds!.doing(w)!.t > 0.7;
    let who = w ? visitors[WHO.indexOf(w)]! : null;
    if (!who && t % 13 < 4) {
      let best = 9;
      for (const v of visitors) {
        const d = Math.hypot(v.x - ox - G.position.x, v.z - oz - G.position.z);
        if (d < best) { best = d; who = v; }
      }
    }
    if (who) {
      const x = who.x - ox - G.position.x;
      const z = who.z - oz - G.position.z;
      const yaw = clamp(wrap(Math.atan2(x, z) - G.rotation.y), -1.1, 1.1);
      cue.yaw += (yaw - cue.yaw) * Math.min(1, dt * 5);
      cue.pitch += (Math.atan2(who.y + 0.9 - G.position.y - 1.25, Math.hypot(x, z)) - cue.pitch) * Math.min(1, dt * 5);
    }
    cue.heed += ((who ? 1 : 0) - cue.heed) * Math.min(1, dt * 4);
    cue.wave += ((back ? 1 : 0) - cue.wave) * Math.min(1, dt * 5);
  };

  const stepOf: Record<string, string> = { "游泳池": "swim", "躺椅遮陽傘": "rest" };
  return {
    live, scripts,
    meet(r) { rounds = r; },
    peopleTaps: [
      ...p.swimmers.map((f, i) => ({
        id: `npc-pool-${i}`,
        at: () => [f.root.position.x, f.root.position.y, f.root.position.z] as [number, number, number],
      })),
      { id: "npc-pool-4", at: () => [p.guard.root.position.x, p.guard.root.position.y + 0.4, p.guard.root.position.z] as [number, number, number] },
    ],
    taps: p.targets.filter((q) => q.label !== "救生員").flatMap((q) => q.boxes.map((box) => ({ label: q.label, line: q.toast, step: stepOf[q.label], box }))),
    floorAt: (x, z) => p.groundAt(x - ox, z - oz),
    begin(next) { step = next; },
    tick(t) {
      const dt = clamp(t - last, 0, 0.1);
      last = t;
      WHO.forEach((w, n) => {
        const i = n as I;
        const v = visitors[i]!;
        const l = lanes[i];
        near.set(v.x - ox, v.y, v.z - oz);
        l.step(dt, near, lanes[1 - i]!);
        live[`swim.${w}`]!.stroke = l.stroke;
        wade(i, dt);
        // the water goes along with whoever is in it
        if (l.leg !== "wait") {
          const go = l.stroke !== "tread" && l.v > 0.15;
          p.wet(i, go ? (i ? "breast" : "free") : "stand", l.x, l.z, l.yaw);
          if (go && t - sprayed[i]! > 0.3) {
            sprayed[i] = t;
            p.water.splash(l.x - Math.sin(l.yaw) * 0.62, WATER_Y, l.z, 2, 0.7);
          }
          if (sprayed[i]! > t) sprayed[i] = t;
        } else if (step === "main" || step === "wade") {
          const s = S[step === "main" ? (i ? "pool-tuan" : "pool-shu") : `wade-${w}`]!;
          const there = Math.hypot(near.x - s.at[0], near.z - s.at[2]) < 0.35;
          p.wet(i, there ? (step === "main" ? "sit" : "stand") : null, s.at[0], s.at[2], s.facing);
          if (there) drops(i);
        } else p.wet(i, null);
        if (step === "edge") kick(i, t);
      });
      watchOver(dt, t);
    },
  };
}
