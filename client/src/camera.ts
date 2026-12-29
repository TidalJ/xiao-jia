import * as THREE from "three";
import type { RoomId } from "./plan";
import type { PlaceId } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* The single camera controller for the home.                          */
/*                                                                     */
/* Every camera movement goes through this object — nothing else in   */
/* the scene writes camera.position / lookAt / fov. Modes:            */
/*                                                                     */
/*   follow  looking at one character. The character is the pivot:    */
/*           a one-finger drag orbits all the way round them (no yaw  */
/*           limit), a pinch zooms, and the angle and distance stay   */
/*           exactly where the user leaves them — there is no timed   */
/*           return. While the character walks the pivot walks with   */
/*           them, so the chosen angle is kept.                       */
/*   free    roaming the home. A one-finger drag moves across the     */
/*           floor to any room, two fingers turn, tilt and zoom, and  */
/*           the view stays where it is let go. Characters walking,   */
/*           notifications and the cat never move it.                 */
/*   whole   the free camera, framed on the whole building.           */
/*   preset  the free camera, framed on one room / destination.       */
/*                                                                     */
/* free / whole / preset share the same gestures; they only differ in  */
/* where the view starts. The only ways to change mode are the enter*  */
/* calls below, each made from an explicit tap. The look-at target is  */
/* clamped by the caller so it never leaves the house (or the outing   */
/* destination the pair is visiting).                                  */
/* ------------------------------------------------------------------ */

/** Room names, the outings, and three wider parts of the home that older saved views may still name. */
export type CameraFocus = "follow" | "free" | "all" | "suite" | "living" | "east" | "bed" | RoomId | PlaceId;

export interface CameraFraming {
  target: THREE.Vector3;
  dist: number;
  yawDeg: number;
  pitchDeg: number;
  fov: number;
}

/** Who the follow camera looks at, and where their companion stands. */
export interface FollowAnchor {
  /** Operated character id ("tuan" | "shu"). */
  id: string;
  primary: THREE.Vector3;
  companion: THREE.Vector3;
}

/**
 * Machine-readable camera state, published by the caller to
 * window.__HOME_CAMERA__ and the DOM dataset (see House3D) so patrol /
 * probe tools can read FOV, pitch, zoom, follow target and idle time
 * without guessing from pixels.
 */
export interface CameraReadout {
  mode: CameraMode;
  focus: CameraFocus;
  /** Actual (interpolated) vertical FOV in degrees. */
  fovDeg: number;
  /** Actual pitch (俯角) in degrees above horizontal. */
  pitchDeg: number;
  yawDeg: number;
  /** Zoom factor (1 = the distance the current view started at). */
  zoom: number;
  /** Actual camera-to-target distance in world units. */
  dist: number;
  /**
   * What the camera is aimed at: the character's id in follow mode,
   * "all" for the whole building, "free" while roaming, or the room id.
   */
  followTarget: string;
  operated: string;
  framing: "single" | "free" | "whole" | "preset";
  /** Kept for existing probes: the pair is no longer framed together. */
  pairWeight: number;
  /** Distance between the two people, world units. */
  separation: number;
  target: { x: number; y: number; z: number };
  camera: { x: number; y: number; z: number };
  viewport: { width: number; height: number; aspect: number };
  /** Ms since the last camera gesture / explicit mode entry. */
  idleMs: number;
  /** Ms since the camera last moved materially (靜止時長). */
  stillMs: number;
  gestureActive: boolean;
  /** Always null: the camera no longer returns by itself. */
  returnInMs: number | null;
  updatedAt: number;
}

export type CameraMode = "follow" | "free" | "whole" | "preset";

const FOLLOW_YAW_DEG = 15;
export const FOLLOW_PITCH_DEG = 38;
export const FOLLOW_FOV = 35;
/* Standing character height in world units. A vertical segment viewed at pitch p projects to h·cos(p) on screen,
   so dist = h·cos(p) / (2 · fraction · tan(fov/2)) puts the character
   at `fraction` of the screen height. */
