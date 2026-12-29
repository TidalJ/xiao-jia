import type { HouseCameraController } from "./camera";

/* Fingers and mouse on the 3D view. A tap is short, still and one finger; everything else moves the camera:
   one finger turns (looking at someone) or slides across the floor (free view), two fingers zoom, twist and
   slide, or tilt when both go up or down together. Wheel zooms, right-drag or shift-drag slides. */

const TAP_PX = 12;
const TAP_MS = 400;
/** In the follow view two fingers have to slide this far before the view lets go of the person. */
const LET_GO_PX = 70;

interface Finger { x: number; y: number }

export function attachGestures(
  el: HTMLElement, camera: HouseCameraController, on: { tap(x: number, y: number): void; change(): void; end(): void },
): () => void {
  const fingers = new Map<number, Finger>();
  let down: { x: number; y: number; t: number } | null = null;
  let last: Finger | null = null;
  let dragging = false;
  let slide = false;
  let several = false;
  let pinch: { d: number; zoom: number; a: number; mid: Finger; from: Finger; kind: "?" | "tilt" | "move" } | null = null;

  const pair = (): { d: number; a: number; mid: Finger } | null => {
    if (fingers.size !== 2) return null;
    const [p, q] = [...fingers.values()] as [Finger, Finger];
    return { d: Math.hypot(p.x - q.x, p.y - q.y), a: Math.atan2(q.y - p.y, q.x - p.x), mid: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } };
  };
  const startPinch = () => {
    const now = pair();
    pinch = now && now.d > 0 ? { ...now, zoom: camera.zoom, from: now.mid, kind: "?" } : null;
  };

  const onDown = (e: PointerEvent) => {
    // keeps a fast drag alive when it leaves the canvas or crosses a button
    try { el.setPointerCapture(e.pointerId); } catch { /* already released */ }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 1) {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
      last = { x: e.clientX, y: e.clientY };
      dragging = false;
      slide = e.shiftKey || e.button === 2;
    } else {
      several = true;
      camera.beginGesture();
      startPinch();
    }
  };
  const onMove = (e: PointerEvent) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    f.x = e.clientX;
    f.y = e.clientY;
    if (fingers.size === 2) {
      const now = pair();
      if (!now || !pinch) return;
      let twist = now.a - pinch.a;
      twist -= Math.PI * 2 * Math.round(twist / (Math.PI * 2));
      const dx = now.mid.x - pinch.mid.x;
      const dy = now.mid.y - pinch.mid.y;
      if (pinch.kind === "?") {
        const fx = now.mid.x - pinch.from.x;
        const fy = now.mid.y - pinch.from.y;
        const spread = Math.abs(now.d - pinch.d);
        if (Math.abs(fy) > 14 && Math.abs(fy) > 2 * Math.abs(fx) && spread < 12 && Math.abs(twist) < 0.12) pinch.kind = "tilt";
        else if (spread > 10 || Math.abs(twist) > 0.1 || Math.hypot(fx, fy) > 22) pinch.kind = "move";
        else return;
        pinch.mid = now.mid;
        pinch.a = now.a;
        on.change();
        return;
      }
      const box = el.getBoundingClientRect();
      if (pinch.kind === "tilt") camera.tiltBy(dy);
      else {
        camera.pinchBy(pinch.zoom * (now.d / pinch.d), (twist * 180) / Math.PI, now.mid.x - box.left, now.mid.y - box.top);
        if (!camera.isFreeCamera && Math.hypot(now.mid.x - pinch.from.x, now.mid.y - pinch.from.y) > LET_GO_PX) {
          camera.enterFree();
          pinch.zoom = camera.zoom / (now.d / pinch.d);
        }
        if (camera.isFreeCamera) camera.panBy(dx, dy);
      }
      pinch.mid = now.mid;
      pinch.a = now.a;
      on.change();
      return;
    }
    if (fingers.size !== 1 || !down || !last) return;
    if (!dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= (e.pointerType === "mouse" ? 5 : TAP_PX)) {
      dragging = true;
      last = { x: e.clientX, y: e.clientY };
      camera.beginGesture();
      if (slide && !camera.isFreeCamera) camera.enterFree();
      return;
    }
    if (dragging) {
      if (slide) camera.panBy(e.clientX - last.x, e.clientY - last.y);
      else camera.dragBy(e.clientX - last.x, e.clientY - last.y);
      on.change();
    }
    last = { x: e.clientX, y: e.clientY };
  };
  const lift = (e: PointerEvent): boolean => {
    if (!fingers.delete(e.pointerId)) return false;
    pinch = null;
    if (fingers.size === 2) startPinch();
    if (fingers.size === 1) {
      const [left] = [...fingers.values()] as [Finger];
      last = { ...left };
      dragging = true;
    }
    if (fingers.size === 0) {
      camera.endGesture(performance.now());
      on.end();
    }
    return true;
  };
  const onUp = (e: PointerEvent) => {
    if (!lift(e) || fingers.size > 0) return;
    const start = down;
    const wasTap = start !== null && !dragging && !several && !slide &&
      performance.now() - start.t < TAP_MS && Math.hypot(e.clientX - start.x, e.clientY - start.y) < TAP_PX;
    down = last = null;
    dragging = several = false;
    if (wasTap && start) on.tap(start.x, start.y);
  };
  const onCancel = (e: PointerEvent) => {
    lift(e);
    if (fingers.size === 0) {
      down = last = null;
      dragging = several = false;
    }
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    camera.beginGesture();
    const box = el.getBoundingClientRect();
    // a trackpad pinch arrives as a wheel with ctrl held, in much smaller steps
    camera.pinchBy(camera.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)), 0, e.clientX - box.left, e.clientY - box.top);
    camera.endGesture(performance.now());
    on.change();
    on.end();
  };
  const onMenu = (e: Event) => e.preventDefault();
  /** The page went away with fingers on it: their "up" may never arrive. */
  const forget = () => {
    if (!fingers.size) return;
    fingers.clear();
    pinch = null;
    down = last = null;
    dragging = several = false;
    camera.endGesture(performance.now());
  };

  el.style.touchAction = "none";
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onCancel);
  el.addEventListener("wheel", onWheel, { passive: false });
  el.addEventListener("contextmenu", onMenu);
  window.addEventListener("blur", forget);
  document.addEventListener("visibilitychange", forget);
  return () => {
    window.removeEventListener("blur", forget);
    document.removeEventListener("visibilitychange", forget);
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerup", onUp);
    el.removeEventListener("pointercancel", onCancel);
    el.removeEventListener("wheel", onWheel);
    el.removeEventListener("contextmenu", onMenu);
  };
}
