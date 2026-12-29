import { useEffect, useRef } from "react";
import { PLACE_ICON } from "../buttonIcons";
import { AFTER_OUT, STORY, isStep, usesAfter, type Use } from "../interact";
import { BREATH, goNow, onceMore, quietOf } from "../once";
import { PLACE_ACTS } from "../placeActs";
import { DONE_LINE, SOLO, activityOf, soloLasts, workOf, type Doing, type Resolved, type SoloId } from "../scenes";
import type { PlaceId, Who } from "../sceneTypes";
import type { Once } from "./useOnce";

/* When something is over: hands empty, a breath, and then what comes next by itself or is offered. One hook for each kind of thing. */

/** Between one job and the next at work; a job where nobody looks and so nothing is told (seconds). */
const WORK_PAUSE = 9;
const WORK_UNSEEN = 130;
/** Who has just eaten doesn't sit down to eat again because of the clock. */
const FULL_MS = 3 * 3600_000;
const BOTH: readonly Who[] = ["tuan", "shu"];
/** In case nobody says that it is over, a row still goes on (seconds). */
const LATE = 90;

export interface OnceView {
  /** The frozen picture for pictures of the app: nothing goes on by itself. */
  frozen: boolean;
  resolved: Resolved;
  auto: boolean;
  doing: Doing | null;
  /** Nothing else is on top of what they do together. */
  free: boolean;
  moment: boolean;
  settled: boolean;
  since: { at: number; there: boolean };
  /** Who has got to where they are to be. */
  at: Record<Who, boolean>;
  solo: Partial<Record<Who, SoloId>>;
  /** Both are at work by the timetable, seen from home. */
  office: boolean;
  /** The person in focus. */
  me: Who;
  panel: string | null;
  /** It goes on by itself in steps (App's nextStep). */
  hasNext: boolean;
  label: string;
  endSolo(who: Who, id: SoloId): void;
  cook(): void;
  dishes(): void;
  leaveBath(): void;
  /** On to another act of the place, without a word. */
  goOn(place: PlaceId, step: number): void;
  say(line: string): void;
}

