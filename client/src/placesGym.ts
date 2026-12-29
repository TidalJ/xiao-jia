import * as THREE from "three";
import type { buildPlace as buildGym } from "./parts/gym/place";
import { grips, nearest, nodes, saddle, WHO } from "./placesKit";
import type { Point } from "./plan";
import type { Who } from "./sceneTypes";
import { visitors, type CastNow, type Deed, type Extra, type Mark, type RawPlace, type RoundsView, type Script, type SpotLive } from "./placesTypes";

/* ------------------------------------------------------------------ */
/* The gym: what the two do at each machine, and what the trainer and   */
/* the other members do meanwhile. All numbers in the gym's axes.       */
/* ------------------------------------------------------------------ */

type I = 0 | 1;
const PI = Math.PI;
const NAME = ["小團", "小鼠"] as const;
/** The belt runs as fast as the legs: walking speed of somebody on it, over the belt's own full speed. */
const BELT = 1.35 / 2.1;
/** Row numbers of their machines. */
const MILL = [3, 2] as const;
const BIKE = [1, 2] as const;
/** How fast the legs go on the belt, by the deed. */
const LEGS: Record<string, number> = { walk: 0.55, glance: 0.8, jog: 1, run: 1.15, fast: 1.35 };
const SWEAT = { sweat: true };
const DRY = {};
/** In front of the rack, facing the mirror above it; the two are just within reach of each other's hand. */
/** Seconds into putDown when the hand opens. */
const LETS_GO = 0.6;
const LIFT: Record<Who, Point> = { tuan: [1.88, -5.38], shu: [0.98, -5.38] };
const GLASS_Z = -6.4;

