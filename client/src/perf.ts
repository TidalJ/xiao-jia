/* First-screen timing instrumentation.
 *
 * The home's load is staged, and each stage stamps a mark here so a
 * slow open can be attributed instead of guessed at:
 *
 *   perf-module          bundle started evaluating (this module is the
 *                        first import, so its eval is the bundle's start)
 *   imports-evaluated    three.js + House3D + App module graph evaluated
 *   app-mounted          React mounted, HUD on screen over the HTML skeleton
 *   getstate-start/done  shared-state read (never blocks the first frame:
 *                        the scene renders from defaults until it lands;
 *                        its duration is exposed as getstateMs on
 *                        window.__HOME_PERF__ and, once settled, on
 *                        documentElement.dataset.getstateMs, with its
 *                        own log line whenever it lands — before or
 *                        after settled — so the settle tail is visible)
 *   house-effect-start   3D setup began (renderer, lights, controls)
 *   skeleton-built       floors/walls/doors/major furniture + people + cat
 *   first-frame          skeleton frame rendered to the canvas
 *   settled              first frame painted and interactive — this is
 *                        the settle signal; decor, panel code and sync
 *                        data are progressive and never hold it open
 *   decor-start          deferred decor construction began (after settle)
 *   decor-complete       deferred decor built and revealed, full res
 *   sync-warm            non-first-screen panel data warmed at idle
 *
 * Every stage logs one console line as it happens —
 * `[perf] <stage>=<ms>ms (+<delta>ms)` — so even a load that stalls
 * mid-way leaves a trail, and settled / decor-complete each log the
 * full breakdown. Marks are mirrored to performance.mark("home:<stage>")
 * and to window.__HOME_PERF__ ({ marks, settledAt, logs }) for
 * capture/probe tools; settled also fires a "home-settled" event plus
 * documentElement.dataset.settled / .settleMs. The settle budget is
 * 2000ms from navigation start; the settled line reports whether the
 * first interactive frame made it.
 */

export type PerfStage =
  | "perf-module"
  | "imports-evaluated"
  | "app-mounted"
  | "getstate-start"
  | "getstate-done"
  | "getstate-error"
  | "house-effect-start"
  | "skeleton-built"
  | "first-frame"
  | "settled"
  | "decor-start"
  | "decor-complete"
  | "sync-warm";

export const SETTLE_BUDGET_MS = 2000;

interface HomePerf {
  marks: Partial<Record<PerfStage, number>>;
  settledAt: number | null;
  /** getState round-trip once it lands (done or error), else null. */
  getstateMs: number | null;
  logs: string[];
}

const perf: HomePerf = { marks: {}, settledAt: null, getstateMs: null, logs: [] };
let lastMarkAt = 0;

function publish(): void {
  if (typeof window === "undefined") return;
  (window as unknown as { __HOME_PERF__: HomePerf }).__HOME_PERF__ = perf;
  // Same breakdown on the root element, for tools that can read the
  // DOM but not page globals. Written only at settled / decor-complete
  // so the instrumentation itself adds no DOM mutations (and no
  // settle-window noise) while the first frame is loading.
  if (perf.settledAt !== null || perf.marks["decor-complete"] !== undefined) {
    document.documentElement.dataset.perf = JSON.stringify(perf.marks);
  }
}

function logLine(line: string): void {
  perf.logs.push(line);
  console.info(line);
}

/** getState timing segment for log lines, wherever it currently stands. */
function getstateSegment(): string {
  const start = perf.marks["getstate-start"];
  const done = perf.marks["getstate-done"] ?? perf.marks["getstate-error"];
  if (start === undefined) return "getstate=not-started";
  if (done === undefined) return `getstate=start@${start}ms pending`;
  const failed = perf.marks["getstate-done"] === undefined;
  return `getstate=start@${start}ms ${failed ? "error" : "done"}@${done}ms duration=${done - start}ms`;
}

/** Stamp a stage once (first stamp wins); returns its time in ms. */
export function markStage(stage: PerfStage): number {
  const existing = perf.marks[stage];
  if (existing !== undefined) return existing;
  const at = Math.round(performance.now());
  perf.marks[stage] = at;
  try {
    performance.mark(`home:${stage}`);
  } catch {
    /* marks are diagnostics only */
  }
  logLine(`[perf] ${stage}=${at}ms (+${at - lastMarkAt}ms)`);
  lastMarkAt = at;
  if (stage === "getstate-done" || stage === "getstate-error") {
    // Expose the getState tail explicitly: it usually lands after
    // settled, so the settled breakdown alone never shows its cost.
    const start = perf.marks["getstate-start"];
    perf.getstateMs = start === undefined ? null : at - start;
    logLine(
      `[perf] ${getstateSegment()} settledAt=${perf.settledAt === null ? "pending" : `${perf.settledAt}ms`}`,
    );
    if (perf.settledAt !== null && perf.getstateMs !== null && typeof window !== "undefined") {
      document.documentElement.dataset.getstateMs = String(perf.getstateMs);
    }
  }
  publish();
  return at;
}

export function stageAt(stage: PerfStage): number | null {
  return perf.marks[stage] ?? null;
}

function breakdown(): string {
  return (Object.entries(perf.marks) as [PerfStage, number][])
    .sort((a, b) => a[1] - b[1])
    .map(([stage, ms]) => `${stage}=${ms}ms`)
    .join(" ");
}

/** Log the whole stage breakdown (settled, decor-complete, …). */
export function logPerfSummary(reason: string): void {
  logLine(`[perf] summary via=${reason} ${breakdown()}`);
  publish();
}

/**
 * Declare the page settled: the skeleton first frame is painted and
 * interactive. Fires exactly once, as soon as that frame exists —
 * progressive decor, lazy panel code and idle sync warming continue
 * afterwards without reopening the settle.
 */
export function markSettled(source: string): void {
  if (perf.settledAt !== null) return;
  const at = markStage("settled");
  perf.settledAt = at;
  publish();
  if (typeof window !== "undefined") {
    (window as unknown as { __SETTLED_AT__: number }).__SETTLED_AT__ = at;
    document.documentElement.dataset.settled = "true";
    document.documentElement.dataset.settleMs = String(at);
    if (perf.getstateMs !== null) {
      document.documentElement.dataset.getstateMs = String(perf.getstateMs);
    }
    window.dispatchEvent(new CustomEvent("home-settled", { detail: { at, source } }));
  }
  // Navigation timing splits "the bundle was slow to arrive" from
  // "the bundle was slow to run" when settle misses its budget.
  let nav = "";
  try {
    const entry = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (entry) {
      nav = ` navResponseEnd=${Math.round(entry.responseEnd)}ms navDomInteractive=${Math.round(entry.domInteractive)}ms`;
    }
  } catch {
    /* diagnostics only */
  }
  logLine(
    `[perf] settled=${at}ms via=${source} budget=${SETTLE_BUDGET_MS}ms withinBudget=${at <= SETTLE_BUDGET_MS}${nav} ${getstateSegment()} ${breakdown()}`,
  );
}

// This module is imported first in main.tsx, so evaluating it is the
// bundle's first work after the HTML skeleton paints.
markStage("perf-module");