const PERSON_HEIGHT = 1.41;
const FOLLOW_SCREEN_FRACTION = 0.195;
export const FOLLOW_DIST =
  (PERSON_HEIGHT * Math.cos(THREE.MathUtils.degToRad(FOLLOW_PITCH_DEG))) /
  (2 * FOLLOW_SCREEN_FRACTION * Math.tan(THREE.MathUtils.degToRad(FOLLOW_FOV / 2)));

const PITCH_MIN_DEG = 16;
const PITCH_MAX_DEG = 78;
/* Distance limits. Close enough to read a face or one object, far
   enough to see the whole building; the near plane is well inside the
   closest distance, so nothing clips. */
const DIST_MIN = 2.8;
/* After letting go the view coasts for a moment, as if it had weight. */
const COAST = 6.5;
const COAST_MAX_AGE_MS = 70;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Wrap an angle to [-180, 180) so endless rotation never grows. */
const wrapDeg = (v: number) => ((v + 180) % 360 + 360) % 360 - 180;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

interface CameraState {
  target: THREE.Vector3;
  yawDeg: number;
  pitchDeg: number;
  dist: number;
  fov: number;
}
const cloneState = (s: CameraState): CameraState => ({ ...s, target: s.target.clone() });

/* Critically damped spring: starts and stops softly, never overshoots. `v` holds one speed per value. */
function damp(from: number, to: number, v: Float64Array, i: number, time: number, dt: number): number {
  const w = 2 / time;
  const x = w * dt;
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const d = from - to;
  const k = (v[i]! + w * d) * dt;
  v[i] = (v[i]! - w * k) * e;
  return to + (d + k) * e;
}

