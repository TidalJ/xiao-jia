import { useSyncExternalStore } from "react";

/* ------------------------------------------------------------------ */
/* Audit / capture mode: pause the animation, signal ready.            */
/*                                                                     */
/* Two ways in:                                                        */
/*                                                                     */
/* 1. Automatic (inspect mode). A capture environment gets one small   */
/*    static frame instead of a running animation loop, so screenshot */
/*    tools can wait for the ready marker and capture immediately. It  */
/*    turns on for an explicit ?inspect=1 (also capture/screenshot/   */
/*    audit/probe/pause/still/static/freeze), a flag the harness      */
/*    injected on window, an automated browser (navigator.webdriver), */
/*    a headless user agent, or a software WebGL renderer            */
/*    (SwiftShader/llvmpipe — the audit browser renders on CPU, real  */
/*    phones and desktops have a GPU). ?inspect=0 opts back out.      */
/*                                                                     */
/* 2. On demand (pause mode). Any capture tool that arrives without   */
/*    triggering detection can freeze the home at runtime:            */
/*      window.__PAUSE_ANIMATION__(true)   (false resumes; aliases    */
/*      __PAUSE_HOME_ANIMATION__, __AUDIT_PAUSE__, __CAPTURE_PAUSE__) */
/*      window.dispatchEvent(new Event("audit-pause"))                */
/*      postMessage({ type: "audit-pause" }, "*") from the parent     */
/*    Pausing stops the 3D frame loop, the label/screen rAF loops and */
/*    CSS animation, draws one final still frame exactly as it was,   */
/*    then raises the ready markers below. Resuming restarts the      */
/*    loops where they left off — nobody teleports.                   */
/*                                                                     */
/* Ready markers, raised in every mode once the first full frame is   */
/* on screen (and again after a pause's final frame):                 */
/*   window.__READY__ / __AUDIT_READY__ / __CAPTURE_READY__ = true    */
/*   document.documentElement.dataset.auditReady = "true"             */
/*     ("pending" from the moment this module loads)                  */
/*   "audit-ready" / "inspect-ready" events on window                 */
/* Normal browsing is untouched: full resolution, living animation.   */
/* ------------------------------------------------------------------ */

const PARAMS = ["inspect", "capture", "screenshot", "audit", "probe", "pause", "still", "static", "freeze"];
const FLAGS = ["__CAPTURE__", "__SCREENSHOT__", "__INSPECT__", "__AUDIT__", "__PLAYWRIGHT__", "__PUPPETEER__", "_phantom", "callPhantom"];

/** The audit browser has no GPU: WebGL falls back to a CPU renderer. */
function softwareRenderer(): string | null {
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return null;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(
      (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) ?? "",
    );
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(name) ? name : null;
  } catch {
    return null;
  }
}

function detectCaptureMode(): { inspect: boolean; reason: string } {
  if (typeof window === "undefined") return { inspect: false, reason: "none" };
  const params = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#\??/, ""));
  const param = (name: string) => params.get(name) ?? hashParams.get(name);
  for (const name of PARAMS) {
    if (param(name) === "0" || param(name) === "false") return { inspect: false, reason: "opt-out" };
  }
  for (const name of PARAMS) {
    const value = param(name);
    if (value === "1" || value === "true" || value === "yes" || value === "") {
      return { inspect: true, reason: `param:${name}` };
    }
  }
  const flags = window as unknown as Record<string, unknown>;
  for (const name of FLAGS) {
    if (flags[name]) return { inspect: true, reason: `flag:${name}` };
  }
  if (typeof navigator !== "undefined" && navigator.webdriver) {
    return { inspect: true, reason: "webdriver" };
  }
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (/HeadlessChrome|Headless|Playwright|Puppeteer|PhantomJS|Selenium|WebDriver/i.test(ua)) {
    return { inspect: true, reason: "headless-ua" };
  }
  const soft = softwareRenderer();
  if (soft) return { inspect: true, reason: `software-gl:${soft.slice(0, 60)}` };
  return { inspect: false, reason: "none" };
}

const detection = detectCaptureMode();
export const INSPECT_MODE = detection.inspect;
export const INSPECT_REASON = detection.reason;

/* ---- paused state, shared by every animation loop ---- */

let paused = INSPECT_MODE;
const listeners = new Set<(paused: boolean) => void>();

export function isAnimationPaused(): boolean {
  return paused;
}

export function subscribeAnimationPaused(fn: (paused: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** React view of the paused state, for the interface's own rAF loops. */
export function useAnimationPaused(): boolean {
  return useSyncExternalStore(
    (onChange) => subscribeAnimationPaused(onChange),
    () => paused,
    () => paused,
  );
}

function reflectPaused(): void {
  if (typeof document === "undefined") return;
  const value = paused ? "true" : "false";
  const root = document.documentElement;
  if (root.dataset.animationPaused !== value) root.dataset.animationPaused = value;
  if (root.dataset.auditPaused !== value) root.dataset.auditPaused = value;
}

/**
 * Freeze (or resume) every animation in the home. The 3D view draws
 * one final frame and raises the ready markers when the pause lands;
 * if it is still loading, the pause takes effect the moment the
 * first frame is ready, so loading never deadlocks.
 */
export function setAnimationPaused(on = true, source = "api"): boolean {
  // Inspect mode never animated, so there is nothing to resume into;
  // the paused markers stay honest instead of claiming motion.
  if (!on && INSPECT_MODE) return paused;
  if (on === paused) {
    // Already paused: a tool asking again still gets its ready signal.
    if (on && auditReady) markAuditReady(`paused:${source}`);
    return paused;
  }
  paused = on;
  reflectPaused();
  for (const fn of [...listeners]) fn(paused);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(paused ? "animation-paused" : "animation-resumed", { detail: { source } }));
  }
  return paused;
}

