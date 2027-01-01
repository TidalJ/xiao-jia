import type { ActPose } from "./placeActs";
import type { Deed, Script } from "./placesTypes";
import type { PersonAction } from "./parts/characters/types";
import type { Who } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* Everything is done ONCE: from its beginning to its end, and then it  */
/* is over. Hands empty, a look at each other, and whatever comes next. */
/* What goes on for a while has its length in one table, not in every   */
/* single act.                                                          */
/* ------------------------------------------------------------------ */

/** Seconds from when they are at it. "stays": until somebody ends it, a finger or the clock.
    What is not listed takes as long as its own movements take, once. */
export const LASTS: Readonly<Record<string, number | "stays">> = {
  /* at home, by the name of the activity; the same for both and for one alone */
  sleep: "stays", work: "stays", sofa: "stays", tv: "stays",
  eat: 80, cook: 45, spa: 150, balcony: 150, phone: 120, book: 150, roundSofa: 150, wellness: 90,
  workout: 75, dumbbell: 60, hoop: 60, scale: 12, cat: 84, groom: 14, toilet: 16, shower: 26,
  /* outside, by place and step */
  "it/main": 80,
  "gym/跑步機": 100, "gym/瑜伽": 100, "gym/動感單車": 100,
  "pool/main": 80, "pool/swim": 40, "pool/wade": 50, "pool/edge": 45,
  "travel/sunbathe": 80, "travel/campfire": 80, "travel/rest": 60,
  "play/main": 110, "play/swing": 45, "play/seesaw": 40,
  /* places whose acts have no story of their own: by what the hands do */
  talk: 6, wave: 3, cheer: 3, phone_out: 12, read_out: 14, press: 4, carry: 5, push: 6, acupuncture: 14, pulseArm: 16,
  browseClothes: 14, changeClothes: 7, mirrorPose: 9, tryShoe: 8, shoeWalk: 9, tryJewelry: 10, sleep_out: 16,
  eat_out: 20, drink_out: 18, sit_out: 14, side_out: 16, hug: 7, holdBaby: 10, washHands: 8, stir: 8,
  "garden/harvest1": 13, "garden/harvest2": 13, "garden/harvest3": 13,
  "garden/harvest4": 13, "garden/harvest5": 13, "garden/harvest6": 13,
  "garden/eggs": 13, "garden/henFeed": 12, "garden/henPet": 11, "garden/henHome": 11,
  "upstairs/stairsUp": 10, "upstairs/tenantMeal": 26, "upstairs/tenantChat": 14,
  "upstairs/tenantRent": 10,
  "upstairs/tenantVisit1": 12, "upstairs/tenantVisit2": 12, "upstairs/tenantVisit3": 12,
  "upstairs/tenantVisit4": 12, "upstairs/tenantVisit5": 12,
};
/** Seconds they stand or sit there afterwards with nothing in hand, before they look for something quiet by themselves. */
export const BREATH = 14;

/** Outside: the quiet thing they turn to by themselves when they have stood about long enough, the first of these that a place has. */
const QUIET: readonly string[] = ["rest", "bench", "wait", "coffee", "main"];
/** Its number in the list of the place; -1 at the hospital, where one thing leads to the next and nobody walks off. */
export const quietOf = (place: string, acts: readonly { step: string }[]): number => {
  const name = place === "hospital" ? undefined : QUIET.find((n) => acts.some((a) => a.step === n));
  return acts.findIndex((a) => a.step === name);
};

/* ---- outside: the acts of the places ---- */

/** Movements that simply go on: these get longer when an act is to last, everything around them stays as it is. */
const KEEPS_ON = new Set<PersonAction | null>(["treadmill", "spinBike", "yoga"]);
/** The script of an act, as long as the table says. */
export function lasting(key: string, script: Script): Script {
  const want = LASTS[key];
  if (typeof want !== "number") return script;
  const deeds = script.stops.flatMap((s) => s.do);
  const long = deeds.filter((d) => KEEPS_ON.has(d.action)).reduce((sum, d) => sum + d.seconds, 0);
  const all = deeds.reduce((sum, d) => sum + d.seconds, 0);
  if (!long) return { ...script, lasts: want };
  const k = Math.max(1, (want - (all - long)) / long);
  // looks at each other stay short
  return { ...script, stops: script.stops.map((s) => ({ ...s, do: s.do.map((d) => (KEEPS_ON.has(d.action) && d.seconds > 3 ? { ...d, seconds: d.seconds * k } : d)) })) };
}
const COMPANY = new Set<PersonAction | null>(["talk", "wave", "cheer"]);
/** An act without a story of its own: what the table of the places says, once, and a word with each other. */
export function plain(key: string, act: ActPose, alone: () => boolean): Script {
  const { action = null, drink, intensity, effects } = act;
  const by = action ?? act.pose;
  const seconds = [LASTS[key], LASTS[`${by}_out`], LASTS[by]].find((n) => typeof n === "number") as number | undefined;
  const main: Deed = { action, drink, intensity, effects, seconds: seconds ?? 8, look: COMPANY.has(action) ? "mate" : undefined };
  // who is ready first looks at the other one until both are, and doesn't begin again
  return { loop: 1, stops: [
    { do: [COMPANY.has(action) ? { ...main, when: () => !alone() } : main] },
    { do: [{ action: null, seconds: 2.4, look: "mate" }] },
  ] };
}

/* ---- the news that something is over ---- */

/** Who has done what to its end: "clinic/bp". */
export type Over = Readonly<Partial<Record<Who, string>>>;
let over: Over = {};
let go = 0;
const ears = new Set<() => void>();
const tell = () => { for (const f of [...ears]) f(); };
export const overNow = (): Over => over;
export function onOver(f: () => void): () => void {
  ears.add(f);
  return () => { ears.delete(f); };
}
export function setOver(who: Who, key: string | null): void {
  if ((over[who] ?? null) === key) return;
  const { [who]: _was, ...rest } = over;
  over = key ? { ...rest, [who]: key } : rest;
  tell();
}
/** Has this one done to its end what they came for in this place? */
export const isOver = (place: string, who: Who): boolean => over[who]?.startsWith(`${place}/`) ?? false;
/** Which go this is: the same act is done again only in a new one. */
export const goNow = (): number => go;
export function onceMore(): void {
  go++;
  if (!over.tuan && !over.shu) return;
  over = {};
  tell();
}