export class HouseCameraController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly anchor: () => FollowAnchor;
  private readonly viewport: () => { width: number; height: number };
  private readonly clampTarget: (target: THREE.Vector3) => THREE.Vector3;
  private readonly onFocusChange: (focus: CameraFocus) => void;

  mode: CameraMode = "follow";
  focus: CameraFocus = "follow";

  /* Where the camera is heading. In follow mode goal.target is
     refreshed from the character every frame; everything else only
     changes through a gesture or a mode entry. */
  /** True while the cabin view is chosen; the anchor then sits ahead
      of the car so the camera is inside looking over the dashboard. */
  driveInside = false;
  /** Driving view. The car drives towards +x: inside puts the camera
      in the cabin behind the wheel looking forwards (yaw -90), follow
      puts it behind-side of the car watching it travel. */
  setDriveView(inside: boolean): void {
    this.driveInside = inside;
    this.goal.yawDeg = inside ? -90 : -48;
    this.goal.dist = inside ? 4.2 : 15.5;
    this.goal.pitchDeg = inside ? 10 : 36;
    this.glide = 0.45;
    this.glideLeft = 1.4;
  }
  private goal: CameraState = {
    target: new THREE.Vector3(),
    yawDeg: FOLLOW_YAW_DEG,
    pitchDeg: FOLLOW_PITCH_DEG,
    dist: FOLLOW_DIST,
    fov: FOLLOW_FOV,
  };
  /* The distance zoom = 1 stands for in the current view. */
  private zoomBase = FOLLOW_DIST;
  private current: CameraState | null = null;
  private followScale = 1;
  /** Portrait phones pull back: the narrow frame must still hold both
      of them, the whole sofa, libie, the coffee table and the kitchen
      sink counter at the frame's edge together, none of it cropped.
      Landscape/desktop keeps the original distance. */
  private followDist(): number {
    const { width, height } = this.viewport();
    const aspect = width / Math.max(1, height);
    const portrait = aspect >= 1 ? 1 : Math.min(2.15, 1.18 + (1 - aspect) * 1.8);
    return FOLLOW_DIST * this.followScale * portrait;
  }
  private followPitch = FOLLOW_PITCH_DEG;
  /** The height angle the view was last given; another one means the user chose it. */
  private pitchBase = FOLLOW_PITCH_DEG;

  /* Screen space covered by the bottom panel, in CSS pixels. The view
     is shifted up by half of it so what the camera looks at stays in
     the middle of the part of the screen that is still visible. */
  private insetGoal = 0;
  private insetNow = 0;

  /* How fast the last drag was moving, per second: yaw, pitch (degrees)
     and the target across the floor (world units). */
  private readonly drift = { yaw: 0, pitch: 0, x: 0, z: 0 };
  private driftAtMs = 0;
  private coasting = false;

  /** Speeds of the glide: target x, y, z, yaw, pitch, distance, fov. */
  private readonly speed = new Float64Array(7);
  /** Seconds the current glide takes to get most of the way. */
  private glide = 0.3;
  private glideLeft = 0;
  private distMax = 90;
  private framed = false;
  /** When the user last turned the view with their own fingers. */
  private turnedAtMs = -Infinity;

  private lastInteractionAtMs = performance.now();
  private lastMovedAtMs = performance.now();
  private stillSnapshot: CameraState | null = null;
  private gestureActive = false;

  constructor(
    camera: THREE.PerspectiveCamera,
    opts: {
      anchor: () => FollowAnchor;
      viewport: () => { width: number; height: number };
      clampTarget: (target: THREE.Vector3) => THREE.Vector3;
      onFocusChange: (focus: CameraFocus) => void;
    },
  ) {
    this.camera = camera;
    this.anchor = opts.anchor;
    this.viewport = opts.viewport;
    this.clampTarget = opts.clampTarget;
    this.onFocusChange = opts.onFocusChange;
  }

  get target(): THREE.Vector3 {
    return this.current?.target ?? this.goal.target;
  }

  /** Actual camera-to-target distance. */
  get distance(): number {
    return this.current?.dist ?? this.goal.dist;
  }

  get zoom(): number {
    return this.zoomBase / this.goal.dist;
  }

  /** The view still is the one a room or the whole house opens with. */
  get asFramed(): boolean {
    return (this.mode === "whole" || this.mode === "preset") && this.framed;
  }

  get isWhole(): boolean {
    return this.mode === "whole";
  }

  /** True while one finger moves across the floor instead of orbiting. */
  get isFreeCamera(): boolean {
    return this.mode !== "follow";
  }

  /* ---- mode entry (the only ways the camera changes mode) ---- */

  /**
   * Look at the operated character. Coming from the free camera the
   * direction the user was looking in is kept, so the view glides to
   * the character instead of spinning; when already following, the
   * chosen angle and zoom stay untouched unless `reset` asks for the
   * opening framing back.
   */
  enterFollow(snap = false, notify = true, reset = false, yawDeg = FOLLOW_YAW_DEG): void {
    this.lastInteractionAtMs = performance.now();
    const wasFollowing = this.mode === "follow";
    this.mode = "follow";
    this.focus = "follow";
    if (reset) this.turnedAtMs = -Infinity;
    if (reset || !this.current) {
      this.goal.yawDeg = yawDeg;
      this.goal.pitchDeg = this.pitchBase = this.followPitch;
      this.goal.dist = this.followDist();
    } else if (!wasFollowing) {
      this.goal.pitchDeg = clamp(this.goal.pitchDeg, 34, 50);
      this.goal.dist = this.followDist();
    }
    this.coasting = false;
    this.goal.fov = FOLLOW_FOV;
    this.zoomBase = this.followDist();
    if (snap) this.snapToGoal();
    if (notify) this.onFocusChange("follow");
  }

  /** The follow view a little closer or further than usual, for small rooms and wide places; flatter where a roof hangs low. */
  setFollowDistance(scale: number, pitchDeg = FOLLOW_PITCH_DEG): void {
    this.followScale = scale;
    this.followPitch = pitchDeg;
  }

  /** One soft turn to a better angle, unless a finger is on the screen. The view never turns by itself otherwise. */
  glideTo(yawDeg: number): void {
    if (this.gestureActive || this.mode !== "follow") return;
    this.coasting = false;
    this.goal.yawDeg = wrapDeg(yawDeg);
    this.goal.dist = this.zoom === 1 || this.goal.dist === this.zoomBase ? this.followDist() : this.goal.dist;
    this.zoomBase = this.followDist();
    if (this.goal.pitchDeg === this.pitchBase) this.goal.pitchDeg = this.followPitch;
    this.pitchBase = this.followPitch;
    this.glide = 0.48;
    this.glideLeft = 1.6;
  }
  /** Milliseconds since the last touch or movement of the view. */
  restedFor(nowMs: number): number {
    return this.gestureActive ? 0 : nowMs - Math.max(this.lastInteractionAtMs, this.lastMovedAtMs);
  }
  /** Milliseconds since the user turned the view themselves. */
  get turnedAgo(): number {
    return performance.now() - this.turnedAtMs;
  }
  get yaw(): number {
    return this.goal.yawDeg;
  }
  /** Zooming out ends a little beyond the whole house. */
  setFurthest(dist: number): void {
    this.distMax = dist;
  }

  /** Sets the angle directly (check tools). */
  point(yawDeg: number, pitchDeg = this.goal.pitchDeg, dist = this.goal.dist): void {
    Object.assign(this.goal, { yawDeg: wrapDeg(yawDeg), pitchDeg, dist });
  }

  /** Let go of the character and roam from exactly where the view is. */
  enterFree(notify = true): void {
    this.lastInteractionAtMs = performance.now();
    if (this.mode === "follow") this.goal.target.copy(this.target);
    this.mode = "free";
    this.focus = "free";
    this.zoomBase = this.goal.dist;
    if (notify) this.onFocusChange("free");
  }

  enterWhole(framing: CameraFraming, snap = false, notify = true): void {
    this.enterFraming("whole", "all", framing, snap);
    if (notify) this.onFocusChange("all");
  }

  enterPreset(
    focus: Exclude<CameraFocus, "follow" | "free" | "all">,
    framing: CameraFraming,
    snap = false,
    notify = true,
  ): void {
    this.enterFraming("preset", focus, framing, snap);
    if (notify) this.onFocusChange(focus);
  }

  private enterFraming(
    mode: "whole" | "preset", focus: CameraFocus, framing: CameraFraming, snap: boolean,
  ): void {
    this.lastInteractionAtMs = performance.now();
    this.coasting = false;
    this.mode = mode;
    this.focus = focus;
    /* Portrait: pull back by aspect ratio so the whole room / place and
       its furniture fit the narrow width, not just the middle slice. */
    const { width, height } = this.viewport();
    const aspect = width / Math.max(1, height);
    const pullBack = aspect >= 1 ? 1 : Math.min(2, Math.pow(1 / aspect, 0.75));
    this.goal = {
      target: framing.target.clone(),
      yawDeg: framing.yawDeg,
      pitchDeg: framing.pitchDeg,
      dist: framing.dist * pullBack,
      fov: framing.fov,
    };
    this.zoomBase = framing.dist * pullBack;
    this.framed = true;
    this.glide = 0.42;
    this.glideLeft = 1.4;
    if (snap) this.snapToGoal();
  }

  /* ---- gestures ---- */

  beginGesture(): void {
    this.gestureActive = true;
    this.framed = false;
    this.coasting = false;
    this.drift.yaw = this.drift.pitch = this.drift.x = this.drift.z = 0;
    this.driftAtMs = performance.now();
    this.lastInteractionAtMs = performance.now();
  }

  /** Turn the viewing angle; all the way round in every mode. */
  rotateBy(dYawDeg: number, dPitchDeg = 0): void {
    this.lastInteractionAtMs = performance.now();
    this.goal.yawDeg = wrapDeg(this.goal.yawDeg + dYawDeg);
    this.goal.pitchDeg = clamp(this.goal.pitchDeg + dPitchDeg, PITCH_MIN_DEG, PITCH_MAX_DEG);
  }

  /** The same from a button: counts as the user's own angle. */
  turnBy(deg: number): void {
    this.framed = false;
    this.rotateBy(deg);
    this.turnedAtMs = performance.now();
  }

  /**
   * One-finger drag. Looking at a character it orbits around them; in
   * the free camera it moves across the floor, like dragging a map.
   */
  dragBy(dxPx: number, dyPx: number): void {
    if (this.isFreeCamera) this.panBy(dxPx, dyPx);
    else this.orbitBy(dxPx, dyPx);
  }

  /** Grab-the-world orbit: drag right swings the camera left, drag
      down raises it toward top-down. A swipe across a phone turns
      a little over half a circle. */
  orbitBy(dxPx: number, dyPx: number): void {
    const { width } = this.viewport();
    const yaw = -dxPx * (200 / Math.max(320, Math.min(width, 900)));
    const pitch = dyPx * 0.2;
    this.rotateBy(yaw, pitch);
    this.turnedAtMs = performance.now();
    this.noteDrift(yaw, pitch, 0, 0);
  }

  /** Where the floor point under a screen point lies, seen from the target, in the view the camera is heading for. */
  private under(xPx: number, yPx: number, out: { x: number; z: number }): void {
    const { width, height } = this.viewport();
    const g = this.goal;
    const tan = Math.tan(THREE.MathUtils.degToRad(g.fov / 2));
    const right = ((xPx - width / 2) / (height / 2)) * tan;
    const up = ((height / 2 - this.shift - yPx) / (height / 2)) * tan;
    const yaw = THREE.MathUtils.degToRad(g.yawDeg);
    const pitch = THREE.MathUtils.degToRad(g.pitchDeg);
    // a ray through the point, cut with the floor plane of the target; far points near the horizon are held back
    const fall = Math.max(0.12, Math.sin(pitch) - up * Math.cos(pitch));
    const t = (g.dist * Math.sin(pitch)) / fall;
    const ahead = t * (Math.cos(pitch) + up * Math.sin(pitch)) - g.dist * Math.cos(pitch);
    const side = t * right;
    out.x = Math.cos(yaw) * side - Math.sin(yaw) * ahead;
    out.z = -Math.sin(yaw) * side - Math.cos(yaw) * ahead;
  }
  private readonly before = { x: 0, z: 0 };
  private readonly after = { x: 0, z: 0 };
  /** Two fingers (or the wheel): zoom and turn around the point between them, so the floor stays under the fingers. */
  pinchBy(zoom: number, dYawDeg: number, xPx: number, yPx: number): void {
    const free = this.isFreeCamera;
    if (free) this.under(xPx, yPx, this.before);
    this.setZoom(zoom);
    if (dYawDeg) {
      this.rotateBy(dYawDeg);
      this.turnedAtMs = performance.now();
    }
    if (!free) return;
    this.under(xPx, yPx, this.after);
    this.goal.target.x += this.before.x - this.after.x;
    this.goal.target.z += this.before.z - this.after.z;
    this.clampTarget(this.goal.target);
  }
  /** Two fingers up or down together. */
  tiltBy(dyPx: number): void {
    this.rotateBy(0, dyPx * 0.22);
    this.turnedAtMs = performance.now();
  }

  /** Remembers the speed of the finger, smoothed over the last few moves. */
  private noteDrift(yaw: number, pitch: number, x: number, z: number): void {
    const now = performance.now();
    const dt = Math.max(0.008, Math.min(0.1, (now - this.driftAtMs) / 1000));
    this.driftAtMs = now;
    const d = this.drift;
    d.yaw += (yaw / dt - d.yaw) * 0.4;
    d.pitch += (pitch / dt - d.pitch) * 0.4;
    d.x += (x / dt - d.x) * 0.4;
    d.z += (z / dt - d.z) * 0.4;
  }

  /* Pan the free camera's look-at target across the floor, finger-
     tracking: the point under the finger follows it. Screen-right
     maps to the camera's right axis; screen-down maps to the ground
     direction away from the camera, stretched by 1/sin(pitch) for
     the floor's foreshortening. */
  panBy(dxPx: number, dyPx: number): void {
    if (!this.isFreeCamera) return;
    this.lastInteractionAtMs = performance.now();
    const { height } = this.viewport();
    const worldPerPx =
      (2 * this.goal.dist * Math.tan(THREE.MathUtils.degToRad(this.goal.fov / 2))) /
      Math.max(1, height);
    const yaw = THREE.MathUtils.degToRad(this.goal.yawDeg);
    const pitch = THREE.MathUtils.degToRad(this.goal.pitchDeg);
    const across = -dxPx * worldPerPx;
    const along = (dyPx * worldPerPx) / Math.max(0.35, Math.sin(pitch));
    const { target } = this.goal;
    const x0 = target.x;
    const z0 = target.z;
    target.x += Math.cos(yaw) * across - Math.sin(yaw) * along;
    target.z += -Math.sin(yaw) * across - Math.cos(yaw) * along;
    this.clampTarget(target);
    this.noteDrift(0, 0, target.x - x0, target.z - z0);
  }

  setZoom(zoom: number): void {
    this.framed = false;
    this.lastInteractionAtMs = performance.now();
    this.goal.dist = clamp(this.zoomBase / Math.max(zoom, 0.01), DIST_MIN, this.distMax);
  }

  /** Gesture released: the view coasts to a stop and stays where it was left. */
  endGesture(nowMs: number): void {
    this.coasting = this.gestureActive && performance.now() - this.driftAtMs < COAST_MAX_AGE_MS;
    this.gestureActive = false;
    this.lastInteractionAtMs = nowMs;
  }

  /** Height of the panel covering the bottom of the view (CSS px). */
  setBottomInset(px: number): void {
    this.insetGoal = Math.max(0, px);
  }

  /** Re-apply the view offset after the viewport changed size. */
  refreshViewport(): void {
    this.applyInset();
  }

  /* ---- per-frame ---- */

  private refreshGoal(): void {
    if (this.mode === "follow") {
      this.clampTarget(this.goal.target.copy(this.anchor().primary));
    }
  }

  /** Current camera state for the readable readout channel. */
  readout(nowMs: number): CameraReadout {
    const state = this.current ?? this.goal;
    const { width, height } = this.viewport();
    const anchorNow = this.anchor();
    return {
      mode: this.mode,
      focus: this.focus,
      fovDeg: round3(state.fov),
      pitchDeg: round3(state.pitchDeg),
      yawDeg: round3(state.yawDeg),
      zoom: round3(this.zoom),
      dist: round3(state.dist),
      followTarget: this.mode === "follow" ? anchorNow.id : this.focus,
      operated: anchorNow.id,
      framing: this.mode === "follow" ? "single" : this.mode,
      pairWeight: 0,
      separation: round3(anchorNow.primary.distanceTo(anchorNow.companion)),
      target: { x: round3(state.target.x), y: round3(state.target.y), z: round3(state.target.z) },
      camera: {
        x: round3(this.camera.position.x),
        y: round3(this.camera.position.y),
        z: round3(this.camera.position.z),
      },
      viewport: { width, height, aspect: round3(width / Math.max(1, height)) },
      idleMs: Math.max(0, Math.round(nowMs - this.lastInteractionAtMs)),
      stillMs: Math.max(0, Math.round(nowMs - this.lastMovedAtMs)),
      gestureActive: this.gestureActive,
      returnInMs: null,
      updatedAt: Date.now(),
    };
  }

  private snapToGoal(): void {
    this.refreshGoal();
    this.current = cloneState(this.goal);
    this.speed.fill(0);
    this.insetNow = this.insetGoal;
    this.applyInset();
    this.apply(this.current);
  }

  /* Stillness for the readout: material movement since the last
     snapshot (target / angle / distance / FOV past a small epsilon)
     restarts the still clock; asymptotic settling below the epsilon
     counts as still. */
  private noteMovement(nowMs: number): void {
    const cur = this.current;
    if (!cur) return;
    const snapState = this.stillSnapshot;
    if (
      !snapState ||
      cur.target.distanceTo(snapState.target) > 0.01 ||
      Math.abs(cur.yawDeg - snapState.yawDeg) > 0.05 ||
      Math.abs(cur.pitchDeg - snapState.pitchDeg) > 0.05 ||
      Math.abs(cur.dist - snapState.dist) > 0.01 ||
      Math.abs(cur.fov - snapState.fov) > 0.05
    ) {
      this.lastMovedAtMs = nowMs;
      this.stillSnapshot = cloneState(cur);
    }
  }

  update(dtSec: number, nowMs: number, snap = false): void {
    this.refreshGoal();
    const goal = this.goal;
    if (!this.current || snap) {
      this.snapToGoal();
      this.noteMovement(nowMs);
      return;
    }
    const dt = Math.min(Math.max(dtSec, 0), 0.25);
    if (this.coasting) {
      const d = this.drift;
      goal.yawDeg = wrapDeg(goal.yawDeg + d.yaw * dt);
      goal.pitchDeg = clamp(goal.pitchDeg + d.pitch * dt, PITCH_MIN_DEG, PITCH_MAX_DEG);
      if (this.mode !== "follow") {
        goal.target.x += d.x * dt;
        goal.target.z += d.z * dt;
        this.clampTarget(goal.target);
      }
      const slow = Math.exp(-COAST * dt);
      d.yaw *= slow;
      d.pitch *= slow;
      d.x *= slow;
      d.z *= slow;
      if (Math.abs(d.yaw) + Math.abs(d.pitch) < 2 && Math.abs(d.x) + Math.abs(d.z) < 0.05) this.coasting = false;
    }
    const cur = this.current;
    if (this.gestureActive || this.coasting) {
      // the view sticks to the finger
      const a = 1 - Math.exp(-26 * dt);
      cur.target.lerp(goal.target, this.mode === "follow" ? 1 - Math.exp(-7 * dt) : a);
      cur.yawDeg = wrapDeg(cur.yawDeg + wrapDeg(goal.yawDeg - cur.yawDeg) * a);
      cur.pitchDeg += (goal.pitchDeg - cur.pitchDeg) * a;
      cur.dist += (goal.dist - cur.dist) * a;
      cur.fov += (goal.fov - cur.fov) * a;
      this.speed.fill(0);
      this.glideLeft = 0;
    } else {
      this.glideLeft -= dt;
      const time = this.glideLeft > 0 ? this.glide : 0.3;
      const v = this.speed;
      cur.target.x = damp(cur.target.x, goal.target.x, v, 0, time, dt);
      cur.target.y = damp(cur.target.y, goal.target.y, v, 1, time, dt);
      cur.target.z = damp(cur.target.z, goal.target.z, v, 2, time, dt);
      cur.yawDeg = wrapDeg(damp(goal.yawDeg + wrapDeg(cur.yawDeg - goal.yawDeg), goal.yawDeg, v, 3, time, dt));
      cur.pitchDeg = damp(cur.pitchDeg, goal.pitchDeg, v, 4, time, dt);
      cur.dist = damp(cur.dist, goal.dist, v, 5, time, dt);
      cur.fov = damp(cur.fov, goal.fov, v, 6, time, dt);
    }
    if (Math.abs(this.insetGoal - this.insetNow) > 0.5) {
      this.insetNow += (this.insetGoal - this.insetNow) * (1 - Math.exp(-9 * dt));
      this.applyInset();
    }
    this.apply(cur);
    this.noteMovement(nowMs);
  }

  /** How far up the middle of the picture moves: to the middle of what the buttons at the top and the panel leave free. */
  private get shift(): number {
    return Math.max(0, this.insetNow / 2 - Math.min(30, this.insetNow / 6));
  }
  private applyInset(): void {
    const { width, height } = this.viewport();
    const shift = this.shift;
    if (shift < 0.5) {
      if (this.camera.view?.enabled) this.camera.clearViewOffset();
      return;
    }
    this.camera.setViewOffset(width, height, 0, shift, width, height);
  }

  private apply(state: CameraState): void {
    const yaw = THREE.MathUtils.degToRad(state.yawDeg);
    const pitch = THREE.MathUtils.degToRad(state.pitchDeg);
    const { x, y, z } = state.target;
    const flat = Math.cos(pitch) * state.dist;
    this.camera.position.set(x + Math.sin(yaw) * flat, y + Math.sin(pitch) * state.dist, z + Math.cos(yaw) * flat);
    if (Math.abs(this.camera.fov - state.fov) > 0.001) {
      this.camera.fov = state.fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(state.target);
  }
}

