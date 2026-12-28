import * as THREE from "three";
import type { OfficePlace } from "./parts/office/place";
import { visitors, type CastNow, type Deed, type Mark, type RoundsView, type Script, type Stop } from "./placesTypes";
import type { Point } from "./plan";
import type { Who } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* What the two do in the company, thing by thing, how the colleagues   */
/* answer, and which cup or lunch box is where. Numbers in the office's  */
/* axes. A deed called "say..." is somebody talking: the others look.    */
/* ------------------------------------------------------------------ */

const PI = Math.PI;
const E = PI / 2; // looking to +x
const W = -PI / 2;
type P3 = readonly [number, number, number];

export interface OfficeActs {
  scripts: Record<string, Script>;
  meet(r: RoundsView): void;
  cast(i: number, t: number): CastNow | null;
  /** Everything back in its place, for the next thing the two do. */
  begin(step: string | null, now: boolean): void;
  /** Every frame, before the machines. */
  tick(t: number): void;
  /** 1 for a machine or a door by its label while somebody has the hand on it (or left it open). */
  goal(label: string): number;
  /** Moves without that: the door of the microwave in her hand. */
  busy(label: string): boolean;
  /** How far it is by now. */
  opened(label: string, k: number): void;
}

export function officeActs(p: OfficePlace, ox: number, oz: number): OfficeActs {
  let rounds: RoundsView | null = null;
  /** The deed of each, "" on the way or when nothing is scripted. */
  const id: Record<Who, string> = { tuan: "", shu: "" };
  let step: string | null = null;
  let clock = 0;
  const is = (a: string, b = a) => id.tuan === a || id.shu === a || id.tuan === b || id.shu === b;
  // asked afresh, because the scripts move on before tick() has seen it
  const live = (who: Who) => rounds?.doing(who)?.id ?? "";

  /* ---- things ---- */
  const piece = (name: string) => p.group.children.find((o) => o.name === name)!;
  const part = (of: string, name: string) => piece(of).getObjectByName(`mv-${name}`)!;
  /** A point on something that moves, in world numbers. */
  const on = (o: THREE.Object3D, x: number, y: number, z: number) => {
    const v = new THREE.Vector3();
    return () => o.localToWorld(v.set(x, y, z));
  };
  const world = (q: P3) => new THREE.Vector3(ox + q[0], q[1], oz + q[2]);
  const things = {
    coffee: part("coffee-machine", "cup"), water: part("water-dispenser", "cup"), mug: part("tuan-desk", "mug"), gift: part("tuan-desk", "gift"),
    glass: part("lunch-table", "glass"), rose: part("lunch-table", "mug"), sky: part("meeting-table", "mug"),
    cold: part("office-fridge", "lunch"), hot: part("office-microwave", "lunch"),
  };
  type Thing = keyof typeof things;
  /** What was picked up is no longer there as soon as it is in the hand, and there again when it is put down: when this deed is over. */
  const TAKES: Record<string, Thing> = {
    "c-take": "coffee", "w-take": "water", "mug-take": "mug", "glass-take": "glass", "rose-take": "rose", "sky-take": "sky", "cold-take": "cold", "hot-take": "hot",
  };
  const PUTS: Record<string, Thing> = { "c-set": "coffee", "w-set": "water", "mug-down": "mug", "glass-down": "glass", "rose-down": "rose", "sky-down": "sky", "gift-down": "gift" };

  /* ---- who talks ---- */
  const eyes: Record<string, THREE.Vector3> = {
    c0: world([-5.47, 1.03, 4.05]), c1: world([-3.93, 1.03, 4.05]), buddy: world([6.6, 1.16, 1.72]), presenter: world([4.34, 1.16, -5.43]), notes: world([4.84, 1.03, -2.95]),
    lunch: world([-4.75, 1.03, -1.61]),
  };
  const who: Record<Who, THREE.Vector3> = { tuan: new THREE.Vector3(), shu: new THREE.Vector3() };
  const says = (w: Who) => live(w).startsWith("say");
  /** The colleague who has the word just now, and since when. */
  let npc: THREE.Vector3 | null = null;
  const quiet = () => !says("tuan") && !says("shu");
  /** The one who talks, for `w` to look at. */
  const talker = (w: Who): Mark => () => (says(w === "tuan" ? "shu" : "tuan") ? who[w === "tuan" ? "shu" : "tuan"] : npc);
  const T = talker("tuan");
  const S = talker("shu");
  const at = (v: THREE.Vector3): Mark => () => v;

  /* ---- small pieces of script ---- */
  const deed = (name: string, action: Deed["action"], seconds: number, more: Partial<Deed> = {}): Deed => ({ id: name, action, seconds, ...more });
  const say = (seconds: number, look: Deed["look"], more: Partial<Deed> = {}): Deed => deed("say", "talk", seconds, { look, when: quiet, ...more });
  /** Says something, or listens when the other one is just talking. */
  const chat = (seconds: number, more: Partial<Deed> = {}): Deed[] => [
    say(seconds, "mate", { facing: "mate", ...more }),
    deed("hear", null, Math.min(3, seconds), { look: "mate", facing: "mate", face: "smile", when: () => !quiet() }),
  ];
  const stop = (point: Point, facing: number, ...list: Deed[]): Stop => ({ at: point, facing, do: list });
  /** Something passes from one to the other: whoever gives waits until the other one is there, whoever takes drops what they are doing. */
  const ready = () => live("shu") !== "";
  const give = (name: string, hand: P3, carry: Deed["carry"], keep = false): Deed[] => [
    deed("wait", null, 6, { look: "mate", facing: "mate", carry, when: () => !!rounds?.here("shu") && !ready(), until: ready }),
    deed(name, "giveCup", 2.4, { hand, look: "mate", facing: "mate", carry, when: () => !!rounds?.here("shu") }),
    deed("gave", null, 0.7, { look: "mate", facing: "mate", carry: keep ? carry : null, when: () => !!rounds?.here("shu") }),
  ];
  const till = (name: string, d: Deed): Deed => ({ ...d, when: () => live("tuan") !== name && (d.when?.() ?? true), until: () => live("tuan") === name });
  let has = false;
  const gets = () => has;
  const take = (name: string, hand: P3): Deed => deed("gets", "giveCup", 4, { hand, look: "mate", facing: "mate", when: () => live("tuan") === name, until: () => live("tuan") !== name });

  /* ================= 寫程式 ================= */
  const KEYS: P3 = [5.35, 0.69, 2.77];
  const SCREEN: P3 = [5.4, 1.0, 2.4];
  const SIDE: P3 = [4.72, 1.02, 2.47];
  const MUG: P3 = [5.93, 0.69, 2.86];
  const GIFT: P3 = [5.82, 0.69, 2.8];
  const HANDS: P3 = [5.72, 0.84, 3.27];
  const SHOULDER: P3 = [5.55, 0.83, 3.22];
  let holds = false; // his own mug
  let given = false; // the coffee she brought is in his hand
  let heard = false;
  const calls = () => live("shu") === "v-give" || live("shu") === "say-v";
  const work = (d: Deed): Deed => ({ carry: null, ...d, when: () => !calls() && (d.when?.() ?? true), until: d.until ? () => calls() || d.until!() : calls });
  /** She came by: he lets go of the keyboard and turns to her. */
  const answer: Deed[] = [
    deed("takes", "giveCup", 2.3, { hand: HANDS, look: "mate", when: () => live("shu") === "v-give" }),
    deed("gift-sip", "drink", 4.4, { look: "mate", carry: "cup", drink: "latte", face: "happy", when: () => given }),
    deed("say-ty", "talk", 2.6, { look: "mate", carry: "cup", when: () => given }),
    deed("gift-down", "putDown", 1.3, { hand: GIFT, when: () => given }),
    deed("hears", null, 5, { look: "mate", carry: null, face: "smile", grab: { l: KEYS }, when: () => live("shu") === "say-v", until: () => live("shu") !== "say-v" }),
    deed("say-re", "talk", 3, { look: "mate", carry: null, when: () => heard }),
  ];
  const buddy = at(eyes.buddy!);
  const code: Deed[] = [
    deed("type", "type", 7, { hand: KEYS, look: SCREEN }),
    deed("scroll", null, 3.8, { grab: { l: [5.24, 0.69, 2.78], r: [5.71, 0.69, 2.78] }, look: SIDE }),
    deed("type", "type", 6, { hand: KEYS, look: SCREEN, intensity: 1.2 }),
    deed("mug-take", "pickUp", 1.3, { hand: MUG }),
    deed("say-b", "talk", 3.4, { look: buddy, when: () => !live("shu").endsWith("-b") }),
    deed("hear-b", null, 3.6, { look: buddy, face: "smile", grab: { l: [5.24, 0.69, 2.78], r: [5.46, 0.69, 2.78] } }),
    deed("type", "type", 6.5, { hand: KEYS, look: SCREEN }),
    deed("note", "writeNote", 4.2, { look: SCREEN }),
    deed("type", "type", 5, { hand: KEYS, look: SCREEN, intensity: 1.3, face: "focus" }),
    deed("stretch", "stretch", 3.4),
  ];
  const mainTuan: Deed[] = code.flatMap((d) => (d.id === "mug-take"
    ? [{ ...work(d), until: undefined }, deed("mug-sip", "drink", 4.6, { look: SCREEN, carry: "cup", drink: "coffee", when: () => holds }), deed("mug-down", "putDown", 1.3, { hand: MUG, when: () => holds }), ...answer]
    : [work(d), ...answer]));

  const BESIDE: Point = [6.06, 3.32];
  const LEAN = -2.2; // to him and to his screen
  const BUTTON: P3 = [-5.294, 1.193, -5.555];
  const CUP: P3 = [-5.45, 0.92, -5.49];
  const AT_MACHINE: Point = [-5.4, -5.04];
  /** One cup of coffee, from the button to the cup in the hand. */
  const brew = (): Deed[] => [
    deed("c-press", "press", 1.8, { hand: BUTTON, carry: null }),
    deed("c-pour", null, 3.9, { grab: { r: BUTTON }, look: CUP }),
    deed("c-take", "pickUp", 1.3, { hand: CUP }),
    deed("c-got", null, 0.6, { carry: "cup", look: CUP }),
  ];
  const mainShu: Script = {
    pace: 1.45,
    first: [{ at: AT_MACHINE, facing: PI, do: brew() }],
    stops: [
      stop(BESIDE, -1.8,
        // until he has put his own mug down
        deed("wait", null, 9, { look: "mate", facing: "mate", until: () => ["type", "scroll", "say-b", "hear-b", "note", "stretch"].includes(live("tuan")) }),
        deed("v-give", "giveCup", 5, { hand: HANDS, look: "mate", facing: "mate", until: () => ["gift-sip", "say-ty"].includes(live("tuan")) }),
        // he has no hand free: it goes on the desk
        deed("gift-down", "putDown", 1.3, { hand: GIFT, facing: -2.75, when: () => !given && !things.gift.visible }),
        deed("smile", null, 9, { look: "mate", facing: "mate", carry: null, face: "smile", until: () => !["takes", "gift-sip", "say-ty"].includes(live("tuan")) })),
      stop(BESIDE, LEAN,
        deed("say-v", "talk", 4, { look: "mate", facing: "mate", carry: null }),
        deed("hear", null, 3.4, { look: "mate", facing: "mate", face: "smile" }),
        deed("v-look", null, 4.4, { look: SCREEN, facing: LEAN, grab: { l: SHOULDER } }),
        deed("v-point", null, 3.2, { look: SCREEN, facing: LEAN, grab: { l: SHOULDER, r: [5.84, 1.02, 2.86] } }),
        deed("say-v", "talk", 3.4, { look: "mate", facing: "mate" }),
        deed("hear", null, 3.2, { look: "mate", facing: "mate", face: "happy" }),
        deed("v-pat", null, 3.4, { look: "mate", facing: LEAN, grab: { l: SHOULDER } })),
      stop([6.04, 3.36], 2.8,
        deed("say-b", "talk", 3.4, { look: buddy, when: () => !live("tuan").endsWith("-b") }),
        deed("hear-b", null, 3.4, { look: buddy, face: "smile" })),
    ],
    loop: 1,
  };

  /* ================= 午休便當 ================= */
  const fridge = piece("office-fridge");
  const micro = piece("office-microwave");
  const coldDoor = on(part("office-fridge", "door-left"), 0.396, 0.12, 0.1);
  const hotDoor = on(part("office-microwave", "door"), 0.37, 0, 0.045);
  /** How far doors are open, by label. */
  const k: Record<string, number> = {};
  const DIAL: P3 = [-1.47, 0.966, -5.42];
  const across = at(eyes.lunch!);
  const eat = (seconds: number, look: Mark) => deed("eat", "eat", seconds, { look, carry: null });
  const sip = (cup: string, hand: P3, look: Mark, drink: Deed["drink"], seconds = 4): Deed[] => [
    deed(`${cup}-take`, "pickUp", 1.2, { hand, carry: null }),
    deed(`${cup}-sip`, "drink", seconds, { look, drink, carry: "cup" }),
    deed(`${cup}-down`, "putDown", 1.2, { hand }),
  ];
  const lunchTuan: Script = {
    pace: 1.35,
    first: [
      { at: [-6.6, -4.76], facing: PI, do: [deed("f-open", "openDoor", 2, { hand: () => ((k["公司冰箱"] ?? 0) < 0.6 ? coldDoor() : null), look: [-6.95, 0.8, -5.5] })] },
      { at: [-6.7, -5.0], facing: -2.7, do: [deed("cold-take", "pickUp", 1.5, { hand: [-7.0, 0.62, -5.53] }), deed("f-got", null, 0.6, { carry: "bowl", look: [-7.0, 0.7, -5.5] })] },
      { at: [-6.85, -4.52], facing: -2.4, do: [deed("f-shut", "openDoor", 1.7, { hand: () => ((k["公司冰箱"] ?? 1) > 0.4 ? coldDoor() : null) })] },
    ],
    stops: [{ do: [
      eat(5.5, T), say(3.4, "mate", { carry: null }), eat(5, T), ...sip("glass", [-4.96, 0.71, -2.6], T, "wellness"),
      deed("say-c", "talk", 3.4, { look: across, carry: null }), deed("hear-c", null, 3.8, { look: across, carry: null, face: "smile" }),
      eat(6, T), say(3, "mate"), deed("laugh", null, 2.6, { look: "mate", face: "laugh", carry: null }),
    ] }],
  };
  const lunchShu: Script = {
    pace: 1.35,
    first: [{ at: [-1.5, -4.98], facing: PI, do: [
      deed("h-press", "press", 3.6, { hand: DIAL, look: [-1.75, 0.98, -5.45] }),
      deed("h-open", "openDoor", 1.2, { hand: hotDoor }),
      deed("hot-take", "pickUp", 1.4, { hand: [-1.75, 0.92, -5.44] }),
      deed("h-got", "openDoor", 1, { hand: hotDoor, carry: "bowl" }),
    ] }],
    stops: [{ do: [
      eat(4, S), deed("hear", null, 2.6, { look: S, carry: null, face: "smile" }), say(3.2, "mate"), eat(5.5, S), ...sip("rose", [-4.05, 0.72, -2.6], S, "tea"),
      eat(4.5, S), deed("say-c", "talk", 3, { look: across, carry: null }), deed("hear-c", null, 3.8, { look: across, carry: null, face: "happy" }), eat(5, S), say(3, "mate"),
    ] }],
  };

  /* ================= 開會 ================= */
  const SHOW: P3 = [5.7, 1.4, -5.9];
  const presenter = at(eyes.presenter!);
  const listenOrScreen = (w: Who): Mark => { const show = world(SHOW), m = talker(w) as () => THREE.Vector3 | null; return () => m() ?? show; };
  const TS = listenOrScreen("tuan");
  const SS = listenOrScreen("shu");
  const meetingTuan: Script = { stops: [{ do: [
    deed("note", "writeNote", 5, { hand: [5.3, 0.68, -2.15], look: [5.3, 0.68, -2.15], carry: null }),
    deed("watch", null, 4.6, { look: SHOW, grab: { l: [5.12, 0.67, -2.31], r: [5.12, 0.67, -1.99] }, face: "focus" }),
    say(3.8, "mate"),
    deed("note", "writeNote", 4, { hand: [5.3, 0.68, -2.15], look: [5.3, 0.68, -2.15] }),
    deed("nod", null, 4, { look: T, grab: { l: [5.12, 0.67, -2.31], r: [5.12, 0.67, -1.99] }, face: "smile" }),
    ...sip("sky", [5.35, 0.71, -2.45], TS, "coffee"),
    say(3.2, presenter, { carry: null }),
    deed("watch", null, 3.6, { look: TS, carry: null, grab: { r: [5.12, 0.67, -1.99] } }),
  ] }] };
  const LAPTOP: P3 = [6.12, 0.68, -2.14];
  const REST = { l: [6.28, 0.67, -1.99], r: [6.28, 0.67, -2.31] } as const;
  const meetingShu: Script = { stops: [{ do: [
    deed("watch", null, 3.8, { look: SHOW, grab: REST }),
    deed("type", "type", 4.4, { hand: LAPTOP, look: LAPTOP }),
    say(5, "mate"),
    deed("nod", null, 3.6, { look: S, grab: REST, face: "smile" }),
    say(3.4, presenter),
    deed("clap", "cheer", 2.4, { look: presenter, face: "happy" }),
    deed("type", "type", 4.6, { hand: LAPTOP, look: LAPTOP }),
    deed("watch", null, 4.4, { look: SS, grab: REST }),
    say(3.6, "mate"),
  ] }] };

  /* ================= 喝咖啡 ================= */
  const HIS: Point = [-5.2, -4.72];
  const HERS: Point = [-4.5, -4.72];
  const PASS: P3 = [-4.85, 0.88, -4.72];
  const WARM: P3 = [-5.31, 1.31, -5.62];
  const enjoy: Deed[] = [
    deed("c-sip", "drink", 4.8, { look: "mate", facing: "mate", carry: "cup", drink: "coffee" }),
    ...chat(3.4),
    deed("hear", null, 2.2, { look: "mate", facing: "mate", face: "smile" }),
    deed("c-sip", "drink", 4.2, { look: "mate", facing: "mate", drink: "coffee" }),
    ...chat(3),
  ];
  const coffeeTuan: Script = {
    stops: [
      stop(AT_MACHINE, PI, ...brew()),
      stop(HIS, E, ...give("c-give", PASS, "cup")),
      // one more for himself: a cup from the warmer on top
      stop([-5.33, -5.13], PI, deed("c-cup", "pickUp", 1.3, { hand: WARM }), deed("c-set", "putDown", 1.2, { hand: CUP, carry: "cup" }), ...brew()),
      stop(HIS, E, ...enjoy),
      stop(AT_MACHINE, PI, deed("c-set", "putDown", 1.2, { hand: CUP, carry: "cup" }), ...brew()),
      stop(HIS, E, ...enjoy),
    ],
    loop: 4,
  };
  const COUNTER: P3 = [-4.42, 0.8, -5.24];
  const coffeeShu: Script = {
    stops: [
      { ...stop(HERS, W,
        till("c-give", say(3, "mate", { facing: "mate" })),
        till("c-give", deed("wipe", "wipe", 3.6, { hand: COUNTER, facing: PI })),
        till("c-give", deed("smell", null, 2.4, { look: "mate", facing: "mate", face: "happy" })),
        till("c-give", say(2.8, "mate", { facing: "mate" })),
        till("c-give", deed("wipe", "wipe", 3, { hand: COUNTER, facing: PI })),
        take("c-give", PASS)), when: () => !has },
      { at: HERS, facing: W, when: gets, do: [
        deed("c-sip", "drink", 4.6, { look: "mate", facing: "mate", carry: "cup", drink: "latte", face: "happy" }),
        ...chat(3.2),
        deed("c-sip", "drink", 4, { look: "mate", facing: "mate", drink: "latte" }),
        ...chat(3),
      ] },
    ],
  };

  /* ================= 下午茶 ================= */
  const cabinet = piece("snack-cabinet");
  const snackDoor = on(part("snack-cabinet", "door-right"), -0.553, 0.02, 0.042);
  const PASTRY: P3 = [-7.76, 1.0, -5.64];
  const PLATE: P3 = [-7.37, 0.88, -4.39];
  let lap = 0;
  const snacksTuan: Script = { stops: [
    stop([-8.02, -4.9], PI, deed("s-open", "openDoor", 2.1, { hand: () => ((k["公司零食櫃"] ?? 0) < 0.6 ? snackDoor() : null), look: PASTRY })),
    stop([-7.95, -5.2], PI,
      deed("s-back", "putDown", 1.2, { hand: PASTRY, when: () => lap > 0 }),
      deed("s-pick", null, 1.8, { look: PASTRY, carry: null, grab: { r: [-7.7, 0.93, -5.5] } }),
      deed("s-take", "pickUp", 1.4, { hand: PASTRY }), deed("s-got", null, 0.5, { carry: "plate", look: PASTRY })),
    stop([-7.88, -4.68], 2.4, deed("s-shut", "openDoor", 1.7, { hand: () => ((k["公司零食櫃"] ?? 1) > 0.4 ? snackDoor() : null) })),
    stop([-7.72, -4.42], E,
      ...give("s-give", PLATE, "plate", true),
      deed("s-eat", "eat", 5, { look: "mate", facing: "mate", carry: null }),
      deed("hear", null, 2.9, { look: "mate", facing: "mate", face: "smile" }),
      ...chat(3.2),
      deed("s-eat", "eat", 4.4, { look: "mate", facing: "mate" }),
      deed("hear", null, 1.6, { look: "mate", facing: "mate", carry: "plate", face: "happy" })),
  ] };
  const snacksShu: Script = { stops: [stop([-7.02, -4.36], -1.7,
    till("s-give", say(3, "mate", { facing: "mate", carry: null })),
    till("s-give", deed("point", null, 2.8, { look: PASTRY, facing: -2.6, grab: { l: [-7.33, 1.02, -4.78] }, face: "excited" })),
    till("s-give", deed("hear", null, 2.4, { look: "mate", facing: "mate", face: "smile" })),
    take("s-give", PLATE),
    deed("s-eat", "eat", 5.2, { look: "mate", facing: "mate", when: gets }),
    say(3, "mate", { facing: "mate", when: () => has && quiet() }),
    deed("s-eat", "eat", 4.6, { look: "mate", facing: "mate", when: gets }),
    deed("yum", "cheer", 2, { look: "mate", facing: "mate", face: "happy", when: gets }),
  )] };

  /* ================= 接水 ================= */
  const TAP: P3 = [-0.69, 0.75, -5.53];
  const GLASS: P3 = [-0.69, 0.52, -5.53];
  const STACK: P3 = [-0.52, 0.72, -5.67];
  const FOUNT: Point = [-0.69, -5.17];
  const BIN: Point = [0.43, -5.22];
  const LID: P3 = [0.43, 0.6, -5.58];
  const SHARE: P3 = [-0.99, 0.86, -4.97];
  const fill = (): Deed[] => [
    deed("w-cup", "pickUp", 1.3, { hand: STACK, carry: null }),
    deed("w-set", "putDown", 1.2, { hand: GLASS, carry: "cup" }),
    deed("w-press", "press", 5.6, { hand: TAP, carry: null, look: GLASS }),
    deed("w-take", "pickUp", 1.2, { hand: GLASS }),
    deed("w-got", null, 0.4, { carry: "cup", look: GLASS }),
  ];
  const toss: Deed[] = [deed("bin", "putDown", 1.9, { hand: LID }), deed("done", null, 0.4, { carry: null })];
  const waterTuan: Script = { stops: [
    stop(FOUNT, PI, ...fill(), ...give("w-give", SHARE, "cup"), ...fill(),
      deed("w-sip", "drink", 4.6, { look: "mate", facing: "mate", drink: "wellness" }), ...chat(3.4),
      deed("w-sip", "drink", 3.8, { look: "mate", facing: "mate", drink: "wellness" })),
    stop(BIN, PI, ...toss),
  ] };
  const waterShu: Script = { stops: [
    stop([-1.3, -4.78], 0.9,
      till("w-give", deed("watch", null, 2.6, { look: TAP, facing: "mate", face: "smile", carry: null })),
      till("w-give", say(3, "mate", { facing: "mate" })),
      till("w-give", deed("hear", null, 3, { look: "mate", facing: "mate", face: "happy" })),
      take("w-give", SHARE),
      deed("w-sip", "drink", 4.4, { look: "mate", facing: "mate", carry: "cup", drink: "wellness", when: gets }),
      say(2.6, "mate", { facing: "mate", when: () => has && quiet() })),
    { at: BIN, facing: PI, when: gets, do: toss },
  ] };

  /* ================= 門口 ================= */
  const C1 = at(eyes.c1!);
  const C0 = at(eyes.c0!);
  const entryTuan: Script = { stops: [
    stop([0.75, 2.9], 0.15,
      deed("look-round", null, 2, { look: [-0.74, 1.8, -5.9], facing: -2.7 }),
      say(2.8, "mate", { facing: "mate", when: () => quiet() && !!rounds?.here("shu") })),
    stop([-2.7, 3.86], W,
      deed("hi-1", "wave", 2.2, { look: C1, face: "happy" }), deed("ask-1", "talk", 3.4, { look: C1 }), deed("hear-1", null, 3.4, { look: C1, face: "smile" }),
      deed("hi-0", "wave", 2, { look: C0 }), deed("ask-0", "talk", 2.8, { look: C0 }), deed("hear-0", null, 2.8, { look: C0, face: "smile" })),
  ] };
  const entryShu: Script = { stops: [
    stop([1.5, 2.9], -0.15,
      say(2.6, "mate", { facing: "mate" }),
      deed("look-round", null, 1.6, { look: [4.6, 1, 2.4], facing: 1.4 })),
    stop([-2.7, 3.06], -0.95,
      deed("hi-1", "wave", 2, { look: C1, face: "happy" }), deed("hear", null, 3, { look: "mate", face: "smile" }),
      deed("ask-1", "talk", 3.2, { look: C1, when: () => live("tuan") !== "ask-1" }), deed("hear-1", null, 3.2, { look: C1, face: "smile" }),
      say(2.8, "mate", { facing: "mate" })),
  ] };

  const scripts: Record<string, Script> = {
    "main.tuan": { first: [{ at: [4.62, 3.42], facing: 2.28, do: [deed("hi-b", "wave", 1.7, { look: buddy, face: "happy" })] }], stops: [{ do: mainTuan }] },
    "main.shu": mainShu, "lunch.tuan": lunchTuan, "lunch.shu": lunchShu, "meeting.tuan": meetingTuan, "meeting.shu": meetingShu,
    "coffee.tuan": coffeeTuan, "coffee.shu": coffeeShu, "snacks.tuan": snacksTuan, "snacks.shu": snacksShu, "water.tuan": waterTuan, "water.shu": waterShu,
    "entry.tuan": entryTuan, "entry.shu": entryShu,
  };

  /* ================= the colleagues ================= */
  const now: CastNow = {};
  const reset = (): CastNow => {
    now.action = null;
    now.hand = now.targets = now.carry = null;
    now.look = undefined;
    now.drink = now.intensity = now.face = now.heading = now.pose = undefined;
    return now;
  };
  const KEYS_OF: Record<number, THREE.Vector3> = { 0: world([-5.49, 0.69, 3.66]), 1: world([-3.95, 0.69, 3.66]), 6: world([5.31, 0.69, -2.94]) };
  const plant = world([7.05, 0.95, 2.45]);
  const pot = world([6.94, 0.6, 2.22]);
  const leaf = world([6.86, 0.95, 2.14]);
  const hisScreen = world([5.6, 1, 2.3]);
  const show = world(SHOW);
  const pointer = { handL: world([4.8, 1.2, -5.74]) };
  const spot1 = world([4.8, 1.2, -5.74]);
  /** Whom of the two the colleagues at `where` hear just now. */
  const heardAt = (where: string): Who | null => (step !== where ? null : says("tuan") ? "tuan" : says("shu") ? "shu" : null);
  /** Who of the two is close to that colleague and wants something. */
  const asks = (ids: readonly string[]): Who | null => (ids.includes(id.tuan) ? "tuan" : ids.includes(id.shu) ? "shu" : null);

  const AT_DESKS = ["hi-1", "ask-1", "hear-1", "hi-0", "ask-0", "hear-0"];
  const AT_PLANT = ["say-b", "hear-b", "hi-b"];
  const AT_LUNCH = ["say-c", "hear-c"];

  function desk(i: 0 | 1, t: number): CastNow {
    const n = reset();
    const greeted = asks(AT_DESKS);
    if (greeted) {
      const what = id[greeted];
      n.look = who[greeted];
      n.heading = PI - 0.45;
      n.face = "smile";
      n.action = what.startsWith("hi") ? (what === `hi-${i}` ? "wave" : null) : what === `hear-${i}` ? "talk" : null;
      return n;
    }
    const c = (t + i * 1.2) % 34;
    const other = i ? eyes.c0! : eyes.c1!;
    if (c < 9 || (c >= 13 && c < 19)) {
      n.action = "type";
      n.hand = KEYS_OF[i]!;
    } else if (c < 13) n.look = undefined; // reads what is there
    else if (c < 26) {
      // a word with the neighbour, one after the other
      const mine = c < 22.5 === (i === 0);
      n.look = other;
      n.heading = i ? -PI + 0.5 : PI - 0.5;
      n.action = mine ? "talk" : null;
      if (!mine) n.face = "smile";
    } else if (c < 30.5) {
      n.action = "drink";
      n.drink = i ? "latte" : "coffee";
    } else n.action = i ? "stretch" : "writeNote";
    return n;
  }
  function byThePlant(t: number): CastNow {
    const n = reset();
    const w = asks(AT_PLANT);
    if (w) {
      n.look = who[w];
      n.heading = w === "tuan" ? -0.55 : -0.25;
      n.face = "smile";
      n.action = id[w] === "hear-b" ? "talk" : id[w] === "hi-b" ? "wave" : null;
      return n;
    }
    const c = t % 33;
    if (c < 9) {
      n.action = "waterPlant";
      n.carry = "wateringCan";
      n.hand = pot;
      n.look = pot;
    } else if (c < 14.5) {
      n.action = "wipe"; // dust on the leaves
      n.hand = leaf;
      n.look = plant;
    } else if (c < 20) n.action = "phone";
    else if (c < 25) {
      n.look = hisScreen; // a glance at the code from behind
      n.heading = -0.5;
      n.face = "focus";
      n.action = "writeNote";
    } else if (c < 29) n.action = "stretch";
    else n.look = plant;
    return n;
  }
  function front(t: number): CastNow {
    const n = reset();
    const w = heardAt("meeting");
    if (w) {
      n.look = who[w];
      n.heading = 0.35;
      n.action = clock % 7 < 3.5 ? "writeNote" : null;
      n.face = "smile";
      return n;
    }
    const c = t % 17;
    n.action = "talk";
    if (c < 6) {
      n.look = rounds?.here("tuan") && step === "meeting" ? who.tuan : eyes.notes!;
      n.heading = 0.4;
    } else if (c < 12.5) {
      // shows what is meant, with the hand on the picture
      const u = Math.sin((c - 6) * 0.9);
      pointer.handL.set(spot1.x + 0.03 + 0.06 * u, spot1.y + 0.1 * Math.cos((c - 6) * 1.3), spot1.z);
      n.targets = pointer;
      n.look = pointer.handL;
      n.heading = 0.95;
    } else {
      n.look = rounds?.here("shu") && step === "meeting" ? who.shu : eyes.notes!;
      n.heading = 0.45;
    }
    return n;
  }
  function atTheTable(t: number): CastNow {
    const n = reset();
    const w = heardAt("meeting");
    const c = t % 23;
    if (c < 7) {
      n.action = "type";
      n.hand = KEYS_OF[6]!;
    } else if (c < 12) {
      n.action = "writeNote";
      n.look = w ? who[w] : undefined;
    } else if (c < 19) n.look = w ? who[w] : show;
    else n.look = w ? who[w] : eyes.presenter!;
    if (w && c < 7) {
      n.action = null;
      n.look = who[w];
    }
    return n;
  }
  function atLunch(t: number): CastNow {
    const n = reset();
    const asked = asks(AT_LUNCH);
    if (asked) {
      n.look = who[asked];
      n.face = "smile";
      if (npc) n.action = "talk";
      return n;
    }
    const w = heardAt("lunch");
    const c = t % 24;
    if (npc) {
      n.action = "talk";
      n.look = c < 17 ? who.tuan : who.shu;
      return n;
    }
    if (w) n.look = who[w];
    n.action = c > 20.5 ? null : "eat";
    if (n.action === null) n.face = "happy";
    return n;
  }

  /* ---- what happens to the things ---- */
  function begun(what: string): void {
    if (what === "mug-take") holds = true;
    else if (what === "takes") given = true;
    else if (what === "hears") heard = true;
    else if (what === "gets") has = true;
  }
  function over(what: string): void {
    const gone = TAKES[what];
    if (gone) things[gone].visible = false;
    const back = PUTS[what];
    if (back) things[back].visible = true;
    if (what === "mug-down") holds = false;
    else if (what === "gift-down") given = false;
    else if (what === "say-re") heard = false;
    else if (what === "s-give") lap++;
    else if (what === "bin") has = false;
    else if (what === "yum") has = false;
  }
  function tidy(next: string | null, atOnce: boolean): void {
    step = next;
    for (const o of Object.values(things)) o.visible = true;
    things.gift.visible = false;
    // at once at the table: the boxes are with them already
    if (next === "lunch" && atOnce) things.cold.visible = things.hot.visible = false;
    if (next === "water") things.water.visible = false; // he brings the cup himself
    holds = given = heard = has = false;
    lap = 0;
    npc = null;
  }
  const HOLD: Record<string, readonly string[]> = {
    "茶水間咖啡機": ["c-press", "c-pour", "c-take"], "飲水機": ["w-press", "w-take"], // full until it is taken away
    "回收桶": ["bin"], "茶水間微波爐": ["h-press"],
    "公司冰箱": ["f-open", "cold-take", "f-got"], "公司零食櫃": ["s-open", "s-back", "s-pick", "s-take", "s-got"],
  };
  const touched = (d: string) => (["tuan", "shu"] as const).some((w) => id[w] === d && (rounds?.doing(w)?.t ?? 0) > 0.55);
  /** Doors stay open while somebody steps closer. */
  const open: Record<string, boolean> = {};
  let ajar = 0;
  const seen: Record<Who, string> = { tuan: "", shu: "" };
  return {
    scripts,
    meet(r) { rounds = r; },
    begin(next, atOnce) {
      if (next !== step || atOnce) tidy(next, atOnce);
    },
    tick(t) {
      const dt = Math.min(0.1, Math.max(0, t - clock));
      clock = t;
      const doing = rounds?.doing("tuan") ?? rounds?.doing("shu");
      if (doing && doing.step !== step) tidy(doing.step, false);
      for (const [i, w] of (["tuan", "shu"] as const).entries()) {
        const v = visitors[i]!;
        const d = rounds?.doing(w);
        id[w] = d?.id ?? "";
        const seated = (step === "main" && w === "tuan") || step === "lunch" || step === "meeting";
        who[w].set(v.x, v.y + (seated ? 1.03 : 1.16), v.z);
        if (id[w] !== seen[w]) {
          if (seen[w]) over(seen[w]);
          if (id[w]) begun(id[w]);
          seen[w] = id[w];
        }
      }
      // the colleague at the table, or in front, has the word when neither of the two has
      const free = !id.tuan.startsWith("say") && !id.shu.startsWith("say");
      npc = is("hear-c") || (step === "lunch" && free && is("eat") && t % 24 >= 15 && t % 24 < 18.6) ? eyes.lunch! : step === "meeting" && free ? eyes.presenter! : null;
      if (touched("f-open")) open["公司冰箱"] = true;
      if (touched("f-shut") || step !== "lunch") open["公司冰箱"] = false;
      if (touched("s-open")) open["公司零食櫃"] = true;
      if (touched("s-shut") || step !== "snacks") open["公司零食櫃"] = false;
      (fridge.userData as { one?: boolean }).one = step === "lunch";
      (cabinet.userData as { one?: boolean }).one = step === "snacks";
      ajar += Math.max(-dt * 1.6, Math.min(dt * 1.6, (touched("h-open") || is("hot-take") ? 1 : 0) - ajar));
      (micro.userData as { held?: number }).held = ajar;
    },
    goal(label) {
      const by = HOLD[label];
      // the first one of a row sets it going: once the hand is on it
      return open[label] || by?.some((d, n) => (n ? is(d) : touched(d))) ? 1 : 0;
    },
    busy: (label) => label === "茶水間微波爐" && ajar > 0,
    opened(label, v) { k[label] = v; },
    cast(i, t) {
      if (i === 0 || i === 1) return desk(i, t);
      if (i === 3) return byThePlant(t);
      if (i === 4) return front(t);
      if (i === 6) return atTheTable(t);
      if (i === 10) return atLunch(t);
      return null;
    },
  };
}