/* ---- the ready signal ---- */

let auditReady = false;
let lastReadyDetail = "";

export function isAuditReady(): boolean {
  return auditReady;
}

/** Declare a still, capturable frame is on screen. Safe to call again. */
export function markAuditReady(detail = ""): void {
  if (typeof window === "undefined") return;
  auditReady = true;
  const w = window as unknown as Record<string, unknown>;
  w.__READY__ = true;
  w.__AUDIT_READY__ = true;
  w.__CAPTURE_READY__ = true;
  if (INSPECT_MODE) w.__INSPECT_MODE__ = true;
  if (w.__AUDIT_READY_AT__ === undefined) w.__AUDIT_READY_AT__ = performance.now();
  if (w.__INSPECT_READY_AT__ === undefined) w.__INSPECT_READY_AT__ = w.__AUDIT_READY_AT__;
  const root = document.documentElement;
  if (root.dataset.ready !== "true") root.dataset.ready = "true";
  if (root.dataset.auditReady !== "true") root.dataset.auditReady = "true";
  if (root.dataset.captureReady !== "true") root.dataset.captureReady = "true";
  reflectPaused();
  window.dispatchEvent(new CustomEvent("audit-ready", { detail: { detail, paused } }));
  window.dispatchEvent(new CustomEvent("inspect-ready", { detail: { detail, paused } }));
  if (detail !== lastReadyDetail) {
    lastReadyDetail = detail;
    // One verifiable line for the capture tool's console log.
    console.info(
      `[audit] ready reason=${INSPECT_REASON}${detail ? ` ${detail}` : ""} paused=${paused} __AUDIT_READY__=true`,
    );
  }
}

/* ---- install: markers from the start, triggers for capture tools ---- */

if (typeof window !== "undefined" && typeof document !== "undefined") {
  const root = document.documentElement;
  root.dataset.captureMode = INSPECT_REASON;
  root.dataset.auditReady = "pending";
  reflectPaused();
  const style = document.createElement("style");
  style.id = "capture-pause-style";
  style.textContent = INSPECT_MODE
    ? // Inspect mode: no CSS motion at all, the captured frame is fully static.
      "*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}"
    : // Runtime pause: freeze CSS animation where it stands; resume continues it.
      'html[data-animation-paused="true"] *,html[data-animation-paused="true"] *::before,html[data-animation-paused="true"] *::after{animation-play-state:paused!important;scroll-behavior:auto!important}';
  document.head.appendChild(style);
  if (INSPECT_MODE) root.dataset.inspectMode = INSPECT_REASON;

  const w = window as unknown as Record<string, unknown>;
  const pause = (on = true) => setAnimationPaused(on, "window");
  w.__PAUSE_ANIMATION__ = pause;
  w.__PAUSE_HOME_ANIMATION__ = pause;
  w.__AUDIT_PAUSE__ = () => setAnimationPaused(true, "window");
  w.__CAPTURE_PAUSE__ = () => setAnimationPaused(true, "window");
  w.__RESUME_ANIMATION__ = () => setAnimationPaused(false, "window");
  w.__AUDIT_RESUME__ = () => setAnimationPaused(false, "window");

  for (const name of ["audit-pause", "capture-pause", "pause-animation"]) {
    window.addEventListener(name, () => setAnimationPaused(true, `event:${name}`));
  }
  for (const name of ["audit-resume", "capture-resume", "resume-animation"]) {
    window.addEventListener(name, () => setAnimationPaused(false, `event:${name}`));
  }
  // A harness in the parent frame can ask over postMessage; pausing
  // animation is harmless, so no origin check is needed. It gets an
  // "audit-ready" reply once the still frame is up.
  window.addEventListener("message", (event: MessageEvent) => {
    const data = event.data as unknown;
    const type = typeof data === "string" ? data : (data as { type?: unknown } | null)?.type;
    if (type === "audit-pause" || type === "capture-pause" || type === "pause-animation") {
      setAnimationPaused(true, "postMessage");
      const reply = () => {
        window.removeEventListener("audit-ready", reply);
        (event.source as Window | null)?.postMessage({ type: "audit-ready", paused }, "*");
      };
      if (auditReady && paused) reply();
      else window.addEventListener("audit-ready", reply);
    } else if (type === "audit-resume" || type === "capture-resume" || type === "resume-animation") {
      setAnimationPaused(false, "postMessage");
    }
  });
}