export function gymLife(raw: RawPlace, ox: number, oz: number): Extra {
  const p = raw as ReturnType<typeof buildGym>;
  let rounds: RoundsView | null = null;
  const doing = (i: I) => rounds?.doing(WHO[i]!) ?? null;
  const live: Record<string, SpotLive> = {};
  const bikes = nodes(raw.group, "spin-bike");
  WHO.forEach((w, i) => {
    const s = p.spots[`動感單車-${NAME[i]}`]!;
    const b = nearest(bikes, s.at[0], s.at[2]);
    if (!b) return;
    live[`動感單車.${w}`] = { targets: grips(b) };
    const seat = saddle(b);
    if (seat) s.at = seat;
  });
  for (const q of p.people) if (q.does === "spin") { const b = nearest(bikes, q.at.at[0], q.at.at[2]); const seat = b && saddle(b); if (seat) q.at = { ...q.at, at: seat }; }

  /* ---- points ---- */
  /** Height of the eyes over the point where somebody is, by what they do. */
  const EYE: Record<string, number> = { "瑜伽": 0.76, "動感單車": 1.3, rest: 1.12 };
  const mate = (i: I): Mark => {
    const v = new THREE.Vector3();
    return () => (rounds?.here(WHO[1 - i]!) ? v.copy(visitors[1 - i]!).setY(visitors[1 - i]!.y + (EYE[doing(i)?.step ?? ""] ?? 1.18)) : null);
  };
  const m = [mate(0), mate(1)] as const;
  const person = (k: number, y: number): Mark => { const q = p.people[k]!.at.at; return [q[0], y, q[2]]; };
  const COACH = 9;
  const coach = person(COACH, 1.2);
  const runner = person(1, 1.3);
  const lifter = person(4, 1.15);
  const alone = (i: I) => !rounds?.here(WHO[1 - i]!);

  /* ---- 啞鈴: each takes a pair out of the rack, lifts in front of the mirror, puts it back, wipes, high five ---- */
  const dumbbells = (i: I): Script => {
    const at = LIFT[WHO[i]!];
    const pair: Mark = [i ? 1.096 : 1.818, 0.66, -5.97];
    const mirror: Mark = [at[0] + 0.05, 1.12, 2 * GLASS_Z - at[1]];
    const other: Mark = [LIFT[WHO[1 - i]!][0], 1.12, 2 * GLASS_Z - at[1]];
    const mid = (LIFT.tuan[0] + LIFT.shu[0]) / 2;
    /** Half a step towards each other: near enough for a clap of the hands. */
    const close: Point = [mid + (i ? -0.32 : 0.32), at[1] + 0.12];
    const five: Mark = [mid, 1.18, close[1]];
    const side = i ? PI / 2 : -PI / 2;
    /** Waits until the other one has put theirs back too. */
    const together = () => { const id = doing((1 - i) as I)?.id; return alone(i) || id === "ready" || id === "five"; };
    return { stops: [{ at, facing: PI, do: [
      { id: "take", action: "pickUp", seconds: 0.62, hand: pair }, // the hands close round them: the dumbbells come along
      { id: "lift", action: "dumbbell", seconds: 7 + i * 0.6, look: mirror, effects: SWEAT, face: "focus" },
      { id: "lift", action: "dumbbell", seconds: 2.6, look: other },
      { id: "lift", action: "dumbbell", seconds: 4.4, look: mirror, face: "focus" },
      { id: "back", action: "putDown", seconds: 1.5, hand: pair },
      { id: "wipe", action: "wipe", seconds: 2.8, look: mirror },
    ] }, { at: close, facing: side, do: [
      { id: "ready", action: "talk", seconds: 7, facing: "mate", look: "mate", until: together },
      { id: "five", action: "highFive", seconds: 1.6, facing: side, hand: five, look: "mate", face: "laugh", when: () => !alone(i) },
      i ? { id: "listen", action: null, seconds: 3.4, facing: "mate", look: "mate", effects: DRY } : { id: "talk", action: "talk", seconds: 3.4, facing: "mate", look: "mate", effects: DRY },
      i ? { id: "stretch", action: "stretch", seconds: 3.6, facing: PI, look: mirror } : { id: "stretch", action: "stretch", seconds: 3, facing: PI, look: mirror },
    ] }] };
  };

  /* ---- 跑步機: start it at the button, walk, run, slow down, stop it ---- */
  const running = (i: I): Script => {
    const z = p.spots[`跑步機-${NAME[i]}`]!.at[2];
    const button: Mark = [-5.648, 0.93, z];
    const screen: Mark = [-5.76, 1.05, z];
    const grab = { l: [-5.518, 0.906, z + 0.215] as Mark, r: [-5.518, 0.906, z - 0.215] as Mark };
    const run = (id: string, seconds: number, more: Partial<Deed> = {}): Deed => ({ id, action: "treadmill", intensity: LEGS[id], seconds, look: screen, ...more });
    return { stops: [{ do: [
      { id: "start", action: "press", seconds: 1.5, hand: button, effects: DRY },
      run("walk", 3.6 + i, { grab }),
      run("glance", 2, { look: m[i] }),
      run("run", 7, { effects: SWEAT }),
      run("run", 2.4, { look: m[i], face: "laugh" }),
      run("fast", 6 - i, { look: [-7.5, 1.2, z] }),
      run("jog", 3),
      run("walk", 3, { grab }),
      { id: "stop", action: "press", seconds: 1.5, hand: button },
      { id: "wipe", action: "wipe", seconds: 2.6 },
      i ? { id: "listen", action: null, seconds: 3.6, look: m[i] } : { id: "talk", action: "talk", seconds: 3.6, look: m[i] },
    ] }] };
  };

  /* ---- 瑜伽: after the teacher, with a word between two rounds ---- */
  const yoga = (i: I): Script => ({ stops: [{ do: [
    { id: "yoga", action: "yoga", seconds: 13, look: coach },
    { id: "yoga", action: "yoga", seconds: 3, look: m[i] },
    { id: "yoga", action: "yoga", seconds: 16, look: coach },
    ...(i
      ? [{ id: "talk", action: "talk", seconds: 3.2, look: m[i] }, { id: "stretch", action: "stretch", seconds: 3.6 }] as Deed[]
      : [{ id: "listen", action: null, seconds: 3.2, look: m[i] }, { id: "wave", action: "wave", seconds: 2, look: m[i], face: "laugh" }, { id: "listen", action: null, seconds: 1.6, look: coach }] as Deed[]),
  ] }] });

  /* ---- 動感單車: hands and feet stay on the bike, the crank goes slower and faster ---- */
  const riding = (i: I): Script => {
    const s = p.spots[`動感單車-${NAME[i]}`]!;
    const ahead: Mark = [s.at[0] + Math.sin(s.facing) * 4, 0.95, s.at[2] + Math.cos(s.facing) * 4];
    const ride = (id: string, seconds: number, look: Mark, more: Partial<Deed> = {}): Deed => ({ id, action: "spinBike", seconds, look, ...more });
    return { stops: [{ do: [
      ride("easy", 5 + i, ahead, { effects: DRY }), ride("easy", 2.6, m[i]), ride("ride", 7 - i, ahead, { effects: SWEAT }),
      ride("sprint", 5, ahead), ride("ride", 2.6, m[i]), ride("ride", 5, ahead),
      { id: "easy", action: "talk", seconds: 3.4, look: m[i], face: "laugh" },
    ] }] };
  };

  /* ---- 休息: 小團 gets a cup at the water station, 小鼠 a towel off the shelf next to the bench ---- */
  const tap: Mark = [0.05, 0.6, -5.93];
  const cup: Mark = [0.05, 0.52, -5.98];
  const towel: Mark = [6.2, 0.6, -1.56];
  /** 小團 is back from the water. */
  const beside = () => Math.hypot(visitors[0].x - visitors[1].x, visitors[0].z - visitors[1].z) < 1.2;
  const scripts: Record<string, Script> = {
    "main.tuan": dumbbells(0), "main.shu": dumbbells(1), "啞鈴.tuan": dumbbells(0), "啞鈴.shu": dumbbells(1),
    "跑步機.tuan": running(0), "跑步機.shu": running(1),
    "瑜伽.tuan": yoga(0), "瑜伽.shu": yoga(1),
    "動感單車.tuan": riding(0), "動感單車.shu": riding(1),
    "rest.tuan": {
      pace: 1.4,
      first: [{ at: [0.02, -5.52], facing: PI, do: [
        { id: "pour", action: "press", seconds: 2.4, hand: tap },
        { id: "take-cup", action: "pickUp", seconds: 0.9, hand: cup },
        { id: "take-cup", action: "pickUp", seconds: 0.6, hand: cup, carry: "cup" },
      ] }],
      stops: [{ do: [
        { id: "sip", action: "drink", drink: "wellness", seconds: 6 },
        { id: "listen", action: null, carry: "cup", seconds: 5, look: m[0] },
        { id: "sip", action: "drink", drink: "wellness", seconds: 5, look: coach },
        { id: "talk", action: "talk", carry: "cup", seconds: 5, look: m[0] },
        { id: "watch", action: null, carry: "cup", seconds: 4, look: lifter },
      ] }],
    },
    "rest.shu": {
      first: [{ at: [5.74, -1.56], facing: PI / 2, do: [
        { id: "take-towel", action: "pickUp", seconds: 1.3, hand: towel },
        { id: "take-towel", action: "pickUp", seconds: 0.8, hand: towel, carry: "towel" },
      ] }],
      stops: [{ do: [
        { id: "wipe", action: "wipe", carry: "towel", seconds: 3.6 },
        { id: "watch", action: null, carry: "towel", seconds: 3.4, look: lifter },
        { id: "talk", action: "talk", carry: "towel", seconds: 5, look: m[1], when: beside },
        { id: "wipe", action: "wipe", carry: "towel", seconds: 2.6 },
        { id: "watch", action: null, carry: "towel", seconds: 2.4, look: coach },
        { id: "listen", action: null, carry: "towel", seconds: 5, look: m[1] },
        { id: "wave", action: "wave", carry: "towel", seconds: 2, look: coach },
        { id: "listen", action: null, carry: "towel", seconds: 2, look: m[1] },
      ] }],
    },

    /* ---- 門口: hello to the trainer, then warming up ---- */
    "entry.tuan": { loop: 0, stops: [{ at: [-1.35, 5.0], facing: PI, do: [
      { id: "arrive", action: null, seconds: 2.2, look: runner },
      { id: "hi-coach", action: "wave", seconds: 3, look: coach, facing: 1.5 },
      { id: "talk", action: "talk", seconds: 4.4, look: "mate", facing: "mate" },
      { id: "stretch", action: "stretch", seconds: 4.6, facing: PI },
      { id: "listen", action: null, seconds: 4, look: "mate", facing: "mate" },
    ] }] },
    "entry.shu": { loop: 0, stops: [{ at: [-0.55, 5.0], facing: PI, do: [
      { id: "arrive", action: null, seconds: 2.4, look: lifter },
      { id: "hi-coach", action: "wave", seconds: 2.8, look: coach, facing: 1.5 },
      { id: "listen", action: null, seconds: 4.4, look: "mate", facing: "mate" },
      { id: "stretch", action: "stretch", seconds: 4.4, facing: PI - 0.2 },
      { id: "talk", action: "talk", seconds: 4.2, look: "mate", facing: "mate" },
    ] }] },
  };

  /* ---- the others ---- */
  const now: CastNow[] = p.people.map(() => ({}));
  const eye = new THREE.Vector3();
  const spotOf = (w: Who) => p.spots[`瑜伽-${w === "tuan" ? NAME[0] : NAME[1]}`]!;
  /** Which way the trainer turns to somebody. */
  const toward = (v: THREE.Vector3) => { const q = p.people[COACH]!.at.at; return Math.atan2(v.x - ox - q[0], v.z - oz - q[2]); };
  const walks = (k: number, t: number) => (t + k * 17) % 43 < 6;
  const cast = (k: number, t: number): CastNow | null => {
    const c = now[k]!;
    c.look = undefined;
    if (k < 2) {
      // a slower minute between two runs
      c.intensity = walks(k, t) ? 0.6 : 1.1;
      return c;
    }
    if (k !== COACH) return null;
    c.action = "yoga";
    c.heading = undefined;
    c.hand = null;
    const hi = rounds?.by("hi-coach");
    if (hi && doing(WHO.indexOf(hi) as I)!.t > 0.6) {
      const v = visitors[WHO.indexOf(hi)]!;
      c.action = "wave";
      c.heading = toward(v);
      c.look = eye.set(v.x, v.y + 1.18, v.z);
      return c;
    }
    // shows it, then looks at one after the other and says a word
    const s = t % 36;
    if (s < 24) return c;
    c.action = "talk";
    const who = s < 28 ? 0 : s < 32 ? 1 : -1;
    const class2 = who >= 0 && doing(who as I)?.step === "瑜伽";
    if (class2) {
      const a = spotOf(WHO[who]!).at;
      eye.set(a[0] + ox, 0.76, a[2] + oz);
    } else {
      const a = p.people[who === 0 ? 6 : 7]!.at.at;
      eye.set(a[0] + ox, 0.76, a[2] + oz);
    }
    c.look = eye;
    c.heading = toward(eye);
    return c;
  };

  const zoneStep: Record<string, string> = { "啞鈴區": "啞鈴", "瑜伽區": "瑜伽" };
  const { belt, crank, taken } = p.now;
  return {
    live, scripts, cast,
    meet(r) { rounds = r; },
    taps: p.zones.map(({ label, toast, box: [x, z, w, d, h] }) => ({ label, line: toast, step: zoneStep[label] ?? label, box: [x, h / 2, z, w, h, d] })),
    tick(t) {
      // machines run while somebody is on them, dumbbells are gone from the rack while they are in a hand
      belt[0] = BELT * (walks(0, t) ? 0.6 : 1.1);
      belt[1] = BELT * (walks(1, t) ? 0.6 : 1.1);
      p.now.pour = 0;
      for (const i of [0, 1] as const) {
        const d = doing(i);
        const id = d?.id ?? "";
        const on = d?.step === "跑步機";
        belt[MILL[i]] = on ? BELT * (LEGS[id] ?? 0) : 0;
        crank[BIKE[i]] = d?.step === "動感單車" ? (id === "easy" ? 0.55 : id === "sprint" ? 1.3 : 0.95) : 0;
        taken[NAME[i]] = id === "lift" || (id === "back" && d!.t < LETS_GO);
        if (id === "pour" && d!.t > 0.5 && d!.t < 2.1) p.now.pour = 1;
      }
    },
  };
}
