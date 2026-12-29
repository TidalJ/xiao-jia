import * as THREE from "three";
import type { Effects } from "./parts/characters/types";
import type { ClinicRole } from "./parts/clinic/people";
import type { Cue, Step } from "./parts/clinic/script";
import type { Point } from "./plan";
import type { ClinicRaw } from "./placesClinic";
import { visitors, type CastNow, type Deed, type RoundsView, type Script, type Stop } from "./placesTypes";

/* ------------------------------------------------------------------ */
/* What the two do in the clinic, station by station, and how the staff */
/* and the patients answer to it. All numbers in the clinic's axes.     */
/* ------------------------------------------------------------------ */

const PI = Math.PI;
const E = PI / 2; // looking to +x
const W = -PI / 2;

export interface ClinicActs {
  scripts: Record<string, Script>;
  meet(r: RoundsView): void;
  begin(step: string | null): void;
  /** They have done the step to its end. */
  rest(step: string): void;
  /** Every frame, before the script of the clinic. */
  /** Is the blanket of bed B drawn over whoever lies there? */
  covered(): boolean;
  react(t: number): void;
  cast(i: number, t: number): CastNow | null;
}

/** The bed at the window side is needed for one of the two. */
const NEEDS_BED = new Set(["inject", "bed", "tcmTreat"]);
/** Bed B's own patient: sitting on its edge, or resting on the bench by the water. */
const EDGE: Point = [1.55, -3.3];
const BENCH: Point = [10.52, -4.68];
const PACE = 1.05;

