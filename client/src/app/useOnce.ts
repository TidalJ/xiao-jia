import { useRef, useState, useSyncExternalStore } from "react";
import type { Use } from "../interact";
import { LASTS, onOver, onceMore, overNow, type Over } from "../once";
import { actsOut, type ActivityId, type Doing, type Resolved } from "../scenes";
import type { PlaceId, Who } from "../sceneTypes";

/* ------------------------------------------------------------------ */
/* Everything is done once (once.ts). This holds what App needs to know */
/* about it: what is over, what they are really at, what suits next.    */
/* What happens when something is over is in useOnceFlow.ts.            */
/* ------------------------------------------------------------------ */

const BOTH: readonly Who[] = ["tuan", "shu"];
export interface OnceInput {
  /** What they do together, by choice or by the clock. */
  resolved: Resolved;
  saved: ActivityId;
  /** The part of the day. */
  part: string;
  doing: Doing | null;
  out: boolean;
  moment: boolean;
  /** Who is at something of their own just now. */
  apart: Record<Who, boolean>;
  /** When the choice was saved, 0 = not known. */
  chosenAt: number;
}
/** What has just ended, and what suits next. */
export interface Done { label: string; uses: readonly Use[] }
interface Refs {
  /** Runs once the act they are at outside is over: the next one of a row. */
  follow: (() => void) | null;
  /** Runs a moment after they have got there: the new clothes are on behind the curtain. */
  there: (() => void) | null;
  /** What they have done on this outing. */
  visited: { place: PlaceId | ""; steps: Set<string> };
  ateAt: number;
}
export interface Once {
  outside: Over;
  /** The shared activity as it was begun, and whether that is over; `resting`: since then they have sat down with something quiet. */
  baseKey: string;
  baseDone: boolean;
  resting: boolean;
  /** What they are really at: after an activity is done, something quiet on the sofa. */
  acting: Resolved;
  /** Seconds the shared activity takes, null = until somebody ends it. */
  lasts: number | null;
  /** They have chosen it here, not the clock. */
  chosen: boolean;
  /** At work: the how manieth thing of the day each of them is at. */
  jobs: Record<Who, number>;
  /** Names of what each of them is at outside, null at home; and whether both have done that to its end. */
  acts: Record<Who, string> | null;
  outOver: boolean;
  done: Done | null;
  refs: Refs;
  setDone(d: Done | null): void;
  spend(rest: boolean): void;
  nextJob(who: Who): void;
  /** Something else is asked for: it begins from its start, also when it is the same again. */
  begin(fresh: boolean): void;
  /** A shared activity is chosen. */
  choose(): void;
  /** Another part of the day. */
  newPart(): void;
}

export function useOnce({ resolved, saved, part, doing, out, moment, apart, chosenAt }: OnceInput): Once {
  const outside = useSyncExternalStore(onOver, overNow);
  const [choice, setChoice] = useState(0); // tells one choice from the next, also when it is the same again
  const [spent, setSpent] = useState<{ key: string; rest: boolean } | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [jobs, setJobs] = useState<Record<Who, number>>({ tuan: 0, shu: 0 });
  const refs = useRef<Refs>({ follow: null, there: null, visited: { place: "", steps: new Set() }, ateAt: 0 }).current;

  const baseKey = `${choice}|${saved}|${resolved}|${part}`;
  const length = LASTS[resolved];
  const lasts = typeof length === "number" ? length : null;
  // Chosen a good while ago, before this page was opened or on the other phone: that is over by now.
  const longAgo = saved !== "auto" && choice === 0 && chosenAt > 0 && lasts !== null && Date.now() - chosenAt > (lasts + 90) * 1000;
  const baseDone = spent?.key === baseKey || longAgo;
  const resting = longAgo || (baseDone && spent?.rest === true);
  const acts = doing?.kind === "outing" && out ? actsOut(doing.place, doing.step, jobs) : null;
  return {
    outside, baseKey, baseDone, resting, acting: resting ? "sofa" : resolved, lasts, chosen: choice > 0, jobs, acts,
    outOver: acts !== null && !moment && BOTH.every((who) => apart[who] || outside[who] === acts[who]),
    done, refs, setDone,
    spend: (rest) => setSpent({ key: baseKey, rest }),
    nextJob: (who) => setJobs((j) => ({ ...j, [who]: j[who] + 1 })),
    begin: (fresh) => {
      onceMore();
      refs.follow = refs.there = null;
      if (fresh || acts) setDone(null); // what suits next outside means nothing at home
    },
    choose: () => {
      setChoice((n) => n + 1);
      setDone(null);
    },
    newPart: () => {
      onceMore();
      setDone(null);
      setJobs({ tuan: 0, shu: 0 });
    },
  };
}

/** Since when they are at it, not on the way; a new thing starts its list from the beginning. */
export function useSince(doing: Doing | null, once: Once, settled: boolean): { at: number; there: boolean } {
  const part = (name: string) => (doing && name in doing ? String((doing as unknown as Record<string, unknown>)[name]) : "");
  const key = doing ? [doing.kind, part("mode"), part("stage"), part("step")].join("|") : `${once.baseKey}|${once.acting}`;
  const since = useRef({ key: "", at: Date.now(), there: false });
  if (since.current.key !== key) since.current = { key, at: Date.now(), there: false };
  else if (!settled && !since.current.there) since.current.at = Date.now();
  else since.current.there = true;
  return since.current;
}
