import * as THREE from "three";
import type { buildPlace as buildPark } from "./parts/park/place";
import { SlideRound } from "./parts/park/round";
import type { LimbTargets } from "./parts/characters/types";
import { cyl, mat, put, sph } from "./parts/shared/kit";
import { thing, WHO, type Tap } from "./placesKit";
import { visitors, type CastNow, type Deed, type Extra, type Mark, type RawPlace, type RoundsView, type Script, type SpotLive, type Stop } from "./placesTypes";
import type { Who } from "./sceneTypes";

/* The park: what the two do at each spot, one thing after the other, and how the seller, the parent, the child and the others answer. */

const PARK: Tap[] = [
  thing("play", "公園大銀幕", "main", -3.5, 2.3, -7.6, 6, 4, 0.6), thing("play", "電影沙發", "main", -3.5, 0.5, -4.2, 1.7, 1, 0.9),
  thing("play", "爆米花小攤", "snack", 2.6, 1.05, -5.75, 1.6, 2.1, 0.9), thing("play", "鞦韆", "swing", 5.7, 1.3, -1.15, 3.4, 2.6, 1.2),
  thing("play", "溜滑梯", "slide", -5.75, 1.5, 2.75, 3.4, 3, 1.5), thing("play", "翹翹板", "seesaw", 4.93, 0.5, 4.2, 3, 1, 0.8),
  thing("play", "樹下長椅", "bench", 6.7, 0.5, -5, 1.6, 1, 0.8),
];

type P3 = [number, number, number];
const PI = Math.PI;
const { cos, sin, max, min, hypot, abs } = Math;
const mix = THREE.MathUtils.lerp;
const smooth = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b);
const other = (w: Who): Who => (w === "tuan" ? "shu" : "tuan");

/* ---- places in the park's axes ---- */
/** In front of the open end of the cart, where the seller stands; what goes from hand to hand does so here. */
const COUNTER: Record<Who, [number, number]> = { tuan: [3.02, -5.04], shu: [3.74, -4.94] };
const GIVE: Record<Who, P3> = { tuan: [3.36, 1.1, -5.32], shu: [3.65, 1.1, -5.32] };
const SELLER = new THREE.Vector3(3.55, 1.2, -5.72);
const BOXES: P3 = [2.96, 1.1, -5.62];
const TAPS: P3 = [3.19, 1.06, -5.69];
const BOARD: P3 = [3.24, 0.98, -5.62];
/** The screen, and the arm between the two seats with the ring that holds the popcorn; the ring on her other side takes the cup. */
const SCREEN: P3 = [-3.5, 2.35, -7.6];
const BOX_AT: P3 = [-3.5, 0.64, -4.39];
const CUP_MAIN: P3 = [-2.72, 0.64, -4.39];
const HOLD_MAIN: P3 = [-3.5, 0.69, -4.2];
/** Under the tree. */
const CUP_BENCH: P3 = [5.965, 0.677, -4.9];
const TREE: P3 = [6.2, 3.4, -6.2];
const RIDES: P3 = [5.7, 1, -1.1];

/** A box of popcorn and a paper cup that can stand somewhere. */
function popcorn(): THREE.Group {
  const g = new THREE.Group();
  g.name = "popcorn-box";
  put(g, cyl(0.062, 0.044, 0.15, 10), mat("rose", "satin"), { at: [0, 0.075, 0] });
  put(g, cyl(0.0585, 0.0535, 0.05, 10, true), mat("cream", "satin"), { at: [0, 0.08, 0], scale: [1.03, 1, 1.03], shadow: false });
  for (let i = 0; i < 7; i++) put(g, sph(0.024, 6, 5), mat(i % 2 ? "cream" : "butter", "satin"), { at: i < 6 ? [cos(i * 1.05) * 0.036, 0.155 + (i % 3) * 0.006, sin(i * 1.05) * 0.036] : [0, 0.172, 0], shadow: false });
  return g;
}
function paperCup(): THREE.Group {
  const g = new THREE.Group();
  g.name = "paper-cup";
  put(g, cyl(0.036, 0.027, 0.115, 10), mat("cream", "satin"), { at: [0, 0.0575, 0] });
  put(g, cyl(0.039, 0.039, 0.014, 10), mat("rose", "satin"), { at: [0, 0.12, 0], shadow: false });
  put(g, cyl(0.005, 0.005, 0.08, 5), mat("sage", "satin"), { at: [0.008, 0.155, 0], rot: [0, 0, -0.2], shadow: false });
  return g;
}