export function clinicActs(raw: ClinicRaw, ox: number, oz: number): ClinicActs {
  const p = raw.clinic;
  let rounds: RoundsView | null = null;
  const by = (id: string) => rounds?.by(id) ?? null;
  /** She begins when he sits or lies where he should. */
  const settled = (step: string): Deed => {
    const ready = () => { const he = rounds?.doing("tuan"); return !rounds?.here("tuan") || (!!he && he.step === step && !he.first); };
    return { id: "settle", action: null, seconds: 25, look: "mate", when: () => !ready(), until: ready };
  };
  const atHim = () => ["wipe-arm", "shot", "plaster", "shot-pulse", "shot-temp"].some((d) => by(d) !== null);
  /** One at a time at the water: the next goes when he has taken his cup to the bench. */
  const tuanHasSat = () => {
    const he = rounds?.doing("tuan");
    return !rounds?.here("tuan") || (!!he && he.step === "rest" && !he.first);
  };
  /** A bone of somebody in the clinic, a little moved, in world numbers. */
  const on = (role: ClinicRole, bone: string, dx = 0, dy = 0, dz = 0) => {
    const v = new THREE.Vector3();
    let b: THREE.Object3D | undefined;
    return () => {
      const q = p.crowd[role];
      if (!q || !q.root.visible) return null;
      b ??= q.root.getObjectByName(bone);
      if (!b) return null;
      b.getWorldPosition(v);
      v.x += dx;
      v.y += dy;
      v.z += dz;
      return v;
    };
  };
  const eyes = (role: ClinicRole) => on(role, "head", 0, 0.04, 0);

  /* ---- 照顧病人: 小鼠 goes from bed to bed, 小團 helps ---- */
  const A = eyes("patient-e");
  const B = eyes("patient-b");
  const NURSE = eyes("nurse");
  let lap = 0;
  const odd = () => lap % 2 === 1;
  const even = () => !odd();
  /** The others come in one after the other: nobody is looked after before they lie there. */
  const present = (role: ClinicRole) => !!p.crowd[role]?.root.visible;
  const aThere = () => present("patient-e");
  const bThere = () => at.b === "bed" && present("patient-b");
  /** Now and then the nurse runs off to bandage somebody: nobody reports to an empty chair. */
  const nurseIn = () => present("nurse") && p.crowd.nurse!.pose === "sit";
  const TRAY: [number, number, number] = [-3.43, 0.76, -3.1];
  const rounds1: Stop[] = [
    // both beds still empty: she gets things ready at the trolley
    { at: "trolley-use", when: () => !aThere() && !bThere(), do: [
      { id: "prep", action: "wipe", seconds: 3, hand: TRAY, until: aThere },
      { id: "prep-note", action: "writeNote", seconds: 3.5, look: TRAY, until: aThere },
    ] },
    { at: [-2.2, -3.72], facing: E + 0.12, when: aThere, do: [
      { id: "a-talk", action: "talk", seconds: 3.2, look: A },
      { id: "a-temp", action: "checkTemp", seconds: 4.8, hand: on("patient-e", "head", 0, 0.1, 0.02), look: A, facing: E + 0.6, when: even },
      { id: "a-pulse", action: "takePulse", seconds: 5.2, hand: on("patient-e", "handR", 0, 0.03, 0), look: A, when: odd },
      { id: "a-note", action: "writeNote", seconds: 3.4, look: A },
    ] },
    { at: [-2.2, -3.12], facing: E, when: aThere, do: [{ id: "a-tuck", action: "tuckIn", seconds: 4, hand: [-1.8, 0.62, -3.1], look: A }] },
    { at: "trolley-use", when: bThere, do: [{ id: "trolley", action: "pickUp", seconds: 1.5, hand: TRAY, carry: "medicine" }] },
    { at: [1.08, -3.78], facing: 0.75, when: bThere, do: [
      { id: "b-talk", action: "talk", seconds: 2.6, look: B },
      { id: "b-med", action: "giveCup", seconds: 2.4, hand: on("patient-b", "handR", 0, 0.05, 0), look: B },
      { id: "b-drink", action: null, seconds: 3.6, look: B, carry: null },
      { id: "b-temp", action: "checkTemp", seconds: 4.6, hand: on("patient-b", "head", -0.1, 0.1, -0.05), look: B, when: odd },
      { id: "b-pulse", action: "takePulse", seconds: 5.2, hand: on("patient-b", "handR", 0, 0.02, 0), look: B, when: even },
      { id: "b-note", action: "writeNote", seconds: 3.2, look: B },
    ] },
    { at: [0.3, 0.42], facing: PI, when: nurseIn, do: [
      { id: "desk-talk", action: "talk", seconds: 3, look: NURSE },
      { id: "desk-note", action: "writeNote", seconds: 3.6, look: NURSE, when: odd },
    ] },
    { when: () => { lap++; return false; }, do: [] },
  ];
  const helps: Stop[] = [
    { at: [-1.55, -2.14], facing: PI, when: aThere, do: [
      { id: "a-foot", action: "tuckIn", seconds: 3.8, hand: [-1.55, 0.6, -2.56], look: A },
      { id: "a-chat", action: "talk", seconds: 4.5, look: A },
    ] },
    { at: "laundry-use", when: () => bThere() || !aThere(), do: [
      { id: "linen", action: "pickUp", seconds: 1.5, hand: [4.0, 0.78, -1.3], carry: "towel" },
      { id: "linen-wait", action: null, seconds: 20, look: "mate", when: () => !bThere(), until: bThere },
    ] },
    { at: [1.98, -2.14], facing: PI + 0.35, when: bThere, do: [
      { id: "b-foot", action: "putDown", seconds: 1.3, hand: [1.85, 0.58, -2.58], look: B, carry: null },
      { id: "b-tuck", action: "tuckIn", seconds: 3.4, hand: [1.85, 0.58, -2.58], look: B },
      { id: "b-chat", action: "talk", seconds: 5, look: B },
      { id: "b-listen", action: null, seconds: 2.6, look: B },
    ] },
    { at: [1.3, 0.42], facing: PI + 0.75, when: nurseIn, do: [{ id: "desk-chat", action: "talk", seconds: 3.6, look: NURSE }] },
    { at: "fruit-use", do: [{ id: "fruit", action: "pickUp", seconds: 1.5, hand: [5.1, 0.9, -3.4], carry: "bowl" }], when: () => false },
  ];

  /* ---- 前台登記 ---- */
  const DESK = eyes("receptionist");
  const register: Record<"tuan" | "shu", Stop[]> = {
    tuan: [{ do: [
      { id: "reg-ask", action: "talk", seconds: 4, look: DESK },
      { id: "reg-card", action: "putDown", seconds: 1.6, hand: [-7.6, 1.06, -6.2], look: DESK },
      { id: "reg-hear", action: null, seconds: 3.4, look: DESK },
      { id: "reg-tell", action: "talk", seconds: 3.6, look: DESK },
      { id: "reg-mate", action: null, seconds: 3, look: "mate" },
    ] }],
    shu: [{ do: [
      { id: "form", action: "writeNote", seconds: 5.5, look: [-8.3, 1.04, -6.25] },
      { id: "form-ask", action: "talk", seconds: 3, look: DESK },
      { id: "form-on", action: "writeNote", seconds: 4, look: [-8.3, 1.04, -6.25] },
      { id: "form-mate", action: "talk", seconds: 3, look: "mate" },
    ] }],
  };

  /* ---- 問診: the doctor asks, comes round the desk, listens and measures ---- */
  const DOC = eyes("doctor");
  /** The doctor stands before him with the stethoscope: he keeps still and she keeps quiet. */
  const examines = () => present("doctor") && p.crowd.doctor!.pose === "stand";
  const talking = () => !examines();
  const consult: Record<"tuan" | "shu", Stop[]> = {
    tuan: [{ do: [
      { id: "ill-1", action: "talk", seconds: 4.5, look: DOC, when: talking, until: examines },
      { id: "ill-2", action: null, seconds: 4, look: DOC, when: talking, until: examines },
      { id: "ill-3", action: "talk", seconds: 3, look: DOC, when: talking, until: examines },
      { id: "ill-still", action: null, seconds: 24, look: DOC, face: "smile", when: examines, until: talking },
    ] }],
    shu: [{ at: [2.14, -8.02], facing: W + 0.1, do: [
      { action: null, seconds: 4.2, look: DOC },
      { action: "talk", seconds: 3, look: DOC, when: talking, until: examines },
      { action: null, seconds: 2.5, look: "mate" },
      { action: "writeNote", seconds: 4, look: DOC },
      { action: "talk", seconds: 2.6, look: "mate", when: talking, until: examines },
    ] }],
  };
  const exam: Step[] = [
    { t: 0, at: [-0.6, -8.83], h: 0.35, pose: "sit", surface: 0.44, action: "talk" }, { t: 4.5, action: "type", h: 0 }, { t: 8, action: "talk", h: 0.35 },
    { t: 10.6, action: null, pose: "stand", surface: 0, path: [[0.02, -9.1], [0.62, -9.25], [1.1, -8.56]] },
    { t: 13.2, h: 0.55, action: "stethoscope" }, { t: 19, action: "checkTemp" }, { t: 24, action: "writeNote" }, { t: 27, action: "talk" },
    { t: 30, action: null, path: [[0.62, -9.25], [0.02, -9.1], [-0.5, -8.95]] }, { t: 32.6, at: [-0.6, -8.83], h: 0, pose: "sit", surface: 0.44 }, { t: 33.6, action: "type" }, { t: 38, action: null },
  ];
  const EXAM_LOOP = 38.6;

  /* ---- 量血壓 ---- */
  const ARM: [number, number, number] = [1.2, 0.74, -7.5];
  const pressure: Record<"tuan" | "shu", Stop[]> = {
    tuan: [{ do: [
      { id: "arm", action: null, seconds: 6, grab: { l: ARM }, look: "mate" },
      { id: "arm-watch", action: null, seconds: 5, grab: { l: ARM }, look: [1.5, 0.9, -6.98] },
      { id: "arm-talk", action: null, seconds: 3, grab: { l: ARM }, look: "mate", face: "smile" },
    ] }],
    // out of his way until he sits
    shu: [{ at: [0.2, -6.7], facing: 2.4, do: [settled("bp")] }, { at: [0.84, -7.2], facing: 2.25, do: [
      { id: "cuff", action: "bandage", seconds: 4.6, hand: [1.22, 0.78, -7.5], look: [1.22, 0.78, -7.5] },
      { id: "pump", action: "press", seconds: 3.6, hand: [1.27, 0.9, -7], facing: 1.12, look: [1.4, 0.94, -6.98] },
      { id: "reading", action: "takePulse", seconds: 4.6, hand: [1.2, 0.78, -7.52], look: [1.4, 0.94, -6.98] },
      { id: "bp-note", action: "writeNote", seconds: 3.4, look: [1.4, 0.94, -6.98], facing: 1.3 },
      { id: "bp-tell", action: "talk", seconds: 3, look: "mate" },
      { id: "cuff-off", action: "bandage", seconds: 3.2, hand: [1.22, 0.78, -7.5], look: [1.22, 0.78, -7.5] },
    ] }],
  };

  /* ---- 打針換藥: he sits on the edge of bed B, his right arm towards her ---- */
  const SHOT: [number, number, number] = [1.44, 0.86, -3.52];
  /** The next one waits at the foot of the curtain until the patient has gone. */
  const waitForBed: Stop & { at: Point } = { at: [-0.3, -1.86], facing: 2.5, when: () => at.b !== "bench", do: [
    { id: "bye", action: "wave", seconds: 2, look: B }, { action: null, seconds: 9, look: B, until: () => bGone() },
  ] };
  const needles: Record<"tuan" | "shu", Stop[]> = {
    tuan: [{ do: [
      { id: "shot-hear", action: null, seconds: 3, look: "mate", grab: { r: [1.2, 0.74, -3.56] } },
      { id: "shot-brave", action: null, seconds: 5, look: [0.4, 1.1, -1.6], face: "scared", grab: { r: [1.2, 0.74, -3.56] }, when: () => by("wipe-arm") !== null || by("shot") !== null },
      { id: "shot-ok", action: null, seconds: 5, look: "mate", face: "smile", grab: { r: [1.2, 0.74, -3.56] }, when: () => atHim() && by("wipe-arm") === null && by("shot") === null, until: () => !atHim() },
      { id: "shot-talk", action: "talk", seconds: 3.4, look: "mate", when: () => !atHim(), until: atHim },
      { id: "shot-rub", action: "stretch", seconds: 3, look: [0.4, 1.2, -2.6], when: () => !atHim(), until: atHim },
    ] }],
    shu: [
      { at: [1.02, -3.76], facing: 1.05, do: [
        settled("inject"),
        { id: "shot-tell", action: "talk", seconds: 3, look: "mate", carry: null },
        { id: "wipe-arm", action: "wipe", seconds: 2.8, hand: SHOT, look: SHOT },
        { id: "shot", action: "acupuncture", seconds: 4.4, hand: SHOT, look: SHOT },
        { id: "plaster", action: "bandage", seconds: 4.6, hand: SHOT, look: SHOT },
        { id: "shot-praise", action: "talk", seconds: 3, look: "mate" },
      ] },
      { at: [1.02, -3.76], facing: 1.05, do: [
        { id: "shot-note", action: "writeNote", seconds: 4, look: "mate" },
        { id: "shot-pulse", action: "takePulse", seconds: 5, hand: [1.22, 0.76, -3.56], look: "mate" },
        { id: "shot-chat", action: "talk", seconds: 4, look: "mate" },
        { id: "shot-temp", action: "checkTemp", seconds: 4.4, hand: [1.4, 1.2, -3.42], look: "mate" },
      ] },
    ],
  };
  const FROM_TROLLEY: Stop & { at: string } = { at: "trolley-use", do: [{ id: "trolley", action: "pickUp", seconds: 1.5, hand: [-3.43, 0.76, -3.1], carry: "medicine" }] };

  /* ---- 躺著休息: she looks after him at the bed ---- */
  const HEAD: [number, number, number] = [1.72, 0.78, -4.12];
  const watch: Stop[] = [
    { at: [1.14, -3.05], facing: E, do: [
      settled("bed"),
      { id: "tuck", action: "tuckIn", seconds: 4.2, hand: [1.55, 0.62, -3.05], look: HEAD },
    ] },
    { at: [1.14, -3.8], facing: E + 0.45, do: [
      { id: "brow", action: "checkTemp", seconds: 4.8, hand: HEAD, look: HEAD },
      { id: "lull", action: "talk", seconds: 3, look: HEAD },
      { id: "wrist", action: "takePulse", seconds: 5, hand: [1.58, 0.64, -3.62], look: HEAD, facing: E - 0.2 },
      { id: "chart", action: "writeNote", seconds: 3.6, look: HEAD },
    ] },
    { at: "bedside-use", facing: PI, do: [{ id: "flowers", action: "pickUp", seconds: 1.5, hand: [0.85, 0.66, -4.36], when: () => false }] },
  ];

  /* ---- 候診, 喝水休息, 看書 ---- */
  const PAPER: Stop & { at: Point } = { at: [-8.66, -2.75], facing: W, do: [{ id: "paper", action: "pickUp", seconds: 1.4, hand: [-9.08, 0.44, -2.75], carry: "book" }] };
  const wait: Record<"tuan" | "shu", Script> = {
    tuan: { stops: [{ do: [
      { action: "phone", seconds: 6 }, { id: "wait-look", action: null, seconds: 3, look: DESK }, { id: "wait-ask", action: "talk", seconds: 3.6, look: "mate" },
      { action: "phone", seconds: 5 }, { action: "stretch", seconds: 3.4 },
    ] }] },
    shu: { first: [PAPER], stops: [{ do: [
      { action: "read", seconds: 7 }, { action: null, seconds: 2.6, look: DESK }, { action: "read", seconds: 4 }, { id: "wait-say", action: "talk", seconds: 3.4, look: "mate" },
    ] }] },
  };
  const LEVER: [number, number, number] = [11.46, 0.8, -4.58];
  const rest: Record<"tuan" | "shu", Script> = {
    tuan: {
      first: [{ at: "water-use", do: [{ id: "water", action: "press", seconds: 3.2, hand: LEVER, drink: "wellness" }, { id: "cup", action: "pickUp", seconds: 1.2, hand: [11.44, 0.66, -4.6], carry: "cup", drink: "wellness" }] }],
      stops: [{ do: [
        { action: "drink", seconds: 7, drink: "wellness" }, { action: "talk", seconds: 4, look: "mate", carry: null }, { action: null, seconds: 3, look: "mate" }, { action: "stretch", seconds: 3 },
      ] }],
    },
    shu: {
      first: [{ at: [10.3, -3.15], facing: 2.4, do: [{ action: null, seconds: 45, look: LEVER, until: tuanHasSat }] },
        { at: "water-use", do: [{ id: "water-2", action: "press", seconds: 3.2, hand: LEVER, drink: "wellness" }, { id: "cup-2", action: "pickUp", seconds: 1.2, hand: [11.44, 0.66, -4.6], carry: "cup", drink: "wellness" }] }],
      stops: [{ do: [
        { action: "drink", seconds: 6, drink: "wellness" }, { action: null, seconds: 3, look: "mate", carry: null }, { action: "talk", seconds: 4, look: "mate" }, { action: null, seconds: 3, look: [5.1, 0.9, -3.4] },
      ] }],
    },
  };
  const water: Record<"tuan" | "shu", Script> = {
    tuan: { stops: [{ at: "water-use", do: [
      { id: "water", action: "press", seconds: 3.4, hand: LEVER, drink: "wellness" },
      { id: "cup", action: "pickUp", seconds: 1.2, hand: [11.44, 0.66, -4.6], carry: "cup", drink: "wellness" },
      { id: "give", action: "giveCup", seconds: 2.4, facing: "mate", look: "mate" },
      { id: "given", action: null, seconds: 1, facing: "mate", look: "mate", carry: null },
      { id: "water-2", action: "press", seconds: 3.4, hand: LEVER, drink: "wellness" },
      { id: "cup-2", action: "pickUp", seconds: 1.2, hand: [11.44, 0.66, -4.6], carry: "cup", drink: "wellness" },
      { id: "sip", action: "drink", seconds: 8, facing: "mate", look: "mate", drink: "wellness" },
      { action: "talk", seconds: 4, facing: "mate", look: "mate", carry: null },
    ] }] },
    shu: { stops: [{ at: [10.78, -4.02], facing: 1.95, do: [
      { id: "thirsty", action: "talk", seconds: 3, look: "mate", when: () => by("water") !== null },
      { id: "want", action: null, seconds: 7, look: "mate", facing: "mate", until: () => by("give") !== null },
      { id: "take", action: "giveCup", seconds: 3, look: "mate", facing: "mate", until: () => by("given") !== null },
      { id: "got", action: "drink", seconds: 9, look: "mate", facing: "mate", carry: "cup", drink: "wellness" },
      { action: "talk", seconds: 4, look: "mate", facing: "mate", carry: null },
    ] }] },
  };
  const wash = (x: number): Script => ({ stops: [{ do: [
    { id: "wash", action: "washHands", seconds: 7, hand: [x, 0.96, -10.26] },
    { action: "mirror", seconds: 4 },
    { action: "talk", seconds: 3, look: "mate" },
  ] }] });
  /** Side by side at the shelf, each at their own books. */
  const shelf = (z: number): Stop & { at: Point } => ({ at: [11.04, z], facing: E, do: [{ id: "shelf", action: "pickUp", seconds: 1.4, hand: [11.42, 0.56, z], carry: "book" }] });
  const read = (z: number, more: Deed[]): Script => ({ first: [shelf(z)], stops: [{ do: [{ action: "read", seconds: 7 }, ...more, { action: "read", seconds: 5 }] }] });

  /* ---- 中醫: the wrist on the counter, Dr. Chen feels the pulse ---- */
  const WRIST: [number, number, number] = [10.24, 0.88, 0.5];
  const CHEN: [number, number, number] = [10.93, 1.2, 0.5];
  const CHING: [number, number, number] = [10.93, 1.18, -1.12];
  const pulse: Record<"tuan" | "shu", Stop[]> = {
    tuan: [{ do: [
      { id: "tcm-pulse", action: null, seconds: 8, grab: { r: WRIST }, look: CHEN },
      { id: "tcm-tell", action: "talk", seconds: 4, look: CHEN },
      { id: "tcm-pulse-2", action: null, seconds: 6, grab: { l: [10.24, 0.88, 0.4] }, look: CHEN },
      { id: "tcm-hear", action: null, seconds: 3.4, look: CHEN },
    ] }],
    shu: [{ do: [
      { action: null, seconds: 4, look: WRIST }, { action: "writeNote", seconds: 4.4, look: CHEN }, { action: "talk", seconds: 3.4, look: CHEN }, { action: null, seconds: 3, look: "mate" }, { action: "talk", seconds: 3, look: "mate" },
    ] }],
  };

  /* ---- 拔罐刮痧針灸: he lies on his belly on bed B, she stands at his back ---- */
  const BACK: [number, number, number] = [1.68, 0.7, -3.86];
  const cups: Effects = { cupping: true, cupMarks: false, shaMarks: false, guasha: false, needles: false, cupPart: "back", cupCount: 5 };
  const marks: Effects = { cupping: false, cupMarks: true, shaMarks: false, guasha: false, needles: false, cupPart: "back", cupCount: 5 };
  const scrape: Effects = { cupping: false, cupMarks: false, shaMarks: true, guasha: true, needles: false, cupPart: "back" };
  const pins: Effects = { cupping: false, cupMarks: false, shaMarks: false, guasha: false, needles: true, cupPart: "back" };
  const bare: Effects = { cupping: false, cupMarks: false, shaMarks: true, guasha: false, needles: false, cupPart: "back" };
  const treat: Record<"tuan" | "shu", Stop[]> = {
    tuan: [{ do: [
      { id: "on-1", action: null, seconds: 60, effects: bare, until: () => by("cup-on") !== null || by("scrape") !== null || by("pin") !== null },
      { action: null, seconds: 40, effects: cups, when: () => by("cup-on") !== null, until: () => by("cup-off") !== null },
      { action: null, seconds: 30, effects: marks, when: () => by("cup-off") !== null, until: () => by("scrape") !== null },
      { action: null, seconds: 30, effects: scrape, when: () => by("scrape") !== null, until: () => by("pin") !== null },
      { action: null, seconds: 30, effects: pins, when: () => by("pin") !== null, until: () => by("rest") !== null },
    ] }],
    shu: [{ at: [1.16, -3.7], facing: E + 0.3, do: [
      settled("tcmTreat"),
      { id: "ready", action: "talk", seconds: 2.4, look: BACK, carry: null },
      { id: "cup-on", action: "applyCupping", seconds: 9, hand: BACK, look: BACK },
      { id: "cup-wait", action: "writeNote", seconds: 4, look: BACK },
      { id: "cup-off", action: "applyCupping", seconds: 3, hand: BACK, look: BACK },
      { id: "scrape", action: "guasha", seconds: 9, hand: BACK, look: BACK },
      { id: "scrape-ask", action: "talk", seconds: 2.6, look: HEAD },
      { id: "pin", action: "acupuncture", seconds: 9, hand: BACK, look: BACK },
      { id: "pin-wait", action: "takePulse", seconds: 5, hand: [1.5, 0.62, -3.5], look: HEAD },
      { id: "rest", action: "wipe", seconds: 3.6, hand: BACK, look: BACK },
    ] }],
  };

  /* ---- 抓藥: 小青 takes the herbs from the drawers, weighs and wraps them ---- */
  const herbs: Record<"tuan" | "shu", Stop[]> = {
    tuan: [{ do: [
      { id: "slip", action: "putDown", seconds: 1.5, hand: [10.16, 0.88, -0.98], look: CHING },
      { id: "herb-ask", action: "talk", seconds: 3.4, look: CHING },
      { id: "herb-watch", action: null, seconds: 5, look: [10.35, 1.15, -1.12] },
      { id: "herb-hear", action: null, seconds: 3.6, look: CHING },
      { id: "herb-bag", action: "pickUp", seconds: 1.4, hand: [10.16, 0.9, -0.86], carry: "medicine", look: [10.16, 0.9, -0.86] },
      { id: "herb-thank", action: "talk", seconds: 3.6, look: CHING },
      { id: "herb-show", action: null, seconds: 3, look: "mate" },
      { action: null, seconds: 0.4, carry: null },
    ] }],
    shu: [{ do: [
      { id: "smell", action: "pickUp", seconds: 1.8, hand: [10.16, 0.92, -0.3], look: [10.16, 0.92, -0.3] },
      { action: "talk", seconds: 3.4, look: "mate" },
      { action: null, seconds: 3.6, look: [10.35, 1.15, -1.12] },
      { action: "writeNote", seconds: 4.4, look: CHING },
      { action: "talk", seconds: 3.4, look: CHING },
    ] }],
  };

  const scripts: Record<string, Script> = {
    "main.shu": { stops: rounds1 }, "main.tuan": { stops: helps },
    "desk.tuan": { stops: register.tuan }, "desk.shu": { stops: register.shu },
    "consult.tuan": { stops: consult.tuan }, "consult.shu": { stops: consult.shu },
    "bp.tuan": { stops: pressure.tuan }, "bp.shu": { stops: pressure.shu, loop: 1 },
    "inject.tuan": { first: [waitForBed], stops: needles.tuan }, "inject.shu": { first: [FROM_TROLLEY], stops: needles.shu, loop: 1 },
    "bed.tuan": { first: [waitForBed], stops: [{ do: [{ action: null, seconds: 9 }] }] }, "bed.shu": { stops: watch },
    "wait.tuan": wait.tuan, "wait.shu": wait.shu, "rest.tuan": rest.tuan, "rest.shu": rest.shu,
    "water.tuan": water.tuan, "water.shu": water.shu, "wash.tuan": wash(9.27), "wash.shu": wash(10.25),
    "read.tuan": read(-2.45, [{ action: "talk", seconds: 3.6, look: "mate" }, { action: null, seconds: 3, look: "mate" }]),
    "read.shu": read(-3.05, [{ action: null, seconds: 3.4, look: "mate" }, { action: "talk", seconds: 3.6, look: "mate" }]),
    "tcm.tuan": { stops: pulse.tuan }, "tcm.shu": { stops: pulse.shu },
    "tcmTreat.tuan": { first: [waitForBed], stops: treat.tuan }, "tcmTreat.shu": { first: [FROM_TROLLEY], stops: treat.shu },
    "tcmHerbs.tuan": { stops: herbs.tuan }, "tcmHerbs.shu": { stops: herbs.shu },
    "entry.tuan": { stops: [{ do: [{ action: "wave", seconds: 2.4, look: DESK }, { action: null, seconds: 3.4 }, { action: "talk", seconds: 3, look: "mate" }, { action: null, seconds: 3, look: DESK }] }] },
    "entry.shu": { stops: [{ do: [{ action: null, seconds: 2.4, look: DESK }, { action: "talk", seconds: 3, look: "mate" }, { action: "wave", seconds: 2.4, look: DESK }, { action: null, seconds: 3.6 }] }] },
  };

  /* ------------------------------------------------------------------ */
  /* The patient of bed B walks over to the bench when the bed is needed  */
  /* ------------------------------------------------------------------ */
  const at: { b: "bed" | "bench" | "toBench" | "toBed" } = { b: "bed" };
  const sitAt = (q: Point, y: number, h: number): Step => ({ t: 0, at: q, h, pose: "sit", surface: y, action: null, mood: null, hidden: false, blend: 0.9 });
  p.stage("patient-b", [sitAt(EDGE, 0.5, W)], 0, true);
  const where = () => p.crowd["patient-b"]?.root.position;
  const bGone = () => { const q = where(); return !q || at.b === "bench" || Math.hypot(q.x - EDGE[0], q.z - EDGE[1]) > 2.4; };
  function send(to: "bench" | "bed"): void {
    const q = where();
    if (!q || !rounds) {
      at.b = to;
      p.stage("patient-b", [to === "bed" ? sitAt(EDGE, 0.5, W) : sitAt(BENCH, 0.4, 0)], 0, true);
      return;
    }
    const from: Point = [q.x, q.z];
    const near: Point = to === "bed" ? [0.86, -3.3] : [10.52, -3.94];
    const start: Point = Math.hypot(from[0] - EDGE[0], from[1] - EDGE[1]) < 0.2 ? [0.86, -3.3] : Math.hypot(from[0] - BENCH[0], from[1] - BENCH[1]) < 0.2 ? [10.52, -3.94] : from;
    const way = rounds.path(start, near);
    let len = 0;
    let last = start;
    for (const w of way) { len += Math.hypot(w[0] - last[0], w[1] - last[1]); last = w; }
    const secs = len / PACE;
    at.b = to === "bed" ? "toBed" : "toBench";
    const seat = to === "bed" ? EDGE : BENCH;
    p.stage("patient-b", [
      { t: 0, at: start, h: start === from || start[0] > 5 ? 0 : W, pose: "stand", surface: 0, blend: start === from ? 0.1 : 1.1, hidden: false, action: null, mood: null },
      { t: 1.2, path: way },
      { t: 1.2 + secs, h: to === "bed" ? W : 0 },
      { ...sitAt(seat, to === "bed" ? 0.5 : 0.4, to === "bed" ? W : 0), t: 1.6 + secs },
    ]);
    arrives = secs + 2.6;
  }
  let arrives = 0;
  let step: string | null = null;
  /** The blanket of bed B: over him from the moment she draws it up, or a little after he lay down alone. */
  let cover = false;
  const covers = (): boolean => {
    if (step !== "bed" || !rounds) return false;
    const he = rounds.doing("tuan");
    if (!he) return cover; // on his way, or the page was asleep for a moment
    if (he.step !== "bed" || he.first) return false;
    const she = rounds.doing("shu");
    return cover || (she?.id === "tuck" ? she.t > 1.1 : ["brow", "lull", "wrist", "chart"].includes(she?.id ?? "") || (!rounds.here("shu") && he.t > 2.5));
  };

  /* ---- how they answer ---- */
  const cue: Record<"a" | "b" | "nurse" | "desk" | "doc", Cue> = { a: {}, b: {}, nurse: {}, desk: {}, doc: {} };
  /** Eyes of the two in the clinic's axes (for its own people) and in world numbers (for Dr. Chen and 小青). */
  const eye = visitors.map(() => new THREE.Vector3());
  const eyeOut = visitors.map(() => new THREE.Vector3());
  const CHEST = new THREE.Vector3(1.29, 0.76, -8.02);
  const BROW = new THREE.Vector3(1.34, 1.2, -8.02);
  const out = (x: number, y: number, z: number) => new THREE.Vector3(ox + x, y, oz + z);
  const PULSE = out(...WRIST);
  const PAN = out(10.45, 1.17, -1.12);
  const WRAP = out(10.52, 0.86, -0.98);
  const DRAWER_1 = out(11.2, 1.15, -1.0);
  const DRAWER_2 = out(11.2, 0.86, -1.3);
  const NOW: [CastNow, CastNow] = [{}, {}];
  const sip = { until: -1 };
  let before = 0;
  /** The doctor comes round the desk once he sits there, and goes back to work when it is over. */
  let examining = false;
  const calm = () => {
    if (examining) p.stage("doctor", null);
    examining = false;
  };
  return {
    scripts, rest: calm,
    meet(r) { rounds = r; },
    begin(next) {
      if (next === step) return;
      const was = step;
      step = next;
      // whoever they came for is made first
      p.first(next === "consult" ? ["doctor"] : next === "desk" || next === "entry" ? ["receptionist"] : ["patient-e", "patient-b"]);
      if (was === "consult") calm();
      const need = next !== null && NEEDS_BED.has(next);
      if (need && at.b !== "bench" && at.b !== "toBench") send("bench");
      if (!need && next !== null && at.b !== "bed" && at.b !== "toBed") send("bed");
    },
    covered: () => cover,
    react(t) {
      const dt = Math.min(0.2, Math.max(0, t - before));
      before = t;
      if (at.b === "toBed" || at.b === "toBench") {
        arrives -= dt;
        if (arrives <= 0) at.b = at.b === "toBed" ? "bed" : "bench";
      }
      if (!rounds) return;
      cover = covers();
      for (const [i, v] of visitors.entries()) {
        eyeOut[i]!.set(v.x, v.y + 1.16, v.z);
        eye[i]!.set(v.x - ox, v.y + 1.16, v.z - oz);
      }
      const s = rounds.doing("shu");
      const m = rounds.doing("tuan");
      const q = p.cues;

      if (step === "consult" && !examining && m?.step === "consult") {
        examining = true;
        p.stage("doctor", exam, EXAM_LOOP, true);
      }

      // the one in bed A turns the head to whoever stands there and gives the hand
      const a = s?.id.startsWith("a-") ? s : m?.id.startsWith("a-") ? m : null;
      if (a) {
        cue.a.mood = a.id === "a-pulse" ? "armR" : a === m ? "greetFoot" : a.id === "a-talk" && a.t > 1.4 ? "chatR" : "greetR";
        q["patient-e"] = cue.a;
      } else delete q["patient-e"];

      // the one on bed B looks at who is with her, holds out the arm, takes the medicine and drinks
      const b = s?.id.startsWith("b-") ? s : m?.id.startsWith("b-") ? m : null;
      const c = cue.b;
      c.action = undefined; c.mood = undefined; c.face = undefined; c.look = undefined;
      if (at.b === "bed" || at.b === "bench") {
        if (b) {
          const from = eye[b === s ? 1 : 0]!;
          c.look = from;
          c.face = "smile";
          if (b.id === "b-pulse") c.mood = "armOutR";
          else if (b.id === "b-med") { c.mood = "armOutR"; sip.until = t + 5; }
          else if (b.id === "b-drink" || (b === m && t < sip.until)) { c.action = "drink"; c.look = null; }
          else if ((b.id === "b-chat" || b.id === "b-talk") && b.t % 5 > 2.6) c.action = "talk";
          else if (b.id === "b-listen") c.action = "talk";
        } else c.action = t % 26 < 12 ? "read" : t % 26 < 18 ? null : "phone";
        q["patient-b"] = c;
      } else delete q["patient-b"];

      // the nurse at the desk looks up when somebody reports to her
      const n = s?.id.startsWith("desk-") ? s : m?.id.startsWith("desk-") ? m : null;
      if (n && p.crowd.nurse?.pose === "sit") {
        cue.nurse.look = eye[n === s ? 1 : 0]!;
        cue.nurse.face = "smile";
        cue.nurse.action = n.t > 1.6 ? "talk" : null;
        q.nurse = cue.nurse;
      } else delete q.nurse;

      // the desk in the lobby answers
      const r = m?.id.startsWith("reg-") ? m : s?.id === "form-ask" ? s : null;
      if (step === "desk" && r) {
        cue.desk.look = eye[r === s ? 1 : 0]!;
        cue.desk.face = "smile";
        cue.desk.action = r.id === "reg-hear" ? "talk" : r.id === "reg-tell" || r.id === "reg-mate" ? "type" : null;
        q.receptionist = cue.desk;
      } else if (m?.step === "entry" && m.t > 0.6) {
        cue.desk.look = eye[0]!;
        cue.desk.face = "smile";
        cue.desk.action = m.id === "" && m.t < 2.4 ? "wave" : null;
        q.receptionist = cue.desk;
      } else delete q.receptionist;

      // the doctor's hands on the patient
      if (step === "consult") {
        const d = p.crowd.doctor;
        const act = d?.pose === "stand" ? d.action : null;
        cue.doc.look = d && (d.pose === "stand" || d.action === "talk") ? eye[0]! : null;
        cue.doc.hand = act === "stethoscope" ? CHEST : act === "checkTemp" ? BROW : null;
        q.doctor = cue.doc;
      } else delete q.doctor;
    },
    cast(i, t) {
      const N = NOW[i]!;
      N.look = undefined; N.hand = null; N.face = undefined; N.carry = null; N.action = null;
      const m = rounds?.doing("tuan") ?? null;
      if (i === 0) {
        // Dr. Chen: two fingers on the wrist, listens, explains; otherwise he sorts his notes
        if (m?.step === "tcm") {
          N.look = eyeOut[0]!;
          if (m.id.startsWith("tcm-pulse")) { N.action = "takePulse"; N.hand = PULSE; N.face = "focus"; } else N.action = m.id === "tcm-hear" ? "talk" : null;
        } else { const c = t % 24; N.action = c < 9 ? "writeNote" : c < 13 ? "read" : c < 19 ? "writeNote" : null; }
        return N;
      }
      // 小青: drawer, scale, paper; she looks up at whoever is at the counter
      const c = t % 21;
      const guest = m?.step === "tcmHerbs" ? m : null;
      if (guest && (guest.id === "herb-ask" || guest.id === "herb-hear" || guest.id === "herb-thank" || guest.id === "slip")) {
        N.heading = W;
        N.look = eyeOut[0]!;
        N.action = guest.id === "herb-hear" ? "talk" : null;
        return N;
      }
      if (guest?.id === "herb-watch") { N.heading = W; N.action = "putDown"; N.hand = PAN; N.look = PAN; return N; }
      if (c < 3) { N.heading = E; N.action = "openDoor"; N.hand = DRAWER_1; }
      else if (c < 5) { N.heading = E; N.action = "pickUp"; N.hand = DRAWER_1; }
      else if (c < 8) { N.heading = W; N.action = "putDown"; N.hand = PAN; }
      else if (c < 11) { N.heading = E; N.action = "openDoor"; N.hand = DRAWER_2; }
      else if (c < 14) { N.heading = W; N.action = "putDown"; N.hand = PAN; }
      else if (c < 19) { N.heading = W; N.action = "wipe"; N.hand = WRAP; }
      else { N.heading = W; N.action = "writeNote"; }
      N.look = N.hand;
      return N;
    },
  };
}