/** What they do together at home: as long as the table says, then a breath with nothing in hand, then something quiet. */
function useShared(once: Once, v: OnceView): void {
  const { resolved, frozen, free } = v;
  const left = !frozen && free && v.since.there && !once.baseDone && once.lasts !== null && resolved !== "cook" ? once.lasts : 0;
  const ref = useRef<() => void>(() => {});
  ref.current = () => {
    if (once.baseDone) {
      once.spend(true);
      if (resolved === "eat") v.dishes(); // the dishes come after the meal
      else if (resolved === "spa") v.leaveBath();
      return;
    }
    if (resolved === "eat") once.refs.ateAt = Date.now();
    once.spend(false);
    once.setDone({ label: activityOf(resolved).label, uses: usesAfter(resolved) });
    if (DONE_LINE[resolved]) v.say(DONE_LINE[resolved]!);
  };
  useEffect(() => {
    if (!left) return;
    const t = window.setTimeout(() => ref.current(), Math.max(4, left - (Date.now() - v.since.at) / 1000) * 1000);
    return () => window.clearTimeout(t);
  }, [left, once.baseKey]);
  const breathes = !frozen && free && once.baseDone && !once.resting;
  useEffect(() => {
    if (!breathes) return;
    const t = window.setTimeout(() => ref.current(), BREATH * 1000);
    return () => window.clearTimeout(t);
  }, [breathes, once.baseKey]);
  useEffect(() => {
    // Cooking by the clock is the whole of it, from the sink to the table and the dishes.
    if (frozen || !free || once.baseDone) return;
    if (resolved === "cook") {
      once.spend(true);
      v.cook();
    } else if (resolved === "eat" && v.auto && Date.now() - once.refs.ateAt < FULL_MS) once.spend(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [free, once.baseDone, once.baseKey]);
}

/** One of them alone: from when they are there. */
function useAlone(once: Once, v: OnceView): void {
  const there = BOTH.filter((who) => v.solo[who] && !v.moment && soloLasts(v.solo[who]!) !== null && v.at[who]).map((who) => `${who} ${v.solo[who]!}`).join();
  const ref = useRef(v);
  ref.current = v;
  useEffect(() => {
    if (v.frozen || !there) return;
    const timers = there.split(",").map((pair) => {
      const [who, id] = pair.split(" ") as [Who, SoloId];
      return window.setTimeout(() => {
        ref.current.endSolo(who, id);
        if (who === ref.current.me) once.setDone({ label: SOLO[id].label, uses: usesAfter(id) });
      }, soloLasts(id)! * 1000);
    });
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [there]);
}

/** Two things that suit after this one: those it names, then the next ones of the place, first what they haven't done today. */
function suits(place: PlaceId, name: string, seen: ReadonlySet<string>): Use[] {
  const all = PLACE_ACTS[place];
  const at = Math.max(0, all.findIndex((a) => a.step === name));
  const order = [...(AFTER_OUT[`${place}/${name}`] ?? []).map((n) => all.find((a) => a.step === n)), ...all.slice(at + 1), ...all.slice(0, at)];
  const uses: Use[] = [];
  for (const again of [false, true]) {
    for (const a of order) {
      if (!a || uses.length > 1 || a.step === name || STORY.has(a.step) || uses.some((u) => isStep(u) && u.step === a.step) || seen.has(a.step) !== again) continue;
      uses.push({ step: a.step, label: a.label, icon: PLACE_ICON[a.label] ?? "star" });
    }
  }
  return uses;
}

/** Outside the places say when it is over. The next one of a row follows; otherwise they are asked what next, and after a while look for something quiet. */
function useOuting(once: Once, v: OnceView): void {
  const { doing } = v;
  const { refs, outOver } = once;
  const key = once.acts && doing?.kind === "outing" ? `${doing.place} ${doing.step}` : "";
  const name = once.acts?.tuan.split("/")[1] ?? "";
  const ref = useRef({ over: () => {}, quiet: () => {} });
  ref.current = {
    over: () => {
      const [next, was] = [refs.follow, goNow()];
      refs.follow = null;
      next?.();
      if (goNow() !== was || doing?.kind !== "outing" || v.hasNext) return; // the next one of the row has begun
      once.setDone({ label: v.label, uses: suits(doing.place, name, refs.visited.steps) });
    },
    quiet: () => {
      if (doing?.kind !== "outing" || v.panel || v.hasNext) return;
      const step = quietOf(doing.place, PLACE_ACTS[doing.place]);
      if (step < 0 || PLACE_ACTS[doing.place][step]!.step === name) return;
      onceMore();
      v.goOn(doing.place, step);
    },
  };
  useEffect(() => {
    const [at = ""] = key.split(" ") as [PlaceId | ""];
    if (refs.visited.place !== at || !at) refs.visited = { place: at, steps: new Set() };
    if (name) refs.visited.steps.add(name);
  }, [key, name, refs]);
  const atIt = key !== "" && v.settled;
  useEffect(() => {
    if (!atIt) return;
    const t = window.setTimeout(() => { const run = refs.there; refs.there = null; run?.(); }, 2200);
    const late = window.setTimeout(() => { if (refs.follow) ref.current.over(); }, LATE * 1000);
    return () => { window.clearTimeout(t); window.clearTimeout(late); };
  }, [atIt, key, refs]);
  useEffect(() => {
    if (!outOver) return;
    const t = window.setTimeout(() => ref.current.over(), 1000);
    const q = window.setTimeout(() => ref.current.quiet(), (BREATH + 1) * 1000);
    return () => { window.clearTimeout(t); window.clearTimeout(q); };
  }, [outOver, key, v.panel]);
}

/** At work: one thing done, a pause, the next different one. */
function useWork(once: Once, v: OnceView): void {
  const { doing } = v;
  const working = once.acts ? doing?.kind === "outing" && doing.step === 0 && (doing.place === "it" || doing.place === "clinic") : v.office;
  const jobOf = (who: Who): string => {
    if (!working || v.frozen || !(v.settled || v.at[who])) return "";
    return once.outside[who] === workOf(who, once.jobs[who]) ? "done" : `at ${once.jobs[who]}`;
  };
  const ref = useRef(once);
  ref.current = once;
  const wait = (who: Who, state: string) => {
    if (!state) return;
    const t = window.setTimeout(() => ref.current.nextJob(who), (state === "done" ? WORK_PAUSE : WORK_UNSEEN) * 1000);
    return () => window.clearTimeout(t);
  };
  const [his, hers] = [jobOf("tuan"), jobOf("shu")];
  useEffect(() => wait("tuan", his), [his]);
  useEffect(() => wait("shu", hers), [hers]);
}

/** Everything that goes on by itself once something is over. */
export function useOnceFlow(once: Once, view: OnceView): void {
  useShared(once, view);
  useAlone(once, view);
  useOuting(once, view);
  useWork(once, view);
  const { done, setDone, acts } = once;
  const away = acts !== null;
  useEffect(() => {
    // At home the news is told for half a minute; outside it stays until they pick something.
    if (!done || away) return;
    const t = window.setTimeout(() => setDone(null), 30_000);
    return () => window.clearTimeout(t);
  }, [done, away, setDone]);
}