export function parkLife(raw: RawPlace, ox: number, oz: number): Extra {
  const p = raw as ReturnType<typeof buildPark>;
  let rounds: RoundsView | null = null;
  let now = 0;
  const box = popcorn();
  const cup = paperCup();
  for (const o of [box, cup]) {
    o.visible = false;
    o.userData.keep = true;
    raw.group.add(o);
  }
  const at = (q: Readonly<P3>) => new THREE.Vector3(ox + q[0], q[1], oz + q[2]);
  const id = (w: Who): string => rounds?.doing(w)?.id ?? "";
  const stepOf = (w: Who): string => rounds?.doing(w)?.step ?? "";
  const both = (step: string) => stepOf("tuan") === step && stepOf("shu") === step;
  const alone = (w: Who) => !rounds?.here(other(w));
  /** True for a moment at the start of every round of so many seconds: both begin the next thing together. */
  const beat = (every: number, from = 0) => () => (now + every - from) % every < 0.35;

  /* ---------------- the seller: one guest after the other ---------------- */
  let turn: Who | null = null;
  let quiet = 0;
  let making = 0;
  let ready = false;
  const sellerEyes = at([SELLER.x, 1.2, SELLER.z]);
  const claim = (w: Who) => () => {
    if (!turn) {
      turn = w;
      quiet = making = 0;
      ready = false;
    }
    return turn === w;
  };
  /** Asks, waits until it is ready, takes it and says thanks. The first one pays for both. */
  const BUYING = /^(queue|ask|pay|wait|take-|thanks)/;
  const FETCHING = /^(queue|ask|pay|wait|take-|thanks|for-mate)/;
  let paid = -99;
  const buys = (w: Who, what: "bowl" | "cup"): Deed[] => [
    { id: "queue", action: null, seconds: 12, look: () => (now % 4 < 2.4 || alone(w) ? goods : mateEyes(w)), until: claim(w) },
    { id: "ask", action: "talk", seconds: 1.8, look: () => sellerEyes },
    { id: "pay", action: "press", seconds: 1.3, hand: GIVE[w], look: () => sellerEyes, when: () => now - paid > 15 },
    { id: "wait", action: null, seconds: 5, look: () => goods, until: () => ready },
    { id: `take-${what}`, action: "pickUp", seconds: 1.4, hand: GIVE[w], look: GIVE[w] },
    { id: "thanks", action: "talk", seconds: 1.1, look: () => sellerEyes, carry: what },
    { id: "for-mate", action: what === "cup" ? "drink" : null, drink: "milktea", seconds: 11, look: "mate", facing: "mate", when: () => stillBuying(other(w)), until: () => !stillBuying(other(w)) },
  ];
  const stillBuying = (w: Who) => BUYING.test(id(w));
  const mateSeen = { tuan: new THREE.Vector3(), shu: new THREE.Vector3() };
  const mateEyes = (w: Who) => { const v = visitors[WHO.indexOf(other(w))]!; return mateSeen[w].set(v.x, v.y + 1.18, v.z); };
  const goods = at(BOXES);
  const spot = (w: Who): Pick<Stop, "facing"> & { at: [number, number] } => ({ at: COUNTER[w], facing: Math.atan2(SELLER.x - COUNTER[w][0], SELLER.z - COUNTER[w][1]) });

  /* ---------------- the film ---------------- */
  /** Every so often there is something to laugh about, for everybody at once. */
  const FILM = 38;
  const funny = beat(FILM);
  const laughing = () => now % FILM < 4;
  let boxDown = false;
  let cupDown = false;
  const mouth: Record<Who, THREE.Vector3> = { tuan: at([-3.85, 0.97, -4.41]), shu: at([-3.15, 0.965, -4.41]) };
  const dip = at([BOX_AT[0], BOX_AT[1] + 0.19, BOX_AT[2]]);
  /** A hand goes from one thing to the next without a jump, also when both belong to the same kind of deed. `from` = where it hung before. */
  const last = { tuan: { v: new THREE.Vector3(), t: -9 }, shu: { v: new THREE.Vector3(), t: -9 } };
  const glide = (w: Who, m: () => THREE.Vector3, from?: P3): Mark => {
    const start = from && at(from);
    return () => {
      const q = last[w], to = m(), dt = now - q.t;
      if (dt > 0.2 || dt < 0) q.v.copy(start ?? to);
      else q.v.lerp(to, 1 - Math.exp(-dt * 11));
      q.t = now;
      return q.v;
    };
  };
  /** Between box and mouth: in, up, and a pause to chew with the hand on the arm of the seat. */
  const nibble = (w: Who): (() => THREE.Vector3) => {
    const v = new THREE.Vector3(), rest = at(w === "tuan" ? [-3.56, 0.7, -4.3] : [-3.44, 0.7, -4.3]), shift = w === "tuan" ? 0 : 0.47;
    return () => {
      const c = (now / 4.4 + shift) % 1;
      const toBox = smooth(0.02, 0.14, c) * (1 - smooth(0.24, 0.42, c)), toMouth = smooth(0.24, 0.42, c) * (1 - smooth(0.54, 0.72, c));
      v.copy(rest).lerp(dip, toBox);
      v.y += 0.012 * sin(now * 17) * (c > 0.14 && c < 0.24 ? 1 : 0);
      return v.lerp(mouth[w], toMouth);
    };
  };
  /** He holds one out, she takes it; each brings the own hand back to the mouth. */
  const offer = at([-3.42, 0.93, -4.5]);
  const feeds = (w: Who): (() => THREE.Vector3) => {
    const v = new THREE.Vector3();
    return () => {
      const t = rounds?.doing(w)?.t ?? 0;
      if (w === "tuan") return v.copy(dip).lerp(offer, smooth(0.5, 1.1, t) * (1 - smooth(2.2, 2.9, t)));
      return v.copy(at0).lerp(offer, smooth(0.9, 1.5, t)).lerp(mouth.shu, smooth(1.8, 2.4, t));
    };
  };
  const at0 = at([-3.44, 0.7, -4.3]);
  const film = {
    tuan: [
      { id: "put-box", action: "putDown", seconds: 1.5, hand: [BOX_AT[0], BOX_AT[1] + 0.1, BOX_AT[2]], when: () => !boxDown },
      { id: "eat", action: null, seconds: 9, look: SCREEN, face: "chew", grab: { r: glide("tuan", nibble("tuan")) }, carry: null },
      { id: "whisper", action: "talk", seconds: 4.5, look: "mate" },
      { id: "eat", action: null, seconds: 24, look: SCREEN, face: "chew", grab: { r: glide("tuan", nibble("tuan")) }, until: funny },
      { id: "laugh", action: "tvLaugh", seconds: 4, look: SCREEN, face: "laugh" },
      { id: "glance", action: null, seconds: 2.4, look: "mate", face: "happy", grab: { r: HOLD_MAIN } },
      { id: "hold", action: "tvHands", seconds: 6, look: SCREEN, face: "smile", grab: { r: HOLD_MAIN } },
      { id: "feed", action: null, seconds: 3.6, look: "mate", face: "happy", grab: { r: glide("tuan", feeds("tuan")) } },
      { id: "listen", action: null, seconds: 4.2, look: "mate", face: "happy", grab: { r: glide("tuan", nibble("tuan")) } },
    ],
    shu: [
      { id: "put-cup", action: "putDown", seconds: 1.4, hand: [CUP_MAIN[0], CUP_MAIN[1] + 0.08, CUP_MAIN[2]], when: () => !cupDown },
      { id: "eat", action: null, seconds: 6.5, look: SCREEN, face: "chew", grab: { l: glide("shu", nibble("shu")) }, carry: null },
      { id: "reach", action: "pickUp", seconds: 0.8, hand: [CUP_MAIN[0], CUP_MAIN[1] + 0.08, CUP_MAIN[2]] },
      { id: "sip", action: "drink", drink: "milktea", seconds: 6, look: "mate" },
      { id: "back", action: "putDown", seconds: 0.8, hand: [CUP_MAIN[0], CUP_MAIN[1] + 0.08, CUP_MAIN[2]] },
      { id: "eat", action: null, seconds: 24, look: SCREEN, face: "chew", grab: { l: glide("shu", nibble("shu")) }, until: funny },
      { id: "laugh", action: "tvLaugh", seconds: 4, look: SCREEN, face: "laugh" },
      { id: "glance", action: null, seconds: 2.4, look: "mate", face: "happy", grab: { l: HOLD_MAIN } },
      { id: "hold", action: "tvHands", seconds: 6, look: SCREEN, face: "smile", grab: { l: HOLD_MAIN } },
      { id: "fed", action: null, seconds: 3.6, look: "mate", face: "happy", grab: { l: glide("shu", feeds("shu")) } },
      { id: "whisper", action: "talk", seconds: 4.2, look: "mate", grab: { l: HOLD_MAIN } },
    ],
  } satisfies Record<Who, Deed[]>;

  /* ---------------- the swing: hands on the ropes, legs that give it speed ---------------- */
  const live: Record<string, SpotLive> = {};
  const seats = { tuan: p.mounts["swing-tuan"]!, shu: p.mounts["swing-shu"]! };
  const boards = { tuan: p.mounts["seesaw-tuan"]!, shu: p.mounts["seesaw-shu"]! };
  const rope = (o: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Object3D();
    g.position.set(x, y, z);
    o.add(g);
    return g;
  };
  const make = (w: Who) => {
    const swing = [rope(seats[w], 0.385, 0.57, -0.012), rope(seats[w], -0.385, 0.57, -0.012)] as const;
    const board = [rope(boards[w], 0.082, 0.305, 0.385), rope(boards[w], -0.082, 0.305, 0.385)] as const;
    const targets: LimbTargets = {};
    live[`swing.${w}`] = { follow: seats[w], targets };
    live[`seesaw.${w}`] = { follow: boards[w], targets };
    return { feet: [new THREE.Object3D(), new THREE.Object3D()] as const, hands: [new THREE.Vector3(), new THREE.Vector3()] as const, swing, board, targets, on: 0, lastZ: 0, kick: 0, pos: new THREE.Vector3() };
  };
  const legs = { tuan: make("tuan"), shu: make("shu") };
  const V = new THREE.Vector3();
  /** Hands and feet go from where a sitting person has them to the ropes and the ground. s: which way they look (0 = +z, else +x / -x). */
  const settle = (w: Who, dt: number, seated: boolean, ropes: readonly THREE.Object3D[], s: number) => {
    const q = legs[w], T = q.targets;
    q.on = seated ? min(1, q.on + dt / 0.55) : 0;
    const k = q.on * q.on * (3 - 2 * q.on);
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      ropes[i]!.getWorldPosition(q.hands[i]!);
      V.set(q.pos.x + (s ? s * 0.17 : side * 0.11), q.pos.y + 0.16, q.pos.z + (s ? -s * side * 0.11 : 0.17));
      q.hands[i]!.lerpVectors(V, q.hands[i]!, k);
      const f = q.feet[i]!;
      V.set(q.pos.x + (s ? s * 0.31 : side * 0.09), max(0.03, q.pos.y - 0.34), q.pos.z + (s ? -s * side * 0.09 : 0.31));
      f.position.lerpVectors(V, f.position, k);
      f.updateMatrixWorld();
    }
    T.handL = seated ? q.hands[0] : undefined;
    // one hand lets go only to wave
    T.handR = seated && id(w) !== "wave" ? q.hands[1] : undefined;
    T.footL = seated ? q.feet[0] : undefined;
    T.footR = seated ? q.feet[1] : undefined;
  };
  /** Legs out on the way forward, bent on the way back. */
  const swingLegs = (w: Who, dt: number) => {
    const q = legs[w];
    seats[w].getWorldPosition(q.pos);
    const v = dt > 0 ? (q.pos.z - q.lastZ) / dt : 0;
    q.lastZ = q.pos.z;
    q.kick += (THREE.MathUtils.clamp(v / 1.5, -1, 1) - q.kick) * min(1, dt * 7);
    const a = 0.1 + (q.kick > 0 ? 0.95 : 0.6) * q.kick;
    q.feet.forEach((f, i) => {
      const b = a + (i ? 0.06 : -0.06) * sin(now * 2.3);
      f.position.set(q.pos.x + (i ? -0.075 : 0.075), q.pos.y + 0.1 - 0.315 * cos(b), q.pos.z + 0.25 + 0.315 * sin(b));
      f.rotation.set(-b * 0.7, 0, 0);
    });
    settle(w, dt, stepOf(w) === "swing" && !PUSHING.test(id(w)), q.swing, 0);
  };
  const PUSHING = /^(ready|push|bye)$/;
  /** Pushes off from the lawn when low, dangles and kicks when high. */
  const rockLegs = (w: Who, dt: number) => {
    const q = legs[w], s = w === "tuan" ? 1 : -1; // faces the middle
    boards[w].getWorldPosition(q.pos);
    const low = 1 - smooth(0.4, 0.56, q.pos.y);
    q.feet.forEach((f, i) => {
      const c = (1 - low) * 0.07 * sin(now * 5 + i * PI);
      f.position.set(q.pos.x + s * (mix(0.3, 0.34, low) + c), max(0.018, mix(q.pos.y - 0.235 + abs(c) * 0.3, 0.018, low)), q.pos.z - s * (i ? -0.075 : 0.075));
      f.rotation.set(0, (s * PI) / 2, 0);
    });
    settle(w, dt, stepOf(w) === "seesaw", q.board, s);
  };
  /** Her back while she swings towards him; his hands stay where he can meet it. */
  const pushing = new THREE.Vector3();
  const herBack = () => {
    const s = legs.shu.pos, back = s.z - oz - 0.17;
    pushing.set(s.x, mix(0.92, s.y + 0.34, smooth(-1.6, -1.85, back)), oz + (back < -1.72 ? -1.975 : mix(-1.975, -2.13, smooth(-1.72, -1.4, back))));
    return pushing;
  };

  /** Two flowers in the round bed, within reach of somebody crouching at its edge. */
  const bloom = [at([0.12, 0.42, 2.68]), at([0.76, 0.42, 2.68])] as const;

  /* ---------------- bench ---------------- */
  const lean = { tuan: at([6.68, 0.5, -4.86]), far: at([6.86, 0.83, -5.12]) };

  const scripts: Record<string, Script> = {
    "main.tuan": { first: [{ ...spot("tuan"), do: buys("tuan", "bowl") }], stops: [{ do: film.tuan }] },
    "main.shu": { first: [{ ...spot("shu"), do: buys("shu", "cup") }], stops: [{ do: film.shu }] },
    "swing.tuan": {
      first: [{ at: [6.4, -2.42], facing: 0, when: () => !alone("tuan"), do: [
        { id: "ready", action: "talk", seconds: 9, look: "mate", until: () => stepOf("shu") === "swing" },
        { id: "push", action: "push", seconds: 13, hand: herBack, look: "mate", face: "happy" },
        { id: "bye", action: "talk", seconds: 1.6, look: "mate" },
      ] }],
      stops: [{ do: [
        { id: "high", action: null, seconds: 22, look: [5, 1.5, 6], face: "happy", until: beat(22) },
        { id: "tell", action: "talk", seconds: 4, look: "mate" },
        { id: "laugh", action: null, seconds: 4, look: "mate", face: "laugh" },
        { id: "sky", action: null, seconds: 5, look: [4.2, 3.4, 5], face: "excited" },
      ] }],
    },
    "swing.shu": { stops: [{ do: [
      { id: "high", action: null, seconds: 22, look: [6.4, 1.6, 6], face: "happy", until: beat(22) },
      { id: "listen", action: null, seconds: 4, look: "mate", face: "happy" },
      { id: "laugh", action: "talk", seconds: 4, look: "mate", face: "laugh" },
      { id: "wave", action: "wave", seconds: 2.4, look: "mate" },
    ] }] },
    "seesaw.tuan": { stops: [{ do: [
      { id: "ready", action: "talk", seconds: 8, look: "mate", until: () => both("seesaw"), when: () => !both("seesaw") },
      { id: "rock", action: null, seconds: 7, look: "mate", face: "happy" },
      { id: "tell", action: "talk", seconds: 3.5, look: "mate" },
      { id: "whee", action: null, seconds: 5, look: "mate", face: "excited" },
      { id: "laugh", action: null, seconds: 4, look: "mate", face: "laugh" },
    ] }] },
    "seesaw.shu": { stops: [{ do: [
      { id: "ready", action: "talk", seconds: 8, look: "mate", until: () => both("seesaw"), when: () => !both("seesaw") },
      { id: "rock", action: null, seconds: 6, look: "mate", face: "excited" },
      { id: "laugh", action: "talk", seconds: 4.5, look: "mate", face: "laugh" },
      { id: "whee", action: null, seconds: 6, look: "mate", face: "happy" },
    ] }] },
    "snack.tuan": { stops: [
      { ...spot("tuan"), do: buys("tuan", "bowl") },
      { at: [2.28, -3.62], facing: PI / 2, do: [
        { id: "arrive", action: "talk", seconds: 5, look: "mate", facing: "mate", until: () => /^(arrive|shared)$/.test(id("shu")) },
        { id: "share", action: null, seconds: 3.4, look: "mate", facing: "mate", face: "happy", carry: null, grab: { l: () => tray, r: glide("tuan", () => shares(0)) } },
        { id: "eat", action: null, seconds: 9, look: "mate", facing: "mate", face: "chew", grab: { l: () => tray, r: glide("tuan", () => shares(1)) } },
        { id: "chat", action: "talk", seconds: 4.5, look: "mate", facing: "mate", grab: { l: () => tray } },
        { id: "eat", action: null, seconds: 8, look: "mate", facing: "mate", face: "chew", grab: { l: () => tray, r: glide("tuan", () => shares(1)) } },
      ] },
      { ...spot("tuan"), do: [{ id: "return", action: "putDown", seconds: 1.6, hand: GIVE.tuan, carry: null }] },
    ] },
    "snack.shu": { stops: [
      { ...spot("shu"), do: buys("shu", "cup") },
      { at: [3.02, -3.62], facing: -PI / 2, do: [
        { id: "arrive", action: "drink", drink: "milktea", seconds: 5, look: "mate", facing: "mate", until: () => /^(arrive|share)$/.test(id("tuan")) },
        { id: "shared", action: null, seconds: 3.4, look: "mate", facing: "mate", face: "happy", grab: { l: glide("shu", () => herHand()) } },
        { id: "sip", action: "drink", drink: "milktea", seconds: 8, look: "mate", facing: "mate" },
        { id: "listen", action: null, seconds: 4.5, look: "mate", facing: "mate", face: "happy", grab: { l: glide("shu", () => herHand()) } },
        { id: "chat", action: "talk", seconds: 4, look: "mate", facing: "mate" },
        { id: "sip", action: "drink", drink: "milktea", seconds: 5, look: "mate", facing: "mate" },
      ] },
      { ...spot("shu"), do: [{ id: "return", action: "putDown", seconds: 1.6, hand: GIVE.shu, carry: null }] },
    ] },
    "bench.tuan": { first: [{ ...spot("tuan"), do: buys("tuan", "cup") }], stops: [{ do: [
      { id: "sip", action: "drink", drink: "milktea", seconds: 7, look: RIDES, when: () => !cupDown },
      { id: "put-cup", action: "putDown", seconds: 1.3, hand: [CUP_BENCH[0], CUP_BENCH[1] + 0.06, CUP_BENCH[2]], when: () => !cupDown },
      { id: "stretch", action: "stretch", seconds: 4, look: TREE, carry: null },
      { id: "arm", action: null, seconds: 7, look: TREE, face: "smile", grab: { l: () => lean.far } },
      { id: "tell", action: "talk", seconds: 5, look: "mate", grab: { l: () => lean.far } },
      { id: "listen", action: null, seconds: 4.5, look: "mate", face: "happy", grab: { l: () => lean.far } },
      { id: "watch", action: "wave", seconds: 2.6, look: "mate" },
      { id: "reach", action: "pickUp", seconds: 0.8, hand: [CUP_BENCH[0], CUP_BENCH[1] + 0.06, CUP_BENCH[2]] },
      { id: "sip", action: "drink", drink: "milktea", seconds: 7, look: RIDES },
      { id: "back", action: "putDown", seconds: 0.8, hand: [CUP_BENCH[0], CUP_BENCH[1] + 0.06, CUP_BENCH[2]] },
    ] }] },
    "bench.shu": { first: [{ ...spot("shu"), do: buys("shu", "cup") }], stops: [{ do: [
      { id: "sip", action: "drink", drink: "tea", seconds: 7, look: RIDES },
      { id: "talk", action: "talk", seconds: 4.5, look: "mate" },
      { id: "sip", action: "drink", drink: "tea", seconds: 6, look: TREE },
      { id: "rides", action: "talk", seconds: 4, look: "mate", face: "laugh" },
      { id: "tree", action: "drink", drink: "tea", seconds: 6, look: "mate" },
    ] }] },
    "entry.tuan": { stops: [
      { at: [0, 5.3], facing: PI, do: [
        { id: "round", action: null, seconds: 1.6, look: [-5.5, 1.6, 2.7], face: "happy" },
        { id: "round", action: null, seconds: 1.4, look: [5.6, 1.5, -1], face: "excited" },
        { id: "tell", action: "talk", seconds: 3.2, look: "mate", facing: "mate" },
        { id: "hello", action: "wave", seconds: 2.8, look: () => sellerEyes, facing: PI - 0.3 },
      ] },
      { at: [0.06, 3.02], facing: PI, do: [
        { id: "flowers", action: null, pose: "crouch", seconds: 6, look: [0.2, 0.4, 2.5], grab: { r: glide("tuan", () => bloom[0], [0.27, 0.6, 3]) }, face: "smile" },
        { id: "tell", action: "talk", seconds: 4, look: "mate", facing: "mate" },
      ] },
    ] },
    "entry.shu": { stops: [
      { at: [0.8, 5.3], facing: PI, do: [
        { id: "round", action: null, seconds: 1.8, look: [5.6, 1.5, -1], face: "excited" },
        { id: "hello", action: "wave", seconds: 2.8, look: () => sellerEyes, facing: PI - 0.25 },
        { id: "listen", action: null, seconds: 2.4, look: "mate", facing: "mate", face: "happy" },
        { id: "tell", action: "talk", seconds: 2.6, look: "mate", facing: "mate" },
      ] },
      { at: [0.84, 3.02], facing: PI, do: [
        { id: "tell", action: "talk", seconds: 3, look: "mate", facing: "mate" },
        { id: "flowers", action: null, pose: "crouch", seconds: 6, look: [0.7, 0.4, 2.5], grab: { r: glide("shu", () => bloom[1], [1.05, 0.6, 3]) }, face: "smile" },
        { id: "listen", action: null, seconds: 2, look: "mate", facing: "mate", face: "happy" },
      ] },
    ] },
  };

  /* ---------------- standing together with the popcorn ---------------- */
  /** The box in his left hand, in front of him; he looks towards her (+x). */
  const tray = at([2.55, 0.92, -3.69]);
  const inBox = at([2.55, 1.02, -3.69]);
  const hisMouth = at([2.44, 1.1, -3.6]);
  const herMouth = at([2.86, 1.1, -3.64]);
  const rest = at([2.93, 0.72, -3.42]);
  const his = new THREE.Vector3();
  const hers = new THREE.Vector3();
  /** 0: holds the box out and takes one himself after her; 1: eats on. */
  const shares = (kind: number) => {
    const c = kind ? (now / 3.4) % 1 : max(0, (rounds?.doing("tuan")?.t ?? 0) - 1.4) / 3.4;
    return his.copy(inBox).lerp(hisMouth, smooth(0.2, 0.42, c) * (1 - smooth(0.58, 0.8, c)));
  };
  const herHand = () => {
    const t = (rounds?.doing("shu")?.t ?? 0) % 3.6;
    return hers.copy(rest).lerp(inBox, smooth(0.2, 0.9, t)).lerp(herMouth, smooth(1.2, 1.9, t)).lerp(rest, smooth(2.5, 3.3, t));
  };

  p.setActive("seesaw", true); // level while nobody is on it, so that both get on at the same height
  const slide = new SlideRound(ox - 5.95, oz + 2.75, { tuan: visitors[0], shu: visitors[1] });

  /* ---------------- the others ---------------- */
  const say: CastNow[] = Array.from({ length: 5 }, () => ({}));
  const eye = Array.from({ length: 5 }, () => new THREE.Vector3());
  const point = Array.from({ length: 5 }, () => new THREE.Vector3());
  const put3 = (v: THREE.Vector3, q: Readonly<P3>) => v.set(ox + q[0], q[1], oz + q[2]);
  /** Fresh answer for one of them. */
  const answer = (i: number): CastNow => {
    const n = say[i]!;
    n.action = null;
    n.hand = n.look = n.carry = null;
    n.face = undefined;
    n.heading = undefined;
    n.drink = undefined;
    n.intensity = undefined;
    return n;
  };
  const lookAt = (n: CastNow, i: number, w: Who) => { const v = visitors[WHO.indexOf(w)]!; n.look = eye[i]!.set(v.x, v.y + 1.12, v.z); return v; };
  /** The nearer of the two within so many metres. */
  const near = (x: number, z: number, r: number): Who | null => {
    let best: Who | null = null;
    let d0 = r;
    for (const w of WHO) {
      const v = visitors[WHO.indexOf(w)]!, d = hypot(v.x - ox - x, v.z - oz - z);
      if (d < d0) { d0 = d; best = w; }
    }
    return best;
  };
  const toward = (x: number, z: number) => Math.atan2(x - SELLER.x, z - SELLER.z);
  const seller = (t: number): CastNow => {
    const n = answer(3);
    if (turn) {
      const doing = id(turn), what = stepOf(turn) === "bench" || turn === "shu" ? "cup" : "bowl";
      const v = visitors[WHO.indexOf(turn)]!;
      const face = toward(v.x - ox, v.z - oz);
      if (doing === "wait" && making < 1.9) {
        const q = what === "cup" ? TAPS : BOXES;
        n.heading = toward(q[0], q[2]);
        n.hand = put3(point[3]!, q);
        n.look = eye[3]!.copy(point[3]!);
        n.action = what === "cup" ? "press" : "scoopRice";
        return n;
      }
      n.heading = face;
      lookAt(n, 3, turn);
      if (ready && (doing === "wait" || (doing.startsWith("take-") && (rounds?.doing(turn)?.t ?? 0) < 1))) {
        n.action = "giveCup";
        n.hand = put3(point[3]!, GIVE[turn]);
        n.carry = what;
      } else if (doing === "pay") {
        n.action = "giveCup";
        n.hand = put3(point[3]!, GIVE[turn]);
      } else if (doing === "thanks") n.action = "wave";
      else if (doing === "ask") n.action = (rounds?.doing(turn)?.t ?? 0) > 1.3 ? "talk" : null;
      n.face = "happy";
      return n;
    }
    // they wave from the entrance: back to them
    const hello = id("tuan") === "hello" ? "tuan" : id("shu") === "hello" ? "shu" : null;
    if (hello) {
      const v = lookAt(n, 3, hello);
      n.heading = toward(v.x - ox, v.z - oz);
      n.action = "wave";
      n.face = "happy";
      return n;
    }
    const c = t % 26, guest = near(SELLER.x, SELLER.z, 3);
    if (guest && c % 9 < 3) {
      const v = lookAt(n, 3, guest);
      n.heading = toward(v.x - ox, v.z - oz);
      n.action = stepOf(guest) === "snack" ? "talk" : "wave";
      n.face = "happy";
      return n;
    }
    const q = c < 9 ? BOARD : c < 16 ? TAPS : BOXES;
    if (c > 22) {
      n.heading = -0.35;
      n.look = put3(eye[3]!, [0.5, 1, 1]);
      return n;
    }
    n.heading = toward(q[0], q[2]);
    n.hand = put3(point[3]!, q);
    if (c < 9) n.hand.x += 0.07 * sin(t * 2.4);
    n.look = eye[3]!.copy(n.hand);
    n.action = c < 9 ? "wipe" : c < 16 ? "press" : "scoopRice";
    return n;
  };
  const cast = (i: number, t: number): CastNow | null => {
    if (i === 3) return seller(t);
    const n = answer(i);
    if (i === 4) { // reads on the bench by the flowers and looks up when somebody comes by
      const w = near(-5.3, 6.2, 3.4);
      const c = t % 17;
      if (w && c < 3) { lookAt(n, i, w); n.action = "wave"; n.face = "smile"; }
      else if (c > 14) { n.look = put3(eye[i]!, [-4.2, 2.2, 9]); n.action = "stretch"; }
      else { n.action = "read"; n.look = undefined; }
      return n;
    }
    // the ones on the red seats: the film, and each other
    n.look = put3(eye[i]!, SCREEN);
    if (laughing()) {
      n.action = i === 1 ? "cheer" : "tvLaugh";
      n.face = "laugh";
      return n;
    }
    const c = (t + i * 3) % 19;
    if (i === 2) {
      n.action = c < 12 ? "eat" : null;
      return n;
    }
    // parent (0) and child (1), side by side: one points something out, the other one listens
    const mate = i ? P_EYES : C_EYES;
    const r = t % 21;
    if (r < 4) { n.look = put3(eye[i]!, mate); n.action = i ? "talk" : null; n.face = "happy"; }
    else if (r < 7.5) { n.look = put3(eye[i]!, mate); n.action = i ? null : "talk"; n.face = "smile"; }
    else if (i) n.action = r < 17 ? "eat" : null;
    else if (r > 13 && r < 15.5) { n.look = put3(eye[i]!, mate); n.face = "smile"; }
    return n;
  };

  let step = "";
  return {
    live, taps: PARK, scripts, cast,
    meet(r) { rounds = r; },
    begin(s) { step = s ?? ""; },
    drive: (who, s) => slide.drive(who, s),
    tick(t) {
      const dt = THREE.MathUtils.clamp(t - now, 0, 0.1);
      now = t;
      if (!rounds) return;
      const a = stepOf("tuan"), b = stepOf("shu");
      slide.tick(dt);
      // seats move only under somebody
      p.setActive("swing-l", a === "swing" && !PUSHING.test(id("tuan")));
      p.setActive("swing-r", b === "swing");
      p.setActive("rock", a === "seesaw" && b === "seesaw");
      if (step === "swing" || a === "swing" || b === "swing") for (const w of WHO) swingLegs(w, dt);
      else if (step === "seesaw" || a === "seesaw" || b === "seesaw") for (const w of WHO) rockLegs(w, dt);
      // the seller's side of a sale
      if (turn) {
        const d = id(turn);
        quiet = /^(queue|ask|pay|wait|take-)/.test(d) ? 0 : quiet + dt;
        if (d === "pay") paid = t;
        if (d === "wait") making += dt;
        if (d === "wait" && making > 2.3) ready = true;
        if (quiet > 0.5) turn = null; // served: the next one, please
      }
      goods.set(ox + (turn === "tuan" && stepOf("tuan") !== "bench" ? BOXES[0] : TAPS[0]), 1.08, oz + BOXES[2]);
      // the box on the arm of the seat, or in his hand; the cup in its ring
      const ti = id("tuan"), si = id("shu"), tt = rounds.doing("tuan")?.t ?? 0, st = rounds.doing("shu")?.t ?? 0;
      if (a === "main" && ti !== "") boxDown ||= ti !== "put-box" && !FETCHING.test(ti);
      else boxDown = false;
      const standing = a === "snack" && /^(share|eat|chat)$/.test(ti);
      box.visible = boxDown || (ti === "put-box" && tt > 0.8) || standing;
      if (standing) box.position.set(tray.x - ox, tray.y - 0.06, tray.z - oz);
      else box.position.set(...BOX_AT);
      const onSeat = b === "main" && si !== "" && !FETCHING.test(si);
      const onBench = a === "bench" && ti !== "" && !FETCHING.test(ti);
      if (onSeat) cupDown ||= si !== "put-cup";
      else if (onBench) cupDown ||= /^(stretch|arm|tell|listen|watch|reach|back)$/.test(ti);
      else cupDown = false;
      if (onSeat) {
        cup.position.set(...CUP_MAIN);
        cup.visible = si === "put-cup" ? st > 0.7 : si === "sip" ? false : si === "reach" ? st < 0.5 : si === "back" ? st > 0.4 : true;
      } else if (onBench) {
        cup.position.set(...CUP_BENCH);
        cup.visible = ti === "put-cup" ? tt > 0.7 : ti === "sip" ? false : ti === "reach" ? tt < 0.5 : ti === "back" ? tt > 0.4 : cupDown;
      } else cup.visible = false;
    },
  };
}
/** Heads of the parent and the child on the seats to the left. */
const P_EYES: P3 = [-5.21, 0.95, -2.4], C_EYES: P3 = [-5.99, 0.85, -2.4];