/**
 * The closest view from a given direction in which a box (floor rectangle, given height) fits the
 * screen, with the box in the middle of the part that `inset` (the panel at the bottom) leaves free.
 */
export function fitBox(
  rect: readonly [number, number, number, number], height: number,
  view: { yawDeg: number; pitchDeg: number; fov: number }, screen: { width: number; height: number; inset: number; bars?: number },
  margin = 0.95,
): CameraFraming {
  const yaw = THREE.MathUtils.degToRad(view.yawDeg);
  const pitch = THREE.MathUtils.degToRad(view.pitchDeg);
  const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const forward = dir.clone().negate();
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const up = new THREE.Vector3().crossVectors(right, forward);
  const tan = Math.tan(THREE.MathUtils.degToRad(view.fov / 2));
  const tanX = tan * (screen.width / Math.max(1, screen.height)) * margin;
  const tanY = tan * Math.max(0.35, 1 - (screen.inset + (screen.bars ?? 0)) / Math.max(1, screen.height)) * margin;
  const corners: THREE.Vector3[] = [];
  for (const x of [rect[0], rect[2]]) for (const z of [rect[1], rect[3]]) for (const y of [0, height]) corners.push(new THREE.Vector3(x, y, z));
  const target = new THREE.Vector3((rect[0] + rect[2]) / 2, 0, (rect[1] + rect[3]) / 2);
  let dist = 40;
  const rel = new THREE.Vector3();
  // far corners look smaller than near ones, so centre and distance are settled together
  for (let pass = 0; pass < 12; pass++) {
    let left = Infinity, rightMost = -Infinity, low = Infinity, high = -Infinity, needed = 0;
    for (const c of corners) {
      rel.subVectors(c, target);
      const near = rel.dot(dir);
      const x = rel.dot(right);
      const y = rel.dot(up);
      const depth = Math.max(0.5, dist - near);
      left = Math.min(left, x / depth);
      rightMost = Math.max(rightMost, x / depth);
      low = Math.min(low, y / depth);
      high = Math.max(high, y / depth);
      needed = Math.max(needed, near + Math.abs(x) / tanX, near + Math.abs(y) / tanY);
    }
    target.addScaledVector(right, ((left + rightMost) / 2) * dist * 0.8).addScaledVector(up, ((low + high) / 2) * dist * 0.8);
    dist += (needed - dist) * 0.8;
  }
  // the same view with the target on the floor
  const down = target.y / Math.max(0.2, dir.y);
  target.addScaledVector(dir, -down);
  return { target, dist: dist + down, ...view };
}
